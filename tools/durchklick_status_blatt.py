"""Durchklick-Test Blatt «Training Status» im Massstab von enduco (V9.99.57, status-blatt-enduco-1.0, Etappe A «Analyse-Blätter wie enduco»):
Chrome headless gegen demo.html (iPhone-Format 393, erfundene Demo-Daten, dunkel und hell).

Aufruf im Repository: python3 -I tools/durchklick_status_blatt.py [Ordner für Bilder]
Geprüft wird:
 1. Nachrechnung ohne die Seitenlogik: aus den Einheiten der Demo (Datum, TSS, Sportart) rechnet das Skript Fitness (42 Tage) und Ermüdung (7 Tage) als exponentielle
    Glättung über Kalendertage selbst, rundet wie die Anzeige, bildet Status = Ermüdung ÷ Fitness (zwei Stellen, ab Fitness 1) und die Stufe; verglichen werden für alle vier
    Sportauswahlen × 1M/3M/6M/1J: «von N Tagen mit Wert», Tage je Zustand (genau), Prozente (Summe 100, je Zeile höchstens 1 vom genauen Wert entfernt) und der Kopf
    (Status, Ermüdung, Fitness zu Tagesbeginn); dazu drei Tage per Pfeiltaste und ein Tag per Ziehen.
 2. Aufbau wie enduco: Kopfstreifen (--sv-kopfh gesetzt und gleich der gemessenen Höhe, Verlauf am Blatt), Titel 18 px, Umschalter und Pfeile in den Sollmassen, Pille 50 px,
    Erklärung mit vier Stufen (Name, Bereich, Satz, Farbe), Fuss «bis gestern …», Sportwahl mit vier Zeilen und Tippflächen ab 44 px, nichts läuft über den Rand.
 3. Bedienung: ‹ › Zeiträume, Umschalter, Ziehen/Zurücksetzen/Esc, Sportwahl hin und zurück, ‹ schliesst; Ziehen am Griff (Finger und Maus): weit = schliesst, kurz und langsam =
    federt zurück, aus der Mitte oder bei gescrolltem Inhalt = nichts; auch das Blatt «Trainingsdaten» schliesst so; «Optionen für heute» → Status → ‹.
 4. Variablen: --tx-titel / --pille / --nav-aus im dunklen und hellen Zustand mit den richtigen Werten (Fehler vor V9.99.57: helle Werte standen im dunklen Block).
 5. helle Ansicht; keine Konsolenfehler. Fehler: Exit-Code 1."""
import importlib.util
import math
import pathlib
import re
import socketserver
import sys
import threading
from datetime import date, timedelta

from playwright.sync_api import sync_playwright

Z = 1.094   # V9.99.88 massstab-430-1.0: Analyse und Blätter sind mit zoom um 1,094 skaliert; Rechtecke (getBoundingClientRect) sind sichtbare Punkte, berechnete Schriftgrössen bleiben unskaliert
ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_status_blatt")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG
KEIN_MUELL = re.compile(r"NaN|undefined|Infinity|\[object")
MONATE = {"Januar": 1, "Februar": 2, "März": 3, "April": 4, "Mai": 5, "Juni": 6, "Juli": 7, "August": 8, "September": 9, "Oktober": 10, "November": 11, "Dezember": 12}
ZEITRAEUME = [("1M", 30), ("3M", 91), ("6M", 182), ("1J", 365)]
STUFEN = [(0.8, "wenig"), (1.3, "ueblich"), (1.5, "hoch"), (math.inf, "sehr")]


def js_runden(x):
    """Math.round aus JavaScript (halbe Zahlen nach oben), nicht das Banker-Runden von Python."""
    return math.floor(x + 0.5)


def stufe_von(w):
    for grenze, k in STUFEN:
        if w < grenze:
            return k
    return STUFEN[-1][1]


def nachrechnen(einheiten, heute, tage, sport):
    """Reihe der letzten `tage` Tage bis gestern: [(datum, fitness, ermuedung, status|None, stufe|None)]. Unabhängig von js/status-verlauf.js nach dessen veröffentlichter Regel:
    Tageslast = Summe TSS der Einheiten (der Sportart oder aller), Glättung ab dem Tag der ersten Einheit überhaupt, 42 und 7 Tage, Anzeige gerundet, Status ab Fitness 1."""
    if not einheiten:
        return []
    last = {}
    for e in einheiten:
        if sport and e["sport"] != sport:
            continue
        last[e["date"]] = last.get(e["date"], 0) + (e["tss"] or 0)
    erste = min(date.fromisoformat(e["date"]) for e in einheiten)
    gestern = date.fromisoformat(heute) - timedelta(days=1)
    von = gestern - timedelta(days=tage - 1)
    ctl = atl = 0.0
    tag, werte = erste, {}
    while tag <= gestern:
        l = last.get(tag.isoformat(), 0)
        ctl += (l - ctl) / 42
        atl += (l - atl) / 7
        werte[tag] = (js_runden(ctl), js_runden(atl))
        tag += timedelta(days=1)
    out = []
    tag = von
    while tag <= gestern:
        if tag in werte:
            f, a = werte[tag]
            w = js_runden(a / f * 100) / 100 if f >= 1 else None
            out.append((tag, f, a, w, stufe_von(w) if w is not None else None))
        else:
            out.append((tag, None, None, None, None))
        tag += timedelta(days=1)
    return out


def komma2(x):
    return f"{x:.2f}".replace(".", ",")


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

        def neue_seite(ctx, ziel="#analyse", farbe=None):
            s = ctx.new_page()
            if farbe:
                s.emulate_media(color_scheme=farbe)
            s.on("console", lambda m: konsole.append(m.text) if m.type == "error" and "ERR_FAILED" not in m.text and "Failed to load resource" not in m.text else None)
            s.on("pageerror", lambda e: konsole.append(f"Seitenfehler: {e}"))
            s.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
            s.goto(f"http://127.0.0.1:{port}/demo.html{ziel}")
            s.wait_for_selector("[data-an-sport]", timeout=15000)
            s.wait_for_timeout(600)
            return s

        def oeffnen(s):
            k = s.locator('[data-ziel="statusverlauf"]')
            k.scroll_into_view_if_needed()
            k.click()
            s.wait_for_selector("#v59-ov .sv-plot", timeout=8000)
            s.wait_for_timeout(250)

        def sportwahl(s, k):
            s.locator('#v59-ov [data-sv="sport"]').click()
            s.wait_for_selector("#v59-ov .sv-sw-liste", timeout=5000)
            s.locator(f'#v59-ov [data-sv-w="{k}"]').click()
            s.wait_for_selector("#v59-ov .sv-plot", timeout=5000)
            s.wait_for_timeout(150)

        ctx = br.new_context(viewport={"width": 430, "height": 932}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2, has_touch=True)
        s = neue_seite(ctx)
        daten = s.evaluate("() => { const C = V5UI.C; return { heute: C.iso(C.today), einheiten: C.D.activities.filter((a) => a.date).map((a) => ({ date: a.date, tss: a.tss || 0, sport: a.sport })) }; }")
        heute, einheiten = daten["heute"], daten["einheiten"]
        pruefe("Demo hat Einheiten für die Nachrechnung", len(einheiten) > 50 and {e["sport"] for e in einheiten} >= {"rad", "lauf"}, str(len(einheiten)))
        s.screenshot(path=str(BILDER / "analyse-dunkel.png"))
        oeffnen(s)
        ov = s.locator("#v59-ov")

        # ---------- 2. Aufbau wie enduco ----------
        mass = s.evaluate("""() => {
          const q = (x) => document.querySelector(x), cs = (x) => getComputedStyle(q(x)), px = (v) => parseFloat(v);
          const box = q('#v59-ov .te-box'), nav = q('#v59-ov .sv-nav'), b = box.getBoundingClientRect(), n = nav.getBoundingClientRect();
          return { titel: px(cs('#v59-ov .blatt-titel h2').fontSize), zrH: q('#v59-ov .sv-zr button').getBoundingClientRect().height, pfeilH: q('#v59-ov .sv-pfeil').getBoundingClientRect().height,
            pfeilB: q('#v59-ov .sv-pfeil').getBoundingClientRect().width, wert: px(cs('#v59-ov .sv-wert').fontSize), plot: q('#v59-ov .sv-plot').getBoundingClientRect().height,
            pille: q('#v59-ov [data-sv="sport"]').getBoundingClientRect().height, kopfh: box.style.getPropertyValue('--sv-kopfh'), erwartet: Math.round(n.bottom - b.top + box.scrollTop + 10),
            hg: getComputedStyle(box).backgroundImage, ueber: box.scrollWidth - box.clientWidth, zeile: q('#v59-ov .sv-zeile').getBoundingClientRect().height };
        }""")
        pruefe("Titel 18 px", mass["titel"] == 18, str(mass["titel"]))
        pruefe("Umschalter 1M/3M/6M/1J: Knopf 26 px (im Rahmen 30), Massstab ×1,094", abs(mass["zrH"] - 26 * Z) < 1, str(mass["zrH"]))
        pruefe("Pfeile ‹ › 32 × 32 px (Massstab ×1,094)", abs(mass["pfeilH"] - 32 * Z) < 1 and abs(mass["pfeilB"] - 32 * Z) < 1, f"{mass['pfeilB']}×{mass['pfeilH']}")
        pruefe("Kennzahl 20 px, Diagramm 210 px hoch, Pille 50 px (Massstab ×1,094)", mass["wert"] == 20 and abs(mass["plot"] - 210 * Z) < 1 and abs(mass["pille"] - 50 * Z) < 1, str(mass))
        pruefe("Kopfstreifen: --sv-kopfh gesetzt und gleich der gemessenen Höhe (±1 px), Verlauf am Blatt", mass["kopfh"].endswith("px") and abs(int(mass["kopfh"][:-2]) - mass["erwartet"]) <= 1 and "linear-gradient" in mass["hg"], f"{mass['kopfh']} / {mass['erwartet']}")
        pruefe("Streifenhöhe plausibel (Titel, Umschalter, Pfeile, Datum: 100 bis 220 px)", 100 <= mass["erwartet"] <= 220, str(mass["erwartet"]))
        pruefe("Liste: Zeile höchstens 40 px hoch (enduco-Dichte)", mass["zeile"] <= 40, str(mass["zeile"]))
        pruefe("Blatt läuft nicht über den Rand", mass["ueber"] <= 1, str(mass["ueber"]))
        s.screenshot(path=str(BILDER / "blatt-oben-dunkel.png"))

        # Erklärung mit vier Stufen
        ov.locator(".sv-erkl").scroll_into_view_if_needed()
        s.wait_for_timeout(150)
        stufen = s.evaluate("""() => [...document.querySelectorAll('#v59-ov .sv-st')].map((li) => ({ name: li.querySelector('.sv-st-k b').innerText, bereich: li.querySelector('.sv-st-g').innerText,
          satz: li.querySelector('p').innerText, farbe: getComputedStyle(li.querySelector('.sv-punkt')).backgroundColor }))""")
        pruefe("Erklärung: vier Stufen mit Name, Bereich, Satz", len(stufen) == 4 and all(x["name"] and x["satz"] and len(x["satz"]) > 30 for x in stufen), str(stufen)[:200])
        pruefe("Bereiche «unter 0,8», «0,8–1,3», «1,3–1,5», «über 1,5»", [x["bereich"] for x in stufen] == ["unter 0,8", "0,8–1,3", "1,3–1,5", "über 1,5"], str([x["bereich"] for x in stufen]))
        pruefe("vier verschiedene Farben der Punkte", len({x["farbe"] for x in stufen}) == 4, str([x["farbe"] for x in stufen]))
        fuss = ov.locator(".sv-erkl .sv-fuss").inner_text()
        pruefe("Fuss: «Tagen mit Wert», «bis gestern», Versionsname", "Tagen mit Wert" in fuss and "bis gestern" in fuss and "status-verlauf" in fuss, fuss)
        pruefe("Erklärung ohne NaN und undefined", not KEIN_MUELL.search(ov.locator(".sv-erkl").inner_text()))
        s.screenshot(path=str(BILDER / "blatt-unten-dunkel.png"))
        ov.locator(".te-box").evaluate("e => { e.scrollTop = 0; }")
        s.wait_for_timeout(100)

        # ---------- 1. Nachrechnung ----------
        def lesen():
            t = re.sub(r"\s+", " ", ov.locator(".sv-fuss").inner_text()) if ov.locator(".sv-fuss").count() else ""
            tage = [int(x) for x in re.findall(r"(\d+) Tag", " ".join(ov.locator(".sv-tage").all_inner_texts()))]
            pct = [int(x) for x in re.findall(r"(\d+) %", " ".join(ov.locator(".sv-pct").all_inner_texts()))]
            kopf = re.sub(r"\s+", " ", ov.locator(".sv-kopf").inner_text())
            wert = re.search(r"(\d,\d\d)\s*$", ov.locator(".sv-kz").inner_text().strip().replace("\n", " "))
            erm = re.search(r"Ermüdung \(7 Tage\)\s+(\d+) TL", kopf)
            fit = re.search(r"Fitness \(42 Tage\)\s+(\d+) TL", kopf)
            n = re.search(r"von (\d+) Tagen mit Wert", t)
            return {"n": int(n.group(1)) if n else 0, "tage": tage, "pct": pct, "wert": wert.group(1) if wert else None, "erm": int(erm.group(1)) if erm else None, "fit": int(fit.group(1)) if fit else None, "kopf": kopf}

        gewaehlt = ""
        for sp, name in (("", "Alle"), ("rad", "Rad"), ("lauf", "Laufen"), ("schwimm", "Schwimmen")):
            if sp != gewaehlt:
                sportwahl(s, sp)
                gewaehlt = sp
            for zr, tage in ZEITRAEUME:
                ov.locator(f'[data-sv-zr="{zr}"]').click()
                s.wait_for_timeout(120)
                R = nachrechnen(einheiten, heute, tage, sp)
                mit = [r for r in R if r[3] is not None]
                ist = lesen()
                pruefe(f"{name} {zr}: Tage mit Wert {len(mit)}", ist["n"] == len(mit), f"Seite {ist['n']}, Rechnung {len(mit)}")
                soll_tage = [sum(1 for r in mit if r[4] == k) for _, k in STUFEN]
                pruefe(f"{name} {zr}: Tage je Zustand {soll_tage}", ist["tage"] == soll_tage, f"Seite {ist['tage']}")
                exakt = [t / len(mit) * 100 if mit else 0 for t in soll_tage]
                pruefe(f"{name} {zr}: Prozente (Summe {'100' if mit else '0'}, höchstens 1 Prozentpunkt vom genauen Wert)", len(ist["pct"]) == 4 and sum(ist["pct"]) == (100 if mit else 0) and all(abs(a - b) <= 1 for a, b in zip(ist["pct"], exakt)), f"Seite {ist['pct']}, genau {[round(x, 1) for x in exakt]}")
                if mit:
                    d, f, a, w, st = mit[-1]
                    pruefe(f"{name} {zr}: Kopf zu Tagesbeginn = {komma2(w)} · Ermüdung {a} · Fitness {f}", ist["wert"] == komma2(w) and ist["erm"] == a and ist["fit"] == f, f"Seite {ist['wert']}/{ist['erm']}/{ist['fit']}")
                else:
                    pruefe(f"{name} {zr}: ohne Wert zeigt der Kopf «–»", ist["wert"] is None and "keinen Wert" in ist["kopf"], ist["kopf"])
        sportwahl(s, "")

        # Tage per Pfeiltaste (3M, alle): Vortag, davor, davor – gegen die Nachrechnung; Datum im Kopf lesen
        ov.locator('[data-sv-zr="3M"]').click()
        s.wait_for_timeout(120)
        R = nachrechnen(einheiten, heute, 91, "")
        ov.locator(".sv-plot").focus()
        for k in (1, 2, 3):
            s.keyboard.press("ArrowLeft")
            s.wait_for_timeout(100)
            ist = lesen()
            d, f, a, w, st = R[len(R) - 1 - k]
            m = re.search(r"(\d{1,2})\. (\w+) (\d{4})", ist["kopf"])
            datum_seite = date(int(m.group(3)), MONATE.get(m.group(2), 0), int(m.group(1))) if m and m.group(2) in MONATE else None
            pruefe(f"Pfeiltaste ×{k}: Datum im Kopf = {d}", datum_seite == d, f"{datum_seite} / {ist['kopf'][:80]}")
            pruefe(f"Pfeiltaste ×{k}: Status {komma2(w) if w is not None else '–'} · Ermüdung {a} · Fitness {f}", (ist["wert"] == komma2(w) if w is not None else ist["wert"] is None) and ist["erm"] == a and ist["fit"] == f, f"Seite {ist['wert']}/{ist['erm']}/{ist['fit']}")
        s.screenshot(path=str(BILDER / "blatt-auswahl.png"))
        s.keyboard.press("Escape")
        s.wait_for_timeout(100)

        # Ziehen mit der Maus über das Diagramm: Tag in der Mitte
        plot = ov.locator(".sv-plot")
        box = plot.bounding_box()
        s.mouse.move(box["x"] + box["width"] * 0.5, box["y"] + box["height"] * 0.5)
        s.mouse.down()
        s.mouse.move(box["x"] + box["width"] * 0.5 + 1, box["y"] + box["height"] * 0.5, steps=2)
        s.mouse.up()
        s.wait_for_timeout(150)
        ist = lesen()
        i = round(0.5 * (len(R) - 1))
        d, f, a, w, st = R[i]
        m = re.search(r"(\d{1,2})\. (\w+) (\d{4})", ist["kopf"])
        datum_seite = date(int(m.group(3)), MONATE.get(m.group(2), 0), int(m.group(1))) if m and m.group(2) in MONATE else None
        pruefe("Tippen in die Mitte des Diagramms wählt den mittleren Tag (±1 Tag), Werte stimmen mit der Rechnung dieses Tages", datum_seite is not None and abs((datum_seite - d).days) <= 1, f"{datum_seite} / {d}")
        if datum_seite is not None:
            dd, f, a, w, st = next(r for r in R if r[0] == datum_seite)
            pruefe("… Status, Ermüdung, Fitness dieses Tages", (ist["wert"] == komma2(w) if w is not None else ist["wert"] is None) and ist["erm"] == a and ist["fit"] == f, f"Seite {ist['wert']}/{ist['erm']}/{ist['fit']} Rechnung {w}/{a}/{f}")
        ov.locator('[data-sv="reset"]').click()
        s.wait_for_timeout(100)
        pruefe("Zurücksetzen: «Zu Tagesbeginn» wieder da", "Zu Tagesbeginn" in ov.locator(".sv-kopf").inner_text())

        # ---------- 3. Bedienung ----------
        z0 = ov.locator(".sv-zeit").inner_text()
        ov.locator('[data-sv-nav="1"]').click()
        s.wait_for_timeout(150)
        pruefe("‹ springt zum früheren Zeitraum, Kopfstreifen bleibt gesetzt", ov.locator(".sv-zeit").inner_text() != z0 and ov.locator(".te-box").evaluate("e => e.style.getPropertyValue('--sv-kopfh')").endswith("px"))
        ov.locator('[data-sv-nav="-1"]').click()
        s.wait_for_timeout(150)
        pruefe("› führt zurück", ov.locator(".sv-zeit").inner_text() == z0)

        ov.locator('[data-sv="sport"]').click()
        s.wait_for_selector("#v59-ov .sv-sw-liste", timeout=5000)
        zeilen = s.evaluate("() => [...document.querySelectorAll('#v59-ov .sv-sw')].map((e) => e.getBoundingClientRect().height)")
        pruefe("Sportwahl: vier Zeilen, Tippfläche je ≥ 44 px, nicht über 80 px", len(zeilen) == 4 and all(44 <= h <= 80 for h in zeilen), str(zeilen))
        s.screenshot(path=str(BILDER / "sportwahl-dunkel.png"))
        ov.locator(".btn-zurueck").click()
        s.wait_for_selector("#v59-ov .sv-plot", timeout=5000)
        pruefe("Zurück aus der Sportwahl: Status-Blatt mit Kopfstreifen", ov.locator(".te-box").evaluate("e => e.style.getPropertyValue('--sv-kopfh')").endswith("px"))

        # ---------- 4. Variablen ----------
        v = s.evaluate("() => { const c = getComputedStyle(document.documentElement); return ['--tx-titel', '--pille', '--pille-fg', '--nav-aus', '--sheet-kopf'].map((n) => c.getPropertyValue(n).trim().toLowerCase()); }")
        pruefe("dunkel: --tx-titel #e3e3e6, --pille #c7c7cc, --pille-fg #111113, --nav-aus #6e6e73, --sheet-kopf #0e0e0f", v == ["#e3e3e6", "#c7c7cc", "#111113", "#6e6e73", "#0e0e0f"], str(v))
        ov.locator(".btn-zurueck").click()
        s.wait_for_timeout(250)
        titel = s.evaluate("() => { const e = document.querySelector('.v7-k-titel, .v7-karte-titel, [data-ziel] .v7-kt'); return e ? getComputedStyle(e).color : null; }")
        pruefe("Karten-Titel in der Analyse nicht fast schwarz (Fehler vor V9.99.57)", titel is None or sum(int(x) for x in re.findall(r"\d+", titel)[:3]) > 300, str(titel))

        # ---------- 3b. Ziehen am Griff ----------
        cdp = ctx.new_cdp_session(s)

        def finger(x, y0, y1, schritte_n=8, pause=15, halten=0):
            cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y0}]})
            for i in range(1, schritte_n + 1):
                cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": x, "y": y0 + (y1 - y0) * i / schritte_n}]})
                s.wait_for_timeout(pause)
            if halten:
                s.wait_for_timeout(halten)
            cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
            s.wait_for_timeout(350)

        def offen():
            return s.locator("#v59-ov").is_visible()

        oeffnen(s)
        r = s.locator("#v59-ov .te-box").bounding_box()
        mitte_x = r["x"] + r["width"] / 2
        finger(mitte_x, r["y"] + 12, r["y"] + 52, halten=450)
        pruefe("Griff: kurzer, langsamer Zug (40 px) federt zurück, Blatt bleibt offen und steht wieder an seinem Platz", offen() and s.locator("#v59-ov .te-box").evaluate("e => e.style.transform") in ("", "none"), s.locator("#v59-ov .te-box").evaluate("e => e.style.transform") if offen() else "zu")
        finger(mitte_x, r["y"] + 12, r["y"] - 40, schritte_n=6)
        pruefe("Griff: Zug nach oben tut nichts", offen())
        finger(mitte_x, r["y"] + 200, r["y"] + 420)
        pruefe("Zug aus der Mitte des Blatts schliesst nicht (nur der obere Streifen)", offen())
        ov.locator(".te-box").evaluate("e => { e.scrollTop = 120; }")
        s.wait_for_timeout(100)
        st = ov.locator(".te-box").evaluate("e => e.scrollTop")
        finger(mitte_x, r["y"] + 12, r["y"] + 200)
        pruefe("Gescrolltes Blatt: Zug im oberen Streifen schliesst nicht", offen() and st > 0, str(st))
        ov.locator(".te-box").evaluate("e => { e.scrollTop = 0; }")
        s.wait_for_timeout(100)
        finger(mitte_x, r["y"] + 12, r["y"] + 200)
        pruefe("Griff: weiter Zug (190 px) schliesst das Blatt", not offen() and "noscroll" not in (s.evaluate("() => document.body.className") or ""), "noch offen")
        oeffnen(s)
        pruefe("Blatt öffnet danach wieder an seinem Platz (kein Rest der Verschiebung)", s.locator("#v59-ov .te-box").evaluate("e => e.style.transform") in ("", "none") and abs(s.locator("#v59-ov .te-box").bounding_box()["y"] - r["y"]) < 2)
        finger(mitte_x, r["y"] + 12, r["y"] + 50, schritte_n=3, pause=5)
        pruefe("Griff: kurzer, schneller Zug (ab 30 px) schliesst", not offen())

        oeffnen(s)
        r = s.locator("#v59-ov .te-box").bounding_box()
        s.mouse.move(r["x"] + r["width"] / 2, r["y"] + 10)
        s.mouse.down()
        s.mouse.move(r["x"] + r["width"] / 2, r["y"] + 140, steps=6)
        s.mouse.up()
        s.wait_for_timeout(300)
        pruefe("Griff mit der Maus: weiter Zug schliesst das Blatt", not offen())

        # auch andere Blätter: Trainingsdaten
        s.locator('[data-ziel="umfang"]').scroll_into_view_if_needed()
        s.locator('[data-ziel="umfang"]').click()
        s.wait_for_selector('#v59-ov [data-um="daten"]', timeout=8000)
        s.locator('#v59-ov [data-um="daten"]').click()
        s.wait_for_selector('#v59-ov[data-art="trainingsdaten"]', timeout=8000)
        s.wait_for_timeout(250)
        r = s.locator("#v59-ov .te-box").bounding_box()
        finger(r["x"] + r["width"] / 2, r["y"] + 12, r["y"] + 220)
        pruefe("Griff gilt in allen Blättern: «Trainingsdaten» schliesst durch Ziehen", not offen())

        # Esc und ‹ schliessen weiterhin
        oeffnen(s)
        s.keyboard.press("Escape")
        s.wait_for_timeout(250)
        pruefe("Esc schliesst das Blatt (ohne Auswahl)", not offen())
        oeffnen(s)
        s.locator("#v59-ov .btn-zurueck").click()
        s.wait_for_timeout(250)
        pruefe("‹ schliesst das Blatt", not offen())

        # Optionen für heute
        s.goto(f"http://127.0.0.1:{port}/demo.html")
        s.wait_for_selector("#map canvas", state="attached", timeout=15000)
        s.wait_for_timeout(500)
        s.locator('[data-v6="optionen"]').first.click()
        s.wait_for_selector('#v59-ov [data-akt="statusverlauf"]', timeout=8000)
        s.locator('#v59-ov [data-akt="statusverlauf"]').click()
        s.wait_for_selector("#v59-ov .sv-plot", timeout=8000)
        pruefe("«Optionen für heute» → «Training Status» öffnet das Blatt mit Kopfstreifen", s.locator("#v59-ov .te-box").evaluate("e => e.style.getPropertyValue('--sv-kopfh')").endswith("px"))
        s.locator("#v59-ov .btn-zurueck").click()
        s.wait_for_timeout(250)
        pruefe("‹ führt zurück zu «Optionen für heute»", "Optionen für heute" in s.locator("#v59-ov").inner_text())

        # ---------- 5. hell ----------
        hell = neue_seite(ctx, farbe="light")
        hell.screenshot(path=str(BILDER / "analyse-hell.png"))
        hell.locator('[data-ziel="statusverlauf"]').scroll_into_view_if_needed()
        hell.locator('[data-ziel="statusverlauf"]').click()
        hell.wait_for_selector("#v59-ov .sv-plot", timeout=8000)
        hell.wait_for_timeout(300)
        hell.screenshot(path=str(BILDER / "blatt-oben-hell.png"))
        vh = hell.evaluate("() => { const c = getComputedStyle(document.documentElement); return ['--tx-titel', '--pille', '--pille-fg', '--nav-aus', '--sheet-kopf'].map((n) => c.getPropertyValue(n).trim().toLowerCase()); }")
        pruefe("hell: --tx-titel #0b0b0c, --pille #e5e5e5, --pille-fg #0b0b0c, --nav-aus #66666b, --sheet-kopf #f1f1f3", vh == ["#0b0b0c", "#e5e5e5", "#0b0b0c", "#66666b", "#f1f1f3"], str(vh))
        pille = hell.evaluate("() => { const e = document.querySelector('#v59-ov [data-sv=\"sport\"]'); const c = getComputedStyle(e); return [c.backgroundColor, c.color]; }")
        grund, schrift = [sum(int(x) for x in re.findall(r"\d+", c)[:3]) for c in pille]
        pruefe("hell: Pille ist sichtbar (Grund nicht durchsichtig) und Schrift hebt sich deutlich ab (Hauptknopf schwarz mit weisser Schrift)", pille[0] not in ("rgba(0, 0, 0, 0)", "transparent") and abs(grund - schrift) > 450, str(pille))
        hell.locator("#v59-ov .te-box").evaluate("e => { e.scrollTop = e.scrollHeight; }")
        hell.wait_for_timeout(150)
        hell.screenshot(path=str(BILDER / "blatt-unten-hell.png"))
        pruefe("hell: Blatt läuft nicht über den Rand", hell.evaluate("() => { const b = document.querySelector('#v59-ov .te-box'); return b.scrollWidth <= b.clientWidth + 1; }"))
        ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK STATUS-BLATT: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
