"""Durchklick-Test Profil-Kopf (V9.99.23, profil-kopf-1.0): Chrome headless gegen demo.html (iPhone-Format, erfundene Daten).

Aufruf im Repository: python3 -I tools/durchklick_profil.py [Ordner für Bilder]
Geprüft wird: Profil-Kopf zeigt «Dein Profil», «Mitglied seit 30. Oktober 2026» und die Datenzeile; «Name festlegen» öffnet ein Feld; ein erfundener Name erscheint als Titel,
der Kreis zeigt die Initiale; der Name bleibt nach dem Neuladen; zu langer Name wird auf 40 Zeichen gekürzt, Sonderzeichen < > fallen weg; leerer Name entfernt ihn wieder; Abbrechen ändert nichts.
Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_profil")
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

        def profil_offen():
            s.click('#leiste [data-gruppe="profil"]')
            s.wait_for_selector("#profil-seite .pf-titel b", timeout=8000)

        profil_offen()
        titel = lambda: s.locator("#profil-seite .pf-titel b").inner_text().strip()

        def blatt_auf(via=".pf-name-b"):
            s.click(f"#profil-seite {via}")
            s.wait_for_selector('#v59-ov [data-pn="aendern"]', timeout=8000)

        def blatt_zu():
            s.click("#v59-ov [data-x]")
            s.wait_for_timeout(300)

        pruefe("Kopf: «Dein Profil» ohne Namen", titel() == "Dein Profil", titel())
        pruefe("Kopf: «Mitglied seit 30. Oktober 2026»", s.locator("#profil-seite .pf-titel small").inner_text().strip().lower() == "mitglied seit 30. oktober 2026", s.locator("#profil-seite .pf-titel small").inner_text())
        pruefe("Kopf: Datenzeile bleibt (Trainingsdaten seit …)", "Trainingsdaten seit" in s.locator("#profil-seite .pf-daten").inner_text())
        # V9.99.44 profil-kopf-2.0: keine Knöpfe und kein Hinweis mehr auf der Seite, Kreis und Name öffnen das Blatt «Profil»
        pruefe("Kopf: keine Knöpfe «Foto/Name» und kein Hinweistext auf der Seite", s.locator("#profil-seite [data-pn], #profil-seite [data-pb], #profil-seite .es-av-hint, #profil-seite .es-av-plus").count() == 0)
        pruefe("Kopf: kleiner Stift am Namen", s.locator("#profil-seite .pf-name-b svg").count() == 1)
        pruefe("Kopf: ohne Namen und Foto das Personen-Symbol im Kreis", s.locator("#profil-seite .es-avatar svg").count() == 1 and s.locator("#profil-seite .es-ini").count() == 0)
        s.screenshot(path=str(BILDER / "profil-kopf.png"))
        blatt_auf()
        pruefe("Blatt «Profil»: Titel, Kreis, Knöpfe, Hinweis", "Profil" in s.locator("#v59-ov h2").inner_text() and s.locator("#v59-ov #es-av").count() == 1 and s.locator('#v59-ov [data-pb="wahl"]').count() == 1 and "nirgends gespeichert" in s.locator("#v59-ov #es-av-msg").inner_text())
        pruefe("Blatt: Knopf «Name festlegen»", s.locator('#v59-ov [data-pn="aendern"]').inner_text().strip() == "Name festlegen")
        s.screenshot(path=str(BILDER / "profil-blatt.png"))
        blatt_zu()
        pruefe("Blatt schliesst", s.locator("#v59-ov [data-pn]").count() == 0)
        blatt_auf(".pf-av-b")
        pruefe("Der Kreis öffnet dasselbe Blatt", s.locator('#v59-ov [data-pn="aendern"]').count() == 1)
        s.click('#v59-ov [data-pn="aendern"]')
        s.wait_for_selector("#pf-name-in", timeout=5000)
        pruefe("Namensfeld ist gross genug zum Tippen und hat 16 px Schrift (kein Zoom am iPhone)", s.evaluate("() => { const r = document.querySelector('#pf-name-in').getBoundingClientRect(); return r.height >= 40 && parseFloat(getComputedStyle(document.querySelector('#pf-name-in')).fontSize) >= 16; }"))
        s.screenshot(path=str(BILDER / "name-feld.png"))
        s.click('[data-pn="abbr"]')
        pruefe("Abbrechen schliesst das Feld, Titel unverändert", s.locator("#pf-name-in").count() == 0 and titel() == "Dein Profil")
        s.click('#v59-ov [data-pn="aendern"]')
        s.fill("#pf-name-in", "  anna   muster  ")
        s.click('[data-pn="ok"]')
        s.wait_for_function("() => document.querySelector('#profil-seite .pf-titel b').textContent.trim() === 'anna muster'", timeout=5000)
        pruefe("Name erscheint als Titel (Leerzeichen bereinigt)", titel() == "anna muster", titel())
        pruefe("Blatt bleibt offen und zeigt den Namen; Kreis mit Initiale in Grossbuchstaben", s.locator("#v59-ov #es-av .es-ini").inner_text().strip() == "A", s.locator("#v59-ov #es-av").inner_html()[:120])
        pruefe("Knopf heisst jetzt «Name ändern»", s.locator('#v59-ov [data-pn="aendern"]').inner_text().strip() == "Name ändern")
        blatt_zu()
        pruefe("Seite zeigt die Initiale im Kreis", s.locator("#profil-seite .es-avatar .es-ini").inner_text().strip() == "A")
        s.screenshot(path=str(BILDER / "profil-mit-name.png"))
        s.reload(wait_until="load")
        s.wait_for_selector("#leiste", state="visible", timeout=15000)
        profil_offen()
        pruefe("Name bleibt nach dem Neuladen", titel() == "anna muster", titel())
        # zu lang, Sonderzeichen
        blatt_auf()
        s.click('#v59-ov [data-pn="aendern"]')
        s.fill("#pf-name-in", "<b>x</b>" + "y" * 60)
        s.click('[data-pn="ok"]')
        s.wait_for_timeout(300)
        t = titel()
        pruefe("Name: höchstens 40 Zeichen, ohne < >", len(t) <= 40 and "<" not in t and ">" not in t and s.locator("#profil-seite .pf-titel b b").count() == 0, t)
        # leer entfernt
        s.click('#v59-ov [data-pn="aendern"]')
        s.fill("#pf-name-in", "   ")
        s.click('[data-pn="ok"]')
        s.wait_for_timeout(300)
        pruefe("Leerer Name entfernt ihn: wieder «Dein Profil», Symbol im Kreis", titel() == "Dein Profil" and s.locator("#v59-ov #es-av .es-ini").count() == 0 and s.locator('#v59-ov [data-pn="aendern"]').inner_text().strip() == "Name festlegen")
        blatt_zu()
        ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK PROFIL: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
