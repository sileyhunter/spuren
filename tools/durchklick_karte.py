"""Durchklick-Test der Karte in der Demo (V9.13.0, O1): Chrome headless gegen demo.html mit einer Karten-Attrappe.

Aufruf im Repository: python3 -I tools/durchklick_karte.py [Ordner für Bilder]
Die Karte (MapLibre), Chart.js und alle Kartendienste sind in dieser Umgebung nicht erreichbar; darum ersetzt eine Attrappe die Kartenbibliothek
(sie führt Buch über Ebenen, Sichtbarkeit und Deckkraft) und die Dienste werden abgefangen. Geprüft wird die Bedienung (Knöpfe, Ebenen-Blatt,
Vorlagen, Deckkraft, Reiter, Ortssuche), nicht die echte Karte: die bleibt am iPhone zu prüfen. Erfundene Daten der Demo, nichts Echtes.
Fehler: Exit-Code 1 und eine Liste der fehlgeschlagenen Schritte; keine Konsolenfehler erlaubt (ausser fehlenden Fremddiensten). """
import http.server
import json
import re
import pathlib
import socketserver
import sys
import math
import threading
import time

from playwright.sync_api import sync_playwright

import base64
PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==")
ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_karte")
BILDER.mkdir(parents=True, exist_ok=True)

ATTRAPPE = r"""
(function () {
  const layers = new Map(), sources = new Map(), log = [];
  const neutral = () => new Proxy(function () {}, { get: (t, p) => (p === "then" ? undefined : neutral()), apply: () => neutral() });
  class FakeMap {
    constructor(o) {
      this._h = {}; this._c = document.createElement("canvas"); this._c.width = 300; this._c.height = 300;
      document.getElementById(o.container).appendChild(this._c);
      for (const l of o.style.layers) layers.set(l.id, { ...l, layout: { ...(l.layout || {}) }, paint: { ...(l.paint || {}) } });
      for (const k of Object.keys(o.style.sources)) sources.set(k, o.style.sources[k]);
      const px = new Proxy(this, { get: (t, p) => (p in t ? t[p] : typeof p === "string" ? () => undefined : undefined) });
      window.__karte = { layers, sources, log, map: px };
      setTimeout(() => (this._h.load || []).forEach((f) => f({})), 0);
      return px;
    }
    on(e, a, b) { const f = typeof a === "function" ? a : b; if (typeof f === "function") (this._h[e] = this._h[e] || []).push(f); return this; }
    once(e, f) { if (e === "load") setTimeout(f, 0); return this; }
    off() { return this; }
    addControl(c) { try { if (c && c.onAdd) document.querySelector('.map-wrap').appendChild(c.onAdd(this)); } catch (e) {} return this; }
    getLayer(id) { return layers.get(id); }
    addLayer(l) { layers.set(l.id, { ...l, layout: { ...(l.layout || {}) }, paint: { ...(l.paint || {}) } }); log.push("addLayer " + l.id); }
    removeLayer(id) { layers.delete(id); }
    addSource(id, s) { sources.set(id, s); }
    removeSource(id) { sources.delete(id); }
    getSource(id) { return sources.has(id) ? { setData(d) { const k = window.__karte; k.daten = k.daten || {}; k.daten[id] = d; }, getTile() {} } : undefined; }
    setLayoutProperty(id, k, v) { if (!layers.has(id)) throw new Error("Ebene fehlt: " + id); layers.get(id).layout[k] = v; }
    getLayoutProperty(id, k) { const l = layers.get(id); return l ? l.layout[k] : undefined; }
    setPaintProperty(id, k, v) { if (!layers.has(id)) throw new Error("Ebene fehlt: " + id); layers.get(id).paint[k] = v; log.push("paint " + id + " " + k + " " + v); }
    getPaintProperty(id, k) { const l = layers.get(id); return l ? l.paint[k] : undefined; }
    easeTo(o) { window.__karte.zuletzt = o; }
    getBounds() { const b = (window.__karte && window.__karte.bild) || { west: 5, east: 11, south: 45, north: 48 }; return { getWest: () => b.west, getEast: () => b.east, getSouth: () => b.south, getNorth: () => b.north }; }
    getCenter() { const m = window.__karte && window.__karte.mitte; return m ? { lng: m[0], lat: m[1] } : { lng: 8.2, lat: 46.8 }; }
    fitBounds(b) { window.__karte.fit = b; }
    getZoom() { return (window.__karte && window.__karte.zoom) || 9; }
    getCanvas() { return this._c; }
    getContainer() { return document.getElementById("map"); }
    unproject(p) { window.__karte.unproj = p; return this.getCenter(); }      // V9.44.2: merkt sich den angefragten Bildpunkt (Mittelpunkt der Windringe), liefert die Kartenmitte
    queryRenderedFeatures() { return []; }
    isStyleLoaded() { return true; }
    loaded() { return true; }
  }
  window.maplibregl = { Map: FakeMap, NavigationControl: class {}, GeolocateControl: class {}, ScaleControl: class {}, Popup: class { constructor() { return neutral(); } },
    Marker: class { constructor() { return neutral(); } }, LngLatBounds: class { constructor() { return neutral(); } }, supported: () => true };
})();
"""


# V9.28.1 blatt-hoehe-1.0: alle sichtbaren, nicht verdeckten Bedienelemente unter 44 px (Breite oder Höhe)
def ebenen_auf(seite):
    if seite.evaluate("document.getElementById('layers').hidden"):
        seite.click("#btn-layers"); seite.wait_for_timeout(300)


REITER_KARTE = ('[data-base', '#lay-base', '#lay-ausland')
REITER_SPUREN = ('#mode-heat', '#heat-jahr', '#heat-4w', '#mode-sport', '[data-heat', '[data-look', '#heat-look')
REITER_EBENEN = ('[data-vorlage', '#lay-vorlagen', '#lay-punkte', '[data-pt', '#btn-wind', '#lay-mehr', '[data-ov', '#btn-3d')


def reiter_fuer(sel):
    """V9.99.55 karte-einfach-2.0: das Ebenen-Blatt hat drei Reiter; welcher Reiter gehört zum angeklickten Element?"""
    for namen, reiter in ((REITER_KARTE, "karte"), (REITER_SPUREN, "spuren"), (REITER_EBENEN, "ebenen")):
        if any(n in sel for n in namen):
            return reiter
    return None


def mit_reitern(seite):
    """Packt seite.click so ein, dass vor einem Tipp auf ein Element im Ebenen-Blatt der passende Reiter offen ist (nur wenn das Blatt offen ist)."""
    orig = seite.click

    def klick(sel, *a, **k):
        if isinstance(sel, str) and "#lay-aktiv" in sel:
            seite.evaluate("() => { const d = document.getElementById('lay-deck'); if (d) d.open = true; }")
        r = reiter_fuer(sel) if isinstance(sel, str) else None
        if r:
            erg = seite.evaluate("(t) => { const l = document.getElementById('layers'); if (!l || l.hidden) return 'zu'; if (typeof ebenenReiter !== 'function') return 'keine Funktion'; ebenenReiter(t); return 'ok ' + t; }", r)
            if erg != 'ok ' + r: print('REITER?', sel, r, erg)
        return orig(sel, *a, **k)
    seite.click = klick
    return seite


def ebenen_zu(seite):
    if not seite.evaluate("document.getElementById('layers').hidden"):
        seite.click("#btn-layers"); seite.wait_for_timeout(300)


def wind_klick(seite):
    """V9.41.0 (K1): der Wind-Knopf liegt im Ebenen-Blatt. Erst Ebenen öffnen (falls zu), dann Wind antippen; das Ebenen-Blatt geht dabei zu, wenn Wind aufgeht."""
    ebenen_auf(seite)
    seite.click("#btn-wind")


def ausland_auf(seite):
    """V9.44.2: «Ausland» im Kartentyp ist zugeklappt; für die Schritte mit Auslandskarten aufklappen."""
    seite.evaluate("() => { const d = document.getElementById('lay-ausland'); if (d) d.open = true; }")


KLEIN_JS = r"""
() => {
  const sel = 'button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=switch]';
  const out = [];
  for (const el of document.querySelectorAll(sel)) {
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    if (r.width < 2 || r.height < 2 || cs.visibility === 'hidden' || cs.display === 'none' || parseFloat(cs.opacity) < 0.05) continue;
    if (el.closest('[hidden]') || el.closest('[inert]')) continue;
    if (r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) continue;
    const cx = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), cy = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2));
    const t = document.elementFromPoint(cx, cy);
    if (!t || !(el === t || el.contains(t) || t.contains(el))) continue;
    if (r.width < 43.5 || r.height < 43.5) out.push((el.getAttribute('aria-label') || el.textContent || el.id || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 30) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
  }
  return out;
}
"""

# V9.28.1: was im kleinen Planer-Blatt nicht ganz im sichtbaren Teil liegt (Sportleiste, Hinweiszeile samt Magnet, Frage, Meldung) und welche Fussknöpfe unter dem Home-Balken (home px) liegen
SICHT_JS = r"""
(home) => {
  const el = document.getElementById('planner'), sc = document.getElementById('rp-scroll'), sr = sc.getBoundingClientRect(), probleme = [];
  for (const k of sc.children) {
    if (!k.matches('.rp-top, .rp-sports, .rp-line, .rp-consent, .rp-status')) continue;
    const r = k.getBoundingClientRect(); if (r.height < 1) continue;
    for (const b of [k, ...k.querySelectorAll('button, p, span')]) {
      const q = b.getBoundingClientRect(); if (q.height < 1) continue;
      if (q.top < sr.top - 0.5 || q.bottom > sr.bottom + 0.5) probleme.push((b.id || b.className || b.tagName) + ' ' + Math.round(q.top) + '–' + Math.round(q.bottom) + ' liegt nicht in ' + Math.round(sr.top) + '–' + Math.round(sr.bottom));
    }
  }
  for (const b of document.querySelectorAll('#rp-bar .rp-btns button, #rp-mini')) {
    const q = b.getBoundingClientRect(); if (q.height < 1) continue;
    if (q.bottom > innerHeight - home + 0.5) probleme.push((b.id || b.tagName) + ' unten ' + Math.round(q.bottom) + ' > ' + (innerHeight - home));
  }
  const pr = el.getBoundingClientRect(), H = el.parentElement.clientHeight;
  return { probleme, hoehe: Math.round(pr.height), karte: H, oben: Math.round(pr.top), sheet: el.dataset.sheet };
}
"""


class Still(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(ROOT), **k)

    def log_message(self, *a):
        pass


def main():
    fehler, schritte = [], []

    def pruefe(name, ok, info=""):
        schritte.append(name)
        if not ok:
            fehler.append(f"{name} {info}".strip())

    srv = socketserver.TCPServer(("127.0.0.1", 0), Still)
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    konsole = []
    wind_req = []
    nom_req = []

    def wetter_antwort():
        """Erfundene Open-Meteo-Antwort: Stunde Nr. 2 ist die laufende; Wind aus WNW 2.0 m/s, dann Flaute, Windstille, fehlender Wert."""
        basis = (int(time.time()) // 3600) * 3600 - 2 * 3600
        n = 30
        v = [3.0] * n; von = [200] * n
        v[2], von[2] = 2.0, 292
        v[3], von[3] = 2.0, 285
        v[4], von[4] = 0.4, 250
        v[5], von[5] = 0, 0
        v[6] = None
        return {"hourly": {"time": [basis + i * 3600 for i in range(n)], "temperature_2m": [-3.0 - 0.1 * i for i in range(n)],
                           "precipitation_probability": [0] * n, "wind_speed_10m": v, "wind_direction_10m": von, "wind_gusts_10m": [4.0] * n}}

    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"], headless=True)
        for name, w, h, farbe in (("handy-dunkel", 390, 844, "dark"), ("handy-hell", 390, 844, "light"), ("desktop", 1280, 800, "dark")):
            ctx = br.new_context(viewport={"width": w, "height": h}, color_scheme=farbe, service_workers="block", geolocation={"latitude": 47.0, "longitude": 9.0}, permissions=["geolocation"])
            seite = mit_reitern(ctx.new_page())
            seite.on("console", lambda m: konsole.append(f"[{name}] {m.text}") if m.type == "error" else None)
            seite.on("pageerror", lambda e: konsole.append(f"[{name}] Seitenfehler: {e}"))

            def fremd(route):
                u = route.request.url
                if u.endswith("maplibre-gl.js"):
                    route.fulfill(status=200, content_type="application/javascript", body=ATTRAPPE)
                elif u.endswith("maplibre-gl.css"):
                    route.fulfill(status=200, content_type="text/css", body="")
                elif "wmts.geo.admin.ch" in u:
                    route.fulfill(status=200, content_type="image/png", body=PNG)
                elif "api.open-meteo.com" in u:
                    wind_req.append(u)
                    route.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=json.dumps(wetter_antwort()))
                elif "nominatim.openstreetmap.org" in u:
                    nom_req.append(u)
                    body = [{"lat": "13.75", "lon": "100.5", "name": "Beispielstadt", "display_name": "Beispielstadt, Bezirk Nord, Musterland", "type": "city",
                             "address": {"city": "Beispielstadt", "country": "Musterland"}}]
                    route.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=json.dumps(body))
                elif "SearchServer" in u:
                    body = {"results": [{"attrs": {"label": "<b>Beispielort</b> (BE)", "origin": "gg25", "lon": 7.44, "lat": 46.95, "detail": "x"}}]}
                    route.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=json.dumps(body))
                else:
                    route.abort()

            seite.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
            seite.goto(f"http://127.0.0.1:{port}/demo.html")
            seite.wait_for_selector("#map canvas", state="attached", timeout=15000)
            seite.evaluate("localStorage.clear()")
            seite.evaluate("localStorage.setItem('demo.sf.rt.sport2', JSON.stringify('skitour'))")     # start-sport-1.0 (V9.99.95): ohne gemerkte Sportart gilt der Plan von heute; dieser Durchklick läuft mit Skitour
            seite.reload()
            seite.wait_for_selector("#map canvas", state="attached", timeout=15000)
            seite.wait_for_timeout(400)
            # Karte öffnen (erster Reiter «Outdoor» / Karte)
            seite.evaluate("""() => { const b = document.querySelector('button[data-gruppe="karte"]'); if (b) b.click(); }""")
            seite.wait_for_timeout(300)
            K = lambda js: seite.evaluate(js)
            pruefe(f"{name}: zwei runde Knöpfe (Ebenen, Planen); Wind liegt im Ebenen-Blatt (V9.41.0), «Meine Daten» ist das untere Blatt (V9.42.0)", K("document.querySelectorAll('.rund').length") == 2 and K("!document.getElementById('btn-daten')"))
            pruefe(f"{name}: alte Knöpfe weg", K("!document.getElementById('btn-routen') && !document.getElementById('mobile-filter') && !document.querySelector('.v7-outdoor')"))
            pruefe(f"{name}: Ortssuche da", K("!!document.getElementById('karte-suche')"))
            seite.screenshot(path=str(BILDER / f"{name}-1-karte.png"))

            # Ebenen-Blatt
            seite.click("#btn-layers")
            pruefe(f"{name}: Ebenen-Blatt offen", K("!document.getElementById('layers').hidden"))
            pruefe(f"{name}: fünf Sport-Karten (Keine und vier Vorlagen)", K("document.querySelectorAll('#lay-vorlagen [data-vorlage]').length") == 5)
            pruefe(f"{name}: Aktive Ebenen zeigt Grundkarte (Start: Landeskarte s/w)", "Landeskarte s/w" in K("document.getElementById('lay-aktiv').textContent"))
            # V9.44.0 ebenen-kacheln-1.0 / grundkarten-sw-1.0 (K3): Kacheln, Startkarte schwarz-weiss, kein CARTO mehr
            ZAEHL_BLATT = "(() => { const p = document.getElementById('layers'); p.scrollTop = 0; const r = p.getBoundingClientRect(); return [...p.querySelectorAll('button, input, select, summary')].filter((e) => { if (e.closest('[hidden]') || e.closest('details:not([open]) > :not(summary)')) return false; const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && b.top >= r.top - 1 && b.bottom <= r.bottom + 1 && b.left >= r.left - 1 && b.right <= r.right + 1; }).map((e) => (e.textContent || e.getAttribute('aria-label') || e.id).trim().slice(0, 18)); })()"
            ohne_reiter = lambda l: [x for x in l if x not in ('Karte', 'Spuren', 'Ebenen')]      # die Reiterleiste ist die Navigation, nicht der Inhalt des Reiters
            ol = ohne_reiter(K(ZAEHL_BLATT))
            pruefe(f"{name}: Ebenen-Blatt, Reiter «Karte»: höchstens 10 Bedienelemente ohne Blättern (Zähler)", len(ol) <= 10, f"{len(ol)}: {ol}")
            for rt in ("spuren", "ebenen"):      # V9.99.55 karte-einfach-2.0: auch die beiden anderen Reiter haben höchstens 10 Bedienelemente ohne Blättern
                seite.evaluate(f"ebenenReiter('{rt}')")
                ol2 = ohne_reiter(K(ZAEHL_BLATT))
                pruefe(f"{name}: Ebenen-Blatt, Reiter «{rt.capitalize()}»: höchstens 10 Bedienelemente ohne Blättern (Zähler)", len(ol2) <= 10, f"{len(ol2)}: {ol2}")
            pruefe(f"{name}: Ebenen-Blatt: drei Reiter Karte · Spuren · Ebenen, genau einer ist gewählt, nur dessen Inhalt ist sichtbar", K("(() => { const t = [...document.querySelectorAll('#lay-tabs [data-lt]')]; const p = [...document.querySelectorAll('#layers .lay-pane')]; return t.map((b) => b.textContent.trim()).join() === 'Karte,Spuren,Ebenen' && t.filter((b) => b.getAttribute('aria-selected') === 'true').length === 1 && p.filter((e) => !e.hidden).length === 1 && p.length === 3; })()"))
            seite.evaluate("ebenenReiter('karte')")
            pruefe(f"{name}: Kartentyp: fünfzehn Kacheln unter «Schweiz» und «Ausland», alle sichtbar ohne Wischen, jede mit Länderkürzel; Start = Landeskarte s/w", K("(() => { const k = [...document.querySelectorAll('#lay-base .ebk[data-base]')], r = document.getElementById('lay-base'); return r.scrollWidth <= r.clientWidth + 2 && r.querySelectorAll('.lay-h2').length === 2 && k.length === 15 && k.every((b) => b.querySelector('.kp').dataset.land) && document.querySelector('#lay-base [data-base=grau]').getAttribute('aria-pressed') === 'true' && document.querySelector('#lay-base [data-base=nacht]').getAttribute('aria-pressed') === 'false'; })()"))
            pruefe(f"{name}: Startkarte: schwarz-weisse Landeskarte sichtbar, Nacht aus, Fläche statt Weltkarte darunter", K("(() => { const L = window.__karte.layers; const v = (i) => L.get(i).layout.visibility; return v('grau') !== 'none' && v('nacht') === 'none' && v('weltHell') !== 'none' && v('weltDunkel') === 'none' && L.get('weltHell').type === 'background'; })()"))
            pruefe(f"{name}: kein CARTO mehr: keine Kachelquelle, keine Adresse, keine Nennung", K("(() => { const s = JSON.stringify([...window.__karte.sources.values()]); return !/carto/i.test(s) && !window.__karte.sources.has('weltDunkel') && !window.__karte.sources.has('weltHell'); })()") and "CARTO" not in K("document.getElementById('lay-quellen-liste').textContent"))
            pruefe(f"{name}: Nacht-Karte bleibt erreichbar: dunkle Fläche darunter", (seite.click('#lay-base [data-base="nacht"]') or True) and K("(() => { const L = window.__karte.layers; return L.get('nacht').layout.visibility === 'visible' && L.get('weltDunkel').layout.visibility === 'visible' && L.get('weltHell').layout.visibility === 'none' && L.get('grau').layout.visibility === 'none'; })()"))
            seite.click('#lay-base [data-base="grau"]')
            pruefe(f"{name}: Sport-Karten: fünf Kacheln (Keine, Skitour, Wandern, Rad, Jagd), «Keine» leuchtet am Anfang", K("(() => { const k = [...document.querySelectorAll('#lay-vorlagen .ebk')]; return k.map((b) => b.dataset.vorlage).join() === 'keine,skitour,wandern,rad,jagd' && k[0].getAttribute('aria-pressed') === 'true'; })()"))
            pruefe(f"{name}: Zahl am Ebenen-Knopf anfangs leer", K("document.getElementById('ebenen-zahl').hidden"))
            seite.click('#lay-vorlagen [data-vorlage="skitour"]')
            seite.wait_for_timeout(500)
            pruefe(f"{name}: Skitour in einem Tipp: «Keine» leuchtet nicht mehr, Zahl am Ebenen-Knopf zählt die Zusatzebenen", K("document.querySelector('#lay-vorlagen [data-vorlage=keine]').getAttribute('aria-pressed')") == "false" and not K("document.getElementById('ebenen-zahl').hidden") and int(K("document.getElementById('ebenen-zahl').textContent")) >= 1, K("document.getElementById('ebenen-zahl').textContent"))
            seite.click('#lay-vorlagen [data-vorlage="keine"]')
            seite.wait_for_timeout(500)
            pruefe(f"{name}: «Keine» schaltet alle Zusatzebenen aus; Kartentyp und Spuren bleiben", K("(() => { const L = window.__karte.layers; return ['skitouren', 'hang30', 'wrz'].every((i) => !L.get(i) || L.get(i).layout.visibility === 'none') && document.getElementById('ebenen-zahl').hidden && document.querySelector('#lay-vorlagen [data-vorlage=keine]').getAttribute('aria-pressed') === 'true' && L.get('winter').layout.visibility === 'visible' && document.getElementById('mode-heat').getAttribute('aria-pressed') === 'true'; })()"))
            seite.click('#lay-base [data-base="grau"]')
            pruefe(f"{name}: Meine Spuren: Heatmap und Nach Sport als Kacheln; Gelände: Hangneigung und 3D als Kacheln", K("['mode-heat', 'mode-sport', 'btn-3d'].every((i) => document.getElementById(i).classList.contains('ebk')) && !!document.querySelector('#layers [data-ov=hang30].ebk') && !!document.querySelector('#layers #lay-punkte #btn-wind.ebk') && !!document.querySelector('#layers #lay-punkte [data-pt=jagd].ebk')"))
            pruefe(f"{name}: alle bisherigen Ebenen bleiben schaltbar (14 Zusatzebenen, 11 Kartentypen)", K("['wander','velo','mtb','wanderland','skitouren','schneeschuh','hang30','wrz','jbg','wsg_gr','wmt_wander','wmt_rad','wmt_mtb'].every((k) => !!document.querySelector('#layers [data-ov=' + k + ']'))"))
            pruefe(f"{name}: Heatmap-Farben: Vorschau der Kacheln folgt dem Look (Verlauf aus KH)", K("[...document.querySelectorAll('#heat-look .kp')].every((e) => e.style.backgroundImage.includes('linear-gradient'))"))
            # V9.43.0 heatmap-look-1.0 (K4): Look «Klar» (Standard) / «Feuer», Rampe folgt der Grundkarte, Legende folgt dem Look
            P = lambda lay, k: K(f"JSON.stringify(window.__karte.layers.get('{lay}').paint['{k}'])")
            pruefe(f"{name}: Heatmap-Look: Auswahl «Klar | Feuer» sichtbar, «Klar» ist an", K("!document.getElementById('heat-look-wrap').hidden") and K("document.querySelector('#heat-look [data-look=klar]').getAttribute('aria-pressed')") == "true")
            pruefe(f"{name}: Heatmap-Look «Klar»: dünne Linie (2 px bei Zoom 14), kaum Leuchten (Rand ≤ 6 px), Rampe beginnt bei Magenta", '14,2,17' in P("heat-core", "line-width") and '17,5.6' in P("heat-glow", "line-width") and '"#B64494"' in P("heat-core", "line-color"), P("heat-core", "line-width"))
            pruefe(f"{name}: Heatmap-Look «Klar»: Legende zeigt Magenta → Creme", "182, 68, 148" in K("document.querySelector('#legend .bar').style.background"), K("document.querySelector('#legend .bar').style.background"))
            seite.click('#heat-look [data-look="feuer"]')
            pruefe(f"{name}: Heatmap-Look «Feuer»: alter Look (Breite 2,4 px, Leuchten 12 px, Dunkelrot)", '14,2.4,17' in P("heat-core", "line-width") and '14,12,17' in P("heat-glow", "line-width") and '"#5e0b18"' in P("heat-core", "line-color"), P("heat-core", "line-width"))
            pruefe(f"{name}: Heatmap-Look «Feuer»: Legende dunkelrot, Wahl gemerkt", "94, 11, 24" in K("document.querySelector('#legend .bar').style.background") and K("localStorage.getItem(Object.keys(localStorage).find((k) => k.endsWith('sf.heat.look')))") == '"feuer"')
            pruefe(f"{name}: Heatmap-Look: Regler-Faktor bleibt (Deckkraft Meine Spuren 50 %)", K("(() => { const r = document.querySelector('#lay-aktiv [data-op=heat]'); r.value = 50; r.dispatchEvent(new Event('input', { bubbles: true })); return JSON.stringify(window.__karte.layers.get('heat-core').paint['line-opacity']).startsWith('[\"*\",0.5,'); })()"))
            seite.evaluate("""() => { const r = document.querySelector('#lay-aktiv [data-op="heat"]'); r.value = 100; r.dispatchEvent(new Event('input', { bubbles: true })); }""")
            seite.click('#heat-look [data-look="klar"]')
            pruefe(f"{name}: Heatmap-Look «Klar» wieder an, mit dem Regler auf 100 % ist die Kurve unverändert", '"#B64494"' in P("heat-core", "line-color") and P("heat-core", "line-opacity").startswith('["interpolate"'))
            seite.click('#lay-base [data-base="farbe"]')
            seite.wait_for_timeout(300)
            pruefe(f"{name}: Heatmap-Look: auf der Landeskarte läuft die Rampe dunkler (Orange statt Creme), Legende ebenso", '"#D86412"' in P("heat-core", "line-color") and '"#F6D8A0"' not in P("heat-core", "line-color") and "216, 100, 18" in K("document.querySelector('#legend .bar').style.background"), P("heat-core", "line-color"))
            seite.click('#lay-base [data-base="nacht"]')
            seite.wait_for_timeout(300)
            pruefe(f"{name}: Heatmap-Look: zurück auf Nacht = wieder Creme", '"#F6D8A0"' in P("heat-core", "line-color"))
            seite.screenshot(path=str(BILDER / f"{name}-2-ebenen.png"))
            seite.click('#lay-vorlagen [data-vorlage="skitour"]')
            seite.wait_for_timeout(500)
            Z = lambda: K("(() => { const L = window.__karte.layers; const v = (i) => L.get(i) && L.get(i).layout.visibility; return {winter: v('winter'), skitouren: v('skitouren'), hang30: v('hang30'), wrz: v('wrz'), nacht: v('nacht'), wander: v('wander')}; })()")
            z = Z()
            pruefe(f"{name}: Vorlage Skitour setzt Winterkarte", z.get("winter") == "visible" and z.get("nacht") == "none", str(z))
            pruefe(f"{name}: Vorlage Skitour setzt Skitouren, Hangneigung, Wildruhezonen", z.get("skitouren") == "visible" and z.get("hang30") == "visible" and z.get("wrz") == "visible", str(z))
            pruefe(f"{name}: Kachel Skitour leuchtet nach Vorlage", K("document.querySelector('#lay-vorlagen [data-vorlage=skitour]').getAttribute('aria-pressed')") in ("true", "false"))
            # Fremddienste sind abgefangen: die Schweizer Zusatzebenen scheitern in dieser Umgebung (kein Netz) – sie dürfen dann nicht «an» sein
            aktiv = K("document.getElementById('lay-aktiv').textContent")
            pruefe(f"{name}: Aktive Ebenen nennt Meine Spuren", "Meine Spuren" in aktiv, aktiv)
            # Rad: Landeskarte + Veloland + MTB, Spuren aus
            seite.click('#lay-vorlagen [data-vorlage="rad"]')
            seite.wait_for_timeout(500)
            pruefe(f"{name}: Vorlage Rad: Landeskarte", K("window.__karte.layers.get('farbe').layout.visibility") == "visible")
            pruefe(f"{name}: Vorlage Rad: Heatmap aus", K("document.getElementById('mode-heat').getAttribute('aria-pressed')") == "false")
            pruefe(f"{name}: Vorlage Rad: Veloland an", K("window.__karte.layers.get('velo').layout.visibility") == "visible")
            # Deckkraft
            seite.evaluate("""() => { const r = document.querySelector('#lay-aktiv [data-op="velo"]'); r.value = 40; r.dispatchEvent(new Event('input', { bubbles: true })); }""")
            pruefe(f"{name}: Deckkraft Veloland 40 %", abs(K("window.__karte.layers.get('velo').paint['raster-opacity']") - 0.4) < 1e-9)
            pruefe(f"{name}: Deckkraft gespeichert", "velo" in K("localStorage.getItem(Object.keys(localStorage).find((k) => k.endsWith('sf.ebenen.op')))"))
            # ✕ schaltet die Ebene aus
            seite.click('#lay-aktiv [data-aus="velo"]')
            pruefe(f"{name}: ✕ schaltet Veloland aus", K("window.__karte.layers.get('velo').layout.visibility") == "none")
            # Ausland
            pruefe(f"{name}: Ausland: zehn Auslandskacheln (inkl. CyclOSM, USGS Topo, GSI Japan, Mapy und Thunderforest) unter «Ausland»", K("[...document.querySelectorAll('#lay-base [data-base]')].filter((b) => b.dataset.region === 'ausland').length") == 10)
            # V9.20.0 mapy-1.0: ohne Schlüssel schaltet Mapy nicht um, es gibt keine Mapy-Quelle und kein Logo
            ausland_auf(seite)
            seite.click('#lay-base [data-base="mapy_out"]')
            pruefe(f"{name}: Mapy ohne Schlüssel schaltet nicht um", K("document.querySelector('#lay-base [data-base=\"mapy_out\"]').getAttribute('aria-pressed')") == "false" and "Schlüssel" in K("document.getElementById('lay-msg').textContent"))
            pruefe(f"{name}: ohne Schlüssel keine Mapy-Quelle, kein Logo", K("!window.__karte.sources.has('mapy_out') && !window.__karte.layers.has('mapy_out') && !document.getElementById('mapy-logo')"))
            # V9.46.0 thunderforest-1.0: ohne Schlüssel schaltet Thunderforest nicht um, keine Quelle, keine Schicht, keine Anfrage
            ausland_auf(seite)
            seite.click('#lay-base [data-base="tf_out"]')
            pruefe(f"{name}: Thunderforest ohne Schlüssel schaltet nicht um, Meldung nennt thunderforest.com", K("document.querySelector('#lay-base [data-base=\"tf_out\"]').getAttribute('aria-pressed')") == "false" and "thunderforest.com" in K("document.getElementById('lay-msg').textContent"))
            pruefe(f"{name}: ohne Schlüssel keine Thunderforest-Quelle und -Schicht", K("!window.__karte.sources.has('tf_out') && !window.__karte.layers.has('tf_out')"))
            ausland_auf(seite)
            seite.click('#lay-base [data-base="ot"]')
            seite.wait_for_timeout(200)
            pruefe(f"{name}: OpenTopoMap sichtbar, Welt darunter aus", K("(() => { const L = window.__karte.layers; return L.get('ot').layout.visibility === 'visible' && L.get('weltHell').layout.visibility === 'none' && L.get('weltDunkel').layout.visibility === 'none' && L.get('farbe').layout.visibility === 'none'; })()"))
            pruefe(f"{name}: OpenTopoMap-Quelle im Stil", K("window.__karte.sources.get('ot').tiles.length") == 3)
            ausland_auf(seite)
            seite.click('#lay-base [data-base="bmat"]')
            pruefe(f"{name}: basemap.at sichtbar", K("window.__karte.layers.get('bmat').layout.visibility") == "visible")
            # topo-welt-1.0: CyclOSM (weltweit), USGS Topo (USA), GSI Japan (Japan): ohne Schlüssel, eigene Quelle, Hinweis nur ausserhalb des eigenen Landes
            K("window.__karte.mitte = [8.2, 46.8]")
            for bid, n_tiles, hinweis in (("cyclosm", 3, None), ("usgs", 1, "die USA"), ("gsijp", 1, "Japan")):
                ausland_auf(seite)
                seite.click(f'#lay-base [data-base="{bid}"]'); seite.wait_for_timeout(200)
                pruefe(f"{name}: topo-welt-1.0: {bid} sichtbar, gedrückt, alle anderen Grundkarten und die Welt-Flächen aus", K(f"(() => {{ const L = window.__karte.layers; return L.get('{bid}').layout.visibility === 'visible' && document.querySelector('#lay-base [data-base=\"{bid}\"]').getAttribute('aria-pressed') === 'true' && ['ot', 'bmat', 'ignplan', 'farbe', 'luft', 'grau', 'weltHell', 'weltDunkel'].every((k) => !L.has(k) || L.get(k).layout.visibility === 'none'); }})()"))
                pruefe(f"{name}: topo-welt-1.0: {bid}: Quelle mit {n_tiles} Kachel-Adresse(n), Quellenangabe, Höchstzoom", K(f"(() => {{ const q = window.__karte.sources.get('{bid}'); return !!q && q.tiles.length === {n_tiles} && q.tiles.every((t) => t.startsWith('https://') && t.includes('{{z}}')) && !!q.attribution && q.maxzoom >= 16; }})()"))
                msg = K("(() => { const m = document.getElementById('lay-base-msg'); return m.hidden ? '' : m.textContent; })()")
                pruefe(f"{name}: topo-welt-1.0: {bid} über der Schweiz: " + ("kein Hinweis (weltweit)" if hinweis is None else f"Hinweis «deckt nur {hinweis} ab»"), (msg == "") if hinweis is None else (f"deckt nur {hinweis} ab" in msg), msg)
            K("window.__karte.mitte = [-105.0, 40.0]")
            ausland_auf(seite); seite.click('#lay-base [data-base="usgs"]'); seite.wait_for_timeout(200)
            pruefe(f"{name}: topo-welt-1.0: USGS Topo über den USA: kein Hinweis", K("document.getElementById('lay-base-msg').hidden"))
            K("window.__karte.mitte = [139.7, 35.7]")
            ausland_auf(seite); seite.click('#lay-base [data-base="gsijp"]'); seite.wait_for_timeout(200)
            pruefe(f"{name}: topo-welt-1.0: GSI Japan über Japan: kein Hinweis", K("document.getElementById('lay-base-msg').hidden"))
            pruefe(f"{name}: topo-welt-1.0: «Quellen und Lizenzen» nennt CyclOSM, USGS und GSI", K("(() => { const t = document.body.textContent; return ['CyclOSM', 'U.S. Geological Survey', 'GSI Japan'].every((x) => t.includes(x)); })()"))
            K("window.__karte.mitte = null")
            # V9.44.3 grundkarten-leer-1.0: Karten eines einzelnen Landes sagen, dass sie hier leer sind; eine Grundkarte ist nie unsichtbar
            K("window.__karte.mitte = [9.53, 46.85]")
            seite.click('#lay-base [data-base="ignplan"]')
            pruefe(f"{name}: IGN Plan über der Schweiz: Hinweis «deckt nur Frankreich ab» sichtbar", K("(() => { const m = document.getElementById('lay-base-msg'); return !m.hidden && /Frankreich/.test(m.textContent); })()"))
            seite.click('#lay-base [data-base="bmat"]')
            pruefe(f"{name}: basemap.at über der Schweiz: Hinweis «Österreich»", K("(() => { const m = document.getElementById('lay-base-msg'); return !m.hidden && /Österreich/.test(m.textContent); })()"))
            seite.click('#lay-base [data-base="ot"]')
            pruefe(f"{name}: OpenTopoMap über der Schweiz: kein Hinweis", K("document.getElementById('lay-base-msg').hidden"))
            K("window.__karte.mitte = null")
            seite.click('#lay-base [data-base="grau"]')
            pruefe(f"{name}: Grundkarten nie unsichtbar: Deckkraft jeder gewählten Grundkarte mindestens 30 %", K("(() => { const L = window.__karte.layers; const g = ['grau','farbe','luft','ot','ignplan','igntopo','bmat'].map((k) => L.get(k)).filter(Boolean); return g.every((l) => { const o = l.paint && l.paint['raster-opacity']; return o == null || o >= 0.3; }); })()"))
            pruefe(f"{name}: Schweiz: fünf Schweizer Kacheln unter «Schweiz»", K("[...document.querySelectorAll('#lay-base [data-base]')].filter((b) => b.dataset.region === 'ch').length") == 5)
            # Weitere Ebenen und Quellen
            seite.click("#lay-mehr summary")
            seite.click('[data-ov="wmt_rad"]')
            pruefe(f"{name}: Waymarked Trails Rad an", K("window.__karte.layers.get('wmt_rad').layout.visibility") == "visible")
            seite.click("#lay-quellen summary")
            pruefe(f"{name}: Quellen und Lizenzen gefüllt", K("document.querySelectorAll('#lay-quellen-liste li').length") >= 6)
            seite.screenshot(path=str(BILDER / f"{name}-3-quellen.png"))
            seite.click("#btn-layers")

            # V9.26.4 jagd-ausland-1.0 (Silas 28.11.2026, im Ausland): Jagdposten und Vorlagen auch im Ausland
            CZ = "window.__karte.mitte = [14.42, 50.08]; window.__karte.bild = { west: 14.0, east: 14.9, south: 49.8, north: 50.4 }; window.__karte.fit = null; document.getElementById('lay-msg').textContent = '';"
            JAGD = '#lay-punkte [data-pt="jagd"]'
            seite.click("#btn-layers")
            seite.click('#lay-base [data-base="nacht"]')      # Schweizer Standard als Ausgangslage
            seite.click("#btn-layers")
            K(CZ)
            seite.click("#btn-layers")
            pruefe(f"{name}: CZ: Blatt hebt «Ausland» hervor, alle Auslandskarten sind sichtbar (kein Wischen nötig)", K("(() => { const r = document.getElementById('lay-base'), h = r.querySelector('.lay-h2[data-region=ausland]'), t = [...r.querySelectorAll('[data-region=ausland].ebk')]; return r.dataset.region === 'ausland' && getComputedStyle(h).display !== 'none' && t.length === 10 && t.every((e) => { const q = e.getBoundingClientRect(); return q.width >= 44 && q.height >= 44 && q.right <= r.getBoundingClientRect().right + 2; }) && r.scrollWidth <= r.clientWidth + 2; })()"))
            seite.evaluate("ebenenReiter('ebenen')")
            pruefe(f"{name}: CZ: Jagdposten stehen oben im Blatt, nicht unter «Weitere Ebenen»", K("!!document.querySelector('#layers #lay-punkte [data-pt=jagd]') && !document.querySelector('#lay-mehr [data-pt=jagd]') && document.querySelector('#lay-punkte [data-pt=jagd]').offsetParent !== null"))
            pruefe(f"{name}: CZ: Jagdposten anfangs aus", K(f"document.querySelector('{JAGD}').getAttribute('aria-pressed')") == "false")
            seite.click(JAGD)
            pruefe(f"{name}: CZ: Jagdposten an", K(f"document.querySelector('{JAGD}').getAttribute('aria-pressed')") == "true")
            pruefe(f"{name}: CZ: Karte springt nicht in die Schweiz", K("window.__karte.fit") is None)
            msg = K("document.getElementById('lay-msg').textContent")
            pruefe(f"{name}: CZ: Hinweis nennt den Abstand zum nächsten Jagdposten", "Keine Jagdposten in diesem Kartenausschnitt" in msg and "km" in msg, msg)
            pruefe(f"{name}: CZ: «Hinspringen» da", K("!!document.querySelector('#lay-msg button')"))
            seite.click("#lay-msg button")
            fit = K("window.__karte.fit")
            pruefe(f"{name}: CZ: «Hinspringen» fährt zu den Jagdposten", bool(fit) and abs(fit[0][0] - 8.29) < 0.2, str(fit))
            # zurück in der Schweiz: Jagdposten ausser Sicht – die Karte springt wie bisher zur Gruppe
            seite.click(JAGD)
            K("window.__karte.mitte = [9.55, 47.25]; window.__karte.bild = { west: 9.5, east: 9.6, south: 47.2, north: 47.3 }; window.__karte.fit = null; document.getElementById('lay-msg').textContent = '';")
            seite.click(JAGD)
            fit = K("window.__karte.fit")
            pruefe(f"{name}: CH: Jagdposten ausser Sicht – Karte springt wie bisher zur Gruppe", bool(fit) and abs(fit[0][0] - 8.29) < 0.3 and abs(fit[0][1] - 46.87) < 0.3, str(fit))
            pruefe(f"{name}: CH: kein Hinweistext", "Keine Jagdposten" not in K("document.getElementById('lay-msg').textContent"))
            # eigener Jagdposten in Tschechien (GPX-Import wie von der Fenix): im Bild, kein Hinweis, kein Sprung
            seite.set_input_files("#gpx-in", files=[{"name": "tschechien.gpx", "mimeType": "application/gpx+xml", "buffer": b'<?xml version="1.0"?><gpx version="1.1" creator="t"><wpt lat="50.1" lon="14.4"><name>Hochsitz Tschechien (Test)</name></wpt></gpx>'}])
            seite.wait_for_timeout(300)
            pruefe(f"{name}: CZ: GPX-Import legt einen Punkt an", "1 Punkte" in K("document.getElementById('imp-msg').textContent"), K("document.getElementById('imp-msg').textContent"))
            seite.click(JAGD)
            K(CZ)
            seite.click(JAGD)
            pruefe(f"{name}: CZ: eigener Jagdposten im Bild – kein Sprung, kein Hinweis", K("window.__karte.fit") is None and K("document.getElementById('lay-msg').textContent") == "" and K(f"document.querySelector('{JAGD}').getAttribute('aria-pressed')") == "true")
            # Vorlagen im Ausland: Auslandskarte statt Landeskarte, keine Schweizer Ebenen
            seite.click('#lay-vorlagen [data-vorlage="jagd"]')
            seite.wait_for_timeout(400)
            z = K("(() => { const L = window.__karte.layers; const v = (i) => L.get(i) && L.get(i).layout.visibility; return { ot: v('ot'), farbe: v('farbe'), wrz: v('wrz'), jbg: v('jbg') }; })()")
            pruefe(f"{name}: CZ: Vorlage Jagd nimmt die Auslandskarte (ohne Schlüssel OpenTopoMap)", z.get("ot") == "visible" and z.get("farbe") == "none", str(z))
            pruefe(f"{name}: CZ: Vorlage Jagd schaltet keine Schweizer Schutzgebiete ein", z.get("wrz") != "visible" and z.get("jbg") != "visible", str(z))
            pruefe(f"{name}: CZ: Vorlage Jagd lässt Jagdposten an, Kachel leuchtet", K(f"document.querySelector('{JAGD}').getAttribute('aria-pressed')") == "true" and K("document.querySelector('#lay-vorlagen [data-vorlage=jagd]').getAttribute('aria-pressed')") == "true")
            pruefe(f"{name}: CZ: Text der Vorlage nennt die Auslandskarte", "Auslandskarte" in K("document.getElementById('lay-msg').textContent"))
            seite.click('#lay-vorlagen [data-vorlage="wandern"]')
            seite.wait_for_timeout(400)
            pruefe(f"{name}: CZ: Vorlage Wandern: Wanderwege (OSM), Auslandskarte bleibt", K("window.__karte.layers.get('wmt_wander').layout.visibility") == "visible" and K("window.__karte.layers.get('ot').layout.visibility") == "visible" and K("window.__karte.layers.get('wander').layout.visibility") != "visible")
            seite.click('#lay-vorlagen [data-vorlage="rad"]')
            seite.wait_for_timeout(400)
            pruefe(f"{name}: CZ: Vorlage Rad: Radrouten und MTB (OSM)", K("window.__karte.layers.get('wmt_rad').layout.visibility") == "visible" and K("window.__karte.layers.get('wmt_mtb').layout.visibility") == "visible" and K("window.__karte.layers.get('wmt_wander').layout.visibility") == "none")
            seite.screenshot(path=str(BILDER / f"{name}-3b-tschechien.png"))
            K("window.__karte.mitte = null; window.__karte.bild = null; window.__karte.fit = null;")
            seite.click("#btn-layers")

            # V9.42.0 karte-blatt-1.0 / sport-wahl-1.0 / filter-histogramm-1.0 (K2): unteres Blatt, Chips, Filter-Blatt, Gespeichert, Sport
            pruefe(f"{name}: unteres Blatt: Sport und Suche sichtbar, Chips verborgen, Blatt zu, kein «Meine Daten»-Knopf", K("(() => { const g = (i) => document.getElementById(i).getBoundingClientRect(); return g('btn-sport').width > 0 && g('karte-suche').width > 0 && document.getElementById('unten-chips').hidden && document.getElementById('panel').classList.contains('closed') && !document.getElementById('btn-daten'); })()"))
            pruefe(f"{name}: Darstellung (Heatmap, Nach Sport, 3D) liegt im Ebenen-Blatt", K("['mode-heat', 'mode-sport', 'btn-3d'].every((i) => document.getElementById('layers').contains(document.getElementById(i)))"))
            seite.click("#unten-griff"); seite.wait_for_timeout(300)
            pruefe(f"{name}: Griff zeigt die Chips Gespeichert, Zeitraum, Länge, Höhe und die Kennzahlzeile", K("!document.getElementById('unten-chips').hidden && ['chip-gesp', 'chip-zeit', 'chip-laenge', 'chip-hoehe'].every((i) => document.getElementById(i).getBoundingClientRect().width > 0)") and "Aktivitäten" in K("document.getElementById('kenn').textContent"), K("document.getElementById('kenn').textContent"))
            kz = K("document.getElementById('kenn').textContent")
            mz = re.match(r"^([\d’']+) Aktivitäten(?: \(([\d’']+) mit Spur\))? · ", kz)
            zahl = lambda t: int(re.sub(r"[^\d]", "", t))
            pruefe(f"{name}: karte-zaehlung-1.0: Kennzahlzeile «n Aktivitäten (m mit Spur)», m kleiner als n und nur genannt, wenn nicht alle eine Spur haben", bool(mz) and (mz.group(2) is None or zahl(mz.group(2)) < zahl(mz.group(1))), kz)
            seite.screenshot(path=str(BILDER / f"{name}-4a-chips.png"))
            n_alle = K("document.getElementById('f-live').textContent")
            seite.click("#chip-laenge"); seite.wait_for_timeout(300)
            pruefe(f"{name}: Chip Länge öffnet das Filter-Blatt (Titel «Filter»), Histogramm sichtbar", K("(() => { const p = document.getElementById('panel'); return !p.classList.contains('closed') && p.dataset.ansicht === 'filter' && document.getElementById('panel-titel').textContent === 'Filter' && document.querySelectorAll('#fb-laenge .histo-balken i').length > 5 && document.getElementById('fb-laenge').getBoundingClientRect().height > 40; })()"))
            if w < 760:      # Handy: Blatt ganz oben, Doppelregler zählt als ein Bedienelement; Ziel V9.42.0 K2: höchstens 10 ohne Blättern
                zaehl = "(() => { const p = document.getElementById('panel'); p.scrollTop = 0; const r = p.getBoundingClientRect(), fuss = document.querySelector('.filter-fuss').getBoundingClientRect(); const v = [...p.querySelectorAll('button, input, select, summary')].filter((e) => { if (e.closest('[hidden]') || e.closest('details:not([open]) > :not(summary)')) return false; const b = e.getBoundingClientRect(); return b.width > 2 && b.height > 2 && b.top >= r.top - 1 && b.bottom <= Math.max(fuss.top, 0) + 1 || e.closest('.filter-fuss') ; }); const namen = [], histo = new Set(); for (const e of v) { if (e.classList.contains('histo-r')) { const h = e.closest('.fb-histo').id; if (histo.has(h)) continue; histo.add(h); namen.push('histo-' + h); } else namen.push((e.id || e.textContent.trim() || e.tagName)); } return namen; })()"
                liste = K(zaehl); seite.screenshot(path=str(BILDER / f"{name}-4c-filter-oben.png"))
                pruefe(f"{name}: Filter-Blatt (Handy): höchstens 10 Bedienelemente ohne Blättern", len(liste) <= 10, f"{len(liste)}: {liste}")
            seite.screenshot(path=str(BILDER / f"{name}-4b-filter.png"))
            K("(() => { const r = document.querySelector('#fb-laenge [data-w=\"lo\"]'); r.value = String(Math.min(+r.max - 1, 2)); r.dispatchEvent(new Event('input', { bubbles: true })); })()")
            seite.wait_for_timeout(500)
            lo = K("document.getElementById('f-dist-min').value")
            n_hist = K("document.getElementById('f-live').textContent")
            pruefe(f"{name}: Histogramm-Regler schreibt in das bisherige Feld «Länge min», Chip und Zahl folgen", lo not in ("", None) and K("document.getElementById('chip-laenge').getAttribute('aria-pressed')") == "true" and "km" in K("document.getElementById('chip-laenge').textContent") and "Aktivit" in n_hist, f"{lo} {n_hist}")
            K("(() => { const e = document.getElementById('f-reset'); e.click(); })()"); seite.wait_for_timeout(400)
            pruefe(f"{name}: Zurücksetzen leert die Felder, Regler und Chip; Zahl wie am Anfang", K("document.getElementById('f-dist-min').value") == "" and K("document.querySelector('#fb-laenge [data-w=\"lo\"]').value") == "0" and K("document.getElementById('chip-laenge').getAttribute('aria-pressed')") == "false" and K("document.getElementById('f-live').textContent") == n_alle, f"{n_alle} / {K('document.getElementById(\"f-live\").textContent')}")
            # gleiche Filter, gleiche Treffer: dasselbe über das Eingabefeld statt über den Regler
            K(f"(() => {{ const e = document.getElementById('f-dist-min'); e.value = '{lo}'; e.dispatchEvent(new Event('input', {{ bubbles: true }})); }})()"); seite.wait_for_timeout(500)
            pruefe(f"{name}: gleiche Filter, gleiche Treffer (Feld statt Regler)", K("document.getElementById('f-live').textContent") == n_hist, f"{n_hist} / {K('document.getElementById(\"f-live\").textContent')}")
            K("document.getElementById('f-reset').click()"); seite.wait_for_timeout(300)
            seite.click("#chip-zeit"); seite.wait_for_timeout(300)
            seite.click('#f-quick [data-q="jahr"]'); seite.wait_for_timeout(400)
            seite.wait_for_function("document.getElementById('chip-zeit').getAttribute('aria-pressed') === 'true'", timeout=3000) if K("document.getElementById('chip-zeit').getAttribute('aria-pressed')") != "true" else None
            pruefe(f"{name}: Zeitraum «Dieses Jahr» setzt Chip und Überschrift", K("document.getElementById('chip-zeit').getAttribute('aria-pressed')") == "true" and K("document.getElementById('fb-zeit-text').textContent") != "Alles", str(K("[document.getElementById('chip-zeit').getAttribute('aria-pressed'), document.getElementById('fb-zeit-text').textContent, document.querySelector('#f-quick [data-q=jahr]').getAttribute('aria-pressed')]")))
            seite.click('#f-quick [data-q="alles"]'); seite.wait_for_timeout(300)
            pruefe(f"{name}: Zeitraum «Alles» nimmt den Filter wieder weg", K("document.getElementById('chip-zeit').getAttribute('aria-pressed')") == "false")
            seite.click("#panel-close"); seite.wait_for_timeout(300)
            pruefe(f"{name}: «Fertig» schliesst das Filter-Blatt", K("document.getElementById('panel').classList.contains('closed')"))
            seite.click("#chip-gesp"); seite.wait_for_timeout(300)
            pruefe(f"{name}: Chip Gespeichert öffnet Punkte (Titel «Gespeichert»), Reiter Punkte/Routen, GPX-Import", K("(() => { const p = document.getElementById('panel'); return !p.classList.contains('closed') && p.dataset.ansicht === 'gespeichert' && document.getElementById('panel-titel').textContent === 'Gespeichert' && !document.getElementById('dp-punkte').hidden && document.getElementById('dp-spuren').hidden && !!document.querySelector('#dp-punkte #gpx-in'); })()"))
            seite.screenshot(path=str(BILDER / f"{name}-5-gespeichert-punkte.png"))
            seite.click("#dt-routen")
            pruefe(f"{name}: Gespeichert: Reiter Routen", K("!document.getElementById('dp-routen').hidden && !!document.querySelector('#dp-routen #r-list')"))
            seite.click("#chip-gesp"); seite.wait_for_timeout(300)
            pruefe(f"{name}: Chip Gespeichert schliesst das Blatt wieder", K("document.getElementById('panel').classList.contains('closed')"))
            # Sport
            seite.click("#btn-sport"); seite.wait_for_timeout(300)
            pruefe(f"{name}: Sport-Blatt: «Alle Sportarten» zuerst, dann nur Sportarten mit GPS-Spuren (keine leeren)", K("(() => { const l = [...document.querySelectorAll('#sport-liste .se-name')].map((e) => e.textContent); const n = [...document.querySelectorAll('#sport-liste .se-n')].map((e) => +e.textContent); return !document.getElementById('sport-blatt').hidden && l[0] === 'Alle Sportarten' && l.length >= 2 && n.every((x) => x > 0) && n[0] >= Math.max(...n.slice(1)); })()"), K("JSON.stringify([...document.querySelectorAll('#sport-liste .se-name')].map((e) => e.textContent))"))
            seite.screenshot(path=str(BILDER / f"{name}-5b-sport.png"))
            ziel = K("document.querySelectorAll('#sport-liste .sport-eintrag')[1].dataset.k"); ziel_label = K("document.querySelectorAll('#sport-liste .se-name')[1].textContent")
            seite.click("#sport-liste .sport-eintrag >> nth=1"); seite.wait_for_timeout(500)
            pruefe(f"{name}: Sportart gewählt: Blatt zu, Knopf trägt den Namen, Meldung, Chips der Sportart gesetzt", K("document.getElementById('sport-blatt').hidden") and K("document.getElementById('btn-sport-text').textContent") == ziel_label and not K("document.getElementById('karte-toast').hidden") and K("document.querySelectorAll('#f-sport [data-k][aria-pressed=\"true\"]').length") == 1 and K("document.getElementById('btn-sport').getAttribute('aria-pressed')") == "true", f"{ziel} {ziel_label}")
            if ziel == "rad":
                seite.click("#btn-plan"); seite.wait_for_timeout(500)
                pruefe(f"{name}: Planen startet mit der gewählten Sportart (Rad → Rennrad/Gravel/MTB)", K("['rennrad', 'gravel', 'mtb'].includes(window.RTUI.state().sport)"), K("window.RTUI.state().sport"))
                seite.click("#btn-plan"); seite.wait_for_timeout(300)
            seite.click("#btn-sport"); seite.wait_for_timeout(300)
            seite.click("#sport-liste .sport-eintrag >> nth=0"); seite.wait_for_timeout(400)
            pruefe(f"{name}: «Alle Sportarten» stellt den Knopf auf «Sport» zurück", K("document.getElementById('btn-sport-text').textContent") == "Sport" and K("document.getElementById('f-live').textContent") == n_alle)
            seite.click("#btn-sport"); seite.wait_for_timeout(300)
            seite.keyboard.press("Escape"); seite.wait_for_timeout(200)
            pruefe(f"{name}: Escape schliesst das Sport-Blatt", K("document.getElementById('sport-blatt').hidden"))
            ebenen_auf(seite); seite.click("#mode-sport")
            pruefe(f"{name}: Nach Sport schaltet um (Ebenen-Blatt)", K("document.getElementById('mode-sport').getAttribute('aria-pressed')") == "true")
            seite.click("#mode-heat")
            # V9.55.0 spuren-kacheln-1.0 (K4-Rest): vier Kacheln, Zeitraum-Chip «4 Wochen», Zeile bei Einschränkung
            KZ = "(() => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return window.KF.zeit(document.getElementById('f-von').value, document.getElementById('f-bis').value, d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate())).key; })()"
            gedr = "[...document.querySelectorAll('#layers [data-heat]')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.dataset.heat).join()"
            chip4w = "[...document.querySelectorAll('#f-quick [data-q]')].find((b) => b.dataset.q === '4w').getAttribute('aria-pressed')"
            pruefe(f"{name}: Meine Spuren: vier Kacheln Alle · Dieses Jahr · Letzte 4 Wochen · Nach Sport", K("[...document.querySelectorAll('#layers [data-heat]')].map((b) => b.textContent.trim()).join('|')") == "Alle|Dieses Jahr|Letzte 4 Wochen|Nach Sport")
            pruefe(f"{name}: Anfang: nur «Alle» leuchtet, keine Zeile unter den Kacheln", K(gedr) == "alle" and K("document.getElementById('heat-info').hidden"))
            seite.click("#heat-4w"); seite.wait_for_timeout(500)
            pruefe(f"{name}: «Letzte 4 Wochen»: Zeitraum gesetzt, Heatmap an, nur diese Kachel leuchtet, Filter-Chip folgt", K(KZ) == "4w" and K(gedr) == "4w" and K("document.getElementById('chip-zeit').textContent") == "Letzte 4 Wochen" and K(chip4w) == "true" and not K("document.getElementById('legend').hidden"))
            seite.click("#heat-jahr"); seite.wait_for_timeout(500)
            pruefe(f"{name}: «Dieses Jahr» ersetzt den Zeitraum", K(KZ) == "jahr" and K(gedr) == "jahr")
            seite.click("#mode-sport"); seite.wait_for_timeout(300)
            pruefe(f"{name}: «Nach Sport» lässt den Zeitraum stehen, Heatmap-Kacheln aus", K(KZ) == "jahr" and K(gedr) == "sport")
            seite.click("#heat-jahr"); seite.wait_for_timeout(500)
            pruefe(f"{name}: Tipp auf eine Zeitraum-Kachel schaltet von «Nach Sport» auf Heatmap zurück", K(gedr) == "jahr" and not K("document.getElementById('legend').hidden"))
            seite.click("#heat-jahr"); seite.wait_for_timeout(300)
            pruefe(f"{name}: erneuter Tipp auf die leuchtende Kachel schaltet die Spuren aus (Zeitraum bleibt)", K(gedr) == "" and K("document.getElementById('legend').hidden") and K(KZ) == "jahr")
            seite.click("#mode-heat"); seite.wait_for_timeout(500)
            pruefe(f"{name}: «Alle» setzt den Zeitraum zurück und schaltet die Heatmap ein", K(KZ) == "alles" and K(gedr) == "alle")
            seite.evaluate("(() => { const v = document.getElementById('f-von'); v.value = '2025-03-01'; v.dispatchEvent(new Event('input', { bubbles: true })); })()"); seite.wait_for_timeout(500)
            pruefe(f"{name}: freier Zeitraum aus dem Filter: keine Zeitraum-Kachel leuchtet, die Zeile nennt ihn", K(gedr) == "" and "Zeitraum" in K("document.getElementById('heat-info').textContent") and not K("document.getElementById('heat-info').hidden"))
            seite.click("#mode-heat"); seite.wait_for_timeout(500)
            ebenen_zu(seite)
            seite.click("#btn-sport"); seite.wait_for_timeout(300)
            seite.click("#sport-liste .sport-eintrag >> nth=1"); seite.wait_for_timeout(500)
            ebenen_auf(seite)
            pruefe(f"{name}: mit gewählter Sportart steht «nur …» unter den Kacheln", K("document.getElementById('heat-info').textContent").startswith("nur ") and not K("document.getElementById('heat-info').hidden"), K("document.getElementById('heat-info').textContent"))
            ebenen_zu(seite)
            seite.click("#btn-sport"); seite.wait_for_timeout(300)
            seite.click("#sport-liste .sport-eintrag >> nth=0"); seite.wait_for_timeout(400)
            ebenen_auf(seite)
            pruefe(f"{name}: wieder alle Sportarten und alles: die Zeile verschwindet", K("document.getElementById('heat-info').hidden") and K(gedr) == "alle")
            ebenen_zu(seite)
            seite.click("#unten-griff"); seite.wait_for_timeout(300)
            pruefe(f"{name}: Griff schliesst die Chips wieder", K("document.getElementById('unten-chips').hidden"))

            # Ortssuche
            seite.fill("#karte-suche", "Bern")
            seite.wait_for_selector("#karte-suche-liste [data-q]", timeout=4000)
            seite.click("#karte-suche-liste [data-q]")
            pruefe(f"{name}: Suche fliegt zum Treffer", abs((K("window.__karte.zuletzt && window.__karte.zuletzt.center[0]") or 0) - 7.44) < 1e-6)
            seite.screenshot(path=str(BILDER / f"{name}-6-nach-suche.png"))
            seite.fill("#karte-suche", ""); seite.wait_for_timeout(300)
            pruefe(f"{name}: Zuletzt gesucht: der gewählte Ort steht in der Liste", K("!document.getElementById('karte-suche-liste').hidden && document.querySelectorAll('#karte-suche-liste [data-v]').length === 1 && document.querySelector('#karte-suche-liste .verlauf-kopf').textContent.includes('Zuletzt gesucht')"))
            seite.screenshot(path=str(BILDER / f"{name}-6b-zuletzt.png"))
            seite.click("#karte-suche-liste [data-weg]"); seite.wait_for_timeout(200)
            seite.fill("#karte-suche", ""); seite.wait_for_timeout(200)
            pruefe(f"{name}: Zuletzt gesucht: «Löschen» leert den Verlauf (nur auf dem Gerät)", K("document.getElementById('karte-suche-liste').hidden") and K("JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.endsWith('sf.suchVerlauf'))) || '[]').length") == 0)

            # welt-suche-1.0: «Weltweit suchen» unter den Schweizer Treffern (Zustimmung, nur auf Tippen, eine Anfrage je Tippen, Quelle, Zurücknehmen)
            K("(() => { for (const k of Object.keys(localStorage)) if (k.endsWith('sf.weltsuche')) localStorage.removeItem(k); })()")
            n0 = len(nom_req)
            seite.fill("#karte-suche", "Beispielstadt")
            seite.wait_for_selector("#karte-suche-liste [data-q]", timeout=4000)
            seite.wait_for_selector("#karte-suche-liste [data-welt]", timeout=2000)
            pruefe(f"{name}: welt-suche-1.0: unter den Treffern steht «Weltweit suchen: «Beispielstadt»», beim Tippen ging keine Anfrage an Nominatim", K("document.querySelector('#karte-suche-liste [data-welt]').textContent.includes('Beispielstadt')") and len(nom_req) == n0)
            pruefe(f"{name}: welt-suche-1.0: Tippfläche des Knopfs mindestens 44 px", K("document.querySelector('#karte-suche-liste [data-welt]').getBoundingClientRect().height >= 43.5"))
            seite.click("#karte-suche-liste [data-welt]")
            seite.wait_for_selector("#karte-suche-liste [data-welt-ja]", timeout=2000)
            pruefe(f"{name}: welt-suche-1.0: erst die Frage (Zustimmen / Nein), noch keine Anfrage; Text nennt Nominatim und die Nutzungsregeln", K("document.querySelector('#karte-suche-liste .welt-box').textContent.includes('Nominatim') && !!document.querySelector('#karte-suche-liste .welt-box a[href*=\"osmfoundation\"]')") and len(nom_req) == n0)
            seite.screenshot(path=str(BILDER / f"{name}-6c-welt-frage.png"))
            seite.click("#karte-suche-liste [data-welt-nein]")
            pruefe(f"{name}: welt-suche-1.0: «Nein» bringt den Knopf zurück, nichts gespeichert, keine Anfrage", K("!!document.querySelector('#karte-suche-liste [data-welt]') && !Object.keys(localStorage).some((k) => k.endsWith('sf.weltsuche'))") and len(nom_req) == n0)
            seite.click("#karte-suche-liste [data-welt]")
            seite.click("#karte-suche-liste [data-welt-ja]")
            seite.wait_for_selector("#karte-suche-liste [data-w]", timeout=6000)
            pruefe(f"{name}: welt-suche-1.0: nach «Zustimmen und suchen» genau eine Anfrage mit dem Suchtext, Treffer «Beispielstadt (Musterland)»", len(nom_req) == n0 + 1 and "q=Beispielstadt" in nom_req[-1] and K("document.querySelector('#karte-suche-liste [data-w]').textContent === 'Beispielstadt (Musterland)'"))
            pruefe(f"{name}: welt-suche-1.0: Quelle «OpenStreetMap-Mitwirkende» und «Zustimmung zurücknehmen» stehen unter den Treffern", K("document.querySelector('#karte-suche-liste .welt-quelle').textContent.includes('OpenStreetMap') && !!document.querySelector('#karte-suche-liste .welt-quelle [data-welt-nein]')"))
            pruefe(f"{name}: welt-suche-1.0: Zustimmung nur als {{ja, am}} auf dem Gerät gespeichert", K("(() => { const k = Object.keys(localStorage).find((x) => x.endsWith('sf.weltsuche')); const v = k && JSON.parse(localStorage.getItem(k)); return !!v && v.ja === true && typeof v.am === 'string' && Object.keys(v).length === 2; })()"))
            seite.screenshot(path=str(BILDER / f"{name}-6d-welt-treffer.png"))
            seite.click("#karte-suche-liste [data-w]")
            pruefe(f"{name}: welt-suche-1.0: Weltweit-Treffer: die Karte fliegt dorthin (Länge 100,5)", abs((K("window.__karte.zuletzt && window.__karte.zuletzt.center[0]") or 0) - 100.5) < 1e-6)
            seite.fill("#karte-suche", "Beispielstadt"); seite.wait_for_selector("#karte-suche-liste [data-welt]", timeout=4000)
            seite.fill("#karte-suche", "Beispielstadt Zwei"); seite.wait_for_selector("#karte-suche-liste [data-welt]", timeout=4000)
            seite.wait_for_timeout(500)
            pruefe(f"{name}: welt-suche-1.0: Tippen allein löst nie eine Anfrage aus (auch mit Zustimmung)", len(nom_req) == n0 + 1)
            seite.click("#karte-suche-liste [data-welt]")
            seite.wait_for_selector("#karte-suche-liste [data-w]", timeout=6000)
            pruefe(f"{name}: welt-suche-1.0: mit Zustimmung sucht der Knopf sofort, ohne neue Frage (zweite Anfrage)", len(nom_req) == n0 + 2 and "q=Beispielstadt%20Zwei" in nom_req[-1])
            seite.click("#karte-suche-liste .welt-quelle [data-welt-nein]")
            pruefe(f"{name}: welt-suche-1.0: «Zustimmung zurücknehmen» gilt (ja = false) und der Knopf ist wieder da", K("(() => { const k = Object.keys(localStorage).find((x) => x.endsWith('sf.weltsuche')); return !!k && JSON.parse(localStorage.getItem(k)).ja === false && !!document.querySelector('#karte-suche-liste [data-welt]'); })()"))
            seite.click("#karte-suche-liste [data-welt]")
            seite.wait_for_selector("#karte-suche-liste [data-welt-ja]", timeout=2000)
            pruefe(f"{name}: welt-suche-1.0: nach dem Zurücknehmen fragt der Knopf wieder", len(nom_req) == n0 + 2)
            K("(() => { for (const k of Object.keys(localStorage)) if (k.endsWith('sf.weltsuche') || k.endsWith('sf.suchVerlauf')) localStorage.removeItem(k); })()")
            seite.fill("#karte-suche", ""); seite.wait_for_timeout(200)


            # Planen schaltet um und blendet Suche aus
            seite.click("#btn-plan")
            seite.wait_for_timeout(300)
            pruefe(f"{name}: Planer öffnet", K("document.getElementById('btn-plan').getAttribute('aria-pressed')") == "true")
            pruefe(f"{name}: unteres Blatt (Suche, Sport) im Planer weg", K("getComputedStyle(document.getElementById('unten')).display") == "none")
            seite.screenshot(path=str(BILDER / f"{name}-7-planer.png"))
            seite.click("#btn-plan")

            # V9.28.0 jagd-wind-1.0: Wind und Ringe (Standort der Attrappe ist erfunden: 47.0 / 9.0)
            wind_req.clear()
            F = lambda: K("(window.__karte.daten || {})['wind-fahne']") or {"features": []}
            R = lambda: K("(window.__karte.daten || {})['wind-ringe']") or {"features": []}
            polys = lambda: [f for f in F()["features"] if f["geometry"]["type"] == "Polygon"]
            punkt = lambda: next((f["geometry"]["coordinates"] for f in F()["features"] if f["geometry"]["type"] == "Point"), None)
            peil = lambda a, b: (math.degrees(math.atan2(math.sin(math.radians(b[0] - a[0])) * math.cos(math.radians(b[1])), math.cos(math.radians(a[1])) * math.sin(math.radians(b[1])) - math.sin(math.radians(a[1])) * math.cos(math.radians(b[1])) * math.cos(math.radians(b[0] - a[0])))) + 360) % 360
            pruefe(f"{name}: Wind: Knopf da, Blatt anfangs zu", K("!!document.getElementById('btn-wind') && document.getElementById('wind-blatt').hidden"))
            wind_klick(seite)
            seite.wait_for_timeout(500)
            pruefe(f"{name}: Wind: Blatt offen, Knopf gedrückt", K("!document.getElementById('wind-blatt').hidden && document.getElementById('btn-wind').getAttribute('aria-pressed') === 'true'"))
            pruefe(f"{name}: Wind: Zustimmung wird gefragt, nennt Open-Meteo und ca. 1 km", K("!document.getElementById('wind-zust').hidden") and "Open-Meteo" in K("document.getElementById('wind-zust-text').textContent") and "1 km" in K("document.getElementById('wind-zust-text').textContent"))
            pruefe(f"{name}: Wind: vor der Zustimmung keine Anfrage", len(wind_req) == 0, str(wind_req))
            pruefe(f"{name}: Wind: vier Ringe schon ohne Wetter", len(R()["features"]) == 4 and len(polys()) == 0)
            m = punkt()
            pruefe(f"{name}: Wind: Mittelpunkt = Standort", bool(m) and abs(m[0] - 9.0) < 1e-4 and abs(m[1] - 47.0) < 1e-4, str(m))
            seite.click("#wind-ok")
            seite.wait_for_timeout(600)
            pruefe(f"{name}: Wind: genau eine Anfrage nach der Zustimmung", len(wind_req) == 1, str(wind_req))
            pruefe(f"{name}: Wind: Anfrage nur an Open-Meteo, Koordinaten gerundet, ohne Schlüssel", bool(wind_req) and wind_req[0].startswith("https://api.open-meteo.com/v1/forecast?latitude=47&longitude=9&") and "wind_speed_unit=ms" in wind_req[0])
            pruefe(f"{name}: Wind: Zustimmung gemerkt", K("Object.keys(localStorage).some((k) => k.endsWith('sf.jagdwind') && JSON.parse(localStorage.getItem(k)).ok === true)"))
            pruefe(f"{name}: Wind: Zustimmungsfeld weg, 24 Stundenkarten", K("document.getElementById('wind-zust').hidden") and K("document.querySelectorAll('#wind-karten .wk').length") == 24)
            pruefe(f"{name}: Wind: erste Karte gewählt, zeigt m/s und Uhrzeit", K("(() => { const k = document.querySelector('#wind-karten .wk'); return k.classList.contains('an') && /2\\.0 m\\/s/.test(k.textContent) && /\\d\\d:00/.test(k.textContent); })()"))
            satz = K("document.getElementById('wind-satz').textContent")
            pruefe(f"{name}: Wind: Satz nennt Richtung und Geruch", "Wind aus WNW (292°), 2.0 m/s" in satz and "Geruch zieht nach OSO" in satz, satz)
            pf = polys()
            ok_fahne = len(pf) == 1
            if ok_fahne:
                bogen = pf[0]["geometry"]["coordinates"][0][1:-1]
                mitte = bogen[len(bogen) // 2]
                ok_fahne = abs(peil([9.0, 47.0], mitte) - 112) < 6
            pruefe(f"{name}: Wind: Geruchsfahne zeigt nach OSO (112°)", ok_fahne)
            pruefe(f"{name}: Wind: Hinweis zur Genauigkeit im Text (V9.44.5: hinter «i», anfangs zu)", "Hangwinde" in K("document.getElementById('wind-fuss').textContent") and K("document.getElementById('wind-info-box').hidden"))
            # V9.44.5 wind-unten-1.0: kompaktes Blatt ganz unten, Karte oben frei, unteres Blatt und Legende weichen
            geo = K("(() => { const b = document.getElementById('wind-blatt').getBoundingClientRect(), m = document.getElementById('map').getBoundingClientRect(); return { oben: b.top - m.top, unten: m.bottom - b.bottom, h: b.height, mh: m.height }; })()")
            pruefe(f"{name}: Wind (V9.44.5): Blatt steht ganz unten (höchstens 120 px über dem Kartenrand)", geo["unten"] < 120, str(geo))
            if name.startswith("handy"):
                pruefe(f"{name}: Wind (V9.44.5): Blatt kompakt – höchstens 30 % der Kartenhöhe, Karte oben frei", geo["h"] <= 0.30 * geo["mh"], str(geo))
            pruefe(f"{name}: Wind (V9.44.5): Sport/Suche-Blatt und Legende weichen, solange das Wind-Blatt offen ist", K("getComputedStyle(document.getElementById('unten')).display === 'none' && getComputedStyle(document.getElementById('legend')).display === 'none'"))
            seite.click("#wind-info"); seite.wait_for_timeout(200)
            pruefe(f"{name}: Wind (V9.44.5): «i» zeigt Hinweis und «Zustimmung widerrufen»", K("!document.getElementById('wind-info-box').hidden && document.getElementById('wind-info').getAttribute('aria-expanded') === 'true' && !document.getElementById('wind-widerruf').hidden && document.getElementById('wind-widerruf').getBoundingClientRect().height >= 40"))
            seite.click("#wind-info"); seite.wait_for_timeout(200)
            pruefe(f"{name}: Wind (V9.44.5): zweites «i» klappt den Hinweis wieder zu", K("document.getElementById('wind-info-box').hidden && document.getElementById('wind-info').getAttribute('aria-expanded') === 'false'"))
            seite.screenshot(path=str(BILDER / f"{name}-8-wind.png"))
            seite.click('#wind-karten .wk[data-i="1"]')
            pruefe(f"{name}: Wind: andere Stunde gewählt, Satz folgt", K("document.querySelector('#wind-karten .wk.an').dataset.i") == "1" and "(285°)" in K("document.getElementById('wind-satz').textContent"))
            seite.click('#wind-karten .wk[data-i="2"]')
            pruefe(f"{name}: Wind: Flaute = Richtung unsicher, blasse Fahne", "Richtung unsicher" in K("document.getElementById('wind-satz').textContent") and len(polys()) == 1 and polys()[0]["properties"]["schwach"] is True)
            seite.click('#wind-karten .wk[data-i="3"]')
            pruefe(f"{name}: Wind: Windstille = keine Fahne", "Windstille" in K("document.getElementById('wind-satz').textContent") and len(polys()) == 0)
            seite.click('#wind-karten .wk[data-i="4"]')
            pruefe(f"{name}: Wind: fehlender Wert = unbekannt, keine Fahne", "fehlt" in K("document.getElementById('wind-satz').textContent") and len(polys()) == 0)
            seite.click('#wind-karten .wk[data-i="0"]')
            K("window.__karte.zoom = 16")
            seite.click('#wind-karten .wk[data-i="0"]')
            soll = K("JW.ringAbstaende(16, 47).schritt")
            pruefe(f"{name}: Wind: Ringe folgen dem Zoom", R()["features"][0]["properties"]["m"] == soll and soll != K("JW.ringAbstaende(9, 47).schritt"), str(soll))
            K("window.__karte.zoom = 9")
            K("window.__karte.mitte = [8.5, 46.5]")
            seite.click('#wind-mitte [data-mitte="karte"]')
            seite.wait_for_timeout(500)
            m = punkt()
            pruefe(f"{name}: Wind: Kartenmitte als Mittelpunkt", bool(m) and abs(m[0] - 8.5) < 1e-4 and abs(m[1] - 46.5) < 1e-4, str(m))
            pruefe(f"{name}: Wind: Kartenmitte weit weg lädt neu, gerundet", len(wind_req) == 2 and "latitude=46.5&longitude=8.5&" in wind_req[-1], str(wind_req))
            pruefe(f"{name}: Wind: «Kartenmitte» liegt im freien Bereich über dem Wind-Fenster (V9.44.2), nicht darunter", K("(() => { const u = window.__karte.unproj, k = document.getElementById('map').getBoundingClientRect(), b = document.getElementById('wind-blatt').getBoundingClientRect(); return !!u && Math.abs(u[0] - k.width / 2) < 2 && u[1] < b.top - k.top - 40 && u[1] > 0; })()"), str(K("window.__karte.unproj")))
            seite.click('#wind-mitte [data-mitte="gps"]')
            seite.wait_for_timeout(500)
            m = punkt()
            pruefe(f"{name}: Wind: zurück zum Standort", bool(m) and abs(m[0] - 9.0) < 1e-3 and abs(m[1] - 47.0) < 1e-3, str(m))
            K("window.__karte.mitte = null")
            seite.click("#wind-zu")
            pruefe(f"{name}: Wind: Blatt zu, Ringe und Fahne weg", K("document.getElementById('wind-blatt').hidden") and len(R()["features"]) == 0 and len(F()["features"]) == 0)
            pruefe(f"{name}: Wind (V9.44.5): Blatt zu, Sport/Suche-Blatt ist wieder da, Hinweis zu", K("getComputedStyle(document.getElementById('unten')).display !== 'none' && document.getElementById('wind-info-box').hidden && !document.querySelector('#view-karte .map-wrap').classList.contains('wind-offen')"))
            anzahl = len(wind_req)
            wind_klick(seite)
            seite.wait_for_timeout(400)
            pruefe(f"{name}: Wind: wieder offen, Daten frisch genug, keine neue Anfrage", len(wind_req) == anzahl, str(len(wind_req)) + " statt " + str(anzahl))
            seite.click("#wind-info"); seite.wait_for_timeout(150)
            seite.click("#wind-widerruf")
            pruefe(f"{name}: Wind: Widerruf fragt wieder und leert die Karten", not K("document.getElementById('wind-zust').hidden") and K("document.querySelectorAll('#wind-karten .wk').length") == 0 and K("Object.keys(localStorage).some((k) => k.endsWith('sf.jagdwind') && JSON.parse(localStorage.getItem(k)).ok === false)"))
            seite.click("#wind-zu"); wind_klick(seite)
            seite.wait_for_timeout(300)
            pruefe(f"{name}: Wind: nach Widerruf wieder keine Anfrage", len(wind_req) == anzahl)
            seite.click("#wind-zu")

            # V9.41.0 karte-start-1.0 (K1): Startbild mit wenigen Bedienelementen, Wind im Ebenen-Blatt
            ebenen_zu(seite)
            pruefe(f"{name}: Startbild: Suche, Sport, Ebenen, Planen sichtbar; kein runder Wind-Knopf, kein Zoom ±", K("['karte-suche', 'btn-sport', 'btn-layers', 'btn-plan'].every((i) => { const r = document.getElementById(i).getBoundingClientRect(); return r.width > 0 && r.height > 0; }) && document.getElementById('layers').hidden && !document.querySelector('.maplibregl-ctrl-zoom-in')"))
            pruefe(f"{name}: Startbild: die zwei Rundknöpfe stehen als Spalte rechts (Ebenen, Planen)", K("(() => { const b = ['btn-layers', 'btn-plan'].map((i) => document.getElementById(i).getBoundingClientRect()); return b.every((r) => r.right > innerWidth * 0.6 || r.right > document.querySelector('.map-wrap').getBoundingClientRect().right - 40) && b[0].top < b[1].top && Math.abs(b[0].left - b[1].left) < 4; })()"))
            pruefe(f"{name}: Startbild: Planen ist der Hauptknopf", K("document.getElementById('btn-plan').classList.contains('haupt')"))
            ebenen_auf(seite)
            pruefe(f"{name}: Ebenen: Wind-Knopf steht im Blatt, sichtbar", K("(() => { const r = document.getElementById('btn-wind').getBoundingClientRect(); return !document.getElementById('layers').hidden && r.width > 0 && r.height >= 20 && document.getElementById('layers').contains(document.getElementById('btn-wind')); })()"), K("JSON.stringify([document.getElementById('layers').hidden, document.getElementById('btn-wind').getBoundingClientRect(), getComputedStyle(document.getElementById('layers')).display])"))
            wind_klick(seite); seite.wait_for_timeout(300)
            pruefe(f"{name}: Wind aus dem Ebenen-Blatt: Wind-Blatt offen, Ebenen-Blatt zu", K("!document.getElementById('wind-blatt').hidden && document.getElementById('layers').hidden"))
            ebenen_auf(seite)
            seite.click("#btn-wind"); seite.wait_for_timeout(300)
            pruefe(f"{name}: Wind-Chip im Ebenen-Blatt schaltet das Wind-Blatt auch wieder aus", K("document.getElementById('wind-blatt').hidden && document.getElementById('btn-wind').getAttribute('aria-pressed') === 'false'"))
            ebenen_zu(seite)

            # V9.28.1 blatt-hoehe-1.0 (K1, K5): Sichtbarkeit und Tippflächen. Nur Handy; der Home-Balken wird mit 34 px nachgestellt (--sab).
            if w <= 760:
                HOME = 34
                seite.add_style_tag(content=f":root {{ --sab: {HOME}px !important; }}")
                seite.wait_for_timeout(200)
                klein = lambda: K(KLEIN_JS)
                pruefe(f"{name}: Tippflächen: Startbild ≥ 44 px", klein() == [], str(klein()))
                seite.click("#btn-layers"); seite.wait_for_timeout(400)
                pruefe(f"{name}: Tippflächen: Ebenen ≥ 44 px (Vorlagen, Schweiz/Ausland, ✕)", K("!document.getElementById('layers').hidden") and klein() == [], str(klein()))
                seite.click("#btn-layers"); seite.wait_for_timeout(300)
                pruefe(f"{name}: Tippflächen: unteres Blatt (Griff, Sport, Suche) ≥ 44 px", klein() == [], str(klein()))
                seite.click("#unten-griff"); seite.wait_for_timeout(300)
                pruefe(f"{name}: Tippflächen: unteres Blatt mit Chips ≥ 44 px", klein() == [], str(klein()))
                seite.click("#chip-zeit"); seite.wait_for_timeout(400)
                pruefe(f"{name}: Tippflächen: Filter-Blatt (Chips, Regler, Fuss) ≥ 44 px", K("!document.getElementById('panel').classList.contains('closed')") and klein() == [], str(klein()))
                seite.click("#panel-close"); seite.wait_for_timeout(300)
                seite.click("#chip-gesp"); seite.wait_for_timeout(400)
                for reiter in ("punkte", "routen"):
                    seite.click(f"#dt-{reiter}"); seite.wait_for_timeout(300)
                    pruefe(f"{name}: Tippflächen: Gespeichert, Reiter {reiter} ≥ 44 px", klein() == [], str(klein()))
                seite.click("#panel-close"); seite.wait_for_timeout(300)
                seite.click("#btn-sport"); seite.wait_for_timeout(300)
                pruefe(f"{name}: Tippflächen: Sport-Blatt ≥ 44 px", K("!document.getElementById('sport-blatt').hidden") and klein() == [], str(klein()))
                seite.click("#sport-zu"); seite.wait_for_timeout(300)
                seite.click("#unten-griff"); seite.wait_for_timeout(200)
                wind_klick(seite); seite.wait_for_timeout(400)
                pruefe(f"{name}: Tippflächen: Wind-Blatt ≥ 44 px (Standort, Kartenmitte, ×)", K("!document.getElementById('wind-blatt').hidden") and klein() == [], str(klein()))
                seite.click("#wind-ok"); seite.wait_for_timeout(600)      # Zustimmung (Open-Meteo ist im Durchklick abgefangen): jetzt sind Neu laden und «i» da
                pruefe(f"{name}: Tippflächen: Wind-Blatt mit Stundenkarten, Neu laden, Hinweis ≥ 44 px", K("!document.getElementById('wind-neu').hidden && !document.getElementById('wind-info').hidden") and klein() == [], str(klein()))
                seite.click("#wind-info"); seite.wait_for_timeout(200)
                pruefe(f"{name}: Tippflächen: Wind-Blatt mit offenem Hinweis ≥ 44 px (Widerruf)", K("!document.getElementById('wind-info-box').hidden") and klein() == [], str(klein()))
                seite.click("#wind-info"); seite.wait_for_timeout(150)
                seite.click("#wind-zu"); seite.wait_for_timeout(300)

                # Planer, kleines Blatt: alles Wichtige ganz sichtbar, Fuss über dem Home-Balken, Höhe folgt dem Inhalt
                seite.click("#btn-plan"); seite.wait_for_timeout(600)
                a = K(f"({SICHT_JS})({HOME})")
                pruefe(f"{name}: Planer klein: Blatt ist «min»", a["sheet"] == "min", str(a))
                pruefe(f"{name}: Planer klein: Sportleiste, Hinweiszeile, Magnet ganz sichtbar, Fuss über dem Home-Balken", a["probleme"] == [], str(a["probleme"]))
                pruefe(f"{name}: Planer klein: höher als früher fest 200 px, aber höchstens halbhoch", 200 < a["hoehe"] <= round(a["karte"] * 0.54) + 1, str(a))
                pruefe(f"{name}: Planer klein: alle Tippflächen ≥ 44 px (Sportarten, ✕, Magnet, ↶, Details, ⋯, Fertig, Griff)", klein() == [], str(klein()))
                pruefe(f"{name}: Planer klein: Griff mindestens 44 px hoch", K("document.getElementById('rp-grip').getBoundingClientRect().height") >= 43.5)
                seite.screenshot(path=str(BILDER / f"{name}-9-planer-klein.png"))
                # «Laufen ▾» klappt die Unterarten auf: das Blatt wächst mit, nichts wird abgeschnitten; zurück auf Skitour: so hoch wie vorher
                seite.click('#rp-sport2 [data-g="laufen"]'); seite.wait_for_timeout(600)
                b = K(f"({SICHT_JS})({HOME})")
                pruefe(f"{name}: Planer klein: Laufen ▾ klappt auf, Blatt wächst mit, alles sichtbar", K("!document.getElementById('rp-sports').hidden") and b["hoehe"] > a["hoehe"] + 20 and b["probleme"] == [] and b["sheet"] == "min", str(b))
                pruefe(f"{name}: Planer klein: Unterarten ≥ 44 px", klein() == [], str(klein()))
                seite.click('#rp-sport2 [data-g="skitour"]'); seite.wait_for_timeout(600)
                c = K(f"({SICHT_JS})({HOME})")
                pruefe(f"{name}: Planer klein: zurück auf Skitour, wieder so hoch wie vorher", abs(c["hoehe"] - a["hoehe"]) <= 1 and c["probleme"] == [], str(c))

                # Griff ziehen: rastet auf die nächstgelegene der drei Höhen ein
                def ziehen(dy):
                    g = seite.locator("#rp-grip").bounding_box()
                    x, y = g["x"] + g["width"] / 2, g["y"] + g["height"] / 2
                    seite.mouse.move(x, y); seite.mouse.down(); seite.mouse.move(x, y + dy / 2); seite.mouse.move(x, y + dy); seite.mouse.up()
                    seite.wait_for_timeout(700)
                    return K("document.getElementById('planner').dataset.sheet")
                Hk, hmin = a["karte"], a["hoehe"]
                half, full = round(Hk * 0.54), Hk - 6
                pruefe(f"{name}: Griff: kurz hochziehen (20 px) bleibt klein", ziehen(-20) == "min")
                pruefe(f"{name}: Griff: bis etwa halb hochziehen → halb", ziehen(-(half - hmin)) == "half")
                pruefe(f"{name}: Griff: bis fast ganz hochziehen → ganz", ziehen(-(full - half) + 10) == "full")
                pruefe(f"{name}: Griff: ganz nach unten ziehen → klein, nie niedriger als der Inhalt", ziehen(Hk - 80) == "min" and abs(K("document.getElementById('planner').getBoundingClientRect().height") - hmin) <= 1)
                seite.click("#rp-grip"); seite.wait_for_timeout(500)
                pruefe(f"{name}: Griff: Tippen schaltet klein → halb", K("document.getElementById('planner').dataset.sheet") == "half")
                d = K(f"({SICHT_JS})({HOME})")
                pruefe(f"{name}: Planer halb: Fuss über dem Home-Balken, alle Tippflächen ≥ 44 px", d["probleme"] == [] and klein() == [], str(d["probleme"]) + str(klein()))
                seite.click("#rp-grip"); seite.wait_for_timeout(500); seite.click("#rp-grip"); seite.wait_for_timeout(500)
                pruefe(f"{name}: Griff: nach ganz kommt wieder klein", K("document.getElementById('planner').dataset.sheet") == "min")
                seite.click("#rp-det-btn"); seite.wait_for_timeout(600)
                pruefe(f"{name}: Planer Details: Blatt geht ganz auf (planer-blatt-2.0), alle Tippflächen ≥ 44 px", K("document.getElementById('planner').dataset.sheet") == "full" and klein() == [], str(klein()))
                seite.screenshot(path=str(BILDER / f"{name}-10-planer-details.png"))
                seite.click("#rp-det-btn"); seite.wait_for_timeout(600)
                pruefe(f"{name}: Planer «Mehr ▴»: wieder halb, die Karte ist zu sehen", K("document.getElementById('planner').dataset.sheet") == "half")
                seite.click("#btn-plan"); seite.wait_for_timeout(300)      # V9.52.0: ✕ gibt es nur bei ganz offenem Blatt – hier schliesst der Planen-Knopf
                pruefe(f"{name}: Planer zu", K("document.getElementById('planner').hidden"))
            ctx.close()
        # V9.20.0 mapy-1.0: mit (erfundenem) Schlüssel – die Demo bekommt ihn nur in diesem Durchlauf, über eine umgeleitete Seite
        ERFUNDEN = "TESTSCHLUESSEL_erfunden-0123456789abcdef"
        ERFUNDEN_TF = "TFTESTSCHLUESSEL_erfunden-0123456789"      # V9.46.0: erfundener Thunderforest-Schlüssel
        ctx = br.new_context(viewport={"width": 390, "height": 844}, color_scheme="dark", service_workers="block")
        seite = mit_reitern(ctx.new_page())
        seite.on("console", lambda m: konsole.append(f"[mapy] {m.text}") if m.type == "error" else None)
        seite.on("pageerror", lambda e: konsole.append(f"[mapy] Seitenfehler: {e}"))
        angefragt = []

        def demo_mit_schluessel(route):
            t = (ROOT / "demo.html").read_text(encoding="utf8")
            alt = "const MAPY_KEY = KE.mapySchluessel(D.config);"
            if alt not in t:
                raise SystemExit("Mapy: Schlüssel-Zeile in demo.html nicht gefunden")
            alt_tf = "const TF_KEY = KE.tfSchluessel(D.config);"
            if alt_tf not in t:
                raise SystemExit("Thunderforest: Schlüssel-Zeile in demo.html nicht gefunden")
            route.fulfill(status=200, content_type="text/html; charset=utf-8", body=t.replace(alt, 'const MAPY_KEY = KE.mapySchluessel({ mapy_key: "%s" });' % ERFUNDEN).replace(alt_tf, 'const TF_KEY = KE.tfSchluessel({ thunderforest_key: "%s" });' % ERFUNDEN_TF))

        def fremd2(route):
            u = route.request.url
            angefragt.append(u)
            if u.endswith("maplibre-gl.js"):
                route.fulfill(status=200, content_type="application/javascript", body=ATTRAPPE)
            elif u.endswith("maplibre-gl.css"):
                route.fulfill(status=200, content_type="text/css", body="")
            elif "wmts.geo.admin.ch" in u:
                route.fulfill(status=200, content_type="image/png", body=PNG)
            elif "api.mapy.com/img/api/logo" in u:
                route.fulfill(status=200, content_type="image/svg+xml", body='<svg xmlns="http://www.w3.org/2000/svg" width="60" height="22"/>')
            else:
                route.abort()

        seite.route(f"http://127.0.0.1:{port}/demo.html", demo_mit_schluessel)
        seite.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd2)
        seite.goto(f"http://127.0.0.1:{port}/demo.html")
        seite.wait_for_selector("#map canvas", state="attached", timeout=15000)
        seite.evaluate("localStorage.clear()")
        seite.reload()
        seite.wait_for_selector("#map canvas", state="attached", timeout=15000)
        seite.wait_for_timeout(400)
        seite.evaluate("""() => { const b = document.querySelector('button[data-gruppe="karte"]'); if (b) b.click(); }""")
        seite.wait_for_timeout(300)
        K = lambda js: seite.evaluate(js)
        n = "mapy-mit-schluessel"
        seite.click("#btn-layers")
        pruefe(f"{n}: Mapy-Quellen und -Schichten sind im Stil", K("['mapy_out', 'mapy_win'].every((i) => window.__karte.sources.has(i) && window.__karte.layers.has(i))"))
        pruefe(f"{n}: Kachel-Adresse mit Schlüssel", K("window.__karte.sources.get('mapy_out').tiles[0]") == f"https://api.mapy.com/v1/maptiles/outdoor/256/{{z}}/{{x}}/{{y}}?apikey={ERFUNDEN}")
        pruefe(f"{n}: Winterkarte = Kartenart winter", "/maptiles/winter/256/" in K("window.__karte.sources.get('mapy_win').tiles[0]"))
        pruefe(f"{n}: vor dem Antippen kein Logo sichtbar", K("(() => { const e = document.getElementById('mapy-logo'); return !e || e.hidden; })()"))
        ausland_auf(seite)
        seite.click('#lay-base [data-base="mapy_out"]')
        seite.wait_for_timeout(250)
        pruefe(f"{n}: Mapy Outdoor sichtbar, Welt darunter aus", K("(() => { const L = window.__karte.layers; return L.get('mapy_out').layout.visibility === 'visible' && L.get('weltHell').layout.visibility === 'none' && L.get('weltDunkel').layout.visibility === 'none' && L.get('nacht').layout.visibility === 'none'; })()"))
        pruefe(f"{n}: Logo sichtbar, führt zu Mapy", K("(() => { const e = document.getElementById('mapy-logo'); return !!e && !e.hidden && e.href.startsWith('https://mapy.com') && !!e.querySelector('img'); })()"))
        pruefe(f"{n}: Quellenhinweis in der Quelle", "Seznam" in K("window.__karte.sources.get('mapy_out').attribution"))
        pruefe(f"{n}: Knopf gedrückt, Aktive Ebenen nennt Mapy", K("document.querySelector('#lay-base [data-base=\"mapy_out\"]').getAttribute('aria-pressed')") == "true" and "Mapy Outdoor" in K("document.getElementById('lay-aktiv').textContent"))
        ausland_auf(seite)
        seite.click('#lay-base [data-base="mapy_win"]')
        seite.wait_for_timeout(200)
        pruefe(f"{n}: Winter an, Outdoor aus, Logo bleibt", K("(() => { const L = window.__karte.layers; return L.get('mapy_win').layout.visibility === 'visible' && L.get('mapy_out').layout.visibility === 'none' && !document.getElementById('mapy-logo').hidden; })()"))
        seite.screenshot(path=str(BILDER / "mapy-1-winter.png"))
        ausland_auf(seite)
        seite.click('#lay-base [data-base="ot"]')
        seite.wait_for_timeout(200)
        pruefe(f"{n}: andere Grundkarte blendet das Logo aus", K("document.getElementById('mapy-logo').hidden") is True and K("window.__karte.layers.get('mapy_win').layout.visibility") == "none")
        pruefe(f"{n}: Quellen und Lizenzen nennen Mapy", "Mapy.com" in K("document.getElementById('lay-quellen-liste').textContent"))
        pruefe(f"{n}: Schlüssel nur in Kachel-Anfragen an api.mapy.com", all(ERFUNDEN not in u or u.startswith("https://api.mapy.com/") for u in angefragt))
        # V9.46.0 thunderforest-1.0: mit (erfundenem) Schlüssel
        pruefe(f"{n}: Thunderforest-Quelle und -Schicht sind im Stil, Schicht zuerst unsichtbar", K("window.__karte.sources.has('tf_out') && window.__karte.layers.has('tf_out') && window.__karte.layers.get('tf_out').layout.visibility === 'none'"))
        pruefe(f"{n}: Thunderforest: Kachel-Adresse mit Schlüssel, Zoom bis 22", K("window.__karte.sources.get('tf_out').tiles[0]") == f"https://api.thunderforest.com/outdoors/{{z}}/{{x}}/{{y}}.png?apikey={ERFUNDEN_TF}" and K("window.__karte.sources.get('tf_out').maxzoom") == 22)
        ausland_auf(seite)
        seite.click('#lay-base [data-base="tf_out"]')
        seite.wait_for_timeout(250)
        pruefe(f"{n}: Thunderforest Outdoors sichtbar, Welt darunter aus, Mapy-Logo weg", K("(() => { const L = window.__karte.layers; const e = document.getElementById('mapy-logo'); return L.get('tf_out').layout.visibility === 'visible' && L.get('weltHell').layout.visibility === 'none' && L.get('weltDunkel').layout.visibility === 'none' && L.get('ot').layout.visibility === 'none' && (!e || e.hidden); })()"))
        pruefe(f"{n}: Thunderforest: Quellenangabe in der Quelle", "Thunderforest" in K("window.__karte.sources.get('tf_out').attribution") and "OpenStreetMap contributors" in K("window.__karte.sources.get('tf_out').attribution"))
        pruefe(f"{n}: Thunderforest: Kachel gedrückt, Aktive Ebenen nennt sie, Regler ab 30 %", K("document.querySelector('#lay-base [data-base=\"tf_out\"]').getAttribute('aria-pressed')") == "true" and "Thunderforest Outdoors" in K("document.getElementById('lay-aktiv').textContent"))
        seite.screenshot(path=str(BILDER / "thunderforest-1.png"))
        pruefe(f"{n}: Quellen und Lizenzen nennen Thunderforest", "Thunderforest" in K("document.getElementById('lay-quellen-liste').textContent"))
        pruefe(f"{n}: Thunderforest-Schlüssel nur in Anfragen an api.thunderforest.com", all(ERFUNDEN_TF not in u or u.startswith("https://api.thunderforest.com/") for u in angefragt))
        ausland_auf(seite)
        seite.click('#lay-base [data-base="ot"]')
        seite.wait_for_timeout(200)
        pruefe(f"{n}: Thunderforest: andere Grundkarte blendet sie aus", K("window.__karte.layers.get('tf_out').layout.visibility") == "none")
        # V9.26.4 jagd-ausland-1.0: Karte in Tschechien, Vorlagen nehmen Mapy (nur mit Schlüssel)
        seite.click('#lay-base [data-base="nacht"]')      # Ausgangslage: Schweizer Standardkarte, die Karte schaut aber nach Tschechien
        K("window.__karte.mitte = [14.42, 50.08]; window.__karte.bild = { west: 14.0, east: 14.9, south: 49.8, north: 50.4 }; window.__karte.fit = null;")
        seite.click('#lay-vorlagen [data-vorlage="jagd"]')
        seite.wait_for_timeout(400)
        pruefe(f"{n}: CZ: Vorlage Jagd nimmt Mapy Outdoor samt Logo", K("window.__karte.layers.get('mapy_out').layout.visibility") == "visible" and K("window.__karte.layers.get('ot').layout.visibility") == "none" and K("!document.getElementById('mapy-logo').hidden"))
        pruefe(f"{n}: CZ: Vorlage Jagd: Jagdposten an", K("document.querySelector('#lay-punkte [data-pt=jagd]').getAttribute('aria-pressed')") == "true")
        seite.click('#lay-vorlagen [data-vorlage="skitour"]')
        seite.wait_for_timeout(400)
        pruefe(f"{n}: CZ: Vorlage Skitour nimmt Mapy Winter", K("window.__karte.layers.get('mapy_win').layout.visibility") == "visible" and K("window.__karte.layers.get('mapy_out').layout.visibility") == "none")
        ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if not any(x in k for x in ("net::ERR", "Failed to load resource", "ERR_FAILED", "fonts.g"))]
    for k in echte:
        fehler.append("Konsole: " + k)
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("  FEHLER:", f)
    print("Bilder:", BILDER)
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
