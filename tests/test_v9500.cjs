/* V9.50.0 (stufen-1.0, sonne-1.0): Planer in drei Stufen (Start-Chip und Wetterzeile im Fuss, Profil in fünf Gruppen, «Mehr»), Sonne, UV-Index und
 * Sonnenuntergang im Wetter (auch im GPX), Warnung bei Dunkelheit, Name und Dateiname vom Startdatum.
 * Die Rechnung ist rein (Node); die Oberfläche im Browser prüft tools/durchklick_planer.py. Nur erfundene Wetterwerte. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const RS = require("../js/route-speichern.js");
const RT = require("../js/route.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const T0 = Date.UTC(2026, 11, 8, 0, 0) / 1000;                 // Di 8.12.2026, 00:00 GMT
const AUF = T0 + 6 * 3600 + 52 * 60, UNTER = T0 + 15 * 3600 + 44 * 60;   // 07:52 und 16:44 in Zürcher Winterzeit
const PTS = [{ d: 0, lat: 47.0, lon: 9.0, ele: 600 }, { d: 20000, lat: 47.1, lon: 9.1, ele: 700 }];
function antwort(opt) {
  const o = Object.assign({ uv: (h) => (h >= 8 && h <= 15 ? 1.5 : 0), sonne: (h) => (h >= 8 && h <= 15 ? 3000 : 0), daily: true }, opt || {});
  const time = Array.from({ length: 48 }, (_, i) => T0 + i * 3600);
  const hourly = { time, temperature_2m: time.map(() => 4), precipitation: time.map(() => 0), precipitation_probability: time.map(() => 0), wind_speed_10m: time.map(() => 2), wind_direction_10m: time.map(() => 270), wind_gusts_10m: time.map(() => 5) };
  if (o.uv) hourly.uv_index = time.map((_, i) => o.uv(i % 24));
  if (o.sonne) hourly.sunshine_duration = time.map((_, i) => o.sonne(i % 24));
  const r = { latitude: 47, longitude: 9, elevation: 600, hourly };
  if (o.daily) r.daily = { time: [T0, T0 + 86400], sunrise: [AUF, AUF + 86400], sunset: [UNTER, UNTER + 86400] };
  return [r, Object.assign({}, r)];
}

test("Anfrage: UV-Index, Sonnenscheindauer und Sonnenauf-/-untergang werden mit abgefragt", () => {
  const u = RT.openMeteoUrl(PTS, T0 + 8 * 3600, T0 + 10 * 3600);
  assert.match(u, /hourly=[^&]*uv_index/); assert.match(u, /hourly=[^&]*sunshine_duration/); assert.match(u, /daily=sunrise,sunset/);
  assert.match(u, /timeformat=unixtime/); assert.match(u, /timezone=GMT/);
});

test("Feld: UV-Index und Sonne (Anteil der Stunde) je Punkt; ohne Angaben des Dienstes unbekannt (null), nie 0", () => {
  const F = RT.weatherField(PTS, antwort());
  const mittag = F(0, T0 + 11 * 3600), nacht = F(0, T0 + 2 * 3600);
  assert.equal(mittag.uvi, 1.5); assert.ok(Math.abs(mittag.sonne - 3000 / 3600) < 1e-9);
  assert.equal(nacht.uvi, 0); assert.equal(nacht.sonne, 0);
  const leer = RT.weatherField(PTS, antwort({ uv: null, sonne: null, daily: false }))(0, T0 + 11 * 3600);
  assert.equal(leer.uvi, null); assert.equal(leer.sonne, null, "fehlt der Wert, ist er unbekannt und nicht 0");
  assert.equal(RT.weatherField(PTS, antwort({ uv: null, sonne: null, daily: false })).sonnenTag(T0 + 11 * 3600), null);
  const gross = RT.weatherField(PTS, antwort({ sonne: () => 99999 }))(0, T0 + 11 * 3600);
  assert.equal(gross.sonne, 1, "mehr als eine Stunde pro Stunde gibt es nicht");
});

test("Sonnentag: Auf- und Untergang des Tages am Start, Sonnenstunden des Tages; weit entfernte Tage geben nichts", () => {
  const F = RT.weatherField(PTS, antwort());
  const s = F.sonnenTag(T0 + 9 * 3600);
  assert.equal(s.auf, AUF); assert.equal(s.unter, UNTER);
  assert.ok(Math.abs(s.stunden - 24000 / 3600) < 0.01, "acht Stunden zu je 3000 s Sonnenschein = 6,7 h, gezählt zwischen Aufgang und Untergang (+1 h) – war " + s.stunden);
  const t2 = F.sonnenTag(T0 + 86400 + 9 * 3600); assert.equal(t2.auf, AUF + 86400);
  assert.equal(F.sonnenTag(T0 + 20 * 86400), null); assert.equal(F.sonnenTag(NaN), null);
});

test("Wetterpunkte tragen UV und Sonne; der Eintrag trägt Sonnenzeiten nur, wenn sie geliefert wurden", () => {
  const F = RT.weatherField(PTS, antwort());
  const punkte = RS.wetterPunkte({ L: 20000, feld: F, zeitAn: (d) => T0 + 11 * 3600 + d / 5 });
  assert.ok(punkte.length >= 2); assert.equal(punkte[0].uv, 1.5); assert.ok(punkte[0].sonne > 0.8 && punkte[0].sonne < 0.84);
  const e = RS.wetterEintrag(punkte, T0, F.sonnenTag(T0 + 11 * 3600));
  assert.deepEqual(Object.keys(e.sonne).sort(), ["auf", "stunden", "unter"]); assert.equal(e.sonne.auf, AUF);
  assert.equal(RS.wetterEintrag(punkte, T0, null).sonne, undefined);
  assert.equal(RS.wetterEintrag(punkte, T0, { auf: 1, unter: null }).sonne, undefined, "halbe Angaben werden nicht gespeichert");
  const ohne = RS.wetterPunkte({ L: 20000, feld: RT.weatherField(PTS, antwort({ uv: null, sonne: null, daily: false })), zeitAn: (d) => T0 + 11 * 3600 + d / 5 });
  assert.equal(ohne[0].uv, null); assert.equal(ohne[0].sonne, null);
});

test("Wetterzeile: UV und Sonne stehen dabei, wenn geliefert; sonst bleibt die Zeile wie in V9.48.0", () => {
  const F = RT.weatherField(PTS, antwort());
  const p = RS.wetterPunkte({ L: 20000, feld: F, zeitAn: (d) => T0 + 11 * 3600 + d / 5 });
  const w = RS.wetterEintrag(p, T0 + 8 * 3600, F.sonnenTag(T0 + 11 * 3600));
  assert.match(RS.wetterZeile(w, T0 + 8 * 3600), /^4 °C · 0 mm · Wind 7 km\/h W · /);
  assert.match(RS.wetterZeile(w, T0 + 8 * 3600), /UV 1,5/); assert.match(RS.wetterZeile(w, T0 + 8 * 3600), /Sonne 6,7 h/); assert.match(RS.wetterZeile(w, T0 + 8 * 3600), /Stand 0?\d{1,2}:\d{2}$/);
  assert.doesNotMatch(RS.wetterKurz(w), /Stand/, "die Kurzfassung für die Hauptleiste hat keinen Stand");
  assert.match(RS.wetterKurz(w), /UV 1,5 · Sonne 6,7 h$/);
  const o = RS.wetterEintrag(RS.wetterPunkte({ L: 20000, feld: RT.weatherField(PTS, antwort({ uv: null, sonne: null, daily: false })), zeitAn: (d) => T0 + 11 * 3600 + d / 5 }), T0 + 8 * 3600, null);
  assert.doesNotMatch(RS.wetterZeile(o, T0 + 8 * 3600), /UV|Sonne/); assert.doesNotMatch(RS.wetterKurz(o), /UV|Sonne/);
  assert.equal(RS.wetterKurz(null), ""); assert.equal(RS.wetterKurz({ punkte: [] }), "");
});

test("UV-Anzeige: unter 3 mit einer Nachkommastelle, ab 3 ganz", () => {
  const mk = (uv) => ({ stand: T0, punkte: [{ km: 0, t: T0, temp: 4, regen: 0, wind: 2, boe: 3, richtung: "W", uv, sonne: 1 }] });
  assert.match(RS.wetterKurz(mk(0)), /UV 0,0/); assert.match(RS.wetterKurz(mk(2.9)), /UV 2,9/); assert.match(RS.wetterKurz(mk(3.4)), /UV 3(?!,)/);
  assert.match(RS.wetterKurz(mk(7.6)), /UV 8/);
});

test("Dunkelheit: Warnung bei Start vor Sonnenaufgang und Ankunft nach Sonnenuntergang (Zürcher Zeit), sonst leer", () => {
  const w = { sonne: { auf: AUF, unter: UNTER } };
  assert.equal(RS.dunkelWarnung(w, AUF + 3600, UNTER - 3600), "");
  assert.equal(RS.dunkelWarnung(w, AUF - 1800, UNTER - 3600), "Start vor Sonnenaufgang (07:52)");
  assert.equal(RS.dunkelWarnung(w, AUF + 3600, UNTER + 1800), "Ankunft 17:14 nach Sonnenuntergang (16:44)");
  assert.equal(RS.dunkelWarnung(w, AUF - 1800, UNTER + 1800), "Start vor Sonnenaufgang (07:52) · Ankunft 17:14 nach Sonnenuntergang (16:44)");
  assert.equal(RS.dunkelWarnung(w, AUF, UNTER), "", "genau zur Sekunde zählt nicht als dunkel");
  assert.equal(RS.dunkelWarnung({}, AUF - 1, UNTER + 1), ""); assert.equal(RS.dunkelWarnung(null, 1, 2), "");
  assert.equal(RS.dunkelWarnung({ sonne: { auf: AUF, unter: null } }, AUF - 1, UNTER + 1), "");
  assert.equal(RS.dunkelWarnung(w, null, null), "", "ohne Zeiten keine Warnung");
  assert.equal(RS.sonnenZeiten(w), "Sonne 07:52–16:44"); assert.equal(RS.sonnenZeiten({}), ""); assert.equal(RS.sonnenZeiten(null), "");
});

test("Name vom Startdatum: Zürcher Datum, auch kurz nach Mitternacht und im Sommer", () => {
  assert.equal(RS.isoDatum(T0 + 9 * 3600), "2026-12-08");
  assert.equal(RS.isoDatum(Date.UTC(2026, 11, 7, 23, 30) / 1000), "2026-12-08", "23:30 GMT ist in Zürich schon der nächste Tag");
  assert.equal(RS.isoDatum(Date.UTC(2026, 6, 14, 22, 30) / 1000), "2026-07-15", "Sommerzeit");
  assert.equal(RS.isoDatum(NaN), ""); assert.equal(RS.isoDatum(null), "");
});

test("GPX-Beschreibung: UV, Sonnenstunden und Sonnenzeiten stehen im Text, nie an den Trackpunkten", () => {
  const F = RT.weatherField(PTS, antwort());
  const p = RS.wetterPunkte({ L: 20000, feld: F, zeitAn: (d) => T0 + 11 * 3600 + d / 5 });
  const w = RS.wetterEintrag(p, T0, F.sonnenTag(T0 + 11 * 3600));
  const t = RS.gpxBeschreibung(T0 + 9 * 3600, w);
  assert.match(t, /UV 1,5/); assert.match(t, /Sonne 6,7 h/); assert.match(t, /Sonne 07:52–16:44/); assert.match(t, /^Start Di 8\.12\. 10:00; Wetter \(Open-Meteo/);
  const alt = RS.gpxBeschreibung(T0 + 9 * 3600, RS.wetterEintrag(p.map((x) => Object.assign({}, x, { uv: null, sonne: null })), T0, null));
  assert.doesNotMatch(alt, /UV|Sonne/, "ohne Angaben bleibt der Text wie in V9.48.0");
});

test("Seite: Start-Chip und Wetterzeile im Fuss, Mehr-Taste, Profil in Gruppen, Warnzeile, Name vom Startdatum (Quelltext)", () => {
  const ui = R("js/routen-ui.js"), html = R("index.html");
  for (const id of ["rp-wxz", "rp-startchip", "rp-start2", "rp-wxz-t", "rp-wxz-dunkel", "rp-subtabs", "rp-det-btn"]) assert.ok(ui.includes(`id="${id}"`) || html.includes(`.${id}`) || html.includes(`#${id}`), id + " fehlt");
  assert.match(ui, /function startSetzen\(/); assert.match(ui, /function renderWxz\(/); assert.match(ui, /function endeUnix\(/);
  assert.match(ui, /\$\("rp-start2"\)\.onchange = \(e\) => startSetzen\(e\.target\.value\)/, "der Chip setzt den Start genau wie das Feld im Blatt");
  assert.match(ui, /RS\.dunkelWarnung\(/); assert.match(ui, /RS\.wetterKurz\(/);
  assert.match(ui, /GRUPPEN/); assert.match(ui, /RS\.isoDatum\(ST\.startUnix\)/, "Name und Dateiname vom Startdatum");
  assert.ok(html.indexOf("stufen-1.0") > 0);
  assert.doesNotMatch(html, /\binset\s*:/, "kein CSS «inset» (Safari vor 14.1)");
  assert.match(html, /\.rp-startchip input\s*\{[^}]*font-size:\s*16px/, "16 px: Safari zoomt sonst beim Antippen");
  assert.match(html, /\.rp-startchip input\s*\{[^}]*opacity:\s*0/, "das echte Feld liegt unsichtbar über dem Chip");
});

test("Wetter nur nach Einwilligung: Start-Chip und Wetterzeile fragen den Dienst nie von selbst", () => {
  const ui = R("js/routen-ui.js");
  const a = ui.indexOf("function maybeWeather("), b = ui.indexOf("\n  function ", a + 10);
  const f = ui.slice(a, b);
  assert.match(f, /consent\(\)\.wetter/, "maybeWeather prüft die Einwilligung");
  const c = ui.indexOf("function renderWxz("), d = ui.indexOf("\n  function ", c + 10);
  assert.doesNotMatch(ui.slice(c, d), /fetch\(|openMeteoUrl/, "renderWxz zeichnet nur, es holt nichts");
});

test("Zwischenspeicher: neuer Name, keine neuen Dateien in der Schale", () => {
  const sw = R("sw.js");
  assert.match(sw, /const CACHE = "notebook-v9(?:500-stufen|501-hoehe|510-wetter-reihe|520-tagesform|530-planer-fuss|540-lauf-gang|550-spuren-kacheln|560-wochenurteil|570-ringe-tippen|580-eigene-spuren|590-alltags-puls|591-ro-warnung|600-wetter-wind|610-zone-stufe|620-stufentest|630-text-diaet|640-tests-automatisch|650-planer-ruhig|660-start-schneller|670-lange-strecken|680-teilen-netz|690-lauftest-wende|700-werte-im-graf|710-nachher-in-aktivitaet|720-abstecher-weg|730-testumfeld|740-plan-layout|750-anpassung-leise|760-wiedereinstieg|770-coach-auto|780-wetter-plan|790-zeitformat-enduco|800-roboter|810-woche-start|820-quellen-schrift|830-bib-flaeche|850-einheit-roboter|860-plan-einheit|880-heute-schalter|883-brouter-bremse|884-bremse-watchdog|890-plan-anpassung|891-saison-danach|892-skitour-anschluss|900-trainingslager|901-profilbild|902-rennen|903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-2026-12-(?:0[56789]|1[01234])"/);
  const shell = (sw.match(/const SHELL = \[([\s\S]*?)\]/) || [])[1] || "";
  for (const f of shell.split(",").map((x) => x.trim().replace(/^["']|["']$/g, "")).filter((x) => x.startsWith("./js/") || x.startsWith("js/"))) assert.ok(fs.existsSync(path.join(__dirname, "..", f.replace(/^\.\//, ""))), f + " fehlt");
});
