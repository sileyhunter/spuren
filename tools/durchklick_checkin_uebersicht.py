"""Durchklick-Test Check-in-Übersicht (V9.99.5, checkin-uebersicht-1.0): Chrome headless gegen demo.html (iPhone-Format, erfundene Daten: acht Check-ins der letzten Tage).

Aufruf im Repository: python3 -I tools/durchklick_checkin_uebersicht.py [Ordner für Bilder]
Geprüft wird: Kachel «Check-in» auf Home → Übersicht mit Summe (letzter Eintrag, Normal), Verlauf der 14 Tage (acht Punkte, einer erhöht), fünf Werte als n/7 mit Normal/Erhöht
(Schlaf, Energie und Beine je 5/7 am erhöhten Tag), Wert antippen → Blatt mit Verlauf und «Über …», Zurück → Übersicht, «Check-in» → Regler → Speichern (Energie auf 7 = Summe 23 von 35 → Erhöht),
Kachel zeigt «Erhöht» und «23 von 35», Übersicht zeigt «23/35 … heute» und «Bearbeiten», Bearbeiten öffnet die Regler mit den gespeicherten Werten; helle Ansicht. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_checkin_uebersicht")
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
        s.wait_for_timeout(600)
        s.evaluate("localStorage.removeItem('demo.sf.ci.aus'); localStorage.removeItem('sf.ci.aus')")
        kachel = s.locator('[data-v6="checkin"]')
        pruefe("Kachel vor dem Check-in: «offen»", "offen" in kachel.inner_text().lower(), kachel.inner_text())
        kachel.click()
        s.wait_for_selector(".cu-karte", timeout=8000)
        s.wait_for_timeout(300)
        t = s.locator("#v59-ov").inner_text()
        pruefe("Übersicht: Titel, Summe des letzten Eintrags (12/35, Normal) mit Datum", "Check-in" in t and "12/35" in t and "NORMAL" in t.upper() and "vom " in t, t[:200])
        pruefe("Verlauf der Summe: acht Punkte, einer davon erhöht, 14 Tage unten", s.locator(".cu-karte").first.locator(".cu-plot .cu-d").count() == 8 and s.locator(".cu-karte").first.locator(".cu-plot .cu-d.erhoeht").count() == 1
               and s.locator(".cu-karte").first.locator(".cu-ax span").count() == 14, str(s.locator(".cu-karte").first.locator(".cu-plot .cu-d").count()))
        karten = s.locator(".cu-wk")
        pruefe("fünf Werte (Schlaf, Energie, Beine, Kopf, Motivation) mit n/7", karten.count() == 5 and [karten.nth(i).locator(".cu-wk-n").inner_text() for i in range(5)] == ["3/7", "3/7", "2/7", "2/7", "2/7"],
               str([karten.nth(i).locator(".cu-wk-n").inner_text() for i in range(karten.count())]))
        pruefe("jede Karte hat Normal und einen kleinen Verlauf mit Punkten", all(karten.nth(i).locator(".cu-chip.normal").count() == 1 and karten.nth(i).locator(".cu-mini .cu-d").count() >= 7 for i in range(5)))
        pruefe("Knopf unten: «Check-in» (heute noch nichts eingetragen)", "Check-in" in s.locator('#v59-ov [data-ci="blatt"]').inner_text() and "Bearbeiten" not in s.locator('#v59-ov [data-ci="blatt"]').inner_text())
        s.screenshot(path=str(BILDER / "uebersicht.png"))
        s.locator("#v59-ov .te-box").evaluate("e => e.scrollTo(0, e.scrollHeight)")
        s.wait_for_timeout(200)
        s.screenshot(path=str(BILDER / "uebersicht-unten.png"))
        # Wert öffnen
        s.locator('[data-ciw="schlaf"]').click()
        s.wait_for_selector(".cu-ueber", timeout=5000)
        t2 = s.locator("#v59-ov").inner_text()
        tl = t2.lower()
        pruefe("Blatt «Schlaf»: 3/7, Normal, Wort, Datum «vom 8.12.» (nicht «8.12.2»), «Über Schlaf», Hinweis auf die Einteilung",
               all(x in tl for x in ("3/7", "normal", "eher erholsam", "über schlaf", "erhöht ab 5 von 7")) and re.search(r"vom \d{1,2}\.\d{1,2}\. ", tl) is not None, t2[:400])
        pruefe("Blatt «Schlaf»: acht Punkte, der erhöhte am 5/7-Tag", s.locator(".cu-plot .cu-d").count() == 8 and s.locator(".cu-plot .cu-d.erhoeht").count() == 1)
        s.screenshot(path=str(BILDER / "wert-schlaf.png"))
        s.locator('[data-ci="uebersicht"]').click()
        s.wait_for_selector(".cu-wk", timeout=5000)
        pruefe("Zurück führt in die Übersicht", s.locator(".cu-wk").count() == 5)
        # Check-in ausfüllen: Energie auf 7
        s.locator('#v59-ov [data-ci="blatt"]').click()
        s.wait_for_selector(".ci-range", timeout=8000)
        s.locator(".ci-range").nth(1).focus()
        for _ in range(3):
            s.keyboard.press("ArrowRight")
        s.locator('[data-ci="weiter"]').click()
        s.wait_for_selector('[data-ci="speichern"]', timeout=5000)
        s.locator('[data-ci="speichern"]').click()
        s.wait_for_function("document.querySelectorAll('.ci-range').length === 0", timeout=10000)
        s.wait_for_timeout(600)
        k = s.locator('[data-v6="checkin"]').inner_text()
        pruefe("Kachel nach dem Check-in: «Erhöht» und «23 von 35»", "erhöht" in k.lower() and "23 von 35" in k, k)
        s.locator('[data-v6="checkin"]').click()
        s.wait_for_selector(".cu-karte", timeout=8000)
        t3 = s.locator("#v59-ov").inner_text()
        pruefe("Übersicht: 23/35, Erhöht, «heute»; Knopf «Bearbeiten»", "23/35" in t3 and "ERHÖHT" in t3.upper() and "heute" in t3 and "Bearbeiten" in s.locator('#v59-ov [data-ci="blatt"]').inner_text(), t3[:200])
        pruefe("Verlauf der Summe: neun Punkte, zwei erhöht (der 5/5/5/4/4-Tag und heute)", s.locator(".cu-karte").first.locator(".cu-plot .cu-d").count() == 9 and s.locator(".cu-karte").first.locator(".cu-plot .cu-d.erhoeht").count() == 2)
        pruefe("Karte Energie: 7/7 erhöht", s.locator('[data-ciw="muede"] .cu-wk-n').inner_text() == "7/7" and s.locator('[data-ciw="muede"] .cu-chip.erhoeht').count() == 1)
        s.screenshot(path=str(BILDER / "uebersicht-heute.png"))
        s.locator('#v59-ov [data-ci="blatt"]').click()
        s.wait_for_selector(".ci-range", timeout=8000)
        pruefe("Bearbeiten: Regler zeigen die gespeicherten Werte (Energie 7, Rest 4)", s.locator(".ci-range").nth(1).input_value() == "7" and s.locator(".ci-range").nth(0).input_value() == "4")
        ctx.close()
        # helle Ansicht
        ctx = br.new_context(viewport={"width": 430, "height": 932}, color_scheme="light", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2)
        h = ctx.new_page()
        h.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
        h.goto(f"http://127.0.0.1:{port}/demo.html")
        h.wait_for_selector("#map canvas", state="attached", timeout=15000)
        h.wait_for_timeout(600)
        h.locator('[data-v6="checkin"]').click()
        h.wait_for_selector(".cu-karte", timeout=8000)
        h.wait_for_timeout(300)
        h.screenshot(path=str(BILDER / "uebersicht-hell.png"))
        ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK CHECK-IN-ÜBERSICHT: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
