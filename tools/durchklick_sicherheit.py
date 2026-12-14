"""Durchklick-Test «Sicherheit und Datensicherung» (V9.99.78, sicherheit-1.0): Chrome headless, nur erfundene Daten und ein erfundenes Testpasswort.

Aufruf im Repository: python3 -I tools/durchklick_sicherheit.py [--ohne-xss] [Ordner für Bilder]
Teil 1 – Wiederherstellung (ca. 30 s): Die erfundenen Demo-Daten werden mit einem Testpasswort zu einer echten data.enc.json verschlüsselt (tools/crypt.mjs) und auf einem lokalen Server
  wie die echte Seite geöffnet. Geprüft: Sperrbildschirm, falsches Passwort wird abgewiesen und hinterlässt keinen Schlüssel, richtiges Passwort entsperrt, «Auf diesem Gerät merken» legt
  nur einen 32-Byte-Schlüssel (kein Passwort) ab, Eingaben und Export-Datei enthalten den Klartext nicht, der Service-Worker-Cache enthält nur Verschlüsseltes. Dann Wiederherstellung wie nach
  einem Verlust: ein zweiter, leerer Browser mit nur data.enc.json und Passwort → Daten da; «Sicherung laden» spielt die exportierte Eingabe ein. Fehlerfälle: gekürzte Datei, falsche Rundenzahl und
  kaputtes JSON melden «beschädigt» (nicht «Passwort falsch»), ein geändertes Zeichen meldet wie ein falsches Passwort (nicht unterscheidbar), fehlende Datei zeigt die erfundenen Beispieldaten.
Teil 2 – Angriffstext (ca. 3 min, mit --ohne-xss übersprungen): Auf einer Kopie der Demo wird an alle Freitextfelder ein Angriffstext (<img onerror>) gehängt; der Roboter tippt Laktat und Analyse
  durch. Es darf kein Bild «x» entstehen und kein Skript laufen.
Fehler: Exit-Code 1."""
import base64
import http.server
import json
import pathlib
import re
import shutil
import socketserver
import subprocess
import sys
import tempfile
import threading
import time
import importlib.util

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
ARGS = [a for a in sys.argv[1:] if not a.startswith("--")]
OHNE_XSS = "--ohne-xss" in sys.argv
BILDER = pathlib.Path(ARGS[0]) if ARGS else pathlib.Path("/tmp/durchklick_sicherheit")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG
CHART = eval(re.search(r"^CHART = (.*)$", (ROOT / "tools" / "durchklick_erholung.py").read_text(), re.M).group(1))   # Attrappe für Chart.js (Netz gesperrt)
PW = "Pruefung-Nur-Erfunden-2026"          # erfunden, gehört zu keiner echten Seite
MARK = "TESTEINGABE-GEHEIM-4711"
fehler, schritte = [], []


def pruefe(name, ok, info=""):
    schritte.append(name)
    print(("ok      " if ok else "FEHLER  ") + name + (f"  [{info}]" if info and not ok else ""))
    if not ok:
        fehler.append(f"{name} {info}".strip())


def serve(ordner):
    class H(http.server.SimpleHTTPRequestHandler):
        def __init__(s, *a, **k):
            super().__init__(*a, directory=str(ordner), **k)

        def log_message(s, *a):
            pass
    srv = socketserver.TCPServer(("127.0.0.1", 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, srv.server_address[1]


def fremd_setzen(s, port):
    def fremd(route):
        u = route.request.url
        if u.endswith("maplibre-gl.js"):
            route.fulfill(status=200, content_type="application/javascript", body=ATTRAPPE)
        elif u.endswith("maplibre-gl.css"):
            route.fulfill(status=200, content_type="text/css", body="")
        elif u.endswith("chart.umd.min.js"):
            route.fulfill(status=200, content_type="application/javascript", body=CHART)
        else:
            route.abort()
    s.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)


def seite_kopieren(ziel):
    """Die Seite ohne Daten, Werkzeuge und Doku (nur was der Browser braucht)."""
    shutil.rmtree(ziel, ignore_errors=True)
    shutil.copytree(ROOT, ziel, ignore=shutil.ignore_patterns(".git", "work", "data.json", "data.enc.json", "serien", "eingang", "bilder", "tests", "docs", "tools", "node_modules", ".github"))


def teil1(arbeit, br):
    site = arbeit / "site"
    seite_kopieren(site)
    # erfundene Demo-Daten als data.json (ausserhalb des Repositorys), verschlüsseln wie die echte Seite
    srv0, p0 = serve(ROOT)
    s0 = br.new_context().new_page()
    fremd_setzen(s0, p0)
    s0.goto(f"http://127.0.0.1:{p0}/demo.html#analyse")
    s0.wait_for_selector("[data-an-sport]", timeout=20000)
    (arbeit / "data.json").write_text(json.dumps(s0.evaluate("() => JSON.parse(JSON.stringify(V5UI.C.D))"), ensure_ascii=False))
    s0.context.close()
    srv0.shutdown()
    r = subprocess.run(["node", str(ROOT / "tools" / "crypt.mjs"), "encrypt", str(arbeit / "data.json"), str(site / "data.enc.json")], env={"SPUREN_PW": PW, "PATH": "/usr/local/bin:/usr/bin:/bin"}, capture_output=True, text=True)
    pruefe("Testdaten verschlüsselt (crypt.mjs)", r.returncode == 0, r.stderr[:100])
    kopf = json.loads((site / "data.enc.json").read_text())
    pruefe("Format: v2 (V9.99.89, erst komprimiert), 250 000 Runden, Salz 16 Byte, IV 12 Byte", kopf["v"] == 2 and kopf["iter"] == 250000 and len(base64.b64decode(kopf["salt"])) == 16 and len(base64.b64decode(kopf["iv"])) == 12)
    srvA, pA = serve(site)
    ctxA = br.new_context(accept_downloads=True, viewport={"width": 393, "height": 852})
    sA = ctxA.new_page()
    fremd_setzen(sA, pA)
    sA.goto(f"http://127.0.0.1:{pA}/index.html")
    sA.wait_for_selector("#lock:not([hidden])", timeout=15000)
    pruefe("A: Sperrbildschirm, ohne Passwort keine Daten im Speicher", sA.evaluate("() => !window.SPUREN_DATEN"))
    ok_knopf = "#lock-form button[type=submit], #lock-form .btn.primary"
    sA.fill("#lock-pw", "falsches-passwort")
    sA.click(ok_knopf)
    sA.wait_for_timeout(1500)
    t = sA.inner_text("#lock-msg")
    pruefe("A: falsches Passwort wird abgewiesen", "stimmt nicht" in t, t)
    pruefe("A: nach falschem Passwort bleibt kein Schlüssel im Gerät", sA.evaluate("() => localStorage.getItem('sf.key')") is None)
    sA.fill("#lock-pw", PW)
    t0 = time.time()
    sA.click(ok_knopf)
    sA.wait_for_function("() => window.SPUREN_DATEN && !!window.SPUREN_VAULT", timeout=30000)
    dt = time.time() - t0
    pruefe("A: richtiges Passwort entsperrt (unter 10 s)", dt < 10, f"{dt:.1f} s")
    sA.wait_for_timeout(2500)
    pruefe("A: die Daten sind da", sA.evaluate("() => (window.SPUREN_DATEN.activities || []).length") > 1000)
    key = sA.evaluate("() => localStorage.getItem('sf.key')") or ""
    pruefe("A: «Merken» legt einen 32-Byte-Schlüssel ab, nicht das Passwort", len(base64.b64decode(key or "AA==")) == 32 and PW not in key, f"{len(key)} Zeichen")
    sA.evaluate("(m) => V5UI.Inbox.upsert('befinden', { date: '2026-12-01', note: m, id: 'probe-1' })", MARK)
    sA.wait_for_timeout(500)
    alles = sA.evaluate("() => Object.keys(localStorage).map(k => k + '=' + localStorage.getItem(k)).join('\\n')")
    pruefe("A: Eingaben liegen verschlüsselt im Gerät (kein Klartext im localStorage)", "sf.v5.eingaben=" in alles and MARK not in alles and PW not in alles)
    sA.evaluate("() => V5UI.syncBar()")
    with sA.expect_download(timeout=15000) as dl:
        sA.evaluate("() => V5UI.Inbox.exportFile()")
    d = dl.value
    pfad = arbeit / d.suggested_filename
    d.save_as(str(pfad))
    roh = pfad.read_text()
    j = json.loads(roh)
    pruefe("A: Export-Datei ohne Klartext (Testtext, Passwort)", MARK not in roh and PW not in roh)
    pruefe("A: Export-Format spuren-eingaben-1 mit Salz und Rundenzahl", j["format"] == "spuren-eingaben-1" and bool(j["salt"]) and j["iter"] == 250000)
    sA.wait_for_timeout(3000)
    cs = sA.evaluate("""async () => { const out = []; for (const n of await caches.keys()) { const c = await caches.open(n); for (const r of await c.keys()) { const resp = await c.match(r);
      const t = r.url.endsWith('.json') ? await resp.text() : ''; out.push([r.url.replace(location.origin, ''), t.includes('"activities"'), t.includes('TESTEINGABE')]); } } return out; }""")
    pruefe("A: Service-Worker-Cache gefüllt, ohne Klartext-JSON, mit data.enc.json", len(cs) > 20 and not any(c[1] or c[2] for c in cs) and any(c[0].startswith("/data.enc.json") for c in cs), f"{len(cs)} Einträge")
    ctxA.close()
    srvA.shutdown()

    # Wiederherstellung: neuer Ort, neuer Browser, nur data.enc.json und Passwort
    site2 = arbeit / "site2"
    seite_kopieren(site2)
    shutil.copy(site / "data.enc.json", site2 / "data.enc.json")
    srvB, pB = serve(site2)
    ctxB = br.new_context(accept_downloads=True, viewport={"width": 393, "height": 852})
    sB = ctxB.new_page()
    fremd_setzen(sB, pB)
    sB.goto(f"http://127.0.0.1:{pB}/index.html")
    sB.wait_for_selector("#lock:not([hidden])", timeout=15000)
    pruefe("B: neuer Browser startet gesperrt, ohne Schlüssel und ohne Eingaben", sB.evaluate("() => !localStorage.getItem('sf.v5.eingaben') && !localStorage.getItem('sf.key')"))
    sB.fill("#lock-pw", PW)
    sB.click(ok_knopf)
    sB.wait_for_function("() => window.SPUREN_DATEN && !!window.SPUREN_VAULT", timeout=30000)
    sB.wait_for_timeout(2500)
    pruefe("B: mit data.enc.json und Passwort sind alle Trainingsdaten wieder da", sB.evaluate("() => (window.SPUREN_DATEN.activities || []).length") > 1000)
    pruefe("B: die offene Eingabe fehlt noch", sB.evaluate("() => (V5UI.Inbox.data.befinden || []).length") == 0)
    sB.evaluate("() => V5UI.syncBar()")
    sB.locator('[data-act="import"]').first.set_input_files(str(pfad))
    sB.wait_for_timeout(1500)
    pruefe("B: «Sicherung laden» stellt die Eingabe wieder her", sB.evaluate("() => (V5UI.Inbox.data.befinden || []).filter((e) => e.id === 'probe-1').length") == 1)
    pruefe("B: nach dem Einspielen wieder kein Klartext im Gerät", MARK not in sB.evaluate("() => Object.keys(localStorage).map((k) => localStorage.getItem(k)).join('')"))
    ctxB.close()
    srvB.shutdown()

    # Fehlerfälle
    def fall(name, aendern):
        d = arbeit / f"site_{name}"
        seite_kopieren(d)
        shutil.copy(site / "data.enc.json", d / "data.enc.json")
        aendern(d / "data.enc.json")
        srv, port = serve(d)
        c = br.new_context(viewport={"width": 393, "height": 852})
        s = c.new_page()
        fremd_setzen(s, port)
        s.goto(f"http://127.0.0.1:{port}/index.html")
        s.wait_for_timeout(5000)
        msg = ""
        if s.locator("#lock-pw").count() and s.locator("#lock-pw").is_visible():
            s.fill("#lock-pw", PW)
            s.click(ok_knopf)
            s.wait_for_timeout(2500)
            msg = s.inner_text("#lock-msg")
        out = dict(msg=msg, entsperrt=s.evaluate("() => !!window.SPUREN_DATEN"), n=s.evaluate("() => (V5UI.C && V5UI.C.D && V5UI.C.D.activities || []).length"),
                   text=s.evaluate("() => document.getElementById('lock') ? document.getElementById('lock').innerText : ''"), schluessel=s.evaluate("() => localStorage.getItem('sf.key')"))
        c.close()
        srv.shutdown()
        return out

    def umschreiben(f):
        def a(p):
            j = json.loads(p.read_text())
            f(j)
            p.write_text(json.dumps(j))
        return a
    k = fall("gekuerzt", umschreiben(lambda j: j.__setitem__("ct", j["ct"][:20])))
    pruefe("Fehler: zu kurze Datei meldet «beschädigt», nicht «Passwort falsch»", "beschädigt" in k["msg"] and not k["entsperrt"], k["msg"])
    k = fall("runden", umschreiben(lambda j: j.__setitem__("iter", 4000000000)))
    pruefe("Fehler: unsinnige Rundenzahl meldet «beschädigt» und blockiert nichts", "beschädigt" in k["msg"] and not k["entsperrt"], k["msg"])
    k = fall("zeichen", umschreiben(lambda j: j.__setitem__("ct", j["ct"][:100] + ("A" if j["ct"][100] != "A" else "B") + j["ct"][101:])))
    pruefe("Fehler: ein geändertes Zeichen wirkt wie ein falsches Passwort (nicht unterscheidbar)", "stimmt nicht" in k["msg"] and not k["entsperrt"], k["msg"])
    k = fall("json", lambda p: p.write_text("{kaputt"))
    pruefe("Fehler: kein gültiges JSON zeigt «konnten nicht geladen werden» und keine Beispieldaten", "nicht geladen" in k["text"] and k["n"] == 0 and not k["entsperrt"], k["text"][:80])
    k = fall("fehlt", lambda p: p.unlink())
    pruefe("Fehler: fehlende Datei (neues, leeres Repository) zeigt die erfundenen Beispieldaten, keine echten", k["n"] > 0 and not k["entsperrt"])


XSS_HAKEN = "if (D.demo && window.V5UI && window.FK) V5UI.demoAugment(D, iso(today));"
XSS_JS = r"""<script>
window.__xssMutate = function (root) {
  const P = `'"><img src=x onerror=console.error(31337)>`;
  const KEY = /name|titel|title|note|notiz|text|label|beschr|desc|kommentar|comment|ort$|place|grund|produkt|product|bemerk|memo|info|workout|ziel|hinweis|quelle|msg|summary|zusammen|plan|kurz|detail|erklaer|warum|anmerk|method/i;
  const SKIP = /^(id|gid|uid|wid|poly|date|datum|sport|typ|type|key|protokoll|unit|metrik|art|status|modus|mode|start|ende|von|bis|iso|src|url|href)$/i;
  const seen = new WeakSet();
  const walk = (o, d) => { if (!o || typeof o !== "object" || d > 9 || seen.has(o)) return; seen.add(o);
    for (const k of Object.keys(o)) { const v = o[k];
      if (typeof v === "string") { if (!SKIP.test(k) && v.length > 1 && v.length < 500 && !/^https?:|^\d{4}-\d{2}-\d{2}|^[\d.:,\- ]+$/.test(v) && (KEY.test(k) || /\s/.test(v) || Array.isArray(o))) o[k] = v + P; }
      else walk(v, d + 1); } };
  walk(root, 0); };
</script>
"""


def teil2(arbeit):
    """Angriffstext in alle Freitextfelder der Demo, dann Roboter «antippen» auf Laktat und Analyse."""
    r = arbeit / "xss"
    shutil.rmtree(r, ignore_errors=True)
    shutil.copytree(ROOT, r, ignore=shutil.ignore_patterns(".git", "work", "data.json", "data.enc.json", "serien", "eingang", "bilder", "node_modules", "docs", "tests"))
    h = (r / "demo.html").read_text(encoding="utf-8")
    pruefe("Demo enthält die Stelle für den Angriffstext (sonst Test anpassen)", h.count(XSS_HAKEN) == 1)
    h = h.replace(XSS_HAKEN, XSS_HAKEN + ' try { window.__xssMutate && window.__xssMutate(D); } catch (e) { console.error(e); }')
    h = h.replace("<script>window.SPUREN_DEMO = true;</script>", XSS_JS + "<script>window.SPUREN_DEMO = true;</script>")
    (r / "demo.html").write_text(h, encoding="utf-8")
    ordner = arbeit / "xss_bericht"
    shutil.rmtree(ordner, ignore_errors=True)
    p = subprocess.run([sys.executable, "-I", "tools/roboter.py", "--nur", "antippen", "--antippen-geraete", "iphone-dunkel", "--geraete", "iphone-dunkel", "--ansichten", "laktat,analyse",
                        "--zeit", "420", "--tiefe", "3", "--kinder", "12", "--ohne-video", "--ordner", str(ordner)], cwd=r, capture_output=True, text=True, timeout=900)
    b = json.loads((ordner / "bericht.json").read_text())
    treffer = [f for f in b["befunde"] if "31337" in json.dumps(f, ensure_ascii=False) or re.search(r"Bild lädt nicht: x\b|HTTP 404: /x\b", f.get("titel", ""))]
    tipps = next((f["titel"] for f in b["befunde"] if f.get("titel", "").startswith("Antippen:")), "")
    pruefe("Angriffstext: Roboter hat angetippt", bool(tipps), p.stdout[-200:])
    pruefe("Angriffstext: kein Bild «x», kein laufendes Skript, keine Anfrage an /x", not treffer, "; ".join(f["titel"] + " @ " + f.get("ansicht", "") for f in treffer))
    shutil.copy(ordner / "bericht.md", BILDER / "bericht-angriffstext.md")


def main():
    arbeit = pathlib.Path(tempfile.mkdtemp(prefix="dk_sicherheit_"))
    try:
        with sync_playwright() as pw:
            br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"], headless=True)
            teil1(arbeit, br)
            br.close()
        if not OHNE_XSS:
            teil2(arbeit)
    finally:
        shutil.rmtree(arbeit, ignore_errors=True)
    print(f"\n{len(schritte)} Prüfungen, {len(fehler)} Fehler")
    for f in fehler:
        print("  FEHLER:", f)
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
