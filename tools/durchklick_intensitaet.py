"""Durchklick-Test Intensitätsverteilung (V9.99.31, intensitaet-blatt-1.0, analyse-bausteine-1.0): Chrome headless gegen demo.html (iPhone-Format, erfundene Demo-Daten).

Aufruf im Repository: python3 -I tools/durchklick_intensitaet.py [Ordner für Bilder]
Geprüft wird: Analyse → Karte «Intensitätsverteilung» öffnet das Blatt (Titel, Zeitraum 4 W / 12 W / 26 W / 1 J, Zonenbalken, drei Zeilen locker / mittel / hart, Säulen), die Prozentzahlen
stimmen mit der Karte überein, Zeitraum wechseln, Zeile antippen hebt die Zone hervor, Woche wählen und «Auswahl zurücksetzen», Pfeiltasten und Esc, Sportart über die Pille unten rechts
(Schwimmen: nur Garmin-Zonen), «Einordnung und Grundlage ›» und zurück, «Alle Details ansehen» führt in die alte Ansicht mit gleicher Auswahl, helle Ansicht, nichts läuft über den Rand.
Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_intensitaet")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG
# Chart.js gibt es hier nicht (Netz gesperrt): für die alte Ansicht reicht eine Attrappe, die jeden Aufruf annimmt und nichts zeichnet.
CHART = "(function () { const tief = () => { const f = function () { return tief(); }; return new Proxy(f, { get(o, k) { if (typeof k === 'symbol' || k === 'then') return undefined; if (!(k in o)) o[k] = tief(); return o[k]; }, set(o, k, v) { o[k] = v; return true; }, apply() { return tief(); }, construct() { return tief(); } }); }; window.Chart = tief(); })();"


def zahlen(text):
    """Die drei Prozentzahlen (locker, mittel, hart) aus dem Text einer Karte oder eines Blatts."""
    return [int(x) for x in re.findall(r"(\d+)\s*%", text)][:3]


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
        ctx = br.new_context(viewport={"width": 430, "height": 932}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2, has_touch=False)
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
        karte = s.locator('[data-ziel="intensitaet"]')
        pruefe("Analyse hat die Karte «Intensitätsverteilung»", karte.count() == 1, str(karte.count()))
        kartenzahlen = zahlen(karte.inner_text())
        pruefe("Karte nennt drei Prozentzahlen", len(kartenzahlen) == 3, karte.inner_text().replace("\n", " | ")[:120])
        karte.scroll_into_view_if_needed()
        karte.click()
        s.wait_for_selector("#in-wrap .ab-plot", timeout=8000)
        s.wait_for_timeout(300)
        h2 = s.locator("#v59-ov h2").first.inner_text().strip()
        pruefe("Blatt heisst «Intensitätsverteilung»", h2 == "Intensitätsverteilung", h2)
        seg = s.locator("[data-in-zr]").all_inner_texts()
        pruefe("Zeiträume 4 W, 12 W, 26 W, 1 J", seg == ["4 W", "12 W", "26 W", "1 J"], str(seg))
        pruefe("4 W ist gewählt", s.locator('[data-in-zr="4 W"]').get_attribute("aria-pressed") == "true")
        blatt = zahlen(" ".join(s.locator("[data-in-z]").all_inner_texts()))
        pruefe("Blatt zeigt dieselben Prozentzahlen wie die Karte", blatt == kartenzahlen, f"{blatt} gegen {kartenzahlen}")
        pruefe("drei Zeilen locker, mittel, hart", s.locator("[data-in-z]").count() == 3)
        pruefe("Zonenbalken vorhanden", s.locator("#in-wrap .ab-zb i").count() >= 2)
        pruefe("Säulen vorhanden (4 Wochen)", s.locator("#in-wrap .ab-col").count() == 4, str(s.locator("#in-wrap .ab-col").count()))
        pruefe("Zeitzeile nennt Zeitraum", "letzte 4 Wochen" in s.locator("[data-in-zeit]").inner_text(), s.locator("[data-in-zeit]").inner_text())
        # kein Fliesstext auf der Hauptansicht, nichts ragt über den Rand
        pruefe("kein p.hint auf der Hauptansicht", s.locator("#in-wrap p.hint").count() == 0)
        breite = s.evaluate("(() => { const w = document.querySelector('#in-wrap'); return [w.scrollWidth, w.clientWidth]; })()")
        pruefe("Blatt läuft nicht über den Rand", breite[0] <= breite[1] + 1, str(breite))
        s.screenshot(path=str(BILDER / "blatt-4w.png"))

        # Zeitraum wechseln
        for k, n in (("12 W", 12), ("26 W", 26), ("1 J", 52)):
            s.locator(f'[data-in-zr="{k}"]').click()
            s.wait_for_timeout(250)
            pruefe(f"{k}: {n} Säulen", s.locator("#in-wrap .ab-col").count() == n, str(s.locator("#in-wrap .ab-col").count()))
            pruefe(f"{k}: gewählt", s.locator(f'[data-in-zr="{k}"]').get_attribute("aria-pressed") == "true")
        s.screenshot(path=str(BILDER / "blatt-1j.png"))
        s.locator('[data-in-zr="12 W"]').click()
        s.wait_for_timeout(250)

        # Zeile antippen hebt die Zone hervor, nochmals löscht
        s.locator('[data-in-z="1"]').click()
        s.wait_for_timeout(200)
        pruefe("Zeile «mittel» ist gedrückt", s.locator('[data-in-z="1"]').get_attribute("aria-pressed") == "true")
        pruefe("andere Zonen in den Säulen abgedunkelt", s.locator("#in-wrap .ab-t.ab-dim").count() > 0)
        s.locator('[data-in-z="1"]').click()
        s.wait_for_timeout(200)
        pruefe("zweites Antippen hebt die Hervorhebung auf", s.locator("#in-wrap .ab-t.ab-dim").count() == 0)

        # Woche wählen: Mitte der Fläche antippen, dann zurücksetzen
        box = s.locator("#in-wrap .ab-plot").bounding_box()
        s.mouse.click(box["x"] + box["width"] * 0.9, box["y"] + box["height"] * 0.5)
        s.wait_for_timeout(250)
        pruefe("eine Woche ist gewählt", s.locator("#in-wrap .ab-col.ab-sel").count() == 1)
        pruefe("Zeitzeile nennt die Woche", s.locator("[data-in-zeit]").inner_text().startswith("Woche "), s.locator("[data-in-zeit]").inner_text())
        pruefe("Pille unten heisst «Auswahl zurücksetzen»", "Auswahl zurücksetzen" in s.locator("[data-in-slot]").inner_text(), s.locator("[data-in-slot]").inner_text())
        s.screenshot(path=str(BILDER / "blatt-woche.png"))
        s.locator("#in-wrap .ab-plot").focus()
        s.keyboard.press("ArrowLeft")
        s.wait_for_timeout(200)
        pruefe("Pfeiltaste links wählt die Woche davor", s.locator("#in-wrap .ab-col.ab-sel").count() == 1)
        s.keyboard.press("Escape")
        s.wait_for_timeout(250)
        pruefe("Blatt bleibt offen nach Esc auf der Fläche, Auswahl gelöscht", s.locator("#in-wrap .ab-col.ab-sel").count() == 0 and s.locator("#in-wrap").count() == 1)

        # Sportart über die Pille unten rechts
        s.locator("[data-in-slot] button").click()
        s.wait_for_selector("[data-sv-w]", timeout=8000)
        s.locator("[data-sv-w='schwimm']").click()
        s.wait_for_selector("#in-wrap .ab-plot", timeout=8000)
        s.wait_for_timeout(300)
        pruefe("Schwimmen: Zeitzeile nennt Schwimmen", "Schwimmen" in s.locator("[data-in-zeit]").inner_text(), s.locator("[data-in-zeit]").inner_text())
        pruefe("Schwimmen: Hinweis «nur Garmin-Zonen»", "nur Garmin-Zonen" in s.locator("#in-wrap").inner_text())
        s.screenshot(path=str(BILDER / "blatt-schwimmen.png"))
        s.locator("[data-in-slot] button").click()
        s.wait_for_selector("[data-sv-w]", timeout=8000)
        s.locator("[data-sv-w='rad']").click()
        s.wait_for_selector("#in-wrap .ab-plot", timeout=8000)
        s.wait_for_timeout(300)
        pruefe("Rad: Zeitzeile nennt Radfahren", "Radfahren" in s.locator("[data-in-zeit]").inner_text(), s.locator("[data-in-zeit]").inner_text())

        # Einordnung und zurück
        s.locator('[data-in="info"]').click()
        s.wait_for_selector("#v59-ov[data-art='intensitaet-info'], #v59-ov .ab-info", timeout=8000)
        s.wait_for_timeout(250)
        pruefe("Einordnung hat Titel und Abschnitte", s.locator("#v59-ov h2").first.inner_text().strip() == "Einordnung" and s.locator("#v59-ov .ab-info h3").count() == 2)
        pruefe("Einordnung nennt die Blatt-Version", "intensitaet-blatt-1.0" in s.locator("#v59-ov").inner_text())
        s.screenshot(path=str(BILDER / "einordnung.png"))
        s.locator("#v59-ov .btn-zurueck").click()
        s.wait_for_selector("#in-wrap .ab-plot", timeout=8000)
        pruefe("Zurück führt ins Blatt mit gleicher Sportart", "Radfahren" in s.locator("[data-in-zeit]").inner_text(), s.locator("[data-in-zeit]").inner_text())

        # Alle Details: alte Ansicht mit gleicher Auswahl
        s.locator('[data-in="detail"]').click()
        s.wait_for_selector("#view-intensitaet:not([hidden])", timeout=8000)
        s.wait_for_timeout(500)
        pruefe("alte Ansicht ist offen mit Sportart Rad", s.locator("#z-sport").input_value() == "rad", s.locator("#z-sport").input_value())
        pruefe("alte Ansicht hat den Zeitraum 12 Wochen", s.locator("#z-range").input_value() == "12", s.locator("#z-range").input_value())
        pruefe("Blatt ist geschlossen", s.locator("#in-wrap").count() == 0)

        # helle Ansicht
        hell = ctx.new_page()
        hell.emulate_media(color_scheme="light")
        hell.on("pageerror", lambda e: konsole.append(f"Seitenfehler: {e}"))
        hell.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
        hell.goto(f"http://127.0.0.1:{port}/demo.html#analyse")
        hell.wait_for_selector("[data-an-sport]", timeout=15000)
        hell.wait_for_timeout(500)
        hell.locator('[data-ziel="intensitaet"]').click()
        hell.wait_for_selector("#in-wrap .ab-plot", timeout=8000)
        hell.wait_for_timeout(300)
        hell.screenshot(path=str(BILDER / "blatt-hell.png"))
        pruefe("helle Ansicht: Blatt sichtbar, Säulen vorhanden", hell.locator("#in-wrap .ab-col").count() == 4)
        pruefe("kein NaN oder undefined im Blatt", not re.search(r"NaN|undefined", hell.locator("#in-wrap").inner_text()))
        ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK INTENSITÄT: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
