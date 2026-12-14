"""Durchklick-Test «Zahlen-Audit» (V9.99.67, zahlen-zeit-1.0, zahlen-vorzeichen-1.0): Chrome headless gegen demo.html (iPhone-Format 393, dunkel und hell, Zeitzone Europe/Zurich, feste Uhr, erfundene Demo-Daten).

Aufruf im Repository: python3 -I tools/durchklick_zahlen.py [Ordner für Bilder]
Geprüft wird: Tagebuch – jede Wochenzeile beginnt mit dem Montag, hat sieben aufeinanderfolgende Tage ab Montag, die laufende Woche enthält heute (am Sonntagabend, am Montag nach der Umstellung auf
Sommerzeit 28.3.2027, am Montag nach der Umstellung auf Winterzeit 25.10.2026); die Stunden der laufenden Woche stehen auf «Heute» und im Tagebuch gleich da (Bewegungszeit);
auf Heute, Kalender, Analyse, Plan, Trainingsumfang, Tagebuch und den Blättern der Analyse kein «−0», «−0,0», NaN, undefined, Infinity; das Vorzeichen eines Prozentunterschieds passt zur gerundeten Zahl
(Trainingsumfang: «Vorjahr bis heute … (±0 %)» statt «−0 %»); Konsole ohne Fehler. Fehler: Exit-Code 1."""
import datetime as dt
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_zahlen")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG
CHART = eval(re.search(r"^CHART = (.*)$", (ROOT / "tools" / "durchklick_erholung.py").read_text(), re.M).group(1))   # Attrappe für Chart.js (Netz gesperrt)
KEIN_MUELL = re.compile(r"NaN|undefined|Infinity|\[object")
MINUS_NULL = re.compile(r"(?<![\d\w.,])[−-]0(?:[,.]0+)?(?![\d]|[,.]\d)")        # «−0», «−0 %», «−0,0 km» (nicht «−0,5», nicht «2026-12-01»)
UHREN = [("2026-12-13T21:30:00+01:00", "Sonntagabend"), ("2027-03-29T10:00:00+02:00", "Montag nach der Sommerzeit-Umstellung"), ("2026-10-26T10:00:00+01:00", "Montag nach der Winterzeit-Umstellung")]
ANSICHTEN = ["heute", "kalender", "analyse", "plan", "umfang", "tagebuch"]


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

        def seite_oeffnen(ctx, ansicht, uhr):
            s = ctx.new_page()
            s.on("console", lambda m: konsole.append(m.text) if m.type == "error" and "ERR_FAILED" not in m.text and "Failed to load resource" not in m.text else None)
            s.on("pageerror", lambda e: konsole.append(f"Seitenfehler: {e}"))

            def fremd(route):
                u = route.request.url
                if u.endswith("maplibre-gl.js"):
                    route.fulfill(status=200, content_type="application/javascript", body=ATTRAPPE)
                elif u.endswith("maplibre-gl.css"):
                    route.fulfill(status=200, content_type="text/css", body="")
                elif u.endswith("chart.umd.min.js"):
                    route.fulfill(status=200, content_type="application/javascript", body=CHART)
                elif "wmts.geo.admin.ch" in u:
                    route.fulfill(status=200, content_type="image/png", body=PNG)
                else:
                    route.abort()

            s.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
            s.clock.install(time=uhr)
            s.goto(f"http://127.0.0.1:{port}/demo.html#{ansicht}")
            s.wait_for_timeout(1800)
            return s

        # ---- Tagebuch: Wochen beginnen am Montag (Zürich, auch über die Umstellungen)
        ctx = br.new_context(viewport={"width": 393, "height": 852}, device_scale_factor=2, is_mobile=True, has_touch=True, color_scheme="dark", timezone_id="Europe/Zurich", locale="de-CH", service_workers="block")
        stunden_tagebuch = None
        for uhr, was in UHREN:
            s = seite_oeffnen(ctx, "tagebuch", uhr)
            zeilen = s.evaluate("""() => [...document.querySelectorAll('#view-tagebuch .v53-wk:not(.head)')].map(r => ({label: r.querySelector('span')?.textContent, stunden: r.querySelector('b')?.textContent, tage: [...r.querySelectorAll('[data-tbtag]')].map(b => b.dataset.tbtag)}))""")
            heute = uhr[:10]
            montag = dt.date.fromisoformat(heute) - dt.timedelta(days=dt.date.fromisoformat(heute).weekday())
            pruefe(f"Tagebuch ({was}): Wochenzeilen vorhanden", len(zeilen) >= 8, f"{len(zeilen)}")
            for i, z in enumerate(zeilen):
                m = montag - dt.timedelta(days=7 * i)
                pruefe(f"Tagebuch ({was}): Zeile {i + 1} beginnt am Montag {m.day}.{m.month}.", z["label"] == f"{m.day}.{m.month}.", f"{z['label']}")
                erwartet = [(m + dt.timedelta(days=k)).isoformat() for k in range(7) if (m + dt.timedelta(days=k)).isoformat() <= heute]
                pruefe(f"Tagebuch ({was}): Zeile {i + 1} zeigt die Tage ab Montag, lückenlos", z["tage"] == erwartet or (not z["tage"] and not erwartet), f"{z['tage'][:2]}… statt {erwartet[:2]}…")
            pruefe(f"Tagebuch ({was}): die laufende Woche enthält heute", heute in zeilen[0]["tage"], f"{zeilen[0]['tage']}")
            if was == "Sonntagabend":
                stunden_tagebuch = zeilen[0]["stunden"]
                s.screenshot(path=str(BILDER / "tagebuch-sonntag.png"))
            s.close()
        ctx.close()

        # ---- Wochenstunden auf «Heute» und im Tagebuch (am Sonntagabend: die ganze Woche, Montag bis heute)
        ctx = br.new_context(viewport={"width": 393, "height": 852}, device_scale_factor=2, is_mobile=True, has_touch=True, color_scheme="dark", timezone_id="Europe/Zurich", locale="de-CH", service_workers="block")
        s = seite_oeffnen(ctx, "heute", UHREN[0][0])
        t = s.evaluate("() => document.querySelector('#view-heute').innerText")
        m = re.search(r"DAUER\s*\n\s*(\d+) h(?: (\d+) min)?|DAUER\s*\n\s*(\d+) min", t)       # Kachel «Diese Woche»: TRAININGS 8/13, DAUER 8 h 25 min / Ziel
        std = None
        if m:
            std = (int(m.group(1)) * 60 + int(m.group(2) or 0)) if m.group(1) else int(m.group(3))
        tb = re.match(r"(\d+):(\d\d)", stunden_tagebuch or "")
        std_tb = int(tb.group(1)) * 60 + int(tb.group(2)) if tb else None
        pruefe("Wochenstunden: «Heute» und Tagebuch zeigen dieselbe Zeit der laufenden Woche", std is not None and std == std_tb, f"Heute {std} min, Tagebuch {std_tb} min")
        s.close()
        ctx.close()

        # ---- Kein «−0», NaN, undefined; dunkel und hell
        for schema in ("dark", "light"):
            ctx = br.new_context(viewport={"width": 393, "height": 852}, device_scale_factor=2, is_mobile=True, has_touch=True, color_scheme=schema, timezone_id="Europe/Zurich", locale="de-CH", service_workers="block")
            for a in ANSICHTEN:
                s = seite_oeffnen(ctx, a, UHREN[0][0])
                t = s.evaluate("() => document.body.innerText")
                pruefe(f"{a} ({schema}): kein NaN, undefined, Infinity", not KEIN_MUELL.search(t), (KEIN_MUELL.search(t) or [""])[0])
                mm = [t[max(0, x.start() - 40):x.end() + 8].replace("\n", " | ") for x in MINUS_NULL.finditer(t)]
                pruefe(f"{a} ({schema}): kein «−0»", not mm, "; ".join(mm[:3]))
                if a == "umfang":
                    vgl = re.findall(r"Vorjahr bis heute [^\n]*\((.{1,3}\d+(?:,\d+)?) %\)", t)
                    pruefe(f"Trainingsumfang ({schema}): Prozentunterschiede zum Vorjahr gefunden", len(vgl) >= 2, str(vgl))
                    pruefe(f"Trainingsumfang ({schema}): Vorzeichen passt zur gerundeten Zahl (kein «−0», «+0»)", all(v not in ("−0", "+0", "-0") for v in vgl), str(vgl))
                if schema == "dark":
                    s.screenshot(path=str(BILDER / f"{a}-{schema}.png"))
                s.close()
            ctx.close()

        # ---- Blätter der Analyse: jede Karte antippen, Text prüfen (kein «−0», NaN …)
        ctx = br.new_context(viewport={"width": 393, "height": 852}, device_scale_factor=2, is_mobile=True, has_touch=True, color_scheme="dark", timezone_id="Europe/Zurich", locale="de-CH", service_workers="block")
        s = seite_oeffnen(ctx, "analyse", UHREN[0][0])
        n = s.evaluate("""() => [...document.querySelectorAll('#view-analyse button, #view-analyse [role=button]')].filter(e => e.getBoundingClientRect().width > 0).length""")
        s.close()
        pruefe("Analyse: Karten zum Antippen vorhanden", n >= 8, str(n))
        for i in range(min(n, 30)):
            s = seite_oeffnen(ctx, "analyse", UHREN[0][0])
            try:
                s.evaluate("""(i) => { const l = [...document.querySelectorAll('#view-analyse button, #view-analyse [role=button]')].filter(e => e.getBoundingClientRect().width > 0); l[i] && l[i].click(); }""", i)
                s.wait_for_timeout(450)
                t = s.evaluate("() => document.body.innerText")
                mm = [t[max(0, x.start() - 40):x.end() + 8].replace("\n", " | ") for x in MINUS_NULL.finditer(t)]
                pruefe(f"Analyse, Knopf {i + 1}: kein «−0», kein NaN, undefined", not mm and not KEIN_MUELL.search(t), "; ".join(mm[:2]) or (KEIN_MUELL.search(t) or [""])[0])
            finally:
                s.close()
        ctx.close()
        br.close()

    pruefe("Konsole ohne Fehler", not konsole, "; ".join(konsole[:3]))
    srv.shutdown()
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    print("DURCHKLICK ZAHLEN: " + ("bestanden" if not fehler else "NICHT bestanden"))
    return 1 if fehler else 0


if __name__ == "__main__":
    sys.exit(main())
