"""Durchklick-Test «Tagebuch, Bibliothek und Labor» (V9.99.54, filterwahl-1.0, tagebuch-3.0, labor-blatt-1.0): Chrome headless gegen demo.html (iPhone-Format, erfundene Demo-Daten).

Aufruf im Repository: python3 -I tools/durchklick_labor_tagebuch.py [Ordner für Bilder]
Geprüft wird: Tagebuch (Wochenstunden als h:mm in einer Zeile, Pille unten rechts «Alle Sportarten», Blatt mit allen sieben Möglichkeiten, Wahl filtert Serie und Liste und bleibt gemerkt,
Liste im Stil der Trainingsdaten, Zeile öffnet den Explorer); Bibliothek (Pille «Alle Stufen», Blatt mit fünf Möglichkeiten, Wahl filtert die Liste); Labor (nur das Menü, Karten ausgeblendet;
Datenbasis als Blatt mit Ergebnis und acht Kennzahlen (V9.99.97: plus «Überlappende Einheiten» und «Last nach Puls»), Einzelprüfungen und Regeln und Versionen als Listen und Zurück; Modellversionen mit Export-Knopf; die drei Enduco-Karten als Blatt und
nach dem Schliessen wieder an ihrem Platz); nichts läuft über den Rand; kein NaN; helle Ansicht. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_labor_tagebuch")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG
CHART = eval(re.search(r"^CHART = (.*)$", (ROOT / "tools" / "durchklick_erholung.py").read_text(), re.M).group(1))   # Attrappe für Chart.js (Netz gesperrt)
KEIN_MUELL = re.compile(r"NaN|undefined|Infinity|\[object")
KARTEN = ["db-card", "method-card", "mo-woche-card", "vg-card", "v56-plan-card"]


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

        def seite_oeffnen(ctx, ansicht):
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
            s.goto(f"http://127.0.0.1:{port}/demo.html#{ansicht}")
            s.wait_for_timeout(2000)
            return s

        def warte_art(s, a):
            s.wait_for_selector(f'#v59-ov[data-art="{a}"]', timeout=6000)
            s.wait_for_timeout(200)

        def art(s):
            return s.evaluate("() => document.getElementById('v59-ov').dataset.art")

        def blatt_text(s):
            return s.locator("#v59-ov").inner_text()

        def sauber(s, name, wurzel="#v59-ov .td-wrap"):
            t = blatt_text(s)
            pruefe(f"{name}: kein NaN oder undefined", not KEIN_MUELL.search(t), t[:160])
            w = s.evaluate("(sel) => { const e = document.querySelector(sel); return e ? [e.scrollWidth, e.clientWidth] : [0, 0]; }", wurzel)
            pruefe(f"{name}: nichts läuft über den Rand", w[0] <= w[1] + 1, str(w))

        def schliessen(s):
            s.keyboard.press("Escape")
            s.wait_for_timeout(350)

        def pille(s, ansicht):
            return s.locator(f"#view-{ansicht} .fw-pille")

        ctx = br.new_context(viewport={"width": 430, "height": 932}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2)

        # ================= Tagebuch =================
        s = seite_oeffnen(ctx, "tagebuch")
        s.screenshot(path=str(BILDER / "tagebuch.png"))
        stunden = s.locator("#view-tagebuch .v53-wk b").all_inner_texts()
        pruefe("Tagebuch: Wochenstunden als h:mm", len(stunden) >= 8 and all(re.fullmatch(r"\d{1,2}:\d{2}|h", t.strip()) for t in stunden), str(stunden[:4]))
        hoehe = s.evaluate("() => [...document.querySelectorAll('#view-tagebuch .v53-wk:not(.head) b')].map((b) => b.getBoundingClientRect().height)")
        pruefe("Tagebuch: Stunden stehen in einer Zeile", hoehe and max(hoehe) < 22, str(hoehe[:3]))
        pruefe("Tagebuch: keine Auswahlliste mehr, dafür die Pille", s.locator("#tb-sport").count() == 0 and pille(s, "tagebuch").count() == 1)
        pruefe("Tagebuch: Pille zeigt «Alle Sportarten»", "Alle Sportarten" in pille(s, "tagebuch").inner_text())
        b = pille(s, "tagebuch").bounding_box()
        pruefe("Tagebuch: Pille sitzt unten rechts im Bild", b and b["x"] + b["width"] <= 430 and b["x"] > 215 and 700 < b["y"] < 900, str(b))
        liste = s.locator("#view-tagebuch .td-liste .td-e")
        pruefe("Tagebuch: Aktivitätenliste im Stil der Trainingsdaten", liste.count() >= 5)
        erste = liste.first.inner_text()
        pruefe("Tagebuch: Zeile mit Datum, Zeit, Dauer und TL", re.search(r"(Mo|Di|Mi|Do|Fr|Sa|So) \d+\.\d+\.", erste) and re.search(r"\d+ min|\d+ h", erste), erste)
        n_alle = liste.count()
        serie_alle = s.locator("#v53-streak").inner_text()
        pille(s, "tagebuch").click()
        warte_art(s, "filter-wahl")
        s.screenshot(path=str(BILDER / "tagebuch-sportwahl.png"))
        zeilen = s.locator("#v59-ov .fw-sw")
        pruefe("Sportwahl: sieben Zeilen (alle Sportarten und sechs Sportarten)", zeilen.count() == 7, str(zeilen.count()))
        namen = [t.strip() for t in s.locator("#v59-ov .fw-sw b").all_inner_texts()]
        pruefe("Sportwahl: Ski und Wandern stehen zur Wahl", any("Ski" in n for n in namen) and any("Wandern" in n for n in namen), str(namen))
        pruefe("Sportwahl: genau eine Zeile gewählt", s.locator('#v59-ov .fw-sw[aria-checked="true"]').count() == 1)
        sauber(s, "Sportwahl", "#v59-ov .sv-sw-liste")
        s.locator("#v59-ov .fw-sw", has_text="Lauf").click()
        s.wait_for_timeout(500)
        pruefe("Sportwahl: Blatt schliesst nach der Wahl", s.evaluate("() => document.getElementById('v59-ov').hidden"))
        pruefe("Tagebuch: Pille zeigt «Lauf»", "Lauf" in pille(s, "tagebuch").inner_text())
        pruefe("Tagebuch: Serie nennt die Sportart", "Lauf-Training" in s.locator("#v53-streak").inner_text(), s.locator("#v53-streak").inner_text())
        pruefe("Tagebuch: Liste gefiltert", 0 < s.locator("#view-tagebuch .td-liste .td-e").count() < n_alle, f"{s.locator('#view-tagebuch .td-liste .td-e').count()} von {n_alle}")
        pruefe("Tagebuch: Legende nur noch mit der gewählten Sportart", s.locator("#view-tagebuch .tb-legende span").count() == 1)
        s.screenshot(path=str(BILDER / "tagebuch-lauf.png"))
        gemerkt = s.evaluate("() => localStorage.getItem('demo.sf.tb.sport') || localStorage.getItem('sf.tb.sport')")
        pruefe("Tagebuch: Wahl wird auf dem Gerät gemerkt", gemerkt == '"lauf"', str(gemerkt))   # (die Demo liest den Wert beim Laden ohne Vorsilbe «demo.»; in der echten Seite gibt es sie nicht)
        # zurück auf alle
        pille(s, "tagebuch").click(); warte_art(s, "filter-wahl")
        s.locator("#v59-ov .fw-sw").first.click()
        s.wait_for_timeout(400)
        pruefe("Tagebuch: «Alle Sportarten» stellt die Serie wieder her", s.locator("#v53-streak").inner_text() == serie_alle and s.locator("#view-tagebuch .td-liste .td-e").count() == n_alle)
        # Zurück-Knopf ändert nichts
        pille(s, "tagebuch").click(); warte_art(s, "filter-wahl")
        s.locator("#v59-ov .btn-zurueck").click(); s.wait_for_timeout(400)
        pruefe("Sportwahl: Zurück lässt die Auswahl unverändert", "Alle Sportarten" in pille(s, "tagebuch").inner_text())
        # Zeile öffnet die Einheit
        s.locator("#view-tagebuch .td-liste .td-e").first.click()
        s.wait_for_timeout(900)
        pruefe("Tagebuch: Zeile öffnet die Einheit im Explorer", s.evaluate("() => { const e = document.getElementById('ex'); return !!e && !e.hidden; }"))
        s.keyboard.press("Escape"); s.wait_for_timeout(400)
        # am Seitenende verdeckt die Pille nichts
        s.evaluate("() => { const v = document.getElementById('view-tagebuch'); v.scrollTop = v.scrollHeight; }")
        s.wait_for_timeout(300)
        letzte = s.evaluate("() => { const l = [...document.querySelectorAll('#view-tagebuch .td-liste .td-e')].pop(), p = document.querySelector('#view-tagebuch .fw-pille'); return [l.getBoundingClientRect().bottom, p.getBoundingClientRect().top]; }")
        pruefe("Tagebuch: am Seitenende liegt die Pille unter der letzten Zeile (nichts verdeckt)", letzte[0] <= letzte[1] + 1, str(letzte))
        s.screenshot(path=str(BILDER / "tagebuch-ende.png"))
        s.close()

        # ================= Bibliothek =================
        s = seite_oeffnen(ctx, "bibliothek")
        s.screenshot(path=str(BILDER / "bibliothek.png"))
        pruefe("Bibliothek: keine Auswahlliste mehr, dafür die Pille «Alle Stufen»", s.locator("#bib-stufe").count() == 0 and "Alle Stufen" in pille(s, "bibliothek").inner_text())
        n0 = s.locator("#bib-liste .bib-e").count()
        pille(s, "bibliothek").click(); warte_art(s, "filter-wahl")
        s.screenshot(path=str(BILDER / "bibliothek-stufenwahl.png"))
        pruefe("Stufenwahl: fünf Zeilen", s.locator("#v59-ov .fw-sw").count() == 5, str(s.locator("#v59-ov .fw-sw").count()))
        s.locator("#v59-ov .fw-sw", has_text="Schwelle").click()
        s.wait_for_timeout(500)
        pruefe("Bibliothek: Pille zeigt «Schwelle»", "Schwelle" in pille(s, "bibliothek").inner_text())
        n1 = s.locator("#bib-liste .bib-e").count()
        pruefe("Bibliothek: Liste nach der Wahl noch gefüllt", n1 > 0, f"{n1} von {n0}")
        pruefe("Bibliothek: jede Zeile trägt die Stufe «Schwelle»", all("Schwelle" in t for t in s.locator("#bib-liste .bib-e").all_inner_texts()))
        pruefe("Bibliothek: Suchfeld nimmt die ganze Breite", s.evaluate("() => document.getElementById('bib-suche').getBoundingClientRect().width") > 300)
        s.close()

        # ================= Labor =================
        s = seite_oeffnen(ctx, "labor")
        s.screenshot(path=str(BILDER / "labor.png"))
        pruefe("Labor: sieben Einträge im Menü", s.locator("#v7-labor [data-ziel]").count() == 7)
        sichtbar = s.evaluate("(ids) => ids.map((i) => { const e = document.getElementById(i); return e && e.offsetParent !== null; })", KARTEN)
        pruefe("Labor: die Karten stehen nicht mehr auf der Seite", not any(sichtbar), str(sichtbar))
        h = s.evaluate("() => document.getElementById('view-labor').scrollHeight")
        pruefe("Labor: Seite ist nur das Menü (kurz)", h < 1100, str(h))

        def menue(name):
            s.locator("#v7-labor button", has_text=name).first.click()
            s.wait_for_timeout(500)

        def an_ihrem_platz():
            return s.evaluate("(ids) => ids.map((i) => { const e = document.getElementById(i); return !!e && e.parentElement.classList.contains('dash'); })", KARTEN)

        # Datenbasis
        menue("Datenbasis und Prüfung")
        pruefe("Datenbasis: eigenes Blatt", art(s) == "labor-db")
        t = blatt_text(s)
        pruefe("Datenbasis: Ergebnis als Chip", re.search(r"Bestanden|Nicht bestanden", t) is not None, t[:120])
        pruefe("Datenbasis: acht Kennzahlen (inkl. Überlappende Einheiten, Last nach Puls)", s.locator("#v59-ov .la-z").count() == 8, str(s.locator("#v59-ov .la-z").count()))
        pruefe("Datenbasis: zwei Zeilen mit ›", s.locator("#v59-ov [data-la]").count() == 2)
        sauber(s, "Datenbasis")
        s.screenshot(path=str(BILDER / "labor-datenbasis.png"))
        s.locator('#v59-ov [data-la="ref"]').click(); warte_art(s, "labor-liste")
        pruefe("Einzelprüfungen: Liste mit Abweichung und Stufen", s.locator("#v59-ov .la-e").count() >= 1 and "Bewegungszeit" in blatt_text(s) and "%" in blatt_text(s))
        sauber(s, "Einzelprüfungen")
        s.screenshot(path=str(BILDER / "labor-einzel.png"))
        s.locator("#v59-ov .btn-zurueck").click(); warte_art(s, "labor-db")
        pruefe("Einzelprüfungen: Zurück führt zur Datenbasis", s.locator("#v59-ov .la-z").count() == 8)
        s.locator('#v59-ov [data-la="ver"]').click(); warte_art(s, "labor-liste")
        pruefe("Regeln und Versionen: Liste mit Versionen", s.locator("#v59-ov .la-e").count() >= 1 and re.search(r"\d\.\d", blatt_text(s)) is not None)
        sauber(s, "Regeln und Versionen")
        schliessen(s)
        pruefe("Datenbasis: Tabellen sind nach dem Schliessen wieder in der Karte", s.evaluate("() => !!document.querySelector('#db-card #t-ref') && !!document.querySelector('#db-card #t-ver')"))

        # Modellversionen mit Export
        menue("Modellversionen und Rechennachweis")
        pruefe("Modellversionen: Blatt als Liste", art(s) == "labor-modelle" and s.locator("#v59-ov .la-e").count() >= 3)
        pruefe("Modellversionen: Export-Knopf", s.locator('#v59-ov [data-la="proof"]').count() == 1)
        sauber(s, "Modellversionen")
        s.screenshot(path=str(BILDER / "labor-modelle.png"))
        schliessen(s)

        # die drei Karten im Blatt
        for name, titel in [("Woche nach Modell und Enduco", "Woche nach Modell"), ("Vorschlag und Enduco über die Wochen", "Vorschlag und Enduco über die Wochen"), ("Enduco-Workouts auf der Uhr", "Enduco-Workouts auf der Uhr")]:
            menue(name)
            pruefe(f"{titel}: Blatt mit der Karte", art(s) == "labor-karte" and s.locator("#v59-ov h2").first.inner_text().strip() == titel, art(s))
            pruefe(f"{titel}: Karte steht im Blatt", s.evaluate("() => !!document.querySelector('#v59-ov .la-wrap .card')"))
            sauber(s, titel)
            s.screenshot(path=str(BILDER / f"labor-{titel[:5].lower().replace(' ', '')}.png"))
            schliessen(s)
            pruefe(f"{titel}: nach dem Schliessen alle Karten wieder an ihrem Platz", all(an_ihrem_platz()), str(an_ihrem_platz()))

        # eine Woche im Verlauf antippen öffnet «Woche nach Modell»
        menue("Vorschlag und Enduco über die Wochen")
        if s.locator("#v59-ov [data-vgw]").count():
            s.locator("#v59-ov [data-vgw]").first.click(); s.wait_for_timeout(600)
            pruefe("Verlauf: Woche antippen öffnet das Blatt «Woche nach Modell»", s.locator("#v59-ov h2").first.inner_text().strip() == "Woche nach Modell")
        schliessen(s)
        pruefe("Labor: nach allem sind die Karten wieder an ihrem Platz", all(an_ihrem_platz()))
        s.close()

        # ================= Hell =================
        ch = br.new_context(viewport={"width": 430, "height": 932}, color_scheme="light", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2)
        h = seite_oeffnen(ch, "tagebuch")
        h.screenshot(path=str(BILDER / "tagebuch-hell.png"))
        pruefe("Hell: Pille sichtbar", pille(h, "tagebuch").is_visible())
        pille(h, "tagebuch").click(); warte_art(h, "filter-wahl")
        h.screenshot(path=str(BILDER / "sportwahl-hell.png"))
        sauber(h, "Hell: Sportwahl", "#v59-ov .sv-sw-liste")
        h.close()
        h = seite_oeffnen(ch, "labor")
        h.locator("#v7-labor button", has_text="Datenbasis und Prüfung").first.click(); warte_art(h, "labor-db")
        h.wait_for_timeout(300)
        h.screenshot(path=str(BILDER / "datenbasis-hell.png"))
        sauber(h, "Hell: Datenbasis")
        br.close()

    pruefe("Konsole: keine Fehler", not konsole, "; ".join(konsole[:3]))
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
