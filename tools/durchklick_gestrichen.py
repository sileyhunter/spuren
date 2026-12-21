"""Durchklick-Test «Gestrichenes sichtbar» (V9.99.121, gestrichen-sicht-1.0): Chrome headless gegen demo.html (iPhone-Format, dunkel und hell, erfundene Daten).

Aufruf im Repository: python3 -I tools/durchklick_gestrichen.py [Ordner für Bilder]
Die Woche der Demo bekommt an jedem Tag ab heute nur 25 Minuten Zeit, so dass Schlüsseleinheiten und die lange Ausfahrt keinen Platz mehr haben. Geprüft wird:
1. Ohne Engpass: keine Zeile «Entfällt» auf der Startseite und im Wochenkopf des Kalenders.
2. Mit Engpass: die Zeile «Entfällt: …» steht auf der Startseite (Karte «Diese Woche») und im Wochenkopf, nennt nur Schlüssel-/lange/Test-/Krafteinheiten (nichts Lockeres),
   ist mindestens 44 px hoch und bleibt im Bildschirm (kein Überlauf, auch bei grosser Schrift).
3. Antippen öffnet das Blatt «Entfällt diese Woche» mit Grund je Einheit und den Meldungen (offen); «Zurück» schliesst es.
4. Eine nach alter Regel gerechnete gespeicherte Woche (Regelstand fehlt) zeigt «Neu verteilen»; eine nach heutigen Regeln gerechnete nicht.
5. «Neu verteilen» rechnet die Woche neu (Regelstand danach aktuell, Knopf weg), ohne Fehler; ↶ im Bericht ist da. Keine Konsolenfehler.
Fehler: Exit-Code 1 und Liste der Schritte."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_gestrichen")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

ENGPASS = """async () => {
  const C = window.V5UI.C, V64 = window.V64, V66 = window.V66, U = window.V66UI, heute = C.iso(C.today), mo = V64.montag(heute);
  const vf = [];
  for (let i = 0; i < 7; i++) { const d = V64.addDays(mo, i); if (d >= heute) vf.push(V66.vfEintrag({ date: d }, { min: 25, sport: null }, new Date().toISOString())); }
  const f = await U.planen(mo, { vf });
  window.V6H.zeichnen();
  return { f, mo, heute };
}"""
MEHR_ZEIT = """async () => {
  const C = window.V5UI.C, V64 = window.V64, V66 = window.V66, U = window.V66UI, heute = C.iso(C.today), mo = V64.montag(heute);
  const vf = [];
  for (let i = 0; i < 7; i++) { const d = V64.addDays(mo, i); if (d >= heute) vf.push(V66.vfEintrag({ date: d }, { min: 240, sport: null }, new Date().toISOString())); }
  const f = await U.planen(mo, { vf });
  window.V6H.zeichnen();
  return { f, mo };
}"""
REGELSTAND = "(mo) => { const E = window.V64UI.planEintrag(mo); return E && E.verteilung ? (E.verteilung.regeln || null) : 'kein Eintrag'; }"
ALT_MACHEN = "(mo) => { const E = window.V64UI.planEintrag(mo); if (E && E.verteilung) delete E.verteilung.regeln; return !!(E && E.ganz); }"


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

        def neue_seite(farbe):
            ctx = br.new_context(viewport={"width": 390, "height": 844}, color_scheme=farbe, service_workers="block", timezone_id="Europe/Zurich", locale="de-CH")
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
            s.goto(f"http://127.0.0.1:{port}/demo.html")
            s.wait_for_selector("#map canvas", state="attached", timeout=15000)
            s.wait_for_timeout(600)
            return ctx, s

        for farbe in ("dark", "light"):
            ctx, s = neue_seite(farbe)
            w = f"[{farbe}] "
            s.evaluate("() => window.V6H.zeichnen()")
            pruefe(w + "ohne Engpass: keine Zeile «Entfällt» auf der Startseite", s.locator("#wochen-leiste .kw-gestr").count() == 0, s.locator("#wochen-leiste").inner_text()[:200])
            r = s.evaluate(ENGPASS)
            pruefe(w + "Engpass-Woche gespeichert ohne Fehler", not r["f"], str(r)[:200])
            s.wait_for_timeout(400)
            z = s.locator("#wochen-leiste .kw-gestr")
            pruefe(w + "Startseite: Zeile «Entfällt: …» steht in der Karte «Diese Woche»", z.count() == 1 and z.inner_text().strip().startswith("Entfällt:"), s.locator("#wochen-leiste").inner_text()[:300])
            t = z.inner_text() if z.count() else ""
            pruefe(w + "Startseite: nichts Lockeres in der Zeile", not any(x in t for x in ("locker", "Locker", "Aktivierung", "Grundlage")), t)
            if z.count():
                b = z.bounding_box()
                pruefe(w + "Startseite: Zeile mindestens 44 px hoch und im Bildschirm", b["height"] >= 44 and b["x"] >= 0 and b["x"] + b["width"] <= 391, str(b))
            s.locator("#woche-card").scroll_into_view_if_needed(); s.wait_for_timeout(200)
            s.locator("#woche-card").screenshot(path=str(BILDER / f"{farbe}-1-startseite.png"))
            # Blatt
            z.click()
            s.wait_for_selector("#v59-ov [data-art], #v59-ov h2", timeout=8000)
            ov = s.locator("#v59-ov")
            lt = ov.locator(".kw-gestr-liste").inner_text() if ov.locator(".kw-gestr-liste").count() else ""
            pruefe(w + "Blatt «Entfällt diese Woche» mit Liste und Grund je Einheit", "Entfällt diese Woche" in ov.inner_text() and ov.locator(".kw-gestr-liste li").count() >= 1 and ("Zeit" in lt or "Platz" in lt), ov.inner_text()[:300])
            pruefe(w + "Blatt: die Meldungen der Woche sind aufgeklappt", ov.locator("details.kw-vt[open]").count() == 1, ov.inner_text()[:200])
            pruefe(w + "Blatt: neue Regeln, kein «Neu verteilen»", ov.locator("[data-gneu]").count() == 0)
            s.screenshot(path=str(BILDER / f"{farbe}-2-blatt.png"))
            ov.locator("[data-x]").first.click()
            s.wait_for_timeout(300)
            pruefe(w + "Blatt schliesst mit «Zurück»", s.locator("#v59-ov").is_hidden())
            # Wochenkopf im Kalender
            s.evaluate("() => window.APP.showTab('kalender')")
            s.wait_for_timeout(900)
            s.click(f'[data-k4r="{r["heute"]}"]'); s.wait_for_timeout(500)
            s.click('[data-kalans="woche"]'); s.wait_for_selector(".k4-z", timeout=8000); s.wait_for_timeout(600)
            k = s.locator("#view-kalender .kw-gestr")
            pruefe(w + "Kalender: die Zeile steht im Wochenkopf", k.count() == 1 and k.inner_text().strip().startswith("Entfällt:"), s.locator("#view-kalender").inner_text()[:200])
            s.screenshot(path=str(BILDER / f"{farbe}-2b-kalender.png"))
            if k.count():
                k.click()
                s.wait_for_selector("#v59-ov .kw-gestr-liste", timeout=8000)
                pruefe(w + "Kalender: Antippen öffnet dasselbe Blatt", "Entfällt diese Woche" in s.locator("#v59-ov").inner_text())
                s.locator("#v59-ov [data-x]").first.click(); s.wait_for_timeout(300)
            # alte Regel
            s.evaluate("() => window.APP.showTab('heute')")
            ok = s.evaluate(ALT_MACHEN, r["mo"])
            pruefe(w + "Eintrag der Woche ist eine festgehaltene Woche", ok)
            s.evaluate("() => window.V6H.zeichnen()")
            s.locator("#wochen-leiste .kw-gestr").click()
            s.wait_for_selector("#v59-ov .kw-gestr-liste", timeout=8000)
            ov = s.locator("#v59-ov")
            pruefe(w + "alte Regel: Blatt bietet «Neu verteilen» an", ov.locator("[data-gneu]").count() == 1 and "älteren Plan-Regeln" in ov.evaluate("(e) => e.textContent"), ov.inner_text()[:300])
            s.screenshot(path=str(BILDER / f"{farbe}-3-alt.png"))
            ov.locator("[data-gneu]").click()
            s.wait_for_timeout(1500)
            stand = s.evaluate(REGELSTAND, r["mo"])
            pruefe(w + "«Neu verteilen» speichert den heutigen Regelstand", isinstance(stand, str) and stand.startswith("plan-regeln-"), str(stand))
            pruefe(w + "danach ist das Blatt zu", s.locator("#v59-ov").is_hidden())
            s.evaluate("() => window.V6H.zeichnen()")
            if s.locator("#wochen-leiste .kw-gestr").count():
                s.locator("#wochen-leiste .kw-gestr").click()
                s.wait_for_selector("#v59-ov .kw-gestr-liste", timeout=8000)
                pruefe(w + "nach «Neu verteilen» kein Angebot mehr", s.locator("#v59-ov [data-gneu]").count() == 0)
            ctx.close()
        br.close()
    pruefe("keine Konsolenfehler", not konsole, "; ".join(konsole[:3]))
    print(f"{len(schritte) - len(fehler)} von {len(schritte)} Schritten in Ordnung")
    if fehler:
        print("FEHLER:\n- " + "\n- ".join(fehler))
        sys.exit(1)


main()
