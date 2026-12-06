"""Ladezeit der Seite messen (V9.65.0, start-messen-1.0): Chrome headless gegen die lokale Seite, mit gebremster Verbindung und gebremstem Rechner.

Aufruf im Repository:
  python3 -I tools/messen_start.py                (demo.html: erfundene Daten, nichts Echtes)
  SPUREN_PW=… python3 -I tools/messen_start.py index   (echte Seite mit Passwort aus der Umgebungsvariable; nur die Zahlen werden gedruckt)
Gedruckt werden nur Zeiten, Grössen und Skriptnamen – keine Inhalte der Daten. Das Passwort steht nie in einer Datei.
Gemessen wird: DOMContentLoaded, load, Zeit bis zum ersten sichtbaren Inhalt, lange Aufgaben (> 50 ms) des Hauptthreads, die zehn grössten
Übertragungen und die zehn langsamsten Skripte. Bremse: CPU 3-fach langsamer (grob ein älteres iPhone), Netz «schnelles 4G» (9 Mbit/s, 170 ms).
Playwright und Chrome müssen vorhanden sein (wie bei den Durchklicks). Die Karten- und Fremddienste werden nicht geladen (abgefangen). """
import http.server
import json
import os
import pathlib
import socketserver
import sys
import threading
import time

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SEITE = "index.html" if (len(sys.argv) > 1 and sys.argv[1] == "index") else "demo.html"
PW = os.environ.get("SPUREN_PW", "")


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(ROOT), **k)

    def log_message(self, *a):
        pass


def main():
    srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), Handler)
    srv.daemon_threads = True
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True)
        seite = ctx.new_page()
        cdp = ctx.new_cdp_session(seite)
        cdp.send("Emulation.setCPUThrottlingRate", {"rate": 3})
        cdp.send("Network.enable")
        cdp.send("Network.emulateNetworkConditions", {"offline": False, "latency": 170, "downloadThroughput": 9 * 1024 * 1024 // 8, "uploadThroughput": 3 * 1024 * 1024 // 8})
        # Fremddienste und Kartenkacheln gar nicht erst laden
        seite.route("**/*", lambda r: r.continue_() if r.request.url.startswith(f"http://127.0.0.1:{port}") else r.abort())
        seite.add_init_script("""
          window.__lang = []; try { new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__lang.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({ entryTypes: ["longtask"] }); } catch (e) {}
        """)
        t0 = time.time()
        seite.goto(f"http://127.0.0.1:{port}/{SEITE}", wait_until="commit")
        seite.wait_for_load_state("load", timeout=120000)
        t_load = time.time() - t0
        sichtbar = None
        if SEITE == "index.html" and PW:
            t1 = time.time()
            seite.fill("input[type=password]", PW)
            seite.keyboard.press("Enter")
            try:
                seite.wait_for_function("() => !document.querySelector('input[type=password]') || document.querySelector('input[type=password]').offsetParent === null", timeout=120000)
                sichtbar = time.time() - t1
            except Exception:
                sichtbar = None
        else:
            seite.wait_for_timeout(1500)
        seite.wait_for_timeout(1500)
        nav = seite.evaluate("() => { const n = performance.getEntriesByType('navigation')[0]; return { dcl: Math.round(n.domContentLoadedEventEnd), load: Math.round(n.loadEventEnd) }; }")
        paint = seite.evaluate("() => Object.fromEntries(performance.getEntriesByType('paint').map((e) => [e.name, Math.round(e.startTime)]))")
        res = seite.evaluate("() => performance.getEntriesByType('resource').map((e) => ({ n: e.name.split('/').slice(-2).join('/').slice(0, 60), b: e.transferSize || e.encodedBodySize || 0, d: Math.round(e.duration), s: Math.round(e.startTime) }))")
        lang = seite.evaluate("() => window.__lang")
        # zweiter Start: Seite schliessen und neu öffnen (Zwischenspeicher des Browsers gefüllt), wie beim Öffnen der App am nächsten Tag
        warm = None
        try:
            t2 = time.time()
            seite.reload(wait_until="load", timeout=120000)
            t_warm = time.time() - t2
            seite.wait_for_timeout(3000)         # der Datenabruf ist nicht Teil von «load», er endet danach
            dw = seite.evaluate("() => { const r = performance.getEntriesByType('resource').find((e) => /data\\.enc\\.json/.test(e.name)); return r ? { b: r.transferSize, d: Math.round(r.duration) } : null; }")
            warm = (round(t_warm * 1000), dw)
        except Exception:
            warm = None
        b.close()
    srv.shutdown()
    tot = sum(r["b"] for r in res)
    print(f"Seite: {SEITE} (CPU 3x langsamer, 4G 9 Mbit/s, 170 ms)")
    print(f"Übertragen: {len(res)} Dateien, {tot / 1e6:.2f} MB")
    print(f"DOMContentLoaded: {nav['dcl']} ms, load: {nav['load']} ms, erste Farbe: {paint.get('first-paint', '?')} ms, erster Inhalt: {paint.get('first-contentful-paint', '?')} ms")
    if sichtbar is not None:
        print(f"Nach Passwort bis die Abfrage weg ist: {sichtbar * 1000:.0f} ms")
    summe = sum(d for _, d in lang)
    print(f"Lange Aufgaben (> 50 ms): {len(lang)}, zusammen {summe} ms; die fünf längsten: {sorted(lang, key=lambda x: -x[1])[:5]}")
    if warm:
        print(f"Zweiter Start (Zwischenspeicher gefüllt): load nach {warm[0]} ms" + (f", data.enc.json: {warm[1]['b'] / 1000:.1f} kB übertragen in {warm[1]['d']} ms" if warm[1] else ""))
    print("Grösste Übertragungen:")
    for r in sorted(res, key=lambda r: -r["b"])[:10]:
        print(f"  {r['b'] / 1000:8.0f} kB  {r['d']:6d} ms  {r['n']}")
    print("Langsamste Dateien:")
    for r in sorted(res, key=lambda r: -r["d"])[:10]:
        print(f"  {r['d']:6d} ms  start {r['s']:6d}  {r['b'] / 1000:7.0f} kB  {r['n']}")


if __name__ == "__main__":
    main()
