"""Durchklick-Test «Du bist in Woche X von Y», Punktelinie und ruhige Heute-Karte (heute-woche-1.0, heute-karte-ruhig-1.0): Chrome headless gegen demo.html, iPhone-Format 393, dunkel und hell.

Aufruf im Repository: python3 -I tools/durchklick_heute_woche.py [Ordner für Bilder]
Gerüst (Server, Karten-Attrappe) wie tools/durchklick_heute_enduco.py. Geprüft wird (erfundene Daten der Demo, nichts Echtes): die Zeile «Du bist in Woche X von Y.» steht über der Wochenkarte und stimmt
mit einer unabhängigen Nachrechnung in Python überein (Anfang = Montag der Woche der Eröffnung, Ende = Woche des Hauptrennens aus den Rennen der Seite); die Punktelinie hat die Breite X ÷ Y und
liegt in der Wochenkarte unter den Tagen; in der Woche des Rennens steht «n von n», nach dem Rennen und ohne Rennen ist die Zeile weg; die Karten zeigen ein kleines Zeichen vor dem Titel statt einer
Kachel; im Wochenstreifen stehen vergangene Tage in einer gefüllten Pille, kommende in einem Umriss; nichts läuft seitlich über; keine Konsolenfehler. Bilder in den Ordner (nur ansehen). Fehler: Exit-Code 1."""
import datetime
import importlib.util
import pathlib
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_heute_woche")
BILDER.mkdir(parents=True, exist_ok=True)

_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

ANFANG = datetime.date(2026, 10, 30)   # Eröffnung der Seite (steht auch im Profil-Kopf)


def montag(d):
    return d - datetime.timedelta(days=d.weekday())


def nachrechnen(heute, ziel):
    """(nr, n) oder None – Montage von Hand gezählt, ohne die Hilfsfunktionen der Seite."""
    m0, mh, mz = montag(ANFANG), montag(heute), montag(ziel)
    if mh > mz:
        return None
    n, nr, d = 0, 0, m0
    while d <= mz:
        n += 1
        if d <= mh:
            nr += 1
        d += datetime.timedelta(days=7)
    return max(nr, 1), n


HOLEN = """() => { const C = window.V5UI.C, R = window.V6.rennenPrio(C.races()), S = window.AN.saison(C.iso(C.today), R);
  return { heute: C.iso(C.today), haupt: S && S.haupt ? S.haupt.date : null }; }"""
UHR = """([iso]) => { const C = window.V5UI.C; if (!window.__t0) window.__t0 = C.today; C.today = iso ? new Date(iso + 'T12:00:00') : window.__t0; window.V6H.zeichnen(); return C.iso(C.today); }"""
OHNE_RENNEN = """([an]) => { const C = window.V5UI.C; if (!window.__r0) window.__r0 = C.races; C.races = an ? () => [] : window.__r0; window.V6H.zeichnen(); return true; }"""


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
        for schema in ("dunkel", "hell"):
            ctx = br.new_context(viewport={"width": 393, "height": 852}, device_scale_factor=2, color_scheme="dark" if schema == "dunkel" else "light",
                                 service_workers="block", timezone_id="Europe/Zurich", locale="de-CH", has_touch=True)
            s = ctx.new_page()
            s.on("console", lambda m: konsole.append(m.text) if m.type == "error" and "ERR_FAILED" not in m.text and "Failed to load resource" not in m.text else None)
            s.on("pageerror", lambda e: konsole.append(f"Seitenfehler: {e} | {(e.stack or '')[:400]}"))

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
            s.wait_for_timeout(800)
            if schema == "hell":
                s.evaluate("() => document.documentElement.setAttribute('data-theme', 'light')")
                s.wait_for_timeout(300)
            tag = f"iphone {schema}"
            info = s.evaluate(HOLEN)
            heute = datetime.date.fromisoformat(info["heute"])
            ziel = datetime.date.fromisoformat(info["haupt"])

            # 1. Zeile
            z = s.locator("#plan-woche")
            erwartet = nachrechnen(heute, ziel)
            pruefe(f"{tag}: Zeile sichtbar", z.is_visible(), "")
            text = z.inner_text().strip()
            pruefe(f"{tag}: «Du bist in Woche {erwartet[0]} von {erwartet[1]}.» wie in der Nachrechnung", text == f"Du bist in Woche {erwartet[0]} von {erwartet[1]}.", text)
            o = s.evaluate("() => { const z = document.getElementById('plan-woche').getBoundingClientRect(), w = document.getElementById('woche-card').getBoundingClientRect(); return [z.bottom, w.top, z.height, getComputedStyle(document.getElementById('plan-woche')).fontSize]; }")
            pruefe(f"{tag}: Zeile steht über der Wochenkarte und ist eine Zeile hoch", o[0] <= o[1] + 1 and o[2] < 30 and o[3] == "14px", str(o))

            # 2. Punktelinie
            pl = s.locator("#wochen-leiste .hw-punkte")
            pruefe(f"{tag}: genau eine Punktelinie in der Wochenkarte", pl.count() == 1, str(pl.count()))
            if pl.count() == 1:
                pruefe(f"{tag}: Vorlesetext der Punktelinie «Woche X von Y»", pl.get_attribute("aria-valuetext") == f"Woche {erwartet[0]} von {erwartet[1]}" and pl.get_attribute("role") == "progressbar", str(pl.get_attribute("aria-valuetext")))
                b = s.evaluate("() => { const l = document.querySelector('#wochen-leiste .hw-punkte'), i = l.firstElementChild, t = document.querySelector('#wochen-leiste .wl').getBoundingClientRect(), f = document.querySelector('#wochen-leiste .wl-fort').getBoundingClientRect(), r = l.getBoundingClientRect();"
                               " return [i.getBoundingClientRect().width / r.width, r.top - t.bottom, f.top - r.bottom, getComputedStyle(i).backgroundImage.startsWith('radial-gradient'), getComputedStyle(l).backgroundImage.startsWith('radial-gradient'), r.height]; }")
                pruefe(f"{tag}: Breite des grünen Teils = X ÷ Y", abs(b[0] - erwartet[0] / erwartet[1]) < 0.006, f"{b[0]:.3f} gegen {erwartet[0] / erwartet[1]:.3f}")
                pruefe(f"{tag}: Linie liegt unter den Tagen und über Trainings/Dauer", b[1] > 0 and b[2] > 0, str(b))
                pruefe(f"{tag}: Punkte (grün und grau) und mindestens 6 px hoch", b[3] and b[4] and b[5] >= 6, str(b))
            ueber = s.evaluate("() => ['heute-plan', 'woche-card'].map((id) => { const e = document.getElementById(id); return e ? e.scrollWidth - e.clientWidth : 0; })")
            pruefe(f"{tag}: nichts läuft seitlich über", all(x <= 1 for x in ueber), str(ueber))
            s.locator("#woche-card").scroll_into_view_if_needed()
            s.wait_for_timeout(200)
            s.screenshot(path=str(BILDER / f"woche-{schema}.png"))

            # 3. Rennwoche, nach dem Rennen, ohne Rennen
            s.evaluate(UHR, [(ziel + datetime.timedelta(days=2)).isoformat()])
            n = nachrechnen(ziel + datetime.timedelta(days=2), ziel)
            pruefe(f"{tag}: im Rennwochenende «Woche {n[1]} von {n[1]}»", s.locator("#plan-woche").inner_text().strip() == f"Du bist in Woche {n[1]} von {n[1]}." and s.locator("#wochen-leiste .hw-punkte i").evaluate("(e) => e.style.width") == "100%", s.locator("#plan-woche").inner_text())
            s.evaluate(UHR, [(ziel + datetime.timedelta(days=14)).isoformat()])
            pruefe(f"{tag}: nach dem Rennen keine Zeile und keine Punktelinie", not s.locator("#plan-woche").is_visible() and s.locator("#wochen-leiste .hw-punkte").count() == 0, "")
            s.evaluate(UHR, [""])
            pruefe(f"{tag}: zurück auf heute, Zeile wieder da", s.locator("#plan-woche").is_visible() and s.locator("#wochen-leiste .hw-punkte").count() == 1, "")
            s.evaluate(OHNE_RENNEN, [True])
            pruefe(f"{tag}: ohne Rennen keine Zeile und keine Punktelinie", not s.locator("#plan-woche").is_visible() and s.locator("#wochen-leiste .hw-punkte").count() == 0, "")
            s.evaluate(OHNE_RENNEN, [False])
            pruefe(f"{tag}: Rennen zurück, Zeile wieder da", s.locator("#plan-woche").is_visible(), "")

            # 4. Karten mit kleinem Zeichen
            akt = s.locator("#heute-plan .v7-akt.ek-e")
            if akt.count():
                a = akt.first
                g = a.locator(".ek-titel b .ek-ik svg").first.bounding_box()
                pruefe(f"{tag}: erledigte Aktivität: kleines Zeichen (16 px) vor dem Titel, keine Kachel", a.locator(".ek-titel b .ek-ik svg").count() == 1 and g and 15 <= g["width"] <= 17 and a.locator(".ek-sport, .ek-spur").count() == 0, str(g))
                pruefe(f"{tag}: Chip rechts, leise Zeile mit km, Zeit, TL", a.locator(".v7-erledigt").count() == 1 and a.locator(".ek-met span").count() >= 2, "")
                a.scroll_into_view_if_needed()
                s.wait_for_timeout(150)
                a.screenshot(path=str(BILDER / f"karte-{schema}.png"))
            else:
                pruefe(f"{tag}: Demo hat heute eine erledigte Aktivität", False, "keine Karte")
            hoehe = s.evaluate("() => { const e = document.querySelector('#heute-plan .v7-akt.ek-e'); return e ? e.getBoundingClientRect().height : 0; }")
            pruefe(f"{tag}: Karte ist niedrig (höchstens 190 px mit Zeile «Passt zu deinem Plan»)", 0 < hoehe <= 190, str(hoehe))

            # 5. Wochenstreifen (tagespille-1.0): Vergangenes gefüllt, Kommendes mit Umriss, freier Tag nur mit Kalenderzeichen
            r = s.evaluate("""() => { const C = window.V5UI.C, h = C.iso(C.today); return [...document.querySelectorAll('#wochen-leiste .wl-tag')].map((t) => { const p = t.querySelector('.wl-p > span'), c = getComputedStyle(p); return [t.dataset.wltag < h ? 'vorbei' : 'kommt', p.className, c.borderTopColor, c.backgroundColor]; }); }""")
            klar = {"rgba(0, 0, 0, 0)", "transparent"}
            pillen = [x for x in r if "k4-r-p" in x[1] and "renn" not in x[1]]
            pruefe(f"{tag}: vergangene Tage gefüllt, kommende mit Umriss", len(r) == 7 and all((x[3] not in klar) if x[0] == "vorbei" else (x[2] not in klar and "voll" not in x[1]) for x in pillen), str(r))
            ctx.close()
        br.close()
    pruefe("keine Konsolenfehler", not konsole, "; ".join(konsole[:5]))
    for x in schritte:
        print(("FEHLER " if any(x in e for e in fehler) else "ok     ") + x)
    print("; ".join(fehler)); print(f"\n{len(schritte)} Schritte, {len(fehler)} Fehler. Bilder: {BILDER}")
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
