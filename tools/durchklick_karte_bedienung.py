"""Durchklick-Test der Karten-Bedienung (V9.99.55, karte-bedienung-1.0): Chrome headless gegen demo.html mit Karten-Attrappe, iPhone-Format 393 x 852, dunkel und hell.

Aufruf im Repository: python3 -I tools/durchklick_karte_bedienung.py [Ordner für Bilder]
Geprüft wird das Zusammenspiel der Blätter (Ebenen, Filter, Sport, Wind, Planer) und die Aufklapp-Zeilen im Ebenen-Blatt:
  1. «Weitere Ebenen» und «Quellen und Lizenzen» zeigen ein Pfeilzeichen (zu ▸, offen gedreht), auch auf dem Handy.
  2. Ebenen öffnen schliesst das Filter-Blatt; der Planen-Knopf bleibt danach antippbar (vorher lag das Filter-Blatt darüber).
  3. Ebenen öffnen schliesst die Sportwahl.
  4. Wind im Planer: die Kachel ist ausgegraut, ein Tipp schliesst die Ebenen nicht, öffnet kein Blatt und löst keine Wetter-Anfrage aus;
     nach dem Schliessen des Planers geht Wind wieder; war Wind schon an, lässt er sich im Planer ausschalten.
  5. Rennrad-Route im Planer (Attrappe-BRouter): die Zeitspanne «3 min 31 sek–4 min 18 sek» bricht nur am Strich um, «BEWEGUNGSZEIT» passt in die Kachel,
     «Achtung: Gravel-Abschnitte» hat ein Leerzeichen vor dem Punkt (im Handy-Format sind alle Aufklapp-Zeilen Flex-Boxen).
  6. «Training → Route»: «Trainingsziel» steht über die ganze Breite (stand allein in halber Breite, Text abgeschnitten).
Karte, BRouter und Open-Meteo sind Attrappen (Netz in dieser Umgebung gesperrt); echte Kacheln, Routen und Wetter bleiben am iPhone zu prüfen.
Erfundene Daten der Demo, nichts Echtes. Fehler: Exit-Code 1 und Liste der fehlgeschlagenen Schritte; Konsolenfehler ausser fehlenden Fremddiensten zählen als Fehler. """
import importlib.util
import json
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_karte_bedienung")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG
FX = json.loads((ROOT / "tests" / "fixtures" / "brouter_dreieich_wandern.json").read_text(encoding="utf-8"))      # echte BRouter-Antwort mit OSM-Testdaten (ODbL)
ANTWORT = json.dumps(FX["antworten"][0])
PUNKTE = FX["punkte"]

PFEIL_JS = r"""
(sel) => {
  const s = document.querySelector(sel + " > summary"); if (!s) return null;
  const cs = getComputedStyle(s), vor = getComputedStyle(s, "::before");
  const r = s.getBoundingClientRect();
  return { inhalt: vor.content, liste: cs.listStyleType, drehung: vor.transform, sichtbar: r.height > 0 && r.width > 0 };
}
"""
ROUTE_JS = r"""
() => {
  const nw = [...document.querySelectorAll('.rp-res small .nw')];
  const kacheln = [...document.querySelectorAll('.rp-res > div')];
  const beschriftung = kacheln.every((d) => { const sp = d.querySelector('span'); return sp.scrollWidth <= sp.clientWidth + 1 && sp.getBoundingClientRect().right <= d.getBoundingClientRect().right - 4; });
  const g = document.querySelector('.rp-grvbox > summary > b');
  return { nw: nw.length, nwEinzeilig: nw.length > 0 && nw.every((e) => e.getClientRects().length === 1), beschriftung, kacheln: kacheln.length, grv: g ? parseFloat(getComputedStyle(g).marginRight) : null };
}
"""
ZUSTAND_JS = r"""
() => {
  const sichtbar = (id) => { const e = document.getElementById(id); if (!e) return false; const r = e.getBoundingClientRect(); return !e.hidden && r.height > 0 && getComputedStyle(e).display !== "none"; };
  const p = document.getElementById("panel");
  return {
    ebenen: sichtbar("layers"), wind: sichtbar("wind-blatt"), sport: sichtbar("sport-blatt"),
    filter: !!p && !p.classList.contains("closed"),
    planer: document.querySelector(".map-wrap").classList.contains("planning"),
    windGesperrt: document.getElementById("btn-wind").getAttribute("aria-disabled") === "true",
    windAn: document.getElementById("btn-wind").getAttribute("aria-pressed") === "true",
  };
}
"""


def zeige_pane(s, sel):
    """Das Ebenen-Blatt hat drei Reiter (Karte, Spuren, Ebenen; V9.99.55): den Reiter wählen, in dem das Element liegt."""
    pane = s.evaluate("(sel) => { const e = document.querySelector(sel); const p = e && e.closest('.lay-pane'); return p ? p.id.replace('lp-', '') : null; }", sel)
    if pane:
        s.click(f"#lt-{pane}")
        s.wait_for_timeout(200)


def neue_seite(br, port, farbe, log):
    ctx = br.new_context(viewport={"width": 393, "height": 852}, color_scheme=farbe, service_workers="block", device_scale_factor=2,
                         geolocation={"latitude": 47.0, "longitude": 9.0}, permissions=["geolocation"], has_touch=True, is_mobile=True)
    if farbe == "light":
        ctx.add_init_script("document.addEventListener('DOMContentLoaded', () => document.documentElement.setAttribute('data-theme', 'light'));")
    s = ctx.new_page()
    konsole = []
    s.on("console", lambda m: konsole.append(m.text) if m.type == "error" else None)
    s.on("pageerror", lambda e: konsole.append("Seitenfehler: " + str(e)))

    def fremd(route):
        u = route.request.url
        if u.endswith("maplibre-gl.js"):
            route.fulfill(status=200, content_type="application/javascript", body=ATTRAPPE)
        elif u.endswith("maplibre-gl.css"):
            route.fulfill(status=200, content_type="text/css", body="")
        elif "wmts.geo.admin.ch" in u:
            route.fulfill(status=200, content_type="image/png", body=PNG)
        elif "api.open-meteo.com" in u:
            log.append(u)
            route.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body="{}")
        elif "brouter.de" in u:
            body = '{"profileid":"custom_test"}' if u.endswith("/profile") else ANTWORT
            route.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=body)
        else:
            route.abort()

    s.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
    s.goto(f"http://127.0.0.1:{port}/demo.html")
    s.wait_for_selector("#map canvas", state="attached", timeout=15000)
    s.evaluate("localStorage.clear()")
    s.reload()
    s.wait_for_selector("#map canvas", state="attached", timeout=15000)
    s.wait_for_timeout(400)
    s.evaluate("""() => { const b = document.querySelector('button[data-gruppe="karte"]'); if (b) b.click(); }""")
    s.wait_for_timeout(400)
    return ctx, s, konsole


def main():
    fehler, schritte = [], []

    def pruefe(name, ok, info=""):
        schritte.append(name)
        if not ok:
            fehler.append(f"{name} {info}".strip())
            print("FEHLER:", name, info)

    srv = socketserver.TCPServer(("127.0.0.1", 0), Still)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    port = srv.server_address[1]
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"], headless=True)
        for farbe in ("dark", "light"):
            log = []
            ctx, s, konsole = neue_seite(br, port, farbe, log)
            z = lambda: s.evaluate(ZUSTAND_JS)
            tag = f"[{farbe}] "

            # 0. winter-einzeln-1.0 (V9.99.155): Skitourenrouten und Hangneigung sichtbar nebeneinander, jede schaltet nur sich selbst; Meldung unter der Pille «Neue Daten»
            s.click("#btn-layers")
            s.click('#lay-tabs [data-lt="ebenen"]')
            an = lambda: s.evaluate("() => Object.fromEntries(['skitouren', 'hang30', 'wrz', 'schneeschuh'].map((k) => { const l = window.__karte.layers.get(k); return [k, document.querySelector(`#layers [data-ov=${k}]`).getAttribute('aria-pressed') === 'true' && !!l && l.layout.visibility === 'visible']; }))")
            lage = s.evaluate("() => ['skitouren', 'hang30', 'schneeschuh'].map((k) => { const r = document.querySelector(`#lay-winter [data-ov=${k}]`).getBoundingClientRect(), p = document.getElementById('layers').getBoundingClientRect(); return [Math.round(r.top), r.width > 40, r.left >= p.left && r.right <= p.right]; })")
            pruefe(tag + "Winter: drei Kacheln ohne Aufklappen in einer Reihe", len({x[0] for x in lage}) == 1 and all(x[1] and x[2] for x in lage), str(lage))
            leer = {"skitouren": False, "hang30": False, "wrz": False, "schneeschuh": False}
            for k, soll in (("skitouren", {"skitouren": True}), ("hang30", {"skitouren": True, "hang30": True}), ("skitouren", {"hang30": True}), ("hang30", {})):
                s.click(f'#lay-winter [data-ov="{k}"]')
                s.wait_for_timeout(350)
                pruefe(tag + f"Winter: Tipp auf {k} → an: {', '.join(soll) or 'nichts'}", an() == {**leer, **soll}, str(an()))
            s.click('#lay-vorlagen [data-vorlage="skitour"]')
            s.wait_for_timeout(600)
            s.click('#lay-winter [data-ov="hang30"]')
            s.wait_for_timeout(350)
            pruefe(tag + "Winter: nach der Sport-Karte «Skitour» lässt sich die Hangneigung allein ausschalten", an() == {**leer, "skitouren": True, "wrz": True}, str(an()))
            s.locator("#lay-winter").scroll_into_view_if_needed()
            s.screenshot(path=str(BILDER / f"winter-{farbe}.png"))
            s.click('#lay-vorlagen [data-vorlage="keine"]')
            s.wait_for_timeout(500)
            s.click("#btn-layers")
            m = s.evaluate("""async () => { const p = document.getElementById('neu-daten'); p.hidden = false; window.V59.meldung('Liegt in Zwift bereit'); await new Promise((r) => setTimeout(r, 500)); const a = p.getBoundingClientRect(), b = document.getElementById('meldung-oben').getBoundingClientRect(); p.hidden = true; await new Promise((r) => setTimeout(r, 400)); const c = document.getElementById('meldung-oben').getBoundingClientRect(); window.V59.meldung(''); return [a.bottom, b.top, c.top]; }""")
            pruefe(tag + "Meldung steht unter «Neue Daten vom Update», ohne die Pille wieder oben", m[1] >= m[0] and m[2] < 40, str(m))

            # 1. Pfeilzeichen an den Aufklapp-Zeilen im Ebenen-Blatt
            s.click("#btn-layers")
            s.wait_for_timeout(300)
            for sel, name in (("#lay-mehr", "Weitere Ebenen"), ("details.lay-quellen", "Quellen und Lizenzen")):
                zeige_pane(s, sel)
                zu = s.evaluate(PFEIL_JS, sel)
                pruefe(tag + name + ": Zeile vorhanden", zu is not None)
                if zu is None:
                    continue
                pruefe(tag + name + ": Pfeilzeichen sichtbar", zu["inhalt"] in ('"▸"', "▸"), str(zu))
                pruefe(tag + name + ": zu = nicht gedreht", zu["drehung"] in ("none", "matrix(1, 0, 0, 1, 0, 0)"), str(zu))
                s.evaluate("(sel) => { const d = document.querySelector(sel); d.open = true; d.scrollIntoView({ block: 'center' }); }", sel)
                s.wait_for_timeout(250)
                auf = s.evaluate(PFEIL_JS, sel)
                pruefe(tag + name + ": offen = Pfeil gedreht", auf["drehung"] not in ("none", "matrix(1, 0, 0, 1, 0, 0)"), str(auf))
                if sel == "#lay-mehr":
                    s.screenshot(path=str(BILDER / f"01-weitere-ebenen-offen-{farbe}.png"))
                s.evaluate("(sel) => { document.querySelector(sel).open = false; }", sel)
            s.click("#btn-layers")
            s.wait_for_timeout(250)
            pruefe(tag + "Ebenen-Blatt wieder zu", not z()["ebenen"])

            # 2. Ebenen schliesst das Filter-Blatt; Planen danach antippbar
            s.click("#unten-griff")
            s.wait_for_timeout(250)
            s.click("#chip-zeit")
            s.wait_for_timeout(300)
            pruefe(tag + "Filter-Blatt offen", z()["filter"])
            s.screenshot(path=str(BILDER / f"02-filter-offen-{farbe}.png"))
            s.click("#btn-layers")
            s.wait_for_timeout(300)
            st = z()
            pruefe(tag + "Ebenen auf = Filter-Blatt zu", st["ebenen"] and not st["filter"], str(st))
            s.screenshot(path=str(BILDER / f"03-ebenen-ohne-filter-{farbe}.png"))
            try:
                s.click("#btn-plan", timeout=2500)
                s.wait_for_timeout(350)
                pruefe(tag + "Planen nach Ebenen antippbar", z()["planer"])
            except Exception as e:  # noqa: BLE001
                pruefe(tag + "Planen nach Ebenen antippbar", False, str(e).splitlines()[0][:80])
            if z()["planer"]:
                s.click("#btn-plan")
                s.wait_for_timeout(300)

            # 3. Ebenen schliesst die Sportwahl
            if z()["ebenen"]:
                s.click("#btn-layers")
                s.wait_for_timeout(200)
            s.click("#btn-sport")
            s.wait_for_timeout(300)
            pruefe(tag + "Sportwahl offen", z()["sport"])
            s.click("#btn-layers")
            s.wait_for_timeout(300)
            st = z()
            pruefe(tag + "Ebenen auf = Sportwahl zu", st["ebenen"] and not st["sport"], str(st))
            s.click("#btn-layers")
            s.wait_for_timeout(200)

            # 4. Wind im Planer
            s.click("#btn-plan")
            s.wait_for_timeout(350)
            pruefe(tag + "Planer offen", z()["planer"])
            s.click("#btn-layers")
            s.wait_for_timeout(300)
            zeige_pane(s, "#btn-wind")
            st = z()
            pruefe(tag + "Planer: Ebenen offen, Wind-Kachel gesperrt", st["ebenen"] and st["windGesperrt"] and not st["windAn"], str(st))
            s.screenshot(path=str(BILDER / f"04-planer-wind-gesperrt-{farbe}.png"))
            vorher = len(log)
            s.click("#btn-wind", force=True)      # Playwright hält aria-disabled für «nicht anwählbar»; ein Finger tippt trotzdem darauf
            s.wait_for_timeout(400)
            st = z()
            pruefe(tag + "Planer: Wind-Tipp lässt die Ebenen offen", st["ebenen"], str(st))
            pruefe(tag + "Planer: Wind-Tipp schaltet nichts ein", not st["windAn"] and not st["wind"], str(st))
            pruefe(tag + "Planer: Wind-Tipp löst keine Wetter-Anfrage aus", len(log) == vorher, str(log[vorher:]))
            s.click("#btn-layers")
            s.wait_for_timeout(200)
            s.click("#btn-plan")
            s.wait_for_timeout(350)
            st = z()
            pruefe(tag + "Planer zu: Wind-Kachel wieder frei", (not st["planer"]) and not st["windGesperrt"], str(st))
            s.click("#btn-layers")
            s.wait_for_timeout(250)
            zeige_pane(s, "#btn-wind")
            s.click("#btn-wind")
            s.wait_for_timeout(400)
            st = z()
            pruefe(tag + "ohne Planer: Wind geht auf, Ebenen zu", st["wind"] and st["windAn"] and not st["ebenen"], str(st))

            # 5. Wind war schon an, dann Planer: ausschalten bleibt möglich
            s.click("#btn-plan")
            s.wait_for_timeout(350)
            st = z()
            pruefe(tag + "Wind an + Planer: Kachel nicht gesperrt, Blatt ausgeblendet", st["planer"] and st["windAn"] and not st["windGesperrt"] and not st["wind"], str(st))
            s.click("#btn-layers")
            s.wait_for_timeout(250)
            zeige_pane(s, "#btn-wind")
            s.click("#btn-wind")
            s.wait_for_timeout(300)
            st = z()
            pruefe(tag + "Planer: Wind lässt sich ausschalten, danach gesperrt", (not st["windAn"]) and st["windGesperrt"], str(st))
            s.click("#btn-plan")
            s.wait_for_timeout(300)

            # 6. Rennrad-Route im Planer: Zeitspanne, Kachelbeschriftung, Gravel-Zeile
            s.click("#btn-plan")
            s.wait_for_timeout(350)
            s.click("#rp-sport2 [data-g=rad]")
            s.wait_for_timeout(250)
            s.click("#rp-sports [data-s=rennrad]")
            s.wait_for_timeout(250)
            for i in (0, 1):
                s.evaluate(f"window.RTUI.mapClick({{ lngLat: {{ lng: {PUNKTE[i][0]}, lat: {PUNKTE[i][1]} }}, point: {{ x: 0, y: 0 }} }})")
                s.wait_for_timeout(250)
            if s.evaluate("!!document.getElementById('rp-ok') && document.getElementById('rp-ok').offsetParent !== null"):
                s.click("#rp-ok")
            s.wait_for_function("window.RTUI.route() || window.RTUI.state().error", timeout=10000)
            s.wait_for_timeout(500)
            pruefe(tag + "Rennrad-Route berechnet", bool(s.evaluate("!!window.RTUI.route()")))
            s.click("#rp-det-btn")
            s.wait_for_timeout(400)
            s.click("#rpdt-tempo")      # planer-reiter-1.0: Zeitspanne und Kacheln stehen im Reiter «Tempo»
            s.wait_for_timeout(300)
            r = s.evaluate(ROUTE_JS)
            pruefe(tag + "Zeitspanne: Zahlen mit Einheit brechen nicht mitten durch", r["nw"] == 2 and r["nwEinzeilig"], str(r))
            pruefe(tag + "Kachelbeschriftungen passen in die Kacheln", r["kacheln"] == 3 and r["beschriftung"], str(r))
            pruefe(tag + "Gravel-Zeile: Abstand nach «Achtung: …»", r["grv"] is not None and r["grv"] > 2, str(r))
            s.evaluate("document.getElementById('rp-scroll').scrollTop = 1400")
            s.wait_for_timeout(300)
            s.screenshot(path=str(BILDER / f"05-rad-route-details-{farbe}.png"))
            s.click("#rp-det-btn")
            s.wait_for_timeout(200)

            # 7. «Training → Route»: Trainingsziel über die ganze Breite
            s.click("#rp-more")
            s.wait_for_timeout(200)
            s.click("#rp-tr")
            s.wait_for_timeout(500)
            br_ziel = s.evaluate("document.getElementById('tr-ziel').getBoundingClientRect().width")
            br_feld = s.evaluate("document.getElementById('tr-einheit') ? document.getElementById('tr-einheit').getBoundingClientRect().width : 0")
            pruefe(tag + "Training → Route: Trainingsziel über die ganze Breite", br_ziel > 280 and (br_feld == 0 or abs(br_ziel - br_feld) < 6), f"Ziel {br_ziel}, Einheit {br_feld}")
            s.screenshot(path=str(BILDER / f"06-training-route-{farbe}.png"))

            # 8. Skitour bei nicht erreichbarem Dienst: «nicht erreichbar» steht nur einmal (kein «(nicht erreichbar)»)
            s.reload()
            s.wait_for_timeout(1200)
            s.click("#btn-plan")
            s.wait_for_timeout(300)
            if s.evaluate("window.RTUI.state().sport") != "skitour":
                s.evaluate("window.RTUI.setSport('skitour')")
                s.wait_for_timeout(300)
            pruefe(tag + "Planer: Sportart Skitour gewählt", s.evaluate("window.RTUI.state().sport") == "skitour", str(s.evaluate("window.RTUI.state().sport")))
            for i in (0, 1):
                s.evaluate(f"window.RTUI.mapClick({{ lngLat: {{ lng: {PUNKTE[i][0]}, lat: {PUNKTE[i][1]} }}, point: {{ x: 0, y: 0 }} }})")
                s.wait_for_timeout(300)
            if s.evaluate("!!document.getElementById('rp-consent') && !document.getElementById('rp-consent').hidden"):
                s.click("#rp-ok")
                s.wait_for_timeout(800)
            if s.evaluate("!!document.getElementById('rp-ski-ok')"):
                s.click("#rp-ski-ok")
                s.wait_for_timeout(1500)
            s.wait_for_timeout(2500)
            ski = s.evaluate("(() => { const b = document.getElementById('rp-ski'); return b ? b.innerText : ''; })()")
            pruefe(tag + "Skitour-Meldung: nicht erreichbar, nur einmal", "Skitourenrouten nicht erreichbar – Linie von Hand." in ski and "(nicht erreichbar)" not in ski, ski[:160].replace("\n", " "))

            fremd = [k for k in konsole if "Failed to load resource" not in k and "net::ERR" not in k and "ERR_FAILED" not in k]
            pruefe(tag + "keine Konsolenfehler", not fremd, "; ".join(fremd[:3]))
            ctx.close()
        br.close()
    srv.shutdown()
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    print("Bilder:", BILDER)
    if fehler:
        for f in fehler:
            print("  -", f)
        sys.exit(1)


if __name__ == "__main__":
    main()
