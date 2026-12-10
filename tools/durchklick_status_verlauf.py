"""Durchklick-Test Training Status (V9.99.7, status-verlauf-1.0; V9.99.10 nach dem Vergleich mit den enduco-Bildern angepasst): Chrome headless gegen demo.html (iPhone-Format, erfundene Demo-Daten).

Aufruf im Repository: python3 -I tools/durchklick_status_verlauf.py [Ordner für Bilder]
V9.99.10: kein Symbol und keine Einleitung oben, Pfeile ‹ › verschieben den Zeitraum, Kopf mit Ermüdung und Fitness in TL, Sportart über Knopf unten und Auswahlblatt, «Auswahl zurücksetzen» unten.
Geprüft wird: Analyse → Karte «Training Status» (Zahl, Stufe, «üblich, 3 Monate», kleine Linie) → Blatt mit Zahl und Stufe zu Tagesbeginn, Zeitraum 1M/3M/6M/1J (Anzahl der Tage wechselt,
Achse wechselt), Linie in Stufenfarben, Ziehen über das Diagramm zeigt Datum und Wert (Marke, «Auswahl zurücksetzen»), Pfeiltasten, Sportfilter (Rad, Laufen, Schwimmen), «Tage je Zustand»
(Prozent je Stufe, Summe 100), Filter der Analyse wird übernommen, «Optionen für heute» → «Training Status» → ‹ führt zurück; helle Ansicht; Blatt passt auf den Bildschirm
ohne waagrechtes Wischen. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_status_verlauf")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG



def wahl(s, k):
    """Sportart in der Analyse über den Knopf neben dem Titel (V9.99.13): Blatt öffnen, Zeile wählen, Blatt schliesst."""
    s.locator("[data-an-sport]").click()
    s.wait_for_selector("[data-sv-w]", timeout=8000)
    s.locator(f"[data-sv-w='{k}']").click()
    s.wait_for_function("document.querySelectorAll('[data-sv-w]').length === 0", timeout=8000)
    s.wait_for_timeout(300)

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
        ctx = br.new_context(viewport={"width": 430, "height": 932}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2)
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
        s.goto(f"http://127.0.0.1:{port}/demo.html#analyse")
        s.wait_for_selector("[data-an-sport]", timeout=15000)
        s.wait_for_timeout(600)
        karte = s.locator('[data-ziel="statusverlauf"]')
        pruefe("Analyse hat die Karte «Training Status»", karte.count() == 1 and "training status" in karte.inner_text().lower(), karte.inner_text() if karte.count() else "")
        kt = karte.inner_text()
        pruefe("Karte (V9.99.13, schmal neben «Check-in»): Zahl mit Komma, Stufenwort, Band mit vier Stufen und Marke", re.search(r"\d,\d\d", kt) is not None and karte.locator(".v7-k-wort").count() == 1 and karte.locator(".v7-band i").count() == 4 and karte.locator(".v7-band b").count() == 1, kt)
        s.screenshot(path=str(BILDER / "analyse-karte.png"))
        karte.scroll_into_view_if_needed()
        karte.click()
        s.wait_for_selector(".sv-plot", timeout=8000)
        s.wait_for_timeout(300)
        ov = s.locator("#v59-ov")
        t = ov.inner_text()
        pruefe("Blatt: Titel, Zahl, Stufe, «Zu Tagesbeginn», Erklärung unten", "training status" in t.lower() and "zu tagesbeginn" in t.lower() and "so liest du den status" in t.lower() and re.search(r"\d,\d\d", t) is not None, t[:200])
        pruefe("Titel ohne Symbol, ohne Einleitung oben (wie bei enduco)", ov.locator(".blatt-titel svg").count() == 0 and ov.locator(".sv-intro").count() == 0)
        bel = ov.locator(".sv-bel").inner_text()
        pruefe("Kopf: Ermüdung (7 Tage) und Fitness (42 Tage) in TL", re.search(r"Ermüdung \(7 Tage\)\s+\d+ TL", bel) is not None and re.search(r"Fitness \(42 Tage\)\s+\d+ TL", bel) is not None, bel)
        pruefe("Zeitraum: Datumsbereich mit Jahr, › gesperrt, ‹ frei", re.search(r"\d+\. \w+\.? – \d+\. \w+\.? 20\d\d", ov.locator(".sv-zeit").inner_text()) is not None
               and ov.locator('[data-sv-nav="-1"]').is_disabled() and ov.locator('[data-sv-nav="1"]').is_enabled(), ov.locator(".sv-zeit").inner_text())
        pruefe("Unten: Zurück-Knopf und weisse Pille mit der Sportart «Alle Sportarten»", ov.locator(".blatt-fuss .btn-zurueck").count() == 1 and "Alle Sportarten" in ov.locator('[data-sv="sport"]').inner_text())
        pruefe("Zeitraum: vier Knöpfe, 3M gewählt", ov.locator("[data-sv-zr]").count() == 4 and ov.locator('[data-sv-zr="3M"]').get_attribute("aria-pressed") == "true")
        pruefe("Linie in Stufenfarben (mindestens ein Stück)", ov.locator(".sv-plot .sv-l").count() >= 1)
        pruefe("vier Bänder, vier Zeilen «Tage je Zustand»", ov.locator(".sv-band").count() == 4 and ov.locator(".sv-zeile").count() == 4)

        def prozente():
            return [int(x) for x in re.findall(r"(\d+) %", " ".join(ov.locator(".sv-zeile .sv-pct").all_inner_texts()))]

        p3 = prozente()
        pruefe("Prozente der Stufen ergeben 100", sum(p3) == 100 and len(p3) == 4, str(p3))
        pruefe("Fuss: «von 91 Tagen mit Wert»", re.search(r"von 91 Tagen mit Wert", ov.locator(".sv-fuss").inner_text()) is not None, ov.locator(".sv-fuss").inner_text())
        s.screenshot(path=str(BILDER / "blatt-3m.png"))

        for zr, tage in (("1M", 30), ("6M", 182), ("1J", 365), ("3M", 91)):
            ov.locator(f'[data-sv-zr="{zr}"]').click()
            s.wait_for_timeout(200)
            pruefe(f"{zr}: {tage} Tage, gewählt, Achse mit fünf Angaben", re.search(rf"von {tage} Tagen mit Wert|Kein Tag mit Wert", ov.locator(".sv-fuss").inner_text()) is not None
                   and ov.locator(f'[data-sv-zr="{zr}"]').get_attribute("aria-pressed") == "true" and ov.locator(".sv-ax span").count() == 5, ov.locator(".sv-fuss").inner_text())
            if zr == "1J":
                pruefe("1J: Achse mit Jahreszahl (zwei Stellen)", re.search(r"\d+\.\d+\.\d\d", " ".join(ov.locator(".sv-ax span").all_inner_texts())) is not None, " ".join(ov.locator(".sv-ax span").all_inner_texts()))
                s.screenshot(path=str(BILDER / "blatt-1j.png"))

        plot = ov.locator(".sv-plot")
        box = plot.bounding_box()
        vor = ov.locator(".sv-kopf").inner_text()
        s.mouse.move(box["x"] + box["width"] * 0.5, box["y"] + box["height"] * 0.5)
        s.mouse.down()
        s.mouse.move(box["x"] + box["width"] * 0.42, box["y"] + box["height"] * 0.5, steps=4)
        s.mouse.up()
        s.wait_for_timeout(150)
        nach = ov.locator(".sv-kopf").inner_text()
        pruefe("Ziehen: Kopf zeigt ein Datum mit Wochentag, unten «Auswahl zurücksetzen» statt der Sportart, senkrechte Marke und Punkt", nach != vor and re.search(r"20\d\d", nach) is not None
               and ov.locator('[data-sv="reset"]').count() == 1 and ov.locator('[data-sv="sport"]').count() == 0 and ov.locator(".sv-mark:not([hidden])").count() == 1, nach)
        s.screenshot(path=str(BILDER / "blatt-auswahl.png"))
        ov.locator('[data-sv="reset"]').click()
        s.wait_for_timeout(150)
        pruefe("Zurücksetzen: wieder «Zu Tagesbeginn», Marke weg", "Zu Tagesbeginn" in ov.locator(".sv-kopf").inner_text() and ov.locator(".sv-mark:not([hidden])").count() == 0)
        plot.focus()
        s.keyboard.press("ArrowLeft")
        s.wait_for_timeout(100)
        pruefe("Pfeiltaste links wählt den Vortag", ov.locator('[data-sv="reset"]').count() == 1)
        s.keyboard.press("Escape")
        s.wait_for_timeout(100)
        pruefe("Esc setzt zurück, die Sportart steht wieder unten", "Zu Tagesbeginn" in ov.locator(".sv-kopf").inner_text() and ov.locator('[data-sv="sport"]').count() == 1)

        zeit0 = ov.locator(".sv-zeit").inner_text()
        ov.locator('[data-sv-nav="1"]').click()
        s.wait_for_timeout(200)
        zeit1 = ov.locator(".sv-zeit").inner_text()
        pruefe("‹ verschiebt auf den früheren Zeitraum, › wird frei", zeit1 != zeit0 and ov.locator('[data-sv-nav="-1"]').is_enabled() and ov.locator('[data-sv-zr="3M"]').get_attribute("aria-pressed") == "true", f"{zeit0} → {zeit1}")
        pruefe("früherer Zeitraum: Kopf zeigt Stand (Zahl oder «–»), Liste mit vier Zeilen", ov.locator(".sv-zeile").count() == 4 and ov.locator(".sv-wert").count() == 1)
        s.screenshot(path=str(BILDER / "blatt-frueher.png"))
        ov.locator('[data-sv-nav="-1"]').click()
        s.wait_for_timeout(200)
        pruefe("› führt wieder zum heutigen Zeitraum", ov.locator(".sv-zeit").inner_text() == zeit0 and ov.locator('[data-sv-nav="-1"]').is_disabled())

        ov.locator('[data-sv="sport"]').click()
        s.wait_for_selector(".sv-sw-liste", timeout=5000)
        pruefe("Sportart-Blatt: vier Zeilen (Alle Sportarten, Radfahren, Laufen, Schwimmen), «Alle Sportarten» gewählt",
               ov.locator("[data-sv-w]").count() == 4 and ov.locator('[data-sv-w=""]').get_attribute("aria-checked") == "true" and "Radfahren" in ov.locator(".sv-sw-liste").inner_text())
        s.screenshot(path=str(BILDER / "sportart-blatt.png"))
        ov.locator(".btn-zurueck").click()
        s.wait_for_selector(".sv-plot", timeout=5000)
        pruefe("Zurück im Sportart-Blatt: Status-Blatt wieder da, Sportart unverändert", "Alle Sportarten" in ov.locator('[data-sv="sport"]').inner_text() and ov.locator('[data-sv-zr="3M"]').get_attribute("aria-pressed") == "true")
        for sp, ok_text in (("rad", "Radfahren"), ("lauf", "Laufen"), ("schwimm", "Schwimmen"), ("", "Alle Sportarten")):
            ov.locator('[data-sv="sport"]').click()
            s.wait_for_selector(".sv-sw-liste", timeout=5000)
            ov.locator(f'[data-sv-w="{sp}"]').click()
            s.wait_for_selector(".sv-plot", timeout=5000)
            s.wait_for_timeout(150)
            pruefe(f"Sport {ok_text}: Pille zeigt ihn, Zeitraum 3M bleibt, Liste mit vier Zeilen", ok_text in ov.locator('[data-sv="sport"]').inner_text() and ov.locator('[data-sv-zr="3M"]').get_attribute("aria-pressed") == "true" and ov.locator(".sv-zeile").count() == 4)
            if sp == "":
                pruefe("Alle: dieselben Prozente wie am Anfang (3M)", prozente() == p3, str(prozente()))
        ov.locator('[data-sv="sport"]').click()
        s.wait_for_selector(".sv-sw-liste", timeout=5000)
        ov.locator('[data-sv-w="rad"]').click()
        s.wait_for_selector(".sv-plot", timeout=5000)
        s.wait_for_timeout(200)
        pr = prozente()
        pruefe("Rad: Prozente ergeben 100 oder 0 (kein Wert)", sum(pr) in (0, 100), str(pr))
        s.screenshot(path=str(BILDER / "blatt-rad.png"))
        kein_scroll = s.evaluate("() => { const b = document.querySelector('#v59-ov .te-box'); return b.scrollWidth <= b.clientWidth + 1; }")
        pruefe("kein waagrechtes Wischen im Blatt", kein_scroll)
        s.locator("#v59-ov .btn-zurueck").click()
        s.wait_for_timeout(250)
        pruefe("‹ schliesst das Blatt", s.locator("#v59-ov").is_hidden())

        wahl(s, "lauf")
        s.wait_for_timeout(300)
        s.locator('[data-ziel="statusverlauf"]').click()
        s.wait_for_selector(".sv-plot", timeout=8000)
        pruefe("Filter der Analyse (Laufen) wird im Blatt übernommen", "Laufen" in s.locator('#v59-ov [data-sv="sport"]').inner_text())
        s.locator("#v59-ov .btn-zurueck").click()
        wahl(s, "")
        s.wait_for_timeout(200)

        s.goto(f"http://127.0.0.1:{port}/demo.html")
        s.wait_for_selector("#map canvas", state="attached", timeout=15000)
        s.wait_for_timeout(500)
        s.locator('[data-v6="optionen"]').first.click()
        s.wait_for_selector('#v59-ov [data-akt="statusverlauf"]', timeout=8000)
        s.locator('#v59-ov [data-akt="statusverlauf"]').click()
        s.wait_for_selector(".sv-plot", timeout=8000)
        pruefe("«Optionen für heute» → «Training Status» öffnet das Blatt", "Training Status" in s.locator("#v59-ov").inner_text())
        s.locator("#v59-ov .btn-zurueck").click()
        s.wait_for_timeout(250)
        pruefe("‹ führt zurück zu «Optionen für heute»", "Optionen für heute" in s.locator("#v59-ov").inner_text())
        s.locator('#v59-ov [data-akt="statusverlauf"]').click()
        s.wait_for_selector(".sv-plot", timeout=8000)

        hell = ctx.new_page()
        hell.emulate_media(color_scheme="light")
        hell.on("pageerror", lambda e: konsole.append(f"Seitenfehler: {e}"))
        hell.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
        hell.goto(f"http://127.0.0.1:{port}/demo.html#analyse")
        hell.wait_for_selector("[data-an-sport]", timeout=15000)
        hell.wait_for_timeout(500)
        hell.locator('[data-ziel="statusverlauf"]').click()
        hell.wait_for_selector(".sv-plot", timeout=8000)
        hell.wait_for_timeout(300)
        hell.screenshot(path=str(BILDER / "blatt-hell.png"))
        pruefe("helle Ansicht: Blatt sichtbar, Linie vorhanden", hell.locator("#v59-ov .sv-l").count() >= 1)
        ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK STATUS-VERLAUF: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
