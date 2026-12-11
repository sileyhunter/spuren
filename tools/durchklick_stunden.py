"""Durchklick-Test Wochenstunden, Planvergleich, Testkalender (V9.30.0, stunden-eine-zaehlweise-1.0, planvergleich-2.0, testabgleich-1.0).

Aufruf im Repository: python3 -I tools/durchklick_stunden.py [Ordner für Bilder]
Chrome headless gegen demo.html (erfundene Daten), Gerüst wie tools/durchklick_heute.py. Geprüft wird: Planvergleich (Analyse) öffnet ohne Konsolenfehler, zeigt «Mein Plan»
oder «n. v.» statt eines unbegründeten Prozents, nirgends «NaN»/«undefined»; jede Woche mit Prozent hat Status «ok» und gleichen Umfang (Abdeckung ab 60 % oder Mein Plan); die Stunden
der laufenden Woche sind in Heute (V6.woche mit V6.zaehltStunden/stundenSek) und im Planvergleich dieselbe Zahl; der Testkalender (Plan) zeichnet ohne Fehler, und ein von Hand
auf einen Tag «nur Laufen» gelegter Rad-Stufentest zeigt «Tag passt nicht» samt Vorschlag, ohne dass der Eintrag sich ändert. Fehler: Exit-Code 1 und Liste der Schritte."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_stunden")
BILDER.mkdir(parents=True, exist_ok=True)

_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

WOCHEN = """() => {
  const R = window.V7UI.planvergleichDaten(12);
  return R ? R.wochen.map((w) => ({ mo: w.mo, status: w.status, quelle: w.soll.quelle, soll: w.soll.stunden, ist: w.ist.stunden, pct: w.diff_pct, ab: w.abdeckung ? w.abdeckung.anteil : null,
    laufend: w.laufend })) : null;
}"""
HEUTE_S = """() => {
  const C = window.V5UI.C, W = window.V6, h = C.iso(C.today), mo = window.V64.montag(h);
  const bis = window.V64.addDays(mo, 6);
  const acts = (C.D.activities || []).filter((a) => a && a.date >= mo && a.date <= bis && (W.sportVon ? W.sportVon(a) : a.sport) !== 'kraft');
  const w = W.woche(acts, [], h, (p) => p.dur_s, { zaehlt: W.zaehltStunden, sek: W.stundenSek });
  return { mo, s_ist: w.s_ist };
}"""
TEST_EINTRAG = """() => {
  // Rad-Stufentest auf einen Tag mit «nur Laufen» legen (nur im Speicher der Seite, nichts wird gespeichert)
  const C = window.V5UI.C, h = C.iso(C.today), d = window.V64.addDays(h, 9);
  C.D.tests = (C.D.tests || []).concat([{ date: d, kind: 'stufentest', sport: 'rad', note: 'Durchklick' }]);
  const I = window.V5UI.Inbox; I.data.verfuegbarkeit = (I.data.verfuegbarkeit || []).concat([{ id: 'vf-' + d, art: 'tag', date: d, min: 90, sport: ['lauf'], v: 'verfuegbarkeit-1.0', geaendert: new Date().toISOString() }]);
  return d;
}"""


def main():
    fehler, schritte, konsole = [], [], []

    def pruefe(name, ok, info=""):
        schritte.append(name)
        if not ok:
            fehler.append(f"{name} {info}".strip())

    srv = socketserver.TCPServer(("127.0.0.1", 0), Still)
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"], headless=True)
        ctx = br.new_context(viewport={"width": 390, "height": 844}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH")
        seite = ctx.new_page()
        seite.on("console", lambda m: konsole.append(m.text) if m.type == "error" and "ERR_FAILED" not in m.text and "Failed to load resource" not in m.text else None)
        seite.on("pageerror", lambda e: konsole.append(f"Seitenfehler: {e}"))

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

        seite.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
        seite.goto(f"http://127.0.0.1:{port}/demo.html")
        seite.wait_for_selector("#map canvas", state="attached", timeout=15000)
        seite.wait_for_timeout(800)

        # 0. Testkalender-Eintrag vor dem ersten Besuch der Plan-Ansichten anlegen (die Tabelle wird beim ersten Zeichnen gefüllt)
        d = seite.evaluate(TEST_EINTRAG)

        # 1. Planvergleich: Daten
        wochen = seite.evaluate(WOCHEN)
        pruefe("Planvergleich liefert Wochen", bool(wochen), str(wochen))
        for w in wochen or []:
            if w["pct"] is not None:
                pruefe(f"{w['mo']}: Prozent nur bei Status ok", w["status"] == "ok", str(w))
                pruefe(f"{w['mo']}: Prozent nur bei gleichem Umfang", w["quelle"] == "mein" or (w["ab"] is not None and w["ab"] >= 0.6), str(w))
                pruefe(f"{w['mo']}: Prozent nur in abgeschlossener Woche", not w["laufend"], str(w))
            pruefe(f"{w['mo']}: Stunden sind Zahlen", isinstance(w["soll"], (int, float)) and isinstance(w["ist"], (int, float)), str(w))

        # 2. Planvergleich: Ansicht
        seite.evaluate("location.hash = '#planvergleich'")
        seite.wait_for_selector("#v7-pv *", timeout=8000)
        seite.wait_for_timeout(400)
        text = seite.locator("#v7-pv").inner_text()
        pruefe("Planvergleich ohne NaN/undefined", "NaN" not in text and "undefined" not in text, text[:200])
        pruefe("Planvergleich nennt Mein Plan oder Enduco als Soll", "Mein Plan" in text or "Enduco" in text or "Noch kein" in text, text[:200])
        pruefe("Planvergleich ohne Wort «massgebend»", "massgebend" not in text)
        seite.screenshot(path=str(BILDER / "planvergleich.png"))

        # 3. Heute und Planvergleich zählen die laufende Woche gleich
        hs = seite.evaluate(HEUTE_S)
        lw = next((w for w in wochen or [] if w["mo"] == hs["mo"]), None)
        if lw:
            pruefe("laufende Woche: Heute und Planvergleich gleiche Ist-Stunden", abs(lw["ist"] - hs["s_ist"]) < 1, f"{lw['ist']} gegen {hs['s_ist']}")

        # 4. Wochenstunden-Seite: neuer Untertitel
        seite.evaluate("location.hash = '#plan-stunden'")
        seite.wait_for_function("() => document.querySelector('#view-plan-stunden') && !document.querySelector('#view-plan-stunden').hidden && document.querySelector('#view-plan-stunden').textContent.includes('Mein Plan führt')", timeout=8000)
        txt = seite.locator("#view-plan-stunden").text_content()   # textContent: der Untertitel ist auf schmalen Bildschirmen ausgeblendet
        pruefe("Wochenstunden-Seite: «Mein Plan führt»", "Mein Plan führt" in txt, txt[:200])
        pruefe("Wochenstunden-Seite ohne «bleibt massgebend»", "bleibt massgebend" not in txt and "massgebend bleibt" not in txt)

        # 5. Testkalender mit Widerspruch zu den Tageseinstellungen (Eintrag aus Schritt 0)
        seite.evaluate("location.hash = '#plan-tests'")
        seite.wait_for_timeout(900)
        tab = seite.locator("#t-tests").inner_text()
        pruefe("Testkalender ohne NaN/undefined", "NaN" not in tab and "undefined" not in tab, tab[:200])
        zeile = [z for z in tab.split("\n") if "Tag passt nicht" in z]
        pruefe("Testkalender: Zeile mit dem Chip «Tag passt nicht»", len(zeile) >= 1, tab[-400:])
        # V9.99.39: die Begründung steht im Blatt hinter der Zeile
        seite.locator("#t-tests [data-tk]").filter(has_text="Tag passt nicht").first.click()
        seite.wait_for_selector("#v59-ov[data-art='test']", timeout=5000)
        blatt = seite.locator("#v59-ov").inner_text()
        pruefe("Testblatt zeigt «Tag passt nicht: nur Laufen eingestellt»", "Tag passt nicht" in blatt and "nur Laufen eingestellt" in blatt, blatt[:400])
        pruefe("Testblatt nennt einen Vorschlag oder den Termin im Wochenplan", "Vorschlag:" in blatt or "Im Wochenplan:" in blatt, blatt[:400])
        pruefe("Testblatt ohne NaN/undefined", "NaN" not in blatt and "undefined" not in blatt, blatt[:200])
        seite.screenshot(path=str(BILDER / "testkalender-blatt.png"))
        seite.evaluate("window.V59.schliessen()")
        seite.wait_for_timeout(300)
        eintrag = seite.evaluate("(d) => (window.V5UI.C.D.tests || []).filter((t) => t.date === d).length", d)
        pruefe("Eintrag im Testkalender bleibt unverändert (nichts still verschoben)", eintrag == 1, str(eintrag))
        seite.screenshot(path=str(BILDER / "testkalender.png"))

        pruefe("keine Konsolenfehler", not konsole, "; ".join(konsole[:5]))
        br.close()
    srv.shutdown()
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    print(f"Bilder: {BILDER}")
    sys.exit(1 if fehler else 0)


main()
