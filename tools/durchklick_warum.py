"""Durchklick «Warum diese Einheit?» (V9.99.136, warum-1.0): Chrome gegen demo.html, iPhone-Format, dunkel und hell, erfundene Daten

Aufruf im Repository: python3 -I tools/durchklick_warum.py [Ordner für Bilder]
 1. Jede Einheit der nächsten vier Wochen: Einheit-Seite → «Warum diese Einheit?»: Blatt mit Nutzen, Woche, Tag, Einordnung; keine kaputten Werte, nichts läuft über den Rand.
 2. Aktivität draussen und Krafttraining haben den Knopf auch; Studien lassen sich aufklappen, die Links sind treffbar.
Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_warum")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)

BREIT = """() => { const o = document.querySelector('#v59-ov'), W = innerWidth; return { quer: document.documentElement.scrollWidth <= W + 1,
  rand: [...o.querySelectorAll('button, input, .mp-kacheln div')].filter((b) => b.offsetParent).every((b) => b.getBoundingClientRect().right <= W + 0.5) }; }"""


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
            ctx = br.new_context(viewport={"width": breite, "height": 852}, device_scale_factor=2, color_scheme=thema, service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", has_touch=True)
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
                s.evaluate("() => document.documentElement.setAttribute('data-theme','light')")
            wo = f"{breite} {thema}"
            bild = lambda n: s.screenshot(path=str(BILDER / f"{breite}-{thema}-{n}.png"))
            # Mittwoch der nächsten Woche
            ds = s.evaluate("() => window.V64.addDays(window.V64.montag(window.V5UI.C.iso(window.V5UI.C.today)), 9)")
            s.evaluate("(d) => window.V77UI.blatt(d, 'skitour')", ds)
            s.locator("#v59-ov [data-akok]").click()
            s.wait_for_timeout(900)
            s.evaluate("() => window.V59.schliessen()")
            L = s.evaluate("""() => { const V = window.V64, mo = V.montag(window.V5UI.C.iso(window.V5UI.C.today)), out = [];
              for (let k = 0; k < 4; k++) { const K = window.V64UI.kontextFuer(V.addDays(mo, 7 * k)); for (const t of K.w.tage) for (const e of t.einheiten) if (e.date !== 0) out.push([t.date, e.uid, e.art, e.sport, e.vorlage || e.id]); } return out; }""")
            gesehen, breit = set(), 0
            for d, uid, art, sport, vid in L:
                if vid in gesehen and art != "draussen":
                    continue
                gesehen.add(vid)
                s.evaluate("([d, u]) => window.V73UI.plan(d, u, {})", [d, uid])
                try:
                    s.wait_for_selector(".v73-inhalt [data-v73='warum']", timeout=5000)
                except Exception:
                    pruefe(f"{wo} {vid}: Knopf «Warum diese Einheit?»", False, d)
                    continue
                b = s.locator(".v73-inhalt [data-v73='warum']")
                pruefe(f"{wo} {vid}: ein Knopf, mindestens 44 px hoch", b.count() == 1 and b.bounding_box()["height"] >= 43.5)
                b.scroll_into_view_if_needed()
                if vid in ("rad_vo2", "rad_vo2_4x5", "rad_vo2_4020", "rad_tempo"):
                    bild(f"1-{vid}-seite")
                b.click()
                try:
                    s.wait_for_selector("#v59-ov .wa-liste", timeout=5000)
                except Exception:
                    pruefe(f"{wo} {vid}: Blatt geht auf", False, s.evaluate("() => { const o = document.querySelector('#v59-ov'); return (o ? o.hidden + ' ' + o.innerHTML.slice(0, 300) : 'kein Blatt'); }") + " ".join(konsole[-2:]))
                    bild(f"9-{vid}-fehler")
                    s.evaluate("() => window.V73UI.schliessen({ still: true })")
                    s.wait_for_timeout(300)
                    continue
                s.wait_for_timeout(200)
                t, M = s.locator("#v59-ov").text_content(), s.evaluate(BREIT)
                pruefe(f"{wo} {vid}: Nutzen, Woche, Tag, Einordnung", all(w in t for w in ("Was sie bringt", "Warum diese Woche", "Wie sicher ist das?")) and "Warum an diesem Tag" in t, t[:500])
                pruefe(f"{wo} {vid}: keine kaputten Werte, nichts über den Rand", all(M.values()) and not any(x in t for x in ("undefined", "NaN", "null", "[object")), str(M) + t[:300])
                if vid in ("rad_vo2", "rad_vo2_4x5", "rad_vo2_4020", "rad_lang", "rad_lang_rt", "lauf_locker", "skitour", "schwimm_css", "kraft"):
                    bild(f"2-{vid}")
                q = s.locator("#v59-ov .wa-mehr").first
                if q.count():
                    q.locator("summary").click()
                    s.wait_for_timeout(120)
                    pruefe(f"{wo} {vid}: aufgeklappt ohne Überlauf", s.evaluate("() => { const o = document.querySelector('#v59-ov'); return [...o.querySelectorAll('li, a')].filter((x) => x.offsetParent).every((x) => x.getBoundingClientRect().right <= innerWidth + 0.5); }"))
                    if vid in ("rad_vo2", "rad_vo2_4x5", "rad_vo2_4020"):
                        bild(f"3-{vid}")
                s.evaluate("() => window.V59.schliessen()")
                s.evaluate("() => window.V73UI.schliessen({ still: true })")
                s.wait_for_timeout(300)
            pruefe(f"{wo}: viele verschiedene Einheiten angesehen, auch draussen", len(gesehen) >= 9 and "skitour" in gesehen, str(gesehen))
            ctx.close()
        br.close()
    srv.shutdown()
    pruefe("keine Fehler auf der Konsole", not konsole, "; ".join(konsole[:3]))
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    print("DURCHKLICK WARUM:", "bestanden" if not fehler else "NICHT BESTANDEN")
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
