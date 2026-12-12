"""Durchklick-Test Profil-Blätter (V9.99.45, profil-blaetter-1.0): Chrome headless gegen demo.html (iPhone-Format, erfundene Daten).

Aufruf im Repository: python3 -I tools/durchklick_profil_blaetter.py [Ordner für Bilder]
Geprüft wird: Profil → «Intensitätszonen» öffnet ein Blatt (Sportart und Messgrösse wählen, fünf Zonen, «Anpassen» führt zur bisherigen Seite, Zurück schliesst); «Trainingsmetriken» öffnet ein Blatt mit Körpergewicht, Herzfrequenz (Unterblatt) und Laktat und Schwellen; keine FTP-Eingabe. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_profil_blaetter")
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
        s.goto(f"http://127.0.0.1:{port}/demo.html#plan")
        s.wait_for_selector("#leiste", state="visible", timeout=15000)
        s.wait_for_timeout(800)

        def profil():
            s.click('#leiste [data-gruppe="profil"]')
            s.wait_for_selector("#profil-seite [data-esz]", timeout=8000)

        def titel():
            return s.inner_text("#v59-ov h2").strip()

        def blatt_zu():
            s.click("#v59-ov .btn-zurueck")
            s.wait_for_timeout(300)

        def sichtbare_ansicht():
            return s.evaluate("() => { const v = document.querySelector('section.view:not([hidden])'); return v ? v.id : ''; }")

        profil()
        # ---- Intensitätszonen
        s.click('#profil-seite [data-esz="laktat#zc-card"]')
        s.wait_for_selector("#v59-ov .la-zk", timeout=8000)
        pruefe("Zonen: Blatt «Intensitätszonen»", titel() == "Intensitätszonen", titel())
        pruefe("Zonen: Sportart wählbar (Rad, Laufen)", s.locator("#v59-ov [data-la-sp]").all_inner_texts() == ["Rad", "Laufen"], str(s.locator("#v59-ov [data-la-sp]").all_inner_texts()))
        pruefe("Zonen: Rad ist gewählt, Messgrösse Puls oder Leistung", s.get_attribute('#v59-ov [data-la-sp="rad"]', "aria-pressed") == "true" and s.locator("#v59-ov [data-la-zm]").count() == 2)
        pruefe("Zonen: fünf Zonenzeilen und ein Balken", s.locator("#v59-ov .la-zk").count() == 5 and s.locator("#v59-ov .ab-zb").count() == 1)
        pruefe("Zonen: Hinweis zur Freigabe", "nie automatisch" in s.inner_text("#v59-ov"))
        pruefe("Zonen: Knopf «Anpassen» im Fuss", s.locator("#v59-ov .blatt-fuss .btn.primary").inner_text().strip() == "Anpassen")
        s.click('#v59-ov [data-la-zm="puls"]')
        s.wait_for_timeout(200)
        pruefe("Zonen Puls: Eckwerte Ruhepuls, LT1, LT2 unter dem Balken", all(x in s.inner_text("#v59-ov .la-eck") for x in ("Ruhepuls", "LT1", "LT2")), s.inner_text("#v59-ov"))
        s.screenshot(path=str(BILDER / "zonen-rad-puls.png"))
        s.click('#v59-ov [data-la-sp="lauf"]')
        s.wait_for_timeout(200)
        pruefe("Zonen Laufen: Titel bleibt, Laufen gewählt, fünf Zonen", titel() == "Intensitätszonen" and s.get_attribute('#v59-ov [data-la-sp="lauf"]', "aria-pressed") == "true" and s.locator("#v59-ov .la-zk").count() == 5)
        s.click('#v59-ov [data-la-zm="pace"]')
        s.wait_for_timeout(200)
        pruefe("Zonen Laufen Pace: Zeilen mit /km", "/km" in s.inner_text("#v59-ov .td-kz-liste"), s.inner_text("#v59-ov .td-kz-liste")[:120])
        s.screenshot(path=str(BILDER / "zonen-lauf-pace.png"))
        s.click('#v59-ov [data-la="profil"]')
        s.wait_for_selector("#v59-ov .la-dl", timeout=5000)
        pruefe("Zonen: «Zonen vom …» öffnet das Profil-Blatt, Zurück führt zu den Zonen", "Zonen vom" in titel())
        blatt_zu()
        s.wait_for_selector("#v59-ov .la-zk", timeout=5000)
        pruefe("Zonen: wieder im Blatt «Intensitätszonen»", titel() == "Intensitätszonen")
        s.click("#v59-ov .blatt-fuss .btn.primary")
        s.wait_for_timeout(600)
        pruefe("Anpassen: Blatt zu, bisherige Seite «Laktat» offen", s.locator("#v59-ov .la-zk").count() == 0 and sichtbare_ansicht() == "view-laktat", sichtbare_ansicht())
        profil()
        s.click('#profil-seite [data-esz="laktat#zc-card"]')
        s.wait_for_selector("#v59-ov .la-zk", timeout=8000)
        blatt_zu()
        pruefe("Zonen: Zurück schliesst das Blatt", s.locator("#v59-ov .la-zk").count() == 0)

        # ---- Trainingsmetriken
        s.click('#profil-seite [data-esz="laktat"]')
        s.wait_for_selector("#v59-ov .ab-zeilen", timeout=8000)
        pruefe("Metriken: Blatt «Trainingsmetriken»", titel() == "Trainingsmetriken", titel())
        t = s.inner_text("#v59-ov")
        pruefe("Metriken: Körpergewicht, Herzfrequenz, Laktat und Schwellen", all(x in t for x in ("Körpergewicht", "Herzfrequenz", "Laktat und Schwellen")), t[:200])
        pruefe("Metriken: keine FTP-Eingabe", "FTP" not in t and s.locator("#v59-ov input").count() == 0)
        pruefe("Metriken: «Alle Details ansehen» im Fuss", s.locator("#v59-ov .blatt-fuss .btn.primary").inner_text().strip() == "Alle Details ansehen")
        s.screenshot(path=str(BILDER / "metriken.png"))
        s.click('#v59-ov [data-la="hf"]')
        s.wait_for_selector("#v59-ov .la-zk", timeout=5000)
        t = s.inner_text("#v59-ov")
        pruefe("Herzfrequenz: Ruhepuls und Schwellenpuls für Rad und Laufen", titel() == "Herzfrequenz" and "Ruhepuls" in t and "Schwellenpuls LT1" in t and "rad" in t.lower() and "laufen" in t.lower() and "FTP" not in t, t[:200])
        s.screenshot(path=str(BILDER / "herzfrequenz.png"))
        blatt_zu()
        s.wait_for_selector("#v59-ov .ab-zeilen", timeout=5000)
        pruefe("Herzfrequenz: Zurück führt zu den Metriken", titel() == "Trainingsmetriken")
        s.click('#v59-ov [data-la="laktat"]')
        s.wait_for_selector("#la-wrap", timeout=8000)
        pruefe("Laktat und Schwellen: Hauptblatt", titel() == "Laktat und Schwellen", titel())
        blatt_zu()
        s.wait_for_selector("#v59-ov .ab-zeilen", timeout=5000)
        pruefe("Laktat und Schwellen: Zurück führt zu den Metriken", titel() == "Trainingsmetriken", titel())
        s.click("#v59-ov .blatt-fuss .btn.primary")
        s.wait_for_timeout(600)
        pruefe("Alle Details: Blatt zu, Seite «Laktat» offen", s.locator("#v59-ov .ab-zeilen").count() == 0 and sichtbare_ansicht() == "view-laktat", sichtbare_ansicht())
        profil()
        s.click('#profil-seite [data-esz="laktat"]')
        s.wait_for_selector("#v59-ov .ab-zeilen", timeout=8000)
        blatt_zu()
        pruefe("Metriken: Zurück schliesst das Blatt", s.locator("#v59-ov .ab-zeilen").count() == 0)
        ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK PROFIL-BLÄTTER: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
