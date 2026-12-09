"""Durchklick-Test Regler im Check-in (V9.99.3, regler-gleiten-1.0): Chrome headless gegen demo.html (erfundene Daten).

Aufruf im Repository: python3 -I tools/durchklick_regler.py [Ordner für Bilder]
Geprüft wird, was Silas am 9.12.2026 nach seiner Aufnahme wollte (Vorbild: Messung der enduco-Aufnahme, Griff gleitet in ca. 0,07 s zur nächsten Stufe):
 1. Der sichtbare Griff (.ci-dau) steht in Ruhe genau auf einem der sieben Punkte und gleitet beim Wechsel der Stufe in 40 bis 150 ms mit mindestens zwei Zwischenbildern.
 2. Beim Ziehen mit der Maus über mehrere Stufen bleibt der Griff nie zwischen zwei Punkten stehen.
 3. Mit «Bewegung reduzieren» springt der Griff sofort (kein Zwischenbild).
 4. Der eingebaute Griff ist unsichtbar (es gibt nur einen sichtbaren Griff).
 5. Alle fünf Regler passen ohne Scrollen auf ein iPhone 430 x 932 und 393 x 852 (letzter Block endet über den Knöpfen).
Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_regler")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

ABTASTEN = """([i, ms]) => { window.__log = []; const el = document.querySelectorAll('.ci-dau')[i]; const t0 = performance.now();
  const f = () => { window.__log.push([performance.now() - t0, el.getBoundingClientRect().left + el.getBoundingClientRect().width / 2]);
    if (performance.now() - t0 < ms) requestAnimationFrame(f); };
  requestAnimationFrame(f); }"""
PASST = """() => { const ov = document.querySelector('#v59-ov .te-box'); const fuss = document.querySelector('#v59-ov .blatt-fuss').getBoundingClientRect();
  const fr = [...document.querySelectorAll('#v59-ov .ci-r-frage')].map((e) => e.getBoundingClientRect());
  return { n: fr.length, letzterRand: Math.round(fr[fr.length - 1].bottom), fussOben: Math.round(fuss.top), scrollt: ov.scrollHeight > ov.clientHeight + 1, ersteOben: Math.round(fr[0].top) }; }"""
PUNKTE = """(i) => [...document.querySelectorAll('.ci-r-frage')][i].querySelectorAll('.ci-pt i')"""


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

        def seite(breite, hoehe, bewegung="no-preference"):
            ctx = br.new_context(viewport={"width": breite, "height": hoehe}, color_scheme="dark", reduced_motion=bewegung, service_workers="block", timezone_id="Europe/Zurich", locale="de-CH")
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
            s.goto(f"http://127.0.0.1:{port}/demo.html")
            s.wait_for_selector("#map canvas", state="attached", timeout=15000)
            s.wait_for_timeout(600)
            s.evaluate("localStorage.removeItem('demo.sf.ci.aus'); localStorage.removeItem('sf.ci.aus')")
            s.locator('[data-ci="blatt"]').first.click()
            s.wait_for_selector(".ci-range", timeout=8000)
            s.wait_for_timeout(500)
            return ctx, s

        # --- 5. Passt ohne Scrollen (iPhone 430 x 932 und 393 x 852) ---
        for (b, h) in ((430, 932), (393, 852)):
            ctx, s = seite(b, h)
            p = s.evaluate(PASST)
            pruefe(f"{b}x{h}: fünf Regler, letzter endet über den Knöpfen, kein Scrollen", p["n"] == 5 and p["letzterRand"] <= p["fussOben"] and not p["scrollt"], str(p))
            s.screenshot(path=str(BILDER / f"passt-{b}x{h}.png"))
            ctx.close()

        # --- 1, 2, 4: Gleiten, Ruhelage auf den Punkten, ein sichtbarer Griff ---
        ctx, s = seite(430, 932)
        R = s.locator(".ci-range")
        pruefe("ein sichtbarer Griff je Regler (fünf .ci-dau)", s.locator(".ci-dau").count() == 5)
        nativ = s.evaluate("""() => { const r = document.querySelector('.ci-range'); const c = getComputedStyle(r, '::-webkit-slider-thumb'); return [c.backgroundColor, c.borderTopWidth]; }""")
        pruefe("eingebauter Griff unsichtbar (durchsichtig, ohne Rand)", nativ[0] in ("rgba(0, 0, 0, 0)", "transparent") and nativ[1] in ("0px",), str(nativ))

        def punkt_x(i, stufe):
            return s.evaluate("""([i, st]) => { const e = [...document.querySelectorAll('.ci-r-frage')][i].querySelectorAll('.ci-pt i')[st - 1]; const b = e.getBoundingClientRect(); return b.left + b.width / 2; }""", [i, stufe])

        def griff_x(i):
            return s.evaluate("""(i) => { const b = [...document.querySelectorAll('.ci-dau')][i].getBoundingClientRect(); return b.left + b.width / 2; }""", i)

        pruefe("Ruhelage Stufe 4: Griff genau auf dem vierten Punkt (±1 px)", abs(griff_x(0) - punkt_x(0, 4)) <= 1, f"{griff_x(0)} {punkt_x(0, 4)}")
        s.evaluate(ABTASTEN, [0, 400])
        R.nth(0).focus()
        s.keyboard.press("ArrowRight")
        s.wait_for_timeout(500)
        log = s.evaluate("window.__log")
        start, ziel = punkt_x(0, 4), punkt_x(0, 5)
        bew = [(t, x) for t, x in log if abs(x - start) > 1.5 and abs(x - ziel) > 1.5]       # Bilder mitten in der Bewegung
        erste = next((t for t, x in log if abs(x - start) > 1.5), None)
        letzte = next((t for t, x in log if abs(x - ziel) <= 0.3), None)           # erst wenn der Griff wirklich angekommen ist
        dauer = (letzte - erste) if erste is not None and letzte is not None else None
        pruefe("Tastatur: Griff gleitet von Stufe 4 nach 5 (mindestens 2 Zwischenbilder)", len(bew) >= 2, f"{len(bew)} Zwischenbilder")
        pruefe("Gleitdauer (bis angekommen) zwischen 40 und 150 ms", dauer is not None and 40 <= dauer <= 150, f"{dauer}")
        print("Verlauf Stufe 4 nach 5 (Anteil des Wegs je Bild):", [round((x - start) / (ziel - start), 2) for t, x in log if erste is not None and t >= erste - 20][:8])
        pruefe("kein Überschwingen (alle Bilder zwischen Start und Ziel)", all(min(start, ziel) - 1.5 <= x <= max(start, ziel) + 1.5 for t, x in log), "")
        pruefe("danach Ruhelage genau auf Punkt 5", abs(griff_x(0) - ziel) <= 1, f"{griff_x(0)} {ziel}")
        s.screenshot(path=str(BILDER / "regler-nach-schritt.png"))
        # Ziehen mit der Maus über mehrere Stufen: nie zwischen zwei Punkten stehen bleiben
        box = R.nth(2).bounding_box()
        y = box["y"] + box["height"] / 2
        s.evaluate(ABTASTEN, [2, 1800])
        s.mouse.move(box["x"] + box["width"] / 2, y)
        s.mouse.down()
        for tx in (0.75, 0.9, 0.5, 0.1, 0.02):
            s.mouse.move(box["x"] + box["width"] * tx, y, steps=6)
            s.wait_for_timeout(160)
        s.mouse.up()
        s.wait_for_timeout(300)
        log = s.evaluate("window.__log")
        punkte = [punkt_x(2, st) for st in range(1, 8)]
        # Ruhephasen: mindestens 6 aufeinanderfolgende Bilder (ca. 100 ms) mit fast gleicher Lage
        ruhig, i = [], 0
        while i < len(log):
            j = i
            while j + 1 < len(log) and abs(log[j + 1][1] - log[i][1]) < 0.3:
                j += 1
            if j - i + 1 >= 6:
                ruhig.append(log[i][1])
            i = j + 1
        daneben = [x for x in ruhig if min(abs(x - p) for p in punkte) > 1.5]
        pruefe("Maus: über mehrere Stufen gezogen, Griff ruht nur auf den sieben Punkten", len(ruhig) >= 3 and not daneben, f"ruhig={[round(x) for x in ruhig]} daneben={[round(x) for x in daneben]}")
        pruefe("Maus: am Ende Stufe 1 und Griff auf Punkt 1", R.nth(2).input_value() == "1" and abs(griff_x(2) - punkt_x(2, 1)) <= 1, R.nth(2).input_value())
        # Wort und Farbe folgen
        pruefe("Wort «sehr frisch» und Farbe Stufe 1 am dritten Regler", s.locator(".ci-r-frage .ci-wert").nth(2).inner_text().strip() == "sehr frisch" and "--c7-1" in (s.locator(".ci-reg").nth(2).get_attribute("style") or ""), s.locator(".ci-r-frage .ci-wert").nth(2).inner_text())
        # alle sieben Stufen per Tastatur: Ruhelage jeweils auf dem Punkt
        R.nth(4).focus()
        s.keyboard.press("Home")
        s.wait_for_timeout(250)
        ok = True
        for st in range(1, 8):
            ok = ok and abs(griff_x(4) - punkt_x(4, st)) <= 1 and R.nth(4).input_value() == str(st)
            s.keyboard.press("ArrowRight")
            s.wait_for_timeout(250)
        pruefe("alle sieben Stufen: Griff ruht jeweils auf seinem Punkt", ok)
        ctx.close()

        # --- 3: Bewegung reduzieren = sofort ---
        ctx, s = seite(430, 932, bewegung="reduce")
        s.evaluate(ABTASTEN, [0, 400])
        s.locator(".ci-range").nth(0).focus()
        s.keyboard.press("ArrowRight")
        s.wait_for_timeout(500)
        log = s.evaluate("window.__log")
        start = log[0][1]
        ziel = log[-1][1]
        zwischen = [x for t, x in log if abs(x - start) > 1.5 and abs(x - ziel) > 1.5]
        pruefe("«Bewegung reduzieren»: Griff springt sofort (kein Zwischenbild)", abs(ziel - start) > 20 and len(zwischen) == 0, f"{len(zwischen)} Zwischenbilder")
        ctx.close()
        br.close()
    pruefe("keine Konsolenfehler", not konsole, "; ".join(konsole[:3]))
    print(f"DURCHKLICK REGLER: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
