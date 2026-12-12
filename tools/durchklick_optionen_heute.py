"""Durchklick-Test «Optionen für heute» (V9.99.47, optionen-heute-2.0): Chrome headless gegen demo.html (iPhone-Format, erfundene Demo-Daten).

Aufruf im Repository: python3 -I tools/durchklick_optionen_heute.py [Ordner für Bilder]
Geprüft wird: Heute → «Optionen für heute» zeigt Kennzahlen, Statusband und die Zeilen ohne langen Erklärabsatz und ohne internes Kürzel; Zeile «So wird gerechnet ›» im Statusblock öffnet ein Blatt mit dem
Text (Stand zu Tagesbeginn, Coggan, Mein Plan, «An Garmin senden»), ‹ führt zurück zu den Optionen; die anderen Zeilen (Check-in, Training planen, Training Status) bleiben; helle Ansicht.
Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_optionen_heute")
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
            s = ctx.new_page()
            s.emulate_media(color_scheme=modus)
            s.on("console", lambda m: konsole.append(m.text) if m.type == "error" and "ERR_FAILED" not in m.text and "Failed to load resource" not in m.text else None)
            s.on("pageerror", lambda e: konsole.append(f"Seitenfehler: {e}"))
            s.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
            s.goto(f"http://127.0.0.1:{port}/demo.html")
            s.wait_for_selector("#map canvas", state="attached", timeout=15000)
            s.wait_for_timeout(500)
            s.locator('[data-v6="optionen"]').first.click()
            s.wait_for_selector('#v59-ov [data-akt]', timeout=8000)
            blatt = s.locator("#v59-ov").inner_text()
            s.screenshot(path=str(BILDER / f"optionen-{modus}.png"))
            if modus == "dark":
                pruefe("Optionen: Titel, Kennzahlen Fitness/Ermüdung/Form", "Optionen für heute" in blatt and all(w in blatt for w in ("Fitness", "Ermüdung", "Form")), blatt[:200])
                pruefe("Optionen: Trainingsstatus mit Band, aber ohne langen Erklärabsatz", s.locator("#v59-ov .st-skala").count() == 1 and "Stand zu Tagesbeginn" not in blatt and "Coggan" not in blatt and "medizinisches" not in blatt, blatt[:400])
                pruefe("Optionen: kein internes Kürzel (pmc-…, status-…)", not KUERZEL.search(blatt), str(KUERZEL.search(blatt)))
                pruefe("Optionen: der Hinweis zu Mein Plan und Garmin steht nicht mehr auf dem Blatt", "An Garmin senden" not in blatt)
                pruefe("Optionen: Zeilen Check-in, Training planen, Training Status bleiben", all(s.locator(f'#v59-ov [data-akt="{a}"]').count() == 1 for a in ("checkin", "hinzu", "statusverlauf")))
                pruefe("Optionen: «So wird gerechnet ›» steht im Statusblock", s.locator("#v59-ov .st-block .ek-mehr[data-akt='rechnung']").count() == 1 and "So wird gerechnet" in s.locator('#v59-ov [data-akt="rechnung"]').inner_text())
            s.locator('#v59-ov [data-akt="rechnung"]').click()
            s.wait_for_selector("#v59-ov .ek-rechnung", timeout=8000)
            text = s.locator("#v59-ov").inner_text()
            s.screenshot(path=str(BILDER / f"rechnung-{modus}.png"))
            if modus == "dark":
                pruefe("Blatt «So wird gerechnet»: Titel und beide Abschnitte", "So wird gerechnet" in s.locator("#v59-ov h2").inner_text() and "Trainingsstatus" in text and "Eigene Einheiten und Garmin" in text, text[:300])
                pruefe("Blatt «So wird gerechnet»: Stand zu Tagesbeginn, Coggan, Mein Plan, «An Garmin senden»", all(w in text for w in ("Stand zu Tagesbeginn", "Coggan", "Mein Plan", "An Garmin senden")), text[:500])
                pruefe("Blatt «So wird gerechnet»: kein internes Kürzel", not KUERZEL.search(text), str(KUERZEL.search(text)))
                pruefe("Blatt «So wird gerechnet»: passt auf den Bildschirm, kein waagrechtes Wischen", s.evaluate("() => { const b = document.querySelector('#v59-ov .te-box'); return b.scrollWidth <= b.clientWidth + 1; }"))
            s.locator("#v59-ov .btn-zurueck").click()
            s.wait_for_selector('#v59-ov [data-akt="rechnung"]', timeout=8000)
            pruefe(f"{'Dunkel' if modus == 'dark' else 'Hell'}: ‹ führt zurück zu «Optionen für heute»", "Optionen für heute" in s.locator("#v59-ov").inner_text())
            s.locator('#v59-ov [data-akt="checkin"]').click()
            s.wait_for_timeout(400)
            pruefe(f"{'Dunkel' if modus == 'dark' else 'Hell'}: «Check-in» öffnet weiter das Check-in", "Optionen für heute" not in s.locator("#v59-ov").inner_text())
            s.close()
        ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK OPTIONEN-HEUTE: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
