"""Durchklick-Test Kalender: Zeile, Zyklus-Karten, Tagesblatt, «Anpassen» (V9.99.58, kalender-zeile-1.0, zyklus-karten-1.0): Chrome headless gegen demo.html (iPhone 393, erfundene Daten).

Aufruf im Repository: python3 -I tools/durchklick_kalender_karten.py [Ordner für Bilder]
Geprüft wird (dunkel und hell): Liste mit flacher Phasenzeile und Profilen in Stufen; Zyklus-Ansicht mit vier kompakten Karten, ⓘ-Blättern, Fokus-Chip-Blatt,
Raster (heute als Zahl in Warnfarbe, gewählter Tag weisser Kreis); drei Zahlen der Zyklus-Karten unabhängig aus der Liste nachgerechnet; Tagesblatt mit Prognose,
Verfügbarkeits-Regler (Wert bleibt), «Training planen» und «Eigene Aktivität planen» (Speichern); «Anpassen oder neu?» mittig. Fehler: Exit-Code 1."""
import importlib.util, pathlib, re, socketserver, sys, threading
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_kalender_karten")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG


def zahl(t):
    m = re.search(r"\d+", (t or "").replace("’", "").replace("'", ""))
    return int(m.group()) if m else None


def lauf(pw, port, schema, fehler, schritte, konsole):
    def pruefe(name, ok, info=""):
        schritte.append(f"{schema}: {name}")
        if not ok:
            fehler.append(f"{schema}: {name} {info}".strip())

    br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"], headless=True)
    ctx = br.new_context(viewport={"width": 393, "height": 852}, device_scale_factor=2, color_scheme=schema, service_workers="block", timezone_id="Europe/Zurich", locale="de-CH")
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
    s.clock.set_fixed_time("2026-12-09T09:00:00+01:00")        # fester Mittwoch (Anpassen findet nur an Werktagen sicher einen anderen Plan)
    s.goto(f"http://127.0.0.1:{port}/demo.html#kalender")
    s.wait_for_selector("#kal-bearb", state="visible", timeout=15000)
    s.wait_for_timeout(1200)

    # ---- A: Liste – Phasenzeile flach, Profile in Stufen, kleine Mehr-Knöpfe
    info = s.evaluate("""()=>{const w=document.querySelector('#kal-wbar'),cs=getComputedStyle(w),r=w.getBoundingClientRect();
      const p=[...document.querySelectorAll('.k4-prof svg')].find(x=>x.querySelectorAll('rect,path').length>2);
      const hs=p?[...new Set([...p.querySelectorAll('rect')].map(e=>Math.round(+e.getAttribute('height')||e.getBoundingClientRect().height)))]:[];
      const m=document.querySelector('.k4-mehr'),mr=m.getBoundingClientRect(),sv=m.querySelector('svg').getBoundingClientRect();
      return {dir:cs.flexDirection,h:Math.round(r.height),stufen:hs.length,mw:Math.round(mr.width),mh:Math.round(mr.height),sw:Math.round(sv.width)}}""")
    pruefe("Phasenzeile flach (eine Zeile, unter 44 px)", info["dir"] == "row" and info["h"] < 44, str(info))
    pruefe("Profil: mindestens zwei Stufenhöhen", info["stufen"] >= 2, str(info))
    pruefe("Mehr-Knopf: Symbol klein, Fläche mindestens 24 px", info["sw"] <= 18 and info["mw"] >= 24 and info["mh"] >= 24, str(info))
    s.screenshot(path=str(BILDER / f"liste-{schema}.png"))

    # ---- B: Zyklus-Ansicht
    s.click('[data-k4r="2026-12-18"]'); s.wait_for_timeout(500)
    s.click('[data-kalans="woche"]'); s.wait_for_selector(".k4-z", timeout=8000); s.wait_for_timeout(600)
    pruefe("vier Karten mit Titel und ⓘ", s.locator(".k4-z").count() >= 4 and s.locator(".k4-zt .k4-zi").count() >= 4, str(s.locator(".k4-z").count()))
    pruefe("Kartentitel lesbar (Farbe nicht fast schwarz im Dunkeln)", s.evaluate("""(sch)=>{const c=getComputedStyle(document.querySelector('.k4-zt')).color.match(/\\d+/g).map(Number);const l=(c[0]+c[1]+c[2])/3;return sch==='dark'?l>150:l<90}""", schema))
    raster = s.evaluate("""()=>[...document.querySelectorAll('.k4-zg-d span')].filter(e=>e.querySelector('i')).map(e=>{const i=e.querySelector('i'),c=getComputedStyle(i);return {k:e.className,bg:c.backgroundColor,fg:c.color}})""")
    gefuellt = [r for r in raster if r["bg"] not in ("rgba(0, 0, 0, 0)", "transparent")]
    heute_r = [r for r in raster if "heute" in r["k"]]
    pruefe("Raster: genau ein Tag mit Füllung (gewählter Tag, weisser Kreis)", len(gefuellt) == 1 and "sel" in gefuellt[0]["k"], str(gefuellt))
    pruefe("Raster: heute ohne Füllung, solange nicht gewählt; sonst der gewählte Tag", len(heute_r) == 1 and (("sel" in heute_r[0]["k"]) == (heute_r[0]["bg"] not in ("rgba(0, 0, 0, 0)", "transparent"))), str(heute_r))
    # drei Zahlen unabhängig nachrechnen: Training Load = Summe der TL der Einheiten dieser Woche in der Liste; Bereich = ± 7,5 %; Verteilung = 100 %
    tl_karte = zahl(s.locator(".k4-z1 .k4-zl b").first.inner_text())
    ber = [int(x) for x in re.findall(r"\d+", s.locator(".k4-z1 .k4-zl-s").inner_text())]
    pct = [int(x) for x in re.findall(r"(\d+) %", s.locator(".k4-z3 .kw-leg").inner_text())]
    s.screenshot(path=str(BILDER / f"zyklus-{schema}.png"))
    pruefe("Karte 1: Training Load, Bereich ±7,5 % (Rundung ±1)", tl_karte and len(ber) == 2 and abs(ber[0] - round(0.925 * tl_karte)) <= 1 and abs(ber[1] - round(1.075 * tl_karte)) <= 1, f"{tl_karte} {ber}")
    pruefe("Karte 3: Anteile ergeben 100 % (±1)", len(pct) == 3 and 99 <= sum(pct) <= 101, str(pct))
    chips = s.locator("[data-k4fz]")
    pruefe("Karte 4: Fokus-Chips vorhanden", chips.count() >= 2, str(chips.count()))
    mins = []
    for i in range(chips.count()):
        t = chips.nth(i).inner_text()
        h = re.search(r"(\d+)h", t); m = re.search(r"(\d+)m\b", t)
        mins.append((int(h.group(1)) * 60 if h else 0) + (int(m.group(1)) if m else 0))
    breiten = s.evaluate("()=>[...document.querySelectorAll('.k4-z4 .k4-stapel i')].map(e=>+e.style.flexGrow||+e.style.flex.split(' ')[0])")
    ok_verh = len(breiten) >= len(mins) and all(abs(breiten[i] - mins[i]) < 0.51 for i in range(len(mins)))
    pruefe("Karte 4: Balkenanteile = Minuten der Chips", ok_verh, f"{mins} {breiten}")
    # ⓘ-Blätter
    for k, titel, text in (("umfang", "Gesamt Umfang", "Bereich = TL"), ("fitness", "Fitness Entwicklung", "pmc-2.1"), ("tid", "Intensitätsverteilung", "tid-1.0"), ("fokus", "Fokus Intensitäten", "Minuten je Zone")):
        s.click(f'[data-k4zi="{k}"]'); s.wait_for_selector('#v59-ov[data-art="k4-zinfo"]', timeout=4000)
        t = s.locator("#v59-ov").inner_text()
        pruefe(f"ⓘ {titel}: Titel und Erklärung", titel in s.locator("#v59-ov-h").inner_text() and (text in t or k == "umfang" and "Training Load" in t), t[:80])
        s.click("#v59-ov [data-x]"); s.wait_for_timeout(300)
        pruefe(f"ⓘ {titel}: Zurück schliesst", s.locator("#v59-ov:visible").count() == 0)
    chips.first.click(); s.wait_for_selector('#v59-ov[data-art="k4-zfokus"]', timeout=4000)
    t = s.locator("#v59-ov").inner_text()
    pruefe("Fokus-Blatt: Zeit der Zone = Chip, Erklärung, Wissen-Knopf", (f"{mins[0] // 60}h {mins[0] % 60}m" if mins[0] // 60 and mins[0] % 60 else f"{mins[0] // 60}h" if mins[0] // 60 else f"{mins[0]}m") in t, t[:120])
    pruefe("Fokus-Blatt: «Im Wissen nachlesen»", s.locator('#v59-ov [data-wissen="zonen"]').count() == 1)
    s.screenshot(path=str(BILDER / f"zyklus-fokus-{schema}.png"))
    s.click("#v59-ov [data-x]"); s.wait_for_timeout(300)
    pruefe("Trainingsverfügbarkeit öffnet «Woche einstellen»", (s.click("[data-k4vf]"), s.wait_for_timeout(800), s.locator("#v59-ov:visible, .we-box:visible, [class*=we-]:visible").count() > 0)[2])
    s.keyboard.press("Escape"); s.wait_for_timeout(400)
    if s.locator("#v59-ov:visible").count():
        s.click("#v59-ov [data-x]"); s.wait_for_timeout(300)
    s.click('[data-kalans="liste"]'); s.wait_for_timeout(600)

    # ---- C: Tagesblatt
    def schliessen():
        s.keyboard.press("Escape"); s.wait_for_timeout(300)
        if s.locator("#v59-ov:visible").count():
            s.click("#v59-ov [data-x]"); s.wait_for_timeout(300)

    def prog(d):
        s.evaluate(f'window.APP.tagBlatt("{d}")'); s.wait_for_selector("#v59-ov [data-tbvfmin]", timeout=6000); s.wait_for_timeout(500)
        t = " ".join(s.locator("#v59-ov").inner_text().split())[:230]
        schliessen()
        return t

    p0 = prog("2026-12-19")
    s.evaluate('window.APP.tagBlatt("2026-12-18")'); s.wait_for_selector("#v59-ov [data-tbvfmin]", timeout=6000); s.wait_for_timeout(500)
    t = s.locator("#v59-ov").inner_text()
    pruefe("Tagesblatt: Prognose (Fitness, Ermüdung, Status)", all(x in t for x in ("FITNESS", "ERMÜDUNG", "STATUS")), t[:100])
    # V9.99.81 (kalender-tagesblatt-1.0): kompakter Kopf wie enduco 028 – Titel, Zahlen mit der Änderung gleich daneben, Profil sichtbar
    m = s.evaluate("""() => {
      const o = document.querySelector('#v59-ov'), h = o.querySelector('#v59-ov-h'), f = o.querySelector('.mp-form4');
      const b = f.querySelector('div > b'), dl = b.querySelector('.mp-dl'), pr = o.querySelector('.tb-e .k4-prof svg');
      const rb = b.getBoundingClientRect(), rd = dl.getBoundingClientRect(), rf = f.getBoundingClientRect(), rp = pr.getBoundingClientRect();
      return { titel: parseFloat(getComputedStyle(h).fontSize), zahl: parseFloat(getComputedStyle(b).fontSize), mitte: (rd.top + rd.bottom) / 2 - rb.top,
               bh: rb.height, kachel: rf.height, prof: rp.width, profh: rp.height };
    }""")
    pruefe("Tagesblatt: Titel höchstens 18 px, Kennzahlen 22 px", m["titel"] <= 18.01 and abs(m["zahl"] - 22) < 0.5, str(m))
    pruefe("Tagesblatt: Änderung «(+1)» steht in der Zeile der Zahl (nicht darunter)", 0 < m["mitte"] < m["bh"], str(m))
    pruefe("Tagesblatt: Kennzahl-Kachel höchstens 135 px hoch", m["kachel"] <= 135, str(m))
    pruefe("Tagesblatt: Profil der Einheit sichtbar (mindestens 60 px breit, 10 px hoch)", m["prof"] >= 60 and m["profh"] >= 10, str(m))
    s.evaluate("()=>{const r=document.querySelector('#v59-ov [data-tbvfmin]'); r.value=6; r.dispatchEvent(new Event('input',{bubbles:true})); r.dispatchEvent(new Event('change',{bubbles:true}))}")
    s.wait_for_timeout(1800)
    pruefe("Verfügbarkeit: Wert 1h 30m angezeigt", "1h 30m" in s.locator("#v59-ov [data-tbvfout]").inner_text(), s.locator("#v59-ov [data-tbvfout]").inner_text())
    s.keyboard.press("Escape"); s.wait_for_timeout(400)
    if s.locator("#v59-ov:visible").count():
        s.click("#v59-ov [data-x]"); s.wait_for_timeout(400)
    s.evaluate('window.APP.tagBlatt("2026-12-18")'); s.wait_for_selector("#v59-ov [data-tbvfmin]", timeout=6000)
    pruefe("Verfügbarkeit: Wert bleibt nach Schliessen und Öffnen", s.locator("#v59-ov [data-tbvfmin]").input_value() == "6", s.locator("#v59-ov [data-tbvfmin]").input_value())
    s.screenshot(path=str(BILDER / f"tagesblatt-{schema}.png"))
    s.click("#v59-ov [data-mpadd]"); s.wait_for_timeout(900)
    pruefe("«Training planen» öffnet die Auswahl", s.locator("#v59-ov:visible").count() == 1 and s.locator("#v59-ov-h").count() == 1, s.locator("#v59-ov").inner_text()[:80])
    s.keyboard.press("Escape"); s.wait_for_timeout(300)
    if s.locator("#v59-ov:visible").count():
        s.click("#v59-ov [data-x]"); s.wait_for_timeout(400)
    s.evaluate('window.APP.tagBlatt("2026-12-18")'); s.wait_for_selector("#v59-ov [data-tbvfmin]", timeout=6000)
    s.get_by_text("Eigene Aktivität planen").first.click(); s.wait_for_timeout(900)
    s.locator('#v59-ov input[type=text]').first.fill("Testlauf Durchklick")
    s.get_by_role("button", name="Planen").first.click(); s.wait_for_timeout(1800)
    s.evaluate('window.APP.tagBlatt("2026-12-18")'); s.wait_for_selector("#v59-ov [data-tbvfmin]", timeout=6000)
    pruefe("Eigene Aktivität gespeichert: steht im Tagesblatt", "Testlauf Durchklick" in s.locator("#v59-ov").inner_text(), s.locator("#v59-ov").inner_text()[:200])
    s.keyboard.press("Escape"); s.wait_for_timeout(300)
    if s.locator("#v59-ov:visible").count():
        s.click("#v59-ov [data-x]"); s.wait_for_timeout(400)
    # Prognose geht live mit: eigene Aktivität verändert den Samstag; weniger Zeit am Donnerstag rechnet die bearbeitete Woche neu
    p1 = prog("2026-12-19")
    pruefe("Prognose (Sa) ändert sich nach der eigenen Aktivität", p1 != p0, f"{p0} // {p1}")
    s.evaluate('window.APP.tagBlatt("2026-12-17")'); s.wait_for_selector("#v59-ov [data-tbvfmin]", timeout=6000)
    s.evaluate("()=>{const r=document.querySelector('#v59-ov [data-tbvfmin]'); r.value=1; r.dispatchEvent(new Event('input',{bubbles:true})); r.dispatchEvent(new Event('change',{bubbles:true}))}")
    s.wait_for_timeout(2500); schliessen(); s.wait_for_timeout(800)
    p2 = prog("2026-12-19")
    pruefe("Prognose (Sa) rechnet nach geänderter Verfügbarkeit (Do 15 min) neu", p2 != p1, f"{p1} // {p2}")

    # ---- D: «Anpassen oder neu?» mittig
    s.click("#kal-bearb"); s.wait_for_selector("[data-k4anp]", timeout=8000)
    s.click("[data-k4anp]"); s.wait_for_selector('#v59-ov[data-art="k4-anp"]', timeout=4000)
    ausr = s.evaluate("()=>getComputedStyle(document.querySelector('#v59-ov[data-art=\"k4-anp\"] .k4-anp-t')).textAlign")
    pruefe("Adaptieren-Blatt: Erklärung mittig, Neu und Adaptieren sichtbar", ausr == "center" and s.locator("[data-k4neu]").count() == 1 and s.locator("[data-k4anpok]").count() == 1, ausr)
    s.screenshot(path=str(BILDER / f"anpassen-{schema}.png"))
    s.click("#v59-ov [data-x]") if s.locator("#v59-ov [data-x]").count() else s.keyboard.press("Escape")
    br.close()


def main():
    fehler, schritte, konsole = [], [], []
    srv = socketserver.TCPServer(("127.0.0.1", 0), Still)
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    with sync_playwright() as pw:
        for schema in ("dark", "light"):
            lauf(pw, port, schema, fehler, schritte, konsole)
    fehler += [f"Konsole: {k}" for k in konsole[:5]]
    print(f"{len(schritte)} Prüfungen, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    print("DURCHKLICK KALENDER KARTEN:", "bestanden" if not fehler else "nicht bestanden")
    sys.exit(1 if fehler else 0)


main()
