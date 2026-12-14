"""Durchklick-Test «Körper und Energie» als Blätter (V9.99.53, koerper-blatt-1.0): Chrome headless gegen demo.html (iPhone-Format, erfundene Demo-Daten).

Aufruf im Repository: python3 -I tools/durchklick_koerper.py [Ordner für Bilder]
Geprüft wird: Analyse → «Körper und Energie» öffnet ein Blatt mit vier Zeilen; Gewicht (Zeitraum 1 M / 3 M / 6 M / 1 J, Kennzahlzeilen, Kurve mit 7-Tage-Schnitt und Punkten,
Auswahl per Maus und Pfeiltasten, Esc); Energiebilanz (7 / 28 / 90 Tage, Reihe wählen, Nulllinie bei der Bilanz); Makros (7 | 28 Tage, Balken, Protein pro kg);
Protein und Kohlenhydrate pro kg (Tage mit Urteil-Chips); «Alle Details ansehen» führt zur bisherigen Seite; Zahlenformat mit Komma und typografischem Minus; nichts läuft über den Rand;
kein NaN; helle Ansicht. Fehler: Exit-Code 1."""
import importlib.util
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_koerper")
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
            pruefe(f"{name}: kein Punkt als Dezimaltrenner bei Zahlen mit Einheit", not re.search(r"\d\.\d+\s?(kg|kcal|g/kg)", t), t[:200])

        def zurueck(s, ziel):
            s.locator("#v59-ov .btn-zurueck").click()
            warte_art(s, ziel)

        def oeffnen(s):
            s.locator('[data-ziel="koerper"]').scroll_into_view_if_needed()
            s.locator('[data-ziel="koerper"]').click()
            warte_art(s, "koerper-haupt")

        def unter(s, key, art):
            s.locator(f'#v59-ov [data-ko="{key}"]').click()
            warte_art(s, art)

        def mitte(s):
            """Bildschirmmitte der Kurve (x, y) für Mausklicks."""
            b = s.locator("#v59-ov [data-ko-plot] svg").bounding_box()
            return b

        ctx = br.new_context(viewport={"width": 430, "height": 932}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2)
        s = seite_oeffnen(ctx)

        # ---- Hauptblatt
        pruefe("Analyse: Zeile «Körper und Energie»", s.locator('[data-ziel="koerper"]').count() == 1)
        oeffnen(s)
        s.wait_for_timeout(300)
        s.screenshot(path=str(BILDER / "haupt.png"))
        ov = s.locator("#v59-ov")
        pruefe("Haupt: Titel «Körper und Energie»", ov.locator("h2").inner_text().strip() == "Körper und Energie")
        pruefe("Haupt: vier Zeilen", all(ov.locator(f'[data-ko="{k}"]').count() == 1 for k in ("gewicht", "energie", "makros", "prokg")))
        pruefe("Haupt: Gewicht mit Komma und Einheit kg", re.search(r"\d+,\d kg", ov.locator('[data-ko="gewicht"]').inner_text()) is not None, ov.locator('[data-ko="gewicht"]').inner_text())
        pruefe("Haupt: Energiebilanz in kcal, Minus typografisch", re.search(r"[−+]?\d+ kcal", ov.locator('[data-ko="energie"]').inner_text()) is not None and "-" not in ov.locator('[data-ko="energie"]').inner_text().split("kcal")[0].split("\n")[-1], ov.locator('[data-ko="energie"]').inner_text())
        pruefe("Haupt: «Alle Details ansehen»", ov.locator(".td-detail").count() == 1)
        sauber(s, "Haupt")

        # ---- Gewicht
        unter(s, "gewicht", "koerper-gewicht")
        s.wait_for_timeout(300)
        s.screenshot(path=str(BILDER / "gewicht.png"))
        pruefe("Gewicht: Zeitraum-Schalter 1 M / 3 M / 6 M / 1 J, 3 M gewählt", s.locator("#v59-ov [data-ko-gz]").count() == 4 and s.locator('#v59-ov [data-ko-gz="3M"]').get_attribute("aria-pressed") == "true")
        pruefe("Gewicht: Kurve als SVG mit Messpunkten und Linie", s.locator("#v59-ov [data-ko-plot] svg").count() == 1 and s.locator("#v59-ov [data-ko-plot] svg circle").count() >= 10, str(s.locator("#v59-ov [data-ko-plot] svg circle").count()))
        pruefe("Gewicht: ohne Auswahl steht ein Hinweis unter der Kurve", s.locator("#v59-ov [data-ko-auswahl] .td-hinweis").count() == 1)
        pruefe("Gewicht: Kennzahlzeilen mit kg", s.locator("#v59-ov .td-kz, #v59-ov .um-stat li").count() >= 3 and "kg" in text(s))
        n3 = s.locator("#v59-ov [data-ko-plot] svg circle").count()
        s.locator('#v59-ov [data-ko-gz="1M"]').click()
        s.wait_for_timeout(250)
        n1 = s.locator("#v59-ov [data-ko-plot] svg circle").count()
        pruefe("Gewicht: 1 M zeigt weniger Punkte als 3 M, Chip gewählt", 0 < n1 < n3 and s.locator('#v59-ov [data-ko-gz="1M"]').get_attribute("aria-pressed") == "true", f"{n1}/{n3}")
        s.locator('#v59-ov [data-ko-gz="1J"]').click()
        s.wait_for_timeout(250)
        n12 = s.locator("#v59-ov [data-ko-plot] svg circle").count()
        pruefe("Gewicht: 1 J zeigt mehr Punkte als 3 M", n12 > n3, f"{n12}/{n3}")
        s.locator('#v59-ov [data-ko-gz="3M"]').click()
        s.wait_for_timeout(250)
        b = mitte(s)
        s.mouse.move(b["x"] + b["width"] * 0.6, b["y"] + b["height"] * 0.5)
        s.mouse.down()
        s.mouse.up()
        s.wait_for_timeout(250)
        pruefe("Gewicht: Klick auf die Kurve wählt eine Messung (Karte mit Datum und kg)", s.locator("#v59-ov [data-ko-auswahl] .en-karte").count() == 1 and "kg" in s.locator("#v59-ov [data-ko-auswahl]").inner_text(), s.locator("#v59-ov [data-ko-auswahl]").inner_text())
        d1 = s.locator("#v59-ov [data-ko-auswahl] .en-karte b").inner_text()
        s.locator("#v59-ov [data-ko-plot]").focus()
        s.keyboard.press("ArrowLeft")
        s.wait_for_timeout(200)
        d2 = s.locator("#v59-ov [data-ko-auswahl] .en-karte b").inner_text()
        pruefe("Gewicht: Pfeil links geht zur vorigen Messung", d1 != d2, f"{d1} / {d2}")
        s.screenshot(path=str(BILDER / "gewicht-auswahl.png"))
        s.keyboard.press("Escape")
        s.wait_for_timeout(200)
        pruefe("Gewicht: Esc hebt die Auswahl auf, Blatt bleibt offen", s.locator("#v59-ov [data-ko-auswahl] .en-karte").count() == 0 and s.locator('#v59-ov[data-art="koerper-gewicht"]').count() == 1)
        sauber(s, "Gewicht")
        zurueck(s, "koerper-haupt")

        # ---- Energiebilanz
        unter(s, "energie", "koerper-energie")
        s.wait_for_timeout(300)
        s.screenshot(path=str(BILDER / "energie.png"))
        pruefe("Energie: Zeitraum 7 / 28 / 90 Tage, 28 gewählt", s.locator("#v59-ov [data-ko-ez]").count() == 3 and s.locator('#v59-ov [data-ko-ez="28T"]').get_attribute("aria-pressed") == "true")
        pruefe("Energie: drei Kennzahlzeilen Bilanz, Gegessen, Verbraucht", s.locator("#v59-ov [data-ko-reihe]").count() == 3)
        pruefe("Energie: Bilanz gewählt, Nulllinie in der Kurve", s.locator('#v59-ov [data-ko-reihe="bilanz"]').get_attribute("aria-pressed") == "true" and s.locator("#v59-ov [data-ko-plot] svg .kv-h-ref").count() >= 1)
        s.locator('#v59-ov [data-ko-reihe="gegessen"]').click()
        s.wait_for_timeout(250)
        pruefe("Energie: «Gegessen» gewählt, Bilanz nicht mehr", s.locator('#v59-ov [data-ko-reihe="gegessen"]').get_attribute("aria-pressed") == "true" and s.locator('#v59-ov [data-ko-reihe="bilanz"]').get_attribute("aria-pressed") == "false")
        b = mitte(s)
        s.mouse.move(b["x"] + b["width"] * 0.5, b["y"] + b["height"] * 0.5)
        s.mouse.down()
        s.mouse.up()
        s.wait_for_timeout(250)
        pruefe("Energie: Klick wählt einen Tag (Karte mit kcal)", s.locator("#v59-ov [data-ko-auswahl] .en-karte").count() == 1 and "kcal" in s.locator("#v59-ov [data-ko-auswahl]").inner_text(), s.locator("#v59-ov [data-ko-auswahl]").inner_text())
        s.locator('#v59-ov [data-ko-ez="90T"]').click()
        s.wait_for_timeout(250)
        pruefe("Energie: 90 Tage gewählt, Reihe bleibt «Gegessen»", s.locator('#v59-ov [data-ko-ez="90T"]').get_attribute("aria-pressed") == "true" and s.locator('#v59-ov [data-ko-reihe="gegessen"]').get_attribute("aria-pressed") == "true")
        s.locator('#v59-ov [data-ko-ez="7T"]').click()
        s.wait_for_timeout(250)
        sauber(s, "Energie")
        zurueck(s, "koerper-haupt")

        # ---- Makros
        unter(s, "makros", "koerper-makros")
        s.wait_for_timeout(300)
        s.screenshot(path=str(BILDER / "makros.png"))
        pruefe("Makros: Zeitraum 7 | 28 Tage, 7 gewählt", s.locator("#v59-ov [data-ko-mz]").count() == 2 and s.locator('#v59-ov [data-ko-mz="7T"]').get_attribute("aria-pressed") == "true")
        pruefe("Makros: Energieanteile als Balken mit Prozent", s.locator("#v59-ov .ab-zb").count() >= 1 and "%" in text(s), text(s)[:300])
        pruefe("Makros: Protein, Kohlenhydrate, Fett als Zeilen", all(w in text(s) for w in ("Protein", "Kohlenhydrate", "Fett")))
        t7 = text(s)
        s.locator('#v59-ov [data-ko-mz="28T"]').click()
        s.wait_for_timeout(250)
        pruefe("Makros: 28 Tage gewählt, Text ändert sich", s.locator('#v59-ov [data-ko-mz="28T"]').get_attribute("aria-pressed") == "true" and text(s) != t7)
        sauber(s, "Makros")
        zurueck(s, "koerper-haupt")

        # ---- Protein und Kohlenhydrate pro kg
        unter(s, "prokg", "koerper-prokg")
        s.wait_for_timeout(300)
        s.screenshot(path=str(BILDER / "prokg.png"))
        n_tage = s.locator("#v59-ov .ko-tag").count()
        pruefe("Pro kg: Tage als Zeilen (bis zu 42)", 10 <= n_tage <= 42, str(n_tage))
        pruefe("Pro kg: je Tag Chips mit Wort (im Bereich / darunter / darüber)", s.locator("#v59-ov .ko-tag .ab-chip").count() >= n_tage and re.search(r"im Bereich|darunter|darüber", text(s)) is not None)
        pruefe("Pro kg: Quellenhinweis", "Thomas" in text(s) and "Jäger" in text(s))
        heute_ch = datetime.now(ZoneInfo("Europe/Zurich")).date()
        monat_kurz = {1: "Jan.", 2: "Feb.", 3: "März", 4: "Apr.", 5: "Mai", 6: "Juni", 7: "Juli", 8: "Aug.", 9: "Sept.", 10: "Okt.", 11: "Nov.", 12: "Dez."}
        neu_tage = "|".join(re.escape(f"{d.day}. {monat_kurz[d.month]}") for d in (heute_ch - timedelta(days=k) for k in range(3)))  # heute, gestern, vorgestern (vorher fest auf Dezember 2026)
        pruefe("Pro kg: neuester Tag zuerst (heute, gestern oder vorgestern)", re.search(neu_tage, s.locator("#v59-ov .ko-tag").first.inner_text()) is not None, s.locator("#v59-ov .ko-tag").first.inner_text())
        sauber(s, "Pro kg")
        zurueck(s, "koerper-haupt")

        # ---- Alle Details ansehen → bisherige Seite
        s.locator("#v59-ov .td-detail").click()
        s.wait_for_selector("#view-koerper:not([hidden]) #w-kv", timeout=8000)
        s.wait_for_timeout(400)
        pruefe("Alle Details: bisherige Seite «Körper» mit Gewicht und Makros", s.locator("#view-koerper #w-kv").count() == 1 and s.locator("#view-koerper #macro-kv").count() == 1)
        pruefe("Alle Details: Zahlen mit Dezimalkomma", re.search(r"\d,\d", s.locator("#w-kv").inner_text()) is not None, s.locator("#w-kv").inner_text()[:200])
        s.screenshot(path=str(BILDER / "alte-seite.png"))

        # ---- helle Ansicht
        ctx2 = br.new_context(viewport={"width": 430, "height": 932}, color_scheme="light", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2)
        h = seite_oeffnen(ctx2)
        oeffnen(h)
        h.wait_for_timeout(300)
        h.screenshot(path=str(BILDER / "haupt-hell.png"))
        sauber(h, "Hell: Haupt")
        unter(h, "gewicht", "koerper-gewicht")
        h.wait_for_timeout(300)
        h.screenshot(path=str(BILDER / "gewicht-hell.png"))
        sauber(h, "Hell: Gewicht")
        zurueck(h, "koerper-haupt")
        unter(h, "energie", "koerper-energie")
        h.wait_for_timeout(300)
        h.screenshot(path=str(BILDER / "energie-hell.png"))
        sauber(h, "Hell: Energie")
        zurueck(h, "koerper-haupt")
        unter(h, "prokg", "koerper-prokg")
        h.wait_for_timeout(300)
        h.screenshot(path=str(BILDER / "prokg-hell.png"))
        sauber(h, "Hell: Pro kg")
        br.close()

    pruefe("Konsole: keine Fehler", not konsole, "; ".join(konsole[:3]))
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
