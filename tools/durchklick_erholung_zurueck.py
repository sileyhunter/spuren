"""Durchklick «Zurück aus der Erholungswoche» (V9.99.141, erholung-zurueck-1.0): Chrome headless gegen demo.html, iPhone-Format dunkel und hell, feste Uhr, erfundene Daten.

Aufruf im Repository: python3 -I tools/durchklick_erholung_zurueck.py [Ordner für Bilder]
Ablauf: drei Tage schlechter Check-in → die Seite stellt den Rest der Woche auf Erholung (keine Karte, aber Wochentitel und Zeile im Kalender sagen es); guter Check-in am vierten Tag → Karte
«Erholungswoche seit …»; «So lassen» blendet sie aus und ändert nichts; «Wieder normal planen» rechnet neu und zeigt die Ergebnisliste mit «Verwerfen». Dazu die Marke «Geändert» in «Plan verwalten» als
Pille, und der Hinweis «Neue Daten vom Update» liegt nicht über einem offenen Blatt. Knöpfe mindestens 44 px hoch, nichts ragt über den Rand, keine Konsolenfehler. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_erholung_zurueck")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

KARTE = """() => { const k = document.querySelector('#heute-plan .aa-erh'); if (!k) return null; const r = k.getBoundingClientRect();
  return { text: k.innerText, breit: r.right <= innerWidth && k.scrollWidth <= k.clientWidth + 1, hoch: [...k.querySelectorAll('button')].map((b) => Math.round(b.getBoundingClientRect().height)) }; }"""
CHECKIN = """([d, w]) => { const U = window.V5UI, L = U.Inbox.data.befinden || (U.Inbox.data.befinden = []), e = window.V59L.checkinEintrag(d, { schlaf: w, muede: w, muskel: w, stress: w }, {});
  const i = L.findIndex((x) => x.date === d); if (i >= 0) L[i] = e; else L.push(e); document.dispatchEvent(new CustomEvent('meinplan')); window.V6H.zeichnen(); }"""
REST = """([mo, ab]) => { const K = window.V64UI.kontextFuer(mo), w = K.wPlan || K.w; return w.tage.filter((t) => t.date >= ab).reduce((n, t) => n + t.einheiten.reduce((m, e) => m + (e.sport === 'kraft' ? 0 : e.dauer), 0), 0); }"""
MARKE = """() => { const m = document.querySelector('[data-pv="plan-einstellungen"] .pe-geaendert, .pv-liste .pe-geaendert:not(.zeile)'); if (!m) return null; const r = m.getBoundingClientRect(), b = m.closest('b').getBoundingClientRect(), z = m.closest('button').getBoundingClientRect();
  return { breit: Math.round(r.width), hoch: Math.round(r.height), zeile: Math.round(z.width), text: m.closest('b').innerText }; }"""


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
        for schema in ("dark", "light"):
            ctx = br.new_context(viewport={"width": 390, "height": 844}, color_scheme=schema, service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2)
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
            s.add_init_script(f"try {{ localStorage.setItem('spuren_theme', '{schema}'); }} catch (e) {{}}")
            s.clock.set_fixed_time("2026-12-07T09:00:00+01:00")
            s.goto(f"http://127.0.0.1:{port}/demo.html")
            s.wait_for_selector("#map canvas", state="attached", timeout=15000)
            s.wait_for_timeout(600)
            s.evaluate("(t) => document.documentElement.setAttribute('data-theme', t)", schema)

            def tag(datum):
                s.clock.set_fixed_time(f"{datum}T09:00:00+01:00")
                s.evaluate("(d) => { window.V5UI.C.today.setTime(new Date(d + 'T00:00:00').getTime()); }", datum)

            def checkin(datum, wert):
                s.evaluate(CHECKIN, [datum, wert])
                s.wait_for_timeout(500)

            MO = "2026-12-14"
            for d in ("2026-12-14", "2026-12-15", "2026-12-16"):
                tag(d)
                checkin(d, 6)
            s.wait_for_function("(mo) => { const E = window.V64UI.planEintrag(mo); return E && E.erholung; }", arg=MO, timeout=10000)
            s.wait_for_timeout(500)
            titel = s.evaluate("() => { const x = document.querySelector('#woche-card [data-wl-sub]'); return x ? x.textContent : ''; }")
            pruefe(f"{schema}: drei schlechte Tage: Erholungswoche, keine Karte, der Wochentitel sagt es", s.evaluate(KARTE) is None and "Erholungswoche" in titel, titel)
            tag("2026-12-17")
            checkin("2026-12-17", 2)
            k = s.evaluate(KARTE)
            pruefe(f"{schema}: guter Tag: Karte fragt", bool(k) and "Erholungswoche seit Mittwoch" in k["text"] and "wieder normal" in k["text"] and "undefined" not in k["text"], str(k))
            pruefe(f"{schema}: Karte passt auf den Bildschirm, Knöpfe mindestens 44 px", bool(k) and k["breit"] and min(k["hoch"]) >= 44, str(k))
            s.locator("#heute-plan .aa-erh").scroll_into_view_if_needed()
            s.screenshot(path=str(BILDER / f"karte-{schema}.png"))
            vor = s.evaluate(REST, [MO, "2026-12-17"])
            s.locator('[data-aa="erhlassen"]').click()
            s.wait_for_timeout(400)
            pruefe(f"{schema}: «So lassen»: Karte weg, Plan unverändert", s.evaluate(KARTE) is None and s.evaluate(REST, [MO, "2026-12-17"]) == vor)
            s.evaluate("() => { for (const k of Object.keys(localStorage)) if (k.endsWith('sf.aa.erhlassen')) localStorage.removeItem(k); window.V6H.zeichnen(); }")
            s.wait_for_timeout(300)
            z = s.evaluate("(mo) => { const h = window.V74UI.erholungZeile(mo, window.V64UI.kontextFuer(mo)); return h.replace(/<[^>]+>/g, ' '); }", MO)
            pruefe(f"{schema}: Zeile im Kalender mit dem Weg zurück", "Erholungswoche seit Mittwoch" in z and "Wieder normal planen" in z, z)
            s.locator('[data-aa="erhweg"]').click()
            s.wait_for_function("(mo) => { const E = window.V64UI.planEintrag(mo); return E && !E.erholung && E.erholung_aus; }", arg=MO, timeout=10000)
            s.wait_for_timeout(1500)
            nach = s.evaluate(REST, [MO, "2026-12-17"])
            t = s.evaluate("() => document.body.innerText")
            pruefe(f"{schema}: «Wieder normal planen»: mehr Training, Ergebnisliste mit «Verwerfen», Karte weg", nach > vor and "Verwerfen" in t and s.evaluate(KARTE) is None, f"{vor} -> {nach}")
            s.screenshot(path=str(BILDER / f"ergebnis-{schema}.png"))
            # Marke «Geändert» und Hinweis auf neue Daten
            s.evaluate("() => { if (window.V59.schliessen) window.V59.schliessen(); }")
            s.wait_for_timeout(500)
            s.evaluate("() => { document.getElementById('neu-daten').hidden = false; }")
            offen = s.evaluate("() => getComputedStyle(document.getElementById('neu-daten')).display")
            s.evaluate("() => { const a = window.V75UI.entwurfAnzahl; window.V75UI.entwurfAnzahl = () => 1; const m = window.V75UI.entwurfMarke; window.V75UI.entwurfMarke = () => '<span class=\"pe-geaendert\">Geändert</span>'; window.V7UI.planVerwalten(); window.V75UI.entwurfAnzahl = a; window.V75UI.entwurfMarke = m; }")
            s.wait_for_timeout(600)
            m = s.evaluate(MARKE)
            pruefe(f"{schema}: Marke «Geändert» ist eine Pille neben dem Titel", bool(m) and m["breit"] < 100 and m["hoch"] < 30 and "Planeinstellungen" in m["text"], str(m))
            zu = s.evaluate("() => getComputedStyle(document.getElementById('neu-daten')).display")
            pruefe(f"{schema}: «Neue Daten vom Update» liegt nicht über dem offenen Blatt", offen != "none" and zu == "none", f"{offen} {zu}")
            s.screenshot(path=str(BILDER / f"marke-{schema}.png"))
            ctx.close()
        br.close()
    srv.shutdown()
    pruefe("keine Konsolenfehler", not konsole, "; ".join(konsole[:4]))
    print(f"DURCHKLICK ERHOLUNG ZURUECK: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f[:500])
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
