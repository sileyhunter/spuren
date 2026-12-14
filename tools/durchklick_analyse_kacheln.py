"""Durchklick-Test Analyse-Tab, Kopf und Kacheln im Massstab von enduco (V9.99.69, analyse-kacheln-enduco-1.0, Etappe E «Analyse-Blätter wie enduco»):
Chrome headless gegen demo.html (iPhone-Format 430 × 932, erfundene Demo-Daten, dunkel und hell).

Aufruf im Repository: python3 -I tools/durchklick_analyse_kacheln.py [Ordner für Bilder]
Geprüft wird:
 1. Zahlen der Kacheln unabhängig nachgerechnet: «Trainingsumfang» (Dauer, Distanz, Höhenmeter der Woche ab Montag aus den Einheiten der Demo), «Monitoring» (Fitness, Ermüdung, Form zu Tagesbeginn
    aus der Last je Tag: x += (Last − x) / 42 bzw. / 7, gerundet, Form = Differenz der gerundeten Werte); gleiches für Rad, Laufen und Schwimmen im Sportfilter.
 2. Aufbau wie enduco (Bild 084, 444 Pixel = 430 Punkte; seit V9.99.88 mit Massstab ×1,094): Sport-Pille 35 hoch (enduco 34), Pille → erste Kachel 35, Titel in der Höhe der Pille, Abstände zwischen den Kacheln 18,6 (enduco 17–19),
    in der ersten Kachel Titel 22, Unterzeile 46, Zahlen 77, Beschriftung 98 und Kurve ab 120 unter der Oberkante (je ±3 px); Höhen: Trainingsumfang wie enduco (238), Paar und Monitoring
    höchstens 12 Punkte darüber (die Fusszeilen und die Mini-Kurve bleiben, Silas 12.12.2026); Paar gleich hoch.
 3. Funktion: vier Kacheln öffnen ihr Blatt und «‹» führt zurück; Sportwahl öffnet das Blatt, jede Auswahl lässt Kopf und Kacheln im Rahmen; nichts läuft über (393, 360); hell; keine Konsolenfehler.
Fehler: Exit-Code 1."""
import importlib.util
import math
import pathlib
import re
import socketserver
import sys
import threading
from datetime import date, timedelta

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_analyse_kacheln")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG
KEIN_MUELL = re.compile(r"NaN|undefined|Infinity|\[object")
F = 430 / 444   # enduco-Bild 084: 444 Pixel breit für ein iPhone mit 430 pt (V9.99.88, massstab-430-1.0; vorher 393 pt, 1/1,13)
Z = 1.094       # Massstab des Analyse-Tabs gegenüber den CSS-Werten (--massstab)


def rund(x):
    return math.floor(x + 0.5)


def minuten(t):
    m = re.fullmatch(r"(?:(\d+) h)? ?(?:(\d+) min)?", t.strip())
    return int(m.group(1) or 0) * 60 + int(m.group(2) or 0) if m and t.strip() else None


def fitness_gestern(acts, heute):
    last = {}
    for a in acts:
        last[a["date"]] = last.get(a["date"], 0) + (a.get("tss") or 0)
    d, ctl, atl = date.fromisoformat(min(last)), 0.0, 0.0
    ende = heute - timedelta(days=1)
    while d <= ende:
        l = last.get(d.isoformat(), 0)
        ctl += (l - ctl) / 42
        atl += (l - atl) / 7
        d += timedelta(days=1)
    f, e = rund(ctl), rund(atl)
    return f, e, f - e


def woche(acts, heute, sport=None):
    mo = heute - timedelta(days=heute.weekday())
    so = mo + timedelta(days=6)
    s = km = hm = 0.0
    for a in acts:
        if sport and a.get("sport") != sport:
            continue
        if not (mo.isoformat() <= a["date"] <= so.isoformat()):
            continue
        s += a["mv"] if isinstance(a.get("mv"), (int, float)) else (a["dur"] if isinstance(a.get("dur"), (int, float)) else 0)
        km += a["km"] if isinstance(a.get("km"), (int, float)) else 0
        hm += a["hm"] if isinstance(a.get("hm"), (int, float)) else 0
    return s, km, hm


def vz(t):
    return int(t.replace("−", "-").replace("+", "").strip())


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

        def neue_seite(farbe="dark", breite=430, hoehe=932):
            ctx = br.new_context(viewport={"width": breite, "height": hoehe}, color_scheme=farbe, service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=1)
            s = ctx.new_page()
            s.on("console", lambda m: konsole.append(m.text) if m.type == "error" and "ERR_FAILED" not in m.text and "Failed to load resource" not in m.text else None)
            s.on("pageerror", lambda e: konsole.append(f"Seitenfehler: {e}"))
            s.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
            s.goto(f"http://127.0.0.1:{port}/demo.html#analyse")
            s.wait_for_selector("[data-an-sport]", timeout=20000)
            s.wait_for_timeout(1000)
            return ctx, s

        def masse(s):
            return s.evaluate("""() => {
              const v = document.querySelector('#view-analyse'), r = (e) => { const x = e.getBoundingClientRect(); return { top: x.top, h: x.height, mitte: x.top + x.height / 2, left: x.left, w: x.width, bottom: x.bottom, right: x.right }; };
              const kopf = v.querySelector('.v7-kopf.top'), pille = v.querySelector('.v7-an-sport'), titel = v.querySelector('.v7-h1');
              const karten = [...v.querySelectorAll('.v7-gitter > .v7-karte, .v7-gitter > .v7-kartenpaar')].map(r);
              const k1 = v.querySelector('.v7-karte[data-ziel="umfang"]'), mo = v.querySelector('.v7-karte[data-ziel="monitoring"]');
              const inner = (k) => ({ titel: r(k.querySelector('.v7-k-kopf span')), unter: r(k.querySelector('.v7-k-unter')), zahl: r(k.querySelector('.v7-k-zahlen b')), label: r(k.querySelector('.v7-k-zahlen span')), plot: k.querySelector('.ag-svg') ? r(k.querySelector('.ag-svg')) : null });
              const paar = [...v.querySelectorAll('.v7-kartenpaar > .v7-karte')].map(r);
              const mofuss = v.querySelector('.v7-karte[data-ziel="monitoring"] .v7-k-fuss');
              return { mofuss: mofuss ? r(mofuss) : null, pille: r(pille), titel: r(titel), kopf: r(kopf), karten, k1: r(k1), i1: inner(k1), mo: r(mo), paar, doc: document.scrollingElement.scrollWidth - document.scrollingElement.clientWidth,
                weitere: r(v.querySelector('.v7-abschnitt')) };
            }""")

        def zahlen(s):
            return s.evaluate("""() => { const v = document.querySelector('#view-analyse');
              const z = (k) => [...v.querySelectorAll(`.v7-karte[data-ziel="${k}"] .v7-k-zahlen b`)].map((b) => b.textContent.trim());
              return { umfang: z('umfang'), monitoring: z('monitoring'), pille: v.querySelector('.v7-an-sport').textContent.trim().replace(/\\s+/g, ' ') }; }""")

        ctx, s = neue_seite()
        daten = s.evaluate("() => ({ heute: V5UI.C.iso(V5UI.C.today), acts: V5UI.C.D.activities.map((a) => ({ date: a.date, tss: a.tss, sport: a.sport, mv: a.mv, dur: a.dur, km: a.km, hm: a.hm })) })")
        heute = date.fromisoformat(daten["heute"])
        acts = daten["acts"]
        pruefe("Demo hat Einheiten", len(acts) > 20, str(len(acts)))
        s.screenshot(path=str(BILDER / "analyse.png"))

        # ---------- 1. Zahlen nachrechnen (alle Sportarten und je Sportart) ----------
        def zahlen_pruefen(s, sport, name):
            z = zahlen(s)
            sek, km, hm = woche(acts, heute, sport)
            d, km_t, hm_t = z["umfang"]
            pruefe(f"{name}: Trainingsumfang Dauer, Distanz, Höhenmeter der Woche ({rund(sek / 60)} min, {rund(km)} km, {rund(hm)} m)",
                   minuten(d) is not None and abs(minuten(d) - sek / 60) <= 1 and km_t == f"{rund(km)} km" and hm_t == f"{rund(hm)} m", f"{z['umfang']} / {sek / 60:.1f} {km:.1f} {hm:.1f}")
            if sport is None:
                f, e, fo = fitness_gestern(acts, heute)
                pruefe(f"{name}: Monitoring zu Tagesbeginn Fitness {f}, Ermüdung {e}, Form {fo:+d}", [vz(x) for x in z["monitoring"]] == [f, e, fo], f"{z['monitoring']} / {f} {e} {fo}")

        zahlen_pruefen(s, None, "Alle Sportarten")
        pruefe("Zahlen ohne NaN oder undefined", not KEIN_MUELL.search(s.locator("#view-analyse").inner_text()))

        # ---------- 2. Aufbau wie enduco 084 ----------
        M = masse(s)
        pruefe("Sport-Pille 35 hoch (enduco 34), Tippfläche mindestens 24", nah(M["pille"]["h"], 35 * F, 2.5) and M["pille"]["h"] >= 24, f"{M['pille']['h']:.1f}")
        pruefe("Titel «Analyse» und Pille auf einer Höhe", nah(M["pille"]["mitte"], M["titel"]["mitte"], 3), f"{M['pille']['mitte']:.1f} {M['titel']['mitte']:.1f}")
        pruefe("Pille → erste Kachel 35 (enduco 36 Bildpunkte)", nah(M["karten"][0]["top"] - M["pille"]["bottom"], 36 * F, 3), f"{M['karten'][0]['top'] - M['pille']['bottom']:.1f}")
        luecken = [M["karten"][i + 1]["top"] - M["karten"][i]["bottom"] for i in range(len(M["karten"]) - 1)]
        pruefe("Abstände zwischen den Kacheln 18,6 (enduco 17–19)", len(luecken) >= 5 and all(nah(x, 17 * Z, 2) for x in luecken), str([round(x, 1) for x in luecken]))
        pruefe("Paar nebeneinander im Abstand 18,6", len(M["paar"]) == 2 and nah(M["paar"][1]["left"] - M["paar"][0]["right"], 17 * Z, 2) and nah(M["paar"][0]["top"], M["paar"][1]["top"], 1), str(M["paar"]))
        pruefe("Paar gleich hoch, höchstens 12 über enduco (137)", nah(M["paar"][0]["h"], M["paar"][1]["h"], 1) and 120 <= M["paar"][0]["h"] <= 142 * F + 12, f"{M['paar'][0]['h']:.1f}")
        pruefe("Trainingsumfang wie enduco 238 hoch (±12)", nah(M["k1"]["h"], 246 * F, 12), f"{M['k1']['h']:.1f}")
        fuss = (M["mofuss"]["h"] + 6 * Z) if M["mofuss"] else 0   # die Fusszeile (mit Abstand) hat enduco nicht und bleibt (Silas 12.12.2026)
        pruefe("Monitoring ohne Fusszeile höchstens 12 über enduco (230)", 215 - fuss <= M["mo"]["h"] - fuss <= 238 * F + 12, f"{M['mo']['h']:.1f} (Fusszeile {fuss:.1f})")
        i1, t1 = M["i1"], M["k1"]["top"]
        pruefe("Trainingsumfang: Titel 22, Unterzeile 46, Zahlen 77, Beschriftung 98 unter der Oberkante (je ±3)",
               nah(i1["titel"]["mitte"] - t1, 22.5 * F) and nah(i1["unter"]["mitte"] - t1, 47.5 * F) and nah(i1["zahl"]["mitte"] - t1, 79.5 * F) and nah(i1["label"]["mitte"] - t1, 101.5 * F),
               f"{i1['titel']['mitte'] - t1:.1f} {i1['unter']['mitte'] - t1:.1f} {i1['zahl']['mitte'] - t1:.1f} {i1['label']['mitte'] - t1:.1f}")
        pruefe("Trainingsumfang: Kurve beginnt 120 unter der Oberkante (±3) und ist breiter als 300", nah(i1["plot"]["top"] - t1, 124 * F, 3) and i1["plot"]["w"] > 300, f"{i1['plot']['top'] - t1:.1f} {i1['plot']['w']:.0f}")
        pruefe("Karten so breit wie das Blatt (Rand 17,5)", all(nah(k["left"], 16 * Z, 1) for k in M["karten"]) and all(nah(k["right"], 430 - 16 * Z, 1) for k in M["karten"]), str([(k["left"], k["right"]) for k in M["karten"]]))
        pruefe("kein Überlauf nach rechts", M["doc"] <= 1)
        pruefe("Pfeile in den Kartenköpfen 15 Punkte (14 × 1,094)", s.evaluate("() => [...document.querySelectorAll('#view-analyse .v7-karte .v7-k-kopf svg:last-child')].slice(0, 6).every((e) => Math.round(e.getBoundingClientRect().width) === 15)"))

        # ---------- 3. Funktion: Kacheln öffnen ihr Blatt ----------
        for ziel, titel in (("umfang", "Trainingsumfang"), ("statusverlauf", "Training Status"), ("checkin", "Check-in"), ("monitoring", "Monitoring")):
            s.locator(f'#view-analyse .v7-karte[data-ziel="{ziel}"]').first.click()
            s.wait_for_selector("#v59-ov .te-box", timeout=8000)
            s.wait_for_timeout(300)
            t = s.locator("#v59-ov .blatt-titel h2").first.inner_text().strip()
            pruefe(f"Kachel «{ziel}» öffnet das Blatt «{titel}»", titel.lower() in t.lower() or t.lower() in titel.lower(), t)
            s.locator("#v59-ov .btn-zurueck").first.click()
            s.wait_for_timeout(350)
            pruefe(f"zurück: Analyse steht wieder, Masse unverändert nach «{ziel}»", nah(masse(s)["k1"]["h"], M["k1"]["h"], 1) and s.locator("#v59-ov .te-box").count() == 0)
        # Sportwahl
        s.locator("[data-an-sport]").click()
        s.wait_for_selector("[data-sv-w]", timeout=8000)
        for sp, name in (("rad", "Rad"), ("lauf", "Laufen"), ("schwimm", "Schwimmen"), ("", "Alle")):
            if s.locator("[data-sv-w]").count() == 0:
                s.locator("[data-an-sport]").click()
                s.wait_for_selector("[data-sv-w]", timeout=8000)
            s.locator(f'[data-sv-w="{sp}"]').click()
            s.wait_for_function("document.querySelectorAll('[data-sv-w]').length === 0", timeout=8000)
            s.wait_for_timeout(500)
            Ms = masse(s)
            zahlen_pruefen(s, sp or None, f"Sport {name}")
            pruefe(f"Sport {name}: Kopf und Kacheln im Rahmen (Pille 35, Abstände 18,6, nichts läuft über)",
                   nah(Ms["pille"]["h"], 35, 2) and Ms["doc"] <= 1 and all(nah(Ms["karten"][i + 1]["top"] - Ms["karten"][i]["bottom"], 17 * Z, 2) for i in range(len(Ms["karten"]) - 1)), str(Ms["pille"]["h"]))
            pruefe(f"Sport {name}: Pille nennt die Sportart, kein NaN", not KEIN_MUELL.search(s.locator("#view-analyse").inner_text()) and len(zahlen(s)["pille"]) > 3, zahlen(s)["pille"])
        s.screenshot(path=str(BILDER / "analyse-alle.png"))
        ctx.close()

        # ---------- 4. hell und schmal ----------
        ctx, h = neue_seite(farbe="light")
        Mh = masse(h)
        pruefe("hell: gleiche Masse wie dunkel", nah(Mh["k1"]["h"], M["k1"]["h"], 1) and nah(Mh["pille"]["h"], M["pille"]["h"], 1) and Mh["doc"] <= 1)
        pruefe("hell: Karten heben sich vom Grund ab", h.evaluate("() => getComputedStyle(document.querySelector('#view-analyse .v7-karte')).backgroundColor !== getComputedStyle(document.body).backgroundColor"))
        h.screenshot(path=str(BILDER / "analyse-hell.png"))
        ctx.close()
        ctx, n = neue_seite(breite=360, hoehe=740)
        Mn = masse(n)
        pruefe("360 px breit: nichts läuft über, Paar nebeneinander, Pille innerhalb", Mn["doc"] <= 1 and len(Mn["paar"]) == 2 and Mn["pille"]["right"] <= 360, f"{Mn['doc']} {Mn['pille']['right']}")
        pruefe("360 px breit: Zahlen der Kacheln nicht abgeschnitten", n.evaluate("() => [...document.querySelectorAll('#view-analyse .v7-karte .v7-k-zahlen b, #view-analyse .v7-karte .v7-k-gross')].every((b) => b.scrollWidth <= b.clientWidth + 1 || getComputedStyle(b).overflow === 'visible')"))
        n.screenshot(path=str(BILDER / "analyse-360.png"))
        ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK ANALYSE-KACHELN: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
