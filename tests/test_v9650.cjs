// Abnahmetests V9.65.0 (Silas am 6.12.2026, Video und Bilder zum Routenplaner, «du kannst alle auf einmal bauen»): planer-ruhig-1.0 –
// Pins sofort sichtbar mit Rückmeldung, kräftigere Route und mehr Windpfeile, EINE aufklappbare Gravel-Warnung mit ganzem Abschnitt auf der Karte,
// Rennrad-Profil gravel-rt-1.2, Wetter ohne Unterreiter (alles beschriftet in der Grafik), schnellere Berechnung mit Fortschritt,
// MTB = Singletrails, Pass-Hinweise und Ideen (js/paesse.js), schnellerer Start der Seite. Alle Koordinaten und Werte sind erfunden bzw. öffentliche Passorte.
// Aufruf: node --test tests/test_v9650.cjs
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const RT = require("../js/route.js");
const RPASS = require("../js/paesse.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const UI = R("js/routen-ui.js"), HTML = R("index.html");

/* ---------- 1. Pins sofort, Rückmeldung ---------- */
test("Pin steht sofort beim Tippen (renderMarkers vor der Berechnung), mit Ring und Haptik", () => {
  assert.match(UI, /renderMarkers\(\);\s*\/\/ punkt-sofort-1\.0/);
  assert.match(UI, /puls: i/, "der neue Pin bekommt die Kennung «neu»");
  assert.match(UI, /\(puls === i \? " neu" : ""\)/);
  assert.match(UI, /function haptik\(\)/);
  assert.match(UI, /checkbox/, "iOS-Haptik über das versteckte Schalter-Feld");
  assert.match(HTML, /\.rp-pin\.neu::after/);
  assert.match(HTML, /@keyframes rp-pin-ring/);
  assert.doesNotMatch(HTML, /\.rp-pin\.neu::after[^}]*\binset\s*:/, "kein CSS-inset (ältere iPhones)");
  assert.match(HTML, /prefers-reduced-motion/, "Bewegung nur, wenn nicht abgeschaltet");
});

/* ---------- 2. Route kräftiger, Windpfeile grösser und zahlreicher ---------- */
test("Windpfeile: mehr und grösser (Grundraster, Abstand, Obergrenze)", () => {
  const rt = R("js/route.js");
  assert.match(rt, /opt\.px \|\| 52\)/, "V9.70.0: lichter (vorher 40)");
  assert.match(rt, /opt\.minStep \|\| 300,/);
  assert.match(rt, /opt\.maxN \|\| 160/, "V9.70.0: höchstens 160 (vorher 220)");
  assert.equal(RT.VERSIONS.wind, "windpfeile-1.1");
});
test("Steigungsfarben der Route sind kräftiger und im Hell- und Dunkelmodus gesetzt", () => {
  const css = R("css/v6.css");
  for (const v of ["--rp-steig-m8:#00778a", "--rp-steig-m4:#00a3c4", "--rp-steig-0:#1f4fd8", "--rp-steig-4:#f08a00", "--rp-steig-8:#e04b1f", "--rp-steig-12:#a31515"]) assert.ok(css.replace(/\s+/g, "").includes(v), v);
  assert.match(css, /--rp-gravel-markierung/);
  assert.match(css, /--rp-gravel-rand/);
});

/* ---------- 3. Gravel: eine aufklappbare Warnung, ganzer Abschnitt ---------- */
test("Gravel-Warnung: ein einziges aufklappbares Feld, Abschnitt antippen markiert ihn ganz auf der Karte", () => {
  assert.match(UI, /<details class="rp-grp rp-grvbox" id="rp-g-det"/);
  assert.match(UI, /Achtung: \$\{sicher \? "Gravel-Abschnitte" : "Feldwege ohne Belagsangabe"\}/);
  assert.match(UI, /class="rp-gsec/);
  assert.match(UI, /RT\.slice\(route, a\.d0, a\.d1\)/, "ganzer Abschnitt als Linie, nicht ein Punkt");
  for (const id of ["rt-grv-dash", "rt-grv-case", "rt-grv-sel"]) assert.ok(UI.includes(`id: "${id}"`), id);
  assert.match(UI, /PLANER_QUELLEN[^\n]*"rt-grv"/);
  assert.match(UI, /function gravelBei\(d\)/, "Antippen der Route an einer Gravel-Stelle markiert den Abschnitt");
  assert.match(HTML, /\.rp-gsec\.on/);
  assert.doesNotMatch(UI, /Rest-Gravel/, "die alten Einzelhinweise sind weg");
  assert.doesNotMatch(UI, /Ein Wegpunkt liegt selbst auf Gravel/);
});
test("Gravel-Abschnitte (echte Fixture-Route, OSM-Testausschnitt): jeder Abschnitt hat Anfang und Ende, der ganze Abschnitt lässt sich als Linie herausschneiden", () => {
  const fx = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "brouter_dreieich_gravel.json"), "utf8"));
  const r = RT.buildRoute(fx.antworten.map(RT.parseBRouter), fx.punkte, { sport: fx.sport, engine: fx.engine });
  const G = RT.gravelAbschnitte(r);
  assert.ok(G.abschnitte.length >= 1, "Abschnitte gefunden");
  for (const a of G.abschnitte) {
    const linie = RT.slice(r, a.d0, a.d1);
    assert.ok(linie.length >= 2, "Abschnitt besteht aus mehreren Punkten, nicht aus einem");
    assert.ok(linie.every((c) => Array.isArray(c) && isFinite(c[0]) && isFinite(c[1])));
    const lang = RT.hav(linie[0][0], linie[0][1], linie[linie.length - 1][0], linie[linie.length - 1][1]);
    assert.ok(lang > 0 || a.len < 5, "Anfang und Ende sind verschieden");
  }
  const leer = RT.gravelAbschnitte({ L: 100, lon: [], lat: [], d: [], segs: [] });
  assert.equal(leer.abschnitte.length, 0);
});

/* ---------- 4. Rennrad-Profil: kein Kies als Asphalt ---------- */
test("BRouter-Profil «Rennrad ohne Gravel» gravel-rt-1.2 und Versionskennung", () => {
  const brf = R("brouter/rennrad-asphalt.brf");
  assert.equal(RT.VERSIONS.gravel, "gravel-rt-1.2");
  assert.match(brf, /gravel-rt-1\.2/);
  assert.match(brf, /smoothness=good/, "Glätte nur noch zählt, wenn gar kein surface-Tag da ist");
  assert.match(brf, /switch\s+highway=cycleway\s+switch isunpaved 25 cyclewaycost/);
  assert.match(brf, /switch\s+highway=unclassified\s+switch isunpaved 20 1\.1/);
});

/* ---------- 5. Wetter: keine Unterreiter, alles in der Grafik ---------- */
test("Wetter: Unterreiter, Symbolzeile und Legendentabelle sind weg, Beschriftungen stehen in der Grafik", () => {
  assert.match(UI, /aktiv\.k !== "wetter" \? `<div class="rp-subtabs"/, "Unterreiter gibt es im Wetter nicht mehr");
  assert.doesNotMatch(UI, /rp-wsym/);
  assert.doesNotMatch(HTML, /\.rp-wsym/);
  assert.doesNotMatch(HTML, /\.ovbg\.ovon/);
  assert.match(UI, /class="ovv"/, "Höchst-/Tiefstwerte als Zahl in der Kurve");
  assert.match(UI, /Rückenwind ▲/);
  assert.match(UI, /Gegenwind ▼/);
  assert.match(UI, /UV-Index \(Stärke der UV-Strahlung\)/);
  assert.match(UI, /Wind km\/h/);
  assert.match(UI, /Temperatur °C/);
  assert.match(UI, /Regen mm\/h/);
  assert.match(UI, /<details class="rp-empf">/, "«Zum Mitnehmen» aufklappbar statt ausgeschrieben");
});

/* ---------- 6. Schneller ---------- */
test("Berechnung: neue Berechnung verwirft wartende Anfragen, Fortschritt, ruhige Variante später", async () => {
  const g = RT.gate(async (x) => { await new Promise((r) => setTimeout(r, 5)); return x; }, 1);
  const a = g(1), b = g(2), c = g(3);
  const pb = assert.rejects(b, (e) => e.code === "veraltet" || /Veraltet/.test(e.message)), pc = assert.rejects(c, /Veraltet/);
  const verworfen = g.leere();
  assert.equal(verworfen, 2, "zwei warteten noch, sie werden verworfen");
  assert.equal(await a, 1);
  await pb; await pc;
  assert.match(UI, /async function ruhigNachrechnen/);
  assert.match(UI, /BF\.leere\(\)/);
  assert.doesNotMatch(UI, /direkteste, velofreundliche und ruhigste Variante/);
  assert.match(UI, /fort\b/);
});

/* ---------- 7. MTB = Singletrails ---------- */
test("MTB bevorzugt Singletrails (MTB-Profil), ohne Haken Forst- und Kieswege wie Gravel", () => {
  const e = RT.engineFor("mtb", {});
  assert.equal(e.engine, "mtb");
  assert.equal(e.params.StrictNOBicycleaccess, "1");
  assert.equal(RT.engineFor("mtb", { trail: false }).engine, "gravel");
  assert.equal(RT.VERSIONS.mtbtrail, "mtb-trail-1.0");
  assert.match(RT.SPORTS.mtb.text, /Singletrails/);
  assert.match(RT.SPORTS.mtb.text, /Gravel/);
});

/* ---------- 8. Pässe ---------- */
// erfundene, gerade Route von Chur nach Disentis über Ilanz (nur Lage der Orte grob; keine echten Trackpunkte)
function linie(a, b, n) {
  const lon = [], lat = [], d = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n; lon.push(a[0] + (b[0] - a[0]) * t); lat.push(a[1] + (b[1] - a[1]) * t);
    d.push(i ? d[i - 1] + RPASS.hav(lon[i - 1], lat[i - 1], lon[i], lat[i]) : 0);
  }
  return { lon, lat, d };
}
test("Pässe: Route durch den Albulapass im Januar: gesperrt; im Juli: kein Hinweis", () => {
  const alb = RPASS.nach("albula");
  const r = linie([alb.lon - 0.12, alb.lat - 0.05], [alb.lon + 0.12, alb.lat + 0.05], 200);
  const x = RPASS.entlang(r);
  assert.equal(x.length, 1);
  assert.equal(x[0].pass.k, "albula");
  assert.ok(x[0].abstand <= RPASS.RADIUS_M);
  const jan = RPASS.hinweise(r, 1);
  assert.equal(jan.length, 1);
  assert.equal(jan[0].stufe, "gesperrt");
  assert.match(jan[0].text, /Albulapass/);
  assert.match(jan[0].text, /üblicherweise/, "ehrlich: üblich, kein Live-Stand");
  assert.deepEqual(RPASS.hinweise(r, 7), []);
  assert.equal(RPASS.hinweis(alb, 7).stufe, null);
  assert.equal(RPASS.hinweis(alb, 6).stufe, "nahe", "Monat nach der üblichen Sperre: Schnee und Spätsperren möglich");
  assert.equal(RPASS.hinweis(alb, 11).stufe, "nahe", "Monat vor der üblichen Sperre");
});
test("Pässe: ganzjährig offene hohe Pässe zeigen im Winter einen Schneehinweis, im Sommer nichts", () => {
  const ber = RPASS.nach("bernina");
  assert.equal(ber.sperre, null);
  assert.equal(RPASS.hinweis(ber, 1).stufe, "schnee");
  assert.equal(RPASS.hinweis(ber, 8).stufe, null);
  assert.equal(RPASS.hinweis(null, 1).stufe, null);
  assert.equal(RPASS.hinweis(ber, 13).stufe, null);
});
test("Pässe: Route fern von jedem Pass bleibt ohne Hinweis, ohne Route kein Absturz", () => {
  const r = linie([8.5, 47.37], [8.6, 47.4], 30);    // Raum Zürich
  assert.deepEqual(RPASS.entlang(r), []);
  assert.deepEqual(RPASS.entlang(null), []);
  assert.deepEqual(RPASS.hinweise({ lon: [], lat: [], d: [] }, 1), []);
});
test("Pass-Ideen: Chur → Realp schlägt Oberalp vor; Luftlinie unter 25 km gibt nichts; Ziel gleich neben dem Pass zählt nicht", () => {
  const chur = [9.532, 46.849], andermatt = [8.504, 46.600];      // Chur und Realp (Ort an der Furkastrasse)
  const id = RPASS.ideen(chur, andermatt);
  assert.ok(id.length >= 1 && id.length <= 3);
  assert.ok(id.some((x) => x.pass.k === "oberalp"), id.map((x) => x.pass.k).join());
  assert.ok(id.every((x) => x.faktor <= 1.35));
  assert.deepEqual(RPASS.ideen(chur, [9.6, 46.9]), []);
  assert.ok(!RPASS.ideen(chur, [8.594, 46.634]).some((x) => x.pass.k === "oberalp"), "Oberalp liegt weniger als 8 km vom Ziel Andermatt: kein sinnvolles Zwischenziel");
  assert.deepEqual(RPASS.ideen(null, andermatt), []);
  const ohne = RPASS.ideen(chur, andermatt, { bekannt: ["oberalp"] });
  assert.ok(!ohne.some((x) => x.pass.k === "oberalp"));
});
test("Pässe: Tipp «Zwischenziel setzen» nur bei Abbruch oder Zeitüberschreitung des Servers", () => {
  assert.equal(RPASS.zuLang("Der Server hat abgebrochen: Zeitüberschreitung"), true);
  assert.equal(RPASS.zuLang("Route ist zu lang"), true);
  assert.equal(RPASS.zuLang("Kein Weg gefunden"), false);
  assert.equal(RPASS.zuLang(null), false);
});
test("Pässe: Tabelle plausibel (eindeutige Kennungen, Koordinaten in der Schweiz, Link zum TCS, keine Live-Behauptung)", () => {
  const ks = RPASS.PAESSE.map((p) => p.k);
  assert.equal(new Set(ks).size, ks.length);
  for (const p of RPASS.PAESSE) {
    assert.ok(p.lat > 45.7 && p.lat < 47.9 && p.lon > 5.9 && p.lon < 10.6, p.k);
    assert.ok(p.ele > 1000 && p.ele < 2600, p.k);
    if (p.sperre) assert.ok(p.sperre.every((m) => m >= 1 && m <= 12), p.k);
  }
  assert.match(RPASS.TCS, /^https:\/\/www\.tcs\.ch\//);
  const q = R("js/paesse.js");
  assert.match(q, /KEIN aktueller Zustand/);
});
test("Pässe in der Seite: Skript eingebunden, im Service Worker, Hinweiszeile und Ideenfeld, Zwischenziel über die Ortssuche", () => {
  assert.match(HTML, /<script src="js\/paesse\.js"><\/script>/);
  assert.match(R("sw.js"), /"js\/paesse\.js"/);
  assert.match(UI, /function passHinweise\(\)/);
  assert.match(UI, /rp-pass/);
  assert.match(UI, /id="rp-ideen"/);
  assert.match(UI, /function passZwischenziel/);
  assert.match(UI, /RPASS\.TCS/);
  assert.match(HTML, /\.rp-pass/);
  assert.match(HTML, /\.rp-ideen/);
});

/* ---------- 9. Start ---------- */
test("Start: Daten werden früh geladen und beim Server nur nachgefragt (keine 5 MB bei jedem Start)", () => {
  assert.match(HTML, /window\.SPUREN_FRUEH = fetch\("data\.enc\.json", \{ cache: "no-cache" \}\)/);
  assert.match(HTML, /\(i === 0 && window\.SPUREN_FRUEH\) \|\| fetch\("data\.enc\.json", \{ cache: "no-cache" \}\)/);
  assert.doesNotMatch(HTML, /fetch\("data\.enc\.json\?t=" \+ Date\.now\(\), \{ cache: "no-store" \}\);/, "der Datenabruf hat keinen Zeitstempel mehr, der den Zwischenspeicher aushebelt");
  assert.match(HTML, /fetch\("data\.enc\.json\?t=" \+ Date\.now\(\), \{ method: "HEAD", cache: "no-store" \}\)/, "die Prüfung auf neue Daten bleibt ein Kopfabruf ohne Daten");
  assert.match(R("demo.html"), /if \(!\/demo\\\.html\/\.test\(location\.pathname\)\) window\.SPUREN_FRUEH/, "die Demo holt nie die echten Daten");
  assert.ok(fs.existsSync(path.join(__dirname, "..", "tools", "messen_start.py")));
  assert.match(R("tools/messen_start.py"), /start-messen-1\.0/);
});

/* ---------- 10. Service Worker und Dokumentation ---------- */
test("Service Worker: neuer Cache-Name für V9.65.0", () => {
  assert.match(R("sw.js"), /const CACHE = "notebook-v9(?:6(?:50-planer-ruhig|60-start-schneller|70-lange-strecken|80-teilen-netz|90-lauftest-wende)|700-werte-im-graf|710-nachher-in-aktivitaet|720-abstecher-weg|730-testumfeld|740-plan-layout|750-anpassung-leise|760-wiedereinstieg|770-coach-auto|780-wetter-plan|790-zeitformat-enduco|800-roboter|810-woche-start|820-quellen-schrift|830-bib-flaeche|850-einheit-roboter|860-plan-einheit|880-heute-schalter|883-brouter-bremse|884-bremse-watchdog|890-plan-anpassung|891-saison-danach|892-skitour-anschluss|900-trainingslager|901-profilbild|902-rennen|903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-2026-12-(?:0[6789]|1[01234])"/);
});
test("Dokumentation: CHANGELOG, offene Punkte, Dateien, Karte und Routen, Prüfliste", () => {
  assert.match(R("CHANGELOG.md"), /## V9\.65\.0 · 06\.12\.2026/);
  assert.match(R("docs/offen-nach-v55.md"), /\*\*V9\.65\.0/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.65\.0/);
  assert.match(R("docs/anleitung/dateien.md"), /paesse\.js/);
  assert.match(R("docs/anleitung/karte-routen.md"), /V9\.65\.0/);
  assert.match(R("CLAUDE.md"), /tests\/test_v9650\.cjs/);
});
