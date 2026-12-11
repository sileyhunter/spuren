"""Durchklick-Test Einstellungen (V9.99.22, einstellungen-ordnung-1.0): Chrome headless gegen demo.html (iPhone-Format, erfundene Daten).

Aufruf im Repository: python3 -I tools/durchklick_einstellungen.py [Ordner für Bilder]
Geprüft wird: Profil zeigt Ressourcen, Training, Allgemein mit je einer Zeile je Ziel; «Einstellungen» öffnet das Blatt mit Daten, Darstellung und ausgeblendeten Karten ohne
Zeilen, die das Profil schon hat (Planeinstellungen, Trainingszonen, Labor …); «Verbundene Geräte und Daten» öffnet dasselbe Blatt; Schliessen. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_einstellungen")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

NUR_IM_PROFIL = ["Planeinstellungen", "Trainingszonen", "Laktat und Schwellen", "Testkalender", "Trainingsmodell", "Labor öffnen", "Methodische Grundlagen", "Enduco-Datenbestand"]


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
        s.wait_for_selector("#leiste", state="visible", timeout=15000)
        s.wait_for_timeout(800)
        s.click('#leiste [data-gruppe="profil"]')
        s.wait_for_selector("#profil-seite [data-esz]", timeout=8000)
        ziele = s.eval_on_selector_all("#profil-seite [data-esz]", "els => els.map(e => e.dataset.esz)")
        pruefe("Profil: jedes Ziel einmal", len(ziele) == len(set(ziele)), str(ziele))
        titel = s.eval_on_selector_all("#profil-seite h3", "els => els.map(e => e.textContent.trim())")
        pruefe("Profil: Ressourcen, Training, Allgemein", titel == ["Ressourcen", "Training", "Allgemein"], str(titel))
        text = s.inner_text("#profil-seite")
        for t in ("Intensitätszonen", "Trainingsmetriken", "Labor", "Enduco-Datenbestand", "Einstellungen"):
            pruefe(f"Profil nennt «{t}»", t in text)
        for t in ("Planeinstellungen", "Testkalender", "Trainingsmodell"):       # V9.99.24: wie bei enduco nur unter Plan → Plan verwalten
            pruefe(f"Profil nennt «{t}» nicht mehr", t not in text)
        s.screenshot(path=str(BILDER / "profil.png"))
        for ziel in ("einstellungen", "einstellungen#direkt"):
            s.click(f'#profil-seite [data-esz="{ziel}"]')
            s.wait_for_selector("#es-bed", timeout=8000)
            blatt = s.inner_text("#v59-ov")
            pruefe(f"Blatt via {ziel}: Daten, Darstellung, ausgeblendete Karten", all(x in blatt for x in ("Direkt speichern", "Garmin-Verlauf", "Design und Erklärtexte", "Ausgeblendete Karten")))
            pruefe(f"Blatt via {ziel}: keine Zeilen des Profils", not any(x in blatt for x in NUR_IM_PROFIL), str([x for x in NUR_IM_PROFIL if x in blatt]))
            pruefe(f"Blatt via {ziel}: keine Profil-Zeilen als Knöpfe", s.locator("#v59-ov [data-esz]").count() == 0)
            # Kästchen und Text stehen nebeneinander (nicht Kästchen über dem Text)
            lage = s.evaluate("""() => [...document.querySelectorAll('#v59-ov .es > label.row, #v59-ov .es-l label.row')].map(l => { const c = l.querySelector('input'), t = l.querySelector('span'); if (!c || !t) return null; const a = c.getBoundingClientRect(), b = t.getBoundingClientRect(); return Math.abs((a.top + a.height / 2) - (b.top + 10)) < 24 && a.right <= b.left + 2; }).filter(x => x !== null)""")
            pruefe(f"Blatt via {ziel}: Kästchen links vom Text ({len(lage)} Zeilen)", len(lage) > 0 and all(lage), str(lage))
            if ziel == "einstellungen":
                s.screenshot(path=str(BILDER / "einstellungen.png"))
            s.click("#v59-ov [data-x]")
            s.wait_for_timeout(300)
            pruefe(f"Schliessen via {ziel}", s.locator("#es-bed").count() == 0 or not s.locator("#es-bed").is_visible())
        ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK EINSTELLUNGEN: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
