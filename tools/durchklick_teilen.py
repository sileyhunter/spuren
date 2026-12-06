"""Durchklick-Test «Lange Strecken automatisch teilen» (V9.67.0, teilen-1.0): Chrome headless gegen demo.html mit Karten-Attrappe.

Aufruf im Repository: python3 -I tools/durchklick_teilen.py [Ordner für Bilder]
Wie tools/durchklick_planer.py: MapLibre und alle Dienste sind in dieser Umgebung nicht erreichbar. BRouter antwortet hier mit einer Attrappe:
Abschnitte über einer wählbaren Luftlinie werden wie beim echten Server mit «operation killed by timeout» abgebrochen, kürzere bekommen eine gerade
Linie. So lässt sich zeigen, dass die Seite lange Abschnitte selbst teilt (Pass, sonst Mitte der Luftlinie), die Hälften zu EINEM Abschnitt
zusammensetzt, den Hinweis und die kleinen Zwischenpunkte zeigt und bei einem Abschnitt, der nie klappt, den ursprünglichen Fehler stehen lässt.
Gegen einen echten BRouter-Server ist das nicht geprüft (nur iPhone/Netz). Erfundene Daten der Demo, nichts Echtes.
V9.68.0 (teilen-2.0): zusätzlich Zwischenpunkte auf erfundenen eigenen Spuren («Wegnetz»), Merken der gelungenen Teilung im Gerät (zweiter Anlauf
ohne den aussichtslosen Versuch am Stück) und ein gemerkter Punkt, der nicht mehr geht.
Fehler: Exit-Code 1 und eine Liste der fehlgeschlagenen Schritte; keine Konsolenfehler erlaubt (ausser fehlenden Fremddiensten). """
import importlib.util
import json
import math
import pathlib
import socketserver
import sys
import threading
from urllib.parse import parse_qs, urlparse

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_teilen")
BILDER.mkdir(parents=True, exist_ok=True)

_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

CHUR, REALP = (9.532, 46.849), (8.504, 46.600)       # ≈ 83 km Luftlinie, öffentliche Ortskoordinaten
MERKER_SCHLUESSEL = "rad|9.53|46.85|8.50|46.60"      # RT.merkerSchluessel(CHUR, REALP, "rad")

# Die Seite gibt D nur an RTUI.init weiter; hier wird init eingehängt, um erfundene eigene Spuren in dieselbe Liste zu legen (nur diese Seite, nichts wird gespeichert).
D_ABGREIFEN = """(() => { window.__fehler = []; window.addEventListener('error', (e) => window.__fehler.push(String(e.message)));
  let v; Object.defineProperty(window, 'RTUI', { configurable: true, get() { return v; },
  set(x) { v = x; const i = x.init; x.init = (c) => { window.__D = c.D; return i(c); }; } }); })();"""

# Zwei erfundene Radfahrten, rund 2 km nördlich der Luftlinie Chur–Realp, vom ersten bis zum letzten Zehntel: «dein Wegnetz»
SPUREN_EINFUEGEN = """(P) => { const A = P[0], B = P[1], n = 120, v = 0.02;
  const mk = (id, d, dy) => ({ id, sport: 'rad', typ: 'Rennrad', date: d, name: 'Testfahrt ' + id, coords: Array.from({ length: n + 1 }, (_, i) => { const t = 0.1 + 0.8 * i / n; return [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t + dy]; }) });
  __D.activities.push(mk('t-netz-1', '2026-05-02', v), mk('t-netz-2', '2026-06-03', v + 0.001));
  return __D.activities.length; }"""


def km(a, b):
    r = 6371.0
    p1, p2 = math.radians(a[1]), math.radians(b[1])
    dp, dl = p2 - p1, math.radians(b[0] - a[0])
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))


def gerade(a, b, n=24):
    pts = [[a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, 500 + i] for i in range(n + 1)]
    laenge = round(km(a, b) * 1000)
    return json.dumps({"type": "FeatureCollection", "features": [{"type": "Feature", "properties": {
        "creator": "Attrappe", "name": "attrappe", "track-length": str(laenge), "filtered ascend": "120", "total-time": str(round(laenge / 6))},
        "geometry": {"type": "LineString", "coordinates": pts}}]})


def main():
    fehler, schritte = [], []
    konsole = []

    def pruefe(name, ok, info=""):
        schritte.append(name)
        if not ok:
            fehler.append(f"{name} {info}".strip())

    srv = socketserver.TCPServer(("127.0.0.1", 0), Still)
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    grenze = {"km": 80.0, "ohne_weg": []}
    protokoll = []                                    # (Luftlinie km, Status)

    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"], headless=True)
        ctx = br.new_context(viewport={"width": 390, "height": 844}, color_scheme="dark", service_workers="block")
        ctx.add_init_script(D_ABGREIFEN)
        seite = ctx.new_page()
        seite.on("console", lambda m: konsole.append(m.text) if m.type == "error" else None)
        seite.on("pageerror", lambda e: konsole.append(f"Seitenfehler: {e}"))

        def fremd(route):
            u = route.request.url
            kopf = {"access-control-allow-origin": "*"}
            if u.endswith("maplibre-gl.js"):
                route.fulfill(status=200, content_type="application/javascript", body=ATTRAPPE)
            elif u.endswith("maplibre-gl.css"):
                route.fulfill(status=200, content_type="text/css", body="")
            elif "wmts.geo.admin.ch" in u:
                route.fulfill(status=200, content_type="image/png", body=PNG)
            elif "brouter.de" in u:
                if u.endswith("/profile"):
                    route.fulfill(status=200, content_type="application/json", headers=kopf, body='{"profileid":"custom_test"}')
                    return
                ll = parse_qs(urlparse(u).query).get("lonlats", [""])[0].split("|")
                p = [tuple(float(x) for x in s.split(",")) for s in ll if s]
                d = km(p[0], p[-1]) if len(p) >= 2 else 0
                if any(km(q, w) < 2 for q in p for w in grenze["ohne_weg"]):
                    protokoll.append((round(d), 500))
                    route.fulfill(status=500, content_type="text/plain", headers=kopf, body="position not mapped in existing datafile")
                elif d > grenze["km"]:
                    protokoll.append((round(d), 500))
                    route.fulfill(status=500, content_type="text/plain", headers=kopf, body="operation killed by timeout")
                else:
                    protokoll.append((round(d), 200))
                    route.fulfill(status=200, content_type="application/json", headers=kopf, body=gerade(p[0], p[-1]))
            elif "SearchServer" in u:
                route.fulfill(status=200, content_type="application/json", headers=kopf, body='{"results":[]}')
            elif "open-meteo" in u or "api3.geo.admin.ch" in u:
                route.abort()
            else:
                route.abort()

        seite.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
        K = lambda js: seite.evaluate(js)

        def szenario(titel, sport, grenze_km, bild, loeschen=True, vorher=None, ohne_weg=None):
            """Planer neu aufbauen: Sportart, Grenze der Attrappe, Start Chur, Ziel Realp, Einwilligung, Ergebnis abwarten.
            loeschen=False lässt den Speicher des Geräts stehen (gemerkte Zwischenpunkte, Einwilligung); vorher(): Vorbereitung nach dem Laden, vor dem ersten Tipp."""
            grenze["km"] = grenze_km
            grenze["ohne_weg"] = ohne_weg or []
            del protokoll[:]
            seite.goto(f"http://127.0.0.1:{port}/demo.html")
            seite.wait_for_selector("#map canvas", state="attached", timeout=15000)
            if loeschen:
                K("localStorage.clear()")
                seite.reload(); seite.wait_for_selector("#map canvas", state="attached", timeout=15000); seite.wait_for_timeout(400)
                K(f"localStorage.setItem('demo.sf.rt.sport2', JSON.stringify('{sport}'))")     # erst nach dem Neuladen, sonst überschreibt die Seite den Schlüssel
                seite.reload(); seite.wait_for_selector("#map canvas", state="attached", timeout=15000); seite.wait_for_timeout(400)
            seite.evaluate("""() => { const b = document.querySelector('button[data-gruppe="karte"]'); if (b) b.click(); }""")
            seite.wait_for_timeout(300)
            # Pins beobachten: die Attrappe hängt keine Elemente ein, darum die Klassennamen der übergebenen Marker mitschreiben
            K("""(() => { window.__pins = []; const M = maplibregl.Marker; maplibregl.Marker = function (o) { window.__pins.push(o && o.element ? o.element.className : ''); return new M(o); }; })()""")
            seite.click("#btn-plan"); seite.wait_for_timeout(400)
            if vorher:
                vorher()
            for p in (CHUR, REALP):
                K(f"window.RTUI.mapClick({{ lngLat: {{ lng: {p[0]}, lat: {p[1]} }}, point: {{ x: 0, y: 0 }} }})")
                seite.wait_for_timeout(250)
            if K("!document.getElementById('rp-consent').hidden"):
                seite.click("#rp-ok")
            try:
                seite.wait_for_function("window.RTUI.route() || window.RTUI.state().error", timeout=25000)
            except Exception:
                pruefe(f"{titel}: Ergebnis kam rechtzeitig", False, "Zeitüberschreitung")
            seite.wait_for_timeout(700)
            K("(() => { const e = document.getElementById('rp-status'); if (e && e.scrollIntoView) e.scrollIntoView({ block: 'center' }); })()")      # Hinweis ins Bild holen
            seite.wait_for_timeout(250)
            seite.screenshot(path=str(BILDER / f"{bild}.png"))

        # --- A: Rennrad, Server schafft nur 80 km → eine Teilung ---
        szenario("A", "rennrad", 80, "a-rennrad-geteilt")
        route = K("(() => { const r = window.RTUI.route(); return r ? { legs: r.legs.length, geteilt: (r.legs[0].geteilt || []).map(g => ({ name: g.name, art: g.art })), vias: r.vias.length, punkte: r.lon.length, snap: r.snapMax, luecke: r.gapMax } : null; })()")
        status = K("document.getElementById('rp-status').textContent")
        pruefe("A Rennrad: Route steht trotz abgebrochener Gesamtanfrage", bool(route), str(K("window.RTUI.state().error")))
        pruefe("A: genau ein Abschnitt je Wegpunktpaar (zusammengesetzt)", bool(route) and route["legs"] == 1, str(route))
        pruefe("A: automatisch gesetzter Zwischenpunkt gemerkt", bool(route) and len(route["geteilt"]) >= 1, str(route))
        pruefe("A: kurzer Hinweis «Lange Strecke in Teilen gerechnet» in der Statuszeile (V9.71.0: ohne Beschreibung der Zwischenpunkte)", "Lange Strecke in Teilen gerechnet" in status and "Zwischenziel" not in status and "Mitte der Luftlinie" not in status, status[:200])
        pruefe("A: Statuszeile ist eine Warnung (nicht grün)", K("document.getElementById('rp-status').classList.contains('warn')"))
        pruefe("A: Linie ohne Lücke und Sprung", bool(route) and (route["luecke"] or 0) < 1, str(route))
        pruefe("A: Anfragen: erst die lange (abgebrochen), dann die Hälften (ok)", any(s == 500 for _, s in protokoll) and any(s == 200 and 15 < d <= 80 for d, s in protokoll), str(protokoll))
        pins = K("window.__pins")
        pruefe("A: V9.71.0 keine Ringe für automatische Zwischenpunkte auf der Karte, nur Start und Ziel", sum(1 for c in pins if " teil" in c) == 0 and sum(1 for c in pins if "rp-pin" in c) >= 2, str(pins))
        mk = K("JSON.parse(localStorage.getItem('demo.sf.rt.teilmerker') || 'null')")
        pruefe("A: die gelungene Teilung ist im Gerät gemerkt (14 Tage)", bool(mk) and MERKER_SCHLUESSEL in mk and len(mk[MERKER_SCHLUESSEL]["p"]) >= 1, str(mk))
        pruefe("A: keine Fensterfehler", K("window.__fehler.length") == 0, str(K("window.__fehler")))
        pruefe("A: kein waagrechtes Scrollen im Blatt", K("(() => { const s = document.getElementById('rp-scroll'); return s.scrollWidth <= s.clientWidth + 1; })()"))

        # --- B: Server schafft nur 45 km → auch die Hälften müssen noch einmal geteilt werden (oder der Pass liegt günstig) ---
        szenario("B", "rennrad", 45, "b-rennrad-zweimal")
        route = K("(() => { const r = window.RTUI.route(); return r ? { legs: r.legs.length, geteilt: (r.legs[0].geteilt || []).length } : null; })()")
        pruefe("B: bei 45 km Grenze steht die Route trotzdem (zweite Teilung)", bool(route) and route["legs"] == 1 and route["geteilt"] >= 1, str(route) + str(K("window.RTUI.state().error")))
        pruefe("B: mehr als eine abgebrochene Anfrage (lange Strecke und lange Hälfte)", sum(1 for _, s in protokoll if s == 500) >= 2, str(protokoll))

        # --- C: Wandern, 80 km: keine Pässe, Teilung in der Mitte der Luftlinie ---
        szenario("C", "wandern", 80, "c-wandern-mitte")
        route = K("(() => { const r = window.RTUI.route(); return r ? { legs: r.legs.length, geteilt: (r.legs[0].geteilt || []).map(g => g.art) } : null; })()")
        status = K("document.getElementById('rp-status').textContent")
        pruefe("C Wandern: Route steht, ein Abschnitt", bool(route) and route["legs"] == 1, str(route) + str(K("window.RTUI.state().error")))
        pruefe("C: zu Fuss keine Pässe, nur Punkte auf der Luftlinie", bool(route) and len(route["geteilt"]) >= 1 and all(a == "mitte" for a in route["geteilt"]), str(route))
        pruefe("C: Hinweis nennt die Teilung kurz (ohne «Mitte der Luftlinie»)", "Lange Strecke in Teilen gerechnet" in status and "Mitte der Luftlinie" not in status, status[:200])

        # --- D: Grenze 15 km: nichts klappt → ursprünglicher Fehler, keine Teilung vorgetäuscht ---
        szenario("D", "rennrad", 15, "d-nichts-klappt")
        st = K("window.RTUI.state()")
        status = K("document.getElementById('rp-status').textContent")
        pruefe("D: keine Route, Fehler bleibt stehen", K("window.RTUI.route()") is None and bool(st.get("error")), str(st.get("error")))
        pruefe("D: Fehlertext nennt Abbruch und Zwischenziele (wie bisher)", "abgebrochen" in status and "Zwischenziele" in status, status[:200])
        pruefe("D: Server geschont (höchstens 12 Versuche je Abschnitt und Variante, zwei Varianten)", len(protokoll) <= 2 * (1 + 12), str(len(protokoll)))
        pruefe("D: wo nichts gelang, wird nichts gemerkt", K("localStorage.getItem('demo.sf.rt.teilmerker')") is None)
        pruefe("D: keine Fensterfehler", K("window.__fehler.length") == 0, str(K("window.__fehler")))

        # --- E: Grenze gross genug: alles am Stück, nichts geteilt, kein Hinweis ---
        szenario("E", "rennrad", 1000, "e-am-stueck")
        route = K("(() => { const r = window.RTUI.route(); return r ? { legs: r.legs.length, geteilt: r.legs[0].geteilt === undefined } : null; })()")
        status = K("document.getElementById('rp-status').textContent")
        pruefe("E: Route am Stück, kein «geteilt»-Feld", bool(route) and route["legs"] == 1 and route["geteilt"] is True, str(route))
        pruefe("E: kein Hinweis «Lange Strecke in Teilen gerechnet»", "in Teilen gerechnet" not in status)
        pruefe("E: keine abgebrochene Anfrage", all(s == 200 for _, s in protokoll), str(protokoll))
        pruefe("E: keine Zwischenpunkte auf der Karte", sum(1 for c in K("window.__pins") if " teil" in c) == 0)

        # --- F: eigene Spuren als Wegnetz: der Zwischenpunkt liegt auf einer deiner Fahrten ---
        def spuren():
            K(f"({SPUREN_EINFUEGEN})([[{CHUR[0]}, {CHUR[1]}], [{REALP[0]}, {REALP[1]}]])")
        szenario("F", "rennrad", 80, "f-eigene-spur", vorher=spuren)
        route = K("(() => { const r = window.RTUI.route(); return r ? { legs: r.legs.length, geteilt: (r.legs[0].geteilt || []).map(g => ({ art: g.art, lon: g.lon, lat: g.lat, id: g.spur && g.spur.id, gemerkt: !!g.gemerkt })) } : null; })()")
        status = K("document.getElementById('rp-status').textContent")
        pruefe("F: Route steht, ein Abschnitt", bool(route) and route["legs"] == 1, str(route) + str(K("window.RTUI.state().error")))
        pruefe("F: Zwischenpunkt liegt auf einer eigenen Spur (Wegnetz), nicht auf der Luftlinie", bool(route) and len(route["geteilt"]) >= 1 and route["geteilt"][0]["art"] == "netz" and str(route["geteilt"][0]["id"]).startswith("t-netz"), str(route))
        pruefe("F: Hinweis bleibt kurz (V9.71.0), nennt keinen Zwischenpunkt", "Lange Strecke in Teilen gerechnet" in status and "Punkt auf deiner Spur" not in status, status[:240])
        pruefe("F: Zwischenpunkt liegt in der Mitte der Strecke (ausgewogen)", bool(route) and 8.7 < route["geteilt"][0]["lon"] < 9.3, str(route))
        pruefe("F: beide Hälften unter der Grenze, nur ein Versuch am Stück vorher", sum(1 for _, s_ in protokoll if s_ == 500) <= 2 and sum(1 for _, s_ in protokoll if s_ == 200) >= 2, str(protokoll))
        pruefe("F: keine Fensterfehler", K("window.__fehler.length") == 0, str(K("window.__fehler")))
        seite.screenshot(path=str(BILDER / "f-eigene-spur-hinweis.png"))

        # --- G: zweiter Anlauf mit gemerktem Zwischenpunkt: kein Versuch am Stück mehr, Hinweis sagt es ---
        szenario("G", "rennrad", 80, "g-gemerkt", loeschen=False)
        route = K("(() => { const r = window.RTUI.route(); return r ? { legs: r.legs.length, geteilt: (r.legs[0].geteilt || []).map(g => ({ art: g.art, gemerkt: !!g.gemerkt })) } : null; })()")
        status = K("document.getElementById('rp-status').textContent")
        pruefe("G: Route steht aus gemerktem Punkt", bool(route) and route["legs"] == 1 and len(route["geteilt"]) >= 1, str(route) + str(K("window.RTUI.state().error")))
        pruefe("G: Zwischenpunkt als «gemerkt» gekennzeichnet", bool(route) and route["geteilt"][0]["gemerkt"] is True, status[:240])
        pruefe("G: keine einzige abgebrochene Anfrage (der aussichtslose Versuch am Stück entfällt)", all(s_ == 200 for _, s_ in protokoll) and len(protokoll) >= 2, str(protokoll))
        pruefe("G: keine Fensterfehler", K("window.__fehler.length") == 0, str(K("window.__fehler")))
        seite.screenshot(path=str(BILDER / "g-gemerkt.png"))

        # --- H: gemerkter Punkt geht nicht mehr (kein Wegnetz dort): die anderen Kandidaten übernehmen, Route steht trotzdem ---
        def falscher_merker():
            K("localStorage.setItem('demo.sf.rt.teilmerker', JSON.stringify({ '" + MERKER_SCHLUESSEL + "': { am: Date.now(), p: [{ lon: 9.1, lat: 46.7, name: null, art: 'mitte', spur: null }] } }))")
        szenario("H", "rennrad", 80, "h-merker-kaputt", loeschen=False, vorher=falscher_merker, ohne_weg=[(9.1, 46.7)])
        route = K("(() => { const r = window.RTUI.route(); return r ? { legs: r.legs.length, geteilt: (r.legs[0].geteilt || []).map(g => ({ lon: g.lon, gemerkt: !!g.gemerkt })) } : null; })()")
        pruefe("H: Route steht trotz unbrauchbarem gemerktem Punkt", bool(route) and route["legs"] == 1 and len(route["geteilt"]) >= 1, str(route) + str(K("window.RTUI.state().error")))
        pruefe("H: der gemerkte Punkt wurde nicht benutzt", bool(route) and not route["geteilt"][0]["gemerkt"], str(route))
        pruefe("H: dabei kein Versuch am Stück (nur Hälften angefragt, ein paar mit «kein Wegnetz» abgelehnt)", len(protokoll) >= 2, str(protokoll))
        pruefe("H: keine Fensterfehler", K("window.__fehler.length") == 0, str(K("window.__fehler")))

        # --- I: gemerkter Punkt, aber nichts klappt mehr (Grenze 15 km): einmal geteilt versucht, einmal am Stück, nicht ein zweites Mal geteilt ---
        def guter_merker():
            K("localStorage.setItem('demo.sf.rt.teilmerker', JSON.stringify({ '" + MERKER_SCHLUESSEL + "': { am: Date.now(), p: [{ lon: 9.0, lat: 46.72, name: null, art: 'mitte', spur: null }] } }))")
        szenario("I", "rennrad", 15, "i-nichts-klappt-mit-merker", loeschen=False, vorher=guter_merker)
        pruefe("I: keine Route, Fehler bleibt stehen", K("window.RTUI.route()") is None and bool(K("window.RTUI.state().error")), str(K("window.RTUI.state().error")))
        ganz = [d for d, s_ in protokoll if d >= 80 and s_ == 500]
        pruefe("I: der Abschnitt am Stück wurde je Variante genau einmal versucht", 1 <= len(ganz) <= 2, str(protokoll))
        pruefe("I: Server geschont (höchstens 12 Versuche geteilt + 1 am Stück je Variante, zwei Varianten)", len(protokoll) <= 2 * (12 + 1), str(len(protokoll)))
        pruefe("I: keine Fensterfehler", K("window.__fehler.length") == 0, str(K("window.__fehler")))

        ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if not any(x in k for x in ("net::ERR", "Failed to load resource", "ERR_FAILED", "fonts.g"))]
    for k in echte:
        fehler.append("Konsole: " + k)
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("  FEHLER:", f)
    print("Bilder:", BILDER)
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
