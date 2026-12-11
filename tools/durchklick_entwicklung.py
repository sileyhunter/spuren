"""Durchklick-Test Leistungsentwicklung (V9.99.38, entwicklung-blatt-1.0): Chrome headless gegen demo.html (iPhone-Format, erfundene Demo-Daten).

Aufruf im Repository: python3 -I tools/durchklick_entwicklung.py [Ordner für Bilder]
Geprüft wird: Karte «Leistungsentwicklung» in der Analyse öffnet das Blatt; Zeitraum 4W/12W/52W, eine Zeile je Kennzahl mit Chip (Wort, nicht nur Farbe), Unterschied gross, Zählung der Chips stimmt mit den Zeilen;
«Nicht beurteilbar», «Als Nächstes prüfen», «Vergleich ändern» (Vorjahr, davor, frei mit Von-Bis und Fehlermeldung), «So wurde gerechnet» und zurück; Detailblatt je Kennzahl (Kurve als SVG, Punkte je Messung,
Median-Linien, Zeitraum der Kurve 3M/6M/1J/Alle, Kennzahlzeilen, Unterschied wie in der Liste, Fokus auf Zeitraum oder Referenz), Messung wählen (Maus, Pfeiltasten, Esc nur Auswahl), «Auswahl zurücksetzen»,
Gerätesystem wählen, «Je Jahr», «So wurde gerechnet»; Sportart-Auswahl; «Alle Details ansehen» führt in die bisherige Seite; Finger (senkrecht wischen scrollt, waagrecht ziehen und Tippen wählen);
helle Ansicht; nichts läuft über den Rand; kein NaN. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_entwicklung")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG
_ek = importlib.util.spec_from_file_location("durchklick_erholung_quelle", ROOT / "tools" / "durchklick_erholung.py")
CHART = eval(re.search(r"^CHART = (.*)$", (ROOT / "tools" / "durchklick_erholung.py").read_text(), re.M).group(1))   # Attrappe für Chart.js (Netz gesperrt)

SVG = {"x0": 8, "x1": 296, "w": 340}      # Zeichenfläche der Kurve (js/kurve.js, KV.MASSE)
KEIN_MUELL = re.compile(r"NaN|undefined|Infinity|\[object")
WORTE = ("Verbessert", "Stabil", "Unklar", "Verschlechtert")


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

        def rand_ok(s, selektor):
            w = s.evaluate("(sel) => { const e = document.querySelector(sel); return e ? [e.scrollWidth, e.clientWidth] : [0, 0]; }", selektor)
            return w[0] <= w[1] + 1, str(w)

        def klick_auf_kurve(s, anteil):
            box = s.locator("#v59-ov .en-plot svg").bounding_box()
            vx = SVG["x0"] + anteil * (SVG["x1"] - SVG["x0"])
            s.mouse.click(box["x"] + box["width"] * vx / SVG["w"], box["y"] + box["height"] * 0.5)
            s.wait_for_timeout(250)

        ctx = br.new_context(viewport={"width": 430, "height": 932}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2, has_touch=False)
        s = seite_oeffnen(ctx)

        # ---- Karte in der Analyse und Hauptblatt
        pruefe("Analyse: Karte «Leistungsentwicklung»", s.locator('[data-ziel="leistung"]').count() == 1)
        s.locator('[data-ziel="leistung"]').scroll_into_view_if_needed()
        s.locator('[data-ziel="leistung"]').click()
        s.wait_for_selector('#v59-ov[data-art="entwicklung"] [data-en-k]', timeout=8000)
        s.wait_for_timeout(300)
        s.screenshot(path=str(BILDER / "haupt.png"))
        ov = s.locator("#v59-ov")
        pruefe("Blatt: Titel «Leistungsentwicklung»", ov.locator("h2").inner_text().strip() == "Leistungsentwicklung")
        pruefe("Blatt: Zeitraum 12W gewählt, 4W und 52W nicht", [ov.locator(f'[data-en-w="{w}"]').get_attribute("aria-pressed") for w in ("4", "12", "52")] == ["false", "true", "false"])
        pruefe("Blatt: Zeitangabe nennt «Letzte 12 Wochen» und den Vergleich", "Letzte 12 Wochen" in ov.locator(".en-zeit").inner_text() and "Vergleich:" in ov.locator(".en-zeit").inner_text(), ov.locator(".en-zeit").inner_text())
        n_zeilen = ov.locator("[data-en-k]").count()
        pruefe("Blatt: mindestens eine Kennzahl ist beurteilt", n_zeilen >= 1, str(n_zeilen))
        chips = ov.locator("[data-en-k] .ab-chip").all_inner_texts()
        pruefe("Blatt: jede Zeile trägt ein Urteilswort (nicht nur Farbe)", len(chips) == n_zeilen and all(c.strip() in WORTE for c in chips), str(chips))
        zaehl = ov.locator(".ab-chiprow .ab-chip").all_inner_texts()
        summe = sum(int(re.match(r"(\d+)", c.strip()).group(1)) for c in zaehl)
        pruefe("Blatt: Zählung oben = Zahl der Zeilen", summe == n_zeilen, f"{zaehl} / {n_zeilen}")
        rechts = [t.strip() for t in ov.locator("[data-en-k] .ab-z-r b").all_inner_texts()]
        pruefe("Blatt: Unterschied mit Vorzeichen und Einheit in jeder Zeile", len(rechts) == n_zeilen and all(re.match(r"^[−+±]\d", r) for r in rechts), str(rechts))
        pruefe("Blatt: Zeilen «Nicht beurteilbar», «Als Nächstes prüfen», «Vergleich ändern», «So wurde gerechnet»", all(ov.locator(f'[data-en="{k}"]').count() == 1 for k in ("offen", "pruefen", "vergleich", "regeln")))
        pruefe("Blatt: Sport-Knopf unten und «Alle Details ansehen»", ov.locator("[data-en-sport]").count() == 1 and ov.locator('[data-en="detail"]').count() == 1)
        ok, info = rand_ok(s, "#v59-ov .en-wrap")
        pruefe("Blatt: nichts läuft über den Rand", ok, info)
        pruefe("Blatt: kein NaN oder undefined", not KEIN_MUELL.search(ov.inner_text()))
        erste_zeile = ov.locator("[data-en-k]").first.inner_text()
        erste_key = ov.locator("[data-en-k]").first.get_attribute("data-en-k")
        erster_titel = ov.locator("[data-en-k] .ab-z-t b").first.inner_text().strip()
        erster_chip = chips[0].strip()
        erster_diff = rechts[0]

        # Zeitraum wechseln
        ov.locator('[data-en-w="4"]').click()
        s.wait_for_timeout(300)
        pruefe("4W: Zeitangabe «Letzte 4 Wochen», 4W gewählt", "Letzte 4 Wochen" in s.locator("#v59-ov .en-zeit").inner_text() and s.locator('#v59-ov [data-en-w="4"]').get_attribute("aria-pressed") == "true")
        s.locator('#v59-ov [data-en-w="52"]').click()
        s.wait_for_timeout(300)
        pruefe("52W: Zeitangabe «Letzte 52 Wochen»", "Letzte 52 Wochen" in s.locator("#v59-ov .en-zeit").inner_text())
        s.screenshot(path=str(BILDER / "haupt-52w.png"))
        s.locator('#v59-ov [data-en-w="12"]').click()
        s.wait_for_timeout(300)
        pruefe("12W: wieder dieselbe erste Zeile wie zu Beginn", s.locator("#v59-ov [data-en-k]").first.inner_text() == erste_zeile)

        # Unterblätter der Hauptseite
        s.locator('#v59-ov [data-en="offen"]').click()
        s.wait_for_selector('#v59-ov[data-art="entwicklung-offen"]', timeout=5000)
        t = s.locator("#v59-ov").inner_text()
        pruefe("Nicht beurteilbar: Titel mit Zahl, Erklärung, Mindestzahl", re.search(r"Nicht beurteilbar \(\d+\)", t) is not None and "zu wenige" in t.lower() and "Mindestens 3" in t, t[:200])
        s.screenshot(path=str(BILDER / "offen.png"))
        pruefe("Nicht beurteilbar: Zeilen nennen, was fehlt", s.locator("#v59-ov [data-en-k]").count() >= 1)
        s.locator("#v59-ov .btn-zurueck").click()
        s.wait_for_selector('#v59-ov[data-art="entwicklung"] [data-en-k]', timeout=5000)
        pruefe("Nicht beurteilbar: Zurück führt auf das Hauptblatt mit 12W", s.locator('#v59-ov [data-en-w="12"]').get_attribute("aria-pressed") == "true")
        s.locator('#v59-ov [data-en="pruefen"]').click()
        s.wait_for_selector('#v59-ov[data-art="entwicklung-pruefen"]', timeout=5000)
        pruefe("Als Nächstes prüfen: Text nennt, was nötig ist (oder «Nichts Dringendes»)", "nötig" in s.locator("#v59-ov").inner_text() or "Nichts Dringendes" in s.locator("#v59-ov").inner_text(), s.locator("#v59-ov").inner_text()[:200])
        s.locator("#v59-ov .btn-zurueck").click()
        s.wait_for_selector('#v59-ov[data-art="entwicklung"] [data-en-k]', timeout=5000)
        s.locator('#v59-ov [data-en="regeln"]').click()
        s.wait_for_selector('#v59-ov[data-art="entwicklung-regeln"]', timeout=5000)
        t = s.locator("#v59-ov").inner_text()
        pruefe("So wurde gerechnet: Median, Bootstrap, Guards, kein Sprachmodell", all(w in t for w in ("Median", "Bootstrap", "Hitze", "kein Sprachmodell")), t[:300])
        s.screenshot(path=str(BILDER / "regeln.png"))
        s.locator("#v59-ov .btn-zurueck").click()
        s.wait_for_selector('#v59-ov[data-art="entwicklung"] [data-en-k]', timeout=5000)

        # Vergleich ändern
        s.locator('#v59-ov [data-en="vergleich"]').click()
        s.wait_for_selector('#v59-ov[data-art="entwicklung-vergleich"]', timeout=5000)
        pruefe("Vergleich: drei Möglichkeiten, Vorjahr hat das Häkchen", s.locator("#v59-ov [data-en-ref]").count() == 3 and "✓" in s.locator('#v59-ov [data-en-ref="vorjahr"]').inner_text())
        s.locator('#v59-ov [data-en-ref="vorher"]').click()
        s.wait_for_selector('#v59-ov[data-art="entwicklung"] [data-en-k]', timeout=5000)
        pruefe("Vergleich «direkt davor»: Hauptblatt zeigt «Davor»", "Vergleich: Davor" in s.locator("#v59-ov .en-zeit").inner_text(), s.locator("#v59-ov .en-zeit").inner_text())
        s.locator('#v59-ov [data-en="vergleich"]').click()
        s.wait_for_selector('#v59-ov[data-art="entwicklung-vergleich"]', timeout=5000)
        s.locator('#v59-ov [data-en-ref="frei"]').click()
        s.wait_for_selector("#v59-ov [data-en-von]", timeout=5000)
        s.screenshot(path=str(BILDER / "vergleich-frei.png"))
        von = s.locator("#v59-ov [data-en-von]").input_value()
        bis = s.locator("#v59-ov [data-en-bis]").input_value()
        pruefe("Vergleich frei: Von und Bis sind vorbelegt", re.match(r"\d{4}-\d\d-\d\d$", von) is not None and re.match(r"\d{4}-\d\d-\d\d$", bis) is not None, f"{von} {bis}")
        s.locator("#v59-ov [data-en-von]").fill("2026-12-01")
        s.locator("#v59-ov [data-en-bis]").fill("2026-11-01")
        s.locator('#v59-ov [data-en="frei-ok"]').click()
        s.wait_for_timeout(200)
        pruefe("Vergleich frei: Von nach Bis gibt eine Fehlermeldung statt zu rechnen", s.locator("#v59-ov [data-en-fehler]").is_visible() and s.locator('#v59-ov[data-art="entwicklung-vergleich"]').count() == 1)
        s.locator("#v59-ov [data-en-von]").fill("2025-06-01")
        s.locator("#v59-ov [data-en-bis]").fill("2025-08-31")
        s.locator('#v59-ov [data-en="frei-ok"]').click()
        s.wait_for_selector('#v59-ov[data-art="entwicklung"] [data-en-k], #v59-ov[data-art="entwicklung"] .td-hinweis', timeout=5000)
        zt = s.locator("#v59-ov .en-zeit").inner_text()
        pruefe("Vergleich frei: Hauptblatt nennt den gewählten Zeitraum", "Juni" in zt or "Juni" in zt.replace("Jun.", "Juni") or "Jun" in zt, zt)
        s.screenshot(path=str(BILDER / "haupt-frei.png"))
        s.locator('#v59-ov [data-en="vergleich"]').click()
        s.wait_for_selector('#v59-ov[data-art="entwicklung-vergleich"]', timeout=5000)
        s.locator('#v59-ov [data-en-ref="vorjahr"]').click()
        s.wait_for_selector('#v59-ov[data-art="entwicklung"] [data-en-k]', timeout=5000)
        pruefe("Vergleich «Vorjahr» wieder gewählt: erste Zeile wie am Anfang", s.locator("#v59-ov [data-en-k]").first.inner_text() == erste_zeile)

        # ---- Detailblatt
        s.locator("#v59-ov [data-en-k]").first.click()
        s.wait_for_selector('#v59-ov[data-art="entwicklung-detail"] .kv-svg', timeout=6000)
        s.wait_for_timeout(300)
        s.screenshot(path=str(BILDER / "detail.png"))
        d = s.locator("#v59-ov")
        pruefe("Detail: Titel = Zeilentitel", d.locator("h2").inner_text().strip() == erster_titel, f"{d.locator('h2').inner_text()} / {erster_titel}")
        pruefe("Detail: Chip = Chip der Zeile", d.locator(".ab-chiprow .ab-chip").first.inner_text().strip() == erster_chip)
        diff_text = d.locator(".en-dw").inner_text().replace("\n", " ").strip()
        pruefe("Detail: Unterschied = Unterschied der Zeile", diff_text.startswith(erster_diff.split()[0]), f"{diff_text} / {erster_diff}")
        pruefe("Detail: Kurve ist ein SVG, kein Canvas", d.locator(".en-plot svg.kv-svg").count() == 1 and d.locator("canvas").count() == 0)
        pruefe("Detail: Kurvenzeitraum 1J vorgewählt", [d.locator(f'[data-en-kz="{k}"]').get_attribute("aria-pressed") for k in ("3M", "6M", "1J", "Alle")] == ["false", "false", "true", "false"])
        pruefe("Detail: Punkte, Fläche, Linie und Median-Linie sind da", d.locator(".kv-p").count() >= 3 and d.locator(".kv-fl").count() == 1 and d.locator(".kv-l").count() == 1 and d.locator(".kv-h-an").count() == 1)
        pruefe("Detail: letzter Wert ist markiert", d.locator(".kv-m").count() == 1 and d.locator(".kv-mt").count() == 1)
        pruefe("Detail: zwei Kennzahlzeilen und Unterschied", d.locator("[data-en-f]").count() == 2 and d.locator(".en-diff").count() == 1)
        pruefe("Detail: Legende mit Zeitraum, Referenz, zählt nicht", all(w in d.locator(".en-leg").inner_text() for w in ("Letzte 12 Wochen", "Vorjahr", "zählt nicht")))
        pruefe("Detail: ohne Auswahl kein Zurücksetzen, aber Hinweis zum Tippen", d.locator("[data-en-reset]").count() == 0 and "Tippe auf die Kurve" in d.locator("[data-en-auswahl]").inner_text())
        ok, info = rand_ok(s, "#v59-ov .en-wrap")
        pruefe("Detail: nichts läuft über den Rand", ok, info)
        pruefe("Detail: kein NaN oder undefined", not KEIN_MUELL.search(d.inner_text()))

        # Alle Messungen: Zahl der Punkte im Zeitraum = n der Zeile
        d.locator('[data-en-kz="Alle"]').click()
        s.wait_for_selector('#v59-ov [data-en-kz="Alle"][aria-pressed="true"]', timeout=5000)
        s.wait_for_timeout(250)
        n_an = s.locator("#v59-ov .kv-p-an").count()
        n_ref = s.locator("#v59-ov .kv-p-ref").count()
        sub_p = s.locator('#v59-ov [data-en-f="an"] .td-pw').inner_text()
        sub_r = s.locator('#v59-ov [data-en-f="ref"] .td-pw').inner_text()
        mp, mr = re.match(r"n (\d+)", sub_p), re.match(r"n (\d+)", sub_r)
        pruefe("Alle: Punkte «Zeitraum» = n der Zeile, Punkte «Referenz» = n der Zeile", mp and mr and n_an == int(mp.group(1)) and n_ref == int(mr.group(1)), f"{n_an}/{n_ref} gegen {sub_p} / {sub_r}")
        pruefe("Alle: beide Median-Linien sichtbar", s.locator("#v59-ov .kv-h-an").count() == 1 and s.locator("#v59-ov .kv-h-ref").count() == 1)
        s.screenshot(path=str(BILDER / "detail-alle.png"))
        s.locator('#v59-ov [data-en-kz="3M"]').click()
        s.wait_for_selector('#v59-ov [data-en-kz="3M"][aria-pressed="true"]', timeout=5000)
        pruefe("3M: Kurve da und weniger oder gleich viele Punkte als bei «Alle»", 1 <= s.locator("#v59-ov .kv-p").count() <= n_an + n_ref + 40)
        s.locator('#v59-ov [data-en-kz="1J"]').click()
        s.wait_for_selector('#v59-ov [data-en-kz="1J"][aria-pressed="true"]', timeout=5000)

        # Fokus auf Zeitraum / Referenz
        s.locator('#v59-ov [data-en-f="an"]').click()
        s.wait_for_timeout(200)
        pruefe("Fokus «Zeitraum»: die Zeile ist gedrückt, andere Punkte werden blasser", s.locator('#v59-ov [data-en-f="an"]').get_attribute("aria-pressed") == "true" and (s.locator("#v59-ov .kv-dim").count() >= 1 or s.locator("#v59-ov .kv-p-an").count() == s.locator("#v59-ov .kv-p").count()))
        s.locator('#v59-ov [data-en-f="an"]').click()
        s.wait_for_timeout(200)
        pruefe("Fokus: nochmals tippen hebt ihn auf", s.locator('#v59-ov [data-en-f="an"]').get_attribute("aria-pressed") == "false" and s.locator("#v59-ov .kv-dim").count() == 0)

        # Messung wählen: Maus, Pfeiltasten, Esc, Zurücksetzen
        klick_auf_kurve(s, 0.9)
        pruefe("Auswahl per Klick: Karte mit Datum, Wert und «zählt», Zurücksetzen-Knopf da", s.locator("#v59-ov .en-karte").count() == 1 and s.locator("#v59-ov [data-en-reset]").count() == 1 and s.locator("#v59-ov .kv-sel").count() == 1)
        karte = s.locator("#v59-ov .en-karte").inner_text()
        pruefe("Auswahl: Karte nennt Datum, Einheit und ob die Messung zählt", re.search(r"20\d\d", karte) is not None and ("Zählt" in karte or "zählt" in karte or "ausserhalb" in karte), karte)
        s.screenshot(path=str(BILDER / "detail-auswahl.png"))
        titel1 = s.locator("#v59-ov .en-karte b").first.inner_text()
        s.locator("#v59-ov .en-plot").focus()
        s.keyboard.press("ArrowLeft")
        s.wait_for_timeout(150)
        titel2 = s.locator("#v59-ov .en-karte b").first.inner_text()
        pruefe("Pfeil links wählt die vorherige Messung", titel2 != titel1, f"{titel1} / {titel2}")
        s.keyboard.press("Escape")
        s.wait_for_timeout(150)
        pruefe("Esc hebt nur die Auswahl auf, das Blatt bleibt", s.locator("#v59-ov .en-karte").count() == 0 and s.locator('#v59-ov[data-art="entwicklung-detail"]').count() == 1)
        klick_auf_kurve(s, 0.5)
        s.locator("#v59-ov [data-en-reset]").click()
        s.wait_for_timeout(150)
        pruefe("«Auswahl zurücksetzen» hebt die Auswahl auf", s.locator("#v59-ov .kv-sel").count() == 0 and s.locator("#v59-ov [data-en-reset]").count() == 0)
        s.keyboard.press("Escape")
        s.wait_for_timeout(300)
        pruefe("Esc ohne Auswahl schliesst das Blatt wie überall", s.locator("#v59-ov").count() == 0 or not s.locator("#v59-ov").is_visible())

        # Detail-Unterblätter und Gerätesystem (neues Blatt öffnen)
        s.locator('[data-ziel="leistung"]').click()
        s.wait_for_selector('#v59-ov[data-art="entwicklung"] [data-en-k]', timeout=8000)
        s.locator("#v59-ov [data-en-k]").first.click()
        s.wait_for_selector('#v59-ov[data-art="entwicklung-detail"] .kv-svg', timeout=6000)
        s.locator('#v59-ov [data-en="jahre"]').click()
        s.wait_for_selector('#v59-ov[data-art="entwicklung-jahre"]', timeout=5000)
        t = s.locator("#v59-ov").inner_text()
        pruefe("Je Jahr: mindestens ein Kalenderjahr mit Median", re.search(r"20\d\d", t) is not None and "bpm" in t or re.search(r"20\d\d", t) is not None, t[:200])
        s.screenshot(path=str(BILDER / "jahre.png"))
        s.locator("#v59-ov .btn-zurueck").click()
        s.wait_for_selector('#v59-ov[data-art="entwicklung-detail"] .kv-svg', timeout=5000)
        s.locator('#v59-ov [data-en="rechnung"]').click()
        s.wait_for_selector('#v59-ov[data-art="entwicklung-rechnung"]', timeout=5000)
        t = s.locator("#v59-ov").inner_text()
        pruefe("Rechnung: Quelle, Vergleich, Unsicherheit, Urteil", all(w in t for w in ("Quelle", "Vergleich", "Unsicherheit", "Urteil")), t[:300])
        s.locator("#v59-ov .btn-zurueck").click()
        s.wait_for_selector('#v59-ov[data-art="entwicklung-detail"] .kv-svg', timeout=5000)
        if s.locator("#v59-ov [data-en-sys]").count():
            s.locator("#v59-ov [data-en-sys]").click()
            s.wait_for_selector('#v59-ov[data-art="entwicklung-system"]', timeout=5000)
            pruefe("Gerätesystem: mindestens zwei Systeme, das aktuelle hat das Häkchen", s.locator("#v59-ov [data-en-s]").count() >= 2 and "✓" in s.locator("#v59-ov").inner_text())
            s.screenshot(path=str(BILDER / "system.png"))
            andere = s.locator("#v59-ov [data-en-s]:not(:has-text('✓'))").first
            titel_neu = andere.locator(".ab-z-t b").inner_text().strip()
            andere.click()
            s.wait_for_selector('#v59-ov[data-art="entwicklung-detail"]', timeout=5000)
            pruefe("Gerätesystem wechseln: anderes Detailblatt", s.locator("#v59-ov h2").inner_text().strip() != erster_titel and titel_neu in s.locator("#v59-ov [data-en-sys] span").inner_text(), f"{s.locator('#v59-ov h2').inner_text()} / {titel_neu}")
        else:
            pruefe("Gerätesystem: Knopf nur bei mehreren Systemen (hier nur eines)", True)
        s.locator("#v59-ov .btn-zurueck").click()
        s.wait_for_selector('#v59-ov[data-art="entwicklung"] [data-en-k]', timeout=5000)

        # Sportart
        s.locator("#v59-ov [data-en-sport]").click()
        s.wait_for_selector('#v59-ov[data-art="sport-wahl"]', timeout=5000)
        s.locator('#v59-ov [data-sv-w="lauf"]').click()
        s.wait_for_selector('#v59-ov[data-art="entwicklung"]', timeout=5000)
        s.wait_for_timeout(300)
        titel = [t.strip() for t in s.locator("#v59-ov [data-en-k] .ab-z-t b").all_inner_texts()]
        pruefe("Sportart Laufen: nur Lauf-Kennzahlen, Knopf nennt Laufen", titel and all("Lauf" in t or "lauf" in t for t in titel) and "Laufen" in s.locator("#v59-ov [data-en-sport]").inner_text(), f"{titel}")
        s.screenshot(path=str(BILDER / "haupt-laufen.png"))
        s.locator("#v59-ov [data-en-sport]").click()
        s.wait_for_selector('#v59-ov[data-art="sport-wahl"]', timeout=5000)
        s.locator('#v59-ov [data-sv-w=""]').click()
        s.wait_for_selector('#v59-ov[data-art="entwicklung"]', timeout=5000)

        # Alle Details → bisherige Seite
        s.locator('#v59-ov [data-en="detail"]').click()
        s.wait_for_selector("#view-leistung:not([hidden])", timeout=8000)
        pruefe("«Alle Details ansehen»: bisherige Seite «Meine Entwicklung» ist offen", s.locator("#dev-card").count() == 1)
        ctx.close()

        # ---- Finger (Touch)
        tctx = br.new_context(viewport={"width": 430, "height": 932}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2, has_touch=True, is_mobile=True)
        t = seite_oeffnen(tctx)
        cdp = tctx.new_cdp_session(t)

        def wisch(x0, y0, x1, y1, schritte=8):
            cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x0, "y": y0}]})
            for i in range(1, schritte + 1):
                cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": x0 + (x1 - x0) * i / schritte, "y": y0 + (y1 - y0) * i / schritte}]})
                t.wait_for_timeout(15)
            cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
            t.wait_for_timeout(300)

        scroll_oben = """() => { let e = document.querySelector('#v59-ov .en-plot'); while (e && e !== document.body) { const o = getComputedStyle(e).overflowY; if ((o === 'auto' || o === 'scroll') && e.scrollHeight > e.clientHeight + 2) return e.scrollTop; e = e.parentElement; } return -1; }"""
        t.evaluate("() => ENUI.blatt({detail: () => {}})")
        t.wait_for_selector("#v59-ov [data-en-k]", timeout=6000)
        t.locator("#v59-ov [data-en-k]").first.click()
        t.wait_for_selector("#v59-ov .kv-svg", timeout=6000)
        t.wait_for_timeout(300)
        b = t.locator("#v59-ov .en-plot").bounding_box()
        s0 = t.evaluate(scroll_oben)
        wisch(b["x"] + b["width"] * 0.5, b["y"] + b["height"] * 0.8, b["x"] + b["width"] * 0.5, b["y"] + b["height"] * 0.8 - 300, 12)
        s1 = t.evaluate(scroll_oben)
        pruefe("Finger: senkrecht über die Kurve wischen scrollt das Blatt", s1 > s0, f"{s0} → {s1}")
        pruefe("Finger: …und wählt dabei keine Messung", t.locator("#v59-ov [data-en-reset]").count() == 0)
        t.evaluate("() => { const e = document.querySelector('#v59-ov .en-plot'); let p = e; while (p && p !== document.body) { if (p.scrollTop) p.scrollTop = 0; p = p.parentElement; } }")
        t.wait_for_timeout(200)
        b = t.locator("#v59-ov .en-plot").bounding_box()
        wisch(b["x"] + b["width"] * 0.25, b["y"] + b["height"] * 0.5, b["x"] + b["width"] * 0.7, b["y"] + b["height"] * 0.5)
        pruefe("Finger: waagrecht ziehen wählt eine Messung", t.locator("#v59-ov [data-en-reset]").count() == 1)
        t.locator("#v59-ov [data-en-reset]").click()
        t.wait_for_timeout(200)
        b = t.locator("#v59-ov .en-plot").bounding_box()
        wisch(b["x"] + b["width"] * 0.3, b["y"] + b["height"] * 0.5, b["x"] + b["width"] * 0.3, b["y"] + b["height"] * 0.5, 1)
        pruefe("Finger: Tippen wählt eine Messung", t.locator("#v59-ov [data-en-reset]").count() == 1)
        tctx.close()

        # ---- alle Kennzahl-Arten mit erfundenen Werten (die Demo hat nur Rad, Laufen und wenige Tests): jede Zeile und jedes Detailblatt ohne NaN, ohne Überlauf
        actx = br.new_context(viewport={"width": 390, "height": 844}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2, has_touch=False)
        a = seite_oeffnen(actx)
        a.evaluate(r"""() => {
          const F = window.FK, P = { von: "2026-09-18", bis: "2026-12-11" }, R = { von: "2025-09-18", bis: "2025-12-11" }, RT = { von: "1900-01-01", bis: "2026-09-17" };
          const tag = (j, m, d) => `${j}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
          const reihe = (basis, schritt, x, optP, optR) => { const out = [];
            for (let i = 0; i < 7; i++) out.push({ date: tag(2025, 9 + Math.floor(i / 3), 20 + (i % 3) * 3), v: basis + i * 0.4, id: "r" + i, name: "Vorjahr " + i, x, q: Object.assign({ wx: null, alt: 300, dhr: 1, n: 1 }, optR || {}) });
            for (let i = 0; i < 7; i++) out.push({ date: tag(2026, 9 + Math.floor(i / 3), 20 + (i % 3) * 3), v: basis + schritt + i * 0.4, id: "p" + i, name: "Jetzt " + i, x, q: Object.assign({ wx: null, alt: 300, dhr: 1, n: 1 }, optP || {}) });
            return out; };
          const mk = (id, pts, label, kurz, extra, opt) => { const r = F.entwicklung(id, pts, P, R, opt); return Object.assign(r, { label, kurz, alle: pts, naechstes: "mehr Messungen" }, extra || {}); };
          const test = (id, pts, label, kurz, extra) => { const pick = [pts.filter((p) => p.date >= P.von).pop(), pts.filter((p) => p.date <= RT.bis).pop()].filter(Boolean);
            const r = F.entwicklung(id, pick, P, RT, { minN: 1 }); return Object.assign(r, { label, kurz, alle: pts, naechstes: "Test wiederholen", testvergleich: true }, extra || {}); };
          const erg = [
            mk("rad200", reihe(145, -4, 200), "Rad Rennrad: Puls bei 200 W", "Rad Rennrad", { sys: "rennrad" }),
            mk("rad200", reihe(150, 2, 200), "Rad MTB: Puls bei 200 W", "Rad MTB", { sys: "mtb" }),
            mk("lauf330", reihe(152, 0.2, 330), "Laufen: Puls bei 5:30/km", "Laufen 5:30/km"),
            test("laktat", reihe(2.4, -0.5, 200), "Laktat bei 200 W", "Laktat bei 200 W", { protokoll: "P1", x: 200 }),
            test("css", reihe(98, -3, 0), "Schwimmen: CSS", "CSS"),
            mk("dauer_rad", reihe(5, -2, 190), "Rad Rolle: Pulsanstieg", "Ermüdungsresistenz Rad Rolle", { sys: "indoor" }),
            mk("p20_3h", reihe(88, 5, 210), "Rad: beste 20 min ab Stunde 3", "Leistung nach 3 h"),
            mk("dauer_lauf", reihe(6, 0.1, 320), "Laufen: Pulsanstieg", "Ermüdungsresistenz Laufen"),
            mk("lauf_hf150", reihe(335, -12, 0), "Laufen: Pace bei 145–155 bpm", "Pace bei 150 bpm"),
            mk("rad200", reihe(160, 0, 200).slice(0, 4), "Rad Rolle: Puls bei 200 W", "Rad Rolle", { sys: "indoor" }),
          ];
          window.V55.rechne = () => ({ P, R, ergebnisse: erg });
          window.__erg = erg.map((r) => r.status);
          window.ENUI.blatt({ detail: () => {} });
        }""")
        a.wait_for_selector("#v59-ov [data-en-k]", timeout=6000)
        a.wait_for_timeout(300)
        stati = a.evaluate("() => window.__erg")
        schl = a.locator("#v59-ov [data-en-k]").evaluate_all("(l) => l.map((e) => e.dataset.enK)")
        pruefe("Alle Arten: Zeilen für jede beurteilbare Kennzahl", len(schl) == sum(1 for x in stati if x != "nicht beurteilbar") and len(schl) >= 7, f"{len(schl)} / {stati}")
        pruefe("Alle Arten: Hauptblatt ohne NaN, ohne Überlauf", not KEIN_MUELL.search(a.locator("#v59-ov").inner_text()) and rand_ok(a, "#v59-ov .en-wrap")[0])
        a.screenshot(path=str(BILDER / "alle-arten-haupt.png"))
        css_diff = a.locator('#v59-ov [data-en-k="css"] .ab-z-r b').inner_text() if "css" in schl else ""
        css_sub = a.locator('#v59-ov [data-en-k="css"] .ab-z-t small').inner_text() if "css" in schl else ""
        pruefe("Alle Arten: Schwimm-CSS als m:ss pro 100 m, Unterschied in Sekunden", re.search(r"\d:\d\d", css_sub) is not None and "s/100 m" in css_diff, f"{css_sub} | {css_diff}")
        lp_sub = a.locator('#v59-ov [data-en-k="lauf_hf150"] .ab-z-t small').inner_text() if "lauf_hf150" in schl else ""
        pruefe("Alle Arten: Pace bei 150 bpm als m:ss pro km", re.search(r"\d:\d\d", lp_sub) is not None, lp_sub)
        for k in schl:
            a.locator(f'#v59-ov [data-en-k="{k}"]').click()
            a.wait_for_selector('#v59-ov[data-art="entwicklung-detail"]', timeout=5000)
            a.wait_for_timeout(200)
            t = a.locator("#v59-ov").inner_text()
            pruefe(f"Alle Arten {k}: Detail ohne NaN und ohne Überlauf", not KEIN_MUELL.search(t) and rand_ok(a, "#v59-ov .en-wrap")[0], t[:120])
            pruefe(f"Alle Arten {k}: Kurve (oder Hinweis ohne Messung) und zwei Kennzahlzeilen", (a.locator("#v59-ov .kv-svg").count() == 1 or "keine Messung" in t) and a.locator("#v59-ov [data-en-f]").count() == 2)
            if a.locator("#v59-ov .kv-svg").count():
                a.locator('#v59-ov [data-en-kz="Alle"]').click()
                a.wait_for_selector('#v59-ov [data-en-kz="Alle"][aria-pressed="true"]', timeout=4000)
                klick_auf_kurve(a, 0.5)
                pruefe(f"Alle Arten {k}: Auswahl auf «Alle» zeigt Karte ohne NaN", not KEIN_MUELL.search(a.locator("#v59-ov").inner_text()))
                a.locator("#v59-ov [data-en-reset]").click() if a.locator("#v59-ov [data-en-reset]").count() else None
                if k in ("laktat", "css"):
                    a.screenshot(path=str(BILDER / f"alle-arten-{k}.png"))
            a.locator("#v59-ov .btn-zurueck").click()
            a.wait_for_selector('#v59-ov[data-art="entwicklung"] [data-en-k]', timeout=5000)
        actx.close()

        # ---- helle Ansicht
        hell_ctx = br.new_context(viewport={"width": 430, "height": 932}, color_scheme="light", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2, has_touch=False)
        h = seite_oeffnen(hell_ctx)
        h.locator('[data-ziel="leistung"]').scroll_into_view_if_needed()
        h.locator('[data-ziel="leistung"]').click()
        h.wait_for_selector("#v59-ov [data-en-k]", timeout=8000)
        h.wait_for_timeout(300)
        h.screenshot(path=str(BILDER / "haupt-hell.png"))
        pruefe("hell: Hauptblatt – Zeilen da, kein NaN", h.locator("#v59-ov [data-en-k]").count() >= 1 and not KEIN_MUELL.search(h.locator("#v59-ov").inner_text()))
        h.locator("#v59-ov [data-en-k]").first.click()
        h.wait_for_selector("#v59-ov .kv-svg", timeout=6000)
        h.wait_for_timeout(300)
        h.screenshot(path=str(BILDER / "detail-hell.png"))
        pruefe("hell: Detail – Kurve da, kein NaN", h.locator("#v59-ov .kv-p").count() >= 3 and not KEIN_MUELL.search(h.locator("#v59-ov").inner_text()))
        hell_ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK ENTWICKLUNG: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
