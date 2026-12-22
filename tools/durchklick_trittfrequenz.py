"""Durchklick «Trittfrequenz (Rad) und lange VO2max-Intervalle (Laufen)» (V9.99.135, trittfrequenz-1.0, vo2max-lang-1.0): Chrome gegen demo.html, iPhone-Format, dunkel und hell, erfundene Daten

Aufruf im Repository: python3 -I tools/durchklick_trittfrequenz.py [Ordner für Bilder]
 1. Training planen → Rad → Grundlage bzw. Sweet Spot, Laufen → VO2max: die neue Einheit steht mit Profil in der Liste, alles in der Breite.
 2. Einplanen: die Einheit-Seite zeigt den Block mit der Trittfrequenz je Schritt, «Wissen» zur Einheit lässt sich lesen; der Auftrag an Garmin trägt die Trittfrequenz als Nebenziel.
Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_trittfrequenz")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)

BREIT = """() => { const o = document.querySelector('#v59-ov'), W = innerWidth; return { quer: document.documentElement.scrollWidth <= W + 1,
  rand: [...o.querySelectorAll('button, input, .mp-kacheln div')].filter((b) => b.offsetParent).every((b) => b.getBoundingClientRect().right <= W + 0.5) }; }"""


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
            for sp, st, vid, titel, worte in (("rad", "grundlage", "rad_tf_wechsel", "Trittfrequenz-Wechsel", ("100–110 rpm", "Trittfrequenz wie gewohnt")),
                                              ("rad", "sweet", "rad_berg", "Berg-Intervalle", ("55–65 rpm", "Schwerer Gang")),
                                              ("lauf", "vo2max", "lauf_vo2_4x5", "VO2max 4 × 5 min", ("4 × ", "5 min"))):
                s.evaluate("(d) => window.V66UI.hinzufuegen(d)", ds)
                ov = s.locator("#v59-ov")
                s.wait_for_selector(f"#v59-ov [data-mpsp='{sp}']", timeout=8000)
                ov.locator(f"[data-mpsp='{sp}']").click()
                s.wait_for_selector(f"#v59-ov [data-mpst='{st}']", timeout=8000)
                ov.locator(f"[data-mpst='{st}']").click()
                s.wait_for_selector(f"#v59-ov [data-mpv='{vid}']", timeout=8000)
                z = ov.locator(f"[data-mpv='{vid}']")
                z.scroll_into_view_if_needed()
                L = s.evaluate(BREIT)
                pruefe(f"{wo} {titel}: steht mit Profil in der Liste, alles in der Breite", titel in z.inner_text() and z.locator("svg, .mp-prof, i").count() > 0 and all(L.values()), z.inner_text() + str(L))
                bild(f"1-{vid}")
                z.click()
                s.wait_for_selector("#v59-ov [data-mpok]", timeout=8000)
                s.wait_for_timeout(250)
                t, L = ov.inner_text(), s.evaluate(BREIT)
                pruefe(f"{wo} {titel}: Dauer-Blatt ohne kaputte Werte", all(L.values()) and not any(x in t for x in ("undefined", "NaN", "null", "[object")), str(L) + t[:200])
                bild(f"2-{vid}")
                ov.locator("[data-mpok]").click()
                s.wait_for_timeout(900)
                s.evaluate("() => window.V59.schliessen()")
                uid = s.evaluate("([d, v]) => { const K = window.V64UI.kontextFuer(window.V64.montag(d)), e = K.w.tage.find((x) => x.date === d).einheiten.find((x) => (x.vorlage || x.id) === v); if (e) window.V73UI.plan(d, e.uid, {}); return e ? e.uid : null; }", [ds, vid])
                s.wait_for_timeout(700)
                t = s.locator(".v73-inhalt").first.text_content() if uid else ""
                pruefe(f"{wo} {titel}: eingeplant, Einheit-Seite zeigt den Ablauf", bool(uid) and all(w in t for w in worte) and "undefined" not in t and "NaN" not in t, str(uid) + t[:500])
                pruefe(f"{wo} {titel}: Einheit-Seite ohne Querlauf", s.evaluate("() => document.documentElement.scrollWidth <= innerWidth + 1"))
                bild(f"3-{vid}")
                s.evaluate("() => { const x = [...document.querySelectorAll('.v73-inhalt .v73-s, .v73-inhalt [data-v73b], .v73-inhalt h2')].find((e) => /Trittfrequenz|VO2max-Intervalle|Berg/.test(e.textContent)); if (x) x.scrollIntoView({ block: 'center' }); }")
                s.wait_for_timeout(200)
                bild(f"4-{vid}")
                g = s.evaluate("([d, u]) => { const K = window.V64UI.kontextFuer(window.V64.montag(d)), e = K.w.tage.find((x) => x.date === d).einheiten.find((x) => x.uid === u), w = window.V66.garminWorkout(e, window.V66UI.skalen ? window.V66UI.skalen() : window.TR.zonen(window.V5UI.C.D.zonen).skalen, { date: d, uid: u }); return { f: w.fehler || null, tf: JSON.stringify(w.workout || {}).includes('cadence') }; }", [ds, uid])
                pruefe(f"{wo} {titel}: Garmin-Workout {'mit Trittfrequenz' if sp == 'rad' else 'ohne Trittfrequenz'}", g["f"] is None and g["tf"] == (sp == "rad"), str(g))
                s.evaluate("() => { const b = document.querySelector('[data-v73=\"zurueck\"]'); if (b) b.click(); }")
                s.wait_for_timeout(300)
            ctx.close()
        br.close()
    srv.shutdown()
    pruefe("keine Fehler auf der Konsole", not konsole, "; ".join(konsole[:3]))
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    print("DURCHKLICK TRITTFREQUENZ:", "bestanden" if not fehler else "NICHT BESTANDEN")
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
