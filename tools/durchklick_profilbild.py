"""Durchklick-Test Profilbild und Tageswechsel (V9.90.1, profilbild-1.0, tageswechsel-1.0): Chrome headless gegen demo.html (iPhone-Format, erfundene Daten).

Aufruf im Repository: python3 -I tools/durchklick_profilbild.py [Ordner für Bilder]
Geprüft wird: Profil oben rechts → Kreis mit «Foto wählen» → ein (erzeugtes) Querformat-Bild wird quadratisch auf 256 px verkleinert, als JPEG nur im Gerät (localStorage) gespeichert, Kreis und
Knopf oben rechts zeigen das Foto, nach dem Neuladen bleibt es; «Entfernen» stellt das Symbol wieder her; eine Textdatei statt eines Bildes ergibt eine Fehlermeldung und ändert nichts.
Tageswechsel: Uhr auf 23:58 gestellt, Seite geladen; nach 5 Minuten (neuer Tag) lädt die Seite von selbst neu; am selben Tag nicht. Gerüst wie tools/durchklick_heute.py. Fehler: Exit-Code 1."""
import datetime as dt
import importlib.util
import io
import pathlib
import socketserver
import sys
import threading

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_profilbild")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG


def testbild(pfad, breit=(900, 400)):
    """Querformat: linke Hälfte rot, rechte blau – nach dem mittigen Quadrat bleibt ein Rot-Blau-Bild."""
    im = Image.new("RGB", breit, (200, 30, 30))
    for x in range(breit[0] // 2, breit[0]):
        for y in range(breit[1]):
            im.putpixel((x, y), (30, 30, 200))
    im.save(pfad, "JPEG")


def main():
    fehler, schritte = [], []

    def pruefe(name, ok, info=""):
        schritte.append(name)
        if not ok:
            fehler.append(f"{name} {info}".strip())

    jpg, txt = BILDER / "test.jpg", BILDER / "keinbild.txt"
    testbild(jpg)
    txt.write_text("das ist kein Bild")
    srv = socketserver.TCPServer(("127.0.0.1", 0), Still)
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    konsole = []
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"], headless=True)

        def neue_seite(zeit=None, ctx=None):
            if ctx is None:
                ctx = br.new_context(viewport={"width": 390, "height": 844}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH")
                if zeit:
                    ctx.clock.install(time=zeit)
            seite = ctx.new_page()
            seite.on("console", lambda m: konsole.append(m.text) if m.type == "error" and "ERR_FAILED" not in m.text and "Failed to load resource" not in m.text else None)
            seite.on("pageerror", lambda e: konsole.append(f"Seitenfehler: {e}"))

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

            seite.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
            seite.goto(f"http://127.0.0.1:{port}/demo.html")
            seite.wait_for_selector("#map canvas", state="attached", timeout=15000)
            seite.wait_for_timeout(600)
            return ctx, seite

        # ---- Profilbild ----
        ctx, s = neue_seite()
        pruefe("Leiste: ohne Foto das Symbol", s.locator("#nav-profil-kreis svg").count() == 1 and s.locator("#nav-profil-kreis img").count() == 0)
        s.locator("#nav-profil").click()
        s.wait_for_selector("#profil-seite .pf-av-b", timeout=8000)
        s.locator("#profil-seite .pf-av-b").click()      # V9.99.44: Kreis antippen öffnet das Blatt «Profil»
        s.wait_for_selector("#es-av-in", state="attached", timeout=8000)
        pruefe("Profil: Knopf «Foto wählen», noch kein «Entfernen»", s.locator("[data-pb=wahl]").inner_text().strip() == "Foto wählen" and s.locator("[data-pb=weg]").count() == 0)
        s.screenshot(path=str(BILDER / "profil-ohne-foto.png"))
        s.set_input_files("#es-av-in", str(txt))
        s.wait_for_function("document.getElementById('es-av-msg').textContent.length > 0 && !/verkleinert/.test(document.getElementById('es-av-msg').textContent)", timeout=8000)
        pruefe("Textdatei: Fehlermeldung, nichts gespeichert", "kein Bild" in s.locator("#es-av-msg").inner_text() and s.evaluate("localStorage.getItem('demo.sf.profilbild')") is None, s.locator("#es-av-msg").inner_text())
        s.set_input_files("#es-av-in", str(jpg))
        s.wait_for_function("!!localStorage.getItem('demo.sf.profilbild')", timeout=8000)
        url = s.evaluate("localStorage.getItem('demo.sf.profilbild')")
        pruefe("gespeichert als JPEG, klein (< 60 kB)", url.startswith("data:image/jpeg;base64,") and len(url) < 80000, str(len(url)))
        import base64
        b = Image.open(io.BytesIO(base64.b64decode(url.split(",", 1)[1]))).convert("RGB")
        pruefe("256 × 256 px, quadratisch zugeschnitten (links rot, rechts blau)", b.size == (256, 256) and b.getpixel((20, 128))[0] > 150 and b.getpixel((236, 128))[2] > 150, str(b.size))
        pruefe("Kreis im Blatt zeigt das Foto, Knopf heisst «Foto ändern», «Entfernen» da", s.locator("#es-av img").count() == 1 and s.locator("[data-pb=wahl]").inner_text().strip() == "Foto ändern" and s.locator("[data-pb=weg]").count() == 1)
        pruefe("Kreis in der Leiste zeigt das Foto", s.locator("#nav-profil-kreis img.kopf-foto").count() == 1)
        s.screenshot(path=str(BILDER / "profil-mit-foto.png"))
        s.reload()
        s.wait_for_selector("#map canvas", state="attached", timeout=15000)
        s.wait_for_timeout(500)
        pruefe("nach dem Neuladen noch da", s.locator("#nav-profil-kreis img.kopf-foto").count() == 1)
        s.locator("#nav-profil").click()
        s.wait_for_selector("#profil-seite .pf-av-b", timeout=8000)
        s.locator("#profil-seite .pf-av-b").click()
        s.wait_for_selector("[data-pb=weg]", timeout=8000)
        s.locator("[data-pb=weg]").click()
        pruefe("Entfernen: Symbol zurück, nichts gespeichert", s.locator("#nav-profil-kreis svg").count() == 1 and s.locator("#nav-profil-kreis img").count() == 0 and s.evaluate("localStorage.getItem('demo.sf.profilbild')") is None)
        ctx.close()

        # ---- Tageswechsel ----
        ctx, s = neue_seite(dt.datetime(2026, 12, 7, 23, 58))
        s.evaluate("window.__marke = 1")
        s.clock.run_for(2 * 60 * 1000 - 1000)      # 23:59:59 – gleicher Tag
        s.wait_for_timeout(300)
        pruefe("am selben Tag lädt die Seite nicht neu", s.evaluate("window.__marke") == 1)
        s.clock.run_for(5 * 60 * 1000)             # 00:05 – neuer Tag, Prüfung alle 5 Minuten
        s.wait_for_timeout(1500)
        try:
            s.wait_for_selector("#map canvas", state="attached", timeout=15000)
        except Exception:
            pass
        pruefe("nach Mitternacht lädt die Seite von selbst neu", s.evaluate("window.__marke") is None)
        ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK PROFILBILD: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
