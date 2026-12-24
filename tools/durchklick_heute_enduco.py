"""Durchklick-Test «Home wie bei enduco» (V9.99.41, heute-enduco-1.0): Chrome headless gegen demo.html, iPhone-Format, dunkel und hell.

Aufruf im Repository: python3 -I tools/durchklick_heute_enduco.py [Ordner für Bilder]
Gerüst (Server, Karten-Attrappe) wie tools/durchklick_heute.py. Geprüft wird (erfundene Daten der Demo, nichts Echtes): Karte einer geplanten Einheit mit leiser Zahlenzeile statt grosser
Zahlen; Karte einer erledigten Aktivität mit Spur (erfundene Linie, in die Demo-Aktivität gesetzt), Chip «60 % ✓» nur mit Workout-Auswertung, sonst «erledigt ✓»; Zeile «Passt zu deinem
Plan», wo eine Einheit passt; Wochenleiste mit sieben Buchstaben, genau einem heutigen im orangen Kreis, sieben Pillen, drei Ringen (seit V9.99.145 auch die Trainingslast); nichts läuft seitlich über; Tippen auf die Karte öffnet die
Aktivität, Tippen auf einen Tag das Tagesblatt; keine Konsolenfehler. Bilder in den Ordner (nur ansehen, nie ins Repository). Fehler: Exit-Code 1 und Liste der Schritte."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_heute_enduco")
BILDER.mkdir(parents=True, exist_ok=True)

_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

# erfundene Schleife als Spur in die erste Aktivität von heute; mit oder ohne Workout-Auswertung; danach Home neu zeichnen
SPUR = """([mitZiel]) => {
  const C = window.V5UI.C, heute = C.iso(C.today), a = C.D.activities.find((x) => x.date === heute);
  if (!a) return false;
  const pts = []; for (let i = 0; i <= 60; i++) { const t = (i / 60) * 2 * Math.PI; pts.push([8.0 + 0.012 * Math.cos(t), 47.0 + 0.007 * Math.sin(t)]); }
  a.poly = window.TR.polyEncode(pts, 5);
  if (!window.__wk0) window.__wk0 = { hatte: Object.prototype.hasOwnProperty.call(a, 'wk'), wk: a.wk };
  if (mitZiel) { a.wk = Object.assign({}, a.wk || {}, { im_ziel: 60, plan_s: 1000, schritte: [{ typ: 'intervall', plan_s: 1000, ist_s: 1000, im_ziel: 60 }] }); }
  else if (window.__wk0.hatte) { a.wk = window.__wk0.wk; } else { delete a.wk; }
  window.V6H.zeichnen();
  return true;
}"""


def main():
    fehler, schritte, konsole = [], [], []

    def pruefe(name, ok, info=""):
        schritte.append(name)
        if not ok:
            fehler.append(f"{name} {info}".strip())

    srv = socketserver.TCPServer(("127.0.0.1", 0), Still)
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"], headless=True)
        for schema in ("dunkel", "hell"):
            ctx = br.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, color_scheme="dark" if schema == "dunkel" else "light",
                                 service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", has_touch=True)
            s = ctx.new_page()
            s.on("console", lambda m: konsole.append(m.text) if m.type == "error" and "ERR_FAILED" not in m.text and "Failed to load resource" not in m.text else None)
            s.on("pageerror", lambda e: konsole.append(f"Seitenfehler: {e} | {(e.stack or '')[:400]}"))

            def fremd(route):
                u = route.request.url
                if u.endswith("maplibre-gl.js"):
                    route.fulfill(status=200, content_type="application/javascript", body=ATTRAPPE)
                elif u.endswith("maplibre-gl.css"):
                    route.fulfill(status=200, content_type="text/css", body="")
                elif "wmts.geo.admin.ch" in u:
                    route.fulfill(status=200, content_type="image/png", body=PNG)
                else:
                    route.abort()

            s.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
            s.goto(f"http://127.0.0.1:{port}/demo.html")
            s.wait_for_selector("#map canvas", state="attached", timeout=15000)
            s.wait_for_timeout(800)
            if schema == "hell":
                s.evaluate("() => document.documentElement.setAttribute('data-theme', 'light')")
                s.wait_for_timeout(300)
            tag = f"iphone {schema}"

            # 1. Karten – die geplante Einheit steht nur, solange heute keine Aktivität zu ihr passt (V9.1 zusammen-1.0); darum zusätzlich die Karte einer Einheit der Woche als Text
            html = s.evaluate("""() => { const V = window.V7UI, C = window.V5UI.C, mo = window.V64.montag(C.iso(C.today)), L = V.meinPlanWoche(mo).filter((x) => x.sport !== 'kraft');
              return L.length ? V.einheitKarte(L[0].e, L[0].date) : ''; }""")
            pruefe(f"{tag}: die Demo-Woche hat eine Einheit aus Mein Plan", bool(html), "")
            pruefe(f"{tag}: Karte einer geplanten Einheit hat die leise Zahlenzeile, keine grossen Zahlen und die kleine Quelle «Mein Plan»",
                   'class="card ek-karte v7-ek ek-e ek-ruhig"' in html and 'class="ek-ik"' in html and 'class="ek-met"' in html and "ek-zahlen" not in html and 'class="ek-quelle"' in html and "Mein Plan" in html, html[:120])
            geplant = s.locator("#heute-plan .v7-ek.ek-e")
            if geplant.count():
                k = geplant.first
                pruefe(f"{tag}: geplante Einheit auf Home zeigt die leise Zahlenzeile und keine grossen Zahlen", k.locator(".ek-met span").count() >= 1 and k.locator(".ek-zahlen").count() == 0, "")
            gemacht = s.evaluate(SPUR, [True])
            pruefe(f"{tag}: Demo hat heute eine erledigte Aktivität (Spur eingesetzt)", gemacht, "")
            if gemacht:
                s.wait_for_timeout(300)
                a = s.locator("#heute-plan .v7-akt.ek-e").first
                pruefe(f"{tag}: erledigte Aktivität zeigt ein kleines Zeichen vor dem Titel (keine Kachel, keine Spur)", a.locator(".ek-titel b .ek-ik svg").count() == 1 and a.locator(".ek-spur").count() == 0, "")
                pruefe(f"{tag}: Chip «60 % ✓» mit Workout-Auswertung", a.locator(".v7-erledigt.ek-ziel").inner_text().strip().startswith("60 %"), a.locator(".v7-erledigt").inner_text())
                via = a.locator(".ek-via").evaluate("(e) => getComputedStyle(e, '::before').content")
                pruefe(f"{tag}: Name, Datum mit Uhrzeit und «via Garmin» stehen da", a.locator(".ek-titel b").inner_text().strip() != "" and a.locator(".ek-wann").count() == 1 and "via" in via, via)
                el = s.locator("#heute-plan")
                el.scroll_into_view_if_needed()
                s.wait_for_timeout(200)
                el.screenshot(path=str(BILDER / f"heute-{schema}.png"))
                s.evaluate(SPUR, [False])
                s.wait_for_timeout(200)
                a = s.locator("#heute-plan .v7-akt.ek-e").first
                pruefe(f"{tag}: ohne Workout-Auswertung steht «erledigt», keine Prozentzahl", a.locator(".ek-ziel").count() == 0 and "erledigt" in a.locator(".v7-erledigt").inner_text(), a.locator(".v7-erledigt").inner_text())
            ueber = s.evaluate("() => ['heute-plan', 'woche-card'].map((id) => { const e = document.getElementById(id); return e ? e.scrollWidth - e.clientWidth : 0; })")
            pruefe(f"{tag}: Karten und Wochenkarte laufen nicht seitlich über", all(x <= 1 for x in ueber), str(ueber))

            # 2. Woche
            w = s.locator("#woche-card")
            w.scroll_into_view_if_needed()
            s.wait_for_timeout(200)
            buchst = s.evaluate("() => [...document.querySelectorAll('#wochen-leiste .wl-wt')].map((e) => e.textContent)")
            pruefe(f"{tag}: sieben Buchstaben als Wochentage", len(buchst) == 7 and all(len(x) == 1 for x in buchst), str(buchst))
            pruefe(f"{tag}: sieben Pillen und drei Ringe", s.locator("#wochen-leiste .wl-p > span").count() == 7 and s.locator("#wochen-leiste .wl-ring").count() == 3, "")
            heute = s.evaluate("() => { const t = [...document.querySelectorAll('#wochen-leiste .wl-tag.heute .wl-wt')]; return t.length === 1 ? getComputedStyle(t[0]).backgroundColor : String(t.length); }")
            pruefe(f"{tag}: genau ein heutiger Tag im orangen Kreis", heute == "rgb(201, 67, 10)", str(heute))
            hoehe = s.evaluate("() => Math.min(...[...document.querySelectorAll('#wochen-leiste .wl-tag')].map((e) => e.getBoundingClientRect().height))")
            pruefe(f"{tag}: jeder Tag ist mindestens 44 px hoch (antippbar)", hoehe >= 44, str(hoehe))
            punkte = s.evaluate("() => [...document.querySelectorAll('#wochen-leiste .k4-kugel')].every((b) => { const c = getComputedStyle(b); return c.backgroundColor !== 'rgba(0, 0, 0, 0)' || c.backgroundImage !== 'none'; })")
            pruefe(f"{tag}: Zonenkugeln haben eine Farbe", punkte, "")
            P = s.evaluate("""() => { const R = (e) => e.getBoundingClientRect(); return [...document.querySelectorAll('#wochen-leiste .k4-r-p')].map((p) => { const r = R(p), K = [...p.querySelectorAll('.k4-r-ic, .k4-kugel')].filter((x) => getComputedStyle(x).display !== 'none' && R(x).width > 0).map(R);
              return { h: Math.round(r.height), drin: K.every((k) => k.left >= r.left - 0.6 && k.right <= r.right + 0.6), zeile: K.every((k) => Math.abs((k.top + k.bottom) / 2 - (r.top + r.bottom) / 2) < 2) }; }); }""")
            pruefe(f"{tag}: Symbole und Kugeln stehen nebeneinander in einer flachen Pille", len(P) > 0 and all(x["h"] <= 30 and x["drin"] and x["zeile"] for x in P), str(P))
            gleich = s.evaluate("""() => { const C = window.V5UI.C, mo = window.V64.montag(C.iso(C.today)), A = [...window.V78UI.pillen(mo).values()], B = [...document.querySelectorAll('#wochen-leiste .wl-p')].map((e) => e.innerHTML), n = (h) => { const d = document.createElement('div'); d.innerHTML = h; return d.innerHTML; }; return A.length === 7 && A.every((h, i) => n(h) === B[i]); }""")
            pruefe(f"{tag}: Startseite zeigt genau die Pillen der Kalender-Funktion", gleich, "")
            w.screenshot(path=str(BILDER / f"woche-{schema}.png"))

            # 3. Antippen
            s.locator("#wochen-leiste .wl-tag.heute").click()
            s.wait_for_timeout(500)
            # das Element #v59-ov steht immer im Dokument (hidden): geprüft wird, dass es sichtbar ist und Inhalt hat (Befund F11 des Abschlusstests)
            offen = s.evaluate("() => { const o = document.getElementById('v59-ov'); if (!o || o.hidden) return false; const r = o.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (o.innerText || '').trim().length > 20; }")
            pruefe(f"{tag}: Tag antippen öffnet das Tagesblatt (sichtbar, mit Inhalt)", offen, "")
            s.evaluate("() => { const c = document.querySelector('[data-v59-close], .v59-zu, #v59-ov .zu'); if (c) c.click(); else if (window.V59 && window.V59.schliessen) window.V59.schliessen(); }")
            s.wait_for_timeout(300)
            pruefe(f"{tag}: das Tagesblatt schliesst wieder", s.evaluate("() => { const o = document.getElementById('v59-ov'); return !o || o.hidden || o.getBoundingClientRect().height === 0; }"), "")
            if schema == "dunkel" and gemacht:
                s.evaluate(SPUR, [False])
                s.wait_for_timeout(200)
                s.locator("#heute-plan .v7-akt .ek-auf").first.click()
                try:
                    s.wait_for_selector("#ex-h", timeout=10000)
                    pruefe(f"{tag}: Tippen auf die Aktivität öffnet die Analyse wie bisher", True)
                except Exception:
                    pruefe(f"{tag}: Tippen auf die Aktivität öffnet die Analyse wie bisher", False, "kein #ex-h")
            ctx.close()
        br.close()
    pruefe("keine Konsolenfehler", not konsole, "; ".join(konsole[:5]))
    for x in schritte:
        print(("FEHLER " if any(x in e for e in fehler) else "ok     ") + x)
    print("; ".join(fehler)); print(f"\n{len(schritte)} Schritte, {len(fehler)} Fehler. Bilder: {BILDER}")
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
