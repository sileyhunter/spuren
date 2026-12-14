"""Durchklick-Test «Trainingslager als Zeilen» (V9.99.63, lager-zeilen-1.0): Chrome headless gegen demo.html (iPhone-Format, erfundene Daten).

Aufruf im Repository: python3 -I tools/durchklick_lager.py [Ordner für Bilder]
Geprüft wird: Plan → Plan verwalten → Trainingslager: drei Zeilen Start, Ende, Umfang mit Wert rechts und ›; das Feld liegt unsichtbar über der Zeile (Antippen öffnet die Auswahl);
Ende zeigt «wählen», solange kein Datum gesetzt ist; ohne Ende bleibt «Übernehmen» mit Hinweis stehen; ein gültiges Lager wird gespeichert, die Liste nennt es, Ändern zeigt das Datum in der
Zeile, der rote Löschknopf entfernt es; hell. Fehler: Exit-Code 1."""
import datetime
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_lager")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG
CHART = eval(re.search(r"^CHART = (.*)$", (ROOT / "tools" / "durchklick_erholung.py").read_text(), re.M).group(1))
KEIN_MUELL = re.compile(r"NaN|undefined|Infinity|\[object")
MON = ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sept.", "Okt.", "Nov.", "Dez."]


def tag(offset):
    return (datetime.date.today() + datetime.timedelta(days=offset)).isoformat()


def kurz(iso):
    y, m, d = iso.split("-")
    return f"{int(d)}. {MON[int(m) - 1]} {y}"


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
            s.goto(f"http://127.0.0.1:{port}/demo.html#plan")
            s.wait_for_selector("[data-planv]", timeout=15000)
            s.wait_for_timeout(600)
            return s

        def text(s):
            return re.sub(r"\s+", " ", s.locator("#v59-ov").inner_text())

        def verwalten_offen(s):
            """Nach Übernehmen/Löschen kehrt die Seite selbst nach «Plan verwalten» zurück; sonst von Hand öffnen."""
            try:
                s.wait_for_selector('#v59-ov[data-art="planv"]', timeout=3000)
            except Exception:
                s.locator("[data-planv]").click()
                s.wait_for_selector('#v59-ov[data-art="planv"]', timeout=6000)

        def lager_oeffnen(s):
            verwalten_offen(s)
            s.locator('[data-ziel="plan-lager"]').click()
            s.wait_for_selector('#v59-ov[data-art="pe"]', timeout=6000)
            s.wait_for_timeout(300)

        def zeilen(s):
            return [(z.locator(".pe-zl-n").inner_text().strip(), z.locator("[data-zl-w]").inner_text().strip()) for z in s.locator("#v59-ov .pe-zl").all()]

        ctx = br.new_context(viewport={"width": 393, "height": 852}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2)
        s = seite_oeffnen(ctx)
        s.locator("[data-planv]").click()
        lager_oeffnen(s)
        z = zeilen(s)
        pruefe("Drei Zeilen: Start, Ende, Umfang", [a for a, _ in z] == ["Start", "Ende", "Umfang"], str(z))
        pruefe("Start zeigt das heutige Datum ausgeschrieben", z[0][1] == kurz(tag(0)), str(z))
        pruefe("Ende zeigt «wählen»", z[1][1] == "wählen", str(z))
        pruefe("Umfang zeigt Prozent", re.fullmatch(r"\d+ %", z[2][1]) is not None, str(z))
        pruefe("Kein Löschknopf bei einem neuen Lager", s.locator("[data-pe-weg]").count() == 0)
        t = text(s)
        pruefe("Kein NaN oder undefined", not KEIN_MUELL.search(t), t[:160])
        w = s.evaluate("() => { const e = document.querySelector('#v59-ov'); return [e.scrollWidth, e.clientWidth]; }")
        pruefe("Nichts läuft über den Rand", w[0] <= w[1] + 1, str(w))
        # Feld liegt über der ganzen Zeile
        r = s.evaluate("() => { const z = document.querySelector('.pe-zl'), f = z.querySelector('input'), a = z.getBoundingClientRect(), b = f.getBoundingClientRect(); return [Math.round(a.width - b.width), Math.round(a.height - b.height), getComputedStyle(f).opacity]; }")
        pruefe("Datumfeld deckt die Zeile ab und ist unsichtbar", r[0] == 0 and r[1] == 0 and r[2] == "0", str(r))
        hoehe = s.evaluate("() => document.querySelector('.pe-zl').getBoundingClientRect().height")
        pruefe("Zeile mindestens 48 pt hoch (Fingerziel)", hoehe >= 48, str(hoehe))
        s.screenshot(path=str(BILDER / "lager-neu.png"))

        # ohne Ende: nichts speichern
        s.click("[data-peok]")
        s.wait_for_timeout(200)
        pruefe("Ohne Ende: Hinweis sichtbar", s.locator("[data-pef]").is_visible() and "bis" in s.locator("[data-pef]").inner_text())

        # gültiges Lager (Start morgen, Ende in 6 Tagen): Zeile zeigt das Datum, Vorschau nennt Wochen
        s.fill("[data-pev]", tag(1))
        s.fill("[data-peb]", tag(6))
        s.dispatch_event("[data-peb]", "change")
        s.wait_for_timeout(200)
        z = zeilen(s)
        pruefe("Start und Ende zeigen die gewählten Tage", z[0][1] == kurz(tag(1)) and z[1][1] == kurz(tag(6)), str(z))
        pruefe("Vorschau nennt Wochen statt Platzhalter", "Wähle von und bis" not in s.locator("[data-pe-wirkung]").inner_text(), s.locator("[data-pe-wirkung]").inner_text())
        s.select_option("[data-peu]", "120")
        s.dispatch_event("[data-peu]", "change")
        pruefe("Umfang zeigt 120 %", zeilen(s)[2][1] == "120 %", str(zeilen(s)))
        s.click("[data-peok]")
        verwalten_offen(s)

        # Liste: das Lager ist da
        pruefe("Plan verwalten nennt das Lager in der Zeile", "Trainingslager" in text(s))
        s.locator('[data-ziel="plan-lager"]').click()
        s.wait_for_selector("[data-lg]", timeout=6000)
        pruefe("Liste nennt das Lager", s.locator("[data-lg]").count() == 1, text(s)[:160])
        s.screenshot(path=str(BILDER / "lager-liste.png"))
        s.locator('[data-lg="0"]').click()
        s.wait_for_selector("[data-lg-kal]", timeout=6000)
        t = text(s)
        pruefe("Detail: Start, Ende und Umfang stehen als feste Zeilen", s.locator("#v59-ov .pe-zl.st").count() == 3 and kurz(tag(1)) in t and kurz(tag(6)) in t and "120 %" in t, t[:200])
        pruefe("Detail: Mini-Kalender mit mindestens zwei Wochen", s.locator(".lg-w").count() >= 2, str(s.locator(".lg-w").count()))
        pruefe("Detail: Lagerbalken nennt «Lagerwoche 1»", "Lagerwoche 1" in t, t[:300])
        pruefe("Detail: Erholungswoche nach dem Lager steht im Kalender", "Erholungswoche" in t or s.locator(".lg-bar.nach").count() == 0)
        pruefe("Detail: kein NaN oder undefined", not KEIN_MUELL.search(t), t[:200])
        w = s.evaluate("() => { const e = document.querySelector('#v59-ov'); return [e.scrollWidth, e.clientWidth]; }")
        pruefe("Detail: nichts läuft über den Rand", w[0] <= w[1] + 1, str(w))
        s.screenshot(path=str(BILDER / "lager-detail.png"))
        s.click("[data-lg-bearb]")
        s.wait_for_selector("[data-pe-weg]", timeout=6000)
        z = zeilen(s)
        pruefe("Ändern: Zeilen zeigen die gespeicherten Werte", z[0][1] == kurz(tag(1)) and z[1][1] == kurz(tag(6)) and z[2][1] == "120 %", str(z))
        farbe = s.evaluate("() => getComputedStyle(document.querySelector('[data-pe-weg]')).backgroundColor")
        pruefe("Löschknopf ist rot (nicht transparent)", farbe not in ("rgba(0, 0, 0, 0)", "transparent"), farbe)
        pruefe("Löschknopf hat eine Beschriftung für Sprachausgabe", "löschen" in (s.locator("[data-pe-weg]").get_attribute("aria-label") or "").lower())
        s.screenshot(path=str(BILDER / "lager-aendern.png"))
        s.click("[data-pe-weg]")
        verwalten_offen(s)
        s.locator('[data-ziel="plan-lager"]').click()
        s.wait_for_selector('#v59-ov[data-art="pe"]', timeout=6000)
        s.wait_for_timeout(300)
        pruefe("Nach dem Löschen: wieder das leere Eingabeblatt", s.locator("[data-lg]").count() == 0 and s.locator(".pe-zl").count() == 3)

        # hell
        ctx2 = br.new_context(viewport={"width": 393, "height": 852}, color_scheme="light", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2)
        h = seite_oeffnen(ctx2)
        h.locator("[data-planv]").click()
        lager_oeffnen(h)
        pruefe("Hell: drei Zeilen", h.locator("#v59-ov .pe-zl").count() == 3)
        tc = h.evaluate("() => getComputedStyle(document.querySelector('.pe-zl-n')).color")
        pruefe("Hell: Zeilenschrift dunkel", tc.startswith("rgb(") and int(re.findall(r"\d+", tc)[0]) < 80, tc)
        h.screenshot(path=str(BILDER / "lager-hell.png"))
        br.close()

    pruefe("Konsole: keine Fehler", not konsole, "; ".join(konsole[:3]))
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
