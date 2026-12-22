"""Durchklick «Aktivitäten draussen mit Intensität» (V9.99.129, aktivitaet-intensitaet-1.0): Chrome gegen demo.html, iPhone-Format 393 und 360 px, dunkel und hell, erfundene Daten

Aufruf im Repository: python3 -I tools/durchklick_draussen_intensitaet.py [Ordner für Bilder]
 1. «Training planen» → Skitour, Langlauf, Traillauf: fünf Intensitäten; Wandern: drei. Nichts läuft über, Tippfläche mindestens 44 px, kein Text abgeschnitten.
 2. Dauerblatt: Profil mit Blöcken, Regler ändert Blöcke und Dauer, «Intensität» antippen führt zurück und behält Dauer, Uhrzeit und Notiz.
 3. Planen: die Woche hat danach nicht mehr harte Einheiten an Land als vorher; am Vortag und am Tag danach nichts Hartes an Land; Einheit-Seite zeigt Profil, Ablauf und Hinweise.
 4. Ändern auf Grundlage und Entfernen gehen; kein Fehler auf der Konsole.
Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_draussen_intensitaet")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)

LAYOUT = """() => { const o = document.querySelector('#v59-ov'), W = innerWidth; return { quer: document.documentElement.scrollWidth <= W + 1,
  zeilen: [...o.querySelectorAll('[data-akst],[data-akzonew]')].map((b) => { const r = b.getBoundingClientRect(); return { id: b.dataset.akst || 'wahl', h: r.height, rechts: r.right <= W + 0.5,
    ab: [...b.querySelectorAll('b, small, .zmarke')].some((x) => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).overflow === 'hidden') }; }) }; }"""
HARTLAND = """(ds) => { const mo = window.V64.montag(ds), K = window.V64UI.kontextFuer(mo), V = window.V66;
  return K.w.tage.map((t) => ({ date: t.date, hart: t.einheiten.filter((e) => ['rad', 'lauf'].includes(e.sport) && V.hart(e)).length, drau: t.einheiten.filter((e) => e.art === 'draussen').map((e) => e.titel), n: t.einheiten.length })); }"""


def main():
    fehler, schritte, konsole = [], [], []

    def pruefe(name, ok, info=""):
        schritte.append(name)
        if not ok:
            fehler.append(f"{name} {info}".strip())

    srv = socketserver.TCPServer(("127.0.0.1", 0), _dk.Still)
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"], headless=True)
        for breite, thema in ((393, "dark"), (360, "dark"), (393, "light")):
            ctx = br.new_context(viewport={"width": breite, "height": 852}, device_scale_factor=2, color_scheme=thema, service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", has_touch=True)
            s = ctx.new_page()
            s.on("pageerror", lambda e: konsole.append(str(e)))

            def fremd(route):
                u = route.request.url
                if u.endswith("maplibre-gl.js"):
                    route.fulfill(status=200, content_type="application/javascript", body=_dk.ATTRAPPE)
                elif u.endswith("maplibre-gl.css"):
                    route.fulfill(status=200, content_type="text/css", body="")
                else:
                    route.abort()

            s.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
            s.goto(f"http://127.0.0.1:{port}/demo.html")
            s.wait_for_selector("#map canvas", state="attached", timeout=15000)
            s.wait_for_timeout(600)
            if thema == "light":
                s.evaluate("() => document.documentElement.setAttribute('data-theme','light')")
            wo = f"{breite} {thema}"
            bild = lambda n: s.screenshot(path=str(BILDER / f"{breite}-{thema}-{n}.png"))
            # Mittwoch der nächsten Woche
            ds = s.evaluate("() => window.V64.addDays(window.V64.montag(window.V5UI.C.iso(window.V5UI.C.today)), 9)")
            vor = s.evaluate(HARTLAND, ds)
            for art, soll in (("skitour", 5), ("langlauf", 5), ("trail", 5), ("wandern", 3)):
                s.evaluate("(d) => window.V66UI.hinzufuegen(d)", ds)
                s.wait_for_selector(f"#v59-ov [data-akneu='{art}']", timeout=8000)
                s.locator(f"#v59-ov [data-akneu='{art}']").click()
                s.wait_for_selector("#v59-ov [data-akst]", timeout=8000)
                L = s.evaluate(LAYOUT)
                pruefe(f"{wo} {art}: {soll} Intensitäten", len(L["zeilen"]) == soll, str(len(L["zeilen"])))
                pruefe(f"{wo} {art}: Zeilen ohne Überlauf", L["quer"] and all(z["rechts"] and not z["ab"] and z["h"] >= 44 for z in L["zeilen"]), str(L))
                bild(f"{art}-stufen")
                for z in [x["id"] for x in L["zeilen"]]:
                    s.locator(f"#v59-ov [data-akst='{z}']").click()
                    s.wait_for_selector("#v59-ov [data-akdauer]", timeout=8000)
                    L2 = s.evaluate(LAYOUT)
                    n = s.locator("#v59-ov [data-akprof] rect").count()
                    pruefe(f"{wo} {art} {z}: Profil", n >= (5 if z in ("z3", "z4", "z5") else 1), str(n))
                    pruefe(f"{wo} {art} {z}: Dauerblatt ohne Überlauf", L2["quer"] and all(x["rechts"] and not x["ab"] for x in L2["zeilen"]), str(L2))
                    t = s.locator("#v59-ov").inner_text()
                    pruefe(f"{wo} {art} {z}: keine kaputten Werte", not any(x in t for x in ("undefined", "NaN", "null", "[object")), t[:200])
                    if art == "skitour":
                        bild(f"skitour-{z}")
                    s.locator("#v59-ov [data-akz]").click()
                    s.wait_for_selector("#v59-ov [data-akst]", timeout=8000)
            # Regler und Rückweg
            s.evaluate("(d) => window.V77UI.blatt(d, 'skitour')", ds)
            s.locator("#v59-ov [data-akst='z3']").click()
            b0 = s.locator("#v59-ov [data-akk='bl']").inner_text()
            s.evaluate("() => { const x = document.querySelector('#v59-ov [data-akdauer]'); x.value = 180; x.dispatchEvent(new Event('input')); }")
            b1 = s.locator("#v59-ov [data-akk='bl']").inner_text()
            pruefe(f"{wo}: Regler ändert die Blöcke", b0 == "3 × 12 min" and b1 == "4 × 12 min", f"{b0} {b1}")
            s.locator("#v59-ov [data-aknotiz]").fill("Testnotiz")
            s.locator("#v59-ov [data-akzeit]").fill("08:30")
            s.locator("#v59-ov [data-akzonew]").click()
            s.locator("#v59-ov [data-akst='z4']").click()
            pruefe(f"{wo}: Dauer, Uhrzeit und Notiz bleiben beim Wechsel der Intensität", s.locator("#v59-ov [data-aknotiz]").input_value() == "Testnotiz" and s.locator("#v59-ov [data-akzeit]").input_value() == "08:30" and s.locator("#v59-ov [data-akdauer]").input_value() == "180")
            pruefe(f"{wo}: Sicherheitshinweis Skitour", "Lawinenlage" in s.locator("#v59-ov [data-akablauf]").inner_text())
            s.evaluate("() => { const x = document.querySelector('#v59-ov [data-akdauer]'); x.value = 90; x.dispatchEvent(new Event('input')); }")
            s.locator("#v59-ov [data-akok]").click()
            s.wait_for_timeout(700)
            nach = s.evaluate(HARTLAND, ds)
            i = next(k for k, t in enumerate(nach) if t["date"] == ds)
            pruefe(f"{wo}: Skitour Schwelle ist eingeplant", nach[i]["drau"] == ["Skitour Schwelle"], str(nach[i]))
            pruefe(f"{wo}: nicht mehr harte Tage als vorher", sum(t["hart"] for t in nach) + 1 <= max(1, sum(t["hart"] for t in vor)), f"vorher {[t['hart'] for t in vor]} nachher {[t['hart'] for t in nach]}")
            pruefe(f"{wo}: Vortag, Tag und Folgetag ohne harte Einheit an Land", all(nach[k]["hart"] == 0 for k in (i - 1, i, i + 1) if 0 <= k < 7), str([t["hart"] for t in nach]))
            s.evaluate("(d) => { const K = window.V64UI.kontextFuer(window.V64.montag(d)), e = K.w.tage.find((x) => x.date === d).einheiten.find((x) => x.art === 'draussen'); window.V73UI.plan(d, e.uid, {}); return e.uid; }", ds)
            s.wait_for_timeout(700)
            t = s.locator("body").inner_text()
            pruefe(f"{wo}: Einheit-Seite mit Ablauf und Runden-Taste", "Skitour Schwelle" in t and "ABLAUF" in t.upper() and "Runden-Taste" in t and "Lawinenlage" in t, t[:300])
            s.screenshot(path=str(BILDER / f"{breite}-{thema}-einheit.png"))
            s.evaluate("() => { const h = [...document.querySelectorAll('h3.abschnitt')].find((x) => x.textContent === 'Ablauf'); if (h) h.scrollIntoView(); }")
            s.wait_for_timeout(300)
            s.screenshot(path=str(BILDER / f"{breite}-{thema}-einheit2.png"))
            pruefe(f"{wo}: Einheit-Seite ohne Querlauf", s.evaluate("() => document.documentElement.scrollWidth <= innerWidth + 1"))
            # Ändern auf Grundlage, dann entfernen
            s.evaluate("(d) => window.V77UI.blatt(d)", ds)
            s.wait_for_selector("#v59-ov [data-akzonew]", timeout=8000)
            s.locator("#v59-ov [data-akzonew]").click()
            s.locator("#v59-ov [data-akst='z2']").click()
            s.locator("#v59-ov [data-akok]").click()
            s.wait_for_timeout(600)
            n2 = s.evaluate(HARTLAND, ds)
            pruefe(f"{wo}: auf Grundlage geändert", n2[i]["drau"] == ["Skitour Z2"], str(n2[i]))
            s.evaluate("(d) => window.V77UI.blatt(d)", ds)
            s.locator("#v59-ov [data-akweg]").click()
            s.wait_for_timeout(600)
            n3 = s.evaluate(HARTLAND, ds)
            pruefe(f"{wo}: entfernt", n3[i]["drau"] == [], str(n3[i]))
            ctx.close()
        br.close()
    srv.shutdown()
    pruefe("keine Fehler auf der Konsole", not konsole, "; ".join(konsole[:3]))
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    print("DURCHKLICK DRAUSSEN MIT INTENSITÄT:", "bestanden" if not fehler else "NICHT BESTANDEN")
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
