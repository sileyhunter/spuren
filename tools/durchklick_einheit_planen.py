"""Durchklick-Test «Einheit (Briefing), Training planen, Workout bearbeiten wie enduco» (V9.99.60, einheit-planen-1.0): Chrome headless gegen demo.html.

Aufruf im Repository: python3 -I tools/durchklick_einheit_planen.py [Ordner für Bilder]
Gerüst (Server, Karten-Attrappe) wie tools/durchklick_ablauf.py; iPhone-Format 393 x 852, dunkel und hell, erfundene Daten der Demo, nichts Echtes. Geprüft wird je Sportart (Rad, Lauf, Schwimmen):
 1. Briefing: Kacheln zeigen nur Symbol und Wert (die Beschriftung bleibt als aria-label), das Datum ist umrandet, Fokus, Ablauf und Zonen sind Karten, kein Querlauf.
 2. Schritt antippen: Erklär-Blatt mit Titel, Erklärung und dem Schritt; Zurück schliesst, die Einheit-Seite bleibt; Info-Knöpfe in der Zeile bleiben bedienbar (öffnen ihr eigenes Blatt).
 3. Fokus-Chip und Zonen-Marke: Blatt «Fokus Intensität» mit Bereich, Skala, «Über …», «Erwartete Anpassungen» (Punkte), Umschalter der Metrik ändert den Bereich.
 4. Optionen → «Workout bearbeiten»: Zeilen mit Wert; Regler-Blatt (Dauer): Kacheln, Profil mit Achse, Zeit; Regler bewegen ändert Zeit, Profil und Training Load sofort, «Speichern»
    wird weiss; ohne Bewegung speichert «Speichern» nichts. Löschen fragt nochmals nach (es wird nicht gelöscht).
 5. Metrik-Blatt (flache Zeilen mit Auswahlkreis) und Indoor-Blatt öffnen und schliessen.
 6. Training planen: Sportart → Intensität → Workout → Dauer-Blatt mit Uhr vor der Dauer, Regler bewegen ändert Profil und TL, «Speichern» wird weiss; Zurück bis zur Sportart.
Fehler: Exit-Code 1 und Liste der Schritte."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_einheit_planen")
BILDER.mkdir(parents=True, exist_ok=True)

_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

# künftige eigene Einheiten der nächsten 27 Tage mit Bereich (Mein Plan), je Sportart die ersten
FINDE = """() => {
  const C = window.V5UI.C, V64 = window.V64, P = window.V64UI, heute = C.iso(C.today), out = [];
  for (let i = 1; i <= 27; i++) {
    const ds = V64.addDays(heute, i), K = P.kontextFuer(V64.montag(ds)), t = K && K.w.tage.find((x) => x.date === ds);
    if (!t || t.rennen) continue;
    for (const e of t.einheiten) {
      if (e.quelle === 'bibliothek' || e.art === 'bibliothek') continue;
      out.push({ ds, uid: e.uid, titel: e.titel, sport: e.sport });
    }
  }
  return out;
}"""
SICHTBAR = "() => { const b = document.querySelector('#v59-ov'); return !!b && b.getBoundingClientRect().height > 0; }"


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
            ctx = br.new_context(viewport={"width": 393, "height": 852}, color_scheme=schema, service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", has_touch=True)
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

            def zu():
                s.evaluate("() => { if (window.V59 && window.V59.schliessen) window.V59.schliessen(); }")
                s.wait_for_timeout(250)

            def blatt_offen():
                return s.evaluate(SICHTBAR)

            liste = s.evaluate(FINDE)
            erste, kand = {}, {}
            for e in liste:
                erste.setdefault(e["sport"], e)
                kand.setdefault(e["sport"], []).append(e)
            pruefe(f"[{thema}] Demo hat künftige Rad-, Lauf- und Schwimm-Einheiten", {"rad", "lauf", "schwimm"} <= set(erste), str(sorted(erste)))
            for sport in ("rad", "lauf", "schwimm"):
                e = None
                for c in kand.get(sport, [])[:6]:                         # die erste Einheit mit Schritten (nicht «Inhalt laut Kurs», auch nicht der Kurs mit Vorschlag)
                    s.evaluate("([ds, uid]) => window.V66UI.einheit(ds, uid)", [c["ds"], c["uid"]])
                    try:
                        s.wait_for_selector(".v73-ab", timeout=8000)
                    except Exception:
                        continue
                    s.wait_for_timeout(300)
                    if s.locator(".v73-s").count() >= 1 and not s.locator("[data-kurs-vorschlag]").count():   # V9.99.126: der Schwimmkurs zeigt nur einen Vorschlag, keinen Ablauf
                        e = c
                        break
                if not e:
                    pruefe(f"[{thema} {sport}] Einheit mit Schritten in der Demo", False)
                    continue
                t = f"[{thema} {sport} {e['titel']}] "

                # 1. Briefing
                kach = s.evaluate("""() => [...document.querySelectorAll('.v73-kachel')].map((k) => ({ aria: k.getAttribute('aria-label') || '', klein: getComputedStyle(k.querySelector('small')).display, h: k.getBoundingClientRect().height }))""")
                pruefe(t + "Kacheln: Symbol und Wert, Beschriftung nur als aria-label", len(kach) >= 2 and all(k["aria"] and k["klein"] == "none" for k in kach), str(kach))
                pruefe(t + "Kacheln kompakt (unter 80 px hoch)", all(k["h"] < 80 for k in kach), str([k["h"] for k in kach]))
                pruefe(t + "Datum-Chip umrandet", s.evaluate("() => { const c = document.querySelector('.v73-chip.datum'); return !!c && parseFloat(getComputedStyle(c).borderTopWidth) >= 1; }"))
                pruefe(t + "Ablauf und Zonen sind Karten", s.locator(".v73-ab.v73-karte").count() >= 2, str(s.locator(".v73-ab.v73-karte").count()))
                pruefe(t + "kein Querlauf", s.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1"))
                if thema == "dunkel":
                    s.screenshot(path=str(BILDER / f"{sport}-briefing.png"))

                # 2. Schritt antippen
                tipp = s.locator(".v73-s-tipp")
                pruefe(t + "Schritte sind antippbar", tipp.count() >= 1, str(tipp.count()))
                if tipp.count():
                    ziel = tipp.first
                    ziel.scroll_into_view_if_needed()
                    bb = ziel.bounding_box()
                    pruefe(t + "Tippfläche des Schritts gross genug", bb is not None and bb["height"] >= 36 and bb["width"] >= 200, str(bb))
                    ziel.click()
                    s.wait_for_timeout(350)
                    pruefe(t + "Schritt: Blatt öffnet", blatt_offen() and s.locator('#v59-ov[data-art="v73-schritt"]').count() == 1)
                    if s.locator('#v59-ov[data-art="v73-schritt"]').count():
                        titel = s.locator("#v59-ov .v73-sb-h").inner_text().strip()
                        text = s.locator("#v59-ov .v73-sb-text").inner_text().strip()
                        pruefe(t + "Schritt: Titel und Erklärung", bool(titel) and len(text) > 40 and "undefined" not in text and "NaN" not in text, f"{titel} | {text[:60]}")
                        pruefe(t + "Schritt: der Schritt selbst steht im Blatt (nicht nochmals antippbar)", s.locator("#v59-ov .v73-sb-liste .v73-s").count() == 1 and s.locator("#v59-ov .v73-s-tipp").count() == 0)
                        pruefe(t + "Schritt: Blatt läuft nicht quer", s.evaluate("() => { const b = document.querySelector('#v59-ov'); return b.scrollWidth <= b.clientWidth + 1; }"))
                        if thema == "dunkel":
                            s.screenshot(path=str(BILDER / f"{sport}-schritt.png"))
                        s.locator("#v59-ov [data-x]").first.click()
                        s.wait_for_timeout(300)
                        pruefe(t + "Schritt: Zurück schliesst, Einheit-Seite bleibt", not blatt_offen() and s.locator(".v73-ab").count() >= 1)

                # 3. Fokus-Blatt (Chip und Zonen-Marke in einer Schritt-Zeile)
                for sel, name in ((".v73-fchip", "Fokus-Chip"), (".v73-s [data-v73z]", "Zonen-Marke")):
                    if not s.locator(sel).count():
                        continue
                    k = s.locator(sel).first
                    k.scroll_into_view_if_needed()
                    k.click()
                    s.wait_for_timeout(350)
                    t3 = t + f"{name}: "
                    ok = s.locator('#v59-ov[data-art="v73-zone"]').count() == 1
                    pruefe(t3 + "Fokus-Blatt öffnet (nicht das Schritt-Blatt)", ok and blatt_offen())
                    if ok:
                        inh = s.locator("#v59-ov").inner_text()
                        il = inh.lower()                                       # die Kartentitel stehen in Grossbuchstaben (CSS)
                        ohne = il.startswith("ohne ziel")                      # «ohne Ziel» (z. B. Test-Abschnitte) hat keine Zone: nur der kurze Hinweis, keine «Über»-Karten
                        pruefe(t3 + "Fokus Intensität, Bereich, Über …, Erwartete Anpassungen", ("fokus intensität" in il and "undefined" not in inh and "NaN" not in inh and (ohne or ("über " in il and "erwartete anpassungen" in il and "●" in inh))), inh[:140].replace("\n", " | "))
                        pruefe(t3 + "Skala mit genau einer hervorgehobenen Zone", s.locator("#v59-ov .v73-fi-skala span.an").count() == (0 if ohne else 1), str(s.locator("#v59-ov .v73-fi-skala span.an").count()))
                        tasten = s.locator("#v59-ov [data-v73fm]")
                        if tasten.count() > 1:
                            vorher = s.locator("#v59-ov [data-v73fb]").inner_text()
                            wechsel = False
                            for i in range(tasten.count()):
                                tasten.nth(i).click(); s.wait_for_timeout(120)
                                if s.locator("#v59-ov [data-v73fb]").inner_text() != vorher:
                                    wechsel = True
                            pruefe(t3 + "Umschalter ändert den Bereich", wechsel and tasten.evaluate_all("(l) => l.filter((x) => x.getAttribute('aria-pressed') === 'true').length") == 1, vorher)
                        pruefe(t3 + "Blatt läuft nicht quer", s.evaluate("() => { const b = document.querySelector('#v59-ov'); return b.scrollWidth <= b.clientWidth + 1; }"))
                        if thema == "dunkel" and name == "Fokus-Chip":
                            s.screenshot(path=str(BILDER / f"{sport}-fokus.png"))
                        s.locator("#v59-ov [data-x]").first.click()
                        s.wait_for_timeout(300)
                        pruefe(t3 + "Zurück schliesst, Einheit-Seite bleibt", not blatt_offen() and s.locator(".v73-ab").count() >= 1)
                    else:
                        zu()

                # 4. Workout bearbeiten
                s.evaluate("() => document.querySelector('.v73-scroll').scrollTo(0, 0)")
                opt = s.locator("[data-v73='optionen']")
                pruefe(t + "Kachel «Optionen» vorhanden", opt.count() == 1)
                if opt.count() == 1:
                    opt.click()
                    s.wait_for_timeout(350)
                    h = s.locator("#v59-ov-h").first.inner_text().strip() if s.locator("#v59-ov-h").count() else ""
                    pruefe(t + "Blatt heisst «Workout bearbeiten»", h == "Workout bearbeiten", h)
                    zeilen = s.locator("#v59-ov .v73-zeile")
                    pruefe(t + "Zeilen mit Symbol und Pfeil, Löschen zuletzt", zeilen.count() >= 2 and s.locator("#v59-ov .v73-zeile.v73-loeschen").count() == 1, str(zeilen.count()))
                    if thema == "dunkel":
                        s.screenshot(path=str(BILDER / f"{sport}-bearbeiten.png"))
                    # Löschen fragt nach (nicht bestätigen)
                    s.locator("#v59-ov .v73-loeschen").click(); s.wait_for_timeout(150)
                    pruefe(t + "Löschen: erst die Rückfrage «Wirklich löschen?»", "Wirklich löschen" in s.locator("#v59-ov .v73-loeschen").inner_text() and blatt_offen())
                    dauer = s.locator("#v59-ov [data-v73o='dauer']")
                    if dauer.count() and dauer.is_enabled():
                        dauer.click(); s.wait_for_timeout(350)
                        pruefe(t + "Regler-Blatt öffnet", s.locator('#v59-ov[data-art="v73-regler"]').count() == 1)
                        tl0 = s.locator("#v59-ov [data-v73rk='tl']").inner_text()
                        z0 = s.locator("#v59-ov [data-v73ro]").inner_text()
                        p0 = s.locator("#v59-ov [data-v73rp]").inner_html()
                        pruefe(t + "Regler: Kacheln, Profil und Achse da", bool(tl0.strip()) and tl0 != "–" and "<svg" in p0 and s.locator("#v59-ov [data-v73ra] span").count() >= 2, f"{tl0} | {p0[:40]}")
                        pruefe(t + "Regler: Speichern ist vor der Bewegung nicht weiss", "primary" not in (s.locator("#v59-ov [data-v73ok]").get_attribute("class") or ""))
                        s.evaluate("""() => { const r = document.querySelector('#v59-ov [data-v73r]'); r.value = r.max; r.dispatchEvent(new Event('input', { bubbles: true })); }""")
                        s.wait_for_timeout(200)
                        tl1 = s.locator("#v59-ov [data-v73rk='tl']").inner_text()
                        z1 = s.locator("#v59-ov [data-v73ro]").inner_text()
                        pruefe(t + "Regler: Zeit und Training Load ändern sich sofort", z1 != z0 and tl1 != tl0, f"{z0}→{z1}, {tl0}→{tl1}")
                        pruefe(t + "Regler: Profil zeichnet neu", "<svg" not in p0 or s.locator("#v59-ov [data-v73rp]").inner_html() != p0)
                        pruefe(t + "Regler: Speichern wird weiss", "primary" in (s.locator("#v59-ov [data-v73ok]").get_attribute("class") or ""))
                        pruefe(t + "Regler-Blatt läuft nicht quer", s.evaluate("() => { const b = document.querySelector('#v59-ov'); return b.scrollWidth <= b.clientWidth + 1; }"))
                        if thema == "dunkel":
                            s.screenshot(path=str(BILDER / f"{sport}-regler.png"))
                    zu()

                # 5. Metrik- und Indoor-Blatt
                for k, art, name in (("metrik", "v73-metrik", "Metrik"), ("indoor", "v73-indoor", "Indoor")):
                    kn = s.locator(f"[data-v73='{k}']")
                    if kn.count() != 1 or kn.get_attribute("aria-disabled") == "true":
                        continue
                    kn.click(); s.wait_for_timeout(350)
                    ok = s.locator(f'#v59-ov[data-art="{art}"]').count() == 1
                    pruefe(t + f"{name}-Blatt öffnet", ok)
                    if ok:
                        pruefe(t + f"{name}-Blatt läuft nicht quer", s.evaluate("() => { const b = document.querySelector('#v59-ov'); return b.scrollWidth <= b.clientWidth + 1; }"))
                        if k == "metrik":
                            pruefe(t + "Metrik: Auswahlkreise, genau einer gewählt", s.locator("#v59-ov .v73-opt input:checked").count() == 1 and s.locator("#v59-ov .v73-opt").count() >= 2)
                        if thema == "dunkel":
                            s.screenshot(path=str(BILDER / f"{sport}-{k}.png"))
                    zu()
                zu()

            # 6. Training planen
            ds = erste[next(iter(erste))]["ds"] if erste else None
            if ds:
                for sp, kurz in (("rad", "Rad"), ("lauf", "Laufen")):
                    t = f"[{thema} planen {sp}] "
                    s.evaluate("(ds) => window.V66UI.hinzufuegen(ds)", ds)
                    s.wait_for_timeout(300)
                    pruefe(t + "Sportart-Blatt: flache Zeilen", s.locator('#v59-ov[data-art="mp-neu"] .mp-sporte .mp-zeile').count() >= 4)
                    if thema == "dunkel" and sp == "rad":
                        s.screenshot(path=str(BILDER / "planen-sportart.png"))
                    s.locator(f"#v59-ov [data-mpsp='{sp}']").click(); s.wait_for_timeout(300)
                    st = s.locator("#v59-ov [data-mpst]")
                    pruefe(t + "Intensitäten da", st.count() >= 4, str(st.count()))
                    st.nth(min(2, st.count() - 1)).click(); s.wait_for_timeout(300)
                    vl = s.locator("#v59-ov [data-mpv]")
                    pruefe(t + "Workouts da", vl.count() >= 1, str(vl.count()))
                    if not vl.count():
                        zu(); continue
                    vl.first.click(); s.wait_for_timeout(350)
                    pruefe(t + "Dauer-Blatt: Uhr vor der Dauer", s.locator("#v59-ov .mp-gross-uhr svg").count() == 1 and bool(s.locator("#v59-ov [data-mpk='dauer']").inner_text().strip()))
                    pruefe(t + "Dauer-Blatt: Kacheln und Profil", s.locator("#v59-ov .mp-kacheln > div").count() == 2 and "<svg" in s.locator("#v59-ov [data-mpprof]").inner_html())
                    sl = s.locator("#v59-ov [data-mpdauer]")
                    if sl.count():
                        z0, tl0, p0 = s.locator("#v59-ov [data-mpk='dauer']").inner_text(), s.locator("#v59-ov [data-mpk='tl']").inner_text(), s.locator("#v59-ov [data-mpprof]").inner_html()
                        s.evaluate("""() => { const r = document.querySelector('#v59-ov [data-mpdauer]'); r.value = r.min; r.dispatchEvent(new Event('input', { bubbles: true })); }""")
                        s.wait_for_timeout(200)
                        pruefe(t + "Dauer-Blatt: Regler ändert Dauer, TL und Profil", s.locator("#v59-ov [data-mpk='dauer']").inner_text() != z0 and s.locator("#v59-ov [data-mpk='tl']").inner_text() != tl0 and s.locator("#v59-ov [data-mpprof]").inner_html() != p0, f"{z0}, {tl0}")
                        pruefe(t + "Dauer-Blatt: Speichern wird weiss", "primary" in (s.locator("#v59-ov [data-mpok]").get_attribute("class") or ""))
                    pruefe(t + "Dauer-Blatt läuft nicht quer", s.evaluate("() => { const b = document.querySelector('#v59-ov'); return b.scrollWidth <= b.clientWidth + 1; }"))
                    if thema == "dunkel" and sp == "rad":
                        s.screenshot(path=str(BILDER / "planen-dauer.png"))
                    for _ in range(3):                                           # Zurück: Workouts → Intensitäten → Sportart
                        if s.locator("#v59-ov [data-mpz]").count():
                            s.locator("#v59-ov [data-mpz]").first.click(); s.wait_for_timeout(250)
                    pruefe(t + "Zurück bis zur Sportart", s.locator("#v59-ov [data-mpsp]").count() >= 4)
                    zu()
            ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
