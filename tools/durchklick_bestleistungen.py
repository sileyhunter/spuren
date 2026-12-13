"""Durchklick-Test «Bestleistungen» als Blatt (V9.99.51, bestleistungen-blatt-1.0): Chrome headless gegen demo.html (iPhone-Format, erfundene Daten; Lauf-Bestzeiten und Leistungskurven werden eingeschleust).

Aufruf im Repository: python3 -I tools/durchklick_bestleistungen.py [Ordner für Bilder]
Geprüft wird: Analyse → «Bestleistungen» öffnet ein Blatt (Schalter Laufen | Rad); Laufen: drei Kennzahlzeilen, Zeilen «Alle Distanzen», «Offizielle Zeit eintragen», «Quelle und Methode»; Eintragen mit Prüfung
(unmögliche Zeit), Speichern → Zeile «offiziell … Resultat», Eintrag im Eingang; Rad: Schalter Draussen | Rolle, Leistungskurve mit Legende, Zeile je Dauer gegen eine unabhängige Nachrechnung, Fahrt antippen
öffnet die Einheit; ohne Daten Hinweis statt Kurve; «Alle Details ansehen» führt zur bisherigen Karte; nichts läuft über den Rand; kein NaN; helle Ansicht. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_bestleistungen")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG
CHART = eval(re.search(r"^CHART = (.*)$", (ROOT / "tools" / "durchklick_erholung.py").read_text(), re.M).group(1))   # Attrappe für Chart.js (Netz gesperrt)
KEIN_MUELL = re.compile(r"NaN|undefined|Infinity|\[object")



EINSCHLEUSEN = """() => {
  const C = V5UI.C, D = C.D, heute = C.iso(C.today);
  const tag = (n) => new Date(Date.UTC(+heute.slice(0, 4), +heute.slice(5, 7) - 1, +heute.slice(8, 10)) + n * 864e5).toISOString().slice(0, 10);
  const laeufe = D.activities.filter((a) => a.sport === "lauf"), act = (i) => (laeufe[i] || {}).id || null;
  D.bestleistungen = { v: "best-1.0", erstellt: heute, quelle: "Aufzeichnungen (erfunden)", lauf: [
    { dist: 400, label: "400 m", s: 84, date: tag(-30), act: act(0), name: "Testlauf A" }, { dist: 1000, label: "1 km", s: 231, date: tag(-30), act: act(0), name: "Testlauf A" },
    { dist: 5000, label: "5 km", s: 1262, date: tag(-60), act: act(1), name: "Testlauf B" }, { dist: 10000, label: "10 km", s: 2650, date: tag(-60), act: act(1), name: "Testlauf B" },
    { dist: 21097.5, label: "Halbmarathon", s: 5910, date: tag(-90), act: act(2), name: "Testlauf C" }, { dist: 42195, label: "Marathon", s: 12980, date: tag(-400), act: null, name: "Testlauf D" }],
    lauf_12m: [{ dist: 10000, label: "10 km", s: 2701, date: tag(-60) }, { dist: 5000, label: "5 km", s: 1265, date: tag(-60) }] };
  const basis = { 5: 900, 15: 700, 30: 560, 60: 420, 300: 320, 600: 290, 1200: 265, 3600: 235, 7200: 215 };
  D.activities.filter((a) => a.sport === "rad").forEach((a, i) => { a.pdc = {}; for (const k in basis) a.pdc[k] = basis[k] - (i % 9) * 5; });
  return { rad: D.activities.filter((a) => a.sport === "rad").length };
}"""

ERWARTUNG = """(sys) => {
  const C = V5UI.C, heute = C.iso(C.today);
  const tag = (n) => new Date(Date.UTC(+heute.slice(0, 4), +heute.slice(5, 7) - 1, +heute.slice(8, 10)) + n * 864e5).toISOString().slice(0, 10);
  const ok = (a) => { const s = FK.bikeSys(a); return sys === "draussen" ? (s === "rennrad" || s === "mtb") : s === "indoor"; };
  const von12 = tag(-365), von8 = tag(-56), out = [];
  for (const k of [5, 15, 30, 60, 300, 600, 1200, 3600, 7200]) {
    let b12 = null, b8 = null, id = null;
    for (const a of C.D.activities) {
      if (!a.pdc || !ok(a) || typeof a.pdc[k] !== "number") continue;
      if (a.date >= von12 && (b12 === null || a.pdc[k] > b12)) { b12 = a.pdc[k]; id = a.id; }
      if (a.date >= von8 && (b8 === null || a.pdc[k] > b8)) b8 = a.pdc[k];
    }
    if (b12 !== null) out.push({ k, b12, b8, id });
  }
  return out;
}"""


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

        def seite_oeffnen(ctx):
            s = ctx.new_page()
            s.on("console", lambda m: konsole.append(m.text) if m.type == "error" and "ERR_FAILED" not in m.text and "Failed to load resource" not in m.text else None)
            s.on("pageerror", lambda e: konsole.append(f"Seitenfehler: {e}"))

            def fremd(route):
                u = route.request.url
                if u.endswith("maplibre-gl.js"):
                    route.fulfill(status=200, content_type="application/javascript", body=ATTRAPPE)
                elif u.endswith("maplibre-gl.css"):
                    route.fulfill(status=200, content_type="text/css", body="")
                elif u.endswith("chart.umd.min.js"):
                    route.fulfill(status=200, content_type="application/javascript", body=CHART)
                elif "wmts.geo.admin.ch" in u:
                    route.fulfill(status=200, content_type="image/png", body=PNG)
                else:
                    route.abort()

            s.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
            s.goto(f"http://127.0.0.1:{port}/demo.html#analyse")
            s.wait_for_selector("[data-an-sport]", timeout=15000)
            s.wait_for_timeout(600)
            return s

        def warte_art(s, a):
            s.wait_for_selector(f'#v59-ov[data-art="{a}"]', timeout=6000)
            s.wait_for_timeout(150)

        def text(s):
            return re.sub(r"\s+", " ", s.locator("#v59-ov").inner_text())

        def sauber(s, name):
            t = text(s)
            pruefe(f"{name}: kein NaN oder undefined", not KEIN_MUELL.search(t), t[:160])
            w = s.evaluate("() => { const e = document.querySelector('#v59-ov .td-wrap'); return e ? [e.scrollWidth, e.clientWidth] : [0, 0]; }")
            pruefe(f"{name}: nichts läuft über den Rand", w[0] <= w[1] + 1, str(w))

        def zurueck(s, ziel):
            s.locator("#v59-ov .btn-zurueck").click()
            warte_art(s, ziel)

        def wahl(s, k):
            """Sportart über den Knopf neben dem Titel: Blatt öffnen, Zeile wählen, Blatt schliesst (V9.99.13)."""
            s.locator("[data-an-sport]").click()
            s.wait_for_selector("[data-sv-w]", timeout=8000)
            s.locator(f"[data-sv-w='{k}']").click()
            s.wait_for_function("document.querySelectorAll('[data-sv-w]').length === 0", timeout=8000)
            s.wait_for_timeout(300)

        def oeffnen(s):
            s.locator('[data-ziel="leistung#bests-card"]').scroll_into_view_if_needed()
            s.locator('[data-ziel="leistung#bests-card"]').click()
            warte_art(s, "bl-haupt")

        ctx = br.new_context(viewport={"width": 430, "height": 932}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2)
        s = seite_oeffnen(ctx)

        # ---- ohne Daten: Rad zeigt einen Hinweis, Laufen den Leertext
        pruefe("Analyse: Zeile «Bestleistungen»", s.locator('[data-ziel="leistung#bests-card"]').count() == 1)
        s.evaluate("() => { const D = V5UI.C.D; D.bestleistungen = null; D.activities.forEach((a) => { delete a.pdc; }); }")
        oeffnen(s)
        ov = s.locator("#v59-ov")
        pruefe("Ohne Daten: Titel «Bestleistungen»", ov.locator("h2").inner_text().strip() == "Bestleistungen")
        pruefe("Ohne Daten: Start auf Rad, Hinweis statt Kurve", "Keine Leistungsdaten" in text(s) and ov.locator(".bl-svg").count() == 0, text(s)[:200])
        ov.locator('[data-bl-tab="lauf"]').click()
        s.wait_for_timeout(150)
        pruefe("Ohne Daten: Laufen zeigt «Noch keine Lauf-Bestzeiten»", "Noch keine Lauf-Bestzeiten" in text(s))
        sauber(s, "Ohne Daten")
        s.locator("#v59-ov .btn-zurueck").click()
        s.wait_for_timeout(200)

        # ---- mit Daten
        info = s.evaluate(EINSCHLEUSEN)
        pruefe("Daten: Demo hat Radfahrten", info["rad"] >= 3, str(info))
        s.evaluate("() => { V5UI.C.D.activities.filter((a) => a.sport === 'rad').forEach((a, i) => { if (i % 3 === 0) a.indoor = true; }); }")
        oeffnen(s)
        s.wait_for_timeout(300)
        ov = s.locator("#v59-ov")
        s.screenshot(path=str(BILDER / "laufen.png"))
        pruefe("Laufen: Start auf Laufen (Daten da)", ov.locator('[data-bl-tab="lauf"]').get_attribute("aria-pressed") == "true")
        zeilen = ov.locator(".bl-z")
        namen = [zeilen.nth(i).locator(".td-kn").inner_text().strip() for i in range(zeilen.count())]
        pruefe("Laufen: drei Zeilen 10 km, Halbmarathon, Marathon", namen == ["10 km", "Halbmarathon", "Marathon"], str(namen))
        werte = [zeilen.nth(i).locator(".td-kw b").inner_text().strip() for i in range(zeilen.count())]
        pruefe("Laufen: Zeiten 44:10, 1:38:30, 3:36:20", werte == ["44:10", "1:38:30", "3:36:20"], str(werte))
        pruefe("Laufen: Zeile mit Lauf öffnet die Einheit (data-ex), Marathon ohne Lauf nicht", ov.locator("button.bl-z[data-ex]").count() == 2)
        pruefe("Laufen: Chip «aus den Aufzeichnungen geschätzt»", "aus den Aufzeichnungen geschätzt" in text(s))
        pruefe("Laufen: drei Zeilen mit ›", all(ov.locator(f'[data-bl-u="{k}"]').count() == 1 for k in ("alle", "eintragen", "quelle")))
        pruefe("Laufen: «Alle Details ansehen»", ov.locator(".td-detail").count() == 1)
        sauber(s, "Laufen")

        # ---- Alle Distanzen
        ov.locator('[data-bl-u="alle"]').click()
        warte_art(s, "bl-alle")
        t = text(s)
        pruefe("Alle Distanzen: sechs Zeilen mit 12-Monats-Wert", s.locator("#v59-ov .bl-z").count() == 6 and "letzte 12 Monate 45:01" in t and "letzte 12 Monate 21:05" in t, t[:300])
        pruefe("Alle Distanzen: Distanz ohne 12-Monats-Zeit zeigt Strich", "letzte 12 Monate –" in t)
        sauber(s, "Alle Distanzen")
        zurueck(s, "bl-haupt")

        # ---- Quelle
        s.locator('#v59-ov [data-bl-u="quelle"]').click()
        warte_art(s, "bl-quelle")
        t = text(s)
        pruefe("Quelle: Name der Quelle, GPS, Nettozeit", "Aufzeichnungen (erfunden)" in t and "GPS-Sprünge" in t and "Nettozeit" in t, t[:300])
        sauber(s, "Quelle")
        zurueck(s, "bl-haupt")

        # ---- Offizielle Zeit eintragen
        s.locator('#v59-ov [data-bl-u="eintragen"]').click()
        warte_art(s, "bl-eintragen")
        s.screenshot(path=str(BILDER / "eintragen.png"))
        pruefe("Eintragen: Distanz-Chips (sechs), Halbmarathon gewählt", s.locator("#v59-ov [data-bl-dist]").count() == 6 and s.locator('#v59-ov [data-bl-dist="Halbmarathon"]').get_attribute("aria-pressed") == "true")
        pruefe("Eintragen: grosses Zeitfeld und Pille «Speichern ✓»", s.locator('#v59-ov input[name="zeit"]').count() == 1 and s.locator("#v59-ov [data-bl-speichern]").inner_text().strip() == "Speichern ✓")
        sauber(s, "Eintragen")
        s.fill('#v59-ov input[name="zeit"]', "1:75:00")
        s.locator("#v59-ov [data-bl-speichern]").click()
        s.wait_for_timeout(250)
        pruefe("Eintragen: unmögliche Zeit gibt Fehler und speichert nicht", s.locator("#v59-ov [data-bl-fehler]").is_visible() and s.locator("#v59-ov").get_attribute("data-art") == "bl-eintragen")
        s.locator('#v59-ov [data-bl-dist="10 km"]').click()
        s.wait_for_timeout(200)
        pruefe("Eintragen: Distanzwechsel behält die Eingabe", s.locator('#v59-ov input[name="zeit"]').input_value() == "1:75:00" and s.locator('#v59-ov [data-bl-dist="10 km"]').get_attribute("aria-pressed") == "true")
        s.fill('#v59-ov input[name="zeit"]', "43:58")
        s.fill('#v59-ov input[name="anlass"]', "Testlauf Frühling")
        s.locator("#v59-ov [data-bl-speichern]").click()
        warte_art(s, "bl-haupt")
        t = text(s)
        pruefe("Gespeichert: Meldung im Hauptblatt", "Offizielle Zeit für 10 km gespeichert: 43:58" in t, t[:200])
        pruefe("Gespeichert: Zeile 10 km zeigt «offiziell 43:58 · Testlauf Frühling» mit Chip Resultat", re.search(r"offiziell\s+43:58\s+·\s+Testlauf Frühling", t) is not None and "Resultat" in t, t[:400])
        pruefe("Gespeichert: Zeit aus der Aufzeichnung bleibt unverändert", "44:10" in t)
        eingang = s.evaluate("() => JSON.stringify(V5UI.merged('pb_offiziell', 'pb').filter((p) => p.dist === '10 km' || p.dist === 10000))")
        pruefe("Gespeichert: Eintrag im Speicher dieses Geräts", "43" in eingang or "2638" in eingang, eingang[:200])
        sauber(s, "Nach Speichern")

        # ---- Rad
        ov = s.locator("#v59-ov")
        ov.locator('[data-bl-tab="rad"]').click()
        s.wait_for_timeout(300)
        s.screenshot(path=str(BILDER / "rad-draussen.png"))
        pruefe("Rad: Schalter Draussen | Rolle, Draussen gewählt", s.locator('#v59-ov [data-bl-sys="draussen"]').get_attribute("aria-pressed") == "true")
        pruefe("Rad: Leistungskurve (SVG) mit Legende und mindestens zwei Linien", s.locator("#v59-ov .bl-svg").count() == 1 and s.locator("#v59-ov .bl-svg .ag-l").count() >= 2 and s.locator("#v59-ov .bl-leg").count() >= 2)
        pruefe("Rad: Achse mit Dauern 5 s … 2 h", all(k in s.locator("#v59-ov .bl-svg").text_content() for k in ("5 s", "1 min", "5 min", "20 min", "1 h", "2 h")), s.locator("#v59-ov .bl-svg").text_content()[:120])
        for system in ("draussen", "indoor"):
            if system == "indoor":
                s.locator('#v59-ov [data-bl-sys="indoor"]').click()
                s.wait_for_timeout(300)
                s.screenshot(path=str(BILDER / "rad-rolle.png"))
            erw = s.evaluate(ERWARTUNG, system)
            zl = s.locator("#v59-ov .bl-z")
            pruefe(f"Rad {system}: Anzahl Zeilen gleich Nachrechnung", zl.count() == len(erw) and len(erw) >= 3, f"{zl.count()} vs {len(erw)}")
            ok = True
            for i, e in enumerate(erw[:zl.count()]):
                w = int(re.sub(r"\D", "", zl.nth(i).locator(".td-kw b").inner_text()) or 0)
                sub = zl.nth(i).locator(".td-pw").inner_text()
                if w != e["b12"]:
                    ok = False
                if e["b8"] is None and "keine Fahrt" not in sub:
                    ok = False
                if e["b8"] is not None and f"{e['b8']} W" not in sub:
                    ok = False
                if e["b8"] is not None and f"{round(e['b8'] / e['b12'] * 100)} %" not in sub:
                    ok = False
            pruefe(f"Rad {system}: Bestwerte und Vergleich 8 Wochen stimmen mit der Nachrechnung", ok, str([(zl.nth(i).locator('.td-kw b').inner_text(), zl.nth(i).locator('.td-pw').inner_text()) for i in range(min(3, zl.count()))]))
            sauber(s, f"Rad {system}")
        pruefe("Rad: Zeile öffnet die Fahrt (data-ex)", s.locator("#v59-ov button.bl-z[data-ex]").count() >= 3)
        s.locator('#v59-ov [data-bl-u="rechnung"]').click()
        warte_art(s, "bl-rechnung")
        pruefe("Rechnung: erklärt Systeme und «keine Fahrt»", "nie gemischt" in text(s) and "keine Fahrt" in text(s))
        zurueck(s, "bl-haupt")
        pruefe("Zurück: Rad und Rolle bleiben gewählt", s.locator('#v59-ov [data-bl-tab="rad"]').get_attribute("aria-pressed") == "true" and s.locator('#v59-ov [data-bl-sys="indoor"]').get_attribute("aria-pressed") == "true")

        # ---- Fahrt öffnen
        s.locator("#v59-ov button.bl-z[data-ex]").first.click()
        s.wait_for_selector("#ex-h", timeout=6000)
        pruefe("Fahrt: Antippen öffnet die Einheit", s.locator("#ex-h").inner_text().strip() != "")
        s.screenshot(path=str(BILDER / "fahrt.png"))
        s.locator("#ex-close").click()
        s.wait_for_timeout(300)
        pruefe("Fahrt: Blatt nach dem Schliessen weiter offen (Rad, Rolle)", s.locator("#v59-ov").get_attribute("data-art") == "bl-haupt" and s.locator('#v59-ov [data-bl-sys="indoor"]').get_attribute("aria-pressed") == "true")

        # ---- Alle Details ansehen
        s2 = seite_oeffnen(ctx)
        s2.evaluate(EINSCHLEUSEN)
        oeffnen(s2)
        s2.locator("#v59-ov .td-detail").click()
        s2.wait_for_timeout(500)
        pruefe("Alle Details: bisherige Karte «Bestleistungen» ist sichtbar", s2.locator("#bests-card").count() == 1 and s2.locator("#bests-card").is_visible())
        s2.screenshot(path=str(BILDER / "alte-karte.png"))

        # ---- Sportfilter der Analyse wählt die Sportart
        s3 = seite_oeffnen(ctx)
        s3.evaluate(EINSCHLEUSEN)
        wahl(s3, "rad")
        oeffnen(s3)
        pruefe("Filter Rad: Blatt startet auf Rad", s3.locator('#v59-ov [data-bl-tab="rad"]').get_attribute("aria-pressed") == "true")
        s3.locator("#v59-ov .btn-zurueck").click()
        s3.wait_for_timeout(200)
        wahl(s3, "lauf")
        oeffnen(s3)
        pruefe("Filter Laufen: Blatt startet auf Laufen", s3.locator('#v59-ov [data-bl-tab="lauf"]').get_attribute("aria-pressed") == "true")

        # ---- helle Ansicht
        ctx2 = br.new_context(viewport={"width": 430, "height": 932}, color_scheme="light", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2)
        h = seite_oeffnen(ctx2)
        h.evaluate(EINSCHLEUSEN)
        oeffnen(h)
        h.wait_for_timeout(300)
        h.screenshot(path=str(BILDER / "laufen-hell.png"))
        sauber(h, "Hell: Laufen")
        h.locator('#v59-ov [data-bl-tab="rad"]').click()
        h.wait_for_timeout(300)
        h.screenshot(path=str(BILDER / "rad-hell.png"))
        sauber(h, "Hell: Rad")
        br.close()

    pruefe("Konsole: keine Fehler", not konsole, "; ".join(konsole[:3]))
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
