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

        # ---- neues Rennen: Trailrun ----
        tag = (dt.date.today() + dt.timedelta(days=100)).isoformat()
        s.locator("[data-rn-neu]").click()
        s.wait_for_selector("input[name=rn-sport]", state="attached", timeout=8000)
        pruefe("Neues Rennen: alle sieben Sportarten zur Wahl", s.locator("input[name=rn-sport]").count() == 7)
        s.locator("[data-peok]").click()
        pruefe("ohne Sportart: Meldung statt Eintrag", "Sportart" in s.locator("[data-pef]").inner_text(), s.locator("[data-pef]").inner_text())
        s.locator("input[name=rn-sport][value=trail]").check(force=True)
        s.wait_for_selector("[data-rf=km]", timeout=5000)
        pruefe("Trailrun: Felder Strecke und Höhenmeter", s.locator("[data-rf=km]").count() == 1 and s.locator("[data-rf=hm]").count() == 1 and s.locator("[data-rf=schwimm_m]").count() == 0)
        s.fill("[data-rn-name]", "Testtrail Engadin")
        s.fill("[data-rn-short]", "Testtrail")
        s.fill("[data-rn-date]", tag)
        s.select_option("[data-rn-prio]", "B")
        s.fill("[data-rf=km]", "50")
        s.fill("[data-rf=hm]", "3000")
        s.fill("[data-rz=h]", "6")
        s.wait_for_timeout(200)
        pruefe("Zielzeit 6 h über 50 km: Tempo 7:12 min/km und 60 Hm je km", "7:12 min/km" in s.locator("[data-rn-tempo]").inner_text() and "60 Hm je km" in s.locator("[data-rn-tempo]").inner_text(), s.locator("[data-rn-tempo]").inner_text())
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
        s.wait_for_selector("input[name=rn-sport]", state="attached", timeout=8000)
        s.locator("input[name=rn-sport][value=triathlon]").check(force=True)
        s.wait_for_selector("[data-rf-klasse]", timeout=5000)
        s.select_option("[data-rf-klasse]", "halb")
        s.wait_for_timeout(200)
        pruefe("Halbdistanz füllt 1900 m, 90 km, 21,1 km", s.input_value("[data-rf=schwimm_m]") == "1900" and s.input_value("[data-rf=rad_km]") == "90" and s.input_value("[data-rf=lauf_km]") == "21,1",
               f"{s.input_value('[data-rf=schwimm_m]')}/{s.input_value('[data-rf=rad_km]')}/{s.input_value('[data-rf=lauf_km]')}")
        s.fill("[data-rf=rad_hm]", "900")
        s.fill("[data-rz=h]", "5"); s.fill("[data-rz=m]", "5"); s.fill("[data-rz=s]", "17")
        s.wait_for_timeout(200)
        pruefe("Triathlon: Zielzeit gesamt 5:05:17", "5:05:17" in s.locator("[data-rn-tempo]").inner_text(), s.locator("[data-rn-tempo]").inner_text())
        s.fill("[data-rf=rad_km]", "85")
        pruefe("eigene Strecke setzt die Klasse auf «Eigene Strecken»", s.input_value("[data-rf-klasse]") == "eigen")
        s.fill("[data-rf=rad_km]", "90")
        s.select_option("[data-rf-klasse]", "halb")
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
        s.fill("[data-rn-name]", "Skitour Test"); s.fill("[data-rn-short]", "Ski"); s.fill("[data-rn-date]", tag)
        s.locator("[data-peok]").click()
        pruefe("Skitour ohne Aufstieg: Meldung", "Aufstieg" in s.locator("[data-pef]").inner_text(), s.locator("[data-pef]").inner_text())
        s.fill("[data-rf=hm]", "1200"); s.fill("[data-rz=h]", "3")
        s.wait_for_timeout(200)
        pruefe("Skitour: Zielzeit 3 h über 1200 Hm = 400 Hm/h", "400 Hm/h" in s.locator("[data-rn-tempo]").inner_text(), s.locator("[data-rn-tempo]").inner_text())
        s.locator(".blatt-fuss [data-pe-z]").first.click()      # zurück ohne Speichern: vom Plan aus schliesst das Blatt
        s.wait_for_selector("input[name=rn-sport]", state="detached", timeout=8000)
        s.wait_for_timeout(500)
        pruefe("zurück ohne Speichern: Skitour nicht im Plan", "Skitour Test" not in s.locator("#pl-rennen").inner_text())

        # ---- Testtrail löschen, Demo-Rennen ausblenden ----
        s.evaluate("location.hash = '#plan-rennen'")
        s.wait_for_timeout(500)
        n = s.locator("#pl-rennen .pl-rk").count()
        karte = s.locator("#pl-rennen .pl-rk", has_text="Testtrail Engadin")
        karte.locator("[data-rn-edit]").click()
        s.wait_for_selector("[data-rn-weg]", timeout=8000)
        pruefe("eigenes Rennen: «Löschen»", s.locator("[data-rn-weg]").inner_text().strip() == "Löschen")
        s.locator("[data-rn-weg]").click()
        s.wait_for_selector("[data-rn-weg]", state="detached", timeout=8000)
        s.wait_for_timeout(800)
        pruefe("gelöscht: Rennen und Zähler weg", s.locator("#pl-rennen .pl-rk").count() == n - 1 and "Testtrail" not in s.locator("#countdowns").inner_text(), s.locator("#countdowns").inner_text())
        s.locator("#pl-rennen .pl-rk").last.locator("[data-rn-edit]").click()
        s.wait_for_selector("[data-rn-weg]", timeout=8000)
        pruefe("Rennen aus den Daten: «Ausblenden»", s.locator("[data-rn-weg]").inner_text().strip() == "Ausblenden")
        s.locator("[data-rn-weg]").click()
        s.wait_for_selector("[data-rn-weg]", state="detached", timeout=8000)
        s.wait_for_timeout(800)
        pruefe("ausgeblendet: ein Rennen weniger", s.locator("#pl-rennen .pl-rk").count() == n - 2, str(s.locator("#pl-rennen .pl-rk").count()))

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
