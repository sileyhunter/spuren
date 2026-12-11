"""Durchklick-Test Krank-Rückkehr (V9.99.25, krank-rueckkehr-1.0): Chrome headless gegen demo.html (iPhone-Format dunkel, erfundene Daten, feste Uhr).

Aufruf im Repository: python3 -I tools/durchklick_krank.py [Ordner für Bilder]
Geprüft wird (je Szenario über Profil → Chip → Blatt «Status ändern», mit vorgespultem Datum):
  Krank: Tests des Testkalenders sind gesperrt (Kollision «du bist krank»), die Woche plant keinen Test ein und sagt es;
  lang (8 Tage, Rückkehr Di): Rückkehrwoche + zweite leichte Woche (dort der Test), danach Aufbauwoche mit weniger Umfang, Bestätigung nennt die Regel;
  mittel (4 Tage, Rückkehr Fr): Rest der Woche und die Woche danach locker, der Test am Sa 26.12. fällt in die Sperre (nicht eingeplant, Testkalender nennt das Datum);
  kurz (2 Tage): keine Erholungswoche, Test bleibt; gleicher Tag Krank → Aktiv: nichts festgehalten. Nirgends NaN oder undefined, keine Konsolenfehler. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_krank")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

WOCHE_JS = """(mo) => { const K = window.V64UI.kontextFuer(mo), w = K.wPlan || K.w;
  const tests = [].concat(...w.tage.map((t) => t.einheiten.filter((e) => /test/i.test((e.wid || '') + (e.name || '') + (e.art || '') + (e.kind || ''))).map((e) => t.date)));
  return { erholung: !!w.erholung, stunden: w.stunden, tests, hinweise: (w.hinweise || []).map((h) => String(h.text || h)) }; }"""
KRANK_JS = "() => { const E = window.V75UI.einstellungen(); return { krank: E.krank || null, status: E.status || null }; }"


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
        ctx = br.new_context(viewport={"width": 390, "height": 844}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH")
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
        s.clock.set_fixed_time("2026-12-07T09:00:00+01:00")           # Montag
        s.goto(f"http://127.0.0.1:{port}/demo.html")
        s.wait_for_selector("#map canvas", state="attached", timeout=15000)
        s.wait_for_timeout(600)

        def tag(datum):
            s.clock.set_fixed_time(f"{datum}T09:00:00+01:00")
            s.evaluate("(d) => { window.V5UI.C.today.setTime(new Date(d + 'T00:00:00').getTime()); }", datum)

        def status(art):
            s.locator("#nav-profil").click()
            s.wait_for_selector("[data-pf-status]", timeout=8000)
            s.locator("[data-pf-status]").click()
            s.wait_for_selector("[data-pe-st]", timeout=8000)
            s.locator(f'[data-pe-st="{art}"]').click()
            s.wait_for_function(f"window.V75UI.statusJetzt().art === '{art}'", timeout=15000)
            s.wait_for_timeout(700)
            return s.evaluate("() => { const t = document.getElementById('pe-toast'); return t && !t.hidden ? t.textContent : ''; }")

        def woche(mo):
            return s.evaluate(WOCHE_JS, mo)

        # Testeintrag Sa 26.12. (Rad-Stufentest) fest im Testkalender – wie ein von Hand gesetzter Test
        s.evaluate("""() => { const C = window.V5UI.C; C.D.tests = (C.D.tests || []).concat([{ date: '2026-12-26', kind: 'stufentest', sport: 'rad', note: 'Durchklick' }]); }""")

        # ---- 1. Krank ab Mo 7.12.: Test gesperrt ----
        status("krank")
        k = s.evaluate(KRANK_JS)
        pruefe("Krank ab 7.12. gespeichert", k["status"] and k["status"]["art"] == "krank" and k["status"]["ab"] == "2026-12-07", str(k))
        p = s.evaluate("() => window.V75.krankPlan(window.V75UI.einstellungen(), '2026-12-07')")
        pruefe("Krank: Sperre ab Krankheitsbeginn bis in drei Tage (10.12.)", p and p["aktuell"] and p["sperreVon"] == "2026-12-07" and p["sperreBis"] == "2026-12-10", str(p))
        w0 = woche("2026-12-07")
        pruefe("Krank: die Woche plant keinen Test ein (10.12. ausgelassen) und sagt es", "2026-12-10" not in w0["tests"] and any("Du bist krank: Tests nicht eingeplant" in h for h in w0["hinweise"]), str(w0))
        s.evaluate("location.hash = '#plan-tests'")
        s.wait_for_timeout(900)
        tab = s.locator("#view-plan-tests").inner_text() if s.locator("#view-plan-tests").count() else s.locator("#t-tests").inner_text()
        pruefe("Testkalender: Zeile «Kein Test: du bist krank …», ohne NaN/undefined", "du bist krank" in tab and "NaN" not in tab and "undefined" not in tab, tab[:300])
        s.screenshot(path=str(BILDER / "testkalender-krank.png"))
        s.evaluate("location.hash = ''")

        # ---- 2. lang: 7.–14.12. krank (8 Tage), Aktiv am Di 15.12. ----
        tag("2026-12-15")
        t = status("aktiv")
        k = s.evaluate(KRANK_JS)
        pruefe("lang: Krankheit 7.–14.12. festgehalten, Status Aktiv", k["krank"] == {"von": "2026-12-07", "bis": "2026-12-14"} and k["status"] is None, str(k))
        pruefe("lang: Bestätigung nennt die Regel (zwei lockere Wochen, Test in der zweiten ab 21.12.)", "Nach 8 Tagen Krankheit: zwei lockere Wochen" in t and "ab 21.12." in t, t)
        s.screenshot(path=str(BILDER / "bestaetigung-lang.png"))
        a, b, c, d = woche("2026-12-14"), woche("2026-12-21"), woche("2026-12-28"), woche("2027-01-04")
        pruefe("lang: Woche 14.12. Erholungswoche mit weniger Stunden und dem Hinweis auf die Rückkehr", a["erholung"] and a["stunden"] < 8.5 and any("Rückkehr nach" in h and "Krankheit" in h for h in a["hinweise"]), str(a))
        pruefe("lang: Woche 21.12. leicht, der Test am Sa 26.12. bleibt (zweite leichte Woche), nichts «nicht eingeplant»", b["erholung"] and "2026-12-26" in b["tests"] and not any("nicht eingeplant" in h for h in b["hinweise"]), str(b))
        pruefe("lang: Woche 28.12. Aufbau (nicht Erholung, weniger Stunden als die 9 h im Plan)", (not c["erholung"]) and c["stunden"] < 8.5 and any("Nach der Krankheit" in h for h in c["hinweise"]), str(c))
        pruefe("lang: ab Woche 4.1. wieder nach Plan, kein Krank-Hinweis", (not d["erholung"]) and d["stunden"] >= 8.5 and not any("krank" in h.lower() for h in d["hinweise"]), str(d))

        # ---- 3. mittel: 14.–17.12. krank (4 Tage), Aktiv am Fr 18.12. ----
        tag("2026-12-14")
        status("krank")
        tag("2026-12-18")
        t = status("aktiv")
        k = s.evaluate(KRANK_JS)
        pruefe("mittel: Krankheit 14.–17.12. festgehalten", k["krank"] == {"von": "2026-12-14", "bis": "2026-12-17"}, str(k))
        pruefe("mittel: Bestätigung: eine lockere Rückkehrwoche, Test frühestens ab 28.12.", "Nach 4 Tagen Krankheit: eine lockere Rückkehrwoche" in t and "ab 28.12." in t, t)
        a, b, c = woche("2026-12-14"), woche("2026-12-21"), woche("2026-12-28")
        pruefe("mittel: Rest der Woche 14.12. und die Woche 21.12. locker", a["erholung"] and b["erholung"], str((a, b)))
        pruefe("mittel: Test am Sa 26.12. nicht eingeplant, die Woche nennt Datum und Grund", "2026-12-26" not in b["tests"] and any("nicht eingeplant" in h and "26.12." in h for h in b["hinweise"]), str(b))
        pruefe("mittel: Woche 28.12. wieder nach Plan (keine Erholung, kein Krank-Hinweis)", (not c["erholung"]) and c["stunden"] >= 8 and not any("krank" in h.lower() for h in c["hinweise"]), str(c))
        s.evaluate("location.hash = '#plan-tests'")
        s.wait_for_timeout(900)
        tab = s.locator("#view-plan-tests").inner_text() if s.locator("#view-plan-tests").count() else s.locator("#t-tests").inner_text()
        pruefe("mittel: Testkalender nennt «nach der Krankheit noch kein Test (frühestens ab 28.12.)»", "nach der Krankheit noch kein Test (frühestens ab 28.12.)" in tab and "NaN" not in tab and "undefined" not in tab, tab[:400])
        eintrag = s.evaluate("() => (window.V5UI.C.D.tests || []).filter((t) => t.date === '2026-12-26').length")
        pruefe("mittel: der Test im Testkalender bleibt unverändert (nichts still verschoben)", eintrag == 1, str(eintrag))
        s.screenshot(path=str(BILDER / "testkalender-nach-krankheit.png"))
        if "--debug" in sys.argv:
            print("DEBUG", s.evaluate("() => document.getElementById('t-tests').innerText"))
        s.evaluate("location.hash = ''")

        # ---- 4. kurz: 14.–15.12. krank (2 Tage), Aktiv am Mi 16.12. ----
        tag("2026-12-14")
        status("krank")
        tag("2026-12-16")
        t = status("aktiv")
        k = s.evaluate(KRANK_JS)
        pruefe("kurz: Krankheit 14.–15.12. festgehalten", k["krank"] == {"von": "2026-12-14", "bis": "2026-12-15"}, str(k))
        pruefe("kurz: Bestätigung: noch kein Test bis 17.12.", "Nach 2 Tagen Krankheit: noch kein Test bis 17.12." in t, t)
        a, b = woche("2026-12-14"), woche("2026-12-21")
        pruefe("kurz: keine Erholungswoche, Test am 26.12. bleibt", (not a["erholung"]) and a["stunden"] == 8.5 and b["erholung"] and "2026-12-26" in b["tests"], str((a, b)))

        # ---- 5. gleicher Tag Krank → Aktiv: nichts festgehalten ----
        tag("2026-12-14")
        status("krank")
        t = status("aktiv")
        k = s.evaluate(KRANK_JS)
        pruefe("gleicher Tag: keine Krankheit festgehalten, keine Rückkehrwoche", k["krank"] is None and "Krankheit" not in t and not woche("2026-12-14")["erholung"], str(k) + t)
        err = [h for w_ in ("2026-12-07", "2026-12-14", "2026-12-21", "2026-12-28", "2027-01-04") for h in woche(w_)["hinweise"] if "NaN" in h or "undefined" in h]
        pruefe("Hinweise ohne NaN und undefined", not err, str(err))
        ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK KRANK: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
