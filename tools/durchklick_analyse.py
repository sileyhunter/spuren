"""Durchklick-Test Analyse mit Sportfilter (V9.99.0, analyse-filter-1.0): Chrome headless gegen demo.html (iPhone-Format, erfundene Daten).

Aufruf im Repository: python3 -I tools/durchklick_analyse.py [Ordner für Bilder]
Geprüft wird: Analyse zeigt oben «Alle · Rad · Laufen · Schwimmen»; «Rad» ändert Trainingsumfang und Intensitätsverteilung (Unterzeile «· Rad»), «Schwimmen» erklärt, dass es keine Pulszonen gibt,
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
        s.wait_for_selector("[data-v7sp]", timeout=15000)
        s.wait_for_timeout(600)
        pruefe("Filter mit vier Knöpfen, «Alle» gedrückt", s.locator("[data-v7sp]").count() == 4 and s.locator("[data-v7sp='']").get_attribute("aria-pressed") == "true")
        alle = s.locator(".v7-karte").first.inner_text()
        s.locator("[data-v7sp='rad']").click()
        s.wait_for_timeout(300)
        rad = s.locator(".v7-karte").first.inner_text()
        pruefe("Rad: Unterzeile «· Rad», nur Rad in der Legende, andere Zahlen", "Diese Woche · Rad" in rad and "Schwimmen" not in rad and rad != alle, rad[:80])
        pruefe("Intensitätsverteilung nennt Rad", "Rad · letzte 4 Wochen" in s.locator(".v7-karte").nth(1).inner_text())
        s.screenshot(path=str(BILDER / "analyse-rad.png"))
        s.locator("[data-v7sp='schwimm']").click()
        s.wait_for_timeout(300)
        pruefe("Schwimmen: keine Pulszonen erklärt", "keine Pulszonen" in s.locator(".v7-karte").nth(1).inner_text())
        s.reload()
        s.wait_for_selector("[data-v7sp]", timeout=15000)
        s.wait_for_timeout(500)
        pruefe("Auswahl bleibt nach dem Neuladen", s.locator("[data-v7sp='schwimm']").get_attribute("aria-pressed") == "true")
        s.locator("[data-v7sp='']").click()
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
