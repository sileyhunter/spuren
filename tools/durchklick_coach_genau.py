"""Durchklick-Test «Coach-Karte als Bild, genaue Anpassung und Garmin» (V9.99.29/.30, tagescoach-1.3, anpassung-genau-1.0, anpassung-bild-1.0, coach-garmin-1.0, garmin-sofort-1.0): Chrome headless gegen demo.html (iPhone-Format dunkel, erfundene Daten, feste Uhr).

Aufruf im Repository: python3 -I tools/durchklick_coach_genau.py [Ordner für Bilder]
Geprüft wird: (1) die Coach-Frage «Überschuss» zeigt eine Bild-Zeile mit Symbol, Titel, Tag, Dauer alt → neu in Grün, Profil-Bild und den Zielen in Zahlen (Watt, Puls); die Z1-Frage zeigt «Getauscht» (alt durchgestrichen, neu); (2) eine Änderung an einer Einheit von heute, die NICHT auf der Uhr ist,
legt keinen Garmin-Auftrag an; (3) ist die Einheit schon auf der Uhr (Vermerk in plan_garmin), zeigt die Karte «Garmin: … wird ersetzt», und Annehmen legt einen Auftrag «heute» (gs-<Datum>) mit der neuen Fassung an,
die Zeile «✓ …» nennt das Ersetzen; Rückgängig geht ohne Fehler; nirgends NaN oder undefined, keine Konsolenfehler. Fehler: Exit-Code 1."""
import importlib.util
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_coach_genau")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

WOCHE_JS = """(mo) => { const K = window.V64UI.kontextFuer(mo), w = K.wPlan || K.w;
  const tests = [].concat(...w.tage.map((t) => t.einheiten.filter((e) => /test/i.test((e.wid || '') + (e.name || '') + (e.art || '') + (e.kind || ''))).map((e) => t.date)));
  return { erholung: !!w.erholung, stunden: w.stunden, tests, hinweise: (w.hinweise || []).map((h) => String(h.text || h)) }; }"""
KRANK_JS = "() => { const E = window.V75UI.einstellungen(); return { krank: E.krank || null, status: E.status || null }; }"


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
        ctx = br.new_context(viewport={"width": 390, "height": 844}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH")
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
        s.clock.set_fixed_time("2026-12-07T09:00:00+01:00")
        s.goto(f"http://127.0.0.1:{port}/demo.html")
        s.wait_for_selector("#map canvas", state="attached", timeout=15000)
        s.wait_for_timeout(600)

        def tag(datum):
            s.clock.set_fixed_time(f"{datum}T09:00:00+01:00")
            s.evaluate("(d) => { window.V5UI.C.today.setTime(new Date(d + 'T00:00:00').getTime()); }", datum)

        def coach():
            s.evaluate("() => window.V83UI.heute()")
            s.wait_for_timeout(500)
            return s.evaluate("() => { const b = document.getElementById('coach'); return b ? b.innerText : ''; }")

        # ---- 1) Überschuss: Neu / Vorher mit Zahlen ----
        tag("2026-12-08")
        s.evaluate("""() => { const A = window.V5UI.C.D.activities; const v = A.slice().reverse().find((x) => x.sport === 'rad');
          const n = Object.assign({}, v, { id: 'dk-ueber', date: '2026-12-07', start: '2026-12-07T07:00:00', dur: 9000, mv: 9000, tss: 100 }); delete n.hh; A.push(n); }""")
        t1 = coach()
        pruefe("Überschuss-Frage da", "kürzen?" in t1 and "Annehmen" in t1, t1[:300])
        det = s.evaluate("""() => [...document.querySelectorAll('#coach .co-v > .co-bild .co-z')].map((z) => ({ text: z.innerText.replace(/\\s+/g, ' ').trim(), gruen: (z.querySelector('.co-gruen') || {}).innerText || '', profil: !!z.querySelector('.co-zb svg.profil rect'), icon: !!z.querySelector('.mo-sp svg'), alt: z.classList.contains('alt') }))""")
        koepfe = s.evaluate("() => [...document.querySelectorAll('#coach .co-v > .co-bild .co-h')].map((h) => h.innerText.trim())")
        pruefe("Bild-Zeile: Abschnitt «Geändert», Dauer alt → neu in Grün, Symbol, Profil-Bild, Zahlen (Watt, Puls) in einer kleinen Zeile", koepfe == ["Geändert"] and len(det) == 1 and "1 h 30 min" in det[0]["gruen"] and "→" in det[0]["gruen"] and det[0]["profil"] and det[0]["icon"] and " W" in det[0]["text"] and "Puls" in det[0]["text"], str(det) + str(koepfe))
        pruefe("wenig Text: die Karte hat keine alte Textliste mehr und die zweite Option nur hinter «Oder»", s.evaluate("() => !document.querySelector('#coach .co-detail') && !document.querySelector('#coach .co-opt.co-alt')"))
        pruefe("nirgends NaN oder undefined", "NaN" not in t1 and "undefined" not in t1, t1[:300])
        s.locator("#coach").scroll_into_view_if_needed()
        s.screenshot(path=str(BILDER / "coach-genau-ueberschuss.png"))
        s.evaluate("() => { window.V5UI.C.D.activities = window.V5UI.C.D.activities.filter((a) => a.id !== 'dk-ueber'); }")

        # ---- 2) Z1 heute (Vorschlag eingeschleust): Garmin ----
        tag("2026-12-07")
        # Tag der Woche mit einer lockeren Rad- oder Lauf-Einheit suchen
        tg = s.evaluate("""() => { const K = window.V64UI.kontextFuer('2026-12-07'), w = K.wPlan || K.w;
          for (const t of w.tage) { const e = t.einheiten.find((x) => ['rad_locker', 'lauf_locker'].includes(x.vorlage || x.id) && !x.gesperrt && x.dauer >= 40); if (e) return { date: t.date, uid: e.uid, vorlage: e.vorlage || e.id, sport: e.sport, titel: e.titel }; } return null; }""")
        pruefe("Demo-Woche hat eine lockere Rad- oder Lauf-Einheit", tg is not None, str(tg))
        tag(tg["date"])
        PATCH = """(a) => { const V = window.V83; if (!V.__orig) V.__orig = V.pruefen; const orig = V.__orig; V.__zaehl = a.suffix;
          V.pruefen = (L) => { const r = orig(L); const t = L.tage.find((x) => x.date === L.heute); const U = t.einheiten.find((e) => e.uid === a.uid); if (!U) return r;
            const sp = { uid: U.uid, vorlage: a.vorlage, dauer: U.dauer, quelle: 'eigen', z1: true }, rueck = [{ art: 'ersetzen', date: L.heute, uid: U.uid, einheit: V.spec(U) }];
            const o = { art: 'z1', titel: '«' + U.titel + ' (Z1)» ' + U.dauer + ' min statt «' + U.titel + '»', aktionen: [{ art: 'ersetzen', date: L.heute, uid: U.uid, einheit: sp }], rueck, markiert: [] };
            o.detail = V.beschreibe(o, L.tage, L.skalen);
            r.vorschlaege.push({ id: 'co-' + L.heute + '-gang-' + U.uid + a.suffix, anlass: 'gang', date: L.heute, uid: U.uid + a.suffix, mo: t.mo, titel: 'Heute: «' + U.titel + '» lieber ruhig im oberen Z1?', grund: ['Test: Tagesform mittel.'], optionen: [o] }); return r; }; }"""
        ID = lambda suf: f"co-{tg['date']}-gang-{tg['uid']}{suf}"
        s.evaluate(PATCH, {"uid": tg["uid"], "vorlage": tg["vorlage"], "suffix": "-a"})
        t2 = coach()
        Z1 = s.evaluate("""() => [...document.querySelectorAll('#coach .co-v[data-co-id$=-a] > .co-bild .co-h, #coach .co-v[data-co-id$=-a] > .co-bild .co-z')].map((x) => (x.classList.contains('co-h') ? 'H:' : x.classList.contains('alt') ? 'alt:' : 'neu:') + x.innerText.replace(/\\s+/g, ' ').trim())""")
        pruefe("Karte zeigt «Getauscht»: alt durchgestrichen, dann neu, mit Bildern; ohne Vermerk keine Garmin-Zeile", len(Z1) == 3 and Z1[0] == "H:Getauscht" and Z1[1].startswith("alt:") and Z1[2].startswith("neu:") and s.evaluate("() => document.querySelectorAll('#coach .co-v[data-co-id$=-a] > .co-bild svg.profil').length") == 2 and s.evaluate("() => !!document.querySelector('#coach .co-v[data-co-id$=-a] .co-z.alt s')") and "Garmin:" not in t2, str(Z1) + t2[:300])
        ID_A = s.evaluate("() => document.querySelector('#coach .co-v').dataset.coId")
        s.locator('#coach [data-co="an"]').first.click()
        s.wait_for_timeout(1500)
        auftr = s.evaluate("() => ((window.V5UI.Inbox && window.V5UI.Inbox.data && window.V5UI.Inbox.data.garmin_senden) || []).map((a) => a.id + ':' + a.modus)")
        pruefe("nicht auf der Uhr: kein Garmin-Auftrag", not auftr, str(auftr))
        t2b = coach()
        pruefe("Annehmen ohne Garmin: keine Garmin-Notiz", "Garmin:" not in t2b, t2b[:300])
        s.locator('#coach [data-co="zurueck"]').first.click()
        s.wait_for_timeout(1500)

        # Einheit ist schon auf der Uhr (Vermerk mit alter Fassung)
        s.evaluate("""(a) => { const D = window.V5UI.C.D; D.plan_garmin = [{ uid: a.uid, date: a.date, fassung: 'alte-fassung', workout_id: 111, scheduled_id: 222, titel: a.titel, quelle: 'eigen', entfernt: false }]; }""", tg)
        s.evaluate(PATCH, {"uid": tg["uid"], "vorlage": tg["vorlage"], "suffix": "-b"})
        t3 = coach()
        pruefe("auf der Uhr: Karte nennt Garmin und das Ersetzen (Schalter aus: beim nächsten Update)", "Garmin: die gesendete Einheit wird beim nächsten Update (:15) ersetzt" in t3 and "Getauscht" in t3, t3[:500])
        s.locator("#coach").scroll_into_view_if_needed()
        s.screenshot(path=str(BILDER / "coach-genau-garmin-frage.png"))
        s.locator('#coach [data-co="an"]').first.click()
        s.wait_for_timeout(1800)
        auftr = s.evaluate("""() => ((window.V5UI.Inbox && window.V5UI.Inbox.data && window.V5UI.Inbox.data.garmin_senden) || []).map((a) => ({ id: a.id, modus: a.modus, teil: !!a.teil, einheiten: (a.einheiten || []).map((u) => ({ uid: u.uid, fassung: u.fassung })) }))""")
        o = auftr[-1] if auftr else {}
        pruefe("Auftrag «heute» für heute mit der neuen Fassung", o.get("id") == f"gs-{tg['date']}" and o.get("modus") == "heute" and any(u["uid"] == tg["uid"] and u["fassung"] != "alte-fassung" for u in o.get("einheiten", [])), str(auftr))
        t4 = coach()
        pruefe("danach: «✓» nennt das Ersetzen mit dem nächsten Update (Schalter aus; im Demo geht «sofort» nicht)", "Garmin: wird mit dem nächsten Update ersetzt (:15)." in t4 and "Rückgängig" in t4, t4[:400])
        s.screenshot(path=str(BILDER / "coach-genau-garmin-angenommen.png"))
        s.locator('#coach [data-co="zurueck"]').first.click()
        s.wait_for_timeout(1800)
        t5 = coach()
        pruefe("Rückgängig geht ohne Fehler (Garmin bleibt im Auftrag nachgeführt)", "Rückgängig" not in t5 and "NaN" not in t5 and "undefined" not in t5, t5[:300])
        # ---- 3) «Garmin sofort» (Schalter an, Aufruf an GitHub abgefangen: es geht nichts raus) ----
        s.evaluate("() => { window.__sofort = 0; window.EG.sofortAn = () => true; window.EG.sofort = async () => { window.__sofort++; return { ok: true }; }; }")
        s.evaluate(PATCH, {"uid": tg["uid"], "vorlage": tg["vorlage"], "suffix": "-c"})
        t6 = coach()
        pruefe("Schalter an: die Karte sagt «sofort ersetzt»", "Garmin: die gesendete Einheit wird sofort ersetzt" in t6, t6[:400])
        s.locator('#coach [data-co="an"]').first.click()
        s.wait_for_timeout(1800)
        t7 = coach()
        pruefe("Annehmen: das Ereignis geht genau einmal raus, die Notiz sagt «wird jetzt ersetzt»", s.evaluate("() => window.__sofort") == 1 and "Garmin: wird jetzt ersetzt" in t7, t7[:400])
        s.screenshot(path=str(BILDER / "coach-bild-sofort-angenommen.png"))
        s.locator('#coach [data-co="zurueck"]').first.click()
        s.wait_for_timeout(1800)
        coach()
        pruefe("Rückgängig führt Garmin ebenfalls sofort nach", s.evaluate("() => window.__sofort") == 2)
        s.evaluate("() => { window.EG.sofort = async () => ({ ok: false, grund: 'kein Netz' }); }")
        s.evaluate(PATCH, {"uid": tg["uid"], "vorlage": tg["vorlage"], "suffix": "-d"})
        coach()
        s.locator('#coach [data-co="an"]').first.click()
        s.wait_for_timeout(1800)
        t8 = coach()
        pruefe("Sofort geht nicht: die Notiz nennt das nächste Update und den Grund, nichts bricht", "nächsten Update ersetzt (:15)" in t8 and "Sofort ging nicht: kein Netz" in t8 and "NaN" not in t8 and "undefined" not in t8, t8[:400])
        s.evaluate("() => { if (window.V83.__orig) window.V83.pruefen = window.V83.__orig; }")

        pruefe("keine Konsolenfehler", not konsole, str(konsole[:3]))
        br.close()
    srv.shutdown()
    if fehler:
        print("FEHLER:\n- " + "\n- ".join(fehler))
        sys.exit(1)
    print(f"Durchklick genaue Anpassung und Garmin: {len(schritte)} Schritte, 0 Fehler. Bilder in {BILDER}")


if __name__ == "__main__":
    main()
