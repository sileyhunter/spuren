"""Test-Roboter (roboter-1.0): klickt die Demo wie ein Mensch durch, prüft die Darstellung und legt Bilder, Videos und einen Bericht in einen Ordner.

Aufruf im Repository:  python3 -I tools/roboter.py [--ordner DIR] [--geraete iphone-dunkel,iphone-hell,desktop] [--nur rundgang,antippen,kalender,plan,laktat,training,strecken,bestehende]
                       [--zeit SEKUNDEN] [--tiefe 2] [--ohne-video]      (Chrome, Playwright; läuft nur gegen demo.html mit erfundenen Daten, nie gegen index.html)

Warum: Ich (Claude) sehe sonst nur den Code, nicht die gerenderte Seite. Der Roboter rendert die Demo in iPhone- und Desktop-Format, öffnet jede Ansicht und jedes
Blatt, tippt Knöpfe an und meldet, was nicht stimmt. Zu jedem Befund gehören ein Bild (Problemstelle rot umrandet), die letzten Schritte als Filmstreifen, die
Konsole, der HTML-Ausschnitt und bei den Abläufen ein kurzes Video. Der Ordner wird dann zusammen mit bericht.md in den Chat gelegt; daraus entstehen die Prompts.

Was geprüft wird (Darstellung, ohne dass jemand es vorher beschreiben muss):
  seitlich scrollende Seite · Elemente, die am Rand halb abgeschnitten sind · Text im Knopf abgeschnitten · «undefined», «NaN», «null», «[object Object]» im sichtbaren Text ·
  kaputte Bilder · zu kleine Tippziele (< 24 px, nur Touch) · von anderen Elementen verdeckte Knöpfe · Knöpfe ohne Beschriftung · doppelte IDs · Mini-Schrift (< 10 px) ·
  leere oder nicht öffnende Ansichten · Konsolenfehler, Seitenfehler, 404 der eigenen Dateien.
Ordner:  bericht.md / bericht.json · PROMPT.md (fertiger Einstieg) · fehler/ (Bilder, Filmstreifen, Videos) · galerie/ (jede Ansicht je Gerät) · kontaktbogen-*.jpg (alle Ansichten
auf einem Bild) · <Ordner>.zip.  Standard-Ordner: work/roboter/<Zeitstempel> (steht in .gitignore: Bilder gehören nie ins Repository).
Exit-Code 1, wenn es Befunde der Stufe «Fehler» gibt (Hinweise zählen nicht)."""
import argparse
import collections
import contextlib
import datetime
import importlib.util
import json
import pathlib
import re
import shutil
import socketserver
import subprocess
import sys
import threading
import time
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG       # Karten-Attrappe (MapLibre ist hier nicht erreichbar), Server, 1×1-Kachel

GERAETE = {
    "iphone-dunkel": dict(w=390, h=844, farbe="dark", touch=True, dpr=2, hell=False, scroll=3),
    "iphone-hell": dict(w=390, h=844, farbe="light", touch=True, dpr=2, hell=True, scroll=1),
    "iphone-max-dunkel": dict(w=430, h=932, farbe="dark", touch=True, dpr=2, hell=False, scroll=1),   # V9.99.100 massstab-430-2.0: iPhone Plus/Max, dort gilt der Massstab ×1,094 (390 px: Faktor 1)
    "desktop": dict(w=1280, h=800, farbe="dark", touch=False, dpr=1, hell=False, scroll=1),
}
RAUSCH = ("Failed to load resource", "ERR_FAILED", "Service Worker", "net::ERR_", "favicon")     # abgefangene Fremddienste, kein Fehler der Seite
NICHT_ANTIPPEN = re.compile(r"löschen|entfernen|zurücksetzen|verwerfen|abmelden|leeren|alles ersetzen|neu aufsetzen|Konto|Passwort", re.I)

# ---------------------------------------------------------------------------------------------------------------------------------------------------------------
# Browserseitige Prüfungen. Gemeldet wird {art, schwere, titel, detail, schluessel, refs, dom}; refs sind Indizes in window.__rb (zum Umranden).
DETEKTOR = r"""(opt) => {
  const W = opt.w || innerWidth, aus = [], de = document.documentElement; window.__rb = [];     // Gerätebreite: auf dem Handy dehnt der Browser die Seite sonst einfach mit
  const ref = (e) => { window.__rb.push(e); return window.__rb.length - 1; };
  const rect = (e) => e.getBoundingClientRect();
  const zu = (e) => { for (let a = e.parentElement; a; a = a.parentElement) if (a.tagName === 'DETAILS' && !a.open) { const sm = [...a.children].find((c) => c.tagName === 'SUMMARY'); if (!(sm && sm.contains(e))) return true; } return false; };
  const sichtbar = (e) => { const r = rect(e); if (!(r.width > 0 && r.height > 0)) return false; const s = getComputedStyle(e);
    if (s.visibility === 'hidden' || s.display === 'none') return false; return !e.closest('[hidden],[inert],[aria-hidden="true"]') && !zu(e); };
  const sel = (e) => { const c = (typeof e.className === 'string' ? e.className : '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((x) => '.' + x).join('');
    return e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + c; };
  const txt = (e) => ((e.getAttribute('aria-label') || e.innerText || e.value || e.title || '') + '').trim().replace(/\s+/g, ' ').slice(0, 40);
  const dom = (e) => e.outerHTML.replace(/\s+/g, ' ').slice(0, 420);
  const add = (art, schwere, titel, detail, e, schluessel) => { if (aus.length < 60) aus.push({ art, schwere, titel, detail, schluessel: schluessel || (art + '|' + titel), refs: e ? [ref(e)] : [], dom: e ? dom(e) : '' }); };
  const klemmt = (e) => { for (let a = e.parentElement; a && a !== document.body && a !== de; a = a.parentElement) { const s = getComputedStyle(a);
    if (/(auto|scroll|hidden|clip)/.test(s.overflowX)) { const r = rect(a); if (r.right <= W + 1 && r.left >= -1) return true; } } return false; };

  // 1. Seite scrollt seitlich, und was am rechten Rand halb abgeschnitten ist
  if (de.scrollWidth > W + 1 || innerWidth > W + 1) {
    let breit = null, bw = 0; for (const e of document.body.querySelectorAll('*')) { if (!sichtbar(e) || klemmt(e)) continue; const r = rect(e); if (r.right - W > bw) { bw = r.right - W; breit = e; } }
    add('Layout', 'fehler', 'Seite scrollt seitlich (Inhalt breiter als der Bildschirm)', 'Seite ' + Math.max(de.scrollWidth, innerWidth) + ' px breit bei Gerätebreite ' + W + (breit ? '; am weitesten rechts: ' + sel(breit) + ' «' + txt(breit) + '»' : ''), breit, 'Layout|seitlich|' + (breit ? sel(breit) : ''));
  }
  const raender = [];
  for (const e of document.body.querySelectorAll('*')) { if (e.closest('svg') && e.tagName.toLowerCase() !== 'svg') continue; const r = rect(e);
    if (!(r.width > 0 && r.height > 0) || !(r.left < W - 12 && r.right > W + 3)) continue; if (!sichtbar(e) || klemmt(e)) continue;
    if (!(e.innerText || '').trim() && !e.matches('img,svg,canvas,button,input')) continue; if (raender.some((x) => x.contains(e))) continue; raender.push(e); }
  for (const e of raender.slice(0, 4)) add('Layout', 'fehler', 'Element ragt über den rechten Rand und wird abgeschnitten: ' + sel(e), '«' + txt(e) + '» reicht bis ' + Math.round(rect(e).right) + ' px bei Breite ' + W, e, 'Layout|rand|' + sel(e));

  // 2. Text im Knopf/Chip/Titel abgeschnitten (ohne gewollte Auslassungspunkte)
  let k = 0; for (const e of document.body.querySelectorAll('button,.btn,.chip,h1,h2,h3,.kv,td,th,label,summary')) { if (k > 4 || !sichtbar(e)) continue; const s = getComputedStyle(e);
    if (!/(hidden|clip)/.test(s.overflowX) || s.textOverflow === 'ellipsis' || (s.webkitLineClamp && s.webkitLineClamp !== 'none')) continue;
    if (e.clientWidth > 2 && e.scrollWidth > e.clientWidth + 3 && (e.innerText || '').trim()) { k++; add('Layout', 'hinweis', 'Text abgeschnitten: ' + sel(e), '«' + txt(e) + '» ist ' + e.scrollWidth + ' px breit, sichtbar ' + e.clientWidth + ' px', e, 'Layout|abgeschnitten|' + sel(e)); } }

  // 3. Platzhalter im sichtbaren Text
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), RE = /\b(undefined|NaN|Infinity)\b|\[object Object\]|\{\{|\$\{|%s\b|^\s*null\s*$/; let n, tn = 0;
  while ((n = w.nextNode()) && tn < 5) { if (!n.nodeValue || !RE.test(n.nodeValue)) continue; const p = n.parentElement; if (!p || !sichtbar(p) || p.closest('script,style,code,pre')) continue; tn++;
    const m = n.nodeValue.match(RE), i = m.index; add('Inhalt', 'fehler', 'Platzhalter im Text: «' + m[0] + '»', '…' + n.nodeValue.slice(Math.max(0, i - 30), i + 30).replace(/\s+/g, ' ') + '… in ' + sel(p), p, 'Inhalt|' + m[0] + '|' + sel(p)); }

  // 4. Kaputte Bilder (nur eigene Dateien; Fremddienste sind im Roboter abgefangen)
  for (const im of document.body.querySelectorAll('img')) { if (sichtbar(im) && im.complete && im.naturalWidth === 0 && im.src && im.src.startsWith(location.origin)) add('Inhalt', 'fehler', 'Bild lädt nicht: ' + (im.getAttribute('src') || '').slice(0, 60), sel(im), im, 'Bild|' + im.getAttribute('src')); }

  // 5. Bedienelemente: zu klein, ohne Beschriftung, verdeckt
  const bed = [...document.body.querySelectorAll('button,a[href],summary,[role=button],[role=tab],select,input:not([type=hidden])')].filter(sichtbar);
  const gruppe = {};
  // Tippfläche = Kasten des Elements, vergrössert um einen absolut gelegten ::before/::after (unsichtbare Trefferfläche, z. B. .ltm im Laktat-Diagramm)
  const tippGroesse = (e, r) => { let w = r.width, h = r.height; for (const ps of ['::before', '::after']) { const c = getComputedStyle(e, ps); if (c.content !== 'none' && c.position === 'absolute') { w = Math.max(w, parseFloat(c.width) || 0); h = Math.max(h, parseFloat(c.height) || 0); } }
    // Radio und Kontrollkästchen in einer Beschriftung: die ganze Zeile ist die Tippfläche (tippflaeche-label-1.0)
    if (e.tagName === 'INPUT' && /^(radio|checkbox)$/.test(e.type)) { const l = e.closest('label'); if (l) { const lr = l.getBoundingClientRect(); w = Math.max(w, lr.width); h = Math.max(h, lr.height); } }
    return Math.min(w, h); };
  for (const e of bed) { const r = rect(e), s = getComputedStyle(e); if (s.display === 'inline' && e.tagName === 'A') continue;
    if (opt.touch && Math.min(r.width, r.height) > 2 && Math.min(r.width, r.height) < 24 && tippGroesse(e, r) < 24) { const g = sel(e); (gruppe[g] = gruppe[g] || []).push(e); } }
  for (const g in gruppe) { const e = gruppe[g][0], r = rect(e); add('Bedienung', 'hinweis', 'Tippziel zu klein (' + Math.round(r.width) + '×' + Math.round(r.height) + ' px): ' + g, gruppe[g].length + '× vorhanden, z. B. «' + txt(e) + '»', e, 'Tippziel|' + g); }
  for (const e of bed) { if (e.tagName === 'BUTTON' && !txt(e) && !e.querySelector('img[alt]:not([alt=""])') && !e.getAttribute('title')) add('Bedienung', 'hinweis', 'Knopf ohne Beschriftung: ' + sel(e), 'weder Text noch aria-label noch title', e, 'Name|' + sel(e)); }
  const ov = document.querySelector('#v59-ov:not([hidden])'); let vk = 0;
  for (const e of bed) { if (vk > 4) break; const r = rect(e); if (getComputedStyle(e).pointerEvents === 'none') continue;
    let cx = r.left + r.width / 2, cy = r.top + r.height / 2; if (cx < 0 || cy < 0 || cx > W || cy > innerHeight) continue;
    // Mitte höchstens 2 px innerhalb der Kante einer scrollenden Fläche = abgeschnitten, nicht verdeckt (elementFromPoint rundet; strecken-1.0)
    let sichtX = true; for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) { const s = getComputedStyle(a); if (/(auto|scroll|hidden|clip)/.test(s.overflowY + s.overflowX)) { const q = rect(a); if (cx < q.left + 2 || cx > q.right - 2 || cy < q.top + 2 || cy > q.bottom - 2) { sichtX = false; break; } } } if (!sichtX) continue;
    const top = document.elementFromPoint(cx, cy); if (!top || top === e || e.contains(top) || top.contains(e)) continue; if (ov && !ov.contains(e)) continue; if (top.closest('[role=dialog],[aria-modal=true],.blatt-modal,#v59-ov,[class*="modal"]')) continue;     // ein offenes Blatt darf den Hintergrund verdecken
    let fest = false; for (let a = top; a && a !== document.body; a = a.parentElement) { const p = getComputedStyle(a).position; if (p === 'fixed' || p === 'sticky') { fest = true; break; } } if (fest) continue;     // unter fester Leiste durchgescrollt: normal
    vk++; add('Bedienung', 'fehler', 'Knopf wird verdeckt: ' + sel(e), '«' + txt(e) + '» liegt unter ' + sel(top) + ' «' + txt(top) + '»', e, 'Verdeckt|' + sel(e) + '|' + sel(top)); }

  // 6. Mini-Schrift, doppelte IDs
  let kf = 0; for (const e of document.body.querySelectorAll('*')) { if (kf > 2) break; if (!e.childNodes.length) continue; let own = ''; for (const c of e.childNodes) if (c.nodeType === 3) own += c.nodeValue; if (own.trim().length < 3) continue;
    if (parseFloat(getComputedStyle(e).fontSize) < 10 && sichtbar(e)) { kf++; add('Layout', 'hinweis', 'Schrift unter 10 px: ' + sel(e), '«' + own.trim().slice(0, 40) + '»', e, 'Schrift|' + sel(e)); } }
  // 7. Doppelte Einheit («41 min h»: die Zeit trägt ihre Einheit schon)
  let dq = 0; for (const e of document.body.querySelectorAll('*')) { if (dq > 2) break; if (!sichtbar(e) || e.childElementCount > 12) continue; const t = (e.innerText || '').replace(/\s+/g, ' ');
    if (t.length > 160 || !/\d\s*min\s+h\b/.test(t)) continue; if ([...e.children].some((k) => /\d\s*min\s+h\b/.test((k.innerText || '').replace(/\s+/g, ' ')))) continue;
    dq++; add('Inhalt', 'fehler', 'Doppelte Einheit im Text: ' + sel(e), '«' + t.match(/.{0,24}\d\s*min\s+h\b.{0,12}/)[0] + '»', e, 'Einheit|' + sel(e)); }
  // 8. Zerquetschter Text: ein Satz in einer winzigen Spalte (fast jedes Wort auf eigener Zeile), obwohl der Kasten darum viel breiter ist (quetsch-1.0, V9.92.0)
  let zq = 0; for (const e of document.body.querySelectorAll('b,small,span,p,div,em,strong')) { if (zq > 3) break; if (e.closest('svg,table')) continue;
    let own = ''; for (const c of e.childNodes) if (c.nodeType === 3) own += c.nodeValue; own = own.trim().replace(/\s+/g, ' '); if (own.split(' ').length < 3) continue;
    const r = rect(e); if (!(r.width > 0 && r.width < 70) || !sichtbar(e) || getComputedStyle(e).writingMode !== 'horizontal-tb') continue;
    const cs = getComputedStyle(e), lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.4; if (r.height < lh * 3.5) continue;
    const k = e.closest('button,li,.card') || e.parentElement; if (!k || rect(k).width < r.width * 3) continue;
    zq++; add('Layout', 'fehler', 'Text zerquetscht (fast jedes Wort auf eigener Zeile): ' + sel(e), '«' + own.slice(0, 50) + '» ist nur ' + Math.round(r.width) + ' px breit, der Kasten darum ' + Math.round(rect(k).width) + ' px', e, 'Layout|quetsch|' + sel(e)); }
  const ids = {}; for (const e of document.querySelectorAll('[id]')) ids[e.id] = (ids[e.id] || 0) + 1; const dop = Object.keys(ids).filter((i) => ids[i] > 1 && !i.startsWith('__'));
  if (dop.length) add('Code', 'hinweis', 'IDs mehrfach vergeben: ' + dop.length + ' (z. B. #' + dop.slice(0, 3).join(', #') + ')', 'Jede ID darf nur einmal vorkommen; sonst trifft ein Anker/Skript das falsche Element. Betroffen: ' + dop.slice(0, 12).map((i) => '#' + i + ' ×' + ids[i]).join(', '), document.getElementById(dop[0]), 'ID|' + dop[0].replace(/[0-9a-z]+$/i, ''));
  return aus; }"""

KANDIDATEN = r"""() => {
  const vis = (e) => { const r = e.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0)) return false; const s = getComputedStyle(e);
    return s.visibility !== 'hidden' && s.display !== 'none' && !e.closest('[hidden],[inert],[aria-hidden="true"]'); };
  document.querySelectorAll('[data-rb]').forEach((x) => x.removeAttribute('data-rb'));   // V9.99.102: alte Nummern weg – sonst trägt ein Knopf hinter einem Blatt (inert, nicht mehr Kandidat) die Nummer eines Knopfs im Blatt und der Tipp trifft den falschen
  const aus = []; let i = 0;
  for (const e of document.querySelectorAll('button, a[href^="#"], summary, [role=button], [role=tab], .chip')) {
    if (!vis(e) || e.closest('#leiste') || e.id === 'btn-einst' || e.matches('.btn-zurueck, .v7-zurueck') || e.disabled) continue;
    const label = ((e.getAttribute('aria-label') || e.innerText || e.title || '') + '').trim().replace(/\s+/g, ' ').slice(0, 60);
    const kurz = label.length <= 14 ? label : '', kl = (typeof e.className === 'string' ? e.className : '').trim().split(/\s+/).slice(0, 2).join('.');
    e.setAttribute('data-rb', String(i)); aus.push({ i, label, key: e.tagName.toLowerCase() + '.' + kl + '|' + kurz.replace(/\d+/g, '#') }); i++; }
  return aus; }"""

OFFEN = """() => { const ov = document.querySelector('#v59-ov:not([hidden])'); return { hash: location.hash, blatt: !!ov, plan: document.body.classList.contains('plan-aktiv'),
  titel: ov ? (ov.querySelector('.blatt-titel, h2, h3') || {}).textContent : '' }; }"""

SCROLLER = r"""() => { document.querySelectorAll('[data-rb-scroll]').forEach((x) => x.removeAttribute('data-rb-scroll')); const de = document.scrollingElement || document.documentElement;
  if (de.scrollHeight > innerHeight + 40) return { typ: 'doc', max: de.scrollHeight - innerHeight, h: innerHeight };
  let best = null, bm = 0;
  for (const e of document.body.querySelectorAll('*')) { const sh = e.scrollHeight - e.clientHeight; if (sh < 40) continue; const s = getComputedStyle(e); if (!/(auto|scroll)/.test(s.overflowY)) continue;
    const r = e.getBoundingClientRect(); if (r.width < innerWidth * 0.6 || r.height < innerHeight * 0.3 || r.bottom <= 0 || r.top >= innerHeight || e.closest('[hidden],[inert]')) continue; if (sh > bm) { bm = sh; best = e; } }
  if (!best) return null; best.setAttribute('data-rb-scroll', '1'); return { typ: 'el', max: bm, h: best.clientHeight }; }"""
SCROLLEN = """(a) => { const y = Math.round(a.y); if (a.typ === 'doc') window.scrollTo(0, y); else { const e = document.querySelector('[data-rb-scroll]'); if (e) e.scrollTop = y; } }"""
UMRANDEN = """(a) => { for (const i of a.refs) { const e = (window.__rb || [])[i]; if (e) { e.setAttribute('data-rb-alt', e.style.outline); e.style.outline = '3px solid #ff2d55'; e.style.outlineOffset = '-2px'; e.scrollIntoView({ block: 'center', inline: 'nearest' }); } } }"""
ENTRAEUMEN = """() => { document.querySelectorAll('[data-rb-alt]').forEach((e) => { e.style.outline = e.getAttribute('data-rb-alt'); e.removeAttribute('data-rb-alt'); }); }"""


def slug(t, n=48):
    return re.sub(r"[^A-Za-z0-9._-]+", "-", t.replace("ä", "ae").replace("ö", "oe").replace("ü", "ue").replace("Ä", "Ae").replace("Ö", "Oe").replace("Ü", "Ue")).strip("-")[:n] or "x"


def kuerze(t, n=300):
    t = " ".join(str(t).split())
    return t if len(t) <= n else t[: n - 1] + "…"


def fehlertext(e):
    zeilen = [z.strip() for z in str(e).splitlines() if z.strip()]
    extra = next((z for z in zeilen if "intercepts pointer events" in z), "") or next((z for z in zeilen if z.startswith(("- waiting for", "- locator resolved", "waiting for"))), "")
    return kuerze((zeilen[0] if zeilen else repr(e)) + (" – " + extra if extra else ""), 420)


class Abbruch(Exception):
    """Ein kritischer Schritt ist gescheitert: der Rest des Ablaufs ergibt keinen Sinn mehr."""


class Roboter:
    def __init__(self, ordner, args):
        self.ordner, self.args = ordner, args
        self.fehler_dir, self.galerie_dir, self.tmp = ordner / "fehler", ordner / "galerie", ordner / "_tmp"
        for d in (self.fehler_dir, self.galerie_dir, self.tmp):
            d.mkdir(parents=True, exist_ok=True)
        self.befunde, self.galerie, self.sitzungen = collections.OrderedDict(), [], []
        self.schritte, self.nr, self.fehlerbilder = 0, 0, 0
        self.aussen = collections.Counter()
        self.netz_zeilen = []          # netz-lauf-1.0: eine Zeile je echter Strecke für den Bericht
        self.start = time.time()
        class Leise(socketserver.ThreadingTCPServer):
            daemon_threads = True
            allow_reuse_address = True

            def handle_error(self, request, client_address):      # Chrome bricht abgefangene Anfragen ab: BrokenPipe ist hier normal
                pass
        srv = Leise(("127.0.0.1", 0), Still)
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        self.cdn_ok = self._cdn_pruefen()
        self.basis = f"http://127.0.0.1:{srv.server_address[1]}"
        self.pw = sync_playwright().start()
        self.br = self.pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"], headless=True)

    @staticmethod
    def _cdn_pruefen():
        """Ist das CDN mit Chart.js (und die Schrift) von hier erreichbar? Dann dürfen diese beiden Dienste durch, sonst fehlen Diagramme in den Bildern."""
        import urllib.request
        try:
            urllib.request.urlopen("https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js", timeout=4).read(64)
            return True
        except Exception:
            return False

    def schliessen(self):
        self.br.close()
        self.pw.stop()


class Sitzung:
    """Ein frischer Browser (eigene Daten) für ein Gerät und einen Ablauf."""

    def __init__(s, rb, geraet, name, video=False):
        s.rb, s.gname, s.g, s.name = rb, geraet, GERAETE[geraet], name
        g = s.g
        opt = dict(viewport={"width": g["w"], "height": g["h"]}, color_scheme=g["farbe"], service_workers="block", has_touch=g["touch"], is_mobile=g["touch"], device_scale_factor=g["dpr"])
        s.video_dir = None
        if video and not rb.args.ohne_video:
            s.video_dir = rb.tmp / f"video-{geraet}-{name}"
            opt.update(record_video_dir=str(s.video_dir), record_video_size={"width": g["w"], "height": g["h"]})
        s.ctx = rb.br.new_context(**opt)
        if g["hell"]:
            s.ctx.add_init_script("document.addEventListener('DOMContentLoaded', () => document.documentElement.setAttribute('data-theme', 'light'));")
        s.ctx.route("**/*", s._route)
        s.p = s.ctx.new_page()
        s.p.set_default_timeout(6000)
        s.meldungen, s.gelesen = [], 0
        s.mock = None      # strecken-1.0: Attrappe für BRouter/swisstopo (nur im Ablauf «strecken»)
        s.frames = collections.deque(maxlen=8)
        s.schritt_name, s.ansicht_name, s.nr_bild, s.hatte_fehler = "Start", "heute", 0, False
        s.p.on("console", s._konsole)
        s.p.on("pageerror", lambda e: s.meldungen.append(("pageerror", kuerze(str(e), 400))))
        s.p.on("response", s._antwort)
        s.p.on("dialog", lambda d: (s.meldungen.append(("dialog", f"{d.type}: {kuerze(d.message, 160)}")), d.dismiss()))
        s.ctx.on("page", lambda pg: pg.close() if pg != s.p else None)
        rb.sitzungen.append(s)

    # ---- Netz: Karten-Attrappe, Fremddienste abfangen ----
    def _route(s, route):
        u = route.request.url
        if u.startswith(s.rb.basis):
            return route.continue_()
        s.rb.aussen[urlparse(u).netloc] += 1
        if s.rb.cdn_ok and "maplibre" not in u and any(h in u for h in ("cdnjs.cloudflare.com", "fonts.googleapis.com", "fonts.gstatic.com")):
            return route.continue_()
        if u.endswith("maplibre-gl.js"):
            return route.fulfill(status=200, content_type="application/javascript", body=ATTRAPPE)
        if u.endswith("maplibre-gl.css"):
            return route.fulfill(status=200, content_type="text/css", body="")
        if "wmts.geo.admin.ch" in u:
            return route.fulfill(status=200, content_type="image/png", body=PNG)
        if s.rb.args.netz:             # netz-lauf-1.0: alles ausser der Karte geht wirklich ins Netz (nur Demo-Daten, nie echte)
            return route.continue_()
        if s.mock is not None:         # strecken-1.0: BRouter antwortet mit der echten Testantwort aus tests/fixtures, swisstopo bleibt zu; jede Anfrage wird gemerkt
            kopf = {"access-control-allow-origin": "*"}
            if "brouter.de" in u:
                s.mock["brouter"].append(u)
                if u.endswith("/profile"):
                    return route.fulfill(status=200, content_type="application/json", headers=kopf, body='{"profileid":"custom_test"}')
                return route.fulfill(status=200, content_type="application/json", headers=kopf, body=s.mock["antwort"])
            if "SearchServer" in u:
                return route.fulfill(status=200, content_type="application/json", headers=kopf, body='{"results":[]}')
            if "api3.geo.admin.ch" in u:
                s.mock["swisstopo"].append(u)
        route.abort()

    def _konsole(s, m):
        if m.type == "error" and not any(r in m.text for r in RAUSCH):
            s.meldungen.append(("console", kuerze(m.text, 400)))

    def _antwort(s, r):
        if r.url.startswith(s.rb.basis) and r.status >= 400 and "favicon" not in r.url:
            s.meldungen.append(("netz", f"HTTP {r.status}: {r.url[len(s.rb.basis):]}"))

    # ---- Befunde ----
    def melde(s, art, schwere, titel, detail="", refs=None, schluessel=None, dom="", bild=True):
        rb = s.rb
        key = schluessel or f"{art}|{titel}"
        ort = f"{s.gname} · {s.name} · {s.ansicht_name} · {s.schritt_name}"
        if key in rb.befunde:
            b = rb.befunde[key]
            b["anzahl"] += 1
            if ort not in b["orte"] and len(b["orte"]) < 14:
                b["orte"].append(ort)
            return b
        rb.nr += 1
        b = dict(id=f"B{rb.nr:03d}", art=art, schwere=schwere, titel=titel, detail=detail, geraet=s.gname, ablauf=s.name, ansicht=s.ansicht_name, schritt=s.schritt_name, anzahl=1, orte=[ort],
                 dom=dom, konsole=[t for _, t in s.meldungen[-6:]], bilder=[], video="")
        rb.befunde[key] = b
        if schwere == "fehler":
            s.hatte_fehler = True
        if bild and rb.fehlerbilder < 140:
            rb.fehlerbilder += 1
            try:
                if refs:
                    s.p.evaluate(UMRANDEN, {"refs": refs})
                    s.p.wait_for_timeout(120)
                pfad = rb.fehler_dir / f"{b['id']}-{slug(titel, 40)}.png"
                s.p.screenshot(path=str(pfad))
                b["bilder"].append(str(pfad.relative_to(rb.ordner)))
                if refs:
                    s.p.evaluate(ENTRAEUMEN)
                if schwere == "fehler" and len(s.frames) > 1:
                    b["bilder"].append(s.filmstreifen(rb.fehler_dir / f"{b['id']}-verlauf.jpg"))
            except Exception as e:                  # Bild ist Zugabe: nie den Lauf wegen eines Bildes abbrechen
                b["detail"] += f" (kein Bild: {fehlertext(e)})"
        return b

    def filmstreifen(s, pfad):
        from io import BytesIO
        from PIL import Image, ImageDraw, ImageFont
        schrift = ImageFont.load_default(13)
        bilder = [(Image.open(BytesIO(d)).convert("RGB"), t) for d, t in list(s.frames)[-6:]]
        h = 360
        kachel = [(im.resize((max(1, int(im.width * h / im.height)), h)), t) for im, t in bilder]
        out = Image.new("RGB", (sum(k.width for k, _ in kachel) + 6 * len(kachel), h + 26), "#222")
        x, dr = 0, None
        dr = ImageDraw.Draw(out)
        for k, t in kachel:
            out.paste(k, (x, 26))
            dr.text((x + 4, 5), kuerze(t, max(8, k.width // 7)), fill="#ffd60a", font=schrift)
            x += k.width + 6
        out.save(pfad, quality=70)
        return str(pfad.relative_to(s.rb.ordner))

    def frame(s, label=""):
        try:
            s.frames.append((s.p.screenshot(type="jpeg", quality=50, scale="css"), kuerze(label or s.schritt_name, 60)))
        except Exception:
            pass

    def konsole_pruefen(s):
        neu, s.gelesen = s.meldungen[s.gelesen:], len(s.meldungen)
        for art, t in neu:
            if art == "dialog":
                continue
            ig = "ResizeObserver" in t
            s.melde("Konsole", "hinweis" if ig else "fehler", kuerze(t, 110), t, schluessel="Konsole|" + re.sub(r"\d+", "#", t)[:140], bild=not ig)

    @contextlib.contextmanager
    def schritt(s, name, kritisch=False):
        s.schritt_name = name
        s.rb.schritte += 1
        try:
            yield
        except Abbruch:
            raise
        except Exception as e:
            s.melde("Ablauf", "fehler", f"Schritt fehlgeschlagen: {name}", fehlertext(e), schluessel=f"Ablauf|{s.gname}|{s.name}|{name}")
            if kritisch:
                raise Abbruch(name)
        finally:
            s.frame(name)
            s.konsole_pruefen()

    def pruefe(s, name, ok, info=""):
        s.rb.schritte += 1
        if not ok:
            s.melde("Prüfung", "fehler", f"Erwartung nicht erfüllt: {name}", info, schluessel=f"Prüfung|{s.gname}|{s.name}|{name}")
        return ok

    # ---- Seite ----
    def laden(s, ansicht="heute"):
        s.p.goto(f"{s.rb.basis}/demo.html#{ansicht}", wait_until="load")
        s.p.wait_for_selector("#leiste button", state="visible", timeout=15000)
        s.p.wait_for_timeout(500)
        s.ansicht_name = ansicht

    def ansicht(s, name):
        s.ansicht_name = name
        s.p.evaluate("(h) => { location.hash = '#' + h; }", name)
        s.p.wait_for_timeout(450)

    def neu(s, ansicht=None):
        """Zurück auf einen sauberen Zustand: Seite neu laden (Blätter zu, Entwürfe weg)."""
        s.p.evaluate("(h) => { location.hash = '#' + h; }", ansicht or s.ansicht_name)
        s.p.reload(wait_until="load")
        s.p.wait_for_selector("#leiste button", state="visible", timeout=15000)
        s.p.wait_for_timeout(450)

    def tippe(s, ziel, name=None, **kw):
        """Antippen wie ein Mensch (bei Touch ein Tap); ziel = Locator oder Text."""
        loc = s.p.get_by_text(ziel, exact=False).first if isinstance(ziel, str) else ziel
        loc.scroll_into_view_if_needed(timeout=3000)
        s.klick(loc, **kw)
        s.p.wait_for_timeout(350)
        s.frame(name or (ziel if isinstance(ziel, str) else "Tipp"))

    def klick(s, loc, **kw):
        """Auf dem Handy ein echter Tipp (Touch), am Desktop ein Mausklick."""
        loc.tap(**kw) if s.g["touch"] else loc.click(**kw)

    def zustand(s):
        return s.p.evaluate(OFFEN)

    def pruefen_layout(s):
        for f in s.p.evaluate(DETEKTOR, {"touch": s.g["touch"], "w": s.g["w"]}):
            s.melde(f["art"], f["schwere"], f["titel"], f["detail"], refs=f["refs"], schluessel=f["schluessel"], dom=f["dom"])

    def bild(s, name, scroll=None):
        """Galerie: Bildschirm und (je nach Gerät) die nächsten Bildschirme beim Scrollen. Rückgabe: Pfade."""
        scroll = s.g["scroll"] if scroll is None else scroll
        s.nr_bild += 1
        basis = s.rb.galerie_dir / s.gname / s.name
        basis.mkdir(parents=True, exist_ok=True)
        pfade = []

        def knips(buchstabe):
            pf = basis / f"{s.nr_bild:03d}-{slug(name, 36)}{buchstabe}.jpg"
            s.p.screenshot(path=str(pf), type="jpeg", quality=62)
            pfade.append(str(pf.relative_to(s.rb.ordner)))
        knips("")
        if scroll > 1:
            sc = s.p.evaluate(SCROLLER)
            if sc:
                for k in range(1, scroll):
                    y = k * sc["h"] * 0.85
                    if y > sc["max"] + sc["h"] * 0.2:
                        break
                    s.p.evaluate(SCROLLEN, {"typ": sc["typ"], "y": y})
                    s.p.wait_for_timeout(180)
                    knips("-" + "bcdefg"[k - 1])
                s.p.evaluate(SCROLLEN, {"typ": sc["typ"], "y": 0})
        s.rb.galerie.append(dict(geraet=s.gname, ablauf=s.name, ansicht=s.ansicht_name, name=name, bilder=pfade))
        return pfade

    def lage(s, name, scroll=None):
        """Standardaufnahme eines Zustands: Layout prüfen, Konsole lesen, Galerie-Bilder."""
        s.p.wait_for_timeout(250)
        s.pruefen_layout()
        s.konsole_pruefen()
        return s.bild(name, scroll)

    def schliessen(s):
        try:
            video = s.p.video
            s.ctx.close()
            if s.video_dir is not None and video is not None:
                pf = pathlib.Path(video.path())
                if s.hatte_fehler and pf.exists():
                    ziel = s.rb.fehler_dir / "video" / f"{s.gname}-{s.name}.webm"
                    ziel.parent.mkdir(exist_ok=True)
                    shutil.move(str(pf), ziel)
                    for b in s.rb.befunde.values():
                        if b["geraet"] == s.gname and b["ablauf"] == s.name and b["schwere"] == "fehler":
                            b["video"] = str(ziel.relative_to(s.rb.ordner))
        except Exception:
            pass


# ---------------------------------------------------------------------------------------------------------------------------------------------------------------
# Abläufe. Jeder bekommt einen frischen Browser (eigene Daten) und läuft auf jedem gewählten Gerät.
ANSICHT_TEXT = """(v) => { const e = document.getElementById('view-' + v); if (!e) return -1; const r = e.getBoundingClientRect();
  return (r.width > 0 && r.height > 0 && !e.hidden && !e.closest('[hidden]')) ? e.innerText.trim().length : 0; }"""
ALLE_ANSICHTEN = "[...document.querySelectorAll('[id^=view-]')].map((e) => e.id.slice(5))"


def blatt_zu(s):
    """Blatt schliessen wie ein Mensch: Escape, sonst Zurück/Abbrechen/Schliessen."""
    s.p.keyboard.press("Escape")
    s.p.wait_for_timeout(250)
    for name in ("Abbrechen", "Schliessen", "Zurück"):
        if not s.zustand()["blatt"]:
            return
        loc = s.p.locator("#v59-ov").get_by_role("button", name=name).first
        if loc.count():
            with contextlib.suppress(Exception):
                s.klick(loc, timeout=1500)
                s.p.wait_for_timeout(250)


def finde(s, key, label="", nth=0):
    treffer = [c for c in s.p.evaluate(KANDIDATEN) if c["key"] == key and (not label or c["label"] == label)]
    return s.p.locator(f'[data-rb="{treffer[nth]["i"]}"]') if len(treffer) > nth else None


def sz_rundgang(s):
    """Jede Ansicht der Seite öffnen: Navigation, Layout-Prüfung, Bilder."""
    s.laden("heute")
    nur = [a for a in s.rb.args.ansichten.split(",") if a]
    with s.schritt("Start: Seite lädt", kritisch=True):
        s.pruefe("Titel enthält «Demo»", "Demo" in s.p.title(), s.p.title())
        s.lage("Start Heute")
    for name in ("Home", "Kalender", "Plan", "Analyse", "Karte", "Profil"):
        with s.schritt(f"Leiste: {name} antippen"):
            s.klick(s.p.locator("#leiste").get_by_role("button", name=name, exact=True))
            s.p.wait_for_timeout(500)
            s.ansicht_name = name.lower()
            s.pruefe(f"Leiste {name}: Hash passt", name.lower() in s.p.evaluate("location.hash").lower() or name in ("Home", "Karte"), s.p.evaluate("location.hash"))
    for v in [v for v in s.p.evaluate(ALLE_ANSICHTEN) if not nur or v in nur]:
        with s.schritt(f"Ansicht #{v} öffnen"):
            s.ansicht(v)
            n = s.p.evaluate(ANSICHT_TEXT, v)
            if n == 0:
                s.melde("Ansicht", "fehler", f"Ansicht #{v} öffnet nicht (nicht sichtbar)", f"#view-{v} hat keine Fläche oder ist hidden, Hash {s.p.evaluate('location.hash')}", schluessel=f"Ansicht|{v}|zu")
            elif 0 < n < 25:
                s.melde("Ansicht", "hinweis", f"Ansicht #{v} fast leer ({n} Zeichen)", s.p.evaluate("(v) => document.getElementById('view-' + v).innerText", v), schluessel=f"Ansicht|{v}|leer")
            s.lage(f"Ansicht {v}")
    with s.schritt("Einstellungen (Profil) öffnen"):
        s.neu("profil")
        s.klick(s.p.locator("#profil-seite [data-esz=einstellungen]"))
        s.p.wait_for_timeout(400)
        s.lage("Einstellungen")
        blatt_zu(s)


def sz_antippen(s):
    """Wie ein Affe mit Plan: jeden Knopf je Ansicht antippen, Blätter öffnen und dort weiter antippen. Prüft nach jedem Tipp Layout und Konsole."""
    rb, ende = s.rb, time.time() + s.rb.args.zeit
    s.laden("heute")
    global_gesehen, getippt = set(), 0
    ansichten = [v for v in s.p.evaluate(ALLE_ANSICHTEN) if not s.rb.args.ansichten or v in s.rb.args.ansichten.split(",")]

    def zuruck(v, pfad):
        s.neu(v)
        for key, label, nth in pfad:
            loc = finde(s, key, label, nth)
            if loc is None:
                return False
            s.klick(loc, timeout=2500)
            s.p.wait_for_timeout(300)
        return True

    def erkunde(v, pfad, tiefe):
        nonlocal getippt
        if not zuruck(v, pfad):
            return
        wahl, zaehl = [], collections.Counter()
        for c in s.p.evaluate(KANDIDATEN):
            if NICHT_ANTIPPEN.search(c["label"]):
                continue
            semantisch = bool(c["key"].split("|")[1])
            if tiefe == 1 and semantisch and c["key"] in global_gesehen:
                continue
            if zaehl[c["key"]] >= (2 if tiefe == 1 else 1) or len(wahl) >= (14 if tiefe == 1 else rb.args.kinder):
                continue
            wahl.append((c["key"], c["label"], zaehl[c["key"]], semantisch))
            zaehl[c["key"]] += 1
        for key, label, nth, semantisch in wahl:
            if time.time() > ende:
                return
            if semantisch and tiefe == 1:
                global_gesehen.add(key)
            with s.schritt(f"Antippen {' › '.join([p[1] or p[0] for p in pfad] + [label or key])}"):
                loc = finde(s, key, label, nth)
                if loc is None:
                    continue
                vorher = s.zustand()
                try:
                    s.klick(loc, timeout=2500)
                except Exception as e:
                    if "intercepts pointer events" in str(e):
                        s.melde("Bedienung", "fehler", f"Knopf nicht antippbar (verdeckt): «{label or key}»", fehlertext(e), schluessel=f"Verdeckt|{v}|{key}")
                    continue
                getippt += 1
                s.p.wait_for_timeout(320)
                if s.p.locator('[role="alertdialog"]').count():      # V9.99.63 loeschen-dialog-1.0: Rückfrage «… löschen?» abbrechen wie ein Mensch (Escape), nie bestätigen
                    s.p.keyboard.press("Escape")
                    s.p.wait_for_timeout(250)
                s.frame(f"{label or key}")
                nachher = s.zustand()
                s.pruefen_layout()
                geaendert = nachher["hash"] != vorher["hash"] or nachher["blatt"] != vorher["blatt"] or nachher["plan"] != vorher["plan"]
                if geaendert:
                    s.bild(f"{v} › " + (label or key), scroll=1)
                    if tiefe < rb.args.tiefe and nachher["blatt"] and nachher["hash"] == vorher["hash"]:
                        erkunde(v, pfad + [(key, label, nth)], tiefe + 1)
                    zuruck(v, pfad)

    for v in ansichten:
        if time.time() > ende:
            s.melde("Roboter", "hinweis", f"Zeitgrenze erreicht: Antippen ab #{v} nicht mehr gelaufen", f"--zeit {rb.args.zeit} s", schluessel=f"Roboter|zeit|{s.gname}", bild=False)
            break
        s.ansicht_name = v
        erkunde(v, [], 1)
    s.melde("Roboter", "info", f"Antippen: {getippt} Tipps auf {s.gname}", "", schluessel=f"Roboter|tipps|{s.gname}", bild=False)


def durchgehen(s, ansicht, oeffner, name, cap=8):
    """Öffnet mit oeffner() ein Blatt oder eine Unteransicht und tippt dort der Reihe nach jeden Eintrag an; nach jedem Eintrag wird neu geöffnet."""
    def auf():
        s.neu(ansicht)
        oeffner()
        s.p.wait_for_timeout(350)
    auf()
    s.lage(name)
    eintraege = [(c["key"], c["label"]) for c in s.p.evaluate(KANDIDATEN) if not NICHT_ANTIPPEN.search(c["label"])][:cap]
    for key, label in eintraege:
        with s.schritt(f"{name} → {label or key}"):
            auf()
            loc = finde(s, key, label)
            if loc is None:
                continue
            s.klick(loc, timeout=2500)
            s.p.wait_for_timeout(400)
            s.lage(f"{name} › {label or key}", scroll=2)


def tagesblatt_auf(s, nr=14):
    s.neu("kalender")
    loc = s.p.locator(".k4-mehr").nth(nr)
    loc.scroll_into_view_if_needed()
    s.klick(loc)
    s.p.wait_for_selector("#v59-ov:not([hidden])", timeout=4000)
    s.p.wait_for_timeout(300)


def sz_kalender(s):
    """Kalender: Ansichten, Tagesblatt, Verfügbarkeit, Eigene Aktivität planen (mit Gegenprobe), Bearbeiten-Modus."""
    s.laden("kalender")
    with s.schritt("Kalender öffnen: Wochenstreifen und Liste", kritisch=True):
        s.pruefe("Wochenstreifen zeigt mindestens 7 Tage", s.p.locator(".k4-r-t").count() >= 7, f"gefunden: {s.p.locator('.k4-r-t').count()}")
        s.pruefe("Liste zeigt Einheiten", s.p.locator(".k4-e").count() > 0)
        s.lage("Kalender Start")
    for label, sel in (("Zyklus", 'button[aria-label^="Zyklus"]'), ("Liste", 'button[aria-label^="Liste"]'), ("Monat", "button.k4-griff")):
        with s.schritt(f"Kalender: Ansicht {label}"):
            s.klick(s.p.locator(sel).first)
            s.p.wait_for_timeout(450)
            s.lage(f"Kalender {label}")
    with s.schritt("Kalender: «Heute» springt zurück"):
        s.klick(s.p.locator("#cal-today"))
        s.p.wait_for_timeout(300)
    with s.schritt("Tagesblatt öffnen", kritisch=True):
        tagesblatt_auf(s)
        s.pruefe("Tagesblatt ist ein Blatt", s.zustand()["blatt"])
        s.lage("Tagesblatt")
    with s.schritt("Tagesblatt: Verfügbarkeit mit dem Regler ändern"):
        regler = s.p.locator('#v59-ov input[type=range]').first
        soll = s.p.evaluate("""(e) => { const v = String(Math.round((+e.min + +e.max) / 2)); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); return v; }""", regler.element_handle())
        s.p.wait_for_timeout(500)
        s.pruefe(f"Regler behält die Mitte ({soll})", regler.input_value() == soll, f"Wert jetzt {regler.input_value()}")
        s.lage("Tagesblatt nach Verfügbarkeit")
    with s.schritt("Eigene Aktivität planen und im Kalender wiederfinden"):
        tagesblatt_auf(s)
        s.tippe("Eigene Aktivität planen")
        s.p.get_by_placeholder("z. B. Velo zur Arbeit").fill("Robo-Test Velo")
        s.klick(s.p.locator("#v59-ov button.chip").filter(has_text=re.compile(r"^\s*Rad\s*$")).first)
        s.lage("Eigene Aktivität: Formular")
        s.klick(s.p.locator("#v59-ov button.primary").filter(has_text=re.compile(r"Planen")).first)
        s.p.wait_for_timeout(700)
        s.pruefe("Neue Aktivität steht danach im Kalender", "Robo-Test Velo" in s.p.evaluate("document.body.innerText"), "«Robo-Test Velo» nirgends im sichtbaren Text")
        s.lage("Nach Planen")
    with s.schritt("Bearbeiten-Modus: öffnen, Woche anpassen, verwerfen"):
        s.neu("kalender")
        s.klick(s.p.locator("#kal-bearb"))
        s.p.wait_for_selector(".k4-eb-ok", state="visible", timeout=3000)
        s.lage("Bearbeiten-Modus")
        s.klick(s.p.locator(".k4-fab-a").first)
        s.p.wait_for_timeout(500)
        s.lage("Woche anpassen")
        blatt_zu(s)
        s.klick(s.p.locator(".k4-eb-x").first)
        s.p.wait_for_timeout(500)
        if s.zustand()["blatt"]:
            s.lage("Verwerfen-Rückfrage")
            for t in ("Verwerfen", "Ja", "OK"):
                b = s.p.locator("#v59-ov").get_by_role("button", name=t).first
                if b.count():
                    s.klick(b)
                    break
        s.p.wait_for_timeout(400)
        s.pruefe("Bearbeiten-Modus ist beendet (Speichern-Knopf weg)", not s.p.locator(".k4-eb-ok").is_visible())


def sz_plan(s):
    """Plan und Einstellungen: Phasen, «Plan verwalten» mit allen Unteransichten, Einstellungen-Blatt mit jedem Eintrag."""
    s.laden("plan")
    with s.schritt("Plan öffnen", kritisch=True):
        s.pruefe("Plan zeigt Phasen", s.p.locator(".pl-ph-k").count() > 0)
        s.lage("Plan Start")
    with s.schritt("Plan: erste Phase öffnen (Phasenblatt mit Wochen)"):
        s.tippe(s.p.locator(".pl-ph-k").first)
        s.pruefe("Phasenblatt zeigt Wochen mit Pille", s.p.locator("#v59-ov .pb-w .pb-pille").count() > 0)
        s.lage("Phase")
        for _ in range(2):                                       # ‹ › blättern, solange es weitere Phasen gibt
            nxt = s.p.locator("#v59-ov .pb-pf[data-pb='1']")
            if nxt.count() and nxt.is_enabled():
                s.tippe(nxt)
        blatt_zu(s)
    with s.schritt("Plan: Alle anzeigen (volle Phasenliste)"):
        if s.p.locator(".pl-alle").count():
            s.tippe(s.p.locator(".pl-alle").first)
            s.pruefe("volle Liste zeigt Einträge", s.p.locator("#v59-ov .pl-voll .pl-st").count() > 0)
            s.lage("Phasen alle")
            blatt_zu(s)
    durchgehen(s, "plan", lambda: s.klick(s.p.get_by_role("button", name="Plan verwalten").first), "Plan verwalten", cap=8)
    durchgehen(s, "plan", lambda: s.klick(s.p.get_by_role("button", name="Sonderphase").first), "Sonderphase", cap=4)
    durchgehen(s, "profil", lambda: s.klick(s.p.locator("#profil-seite [data-esz=einstellungen]")), "Einstellungen", cap=8)


def sz_laktat(s):
    """Laktat: Analyse-Ansicht, Rad/Lauf, Filter, Test starten mit jeder Vorlage."""
    s.laden("laktat")
    with s.schritt("Laktat öffnen", kritisch=True):
        s.lage("Laktat Start")
    for name in ("Lauf", "Rad", "Stufentests", "Einzelmessungen", "Alle"):
        with s.schritt(f"Laktat: «{name}» wählen"):
            s.klick(s.p.get_by_role("button", name=name, exact=True).first)
            s.p.wait_for_timeout(350)
            s.lage(f"Laktat {name}", scroll=1)
    durchgehen(s, "laktat", lambda: s.klick(s.p.locator("#lz-start")), "Test starten", cap=5)


def sz_training(s):
    """Training planen: Tagesblatt → «Training planen» → jede Sportart (Schwimmen, Rad, Laufen, drinnen, Kraft, draussen)."""
    s.laden("kalender")
    durchgehen(s, "kalender", lambda: (tagesblatt_auf(s), s.tippe("Training planen")), "Training planen", cap=10)


# Sportart → (Gruppe in der Sportleiste, Unterknopf, erwartete Teile der BRouter-Adresse). Quelle: RT.SPORTS / RT.engineFor in js/route.js.
STRECKEN = [
    ("skitour", None, "skitour", None),
    ("wandern", None, "wandern", ["profile=hiking-mountain", "profile:SAC_scale_limit=3", "profile:SAC_scale_preferred=1"]),
    ("laufen", "laufen", "laufen", ["profile=hiking-mountain", "profile:SAC_scale_limit=1"]),
    ("laufen", "trail", "trail", ["profile=hiking-mountain", "profile:SAC_scale_limit=3", "profile:SAC_scale_preferred=2"]),
    ("rad", "rennrad", "rennrad", ["profile=custom_"]),
    ("rad", "gravel", "gravel", ["profile=gravel", "profile:prefer_unpaved_paths=1"]),
    ("rad", "mtb", "mtb", ["profile=mtb", "profile:StrictNOBicycleaccess=1"]),
]


def sz_strecken(s):
    """Strecken je Sportart (strecken-1.0): Planer öffnen, Sportart wählen, Start und Ziel setzen, Einwilligung geben, Route anzeigen lassen, Details öffnen.
    Geprüft wird die Bedienung und die Zusammenarbeit: richtiges BRouter-Profil und richtige Parameter je Sportart, Zahlen endlich und grösser als 0, nichts Abgeschnittenes.
    NICHT geprüft (geht ohne Internet nicht): ob BRouter eine gute Strecke findet. Dazu liefert der Roboter eine echte, aufgezeichnete Antwort (tests/fixtures), für jede Sportart dieselbe."""
    if s.rb.args.netz:
        return sz_strecken_netz(s)
    fx = json.loads((ROOT / "tests" / "fixtures" / "brouter_dreieich_wandern.json").read_text(encoding="utf-8"))
    punkte = fx["punkte"]
    s.mock = dict(brouter=[], swisstopo=[], antwort=json.dumps(fx["antworten"][0]))
    for gruppe, unter, sport, erwartet in STRECKEN:
        s.mock["brouter"].clear()
        s.mock["swisstopo"].clear()
        with s.schritt(f"Strecke {sport}"):
            s.p.goto("about:blank")          # sonst lädt goto bei gleicher Adresse nicht neu und der Planer bliebe offen
            s.laden("karte")
            s.p.wait_for_selector("#btn-plan", state="visible", timeout=8000)
            s.klick(s.p.locator("#btn-plan"))
            s.p.wait_for_timeout(500)
            s.klick(s.p.locator(f"#rp-sport2 [data-g={gruppe}]"))
            s.p.wait_for_timeout(300)
            if unter:
                s.klick(s.p.locator(f"#rp-sports [data-s={unter}]"))
                s.p.wait_for_timeout(300)
            s.pruefe(f"{sport}: Sportart ist gewählt", s.p.evaluate("window.RTUI.state().sport") == sport, str(s.p.evaluate("window.RTUI.state().sport")))
            for i in (0, 1):
                s.p.evaluate("(p) => window.RTUI.mapClick({ lngLat: { lng: p[0], lat: p[1] }, point: { x: 0, y: 0 } })", punkte[i])
                s.p.wait_for_timeout(300)
            if s.p.evaluate("(() => { const c = document.getElementById('rp-consent'); return !!c && !c.hidden; })()"):
                s.lage(f"Einwilligung {sport}", scroll=1)
                s.klick(s.p.locator("#rp-ok"))
                s.p.wait_for_timeout(800)
            try:
                s.p.wait_for_function("window.RTUI.route() || window.RTUI.state().error", timeout=9000)
            except Exception:
                pass
            s.p.wait_for_timeout(500)
            r = s.p.evaluate("(() => { const r = window.RTUI.route(); const e = window.RTUI.state().error; return { route: !!r, L: r ? r.L : null, up: r && r.profile ? r.profile.up : null, fehler: e ? (e.text ? e.text + (e.detail ? ' · ' + e.detail : '') : String(e.message || e)) : null, mini: (document.getElementById('rp-mini') || {}).textContent || '' }; })()")
            if sport == "skitour":
                s.pruefe("skitour: fragt swisstopo (Skitourenrouten) und nicht BRouter", bool(s.mock["swisstopo"]) and not s.mock["brouter"], f"swisstopo={len(s.mock['swisstopo'])}, brouter={len(s.mock['brouter'])}")
            else:
                s.pruefe(f"{sport}: Route kam an", r["route"], str(r["fehler"]))
                routen = [u for u in s.mock["brouter"] if "lonlats=" in u]
                s.pruefe(f"{sport}: BRouter wurde gefragt", bool(routen), "keine Anfrage")
                if routen and erwartet:
                    fehlt = [x for x in erwartet if not all(x in u for u in routen)]
                    if sport == "rennrad" and fehlt and all("profile=fastbike" in u for u in routen):
                        fehlt = []            # Profil-Upload nicht angekommen: Rückfall auf fastbike ist erlaubt
                    s.pruefe(f"{sport}: richtiges BRouter-Profil und Parameter in jeder Anfrage", not fehlt, f"fehlt: {fehlt}; Beispiel: {routen[0][-220:]}")
                if r["route"]:
                    ok = isinstance(r["L"], (int, float)) and r["L"] > 0 and isinstance(r["up"], (int, float)) and r["up"] >= 0
                    s.pruefe(f"{sport}: Länge grösser als 0 und Aufstieg nicht negativ", ok, f"L={r['L']} up={r['up']}")
                    s.pruefe(f"{sport}: Leiste zeigt km, Aufstieg und Abstieg", "km" in r["mini"] and "↑" in r["mini"] and "↓" in r["mini"], r["mini"][:120])
            s.lage(f"Strecke {sport}", scroll=1)
            if s.p.locator("#rp-det-btn").is_visible():
                s.klick(s.p.locator("#rp-det-btn"))
                s.p.wait_for_timeout(500)
                s.lage(f"Strecke {sport} Details", scroll=2)
    s.mock = None


# Echte Strecken (netz-lauf-1.0): je Sportart zwei öffentliche Orte in den Alpen und im Mittelland (keine privaten Adressen). Prüft, ob BRouter/swisstopo wirklich antworten und ob das Ergebnis plausibel ist.
# (Gruppe, Unterknopf, Sportart, [(Name, Start lng/lat, Ziel lng/lat), …], höchster Anteil unbefestigt in %, tiefster Anteil unbefestigt in %)
STRECKEN_NETZ = [
    ("rad", "rennrad", "rennrad", [("Thusis–Lenzerheide", (9.4393, 46.6978), (9.5560, 46.7284)), ("Zürich Enge–Meilen", (8.5310, 47.3640), (8.6370, 47.2700)), ("Zürich Enge–Rapperswil", (8.5310, 47.3640), (8.8223, 47.2266))], 15, None),
    ("rad", "gravel", "gravel", [("Zürich Enge–Albis", (8.5310, 47.3640), (8.5218, 47.2943)), ("Bad Ragaz–Maienfeld", (9.5025, 47.0000), (9.5300, 47.0030))], None, None),
    ("rad", "mtb", "mtb", [("Flims–Trin", (9.2711, 46.8333), (9.3150, 46.8310)), ("Davos–Schatzalp", (9.8370, 46.7957), (9.8212, 46.7937))], None, None),
    ("wandern", None, "wandern", [("Davos Dorf–Schatzalp", (9.8450, 46.8030), (9.8212, 46.7937)), ("Pontresina–Muottas Muragl", (9.9014, 46.4912), (9.9030, 46.5000))], None, None),
    ("laufen", "laufen", "laufen", [("Zürichsee Bürkliplatz–Zürichhorn", (8.5412, 47.3660), (8.5517, 47.3535)), ("Luzern Seebrücke–Verkehrshaus", (8.3080, 47.0500), (8.3400, 47.0520))], None, None),
    ("laufen", "trail", "trail", [("Pontresina–Lej da Staz", (9.9014, 46.4912), (9.8820, 46.4960)), ("Flims–Caumasee", (9.2711, 46.8333), (9.2830, 46.8400))], None, None),
    ("skitour", None, "skitour", [("Parkplatz St. Martin–Piz Titschal", (9.0616, 46.7413), (9.0304, 46.7082)), ("Arosa–Weisshorn", (9.6730, 46.7790), (9.6860, 46.7970))], None, None),
]


def antworttext(rs):
    try:
        return " ".join(rs.text().split())[:200]
    except Exception as e:
        return f"(Text nicht lesbar: {type(e).__name__})"


def luftlinie_m(a, b):
    import math
    p1, p2 = math.radians(a[1]), math.radians(b[1])
    dl = math.radians(b[0] - a[0])
    x = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 12742000 * math.asin(math.sqrt(x))


NETZ_AUSWERTUNG = """(() => { const r = window.RTUI.route(), e = window.RTUI.state().error;
  if (!r) return { route: false, fehler: e ? (e.text ? e.text + (e.detail ? ' · ' + e.detail : '') : String(e.message || e)) : null };
  const segs = r.segs || [], L = r.L || 1, teil = (re) => segs.filter((q) => re.test(String(q.surface))).reduce((x, q) => x + (q.d1 - q.d0), 0);
  return { route: true, L: r.L, up: r.profile ? r.profile.up : null, down: r.profile ? r.profile.down : null, segs: segs.length,
           unbef: 100 * teil(/kies|natur|unbefestigt/) / L, asphalt: 100 * teil(/asphalt/) / L, hand: 100 * teil(/hand/) / L, schnee: 100 * teil(/schnee/) / L,
           mini: (document.getElementById('rp-mini') || {}).textContent || '' }; })()"""


# Skitour (skitour-diagnose-1.0): was swisstopo bei den beiden Punkten wirklich liefert (Anzahl Objekte, nächste Route je Punkt in m, Grund je Abschnitt)
SKI_DIAGNOSE = """(async () => { try { const vias = window.RTUI.state().vias, bb = RT.skiBbox(vias, 1500), seen = new Map(); let seiten = 0;
  for (let page = 0; page < 4; page++) { const js = await (await fetch(RT.skiIdentifyUrl(bb, page * 50))).json(); const res = (js && js.results) || []; seiten++;
    for (const f of RT.skiFeatures(js)) if (!seen.has(f.id)) seen.set(f.id, f); if (res.length < 50) break; }
  const netz = RT.skiNetz([...seen.values()]), r = window.RTUI.route();
  return { seiten, n: seen.size, namen: [...seen.values()].slice(0, 5).map((f) => f.name), leer: !!netz.leer,
    snap: vias.map((v) => { const q = netz.leer ? null : RT.skiSnap(netz, v[0], v[1], 20000); return q ? Math.round(q.d) : null; }),
    grund: ((r && r.skiInfo) || []).map((x) => x.grund || (x.ski ? 'Skitourenroute ' + (x.namen || []).join(' + ') : '')),
    // skitour-anschluss-1.0: was der Planer mit grösserem Anschluss (150 m heute) bei Start und Ziel fände
    mit: [150, 300, 500].map((m) => { const p = netz.leer || vias.length < 2 ? null : RT.skiPfad(netz, vias[0], vias[vias.length - 1], { maxSnap: m }); return m + ' m: ' + (!p ? '–' : p.ok ? 'Route ' + (p.len / 1000).toFixed(1) + ' km über ' + ((p.namen || []).slice(0, 4).join(' + ') || 'Skitourenroute') : p.grund); }) }; }
  catch (e) { return { fehler: String(e.message || e) }; } })()"""


def sz_strecken_netz(s):
    for gruppe, unter, sport, paare, max_unbef, min_unbef in STRECKEN_NETZ:
        for name, p0, p1 in paare:
            with s.schritt(f"Strecke {sport}: {name}"):
                anfragen = []
                s.p.on("response", lambda rs: anfragen.append(f"{rs.request.method} {rs.status} {rs.url.split('//')[1][:60]}…{rs.url[-70:]}" + ("" if rs.status < 400 else " ⇒ " + antworttext(rs))) if ("brouter" in rs.url or "api3.geo.admin.ch" in rs.url) else None)
                s.p.goto("about:blank")
                s.laden("karte")
                s.p.wait_for_selector("#btn-plan", state="visible", timeout=8000)
                s.klick(s.p.locator("#btn-plan"))
                s.p.wait_for_timeout(500)
                s.klick(s.p.locator(f"#rp-sport2 [data-g={gruppe}]"))
                s.p.wait_for_timeout(300)
                if unter:
                    s.klick(s.p.locator(f"#rp-sports [data-s={unter}]"))
                    s.p.wait_for_timeout(300)
                for p in (p0, p1):
                    s.p.evaluate("(p) => window.RTUI.mapClick({ lngLat: { lng: p[0], lat: p[1] }, point: { x: 0, y: 0 } })", list(p))
                    s.p.wait_for_timeout(300)
                if s.p.evaluate("(() => { const c = document.getElementById('rp-consent'); return !!c && !c.hidden; })()"):
                    s.klick(s.p.locator("#rp-ok"))
                t0 = time.time()
                try:
                    s.p.wait_for_function("window.RTUI.route() || window.RTUI.state().error", timeout=60000)
                except Exception:
                    pass
                sek = time.time() - t0
                s.p.wait_for_timeout(800)
                r = s.p.evaluate(NETZ_AUSWERTUNG)
                luft = luftlinie_m(p0, p1)
                info = f"{name}: Luftlinie {luft / 1000:.1f} km, {len(anfragen)} Anfragen, {sek:.0f} s"
                if not r["route"]:
                    s.pruefe(f"{sport} {name}: Route kam an ({info})", False, str(r.get("fehler")) + " · Anfragen: " + "; ".join(a[:330] for a in anfragen[:4]))
                else:
                    L = r["L"] or 0
                    s.pruefe(f"{sport} {name}: Länge plausibel ({info}, Route {L / 1000:.1f} km)", 0.9 * luft <= L <= 4 * luft + 500, f"Route {L / 1000:.2f} km gegen Luftlinie {luft / 1000:.2f} km")
                    s.pruefe(f"{sport} {name}: Aufstieg und Abstieg sind Zahlen", isinstance(r["up"], (int, float)) and isinstance(r["down"], (int, float)), f"up={r['up']} down={r['down']}")
                    if max_unbef is not None:
                        s.pruefe(f"{sport} {name}: höchstens {max_unbef} % unbefestigt", r["unbef"] <= max_unbef, f"{r['unbef']:.0f} % unbefestigt, {r['asphalt']:.0f} % Asphalt")
                    s.pruefe(f"{sport} {name}: Antwortzeit unter 40 s", sek < 40, f"{sek:.0f} s")
                    if sport != "skitour":
                        s.pruefe(f"{sport} {name}: BRouter hat geantwortet (nicht von Hand gezeichnet)", r["hand"] < 50, f"{r['hand']:.0f} % von Hand. Antworten: " + " | ".join(anfragen[:6]))
                    s.rb.netz_zeilen.append(f"{sport} · {name}: {L / 1000:.1f} km (Luftlinie {luft / 1000:.1f}), ↑{(r['up'] or 0):.0f} m ↓{(r['down'] or 0):.0f} m, unbefestigt {r['unbef']:.0f} %, Asphalt {r['asphalt']:.0f} %, von Hand {r['hand']:.0f} %, Schnee {r['schnee']:.0f} %, {sek:.0f} s · Antworten: " + " | ".join(x.split(' ')[1] for x in anfragen[:8]))
                if sport == "skitour":
                    dg = s.p.evaluate(SKI_DIAGNOSE)
                    s.rb.netz_zeilen.append(f"skitour · {name} · swisstopo: " + (f"Fehler {dg['fehler']}" if dg.get("fehler") else f"{dg['n']} Objekte im Ausschnitt ({', '.join(dg['namen']) or '–'}), nächste Skitourenroute: Start {dg['snap'][0]} m, Ziel {dg['snap'][-1]} m (Anschluss höchstens 300 m); Grund: {' | '.join(dg['grund']) or '–'}; mit grösserem Anschluss: {' / '.join(dg['mit'])}"))
                s.lage(f"Strecke {sport} {name}", scroll=1)
                if s.p.locator("#rp-det-btn").is_visible():
                    s.klick(s.p.locator("#rp-det-btn"))
                    s.p.wait_for_timeout(500)
                    s.lage(f"Strecke {sport} {name} Details", scroll=2)


def gpx_auswerten(pfad):
    """GPX-Datei der Seite prüfen: Zahl der Punkte, Höhen, grösste Lücke in m, erster und letzter Punkt (lng, lat)."""
    t = pathlib.Path(pfad).read_text(encoding="utf-8")
    pts = [(float(b), float(a)) for a, b in re.findall(r'<trkpt\s+lat="([-\d.]+)"\s+lon="([-\d.]+)"', t)]
    luecke = max((luftlinie_m(a, b) for a, b in zip(pts, pts[1:])), default=0)
    return dict(n=len(pts), ele=t.count("<ele>"), luecke=luecke, start=pts[0] if pts else None, ziel=pts[-1] if pts else None)


def sz_optionen(s):
    """Planer-Optionen mit echtem Routing (nur mit --netz): Rennrad ohne Gravel, MTB Singletrails an und aus, Hin und zurück, GPX, lange Strecke (automatisches Teilen). Öffentliche Orte."""
    if not s.rb.args.netz:
        return

    def warten(vorher=None, ms=90000):
        try:
            s.p.wait_for_function("(v) => { const r = window.RTUI.route(); return (!!r && r.id !== v) || !!window.RTUI.state().error; }", arg=vorher, timeout=ms)
        except Exception:
            pass
        s.p.wait_for_timeout(2500)
        return s.p.evaluate(NETZ_AUSWERTUNG)

    def planen(gruppe, unter, punkte, ms=90000):
        s.p.goto("about:blank")
        s.laden("karte")
        s.p.wait_for_selector("#btn-plan", state="visible", timeout=8000)
        s.klick(s.p.locator("#btn-plan"))
        s.p.wait_for_timeout(500)
        s.klick(s.p.locator(f"#rp-sport2 [data-g={gruppe}]"))
        s.p.wait_for_timeout(300)
        if unter:
            s.klick(s.p.locator(f"#rp-sports [data-s={unter}]"))
            s.p.wait_for_timeout(300)
        for p in punkte:
            s.p.evaluate("(p) => window.RTUI.mapClick({ lngLat: { lng: p[0], lat: p[1] }, point: { x: 0, y: 0 } })", list(p))
            s.p.wait_for_timeout(300)
        if s.p.evaluate("(() => { const c = document.getElementById('rp-consent'); return !!c && !c.hidden; })()"):
            s.klick(s.p.locator("#rp-ok"))
        return warten(None, ms)

    def zeile(was, r):
        s.rb.netz_zeilen.append(f"Option · {was}: " + (f"{r['L'] / 1000:.1f} km, ↑{(r['up'] or 0):.0f} ↓{(r['down'] or 0):.0f} m, unbefestigt {r['unbef']:.0f} %, Asphalt {r['asphalt']:.0f} %, von Hand {r['hand']:.0f} %"
                                                       if r.get("route") else f"keine Route ({r.get('fehler')})"))

    def mehr_auf():
        if not s.p.locator("#rp-details").is_visible():
            s.klick(s.p.locator("#rp-det-btn"))
            s.p.wait_for_timeout(400)

    with s.schritt("Option: Rennrad ohne Gravel"):
        r = planen("rad", "rennrad", [(8.5310, 47.3640), (8.8223, 47.2266)])
        zeile("Rennrad Zürich Enge–Rapperswil", r)
        s.pruefe("Rennrad: Route kam an", r.get("route"), str(r.get("fehler")))
        if r.get("route"):
            s.pruefe("Rennrad: höchstens 3 % unbefestigt", r["unbef"] <= 3, f"{r['unbef']:.0f} %")
            mehr_auf()
            quelle = s.p.evaluate("(document.getElementById('rp-src') || {}).textContent || ''")
            s.pruefe("Rennrad: gerechnet mit dem eigenen Profil ohne Gravel", "ohne Gravel" in quelle, quelle[:300])
            s.lage("Option Rennrad ohne Gravel", scroll=2)

    with s.schritt("Option: MTB Singletrails an und aus"):
        r = planen("rad", "mtb", [(9.2711, 46.8333), (9.3150, 46.8310)])
        zeile("MTB Flims–Trin, Singletrails an", r)
        s.pruefe("MTB: Route mit Singletrails kam an", r.get("route"), str(r.get("fehler")))
        if r.get("route"):
            mehr_auf()
            box = s.p.locator("#rp-opts input[data-o=trail]")
            s.pruefe("MTB: Haken «Singletrails bevorzugen» ist gesetzt", box.count() == 1 and box.is_checked())
            vorher = s.p.evaluate("window.RTUI.route().id")
            s.klick(box)
            r2 = warten(vorher)
            zeile("MTB Flims–Trin, Singletrails aus", r2)
            s.pruefe("MTB: Route ohne Singletrails kam an", r2.get("route"), str(r2.get("fehler")))
            s.lage("Option MTB ohne Singletrails", scroll=2)

    with s.schritt("Option: Hin und zurück, dann GPX"):
        a, b = (9.9014, 46.4912), (9.8820, 46.4960)
        r = planen("laufen", "trail", [a, b])
        zeile("Trail Pontresina–Lej da Staz, hin", r)
        s.pruefe("Hin: Route kam an", r.get("route"), str(r.get("fehler")))
        if r.get("route"):
            vorher = s.p.evaluate("window.RTUI.route().id")
            s.klick(s.p.locator("#rp-more"))
            s.p.wait_for_timeout(300)
            s.klick(s.p.locator("#rp-loop"))
            r2 = warten(vorher)
            zeile("Trail, hin und zurück", r2)
            s.pruefe("Hin und zurück: rund doppelt so lang", r2.get("route") and 1.6 * r["L"] <= r2["L"] <= 2.4 * r["L"], f"{r['L']:.0f} m → {r2.get('L')} m")
            s.pruefe("Hin und zurück: Aufstieg gleich Abstieg (±30 m)", r2.get("route") and abs((r2["up"] or 0) - (r2["down"] or 0)) <= 30, f"↑{r2.get('up')} ↓{r2.get('down')}")
            s.lage("Option Hin und zurück", scroll=1)
            s.klick(s.p.locator("#pl-fertig"))
            s.p.wait_for_timeout(600)
            s.klick(s.p.locator("#pl-save"))
            s.p.wait_for_selector("#pl-gpx-dl", state="visible", timeout=8000)
            with s.p.expect_download(timeout=15000) as dl:
                s.klick(s.p.locator("#pl-gpx-dl"))
            g = gpx_auswerten(dl.value.path())
            s.rb.netz_zeilen.append(f"Option · GPX hin und zurück: {g['n']} Punkte, {g['ele']} Höhen, grösste Lücke {g['luecke']:.0f} m")
            s.pruefe("GPX: Punkte mit Höhe", g["n"] > 20 and g["ele"] >= g["n"] * 0.9, str(g))
            s.pruefe("GPX: keine Lücke über 500 m", g["luecke"] <= 500, f"{g['luecke']:.0f} m")
            s.pruefe("GPX: Anfang und Ende beim Start (≤ 200 m)", g["start"] and luftlinie_m(g["start"], a) <= 200 and luftlinie_m(g["ziel"], a) <= 200, str(g))
            s.lage("Option Route speichern", scroll=1)

    with s.schritt("Option: lange Strecke (Teilen)"):
        a, b = (8.5310, 47.3640), (6.6330, 46.5200)
        t0 = time.time()
        r = planen("rad", "rennrad", [a, b], 240000)
        sek = time.time() - t0
        zeile(f"Rennrad Zürich–Lausanne ({sek:.0f} s)", r)
        s.pruefe("Lange Strecke: Route kam an", r.get("route"), str(r.get("fehler")))
        if r.get("route"):
            s.pruefe("Lange Strecke: Länge plausibel (≥ Luftlinie, ≤ 2-fach)", luftlinie_m(a, b) <= r["L"] <= 2 * luftlinie_m(a, b), f"{r['L'] / 1000:.0f} km")
            s.pruefe("Lange Strecke: nichts von Hand", r["hand"] < 1, f"{r['hand']:.0f} %")
            s.klick(s.p.locator("#pl-fertig"))
            s.p.wait_for_timeout(600)
            s.klick(s.p.locator("#pl-save"))
            s.p.wait_for_selector("#pl-gpx-dl", state="visible", timeout=8000)
            with s.p.expect_download(timeout=20000) as dl:
                s.klick(s.p.locator("#pl-gpx-dl"))
            g = gpx_auswerten(dl.value.path())
            s.rb.netz_zeilen.append(f"Option · GPX lange Strecke: {g['n']} Punkte, grösste Lücke {g['luecke']:.0f} m")
            s.pruefe("Lange Strecke: GPX ohne Lücke über 1 km", g["n"] > 200 and g["luecke"] <= 1000, str(g))
            s.lage("Option lange Strecke", scroll=1)


def sz_bestehende(rb):
    """Die vorhandenen Durchklicks aus tools/ als Ganzes laufen lassen; Ausgabe und Bilder landen im Bericht."""
    skripte = sorted((ROOT / "tools").glob("durchklick_*.py"))
    for sk in skripte:
        name = sk.stem.replace("durchklick_", "")
        ziel = rb.galerie_dir / "bestehende" / name
        ziel.mkdir(parents=True, exist_ok=True)
        t0 = time.time()
        try:
            r = subprocess.run([sys.executable, "-I", str(sk), str(ziel)], cwd=ROOT, capture_output=True, text=True, timeout=420)
            code, out = r.returncode, (r.stdout + "\n" + r.stderr).strip()
        except subprocess.TimeoutExpired:
            code, out = 124, "Zeitüberschreitung nach 420 s"
        rb.schritte += 1
        m = re.findall(r"(\d+) Schritte, (\d+) Fehler", out)
        print(f"  durchklick_{name}: {'ok' if code == 0 else 'FEHLER'} ({time.time() - t0:.0f} s) {m[-1] if m else ''}")
        bilder = sorted(str(p.relative_to(rb.ordner)) for p in ziel.glob("*.png"))
        rb.galerie.append(dict(geraet="bestehend", ablauf="bestehende", ansicht=name, name=f"durchklick_{name}.py", bilder=bilder[:6]))
        if code != 0:
            rb.nr += 1
            rb.befunde[f"Durchklick|{name}"] = dict(id=f"B{rb.nr:03d}", art="Durchklick", schwere="fehler", titel=f"tools/durchklick_{name}.py schlägt fehl", detail=kuerze(out[-1400:], 1400), geraet="(eigenes Gerät des Skripts)",
                                                    ablauf="bestehende", ansicht=name, schritt="Skript", anzahl=1, orte=[f"durchklick_{name}.py"], dom="", konsole=[], bilder=bilder[:3], video="")


ABLAEUFE = {"rundgang": sz_rundgang, "antippen": sz_antippen, "kalender": sz_kalender, "plan": sz_plan, "laktat": sz_laktat, "training": sz_training, "strecken": sz_strecken, "optionen": sz_optionen}
MIT_VIDEO = {"kalender", "plan", "laktat", "training", "strecken"}        # Abläufe mit klarem Pfad: Video bleibt bei Fehlern erhalten (Rundgang und Antippen: Filmstreifen reicht)


# ---------------------------------------------------------------------------------------------------------------------------------------------------------------
# Bericht
def kontaktbogen(rb):
    from PIL import Image, ImageDraw
    for geraet in GERAETE:
        ein = [g for g in rb.galerie if g["geraet"] == geraet and g["ablauf"] == "rundgang" and g["name"].startswith("Ansicht ") and g["bilder"]]
        if not ein:
            continue
        spalten, breite = 6, 195
        kacheln = []
        for g in ein:
            im = Image.open(rb.ordner / g["bilder"][0]).convert("RGB")
            h = int(im.height * breite / im.width)
            kacheln.append((im.resize((breite, min(h, 430))), g["ansicht"]))
        zeilen = (len(kacheln) + spalten - 1) // spalten
        hh = max(k.height for k, _ in kacheln) + 18
        out = Image.new("RGB", (spalten * (breite + 4), zeilen * hh), "#111")
        dr = ImageDraw.Draw(out)
        for i, (k, t) in enumerate(kacheln):
            x, y = (i % spalten) * (breite + 4), (i // spalten) * hh
            dr.text((x + 3, y + 3), "#" + t, fill="#ffd60a")
            out.paste(k, (x, y + 16))
        out.save(rb.ordner / f"kontaktbogen-{geraet}.jpg", quality=72)


def schreibe_bericht(rb, geraete, ablaeufe):
    sek = time.time() - rb.start
    werte = list(rb.befunde.values())
    fehler = [b for b in werte if b["schwere"] == "fehler"]
    hinweise = [b for b in werte if b["schwere"] == "hinweis"]
    infos = [b for b in werte if b["schwere"] == "info"]
    jetzt = datetime.datetime.now().strftime("%d.%m.%Y %H:%M")
    z = [f"# Roboter-Bericht {jetzt}", "",
         f"- Geräte: {', '.join(geraete)} · Abläufe: {', '.join(ablaeufe)}", f"- {rb.schritte} Schritte in {sek / 60:.1f} min · **{len(fehler)} Fehler**, {len(hinweise)} Hinweise",
         f"- Fremddienste, die die Seite erreichen wollte (abgefangen): {', '.join(f'{h} ({n}×)' for h, n in rb.aussen.most_common(8)) or 'keine'}"]
    z += [f"- {b['titel']}" for b in infos]
    if rb.args.netz:
        z.append("- **Lauf mit Internet (--netz):** BRouter, swisstopo, Open-Meteo und Chart.js waren echt erreichbar; nur die Karte (MapLibre, Kacheln) ist eine Attrappe.")
        z += ["", "## Echte Strecken", ""] + [f"- {t}" for t in rb.netz_zeilen]
    if not rb.cdn_ok:
        z.append("- **Grenze dieses Laufs:** Chart.js (cdnjs) war nicht erreichbar, darum zeigen Ansichten mit Diagrammen «Diagramme konnten nicht geladen werden»; die Karte ist eine Attrappe ohne Kacheln. Das sind keine Fehler der Seite. Mit Internet (z. B. auf dem eigenen Rechner oder in GitHub Actions) erscheinen die Diagramme.")
    z.append("")

    def eintrag(b, lang):
        t = [f"### {b['id']} · {b['art']} · {b['titel']}", f"- Wo: {b['geraet']} · Ablauf «{b['ablauf']}» · Ansicht #{b['ansicht']} · Schritt «{b['schritt']}»" + (f" (+{b['anzahl'] - 1} weitere Male)" if b["anzahl"] > 1 else "")]
        if b["bilder"]:
            t.append("- Bild: " + " · ".join(f"`{p}`" for p in b["bilder"]))
        if b["video"]:
            t.append(f"- Video: `{b['video']}`")
        if b["detail"]:
            t.append(f"- Details: {b['detail']}")
        if lang and b["konsole"]:
            t.append("- Konsole: " + " | ".join(kuerze(k, 160) for k in b["konsole"][-3:]))
        if lang and b["dom"]:
            t.append(f"- HTML: `{b['dom'][:300]}`")
        if len(b["orte"]) > 1:
            t.append("- Auch bei: " + "; ".join(b["orte"][1:6]))
        return t + [""]
    z += [f"## Fehler ({len(fehler)})", ""] + ([x for b in fehler for x in eintrag(b, True)] or ["Keine.", ""])
    z += [f"## Hinweise ({len(hinweise)})", "", "Darstellung, die auffällt, aber nicht zwingend falsch ist (Tippziele, abgeschnittener Text, Beschriftungen).", ""] + [x for b in hinweise for x in eintrag(b, False)]
    z += ["## Galerie (alle Ansichten, je Gerät)", ""]
    for g in rb.galerie:
        z.append(f"- {g['geraet']} · {g['ablauf']} · #{g['ansicht']} · {g['name']}: " + ", ".join(f"`{p}`" for p in g["bilder"]))
    (rb.ordner / "bericht.md").write_text("\n".join(z) + "\n", encoding="utf-8")
    (rb.ordner / "bericht.json").write_text(json.dumps(dict(zeit=jetzt, geraete=geraete, ablaeufe=ablaeufe, schritte=rb.schritte, befunde=werte, galerie=rb.galerie, fremd=dict(rb.aussen)), ensure_ascii=False, indent=1), encoding="utf-8")
    (rb.ordner / "PROMPT.md").write_text(f"""# So benutzt du diesen Ordner

Ich habe die Demo der Seite vom Roboter durchklicken lassen ({jetzt}): {len(fehler)} Fehler, {len(hinweise)} Hinweise.

**Prompt zum Einfügen (zusammen mit diesem Ordner bzw. der ZIP-Datei):**

> Lies `bericht.md`. Sieh dir zu jedem Fehler das Bild in `fehler/` an (die Problemstelle ist rot umrandet; `…-verlauf.jpg` zeigt die letzten Schritte davor) und die Übersicht
> `kontaktbogen-iphone-dunkel.jpg`. Finde die Ursache im Code (`index.html`, `js/`, `css/v6.css`), behebe sie, und nenne mir zu jedem Befund in einem Satz, was falsch war.
> Danach `python3 -I tools/roboter.py --nur <Ablauf>` erneut laufen lassen und prüfen, dass der Befund weg ist. Hinweise nur beheben, wenn sie auf dem iPhone wirklich stören.

**Einzelner Befund:** den Abschnitt aus `bericht.md` (z. B. «B003») plus das Bild einfügen und sagen: «Behebe das, und zeig mir danach das neue Bild.»

Ordner: `fehler/` Bilder je Befund (rot umrandet), Filmstreifen, Videos · `galerie/<Gerät>/<Ablauf>/` jede besuchte Ansicht und jedes geöffnete Blatt · `kontaktbogen-*.jpg` alle Ansichten auf einem Bild.
Erfundene Demo-Daten, nichts Echtes.
""", encoding="utf-8")
    return fehler, hinweise


SELBSTTEST_HTML = """<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;font:16px sans-serif;background:#111;color:#eee}</style></head><body>
<h1 style="margin:8px">Selbsttest</h1>
<div style="width:700px;background:#334">seitlich zu breit</div>
<p id="sauber">Sauber: 12,5 km in 1:05 h, Wert 0, nicht null.</p>
<p>Platzhalter: Pace undefined min/km und NaN %</p>
<img src="/gibt-es-nicht.png" width="40" height="40" alt="">
<div><button style="width:14px;height:14px;padding:0"></button></div>
<div style="position:relative;height:60px"><button style="position:absolute;left:20px;top:10px;width:120px;height:40px">Verdeckt</button><div style="position:absolute;left:0;top:0;width:200px;height:60px;background:rgba(255,0,0,.3)">Deckel</div></div>
<div><button style="width:50px;overflow:hidden;white-space:nowrap;text-overflow:clip">Ein sehr langer Knopftext</button></div>
<p>Dauer: <b>41 min</b> h</p>
<div id="x">a</div><div id="x">b</div><span style="font-size:8px">winzige Schrift</span>
<div style="margin-left:300px;width:200px;background:#343">ragt rechts hinaus</div>
<button style="display:grid;grid-template-columns:32px minmax(0,1fr) 18px;width:340px"><span>Sportart und Strecke fehlen noch für dieses Rennen</span></button>
</body></html>"""
ERWARTET = ["Seite scrollt seitlich", "Platzhalter im Text", "Bild lädt nicht", "Tippziel zu klein", "Knopf wird verdeckt", "Knopf ohne Beschriftung", "Text abgeschnitten", "IDs mehrfach", "Doppelte Einheit", "Schrift unter 10 px", "ragt über den rechten Rand", "Text zerquetscht"]


def selbsttest(rb):
    """Der Roboter prüft eine Seite mit eingebauten Fehlern und muss jeden finden (und die saubere Zeile in Ruhe lassen)."""
    s = Sitzung(rb, "iphone-dunkel", "selbsttest")
    s.p.route(rb.basis + "/__selbsttest.html", lambda r: r.fulfill(status=200, content_type="text/html", body=SELBSTTEST_HTML))
    s.p.goto(rb.basis + "/__selbsttest.html")
    s.p.wait_for_timeout(300)
    titel = [f["titel"] for f in s.p.evaluate(DETEKTOR, {"touch": True, "w": 390})]
    s.schliessen()
    fehlt = [e for e in ERWARTET if not any(e in x for x in titel)]
    unnoetig = [x for x in titel if "sauber" in x.lower()]
    for x in titel:
        print("  gefunden:", x[:110])
    print(f"Selbsttest: {len(ERWARTET) - len(fehlt)} von {len(ERWARTET)} eingebauten Fehlern gefunden" + (f"; FEHLT: {fehlt}" if fehlt else "") + (f"; Fehlalarm: {unnoetig}" if unnoetig else ""))
    return not fehlt and not unnoetig


def main():
    ap = argparse.ArgumentParser(description="Test-Roboter für die Demo (siehe Kopf der Datei)")
    ap.add_argument("--ordner", help="Zielordner (Standard: work/roboter/<Zeitstempel>)")
    ap.add_argument("--geraete", default=",".join(GERAETE), help="iphone-dunkel,iphone-hell,iphone-max-dunkel,desktop")
    ap.add_argument("--nur", default="rundgang,antippen,kalender,plan,laktat,training,strecken,bestehende")
    ap.add_argument("--antippen-geraete", default="iphone-dunkel", help="Auf welchen Geräten «antippen» läuft (dauert am längsten)")
    ap.add_argument("--zeit", type=int, default=900, help="Zeitgrenze in Sekunden für «antippen» je Gerät")
    ap.add_argument("--tiefe", type=int, default=2, help="wie tief in Blätter hinein angetippt wird (1 = nur erste Ebene)")
    ap.add_argument("--kinder", type=int, default=6, help="Einträge je geöffnetem Blatt bei «antippen»")
    ap.add_argument("--ansichten", default="", help="bei rundgang/antippen nur diese Ansichten, z. B. karte,laktat (nach einer Korrektur schnell prüfen)")
    ap.add_argument("--ohne-video", action="store_true")
    ap.add_argument("--netz", action="store_true", help="Lauf mit Internet (netz-lauf-1.0): BRouter, swisstopo, Open-Meteo, Chart.js echt durchlassen; nur die Karte (MapLibre, Kacheln) bleibt Attrappe. Der Ablauf «strecken» fragt dann echte Strecken in mehreren Gegenden")
    ap.add_argument("--selbsttest", action="store_true", help="Roboter an einer Seite mit eingebauten Fehlern prüfen (kein Lauf gegen die Demo)")
    args = ap.parse_args()
    sys.stdout.reconfigure(line_buffering=True)
    geraete = [g for g in args.geraete.split(",") if g in GERAETE]
    ablaeufe = [a for a in args.nur.split(",") if a in ABLAEUFE or a == "bestehende"]
    ordner = pathlib.Path(args.ordner) if args.ordner else ROOT / "work" / "roboter" / datetime.datetime.now().strftime("%Y-%m-%d_%H%M")
    if ordner.exists() and any(ordner.iterdir()):
        shutil.rmtree(ordner)
    ordner.mkdir(parents=True, exist_ok=True)
    rb = Roboter(ordner.resolve(), args)
    if args.selbsttest:
        ok = selbsttest(rb)
        rb.schliessen()
        shutil.rmtree(ordner, ignore_errors=True)
        sys.exit(0 if ok else 1)
    try:
        for name in ablaeufe:
            if name == "bestehende":
                print("bestehende Durchklicks …")
                sz_bestehende(rb)
                continue
            for g in geraete:
                if name == "antippen" and g not in args.antippen_geraete.split(","):
                    continue
                print(f"{name} auf {g} …", flush=True)
                s = Sitzung(rb, g, name, video=name in MIT_VIDEO)
                try:
                    ABLAEUFE[name](s)
                except Abbruch as e:
                    print(f"  abgebrochen bei kritischem Schritt: {e}")
                except Exception as e:
                    s.melde("Roboter", "hinweis", f"Ablauf «{name}» auf {g} ist abgestürzt", fehlertext(e), schluessel=f"Roboter|absturz|{name}|{g}")
                    print(f"  Roboter-Absturz: {fehlertext(e)}")
                finally:
                    s.konsole_pruefen()
                    s.schliessen()
    finally:
        rb.schliessen()
    kontaktbogen(rb)
    fehler, hinweise = schreibe_bericht(rb, geraete, ablaeufe)
    shutil.rmtree(rb.tmp, ignore_errors=True)
    zipdatei = shutil.make_archive(str(ordner), "zip", root_dir=ordner.parent, base_dir=ordner.name)
    print(f"\n{rb.schritte} Schritte, {len(fehler)} Fehler, {len(hinweise)} Hinweise in {(time.time() - rb.start) / 60:.1f} min")
    for b in fehler[:25]:
        print(f"  {b['id']} [{b['geraet']}] {b['titel']}")
    print(f"Bericht: {ordner / 'bericht.md'}\nZIP: {zipdatei}")
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
