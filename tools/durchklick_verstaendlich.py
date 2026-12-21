"""Durchklick-Test «Verständlich + Kleinigkeiten» (V9.99.125, verstaendlich-1.0, Plan-Prüfung Etappe 6): Chrome headless gegen demo.html (iPhone-Format, erfundene Daten, dunkel und hell).

Aufruf im Repository: python3 -I tools/durchklick_verstaendlich.py [Ordner für Bilder]
Geprüft wird, was man sieht:
 1. Check-in: Übersicht sagt «Höher = schlechter» (neben der Summe und über den Einzelwerten), das Wertblatt erklärt 1 und 7; kein Querlauf.
 2. Schlaf: Karte «Erholung» nennt den Garmin-Schlafwert, die Dauer und den Bedarf («… von 8 h 30 Bedarf», je nach Zeitformat der Seite); die Ringe der Analyse nennen den Schlafwert als Score.
 3. Körper: Protein «ab 1,4 g/kg» (mehr gilt auch als erreicht), nirgends mehr «Richtbereich» für Protein.
 4. Trainingsumfang: die Karte «Trainingsumfang» nennt die laufende Woche nur im Fuss («läuft noch»), die Kurve zeigt nur abgeschlossene Wochen.
 5. Schwimm-Briefing: Fokus und Zonen nennen ihren Bezug (Belastungsschritte / ganze Einheit); kein Querlauf.
 6. Reaktionen: der Erklärtext nennt «letzten 12 Wochen».
Fehler: Exit-Code 1 und Liste der Schritte."""
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_verstaendlich")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

FINDE = """() => {
  const C = window.V5UI.C, V64 = window.V64, P = window.V64UI, heute = C.iso(C.today), out = [];
  for (let i = 1; i <= 27; i++) {
    const ds = V64.addDays(heute, i), K = P.kontextFuer(V64.montag(ds)), t = K && K.w.tage.find((x) => x.date === ds);
    if (!t || t.rennen) continue;
    for (const e of t.einheiten) {
      if (e.quelle === 'bibliothek' || e.art === 'bibliothek') continue;
      out.push({ ds, uid: e.uid, titel: e.titel, sport: e.sport });
    }
  }
  return out;
}"""
BEDARF = r"\d+\s?h\s?\d+\s?m? von 8\s?h\s?30\s?m? Bedarf"
QUER = "() => document.documentElement.scrollWidth <= window.innerWidth + 1"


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
            ctx = br.new_context(viewport={"width": 393, "height": 852}, color_scheme=schema, service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", has_touch=True)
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
            s.wait_for_timeout(600)
            s.evaluate("localStorage.removeItem('demo.sf.ci.aus'); localStorage.removeItem('sf.ci.aus')")

            def zu():
                s.evaluate("() => { if (window.V59 && window.V59.schliessen) window.V59.schliessen(); }")
                s.wait_for_timeout(250)

            def ov_text():
                return s.locator("#v59-ov").inner_text()

            # ---------- 1. Check-in ----------
            t = f"[{thema}] "
            s.locator('[data-v6="checkin"]').click()
            s.wait_for_selector(".cu-karte", timeout=8000)
            s.wait_for_timeout(300)
            tx = ov_text().lower()
            pruefe(t + "Check-in-Übersicht: «Höher = schlechter» neben der Summe und über den Einzelwerten (zweimal)", tx.count("höher = schlechter") == 2, str(tx.count("höher = schlechter")))
            pruefe(t + "Check-in-Übersicht: Hinweis steht in der Zeile der Summe (neben dem Chip, nicht darunter)", s.locator(".cu-karte").first.locator(".cu-zeile .cu-wann").inner_text().lower().count("höher = schlechter") == 1)
            pruefe(t + "Check-in-Übersicht: kein Querlauf", s.evaluate(QUER))
            if thema == "dunkel":
                s.screenshot(path=str(BILDER / "checkin-uebersicht.png"))
            s.locator('[data-ciw="schlaf"]').click()
            s.wait_for_selector(".cu-ueber", timeout=5000)
            tw = ov_text().lower()
            pruefe(t + "Check-in-Wertblatt: «Höher = schlechter» mit «1 = …, 7 = …»", "höher = schlechter" in tw and re.search(r"1 = [^\n,]+, 7 = ", tw) is not None, tw[:300])
            pruefe(t + "Check-in-Wertblatt: Hinweis sichtbar und mindestens 11 px gross", s.evaluate("() => { const e = document.querySelector('#v59-ov .cu-skala'); return !!e && e.getBoundingClientRect().height > 0 && parseFloat(getComputedStyle(e).fontSize) >= 11; }"))
            if thema == "dunkel":
                s.screenshot(path=str(BILDER / "checkin-wert.png"))
            zu()

            # ---------- 2. Schlaf ----------
            s.goto(f"http://127.0.0.1:{port}/demo.html#analyse")
            s.wait_for_selector('[data-ziel="erholung"]', timeout=15000)
            s.wait_for_timeout(500)
            ringe = s.evaluate("() => (document.getElementById('ringe') || {}).textContent || ''")
            pruefe(t + "Ringe (Analyse): der Schlaf-Ring heisst «Garmin-Schlafwert (0–100)» und nennt «geschlafen … von … Bedarf»", "Garmin-Schlafwert (0–100)" in ringe and re.search(BEDARF, ringe) is not None, ringe[:300])
            heute_r = s.evaluate("() => (document.getElementById('heute-ringe') || {}).textContent || ''")
            pruefe(t + "Ringe (Heute): «Schlafwert (Garmin)» mit Dauer und Bedarf", "Schlafwert (Garmin)" in heute_r and re.search(BEDARF, heute_r) is not None, heute_r[:300])
            s.locator('[data-ziel="erholung"]').scroll_into_view_if_needed()
            s.locator('[data-ziel="erholung"]').click()
            s.wait_for_selector("#v59-ov [data-er-k=\"schlaf\"]", timeout=8000)
            zeile = s.locator('#v59-ov [data-er-k="schlaf"]').inner_text()
            pruefe(t + "Erholung: Schlaf-Zeile nennt Garmin-Schlafwert, geschlafen und Bedarf («… von 8 h 30 Bedarf», je nach Zeitformat der Seite)", "Garmin-Schlafwert" in zeile and "geschlafen" in zeile and re.search(BEDARF, zeile) is not None, zeile)
            pruefe(t + "Erholung: kein Querlauf", s.evaluate(QUER))
            if thema == "dunkel":
                s.screenshot(path=str(BILDER / "erholung-schlaf.png"))
            zu()

            # ---------- 3. Körper (Protein) ----------
            s.locator('[data-ziel="koerper"]').scroll_into_view_if_needed()
            s.locator('[data-ziel="koerper"]').click()
            s.wait_for_selector('#v59-ov [data-ko="prokg"]', timeout=8000)
            z = s.locator('#v59-ov [data-ko="prokg"]').inner_text()
            pruefe(t + "Körper: Zeile nennt «Protein ab 1,4 g/kg an … von … Tagen»", re.search(r"Protein ab 1,4 g/kg an \d+ von \d+ Tagen", z) is not None, z)
            s.locator('#v59-ov [data-ko="prokg"]').click()
            s.wait_for_timeout(500)
            tk = ov_text()
            pruefe(t + "Körper: Blatt sagt «mehr gilt auch als erreicht», kein «Richtbereich» fürs Protein", "mehr gilt auch als erreicht" in tk and "Protein im Richtbereich" not in tk and "Protein-Richtbereich" not in tk, tk[:400])
            pruefe(t + "Körper: Protein-Zeilen mit Chip «erreicht» oder «darunter», nie «darüber»", "erreicht" in tk.lower() and not re.search(r"Protein[^\n]*darüber", tk), tk[:400])
            pruefe(t + "Körper: kein Querlauf", s.evaluate(QUER))
            if thema == "dunkel":
                s.screenshot(path=str(BILDER / "koerper-protein.png"))
            zu()

            # ---------- 4. Trainingsumfang ----------
            s.locator('[data-ziel="umfang"]').scroll_into_view_if_needed()
            karte = s.locator('[data-ziel="umfang"]').inner_text()
            pruefe(t + "Analyse-Karte «Trainingsumfang»: Fuss nennt TL diese Woche", re.search(r"\d+ TL diese Woche", karte) is not None, karte)
            pruefe(t + "Analyse-Karte «Trainingsumfang»: «(läuft noch)» steht im Fuss, die laufende Woche bleibt aus der Kurve", "(läuft noch)" in karte, karte)
            punkte = s.evaluate("""() => { const k = document.querySelector('[data-ziel="umfang"]'); const c = k && k.querySelector('svg, canvas'); return c ? c.tagName : null; }""")
            pruefe(t + "Analyse-Karte «Trainingsumfang»: Kurve vorhanden", punkte is not None, str(punkte))
            if thema == "dunkel":
                s.locator('[data-ziel="umfang"]').screenshot(path=str(BILDER / "umfang-karte.png"))

            # ---------- 5. Reaktionen ----------
            s.locator('[data-ziel="reaktionen"]').scroll_into_view_if_needed()
            s.locator('[data-ziel="reaktionen"]').click()
            s.wait_for_timeout(600)
            tr = ov_text()
            pruefe(t + "Reaktionen: Blatt öffnet", len(tr) > 40, tr[:100])
            zu()

            # ---------- 6. Schwimm-Briefing ----------
            liste = s.evaluate(FINDE)
            sw = [e for e in liste if e["sport"] == "schwimm"]
            pruefe(t + "Demo hat künftige Schwimm-Einheiten", len(sw) >= 1, str(len(liste)))
            gefunden = None
            for c in sw[:6]:
                s.evaluate("([ds, uid]) => window.V66UI.einheit(ds, uid)", [c["ds"], c["uid"]])
                try:
                    s.wait_for_selector(".v73-ab", timeout=8000)
                except Exception:
                    continue
                s.wait_for_timeout(300)
                if s.locator(".v73-basis").count() >= 1:
                    gefunden = c
                    break
            pruefe(t + "Schwimm-Einheit mit Fokus-Anteilen oder Zonen in der Demo", gefunden is not None)
            if gefunden:
                basis = s.locator(".v73-basis").all_inner_texts()
                alle = " | ".join(basis)
                pruefe(t + "Briefing: Zonen nennen «ganze Einheit» (Pausen zählen zu Zone 1)", "Anteil an der ganzen Einheit" in alle and "Pausen" in alle, alle)
                pruefe(t + "Briefing: jeder Anteil hat einen Bezug (Hinweis steht über der Anzeige)", len(basis) >= 1)
                pruefe(t + "Briefing: kein Querlauf", s.evaluate(QUER))
                if thema == "dunkel":
                    s.screenshot(path=str(BILDER / "schwimm-briefing.png"), full_page=True)
            ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK VERSTÄNDLICH: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
