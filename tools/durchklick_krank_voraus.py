"""Durchklick «Pause im Voraus bei Krankheit» (V9.99.139, krank-voraus-1.0): Chrome headless gegen demo.html, iPhone-Format dunkel und hell, feste Uhr, erfundene Daten.

Aufruf im Repository: python3 -I tools/durchklick_krank_voraus.py [Ordner für Bilder]
Ablauf: Check-in mit Fieber → Karte «Auch die nächsten Tage pausieren?» mit den geplanten Einheiten; «Nur heute» blendet sie für heute aus, der Plan bleibt; «Krank melden» leert die kommenden Tage;
am dritten Tag Check-in ohne Krankheitszeichen → «Wieder gesund?»; «Noch nicht» ändert nichts; «Wieder aktiv» rechnet den Plan neu (Training ist zurück, Krankheit festgehalten). Nur mit Halsweh keine
Karte. Mit einer gesperrten Einheit kommt die Rückfrage, «Zurück» ändert nichts. Knöpfe mindestens 44 px hoch, nichts ragt über den Rand, keine Konsolenfehler. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_krank_voraus")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

KARTE = """() => { const k = document.querySelector('#heute-plan .aa-krankfrage'); if (!k) return null; const r = k.getBoundingClientRect();
  return { text: k.innerText, breit: r.right <= innerWidth && k.scrollWidth <= k.clientWidth + 1, hoch: [...k.querySelectorAll('button')].map((b) => Math.round(b.getBoundingClientRect().height)) }; }"""
KOMMEND = """(ab) => { const V = window.V64, out = []; for (let i = 0; i < 7; i++) { const d = V.addDays(ab, i), w = (window.V64UI.kontextFuer(V.montag(d))); const t = (w.wPlan || w.w).tage.find((x) => x.date === d); out.push(t.einheiten.length); } return out; }"""
CHECKIN = """([d, krank]) => { const U = window.V5UI, L = U.Inbox.data.befinden || (U.Inbox.data.befinden = []); const i = L.findIndex((x) => x.date === d), e = { id: 'b-' + d, date: d, schlaf: 3, energie: 3, beine: 3, kopf: 3, motivation: 3, krank: krank, geaendert: d + 'T07:00:00Z' };
  if (i >= 0) L[i] = e; else L.push(e); document.dispatchEvent(new CustomEvent('meinplan')); window.V6H.zeichnen(); }"""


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

            def checkin(datum, krank):
                s.evaluate(CHECKIN, [datum, krank])
                s.wait_for_timeout(400)

            pruefe(f"{schema}: ohne Check-in keine Karte", s.evaluate(KARTE) is None)
            voll = s.evaluate(KOMMEND, "2026-12-08")
            pruefe(f"{schema}: in den nächsten Tagen steht Training", sum(voll[:3]) >= 2, str(voll))
            checkin("2026-12-07", ["Halsweh"])
            pruefe(f"{schema}: nur Halsweh: keine Karte", s.evaluate(KARTE) is None)
            checkin("2026-12-07", ["Fieber"])
            k = s.evaluate(KARTE)
            pruefe(f"{schema}: Fieber: Karte nennt die geplanten Einheiten ab morgen", bool(k) and "Auch die nächsten Tage pausieren?" in k["text"] and "Morgen: «" in k["text"] and "undefined" not in k["text"] and "NaN" not in k["text"], str(k))
            pruefe(f"{schema}: Karte passt auf den Bildschirm, Knöpfe mindestens 44 px", bool(k) and k["breit"] and min(k["hoch"]) >= 44, str(k))
            s.locator("#heute-plan .aa-krankfrage").scroll_into_view_if_needed()
            s.screenshot(path=str(BILDER / f"frage-{schema}.png"))
            s.locator('[data-aa="krankwarten"]').click()
            s.wait_for_timeout(400)
            pruefe(f"{schema}: «Nur heute»: Karte weg, der Plan bleibt, Status Aktiv", s.evaluate(KARTE) is None and s.evaluate(KOMMEND, "2026-12-08") == voll and s.evaluate("() => window.V75UI.statusJetzt().art") == "aktiv")
            tag("2026-12-08")
            s.evaluate("() => window.V6H.zeichnen()")
            s.wait_for_timeout(400)
            k = s.evaluate(KARTE)
            pruefe(f"{schema}: am nächsten Tag ohne Check-in fragt sie wieder", bool(k) and "pausieren" in k["text"], str(k))
            # gesperrte Einheit: Rückfrage, «Zurück» ändert nichts
            gesperrt = s.evaluate("""async () => { const V = window.V64, d = V.addDays('2026-12-08', 1); for (let i = 0; i < 5; i++) { const x = V.addDays(d, i), K = window.V64UI.kontextFuer(V.montag(x)), t = (K.wPlan || K.w).tage.find((y) => y.date === x);
              if (t.einheiten.length) { await window.V66UI.aendern(V.montag(x), { art: 'sperren', date: x }); return x; } } return null; }""")
            s.wait_for_timeout(500)
            s.evaluate("() => window.V6H.zeichnen()")
            s.wait_for_timeout(300)
            hatG = s.evaluate("() => (window.V66UI.gesperrteAb ? window.V66UI.gesperrteAb('2026-12-08').length : 0)")
            pruefe(f"{schema}: ein kommender Tag ist gesperrt", hatG > 0, str(gesperrt))
            s.locator('[data-aa="krankja"]').click()
            s.wait_for_selector("[data-pe-gz]", timeout=8000)
            s.locator("[data-pe-gz]").click()
            s.wait_for_timeout(500)
            pruefe(f"{schema}: Rückfrage «Gesperrte Einheiten», «Zurück»: Blatt zu, Status bleibt Aktiv, Karte bleibt", s.evaluate("() => window.V75UI.statusJetzt().art") == "aktiv" and s.locator("#v59-ov").is_hidden() and s.evaluate(KARTE) is not None)
            s.locator('[data-aa="krankja"]').click()
            s.wait_for_selector("[data-pe-ga]", timeout=8000)
            s.locator("[data-pe-ga]").click()
            s.wait_for_function("window.V75UI.statusJetzt().art === 'krank'", timeout=15000)
            s.wait_for_timeout(900)
            leer = s.evaluate(KOMMEND, "2026-12-08")
            pruefe(f"{schema}: «Krank melden»: die nächsten sieben Tage sind ohne Training, Karte weg", sum(leer) == 0 and s.evaluate(KARTE) is None, str(leer))
            s.screenshot(path=str(BILDER / f"krank-{schema}.png"))
            tag("2026-12-10")
            checkin("2026-12-10", ["Fieber"])
            pruefe(f"{schema}: krank gemeldet und weiter Fieber: keine Karte", s.evaluate(KARTE) is None)
            checkin("2026-12-10", None)
            k = s.evaluate(KARTE)
            pruefe(f"{schema}: beschwerdefreier Check-in: «Wieder gesund?»", bool(k) and "Wieder gesund?" in k["text"] and k["breit"] and min(k["hoch"]) >= 44, str(k))
            s.locator("#heute-plan .aa-krankfrage").scroll_into_view_if_needed()
            s.screenshot(path=str(BILDER / f"gesund-{schema}.png"))
            s.locator('[data-aa="krankwarten"]').click()
            s.wait_for_timeout(400)
            pruefe(f"{schema}: «Noch nicht»: bleibt krank gemeldet", s.evaluate("() => window.V75UI.statusJetzt().art") == "krank" and s.evaluate(KARTE) is None)
            tag("2026-12-11")
            checkin("2026-12-11", None)
            s.locator('[data-aa="krankja"]').click()
            s.wait_for_function("window.V75UI.statusJetzt().art === 'aktiv'", timeout=15000)
            s.wait_for_timeout(1200)
            z = s.evaluate(KOMMEND, "2026-12-11")
            e = s.evaluate("() => window.V75UI.einstellungen().krank")
            t = s.evaluate("() => { const t = document.getElementById('pe-toast'); return t && !t.hidden ? t.textContent : ''; }")
            pruefe(f"{schema}: «Wieder aktiv»: Training ist zurück, Krankheit 8.–10.12. festgehalten, Bestätigung sagt es", sum(z) > 0 and e == {"von": "2026-12-08", "bis": "2026-12-10"} and "Status: Aktiv" in t, f"{z} {e} {t}")
            m = s.evaluate("() => { const V = window.V64, o = []; for (let i = 0; i < 3; i++) { const d = V.addDays('2026-12-11', i), K = window.V64UI.kontextFuer(V.montag(d)), t = (K.wPlan || K.w).tage.find((x) => x.date === d); o.push([t.einheiten.reduce((n, e) => n + e.dauer, 0), t.einheiten.some((e) => window.V74.istHart(e) || e.sport === 'kraft')]); } return o; }")
            h = s.evaluate("() => (window.V64UI.kontextFuer('2026-12-07').w.hinweise || []).filter((x) => /Sanfter Einstieg nach der Krankheit/.test(x))")
            pruefe(f"{schema}: die ersten drei Tage höchstens 45, 45 und 60 min, nichts Hartes, die Woche sagt es einmal", all(x[0] <= g and not x[1] for x, g in zip(m, (45, 45, 60))) and sum(x[0] for x in m) > 0 and len(h) == 1 and "Fr höchstens 45 min" in h[0], f"{m} {h}")
            s.screenshot(path=str(BILDER / f"aktiv-{schema}.png"))
            if "--debug" in sys.argv:
                print(s.evaluate("() => { const V = window.V64, o = []; for (let i = 0; i < 10; i++) { const d = V.addDays('2026-12-11', i), K = window.V64UI.kontextFuer(V.montag(d)), t = (K.wPlan || K.w).tage.find((x) => x.date === d); o.push(d + ': ' + t.einheiten.map((e) => e.titel + ' ' + e.dauer).join(' + ')); } return o.join('\\n'); }"))
            ctx.close()
        br.close()
    srv.shutdown()
    pruefe("keine Konsolenfehler", not konsole, "; ".join(konsole[:4]))
    print(f"DURCHKLICK KRANK VORAUS: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f[:500])
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
