"""Durchklick-Test «Offline-Karte» (V9.99.93, karte-offline-1.0): Chrome headless gegen demo.html mit Karten-Attrappe, iPhone-Format 393 x 852, dunkel und hell.

Aufruf im Repository: python3 -I tools/durchklick_karte_offline.py [Ordner für Bilder]
Teil 1 (Dienst gesperrt, Kacheln von swisstopo abgefangen):
  - Ebenen → Karte → «Offline-Karte» (zu, mit Pfeil), drei Stufen mit Grösse, Name, «Gebiet laden»; zu grosser Ausschnitt wird abgelehnt (Stufen «zu gross»).
  - Auslandskarte gewählt: Hinweis statt Knopf. Zusatzebene «Wanderwege» eingeschaltet: Kacheln doppelt, Name in der Zeile.
  - Laden mit Fortschritt; danach Meldung, Eintrag in der Liste, Kacheln im Speicher «notebook-kacheln», Zahl stimmt mit der Rechnung überein.
  - Abbrechen (Anfragen hängen) → «unvollständig», «Fortsetzen» holt nur den Rest (keine doppelte Anfrage), danach vollständig.
  - Netz weg: keine Kacheln → Meldung, kein Eintrag. Löschen mit Rückfrage; der letzte Eintrag leert den Speicher. Geleerter Speicher des Geräts → Hinweis, Liste leer.
  - Tippflächen mindestens 44 px, keine waagrechte Verschiebung des Blatts.
Teil 2 (Service Worker echt, Netz für die Kacheln durch eine Attrappe ersetzt, die auf Wunsch jede Anfrage scheitern lässt): nach dem Laden liefert der Worker die Kacheln auch ohne Netz; nicht geladene Kacheln fehlen dann wie vorher.
Erfundene Daten der Demo, nichts Echtes. Fehler: Exit-Code 1 und Liste der fehlgeschlagenen Schritte. """
import importlib.util
import os
import pathlib
import socketserver
import sys
import threading

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_karte_offline")
BILDER.mkdir(parents=True, exist_ok=True)
os.environ.setdefault("PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS", "1")       # Chrome: Anfragen des Service Workers sind für route() sichtbar (nur Teil 2)
from playwright.sync_api import sync_playwright  # noqa: E402

_spec = importlib.util.spec_from_file_location("durchklick_karte_bedienung", ROOT / "tools" / "durchklick_karte_bedienung.py")
_kb = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_kb)
ATTRAPPE, Still, PNG = _kb.ATTRAPPE, _kb.Still, _kb.PNG

CORS = {"access-control-allow-origin": "*"}
AUSSCHNITT = "window.__karte.bild = { west: 8.0, east: 8.1, south: 46.7, north: 46.8 }; KOFFUI.zeichne();"
LEER_JS = "async () => { const c = await caches.has('notebook-kacheln'); if (!c) return 0; return (await (await caches.open('notebook-kacheln')).keys()).length; }"
BLATT_JS = r"""
() => {
  const l = document.getElementById("layers"), out = { breite: l.scrollWidth <= l.clientWidth + 1, klein: [] };
  for (const e of document.querySelectorAll("#off-body button, #off-body input, #lay-offline > summary")) {
    const r = e.getBoundingClientRect(); if (r.height === 0) continue;
    if (r.height < 43.5 || r.width < 43.5) out.klein.push((e.id || e.dataset.off || e.dataset.offStufe || e.tagName) + " " + Math.round(r.width) + "x" + Math.round(r.height));
  }
  return out;
}
"""


def neue_seite(br, port, farbe, modus, zaehler, sw="block"):
    """Wie in durchklick_karte_bedienung.neue_seite, aber die Kacheln von swisstopo laufen über `modus` (ok | haengt | aus) und werden gezählt."""
    ctx = br.new_context(viewport={"width": 393, "height": 852}, color_scheme=farbe, service_workers=sw, device_scale_factor=2,
                         has_touch=True, is_mobile=True)
    if farbe == "light":
        ctx.add_init_script("document.addEventListener('DOMContentLoaded', () => document.documentElement.setAttribute('data-theme', 'light'));")
    s = ctx.new_page()
    konsole = []
    s.on("console", lambda m: konsole.append(m.text) if m.type == "error" else None)
    s.on("pageerror", lambda e: konsole.append("Seitenfehler: " + str(e)))

    def fremd(route):
        u = route.request.url
        if u.endswith("maplibre-gl.js"):
            route.fulfill(status=200, content_type="application/javascript", body=ATTRAPPE)
        elif u.endswith("maplibre-gl.css"):
            route.fulfill(status=200, content_type="text/css", body="")
        elif "wmts.geo.admin.ch" in u:
            zaehler.append(u)
            if modus["m"] == "haengt" and len(zaehler) > modus.get("ab", 40):
                modus.setdefault("offen", []).append(route)             # Anfrage bleibt offen, bis die Seite abbricht
                return
            if modus["m"] == "aus":
                route.abort("failed")
            else:
                route.fulfill(status=200, content_type="image/png", headers=CORS, body=PNG)
        else:
            route.abort()

    ctx.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}") and not u.startswith(f"http://localhost:{port}"), fremd)
    host = "127.0.0.1" if sw == "block" else "localhost"
    s.goto(f"http://{host}:{port}/demo.html")
    s.wait_for_selector("#map canvas", state="attached", timeout=15000)
    s.evaluate("localStorage.clear()")
    s.reload()
    s.wait_for_selector("#map canvas", state="attached", timeout=15000)
    s.wait_for_timeout(400)
    s.evaluate("""() => { const b = document.querySelector('button[data-gruppe="karte"]'); if (b) b.click(); }""")
    s.wait_for_timeout(400)
    return ctx, s, konsole


def oeffne(s):
    if s.evaluate("document.getElementById('layers').hidden"):
        s.click("#btn-layers"); s.wait_for_timeout(300)
    s.click("#lt-karte"); s.wait_for_timeout(200)
    if not s.evaluate("document.getElementById('lay-offline').open"):
        s.click("#lay-offline > summary"); s.wait_for_timeout(300)


def text(s):
    return s.evaluate("document.getElementById('off-body').innerText")


def warte_bis(s, js, ms=15000):
    try:
        s.wait_for_function(js, timeout=ms)
        return True
    except Exception:
        return False


def main():
    fehler, schritte = [], []

    def pruefe(name, ok, info=""):
        schritte.append(name)
        if not ok:
            fehler.append(f"{name} {info}".strip())
            print("FEHLER:", name, info)

    srv = socketserver.TCPServer(("127.0.0.1", 0), Still)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    port = srv.server_address[1]
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"], headless=True)
        for farbe in ("dark", "light"):
            modus, zaehler = {"m": "ok"}, []
            ctx, s, konsole = neue_seite(br, port, farbe, modus, zaehler)
            tag = f"[{farbe}] "
            oeffne(s)

            # 1. Aufbau: zu, mit Pfeil; offen: Text, drei Stufen, Name, Knopf
            pruefe(tag + "Zeile «Offline-Karte» liegt im Reiter «Karte» unter den Kartentypen", s.evaluate("(() => { const p = document.getElementById('lp-karte'); return p.contains(document.getElementById('lay-offline')) && document.getElementById('lay-base').compareDocumentPosition(document.getElementById('lay-offline')) & 4; })()"))
            pfeil = s.evaluate("() => { const v = getComputedStyle(document.querySelector('#lay-offline > summary'), '::before'); return v.content; }")
            pruefe(tag + "Pfeilzeichen vor «Offline-Karte»", "▸" in pfeil, pfeil)
            t = text(s)
            pruefe(tag + "Text und Stufen da", "Übersicht" in t and "Normal" in t and "Fein" in t and "swisstopo" in t, t[:200])
            pruefe(tag + "ganze Schweiz im Bild: Normal und Fein sind «zu gross», Übersicht geht", s.evaluate("() => [...document.querySelectorAll('.off-stufe small')].map((e) => e.textContent).join('|')") .count("zu gross") == 2, s.evaluate("() => [...document.querySelectorAll('.off-stufe small')].map((e) => e.textContent).join('|')"))
            s.screenshot(path=str(BILDER / f"offline-{farbe}-1-offen.png"))

            # 2. kleiner Ausschnitt: Zahlen stimmen mit der Rechnung überein
            s.evaluate(AUSSCHNITT); s.wait_for_timeout(200)
            plan = s.evaluate("() => { const q = KOFF.quellenFuer('grau', []), p = KOFF.plan([8.0, 46.7, 8.1, 46.8], 'normal', q); return { k: p.kacheln, mb: KOFF.mbText(p.mb), ok: p.ok, bk: KOFF.kmText(p.breiteKm), hk: KOFF.kmText(p.hoeheKm) }; }")
            t = text(s)
            pruefe(tag + "Ausschnitt 8 × 11 km: Normal geht, Zeile nennt Kacheln, Karte und Grösse", plan["ok"] and f"{plan['k']} Kacheln".replace(" ", " ") .split()[0] in t.replace("’", "") and "Landeskarte s/w" in t and plan["mb"] in t, t[:260])
            pruefe(tag + "Knopf «Gebiet laden» mit Grösse", f"Gebiet laden · {plan['mb']}" in t, t[-120:])

            # 3. Auslandskarte: Hinweis statt Knopf
            s.click("#lay-ausland > summary"); s.wait_for_timeout(150)
            s.click("[data-base=ot]"); s.wait_for_timeout(300)
            t = text(s)
            pruefe(tag + "Auslandskarte: Hinweis, kein Knopf «Gebiet laden»", "Schweizer Karten" in t and "Gebiet laden" not in t, t[:200])
            s.click("[data-base=farbe]"); s.wait_for_timeout(300)
            pruefe(tag + "Landeskarte: Knopf wieder da, Name der Karte in der Zeile", "Gebiet laden" in text(s) and "Landeskarte ·" in text(s), text(s)[:200])

            # 4. Zusatzebene Wanderwege: Kacheln doppelt
            vorher = s.evaluate("() => KOFF.plan([8.0, 46.7, 8.1, 46.8], 'uebersicht', KOFF.quellenFuer('farbe', [])).kacheln")
            s.evaluate("window.__karte.map.setLayoutProperty('wander', 'visibility', 'visible')")
            s.click("#lt-karte"); s.wait_for_timeout(100); s.evaluate("KOFFUI.zeichne()"); s.wait_for_timeout(150)
            t = text(s)
            pruefe(tag + "Wanderwege eingeschaltet: «Landeskarte + Wanderwege», Kacheln verdoppelt (Übersicht)", "Landeskarte + Wanderwege" in t, t[:240])
            s.click("[data-off-stufe=uebersicht]"); s.wait_for_timeout(200)
            t = text(s).replace("’", "")
            pruefe(tag + "Stufe Übersicht gewählt: Kachelzahl = 2 × Rechnung", f"{vorher * 2} Kacheln" in t, t[:260] + " | erwartet " + str(vorher * 2))
            s.evaluate("window.__karte.map.setLayoutProperty('wander', 'visibility', 'none')")
            s.evaluate("KOFFUI.zeichne()")

            # 5. Laden (Übersicht, nur Landeskarte): Fortschritt, Meldung, Liste, Speicher
            n1 = s.evaluate("() => KOFF.plan([8.0, 46.7, 8.1, 46.8], 'uebersicht', KOFF.quellenFuer('farbe', [])).kacheln")
            s.fill("#off-name", "Prüfgebiet")
            zaehler.clear()
            s.click("[data-off=laden]")
            ok = warte_bis(s, "() => /ist geladen/.test(document.getElementById('off-body').innerText)")
            t = text(s)
            pruefe(tag + "Laden fertig: Meldung «ist geladen»", ok, t[:240])
            pruefe(tag + "Liste: Name, Karte, Stufe, «Anzeigen» und «Löschen»", "Prüfgebiet" in t and "Landeskarte" in t and "Übersicht" in t and "Anzeigen" in t and "Löschen" in t, t[:400])
            pruefe(tag + f"{n1} Kacheln angefragt und im Speicher «notebook-kacheln»", len(zaehler) == n1 and s.evaluate(LEER_JS) == n1, f"angefragt {len(zaehler)}, im Speicher {s.evaluate(LEER_JS)}, erwartet {n1}")
            reg = s.evaluate("() => JSON.parse(localStorage.getItem('sf.offline.gebiete') || '[]')")
            pruefe(tag + "Gebiet in der Liste des Geräts, ohne Demo-Vorsatz, vollständig, Grösse gemessen", len(reg) == 1 and reg[0]["komplett"] is True and reg[0]["bytes"] == n1 * len(PNG) and reg[0]["kacheln"] == n1, str(reg)[:200])
            s.screenshot(path=str(BILDER / f"offline-{farbe}-2-geladen.png"))
            kl = s.evaluate(BLATT_JS)
            pruefe(tag + "keine waagrechte Verschiebung, alle Tippflächen mindestens 44 px", kl["breite"] and not kl["klein"], str(kl))

            # 6. zweites Gebiet «Normal» → abbrechen → fortsetzen
            s.click("[data-off-stufe=normal]"); s.wait_for_timeout(200)
            n2 = s.evaluate("() => KOFF.plan([8.0, 46.7, 8.1, 46.8], 'normal', KOFF.quellenFuer('farbe', [])).kacheln")
            modus["m"], modus["ab"] = "haengt", len(zaehler) + 30
            zaehler.clear(); modus["ab"] = 30
            s.click("[data-off=laden]"); s.wait_for_timeout(1200)
            pruefe(tag + "Fortschritt sichtbar mit «Abbrechen»", s.evaluate("!!document.querySelector('[data-off=abbruch]')") and "Kacheln" in text(s), text(s)[:200])
            s.click("[data-off=abbruch]")
            ok = warte_bis(s, "() => /Abgebrochen/.test(document.getElementById('off-body').innerText)")
            t = text(s)
            reg = s.evaluate("() => JSON.parse(localStorage.getItem('sf.offline.gebiete') || '[]')")
            pruefe(tag + "Abgebrochen: Meldung, Eintrag «unvollständig», «Fortsetzen»", ok and "unvollständig" in t and "Fortsetzen" in t and len(reg) == 2 and reg[1]["komplett"] is False, t[:300])
            gespeichert = s.evaluate(LEER_JS)
            for r in modus.pop("offen", []):
                try:
                    r.abort("aborted")
                except Exception:
                    pass
            modus["m"] = "ok"; zaehler.clear()
            s.click("[data-off=weiter]")
            ok = warte_bis(s, "() => /ist geladen/.test(document.getElementById('off-body').innerText)")
            reg = s.evaluate("() => JSON.parse(localStorage.getItem('sf.offline.gebiete') || '[]')")
            alle = s.evaluate(LEER_JS)
            pruefe(tag + "Fortsetzen: vollständig, nur der Rest wurde geholt (keine Doppelanfragen)", ok and len(reg) == 2 and reg[1]["komplett"] is True and "unvollständig" not in text(s) and len(zaehler) <= n2 - 25 and len(zaehler) >= 1 and alle >= gespeichert, f"angefragt {len(zaehler)} von {n2}, vorher {gespeichert}, jetzt {alle}")
            pruefe(tag + "Speicher enthält beide Gebiete ohne Doppelte (Übersicht ist in Normal enthalten)", alle == n2, f"{alle} statt {n2}")

            # 7. Löschen mit Rückfrage; überlappendes Gebiet bleibt heil
            s.click("[data-off=weg][data-id]"); s.wait_for_timeout(200)
            pruefe(tag + "Löschen fragt nach", "Wirklich löschen?" in text(s), text(s)[-200:])
            s.click("[data-off=weg][data-id]"); s.wait_for_timeout(600)
            reg = s.evaluate("() => JSON.parse(localStorage.getItem('sf.offline.gebiete') || '[]')")
            pruefe(tag + "erstes Gebiet gelöscht, zweites und seine Kacheln bleiben", len(reg) == 1 and reg[0]["stufe"] == "normal" and s.evaluate(LEER_JS) == n2, f"{len(reg)} Gebiete, {s.evaluate(LEER_JS)} Kacheln")
            s.click("[data-off=weg][data-id]"); s.wait_for_timeout(150); s.click("[data-off=weg][data-id]"); s.wait_for_timeout(600)
            pruefe(tag + "letztes Gebiet gelöscht: Speicher «notebook-kacheln» ist weg, Liste leer", s.evaluate("() => caches.has('notebook-kacheln')") is False and s.evaluate("() => JSON.parse(localStorage.getItem('sf.offline.gebiete') || '[]')") == [] and "Geladene Gebiete" not in text(s), text(s)[:200])

            # 8. Netz weg: keine Kacheln → Meldung, kein Eintrag
            modus["m"] = "aus"; zaehler.clear()
            s.click("[data-off-stufe=uebersicht]"); s.wait_for_timeout(150)
            s.click("[data-off=laden]")
            ok = warte_bis(s, "() => /keine Kacheln angekommen/.test(document.getElementById('off-body').innerText)", 30000)
            pruefe(tag + "Netz weg: Meldung «keine Kacheln angekommen», kein Eintrag", ok and s.evaluate("() => JSON.parse(localStorage.getItem('sf.offline.gebiete') || '[]')") == [], text(s)[:200])
            modus["m"] = "ok"

            # 9. Gerät hat den Speicher geleert → Hinweis, Liste leer
            s.click("[data-off-stufe=uebersicht]"); s.click("[data-off=laden]")
            warte_bis(s, "() => /ist geladen/.test(document.getElementById('off-body').innerText)")
            s.evaluate("() => caches.delete('notebook-kacheln')")
            s.click("#lay-offline > summary"); s.wait_for_timeout(200); s.click("#lay-offline > summary"); s.wait_for_timeout(500)
            t = text(s)
            pruefe(tag + "Speicher vom Gerät geleert: Hinweis, Liste leer", "Das Gerät hat die gespeicherten Karten gelöscht" in t and "Geladene Gebiete" not in t, t[:240])
            pruefe(tag + "keine Konsolenfehler", not [k for k in konsole if "Failed to load resource" not in k], str(konsole[:3]))
            ctx.close()

        # ---------- Teil 2: Service Worker echt ----------
        modus, zaehler = {"m": "ok"}, []
        ctx, s, konsole = neue_seite(br, port, "dark", modus, zaehler, sw="allow")
        s.wait_for_function("() => navigator.serviceWorker && navigator.serviceWorker.controller || navigator.serviceWorker.ready.then(() => true)", timeout=15000)
        s.reload(); s.wait_for_selector("#map canvas", state="attached", timeout=15000); s.wait_for_timeout(800)
        gesteuert = s.evaluate("() => !!navigator.serviceWorker.controller")
        pruefe("[sw] Service Worker aktiv und steuert die Seite", gesteuert)
        s.evaluate("""() => { const b = document.querySelector('button[data-gruppe="karte"]'); if (b) b.click(); }""")
        s.wait_for_timeout(300)
        oeffne(s); s.evaluate(AUSSCHNITT)
        s.click("[data-base=farbe]"); s.wait_for_timeout(200); s.click("[data-off-stufe=uebersicht]"); s.wait_for_timeout(150)
        n = s.evaluate("() => KOFF.plan([8.0, 46.7, 8.1, 46.8], 'uebersicht', KOFF.quellenFuer('farbe', [])).kacheln")
        zaehler.clear()
        s.click("[data-off=laden]")
        ok = warte_bis(s, "() => /ist geladen/.test(document.getElementById('off-body').innerText)")
        pruefe("[sw] Laden über den Service Worker: fertig, alle Kacheln im Speicher", ok and s.evaluate(LEER_JS) == n, f"{s.evaluate(LEER_JS)} von {n}; {text(s)[:120]}")
        in_cache = s.evaluate("async () => (await (await caches.open('notebook-kacheln')).keys())[0].url")
        fehlt = "https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.pixelkarte-farbe/default/current/3857/14/9999/9999.jpeg"
        zaehler.clear()
        modus["m"] = "aus"
        r = s.evaluate("async (u) => { try { const r = await fetch(u); return { ok: r.ok, n: (await r.arrayBuffer()).byteLength }; } catch (e) { return { fehler: String(e) }; } }", in_cache)
        pruefe("[sw] ohne Netz: geladene Kachel kommt aus dem Speicher", r.get("ok") is True and r.get("n") == len(PNG), str(r))
        r2 = s.evaluate("async (u) => { try { const r = await fetch(u); return { ok: r.ok }; } catch (e) { return { fehler: String(e) }; } }", fehlt)
        pruefe("[sw] ohne Netz: nicht geladene Kachel fehlt wie vorher", "fehler" in r2, str(r2))
        pruefe("[sw] ohne Netz: der Worker hat die geladene Kachel nicht nochmals geholt", not [u for u in zaehler if u == in_cache], str(zaehler[:2]))
        modus["m"] = "ok"
        zaehler.clear()
        r3 = s.evaluate("async (u) => { const r = await fetch(u); return { ok: r.ok, n: (await r.arrayBuffer()).byteLength }; }", in_cache)
        pruefe("[sw] mit Netz: geladene Kachel kommt trotzdem aus dem Speicher (keine Anfrage ans Netz)", r3.get("ok") is True and len(zaehler) == 0, f"{r3} Anfragen {len(zaehler)}")
        r4 = s.evaluate("async (u) => { const r = await fetch(u); return { ok: r.ok }; }", fehlt)
        pruefe("[sw] mit Netz: nicht geladene Kachel kommt aus dem Netz", r4.get("ok") is True and len(zaehler) == 1, f"{r4} Anfragen {len(zaehler)}")
        ctx.close()
        br.close()

    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    if fehler:
        for f in fehler:
            print("  -", f)
        sys.exit(1)


if __name__ == "__main__":
    main()
