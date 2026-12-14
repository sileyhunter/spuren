"""Durchklick-Test Planeinstellungen sammeln (V9.97.0, planentwurf-1.0): Chrome headless gegen demo.html (iPhone-Format, erfundene Daten).

Aufruf im Repository: python3 -I tools/durchklick_planentwurf.py [Ordner für Bilder]
Geprüft wird: Profil → Planeinstellungen → Schwimmen → «Anfänger-Modus» an: nichts wird gespeichert, die Marke «Geändert» und die Leiste «1 Änderung wartet» erscheinen,
das Profil zeigt «Geändert»; «Änderungen rückgängig machen» leert den Entwurf; nach erneuter Änderung speichert «Plan aktualisieren» (Eintrag im Gerät, Leiste weg, Ereignis «meinplan»).
Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_planentwurf")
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
        ctx = br.new_context(viewport={"width": 390, "height": 844}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH")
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
        s.wait_for_selector("[data-planv]", timeout=15000)
        s.wait_for_timeout(600)
        s.evaluate("window.__mp = 0; document.addEventListener('meinplan', () => { window.__mp++; })")
        s.locator("[data-planv]").click()
        s.wait_for_selector("[data-ziel=plan-einstellungen]", timeout=8000)
        pruefe("Plan verwalten: ohne Änderung keine Marke", s.locator("#v59-ov .pe-geaendert").count() == 0)
        s.locator("[data-ziel=plan-einstellungen]").click()
        # V9.99.14: Planeinstellungen öffnen als flache Liste; die Folge mit «Weiter» steckt hinter «Schritt für Schritt durchgehen»
        s.wait_for_selector("[data-pe-assi]", timeout=8000)
        s.locator("[data-pe-assi]").click()
        s.wait_for_selector(".pe-punkte", timeout=8000)
        # bis zur Seite Schwimmen weiter
        for _ in range(6):
            if s.locator("[data-pe-anf]").count():
                break
            s.locator("[data-pe-weiter]").click()
            s.wait_for_timeout(250)
        pruefe("Seite Schwimmen erreicht", s.locator("[data-pe-anf]").count() == 1)
        vorher = s.evaluate("JSON.stringify((window.V5UI && V5UI.Inbox && V5UI.Inbox.data.planeinstellung) || [])")
        s.locator("label:has([data-pe-anf])").click()
        s.wait_for_selector(".pe-entwurf", timeout=8000)
        pruefe("Leiste: «1 Änderung wartet», Marke «Geändert»", "1 Änderung wartet" in s.locator(".pe-entwurf").inner_text() and s.locator(".pe-entwurf .pe-geaendert").count() == 1, s.locator(".pe-entwurf").inner_text())
        nachher = s.evaluate("JSON.stringify((window.V5UI && V5UI.Inbox && V5UI.Inbox.data.planeinstellung) || [])")
        pruefe("noch nichts gespeichert, Plan nicht neu gerechnet", vorher == nachher and s.evaluate("window.__mp") == 0, f"{s.evaluate('window.__mp')}")
        pruefe("Anfänger-Modus zeigt den Entwurf (Schalter an)", s.locator("[data-pe-anf]").is_checked())
        s.screenshot(path=str(BILDER / "entwurf-leiste.png"))
        s.locator("[data-pe-rueck]").click()
        s.wait_for_timeout(300)
        pruefe("Rückgängig: Leiste weg, Schalter wieder aus", s.locator(".pe-entwurf").count() == 0 and not s.locator("[data-pe-anf]").is_checked())
        s.locator("label:has([data-pe-anf])").click()
        s.wait_for_selector("[data-pe-akt]", timeout=8000)
        s.locator("[data-pe-akt]").click()
        s.wait_for_function("document.querySelector('.pe-entwurf') === null", timeout=8000)
        nach2 = s.evaluate("JSON.stringify((window.V5UI && V5UI.Inbox && V5UI.Inbox.data.planeinstellung) || [])")
        pruefe("Plan aktualisieren: Eintrag gespeichert, Plan rechnet neu, Entwurf leer", "pe-schwimm" in nach2 and s.evaluate("window.__mp") >= 1 and s.evaluate("localStorage.getItem('demo.sf.planentwurf')") is None, f"{s.evaluate('window.__mp')}")
        # Entwurf bleibt nach dem Schliessen und Neuladen, Marke im Profil
        s.locator("label:has([data-pe-anf])").click()
        s.wait_for_selector(".pe-entwurf", timeout=8000)
        s.keyboard.press("Escape")
        s.locator("[data-pe-zur]").first.click() if s.locator("[data-pe-zur]").count() else None
        s.reload()
        s.wait_for_selector("[data-planv]", timeout=15000)
        s.wait_for_timeout(500)
        s.locator("[data-planv]").click()
        s.wait_for_selector("[data-ziel=plan-einstellungen]", timeout=8000)
        pruefe("nach dem Neuladen noch vorgemerkt, Plan verwalten zeigt «Geändert» an Planeinstellungen und an Schwimmen", s.locator("#v59-ov [data-ziel=plan-einstellungen] .pe-geaendert").count() == 1 and s.locator("#v59-ov [data-ziel=plan-sport-schwimm] .pe-geaendert").count() == 1)
        s.screenshot(path=str(BILDER / "plan-verwalten-geaendert.png"))
        ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK PLANENTWURF: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
