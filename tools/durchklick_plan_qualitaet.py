"""Durchklick-Test Plan-Qualität (V9.99.55, Chat 8 vom 13.12.2026): Chrome headless gegen demo.html (iPhone-Format dunkel und hell, erfundene Demo-Daten, feste Uhr).

Aufruf im Repository: python3 -I tools/durchklick_plan_qualitaet.py [Ordner für Bilder]
Geprüft wird im Browser (derselbe Code wie auf dem iPhone, nicht der Simulator):
1. Plan: die Wochen der Saison – Zahlen endlich (kein NaN/undefined), jede Erholungswoche höchstens 80 % der Belastungswoche davor (erholung-kapazitaet-1.0), der Taper unter 75 % der
   höchsten Belastungswoche davor (taper-von-ist-1.0); Plan-Seite und Phasenblatt öffnen ohne Konsolenfehler.
2. Krank-Rückkehr (krank-rueckkehr-2.0): Profil → Status «Krank» am Mittwoch, nach drei Tagen am Samstag wieder «Aktiv» (feste Uhr): die Rückkehrwoche und die Woche danach sind Erholung,
   an Land nichts Hartes (keine Schlüsseleinheit, keine lange Einheit über Rad 90 / Lauf 45 min), der Hinweis «nichts Hartes, nichts Langes» steht in der Woche, Toast nennt die lockere Woche.
3. Pause-Rückkehr (pause-rueckkehr-1.0, V9.99.72): Status «Trainingspause» zehn Tage, dann «Aktiv»: Toast nennt die Pause, der Grund «pause» wird festgehalten, die Rückkehrwoche ist
   locker (Hinweis «Rückkehr nach Pause»); eine Pause unter 7 Tagen ändert den Plan nicht.
4. Test in der Erholungswoche (erholung-test-1.0, V9.99.86) und Renntempo-Ausfahrt der Halbdistanz (halbdistanz-lang-1.1): im Browser mit demselben Code V64.woche – Lauf-Stufentest am
   Samstag einer Erholungswoche: kein Langer Lauf am Sonntag, Hinweis «entfällt»; Belastungswoche unverändert; Halbdistanz Renntempo-Ausfahrt höchstens 240 min, Langdistanz darüber; in
   den Demo-Wochen nie zwei lange Einheiten an Land an einem Tag der Erholungswoche.
Fehler: Exit-Code 1 und Liste der Schritte."""
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_plan_qualitaet")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG
CHART = eval(re.search(r"^CHART = (.*)$", (ROOT / "tools" / "durchklick_erholung.py").read_text(), re.M).group(1))   # Attrappe für Chart.js (Netz gesperrt)
KEIN_MUELL = re.compile(r"NaN|undefined|Infinity|\[object")

WOCHEN_JS = """(n) => { const P = window.V64UI, V = window.V64, mo = V.montag(new Date().toLocaleDateString('sv-SE')), out = [];
  for (let i = 0; i < n; i++) { const m = V.addDays(mo, 7 * i), K = P.kontextFuer(m); if (!K) continue; const w = K.wPlan || K.w;
    out.push({ mo: m, phase: w.phase, erh: !!w.erholung, taper: !!w.taper, rennen: (w.tage || []).some((t) => t.rennen), std: w.stunden,
      min: (w.tage || []).reduce((s, t) => s + (t.einheiten || []).filter((e) => ['rad', 'lauf', 'schwimm'].includes(e.sport)).reduce((x, e) => x + (e.dauer || 0), 0), 0) }); }
  return out; }"""

TEST_JS = """() => { const V = window.V64, MO = '2027-01-04', SO = '2027-01-10', SA = '2027-01-09';
  const w = (erh, sp) => V.woche({ woche: MO, phase: 'Wettkampfspezifisch', erholung: erh, stunden: 10, modell: 'polarisiert', tests: [{ date: SA, kind: 'stufentest', sport: sp }] });
  const lang = (x, d, sp) => x.tage.find((t) => t.date === d).einheiten.filter((e) => e.sport === sp && e.art === 'lang').length;
  const a = w(true, 'lauf'), b = w(false, 'lauf'), c = w(true, 'rad');
  const rt = (klasse) => { const x = V.woche({ woche: '2027-03-15', phase: 'Wettkampfspezifisch', stunden: 16, modell: 'rennspezifisch', rennen: [{ date: '2027-05-02', prio: 'A', klasse, name: 'X' }] });
    return Math.max(0, ...x.tage.flatMap((t) => t.einheiten).filter((e) => e.sport === 'rad' && /Renntempo/.test(e.titel)).map((e) => e.dauer)); };
  return { erhLauf: lang(a, SO, 'lauf'), erhHinweis: a.hinweise.some((h) => /Langer Lauf am So entfällt/.test(h)), belastLauf: lang(b, SO, 'lauf'), erhRadTest: lang(c, SO, 'lauf'), halb: rt('halb'), lang: rt('lang'),
    v: V.VERSIONS.halbdistanz + '|' + V.VERSIONS.erholungtest }; }"""

STAPEL_JS = """(n) => { const P = window.V64UI, V = window.V64, mo = V.montag(new Date().toLocaleDateString('sv-SE')), out = { wochen: 0, erh: 0, test: 0, stapel: [], nachTest: [] };
  for (let i = 0; i < n; i++) { const m = V.addDays(mo, 7 * i), K = P.kontextFuer(m); if (!K) continue; const w = K.wPlan || K.w; out.wochen++;
    if (!w.erholung || w.taper) continue; out.erh++;
    const T = w.tage || [], land = (e) => (e.sport === 'rad' || e.sport === 'lauf') && e.art === 'lang';
    T.forEach((t, j) => { if ((t.einheiten || []).filter(land).length > 1) out.stapel.push(t.date);
      for (const x of (t.einheiten || []).filter((e) => e.art === 'test' && (e.sport === 'rad' || e.sport === 'lauf'))) { out.test++;
        const nx = T[j + 1]; if (nx && (nx.einheiten || []).some((e) => land(e) && e.sport === x.sport)) out.nachTest.push(nx.date); } }); }
  return out; }"""

LAND_JS = """([mos, ab]) => { const P = window.V64UI, out = [];
  for (const m of mos) { const K = P.kontextFuer(m), w = K.wPlan || K.w;
    out.push({ mo: m, erh: !!w.erholung, hinweise: w.hinweise || [], e: (w.tage || []).filter((t) => t.date >= ab).flatMap((t) => (t.einheiten || []).map((e) => ({ date: t.date, sport: e.sport, titel: e.titel, art: e.art, dauer: e.dauer, schluessel: !!(e.schluessel || e.art === 'schluessel_s'), test: e.art === 'test' }))) }); }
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

        def seite_oeffnen(ctx, ziel=""):
            s = ctx.new_page()
            s.on("console", lambda m: konsole.append(m.text) if m.type == "error" and "ERR_FAILED" not in m.text and "Failed to load resource" not in m.text else None)
            s.on("pageerror", lambda e: konsole.append(f"Seitenfehler: {e}"))

            def fremd(route):
                u = route.request.url
                if u.endswith("maplibre-gl.js"):
                    route.fulfill(status=200, content_type="application/javascript", body=ATTRAPPE)
                elif u.endswith("maplibre-gl.css"):
                    route.fulfill(status=200, content_type="text/css", body="")
                elif u.endswith("chart.umd.min.js"):
                    route.fulfill(status=200, content_type="application/javascript", body=CHART)
                elif "wmts.geo.admin.ch" in u:
                    route.fulfill(status=200, content_type="image/png", body=PNG)
                else:
                    route.abort()

            s.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
            s.goto(f"http://127.0.0.1:{port}/demo.html{ziel}")
            s.wait_for_selector("#map canvas", state="attached", timeout=15000)
            s.wait_for_timeout(900)
            return s

        def lauf(farbe, suffix):
            ctx = br.new_context(viewport={"width": 393, "height": 852}, color_scheme=farbe, service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2)
            ctx.clock.set_fixed_time("2026-12-16T08:00:00+01:00")                      # Mittwoch
            s = seite_oeffnen(ctx)

            # ---- 1. Plan: Wochen der Saison
            s.evaluate("location.hash = '#plan'")
            s.wait_for_selector("#pl-phasen .pl-ph-k", timeout=8000)
            s.wait_for_timeout(500)
            s.screenshot(path=str(BILDER / f"plan{suffix}.png"))
            txt = s.locator("#pl-phasen").inner_text()
            pruefe(f"{farbe}: Plan – Phasen ohne NaN/undefined", not KEIN_MUELL.search(txt), txt[:200])
            W = s.evaluate(WOCHEN_JS, 30)
            pruefe(f"{farbe}: Plan – mindestens 10 Wochen berechnet", len(W) >= 10, str(len(W)))
            pruefe(f"{farbe}: Plan – alle Wochenstunden endlich", all(isinstance(w["std"], (int, float)) and w["std"] >= 0 and w["min"] >= 0 for w in W), str(W[:3]))
            vor = None
            for w in W:
                if w["rennen"]:
                    vor = None
                    continue
                if w["erh"] and vor and vor["min"] > 120 and not w["phase"].startswith("B-Rennen"):
                    pruefe(f"{farbe}: Plan – Erholungswoche {w['mo']} ≤ 80 % der Woche davor", w["min"] <= 0.8 * vor["min"] + 15, f"{w['min']} min nach {vor['min']} min")
                if not w["erh"] and not w["taper"] and not w["phase"].startswith("B-Rennen"):
                    vor = w
            spitze = max([w["min"] for w in W if not w["erh"] and not w["taper"] and not w["rennen"] and not w["phase"].startswith("B-Rennen")] or [0])
            for w in [w for w in W if w["taper"] and not w["rennen"]]:
                pruefe(f"{farbe}: Plan – Taper-Woche {w['mo']} unter 75 % der höchsten Belastungswoche", spitze == 0 or w["min"] <= 0.75 * spitze + 15, f"{w['min']} min, Spitze {spitze} min")
            s.locator("#pl-phasen .pl-ph-k").first.click()
            s.wait_for_selector("#v59-ov .pb-w", timeout=8000)
            pruefe(f"{farbe}: Plan – Phasenblatt ohne NaN/undefined", not KEIN_MUELL.search(s.locator("#v59-ov").inner_text()))
            s.keyboard.press("Escape")
            s.wait_for_timeout(300)

            # ---- 1b. Test in der Erholungswoche, Renntempo-Ausfahrt der Halbdistanz (V9.99.86)
            T = s.evaluate(TEST_JS)
            pruefe(f"{farbe}: Test – Erholungswoche, Lauf-Test am Samstag: kein Langer Lauf am Sonntag", T["erhLauf"] == 0, str(T))
            pruefe(f"{farbe}: Test – Hinweis «Langer Lauf am So entfällt» steht in der Woche", T["erhHinweis"], str(T))
            pruefe(f"{farbe}: Test – Belastungswoche behält den Langen Lauf", T["belastLauf"] == 1, str(T))
            pruefe(f"{farbe}: Test – Rad-Test ersetzt keinen Langen Lauf", T["erhRadTest"] == 1, str(T))
            pruefe(f"{farbe}: Halbdistanz – Renntempo-Ausfahrt höchstens 240 min, Langdistanz darüber", 0 < T["halb"] <= 240 < T["lang"], str(T))
            pruefe(f"{farbe}: Kennungen halbdistanz-lang-1.1 und erholung-test-1.0 in der Seite", T["v"] == "halbdistanz-lang-1.1|erholung-test-1.0", str(T))
            X = s.evaluate(STAPEL_JS, 60)
            pruefe(f"{farbe}: Plan – {X['erh']} Erholungswochen der Demo, nie zwei lange Einheiten an Land an einem Tag", not X["stapel"], str(X))
            pruefe(f"{farbe}: Plan – nie lange Einheit derselben Sportart direkt nach dem Test ({X['test']} Tests)", not X["nachTest"], str(X))

            # ---- 2. Krank-Rückkehr
            s.locator("#nav-profil").click()
            s.wait_for_selector("[data-pf-status]", timeout=8000)
            s.locator("[data-pf-status]").click()
            s.wait_for_selector("[data-pe-st]", timeout=8000)
            s.locator('[data-pe-st="krank"]').click()
            s.wait_for_function("window.V75UI.statusJetzt().art === 'krank'", timeout=15000)
            ab = s.evaluate("window.V75UI.statusJetzt().ab")
            pruefe(f"{farbe}: Krank – ab Mittwoch 16.12. gespeichert", ab == "2026-12-16", str(ab))
            ctx.clock.set_fixed_time("2026-12-19T08:00:00+01:00")                      # Samstag: drei Tage krank (16. bis 18.12.)
            s.reload()
            s.wait_for_selector("#map canvas", state="attached", timeout=15000)
            s.wait_for_timeout(900)
            s.locator("#nav-profil").click()
            s.wait_for_selector("[data-pf-status]", timeout=8000)
            s.locator("[data-pf-status]").click()
            s.wait_for_selector("[data-pe-st]", timeout=8000)
            s.locator('[data-pe-st="aktiv"]').click()
            s.wait_for_function("window.V75UI.statusJetzt().art === 'aktiv'", timeout=15000)
            s.wait_for_timeout(900)
            toast = s.locator(".toast, #toast, [role=status]").all_inner_texts()
            pruefe(f"{farbe}: Rückkehr – Toast nennt die lockere Rückkehrwoche", any("lockere Rückkehrwoche" in t for t in toast), str(toast)[:200])
            s.screenshot(path=str(BILDER / f"rueckkehr{suffix}.png"))
            E = s.evaluate("window.V75UI.einstellungen().krank")
            pruefe(f"{farbe}: Rückkehr – Krankheit 16. bis 18.12. festgehalten", E and E["von"] == "2026-12-16" and E["bis"] == "2026-12-18", str(E))
            Wk = s.evaluate(LAND_JS, [["2026-12-14", "2026-12-21"], "2026-12-19"])
            for w in Wk:
                pruefe(f"{farbe}: Rückkehr – Woche {w['mo']} ist Erholung", w["erh"], str(w["erh"]))
                pruefe(f"{farbe}: Rückkehr – Woche {w['mo']} nennt «nichts Hartes, nichts Langes»", any("nichts Hartes, nichts Langes" in h for h in w["hinweise"]), str(w["hinweise"])[:200])
                land = [e for e in w["e"] if e["sport"] in ("rad", "lauf") and not e["test"]]
                pruefe(f"{farbe}: Rückkehr – Woche {w['mo']} ohne Schlüsseleinheit an Land", not any(e["schluessel"] for e in land), str([e["titel"] for e in land if e["schluessel"]]))
                pruefe(f"{farbe}: Rückkehr – Woche {w['mo']}: Rad höchstens 90, Lauf höchstens 45 min", all(e["dauer"] <= (90 if e["sport"] == "rad" else 45) for e in land), str([(e["titel"], e["dauer"]) for e in land if e["dauer"] > (90 if e["sport"] == "rad" else 45)]))

            # ---- 3. Pause-Rückkehr (pause-rueckkehr-1.0): «Trainingspause» ab Samstag 19.12., nach zehn Tagen am Dienstag 29.12. wieder «Aktiv»: eine lockere Woche, Text nennt die Pause
            s.locator("#nav-profil").click()
            s.wait_for_selector("[data-pf-status]", timeout=8000)
            s.locator("[data-pf-status]").click()
            s.wait_for_selector("[data-pe-st]", timeout=8000)
            s.locator('[data-pe-st="pause"]').click()
            s.wait_for_function("window.V75UI.statusJetzt().art === 'pause'", timeout=15000)
            ab = s.evaluate("window.V75UI.statusJetzt().ab")
            pruefe(f"{farbe}: Pause – ab Samstag 19.12. gespeichert", ab == "2026-12-19", str(ab))
            ctx.clock.set_fixed_time("2026-12-29T08:00:00+01:00")                      # Dienstag: zehn Tage Pause (19. bis 28.12.)
            s.reload()
            s.wait_for_selector("#map canvas", state="attached", timeout=15000)
            s.wait_for_timeout(900)
            s.locator("#nav-profil").click()
            s.wait_for_selector("[data-pf-status]", timeout=8000)
            s.locator("[data-pf-status]").click()
            s.wait_for_selector("[data-pe-st]", timeout=8000)
            s.locator('[data-pe-st="aktiv"]').click()
            s.wait_for_function("window.V75UI.statusJetzt().art === 'aktiv'", timeout=15000)
            s.wait_for_timeout(900)
            toast = s.locator(".toast, #toast, [role=status]").all_inner_texts()
            pruefe(f"{farbe}: Pause – Toast nennt Pause und lockere Rückkehrwoche", any("Pause" in t and "lockere Rückkehrwoche" in t and "Krankheit" not in t for t in toast), str(toast)[:240])
            s.screenshot(path=str(BILDER / f"pause-rueckkehr{suffix}.png"))
            E = s.evaluate("window.V75UI.einstellungen().krank")
            pruefe(f"{farbe}: Pause – 19. bis 28.12. mit Grund «pause» festgehalten", E and E["von"] == "2026-12-19" and E["bis"] == "2026-12-28" and E.get("grund") == "pause", str(E))
            Wp = s.evaluate(LAND_JS, [["2026-12-28"], "2026-12-29"])
            for w in Wp:
                pruefe(f"{farbe}: Pause – Woche {w['mo']} ist Erholung", w["erh"], str(w["erh"]))
                pruefe(f"{farbe}: Pause – Woche {w['mo']} nennt «Rückkehr nach Pause» und «nichts Hartes, nichts Langes»", any("Rückkehr nach Pause" in h and "nichts Hartes, nichts Langes" in h for h in w["hinweise"]), str(w["hinweise"])[:240])
                land = [e for e in w["e"] if e["sport"] in ("rad", "lauf") and not e["test"]]
                pruefe(f"{farbe}: Pause – Woche {w['mo']} ohne Schlüsseleinheit an Land", not any(e["schluessel"] for e in land), str([e["titel"] for e in land if e["schluessel"]]))
                pruefe(f"{farbe}: Pause – Woche {w['mo']}: Rad höchstens 90, Lauf höchstens 45 min", all(e["dauer"] <= (90 if e["sport"] == "rad" else 45) for e in land), str([(e["titel"], e["dauer"]) for e in land if e["dauer"] > (90 if e["sport"] == "rad" else 45)]))
            # kurze Pause (unter 7 Tagen) ändert den Plan nicht: Status Pause am 29.12., Aktiv am 2.1. (4 Tage) – kein Datensatz, keine Rückkehrwoche
            s.locator("#nav-profil").click()
            s.wait_for_selector("[data-pf-status]", timeout=8000)
            s.locator("[data-pf-status]").click()
            s.wait_for_selector("[data-pe-st]", timeout=8000)
            s.locator('[data-pe-st="pause"]').click()
            s.wait_for_function("window.V75UI.statusJetzt().art === 'pause'", timeout=15000)
            ctx.clock.set_fixed_time("2027-01-02T08:00:00+01:00")
            s.reload()
            s.wait_for_selector("#map canvas", state="attached", timeout=15000)
            s.wait_for_timeout(900)
            s.locator("#nav-profil").click()
            s.wait_for_selector("[data-pf-status]", timeout=8000)
            s.locator("[data-pf-status]").click()
            s.wait_for_selector("[data-pe-st]", timeout=8000)
            s.locator('[data-pe-st="aktiv"]').click()
            s.wait_for_function("window.V75UI.statusJetzt().art === 'aktiv'", timeout=15000)
            s.wait_for_timeout(900)
            toast = s.locator(".toast, #toast, [role=status]").all_inner_texts()
            pruefe(f"{farbe}: kurze Pause (4 Tage) – keine Rückkehrwoche im Toast", not any("lockere Rückkehrwoche" in t for t in toast), str(toast)[:200])
            E = s.evaluate("window.V75UI.einstellungen().krank")
            pruefe(f"{farbe}: kurze Pause (4 Tage) – nichts festgehalten", not E or E.get("grund") != "pause" or E.get("von") != "2026-12-29", str(E))
            ctx.close()

        lauf("dark", "")
        lauf("light", "-hell")
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK PLAN-QUALITÄT: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    print(f"Bilder: {BILDER}")
    sys.exit(1 if fehler else 0)


main()
