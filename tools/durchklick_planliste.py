"""Durchklick-Test Planeinstellungen als flache Liste (V9.99.14, planeinstellungen-liste-1.0): Chrome headless gegen demo.html (iPhone-Format, erfundene Daten).

Aufruf im Repository: python3 -I tools/durchklick_planliste.py [Ordner für Bilder]
Geprüft wird: Profil → Planeinstellungen öffnet eine flache Liste ohne Schritt-Punkte (nur die sechs allgemeinen Zeilen, seit planliste-schlank-1.0); die Sportarten und die Steigerungsrate öffnen aus Plan verwalten ihr Blatt, «Fertig» und «‹»
führen dorthin zurück, dort trägt die Zeile das Schild «Geändert»; geänderte Einstellungen bekommen das Schild «Geändert», unten steht «Du hast n Änderungen vorgenommen» mit «Änderungen rückgängig machen» und «Plan aktualisieren»;
bis dahin ist nichts gespeichert; rückgängig leert alles; «Plan aktualisieren» speichert und rechnet neu; «Schritt für Schritt durchgehen» führt in die alte Folge und zurück;
die Wochenstunden öffnen weiter die Folge (Trainingsumfang mit «Fertig»). Dunkel und hell, 375 px ohne Querlauf.
Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_planliste")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG
GESPEICHERT = "JSON.stringify((window.V5UI && V5UI.Inbox && V5UI.Inbox.data.planeinstellung) || [])"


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
        for thema, breite in (("dark", 390), ("light", 375)):
            ctx = br.new_context(viewport={"width": breite, "height": 844}, color_scheme=thema, service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", has_touch=True)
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
            t = f"[{thema} {breite}] "
            s.locator("[data-planv]").click()
            s.wait_for_selector("[data-ziel=plan-einstellungen]", timeout=8000)
            s.locator("[data-ziel=plan-einstellungen]").click()
            s.wait_for_selector("[data-pe-assi]", timeout=8000)
            zeilen = s.locator(".pe-liste > li > button").count()
            pruefe(t + "Liste: Titel «Planeinstellungen», keine Schritt-Punkte", "Planeinstellungen" in s.locator("#v59-ov-h").inner_text() and s.locator(".pe-punkte").count() == 0)
            pruefe(t + "Liste: nur die sechs allgemeinen Zeilen (Sportart, Standardwoche, Einzelne Woche, lange Einheiten, Leistungstests, Garmin); Rennen, Lager, Urlaub und Sportarten stehen nur in Plan verwalten",
                   zeilen == 6 and s.locator("[data-pe-seite]").count() == 0 and s.locator('[data-pe="rennen"], [data-pe="lager"], [data-pe="urlaub"]').count() == 0, str(zeilen))
            pruefe(t + "Liste: ohne Änderung kein Schild, keine Fussleiste mit «Plan aktualisieren»", s.locator(".pe-geaendert").count() == 0 and s.locator("[data-pe-akt]").count() == 0 and s.locator(".pe-fuss-text").count() == 0)
            pruefe(t + "Liste: kein Querlauf", s.evaluate("(() => { const b = document.querySelector('.te-box'); return b.scrollWidth <= b.clientWidth + 1; })()"))
            s.screenshot(path=str(BILDER / f"liste-{thema}.png"))
            vorher = s.evaluate(GESPEICHERT)

            # «‹» der Liste führt nach Plan verwalten; dort öffnet «Radfahren» sein Blatt, «Fertig» und «‹» führen zurück nach Plan verwalten
            s.locator("[data-pe-zur]").click()
            s.wait_for_selector("[data-ziel=plan-sport-rad]", timeout=8000)
            pruefe(t + "Liste: «‹» führt nach Plan verwalten", "Plan verwalten" in s.locator("#v59-ov-h").inner_text())
            s.locator("[data-ziel=plan-sport-rad]").click()
            s.wait_for_selector("[data-pe-liste]", timeout=8000)
            pruefe(t + "Rad: Blatt mit «Fertig», ohne Schritt-Punkte", "Rad" in s.locator("#v59-ov-h").inner_text() and s.locator(".pe-punkte").count() == 0 and s.locator("[data-pe-weiter]").count() == 0)
            s.locator("[data-pe-liste]").click()
            s.wait_for_selector("[data-ziel=plan-sport-rad]", timeout=8000)
            pruefe(t + "«Fertig» führt zurück nach Plan verwalten", "Plan verwalten" in s.locator("#v59-ov-h").inner_text())
            s.locator("[data-ziel=plan-sport-lauf]").click()
            s.wait_for_selector("[data-pe-zur]", timeout=8000)
            s.locator("[data-pe-zur]").click()
            s.wait_for_selector("[data-ziel=plan-sport-rad]", timeout=8000)
            pruefe(t + "«‹» führt zurück nach Plan verwalten", "Plan verwalten" in s.locator("#v59-ov-h").inner_text())
            s.locator("[data-ziel=plan-einstellungen]").click()
            s.wait_for_selector("[data-pe-assi]", timeout=8000)

            # Änderung 1: Tage für lange Einheiten
            s.locator('[data-pe="lang"]').click()
            s.wait_for_selector("[data-pelt]", timeout=8000)
            s.locator('[data-pel="rad"][data-pelt="1"]').click()
            s.locator("[data-peok]").click()
            s.wait_for_selector("[data-pe-assi]", timeout=8000)
            pruefe(t + "Änderung 1: Schild «Geändert» genau an «Tage für lange Einheiten»", s.locator(".pe-geaendert.zeile").count() == 1 and s.locator('[data-pe="lang"] .pe-geaendert').count() == 1)
            pruefe(t + "Änderung 1: Fuss «Du hast 1 Änderung vorgenommen», rückgängig, «Plan aktualisieren»", "1 Änderung vorgenommen" in s.locator(".pe-fuss-text").inner_text()
                   and s.locator("[data-pe-rueck]").count() == 1 and s.locator("[data-pe-akt]").count() == 1)
            pruefe(t + "Änderung 1: noch nichts gespeichert, Plan nicht neu gerechnet", s.evaluate(GESPEICHERT) == vorher and s.evaluate("window.__mp") == 0)
            s.screenshot(path=str(BILDER / f"liste-geaendert-{thema}.png"))

            # Änderung 2: Plan verwalten → Schwimmen → Anfänger-Modus; das Schild steht an der Zeile «Schwimmen» in Plan verwalten
            s.locator("[data-pe-zur]").click()
            s.wait_for_selector("[data-ziel=plan-sport-schwimm]", timeout=8000)
            s.locator("[data-ziel=plan-sport-schwimm]").click()
            s.wait_for_selector("[data-pe-anf]", timeout=8000)
            s.locator("label:has([data-pe-anf])").click()
            s.wait_for_selector(".pe-meldung:not([hidden])", timeout=8000)
            s.locator("[data-pe-liste]").click()
            s.wait_for_selector("[data-ziel=plan-sport-schwimm]", timeout=8000)
            pruefe(t + "Änderung 2: Plan verwalten zeigt «Geändert» an Schwimmen und an Planeinstellungen, nicht an Radfahren",
                   s.locator("[data-ziel=plan-sport-schwimm] .pe-geaendert").count() == 1 and s.locator("[data-ziel=plan-einstellungen] .pe-geaendert").count() == 1
                   and s.locator("[data-ziel=plan-sport-rad] .pe-geaendert").count() == 0)
            s.locator("[data-ziel=plan-einstellungen]").click()
            s.wait_for_selector("[data-pe-assi]", timeout=8000)
            pruefe(t + "Änderung 2: Liste zeigt ein Schild (lange Einheiten), «2 Änderungen», Fuss nennt Schwimmen unter «Plan verwalten»",
                   s.locator(".pe-geaendert.zeile").count() == 1 and "2 Änderungen vorgenommen" in s.locator(".pe-fuss-text").inner_text() and "Schwimmen" in s.locator(".pe-fuss-text").inner_text())

            # Änderung 3: Steigerungsrate (Trainingsumfang) in Plan verwalten, «Fertig» führt zurück dorthin
            s.locator("[data-pe-zur]").click()
            s.wait_for_selector("[data-ziel=plan-umfang]", timeout=8000)
            s.locator("[data-ziel=plan-umfang]").click()
            s.wait_for_selector("[data-per]", timeout=8000)
            s.evaluate("(() => { const r = document.querySelector('[data-per]'); r.value = String(Math.min(+r.max, +r.value + 10)); r.dispatchEvent(new Event('input', { bubbles: true })); })()")
            s.locator("[data-pe-fertig]").click()
            s.wait_for_selector("[data-ziel=plan-umfang]", timeout=8000)
            pruefe(t + "Änderung 3: «Fertig» führt nach Plan verwalten, Steigerungsrate trägt «Geändert»", "Plan verwalten" in s.locator("#v59-ov-h").inner_text() and s.locator("[data-ziel=plan-umfang] .pe-geaendert").count() == 1)
            s.locator("[data-ziel=plan-einstellungen]").click()
            s.wait_for_selector("[data-pe-assi]", timeout=8000)
            pruefe(t + "Änderung 3: Trainingsumfang nur vorgemerkt (drei Änderungen, Fuss nennt Schwimmen und Trainingsumfang, nichts gespeichert)",
                   "3 Änderungen vorgenommen" in s.locator(".pe-fuss-text").inner_text() and "Trainingsumfang" in s.locator(".pe-fuss-text").inner_text()
                   and s.evaluate(GESPEICHERT) == vorher and s.evaluate("window.__mp") == 0)

            # rückgängig
            s.locator("[data-pe-rueck]").click()
            s.wait_for_selector("[data-pe-assi]", timeout=8000)
            s.wait_for_timeout(200)
            pruefe(t + "Rückgängig: keine Schilder, keine Fussleiste, Entwurf leer", s.locator(".pe-geaendert").count() == 0 and s.locator("[data-pe-akt]").count() == 0
                   and s.evaluate("localStorage.getItem('demo.sf.planentwurf')") is None)

            # Plan aktualisieren
            s.locator('[data-pe="lang"]').click()
            s.wait_for_selector("[data-pelt]", timeout=8000)
            s.locator('[data-pel="rad"][data-pelt="1"]').click()
            s.locator("[data-peok]").click()
            s.wait_for_selector("[data-pe-akt]", timeout=8000)
            s.locator("[data-pe-akt]").click()
            s.wait_for_function("document.querySelector('[data-pe-akt]') === null", timeout=8000)
            nach = s.evaluate(GESPEICHERT)
            pruefe(t + "Plan aktualisieren: Eintrag gespeichert, Plan rechnet neu, Schilder weg, Meldung «Plan aktualisiert»", "pe-lang" in nach and s.evaluate("window.__mp") >= 1
                   and s.locator(".pe-geaendert").count() == 0 and "Plan aktualisiert" in s.locator(".pe-meldung").inner_text(), s.locator(".pe-meldung").inner_text() if s.locator(".pe-meldung").count() else "keine Meldung")

            # Folge «Schritt für Schritt»
            s.locator("[data-pe-assi]").click()
            s.wait_for_selector(".pe-punkte", timeout=8000)
            pruefe(t + "Schritt für Schritt: Punkte und «Weiter» wie bisher", s.locator("[data-pe-weiter]").count() == 1)
            s.locator("[data-pe-zur]").click()
            s.wait_for_selector("[data-pe-assi]", timeout=8000)
            pruefe(t + "Schritt für Schritt: «‹» auf dem ersten Blatt zurück zur Liste", s.locator(".pe-punkte").count() == 0)

            # Wochenstunden öffnen weiter die Folge (Trainingsumfang mit «Fertig»)
            s.evaluate("window.V75UI.flow({ seite: 'umfang' })")
            s.wait_for_selector("[data-pe-fertig]", timeout=8000)
            pruefe(t + "Wochenstunden: Trainingsumfang als letztes Blatt der Folge (Punkte, «Fertig»)", s.locator(".pe-punkte").count() == 1 and s.locator("[data-pe-liste]").count() == 0)
            ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK PLANLISTE: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
