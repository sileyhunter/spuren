"""Durchklick-Test «Training planen» mit den Unterstufen FatMax und Sweet Spot in der Demo (V9.18.0, intensitaet-stufen-1.0): Chrome headless gegen demo.html.

Aufruf im Repository: python3 -I tools/durchklick_stufen.py [Ordner für Bilder]
Gerüst wie tools/durchklick_zonen.py. Geprüft (V9.61.0 dazu: Z1 ganz oben mit Marke in jeder Zeile, Symbole in den Kacheln, Trennlinie vor Test, Kopf-Kachel zentriert, «Über»-Karte mit Grenzen, Z1-Vorlage bis Speichern): Blatt «Training planen» → Rad und Lauf zeigen FatMax (eingerückt unter Grundlage) und Sweet Spot (eingerückt unter Tempo · Schwelle);
FatMax-Vorlagen öffnen sich mit Dauerblatt und Profil; Schwimmen zeigt beide nicht; kein Konsolenfehler. Erfundene Daten der Demo. Fehler: Exit-Code 1. """
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_stufen")
BILDER.mkdir(parents=True, exist_ok=True)

_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG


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
        for name, w, h, farbe in (("handy-dunkel", 390, 844, "dark"), ("handy-hell", 390, 844, "light"), ("desktop", 1280, 800, "dark")):
            ctx = br.new_context(viewport={"width": w, "height": h}, color_scheme=farbe, service_workers="block")
            if farbe == "light":
                ctx.add_init_script("document.addEventListener('DOMContentLoaded', () => document.documentElement.setAttribute('data-theme', 'light'));")
            seite = ctx.new_page()
            seite.on("console", lambda m, n=name: konsole.append(f"[{n}] {m.text}") if m.type == "error" and "ERR_FAILED" not in m.text else None)
            seite.on("pageerror", lambda e, n=name: konsole.append(f"[{n}] Seitenfehler: {e}"))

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

            seite.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
            seite.goto(f"http://127.0.0.1:{port}/demo.html")
            seite.wait_for_selector("#map canvas", state="attached", timeout=15000)
            seite.wait_for_timeout(600)
            morgen = seite.evaluate("(() => { const d = new Date(); d.setDate(d.getDate() + 2); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })()")
            for sp, erwartet in (("rad", True), ("lauf", True), ("schwimm", False)):
                seite.evaluate("(a) => window.V66UI.hinzufuegen(a[0], () => {})", [morgen])
                seite.wait_for_timeout(250)
                seite.locator(f'[data-mpsp="{sp}"]').click()
                seite.wait_for_timeout(250)
                stufen = seite.locator(".mp-stufen li").all_inner_texts()
                unter = seite.locator(".mp-stufen li.mp-unter").count()
                pruefe(f"{name}: {sp} Stufen", len(stufen) >= 2, str(stufen))
                hat = any("FatMax" in t for t in stufen) and any("Sweet Spot" in t for t in stufen)
                pruefe(f"{name}: {sp} {'mit' if erwartet else 'ohne'} FatMax und Sweet Spot", hat == erwartet, str(stufen))
                pruefe(f"{name}: {sp} Unterstufen gekennzeichnet", unter == (2 if erwartet else 0), f"{unter}")
                if erwartet:
                    eingerueckt = seite.evaluate("(() => { const a = document.querySelector('.mp-stufen li.mp-unter'), b = document.querySelector('.mp-stufen li:not(.mp-unter)'); return a.getBoundingClientRect().left - b.getBoundingClientRect().left; })()")
                    pruefe(f"{name}: {sp} alle Stufen auf einer Linie (wie enduco, seit V9.99.127 ohne Einzug)", abs(eingerueckt) < 1, str(eingerueckt))
                    pruefe(f"{name}: {sp} Blatt läuft nicht seitlich über", seite.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"))
                    seite.locator('.mp-stufen li.mp-unter button').first.click()      # FatMax
                    seite.wait_for_timeout(250)
                    vorl = seite.locator(".mp-vorlage").all_inner_texts()
                    pruefe(f"{name}: {sp} FatMax-Vorlagen", len(vorl) >= 2 and all("FatMax" in v for v in vorl), str(vorl))
                    seite.locator(".mp-vorlage").first.click()
                    seite.wait_for_timeout(300)
                    pruefe(f"{name}: {sp} Dauerblatt öffnet", seite.locator("#v59-ov-h").count() >= 1)
                    if sp == "rad" and name == "handy-dunkel":
                        seite.screenshot(path=str(BILDER / f"{name}-{sp}-dauer.png"))
                    # V9.61.0 z1-stufe-1.0 · intensitaet-marke-1.0 · planen-layout-1.0: Z1 ganz oben, Marke der Zone, «Über»-Karte mit Grenzen, Kopf-Kachel, Speichern
                    seite.reload(); seite.wait_for_selector("#map canvas", state="attached", timeout=15000); seite.wait_for_timeout(500)
                    seite.evaluate("(a) => window.V66UI.hinzufuegen(a[0], () => {})", [morgen]); seite.wait_for_timeout(250)
                    seite.locator(f'[data-mpsp="{sp}"]').click(); seite.wait_for_timeout(300)
                    erste = seite.locator(".mp-stufen li button.mp-stufe").first
                    pruefe(f"{name}: {sp} Z1 steht ganz oben", "Z1 · Regeneration" in erste.inner_text(), erste.inner_text())
                    pruefe(f"{name}: {sp} Marke der Stufe Z1", erste.locator(".zmarke").inner_text().strip() == "Z1")
                    marken = seite.locator(".mp-stufen .mp-stufe .zmarke").all_inner_texts()
                    pruefe(f"{name}: {sp} jede Stufenzeile mit Zone (ausser Test)", len(marken) == seite.locator(".mp-stufen .mp-stufe:not([data-mpst='test'])").count(), str(marken))
                    pruefe(f"{name}: {sp} Symbole in den Kacheln", seite.locator(".mp-stufen .mp-st-kachel:not(.bib) svg").count() == seite.locator(".mp-stufen .mp-stufe").count())
                    pruefe(f"{name}: {sp} Trennlinie vor Test", seite.locator(".mp-stufen li.mp-trenner + li button[data-mpst='test']").count() == 1)
                    kopf = seite.evaluate("(() => { const k = document.querySelector('.mp-kopf-kachel').getBoundingClientRect(); return Math.abs((k.left + k.right) / 2 - window.innerWidth / 2); })()")
                    pruefe(f"{name}: {sp} Kopf zentriert mit Kachel", kopf < 3, str(kopf))
                    erste.click(); seite.wait_for_timeout(300)
                    vorl = seite.locator(".mp-vorlage").all_inner_texts()
                    pruefe(f"{name}: {sp} Z1: genau eine Vorlage mit Marke Z1", len(vorl) == 1 and "Z1" in vorl[0], str(vorl))
                    pruefe(f"{name}: {sp} Sport-Symbol vor dem Vorlagennamen", seite.locator(".mp-vorlage .mp-sp-i svg").count() == 1)
                    karte = seite.locator(".mp-ueber-karte")
                    pruefe(f"{name}: {sp} «Über» als Karte mit deinen Grenzen", karte.count() == 1 and "deine grenzen" in karte.inner_text().lower(), karte.inner_text() if karte.count() else "")
                    pruefe(f"{name}: {sp} Blatt ohne seitlichen Überlauf", seite.evaluate("(() => { const o = document.querySelector('#v59-ov'); const W = window.innerWidth; return ![...o.querySelectorAll('*')].some(e => { const r = e.getBoundingClientRect(); return r.width > 0 && e.closest('svg') === null && (r.right > W + 1 || r.left < -1); }); })()"))
                    if name == "handy-dunkel": seite.screenshot(path=str(BILDER / f"{name}-{sp}-z1.png"))
                    seite.locator(".mp-vorlage").first.click(); seite.wait_for_timeout(300)
                    regler = seite.locator("input[data-mpdauer]")
                    pruefe(f"{name}: {sp} Z1: Dauerbereich", (regler.get_attribute("min"), regler.get_attribute("max")) == (("30", "120") if sp == "rad" else ("30", "60")), f"{regler.get_attribute('min')}–{regler.get_attribute('max')}")
                    pruefe(f"{name}: {sp} Z1: Marke im Dauerblatt", seite.locator("[data-mpmarke] .zmarke").inner_text().strip() == "Z1")
                    seite.locator("[data-mpok]").click(); seite.wait_for_timeout(700)
                    pruefe(f"{name}: {sp} Z1 gespeichert, keine Fehlermeldung", not seite.locator("[data-mpfehler]:not([hidden])").count())
                    seite.evaluate("(d) => window.APP.tagBlatt(d)", morgen); seite.wait_for_timeout(700)
                    zeile = seite.locator("#v59-ov .tb-e", has_text="Grundlage (Z1)" if sp == "rad" else "Lauf locker (Z1)")
                    pruefe(f"{name}: {sp} Marke Z1 in der Zeile des Tagesblatts", zeile.count() == 1 and zeile.locator(".zmarke").inner_text().strip() == "Z1" and "(Z1)" in zeile.inner_text(), zeile.all_inner_texts().__str__())
                    # V9.62.0 stufentest-vorlage-1.0: Stufentest als Vorlage mit Profil und roten Laktat-Strichen, Einheit-Seite mit den Stufen
                    seite.reload(); seite.wait_for_selector("#map canvas", state="attached", timeout=15000); seite.wait_for_timeout(500)
                    seite.evaluate("(a) => window.V66UI.hinzufuegen(a[0], () => {})", [morgen]); seite.wait_for_timeout(250)
                    seite.locator(f'[data-mpsp="{sp}"]').click(); seite.wait_for_timeout(300)
                    seite.locator(".mp-stufen button[data-mpst='test']").click(); seite.wait_for_timeout(300)
                    tv = seite.locator(".mp-vorlage", has_text="Stufentest")
                    pruefe(f"{name}: {sp} Stufentest als Vorlage in der Liste", tv.count() == 1, str(seite.locator(".mp-vorlage").all_inner_texts()))
                    n_lak = 13 if sp == "rad" else 8
                    pruefe(f"{name}: {sp} Profil mit {n_lak} roten Laktat-Strichen in der Liste", tv.locator("svg.mit-lak line.profil-lak").count() == n_lak, str(tv.locator("svg line").count()))
                    pruefe(f"{name}: {sp} Profil nicht mehr grau (Stufen steigen)", seite.evaluate("(() => { const r = [...document.querySelectorAll('.mp-vorlage svg.mit-lak rect')]; const h = r.map((x) => +x.getAttribute('height')); return h.length >= 8 && Math.max(...h) > 1.8 * Math.min(...h) && h[h.length - 2] > h[2]; })()"))
                    if name == "handy-dunkel": seite.screenshot(path=str(BILDER / f"{name}-{sp}-test-liste.png"))
                    tv.click(); seite.wait_for_timeout(300)
                    pruefe(f"{name}: {sp} Dauerblatt der Test-Vorlage (feste Dauer) öffnet", seite.locator("#v59-ov-h").count() >= 1)
                    if name == "handy-dunkel": seite.screenshot(path=str(BILDER / f"{name}-{sp}-test-dauer.png"))
                    seite.locator("[data-mpok]").click(); seite.wait_for_timeout(700)
                    pruefe(f"{name}: {sp} Stufentest gespeichert, keine Fehlermeldung", not seite.locator("[data-mpfehler]:not([hidden])").count())
                    seite.evaluate("(d) => window.APP.tagBlatt(d)", morgen); seite.wait_for_timeout(700)
                    zeile = seite.locator("#v59-ov .tb-e", has_text="Rad-Stufentest" if sp == "rad" else "Lauf-Stufentest")
                    pruefe(f"{name}: {sp} Stufentest im Tagesblatt, Marke «Test»", zeile.count() == 1 and zeile.locator(".zmarke").inner_text().strip() == "Test", zeile.all_inner_texts()[0] if zeile.count() else "")
                    zeile.click(); seite.wait_for_selector(".v73-ab", timeout=8000); seite.wait_for_timeout(400)
                    n_schr = 16 if sp == "rad" else 17
                    pruefe(f"{name}: {sp} Einheit-Seite: {n_schr} Schritte (Einfahren, Stufen, Pausen, Ausfahren)", seite.locator(".v73-schritte > li.v73-s, .v73-s").count() == n_schr, str(seite.locator(".v73-s").count()))
                    ziele = seite.locator(".v73-ziel").all_inner_texts()
                    pruefe(f"{name}: {sp} Einheit-Seite: Zielwerte je Stufe", any("160 W" in z for z in ziele) if sp == "rad" else any("10,3 km/h" in z for z in ziele) and any("17,3 km/h" in z for z in ziele), str(ziele[:4]))
                    pruefe(f"{name}: {sp} Einheit-Seite: der Test geht an Garmin wie jede Einheit (V9.64.0, keine Sperre «geht nicht an Garmin»)",
                           "geht nicht an Garmin" not in seite.inner_text("body") and "Test-Workouts" not in seite.inner_text("body"))
                    pruefe(f"{name}: {sp} Einheit-Seite: Profil mit {n_lak} roten Strichen", seite.locator(".v73-ab svg.mit-lak line.profil-lak").count() == n_lak)
                    pruefe(f"{name}: {sp} Einheit-Seite ohne seitlichen Überlauf", seite.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"))
                    if name == "handy-dunkel":
                        seite.locator(".v73-ab svg.mit-lak").first.scroll_into_view_if_needed(); seite.wait_for_timeout(300)
                        seite.screenshot(path=str(BILDER / f"{name}-{sp}-test-seite.png"))
                    if name == "handy-hell": seite.screenshot(path=str(BILDER / f"{name}-{sp}-test-liste-hell.png"))
                seite.evaluate("document.querySelectorAll('.v59-ov, .ov, [data-mpz]').forEach(() => {}); history.length")
                seite.reload(); seite.wait_for_selector("#map canvas", state="attached", timeout=15000); seite.wait_for_timeout(500)
            ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "maplibre" not in k.lower()]
    pruefe("Konsole ohne Fehler", not echte, " | ".join(echte[:5]))
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("  FEHLER:", f)
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
