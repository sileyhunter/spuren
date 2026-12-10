"""Durchklick-Test Check-in mit Reglern (V9.99.2, checkin-regler-1.0): Chrome headless gegen demo.html (iPhone-Format dunkel, erfundene Daten).

Aufruf im Repository: python3 -I tools/durchklick_checkin.py [Ordner für Bilder]
Geprüft wird: Home → «Check-in» → Blatt mit fünf Reglern, alle auf «durchschnittlich»; ein Regler wird mit der Maus gezogen (Wort und Farbe ändern sich, Wert 1–7),
ein zweiter per Tastatur; «Weiter» → Seite mit Schmerzen, krank/verletzt und Notiz; «Zurück» behält die Reglerwerte; «Speichern» legt den Eintrag ab (befinden-2.1, Stufen 1–7, Datum heute),
Home zeigt «Check-in erledigt»; «Ändern» öffnet die Regler mit den gespeicherten Werten. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_checkin")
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
        ctx = br.new_context(viewport={"width": 390, "height": 844}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", has_touch=False)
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
        s.goto(f"http://127.0.0.1:{port}/demo.html")
        s.wait_for_selector("#map canvas", state="attached", timeout=15000)
        s.wait_for_timeout(600)
        s.evaluate("localStorage.removeItem('demo.sf.ci.aus'); localStorage.removeItem('sf.ci.aus')")
        s.locator('[data-ci="blatt"]').first.click()
        s.wait_for_selector(".ci-range", timeout=8000)
        R = s.locator(".ci-range")
        pruefe("fünf Regler, alle auf «durchschnittlich» (4)", R.count() == 5 and all(R.nth(i).input_value() == "4" for i in range(5)) and s.locator(".ci-r-frage .ci-wert").first.inner_text().strip() == "durchschnittlich")
        pruefe("kein Speichern auf Seite 1, dafür «Weiter»", s.locator('[data-ci="speichern"]').count() == 0 and s.locator('[data-ci="weiter"]').count() == 1)
        s.screenshot(path=str(BILDER / "regler-start.png"))
        # Maus: ersten Regler ganz nach links ziehen
        box = R.nth(0).bounding_box()
        s.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
        s.mouse.down()
        s.mouse.move(box["x"] + 2, box["y"] + box["height"] / 2, steps=8)
        s.mouse.up()
        s.wait_for_timeout(200)
        pruefe("Maus: Regler 1 ganz links = Stufe 1, Wort «sehr erholsam», Farbe Türkis", R.nth(0).input_value() == "1" and s.locator(".ci-r-frage .ci-wert").first.inner_text().strip() == "sehr erholsam"
               and "--c7-1" in (s.locator(".ci-reg").first.get_attribute("style") or ""), R.nth(0).input_value() + " " + s.locator(".ci-r-frage .ci-wert").first.inner_text())
        # Tastatur: Regler 2 dreimal nach rechts = 7
        R.nth(1).focus()
        for _ in range(3):
            s.keyboard.press("ArrowRight")
        pruefe("Tastatur: Regler 2 steht auf Stufe 7, Wort «sehr wenig»", R.nth(1).input_value() == "7" and "sehr wenig" in s.locator(".ci-r-frage .ci-wert").nth(1).inner_text(), R.nth(1).input_value())
        s.screenshot(path=str(BILDER / "regler-gezogen.png"))
        s.locator('[data-ci="weiter"]').click()
        s.wait_for_selector('[data-sz]', timeout=5000)
        pruefe("Seite 2: Schmerzen, krank/verletzt, Notiz, «Speichern» und Zurück", s.locator('[data-ci="krank"]').count() == 1 and s.locator(".ci-n").count() == 1 and s.locator('[data-ci="speichern"]').count() == 1 and s.locator('[data-ci="zurueck"]').count() == 1)
        s.screenshot(path=str(BILDER / "seite-2.png"))
        s.locator('[data-ci="zurueck"]').click()
        s.wait_for_selector(".ci-range", timeout=5000)
        pruefe("Zurück behält die Reglerwerte (1 und 7)", s.locator(".ci-range").nth(0).input_value() == "1" and s.locator(".ci-range").nth(1).input_value() == "7")
        s.locator('[data-ci="weiter"]').click()
        s.wait_for_selector('[data-ci="speichern"]', timeout=5000)
        s.locator('[data-sz="leicht"]').click()
        s.locator('[data-so="Knie"]').click()
        s.locator(".ci-n").fill("Testnotiz")
        s.locator('[data-ci="speichern"]').click()
        s.wait_for_function("document.querySelectorAll('.ci-range').length === 0", timeout=10000)
        s.wait_for_timeout(500)
        e = s.evaluate("(() => { const I = window.V5UI.Inbox; const d = new Date().toLocaleDateString('sv-SE'); const L = ((I && I.data && I.data.befinden) || []).filter((x) => x.date === d); return L.length ? L[L.length - 1] : null; })()")
        pruefe("Eintrag gespeichert: Stufen 1–7, schlaf 1, muede 7, Rest 4, Schmerz leicht (Knie), Notiz", bool(e) and e["schlaf"] == 1 and e["muede"] == 7 and e["muskel"] == 4 and e["stress"] == 4 and e.get("motivation") == 4
               and e.get("schmerz", {}).get("stufe") == "leicht" and e.get("notiz") == "Testnotiz" and e.get("skala") == 7, str(e))
        pruefe("Home: «Check-in erledigt»", "Check-in erledigt" in s.locator("#checkin").inner_text())
        s.locator('[data-ci="blatt"]').first.click()
        s.wait_for_selector(".ci-range", timeout=8000)
        pruefe("«Ändern»: Regler zeigen die gespeicherten Werte", s.locator(".ci-range").nth(0).input_value() == "1" and s.locator(".ci-range").nth(1).input_value() == "7" and s.locator(".ci-range").nth(2).input_value() == "4")
        ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK CHECK-IN: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
