"""Durchklick «Einheiten wie bei enduco» (V9.99.127, planen-layout-2.0, schwimm-profil-1.0, checkin-knopf-1.0): Chrome gegen demo.html, iPhone-Format 393 und 360 px, dunkel und hell, erfundene Daten.

Aufruf im Repository: python3 -I tools/durchklick_layout_planen.py [Ordner für Bilder]
 1. Startseite: «Überspringen» und «Check-in» gleich hoch, höchstens so hoch wie «Optionen» (vorher 72 gegen 44 px), Text auf einer Zeile.
 2. «Training planen» → jede Sportart → jede Stufe: Zeilen ohne Rahmen und Hintergrund, Profil rechts innerhalb des Blatts, nichts läuft über, kein Text abgeschnitten, Tippfläche mindestens 44 px.
 3. Schwimmen: jede Vorlage ausser dem Kurs hat ein Profil aus Serien (mindestens 5 Balken), keine zwei Grundlage-Formen gleich; Dauerblatt zeigt dasselbe grösser und folgt dem Regler.
 4. Kachel-Zeichen gegen Kachel mindestens 3:1 Kontrast (gerechnet aus den berechneten Farben).
Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_layout_planen")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)

ZEILEN = """() => { const o = document.querySelector('#v59-ov'), W = innerWidth; return [...o.querySelectorAll('[data-mpv],[data-mpst],[data-mpsp],[data-akneu]')].map((b) => {
  const c = getComputedStyle(b), r = b.getBoundingClientRect(), p = b.querySelector('svg.profil'), pr = p && p.getBoundingClientRect();
  return { id: b.dataset.mpv || b.dataset.mpst || b.dataset.mpsp || b.dataset.akneu, rahmen: parseFloat(c.borderTopWidth) + parseFloat(c.borderBottomWidth), grund: c.backgroundColor, h: r.height, rechts: r.right <= W + 0.5,
    ab: [...b.querySelectorAll('b, small')].some((x) => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).overflow === 'hidden'),
    profil: pr ? { ok: pr.right <= r.right + 0.5 && pr.width >= 80 && pr.height >= 18, n: p.querySelectorAll('rect').length, form: [...p.querySelectorAll('rect')].map((x) => x.getAttribute('width') + x.getAttribute('fill')).join() } : null }; }); }"""
KONTRAST = """() => { const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); const px = (f) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = f; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data]; };
  const L = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  return [...document.querySelectorAll('#v59-ov .mp-st-kachel, #v59-ov .mp-kopf-kachel')].map((k) => { const c = getComputedStyle(k), a = L(px(c.color)), b = L(px(c.backgroundColor)); return Math.round((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) * 10) / 10; }); }"""


def main():
    fehler, schritte, konsole = [], [], []

    def pruefe(name, ok, info=""):
        schritte.append(name)
        if not ok:
            fehler.append(f"{name} {info}".strip())

    srv = socketserver.TCPServer(("127.0.0.1", 0), _dk.Still)
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"], headless=True)
        for breite, thema in ((393, "dark"), (360, "dark"), (393, "light")):
            ctx = br.new_context(viewport={"width": breite, "height": 852}, color_scheme=thema, service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", has_touch=True)
            s = ctx.new_page()
            s.on("pageerror", lambda e: konsole.append(str(e)))

            def fremd(route):
                u = route.request.url
                if u.endswith("maplibre-gl.js"):
                    route.fulfill(status=200, content_type="application/javascript", body=_dk.ATTRAPPE)
                elif u.endswith("maplibre-gl.css"):
                    route.fulfill(status=200, content_type="text/css", body="")
                else:
                    route.abort()

            s.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
            s.goto(f"http://127.0.0.1:{port}/demo.html")
            s.wait_for_selector("#map canvas", state="attached", timeout=15000)
            s.wait_for_timeout(600)
            if thema == "light":
                s.evaluate("() => document.documentElement.setAttribute('data-theme', 'light')")
            t = f"[{breite} {thema}] "
            k = s.evaluate("() => { const h = (q) => { const e = document.querySelector(q); return e ? [e.getBoundingClientRect().height, e.scrollWidth <= e.clientWidth + 1] : null; }; return [h('[data-ci=\"aus\"]'), h('.gr-knoepfe [data-ci=\"blatt\"]'), h('.ek-kopfzeile button')]; }")
            pruefe(t + "Check-in-Knöpfe da", bool(k[0] and k[1] and k[2]), str(k))
            if k[0] and k[1] and k[2]:
                pruefe(t + "Check-in-Knöpfe gleich hoch und höchstens so hoch wie «Optionen»", k[0][0] == k[1][0] and k[0][0] <= k[2][0] + 0.5 and k[0][0] >= 44, str(k))
                pruefe(t + "Text der Check-in-Knöpfe passt", k[0][1] and k[1][1], str(k))
            ds = s.evaluate("() => window.V64.addDays(window.V5UI.C.iso(window.V5UI.C.today), 3)")
            auf = lambda: (s.evaluate("(d) => window.V66UI.hinzufuegen(d)", ds), s.wait_for_timeout(250))

            def zeilen(name, profil):
                Z = s.evaluate(ZEILEN)
                pruefe(t + f"{name}: Zeilen da", len(Z) >= 1)
                pruefe(t + f"{name}: ohne Rahmen", all(z["rahmen"] == 0 for z in Z), str([z["id"] for z in Z if z["rahmen"]]))
                pruefe(t + f"{name}: ohne Hintergrund", all(z["grund"] in ("rgba(0, 0, 0, 0)", "transparent") for z in Z), str([z["grund"] for z in Z][:3]))
                pruefe(t + f"{name}: Tippfläche und Breite", all(z["h"] >= 44 and z["rechts"] and not z["ab"] for z in Z), str([(z["id"], z["h"], z["rechts"], z["ab"]) for z in Z if z["h"] < 44 or not z["rechts"] or z["ab"]]))
                pruefe(t + f"{name}: nichts läuft quer", s.evaluate("() => { const b = document.querySelector('#v59-ov'); return b.scrollWidth <= b.clientWidth + 1; }"))
                if profil:
                    pruefe(t + f"{name}: Profile rechts im Blatt", all(z["profil"] and z["profil"]["ok"] for z in Z), str([z["id"] for z in Z if not z["profil"] or not z["profil"]["ok"]]))
                return Z

            auf()
            zeilen("Sportarten", False)
            for sp in s.evaluate("() => [...document.querySelectorAll('#v59-ov [data-mpsp]')].map((b) => b.dataset.mpsp)"):
                auf()
                s.locator(f"#v59-ov [data-mpsp='{sp}']").click()
                s.wait_for_timeout(300)
                stufen = s.evaluate("() => [...document.querySelectorAll('#v59-ov [data-mpst]')].map((b) => b.dataset.mpst)")
                if not stufen:
                    pruefe(t + f"{sp}: Kopf nennt die Sportart, nicht «Grundlage»", "Kraft" in s.locator("#v59-ov-h").inner_text(), s.locator("#v59-ov-h").inner_text())
                    zeilen(sp, False)
                    continue
                zeilen(f"{sp} Stufen", False)
                ko = s.evaluate(KONTRAST)
                pruefe(t + f"{sp}: Zeichen in den Kacheln mindestens 3:1", all(x >= 3 for x in ko), str(ko))
                if breite == 393:
                    s.screenshot(path=str(BILDER / f"{thema}-{sp}.png"))
                for st in stufen:
                    s.locator(f"#v59-ov [data-mpst='{st}']").click()
                    s.wait_for_timeout(300)
                    Z = zeilen(f"{sp} {st}", True)
                    if sp == "schwimm" and st != "test":
                        S = [z for z in Z if z["id"] != "schwimm_kurs"]
                        pruefe(t + f"schwimm {st}: Profile aus Serien (mindestens 5 Balken)", all(z["profil"]["n"] >= 5 for z in S), str([(z["id"], z["profil"]["n"]) for z in S]))
                        pruefe(t + f"schwimm {st}: jede Form sieht anders aus", len({z["profil"]["form"] for z in S}) == len(S), str(len(S)))
                    if breite == 393:
                        s.screenshot(path=str(BILDER / f"{thema}-{sp}-{st}.png"))
                    s.locator("#v59-ov [data-mpz]").first.click()
                    s.wait_for_timeout(250)
            auf()
            s.locator("#v59-ov [data-mpsp='schwimm']").click(); s.wait_for_timeout(250)
            s.locator("#v59-ov [data-mpst='vo2max']").click(); s.wait_for_timeout(250)
            s.locator("#v59-ov [data-mpv='schwimm_hit']").click(); s.wait_for_timeout(350)
            form = "() => [...document.querySelectorAll('[data-mpprof] rect')].map((r) => r.getAttribute('x')).join()"
            a = s.evaluate(form)
            s.evaluate("() => { const r = document.querySelector('[data-mpdauer]'); r.value = r.max; r.dispatchEvent(new Event('input', { bubbles: true })); }")
            s.wait_for_timeout(200)
            b = s.evaluate(form)
            pruefe(t + "Dauerblatt HIT: viele Balken, Regler ändert das Profil", len(a.split(",")) >= 8 and a != b, f"{len(a.split(','))} {len(b.split(','))}")
            ctx.close()
        br.close()
    srv.shutdown()
    pruefe("keine Seitenfehler", not konsole, "; ".join(konsole[:4]))
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f[:400])
    sys.exit(1 if fehler else 0)


main()
