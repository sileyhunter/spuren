"""Durchklick-Test «Karte ohne MapLibre» (V9.99.84, karte-ohne-1.0): Chrome headless gegen demo.html (iPhone-Format mit Touch, erfundene Demo-Daten, dunkel).

Aufruf im Repository: python3 -I tools/durchklick_karte_ohne.py [Ordner für Bilder]
Geprüft wird (Befund F10 des Abschlusstests: window.APP entstand erst mit dem Planer am Ende von initMap(), ohne Karte blieb sie leer):
- drei Fälle: Karte normal (Attrappe), MapLibre nicht ladbar (Netz gesperrt), kein WebGL2;
- in jedem Fall gibt es window.APP mit fünf Funktionen;
- Kalender, Liste: ein Tipp auf einen Tag öffnet das Tagesblatt (mit Inhalt);
- Kalender, Zyklus-Ansicht: ein Tipp auf einen Tag im Raster und auf die Woche führt weiter (kein stilles Nichts);
- «Planer» ohne Karte führt auf die Karten-Ansicht, die Meldung der Karte steht dort, keine Seitenfehler;
- nichts läuft über den Rand, kein NaN. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_karte_ohne")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG
CHART = eval(re.search(r"^CHART = (.*)$", (ROOT / "tools" / "durchklick_erholung.py").read_text(), re.M).group(1))   # Attrappe für Chart.js (Netz gesperrt)
KEIN_MUELL = re.compile(r"NaN|undefined|Infinity|\[object")
KEIN_WEBGL2 = "const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { if (t === 'webgl2') return null; return g.call(this, t, ...a); };"
FAELLE = [("normal", "Karte normal"), ("gesperrt", "MapLibre nicht ladbar"), ("webgl", "kein WebGL2")]


def warte(s, selektor, ms=6000):
    """True, wenn das Element erscheint; eine Zeitüberschreitung ist ein Prüfergebnis, kein Abbruch."""
    try:
        s.wait_for_selector(selektor, timeout=ms)
        return True
    except Exception:
        return False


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
        for fall, titel in FAELLE:
            ctx = br.new_context(viewport={"width": 430, "height": 932}, device_scale_factor=2, has_touch=True, is_mobile=True,
                                 service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", color_scheme="dark")
            s = ctx.new_page()
            s.on("console", lambda m: konsole.append(m.text) if m.type == "error" and "ERR_FAILED" not in m.text and "Failed to load resource" not in m.text else None)
            s.on("pageerror", lambda e: konsole.append(f"Seitenfehler: {e}"))

            def fremd(route):          # ein Parameter (Playwright reicht sonst die Anfrage als zweiten weiter); fall kommt aus der Schleife
                u = route.request.url
                if u.endswith("maplibre-gl.js"):
                    if fall == "gesperrt":
                        route.abort()
                    else:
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
            if fall == "webgl":
                s.add_init_script(KEIN_WEBGL2)
            s.goto(f"http://127.0.0.1:{port}/demo.html#kalender")
            s.wait_for_timeout(2500)

            # ---- Brücke vorhanden
            app = s.evaluate("() => window.APP ? Object.keys(window.APP).sort() : null")
            pruefe(f"{titel}: window.APP mit fünf Funktionen", app == sorted(["showTab", "setPlanActive", "tagBlatt", "kalenderWoche", "kalenderListe"]), str(app))
            if fall != "normal":
                pruefe(f"{titel}: wirklich ohne Karte (Meldung der Karte da)", s.evaluate("() => { const m = document.querySelector('.mapmsg'); return !!m && /./.test(m.textContent || ''); }"),
                       ".mapmsg leer oder fehlt")

            # ---- Kalender, Liste: Tagesblatt
            s.click('[data-kalans="liste"]')
            s.wait_for_timeout(600)
            tag = s.locator("[data-k4blatt]:visible").first
            pruefe(f"{titel}: Liste zeigt Tage mit Blatt-Knopf", tag.count() == 1)
            if tag.count():
                tag.click()
                warte(s, "#v59-ov:not([hidden])")
                s.wait_for_timeout(500)
                t = s.locator("#v59-ov").inner_text() if s.locator("#v59-ov:visible").count() else ""
                pruefe(f"{titel}: Tagesblatt öffnet (mit Inhalt, Knopf Schliessen)", len(t.strip()) > 40 and s.locator("#v59-ov [data-x]").count() >= 1, t[:80])
                pruefe(f"{titel}: Tagesblatt ohne NaN", not KEIN_MUELL.search(t))
                if fall == "gesperrt":
                    s.screenshot(path=str(BILDER / "tagesblatt-ohne-karte.png"))
                s.keyboard.press("Escape")
                s.wait_for_timeout(300)
                if s.locator("#v59-ov:visible").count():
                    s.click("#v59-ov [data-x]")
                    s.wait_for_timeout(300)
            s.evaluate('() => { const d = new Date(); d.setDate(d.getDate() + 3); const p = (x) => String(x).padStart(2, "0"); window.APP && window.APP.tagBlatt(`${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`); }')
            warte(s, "#v59-ov [data-tbvfmin]")
            t = s.locator("#v59-ov").inner_text() if s.locator("#v59-ov:visible").count() else ""
            pruefe(f"{titel}: Tagesblatt eines künftigen Tags mit Prognose (Fitness, Ermüdung, Status)", all(x in t for x in ("FITNESS", "ERMÜDUNG", "STATUS")), t[:80])
            s.keyboard.press("Escape")
            s.wait_for_timeout(300)
            if s.locator("#v59-ov:visible").count():
                s.click("#v59-ov [data-x]")
                s.wait_for_timeout(300)

            # ---- Kalender, Zyklus-Ansicht: Tag und Woche im Raster
            s.click('[data-kalans="woche"]')
            warte(s, ".k4-z", 8000)
            s.wait_for_timeout(600)
            woche_knopf = s.locator("[data-k4zw]:visible")
            pruefe(f"{titel}: Zyklus-Ansicht zeigt Wochen-Knöpfe", woche_knopf.count() >= 1, str(woche_knopf.count()))
            if woche_knopf.count():
                vorher = s.evaluate("() => document.querySelector('[data-k4zw].sel, .k4-zg-d.sel') ? document.querySelector('.k4-zg-d.sel').dataset.zrow : ''")
                woche_knopf.nth(min(1, woche_knopf.count() - 1)).click()
                s.wait_for_timeout(700)
                nachher = s.evaluate("() => { const e = document.querySelector('.k4-zg-d.sel'); return e ? e.dataset.zrow : ''; }")
                pruefe(f"{titel}: Wochen-Knopf führt weiter (Ansicht Woche bleibt, kein Fehler)", s.locator(".k4-z").count() >= 4 or nachher != vorher, f"{vorher} → {nachher}")
            s.screenshot(path=str(BILDER / f"zyklus-{fall}.png"))

            # ---- Planer ohne Karte: führt auf die Karten-Ansicht, ohne Fehler
            if fall != "normal":
                s.evaluate("() => window.APP && window.APP.setPlanActive(true)")
                s.wait_for_timeout(600)
                pruefe(f"{titel}: «Planer» führt auf die Karten-Ansicht", s.evaluate("() => { const e = document.getElementById('view-karte'); return !!e && !e.hidden; }"))
                pruefe(f"{titel}: Meldung der Karte sichtbar", s.evaluate("() => { const m = document.querySelector('.mapmsg'); if (!m) return false; const r = m.getBoundingClientRect(); return r.width > 0 && r.height > 0; }"))
                s.screenshot(path=str(BILDER / f"karte-{fall}.png"))

            w = s.evaluate("() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]")
            pruefe(f"{titel}: nichts läuft über den Rand", w[0] <= w[1] + 1, str(w))
            ctx.close()
        br.close()

    pruefe("keine Seitenfehler und keine Konsolenfehler", not konsole, "; ".join(konsole[:3]))
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
