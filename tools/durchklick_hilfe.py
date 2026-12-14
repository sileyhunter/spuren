"""Durchklick-Test Hilfe im Profil (V9.99.85, hilfe-1.0): Chrome headless gegen demo.html (iPhone-Format, erfundene Demo-Daten), dunkel und hell.

Aufruf im Repository: python3 -I tools/durchklick_hilfe.py [Ordner für Bilder]
Geprüft wird: Zeile «Hilfe» steht einmal in der Profil-Hauptliste; sie öffnet das Blatt mit Suchfeld und «Häufigen Fragen»; die Frage «wie rechnest du Trainingsscore» zeigt die
Antwort zur Trainingslast mit Knopf ins Wissen, der das Kapitel aufklappt; ein Vorschlag füllt das Suchfeld; «krank» führt zum Status-Blatt, «hell dunkel» zu den Einstellungen,
«Woche X von Y» zu Heute; ohne Treffer steht ein Hinweis; Tippflächen mindestens 44 px, nichts läuft seitlich über, keine Kürzel wie «last-2.1» im Text, Farben lesbar.
Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_hilfe")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG
KUERZEL = re.compile(r"\b[a-z]+(?:-[a-z]+)*-\d+\.\d+(?:\.\d+)?\b")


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
            s.goto(f"http://127.0.0.1:{port}/demo.html#profil")
            s.wait_for_selector("#profil-seite .pf-kopf", timeout=15000)
            s.wait_for_timeout(500)
            if modus == "light":
                s.evaluate("() => { document.documentElement.dataset.theme = 'light'; }")

            def oeffne():
                s.click('#profil-seite [data-esz="hilfe"]')
                s.wait_for_selector("#v59-ov #hilfe-suche", timeout=8000)

            def frage(text):
                s.fill("#hilfe-suche", text)
                s.wait_for_timeout(150)

            liste = s.eval_on_selector_all("#profil-seite [data-esz]", "els => els.map((e) => e.dataset.esz)")
            pruefe(f"{M}: Profil-Hauptliste hat «Hilfe» genau einmal", liste.count("hilfe") == 1, str(liste))
            pruefe(f"{M}: «Hilfe» steht unter «Wissen»", liste.index("hilfe") == liste.index("wissen") + 1, str(liste))
            oeffne()
            ov = s.inner_text("#v59-ov")
            pruefe(f"{M}: Blatt «Hilfe» mit Suchfeld und Beispiel im Platzhalter", "Hilfe" in ov and "Trainingsscore" in (s.get_attribute("#hilfe-suche", "placeholder") or ""), ov[:120])
            chips = s.locator("#v59-ov .hilfe-chip").all_inner_texts()
            pruefe(f"{M}: «Häufige Fragen» als Pillen (mindestens sechs)", len(chips) >= 6 and "Trainingslast" in chips and "CSS" in chips, str(chips))
            s.screenshot(path=str(BILDER / f"hilfe-start-{modus}.png"))

            frage("wie rechnest du Trainingsscore")
            k = s.locator("#hilfe-liste .hilfe-t")
            pruefe(f"{M}: «wie rechnest du Trainingsscore» findet genau eine Antwort", k.count() == 1, str(k.count()))
            txt = k.first.inner_text()
            pruefe(f"{M}: Antwort nennt Trainingslast, Formel (× 100) und die Schwelle", "Trainingslast" in txt and "× 100" in txt and "Schwelle" in txt, txt[:200])
            pruefe(f"{M}: Statuszeile meldet «1 Antwort für …»", "1 Antwort" in s.inner_text("#hilfe-status"), s.inner_text("#hilfe-status"))
            pruefe(f"{M}: kein Kürzel wie «last-2.1» im Text", not KUERZEL.search(txt), txt)
            s.screenshot(path=str(BILDER / f"hilfe-antwort-{modus}.png"))

            kasten = s.evaluate("() => { const b = document.querySelector('#v59-ov .te-box'); return [b.scrollWidth, b.clientWidth]; }")
            pruefe(f"{M}: nichts läuft seitlich über", kasten[0] <= kasten[1] + 1, str(kasten))
            hoehen = s.eval_on_selector_all("#v59-ov .hilfe-ziel, #v59-ov .hilfe-chip", "els => els.map((e) => Math.round(e.getBoundingClientRect().height))")
            pruefe(f"{M}: Tippflächen (Knöpfe und Pillen) mindestens 44 px hoch", hoehen and min(hoehen) >= 44, str(hoehen))
            farben = s.evaluate("""() => { const t = document.querySelector('#v59-ov .hilfe-t'); const h = t.querySelector('h3');
              const c = (x) => getComputedStyle(x).color, b = getComputedStyle(t).backgroundColor; return [c(h), b, c(t.querySelector('.hilfe-ziel'))]; }""")
            pruefe(f"{M}: Titel und Knopf haben andere Farbe als die Karte", farben[0] != farben[1] and farben[2] != farben[1], str(farben))

            s.click('#v59-ov .hilfe-ziel[data-wissen="last"]')
            s.wait_for_selector("#ws-last[open]", timeout=8000)
            pruefe(f"{M}: «Im Wissen lesen» schliesst das Blatt und klappt das Kapitel «Trainingslast» auf", s.locator("#v59-ov").is_hidden() and s.evaluate("() => location.hash") == "#wissen", s.evaluate("() => location.hash"))
            s.screenshot(path=str(BILDER / f"hilfe-wissen-{modus}.png"))

            s.evaluate("() => { location.hash = '#profil'; }")
            s.wait_for_selector("#profil-seite .pf-kopf", timeout=8000)
            oeffne()
            s.click('#v59-ov .hilfe-chip[data-hilfe-frage="CSS"]')
            s.wait_for_timeout(200)
            pruefe(f"{M}: Pille «CSS» füllt das Suchfeld und zeigt die Antwort zum Schwimmtempo", s.input_value("#hilfe-suche") == "CSS" and "400 m" in s.inner_text("#hilfe-liste"), s.inner_text("#hilfe-liste")[:100])
            frage("")
            pruefe(f"{M}: leeres Suchfeld zeigt wieder die Vorschläge", s.locator("#v59-ov .hilfe-chip").count() >= 6 and s.inner_text("#hilfe-status") == "")

            frage("Ermüdung")
            a = s.eval_on_selector_all("#hilfe-liste .hilfe-t", "els => els.map((e) => e.dataset.hilfeId)")
            frage("ermuedung")
            b = s.eval_on_selector_all("#hilfe-liste .hilfe-t", "els => els.map((e) => e.dataset.hilfeId)")
            pruefe(f"{M}: «Ermüdung» und «ermuedung» finden dasselbe, Fitness und Form zuerst", a == b and a[:1] == ["form"], f"{a} {b}")
            frage("zonne")
            pruefe(f"{M}: Tippfehler «zonne» findet die Zonen", s.eval_on_selector_all("#hilfe-liste .hilfe-t", "els => els.map((e) => e.dataset.hilfeId)")[:1] == ["zonen"])

            frage("xyzabc")
            pruefe(f"{M}: ohne Treffer steht «Nichts gefunden» mit Weg ins Wissen", "Nichts gefunden" in s.inner_text("#hilfe-status") and s.locator('#hilfe-liste [data-wissen=""]').count() == 1)
            s.screenshot(path=str(BILDER / f"hilfe-leer-{modus}.png"))

            frage("ich bin krank")
            s.click('#v59-ov [data-hilfe-ziel="profil:status"]')
            s.wait_for_timeout(700)
            st = s.inner_text("#v59-ov")
            pruefe(f"{M}: «krank» → «Status ändern» öffnet das Status-Blatt mit allen Zuständen", all(w in st for w in ("Aktiv", "Krank", "Verletzt", "Pause")), st[:140])
            s.keyboard.press("Escape")
            s.wait_for_timeout(300)

            oeffne()
            frage("hell dunkel")
            s.click('#v59-ov [data-hilfe-ziel="profil:einstellungen"]')
            s.wait_for_selector("#v59-ov .es-liste", timeout=8000)
            pruefe(f"{M}: «hell dunkel» → Einstellungen mit «Darstellung»", "Darstellung" in s.inner_text("#v59-ov"), s.inner_text("#v59-ov")[:100])
            s.keyboard.press("Escape")
            s.wait_for_timeout(300)

            oeffne()
            frage("Woche X von Y")
            s.click('#v59-ov [data-hilfe-ziel="tab:heute"]')
            s.wait_for_timeout(500)
            pruefe(f"{M}: «Woche X von Y» → «Heute» öffnen wechselt die Ansicht, Blatt zu", s.evaluate("() => location.hash") == "#heute" and s.locator("#v59-ov").is_hidden(), s.evaluate("() => location.hash"))

            s.evaluate("() => { location.hash = '#profil'; }")
            s.wait_for_selector("#profil-seite .pf-kopf", timeout=8000)
            oeffne(); s.click("#v59-ov [data-x]"); s.wait_for_timeout(250)
            oeffne(); s.click("#v59-ov [data-x]"); s.wait_for_timeout(250)
            oeffne(); frage("hrv")
            n = s.locator("#hilfe-liste .hilfe-t").count()
            s.click('#v59-ov [data-wissen="erholung"]')
            s.wait_for_selector("#ws-erholung[open]", timeout=8000)
            pruefe(f"{M}: nach mehrmaligem Öffnen und Schliessen genau eine Antwort, ein Klick = ein Sprung", n == 1 and s.evaluate("() => location.hash") == "#wissen", str(n))
            s.close()
        ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK HILFE: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
