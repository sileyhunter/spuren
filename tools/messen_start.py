"""Ladezeit der Seite messen (V9.65.0 start-messen-1.0, V9.66.0 start-messen-2.0): Chrome headless gegen die lokale Seite, mit gebremster Verbindung und gebremstem Rechner.

Aufruf im Repository:
  python3 -I tools/messen_start.py                (demo.html: erfundene Daten, nichts Echtes)
  SPUREN_PW=… python3 -I tools/messen_start.py index   (echte Seite mit Passwort aus der Umgebungsvariable; nur die Zahlen werden gedruckt)
Gedruckt werden nur Zeiten, Grössen und Skriptnamen – keine Inhalte der Daten. Das Passwort steht nie in einer Datei.
Gemessen wird: DOMContentLoaded, load, Zeit bis zum ersten sichtbaren Inhalt, lange Aufgaben (> 50 ms) des Hauptthreads, die zehn grössten
Übertragungen und die zehn langsamsten Skripte. Bremse: CPU 3-fach langsamer (grob ein älteres iPhone), Netz «schnelles 4G» (9 Mbit/s, 170 ms).
Playwright und Chrome müssen vorhanden sein (wie bei den Durchklicks).

Zwei Fallen, die diese Fassung vermeidet (V9.66.0): (1) Mit page.route (Anfragen abfangen) schaltet Playwright den Zwischenspeicher des Browsers ab –
darum werden Fremddienste hier über --host-resolver-rules gesperrt, nicht abgefangen. (2) Die Übertragungsgrösse im Browser (transferSize) ist 0, sobald
der Service Worker die Antwort liefert – darum zählt der Server selbst, wie oft er data.enc.json ganz (200) oder nur als «unverändert» (304) ausgeliefert hat.
Ausgewiesen werden der erste Start (Zwischenspeicher leer) und der zweite Start (Seite neu geöffnet, Zwischenspeicher gefüllt). """
import http.server
import json
import os
import socketserver
import sys
import threading
import time
import pathlib
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SEITE = "index.html" if (len(sys.argv) > 1 and sys.argv[1] == "index") else "demo.html"
PW = os.environ.get("SPUREN_PW", "")
DATEN = []          # (Start-Nr., Status, Bytes) je Abruf von data.enc.json beim Server
START = [0]


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(ROOT), **k)

    def log_message(self, *a):
        pass

    def send_response(self, code, message=None):
        self._code = int(code)
        self._laenge = 0
        super().send_response(code, message)

    def send_header(self, keyword, value):
        if keyword.lower() == "content-length" and self._code == 200:
            self._laenge = int(value)
        super().send_header(keyword, value)

    def end_headers(self):
        if self.command == "GET" and self.path.split("?")[0].endswith("/data.enc.json"):
            DATEN.append((START[0], self._code, self._laenge))
        super().end_headers()


def main():
    srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), Handler)
    srv.daemon_threads = True
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"])      # Fremddienste und Kartenkacheln: nicht erreichbar
        ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True)
        seite = ctx.new_page()
        cdp = ctx.new_cdp_session(seite)
        cdp.send("Emulation.setCPUThrottlingRate", {"rate": 3})
        cdp.send("Network.enable")
        cdp.send("Network.emulateNetworkConditions", {"offline": False, "latency": 170, "downloadThroughput": 9 * 1024 * 1024 // 8, "uploadThroughput": 3 * 1024 * 1024 // 8})
        seite.add_init_script("""
          window.__lang = []; try { new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__lang.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({ entryTypes: ["longtask"] }); } catch (e) {}
        """)
        START[0] = 1
        t0 = time.time()
        seite.goto(f"http://127.0.0.1:{port}/{SEITE}", wait_until="commit")
        seite.wait_for_load_state("load", timeout=120000)
        t_load = time.time() - t0
        sichtbar = None
        if SEITE == "index.html" and PW:
            t1 = time.time()
            seite.fill("input[type=password]", PW)
            if seite.query_selector("#lock-keep"):
                seite.check("#lock-keep")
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
        # zweiter Start: Seite neu öffnen (Zwischenspeicher gefüllt, Schlüssel gespeichert), wie beim Öffnen der App am nächsten Tag
        warm = None
        try:
            START[0] = 2
            t2 = time.time()
            seite.goto(f"http://127.0.0.1:{port}/{SEITE}", wait_until="load", timeout=120000)
            if SEITE == "index.html" and PW:
                try:
                    seite.wait_for_function("() => !!window.SPUREN_DATEN", timeout=120000)       # gesetzt, sobald die Daten entschlüsselt sind (gespeicherter Schlüssel)
                except Exception:
                    pass
            warm = round((time.time() - t2) * 1000)
            seite.wait_for_timeout(2000)
        except Exception:
            warm = None
        b.close()
    srv.shutdown()
    tot = sum(r["b"] for r in res)
    print(f"Seite: {SEITE} (CPU 3x langsamer, 4G 9 Mbit/s, 170 ms)")
    print(f"Übertragen (erster Start, laut Browser): {len(res)} Dateien, {tot / 1e6:.2f} MB")
    print(f"DOMContentLoaded: {nav['dcl']} ms, load: {nav['load']} ms, erste Farbe: {paint.get('first-paint', '?')} ms, erster Inhalt: {paint.get('first-contentful-paint', '?')} ms")
    if sichtbar is not None:
        print(f"Nach Passwort bis die Abfrage weg ist: {sichtbar * 1000:.0f} ms")
    summe = sum(d for _, d in lang)
    print(f"Lange Aufgaben (> 50 ms): {len(lang)}, zusammen {summe} ms; die fünf längsten: {sorted(lang, key=lambda x: -x[1])[:5]}")
    for nr in (1, 2):
        z = [(c, n) for (s, c, n) in DATEN if s == nr]
        txt = ", ".join(f"{'ganz' if c == 200 else 'unverändert (304)' if c == 304 else c}{f' {n / 1e6:.2f} MB' if c == 200 else ''}" for c, n in z) or "nicht abgerufen"
        print(f"data.enc.json beim {nr}. Start (Serverzählung): {txt}")
    if warm is not None:
        print(f"Zweiter Start: Seite {'bereit' if PW and SEITE == 'index.html' else 'geladen'} nach {warm} ms")
    print("Grösste Übertragungen:")
    for r in sorted(res, key=lambda r: -r["b"])[:10]:
        print(f"  {r['b'] / 1000:8.0f} kB  {r['d']:6d} ms  {r['n']}")
    print("Langsamste Dateien:")
    for r in sorted(res, key=lambda r: -r["d"])[:10]:
        print(f"  {r['d']:6d} ms  start {r['s']:6d}  {r['b'] / 1000:7.0f} kB  {r['n']}")


if __name__ == "__main__":
    main()
