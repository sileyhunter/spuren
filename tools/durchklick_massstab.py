"""Durchklick-Test Massstab ×1,094 (V9.99.88, massstab-430-1.0): Analyse-Tab und die Blätter Training Status, Sportwahl, Trainingsdaten, Check-in (Übersicht und Regler) und Monitoring.
Chrome headless gegen demo.html (erfundene Demo-Daten), dunkel und hell.

Aufruf im Repository: python3 -I tools/durchklick_massstab.py [Ordner für Bilder]
Hintergrund: Die enduco-Bilder stammen von einem iPhone mit 430 pt Breite (1290 Pixel). Die Seite rechnete bisher mit 393 pt, darum war alles 9 % zu klein. Der Analyse-Tab und die Blätter
werden darum mit CSS-zoom um den Faktor --massstab skaliert: 1,094 ab 428 px Breite (das Telefon), 1,05 ab 414 px, darunter 1 (die Inhaltsbreite bleibt so mindestens 393 px).
Geprüft wird:
 1. Faktor je Breite (430, 428, 414, 393, 375, 360): --massstab und zoom des Analyse-Tabs, Inhaltsbreite (Breite / Faktor, nie unter 393 px ausser auf schmaleren Telefonen), sichtbare Höhe der
    Sport-Pille = Faktor × CSS-Höhe, berechnete Schriftgrösse unverändert, nichts läuft nach rechts über.
 2. Blätter bei 430 px: Rahmen unskaliert (Breite des Telefons, unten bündig, nicht höher als Fenster − 28), Innenabstand 18 × Faktor, Inhalt sichtbar um den Faktor grösser; Ø-Text in
    «Trainingsdaten» (1J) nicht gekürzt; der Griff zieht das Blatt auch skaliert zu; Kopfstreifen (--sv-kopfh) stimmt mit der Messung überein.
 3. Zeiger unter zoom: Klick in die Monitoring-Grafik wählt genau den Tag, auf den geklickt wurde (links, Mitte, rechts, Viertel); Regler im Check-in: Klick links = 1, Mitte = 4, rechts = 7.
 4. Hell wie dunkel gleiche Masse; keine Konsolenfehler.
Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading
from datetime import date, timedelta

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_massstab")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG
KEIN_MUELL = re.compile(r"NaN|undefined|Infinity|\[object")
# (Breite, Höhe, erwarteter Faktor)
BREITEN = [(430, 932, 1.094), (428, 926, 1.094), (414, 896, 1.05), (393, 852, 1.0), (375, 812, 1.0), (360, 780, 1.0)]
Z = 1.094
MON = ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sept.", "Okt.", "Nov.", "Dez."]
MV = {"x0": 4, "x1": 326, "w": 357}   # Zeichenfläche der Monitoring-Grafik wie js/erholung-ui.js (Einheiten des SVG)
ARTEN = {"statusverlauf": "status-verlauf", "checkin": "checkin-ueb", "monitoring": "monitoring"}


def main():
    fehler, schritte = [], []

    def pruefe(name, ok, info=""):
        schritte.append(name)
        if not ok:
            fehler.append(f"{name} {info}".strip())

    def nah(a, b, tol=1.0):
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

        def neue_seite(breite=430, hoehe=932, farbe="dark", ziel="#analyse"):
            ctx = br.new_context(viewport={"width": breite, "height": hoehe}, color_scheme=farbe, service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=1)
            s = ctx.new_page()
            s.on("console", lambda m: konsole.append(m.text) if m.type == "error" and "ERR_FAILED" not in m.text and "Failed to load resource" not in m.text else None)
            s.on("pageerror", lambda e: konsole.append(f"Seitenfehler: {e}"))
            s.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
            s.goto(f"http://127.0.0.1:{port}/demo.html{ziel}")
            s.wait_for_selector("[data-an-sport]" if ziel == "#analyse" else "#leiste button", state="visible", timeout=20000)
            s.wait_for_timeout(900)
            return ctx, s

        def kopfmasse(s):
            return s.evaluate("""() => { const v = document.querySelector('#view-analyse'), cs = getComputedStyle(v), p = v.querySelector('.v7-an-sport'), pc = getComputedStyle(p), z = v.querySelector('.v7-kartenpaar .v7-k-gross'), zb = v.querySelector('.v7-k-zahlen b');
              return { var: getComputedStyle(document.documentElement).getPropertyValue('--massstab').trim(), zoom: parseFloat(cs.zoom), inhalt: v.offsetWidth, pilleSicht: p.getBoundingClientRect().height, pilleCss: parseFloat(pc.height),
                schrift: z ? getComputedStyle(z).fontSize : null, zahl: zb ? parseFloat(getComputedStyle(zb).fontSize) : null, ueber: document.scrollingElement.scrollWidth - document.scrollingElement.clientWidth }; }""")

        # ---------- 1. Faktor je Breite ----------
        schrift430 = None
        for breite, hoehe, soll in BREITEN:
            ctx, s = neue_seite(breite, hoehe)
            m = kopfmasse(s)
            if breite == 430:
                schrift430 = m["schrift"]
            pruefe(f"{breite} px: --massstab {soll} und zoom des Analyse-Tabs {soll}", abs(float(m["var"] or 0) - soll) < 0.001 and abs(m["zoom"] - soll) < 0.001, str(m))
            pruefe(f"{breite} px: Inhaltsbreite {breite / soll:.0f} (ab 430 nie unter 393, ab 428 nie unter 391)", nah(m["inhalt"], breite / soll, 1.5) and (m["inhalt"] >= 391 or breite < 428), str(m["inhalt"]))
            pruefe(f"{breite} px: Sport-Pille sichtbar {soll}-mal so hoch wie ihr CSS-Mass", nah(m["pilleSicht"], m["pilleCss"] * soll, 0.6), f"{m['pilleSicht']:.1f} / {m['pilleCss']}")
            pruefe(f"{breite} px: berechnete Schriftgrösse der Paar-Zahlen unverändert (20 px wie bei 430)", m["schrift"] == schrift430 == "20px", f"{m['schrift']} / {schrift430}")
            erw_zahl = min(max(0.046 * breite / soll, 16), 21)   # clamp(16px, 4.6vw / Faktor, 21px): sichtbar 4,6 vw, nicht doppelt gezoomt
            pruefe(f"{breite} px: Zahl der Karten sichtbar {erw_zahl * soll:.1f} px (4,6 vw, nicht ein zweites Mal um den Faktor grösser)", m["zahl"] is not None and nah(m["zahl"], erw_zahl, 0.1), str(m["zahl"]))
            pruefe(f"{breite} px: nichts läuft nach rechts über", m["ueber"] <= 1, str(m["ueber"]))
            pruefe(f"{breite} px: Zahlen ohne NaN oder undefined", not KEIN_MUELL.search(s.locator("#view-analyse").inner_text()))
            if breite in (430, 414, 360):
                s.screenshot(path=str(BILDER / f"analyse-{breite}.png"))
            ctx.close()

        # ---------- 2. Blätter bei 430 ----------
        ctx, s = neue_seite()
        daten = s.evaluate("() => ({ heute: V5UI.C.iso(V5UI.C.today) })")
        heute = date.fromisoformat(daten["heute"])

        def box_masse(s):
            return s.evaluate("""() => { const b = document.querySelector('#v59-ov .te-box'), r = b.getBoundingClientRect(), cs = getComputedStyle(b), t = b.querySelector('.blatt-titel');
              return { w: r.width, bottom: r.bottom, h: r.height, vh: window.innerHeight, pl: parseFloat(cs.paddingLeft), pt: parseFloat(cs.paddingTop), zoomBox: parseFloat(cs.zoom), zoomKind: t ? parseFloat(getComputedStyle(t).zoom) : null,
                ueber: b.scrollWidth - b.clientWidth, kopfh: parseFloat(b.style.getPropertyValue('--sv-kopfh')) || null }; }""")

        def blatt_pruefen(s, name, art, mit_kopfh=False):
            ov = s.locator("#v59-ov")
            pruefe(f"{name}: Blatt-Art «{art}»", ov.get_attribute("data-art") == art, str(ov.get_attribute("data-art")))
            m = box_masse(s)
            pruefe(f"{name}: Rahmen unskaliert (Breite 430, unten bündig, höchstens Fenster − 28)", nah(m["w"], 430, 1) and nah(m["bottom"], m["vh"], 1) and m["h"] <= m["vh"] - 28 + 1 and m["zoomBox"] == 1, str(m))
            pruefe(f"{name}: Inhalt um {Z} skaliert, Innenabstand links {18 * Z:.1f}, oben {12 * Z:.1f} (Check-in-Übersicht 13 × {Z})", abs(m["zoomKind"] - Z) < 0.001 and nah(m["pl"], 18 * Z, 0.2) and nah(m["pt"], (13 if art == "checkin-ueb" else 12) * Z, 0.2), str(m))
            pruefe(f"{name}: nichts läuft nach rechts über", m["ueber"] <= 1, str(m["ueber"]))
            if mit_kopfh:
                erw = s.evaluate("""() => { const b = document.querySelector('#v59-ov .te-box'), bb = b.getBoundingClientRect(), n = b.querySelector('.v7-nav, .sv-nav, [data-sv-nav], .td-nav, .er-nav');
                  return n ? Math.round(n.getBoundingClientRect().bottom - bb.top + b.scrollTop + 10) : null; }""")
                pruefe(f"{name}: Kopfstreifen --sv-kopfh gesetzt ({m['kopfh']}, Messung {erw})", m["kopfh"] is not None and m["kopfh"] > 40 and (erw is None or nah(m["kopfh"], erw, 2)), f"{m['kopfh']} / {erw}")
            return m

        for ziel, art in ARTEN.items():
            s.locator(f'#view-analyse .v7-karte[data-ziel="{ziel}"]').first.scroll_into_view_if_needed()
            s.locator(f'#view-analyse .v7-karte[data-ziel="{ziel}"]').first.click()
            s.wait_for_selector("#v59-ov .te-box", timeout=8000)
            s.wait_for_timeout(450)
            blatt_pruefen(s, f"Blatt «{ziel}»", art, mit_kopfh=ziel in ("statusverlauf", "monitoring"))
            s.screenshot(path=str(BILDER / f"blatt-{ziel}.png"))
            s.locator("#v59-ov .btn-zurueck").first.click()
            s.wait_for_timeout(350)

        # Sportwahl
        s.locator("[data-an-sport]").click()
        s.wait_for_selector("[data-sv-w]", timeout=8000)
        s.wait_for_timeout(300)
        blatt_pruefen(s, "Blatt «Sportart»", "sport-wahl")
        s.screenshot(path=str(BILDER / "blatt-sportwahl.png"))
        s.locator('[data-sv-w=""]').click()
        s.wait_for_function("document.querySelectorAll('[data-sv-w]').length === 0", timeout=8000)
        s.wait_for_timeout(300)

        # Trainingsdaten: Ø-Text in 1J, 3M nicht gekürzt
        s.locator('[data-ziel="umfang"]').scroll_into_view_if_needed()
        s.locator('[data-ziel="umfang"]').click()
        s.wait_for_selector('#v59-ov [data-um="daten"]', timeout=8000)
        s.locator('#v59-ov [data-um="daten"]').click()
        s.wait_for_selector('#v59-ov[data-art="trainingsdaten"]', timeout=8000)
        s.wait_for_timeout(450)
        blatt_pruefen(s, "Blatt «Trainingsdaten»", "trainingsdaten", mit_kopfh=True)
        for z in ("1J", "3M"):
            s.locator(f'#v59-ov [data-td-zr="{z}"]').click()
            s.wait_for_timeout(200)
            r = s.evaluate("""() => [...document.querySelectorAll('#v59-ov .td-kz')].map((e) => { const p = e.querySelector('.td-pw'); return [e.getBoundingClientRect().height, p.scrollWidth > p.clientWidth + 1]; })""")
            pruefe(f"Trainingsdaten {z}: vier Zeilen je {40 * Z:.1f} hoch, Ø-Text nicht gekürzt", len(r) == 4 and all(nah(h, 40 * Z, 1) and not k for h, k in r), str(r))
        s.screenshot(path=str(BILDER / "blatt-trainingsdaten.png"))
        s.locator("#v59-ov .btn-zurueck").first.click()
        s.wait_for_timeout(300)
        s.keyboard.press("Escape")
        s.wait_for_timeout(300)

        # ---------- 3a. Zeiger unter zoom: Klick in die Monitoring-Grafik ----------
        s.locator('#view-analyse .v7-karte[data-ziel="monitoring"]').first.scroll_into_view_if_needed()
        s.locator('#view-analyse .v7-karte[data-ziel="monitoring"]').first.click()
        s.wait_for_selector("#v59-ov .er-mon", timeout=8000)
        s.wait_for_timeout(500)

        def tag_nach_klick(anteil):
            box = s.locator("#v59-ov .er-mon").bounding_box()
            vx = MV["x0"] + anteil * (MV["x1"] - MV["x0"])
            s.mouse.click(box["x"] + box["width"] * vx / MV["w"], box["y"] + box["height"] * 0.5)
            s.wait_for_timeout(250)
            t = s.locator("#v59-ov .mo-tl small").inner_text().strip()
            mm = re.search(r"(\d+)\.\s+(\S+)$", t)
            tag, mon = int(mm.group(1)), MON.index(mm.group(2)) + 1
            jahr = heute.year if mon <= heute.month else heute.year - 1
            return date(jahr, mon, tag)

        erster, letzter = tag_nach_klick(0.0), tag_nach_klick(1.0)
        spanne = (letzter - erster).days
        pruefe(f"Monitoring: Klick ganz links und ganz rechts wählen den ersten und letzten Tag ({erster} … {letzter}, {spanne} Tage)", spanne >= 20 and letzter <= heute, str(spanne))
        for a in (0.25, 0.5, 0.75):
            tag = tag_nach_klick(a)
            exakt = a * spanne
            erw = erster + timedelta(days=int(exakt + 0.5))
            toleranz = 1 if abs((exakt % 1) - 0.5) < 0.12 else 0
            pruefe(f"Monitoring: Klick bei {int(a * 100)} % wählt {erw} (±{toleranz} Tag) und nicht einen anderen Tag", abs((tag - erw).days) <= toleranz, f"{tag} / {erw}")

        # Griff: Ziehen am oberen Rand schliesst das skalierte Blatt
        box = s.locator("#v59-ov .te-box").bounding_box()
        s.mouse.move(box["x"] + box["width"] / 2, box["y"] + 10)
        s.mouse.down()
        for dy in range(10, 200, 20):
            s.mouse.move(box["x"] + box["width"] / 2, box["y"] + dy)
            s.wait_for_timeout(16)
        s.mouse.up()
        s.wait_for_timeout(500)
        pruefe("Griff: Ziehen am oberen Rand schliesst das Blatt", s.locator("#v59-ov .te-box").count() == 0 or s.locator("#v59-ov").is_hidden())

        # ---------- 3b. Regler im Check-in ----------
        s.locator('#view-analyse .v7-karte[data-ziel="checkin"]').first.scroll_into_view_if_needed()
        s.locator('#view-analyse .v7-karte[data-ziel="checkin"]').first.click()
        s.wait_for_selector("#v59-ov .cu-karte", timeout=8000)
        s.wait_for_timeout(300)
        if s.locator('#v59-ov [data-ci="blatt"]').count():
            s.locator('#v59-ov [data-ci="blatt"]').click()
            s.wait_for_selector("#v59-ov .ci-range", timeout=8000)
            s.wait_for_timeout(300)
            m = blatt_pruefen(s, "Blatt «Check-in» (Regler)", "checkin")
            reg = s.locator("#v59-ov .ci-range").first
            for a, soll in ((0.02, 1), (0.5, 4), (0.98, 7)):
                b = reg.bounding_box()
                s.mouse.click(b["x"] + b["width"] * a, b["y"] + b["height"] / 2)
                s.wait_for_timeout(120)
                pruefe(f"Regler: Klick bei {int(a * 100)} % der Spur setzt {soll}", int(reg.input_value()) == soll, reg.input_value())
            s.screenshot(path=str(BILDER / "blatt-regler.png"))
        else:
            pruefe("Check-in-Blatt mit Reglern erreichbar", False, "Schaltfläche data-ci=blatt fehlt")
        ctx.close()

        # ---------- 4. Hell: gleiche Masse ----------
        ctx, s = neue_seite(430, 932, "light")
        m = kopfmasse(s)
        pruefe("hell: Faktor 1,094, Inhaltsbreite 393, nichts läuft über", abs(m["zoom"] - Z) < 0.001 and nah(m["inhalt"], 430 / Z, 1.5) and m["ueber"] <= 1, str(m))
        s.screenshot(path=str(BILDER / "analyse-hell.png"))
        s.locator('#view-analyse .v7-karte[data-ziel="statusverlauf"]').first.click()
        s.wait_for_selector("#v59-ov .te-box", timeout=8000)
        s.wait_for_timeout(450)
        blatt_pruefen(s, "hell: Blatt «Training Status»", "status-verlauf", mit_kopfh=True)
        s.screenshot(path=str(BILDER / "blatt-status-hell.png"))
        ctx.close()
        br.close()
    srv.shutdown()
    pruefe("keine Konsolenfehler", not konsole, "; ".join(konsole[:5]))
    print(f"DURCHKLICK MASSSTAB: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
