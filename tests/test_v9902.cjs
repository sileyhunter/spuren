/* V9.90.2 rennen-1.0 (Silas 7.12.2026: «können wir ein Tool bauen, das wenn die Wettkämpfe eingegeben werden die Distanz und Höhenmeter der jeweiligen Rennen definiert werden kann und
   gegebenenfalls auch die Zielzeit – am Anfang muss entschieden werden Trailrun/Run/MTB/Rad oder Skitour oder Triathlon, anhand dessen werden die Parameter definiert, Schwimmen auch»).
   Hier: Prüfregeln, Zusammenführen mit den Rennen aus den Daten, Kennzahlen (Tempo aus der Zielzeit), Verdrahtung in der Seite. Die Bedienung prüft tools/durchklick_rennen.py im Browser;
   dieselben Regeln in Python prüft tests/test_tools.py. Alles mit erfundenen Rennen. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const V75 = require("../js/v75.js");
const R = (f) => fs.readFileSync(require("node:path").join(__dirname, "..", f), "utf8");

const tri = (o) => Object.assign({ rid: "c-2027-06-01", name: "Testathlon", short: "Test", date: "2027-06-01", prio: "A", sport: "triathlon", klasse: "halb", schwimm_m: 1900, rad_km: 90, lauf_km: 21.1 }, o);
const trail = (o) => Object.assign({ rid: "r1", name: "Testtrail", short: "Trail", date: "2027-03-17", prio: "B", sport: "trail", km: 50, hm: 3000 }, o);

test("Sportarten: Triathlon, Lauf, Trailrun, Rad, MTB, Skitour, Schwimmen – und jede hat eigene Pflichtfelder", () => {
  assert.deepEqual(V75.RENNEN.sportarten, ["triathlon", "lauf", "trail", "rad", "mtb", "ski", "schwimm"]);
  for (const s of V75.RENNEN.sportarten) assert.ok(V75.RENNEN.namen[s], s);
  assert.equal(V75.rennenPruefen(tri()), null);
  assert.equal(V75.rennenPruefen(trail()), null);
  for (const s of ["lauf", "rad", "mtb"]) assert.equal(V75.rennenPruefen(trail({ sport: s, hm: undefined })), null, s);
  assert.equal(V75.rennenPruefen({ rid: "r2", name: "Skitour", short: "Ski", date: "2027-03-01", prio: "C", sport: "ski", hm: 1200 }), null);
  assert.equal(V75.rennenPruefen({ rid: "r3", name: "Lake Swim", short: "Swim", date: "2027-08-01", prio: "C", sport: "schwimm", schwimm_m: 3800 }), null);
});

test("Prüfung: ohne Sportart, ohne Strecke, unmögliche Werte, falsche Priorität, Datum, Name → Meldung", () => {
  assert.match(V75.rennenPruefen(trail({ sport: undefined })), /Sportart/);
  assert.match(V75.rennenPruefen(trail({ sport: "golf" })), /Sportart/);
  assert.match(V75.rennenPruefen(trail({ km: undefined })), /Strecke/);
  assert.match(V75.rennenPruefen(trail({ km: 0 })), /Strecke/);
  assert.match(V75.rennenPruefen(trail({ km: 5000 })), /Strecke/);
  assert.match(V75.rennenPruefen(trail({ hm: 30000 })), /Höhenmeter/);
  assert.match(V75.rennenPruefen(trail({ hm: -1 })), /Höhenmeter/);
  assert.match(V75.rennenPruefen(trail({ prio: "D" })), /Priorität/);
  assert.match(V75.rennenPruefen(trail({ date: "2027-02-30" })), /Datum/);
  assert.match(V75.rennenPruefen(trail({ date: "morgen" })), /Datum/);
  assert.match(V75.rennenPruefen(trail({ name: "" })), /Name/);
  assert.match(V75.rennenPruefen(trail({ name: "x".repeat(61) })), /Name/);
  assert.match(V75.rennenPruefen(trail({ short: "" })), /Kurzname/);
  assert.match(V75.rennenPruefen(trail({ rid: "" })), /Kennung/);
  assert.match(V75.rennenPruefen(trail({ rid: "A B" })), /Kennung/);
  assert.match(V75.rennenPruefen(null), /kein Eintrag/);
  assert.match(V75.rennenPruefen([]), /kein Eintrag/);
  // Triathlon: alle drei Strecken nötig
  assert.match(V75.rennenPruefen(tri({ schwimm_m: undefined })), /Schwimm/);
  assert.match(V75.rennenPruefen(tri({ rad_km: undefined })), /Rad/);
  assert.match(V75.rennenPruefen(tri({ lauf_km: undefined })), /Lauf/);
  assert.match(V75.rennenPruefen(tri({ klasse: "mega" })), /Klasse/);
  // Skitour: Aufstieg nötig, Strecke freiwillig
  const ski = { rid: "r2", name: "Ski", short: "Ski", date: "2027-03-01", prio: "C", sport: "ski" };
  assert.match(V75.rennenPruefen(ski), /Aufstieg/);
  assert.match(V75.rennenPruefen(Object.assign({}, ski, { hm: 10 })), /Aufstieg/);
  assert.equal(V75.rennenPruefen(Object.assign({}, ski, { hm: 1200, km: 9 })), null);
  assert.match(V75.rennenPruefen(Object.assign({}, ski, { hm: 1200, km: 900 })), /Strecke/);
});

test("Zielzeit: ganze Sekunden zwischen 1 Minute und 7 Tagen, sonst Meldung; ohne Zielzeit gültig", () => {
  assert.equal(V75.rennenPruefen(trail({ ziel_s: 21600 })), null);
  assert.equal(V75.rennenPruefen(trail({ ziel_s: 60 })), null);
  assert.match(V75.rennenPruefen(trail({ ziel_s: 30 })), /Zielzeit/);
  assert.match(V75.rennenPruefen(trail({ ziel_s: 604801 })), /Zielzeit/);
  assert.match(V75.rennenPruefen(trail({ ziel_s: 3600.5 })), /Zielzeit/);
  assert.match(V75.rennenPruefen(trail({ ziel_s: "6h" })), /Zielzeit/);
});

test("«weg»: nur für Rennen aus den Daten (Kennung c-Datum) zulässig", () => {
  assert.equal(V75.rennenPruefen({ rid: "c-2027-06-01", weg: true }), null);
  assert.match(V75.rennenPruefen({ rid: "r1", weg: true }), /ausblenden/);
});

test("Triathlon-Klassen: Sprint 750/20/5, Olympisch 1500/40/10, Halbdistanz 1900/90/21,1, Langdistanz 3800/180/42,2", () => {
  const K = V75.RENNEN.klassen;
  assert.deepEqual([K.sprint.schwimm_m, K.sprint.rad_km, K.sprint.lauf_km], [750, 20, 5]);
  assert.deepEqual([K.olympisch.schwimm_m, K.olympisch.rad_km, K.olympisch.lauf_km], [1500, 40, 10]);
  assert.deepEqual([K.halb.schwimm_m, K.halb.rad_km, K.halb.lauf_km], [1900, 90, 21.1]);
  assert.deepEqual([K.lang.schwimm_m, K.lang.rad_km, K.lang.lauf_km], [3800, 180, 42.2]);
  for (const k of Object.values(K)) assert.equal(V75.rennenPruefen(tri({ klasse: undefined, schwimm_m: k.schwimm_m, rad_km: k.rad_km, lauf_km: k.lauf_km })), null);
});

test("Eintrag pe-rennen: Liste bis 20, jede Kennung einmal, ungültiges Rennen verwirft den ganzen Eintrag", () => {
  const ok = V75.eintrag("pe-rennen", { liste: [trail(), tri()] }, "2026-12-07T18:00:00.000Z");
  assert.equal(V75.pruefen(ok), null);
  assert.equal(V75.pruefen(V75.eintrag("pe-rennen", { liste: [] })), null);
  assert.match(V75.pruefen(V75.eintrag("pe-rennen", { liste: [trail(), trail()] })), /Kennung nur einmal/);
  assert.match(V75.pruefen(V75.eintrag("pe-rennen", { liste: [trail({ km: undefined })] })), /Strecke/);
  assert.match(V75.pruefen(V75.eintrag("pe-rennen", { liste: "x" })), /Liste/);
  const viele = Array.from({ length: 21 }, (_, i) => trail({ rid: "r" + i }));
  assert.match(V75.pruefen(V75.eintrag("pe-rennen", { liste: viele })), /höchstens 20/);
  assert.equal(V75.pruefen(V75.eintrag("pe-rennen", { liste: viele.slice(0, 20) })), null);
});

test("Zusammenführen: Rennen aus den Daten, eigene dazu, Ergänzung ersetzt die Felder, «weg» blendet aus, nach Datum sortiert", () => {
  const base = [{ name: "Halbdistanz Daten", short: "Halb", date: "2027-06-01", prio: "B" }, { name: "Lang Daten", short: "Lang", date: "2027-07-13", prio: "A" }, { name: "kaputt", short: "x", date: "kein Datum", prio: "A" }];
  assert.deepEqual(V75.rennenAlle(base, []).map((r) => r.rid), ["c-2027-06-01", "c-2027-07-13"], "Rennen ohne Datum zählt nicht");
  assert.deepEqual(V75.rennenAlle(base, []).map((r) => r.quelle), ["daten", "daten"]);
  const liste = [trail(), tri({ rid: "c-2027-06-01", name: "Halbdistanz Daten", short: "Halb", prio: "B", ziel_s: 18317 }), { rid: "c-2027-07-13", weg: true }, { rid: "r9", name: "ungültig" }];
  const alle = V75.rennenAlle(base, liste);
  assert.deepEqual(alle.map((r) => r.rid), ["r1", "c-2027-06-01"].sort((a, b) => (a === "r1" ? "2027-03-17" : "2027-06-01").localeCompare(b === "r1" ? "2027-03-17" : "2027-06-01")), "Trail (März) vor Halbdistanz (Juni); Lang ausgeblendet; ungültiger Eintrag zählt nicht");
  const h = alle.find((r) => r.rid === "c-2027-06-01");
  assert.equal(h.sport, "triathlon"); assert.equal(h.ziel_s, 18317); assert.equal(h.quelle, "seite"); assert.equal(h.prio, "B");
  assert.equal(alle.find((r) => r.rid === "r1").quelle, "seite");
  // Eingaben ändern die Daten nicht
  assert.equal(base[0].sport, undefined); assert.equal(base.length, 3);
  // ohne Basis und ohne Liste: leer, nie ein Fehler
  assert.deepEqual(V75.rennenAlle(undefined, undefined), []);
  assert.deepEqual(V75.rennenAlle(null, "x"), []);
});

test("Einstellungen: pe-rennen kommt als E.rennen an, die neuere Fassung gilt, ohne Eintrag leer", () => {
  assert.deepEqual(V75.einstellungen([], []).rennen, []);
  const a = V75.eintrag("pe-rennen", { liste: [trail()] }, "2026-12-07T10:00:00.000Z"), b = V75.eintrag("pe-rennen", { liste: [trail({ km: 60 })] }, "2026-12-07T11:00:00.000Z");
  assert.equal(V75.einstellungen([a], [b]).rennen[0].km, 60);
  assert.equal(V75.einstellungen([b], [a]).rennen[0].km, 60, "die neuere gewinnt, egal woher");
});

test("Kennzahlen: Trailrun 50 km / 3000 Hm in 6 h → 7:12 min/km und 60 Hm je km", () => {
  const K = V75.rennenKennzahlen(trail({ ziel_s: 21600 }));
  assert.equal(K.zeit, "6:00:00");
  assert.deepEqual(K.etappen, [{ sport: "lauf", text: "50 km · ↑ 3000 Hm" }]);
  assert.deepEqual(K.tempo, ["7:12 min/km", "60 Hm je km"]);
});

test("Kennzahlen: Lauf nur min/km; Rad und MTB km/h; Skitour Hm/h; Schwimmen min/100 m; Triathlon Gesamtzeit ohne erfundene Aufteilung", () => {
  assert.deepEqual(V75.rennenKennzahlen(trail({ sport: "lauf", hm: undefined, km: 42.2, ziel_s: 3 * 3600 })).tempo, ["4:16 min/km"]);
  assert.deepEqual(V75.rennenKennzahlen(trail({ sport: "rad", km: 90, hm: 1000, ziel_s: 3 * 3600 })).tempo, ["30 km/h"]);
  const mtb = V75.rennenKennzahlen(trail({ sport: "mtb", km: 60, hm: 1800, ziel_s: 4 * 3600 }));
  assert.equal(mtb.etappen[0].sport, "rad"); assert.deepEqual(mtb.tempo, ["15 km/h"]);
  assert.deepEqual(V75.rennenKennzahlen({ rid: "r2", name: "Ski", short: "Ski", date: "2027-03-01", prio: "C", sport: "ski", hm: 1200, km: 9.5, ziel_s: 3 * 3600 }).tempo, ["400 Hm/h Aufstieg"]);
  assert.equal(V75.rennenKennzahlen({ sport: "ski", hm: 1200, km: 9.5 }).etappen[0].text, "↑ 1200 Hm · 9,5 km");
  assert.deepEqual(V75.rennenKennzahlen({ sport: "schwimm", schwimm_m: 1900, ziel_s: 2400 }).tempo, ["2:06 min/100 m"]);
  const T = V75.rennenKennzahlen(tri({ rad_hm: 900, ziel_s: 18317 }));
  assert.equal(T.zeit, "5:05:17");
  assert.deepEqual(T.etappen.map((e) => e.text), ["1900 m", "90 km · ↑ 900 Hm", "21,1 km"]);
  assert.deepEqual(T.etappen.map((e) => e.sport), ["schwimm", "rad", "lauf"]);
  assert.deepEqual(T.tempo, ["Ziel 5:05:17 gesamt"], "keine erfundene Teilzeiten");
});

test("Kennzahlen: ohne Zielzeit kein Tempo, ohne Sportart (altes Rennen) nichts erfunden", () => {
  assert.deepEqual(V75.rennenKennzahlen(trail()).tempo, []);
  assert.equal(V75.rennenKennzahlen(trail()).zeit, null);
  const leer = V75.rennenKennzahlen({ name: "Altes Rennen", date: "2027-06-01" });
  assert.deepEqual(leer, { etappen: [], zeit: null, tempo: [] });
  assert.deepEqual(V75.rennenKennzahlen(null), { etappen: [], zeit: null, tempo: [] });
});

test("Verdrahtung: eine Rennliste für Kopfzeile, Zonen-Urteil, Heute-Karte, Saison, Testkalender und Plan", () => {
  const h = R("index.html");
  assert.match(h, /const alleRennen = \(\) =>/);
  assert.ok(!/RACES\.(map|filter|forEach)\(/.test(h), "kein Zugriff mehr auf die fest eingebauten Beispiele ausser über alleRennen");
  assert.ok(!/D\.config\?\.races \|\| RACES\)\.forEach/.test(h));
  assert.match(h, /races: \(\) => alleRennen\(\)/);
  assert.match(h, /rennenBasis: \(\) => \(D\.config\?\.races \|\| RACES\)/);
  assert.match(h, /zaehlerZeichnen\(\); document\.addEventListener\("meinplan", zaehlerZeichnen\)/);
  assert.ok(h.split("alleRennen()").length - 1 >= 6);
  const ui = R("js/v75-ui.js");
  assert.match(ui, /M\.rennenAlle = function/); assert.match(ui, /M\.rennenEdit = function/);
  assert.match(ui, /data-pe="rennen"/); assert.match(ui, /art === "rennen" \? rennenBlatt\(i\)/);
  assert.match(ui, /sichern\("pe-rennen", \{ liste:/);
  assert.match(ui, /const ausDaten = !!alt && \/\^c-\\d\{4\}-\\d\{2\}-\\d\{2\}\$\/\.test\(alt\.rid\)/, "Rennen aus den Daten (auch ergänzt) werden ausgeblendet, nicht gelöscht");
  assert.match(R("js/v7-ui.js"), /geh\("plan-rennen"\)/);   // seit V9.95.0 stehen Strecke und Zielzeit auf der Rennseite, die Bildkarte führt dorthin
  const pl = R("js/v6-plan.js");
  assert.match(pl, /data-rn-edit/); assert.match(pl, /data-rn-neu/); assert.match(pl, /rennenKennzahlen/);
  assert.match(R("tools/merge_daily.py"), /pe-rennen/);
});

test("Dokumentation und Zwischenspeicher: Version, Änderungsliste, offene Punkte, Anleitung", () => {
  assert.equal(V75.VERSIONS.rennen, "rennen-1.0");
  assert.match(R("CHANGELOG.md"), /V9\.90\.2/);
  assert.match(R("docs/offen-nach-v55.md"), /rennen-1\.0/);
  assert.match(R("docs/anleitung/plan.md"), /rennen-1\.0/);
  assert.match(R("docs/anleitung/dateien.md"), /rennen-1\.0|durchklick_rennen/);
  assert.match(R("CLAUDE.md"), /test_v9902/);
  assert.match(R("sw.js"), /notebook-v9(?:903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-2026-12-(?:0[789]|1[01234])/);
  assert.ok(fs.existsSync(require("node:path").join(__dirname, "..", "tools", "durchklick_rennen.py")));
});
