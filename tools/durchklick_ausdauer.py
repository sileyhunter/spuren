"""Durchklick-Test «Ausdauer und Verpflegung» als Blatt (V9.99.42, ausdauer-blatt-1.0): Chrome headless gegen demo.html (iPhone-Format, erfundene Demo-Daten; für die Ermüdungsresistenz werden erfundene Sekundenwerte in drei Demo-Fahrten gesetzt).

Aufruf im Repository: python3 -I tools/durchklick_ausdauer.py [Ordner für Bilder]
Geprüft wird: Karte «Ausdauer und Verpflegung» in «Weitere Analysen» öffnet ein Blatt mit fünf Zeilen und Urteil-Chip (füllt sich nach und nach, nie leer); Ermüdungsresistenz (Kennzahlen, Fahrtenliste,
Einheit öffnen, «So wurde gerechnet»); Lange Ausfahrt (Dauer und System wählen, Watt- und Pulsband, Begründung, Fahrten der Evidenz); Koppelläufe (Kennzahlen, Liste, Einzelblatt mit Abschnitten);
Train your Gut (Sportart, Einträge, Einzelblatt); Energie und Verpflegung langer Einheiten (Liste, Einzelblatt, «So wurde gerechnet»); «Alle Details ansehen» führt zur bisherigen Seite mit allen Karten;
nichts läuft über den Rand; kein NaN; helle Ansicht. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_ausdauer")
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

        def art(s):
            return s.evaluate("() => { const o = document.querySelector('#v59-ov'); return o ? o.getAttribute('data-art') : null; }")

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

        def zeile_oeffnen(s, k, ziel):
            s.locator(f'#v59-ov [data-ad="{k}"]').click()
            warte_art(s, ziel)

        ctx = br.new_context(viewport={"width": 430, "height": 932}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2)
        s = seite_oeffnen(ctx)

        # Erfundene Sekundenwerte für drei Demo-Fahrten (die Demo hat keine Fahrt über 2 Stunden mit Sekundenwerten)
        def sekundenwerte(s):
            return s.evaluate("""() => {
              const A = window.V5UI.C.D.activities.filter((a) => a.sport === 'rad').sort((x, y) => y.date.localeCompare(x.date)).slice(0, 3);
              if (A.length < 3) return 0;
              A[0].fr = { bl: [[20, 200, 128], [60, 205, 130], [160, 202, 139]], p20: [250, 238, 226, 215, null] };
              A[1].fr = { bl: [[25, 190, 124], [170, 188, 131]], p20: [240, 232, 221, null, null] };
              A[2].fr = { bl: [[30, 210, 133]], p20: [260, 250, null, null, null] };
              return A.length;
            }""")

        def haupt_oeffnen(s):
            s.locator('[data-ziel="ausdauer"]').scroll_into_view_if_needed()
            s.locator('[data-ziel="ausdauer"]').click()
            warte_art(s, "ad-haupt")
            s.wait_for_timeout(700)

        ctx = br.new_context(viewport={"width": 430, "height": 932}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2)
        s = seite_oeffnen(ctx)
        pruefe("Demo: drei Fahrten mit erfundenen Sekundenwerten", sekundenwerte(s) == 3)

        # ---- Karte und Hauptblatt
        pruefe("Analyse: Karte «Ausdauer und Verpflegung»", s.locator('[data-ziel="ausdauer"]').count() == 1)
        haupt_oeffnen(s)
        s.screenshot(path=str(BILDER / "haupt.png"))
        ov = s.locator("#v59-ov")
        pruefe("Hauptblatt: Titel «Ausdauer und Verpflegung»", ov.locator("h2").inner_text().strip() == "Ausdauer und Verpflegung")
        pruefe("Hauptblatt: fünf Zeilen", all(ov.locator(f'[data-ad="{k}"]').count() == 1 for k in ("ermuedung", "langfahrt", "koppel", "gut", "energie")))
        pruefe("Hauptblatt: jede Zeile hat einen Urteil-Chip", ov.locator("[data-ad] .ab-chip").count() == 5, str(ov.locator("[data-ad] .ab-chip").count()))
        pruefe("Hauptblatt: keine Zeile bleibt bei «Wird berechnet»", "Wird berechnet" not in text(s), text(s)[:200])
        pruefe("Hauptblatt: «Alle Details ansehen»", ov.locator(".td-detail").count() == 1)
        pruefe("Hauptblatt: Lange Ausfahrt zeigt ein Wattband", re.search(r"\d+–\d+ W", ov.locator('[data-ad="langfahrt"]').inner_text()) is not None, ov.locator('[data-ad="langfahrt"]').inner_text())
        pruefe("Hauptblatt: Train your Gut zeigt g/h", "g/h" in ov.locator('[data-ad="gut"]').inner_text(), ov.locator('[data-ad="gut"]').inner_text())
        sauber(s, "Hauptblatt")

        # ---- Ermüdungsresistenz
        zeile_oeffnen(s, "ermuedung", "ad-ermuedung")
        s.screenshot(path=str(BILDER / "ermuedung.png"))
        t = text(s)
        pruefe("Ermüdung: Kennzahlen", all(x in t for x in ("Puls früh → spät", "Beste 20 min nach 3 h", "Fahrten mit Ergebnis")), t[:300])
        pruefe("Ermüdung: zwei von drei Fahrten mit Ergebnis", "2 von 3" in t, t[:400])
        pruefe("Ermüdung: Fahrtenliste mit Watt früh→spät und Pulsunterschied", re.search(r"\d+→\d+ W", t) is not None and re.search(r"[+−]\d+(,\d)? bpm", t) is not None, t[:600])
        pruefe("Ermüdung: Fahrt ohne Vergleich nennt den Grund", "kein gleichmässiger Block" in t or "keine Blöcke" in t, t[:600])
        pruefe("Ermüdung: Fahrten sind antippbar (Einheit öffnen)", s.locator("#v59-ov [data-ex]").count() == 3, str(s.locator("#v59-ov [data-ex]").count()))
        sauber(s, "Ermüdung")
        s.locator("#v59-ov [data-ex]").first.click()
        s.wait_for_selector("#ex-h", timeout=6000)
        pruefe("Ermüdung: Antippen öffnet die Einheit", s.locator("#ex-h").inner_text().strip() != "")
        s.locator("#ex-close").click()
        s.wait_for_timeout(300)
        if art(s) == "ad-ermuedung":
            s.locator('#v59-ov [data-ad="rechnung"]').click()
            warte_art(s, "ad-ermuedung-rechnung")
            pruefe("Ermüdung: «So wurde gerechnet» hat Text", len(text(s)) > 200)
            zurueck(s, "ad-ermuedung")
        else:
            pruefe("Ermüdung: Blatt nach dem Explorer weiter offen", False, str(art(s)))
        zurueck(s, "ad-haupt")

        # ---- Lange Ausfahrt
        zeile_oeffnen(s, "langfahrt", "ad-langfahrt")
        s.screenshot(path=str(BILDER / "langfahrt.png"))
        t = text(s)
        pruefe("Lange Ausfahrt: Dauer 2–6 h und drei Systeme", s.locator("#v59-ov [data-ad-h]").count() == 5 and s.locator("#v59-ov [data-ad-sys]").count() == 3)
        pruefe("Lange Ausfahrt: 4 h und Rennrad vorgewählt", s.locator('#v59-ov [data-ad-h="4"]').get_attribute("aria-pressed") == "true" and s.locator('#v59-ov [data-ad-sys="rennrad"]').get_attribute("aria-pressed") == "true")
        pruefe("Lange Ausfahrt: Watt-Sollband und Puls", "Watt-Sollband" in t and re.search(r"\d+–\d+\s*W", t) is not None and "Puls" in t, t[:400])
        w4 = re.search(r"(\d+)–(\d+)\s*W", t)
        s.locator('#v59-ov [data-ad-h="2"]').click()
        s.wait_for_timeout(300)
        t2 = text(s)
        w2 = re.search(r"(\d+)–(\d+)\s*W", t2)
        pruefe("Lange Ausfahrt: 2 h gewählt, Band ändert sich (kürzer = höher)", s.locator('#v59-ov [data-ad-h="2"]').get_attribute("aria-pressed") == "true" and w4 and w2 and int(w2.group(2)) >= int(w4.group(2)), f"{w4 and w4.group(0)} gegen {w2 and w2.group(0)}")
        sauber(s, "Lange Ausfahrt 2 h")
        s.locator('#v59-ov [data-ad-sys="indoor"]').click()
        s.wait_for_timeout(300)
        pruefe("Lange Ausfahrt: System «Rolle» gewählt", s.locator('#v59-ov [data-ad-sys="indoor"]').get_attribute("aria-pressed") == "true" and "Rolle" in text(s), text(s)[:200])
        sauber(s, "Lange Ausfahrt Rolle")
        s.locator('#v59-ov [data-ad-h="4"]').click()
        s.locator('#v59-ov [data-ad-sys="rennrad"]').click()
        s.wait_for_timeout(300)
        s.locator('#v59-ov [data-ad="grund"]').click()
        warte_art(s, "ad-langfahrt-grund")
        pruefe("Lange Ausfahrt: Begründung und Risiken", all(x in text(s) for x in ("Begründung", "Risiken")), text(s)[:200])
        sauber(s, "Begründung")
        zurueck(s, "ad-langfahrt")
        pruefe("Lange Ausfahrt: Zurück behält Dauer und System", s.locator('#v59-ov [data-ad-h="4"]').get_attribute("aria-pressed") == "true")
        if s.locator('#v59-ov [data-ad="fahrten"]').count():
            s.locator('#v59-ov [data-ad="fahrten"]').click()
            warte_art(s, "ad-langfahrt-fahrten")
            sauber(s, "Fahrten der Evidenz")
            zurueck(s, "ad-langfahrt")
        zurueck(s, "ad-haupt")

        # ---- Koppelläufe
        zeile_oeffnen(s, "koppel", "ad-koppel")
        s.screenshot(path=str(BILDER / "koppel.png"))
        t = text(s)
        pruefe("Koppel: Kennzahlen", all(x in t for x in ("Koppelläufe", "Wechsel", "Lauf 0–5 min", "Pulsanstieg")), t[:300])
        pruefe("Koppel: Liste mit mindestens einem Lauf", s.locator("#v59-ov [data-ad-k]").count() >= 1)
        sauber(s, "Koppel")
        s.locator("#v59-ov [data-ad-k]").first.click()
        warte_art(s, "ad-koppel-detail")
        s.screenshot(path=str(BILDER / "koppel-detail.png"))
        t = text(s)
        pruefe("Koppel-Einzelblatt: Rad, Wechsel, Lauf und Abschnitte", all(x in t for x in ("Rad", "Wechsel", "Lauf 0–5 min", "Abschnitte")), t[:300])
        sauber(s, "Koppel-Einzelblatt")
        zurueck(s, "ad-koppel")
        zurueck(s, "ad-haupt")

        # ---- Train your Gut
        zeile_oeffnen(s, "gut", "ad-gut")
        s.screenshot(path=str(BILDER / "gut.png"))
        t = text(s)
        pruefe("Gut: Kennzahlen", all(x in t for x in ("Protokolliert", "Ø Kohlenhydrate", "Magen")), t[:300])
        pruefe("Gut: Einträge mit Kohlenhydraten pro Stunde", s.locator("#v59-ov [data-ad-g]").count() >= 3 and "g/h" in t)
        pruefe("Gut: nicht Protokolliertes bleibt «nicht protokolliert»", "nicht protokolliert" in t, t[:300])
        n_alle = s.locator("#v59-ov [data-ad-g]").count()
        s.locator('#v59-ov [data-ad-s="lauf"]').click()
        s.wait_for_timeout(300)
        pruefe("Gut: Sportart «Laufen» gewählt, Liste ändert sich", s.locator('#v59-ov [data-ad-s="lauf"]').get_attribute("aria-pressed") == "true" and s.locator("#v59-ov [data-ad-g]").count() <= n_alle)
        sauber(s, "Gut Laufen")
        s.locator('#v59-ov [data-ad-s=""]').click()
        s.wait_for_timeout(300)
        s.locator("#v59-ov [data-ad-g]").first.click()
        warte_art(s, "ad-gut-detail")
        s.screenshot(path=str(BILDER / "gut-detail.png"))
        t = text(s)
        pruefe("Gut-Einzelblatt: Kohlenhydrate, pro Stunde, Flüssigkeit, Natrium, Magen", all(x in t for x in ("Kohlenhydrate", "pro Stunde", "Flüssigkeit", "Natrium", "Magen")), t[:300])
        sauber(s, "Gut-Einzelblatt")
        zurueck(s, "ad-gut")
        pruefe("Gut: Zurück behält die Auswahl «Alle»", s.locator('#v59-ov [data-ad-s=""]').get_attribute("aria-pressed") == "true")
        zurueck(s, "ad-haupt")

        # ---- Energie und Verpflegung
        zeile_oeffnen(s, "energie", "ad-energie")
        s.screenshot(path=str(BILDER / "energie.png"))
        pruefe("Energie: Liste langer Einheiten", s.locator("#v59-ov [data-ad-e]").count() >= 3)
        pruefe("Energie: Verbrauch als Bereich in kcal", re.search(r"\d+[’'\d]*–\d+[’'\d]* kcal", text(s)) is not None, text(s)[:300])
        sauber(s, "Energie")
        s.locator("#v59-ov [data-ad-e]").first.click()
        warte_art(s, "ad-energie-detail")
        s.screenshot(path=str(BILDER / "energie-detail.png"))
        t = text(s)
        pruefe("Energie-Einzelblatt: aufgenommen, Verbrauch, KH-Modell, Richtwert", all(x in t for x in ("Aufgenommen", "Verbrauch (geschätzt)", "KH-Verbrauch (Modell)", "Richtwert Zufuhr")), t[:300])
        sauber(s, "Energie-Einzelblatt")
        zurueck(s, "ad-energie")
        s.locator('#v59-ov [data-ad="rechnung"]').click()
        warte_art(s, "ad-energie-rechnung")
        pruefe("Energie: «So wurde gerechnet» trennt Aufgenommen, Verbrauch und Modell", all(x in text(s) for x in ("Aufgenommen", "Verbrauch (geschätzt)", "KH-Verbrauch (Modell)")))
        sauber(s, "Energie Rechnung")
        zurueck(s, "ad-energie")
        zurueck(s, "ad-haupt")

        # ---- Alle Details ansehen → bisherige Seite mit den Karten
        s.locator("#v59-ov .td-detail").click()
        s.wait_for_selector("#view-ausdauer:not([hidden])", timeout=6000)
        s.wait_for_timeout(500)
        pruefe("Alle Details: bisherige Seite «Ausdauer» offen", s.locator("#view-ausdauer").is_visible())
        for k in ("v56-ermuedung-card", "lr-card", "br-card", "fu-card", "v56-energie-card"):
            pruefe(f"Bisherige Seite: Karte {k} vorhanden", s.locator(f"#{k}").count() == 1)
        s.screenshot(path=str(BILDER / "alte-seite.png"))

        # ---- helle Ansicht
        ctx2 = br.new_context(viewport={"width": 430, "height": 932}, color_scheme="light", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2)
        h = seite_oeffnen(ctx2)
        sekundenwerte(h)
        haupt_oeffnen(h)
        h.screenshot(path=str(BILDER / "haupt-hell.png"))
        sauber(h, "Hell: Hauptblatt")
        h.locator('#v59-ov [data-ad="langfahrt"]').click()
        warte_art(h, "ad-langfahrt")
        h.screenshot(path=str(BILDER / "langfahrt-hell.png"))
        sauber(h, "Hell: Lange Ausfahrt")
        br.close()

    pruefe("Konsole: keine Fehler", not konsole, "; ".join(konsole[:3]))
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
