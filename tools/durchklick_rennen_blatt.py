"""Durchklick-Test «Rennen» als Blatt (V9.99.49, rennen-liste-1.0): Chrome headless gegen demo.html (iPhone-Format, erfundene Demo-Daten).

Aufruf im Repository: python3 -I tools/durchklick_rennen_blatt.py [Ordner für Bilder]
Geprüft wird: Analyse → «Rennen» öffnet ein Blatt mit der Liste nach Jahr (Datum, Name, Zeit, Chip «offiziell»), Vergleich der Reihe als Zeile oben; Einzelblatt mit grosser Zeit, Chip,
Kennzahlen und den Zeilen «Aufzeichnung und Quelle» und «Abschnitte und Verlauf»; Verlauf aus den Sekundenwerten; Vergleich der Reihe mit «Verlauf übereinanderlegen»; Rennen eintragen
(Fehler ohne Aktivität, dann speichern), ändern, löschen mit Rückfrage; «Alle Details ansehen» führt zur bisherigen Seite; nichts läuft über den Rand; kein NaN; helle Ansicht. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_rennen_blatt")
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
            s.locator('[data-ziel="rennen"]').scroll_into_view_if_needed()
            s.locator('[data-ziel="rennen"]').click()
            warte_art(s, "rb-haupt")

        ctx = br.new_context(viewport={"width": 430, "height": 932}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2)
        s = seite_oeffnen(ctx)

        # ---- Hauptblatt
        pruefe("Analyse: Zeile «Rennen»", s.locator('[data-ziel="rennen"]').count() == 1)
        oeffnen(s)
        s.wait_for_timeout(300)
        s.screenshot(path=str(BILDER / "haupt.png"))
        ov = s.locator("#v59-ov")
        pruefe("Haupt: Titel «Rennen»", ov.locator("h2").inner_text().strip() == "Rennen")
        pruefe("Haupt: drei Rennen als Zeilen", ov.locator("[data-rb-r]").count() == 3, str(ov.locator("[data-rb-r]").count()))
        pruefe("Haupt: Jahre als Überschriften, neuestes zuerst", ov.locator(".ra-h").all_inner_texts()[:3] == ["Vergleich", "2024", "2023"], str(ov.locator(".ra-h").all_inner_texts()))
        pruefe("Haupt: Vergleich der Reihe als Zeile oben", ov.locator("[data-rb-serie]").count() == 1 and "2 Teilnahmen" in ov.locator("[data-rb-serie]").inner_text())
        pruefe("Haupt: Chip «offiziell» bei den beiden Fahrten", ov.locator(".ab-chip", has_text="offiziell").count() == 2)
        pruefe("Haupt: Zeit rechts in jeder Zeile", all(re.search(r"\d:\d\d:\d\d", z) for z in ov.locator("[data-rb-r]").all_inner_texts()))
        pruefe("Haupt: «Alle Details ansehen» und Pille «+ Rennen eintragen»", ov.locator(".td-detail").count() == 1 and ov.locator("[data-rb-neu]").count() == 1)
        sauber(s, "Haupt")

        # ---- Einzelblatt eines Rennens mit offizieller Zeit
        ov.locator("[data-rb-r]").first.click()
        warte_art(s, "rb-rennen")
        s.wait_for_timeout(300)
        s.screenshot(path=str(BILDER / "einzel.png"))
        pruefe("Einzel: grosse Zeit", re.fullmatch(r"\d:\d\d:\d\d", s.locator("#v59-ov .rb-zeit").inner_text().strip()) is not None, s.locator("#v59-ov .rb-zeit").inner_text())
        pruefe("Einzel: Chip «Offiziell»", s.locator("#v59-ov .rb-kopf .ab-chip", has_text="Offiziell").count() == 1)
        pruefe("Einzel: Kennzahlen Distanz und Geschwindigkeit", all(x in text(s) for x in ("Distanz", "Ø Geschwindigkeit")), text(s)[:300])
        pruefe("Einzel: Zeilen «Abschnitte und Verlauf» und «Aufzeichnung und Quelle»", s.locator('#v59-ov [data-rb-u="verlauf"]').count() == 1 and s.locator('#v59-ov [data-rb-u="quelle"]').count() == 1)
        pruefe("Einzel: Pille «Ändern»", s.locator("#v59-ov [data-rb-aendern]").count() == 1)
        sauber(s, "Einzel")

        # ---- Quelle
        s.locator('#v59-ov [data-rb-u="quelle"]').click()
        warte_art(s, "rb-quelle")
        t = text(s)
        pruefe("Quelle: offizielle Zeit und Aufzeichnung", "Offizielle Zeit" in t and "Aufzeichnung" in t and "Aktivitäten" in t, t[:300])
        pruefe("Quelle: Aktivität öffnen", s.locator("#v59-ov [data-ex]").count() >= 1)
        sauber(s, "Quelle")
        zurueck(s, "rb-rennen")

        # ---- Verlauf aus den Sekundenwerten
        s.locator('#v59-ov [data-rb-u="verlauf"]').click()
        warte_art(s, "rb-verlauf")
        pruefe("Verlauf: Knopf «Verlauf anzeigen»", s.locator("#v59-ov [data-rb-vl-knopf]").count() >= 1)
        s.locator("#v59-ov [data-rb-vl-knopf]").first.click()
        s.wait_for_function("() => { const f = document.querySelector('#v59-ov [data-rb-vl]'); return f && !f.innerText.includes('Lade die Sekundenwerte'); }", timeout=8000)
        s.wait_for_timeout(300)
        s.screenshot(path=str(BILDER / "verlauf.png"))
        pruefe("Verlauf: Ergebnis statt Ladehinweis (Grafik oder klare Meldung)", "Verlauf anzeigen" not in s.locator("#v59-ov [data-rb-vl]").first.inner_text() and s.locator("#v59-ov [data-rb-vl]").first.inner_text().strip() != "", s.locator("#v59-ov [data-rb-vl]").first.inner_text()[:200])
        sauber(s, "Verlauf")
        zurueck(s, "rb-rennen")
        zurueck(s, "rb-haupt")

        # ---- Vergleich der Reihe
        s.locator("#v59-ov [data-rb-serie]").click()
        warte_art(s, "rb-serie")
        s.screenshot(path=str(BILDER / "serie.png"))
        pruefe("Serie: zwei Teilnahmen, neueste zuerst", s.locator("#v59-ov [data-rb-r]").count() == 2 and "Juni 2024" in s.locator("#v59-ov [data-rb-r]").first.inner_text(), s.locator("#v59-ov [data-rb-r]").first.inner_text())
        pruefe("Serie: Unterschied in Klammern", "(" in s.locator("#v59-ov [data-rb-r]").first.inner_text())
        pruefe("Serie: Zeile «Verlauf übereinanderlegen»", s.locator("#v59-ov [data-rb-ue]").count() == 1)
        sauber(s, "Serie")
        s.locator("#v59-ov [data-rb-ue]").click()
        warte_art(s, "rb-ueber")
        s.wait_for_function("() => { const f = document.querySelector('#v59-ov [data-rb-ue-feld]'); return f && !f.innerText.includes('Lade die Sekundenwerte'); }", timeout=8000)
        s.wait_for_timeout(300)
        s.screenshot(path=str(BILDER / "ueber.png"))
        pruefe("Übereinander: Achse wählbar oder klare Meldung", s.locator("#v59-ov [data-rb-modus]").count() == 2 or s.locator("#v59-ov [data-rb-nochmal]").count() == 1, s.locator("#v59-ov [data-rb-ue-feld]").inner_text()[:200])
        if s.locator("#v59-ov [data-rb-modus]").count() == 2:
            s.locator('#v59-ov [data-rb-modus="dist"]').click()
            s.wait_for_timeout(200)
            pruefe("Übereinander: «Nach Distanz» gewählt", s.locator('#v59-ov [data-rb-modus="dist"]').get_attribute("aria-pressed") == "true")
        sauber(s, "Übereinander")
        zurueck(s, "rb-serie")
        s.locator("#v59-ov [data-rb-r]").first.click()
        warte_art(s, "rb-rennen")
        zurueck(s, "rb-haupt")

        # ---- Lauf: Einordnung
        s.locator("#v59-ov [data-rb-r]", has_text="Halbmarathon").click()
        warte_art(s, "rb-rennen")
        s.screenshot(path=str(BILDER / "lauf.png"))
        pruefe("Lauf: Kennzahl Ø Tempo", "Ø Tempo" in text(s))
        if s.locator('#v59-ov [data-rb-u="einordnung"]').count():
            s.locator('#v59-ov [data-rb-u="einordnung"]').click()
            warte_art(s, "rb-einordnung")
            pruefe("Einordnung: Satz und Fuss «nicht gegen die Zonen am Renntag»", "nicht gegen die Zonen am Renntag" in text(s), text(s)[:200])
            sauber(s, "Einordnung")
            zurueck(s, "rb-rennen")
        zurueck(s, "rb-haupt")

        # ---- Rennen eintragen
        s.locator("#v59-ov [data-rb-neu]").click()
        warte_art(s, "rb-form")
        s.wait_for_timeout(200)
        pruefe("Eintragen: Titel und Felder", "Rennen eintragen" in s.locator("#v59-ov h2").inner_text() and s.locator('#v59-ov input[name="name"]').count() == 1)
        pruefe("Eintragen: Sportart als drei Chips", s.locator("#v59-ov [data-rb-sport]").count() == 3)
        s.locator("#v59-ov [data-rb-speichern]").click()
        s.wait_for_timeout(300)
        pruefe("Eintragen: ohne Angaben eine Fehlermeldung", s.locator("#v59-ov [data-rb-fehler]").is_visible() and "Namen" in s.locator("#v59-ov [data-rb-fehler]").inner_text(), s.locator("#v59-ov [data-rb-fehler]").inner_text())
        # ein Tag mit einer Lauf-Aktivität, die zu keinem Rennen gehört
        akt = s.evaluate("""() => { const C = window.V5UI.C, benutzt = new Set(); (window.RNUI.liste() || []).forEach((r) => (r.aktivitaeten || []).forEach((a) => benutzt.add(String(a))));
          const a = (C.D.activities || []).filter((x) => x.sport === 'lauf' && x.date && !benutzt.has(String(x.id))).sort((p, q) => q.date.localeCompare(p.date))[0]; return a ? { id: String(a.id), date: a.date } : null; }""")
        pruefe("Demo: freie Lauf-Aktivität gefunden", akt is not None, str(akt))
        s.fill('#v59-ov input[name="name"]', "Testlauf Durchklick")
        s.fill('#v59-ov input[name="datum"]', akt["date"])
        s.locator('#v59-ov [data-rb-sport="lauf"]').click()
        s.wait_for_timeout(300)
        pruefe("Eintragen: Sportart gewählt, Aktivität des Tages vorgewählt", s.locator('#v59-ov [data-rb-sport="lauf"]').get_attribute("aria-pressed") == "true" and s.locator('#v59-ov input[name="akt"]:checked').count() >= 1, str(s.locator('#v59-ov input[name="akt"]').count()))
        s.fill('#v59-ov input[name="off_zeit"]', "1:59:59")
        pruefe("Eintragen: Feld «Name der neuen Reihe» zuerst versteckt", not s.locator("#v59-ov [data-rb-neu-reihe]").is_visible())
        s.select_option('#v59-ov select[name="serie"]', "__neu")
        s.wait_for_timeout(200)
        pruefe("Eintragen: «Neue Reihe …» zeigt das Namensfeld", s.locator("#v59-ov [data-rb-neu-reihe]").is_visible())
        s.fill('#v59-ov input[name="serie_name"]', "Testreihe Durchklick")
        s.screenshot(path=str(BILDER / "eintragen.png"))
        sauber(s, "Eintragen")
        s.locator("#v59-ov [data-rb-speichern]").click()
        warte_art(s, "rb-rennen")
        pruefe("Eintragen: nach dem Speichern das Einzelblatt, Zeit 1:59:59", s.locator("#v59-ov .rb-zeit").inner_text().strip() == "1:59:59" and "Testlauf Durchklick" in s.locator("#v59-ov h2").inner_text(), s.locator("#v59-ov h2").inner_text())
        zurueck(s, "rb-haupt")
        pruefe("Haupt: neues Rennen in der Liste (vier Zeilen)", s.locator("#v59-ov [data-rb-r]").count() == 4 and "Testlauf Durchklick" in text(s))

        # ---- Ändern und Löschen
        s.locator("#v59-ov [data-rb-r]", has_text="Testlauf Durchklick").click()
        warte_art(s, "rb-rennen")
        s.locator("#v59-ov [data-rb-aendern]").click()
        warte_art(s, "rb-form")
        pruefe("Ändern: Felder sind gefüllt", s.locator('#v59-ov input[name="name"]').input_value() == "Testlauf Durchklick" and s.locator('#v59-ov input[name="off_zeit"]').input_value() == "1:59:59")
        pruefe("Ändern: neue Reihe ist gewählt und trägt den Namen", s.locator('#v59-ov select[name="serie"] option:checked').inner_text().strip() == "Testreihe Durchklick", s.locator('#v59-ov select[name="serie"] option:checked').inner_text())
        s.fill('#v59-ov input[name="name"]', "Testlauf geändert")
        s.locator("#v59-ov [data-rb-speichern]").click()
        warte_art(s, "rb-rennen")
        pruefe("Ändern: neuer Name im Einzelblatt", "Testlauf geändert" in s.locator("#v59-ov h2").inner_text())
        s.locator("#v59-ov [data-rb-aendern]").click()
        warte_art(s, "rb-form")
        s.locator("#v59-ov [data-rb-frage]").click()
        s.wait_for_timeout(250)
        pruefe("Löschen: Rückfrage mit «Wirklich löschen» und «Behalten»", s.locator("#v59-ov [data-rb-weg]").count() == 1 and s.locator("#v59-ov [data-rb-nicht]").count() == 1)
        pruefe("Löschen: Eingaben bleiben beim Rückfragen erhalten", s.locator('#v59-ov input[name="name"]').input_value() == "Testlauf geändert")
        s.locator("#v59-ov [data-rb-nicht]").click()
        s.wait_for_timeout(250)
        pruefe("Löschen: «Behalten» nimmt die Rückfrage zurück", s.locator("#v59-ov [data-rb-frage]").count() == 1)
        s.locator("#v59-ov [data-rb-frage]").click()
        s.wait_for_timeout(200)
        s.locator("#v59-ov [data-rb-weg]").click()
        warte_art(s, "rb-haupt")
        pruefe("Löschen: wieder drei Rennen", s.locator("#v59-ov [data-rb-r]").count() == 3 and "Testlauf" not in text(s))

        # ---- Alle Details ansehen → bisherige Seite
        s.locator("#v59-ov .td-detail").click()
        s.wait_for_selector("#view-rennen:not([hidden]) .rn-karte", timeout=8000)
        pruefe("Alle Details: bisherige Seite «Rennen» offen, drei Karten", s.locator("#view-rennen .rn-karte").count() == 3, str(s.locator("#view-rennen .rn-karte").count()))
        s.screenshot(path=str(BILDER / "alte-seite.png"))

        # ---- helle Ansicht
        ctx2 = br.new_context(viewport={"width": 430, "height": 932}, color_scheme="light", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2)
        h = seite_oeffnen(ctx2)
        oeffnen(h)
        h.wait_for_timeout(300)
        h.screenshot(path=str(BILDER / "haupt-hell.png"))
        sauber(h, "Hell: Haupt")
        h.locator("#v59-ov [data-rb-r]").first.click()
        warte_art(h, "rb-rennen")
        h.screenshot(path=str(BILDER / "einzel-hell.png"))
        sauber(h, "Hell: Einzel")
        br.close()

    pruefe("Konsole: keine Fehler", not konsole, "; ".join(konsole[:3]))
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
