"""Durchklick «Schwimmkurs mit Tagen ohne Kurs» (V9.99.153, kurs-ausfall-1.0): Chrome headless gegen demo.html, iPhone-Format dunkel und hell, erfundene Daten.

Aufruf im Repository: python3 -I tools/durchklick_kurs.py [Ordner für Bilder]
Ablauf: Blatt «Schwimmkurs» öffnen, Block eintragen, ein Mittwoch als Tag ohne Kurs wird abgelehnt, ein Dienstag erscheint als Chip, speichern → der Kurs steht im Plan an allen Dienstagen des Blocks ausser dort; Chip wieder
entfernen → der Kurs steht auch dort. Frage auf der Startseite: «Kurs ist zu Ende» und «Neuer Block» gelten sofort. Knöpfe gross genug, nichts ragt über den Rand, keine Konsolenfehler. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_kurs")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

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
            s.goto(f"http://127.0.0.1:{port}/demo.html")
            s.wait_for_selector("#map canvas", state="attached")
            s.wait_for_timeout(800)
            di = s.evaluate("() => { const V = window.V64, C = window.V5UI.C; return [1, 2, 3, 4].map((n) => V.addDays(V.montag(C.iso(C.today)), 7 * n + 1)); }")
            kurse = "(L) => L.map((d) => { const K = window.V64UI.kontextFuer(window.V64.montag(d)), w = K.wPlan || K.w; return w.tage.find((t) => t.date === d).einheiten.some((e) => e.id === 'schwimm_kurs'); })"

            def setzen(sel, wert):
                s.evaluate("([q, w]) => { const e = document.querySelector(q); e.value = w; e.dispatchEvent(new Event('change', { bubbles: true })); }", [sel, wert])

            s.evaluate("() => window.V75UI.kurs()")
            s.wait_for_selector("[data-kaus]")
            setzen("[data-kvon]", di[0])
            setzen("[data-kbis]", di[2])
            mi = s.evaluate("(d) => window.V64.addDays(d, 1)", di[1])
            setzen("[data-kaus]", mi)
            s.click("[data-kausneu]")
            pruefe(f"{schema}: ein Mittwoch wird abgelehnt", "kein Dienstag" in s.inner_text("[data-pef]") and s.locator("[data-kausweg]").count() == 0, s.inner_text("[data-pef]"))
            setzen("[data-kaus]", di[1])
            s.click("[data-kausneu]")
            pruefe(f"{schema}: der Dienstag steht als Chip, die Meldung ist weg", s.locator("[data-kausweg]").count() == 1 and s.locator("[data-pef]").is_hidden())
            m = s.evaluate("""() => { const q = (x) => document.querySelector(x).getBoundingClientRect(), b = q('[data-kausneu]'), i = q('[data-kaus]'), c = q('[data-kausweg]'); return { b: b.height, rand: Math.max(b.right, i.right, c.right) <= innerWidth, neben: b.left >= i.right - 1, chip: c.height }; }""")
            pruefe(f"{schema}: Knopf mindestens 44 px, Chip mindestens 32 px, nichts ragt über den Rand", m["b"] >= 44 and m["chip"] >= 32 and m["rand"] and m["neben"], str(m))
            s.locator("[data-kausneu]").scroll_into_view_if_needed()
            s.screenshot(path=str(BILDER / f"kurs-{schema}.png"))
            s.click("[data-peok]")
            s.wait_for_timeout(700)
            k = s.evaluate(kurse, di)
            pruefe(f"{schema}: Kurs im Plan ausser am freien Dienstag", k == [True, False, True, False], str(k))
            s.evaluate("() => window.V75UI.kurs()")
            s.wait_for_selector("[data-kausweg]")
            s.click("[data-kausweg]")
            pruefe(f"{schema}: Chip entfernt", s.locator("[data-kausweg]").count() == 0)
            s.click("[data-peok]")
            s.wait_for_timeout(700)
            k = s.evaluate(kurse, di)
            pruefe(f"{schema}: danach steht der Kurs an jedem Dienstag des Blocks", k == [True, True, True, False], str(k))
            # Frage auf der Startseite nach dem letzten Kurstag: beide Antworten wirken sofort (kurs-sofort-1.0)
            ende = """async (gefragt) => { const E = window.V75UI.einstellungen().schwimm, C = window.V5UI.C, V = window.V64, vor = V.addDays(V.montag(C.iso(C.today)), -6);
              await window.V75UI.speichern('pe-schwimm', { hilfsmittel: E.hilfsmittel, pool: E.pool, stile: E.stile, anfaenger: E.anfaenger, kurs_von: null, kurs_bis: vor, kurs_nur: false, kurs_gefragt: null, kurs_aus: [], neo_s: null }); window.V6H.zeichnen(); }"""
            s.evaluate(ende)
            s.evaluate("() => { const b = [...document.querySelectorAll('button')].find((x) => x.offsetParent && /^Heute$|^Home$/.test(x.textContent.trim())); if (b) b.click(); }")
            s.wait_for_selector("[data-kurs-ende]")
            s.click("[data-kurs-ende]")
            s.wait_for_timeout(500)
            g = s.evaluate("() => { const E = window.V75UI.einstellungen().schwimm; window.V6H.zeichnen(); return E.kurs_gefragt === E.kurs_bis && !document.querySelector('[data-kurs-ende]'); }")
            pruefe(f"{schema}: «Kurs ist zu Ende» gilt sofort, die Frage kommt nicht wieder", g)
            s.evaluate(ende)
            s.wait_for_selector("[data-kurs-neu]")
            s.click("[data-kurs-neu]")
            s.wait_for_selector("[data-kvon]")
            setzen("[data-kvon]", di[0])
            setzen("[data-kbis]", di[2])
            s.click("[data-peok]")
            s.wait_for_timeout(700)
            k = s.evaluate(kurse, di)
            pruefe(f"{schema}: «Neuer Block» steht danach im Plan", k == [True, True, True, False] and s.locator("[data-kurs-neu]").count() == 0, str(k))
            ctx.close()
        br.close()
    srv.shutdown()
    pruefe("keine Konsolenfehler", not konsole, "; ".join(konsole[:4]))
    for f in fehler:
        print("FEHLER:", f)
    print(f"DURCHKLICK KURS: {len(schritte)} Schritte, {len(fehler)} Fehler. Bilder: {BILDER}")
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
