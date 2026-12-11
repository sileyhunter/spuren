"""Durchklick-Test Standard-Verfügbarkeit, Wochenwechsel und Wochenzahlen in den Phasen (V9.74.0, standard-editor-1.0, phasen-wochen-1.0).

Aufruf im Repository: python3 -I tools/durchklick_plan_layout.py [Ordner für Bilder]
Chrome headless gegen demo.html (erfundene Daten, iPhone-Format dunkel), Gerüst wie tools/durchklick_stunden.py. Geprüft wird:
1. Plan → Phase aufklappen: jede Woche zeigt Dauer und TL (nicht «NaN»/«undefined»), dieselben Zahlen wie V78UI.wochenZahlenFuer (= Wochenband im Kalender).
2. Planeinstellungen → «Standardwoche» öffnet den Standard-Editor: Titel, zwei Reiter (Standardwoche · Einzelne Woche), sieben Wochentage ohne Datum, ohne «Vergangen», ohne Schloss,
   Erklärung eingeklappt; ein Regler geändert und gespeichert schreibt den Eintrag vf-wt-N (nicht vf-<Datum>). «Einzelne Woche» (Reiter oder eigene Zeile) öffnet die Woche mit ‹ ›;
   eine von Hand geänderte Woche schreibt vf-<Datum>, der Standard bleibt unberührt, ein Tag ohne eigene Einstellung bleibt «Standard».
3. «Woche einstellen» (Kalender): Wochenwechsel ‹ › ändert die KW; «Vergangen – nur lesen» steht höchstens einmal als Satz, nicht je Tag; Erklärung eingeklappt, kein
   Versionstext sichtbar; mit ungespeicherter Änderung wechselt ‹ › nicht, sondern meldet es.
Fehler: Exit-Code 1 und Liste der Schritte."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_plan_layout")
BILDER.mkdir(parents=True, exist_ok=True)

_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

VF_STAND = """() => {
  const I = window.V5UI.Inbox; const L = ((I && I.data) || {}).verfuegbarkeit || [];
  return L.map((e) => ({ id: e.id, min: e.min, entfernt: !!e.entfernt }));
}"""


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

        # 1. Phasen: Phase antippen öffnet das Blatt mit den Wochen (phase-blatt-1.0)
        seite.evaluate("location.hash = '#plan'")
        seite.wait_for_selector("#pl-phasen .pl-ph-k", timeout=8000)
        seite.wait_for_timeout(400)
        seite.locator("#pl-phasen .pl-ph-k").first.click()
        seite.wait_for_selector("#v59-ov .pb-w", timeout=8000)
        seite.wait_for_timeout(500)
        felder = seite.evaluate("""() => [...document.querySelectorAll('#v59-ov .pb-z')].map((f) => ({ mo: f.dataset.kwz, t: f.textContent.trim() }))""")
        pruefe("Phasenblatt zeigt Wochenzeilen", len(felder) > 0, str(felder))
        pruefe("Wochenzeilen: weder NaN noch undefined", all("NaN" not in f["t"] and "undefined" not in f["t"] for f in felder), str(felder[:3]))
        mit = [f for f in felder if "TL" in f["t"]]
        pruefe("mindestens eine Woche mit Dauer und TL", len(mit) > 0, str(felder[:4]))
        tage = seite.evaluate("""() => [...document.querySelectorAll('#v59-ov .pb-w')].every((w) => w.querySelectorAll('.pb-tage i').length === 7)""")
        pruefe("jede Woche zeigt sieben Tageszahlen", tage is True, str(tage))
        gleich = seite.evaluate("""() => {
          const f = [...document.querySelectorAll('#v59-ov .pb-z')].filter((x) => x.textContent.includes('TL'));
          if (!f.length) return null;
          const Z = window.V78UI.wochenZahlenFuer(f.map((x) => x.dataset.kwz));
          return f.every((x) => { const z = Z.get(x.dataset.kwz); return z && x.textContent.includes(z.h) && x.textContent.includes(String(z.tl).replace(/^mind\\. /, '≥ ')); });
        }""")
        pruefe("Zahlen = Wochenband im Kalender (V78UI)", gleich is True, str(gleich))
        seite.screenshot(path=str(BILDER / "phasen_wochen.png"))
        seite.locator("#v59-ov .pb-w button").first.click()
        seite.wait_for_selector("#v59-ov [data-mpkal]", timeout=8000)
        pruefe("Woche antippen öffnet das Wochenblatt", seite.locator("#v59-ov [data-mpkal]").count() == 1)
        seite.keyboard.press("Escape")
        seite.wait_for_timeout(300)
        seite.locator("#pl-phasen .pl-alle").click()
        seite.wait_for_selector("#v59-ov .pl-voll .pl-st", timeout=8000)
        n_alle = seite.locator("#v59-ov .pl-voll .pl-st").count()
        pruefe("«Alle anzeigen» öffnet die volle Liste", n_alle >= seite.locator("#pl-phasen .pl-zeit > .pl-st").count(), str(n_alle))
        seite.screenshot(path=str(BILDER / "phasen_alle.png"))
        seite.keyboard.press("Escape")
        seite.wait_for_timeout(300)

        # 2. Planeinstellungen → Trainingsverfügbarkeit = Standard-Editor
        seite.evaluate("window.V75UI.flow({ seite: 'allgemein' })")
        seite.wait_for_selector("[data-pe='verf']", timeout=8000)
        seite.locator("[data-pe='verf']").click()
        seite.wait_for_selector("#we-blatt, .we-liste", timeout=8000)
        seite.wait_for_timeout(300)
        titel = seite.locator("#v59-ov-h").inner_text()
        pruefe("Standard-Editor: Titel «Trainingsverfügbarkeit»", titel.strip() == "Trainingsverfügbarkeit", titel)
        n = seite.locator(".we-liste > li").count()
        pruefe("Standard-Editor: sieben Wochentage", n == 7, str(n))
        pruefe("Standard-Editor: kein «Vergangen»", seite.locator(".we-liste >> text=Vergangen").count() == 0)
        pruefe("Standard-Editor: kein Schloss, kein Zustand, keine Wochennavigation", seite.locator("[data-welock], [data-wezst], [data-wemod], [data-wenav]").count() == 0)
        pruefe("Standard-Editor: zwei Reiter, «Standardwoche» gewählt", seite.locator("[data-wetab]").count() == 2 and seite.locator("[data-wetab='standard'][aria-pressed='true']").count() == 1)
        pruefe("Standard-Editor: keine vergangene Zeile", seite.locator(".we-liste > li.vorbei").count() == 0)
        pruefe("Standard-Editor: Erklärung eingeklappt", seite.evaluate("() => { const d = document.querySelector('.we-info'); return !!d && !d.open; }"))
        tag0 = seite.locator(".we-liste > li").first.locator("b").first.inner_text()
        pruefe("Standard-Editor: Wochentag ohne Datum", "." not in tag0, tag0)
        seite.screenshot(path=str(BILDER / "standard_editor.png"))
        # Regler des Mittwochs auf 1:30 und speichern
        r = seite.locator(".we-liste > li").nth(2).locator("[data-wer]")
        r.evaluate("(el) => { el.value = '6'; el.dispatchEvent(new Event('input', { bubbles: true })); }")
        wert = seite.locator(".we-liste > li").nth(2).locator("[data-wewert]").inner_text()
        pruefe("Standard-Editor: Regler zeigt 1 h 30 min", wert.strip() == "1 h 30 min", wert)
        seite.locator("[data-weok]").click()
        seite.wait_for_timeout(1200)
        vf = seite.evaluate(VF_STAND)
        pruefe("gespeichert als Standard des Wochentags (vf-wt-3)", any(e["id"] == "vf-wt-3" and e["min"] == 90 and not e["entfernt"] for e in vf), str(vf))
        pruefe("kein Tageseintrag entstanden", not any(e["id"].startswith("vf-2") for e in vf), str(vf))

        # 3. Woche einstellen (Kalender): Wochenwechsel
        seite.evaluate("location.hash = '#kalender'")
        seite.wait_for_timeout(600)
        seite.evaluate("window.V66UI.verfuegbarkeitWoche(null, null, null)")
        seite.wait_for_selector("[data-wenav]", timeout=8000)
        kw0 = seite.locator(".we-nav .sub").inner_text()
        pruefe("Woche einstellen: Kopf zeigt KW", kw0.startswith("KW"), kw0)
        pruefe("Woche einstellen: Reiter «Einzelne Woche» gewählt, keine alten Chips", seite.locator("[data-wetab='woche'][aria-pressed='true']").count() == 1 and seite.locator("[data-wemod]").count() == 0)
        pruefe("Woche einstellen: nennt die Standardwoche", "Standardwoche" in seite.locator("#v59-ov").inner_text())
        n_v = seite.locator(".we-liste >> text=Vergangen").count()
        pruefe("«Vergangen – nur lesen» nicht je Tag", n_v == 0, str(n_v))
        pruefe("Woche einstellen: Erklärung eingeklappt, kein Versionstext sichtbar",
               seite.evaluate("() => { const d = document.querySelector('.we-info'); return !!d && !d.open && !/woche-einstellen-\\d/.test(document.querySelector('#v59-ov').innerText.replace(d.innerText, '')); }"))
        seite.screenshot(path=str(BILDER / "woche_einstellen.png"))
        seite.locator("[data-wenav='1']").click()
        seite.wait_for_timeout(400)
        kw1 = seite.locator(".we-nav .sub").inner_text()
        pruefe("› öffnet die nächste Woche", kw1 != kw0 and kw1.startswith("KW"), f"{kw0} → {kw1}")
        seite.locator("[data-wenav='-1']").click()
        seite.wait_for_timeout(400)
        pruefe("‹ geht zurück", seite.locator(".we-nav .sub").inner_text() == kw0)
        # ungespeicherte Änderung hält den Wechsel an
        seite.locator("[data-wenav='1']").click()
        seite.wait_for_timeout(300)
        li = seite.locator(".we-liste > li:not(.vorbei)").first
        li.locator("[data-wer]").evaluate("(el) => { el.value = '4'; el.dispatchEvent(new Event('input', { bubbles: true })); }")
        kw_vor = seite.locator(".we-nav .sub").inner_text()
        seite.locator("[data-wenav='1']").click()
        seite.wait_for_timeout(300)
        pruefe("mit ungespeicherter Änderung kein Wochenwechsel", seite.locator(".we-nav .sub").inner_text() == kw_vor)
        pruefe("… und eine Meldung", seite.locator("[data-wefehler]").inner_text().strip() != "")
        seite.screenshot(path=str(BILDER / "woche_einstellen_meldung.png"))

        # 4. Zwei Felder in den Planeinstellungen: «Einzelne Woche» → nächste Woche von Hand, Standard bleibt
        seite.evaluate("window.V66UI && 0; window.V59 && window.V59.schliessen && window.V59.schliessen()")
        seite.wait_for_timeout(300)
        seite.evaluate("window.V75UI.flow({ seite: 'allgemein' })")
        seite.wait_for_selector("[data-pe='verfwoche']", timeout=8000)
        pruefe("Planeinstellungen: zwei Felder «Standardwoche» und «Einzelne Woche»", seite.locator("[data-pe='verf']").count() == 1 and seite.locator("[data-pe='verfwoche']").count() == 1)
        seite.locator("[data-pe='verfwoche']").click()
        seite.wait_for_selector("[data-wenav]", timeout=8000)
        pruefe("«Einzelne Woche» öffnet die Woche mit Wochenwechsel", seite.locator("#v59-ov-h").inner_text().strip() == "Woche einstellen")
        # eine Woche weiter (garantiert ohne vergangene Tage), einen Tag von Hand setzen, speichern
        seite.locator("[data-wenav='1']").click()
        seite.wait_for_timeout(400)
        vorher = seite.evaluate(VF_STAND)
        li = seite.locator(".we-liste > li:not(.vorbei)").nth(1)
        zst0 = li.locator("[data-wezst]").inner_text()
        li.locator("[data-wer]").evaluate("(el) => { el.value = '4'; el.dispatchEvent(new Event('input', { bubbles: true })); }")
        zst1 = li.locator("[data-wezst]").inner_text()
        pruefe("Tag ohne eigene Einstellung zeigt «Standard», nach der Änderung «Von Hand»", "tandard" in zst0 and "Hand" in zst1, f"{zst0} → {zst1}")
        seite.locator("[data-weok]").click()
        seite.wait_for_timeout(1200)
        nachher = seite.evaluate(VF_STAND)
        neu_ids = [e["id"] for e in nachher if e["id"] not in [v["id"] for v in vorher] or True]
        tag = [e for e in nachher if e["id"].startswith("vf-2") and e["min"] == 60 and not e["entfernt"]]
        pruefe("von Hand gesetzte Woche = Tageseintrag vf-<Datum>", len(tag) >= 1, str(nachher)[-300:])
        std = [e for e in nachher if e["id"] == "vf-wt-3"]
        pruefe("Standardwoche bleibt unberührt (vf-wt-3 weiter 1:30)", len(std) == 1 and std[0]["min"] == 90, str(std))
        seite.screenshot(path=str(BILDER / "nach_einzelwoche.png"))

        pruefe("keine Konsolenfehler", not konsole, "; ".join(konsole[:3]))
        br.close()
    srv.shutdown()
    print(f"DURCHKLICK PLAN-LAYOUT: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print(" ✗", f)
    return 1 if fehler else 0


if __name__ == "__main__":
    sys.exit(main())
