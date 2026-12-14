"""Durchklick-Test «Optionen für heute» (V9.99.80, optionen-heute-3.0, Auftrag Chat 5): Chrome headless gegen demo.html (iPhone-Format, erfundene Demo-Daten).

Aufruf im Repository: python3 -I tools/durchklick_optionen_schnell.py [Ordner für Bilder]
Geprüft wird, dunkel und hell: die Zeilen in der Reihenfolge wie enduco (Check-in, Training planen, Editier-Modus, Eigene Aktivität planen), «Kalender öffnen» ist weg;
«Eigene Aktivität planen» öffnet das Blatt und ‹ führt zurück zu den Optionen; «Editier-Modus» öffnet den Kalender im Bearbeiten-Modus; der Schieber unten
(Sportart, Dauer 15 min bis 5 h in Viertelstunden, Anzeige mit TL ≈) speichert nur mit «Zu heute hinzufügen», legt die Einheit auf heute und bleibt nach Neuladen.
Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_optionen_schnell")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG
KUERZEL = re.compile(r"\b(pmc|status|woche|modell|einheit|schritte)-\d+\.\d+\b")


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

        for modus in ("dark", "light"):
            M = "Dunkel" if modus == "dark" else "Hell"
            s = ctx.new_page()
            s.emulate_media(color_scheme=modus)
            s.on("console", lambda m: konsole.append(m.text) if m.type == "error" and "ERR_FAILED" not in m.text and "Failed to load resource" not in m.text else None)
            s.on("pageerror", lambda e: konsole.append(f"Seitenfehler: {e}"))
            s.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
            s.goto(f"http://127.0.0.1:{port}/demo.html")
            s.wait_for_selector("#map canvas", state="attached", timeout=15000)
            s.wait_for_timeout(500)

            def optionen():
                s.locator('[data-v6="optionen"]').first.click()
                s.wait_for_selector("#v59-ov [data-akt]", timeout=8000)

            vorher = s.evaluate("() => window.V7UI.meinTag(window.V5UI.C.iso(window.V5UI.C.today)).t.einheiten.filter((e) => /nach Gefühl/.test(e.titel)).map((e) => [e.sport, e.dauer])")
            optionen()
            reihe = s.evaluate("() => [...document.querySelectorAll('#v59-ov [data-akt]')].map((b) => b.dataset.akt).filter((a) => a !== 'rechnung')")
            pruefe(f"{M}: Zeilen Check-in, Training planen, Editier-Modus, Eigene Aktivität planen stehen in dieser Reihenfolge oben", reihe[:4] == ["checkin", "hinzu", "editieren", "eigen"], str(reihe))
            pruefe(f"{M}: «Kalender öffnen» ist weg, die eigenen Zeilen (Verpflegung, Laktat, CSS-Test) bleiben", "kalender" not in reihe and all(a in reihe for a in ("fueling", "laktat", "css")), str(reihe))
            pruefe(f"{M}: «Aktivität aus Datei importieren» steht nach den vier Zeilen wie bei enduco (V9.99.94 datei-import-1.0)", len(reihe) > 4 and reihe[4] == "datei", str(reihe))
            sc = s.locator("#v59-ov [data-oh-schnell]")
            pruefe(f"{M}: unten Sportart (Rad, Laufen, Schwimmen) und Schieber", sc.count() == 1 and sc.locator("[data-ohsp]").count() == 3 and sc.locator("[data-ohdauer]").count() == 1)
            di = sc.locator("[data-ohdauer]")
            att = s.evaluate("() => { const r = document.querySelector('[data-ohdauer]'); return [r.min, r.max, r.step, r.value]; }")
            pruefe(f"{M}: Schieber 15 min bis 5 h in Viertelstunden, Vorgabe 1 h", att == ["15", "300", "15", "60"], str(att))
            t0 = sc.locator("[data-ohdout]").inner_text()
            pruefe(f"{M}: Anzeige nennt Dauer (1 h) und, wo schätzbar, TL ≈", t0.startswith("1 h"), t0)
            di.evaluate("(r) => { r.value = '135'; r.dispatchEvent(new Event('input', { bubbles: true })); }")
            t1 = sc.locator("[data-ohdout]").inner_text()
            pruefe(f"{M}: Schieber ändert die Anzeige (2 h 15 min)", t1.startswith("2 h 15") and t1 != t0, t1)
            sc.locator('[data-ohsp="lauf"]').click()
            pruefe(f"{M}: Sportwahl Laufen gesetzt, Rad nicht mehr", sc.locator('[data-ohsp="lauf"]').get_attribute("aria-pressed") == "true" and sc.locator('[data-ohsp="rad"]').get_attribute("aria-pressed") == "false")
            pruefe(f"{M}: nichts gespeichert, solange nicht «Zu heute hinzufügen» gedrückt ist", s.evaluate("() => window.V7UI.meinTag(window.V5UI.C.iso(window.V5UI.C.today)).t.einheiten.filter((e) => /nach Gefühl/.test(e.titel)).map((e) => [e.sport, e.dauer])") == vorher)
            s.screenshot(path=str(BILDER / f"optionen-schnell-{modus}.png"))
            pruefe(f"{M}: Blatt passt auf den Bildschirm, kein waagrechtes Wischen", s.evaluate("() => { const b = document.querySelector('#v59-ov .te-box') || document.querySelector('#v59-ov'); return b.scrollWidth <= b.clientWidth + 1; }"))

            s.locator('#v59-ov [data-akt="eigen"]').click()
            s.wait_for_timeout(500)
            tx = s.locator("#v59-ov").inner_text()
            pruefe(f"{M}: «Eigene Aktivität planen» öffnet das Blatt (Titel, Dauer)", "Eigene Aktivität" in tx and "Dauer" in tx, tx[:120])
            s.locator("#v59-ov .btn-zurueck").first.click()
            s.wait_for_selector('#v59-ov [data-akt="editieren"]', timeout=8000)
            pruefe(f"{M}: ‹ führt von «Eigene Aktivität planen» zurück zu «Optionen für heute»", "Optionen für heute" in s.locator("#v59-ov").inner_text())

            s.locator('#v59-ov [data-akt="editieren"]').click()
            s.wait_for_selector("#kal-ebar [data-k4ex]", state="visible", timeout=8000)
            pruefe(f"{M}: «Editier-Modus» öffnet den Kalender im Bearbeiten-Modus", s.locator("#kal-ebar [data-k4eok]").is_visible() and s.evaluate("() => document.body.classList.contains('k4-edit')"))
            s.screenshot(path=str(BILDER / f"editier-modus-{modus}.png"))
            s.locator("[data-k4ex]").click()
            s.wait_for_timeout(400)
            if s.locator("#v59-ov [data-k4weg]").count():
                s.locator("#v59-ov [data-k4weg]").click()
                s.wait_for_timeout(300)
            pruefe(f"{M}: Bearbeiten beendet, Leiste wieder da", not s.evaluate("() => document.body.classList.contains('k4-edit')"))

            s.evaluate("() => { location.hash = 'heute'; }")
            s.wait_for_timeout(500)
            optionen()
            sc = s.locator("#v59-ov [data-oh-schnell]")
            sc.locator('[data-ohsp="lauf"]').click()
            sc.locator("[data-ohdauer]").evaluate("(r) => { r.value = '45'; r.dispatchEvent(new Event('input', { bubbles: true })); }")
            sc.locator("[data-ohok]").click()
            s.wait_for_timeout(1200)
            pruefe(f"{M}: «Zu heute hinzufügen» schliesst das Blatt", s.locator("#v59-ov [data-oh-schnell]").count() == 0)
            e = s.evaluate("() => window.V7UI.meinTag(window.V5UI.C.iso(window.V5UI.C.today)).t.einheiten.filter((e) => /nach Gefühl/.test(e.titel)).map((e) => [e.sport, e.dauer])")
            pruefe(f"{M}: Einheit liegt auf heute (Laufen, 45 min)", e == vorher + [["lauf", 45]], str(e))
            seite = s.locator("body").inner_text()
            pruefe(f"{M}: die neue Einheit steht in Heute", "Laufen nach Gefühl" in seite, seite[:100])
            s.screenshot(path=str(BILDER / f"nach-hinzufuegen-{modus}.png"))
            s.reload()
            s.wait_for_selector("#map canvas", state="attached", timeout=15000)
            s.wait_for_timeout(800)
            e2 = s.evaluate("() => window.V7UI.meinTag(window.V5UI.C.iso(window.V5UI.C.today)).t.einheiten.filter((e) => /nach Gefühl/.test(e.titel)).map((e) => [e.sport, e.dauer])")
            pruefe(f"{M}: nach Neuladen ist die Einheit noch da", e2 == vorher + [["lauf", 45]], str(e2))
            s.close()
        ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK OPTIONEN-SCHNELL: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
