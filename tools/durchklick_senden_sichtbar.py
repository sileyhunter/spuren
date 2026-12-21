"""Durchklick-Test «Senden gescheitert sichtbar» (V9.99.120, senden-sichtbar-1.0): Chrome headless gegen demo.html (iPhone-Format, Uhr fest um 14:00, erfundene Daten).

Aufruf im Repository: python3 -I tools/durchklick_senden_sichtbar.py [Ordner für Bilder]
Ein gescheiterter Auftrag (Rücklese «Antwort kam nicht als Datei») wird in die Demo-Daten eingetragen. Geprüft wird:
1. Startseite: Warnzeile «Nicht auf der Uhr: «<Einheit>» – das Senden ist gescheitert» mit Grund und Knopf «Heute senden».
2. Einheit-Seite derselben Einheit: dieselbe Zeile und derselbe Knopf.
3. Tagesblatt (heute): dieselbe Zeile; kein «nur noch im Chat» vor 22:30, stattdessen der Hinweis auf «Heute senden».
4. Tippen auf «Heute senden» legt auf dem Gerät den Auftrag «gs-<heute>» mit Modus «heute» an; danach keine Warnzeile mehr, statt dessen «Wird gesendet …».
5. Um 23:00: kein Knopf, nur der Hinweis auf den Chat. Ohne gescheitertes Senden: keine Warnzeile. Keine Konsolenfehler.
Fehler: Exit-Code 1 und Liste der Schritte."""
import datetime as dt
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_senden_sichtbar")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

FINDE = """() => {
  const C = window.V5UI.C, V64 = window.V64, P = window.V64UI, heute = C.iso(C.today);
  for (let i = 0; i <= 13; i++) {
    const ds = V64.addDays(heute, i), K = P.kontextFuer(V64.montag(ds)), t = K && K.w.tage.find((x) => x.date === ds);
    if (!t || t.rennen) continue;
    const e = t.einheiten.find((x) => x.quelle !== 'bibliothek' && x.art !== 'bibliothek' && !window.V66.garminGrund(x));
    if (e) return { ds, i, uid: e.uid, titel: e.titel };
  }
  return null;
}"""
EINTRAGEN = """([ds, uid, titel]) => {
  const C = window.V5UI.C;
  C.D.garmin_auftraege = (C.D.garmin_auftraege || []).filter((a) => a.id !== 'gs-' + ds).concat([{ id: 'gs-' + ds, date: ds, status: 'fehler', modus: 'auto', erstellt: new Date().toISOString(),
    fehler: [titel + ': Rücklese: Antwort kam nicht als Datei'], einheiten: [{ uid }] }]);
  C.D.plan_garmin = (C.D.plan_garmin || []).filter((g) => g.date !== ds);
  window.V6H.zeichnen();
}"""
INBOX = "() => (window.V5UI.Inbox && window.V5UI.Inbox.data && window.V5UI.Inbox.data.garmin_senden) || []"


def main():
    fehler, schritte = [], []

    def pruefe(name, ok, info=""):
        schritte.append(name)
        if not ok:
            fehler.append(f"{name} {info}".strip())

    srv = socketserver.TCPServer(("127.0.0.1", 0), Still)
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    konsole = []
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"], headless=True)

        def neue_seite(zeit=None):
            ctx = br.new_context(viewport={"width": 390, "height": 844}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH")
            if zeit:
                ctx.clock.set_fixed_time(zeit)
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

        ctx0, s0 = neue_seite()
        fund = s0.evaluate(FINDE)
        ctx0.close()
        pruefe("Demo hat in den nächsten 13 Tagen eine sendbare Einheit", bool(fund), str(fund))
        if not fund:
            print("FEHLER: keine passende Einheit")
            sys.exit(1)
        tag = dt.date.today() + dt.timedelta(days=fund["i"])
        ds = tag.isoformat()

        def uhr(hh, mm=0):
            return dt.datetime.combine(tag, dt.time(hh, mm))

        # 0. Ohne gescheitertes Senden keine Warnzeile
        ctx, s = neue_seite(uhr(14))
        s.evaluate("() => window.V6H.zeichnen()")
        pruefe("ohne gescheitertes Senden: keine Warnzeile auf der Startseite", s.locator("#heute-plan .nau").count() == 0)
        # 1. Startseite
        s.evaluate(EINTRAGEN, [ds, fund["uid"], fund["titel"]])
        s.wait_for_timeout(300)
        nau = s.locator("#heute-plan .nau")
        pruefe("Startseite: Warnzeile «Nicht auf der Uhr» steht da", nau.count() == 1 and "Nicht auf der Uhr" in nau.inner_text(), s.locator("#heute-plan").inner_text()[:300])
        t = nau.inner_text() if nau.count() else ""
        pruefe("Startseite: Titel der Einheit und «gescheitert» stehen in der Zeile", fund["titel"] in t and "gescheitert" in t, t[:300])
        pruefe("Startseite: der Grund (Rücklese) steht in der Zeile", "Rücklese" in t and "nicht als Datei" in t, t[:300])
        pruefe("Startseite: Knopf «Heute senden»", s.locator("#heute-plan .nau [data-nau]").count() == 1 and "Heute senden" in s.locator("#heute-plan .nau [data-nau]").inner_text())
        s.screenshot(path=str(BILDER / "1-startseite.png"))
        # 2. Einheit-Seite
        s.evaluate("([ds, uid]) => window.V66UI.einheit(ds, uid)", [ds, fund["uid"]])
        s.wait_for_selector(".v73-export[data-v73='export']", timeout=8000)
        pruefe("Einheit: dieselbe Warnzeile mit «Heute senden»", s.locator(".v73-inhalt .nau").count() == 1 and s.locator(".v73-inhalt .nau [data-nau]").count() == 1, s.locator(".v73-inhalt").inner_text()[:200])
        s.screenshot(path=str(BILDER / "2-einheit.png"))
        s.evaluate("() => { const b = document.querySelector('.v73-zurueck, [data-v73=\"zurueck\"], .v73-mini button'); if (b) b.click(); }")
        s.wait_for_timeout(300)
        # 3. Tagesblatt
        s.evaluate("(d) => window.APP.tagBlatt(d)", ds)
        s.wait_for_selector("#v59-ov h3.abschnitt", timeout=8000)
        ov = s.locator("#v59-ov")
        pruefe("Tagesblatt: Warnzeile «Nicht auf der Uhr»", ov.locator(".nau").count() >= 1 and "Nicht auf der Uhr" in ov.inner_text(), ov.inner_text()[:300])
        pruefe("Tagesblatt: kein «nur noch im Chat» vor 22:30", "nur noch im Chat" not in ov.inner_text(), ov.inner_text()[:300])
        pruefe("Tagesblatt: der Hinweis nennt «Heute senden»", "Heute senden" in ov.inner_text())
        s.screenshot(path=str(BILDER / "3-tagesblatt.png"))
        ov.locator("[data-nau]").first.click()
        s.wait_for_function("(window.V5UI.Inbox && window.V5UI.Inbox.data && (window.V5UI.Inbox.data.garmin_senden || []).length) > 0", timeout=8000)
        auf = s.evaluate(INBOX)
        a = auf[-1] if auf else {}
        pruefe("Tippen legt den Auftrag «gs-<heute>» mit Modus «heute» an", a.get("id") == "gs-" + ds and a.get("modus") == "heute" and any(u.get("uid") == fund["uid"] for u in a.get("einheiten", [])), str(a)[:240])
        s.wait_for_timeout(500)
        s.evaluate("() => { const b = document.querySelector('#v59-ov [data-v59x], #v59-ov .te-zu, #v59-ov [aria-label=\"Schliessen\"]'); if (b) b.click(); }")
        s.evaluate("() => window.V6H.zeichnen()")
        s.wait_for_timeout(300)
        pruefe("danach keine Warnzeile mehr auf der Startseite", s.locator("#heute-plan .nau [data-nau]").count() == 0, s.locator("#heute-plan").inner_text()[:300])
        pruefe("danach steht «Wird gesendet» auf der Startseite", "Wird gesendet" in s.locator("#heute-plan").inner_text(), s.locator("#heute-plan").inner_text()[:300])
        s.screenshot(path=str(BILDER / "4-danach.png"))
        ctx.close()
        # 5. 23:00 – zu spät für heute
        ctx, s = neue_seite(uhr(23, 0))
        s.evaluate(EINTRAGEN, [ds, fund["uid"], fund["titel"]])
        s.wait_for_timeout(300)
        nau = s.locator("#heute-plan .nau")
        pruefe("23:00: Warnzeile bleibt, aber ohne Knopf", nau.count() == 1 and s.locator("#heute-plan .nau [data-nau]").count() == 0 and "nur noch im Chat" in nau.inner_text(), nau.inner_text()[:300] if nau.count() else "")
        ctx.close()
        br.close()
    srv.shutdown()
    echte = [x for x in konsole if x]
    pruefe("keine Konsolenfehler", not echte, " | ".join(echte[:4]))
    print(f"DURCHKLICK SENDEN SICHTBAR: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("  FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
