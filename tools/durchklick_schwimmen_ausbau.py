"""Durchklick-Test «Schwimmen ausbauen» (V9.99.126, schwimmeinheit-1.5, Etappe 7): Chrome headless gegen demo.html (iPhone-Format, erfundene Daten, dunkel und hell).

Aufruf im Repository: python3 -I tools/durchklick_schwimmen_ausbau.py [Ordner für Bilder]
Geprüft wird, was man sieht:
 1. Training planen → Schwimmen: die Stufe «VO2max» ist da (vier harte Einheiten), Grundlage hat die drei neuen Formen, Tempo die drei neuen.
 2. Jede der zehn neuen Einheiten (und der Schwimmkurs) lässt sich einplanen (Dauer-Blatt, Speichern) und als Einheit-Seite öffnen: Schritte mit Strecken, kein «undefined»/«NaN»,
    kein Querlauf; harte Einheiten zeigen Z5, Flossen-Einheiten nennen Flossen.
 3. Schwimmkurs: «Inhalt laut Kurs» und darunter der Vorschlag «falls kein Kurs ist» mit Schritten.
Fehler: Exit-Code 1 und Liste der Schritte."""
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_schwimmen_ausbau")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

# Vorlage → (Stufe im Planen-Blatt, Text, den die Einheit-Seite zeigen muss)
FORMEN = [
    ("schwimm_armkraft", "grundlage", r"Pull"), ("schwimm_armpower", "grundlage", r"Power"), ("schwimm_ausdauer", "grundlage", r"Atmung alle 3 Züge"),
    ("schwimm_tempo_atmung", "tempo", r"Atmung"), ("schwimm_tempo_flossen", "tempo", r"Flossen"), ("schwimm_tempo_int", "tempo", r"Tempo"),
    ("schwimm_hit", "vo2max", r"Schnell"), ("schwimm_hit_flossen", "vo2max", r"Flossen"), ("schwimm_kraft_power", "vo2max", r"Sprint"), ("schwimm_vo2_int", "vo2max", r"200"),
    ("schwimm_kurs", "grundlage", r"Inhalt laut Kurs"),
]
TAGE = """() => { const C = window.V5UI.C, V64 = window.V64, P = window.V64UI, heute = C.iso(C.today), out = [];
  for (let i = 2; i <= 27; i++) { const ds = V64.addDays(heute, i), K = P.kontextFuer(V64.montag(ds)), t = K && K.w.tage.find((x) => x.date === ds);
    if (t && !t.rennen && t.einheiten.length <= 1) out.push(ds); }
  return out; }"""
SUCHE = """([ds, id]) => { const C = window.V5UI.C, V64 = window.V64, P = window.V64UI, K = P.kontextFuer(V64.montag(ds)), t = K && K.w.tage.find((x) => x.date === ds);
  const e = t && t.einheiten.find((x) => x.id === id || x.vorlage === id); return e ? { uid: e.uid, titel: e.titel } : null; }"""
QUER = "() => document.documentElement.scrollWidth <= window.innerWidth + 1"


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
        for thema, schema in (("dunkel", "dark"), ("hell", "light")):
            ctx = br.new_context(viewport={"width": 393, "height": 852}, color_scheme=schema, service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", has_touch=True)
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

            def zu():
                s.evaluate("() => { if (window.V59 && window.V59.schliessen) window.V59.schliessen(); }")
                s.wait_for_timeout(250)

            t = f"[{thema}] "
            tage = s.evaluate(TAGE)
            pruefe(t + "freie Tage in den nächsten 4 Wochen für die Einheiten", len(tage) >= len(FORMEN), str(len(tage)))
            if len(tage) < len(FORMEN):
                continue

            # ---------- 1. Stufen ----------
            s.evaluate("(ds) => window.V66UI.hinzufuegen(ds)", tage[0])
            s.wait_for_timeout(300)
            s.locator("#v59-ov [data-mpsp='schwimm']").click()
            s.wait_for_timeout(300)
            stufen = s.evaluate("() => [...document.querySelectorAll('#v59-ov [data-mpst]')].map((b) => b.dataset.mpst)")
            pruefe(t + "Schwimmen: Stufen Grundlage, Tempo, VO2max und Test", all(k in stufen for k in ("grundlage", "tempo", "vo2max", "test")), str(stufen))
            if thema == "dunkel":
                s.screenshot(path=str(BILDER / "schwimmen-stufen.png"))
            for k, n_min in (("grundlage", 4), ("tempo", 6), ("vo2max", 4)):
                s.locator(f"#v59-ov [data-mpst='{k}']").click()
                s.wait_for_timeout(300)
                ids = s.evaluate("() => [...document.querySelectorAll('#v59-ov [data-mpv]')].map((b) => b.dataset.mpv)")
                pruefe(t + f"Stufe {k}: mindestens {n_min} Vorlagen", len(ids) >= n_min, str(ids))
                if k == "vo2max":
                    pruefe(t + "Stufe VO2max: genau die vier harten Einheiten", sorted(ids) == sorted(["schwimm_hit", "schwimm_hit_flossen", "schwimm_kraft_power", "schwimm_vo2_int"]), str(ids))
                    pruefe(t + "Stufe VO2max: Liste läuft nicht quer", s.evaluate("() => { const b = document.querySelector('#v59-ov'); return b.scrollWidth <= b.clientWidth + 1; }"))
                    if thema == "dunkel":
                        s.screenshot(path=str(BILDER / "schwimmen-vo2max.png"))
                s.locator("#v59-ov [data-mpz]").first.click()
                s.wait_for_timeout(250)
            zu()

            # ---------- 2. Einplanen und öffnen ----------
            for j, (vid, stufe, muss) in enumerate(FORMEN):
                ds = tage[j]
                s.evaluate("(ds) => window.V66UI.hinzufuegen(ds)", ds)
                s.wait_for_timeout(250)
                s.locator("#v59-ov [data-mpsp='schwimm']").click(); s.wait_for_timeout(200)
                s.locator(f"#v59-ov [data-mpst='{stufe}']").click(); s.wait_for_timeout(250)
                v = s.locator(f"#v59-ov [data-mpv='{vid}']")
                pruefe(t + f"{vid}: in der Liste «{stufe}»", v.count() == 1)
                if v.count() != 1:
                    zu(); continue
                v.click(); s.wait_for_timeout(300)
                pruefe(t + f"{vid}: Dauer-Blatt mit Dauer und TL", bool(s.locator("#v59-ov [data-mpk='dauer']").inner_text().strip()))
                if s.locator("#v59-ov [data-mpok]").count():
                    s.locator("#v59-ov [data-mpok]").click(); s.wait_for_timeout(500)
                zu()
                e = s.evaluate(SUCHE, [ds, vid])
                pruefe(t + f"{vid}: steht danach im Plan", e is not None, ds)
                if not e:
                    continue
                s.evaluate("([ds, uid]) => window.V66UI.einheit(ds, uid)", [ds, e["uid"]])
                try:
                    s.wait_for_selector("#v73-seite .v73-ab", timeout=8000)
                except Exception:
                    pass
                s.wait_for_timeout(400)
                ov = s.locator("#v73-seite").inner_text()
                pruefe(t + f"{vid}: Einheit-Seite zeigt «{muss}»", re.search(muss, ov, re.I) is not None, ov[:200].replace("\n", " | "))
                pruefe(t + f"{vid}: kein undefined, NaN oder null im Text", not re.search(r"undefined|NaN|\bnull\b", ov), ov[:200])
                pruefe(t + f"{vid}: kein Querlauf", s.evaluate("() => { const b = document.querySelector('#v73-seite .v73-scroll'); return b.scrollWidth <= b.clientWidth + 1; }") and s.evaluate(QUER))
                if vid == "schwimm_kurs":
                    sec = s.locator("[data-kurs-vorschlag]")
                    pruefe(t + "Schwimmkurs: Abschnitt «Vorschlag, falls kein Kurs ist» da", sec.count() == 1)
                    if sec.count():
                        n = sec.locator(".v73-s").count()
                        pruefe(t + "Schwimmkurs: der Vorschlag hat Schritte", n >= 3, str(n))
                        pruefe(t + "Schwimmkurs: «Inhalt laut Kurs» steht weiter da", "Inhalt laut Kurs" in ov)
                else:
                    n = s.locator("#v73-seite .v73-s").count()
                    pruefe(t + f"{vid}: Schritte sichtbar (mindestens 4)", n >= 4, str(n))
                if vid.endswith(("_hit", "_hit_flossen", "_kraft_power", "_vo2_int")):
                    pruefe(t + f"{vid}: Z5 oder VO2max sichtbar", re.search(r"Z5|VO2max|schnell", ov) is not None, ov[:200])
                if thema == "dunkel" and vid in ("schwimm_hit", "schwimm_tempo_flossen", "schwimm_kurs"):
                    s.screenshot(path=str(BILDER / f"{vid}.png"))
                s.evaluate("() => { const z = document.querySelector('#v73-seite .v73-zurueck'); if (z) z.click(); }")
                s.wait_for_timeout(300)
                zu()
            ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
