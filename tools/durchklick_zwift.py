"""Durchklick-Test «Zwift-Export» (V9.24.1 und V9.24.3, zwift-export-2.0/2.1): Chrome headless gegen demo.html, Intervals.icu wird abgefangen.

Aufruf im Repository: python3 -I tools/durchklick_zwift.py [Ordner für Bilder]
Gerüst (Server, Karten-Attrappe) wie tools/durchklick_zonen.py. Geprüft wird: Einheit-Seite einer Rad-Einheit öffnen → «Export» → oben nur die Wahl Garmin | Zwift, darunter nur das Gewählte (Wahl bleibt gemerkt);
ohne Einrichtung steht im Zwift-Teil nur das offene Einrichten; Schlüssel und FTP speichern (nur im Gerät); Senden schickt eine Anfrage an
intervals.icu mit genau einem Eintrag (Kategorie WORKOUT, Ride, indoor, fester external_id, Workout-Text in Prozent) und danach steht «Gesendet» in der Zeile;
ein zweites Senden ersetzt statt zu verdoppeln (gleicher external_id); lehnt Intervals.icu das Feld «indoor» ab (400), geht es ohne und die Seite sagt es;
401 meldet den Schlüssel; ohne Netz bleibt «Text kopieren» als Ersatz; eine Lauf-Einheit hat im Export-Blatt keinen Zwift-Abschnitt; nichts läuft seitlich über;
keine Konsolenfehler (ausser fehlenden Fremddiensten). Erfundene Daten der Demo und ein erfundener Schlüssel, nichts Echtes. Fehler: Exit-Code 1 und Liste der Schritte."""
import importlib.util
import datetime, json
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_zwift")
BILDER.mkdir(parents=True, exist_ok=True)

_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

CORS = {"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization,content-type", "Access-Control-Allow-Methods": "POST,OPTIONS"}
KEY = "TESTSCHLUESSEL0123456789"          # erfunden

FINDE = """() => {
  const C = window.V5UI.C, V64 = window.V64, P = window.V64UI, heute = C.iso(C.today), out = { rad: null, lauf: null };
  for (let i = 1; i <= 13; i++) {
    const ds = V64.addDays(heute, i), K = P.kontextFuer(V64.montag(ds)), t = K && K.w.tage.find((x) => x.date === ds);
    if (!t || t.rennen) continue;
    for (const e of t.einheiten) {
      if (!out.rad && e.sport === 'rad' && e.art !== 'bibliothek' && e.quelle !== 'bibliothek' && !window.V66.garminGrund(e)) out.rad = { ds, uid: e.uid, titel: e.titel };
      if (!out.lauf && e.sport === 'lauf' && e.quelle !== 'bibliothek' && !window.V66.garminGrund(e)) out.lauf = { ds, uid: e.uid, titel: e.titel };
    }
  }
  return out;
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
        for name, w, h in (("handy", 390, 844), ("desktop", 1280, 800)):
            ctx = br.new_context(viewport={"width": w, "height": h}, color_scheme="dark", service_workers="block")
            ctx.grant_permissions(["clipboard-read", "clipboard-write"], origin=f"http://127.0.0.1:{port}")
            seite = ctx.new_page()
            seite.on("console", lambda m, n=name: konsole.append(f"[{n}] {m.text}") if m.type == "error" and "ERR_FAILED" not in m.text and "Failed to load resource" not in m.text else None)
            seite.on("pageerror", lambda e, n=name: konsole.append(f"[{n}] Seitenfehler: {e}"))
            anfragen, modus = [], {"m": "ok"}

            def fremd(route):
                u, req = route.request.url, route.request
                if u.endswith("maplibre-gl.js"):
                    route.fulfill(status=200, content_type="application/javascript", body=ATTRAPPE)
                elif u.endswith("maplibre-gl.css"):
                    route.fulfill(status=200, content_type="text/css", body="")
                elif "wmts.geo.admin.ch" in u:
                    route.fulfill(status=200, content_type="image/png", body=PNG)
                elif "intervals.icu/api/v1/athlete/" in u:
                    if req.method == "OPTIONS":
                        return route.fulfill(status=204, headers=CORS)
                    body = json.loads(req.post_data or "[]")
                    anfragen.append({"url": u, "auth": req.headers.get("authorization", ""), "body": body})
                    m = modus["m"]
                    if m == "netz":
                        return route.abort()
                    if m == "401":
                        return route.fulfill(status=401, headers=CORS, content_type="application/json", body="{}")
                    if m == "indoor400" and any("indoor" in x for x in body):
                        return route.fulfill(status=400, headers=CORS, content_type="application/json", body='{"error":"unknown field indoor"}')
                    route.fulfill(status=200, headers=CORS, content_type="application/json", body=json.dumps([{"id": 1, "external_id": x.get("external_id")} for x in body]))
                else:
                    route.abort()

            seite.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
            seite.goto(f"http://127.0.0.1:{port}/demo.html")
            seite.wait_for_selector("#map canvas", state="attached", timeout=15000)
            seite.wait_for_timeout(600)
            fund = seite.evaluate(FINDE)
            pruefe(f"{name}: Rad-Einheit in den nächsten 13 Tagen der Demo", bool(fund["rad"]), str(fund))
            if not fund["rad"]:
                continue
            rad = fund["rad"]

            def export_oeffnen(e):
                seite.evaluate("([ds, uid]) => window.V66UI.einheit(ds, uid)", [e["ds"], e["uid"]])
                seite.wait_for_selector(".v73-export[data-v73='export']", timeout=8000)
                seite.locator(".v73-export[data-v73='export']").click()
                seite.wait_for_selector("#v59-ov .v73-export, #v59-ov [data-zwabschnitt], #v59-ov h2", timeout=8000)
                seite.wait_for_timeout(250)
                seite.locator("#v59-ov [data-v73mehr]").click()          # V9.99.128 export-blatt-2.0: Einrichten, Stand und Text hinter «Mehr Optionen»
                seite.wait_for_timeout(100)

            def status():
                p = seite.locator("#v59-ov [data-zwstatus]")
                return p.inner_text() if p.count() and p.is_visible() else ""

            export_oeffnen(rad)
            ov = seite.locator("#v59-ov")
            pruefe(f"{name}: Export-Blatt: Garmin Connect und Zwift als Zeilen, Einzelheiten hinter «Mehr Optionen»", ov.locator("[data-v73gs]").count() == 1 and ov.locator("[data-v73zw]").count() == 1 and ov.locator("[data-zwabschnitt]").count() == 1, ov.inner_text()[:200])
            pruefe(f"{name}: Zwift ohne Einrichtung sagt es in der Zeile", "einrichten" in ov.locator("[data-v73zw]").inner_text(), ov.locator("[data-v73zw]").inner_text())
            pruefe(f"{name}: ohne Einrichtung kein «An Zwift senden»-Knopf, nur das Einrichten (offen)", ov.locator("[data-zwsend]").count() == 0 and ov.locator("details.mp-zw").get_attribute("open") is not None and "Einmal einrichten" in ov.locator("[data-zwabschnitt]").inner_text())
            seite.screenshot(path=str(BILDER / f"{name}-1-export-ungesetzt.png"))

            # FTP ohne Schlüssel → Meldung, nichts gespeichert
            ov.locator("[data-zwftp]").fill("250")
            ov.locator("[data-zwsave]").click()
            pruefe(f"{name}: ohne Schlüssel wird nichts gespeichert", "Schlüssel" in status() and seite.evaluate("localStorage.getItem('in-zwift')") is None, status())
            ov.locator("[data-zwkey]").fill(KEY)
            ov.locator("[data-zwsave]").click()
            seite.wait_for_timeout(150)
            pruefe(f"{name}: gespeichert, Knopf frei", status() == "Gespeichert." and not seite.locator("#v59-ov [data-zwsend]").is_disabled(), status())
            gesp = seite.evaluate("JSON.parse(localStorage.getItem('in-zwift') || '{}')")
            pruefe(f"{name}: Schlüssel und FTP nur im Gerät", gesp.get("key") == KEY and gesp.get("ftp") == 250, str(gesp))
            pruefe(f"{name}: Einrichten klappt zu", seite.locator("#v59-ov details.mp-zw").get_attribute("open") is None)

            # Senden
            seite.locator("#v59-ov [data-zwsend]").click()
            seite.wait_for_function("document.querySelector('#v59-ov [data-zwstatus]') && /Gesendet/.test(document.querySelector('#v59-ov [data-zwstatus]').textContent)", timeout=8000)
            pruefe(f"{name}: eine Anfrage an Intervals.icu", len(anfragen) == 1, str(len(anfragen)))
            a = anfragen[0]
            x = a["body"][0] if a["body"] else {}
            pruefe(f"{name}: URL mit upsert und Athlet 0", a["url"].endswith("/athlete/0/events/bulk?upsert=true"), a["url"])
            pruefe(f"{name}: Anmeldung mit API_KEY", a["auth"].startswith("Basic "), a["auth"][:12])
            pruefe(f"{name}: genau ein Eintrag, nur diese Einheit", len(a["body"]) == 1, str(len(a["body"])))
            pruefe(f"{name}: Eintrag: WORKOUT, Ride, indoor, Tag, external_id", x.get("category") == "WORKOUT" and x.get("type") == "Ride" and x.get("indoor") is True
                   and x.get("start_date_local") == rad["ds"] + "T00:00:00" and str(x.get("external_id", "")).startswith("in-"), json.dumps({k: v for k, v in x.items() if k != "description"}))
            pruefe(f"{name}: Workout-Text in Prozent der FTP, Warmup und Cooldown", "Warmup" in x.get("description", "") and "%" in x.get("description", "") and "Cooldown" in x.get("description", ""), x.get("description", "")[:80])
            pruefe(f"{name}: Zeile zeigt «Gesendet»", "Gesendet" in seite.locator("#v59-ov [data-zwz]").first.inner_text(), seite.locator("#v59-ov [data-zwz]").first.inner_text())
            pruefe(f"{name}: Knopf heisst jetzt «Nochmals an Zwift senden»", "Nochmals" in seite.locator("#v59-ov [data-zwsend]").inner_text())
            pruefe(f"{name}: Erinnerung im Gerät", seite.evaluate("Object.keys(JSON.parse(localStorage.getItem('in-zwift-gesendet') || '{}')).length") == 1)
            seite.screenshot(path=str(BILDER / f"{name}-2-export-gesendet.png"))
            pruefe(f"{name}: Blatt läuft nicht seitlich über", seite.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"))

            # Blatt zu, neu öffnen: Stand bleibt
            seite.keyboard.press("Escape")
            seite.wait_for_timeout(300)
            export_oeffnen(rad)
            pruefe(f"{name}: Zeile Zwift zeigt «Schon in Zwift»", "Schon in Zwift" in ov.locator("[data-v73zw]").inner_text(), ov.locator("[data-v73zw]").inner_text())
            pruefe(f"{name}: nach dem Neuöffnen steht noch «Gesendet»", "Gesendet" in seite.locator("#v59-ov [data-zwz]").first.inner_text())

            # zweites Senden: gleicher external_id (ersetzt statt doppelt)
            seite.locator("#v59-ov [data-zwsend]").click()
            seite.wait_for_timeout(500)
            pruefe(f"{name}: zweites Senden = gleicher external_id", len(anfragen) == 2 and anfragen[1]["body"][0]["external_id"] == x["external_id"], str(len(anfragen)))

            # V9.99.128 export-blatt-2.0: ein Tippen auf die Zeile «Zwift» schliesst das Blatt, sendet und meldet oben
            n0 = len(anfragen)
            seite.locator("#v59-ov [data-v73zw]").click()
            seite.wait_for_function("/bereit/.test((document.querySelector('.meldung-oben.da') || {}).textContent || '')", timeout=8000)
            pruefe(f"{name}: Zeile Zwift: Blatt zu, gesendet, Meldung oben", len(anfragen) == n0 + 1 and not seite.locator("#v59-ov").is_visible(), str(len(anfragen)))
            modus["m"] = "netz"
            export_oeffnen(rad)
            seite.locator("#v59-ov [data-v73zw]").click()
            seite.wait_for_selector(".meldung-oben.da.fehler", timeout=8000)
            pruefe(f"{name}: ohne Netz eine Fehlermeldung oben, kein falsches «gesendet»", "kommt nicht" in seite.locator(".meldung-oben").inner_text(), seite.locator(".meldung-oben").inner_text())
            seite.screenshot(path=str(BILDER / f"{name}-2b-fehler.png"))
            del anfragen[2:]
            modus["m"] = "ok"
            export_oeffnen(rad)

            # Intervals.icu lehnt «indoor» ab → ohne Feld, mit Hinweis
            modus["m"] = "indoor400"
            seite.locator("#v59-ov [data-zwsend]").click()
            seite.wait_for_function("/Ohne Indoor/.test(document.querySelector('#v59-ov [data-zwstatus]').textContent)", timeout=8000)
            pruefe(f"{name}: bei 400 zweiter Versuch ohne «indoor»", len(anfragen) == 4 and "indoor" in anfragen[2]["body"][0] and "indoor" not in anfragen[3]["body"][0], str(len(anfragen)))

            # 401
            modus["m"] = "401"
            seite.locator("#v59-ov [data-zwsend]").click()
            seite.wait_for_function("/lehnt den Schl/.test(document.querySelector('#v59-ov [data-zwstatus]').textContent)", timeout=8000)
            pruefe(f"{name}: 401 sagt «Schlüssel»", "lehnt den Schlüssel ab" in status(), status())

            # Netz weg: Fehlertext und «Text kopieren» geht
            modus["m"] = "netz"
            seite.locator("#v59-ov [data-zwsend]").click()
            seite.wait_for_function("/kommt nicht an Intervals/.test(document.querySelector('#v59-ov [data-zwstatus]').textContent)", timeout=8000)
            pruefe(f"{name}: ohne Netz Hinweis auf «Text kopieren»", "Text kopieren" in status(), status())
            seite.locator("#v59-ov [data-zwcopy]").click()
            seite.wait_for_function("/Text kopiert|Kopieren nicht/.test(document.querySelector('#v59-ov [data-zwstatus]').textContent)", timeout=5000)
            pruefe(f"{name}: Text kopieren meldet sich", "Text kopiert" in status() or "Kopieren nicht möglich" in status(), status())
            try:
                zwischen = seite.evaluate("navigator.clipboard.readText()")
                pruefe(f"{name}: Zwischenablage hat den Workout-Text", "Warmup" in zwischen and "%" in zwischen, zwischen[:60])
            except Exception:
                pass

            # Lauf-Einheit: kein Zwift
            seite.keyboard.press("Escape")
            seite.wait_for_timeout(300)
            if fund["lauf"]:
                export_oeffnen(fund["lauf"])
                pruefe(f"{name}: Lauf hat nur die Zeile Garmin Connect, kein Zwift", seite.locator("#v59-ov [data-v73gs]").count() == 1 and seite.locator("#v59-ov [data-v73zw]").count() == 0 and seite.locator("#v59-ov [data-zwabschnitt]").count() == 0)
                seite.keyboard.press("Escape")
                seite.wait_for_timeout(300)

            # V9.25.0 zwift-auto-1.0: Seite mit eingerichtetem Zugang am Vorabend öffnen → Rad-Einheiten von heute und morgen gehen von selbst
            seite.close()
            vor = datetime.datetime.fromisoformat(rad["ds"]) - datetime.timedelta(days=1)
            ctx.clock.set_fixed_time(vor.replace(hour=20, minute=0))
            auto = ctx.new_page()
            auto.on("pageerror", lambda e, n=name: konsole.append(f"[{n}] Seitenfehler: {e}"))
            auto.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
            auto.add_init_script("if (!localStorage.getItem('in-zwift')) localStorage.setItem('in-zwift', JSON.stringify({key: '%s', ftp: 250}))" % KEY)
            auto.add_init_script("if (!sessionStorage.getItem('dk-frisch')) { sessionStorage.setItem('dk-frisch', '1'); localStorage.removeItem('in-zwift-gesendet'); }")   # früher gesendet (Export-Schritte) zählt hier nicht
            anfragen.clear(); modus["m"] = "ok"
            auto.goto(f"http://127.0.0.1:{port}/demo.html")
            auto.wait_for_selector("#map canvas", state="attached", timeout=15000)
            auto.wait_for_timeout(2500)
            tage = {e["start_date_local"][:10] for a in anfragen for e in a["body"]}
            pruefe(f"{name}: automatisch gesendet beim Öffnen (nur heute und morgen)", len(anfragen) >= 1 and tage <= {vor.date().isoformat(), rad["ds"]}, str(len(anfragen)) + " " + str(tage))
            n1 = len(anfragen)
            auto.reload(); auto.wait_for_selector("#map canvas", state="attached", timeout=15000); auto.wait_for_timeout(2000)
            pruefe(f"{name}: zweites Öffnen sendet nichts nochmals (Fassung schon gesendet)", len(anfragen) == n1, f"{n1} → {len(anfragen)}")
            # V9.26.0 zwift-nacht-1.0: ein Garmin-Auftrag für die Rad-Einheit trägt den fertigen Zwift-Eintrag mit (das Nacht-Update sendet ihn)
            fehl = auto.evaluate("([ds, uid]) => window.V66UI.einheitSenden(ds, uid, 'senden', false)", [rad["ds"], rad["uid"]])
            o = auto.evaluate("([ds]) => { const L = (window.V5UI.Inbox.data.garmin_senden || []).filter((a) => a.id === 'gs-' + ds); return L.length ? L[L.length - 1] : null; }", [rad["ds"]])
            zu = next((u for u in (o or {}).get("einheiten", []) if u.get("uid") == rad["uid"]), {})
            pruefe(f"{name}: Auftrag trägt den Zwift-Eintrag der Rad-Einheit", fehl in (None, "") and bool(zu.get("zwift")) and zu["zwift"]["eintrag"]["external_id"].startswith("in-")
                   and zu["zwift"]["eintrag"]["start_date_local"] == rad["ds"] + "T00:00:00" and "%" in zu["zwift"]["eintrag"]["description"], str(fehl) + " " + str(zu)[:200])
            auto.evaluate("() => { const c = JSON.parse(localStorage.getItem('in-zwift')); c.auto = false; c.x = 1; localStorage.setItem('in-zwift', JSON.stringify(c)); }")
            fehl2 = auto.evaluate("([ds, uid]) => window.V66UI.einheitSenden(ds, uid, 'senden', false)", [rad["ds"], rad["uid"]])
            o2 = auto.evaluate("([ds]) => { const L = (window.V5UI.Inbox.data.garmin_senden || []).filter((a) => a.id === 'gs-' + ds); return L[L.length - 1]; }", [rad["ds"]])
            pruefe(f"{name}: mit abgestelltem Haken trägt der Auftrag keinen Zwift-Eintrag", not any(u.get("zwift") for u in o2.get("einheiten", [])), str(fehl2))
            auto.evaluate("() => { const c = JSON.parse(localStorage.getItem('in-zwift')); c.auto = true; delete c.x; localStorage.setItem('in-zwift', JSON.stringify(c)); }")
            auto.evaluate("() => { const c = JSON.parse(localStorage.getItem('in-zwift')); c.auto = false; localStorage.setItem('in-zwift', JSON.stringify(c)); localStorage.removeItem('in-zwift-gesendet'); }")
            auto.reload(); auto.wait_for_selector("#map canvas", state="attached", timeout=15000); auto.wait_for_timeout(2000)
            pruefe(f"{name}: mit abgestelltem Haken wird nichts gesendet", len(anfragen) == n1, f"{n1} → {len(anfragen)}")
            auto.close()
            ctx.close()
        br.close()
    srv.shutdown()
    ignoriert = ("Unexpected", "net::", "Failed to fetch")   # «Failed to fetch» kommt vom absichtlichen Netz-weg-Schritt
    echte = [k for k in konsole if not any(i in k for i in ignoriert)]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
