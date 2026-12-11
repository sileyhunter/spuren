"""Durchklick-Test Trainingsumfang (V9.99.40, umfang-blatt-1.0): Chrome headless gegen demo.html (iPhone-Format, erfundene Demo-Daten).

Aufruf im Repository: python3 -I tools/durchklick_umfang.py [Ordner für Bilder]
Geprüft wird: Karte «Trainingsumfang» in der Analyse öffnet ein Menü mit sechs Zeilen; Wochenlast (12W/26W/52W, Säulen je Woche, Kennzahlzeilen je Sportart, Woche wählen per Maus, Ziehen
ohne dass die Fläche neu gezeichnet wird, Pfeiltasten und Esc, «So wurde gerechnet», «Alle Details ansehen», Sportart); Jahresziele ohne eigenes Ziel (nur Stand und Vorjahr, kein Soll, kein Balken),
mit eigenem Ziel (Balken, Prozent, «Soll heute» nur dafür), Ziel wieder löschen, Verlauf wählen; Jahresstatistik (Jahrespfeile, Zeilen je Sportart, «Erholung und Körper», «So wurde gerechnet»);
Jahre im Vergleich (Messgrösse, ganzes Jahr oder bis zum gleichen Datum, Jahr wählen); helle Ansicht; nichts läuft über den Rand; kein NaN. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_umfang")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG
CHART = eval(re.search(r"^CHART = (.*)$", (ROOT / "tools" / "durchklick_erholung.py").read_text(), re.M).group(1))   # Attrappe für Chart.js (Netz gesperrt)

KEIN_MUELL = re.compile(r"NaN|undefined|Infinity|\[object")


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
            s.goto(f"http://127.0.0.1:{port}/demo.html#analyse")
            s.wait_for_selector("[data-an-sport]", timeout=15000)
            s.wait_for_timeout(600)
            return s

        def rand_ok(s, selektor="#v59-ov .um-wrap"):
            w = s.evaluate("(sel) => { const e = document.querySelector(sel); return e ? [e.scrollWidth, e.clientWidth] : [0, 0]; }", selektor)
            return w[0] <= w[1] + 1, str(w)

        def art(s):
            return s.evaluate("() => { const o = document.querySelector('#v59-ov'); return o ? o.getAttribute('data-art') : null; }")

        def warte_art(s, a):
            s.wait_for_selector(f'#v59-ov[data-art="{a}"]', timeout=6000)
            s.wait_for_timeout(150)

        def text(s):
            return s.locator("#v59-ov").inner_text()

        def sauber(s, name):
            t = text(s)
            pruefe(f"{name}: kein NaN oder undefined", not KEIN_MUELL.search(t), t[:160])
            ok, info = rand_ok(s)
            pruefe(f"{name}: nichts läuft über den Rand", ok, info)

        def zurueck(s, ziel):
            s.locator("#v59-ov .btn-zurueck").click()
            warte_art(s, ziel)

        def zum_menue(s):
            s.locator('[data-ziel="umfang"]').scroll_into_view_if_needed()
            s.locator('[data-ziel="umfang"]').click()
            warte_art(s, "um-menue")

        ctx = br.new_context(viewport={"width": 430, "height": 932}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2, has_touch=False)
        s = seite_oeffnen(ctx)

        # ---- Karte und Menü
        pruefe("Analyse: Karte «Trainingsumfang»", s.locator('[data-ziel="umfang"]').count() == 1)
        zum_menue(s)
        s.screenshot(path=str(BILDER / "menue.png"))
        ov = s.locator("#v59-ov")
        pruefe("Menü: Titel «Trainingsumfang»", ov.locator("h2").inner_text().strip() == "Trainingsumfang")
        pruefe("Menü: sechs Zeilen", all(ov.locator(f'[data-um="{k}"]').count() == 1 for k in ("daten", "last", "ziele", "statistik", "jahre", "koerper")))
        pruefe("Menü: «Wochenlast» zeigt die Last dieser Woche in TL", re.search(r"\d+\s*TL", ov.locator('[data-um="last"]').inner_text()) is not None, ov.locator('[data-um="last"]').inner_text())
        sauber(s, "Menü")

        # ---- Trainingsdaten (bisheriges Blatt) und zurück ins Menü
        ov.locator('[data-um="daten"]').click()
        s.wait_for_timeout(400)
        pruefe("Trainingsdaten: das bisherige Blatt öffnet sich", art(s) not in (None, "um-menue"), str(art(s)))
        s.locator("#v59-ov .btn-zurueck").click()
        s.wait_for_timeout(300)
        pruefe("Trainingsdaten: Zurück führt ins Menü", art(s) == "um-menue", str(art(s)))

        # ---- Wochenlast
        s.locator('#v59-ov [data-um="last"]').click()
        warte_art(s, "um-last")
        s.screenshot(path=str(BILDER / "last.png"))
        pruefe("Wochenlast: 12W gewählt", [s.locator(f'#v59-ov [data-um-zr="{z}"]').get_attribute("aria-pressed") for z in ("12W", "26W", "52W")] == ["true", "false", "false"])
        pruefe("Wochenlast: zwölf Säulen", s.locator("#v59-ov .ab-col").count() == 12, str(s.locator("#v59-ov .ab-col").count()))
        pruefe("Wochenlast: Zeile «Gesamt» und mindestens eine Sportart", s.locator("#v59-ov [data-um-s]").count() >= 2 and "Gesamt" in s.locator("#v59-ov [data-um-kz]").inner_text())
        kz = s.locator("#v59-ov [data-um-kz]").inner_text()
        pruefe("Wochenlast: Last in TL, Durchschnitt je Woche", "TL" in kz and "je Woche" in kz, kz[:200])
        pruefe("Wochenlast: Zeit mit Datum", re.search(r"\d+\.\d+\.\s*[–-]\s*\d+\.\d+\.", s.locator("#v59-ov .ab-zeitzeile").inner_text().replace(" ", " ")) is not None or "2026" in s.locator("#v59-ov .ab-zeitzeile").inner_text(), s.locator("#v59-ov .ab-zeitzeile").inner_text())
        pruefe("Wochenlast: «Fitness», «Ermüdung» und «Form» stehen nicht in den Zeilen", not re.search(r"Fitness|Ermüdung|Form heute", s.locator("#v59-ov [data-um-kz]").inner_text()))
        sauber(s, "Wochenlast")
        # Woche wählen: Maus, Ziehen ohne neues Zeichnen, Pfeiltasten, Esc
        s.evaluate("() => { window.__plot = document.querySelector('#v59-ov .ab-plot'); }")
        box = s.locator("#v59-ov .ab-plot").bounding_box()
        s.mouse.click(box["x"] + box["width"] * 0.55, box["y"] + box["height"] * 0.5)
        s.wait_for_timeout(200)
        pruefe("Woche wählen: genau eine Säule hervorgehoben", s.locator("#v59-ov .ab-col.ab-sel").count() == 1)
        z1 = s.locator("#v59-ov .ab-zeitzeile").inner_text()
        pruefe("Woche wählen: Zeile nennt «Woche … – …»", z1.strip().startswith("Woche"), z1)
        s.mouse.move(box["x"] + box["width"] * 0.2, box["y"] + box["height"] * 0.5)
        s.mouse.down()
        s.mouse.move(box["x"] + box["width"] * 0.5, box["y"] + box["height"] * 0.5, steps=6)
        s.mouse.move(box["x"] + box["width"] * 0.9, box["y"] + box["height"] * 0.5, steps=6)
        s.mouse.up()
        s.wait_for_timeout(200)
        pruefe("Ziehen: Fläche wird nicht neu gezeichnet (Knoten bleibt derselbe)", s.evaluate("() => window.__plot === document.querySelector('#v59-ov .ab-plot')"))
        z2 = s.locator("#v59-ov .ab-zeitzeile").inner_text()
        pruefe("Ziehen: Auswahl ist weitergewandert", z2 != z1 and s.locator("#v59-ov .ab-col.ab-sel").count() == 1, f"{z1} → {z2}")
        s.screenshot(path=str(BILDER / "last-woche.png"))
        s.locator("#v59-ov .ab-plot").focus()
        s.keyboard.press("ArrowLeft")
        s.wait_for_timeout(120)
        z3 = s.locator("#v59-ov .ab-zeitzeile").inner_text()
        pruefe("Pfeiltaste links: eine Woche zurück", z3 != z2, f"{z2} → {z3}")
        s.keyboard.press("Escape")
        s.wait_for_timeout(150)
        pruefe("Esc hebt nur die Auswahl auf, das Blatt bleibt", s.locator("#v59-ov .ab-col.ab-sel").count() == 0 and art(s) == "um-last", str(art(s)))
        pruefe("Ohne Auswahl wieder der ganze Zeitraum", "Woche" not in s.locator("#v59-ov .ab-zeitzeile").inner_text().split("\n")[0][:6])
        # Sportart in den Zeilen hervorheben
        s.locator('#v59-ov [data-um-s="1"]').click()
        s.wait_for_timeout(200)
        pruefe("Zeile antippen: Blatt bleibt und die Zeile ist aktiv", art(s) == "um-last" and s.locator("#v59-ov [data-um-s].ab-aktiv, #v59-ov [data-um-s][aria-pressed='true']").count() >= 1)
        s.locator('#v59-ov [data-um-s=""]').click()
        # Zeiträume
        s.locator('#v59-ov [data-um-zr="26W"]').click()
        s.wait_for_selector('#v59-ov [data-um-zr="26W"][aria-pressed="true"]', timeout=4000)
        pruefe("26W: 26 Säulen", s.locator("#v59-ov .ab-col").count() == 26, str(s.locator("#v59-ov .ab-col").count()))
        s.locator('#v59-ov [data-um-zr="52W"]').click()
        s.wait_for_selector('#v59-ov [data-um-zr="52W"][aria-pressed="true"]', timeout=4000)
        pruefe("52W: 52 Säulen, kein NaN", s.locator("#v59-ov .ab-col").count() == 52 and not KEIN_MUELL.search(text(s)))
        s.screenshot(path=str(BILDER / "last-52w.png"))
        s.locator('#v59-ov [data-um-zr="12W"]').click()
        s.wait_for_selector('#v59-ov [data-um-zr="12W"][aria-pressed="true"]', timeout=4000)
        # So wurde gerechnet
        s.locator('#v59-ov [data-um="rechnung"]').click()
        warte_art(s, "um-last-rechnung")
        t = text(s)
        pruefe("Last: «So wurde gerechnet» erklärt TL, Rad-Last und nennt «Monitoring»", all(w in t for w in ("TL", "Rad", "Monitoring")), t[:300])
        pruefe("Last: Vergleich bisher → neu als Liste, oder der Hinweis, dass noch keine Referenz hinterlegt ist; kein NaN", (s.locator("#v59-ov .um-vg li").count() >= 1 or "noch keine" in t) and not KEIN_MUELL.search(t), t[:300])
        s.screenshot(path=str(BILDER / "last-rechnung.png"))
        sauber(s, "Wochenlast: So wurde gerechnet")
        zurueck(s, "um-last")
        pruefe("Zurück: wieder 12W", s.locator('#v59-ov [data-um-zr="12W"]').get_attribute("aria-pressed") == "true")
        # Sportart
        s.locator("#v59-ov [data-um-sport]").click()
        warte_art(s, "sport-wahl")
        s.locator('#v59-ov [data-sv-w="lauf"]').click()
        warte_art(s, "um-last")
        pruefe("Sportart Laufen: Knopf nennt Laufen, Zeile «Gesamt» fehlt, nur Laufen", "Laufen" in s.locator("#v59-ov [data-um-sport]").inner_text() and "Gesamt" not in s.locator("#v59-ov [data-um-kz]").inner_text() and "Rad" not in s.locator("#v59-ov [data-um-kz]").inner_text(), s.locator("#v59-ov [data-um-kz]").inner_text()[:160])
        s.screenshot(path=str(BILDER / "last-laufen.png"))
        s.locator("#v59-ov [data-um-sport]").click()
        warte_art(s, "sport-wahl")
        s.locator('#v59-ov [data-sv-w=""]').click()
        warte_art(s, "um-last")
        # Alle Details ansehen
        s.locator('#v59-ov [data-um-detail="last-card"]').click()
        s.wait_for_selector("#view-umfang:not([hidden])", timeout=8000)
        s.wait_for_timeout(500)
        pruefe("«Alle Details ansehen»: bisherige Seite «Training» offen, Blatt geschlossen", s.locator("#view-umfang:not([hidden])").count() == 1 and s.locator("#v59-ov .um-wrap").count() == 0, str(art(s)))
        s.goto(f"http://127.0.0.1:{port}/demo.html#analyse")
        s.wait_for_selector("[data-an-sport]", timeout=15000)
        s.wait_for_timeout(500)

        # ---- Jahresziele
        zum_menue(s)
        s.locator('#v59-ov [data-um="ziele"]').click()
        warte_art(s, "um-ziele")
        s.screenshot(path=str(BILDER / "ziele.png"))
        pruefe("Ziele: drei Zeilen Zeit, Distanz, Höhenmeter", s.locator("#v59-ov .um-ziel").count() == 3)
        t = text(s)
        pruefe("Ziele ohne eigenes Ziel: «Vorjahr bis» und Prozent gegen das Vorjahr", "Vorjahr bis" in t and re.search(r"[+−]\d+[.,]?\d* %", t) is not None, t[:300])
        pruefe("Ziele ohne eigenes Ziel: kein Soll, kein Balken, keine Vorgabe aus dem Vorjahr", s.locator("#v59-ov .um-bar").count() == 0 and "Soll" not in t and "aufgerundet" not in t, t[:300])
        pruefe("Ziele: Verlauf seit 1. Januar mit drei Jahren in der Legende", s.locator("#v59-ov .um-plot svg").count() == 1 and s.locator("#v59-ov .um-leg li").count() == 3, f"{s.locator('#v59-ov .um-leg li').count()}")
        sauber(s, "Jahresziele")
        # Kennzahl wählen und im Verlauf wählen
        s.locator('#v59-ov [data-um-zm="km"]').click()
        s.wait_for_selector('#v59-ov [data-um-zm="km"][aria-pressed="true"]', timeout=4000)
        leg1 = s.locator("#v59-ov .um-leg").inner_text()
        pruefe("Distanz gewählt: Legende nennt km", "km" in leg1, leg1)
        s.evaluate("() => { window.__plot = document.querySelector('#v59-ov .um-plot'); }")
        box = s.locator("#v59-ov .um-plot svg").bounding_box()
        tag1 = s.locator("#v59-ov [data-um-tag]").inner_text()
        s.mouse.move(box["x"] + box["width"] * 0.2, box["y"] + box["height"] * 0.5)
        s.mouse.down()
        s.mouse.move(box["x"] + box["width"] * 0.45, box["y"] + box["height"] * 0.5, steps=6)
        s.mouse.up()
        s.wait_for_timeout(200)
        tag2 = s.locator("#v59-ov [data-um-tag]").inner_text()
        pruefe("Verlauf ziehen: Tag und Legende ändern sich, Fläche bleibt derselbe Knoten", tag2 != tag1 and s.evaluate("() => window.__plot === document.querySelector('#v59-ov .um-plot')"), f"{tag1} → {tag2}")
        pruefe("Verlauf: kein NaN", not KEIN_MUELL.search(text(s)))
        s.screenshot(path=str(BILDER / "ziele-verlauf.png"))
        # Eigenes Ziel setzen
        s.locator('#v59-ov [data-um="zieledit"]').click()
        warte_art(s, "um-ziele-edit")
        pruefe("Ziele festlegen: drei Felder, leer, «kein Ziel»", s.locator("#v59-ov .um-form input").count() == 3 and all(v == "" for v in [s.locator("#v59-ov .um-form input").nth(i).input_value() for i in range(3)]) and s.locator('#v59-ov .um-form input[placeholder="kein Ziel"]').count() == 3)
        s.locator('#v59-ov .um-form input[name="km"]').fill("3000")
        s.locator("#v59-ov .um-speichern").click()
        warte_art(s, "um-ziele")
        t = text(s)
        pruefe("Mit eigenem Ziel: ein Balken, Prozent von Ziel und «Soll heute» nur für die Distanz", s.locator("#v59-ov .um-bar").count() == 1 and re.search(r"\d+ % von 3[’' ]?000 km", t) is not None and t.count("Soll heute") == 1, t[:400])
        s.screenshot(path=str(BILDER / "ziele-eigenes.png"))
        sauber(s, "Jahresziele mit Ziel")
        gespeichert = s.evaluate("() => { try { return localStorage.getItem('demo.sf.ziele'); } catch (e) { return null; } }")
        pruefe("Ziel liegt im Demo-Speicher (nur dieses Gerät)", gespeichert is not None and "3000" in gespeichert, str(gespeichert))
        # Ziel wieder entfernen
        s.locator('#v59-ov [data-um="zieledit"]').click()
        warte_art(s, "um-ziele-edit")
        pruefe("Ziele festlegen: Distanz ist vorbelegt", s.locator('#v59-ov .um-form input[name="km"]').input_value() == "3000")
        s.locator('#v59-ov .um-form input[name="km"]').fill("")
        s.locator("#v59-ov .um-speichern").click()
        warte_art(s, "um-ziele")
        pruefe("Ziel gelöscht: wieder kein Balken und kein «Soll»", s.locator("#v59-ov .um-bar").count() == 0 and "Soll" not in text(s))
        zurueck(s, "um-menue")

        # ---- Jahresstatistik
        s.locator('#v59-ov [data-um="statistik"]').click()
        warte_art(s, "um-statistik")
        s.screenshot(path=str(BILDER / "statistik.png"))
        t = text(s)
        jahr = re.search(r"\b(20\d\d)\b", s.locator("#v59-ov .td-nav .td-zeit").inner_text()).group(1)
        pruefe("Statistik: Kennzahlen Einheiten, Zeit, Distanz, Höhenmeter, Trainingslast", all(w in t for w in ("Einheiten", "Zeit", "Distanz", "Höhenmeter", "Trainingslast")), t[:300])
        pruefe("Statistik: «Nach Sportart» mit mindestens einer Zeile", "nach sportart" in t.lower() and s.locator("#v59-ov .um-sport .um-sz").count() >= 1)
        pruefe("Statistik: laufendes Jahr heisst «1. Januar bis …»", "1. Januar" in s.locator("#v59-ov .td-nav .td-zeit").inner_text())
        pruefe("Statistik: Vergleich mit dem Vorjahr als Prozent", re.search(r"[+−]\d+[.,]?\d* %", t) is not None, t[:400])
        sauber(s, "Statistik")
        pruefe("Statistik: nächstes Jahr gesperrt, früheres frei", s.locator('#v59-ov [data-um-j="1"]').is_disabled() and not s.locator('#v59-ov [data-um-j="-1"]').is_disabled())
        s.locator('#v59-ov [data-um-j="-1"]').click()
        s.wait_for_timeout(250)
        jahr2 = re.search(r"\b(20\d\d)\b", s.locator("#v59-ov .td-nav .td-zeit").inner_text()).group(1)
        pruefe("Statistik: Pfeil zurück zeigt das Vorjahr, ganzes Jahr", int(jahr2) == int(jahr) - 1 and "Ganzes Jahr" in s.locator("#v59-ov .td-nav .td-zeit").inner_text(), f"{jahr} → {jahr2}")
        sauber(s, "Statistik Vorjahr")
        s.screenshot(path=str(BILDER / "statistik-vorjahr.png"))
        s.locator('#v59-ov [data-um-j="1"]').click()
        s.wait_for_timeout(250)
        pruefe("Statistik: Pfeil vor führt wieder zum laufenden Jahr", jahr in s.locator("#v59-ov .td-nav .td-zeit").inner_text())
        s.locator('#v59-ov [data-um="rechnung"]').click()
        warte_art(s, "um-statistik-rechnung")
        t = text(s)
        pruefe("Statistik: «So wurde gerechnet» nennt Bewegungszeit und Vergleich", "Bewegung" in t and "Vorjahr" in t, t[:300])
        zurueck(s, "um-statistik")
        s.locator('#v59-ov [data-um="koerper"]').click()
        warte_art(s, "um-koerper")
        s.screenshot(path=str(BILDER / "koerper.png"))
        t = text(s)
        pruefe("Körper: Ruhepuls, HRV, Schlaf und Gewicht", all(w in t for w in ("Ruhepuls", "HRV", "Schlaf", "Gewicht")), t[:300])
        sauber(s, "Erholung und Körper")
        zurueck(s, "um-statistik")
        zurueck(s, "um-menue")

        # ---- Jahre im Vergleich
        s.locator('#v59-ov [data-um="jahre"]').click()
        warte_art(s, "um-jahre")
        s.screenshot(path=str(BILDER / "jahre.png"))
        pruefe("Jahre: Messgrösse Zeit gewählt, ganzes Jahr gewählt", s.locator('#v59-ov [data-um-jm="h"]').get_attribute("aria-pressed") == "true" and s.locator('#v59-ov [data-um-jb="ganz"]').get_attribute("aria-pressed") == "true")
        n_jahre = s.locator("#v59-ov .ab-col").count()
        pruefe("Jahre: mindestens zwei Säulen und je Jahr eine Zeile", n_jahre >= 2 and s.locator("#v59-ov [data-um-y]").count() == n_jahre, f"{n_jahre} / {s.locator('#v59-ov [data-um-y]').count()}")
        pruefe("Jahre: Legende der Sportarten", s.locator("#v59-ov .um-leg-sp li").count() >= 2)
        sauber(s, "Jahre")
        s.evaluate("() => { window.__plot = document.querySelector('#v59-ov .ab-plot'); }")
        box = s.locator("#v59-ov .ab-plot").bounding_box()
        s.mouse.click(box["x"] + box["width"] * 0.1, box["y"] + box["height"] * 0.5)
        s.wait_for_timeout(200)
        pruefe("Jahr wählen: eine Säule und eine Zeile hervorgehoben, Fläche bleibt derselbe Knoten", s.locator("#v59-ov .ab-col.ab-sel").count() == 1 and s.locator('#v59-ov [data-um-y][aria-pressed="true"]').count() == 1 and s.evaluate("() => window.__plot === document.querySelector('#v59-ov .ab-plot')"))
        for k, einheit in (("km", "km"), ("hm", "m")):
            s.locator(f'#v59-ov [data-um-jm="{k}"]').click()
            s.wait_for_selector(f'#v59-ov [data-um-jm="{k}"][aria-pressed="true"]', timeout=4000)
            t = text(s)
            pruefe(f"Jahre {k}: Zahlen mit {einheit}, kein NaN", einheit in t and not KEIN_MUELL.search(t), t[:200])
        s.locator('#v59-ov [data-um-jb="bis"]').click()
        s.wait_for_selector('#v59-ov [data-um-jb="bis"][aria-pressed="true"]', timeout=4000)
        pruefe("Jahre bis zum gleichen Datum: kein NaN, Zeilen nennen «bis»", not KEIN_MUELL.search(text(s)) and "bis" in s.locator("#v59-ov [data-um-y]").first.inner_text(), s.locator("#v59-ov [data-um-y]").first.inner_text())
        s.screenshot(path=str(BILDER / "jahre-bis.png"))
        sauber(s, "Jahre bis heute")
        zurueck(s, "um-menue")
        ctx.close()

        # ---- Menü hinter «Jahresstatistik» in «Weitere Analysen»
        c2 = br.new_context(viewport={"width": 430, "height": 932}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2, has_touch=False)
        w = seite_oeffnen(c2)
        weitere = w.locator('[data-ziel="umfang#year-card"]')
        pruefe("Analyse: Eintrag «Jahresstatistik» vorhanden", weitere.count() >= 1)
        if weitere.count():
            weitere.first.scroll_into_view_if_needed()
            weitere.first.click()
            warte_art(w, "um-statistik")
            pruefe("«Jahresstatistik» öffnet das Blatt (nicht die lange Seite)", art(w) == "um-statistik")
        c2.close()

        # ---- helle Ansicht
        hctx = br.new_context(viewport={"width": 430, "height": 932}, color_scheme="light", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2, has_touch=False)
        h = seite_oeffnen(hctx)
        zum_menue(h)
        h.screenshot(path=str(BILDER / "menue-hell.png"))
        for k, a in (("last", "um-last"), ("ziele", "um-ziele"), ("statistik", "um-statistik"), ("jahre", "um-jahre")):
            h.locator(f'#v59-ov [data-um="{k}"]').click()
            warte_art(h, a)
            h.screenshot(path=str(BILDER / f"{k}-hell.png"))
            sauber(h, f"hell {k}")
            zurueck(h, "um-menue")
        hctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK UMFANG: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
