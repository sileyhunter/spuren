"""Durchklick «Skitour, Langlauf, Traillauf in der Verfügbarkeit» (V9.99.133, verfuegbarkeit-draussen-2.0): Chrome gegen demo.html, iPhone-Format, dunkel und hell, erfundene Daten

Aufruf im Repository: python3 -I tools/durchklick_verfuegbarkeit_draussen.py [Ordner für Bilder]
 1. «Woche einstellen»: Skifahrer am Dienstag klappt Skitour, Langlauf, Traillauf, Wandern auf; Langlauf wählen → Sportarten aus, Regler = Dauer; nichts läuft über.
 2. Unter 1 h bleibt der Regler auf 1 h, eine Aktivität je Tag; speichern → Ergebnisliste; am Dienstag steht genau die eingestellte Dauer in Grundlage, höchstens zwei Einheiten je Tag; «Verwerfen» stellt alles her.
 3. Tagesblatt: Langlauf wählen speichert sofort, die Seite der Einheit nennt die Verfügbarkeit, «Entfernen» nimmt ihn weg; Rad antippen hebt «nur draussen» auf.
 4. Standardwoche: Samstag Skitour; die Wochen danach haben samstags genau diese Skitour (Erholungswoche höchstens 2 h).
Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_verfuegbarkeit_draussen")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)

WOCHE = """(mo) => { const K = window.V64UI.kontextFuer(mo); return (K.wPlan || K.w).tage.map((t) => ({ date: t.date, erh: !!K.w.erholung, e: t.einheiten.map((e) => ({ id: e.id, sport: e.sport, dauer: e.dauer, art: e.art, dr: e.draussen || null, zone: e.zone || null })) })); }"""
KURZ = "(W) => W.map((t) => t.date + ':' + t.e.map((e) => e.id + '/' + e.dauer).sort().join('+')).join(' ')"
LAYOUT = """(sel) => { const W = innerWidth; return { quer: document.documentElement.scrollWidth <= W + 1,
  k: [...document.querySelectorAll(sel)].filter((b) => b.offsetParent).map((b) => { const r = b.getBoundingClientRect(); return { t: b.textContent.trim(), h: Math.round(r.height), w: Math.round(r.width), rechts: r.right <= W + 0.5, ab: !!b.textContent.trim() && b.scrollWidth > b.clientWidth + 1 }; }) }; }"""


def main():
    fehler, schritte, konsole = [], [], []

    def pruefe(name, ok, info=""):
        schritte.append(name)
        if not ok:
            fehler.append(f"{name} {info}".strip())

    srv = socketserver.TCPServer(("127.0.0.1", 0), _dk.Still)
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"], headless=True)
        for breite, thema in ((393, "dark"), (360, "light")):
            ctx = br.new_context(viewport={"width": breite, "height": 852}, device_scale_factor=2, color_scheme=thema, service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", has_touch=True)
            s = ctx.new_page()
            s.on("pageerror", lambda e: konsole.append(str(e)))

            def fremd(route):
                u = route.request.url
                if u.endswith("maplibre-gl.js"):
                    route.fulfill(status=200, content_type="application/javascript", body=_dk.ATTRAPPE)
                elif u.endswith("maplibre-gl.css"):
                    route.fulfill(status=200, content_type="text/css", body="")
                else:
                    route.abort()

            s.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
            s.goto(f"http://127.0.0.1:{port}/demo.html")
            s.wait_for_selector("#map canvas", state="attached", timeout=15000)
            s.wait_for_timeout(600)
            if thema == "light":
                s.evaluate("() => document.documentElement.setAttribute('data-theme','light')")
            wo = f"{breite} {thema}"
            bild = lambda n: s.screenshot(path=str(BILDER / f"{breite}-{thema}-{n}.png"))
            mo = s.evaluate("() => window.V64.addDays(window.V64.montag(window.V5UI.C.iso(window.V5UI.C.today)), 7)")
            tag = lambda i: s.evaluate("([m, i]) => window.V64.addDays(m, i)", [mo, i])
            di, sa = tag(1), tag(5)
            woche = lambda m=None: s.evaluate(WOCHE, m or mo)
            vor = s.evaluate(KURZ, woche())
            gut = lambda L: L["quer"] and L["k"] and all(k["rechts"] and not k["ab"] and k["h"] >= 34 for k in L["k"])

            def regler(li, wert):
                li.locator("[data-wer]").evaluate("(e, v) => { e.value = String(v); e.dispatchEvent(new Event('input', { bubbles: true })); }", wert)

            s.evaluate("(m) => window.V92UI.wocheEinstellen(m, {})", mo)
            s.wait_for_selector("#v59-ov [data-wedr]", timeout=8000)
            li = s.locator("#v59-ov [data-we='1']")
            pruefe(f"{wo}: Regler steht neben den Sportarten", s.evaluate("() => [...document.querySelectorAll('#v59-ov .we-zeile')].every((z) => { const a = z.querySelector('.we-sp').getBoundingClientRect(), r = z.querySelector('.we-r').getBoundingClientRect(); return r.top < a.bottom && r.left >= a.right && r.width >= 95; })"))
            pruefe(f"{wo}: Skifahrer an jedem Tag, Auswahl zugeklappt", s.locator("#v59-ov [data-wedr]").count() == 7 and s.locator("#v59-ov [data-wedrz]:visible").count() == 0)
            bild("1-zu")
            li.locator("[data-wedr]").click()
            pruefe(f"{wo}: Auswahl offen mit vier Aktivitäten", li.locator("[data-wedrx]:visible").all_inner_texts() == ["Skitour", "Langlauf", "Traillauf", "Wandern"], str(li.locator("[data-wedrx]").all_inner_texts()))
            li.locator("[data-wedrx='skitour']").click()
            pruefe(f"{wo}: Skitour schlägt 3 h vor", li.locator("[data-wer]").input_value() == "12" and "3" in li.locator("[data-wewert]").inner_text(), li.inner_text())
            li.locator("[data-wedrx='langlauf']").click()
            t = li.inner_text()
            pruefe(f"{wo}: nur eine Aktivität, Langlauf 1 h 30, Sportarten aus, Satz dazu", li.locator("[data-wedrx][aria-pressed='true']").count() == 1 and li.locator("[data-wesp][aria-pressed='true']").count() == 0 and li.locator("[data-wer]").input_value() == "6" and "Grundlage" in t, t)
            regler(li, 2)
            pruefe(f"{wo}: nicht unter 1 h", li.locator("[data-wer]").input_value() == "4" and "1" in li.locator("[data-wewert]").inner_text())
            regler(li, 7)
            L = s.evaluate(LAYOUT, "#v59-ov [data-wedrx], #v59-ov [data-wedr], #v59-ov [data-wesp]")
            pruefe(f"{wo}: nichts läuft über", gut(L), str(L)[:500])
            li.scroll_into_view_if_needed()
            bild("2-langlauf")
            li.locator("[data-wesp='rad']").click()
            pruefe(f"{wo}: Rad antippen hebt «nur draussen» auf", li.locator("[data-wedrx][aria-pressed='true']").count() == 0 and li.locator("[data-wesp='rad'][aria-pressed='true']").count() == 1)
            li.locator("[data-wedrx='langlauf']").click()
            regler(li, 7)
            s.locator("[data-weans='sport']").click()
            pruefe(f"{wo}: «Nach Sportart» nennt den Tag und sperrt ihn", "Di: nur Langlauf" in s.locator("[data-wewunsch]").inner_text() and s.locator(f"[data-wewd='{di}']:not([disabled])").count() == 0)
            s.locator("[data-weans='tag']").click()
            s.locator("[data-weok]").click()
            s.wait_for_selector("#v59-ov [data-k4ev]", timeout=10000)
            s.wait_for_timeout(300)
            bild("3-ergebnis")
            W1 = woche()
            pruefe(f"{wo}: am Dienstag genau 1 h 45 Langlauf in Grundlage", [(e["dr"], e["dauer"], e["zone"]) for e in W1[1]["e"]] == [("langlauf", 105, "z2")], str(W1[1]))
            pruefe(f"{wo}: höchstens zwei Einheiten je Tag, sonst nichts draussen", all(len([e for e in x["e"] if e["art"] != "koppel"]) <= 2 for x in W1) and sum(1 for x in W1 for e in x["e"] if e["dr"]) == 1, str(W1)[:600])
            s.locator("#v59-ov [data-k4ev]").click()
            s.wait_for_timeout(700)
            nach = s.evaluate(KURZ, woche())
            pruefe(f"{wo}: Verwerfen stellt die Woche wieder her", nach == vor, f"{vor} / {nach}")
            # Tagesblatt: speichert sofort
            s.evaluate("(d) => window.APP.tagBlatt(d)", di)
            s.wait_for_selector("#v59-ov [data-tbvfsp]", timeout=8000)
            s.locator("#v59-ov [data-tbvfsp]").click()
            L = s.evaluate(LAYOUT, "#v59-ov [data-tbvfd], #v59-ov [data-tbvfc]")
            pruefe(f"{wo}: Tagesblatt – vier Aktivitäten, nichts läuft über", gut(L) and s.locator("[data-tbvfd]:visible").count() == 4, str(L)[:500])
            s.locator("#v59-ov [data-tbvfd='langlauf']").click()
            s.wait_for_function("(d) => window.V64UI.kontextFuer(window.V64.montag(d)).verf(d)?.draussen", arg=di, timeout=8000)
            s.wait_for_timeout(700)
            t = s.locator("#v59-ov").inner_text()
            pruefe(f"{wo}: Tagesblatt – Langlauf steht da, Satz dazu", [e["dr"] for e in woche()[1]["e"]] == ["langlauf"] and "Langlauf, 1" in t and "Grundlage" in t and "Gespeichert" in t, t[:600])
            s.locator("#v59-ov [data-tbvf]").scroll_into_view_if_needed()
            bild("4-tagesblatt")
            s.evaluate("(d) => { const t = window.V64UI.kontextFuer(window.V64.montag(d)).w.tage.find((x) => x.date === d); window.V59.schliessen(); window.V73UI.plan(d, t.einheiten[0].uid, {}); }", di)
            s.wait_for_selector("[data-akentf]", state="attached", timeout=8000)
            s.wait_for_timeout(500)
            t = s.locator(".v73-inhalt").first.inner_text()
            pruefe(f"{wo}: Einheit nennt die Verfügbarkeit und was sie ersetzt", "Aus deiner Verfügbarkeit" in t and "ersetzt" in t, t[:900])
            s.locator("[data-akentf]").scroll_into_view_if_needed()
            bild("5-einheit")
            s.locator("[data-akentf]").click()
            s.wait_for_timeout(700)
            pruefe(f"{wo}: Entfernen nimmt ihn weg", not woche()[1]["e"], str(woche()[1]))
            s.evaluate("() => { try { window.V73UI.schliessen && window.V73UI.schliessen(); } catch (e) { } try { window.V59.schliessen(); } catch (e) { } }")
            s.evaluate("(d) => window.APP.tagBlatt(d)", di)
            s.wait_for_selector("#v59-ov [data-tbvfsp]", timeout=8000)
            s.locator("#v59-ov [data-tbvfsp]").click()
            s.locator("#v59-ov [data-tbvfd='langlauf']").click()
            s.wait_for_timeout(1200)
            pruefe(f"{wo}: Tagesblatt – abgewählt: wieder alle Sportarten, die Woche wie vorher", s.evaluate("(d) => !window.V64UI.kontextFuer(window.V64.montag(d)).verf(d)?.draussen", di) and s.evaluate(KURZ, woche()) == vor, s.evaluate(KURZ, woche()) + " / " + vor)
            s.evaluate("() => window.V59.schliessen()")
            # Standardwoche
            s.evaluate("() => window.V92UI.wocheEinstellen(null, { standard: true })")
            s.wait_for_selector("#v59-ov [data-wedr]", timeout=8000)
            ls = s.locator("#v59-ov [data-we='5']")
            ls.locator("[data-wedr]").click()
            ls.locator("[data-wedrx='skitour']").click()
            regler(ls, 16)
            ls.scroll_into_view_if_needed()
            bild("6-standard")
            s.locator("[data-weok]").click()
            s.wait_for_timeout(1200)
            for k in (0, 7, 14, 21):
                m = s.evaluate("([m, k]) => window.V64.addDays(m, k)", [mo, k])
                x = s.evaluate("(m) => { const K = window.V64UI.kontextFuer(m); return { r: K.w.tage.some((t) => t.rennen || t.vorRennen), kurz: !!(K.w.erholung || K.w.taper), e: (K.wPlan || K.w).tage[5].einheiten.map((e) => [e.draussen || e.id, e.dauer]) }; }", m)
                pruefe(f"{wo}: Standardwoche + {k} Tage: samstags Skitour", x["r"] or [e for e in x["e"] if e[0] == "skitour"] == [["skitour", 120 if x["kurz"] else 240]], str(x))
            s.evaluate("(m) => window.V92UI.wocheEinstellen(m, {})", mo)
            s.wait_for_selector("#v59-ov [data-wedr]", timeout=8000)
            pruefe(f"{wo}: Einzelne Woche zeigt den Standard", s.locator("#v59-ov [data-we='5'] [data-wedrx='skitour'][aria-pressed='true']:visible").count() == 1)
            ctx.close()
        br.close()
    srv.shutdown()
    pruefe("keine Fehler auf der Konsole", not konsole, "; ".join(konsole[:3]))
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    print("DURCHKLICK VERFÜGBARKEIT DRAUSSEN:", "bestanden" if not fehler else "NICHT BESTANDEN")
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
