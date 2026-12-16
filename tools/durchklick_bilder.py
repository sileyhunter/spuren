"""Durchklick-Test «Fotos zu Rennen und Plan-Karte» (V9.99.105, rennen-bild-1.0): Chrome headless, nur erfundene Daten, erfundene Testfotos und ein erfundenes Testpasswort.

Aufruf im Repository: python3 -I tools/durchklick_bilder.py [Ordner für Bilder]
Die erfundenen Demo-Daten werden mit einem Testpasswort verschlüsselt (tools/crypt.mjs), drei Testfotos (einfarbige Flächen mit Schrift, ohne EXIF) mit tools/bilder_crypt.mjs
verschlüsselt, und die Seite wird wie die echte geöffnet (Passwort eingeben). Geprüft: Plan-Karte zeigt das Foto zum nächsten Rennen («rennen-JJJJMMTT»), ohne dieses das Foto «plan»;
Rennen-Seite zeigt das Foto nur bei dem Rennen, zu dem es gehört (Seitenverhältnis 3:2, nichts läuft über den Rand); ohne Foto bleibt das Feld versteckt; in der Demo gibt es nie ein Foto;
«PRÜFUNG BILDER: bestanden». Mehrere Fotos pro Stelle («schlüssel», «schlüssel-2»): an zwei aufeinanderfolgenden (gestellten) Tagen zeigt die Seite verschiedene; «wie» zeigt dasselbe Foto unter
einem zweiten Schlüssel; Logos («logo: [Wörter]») erscheinen in der Plan-Karte und bei dem Rennen, dessen Name passt. Fehler: Exit-Code 1."""
import datetime as dt
import importlib.util
import io
import json
import pathlib
import re
import shutil
import socketserver
import subprocess
import sys
import tempfile
import threading
import http.server

from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_bilder")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG
CHART = eval(re.search(r"^CHART = (.*)$", (ROOT / "tools" / "durchklick_erholung.py").read_text(), re.M).group(1))   # Attrappe für Chart.js (Netz gesperrt)
PW = "Pruefung-Nur-Erfunden-2026"          # erfunden, gehört zu keiner echten Seite
ENV = {"SPUREN_PW": PW, "PATH": "/usr/local/bin:/usr/bin:/bin"}
fehler, schritte = [], []


def pruefe(name, ok, info=""):
    schritte.append(name)
    print(("ok      " if ok else "FEHLER  ") + name + (f"  [{info}]" if info and not ok else ""))
    if not ok:
        fehler.append(f"{name} {info}".strip())


def serve(ordner, klasse=None):
    class H(http.server.SimpleHTTPRequestHandler):
        def __init__(s, *a, **k):
            super().__init__(*a, directory=str(ordner), **k)

        def log_message(s, *a):
            pass
    srv = socketserver.TCPServer(("127.0.0.1", 0), klasse or H)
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
        elif "wmts.geo.admin.ch" in u:
            route.fulfill(status=200, content_type="image/png", body=PNG)
        else:
            route.abort()
    s.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)


def testfoto(pfad, farbe, text, breite=1200, hoehe=800):
    im = Image.new("RGB", (breite, hoehe), farbe)
    d = ImageDraw.Draw(im)
    for i in range(0, breite, 100):
        d.line([(i, 0), (i, hoehe)], fill=tuple(max(0, c - 40) for c in farbe), width=3)
    d.text((60, 60), text, fill=(255, 255, 255))
    im.save(pfad, "JPEG", quality=85)          # kein EXIF


def mittel(png_bytes):
    im = Image.open(io.BytesIO(png_bytes)).convert("RGB").resize((8, 8))
    px = list(im.getdata())
    return tuple(sum(p[i] for p in px) / len(px) for i in range(3))


def main():
    arbeit = pathlib.Path(tempfile.mkdtemp(prefix="bilder_test_"))
    site = arbeit / "site"
    shutil.copytree(ROOT, site, ignore=shutil.ignore_patterns(".git", "work", "data.json", "data.enc.json", "serien", "eingang", "bilder", "tests", "docs", "tools", "node_modules", ".github"))
    heute = dt.date.today()
    rennen_a = (heute + dt.timedelta(days=60)).isoformat()            # nächstes Rennen, mit eigenem Foto
    k_a, k_plan, k_ren, k_rot = "rennen-" + rennen_a.replace("-", ""), "plan", "rennen-20240615", "rennen-20230716"
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"], headless=True)
        # 1. erfundene Demo-Daten holen
        srv0, p0 = serve(ROOT, Still)
        s0 = br.new_context().new_page()
        fremd_setzen(s0, p0)
        s0.goto(f"http://127.0.0.1:{p0}/demo.html#analyse")
        s0.wait_for_selector("[data-an-sport]", timeout=20000)
        D = s0.evaluate("() => JSON.parse(JSON.stringify(V5UI.C.D))")
        s0.context.close()
        srv0.shutdown()
        D["serien_salz"] = "0123456789abcdef0123456789abcdef"
        namen = {r["datum"]: r["name"] for r in D["rennen_ergebnisse"]}
        wort = namen["2024-05-18"].lower()                                         # ganzer Name eines Demo-Rennens als «Wort» (für das Logo)
        print("Demo-Rennen:", sorted(namen.values()))
        D.setdefault("config", {})["races"] = [{"name": "Testrennen", "short": "Test", "date": rennen_a, "prio": "A"}]
        P = {"pos": "50% 50%"}
        D["config"]["bilder"] = {k_plan: dict(P), k_plan + "-2": {**P, "wie": k_plan}, k_a: dict(P), k_ren: dict(P), k_ren + "-2": {**P, "wie": k_ren},
                                 k_rot: dict(P), k_rot + "-2": dict(P), "logo-test": {**P, "logo": ["testrennen"]}, "logo-demo": {**P, "logo": [wort]}}
        (arbeit / "data.json").write_text(json.dumps(D, ensure_ascii=False))
        r = subprocess.run(["node", str(ROOT / "tools" / "crypt.mjs"), "encrypt", str(arbeit / "data.json"), str(site / "data.enc.json")], env=ENV, capture_output=True, text=True)
        pruefe("Testdaten verschlüsselt", r.returncode == 0, r.stderr[:100])
        # 2. Testfotos verschlüsseln (Rot = plan, Blau = nächstes Rennen, Grün = Rennen 2024-06-15, Gelb/Violett = zwei Fotos zum Rennen 2023-07-16, Orange = Logo)
        FOTOS = {k_plan: (200, 30, 30), k_a: (30, 60, 220), k_ren: (30, 180, 60), k_rot: (230, 210, 20), k_rot + "-2": (150, 40, 200)}
        args = []
        for k, farbe in FOTOS.items():
            testfoto(arbeit / f"{k}.jpg", farbe, k)
            args.append(f"{k}={arbeit / (k + '.jpg')}")
        for k in ("logo-test", "logo-demo"):
            testfoto(arbeit / f"{k}.jpg", (255, 140, 0), k, 640, 320)
            args.append(f"{k}={arbeit / (k + '.jpg')}")
        r = subprocess.run(["node", str(ROOT / "tools" / "bilder_crypt.mjs"), "schreiben", *args], cwd=site, env=ENV, capture_output=True, text=True)
        pruefe("Testfotos verschlüsselt (bilder_crypt.mjs schreiben)", r.returncode == 0, r.stderr[:160])
        r = subprocess.run(["node", str(ROOT / "tools" / "bilder_crypt.mjs"), "pruefen"], cwd=site, env=ENV, capture_output=True, text=True)
        pruefe("«PRÜFUNG BILDER: bestanden» (mit «wie»-Schlüsseln ohne eigene Datei)", "PRÜFUNG BILDER: bestanden" in r.stdout, r.stdout[-200:])
        klar = [f.name for f in (site / "bilder").iterdir() if not f.name.endswith(".bin")]
        pruefe("In bilder/ nur .bin-Dateien (kein Klartext-JPEG), eine je Foto", not klar and len(list((site / "bilder").iterdir())) == len(args), str(klar))
        # «wie» auf ein Ziel ohne Foto muss die Prüfung beanstanden
        kaputt = json.loads(json.dumps(D))
        kaputt["config"]["bilder"]["plan-3"] = {**P, "wie": "gibt-es-nicht"}
        (arbeit / "kaputt.json").write_text(json.dumps(kaputt))
        k2 = arbeit / "kaputt"
        (k2).mkdir()
        shutil.copytree(site / "bilder", k2 / "bilder")
        shutil.copy(site / "data.enc.json", k2 / "data.enc.json")           # gleiches Salz, sonst verweigert crypt.mjs (Schlüssel-Wache) das Schreiben
        subprocess.run(["node", str(ROOT / "tools" / "crypt.mjs"), "encrypt", str(arbeit / "kaputt.json"), str(k2 / "data.enc.json")], env=ENV, capture_output=True, text=True)
        r = subprocess.run(["node", str(ROOT / "tools" / "bilder_crypt.mjs"), "pruefen"], cwd=k2, env=ENV, capture_output=True, text=True)
        pruefe("Prüfung beanstandet «wie» ohne Ziel", "PRÜFUNG BILDER: FEHLER" in r.stdout and "plan-3" in r.stdout, r.stdout[-200:])
        # 3. Seite wie die echte öffnen
        konsole = []
        srv, port = serve(site)
        ctx = br.new_context(viewport={"width": 393, "height": 852})
        s = ctx.new_page()
        s.on("console", lambda m: konsole.append(m.text) if m.type == "error" and "ERR_FAILED" not in m.text and "Failed to load resource" not in m.text else None)
        s.on("pageerror", lambda e: konsole.append(f"Seitenfehler: {e}"))
        fremd_setzen(s, port)
        s.clock.set_fixed_time(dt.datetime(2026, 12, 16, 12, 0, 0))
        s.goto(f"http://127.0.0.1:{port}/index.html")
        s.wait_for_selector("#lock:not([hidden])", timeout=15000)
        s.fill("#lock-pw", PW)
        s.click("#lock-form button[type=submit], #lock-form .btn.primary")
        s.wait_for_function("() => window.SPUREN_DATEN && !!window.SPUREN_VAULT", timeout=30000)
        s.wait_for_timeout(1500)
        # Plan-Karte
        s.evaluate("() => { location.hash = '#plan'; }")
        s.wait_for_selector(".v7-plan-held.bild", timeout=15000)
        s.wait_for_timeout(600)
        pruefe("Plan-Karte: Foto da (Klasse «bild», blob-Adresse)", s.evaluate("() => (getComputedStyle(document.querySelector('.v7-plan-held')).backgroundImage || '').includes('blob:')"))
        held = s.locator(".v7-plan-held")
        held.scroll_into_view_if_needed()
        png = held.screenshot(path=str(BILDER / "plan_karte.png"))
        r_, g_, b_ = mittel(png)
        pruefe("Plan-Karte: Foto zum nächsten Rennen (blau), nicht das Foto «plan» (rot)", b_ > r_ + 15 and b_ > g_, f"RGB {r_:.0f} {g_:.0f} {b_:.0f}")
        lg = s.locator(".ph-logo")
        pruefe("Plan-Karte: Logo zum Rennen sichtbar (Wort im Namen passt), Seitenverhältnis 2:1", not lg.evaluate("e => e.hidden") and abs(lg.bounding_box()["width"] / lg.bounding_box()["height"] - 2) < 0.05)
        rl, gl, bl = mittel(lg.screenshot(path=str(BILDER / "plan_logo.png")))
        pruefe("Plan-Karte: Logo ist das Testlogo (orange)", rl > 200 and bl < 80, f"RGB {rl:.0f} {gl:.0f} {bl:.0f}")
        # Rennen-Seite
        s.evaluate("() => { location.hash = '#rennen'; }")
        s.wait_for_selector("#view-rennen .rn-karte", timeout=15000)
        s.wait_for_timeout(800)
        zu = s.evaluate("() => [...document.querySelectorAll('#view-rennen .rn-bild')].map(x => [x.dataset.rnBild, !x.hidden])")
        sichtbar = [k for k, v in zu if v]
        pruefe("Rennen: Foto nur bei den Rennen, zu denen es gehört (2024-06-15 und 2023-07-16)", sorted(sichtbar) == sorted([k_ren, k_rot]), f"{zu}")
        pruefe("Rennen: sonst bleibt das Feld versteckt (drei Karten, zwei Fotos)", len(zu) == 3 and len(sichtbar) == 2)
        logos = s.evaluate("() => [...document.querySelectorAll('#view-rennen .rn-logo')].map(x => !x.hidden)")
        pruefe("Rennen: Logo nur bei dem Rennen, dessen Name zum Wort passt", sum(logos) == 1 and len(logos) == 3, str(logos))
        karte = s.locator("#view-rennen .rn-karte", has=s.locator(f'[data-rn-bild="{k_ren}"]'))
        if not karte.evaluate("e => e.open"):
            karte.locator("summary").click()
            s.wait_for_timeout(400)
        bild = karte.locator(".rn-bild")
        bild.scroll_into_view_if_needed()
        box = bild.bounding_box()
        pruefe("Rennen: Foto sichtbar, Seitenverhältnis 3:2", box and box["width"] > 200 and abs(box["width"] / box["height"] - 1.5) < 0.06, f"{box}")
        png2 = bild.screenshot(path=str(BILDER / "rennen_foto.png"))
        r2, g2, b2 = mittel(png2)
        pruefe("Rennen: richtiges Foto (grün)", g2 > r2 + 40 and g2 > b2 + 40, f"RGB {r2:.0f} {g2:.0f} {b2:.0f}")
        pruefe("Rennen: nichts läuft über den Rand", s.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1"))
        s.screenshot(path=str(BILDER / "rennen_seite.png"))
        # Wechsel: zwei Fotos zum Rennen 2023-07-16, am nächsten Tag das andere
        def farbe_rot():
            k = s.locator("#view-rennen .rn-karte", has=s.locator(f'[data-rn-bild="{k_rot}"]'))
            if not k.evaluate("e => e.open"):
                k.locator("summary").click()
                s.wait_for_timeout(300)
            return mittel(k.locator(".rn-bild").screenshot())

        def gelb_oder_violett(c):
            return "gelb" if c[0] > 200 and c[1] > 180 and c[2] < 80 else "violett" if c[2] > 150 and c[1] < 90 else "?"
        tag1 = gelb_oder_violett(farbe_rot())
        s.clock.set_fixed_time(dt.datetime(2026, 12, 17, 12, 0, 0))
        s.evaluate("() => { location.hash = '#plan'; }")
        s.wait_for_timeout(500)
        s.evaluate("() => { location.hash = '#rennen'; }")
        s.wait_for_selector("#view-rennen .rn-karte", timeout=15000)
        s.wait_for_timeout(1000)
        tag2 = gelb_oder_violett(farbe_rot())
        pruefe("Wechsel: am nächsten Tag zeigt das Rennen das andere Foto", tag1 != "?" and tag2 != "?" and tag1 != tag2, f"{tag1} → {tag2}")
        pruefe("Keine Fehler in der Konsole", not konsole, "; ".join(konsole[:3]))
        ctx.close()
        srv.shutdown()
        # 4. Demo: nie ein Foto
        srv2, p2 = serve(ROOT, Still)
        s2 = br.new_context(viewport={"width": 393, "height": 852}).new_page()
        fremd_setzen(s2, p2)
        s2.goto(f"http://127.0.0.1:{p2}/demo.html#rennen")
        s2.wait_for_selector("#view-rennen .rn-karte", timeout=20000)
        s2.wait_for_timeout(800)
        pruefe("Demo: kein Foto und kein Logo zu Rennen (alle Felder versteckt)", s2.evaluate("() => [...document.querySelectorAll('#view-rennen .rn-bild, #view-rennen .rn-logo')].every(x => x.hidden)"))
        s2.evaluate("() => { location.hash = '#plan'; }")
        s2.wait_for_selector(".v7-plan-held", timeout=15000)
        pruefe("Demo: Plan-Karte ohne Foto", s2.evaluate("() => !document.querySelector('.v7-plan-held').classList.contains('bild')"))
        br.close()
    shutil.rmtree(arbeit, ignore_errors=True)
    print(f"\n{len(schritte)} Prüfungen, {len(fehler)} Fehler")
    for f in fehler:
        print("  -", f)
    sys.exit(1 if fehler else 0)


main()
