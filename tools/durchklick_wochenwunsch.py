"""Durchklick «Wochenwünsche» (V9.99.131, wochenwunsch-1.0): Chrome gegen demo.html, iPhone-Format, dunkel und hell, erfundene Daten

Aufruf im Repository: python3 -I tools/durchklick_wochenwunsch.py [Ordner für Bilder]
 1. Kalender → Woche bearbeiten → «Wünsche für diese Woche» öffnet «Woche einstellen» mit der Ansicht «Nach Sportart»; nichts läuft über, Tippflächen mindestens 44 px hoch.
 2. Schwimmen → Do antippen: «nur Do»; Ansicht «Nach Tag» zeigt dasselbe; speichern → Ergebnisliste; jede Schwimmeinheit der Woche steht am Donnerstag; «Verwerfen» stellt alles her.
 3. «Diese Woche nicht», Tag ohne Sportart: Hinweis; Woche wechseln erst nach Speichern; Standardwoche hat dieselbe Ansicht («nie» statt «diese Woche nicht»).
Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_wochenwunsch")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)

WOCHE = """(mo) => { const K = window.V64UI.kontextFuer(mo); return (K.wPlan || K.w).tage.map((t) => ({ date: t.date, e: t.einheiten.map((e) => ({ id: e.id, sport: e.sport, dauer: e.dauer, test: e.art === 'test', titel: e.titel })) })); }"""
KURZ = "(W) => W.map((t) => t.date + ':' + t.e.map((e) => e.id + '/' + e.dauer).sort().join('+')).join(' ')"
LAYOUT = """() => { const o = document.querySelector('#v59-ov'), W = innerWidth; return { quer: document.documentElement.scrollWidth <= W + 1,
  k: [...o.querySelectorAll('[data-wew], [data-wewnie], [data-weans]')].map((b) => { const r = b.getBoundingClientRect(); return { h: Math.round(r.height), w: Math.round(r.width), rechts: r.right <= W + 0.5, ab: b.scrollWidth > b.clientWidth + 1, art: b.dataset.weans ? 'chip' : 'pille' }; }) }; }"""


def main():
    fehler, schritte, konsole = [], [], []

    def pruefe(name, ok, info=""):
        schritte.append(name)
        if not ok:
            fehler.append(f"{name} {info}".strip())

    srv = socketserver.TCPServer(("127.0.0.1", 0), _dk.Still)
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"], headless=True)
        for breite, thema in ((393, "dark"), (360, "light")):
            ctx = br.new_context(viewport={"width": breite, "height": 852}, device_scale_factor=2, color_scheme=thema, service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", has_touch=True)
            s = ctx.new_page()
            s.on("pageerror", lambda e: konsole.append(str(e)))

            def fremd(route):
                u = route.request.url
                if u.endswith("maplibre-gl.js"):
                    route.fulfill(status=200, content_type="application/javascript", body=_dk.ATTRAPPE)
                elif u.endswith("maplibre-gl.css"):
                    route.fulfill(status=200, content_type="text/css", body="")
                else:
                    route.abort()

            s.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
            s.goto(f"http://127.0.0.1:{port}/demo.html")
            s.wait_for_selector("#map canvas", state="attached", timeout=15000)
            s.wait_for_timeout(600)
            if thema == "light":
                s.evaluate("() => document.documentElement.setAttribute('data-theme','light')")
            wo = f"{breite} {thema}"
            bild = lambda n: s.screenshot(path=str(BILDER / f"{breite}-{thema}-{n}.png"))
            mo = s.evaluate("() => window.V64.addDays(window.V64.montag(window.V5UI.C.iso(window.V5UI.C.today)), 7)")
            tag = lambda i: s.evaluate("([m, i]) => window.V64.addDays(m, i)", [mo, i])
            do = tag(3)
            vor = s.evaluate(KURZ, s.evaluate(WOCHE, mo))
            s.evaluate("(m) => window.V66UI.wocheAktionen(m)", mo)
            s.wait_for_selector("#v59-ov [data-mpwunsch]", timeout=8000)
            bild("0-woche-bearbeiten")
            s.locator("#v59-ov [data-mpwunsch]").click()
            s.wait_for_selector("#v59-ov [data-wew]", timeout=8000)
            pruefe(f"{wo}: Ansicht «Nach Sportart», Liste der Tage verborgen", s.locator("[data-weans='sport'][aria-pressed='true']").count() == 1 and s.locator(".we-liste").is_hidden())
            pruefe(f"{wo}: 3 × 7 Tage, nichts gewählt", s.locator("[data-wew]").count() == 21 and s.locator("[data-wew][aria-pressed='true']").count() == 0, str(s.locator("[data-wew][aria-pressed='true']").count()))
            L = s.evaluate(LAYOUT)
            pruefe(f"{wo}: nichts läuft über, Tippflächen", L["quer"] and all(k["rechts"] and not k["ab"] and (k["art"] == "chip" or k["h"] >= 44) for k in L["k"]), str(L)[:400])
            bild("1-leer")
            s.locator(f"[data-wew='schwimm'][data-wewd='{do}']").click()
            t = s.locator(".we-w").first.inner_text()
            pruefe(f"{wo}: «nur Do»", "nur Do" in t and s.locator("[data-wew='schwimm'][aria-pressed='true']").count() == 1, t)
            pruefe(f"{wo}: Fokus bleibt auf dem Tag", s.evaluate("(d) => document.activeElement && document.activeElement.dataset.wewd === d", do))
            bild("2-nur-do")
            s.locator("[data-weans='tag']").click()
            an = s.evaluate("() => [...document.querySelectorAll('.we-liste [data-wesp=\"schwimm\"]')].map((b) => b.getAttribute('aria-pressed'))")
            pruefe(f"{wo}: «Nach Tag» zeigt dasselbe", an == ["true" if i == 3 else "false" for i in range(7)], str(an))
            s.locator("[data-weans='sport']").click()
            s.locator("[data-wenav='1']").click()
            pruefe(f"{wo}: Wochenwechsel mit offener Änderung fragt nach dem Speichern", s.locator("[data-wefehler]").is_visible())
            s.locator("[data-weok]").click()
            s.wait_for_selector("#v59-ov [data-k4ev]", timeout=10000)
            s.wait_for_timeout(300)
            bild("3-ergebnis")
            W1 = s.evaluate(WOCHE, mo)
            falsch = [f"{x['date']} {e['titel']}" for x in W1 for e in x["e"] if e["sport"] == "schwimm" and not e["test"] and x["date"] != do]
            pruefe(f"{wo}: geschwommen wird nur am Donnerstag", not falsch, str(falsch))
            pruefe(f"{wo}: am Donnerstag steht Schwimmen", any(e["sport"] == "schwimm" for x in W1 for e in x["e"] if x["date"] == do), str(W1[3]))
            s.locator("#v59-ov [data-k4ev]").click()
            s.wait_for_timeout(700)
            nach = s.evaluate(KURZ, s.evaluate(WOCHE, mo))
            pruefe(f"{wo}: Verwerfen stellt die Woche wieder her", nach == vor, f"{vor} / {nach}")
            s.evaluate("(m) => window.V92UI.wocheEinstellen(m, { ansicht: 'sport' })", mo)
            s.wait_for_selector("#v59-ov [data-wew]", timeout=8000)
            pruefe(f"{wo}: nach dem Verwerfen kein Wunsch mehr", s.locator("[data-wew][aria-pressed='true']").count() == 0)
            for sp in ("schwimm", "rad", "lauf"):
                s.locator(f"[data-wewnie='{sp}']").click()
            t = s.locator("[data-wewunsch]").inner_text()
            pruefe(f"{wo}: «diese Woche nicht» und Hinweis auf Tage ohne Sportart", t.count("diese Woche nicht") == 3 and "keine Sportart mehr übrig" in t, t[-300:])
            bild("4-gar-nicht")
            for sp in ("schwimm", "rad", "lauf"):
                s.locator(f"[data-wewnie='{sp}']").click()
            pruefe(f"{wo}: nochmals tippen hebt es auf", "jeden Tag möglich" in s.locator("[data-wewunsch]").inner_text() and "übrig" not in s.locator("[data-wewunsch]").inner_text())
            s.keyboard.press("Escape")
            s.wait_for_timeout(300)
            s.evaluate("() => window.V92UI.wocheEinstellen(null, { standard: true, ansicht: 'sport' })")
            s.wait_for_selector("#v59-ov [data-wew]", timeout=8000)
            s.locator("[data-wewnie='schwimm']").click()
            t = s.locator(".we-w").first.inner_text()
            pruefe(f"{wo}: Standardwoche sagt «nie» und «Gar nicht»", "nie" in t and "Gar nicht" in t, t)
            bild("5-standard")
            ctx.close()
        br.close()
    srv.shutdown()
    pruefe("keine Fehler auf der Konsole", not konsole, "; ".join(konsole[:3]))
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    print("DURCHKLICK WOCHENWUNSCH:", "bestanden" if not fehler else "NICHT BESTANDEN")
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
