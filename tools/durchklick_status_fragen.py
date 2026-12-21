"""Durchklick-Test Status-Rückfragen (V9.99.122, status-sport-1.0 und status-absagen-1.0): Chrome headless gegen demo.html (iPhone-Format dunkel und hell, erfundene Daten).

Aufruf im Repository: python3 -I tools/durchklick_status_fragen.py [Ordner für Bilder]
Geprüft wird: «Verletzt» fragt zuerst «Was geht noch?» (drei Sportarten, Zurück, Weiter); mit «Schwimmen» plant die Seite ab heute nur Schwimmen (ohne Kraft, Eintrag mit Sportarten im Gerät,
Hinweis im Toast); ohne Auswahl kein Training; mit gesperrten Einheiten kommt «Gesperrte Einheiten» (Behalten: bleiben stehen; Absagen: entfernt; Zurück: nichts geändert); Krank fragt nur nach den
gesperrten Einheiten. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_status_fragen")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

PLAN_JS = """(ab) => { const P = window.V64UI, V = window.V64, mo = V.montag(ab), out = {};
  for (const m of [mo, V.addDays(mo, 7)]) { const K = P.kontextFuer(m); const w = (K.wPlan || K.w);
    out[m] = w.tage.filter((t) => t.date >= ab).reduce((n, t) => n + t.einheiten.length, 0); }
  return out; }"""


GESPERRT_JS = """(ab) => { const P = window.V64UI, V = window.V64, out = [];
  for (let i = 0; i < 3; i++) { const mo = V.addDays(V.montag(ab), 7 * i), K = P.kontextFuer(mo), w = (K.wPlan || K.w);
    for (const t of w.tage) if (t.date >= ab) for (const e of t.einheiten) if (e.gesperrt || t.gesperrt) out.push([t.date, e.titel, e.sport]); }
  return out; }"""
EINHEITEN_JS = """(ab) => { const P = window.V64UI, V = window.V64, out = {};
  for (let i = 0; i < 2; i++) { const mo = V.addDays(V.montag(ab), 7 * i), K = P.kontextFuer(mo), w = (K.wPlan || K.w);
    for (const t of w.tage) if (t.date >= ab) for (const e of t.einheiten) out[e.sport] = (out[e.sport] || 0) + 1; }
  return out; }"""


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
        for schema in ("dark", "light"):
            ctx = br.new_context(viewport={"width": 390, "height": 844}, color_scheme=schema, service_workers="block", timezone_id="Europe/Zurich", locale="de-CH")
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
            s.goto(f"http://127.0.0.1:{port}/demo.html")
            s.wait_for_selector("#map canvas", state="attached", timeout=15000)
            s.wait_for_timeout(600)
            tag = "dunkel" if schema == "dark" else "hell"
            heute = s.evaluate("new Date().toLocaleDateString('sv-SE')")

            def status_blatt():
                s.locator("#nav-profil").click()
                s.wait_for_selector("[data-pf-status]", timeout=8000)
                s.locator("[data-pf-status]").click()
                s.wait_for_selector("[data-pe-st]", timeout=8000)

            if schema == "dark":
                # 1. Verletzt → «Was geht noch?»: Zurück lässt alles, wie es war
                vor = s.evaluate(EINHEITEN_JS, heute)
                pruefe("Demo: ab heute hat der Plan Einheiten in mehreren Sportarten", sum(vor.values()) > 3 and "schwimm" in vor, str(vor))
                status_blatt()
                s.locator('[data-pe-st="verletzt"]').click()
                s.wait_for_selector("[data-pe-sp]", timeout=8000)
                ov = s.locator("#v59-ov")
                pruefe("Blatt «Was geht noch?»: Titel, drei Sportarten, keine gewählt, Weiter und Zurück", ov.locator("h2").inner_text().strip() == "Was geht noch?" and ov.locator("[data-pe-sp]").count() == 3
                       and ov.locator('[data-pe-sp][aria-checked="true"]').count() == 0 and ov.locator("[data-pe-so]").count() == 1 and ov.locator("[data-pe-sz]").count() == 1)
                pruefe("Die Zeilen haben Symbolkreis und Auswahlkreis wie im Status-Blatt", ov.locator(".pe-st-sym svg").count() == 3 and ov.locator(".pe-st-kreis").count() == 3)
                s.screenshot(path=str(BILDER / f"was-geht-noch-{tag}.png"))
                ov.locator('[data-pe-sp="schwimm"]').click()
                pruefe("Schwimmen angekreuzt (Haken im Kreis)", ov.locator('[data-pe-sp="schwimm"]').get_attribute("aria-checked") == "true" and ov.locator('[data-pe-sp="schwimm"] .pe-st-kreis svg').count() == 1)
                ov.locator('[data-pe-sp="schwimm"]').click()
                pruefe("Nochmal tippen nimmt es zurück", ov.locator('[data-pe-sp="schwimm"]').get_attribute("aria-checked") == "false" and ov.locator('[data-pe-sp="schwimm"] .pe-st-kreis svg').count() == 0)
                ov.locator("[data-pe-sz]").click()
                s.wait_for_selector("[data-pe-st]", timeout=8000)
                pruefe("Zurück öffnet wieder «Status ändern», der Status bleibt «Aktiv»", s.locator("#v59-ov h2").inner_text().strip() == "Status ändern" and s.evaluate("window.V75UI.statusJetzt().art") == "aktiv")
                # 2. Verletzt, nur Schwimmen
                s.locator('[data-pe-st="verletzt"]').click()
                s.wait_for_selector("[data-pe-sp]", timeout=8000)
                s.locator('[data-pe-sp="schwimm"]').click()
                s.locator("[data-pe-so]").click()
                s.wait_for_function("window.V75UI.statusJetzt().art === 'verletzt'", timeout=15000)
                s.wait_for_timeout(900)
                eintrag = s.evaluate("(() => { const I = window.V5UI && window.V5UI.Inbox; const L = (I && I.data && I.data.planeinstellung) || []; const x = L.filter((e) => e.id === 'pe-status' && e.art === 'verletzt').pop(); return x ? x.sport : null; })()")
                pruefe("Eintrag pe-status im Gerät mit Sportarten [schwimm]", eintrag == ["schwimm"], str(eintrag))
                nach = s.evaluate(EINHEITEN_JS, heute)
                pruefe("Plan ab heute: nur noch Schwimmen, kein Rad, kein Laufen, keine Kraft", set(nach.keys()) == {"schwimm"} and nach["schwimm"] >= 1, str(nach))
                r = s.evaluate("""(ab) => { const P = window.V64UI, V = window.V64, K = P.kontextFuer(V.montag(ab)), v = K.verf(ab); return { sport: v && v.sport, min: v && v.min, quelle: v && v.quelle, frage: !!window.V66UI.frageDaten(V.montag(ab)) }; }""", heute)
                pruefe("Verfügbarkeit heute: nur Schwimmen, Quelle Status, keine Frage «Woche geht nicht auf»", r["sport"] == ["schwimm"] and r["quelle"] == "status" and r["frage"] is False, str(r))
                pruefe("Toast nennt die Sportart", "nur Schwimmen" in (s.locator("#pe-toast").inner_text() if s.locator("#pe-toast").count() else ""), s.locator("#pe-toast").inner_text() if s.locator("#pe-toast").count() else "kein Toast")
                s.screenshot(path=str(BILDER / f"profil-verletzt-schwimmen-{tag}.png"))
                # 3. Verletzt ohne Auswahl: kein Training
                status_blatt()
                s.locator('[data-pe-st="krank"]').click()
                s.wait_for_function("window.V75UI.statusJetzt().art === 'krank'", timeout=15000)
                s.wait_for_timeout(700)
                pruefe("Krank (ohne Rückfrage, keine gesperrten Einheiten): kein Training mehr", sum(s.evaluate(EINHEITEN_JS, heute).values()) == 0)
                status_blatt()
                s.locator('[data-pe-st="verletzt"]').click()
                s.wait_for_selector("[data-pe-sp]", timeout=8000)
                s.locator("[data-pe-so]").click()
                s.wait_for_function("window.V75UI.statusJetzt().art === 'verletzt'", timeout=15000)
                s.wait_for_timeout(700)
                eintrag = s.evaluate("(() => { const I = window.V5UI && window.V5UI.Inbox; const L = (I && I.data && I.data.planeinstellung) || []; const x = L.filter((e) => e.id === 'pe-status' && e.art === 'verletzt').pop(); return x ? ('sport' in x ? x.sport : 'ohne') : null; })()")
                pruefe("«Verletzt» ohne Auswahl: kein Eintrag mit Sportarten, kein Training", eintrag == "ohne" and sum(s.evaluate(EINHEITEN_JS, heute).values()) == 0, str(eintrag))
                status_blatt()
                s.locator('[data-pe-st="aktiv"]').click()
                s.wait_for_function("window.V75UI.statusJetzt().art === 'aktiv'", timeout=15000)
                s.wait_for_timeout(800)
                pruefe("Wieder «Aktiv»: der Plan hat wieder Rad und Laufen", {"rad", "lauf"} <= set(s.evaluate(EINHEITEN_JS, heute).keys()), str(s.evaluate(EINHEITEN_JS, heute)))

            # 4. Gesperrte Einheiten: Behalten / Absagen / Zurück
            def sperre_setzen():
                return s.evaluate("""async (ab) => { const U = window.V66UI, V = window.V64, P = window.V64UI;
                  const mo = V.montag(ab), K = P.kontextFuer(mo), w = (K.wPlan || K.w), t = w.tage.find((x) => x.date >= ab && x.einheiten.some((e) => e.sport === 'rad' || e.sport === 'lauf'));
                  if (!t) return null; const e = t.einheiten.find((x) => x.sport === 'rad' || x.sport === 'lauf'); const f1 = await U.aendern(mo, { art: 'sperren', date: t.date });
                  return { date: t.date, titel: e.titel, uid: e.uid, f: f1 }; }""", heute)
            g = sperre_setzen()
            pruefe(f"Demo ({tag}): ein Tag mit Rad oder Laufen ist gesperrt", bool(g) and not g.get("f"), str(g))
            gs = s.evaluate(GESPERRT_JS, heute)
            pruefe(f"({tag}) Die gesperrten Einheiten stehen im Plan", len(gs) >= 1, str(gs))
            status_blatt()
            s.locator('[data-pe-st="krank"]').click()
            s.wait_for_selector("[data-pe-ga]", timeout=10000)
            ov = s.locator("#v59-ov")
            pruefe(f"({tag}) Krank: sofort «Gesperrte Einheiten» (keine Frage nach Sportarten), Liste mit Titel und Tag", ov.locator("h2").inner_text().strip() == "Gesperrte Einheiten" and ov.locator("[data-pe-sp]").count() == 0
                   and ov.locator(".mp-wahl li").count() >= 1 and g["titel"] in ov.locator(".mp-wahl").inner_text())
            pruefe(f"({tag}) drei Knöpfe: Zurück, Behalten, Absagen", ov.locator("[data-pe-gz]").count() == 1 and ov.locator("[data-pe-gb]").count() == 1 and ov.locator("[data-pe-ga]").count() == 1)
            s.screenshot(path=str(BILDER / f"gesperrt-{tag}.png"))
            ov.locator("[data-pe-gz]").click()
            s.wait_for_selector("[data-pe-st]", timeout=8000)
            pruefe(f"({tag}) Zurück: «Status ändern», nichts geändert, Sperre noch da", s.evaluate("window.V75UI.statusJetzt().art") == "aktiv" and len(s.evaluate(GESPERRT_JS, heute)) == len(gs))
            s.locator('[data-pe-st="krank"]').click()
            s.wait_for_selector("[data-pe-gb]", timeout=10000)
            s.locator("[data-pe-gb]").click()
            s.wait_for_function("window.V75UI.statusJetzt().art === 'krank'", timeout=15000)
            s.wait_for_timeout(900)
            bleibt = s.evaluate(GESPERRT_JS, heute)
            pruefe(f"({tag}) Behalten: Status Krank, die gesperrten Einheiten bleiben stehen (mit ihrer Sperre)", len(bleibt) >= 1, str(bleibt))
            status_blatt()
            s.locator('[data-pe-st="verletzt"]').click()
            s.wait_for_selector("[data-pe-sp]", timeout=8000)
            s.locator('[data-pe-sp="schwimm"]').click()
            s.locator("[data-pe-so]").click()
            s.wait_for_selector("[data-pe-ga]", timeout=10000)
            pruefe(f"({tag}) Verletzt: erst Sportarten, dann die gesperrten Einheiten (nur die, die nicht Schwimmen sind)", s.locator("#v59-ov h2").inner_text().strip() == "Gesperrte Einheiten")
            s.locator("[data-pe-ga]").click()
            s.wait_for_function("window.V75UI.statusJetzt().art === 'verletzt'", timeout=15000)
            s.wait_for_timeout(1200)
            danach = s.evaluate(GESPERRT_JS, heute)
            pruefe(f"({tag}) Absagen: keine gesperrte Einheit mehr ausser Schwimmen", all(x[2] == "schwimm" for x in danach), str(danach))
            pruefe(f"({tag}) Toast nennt die abgesagten Einheiten", "abgesagt" in (s.locator("#pe-toast").inner_text() if s.locator("#pe-toast").count() else ""), s.locator("#pe-toast").inner_text() if s.locator("#pe-toast").count() else "kein Toast")
            ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK STATUS-FRAGEN: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
