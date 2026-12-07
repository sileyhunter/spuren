"""Durchklick-Test Lauf-Einheiten (V9.32.0, Etappe B4: lauf-uebungen-1.0, lauf-abc-uhr-1.0, lauf-was-mache-ich-1.0).

Aufruf im Repository: python3 -I tools/durchklick_lauf.py [Ordner für Bilder]
Chrome headless (iPhone-Format) gegen demo.html (erfundene Daten), Gerüst wie tools/durchklick_stunden.py. Geprüft wird: harter Lauf mit Lauf-ABC zeigt oben «Was mache ich?» (3–5 Zeilen,
Reihenfolge einlaufen · Lauf-ABC · Serie · auslaufen), das Lauf-ABC ist ein aufklappbarer Abschnitt (zu, ein Tipp öffnet), jede Übung hat Dosierung und Info-Knopf, das Blatt zeigt Wofür / So geht's /
Worauf achten / Typische Fehler, «Zurück» schliesst es; ein lockerer Lauf hat «Was mache ich?» ohne Lauf-ABC. Fehler: Exit-Code 1 und Liste der Schritte."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_lauf")
BILDER.mkdir(parents=True, exist_ok=True)

_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

# erste harte Lauf-Einheit mit Lauf-ABC und erste lockere Lauf-Einheit (eigen) in den nächsten 27 Tagen
FINDE = """() => {
  const C = window.V5UI.C, V64 = window.V64, P = window.V64UI, heute = C.iso(C.today), out = { hart: null, locker: null };
  for (let i = 0; i <= 27; i++) {
    const ds = V64.addDays(heute, i), K = P.kontextFuer(V64.montag(ds)), t = K && K.w.tage.find((x) => x.date === ds);
    if (!t || t.rennen) continue;
    for (const e of t.einheiten) {
      if (e.sport !== 'lauf' || e.quelle === 'bibliothek' || e.art === 'bibliothek') continue;
      if (!out.hart && e.abc) out.hart = { ds, uid: e.uid, titel: e.titel };
      if (!out.locker && !e.abc && !e.schluessel) out.locker = { ds, uid: e.uid, titel: e.titel };
    }
  }
  return out;
}"""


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
        seite.goto(f"http://127.0.0.1:{port}/demo.html")
        seite.wait_for_selector("#map canvas", state="attached", timeout=15000)
        seite.wait_for_timeout(800)

        fund = seite.evaluate(FINDE)
        pruefe("Demo hat einen harten Lauf mit Lauf-ABC und einen lockeren Lauf", bool(fund["hart"]) and bool(fund["locker"]), str(fund))
        if not (fund["hart"] and fund["locker"]):
            print("FEHLER: keine passenden Einheiten")
            sys.exit(1)

        # 1. harter Lauf
        seite.evaluate("([ds, uid]) => window.V66UI.einheit(ds, uid)", [fund["hart"]["ds"], fund["hart"]["uid"]])
        seite.wait_for_selector(".v73-was", timeout=8000)
        zeilen = seite.locator(".v73-was li").all_inner_texts()
        pruefe("«Was mache ich?» hat drei bis fünf Zeilen", 3 <= len(zeilen) <= 5, str(zeilen))
        pruefe("«Was mache ich?»: einlaufen steht zuerst", "einlaufen" in zeilen[0], str(zeilen))
        pruefe("«Was mache ich?»: Lauf-ABC an zweiter Stelle", "Lauf-ABC" in zeilen[1], str(zeilen))
        pruefe("«Was mache ich?»: eine Serie «n ×»", any(" × " in z for z in zeilen[2:]), str(zeilen))
        pruefe("«Was mache ich?»: auslaufen am Ende", "auslaufen" in zeilen[-1], str(zeilen))
        pruefe("«Was mache ich?» steht über dem Ablauf", seite.evaluate("() => { const w = document.querySelector('.v73-was'), a = document.querySelector('.v73-ab'); return !!w && !!a && (w.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0; }"))
        d = seite.locator("details[data-v73abc]")
        pruefe("Lauf-ABC ist ein aufklappbarer Abschnitt", d.count() == 1)
        pruefe("Lauf-ABC ist standardmässig zu", seite.evaluate("() => !document.querySelector('details[data-v73abc]').open"))
        kopf = d.locator("summary").inner_text()
        pruefe("Kopfzeile nennt Lauf-ABC, Dauer und Zahl der Übungen", "Lauf-ABC" in kopf and "Übungen" in kopf and "7 min 30 sek" in kopf, kopf)
        pruefe("Die Übungen sind zu, aber nicht aus dem Dokument", d.locator("[data-v73lu]").count() >= 5)
        seite.screenshot(path=str(BILDER / "hart-zu.png"))
        d.locator("summary").click()
        seite.wait_for_timeout(250)
        pruefe("Ein Tipp öffnet das Lauf-ABC", seite.evaluate("() => document.querySelector('details[data-v73abc]').open"))
        zeile = d.locator("li").first.inner_text()
        pruefe("Jede Übung zeigt Dosierung (Sätze × Wert)", "×" in zeile, zeile)
        pruefe("Beschreibung sichtbar, ohne Hinweis auf Enduco-Video", "Enduco" not in d.inner_text())
        seite.screenshot(path=str(BILDER / "hart-offen.png"))
        # 2. Info-Blatt
        d.locator("[data-v73lu]").first.click()
        seite.wait_for_selector("#v59-ov h2", timeout=6000)
        blatt = seite.locator("#v59-ov").inner_text()
        for wort in ("Wofür", "So geht's", "Worauf achten", "Typische Fehler", "Dosierung"):
            pruefe(f"Blatt zeigt «{wort}»", wort.lower() in blatt.lower(), blatt[:200])
        pruefe("Blatt hat eine nummerierte Anleitung mit vier Schritten", seite.locator("#v59-ov ol.sw-ablauf li").count() == 4)
        seite.screenshot(path=str(BILDER / "blatt.png"))
        seite.locator("#v59-ov [data-x]").first.click()
        seite.wait_for_timeout(300)
        pruefe("Zurück schliesst das Blatt, die Einheit bleibt", seite.locator("#v59-ov").count() == 0 or not seite.locator("#v59-ov").is_visible())
        pruefe("Aufklappzustand bleibt (offen)", seite.evaluate("() => { const x = document.querySelector('details[data-v73abc]'); return !!x && x.open; }"))

        # 3. lockerer Lauf
        seite.evaluate("([ds, uid]) => window.V66UI.einheit(ds, uid)", [fund["locker"]["ds"], fund["locker"]["uid"]])
        seite.wait_for_selector(".v73-was", timeout=8000)
        zeilen = seite.locator(".v73-was li").all_inner_texts()
        pruefe("lockerer Lauf: «Was mache ich?» mit 1–5 Zeilen", 1 <= len(zeilen) <= 5, str(zeilen))
        pruefe("lockerer Lauf: kein Lauf-ABC", seite.locator("details[data-v73abc]").count() == 0 and not any("Lauf-ABC" in z for z in zeilen), str(zeilen))
        seite.screenshot(path=str(BILDER / "locker.png"))

        pruefe("keine Konsolenfehler", not konsole, "; ".join(konsole[:5]))
        br.close()
    srv.shutdown()
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    print(f"Bilder: {BILDER}")
    sys.exit(1 if fehler else 0)


main()
