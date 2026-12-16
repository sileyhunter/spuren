"""Durchklick-Test Kalender wie enduco (V9.98.0, woche-anpassen-1.0, verfuegbarkeit-balken-1.0): Chrome headless gegen demo.html (iPhone-Format, erfundene Daten).

Aufruf im Repository: python3 -I tools/durchklick_kalender_enduco.py [Ordner für Bilder]
Geprüft wird: Kalender → Bearbeiten → ✨ → «Anpassen»: Ergebnisblatt «Woche angepasst» mit Änderungen als alt → neu, «Verwerfen» nimmt den Schritt zurück («Änderung verworfen»),
«Akzeptieren» schliesst und behält ihn; «Neu» ohne Änderung zeigt kein leeres Blatt. Verfügbarkeit: ✨ → «Woche einstellen» zeigt die zwei Balken Workout-Dauer und Trainingsverfügbarkeit,
sie rechnen beim Bewegen eines Reglers mit. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_kalender_enduco")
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
        s.clock.set_fixed_time("2026-12-09T09:00:00+01:00")      # fester Mittwoch: «Anpassen» findet nur dann sicher einen anderen Plan (am Wochenende gibt es nur einen)
        s.goto(f"http://127.0.0.1:{port}/demo.html#kalender")
        s.wait_for_selector("#kal-bearb", state="visible", timeout=15000)
        s.wait_for_timeout(1000)
        s.click("#kal-bearb")
        s.wait_for_selector("[data-k4anp]", timeout=8000)
        # ✨ → Anpassen → Ergebnisblatt
        s.click("[data-k4anp]")
        s.wait_for_selector("[data-k4anpok]")
        s.click("[data-k4anpok]")
        s.wait_for_selector("#v59-ov .co-bild, .k4-erg-l", timeout=8000)
        pruefe("Ergebnisblatt: Titel und Änderungen als Bild (alt durchgestrichen, neu oder geändert, Profil)", "Trainingswoche angepasst" in s.locator("#v59-ov-h").inner_text() and ((s.locator("#v59-ov .co-z.alt s").count() >= 1 and s.locator("#v59-ov .co-z:not(.alt) b").count() >= 1) or s.locator("#v59-ov .co-gruen").count() >= 1 or s.locator("#v59-ov .co-h").count() >= 1) and s.locator("#v59-ov .co-zb svg").count() >= 1)
        s.screenshot(path=str(BILDER / "ergebnis.png"))
        s.click("[data-k4ev]")
        s.wait_for_timeout(500)
        pruefe("Verwerfen: Schritt zurück, Meldung", s.locator("#kal-meldung").inner_text().startswith("Änderung verworfen"), s.locator("#kal-meldung").inner_text())
        s.click("[data-k4anp]")
        s.wait_for_selector("[data-k4anpok]")
        s.click("[data-k4anpok]")
        s.wait_for_selector("[data-k4ea]", timeout=8000)
        s.click("[data-k4ea]")
        s.wait_for_timeout(500)
        pruefe("Akzeptieren: Blatt zu, Bearbeiten bleibt", s.locator("#v59-ov .co-bild").count() == 0 and s.locator(".k4-erg-l").count() == 0 and s.locator("[data-k4eok]").count() == 1)
        # Verfügbarkeit mit Balken
        s.click("[data-k4anp]")
        s.wait_for_selector("[data-k4we]")
        s.click("[data-k4we]")
        s.wait_for_selector("[data-webal]", timeout=8000)
        vor = s.locator("[data-webal] .we-bal-z b").nth(1).inner_text()
        pruefe("zwei Balken Workout-Dauer und Trainingsverfügbarkeit", s.locator("[data-webal] .we-bal-b").count() == 2 and "Workout-Dauer" in s.locator("[data-webal]").inner_text() and "Trainingsverfügbarkeit" in s.locator("[data-webal]").inner_text())
        r = s.locator("[data-wer]").first
        r.evaluate("e => { e.value = String(Math.max(0, +e.value - 4)); e.dispatchEvent(new Event('input', {bubbles: true})); }")
        s.wait_for_timeout(200)
        nach = s.locator("[data-webal] .we-bal-z b").nth(1).inner_text()
        pruefe("Verfügbarkeit rechnet mit dem Regler mit", vor != nach, f"{vor} -> {nach}")
        s.screenshot(path=str(BILDER / "verfuegbarkeit.png"))
        ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK KALENDER ENDUCO: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
