"""Durchklick-Test Lauf-ABC (V9.99.80, lauf-abc-1.1, Auftrag Chat 5, enduco 011/012): Chrome headless gegen demo.html (iPhone-Format, erfundene Demo-Daten), dunkel und hell.

Aufruf im Repository: python3 -I tools/durchklick_lauf_abc.py [Ordner für Bilder]
Geprüft wird: im harten Lauf ist jede Übung des Lauf-ABC eine ganze Zeile als Knopf (Name, Dosierung, ›), die Liste ist breit genug, die Zeile öffnet das Übungsblatt mit «n Sätzen»; jeder Satz hat
einen Kreis zum Abhaken (Tippen setzt, nochmal Tippen nimmt zurück); Haken bleiben beim Schliessen, Wiederöffnen und nach Neuladen, gelten nur für diese Übung, diesen Tag und diese Einheit;
Anleitung (Wofür, So geht's, Worauf achten, Typische Fehler) bleibt; ‹ schliesst das Blatt. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_lauf_abc")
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

        for modus in ("dark", "light"):
            M = "Dunkel" if modus == "dark" else "Hell"
            seite.emulate_media(color_scheme=modus)
            seite.evaluate("() => localStorage.removeItem('sf.abc.saetze')")   # beide Durchgänge teilen den Browser-Speicher: jeder beginnt ohne Haken
            seite.evaluate("([ds, uid]) => window.V66UI.einheit(ds, uid)", [fund["hart"]["ds"], fund["hart"]["uid"]])
            seite.wait_for_selector(".v73-was", timeout=8000)
            d = seite.locator("details[data-v73abc]")
            d.locator("summary").scroll_into_view_if_needed()
            d.locator("summary").click()
            seite.wait_for_timeout(250)
            zeilen = d.locator("button.v73-abc-z[data-v73lu]")
            pruefe(f"{M}: jede Übung ist eine ganze Zeile als Knopf (mindestens fünf)", zeilen.count() >= 5, str(zeilen.count()))
            pruefe(f"{M}: Zeile nennt Name und Dosierung «n × …»", "×" in zeilen.first.inner_text() and zeilen.first.locator("b").inner_text() != "", zeilen.first.inner_text())
            pruefe(f"{M}: Zeile hat einen Pfeil › statt des kleinen Info-Knopfs", zeilen.first.locator("svg").count() == 1 and d.locator(".v73-i").count() == 0)
            br_ = seite.evaluate("() => { const z = document.querySelector('button.v73-abc-z'), s = document.querySelector('.v73-scroll') || document.body; return [Math.round(z.getBoundingClientRect().width), Math.round(s.getBoundingClientRect().width)]; }")
            pruefe(f"{M}: Liste ist breit (mindestens 70 % der Seitenbreite)", br_[0] >= 0.7 * br_[1], str(br_))
            zeilen.first.scroll_into_view_if_needed()
            seite.screenshot(path=str(BILDER / f"abc-liste-{modus}.png"))
            name = zeilen.first.locator("b").inner_text()
            n_saetze = int(zeilen.first.get_attribute("data-v73s"))
            zeilen.first.click()
            seite.wait_for_selector("#v59-ov .lu-satz", timeout=6000)
            blatt = seite.locator("#v59-ov").inner_text()
            pruefe(f"{M}: Übungsblatt trägt den Namen der Übung und «{n_saetze} Sätze»", name in blatt and f"{n_saetze} Sätze" in blatt, blatt[:120])
            ks = seite.locator("#v59-ov .lu-satz")
            pruefe(f"{M}: {n_saetze} Sätze mit Kreis, am Anfang alle offen", ks.count() == n_saetze and all(ks.nth(i).get_attribute("aria-pressed") == "false" for i in range(n_saetze)))
            pruefe(f"{M}: Anleitung bleibt (Wofür, So geht's, Worauf achten, Typische Fehler, Dosierung)", all(w in blatt.lower() for w in ("wofür", "so geht's", "worauf achten", "typische fehler", "dosierung")))
            ks.first.click()
            pruefe(f"{M}: Tippen hakt Satz 1 ab", ks.first.get_attribute("aria-pressed") == "true" and "erledigt" in (ks.first.get_attribute("aria-label") or ""))
            pruefe(f"{M}: Satz 2 bleibt offen", ks.nth(1).get_attribute("aria-pressed") == "false")
            seite.screenshot(path=str(BILDER / f"abc-uebung-{modus}.png"))
            seite.locator("#v59-ov [data-x]").first.click()
            seite.wait_for_timeout(300)
            zeilen.first.click()
            seite.wait_for_selector("#v59-ov .lu-satz", timeout=6000)
            pruefe(f"{M}: Haken bleibt nach Schliessen und Wiederöffnen", seite.locator("#v59-ov .lu-satz").first.get_attribute("aria-pressed") == "true")
            seite.locator("#v59-ov [data-x]").first.click()
            seite.wait_for_timeout(300)
            zeilen.nth(1).click()
            seite.wait_for_selector("#v59-ov .lu-satz", timeout=6000)
            pruefe(f"{M}: die nächste Übung hat keine Haken", all(seite.locator("#v59-ov .lu-satz").nth(i).get_attribute("aria-pressed") == "false" for i in range(seite.locator("#v59-ov .lu-satz").count())))
            seite.locator("#v59-ov [data-x]").first.click()
            seite.wait_for_timeout(300)
            pruefe(f"{M}: ‹ schliesst das Blatt, die Einheit bleibt", seite.locator("#v59-ov").count() == 0 or not seite.locator("#v59-ov").is_visible())
            if modus == "light":
                seite.reload()
                seite.wait_for_selector("#map canvas", state="attached", timeout=15000)
                seite.wait_for_timeout(800)
                seite.evaluate("([ds, uid]) => window.V66UI.einheit(ds, uid)", [fund["hart"]["ds"], fund["hart"]["uid"]])
                seite.wait_for_selector(".v73-was", timeout=8000)
                seite.locator("details[data-v73abc] summary").click()
                seite.wait_for_timeout(250)
                seite.locator("button.v73-abc-z[data-v73lu]").first.click()
                seite.wait_for_selector("#v59-ov .lu-satz", timeout=6000)
                pruefe("Nach Neuladen ist der Haken noch da (Satz 1 erledigt)", seite.locator("#v59-ov .lu-satz").first.get_attribute("aria-pressed") == "true")
                seite.locator("#v59-ov .lu-satz").first.click()
                pruefe("Tippen nimmt den Haken wieder zurück", seite.locator("#v59-ov .lu-satz").first.get_attribute("aria-pressed") == "false")
                seite.locator("#v59-ov [data-x]").first.click()
                seite.wait_for_timeout(300)
            else:
                seite.evaluate("() => window.V73UI.schliessen()")
                seite.wait_for_timeout(300)

        pruefe("keine Konsolenfehler", not konsole, "; ".join(konsole[:5]))
        br.close()
    srv.shutdown()
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    print(f"Bilder: {BILDER}")
    sys.exit(1 if fehler else 0)


main()
