"""Durchklick-Test «Grosse Schrift» (V9.99.95, grosse-schrift-1.0): «Heute» bei Anzeigezoom 100 %, 150 % und 200 %, Chrome headless gegen demo.html (erfundene Daten).

Aufruf im Repository: python3 -I tools/durchklick_grosse_schrift.py [Ordner für Bilder]
Breiten: 393 pt (normal), 262 pt (Anzeigezoom ca. 150 %), 196 pt (ca. 200 %), dunkel und hell. Geprüft wird auf «Heute»:
 A. Die Seite wird nicht breiter als der Bildschirm (vorher 314 statt 262 pt: der Titel «Ironman Notebook» war zu breit).
 B. Kein Text ist abgeschnitten (vorher «AMPE», «STATU», «CHEC» in den Kacheln).
 C. Nichts steht über den rechten Rand, ausser in Bereichen, die absichtlich seitwärts wischen (Wochenleiste).
 D. Jedes Tippziel ist mindestens 24 pt breit und hoch (vorher Wochentage 23 und 14 pt breit).
 E. Bei 262 pt und 196 pt: «Check-in überspringen» und «Check-in» liegen innerhalb ihrer Karte.
Fehler: Exit-Code 1."""
import importlib.util, pathlib, socketserver, sys, threading
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_grosse_schrift")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

MESS_JS = r"""() => {
  const sichtbar = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const pfad = (el) => { let s = el.tagName.toLowerCase(); if (el.id) s += '#' + el.id; else if (el.classList.length) s += '.' + [...el.classList].slice(0, 2).join('.'); return s; };
  const wurzel = document.getElementById('view-heute');
  const abgeschnitten = [], ueber = [], klein = [];
  for (const el of wurzel.querySelectorAll('*')) {
    if (!sichtbar(el)) continue; const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
    if ((cs.overflowX === 'hidden' || cs.textOverflow === 'ellipsis') && el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0 && (el.textContent || '').trim()) abgeschnitten.push(pfad(el) + ' «' + el.textContent.trim().slice(0, 24) + '» ' + el.scrollWidth + '>' + el.clientWidth);
    if (r.right > innerWidth + 1 && r.left < innerWidth) { let p = el.parentElement, ok = false; while (p && p !== wurzel) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll') { ok = true; break; } p = p.parentElement; } if (!ok) ueber.push(pfad(el) + ' «' + (el.textContent || '').trim().slice(0, 20) + '» ' + Math.round(r.right)); }
    if (el.matches('button, a[href], [role=button], [onclick], input, select') && (r.height < 24 || r.width < 24) && r.right > 0 && r.left < innerWidth) {
      let p = el.parentElement, wisch = false; while (p && p !== wurzel) { const o = getComputedStyle(p).overflowX; if ((o === 'auto' || o === 'scroll') && r.right > p.getBoundingClientRect().right) wisch = true; p = p.parentElement; }
      if (!wisch) klein.push(pfad(el) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
    }
  }
  const karteInnen = [];
  for (const sel of ['[data-ci="aus"]', '[data-ci="blatt"]']) { const b = wurzel.querySelector(sel); if (b && sichtbar(b)) { const k = b.closest('.card, .gruss, section, article') || b.parentElement.parentElement, rb = b.getBoundingClientRect(), rk = k.getBoundingClientRect(); karteInnen.push({ sel, ok: rb.left >= rk.left - 1 && rb.right <= rk.right + 1 }); } }
  return { scrollW: document.documentElement.scrollWidth, innerW: innerWidth, abgeschnitten, ueber, klein, karteInnen };
}"""


def lauf(pw, port, breite, schema, fehler, schritte, konsole):
    def pruefe(name, ok, info=""):
        schritte.append(f"{schema} {breite}: {name}")
        if not ok:
            fehler.append(f"{schema} {breite}: {name} {info}".strip())

    br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"], headless=True)
    hoehe = int(852 * 393 / breite) if breite < 393 else 852
    ctx = br.new_context(viewport={"width": breite, "height": hoehe}, device_scale_factor=2, is_mobile=True, has_touch=True, color_scheme=schema, service_workers="block", timezone_id="Europe/Zurich", locale="de-CH")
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
    s.clock.set_fixed_time("2026-12-09T09:00:00+01:00")
    s.goto(f"http://127.0.0.1:{port}/demo.html#heute")
    s.wait_for_selector("#leiste button", state="visible", timeout=20000)
    s.wait_for_function("() => !!window.APP", timeout=20000)
    s.add_style_tag(content="#banner,.demo-banner{display:none!important}")
    s.wait_for_timeout(1500)
    r = s.evaluate(MESS_JS)
    pruefe("A Seite nicht breiter als der Bildschirm", r["scrollW"] <= breite and r["innerW"] <= breite, f"scrollW {r['scrollW']} innerW {r['innerW']}")
    pruefe("B kein abgeschnittener Text", not r["abgeschnitten"], str(r["abgeschnitten"][:4]))
    pruefe("C nichts über dem rechten Rand", not r["ueber"], str(r["ueber"][:4]))
    pruefe("D Tippziele mindestens 24 pt", not r["klein"], str(r["klein"][:4]))
    if breite < 393:
        pruefe("E «Check-in überspringen» und «Check-in» innerhalb der Karte", all(k["ok"] for k in r["karteInnen"]), str(r["karteInnen"]))
    s.screenshot(path=str(BILDER / f"heute-{schema}-{breite}.png"))
    br.close()


def main():
    fehler, schritte, konsole = [], [], []
    srv = socketserver.TCPServer(("127.0.0.1", 0), Still)
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    with sync_playwright() as pw:
        for schema in ("dark", "light"):
            for breite in (393, 262, 196):
                lauf(pw, port, breite, schema, fehler, schritte, konsole)
    for k in konsole:
        fehler.append("Konsole: " + k)
    print(f"{len(schritte)} Prüfungen, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    print("DURCHKLICK GROSSE SCHRIFT:", "bestanden" if not fehler else "FEHLER")
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
