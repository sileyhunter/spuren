"""Durchklick-Test Vorlagen aus Enduco (V9.39.0, enduco-vorlagen-1.0).

Aufruf im Repository: python3 -I tools/durchklick_vorlagen.py [Ordner für Bilder]
Chrome headless gegen demo.html (erfundene Daten; die Bibliothek wird nur im Speicher der Seite angelegt), Gerüst wie tools/durchklick_stufen.py. Geprüft wird: Plan → Training planen →
Schwimmen → «Vorlagen aus Enduco» zeigt gleiche Workouts nur einmal; die Suche findet eine Übung im Aufbau; das Detail zeigt Strecken, Übung, Stil und Hilfsmittel und läuft nicht
seitlich über; «Einplanen» legt die Einheit in Mein Plan; «Senden» trägt die Kopie aus den Schritten im Auftrag mit; Rad zeigt Zone und Ziel je Schritt. Fehler: Exit-Code 1."""
import importlib.util
import json
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_vorlagen")
BILDER.mkdir(parents=True, exist_ok=True)

_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

SCHW = [{"type": "warmup", "description": "Warm Up | Recovery | 02:34min/100m", "end_condition": "distance", "end_condition_value": 100, "secondary_target_type": "swim.css.offset",
         "secondary_target_value_low": 0.18, "stroke_type": "free"},
        {"type": "repeat", "end_condition": "iterations", "end_condition_value": 2, "repeat_count": 2, "step_count": 2, "steps": [
            {"type": "other", "description": "½Lanes | Enten-Paddeln | Endurance | 04:44min/100m", "end_condition": "distance", "end_condition_value": 50,
             "secondary_target_type": "swim.css.offset", "secondary_target_value_low": 0.48, "stroke_type": "free", "equipment_type": "fins"},
            {"type": "rest", "description": "Break: 5s", "end_condition": "fixed.rest", "end_condition_value": 5}]},
        {"type": "cooldown", "description": "Cool Down | Recovery", "end_condition": "distance", "end_condition_value": 100, "stroke_type": "free"}]
RAD = [{"type": "warmup", "end_condition": "time", "end_condition_value": 600, "target_type": "power.zone", "target_value_low": 100, "target_value_high": 150},
       {"type": "repeat", "end_condition": "iterations", "end_condition_value": 3, "repeat_count": 3, "step_count": 2, "steps": [
           {"type": "interval", "end_condition": "time", "end_condition_value": 240, "target_type": "power.zone", "target_value_low": 300, "target_value_high": 340,
            "secondary_target_type": "cadence", "secondary_target_value_low": 90, "secondary_target_value_high": 110},
           {"type": "rest", "end_condition": "time", "end_condition_value": 120}]}]


def bib():
    def w(wid, titel, sport, erstellt, kern, steps, dauer, pool=None, geloescht=None):
        v = {"ab": erstellt, "gesehen": "2026-12-01", "kern_h": kern, "steps": steps, "dauer_s": dauer, "text_h": "t" + str(wid)}
        if pool:
            v["pool_m"] = pool
        d = {"wid": str(wid), "titel": titel, "sport": sport, "erstellt": erstellt, "versionen": [v], "termine": []}
        if geloescht:
            d["geloescht"] = geloescht
        return d
    W = [w(9101, "Testschwimmen Paddel", "schwimm", "2026-10-01", "k1", SCHW, 1800, 25), w(9102, "Testschwimmen Paddel", "schwimm", "2026-10-08", "k1", SCHW, 1800, 25, "2026-12-03"),
         w(9103, "Testrad Intervalle", "rad", "2026-10-02", "k2", RAD, 3600)]
    return {"v": "bib-1.1", "workouts": {x["wid"]: x for x in W}, "texte": {"t" + x["wid"]: "Eigener Testtext " + x["wid"] for x in W}, "stand": "2026-12-03", "liste_stand": "2026-12-03"}


def main():
    fehler, schritte, konsole = [], [], []

    def pruefe(name, ok, info=""):
        schritte.append(name)
        if not ok:
            fehler.append(f"{name} {info}".strip())

    srv = socketserver.TCPServer(("127.0.0.1", 0), Still)
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"], headless=True)
        ctx = br.new_context(viewport={"width": 390, "height": 844}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH")
        seite = ctx.new_page()
        seite.on("console", lambda m: konsole.append(m.text) if m.type == "error" and "ERR_FAILED" not in m.text and "Failed to load resource" not in m.text else None)
        seite.on("pageerror", lambda e: konsole.append(f"Seitenfehler: {e}"))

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
        seite.wait_for_timeout(800)
        seite.evaluate("(b) => { window.V5UI.C.D.enduco_bib = b; }", bib())
        morgen = seite.evaluate("(() => { const d = new Date(); d.setDate(d.getDate() + 2); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })()")

        def zur_bibliothek(sp):
            seite.evaluate("(a) => window.V66UI.hinzufuegen(a[0], () => {})", [morgen])
            seite.wait_for_timeout(250)
            seite.locator(f'[data-mpsp="{sp}"]').click()
            seite.wait_for_timeout(250)
            seite.locator("[data-mpbibl]").click()
            seite.wait_for_timeout(250)

        # 1. Schwimmen: gleiche Workouts nur einmal, Titel des Blattes
        zur_bibliothek("schwimm")
        pruefe("Blatt heisst «Vorlagen aus Enduco»", "Vorlagen aus Enduco" in seite.locator("#v59-ov-h").inner_text())
        zeilen = seite.locator("[data-mpbl] .mp-zeile").all_inner_texts()
        pruefe("zwei gleiche Workouts = eine Vorlage, mit «2× gespeichert»", len(zeilen) == 1 and "2× gespeichert" in zeilen[0], str(zeilen))
        # 2. Suche nach einer Übung im Aufbau
        seite.locator("[data-mpq]").fill("enten")
        seite.wait_for_timeout(200)
        pruefe("Suche findet die Übung «Enten-Paddeln»", seite.locator("[data-mpbl] .mp-zeile").count() == 1)
        seite.locator("[data-mpq]").fill("gibtesnicht")
        seite.wait_for_timeout(200)
        pruefe("Suche ohne Treffer: «Nichts gefunden»", "Nichts gefunden" in seite.locator("[data-mpbl]").inner_text())
        seite.locator("[data-mpq]").fill("")
        seite.wait_for_timeout(200)
        # 3. Detail
        seite.locator("[data-mpbl] .mp-zeile").first.click()
        seite.wait_for_timeout(300)
        auf = seite.locator(".mp-aufbau li").all_inner_texts()
        pruefe("Aufbau zeigt Strecke, Übung, Hilfsmittel und Pause", any("Enten-Paddeln" in t and "Flossen" in t and "50 m" in t for t in auf) and any(t.startswith("Pause 5 s") for t in auf) and "2×" in auf, str(auf))
        kopf = seite.locator("#v59-ov-h + .sub").inner_text()
        pruefe("Detail nennt Summe (Dauer, Strecke, Becken)", "0:30:00" in kopf and "300 m" in kopf and "25-m-Becken" in kopf, kopf)
        detail = seite.locator(".mp-neu, .v59-ov").last.inner_text() if seite.locator(".mp-neu, .v59-ov").count() else seite.locator("body").inner_text()
        pruefe("Detail nennt die Übung und das Hilfsmittel", "Enten-Paddeln" in detail and "Hilfsmittel: Flossen" in detail, detail[:300])
        pruefe("Detail ohne seitliches Überlaufen", seite.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"))
        pruefe("Detail ohne den Volltext von Enduco (Texte eigen)", "Eigener Testtext" not in seite.locator("body").inner_text())
        pruefe("Detail ohne Hinweis «nicht mehr da»: die gezeigte Vorlage ist die, die in Garmin noch da ist (9101)", "nicht mehr da" not in detail, detail[:300])
        seite.screenshot(path=str(BILDER / "detail-schwimm.png"))
        # 4. Einplanen und Senden
        seite.locator("[data-mpok]").click()
        seite.wait_for_timeout(700)
        uid = seite.evaluate("""(d) => { const W = window.V5UI.Inbox.data.planwoche || []; for (const w of W) { const t = (w.tage || {})[d]; for (const e of (t && t.einheiten) || []) if (e.quelle === 'bibliothek') return e.uid; } return null; }""", morgen)
        pruefe("Einheit «Testschwimmen Paddel» liegt in Mein Plan (quelle bibliothek)", bool(uid), str(uid))
        if uid:
            seite.evaluate("(a) => window.V66UI.einheitSenden(a[0], a[1], 'senden')", [morgen, uid])
            seite.wait_for_timeout(700)
            e0 = seite.evaluate("(d) => { const A = (window.V5UI.Inbox.data.garmin_senden || []).filter((a) => a.date === d); const a = A[A.length - 1]; return a && a.einheiten && a.einheiten[0] || null; }", morgen)
            ok = bool(e0) and e0.get("quelle") == "bibliothek" and e0.get("wid") == 9101 and "ersatz" in e0
            pruefe("Auftrag: Bibliothek mit Workout-ID (9101) und Kopie («ersatz») aus den Schritten", ok, json.dumps(e0)[:300] if e0 else "kein Auftrag")
            if ok:
                w = e0["ersatz"]["workout"]
                pruefe("Kopie: Becken 25 m, Name wie Enduco, Kennung am Ende, Paddel-Übung mit Flossen", w["poolLength"] == 25 and w["workoutName"] == "Testschwimmen Paddel" and w["description"].endswith("]") and "[IN " + uid in w["description"]
                       and "fins" in json.dumps(w), json.dumps(w)[:200])
        # 5. Rad: Zone und Ziel je Schritt
        seite.evaluate("document.querySelector('[data-mpz]') && document.querySelector('[data-mpz]').click()")
        seite.reload(); seite.wait_for_selector("#map canvas", state="attached", timeout=15000); seite.wait_for_timeout(500)
        seite.evaluate("(b) => { window.V5UI.C.D.enduco_bib = b; }", bib())
        zur_bibliothek("rad")
        seite.locator("[data-mpbl] .mp-zeile").first.click()
        seite.wait_for_timeout(300)
        auf = seite.locator(".mp-aufbau li").all_inner_texts()
        pruefe("Rad: Zeit, Wort, Ziel in Watt und Kadenz je Schritt", any("min · Einfahren" in t and " W" in t for t in auf) and any("Belastung" in t and "300–340 W" in t and "Kadenz 90–110" in t for t in auf) and any("Erholung" in t for t in auf), str(auf))
        seite.screenshot(path=str(BILDER / "detail-rad.png"))
        pruefe("keine Konsolenfehler", not konsole, "; ".join(konsole[:5]))
        br.close()
    srv.shutdown()
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("  FEHLER:", f)
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
