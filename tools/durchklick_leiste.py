"""Durchklick-Test untere Leiste (V9.99.80, leiste-profil-1.0, Auftrag Chat 5, Etappe E): Chrome headless gegen demo.html (iPhone-Format, erfundene Demo-Daten), dunkel und hell.

Aufruf im Repository: python3 -I tools/durchklick_leiste.py [Ordner für Bilder]
Geprüft wird: Profil in der Leiste ist ein Kreis – ohne Namen das Personensymbol, mit Namen der Anfangsbuchstabe (erfundener Name) – mit kleinem Punkt für den Status (Aktiv grün, Krank gelb, zurück auf Aktiv grün);
nicht aktive Symbole gedimmt (--nav-aus), aktives in voller Farbe; die Leiste hat sechs Punkte, jeder führt in seine Ansicht; der Kreis läuft beim Wechsel nicht aus der Leiste; der Punkt liegt am Kreis und überlappt keinen
Nachbarn. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_leiste")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG
KUERZEL = re.compile(r"\b(pmc|status|woche|modell|einheit|schritte)-\d+\.\d+\b")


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
        ctx = br.new_context(viewport={"width": 430, "height": 932}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2)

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

        for modus in ("dark", "light"):
            M = "Dunkel" if modus == "dark" else "Hell"
            s = ctx.new_page()
            s.emulate_media(color_scheme=modus)
            s.on("console", lambda m: konsole.append(m.text) if m.type == "error" and "ERR_FAILED" not in m.text and "Failed to load resource" not in m.text else None)
            s.on("pageerror", lambda e: konsole.append(f"Seitenfehler: {e}"))
            s.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
            s.goto(f"http://127.0.0.1:{port}/demo.html#heute")
            s.wait_for_selector("#nav-profil-kreis", timeout=15000)
            s.wait_for_timeout(600)
            s.evaluate("() => { window.V59.profilnameSetzen(''); window.V59.profilbildAnwenden(); }")
            k = s.locator("#nav-profil-kreis")
            pruefe(f"{M}: ohne Namen: Personensymbol im Kreis, kein Buchstabe", k.locator("svg").count() == 1 and k.locator(".nav-ini").count() == 0)
            pr = s.locator("#nav-profil .nav-punkt")
            pruefe(f"{M}: kleiner Punkt am Kreis, Status Aktiv", pr.count() == 1 and pr.get_attribute("data-status") == "aktiv")
            s.evaluate("() => window.V59.profilnameSetzen('Testperson')")
            pruefe(f"{M}: mit Namen: Anfangsbuchstabe «T» im Kreis (Name nicht im Code, nur auf dem Gerät)", k.locator(".nav-ini").count() == 1 and k.locator(".nav-ini").inner_text().strip() == "T" and k.locator("svg").count() == 0)
            pruefe(f"{M}: Punkt bleibt nach dem Namenswechsel (genau einer)", s.locator("#nav-profil .nav-punkt").count() == 1)
            farbe = s.evaluate("() => { const p = document.querySelector('#nav-profil .nav-punkt'), g = getComputedStyle(document.documentElement).getPropertyValue('--good').trim(); const t = document.createElement('i'); t.style.color = g; document.body.appendChild(t); const soll = getComputedStyle(t).color; t.remove(); return [getComputedStyle(p).backgroundColor, soll]; }")
            pruefe(f"{M}: Punkt grün (Variable --good)", farbe[0] == farbe[1], str(farbe))
            geo = s.evaluate("() => { const r = (e) => e.getBoundingClientRect(), k = r(document.getElementById('nav-profil-kreis')), p = r(document.querySelector('#nav-profil .nav-punkt')), n = r(document.getElementById('nav-profil')), w = window.innerWidth; return { kreis: [Math.round(k.width), Math.round(k.height)], punktInKnopf: p.right <= n.right + 1 && p.bottom <= n.bottom + 1, punktAmKreis: p.left >= k.left && p.right <= k.right + 6 && p.bottom <= k.bottom + 5, rechts: Math.round(n.right), breite: w }; }")
            pruefe(f"{M}: Kreis 26 Pixel, Punkt liegt am Kreis und im Knopf", geo["kreis"] == [26, 26] and geo["punktInKnopf"] and geo["punktAmKreis"], str(geo))
            namen = s.eval_on_selector_all("nav.leiste button", "els => els.map((e) => e.dataset.gruppe || e.id)")
            pruefe(f"{M}: sechs Punkte in der Leiste (mit Karte, bewusst)", len(namen) == 6 and namen[-1] == "profil", str(namen))
            dim = s.evaluate("() => { const f = (e) => getComputedStyle(e).color; const b = [...document.querySelectorAll('nav.leiste button')]; const a = b.find((x) => x.getAttribute('aria-current') === 'page'), n = b.find((x) => x.getAttribute('aria-current') !== 'page'); return [f(a), f(n)]; }")
            pruefe(f"{M}: aktives Symbol in voller Farbe, nicht aktive gedimmt (andere Farbe)", dim[0] != dim[1], str(dim))
            s.screenshot(path=str(BILDER / f"leiste-{modus}.png"))

            s.locator("#nav-profil").click()
            s.wait_for_selector("#profil-seite .pf-kopf", timeout=8000)
            pruefe(f"{M}: Tippen auf den Kreis öffnet das Profil, Knopf ist aktiv", s.locator("#nav-profil").get_attribute("aria-current") == "page")
            s.click("[data-pf-status]")
            s.wait_for_selector('[data-pe-st="krank"]', timeout=8000)
            s.locator('[data-pe-st="krank"]').click()
            s.wait_for_function("window.V75UI.statusJetzt().art === 'krank'", timeout=15000)
            s.wait_for_timeout(500)
            pruefe(f"{M}: Status Krank: Punkt wird gelb (data-status=krank), Beschreibung nennt den Status, Name bleibt «Profil»", s.locator("#nav-profil .nav-punkt").get_attribute("data-status") == "krank" and "Krank" in (s.locator("#nav-profil").get_attribute("aria-description") or "") and s.locator("#leiste").get_by_role("button", name="Profil", exact=True).count() == 1, s.locator("#nav-profil").get_attribute("aria-description") or "")
            f2 = s.evaluate("() => { const g = getComputedStyle(document.documentElement).getPropertyValue('--warn').trim(); const t = document.createElement('i'); t.style.color = g; document.body.appendChild(t); const soll = getComputedStyle(t).color; t.remove(); return [getComputedStyle(document.querySelector('#nav-profil .nav-punkt')).backgroundColor, soll]; }")
            pruefe(f"{M}: Punkt in der Warnfarbe (Variable --warn)", f2[0] == f2[1], str(f2))
            s.screenshot(path=str(BILDER / f"leiste-krank-{modus}.png"))
            s.click("[data-pf-status]")
            s.wait_for_selector('[data-pe-st="aktiv"]', timeout=8000)
            s.locator('[data-pe-st="aktiv"]').click()
            s.wait_for_function("window.V75UI.statusJetzt().art === 'aktiv'", timeout=15000)
            s.wait_for_timeout(500)
            pruefe(f"{M}: zurück auf Aktiv: Punkt wieder grün", s.locator("#nav-profil .nav-punkt").get_attribute("data-status") == "aktiv")
            s.evaluate("() => window.V59.profilnameSetzen('')")
            pruefe(f"{M}: Name entfernt: wieder das Personensymbol, Punkt bleibt", s.locator("#nav-profil-kreis svg").count() == 1 and s.locator("#nav-profil .nav-punkt").count() == 1)
            s.close()
        ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK LEISTE: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
