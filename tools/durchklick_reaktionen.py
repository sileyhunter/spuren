"""Durchklick-Test «Deine Reaktionen» als Blatt (V9.99.42, reaktionen-blatt-1.0): Chrome headless gegen demo.html (iPhone-Format, erfundene Demo-Daten).

Aufruf im Repository: python3 -I tools/durchklick_reaktionen.py [Ordner für Bilder]
Geprüft wird: Karte «Deine Reaktionen» in «Weitere Analysen» öffnet ein Blatt mit vier Zeilen und Urteil-Chip (füllt sich nach und nach, nie leer); Erholung nach harten Einheiten (Gruppe wählen,
Tag 1 bis Tag 3, «So wurde gerechnet»); Was du bisher verträgst (Einteilung wählen, Tabelle, Satz); Verteilung und Entwicklung; Blockbilanz; «Alle Details ansehen» führt zur bisherigen Seite
mit den Diagrammen; die bisherige Seite zeigt weiterhin ihre vier Karten; nichts läuft über den Rand; kein NaN; helle Ansicht. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_reaktionen")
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
            s.locator(f'#v59-ov [data-ra="{k}"]').click()
            warte_art(s, ziel)

        ctx = br.new_context(viewport={"width": 430, "height": 932}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2)
        s = seite_oeffnen(ctx)

        # ---- Karte und Hauptblatt
        pruefe("Analyse: Karte «Deine Reaktionen»", s.locator('[data-ziel="reaktionen"]').count() == 1)
        s.locator('[data-ziel="reaktionen"]').scroll_into_view_if_needed()
        s.locator('[data-ziel="reaktionen"]').click()
        warte_art(s, "ra-haupt")
        s.wait_for_timeout(500)
        s.screenshot(path=str(BILDER / "haupt.png"))
        ov = s.locator("#v59-ov")
        pruefe("Hauptblatt: Titel «Deine Reaktionen»", ov.locator("h2").inner_text().strip() == "Deine Reaktionen")
        pruefe("Hauptblatt: vier Zeilen", all(ov.locator(f'[data-ra="{k}"]').count() == 1 for k in ("erholung", "vertraeglich", "verteilung", "bloecke")))
        pruefe("Hauptblatt: jede Zeile hat einen Urteil-Chip", ov.locator("[data-ra] .ab-chip").count() == 4, str(ov.locator("[data-ra] .ab-chip").count()))
        pruefe("Hauptblatt: keine Zeile bleibt bei «Wird berechnet»", "Wird berechnet" not in text(s), text(s)[:200])
        pruefe("Hauptblatt: «Alle Details ansehen»", ov.locator(".td-detail").count() == 1)
        pruefe("Hauptblatt: Erholung nennt Zahl der harten Einheiten", re.search(r"\d+ harte Einheiten", ov.locator('[data-ra="erholung"]').inner_text()) is not None, ov.locator('[data-ra="erholung"]').inner_text())
        pruefe("Hauptblatt: Blockbilanz nennt den letzten Block", re.search(r"Letzter Block \d+\.\d+\.", ov.locator('[data-ra="bloecke"]').inner_text()) is not None, ov.locator('[data-ra="bloecke"]').inner_text())
        sauber(s, "Hauptblatt")

        # ---- Erholung
        zeile_oeffnen(s, "erholung", "ra-erholung")
        s.screenshot(path=str(BILDER / "erholung.png"))
        pruefe("Erholung: vier Gruppen", s.locator("#v59-ov [data-ra-g]").count() == 4)
        t = text(s)
        pruefe("Erholung: Tag 1, Tag 2 und Tag 3", all(x in t for x in ("Tag 1", "Tag 2", "Tag 3")), t[:300])
        pruefe("Erholung: HRV und Ruhepuls je Tag", t.count("HRV") >= 3 and t.count("Ruhepuls") >= 3)
        pruefe("Erholung: Urteil-Chip nur bei «Alle harten»", s.locator("#v59-ov .ra-kopf .ab-chip").count() == 1)
        s.locator('#v59-ov [data-ra-g="rad"]').click()
        s.wait_for_timeout(250)
        pruefe("Erholung: Gruppe «Rad» gewählt", s.locator('#v59-ov [data-ra-g="rad"]').get_attribute("aria-pressed") == "true")
        pruefe("Erholung: bei «Rad» kein Urteil-Chip im Kopf", s.locator("#v59-ov .ra-kopf").count() == 0)
        sauber(s, "Erholung Rad")
        s.locator('#v59-ov [data-ra-g="intensiv"]').click()
        s.wait_for_timeout(250)
        s.locator('#v59-ov [data-ra="rechnung"]').click()
        warte_art(s, "ra-erholung-rechnung")
        pruefe("Erholung: «So wurde gerechnet» hat Text", len(text(s)) > 150, text(s)[:120])
        sauber(s, "Erholung Rechnung")
        zurueck(s, "ra-erholung")
        pruefe("Erholung: Zurück behält die Gruppe", s.locator('#v59-ov [data-ra-g="intensiv"]').get_attribute("aria-pressed") == "true")
        zurueck(s, "ra-haupt")

        # ---- Was du bisher verträgst
        zeile_oeffnen(s, "vertraeglich", "ra-vertraeglich")
        s.screenshot(path=str(BILDER / "vertraeglich.png"))
        pruefe("Verträglich: drei Einteilungen", s.locator("#v59-ov [data-ra-d]").count() == 3)
        pruefe("Verträglich: Tabelle mit Wochen, Ruhepuls und HRV", all(x in text(s) for x in ("Wochen", "Ruhepuls", "HRV")))
        pruefe("Verträglich: ein Satz zum Ergebnis", s.locator("#v59-ov .ra-satz").count() == 1)
        s.locator('#v59-ov [data-ra-d="stunden"]').click()
        s.wait_for_timeout(250)
        pruefe("Verträglich: Einteilung «Stunden» gewählt", s.locator('#v59-ov [data-ra-d="stunden"]').get_attribute("aria-pressed") == "true" and "Wochenstunden" in text(s), text(s)[:200])
        sauber(s, "Verträglich Stunden")
        s.locator('#v59-ov [data-ra="rechnung"]').click()
        warte_art(s, "ra-vertraeglich-rechnung")
        zurueck(s, "ra-vertraeglich")
        zurueck(s, "ra-haupt")

        # ---- Verteilung und Entwicklung
        zeile_oeffnen(s, "verteilung", "ra-verteilung")
        s.screenshot(path=str(BILDER / "verteilung.png"))
        pruefe("Verteilung: vier Zusammenhänge mit Chip", s.locator("#v59-ov .ra-zus li").count() == 4 and s.locator("#v59-ov .ra-zus .ab-chip").count() == 4)
        pruefe("Verteilung: letzte Blöcke", "Letzte Blöcke" in text(s) and re.search(r"locker/mittel/hart \d+/\d+/\d+ %", text(s)) is not None)
        sauber(s, "Verteilung")
        q = s.locator('#v59-ov [data-ra="eff-quelle"]')
        pruefe("Verteilung: Satz «Quelle der Effizienz» (Rad draussen, Rad drinnen, Laufen)", q.count() == 1 and re.match(r"Quelle der Effizienz – Rad draussen: .+ · Rad drinnen: .+ · Laufen: .+\.$", q.inner_text().strip()) is not None)
        q.scroll_into_view_if_needed()
        pruefe("Verteilung: Quellen-Satz im sichtbaren Bereich und höchstens drei Zeilen", q.evaluate("e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= window.innerHeight && r.height <= 3.2 * parseFloat(getComputedStyle(e).lineHeight) * (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--massstab')) || 1); }"))
        s.screenshot(path=str(BILDER / "verteilung-quelle.png"))
        s.locator('#v59-ov [data-ra="rechnung"]').click()
        warte_art(s, "ra-verteilung-rechnung")
        zurueck(s, "ra-verteilung")
        zurueck(s, "ra-haupt")

        # ---- Blockbilanz
        zeile_oeffnen(s, "bloecke", "ra-bloecke")
        s.screenshot(path=str(BILDER / "bloecke.png"))
        pruefe("Blockbilanz: mehrere Blöcke, neuester zuerst", s.locator("#v59-ov .ra-h").count() >= 2)
        pruefe("Blockbilanz: Stunden, harte Einheiten, Fitness", all(x in text(s) for x in ("Stunden pro Woche", "Harte Einheiten", "Fitness am Ende")))
        sauber(s, "Blockbilanz")
        s.locator('#v59-ov [data-ra="rechnung"]').click()
        warte_art(s, "ra-bloecke-rechnung")
        zurueck(s, "ra-bloecke")
        zurueck(s, "ra-haupt")

        # ---- Alle Details ansehen → bisherige Seite mit den vier Karten
        s.locator("#v59-ov .td-detail").click()
        s.wait_for_selector("#view-reaktionen:not([hidden])", timeout=6000)
        s.wait_for_timeout(500)
        pruefe("Alle Details: bisherige Seite «Deine Reaktionen» offen", s.locator("#view-reaktionen").is_visible())
        for k in ("v82-erholung-card", "v82-vertraeglich-card", "v82-verteilung-card", "v82-bloecke-card"):
            pruefe(f"Bisherige Seite: Karte {k} zeigt Inhalt", s.locator(f"#{k}").inner_text().strip() != "" and not KEIN_MUELL.search(s.locator(f"#{k}").inner_text()), s.locator(f"#{k}").inner_text()[:100])
        s.screenshot(path=str(BILDER / "alte-seite.png"))

        # ---- helle Ansicht
        ctx2 = br.new_context(viewport={"width": 430, "height": 932}, color_scheme="light", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2)
        h = seite_oeffnen(ctx2)
        h.locator('[data-ziel="reaktionen"]').scroll_into_view_if_needed()
        h.locator('[data-ziel="reaktionen"]').click()
        warte_art(h, "ra-haupt")
        h.wait_for_timeout(500)
        h.screenshot(path=str(BILDER / "haupt-hell.png"))
        sauber(h, "Hell: Hauptblatt")
        h.locator('#v59-ov [data-ra="erholung"]').click()
        warte_art(h, "ra-erholung")
        h.screenshot(path=str(BILDER / "erholung-hell.png"))
        sauber(h, "Hell: Erholung")
        br.close()

    pruefe("Konsole: keine Fehler", not konsole, "; ".join(konsole[:3]))
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
