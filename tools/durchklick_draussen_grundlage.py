"""Durchklick «Skitour, Langlauf, Traillauf, Wandern eintragen» (V9.99.133, aktivitaet-grundlage-1.0): Chrome gegen demo.html, iPhone-Format, dunkel und hell, erfundene Daten

Aufruf im Repository: python3 -I tools/durchklick_draussen_grundlage.py [Ordner für Bilder]
 1. «Training hinzufügen» → Aktivität führt direkt zur Dauer (keine Intensität), nichts läuft über, übliche Dauer vorgeschlagen.
 2. 3 h Skitour planen: genau 3 h Grundlage, Ergebnisliste, Vortag, Tag und Folgetag ohne harte Einheit an Land, nicht weniger harte Einheiten in der Woche; «Verwerfen» stellt alles her.
 3. Einheit-Seite, Dauer ändern, entfernen: die Woche ist wieder wie vorher.
Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_draussen_grundlage")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)

LAYOUT = """() => { const o = document.querySelector('#v59-ov'), W = innerWidth; return { quer: document.documentElement.scrollWidth <= W + 1,
  k: [...o.querySelectorAll('button, input, .mp-kacheln div')].filter((b) => b.offsetParent).every((b) => b.getBoundingClientRect().right <= W + 0.5) }; }"""
KURZ = "(d) => window.V64UI.kontextFuer(window.V64.montag(d)).wPlan.tage.map((t) => t.einheiten.map((e) => e.id + '/' + e.dauer).sort().join('+')).join('|')"
HARTLAND = """(ds) => { const mo = window.V64.montag(ds), K = window.V64UI.kontextFuer(mo), V = window.V66;
  return K.w.tage.map((t) => ({ date: t.date, hart: t.einheiten.filter((e) => ['rad', 'lauf'].includes(e.sport) && V.hart(e)).length, drau: t.einheiten.filter((e) => e.art === 'draussen').map((e) => e.titel + ' ' + e.dauer), n: t.einheiten.length })); }"""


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
        for breite, thema in ((393, "dark"), (360, "dark"), (393, "light")):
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
            # Mittwoch der nächsten Woche
            ds = s.evaluate("() => window.V64.addDays(window.V64.montag(window.V5UI.C.iso(window.V5UI.C.today)), 9)")
            vor, wvor = s.evaluate(HARTLAND, ds), s.evaluate(KURZ, ds)
            for art, soll in (("skitour", "180"), ("langlauf", "90"), ("trail", "60"), ("wandern", "180")):
                s.evaluate("(d) => window.V66UI.hinzufuegen(d)", ds)
                s.wait_for_selector(f"#v59-ov [data-akneu='{art}']", timeout=8000)
                if art == "skitour":
                    s.locator(f"#v59-ov [data-akneu='{art}']").scroll_into_view_if_needed()
                    bild("0-hinzufuegen")
                s.locator(f"#v59-ov [data-akneu='{art}']").click()
                s.wait_for_selector("#v59-ov [data-akdauer]", timeout=8000)
                t, L = s.locator("#v59-ov").inner_text(), s.evaluate(LAYOUT)
                pruefe(f"{wo} {art}: gleich die Dauer, keine Intensität", s.locator("#v59-ov [data-akdauer]").input_value() == soll and "grundlage" in t.lower() and (art == "trail" or ("schwelle" not in t.lower() and "VO2max" not in t)), t[:300])      # Traillauf: tools/durchklick_traillauf.py
                pruefe(f"{wo} {art}: nichts läuft über, keine kaputten Werte", L["quer"] and L["k"] and not any(x in t for x in ("undefined", "NaN", "null", "[object")), str(L))
                bild(f"1-{art}")
                s.locator("#v59-ov [data-akz]").click()
                s.wait_for_timeout(200)
            s.evaluate("() => window.V59.schliessen()")
            s.evaluate("(d) => window.V77UI.blatt(d, 'skitour')", ds)
            s.evaluate("() => { const x = document.querySelector('#v59-ov [data-akdauer]'); x.value = 180; x.dispatchEvent(new Event('input')); }")
            s.locator("#v59-ov [data-aknotiz]").fill("Testnotiz")
            s.locator("#v59-ov [data-akzeit]").fill("08:30")
            s.locator("#v59-ov [data-akok]").click()
            s.wait_for_selector("#v59-ov [data-k4ev]", timeout=10000)
            s.wait_for_timeout(300)
            bild("2-ergebnis")
            nach = s.evaluate(HARTLAND, ds)
            i = next(k for k, t in enumerate(nach) if t["date"] == ds)
            pruefe(f"{wo}: genau 3 h Skitour in Grundlage", nach[i]["drau"] == ["Skitour Z2 180"], str(nach[i]))
            pruefe(f"{wo}: Vortag, Tag und Folgetag ohne harte Einheit an Land", all(nach[k]["hart"] == 0 for k in (i - 1, i, i + 1) if 0 <= k < 7), str([t["hart"] for t in nach]))
            pruefe(f"{wo}: keine harte Einheit verloren", sum(t["hart"] for t in nach) >= sum(t["hart"] for t in vor), f"vorher {[t['hart'] for t in vor]} nachher {[t['hart'] for t in nach]}")
            s.locator("#v59-ov [data-k4ev]").click()
            s.wait_for_timeout(700)
            pruefe(f"{wo}: Verwerfen stellt die Woche wieder her", s.evaluate(KURZ, ds) == wvor, s.evaluate(KURZ, ds) + " / " + wvor)
            s.evaluate("(d) => window.V77UI.blatt(d, 'skitour')", ds)
            s.locator("#v59-ov [data-akok]").click()
            s.wait_for_selector("#v59-ov [data-k4ev]", timeout=10000)
            s.evaluate("() => window.V59.schliessen()")
            s.evaluate("(d) => { const K = window.V64UI.kontextFuer(window.V64.montag(d)), e = K.w.tage.find((x) => x.date === d).einheiten.find((x) => x.art === 'draussen'); window.V73UI.plan(d, e.uid, {}); return e.uid; }", ds)
            s.wait_for_selector("[data-akaendern]", state="attached", timeout=8000)
            s.wait_for_timeout(500)
            t = s.locator(".v73-inhalt").first.inner_text()
            pruefe(f"{wo}: Einheit-Seite ohne Runden-Taste, mit Dauer", "3" in t and "Runden-Taste" not in t and "ersetzt" in t, t[:400])
            s.screenshot(path=str(BILDER / f"{breite}-{thema}-3-einheit.png"))
            pruefe(f"{wo}: Einheit-Seite ohne Querlauf", s.evaluate("() => document.documentElement.scrollWidth <= innerWidth + 1"))
            s.evaluate("(d) => window.V77UI.blatt(d)", ds)
            s.wait_for_selector("#v59-ov [data-akdauer]", timeout=8000)
            s.evaluate("() => { const x = document.querySelector('#v59-ov [data-akdauer]'); x.value = 240; x.dispatchEvent(new Event('input')); }")
            s.locator("#v59-ov [data-akok]").click()
            s.wait_for_timeout(900)
            n2 = s.evaluate(HARTLAND, ds)
            pruefe(f"{wo}: auf 4 h geändert", n2[i]["drau"] == ["Skitour Z2 240"], str(n2[i]))
            s.evaluate("(d) => window.V77UI.blatt(d)", ds)
            s.locator("#v59-ov [data-akweg]").click()
            s.wait_for_timeout(900)
            pruefe(f"{wo}: entfernt, die Woche ist wieder wie vorher", s.evaluate(KURZ, ds) == wvor, s.evaluate(KURZ, ds) + " / " + wvor)
            ctx.close()
        br.close()
    srv.shutdown()
    pruefe("keine Fehler auf der Konsole", not konsole, "; ".join(konsole[:3]))
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    print("DURCHKLICK DRAUSSEN GRUNDLAGE:", "bestanden" if not fehler else "NICHT BESTANDEN")
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
