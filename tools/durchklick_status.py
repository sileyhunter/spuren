"""Durchklick-Test Status (V9.99.1, status-1.0): Chrome headless gegen demo.html (iPhone-Format dunkel, erfundene Daten).

Aufruf im Repository: python3 -I tools/durchklick_status.py [Ordner für Bilder]
Geprüft wird: Profil → Chip «Aktiv ›» → Blatt «Status» mit vier Wahlen → «Krank»: Chip in Warnfarbe, ab heute kein Training in der Verfügbarkeit (auch in einer späteren Woche),
keine Frage «Woche geht nicht auf», Eintrag «pe-status» im Gerät; wieder «Aktiv»: Chip zurück, Verfügbarkeit wieder die der Standardwoche. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_status")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

PLAN_JS = """(ab) => { const P = window.V64UI, V = window.V64, mo = V.montag(ab), out = {};
  for (const m of [mo, V.addDays(mo, 7)]) { const K = P.kontextFuer(m); const w = (K.wPlan || K.w);
    out[m] = w.tage.filter((t) => t.date >= ab).reduce((n, t) => n + t.einheiten.length, 0); }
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
        ctx = br.new_context(viewport={"width": 390, "height": 844}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH")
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

        s.locator("#nav-profil").click()
        s.wait_for_selector("[data-pf-status]", timeout=8000)
        chip = s.locator("[data-pf-status]")
        pruefe("Profil: Chip «Aktiv», nicht hervorgehoben", chip.inner_text().strip() == "Aktiv" and "an" not in (chip.get_attribute("class") or "").split())
        s.screenshot(path=str(BILDER / "profil-aktiv.png"))
        chip.click()
        s.wait_for_selector("[data-pe-st]", timeout=8000)
        z = s.locator("[data-pe-st]")
        pruefe("Blatt: vier Wahlen, Aktiv gewählt", z.count() == 4 and z.nth(0).get_attribute("aria-checked") == "true" and z.nth(1).get_attribute("aria-checked") == "false")
        s.screenshot(path=str(BILDER / "blatt-status.png"))
        ov = s.locator("#v59-ov")
        pruefe("Blatt «Status ändern» (V9.99.12): Titel ohne Symbol, vier Symbolkreise links, Auswahlkreis rechts (nur Aktiv mit Haken)", ov.locator("h2").inner_text().strip() == "Status ändern" and ov.locator(".blatt-titel svg").count() == 0
               and ov.locator(".pe-st-sym svg").count() == 4 and ov.locator(".pe-st-kreis").count() == 4 and ov.locator(".pe-st-kreis svg").count() == 1 and ov.locator('[data-pe-st="aktiv"] .pe-st-kreis svg').count() == 1)
        pruefe("Unten: Zurück-Knopf statt «Schliessen»", ov.locator(".blatt-fuss .btn-zurueck").count() == 1 and "Schliessen" not in ov.locator(".blatt-fuss").inner_text())
        ov.locator("[data-pe-z]").click()
        s.wait_for_function("document.querySelectorAll('[data-pe-st]').length === 0", timeout=8000)
        pruefe("Zurück schliesst das Blatt, der Status bleibt «Aktiv»", s.locator("[data-pf-status]").inner_text().strip() == "Aktiv")
        chip.click()
        s.wait_for_selector("[data-pe-st]", timeout=8000)
        heute = s.evaluate("new Date().toLocaleDateString('sv-SE')")
        vor = s.evaluate(PLAN_JS, heute)
        pruefe("Demo: vor dem Status hat die Woche Einheiten", sum(vor.values()) > 0, str(vor))
        s.locator('[data-pe-st="krank"]').click()
        s.wait_for_function("window.V75UI.statusJetzt().art === 'krank'", timeout=15000)
        s.wait_for_timeout(600)
        st = s.evaluate("window.V75UI.statusJetzt()")
        pruefe("Status Krank ab heute gespeichert", st["art"] == "krank" and len(st["ab"] or "") == 10, str(st))
        pruefe("Blatt zu, Chip zeigt «Krank» in Warnfarbe", s.locator("[data-pe-st]").count() == 0 and s.locator("[data-pf-status]").inner_text().strip() == "Krank" and "an" in (s.locator("[data-pf-status]").get_attribute("class") or "").split())
        eintrag = s.evaluate("(() => { const I = window.V5UI && window.V5UI.Inbox; const L = (I && I.data && I.data.planeinstellung) || []; return L.filter((x) => x.id === 'pe-status' && x.art === 'krank').length; })()")
        pruefe("Eintrag pe-status im Gerät", eintrag == 1, str(eintrag))
        s.screenshot(path=str(BILDER / "profil-krank.png"))
        # Verfügbarkeit: heute, morgen und eine Woche später – kein Training; gestern unverändert
        r = s.evaluate("""(() => {
          const P = window.V64UI, V = window.V64, ab = window.V75UI.statusJetzt().ab, add = (d, n) => V.addDays(d, n), mo = V.montag(ab);
          const K = P.kontextFuer(mo), K2 = P.kontextFuer(add(mo, 7));
          return { heute: K.verf(ab) && K.verf(ab).min, morgen: K.verf(add(ab, 1)) && K.verf(add(ab, 1)).min, spaeter: K2.verf(add(mo, 9)) && K2.verf(add(mo, 9)).min, tag: !!K.verf.statusTag, frage: !!window.V66UI.frageDaten(mo) };
        })()""")
        pruefe("Verfügbarkeit: heute, morgen und nächste Woche kein Training", r["heute"] == 0 and r["morgen"] == 0 and r["spaeter"] == 0 and r["tag"], str(r))
        pruefe("keine Frage «Woche geht nicht auf»", r["frage"] is False and s.locator(".fz-wahl").count() == 0, str(r))
        nach = s.evaluate(PLAN_JS, st["ab"])
        pruefe("Plan: ab heute keine Einheiten mehr, in dieser und der nächsten Woche", sum(nach.values()) == 0, str(nach))
        # wieder Aktiv
        s.locator("[data-pf-status]").click()
        s.wait_for_selector("[data-pe-st]", timeout=8000)
        pruefe("Blatt: Krank gewählt, Hinweis «Seit …»", s.locator('[data-pe-st="krank"]').get_attribute("aria-checked") == "true" and "Seit" in s.locator('[data-pe-st="krank"]').inner_text())
        s.locator('[data-pe-st="aktiv"]').click()
        s.wait_for_function("window.V75UI.statusJetzt().art === 'aktiv'", timeout=15000)
        s.wait_for_timeout(600)
        wieder = s.evaluate(PLAN_JS, st["ab"])
        pruefe("Wieder Aktiv: die nächste Woche hat wieder ihre Einheiten", list(wieder.values())[-1] == list(vor.values())[-1] > 0, str(wieder) + " / " + str(vor))
        pruefe("Chip wieder «Aktiv»", s.locator("[data-pf-status]").inner_text().strip() == "Aktiv" and "an" not in (s.locator("[data-pf-status]").get_attribute("class") or "").split())
        r2 = s.evaluate("(ab) => { const P = window.V64UI, V = window.V64, mo = V.montag(ab); const K = P.kontextFuer(V.addDays(mo, 7)); return { statusTag: !!K.verf.statusTag }; }", st["ab"])
        pruefe("Verfügbarkeit ohne Status-Hülle", r2["statusTag"] is False, str(r2))
        s.screenshot(path=str(BILDER / "profil-wieder-aktiv.png"))
        # V9.99.13: Plan-Kopfzeile mit Status-Chip, Sonderphase mit «Krank»
        s.locator('[data-gruppe="plan"]').first.click()
        s.wait_for_selector("[data-pstatus]", timeout=8000)
        pc = s.locator("[data-pstatus]")
        pruefe("Plan-Kopfzeile: dritter Chip mit Symbolkreis, «Aktiv», nicht hervorgehoben", pc.inner_text().strip() == "Aktiv" and pc.locator(".pe-st-sym svg").count() == 1 and "an" not in (pc.get_attribute("class") or "").split() and s.locator(".ph-chips .ph-chip").count() == 3)
        s.screenshot(path=str(BILDER / "plan-chip-aktiv.png"))
        s.locator("[data-sonder]").click()
        s.wait_for_selector('[data-sp="krank"]', timeout=8000)
        pruefe("Sonderphase: vier Zeilen (Lager, Urlaub, Rennen, Krank), «Krank» zuletzt mit gelbem Kreis", s.locator(".sp-liste button").count() == 4 and s.locator(".sp-liste li").nth(3).inner_text().strip() == "Krank" and s.locator(".sp-k.krank svg").count() == 1)
        s.screenshot(path=str(BILDER / "sonderphase-krank.png"))
        s.locator('[data-sp="krank"]').click()
        s.wait_for_selector("[data-pe-st]", timeout=8000)
        pruefe("«Krank» öffnet «Status ändern» mit vier Wahlen, Aktiv gewählt", s.locator("#v59-ov h2").inner_text().strip() == "Status ändern" and s.locator("[data-pe-st]").count() == 4 and s.locator('[data-pe-st="aktiv"]').get_attribute("aria-checked") == "true")
        s.locator("[data-pe-z]").click()
        s.wait_for_selector('[data-sp="krank"]', timeout=8000)
        pruefe("Zurück im Statusblatt führt zur Sonderphase zurück", s.locator(".sp-liste button").count() == 4)
        s.locator('[data-sp="krank"]').click()
        s.wait_for_selector("[data-pe-st]", timeout=8000)
        s.locator('[data-pe-st="krank"]').click()
        s.wait_for_function("window.V75UI.statusJetzt().art === 'krank'", timeout=15000)
        s.wait_for_timeout(800)
        pc = s.locator("[data-pstatus]")
        pruefe("Krank über die Sonderphase gesetzt: Blatt zu, Plan-Chip «Krank» (hervorgehoben)", s.locator("[data-pe-st]").count() == 0 and pc.inner_text().strip() == "Krank" and "an" in (pc.get_attribute("class") or "").split())
        s.screenshot(path=str(BILDER / "plan-chip-krank.png"))
        pc.click()
        s.wait_for_selector("[data-pe-st]", timeout=8000)
        s.locator('[data-pe-st="aktiv"]').click()
        s.wait_for_function("window.V75UI.statusJetzt().art === 'aktiv'", timeout=15000)
        s.wait_for_timeout(800)
        pruefe("Über den Plan-Chip wieder «Aktiv»", s.locator("[data-pstatus]").inner_text().strip() == "Aktiv" and "an" not in (s.locator("[data-pstatus]").get_attribute("class") or "").split())
        s.locator("#nav-profil").click()
        s.wait_for_selector("[data-pf-status]", timeout=8000)
        k = s.locator(".pf-kopf")
        pruefe("Profil-Kopf: Titel mit Stift, Kapitälchen-Zeile, Chip mit Symbolkreis, Foto und Name öffnen das Profil-Blatt", k.locator(".pf-titel b").inner_text().strip() == "Dein Profil" and k.locator(".pf-titel small").count() == 1 and k.locator("[data-pf-status] .pe-st-sym svg").count() == 1 and k.locator(".pf-av-b[data-pf-profil]").count() == 1 and k.locator(".pf-name-b[data-pf-profil]").count() == 1 and k.locator("[data-pb=wahl]").count() == 0)
        s.screenshot(path=str(BILDER / "profil-kopf.png"))
        ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK STATUS: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
