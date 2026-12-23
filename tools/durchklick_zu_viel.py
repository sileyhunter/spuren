"""Durchklick «Zu viel trainiert» (V9.99.147, zu-viel-1.0): Chrome headless gegen demo.html, iPhone-Format dunkel und hell, feste Uhr, erfundene Daten.

Aufruf im Repository: python3 -I tools/durchklick_zu_viel.py [Ordner für Bilder]
Ablauf: Die Last der laufenden Woche wird stark erhöht → Home nennt unter der Trainingslast, was das für die nächste Woche heisst; am Montag danach steht im Kalender der Grund mit «Trotzdem normal planen»; der Knopf rechnet
neu und zeigt die Ergebnisliste. Knöpfe mindestens 24 px hoch, nichts ragt über den Rand, keine Konsolenfehler. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_zu_viel")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

MINUTEN = """(mo) => { const K = window.V64UI.kontextFuer(mo), w = K.wPlan || K.w; return w.tage.reduce((n, t) => n + t.einheiten.reduce((m, e) => m + (e.sport === 'kraft' ? 0 : e.dauer), 0), 0); }"""
MEHR = """([mo, f]) => { const C = window.V5UI.C, V = window.V64, A = C.D.activities, tl = (a, b) => A.filter((x) => x.date >= a && x.date <= b && x.sport !== 'kraft').reduce((n, x) => n + (x.tss || 0), 0);
  let s = 0; for (let k = 1; k <= 8; k++) s = Math.max(s, tl(V.addDays(mo, -7 * k), V.addDays(mo, -7 * k + 6)));
  A.push({ id: 'zv-1', date: V.addDays(mo, 1), start: '08:00', sport: 'rad', name: 'Sehr lange Ausfahrt (Test)', dur: 5 * 3600, mv: 5 * 3600, km: 130, tss: Math.round(f * s / 2) }, { id: 'zv-2', date: V.addDays(mo, 3), start: '08:00', sport: 'rad', name: 'Noch eine (Test)', dur: 5 * 3600, mv: 5 * 3600, km: 130, tss: Math.round(f * s / 2) }); return s; }"""
ZEILE = """() => { const z = document.querySelector('.kw-erh'); if (!z) return null; const r = z.getBoundingClientRect(), b = z.querySelector('button'); return { text: z.innerText, breit: r.right <= innerWidth + 1 && z.scrollWidth <= z.clientWidth + 1, hoch: b ? Math.round(b.getBoundingClientRect().height) : 0 }; }"""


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

            MO, NM = "2026-12-07", "2026-12-14"
            tag("2026-12-12")
            s.evaluate(MEHR, [MO, 2.4])
            s.evaluate("() => { document.dispatchEvent(new CustomEvent('meinplan')); window.V6H.zeichnen(); }")
            s.wait_for_timeout(700)
            f = s.evaluate("() => { const x = document.querySelector('#woche-card .wl-folge'); if (!x) return null; const r = x.getBoundingClientRect(); return { t: x.innerText, ok: r.right <= innerWidth + 1 }; }")
            pruefe(f"{schema}: Home nennt die Folge für die nächste Woche", bool(f) and f["ok"] and f["t"] in ("Nächste Woche: Erholung", "Nächste Woche: etwas leichter"), str(f))
            s.locator("#woche-card").scroll_into_view_if_needed()
            s.screenshot(path=str(BILDER / f"home-{schema}.png"))
            tag(NM)
            s.evaluate("() => { document.dispatchEvent(new CustomEvent('meinplan')); }")
            K = s.evaluate("(mo) => { const w = window.V64UI.kontextFuer(mo).w; return { n: w.erholungNach, u: w.ueberlast, h: w.stunden, hin: w.hinweise.filter((x) => /davor/.test(x)) }; }", NM)
            pruefe(f"{schema}: Montag danach: Erholungswoche oder leichter, mit Grund", bool(K["n"] or K["u"]) and len(K["hin"]) >= 1, str(K))
            s.evaluate("() => { location.hash = '#kalender'; }")
            s.wait_for_timeout(1200)
            if s.locator(".kw-erh").count() == 0:
                s.evaluate("(mo) => { if (window.APP && window.APP.kalenderListe) window.APP.kalenderListe(mo); }", NM)
                s.wait_for_timeout(600)
            z = s.evaluate(ZEILE)
            z = z or {"text": "", "breit": False, "hoch": 0}
            titel = s.evaluate("(mo) => { const x = document.querySelector(`.k4-woche[data-k4mo='${mo}'] .k4-wk b`); return x ? x.innerText : ''; }", NM)
            pruefe(f"{schema}: Der Wochentitel sagt «Erholung» statt «Belastung 1»", "Erholung" in titel or bool(K["u"]), titel)
            pruefe(f"{schema}: Kalender: Grund und «Trotzdem normal planen»", "weil die Woche davor zu viel war" in z["text"] and "Trotzdem normal planen" in z["text"] and z["breit"] and z["hoch"] >= 24, str(z))
            s.screenshot(path=str(BILDER / f"kalender-{schema}.png"))
            vor = s.evaluate(MINUTEN, NM)
            s.locator(f".k4-woche[data-k4mo='{NM}'] .kw-erh [data-kwerh]").first.click()
            s.wait_for_function("(mo) => { const E = window.V64UI.planEintrag(mo); return E && E.erholung_aus; }", arg=NM, timeout=10000)
            s.wait_for_timeout(1200)
            nach = s.evaluate(MINUTEN, NM)
            t = s.evaluate("() => document.body.innerText")
            pruefe(f"{schema}: «Trotzdem normal planen»: mehr Training, Ergebnisliste mit «Verwerfen»", nach > vor and "Verwerfen" in t, f"{vor} -> {nach}")
            s.screenshot(path=str(BILDER / f"ergebnis-{schema}.png"))
            ctx.close()
        br.close()
    srv.shutdown()
    pruefe("keine Konsolenfehler", not konsole, "; ".join(konsole[:4]))
    print(f"DURCHKLICK ZU VIEL: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f[:500])
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
