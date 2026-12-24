"""Durchklick «Kurze VO2max-Intervalle» und «Zwift bekommt jede Änderung» (V9.99.148, kurze-intervalle-1.0, zwift-ersetzt-1.0): Chrome gegen demo.html, iPhone-Format, dunkel und hell, erfundene Daten.
Intervals.icu ist eine Attrappe (abgefangen, nichts geht hinaus).

Aufruf im Repository: python3 -I tools/durchklick_kurze_intervalle.py [Ordner für Bilder]
 1. Training planen → VO2max → 40/20, 4 × 5 min (Rad) und 30/30 (Laufen) einplanen: Die Einheit-Seite zeigt bei den kurzen den höheren Bereich und in der Rad-Pause «rund … W», bei den langen den bisherigen.
 2. Block antippen: Erklärung für kurze Intervalle. Garmin und Zwift tragen denselben Bereich bzw. dessen Mitte.
 3. Dauer einer Rad-Einheit von heute im Regler ändern: Ohne Neuladen geht genau eine neue Fassung an Zwift, mit gleicher Kennung und ohne «IN · » im Namen.
Fehler: Exit-Code 1."""
import importlib.util
import json
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_kurze_intervalle")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)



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
            posts = []
            s.add_init_script("if (!localStorage.getItem('in-zwift')) localStorage.setItem('in-zwift', JSON.stringify({ key: 'attrappe', ftp: 250 }))")
            s.on("pageerror", lambda e: konsole.append(str(e)))

            def fremd(route):
                u = route.request.url
                if u.endswith("maplibre-gl.js"):
                    route.fulfill(status=200, content_type="application/javascript", body=_dk.ATTRAPPE)
                elif "intervals.icu" in u:
                    if route.request.method == "POST":
                        posts.append(json.loads(route.request.post_data))
                    route.fulfill(status=200, headers={"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*"}, content_type="application/json", body="[]")
                elif u.endswith("maplibre-gl.css"):
                    route.fulfill(status=200, content_type="text/css", body="")
                else:
                    route.abort()

            s.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
            s.clock.set_fixed_time("2026-12-23T19:00:00+01:00")      # ein Mittwoch: am Donnerstag steht in der Demo schon ein 40/20, dann gäbe es zwei
            s.goto(f"http://127.0.0.1:{port}/demo.html")
            s.wait_for_selector("#map canvas", state="attached", timeout=15000)
            s.wait_for_timeout(600)
            if thema == "light":
                s.evaluate("() => document.documentElement.setAttribute('data-theme','light')")
            wo = f"{breite} {thema}"
            bild = lambda n: s.screenshot(path=str(BILDER / f"{breite}-{thema}-{n}.png"))
            heute = s.evaluate("() => window.V5UI.C.iso(window.V5UI.C.today)")
            ds = s.evaluate("(h) => window.V64.addDays(window.V64.montag(h), 9)", heute)              # Mittwoch der nächsten Woche
            werte = {}
            for sp, vid, titel, kurz in (("rad", "rad_vo2_4020", "VO2max 40/20", True), ("rad", "rad_vo2_4x5", "VO2max 4 × 5 min", False), ("lauf", "lauf_vo2_3030", "VO2max 30/30", True)):
                s.evaluate("(d) => window.V66UI.hinzufuegen(d)", ds)
                ov = s.locator("#v59-ov")
                for w in (f"[data-mpsp='{sp}']", "[data-mpst='vo2max']", f"[data-mpv='{vid}']"):
                    s.wait_for_selector("#v59-ov " + w, timeout=8000)
                    ov.locator(w).click()
                s.wait_for_selector("#v59-ov [data-mpok]", timeout=8000)
                ov.locator("[data-mpok]").click()
                s.wait_for_timeout(900)
                s.evaluate("() => window.V59.schliessen()")
                uid = s.evaluate("([d, v]) => { const K = window.V64UI.kontextFuer(window.V64.montag(d)), e = K.w.tage.find((x) => x.date === d).einheiten.find((x) => (x.vorlage || x.id) === v); if (e) window.V73UI.plan(d, e.uid, 'kalender'); return e && e.uid; }", [ds, vid])
                s.wait_for_timeout(700)
                t = s.locator(".v73-inhalt").first.text_content() if uid else ""
                soll = s.evaluate("([sp, k]) => window.V73.ziel('vo2', sp, window.TR.zonen(window.V5UI.C.D.zonen).skalen, null, sp === 'rad' ? 'leistung' : 'pace', null, k)", [sp, kurz])
                werte[vid] = soll
                pruefe(f"{wo} {titel}: Einheit-Seite zeigt {soll}", bool(uid) and soll and soll in t and "undefined" not in t and "NaN" not in t, str(uid) + " " + t[:400])
                if sp == "rad":
                    pruefe(f"{wo} {titel}: Pause {'mit' if kurz else 'ohne'} eigenen Wert", bool(re.search(r"rund \d+ W", t)) == kurz, t[:600])
                g = s.evaluate("([d, u]) => { const K = window.V64UI.kontextFuer(window.V64.montag(d)), e = K.w.tage.find((x) => x.date === d).einheiten.find((x) => x.uid === u), w = window.V66.garminWorkout(e, window.TR.zonen(window.V5UI.C.D.zonen).skalen, { date: d, uid: u }), z = e.sport === 'rad' ? window.V66.zwiftText(e, window.TR.zonen(window.V5UI.C.D.zonen).skalen, { ftp: 100 }).text : ''; return { t: JSON.stringify(w.workout.workoutSegments), z }; }", [ds, uid])
                pruefe(f"{wo} {titel}: Garmin trägt denselben Bereich", soll in g["t"], soll)
                if sp == "rad":
                    a, b = [int(x) for x in re.match(r"(\d+)–(\d+)", soll).groups()]
                    pruefe(f"{wo} {titel}: Zwift nimmt die Mitte", any(abs(int(x) - (a + b) / 2) <= 1 for x in re.findall(r"- (?:40s|5m) (\d+)%", g["z"])), g["z"][:200])
                s.evaluate("() => { const x = [...document.querySelectorAll('.v73-inhalt .v73-s, .v73-inhalt [data-v73b]')].find((e) => /VO2max|hart|locker/.test(e.textContent)); if (x) x.scrollIntoView({ block: 'center' }); }")
                s.wait_for_timeout(200)
                bild(f"1-{vid}")
                if kurz:
                    b = s.locator(".v73-inhalt [data-v73b]").first
                    b.click()
                    s.wait_for_timeout(300)
                    tt = s.locator("#v59-ov").inner_text()
                    if "höher als bei Intervallen" not in tt:                        # Serien-Block: die Wiederholungen liegen eine Ebene tiefer
                        s.locator("#v59-ov [data-v73b]").first.click()
                        s.wait_for_timeout(300)
                        tt = s.locator("#v59-ov").inner_text()
                    pruefe(f"{wo} {titel}: Block erklärt, warum das Ziel höher liegt", "höher als bei Intervallen" in tt, tt[:300])
                    pruefe(f"{wo} {titel}: Blatt ohne Querlauf", s.evaluate("() => document.documentElement.scrollWidth <= innerWidth + 1"))
                    bild(f"2-{vid}")
                    s.evaluate("() => window.V59.schliessen()")
                pruefe(f"{wo} {titel}: Seite ohne Querlauf", s.evaluate("() => document.documentElement.scrollWidth <= innerWidth + 1"))
                s.evaluate("() => window.V73UI.schliessen()")
                s.wait_for_timeout(300)
            pruefe(f"{wo} kurze Rad-Intervalle liegen höher als lange", int(werte["rad_vo2_4020"].split("–")[0]) > int(werte["rad_vo2_4x5"].split("–")[0]), str(werte))
            # Zwift: Einheit von heute, Dauer im Regler ändern
            uid = s.evaluate("async (d) => { const mo = window.V64.montag(d); const f = await window.V66UI.aendern(mo, { art: 'hinzufuegen', date: d, einheit: { vorlage: 'rad_vo2_4020', dauer: 50, quelle: 'eigen' } }); const e = window.V64UI.kontextFuer(mo).w.tage.find((x) => x.date === d).einheiten.find((x) => (x.vorlage || x.id) === 'rad_vo2_4020'); return f || !e ? null : e.uid; }", heute)
            s.wait_for_timeout(2600)
            von = lambda: [x for p in posts for x in p if x["name"] == "VO2max 40/20" and x["start_date_local"].startswith(heute)]
            pruefe(f"{wo} Zwift: neue Einheit von heute geht ohne Neuladen hinaus, Name ohne «IN · »", bool(uid) and len(von()) == 1 and not any(x["name"].startswith("IN") for p in posts for x in p), str(uid) + str([[x["name"], x["external_id"]] for p in posts for x in p]))
            if uid and von():
                s.evaluate("([d, u]) => window.V73UI.plan(d, u, 'kalender')", [heute, uid])
                s.wait_for_timeout(500)
                s.locator("[data-v73='optionen']").first.click()
                s.wait_for_selector("#v59-ov [data-v73o='dauer']", timeout=8000)
                s.locator("#v59-ov [data-v73o='dauer']").click()
                s.wait_for_selector("#v59-ov [data-v73r]", timeout=8000)
                s.evaluate("() => { const r = document.querySelector('#v59-ov [data-v73r]'); r.value = 60; r.dispatchEvent(new Event('input', { bubbles: true })); }")
                s.locator("#v59-ov [data-v73ok]").click()
                s.wait_for_timeout(3200)
                L = von()
                reihen = [len(re.findall(r"^Intervalle", x["description"], re.M)) for x in L]
                pruefe(f"{wo} Zwift: nach dem Regler (50 → 60 min) geht genau eine neue Fassung hinaus, gleiche Kennung, 3 statt 2 Serien", len(L) == 2 and L[0]["external_id"] == L[1]["external_id"] and reihen == [2, 3], str([(x["external_id"], n) for x, n in zip(L, reihen)]))
                bild("3-zwift")
            ctx.close()
        br.close()
    srv.shutdown()
    pruefe("keine Fehler auf der Konsole", not konsole, "; ".join(konsole[:3]))
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    print("DURCHKLICK KURZE INTERVALLE:", "bestanden" if not fehler else "NICHT BESTANDEN")
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
