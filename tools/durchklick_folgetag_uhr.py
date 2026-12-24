"""Durchklick «Folgetag, Uhr und Sätze» (V9.99.150: nach-belastung-1.0, senden-haengt-1.0, kurz-saetze-1.0): Chrome headless gegen demo.html, iPhone-Format dunkel und hell, feste Uhr, erfundene Daten.

Aufruf im Repository: python3 -I tools/durchklick_folgetag_uhr.py [Ordner für Bilder]
1. Ein übernommener, aber nicht ausgeführter Auftrag «heute»: Startseite, Einheit und Tagesblatt zeigen «Noch nicht auf der Uhr» mit Uhrzeit und nächstem Update; steht die alte Fassung auf der Uhr, sagt es die Zeile; ein Auftrag, den das
   Update nicht kannte, hat «Heute senden»; ist die Einheit gemacht oder der Auftrag erledigt, steht nichts.
2. Gestern Trainingslast über 200, heute etwas Hartes: Der Coach fragt auf der Startseite einmal, mit «locker».
3. Kurze Intervalle ohne Schritte der Uhr: Die Seite liest die Sätze einmal aus den Sekundenwerten; fällt der letzte ab, plant sie wieder 2 Serien, und beim nächsten Öffnen lädt sie nichts mehr.
Nichts ragt über den Rand, Knöpfe mindestens 24 px hoch, keine Konsolenfehler. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_folgetag_uhr")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

FINDE = """(hart) => { const C = window.V5UI.C, V64 = window.V64, P = window.V64UI, V66 = window.V66, h = C.iso(C.today);
  for (let i = 1; i <= 20; i++) { const ds = V64.addDays(h, i), K = P.kontextFuer(V64.montag(ds)), t = K && K.w.tage.find((x) => x.date === ds); if (!t || t.rennen || t.gesperrt) continue;
    const e = t.einheiten.find((x) => !V66.garminGrund(x) && x.art !== 'bibliothek' && (x.sport === 'rad' || x.sport === 'lauf') && (!hart || V66.hart(x))); if (e) return { ds, vor: V64.addDays(ds, -1), uid: e.uid, titel: e.titel, sport: e.sport }; } return null; }"""
AUFTRAG = """([ds, uid, o]) => { const C = window.V5UI.C; C.D.updated = o.updated; C.D.updated_lauf = o.lauf || 'Tag-Update';
  const a = { id: 'gs-' + ds, date: ds, status: o.status || 'offen', modus: 'heute', erstellt: ds + 'T' + o.erstellt + ':00+01:00', einheiten: [{ uid }] };
  C.D.garmin_auftraege = (C.D.garmin_auftraege || []).filter((x) => x.id !== a.id).concat(o.lokal ? [] : [a]); window.V5UI.Inbox.data.garmin_senden = o.lokal ? [a] : [];
  C.D.plan_garmin = (C.D.plan_garmin || []).filter((g) => g.date !== ds).concat(o.alt ? [{ uid, date: ds, fassung: 'alt', titel: 'alt', sport: 'rad', workout_id: 1 }] : []); window.V6H.zeichnen(); }"""
ZEILE = """(w) => { const z = document.querySelector(w + ' .nau'); if (!z) return null; const r = z.getBoundingClientRect(), b = z.querySelector('button'); return { t: z.innerText, breit: r.right <= innerWidth + 1 && z.scrollWidth <= z.clientWidth + 1, hoch: b ? Math.round(b.getBoundingClientRect().height) : null }; }"""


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
        for schema in ("dark", "light"):
            ctx = br.new_context(viewport={"width": 390, "height": 844}, color_scheme=schema, service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", device_scale_factor=2)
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
            s.add_init_script(f"try {{ localStorage.setItem('spuren_theme', '{schema}'); }} catch (e) {{}}")
            s.clock.set_fixed_time("2026-12-07T09:00:00+01:00")
            s.goto(f"http://127.0.0.1:{port}/demo.html")
            s.wait_for_selector("#map canvas", state="attached", timeout=15000)
            s.wait_for_timeout(600)
            s.evaluate("(t) => document.documentElement.setAttribute('data-theme', t)", schema)

            def tag(datum, zeit="17:30"):
                s.clock.set_fixed_time(f"{datum}T{zeit}:00+01:00")
                s.evaluate("(d) => { window.V5UI.C.today.setTime(new Date(d + 'T00:00:00').getTime()); }", datum)

            # 1. Auftrag hängt
            F = s.evaluate(FINDE, False)
            pruefe(f"{schema}: Demo hat eine sendbare Einheit", bool(F), str(F))
            ds, d = F["ds"], ".".join(reversed(F["ds"].split("-")))
            tag(ds)
            s.evaluate("(d) => { const D = window.V5UI.C.D; D.activities = D.activities.filter((a) => a.date < d); }", ds)
            s.evaluate(AUFTRAG, [ds, F["uid"], {"updated": f"{d} 17:17", "erstellt": "16:50", "alt": True}])
            s.wait_for_timeout(300)
            z = s.evaluate(ZEILE, "#heute-plan") or {"t": "", "breit": False, "hoch": 0}
            pruefe(f"{schema}: Startseite: «Noch nicht auf der Uhr» mit Einheit, 17:17, alter Fassung und nächstem Update 18:15", all(x in z["t"] for x in ("Noch nicht auf der Uhr", F["titel"], "17:17", "übernommen, aber nicht gesendet", "alte Fassung", "18:15", "Chat")) and z["breit"] and z["hoch"] is None, str(z))
            s.locator("#heute-plan .nau").scroll_into_view_if_needed()
            s.screenshot(path=str(BILDER / f"1-start-{schema}.png"))
            s.evaluate("([ds, uid]) => window.V66UI.einheit(ds, uid)", [ds, F["uid"]])
            s.wait_for_selector(".v73-export[data-v73='export']", timeout=8000)
            pruefe(f"{schema}: Einheit: dieselbe Zeile", "17:17" in ((s.evaluate(ZEILE, ".v73-inhalt") or {}).get("t") or ""))
            s.evaluate("() => { const b = document.querySelector('.v73-zurueck, [data-v73=\"zurueck\"], .v73-mini button'); if (b) b.click(); }")
            s.wait_for_timeout(300)
            s.evaluate(AUFTRAG, [ds, F["uid"], {"updated": f"{d} 17:17", "erstellt": "16:50", "lokal": True}])
            s.wait_for_timeout(200)
            z = s.evaluate(ZEILE, "#heute-plan") or {"t": "", "breit": False, "hoch": 0}
            pruefe(f"{schema}: Auftrag nicht angekommen: Grund und Knopf «Heute senden»", "nicht bekommen" in z["t"] and "Heute senden" in z["t"] and z["breit"] and (z["hoch"] or 0) >= 24, str(z))
            s.evaluate(AUFTRAG, [ds, F["uid"], {"updated": f"{d} 16:17", "erstellt": "16:50", "lokal": True}])
            pruefe(f"{schema}: vor dem nächsten Update nur «Wird gesendet»", s.evaluate(ZEILE, "#heute-plan") is None and "Wird gesendet" in s.locator("#heute-plan").inner_text())
            s.evaluate(AUFTRAG, [ds, F["uid"], {"updated": f"{d} 17:17", "erstellt": "16:50", "status": "erledigt"}])
            pruefe(f"{schema}: erledigt: keine Zeile", s.evaluate(ZEILE, "#heute-plan") is None)
            s.evaluate(AUFTRAG, [ds, F["uid"], {"updated": f"{d} 17:17", "erstellt": "16:50"}])
            s.evaluate("([ds, sp]) => { window.V5UI.C.D.activities.push({ id: 'fu-0', date: ds, start: '16:00', sport: sp, name: 'Gemacht (Test)', dur: 3000, mv: 3000, tss: 40 }); window.V6H.zeichnen(); }", [ds, F["sport"]])
            pruefe(f"{schema}: Einheit schon gemacht: keine Zeile", s.evaluate(ZEILE, "#heute-plan") is None)
            s.evaluate("() => { const D = window.V5UI.C.D; D.activities = D.activities.filter((a) => a.id !== 'fu-0'); D.garmin_auftraege = []; }")
            # 2. Coach am Tag nach einer grossen Belastung
            H = s.evaluate(FINDE, True)
            pruefe(f"{schema}: Demo hat eine harte Einheit an Land", bool(H), str(H))
            tag(H["ds"], "07:30")
            s.evaluate("(v) => { const D = window.V5UI.C.D, neu = [['fu-1', 'rad', 9000, 150], ['fu-2', 'lauf', 3600, 62]].map(([id, sport, x, tss]) => ({ id, date: v, start: '09:00', sport, name: 'Belastung (Test)', dur: x, mv: x, tss, tl2: tss })); D.activities = D.activities.filter((a) => a.date < v).concat(neu); document.dispatchEvent(new CustomEvent('meinplan')); window.V6H.zeichnen(); }", H["vor"])
            s.wait_for_timeout(500)
            V = s.evaluate("(uid) => { const r = window.V83UI.pruefen(); return r ? r.vorschlaege.filter((v) => v.anlass === 'last' && v.uid === uid).map((v) => ({ t: v.titel, g: v.grund, o: v.optionen.map((o) => o.art) })) : []; }", H["uid"])
            pruefe(f"{schema}: Coach fragt einmal wegen «{H['titel']}», mit «locker»", len(V) == 1 and "locker" in V[0]["o"] and any("212" in g or "geplant" in g for g in V[0]["g"]), str(V)[:400])
            pruefe(f"{schema}: die Frage steht auf der Startseite", bool(V) and V[0]["t"].split(":")[-1].strip()[:20] in s.evaluate("() => document.body.innerText"), str(V)[:200])
            s.screenshot(path=str(BILDER / f"2-coach-{schema}.png"))
            # 3. Sätze aus den Sekundenwerten
            L = s.evaluate("""async () => { const C = window.V5UI.C, V = window.V64, D = C.D, seit = V.KURZ.seit; let n = 0; const alt = window.EX.lade; let mal = 0; document.addEventListener('meinplan', () => mal++);
              window.EX.lade = async () => { n++; const w = [], S = (p, s) => { for (let k = 0; k < s / 2; k++) w.push(p); }; S(150, 900); for (const p of [320, 262]) { for (let k = 0; k < 10; k++) { S(p, 40); S(140, 20); } S(130, 180); } S(120, 480); return { dt: 2, n: w.length, t: w.map((_, i) => i * 2), w }; };
              const a = { id: 'fu-3', date: seit, start: '09:00', sport: 'rad', name: 'Zwift - Intervals icu: VO2max 40/20', dur: 3000, mv: 3000, tss: 60 }; D.activities = D.activities.filter((x) => x.date < seit).concat(a); const vor = V.kurzStand(D.activities);
              window.V64UI.kontextFuer(V.addDays(V.montag(seit), 7)); await new Promise((r) => { const t0 = performance.now(), f = () => (a.kurz_saetze || performance.now() - t0 > 4000 ? r() : requestAnimationFrame(f)); f(); }); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
              const nach = V.kurzStand(D.activities), spei = localStorage.getItem('in-kurz-saetze'), n1 = n; delete a.kurz_saetze; D.activities = D.activities.slice(); window.V64UI.kontextFuer(V.addDays(V.montag(seit), 7)); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
              window.EX.lade = alt; return { vor, nach, n1, n, saetze: a.kurz_saetze, spei, mal }; }""")
            pruefe(f"{schema}: Sätze gelesen: letzter Satz fällt ab, wieder 2 Serien, neu gezeichnet", L["vor"] is None and L["nach"] == "abfall" and L["n1"] == 1 and L["mal"] >= 1, str(L))
            pruefe(f"{schema}: beim nächsten Mal aus dem Gerät, gespeichert sind nur Zahl und Prozent", L["n"] == 1 and L["saetze"] == [{"n": 10, "w": 100}, {"n": 10, "w": 81.9}] and "320" not in (L["spei"] or ""), str(L))
            ctx.close()
        br.close()
    srv.shutdown()
    pruefe("keine Konsolenfehler", not konsole, "; ".join(konsole[:4]))
    print(f"DURCHKLICK FOLGETAG UND UHR: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f[:500])
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
