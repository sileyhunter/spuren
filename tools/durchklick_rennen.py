"""Durchklick-Test Rennen (V9.90.2, rennen-1.0): Chrome headless gegen demo.html (iPhone-Format, erfundene Daten).

Aufruf im Repository: python3 -I tools/durchklick_rennen.py [Ordner für Bilder]
Geprüft wird: Plan → Rennen: «+ Rennen eintragen» → zuerst die Sportart (Trailrun), dann passen sich die Felder an (Strecke, Höhenmeter); mit Zielzeit steht das Tempo (min/km) da; Übernehmen
speichert, die Rennkarte zeigt Strecke, Hm und Ziel, die Kopfzeile zählt das Rennen; Triathlon mit Klasse «Halbdistanz» füllt 1900 m / 90 km / 21,1 km; fehlende Angaben ergeben eine Meldung
statt eines Eintrags; Ändern und Löschen; ein Rennen aus den Daten lässt sich ergänzen und ausblenden; Planeinstellungen → Allgemein → Rennen führt dieselbe Liste. Keine Konsolenfehler.
Fehler: Exit-Code 1.""" 
import datetime as dt
import importlib.util
import datetime as dt
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_rennen")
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
        ctx = br.new_context(viewport={"width": 390, "height": 844}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH")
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
        s.goto(f"http://127.0.0.1:{port}/demo.html")
        s.wait_for_selector("#map canvas", state="attached", timeout=15000)
        s.wait_for_timeout(800)
        s.evaluate("location.hash = '#plan-rennen'")
        s.wait_for_selector("#pl-rennen .pl-rk", timeout=8000)
        karten0 = s.locator("#pl-rennen .pl-rk").count()
        pruefe("Plan zeigt die Rennen der Demo mit «Strecke und Zielzeit eintragen»", karten0 == 2 and s.locator("[data-rn-edit]").first.inner_text().strip() == "Strecke und Zielzeit eintragen", str(karten0))
        z0 = s.locator("#countdowns div").count()

        # V9.99.46 rennen-schritte-1.0: fünf Schritte (Sportart, Priorität, Name, Datum, Zielzeit)
        def weiter(n=1):
            for _ in range(n):
                s.locator("[data-rn-weiter]").click()
                s.wait_for_timeout(120)

        def schritt_nr():
            return s.locator("[data-rn-fort] .rn-fort-t").inner_text().strip().lower()

        def zum_letzten_schritt():
            """V9.99.108: keine Sprungleiste mehr – «Weiter» antippen, bis die Zielzeit (Schritt 5) offen ist."""
            for _ in range(6):
                if not s.locator("[data-rn-weiter]").is_visible():
                    break
                s.locator("[data-rn-weiter]").click(); s.wait_for_timeout(120)

        def zurueck_bis_zu():
            for _ in range(6):
                if s.locator("input[name=rn-sport]").count() == 0:
                    break
                s.locator(".blatt-fuss [data-pe-z]").first.click()
                s.wait_for_timeout(150)

        # ---- neues Rennen: Trailrun ----
        tag = (dt.date.today() + dt.timedelta(days=100)).isoformat()
        s.locator("[data-rn-neu]").click()
        s.wait_for_selector("input[name=rn-sport]", state="attached", timeout=8000)
        pruefe("Neues Rennen: alle sieben Sportarten zur Wahl", s.locator("input[name=rn-sport]").count() == 7)
        pruefe("Schritt 1 von 5: nur die Sportart (Priorität, Name, Datum noch nicht sichtbar)", schritt_nr() == "schritt 1 von 5" and not s.locator("[data-rn-name]").is_visible() and not s.locator("[data-rn-date]").is_visible() and s.locator("[data-peok]").is_hidden())
        weiter()
        pruefe("ohne Sportart: Meldung statt Weiter", "Sportart" in s.locator("[data-pef]").inner_text() and schritt_nr() == "schritt 1 von 5", s.locator("[data-pef]").inner_text())
        s.locator("input[name=rn-sport][value=trail]").check(force=True)
        s.wait_for_selector("[data-rf=km]", timeout=5000)
        pruefe("Trailrun: Felder Strecke und Höhenmeter", s.locator("[data-rf=km]").count() == 1 and s.locator("[data-rf=hm]").count() == 1 and s.locator("[data-rf=schwimm_m]").count() == 0)
        s.fill("[data-rf=km]", "50")
        s.fill("[data-rf=hm]", "3000")
        weiter()
        pruefe("Schritt 2: drei Prioritäten, B ist vorgewählt", schritt_nr() == "schritt 2 von 5" and s.locator("[data-rn-p]").count() == 3 and s.get_attribute("[data-rn-p=B]", "aria-pressed") == "true")
        s.locator("[data-rn-p=C]").click()
        pruefe("Priorität C antippen wählt C (und nur C)", s.get_attribute("[data-rn-p=C]", "aria-pressed") == "true" and s.get_attribute("[data-rn-p=B]", "aria-pressed") == "false")
        s.screenshot(path=str(BILDER / "rennen-schritt-2.png"))
        kopf = s.evaluate("""() => { const r = (e) => e.getBoundingClientRect(), k = document.querySelector('.rn-kopf-t'), f = document.querySelector('[data-rn-fort]'), ring = document.querySelector('.rn-ring-v');
          const q = document.querySelector('.rn-s:not([hidden]) .rn-frage'), o = document.querySelector('#v59-ov');
          return { links: r(k).left < r(f).left, ring: ring ? ring.getAttribute('stroke-dasharray') : '', frage: q ? parseFloat(getComputedStyle(q).fontSize) : 0, text: k.textContent, ueber: o.scrollWidth > o.clientWidth + 1, kreis: document.querySelectorAll('[data-rn-gehe]').length }; }""")
        pruefe("Kopf wie enduco: «Neues Rennen» links, Fortschrittsring rechts (2 von 5), Frage gross, keine Sprungleiste", kopf["links"] and kopf["ring"].startswith("37.7") and kopf["frage"] >= 26 and kopf["text"] == "Neues Rennen" and kopf["kreis"] == 0 and not kopf["ueber"], str(kopf))
        buch = s.evaluate("""() => { const lum = (c) => { const m = c.match(/\\d+/g).map(Number).slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]; };
          return [...document.querySelectorAll('[data-rn-p] .rn-buchst')].map((e) => { const cs = getComputedStyle(e), a = lum(cs.color), b = lum(cs.backgroundColor); return [e.textContent, (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)]; }); }""")
        pruefe("Prioritäten mit Buchstabenkreis A, B, C (Kontrast mindestens 4,5 : 1)", [x[0] for x in buch] == ["A", "B", "C"] and all(x[1] >= 4.5 for x in buch), str(buch))
        s.locator("[data-rn-p=B]").click()
        weiter()
        pruefe("Schritt 3: Name und Kurzname", schritt_nr() == "schritt 3 von 5" and s.locator("[data-rn-name]").is_visible() and s.locator("[data-rn-short]").is_visible())
        weiter()
        pruefe("ohne Name: Meldung, bleibt im Schritt 3", "Name" in s.locator("[data-pef]").inner_text() and schritt_nr() == "schritt 3 von 5", s.locator("[data-pef]").inner_text())
        s.fill("[data-rn-name]", "Testtrail Engadin")
        s.fill("[data-rn-short]", "Testtrail")
        weiter()
        pruefe("Schritt 4: Datum", schritt_nr() == "schritt 4 von 5" and s.locator("[data-rn-date]").is_visible())
        weiter()
        pruefe("ohne Datum: Meldung, bleibt im Schritt 4", "Datum" in s.locator("[data-pef]").inner_text() and schritt_nr() == "schritt 4 von 5", s.locator("[data-pef]").inner_text())
        s.fill("[data-rn-date]", tag)
        weiter()
        pruefe("Schritt 5: Zielzeit als drei Felder, «Übernehmen» statt «Weiter»", schritt_nr() == "schritt 5 von 5" and s.locator("[data-rz=h]").is_visible() and s.locator("[data-peok]").is_visible() and s.locator("[data-rn-weiter]").is_hidden())
        s.fill("[data-rz=h]", "6")
        s.wait_for_timeout(200)
        pruefe("Zielzeit 6 h über 50 km: Tempo 7:12 min/km und 60 Hm je km", "7:12 min/km" in s.locator("[data-rn-tempo]").inner_text() and "60 Hm je km" in s.locator("[data-rn-tempo]").inner_text(), s.locator("[data-rn-tempo]").inner_text())
        s.locator(".blatt-fuss [data-pe-z]").first.click()
        s.wait_for_timeout(150)
        pruefe("Zurück geht einen Schritt zurück (Schritt 4), Eingaben bleiben", schritt_nr() == "schritt 4 von 5" and s.input_value("[data-rn-date]") == tag)
        zum_letzten_schritt()
        s.wait_for_timeout(150)
        pruefe("Punkt 5 oben springt zum Schritt 5 (Zielzeit bleibt)", schritt_nr() == "schritt 5 von 5" and s.input_value("[data-rz=h]") == "6")
        s.screenshot(path=str(BILDER / "rennen-neu-trail.png"))
        s.locator("[data-peok]").click()
        s.wait_for_selector("input[name=rn-sport]", state="detached", timeout=8000)      # vom Plan aus schliesst das Blatt nach dem Speichern
        s.wait_for_timeout(800)

        # ---- Rennkarte im Plan und Kopfzeile ----
        pruefe("Plan: drei Rennen, die Karte zeigt 50 km, 3000 Hm und Ziel 6:00:00", s.locator("#pl-rennen .pl-rk").count() == 3 and "50 km" in s.locator("#pl-rennen").inner_text() and "3000 Hm" in s.locator("#pl-rennen").inner_text()
               and "Ziel 6:00:00" in s.locator("#pl-rennen").inner_text(), s.locator("#pl-rennen").inner_text()[:500])
        pruefe("Kopfzeile zählt das neue Rennen", s.locator("#countdowns div").count() == z0 + 1 and "Testtrail" in s.locator("#countdowns").inner_text(), s.locator("#countdowns").inner_text())
        s.screenshot(path=str(BILDER / "plan-rennen.png"))

        # ---- Triathlon mit Klasse ----
        s.locator("[data-rn-edit]").first.click()
        s.wait_for_selector("[data-rn-aendern]", timeout=8000)      # das Rennen hat eine Sportart: zuerst sein Blatt
        s.locator("[data-rn-aendern]").click()
        s.wait_for_selector("input[name=rn-sport]", state="attached", timeout=8000)
        s.locator("input[name=rn-sport][value=triathlon]").check(force=True)
        s.wait_for_selector("[data-rf-klasse]", timeout=5000)
        s.select_option("[data-rf-klasse]", "halb")
        s.wait_for_timeout(200)
        pruefe("Halbdistanz füllt 1900 m, 90 km, 21,1 km", s.input_value("[data-rf=schwimm_m]") == "1900" and s.input_value("[data-rf=rad_km]") == "90" and s.input_value("[data-rf=lauf_km]") == "21,1",
               f"{s.input_value('[data-rf=schwimm_m]')}/{s.input_value('[data-rf=rad_km]')}/{s.input_value('[data-rf=lauf_km]')}")
        s.fill("[data-rf=rad_hm]", "900")
        s.fill("[data-rf=rad_km]", "85")
        pruefe("eigene Strecke setzt die Klasse auf «Eigene Strecken»", s.input_value("[data-rf-klasse]") == "eigen")
        s.fill("[data-rf=rad_km]", "90")
        s.select_option("[data-rf-klasse]", "halb")
        zum_letzten_schritt()      # Rennen ändern: direkt zum Schritt Zielzeit (Name, Datum und Priorität sind schon da)
        s.wait_for_selector("[data-rz=h]", state="visible", timeout=5000)
        s.fill("[data-rz=h]", "5"); s.fill("[data-rz=m]", "5"); s.fill("[data-rz=s]", "17")
        s.wait_for_timeout(200)
        pruefe("Triathlon: Zielzeit gesamt 5:05:17", "5:05:17" in s.locator("[data-rn-tempo]").inner_text(), s.locator("[data-rn-tempo]").inner_text())
        s.locator("[data-peok]").click()
        s.wait_for_selector("input[name=rn-sport]", state="detached", timeout=8000)
        s.wait_for_timeout(800)
        txt = s.locator("#pl-rennen").inner_text()
        pruefe("Plan: erstes Rennen zeigt 1900 m, 90 km · 900 Hm, 21,1 km und Ziel 5:05:17", "1900 m" in txt and "90 km" in txt and "900 Hm" in txt and "21,1 km" in txt and "Ziel 5:05:17" in txt, txt[:600])

        # ---- Hauptrennen oben im Plan: Strecke und Ziel ----
        karte = s.locator("#pl-rennen .pl-rk", has_text="Langdistanz (Beispiel)")
        karte.locator("[data-rn-edit]").click()
        s.wait_for_selector("input[name=rn-sport]", state="attached", timeout=8000)
        s.locator("input[name=rn-sport][value=triathlon]").check(force=True)
        s.wait_for_selector("[data-rf-klasse]", timeout=5000)
        s.select_option("[data-rf-klasse]", "lang")
        zum_letzten_schritt()
        s.wait_for_selector("[data-rz=h]", state="visible", timeout=5000)
        s.fill("[data-rz=h]", "10")
        s.locator("[data-peok]").click()
        s.wait_for_selector("input[name=rn-sport]", state="detached", timeout=8000)
        s.evaluate("location.hash = '#plan'")
        s.wait_for_selector("#v7-plan-kopf .v7-plan-held", timeout=8000)
        s.wait_for_timeout(400)
        kopf = s.locator("#v7-plan-kopf").inner_text()
        pruefe("Plan-Bildkarte (Hauptrennen): 226 km und Kapsel LANG", "226 km" in kopf and "LANG" in kopf, kopf[:300])
        s.screenshot(path=str(BILDER / "plan-kopf-hauptrennen.png"))
        s.locator("#v7-plan-kopf .v7-plan-held").click()
        s.wait_for_timeout(600)
        liste = s.locator("#pl-rennen").inner_text()
        pruefe("Bildkarte führt zu den Rennen mit Strecken und Zielzeit", "3800 m" in liste and "180 km" in liste and "Ziel 10:00:00" in liste, liste[:400])
        s.evaluate("location.hash = '#plan-rennen'")
        s.wait_for_timeout(600)

        # ---- fehlende Angaben ----
        s.locator("[data-rn-neu]").click()
        s.wait_for_selector("input[name=rn-sport]", state="attached", timeout=8000)
        s.locator("input[name=rn-sport][value=ski]").check(force=True)
        weiter()
        pruefe("Skitour ohne Aufstieg: Meldung im Schritt 1", "Aufstieg" in s.locator("[data-pef]").inner_text() and schritt_nr() == "schritt 1 von 5", s.locator("[data-pef]").inner_text())
        s.fill("[data-rf=hm]", "1200")
        weiter(2)
        s.fill("[data-rn-name]", "Skitour Test"); s.fill("[data-rn-short]", "Ski")
        weiter()
        s.fill("[data-rn-date]", tag)
        weiter()
        s.fill("[data-rz=h]", "3")
        s.wait_for_timeout(200)
        pruefe("Skitour: Zielzeit 3 h über 1200 Hm = 400 Hm/h", "400 Hm/h" in s.locator("[data-rn-tempo]").inner_text(), s.locator("[data-rn-tempo]").inner_text())
        zurueck_bis_zu()      # zurück ohne Speichern: Schritt für Schritt zurück, im ersten Schritt schliesst das Blatt (vom Plan aus)
        s.wait_for_selector("input[name=rn-sport]", state="detached", timeout=8000)
        s.wait_for_timeout(500)
        pruefe("zurück ohne Speichern: Skitour nicht im Plan", "Skitour Test" not in s.locator("#pl-rennen").inner_text())

        # ---- Testtrail löschen, Demo-Rennen ausblenden ----
        s.evaluate("location.hash = '#plan-rennen'")
        s.wait_for_timeout(500)
        n = s.locator("#pl-rennen .pl-rk").count()
        karte = s.locator("#pl-rennen .pl-rk", has_text="Testtrail Engadin")
        karte.locator("[data-rn-edit]").click()
        s.wait_for_selector("[data-rn-loeschen]", timeout=8000)
        # V9.99.46 rennen-blatt-1.0: eingetragenes Rennen zeigt zuerst sein Blatt mit Kacheln
        blatt = s.inner_text("#v59-ov")
        pruefe("Rennen-Blatt: Name, Datum mit «in n Tagen»", "Testtrail Engadin" in s.inner_text("#v59-ov h2") and "in 100 Tagen" in blatt, blatt[:160])
        pruefe("Rennen-Blatt: vier Kacheln (Sportart, Distanz, Zielzeit, Priorität)", s.locator("#v59-ov .rn-kachel").count() == 4 and "Halbdistanz" in blatt and "5:05:17" in blatt and "Triathlon" in blatt and "B" in s.locator("#v59-ov .rn-kachel").nth(3).inner_text(), blatt[:300])
        pruefe("Rennen-Blatt: Strecken Schwimmen, Rad, Laufen", s.locator("#v59-ov .rn-etappen li").count() == 3 and "1900 m" in blatt and "90 km" in blatt and "21,1 km" in blatt, blatt[:400])
        s.screenshot(path=str(BILDER / "rennen-blatt.png"))
        pruefe("Rennen-Blatt: «Rennen ändern» und «Löschen»", s.locator("[data-rn-aendern]").count() == 1 and s.locator("[data-rn-loeschen]").inner_text().strip() == "Löschen")
        s.locator("[data-rn-aendern]").click()
        s.wait_for_selector("input[name=rn-sport]", state="attached", timeout=8000)
        pruefe("«Rennen ändern» öffnet die Schritte mit den Werten", schritt_nr() == "schritt 1 von 5" and s.input_value("[data-rf=rad_km]") == "90")
        s.locator(".blatt-fuss [data-pe-z]").first.click()
        s.wait_for_selector("[data-rn-loeschen]", timeout=8000)
        pruefe("Zurück im ersten Schritt führt zum Rennen-Blatt", "Testtrail Engadin" in s.inner_text("#v59-ov h2"))
        s.locator("[data-rn-loeschen]").click()
        s.wait_for_selector("[data-dlg-ja]", timeout=4000)
        pruefe("Löschen fragt mit einem Blatt «… löschen?» nach", "löschen?" in s.locator(".dlg h3").inner_text() and "Abbrechen" in s.locator(".dlg-nein").inner_text() and s.locator("[data-rn-loeschen]").count() == 1)
        s.locator(".dlg-nein").click()
        pruefe("Abbrechen schliesst die Rückfrage, das Rennen bleibt", s.locator(".dlg").count() == 0 and s.locator("[data-rn-loeschen]").count() == 1)
        s.locator("[data-rn-loeschen]").click()
        s.wait_for_selector("[data-dlg-ja]", timeout=4000)
        s.locator("[data-dlg-ja]").click()
        s.wait_for_selector("[data-rn-loeschen]", state="detached", timeout=8000)
        s.wait_for_timeout(800)
        pruefe("gelöscht: Rennen und Zähler weg", s.locator("#pl-rennen .pl-rk").count() == n - 1 and "Testtrail" not in s.locator("#countdowns").inner_text(), s.locator("#countdowns").inner_text())
        # Rennen aus den Daten ohne Strecke: gleich die Schritte; «Ausblenden» steht auf jedem Schritt (mit zweitem Antippen)
        karten = s.locator("#pl-rennen .pl-rk")
        ausgeblendet = False
        for k in range(karten.count() - 1, -1, -1):
            karten.nth(k).locator("[data-rn-edit]").click()
            s.wait_for_selector("[data-rn-weg], [data-rn-loeschen], [data-rn-aendern], [data-rn-weiter]", timeout=8000)
            if s.locator("[data-rn-weg]").count() == 1 and s.locator("[data-rn-weg]").inner_text().strip() == "Ausblenden":
                s.locator("[data-rn-weg]").click()
                s.wait_for_selector("[data-dlg-ja]", timeout=4000)
                pruefe("Rennen aus den Daten: «Ausblenden» fragt mit einem Blatt nach", "ausblenden?" in s.locator(".dlg h3").inner_text())
                s.locator("[data-dlg-ja]").click()
                s.wait_for_selector("[data-rn-weg]", state="detached", timeout=8000)
                ausgeblendet = True
                break
            if s.locator("[data-rn-loeschen]").count() == 1 and s.locator("[data-rn-loeschen]").inner_text().strip() == "Ausblenden":
                s.locator("[data-rn-loeschen]").click(); s.wait_for_selector("[data-dlg-ja]", timeout=4000); s.locator("[data-dlg-ja]").click()
                s.wait_for_selector("[data-rn-loeschen]", state="detached", timeout=8000)
                ausgeblendet = True
                break
            zurueck_bis_zu()
            if s.locator("[data-rn-loeschen], [data-rn-aendern]").count():
                s.locator(".blatt-fuss [data-pe-z]").first.click()
            s.wait_for_timeout(400)
        s.wait_for_timeout(800)
        pruefe("Rennen aus den Daten: ausgeblendet, ein Rennen weniger", ausgeblendet and s.locator("#pl-rennen .pl-rk").count() == n - 2, str(s.locator("#pl-rennen .pl-rk").count()))
        # Hauptrennen (Priorität A): ändern, aber nicht löschen – weder im Rennen-Blatt noch in den Schritten
        s.evaluate("location.hash = '#plan-rennen'")
        s.wait_for_timeout(500)
        karte_a = s.locator("#pl-rennen .pl-rk.a")
        pruefe("Ein Hauptrennen (A) steht im Plan", karte_a.count() >= 1, str(s.locator("#pl-rennen .pl-rk").count()))
        karte_a.first.locator("[data-rn-edit]").click()
        s.wait_for_selector("[data-rn-aendern], input[name=rn-sport]", state="attached", timeout=8000)
        if s.locator("[data-rn-aendern]").count():
            kachel = s.locator("#v59-ov .rn-kachel").nth(3).inner_text()
            pruefe("Hauptrennen (A): Rennen-Blatt ohne «Löschen», mit Hinweis", "A" in kachel and s.locator("[data-rn-loeschen]").count() == 0 and "nicht löschen" in s.inner_text("#v59-ov"), kachel + " | " + s.inner_text("#v59-ov")[:200])
            s.locator("[data-rn-aendern]").click()
            s.wait_for_selector("input[name=rn-sport]", state="attached", timeout=8000)
        pruefe("Hauptrennen (A): auch in den Schritten kein «Löschen»/«Ausblenden»", s.locator("[data-rn-weg]").count() == 0)
        zurueck_bis_zu()
        if s.locator("[data-rn-loeschen], [data-rn-aendern]").count():
            s.locator(".blatt-fuss [data-pe-z]").first.click()
        s.wait_for_timeout(400)

        # ---- Planeinstellungen → Allgemein → Rennen ----
        s.evaluate("window.V75UI.flow({ seite: 'allgemein' })")
        s.wait_for_selector("[data-pe='rennen']", timeout=8000)
        pruefe("Planeinstellungen: Zeile «Rennen» mit Kurzliste", "Rennen" in s.locator("[data-pe='rennen']").inner_text())
        s.locator("[data-pe='rennen']").click()
        s.wait_for_selector("[data-rn-neu]", timeout=8000)
        pruefe("Blatt «Rennen» in den Planeinstellungen führt die Liste", s.locator("[data-rn]").count() == n - 2, str(s.locator("[data-rn]").count()))
        s.screenshot(path=str(BILDER / "planeinstellungen-rennen.png"))
        ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK RENNEN: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
