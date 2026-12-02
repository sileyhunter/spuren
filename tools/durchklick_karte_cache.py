"""Durchklick-Test Karte technisch (V9.36.0, Etappe B8: karte-cache-1.0).

Aufruf im Repository: python3 -I tools/durchklick_karte_cache.py
Chrome headless gegen demo.html (erfundene Daten, Attrappe statt MapLibre, Gerüst wie tools/durchklick_lauf.py). Geprüft wird: erstes Öffnen rechnet die Heatmap,
der Kartenausschnitt wird gemerkt, die Heatmap liegt verschlüsselt (nicht als Klartext) im Gerät; nach dem Neuladen kommt dieselbe Heatmap ohne Neuberechnung aus dem Gerät,
der gemerkte Ausschnitt wird hergestellt und das Kerngebiet nicht neu eingepasst. Fehler: Exit-Code 1 und Liste der Schritte."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
PNG, Still = _dk.PNG, _dk.Still
# Attrappe erweitern: Sprung, Drehung, Neigung (die Attrappe der Karte kennt sie nicht)
ATTRAPPE = _dk.ATTRAPPE.replace("    getZoom() {", "    jumpTo(o) { window.__karte.sprung = o; }\n    getBearing() { return 0; }\n    getPitch() { return 0; }\n    getZoom() {", 1)

LESE = """() => {
  const k = window.__karte || {}, f = (k.daten && k.daten.tracks && k.daten.tracks.features) || [];
  return { stand: window.__heatStand || null, berechnet: window.__heatBerechnet || 0, n: f.length, sprung: k.sprung || null, fit: !!k.fit };
}"""
MERKEN = """() => {
  const k = window.__karte; k.mitte = [9.41, 46.93]; k.zoom = 12.5;
  ((k.map._h || {}).moveend || []).forEach((f) => f({}));
}"""
ANSICHT = """() => { for (let i = 0; i < localStorage.length; i++) { const key = localStorage.key(i); if (key.endsWith('sf.ansicht')) return JSON.parse(localStorage.getItem(key)); } return null; }"""
IDB = """() => new Promise((ok) => {
  const r = indexedDB.open('sf-heat', 1);
  r.onsuccess = () => { const db = r.result; if (!db.objectStoreNames.contains('c')) { db.close(); return ok(null); }
    const q = db.transaction('c').objectStore('c').getAll(); q.onsuccess = () => { db.close(); ok(q.result.map((x) => ({ sig: x.sig, enc: typeof x.enc === 'string' ? x.enc.slice(0, 40) : null, laenge: (x.enc || '').length }))); }; q.onerror = () => ok(null); };
  r.onerror = () => ok(null);
})"""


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
        ctx = br.new_context(viewport={"width": 390, "height": 844}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", has_touch=True, is_mobile=True)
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

        seite.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)

        # 1. erstes Öffnen
        seite.goto(f"http://127.0.0.1:{port}/demo.html")
        seite.wait_for_selector("#map canvas", state="attached", timeout=15000)
        seite.wait_for_function("() => window.__heatStand", timeout=20000)
        a = seite.evaluate(LESE)
        pruefe("Erstes Öffnen: Heatmap wird berechnet", a["stand"] == "berechnet" and a["berechnet"] == 1, str(a))
        pruefe("Erstes Öffnen: es gibt Linien", a["n"] > 0, str(a))
        pruefe("Erstes Öffnen ohne gemerkten Ausschnitt: Kerngebiet wird eingepasst", a["fit"] and not a["sprung"], str(a))

        # 2. Ausschnitt merken und Heatmap im Gerät
        seite.evaluate(MERKEN)
        seite.wait_for_timeout(1000)
        v = seite.evaluate(ANSICHT)
        pruefe("Kartenausschnitt wird gemerkt (Mitte, Zoom)", bool(v) and abs(v["c"][0] - 9.41) < 1e-6 and abs(v["c"][1] - 46.93) < 1e-6 and abs(v["z"] - 12.5) < 1e-6, str(v))
        seite.wait_for_function("() => window.__heatGespeichert || window.__heatFehler", timeout=30000)
        pruefe("Heatmap speichern ohne Fehler", seite.evaluate("() => !window.__heatFehler"), str(seite.evaluate("() => window.__heatFehler")))
        rec = seite.evaluate(IDB)
        pruefe("Heatmap liegt im Gerät, verschlüsselt (Base64, kein JSON)", bool(rec) and len(rec) == 1 and rec[0]["laenge"] > 100 and not rec[0]["enc"].lstrip().startswith(("{", "[")) and "feats" not in rec[0]["enc"], str(rec))
        pruefe("Unterschrift gehört zu «heat-1»", bool(rec) and rec[0]["sig"].startswith("heat-1:"), str(rec))

        # 3. Neu laden: aus dem Gerät, ohne Neuberechnung
        seite.reload()
        seite.wait_for_selector("#map canvas", state="attached", timeout=15000)
        seite.wait_for_function("() => window.__heatStand", timeout=20000)
        b = seite.evaluate(LESE)
        pruefe("Neu laden: Heatmap kommt aus dem Gerät", b["stand"] == "gespeichert", str(b))
        pruefe("Neu laden: nichts neu berechnet", b["berechnet"] == 0, str(b))
        pruefe("Neu laden: gleiche Zahl Linien wie vorher", b["n"] == a["n"], f"{b['n']} gegen {a['n']}")
        pruefe("Neu laden: gemerkter Ausschnitt hergestellt", bool(b["sprung"]) and abs(b["sprung"]["center"][0] - 9.41) < 1e-6 and abs(b["sprung"]["zoom"] - 12.5) < 1e-6, str(b))
        pruefe("Neu laden: Kerngebiet wird nicht über den Ausschnitt gelegt", not b["fit"], str(b))

        # 4. geänderte Aktivitäten → neue Unterschrift → neu rechnen
        schritte.append("Hinweis: Neuberechnung bei geänderten Aktivitäten ist in tests/test_v9360.cjs (Unterschrift) geprüft")
        br.close()
    srv.shutdown()

    if konsole:
        fehler.append("Konsole: " + "; ".join(sorted(set(konsole))[:5]))
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("  FEHLER:", f)
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
