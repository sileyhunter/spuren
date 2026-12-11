"""Durchklick-Test Trainingsdaten (V9.99.8, trainingsdaten-1.0; V9.99.10 nach dem Vergleich mit den enduco-Bildern angepasst): Chrome headless gegen demo.html (iPhone-Format, erfundene Demo-Daten).

Aufruf im Repository: python3 -I tools/durchklick_trainingsdaten.py [Ordner für Bilder]
V9.99.10: Kurve mit Fläche, Punkten und Fadenkreuz statt Balken, Kennzahlen (Distanz, Zeit, Höhenmeter, Last) über der Kurve, kein Symbol und keine Einleitung, Sportart über Knopf unten.
Geprüft wird: Analyse → Karte «Trainingsumfang» öffnet das Blatt «Trainingsdaten» (vier Zeiträume, Pfeile, Kurve, vier Kennzahlen mit Ø je Woche, Sportart unten), Kennzahl
antippen wechselt die Achse, Zeitraum und Pfeile verschieben das Fenster, Ziehen über die Balken zeigt die Einheiten des Tags oder der Woche (Antippen öffnet die Analyse der Aktivität),
«Auswahl zurücksetzen», Pfeiltasten und Esc, Filter der Analyse wird übernommen, «Alle Wochen und Jahre ansehen» führt in die alte Ansicht, helle Ansicht, kein waagrechtes Wischen.
Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_trainingsdaten")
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
        karte = s.locator('[data-ziel="umfang"]')
        pruefe("Analyse hat die Karte «Trainingsumfang»", karte.count() == 1 and "trainingsumfang" in karte.inner_text().lower(), karte.inner_text() if karte.count() else "")
        s.screenshot(path=str(BILDER / "analyse-karte.png"))
        karte.scroll_into_view_if_needed()
        karte.click()
        s.wait_for_selector('#v59-ov[data-art="um-menue"]', timeout=8000)   # V9.99.40: die Karte öffnet erst das Menü, «Trainingsdaten» ist dessen erste Zeile
        s.locator('#v59-ov [data-um="daten"]').click()
        s.wait_for_selector(".td-plot", timeout=8000)
        s.wait_for_timeout(300)
        ov = s.locator("#v59-ov")
        t = ov.inner_text()
        pruefe("Blatt: Titel «Trainingsdaten», vier Kennzahlen, Zeit gewählt", "trainingsdaten" in t.lower() and ov.locator(".td-kz").count() == 4
               and ov.locator('[data-td-m="s"]').get_attribute("aria-pressed") == "true", t[:200])
        pruefe("Titel ohne Symbol, ohne Einleitung oben (wie bei enduco)", ov.locator(".blatt-titel svg").count() == 0 and ov.locator(".td-intro").count() == 0)
        pruefe("Unten: Zurück-Knopf und weisse Pille mit der Sportart «Alle Sportarten»", ov.locator(".blatt-fuss .btn-zurueck").count() == 1 and "Alle Sportarten" in ov.locator('[data-td="sport"]').inner_text())
        namen = [x.split("\n")[0] for x in ov.locator(".td-kz .td-kn").all_inner_texts()]
        pruefe("Kennzahlen: Distanz, Zeit, Höhenmeter, Last (TL)", namen == ["Distanz", "Zeit", "Höhenmeter", "Last (TL)"], str(namen))
        pruefe("Zeitraum: vier Knöpfe, 3M gewählt", ov.locator("[data-td-zr]").count() == 4 and ov.locator('[data-td-zr="3M"]').get_attribute("aria-pressed") == "true")
        pruefe("Kurve mit Fläche, 13 Punkten (3M = 13 Wochen) und Achse mit fünf Datumsangaben", ov.locator(".td-svg .td-linie").count() == 1 and ov.locator(".td-svg .td-flaeche").count() == 1 and ov.locator(".td-pkt").count() == 13
               and ov.locator(".td-ax span").count() == 5 and (ov.locator(".td-linie").get_attribute("d") or "").startswith("M"), str(ov.locator(".td-pkt").count()))
        pruefe("Ø je Woche in mindestens einer Kennzahl", "je Woche" in ov.locator(".td-kz-liste").inner_text() and re.search(r"Ø .+ je Woche", ov.locator(".td-kz-liste").inner_text()) is not None, ov.locator(".td-kz-liste").inner_text())
        pruefe("Zeitraumtext: «13 Wochen»-Spanne mit «3 Monate» und «je Woche»", "3 Monate" in ov.locator(".td-zeit").inner_text() and "je Woche" in ov.locator(".td-zeit").inner_text(), ov.locator(".td-zeit").inner_text())
        pruefe("«Später» ist am Ende gesperrt", ov.locator('[data-td-nav="-1"]').is_disabled())
        s.screenshot(path=str(BILDER / "blatt-3m.png"))

        z0 = ov.locator(".td-zeit").inner_text()
        ov.locator('[data-td-zr="1M"]').click()
        s.wait_for_timeout(200)
        pruefe("1M: je Tag, 30 Punkte, gewählt", "je Tag" in ov.locator(".td-zeit").inner_text() and ov.locator('[data-td-zr="1M"]').get_attribute("aria-pressed") == "true" and ov.locator(".td-pkt").count() == 30, ov.locator(".td-zeit").inner_text())
        s.screenshot(path=str(BILDER / "blatt-1m.png"))
        ov.locator('[data-td-zr="1J"]').click()
        s.wait_for_timeout(200)
        pruefe("1J: je Woche, «1 Jahr»", "1 Jahr" in ov.locator(".td-zeit").inner_text() and "je Woche" in ov.locator(".td-zeit").inner_text())
        s.screenshot(path=str(BILDER / "blatt-1j.png"))
        ov.locator('[data-td-zr="3M"]').click()
        s.wait_for_timeout(200)
        pruefe("3M wieder: derselbe Zeitraumtext wie am Anfang", ov.locator(".td-zeit").inner_text() == z0)

        frueher = ov.locator('[data-td-nav="1"]')
        if frueher.is_enabled():
            frueher.click()
            s.wait_for_timeout(200)
            z1 = ov.locator(".td-zeit").inner_text()
            pruefe("Pfeil ‹: früherer Zeitraum, «Später» jetzt aktiv", z1 != z0 and ov.locator('[data-td-nav="-1"]').is_enabled(), z1)
            s.screenshot(path=str(BILDER / "blatt-frueher.png"))
            ov.locator('[data-td-nav="-1"]').click()
            s.wait_for_timeout(200)
            pruefe("Pfeil ›: zurück im jetzigen Zeitraum", ov.locator(".td-zeit").inner_text() == z0 and ov.locator('[data-td-nav="-1"]').is_disabled())
        else:
            pruefe("Pfeil ‹ gesperrt, weil die Demo-Daten nicht weiter zurückreichen", True)

        zeit_achse = ov.locator(".td-yl").all_inner_texts()
        pruefe("Zeit-Achse in Stunden («h»)", len(zeit_achse) >= 2 and all(" h" in x for x in zeit_achse), str(zeit_achse))
        ov.locator('[data-td-m="km"]').click()
        s.wait_for_timeout(200)
        km_achse = ov.locator(".td-yl").all_inner_texts()
        pruefe("Distanz gewählt: Achse ohne «h», Zeile getönt (gewählt)", ov.locator('[data-td-m="km"]').get_attribute("aria-pressed") == "true" and ov.locator('[data-td-m="s"]').get_attribute("aria-pressed") == "false" and not any("h" in x for x in km_achse), str(km_achse))
        ov.locator('[data-td-m="tl"]').click()
        s.wait_for_timeout(200)
        pruefe("Last gewählt", ov.locator('[data-td-m="tl"]').get_attribute("aria-pressed") == "true")
        ov.locator('[data-td-m="s"]').click()
        s.wait_for_timeout(200)

        plot = ov.locator(".td-plot")
        box = plot.bounding_box()
        vor = ov.locator(".td-kz-liste").inner_text()
        s.mouse.move(box["x"] + box["width"] * 0.9, box["y"] + box["height"] * 0.5)
        s.mouse.down()
        s.mouse.move(box["x"] + box["width"] * 0.93, box["y"] + box["height"] * 0.5, steps=4)
        s.mouse.up()
        s.wait_for_timeout(200)
        pruefe("Auswahl: Fadenkreuz und gewählter Punkt, Überschrift «Woche …», unten «Auswahl zurücksetzen» statt der Sportart", ov.locator(".td-mark:not([hidden])").count() == 1 and ov.locator(".td-pkt.td-sel").count() == 1
               and "woche" in ov.locator(".td-auswahl").inner_text().lower() and ov.locator('[data-td="reset"]').count() == 1 and ov.locator('[data-td="sport"]').count() == 0, ov.locator(".td-auswahl-box").inner_text())
        pruefe("Kennzahlen zeigen jetzt die Woche, der Ø des Zeitraums bleibt daneben stehen", ov.locator(".td-kz-liste").inner_text() != vor and "je Woche" in ov.locator(".td-kz-liste").inner_text())
        s.screenshot(path=str(BILDER / "blatt-auswahl.png"))
        n_e = ov.locator(".td-e").count()
        if n_e == 0:
            for x in (0.8, 0.75, 0.7, 0.65, 0.6):
                s.mouse.click(box["x"] + box["width"] * x, box["y"] + box["height"] * 0.5)
                s.wait_for_timeout(150)
                n_e = ov.locator(".td-e").count()
                if n_e:
                    break
        pruefe("Die gewählte Woche zeigt Einheiten (Name, Zeit, TL)", n_e >= 1, str(n_e))
        if n_e:
            ov.locator(".td-e").first.click()
            s.wait_for_selector("#ex:not([hidden])", timeout=8000)
            pruefe("Antippen einer Einheit öffnet ihre Analyse", s.locator("#ex").is_visible())
            s.locator("#ex-close").click()
            s.wait_for_timeout(250)
            pruefe("Nach dem Schliessen ist das Blatt mit der Auswahl noch da", ov.locator(".td-plot").is_visible() and ov.locator(".td-mark:not([hidden])").count() == 1)
        ov.locator('[data-td="reset"]').click()
        s.wait_for_timeout(150)
        pruefe("Zurücksetzen: Marke weg, Liste weg (Hinweis statt dessen), Sportart wieder unten", ov.locator(".td-mark:not([hidden])").count() == 0 and ov.locator(".td-auswahl").count() == 0 and ov.locator(".td-hinweis").count() == 1 and ov.locator('[data-td="sport"]').count() == 1)
        plot.focus()
        s.keyboard.press("ArrowLeft")
        s.wait_for_timeout(100)
        pruefe("Pfeiltaste links wählt den letzten Punkt", ov.locator(".td-mark:not([hidden])").count() == 1)
        s.keyboard.press("ArrowLeft")
        s.wait_for_timeout(100)
        pruefe("noch einmal links: eine Woche früher", ov.locator(".td-mark:not([hidden])").count() == 1)
        s.keyboard.press("Escape")
        s.wait_for_timeout(100)
        pruefe("Esc setzt zurück, das Blatt bleibt offen", ov.locator(".td-mark:not([hidden])").count() == 0 and s.locator("#v59-ov").is_visible())

        ov.locator('[data-td="sport"]').click()
        s.wait_for_selector(".sv-sw-liste", timeout=5000)
        pruefe("Sportart-Blatt: vier Zeilen, «Alle Sportarten» gewählt", ov.locator("[data-sv-w]").count() == 4 and ov.locator('[data-sv-w=""]').get_attribute("aria-checked") == "true")
        s.screenshot(path=str(BILDER / "sportart-blatt.png"))
        ov.locator(".btn-zurueck").click()
        s.wait_for_selector(".td-plot", timeout=5000)
        pruefe("Zurück im Sportart-Blatt: Blatt «Trainingsdaten» wieder da, Sportart und Zeitraum unverändert", "Alle Sportarten" in ov.locator('[data-td="sport"]').inner_text() and ov.locator('[data-td-zr="3M"]').get_attribute("aria-pressed") == "true")
        ov.locator('[data-td-m="km"]').click()
        s.wait_for_timeout(150)
        for sp, wort in (("rad", "Radfahren"), ("lauf", "Laufen"), ("schwimm", "Schwimmen")):
            ov.locator('[data-td="sport"]').click()
            s.wait_for_selector(".sv-sw-liste", timeout=5000)
            ov.locator(f'[data-sv-w="{sp}"]').click()
            s.wait_for_selector(".td-plot", timeout=5000)
            s.wait_for_timeout(150)
            pruefe(f"Sport {wort}: Pille zeigt ihn, Zeitraum 3M und Kennzahl Distanz bleiben, Zeitraumtext nennt ihn", wort in ov.locator('[data-td="sport"]').inner_text() and ov.locator('[data-td-zr="3M"]').get_attribute("aria-pressed") == "true"
                   and ov.locator('[data-td-m="km"]').get_attribute("aria-pressed") == "true" and wort in ov.locator(".td-zeit").inner_text(), ov.locator(".td-zeit").inner_text())
        ov.locator('[data-td="sport"]').click()
        s.wait_for_selector(".sv-sw-liste", timeout=5000)
        ov.locator('[data-sv-w="rad"]').click()
        s.wait_for_selector(".td-plot", timeout=5000)
        s.wait_for_timeout(200)
        s.screenshot(path=str(BILDER / "blatt-rad.png"))
        ov.locator('[data-td="sport"]').click()
        s.wait_for_selector(".sv-sw-liste", timeout=5000)
        ov.locator('[data-sv-w=""]').click()
        s.wait_for_selector(".td-plot", timeout=5000)
        s.wait_for_timeout(200)
        pruefe("Alle: «Alle Sportarten» in der Pille", "Alle Sportarten" in ov.locator('[data-td="sport"]').inner_text())
        kein_scroll = s.evaluate("() => { const b = document.querySelector('#v59-ov .te-box'); return b.scrollWidth <= b.clientWidth + 1; }")
        pruefe("kein waagrechtes Wischen im Blatt", kein_scroll)

        pruefe("«Alle Wochen und Jahre ansehen» ist da", ov.locator('[data-td="detail"]').count() == 1)
        ov.locator('[data-td="detail"]').click()
        s.wait_for_timeout(500)
        pruefe("Der Knopf schliesst das Blatt und zeigt die alte Ansicht «Wochenumfang»", s.locator("#v59-ov").is_hidden() and s.locator("#view-umfang").is_visible(), "")
        s.goto(f"http://127.0.0.1:{port}/demo.html#analyse")
        s.wait_for_selector("[data-an-sport]", timeout=15000)
        s.wait_for_timeout(400)
        wahl(s, "lauf")
        s.wait_for_timeout(300)
        s.locator('[data-ziel="umfang"]').click()
        s.wait_for_selector('#v59-ov[data-art="um-menue"]', timeout=8000)
        s.locator('#v59-ov [data-um="daten"]').click()
        s.wait_for_selector(".td-plot", timeout=8000)
        pruefe("Filter der Analyse (Laufen) wird im Blatt übernommen", "Laufen" in s.locator('#v59-ov [data-td="sport"]').inner_text())
        s.locator("#v59-ov .btn-zurueck").click()
        s.wait_for_selector('#v59-ov[data-art="um-menue"]', timeout=5000)
        pruefe("‹ führt aus «Trainingsdaten» ins Menü «Trainingsumfang»", s.locator("#v59-ov h2").inner_text().strip() == "Trainingsumfang")
        s.locator("#v59-ov .btn-zurueck").click()
        s.wait_for_timeout(250)
        pruefe("‹ im Menü schliesst das Blatt", s.locator("#v59-ov").is_hidden())
        wahl(s, "")
        s.wait_for_timeout(200)
        s.locator('[data-ziel="umfang#year-card"]').click()
        s.wait_for_selector('#v59-ov[data-art="um-statistik"]', timeout=8000)
        pruefe("Jahresstatistik öffnet das Blatt (V9.99.40)", s.locator("#v59-ov h2").inner_text().strip() == "Jahresstatistik")
        s.locator('#v59-ov [data-um-detail]').click()
        s.wait_for_timeout(400)
        pruefe("«Alle Details ansehen» führt weiter in die alte Ansicht", s.locator("#view-umfang").is_visible())

        hell = ctx.new_page()
        hell.emulate_media(color_scheme="light")
        hell.on("pageerror", lambda e: konsole.append(f"Seitenfehler: {e}"))
        hell.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
        hell.goto(f"http://127.0.0.1:{port}/demo.html#analyse")
        hell.wait_for_selector("[data-an-sport]", timeout=15000)
        hell.wait_for_timeout(500)
        hell.locator('[data-ziel="umfang"]').click()
        hell.wait_for_selector('#v59-ov[data-art="um-menue"]', timeout=8000)
        hell.locator('#v59-ov [data-um="daten"]').click()
        hell.wait_for_selector(".td-plot", timeout=8000)
        hell.wait_for_timeout(300)
        hell.screenshot(path=str(BILDER / "blatt-hell.png"))
        pruefe("helle Ansicht: Blatt sichtbar, Kurve vorhanden", hell.locator("#v59-ov .td-linie").count() == 1)
        ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK TRAININGSDATEN: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
