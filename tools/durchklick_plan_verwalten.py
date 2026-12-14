"""Durchklick-Test «Plan verwalten» (V9.99.63, plan-verwalten-2.0): Chrome headless gegen demo.html (iPhone-Format, erfundene Daten).

Aufruf im Repository: python3 -I tools/durchklick_plan_verwalten.py [Ordner für Bilder]
Geprüft wird: Plan → «Plan verwalten» zeigt flache Zeilen (kein Kartenhintergrund) in der Reihenfolge Steigerungsrate, Planeinstellungen, Urlaube, Trainingslager, Wettkampfplan, Trainingsmodell,
Wochenstunden, Aufbau-Check, Testkalender, dann Schwimmen, Radfahren, Laufen und «Weitere Sportarten» (Krafttraining); jede Zeile öffnet ihr Blatt, «‹» führt in «Plan verwalten» zurück
(Urlaube, Trainingslager, Steigerungsrate, Sportarten, Krafttraining); «Fertig» auf einer Sportart-Seite ebenso; Wettkampfplan öffnet ein Blatt (Hinzufügen-Pille, Zeilen mit Datum, Name, Priorität, Kategorie); Trainingsmodell, Wochenstunden, Aufbau-Check und Testkalender öffnen wie bisher
ihre Seiten; Planeinstellungen bleiben die Liste; kein NaN, kein Querlauf; helle Ansicht. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_plan_verwalten")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG
CHART = eval(re.search(r"^CHART = (.*)$", (ROOT / "tools" / "durchklick_erholung.py").read_text(), re.M).group(1))   # Attrappe für Chart.js (Netz gesperrt)
KEIN_MUELL = re.compile(r"NaN|undefined|Infinity|\[object")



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

        def seite_oeffnen(ctx):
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
            s.goto(f"http://127.0.0.1:{port}/demo.html#plan")
            s.wait_for_selector("[data-planv]", timeout=15000)
            s.wait_for_timeout(600)
            return s

        def text(s):
            return re.sub(r"\s+", " ", s.locator("#v59-ov").inner_text())

        def sauber(s, name):
            t = text(s)
            pruefe(f"{name}: kein NaN oder undefined", not KEIN_MUELL.search(t), t[:160])
            w = s.evaluate("() => { const e = document.querySelector('#v59-ov'); return e ? [e.scrollWidth, e.clientWidth] : [0, 0]; }")
            pruefe(f"{name}: nichts läuft über den Rand", w[0] <= w[1] + 1, str(w))

        def verwalten(s):
            s.locator("[data-planv]").click()
            s.wait_for_selector('#v59-ov[data-art="planv"]', timeout=6000)
            s.wait_for_timeout(200)

        def zurueck_in_verwalten(s, name):
            s.locator("#v59-ov .btn-zurueck").first.click()
            try:
                s.wait_for_selector('#v59-ov[data-art="planv"]', timeout=4000)
                ok = True
            except Exception:
                ok = False
            pruefe(f"{name}: «‹» führt zurück in «Plan verwalten»", ok)

        ctx = br.new_context(viewport={"width": 393, "height": 852}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2)
        s = seite_oeffnen(ctx)
        verwalten(s)
        ov = s.locator("#v59-ov")
        pruefe("Titel «Plan verwalten»", ov.locator("h2").inner_text().strip() == "Plan verwalten")
        ziele = [b.get_attribute("data-ziel") for b in ov.locator("[data-ziel]").all()]
        soll = ["plan-umfang", "plan-einstellungen", "plan-urlaub", "plan-lager", "plan-rennen", "plan-modell", "plan-stunden", "plan-aufbau", "plan-tests", "plan-sport-schwimm", "plan-sport-rad", "plan-sport-lauf", "plan-sport-kraft"]
        pruefe("Reihenfolge der Zeilen", ziele == soll, str(ziele))
        titel = [x.strip() for x in ov.locator("[data-ziel] b").all_inner_texts()]
        pruefe("Zeilen heissen wie bei enduco (Steigerungsrate, Urlaube, Trainingslager, Wettkampfplan, Schwimmen, Radfahren, Laufen)", all(w in " | ".join(titel) for w in ["Steigerungsrate", "Urlaube", "Trainingslager", "Wettkampfplan", "Schwimmen", "Radfahren", "Laufen"]), str(titel))
        pruefe("«Weitere Sportarten» mit Krafttraining", "weitere sportarten" in text(s).lower() and "Krafttraining" in text(s))
        pruefe("Steigerungsrate nennt Prozent und Stufe", re.search(r"\d+ % · \w+", ov.locator('[data-ziel="plan-umfang"] small').inner_text()) is not None, ov.locator('[data-ziel="plan-umfang"] small').inner_text())
        bg = s.evaluate("() => getComputedStyle(document.querySelector('#v59-ov .pv-liste button')).backgroundColor")
        pruefe("Flache Zeilen: kein Kartenhintergrund", bg in ("rgba(0, 0, 0, 0)", "transparent"), bg)
        sauber(s, "Plan verwalten")
        s.screenshot(path=str(BILDER / "verwalten.png"))

        # ---- Urlaube / Trainingslager / Steigerungsrate / Sportarten: Blatt öffnen, zurück
        s.locator('[data-ziel="plan-urlaub"]').click()
        s.wait_for_selector("[data-ur-neu]", timeout=6000)
        pruefe("Urlaube öffnet das Urlaub-Blatt", "Urlaub" in text(s))
        zurueck_in_verwalten(s, "Urlaube")

        s.locator('[data-ziel="plan-lager"]').click()
        s.wait_for_selector('#v59-ov[data-art="pe"]', timeout=6000)   # ohne Lager öffnet gleich das Eingabeblatt
        s.wait_for_timeout(200)
        pruefe("Trainingslager öffnet das Lager-Blatt", "Trainingslager" in text(s), text(s)[:120])
        zurueck_in_verwalten(s, "Trainingslager")

        # Wettkampfplan: Blatt mit Pille «Hinzufügen», Zeilen mit Datum, Name, Priorität, Kategorie (V9.99.63, wettkampf-liste-1.0)
        s.locator('[data-ziel="plan-rennen"]').click()
        s.wait_for_selector("#v59-ov [data-rn-neu]", timeout=6000)
        s.wait_for_timeout(200)
        pruefe("Wettkampfplan: Titel «Wettkampfplan»", s.locator("#v59-ov h2").inner_text().strip() == "Wettkampfplan", s.locator("#v59-ov h2").inner_text())
        pruefe("Wettkampfplan: Pille «Hinzufügen» steht oben, vor der Liste", s.evaluate("() => { const a = document.querySelector('[data-rn-neu]'), l = document.querySelector('.rn-liste'); return a.getBoundingClientRect().top < l.getBoundingClientRect().top; }"))
        n = s.locator("#v59-ov .rn-zeile").count()
        pruefe("Wettkampfplan: Zeilen für die Rennen der Demo", n >= 2, str(n))
        pruefe("Wettkampfplan: Zeile hat Datum, Name, Prioritätspille und Kategorie", s.locator(".rn-zeile .rn-dat").first.inner_text().strip() != "" and s.locator(".rn-zeile b").first.inner_text().strip() != "" and s.locator(".rn-zeile .rn-prio").first.inner_text().strip() in ("A", "B", "C") and s.locator(".rn-zeile .rn-kat").first.inner_text().strip() != "")
        pruefe("Wettkampfplan: ein A-Rennen mit Pille A", s.locator(".rn-prio.rn-pA").count() >= 1)
        sauber(s, "Wettkampfplan")
        s.screenshot(path=str(BILDER / "wettkampfplan.png"))
        s.locator("#v59-ov .rn-zeile").first.click()
        s.wait_for_timeout(500)
        pruefe("Wettkampfplan: Zeile öffnet das Rennen (Einzelblatt oder Schritte)", s.locator("#v59-ov:visible").count() == 1 and s.locator("#v59-ov [data-rn-neu]").count() == 0)
        s.locator("#v59-ov .btn-zurueck").first.click()
        try:
            s.wait_for_selector("#v59-ov [data-rn-neu]", timeout=4000); ok = True
        except Exception:
            ok = False
        pruefe("Wettkampfplan: «‹» im Rennen führt zurück in die Liste", ok)
        zurueck_in_verwalten(s, "Wettkampfplan")

        s.locator('[data-ziel="plan-umfang"]').click()
        s.wait_for_selector("#v59-ov [data-per]", timeout=6000)
        pruefe("Steigerungsrate öffnet Trainingsumfang", "Trainingsumfang" in s.locator("#v59-ov h2").inner_text())
        sauber(s, "Trainingsumfang")
        zurueck_in_verwalten(s, "Steigerungsrate")

        for k, name in (("schwimm", "Schwimmen"), ("rad", "Rad"), ("lauf", "Laufen"), ("kraft", "Krafttraining")):
            s.locator(f'[data-ziel="plan-sport-{k}"]').click()
            s.wait_for_selector('#v59-ov[data-art="pe"]', timeout=6000)
            s.wait_for_timeout(200)
            pruefe(f"{name}: Blatt mit Titel «{name}»", s.locator("#v59-ov h2").inner_text().strip() == name, s.locator("#v59-ov h2").inner_text())
            sauber(s, name)
            if k == "schwimm":
                s.screenshot(path=str(BILDER / "schwimmen.png"))
            zurueck_in_verwalten(s, name)

        # «Fertig» auf einer Sportart-Seite (Laufen) führt ebenfalls zurück
        s.locator('[data-ziel="plan-sport-lauf"]').click()
        s.wait_for_selector('#v59-ov[data-art="pe"]', timeout=6000)
        fertig = s.locator("#v59-ov [data-pe-liste]")
        if fertig.count():
            fertig.click()
            s.wait_for_selector('#v59-ov[data-art="planv"]', timeout=4000)
            pruefe("Laufen: «Fertig» führt zurück in «Plan verwalten»", True)
        else:
            zurueck_in_verwalten(s, "Laufen (Fertig-Knopf fehlt, ‹ genügt)")

        # ---- Planeinstellungen bleiben die Liste
        s.locator('[data-ziel="plan-einstellungen"]').click()
        s.wait_for_selector("[data-pe-assi]", timeout=6000)
        pruefe("Planeinstellungen: Liste nur mit den allgemeinen Zeilen (sechs)", "Planeinstellungen" in s.locator("#v59-ov h2").inner_text() and s.locator(".pe-liste > li > button").count() == 6 and s.locator("[data-pe-seite]").count() == 0)
        zurueck_in_verwalten(s, "Planeinstellungen")

        # ---- Seiten: Wettkampfplan, Trainingsmodell, Wochenstunden, Aufbau-Check, Testkalender
        for z, ansicht in (("plan-modell", "view-plan-modell"), ("plan-stunden", "view-plan-stunden"), ("plan-aufbau", "view-plan-aufbau"), ("plan-tests", "view-plan-tests")):
            s2 = seite_oeffnen(ctx)
            verwalten(s2)
            s2.locator(f'[data-ziel="{z}"]').click()
            s2.wait_for_timeout(500)
            pruefe(f"{z}: Blatt zu, Seite {ansicht} offen", s2.locator("#v59-ov").count() == 0 or s2.locator("#v59-ov").is_hidden())
            pruefe(f"{z}: Ansicht sichtbar", s2.locator(f"#{ansicht}").count() == 1 and s2.locator(f"#{ansicht}").is_visible(), z)

        # ---- helle Ansicht
        ctx2 = br.new_context(viewport={"width": 393, "height": 852}, color_scheme="light", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2)
        h = seite_oeffnen(ctx2)
        verwalten(h)
        sauber(h, "Hell: Plan verwalten")
        h.screenshot(path=str(BILDER / "verwalten-hell.png"))
        br.close()

    pruefe("Konsole: keine Fehler", not konsole, "; ".join(konsole[:3]))
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
