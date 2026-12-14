"""Durchklick-Test «Abschlusstest» (V9.99.61, abschluss-1.0): Querprüfungen über alle Bereiche, Chrome headless gegen demo.html (iPhone 393, erfundene Daten).

Aufruf im Repository: python3 -I tools/durchklick_abschluss.py [Ordner für Bilder]
Geprüft wird (dunkel und hell):
 A. Farbkontrast: kein sichtbarer Text einer Hauptansicht oder eines Blatts unter 3 : 1 gegen seinen Hintergrund (fängt falsch zugeordnete Farbvariablen,
    zum Beispiel helle Werte im dunklen Block, die Kartentitel dunkel auf dunkel machten). Texte auf Verläufen oder Bildern (Kopfstreifen der Blätter
    Training Status, Trainingsdaten, Monitoring) werden an den echten Pixeln gemessen: Text unsichtbar schalten, Bild aufnehmen, Hintergrund unter dem
    Text ablesen (V9.99.83, abschluss-2.0; vorher übersprungen, deshalb blieben die Veränderungswerte des Monitoring-Blatts hell auf Weiss unentdeckt).
 B. «Training planen»: Titel und Datum der ersten Schritte stehen mittig wie in allen anderen Blättern (22 px, Gewicht 650).
 C. Briefing einer gesperrten Einheit: die Chip-Reihe (Datum, Festlegen, Entsperren) bleibt mit Rand innerhalb von 393 pt.
Fehler: Exit-Code 1."""
import importlib.util, io, pathlib, socketserver, sys, threading
from PIL import Image, ImageStat
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_abschluss")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

KONTRAST_JS = r"""(grenze) => {
 const parse = (s) => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
 const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
 const mix = (t, b) => ({ r: t.r * t.a + b.r * (1 - t.a), g: t.g * t.a + b.g * (1 - t.a), b: t.b * t.a + b.b * (1 - t.a), a: 1 });
 const grund = (e) => { const lage = []; let x = e;
   while (x && x.nodeType === 1) { const cs = getComputedStyle(x); if (cs.backgroundImage && /gradient|url/.test(cs.backgroundImage)) return null;
     const c = parse(cs.backgroundColor); if (c && c.a > 0) { lage.push(c); if (c.a >= 0.98) break; } x = x.parentElement; }
   let b = lage.length && lage[lage.length - 1].a >= 0.98 ? lage.pop() : (parse(getComputedStyle(document.body).backgroundColor) || { r: 0, g: 0, b: 0, a: 1 });
   if (b.a < 1) b = { r: 0, g: 0, b: 0, a: 1 }; while (lage.length) b = mix(lage.pop(), b); return b; };
 const aus = [], verlauf = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
 while (w.nextNode()) { const t = w.currentNode.textContent.trim(); if (!t) continue; const e = w.currentNode.parentElement;
   if (!e || ['SCRIPT', 'STYLE'].includes(e.tagName) || e.closest('[aria-hidden=true],.demo-banner,#banner')) continue;
   const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) continue;
   const r = e.getBoundingClientRect(); if (!r.width || !r.height || r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) continue;
   const mx = Math.min(Math.max(r.left + r.width / 2, 1), window.innerWidth - 2), my = Math.min(Math.max(r.top + r.height / 2, 1), window.innerHeight - 2);
   const top = document.elementFromPoint(mx, my); if (top && !e.contains(top) && !top.contains(e)) continue;
   const f = parse(cs.color), g = grund(e); if (!f) continue;
   if (!g) { const rg = document.createRange(); rg.selectNodeContents(e); const q = rg.getBoundingClientRect(); if (q.width >= 2 && q.height >= 2) verlauf.push({ t: t.slice(0, 24), farbe: cs.color, x: q.left, y: q.top, b: q.width, h: q.height }); continue; }
   const ff = f.a < 1 ? mix(f, g) : f;
   let a = lum(ff), b = lum(g); if (a < b) { const z = a; a = b; b = z; } const v = (a + 0.05) / (b + 0.05);
   if (v < grenze) aus.push(Math.round(v * 100) / 100 + ' «' + t.slice(0, 24) + '» ' + cs.color); }
 return { aus: aus.slice(0, 4), verlauf }; }"""


def lum(c):
    def f(v):
        v /= 255
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])


def farbe(text):
    z = [float(x) for x in text[text.index("(") + 1:text.index(")")].replace("/", " ").replace(",", " ").split()]
    return z[0], z[1], z[2], (z[3] if len(z) > 3 else 1.0)


def messe(s, grenze):
    """Gibt die Texte unter «grenze» zurück: einfarbige Gründe über die Farbwerte, Verläufe und Bilder über die echten Pixel."""
    s.mouse.move(1, 1)                                   # kein hängender Hover-Zustand (Überlagerung hellt Zeitraum-Knöpfe auf)
    r = s.evaluate(KONTRAST_JS, grenze)
    schlecht = list(r["aus"])
    if r["verlauf"]:
        s.evaluate("() => { const e = document.createElement('style'); e.id = 'kontrast-unsichtbar'; e.textContent = '*{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important}svg text{fill:transparent!important}'; document.head.appendChild(e); }")
        png = s.screenshot()
        s.evaluate("() => document.getElementById('kontrast-unsichtbar').remove()")
        bild = Image.open(io.BytesIO(png)).convert("RGB")
        m = bild.width / 393
        for v in r["verlauf"]:
            box = (max(0, int(v["x"] * m)), max(0, int(v["y"] * m)), min(bild.width, int((v["x"] + v["b"]) * m)), min(bild.height, int((v["y"] + v["h"]) * m)))
            if box[2] - box[0] < 2 or box[3] - box[1] < 2:
                continue
            grund = ImageStat.Stat(bild.crop(box)).median[:3]
            fr, fg, fb, fa = farbe(v["farbe"])
            vorn = (fr * fa + grund[0] * (1 - fa), fg * fa + grund[1] * (1 - fa), fb * fa + grund[2] * (1 - fa))
            a, b = lum(vorn), lum(grund)
            k = (max(a, b) + 0.05) / (min(a, b) + 0.05)
            if k < grenze:
                schlecht.append(f"{round(k, 2)} «{v['t']}» {v['farbe']} auf Verlauf/Bild")
    return schlecht[:4]


def lauf(pw, port, schema, fehler, schritte, konsole):
    def pruefe(name, ok, info=""):
        schritte.append(f"{schema}: {name}")
        if not ok:
            fehler.append(f"{schema}: {name} {info}".strip())

    br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"], headless=True)
    ctx = br.new_context(viewport={"width": 393, "height": 852}, device_scale_factor=2, color_scheme=schema, service_workers="block", timezone_id="Europe/Zurich", locale="de-CH")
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
    s.clock.set_fixed_time("2026-12-09T09:00:00+01:00")        # fester Mittwoch: gleiche Demo-Woche an jedem Tag
    s.goto(f"http://127.0.0.1:{port}/demo.html#heute")
    s.wait_for_selector("#leiste button", state="visible", timeout=15000)
    s.wait_for_function("() => !!window.APP", timeout=15000)
    s.add_style_tag(content="#banner,.demo-banner{display:none!important}")
    s.wait_for_timeout(1200)

    # ---- A: Farbkontrast der Hauptansichten
    for ansicht in ("heute", "kalender", "plan", "analyse", "profil"):
        s.evaluate(f"location.hash = '#{ansicht}'"); s.wait_for_timeout(900)
        schlecht = messe(s, 3.0)
        pruefe(f"Kontrast {ansicht}: kein Text unter 3 : 1", not schlecht, str(schlecht))
    # Blätter, deren Farben über eigene Variablen laufen (Kartentitel, Pille, Kopfstreifen)
    for ansicht, text in (("analyse", "TRAINING STATUS"), ("analyse", "TRAININGSUMFANG"), ("analyse", "CHECK-IN"), ("analyse", "MONITORING")):
        s.evaluate(f"location.hash = '#{ansicht}'"); s.wait_for_timeout(700)
        loc = s.get_by_text(text)
        for i in range(loc.count()):
            if loc.nth(i).is_visible():
                loc.nth(i).click(); break
        s.wait_for_timeout(900)
        schlecht = messe(s, 3.0)
        pruefe(f"Kontrast Blatt {text}: kein Text unter 3 : 1", not schlecht, str(schlecht))
        s.keyboard.press("Escape"); s.wait_for_timeout(300)
        if s.locator("#v59-ov [data-x]").count() and s.locator("#v59-ov:visible").count():
            s.click("#v59-ov [data-x]"); s.wait_for_timeout(300)

    # ---- B: «Training planen» – Titel mittig, 22 px / 650
    s.evaluate("location.hash = '#kalender'"); s.wait_for_timeout(900)
    s.evaluate('window.APP.tagBlatt("2026-12-18")'); s.wait_for_selector("#v59-ov [data-mpadd]", timeout=6000)
    s.click("#v59-ov [data-mpadd]"); s.wait_for_selector("#v59-ov [data-mpsp]", timeout=6000); s.wait_for_timeout(500)
    t = s.evaluate("""() => { const text = (e) => { const g = document.createRange(); g.selectNodeContents(e); const r = g.getBoundingClientRect(); return Math.round(r.left + r.width / 2); };
      const h = document.querySelector('#v59-ov-h'), cs = getComputedStyle(h), o = document.querySelector('#v59-ov').getBoundingClientRect();
      const sub = h.parentElement.querySelector('.sub');
      return { px: cs.fontSize, w: cs.fontWeight, mitte: text(h), blatt: Math.round(o.left + o.width / 2), subMitte: sub ? text(sub) : null }; }""")
    pruefe("Training planen: Titel 22 px / 650", t["px"] == "22px" and t["w"] == "650", str(t))
    pruefe("Training planen: Titel und Datum mittig", abs(t["mitte"] - t["blatt"]) <= 6 and (t["subMitte"] is None or abs(t["subMitte"] - t["blatt"]) <= 6), str(t))
    s.screenshot(path=str(BILDER / f"planen-{schema}.png"))
    s.keyboard.press("Escape"); s.wait_for_timeout(300)
    if s.locator("#v59-ov:visible").count():
        s.click("#v59-ov [data-x]"); s.wait_for_timeout(300)

    # ---- C: Briefing einer gesperrten Einheit
    uid = s.evaluate("""() => { const e = [...document.querySelectorAll('[data-k4e]')].map((x) => x.dataset.k4e).find((k) => /^v-2026-12-1[0-9]-/.test(k)); return e || null; }""")
    pruefe("Kalender-Liste hat eine künftige Einheit", bool(uid), str(uid))
    if uid:
        s.click(f"[data-k4e='{uid}']")
        s.wait_for_selector("[data-v73=sperren]", timeout=8000); s.wait_for_timeout(500)
        s.click("[data-v73=sperren]"); s.wait_for_timeout(900)
        r = s.evaluate("""() => { const c = [...document.querySelectorAll('[data-v73=datum],[data-v73=zeit],[data-v73=sperren]')].map((b) => b.getBoundingClientRect());
          return { rechts: Math.round(Math.max(...c.map((x) => x.right))), breit: window.innerWidth, n: c.length, text: document.querySelector('[data-v73=sperren]').innerText.trim() }; }""")
        pruefe("Briefing gesperrt: Chip «Entsperren»", "Entsperren" in r["text"], str(r))
        pruefe("Briefing gesperrt: Chip-Reihe mit Rand (letzter Chip endet vor 381 pt)", r["rechts"] <= r["breit"] - 12, str(r))
        s.screenshot(path=str(BILDER / f"briefing-gesperrt-{schema}.png"))
    br.close()


def main():
    fehler, schritte, konsole = [], [], []
    srv = socketserver.TCPServer(("127.0.0.1", 0), Still)
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    with sync_playwright() as pw:
        for schema in ("dark", "light"):
            lauf(pw, port, schema, fehler, schritte, konsole)
    fehler += [f"Konsole: {k}" for k in konsole[:5]]
    print(f"{len(schritte)} Prüfungen, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    print("DURCHKLICK ABSCHLUSS:", "bestanden" if not fehler else "nicht bestanden")
    sys.exit(1 if fehler else 0)


main()
