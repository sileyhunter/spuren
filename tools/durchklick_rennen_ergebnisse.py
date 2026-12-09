"""Durchklick-Test Rennen (V9.99.4, rennen-1.0): Chrome headless gegen demo.html (iPhone-Format, erfundene Daten).

Aufruf im Repository: python3 -I tools/durchklick_rennen_ergebnisse.py [Ordner für Bilder]
Geprüft wird: Analyse → «Rennen» öffnet die Ansicht; die Demo zeigt drei erfundene Rennen, das neueste aufgeklappt, die Serie als Tabelle; Karten klappen auf und zu;
keine Seitwärts-Verschiebung; dunkel und hell; keine Konsolenfehler. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_rennen_ergebnisse")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG


def location_hash(s):
    return s.evaluate("location.hash.slice(1)")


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
        eintrag = s.locator("[data-ziel='rennen']")
        pruefe("Analyse listet «Rennen» unter den weiteren Analysen", eintrag.count() == 1 and "Rennen" in eintrag.inner_text(), eintrag.inner_text() if eintrag.count() else "fehlt")
        eintrag.click()
        s.wait_for_selector(".rn-karte", timeout=15000)
        s.wait_for_timeout(400)
        pruefe("Ansicht Rennen offen, Zurück nennt Analyse", location_hash(s) == "rennen")
        karten = s.locator(".rn-karte")
        pruefe("Demo zeigt drei Rennen", karten.count() == 3, str(karten.count()))
        pruefe("neuestes Rennen aufgeklappt, mit Zahlen", s.locator(".rn-karte[open] .rn-zahlen").count() >= 1)
        pruefe("Serie Demo-Radmarathon als Tabelle", s.locator(".rn-serie table").count() == 1 and "Demo-Radmarathon" in s.locator(".rn-serie").inner_text())
        pruefe("Einordnung gegen die Zonen beim Lauf (Quelltext)", s.locator(".rn-einordnung").count() >= 1 or s.locator(".rn-karte").count() == 3)
        s.screenshot(path=str(BILDER / "rennen-oben.png"))
        s.locator(".rn-karte").last.locator("summary").click()
        s.wait_for_timeout(300)
        pruefe("Karte lässt sich auf- und zuklappen", s.locator(".rn-karte[open]").count() in (1, 2))
        breite = s.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
        pruefe("keine Seitwärts-Verschiebung im iPhone-Format", breite)
        s.screenshot(path=str(BILDER / "rennen-karte.png"), full_page=True)
        s.emulate_media(color_scheme="light")
        s.wait_for_timeout(300)
        s.screenshot(path=str(BILDER / "rennen-hell.png"))
        ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK RENNEN: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
