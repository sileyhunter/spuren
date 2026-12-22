"""Durchklick «Score-Farbstufen und Details» (V9.99.137, score-farbe-1.0): Chrome headless gegen demo.html, iPhone-Format, dunkel und hell.

Aufruf im Repository: python3 -I tools/durchklick_score.py [Ordner für Bilder]
Geprüft wird mit drei erfundenen Workouts (80 %, 55 %, 20 %): Chip auf Home und Pille in der Aktivität in Grün, Gelb, Grau (nie Rot, Kontrast mindestens 4,5 : 1), Antippen zeigt die Erklärung,
«Details» ist beim Öffnen zu und zeigt danach Dauer und Zeit im Ziel je Schritt, nichts ragt über den Rand; ohne geplantes Workout keine Pille; Ampel, Coach, Form und Plan bleiben bei zwei
verschiedenen Scores gleich; keine Konsolenfehler. Fehler: Exit-Code 1 und Liste der Schritte."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_score")
BILDER.mkdir(parents=True, exist_ok=True)

_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

FEHLER, KONSOLE = [], []


def pruefe(ok, text):
    print(("  ok  " if ok else "  FEHLER  ") + text)
    if not ok:
        FEHLER.append(text)


class Server(socketserver.TCPServer):
    allow_reuse_address = True


import os
os.chdir(ROOT)
srv = Server(("127.0.0.1", 0), Still)
port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()

SETZEN = """([im, ohne]) => {
  const C = window.V5UI.C, h = C.iso(C.today), a = C.D.activities.find((x) => x.date === h) || C.D.activities[C.D.activities.length - 1];
  if (ohne) delete a.wk; else a.wk = { name: "Erfundene Schwelle", quelle: "erfunden", plan_s: 3600, ist_s: 3600, im_ziel: im, schritte: [
    { typ: "einlaufen", plan_s: 600, ist_s: 600, ziel: "puls", einheit: "bpm", lo: 110, hi: 130, hr: 121, im_ziel: im },
    { typ: "intervall", plan_s: 2400, ist_s: 2400, ziel: "puls", einheit: "bpm", lo: 150, hi: 160, hr: 154, im_ziel: im },
    { typ: "auslaufen", plan_s: 600, ist_s: 600, ziel: "puls", einheit: "bpm", lo: 110, hi: 130, hr: 125, im_ziel: im }] };
  window.V6H.zeichnen(); return a.id; }"""
FARBE = """(sel) => { const e = document.querySelector(sel); if (!e) return null;
  const zahl = (x) => { const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d'); g.fillStyle = x; g.fillRect(0, 0, 1, 1); return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3); };
  let b = e, bg = null; while (b && !bg) { const c = getComputedStyle(b).backgroundColor; if (c && !/, 0\\)$|transparent/.test(c)) bg = c; b = b.parentElement; }
  const L = (v) => { const [r, g, bb] = v.map((x) => { x /= 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * bb; };
  const f = zahl(getComputedStyle(e).color), h = zahl(bg || '#fff'), a = L(f), c = L(h); return { rgb: f, k: (Math.max(a, c) + 0.05) / (Math.min(a, c) + 0.05), stufe: e.dataset.score, text: e.textContent.trim() }; }"""
STAND = """() => { const C = window.V5UI.C, mo = window.V64.montag(C.iso(C.today)), K = window.V64UI.kontextFuer(mo);
  return JSON.stringify([K.w.tage, (document.querySelector('#heute-ampel') || document.querySelector('.v6-ampel') || {}).textContent || '', C.D.wellness && C.D.wellness.length]); }"""


def art(rgb):
    r, g, b = rgb
    return "grau" if max(rgb) - min(rgb) < 14 else "gruen" if g > r and g >= b else "gelb" if r >= g > b and g > 0.45 * r else "rot"


with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"], headless=True)
    for schema in ("dark", "light"):
        ctx = br.new_context(viewport={"width": 390, "height": 844}, color_scheme=schema, service_workers="block", has_touch=True, is_mobile=True, device_scale_factor=2)
        s = ctx.new_page()
        s.on("console", lambda m: KONSOLE.append(m.text) if m.type == "error" and "ERR_FAILED" not in m.text and "Failed to load resource" not in m.text else None)
        s.on("pageerror", lambda e: KONSOLE.append(f"Seitenfehler: {e}"))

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
        s.wait_for_selector("#map canvas", state="attached", timeout=15000)
        s.wait_for_timeout(800)
        s.evaluate("(t) => document.documentElement.setAttribute('data-theme', t)", schema)
        print("Schema", schema)
        staende = []
        for im, stufe, farbe in ((80, "gut", "gruen"), (55, "mittel", "gelb"), (20, "tief", "grau")):
            aid = s.evaluate(SETZEN, [im, False])
            s.wait_for_timeout(250)
            staende.append(s.evaluate(STAND))
            c = s.evaluate(FARBE, "#heute-plan .ek-ziel")
            if c:
                pruefe(c["stufe"] == stufe and art(c["rgb"]) == farbe and c["k"] >= 4.5, f"{schema} {im} %: Chip auf Home {farbe} ({c})")
            s.evaluate("(id) => window.EX.open(id)", aid)
            s.wait_for_selector("#ex .ex-head", timeout=10000)
            s.wait_for_timeout(500)
            p = s.evaluate(FARBE, "#ex .ex-score")
            pruefe(bool(p) and p["stufe"] == stufe and art(p["rgb"]) == farbe and p["k"] >= 4.5 and p["text"].startswith(f"{im} %"), f"{schema} {im} %: Pille in der Aktivität {farbe} ({p})")
            pruefe(s.locator("#ex-score-i").is_hidden(), f"{schema} {im} %: Erklärung ist zu")
            s.locator("#ex .ex-score").click()
            pruefe(s.locator("#ex-score-i").is_visible() and "Sagt nichts über die Form des Tages" in s.locator("#ex-score-i").inner_text() and s.locator("#ex .ex-score").get_attribute("aria-expanded") == "true", f"{schema} {im} %: Antippen zeigt die Erklärung")
            d = s.locator("#ex .ex-score-mehr")
            pruefe(d.count() == 1 and d.get_attribute("open") is None and not s.locator("#ex .ex-pt").is_visible(), f"{schema} {im} %: «Details» ist beim Öffnen zu")
            if im == 55:
                s.screenshot(path=str(BILDER / f"score-{schema}-zu.png"))
            d.locator("summary").click()
            s.wait_for_timeout(250)
            t = s.locator("#ex .ex-score-mehr").inner_text()
            pruefe(s.locator("#ex .ex-pt tr").count() == 4 and ("Einfahren" in t or "Einlaufen" in t) and "Intervall" in t and f"{im} %" in t and "absolviert" in t, f"{schema} {im} %: «Details» zeigt Dauer und Zeit im Ziel je Schritt")
            pruefe(s.evaluate("() => { const b = document.querySelector('#ex .te-box'); return b.scrollWidth <= b.clientWidth + 1; }"), f"{schema} {im} %: nichts ragt über den Rand")
            s.screenshot(path=str(BILDER / f"score-{schema}-{im}.png"))
            s.evaluate("() => window.EX.close()")
        pruefe(len(set(staende)) == 1, f"{schema}: Plan, Ampel und Befinden bleiben bei drei verschiedenen Scores gleich")
        aid = s.evaluate(SETZEN, [0, True])
        s.evaluate("(id) => window.EX.open(id)", aid)
        s.wait_for_selector("#ex .ex-head", timeout=10000)
        s.wait_for_timeout(300)
        pruefe(s.locator("#ex .ex-score").count() == 0 and s.locator("#ex .ex-score-mehr").count() == 0, f"{schema}: freie Einheit ohne Pille und ohne «Details»")
        ctx.close()
    pruefe(not KONSOLE, f"keine Konsolenfehler ({KONSOLE[:3]})")
    br.close()

print(f"DURCHKLICK SCORE: {len(FEHLER)} Fehler")
sys.exit(1 if FEHLER else 0)
