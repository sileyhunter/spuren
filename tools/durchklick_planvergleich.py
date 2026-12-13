"""Durchklick-Test «Planvergleich und Wissen» (V9.99.59, planvergleich-blatt-1.0, wissen-blatt-1.0): Chrome headless gegen demo.html (iPhone-Format, erfundene Demo-Daten).

Aufruf im Repository: python3 -I tools/durchklick_planvergleich.py [Ordner für Bilder]
Geprüft wird: Planvergleich (drei Kennzahlzeilen Geplant, Absolviert, Unterschied mit Quelle «Mein Plan» oder «Enduco geplant»; Wochenpfeile wechseln die Woche; je eine Zeile für Schwimmen, Rad und
Laufen; zwei Zonenbalken geplant und absolviert, Umschalter 5 Zonen / LT1 und LT2 mit passender Legende und gemerkter Wahl; Blätter «Intensität im Einzelnen», «Zeit», «Verlauf» (Woche wählen schliesst das Blatt
und wechselt die Woche) und «So wird gerechnet»); Wissen (Einleitung nicht mehr auf der Seite, Zeile «Über dieses Wissen» öffnet das Blatt mit dem Studienlink, Suche und Kapitel funktionieren); nichts läuft über
den Rand; kein NaN; helle Ansicht. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_planvergleich")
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

        def seite_oeffnen(ctx, ansicht):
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
            s.goto(f"http://127.0.0.1:{port}/demo.html#{ansicht}")
            s.wait_for_timeout(2000)
            return s

        def warte_art(s, a):
            s.wait_for_selector(f'#v59-ov[data-art="{a}"]', timeout=6000)
            s.wait_for_timeout(200)

        def art(s):
            return s.evaluate("() => document.getElementById('v59-ov').dataset.art")

        def blatt_text(s):
            return s.locator("#v59-ov").inner_text()

        def sauber(s, name, wurzel="#v59-ov .td-wrap"):
            t = blatt_text(s)
            pruefe(f"{name}: kein NaN oder undefined", not KEIN_MUELL.search(t), t[:160])
            w = s.evaluate("(sel) => { const e = document.querySelector(sel); return e ? [e.scrollWidth, e.clientWidth] : [0, 0]; }", wurzel)
            pruefe(f"{name}: nichts läuft über den Rand", w[0] <= w[1] + 1, str(w))

        def schliessen(s):
            s.keyboard.press("Escape")
            s.wait_for_timeout(350)

        def pille(s, ansicht):
            return s.locator(f"#view-{ansicht} .fw-pille")

        ctx = br.new_context(viewport={"width": 430, "height": 932}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2)

        def seite_text(s, sel="#v7-pv"):
            return s.locator(sel).inner_text()

        def titel(s):
            return s.locator("#v7-pv .v7-pv-nav h2").inner_text()

        # ================= Planvergleich =================
        s = seite_oeffnen(ctx, "planvergleich")
        s.screenshot(path=str(BILDER / "planvergleich.png"))
        t = seite_text(s)
        pruefe("Planvergleich: kein NaN oder undefined", not KEIN_MUELL.search(t), t[:200])
        zeilen = s.locator("#v7-pv .v7-pv-kopf .pv-kz")
        pruefe("Kopf: drei Kennzahlzeilen", zeilen.count() == 3, str(zeilen.count()))
        namen = [x.strip() for x in s.locator("#v7-pv .v7-pv-kopf .pv-kz .td-kn").all_inner_texts()]
        pruefe("Kopf: Geplant, Absolviert, Unterschied", namen == ["Geplant", "Absolviert", "Unterschied"], str(namen))
        quelle = s.locator("#v7-pv .v7-pv-kopf .pv-kz .td-pw").first.inner_text()
        pruefe("Kopf: Quelle des Plans genannt", quelle in ("Mein Plan", "Enduco geplant"), quelle)
        werte = [x.strip() for x in s.locator("#v7-pv .v7-pv-kopf .pv-kz .td-kw b").all_inner_texts()]
        pruefe("Kopf: Zeiten als h:mm", re.fullmatch(r"\d{1,2}:\d{2}", werte[0]) and re.fullmatch(r"\d{1,2}:\d{2}", werte[1]), str(werte))
        pruefe("Kopf: Unterschied mit Vorzeichen oder «n. v.»", re.fullmatch(r"[+−±]\d{1,2}:\d{2}|n\. v\.", werte[2]), str(werte))
        pruefe("Kopf: Wochenpfeile und Status", s.locator("#v7-pv [data-pvn]").count() == 2 and s.locator("#v7-pv .v7-pill").count() == 1)
        sp = s.locator("#v7-pv .card", has_text="Je Sportart").locator(".pv-kz")
        pruefe("Sportarten: drei Zeilen Schwimmen, Rad, Laufen", sp.count() == 3 and [x.strip() for x in sp.locator(".td-kn").all_inner_texts()] == ["Schwimmen", "Rad", "Laufen"], str(sp.count()))
        pruefe("Sportarten: geplant und absolviert stehen in der Zeile", all("geplant" in x and "absolviert" in x for x in sp.locator(".td-pw").all_inner_texts()))
        pruefe("Sportarten: Farbpunkt je Sportart", s.locator("#v7-pv .card", has_text="Je Sportart").locator(".ab-punkt").count() == 3)
        pruefe("Zonen: zwei Balken geplant und absolviert", s.locator("#v7-pv .pv-zb .ab-zb").count() == 2 and s.locator("#v7-pv .pv-zb span", has_text="geplant").count() >= 1)
        pruefe("Zonen: Legende mit fünf Zonen", s.locator("#v7-pv .pv-leg span").count() == 5)
        pruefe("Seite: nichts läuft über den Rand", s.evaluate("() => { const e = document.getElementById('v7-pv'); return e.scrollWidth <= e.clientWidth + 1; }"))
        pruefe("Seite: kein aufklappbarer Block «So wird gerechnet» mehr", s.locator("#v7-pv details").count() == 0)
        # Wochen wechseln
        t0 = titel(s)
        vor = s.locator('#v7-pv [data-pvn="-1"]')
        if vor.is_enabled():
            vor.click(); s.wait_for_timeout(400)
            t1 = titel(s)
            pruefe("Wochenpfeil: zurück wechselt die Woche", t1 != t0, f"{t0} / {t1}")
            pruefe("Wochenpfeil: Seite ohne NaN", not KEIN_MUELL.search(seite_text(s)))
            s.locator('#v7-pv [data-pvn="1"]').click(); s.wait_for_timeout(400)
            pruefe("Wochenpfeil: vor führt zurück", titel(s) == t0)
        else:
            pruefe("Wochenpfeil: zurück ist gesperrt (erste Woche)", True)
        # Umschalter der Zonen
        s.locator('#v7-pv [data-pvz="3"]').click(); s.wait_for_timeout(300)
        pruefe("Zonen: LT1 / LT2 zeigt drei Bereiche", s.locator("#v7-pv .pv-leg span").count() == 3, str(s.locator("#v7-pv .pv-leg span").count()))
        pruefe("Zonen: Wahl gewählt markiert", s.locator('#v7-pv [data-pvz="3"]').get_attribute("aria-pressed") == "true")
        s.screenshot(path=str(BILDER / "planvergleich-lt.png"))
        # Blatt: Intensität im Einzelnen
        s.locator('#v7-pv [data-pvb="zonen"]').click(); warte_art(s, "pv-zonen")
        pruefe("Blatt Intensität: drei Zeilen im LT-Modus", s.locator("#v59-ov .pv-zr").count() == 3, str(s.locator("#v59-ov .pv-zr").count()))
        s.screenshot(path=str(BILDER / "pv-zonen.png"))
        sauber(s, "Blatt Intensität")
        s.locator("#v59-ov .btn-zurueck").click(); s.wait_for_timeout(350)
        pruefe("Blatt Intensität: Zurück schliesst", s.evaluate("() => document.getElementById('v59-ov').hidden"))
        s.locator('#v7-pv [data-pvz="5"]').click(); s.wait_for_timeout(300)
        s.locator('#v7-pv [data-pvb="zonen"]').click(); warte_art(s, "pv-zonen")
        pruefe("Blatt Intensität: fünf Zeilen im 5-Zonen-Modus", s.locator("#v59-ov .pv-zr").count() == 5)
        schliessen(s)
        # Blatt: Zeit
        s.locator('#v7-pv [data-pvb="zeit"]').click(); warte_art(s, "pv-zeit")
        bt = blatt_text(s)
        pruefe("Blatt Zeit: Netto, Brutto, Pausen", all(x in bt for x in ("Netto", "Brutto", "Pausen")), bt[:120])
        pruefe("Blatt Zeit: drei Kennzahlzeilen", s.locator("#v59-ov .pv-kz").count() == 3)
        s.screenshot(path=str(BILDER / "pv-zeit.png"))
        sauber(s, "Blatt Zeit")
        schliessen(s)
        # Blatt: Verlauf
        s.locator('#v7-pv [data-pvb="verlauf"]').click(); warte_art(s, "pv-verlauf")
        wk = s.locator("#v59-ov [data-pvw]")
        pruefe("Blatt Verlauf: Wochensäulen", wk.count() >= 2, str(wk.count()))
        s.screenshot(path=str(BILDER / "pv-verlauf.png"))
        sauber(s, "Blatt Verlauf")
        andere = s.locator("#v59-ov [data-pvw]:not(.akt)").first
        kw = andere.locator("small").inner_text().strip()
        andere.click(); s.wait_for_timeout(500)
        pruefe("Blatt Verlauf: Woche wählen schliesst das Blatt", s.evaluate("() => document.getElementById('v59-ov').hidden"))
        pruefe("Blatt Verlauf: gewählte Woche steht oben", f"KW {kw}" in titel(s), f"{kw} / {titel(s)}")
        # Blatt: So wird gerechnet
        s.locator('#v7-pv [data-pvb="methode"]').click(); warte_art(s, "pv-methode")
        bt = blatt_text(s)
        pruefe("Blatt «So wird gerechnet»: Regeln stehen darin", "Montag bis Sonntag" in bt and "Nicht zuordenbar" in bt, bt[:100])
        sauber(s, "Blatt So wird gerechnet")
        schliessen(s)
        s.screenshot(path=str(BILDER / "planvergleich-ende.png"), full_page=False)

        # ================= Wissen =================
        w = seite_oeffnen(ctx, "wissen")
        w.screenshot(path=str(BILDER / "wissen.png"))
        pruefe("Wissen: Einleitung steht nicht mehr auf der Seite", w.locator("#ws-inhalt .ws-intro").count() == 0)
        pruefe("Wissen: Zeile «Über dieses Wissen»", w.locator("#ws-ueber").count() == 1 and "Über dieses Wissen" in w.locator("#ws-ueber").inner_text())
        pruefe("Wissen: Kapitel stehen unter der Suche", w.locator("#ws-inhalt details.ws-k").count() >= 8)
        w.locator("#ws-ueber").click(); warte_art(w, "wissen-ueber")
        bt = blatt_text(w)
        pruefe("Wissen-Blatt: Einleitung mit Seiler-Link", "Nach welchen Modellen" in bt and w.locator("#v59-ov a.ws-zit").count() == 1, bt[:80])
        pruefe("Wissen-Blatt: Link öffnet ausserhalb", w.locator("#v59-ov a.ws-zit").get_attribute("target") == "_blank")
        w.screenshot(path=str(BILDER / "wissen-blatt.png"))
        sauber(w, "Wissen-Blatt", "#v59-ov .td-wrap")
        w.locator("#v59-ov .btn-zurueck").click(); w.wait_for_timeout(350)
        pruefe("Wissen-Blatt: Zurück schliesst", w.evaluate("() => document.getElementById('v59-ov').hidden"))
        w.locator("#ws-suche").fill("Laktat"); w.wait_for_timeout(300)
        pruefe("Wissen: Suche findet Kapitel", "Kapitel mit" in w.locator("#ws-treffer").inner_text())
        w.locator("#ws-suche").fill("")
        w.locator("#ws-inhalt details.ws-k summary").first.click(); w.wait_for_timeout(300)
        pruefe("Wissen: Kapitel klappt auf", w.locator("#ws-inhalt details.ws-k[open]").count() >= 1)

        # ================= Hell =================
        ch = br.new_context(viewport={"width": 430, "height": 932}, color_scheme="light", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2)
        h = seite_oeffnen(ch, "planvergleich")
        h.screenshot(path=str(BILDER / "planvergleich-hell.png"))
        pruefe("Hell: Kennzahlzeilen sichtbar", h.locator("#v7-pv .pv-kz").first.is_visible())
        h.locator('#v7-pv [data-pvb="zonen"]').click(); warte_art(h, "pv-zonen")
        h.screenshot(path=str(BILDER / "pv-zonen-hell.png"))
        sauber(h, "Hell: Blatt Intensität")
        schliessen(h)
        h2 = seite_oeffnen(ch, "wissen")
        h2.locator("#ws-ueber").click(); warte_art(h2, "wissen-ueber")
        h2.screenshot(path=str(BILDER / "wissen-blatt-hell.png"))
        sauber(h2, "Hell: Wissen-Blatt", "#v59-ov .td-wrap")
        br.close()

    pruefe("Konsole: keine Fehler", not konsole, "; ".join(konsole[:3]))
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
