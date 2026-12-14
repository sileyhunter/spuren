"""Durchklick-Test Blatt «Monitoring» im Massstab von enduco (V9.99.68, monitoring-enduco-1.0, Etappe D «Analyse-Blätter wie enduco»):
Chrome headless gegen demo.html (iPhone-Format 430 × 932, erfundene Demo-Daten, dunkel und hell).

Aufruf im Repository: python3 -I tools/durchklick_monitoring_enduco.py [Ordner für Bilder]
Geprüft wird:
 1. Nachrechnung ohne die Seitenlogik: aus der Trainingslast je Tag der Demo (Summe TSS aller Einheiten, zählt jede Einheit) rechnet das Skript Fitness (42 Tage) und Ermüdung (7 Tage)
    selbst, rundet wie die Seite (Form = Differenz der gerundeten Werte), und vergleicht je Zeitraum (1M, 3M, 6M, 1J) Zahlen, Veränderung seit dem ersten Tag mit Wert, Trainingslast
    des letzten Tages und das Datum der Kopfzeile; ebenso einen früheren Zeitraum (Pfeil ‹).
 2. Tag wählen (Klick in die Grafik und Pfeiltasten): Zahlen des gewählten Tags, Veränderung seit dem ersten Tag, Kopfzeile mit Wochentag; «Auswahl zurücksetzen».
 3. Aufbau wie enduco (Bilder 9765–9767, auf 393 Punkte umgerechnet): Titel 18, Knöpfe 26, Zeilen 40 hoch im Abstand 40, Name 13,5, Zahl 20, Veränderung in der Farbe des Punkts,
    Abstände Titel → Knöpfe → Pfeile → erste Zeile → Trainingslast → Grafik (je ±3 px), Grafik über die ganze Blattbreite, Rahmenhöhe 206, Raster auch senkrecht, Beschriftung am rechten Rand
    nicht fett, Erklärkarte 73 px unter der Grafik, Kopfstreifen reicht bis unter die Pfeile, kein Blatt «Info» mehr.
 4. Leerzustand (keine Einheiten): «Noch keine Werte.», kein NaN. 5. hell, schmale Breite 360: nichts läuft über, Texte lesbar, keine Konsolenfehler. Fehler: Exit-Code 1."""
import importlib.util
import math
import pathlib
import re
import socketserver
import sys
import threading
from datetime import date, timedelta

from playwright.sync_api import sync_playwright

Z = 1.094   # V9.99.88 massstab-430-1.0: auf 430 Punkte Breite sind Analyse und Blätter mit zoom um 1,094 skaliert; Rechtecke (getBoundingClientRect) sind sichtbare Punkte, berechnete Schriftgrössen bleiben unskaliert
ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_monitoring_enduco")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG
KEIN_MUELL = re.compile(r"NaN|undefined|Infinity|\[object")
ZEITRAEUME = {"1M": 30, "3M": 91, "6M": 182, "1J": 365}
WT = ["Mo.", "Di.", "Mi.", "Do.", "Fr.", "Sa.", "So."]
MON = ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sept.", "Okt.", "Nov.", "Dez."]
MV = {"x0": 4, "x1": 326, "w": 357, "ta": 6, "bb": 212}   # wie js/erholung-ui.js (Zeichenfläche in Punkten des Telefons)
FARBEN = {"fitness": "--mon-fit", "ermuedung": "--mon-erm", "form": "--mon-form"}


def rund(x):
    """Wie Math.round in JavaScript (halbe Werte nach oben)."""
    return math.floor(x + 0.5)


def zahl(t):
    return int(t.replace("−", "-").replace("’", "").strip())


def delta_text(v):
    return "" if v is None else (f"+{v}" if v > 0 else f"−{abs(v)}" if v < 0 else "0")


def serie(acts, heute):
    """Fitness und Ermüdung je Tag ab der ersten Einheit bis heute (Rechnung wie in der Dokumentation: x += (Last − x) / 42 bzw. / 7), als Dict Datum → (Fitness, Ermüdung, Last)."""
    last = {}
    for a in acts:
        last[a["date"]] = last.get(a["date"], 0) + (a.get("tss") or 0)
    erste = date.fromisoformat(min(last))
    ctl = atl = 0.0
    out = {}
    d = erste
    while d <= heute:
        l = last.get(d.isoformat(), 0)
        ctl += (l - ctl) / 42
        atl += (l - atl) / 7
        out[d] = (rund(ctl), rund(atl), rund(l))
        d += timedelta(days=1)
    return out


def fenster(S, heute, tage, versatz=0):
    """Die Tage des Zeitraums (ältester zuerst): je Tag (Datum, (Fitness, Ermüdung, Form, Last) oder None)."""
    ende = heute - timedelta(days=1) - timedelta(days=versatz * tage)
    von = ende - timedelta(days=tage - 1)
    out = []
    d = von
    while d <= ende:
        v = S.get(d)
        out.append((d, (v[0], v[1], v[0] - v[1], v[2]) if v else None))
        d += timedelta(days=1)
    return out


def stand(F, sel):
    """Zahlen des Tages (sel = Index oder None = jüngster Tag mit Wert) und Veränderung seit dem ersten Tag mit Wert; None wenn nichts da."""
    mit = [i for i, (_, v) in enumerate(F) if v]
    if not mit:
        return None
    i = sel if sel is not None and F[sel][1] else mit[-1]
    a, r = F[mit[0]][1], F[i][1]
    dl = None if i == mit[0] else [r[0] - a[0], r[1] - a[1], r[2] - a[2]]
    return {"i": i, "datum": F[i][0], "werte": r, "delta": dl, "seit": F[mit[0]][0]}


def main():
    fehler, schritte = [], []

    def pruefe(name, ok, info=""):
        schritte.append(name)
        if not ok:
            fehler.append(f"{name} {info}".strip())

    def nah(a, b, tol=3):
        return abs(a - b) <= tol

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

        def neue_seite(farbe="dark", breite=430, hoehe=932, leer=False):
            ctx = br.new_context(viewport={"width": breite, "height": hoehe}, color_scheme=farbe, service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=1)
            s = ctx.new_page()
            s.on("console", lambda m: konsole.append(m.text) if m.type == "error" and "ERR_FAILED" not in m.text and "Failed to load resource" not in m.text else None)
            s.on("pageerror", lambda e: konsole.append(f"Seitenfehler: {e}"))
            s.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
            s.goto(f"http://127.0.0.1:{port}/demo.html#analyse")
            s.wait_for_selector("[data-an-sport]", timeout=20000)
            s.wait_for_timeout(900)
            if leer:
                s.evaluate("() => { V5UI.C.D.activities = []; V5UI.C.pmc = () => []; }")
            return ctx, s

        def oeffnen(s, warte="#v59-ov .er-svg"):
            k = s.locator('[data-ziel="monitoring"]')
            k.scroll_into_view_if_needed()
            k.click()
            s.wait_for_selector(warte, timeout=8000)
            s.wait_for_timeout(400)

        def zeile(s, k):
            ov = s.locator("#v59-ov")
            return (zahl(ov.locator(f'[data-er-m="{k}"] .td-kw b').inner_text()), ov.locator(f'[data-er-m="{k}"] .mo-d').inner_text().strip())

        def klick_graf(s, anteil):
            box = s.locator("#v59-ov .er-mon").bounding_box()
            vx = MV["x0"] + anteil * (MV["x1"] - MV["x0"])
            s.mouse.click(box["x"] + box["width"] * vx / MV["w"], box["y"] + box["height"] * 0.5)
            s.wait_for_timeout(250)

        def vergleiche(s, F, name, sel=None):
            st = stand(F, sel)
            ist = [zeile(s, k) for k in ("fitness", "ermuedung", "form")]
            soll = [(st["werte"][j], delta_text(st["delta"][j] if st["delta"] else None)) for j in range(3)]
            pruefe(f"{name}: Fitness, Ermüdung, Form und Veränderung wie nachgerechnet", ist == soll, f"{ist} / {soll}")
            pruefe(f"{name}: Form = Fitness − Ermüdung", ist[2][0] == ist[0][0] - ist[1][0], str(ist))
            ov = s.locator("#v59-ov")
            tl = zahl(ov.locator(".mo-tl-w b").inner_text())
            pruefe(f"{name}: Trainingslast des Tages {st['werte'][3]} TL", tl == st["werte"][3] and ov.locator(".mo-tl-w i").inner_text().strip() == "TL", str(tl))
            d = st["datum"]
            soll_tag = f"{WT[d.weekday()]}, {d.day}. {MON[d.month - 1]}"
            pruefe(f"{name}: Datum der Trainingslast «{soll_tag}»", ov.locator(".mo-tl small").inner_text().strip() == soll_tag, ov.locator(".mo-tl small").inner_text())
            return st

        ctx, s = neue_seite()
        daten = s.evaluate("() => ({ heute: V5UI.C.iso(V5UI.C.today), acts: V5UI.C.D.activities.map((a) => ({ date: a.date, tss: a.tss })) })")
        heute = date.fromisoformat(daten["heute"])
        S = serie(daten["acts"], heute)
        pruefe("Demo hat Einheiten mit Trainingslast", len(daten["acts"]) > 20 and any(a["tss"] for a in daten["acts"]), str(len(daten["acts"])))
        s.screenshot(path=str(BILDER / "analyse.png"))

        # ---------- 1. Zeiträume nachrechnen ----------
        oeffnen(s)
        ov = s.locator("#v59-ov")
        s.screenshot(path=str(BILDER / "monitoring-3m.png"))
        pruefe("Titel «Monitoring», genau ein Titel im Kopf", ov.locator(".blatt-titel h2").inner_text().strip() == "Monitoring")
        pruefe("kein Blatt «Info» und keine Zeile «Über Fitness …» mehr", ov.locator('[data-er="info"]').count() == 0)
        for z in ("3M", "1M", "6M", "1J"):
            ov.locator(f'[data-er-mz="{z}"]').click()
            s.wait_for_timeout(300)
            pruefe(f"{z}: Knopf gewählt", ov.locator(f'[data-er-mz="{z}"]').get_attribute("aria-pressed") == "true")
            F = fenster(S, heute, ZEITRAEUME[z])
            st = vergleiche(s, F, z)
            zt = ov.locator("[data-er-zeit]").inner_text()
            m = re.match(r"(\d+)\. .+ – (\d+)\. ", zt)
            pruefe(f"{z}: Zeitraum «{zt}» beginnt am {F[0][0].day}. und endet am {F[-1][0].day}.", bool(m) and int(m.group(1)) == F[0][0].day and int(m.group(2)) == F[-1][0].day)
            pruefe(f"{z}: ohne Auswahl kein Fadenkreuz, Pfeil «später» gesperrt", ov.locator(".er-mark").count() == 0 and ov.locator('[data-er-nav="-1"]').is_disabled())
            s.screenshot(path=str(BILDER / f"monitoring-{z.lower()}.png"))
        ov.locator('[data-er-mz="1M"]').click()
        s.wait_for_timeout(300)
        ov.locator('[data-er-nav="1"]').click()
        s.wait_for_timeout(300)
        F1 = fenster(S, heute, 30, 1)
        vergleiche(s, F1, "1M früher (Pfeil ‹)")
        pruefe("Pfeil «später» ist jetzt frei", not ov.locator('[data-er-nav="-1"]').is_disabled())
        ov.locator('[data-er-nav="-1"]').click()
        s.wait_for_timeout(300)
        vergleiche(s, fenster(S, heute, 30), "1M wieder aktuell (Pfeil ›)")

        # ---------- 2. Tag wählen ----------
        ov.locator('[data-er-mz="3M"]').click()
        s.wait_for_timeout(300)
        F = fenster(S, heute, 91)
        n = len(F)
        k = n // 3
        klick_graf(s, (k + 0.5) / n)
        pruefe("Tag gewählt: Fadenkreuz, zwei Punkte, «Auswahl zurücksetzen»", ov.locator(".er-mark").count() == 1 and ov.locator(".er-mp").count() == 2 and ov.locator("[data-er-reset]").count() == 1)
        st = vergleiche(s, F, f"Tag {k} (Klick)", k) if F[k][1] else None
        if st:
            d = st["datum"]
            zt = ov.locator("[data-er-zeit]").inner_text()
            pruefe(f"Kopfzeile nennt den Tag «{WT[d.weekday()]}, {d.day}. {MON[d.month - 1]} {d.year}»", zt == f"{WT[d.weekday()]}, {d.day}. {MON[d.month - 1]} {d.year}", zt)
        s.screenshot(path=str(BILDER / "monitoring-auswahl.png"))
        ov.locator(".er-mon").focus()
        s.keyboard.press("ArrowLeft")
        s.wait_for_timeout(200)
        if F[k - 1][1]:
            vergleiche(s, F, f"Tag {k - 1} (Pfeiltaste ←)", k - 1)
        s.keyboard.press("ArrowRight")
        s.keyboard.press("ArrowRight")
        s.wait_for_timeout(200)
        if F[k + 1][1]:
            vergleiche(s, F, f"Tag {k + 1} (zweimal →)", k + 1)
        ov.locator("[data-er-reset]").click()
        s.wait_for_timeout(250)
        pruefe("«Auswahl zurücksetzen»: Fadenkreuz weg, wieder der jüngste Tag", ov.locator(".er-mark").count() == 0 and ov.locator("[data-er-reset]").count() == 0)
        vergleiche(s, F, "nach Zurücksetzen")
        # eine Reihe antippen blendet die anderen ab und zurück
        ov.locator('[data-er-m="form"]').click()
        s.wait_for_timeout(200)
        pruefe("Zeile antippen: Reihe hervorgehoben (aria-pressed)", ov.locator('[data-er-m="form"]').get_attribute("aria-pressed") == "true" and ov.locator('[data-er-m="fitness"]').get_attribute("aria-pressed") == "false")
        ov.locator('[data-er-m="form"]').click()
        s.wait_for_timeout(200)
        pruefe("nochmals antippen: wieder alle gleich", ov.locator('[data-er-m="form"]').get_attribute("aria-pressed") == "false")

        # ---------- 3. Aufbau und Masse wie enduco ----------
        L = s.evaluate("""() => {
          const ov = document.querySelector('#v59-ov'), box = ov.querySelector('.te-box'), b = box.getBoundingClientRect();
          const r = (e) => { const x = e.getBoundingClientRect(); return { top: x.top - b.top + box.scrollTop, h: x.height, left: x.left - b.left, w: x.width, mitte: x.top - b.top + box.scrollTop + x.height / 2 }; };
          const q = (sel) => ov.querySelector(sel), cs = (sel) => getComputedStyle(q(sel));
          const zeilen = [...ov.querySelectorAll('.mo-z')];
          const svg = q('.er-svg'), nav = q('.sv-nav');
          return { titel: r(q('.blatt-titel h2')), seg: r(q('.seg')), nav: r(nav), zeilen: zeilen.map(r), tlk: r(q('.mo-tl-k')), plot: r(q('.er-plot')), svg: r(svg), karte: r(q('.mo-erkl')),
            boxW: box.clientWidth, kopfh: parseFloat(getComputedStyle(box).getPropertyValue('--sv-kopfh')),
            navBottom: nav.getBoundingClientRect().bottom - b.top + box.scrollTop,
            schrift: { titel: cs('.blatt-titel h2').fontSize, knopf: cs('.seg button').fontSize, knopfH: q('.seg button').getBoundingClientRect().height, name: cs('.mo-z .td-kn').fontSize, nameW: cs('.mo-z .td-kn').fontWeight,
              zahl: cs('.mo-z .td-kw b').fontSize, delta: cs('.mo-d').fontSize, tlk: cs('.mo-tl-k').fontSize, tlzahl: cs('.mo-tl-w b').fontSize, yr: cs('.er-yr').fontSize, yrW: cs('.er-yr').fontWeight, yrFill: cs('.er-yr').fill, xl: cs('.er-xl').fontSize },
            farben: zeilen.map((z) => ({ punkt: getComputedStyle(z.querySelector('.ab-punkt')).backgroundColor, delta: getComputedStyle(z.querySelector('.mo-d')).color })),
            x: zeilen.map((z) => ({ p: z.querySelector('.ab-punkt').getBoundingClientRect().left, n: z.querySelector('.td-kn').getBoundingClientRect().left, w: z.querySelector('.td-kw b').getBoundingClientRect().right, d: z.querySelector('.mo-d').getBoundingClientRect().left, r: z.getBoundingClientRect().right })),
            gv: ov.querySelectorAll('.er-gv').length, ax: ov.querySelectorAll('.er-xl').length, h3: ov.querySelectorAll('.mo-erkl h3').length,
            kartenfarbe: getComputedStyle(q('.mo-erkl')).backgroundColor, blattfarbe: getComputedStyle(box).backgroundColor };
        }""")
        # Sollwerte aus den enduco-Bildern 9765/9767 (1290 × 2796 = 430 × 932 Punkte, Faktor 1/3; die Zahlen unten sind die alten Werte auf 393 Punkte, der Test rechnet sie mit Z = 1,094 auf 430 um): Titel → Knöpfe 24,4; Knöpfe → Pfeile 40,4; Pfeile → Mitte erste Zeile 65,2; Zeilenabstand 40,4;
        # Mitte dritte Zeile → Mitte «Trainingslast» 41,4; Mitte «Trainingslast» → Rahmenoberkante 33,8; Rahmen 206,9 hoch; Rahmenunterkante → Karte 73,4
        pruefe("Titel 18, Knöpfe 11,5 und 26 hoch (Rahmen 30), Name 13,5, Zahl 20, Veränderung 11,5, Beschriftung 11, Trainingslast-Zahl 20, Achsen 10",
               L["schrift"]["titel"] == "18px" and L["schrift"]["knopf"] == "11.5px" and nah(L["schrift"]["knopfH"], 26 * Z, 1) and L["schrift"]["name"] == "13.5px" and L["schrift"]["zahl"] == "20px"
               and L["schrift"]["delta"] == "11.5px" and L["schrift"]["tlk"] == "11px" and L["schrift"]["tlzahl"] == "20px" and L["schrift"]["yr"] == "10px" and L["schrift"]["xl"] == "10px", str(L["schrift"]))
        pruefe("Achsenbeschriftung nicht fett und grau (wie enduco)", L["schrift"]["yrW"] == "400" and L["schrift"]["yrFill"] != "rgb(252, 252, 252)", f"{L['schrift']['yrW']} {L['schrift']['yrFill']}")
        pruefe("Titel → Knöpfe 24 (±3)", nah(L["seg"]["top"] - L["titel"]["mitte"], 24.4 * Z), f"{L['seg']['top'] - L['titel']['mitte']:.1f}")
        pruefe("Knöpfe → Pfeile 40 (±3)", nah(L["nav"]["top"] - L["seg"]["top"], 40.4 * Z), f"{L['nav']['top'] - L['seg']['top']:.1f}")
        pruefe("Pfeile → Mitte der ersten Zeile 65 (±3)", nah(L["zeilen"][0]["mitte"] - L["nav"]["top"], 65.2 * Z), f"{L['zeilen'][0]['mitte'] - L['nav']['top']:.1f}")
        pruefe("drei Zeilen, je 40 hoch, im Abstand 40 (±1)", len(L["zeilen"]) == 3 and all(nah(z["h"], 40 * Z, 1) for z in L["zeilen"]) and nah(L["zeilen"][1]["top"] - L["zeilen"][0]["top"], 40.4 * Z, 1) and nah(L["zeilen"][2]["top"] - L["zeilen"][1]["top"], 40.4 * Z, 1),
               str([(round(z["top"]), round(z["h"])) for z in L["zeilen"]]))
        pruefe("Mitte dritte Zeile → «Trainingslast» 41 (±3)", nah(L["tlk"]["mitte"] - L["zeilen"][2]["mitte"], 41.4 * Z), f"{L['tlk']['mitte'] - L['zeilen'][2]['mitte']:.1f}")
        rahmen_oben, rahmen_unten = L["svg"]["top"] + MV["ta"] * Z, L["svg"]["top"] + MV["bb"] * Z
        pruefe("«Trainingslast» → Rahmenoberkante der Grafik 34 (±3)", nah(rahmen_oben - L["tlk"]["mitte"], 33.8 * Z), f"{rahmen_oben - L['tlk']['mitte']:.1f}")
        pruefe("Rahmen der Grafik 206 hoch (±3)", nah(rahmen_unten - rahmen_oben, 206.9 * Z), f"{rahmen_unten - rahmen_oben:.1f}")
        pruefe("Rahmenunterkante → Erklärkarte 73 (±3)", nah(L["karte"]["top"] - rahmen_unten, 73.4 * Z), f"{L['karte']['top'] - rahmen_unten:.1f}")
        pruefe("Grafik so breit wie das Blatt (abzüglich Rand)", L["plot"]["w"] >= L["boxW"] - 48 and L["svg"]["w"] >= 340, f"{L['plot']['w']} {L['boxW']}")
        pruefe("Reihenfolge in der Zeile: Punkt, Name, Zahl, Veränderung; Veränderung rechts nicht am Rand abgeschnitten",
               all(x["p"] < x["n"] < x["w"] < x["d"] < x["r"] for x in L["x"]), str(L["x"]))
        pruefe("Veränderung in der Farbe der Reihe (wie der Punkt)", all(f["punkt"] == f["delta"] for f in L["farben"]), str(L["farben"]))
        pruefe("senkrechtes Raster: Rahmen links und rechts plus je Achsenmarke", L["gv"] == L["ax"] + 2, f"{L['gv']} {L['ax']}")
        pruefe("Erklärkarte: fünf Abschnitte, Kartenfarbe verschieden vom Blatt", L["h3"] == 5 and L["kartenfarbe"] != L["blattfarbe"], f"{L['h3']} {L['kartenfarbe']} {L['blattfarbe']}")
        pruefe("Kopfstreifen reicht bis zu den Pfeilen (--sv-kopfh = Unterkante Pfeile + 10)", nah(L["kopfh"], L["navBottom"] + 10, 2), f"{L['kopfh']} {L['navBottom']}")
        pruefe("nichts läuft über den Rand (Blatt)", s.evaluate("() => { const b = document.querySelector('#v59-ov .te-box'); return b.scrollWidth - b.clientWidth; }") <= 1)
        t = ov.locator(".mo-erkl").inner_text()
        pruefe("Erklärkarte: Fitness 42, Ermüdung 7, Form, Stand zu Tagesbeginn, Grenzen (Trendmodell, keine Messung)", all(w in t for w in ("42 Tage", "7 Tage", "Fitness minus Ermüdung", "Tagesbeginn", "Grenzen", "keine Messung")) and not KEIN_MUELL.search(t), t[:160])
        s.evaluate("() => { const b = document.querySelector('#v59-ov .te-box'); b.scrollTop = b.scrollHeight; }")
        s.wait_for_timeout(200)
        s.screenshot(path=str(BILDER / "monitoring-unten.png"))
        ov.locator("[data-er-detail], [data-er='detail']").first.scroll_into_view_if_needed()
        pruefe("«Alle Details ansehen» bleibt erreichbar", ov.locator("[data-er='detail']").count() >= 1)
        pruefe("kein NaN oder undefined im Blatt", not KEIN_MUELL.search(ov.inner_text()))
        ctx.close()

        # ---------- 4. Leerzustand ----------
        ctx, e = neue_seite(leer=True)
        oeffnen(e, "#v59-ov [data-er-mz]")
        eo = e.locator("#v59-ov")
        t = eo.inner_text()
        pruefe("ohne Einheiten: «Noch keine Werte.», kein NaN, Blatt lässt sich bedienen", "Noch keine Werte" in t and not KEIN_MUELL.search(t), t[:200])
        eo.locator('[data-er-mz="1J"]').click()
        e.wait_for_timeout(250)
        pruefe("ohne Einheiten: Zeitraum wechseln geht, Erklärkarte bleibt", eo.locator(".mo-erkl").count() == 1 and not KEIN_MUELL.search(eo.inner_text()))
        e.screenshot(path=str(BILDER / "monitoring-leer.png"))
        ctx.close()

        # ---------- 5. hell und schmal ----------
        ctx, h = neue_seite(farbe="light")
        oeffnen(h)
        hf = h.evaluate("""() => { const c = (x) => getComputedStyle(document.querySelector('#v59-ov ' + x)).color; return [c('.mo-z .td-kn'), c('.mo-z .td-kw b'), c('.mo-tl-k'), c('.mo-erkl-t')]; }""")
        pruefe("hell: Namen, Zahlen, Beschriftung und Kartentitel dunkel", all(int(re.findall(r"\d+", f)[0]) < 80 for f in hf), str(hf))
        yr = h.evaluate("() => getComputedStyle(document.querySelector('#v59-ov .er-yr')).fill")
        pruefe("hell: Achsenbeschriftung grau, nicht weiss", int(re.findall(r"\d+", yr)[0]) < 200, yr)
        pruefe("hell: nichts läuft über", h.evaluate("() => { const b = document.querySelector('#v59-ov .te-box'); return b.scrollWidth - b.clientWidth; }") <= 1)
        h.screenshot(path=str(BILDER / "monitoring-hell.png"))
        ctx.close()
        ctx, n = neue_seite(breite=360, hoehe=740)
        oeffnen(n)
        pruefe("360 px breit: nichts läuft über, Grafik passt in die Breite", n.evaluate("() => { const b = document.querySelector('#v59-ov .te-box'), s = document.querySelector('#v59-ov .er-svg'); return b.scrollWidth - b.clientWidth <= 1 && s.getBoundingClientRect().right <= b.getBoundingClientRect().right + 1; }"))
        zl = n.evaluate("() => [...document.querySelectorAll('#v59-ov .mo-z')].map((z) => z.scrollWidth - z.clientWidth)")
        pruefe("360 px breit: Zeilen laufen nicht über", all(x <= 1 for x in zl), str(zl))
        n.screenshot(path=str(BILDER / "monitoring-360.png"))
        ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK MONITORING-ENDUCO: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
