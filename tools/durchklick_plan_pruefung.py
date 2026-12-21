"""Durchklick-Test Plan-Prüfung Etappe 1 (V9.99.119): Chrome headless gegen demo.html (iPhone-Format, erfundene Daten).

Aufruf im Repository: python3 -I tools/durchklick_plan_pruefung.py
Geprüft wird im Browser (derselbe Code wie auf dem iPhone):
1. 1.2 Schwimm-Distanz: für jede Schwimm-Vorlage (locker, CSS, CSS 200/300) × drei Dauern × drei Tage ist die Distanz der Karte (V66.schaetzung mit Tag) gleich den Metern des Ablaufs
   (V66UI.schwimmEinheit, auf 100 m gerundet); Kurs hat keine Meter. Ohne Tag gibt es keine Distanz.
2. 1.5 Kraft: in den Wochen des Demo-Plans liegt an keinem Tag eine dritte Einheit (Koppellauf zählt zur Ausfahrt).
3. 1.1 Krank: Fieber heute → Ruhetag und Hinweis auf die Folgetage; nur Halsweh → «vorsichtig» (locker statt hart); am Tag danach ohne beschwerdefreien Check-in bleibt die Pause nach Fieber.
Fehler: Exit-Code 1 und Liste der Schritte."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

SCHWIMM = """() => { const out = [], C = window.V5UI.C, V = window.V64, h = C.iso(C.today);
  const ids = Object.keys(V.BAUSTEINE || {}).filter((k) => k.startsWith('schwimm_'));
  const K = window.V64UI.kontextFuer(V.montag(h)), bz = window.V66.bezug(window.TR.zonen(C.D.zonen).skalen, 90);
  for (const id of ids) for (const d of [40, 60, 75]) {
    const e = window.V66.einheit({ uid: 'x', vorlage: id, dauer: d, quelle: 'eigen' }, K.ctxE);
    for (const ds of [V.addDays(h, 1), V.addDays(h, 3), V.addDays(h, 6)]) {
      const S = window.V66UI.schwimmEinheit(e, ds, K), q = window.V66.schaetzung(e, bz, ds), ohne = window.V66.schaetzung(e, bz);
      out.push({ id, d, ds, meter: S ? S.meter : null, km: q.km, ohne: ohne.km });
    } }
  return out; }"""
TAGE = """() => { const out = [], C = window.V5UI.C, V = window.V64, h = C.iso(C.today);
  for (let w = 0; w < 4; w++) { const K = window.V64UI.kontextFuer(V.addDays(V.montag(h), 7 * w)); if (!K) continue;
    for (const t of K.w.tage) out.push({ date: t.date, n: t.einheiten.filter((e) => e.art !== 'koppel').length, ids: t.einheiten.map((e) => e.id) }); }
  return out; }"""
KRANK = """() => { const V = window.V74, r = (z) => ({ datum: '2026-12-22', status: 'normal', indikatoren: z ? { krank: { zeichen: z } } : {}, alle_gruende: [] });
  const b = (date, krank) => ({ date, krank });
  const fieber = V.entscheid(r(['Fieber']), { datum: '2026-12-22' }), hals = V.entscheid(r(['Halsweh']), { datum: '2026-12-22' });
  const tagDanach = V.entscheid(r(null), { datum: '2026-12-23', krankSeit: V.krankSeit([b('2026-12-22', ['Fieber'])], '2026-12-23') });
  const frei = V.entscheid(r(null), { datum: '2026-12-24', krankSeit: V.krankSeit([b('2026-12-22', ['Fieber']), b('2026-12-23')], '2026-12-24') });
  return { fieber: [fieber.status, !!fieber.schwer, fieber.hinweis], hals: [hals.status, !!hals.leicht], danach: [tagDanach.status, !!tagDanach.pauseFolge], frei: [frei.status, !!frei.ohneKraft] }; }"""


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
        ctx = br.new_context(viewport={"width": 390, "height": 844}, service_workers="block", timezone_id="Europe/Zurich", locale="de-CH")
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
        s.goto(f"http://127.0.0.1:{port}/demo.html")
        s.wait_for_selector("#map canvas", state="attached", timeout=15000)
        s.wait_for_timeout(800)

        # 1. Schwimm-Distanz = Ablauf
        r = s.evaluate(SCHWIMM)
        mit = [x for x in r if x["meter"]]
        pruefe("Schwimm-Vorlagen mit Ablauf gefunden (locker, CSS, CSS 200/300)", len({x["id"] for x in mit}) >= 3, str(sorted({x["id"] for x in mit})))
        abw = [x for x in mit if x["km"] is None or abs(x["km"] * 1000 - x["meter"]) > 50]
        pruefe("Karte = Ablauf: Distanz der Schätzung = Meter des Ablaufs (±50 m, auf 100 m gerundet)", not abw, str(abw[:3]))
        pruefe("ohne Tag keine Distanz (lieber keine als eine falsche)", all(x["ohne"] is None for x in r))
        pruefe("Kurs hat keine Meter und keine Distanz", all(x["km"] is None for x in r if x["id"] == "schwimm_kurs"))

        # 2. Tagesregel mit Kraft
        T = s.evaluate(TAGE)
        pruefe("Demo-Plan: Wochen geprüft", len(T) >= 21, str(len(T)))
        pruefe("Demo-Plan: an keinem Tag mehr als 2 Einheiten", not [t for t in T if t["n"] > 2], str([t for t in T if t["n"] > 2]))

        # 3. Krankheit
        k = s.evaluate(KRANK)
        pruefe("Fieber: Ruhetag, schwer, Hinweis auf die Folgetage", k["fieber"][0] == "krank" and k["fieber"][1] and "beschwerdefrei" in (k["fieber"][2] or ""), str(k["fieber"]))
        pruefe("Halsweh: locker statt hart (vorsichtig), kein Ruhetag", k["hals"] == ["vorsichtig", True], str(k["hals"]))
        pruefe("Tag nach Fieber ohne Check-in: Pause bleibt", k["danach"] == ["krank", True], str(k["danach"]))
        pruefe("beschwerdefreier Check-in: locker und ohne Kraft", k["frei"] == ["vorsichtig", True], str(k["frei"]))
        br.close()
    srv.shutdown()
    echte = [x for x in konsole if x]
    pruefe("keine Konsolenfehler", not echte, " | ".join(echte[:4]))
    print(f"DURCHKLICK PLAN-PRÜFUNG: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("  FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
