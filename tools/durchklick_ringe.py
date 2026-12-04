"""Durchklick-Test «Ringe in WHOOP-Farben und 7-Tage-Liste» (V9.44.6, ringe-tage-1.0 / ringe-whoop-1.0): Chrome headless gegen demo.html (erfundene Daten).

Aufruf im Repository: python3 -I tools/durchklick_ringe.py [Ordner für Bilder]
Gerüst (Server, Karten-Attrappe) wie tools/durchklick_heute.py. Geprüft wird in iPhone-Format (dunkel und hell): Analyse → «Belastung und Erholung» öffnet ohne Konsolenfehler,
die Karte hat die drei Ringe, die Legende mit den Zonen, die Liste «Die letzten 7 Tage» mit sieben Zeilen (neuester Tag oben, «heute» markiert, Wochentag und Datum am
Zeilenanfang), «28 Tage» lässt die Liste bei sieben Zeilen, die Erholungsringfarbe ist eine der drei WHOOP-Farben (oder grau ohne Wert), Schlaf und Belastung haben die WHOOP-Farben,
die Liste läuft nicht über den Bildschirm. Bilder in den Ordner (nur Demo, nie ins Repository). Fehler: Exit-Code 1 und Liste der Schritte."""
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_ringe")
BILDER.mkdir(parents=True, exist_ok=True)

_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

WHOOP = {"#16ec06", "#ffde00", "#ff0026"}
LIST = """() => [...document.querySelectorAll('#ringe-tage tbody tr')].map((tr) => ({
  kopf: tr.querySelector('th').innerText.replace(/\\s+/g, ' ').trim(), heute: tr.classList.contains('heute'), zellen: tr.querySelectorAll('td').length }))"""
RINGE = """() => { const px = (c) => { const m = /rgba?\\((\\d+), *(\\d+), *(\\d+)/.exec(c); return m ? '#' + [1, 2, 3].map((i) => (+m[i]).toString(16).padStart(2, '0')).join('') : c; };
  return [...document.querySelectorAll('#ringe .rg')].map((r) => { const k = r.querySelector('circle:nth-of-type(2), circle.fg, path.fg') || r.querySelectorAll('circle')[1];
    return { text: r.innerText.replace(/\\s+/g, ' ').trim(), farbe: k ? (k.getAttribute('stroke') || px(getComputedStyle(k).stroke)) : null }; }); }"""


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
        for schema in ("dark", "light"):
            ctx = br.new_context(viewport={"width": 390, "height": 1500}, color_scheme=schema, service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", has_touch=True, is_mobile=True)
            seite = ctx.new_page()
            seite.on("console", lambda m: konsole.append(m.text) if m.type == "error" and "ERR_FAILED" not in m.text and "Failed to load resource" not in m.text else None)
            seite.on("pageerror", lambda e: konsole.append(f"Seitenfehler: {e}"))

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

            seite.route(lambda u, p=port: not u.startswith(f"http://127.0.0.1:{p}"), fremd)
            seite.goto(f"http://127.0.0.1:{port}/demo.html#erholung")
            seite.wait_for_selector("#ringe-tage table", state="attached", timeout=15000)
            seite.wait_for_timeout(800)
            s = schema
            pruefe(f"{s}: drei Ringe", seite.locator("#ringe .rg").count() == 3, str(seite.locator("#ringe .rg").count()))
            zeilen = seite.evaluate(LIST)
            pruefe(f"{s}: sieben Zeilen in «Die letzten 7 Tage»", len(zeilen) == 7, str(zeilen))
            pruefe(f"{s}: jede Zeile beginnt mit Wochentag und Datum", all(re.match(r"^(Mo|Di|Mi|Do|Fr|Sa|So) \d\d\.\d\d\.", z["kopf"]) for z in zeilen), str(zeilen))
            pruefe(f"{s}: jede Zeile hat drei Werte", all(z["zellen"] == 3 for z in zeilen))
            pruefe(f"{s}: «heute» markiert die oberste Zeile (falls die Demo den Tag kennt)", (not any(z["heute"] for z in zeilen)) or zeilen[0]["heute"], str(zeilen[:2]))
            pruefe(f"{s}: Legende zeigt die drei Zonen", all(t in seite.locator("#ringe-legende").inner_text() for t in ("67–100 %", "34–66 %", "0–33 %")))
            ringe = seite.evaluate(RINGE)
            pruefe(f"{s}: Schlafring hellblau, Belastungsring blau", len(ringe) == 3 and (ringe[1]["farbe"] or "").lower() == "#7ba1bb" and (ringe[2]["farbe"] or "").lower() == "#0093e7", str(ringe))
            pruefe(f"{s}: Erholungsring in einer WHOOP-Zonenfarbe (oder grau ohne Wert)", len(ringe) == 3 and ((ringe[0]["farbe"] or "").lower() in WHOOP or "–" in ringe[0]["text"]), str(ringe))
            breite = seite.evaluate("() => ({ doc: document.documentElement.scrollWidth, fenster: innerWidth, tab: document.querySelector('#ringe-tage table').getBoundingClientRect().right })")
            pruefe(f"{s}: Liste läuft nicht über den Bildschirm", breite["tab"] <= breite["fenster"] + 1 and breite["doc"] <= breite["fenster"] + 1, str(breite))
            seite.locator("#ringe-range button[data-n='28']").click()
            seite.wait_for_timeout(500)
            pruefe(f"{s}: «28 Tage» lässt die Liste bei sieben Zeilen", len(seite.evaluate(LIST)) == 7)
            seite.locator("#ringe-range button[data-n='7']").click()
            seite.wait_for_timeout(400)
            seite.locator("#ringe-card").scroll_into_view_if_needed()
            seite.locator("#ringe-card").screenshot(path=str(BILDER / f"ringe_{s}.png"))
            ctx.close()
        br.close()
    pruefe("keine Konsolenfehler", not konsole, "; ".join(konsole[:5]))
    srv.shutdown()
    if fehler:
        print("FEHLER:\n- " + "\n- ".join(fehler))
        sys.exit(1)
    print(f"DURCHKLICK RINGE: bestanden ({len(schritte)} Schritte)")


main()
