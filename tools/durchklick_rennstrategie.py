"""Durchklick-Test «Rennstrategie» (V9.99.113, rennstrategie-1.0): Chrome headless gegen demo.html (iPhone-Format, dunkel und hell, erfundene Demo-Daten).

Aufruf im Repository: python3 -I tools/durchklick_rennstrategie.py [Ordner für Bilder]
Geprüft wird: Triathlon (Halbdistanz) eintragen → Blatt des Rennens zeigt die Zeile «Rennstrategie» mit Rad-Watt und Lauf-Pace → Blatt «Rennstrategie» mit Urteil, fünf Teilstrecken
(Schwimmen, zwei Wechsel, Rad, Laufen), Abschnitten Schwimmen, Rad, Laufen und Verpflegung (g/h, Vortage), ohne CSS die Meldung «CSS fehlt» statt einer erfundenen Zeit; «‹» führt zurück zum
Rennen; Laufrennen (Zielpace, Urteil) und MTB (nur Verpflegung); nichts läuft über den Rand, kein NaN oder undefined, Kontrast der kleinen Texte, helle Ansicht. Fehler: Exit-Code 1."""
import datetime as dt
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_rennstrategie")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG
KEIN_MUELL = re.compile(r"NaN|undefined|Infinity|\[object")
KONTRAST = """() => { const lum = (c) => { const m = c.match(/[\\d.]+/g).map(Number).slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]; };
  const grund = (e) => { for (let x = e; x; x = x.parentElement) { const c = getComputedStyle(x).backgroundColor; if (c && !/rgba\\(0, 0, 0, 0\\)|transparent/.test(c)) return c; } return 'rgb(0, 0, 0)'; };
  return [...document.querySelectorAll('.rs-blatt .rs-t small, .rs-blatt .vp-gross span, .rs-blatt .vp-z b, .rs-blatt .rn-kachel small')].map((e) => { const a = lum(getComputedStyle(e).color), b = lum(grund(e)); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); }); }"""


def main():
    fehler, schritte = [], []

    def pruefe(name, ok, info=""):
        schritte.append(name)
        print(("ok     " if ok else "FEHLER ") + name + ("" if ok else f" {info}"))
        if not ok:
            fehler.append(f"{name} {info}".strip())

    srv = socketserver.TCPServer(("127.0.0.1", 0), Still)
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    konsole = []
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"], headless=True)

        def seite(schema):
            ctx = br.new_context(viewport={"width": 390, "height": 844}, color_scheme=schema, service_workers="block", timezone_id="Europe/Zurich", locale="de-CH")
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
            s.wait_for_timeout(800)
            s.evaluate("location.hash = '#plan-rennen'")
            s.wait_for_selector("#pl-rennen .pl-rk", timeout=8000)
            return s

        def neues_rennen(s, sport, name, tage, ziel_h, felder, klasse=None):
            weiter = lambda: (s.locator("[data-rn-weiter]").click(), s.wait_for_timeout(150))
            s.locator("[data-rn-neu]").click()
            s.wait_for_selector("input[name=rn-sport]", state="attached", timeout=8000)
            s.locator(f"input[name=rn-sport][value={sport}]").check(force=True)
            if klasse:
                s.wait_for_selector("[data-rf-klasse]", timeout=5000)
                s.select_option("[data-rf-klasse]", klasse)
                s.wait_for_timeout(200)
            for k, v in felder.items():
                s.fill(f"[data-rf={k}]", v)
            weiter(); weiter()
            s.fill("[data-rn-name]", name); s.fill("[data-rn-short]", name[:12]); weiter()
            s.fill("[data-rn-date]", (dt.date.today() + dt.timedelta(days=tage)).isoformat()); weiter()
            if ziel_h:
                s.fill("[data-rz=h]", ziel_h[0]); s.fill("[data-rz=m]", ziel_h[1])
            s.wait_for_timeout(200)
            s.locator("[data-peok]").click()
            s.wait_for_selector("input[name=rn-sport]", state="detached", timeout=8000)
            s.wait_for_timeout(400)

        def detail_oeffnen(s, name):
            s.locator("#pl-rennen .pl-rk", has_text=name).locator("[data-rn-edit]").first.click()
            s.wait_for_timeout(600)

        def blatt_text(s):
            return s.locator("#v59-ov").inner_text()

        def zu(s):
            s.evaluate("window.V59.schliessen()")
            s.wait_for_timeout(250)

        def ueberlauf(s):
            return s.evaluate("() => { const o = document.querySelector('#v59-ov'); return o.scrollWidth > o.clientWidth + 1; }")

        def zum_abschnitt(s, anfang):
            s.evaluate("(a) => { const h = [...document.querySelectorAll('.rs-blatt h3.abschnitt')].find((x) => x.textContent.trim().toLowerCase().startsWith(a)); if (h) h.scrollIntoView({block: 'start'}); }", anfang)
            s.wait_for_timeout(250)

        # ---------------------------------------------------------------- dunkel
        s = seite("dark")
        neues_rennen(s, "triathlon", "Testtriathlon Halb", 120, ("5", "0"), {"rad_hm": "300"}, "halb")
        detail_oeffnen(s, "Testtriathlon Halb")
        pruefe("Rennen-Blatt: Zeile «Rennstrategie» mit Rad-Watt und Lauf-Pace", s.locator("[data-rn-strategie]").count() == 1 and re.search(r"Rad \d+ W · Lauf \d:\d\d/km", s.locator("[data-rn-strategie]").inner_text()) is not None,
               s.locator("[data-rn-strategie]").inner_text() if s.locator("[data-rn-strategie]").count() else "fehlt")
        s.screenshot(path=str(BILDER / "rennen-zeile.png"))
        s.locator("[data-rn-strategie]").click()
        s.wait_for_selector(".rs-blatt", timeout=5000)
        t = blatt_text(s)
        pruefe("Blatt «Rennstrategie» mit Rennname und Klasse", s.locator("#v59-ov-h").inner_text().strip() == "Rennstrategie" and "Testtriathlon Halb · Halbdistanz" in t, t[:120])
        pruefe("fünf Teilstrecken: Schwimmen, Wechsel 1, Rad, Wechsel 2, Laufen", s.locator(".rs-teile li").count() == 5 and [x.strip() for x in s.locator(".rs-teile li .rs-t b").all_inner_texts()] == ["Schwimmen", "Wechsel 1", "Rad", "Wechsel 2", "Laufen"])
        pruefe("Demo ohne CSS-Test: «CSS fehlt», keine erfundene Gesamtzeit", "CSS fehlt" in t and "unvollständig" in t and s.locator(".rn-kachel small", has_text="Prognose").count() == 0)
        h3 = [x.strip().lower() for x in s.locator(".rs-blatt h3.abschnitt").all_inner_texts()]
        pruefe("Abschnitte Teilstrecken, Schwimmen, Rad, Laufen, Verpflegung", h3 == ["teilstrecken", "schwimmen", "rad", "laufen", "verpflegung"], str(h3))
        pruefe("Rad zeigt Watt, Spanne, km/h und Puls-Deckel; Laufen Pace und Puls", re.search(r"\d+ W\s+\d+–\d+ W · ≈ [\d,]+ km/h · Puls unter \d+", t) is not None and re.search(r"\d:\d\d/km\s+\d:\d\d–\d:\d\d/km · Puls unter \d+", t) is not None)
        pruefe("Verpflegung: Vortage in g/kg, Rad und Laufen in g/h, Trinken nach Durst", "8–12 g Kohlenhydrate pro kg" in t and len(re.findall(r"\d+ g Kohlenhydrate pro Stunde", t)) == 2 and "nach Durst" in t)
        pruefe("kein NaN, undefined, Infinity", KEIN_MUELL.search(t) is None, KEIN_MUELL.search(t).group(0) if KEIN_MUELL.search(t) else "")
        pruefe("nichts läuft über den Rand", not ueberlauf(s))
        k = s.evaluate(KONTRAST)
        pruefe("Kontrast der kleinen Texte mindestens 4,5 : 1 (dunkel)", len(k) >= 8 and min(k) >= 4.5, f"min {min(k):.2f}" if k else "keine Texte")
        for i, a in enumerate(("teilstrecken", "rad", "verpflegung")):
            zum_abschnitt(s, a)
            s.screenshot(path=str(BILDER / f"strategie-dunkel-{i + 1}.png"))
        s.locator(".blatt-fuss [data-pe-z]").first.click()
        s.wait_for_timeout(500)
        pruefe("«‹» führt zurück zum Rennen", s.locator("#v59-ov-h").inner_text().strip() == "Testtriathlon Halb" and s.locator("[data-rn-strategie]").count() == 1)
        zu(s)

        # Laufrennen: Zielpace und Urteil
        neues_rennen(s, "lauf", "Testmarathon", 200, ("3", "30"), {"km": "42,2"})
        detail_oeffnen(s, "Testmarathon")
        z = s.locator("[data-rn-strategie]")
        pruefe("Laufrennen: Zeile mit Pace", z.count() == 1 and re.search(r"Lauf \d:\d\d/km", z.inner_text()) is not None, z.inner_text() if z.count() else "fehlt")
        z.click(); s.wait_for_selector(".rs-blatt", timeout=5000)
        t = blatt_text(s)
        pruefe("Laufrennen: Urteil mit Zielpace gegen LT1 und LT2, Verpflegung", s.locator(".rs-urteil").count() == 1 and "Zielpace" in t and "VERPFLEGUNG" in t.upper() and s.locator(".rs-teile").count() == 0, t[:200])
        pruefe("Laufrennen: nichts über den Rand, kein NaN", not ueberlauf(s) and KEIN_MUELL.search(t) is None)
        s.screenshot(path=str(BILDER / "strategie-lauf.png"))
        zu(s)

        # MTB: nur Verpflegung
        neues_rennen(s, "mtb", "Testmarathon Bike", 150, ("4", "30"), {"km": "60", "hm": "1800"})
        detail_oeffnen(s, "Testmarathon Bike")
        z = s.locator("[data-rn-strategie]")
        pruefe("MTB: Zeile nennt die Verpflegung", z.count() == 1 and "Verpflegung" in z.inner_text(), z.inner_text() if z.count() else "fehlt")
        z.click(); s.wait_for_selector(".rs-blatt", timeout=5000)
        t = blatt_text(s)
        pruefe("MTB: nur Verpflegung, keine Watt und keine Pace", "nur die Verpflegung" in t and "g Kohlenhydrate pro Stunde" in t and not re.search(r"\d+ W\b", t) and "/km" not in t, t[:200])
        zu(s)
        s.locator("#pl-rennen [data-rn-edit]", has_text="Strecke und Zielzeit eintragen").first.click()
        s.wait_for_selector("input[name=rn-sport]", state="attached", timeout=8000)
        pruefe("Rennen ohne Sportart (aus den Daten): öffnet gleich das Eintragen, keine Zeile «Rennstrategie»", s.locator("[data-rn-strategie]").count() == 0)
        zu(s)

        # ---------------------------------------------------------------- hell
        s2 = seite("light")
        neues_rennen(s2, "triathlon", "Testtriathlon Halb", 120, ("5", "0"), {"rad_hm": "300"}, "halb")
        detail_oeffnen(s2, "Testtriathlon Halb")
        s2.locator("[data-rn-strategie]").click(); s2.wait_for_selector(".rs-blatt", timeout=5000)
        k = s2.evaluate(KONTRAST)
        pruefe("Kontrast der kleinen Texte mindestens 4,5 : 1 (hell)", len(k) >= 8 and min(k) >= 4.5, f"min {min(k):.2f}" if k else "keine Texte")
        pruefe("hell: nichts über den Rand", not ueberlauf(s2))
        s2.screenshot(path=str(BILDER / "strategie-hell-1.png"))
        zum_abschnitt(s2, "verpflegung"); s2.screenshot(path=str(BILDER / "strategie-hell-2.png"))
        br.close()

    pruefe("keine Konsolenfehler", not konsole, "; ".join(konsole[:3]))
    print(f"\n{len(schritte)} Schritte, {len(fehler)} Fehler. Bilder: {BILDER}")
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
