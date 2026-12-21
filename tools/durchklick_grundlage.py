"""Durchklick-Test Abwechslung in der Grundlage (V9.99.118, grundlage-rotation-1.0): Chrome headless gegen demo.html (iPhone-Format, dunkel und hell, erfundene Daten).

Aufruf im Repository: python3 -I tools/durchklick_grundlage.py [Ordner für Bilder]
Geprüft wird im Browser (derselbe Code wie auf dem iPhone):
1. Zehn Wochen des Demo-Plans: Die lockere Rad-Einheit am Mittwoch und der lockere Lauf am Freitag wechseln die Form (mindestens zwei verschiedene Formen je Sportart); die Formen stehen nur
   am Mittwoch (Rad) bzw. Freitag (Lauf), höchstens eine Intervall-Form je Woche, keine FatMax-Pyramide, alles «locker» (keine Tempo-Minuten).
2. Das Tagesblatt eines Tages mit einer Form: der Titel steht da, keine unlesbaren Werte (NaN, undefined).
3. Dauer ändern: «FatMax Intervalle» unter 60 min gekürzt wird «Grundlage» (kein Fehler «Dauer 1h–5h»).
4. Kalender und Konsole ohne Fehler.
Fehler: Exit-Code 1 und Liste der Schritte."""
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_grundlage")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG
KEIN_MUELL = re.compile(r"NaN|undefined|Infinity|\[object")

# lockere Rad-/Lauf-Einheiten je Tag einer Woche, so wie die Seite sie plant
WOCHE = """([mo]) => { const K = window.V64UI.kontextFuer(mo); if (!K) return null;
  return K.w.tage.map((t) => ({ date: t.date, wt: t.wt, einheiten: t.einheiten.map((e, k) => ({ id: e.id, sport: e.sport, art: e.art, dauer: e.dauer, titel: e.titel, fatmax: !!e.fatmax, z1: !!e.z1, mittel: e.minuten ? e.minuten.mittel : 0, hart: e.minuten ? e.minuten.hart : 0, uid: 'v-' + t.date + '-' + k })) })); }"""
MONTAGE = """(n) => { const C = window.V5UI.C, V = window.V64, h = C.iso(C.today); return Array.from({ length: n }, (_, w) => V.addDays(V.montag(h), 7 * w)); }"""
RAD_FORMEN = {"rad_locker", "rad_fatmax_int", "rad_z1"}
LAUF_FORMEN = {"lauf_locker", "lauf_fatmax", "lauf_fatmax_int", "lauf_z1"}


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

            # 1. zehn Wochen
            montage = s.evaluate(MONTAGE, 10)
            wochen = [(mo, s.evaluate(WOCHE, [mo])) for mo in montage]
            wochen = [(mo, W) for mo, W in wochen if W]
            pruefe(t + "Demo-Plan: mindestens acht Wochen lesbar", len(wochen) >= 8, str(len(wochen)))
            rad_ids, lauf_ids, falsch, zuviele, nicht_locker, pyr = set(), set(), [], [], [], []
            beispiel = None
            for mo, W in wochen:
                intervall = 0
                for tg in W:
                    for e in tg["einheiten"]:
                        if e["id"] in ("rad_fatmax_pyr",):
                            pyr.append((tg["date"], e["id"]))
                        grund_rad = e["sport"] == "rad" and e["art"] == "locker" and e["id"] in RAD_FORMEN
                        grund_lauf = e["sport"] == "lauf" and e["art"] == "locker" and e["id"] in LAUF_FORMEN
                        if grund_rad and tg["wt"] == "Mi":
                            rad_ids.add(e["id"] + ("+fm" if e["fatmax"] else "") + ("+z1" if e["z1"] else ""))
                        if grund_lauf and tg["wt"] == "Fr":
                            lauf_ids.add(e["id"])
                        if re.search(r"_(fatmax_int)$", e["id"]):
                            intervall += 1
                            if tg["wt"] not in ("Mi", "Fr"):
                                falsch.append((tg["date"], tg["wt"], e["id"]))
                            if e["mittel"] or e["hart"]:
                                nicht_locker.append((tg["date"], e["id"]))
                            if beispiel is None:
                                beispiel = (mo, tg["date"], e)
                        if re.search(r"_z1$|_fatmax$", e["id"]) and tg["wt"] not in ("Mi", "Fr", "Sa", "So", "Di", "Do", "Mo"):
                            falsch.append((tg["date"], tg["wt"], e["id"]))
                if intervall > 1:
                    zuviele.append((mo, intervall))
            pruefe(t + "Rad am Mittwoch: mindestens zwei verschiedene Formen in zehn Wochen", len(rad_ids) >= 2, str(sorted(rad_ids)))
            pruefe(t + "Lauf am Freitag: mindestens zwei verschiedene Formen in zehn Wochen", len(lauf_ids) >= 2, str(sorted(lauf_ids)))
            pruefe(t + "Intervall-Formen stehen nur am Mittwoch oder Freitag", not falsch, str(falsch))
            pruefe(t + "höchstens eine Intervall-Form je Woche", not zuviele, str(zuviele))
            pruefe(t + "Formen sind locker (keine Tempo-Minuten)", not nicht_locker, str(nicht_locker))
            pruefe(t + "keine FatMax-Pyramide von selbst", not pyr, str(pyr))

            # 2. Tagesblatt eines Tages mit einer Form
            if beispiel:
                mo, datum, e = beispiel
                s.evaluate("(d) => window.APP.tagBlatt(d)", datum)
                s.wait_for_selector("[data-mplock]", timeout=8000)
                s.wait_for_timeout(400)
                blatt = s.locator("#v59-ov").inner_text()
                pruefe(t + "Tagesblatt mit Form: keine unlesbaren Werte", not KEIN_MUELL.search(blatt), blatt[:200])
                pruefe(t + "Tagesblatt zeigt den Titel der Form", e["titel"].split(" (")[0][:12] in blatt, f"{e['titel']} | {blatt[:160]}")
                if thema == "dunkel":
                    s.screenshot(path=str(BILDER / "tagesblatt-form.png"))
                zu()
                # 3. Dauer unter die Mindestdauer: wird «Grundlage», kein Fehler
                if e["sport"] == "rad" and e["id"] == "rad_fatmax_int":
                    f = s.evaluate("""async ([mo, d, uid]) => await window.V66UI.aendern(mo, { art: 'dauer', date: d, uid, dauer: 50 })""", [mo, datum, e["uid"]])
                    s.wait_for_timeout(1000)
                    if s.locator("[data-k4ea]").count():
                        s.click("[data-k4ea]")
                        s.wait_for_timeout(400)
                    pruefe(t + "Dauer unter 60 min bei «FatMax Intervalle»: kein Fehler", f in (None, "", False), str(f))
                    W = s.evaluate(WOCHE, [mo]) or []
                    tg = next((x for x in W if x["date"] == datum), None)
                    ids = [(x["id"], x["dauer"]) for x in (tg or {"einheiten": []})["einheiten"] if x["sport"] == "rad"]
                    pruefe(t + "…die Einheit heisst danach «Grundlage» (rad_locker) mit 50 min", ("rad_locker", 50) in ids, str(ids))
            else:
                pruefe(t + "mindestens eine Intervall-Form in zehn Wochen gefunden", False, str(sorted(rad_ids | lauf_ids)))

            # 4. Kalender lesbar
            pruefe(t + "Kalender: keine unlesbaren Werte", not KEIN_MUELL.search(s.locator("body").inner_text()))
            if thema == "dunkel":
                s.screenshot(path=str(BILDER / "kalender.png"))
            ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if k]
    pruefe("keine Konsolenfehler", not echte, " | ".join(echte[:4]))
    print(f"DURCHKLICK GRUNDLAGE: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("  FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
