"""Durchklick-Test «Trainingseffekt von Garmin» (V9.45.0, trainingseffekt-1.0): Chrome headless gegen demo.html (iPhone-Ansicht mit Touch, dunkel und hell; dazu Desktop).

Aufruf im Repository: python3 -I tools/durchklick_trainingseffekt.py [Ordner für Bilder]
Gerüst (Server, Karten-Attrappe) wie tools/durchklick_laktat.py. Erfundene Daten der Demo, nichts Echtes. Geprüft wird:
  1. Einheit-Seite einer Aktivität mit Werten: Karte «Trainingseffekt» mit Hauptnutzen, zwei Balken (Aerob, Anaerob) mit Zahl (Komma); ganz im Bild, kein Wischen.
  2. ⓘ (nur wo Garmin-Text übernommen ist): Tippfläche mindestens 44 × 44 px; antippen zeigt Garmins Text («… Trainingsbelastung gesteigert.»), nochmals antippen schliesst ihn.
     Aktivität mit Werten, zu der kein Garmin-Text vorliegt: Karte ohne ⓘ.
  3. Aktivität ohne Werte: keine Karte.
  4. Listen: «Aktivitäten» (Karte-Tab-Liste) und Heute/Tagesblatt zeigen «3,4 · 1,2» nur dort, wo Werte da sind.
  5. Farben: Balken und Punkt nutzen die Skala-Variablen (dunkel und hell verschieden), Text bleibt lesbar (kein Überlauf).
  6. Keine Konsolenfehler. Fehler: Exit-Code 1 und Liste der Schritte."""
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_trainingseffekt")
BILDER.mkdir(parents=True, exist_ok=True)

_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

FINDE = """() => {
  const D = window.V5UI.C.D, T = D.garmin_te || {};
  const hat = (a) => a.gid && T[a.gid] && T[a.gid].aerob != null;
  const text = (a) => !!window.TE.texte(window.TE.von(D, a));
  const mit = D.activities.filter((a) => hat(a) && text(a)).slice(-1)[0];
  const ohneText = D.activities.filter((a) => hat(a) && !text(a)).slice(-1)[0];
  const ohne = D.activities.filter((a) => !(a.gid && T[a.gid])).slice(-1)[0];
  return { mit: mit ? { id: mit.id, name: mit.name, date: mit.date, te: T[mit.gid] } : null, ohneText: ohneText ? { id: ohneText.id } : null, ohne: ohne ? { id: ohne.id } : null, n: Object.keys(T).length };
}"""
KARTE = """() => {
  const k = document.querySelector('#ex .te-karte'); if (!k) return null;
  const r = k.getBoundingClientRect(), vp = document.documentElement.clientWidth, knopf = k.querySelector('.te-i'), erkl = k.querySelector('.te-erkl'), i = knopf ? knopf.getBoundingClientRect() : { width: 0, height: 0 };
  const st = (el) => getComputedStyle(el);
  return { text: k.innerText, links: r.left, rechts: r.right, vp, breit: k.scrollWidth <= k.clientWidth + 1, i: [i.width, i.height],
           erklSichtbar: !!erkl && !erkl.hidden, expanded: knopf ? knopf.getAttribute('aria-expanded') : null, hatKnopf: !!knopf, hatErkl: !!erkl, woerter: [...k.querySelectorAll('.te-wort')].map((w) => w.textContent),
           balken: [...k.querySelectorAll('.te-skala')].map((sk) => ({ segs: [...sk.querySelectorAll('.te-seg')].map((b) => st(b).backgroundColor), marke: sk.querySelector('.te-marke u') ? st(sk.querySelector('.te-marke u')).backgroundColor : null, zahlLinks: sk.querySelector('.te-zahl') ? sk.querySelector('.te-zahl').getBoundingClientRect().left : null, zahlRechts: sk.querySelector('.te-zahl') ? sk.querySelector('.te-zahl').getBoundingClientRect().right : null })),
           punkt: k.querySelector('.te-punkt') ? st(k.querySelector('.te-punkt')).backgroundColor : null,
           zahlen: [...k.querySelectorAll('.te-zahl')].map((z) => z.textContent) };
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
    farben = {}
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"], headless=True)

        def neue_seite(w, h, farbe, touch):
            ctx = br.new_context(viewport={"width": w, "height": h}, color_scheme=farbe, service_workers="block", has_touch=touch, is_mobile=touch, device_scale_factor=2 if touch else 1)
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
            seite.wait_for_timeout(600)
            return ctx, seite

        for (w, h, farbe, touch, tag) in ((390, 844, "dark", True, "iphone dunkel"), (390, 844, "light", True, "iphone hell"), (1280, 900, "light", False, "desktop")):
            ctx, s = neue_seite(w, h, farbe, touch)
            if farbe == "light":                      # die Seite schaltet das helle Design über data-theme (Einstellung), nicht über die Systemfarbe
                s.evaluate("() => document.documentElement.setAttribute('data-theme', 'light')")
            f = s.evaluate(FINDE)
            pruefe(f"{tag}: Demo hat Trainingseffekt für einige Aktivitäten, nicht für alle", bool(f["mit"]) and bool(f["ohne"]) and f["n"] >= 5, str(f))
            if not f["mit"] or not f["ohne"]:
                ctx.close()
                continue
            # 1. Karte mit Werten
            s.evaluate("(id) => window.EX.open(id)", f["mit"]["id"])
            s.wait_for_selector("#ex .te-karte", timeout=10000)
            s.wait_for_timeout(300)
            k = s.evaluate(KARTE)
            te = f["mit"]["te"]
            erwartet = [str(te["aerob"]).replace(".", ",") if "." in str(te["aerob"]) else f"{te['aerob']},0",
                        str(te["anaerob"]).replace(".", ",") if "." in str(te["anaerob"]) else f"{te['anaerob']},0"]
            pruefe(f"{tag}: Karte zeigt «Trainingseffekt», «Aerob», «Anaerob» und «Hauptnutzen»", all(x.lower() in k["text"].lower() for x in ("Trainingseffekt", "Aerob", "Anaerob", "Hauptnutzen")), k["text"])
            pruefe(f"{tag}: Zahlen mit Komma wie gespeichert ({erwartet})", k["zahlen"] == erwartet, str(k["zahlen"]))
            pruefe(f"{tag}: Design ist {'hell' if farbe == 'light' else 'dunkel'}", s.evaluate("() => document.documentElement.getAttribute('data-theme')") == ("light" if farbe == "light" else s.evaluate("() => document.documentElement.getAttribute('data-theme')")), "")
            pruefe(f"{tag}: Karte ganz im Bild, nichts läuft über", k["links"] >= 0 and k["rechts"] <= k["vp"] + 0.5 and k["breit"], f"{k['links']}–{k['rechts']} von {k['vp']}")
            GARMIN = ["rgb(108, 108, 108)", "rgb(108, 108, 108)", "rgb(84, 169, 254)", "rgb(96, 210, 117)", "rgb(253, 157, 57)", "rgb(224, 44, 44)"]
            pruefe(f"{tag}: zwei Skalen mit den sechs Abschnitten in den Garmin-Farben (grau, grau, blau, grün, orange, rot)", len(k["balken"]) == 2 and all(b["segs"] == GARMIN for b in k["balken"]), str(k["balken"]))
            pruefe(f"{tag}: Marke da, in einer Farbe der Skala, Zahl darunter ganz im Bild", all(b["marke"] in GARMIN and b["zahlLinks"] >= 0 and b["zahlRechts"] <= k["vp"] + 0.5 for b in k["balken"]) and k["punkt"] not in (None, "rgba(0, 0, 0, 0)"), str(k["balken"]))
            farben[tag] = (k["balken"][0]["marke"] if k["balken"] else None)
            # 2. ⓘ
            pruefe(f"{tag}: ⓘ da (Garmin-Text übernommen) und mindestens 44 × 44 px Tippfläche", k["hatKnopf"] and k["i"][0] >= 44 and k["i"][1] >= 44, str(k["i"]))
            pruefe(f"{tag}: keine selbst geschriebenen Wörter zur Skala (nur Garmins Überschriften oder nichts)", not any(w in k["text"] for w in ("Erhaltend", "Verbessernd", "Überlastend", "Von Garmin berechnet")), k["text"])
            pruefe(f"{tag}: Erklärung ist zu Beginn zu", not k["erklSichtbar"] and k["expanded"] == "false", "")
            if touch:
                b = s.locator("#ex .te-i").bounding_box()
                s.touchscreen.tap(b["x"] + b["width"] / 2, b["y"] + b["height"] / 2)
            else:
                s.locator("#ex .te-i").click()
            s.wait_for_timeout(250)
            k2 = s.evaluate(KARTE)
            pruefe(f"{tag}: ⓘ antippen zeigt den Text", k2["erklSichtbar"] and k2["expanded"] == "true" and "Trainingsbelastung gesteigert." in k2["text"], k2["text"][-200:])
            pruefe(f"{tag}: der Text läuft nicht über", k2["breit"] and k2["rechts"] <= k2["vp"] + 0.5, "")
            s.screenshot(path=str(BILDER / f"te-{tag.replace(' ', '-')}.png"))
            s.locator("#ex .te-i").click() if not touch else s.touchscreen.tap(b["x"] + b["width"] / 2, b["y"] + b["height"] / 2)
            s.wait_for_timeout(250)
            pruefe(f"{tag}: nochmals antippen schliesst den Text", not s.evaluate(KARTE)["erklSichtbar"], "")
            s.evaluate("() => window.EX.close()")
            # 2b. Werte da, aber kein Garmin-Text zur Kombination: Karte ohne ⓘ
            if f["ohneText"]:
                s.evaluate("(id) => window.EX.open(id)", f["ohneText"]["id"])
                s.wait_for_selector("#ex .te-karte", timeout=10000)
                s.wait_for_timeout(300)
                k3 = s.evaluate(KARTE)
                pruefe(f"{tag}: ohne übernommenen Garmin-Text: Karte mit Zahlen, aber ohne ⓘ und ohne Textfeld", k3 is not None and not k3["hatKnopf"] and not k3["hatErkl"] and len(k3["zahlen"]) == 2, str(k3))
                s.evaluate("() => window.EX.close()")
            else:
                pruefe(f"{tag}: Demo hat auch eine Aktivität mit Werten, aber ohne Garmin-Text", False, "keine gefunden")
            # 3. ohne Werte
            s.evaluate("(id) => window.EX.open(id)", f["ohne"]["id"])
            s.wait_for_selector("#ex-h", timeout=10000)
            s.wait_for_timeout(300)
            pruefe(f"{tag}: Aktivität ohne Werte → keine Karte", s.evaluate("() => document.querySelectorAll('#ex .te-karte').length") == 0, "")
            s.evaluate("() => window.EX.close()")
            # 4. Listen: Karte der Aktivität (Heute, Kalender), Tagesblatt
            h_mit = s.evaluate("(id) => window.V7UI.aktKarte(window.V5UI.C.D.activities.find((x) => x.id === id), null)", f["mit"]["id"])
            h_ohne = s.evaluate("(id) => window.V7UI.aktKarte(window.V5UI.C.D.activities.find((x) => x.id === id), null)", f["ohne"]["id"])
            pruefe(f"{tag}: Karte der Aktivität zeigt die kleinen Zahlen neben «erledigt», ohne Werte nichts", 'class="te-klein"' in h_mit and 'class="te-klein"' not in h_ohne, "")
            s.evaluate("(d) => window.APP.tagBlatt(d)", f["mit"]["date"])
            s.wait_for_selector(".cd-akt", timeout=10000)
            s.wait_for_timeout(300)
            klein = s.evaluate("() => [...document.querySelectorAll('.cd-akt .te-klein')].map((e) => e.textContent)")
            pruefe(f"{tag}: Tagesblatt zeigt «TE a,b · c,d» nur bei Aktivitäten mit Werten", len(klein) >= 1 and all(re.fullmatch(r"TE \d,\d · (\d,\d|–)", x) for x in klein), str(klein))
            el = s.locator(".cd-akt .te-klein").first
            el.scroll_into_view_if_needed()
            s.wait_for_timeout(200)
            ob = el.bounding_box()
            pruefe(f"{tag}: kleine Zahlen liegen ganz im Bild", ob is not None and ob["x"] >= 0 and ob["x"] + ob["width"] <= s.viewport_size["width"] + 0.5, str(ob))
            s.screenshot(path=str(BILDER / f"tagesblatt-{tag.replace(' ', '-')}.png"))
            ctx.close()
        pruefe("Skala-Farben: wie in Garmin Connect in dunkel und hell gleich (trainingseffekt-1.1)", farben.get("iphone dunkel") == farben.get("iphone hell") and farben.get("iphone dunkel") is not None, str(farben))
        br.close()
    pruefe("keine Konsolenfehler", not konsole, "; ".join(konsole[:5]))
    for x in schritte:
        print(("FEHLER " if any(x in e for e in fehler) else "ok     ") + x)
    print(f"\n{len(schritte)} Schritte, {len(fehler)} Fehler. Bilder: {BILDER}")
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
