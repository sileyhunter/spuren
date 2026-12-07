"""Durchklick-Test «Ringe in WHOOP-Farben, 7-Tage-Liste, Graf-Auswahl und Karte auf Heute» (V9.44.6 ringe-tage-1.0 / ringe-whoop-1.0, V9.46.1 ringe-graf-1.0 / ringe-heute-1.0): Chrome headless gegen demo.html (erfundene Daten).

Aufruf im Repository: python3 -I tools/durchklick_ringe.py [Ordner für Bilder]
Gerüst (Server, Karten-Attrappe) wie tools/durchklick_heute.py. Geprüft wird in iPhone-Format (dunkel und hell): Analyse → «Belastung und Erholung» öffnet ohne Konsolenfehler,
die Karte hat die drei Ringe, die Legende mit den Zonen, die Liste «Die letzten 7 Tage» mit sieben Zeilen (neuester Tag oben, «heute» markiert, Wochentag und Datum am
Zeilenanfang), «28 Tage» lässt die Liste bei sieben Zeilen, die Erholungsringfarbe ist eine der drei WHOOP-Farben (oder grau ohne Wert), Schlaf und Belastung haben die WHOOP-Farben,
die Liste läuft nicht über den Bildschirm. V9.46.1: der jüngste Tag ist in der Liste gewählt, ein Tipp auf eine Zeile verschiebt die Auswahl, auf «Heute» steht die kleine Karte (drei Ringe,
Satz, «Verlauf ›» öffnet «Belastung und Erholung», nichts läuft über den Rand, Ampel und Check-in bleiben). Chart.js wird im Test nicht geladen (Netz gesperrt): der Graf selbst wird im Test
tests/test_v9461.cjs mit nachgebauter Umgebung geprüft, hier nur seine Fläche. Bilder in den Ordner (nur Demo, nie ins Repository). Fehler: Exit-Code 1 und Liste der Schritte."""
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_ringe")
BILDER.mkdir(parents=True, exist_ok=True)

_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

WHOOP = {"#16ec06", "#ffde00", "#ff0026"}
LIST = """() => [...document.querySelectorAll('#ringe-tage tbody tr')].map((tr) => ({
  kopf: tr.querySelector('th').innerText.replace(/\\s+/g, ' ').trim(), sel: tr.classList.contains('sel'), datum: tr.dataset.date, bezug: (tr.querySelector('th small') || {}).innerText || '', zellen: tr.querySelectorAll('td').length }))"""
RINGE = """() => { const px = (c) => { const m = /rgba?\\((\\d+), *(\\d+), *(\\d+)/.exec(c); return m ? '#' + [1, 2, 3].map((i) => (+m[i]).toString(16).padStart(2, '0')).join('') : c; };
  return [...document.querySelectorAll('#ringe .rg')].map((r) => { const k = r.querySelector('circle:nth-of-type(2), circle.fg, path.fg') || r.querySelectorAll('circle')[1];
    return { text: r.innerText.replace(/\\s+/g, ' ').trim(), farbe: k ? (k.getAttribute('stroke') || px(getComputedStyle(k).stroke)) : null }; }); }"""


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
            ctx = br.new_context(viewport={"width": 390, "height": 1500}, color_scheme=schema, service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", has_touch=True, is_mobile=True)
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

            seite.route(lambda u, p=port: not u.startswith(f"http://127.0.0.1:{p}"), fremd)
            seite.goto(f"http://127.0.0.1:{port}/demo.html#erholung")
            seite.wait_for_selector("#ringe-tage table", state="attached", timeout=15000)
            seite.wait_for_timeout(800)
            s = schema
            pruefe(f"{s}: drei Ringe", seite.locator("#ringe .rg").count() == 3, str(seite.locator("#ringe .rg").count()))
            zeilen = seite.evaluate(LIST)
            pruefe(f"{s}: sieben Zeilen in «Die letzten 7 Tage»", len(zeilen) == 7, str(zeilen))
            pruefe(f"{s}: jede Zeile beginnt mit Wochentag und Datum", all(re.match(r"^(Mo|Di|Mi|Do|Fr|Sa|So) \d\d\.\d\d\.", z["kopf"]) for z in zeilen), str(zeilen))
            pruefe(f"{s}: jede Zeile hat drei Werte", all(z["zellen"] == 3 for z in zeilen))
            pruefe(f"{s}: «heute» steht nur bei der obersten Zeile (falls die Demo den Tag kennt)", all(z["bezug"] != "heute" for z in zeilen[1:]), str(zeilen[:2]))
            pruefe(f"{s}: der jüngste Tag ist gewählt, sonst keiner", zeilen[0]["sel"] and sum(1 for z in zeilen if z["sel"]) == 1, str(zeilen))
            pruefe(f"{s}: jede Zeile trägt ihr Datum", all(re.match(r"^\d{4}-\d\d-\d\d$", z["datum"] or "") for z in zeilen))
            seite.locator("#ringe-tage tbody tr").nth(2).click()
            seite.wait_for_timeout(300)
            zeilen2 = seite.evaluate(LIST)
            pruefe(f"{s}: ein Tipp auf die dritte Zeile wählt genau diesen Tag", zeilen2[2]["sel"] and sum(1 for z in zeilen2 if z["sel"]) == 1 and len(zeilen2) == 7, str(zeilen2))
            pruefe(f"{s}: Legende zeigt die drei Zonen", all(t in seite.locator("#ringe-legende").inner_text() for t in ("67–100 %", "34–66 %", "0–33 %")))
            ringe = seite.evaluate(RINGE)
            pruefe(f"{s}: Schlafring hellblau, Belastungsring blau", len(ringe) == 3 and (ringe[1]["farbe"] or "").lower() == "#7ba1bb" and (ringe[2]["farbe"] or "").lower() == "#0093e7", str(ringe))
            pruefe(f"{s}: Erholungsring in einer WHOOP-Zonenfarbe (oder grau ohne Wert)", len(ringe) == 3 and ((ringe[0]["farbe"] or "").lower() in WHOOP or "–" in ringe[0]["text"]), str(ringe))
            breite = seite.evaluate("() => ({ doc: document.documentElement.scrollWidth, fenster: innerWidth, tab: document.querySelector('#ringe-tage table').getBoundingClientRect().right })")
            pruefe(f"{s}: Liste läuft nicht über den Bildschirm", breite["tab"] <= breite["fenster"] + 1 and breite["doc"] <= breite["fenster"] + 1, str(breite))
            # V9.47.0 alltag-1.0: Hinweistext nennt den Alltag; wo die Liste einen Alltag zeigt, steht er unter «Last 0» (nur Tage ohne Einheit) und läuft nicht über
            pruefe(f"{s}: Hinweistext nennt den Alltag (alltag-1.0), nicht eingerechnet", "Alltag (alltag-1.0)" in seite.locator("#ringe-note").inner_text() and "nicht in Belastung, Fitness, Form oder Ampel eingerechnet" in seite.locator("#ringe-note").inner_text())
            alltag = seite.evaluate("() => [...document.querySelectorAll('#ringe-tage tbody tr')].map(r => r.cells[3].innerText.replace(/\\s+/g, ' ').trim()).filter(t => /Alltag/.test(t))")
            pruefe(f"{s}: Alltag in der Liste: mit kcal nur an Tagen ohne Einheit (Last = Alltag-Puls), mit Alltags-Puls «Last 66 (Alltag 16)»", all((re.search(r"Last (\d+)( \(Alltag \1\))? Alltag \d[\d ’']* kcal$", t) if "kcal" in t else re.search(r"Last \d+ \(Alltag \d+\)$", t)) for t in alltag) and len(alltag) >= 3, str(alltag))
            seite.locator("#ringe-range button[data-n='28']").click()
            seite.wait_for_timeout(500)
            pruefe(f"{s}: «28 Tage» lässt die Liste bei sieben Zeilen", len(seite.evaluate(LIST)) == 7)
            seite.locator("#ringe-range button[data-n='7']").click()
            seite.wait_for_timeout(400)
            seite.locator("#ringe-card").scroll_into_view_if_needed()
            seite.locator("#ringe-card").screenshot(path=str(BILDER / f"ringe_{s}.png"))
            # V9.46.1 ringe-heute-1.0: kleine Karte auf «Heute»
            seite.goto(f"http://127.0.0.1:{port}/demo.html#heute")
            seite.wait_for_selector("#heute-ringe .rg", state="attached", timeout=15000)
            seite.wait_for_timeout(500)
            # V9.88.0 erholung-kompakt-1.0: die Einordnung (Satz, Tagesform, Woche) ist zu, die Karte niedrig; «Einordnung ▾» öffnet sie
            zu = seite.evaluate("""() => { const t = document.getElementById('rg-text'), b = document.querySelector('#heute-ringe [data-rg=text]');
              return { zu: !!t && t.hidden, aria: b && b.getAttribute('aria-expanded'), hoehe: Math.round(document.getElementById('heute-ringe').getBoundingClientRect().height) }; }""")
            pruefe(f"{s}: Heute: Einordnung zu, Karte höchstens 340 px hoch", zu["zu"] and zu["aria"] == "false" and zu["hoehe"] <= 340, str(zu))
            seite.locator("#heute-ringe [data-rg='text']").click()
            seite.wait_for_timeout(300)
            auf = seite.evaluate("""() => { const t = document.getElementById('rg-text'), b = document.querySelector('#heute-ringe [data-rg=text]'), r = t.getBoundingClientRect();
              return { auf: !t.hidden && r.height > 20, aria: b.getAttribute('aria-expanded'), text: b.textContent.trim() }; }""")
            pruefe(f"{s}: Heute: «Einordnung» öffnet die Zeilen", auf["auf"] and auf["aria"] == "true" and auf["text"].startswith("Einordnung ▴"), str(auf))
            h = seite.evaluate("""() => { const b = document.getElementById('heute-ringe'), r = b.getBoundingClientRect();
              return { sichtbar: !b.hidden && r.height > 0, ringe: b.querySelectorAll('.rg').length, satz: (b.querySelector('.rg-satz') || {}).innerText || '', knopf: !!b.querySelector('[data-rg=mehr]'),
                rechts: r.right, fenster: innerWidth, doc: document.documentElement.scrollWidth, kacheln: !!document.getElementById('heute-kacheln'), checkin: !!document.getElementById('checkin-card'),
                nach: !!(document.getElementById('heute-kacheln').compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) }; }""")
            pruefe(f"{s}: Heute zeigt die kleine Karte mit drei Ringen", h["sichtbar"] and h["ringe"] == 3, str(h))
            al = seite.evaluate("() => (document.getElementById('heute-ringe').innerText || '').replace(/\\s+/g, ' ')")
            pruefe(f"{s}: Heute: die Last nennt den Alltag aus dem Band-Puls («Last 66 (Alltag 16)»), Zahl über 0", bool(re.search(r"Last \d+ \(Alltag \d+\)", al)) and int(re.search(r"\(Alltag (\d+)\)", al).group(1)) > 0, al[:200])
            pruefe(f"{s}: Heute: Satz zur Erholung und «Verlauf ›»", bool(re.match(r"^(Gut erholt|Mittel erholt|Nicht erholt|Zu wenige|Keine Morgenwerte)", h["satz"])) and h["knopf"], str(h))
            # V9.52.0 tagesform-1.0: eine Zeile «Tagesform: …» unter dem Satz (frisch, mittel, müde, krank oder unklar), nichts läuft über den Rand
            tf = seite.evaluate("""() => { const p = document.querySelector('#heute-ringe .rg-tagesform'); if (!p) return null; const r = p.getBoundingClientRect();
              return { stufe: p.dataset.tagesform, text: p.innerText.replace(/\\s+/g, ' ').trim(), rechts: r.right, fenster: innerWidth, nachSatz: !!(document.querySelector('#heute-ringe .rg-satz').compareDocumentPosition(p) & Node.DOCUMENT_POSITION_FOLLOWING) }; }""")
            pruefe(f"{s}: Heute: Zeile «Tagesform: …» mit Stufe, unter dem Satz, im Bildschirm", bool(tf) and tf["stufe"] in ("frisch", "mittel", "muede", "krank", "unklar") and tf["text"].startswith("Tagesform:") and tf["nachSatz"] and tf["rechts"] <= tf["fenster"] + 1, str(tf))
            # V9.56.0 wochenurteil-1.0: Zeile «Woche: …» unter der Tagesform, aufklappbar mit Gründen, Vorschlag und Beleg (rechnet erst beim Aufklappen)
            wo = seite.evaluate("""() => { const d = document.querySelector('#heute-ringe details.rg-woche'); if (!d) return null; const r = d.getBoundingClientRect();
              return { urteil: d.dataset.urteil, text: d.querySelector('summary').innerText.replace(/\\s+/g, ' ').trim(), rechts: r.right, fenster: innerWidth, offen: d.open, nachTagesform: !!document.querySelector('#heute-ringe .rg-tagesform').compareDocumentPosition(d) & Node.DOCUMENT_POSITION_FOLLOWING }; }""")
            pruefe(f"{s}: Heute: Zeile «Woche: …» mit Urteil, unter der Tagesform, zugeklappt, im Bildschirm", bool(wo) and wo["urteil"] in ("zu_hart", "passt", "luft", "krank") and wo["text"].startswith("Woche:") and not wo["offen"] and wo["rechts"] <= wo["fenster"] + 1, str(wo))
            if wo:
                seite.locator("#heute-ringe details.rg-woche > summary").click()
                seite.wait_for_selector("#heute-ringe details.rg-woche[open] [data-beleg] .rg-beleg-satz, #heute-ringe details.rg-woche[open] [data-beleg] .hint:not(:has-text('berechnet'))", timeout=8000)
                wm = seite.evaluate("""() => { const d = document.querySelector('#heute-ringe details.rg-woche'), m = d.querySelector('.rg-woche-mehr'), r = m.getBoundingClientRect();
                  return { gruende: d.querySelectorAll('.rg-woche-gr li').length, vorschlag: !!d.querySelector('.rg-woche-vor') || d.dataset.urteil === 'krank', hinweis: /Einschätzung nach Trainingspraxis/.test(m.innerText), beleg: d.querySelector('[data-beleg]').innerText.replace(/\\s+/g, ' ').trim().slice(0, 80),
                    rechts: r.right, fenster: innerWidth, doc: document.documentElement.scrollWidth }; }""")
                pruefe(f"{s}: Heute: «Woche» aufgeklappt: Gründe, Vorschlag, Hinweis, Beleg, kein Überlauf", wm["gruende"] >= 1 and wm["vorschlag"] and wm["hinweis"] and wm["beleg"] and "berechnet" not in wm["beleg"] and wm["rechts"] <= wm["fenster"] + 1 and wm["doc"] <= wm["fenster"] + 1, str(wm))
                seite.locator("#heute-ringe").screenshot(path=str(BILDER / f"heute_woche_{s}.png"))
                seite.locator("#heute-ringe details.rg-woche > summary").click()
            pruefe(f"{s}: Heute: Karte läuft nicht über den Rand, steht unter den Kacheln, Check-in bleibt", h["rechts"] <= h["fenster"] + 1 and h["doc"] <= h["fenster"] + 1 and h["nach"] and h["kacheln"] and h["checkin"], str(h))
            seite.locator("#heute-ringe").scroll_into_view_if_needed()
            seite.locator("#heute-ringe").screenshot(path=str(BILDER / f"heute_ringe_{s}.png"))
            # V9.57.0 ringe-tippen-1.0: ein Ring auf «Heute» öffnet den Verlauf mit diesem Ring im Vordergrund; dort schaltet ein Ring den Fokus um
            seite.locator("#heute-ringe .rg[data-ring=schlaf]").click()
            seite.wait_for_selector("#view-erholung:not([hidden])", timeout=8000)
            seite.wait_for_selector("#ringe .rg.fokus[data-ring=schlaf]", timeout=8000)
            fz = seite.evaluate("""() => { const f = document.getElementById('ringe-fokus'), r = document.getElementById('ringe').getBoundingClientRect();
              return { sichtbar: !f.hidden && f.getBoundingClientRect().height > 0, text: f.innerText.replace(/\\s+/g, ' ').trim(), spalte: document.querySelector('#ringe-tage .rg-tab').dataset.fokus, rechts: r.right, fenster: innerWidth, doc: document.documentElement.scrollWidth }; }""")
            pruefe(f"{s}: Heute → Ring «Schlaf» öffnet den Verlauf, Schlaf im Vordergrund, Fokus-Zeile und Spalte markiert", fz["sichtbar"] and fz["text"].startswith("Schlaf am") and fz["spalte"] == "schlaf" and fz["rechts"] <= fz["fenster"] + 1 and fz["doc"] <= fz["fenster"] + 1, str(fz))
            seite.locator("#ringe .rg[data-ring=belastung]").click()
            fz2 = seite.evaluate("() => ({ fokus: document.querySelector('#ringe .rg.fokus').dataset.ring, text: document.getElementById('ringe-fokus').innerText.trim().slice(0, 14), gedrueckt: document.querySelector('#ringe .rg[data-ring=belastung]').getAttribute('aria-pressed') })")
            pruefe(f"{s}: Verlauf: anderer Ring wechselt den Fokus", fz2["fokus"] == "belastung" and fz2["text"].startswith("Belastung am") and fz2["gedrueckt"] == "true", str(fz2))
            seite.locator("#ringe-card").screenshot(path=str(BILDER / f"verlauf_fokus_{s}.png"))
            seite.locator("#ringe .rg[data-ring=belastung]").click()
            fz3 = seite.evaluate("() => ({ fokus: document.querySelectorAll('#ringe .rg.fokus').length, versteckt: document.getElementById('ringe-fokus').hidden })")
            pruefe(f"{s}: Verlauf: nochmals antippen zeigt wieder alles", fz3["fokus"] == 0 and fz3["versteckt"], str(fz3))
            seite.goto(f"http://127.0.0.1:{port}/demo.html#heute")
            seite.wait_for_selector("#heute-ringe .rg", state="attached", timeout=15000)
            seite.locator("#heute-ringe [data-rg=mehr]").click()
            seite.wait_for_selector("#view-erholung:not([hidden])", timeout=8000)
            pruefe(f"{s}: «Verlauf ›» öffnet «Belastung und Erholung» ohne Fokus", seite.locator("#ringe-card").is_visible() and seite.evaluate("() => document.querySelectorAll('#ringe .rg.fokus').length") == 0)
            ctx.close()
        br.close()
    pruefe("keine Konsolenfehler", not konsole, "; ".join(konsole[:5]))
    srv.shutdown()
    if fehler:
        print("FEHLER:\n- " + "\n- ".join(fehler))
        sys.exit(1)
    print(f"DURCHKLICK RINGE: bestanden ({len(schritte)} Schritte)")


main()
