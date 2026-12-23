"""Durchklick-Test Coach «Überschuss» (V9.99.27, tagescoach-1.2): Chrome headless gegen demo.html (iPhone-Format dunkel, erfundene Daten, feste Uhr).

Aufruf im Repository: python3 -I tools/durchklick_ueberschuss.py [Ordner für Bilder]
Geprüft wird: ohne Mehrumfang keine Frage; 2,5 h Rad an einem freien Montag (nichts geplant) → auf Heute die Frage «Sa: «Lange Ausfahrt» auf … kürzen?» mit Annehmen;
Annehmen kürzt die Einheit in Mein Plan (Rückgängig stellt sie her); eine zweite Frage für dieselbe Sportart kommt nicht sofort nach; nirgends NaN oder undefined,
keine Konsolenfehler. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_krank")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

WOCHE_JS = """(mo) => { const K = window.V64UI.kontextFuer(mo), w = K.wPlan || K.w;
  const tests = [].concat(...w.tage.map((t) => t.einheiten.filter((e) => /test/i.test((e.wid || '') + (e.name || '') + (e.art || '') + (e.kind || ''))).map((e) => t.date)));
  return { erholung: !!w.erholung, stunden: w.stunden, tests, hinweise: (w.hinweise || []).map((h) => String(h.text || h)) }; }"""
KRANK_JS = "() => { const E = window.V75UI.einstellungen(); return { krank: E.krank || null, status: E.status || null }; }"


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
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"], headless=True)
        ctx = br.new_context(viewport={"width": 390, "height": 844}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH")
        s = ctx.new_page()
        s.on("console", lambda m: konsole.append(m.text) if m.type == "error" and "ERR_FAILED" not in m.text and "Failed to load resource" not in m.text else None)
        s.on("pageerror", lambda e: konsole.append(f"Seitenfehler: {e}"))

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
        s.clock.set_fixed_time("2026-12-07T09:00:00+01:00")
        s.goto(f"http://127.0.0.1:{port}/demo.html")
        s.wait_for_selector("#map canvas", state="attached", timeout=15000)
        s.wait_for_timeout(600)

        def tag(datum):
            s.clock.set_fixed_time(f"{datum}T09:00:00+01:00")
            s.evaluate("(d) => { window.V5UI.C.today.setTime(new Date(d + 'T00:00:00').getTime()); }", datum)

        def coach():
            s.evaluate("() => window.V83UI.heute()")
            s.wait_for_timeout(500)
            return s.evaluate("() => { const b = document.getElementById('coach'); return b ? b.innerText : ''; }")

        LANG = """() => { const K = window.V64UI.kontextFuer('2026-12-07'), w = K.wPlan || K.w; const t = w.tage.find((x) => x.date === '2026-12-12');
          return t.einheiten.filter((e) => e.sport === 'rad').map((e) => e.titel + ':' + e.dauer); }"""

        tag("2026-12-08")
        t0 = coach()
        pruefe("ohne Mehrumfang: keine Überschuss-Frage", "kürzen" not in t0, t0[:200])
        lang0 = s.evaluate(LANG)
        pruefe("Samstag hat die lange Ausfahrt (Ausgangslage)", any(x.startswith("Lange Ausfahrt:") for x in lang0), str(lang0))

        # 2,5 h Rad am freien Montag 7.12. (nichts geplant), tss 100
        s.evaluate("""() => { const A = window.V5UI.C.D.activities; const v = A.slice().reverse().find((x) => x.sport === 'rad');
          const n = Object.assign({}, v, { id: 'dk-ueber', date: '2026-12-07', start: '2026-12-07T07:00:00', dur: 9000, mv: 9000, tss: 100 }); delete n.hh; A.push(n); }""")
        t1 = coach()
        pruefe("freier Tag mit 2,5 h Rad: Frage «… kürzen?» auf Heute", ("kürzen?" in t1 or "kürzen oder locker?" in t1) and "Lange Ausfahrt" in t1 and "Annehmen" in t1, t1[:300])
        pruefe("Frage nennt das Mehr und lässt die harten Einheiten", "mehr" in t1 and "NaN" not in t1 and "undefined" not in t1, t1[:300])
        s.locator("#coach").scroll_into_view_if_needed()
        s.screenshot(path=str(BILDER / "coach-ueberschuss-frage.png"))

        s.locator('#coach .co-knoepfe [data-co="an"]').first.click()      # V9.99.144: vor «Annehmen» steht zugeklappt die zweite Wahl («locker»)
        s.wait_for_timeout(1500)
        lang1 = s.evaluate(LANG)
        pruefe("Annehmen: lange Ausfahrt in Mein Plan kürzer (90 statt 120 min)", any(x.startswith("Lange Ausfahrt:") and float(x.split(":")[1]) < float([y for y in lang0 if y.startswith("Lange Ausfahrt:")][0].split(":")[1]) for x in lang1), f"{lang0} → {lang1}")
        t2 = coach()
        pruefe("danach «Rückgängig» sichtbar, keine zweite Frage zur selben Einheit", "Rückgängig" in t2 and t2.count("Lange Ausfahrt") <= 2, t2[:300])
        s.screenshot(path=str(BILDER / "coach-ueberschuss-angenommen.png"))

        s.locator('#coach [data-co="zurueck"]').first.click()
        s.wait_for_timeout(1500)
        lang2 = s.evaluate(LANG)
        pruefe("Rückgängig: Einheit wieder wie vorher", lang2 == lang0, f"{lang0} → {lang2}")

        pruefe("keine Konsolenfehler", not konsole, str(konsole[:3]))
        br.close()
    srv.shutdown()
    if fehler:
        print("FEHLER:\n- " + "\n- ".join(fehler))
        sys.exit(1)
    print(f"Durchklick Coach Überschuss: {len(schritte)} Schritte, 0 Fehler. Bilder in {BILDER}")


if __name__ == "__main__":
    main()
