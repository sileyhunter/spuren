"""Durchklick «Intensität ändern» (V9.99.130, intensitaet-aendern-1.0, uhr-akzeptieren-1.0): Chrome gegen demo.html, iPhone-Format, dunkel und hell, erfundene Daten

Aufruf im Repository: python3 -I tools/durchklick_intensitaet_aendern.py [Ordner für Bilder]
 1. Einheit → Optionen → «Intensität»: Stufen mit «Jetzt geplant», keine Tests; Workout → Dauer mit «Das ändert sich mit» und «Gut zu wissen»; nichts läuft über.
 2. Speichern → Ergebnisliste «Intensität geändert» → «Akzeptieren» behält, «Verwerfen» stellt die Woche genau wieder her.
 3. Heute und schon auf der Uhr: das Blatt sagt es, «Akzeptieren» legt den Auftrag «heute» an (Meldung mit Uhrzeit), «Verwerfen» legt keinen an.
 4. Test, Schwimmkurs: keine Zeile «Intensität». Kein Fehler auf der Konsole.
Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_intensitaet_aendern")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)

WOCHE = """(ds) => { const mo = window.V64.montag(ds), K = window.V64UI.kontextFuer(mo); return (K.wPlan || K.w).tage.map((t) => ({ date: t.date, e: t.einheiten.map((e) => ({ uid: e.uid, id: e.id, sport: e.sport, dauer: e.dauer, hart: window.V83.hart(e), art: e.art, titel: e.titel, geht: window.V66UI.wechselbar(e, t.date) })) })); }"""
KURZ = "(W) => W.map((t) => t.date + ':' + t.e.map((e) => e.id + '/' + e.dauer).sort().join('+')).join(' ')"
LAYOUT = """() => { const o = document.querySelector('#v59-ov'), W = innerWidth; return { quer: document.documentElement.scrollWidth <= W + 1,
  zeilen: [...o.querySelectorAll('.mp-zeile, .v73-zeile, .mp-folge-l li')].map((b) => { const r = b.getBoundingClientRect(); return { h: Math.round(r.height), knopf: b.tagName === 'BUTTON', rechts: r.right <= W + 0.5, text: b.innerText.slice(0, 40) }; }) }; }"""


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
            naechste = s.evaluate("() => window.V64.addDays(window.V64.montag(window.V5UI.C.iso(window.V5UI.C.today)), 7)")
            W0 = s.evaluate(WOCHE, naechste)
            text0 = s.evaluate(KURZ, W0)
            flach = [(t["date"], e) for t in W0 for e in t["e"]]
            fest = [x for x in flach if x[1]["art"] == "test" or x[1]["id"] == "schwimm_kurs"]
            pruefe(f"{wo}: Tests und Kurs nicht wechselbar", all(not e["geht"] for _, e in fest))
            # locker → hart: eine lockere Einheit einer Sportart, die in dieser Woche auch eine harte hat
            harte = {e["sport"] for _, e in flach if e["hart"]}
            kand = [(d, e) for d, e in flach if e["geht"] and not e["hart"] and e["sport"] in harte and e["art"] != "lang"]
            pruefe(f"{wo}: Demo hat eine passende Woche", bool(kand), text0)
            if not kand:
                continue
            ds, U = kand[0]
            ziel = {"rad": "rad_vo2", "lauf": "lauf_vo2", "schwimm": "schwimm_hit"}[U["sport"]]

            def oeffnen(d, uid):
                s.evaluate("([d, u]) => window.V73UI.plan(d, u, {})", [d, uid])
                s.wait_for_timeout(500)

            oeffnen(ds, U["uid"])
            s.locator("[data-v73='optionen']:visible").first.click()
            s.wait_for_selector("#v59-ov [data-v73o='intensitaet']", timeout=8000)
            L = s.evaluate(LAYOUT)
            pruefe(f"{wo}: Optionen ohne Überlauf", L["quer"] and all(z["rechts"] and (not z["knopf"] or z["h"] >= 44) for z in L["zeilen"]), str(L)[:300])
            bild("1-optionen")
            s.locator("#v59-ov [data-v73o='intensitaet']").click()
            s.wait_for_selector("#v59-ov [data-mpst]", timeout=8000)
            t = s.locator("#v59-ov").inner_text()
            pruefe(f"{wo}: Stufen mit «Jetzt geplant», ohne Test und Enduco-Vorlagen", t.count("Jetzt geplant") == 1 and "Test" not in t and "Vorlagen aus" not in t and "Intensität ändern" in t, t[:300])
            bild("2-stufen")
            s.locator("#v59-ov [data-mpst='vo2max']").click()
            s.wait_for_selector(f"#v59-ov [data-mpv='{ziel}']", timeout=8000)
            bild("3-workouts")
            s.locator(f"#v59-ov [data-mpv='{ziel}']").click()
            s.wait_for_selector("#v59-ov [data-mpfolge]", timeout=8000)
            t = s.locator("#v59-ov").inner_text()
            pruefe(f"{wo}: Dauerblatt sagt, was sich mitändert", "DAS ÄNDERT SICH MIT" in t.upper() and "statt" in t, t[:400])
            pruefe(f"{wo}: keine kaputten Werte", not any(x in t for x in ("undefined", "NaN", "null", "[object")), t[:300])
            L = s.evaluate(LAYOUT)
            pruefe(f"{wo}: Dauerblatt ohne Überlauf", L["quer"] and all(z["rechts"] for z in L["zeilen"]), str(L)[:300])
            bild("4-dauer")
            s.locator("#v59-ov [data-mpok]").click()
            s.wait_for_selector("#v59-ov [data-k4ev]", timeout=8000)
            t = s.locator("#v59-ov").inner_text()
            pruefe(f"{wo}: Ergebnisliste «Intensität geändert»", "Intensität geändert" in t, t[:200])
            pruefe(f"{wo}: künftige Einheit: keine Zeile zur Uhr", s.locator("#v59-ov [data-k4uhr]").is_hidden())
            bild("5-ergebnis")
            W1 = s.evaluate(WOCHE, naechste)
            neu = [e for x in W1 for e in x["e"] if e["uid"] == U["uid"]]
            pruefe(f"{wo}: Einheit gewechselt, gleiche Kennung", len(neu) == 1 and neu[0]["id"] == ziel, str(neu))
            n0, n1 = sum(e["hart"] for _, e in flach), sum(e["hart"] for x in W1 for e in x["e"])
            pruefe(f"{wo}: Zahl der harten Einheiten steigt nicht", n1 <= n0, f"{n0} → {n1}")
            s.locator("#v59-ov [data-k4ev]").click()
            s.wait_for_timeout(600)
            pruefe(f"{wo}: Verwerfen stellt die Woche wieder her", s.evaluate(KURZ, s.evaluate(WOCHE, naechste)) == text0)
            # nochmals, akzeptieren; danach zurück auf die alte Vorlage: der Tausch geht zurück
            f = s.evaluate("async ([d, u, v, n]) => window.V66UI.wechseln(d, window.V66UI.wechselFolge(d, u, v, n))", [ds, U["uid"], ziel, max(50, U["dauer"])])
            s.wait_for_selector("#v59-ov [data-k4ea]", timeout=8000)
            s.locator("#v59-ov [data-k4ea]").click()
            s.wait_for_timeout(400)
            W2 = s.evaluate(WOCHE, naechste)
            pruefe(f"{wo}: Akzeptieren behält", f is None and any(e["uid"] == U["uid"] and e["id"] == ziel for x in W2 for e in x["e"]), str(f))
            F = s.evaluate("([d, u, v, n]) => window.V66UI.wechselFolge(d, u, v, n)", [ds, U["uid"], U["id"], U["dauer"]])
            pruefe(f"{wo}: Weg zurück nimmt den Tausch mit oder sagt, dass die harte Einheit fehlt", (len(F["aktionen"]) == 2 and F["aktionen"][1]["einheit"]["vorlage"] in {e["id"] for _, e in flach if e["hart"]}) or any("holt sie nicht nach" in x for x in F["hinweise"]), str(F)[:300])

            # heute, schon auf der Uhr
            h = s.evaluate("() => window.V5UI.C.iso(window.V5UI.C.today)")
            WH = s.evaluate(WOCHE, h)
            HE = next((t["e"] for t in WH if t["date"] == h), [])
            e = next((x for x in HE if x["geht"]), None)
            if e is None:
                s.evaluate("async (d) => window.V66UI.aendern(window.V64.montag(d), { art: 'hinzufuegen', date: d, einheit: { vorlage: 'rad_locker', dauer: 60 }, stumm: true })", h)
                s.wait_for_timeout(400)
                e = next(x for t in s.evaluate(WOCHE, h) if t["date"] == h for x in t["e"] if x["geht"])
            s.evaluate("""([d, u]) => { const D = window.V5UI.C.D; D.garmin_gesendet = (D.garmin_gesendet || []).filter((x) => x.uid !== u); }""", [h, e["uid"]])
            quelle = s.evaluate("() => { const L = window.V66UI.gesendet(); return Array.isArray(L) ? L.length : -1; }")
            pruefe(f"{wo}: Liste der gesendeten Einheiten lesbar", quelle >= 0, str(quelle))
            v2 = {"rad": "rad_tempo", "lauf": "lauf_tempo", "schwimm": "schwimm_tempo_int"}[e["sport"]]
            s.evaluate("""([d, u]) => { window.__echt = window.V66UI.heuteNachfuehren; window.__auftrag = 0; window.V66UI.heuteNachfuehren = async (ds, o) => (o && o.trocken ? { geaendert: [u], weg: [] } : (window.__auftrag++, { geaendert: [u], weg: [] })); }""", [h, e["uid"]])
            for knopf, soll in (("[data-k4ev]", 0), ("[data-k4ea]", 1)):
                f = s.evaluate("async ([d, u, v]) => { const B = window.V66.bereich(v); return window.V66UI.wechseln(d, window.V66UI.wechselFolge(d, u, v, Math.max(B.min, 60))); }", [h, e["uid"], v2])
                pruefe(f"{wo} heute: Wechsel gespeichert", f is None, str(f))
                s.wait_for_selector(f"#v59-ov {knopf}", timeout=8000)
                s.wait_for_timeout(300)
                pruefe(f"{wo} heute: Zeile zur Uhr", s.locator("#v59-ov [data-k4uhr]").is_visible())
                if soll:
                    bild("6-heute-uhr")
                s.locator(f"#v59-ov {knopf}").click()
                s.wait_for_timeout(500)
                pruefe(f"{wo} heute: {'Akzeptieren legt den Auftrag an' if soll else 'Verwerfen legt keinen Auftrag an'}", s.evaluate("() => window.__auftrag") == soll, str(s.evaluate("() => window.__auftrag")))
            m = s.locator("#meldung-oben").inner_text()
            pruefe(f"{wo} heute: Meldung mit Uhrzeit", "Uhr" in m and "ersetzt" in m, m)
            ctx.close()
        br.close()
    srv.shutdown()
    pruefe("keine Fehler auf der Konsole", not konsole, "; ".join(konsole[:3]))
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    print("DURCHKLICK INTENSITÄT ÄNDERN:", "bestanden" if not fehler else "NICHT BESTANDEN")
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
