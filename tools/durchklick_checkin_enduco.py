"""Durchklick-Test Check-in-Blätter im Massstab von enduco (V9.99.66, checkin-enduco-1.0, Etappe C «Analyse-Blätter wie enduco»):
Chrome headless gegen demo.html (iPhone-Format 393 × 852, erfundene Demo-Daten, dunkel und hell).

Aufruf im Repository: python3 -I tools/durchklick_checkin_enduco.py [Ordner für Bilder]
Geprüft wird:
 1. Nachrechnung ohne die Seitenlogik: aus den Check-in-Einträgen der Demo (Werte 1–7, Skala 7) rechnet das Skript die 14 Tage selbst: letzter Eintrag mit Summe (n/max, Normal ab Mittel < 4,5),
    je Wert das jüngste Tageswert (n/7, Erhöht ab 5), Punkte im grossen Verlauf, erhöhte Punkte, Achse mit 14 Tagen; vergleicht mit Übersicht und Wert-Blatt.
 2. Aufbau wie enduco (Bild 006): Titel 18, Symbol 32 ohne Kreis, Einleitung 14 px in Titelfarbe, Karte 199 hoch, Verlauf 90, Beschriftung 11 fett, Wertkarten 86 hoch mit 103 Teilung,
    n/7 und Summe 20 px; Lagen von Symbol, Titel, Einleitung, Karte, Beschriftung und erster Wertkarte (je ±3 px).
 3. Regler (Bild 007): Titel 18, Beschriftung 11 fett, Frage 12, Wert 17, Griff folgt dem Wert (--p), sieben Wörter, Tasten; Werte 2/5/3/7/1 setzen, speichern → Übersicht rechnet 18/35 Normal,
    5/7 und 7/7 Erhöht, «heute», «Bearbeiten»; Bearbeiten zeigt die gespeicherten Werte.
 4. Leerzustand (ohne Einträge): «Keine Daten» in Karte und Werten, keine Punkte, kein NaN/undefined, Wert-Blatt ebenso.
 5. Training-Status-Blatt ohne Einheiten: «Noch keine Daten», kein NaN. 6. hell, schmale Breite 360, keine Konsolenfehler. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading
from datetime import date, timedelta

from playwright.sync_api import sync_playwright

Z = 1.094   # V9.99.88 massstab-430-1.0: auf 430 Punkte Breite sind Analyse und Blätter mit zoom um 1,094 skaliert; Rechtecke (getBoundingClientRect) sind sichtbare Punkte, berechnete Schriftgrössen bleiben unskaliert
ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_checkin_enduco")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG
KEIN_MUELL = re.compile(r"NaN|undefined|Infinity|\[object")
SCHLUESSEL = ["schlaf", "muede", "muskel", "stress", "motivation"]
PFLICHT = ["schlaf", "muede", "muskel", "stress"]
ERHOEHT_AB = 5
MONAT = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"]


def tage14(bef, heute):
    """Die letzten 14 Tage, älteste zuerst: je Tag (Datum, Werte oder None, Summe oder None)."""
    nach = {b["date"]: b for b in bef}
    out = []
    for i in range(13, -1, -1):
        d = heute - timedelta(days=i)
        b = nach.get(d.isoformat())
        w = None
        if b and b.get("skala") == 7:
            w = {k: (b.get(k) if isinstance(b.get(k), int) and 1 <= b.get(k) <= 7 else None) for k in SCHLUESSEL}
            if any(w[k] is None for k in PFLICHT):
                w = None
        s = None
        if w:
            vs = [v for v in w.values() if v is not None]
            s = {"summe": sum(vs), "n": len(vs), "max": 7 * len(vs), "klasse": "erhoeht" if sum(vs) / len(vs) >= ERHOEHT_AB - 0.5 else "normal"}
        out.append((d, w, s))
    return out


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

        def neue_seite(farbe="dark", breite=430, hoehe=932):
            ctx = br.new_context(viewport={"width": breite, "height": hoehe}, color_scheme=farbe, service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=1)
            s = ctx.new_page()
            s.on("console", lambda m: konsole.append(m.text) if m.type == "error" and "ERR_FAILED" not in m.text and "Failed to load resource" not in m.text else None)
            s.on("pageerror", lambda e: konsole.append(f"Seitenfehler: {e}"))
            s.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
            s.goto(f"http://127.0.0.1:{port}/demo.html#heute")
            s.wait_for_selector("#leiste button", state="visible", timeout=20000)
            s.wait_for_timeout(900)
            s.evaluate("localStorage.removeItem('demo.sf.ci.aus'); localStorage.removeItem('sf.ci.aus')")
            return ctx, s

        def uebersicht(s):
            s.locator('[data-v6="checkin"]').click()
            s.wait_for_selector("#v59-ov .cu-karte", timeout=8000)
            s.wait_for_timeout(250)

        def lage(s, sel):
            return s.evaluate("""(sel) => { const e = document.querySelector(sel); if (!e) return null; const b = document.querySelector('#v59-ov .te-box').getBoundingClientRect(), r = e.getBoundingClientRect();
              return { top: r.top - b.top, h: r.height, mitte: r.top - b.top + r.height / 2, w: r.width }; }""", sel)

        ctx, s = neue_seite()
        daten = s.evaluate("""() => { const C = V5UI.C; return { heute: C.iso(C.today), bef: V5UI.befinden().map((b) => ({ date: b.date, skala: V59L.skalaVon(b), schlaf: b.schlaf, muede: b.muede, muskel: b.muskel, stress: b.stress, motivation: b.motivation })) }; }""")
        heute = date.fromisoformat(daten["heute"])
        T = tage14(daten["bef"], heute)
        mit = [t for t in T if t[2]]
        pruefe("Demo hat Check-ins in den letzten 14 Tagen", len(mit) >= 5, str(len(mit)))
        s.screenshot(path=str(BILDER / "home.png"))

        # ---------- 1. Übersicht nachrechnen ----------
        uebersicht(s)
        ov = s.locator("#v59-ov")
        letzter = mit[-1]
        soll_gross = f"{letzter[2]['summe']}/{letzter[2]['max']}"
        soll_wann = "heute" if letzter[0] == heute else f"vom {letzter[0].day}.{letzter[0].month}."
        karte = ov.locator(".cu-karte").first
        pruefe(f"Summe des letzten Eintrags {soll_gross}", karte.locator(".cu-gross").inner_text() == soll_gross, karte.locator(".cu-gross").inner_text())
        pruefe(f"Klasse der Summe ({letzter[2]['klasse']}) und «{soll_wann}»", karte.locator(f".cu-chip.{'normal' if letzter[2]['klasse'] == 'normal' else 'erhoeht'}").count() == 1 and soll_wann in karte.locator(".cu-wann").inner_text())
        pruefe(f"Verlauf: {len(mit)} Punkte, davon {sum(1 for t in mit if t[2]['klasse'] == 'erhoeht')} erhöht", karte.locator(".cu-plot .cu-d").count() == len(mit) and karte.locator(".cu-plot .cu-d.erhoeht").count() == sum(1 for t in mit if t[2]["klasse"] == "erhoeht"))
        achse = karte.locator(".cu-ax span")
        soll_achse = [str(t[0].day) for t in T]
        ist_achse = [re.match(r"\d+", achse.nth(i).inner_text()).group(0) for i in range(achse.count())]
        pruefe("Achse: die 14 Tage in der richtigen Reihenfolge", ist_achse == soll_achse, str(ist_achse))
        monate = [a.inner_text().split("\n")[-1] for a in [achse.nth(i) for i in range(achse.count())] if "\n" in a.inner_text()]
        soll_monate = [MONAT[t[0].month - 1] for i, t in enumerate(T) if i == 0 or t[0].day == 1]
        pruefe(f"Achse: Monatsnamen {soll_monate}", monate == soll_monate, str(monate))
        karten = ov.locator(".cu-wk")
        pruefe("fünf Wertkarten in der Reihenfolge Schlaf, Energie, Beine, Kopf, Motivation", karten.count() == 5 and [karten.nth(i).locator(".cu-wk-kopf").inner_text().strip().lower() for i in range(5)] == ["schlaf", "energie", "beine", "kopf", "motivation"])
        for i, k in enumerate(SCHLUESSEL):
            letzt = next(((t[0], t[1][k]) for t in reversed(T) if t[1] and t[1][k] is not None), None)
            n_tage = sum(1 for t in T if t[1] and t[1][k] is not None)
            kk = karten.nth(i)
            if letzt is None:
                pruefe(f"{k}: keine Daten", kk.locator(".cu-wk-n").inner_text() == "Keine Daten")
                continue
            kl = "erhoeht" if letzt[1] >= ERHOEHT_AB else "normal"
            pruefe(f"{k}: {letzt[1]}/7 {kl}, {n_tage} Punkte im kleinen Verlauf", kk.locator(".cu-wk-n").inner_text() == f"{letzt[1]}/7" and kk.locator(f".cu-chip.{kl}").count() == 1 and kk.locator(".cu-mini .cu-d").count() == n_tage,
                   f"{kk.locator('.cu-wk-n').inner_text()} / {kk.locator('.cu-mini .cu-d').count()}")
        s.screenshot(path=str(BILDER / "uebersicht-dunkel.png"))

        # ---------- 2. Aufbau wie enduco ----------
        m = s.evaluate("""() => { const q = (x) => document.querySelector('#v59-ov ' + x), cs = (x) => getComputedStyle(q(x)), px = (v) => parseFloat(v);
          return { titel: px(cs('.blatt-titel h2').fontSize), svgW: q('.blatt-titel > svg').getBoundingClientRect().width, svgBg: cs('.blatt-titel > svg').backgroundColor, intro: px(cs('.cu-intro').fontSize), introFarbe: cs('.cu-intro').color,
            titelFarbe: getComputedStyle(document.documentElement).getPropertyValue('--tx-titel').trim(), gross: px(cs('.cu-gross').fontSize), plot: q('.cu-plot').getBoundingClientRect().height, kopf: px(cs('.cu-ueb').fontSize), kopfW: cs('.cu-ueb').fontWeight,
            wk: [...document.querySelectorAll('#v59-ov .cu-wk')].map((e) => e.getBoundingClientRect()).map((r) => [r.top, r.height]), wkn: px(cs('.cu-wk-n').fontSize), chip: px(cs('.cu-chip').fontSize), ueber: document.querySelector('#v59-ov .te-box').scrollWidth - document.querySelector('#v59-ov .te-box').clientWidth }; }""")
        pruefe("Titel 18 px, Symbol 32 px ohne Kreis (Hintergrund durchsichtig)", m["titel"] == 18 and abs(m["svgW"] - 32 * Z) < 1 and m["svgBg"] in ("rgba(0, 0, 0, 0)", "transparent"), str(m["svgW"]) + m["svgBg"])
        pruefe("Einleitung 14 px; Summe und Werte 20 px; Beschriftung 11 px fett; Chip 11 px; Verlauf 90 px hoch", m["intro"] == 14 and m["gross"] == 20 and m["wkn"] == 20 and m["kopf"] == 11 and m["kopfW"] == "700" and m["chip"] == 11 and abs(m["plot"] - 90 * Z) < 1, str(m))
        pruefe("Einleitung in Titelfarbe (--tx-titel)", "".join(c for c in m["introFarbe"] if c.isdigit() or c == ",").split(",")[:3] == [str(int(m["titelFarbe"][i:i + 2], 16)) for i in (1, 3, 5)], f"{m['introFarbe']} / {m['titelFarbe']}")
        pruefe("fünf Wertkarten je 86 px hoch, Teilung 103", len(m["wk"]) == 5 and all(abs(h - 86 * Z) < 1.5 for _, h in m["wk"]) and all(abs((m["wk"][i + 1][0] - m["wk"][i][0]) - 103 * Z) < 1.5 for i in range(4)), str(m["wk"]))
        pruefe("kein Überlauf nach rechts", m["ueber"] <= 1, str(m["ueber"]))
        L = {n: lage(s, sel) for n, sel in (("icon", ".blatt-titel > svg"), ("titel", ".blatt-titel h2"), ("intro", ".cu-intro"), ("karte", ".cu-karte"), ("kopf", ".cu-ueb"), ("wk1", ".cu-wk"))}
        soll = {k: v * Z for k, v in {"icon": 68, "titel": 107, "karte": 247, "kopf": 466, "wk1": 489}.items()}
        pruefe("Lagen (±3 px) wie enduco 006: Symbol-Mitte 68, Titel-Mitte 107, Karte oben 247 (199 hoch), Beschriftung-Mitte 466, erste Wertkarte oben 489",
               abs(L["icon"]["mitte"] - soll["icon"]) <= 3 and abs(L["titel"]["mitte"] - soll["titel"]) <= 3 and abs(L["karte"]["top"] - soll["karte"]) <= 3 and abs(L["karte"]["h"] - 199 * Z) <= 3
               and abs(L["kopf"]["mitte"] - soll["kopf"]) <= 3 and abs(L["wk1"]["top"] - soll["wk1"]) <= 3, str({k: (round(v["top"]), round(v["h"])) for k, v in L.items()}))
        pruefe("Einleitung: erste Zeile in Höhe von enduco (Mitte 151 ±3)", abs(L["intro"]["top"] + 9.3 * Z - 151.5 * Z) <= 3, str(round(L["intro"]["top"])))

        # Wert-Blatt «Schlaf»
        ov.locator('[data-ciw="schlaf"]').click()
        s.wait_for_selector("#v59-ov .cu-ueber", timeout=5000)
        t_w = ov.inner_text()
        k_s = [t for t in reversed(T) if t[1] and t[1]["schlaf"] is not None][0]
        pruefe(f"Wert-Blatt Schlaf: {k_s[1]['schlaf']}/7, Verlauf mit {sum(1 for t in T if t[1] and t[1]['schlaf'] is not None)} Punkten, «Über Schlaf»", f"{k_s[1]['schlaf']}/7" in t_w and ov.locator(".cu-plot .cu-d").count() == sum(1 for t in T if t[1] and t[1]["schlaf"] is not None) and "über schlaf" in t_w.lower())
        mw = s.evaluate("""() => { const q = (x) => document.querySelector('#v59-ov ' + x), cs = (x) => getComputedStyle(q(x)); return [parseFloat(cs('.blatt-titel h2').fontSize), parseFloat(cs('.cu-gross').fontSize), parseFloat(cs('.cu-ueber .abschnitt').fontSize), cs('.cu-ueber .abschnitt').fontWeight]; }""")
        pruefe("Wert-Blatt: Titel 18, Zahl 20, «Über …» 11 fett", mw == [18, 20, 11, "700"], str(mw))
        s.screenshot(path=str(BILDER / "wert-dunkel.png"))
        ov.locator('[data-ci="uebersicht"]').click()
        s.wait_for_selector("#v59-ov .cu-wk", timeout=5000)

        # ---------- 3. Regler ----------
        ov.locator('[data-ci="blatt"]').click()
        s.wait_for_selector("#v59-ov .ci-range", timeout=8000)
        s.wait_for_timeout(200)
        r = s.evaluate("""() => { const q = (x) => document.querySelector('#v59-ov ' + x), cs = (x) => getComputedStyle(q(x)), px = (v) => parseFloat(v);
          return { titel: px(cs('.blatt-titel h2').fontSize), label: px(cs('.ci-r-frage .abschnitt').fontSize), labelW: cs('.ci-r-frage .abschnitt').fontWeight, frage: px(cs('.ci-r-frage .ci-text').fontSize), wert: px(cs('.ci-r-frage .ci-wert').fontSize),
            n: document.querySelectorAll('#v59-ov .ci-range').length, ueber: document.querySelector('#v59-ov .te-box').scrollWidth - document.querySelector('#v59-ov .te-box').clientWidth, start: [...document.querySelectorAll('#v59-ov .ci-range')].map((e) => e.value) }; }""")
        pruefe("Regler: Titel 18, Beschriftung 11 fett, Frage 12, Wert 17; fünf Regler in der Mitte (4)", r["titel"] == 18 and r["label"] == 11 and r["labelW"] == "700" and r["frage"] == 12 and r["wert"] == 17 and r["n"] == 5 and r["start"] == ["4"] * 5, str(r))
        pruefe("Regler: nichts läuft nach rechts über", r["ueber"] <= 1, str(r["ueber"]))
        woerter = []
        reg0 = ov.locator(".ci-range").first
        reg0.focus()
        s.keyboard.press("Home")
        for v in range(1, 8):
            if v > 1:
                s.keyboard.press("ArrowRight")
            # V9.99.101: warten, bis der Griff angekommen ist (--p läuft kurz nach; eine feste Wartezeit von 60 ms fing ihn mal mitten in der Bewegung)
            s.wait_for_function("(t) => { const r = document.querySelector('#v59-ov .ci-reg'); return !!r && Math.abs(parseFloat(r.style.getPropertyValue('--p')) - t) < 0.001; }", arg=(v - 1) / 6, timeout=3000)
            s.wait_for_timeout(60)
            wt = ov.locator(".ci-r-frage").first.locator(".ci-wert").inner_text()
            p = s.evaluate("() => { const r = document.querySelector('#v59-ov .ci-reg'), d = r.querySelector('.ci-dau').getBoundingClientRect(), b = r.getBoundingClientRect(); return [(d.left + d.width / 2 - b.left - 15) / (b.width - 30), parseFloat(r.style.getPropertyValue('--p'))]; }")
            woerter.append(wt)
            pruefe(f"Regler Schlaf auf {v}: Griff bei {(v - 1) / 6:.2f} der Spur (±0,03), --p stimmt, Wert «{wt}» = aria-valuetext", abs(p[0] - (v - 1) / 6) < 0.03 and abs(p[1] - (v - 1) / 6) < 0.001 and reg0.get_attribute("aria-valuetext") == wt and reg0.input_value() == str(v), f"{p} {wt}")
        pruefe("sieben verschiedene Wörter, Mitte «durchschnittlich»", len(set(woerter)) == 7 and woerter[3] == "durchschnittlich", str(woerter))
        s.screenshot(path=str(BILDER / "regler-dunkel.png"))
        ziel = [2, 5, 3, 7, 1]
        for i, v in enumerate(ziel):
            rg = ov.locator(".ci-range").nth(i)
            rg.focus()
            s.keyboard.press("Home")
            for _ in range(v - 1):
                s.keyboard.press("ArrowRight")
        pruefe("Werte 2/5/3/7/1 gesetzt", [ov.locator(".ci-range").nth(i).input_value() for i in range(5)] == [str(v) for v in ziel])
        ov.locator('[data-ci="weiter"]').click()
        s.wait_for_selector('#v59-ov [data-ci="speichern"]', timeout=5000)
        ov.locator('[data-ci="zurueck"]').click()
        s.wait_for_selector("#v59-ov .ci-range", timeout=5000)
        pruefe("Weiter und zurück: Werte bleiben", [ov.locator(".ci-range").nth(i).input_value() for i in range(5)] == [str(v) for v in ziel])
        ov.locator('[data-ci="weiter"]').click()
        s.wait_for_selector('#v59-ov [data-ci="speichern"]', timeout=5000)
        ov.locator('[data-ci="speichern"]').click()
        s.wait_for_function("document.querySelectorAll('.ci-range').length === 0", timeout=10000)
        s.wait_for_timeout(500)
        uebersicht(s)
        karte = ov.locator(".cu-karte").first
        summe = sum(ziel)
        pruefe(f"nach dem Speichern: Summe {summe}/35 Normal, «heute»", karte.locator(".cu-gross").inner_text() == f"{summe}/35" and karte.locator(".cu-chip.normal").count() == 1 and "heute" in karte.locator(".cu-wann").inner_text())
        karten = ov.locator(".cu-wk")
        ok = True
        for i, v in enumerate(ziel):
            ok = ok and karten.nth(i).locator(".cu-wk-n").inner_text() == f"{v}/7" and karten.nth(i).locator(f".cu-chip.{'erhoeht' if v >= ERHOEHT_AB else 'normal'}").count() == 1
        pruefe("nach dem Speichern: n/7 und Normal/Erhöht je Wert (2 normal, 5 erhöht, 3 normal, 7 erhöht, 1 normal)", ok, str([karten.nth(i).locator(".cu-wk-n").inner_text() for i in range(5)]))
        pruefe("nach dem Speichern: Knopf «Bearbeiten», ein Punkt mehr im Verlauf (heute)", "Bearbeiten" in ov.locator('[data-ci="blatt"]').inner_text() and karte.locator(".cu-plot .cu-d").count() == len(mit) + (0 if letzter[0] == heute else 1))
        s.screenshot(path=str(BILDER / "uebersicht-gespeichert.png"))
        ov.locator('[data-ci="blatt"]').click()
        s.wait_for_selector("#v59-ov .ci-range", timeout=8000)
        pruefe("Bearbeiten: Regler zeigen 2/5/3/7/1", [ov.locator(".ci-range").nth(i).input_value() for i in range(5)] == [str(v) for v in ziel])
        ctx.close()

        # ---------- 4. Leerzustand ----------
        ctx, s = neue_seite()
        s.evaluate("() => { V5UI.befinden = () => []; }")
        uebersicht(s)
        ov = s.locator("#v59-ov")
        t0 = ov.inner_text()
        karte = ov.locator(".cu-karte").first
        pruefe("leer: «Keine Daten» mit Hinweis, keine Punkte, vier Bänder, 14 Tage unten", karte.locator(".cu-gross").inner_text() == "Keine Daten" and "noch kein Check-in" in karte.inner_text() and karte.locator(".cu-plot .cu-d").count() == 0
               and karte.locator(".cu-band").count() == 4 and karte.locator(".cu-ax span").count() == 14)
        karten = ov.locator(".cu-wk")
        pruefe("leer: fünf Wertkarten mit «Keine Daten», ohne Chip und ohne Punkte", karten.count() == 5 and all(karten.nth(i).locator(".cu-wk-n").inner_text() == "Keine Daten" and karten.nth(i).locator(".cu-chip").count() == 0 and karten.nth(i).locator(".cu-mini .cu-d").count() == 0 for i in range(5)))
        pruefe("leer: Knopf «Check-in» (nicht «Bearbeiten»), kein NaN/undefined", "Check-in" in ov.locator('[data-ci="blatt"]').inner_text() and "Bearbeiten" not in ov.locator('[data-ci="blatt"]').inner_text() and not KEIN_MUELL.search(t0 + ov.inner_text()))
        ml = s.evaluate("() => { const b = document.querySelector('#v59-ov .te-box'); const k = document.querySelector('#v59-ov .cu-wk').getBoundingClientRect(); return [b.scrollWidth - b.clientWidth, k.height]; }")
        pruefe("leer: Karten behalten die Höhe 86, kein Überlauf", ml[0] <= 1 and abs(ml[1] - 86 * Z) < 1.5, str(ml))
        s.screenshot(path=str(BILDER / "leer-dunkel.png"))
        ov.locator('[data-ciw="schlaf"]').click()
        s.wait_for_selector("#v59-ov .cu-ueber", timeout=5000)
        tw = ov.inner_text()
        pruefe("leer: Wert-Blatt zeigt «Keine Daten» und «Über Schlaf», keine Punkte, kein NaN", "Keine Daten" in tw and "über schlaf" in tw.lower() and ov.locator(".cu-plot .cu-d").count() == 0 and not KEIN_MUELL.search(tw))
        ctx.close()

        # ---------- 4b. Leerzustand des Training-Status-Blatts (Analyse) ----------
        ctx, a = neue_seite()
        a.goto(f"http://127.0.0.1:{port}/demo.html#analyse")
        a.wait_for_selector("[data-an-sport]", timeout=15000)
        a.wait_for_timeout(600)
        a.evaluate("() => { V5UI.C.D.activities = []; }")
        kk = a.locator('[data-ziel="statusverlauf"]')
        kk.scroll_into_view_if_needed()
        kk.click()
        a.wait_for_selector("#v59-ov .sv-plot", timeout=8000)
        a.wait_for_timeout(300)
        ts = a.locator("#v59-ov").inner_text()
        pruefe("Status-Blatt ohne Einheiten: «Noch keine Daten», «noch keinen Wert», vier Stufen mit 0 Tagen, kein NaN",
               "Noch keine Daten" in ts and "noch keinen Wert" in ts and ts.count("0 Tage") == 4 and not KEIN_MUELL.search(ts), ts[:200])
        pruefe("Status-Blatt ohne Einheiten: Fläche gezeichnet, kein Überlauf", a.evaluate("() => { const b = document.querySelector('#v59-ov .te-box'); const p = document.querySelector('#v59-ov .sv-plot').getBoundingClientRect(); return b.scrollWidth - b.clientWidth <= 1 && p.height > 100; }"))
        ctx.close()

        # ---------- 5. hell und schmal ----------
        ctx, h = neue_seite(farbe="light")
        uebersicht(h)
        hf = h.evaluate("""() => { const c = (x) => getComputedStyle(document.querySelector('#v59-ov ' + x)).color; return [c('.cu-intro'), c('.cu-ueb'), c('.cu-wk-kopf')]; }""")
        pruefe("hell: Einleitung und Beschriftungen dunkel (Titelfarbe), nicht hellgrau", all(int(re.findall(r"\d+", f)[0]) < 60 for f in hf), str(hf))
        h.screenshot(path=str(BILDER / "uebersicht-hell.png"))
        h.locator('#v59-ov [data-ci="blatt"]').click()
        h.wait_for_selector("#v59-ov .ci-range", timeout=8000)
        h.screenshot(path=str(BILDER / "regler-hell.png"))
        ctx.close()
        ctx, n = neue_seite(breite=360, hoehe=740)
        uebersicht(n)
        u1 = n.evaluate("() => { const b = document.querySelector('#v59-ov .te-box'); return b.scrollWidth - b.clientWidth; }")
        n.locator('#v59-ov [data-ci="blatt"]').click()
        n.wait_for_selector("#v59-ov .ci-range", timeout=8000)
        u2 = n.evaluate("() => { const b = document.querySelector('#v59-ov .te-box'); return b.scrollWidth - b.clientWidth; }")
        pruefe("360 px breit: Übersicht und Regler laufen nicht über", u1 <= 1 and u2 <= 1, f"{u1} {u2}")
        n.screenshot(path=str(BILDER / "regler-360.png"))
        ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK CHECKIN-ENDUCO: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
