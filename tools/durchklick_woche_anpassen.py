"""Durchklick-Test «Woche anpassen» (V9.99.106, woche-anpassen-2.0): Chrome headless gegen demo.html (iPhone-Format, dunkel und hell, erfundene Daten, gestellte Uhr).

Aufruf im Repository: python3 -I tools/durchklick_woche_anpassen.py [Ordner für Bilder]
Geprüft wird wie bei enduco: ✨ → Blatt «Adaptieren oder Neuberechnen?» (Erklärung, «Neu» links, «Adaptieren» rechts, nichts läuft über den Rand) → «Adaptieren» →
Ergebnisblatt «Trainingswoche angepasst» (Haken im hellen Kreis, «Folgende Änderungen wurden vorgenommen», Zwischentitel «Trainings geändert:» mittig, Verwerfen links / Akzeptieren rechts);
der Tausch-Fall («Trainings getauscht:», alt durchgestrichen, Tauschzeichen) wird mit erfundenen Einträgen in dasselbe Blatt gesetzt, weil die Demo-Woche beim Adaptieren nur verschiebt;
die Coach-Karte behält ihre Zwischentitel («Getauscht»); «Verwerfen» nimmt den Schritt zurück. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_woche_anpassen")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

# Erfundene Einträge wie V92.bild sie liefert: ein Tausch (ersetzen) und eine Dauer-Änderung.
DETAIL = """() => [
  { k: 1, was: 'Vorher', aktion: 'ersetzen', sport: 'rad', name: 'Grundlage', date: '2026-12-10', min: 60, e: null, ziele: [] },
  { k: 1, was: 'Neu', aktion: 'ersetzen', sport: 'rad', name: 'VO2max 4 × 5 min', date: '2026-12-10', min: 70, e: null, ziele: [] },
  { k: 2, was: 'Vorher', aktion: 'dauer', sport: 'lauf', name: 'Lauf locker', date: '2026-12-12', min: 35, e: null, ziele: [] },
  { k: 2, was: 'Neu', aktion: 'dauer', sport: 'lauf', name: 'Lauf locker', date: '2026-12-12', min: 45, e: null, ziele: [] } ]"""
RAND = """() => { const o = document.querySelector('#v59-ov'); return [o.scrollWidth <= o.clientWidth + 1, o.scrollWidth, o.clientWidth]; }"""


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
        for farbe in ("dark", "light"):
            ctx = br.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, color_scheme=farbe, service_workers="block", timezone_id="Europe/Zurich", locale="de-CH")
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
            s.clock.set_fixed_time("2026-12-09T09:00:00+01:00")     # fester Mittwoch: «Adaptieren» findet sicher einen anderen Plan
            s.goto(f"http://127.0.0.1:{port}/demo.html#kalender")
            s.wait_for_selector("#kal-bearb", state="visible", timeout=15000)
            s.wait_for_timeout(1000)
            s.click("#kal-bearb")
            s.wait_for_selector("[data-k4anp]", timeout=8000)
            f = farbe

            # (1) Frageblatt
            s.click("[data-k4anp]")
            s.wait_for_selector("[data-k4anpok]", timeout=5000)
            s.wait_for_timeout(400)
            pruefe(f"{f}: Frageblatt heisst «Adaptieren oder Neuberechnen?»", s.locator("#v59-ov-h").inner_text().strip() == "Adaptieren oder Neuberechnen?", s.locator("#v59-ov-h").inner_text())
            t = s.locator("#v59-ov .k4-anp-t").all_inner_texts()
            pruefe(f"{f}: Erklärung nennt Adaptieren und Neu, kein altes «Anpassen zeigt»", len(t) == 2 and t[0].startswith("Adaptieren") and t[1].startswith("Neu") and "Anpassen zeigt" not in " ".join(t), str(t))
            bn, ba = s.locator("[data-k4neu]").bounding_box(), s.locator("[data-k4anpok]").bounding_box()
            pruefe(f"{f}: «Neu» links, «Adaptieren» rechts, gleiche Höhe", bn["x"] < ba["x"] and abs(bn["y"] - ba["y"]) < 2, f"{bn} {ba}")
            pruefe(f"{f}: Knopf «Adaptieren» und «Neu» beschriftet", s.locator("[data-k4anpok]").inner_text().strip() == "Adaptieren" and s.locator("[data-k4neu]").inner_text().strip() == "Neu")
            pruefe(f"{f}: Frageblatt ohne seitlichen Überlauf, Titel in einer Zeile", s.evaluate(RAND)[0] and s.evaluate("() => { const h = document.querySelector('#v59-ov-h'); return h.getBoundingClientRect().height < 40; }"), str(s.evaluate(RAND)))
            s.screenshot(path=str(BILDER / f"frage-{f}.png"))

            # (2) Adaptieren → Ergebnisblatt
            s.click("[data-k4anpok]")
            s.wait_for_selector("#v59-ov .co-bild, .k4-erg-l", timeout=8000)
            s.wait_for_timeout(400)
            pruefe(f"{f}: Ergebnisblatt «Trainingswoche angepasst»", s.locator("#v59-ov-h").inner_text().strip() == "Trainingswoche angepasst", s.locator("#v59-ov-h").inner_text())
            sub = s.locator("#v59-ov .blatt-titel > p").all_inner_texts()
            pruefe(f"{f}: Untertitel «Folgende Änderungen wurden vorgenommen» und Zeile KW · TL", len(sub) == 2 and sub[0] == "Folgende Änderungen wurden vorgenommen" and sub[1].startswith("KW "), str(sub))
            hell_kreis = s.evaluate("""() => { const sv = document.querySelector('#v59-ov .blatt-titel > svg'), p = document.querySelector('#v59-ov .btn.primary');
              const a = getComputedStyle(sv).backgroundColor, b = getComputedStyle(p).backgroundColor, c = getComputedStyle(sv).color, d = getComputedStyle(p).color; return [a === b, c === d, a, c]; }""")
            pruefe(f"{f}: Haken im Kreis in der Farbe des Hauptknopfs (weiss im dunklen, schwarz im hellen Design)", hell_kreis[0] and hell_kreis[1], str(hell_kreis))
            koepfe = s.locator("#v59-ov .co-h").all_inner_texts()
            pruefe(f"{f}: Zwischentitel «Trainings …:» (mittig), nicht mehr «Geändert»", len(koepfe) >= 1 and all(k.strip().startswith("Trainings ") and k.strip().endswith(":") for k in koepfe), str(koepfe))
            pruefe(f"{f}: Zwischentitel mittig", s.evaluate("() => getComputedStyle(document.querySelector('#v59-ov .co-h')).justifyContent") == "center")
            bv, bk = s.locator("[data-k4ev]").bounding_box(), s.locator("[data-k4ea]").bounding_box()
            pruefe(f"{f}: Verwerfen links (grau), Akzeptieren rechts (hell), beschriftet", bv["x"] < bk["x"] and s.locator("[data-k4ev]").inner_text().strip() == "Verwerfen" and s.locator("[data-k4ea]").inner_text().strip() == "Akzeptieren")
            pruefe(f"{f}: Ergebnisblatt ohne seitlichen Überlauf", s.evaluate(RAND)[0], str(s.evaluate(RAND)))
            s.screenshot(path=str(BILDER / f"ergebnis-{f}.png"))

            # (3) Tausch-Fall mit erfundenen Einträgen in dasselbe Blatt
            html = s.evaluate("(d) => window.V83UI.bildHTML(d, { kopf: 'enduco' })", s.evaluate(DETAIL))
            s.evaluate("(h) => { const b = document.querySelector('#v59-ov .co-bild'); b.outerHTML = h; }", html)
            s.wait_for_timeout(200)
            koepfe = s.locator("#v59-ov .co-h").all_inner_texts()
            pruefe(f"{f}: Tausch: «Trainings getauscht:» und «Trainings geändert:»", [k.strip() for k in koepfe] == ["Trainings getauscht:", "Trainings geändert:"], str(koepfe))
            pruefe(f"{f}: Tausch: alt durchgestrichen, Tauschzeichen, neu mit Profil-Platz", s.locator("#v59-ov .co-z.alt s").count() == 1 and s.locator("#v59-ov .co-tz svg").count() == 1 and s.locator("#v59-ov .co-z:not(.alt)").count() == 2)
            pruefe(f"{f}: Tausch: Dauer 35 → 45 min in Grün", s.locator("#v59-ov .co-gruen").count() >= 1)
            pruefe(f"{f}: Tausch-Blatt ohne seitlichen Überlauf", s.evaluate(RAND)[0], str(s.evaluate(RAND)))
            s.screenshot(path=str(BILDER / f"tausch-{f}.png"))
            # Coach-Karte und andere Aufrufer bleiben bei den alten Zwischentiteln
            alt = s.evaluate("(d) => window.V83UI.bildHTML(d)", s.evaluate(DETAIL))
            pruefe(f"{f}: ohne Option bleiben «Getauscht» und «Geändert»", "Getauscht" in alt and "Geändert" in alt and "Trainings getauscht" not in alt)

            # (4) Verwerfen
            s.click("[data-k4ev]")
            s.wait_for_timeout(500)
            pruefe(f"{f}: Verwerfen: Meldung «Änderung verworfen»", s.locator("#kal-meldung").inner_text().startswith("Änderung verworfen"), s.locator("#kal-meldung").inner_text())

            # (5) Neu
            s.click("[data-k4anp]")
            s.wait_for_selector("[data-k4neu]", timeout=5000)
            s.click("[data-k4neu]")
            s.wait_for_timeout(2500)
            titel = s.evaluate("() => (document.querySelector('#v59-ov-h') || {}).textContent || ''").strip()
            meldung = s.locator("#kal-meldung").inner_text() if s.locator("#kal-meldung").count() else ""
            pruefe(f"{f}: «Neu»: Blatt «Trainingswoche neu berechnet» oder Meldung", titel == "Trainingswoche neu berechnet" or len(meldung) > 5, f"{titel!r} / {meldung!r}")
            if titel:
                s.screenshot(path=str(BILDER / f"neu-{f}.png"))
            ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK WOCHE ANPASSEN: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
