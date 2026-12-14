"""Durchklick-Test «Einheit-Seite: Ablauf, Schritte und Erklär-Blätter» (V9.99.25, ablauf-erklaert-1.0): Chrome headless gegen demo.html.

Aufruf im Repository: python3 -I tools/durchklick_ablauf.py [Ordner für Bilder]
Gerüst (Server, Karten-Attrappe) wie tools/durchklick_heute.py. Geprüft wird auf den Einheit-Seiten der Demo (alle eigenen geplanten Einheiten der nächsten 27 Tage; je Art Info-Knopf wird die erste Einheit damit getestet): Trainingsablauf (Profil) und Schritte zeichnen ohne «NaN»/«undefined»; jede Art Info-Knopf öffnet ein Blatt mit Titel und Text, das sich wieder
schliessen lässt und die Einheit-Seite darunter unverändert lässt: Block «n × Name» (data-v73b), Zonen-Marke eines Schritts (data-v73z), Übung erklären beim Schwimmen
(data-v73u) und beim Lauf-ABC (data-v73lu), «Warum diese Einheit» (data-v73="warum"). Kein Querlauf, kein Konsolenfehler. Erfundene Daten der Demo, nichts Echtes.
Fehler: Exit-Code 1 und Liste der Schritte."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_ablauf")
BILDER.mkdir(parents=True, exist_ok=True)

_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

# alle eigenen geplanten Einheiten der nächsten 27 Tage (Ortszeit des Browsers), ohne Bibliotheks-Workouts
FINDE = """() => {
  const C = window.V5UI.C, V64 = window.V64, P = window.V64UI, heute = C.iso(C.today), out = [];
  for (let i = 0; i <= 27; i++) {
    const ds = V64.addDays(heute, i), K = P.kontextFuer(V64.montag(ds)), t = K && K.w.tage.find((x) => x.date === ds);
    if (!t || t.rennen) continue;
    for (const e of t.einheiten) {
      if (e.quelle === 'bibliothek' || e.art === 'bibliothek') continue;
      out.push({ ds, uid: e.uid, titel: e.titel, sport: e.sport });
    }
  }
  return out;
}"""

ARTEN = [
    ("[data-v73b]", "Block", "Block «n × Name»"),
    ("[data-v73z]", "Zone", "Zonen-Marke"),
    ("[data-v73u]", "Uebung", "Übung erklären (Schwimmen)"),
    ("[data-v73lu]", "LaufABC", "Übung erklären (Lauf-ABC)"),
    ("[data-v73='warum']", "Warum", "Warum diese Einheit"),
]


def main():
    fehler, schritte, gesehen = [], [], set()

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
            ctx = br.new_context(viewport={"width": 390, "height": 844}, color_scheme=schema, service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", has_touch=True)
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
            liste = s.evaluate(FINDE)
            pruefe(f"[{thema}] Demo hat geplante Rad-, Lauf- und Schwimm-Einheiten", {"rad", "lauf", "schwimm"} <= {e["sport"] for e in liste}, str(len(liste)))
            getestet = set()
            for e in liste:
                t = f"[{thema} {e['ds']} {e['titel']}] "
                s.evaluate("([ds, uid]) => window.V66UI.einheit(ds, uid)", [e["ds"], e["uid"]])
                try:
                    s.wait_for_selector(".v73-ab", timeout=8000)
                except Exception:
                    pruefe(t + "Einheit-Seite öffnet mit Ablauf oder Schritten", False)
                    continue
                s.wait_for_timeout(250)
                text = s.evaluate("() => (document.querySelector('.v73-ab') || document.body).closest('main, #v73-seite, body').innerText")
                pruefe(t + "Ablauf und Schritte ohne NaN/undefined", "NaN" not in text and "undefined" not in text, text[:120])
                pruefe(t + "Schritte da (oder der Hinweis «Inhalt laut Kurs»)", s.locator(".v73-s").count() >= 1 or s.locator(".ek-ohne").count() == 1, str(s.locator(".v73-s").count()))
                pruefe(t + "kein Querlauf", s.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1"))
                for sel, kurz, name in ARTEN:
                    if kurz in getestet or not s.locator(sel).count():
                        continue
                    getestet.add(kurz); gesehen.add(kurz)
                    t2 = t + f"{name}: "
                    vorher = s.locator(".v73-s").count()
                    if kurz == "LaufABC":                                       # die Übungen des Lauf-ABC stecken im aufklappbaren Abschnitt
                        s.locator("details[data-v73abc] summary").first.click(); s.wait_for_timeout(250)
                    ziel = s.locator(sel).locator("visible=true").first
                    pruefe(t2 + "Knopf sichtbar und gross genug zum Tippen", ziel.count() == 1 and ziel.bounding_box() is not None and min(ziel.bounding_box()["width"], ziel.bounding_box()["height"]) >= 24, str(ziel.bounding_box() if ziel.count() else None))
                    if not ziel.count():
                        continue
                    ziel.scroll_into_view_if_needed()
                    ziel.click()
                    s.wait_for_timeout(350)
                    titel = s.locator("#v59-ov-h").first.inner_text().strip() if s.locator("#v59-ov-h").count() else ""
                    pruefe(t2 + "öffnet ein Blatt mit Titel", s.locator("#v59-ov:visible").count() >= 1 and bool(titel), titel)
                    if s.locator("#v59-ov").count():
                        inhalt = s.locator("#v59-ov").first.inner_text()
                        pruefe(t2 + "Blatt ohne NaN/undefined, mit Text", "NaN" not in inhalt and "undefined" not in inhalt and len(inhalt.strip()) > len(titel) + 10, inhalt[:160])
                        pruefe(t2 + "Blatt läuft nicht quer", s.evaluate("() => { const b = document.querySelector('#v59-ov'); return !b || b.scrollWidth <= b.clientWidth + 1; }"))
                        if thema == "dunkel":
                            s.screenshot(path=str(BILDER / f"{kurz}.png"))
                        s.keyboard.press("Escape")
                        s.wait_for_timeout(300)
                        if s.locator("#v59-ov").count() and s.locator("#v59-ov").first.is_visible() and s.locator("#v59-ov [data-zu]").count():
                            s.locator("#v59-ov [data-zu]").first.click(); s.wait_for_timeout(300)
                        pruefe(t2 + "Blatt schliesst, Einheit-Seite bleibt", not (s.locator("#v59-ov").count() and s.locator("#v59-ov").first.is_visible()) and s.locator(".v73-ab").count() >= 1)
                        pruefe(t2 + "Schritte unverändert nach dem Schliessen", s.locator(".v73-s").count() == vorher, f"{vorher} → {s.locator('.v73-s').count()}")
                s.evaluate("() => { if (window.V59 && window.V59.schliessen) window.V59.schliessen(); }")
            ctx.close()
        br.close()
    srv.shutdown()
    fehlt = {k for _, k, _ in ARTEN} - gesehen
    print("gesehen:", ", ".join(sorted(gesehen)) or "–", "| in der Demo nicht vorhanden:", ", ".join(sorted(fehlt)) or "–")
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
