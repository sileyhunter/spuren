"""Durchklick-Test Laktat und Schwellen (V9.99.33, laktat-blatt-1.0): Chrome headless gegen demo.html (iPhone-Format, erfundene Demo-Daten).

Aufruf im Repository: python3 -I tools/durchklick_laktat_blatt.py [Ordner für Bilder]
Geprüft wird: Analyse → Karte «Laktat und Schwellen» öffnet das Blatt (Titel, Rad/Laufen, LT1 und LT2 wie die Karte, Kurve mit Punkten, Testchips, Zeilen), LT1/LT2 antippen hebt das Band hervor,
Test ein- und ausblenden, ein Punkt öffnet das Messblatt (grosse Zahl, Werte, «Alle Angaben und Quelle»), Zonen (Puls, Leistung/Pace, fünf Zeilen, Profil), Tests und Einzelmessungen als Listen,
Einordnung, Sportwechsel, «Alle Details ansehen» führt in die alte Seite, helle Ansicht, nichts läuft über den Rand.
Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_laktat_blatt")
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
        karte = s.locator('[data-ziel="laktat"]')
        pruefe("Analyse hat die Karte «Laktat und Schwellen»", karte.count() == 1, str(karte.count()))
        ktext = karte.inner_text()
        karte.scroll_into_view_if_needed()
        karte.click()
        s.wait_for_selector("#la-wrap .la-svg", timeout=8000)
        s.wait_for_timeout(300)
        h2 = s.locator("#v59-ov h2").first.inner_text().strip()
        pruefe("Blatt heisst «Laktat und Schwellen»", h2 == "Laktat und Schwellen", h2)
        pruefe("Schalter Rad und Laufen", s.locator("[data-la-sp]").all_inner_texts() == ["Rad", "Laufen"], str(s.locator("[data-la-sp]").all_inner_texts()))
        pruefe("Rad ist gewählt", s.locator('[data-la-sp="rad"]').get_attribute("aria-pressed") == "true")
        namen = s.locator("#la-wrap .ab-kz .td-kn").all_inner_texts()
        pruefe("zwei Zeilen LT1 und LT2", [n.strip() for n in namen] == ["LT1", "LT2"], str(namen))
        gross = [x.strip() for x in s.locator("#la-wrap .ab-kz .td-kw b").all_inner_texts()]
        pruefe("LT1 und LT2 haben Zahlen", len(gross) == 2 and all(re.match(r"^\d", g) for g in gross), str(gross))
        pruefe("dieselben Zahlen wie die Karte", all(g in ktext for g in gross), f"{gross} gegen {ktext[:200]!r}")
        pruefe("Kurve hat Punkte", s.locator("#la-wrap .la-hit").count() >= 3, str(s.locator("#la-wrap .la-hit").count()))
        pruefe("Kurve hat Schwellenbänder", s.locator("#la-wrap .la-band").count() >= 1, str(s.locator("#la-wrap .la-band").count()))
        pruefe("Kurve hat Testchips", s.locator("#la-wrap .la-tchip").count() >= 1)
        zeilen = [z.strip().replace("\n", " ") for z in s.locator("#la-wrap .ab-z").all_inner_texts()]
        pruefe("Zeilen Zonen, Tests, Einzelmessungen, Einordnung", len(zeilen) == 4 and zeilen[0].startswith("Zonen") and zeilen[1].startswith("Tests") and zeilen[2].startswith("Einzelmessungen") and zeilen[3].startswith("Einordnung"), str(zeilen))
        pruefe("kein p.hint auf der Hauptansicht", s.locator("#la-wrap p.hint").count() == 0)
        breite = s.evaluate("(() => { const w = document.querySelector('#la-wrap'); return [w.scrollWidth, w.clientWidth]; })()")
        pruefe("Blatt läuft nicht über den Rand", breite[0] <= breite[1] + 1, str(breite))
        pruefe("kein NaN oder undefined im Blatt", not re.search(r"NaN|undefined", s.locator("#la-wrap").inner_text()))
        s.screenshot(path=str(BILDER / "blatt.png"))

        # LT1 antippen hebt das Band hervor, nochmals löscht
        s.locator('[data-la-lt="lt1"]').click()
        s.wait_for_timeout(200)
        pruefe("LT1 ist gedrückt", s.locator('[data-la-lt="lt1"]').get_attribute("aria-pressed") == "true")
        pruefe("Band LT1 hervorgehoben", s.locator(".la-band-lt1.la-an").count() == 1)
        s.locator('[data-la-lt="lt1"]').click()
        s.wait_for_timeout(200)
        pruefe("Band LT1 wieder normal", s.locator(".la-band.la-an").count() == 0)

        # Testchip ein- und ausblenden
        chips = s.locator("#la-wrap .la-tchip")
        if chips.count() >= 2:
            an = [c.get_attribute("aria-pressed") for c in chips.all()]
            i = an.index("false") if "false" in an else None
            if i is not None:
                n0 = s.locator("#la-wrap .la-line").count()
                chips.nth(i).click()
                s.wait_for_timeout(250)
                pruefe("Test einblenden fügt eine Linie hinzu", s.locator("#la-wrap .la-line").count() == n0 + 1, f"{n0} -> {s.locator('#la-wrap .la-line').count()}")
                s.locator("#la-wrap .la-tchip").nth(i).click()
                s.wait_for_timeout(250)
                pruefe("Test ausblenden nimmt sie wieder weg", s.locator("#la-wrap .la-line").count() == n0)

        # Punkt öffnet das Messblatt
        s.locator("#la-wrap .la-hit").last.click()
        s.wait_for_selector(".la-gross", timeout=6000)
        h2 = s.locator("#v59-ov h2").first.inner_text().strip()
        pruefe("Messblatt heisst «Stufe …» oder «Einzelmessung»", h2.startswith("Stufe") or h2 == "Einzelmessung", h2)
        pruefe("Messblatt zeigt grosse Zahl mit mmol/l", re.match(r"^\d+,\d", s.locator(".la-gross b").inner_text().strip()) is not None and "mmol/l" in s.locator(".la-gross small").inner_text())
        pruefe("Messblatt hat drei Werte", s.locator("#v59-ov .la-zk").count() == 3, str(s.locator("#v59-ov .la-zk").count()))
        pruefe("Messblatt nennt «Alle Angaben und Quelle»", s.locator('[data-la="angaben"]').count() == 1)
        s.screenshot(path=str(BILDER / "messung.png"))
        s.locator('[data-la="angaben"]').click()
        s.wait_for_selector(".la-dl", timeout=6000)
        pruefe("Angabenblatt hat Zeilen", s.locator(".la-dl dt").count() >= 3, str(s.locator(".la-dl dt").count()))
        s.locator("#v59-ov .btn-zurueck").click()
        s.wait_for_selector(".la-gross", timeout=6000)
        pruefe("Zurück aus den Angaben führt in die Messung", s.locator(".la-gross").count() == 1)
        s.locator("#v59-ov .btn-zurueck").click()
        s.wait_for_selector("#la-wrap .la-svg", timeout=6000)
        pruefe("Zurück aus der Messung führt ins Hauptblatt", s.locator("#la-wrap").count() == 1)

        # Zonen
        s.locator('[data-la="zonen"]').click()
        s.wait_for_selector("#v59-ov .la-zk", timeout=6000)
        h2 = s.locator("#v59-ov h2").first.inner_text().strip()
        pruefe("Zonenblatt heisst «Zonen Rad»", h2 == "Zonen Rad", h2)
        pruefe("fünf Zonen", s.locator("#v59-ov .la-zk").count() == 5, str(s.locator("#v59-ov .la-zk").count()))
        pruefe("Zonenbalken mit fünf Teilen", s.locator("#v59-ov .ab-zb i").count() == 5, str(s.locator("#v59-ov .ab-zb i").count()))
        pruefe("Schalter Puls und Leistung", s.locator("[data-la-zm]").all_inner_texts() == ["Puls", "Leistung"], str(s.locator("[data-la-zm]").all_inner_texts()))
        s.screenshot(path=str(BILDER / "zonen-puls.png"))
        s.locator('[data-la-zm="leistung"]').click()
        s.wait_for_timeout(250)
        pruefe("Leistung: fünf Zonen, Einheit W", s.locator("#v59-ov .la-zk").count() == 5 and "W" in s.locator("#v59-ov .la-zk .td-kw").nth(1).inner_text(), s.locator("#v59-ov .la-zk .td-kw").nth(1).inner_text())
        s.screenshot(path=str(BILDER / "zonen-leistung.png"))
        s.locator('[data-la="profil"]').click()
        s.wait_for_selector(".la-dl", timeout=6000)
        pruefe("Profilblatt heisst «Zonen vom …»", s.locator("#v59-ov h2").first.inner_text().strip().startswith("Zonen vom"))
        s.locator("#v59-ov .btn-zurueck").click()
        s.wait_for_selector("#v59-ov .la-zk", timeout=6000)
        if s.locator('[data-la="vergleich"]').count():
            s.locator('[data-la="vergleich"]').click()
            s.wait_for_selector("#v59-ov .la-zk", timeout=6000)
            pruefe("Vergleich zeigt Jetzt und Vorher", "Jetzt" in s.locator("#v59-ov").inner_text() and "Vorher" in s.locator("#v59-ov").inner_text())
            s.screenshot(path=str(BILDER / "vergleich.png"))
            s.locator("#v59-ov .btn-zurueck").click()
            s.wait_for_selector("#v59-ov .la-zk", timeout=6000)
        s.locator("#v59-ov .btn-zurueck").click()
        s.wait_for_selector("#la-wrap .la-svg", timeout=6000)

        # Tests
        nt = int(re.sub(r"\D", "", s.locator('[data-la="tests"] .ab-z-r b').inner_text()) or 0)
        s.locator('[data-la="tests"]').click()
        s.wait_for_selector("[data-la-test]", timeout=6000)
        pruefe("Testliste hat so viele Zeilen wie genannt", s.locator("[data-la-test]").count() == nt and nt >= 1, f"{s.locator('[data-la-test]').count()} gegen {nt}")
        s.screenshot(path=str(BILDER / "tests.png"))
        s.locator("[data-la-test]").first.click()
        s.wait_for_selector("#v59-ov .la-zk", timeout=6000)
        pruefe("Testblatt heisst «Test vom …»", s.locator("#v59-ov h2").first.inner_text().strip().startswith("Test vom"))
        pruefe("Testblatt zeigt LT1 und LT2", [x.strip() for x in s.locator("#v59-ov .la-zk .td-kn").all_inner_texts()] == ["LT1", "LT2"])
        pruefe("Testblatt hat Stufen", s.locator("#v59-ov [data-la-k]").count() >= 3, str(s.locator("#v59-ov [data-la-k]").count()))
        s.screenshot(path=str(BILDER / "test.png"))
        s.locator("#v59-ov [data-la-k]").first.click()
        s.wait_for_selector(".la-gross", timeout=6000)
        s.locator("#v59-ov .btn-zurueck").click()
        s.wait_for_selector("#v59-ov .la-zk", timeout=6000)
        pruefe("Zurück aus der Stufe führt in den Test", s.locator("#v59-ov h2").first.inner_text().strip().startswith("Test vom"))
        s.locator("#v59-ov .btn-zurueck").click()
        s.wait_for_selector("[data-la-test]", timeout=6000)
        s.locator("#v59-ov .btn-zurueck").click()
        s.wait_for_selector("#la-wrap .la-svg", timeout=6000)

        # Einzelmessungen
        ne = int(re.sub(r"\D", "", s.locator('[data-la="einzel"] .ab-z-r b').inner_text()) or 0)
        s.locator('[data-la="einzel"]').click()
        s.wait_for_timeout(400)
        n_zeilen = s.locator("#v59-ov [data-la-k]").count()
        pruefe("Einzelliste hat so viele Zeilen wie genannt", n_zeilen == ne, f"{n_zeilen} gegen {ne}")
        s.screenshot(path=str(BILDER / "einzel.png"))
        if n_zeilen:
            s.locator("#v59-ov [data-la-k]").first.click()
            s.wait_for_selector(".la-gross", timeout=6000)
            s.screenshot(path=str(BILDER / "einzel-messung.png"))
            s.locator("#v59-ov .btn-zurueck").click()
            s.wait_for_timeout(300)
        s.locator("#v59-ov .btn-zurueck").click()
        s.wait_for_selector("#la-wrap .la-svg", timeout=6000)

        # Einordnung
        s.locator('[data-la="info"]').click()
        s.wait_for_timeout(300)
        pruefe("Einordnung heisst «Einordnung»", s.locator("#v59-ov h2").first.inner_text().strip() == "Einordnung")
        pruefe("Einordnung hat Abschnitte und nennt die Version", s.locator("#v59-ov h3.abschnitt").count() == 2 and "laktat-blatt-1.0" in s.locator("#v59-ov").inner_text())
        s.screenshot(path=str(BILDER / "einordnung.png"))
        s.locator("#v59-ov .btn-zurueck").click()
        s.wait_for_selector("#la-wrap .la-svg", timeout=6000)

        # Laufen
        s.locator('[data-la-sp="lauf"]').click()
        s.wait_for_selector('#la-wrap [data-la-sp="lauf"][aria-pressed="true"]', timeout=6000)
        s.wait_for_timeout(300)
        einh = [x.strip() for x in s.locator("#la-wrap .ab-kz .td-kw i").all_inner_texts()]
        pruefe("Laufen: LT1 und LT2 in /km", einh == ["/km", "/km"], str(einh))
        gl = [x.strip() for x in s.locator("#la-wrap .ab-kz .td-kw b").all_inner_texts()]
        pruefe("Laufen: Pace als m:ss", all(re.match(r"^\d:\d\d$", g) for g in gl), str(gl))
        s.screenshot(path=str(BILDER / "blatt-lauf.png"))
        s.locator('[data-la="zonen"]').click()
        s.wait_for_selector("#v59-ov .la-zk", timeout=6000)
        pruefe("Zonenblatt Laufen: Puls und Pace", s.locator("[data-la-zm]").all_inner_texts() == ["Puls", "Pace"], str(s.locator("[data-la-zm]").all_inner_texts()))
        s.locator('[data-la-zm="pace"]').click()
        s.wait_for_timeout(250)
        pruefe("Pace: fünf Zonen in /km", s.locator("#v59-ov .la-zk").count() == 5 and "/km" in s.locator("#v59-ov .la-zk .td-kw").nth(1).inner_text(), s.locator("#v59-ov .la-zk .td-kw").nth(1).inner_text())
        s.screenshot(path=str(BILDER / "zonen-pace.png"))
        s.locator("#v59-ov .btn-zurueck").click()
        s.wait_for_selector("#la-wrap .la-svg", timeout=6000)

        # Alle Details: alte Seite mit gleicher Sportart
        s.locator('[data-la="detail"]').click()
        s.wait_for_selector("#view-laktat:not([hidden])", timeout=8000)
        s.wait_for_timeout(500)
        try:
            s.wait_for_selector('#lz-head [data-sp="lauf"][aria-pressed="true"]', timeout=5000)
            lauf_offen = True
        except Exception:
            lauf_offen = False
        pruefe("alte Seite ist offen mit Sportart Lauf", lauf_offen)
        pruefe("Blatt ist geschlossen", s.locator("#la-wrap").count() == 0)

        # helle Ansicht
        hell = ctx.new_page()
        hell.emulate_media(color_scheme="light")
        hell.on("pageerror", lambda e: konsole.append(f"Seitenfehler: {e}"))
        hell.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
        hell.goto(f"http://127.0.0.1:{port}/demo.html#analyse")
        hell.wait_for_selector("[data-an-sport]", timeout=15000)
        hell.wait_for_timeout(500)
        hell.locator('[data-ziel="laktat"]').click()
        hell.wait_for_selector("#la-wrap .la-svg", timeout=8000)
        hell.wait_for_timeout(300)
        hell.screenshot(path=str(BILDER / "blatt-hell.png"))
        pruefe("helle Ansicht: Blatt sichtbar, Kurve vorhanden", hell.locator("#la-wrap .la-hit").count() >= 3)
        pruefe("helle Ansicht: kein NaN oder undefined", not re.search(r"NaN|undefined", hell.locator("#la-wrap").inner_text()))
        ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK LAKTAT-BLATT: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
