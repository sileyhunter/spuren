"""Durchklick-Test Urlaub (V9.99.21, urlaub-1.0): Chrome headless gegen demo.html (iPhone-Format, erfundene Daten).

Aufruf im Repository: python3 -I tools/durchklick_urlaub.py [Ordner für Bilder]
Geprüft wird: Plan → Sonderphase → Urlaub: leere Liste, Pille «Hinzufügen» (V9.99.76: Zeilen Start und Ende, Notiz als Karte) mit Start, Ende und Notiz (Vorschau «N Tage ohne Training»), Speichern; die Liste zeigt den Urlaub mit Notiz;
die Tage im Urlaub haben in Mein Plan keine Einheit, die Tage davor schon; die Planeinstellungen nennen den Urlaub in der Zeile «Urlaub»; Ändern und Löschen; ungültige Eingabe
(Ende vor Start) zeigt den Grund. Fehler: Exit-Code 1."""
import importlib.util
import json
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_urlaub")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

# Einheiten der Woche ab heute (Datum → Anzahl), aus Mein Plan der Demo
EINHEITEN = """() => { const h = new Date().toLocaleDateString('sv-SE'), out = {};
  for (let w = 0; w < 3; w++) { const mo = window.V78.montag(new Date(Date.now() + w * 7 * 864e5).toLocaleDateString('sv-SE')), st = window.V66UI.stand(mo);
    if (st) for (const x of st.liste) out[x.date] = (out[x.date] || 0) + 1; }
  return JSON.stringify(out); }"""


def tag(offset):
    import datetime
    return (datetime.date.today() + datetime.timedelta(days=offset)).isoformat()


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
        s.goto(f"http://127.0.0.1:{port}/demo.html#plan")
        s.wait_for_selector("[data-sonder]", state="visible", timeout=15000)
        s.wait_for_timeout(1000)
        vor = json.loads(s.evaluate(EINHEITEN))
        von, bis = tag(3), tag(5)
        pruefe("Demo: an den Tagen des geplanten Urlaubs steht Training", any(vor.get(tag(i)) for i in (3, 4, 5)), str(vor))

        # Sonderphase → Urlaub
        s.click("[data-sonder]")
        s.wait_for_selector('[data-sp="urlaub"]', timeout=8000)
        pruefe("Sonderphase nennt «Urlaub»", "Urlaub" in s.locator('[data-sp="urlaub"]').inner_text())
        s.screenshot(path=str(BILDER / "sonderphase.png"))
        s.click('[data-sp="urlaub"]')
        s.wait_for_selector("[data-ur-neu]", timeout=8000)
        pruefe("leere Liste, Pille «Hinzufügen»", s.locator("[data-ur]").count() == 0 and "Hinzufügen" in s.locator("[data-ur-neu]").inner_text())
        s.click("[data-ur-neu]")
        s.wait_for_selector("[data-peok]", timeout=8000)
        zl = s.locator(".pe-zl")
        pruefe("Urlaub planen: zwei Zeilen Start und Ende", zl.count() == 2 and "Start" in zl.nth(0).inner_text() and "Ende" in zl.nth(1).inner_text(), zl.all_inner_texts().__str__())
        pruefe("Urlaub planen: Ende zeigt «wählen», solange kein Datum gesetzt ist", "wählen" in zl.nth(1).inner_text(), zl.nth(1).inner_text())
        pruefe("Urlaub planen: Notiz als Karte mit Platzhalter", s.locator(".pe-notizk").count() == 1 and "Füg eine Notiz hinzu" in (s.get_attribute("[data-pen]", "placeholder") or ""))
        pruefe("Urlaub planen: roter Symbolknopf zum Löschen nur beim Ändern (neu: keiner)", s.locator("[data-pe-weg]").count() == 0)
        # ungültig: Ende vor Start
        s.fill("[data-pev]", bis)
        s.fill("[data-peb]", von)
        s.dispatch_event("[data-peb]", "change")
        s.wait_for_timeout(200)
        pruefe("Ende vor Start: Vorschau nennt den Grund", "liegt vor" in s.locator("[data-pe-wirkung]").inner_text(), s.locator("[data-pe-wirkung]").inner_text())
        s.click("[data-peok]")
        pruefe("Ende vor Start: nichts gespeichert, Fehler sichtbar", s.locator("[data-pef]").is_visible() and "liegt vor" in s.locator("[data-pef]").inner_text())
        # gültig
        s.fill("[data-pev]", von)
        s.fill("[data-peb]", bis)
        s.dispatch_event("[data-peb]", "change")
        pruefe("Korrektur blendet den Fehler aus", not s.locator("[data-pef]").is_visible())
        s.fill("[data-pen]", "Ferien in den Bergen")
        s.wait_for_timeout(200)
        pruefe("Urlaub planen: Zeilen zeigen die gewählten Tage statt «wählen»", "wählen" not in zl.nth(1).inner_text() and zl.nth(1).inner_text().strip() != zl.nth(0).inner_text().strip(), zl.all_inner_texts().__str__())
        w = s.locator("[data-pe-wirkung]").inner_text()
        pruefe("Vorschau: 3 Tage ohne Training", w.startswith("3 Tage ohne Training"), w)
        s.screenshot(path=str(BILDER / "urlaub-planen.png"))
        s.click("[data-peok]")
        s.wait_for_selector("[data-ur]", timeout=10000)
        txt = s.locator("[data-ur]").first.inner_text()
        pruefe("Liste zeigt den Urlaub mit Notiz", "Ferien in den Bergen" in txt, txt)
        s.screenshot(path=str(BILDER / "liste.png"))
        # Plan: Tage im Urlaub frei, Tage davor nicht
        s.wait_for_timeout(1500)
        nach = json.loads(s.evaluate(EINHEITEN))
        pruefe("Mein Plan: keine Einheit an den Urlaubstagen", not any(nach.get(tag(i)) for i in (3, 4, 5)), str({tag(i): nach.get(tag(i)) for i in (3, 4, 5)}))
        pruefe("Mein Plan: die Tage vor dem Urlaub bleiben", any(nach.get(tag(i)) for i in (0, 1, 2)) or any(nach.get(tag(i)) for i in (6, 7, 8, 9)), str(nach))
        # ändern: Antippen, Ende um einen Tag verlängern
        s.click("[data-ur]")
        s.wait_for_selector("[data-peok]", timeout=8000)
        pruefe("Ändern: roter Löschknopf mit Beschriftung vorhanden", s.locator("[data-pe-weg][aria-label=\"Urlaub löschen\"]").count() == 1)
        pruefe("Ändern: Felder gefüllt", s.input_value("[data-pev]") == von and s.input_value("[data-peb]") == bis and s.input_value("[data-pen]") == "Ferien in den Bergen")
        s.fill("[data-peb]", tag(6))
        s.dispatch_event("[data-peb]", "change")
        s.click("[data-peok]")
        s.wait_for_selector("[data-ur]", timeout=10000)
        pruefe("Ändern: neues Ende in der Liste", tag(6).split("-")[2].lstrip("0") in s.locator("[data-ur]").first.inner_text())
        # Löschen
        s.click("[data-ur]")
        s.wait_for_selector("[data-pe-weg]", timeout=8000)
        s.click("[data-pe-weg]")
        s.wait_for_timeout(2500)
        fertig = json.loads(s.evaluate(EINHEITEN))
        pruefe("Löschen: an den Tagen steht wieder Training", any(fertig.get(tag(i)) for i in (3, 4, 5)), str(fertig))
        ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK URLAUB: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
