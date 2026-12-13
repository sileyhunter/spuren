"""Durchklick-Test Analyse mit Sportfilter (V9.99.0, analyse-filter-1.0): Chrome headless gegen demo.html (iPhone-Format, erfundene Daten).

Aufruf im Repository: python3 -I tools/durchklick_analyse.py [Ordner für Bilder]
Geprüft wird: Analyse zeigt neben dem Titel den Knopf «Alle Sportarten» (V9.99.13, vorher Chips «Alle · Rad · Laufen · Schwimmen»), «Training Status» und «Check-in» nebeneinander; «Rad» ändert Trainingsumfang und Intensitätsverteilung (Unterzeile «· Rad»), «Schwimmen» erklärt, dass es keine Pulszonen gibt,
die Auswahl bleibt nach dem Neuladen; «Alle» stellt den Anfang wieder her. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_analyse")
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
        ctx = br.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH")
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
        pruefe("Sportart: Knopf neben dem Titel «Alle Sportarten», keine Chip-Reihe mehr", s.locator("[data-an-sport]").count() == 1 and "Alle Sportarten" in s.locator("[data-an-sport]").inner_text() and s.locator(".v7-filter").count() == 0 and s.locator("#view-analyse .v7-kopf.top [data-an-sport]").count() == 1)
        s.locator("[data-an-sport]").click()
        s.wait_for_selector("[data-sv-w]", timeout=8000)
        pruefe("Auswahlblatt: vier Zeilen, «Alle Sportarten» gewählt", s.locator("[data-sv-w]").count() == 4 and s.locator("[data-sv-w='']").get_attribute("aria-checked") == "true")
        s.screenshot(path=str(BILDER / "analyse-sportwahl.png"))
        s.locator("#v59-ov .btn-zurueck").click()
        s.wait_for_function("document.querySelectorAll('[data-sv-w]').length === 0", timeout=8000)
        pruefe("Zurück im Auswahlblatt schliesst es, Auswahl bleibt «Alle»", "Alle Sportarten" in s.locator("[data-an-sport]").inner_text())
        paar = s.locator(".v7-kartenpaar > .v7-karte")
        pruefe("«Training Status» und «Check-in» nebeneinander (gleiche Zeile, zwei Karten)", paar.count() == 2 and abs(paar.nth(0).bounding_box()["y"] - paar.nth(1).bounding_box()["y"]) < 2 and paar.nth(1).bounding_box()["x"] > paar.nth(0).bounding_box()["x"] + paar.nth(0).bounding_box()["width"] - 1)
        pruefe("Paar steht direkt unter dem Trainingsumfang", s.evaluate("() => { const g = document.querySelector('.v7-gitter'); return g.children[0].dataset.ziel === 'umfang' && g.children[1].classList.contains('v7-kartenpaar'); }"))
        pruefe("Training Status: Stufenwort, Band mit vier Stufen und Marke, Wert", paar.nth(0).locator(".v7-k-wort").count() == 1 and paar.nth(0).locator(".v7-band i").count() == 4 and paar.nth(0).locator(".v7-band b").count() == 1 and paar.nth(0).locator(".v7-k-gross").count() == 1)
        pruefe("Check-in: Wort «Normal», «Erhöht» oder «keine Daten»", any(w in paar.nth(1).inner_text().lower() for w in ("normal", "erhöht", "keine daten")))
        s.screenshot(path=str(BILDER / "analyse-paar.png"))
        paar.nth(1).click()
        s.wait_for_selector("#v59-ov .cu-karte, #v59-ov .cu-gross", timeout=8000)
        pruefe("Kachel «Check-in» öffnet die Übersicht", s.locator("#v59-ov h2").inner_text().strip() == "Check-in")
        s.locator("#v59-ov .btn-zurueck").click()
        s.wait_for_timeout(300)
        alle = s.locator(".v7-karte").first.inner_text()
        lk = s.locator('.v7-karte[data-ziel="laktat"]')
        pruefe("Laktat-Karte (Alle): zwei Kurven, Zeilen «Rad · Stufentest vom …» und «Laufen · Stufentest vom …»", lk.locator(".ag-svg").count() == 2 and "Rad · Stufentest vom" in lk.inner_text() and "Laufen · Stufentest vom" in lk.inner_text(), lk.inner_text()[:120])
        pruefe("Laktat-Karte (Alle): Zahlen für Rad und Laufen", lk.locator(".v7-lt b").count() == 4)
        wahl(s, "rad")
        s.wait_for_timeout(300)
        rad = s.locator(".v7-karte").first.inner_text()
        pruefe("Rad: Unterzeile «· Rad», nur Rad in der Legende, andere Zahlen", "Diese Woche · Rad" in rad and "Schwimmen" not in rad and rad != alle, rad[:80])
        pruefe("Intensitätsverteilung nennt Rad", "Rad · letzte 4 Wochen" in s.locator('.v7-karte[data-ziel="intensitaet"]').inner_text())
        lk = s.locator('.v7-karte[data-ziel="laktat"]')
        pruefe("Laktat-Karte (Rad): eine Kurve, nur Rad, keine Laufen-Zeile", lk.locator(".ag-svg").count() == 1 and "Rad · Stufentest vom" in lk.inner_text() and "Laufen" not in lk.inner_text() and lk.locator(".v7-lt b").count() == 2, lk.inner_text()[:120])
        s.screenshot(path=str(BILDER / "analyse-rad.png"))
        wahl(s, "lauf")
        s.wait_for_timeout(300)
        lk = s.locator('.v7-karte[data-ziel="laktat"]')
        pruefe("Laktat-Karte (Laufen): eine Kurve, nur Laufen, keine Rad-Zeile", lk.locator(".ag-svg").count() == 1 and "Laufen · Stufentest vom" in lk.inner_text() and "Rad ·" not in lk.inner_text() and lk.locator(".v7-lt b").count() == 2, lk.inner_text()[:120])
        s.screenshot(path=str(BILDER / "analyse-lauf.png"))
        wahl(s, "schwimm")
        s.wait_for_timeout(300)
        pruefe("Schwimmen: keine Pulszonen erklärt", "keine Pulszonen" in s.locator('.v7-karte[data-ziel="intensitaet"]').inner_text())
        s.reload()
        s.wait_for_selector("[data-an-sport]", timeout=15000)
        s.wait_for_timeout(500)
        pruefe("Auswahl bleibt nach dem Neuladen", "Schwimmen" in s.locator("[data-an-sport]").inner_text())
        wahl(s, "")
        s.wait_for_timeout(300)
        pruefe("Alle: wie am Anfang", s.locator(".v7-karte").first.inner_text() == alle)
        ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK ANALYSE: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
