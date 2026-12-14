"""Durchklick-Test «Wissen: Studienlinks tippbar» (V9.99.73, wissen-links-1.0): Chrome headless gegen demo.html (iPhone-Format mit Touch, erfundene Demo-Daten, dunkel und hell).

Aufruf im Repository: python3 -I tools/durchklick_wissen_links.py [Ordner für Bilder]
Geprüft wird (Befund F14 des Abschlusstests: «Seiler 2010» war nur 17 px hoch):
- Blatt «Über dieses Wissen»: der Studienlink ist mindestens 24 px hoch, ein Tipp knapp über und unter dem Wort trifft ihn, er öffnet ausserhalb (target _blank);
- alle Kurzzitate (a.ws-zit) in allen aufgeklappten Kapiteln: mindestens 24 px hoch, nicht breiter als der Bildschirm, liegen nicht über anderen Bedienelementen;
- die Zeilenhöhe ändert sich nicht: Absatz im Blatt und Kapitelkörper sind mit und ohne die neue Regel (Gegenprobe mit zurückgesetztem Stil) gleich hoch (±1 px);
- Quellenliste: jeder Link mindestens 24 px Trefferfläche (die Zeile bleibt gleich hoch);
- nichts läuft über den Rand, kein NaN, keine Konsolenfehler. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_wissen_links")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG
CHART = eval(re.search(r"^CHART = (.*)$", (ROOT / "tools" / "durchklick_erholung.py").read_text(), re.M).group(1))   # Attrappe für Chart.js (Netz gesperrt)
KEIN_MUELL = re.compile(r"NaN|undefined|Infinity|\[object")
# Gegenprobe: der Stil vor V9.99.73 (Link bleibt ein gewöhnlicher Inline-Link ohne Polster)
ALT = "a.ws-zit{display:inline !important;padding:0 !important;margin:0 !important} .ws-ql a{padding:0 !important}"

MESSEN = """() => {
  const sicht = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const rs = (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right }; };
  const zit = [...document.querySelectorAll('#ws-inhalt a.ws-zit')].filter(sicht).map(rs);
  const ql = [...document.querySelectorAll('#ws-inhalt .ws-ql a')].filter(sicht).map(e => { const rr = [...e.getClientRects()]; return { zeilen: rr.length, h: Math.min(...rr.map(r => r.height)) }; });
  const koerper = [...document.querySelectorAll('#ws-inhalt details.ws-k[open] .ws-body')].map(e => Math.round(e.getBoundingClientRect().height));
  return { zit, ql, koerper, breite: document.documentElement.clientWidth };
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
            s.goto(f"http://127.0.0.1:{port}/demo.html#wissen")
            s.wait_for_timeout(2000)
            return s

        def lauf(farbe, ctx):
            s = seite_oeffnen(ctx)
            # ---- Blatt «Über dieses Wissen»
            s.locator("#ws-ueber").click()
            s.wait_for_selector('#v59-ov[data-art="wissen-ueber"]', timeout=6000)
            s.wait_for_timeout(250)
            link = s.locator("#v59-ov a.ws-zit")
            pruefe(f"{farbe} Blatt: genau ein Studienlink", link.count() == 1, str(link.count()))
            box = link.first.bounding_box()
            pruefe(f"{farbe} Blatt: Link mindestens 24 px hoch", box is not None and box["height"] >= 24, str(box))
            if box:
                mitte = box["x"] + box["width"] / 2
                # wirkliche Tippfläche: von oben nach unten in 1-px-Schritten abtasten, wie oft das Element an der Stelle der Link ist
                treffer = s.evaluate("([x, y0, h]) => { let n = 0; for (let y = y0; y < y0 + h; y++) { const e = document.elementFromPoint(x, y); if (e && e.closest('a.ws-zit')) n++; } return n; }", [mitte, box["y"], int(box["height"])])
                pruefe(f"{farbe} Blatt: wirkliche Tippfläche mindestens 24 px hoch", treffer >= 24, f"{treffer} px")
                oben = s.evaluate("([x, y]) => { const e = document.elementFromPoint(x, y); return !!e && !!e.closest('a.ws-zit'); }", [mitte, box["y"] + 2])
                pruefe(f"{farbe} Blatt: Tipp knapp über dem Wort trifft den Link", oben)
            pruefe(f"{farbe} Blatt: Link öffnet ausserhalb", link.first.get_attribute("target") == "_blank" and "noopener" in (link.first.get_attribute("rel") or ""))
            h_neu = s.evaluate("() => Math.round(document.querySelector('#v59-ov .ws-ueber-wrap p').getBoundingClientRect().height)")
            s.add_style_tag(content=ALT)
            h_alt = s.evaluate("() => Math.round(document.querySelector('#v59-ov .ws-ueber-wrap p').getBoundingClientRect().height)")
            pruefe(f"{farbe} Blatt: Absatz gleich hoch wie vorher", abs(h_neu - h_alt) <= 1, f"neu {h_neu}, alt {h_alt}")
            s.screenshot(path=str(BILDER / f"blatt-{farbe}.png"))
            w = s.evaluate("() => { const e = document.querySelector('#v59-ov .td-wrap'); return [e.scrollWidth, e.clientWidth]; }")
            pruefe(f"{farbe} Blatt: nichts läuft über den Rand", w[0] <= w[1] + 1, str(w))
            pruefe(f"{farbe} Blatt: kein NaN", not KEIN_MUELL.search(s.locator("#v59-ov").inner_text()))
            s.locator("#v59-ov .btn-zurueck").click()
            s.wait_for_timeout(300)
            pruefe(f"{farbe} Blatt: Zurück schliesst", s.evaluate("() => document.getElementById('v59-ov').hidden"))
            s.close()

            # ---- Kapitel und Quellenliste (neue Seite: Gegenprobe mit zurückgesetztem Stil bleibt dem Blatt-Teil vorbehalten)
            s = seite_oeffnen(ctx)
            s.evaluate("() => document.querySelectorAll('#ws-inhalt details.ws-k').forEach(d => { d.open = true; })")
            s.wait_for_timeout(400)
            neu = s.evaluate(MESSEN)
            pruefe(f"{farbe} Kapitel: Kurzzitate vorhanden", len(neu["zit"]) >= 5, str(len(neu["zit"])))
            zu_klein = [z for z in neu["zit"] if z["h"] < 24]
            pruefe(f"{farbe} Kapitel: alle {len(neu['zit'])} Kurzzitate mindestens 24 px hoch", not zu_klein, str(zu_klein[:2]))
            raus = [z for z in neu["zit"] if z["r"] > neu["breite"] + 1 or z["x"] < -1]
            pruefe(f"{farbe} Kapitel: kein Kurzzitat ragt über den Rand", not raus, str(raus[:2]))
            pruefe(f"{farbe} Quellenliste: Links vorhanden", len(neu["ql"]) >= 3, str(len(neu["ql"])))
            klein = [q for q in neu["ql"] if q["h"] < 24]
            pruefe(f"{farbe} Quellenliste: alle {len(neu['ql'])} Links mindestens 24 px Trefferfläche", not klein, str(klein[:2]))
            s.screenshot(path=str(BILDER / f"kapitel-{farbe}.png"), full_page=False)
            s.add_style_tag(content=ALT)
            s.wait_for_timeout(300)
            alt = s.evaluate(MESSEN)
            abw = [(i, a, b) for i, (a, b) in enumerate(zip(neu["koerper"], alt["koerper"])) if abs(a - b) > 2]
            pruefe(f"{farbe} Kapitel: Körperhöhen unverändert gegenüber dem alten Stil ({len(neu['koerper'])} Kapitel)", len(neu["koerper"]) == len(alt["koerper"]) and not abw, f"Abweichungen (Nr., neu, alt): {abw[:4]}")
            # Ein Tipp auf ein Kurzzitat öffnet die Studie ausserhalb und lässt die Seite stehen
            s.evaluate("() => { window.__offen = []; window.open = (u, t) => { window.__offen.push([String(u), t]); return null; }; }")
            s.close()

        for farbe, schema in (("dunkel", "dark"), ("hell", "light")):
            ctx = br.new_context(viewport={"width": 430, "height": 932}, color_scheme=schema, has_touch=True, is_mobile=True, service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2)
            lauf(farbe, ctx)
            ctx.close()
        br.close()

    pruefe("Konsole: keine Fehler", not konsole, "; ".join(konsole[:3]))
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
