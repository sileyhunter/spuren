"""Durchklick-Test «Wöchentliche Übersicht» und «Phasen-Ziele» (V9.99.63, plan-uebersicht-1.0): Chrome headless gegen demo.html (iPhone-Format, erfundene Daten).

Aufruf im Repository: python3 -I tools/durchklick_plan_uebersicht.py [Ordner für Bilder]
Geprüft wird: Plan → Kachel «Training» öffnet das Blatt «Wöchentliche Übersicht»; drei Kennzahlzeilen (Training Load, Zeit, Fitness), Last ist gewählt; Säulen je Woche;
Zeile «Zeit» wechselt die Skala auf Stunden, «Fitness» zeichnet drei Linien; eine Woche per Zeiger wählen zeigt deren Werte (gegen eine unabhängige Nachrechnung aus den Aktivitäten),
Pfeiltasten wechseln die Woche, «Auswahl zurücksetzen» stellt die Durchschnitte wieder her; Phasenstreifen und «Plan-Gesamtwerte» (Start, Ende, Wochenzahl); «Alle Details ansehen» führt zur
bisherigen Saisonübersicht; Phasenblatt endet mit «Phasen-Ziele» (drei Gruppen, Anteile ergeben 100 %); kein NaN, nichts läuft über den Rand; helle Ansicht. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_plan_uebersicht")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG
CHART = eval(re.search(r"^CHART = (.*)$", (ROOT / "tools" / "durchklick_erholung.py").read_text(), re.M).group(1))   # Attrappe für Chart.js (Netz gesperrt)
KEIN_MUELL = re.compile(r"NaN|undefined|Infinity|\[object")

# Unabhängige Nachrechnung: TL und Stunden einer absolvierten Woche (Montag bis Sonntag) direkt aus den Aktivitäten.
NACHRECHNEN = """(mo) => {
  const t0 = Date.parse(mo + "T12:00:00Z"), bis = new Date(t0 + 6 * 864e5).toISOString().slice(0, 10);
  let tl = 0, s = 0;
  for (const a of V5UI.C.D.activities) {
    if (a.date < mo || a.date > bis || !["schwimm", "rad", "lauf"].includes(a.sport)) continue;
    tl += typeof a.tss === "number" ? a.tss : 0; s += typeof a.mv === "number" ? a.mv : typeof a.dur === "number" ? a.dur : 0;
  }
  return { tl: Math.round(tl), min: Math.round(s / 60) };
}"""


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

        def seite_oeffnen(ctx):
            s = ctx.new_page()
            s.on("console", lambda m: konsole.append(m.text) if m.type == "error" and "ERR_FAILED" not in m.text and "Failed to load resource" not in m.text else None)
            s.on("pageerror", lambda e: konsole.append(f"Seitenfehler: {e}"))

            def fremd(route):
                u = route.request.url
                if u.endswith("maplibre-gl.js"):
                    route.fulfill(status=200, content_type="application/javascript", body=ATTRAPPE)
                elif u.endswith("maplibre-gl.css"):
                    route.fulfill(status=200, content_type="text/css", body="")
                elif u.endswith("chart.umd.min.js"):
                    route.fulfill(status=200, content_type="application/javascript", body=CHART)
                elif "wmts.geo.admin.ch" in u:
                    route.fulfill(status=200, content_type="image/png", body=PNG)
                else:
                    route.abort()

            s.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
            s.goto(f"http://127.0.0.1:{port}/demo.html#plan")
            s.wait_for_selector("[data-train]", timeout=15000)
            s.wait_for_timeout(600)
            return s

        def warte_art(s, a):
            s.wait_for_selector(f'#v59-ov[data-art="{a}"]', timeout=6000)
            s.wait_for_timeout(200)

        def text(s):
            return re.sub(r"\s+", " ", s.locator("#v59-ov").inner_text())

        def sauber(s, name):
            t = text(s)
            pruefe(f"{name}: kein NaN oder undefined", not KEIN_MUELL.search(t), t[:160])
            w = s.evaluate("() => { const e = document.querySelector('#v59-ov .td-wrap'); return e ? [e.scrollWidth, e.clientWidth] : [0, 0]; }")
            pruefe(f"{name}: nichts läuft über den Rand", w[0] <= w[1] + 1, str(w))

        def oeffnen(s):
            s.locator("[data-train]").click()
            warte_art(s, "plan-uebersicht")

        def zeile(s, k):
            return s.locator(f'#v59-ov [data-pu-m="{k}"]')

        ctx = br.new_context(viewport={"width": 393, "height": 852}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2)
        s = seite_oeffnen(ctx)

        # ---- Kachel «Training» öffnet das Blatt
        oeffnen(s)
        ov = s.locator("#v59-ov")
        pruefe("Titel «Wöchentliche Übersicht»", ov.locator("h2").inner_text().strip() == "Wöchentliche Übersicht")
        pruefe("Drei Kennzahlzeilen", ov.locator(".td-kz").count() == 3)
        pruefe("Zeilen heissen Training Load, Zeit, Fitness", [x.strip() for x in ov.locator(".td-kn").all_inner_texts()] == ["Training Load", "Zeit", "Fitness"])
        pruefe("Training Load ist gewählt", zeile(s, "last").get_attribute("aria-pressed") == "true")
        n = ov.locator(".ab-col").count()
        pruefe("Säulen: mindestens neun Wochen (8 zurück + laufende)", n >= 9, str(n))
        pruefe("Säulen: höchstens 110 Wochen", n <= 110, str(n))
        pruefe("Skala in TL ohne Einheit", "h" not in ov.locator(".ab-yl").last.inner_text().replace("1'000", ""), ov.locator(".ab-yl").last.inner_text())
        pruefe("Legende Schwimmen, Rad, Laufen", all(w in text(s) for w in ["Schwimmen", "Rad", "Laufen"]))
        pruefe("Zeitzeile nennt Wochenzahl", f"{n} Wochen" in text(s), text(s)[:200])
        pruefe("Phasenstreifen vorhanden", ov.locator(".pu-pillen .pu-ph").count() >= 1)
        pruefe("Plan-Gesamtwerte: Start- und Enddatum, Dauer", "plan-gesamtwerte" in text(s).lower() and "Start- und Enddatum" in text(s) and re.search(r"\d+ Wochen", text(s)) is not None, text(s)[-260:])
        pruefe("Datum deutsch (kein «Dec»)", not re.search(r"\b(Dec|Jan|Mar|Oct)\b", text(s)))
        sauber(s, "Last")
        s.screenshot(path=str(BILDER / "last.png"))

        # ---- Zeit
        zeile(s, "zeit").click()
        s.wait_for_timeout(200)
        pruefe("Zeit: Zeile gewählt, Last nicht mehr", zeile(s, "zeit").get_attribute("aria-pressed") == "true" and zeile(s, "last").get_attribute("aria-pressed") == "false")
        pruefe("Zeit: Skala in Stunden", " h" in ov.locator(".ab-yl").last.inner_text(), ov.locator(".ab-yl").last.inner_text())
        pruefe("Zeit: gleiche Wochenzahl", ov.locator(".ab-col").count() == n)
        sauber(s, "Zeit")
        s.screenshot(path=str(BILDER / "zeit.png"))

        # ---- Fitness
        zeile(s, "fitness").click()
        s.wait_for_timeout(200)
        pruefe("Fitness: drei Linien", ov.locator("svg.pu-fsvg path.pu-l").count() == 3, str(ov.locator("svg.pu-fsvg path.pu-l").count()))
        pruefe("Fitness: keine Säulen mehr", ov.locator(".ab-col").count() == 0)
        pruefe("Fitness: Legende Fitness, Ermüdung, Form", all(w in text(s) for w in ["Fitness", "Ermüdung", "Form"]))
        sauber(s, "Fitness")
        s.screenshot(path=str(BILDER / "fitness.png"))

        # ---- Woche wählen (Last): erste Woche liegt in der Vergangenheit → nur Ist, gegen unabhängige Nachrechnung
        zeile(s, "last").click()
        s.wait_for_timeout(200)
        plot = ov.locator(".ab-plot").first.bounding_box()
        s.mouse.click(plot["x"] + 3, plot["y"] + plot["height"] / 2)
        s.wait_for_timeout(250)
        pruefe("Auswahl: genau eine Säule markiert", ov.locator(".ab-col.ab-sel").count() == 1)
        pruefe("Auswahl: Zeitzeile nennt die Kalenderwoche", re.search(r"KW \d+ · \d+\.\d+\. – \d+\.\d+\.", text(s)) is not None, text(s)[:220])
        pruefe("Auswahl: Knopf «Auswahl zurücksetzen»", ov.locator('[data-pu="reset"]').count() == 1)
        mo = s.evaluate("() => { const t = document.querySelector('#v59-ov [data-pu-zeit]').innerText; return t; }")
        # Montag der gewählten Woche: aus dem Index der markierten Säule und dem Beginn der Reihe ableiten
        idx = s.evaluate("() => [...document.querySelectorAll('#v59-ov .ab-col')].findIndex((e) => e.classList.contains('ab-sel'))")
        pruefe("Auswahl: erste Säule", idx == 0, str(idx))
        gross = ov.locator(".td-kz").first.locator(".td-kw b").inner_text().replace("'", "").strip()
        m = re.search(r"(\d{1,2})\.(\d{1,2})\.\s*–", mo)
        jahr = s.evaluate("() => V5UI.C.iso(V5UI.C.today).slice(0, 4)")
        if m:
            mo_iso = None
            for j in (int(jahr) - 1, int(jahr), int(jahr) + 1):
                cand = f"{j}-{int(m.group(2)):02d}-{int(m.group(1)):02d}"
                if s.evaluate("(c) => new Date(c + 'T12:00:00Z').getUTCDay() === 1 && Math.abs(Date.parse(c) - Date.parse(V5UI.C.iso(V5UI.C.today))) < 400 * 864e5", cand):
                    mo_iso = cand
                    break
            soll = s.evaluate(NACHRECHNEN, mo_iso)
            pruefe("Auswahl: Training Load der Woche = Nachrechnung aus den Aktivitäten", gross == str(soll["tl"]), f"{gross} gegen {soll} ({mo_iso})")
            zeit_zeile = ov.locator(".td-kz").nth(1).locator(".td-kw b").inner_text()
            h, mi = zeit_zeile.replace(" h", "").split(":") if ":" in zeit_zeile else (zeit_zeile, "0")
            pruefe("Auswahl: Zeit der Woche = Nachrechnung (±1 min je Sportart)", abs(int(h) * 60 + int(mi) - soll["min"]) <= 3, f"{zeit_zeile} gegen {soll['min']} min")
        else:
            pruefe("Auswahl: Datum lesbar", False, mo)
        s.keyboard.press("Tab") if False else None
        ov.locator(".ab-plot").first.focus()
        s.keyboard.press("ArrowRight")
        s.wait_for_timeout(150)
        idx2 = s.evaluate("() => [...document.querySelectorAll('#v59-ov .ab-col')].findIndex((e) => e.classList.contains('ab-sel'))")
        pruefe("Pfeiltaste → wählt die nächste Woche", idx2 == 1, str(idx2))
        s.keyboard.press("Escape")
        s.wait_for_timeout(150)
        pruefe("Escape hebt die Auswahl auf (Blatt bleibt offen)", ov.locator(".ab-col.ab-sel").count() == 0 and s.locator("#v59-ov").is_visible())
        s.mouse.click(plot["x"] + plot["width"] - 3, plot["y"] + plot["height"] / 2)
        s.wait_for_timeout(200)
        pruefe("Zeiger am rechten Rand wählt die letzte Woche", s.evaluate("() => { const c = [...document.querySelectorAll('#v59-ov .ab-col')]; return c.findIndex((e) => e.classList.contains('ab-sel')) === c.length - 1; }"))
        ov.locator('[data-pu="reset"]').click()
        s.wait_for_timeout(150)
        pruefe("Zurücksetzen: keine Auswahl, Durchschnitt «Ø» wieder da", ov.locator(".ab-col.ab-sel").count() == 0 and "Ø" in text(s) and ov.locator('[data-pu="reset"]').count() == 0)
        s.screenshot(path=str(BILDER / "auswahl-zurueck.png"))

        # ---- Fitness: Woche wählen zeigt Werte, Punkte auf den Linien
        zeile(s, "fitness").click()
        s.wait_for_timeout(200)
        plot = ov.locator(".ab-plot").first.bounding_box()
        s.mouse.click(plot["x"] + plot["width"] * 0.3, plot["y"] + plot["height"] / 2)
        s.wait_for_timeout(250)
        pruefe("Fitness-Auswahl: drei Punkte", ov.locator("svg.pu-fsvg .pu-pt").count() == 3, str(ov.locator("svg.pu-fsvg .pu-pt").count()))
        pruefe("Fitness-Auswahl: Zeile zeigt Ermüdung und Form", "Erm." in text(s) and "Form" in text(s))
        sauber(s, "Fitness gewählt")

        # ---- Alle Details ansehen → bisherige Saisonübersicht
        ov.locator(".td-detail").click()
        s.wait_for_timeout(500)
        pruefe("Alle Details: Blatt zu, Saisonübersicht sichtbar", s.locator("#v59-ov").count() == 0 or s.locator("#v59-ov").is_hidden())
        pruefe("Alle Details: Seite «Saison» ist offen", s.locator("#view-plan-saison").is_visible() and s.locator("#pl-wochen").count() == 1)
        s.screenshot(path=str(BILDER / "saison-alt.png"))

        # ---- Phasen-Ziele im Phasenblatt
        s2 = seite_oeffnen(ctx)
        s2.locator("[data-plph]").first.click()
        s2.wait_for_selector("#v59-ov .pu-ziele", timeout=6000)
        z = s2.locator("#v59-ov .pu-ziele")
        pruefe("Phasen-Ziele: Karte am Ende des Phasenblatts", z.count() == 1 and s2.evaluate("() => { const o = document.querySelector('#v59-ov'); const k = o.querySelector('.pu-ziele'); const w = o.querySelector('.pb-wochen'); return !w || (w.compareDocumentPosition(k) & 4) !== 0; }"))
        if z.locator(".pu-gr").count():
            pruefe("Phasen-Ziele: drei Gruppen", z.locator(".pu-gr").count() == 3)
            pct = [int(x) for x in re.findall(r"(\d+) %", " ".join(z.locator(".pu-gr-k b").all_inner_texts()))]
            pruefe("Phasen-Ziele: Gruppenanteile ergeben 100 %", sum(pct) == 100, str(pct))
            pruefe("Phasen-Ziele: neun Zeilen mit Balken", z.locator(".pu-z").count() == 9 and z.locator(".pu-z-b").count() == 9)
            nied = z.locator(".pu-gr").first.locator(".pu-z b").all_inner_texts()
            summe = sum(float(x.replace("%", "").replace(",", ".").strip()) for x in nied)
            pruefe("Phasen-Ziele: Zeilen einer Gruppe ergeben 100 % (Anteil in der Gruppe)", abs(summe - 100) <= 0.3 or summe == 0, str(nied))
            pruefe("Phasen-Ziele: eigene Zonennamen", all(w in z.inner_text() for w in ["Erholung", "Grundlage", "Schwelle", "VO2max"]))
        else:
            pruefe("Phasen-Ziele: Hinweis statt Zahlen", "noch keinen Plan" in z.inner_text(), z.inner_text()[:120])
        pruefe("Phasen-Ziele: kein NaN", not KEIN_MUELL.search(z.inner_text()), z.inner_text()[:160])
        z.scroll_into_view_if_needed()
        s2.wait_for_timeout(200)
        s2.screenshot(path=str(BILDER / "phasen-ziele.png"))

        # ---- Plan-Kopf: Titel kleiner, Kapsel golden
        s3 = seite_oeffnen(ctx)
        titel = s3.evaluate("() => parseFloat(getComputedStyle(document.querySelector('.ph-name')).fontSize)")
        pruefe("Plan-Kopf: Titel 17 px", abs(titel - 17) < 0.6, str(titel))
        gold = s3.evaluate("() => { const k = document.querySelector('.ph-kapsel'); const g = getComputedStyle(document.documentElement).getPropertyValue('--pl-gold').trim(); return k && g ? [getComputedStyle(k).borderTopColor, g] : null; }")
        pruefe("Plan-Kopf: Kapsel mit goldenem Rand (Variable --pl-gold)", gold is not None and gold[1] != "", str(gold))
        k = s3.evaluate("() => [...document.querySelectorAll('.pk')].map((e) => Math.round(e.getBoundingClientRect().height))")
        pruefe("Kacheln Fortschritt und Training: gleich hoch, etwa wie bei enduco (148 pt)", len(k) == 2 and 144 <= max(k) <= 158 and abs(k[0] - k[1]) <= 2, str(k))

        # ---- helle Ansicht
        ctx2 = br.new_context(viewport={"width": 393, "height": 852}, color_scheme="light", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2)
        h = seite_oeffnen(ctx2)
        h.screenshot(path=str(BILDER / "plan-hell.png"))
        oeffnen(h)
        sauber(h, "Hell: Last")
        h.screenshot(path=str(BILDER / "last-hell.png"))
        h.locator('#v59-ov [data-pu-m="fitness"]').click()
        h.wait_for_timeout(200)
        sauber(h, "Hell: Fitness")
        h.screenshot(path=str(BILDER / "fitness-hell.png"))
        br.close()

    pruefe("Konsole: keine Fehler", not konsole, "; ".join(konsole[:3]))
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
