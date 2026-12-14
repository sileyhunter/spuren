"""Durchklick-Test Plan-Unterseiten (V9.99.39, plan-unter-1.0): Chrome headless gegen demo.html (iPhone-Format, erfundene Demo-Daten).

Aufruf im Repository: python3 -I tools/durchklick_plan_unter.py [Ordner für Bilder]
Geprüft wird: Testkalender als Liste (keine Tabelle, Chip je Zeile, Blatt hinter der Zeile mit «Warum», zurück), Abwesenheiten (Blatt, eintragen, entfernen),
Regeln des Testplans; Trainingsmodell (Liste mit Auswahlmarke, Blatt eines Modells, «Dieses Modell wählen» nimmt nur in die Auswahl, «Übernehmen»/«Zurücksetzen» erst bei einer Änderung,
Intensität je Sportart als Blatt mit drei Stufen); Aufbau-Check (Kennzahlzeilen, Verlauf mit Umschalter Laufen/Schwimmen/Rad, Kurve, geplante Läufe, Sprünge, Blatt «So wurde gerechnet»);
helle Ansicht; nichts läuft über den Rand; kein NaN. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_plan_unter")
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

        def seite_oeffnen(ctx, ziel):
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
            s.goto(f"http://127.0.0.1:{port}/demo.html#{ziel}")
            s.wait_for_timeout(1200)
            return s

        def rand_ok(s, selektor):
            w = s.evaluate("(sel) => { const e = document.querySelector(sel); return e ? [e.scrollWidth, e.clientWidth] : [0, 0]; }", selektor)
            return w[0] <= w[1] + 1, str(w)

        def blatt_zu(s):
            s.evaluate("window.V59.schliessen()")
            s.wait_for_timeout(250)

        def lauf(farbe, suffix):
            ctx = br.new_context(viewport={"width": 430, "height": 932}, color_scheme=farbe, service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2, has_touch=False)

            # ---- Testkalender
            s = seite_oeffnen(ctx, "plan-tests")
            s.wait_for_selector("#t-tests", timeout=15000)
            s.wait_for_timeout(500)
            s.screenshot(path=str(BILDER / f"testkalender{suffix}.png"))
            pruefe(f"{farbe}: Testkalender – keine Tabelle mehr", s.locator("#view-plan-tests table").count() == 0)
            n = s.locator("#t-tests [data-tk]").count()
            pruefe(f"{farbe}: Testkalender – mindestens eine Zeile", n >= 1, str(n))
            chips = s.locator("#t-tests [data-tk] .ab-chip").all_inner_texts()
            pruefe(f"{farbe}: Testkalender – jede Zeile trägt einen Status-Chip", len(chips) >= n and all(c.strip() for c in chips), str(chips))
            txt = s.locator("#view-plan-tests").inner_text()
            pruefe(f"{farbe}: Testkalender – kein NaN/undefined", not KEIN_MUELL.search(txt), txt[:200])
            ok, info = rand_ok(s, "#view-plan-tests")
            pruefe(f"{farbe}: Testkalender – nichts läuft über den Rand", ok, info)
            s.locator("#t-tests [data-tk]").first.click()
            s.wait_for_selector("#v59-ov[data-art='test']", timeout=5000)
            s.wait_for_timeout(250)
            b = s.locator("#v59-ov").inner_text()
            pruefe(f"{farbe}: Testblatt – Titel, «Warum», kein NaN", s.locator("#v59-ov h2").count() == 1 and "warum" in b.lower() and not KEIN_MUELL.search(b), b[:300])
            s.screenshot(path=str(BILDER / f"testblatt{suffix}.png"))
            s.locator("#v59-ov .btn-zurueck").first.click()
            s.wait_for_timeout(300)
            pruefe(f"{farbe}: Testblatt – Zurück schliesst", not s.locator("#v59-ov").is_visible())
            # Abwesenheiten
            s.locator("[data-tpa]").first.click()
            s.wait_for_selector("#v59-ov[data-art='test-abwesenheit'] #tp-sp-form", timeout=5000)
            vorher = s.locator("#v59-ov [data-tpx]").count()
            f = s.locator("#v59-ov #tp-sp-form")
            f.locator("input[name=von]").fill("2027-03-01")
            f.locator("input[name=bis]").fill("2027-03-07")
            f.locator("input[name=grund]").fill("Ferien")
            f.locator("button[type=submit]").click()
            s.wait_for_timeout(500)
            pruefe(f"{farbe}: Abwesenheit – eine mehr im Blatt", s.locator("#v59-ov [data-tpx]").count() == vorher + 1, f"{vorher} → {s.locator('#v59-ov [data-tpx]').count()}")
            pruefe(f"{farbe}: Abwesenheit – Zeile nennt den Zeitraum und den Grund", "Ferien" in s.locator("#v59-ov .tp-sp").inner_text())
            s.screenshot(path=str(BILDER / f"abwesenheit{suffix}.png"))
            s.locator("#v59-ov [data-tpx]").last.click()
            s.wait_for_timeout(500)
            pruefe(f"{farbe}: Abwesenheit – wieder entfernt", s.locator("#v59-ov [data-tpx]").count() == vorher, str(s.locator("#v59-ov [data-tpx]").count()))
            blatt_zu(s)
            s.locator("[data-tpr]").first.click()
            s.wait_for_selector("#v59-ov[data-art='test-regeln']", timeout=5000)
            pruefe(f"{farbe}: Regeln des Testplans – Blatt mit den Regeln", "CSS alle 6–8 Wochen" in s.locator("#v59-ov").inner_text() and "Kurz-Checks" in s.locator("#v59-ov").inner_text())
            blatt_zu(s)

            # ---- Trainingsmodell
            s.evaluate("location.hash = '#plan-modell'")
            s.wait_for_selector("#mo-wahl [data-mm]", timeout=8000)
            s.wait_for_timeout(500)
            s.screenshot(path=str(BILDER / f"modell{suffix}.png"))
            nm = s.locator("#mo-wahl [data-mm]").count()
            pruefe(f"{farbe}: Modell – mehrere Modelle als Zeilen", nm >= 3, str(nm))
            pruefe(f"{farbe}: Modell – genau ein Modell ist gewählt (Marke)", s.locator("#mo-wahl .pu-rad.an").count() == 1, str(s.locator("#mo-wahl .pu-rad.an").count()))
            pruefe(f"{farbe}: Modell – keine Radioknöpfe mehr", s.locator("#mo-wahl input[type=radio]").count() == 0)
            pruefe(f"{farbe}: Modell – ohne Änderung kein «Übernehmen»", s.locator("[data-mo-ok]").count() == 0)
            pruefe(f"{farbe}: Modell – drei Sportarten bei der Intensität", s.locator("#mo-wahl [data-mi]").count() == 3, str(s.locator("#mo-wahl [data-mi]").count()))
            tm = s.locator("#view-plan-modell").inner_text()
            pruefe(f"{farbe}: Modell – kein NaN/undefined", not KEIN_MUELL.search(tm), tm[:200])
            ok, info = rand_ok(s, "#view-plan-modell")
            pruefe(f"{farbe}: Modell – nichts läuft über den Rand", ok, info)
            # ein anderes Modell wählen: Blatt, wählen → nur in der Auswahl, «Übernehmen» erscheint
            andere = s.locator("#mo-wahl [data-mm]:not(:has(.pu-rad.an))")
            ziel_id = andere.first.get_attribute("data-mm")
            andere.first.click()
            s.wait_for_selector("#v59-ov[data-art='modell-wahl']", timeout=5000)
            s.wait_for_timeout(250)
            s.screenshot(path=str(BILDER / f"modellblatt{suffix}.png"))
            pruefe(f"{farbe}: Modellblatt – Beschreibung und Wahlknopf", s.locator("#v59-ov [data-mm-wahl]").count() == 1 and not KEIN_MUELL.search(s.locator("#v59-ov").inner_text()))
            if s.locator("#v59-ov input[name=w]").count():
                s.locator("#v59-ov input[name=w]").fill("2027-02-15")
            s.locator("#v59-ov [data-mm-wahl]").click()
            s.wait_for_timeout(500)
            pruefe(f"{farbe}: Modell – nach «Dieses Modell wählen» ist es markiert", s.locator(f'#mo-wahl [data-mm="{ziel_id}"] .pu-rad.an').count() == 1)
            pruefe(f"{farbe}: Modell – «Übernehmen» und «Zurücksetzen» erscheinen erst jetzt", s.locator("[data-mo-ok]").count() == 1 and s.locator("[data-mo-zurueck]").count() == 1)
            s.locator("[data-mo-zurueck]").click()
            s.wait_for_timeout(500)
            pruefe(f"{farbe}: Modell – «Zurücksetzen» stellt den gespeicherten Stand her", s.locator("[data-mo-ok]").count() == 0 and s.locator("#mo-wahl .pu-rad.an").count() == 1)
            # Intensität
            s.locator("#mo-wahl [data-mi]").first.click()
            s.wait_for_selector("#v59-ov[data-art='modell-intensitaet']", timeout=5000)
            pruefe(f"{farbe}: Intensitätsblatt – drei Stufen, eine gewählt", s.locator("#v59-ov [data-mi-w]").count() == 3 and s.locator("#v59-ov [data-mi-w][aria-pressed='true']").count() == 1)
            s.screenshot(path=str(BILDER / f"intensitaet{suffix}.png"))
            frei = s.locator("#v59-ov [data-mi-w][aria-pressed='false']").first
            frei.click()
            s.wait_for_timeout(500)
            pruefe(f"{farbe}: Intensität – eine andere Stufe wählen zeigt «Übernehmen»", s.locator("[data-mo-ok]").count() == 1)
            s.locator("[data-mo-zurueck]").click()
            s.wait_for_timeout(400)
            s.locator("[data-mo-info]").click()
            s.wait_for_selector("#v59-ov[data-art='modell-info']", timeout=5000)
            pruefe(f"{farbe}: «So wirkt das Modell» – Blatt mit dem Speicherhinweis", "Direkt speichern" in s.locator("#v59-ov").inner_text())
            blatt_zu(s)

            # ---- Aufbau-Check
            s.evaluate("location.hash = '#plan-aufbau'")
            s.wait_for_selector("#ab-inhalt .pu-plot svg", timeout=8000)
            s.wait_for_timeout(500)
            s.screenshot(path=str(BILDER / f"aufbau{suffix}.png"))
            pruefe(f"{farbe}: Aufbau – drei Kennzahlzeilen", s.locator("#ab-inhalt .td-kz").count() == 3, str(s.locator("#ab-inhalt .td-kz").count()))
            pruefe(f"{farbe}: Aufbau – Umschalter Laufen/Schwimmen/Rad, Laufen gewählt", s.locator("#ab-inhalt [data-abs]").count() == 3 and s.locator("#ab-inhalt [data-abs][aria-pressed='true']").count() == 1)
            k1 = s.locator("#ab-inhalt .pu-plot").inner_html()
            s.locator("#ab-inhalt [data-abs]").nth(1).click()
            s.wait_for_timeout(300)
            k2 = s.locator("#ab-inhalt .pu-plot").inner_html()
            pruefe(f"{farbe}: Aufbau – Schwimmen zeigt eine andere Kurve in Metern", k1 != k2 and " m" in s.locator("#ab-inhalt .pu-unter").inner_text(), s.locator("#ab-inhalt .pu-unter").inner_text())
            s.locator("#ab-inhalt [data-abs]").nth(2).click()
            s.wait_for_timeout(300)
            pruefe(f"{farbe}: Aufbau – Rad zeigt die Zeit kurz («5h 8m»)", re.search(r"\dh\b|\dm\b", s.locator("#ab-inhalt .pu-unter").inner_text()) is not None and "h h" not in s.locator("#ab-inhalt .pu-unter").inner_text(), s.locator("#ab-inhalt .pu-unter").inner_text())
            ab = s.locator("#view-plan-aufbau").inner_text()
            pruefe(f"{farbe}: Aufbau – kein NaN/undefined", not KEIN_MUELL.search(ab), ab[:200])
            ok, info = rand_ok(s, "#view-plan-aufbau")
            pruefe(f"{farbe}: Aufbau – nichts läuft über den Rand", ok, info)
            s.locator("[data-abk='grenze']").first.click()
            s.wait_for_selector("#v59-ov[data-art='aufbau-grundlage']", timeout=5000)
            g = s.locator("#v59-ov").inner_text()
            pruefe(f"{farbe}: Aufbau – «So wurde gerechnet»: Grenze, Studie, kein NaN", "Frandsen" in g and "Höchstens" in g or "kein Lauf" in g, g[:300])
            s.screenshot(path=str(BILDER / f"aufbau-grundlage{suffix}.png"))
            blatt_zu(s)
            ctx.close()

        lauf("dark", "")
        lauf("light", "-hell")
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK PLAN-UNTERSEITEN: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    print(f"Bilder: {BILDER}")
    sys.exit(1 if fehler else 0)


main()
