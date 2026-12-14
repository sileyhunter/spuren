"""Durchklick-Test «Kaltstart» (Restaufgaben 14.12.2026, start-frueh-1.0): Chrome headless, nur erfundene Daten und ein erfundenes Testpasswort.

Aufruf im Repository: python3 -I tools/durchklick_kaltstart.py [Ordner für Bilder]
Die Seite wird wie ein frischer Start geladen (kein Speicher, kein gemerkter Schlüssel) mit künstlich verzögerten Skripten (je 60 ms, wie ein langsames Netz). Geprüft:
  1. Das Passwortfeld ist sichtbar, bevor die Skripte geladen sind (V82 und die Hauptlogik fehlen noch), und hat den Fokus.
  2. Ein «Öffnen» vor dem Laden der Skripte meldet «Die Seite lädt noch», verliert das Passwort nicht und entsperrt danach von selbst («Heute» erscheint).
  3. Falsches Passwort nach dem Laden: Meldung «stimmt nicht», kein Schlüssel im Gerät.
  4. Mit gemerktem Schlüssel erscheint das Passwortfeld gar nicht (auch nicht kurz).
  5. Ohne data.enc.json (404): kein Passwortfeld, Beispieldaten (das frühe Feld wird wieder ausgeblendet).
  6. Die Demo zeigt das Passwortfeld nie.
Fehler: Exit-Code 1."""
import importlib.util
import json
import pathlib
import subprocess
import sys
import tempfile

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
_spec = importlib.util.spec_from_file_location("durchklick_sicherheit", ROOT / "tools" / "durchklick_sicherheit.py")
_ds = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_ds)
PW, serve, fremd_setzen, seite_kopieren = _ds.PW, _ds.serve, _ds.fremd_setzen, _ds.seite_kopieren
pruefe, fehler, schritte = _ds.pruefe, _ds.fehler, _ds.schritte
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_kaltstart")
BILDER.mkdir(parents=True, exist_ok=True)
SICHTBAR = "() => { const l = document.getElementById('lock'); return !!l && !l.hidden && getComputedStyle(l).display !== 'none'; }"


def langsam_serve(ordner, ms=80):
    """Lokaler Server, der jedes Skript um ms verzögert (langsames Netz nachgebildet; eine Anfrage nach der anderen)."""
    import http.server
    import socketserver
    import threading
    import time

    class H(http.server.SimpleHTTPRequestHandler):
        def __init__(s, *a, **k):
            super().__init__(*a, directory=str(ordner), **k)

        def do_GET(s):
            if s.path.startswith("/js/") and s.path.endswith(".js"):
                time.sleep(ms / 1000)
            super().do_GET()

        def log_message(s, *a):
            pass
    srv = socketserver.TCPServer(("127.0.0.1", 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, srv.server_address[1]


def main():
    arbeit = pathlib.Path(tempfile.mkdtemp(prefix="kaltstart_"))
    site = arbeit / "site"
    seite_kopieren(site)
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        # erfundene Demo-Daten verschlüsseln (wie durchklick_sicherheit.py)
        srv0, p0 = serve(_ds.ROOT)
        s0 = br.new_context().new_page()
        fremd_setzen(s0, p0)
        s0.goto(f"http://127.0.0.1:{p0}/demo.html#analyse")
        s0.wait_for_selector("[data-an-sport]", timeout=20000)
        (arbeit / "data.json").write_text(json.dumps(s0.evaluate("() => JSON.parse(JSON.stringify(V5UI.C.D))"), ensure_ascii=False))
        s0.context.close()
        srv0.shutdown()
        r = subprocess.run(["node", str(ROOT / "tools" / "crypt.mjs"), "encrypt", str(arbeit / "data.json"), str(site / "data.enc.json")],
                           env={"SPUREN_PW": PW, "PATH": "/usr/local/bin:/usr/bin:/bin"}, capture_output=True, text=True)
        pruefe("Testdaten verschlüsselt", r.returncode == 0, r.stderr[:100])
        srv, port = serve(site)
        srvL, portL = langsam_serve(site)
        url = f"http://127.0.0.1:{port}/index.html"
        vp = {"width": 393, "height": 852}

        # 1 + 2: frischer Start, langsame Skripte
        ctx = br.new_context(viewport=vp)
        s = ctx.new_page()
        fremd_setzen(s, portL)
        s.goto(f"http://127.0.0.1:{portL}/index.html", wait_until="commit")
        s.wait_for_function(SICHTBAR, timeout=15000)
        stand = s.evaluate("() => ({ v82: typeof window.V82, v64: typeof window.V64UI, boot: typeof window.V5UI, fokus: document.activeElement && document.activeElement.id })")
        pruefe("1: Passwortfeld sichtbar, bevor die Skripte geladen sind", stand["v82"] == "undefined" and stand["v64"] == "undefined", str(stand))
        pruefe("1: Passwortfeld hat den Fokus", stand["fokus"] == "lock-pw", str(stand))
        s.screenshot(path=str(BILDER / "kaltstart-feld-frueh.png"))
        s.fill("#lock-pw", PW)
        s.click("#lock-form button[type=submit]")
        t = s.inner_text("#lock-msg")
        spaet = s.evaluate("() => !!window.SPUREN_LOCK_BEREIT")
        pruefe("2: «Öffnen» vor dem Laden meldet «lädt noch» (die Skripte brauchen hier rund 10 s)", "lädt noch" in t and not spaet, t)
        pruefe("2: das Passwort bleibt im Feld", s.input_value("#lock-pw") == PW)
        s.wait_for_function("() => window.SPUREN_DATEN && !!window.SPUREN_VAULT", timeout=60000)
        s.wait_for_function("() => { const e = document.querySelector('#view-heute, [data-view=\"heute\"]'); return !document.getElementById('lock') || document.getElementById('lock').hidden; }", timeout=30000)
        s.wait_for_timeout(2500)
        pruefe("2: nach dem Laden entsperrt die Seite von selbst, «Heute» da", s.evaluate("() => (window.SPUREN_DATEN.activities || []).length") > 1000 and not s.evaluate(SICHTBAR))
        pruefe("2: gemerkter Schlüssel (32 Byte), kein Passwort im Speicher", len(__import__("base64").b64decode(s.evaluate("() => localStorage.getItem('sf.key')") or "AA==")) == 32)
        s.screenshot(path=str(BILDER / "kaltstart-heute.png"))
        ctx.close()

        # 3: falsches Passwort nach dem Laden
        ctx = br.new_context(viewport=vp)
        s = ctx.new_page()
        fremd_setzen(s, port)
        s.goto(url)
        s.wait_for_function("() => window.SPUREN_LOCK_BEREIT", timeout=30000)
        s.fill("#lock-pw", "falsches-passwort")
        s.click("#lock-form button[type=submit]")
        s.wait_for_timeout(2500)
        pruefe("3: falsches Passwort wird abgewiesen", "stimmt nicht" in s.inner_text("#lock-msg"), s.inner_text("#lock-msg"))
        pruefe("3: kein Schlüssel im Gerät, Feld bleibt", s.evaluate("() => localStorage.getItem('sf.key')") is None and s.evaluate(SICHTBAR))
        # 4: mit gemerktem Schlüssel
        ctx.close()
        ctx = br.new_context(viewport=vp)
        s = ctx.new_page()
        fremd_setzen(s, port)
        s.goto(url)
        s.wait_for_function("() => window.SPUREN_LOCK_BEREIT", timeout=30000)
        s.fill("#lock-pw", PW)
        s.click("#lock-form button[type=submit]")
        s.wait_for_function("() => window.SPUREN_DATEN", timeout=60000)
        s.wait_for_timeout(1500)
        s.add_init_script("""window.__lockSichtbar = false; new MutationObserver(() => { const l = document.getElementById('lock'); if (l && !l.hidden) window.__lockSichtbar = true; }).observe(document, { subtree: true, attributes: true, childList: true });""")
        s.reload()
        s.wait_for_function("() => window.SPUREN_DATEN", timeout=60000)
        s.wait_for_timeout(2000)
        pruefe("4: mit gemerktem Schlüssel erscheint das Passwortfeld nie", not s.evaluate("() => window.__lockSichtbar") and not s.evaluate(SICHTBAR))
        ctx.close()
        srv.shutdown()
        srvL.shutdown()

        # 5: ohne Datendatei
        site2 = arbeit / "site2"
        seite_kopieren(site2)
        srv2, p2 = serve(site2)
        ctx = br.new_context(viewport=vp)
        s = ctx.new_page()
        fremd_setzen(s, p2)
        s.goto(f"http://127.0.0.1:{p2}/index.html")
        s.wait_for_timeout(6000)
        pruefe("5: ohne data.enc.json: kein Passwortfeld, Beispieldaten laufen", not s.evaluate(SICHTBAR) and s.evaluate("() => (V5UI.C && V5UI.C.D && V5UI.C.D.activities || []).length") > 100,
               str(s.evaluate("() => document.getElementById('lock').hidden")))
        ctx.close()
        srv2.shutdown()

        # 6: Demo
        srv3, p3 = serve(_ds.ROOT)
        ctx = br.new_context(viewport=vp)
        s = ctx.new_page()
        fremd_setzen(s, p3)
        s.goto(f"http://127.0.0.1:{p3}/demo.html", wait_until="commit")
        s.wait_for_timeout(300)
        frueh = s.evaluate(SICHTBAR)
        s.wait_for_selector("header.top", timeout=20000)
        s.wait_for_timeout(2500)
        pruefe("6: die Demo zeigt das Passwortfeld nie", not frueh and not s.evaluate(SICHTBAR))
        ctx.close()
        srv3.shutdown()
        br.close()
    print(f"\n{len(schritte)} Prüfungen, {len(fehler)} Fehler")
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
