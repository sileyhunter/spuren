"""Durchklick-Test Ergebnisliste (V9.99.19, ergebnis-liste-1.0): Chrome headless gegen demo.html (iPhone-Format, erfundene Daten).

Aufruf im Repository: python3 -I tools/durchklick_ergebnis.py [Ordner für Bilder]
Geprüft wird: (1) Kalender → Bearbeiten → Griff einer Einheit (Tastatur) → Tag wählen: Blatt «Training verschoben» mit Änderungen alt → neu, «Verwerfen» nimmt den Schritt zurück,
«Akzeptieren» behält ihn. (2) Ausserhalb des Bearbeitens: Einheit → Datum → Tag wählen: dasselbe Blatt, «Verwerfen» stellt die gespeicherte Woche wieder her, die Meldung kommt
unten am Bildschirm. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_ergebnis")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

# Zustand der Demo als Text (Tag: Titel/Dauer, …) für diese und die nächste Woche – vorher und nach «Verwerfen» muss er gleich sein.
# Zwei Wochen, weil der Test eine Einheit nach heute verschiebt: am Sonntag liegt sie schon in der nächsten Woche (sonst sähe «gespeichert» wie «unverändert» aus).
STAND = """() => { const mo = window.V78.montag(new Date().toLocaleDateString('sv-SE')), d = new Date(mo + 'T12:00:00'); d.setDate(d.getDate() + 7);
  const mo2 = d.toLocaleDateString('sv-SE'), z = (m) => window.V66UI.stand(m).liste.map((x) => [x.date, x.titel, x.dauer]);
  return JSON.stringify([z(mo), z(mo2)]); }"""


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
        s.goto(f"http://127.0.0.1:{port}/demo.html#kalender")
        s.wait_for_selector("#kal-bearb", state="visible", timeout=15000)
        s.wait_for_timeout(1000)
        vor = s.evaluate(STAND)

        # (1) Bearbeiten-Modus: Griff per Tastatur (Klick ohne Maus), Tag wählen
        s.click("#kal-bearb")
        s.wait_for_selector("[data-k4anp]", timeout=8000)
        s.evaluate("""() => { const h = new Date().toLocaleDateString('sv-SE');
          const z = Array.from(document.querySelectorAll('.k4-e-ed')).find((r) => r.dataset.k4d > h && r.querySelector('[data-k4zieh]'));
          z.querySelector('[data-k4zieh]').click(); }""")
        s.wait_for_selector("[data-k4nach]", timeout=8000)
        s.locator("[data-k4nach]").first.click()
        s.wait_for_selector("#v59-ov .co-bild, .k4-erg-l", timeout=8000)
        titel = s.locator("#v59-ov-h").inner_text()
        pruefe("Bearbeiten: Blatt «Training verschoben»", titel == "Training verschoben", titel)
        pruefe("Bearbeiten: Änderungen als Bild (Symbol, Titel, Tag, Profil), Abschnitt «Geändert», Tag-Pfeil in Grün, kein Text alt → neu",
               s.locator("#v59-ov .co-bild .co-z").count() >= 1 and s.locator("#v59-ov .co-h").first.inner_text().strip() in ("Geändert", "Getauscht", "Hinzugefügt", "Entfällt", "Trainings geändert:", "Trainings getauscht:", "Trainings hinzugefügt:", "Trainings entfallen:")
               and s.locator("#v59-ov .co-z .mo-sp svg").count() >= 1 and s.locator("#v59-ov .co-gruen").count() >= 1 and s.locator(".k4-erg-z").count() == 0,
               s.locator("#v59-ov").inner_text()[:300])
        pruefe("Bearbeiten: Profil-Bild je Einheit", s.locator("#v59-ov .co-zb svg").count() >= 1)
        pruefe("Bearbeiten: Hinweis ✓", "gilt erst mit ✓" in s.locator(".k4-erg-f").locator("xpath=preceding-sibling::p[1]").inner_text())
        s.screenshot(path=str(BILDER / "bearbeiten.png"))
        s.click("[data-k4ev]")
        s.wait_for_timeout(500)
        pruefe("Bearbeiten: Verwerfen, Meldung", s.locator("#kal-meldung").inner_text().startswith("Änderung verworfen"), s.locator("#kal-meldung").inner_text())
        s.evaluate("""() => { const h = new Date().toLocaleDateString('sv-SE');
          const z = Array.from(document.querySelectorAll('.k4-e-ed')).find((r) => r.dataset.k4d > h && r.querySelector('[data-k4zieh]'));
          z.querySelector('[data-k4zieh]').click(); }""")
        s.wait_for_selector("[data-k4nach]", timeout=8000)
        s.locator("[data-k4nach]").first.click()
        s.wait_for_selector("[data-k4ea]", timeout=8000)
        s.click("[data-k4ea]")
        s.wait_for_timeout(400)
        pruefe("Bearbeiten: Akzeptieren schliesst, Bearbeiten bleibt", s.locator("#v59-ov .co-bild").count() == 0 and s.locator(".k4-erg-l").count() == 0 and s.locator("[data-k4eok]").count() == 1)
        s.click("[data-k4ex]")          # ✕ verwerfen (nachfragen)
        s.wait_for_selector("[data-k4weg]", timeout=5000)
        s.click("[data-k4weg]")
        s.wait_for_timeout(600)
        pruefe("Bearbeiten beendet, Woche wie vorher", s.evaluate(STAND) == vor)

        # (2) direkt: Einheit → Datum → Tag
        s.evaluate("""() => { const h = new Date().toLocaleDateString('sv-SE');
          const b = Array.from(document.querySelectorAll('button[data-k4e]')).find((x) => x.dataset.k4d > h); b.click(); }""")
        s.wait_for_selector("[data-v73=datum]", timeout=8000)
        s.click("[data-v73=datum]")
        s.wait_for_selector("[data-v73d]:not([disabled])", timeout=8000)
        s.locator("[data-v73d]:not([disabled])").first.click()
        s.wait_for_selector("#v59-ov .co-bild, .k4-erg-l", timeout=8000)
        titel = s.locator("#v59-ov-h").inner_text()
        pruefe("direkt: Blatt «Training verschoben»", titel == "Training verschoben", titel)
        pruefe("direkt: Hinweis «gespeichert»", "gespeichert" in s.locator("#v59-ov-h").locator("xpath=following::p[contains(@class,'hint')][1]").inner_text())
        nach = s.evaluate(STAND)
        pruefe("direkt: die Änderung ist gespeichert (Woche anders)", nach != vor)
        s.screenshot(path=str(BILDER / "direkt.png"))
        s.click("[data-k4ev]")
        s.wait_for_timeout(800)
        pruefe("direkt: Verwerfen stellt die Woche wieder her", s.evaluate(STAND) == vor, s.evaluate(STAND))
        pruefe("direkt: Meldung unten", "Änderung verworfen" in (s.locator("#pe-toast").inner_text() if s.locator("#pe-toast").count() else s.locator("#kal-meldung").inner_text()))
        ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK ERGEBNIS: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
