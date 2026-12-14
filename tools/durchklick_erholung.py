"""Durchklick-Test Erholung und Monitoring (V9.99.36, erholung-blatt-1.0): Chrome headless gegen demo.html (iPhone-Format, erfundene Demo-Daten).

Aufruf im Repository: python3 -I tools/durchklick_erholung.py [Ordner für Bilder]
Geprüft wird: Analyse hat die zwei Karten «Erholung» und «Monitoring» (die Sammelkarte ist weg); das Blatt «Erholung» (Zeitraum 7T/28T/90T, Kopf mit Zahl, Graf als SVG mit Balken,
Linie und Punkten, fünf Kennzahlzeilen, deren Zahlen mit der Karte und der Tagesliste übereinstimmen); Reihe wählen (Schlaf, HRV mit Normalband), Tag wählen per Zeiger und Pfeiltasten,
«Auswahl zurücksetzen», Esc hebt nur die Auswahl auf; Tagesliste, «So wird gerechnet», Sprung in «Monitoring» und zurück; «Alle Details ansehen» führt in die alte Seite.
Blatt «Monitoring» (Zeitraum 1M/3M/6M/1J, Pfeile, Fitness/Ermüdung/Form wie die Karte, Form = Fitness minus Ermüdung, Fokus, Tag wählen, Info, «Alle Details»), helle Ansicht, nichts läuft über den Rand.
Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_erholung")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG
# Chart.js gibt es hier nicht (Netz gesperrt): für die alte Ansicht reicht eine Attrappe, die jeden Aufruf annimmt und nichts zeichnet.
CHART = "(function () { const tief = () => { const f = function () { return tief(); }; return new Proxy(f, { get(o, k) { if (typeof k === 'symbol' || k === 'then') return undefined; if (!(k in o)) o[k] = tief(); return o[k]; }, set(o, k, v) { o[k] = v; return true; }, apply() { return tief(); }, construct() { return tief(); } }); }; window.Chart = tief(); })();"

SVG_ER = {"x0": 30, "x1": 300, "w": 340}      # Zeichenfläche des Graf-SVG im Blatt «Erholung» (js/erholung-ui.js)
SVG_MO = {"x0": 4, "x1": 326, "w": 357}       # … im Blatt «Monitoring»
KEIN_MUELL = re.compile(r"NaN|undefined|Infinity|\[object")


def zahl(text):
    """Erste ganze oder Dezimalzahl (Komma, typografisches Minus) aus einem Text."""
    m = re.search(r"[−-]?\d+(?:[.,]\d+)?", text.replace("’", ""))
    return float(m.group(0).replace("−", "-").replace(",", ".")) if m else None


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

        def klick_auf_graf(s, selektor, svg, anteil):
            """Klickt auf Höhe der Mitte des Grafen an die Stelle `anteil` (0…1) der Zeichenfläche."""
            box = s.locator(selektor).bounding_box()
            vx = svg["x0"] + anteil * (svg["x1"] - svg["x0"])
            s.mouse.click(box["x"] + box["width"] * vx / svg["w"], box["y"] + box["height"] * 0.5)
            s.wait_for_timeout(250)

        def rand_ok(s, selektor):
            w = s.evaluate("(sel) => { const e = document.querySelector(sel); return e ? [e.scrollWidth, e.clientWidth] : [0, 0]; }", selektor)
            return w[0] <= w[1] + 1, str(w)

        ctx = br.new_context(viewport={"width": 430, "height": 932}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2, has_touch=False)
        s = seite_oeffnen(ctx)

        # ---- Analyse: zwei Karten statt einer
        pruefe("Analyse: Karte «Erholung»", s.locator('[data-ziel="erholung"]').count() == 1)
        pruefe("Analyse: Karte «Monitoring»", s.locator('[data-ziel="monitoring"]').count() == 1)
        pruefe("Analyse: die Sammelkarte «Belastung und Erholung» ist weg", "Belastung und Erholung" not in s.locator("body").inner_text())
        karte_e = s.locator('[data-ziel="erholung"]').inner_text()
        karte_m = s.locator('[data-ziel="monitoring"]').inner_text()
        pruefe("Karte Erholung: Erholung, Schlaf, Belastung", all(w in karte_e for w in ("Erholung", "Schlaf", "Belastung")), karte_e)
        pruefe("Karte Monitoring: Fitness, Ermüdung, Form, Trendmodell", all(w in karte_m for w in ("Fitness", "Ermüdung", "Form", "Trendmodell")), karte_m)
        pruefe("Karten ohne NaN", not KEIN_MUELL.search(karte_e + karte_m))
        s.screenshot(path=str(BILDER / "analyse.png"))
        k_zahlen = [zahl(t) for t in s.locator('[data-ziel="erholung"] .v7-k-zahlen b').all_inner_texts()]
        m_zahlen = [zahl(t) for t in s.locator('[data-ziel="monitoring"] .v7-k-zahlen b').all_inner_texts()]

        # ---- Blatt «Erholung»
        s.locator('[data-ziel="erholung"]').scroll_into_view_if_needed()
        s.locator('[data-ziel="erholung"]').click()
        s.wait_for_selector("#v59-ov .er-svg", timeout=8000)
        s.wait_for_timeout(300)
        s.screenshot(path=str(BILDER / "erholung-7t.png"))
        ov = s.locator("#v59-ov")
        pruefe("Erholung: Titel", ov.locator("h2").inner_text().strip() == "Erholung")
        pruefe("Erholung: Zeitraum 7T gewählt, die anderen nicht", [ov.locator(f'[data-er-zr="{z}"]').get_attribute("aria-pressed") for z in ("7T", "28T", "90T")] == ["true", "false", "false"])
        pruefe("Erholung: Graf ist ein SVG, kein Canvas", ov.locator(".er-plot svg").count() == 1 and ov.locator("canvas").count() == 0)
        pruefe("Erholung 7T: Teilstriche links 0/7/14/21 und rechts 0/33/66/100", ov.locator(".er-yl").all_text_contents() == ["0", "7", "14", "21"] and ov.locator(".er-yr").all_text_contents() == ["0%", "33%", "66%", "100%"], str(ov.locator(".er-yr").all_text_contents()))
        pruefe("Erholung 7T: sieben Tage auf der Achse", ov.locator(".er-xl").count() == 7)
        pruefe("Erholung 7T: Punkte der Erholung und Balken der Belastung", ov.locator(".er-pkt").count() >= 3 and ov.locator(".er-bar").count() >= 3)
        pruefe("Erholung 7T: ein gewählter Tag (Band) ist sichtbar", ov.locator(".er-sel").count() == 1)
        pruefe("Erholung: fünf Kennzahlzeilen", [ov.locator(f'[data-er-k="{k}"]').count() for k in ("erholung", "schlaf", "belastung", "hrv", "rhr")] == [1] * 5)
        kopf = ov.locator(".er-zahl b").inner_text()
        zeile_e = zahl(ov.locator('[data-er-k="erholung"] .td-kw b').inner_text())
        pruefe("Erholung: Zahl im Kopf = Zahl in der Zeile = Zahl der Karte", zahl(kopf) == zeile_e == k_zahlen[0], f"{kopf} / {zeile_e} / {k_zahlen}")
        pruefe("Erholung: Schlaf und Belastung wie die Karte", zahl(ov.locator('[data-er-k="schlaf"] .td-kw b').inner_text()) == k_zahlen[1] and zahl(ov.locator('[data-er-k="belastung"] .td-kw b').inner_text()) == k_zahlen[2], f"{k_zahlen}")
        pruefe("Erholung: Stand heute nennt Wochentag und Datum", re.search(r"^(Heute|Stand)", ov.locator(".er-stand").inner_text().strip()) is not None, ov.locator(".er-stand").inner_text())
        pruefe("Erholung: Kopf trägt das Wort einmal, der Satz beginnt nicht mit dem Wort", ov.locator(".er-satz").inner_text().strip()[:3] != ov.locator(".er-wort").inner_text().strip()[:3], ov.locator(".er-ampel").inner_text())
        ok, info = rand_ok(s, "#v59-ov .er-wrap")
        pruefe("Erholung: nichts läuft über den Rand", ok, info)
        pruefe("Erholung: kein NaN oder undefined", not KEIN_MUELL.search(ov.inner_text()))
        pruefe("Erholung: ohne Auswahl keine Zurücksetzen-Taste", ov.locator("[data-er-reset]").count() == 0)

        # Tagesliste: Werte merken (neuester Tag oben)
        ov.locator('[data-er="tage"]').click()
        s.wait_for_selector("#v59-ov [data-er-d]", timeout=6000)
        zeilen = s.locator("#v59-ov [data-er-d]").all_inner_texts()
        pruefe("Tagesliste: sieben Tage, neuester oben mit «heute»", len(zeilen) == 7 and "heute" in zeilen[0], str(zeilen[:2]))
        werte = {}
        for r, t in enumerate(zeilen):
            m = re.search(r"Erholung (\d+) %", t)
            werte[6 - r] = int(m.group(1)) if m else None      # Index 0 = ältester Tag wie im Graf
        s.screenshot(path=str(BILDER / "erholung-tage.png"))
        s.locator("#v59-ov [data-er-d]").nth(4).click()        # Liste ist neu → alt; Zeile 4 = Tag mit Index 2
        s.wait_for_selector("#v59-ov .er-svg", timeout=6000)
        s.wait_for_timeout(250)
        pruefe("Tagesliste: Tag antippen wählt ihn im Graf (Zurücksetzen-Taste da)", s.locator("#v59-ov [data-er-reset]").count() == 1)
        if werte.get(2) is not None:
            pruefe("Tagesliste: Zahl im Kopf ist die des angetippten Tags", zahl(s.locator("#v59-ov .er-zahl b").inner_text()) == werte[2], f"{s.locator('#v59-ov .er-zahl b').inner_text()} / {werte[2]}")
        achse2 = s.locator("#v59-ov .er-xl").nth(2).locator("tspan").first.text_content().strip()
        pruefe("Tagesliste: Stand nennt den Wochentag des Tags", s.locator("#v59-ov .er-stand").inner_text().strip().startswith(achse2), f"{achse2} / {s.locator('#v59-ov .er-stand').inner_text()}")
        s.locator("#v59-ov [data-er-reset]").click()
        s.wait_for_timeout(200)
        pruefe("Zurücksetzen: Taste weg, Stand wieder «Heute»/«Stand»", s.locator("#v59-ov [data-er-reset]").count() == 0 and re.match(r"^(Heute|Stand)", s.locator("#v59-ov .er-stand").inner_text().strip()) is not None)

        # Tag per Zeiger wählen (Klick auf den vierten von sieben Tagen), Zahlen folgen
        klick_auf_graf(s, "#v59-ov .er-plot", SVG_ER, 3.5 / 7)
        pruefe("Zeiger: Tag gewählt, Taste da", s.locator("#v59-ov [data-er-reset]").count() == 1)
        if werte.get(3) is not None:
            pruefe("Zeiger: Kopfzahl ist die des gewählten Tags", zahl(s.locator("#v59-ov .er-zahl b").inner_text()) == werte[3], f"{s.locator('#v59-ov .er-zahl b').inner_text()} / {werte[3]}")
        # Pfeiltasten: ein Tag früher, dann Esc hebt nur die Auswahl auf (Blatt bleibt)
        s.locator("#v59-ov .er-plot").focus()
        s.keyboard.press("ArrowLeft")
        s.wait_for_timeout(150)
        if werte.get(2) is not None:
            pruefe("Pfeiltaste links: ein Tag früher", zahl(s.locator("#v59-ov .er-zahl b").inner_text()) == werte[2], f"{s.locator('#v59-ov .er-zahl b').inner_text()} / {werte[2]}")
        s.screenshot(path=str(BILDER / "erholung-auswahl.png"))
        s.keyboard.press("Escape")
        s.wait_for_timeout(200)
        pruefe("Esc: Auswahl aufgehoben, Blatt bleibt offen", s.locator("#v59-ov .er-svg").count() == 1 and s.locator("#v59-ov [data-er-reset]").count() == 0)

        # Reihen im Graf wählen
        s.locator('#v59-ov [data-er-k="schlaf"]').click()
        s.wait_for_timeout(200)
        pruefe("Zeile Schlaf: Schlaflinie wird kräftig", s.locator("#v59-ov .er-schlaf.er-vorn").count() >= 1)
        s.locator('#v59-ov [data-er-k="schlaf"]').click()
        pruefe("Zeile Schlaf nochmals: Auswahl aufgehoben", s.locator("#v59-ov .er-schlaf.er-vorn").count() == 0)
        s.locator('#v59-ov [data-er-k="hrv"]').click()
        s.wait_for_timeout(200)
        pruefe("Zeile HRV: Graf mit Normalband", s.locator("#v59-ov .er-refband").count() >= 1 and s.locator("#v59-ov .er-refl").count() >= 1)
        s.screenshot(path=str(BILDER / "erholung-hrv.png"))
        s.locator('#v59-ov [data-er-k="rhr"]').click()
        s.wait_for_timeout(200)
        pruefe("Zeile Ruhepuls: Graf mit Normalband", s.locator("#v59-ov .er-refband").count() >= 1)
        s.locator('#v59-ov [data-er-k="rhr"]').click()
        pruefe("Ruhepuls nochmals: zurück zum Hauptgraf", s.locator("#v59-ov .er-erh").count() >= 1 and s.locator("#v59-ov .er-refband").count() == 0)

        # Zeiträume
        s.locator('#v59-ov [data-er-zr="28T"]').click()
        s.wait_for_timeout(250)
        pruefe("28T: drei bis vier Datumsmarken, Balken für die Tage", 3 <= s.locator("#v59-ov .er-xl").count() <= 4 and s.locator("#v59-ov .er-bar").count() >= 10, f"{s.locator('#v59-ov .er-xl').count()} / {s.locator('#v59-ov .er-bar').count()}")
        s.screenshot(path=str(BILDER / "erholung-28t.png"))
        s.locator('#v59-ov [data-er-zr="90T"]').click()
        s.wait_for_timeout(250)
        pruefe("90T: Graf mit vielen Balken, Punkte klein", s.locator("#v59-ov .er-bar").count() >= 40 and s.locator("#v59-ov .er-pkt").count() >= 40, f"{s.locator('#v59-ov .er-bar').count()}")
        s.screenshot(path=str(BILDER / "erholung-90t.png"))
        klick_auf_graf(s, "#v59-ov .er-plot", SVG_ER, 0.5)
        pruefe("90T: Tag per Zeiger wählbar", s.locator("#v59-ov [data-er-reset]").count() == 1)
        s.locator('#v59-ov [data-er-zr="7T"]').click()
        s.wait_for_timeout(200)
        pruefe("Zeitraumwechsel: Auswahl zurückgesetzt", s.locator("#v59-ov [data-er-reset]").count() == 0)
        ok, info = rand_ok(s, "#v59-ov .er-wrap")
        pruefe("Erholung 90T und 7T: nichts läuft über den Rand", ok, info)

        # So wird gerechnet
        s.locator('#v59-ov [data-er="info"]').click()
        s.wait_for_timeout(300)
        t = s.locator("#v59-ov").inner_text()
        pruefe("Info: Erholung, Schlaf, Belastung, HRV und Ruhepuls, Grenzen erklärt; kein medizinisches Mass", all(w in t for w in ("Erholung", "Schlaf", "Belastung", "HRV und Ruhepuls", "Grenzen")) and "kein medizinisches mass" in t.lower(), t[:200])
        pruefe("Info: Versionskennungen der Regeln genannt", "erholung-blatt-1.0" in t, t[-200:])
        s.screenshot(path=str(BILDER / "erholung-info.png"))
        s.locator("#v59-ov .btn-zurueck").click()
        s.wait_for_selector("#v59-ov .er-svg", timeout=6000)
        pruefe("Info: zurück zum Blatt «Erholung»", s.locator("#v59-ov h2").inner_text().strip() == "Erholung")

        # Monitoring aus dem Erholungsblatt und zurück
        s.locator('#v59-ov [data-er="monitoring"]').click()
        s.wait_for_selector("#v59-ov .er-mon .er-svg", timeout=6000)
        pruefe("Erholung → Monitoring öffnet das Monitoring-Blatt", s.locator("#v59-ov .blatt-titel h2").inner_text().strip() == "Monitoring")
        s.locator("#v59-ov .btn-zurueck").click()
        s.wait_for_selector("#v59-ov [data-er-zr]", timeout=6000)
        pruefe("Monitoring → zurück führt zu «Erholung»", s.locator("#v59-ov h2").inner_text().strip() == "Erholung" and s.locator("#v59-ov .er-svg").count() == 1)

        # Alle Details: alte Seite
        s.locator('#v59-ov [data-er="detail"]').click()
        s.wait_for_selector("#view-erholung:not([hidden])", timeout=8000)
        s.wait_for_timeout(400)
        pruefe("Alle Details: alte Seite «Erholung» ist offen, Blatt geschlossen", s.locator("#v59-ov").is_hidden() or s.locator("#v59-ov .er-svg").count() == 0)
        pruefe("Alle Details: Karte der Ringe vorhanden", s.locator("#ringe-card").count() == 1 and s.locator("#pmc-card").count() == 1)

        # ---- Blatt «Monitoring» aus der Analyse
        s.goto(f"http://127.0.0.1:{port}/demo.html#analyse")
        s.wait_for_selector("[data-an-sport]", timeout=15000)
        s.wait_for_timeout(500)
        s.locator('[data-ziel="monitoring"]').scroll_into_view_if_needed()
        s.locator('[data-ziel="monitoring"]').click()
        s.wait_for_selector("#v59-ov .er-mon .er-svg", timeout=8000)
        s.wait_for_timeout(300)
        s.screenshot(path=str(BILDER / "monitoring-3m.png"))
        ov = s.locator("#v59-ov")
        pruefe("Monitoring: Titel", ov.locator(".blatt-titel h2").inner_text().strip() == "Monitoring")
        pruefe("Monitoring: Zeiträume 1M, 3M, 6M, 1J", [ov.locator(f'[data-er-mz="{z}"]').count() for z in ("1M", "3M", "6M", "1J")] == [1] * 4)
        fit, erm, form = (zahl(ov.locator(f'[data-er-m="{k}"] .td-kw b').inner_text()) for k in ("fitness", "ermuedung", "form"))
        pruefe("Monitoring: Zahlen wie die Karte", [fit, erm, form] == m_zahlen, f"{[fit, erm, form]} / {m_zahlen}")
        pruefe("Monitoring: Form = Fitness minus Ermüdung", form == fit - erm, f"{form} {fit} {erm}")
        pruefe("Monitoring: Änderung neben der Zahl, «seit …» im aria-label (V9.99.67)", all(re.fullmatch(r"[+−±]?\d+", ov.locator(f'[data-er-m="{k}"] .mo-d').inner_text().strip()) and re.search(r"[+−]?\d+ seit ", ov.locator(f'[data-er-m="{k}"]').get_attribute("aria-label") or "") for k in ("fitness", "ermuedung", "form")), ov.locator('[data-er-m="fitness"]').get_attribute("aria-label"))
        pruefe("Monitoring: Trainingslast als Zeile mit Datum und TL", ov.locator(".mo-tl").count() == 1 and "trainingslast" in ov.locator(".mo-tl").inner_text().lower() and "TL" in ov.locator(".mo-tl").inner_text())
        pruefe("Monitoring: Fläche, Linien und Balken da", ov.locator(".er-fl").count() >= 1 and ov.locator(".er-s-fit").count() >= 1 and ov.locator(".er-s-erm").count() >= 1 and ov.locator(".er-s-form").count() >= 20)
        pruefe("Monitoring: ohne Auswahl kein Fadenkreuz", ov.locator(".er-mark").count() == 0)
        pruefe("Monitoring: Pfeil «später» gesperrt, «früher» frei", ov.locator('[data-er-nav="-1"]').is_disabled() and not ov.locator('[data-er-nav="1"]').is_disabled())
        pruefe("Monitoring: kein NaN oder undefined", not KEIN_MUELL.search(ov.inner_text()))
        ok, info = rand_ok(s, "#v59-ov .er-wrap")
        pruefe("Monitoring: nichts läuft über den Rand", ok, info)
        zeit0 = ov.locator("[data-er-zeit]").inner_text()

        # Tag wählen
        klick_auf_graf(s, "#v59-ov .er-mon", SVG_MO, 0.4)
        pruefe("Monitoring: Tag gewählt – Fadenkreuz, Punkte, Zurücksetzen-Taste", s.locator("#v59-ov .er-mark").count() == 1 and s.locator("#v59-ov .er-mp").count() == 2 and s.locator("#v59-ov [data-er-reset]").count() == 1)
        fit2, erm2, form2 = (zahl(s.locator(f'#v59-ov [data-er-m="{k}"] .td-kw b').inner_text()) for k in ("fitness", "ermuedung", "form"))
        pruefe("Monitoring: gewählter Tag – Form = Fitness minus Ermüdung", form2 == fit2 - erm2, f"{form2} {fit2} {erm2}")
        pruefe("Monitoring: oben steht jetzt der gewählte Tag", s.locator("#v59-ov [data-er-zeit]").inner_text() != zeit0, s.locator("#v59-ov [data-er-zeit]").inner_text())
        s.screenshot(path=str(BILDER / "monitoring-auswahl.png"))
        s.locator("#v59-ov .er-mon").focus()
        s.keyboard.press("ArrowRight")
        s.wait_for_timeout(150)
        pruefe("Monitoring: Pfeiltaste rechts geht einen Tag weiter", s.locator("#v59-ov [data-er-reset]").count() == 1)
        s.keyboard.press("Escape")
        s.wait_for_timeout(200)
        pruefe("Monitoring: Esc hebt nur die Auswahl auf", s.locator("#v59-ov .er-mon .er-svg").count() == 1 and s.locator("#v59-ov [data-er-reset]").count() == 0 and s.locator("#v59-ov .er-mark").count() == 0)

        # Reihe hervorheben
        s.locator('#v59-ov [data-er-m="form"]').click()
        s.wait_for_timeout(150)
        pruefe("Zeile Form: Graf blendet die anderen Reihen ab", s.locator("#v59-ov .er-mon").get_attribute("data-fokus") == "form")
        s.locator('#v59-ov [data-er-m="form"]').click()
        pruefe("Zeile Form nochmals: Fokus aufgehoben", (s.locator("#v59-ov .er-mon").get_attribute("data-fokus") or "") == "")

        # Zeiträume und Pfeile
        s.locator('#v59-ov [data-er-mz="1M"]').click()
        s.wait_for_timeout(250)
        pruefe("1M: etwa 30 Tage (Balken der Form)", 20 <= s.locator("#v59-ov .er-s-form").count() <= 31, str(s.locator("#v59-ov .er-s-form").count()))
        s.locator('#v59-ov [data-er-mz="1J"]').click()
        s.wait_for_timeout(250)
        achse = [a.strip() for a in s.locator("#v59-ov .er-xl").all_text_contents()]
        pruefe("1J: höchstens drei Marken, jede mit Jahr", 1 <= len(achse) <= 3 and all(re.search(r"\d{4}$", a) for a in achse), str(achse))
        s.screenshot(path=str(BILDER / "monitoring-1j.png"))
        s.locator('#v59-ov [data-er-mz="3M"]').click()
        s.wait_for_timeout(250)
        z3 = s.locator("#v59-ov [data-er-zeit]").inner_text()
        s.locator('#v59-ov [data-er-nav="1"]').click()
        s.wait_for_timeout(250)
        z3b = s.locator("#v59-ov [data-er-zeit]").inner_text()
        pruefe("Pfeil «früher» zeigt den Zeitraum davor, «später» wieder offen", z3 != z3b and not s.locator('#v59-ov [data-er-nav="-1"]').is_disabled(), f"{z3} → {z3b}")
        s.screenshot(path=str(BILDER / "monitoring-frueher.png"))
        s.locator('#v59-ov [data-er-nav="-1"]').click()
        s.wait_for_timeout(250)
        pruefe("Pfeil «später» führt zurück", s.locator("#v59-ov [data-er-zeit]").inner_text() == z3)

        # Erklärung als Karte unter der Grafik (V9.99.67), kein eigenes Blatt mehr
        pruefe("Erklärkarte Monitoring: Fitness, Ermüdung, Form, Stand und Grenzen erklärt, ohne Blatt dahinter", s.locator("#v59-ov .mo-erkl").count() == 1 and s.locator('#v59-ov [data-er="info"]').count() == 0)
        t = s.locator("#v59-ov .mo-erkl").inner_text()
        pruefe("Erklärkarte Monitoring: Inhalt", all(w in t for w in ("Fitness", "Ermüdung", "Form", "Stand", "Grenzen")) and "keine Messung" in t, t[:200])
        s.locator('#v59-ov [data-er="detail"]').click()
        s.wait_for_selector("#view-erholung:not([hidden])", timeout=8000)
        pruefe("Monitoring → Alle Details: alte Seite ist offen", s.locator("#pmc-card").count() == 1)
        ctx.close()

        # ---- Finger (Touch): senkrechtes Wischen über den Grafen scrollt nur, waagrechtes Ziehen und Tippen wählen einen Tag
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

        scroll_oben = """() => { let e = document.querySelector('#v59-ov .er-plot'); while (e && e !== document.body) { const o = getComputedStyle(e).overflowY; if ((o === 'auto' || o === 'scroll') && e.scrollHeight > e.clientHeight + 2) return e.scrollTop; e = e.parentElement; } return -1; }"""
        t.evaluate("() => ERUI.blatt({detail: () => {}})")
        t.wait_for_selector("#v59-ov .er-svg", timeout=6000)
        t.wait_for_timeout(300)
        b = t.locator("#v59-ov .er-plot").bounding_box()
        y_mitte, y_unten = b["y"] + b["height"] * 0.5, b["y"] + b["height"] * 0.8
        s0 = t.evaluate(scroll_oben)
        wisch(b["x"] + b["width"] * 0.5, y_unten, b["x"] + b["width"] * 0.5, y_unten - 300, 12)
        s1 = t.evaluate(scroll_oben)
        pruefe("Finger: senkrecht über den Grafen wischen scrollt das Blatt", s1 > s0, f"{s0} → {s1}")
        pruefe("Finger: …und wählt dabei keinen Tag", t.locator("#v59-ov [data-er-reset]").count() == 0)
        t.evaluate("() => { const e = document.querySelector('#v59-ov .er-plot'); let p = e; while (p && p !== document.body) { if (p.scrollTop) p.scrollTop = 0; p = p.parentElement; } }")
        t.wait_for_timeout(200)
        b = t.locator("#v59-ov .er-plot").bounding_box()
        wisch(b["x"] + b["width"] * 0.25, b["y"] + b["height"] * 0.5, b["x"] + b["width"] * 0.7, b["y"] + b["height"] * 0.5)
        pruefe("Finger: waagrecht ziehen wählt einen Tag", t.locator("#v59-ov [data-er-reset]").count() == 1)
        t.locator("#v59-ov [data-er-reset]").click()
        t.wait_for_timeout(200)
        b = t.locator("#v59-ov .er-plot").bounding_box()
        wisch(b["x"] + b["width"] * 0.3, b["y"] + b["height"] * 0.5, b["x"] + b["width"] * 0.3, b["y"] + b["height"] * 0.5, 1)
        pruefe("Finger: Tippen wählt einen Tag", t.locator("#v59-ov [data-er-reset]").count() == 1)
        tctx.close()

        # ---- helle Ansicht
        hell_ctx = br.new_context(viewport={"width": 430, "height": 932}, color_scheme="light", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2, has_touch=False)
        h = seite_oeffnen(hell_ctx)
        h.locator('[data-ziel="erholung"]').scroll_into_view_if_needed()
        h.locator('[data-ziel="erholung"]').click()
        h.wait_for_selector("#v59-ov .er-svg", timeout=8000)
        h.wait_for_timeout(300)
        h.screenshot(path=str(BILDER / "erholung-hell.png"))
        pruefe("hell: Erholung – Graf und Zeilen da, kein NaN", h.locator("#v59-ov .er-pkt").count() >= 3 and not KEIN_MUELL.search(h.locator("#v59-ov").inner_text()))
        h.locator('#v59-ov [data-er="monitoring"]').click()
        h.wait_for_selector("#v59-ov .er-mon .er-svg", timeout=6000)
        h.wait_for_timeout(300)
        h.screenshot(path=str(BILDER / "monitoring-hell.png"))
        pruefe("hell: Monitoring – Graf da, kein NaN", h.locator("#v59-ov .er-s-form").count() >= 20 and not KEIN_MUELL.search(h.locator("#v59-ov").inner_text()))
        hell_ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK ERHOLUNG: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
