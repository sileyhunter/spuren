"""Durchklick-Test «Aktivität aus Datei importieren» (V9.99.94, datei-import-1.0, zeilentitel-1.0): Chrome headless gegen demo.html (iPhone-Format, erfundene Demo-Daten).

Aufruf im Repository: python3 -I tools/durchklick_datei_import.py [Ordner für Bilder]
Geprüft wird: Zeile in «Optionen für heute» (Zeilentitel 14 px / 600), Dateiwahl mit einer selbst gebauten .tcx und .fit, Vorschau mit Werten, Sportart-Chips und Name,
«Importieren» legt genau eine Eingabe «datei_aktivitaet» an, ‹ führt zurück zu den Optionen, dieselbe Datei nochmals wartet schon, eine Einheit, die es in den Daten
schon gibt, wird nicht doppelt angeboten, kaputte Dateien geben eine klare Meldung; dunkel und hell. Fehler: Exit-Code 1."""
import datetime as dt
import importlib.util
import pathlib
import socketserver
import struct
import sys
import tempfile
import threading
import zoneinfo

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BILDER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path("/tmp/durchklick_datei_import")
BILDER.mkdir(parents=True, exist_ok=True)
_spec = importlib.util.spec_from_file_location("durchklick_karte", ROOT / "tools" / "durchklick_karte.py")
_dk = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_dk)
ATTRAPPE, Still, PNG = _dk.ATTRAPPE, _dk.Still, _dk.PNG
ZRH = zoneinfo.ZoneInfo("Europe/Zurich")


def tcx_text(start_utc, sport="Biking", n=60, mit_pos=True):
    """TCX mit n Trackpunkten (30 min Gesamtzeit), erfundene Werte: Ø Puls 131, Ø Leistung 190, 20 m aufwärts."""
    def pt(i):
        t = (start_utc + dt.timedelta(seconds=i * 30)).strftime("%Y-%m-%dT%H:%M:%SZ")
        pos = "<Position><LatitudeDegrees>47.1</LatitudeDegrees><LongitudeDegrees>9.5</LongitudeDegrees></Position>" if mit_pos else ""
        alt = 600 + (i if i < 20 else 20 - (i - 20) if i < 40 else 0)
        return (f"<Trackpoint><Time>{t}</Time>{pos}<AltitudeMeters>{alt}</AltitudeMeters><DistanceMeters>{i * 300}</DistanceMeters>"
                f"<HeartRateBpm><Value>{130 + (i % 3)}</Value></HeartRateBpm><Extensions><TPX xmlns=\"http://www.garmin.com/xmlschemas/ActivityExtension/v2\"><Watts>{180 + (i % 2) * 20}</Watts></TPX></Extensions></Trackpoint>")
    iso = start_utc.strftime("%Y-%m-%dT%H:%M:%SZ")
    return (f'<?xml version="1.0"?><TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2"><Activities><Activity Sport="{sport}"><Id>{iso}</Id>'
            f'<Lap StartTime="{iso}"><TotalTimeSeconds>{n * 30}</TotalTimeSeconds><DistanceMeters>{(n - 1) * 300}</DistanceMeters><Track>{"".join(pt(i) for i in range(n))}</Track></Lap></Activity></Activities></TrainingCenterDatabase>')


def fit_bytes(start_utc, n=1300):
    """Kleine FIT-Datei (Rad, GPS): record und session, Little Endian."""
    epoch = 631065600
    t0 = int(start_utc.timestamp()) - epoch
    teile = []

    def defi(lt, num, felder):
        teile.append(bytes([0x40 | lt, 0, 0, num & 255, num >> 8, len(felder)]) + b"".join(bytes(f) for f in felder))
    defi(0, 20, [(253, 4, 0x86), (3, 1, 2), (7, 2, 0x84), (5, 4, 0x86), (78, 4, 0x86), (0, 4, 0x85), (1, 4, 0x85)])
    lat, lon = round(47 * 2 ** 31 / 180), round(9 * 2 ** 31 / 180)
    for i in range(n):
        teile.append(bytes([0]) + struct.pack("<IBHIIii", t0 + i, 140, 200, i * 500, round((600 + 20 * (i % 200) / 200 + 500) * 5), lat, lon))
    defi(1, 18, [(253, 4, 0x86), (2, 4, 0x86), (5, 1, 0), (6, 1, 0), (7, 4, 0x86), (8, 4, 0x86)])
    teile.append(bytes([1]) + struct.pack("<IIBBII", t0 + n, t0, 2, 7, (n + 30) * 1000, n * 1000))
    daten = b"".join(teile)
    return bytes([12, 0x10, 0, 0]) + struct.pack("<I", len(daten)) + b".FIT" + daten + b"\0\0"


def main():
    fehler, schritte = [], []

    def pruefe(name, ok, info=""):
        schritte.append(name)
        if not ok:
            fehler.append(f"{name} {info}".strip())

    tmp = pathlib.Path(tempfile.mkdtemp(prefix="dk_datei_"))
    srv = socketserver.TCPServer(("127.0.0.1", 0), Still)
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    konsole = []
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"], headless=True)
        ctx = br.new_context(viewport={"width": 393, "height": 852}, color_scheme="dark", service_workers="block", timezone_id="Europe/Zurich", locale="de-CH",
                             device_scale_factor=2, has_touch=True, is_mobile=True)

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

        for modus in ("dark", "light"):
            m = "Dunkel" if modus == "dark" else "Hell"
            s = ctx.new_page()
            s.emulate_media(color_scheme=modus)
            s.on("console", lambda x: konsole.append(x.text) if x.type == "error" and "ERR_FAILED" not in x.text and "Failed to load resource" not in x.text else None)
            s.on("pageerror", lambda e: konsole.append(f"Seitenfehler: {e}"))
            s.route(lambda u: not u.startswith(f"http://127.0.0.1:{port}"), fremd)
            s.goto(f"http://127.0.0.1:{port}/demo.html")
            s.wait_for_selector("#map canvas", state="attached", timeout=15000)
            s.wait_for_timeout(500)
            # eine Zeit, zu der die Demo sicher keine Einheit hat (und eine, die es gibt)
            akt = s.evaluate("() => (window.V5UI.C.D.activities || []).map((a) => ({ date: a.date, sport: a.sport, start: a.start }))")
            belegt = {(a["date"], a["sport"]) for a in akt}
            tag = dt.date(2024, 2, 4) + dt.timedelta(days=0 if modus == "dark" else 10)     # der Speicher des Browsers gilt für beide Durchläufe: anderer Tag je Ansicht
            while (tag.isoformat(), "rad") in belegt or (tag.isoformat(), "lauf") in belegt:
                tag += dt.timedelta(days=1)
            lokal = dt.datetime(tag.year, tag.month, tag.day, 5, 10, tzinfo=ZRH)
            start_utc = lokal.astimezone(dt.timezone.utc)
            tcx = tmp / f"fahrt-{modus}.tcx"
            tcx.write_text(tcx_text(start_utc), encoding="utf-8")

            def oeffne_optionen():
                s.locator('[data-v6="optionen"]').first.click()
                s.wait_for_selector('#v59-ov [data-akt="datei"]', timeout=8000)

            def datei_waehlen(pfad):
                with s.expect_file_chooser() as fc:
                    s.locator('#v59-ov [data-akt="datei"]').click()
                fc.value.set_files(str(pfad))
                s.wait_for_selector('#v59-ov[data-art="datei-import"]', timeout=8000)
                s.wait_for_timeout(250)

            oeffne_optionen()
            zeile = s.locator('#v59-ov [data-akt="datei"]')
            pruefe(f"{m}: Zeile «Aktivität aus Datei importieren» in den Optionen", zeile.count() == 1 and "Aktivität aus Datei importieren" in zeile.inner_text())
            stil = s.evaluate("() => { const b = document.querySelector('#v59-ov [data-akt=\"datei\"] b'); const c = getComputedStyle(b); return [c.fontSize, c.fontWeight]; }")
            pruefe(f"{m}: Zeilentitel 14 px / 600 (zeilentitel-1.0)", stil == ["14px", "600"], str(stil))
            s.screenshot(path=str(BILDER / f"optionen-{modus}.png"))
            datei_waehlen(tcx)
            blatt = s.locator("#v59-ov").inner_text()
            pruefe(f"{m}: Vorschau mit Titel und Dateiname", "Aktivität importieren" in blatt and tcx.name in blatt, blatt[:120])
            pruefe(f"{m}: Vorschau zeigt Datum, Start, Dauer, Puls und Leistung der Datei",
                   all(w in blatt for w in (tag.strftime("%d.%m.%Y"), "05:10 Uhr", "30:00", "131 bpm", "190 W")), blatt)
            pruefe(f"{m}: Sportart «Rad» ist erkannt (gedrückt)", s.locator('#v59-ov [data-aimp-sport="rad"]').get_attribute("aria-pressed") == "true")
            pruefe(f"{m}: Hinweis «nächstes Update» und Knopf «Importieren» frei", "nächsten Update" in blatt and s.locator("#v59-ov [data-aimp-ok]").is_enabled())
            s.screenshot(path=str(BILDER / f"vorschau-{modus}.png"))
            s.locator('#v59-ov [data-aimp-sport="lauf"]').click()
            s.wait_for_timeout(200)
            pruefe(f"{m}: Sportart wählen → «Laufen» gedrückt, Name-Vorschlag «Import · Laufen»",
                   s.locator('#v59-ov [data-aimp-sport="lauf"]').get_attribute("aria-pressed") == "true" and s.locator("#v59-ov [data-aimp-name]").get_attribute("placeholder") == "Import · Laufen")
            s.locator("#v59-ov [data-aimp-name]").fill("Testlauf")
            s.locator('#v59-ov [data-aimp-sport="rad"]').click()
            s.wait_for_timeout(200)
            pruefe(f"{m}: der eingegebene Name bleibt beim Wechsel der Sportart", s.locator("#v59-ov [data-aimp-name]").input_value() == "Testlauf")
            vorher = s.evaluate("() => window.V5UI.Inbox.data.datei_aktivitaet.length")
            s.locator('#v59-ov [data-aimp-ok]').click()
            s.wait_for_selector("#v59-ov [data-aimp-fertig]", timeout=8000)
            alle = s.evaluate("() => window.V5UI.Inbox.data.datei_aktivitaet")
            e = [x for x in alle if x["date"] == tag.isoformat()]
            pruefe(f"{m}: genau eine neue Eingabe «datei_aktivitaet» mit den richtigen Werten", len(alle) == vorher + 1 and len(e) == 1 and e[0]["sport"] == "rad" and e[0]["name"] == "Testlauf"
                   and e[0]["quelle"] == "datei" and e[0]["format"] == "tcx" and e[0]["dur"] == 1800 and e[0]["km"] == 17.7 and e[0]["hr"] == 131 and e[0]["watt"] == 190
                   and e[0]["start"] == "05:10" and e[0]["typ"] == "Rad", str(alle))
            pruefe(f"{m}: die Seite prüft den Eintrag mit denselben Regeln als gültig", s.evaluate("(d) => window.AIMP.pruefen(window.V5UI.Inbox.data.datei_aktivitaet.find((x) => x.date === d))", tag.isoformat()) is None)
            s.screenshot(path=str(BILDER / f"importiert-{modus}.png"))
            s.locator("#v59-ov .btn-zurueck").click()
            s.wait_for_selector('#v59-ov [data-akt="datei"]', timeout=8000)
            pruefe(f"{m}: ‹ führt zurück zu «Optionen für heute»", "Optionen für heute" in s.locator("#v59-ov").inner_text())
            datei_waehlen(tcx)
            pruefe(f"{m}: dieselbe Datei nochmals: «wartet schon», Knopf gesperrt", s.locator("#v59-ov [data-aimp-wartet]").count() == 1 and s.locator("#v59-ov [data-aimp-ok]").is_disabled())
            s.locator("#v59-ov .btn-zurueck").click()
            s.wait_for_selector('#v59-ov [data-akt="datei"]', timeout=8000)
            # eine Einheit, die es in den Daten schon gibt (Tag, Sportart, Start ±3 min)
            if akt:
                a0 = next((a for a in akt if a.get("start") and a["sport"] in ("rad", "lauf", "schwimm")), None)
                if a0:
                    y, mo, d = map(int, a0["date"].split("-")); hh, mi = map(int, a0["start"].split(":"))
                    sp = {"rad": "Biking", "lauf": "Running"}.get(a0["sport"], "Other")
                    du = dt.datetime(y, mo, d, hh, mi, tzinfo=ZRH).astimezone(dt.timezone.utc)
                    dup = tmp / f"doppelt-{modus}.tcx"
                    dup.write_text(tcx_text(du, sport=sp), encoding="utf-8")
                    datei_waehlen(dup)
                    pruefe(f"{m}: Einheit schon in den Daten → «nicht doppelt gezählt», Knopf gesperrt" if a0["sport"] in ("rad", "lauf") else f"{m}: Einheit mit anderer Sportart wird ohne Doppelung angeboten",
                           (s.locator("#v59-ov [data-aimp-doppelt]").count() == 1 and s.locator("#v59-ov [data-aimp-ok]").is_disabled()) if a0["sport"] in ("rad", "lauf") else True,
                           s.locator("#v59-ov").inner_text()[:300])
                    s.screenshot(path=str(BILDER / f"doppelt-{modus}.png"))
                    s.locator("#v59-ov .btn-zurueck").click()
                    s.wait_for_selector('#v59-ov [data-akt="datei"]', timeout=8000)
            # kaputte und fremde Dateien
            kaputt = tmp / f"kaputt-{modus}.tcx"
            kaputt.write_text("hallo", encoding="utf-8")
            datei_waehlen(kaputt)
            pruefe(f"{m}: kaputte .tcx → klare Meldung, kein Importknopf", "keine TCX-Datei" in s.locator("#v59-ov [role=alert]").inner_text() and s.locator("#v59-ov [data-aimp-ok]").count() == 0)
            s.locator("#v59-ov .btn-zurueck").click()
            s.wait_for_selector('#v59-ov [data-akt="datei"]', timeout=8000)
            fremd_d = tmp / f"bild-{modus}.png"
            fremd_d.write_bytes(PNG)
            datei_waehlen(fremd_d)
            pruefe(f"{m}: fremdes Format (.png) → «Nur .fit und .tcx werden gelesen»", "Nur .fit und .tcx" in s.locator("#v59-ov [role=alert]").inner_text())
            s.locator("#v59-ov .btn-zurueck").click()
            s.wait_for_selector('#v59-ov [data-akt="datei"]', timeout=8000)
            # FIT
            tag2 = tag + dt.timedelta(days=1)
            fit = tmp / f"fahrt-{modus}.fit"
            fit.write_bytes(fit_bytes(dt.datetime(tag2.year, tag2.month, tag2.day, 6, 0, tzinfo=ZRH).astimezone(dt.timezone.utc)))
            datei_waehlen(fit)
            blatt = s.locator("#v59-ov").inner_text()
            pruefe(f"{m}: .fit → Vorschau mit Dauer 21:40, Distanz 6,50 km, Puls 140, Leistung 200 W, Datum",
                   all(w in blatt for w in ("21:40", "6,50 km", "140 bpm", "200 W", tag2.strftime("%d.%m.%Y"))), blatt)
            pruefe(f"{m}: Vorschau passt in die Breite, nichts läuft über", s.evaluate("() => { const b = document.querySelector('#v59-ov .te-box, #v59-ov'); return b.scrollWidth <= b.clientWidth + 1; }"))
            h = s.evaluate("() => [...document.querySelectorAll('#v59-ov button')].filter((b) => b.offsetParent).map((b) => b.getBoundingClientRect().height)")
            pruefe(f"{m}: alle Knöpfe der Vorschau mindestens 24 px hoch", all(x >= 24 for x in h), str(h))
            s.screenshot(path=str(BILDER / f"fit-{modus}.png"))
            s.close()
        ctx.close()
        br.close()
    srv.shutdown()
    echte = [k for k in konsole if "Unexpected" not in k and "net::" not in k]
    pruefe("keine Konsolenfehler", not echte, "; ".join(echte[:5]))
    print(f"DURCHKLICK DATEI-IMPORT: {len(schritte)} Schritte, {len(fehler)} Fehler")
    for f in fehler:
        print("FEHLER:", f)
    sys.exit(1 if fehler else 0)


main()
