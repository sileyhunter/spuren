/* V9.48.0 (route-speichern-1.0, Karte K5 Teil 1): «Fertig» wird «Weiter» und öffnet das Blatt «Route speichern» (Name, Start, Wetterzeile, Speichern; danach Teilen und GPX).
 * Das Modul js/route-speichern.js ist rein; die Seite (Browser) wird über den Quelltext geprüft, die Bedienung über tools/durchklick_planer.py.
 * Nur erfundene Strecken und erfundene Wetterwerte. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const RS = require("../js/route-speichern.js");
const RT = require("../js/route.js");

const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const U = Date.UTC(2026, 11, 4, 12, 0) / 1000;               // Fr 4.12.2026, 13:00 in Zürich (Winterzeit)
const SOMMER = Date.UTC(2026, 6, 15, 11, 30) / 1000;         // Mi 15.7.2026, 13:30 in Zürich (Sommerzeit)

function synth(L) {
  const n = Math.round(L / 10), lon0 = 10.0, lat0 = 10.0, coords = [];
  for (let i = 0; i <= n; i++) { const d = (i * L) / n; coords.push([lon0 + d / (111320 * Math.cos((lat0 * Math.PI) / 180)), lat0 + d * 0.2 / 110540, 400 + d / 25]); }
  const leg = { coords, edges: [{ i0: 0, i1: n, tags: { highway: "tertiary", surface: "asphalt" }, nodeTags: {} }], props: { creator: "SYNTHETISCH" } };
  return RT.buildRoute([leg], [coords[0], coords[n]], { sport: "rennrad" });
}
const feld = (d, t) => ({ temp: 4.2, regen: 0, speed: 0.3, dirFrom: 95, gust: 2 });

test("Zeitformat in Zürcher Zeit, auch im Sommer und unabhängig von der Zeitzone des Geräts", () => {
  assert.equal(RS.VERSION, "route-speichern-1.0");
  assert.equal(RS.uhr(U), "13:00"); assert.equal(RS.startChip(U), "Fr 13:00"); assert.equal(RS.startLang(U), "Fr 4.12. 13:00");
  assert.equal(RS.inputWert(U), "2026-12-04T13:00"); assert.equal(RS.standText(U), "4.12. 13:00");
  assert.equal(RS.uhr(SOMMER), "13:30"); assert.equal(RS.startChip(SOMMER), "Mi 13:30"); assert.equal(RS.inputWert(SOMMER), "2026-07-15T13:30");
  assert.equal(RS.zuerich("x"), null); assert.equal(RS.uhr(NaN), "");
});

test("Windrichtung: acht Sektoren, woher der Wind kommt", () => {
  assert.deepEqual([0, 45, 95, 180, 225, 270, 315, 359, 360, -45].map(RS.richtung), ["N", "NO", "O", "S", "SW", "W", "NW", "N", "N", "NW"]);
  assert.equal(RS.richtung(null), null); assert.equal(RS.richtung(undefined), null);
});

test("Start prüfen: vergangen, zu weit voraus (Prognose nur 15 Tage), sonst in Ordnung; gespeicherter Start nur, wenn er noch nicht vorbei ist", () => {
  assert.equal(RS.PROGNOSE_TAGE, 15);
  assert.equal(RS.startProbleme(U + 16 * 86400, U), "zuweit"); assert.equal(RS.startProbleme(U + 15 * 86400, U), null);
  assert.equal(RS.startProbleme(U - 2 * 3600, U), "vergangen"); assert.equal(RS.startProbleme(U - 1800, U), null); assert.equal(RS.startProbleme(U, U), null);
  assert.equal(RS.startFuerGeladene(U + 3600, U, 999), U + 3600); assert.equal(RS.startFuerGeladene(U - 3600, U, 999), 999);
  assert.equal(RS.startFuerGeladene(undefined, U, 999), 999); assert.equal(RS.startFuerGeladene("x", U, 999), 999);
});

test("Wetterpunkte: zehn Stellen von km 0 bis zum Ziel, Zeit je Stelle, fehlende Werte bleiben null", () => {
  const p = RS.wetterPunkte({ L: 9000, zeitAn: (d) => U + d / 3, feld, kursAn: () => 10 });
  assert.equal(p.length, 10); assert.equal(p[0].km, 0); assert.equal(p[9].km, 9); assert.equal(p[0].t, U); assert.equal(p[9].t, U + 3000);
  assert.deepEqual(p[0], { km: 0, t: U, temp: 4, regen: 0, wind: 1, boe: 7, richtung: "O", uv: null, sonne: null });
  const luecke = RS.wetterPunkte({ L: 5000, n: 3, zeitAn: (d) => U + d, feld: () => ({ temp: null, regen: undefined, speed: null, dirFrom: null, gust: null }) });
  assert.deepEqual(luecke[0], { km: 0, t: U, temp: null, regen: null, wind: null, boe: null, richtung: null, uv: null, sonne: null }, "nie 0 raten");
  assert.deepEqual(RS.wetterPunkte({ L: 5000, zeitAn: (d) => U + d, feld: () => null }), [], "ohne Wetter keine Punkte");
  assert.deepEqual(RS.wetterPunkte({ L: 0, zeitAn: () => U, feld }), []); assert.deepEqual(RS.wetterPunkte(null), []);
  assert.equal(RS.wetterEintrag([], U), null); assert.equal(RS.wetterEintrag(p, undefined), null);
  assert.deepEqual(Object.keys(RS.wetterEintrag(p, U)), ["stand", "quelle", "punkte"]); assert.equal(RS.wetterEintrag(p, U).quelle, "Open-Meteo");
});

test("Wetterzeile: Temperatur, Niederschlag, Wind mit Richtung, Stand (heute nur Uhrzeit, sonst mit Tag)", () => {
  const p = RS.wetterPunkte({ L: 8200, zeitAn: (d) => U + d / 3, feld });
  const w = RS.wetterEintrag(p, U - 60 * 17);
  assert.equal(RS.wetterZeile(w, U), "4 °C · 0 mm · Wind 1 km/h O · Stand 12:43");
  assert.equal(RS.wetterZeile(w, U + 86400), "4 °C · 0 mm · Wind 1 km/h O · Stand 4.12. 12:43");
  const kalt = RS.wetterEintrag([{ km: 0, t: U, temp: -2, regen: 0.4, wind: 10, boe: 20, richtung: "NW" }, { km: 5, t: U + 900, temp: 3, regen: 1.2, wind: 20, boe: 30, richtung: "NW" }], U);
  assert.equal(RS.wetterZeile(kalt, U), "-2 bis 3 °C · 1,2 mm · Wind 15 km/h NW · Stand 13:00");
  assert.equal(RS.wetterZeile({ stand: U, punkte: [] }, U), ""); assert.equal(RS.wetterZeile(null, U), "");
  const leer = RS.wetterEintrag([{ km: 0, t: U, temp: null, regen: null, wind: null, boe: null, richtung: null }], U);
  assert.equal(RS.wetterZeile(leer, U), "Temperatur unbekannt · Niederschlag unbekannt · Wind unbekannt · Stand 13:00", "Lücken werden genannt, nie als 0 gezeigt");
});

test("Eintrag in Gespeichert › Routen: Start und Temperatur (leer, wenn nichts gespeichert ist)", () => {
  const w = RS.wetterEintrag(RS.wetterPunkte({ L: 8200, zeitAn: (d) => U + d / 3, feld }), U);
  assert.equal(RS.listeZusatz({ start: U, wetter: w }), "Fr 4.12. 13:00 · 4 °C");
  assert.equal(RS.listeZusatz({ start: U }), "Fr 4.12. 13:00"); assert.equal(RS.listeZusatz({ wetter: w }), "4 °C");
  assert.equal(RS.listeZusatz({}), ""); assert.equal(RS.listeZusatz(null), "");
  assert.equal(RS.listeZusatz({ id: "u-r1", name: "alte Route ohne Start", km: 8, coords: [] }), "", "alte Routen bleiben lesbar");
});

test("GPX-Texte: Zusammenfassung und je Wegpunkt «km · Uhrzeit · Temperatur · Wind»", () => {
  const w = RS.wetterEintrag(RS.wetterPunkte({ L: 8200, zeitAn: (d) => U + d / 3, feld }), U);
  assert.equal(RS.gpxBeschreibung(U, w), "Start Fr 4.12. 13:00; Wetter (Open-Meteo, Stand 4.12. 13:00): 4 °C, Niederschlag höchstens 0 mm je Stunde, Wind 1 km/h O");
  assert.equal(RS.gpxBeschreibung(U, null), "Start Fr 4.12. 13:00");
  assert.equal(RS.gpxWegpunkt({ km: 4.5, t: U + 360, temp: 4, regen: 0, wind: 3, richtung: "NW" }), "km 4,5 · 13:06 · 4 °C · 0 mm · Wind 3 km/h NW");
  assert.deepEqual(RS.wegpunktTexte(w.punkte, [0, 4.1, 8.2]).map((t) => t.split(" · ")[0]), ["km 0,0", "km 4,1", "km 8,2"]);
  assert.deepEqual(RS.wegpunktTexte([], [0, 1]), []);
});

test("RT.gpx: Start und Wetter nur als Text (Beschreibung, je Wegpunkt), nie eine Zeit an den Trackpunkten; ohne Wetter unverändert", () => {
  assert.equal(RT.VERSIONS.route, "route-1.2");
  const route = synth(5000);
  const ohne = RT.gpx(route, "Testrunde", ["Start", "Ziel"], null);
  assert.equal((ohne.match(/<desc>/g) || []).length, 1, "nur die Beschreibung der Datei");
  assert.equal(RT.gpx(route, "Testrunde", ["Start", "Ziel"], null, null), ohne);
  const mit = RT.gpx(route, "Testrunde", ["Start", "Ziel"], null, { desc: "Start Fr 4.12. 13:00; Wetter (Open-Meteo, Stand 4.12. 13:00): 4 °C", vias: ["km 0,0 · 13:00 · 4 °C", "km 5,0 · 13:15 & <Ziel>"] });
  assert.match(mit, /<metadata><name>Testrunde<\/name><desc>[^<]*Aufstieg; Start Fr 4\.12\. 13:00; Wetter \(Open-Meteo, Stand 4\.12\. 13:00\): 4 °C<\/desc><\/metadata>/);
  assert.match(mit, /<wpt [^>]*><name>Start<\/name><desc>km 0,0 · 13:00 · 4 °C<\/desc><\/wpt>/);
  assert.match(mit, /<name>Ziel<\/name><desc>km 5,0 · 13:15 &amp; &lt;Ziel&gt;<\/desc>/, "Sonderzeichen sind maskiert");
  assert.ok(!/<time>/.test(mit), "keine Zeit an den Trackpunkten (Garmin liest sonst eine Aktivität)");
  assert.equal((mit.match(/<trkpt /g) || []).length, route.lon.length);
});

test("Seite: «Weiter» statt «Fertig», Blatt «Route speichern» nach dem Fuss, Name und GPX-Knöpfe darin, Start und Wetter", () => {
  const ui = R("js/routen-ui.js"), sk = ui.slice(ui.indexOf("function skeleton()"), ui.indexOf("function init(ctx)"));
  assert.match(sk, /id="pl-fertig" title="[^"]*">Weiter<\/button>/);
  const blatt = sk.slice(sk.indexOf('id="rp-speichern"'));
  for (const i of ["rs-zurueck", "pl-name", "rs-start", "rs-start-hinweis", "rs-wetter", "pl-save", "rs-msg", "rp-saverow", "pl-gpx", "pl-gpx-dl", "pl-garmin", "pl-gs", "pl-gs-stand", "rp-garmin"]) assert.equal((blatt.match(new RegExp(`id="${i}"`, "g")) || []).length, 1, i);
  assert.match(blatt, /id="pl-gpx"[^>]*>Teilen<\/button>/); assert.match(blatt, /id="pl-gpx-dl"[^>]*>GPX herunterladen<\/button>/);
  assert.match(blatt, /<input type="datetime-local" id="rs-start"/);
  assert.match(ui, /\$\("pl-fertig"\)\.onclick = weiter;/); assert.match(ui, /\$\("pl-save"\)\.onclick = fertig;/);
  assert.match(ui, /function weiter\(\) \{\s*if \(ST\.vias\.length < 2\)[^}]*Setze zuerst mindestens zwei Punkte\.[^}]*\}\s*speichernAuf\(true\);/);
  assert.match(ui, /\$\("rs-zurueck"\)\.onclick = \(\) => speichernAuf\(false\);/);
  assert.match(ui, /FK\.zurichToUnix\(dd, tt\.slice\(0, 5\)\); ST\.fertig = false; effortChanged\(\); maybeWeather\(true\);/, "Startzeit ändern lädt das Wetter neu (seit V9.50.0 in startSetzen)");
  assert.match(ui, /\$\("rs-start"\)\.onchange = \(e\) => \{\s*startSetzen\(e\.target\.value\);/);
  assert.match(ui, /if \(innerWidth <= 760 && ST\.sheet === "min"\) setSheet\("half"\)/);
});

test("Seite: Speichern legt Start, Stopps und Wetter mit Stand ab; geladene Route nimmt den Start nur, wenn er nicht vorbei ist", () => {
  const ui = R("js/routen-ui.js"), sv = ui.slice(ui.indexOf("  function save() {"), ui.indexOf("  /* ---------------- V9.48.0 route-speichern-1.0"));
  assert.match(sv, /start: ST\.startUnix, pause: ST\.pause \}/); assert.match(sv, /const wx = wetterFuerRec\(\); if \(wx\) rec\.wetter = wx;/);
  assert.match(sv, /const msg = \(t\) => \(\$\("rs-msg"\)\.textContent = t\);/, "Meldungen erscheinen im Blatt (vorher im halben Blatt abgeschnitten)");
  assert.match(ui, /function wetterFuerRec\(\) \{\s*const neu = wetterEintrag\(\); if \(neu\) return neu;\s*return ST\.wetterGespeichert && ST\.fertig && ST\.startGespeichert === ST\.startUnix \? ST\.wetterGespeichert : null;/);
  assert.match(ui, /ST\.startUnix = RS\.startFuerGeladene\(rec\.start, jetztS\(\), defaultStart\(\)\); ST\.pause = rec\.pause != null \? String\(rec\.pause\) : "auto";/);
  assert.match(ui, /ST\.wetterGespeichert = rec\.wetter \|\| null; ST\.startGespeichert = isNum\(rec\.start\) \? rec\.start : null;/);
  assert.equal((ui.match(/const text = gpxText\(name\);/g) || []).length, 2, "GPX teilen/herunterladen und An Garmin senden nehmen denselben Text mit Wetter");
});

test("Wetter im Blatt: Einwilligung wie bisher (nichts ohne Zustimmung), Zeile, «Aktualisieren», Prognose nur 15 Tage, Stand der gespeicherten Route", () => {
  const ui = R("js/routen-ui.js"), fn = ui.slice(ui.indexOf("  function renderSpWx() {"), ui.indexOf("  function renderSpeichern() {"));
  assert.match(fn, /if \(!c\.wetter\) \{[^]*Wetter laden \(zustimmen\)[^]*\$\("rs-wx-ok"\)\.onclick = \(\) => \{ S\.set\("consent", Object\.assign\(consent\(\), \{ wetter: true, wetter_am: new Date\(\)\.toISOString\(\) \}\)\); maybeWeather\(true\); \};/);
  assert.match(fn, /id="rs-wx-zeile"/); assert.match(fn, /id="rs-wx-neu"/); assert.match(fn, /höchstens \$\{RS\.PROGNOSE_TAGE\} Tage im Voraus/); assert.match(fn, /Gespeichert ist:/);
  assert.equal((ui.match(/open-meteo\.com/g) || []).length, (R("js/routen-ui.js").match(/open-meteo\.com/g) || []).length);
  assert.ok(!/fetch\(|XMLHttpRequest|open-meteo|api\./.test(R("js/route-speichern.js").replace(/\/\*[^]*?\*\//, "")), "das Modul ruft nie ein Netz auf (Wetter holt nur maybeWeather nach Zustimmung)");
  assert.match(ui, /function renderWx\(\) \{\s*renderSpWx\(\);/);
});

test("Einbindung: Skript vor routen-ui.js, im Service Worker, Routenliste zeigt Start und Temperatur, CSS mit [hidden] und Griff", () => {
  const h = R("index.html");
  assert.ok(h.indexOf('<script src="js/route-speichern.js"></script>') > h.indexOf('<script src="js/planer-schlank.js"></script>') && h.indexOf('<script src="js/route-speichern.js"></script>') < h.indexOf('<script src="js/routen-ui.js"></script>'));
  assert.match(R("sw.js"), /"js\/route-speichern\.js"/); assert.match(R("sw.js"), /const CACHE = "notebook-v9(?:4(80-route-speichern|90-stand-balken|91-stundentakt|92-stand-heute)|500-stufen|501-hoehe|510-wetter-reihe|520-tagesform|530-planer-fuss|540-lauf-gang|550-spuren-kacheln|560-wochenurteil|570-ringe-tippen|580-eigene-spuren|590-alltags-puls|591-ro-warnung|600-wetter-wind|610-zone-stufe|620-stufentest|630-text-diaet|640-tests-automatisch|650-planer-ruhig|660-start-schneller|670-lange-strecken|680-teilen-netz|690-lauftest-wende|700-werte-im-graf|710-nachher-in-aktivitaet|720-abstecher-weg|730-testumfeld|740-plan-layout|750-anpassung-leise|760-wiedereinstieg|770-coach-auto|780-wetter-plan|790-zeitformat-enduco|800-roboter|810-woche-start|820-quellen-schrift|830-bib-flaeche|850-einheit-roboter|860-plan-einheit|880-heute-schalter|883-brouter-bremse|884-bremse-watchdog|890-plan-anpassung|891-saison-danach|892-skitour-anschluss|900-trainingslager|901-profilbild|902-rennen|903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-/);
  assert.match(h, /window\.RS && RS\.listeZusatz\(r\) \? " · " \+ esc\(RS\.listeZusatz\(r\)\) : ""/);
  assert.match(h, /\.rp-speichern\[hidden\] \{ display: none; \}/); assert.match(h, /\.planner\.rp\.rs-offen > \.rp-scroll, \.planner\.rp\.rs-offen > \.rp-fuss \{ visibility: hidden; \}/);
  assert.match(h, /\.rp-speichern \{ top: 44px; \}/, "auf dem Handy bleibt der Griff sichtbar");
});

test("Nichts anderes geändert: Einwilligungen, Routing-Regeln und Koordinaten-Rundung bleiben; Dokumentation führt V9.48.0", () => {
  const ui = R("js/routen-ui.js");
  assert.match(ui, /PS\.buendelOffen\(consent\(\)\)/); assert.match(ui, /RT\.openMeteoUrl\(wpts, t0, t1\)/);
  assert.match(R("CHANGELOG.md"), /V9\.48\.0/); assert.match(R("docs/offen-nach-v55.md"), /V9\.48\.0/); assert.match(R("docs/anleitung/dateien.md"), /V9\.48\.0/); assert.match(R("docs/anleitung/karte-routen.md"), /V9\.48\.0/);
  assert.match(R("CLAUDE.md"), /tests\/test_v9480\.cjs/);
});
