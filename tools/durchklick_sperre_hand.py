"""Durchklick-Test Sperre und Woche annehmen (V9.99.116, sperre-hand-1.0, woche-akzeptieren-1.0): Chrome headless gegen demo.html (iPhone-Format, dunkel und hell, erfundene Daten).

Aufruf im Repository: python3 -I tools/durchklick_sperre_hand.py [Ordner für Bilder]
Geprüft wird im Browser (derselbe Code wie auf dem iPhone):
1. Tagesblatt eines kommenden Tages: «Tag sperren» → der Tag ist gesperrt, «Training planen» steht weiter da, der Hinweis sagt «Von Hand änderst du hier alles».
2. Kalender → Bearbeiten: an zwei gesperrten Tagen haben die Einheiten Griff und Schloss; eine Einheit lässt sich von einem gesperrten auf den anderen gesperrten Tag verschieben
   (Blatt «Verschieben» nennt beide Tage, Ergebnisliste «Akzeptieren»), beide Tage bleiben gesperrt; ✕ nimmt alles zurück (Woche wie vorher).
3. Einheit-Seite eines gesperrten Tages: keine Meldung «im Tagesblatt entsperren»; «Workout bearbeiten» → «Löschen» (zweimal tippen) entfernt die Einheit, der Tag bleibt gesperrt.
4. «Anpassen» der Woche: der gesperrte Tag bleibt, wie er war; die Frage «Die Woche geht nicht auf» kommt nicht von selbst.
Fehler: Exit-Code 1 und Liste der Schritte."""
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_sperre_hand")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG
KEIN_MUELL = re.compile(r"NaN|undefined|Infinity|\[object")

# Zwei kommende Tage derselben Woche mit je einer Einheit, die sich verschieben lässt (keine Test-, Kurs- oder Draussen-Einheit, kein Renntag)
FINDE = """() => { const C = window.V5UI.C, V = window.V64, P = window.V64UI, h = C.iso(C.today), out = [];
  for (let w = 0; w < 4 && !out.length; w++) {
    const mo = V.addDays(V.montag(h), 7 * w), K = P.kontextFuer(mo); if (!K) continue;
    const ok = K.w.tage.filter((t) => t.date > h && !t.rennen && t.einheiten.some((e) => !['test', 'kurs', 'draussen'].includes(e.art) && !e.test && e.quelle !== 'bibliothek' && ['rad', 'lauf', 'schwimm'].includes(e.sport)));
    if (ok.length >= 2) { const a = ok[0], b = ok[1], e = a.einheiten.find((x) => !['test', 'kurs', 'draussen'].includes(x.art) && !x.test && x.quelle !== 'bibliothek' && ['rad', 'lauf', 'schwimm'].includes(x.sport));
      out.push({ mo, a: a.date, b: b.date, uid: e.uid, titel: e.titel }); }
  }
  return out[0] || null; }"""
TAG = """([ds]) => { const t = window.V64UI.kontextFuer(window.V64.montag(ds)).w.tage.find((x) => x.date === ds); return t ? { gesperrt: !!t.gesperrt, uids: t.einheiten.map((e) => e.uid), n: t.einheiten.length } : null; }"""
STAND = """([mo]) => JSON.stringify(window.V66UI.stand(mo).liste.map((x) => [x.date, x.titel, x.dauer]))"""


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
        for thema, schema in (("dunkel", "dark"), ("hell", "light")):
            ctx = br.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, color_scheme=schema, service_workers="block", timezone_id="Europe/Zurich", locale="de-CH")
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
            s.goto(f"http://127.0.0.1:{port}/demo.html#kalender")
            s.wait_for_selector("#kal-bearb", state="visible", timeout=15000)
            s.wait_for_timeout(1000)
            t = f"[{thema}] "

            def zu():
                s.evaluate("() => { if (window.V59 && window.V59.schliessen) window.V59.schliessen(); }")
                s.wait_for_timeout(250)

            F = s.evaluate(FINDE)
            pruefe(t + "Demo hat zwei kommende Tage mit verschiebbaren Einheiten in einer Woche", bool(F), str(F))
            if not F:
                continue
            mo, a, b, uid = F["mo"], F["a"], F["b"], F["uid"]
            vor = s.evaluate(STAND, [mo])

            # 1. Tagesblatt: Tag sperren
            for d in (a, b):
                s.evaluate("(d) => window.APP.tagBlatt(d)", d)
                s.wait_for_selector("[data-mplock]", timeout=8000)
                s.wait_for_timeout(200)
                s.click("[data-mplock]")
                s.wait_for_timeout(700)
                zu()
                pruefe(t + f"Tag {d} ist gesperrt", (s.evaluate(TAG, [d]) or {}).get("gesperrt") is True)
            s.evaluate("(d) => window.APP.tagBlatt(d)", a)
            s.wait_for_selector("[data-mplock]", timeout=8000)
            s.wait_for_timeout(300)
            txt = s.locator("#v59-ov").inner_text()
            pruefe(t + "Tagesblatt am gesperrten Tag: «Training planen» steht da", s.locator("[data-mpadd]").count() == 1)
            pruefe(t + "Tagesblatt nennt: von Hand änderst du alles", "Von Hand änderst du hier alles" in txt, txt[-300:])
            if thema == "dunkel":
                s.screenshot(path=str(BILDER / "tagesblatt-gesperrt.png"))
            zu()

            # 2. Bearbeiten: gesperrter Tag → gesperrter Tag
            vor_b = s.evaluate(STAND, [mo])      # Stand vor dem Bearbeiten: das Sperren davor darf die Woche neu verteilt haben (z. B. in einer Testwoche)
            s.click("#kal-bearb")
            s.wait_for_selector("[data-k4anp]", timeout=8000)
            s.wait_for_timeout(500)
            zeile = f".k4-e-ed[data-k4d='{a}'][data-k4e='{uid}']"
            pruefe(t + "Bearbeiten: Einheit am gesperrten Tag hat Zeile mit Griff", s.locator(zeile + " [data-k4zieh]").count() == 1, str(s.locator(".k4-e-ed").count()))
            pruefe(t + "Bearbeiten: und Schloss", s.locator(zeile + " [data-k4elock]").count() == 1)
            if s.locator(zeile + " [data-k4zieh]").count() != 1:
                ctx.close()
                continue
            s.evaluate("""([a, uid]) => { document.querySelector(`.k4-e-ed[data-k4d='${a}'][data-k4e='${uid}'] [data-k4zieh]`).click(); }""", [a, uid])
            s.wait_for_selector("[data-k4nach]", timeout=8000)
            ziele = s.locator("[data-k4nach]").evaluate_all("(L) => L.map((x) => x.dataset.k4nach)")
            pruefe(t + "Blatt «Verschieben» bietet den anderen gesperrten Tag an", b in ziele, str(ziele))
            if thema == "dunkel":
                s.screenshot(path=str(BILDER / "verschieben-gesperrt.png"))
            s.locator(f"[data-k4nach='{b}']").click()
            s.wait_for_timeout(700)
            if s.locator("[data-k4ea]").count():
                s.click("[data-k4ea]")
                s.wait_for_timeout(400)
            meld = s.locator("#kal-meldung").inner_text() if s.locator("#kal-meldung").count() else ""
            pruefe(t + "Bearbeiten: keine Meldung über gesperrte Tage", "gesperrt" not in meld, meld)
            pruefe(t + "Bearbeiten: die Einheit steht am anderen gesperrten Tag", s.locator(f".k4-e-ed[data-k4d='{b}'][data-k4e='{uid}']").count() == 1)
            pruefe(t + "Bearbeiten: beide Tage bleiben gesperrt", s.locator(f"#k4-{a}.gesperrt").count() == 1 and s.locator(f"#k4-{b}.gesperrt").count() == 1)
            s.click("[data-k4ex]")
            s.wait_for_selector("[data-k4weg]", timeout=5000)
            s.click("[data-k4weg]")
            s.wait_for_timeout(700)
            pruefe(t + "Bearbeiten beendet (✕): Woche wie vorher", s.evaluate(STAND, [mo]) == vor_b)

            # 3. Einheit-Seite am gesperrten Tag: löschen von Hand
            s.evaluate("([d, u]) => window.V66UI.einheit(d, u)", [a, uid])
            s.wait_for_selector(".v73-ab", timeout=8000)
            s.wait_for_timeout(400)
            seite = s.locator(".v73-scroll").inner_text()
            pruefe(t + "Einheit-Seite: keine Meldung «im Tagesblatt entsperren»", "im Tagesblatt entsperren" not in seite)
            s.click("[data-v73='optionen']")
            s.wait_for_selector("[data-v73o='weg']", timeout=8000)
            s.click("[data-v73o='weg']")
            s.wait_for_timeout(200)
            s.click("[data-v73o='weg']")
            s.wait_for_timeout(1200)
            if s.locator("[data-k4ea]").count():
                s.click("[data-k4ea]")
                s.wait_for_timeout(400)
            tg = s.evaluate(TAG, [a])
            pruefe(t + "Löschen von Hand: die Einheit ist weg", bool(tg) and uid not in tg["uids"], str(tg))
            pruefe(t + "Löschen von Hand: der Tag bleibt gesperrt", bool(tg) and tg["gesperrt"] is True, str(tg))

            # 4. Anpassen: gesperrter Tag bleibt; keine Frage von selbst
            n_vor = tg["n"] if tg else -1
            s.evaluate("(m) => window.V66UI.aendern(m, { art: 'anpassen' })", mo)
            s.wait_for_timeout(1200)
            tg2 = s.evaluate(TAG, [a])
            pruefe(t + "«Anpassen»: der gesperrte Tag bleibt, wie er war", bool(tg2) and tg2["gesperrt"] is True and tg2["n"] == n_vor, str(tg2))
            pruefe(t + "keine Frage «Die Woche geht nicht auf» von selbst", s.locator(".fz-blatt").count() == 0 and s.evaluate("(m) => window.V66UI.frageWennNoetig(m)", mo) is False)
            pruefe(t + "kein NaN/undefined auf der Seite", not KEIN_MUELL.search(s.locator("body").inner_text()))
            if thema == "dunkel":
                s.screenshot(path=str(BILDER / "nach-loeschen.png"))
            zu()
            ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if k]
    pruefe("keine Konsolenfehler", not echte, " | ".join(echte[:4]))
    print(f"DURCHKLICK SPERRE VON HAND: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("  FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
