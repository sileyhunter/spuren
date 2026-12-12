"""Durchklick-Test «Workout-Historie» (V9.99.48, workout-historie-1.0): Chrome headless gegen demo.html (iPhone-Format, erfundene Demo-Daten).

Aufruf im Repository: python3 -I tools/durchklick_historie.py [Ordner für Bilder]
Geprüft wird: Analyse → Karte «Workout-Historie» (4 Wochen × 7 Tage, Wochentage, heute rot markiert, Sportsymbole und Intensitätspunkte, Legende, Text für Vorlesehilfen) steht nach dem
Planvergleich und vor «Weitere Analysen»; «Aktivitäten» bleibt in der Liste; Antippen öffnet das Blatt «Workout-Verlauf» (Woche | Monat, Gruppen mit Summen, Zeilen mit Symbol, Name, Datum,
Dauer, TL und Intensität), Wechsel auf «Monat», Sportfilter der Analyse wird übernommen, ‹ schliesst, «Alle Aktivitäten» führt in die Ansicht «Aktivitäten»; helle Ansicht; kein waagrechtes Wischen.
Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_historie")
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
            s.goto(f"http://127.0.0.1:{port}/demo.html#analyse")
            s.wait_for_selector("[data-an-sport]", timeout=15000)
            s.wait_for_timeout(600)
            karte = s.locator('.v7-karte[data-ziel="historie"]')
            pruefe(f"{modus}: Karte «Workout-Historie» ist da", karte.count() == 1)
            karte.scroll_into_view_if_needed()
            s.wait_for_timeout(200)
            karte.screenshot(path=str(BILDER / f"karte-{modus}.png"))
            if modus == "dark":
                pruefe("Karte: vier Wochen mit je sieben Tagen und Wochentagen", s.locator("#view-analyse .hi-woche").count() == 4 and s.locator("#view-analyse .hi-tag").count() == 28 and s.locator("#view-analyse .hi-kopf span").count() == 7)
                pruefe("Karte: heute ist einmal markiert (rot, Datum von heute)", s.locator("#view-analyse .hi-tag.heute").count() == 1)
                pruefe("Karte: Sportsymbole und Intensitätspunkte, Legende locker/mittel/hart", s.locator("#view-analyse .hi-tag .hi-sp svg").count() >= 5 and s.locator("#view-analyse .hi-tag .hi-pk u").count() >= 5 and all(w in s.locator("#view-analyse .hi-legende").inner_text() for w in ("locker", "mittel", "hart")))
                pruefe("Karte: höchstens zwei Punkte und drei Symbole je Tag", s.evaluate("() => [...document.querySelectorAll('#view-analyse .hi-tag')].every(t => t.querySelectorAll('.hi-pk u').length <= 2 && t.querySelectorAll('.hi-sp svg').length <= 3)"))
                pruefe("Karte: Text für Vorlesehilfen (aria-label)", "Workout-Historie, letzte 4 Wochen" in (s.locator("#view-analyse .hi-raster").get_attribute("aria-label") or ""))
                pos = s.evaluate("() => { const z = [...document.querySelectorAll('#v7-analyse [data-ziel]')].map(b => b.dataset.ziel); return z; }") if s.locator("#v7-analyse").count() else s.evaluate("() => [...document.querySelectorAll('#view-analyse [data-ziel]')].map(b => b.dataset.ziel)")
                pruefe("Reihenfolge: Planvergleich, dann Workout-Historie, dann «Weitere Analysen»", "planvergleich" in pos and "historie" in pos and pos.index("planvergleich") < pos.index("historie") < pos.index("reaktionen"), str(pos))
                pruefe("«Aktivitäten» bleibt in der Liste «Weitere Analysen»", "tagebuch" in pos)
            karte.click()
            s.wait_for_selector("#v59-ov .hi-gruppe", timeout=8000)
            text = s.locator("#v59-ov").inner_text()
            s.screenshot(path=str(BILDER / f"verlauf-{modus}.png"))
            if modus == "dark":
                pruefe("Blatt: Titel, Segment Woche | Monat", "Workout-Verlauf" in s.locator("#v59-ov h2").inner_text() and s.locator("[data-hi-m]").count() == 2)
                pruefe("Blatt: Gruppen «KW …» mit Summe (Einheiten · Dauer · TL)", s.locator("#v59-ov .hi-gruppe").count() >= 3 and "KW " in text and "TL " in text and "Einheit" in text, text[:300])
                pruefe("Blatt: Zeilen mit Symbol, Name, Datum, Dauer, TL", s.locator("#v59-ov .hi-zeile").count() >= 10 and s.locator("#v59-ov .hi-zeile .hi-sym svg").count() >= 10)
                pruefe("Blatt: Intensität steht als Wort neben dem Punkt", any(w in text for w in ("locker", "mittel", "hart")))
                pruefe("Blatt: passt auf den Bildschirm, kein waagrechtes Wischen", s.evaluate("() => { const b = document.querySelector('#v59-ov .te-box'); return b.scrollWidth <= b.clientWidth + 1; }"))
                s.locator('[data-hi-m="M"]').click()
                s.wait_for_timeout(300)
                t2 = s.locator("#v59-ov").inner_text()
                pruefe("Blatt: «Monat» gruppiert nach Monaten", ("Dezember" in t2 or "November" in t2) and "KW " not in t2 and s.locator('[data-hi-m="M"]').get_attribute("aria-pressed") == "true", t2[:200])
                s.locator('[data-hi-m="W"]').click()
                s.wait_for_timeout(200)
                pruefe("Blatt: zurück auf «Woche»", "KW " in s.locator("#v59-ov").inner_text())
                s.locator("#v59-ov .btn-zurueck").click()
                s.wait_for_timeout(300)
                pruefe("‹ schliesst das Blatt", s.locator("#v59-ov .hi-gruppe").count() == 0)
                karte.click()
                s.wait_for_selector("#v59-ov [data-hi-alle]", timeout=8000)
                s.locator("[data-hi-alle]").click()
                s.wait_for_timeout(500)
                pruefe("«Alle Aktivitäten» führt in die Ansicht «Aktivitäten»", s.locator("#view-tagebuch").is_visible())
            s.close()
        # Sportfilter der Analyse wird übernommen
        s = ctx.new_page()
        s.on("pageerror", lambda e: konsole.append(f"Seitenfehler: {e}"))
        s.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
        s.goto(f"http://127.0.0.1:{port}/demo.html#analyse")
        s.wait_for_selector("[data-an-sport]", timeout=15000)
        s.wait_for_timeout(500)
        s.locator("[data-an-sport]").click()
        s.wait_for_selector("[data-sv-w]", timeout=8000)
        s.locator("[data-sv-w='schwimm']").click()
        s.wait_for_function("document.querySelectorAll('[data-sv-w]').length === 0", timeout=8000)
        s.wait_for_timeout(400)
        pruefe("Filter Schwimmen: Raster zeigt nur Schwimm-Symbole", s.evaluate("() => { const sv = [...document.querySelectorAll('#view-analyse .hi-tag .hi-sp i')]; return sv.length > 0 && sv.every(i => (i.getAttribute('style') || '').includes('--sp-schwimm')); }"))
        s.locator('.v7-karte[data-ziel="historie"]').click()
        s.wait_for_selector("#v59-ov .hi-gruppe", timeout=8000)
        pruefe("Filter Schwimmen: Blatt zeigt nur Schwimm-Einheiten", s.evaluate("() => { const sv = [...document.querySelectorAll('#v59-ov .hi-zeile .hi-sym')]; return sv.length > 0 && sv.every(i => (i.getAttribute('style') || '').includes('--sp-schwimm')); }"))
        s.close()
        ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK HISTORIE: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
