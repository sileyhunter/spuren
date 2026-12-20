"""Durchklick-Test Tagesregel (V9.99.117, tagesregel-2.0): Chrome headless gegen demo.html (iPhone-Format, dunkel und hell, erfundene Daten).

Aufruf im Repository: python3 -I tools/durchklick_tagesregel.py [Ordner für Bilder]
Geprüft wird im Browser (derselbe Code wie auf dem iPhone):
1. Die Wochen des Demo-Plans (vier Wochen ab heute): kein Tag mit mehr als 2 Einheiten (Koppellauf zählt zur Ausfahrt), auch Samstag und Sonntag nicht.
2. Ein Tag mit von Hand gesetzter Zeit (8 h): auch dort höchstens 2 Einheiten; der Rest der Woche bleibt bei höchstens 2.
3. Eine eigene Einheit von Hand an einem Tag mit 2 Einheiten: sie bleibt stehen, eine Einheit des Vorschlags weicht auf einen anderen Tag; die Seite legt nirgends eine dritte dazu.
4. Das Tagesblatt dieses Tages und der Kalender zeigen keine unlesbaren Werte (NaN, undefined).
Fehler: Exit-Code 1 und Liste der Schritte."""
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_sperre_hand")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG
KEIN_MUELL = re.compile(r"NaN|undefined|Infinity|\[object")


# Anzahl Einheiten je Tag einer Woche (ohne Koppellauf), so wie die Seite sie anzeigt
WOCHE = """([mo]) => { const K = window.V64UI.kontextFuer(mo); if (!K) return null;
  return K.w.tage.map((t) => ({ date: t.date, n: t.einheiten.filter((e) => e.art !== 'koppel').length, ids: t.einheiten.map((e) => e.id + '/' + e.dauer), gesperrt: !!t.gesperrt, rennen: !!t.rennen })); }"""
MONTAGE = """() => { const C = window.V5UI.C, V = window.V64, h = C.iso(C.today); return [0, 1, 2, 3].map((w) => V.addDays(V.montag(h), 7 * w)); }"""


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
        for thema, schema in (("dunkel", "dark"), ("hell", "light")):
            ctx = br.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, color_scheme=schema, service_workers="block", timezone_id="Europe/Zurich", locale="de-CH")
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
            s.goto(f"http://127.0.0.1:{port}/demo.html#kalender")
            s.wait_for_selector("#kal-bearb", state="visible", timeout=15000)
            s.wait_for_timeout(1000)
            t = f"[{thema}] "

            def zu():
                s.evaluate("() => { if (window.V59 && window.V59.schliessen) window.V59.schliessen(); }")
                s.wait_for_timeout(250)

            # 1. Wochen des Demo-Plans
            montage = s.evaluate(MONTAGE)
            zu_viele, wochentage = [], 0
            for mo in montage:
                W = s.evaluate(WOCHE, [mo]) or []
                for tg in W:
                    wochentage += 1
                    if tg["n"] > 2:
                        zu_viele.append((tg["date"], tg["ids"]))
            pruefe(t + "Demo-Plan: vier Wochen mit 28 Tagen geprüft", wochentage == 28, str(wochentage))
            pruefe(t + "Demo-Plan: kein Tag mit mehr als 2 Einheiten (auch Sa/So)", not zu_viele, str(zu_viele))

            # 2. Tag mit von Hand gesetzter Zeit (8 h): nächste Woche, Mittwoch
            mo2 = montage[1]
            mi = s.evaluate("([mo]) => window.V64.addDays(mo, 2)", [mo2])
            f = s.evaluate("""async ([mo, d]) => { const V = window.V66; return await window.V66UI.planen(mo, { vf: [V.vfEintrag({ date: d }, { min: 480, sport: null }, new Date().toISOString())], grund: 'woche' }); }""", [mo2, mi])
            s.wait_for_timeout(1200)
            pruefe(t + "Zeit am Mittwoch von Hand auf 8 h gesetzt", f in (None, "", False), str(f))
            W = s.evaluate(WOCHE, [mo2]) or []
            tag_mi = next((x for x in W if x["date"] == mi), None)
            pruefe(t + "Von-Hand-Tag mit 8 h: höchstens 2 Einheiten", bool(tag_mi) and tag_mi["n"] <= 2, str(tag_mi))
            pruefe(t + "Woche mit Von-Hand-Tag: jeder Tag höchstens 2", all(x["n"] <= 2 for x in W), str([(x["date"], x["ids"]) for x in W if x["n"] > 2]))

            # 3. Dritte Einheit von Hand: bleibt, die Seite fügt nichts dazu
            ziel = next((x for x in W if x["n"] == 2 and not x["gesperrt"] and not x["rennen"]), None) or tag_mi
            if ziel:
                vor = s.evaluate(WOCHE, [mo2])
                f = s.evaluate("""async ([mo, d]) => await window.V66UI.aendern(mo, { art: 'hinzufuegen', date: d, einheit: { vorlage: 'rad_locker', dauer: 45 } })""", [mo2, ziel["date"]])
                s.wait_for_timeout(1000)
                if s.locator("[data-k4ea]").count():
                    s.click("[data-k4ea]")
                    s.wait_for_timeout(400)
                nach = s.evaluate(WOCHE, [mo2]) or []
                a = next((x for x in nach if x["date"] == ziel["date"]), None)
                b = next((x for x in vor if x["date"] == ziel["date"]), None)
                pruefe(t + "Eigene Einheit von Hand: sie steht am Tag (du entscheidest)", bool(a) and any(x.startswith("rad_locker/45") for x in a["ids"]), f"{b} → {a}; {f}")
                pruefe(t + "Am Tag mit deiner Einheit: die Seite macht keine dritte dazu (eine Einheit des Vorschlags weicht, sonst bleibt es bei 2)", bool(a) and (a["n"] <= 2), f"{b} → {a}")
                andere = [x for x in nach if x["date"] != ziel["date"] and x["n"] > 2]
                pruefe(t + "Die Seite legt an keinem anderen Tag eine dritte Einheit dazu", not andere, str(andere))
            else:
                pruefe(t + "Tag mit 2 Einheiten für die Handprobe vorhanden", False, str(W))

            # 4. Tagesblatt und Kalender lesbar
            s.evaluate("(d) => window.APP.tagBlatt(d)", mi)
            s.wait_for_selector("[data-mplock]", timeout=8000)
            s.wait_for_timeout(400)
            blatt = s.locator("#v59-ov").inner_text()
            pruefe(t + "Tagesblatt des Von-Hand-Tages: keine unlesbaren Werte", not KEIN_MUELL.search(blatt), blatt[:200])
            if thema == "dunkel":
                s.screenshot(path=str(BILDER / "tagesblatt-von-hand.png"))
            zu()
            pruefe(t + "Kalender: keine unlesbaren Werte", not KEIN_MUELL.search(s.locator("body").inner_text()))
            if thema == "dunkel":
                s.screenshot(path=str(BILDER / "kalender.png"))
            ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if k]
    pruefe("keine Konsolenfehler", not echte, " | ".join(echte[:4]))
    print(f"DURCHKLICK TAGESREGEL: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("  FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
