"""Durchklick-Test Blatt «Trainingsdaten» im Massstab von enduco (V9.99.58, trainingsdaten-enduco-1.0, Etappe B «Analyse-Blätter wie enduco»):
Chrome headless gegen demo.html (iPhone-Format 393, erfundene Demo-Daten, dunkel und hell).

Aufruf im Repository: python3 -I tools/durchklick_trainingsdaten_enduco.py [Ordner für Bilder]
Geprüft wird:
 1. Nachrechnung ohne die Seitenlogik: aus den Einheiten der Demo (Datum, Sportart, Zeit, Strecke, Höhenmeter, TL) rechnet das Skript für 1M/3M/6M/1J × Alle/Rad/Laufen/Schwimmen
    (und einen früheren Zeitraum) Zeit, Distanz, Höhenmeter und Last des Fensters sowie den Durchschnitt je Woche selbst, formatiert sie wie die Anzeige («1 h 40 min», «37,5 km», «4’686 m»)
    und vergleicht mit der Seite; dazu ein gewählter Tag und eine gewählte Woche (Datumsleiste, Kennzahlen, Einheitenliste mit Start, Zeit, Strecke, TL).
 2. Aufbau wie enduco: Kopfstreifen (--sv-kopfh gleich der gemessenen Höhe), Titel 18, Umschalter, Pfeile 32, Kennzahlzeile 40 hoch mit 42 Teilung, Kennzahl 20, Kurve 205 hoch mit
    30 Rand rechts, Einheiten ohne Karte und mit Tippfläche ab 44, nichts läuft über den Rand.
 3. Bedienung: Zeiträume, ‹ ›, Kennzahl wählen (Achse mit und ohne h), Tippen/Ziehen/Pfeiltasten, Zurücksetzen (Zeitraum wieder in der Datumsleiste), Einheit öffnen, Sportwahl.
 4. helle Ansicht, keine Konsolenfehler. Fehler: Exit-Code 1."""
import importlib.util
import math
import pathlib
import re
import socketserver
import sys
import threading
from datetime import date, timedelta

from playwright.sync_api import sync_playwright

Z = 1.094   # V9.99.88 massstab-430-1.0: Blätter sind mit zoom um 1,094 skaliert; Rechtecke (getBoundingClientRect) sind sichtbare Punkte, berechnete Schriftgrössen bleiben unskaliert
ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_trainingsdaten_enduco")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG
KEIN_MUELL = re.compile(r"NaN|undefined|Infinity|\[object")
MONATE = {"Januar": 1, "Februar": 2, "März": 3, "April": 4, "Mai": 5, "Juni": 6, "Juli": 7, "August": 8, "September": 9, "Oktober": 10, "November": 11, "Dezember": 12}
KURZ = {"Jan.": 1, "Feb.": 2, "März": 3, "Apr.": 4, "Mai": 5, "Juni": 6, "Juli": 7, "Aug.": 8, "Sept.": 9, "Okt.": 10, "Nov.": 11, "Dez.": 12}
ZR = {"1M": (30, "tag"), "3M": (13, "woche"), "6M": (26, "woche"), "1J": (52, "woche")}
SPORTEN = {"": None, "rad": "rad", "lauf": "lauf", "schwimm": "schwimm"}


def js_runden(x):
    return math.floor(x + 0.5)


def zahl(x, n=0):
    """Zahl wie die Anzeige: Komma als Dezimalzeichen, ’ als Tausendertrennung, Nullen am Ende weg."""
    f = 10 ** n
    r = js_runden(abs(x) * f) / f
    g, _, d = f"{r:.{n}f}".partition(".")
    g = re.sub(r"(?<=\d)(?=(\d{3})+$)", "’", g)
    return ("−" if x < 0 and r else "") + g + ("," + d.rstrip("0") if d and int(d) else "")


def hms(sek):
    """Zeitdauer wie js/zeit.js (zeitformat-2.0): «1 h 40 min», ab 10 min ganze Minuten, darunter mit Sekunden."""
    r = js_runden(abs(sek or 0))
    if r < 600:
        m, x = divmod(r, 60)
        return f"{m} min {x} sek" if m and x else f"{m} min" if m else f"{x} sek" if x else "0 min"
    mm = js_runden(r / 60)
    h, mi = divmod(mm, 60)
    return f"{h} h {mi} min" if h and mi else f"{h} h" if h else f"{mi} min"


def sp_key(s):
    return s if s in ("schwimm", "rad", "lauf") else "andere"


def montag(d):
    return d - timedelta(days=d.weekday())


def fenster(heute, key, versatz):
    n, art = ZR[key]
    if art == "tag":
        ende = heute - timedelta(days=versatz * n)
        return ende - timedelta(days=n - 1), ende
    m0 = montag(heute) - timedelta(days=7 * n * versatz)
    return m0 - timedelta(days=7 * (n - 1)), m0 + timedelta(days=6)


def summen(einh, von, bis, sport):
    t = {"s": 0, "km": 0.0, "hm": 0.0, "tl": 0.0}
    for a in einh:
        d = date.fromisoformat(a["date"])
        if von <= d <= bis and (not sport or sp_key(a["sport"]) == sport):
            t["s"] += a["mv"] if a["mv"] is not None else (a["dur"] or 0)
            t["km"] += a["km"] or 0
            t["hm"] += a["hm"] or 0
            t["tl"] += a["tss"] or 0
    return t


def anzeige(m, v):
    """(Zahl, Einheit) wie die grosse Kennzahl."""
    if m == "s":
        return hms(v), ""
    if m == "km":
        return zahl(v, 0 if v >= 100 else 1), "km"
    if m == "hm":
        return zahl(v), "m"
    return zahl(v), "TL"


def kurz_ø(m, v):
    a, e = anzeige(m, v)
    return f"{a} {e}".strip()


def kandidaten(m, v):
    """Anzeigen, die für v zulässig sind: die Seite summiert Fliesskommazahlen in anderer Reihenfolge als dieses Skript, an einer Rundungsgrenze (x,5) kann die letzte Stelle darum
    um eins abweichen. Zugelassen sind deshalb die Anzeigen von v und von v ± 1e-6."""
    return {anzeige(m, w) for w in (v - 1e-6, v, v + 1e-6)}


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

        def neue_seite(ctx, farbe=None):
            s = ctx.new_page()
            if farbe:
                s.emulate_media(color_scheme=farbe)
            s.on("console", lambda m: konsole.append(m.text) if m.type == "error" and "ERR_FAILED" not in m.text and "Failed to load resource" not in m.text else None)
            s.on("pageerror", lambda e: konsole.append(f"Seitenfehler: {e}"))
            s.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
            s.goto(f"http://127.0.0.1:{port}/demo.html#analyse")
            s.wait_for_selector("[data-an-sport]", timeout=15000)
            s.wait_for_timeout(600)
            return s

        def oeffnen(s):
            s.locator('[data-ziel="umfang"]').scroll_into_view_if_needed()
            s.locator('[data-ziel="umfang"]').click()
            s.wait_for_selector('#v59-ov [data-um="daten"]', timeout=8000)
            s.locator('#v59-ov [data-um="daten"]').click()
            s.wait_for_selector('#v59-ov[data-art="trainingsdaten"] .td-plot', timeout=8000)
            s.wait_for_timeout(250)

        def sportwahl(s, k):
            s.locator('#v59-ov [data-td="sport"]').click()
            s.wait_for_selector("#v59-ov .sv-sw-liste", timeout=5000)
            s.locator(f'#v59-ov [data-sv-w="{k}"]').click()
            s.wait_for_selector("#v59-ov .td-plot", timeout=5000)
            s.wait_for_timeout(150)

        ctx = br.new_context(viewport={"width": 430, "height": 932}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2)
        s = neue_seite(ctx)
        daten = s.evaluate("""() => { const C = V5UI.C; return { heute: C.iso(C.today), einheiten: C.D.activities.filter((a) => a.date).map((a) => ({ id: a.id, date: a.date, sport: a.sport, mv: typeof a.mv === 'number' ? a.mv : null,
          dur: typeof a.dur === 'number' ? a.dur : null, km: typeof a.km === 'number' ? a.km : null, hm: typeof a.hm === 'number' ? a.hm : null, tss: typeof a.tss === 'number' ? a.tss : null, start: a.start || '', name: a.name || '' })) }; }""")
        heute, einh = date.fromisoformat(daten["heute"]), daten["einheiten"]
        pruefe("Demo hat Einheiten für die Nachrechnung", len(einh) > 50, str(len(einh)))
        oeffnen(s)
        ov = s.locator("#v59-ov")

        # ---------- 2. Aufbau ----------
        mass = s.evaluate("""() => {
          const q = (x) => document.querySelector(x), cs = (x) => getComputedStyle(q(x)), px = (v) => parseFloat(v), r = (x) => q(x).getBoundingClientRect();
          const box = q('#v59-ov .te-box'), nav = r('#v59-ov .td-nav'), b = box.getBoundingClientRect(), z = [...document.querySelectorAll('#v59-ov .td-kz')].map((e) => e.getBoundingClientRect());
          return { titel: px(cs('#v59-ov .blatt-titel h2').fontSize), zrH: r('#v59-ov .td-zr button').height, pfeil: [r('#v59-ov .td-pfeil').width, r('#v59-ov .td-pfeil').height], kzH: z.map((e) => e.height), kzTeil: z.slice(1).map((e, i) => e.top - z[i].top),
            wert: px(cs('#v59-ov .td-kw b').fontSize), plot: r('#v59-ov .td-plot').height, rand: r('#v59-ov .td-wrap').right - r('#v59-ov .td-plot').right, achsRand: r('#v59-ov .td-wrap').right - r('#v59-ov .td-ax').right,
            kopfh: box.style.getPropertyValue('--sv-kopfh'), erwartet: Math.round(nav.bottom - b.top + box.scrollTop + 10), hg: getComputedStyle(box).backgroundImage, ueber: box.scrollWidth - box.clientWidth };
        }""")
        pruefe("Titel 18 px", mass["titel"] == 18, str(mass["titel"]))
        pruefe("Umschalter: Knopf 26 px hoch (Massstab ×1,094)", abs(mass["zrH"] - 26 * Z) < 1, str(mass["zrH"]))
        pruefe("Pfeile ‹ › 32 × 32 (Massstab ×1,094)", abs(mass["pfeil"][0] - 32 * Z) < 1 and abs(mass["pfeil"][1] - 32 * Z) < 1, str(mass["pfeil"]))
        pruefe("vier Kennzahlzeilen, je 40 px hoch, Teilung 42 (Massstab ×1,094)", len(mass["kzH"]) == 4 and all(abs(h - 40 * Z) < 1 for h in mass["kzH"]) and all(abs(t - 42 * Z) < 1 for t in mass["kzTeil"]), f"{mass['kzH']} {mass['kzTeil']}")
        pruefe("Kennzahl 20 px, Kurve 205 px hoch, Rand rechts für die Zahlen 30 px (Kurve und Achse), Massstab ×1,094", mass["wert"] == 20 and abs(mass["plot"] - 205 * Z) < 1 and abs(mass["rand"] - 30 * Z) < 2 and abs(mass["achsRand"] - 30 * Z) < 2, str(mass))
        pruefe("Kopfstreifen: --sv-kopfh gleich der gemessenen Höhe (±1), Verlauf am Blatt", mass["kopfh"].endswith("px") and abs(int(mass["kopfh"][:-2]) - mass["erwartet"]) <= 1 and "linear-gradient" in mass["hg"], f"{mass['kopfh']} / {mass['erwartet']}")
        pruefe("Blatt läuft nicht über den Rand", mass["ueber"] <= 1, str(mass["ueber"]))
        s.screenshot(path=str(BILDER / "blatt-3m-dunkel.png"))

        # ---------- 1. Nachrechnung ----------
        def lesen():
            kz = {}
            for m in ("km", "s", "hm", "tl"):
                z = ov.locator(f'[data-td-m="{m}"]')
                grosse = z.locator(".td-kw b").inner_text()
                einheit = z.locator(".td-kw i").inner_text() if z.locator(".td-kw i").count() else ""
                pw = re.sub(r"\s+", " ", z.locator(".td-pw").inner_text()).strip()
                kz[m] = (grosse, einheit, pw)
            return kz

        def erwartung(key, sport, versatz, auswahl=None):
            von, bis = fenster(heute, key, versatz)
            erste = min((date.fromisoformat(a["date"]) for a in einh if not sport or sp_key(a["sport"]) == sport), default=None)
            t = summen(einh, von, bis, sport)
            tage = 0
            if erste:
                v0, b0 = max(erste, von), min(bis, heute)
                tage = 0 if b0 < v0 else (b0 - v0).days + 1
            return t, tage

        def vergleiche(name, key, sport, versatz=0, summe=None):
            t, tage = erwartung(key, sport, versatz)
            if summe is not None:
                t = summe
            ist = lesen()
            for m in ("km", "s", "hm", "tl"):
                a, e = anzeige(m, t[m])
                pw_ok = {f"Ø {x} {y} je Woche".replace("  ", " ") for x, y in kandidaten(m, t[m] / tage * 7)} if tage >= 7 else {""}
                pruefe(f"{name} {m}: {a} {e}" + (f", Ø {kurz_ø(m, t[m] / tage * 7)} je Woche" if tage >= 7 else ", ohne Ø"), (ist[m][0], ist[m][1]) in kandidaten(m, t[m]) and (ist[m][2] in pw_ok if summe is None else True), f"Seite {ist[m]}")

        gewaehlt = ""
        for sp, name in (("", "Alle"), ("rad", "Rad"), ("lauf", "Laufen"), ("schwimm", "Schwimmen")):
            if sp != gewaehlt:
                sportwahl(s, sp)
                gewaehlt = sp
            for key in ("1M", "3M", "6M", "1J"):
                ov.locator(f'[data-td-zr="{key}"]').click()
                s.wait_for_timeout(120)
                vergleiche(f"{name} {key}", key, SPORTEN[sp])
        sportwahl(s, "")
        ov.locator('[data-td-zr="3M"]').click()
        s.wait_for_timeout(120)

        # früherer Zeitraum
        z0 = ov.locator(".td-zt").inner_text()
        ov.locator('[data-td-nav="1"]').click()
        s.wait_for_timeout(150)
        pruefe("‹: Datumsleiste zeigt den früheren Zeitraum", ov.locator(".td-zt").inner_text() != z0 and ov.locator('[data-td-nav="-1"]').is_enabled())
        vergleiche("Alle 3M früher", "3M", None, 1)
        ov.locator('[data-td-nav="-1"]').click()
        s.wait_for_timeout(150)
        pruefe("›: Datumsleiste wieder wie zuvor", ov.locator(".td-zt").inner_text() == z0)

        # ---------- gewählter Tag (1M) und gewählte Woche (3M) ----------
        def datum_aus(text):
            m = re.search(r"(\d{1,2})\. (\w+) (\d{4})", text)
            return date(int(m.group(3)), MONATE[m.group(2)], int(m.group(1))) if m and m.group(2) in MONATE else None

        ov.locator('[data-td-zr="1M"]').click()
        s.wait_for_timeout(150)
        plot = ov.locator(".td-plot")
        box = plot.bounding_box()
        s.mouse.click(box["x"] + box["width"] * 0.62, box["y"] + box["height"] * 0.5)
        s.wait_for_timeout(200)
        i = math.floor(0.62 * 30)
        tag = heute - timedelta(days=29 - i)
        pruefe("Tag gewählt: Datumsleiste zeigt den Tag mit Wochentag", datum_aus(ov.locator(".td-zt").inner_text()) == tag and re.match(r"^(Mo|Di|Mi|Do|Fr|Sa|So)\.", ov.locator(".td-zt").inner_text()) is not None, f"{ov.locator('.td-zt').inner_text()} / {tag}")
        t = summen(einh, tag, tag, None)
        vergleiche(f"Tag {tag}", "1M", None, 0, summe=t)
        liste = [a for a in einh if a["date"] == tag.isoformat()]
        liste.sort(key=lambda a: a["start"])
        zeilen = ov.locator(".td-a")
        pruefe(f"Tag gewählt: {len(liste)} Einheiten in der Liste", zeilen.count() == len(liste), f"{zeilen.count()}")
        if liste and zeilen.count() == len(liste):
            ok = True
            for k, a in enumerate(liste):
                z = zeilen.nth(k)
                det = re.sub(r"\s+", " ", z.locator(".td-ad").inner_text())
                ok = ok and (a["name"] or "") in z.locator(".td-an b").inner_text() and (not a["start"] or det.startswith(a["start"])) and (not a["tss"] or a["tss"] <= 0 or f"{js_runden(a['tss'])} TL" in det)
            pruefe("… je Zeile Name, Start, TL stimmen mit den Einheiten überein", ok, str(zeilen.all_inner_texts())[:200])
            fl = s.evaluate("() => { const e = document.querySelector('#v59-ov .td-a'); const c = getComputedStyle(e); return [e.getBoundingClientRect().height, c.backgroundColor, c.borderTopWidth]; }")
            pruefe("… Zeile ohne Karte (Grund durchsichtig), Tippfläche ≥ 44 px", fl[1] in ("rgba(0, 0, 0, 0)", "transparent") and fl[0] >= 44, str(fl))
            s.screenshot(path=str(BILDER / "blatt-1m-tag-dunkel.png"))
        pruefe("Tag gewählt: unten «Auswahl zurücksetzen», Marke und gewählter Punkt", ov.locator('[data-td="reset"]').count() == 1 and ov.locator(".td-mark:not([hidden])").count() == 1 and ov.locator(".td-pkt.td-sel").count() == 1)
        # Pfeiltaste
        plot.focus()
        s.keyboard.press("ArrowLeft")
        s.wait_for_timeout(120)
        pruefe("Pfeiltaste links: Vortag in der Datumsleiste", datum_aus(ov.locator(".td-zt").inner_text()) == tag - timedelta(days=1), ov.locator(".td-zt").inner_text())
        ov.locator('[data-td="reset"]').click()
        s.wait_for_timeout(150)
        pruefe("Zurücksetzen: Datumsleiste wieder mit dem Zeitraum, Hinweis statt Liste, Sportart unten", " – " in ov.locator(".td-zt").inner_text() and ov.locator(".td-hinweis").count() == 1 and ov.locator(".td-auswahl").count() == 0 and ov.locator('[data-td="sport"]').count() == 1, ov.locator(".td-zt").inner_text())

        ov.locator('[data-td-zr="3M"]').click()
        s.wait_for_timeout(150)
        box = plot.bounding_box()
        s.mouse.click(box["x"] + box["width"] * 0.9, box["y"] + box["height"] * 0.5)
        s.wait_for_timeout(200)
        i = math.floor(0.9 * 13)
        mo = montag(heute) - timedelta(days=7 * (12 - i))
        so = mo + timedelta(days=6)
        zt = ov.locator(".td-zt").inner_text()
        m = re.match(r"Woche (\d{1,2})\. (\S+) – (\d{1,2})\. (\S+)$", zt)
        ok = bool(m) and date(mo.year, KURZ.get(m.group(2), 0) or 1, int(m.group(1))).month == mo.month and int(m.group(1)) == mo.day and int(m.group(3)) == so.day and KURZ.get(m.group(4)) == so.month
        pruefe(f"Woche gewählt: Datumsleiste «Woche {mo.day}. … – {so.day}. …»", ok, zt)
        vergleiche(f"Woche {mo}", "3M", None, 0, summe=summen(einh, mo, so, None))
        n_w = len([a for a in einh if mo <= date.fromisoformat(a["date"]) <= so])
        pruefe(f"Woche gewählt: {n_w} Einheiten in der Liste", ov.locator(".td-a").count() == n_w, str(ov.locator(".td-a").count()))
        if n_w:
            ov.locator(".td-a").first.click()
            s.wait_for_selector("#ex:not([hidden])", timeout=8000)
            pruefe("Antippen einer Einheit öffnet ihre Analyse", s.locator("#ex").is_visible())
            s.locator("#ex-close").click()
            s.wait_for_timeout(250)
            pruefe("Danach ist das Blatt mit der Auswahl noch da", ov.locator(".td-plot").is_visible() and ov.locator(".td-pkt.td-sel").count() == 1)
        ov.locator('[data-td="reset"]').click()
        s.wait_for_timeout(120)

        # ---------- 3. Kennzahl wählen ----------
        for m, achse_h in (("km", False), ("s", True), ("hm", False), ("tl", False)):
            ov.locator(f'[data-td-m="{m}"]').click()
            s.wait_for_timeout(150)
            ax = " ".join(ov.locator(".td-yl").all_inner_texts())
            pruefe(f"Kennzahl {m} gewählt: gewählt markiert, Achse {'mit' if achse_h else 'ohne'} «h»", ov.locator(f'[data-td-m="{m}"]').get_attribute("aria-pressed") == "true" and ((" h" in ax) == achse_h), ax)
        s.screenshot(path=str(BILDER / "blatt-3m-last.png"))

        # schmale Telefone: lange Zeiten («131 h 28 min») brechen die Zeile nicht und kürzen den Ø-Text nicht
        for breite in (360, 375):
            s.set_viewport_size({"width": breite, "height": 780})
            s.wait_for_timeout(250)
            for z in ("1J", "3M"):
                ov.locator(f'[data-td-zr="{z}"]').click()
                s.wait_for_timeout(150)
                r = s.evaluate("""() => [...document.querySelectorAll('#v59-ov .td-kz')].map((e) => { const p = e.querySelector('.td-pw'); return [e.getBoundingClientRect().height, p.scrollWidth > p.clientWidth + 1]; })""")
                pruefe(f"Breite {breite}, {z}: vier Zeilen je 40 px (auf schmalen Telefonen ohne Skalierung), kein gekürzter Ø-Text", len(r) == 4 and all(abs(h - 40) < 1 and not k for h, k in r), str(r))
        s.set_viewport_size({"width": 430, "height": 932})
        s.wait_for_timeout(200)

        # Sportwahl und Zurück
        ov.locator('[data-td="sport"]').click()
        s.wait_for_selector("#v59-ov .sv-sw-liste", timeout=5000)
        ov.locator(".btn-zurueck").click()
        s.wait_for_selector("#v59-ov .td-plot", timeout=5000)
        pruefe("Zurück aus der Sportwahl: Blatt wieder da, Kopfstreifen gesetzt", ov.locator(".te-box").evaluate("e => e.style.getPropertyValue('--sv-kopfh')").endswith("px"))
        t = ov.inner_text()
        pruefe("kein NaN oder undefined im Blatt", not KEIN_MUELL.search(t), t[:160])

        # ---------- 4. hell ----------
        hell = neue_seite(ctx, farbe="light")
        oeffnen(hell)
        hell.locator('[data-td-zr="1M"]').click()
        hell.wait_for_timeout(150)
        h = hell.locator("#v59-ov .td-plot").bounding_box()
        hell.mouse.click(h["x"] + h["width"] * 0.62, h["y"] + h["height"] * 0.5)
        hell.wait_for_timeout(200)
        hell.screenshot(path=str(BILDER / "blatt-1m-tag-hell.png"))
        pruefe("hell: Blatt läuft nicht über den Rand, Einheit sichtbar oder Hinweis «Keine Einheit»", hell.evaluate("() => { const b = document.querySelector('#v59-ov .te-box'); return b.scrollWidth <= b.clientWidth + 1; }")
               and (hell.locator("#v59-ov .td-a").count() >= 1 or hell.locator("#v59-ov .td-leer-text").count() == 1))
        ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK TRAININGSDATEN-ENDUCO: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
