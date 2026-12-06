"""Durchklick-Test «Wetter in der Planung» (V9.78.0, wetter-plan-1.0): Chrome headless gegen demo.html mit erfundener Open-Meteo-Antwort.

Aufruf im Repository: python3 -I tools/durchklick_wetter.py [Ordner für Bilder]
Gerüst (Server, Karten-Attrappe) wie tools/durchklick_heute.py. Die Demo kennt kein Wetter (WP.karte() ist dort immer leer); der Test schaltet für die Prüfung IS_DEMO aus und legt einen
erfundenen Startort an (Punkt in der Mitte der Schweiz, nichts Echtes). Geprüft wird: vor der Antwort keine Karte in der Demo; ohne Zustimmung keine Noten und keine Anfrage; die Karte
«Wetter in die Planung?» erscheint nur mit Startort und nach «Ja» gibt es genau eine Anfrage mit auf 1 km gerundetem Punkt; danach liefert WP.karte() Noten, ein zweiter Aufruf fragt nicht
noch einmal; «Nein» fragt nie an und die Karte kommt nicht zurück; die Planung der nächsten zwei Wochen läuft mit Noten ohne Konsolenfehler. Fehler: Exit-Code 1 und Liste der Schritte."""
import datetime as dt
import importlib.util
import json
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_wetter")
BILDER.mkdir(parents=True, exist_ok=True)

_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG


def antwort(heute):
    """Erfundene Vorhersage für 10 Tage: schlecht an allen Tagen ausser an zwei (damit der Planer etwas zu tun hat)."""
    tage = [(heute + dt.timedelta(days=i)).isoformat() for i in range(10)]
    gut = {3, 8}
    return {"daily": {
        "time": tage,
        "precipitation_sum": [0 if i in gut else 9 for i in range(10)],
        "precipitation_probability_max": [5 if i in gut else 90 for i in range(10)],
        "temperature_2m_max": [12] * 10, "temperature_2m_min": [3] * 10,
        "wind_speed_10m_max": [8 if i in gut else 35 for i in range(10)],
        "sunshine_duration": [30000 if i in gut else 2000 for i in range(10)]}}


def main():
    fehler, schritte, konsole, anfragen = [], [], [], []

    def pruefe(name, ok, info=""):
        schritte.append(name)
        if not ok:
            fehler.append(f"{name} {info}".strip())

    srv = socketserver.TCPServer(("127.0.0.1", 0), Still)
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    heute = dt.date.today()
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"], headless=True)

        def neue_seite():
            ctx = br.new_context(viewport={"width": 390, "height": 844}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH")
            seite = ctx.new_page()
            seite.on("console", lambda m: konsole.append(m.text) if m.type == "error" and "ERR_FAILED" not in m.text and "Failed to load resource" not in m.text else None)
            seite.on("pageerror", lambda e: konsole.append(f"Seitenfehler: {e}"))

            def fremd(route):
                u = route.request.url
                if u.endswith("maplibre-gl.js"):
                    route.fulfill(status=200, content_type="application/javascript", body=ATTRAPPE)
                elif u.endswith("maplibre-gl.css"):
                    route.fulfill(status=200, content_type="text/css", body="")
                elif "wmts.geo.admin.ch" in u:
                    route.fulfill(status=200, content_type="image/png", body=PNG)
                elif "api.open-meteo.com" in u:
                    anfragen.append(u)
                    route.fulfill(status=200, content_type="application/json", body=json.dumps(antwort(heute)))
                else:
                    route.abort()

            seite.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
            seite.goto(f"http://127.0.0.1:{port}/demo.html")
            seite.wait_for_selector("#map canvas", state="attached", timeout=15000)
            seite.wait_for_timeout(600)
            return ctx, seite

        # 1. Die Demo selbst: nie Wetter, keine Karte, keine Anfrage
        ctx, s = neue_seite()
        pruefe("Demo: WP.karte() leer und keine Karte, keine Anfrage", s.evaluate("() => window.WP.karte() === null && window.WP.karteHTML() === ''") and not anfragen)

        # 2. Für die Prüfung: Demo-Schalter aus, erfundener Startort
        s.evaluate("() => { window.V5UI.C.IS_DEMO = false; window.V5UI.Inbox.data.startorte = [{ id: 'wp-test', name: 'Teststart', lat: 46.9812, lon: 8.1234 }]; }")
        pruefe("Ohne Zustimmung: keine Noten, keine Anfrage", s.evaluate("() => window.WP.zustimmung() === null && window.WP.karte() === null") and not anfragen)
        html = s.evaluate("() => window.WP.karteHTML()")
        pruefe("Karte «Wetter in die Planung?» mit Startort und Satz zum Datenschutz", "Wetter in die Planung?" in html and "Teststart" in html and "open-meteo.com" in html and "1 km" in html, html[:200])
        s.evaluate("() => { const d = document.createElement('div'); d.id = 'wp-box'; d.innerHTML = window.WP.karteHTML(); document.body.appendChild(d); window.WP.binden(d); }")
        s.screenshot(path=str(BILDER / "1-karte.png"))
        s.locator("#wp-box [data-wp='ja']").click()
        pruefe("«Ja» merkt die Zustimmung", s.evaluate("() => window.WP.zustimmung() === true"))
        pruefe("Nach der Antwort ist die Karte weg", s.evaluate("() => window.WP.karteHTML() === ''"))
        s.evaluate("() => window.WP.karte()")
        s.wait_for_function("() => window.WP.karte() !== null", timeout=8000)
        pruefe("Genau eine Anfrage, Punkt auf 2 Dezimalstellen gerundet, 10 Tage", len(anfragen) == 1 and "latitude=46.98&longitude=8.12" in anfragen[0] and "forecast_days=10" in anfragen[0], str(anfragen))
        noten = s.evaluate("() => window.WP.karte()")
        pruefe("Noten für 10 Tage, gute Tage schön, schlechte schlecht", len(noten) == 10 and noten[(heute + dt.timedelta(days=3)).isoformat()]["n"] >= 85 and noten[heute.isoformat()]["n"] < 40, str(noten))
        s.evaluate("() => { window.WP.karte(); window.WP.karte(); }")
        s.wait_for_timeout(300)
        pruefe("Weitere Aufrufe fragen nicht noch einmal an", len(anfragen) == 1, str(len(anfragen)))

        # 3. Die Planung der nächsten zwei Wochen läuft mit Noten
        res = s.evaluate("""() => {
          const P = window.V64UI, V64 = window.V64, h = window.V5UI.C.iso(window.V5UI.C.today), out = [];
          for (const off of [0, 1]) { const K = P.kontextFuer(V64.addDays(V64.montag(h), 7 * off)); out.push({ ok: !!(K && K.w), wetter: K && K.w && K.w.verteilung && K.w.verteilung.wetter ? K.w.verteilung.wetter.length : 0 }); }
          return out; }""")
        pruefe("Beide Wochen werden geplant", all(r["ok"] for r in res), str(res))
        print("Wetter-Änderungen in der Demo-Planung (Woche 0, 1):", [r["wetter"] for r in res])
        s.screenshot(path=str(BILDER / "2-geplant.png"))
        ctx.close()

        # 4. «Nein»: nie eine Anfrage, die Karte kommt nicht zurück
        anfragen.clear()
        ctx, s = neue_seite()
        s.evaluate("() => { window.V5UI.C.IS_DEMO = false; window.V5UI.Inbox.data.startorte = [{ id: 'wp-test', name: 'Teststart', lat: 46.9812, lon: 8.1234 }]; }")
        s.evaluate("() => { const d = document.createElement('div'); d.id = 'wp-box'; d.innerHTML = window.WP.karteHTML(); document.body.appendChild(d); window.WP.binden(d); }")
        s.locator("#wp-box [data-wp='nein']").click()
        pruefe("«Nein»: gemerkt, keine Karte mehr, keine Noten, keine Anfrage", s.evaluate("() => window.WP.zustimmung() === false && window.WP.karteHTML() === '' && window.WP.karte() === null") and not anfragen)
        ctx.close()

        # 5. Ohne Startort keine Karte
        ctx, s = neue_seite()
        s.evaluate("() => { window.V5UI.C.IS_DEMO = false; window.V5UI.Inbox.data.startorte = []; window.V5UI.C.D.startorte = []; }")
        pruefe("Ohne Startort: keine Karte", s.evaluate("() => window.WP.karteHTML() === ''"))
        ctx.close()
        br.close()
    pruefe("Keine Konsolenfehler", not konsole, "; ".join(konsole[:5]))
    srv.shutdown()
    if fehler:
        print("DURCHKLICK WETTER: FEHLER\n  " + "\n  ".join(fehler))
        print(f"{len(schritte)} Schritte")
        sys.exit(1)
    print(f"DURCHKLICK WETTER: {len(schritte)} Schritte, 0 Fehler. Bilder: {BILDER}")


if __name__ == "__main__":
    main()
