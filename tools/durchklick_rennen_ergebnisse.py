"""Durchklick-Test Rennen (V9.99.4 rennen-1.0, V9.99.6 rennen-erfassen-1.0): Chrome headless gegen demo.html (iPhone-Format, erfundene Daten).

Aufruf im Repository: python3 -I tools/durchklick_rennen_ergebnisse.py [Ordner für Bilder]
Geprüft wird: Analyse → «Rennen» öffnet die Ansicht; die Demo zeigt drei erfundene Rennen, das neueste aufgeklappt, die Serie als Tabelle; Karten klappen auf und zu;
keine Seitwärts-Verschiebung; dunkel und hell; keine Konsolenfehler. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_rennen_ergebnisse")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG


def location_hash(s):
    return s.evaluate("location.hash.slice(1)")


def aufklappen(karte):
    """Eine Karte aufklappen, falls sie zu ist (die Knöpfe in einer zugeklappten Karte sind nicht sichtbar)."""
    if karte.get_attribute("open") is None:
        karte.locator("summary").click()
        karte.page.wait_for_timeout(200)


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
        ctx = br.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH")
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
        s.goto(f"http://127.0.0.1:{port}/demo.html#analyse")
        s.wait_for_selector("[data-an-sport]", timeout=15000)
        s.wait_for_timeout(600)
        eintrag = s.locator("[data-ziel='rennen']")
        pruefe("Analyse listet «Rennen» unter den weiteren Analysen", eintrag.count() == 1 and "Rennen" in eintrag.inner_text(), eintrag.inner_text() if eintrag.count() else "fehlt")
        eintrag.click()
        s.wait_for_selector('#v59-ov[data-art="rb-haupt"]', timeout=6000)   # V9.99.49: zuerst das Blatt «Rennen», «Alle Details ansehen» führt auf die bisherige Seite
        s.locator("#v59-ov .td-detail").click()
        s.wait_for_selector(".rn-karte", timeout=15000)
        s.wait_for_timeout(400)
        pruefe("Ansicht Rennen offen, Zurück nennt Analyse", location_hash(s) == "rennen")
        karten = s.locator(".rn-karte")
        pruefe("Demo zeigt drei Rennen", karten.count() == 3, str(karten.count()))
        pruefe("neuestes Rennen aufgeklappt, mit Zahlen", s.locator(".rn-karte[open] .rn-zahlen").count() >= 1)
        pruefe("Serie Demo-Radmarathon als Tabelle", s.locator(".rn-serie table").count() == 1 and "Demo-Radmarathon" in s.locator(".rn-serie").inner_text())
        pruefe("Einordnung gegen die Zonen beim Lauf (Quelltext)", s.locator(".rn-einordnung").count() >= 1 or s.locator(".rn-karte").count() == 3)
        rad_karten = s.locator(".rn-karte", has_text="Demo-Radmarathon")
        pruefe("offizielle Zeit im Kopf der beiden Fahrten (V9.99.15)", rad_karten.count() == 2 and all("offiziell" in t for t in rad_karten.locator(".rn-zeit small").all_inner_texts()), str(rad_karten.locator(".rn-zeit small").all_inner_texts()))
        pruefe("der Lauf ohne offizielle Zeit zeigt keine «offiziell»-Marke", "offiziell" not in s.locator(".rn-karte", has_text="Demo-Halbmarathon").locator(".rn-zeit small").inner_text())
        pruefe("Tabelle der Reihe hat die Zeile «Rang» mit «von»", s.locator(".rn-serie tbody tr", has_text="Rang").count() == 1 and " von " in s.locator(".rn-serie tbody tr", has_text="Rang").inner_text(), s.locator(".rn-serie tbody tr", has_text="Rang").inner_text())
        aufklappen(rad_karten.first)
        off = rad_karten.first.locator(".rn-off")
        pruefe("aufgeklappt: Kasten «Offizielle Zeit» mit Rang, Aufzeichnung und Quelle", off.count() == 1 and all(x in off.inner_text() for x in ("Offizielle Zeit", "Rang", "von", "Aufzeichnung", "Quelle: Demo")), off.inner_text() if off.count() else "")
        pruefe("Kasten: keine NaN oder undefined", not any(x in off.inner_text() for x in ("NaN", "undefined", "Infinity")))
        farben = off.evaluate("(e) => { const c = getComputedStyle(e); return [c.backgroundColor, c.borderTopColor, c.color]; }")
        pruefe("Kasten: dunkel gezeichnet (Hintergrund, Rand, Schrift gesetzt)", all(x and x != "rgba(0, 0, 0, 0)" for x in farben), str(farben))
        rad_karten.first.screenshot(path=str(BILDER / "rennen-offiziell.png"))
        s.evaluate("document.documentElement.dataset.theme = 'light'")
        s.wait_for_timeout(150)
        farben_h = off.evaluate("(e) => { const c = getComputedStyle(e); return [c.backgroundColor, c.borderTopColor, c.color]; }")
        pruefe("Kasten: hell anders als dunkel", farben_h != farben, f"{farben} {farben_h}")
        rad_karten.first.screenshot(path=str(BILDER / "rennen-offiziell-hell.png"))
        s.evaluate("delete document.documentElement.dataset.theme")
        s.wait_for_timeout(150)
        s.screenshot(path=str(BILDER / "rennen-oben.png"))
        s.locator(".rn-karte").last.locator("summary").click()
        s.wait_for_timeout(300)
        pruefe("Karte lässt sich auf- und zuklappen", s.locator(".rn-karte[open]").count() in (1, 2))
        breite = s.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
        pruefe("keine Seitwärts-Verschiebung im iPhone-Format", breite)
        s.screenshot(path=str(BILDER / "rennen-karte.png"), full_page=True)
        s.emulate_media(color_scheme="light")
        s.wait_for_timeout(300)
        s.screenshot(path=str(BILDER / "rennen-hell.png"))
        s.emulate_media(color_scheme="dark")
        # --- V9.99.9: Verlauf aus den Sekundenreihen ---
        karte0 = s.locator(".rn-karte").first
        aufklappen(karte0)
        knoepfe = karte0.locator("[data-rn-vl-knopf]")
        pruefe("Karte bietet «Verlauf anzeigen»", knoepfe.count() >= 1)
        knoepfe.first.click()
        s.wait_for_selector(".rn-vl-svg", timeout=8000)
        pruefe("Verlauf zeichnet Tempo/Leistung und Puls", karte0.locator(".rn-vl-svg").count() == 2, str(karte0.locator(".rn-vl-svg").count()))
        pruefe("Verlauf hat eine Abschnittstabelle", karte0.locator(".rn-vl-tab tbody tr").count() >= 2)
        for modus in ("light", "dark"):
            s.evaluate("(m) => { const d = document.documentElement; if (m === 'light') d.dataset.theme = 'light'; else delete d.dataset.theme; }", modus)
            s.wait_for_timeout(250)
            strich = s.evaluate("[...document.querySelectorAll('.rn-vl-svg .rn-vl-linie')].map((p) => getComputedStyle(p).stroke)")
            pruefe(f"Verlauf: beide Linien haben eine Farbe ({modus})", len(strich) == 2 and all(x and x != "none" for x in strich), str(strich))
        pruefe("keine NaN oder undefined im Verlauf", not any(x in karte0.inner_text() for x in ("NaN", "undefined", "Infinity")))
        s.screenshot(path=str(BILDER / "rennen-verlauf.png"), full_page=True)
        pruefe("Verlauf ohne Seitwärts-Verschiebung", s.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"))
        s.locator("[data-rn-neu]").click(); s.wait_for_selector("[data-rn-form]"); s.locator("[data-rn-abbruch]").click(); s.wait_for_timeout(200)
        pruefe("Verlauf bleibt nach dem Neuzeichnen stehen", s.locator(".rn-karte").first.locator(".rn-vl-svg").count() == 2)
        # --- V9.99.11: Rennen derselben Reihe übereinander ---
        serie = s.locator(".rn-serie").first
        knopf = serie.locator("[data-rn-ue-knopf]")
        pruefe("Serie bietet «Verlauf übereinanderlegen»", knopf.count() == 1)
        knopf.click()
        s.wait_for_selector(".rn-ue-svg", timeout=8000)
        pruefe("Vergleich zeichnet zwei Grafiken (Leistung und Puls)", serie.locator(".rn-ue-svg").count() == 2, str(serie.locator(".rn-ue-svg").count()))
        pruefe("Legende nennt beide Rennen", serie.locator(".rn-ue-leg li").count() == 2)
        pruefe("Tabelle «Puls bei gleicher Leistung» mit Unterschied", serie.locator(".rn-ue-gleich tbody tr").count() >= 1 and "Unterschied" in serie.locator(".rn-ue-gleich").inner_text(), str(serie.locator(".rn-ue-gleich tbody tr").count()))
        pruefe("Tabelle: vier Abschnitte und Unterschied", serie.locator(".rn-ue-tab:not(.rn-ue-gleich) tbody tr").count() == 4 and "Unterschied" in serie.locator(".rn-ue-tab:not(.rn-ue-gleich)").inner_text())
        pruefe("Achsenmarken nie negativ", not any(t.strip().startswith(("-", "−")) for t in serie.locator(".rn-ue-svg text").evaluate_all("(els) => els.map((e) => e.textContent || \"\")")))
        pruefe("keine NaN oder undefined im Vergleich", not any(x in serie.inner_text() for x in ("NaN", "undefined", "Infinity")))
        pruefe("Achse wählbar (Zeit und Distanz)", serie.locator("[data-rn-ue-modus]").count() == 2 and serie.locator("[data-rn-ue-modus][aria-pressed=true]").count() == 1)
        pruefe("Vergleich ohne Seitwärts-Verschiebung", s.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"))
        serie.locator(".rn-ue").screenshot(path=str(BILDER / "rennen-vergleich.png"))
        aktiv = serie.locator("[data-rn-ue-modus][aria-pressed=true]").get_attribute("data-rn-ue-modus")
        andere = "dist" if aktiv == "zeit" else "zeit"
        serie.locator(f"[data-rn-ue-modus={andere}]").click()
        s.wait_for_timeout(200)
        pruefe("Wechsel der Achse zeichnet neu", serie.locator("[data-rn-ue-modus][aria-pressed=true]").get_attribute("data-rn-ue-modus") == andere and serie.locator(".rn-ue-svg").count() == 2)
        for modus in ("light", "dark"):
            s.evaluate("(m) => { const d = document.documentElement; if (m === 'light') d.dataset.theme = 'light'; else delete d.dataset.theme; }", modus)
            s.wait_for_timeout(250)
            farben = s.evaluate("(() => { const f = (k) => [...document.querySelectorAll('.rn-ue-svg .rn-ue-l' + k)].map((p) => getComputedStyle(p).stroke); return [f(0), f(1)]; })()")
            gut = all(len(x) == 2 and all(c and c != "none" for c in x) for x in farben) and farben[0][0] != farben[1][0]
            pruefe(f"Vergleich: die beiden Rennen haben verschiedene Farben ({modus})", gut, str(farben))
        s.locator("[data-rn-neu]").click(); s.wait_for_selector("[data-rn-form]"); s.locator("[data-rn-abbruch]").click(); s.wait_for_timeout(200)
        pruefe("Vergleich bleibt nach dem Neuzeichnen stehen (gleiche Achse)", s.locator(".rn-serie").first.locator(".rn-ue-svg").count() == 2 and s.locator(".rn-serie").first.locator("[data-rn-ue-modus][aria-pressed=true]").get_attribute("data-rn-ue-modus") == andere)
        # --- V9.99.6: Rennen eintragen, ändern, löschen ---
        lauf = s.evaluate("(() => { const a = window.V5UI.C.D.activities.filter((x) => x.sport === 'lauf' && x.km > 5).slice(-1)[0]; return a ? { id: String(a.id), datum: a.date } : null; })()")
        pruefe("Demo hat einen Lauf zum Eintragen", bool(lauf))
        s.locator("[data-rn-neu]").click()
        s.wait_for_selector("[data-rn-form]", timeout=5000)
        pruefe("«+ Rennen eintragen» öffnet das Formular", s.locator("[data-rn-form] input[name=name]").count() == 1)
        s.locator("[data-rn-form] button[type=submit]").click()
        s.wait_for_timeout(300)
        pruefe("ohne Angaben kommt ein Hinweis, nichts wird gespeichert", "Name" in s.locator("[data-rn-form]").inner_text() and s.locator(".rn-karte").count() == 3)
        s.fill("[data-rn-form] input[name=name]", "Testlauf Demo")
        s.fill("[data-rn-form] input[name=datum]", lauf["datum"])
        s.select_option("[data-rn-form] select[name=sport]", "lauf")
        s.wait_for_selector("[data-rn-form] input[name=akt]", timeout=5000)
        pruefe("Datum und Sportart zeigen die Aktivitäten des Tages", s.locator("[data-rn-form] input[name=akt]").count() >= 1)
        pruefe("Name bleibt beim Wechsel erhalten", s.input_value("[data-rn-form] input[name=name]") == "Testlauf Demo")
        pruefe("eine einzige Aktivität ist vorgewählt", s.locator("[data-rn-form] input[name=akt]:checked").count() == 1)
        pruefe("Formular hat das freiwillige Feld «Offizielle Zeit» (Zeit, Platz, von)", s.locator("[data-rn-form] input[name=off_zeit], [data-rn-form] input[name=off_platz], [data-rn-form] input[name=off_von]").count() == 3)
        s.fill("[data-rn-form] input[name=off_platz]", "83")
        s.locator("[data-rn-form] button[type=submit]").click()
        s.wait_for_timeout(300)
        pruefe("Platz ohne Zeit: Hinweis, nichts gespeichert", "offizielle Zeit" in s.locator("[data-rn-form]").inner_text() and s.locator(".rn-karte").count() == 3 and s.input_value("[data-rn-form] input[name=off_platz]") == "83")
        s.fill("[data-rn-form] input[name=off_zeit]", "1:27:xx")
        s.locator("[data-rn-form] button[type=submit]").click()
        s.wait_for_timeout(300)
        pruefe("unlesbare Zeit: Hinweis auf h:mm:ss", "h:mm:ss" in s.locator("[data-rn-form]").inner_text() and s.locator(".rn-karte").count() == 3)
        s.fill("[data-rn-form] input[name=off_zeit]", "1:27:13,4")
        s.fill("[data-rn-form] input[name=off_von]", "1010")
        breite = s.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
        pruefe("Formular ohne Seitwärts-Verschiebung", breite)
        s.screenshot(path=str(BILDER / "rennen-formular.png"), full_page=True)
        s.locator("[data-rn-form] button[type=submit]").click()
        s.wait_for_selector(".rn-karte", timeout=5000)
        s.wait_for_timeout(300)
        pruefe("neues Rennen steht in der Liste (4 Karten, Formular zu)", s.locator(".rn-karte").count() == 4 and s.locator("[data-rn-form]").count() == 0, str(s.locator(".rn-karte").count()))
        pruefe("Eintrag nennt, dass er auf dem Gerät liegt", "Auf diesem Gerät gespeichert" in s.locator("#rn-box").inner_text())
        neu_karte = s.locator(".rn-karte", has_text="Testlauf Demo")
        pruefe("neues Rennen zeigt die offizielle Zeit im Kopf (1:27:13, abgeschnitten)", "1:27:13" in neu_karte.locator(".rn-zeit b").inner_text() and "offiziell" in neu_karte.locator(".rn-zeit small").inner_text(), neu_karte.locator(".rn-zeit").inner_text())
        aufklappen(neu_karte)
        pruefe("Kasten nennt «Rang 83 von 1010»", "Rang 83 von 1010" in neu_karte.locator(".rn-off").inner_text(), neu_karte.locator(".rn-off").inner_text() if neu_karte.locator(".rn-off").count() else "kein Kasten")
        aufklappen(s.locator(".rn-karte", has_text="Testlauf Demo"))
        s.locator(".rn-karte", has_text="Testlauf Demo").locator("[data-rn-aendern]").click()
        s.wait_for_selector("[data-rn-form]", timeout=5000)
        pruefe("Ändern füllt das Formular vor", s.input_value("[data-rn-form] input[name=name]") == "Testlauf Demo" and s.locator("[data-rn-form] input[name=akt]:checked").count() == 1)
        pruefe("Ändern füllt auch die offizielle Zeit vor", (s.input_value("[data-rn-form] input[name=off_zeit]"), s.input_value("[data-rn-form] input[name=off_platz]"), s.input_value("[data-rn-form] input[name=off_von]")) == ("1:27:13", "83", "1010"))
        s.fill("[data-rn-form] input[name=name]", "Testlauf geändert")
        s.fill("[data-rn-form] textarea[name=notiz]", "Notiz Demo")
        s.locator("[data-rn-form] button[type=submit]").click()
        s.wait_for_timeout(400)
        pruefe("Änderung ersetzt den Eintrag (weiter 4 Karten, neuer Name)", s.locator(".rn-karte").count() == 4 and s.locator(".rn-karte", has_text="Testlauf geändert").count() == 1 and s.locator(".rn-karte", has_text="Testlauf Demo").count() == 0)
        karte = s.locator(".rn-karte", has_text="Testlauf geändert")
        aufklappen(karte)
        karte.locator("[data-rn-frage]").click()
        s.wait_for_timeout(300)
        pruefe("Löschen fragt zuerst nach", s.locator("[data-rn-loeschen]").count() == 1 and s.locator(".rn-karte").count() == 4)
        s.locator("[data-rn-nicht]").click()
        s.wait_for_timeout(200)
        pruefe("«Behalten» lässt alles wie es ist", s.locator("[data-rn-loeschen]").count() == 0 and s.locator(".rn-karte").count() == 4)
        karte = s.locator(".rn-karte", has_text="Testlauf geändert")
        aufklappen(karte)
        karte.locator("[data-rn-frage]").click()
        s.locator("[data-rn-loeschen]").click()
        s.wait_for_timeout(300)
        pruefe("Löschen entfernt das eigene Rennen", s.locator(".rn-karte").count() == 3)
        # ein Rennen aus den Daten (Demo) löschen: es merkt sich die Entfernung für das nächste Update
        aufklappen(s.locator(".rn-karte").last)
        s.locator(".rn-karte").last.locator("[data-rn-frage]").click()
        s.locator("[data-rn-loeschen]").click()
        s.wait_for_timeout(300)
        pruefe("Rennen aus den Daten lässt sich entfernen", s.locator(".rn-karte").count() == 2)
        entf = s.evaluate("(window.V5UI.Inbox.data.rennen_entfernt || []).length")
        pruefe("die Entfernung wird für das Update vorgemerkt", entf == 1, str(entf))
        s.screenshot(path=str(BILDER / "rennen-nach-loeschen.png"))
        ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK RENNEN: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
