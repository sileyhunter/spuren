"""Durchklick-Test Massstab ×1,094 überall (V9.99.100, massstab-430-2.0): Heute, Kalender, Plan, Profil, die Bedienelemente der Karte und die Blätter.
Chrome headless gegen demo.html (erfundene Demo-Daten), dunkel und hell.

Aufruf im Repository: python3 -I tools/durchklick_massstab_ueberall.py [Ordner für Bilder]
Hintergrund: Nach dem Analyse-Tab (V9.99.88) gilt der Faktor jetzt für alle Ansichten (Silas, 14.12.2026: «Ja, überall ×1,094»): 1,094 ab 428 px Breite, 1,05 ab 414 px, darunter 1.
Der Blatt-Rahmen und die Karte selbst (MapLibre) bleiben unskaliert. Geprüft wird je Breite (430, 428, 414, 393, 375):
 1. zoom der Ansichten Heute, Kalender, Plan, Profil und des Kopfes = Faktor; Karte (#map) bleibt 1, Bedienpanel und Knöpfe der Karte = Faktor; Inhaltsbreite = Breite / Faktor.
 2. sichtbare Grösse = Faktor × Grösse bei 393 px (Kacheln auf Heute, Wochenstreifen im Kalender), nichts läuft nach rechts über, kein NaN/undefined.
 3. Kalender: der feste Streifen mit der Woche verdeckt den ersten Wochenkopf der Liste wie bei Faktor 1 (scroll-margin durch den Faktor geteilt).
 4. Karte: Knöpfe «Ebenen» und «Planen» im Bild und antippbar, Leiste unten liegt über der unteren Leiste (keine Überdeckung), die Karte füllt weiter die Breite.
 5. Blatt «Optionen für heute»: Rahmen unskaliert (Breite des Telefons, unten bündig, nicht höher als Fenster − 28), Inhalt um den Faktor skaliert, Innenabstand 18 × Faktor, nichts läuft über.
 6. Hell wie dunkel gleiche Masse; keine Konsolenfehler.
Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_massstab_ueberall")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG
KEIN_MUELL = re.compile(r"NaN|undefined|Infinity|\[object")
BREITEN = [(430, 932, 1.094), (428, 926, 1.094), (414, 896, 1.05), (393, 852, 1.0), (375, 812, 1.0)]
GRUPPEN = ["heute", "kalender", "plan", "profil"]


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
    mass393 = {}
    kal = {}       # V9.99.101: (Farbe, Breite) → (Versatz des Wochenkopfs durch den Faktor geteilt, Messung)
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

        def neue_seite(breite, hoehe, farbe="dark"):
            ctx = br.new_context(viewport={"width": breite, "height": hoehe}, color_scheme=farbe, service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", has_touch=True, is_mobile=True, device_scale_factor=1)
            s = ctx.new_page()
            s.on("console", lambda m: konsole.append(m.text) if m.type == "error" and "ERR_FAILED" not in m.text and "Failed to load resource" not in m.text else None)
            s.on("pageerror", lambda e: konsole.append(f"Seitenfehler: {e}"))
            s.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
            s.goto(f"http://127.0.0.1:{port}/demo.html")
            s.wait_for_selector("#map canvas", state="attached", timeout=20000)
            s.wait_for_timeout(900)
            return ctx, s

        def gruppe(s, g):
            s.locator(f'nav.leiste [data-gruppe="{g}"]').click()
            s.wait_for_timeout(900)

        for farbe in ("dark", "light"):
            for breite, hoehe, soll in BREITEN:
                if farbe == "light" and breite not in (430, 393):
                    continue
                tag = f"{breite} px {farbe}"
                ctx, s = neue_seite(breite, hoehe, farbe)
                var = s.evaluate("() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--massstab'))")
                pruefe(f"{tag}: --massstab {soll}", abs(var - soll) < 0.001, str(var))

                # ---------- 1. + 2. Ansichten ----------
                for g in GRUPPEN:
                    gruppe(s, g)
                    m = s.evaluate("""(g) => { const v = document.querySelector('section.view:not([hidden])'), cs = getComputedStyle(v), h = document.querySelector('header.top'), hz = h ? parseFloat(getComputedStyle(h).zoom) : null;
                      const k = v.querySelector('.v6-kacheln > *, .k4-wbar, .pl-kopf, .pr-zeile, .v7-liste > *'), kr = k ? k.getBoundingClientRect() : null;
                      return { id: v.id, zoom: parseFloat(cs.zoom), inhalt: v.offsetWidth, sw: document.scrollingElement.scrollWidth, cw: document.scrollingElement.clientWidth, kopfZoom: hz, kh: kr ? kr.height : null, text: v.innerText }; }""", g)
                    pruefe(f"{tag}: Ansicht «{g}» zoom {soll}", abs(m["zoom"] - soll) < 0.001, str(m["zoom"]))
                    pruefe(f"{tag}: «{g}» Inhaltsbreite {breite / soll:.0f}", nah(m["inhalt"], breite / soll, 1.5), str(m["inhalt"]))
                    pruefe(f"{tag}: «{g}» nichts läuft nach rechts über", m["sw"] - m["cw"] <= 1, f"{m['sw']} / {m['cw']}")
                    pruefe(f"{tag}: «{g}» ohne NaN oder undefined", not KEIN_MUELL.search(m["text"]))
                    if g == "heute":
                        pruefe(f"{tag}: Kopf zoom {soll}", m["kopfZoom"] is None or abs(m["kopfZoom"] - soll) < 0.001, str(m["kopfZoom"]))
                    if m["kh"]:
                        if breite == 393:
                            mass393[(farbe, g)] = m["kh"]
                        elif (farbe, g) in mass393 and breite in (430, 428, 414):
                            pass   # Vergleich unten, wenn 393 gelaufen ist
                    if breite == 430 and farbe == "dark":
                        s.screenshot(path=str(BILDER / f"{g}-430.png"))
                    if g == "kalender":
                        k = s.evaluate("""() => { const kopf = document.querySelector('#view-kalender .k4-kopf'); if (!kopf) return null; const kb = kopf.getBoundingClientRect().bottom;
                          const wk = [...document.querySelectorAll('#view-kalender .k4-wk')].filter((e) => e.getBoundingClientRect().bottom > kopf.getBoundingClientRect().top + 1);
                          const w = wk[0] ? wk[0].getBoundingClientRect() : null; return { kopfBottom: kb, wkTop: w && w.top, wkBottom: w && w.bottom }; }""")
                        versatz = (k["wkTop"] - k["kopfBottom"]) / soll if k and k["wkTop"] is not None else None   # V9.99.101: wie weit der Wochenkopf unter dem festen Streifen liegt, hängt vom Wochentag ab (der Kalender rollt zum heutigen Tag); darum wird gegen Faktor 1 (375 px) verglichen, nicht gegen eine feste Zahl
                        kal[(farbe, breite)] = (versatz, k)

                # ---------- 4. Karte ----------
                gruppe(s, "karte")
                k = s.evaluate("""() => { const q = (sel) => document.querySelector(sel), z = (e) => (e ? parseFloat(getComputedStyle(e).zoom) : null), r = (e) => (e ? e.getBoundingClientRect() : null);
                  const nav = q('nav.leiste'), unten = q('#unten'), ctrl = q('.map-ctrl'), mapr = r(q('#map')), ebenen = q('#btn-layers'), rund = q('.rund-leiste');
                  const er = r(ebenen), hit = er ? document.elementFromPoint(er.left + er.width / 2, er.top + er.height / 2) : null;
                  return { zMap: z(q('#map')), zCtrl: z(ctrl), zUnten: z(unten), zRund: z(rund), rundRight: r(rund) && r(rund).right, zPanel: z(q('#view-karte > .panel')), mapW: mapr && mapr.width, ctrlRight: r(ctrl) && r(ctrl).right, untenBottom: r(unten) && r(unten).bottom, navTop: r(nav) && r(nav).top,
                    ebenenOk: !!(ebenen && hit && (hit === ebenen || ebenen.contains(hit))), ebenenIn: er && er.left >= 0 && er.right <= window.innerWidth, sw: document.scrollingElement.scrollWidth, cw: document.scrollingElement.clientWidth }; }""")
                pruefe(f"{tag}: Karte: #map bleibt unskaliert (zoom 1) und füllt die Breite", k["zMap"] == 1 and nah(k["mapW"], breite, 1.5), str(k))
                pruefe(f"{tag}: Karte: Bedienknöpfe, runde Knöpfe und Leiste unten zoom {soll}", abs(k["zCtrl"] - soll) < 0.001 and abs(k["zUnten"] - soll) < 0.001 and abs(k["zRund"] - soll) < 0.001, str(k))
                pruefe(f"{tag}: Karte: Knopf «Ebenen» im Bild und antippbar", k["ebenenIn"] and k["ebenenOk"], str(k))
                pruefe(f"{tag}: Karte: Bedienknöpfe rechts im Bild", k["ctrlRight"] is not None and k["ctrlRight"] <= breite + 1 and k["rundRight"] <= breite + 1, str((k["ctrlRight"], k["rundRight"])))
                pruefe(f"{tag}: Karte: Leiste unten überdeckt die untere Leiste nicht", k["untenBottom"] is not None and k["untenBottom"] <= k["navTop"] + 1, f"{k['untenBottom']} / {k['navTop']}")
                pruefe(f"{tag}: Karte: nichts läuft nach rechts über", k["sw"] - k["cw"] <= 1, f"{k['sw']} / {k['cw']}")
                if breite == 430 and farbe == "dark":
                    s.screenshot(path=str(BILDER / "karte-430.png"))
                    s.locator("#btn-plan").click()
                    s.wait_for_timeout(700)
                    p = s.evaluate("""() => { const e = document.querySelector('#planner'), r = e ? e.getBoundingClientRect() : null;
                      return r ? { l: r.left, r: r.right, b: r.bottom, vh: window.innerHeight, z: parseFloat(getComputedStyle(e).zoom), sw: document.scrollingElement.scrollWidth - document.scrollingElement.clientWidth } : null; }""")
                    pruefe("430 px dark: Planer im Bild (links ≥ 0, rechts ≤ Breite, unten ≤ Fenster)", p is not None and p["l"] >= -1 and p["r"] <= 431 and p["b"] <= p["vh"] + 1 and p["sw"] <= 1, str(p))
                    s.screenshot(path=str(BILDER / "karte-planer-430.png"))
                    s.locator("#btn-plan").click()   # Planer wieder zu, damit die untere Leiste frei ist
                    s.wait_for_timeout(500)
                    if not s.locator('nav.leiste [data-gruppe="heute"]').is_visible():
                        s.keyboard.press("Escape")
                        s.wait_for_timeout(500)

                # ---------- 5. Blatt «Optionen für heute» ----------
                gruppe(s, "heute")
                s.get_by_role("button", name=re.compile("Optionen")).first.click()
                s.wait_for_selector("#v59-ov:not([hidden]) .te-box", timeout=5000)
                s.wait_for_timeout(600)
                b = s.evaluate("""() => { const o = document.querySelector('#v59-ov'), box = o.querySelector('.te-box'), r = box.getBoundingClientRect(), cs = getComputedStyle(box), kind = box.querySelector(':scope > *:not(.blatt-fuss)');
                  const fuss = box.querySelector('.blatt-fuss'), fr = fuss ? fuss.getBoundingClientRect() : null;
                  return { art: o.dataset.art, w: r.width, bottom: r.bottom, h: r.height, vh: window.innerHeight, zoomBox: parseFloat(cs.zoom), zoomKind: kind ? parseFloat(getComputedStyle(kind).zoom) : null, pl: parseFloat(cs.paddingLeft), pt: parseFloat(cs.paddingTop),
                    ueber: box.scrollWidth - box.clientWidth, fussUnten: fr ? fr.bottom : null }; }""")
                pruefe(f"{tag}: Blatt «{b['art']}»: Rahmen unskaliert, Breite des Telefons, unten bündig, höchstens Fenster − 28", nah(b["w"], breite, 1) and nah(b["bottom"], b["vh"], 1) and b["h"] <= b["vh"] - 28 + 1 and b["zoomBox"] == 1, str(b))
                pruefe(f"{tag}: Blatt: Inhalt um {soll} skaliert, Innenabstand links {18 * soll:.1f} und oben {12 * soll:.1f}", abs(b["zoomKind"] - soll) < 0.001 and nah(b["pl"], 18 * soll, 0.3) and nah(b["pt"], 12 * soll, 0.3), str(b))
                pruefe(f"{tag}: Blatt: nichts läuft nach rechts über", b["ueber"] <= 1, str(b["ueber"]))
                if breite == 430 and farbe == "dark":
                    s.screenshot(path=str(BILDER / "blatt-optionen-430.png"))
                ctx.close()

    # Grösse sichtbar = Faktor × Grösse bei 393 px: eigener Lauf, weil 393 erst nach 430 an der Reihe war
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

        mess = {}
        for breite, hoehe, soll in [(393, 852, 1.0), (430, 932, 1.094), (414, 896, 1.05)]:
            ctx = br.new_context(viewport={"width": breite, "height": hoehe}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", has_touch=True, is_mobile=True)
            s = ctx.new_page()
            s.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
            s.goto(f"http://127.0.0.1:{port}/demo.html")
            s.wait_for_selector("#map canvas", state="attached", timeout=20000)
            s.wait_for_timeout(900)
            erg = {}
            for g in ("heute", "kalender", "plan", "profil"):
                s.locator(f'nav.leiste [data-gruppe="{g}"]').click()
                s.wait_for_timeout(800)
                erg[g] = s.evaluate("""() => { const v = document.querySelector('section.view:not([hidden])'); const t = [...v.querySelectorAll('h1, h2, h3, button, b')].filter((e) => e.getBoundingClientRect().height > 12 && e.getBoundingClientRect().top > 0).slice(0, 4);
                  return t.map((e) => [e.textContent.trim().slice(0, 18), e.getBoundingClientRect().height, parseFloat(getComputedStyle(e).fontSize)]); }""")
            mess[breite] = erg
            ctx.close()
        for g in ("heute", "kalender", "plan", "profil"):
            for breite, soll in ((430, 1.094), (414, 1.05)):
                ok, info = True, []
                for a, b in zip(mess[393][g], mess[breite][g]):
                    if a[0] != b[0] or a[2] != b[2]:       # gleiche Elemente, gleiche berechnete Schrift (Schrift selbst wird nicht umgerechnet, nur gezoomt)
                        ok = False
                    ratio = b[1] / a[1] if a[1] else 0
                    info.append(round(ratio, 3))
                    if abs(ratio - soll) > 0.03 * soll:
                        ok = False
                pruefe(f"{breite} px: «{g}» Höhen sichtbar {soll}-mal so gross wie bei 393 px, berechnete Schrift unverändert", ok and len(info) > 0, f"{info} / {mess[393][g]} / {mess[breite][g]}")

    ref = kal.get(("dark", 375), (None, None))[0]
    pruefe("Kalender: Bezug bei 375 px (Faktor 1) gemessen", ref is not None, str(kal.get(("dark", 375))))
    for (farbe, breite), (versatz, k) in sorted(kal.items()):
        pruefe(f"{breite} px {farbe}: Kalender: Wochenkopf der Liste liegt wie bei Faktor 1 unter dem festen Streifen (Versatz {versatz and round(versatz, 1)} gegen {ref and round(ref, 1)} bei 375 px, nicht darunter hervor)",
               versatz is not None and ref is not None and versatz <= 2 and abs(versatz - ref) <= 4, str(k))
    pruefe("keine Konsolenfehler", not konsole, "; ".join(konsole[:3]))
    srv.shutdown()
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
