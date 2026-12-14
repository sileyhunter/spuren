// Abnahmetests V9.64.0 (Silas 6.12.2026: «die tests dürfen automatisch weiter gehen»): tests-automatisch-1.0 – Rad-Stufentest nach Garmin und Zwift, Lauf-Stufentest nach Garmin,
// dazu der Hinweis «Morgenwerte von heute fehlen noch» auf der Heute-Karte (Test in tests/test_v9461.cjs). Alle Werte der Prüfungen sind erfunden.
// Aufruf: node --test tests/test_v9640.cjs
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const V64 = require("../js/v64.js");
const V66 = require("../js/v66.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const SK = {   // erfundenes Zonenprofil
  rad_w: [{ z: "Z1", von: null, bis: 150 }, { z: "Z2", von: 150, bis: 200 }, { z: "Z3", von: 200, bis: 240 }, { z: "Z4", von: 240, bis: 260 }, { z: "Z5", von: 260, bis: null }],
  lauf_pace: [{ z: "Z1", von: 420, bis: 380 }, { z: "Z2", von: 380, bis: 340 }, { z: "Z3", von: 340, bis: 310 }, { z: "Z4", von: 310, bis: 290 }, { z: "Z5", von: 290, bis: 250 }],
};
const rad = () => V66.einheit({ uid: "tr1", vorlage: "test_rad", dauer: 90, quelle: "eigen" });
const lauf = () => V66.einheit({ uid: "tl1", vorlage: "test_lauf", dauer: 70, quelle: "eigen" });
const py = (code, eingabe) => spawnSync("python3", ["-I", "-c", `import sys, json; sys.path.insert(0, ${JSON.stringify(path.join(__dirname, "..", "tools"))}); import garmin_senden as g\nW = json.load(sys.stdin)\n${code}`],
  { input: JSON.stringify(eingabe), encoding: "utf8" });

test("Sperre: Rad- und Lauf-Stufentest gehen wie jede Einheit, Tests ohne Stufen (CSS-Test beim Schwimmen) bleiben bei den Test-Workouts", () => {
  assert.equal(V66.garminGrund(rad()), null);
  assert.equal(V66.garminGrund(lauf()), null);
  assert.match(V66.garminGrund(V66.einheit({ uid: "c", vorlage: "test_css", dauer: 45, quelle: "eigen" })), /Test-Workouts/);
  assert.equal(V66.VERSIONS.tests, "tests-automatisch-1.0");
});

test("Garmin Rad: 16 Schritte – Einfahren 120 und 140 W, 13 Stufen 160 bis 400 W à 5 min mit ±2 W, Ausfahren ohne Ziel", () => {
  const g = V66.garminWorkout(rad(), SK, { date: "2026-12-12", uid: "tr1" });
  assert.ok(!g.fehler, g.fehler);
  const st = g.workout.workoutSegments[0].workoutSteps;
  assert.equal(st.length, 16); assert.equal(g.schritte, 16);
  assert.equal(g.workout.workoutName, "Stufentest"); assert.equal(g.workout.sportType.sportTypeKey, "cycling");
  assert.deepEqual(st.slice(0, 2).map((x) => [x.stepType.stepTypeKey, x.endConditionValue, x.targetValueOne, x.targetValueTwo]), [["warmup", 600, 118, 122], ["warmup", 300, 138, 142]]);
  const stufen = st.slice(2, 15);
  assert.deepEqual(stufen.map((x) => x.targetValueOne + 2), Array.from({ length: 13 }, (_, i) => 160 + 20 * i));
  assert.ok(stufen.every((x) => x.stepType.stepTypeKey === "interval" && x.endCondition.conditionTypeKey === "time" && x.endConditionValue === 300 && x.targetType.workoutTargetTypeKey === "power.between" && x.targetValueTwo - x.targetValueOne === 4));
  assert.equal(st[15].stepType.stepTypeKey, "cooldown"); assert.equal(st[15].endConditionValue, 600); assert.equal(st[15].targetType.workoutTargetTypeKey, "no.target");
  assert.ok(st.every((x, i) => x.stepOrder === i + 1 && x.description.length > 0 && x.description.length <= 100));
  assert.match(st[2].description, /^160 W · Stufe 1/);
  assert.match(g.workout.description, /\[IN tr1 [0-9a-f]{16}\]$/); assert.ok(g.workout.description.length <= 460);
});

test("Garmin Lauf (seit V9.69.0 mit Wende): 25 Schritte – Einlaufen, 8 Stufen ab 10,3 km/h (+1) je in zwei Hälften zu 2:15 mit Tempobereich, 7 Pausen mit Tastenende, Auslaufen", () => {
  const g = V66.garminWorkout(lauf(), SK, { date: "2026-12-12", uid: "tl1" });
  assert.ok(!g.fehler, g.fehler);
  const st = g.workout.workoutSegments[0].workoutSteps;
  assert.equal(st.length, 25); assert.equal(g.workout.sportType.sportTypeKey, "running");
  assert.equal(st[0].stepType.stepTypeKey, "warmup"); assert.equal(st[0].endConditionValue, 600); assert.equal(st[0].targetType.workoutTargetTypeKey, "no.target");
  const stufen = st.filter((x) => x.stepType.stepTypeKey === "interval"), pausen = st.filter((x) => x.stepType.stepTypeKey === "recovery");
  assert.equal(stufen.length, 16); assert.equal(pausen.length, 7);
  stufen.forEach((x, i) => {
    const v = (10.3 + Math.floor(i / 2)) / 3.6;
    assert.equal(x.endConditionValue, 135, "Hälfte 2:15"); assert.equal(x.targetType.workoutTargetTypeKey, "pace.zone");
    assert.ok(Math.abs((x.targetValueOne + x.targetValueTwo) / 2 - v) < 0.002, `Stufe ${Math.floor(i / 2) + 1}`); assert.ok(Math.abs(x.targetValueTwo - x.targetValueOne - 0.12) < 0.002);
  });
  assert.match(stufen[0].description, /erste Hälfte, dann wenden/); assert.match(stufen[1].description, /zweite Hälfte, zurück/);
  pausen.forEach((x) => { assert.deepEqual(x.endCondition, { conditionTypeId: 1, conditionTypeKey: "lap.button" }); assert.ok(!("endConditionValue" in x)); assert.equal(x.targetType.workoutTargetTypeKey, "no.target"); });
  assert.deepEqual(st.map((x) => x.stepType.stepTypeKey).slice(1, 7), ["interval", "interval", "recovery", "interval", "interval", "recovery"], "Stufe (2 Hälften), Pause, Stufe, Pause");
  assert.equal(st[24].stepType.stepTypeKey, "cooldown"); assert.equal(st[23].stepType.stepTypeKey, "interval", "nach der letzten Stufe keine Pause");
  assert.ok(st.every((x, i) => x.stepOrder === i + 1 && x.description.length > 0 && x.description.length <= 100));
  assert.equal(stufen.reduce((a, x) => a + x.endConditionValue, 0), 8 * 270, "Dauer der Stufen wie vorher");
});

test("Die Prüfung vor dem Hochladen (tools/garmin_senden.py) nimmt beide Tests an und lehnt Tasten-Pausen am falschen Ort ab", () => {
  const G = [rad(), lauf()].map((e) => V66.garminWorkout(e, SK, { date: "2026-12-12", uid: e.uid }).workout);
  for (const w of G) {
    const r = py("print(json.dumps(g.workout_pruefen(W)))", w);
    assert.equal(r.status, 0, r.stderr); assert.equal(JSON.parse(r.stdout), null, "gültig: " + r.stdout);
  }
  const bad = (w, f) => { const c = JSON.parse(JSON.stringify(w)); f(c.workoutSegments[0].workoutSteps); return JSON.parse(py("print(json.dumps(g.workout_pruefen(W)))", c).stdout); };
  assert.ok(bad(G[0], (s) => { s[3].endCondition = { conditionTypeId: 1, conditionTypeKey: "lap.button" }; delete s[3].endConditionValue; }), "Rad: Taste nicht erlaubt");
  assert.ok(bad(G[1], (s) => { s[3].endConditionValue = 90; }), "Lauf: Taste mit Dauer nicht erlaubt");
  assert.ok(bad(G[1], (s) => { s[1].endCondition = { conditionTypeId: 1, conditionTypeKey: "lap.button" }; delete s[1].endConditionValue; }), "Lauf: Taste in einer Stufe (interval) nicht erlaubt");
  assert.ok(bad(G[1], (s) => { s[3].targetType = { workoutTargetTypeId: 6, workoutTargetTypeKey: "pace.zone" }; s[3].targetValueOne = 2.5; s[3].targetValueTwo = 2.7; }), "Lauf: Taste mit Ziel nicht erlaubt");
});

test("Rücklese: die Pause mit Taste gilt als gleich, auch wenn Garmin keinen Wert oder null zurückgibt; ein anderes Ende fällt auf", () => {
  const w = V66.garminWorkout(lauf(), SK, { date: "2026-12-12", uid: "tl1" }).workout;
  const ist = (f) => { const c = JSON.parse(JSON.stringify(w)); f(c.workoutSegments[0].workoutSteps); return c; };
  const rueck = (c) => JSON.parse(py("print(json.dumps(g.rueck(W['soll'], W['ist'])))", { soll: w, ist: c }).stdout);
  assert.deepEqual(rueck(ist(() => {})), []);
  assert.deepEqual(rueck(ist((s) => { s[3].endConditionValue = null; })), []);
  assert.ok(rueck(ist((s) => { s[3].endCondition = { conditionTypeId: 2, conditionTypeKey: "time" }; s[3].endConditionValue = 120; })).length > 0);
  assert.ok(rueck(ist((s) => { s[1].endConditionValue = 200; })).length > 0, "eine Stufe mit anderer Dauer fällt weiter auf");
});

test("Zwift: der Rad-Stufentest wird zum Text mit Prozent der FTP (Warmup, 13 Stufen, Cooldown); Lauf geht nicht nach Zwift", () => {
  const z = V66.zwiftEintrag(rad(), "2026-12-12", SK, { ftp: 200 });
  assert.ok(!z.fehler, z.fehler);
  const zeilen = z.eintrag.description.split("\n").filter((l) => l.startsWith("- "));
  assert.equal(z.schritte, 16); assert.equal(zeilen.length, 16);
  assert.deepEqual(zeilen.slice(0, 3), ["- 10m 60%", "- 5m 70%", "- 5m 80%"]);   // 120 W, 140 W, 160 W bei FTP 200 W
  assert.equal(zeilen[14], "- 5m 200%");                                          // 400 W
  assert.match(zeilen[15], /^- 10m \d+%$/);
  assert.match(z.eintrag.description, /^Warmup\n/); assert.match(z.eintrag.description, /\nHauptteil\n/); assert.match(z.eintrag.description, /\nCooldown\n/);
  assert.equal(z.dauer_s, 90 * 60);
  assert.match(V66.zwiftEintrag(lauf(), "2026-12-12", SK, { ftp: 200 }).fehler, /nur Rad/);
  assert.match(V66.zwiftEintrag(rad(), "2026-12-12", { rad_w: [] }, { ftp: 200 }).fehler, /Watt-Ziel|Zonenprofil/, "ohne Zonenprofil für das Ausfahren wird nichts geraten");
});

test("Auftrag: der Test steht im Auftrag des Tages wie jede Einheit (Fassung, Schritte)", () => {
  const e = rad(); e.date = "2026-12-12";
  const a = V66.garminAuftrag("2026-12-12", [e], SK, "auto", new Date("2026-12-11T23:30:00+01:00"), {});
  const txt = JSON.stringify(a);
  assert.ok(txt.includes("Stufentest"), "Name im Auftrag");
  assert.ok(!/Tests über die Test-Workouts/.test(txt), "keine Sperre mehr");
});

test("Doku, Kennungen und Cache: V9.64.0 in CHANGELOG, offen Nr. 264, garmin.md und sw.js", () => {
  assert.match(R("CHANGELOG.md"), /## V9\.64\.0 ·[^\n]*tests-automatisch-1\.0/);
  assert.match(R("docs/offen-nach-v55.md"), /264\. \*\*V9\.64\.0/);
  assert.match(R("docs/anleitung/garmin.md"), /tests-automatisch-1\.0/);
  assert.match(R("sw.js"), /const CACHE = "notebook-v9(?:6(?:40-tests-automatisch|50-planer-ruhig|60-start-schneller|70-lange-strecken|80-teilen-netz|90-lauftest-wende)|700-werte-im-graf|710-nachher-in-aktivitaet|720-abstecher-weg|730-testumfeld|740-plan-layout|750-anpassung-leise|760-wiedereinstieg|770-coach-auto|780-wetter-plan|790-zeitformat-enduco|800-roboter|810-woche-start|820-quellen-schrift|830-bib-flaeche|850-einheit-roboter|860-plan-einheit|880-heute-schalter|883-brouter-bremse|884-bremse-watchdog|890-plan-anpassung|891-saison-danach|892-skitour-anschluss|900-trainingslager|901-profilbild|902-rennen|903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-2026-12-(?:0[6789]|1[01234])"/);
});
