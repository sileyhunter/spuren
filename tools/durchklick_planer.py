"""Durchklick-Test des schlanken Planers in der Demo (V9.15.0, O2): Chrome headless gegen demo.html mit Karten-Attrappe.

Aufruf im Repository: python3 -I tools/durchklick_planer.py [Ordner für Bilder]
Wie tools/durchklick_karte.py: MapLibre und alle Dienste sind in dieser Umgebung nicht erreichbar; eine Attrappe ersetzt die Kartenbibliothek,
BRouter antwortet mit einer echten Antwort aus tests/fixtures (OSM-Testausschnitt, ODbL), alle anderen Dienste werden abgefangen oder
zählen als «gesendet». Karten-Tipps werden über window.RTUI.mapClick ausgelöst (die Attrappe kann keine Pixel in Koordinaten umrechnen).
Geprüft wird die Bedienung des Planers: Sportleiste, Magnet, gebündelte Einwilligung, untere Leiste, Details, ⋯-Menü, Fertig, Merken der Sportart.
Das ist die Lehre aus «W is not defined»: jedes Blatt und jeder Knopf wird einmal wirklich geöffnet. Erfundene Daten der Demo, nichts Echtes.
Fehler: Exit-Code 1 und eine Liste der fehlgeschlagenen Schritte; keine Konsolenfehler erlaubt (ausser fehlenden Fremddiensten). """
import re
import http.server
import importlib.util
import json
import pathlib
import socketserver
import sys
import threading
import time
from urllib.parse import parse_qs, urlparse

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_planer")
BILDER.mkdir(parents=True, exist_ok=True)

# Gerüst (Attrappe, Server) aus dem Karten-Durchklick übernehmen
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG

FX = json.loads((ROOT / "tests" / "fixtures" / "brouter_dreieich_wandern.json").read_text(encoding="utf-8"))
PUNKTE = FX["punkte"]
def _huegelig(a):
    """V9.70.0 anstiege-im-graf-1.0: die Attrappe bekommt einen deutlichen Anstieg (≈ +120 m auf dem ersten Kilometer) und eine Abfahrt, damit Marken und Karte im Profil erscheinen."""
    import copy, math
    a = copy.deepcopy(a); c = a["features"][0]["geometry"]["coordinates"]; n = len(c)
    for i, x in enumerate(c): x[2] = round(150 + 120 * math.sin(math.pi * i / (n - 1)), 2)
    return a
ANTWORT = json.dumps(_huegelig(FX["antworten"][0]))

# V9.52.0: Zählung «im Bild»: nur Bedienelemente, die im Blatt wirklich zu sehen sind (nicht vom Scrollbereich abgeschnitten, nicht ✕ im kleinen/halben Blatt);
# Sportleiste und Reiter zählen je als eine Gruppe (Radiogroup/Tablist), weil man sie als eine Wahl erlebt.
ZAEHLER_BILD = """(() => {
  const el = document.getElementById('planner'), sc = document.getElementById('rp-scroll');
  const pr = el.getBoundingClientRect(), sr = sc.getBoundingClientRect();
  const vis = (e) => { const r = e.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0) || getComputedStyle(e).visibility === 'hidden' || e.closest('[hidden]')) return false;
    const cy = r.top + r.height / 2; if (cy < pr.top || cy > pr.bottom || cy > innerHeight) return false; if (sc.contains(e) && (cy < sr.top || cy > sr.bottom)) return false; return true; };
  const els = [...el.querySelectorAll('button, input, select, summary')].filter(vis);
  const gr = new Map(), liste = []; let einzeln = 0;
  for (const e of els) { const g = e.closest('[role=radiogroup],[role=tablist],#rp-tabs'); if (g) { gr.set(g, (gr.get(g) || 0) + 1); } else { einzeln++; liste.push((e.id || e.className) + ':' + (e.textContent || '').trim().slice(0, 14)); } }
  for (const [g, k] of gr) liste.push('Gruppe ' + (g.id || g.className) + ' (' + k + ')');
  return { n: einzeln + gr.size, alt: els.length, liste };
})()"""

# V9.58.0 (eigene-spuren-1.0): erfundene eigene Spuren in die Demo-Daten legen. Die Seite gibt D nur an RTUI.init weiter; hier wird init eingehängt,
# um dieselbe D-Liste im Speicher zu ergänzen (nichts wird gespeichert, nur diese Seite).
D_ABGREIFEN = """(() => { window.__fehler = []; window.addEventListener('error', (e) => window.__fehler.push(String(e.message)));      // V9.59.1: auch Fensterfehler ohne Ausnahme (z. B. «ResizeObserver loop …») mitzählen
  let v; Object.defineProperty(window, 'RTUI', { configurable: true, get() { return v; },
  set(x) { v = x; const i = x.init; x.init = (c) => { window.__D = c.D; return i(c); }; } }); })();"""

SPUR_EINFUEGEN = """(P) => { const A = P[0], B = P[1], n = 60, versatz = 0.0001;      // ≈ 11 m neben den Punkten: Anschluss «von Hand» nötig
  const pts = Array.from({ length: n + 1 }, (_, i) => [A[0] + (B[0] - A[0]) * i / n, A[1] + (B[1] - A[1]) * i / n + versatz]);
  const a = __D.activities;
  a.push({ id: 't-ski', sport: 'ski', typ: 'Skitouren', date: '2026-02-14', name: 'Testtour', coords: pts },
    { id: 't-pi', sport: 'ski', typ: 'Skifahren', date: '2026-03-01', name: 'Piste', coords: pts },
    { id: 't-lang', sport: 'ski', typ: 'Langl. Freistil', date: '2026-03-02', name: 'Langlauf', coords: pts },
    { id: 't-wan', sport: 'wandern', typ: 'Wandern', date: '2026-05-02', name: 'Testwanderung', coords: pts },
    { id: 't-berg', sport: 'wandern', typ: 'Bergsteigen', date: '2026-06-02', name: 'Gipfel', coords: pts });
  return a.length; }"""

IDS = ["rp-grip", "rp-scroll", "rp-sport2", "rp-sports", "rp-sub", "rp-magnet", "rp-consent", "rp-train", "rp-status", "rp-gap", "rp-gravel", "rp-ideen", "rp-saverow", "pl-gpx",
       "pl-gpx-dl", "pl-garmin", "pl-gs", "pl-msg", "pl-gs-stand", "rp-garmin", "rp-details", "rp-dienste", "rp-opts", "rp-search", "rp-q", "rp-qrole", "rp-qres", "rp-vias",
       "pl-name", "pl-save", "rp-ski", "rp-kpis", "rp-when", "rp-var", "rp-mtb", "rp-alt", "rp-winter", "rp-ana", "rp-tabs", "rp-int", "rp-arr", "rp-wx", "rp-srcbox", "rp-live",
       "rp-speichern", "rs-zurueck", "rs-start", "rs-start-hinweis", "rs-wetter", "rs-msg",
       "rp-bar", "rp-mini", "rp-menu", "rp-add", "rp-magnet-m", "rp-rev", "rp-loop", "rp-tr", "rp-undo", "rp-clear", "rp-new", "rp-del", "rp-undo-k", "rp-det-btn", "rp-more", "pl-fertig", "pl-close"]
MENUE = ["rp-add", "rp-magnet-m", "rp-rev", "rp-loop", "rp-tr", "rp-undo", "rp-clear", "rp-new", "rp-del"]


def wetter_antwort(u):
    """V9.48.0: erfundene Open-Meteo-Antwort mit so vielen Punkten, wie die Anfrage Breitengrade nennt (stündlich, 6 Tage um jetzt)."""
    n = len(parse_qs(urlparse(u).query)["latitude"][0].split(","))
    t0 = (int(time.time()) // 3600) * 3600 - 24 * 3600
    zeiten = [t0 + 3600 * i for i in range(24 * 6)]
    m = len(zeiten)
    h = {"time": zeiten, "temperature_2m": [4.0 + (i % 24) / 12 for i in range(m)], "precipitation": [0.0] * m, "precipitation_probability": [10] * m,
         "wind_speed_10m": [2.0] * m, "wind_direction_10m": [270] * m, "wind_gusts_10m": [5.0] * m,
         # V9.50.0 sonne-1.0: UV-Index und Sonnenschein (Sekunden der vorangehenden Stunde, zwischen 07 und 15 Uhr GMT eine volle Stunde)
         "uv_index": [round(0.6 + 0.4 * (1 if 8 <= (z // 3600) % 24 <= 13 else 0), 1) for z in zeiten],
         "sunshine_duration": [3600 if 8 <= (z // 3600) % 24 <= 15 else 0 for z in zeiten]}
    tage = sorted({(z // 86400) * 86400 for z in zeiten})
    # Sonnenuntergang absichtlich früh (06:00 GMT = 07:00 Uhr), damit die Warnung «Ankunft nach Sonnenuntergang» geprüft werden kann
    daily = {"time": tage, "sunrise": [d + 4 * 3600 for d in tage], "sunset": [d + 6 * 3600 for d in tage]}
    return json.dumps([{"hourly": h, "daily": daily, "elevation": 1000, "latitude": 46.0, "longitude": 9.0} for _ in range(n)])


def main():
    fehler, schritte = [], []
    wetter_frei = {"an": False}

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
        for name, w, h, farbe in (("handy-dunkel", 390, 844, "dark"), ("handy-hell", 390, 844, "light"), ("desktop", 1280, 800, "dark")):
            handy = w < 760
            ctx = br.new_context(viewport={"width": w, "height": h}, color_scheme=farbe, service_workers="block")
            ctx.add_init_script(D_ABGREIFEN)
            if farbe == "light":
                ctx.add_init_script("document.addEventListener('DOMContentLoaded', () => document.documentElement.setAttribute('data-theme', 'light'));")
            seite = ctx.new_page()
            # planer-reiter-1.0: «Mehr» hat vier Reiter; vor jedem Klick auf ein Element in «Mehr» den passenden Reiter wählen (wie ein Mensch es täte)
            _klick = seite.click
            def klick_mit_reiter(sel, *a, **k):
                if isinstance(sel, str):
                    seite.evaluate("""(sel) => { try { const e = document.querySelector(sel); const t = e && window.RTUI && window.RTUI.detailTabVon && window.RTUI.detailTabVon(e);
                        const d = document.getElementById('rp-details'); if (t && d && !d.hidden && document.getElementById('rpd-' + t).hidden) window.RTUI.detailTab(t); } catch (e) { /* kein gültiger Selektor */ } }""", sel)
                return _klick(sel, *a, **k)
            seite.click = klick_mit_reiter
            gesendet = []
            nom_req = []
            seite.on("console", lambda m, n=name: konsole.append(f"[{n}] {m.text}") if m.type == "error" else None)
            seite.on("pageerror", lambda e, n=name: konsole.append(f"[{n}] Seitenfehler: {e}"))

            def fremd(route):
                u = route.request.url
                if u.endswith("maplibre-gl.js"):
                    route.fulfill(status=200, content_type="application/javascript", body=ATTRAPPE)
                elif u.endswith("maplibre-gl.css"):
                    route.fulfill(status=200, content_type="text/css", body="")
                elif "wmts.geo.admin.ch" in u:
                    route.fulfill(status=200, content_type="image/png", body=PNG)
                elif "brouter.de" in u:
                    gesendet.append("brouter")
                    if u.endswith("/profile"):
                        route.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body='{"profileid":"custom_test"}')
                    else:
                        route.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=ANTWORT)
                elif "api3.geo.admin.ch" in u and "SearchServer" not in u:
                    gesendet.append("swisstopo")
                    route.abort()
                elif "open-meteo" in u:
                    gesendet.append("wetter")
                    if wetter_frei["an"]:
                        route.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=wetter_antwort(u))
                    else:
                        route.abort()
                elif "nominatim.openstreetmap.org" in u:
                    nom_req.append(u)
                    body = [{"lat": "13.75", "lon": "100.5", "name": "Beispielstadt", "display_name": "Beispielstadt, Bezirk Nord, Musterland", "type": "city",
                             "address": {"city": "Beispielstadt", "country": "Musterland"}}]
                    route.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=json.dumps(body))
                elif "SearchServer" in u:
                    route.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body='{"results":[]}')
                else:
                    route.abort()

            seite.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
            K = lambda js: seite.evaluate(js)

            def laden(loeschen=False, skitour=True):
                seite.goto(f"http://127.0.0.1:{port}/demo.html")
                seite.wait_for_selector("#map canvas", state="attached", timeout=15000)
                if loeschen:
                    seite.evaluate("localStorage.clear()")
                    if skitour:      # start-sport-1.0 (V9.99.95): ohne gemerkte Sportart gilt der Plan von heute; die folgenden Abschnitte laufen mit Skitour wie bisher
                        seite.evaluate("localStorage.setItem('demo.sf.rt.sport2', JSON.stringify('skitour'))")
                    seite.reload()
                    seite.wait_for_selector("#map canvas", state="attached", timeout=15000)
                seite.wait_for_timeout(400)
                seite.evaluate("""() => { const b = document.querySelector('button[data-gruppe="karte"]'); if (b) b.click(); }""")
                seite.wait_for_timeout(300)

            def tipp(i):
                K(f"window.RTUI.mapClick({{ lngLat: {{ lng: {PUNKTE[i][0]}, lat: {PUNKTE[i][1]} }}, point: {{ x: 0, y: 0 }} }})")
                seite.wait_for_timeout(250)

            def warte_route(ms=6000):
                seite.wait_for_function("window.RTUI.route() || window.RTUI.state().error", timeout=ms)
                seite.wait_for_timeout(300)

            laden(True, skitour=False)
            # alter Schlüssel zählt nicht mehr; erstes Mal Plan von heute oder Rennrad (start-sport-1.0)
            K("localStorage.setItem('demo.sf.rt.sport', JSON.stringify('rennrad'))")
            seite.reload(); seite.wait_for_selector("#map canvas", state="attached", timeout=15000); seite.wait_for_timeout(400)
            seite.evaluate("""() => { const b = document.querySelector('button[data-gruppe="karte"]'); if (b) b.click(); }""")
            seite.wait_for_timeout(300)
            seite.click("#btn-plan")                                                   # Tipp 1: Planen
            seite.wait_for_timeout(400)
            pruefe(f"{name}: Planer offen", K("window.RTUI.active()") is True)
            pruefe(f"{name}: alle Kennungen genau einmal", all(K(f"document.querySelectorAll('#{i}').length") == 1 for i in IDS), str([i for i in IDS if K(f"document.querySelectorAll('#{i}').length") != 1]))
            # start-sport-1.0 (V9.99.95): erstes Mal die Sportart des Plans von heute (die Demo plant Rad oder Laufen, sonst Rennrad), nicht mehr Skitour; der alte Schlüssel «sport» zählt nicht
            pruefe(f"{name}: erstes Mal Plan von heute oder Rennrad, nicht Skitour (alter Schlüssel «sport» zählt nicht)", K("window.RTUI.state().sport") in ("rennrad", "laufen"), str(K("window.RTUI.state().sport")))
            seite.click("#rp-sport2 [data-g=skitour]"); seite.wait_for_timeout(300)     # der Rest des Durchklicks läuft mit Skitour
            pruefe(f"{name}: Sportleiste hat vier Knöpfe", K("[...document.querySelectorAll('#rp-sport2 [data-g]')].map(b => b.textContent.trim()).join('|')") == "Skitour|Wandern|Laufen ▾|Rad ▾")
            pruefe(f"{name}: Skitour leuchtet, Unterleiste zu", K("document.querySelector('#rp-sport2 [data-g=skitour]').getAttribute('aria-pressed')") == "true" and K("document.getElementById('rp-sports').hidden") is True)
            pruefe(f"{name}: Details zu", K("document.getElementById('rp-details').hidden") is True and K("document.getElementById('rp-det-btn').getAttribute('aria-expanded')") == "false")
            pruefe(f"{name}: Menü zu", K("document.getElementById('rp-menu').hidden") is True)
            seite.click("#rp-det-btn"); seite.wait_for_timeout(300)       # planer-reiter-1.0: ohne Route öffnet «Punkte» (Suche und Start/Ziel), «Route» trägt den Hinweis «Noch keine Route»
            pruefe(f"{name}: planer-reiter-1.0: ohne Route öffnet «Mehr» im Reiter «Punkte», der Hinweis «Noch keine Route» steht bereit", K("document.querySelector('#rpd-tabs [aria-selected=true]').dataset.dt") == "punkte" and K("document.getElementById('rpd-leer').hidden") is False and K("document.getElementById('rp-q').checkVisibility()") is True)
            seite.click("#rp-det-btn"); seite.wait_for_timeout(300)
            pruefe(f"{name}: Magnet an", K("document.getElementById('rp-magnet').getAttribute('aria-pressed')") == "true")
            pruefe(f"{name}: Leiste am unteren Rand sichtbar", K("(() => { const r = document.getElementById('rp-bar').getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.height > 50; })()"))
            pruefe(f"{name}: Fertig und Details sichtbar und gross genug", K("(() => { const f = document.getElementById('pl-fertig').getBoundingClientRect(), d = document.getElementById('rp-det-btn').getBoundingClientRect(); return f.height >= 40 && d.height >= 40 && f.right <= innerWidth && f.width > 60; })()"))
            pruefe(f"{name}: Sportleiste ohne Überlauf", K("(() => { const t = document.querySelector('.rp-top'); return t.scrollWidth <= t.clientWidth + 1 && [...document.querySelectorAll('#rp-sport2 [data-g]')].every(b => b.getBoundingClientRect().height < 60); })()"))
            pruefe(f"{name}: kein waagrechtes Scrollen im Blatt", K("(() => { const s = document.getElementById('rp-scroll'); return s.scrollWidth <= s.clientWidth + 1; })()"))
            pruefe(f"{name}: ohne Punkte zeigt die Leiste «Start antippen»", "Start antippen" in K("document.getElementById('rp-mini').textContent"))
            pruefe(f"{name}: ⋯-Menü hat die Einträge in fester Reihenfolge, ohne Route ohne «… folgen»", K("[...document.querySelectorAll('#rp-menu button')].map(b => b.id)") == MENUE and K("document.getElementById('rp-magnet-m').hidden") is True)
            seite.screenshot(path=str(BILDER / f"{name}-1-leer.png"))

            # Start, Ziel: vor der Einwilligung geht nichts weg
            tipp(0)
            pruefe(f"{name}: Start gesetzt", K("window.RTUI.state().vias.length") == 1)
            pruefe(f"{name}: Leiste fordert das Ziel", "Ziel antippen" in K("document.getElementById('rp-mini').textContent"))
            tipp(1)                                                                    # Tipp 3: Ziel
            seite.wait_for_timeout(300)
            pruefe(f"{name}: Ziel gesetzt, Einwilligung gefragt", K("window.RTUI.state().vias.length") == 2 and K("document.getElementById('rp-consent').hidden") is False)
            pruefe(f"{name}: gebündelt mit «Erlauben» und «Nur von Hand»", K("document.getElementById('rp-ok').textContent") == "Erlauben" and K("document.getElementById('rp-manual').textContent") == "Nur von Hand")
            pruefe(f"{name}: Satz nennt BRouter, swisstopo, Open-Meteo", all(x in K("document.getElementById('rp-consent').textContent") for x in ("BRouter", "swisstopo", "Open-Meteo")))
            pruefe(f"{name}: «Erlauben» und «Nur von Hand» ohne Scrollen sichtbar", K("(() => { const s = document.getElementById('rp-scroll').getBoundingClientRect(); return ['rp-ok', 'rp-manual'].every(i => { const r = document.getElementById(i).getBoundingClientRect(); return r.top >= s.top - 1 && r.bottom <= s.bottom + 1 && r.height >= 36; }); })()"))
            pruefe(f"{name}: vor dem Ja ging nichts an einen Dienst", gesendet == [], str(gesendet))
            pruefe(f"{name}: Einwilligung noch nicht gespeichert", K("localStorage.getItem('demo.sf.rt.consent')") in (None, "{}"))
            seite.screenshot(path=str(BILDER / f"{name}-2-einwilligung.png"))
            seite.click("#rp-ok")                                                      # Tipp 4: Erlauben
            seite.wait_for_timeout(800)
            c = K("JSON.parse(localStorage.getItem('demo.sf.rt.consent') || '{}')")
            pruefe(f"{name}: Erlauben setzt alle drei Dienste", c.get("routing") is True and c.get("skirouten") is True and c.get("wetter") is True and bool(c.get("buendel_am")), str(c))
            pruefe(f"{name}: Karte der Einwilligung weg", K("document.getElementById('rp-consent').hidden") is True)
            warte_route()
            seite.screenshot(path=str(BILDER / f"{name}-3-skitour.png"))
            pruefe(f"{name}: Skitour fragt swisstopo erst nach dem Ja", "swisstopo" in gesendet)
            kopf = K("document.getElementById('rp-mini').textContent")
            pruefe(f"{name}: Leiste zeigt km · ↑ · ↓", "km" in kopf and "↑" in kopf and "↓" in kopf, kopf)
            seite.click("#pl-fertig")                                                  # Tipp 5: Weiter (V9.48.0: öffnet das Blatt «Route speichern»)
            seite.wait_for_timeout(500)
            gespeichert = K("JSON.parse(localStorage.getItem('demo.sf.routes') || '[]')")
            pruefe(f"{name}: Weiter öffnet das Blatt «Route speichern», gespeichert ist noch nichts", K("!document.getElementById('rp-speichern').hidden") and len(gespeichert) == 0 and "Weiter" in K("document.getElementById('pl-fertig').textContent"))
            pruefe(f"{name}: Blatt: Name, Start, Wetter, Speichern sichtbar und mindestens 44 px", K("(() => { const g = (i) => document.getElementById(i).getBoundingClientRect(); const ok = (r) => r.width > 0 && r.height >= 44 && r.bottom <= innerHeight + 1; return ['pl-name', 'rs-start', 'pl-save', 'rs-zurueck'].every((i) => ok(g(i))) && g('rs-wetter').height > 0; })()"))
            pruefe(f"{name}: Blatt: Platzhalter des Namens = «Sportart Datum», Start gesetzt", K("document.getElementById('pl-name').placeholder").startswith("Skitour ") and "T" in K("document.getElementById('rs-start').value"))
            pruefe(f"{name}: Blatt deckt den Planer ab (Leiste unsichtbar), Griff bleibt sichtbar", K("getComputedStyle(document.getElementById('rp-bar')).visibility") == "hidden" and K("document.getElementById('rp-grip').getBoundingClientRect().top") < K("document.getElementById('rp-speichern').getBoundingClientRect().top") + 1)
            pruefe(f"{name}: Blatt: GPX-Zeile erst nach «Speichern»", K("document.getElementById('rp-saverow').hidden") is True)
            if K("window.RTUI.route()"):
                pruefe(f"{name}: Wetter ohne Dienst: «nicht erreichbar» und «Aktualisieren»", "nicht erreichbar" in K("document.getElementById('rs-wetter').textContent") and K("!!document.getElementById('rs-wx-neu')"))
                wetter_frei["an"] = True
                seite.click("#rs-wx-neu"); seite.wait_for_timeout(900)
                zeile = K("(document.getElementById('rs-wx-zeile') || {}).textContent || ''")
                pruefe(f"{name}: Wetterzeile: Temperatur, Niederschlag, Wind mit Richtung, Stand", "°C" in zeile and " mm" in zeile and "Wind" in zeile and "km/h" in zeile and "Stand" in zeile, zeile)
                K("(() => { const e = document.getElementById('rs-start'); const t = new Date(Date.now() + 48 * 3600e3); const p = (n) => String(n).padStart(2, '0'); e.value = t.getFullYear() + '-' + p(t.getMonth() + 1) + '-' + p(t.getDate()) + 'T08:00'; e.dispatchEvent(new Event('change', { bubbles: true })); })()")
                seite.wait_for_timeout(900)
                pruefe(f"{name}: Startzeit ändern lädt das Wetter neu (Start im Zustand, Zeile da)", K("window.RTUI.state().startUnix") > K("Date.now() / 1000 + 20 * 3600") and "°C" in K("(document.getElementById('rs-wx-zeile') || {}).textContent || ''"))
            seite.click("#pl-save")
            seite.wait_for_timeout(500)
            gespeichert = K("JSON.parse(localStorage.getItem('demo.sf.routes') || '[]')")
            pruefe(f"{name}: Speichern speichert (ohne Namensdialog)", len(gespeichert) == 1, str(len(gespeichert)))
            pruefe(f"{name}: Name = «Sportart Datum»", bool(gespeichert) and gespeichert[0]["name"].startswith("Skitour ") and any(ch.isdigit() for ch in gespeichert[0]["name"]), str(gespeichert and gespeichert[0]["name"]))
            pruefe(f"{name}: Meldung im Blatt bestätigt das Speichern", "gespeichert" in K("document.getElementById('rs-msg').textContent"))
            if K("window.RTUI.route()"):
                r0 = gespeichert[0]
                pruefe(f"{name}: Datensatz hat Start, Stopps und Wetter mit Stand (route-1.2)", r0.get("v") == "route-1.2" and r0.get("start") == K("window.RTUI.state().startUnix") and r0.get("pause") is not None and len((r0.get("wetter") or {}).get("punkte", [])) >= 2 and (r0["wetter"].get("stand") or 0) > 0, str({k: r0.get(k) for k in ("v", "start", "pause")}))
                pruefe(f"{name}: GPX-Zeile erscheint erst nach Speichern", K("document.getElementById('rp-saverow').hidden") is False)
                pruefe(f"{name}: Teilen und GPX herunterladen sichtbar", K("getComputedStyle(document.getElementById('pl-gpx')).display") != "none" and K("getComputedStyle(document.getElementById('pl-gpx-dl')).display") != "none" and K("document.getElementById('pl-gpx').textContent") == "Teilen" and "herunterladen" in K("document.getElementById('pl-gpx-dl').textContent"))
                with seite.expect_download() as dl:
                    seite.click("#pl-gpx-dl")
                gpx_text = pathlib.Path(dl.value.path()).read_text(encoding="utf-8")
                pruefe(f"{name}: GPX nennt Start und Wetter in der Beschreibung, je Wegpunkt eine Zeile", "Wetter (Open-Meteo" in gpx_text and "Start " in gpx_text and gpx_text.count("<desc>") >= 3 and "km " in gpx_text)
                pruefe(f"{name}: GPX hat nie eine Zeit an den Trackpunkten", "<time>" not in gpx_text and gpx_text.count("<trkpt ") > 10)
                zeile_liste = K("document.getElementById('r-list').textContent")
                pruefe(f"{name}: Gespeichert › Routen zeigt Start und Temperatur", "°C" in zeile_liste and any(w in zeile_liste for w in ("Mo ", "Di ", "Mi ", "Do ", "Fr ", "Sa ", "So ")), zeile_liste[:160])
            else:
                pruefe(f"{name}: ohne Linie bleibt die GPX-Zeile zu (Entwurf)", K("document.getElementById('rp-saverow').hidden") is True)
            pruefe(f"{name}: An Garmin senden bleibt verborgen (UPLOAD_MOEGLICH aus)", K("getComputedStyle(document.getElementById('pl-garmin')).display") == "none")
            seite.screenshot(path=str(BILDER / f"{name}-4-fertig.png"))
            seite.click("#rs-zurueck"); seite.wait_for_timeout(300)
            pruefe(f"{name}: «Zurück» schliesst das Blatt, der Planer ist wieder bedienbar", K("document.getElementById('rp-speichern').hidden") is True and K("getComputedStyle(document.getElementById('rp-bar')).visibility") == "visible")
            wetter_frei["an"] = False

            # V9.50.0 stufen-1.0: Stufe 1 (Start-Chip und Wetterzeile im Fuss), Stufe 2 (Profil mit fünf Gruppen), Zähler
            if K("window.RTUI.route()"):
                wetter_frei["an"] = True                      # Open-Meteo-Attrappe bleibt bis zum Ende dieses Blocks an
                pruefe(f"{name}: Stufe 1: Start-Chip und Wetterzeile stehen im Fuss, sichtbar bei geschlossenem «Mehr»", K("document.getElementById('rp-details').hidden") is True and K("(() => { const f = document.getElementById('rp-bar'), w = document.getElementById('rp-wxz'); const r = w.getBoundingClientRect(); return !w.hidden && f.contains(w) && r.height >= 40 && r.bottom <= innerHeight + 1 && getComputedStyle(w).visibility === 'visible'; })()"))
                chip = K("document.getElementById('rp-startchip-t').textContent")
                pruefe(f"{name}: Start-Chip zeigt Wochentag, Datum, Uhrzeit", any(w in chip for w in ("Mo ", "Di ", "Mi ", "Do ", "Fr ", "Sa ", "So ")) and ":" in chip, chip)
                wz = K("document.getElementById('rp-wxz-t').textContent")
                pruefe(f"{name}: Wetterzeile in der Hauptleiste mit Temperatur, Regen, Wind, UV und Sonne", "°C" in wz and " mm" in wz and "Wind" in wz and "UV" in wz and "Sonne" in wz, wz)
                pruefe(f"{name}: Tippflächen von Chip und Wetterzeile mindestens 44 px", K("(() => ['rp-startchip', 'rp-wxz-t'].every((i) => document.getElementById(i).getBoundingClientRect().height >= 43.5))()"))
                dk = K("(() => { const d = document.getElementById('rp-wxz-dunkel'); return d.hidden ? '' : d.textContent; })()")
                # Der Start steht hier fest auf übermorgen 08:00 (Schritt «Startzeit ändern», von der Uhrzeit des Laufs unabhängig); die Attrappe lässt es um 05:00 hell
                # und um 07:00 dunkel werden: die Ankunft liegt immer nach dem Sonnenuntergang.
                pruefe(f"{name}: Warnung «Ankunft nach Sonnenuntergang» (Attrappe: Sonnenuntergang 07:00)", "Sonnenuntergang" in dk, dk + " " + K("JSON.stringify({start: window.RTUI.state().startUnix, jetzt: Math.round(Date.now() / 1000), wx: window.RTUI.state().wetter && window.RTUI.state().wetter.status, versteckt: document.getElementById('rp-wxz-dunkel').hidden})"))
                k0 = K("window.RTUI.state().startUnix"); chip0 = K("document.getElementById('rp-startchip-t').textContent")
                K("(() => { const e = document.getElementById('rp-start2'); const t = new Date(Date.now() + 72 * 3600e3); const p = (n) => String(n).padStart(2, '0'); e.value = t.getFullYear() + '-' + p(t.getMonth() + 1) + '-' + p(t.getDate()) + 'T09:00'; e.dispatchEvent(new Event('change', { bubbles: true })); })()")
                seite.wait_for_timeout(900)
                pruefe(f"{name}: Chip ändert den Start (Chip-Text neu) und lädt das Wetter neu", K("window.RTUI.state().startUnix") != k0 and K("document.getElementById('rp-startchip-t').textContent") != chip0 and "°C" in K("document.getElementById('rp-wxz-t').textContent"))
                zb = K(ZAEHLER_BILD)
                print(f"  Zähler im Bild {name} (erste Ansicht nach dem Zeichnen, Blatt {K('window.RTUI.state().sheet')}): {zb['n']} Bedienelemente (alte Zählweise: {zb['alt']})")
                if name == "handy-dunkel": print("    im Bild: " + " | ".join(zb["liste"]))
                if handy:
                    pruefe(f"{name}: Stufe 1: erste Ansicht höchstens 8 Bedienelemente im Bild (Gruppen als eins)", zb["n"] <= 8, str(zb))
                    pruefe(f"{name}: ✕ ist im kleinen und halben Blatt weg (der Planen-Knopf schliesst)", K("getComputedStyle(document.getElementById('pl-close')).display") == "none" and K("window.RTUI.state().sheet") in ("min", "half"))
                seite.screenshot(path=str(BILDER / f"{name}-4s-stufe1-start.png"))
                seite.click("#rp-wxz-t"); seite.wait_for_timeout(500)
                pruefe(f"{name}: Tippen auf die Wetterzeile zeigt die Wetter-Ansicht im Profil", K("window.RTUI.state().activeAnalysisTab") == "temp" and K("document.getElementById('rpg-wetter').getAttribute('aria-selected')") == "true")
                seite.screenshot(path=str(BILDER / f"{name}-4a-stufe2-wetter.png"))
                gr = K("[...document.querySelectorAll('#rp-tabs > button[data-g]')].map(b => b.dataset.g)")
                pruefe(f"{name}: Stufe 2: höchstens fünf Gruppen statt zehn Reiter", 2 <= len(gr) <= 5, str(gr))
                pruefe(f"{name}: V9.65.0 Gruppe «Wetter» hat keine Unterreiter mehr (alle vier Kurven stehen in der Grafik)", K("document.querySelectorAll('#rp-tabs .rp-subtabs').length") == 0 and K("document.getElementById('rpg-wetter').getAttribute('aria-selected')") == "true" and K("window.RTUI.state().activeAnalysisTab") == "temp")
                # V9.51.0 wetter-reihe-1.0 (K6): Kopfzeile, Symbole, Windanteile, Empfehlungen, Reiter Sonne/UV, Uhrzeit an der Linie
                kopf = K("(document.querySelector('.rp-wkopf') || {}).textContent || ''")
                svgt = K("document.getElementById('rp-svg').textContent")
                pruefe(f"{name}: V9.70.0 werte-im-graf-1.0: keine Textbox mit Kopfzeile unter dem Wetter-Diagramm; Ø-Temperatur und Regen stehen an den Streifen", kopf == "" and K("document.querySelectorAll('.rp-wkopf').length") == 0 and "Ø" in svgt and "°" in svgt, svgt[:200])
                pruefe(f"{name}: V9.65.0 keine Symbolzeile und keine Legendentabelle unter der Grafik", K("document.querySelectorAll('.rp-wsym').length") == 0 and K("document.querySelectorAll('#rp-legend .rp-cats li').length") == 0 and K("document.querySelectorAll('#rp-legend .rp-bar').length") == 0)
                emp = K("[...document.querySelectorAll('.rp-empf li')].map((l) => l.textContent).join(' | ')")
                pruefe(f"{name}: K6 Empfehlungen: ein bis drei Sätze, Licht wegen Sonnenuntergang (Attrappe)", 1 <= K("document.querySelectorAll('.rp-empf li').length") <= 3 and "Licht" in emp, emp)
                wa = K("(document.querySelector('.rp-wanteil') || {}).textContent || ''")
                pruefe(f"{name}: V9.70.0 Wind: Anteil Gegen- und Rückenwind in % steht an der Beschriftung im Diagramm (kein Text darunter)", wa == "" and "Gegenwind" in svgt and "Rückenwind" in svgt and "%" in svgt, svgt[:240])
                K("document.getElementById('rp-wxz').scrollIntoView({block: 'end'}); document.getElementById('rp-legend').scrollIntoView({block: 'start'})"); seite.wait_for_timeout(200)
                seite.screenshot(path=str(BILDER / f"{name}-4d-wetter-legende.png"))
                pruefe(f"{name}: V9.65.0 Beschriftung in der Grafik: Rückenwind blau, Gegenwind rot, UV-Index als Stärke der UV-Strahlung", all(x in K("document.getElementById('rp-svg').textContent") for x in ("Rückenwind", "Gegenwind", "UV-Index (Stärke der UV-Strahlung)", "Wind km/h", "Temperatur °C", "Regen mm/h")), K("document.getElementById('rp-svg').textContent"))
                pruefe(f"{name}: V9.65.0 Höchst- und Tiefstwerte stehen als Zahl in der Kurve (Temperatur)", K("document.querySelectorAll('#rp-svg .ovv').length") >= 1 and "°" in K("[...document.querySelectorAll('#rp-svg .ovv')].map((t) => t.textContent).join(' ')"))
                pruefe(f"{name}: V9.65.0 Zum Mitnehmen und die Erklärung (UV, Blau/Rot) sind zugeklappt, nicht ausgeschrieben", K("(document.querySelector('.rp-empf') || {open: true}).open") is False and K("[...document.querySelectorAll('#rp-legend details.rp-i')].every((d) => !d.open)") is True and "Rückenwind" in K("document.getElementById('rp-legend').textContent"))
                seite.focus("#rp-chart"); seite.keyboard.press("End"); seite.wait_for_timeout(300)
                fl = K("document.getElementById('rp-flag').textContent")
                pruefe(f"{name}: K6 Uhrzeit an der senkrechten Linie (Flagge: km · m · hh:mm)", bool(re.search(r"km .* · \d+ m · [↗↘] [\d.,]+ % · \d\d:\d\d", fl)), fl)
                # V9.60.0 wetter-grafik-1.0: im Wetter alle vier Kurven in einer Grafik (vier Streifen), der Reiter bestimmt nur die Einfärbung
                pruefe(f"{name}: V9.60.0 Wetter-Grafik: vier Streifen (Temperatur, Regen, Wind, UV) in einem Diagramm", K("document.querySelectorAll('#rp-svg .ovbg').length") == 4 and K("document.querySelectorAll('#rp-svg .ovl').length") == 4 and K("document.getElementById('rp-chart').classList.contains('with-wx')") is True, K("[...document.querySelectorAll('#rp-svg .ovl')].map(t => t.textContent).join(' | ')"))
                pruefe(f"{name}: V9.65.0 kein Streifen ist hervorgehoben (kein Reiter wählt einen aus)", K("document.querySelectorAll('#rp-svg .ovbg.ovon').length") == 0 and K("document.querySelectorAll('#rp-svg .ovl.on').length") == 0)
                pruefe(f"{name}: V9.60.0 Profil bleibt lesbar (mindestens 90 px hoch) und die Cursor-Linie reicht durch alle Streifen", K("(() => { const bgs = [...document.querySelectorAll('#rp-svg .ovbg')]; const c = document.querySelector('#rp-cur line'); if (!bgs.length || !c) return false; const y0 = +bgs[0].getAttribute('y'), last = bgs[bgs.length - 1]; return y0 - 12 - 14 >= 90 && +c.getAttribute('y2') >= +last.getAttribute('y') + +last.getAttribute('height') - 1; })()") is True)
                pruefe(f"{name}: V9.65.0 Wetter: Temperatur färbt die Karte, vier Streifen im Diagramm", K("document.querySelectorAll('#rp-svg .ovbg').length") == 4 and K("window.RTUI.state().activeAnalysisTab") == "temp")
                seite.click("#rpg-tempo" if K("!!document.getElementById('rpg-tempo')") else "#rpt-tempo"); seite.wait_for_timeout(300)
                pruefe(f"{name}: V9.60.0 Tempo bleibt ein einzelner Streifen (ohne vier Wetterstreifen)", K("document.querySelectorAll('#rp-svg .ovbg').length") == 1 and K("document.getElementById('rp-chart').classList.contains('with-ov')") is True and K("document.getElementById('rp-chart').classList.contains('with-wx')") is False)
                seite.click("#rpg-wetter"); seite.wait_for_timeout(300)
                pruefe(f"{name}: V9.60.0 zurück im Wetter: wieder vier Streifen", K("document.querySelectorAll('#rp-svg .ovbg').length") == 4)
                # V9.70.0 werte-im-graf-1.0: der Wert an der Cursor-Stelle steht im jeweiligen Streifen (Temperatur, Regen, Wind, UV)
                seite.focus("#rp-chart"); seite.keyboard.press("End"); seite.keyboard.press("ArrowLeft"); seite.wait_for_timeout(300)
                cv = K("[...document.querySelectorAll('#rp-svg .ovcv')].filter((t) => t.getAttribute('visibility') !== 'hidden').map((t) => t.textContent)")
                pruefe(f"{name}: V9.70.0 werte-im-graf-1.0: am Cursor zeigt jeder der vier Streifen seinen Wert (Temperatur, Regen, Wind, UV)", len(cv) == 4 and all(x.strip() for x in cv) and "°C" in cv[0], str(cv))
                pruefe(f"{name}: V9.70.0 Fahne am Cursor nennt km, Höhe und Steigung", bool(re.search(r"km .* · \d+ m · [↗↘] [\d.,]+ %", K("document.getElementById('rp-flag').textContent"))), K("document.getElementById('rp-flag').textContent"))
                pruefe(f"{name}: V9.70.0 unter dem Wetter-Diagramm steht kein Textkasten mit Werten (Kopfzeile, Windanteile, Cursor-Info)", K("document.querySelectorAll('.rp-wkopf, .rp-wanteil').length") == 0 and not re.search(r"°C|mm/h|km/h|Ø|Gegenwind|Rückenwind", K("(document.getElementById('rp-info') || {}).textContent || ''")), K("(document.getElementById('rp-info') || {}).textContent || ''"))
                seite.click("#rpg-wetter"); seite.wait_for_timeout(300)
                K("document.getElementById('rp-chart').scrollIntoView({block: 'center'})"); seite.wait_for_timeout(200)
                seite.screenshot(path=str(BILDER / f"{name}-4e-wetter-grafik.png"))
                # V9.60.0 windpfeile-1.2: Zoom und Ausschnitt bestimmen die Zahl der Pfeile (nie weniger als das Grundraster)
                def pfeile(): return K("((window.__karte.daten || {})['rt-wind'] || {features: []}).features.length")
                def bewegt(): K("(window.__karte.map._h.moveend || []).forEach((f) => f({}))"); seite.wait_for_timeout(250)
                weit = pfeile()
                pruefe(f"{name}: V9.60.0 Windpfeile weit herausgezoomt: mindestens das Grundraster (3 bis 20)", 3 <= weit <= 20, str(weit))
                bb = K("(() => { const f = ((window.__karte.daten || {}).rt || {features: []}).features; let w = 180, s = 90, e = -180, n = -90; for (const x of f) for (const c of x.geometry.coordinates) { w = Math.min(w, c[0]); e = Math.max(e, c[0]); s = Math.min(s, c[1]); n = Math.max(n, c[1]); } return [w, s, e, n]; })()")
                K(f"window.__karte.bild = {{west: {bb[0]}, south: {bb[1]}, east: {bb[2]}, north: {bb[3]}}}; window.__karte.mitte = [{(bb[0] + bb[2]) / 2}, {(bb[1] + bb[3]) / 2}]; window.__karte.zoom = 15")
                bewegt(); nah = pfeile()
                pruefe(f"{name}: V9.60.0 Windpfeile hineingezoomt: mehr als vorher, alle im Ausschnitt", nah > weit and K(f"((window.__karte.daten || {{}})['rt-wind'].features).every((f) => f.geometry.coordinates[0] >= {bb[0]} - 0.01 && f.geometry.coordinates[0] <= {bb[2]} + 0.01 && f.geometry.coordinates[1] >= {bb[1]} - 0.01 && f.geometry.coordinates[1] <= {bb[3]} + 0.01)") is True, f"weit {weit}, nah {nah}")
                K("window.__karte.zoom = 9; window.__karte.bild = {west: 5, east: 11, south: 45, north: 48}; window.__karte.mitte = null")
                bewegt()
                pruefe(f"{name}: V9.60.0 wieder herausgezoomt: wieder das Grundraster", pfeile() == weit, f"{pfeile()} statt {weit}")
                seite.screenshot(path=str(BILDER / f"{name}-4c-sonne-uv.png"))
                seite.focus("#rp-chart"); seite.keyboard.press("Escape"); seite.wait_for_timeout(200)      # Linie wieder weg: der Zähler unten misst das Blatt ohne Positionsangabe
                seite.click("#rpt-hoehe"); seite.wait_for_timeout(300)
                pruefe(f"{name}: Höhe bleibt ein einzelner Reiter", K("window.RTUI.state().activeAnalysisTab") == "hoehe" and K("document.querySelectorAll('#rp-tabs .rp-subtabs').length") == 0)
                z = K("(() => { const el = document.getElementById('planner'), sc = document.getElementById('rp-scroll'); const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && r.bottom > 0 && r.top < innerHeight && !e.closest('[hidden]'); }; const els = [...el.querySelectorAll('button, input, select, summary')].filter(vis); const n = els.length; const liste = els.map((e) => (e.id || e.dataset.t || e.dataset.g || e.className || e.tagName) + ':' + (e.textContent || '').trim().slice(0, 14)); return { n, liste, bild: Math.round(sc.scrollHeight / Math.max(1, sc.clientHeight) * 10) / 10, zeichen: (sc.innerText + document.getElementById('rp-bar').innerText).length }; })()")
                print(f"  Zähler {name} (Mehr zu, Profil sichtbar): {z['n']} Bedienelemente sichtbar · Scrolllänge {z['bild']} Bildschirme · {z['zeichen']} Zeichen (alte Zählweise: alles im Fenster, auch vom Blatt Abgeschnittenes; Ziel ≤ 3 Bildschirme · ≤ 1000 Zeichen; vorher 12 · 3300 mit Details offen)")
                if name == "handy-dunkel": print("    sichtbar: " + " | ".join(z["liste"]))
                pruefe(f"{name}: Zähler: Scrolllänge bei geschlossenem «Mehr» höchstens 3 Bildschirme", z["bild"] <= 3.0, str(z))
                zp = K(ZAEHLER_BILD)
                print(f"  Zähler im Bild {name} (Profil sichtbar): {zp['n']} Bedienelemente (alte Zählweise: {zp['alt']})")
                if handy: pruefe(f"{name}: Stufe 2 (Profil): höchstens 8 Bedienelemente im Bild", zp["n"] <= 8, str(zp))
                seite.screenshot(path=str(BILDER / f"{name}-4b-stufe1.png"))
                wetter_frei["an"] = False

            # Details
            blatt_vor = K("document.getElementById('planner').dataset.sheet")
            if K("window.RTUI.route() && !window.RTUI.state().manual"):
                pruefe(f"{name}: planer-blatt-2.0: steht die Route, ist die Anleitungszeile weg", K("document.querySelector('#planner .rp-line').checkVisibility()") is False)
            seite.click("#rp-det-btn")
            seite.wait_for_timeout(500)
            pruefe(f"{name}: Details offen", K("document.getElementById('rp-details').hidden") is False and K("document.getElementById('rp-det-btn').textContent") == "Mehr ▴")
            pruefe(f"{name}: Details beginnen am oberen Rand des Blatts", K("(() => { const s = document.getElementById('rp-scroll').getBoundingClientRect(), d = document.getElementById('rp-details').getBoundingClientRect(); return d.top >= s.top - 2 && d.top < s.top + s.height * 0.6; })()"))
            pruefe(f"{name}: Details enthält Wegpunkte, Suche, Dienste, Wetter, Herkunft", K("['rp-vias','rp-search','rp-dienste','rp-wx','rp-srcbox','rp-opts'].every(i => document.getElementById('rp-details').contains(document.getElementById(i))) && !document.getElementById('rp-details').contains(document.getElementById('pl-name')) && document.getElementById('rp-speichern').contains(document.getElementById('pl-name'))"))   # V9.48.0: Name steht im Blatt «Route speichern"
            pruefe(f"{name}: Wegpunkte aufgelistet", K("document.querySelectorAll('#rp-vias li').length") == 2)
            pruefe(f"{name}: drei Dienste einzeln schaltbar", K("document.querySelectorAll('#rp-dienste [data-dienst]').length") == 3)
            # V9.99.68 planer-reiter-1.0: «Mehr» in vier Reiter gegliedert, es steht immer nur einer
            pruefe(f"{name}: planer-reiter-1.0: vier Reiter in fester Reihenfolge", K("[...document.querySelectorAll('#rpd-tabs [data-dt]')].map(b => b.textContent.trim()).join('|')") == "Route|Tempo|Punkte|Optionen")
            pruefe(f"{name}: planer-reiter-1.0: mit Route öffnet «Route», nur ein Blatt sichtbar", K("(() => { const ok = [...document.querySelectorAll('#rpd-tabs [data-dt]')].filter(b => b.getAttribute('aria-selected') === 'true').map(b => b.dataset.dt); const sichtbar = [...document.querySelectorAll('#rp-details .rpd-pane')].filter(p => !p.hidden).map(p => p.id); return ok.join() === 'route' && sichtbar.join() === 'rpd-route'; })()"))
            ZUORD = {"route": ["rp-ski", "rp-kpis", "rp-var", "rp-mtb", "rp-alt", "rp-ideen", "rp-winter"], "tempo": ["rp-when", "rp-int", "rp-grp-arr"], "punkte": ["rp-search", "rp-vias"], "optionen": ["rp-opts", "rp-grp-set", "rp-srcbox"]}
            pruefe(f"{name}: planer-reiter-1.0: jede Kennung von «Mehr» liegt im vorgesehenen Reiter", all(K(f"document.getElementById('{i}').closest('.rpd-pane').id") == "rpd-" + t for t, ids in ZUORD.items() for i in ids))
            for t in ZUORD:
                seite.click(f"#rpdt-{t}"); seite.wait_for_timeout(250)
                z = K("""(() => { const p = document.querySelector('#rp-details .rpd-pane:not([hidden])'); const n = [...p.querySelectorAll('button, input, select, summary')].filter(e => e.checkVisibility() && !e.closest('#rp-vias')).length + p.querySelectorAll('#rp-vias > li').length;
                    const t = [...document.querySelectorAll('#rpd-tabs button')]; const sc = document.getElementById('rp-scroll');
                    return { id: p.id, n, selected: t.filter(b => b.getAttribute('aria-selected') === 'true').map(b => b.dataset.dt).join(), hoch: t.every(b => b.getBoundingClientRect().height >= 43.5), rand: t.every(b => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 0.5; }), quer: sc.scrollWidth <= sc.clientWidth + 1 }; })()""")
                pruefe(f"{name}: planer-reiter-1.0: Reiter «{t}»: ein Blatt, höchstens 10 Bedienelemente, Reiterknöpfe 44 px und im Bild, kein Querscrollen", z["id"] == "rpd-" + t and z["selected"] == t and z["n"] <= 10 and z["hoch"] and z["rand"] and z["quer"], str(z))
            seite.click("#rpdt-route"); seite.focus("#rpdt-route"); seite.keyboard.press("ArrowRight"); seite.wait_for_timeout(200)
            pruefe(f"{name}: planer-reiter-1.0: Pfeil rechts wählt den nächsten Reiter", K("document.querySelector('#rpd-tabs [aria-selected=true]').dataset.dt") == "tempo")
            seite.click("#rpdt-punkte"); seite.click("#rp-det-btn"); seite.wait_for_timeout(250); seite.click("#rp-det-btn"); seite.wait_for_timeout(300)
            pruefe(f"{name}: planer-reiter-1.0: der gewählte Reiter bleibt beim Zu- und Aufklappen", K("document.querySelector('#rpd-tabs [aria-selected=true]').dataset.dt") == "punkte")
            seite.click("#rpdt-route"); seite.wait_for_timeout(200)
            if handy:
                pruefe(f"{name}: planer-blatt-2.0: «Mehr» zieht das Blatt ganz auf", K("document.getElementById('planner').dataset.sheet") == "full", K("document.getElementById('planner').dataset.sheet"))
            if K("window.RTUI.route()"):
                pruefe(f"{name}: Profil gezeichnet", K("document.getElementById('rp-svg').children.length") > 0)
            seite.screenshot(path=str(BILDER / f"{name}-5-details.png"))
            # V9.63.0 Text-Diät: Erklärungen hinter «i», Einstellungen in einer zugeklappten Gruppe
            K("window.RTUI.detailTab('optionen')"); seite.wait_for_timeout(200)       # planer-reiter-1.0: Gruppe und «i» dieser Prüfungen stehen im Reiter «Optionen»
            if K("window.RTUI.route()"):
                pruefe(f"{name}: V9.63.0 Text-Diät: Gruppe «Wetter, Dienste, Eigene Spuren» ist zu, Kopfzeile mindestens 44 px", K("(() => { const g = document.getElementById('rp-grp-set'); const r = g.firstElementChild.getBoundingClientRect(); return !g.hidden && !g.open && r.height >= 43.5 && !document.getElementById('rp-dienste').checkVisibility(); })()"), K("(() => { const g = document.getElementById('rp-grp-set'); return JSON.stringify({hidden: g.hidden, open: g.open, summe: g.firstElementChild.getBoundingClientRect().height, dienste: document.getElementById('rp-dienste').getBoundingClientRect().height}); })()"))
                pruefe(f"{name}: V9.63.0 Text-Diät: kein Erklärabsatz liegt offen im Blatt (alle hinter einem «i»)", K("(() => { const p = [...document.querySelectorAll('#planner p.hint.erkl')]; return p.length > 0 && p.every((x) => x.closest('details.rp-i') && !x.closest('details.rp-i').open); })()"), K("document.querySelectorAll('#planner p.hint.erkl').length"))
                pruefe(f"{name}: V9.63.0 Text-Diät: «i» hat eine Tippfläche von mindestens 44 × 44 px", K("(() => { const s = document.querySelector('#planner details.rp-i > summary'); if (!s) return false; s.scrollIntoView({block: 'center'}); const r = s.getBoundingClientRect(); return r.width >= 43.5 && r.height >= 43.5; })()"))
                K("(() => { const d = document.querySelector('#rp-details .rpd-pane:not([hidden]) details.rp-i'); if (d) { d.scrollIntoView({block: 'center'}); d.querySelector('summary').click(); } })()")
                seite.wait_for_timeout(200)
                pruefe(f"{name}: V9.63.0 Text-Diät: «i» antippen zeigt den Text, nochmals antippen schliesst ihn", K("(() => { const d = document.querySelector('#rp-details .rpd-pane:not([hidden]) details.rp-i[open]'); if (!d) return false; const sichtbar = d.querySelector('p.hint').checkVisibility() && d.querySelector('p.hint').getBoundingClientRect().height > 0; d.querySelector('summary').click(); return sichtbar && !d.open; })()"))
            K("document.getElementById('rp-grp-set').open = true")
            seite.wait_for_timeout(200)
            pruefe(f"{name}: V9.63.0 Text-Diät: Gruppe aufgeklappt zeigt Wetter, Dienste, Eigene Spuren", K("['rp-dienste', 'rp-spuren'].every((i) => document.getElementById(i).checkVisibility() && document.getElementById(i).getBoundingClientRect().height > 0)"))
            # einzelner Widerruf: Wetter aus
            seite.click("#rp-dienste [data-dienst=wetter]")
            seite.wait_for_timeout(500)
            pruefe(f"{name}: Wetter einzeln widerrufbar", K("JSON.parse(localStorage.getItem('demo.sf.rt.consent')).wetter") is False and K("JSON.parse(localStorage.getItem('demo.sf.rt.consent')).routing") is True)
            seite.click("#rp-dienste [data-dienst=wetter]")
            seite.wait_for_timeout(300)
            seite.click("#rp-det-btn")
            seite.wait_for_timeout(300)
            pruefe(f"{name}: Details wieder zu", K("document.getElementById('rp-details').hidden") is True)
            if handy:
                soll = "half" if blatt_vor == "min" else blatt_vor
                pruefe(f"{name}: planer-blatt-2.0: «Mehr ▴» stellt die Blatthöhe davor wieder her", K("document.getElementById('planner').dataset.sheet") == soll, f"{blatt_vor} → {K('document.getElementById(\'planner\').dataset.sheet')}")

            # ⋯-Menü
            seite.click("#rp-more")
            pruefe(f"{name}: Menü offen", K("document.getElementById('rp-menu').hidden") is False and K("document.getElementById('rp-more').getAttribute('aria-expanded')") == "true")
            pruefe(f"{name}: Menü liegt im Bild", K("(() => { const r = document.getElementById('rp-menu').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0; })()"), str(K("JSON.stringify(document.getElementById('rp-menu').getBoundingClientRect())")))
            seite.screenshot(path=str(BILDER / f"{name}-6-menue.png"))
            seite.click("#rp-rev")
            seite.wait_for_timeout(500)
            pruefe(f"{name}: Umkehren schliesst das Menü und dreht die Punkte", K("document.getElementById('rp-menu').hidden") is True and abs(K("window.RTUI.state().vias[0][0]") - PUNKTE[1][0]) < 1e-9)
            seite.click("#rp-more"); seite.click("#rp-clear")
            seite.wait_for_timeout(400)
            pruefe(f"{name}: Alle Punkte löschen", K("window.RTUI.state().vias.length") == 0)
            pruefe(f"{name}: planer-blatt-2.0: ohne Route ist die Anleitungszeile wieder da", K("document.getElementById('rp-sub').checkVisibility()") is True)
            pruefe(f"{name}: «Alle Punkte löschen» sagt, dass die gespeicherte Route bleibt (V9.44.4)", "gespeicherte Route bleibt" in K("document.getElementById('rp-sub').textContent"), K("document.getElementById('rp-sub').textContent"))
            seite.click("#rp-undo-k")
            seite.wait_for_timeout(500)
            pruefe(f"{name}: ↶ holt die Punkte zurück", K("window.RTUI.state().vias.length") == 2)
            seite.click("#rp-more"); seite.click("#rp-new")
            seite.wait_for_timeout(300)
            pruefe(f"{name}: Neu leert", K("window.RTUI.state().vias.length") == 0)
            seite.click("#rp-more"); seite.keyboard.press("Escape")
            pruefe(f"{name}: Escape schliesst das Menü", K("document.getElementById('rp-menu').hidden") is True)
            seite.click("#rp-more"); seite.mouse.click(200, 24)          # Kopfzeile der Seite, nicht die Karte
            seite.wait_for_timeout(200)
            pruefe(f"{name}: Tippen daneben schliesst das Menü", K("document.getElementById('rp-menu').hidden") is True)
            seite.click("#rp-more"); seite.click("#rp-tr")
            seite.wait_for_timeout(500)
            pruefe(f"{name}: Training → Route öffnet ohne Fehler", K("document.getElementById('rp-menu').hidden") is True)
            seite.screenshot(path=str(BILDER / f"{name}-7-training.png"))

            # zweiter Durchgang: Einwilligung bleibt, nur 4 Tipps (Planen schon offen, Start, Ziel, Fertig)
            K("window.RTUI.state().editId = null")
            tipp(0); tipp(1)
            seite.wait_for_timeout(400)
            pruefe(f"{name}: zweites Mal keine Frage mehr", K("document.getElementById('rp-consent').hidden") is True)
            warte_route()
            seite.click("#pl-fertig"); seite.click("#pl-save"); seite.wait_for_timeout(400); seite.click("#rs-zurueck")
            pruefe(f"{name}: zweite Strecke gespeichert", len(K("JSON.parse(localStorage.getItem('demo.sf.routes') || '[]')")) >= 2)

            # V9.44.4 route-loeschen-1.0: «Gespeicherte Route löschen» im ⋯-Menü (zwei Tipps) und Löschen in der Liste leeren auch den Planer
            ids = lambda: [r["id"] for r in K("JSON.parse(localStorage.getItem('demo.sf.routes') || '[]')")]
            n0, eid = len(ids()), K("window.RTUI.state().editId")
            seite.click("#rp-more")
            pruefe(f"{name}: ⋯ zeigt «Gespeicherte Route löschen», wenn die Route gespeichert ist", K("document.getElementById('rp-del').hidden") is False and "Gespeicherte Route löschen" in K("document.getElementById('rp-del').textContent"))
            seite.click("#rp-del")
            pruefe(f"{name}: erster Tipp fragt «Wirklich löschen?», gelöscht ist noch nichts", "Wirklich" in K("document.getElementById('rp-del').textContent") and len(ids()) == n0)
            seite.click("#rp-del"); seite.wait_for_timeout(400)
            pruefe(f"{name}: zweiter Tipp löscht die Route, der Planer ist leer", len(ids()) == n0 - 1 and eid not in ids() and K("window.RTUI.state().vias.length") == 0 and K("window.RTUI.state().editId") is None, f"{n0} {ids()} {eid}")
            pruefe(f"{name}: Menü zu, Meldung nennt das Löschen", K("document.getElementById('rp-menu').hidden") is True and "gelöscht" in K("document.getElementById('pl-msg').textContent"))
            seite.click("#rp-more")
            pruefe(f"{name}: ohne gespeicherte Route fehlt der Eintrag im Menü", K("document.getElementById('rp-del').hidden") is True)
            seite.keyboard.press("Escape")
            tipp(0); tipp(1); warte_route(); seite.click("#pl-fertig"); seite.click("#pl-save"); seite.wait_for_timeout(400); seite.click("#rs-zurueck")
            eid2 = K("window.RTUI.state().editId")
            pruefe(f"{name}: neue Strecke gespeichert (eigene Kennung)", bool(eid2) and eid2 in ids() and eid2 != eid)
            K(f"document.querySelector('#r-list .del[data-id=\"{eid2}\"]').click()")
            pruefe(f"{name}: Liste: erster Tipp auf «Löschen» fragt nur", eid2 in ids())
            K(f"document.querySelector('#r-list .del[data-id=\"{eid2}\"]').click()"); seite.wait_for_timeout(400)
            pruefe(f"{name}: Liste: zweiter Tipp löscht und leert den Planer (sonst legt «Fertig» sie neu an)", eid2 not in ids() and K("window.RTUI.state().vias.length") == 0 and K("window.RTUI.state().editId") is None)
            pruefe(f"{name}: Liste und Karte zeigen sie nicht mehr", K(f"document.querySelector('#r-list [data-id=\"{eid2}\"]') === null"))

            # Sportarten
            seite.click("#rp-sport2 [data-g=rad]")
            seite.wait_for_timeout(500)
            pruefe(f"{name}: Rad klappt auf (Rennrad, Gravel, MTB)", K("[...document.querySelectorAll('#rp-sports [data-s]')].map(b => b.dataset.s).join(',')") == "rennrad,gravel,mtb" and K("document.getElementById('rp-sports').hidden") is False)
            pruefe(f"{name}: Rad wählt zuerst Rennrad", K("window.RTUI.state().sport") == "rennrad")
            seite.click("#rp-sports [data-s=gravel]")
            seite.wait_for_timeout(500)
            pruefe(f"{name}: Gravel gewählt", K("window.RTUI.state().sport") == "gravel")
            seite.click("#rp-sport2 [data-g=skitour]"); seite.wait_for_timeout(300)
            seite.click("#rp-sport2 [data-g=rad]"); seite.wait_for_timeout(300)
            pruefe(f"{name}: Rad merkt Gravel für die Gruppe", K("window.RTUI.state().sport") == "gravel")
            seite.click("#rp-sport2 [data-g=laufen]"); seite.wait_for_timeout(300)
            pruefe(f"{name}: Laufen klappt auf (Laufen, Trail)", K("[...document.querySelectorAll('#rp-sports [data-s]')].map(b => b.dataset.s).join(',')") == "laufen,trail")
            seite.click("#rp-sports [data-s=trail]"); seite.wait_for_timeout(300)
            seite.click("#rp-sport2 [data-g=wandern]"); seite.wait_for_timeout(300)
            pruefe(f"{name}: Wandern hat keine Unterleiste", K("window.RTUI.state().sport") == "wandern" and K("document.getElementById('rp-sports').hidden") is True)
            pruefe(f"{name}: Sportart gemerkt (sport2)", K("JSON.parse(localStorage.getItem('demo.sf.rt.sport2'))") == "wandern")
            seite.screenshot(path=str(BILDER / f"{name}-8-wandern.png"))

            # Magnet aus / an
            K("window.RTUI.state().editId = null")
            tipp(0); tipp(1)
            warte_route()
            vor = len([g for g in gesendet if g == "brouter"])
            pruefe(f"{name}: Wandern routet über BRouter", vor > 0)
            pruefe(f"{name}: planer-blatt-2.0: mit Route liegt «… folgen» im ⋯-Menü, die Zeile ist weg", K("document.querySelector('#planner .rp-line').checkVisibility()") is False and K("document.getElementById('rp-magnet-m').hidden") is False and "folgen" in K("document.getElementById('rp-magnet-m').textContent"))
            seite.click("#rp-more")
            pruefe(f"{name}: planer-blatt-2.0: «… folgen» im Menü ist sichtbar und mindestens 44 px hoch", K("(() => { const b = document.getElementById('rp-magnet-m'); return b.checkVisibility() && b.getBoundingClientRect().height >= 43.5; })()"), str(K("document.getElementById('rp-magnet-m').getBoundingClientRect().height")))
            seite.screenshot(path=str(BILDER / f"{name}-8b-menue-folgen.png"))
            seite.click("#rp-magnet-m")
            seite.wait_for_timeout(600)
            pruefe(f"{name}: Magnet aus", K("document.getElementById('rp-magnet').getAttribute('aria-pressed')") == "false" and K("window.RTUI.state().manual") is True)
            pruefe(f"{name}: Schalter heisst «Gerade Linie», wenn «… folgen» aus ist (V9.41.0, wegen-folgen-1.0)", K("document.getElementById('rp-magnet').textContent.trim()") == "Gerade Linie")
            nach = len([g for g in gesendet if g == "brouter"])
            pruefe(f"{name}: Magnet aus fragt keinen Dienst", nach == vor, f"{vor} → {nach}")
            pruefe(f"{name}: von Hand gekennzeichnet, nicht als Weg", "von Hand" in K("document.getElementById('rp-status').textContent + document.getElementById('rp-mini').textContent + document.getElementById('rp-sub').textContent"))
            pruefe(f"{name}: Magnet aus ist nicht bleibend", K("JSON.parse(localStorage.getItem('demo.sf.rt.consent')).routing") is True)
            pruefe(f"{name}: planer-blatt-2.0: bei «Gerade Linie» ist die Zeile mit dem Schalter wieder da", K("document.querySelector('#planner .rp-line').checkVisibility()") is True and K("document.getElementById('rp-magnet-m').hidden") is True)
            seite.click("#rp-magnet")
            seite.wait_for_timeout(600)
            pruefe(f"{name}: Magnet wieder an", K("window.RTUI.state().manual") is False)
            pruefe(f"{name}: Schalter heisst wieder «… folgen» (je Sportart)", K("document.getElementById('rp-magnet').textContent.replace('✓', '').trim()") in ("Skirouten folgen", "Wanderwegen folgen", "Wegen folgen", "Strassen folgen", "Trails folgen"))
            # V9.70.0 anstiege-im-graf-1.0: Anstiege als nummerierte Marken im Profil, einzelner Anstieg aufklappbar, keine Tabelle offen
            seite.click("#rpg-steigung"); seite.wait_for_timeout(400)
            if K("window.RTUI.state().activeAnalysisTab") != "anstiege" and K("!!document.getElementById('rpt-anstiege')"): seite.click("#rpt-anstiege"); seite.wait_for_timeout(400)
            pruefe(f"{name}: V9.70.0 Reiter «Anstiege» ist aktiv", K("window.RTUI.state().activeAnalysisTab") == "anstiege")
            nm = K("document.querySelectorAll('#rp-svg .clb').length")
            pruefe(f"{name}: V9.70.0 anstiege-im-graf-1.0: der Anstieg steht als nummerierte Marke im Profil", nm >= 1 and K("document.querySelector('#rp-svg .clb text').textContent.trim()") == "1", str(nm))
            pruefe(f"{name}: V9.70.0 die Liste aller Anstiege ist zugeklappt (nicht ausgeschrieben)", K("(document.querySelector('#rp-legend details.rp-empf') || {open: true}).open") is False and K("document.querySelectorAll('#rp-legend table:not(details table)').length") == 0)
            seite.screenshot(path=str(BILDER / f"{name}-4f-anstiege-vor.png"))
            if nm:
                K("document.querySelector('#rp-svg .clb').dispatchEvent(new PointerEvent('pointerdown', {bubbles: true, clientX: 10, clientY: 10, pointerId: 1}))"); seite.wait_for_timeout(300)
                karte = K("(document.getElementById('rp-clcard') || {}).textContent || ''")
                pruefe(f"{name}: V9.70.0 Marke antippen: Karte mit Länge, Hm und Steigung des Anstiegs", "Anstieg" in karte and "%" in karte and "Hm" in karte.replace(" ", "") or "m" in karte and "Anstieg" in karte, karte)
                pruefe(f"{name}: V9.70.0 Anstiegskarte hat «Auf der Karte zeigen»", K("!!document.querySelector('#rp-clcard [data-cz]')") is True)
                K("document.getElementById('rp-clcard').scrollIntoView({block: 'center'})"); seite.wait_for_timeout(200)
                seite.screenshot(path=str(BILDER / f"{name}-4g-anstiege-karte.png"))

            # Nur von Hand: widerruft alle drei, Magnet aus, bleibend
            seite.click("#rp-det-btn"); seite.wait_for_timeout(300)
            seite.click("#rp-d-hand"); seite.wait_for_timeout(500)
            c = K("JSON.parse(localStorage.getItem('demo.sf.rt.consent'))")
            pruefe(f"{name}: Nur von Hand widerruft alle drei", c.get("routing") is False and c.get("skirouten") is False and c.get("wetter") is False, str(c))
            pruefe(f"{name}: Nur von Hand schaltet den Magneten aus", K("window.RTUI.state().manual") is True and K("document.getElementById('rp-magnet').getAttribute('aria-pressed')") == "false")
            vor = len(gesendet)
            seite.click("#rp-sport2 [data-g=skitour]"); seite.wait_for_timeout(500)
            pruefe(f"{name}: danach bleibt der Magnet bei jeder Sportart aus", K("window.RTUI.state().manual") is True)
            pruefe(f"{name}: danach geht nichts mehr an Dienste", len(gesendet) == vor, str(gesendet[vor:]))
            laden(False)
            seite.click("#btn-plan"); seite.wait_for_timeout(400)
            pruefe(f"{name}: nach Neustart: Sportart gemerkt", K("window.RTUI.state().sport") == "skitour")
            pruefe(f"{name}: nach Neustart: Magnet bleibt aus", K("window.RTUI.state().manual") is True and K("document.getElementById('rp-consent').hidden") is True)
            # Magnet wieder an: Skitour fragt nach der Einwilligung (nicht stumm)
            seite.click("#rp-magnet"); seite.wait_for_timeout(400)
            pruefe(f"{name}: Magnet an nach «Nur von Hand» fragt wieder", K("document.getElementById('rp-consent').hidden") is False or K("window.RTUI.state().manual") is False)
            seite.screenshot(path=str(BILDER / f"{name}-9-nach-neustart.png"))
            if handy:      # V9.52.0: ✕ nur bei ganz offenem Blatt – sonst schliesst der Planen-Knopf; ganz offen schliesst ✕ weiterhin
                K("window.RTUI.setSheet('full')"); seite.wait_for_timeout(400)
                pruefe(f"{name}: ganz offenes Blatt zeigt ✕ (die Karte ist dann verdeckt)", K("getComputedStyle(document.getElementById('pl-close')).display") != "none")
                K("window.RTUI.setSheet('half')"); seite.wait_for_timeout(400)
                seite.click("#btn-plan"); seite.wait_for_timeout(300)
                pruefe(f"{name}: Planen-Knopf schliesst den Planer", K("window.RTUI.active()") is False)
                seite.click("#btn-plan"); seite.wait_for_timeout(400)
                K("window.RTUI.setSheet('full')"); seite.wait_for_timeout(400)
            seite.click("#pl-close"); seite.wait_for_timeout(300)
            pruefe(f"{name}: Planer schliesst", K("window.RTUI.active()") is False)
            pruefe(f"{name}: keine Fensterfehler im Planer (auch kein «ResizeObserver loop …»)", K("window.__fehler.length") == 0, str(K("window.__fehler")))

            # ---- V9.58.0 eigene-spuren-1.0 (O3): «Eigenen Spuren folgen» ----
            laden(True)
            seite.click("#btn-plan"); seite.wait_for_timeout(400)
            n_vor = K("__D.activities.length")
            pruefe(f"{name}: Demo-Daten für die Prüfung erreichbar", isinstance(n_vor, int) and n_vor > 10)
            seite.evaluate(SPUR_EINFUEGEN, PUNKTE[:2])
            pruefe(f"{name}: Standard: «Eigenen Spuren folgen» an (nichts gespeichert)", K("localStorage.getItem('demo.sf.rt.spuren')") is None)
            tipp(0); tipp(1); seite.wait_for_timeout(300)
            seite.click("#rp-ok"); seite.wait_for_timeout(800)                          # Erlauben (swisstopo wird in der Prüfung abgewiesen → keine Skitourenroute)
            warte_route()
            q = K("window.RTUI.route() && window.RTUI.route().quellen")
            r0 = K("window.RTUI.route() && window.RTUI.route().legs[0].props.spur")
            pruefe(f"{name}: Skitour ohne Skitourenroute folgt der eigenen Skitour", bool(q) and q["spur"] > 300 and q["ski"] == 0 and bool(r0) and r0["id"] == "t-ski", str(q) + str(r0))
            pruefe(f"{name}: Piste, Langlauf, Wanderung und Bergsteigen werden nicht genommen", bool(r0) and r0["id"] not in ("t-pi", "t-lang", "t-wan", "t-berg"))
            pruefe(f"{name}: Anschlüsse bei den Punkten sind «von Hand», der Rest «eigene Spur»", K("[...new Set(window.RTUI.route().segs.map(s => s.quelle))].sort().join()") == "hand,spur")
            pruefe(f"{name}: als nicht geprüft gekennzeichnet (Zugang)", K("window.RTUI.route().segs.every(s => s.access === 'ungeprueft')"))
            kopf_sp = K("document.getElementById('rp-mini').textContent")
            pruefe(f"{name}: Leiste sagt «eigene Spur», nicht «von Hand»", "eigene Spur" in kopf_sp and "von Hand" not in kopf_sp.replace("eigene Spur, von Hand", ""), kopf_sp)
            st_txt = K("document.getElementById('rp-status').textContent")
            pruefe(f"{name}: Hinweis nennt «aus eigener Spur» und dass eine alte Spur nichts über heute sagt", "aus eigener Spur" in st_txt and "nichts über Zugang" in st_txt, st_txt)
            K("document.getElementById('rp-det-btn').click()"); seite.wait_for_timeout(300)
            K("document.getElementById('rp-grp-set').open = true"); seite.wait_for_timeout(100)
            chip = K("(document.querySelector('#rp-vias [data-hand=\"0\"]') || {}).textContent || ''")
            pruefe(f"{name}: Abschnitts-Knopf nennt «eigene Spur vom 14.2.2026»", "eigene Spur vom 14.2.2026" in chip, chip)
            pruefe(f"{name}: Schalter unter «Mehr» zeigt «an»", K("document.getElementById('rp-sp-sw').textContent.trim()") == "Eigenen Spuren folgen: an")
            seite.screenshot(path=str(BILDER / f"{name}-10-eigene-spur.png"))
            seite.click("#rp-sp-sw"); seite.wait_for_timeout(900)
            q2 = K("window.RTUI.route() && window.RTUI.route().quellen")
            pruefe(f"{name}: Schalter aus → gerade Linie von Hand, keine eigene Spur", bool(q2) and q2["spur"] == 0 and q2["hand"] > 300 and K("localStorage.getItem('demo.sf.rt.spuren')") == "false", str(q2))
            pruefe(f"{name}: Schalter zeigt «aus»", K("document.getElementById('rp-sp-sw').textContent.trim()") == "Eigenen Spuren folgen: aus")
            seite.click("#rp-sp-sw"); seite.wait_for_timeout(900)
            q3 = K("window.RTUI.route() && window.RTUI.route().quellen")
            pruefe(f"{name}: wieder an → eigene Spur", bool(q3) and q3["spur"] > 300, str(q3))
            n_ski = K("__D.activities.filter(a => a.coords && a.coords.length > 1 && window.RSP.passt('skitour', a)).length")
            pruefe(f"{name}: Schalter nennt die Zahl passender Spuren (nur Typ Skitouren, ohne Piste und Langlauf)", f"Für Skitour gibt es {n_ski} passende" in K("document.getElementById('rp-spuren').textContent") and n_ski >= 1, K("document.getElementById('rp-spuren').textContent"))
            # Speichern: Herkunft bleibt im gespeicherten Abschnitt erhalten
            seite.click("#pl-fertig"); seite.wait_for_timeout(500)
            seite.click("#pl-save"); seite.wait_for_timeout(700)
            rec = K("(JSON.parse(localStorage.getItem('demo.sf.routes') || '[]').slice(-1)[0] || {})")
            leg0 = ((rec.get("route") or {}).get("legs") or [{}])[0]
            pruefe(f"{name}: gespeicherte Route behält «spur» je Kante und die Herkunft im Abschnitt", any(len(e) > 3 and e[3] == "spur" for e in leg0.get("ed", [])) and (leg0.get("p") or {}).get("spur", {}).get("id") == "t-ski", str(leg0.get("p")))
            seite.click("#rs-zurueck"); seite.wait_for_timeout(300)
            # Wandern: Wegnetz zuerst, eigene Spur erst, wenn der Abschnitt «von Hand» läuft
            seite.click("#rp-sport2 [data-g=wandern]"); seite.wait_for_timeout(900); warte_route()
            qw = K("window.RTUI.route() && window.RTUI.route().quellen")
            pruefe(f"{name}: Wandern: das Wegnetz geht vor (keine eigene Spur, solange es einen Weg gibt)", bool(qw) and qw["osm"] > 300 and qw["spur"] == 0, str(qw))
            n_wan = K("__D.activities.filter(a => a.coords && a.coords.length > 1 && window.RSP.passt('wandern', a)).length")
            pruefe(f"{name}: Wandern: Schalter zählt Wandern und Laufen, nicht «Bergsteigen»", f"Für Wandern gibt es {n_wan} passende" in K("document.getElementById('rp-spuren').textContent") and n_wan >= 1, K("document.getElementById('rp-spuren').textContent"))
            seite.click("#rp-vias [data-hand=\"0\"]"); seite.wait_for_timeout(900)
            qh = K("window.RTUI.route() && window.RTUI.route().quellen")
            rh = K("window.RTUI.route() && window.RTUI.route().legs[0].props.spur")
            pruefe(f"{name}: Wandern: Abschnitt «von Hand» folgt der eigenen Wanderung", bool(qh) and qh["spur"] > 300 and bool(rh) and rh["id"] == "t-wan", str(qh) + str(rh))
            chip2 = K("(document.querySelector('#rp-vias [data-hand=\"0\"]') || {}).textContent || ''")
            pruefe(f"{name}: Wandern: Knopf nennt «eigene Spur vom 2.5.2026»", "eigene Spur vom 2.5.2026" in chip2, chip2)
            pruefe(f"{name}: Info-Zeile «Eigene Spur» nennt die Version", "eigene-spuren-1.0" in K("document.getElementById('rp-src').textContent"))
            seite.click("#rp-sp-sw"); seite.wait_for_timeout(900)
            qh2 = K("window.RTUI.route() && window.RTUI.route().quellen")
            pruefe(f"{name}: Wandern: Schalter aus → wieder gerade Linie von Hand", bool(qh2) and qh2["spur"] == 0 and qh2["hand"] > 300, str(qh2))
            pruefe(f"{name}: keine Fensterfehler beim Wechsel von Skitour auf Wandern und zurück", K("window.__fehler.length") == 0, str(K("window.__fehler")))
            pruefe(f"{name}: kein waagrechtes Scrollen mit dem neuen Schalter", K("(() => { const s = document.getElementById('rp-scroll'); return s.scrollWidth <= s.clientWidth + 1; })()"))
            seite.screenshot(path=str(BILDER / f"{name}-11-eigene-spur-wandern.png"))

            # welt-suche-1.0 im Planer (Reiter «Punkte»), frische Seite, damit die Punkte der anderen Prüfungen nicht stören
            laden(True)
            seite.click("#btn-plan"); seite.wait_for_timeout(400)
            seite.click("#rp-det-btn"); seite.wait_for_timeout(300)
            v0 = K("window.RTUI.state().vias.length")
            seite.fill("#rp-q", "Beispielstadt")
            seite.wait_for_selector("#rp-qres [data-welt]", timeout=4000)
            pruefe(f"{name}: welt-suche-1.0: Planer: unter «Nichts gefunden» steht «Weltweit suchen», 44 px hoch, noch keine Anfrage an Nominatim", K("document.querySelector('#rp-qres [data-welt]').getBoundingClientRect().height >= 43.5") and len(nom_req) == 0)
            seite.click("#rp-qres [data-welt]")
            seite.wait_for_selector("#rp-qres [data-welt-ja]", timeout=2000)
            seite.click("#rp-qres [data-welt-ja]")
            seite.wait_for_selector("#rp-qres [data-w]", timeout=6000)
            pruefe(f"{name}: welt-suche-1.0: Planer: nach der Zustimmung genau eine Anfrage, Treffer «Beispielstadt (Musterland)», Quelle steht dabei", len(nom_req) == 1 and K("document.querySelector('#rp-qres [data-w]').textContent === 'Beispielstadt (Musterland)' && document.querySelector('#rp-qres .welt-quelle').textContent.includes('OpenStreetMap')"))
            seite.screenshot(path=str(BILDER / f"{name}-12-welt-planer.png"))
            seite.click("#rp-qres [data-w]"); seite.wait_for_timeout(300)
            pruefe(f"{name}: welt-suche-1.0: Planer: der Treffer wird als Punkt «Beispielstadt» gesetzt, Liste zu, Feld leer", K("window.RTUI.state().vias.length") == v0 + 1 and K("(window.RTUI.state().names || []).includes('Beispielstadt')") and K("document.getElementById('rp-qres').hidden") is True and K("document.getElementById('rp-q').value") == "")
            seite.fill("#rp-q", "Beispielstadt Zwei"); seite.wait_for_selector("#rp-qres [data-welt]", timeout=4000)
            seite.press("#rp-q", "Enter")
            seite.wait_for_selector("#rp-qres [data-w]", timeout=6000)
            pruefe(f"{name}: welt-suche-1.0: Planer: Enter ohne Schweizer Treffer sucht weltweit (mit Zustimmung), beim Tippen allein ging nichts hinaus", len(nom_req) == 2 and "q=Beispielstadt%20Zwei" in nom_req[-1])
            pruefe(f"{name}: welt-suche-1.0: Planer: kein waagrechtes Scrollen mit der Weltsuche", K("(() => { const s = document.getElementById('rp-scroll'); return s.scrollWidth <= s.clientWidth + 1; })()"))
            K("(() => { for (const k of Object.keys(localStorage)) if (k.endsWith('sf.weltsuche')) localStorage.removeItem(k); })()")
            ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if not any(x in k for x in ("net::ERR", "Failed to load resource", "ERR_FAILED", "fonts.g"))]
    for k in echte:
        fehler.append("Konsole: " + k)
    print(f"{len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("  FEHLER:", f)
    print("Bilder:", BILDER)
    sys.exit(1 if fehler else 0)


if __name__ == "__main__":
    main()
