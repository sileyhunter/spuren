"""Durchklick «Traillauf, Skitour, Langlauf, Wandern auf die Uhr» (V9.99.134 traillauf-uhr-1.0, V9.99.140 draussen-uhr-1.0): Chrome gegen demo.html, iPhone-Format, dunkel und hell, erfundene Daten

Aufruf im Repository: python3 -I tools/durchklick_traillauf.py [Ordner für Bilder]
 1. Blatt «Traillauf»: vier Intensitäten auf demselben Blatt wie die Dauer, alles in der Breite; bei Grundlage kein Profil, bei Blöcken Profil und Aufbau. Skitour und Langlauf ebenso, Wandern mit zwei Stufen; Standard ist überall Grundlage.
 2. Traillauf Schwelle für morgen planen: Einheit-Seite mit Ablauf und «Export» (Skitour mit Workout Typ «other» und der Anleitung für die eigene Aktivität); Tippen auf «Garmin Connect» legt den Auftrag mit einem Lauf-Workout nach Puls an, die Meldung kommt oben.
Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_traillauf")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)

BREIT = """() => { const o = document.querySelector('#v59-ov'), W = innerWidth; return { quer: document.documentElement.scrollWidth <= W + 1,
  rand: [...o.querySelectorAll('button, input, .mp-kacheln div')].filter((b) => b.offsetParent).every((b) => b.getBoundingClientRect().right <= W + 0.5),
  seg: [...o.querySelectorAll('[data-akzone]')].every((b) => b.scrollWidth <= b.clientWidth + 1 && b.getBoundingClientRect().height >= 43.5) }; }"""
INBOX = "() => (window.V5UI.Inbox && window.V5UI.Inbox.data && window.V5UI.Inbox.data.garmin_senden) || []"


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
            # übermorgen: im Fenster «eine Woche voraus», unabhängig von der Uhrzeit des Nacht-Updates
            ds = s.evaluate("() => window.V64.addDays(window.V5UI.C.iso(window.V5UI.C.today), 2)")
            for art, stufen, weg in (("skitour", 4, "eigene Aktivität «Skitour»"), ("langlauf", 4, "Langlauf Freistil öffnen"), ("wandern", 2, "Wandern öffnen")):
                s.evaluate("([d, a]) => window.V77UI.blatt(d, a)", [ds, art])
                t, L = s.locator("#v59-ov").text_content(), s.evaluate(BREIT)
                pruefe(f"{wo} {art}: {stufen} Stufen, Grundlage gewählt, Weg auf der Uhr steht da, nichts läuft über", s.locator("#v59-ov [data-akzone]").count() == stufen and s.locator("#v59-ov [data-akzone][aria-pressed='true']").inner_text() == "Grundlage"
                       and weg in t and "Export" in t and all(L.values()), t[:400] + str(L))
                bild(f"0-{art}")
                if art == "langlauf":
                    s.locator("#v59-ov [data-akzone='z4']").click()
                    s.wait_for_timeout(120)
                    pruefe(f"{wo} langlauf Schwelle: Blöcke ohne «bergauf», ersetzt eine harte Laufeinheit", "× 8 min, dazwischen" in s.locator("#v59-ov").inner_text() and "harte Laufeinheit" in s.locator("#v59-ov").inner_text(), s.locator("#v59-ov").inner_text()[:400])
            s.evaluate("(d) => window.V77UI.blatt(d, 'trail')", ds)
            ov = s.locator("#v59-ov")
            t, L = ov.text_content(), s.evaluate(BREIT)      # der Hinweis steckt hinter «i»
            pruefe(f"{wo}: vier Stufen, Grundlage gewählt, kein Profil", ov.locator("[data-akzone]").all_inner_texts() == ["Grundlage", "Tempo", "Schwelle", "VO2max"]
                   and ov.locator("[data-akzone][aria-pressed='true']").inner_text() == "Grundlage" and ov.locator("[data-akprof]").is_hidden() and "Export" in t and "An Garmin geht nichts" not in t, t[:300])
            pruefe(f"{wo}: Blatt in der Breite, Knöpfe 44 px", all(L.values()), str(L))
            bild("1-grundlage")
            for z, wort, bl in (("z3", "Tempo", "2 × 12 min"), ("z5", "VO2max", "4 × 4 min"), ("z4", "Schwelle", "3 × 8 min")):
                ov.locator(f"[data-akzone='{z}']").click()
                s.wait_for_timeout(120)
                t, L = ov.inner_text(), s.evaluate(BREIT)
                pruefe(f"{wo} {wort}: Aufbau, Profil und Pulsbereich wechseln mit", bl in t and wort.lower() + ", puls" in t.lower() and ov.locator("[data-akprof] svg, [data-akprof] div").count() > 0 and "harte Laufeinheit" in t, t[:400])
                pruefe(f"{wo} {wort}: nichts läuft über, keine kaputten Werte", all(L.values()) and not any(x in t for x in ("undefined", "NaN", "null", "[object")), str(L) + t[:200])
            bild("2-schwelle")
            s.evaluate("() => { const x = document.querySelector('#v59-ov [data-akdauer]'); x.value = 90; x.dispatchEvent(new Event('input')); }")
            pruefe(f"{wo}: mehr Dauer, mehr Blöcke", "4 × 8 min" in ov.inner_text(), ov.inner_text()[:300])
            ov.locator("[data-akok]").click()
            s.wait_for_selector("#v59-ov [data-k4ev]", timeout=10000)
            s.wait_for_timeout(300)
            bild("3-ergebnis")
            s.evaluate("() => window.V59.schliessen()")
            uid = s.evaluate("(d) => { const K = window.V64UI.kontextFuer(window.V64.montag(d)), e = K.w.tage.find((x) => x.date === d).einheiten.find((x) => x.art === 'draussen'); window.V73UI.plan(d, e.uid, {}); return e.uid; }", ds)
            s.wait_for_selector("[data-akaendern]", state="attached", timeout=8000)
            s.wait_for_timeout(500)
            t = s.locator(".v73-inhalt").first.inner_text()
            pruefe(f"{wo}: Einheit-Seite mit Ablauf und Weg zur Uhr", "4 × 8 min" in t and "Auf die Uhr" in t and "Nicht an Garmin" not in t, t[:500])
            pruefe(f"{wo}: Knopf «Export»", s.locator("[data-v73='export']").count() == 1 and s.locator("[data-v73='export']").is_visible())
            bild("4-einheit")
            s.locator("[data-v73='export']").click()
            s.wait_for_selector("#v59-ov [data-v73gs]", timeout=8000)
            pruefe(f"{wo}: Export-Blatt: Garmin Connect ist wählbar, kein Zwift", s.locator("#v59-ov [data-v73gs]").is_enabled() and s.locator("#v59-ov [data-v73zw]").count() == 0, s.locator("#v59-ov").inner_text()[:300])
            bild("5-export")
            s.locator("#v59-ov [data-v73gs]").click()
            s.wait_for_function("(window.V5UI.Inbox && window.V5UI.Inbox.data && (window.V5UI.Inbox.data.garmin_senden || []).length) > 0", timeout=8000)
            s.wait_for_timeout(250)
            bild("6-meldung")
            A = s.evaluate(INBOX)
            u = next((x for a in A for x in a.get("einheiten", []) if x.get("uid") == uid), None)
            st = [q for x in (u or {}).get("workout", {}).get("workoutSegments", [{}])[0].get("workoutSteps", []) for q in (x.get("workoutSteps") or [x])]
            pruefe(f"{wo}: Auftrag mit Lauf-Workout nach Puls", bool(u) and u["workout"]["sportType"]["sportTypeKey"] == "running" and u["workout"]["workoutName"] == "Traillauf Schwelle"
                   and any("Schwelle" in q["description"] and q["targetType"]["workoutTargetTypeKey"] == "heart.rate.zone" for q in st) and not any(q["targetType"]["workoutTargetTypeKey"] == "pace.zone" for q in st), str(u)[:500])
            pruefe(f"{wo}: das Blatt ist zu, die Meldung steht oben", s.locator("#v59-ov [data-v73gs]").count() == 0 and "an Garmin gesendet" in s.inner_text("body"))
            # Skitour am selben Tag: Export mit Workout Typ «other», Anleitung für die eigene Aktivität
            s.evaluate("(d) => window.V77UI.blatt(d, 'skitour')", ds)
            s.locator("#v59-ov [data-akok]").click()
            s.wait_for_selector("#v59-ov [data-k4ev]", timeout=10000)
            s.evaluate("() => window.V59.schliessen()")
            s.evaluate("(d) => { const K = window.V64UI.kontextFuer(window.V64.montag(d)), e = K.w.tage.find((x) => x.date === d).einheiten.find((x) => x.art === 'draussen'); window.V73UI.plan(d, e.uid, {}); }", ds)
            s.wait_for_timeout(500)
            t = s.locator(".v73-inhalt").first.inner_text()
            pruefe(f"{wo}: Skitour mit «Export», eigener Aktivität und Anleitung", s.locator("[data-v73='export']").count() == 1 and "eigene Aktivität «Skitour»" in t and "Sonstiges" in t and "Nicht an Garmin" not in t, t[:600])
            bild("7-skitour")
            s.locator("[data-v73='export']").click()
            s.wait_for_selector("#v59-ov [data-v73gs]", timeout=8000)
            s.locator("#v59-ov [data-v73gs]").click()
            s.wait_for_timeout(700)
            w = next((x["workout"] for a in reversed(s.evaluate(INBOX)) for x in a.get("einheiten", []) if (x.get("workout") or {}).get("workoutName", "").startswith("Skitour")), None)
            pruefe(f"{wo}: Auftrag Skitour: Typ «other», 3 h, nur Pulsziele", bool(w) and w["sportType"] == {"sportTypeId": 3, "sportTypeKey": "other"} and "pace" not in str(w["workoutSegments"]) and "Skitour Grundlage" == w["workoutName"], str(w)[:400])
            ctx.close()
        br.close()
    srv.shutdown()
    pruefe("keine Fehler auf der Konsole", not konsole, "; ".join(konsole[:3]))
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    print("DURCHKLICK TRAILLAUF:", "bestanden" if not fehler else "NICHT BESTANDEN")
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
