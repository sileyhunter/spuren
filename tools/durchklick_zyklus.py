"""Durchklick-Test Zyklus-Neustart nach langer Krankheit (V9.99.28, krank-zyklus-1.0): Chrome headless gegen demo.html (iPhone-Format dunkel, erfundene Daten, feste Uhr).

Aufruf im Repository: python3 -I tools/durchklick_zyklus.py [Ordner für Bilder]
Geprüft wird (Profil → Chip → «Status ändern», Datum vorgespult): Krank ab 7.12., Aktiv am 5.1.2027 (29 Tage). Die Demo-Saison plant am 18.1. eine Erholungswoche (6,5 h):
mit der Krankheit sind 4.1. und 11.1. lockere Rückkehrwochen, am 18.1. entfällt die Erholungswoche (Aufbauwoche mit 85 % des normalen Umfangs, Hinweis «Zyklus beginnt hier neu»),
Beschriftung Erholung, Erholung, Belastung 1, Belastung 2; dazu (V9.99.34) der Hinweis im Gesamtumfang bei «mind.»; kein NaN oder undefined, keine Konsolenfehler. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_zyklus")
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
        s.clock.set_fixed_time("2026-12-07T09:00:00+01:00")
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

        WK = """(mo) => { const K = window.V64UI.kontextFuer(mo), w = K.wPlan || K.w; return { h: w.stunden, erh: !!w.erholung, hin: (w.hinweise || []).map((x) => String(x.text || x)) }; }"""
        ART = """() => { const S = window.AN.saison(window.V5UI.C.iso(window.V5UI.C.today), window.V6.rennenPrio(window.V5UI.C.races ? window.V5UI.C.races() : []));
          if (!S) return null; const A = window.V66.wochenart(window.V75UI.wochenMitLager(S.alle || S.wochen));
          return Object.fromEntries(['2027-01-04', '2027-01-11', '2027-01-18', '2027-01-25'].map((m) => [m, (A.get(m) || {}).text || null])); }"""
        MOS = ["2027-01-04", "2027-01-11", "2027-01-18", "2027-01-25"]

        # Ausgangslage ohne Krankheit
        o = {mo: s.evaluate(WK, mo) for mo in MOS}
        pruefe("ohne Krankheit: 18.1. ist Erholungswoche (Demo-Saison, 6,5 h)", o["2027-01-18"]["erh"] and o["2027-01-18"]["h"] <= 7 and not o["2027-01-04"]["erh"], str(o))

        # Krank ab 7.12., Aktiv am Di 5.1.2027 (29 Tage)
        tag("2026-12-07"); status("krank")
        tag("2027-01-05"); status("aktiv")
        k = s.evaluate("() => window.V75UI.einstellungen().krank")
        pruefe("Krankheit 7.12.–4.1. festgehalten", k == {"von": "2026-12-07", "bis": "2027-01-04"}, str(k))
        m = {mo: s.evaluate(WK, mo) for mo in MOS}
        pruefe("4.1. und 11.1.: lockere Rückkehrwochen", m["2027-01-04"]["erh"] and m["2027-01-11"]["erh"], str(m))
        w18 = m["2027-01-18"]
        pruefe("18.1.: die ohnehin geplante Erholungswoche entfällt – Aufbauwoche, mehr Stunden als die Erholungswoche, weniger als normal",
               (not w18["erh"]) and w18["h"] > o["2027-01-18"]["h"] and w18["h"] < 10, str((w18, o["2027-01-18"])))
        pruefe("18.1.: Hinweis nennt, dass die Erholungswoche entfällt und der Zyklus neu beginnt", any("Erholungswoche entfällt" in h and "Zyklus beginnt hier neu" in h for h in w18["hin"]), str(w18["hin"]))
        pruefe("25.1.: normale Woche ohne Krank-Hinweis", (not m["2027-01-25"]["erh"]) and not any("Krankheit" in h for h in m["2027-01-25"]["hin"]), str(m["2027-01-25"]))
        a = s.evaluate(ART)
        pruefe("Beschriftung: Erholung, Erholung, Belastung 1, Belastung 2", a == {"2027-01-04": "Erholung", "2027-01-11": "Erholung", "2027-01-18": "Belastung 1", "2027-01-25": "Belastung 2"}, str(a))
        s.evaluate("location.hash = '#plan'")
        s.wait_for_timeout(900)
        txt = s.locator("body").inner_text()
        pruefe("Plan-Ansicht ohne NaN oder undefined", "NaN" not in txt and "undefined" not in txt)
        s.screenshot(path=str(BILDER / "plan-nach-langer-krankheit.png"))

        # kurze Krankheit: nichts ändert sich an der Erholungswoche
        tag("2027-01-11"); status("krank")
        tag("2027-01-12"); status("aktiv")
        m2 = {mo: s.evaluate(WK, mo) for mo in ["2027-01-18"]}
        pruefe("2 Tage krank (11.–12.1.): Erholungswoche am 18.1. bleibt, kein Neustart-Hinweis", m2["2027-01-18"]["erh"] and not any("entfällt" in h for h in m2["2027-01-18"]["hin"]), str(m2))


        # «mind.» im Gesamtumfang (V9.99.34, zyklus-mind-1.0): ist die Zahl nur eine Untergrenze, steht nie «unter» oder «im Bereich des Vorschlags»
        tag("2026-12-07"); status("aktiv")
        ZY = """(mo) => { const box = document.createElement('div'), ras = document.createElement('div'); document.body.appendChild(box); document.body.appendChild(ras);
          try { window.V78UI.zyklus(box, ras, null, null, mo); const k1 = box.querySelector('.k4-z'); const z = k1 ? k1.querySelector('.k4-zl b') : null, h = k1 ? k1.querySelector('p.k4-zs') : null;   /* V9.99.58 zyklus-karten-1.0: kompakte Karte, Kurzsatz statt langem Hinweis */
            return { zahl: z ? z.textContent : null, hint: h ? h.textContent : null }; } finally { box.remove(); ras.remove(); } }"""
        import datetime as _dt
        mo0 = _dt.date(2026, 12, 7)
        Z = [(mo, s.evaluate(ZY, mo)) for mo in [(mo0 + _dt.timedelta(days=7 * i)).isoformat() for i in range(14)]]
        mind = [(mo, z) for mo, z in Z if z["zahl"] and z["zahl"].startswith("mind.")]
        voll = [(mo, z) for mo, z in Z if z["zahl"] and not z["zahl"].startswith("mind.") and z["hint"]]
        pruefe("14 Wochen: mindestens eine Woche mit «mind.» in der Demo", len(mind) >= 1, str([m for m, _ in Z][:3]))
        pruefe("«mind.»: Hinweis sagt «noch unvollständig» oder «schon jetzt über», nie «liegt unter» oder «liegt im Bereich»",
               all(("noch unvollständig" in z["hint"] or "schon jetzt über dem Bereich" in z["hint"]) and "Mein Plan liegt unter" not in z["hint"] and "Mein Plan liegt im Bereich" not in z["hint"] for _, z in mind), str(mind[:2]))
        pruefe("ohne «mind.»: der gewohnte Satz «Mein Plan liegt …», nichts von «unvollständig»", len(voll) >= 1 and all("Mein Plan liegt " in z["hint"] and "unvollständig" not in z["hint"] for _, z in voll), str(voll[:2]))

        pruefe("keine Konsolenfehler", not konsole, str(konsole[:3]))
        br.close()
    srv.shutdown()
    if fehler:
        print("FEHLER:\n- " + "\n- ".join(fehler))
        sys.exit(1)
    print(f"Durchklick Zyklus nach Krankheit: {len(schritte)} Schritte, 0 Fehler. Bilder in {BILDER}")


if __name__ == "__main__":
    main()
