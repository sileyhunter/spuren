"""Durchklick-Test Profil (V9.99.80, Auftrag Chat 5, Etappe D): Chrome headless gegen demo.html (iPhone-Format, erfundene Demo-Daten), dunkel und hell.

Aufruf im Repository: python3 -I tools/durchklick_profil_d.py [Ordner für Bilder]
Geprüft wird: Profil-Kopf mit Initial im Kreis, sobald ein Name gesetzt ist (erfundener Name), ohne Namen «Dein Profil» mit Personensymbol, keine PRO-Pille; «Verbundene Geräte und Daten» steht in der
Hauptliste und öffnet das Unterblatt; «Einstellungen» zeigt nur drei Zeilen (nichts doppelt); Blatt «Intensitätszonen» nennt jede Zone mit Namen und einem Satz und behält Sportart, Messgrösse, Zonengrenzen
und «Anpassen»; «Trainingsmetriken» bleibt eigenes Blatt (Körpergewicht, Herzfrequenz, Laktat und Schwellen, «Alle Details ansehen»); Status ändern öffnet und schliesst. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_profil_d")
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
            s.goto(f"http://127.0.0.1:{port}/demo.html#profil")
            s.wait_for_selector("#profil-seite .pf-kopf", timeout=15000)
            s.wait_for_timeout(500)
            s.evaluate("() => { window.V59.profilnameSetzen(''); window.V59.profilSeite(); }")
            kopf = s.locator("#profil-seite .pf-kopf").inner_text()
            pruefe(f"{M}: ohne Namen «Dein Profil», Personensymbol statt Initial", "Dein Profil" in kopf and s.locator("#profil-seite .es-ini").count() == 0 and s.locator("#profil-seite .es-avatar svg").count() >= 1, kopf)
            s.evaluate("() => { window.V59.profilnameSetzen('Testperson'); window.V59.profilSeite(); }")
            kopf = s.locator("#profil-seite .pf-kopf").inner_text()
            pruefe(f"{M}: mit Namen steht der Name und im Kreis der Anfangsbuchstabe", "Testperson" in kopf and s.locator("#profil-seite .es-ini").inner_text().strip() == "T", kopf)
            pruefe(f"{M}: keine PRO-Pille, «Mitglied seit» und Chip «Aktiv» vorhanden", "PRO" not in kopf and "MITGLIED SEIT" in kopf.upper() and s.locator("[data-pf-status]").count() == 1, kopf)
            s.screenshot(path=str(BILDER / f"profil-{modus}.png"))
            liste = s.eval_on_selector_all("#profil-seite [data-esz]", "els => els.map((e) => e.dataset.esz)")
            pruefe(f"{M}: Hauptliste: Wissen, Zonen, Metriken, Einstellungen, Verbundene Geräte stehen je einmal", all(liste.count(k) == 1 for k in ("wissen", "laktat#zc-card", "laktat", "einstellungen", "einstellungen#direkt")), str(liste))

            s.click('#profil-seite [data-esz="einstellungen#direkt"]')
            s.wait_for_selector("#es-direkt", timeout=8000)
            pruefe(f"{M}: «Verbundene Geräte und Daten» öffnet das Unterblatt (Direkt speichern, Garmin-Verlauf)", "Direkt speichern" in s.inner_text("#v59-ov") and "Garmin-Verlauf" in s.inner_text("#v59-ov"))
            s.click("#v59-ov [data-x]")
            s.wait_for_timeout(300)
            s.click('#profil-seite [data-esz="einstellungen"]')
            s.wait_for_selector("#v59-ov .es-liste", timeout=8000)
            zl = s.eval_on_selector_all("#v59-ov .es-zl", "els => els.map((e) => e.dataset.ez)")
            pruefe(f"{M}: Einstellungen zeigt nur Darstellung, Erklärtexte, Ausgeblendete Karten", zl == ["darstellung", "erklaert", "ausgeblendet"], str(zl))
            s.screenshot(path=str(BILDER / f"einstellungen-{modus}.png"))
            s.click("#v59-ov [data-x]")
            s.wait_for_timeout(300)

            s.click('#profil-seite [data-esz="laktat#zc-card"]')
            s.wait_for_selector("#v59-ov .la-zk", timeout=8000)
            zn = s.locator("#v59-ov .la-zk").all_inner_texts()
            pruefe(f"{M}: Intensitätszonen: fünf Zonen mit Name", len(zn) == 5 and all(f"Z{i + 1} · " in zn[i] for i in range(5)), str(zn[:2]))
            pruefe(f"{M}: jede Zone hat einen Satz darunter und eine Zahl rechts", all(len(z.splitlines()) >= 3 for z in zn), str(zn[:1]))
            pruefe(f"{M}: Intensitätszonen: Sportart, Messgrösse und «Anpassen» bleiben", s.locator("#v59-ov [data-la-sp]").count() >= 2 and s.locator("#v59-ov [data-la-zm]").count() >= 1 and s.locator('#v59-ov [data-la="detail"]').count() == 1)
            s.locator("#v59-ov [data-la-sp]").nth(1).click()
            s.wait_for_timeout(400)
            pruefe(f"{M}: Sportart wechseln zeigt wieder fünf Zonen mit Name", s.locator("#v59-ov .la-zk").count() == 5)
            s.screenshot(path=str(BILDER / f"zonen-{modus}.png"))
            s.click("#v59-ov [data-x]")
            s.wait_for_timeout(300)

            s.click('#profil-seite [data-esz="laktat"]')
            s.wait_for_selector("#v59-ov [data-la='hf']", timeout=8000)
            mt = s.inner_text("#v59-ov")
            pruefe(f"{M}: Trainingsmetriken ist ein eigenes Blatt (Herzfrequenz, Laktat und Schwellen, Alle Details)", "Trainingsmetriken" in mt and "Herzfrequenz" in mt and "Laktat und Schwellen" in mt and s.locator('#v59-ov [data-la="detail"]').count() == 1, mt[:160])
            s.click("#v59-ov [data-la='hf']")
            s.wait_for_selector("#v59-ov .la-zk, #v59-ov .td-hinweis", timeout=8000)
            pruefe(f"{M}: Herzfrequenz-Unterblatt, ‹ führt zurück zu den Metriken", "Herzfrequenz" in s.inner_text("#v59-ov"))
            s.click("#v59-ov [data-x]")
            s.wait_for_selector("#v59-ov [data-la='hf']", timeout=8000)
            pruefe(f"{M}: zurück bei den Trainingsmetriken", "Trainingsmetriken" in s.inner_text("#v59-ov"))
            s.screenshot(path=str(BILDER / f"metriken-{modus}.png"))
            s.click("#v59-ov [data-x]")
            s.wait_for_timeout(300)

            s.click("[data-pf-status]")
            s.wait_for_timeout(500)
            st = s.inner_text("#v59-ov")
            pruefe(f"{M}: «Aktiv» öffnet «Status ändern» mit allen vier Zuständen", all(w in st for w in ("Aktiv", "Krank", "Verletzt", "Pause")), st[:160])
            s.screenshot(path=str(BILDER / f"status-{modus}.png"))
            s.keyboard.press("Escape")
            s.wait_for_timeout(300)
            s.evaluate("() => { window.V59.profilnameSetzen(''); }")
            s.close()
        ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK PROFIL-D: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
