"""Durchklick «Touren, spontan und geplant» (V9.99.144, touren-bilanz-1.0, touren-woche-1.0, freier-tag-1.0): Chrome headless gegen demo.html, iPhone-Format dunkel und hell, feste Uhr, erfundene Daten.

Aufruf im Repository: python3 -I tools/durchklick_touren.py [Ordner für Bilder]
Ablauf: 4 h Skitour spontan am Mittwoch → am Donnerstag schlägt der Coach nichts Längeres vor und fragt für die lange Einheit «kürzen oder locker» mit zwei Knöpfen; «locker» annehmen setzt die Grundlage ein. Danach in der
nächsten Woche eine Skitour am freien Montag eintragen: die Woche behält einen freien Tag, die Ergebnisliste nennt ihn. V9.99.145 (bilanz-last-1.0, wochenlast-1.0, zwei-grosse-1.0): die Startseite zeigt die Trainingslast der Woche mit der Tour, der Coach nennt sie als Grund, nach Sa und So mit je 5 h Skitour
fragt die Karte nach lockeren Tagen. Nichts ragt über den Rand, keine Konsolenfehler. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_touren")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

AKT = """([d, min, tss]) => { const A = window.V5UI.C.D.activities; for (let i = A.length - 1; i >= 0; i--) if (A[i].date === d) A.splice(i, 1);
  A.push({ id: 990002, gid: 'g990002', date: d, start: d + 'T08:00:00', sport: 'ski', typ: 'Skitouren', name: 'Skitour', dur: min * 60, el: min * 60, mv: min * 60, km: 12, hm: 1300, hr: 128, tss, tl2: tss });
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

            MO, MI, DO, SO = "2026-12-14", "2026-12-16", "2026-12-17", "2026-12-20"

            def coach():
                s.evaluate("() => window.V83UI.heute()")
                s.wait_for_timeout(500)
                return s.evaluate("() => { const b = document.getElementById('coach'); return b ? b.innerText : ''; }")

            tag(DO)
            s.evaluate(AKT, [MI, 240, 270])
            t = coach()
            pruefe(f"{schema}: nach der Skitour nichts verlängern", "verlängern?" not in t, t[:300])
            pruefe(f"{schema}: Frage «kürzen oder locker» mit Grund", "kürzen oder locker?" in t and "Skitour" in t and "undefined" not in t and "NaN" not in t, t[:500])
            pruefe(f"{schema}: Coach passt auf den Bildschirm", s.evaluate("() => { const b = document.getElementById('coach'); return !!b && b.getBoundingClientRect().right <= innerWidth && b.scrollWidth <= b.clientWidth + 1; }"))
            s.locator("#coach").scroll_into_view_if_needed()
            s.screenshot(path=str(BILDER / f"coach-{schema}.png"))
            pruefe(f"{schema}: der Grund nennt die Trainingslast", "Trainingslast liegt diese Woche mit der Tour bei" in s.evaluate("() => { const v = window.V83UI.pruefen().vorschlaege.find((x) => x.anlass === 'ueberschuss'); return v ? v.grund.join(' ') : ''; }"))
            k = s.evaluate("() => { const b = document.querySelector('#wochen-leiste .wl-last'), r = b && b.getBoundingClientRect(), w = window.V83UI.wochenlast(); return b ? { text: b.innerText.replace(/\\s+/g, ' '), drin: r.right <= innerWidth && b.scrollWidth <= b.clientWidth + 1, w, dauer: document.querySelector('#wochen-leiste .wl-fort').innerText.replace(/\\s+/g, ' ') } : null; }")
            pruefe(f"{schema}: Startseite zeigt die Trainingslast der Woche mit der Tour", bool(k) and k["drin"] and "über Plan, mit Skitour" in k["text"] and str(k["w"]["ist"]) in k["text"], str(k))
            s.locator("#wochen-leiste").scroll_into_view_if_needed()
            s.screenshot(path=str(BILDER / f"woche-{schema}.png"))
            L = s.evaluate("() => { const r = window.V83UI.pruefen(), v = r.vorschlaege.find((x) => x.anlass === 'ueberschuss'); return v ? { id: v.id, date: v.date, arten: v.optionen.map((o) => o.art) } : null; }")
            pruefe(f"{schema}: zwei Möglichkeiten", bool(L) and sorted(L["arten"]) == ["kuerzen", "locker"], str(L))
            if L:
                f = s.evaluate("async ([id, i]) => await window.V83UI.annehmen(id, i)", [L["id"], L["arten"].index("locker")])
                s.wait_for_timeout(1200)
                w = s.evaluate(TAGE, [MO, L["date"], L["date"]])
                pruefe(f"{schema}: «locker» angenommen: Grundlage statt langer Einheit", f is None and not any("lang" in i for i, _ in w[0]), f"{f} {w}")
            NMO, NSO = "2026-12-28", "2027-01-03"
            tag(NMO)
            s.evaluate("() => window.V6H.zeichnen()")
            s.wait_for_timeout(400)
            vor = s.evaluate(TAGE, [NMO, NMO, NSO])
            f = s.evaluate("""async ([mo]) => await window.V66UI.planen(mo, { vf: [window.V66.vfEintrag({ date: mo }, { min: 180, sport: [], draussen: ['skitour'] }, new Date().toISOString())], zeigen: true })""", [NMO])
            s.wait_for_timeout(1500)
            nach = s.evaluate(TAGE, [NMO, NMO, NSO])
            pruefe(f"{schema}: Skitour am Montag steht, höchstens 2 Einheiten am Tag", f is None and nach[0] == [["skitour", 180]] and all(len(x) <= 2 for x in nach), f"{f} {nach}")
            pruefe(f"{schema}: war ein Tag frei, bleibt einer frei", any(not x for x in nach) or all(vor), f"{vor} → {nach}")
            t = s.evaluate("() => document.body.innerText")
            pruefe(f"{schema}: Ergebnisliste mit «Verwerfen»", "Verwerfen" in t)
            s.screenshot(path=str(BILDER / f"montag-{schema}.png"))
            G = s.evaluate("""([sa, so]) => { const A = window.V5UI.C.D.activities, x = (d, id) => ({ id, gid: 'g' + id, date: d, start: d + 'T08:00:00', sport: 'ski', typ: 'Skitouren', name: 'Skitour', dur: 18000, el: 18000, mv: 18000, km: 14, hm: 1500, hr: 128, tss: 230, tl2: 230 });
              for (let i = A.length - 1; i >= 0; i--) if (A[i].date === sa || A[i].date === so) A.splice(i, 1); A.push(x(sa, 990011), x(so, 990012)); document.dispatchEvent(new CustomEvent('meinplan')); return A.length; }""", ["2026-12-19", SO])
            tag("2026-12-21")
            s.evaluate("() => window.V6H.zeichnen()")
            s.wait_for_timeout(500)
            t = s.evaluate("() => { const b = document.querySelector('.aa-gross'); return b ? b.innerText : ''; }")
            pruefe(f"{schema}: zwei grosse Tage: Karte fragt nach lockeren Tagen", "Zwei grosse Tage: zusammen 10 h" in t and "Locker planen" in t, f"{G} {t[:300]}")
            if t:
                s.locator(".aa-gross").scroll_into_view_if_needed()
                s.screenshot(path=str(BILDER / f"zwei-{schema}.png"))
            ctx.close()
        br.close()
    srv.shutdown()
    pruefe("keine Konsolenfehler", not konsole, "; ".join(konsole[:4]))
    print(f"DURCHKLICK TOUREN: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f[:500])
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
