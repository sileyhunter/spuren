"""Durchklick-Test «Nach dem Training in der Aktivität» (V9.71.0, nachher-in-aktivitaet-1.0): Chrome headless gegen demo.html, iPhone-Format, dunkel.

Aufruf im Repository: python3 -I tools/durchklick_aktivitaet.py [Ordner für Bilder]
Gerüst (Server, Karten-Attrappe) wie tools/durchklick_karte.py. Geprüft wird: unter den Aktivitäten auf Heute und im Tagesblatt steht keine blaue Leiste «Nach dem Training» mehr
(.nt-zeile); die Aktivität (Explorer) zeigt Etikett, Titel, Chips, Kennzahlen-Karte und die Karte «Nach dem Training»; Antippen klappt die Felder in der Aktivität auf (ohne das Blatt zu
wechseln); ohne RPE ist «Speichern» gesperrt; mit RPE und Notiz speichert es, die Karte zeigt danach RPE und Notiz, und die Aktivität auf Heute trägt die Notiz als eine Zeile;
keine Konsolenfehler. Erfundene Daten der Demo, nichts Echtes. Fehler: Exit-Code 1 und Liste der Schritte."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_aktivitaet")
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

with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"], headless=True)
    ctx = br.new_context(viewport={"width": 390, "height": 844}, color_scheme="dark", service_workers="block", has_touch=True, is_mobile=True, device_scale_factor=2)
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
    s.goto(f"http://127.0.0.1:{port}/demo.html")
    s.wait_for_selector("#map canvas", state="attached", timeout=15000)
    s.wait_for_timeout(800)

    print("Heute und Tagesblatt")
    pruefe(s.evaluate("() => document.querySelectorAll('.nt-zeile').length") == 0, "Heute: keine Leiste «Nach dem Training» unter den Aktivitäten")
    pruefe(s.evaluate("() => !!(window.V81UI && window.V81UI.karte && window.V81UI.notizKurz && window.V81UI.blatt && !window.V81UI.zeile)"), "V81UI: karte, notizKurz, blatt da; zeile entfernt")

    # eine erledigte Rad- oder Lauf-Einheit der Demo
    aid = s.evaluate("() => { const A = window.V5UI.C.D.activities.filter((a) => a.sport === 'rad' || a.sport === 'lauf'); return A[A.length - 1].id; }")
    s.evaluate("(id) => window.EX.open(id)", aid)
    s.wait_for_selector("#ex .ex-head", timeout=10000)
    s.wait_for_timeout(500)

    print("Aktivität")
    info = s.evaluate("""() => ({
      etikett: !!document.querySelector('#ex .ex-etikett'), titel: (document.querySelector('#ex-h') || {}).textContent || '',
      chips: document.querySelectorAll('#ex .ex-chip').length, kpi: document.querySelectorAll('#ex .ex-kpi > div').length,
      karte: !!document.querySelector('#ex-nt .nt-karte'), zu: (() => { const f = document.querySelector('#ex-nt [data-nt-form]'); return !!f && f.hidden; })(),
      lvText: /laufvergleich-\\d/.test((document.querySelector('#ex .ex-head') || {}).textContent || ''),
    })""")
    pruefe(info["etikett"] and info["titel"].strip() != "" and info["chips"] >= 2 and info["kpi"] >= 2, f"Kopf nach enduco: Etikett, Titel, Chips, Kennzahlen ({info})")
    pruefe(info["karte"] and info["zu"], "Karte «Nach dem Training» steht in der Aktivität, Felder zu")
    pruefe(not info["lvText"], "keine sichtbare Versionskennung im Kopf")
    s.screenshot(path=str(BILDER / "aktivitaet-1.png"))

    s.evaluate("() => document.querySelector('#ex-nt [data-nt-auf]').click()")
    s.wait_for_timeout(300)
    pruefe(s.evaluate("() => !document.querySelector('#ex-nt [data-nt-form]').hidden && !!document.querySelector('#ex') && !document.querySelector('#ex').hidden"), "Antippen klappt die Felder in der Aktivität auf, die Aktivität bleibt offen")
    pruefe(s.evaluate("() => document.querySelector('#ex-nt [data-ntok]').disabled") is True, "ohne RPE ist «Speichern» gesperrt")
    s.evaluate("() => document.querySelector('#ex-nt [data-ntr=\"6\"]').click()")
    s.fill("#ex-nt [data-ntn]", "Wind von vorn, Beine schwer")
    s.wait_for_timeout(200)
    pruefe(s.evaluate("() => document.querySelector('#ex-nt [data-ntok]').disabled") is False, "mit RPE ist «Speichern» frei")
    s.screenshot(path=str(BILDER / "aktivitaet-2-offen.png"))
    s.evaluate("() => document.querySelector('#ex-nt [data-ntok]').click()")
    s.wait_for_timeout(700)
    k = s.evaluate("() => { const e = document.querySelector('#ex-nt'); return { text: e ? e.textContent : '', zu: (() => { const f = e && e.querySelector('[data-nt-form]'); return !!f && f.hidden; })() }; }")
    pruefe("RPE 6" in k["text"] and "Wind von vorn" in k["text"] and k["zu"], f"nach dem Speichern zeigt die Karte RPE und Notiz, Felder wieder zu ({k['text'][:90]!r})")
    s.screenshot(path=str(BILDER / "aktivitaet-3-gespeichert.png"))

    s.evaluate("() => window.EX.close()")
    kurz = s.evaluate("(id) => window.V81UI.notizKurz(window.V5UI.C.ACT_BY_ID.get(id))", aid)
    pruefe("Wind von vorn" in kurz and "ek-notiz" in kurz, "die Karte der Aktivität (Heute, Liste) kann die Notiz als eine Zeile zeigen")
    pruefe(s.evaluate("() => document.querySelectorAll('.nt-zeile').length") == 0, "weiterhin keine Leiste")

    pruefe(not KONSOLE, f"keine Konsolenfehler ({KONSOLE})")
    br.close()

if FEHLER:
    print(f"\nDURCHKLICK AKTIVITÄT: {len(FEHLER)} Fehler")
    sys.exit(1)
print("\nDURCHKLICK AKTIVITÄT: bestanden")
