"""Durchklick-Test «Schwimmen» als Blatt (V9.99.49, schwimmen-blatt-1.0): Chrome headless gegen demo.html (iPhone-Format, erfundene Demo-Daten).

Aufruf im Repository: python3 -I tools/durchklick_schwimmen_blatt.py [Ordner für Bilder]
Geprüft wird: Analyse → «Schwimmen» öffnet ein Blatt; ohne Test steht «Noch kein CSS» und die vier Zeilen sind da; CSS-Test eintragen (grosse Zeitfelder, Live-Rückmeldung, Fehler bei unmöglichen
Zeiten, Becken als Chips, Speichern ✓) → CSS-Zeile mit Chip, Zonenbalken und fünf Tempo-Zonen; Schalter Tempo | Puls nur mit eigenen Pulszonen; Gespeicherte Tests mit Korrektur (kein Doppel);
Test-Einheit mit Ablauf; Technikübungen mit Filter-Chips und Übungsblatt; «Alle Details ansehen» führt zur bisherigen Seite; nichts läuft über den Rand; kein NaN; helle Ansicht. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_schwimmen_blatt")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG
CHART = eval(re.search(r"^CHART = (.*)$", (ROOT / "tools" / "durchklick_erholung.py").read_text(), re.M).group(1))   # Attrappe für Chart.js (Netz gesperrt)
KEIN_MUELL = re.compile(r"NaN|undefined|Infinity|\[object")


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

        def seite_oeffnen(ctx):
            s = ctx.new_page()
            s.on("console", lambda m: konsole.append(m.text) if m.type == "error" and "ERR_FAILED" not in m.text and "Failed to load resource" not in m.text else None)
            s.on("pageerror", lambda e: konsole.append(f"Seitenfehler: {e}"))

            def fremd(route):
                u = route.request.url
                if u.endswith("maplibre-gl.js"):
                    route.fulfill(status=200, content_type="application/javascript", body=ATTRAPPE)
                elif u.endswith("maplibre-gl.css"):
                    route.fulfill(status=200, content_type="text/css", body="")
                elif u.endswith("chart.umd.min.js"):
                    route.fulfill(status=200, content_type="application/javascript", body=CHART)
                elif "wmts.geo.admin.ch" in u:
                    route.fulfill(status=200, content_type="image/png", body=PNG)
                else:
                    route.abort()

            s.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
            s.goto(f"http://127.0.0.1:{port}/demo.html#analyse")
            s.wait_for_selector("[data-an-sport]", timeout=15000)
            s.wait_for_timeout(600)
            return s

        def warte_art(s, a):
            s.wait_for_selector(f'#v59-ov[data-art="{a}"]', timeout=6000)
            s.wait_for_timeout(150)

        def text(s):
            return s.locator("#v59-ov").inner_text()

        def sauber(s, name):
            t = text(s)
            pruefe(f"{name}: kein NaN oder undefined", not KEIN_MUELL.search(t), t[:160])
            w = s.evaluate("() => { const e = document.querySelector('#v59-ov .td-wrap'); return e ? [e.scrollWidth, e.clientWidth] : [0, 0]; }")
            pruefe(f"{name}: nichts läuft über den Rand", w[0] <= w[1] + 1, str(w))

        def zurueck(s, ziel):
            s.locator("#v59-ov .btn-zurueck").click()
            warte_art(s, ziel)

        def oeffnen(s):
            s.locator('[data-ziel="schwimmen"]').scroll_into_view_if_needed()
            s.locator('[data-ziel="schwimmen"]').click()
            warte_art(s, "sb-haupt")

        ctx = br.new_context(viewport={"width": 430, "height": 932}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2)
        s = seite_oeffnen(ctx)

        # ---- Hauptblatt ohne Test
        pruefe("Analyse: Zeile «Schwimmen»", s.locator('[data-ziel="schwimmen"]').count() == 1)
        oeffnen(s)
        s.wait_for_timeout(300)
        s.screenshot(path=str(BILDER / "haupt-leer.png"))
        ov = s.locator("#v59-ov")
        pruefe("Haupt: Titel «Schwimmen»", ov.locator("h2").inner_text().strip() == "Schwimmen")
        pruefe("Haupt ohne Test: «Noch kein CSS» und keine Zonen", "Noch kein CSS" in text(s) and ov.locator(".ab-zb").count() == 0 and ov.locator("[data-sb-modus]").count() == 0)
        pruefe("Haupt: vier Zeilen", all(ov.locator(f'[data-sb-u="{k}"]').count() == 1 for k in ("eingabe", "testeinheit", "uebungen", "tests")))
        pruefe("Haupt: «Alle Details ansehen»", ov.locator(".td-detail").count() == 1)
        sauber(s, "Haupt leer")

        # ---- CSS-Test eintragen
        ov.locator('[data-sb-u="eingabe"]').click()
        warte_art(s, "sb-eingabe")
        s.screenshot(path=str(BILDER / "eingabe.png"))
        pruefe("Eingabe: zwei grosse Zeitfelder 400 m und 200 m", s.locator('#v59-ov input[name="t400"]').count() == 1 and s.locator('#v59-ov input[name="t200"]').count() == 1)
        pruefe("Eingabe: Becken als drei Chips, 25 m gewählt", s.locator("#v59-ov [data-sb-becken]").count() == 3 and s.locator('#v59-ov [data-sb-becken="25"]').get_attribute("aria-pressed") == "true")
        pruefe("Eingabe: Pille «Speichern ✓»", s.locator("#v59-ov [data-sb-speichern]").inner_text().strip() == "Speichern ✓")
        s.fill('#v59-ov input[name="t400"]', "4:00")
        s.fill('#v59-ov input[name="t200"]', "4:20")
        s.wait_for_timeout(200)
        pruefe("Eingabe: unmögliche Zeiten – Rückmeldung rot", "sb-bad" in (s.locator("#v59-ov [data-sb-live]").get_attribute("class") or "") and s.locator("#v59-ov [data-sb-live]").inner_text().strip() != "", s.locator("#v59-ov [data-sb-live]").inner_text())
        s.locator("#v59-ov [data-sb-speichern]").click()
        s.wait_for_timeout(300)
        pruefe("Eingabe: Speichern mit unmöglichen Zeiten zeigt den Fehler und bleibt", s.locator("#v59-ov [data-sb-fehler]").is_visible() and s.locator('#v59-ov[data-art="sb-eingabe"]').count() == 1)
        s.fill('#v59-ov input[name="t400"]', "9:00")
        s.fill('#v59-ov input[name="t200"]', "4:20")
        s.wait_for_timeout(200)
        pruefe("Eingabe: Live-Rückmeldung «CSS 2:20 /100 m»", "CSS 2:20 /100 m" in s.locator("#v59-ov [data-sb-live]").inner_text(), s.locator("#v59-ov [data-sb-live]").inner_text())
        s.locator('#v59-ov [data-sb-becken="50"]').click()
        pruefe("Eingabe: Becken 50 m gewählt, 25 m nicht mehr", s.locator('#v59-ov [data-sb-becken="50"]').get_attribute("aria-pressed") == "true" and s.locator('#v59-ov [data-sb-becken="25"]').get_attribute("aria-pressed") == "false")
        s.locator("#v59-ov .sb-mehr summary").click()
        s.fill('#v59-ov input[name="wtemp"]', "26")
        sauber(s, "Eingabe")
        s.locator("#v59-ov [data-sb-speichern]").click()
        warte_art(s, "sb-haupt")
        s.wait_for_timeout(300)
        s.screenshot(path=str(BILDER / "haupt-css.png"))
        pruefe("Haupt: CSS 2:20 mit Chip «Bestätigt»", re.search(r"2:20", s.locator("#v59-ov .sb-kopf").inner_text()) is not None and s.locator("#v59-ov .sb-kopf .ab-chip", has_text="Bestätigt").count() == 1, s.locator("#v59-ov .sb-kopf").inner_text())
        pruefe("Haupt: Meldung «Gespeichert» steht oben", text(s).lstrip().startswith("Schwimmen") and "Gespeichert: CSS" in text(s)[:200], text(s)[:200])
        pruefe("Haupt: Zonenbalken und fünf Tempo-Zonen", s.locator("#v59-ov .ab-zb").count() == 1 and s.locator("#v59-ov .la-zk").count() == 5, str(s.locator("#v59-ov .la-zk").count()))
        pruefe("Haupt: Zone Z1 «langsamer als 2:41», Z5 «schneller als 2:14»", "langsamer als 2:41" in text(s) and "schneller als 2:14" in text(s), text(s)[:500])
        pruefe("Haupt: ohne Pulszonen kein Schalter, aber Hinweis", s.locator("#v59-ov [data-sb-modus]").count() == 0 and "Eigene Pulszonen" in text(s))
        sauber(s, "Haupt mit CSS")

        # ---- Pulszonen im Wasser (erfunden, nur in dieser Sitzung)
        s.evaluate("() => { window.V5UI.C.D.schwimm_puls = { stand: '2026-12-01', zonen: [{ z: 'Z1', von: null, bis: 120 }, { z: 'Z2', von: 120, bis: 135 }, { z: 'Z3', von: 135, bis: 148 }, { z: 'Z4', von: 148, bis: 160 }, { z: 'Z5', von: 160, bis: null }] }; }")
        zurueck_btn = s.locator("#v59-ov .btn-zurueck")
        zurueck_btn.click()
        s.wait_for_timeout(300)
        oeffnen(s)
        pruefe("Pulszonen: Schalter Tempo | Puls erscheint", s.locator("#v59-ov [data-sb-modus]").count() == 2)
        s.locator('#v59-ov [data-sb-modus="puls"]').click()
        s.wait_for_timeout(250)
        pruefe("Puls: fünf Pulszonen in bpm", s.locator("#v59-ov .la-zk").count() == 5 and "unter 120" in text(s) and "ab 160" in text(s) and "Handgelenk" in text(s), text(s)[:400])
        s.screenshot(path=str(BILDER / "haupt-puls.png"))
        s.locator('#v59-ov [data-sb-modus="tempo"]').click()
        s.wait_for_timeout(250)
        pruefe("Tempo: wieder Tempo-Zonen", "/100 m" in text(s) and s.locator('#v59-ov [data-sb-modus="tempo"]').get_attribute("aria-pressed") == "true")

        # ---- Gespeicherte Tests, Korrektur
        s.locator('#v59-ov [data-sb-u="tests"]').click()
        warte_art(s, "sb-tests")
        pruefe("Tests: ein Test, CSS rechts", s.locator("#v59-ov [data-sb-test]").count() == 1 and "2:20" in s.locator("#v59-ov [data-sb-test]").inner_text() and "50 m Becken" in text(s), text(s)[:300])
        s.screenshot(path=str(BILDER / "tests.png"))
        s.locator("#v59-ov [data-sb-test]").click()
        warte_art(s, "sb-eingabe")
        pruefe("Korrektur: Felder sind gefüllt, Becken 50 m", s.locator('#v59-ov input[name="t400"]').input_value() == "9:00" and s.locator('#v59-ov input[name="t200"]').input_value() == "4:20" and s.locator('#v59-ov [data-sb-becken="50"]').get_attribute("aria-pressed") == "true")
        pruefe("Korrektur: Titel «CSS-Test ändern»", "CSS-Test ändern" in s.locator("#v59-ov h2").inner_text())
        s.fill('#v59-ov input[name="t400"]', "8:50")
        s.locator("#v59-ov [data-sb-speichern]").click()
        warte_art(s, "sb-haupt")
        pruefe("Korrektur: neuer CSS im Kopf", "2:15" in s.locator("#v59-ov .sb-kopf").inner_text(), s.locator("#v59-ov .sb-kopf").inner_text())
        s.locator('#v59-ov [data-sb-u="tests"]').click()
        warte_art(s, "sb-tests")
        pruefe("Korrektur: weiterhin nur ein Test (kein Doppel)", s.locator("#v59-ov [data-sb-test]").count() == 1)
        sauber(s, "Tests")
        zurueck(s, "sb-haupt")

        # ---- Test-Einheit
        s.locator('#v59-ov [data-sb-u="testeinheit"]').click()
        warte_art(s, "sb-testeinheit")
        pruefe("Test-Einheit: sechs Schritte im Ablauf", s.locator("#v59-ov .css-ablauf li").count() == 6, str(s.locator("#v59-ov .css-ablauf li").count()))
        pruefe("Test-Einheit: Pille «CSS-Test eintragen»", s.locator("#v59-ov [data-sb-eintragen]").count() == 1)
        s.screenshot(path=str(BILDER / "testeinheit.png"))
        sauber(s, "Test-Einheit")
        zurueck(s, "sb-haupt")

        # ---- Technikübungen
        s.locator('#v59-ov [data-sb-u="uebungen"]').click()
        warte_art(s, "sb-uebungen")
        n_alle = s.locator("#v59-ov [data-sb-ueb]").count()
        pruefe("Übungen: alle Übungen als Zeilen", n_alle >= 20, str(n_alle))
        s.screenshot(path=str(BILDER / "uebungen.png"))
        s.locator('#v59-ov [data-sb-fh="brett"]').click()
        s.wait_for_timeout(250)
        n_brett = s.locator("#v59-ov [data-sb-ueb]").count()
        pruefe("Übungen: Filter «Brett» zeigt weniger, Chip gewählt", 0 < n_brett < n_alle and s.locator('#v59-ov [data-sb-fh="brett"]').get_attribute("aria-pressed") == "true", f"{n_brett}/{n_alle}")
        pruefe("Übungen: Zähler nennt die Zahl", f"{n_brett} von " in text(s))
        s.locator("#v59-ov [data-sb-fs]").nth(1).click()
        s.wait_for_timeout(250)
        pruefe("Übungen: Schwerpunkt als Chip gewählt", s.locator("#v59-ov [data-sb-fs][aria-pressed='true']").count() == 1)
        sauber(s, "Übungen")
        s.locator('#v59-ov [data-sb-fh=""]').click()
        s.locator('#v59-ov [data-sb-fs=""]').click()
        s.wait_for_timeout(250)
        s.locator("#v59-ov [data-sb-ueb]").first.click()
        warte_art(s, "sw-uebung")
        pruefe("Übung: Beschreibung mit «So geht's» und «Worauf achten»", "so geht's" in text(s).lower() and "worauf achten" in text(s).lower(), text(s)[:200])
        zurueck(s, "sb-uebungen")
        pruefe("Übung: Zurück führt auf die Liste", s.locator("#v59-ov [data-sb-ueb]").count() == n_alle)
        zurueck(s, "sb-haupt")

        # ---- Alle Details ansehen → bisherige Seite
        s.locator("#v59-ov .td-detail").click()
        s.wait_for_selector("#view-schwimmen:not([hidden]) #sw-css form", timeout=8000)
        s.wait_for_timeout(400)
        pruefe("Alle Details: bisherige Seite «Schwimmen» mit CSS-Test", s.locator("#sw-css #css-form").count() == 1 and s.locator("#css-list .css-tests li").count() == 1, str(s.locator("#css-list .css-tests li").count()))
        pruefe("Alle Details: der neue Test steht auch hier (gleicher Speicher)", "CSS" in s.locator("#sw-zonen").inner_text() and "2:15" in s.locator("#sw-zonen").inner_text(), s.locator("#sw-zonen").inner_text()[:160])
        s.screenshot(path=str(BILDER / "alte-seite.png"))

        # ---- helle Ansicht
        ctx2 = br.new_context(viewport={"width": 430, "height": 932}, color_scheme="light", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2)
        h = seite_oeffnen(ctx2)
        oeffnen(h)
        h.wait_for_timeout(300)
        h.screenshot(path=str(BILDER / "haupt-hell.png"))
        sauber(h, "Hell: Haupt")
        h.locator('#v59-ov [data-sb-u="eingabe"]').click()
        warte_art(h, "sb-eingabe")
        h.fill('#v59-ov input[name="t400"]', "9:10")
        h.fill('#v59-ov input[name="t200"]', "4:25")
        h.wait_for_timeout(200)
        h.screenshot(path=str(BILDER / "eingabe-hell.png"))
        sauber(h, "Hell: Eingabe")
        br.close()

    pruefe("Konsole: keine Fehler", not konsole, "; ".join(konsole[:3]))
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
