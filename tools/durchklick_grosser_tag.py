"""Durchklick «Nach einem sehr grossen Tag» (V9.99.143, grosser-tag-1.0): Chrome headless gegen demo.html, iPhone-Format dunkel und hell, feste Uhr, erfundene Daten.

Aufruf im Repository: python3 -I tools/durchklick_grosser_tag.py [Ordner für Bilder]
Ablauf: 10 h Rad am Montag → am Dienstag fragt die Karte und nennt, was sich ändert; «Plan lassen» blendet sie aus und ändert nichts; «Locker planen» → Ergebnisliste mit «Verwerfen», vier lockere Tage ohne Hartes, Karte
weg. Knöpfe mindestens 44 px hoch, nichts ragt über den Rand, keine Konsolenfehler. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_grosser_tag")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

KARTE = """() => { const k = document.querySelector('#heute-plan .aa-gross'); if (!k) return null; const r = k.getBoundingClientRect();
  return { text: k.innerText, breit: r.right <= innerWidth && k.scrollWidth <= k.clientWidth + 1, hoch: [...k.querySelectorAll('button')].map((b) => Math.round(b.getBoundingClientRect().height)) }; }"""
AKT = """(d) => { const D = window.V5UI.C.D; D.activities.push({ id: 990001, date: d, sport: 'rad', name: 'Grosser Tag', dur: 36000, mv: 36000, km: 180, hm: 8800, hr: 128, tss: 480, tl2: 480, t: d + ' 06:00:00' });
  document.dispatchEvent(new CustomEvent('meinplan')); window.V6H.zeichnen(); }"""
TAGE = """([mo, ab, bis]) => { const K = window.V64UI.kontextFuer(mo), w = K.wPlan || K.w; return w.tage.filter((t) => t.date >= ab && t.date <= bis).map((t) => t.einheiten.map((e) => [e.id, e.dauer])); }"""


def main():
    fehler, schritte, konsole = [], [], []

    def pruefe(name, ok, info=""):
        schritte.append(name)
        if not ok:
            fehler.append(f"{name} {info}".strip())

    srv = socketserver.TCPServer(("127.0.0.1", 0), Still)
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"], headless=True)
        for schema in ("dark", "light"):
            ctx = br.new_context(viewport={"width": 390, "height": 844}, color_scheme=schema, service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2)
            s = ctx.new_page()
            s.on("console", lambda m: konsole.append(m.text) if m.type == "error" and "ERR_FAILED" not in m.text and "Failed to load resource" not in m.text else None)
            s.on("pageerror", lambda e: konsole.append(f"Seitenfehler: {e}"))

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

            s.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
            s.add_init_script(f"try {{ localStorage.setItem('spuren_theme', '{schema}'); }} catch (e) {{}}")
            s.clock.set_fixed_time("2026-12-07T09:00:00+01:00")
            s.goto(f"http://127.0.0.1:{port}/demo.html")
            s.wait_for_selector("#map canvas", state="attached", timeout=15000)
            s.wait_for_timeout(600)
            s.evaluate("(t) => document.documentElement.setAttribute('data-theme', t)", schema)

            def tag(datum):
                s.clock.set_fixed_time(f"{datum}T09:00:00+01:00")
                s.evaluate("(d) => { window.V5UI.C.today.setTime(new Date(d + 'T00:00:00').getTime()); }", datum)

            MO, DI, FR = "2026-12-14", "2026-12-15", "2026-12-18"
            tag(DI)
            pruefe(f"{schema}: ohne grossen Tag keine Karte", s.evaluate(KARTE) is None)
            s.evaluate(AKT, MO)
            s.wait_for_timeout(500)
            vor = s.evaluate(TAGE, [MO, DI, "2026-12-20"])
            k = s.evaluate(KARTE)
            pruefe(f"{schema}: Karte fragt und nennt die Änderungen", bool(k) and "Grosser Tag gestern: 10 h" in k["text"] and "bis Freitag nur Lockeres" in k["text"] and "→" in k["text"] and "undefined" not in k["text"], str(k))
            pruefe(f"{schema}: Karte passt auf den Bildschirm, Knöpfe mindestens 44 px", bool(k) and k["breit"] and min(k["hoch"]) >= 44, str(k))
            s.locator("#heute-plan .aa-gross").scroll_into_view_if_needed()
            s.screenshot(path=str(BILDER / f"karte-{schema}.png"))
            s.locator('[data-aa="grosslassen"]').click()
            s.wait_for_timeout(400)
            pruefe(f"{schema}: «Plan lassen»: Karte weg, Plan unverändert", s.evaluate(KARTE) is None and s.evaluate(TAGE, [MO, DI, "2026-12-20"]) == vor)
            s.evaluate("() => { for (const k of Object.keys(localStorage)) if (k.endsWith('sf.aa.gross')) localStorage.removeItem(k); window.V6H.zeichnen(); }")
            s.wait_for_timeout(300)
            s.locator('[data-aa="grossja"]').click()
            s.wait_for_function("(mo) => { const E = window.V64UI.planEintrag(mo); return E && E.gross; }", arg=MO, timeout=10000)
            s.wait_for_timeout(1500)
            nach = s.evaluate(TAGE, [MO, DI, FR])
            summe = [sum(d for i, d in t if i != "schwimm_kurs") for t in nach]
            pruefe(f"{schema}: «Locker planen»: vier lockere Tage, nichts Hartes", all(a <= b for a, b in zip(summe, (40, 45, 60, 60))) and not any(x in i for t in nach for i, _ in t for x in ("vo2", "z3o", "lang")), str(nach))
            t = s.evaluate("() => document.body.innerText")
            pruefe(f"{schema}: Ergebnisliste mit «Verwerfen», Karte weg", "Verwerfen" in t and s.evaluate(KARTE) is None)
            s.screenshot(path=str(BILDER / f"ergebnis-{schema}.png"))
            ctx.close()
        br.close()
    srv.shutdown()
    pruefe("keine Konsolenfehler", not konsole, "; ".join(konsole[:4]))
    print(f"DURCHKLICK GROSSER TAG: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f[:500])
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
