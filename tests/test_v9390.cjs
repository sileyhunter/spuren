/* V9.39.0 (Vorlagen aus Enduco, enduco-vorlagen-1.0): gespeicherte Schritte → Garmin-Workout (Kopie), lesbarer Aufbau, Vorlagen ohne Doppelte, Zonen – erfundene Werte */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const V65 = require("../js/v65.js");
const V66 = require("../js/v66.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const SK = {   // erfundenes Zonenprofil
  rad_w: [{ z: "Z1", von: null, bis: 160 }, { z: "Z2", von: 160, bis: 200 }, { z: "Z3", von: 200, bis: 240 }, { z: "Z4", von: 240, bis: 280 }, { z: "Z5", von: 280, bis: null }],
  lauf_pace: [{ z: "Z1", von: null, bis: 380 }, { z: "Z2", von: 380, bis: 330 }, { z: "Z3", von: 330, bis: 290 }, { z: "Z4", von: 290, bis: 270 }, { z: "Z5", von: 270, bis: null }],
  rad_hf: [{ z: "Z1", von: null, bis: 120 }, { z: "Z2", von: 120, bis: 140 }, { z: "Z3", von: 140, bis: 155 }],
};
const RAD = { titel: "Kurze Test-Intervalle", sport: "rad", steps: [
  { type: "warmup", end_condition: "time", end_condition_value: 600, target_type: "power.zone", target_value_low: 100.5, target_value_high: 180 },
  { type: "repeat", end_condition: "iterations", end_condition_value: 3, repeat_count: 3, step_count: 2, steps: [
    { type: "interval", end_condition: "time", end_condition_value: 241, target_type: "power.zone", target_value_low: 300, target_value_high: 350, secondary_target_type: "cadence", secondary_target_value_low: 90, secondary_target_value_high: 120 },
    { type: "rest", end_condition: "time", end_condition_value: 120, target_type: "power.zone", target_value_low: 100.5, target_value_high: 180 }] },
  { type: "cooldown", end_condition: "time", end_condition_value: 300, target_type: "power.zone", target_value_low: 100.5, target_value_high: 180 }] };
const LAUF = { titel: "Test-Tempo", sport: "lauf", steps: [
  { type: "warmup", end_condition: "time", end_condition_value: 300, target_type: "speed.zone", target_value_low: 1.9, target_value_high: 2.9 },
  { type: "repeat", end_condition: "iterations", end_condition_value: 1, repeat_count: 1, step_count: 2, steps: [
    { type: "interval", end_condition: "time", end_condition_value: 900, target_type: "speed.zone", target_value_low: 3.2258065, target_value_high: 3.5714286 },
    { type: "recovery", end_condition: "time", end_condition_value: 60, target_type: "heart.rate.zone", target_value_low: 110, target_value_high: 130 }] },
  { type: "cooldown", end_condition: "time", end_condition_value: 300 }] };
const SCHW = { titel: "Test-Schwimmen", sport: "schwimm", pool_m: 25, steps: [
  { type: "warmup", description: "Warm Up | Recovery | 02:34min/100m", end_condition: "distance", end_condition_value: 100, secondary_target_type: "swim.css.offset", secondary_target_value_low: 0.18, stroke_type: "free" },
  { type: "repeat", end_condition: "iterations", end_condition_value: 2, repeat_count: 2, step_count: 2, steps: [
    { type: "other", description: "½Lanes | Enten-Paddeln | Endurance | 04:44min/100m", end_condition: "distance", end_condition_value: 50, secondary_target_type: "swim.css.offset", secondary_target_value_low: 0.48, stroke_type: "breaststroke", equipment_type: "fins" },
    { type: "rest", description: "Break: 5s", end_condition: "fixed.rest", end_condition_value: 5 }] },
  { type: "rest", end_condition: "distance", end_condition_value: 50, stroke_type: "free" },
  { type: "cooldown", description: "Cool Down | Recovery", end_condition: "distance", end_condition_value: 100, stroke_type: "free", equipment_type: "pull_buoy" }] };

test("Kopie Rad: Watt als power.between, Kadenz als Nebenziel, Pause mit Ziel, Wiederholung, Kennung am Ende, eigener Text", () => {
  const r = V66.garminAusBibliothek(RAD, { date: "2027-01-05", uid: "u1" });
  assert.equal(r.fehler, undefined);
  const w = r.workout, st = w.workoutSegments[0].workoutSteps;
  assert.equal(w.workoutName, "Kurze Test-Intervalle");
  assert.match(w.description, /^Ironman Notebook · Mein Plan · 2027-01-05\. Vorlage aus der Enduco-Bibliothek/);
  assert.match(w.description, / \[IN u1 [0-9a-f]{16}\]$/);
  assert.ok(w.description.endsWith(`[IN u1 ${r.fassung}]`));
  assert.deepEqual(w.sportType, { sportTypeId: 2, sportTypeKey: "cycling" });
  assert.equal(st.length, 3); assert.deepEqual(st.map((x) => x.stepOrder), [1, 2, 5]);
  assert.deepEqual(st[0].targetType, { workoutTargetTypeId: 6, workoutTargetTypeKey: "power.between" });
  assert.deepEqual([st[0].targetValueOne, st[0].targetValueTwo], [101, 180]);        // ganze Watt
  const g = st[1]; assert.equal(g.type, "RepeatGroupDTO"); assert.equal(g.numberOfIterations, 3); assert.equal(g.endCondition.conditionTypeId, 7); assert.equal(g.smartRepeat, false);
  assert.deepEqual(g.workoutSteps.map((x) => x.stepOrder), [3, 4]);
  assert.deepEqual(g.workoutSteps[0].secondaryTargetType, { workoutTargetTypeId: 3, workoutTargetTypeKey: "cadence" });
  assert.deepEqual([g.workoutSteps[0].secondaryTargetValueOne, g.workoutSteps[0].secondaryTargetValueTwo], [90, 120]);
  assert.deepEqual(g.workoutSteps[1].stepType, { stepTypeId: 5, stepTypeKey: "rest" });
  assert.equal(st[0].stepType.stepTypeKey, "warmup"); assert.equal(st[2].stepType.stepTypeKey, "cooldown");
  assert.equal(r.schritte, 5);
  assert.equal(V66.garminAusBibliothek(RAD, { date: "2027-01-05", uid: "u1" }).fassung, r.fassung, "gleiche Eingabe = gleiche Fassung");
  assert.notEqual(V66.garminAusBibliothek(Object.assign({}, RAD, { titel: "Anders" })).fassung, r.fassung);
});

test("Kopie Lauf: speed.zone wird pace.zone (m/s), Puls in bpm, «1×» ist nur Inhalt (keine Gruppe), Schritt ohne Ziel = ohne Ziel", () => {
  const r = V66.garminAusBibliothek(LAUF, { uid: "u2" }), st = r.workout.workoutSegments[0].workoutSteps;
  assert.equal(r.fehler, undefined);
  assert.deepEqual(st.map((x) => [x.type, x.stepOrder]), [["ExecutableStepDTO", 1], ["ExecutableStepDTO", 2], ["ExecutableStepDTO", 3], ["ExecutableStepDTO", 4]]);
  assert.deepEqual(st[0].targetType, { workoutTargetTypeId: 6, workoutTargetTypeKey: "pace.zone" });
  assert.deepEqual([st[1].targetValueOne, st[1].targetValueTwo], [3.2258, 3.5714]);
  assert.deepEqual(st[2].targetType, { workoutTargetTypeId: 4, workoutTargetTypeKey: "heart.rate.zone" });
  assert.deepEqual([st[2].targetValueOne, st[2].targetValueTwo], [110, 130]);
  assert.deepEqual(st[3].targetType, { workoutTargetTypeId: 1, workoutTargetTypeKey: "no.target" }); assert.equal(st[3].targetValueOne, undefined);
  assert.equal(r.schritte, 4);
});

test("Kopie Schwimmen: Bahnlänge, Strecke mit Einheit Meter, Stil, Hilfsmittel, CSS-Abstand, Pause fixed.rest, Text des Schritts wie in Enduco", () => {
  const r = V66.garminAusBibliothek(SCHW, { uid: "u3" }), w = r.workout, st = w.workoutSegments[0].workoutSteps;
  assert.equal(r.fehler, undefined);
  assert.equal(w.poolLength, 25); assert.deepEqual(w.poolLengthUnit, { unitId: 1, unitKey: "meter", factor: 100.0 });
  assert.equal(st[0].endCondition.conditionTypeKey, "distance"); assert.deepEqual(st[0].preferredEndConditionUnit, { unitId: 1, unitKey: "meter", factor: 100.0 });
  assert.equal(st[0].description, "Warm Up | Recovery | 02:34min/100m");
  assert.deepEqual(st[0].secondaryTargetType, { workoutTargetTypeId: 17, workoutTargetTypeKey: "swim.css.offset" }); assert.equal(st[0].secondaryTargetValueOne, 0.18);
  const g = st[1]; assert.equal(g.skipLastRestStep, false);
  assert.deepEqual(g.workoutSteps[0].strokeType, { strokeTypeId: 3, strokeTypeKey: "breaststroke" });
  assert.deepEqual(g.workoutSteps[0].equipmentType, { equipmentTypeId: 1, equipmentTypeKey: "fins" });
  assert.deepEqual(g.workoutSteps[1].endCondition, { conditionTypeId: 8, conditionTypeKey: "fixed.rest" }); assert.equal(g.workoutSteps[1].strokeType, undefined);
  assert.deepEqual(st[2].stepType, { stepTypeId: 5, stepTypeKey: "rest" }); assert.equal(st[2].endConditionValue, 50);
  assert.deepEqual(st[3].equipmentType, { equipmentTypeId: 4, equipmentTypeKey: "pull_buoy" });
});

test("Kopie: ungültig oder nicht unterstützt → Fehler mit Grund, nie raten (ohne Schritte, Bahnlänge, Schrittart, Ziel, Dauer, Stil, Hilfsmittel, Wiederholung in Wiederholung)", () => {
  const f = (e) => V66.garminAusBibliothek(e, {}).fehler || null;
  assert.match(f({ sport: "rad", titel: "x", steps: [] }), /ohne gespeicherte Schritte/);
  assert.match(f({ sport: "kraft", titel: "x", steps: [{}] }), /nur Rad, Laufen und Schwimmen/);
  assert.match(f(Object.assign({}, SCHW, { pool_m: null })), /Bahnlänge/);
  assert.match(f(Object.assign({}, RAD, { steps: [{ type: "weird", end_condition: "time", end_condition_value: 60 }] })), /Schrittart/);
  assert.match(f(Object.assign({}, RAD, { steps: [{ type: "interval", end_condition: "lap.button", end_condition_value: 1 }] })), /Abschluss/);
  assert.match(f(Object.assign({}, RAD, { steps: [{ type: "interval", end_condition: "time", end_condition_value: null }] })), /ohne Dauer/);
  assert.match(f(Object.assign({}, RAD, { steps: [{ type: "interval", end_condition: "time", end_condition_value: 60, target_type: "grade.zone", target_value_low: 1, target_value_high: 2 }] })), /Ziel/);
  assert.match(f(Object.assign({}, RAD, { steps: [{ type: "interval", end_condition: "time", end_condition_value: 60, target_type: "heart.rate.zone", target_value_low: 2, target_value_high: 3 }] })), /Puls-Ziel/);
  const sw = (p) => Object.assign({}, SCHW, { steps: [Object.assign({ type: "other", end_condition: "distance", end_condition_value: 50 }, p)] });
  assert.match(f(sw({ stroke_type: "butterfly" })), /Stil/);
  assert.match(f(sw({ equipment_type: "wetsuit" })), /Hilfsmittel/);
  const wdh = (x) => ({ type: "repeat", repeat_count: 2, steps: [x] });
  assert.match(f(Object.assign({}, RAD, { steps: [wdh(wdh({ type: "interval", end_condition: "time", end_condition_value: 60 }))] })), /Wiederholung in einer Wiederholung/);
  const viele = { type: "repeat", repeat_count: 2, steps: Array.from({ length: 9 }, () => ({ type: "interval", end_condition: "time", end_condition_value: 60 })) };
  assert.match(f(Object.assign({}, RAD, { steps: [viele] })), /Wiederholung ungültig/);
  const ueber = Array.from({ length: 51 }, () => ({ type: "interval", end_condition: "time", end_condition_value: 60 }));
  assert.match(f(Object.assign({}, RAD, { steps: ueber })), /zu viele Schritte/);
});

test("Name der Kopie nach der Namenstabelle, Zonenprofil: Zone nur, wenn der ganze Bereich hineinpasst", () => {
  assert.equal(V66.garminAusBibliothek(Object.assign({}, RAD, { titel: "Lange Ausfahrt" })).workout.workoutName, "Lang");
  assert.equal(V66.zoneVon("rad", "watt", 205, 235, SK), "Z3");
  assert.equal(V66.zoneVon("rad", "watt", 200, 240, SK), "Z3");
  assert.equal(V66.zoneVon("rad", "watt", 100, 180, SK), null, "über zwei Zonen: keine Zone");
  assert.equal(V66.zoneVon("rad", "watt", 300, 350, SK), "Z5", "offene Zone nach oben");
  assert.equal(V66.zoneVon("rad", "watt", 50, 150, SK), "Z1", "offene Zone nach unten");
  assert.equal(V66.zoneVon("lauf", "tempo", 3.2, 3.4, SK), "Z3");          // 5:12–4:54 min/km
  assert.equal(V66.zoneVon("lauf", "tempo", 4.0, 4.5, SK), "Z5");
  assert.equal(V66.zoneVon("lauf", "tempo", 1.5, 2.0, SK), "Z1");
  assert.equal(V66.zoneVon("rad", "puls", 122, 138, SK), "Z2");
  assert.equal(V66.zoneVon("rad", "watt", 200, 240, null), null);
  assert.equal(V66.zoneVon("lauf", "tempo", 0, 3, SK), null);
});

test("Aufbau lesbar: Rad mit Zone, Ziel, Kadenz und Wiederholung; Summe nur aus bekannten Zeiten", () => {
  const A = V65.aufbau(RAD, { zone: (art, lo, hi) => V66.zoneVon("rad", art, lo, hi, SK) });
  assert.deepEqual(A.zeilen.map((z) => [z.ebene, z.text]), [
    [0, "10 min · Einfahren · 101–180 W"], [0, "3×"], [1, "4 min 1 sek · Belastung · Z5 · 300–350 W · Kadenz 90–120"], [1, "2 min · Erholung · 101–180 W"], [0, "5 min · Ausfahren · 101–180 W"]]);
  assert.equal(A.dauer_s, 600 + 3 * (241 + 120) + 300);
  const L = V65.aufbau(LAUF, { zone: (art, lo, hi) => V66.zoneVon("lauf", art, lo, hi, SK) });
  assert.equal(L.zeilen[0].text, "5 min · Einlaufen · 5:45–8:46/km");        // 2,9 m/s = 5:45, 1,9 m/s = 8:46 (über mehrere Zonen: keine Zone)
  assert.equal(L.zeilen[1].text, "15 min · Belastung · 4:40–5:10/km", "4:40 ist schneller als Z3: Bereich über zwei Zonen, keine Zone");
  const inZ3 = V65.aufbau({ sport: "lauf", steps: [{ type: "interval", end_condition: "time", end_condition_value: 600, target_type: "speed.zone", target_value_low: 3.1, target_value_high: 3.3 }] },
    { zone: (art, lo, hi) => V66.zoneVon("lauf", art, lo, hi, SK) });
  assert.equal(inZ3.zeilen[0].text, "10 min · Belastung · Z3 · 5:03–5:23/km");
  assert.match(L.zeilen[2].text, /^1 min · Erholung · Puls 110–130$/);
  assert.equal(L.zeilen.some((z) => z.wdh), false, "«1×» ohne Gruppenzeile");
});

test("Aufbau Schwimmen: Strecke, Übung, Bereich, Stil, Hilfsmittel, Pause; Übungen und Hilfsmittel getrennt; keine Dauer geraten", () => {
  const A = V65.aufbau(SCHW);
  assert.deepEqual(A.zeilen.map((z) => z.text), ["100 m · Warm Up · Recovery", "2×", "50 m · Enten-Paddeln · Endurance · Brust · Flossen", "Pause 5 sek", "50 m · Locker", "100 m · Cool Down · Recovery · Pull-Buoy"]);
  assert.equal(A.meter, 100 + 2 * 50 + 50 + 100); assert.equal(A.dauer_s, null);
  assert.deepEqual(A.uebungen, ["Enten-Paddeln"]); assert.deepEqual(A.hilfsmittel, ["Flossen", "Pull-Buoy"]);
});

test("Dauer kurz (zeitformat-2.0): Sekunden, Minuten, Minuten mit Sekunden, Stunden mit Minuten – genau wie enduco", () => {
  assert.deepEqual([45, 120, 437, 3600, 5400, 7200, 7500].map(V65.dauerKurz), ["45 sek", "2 min", "7 min 17 sek", "1 h", "1 h 30 min", "2 h", "2 h 5 min"]);
  assert.equal(V65.dauerKurz(null), "");
});

test("Vorlagen: gleiche Titel mit gleichem Aufbau nur einmal (neueste), anderer Aufbau bleibt, ohne Schritte nicht; Reihenfolge neueste zuerst", () => {
  const e = (wid, titel, datum, kern, extra) => Object.assign({ wid, titel, sport: "rad", datum, kern_h: kern, dauer_s: 3600, steps: [{ type: "interval" }] }, extra || {});
  const V = V65.vorlagen([e(1, "Fatmax", "2026-06-01", "a"), e(2, "Fatmax ", "2026-07-01", "a"), e(3, "Fatmax", "2026-08-01", "b"), e(4, "Leer", "2026-09-01", "c", { steps: null }),
    e(5, "Kraft", "2026-05-01", "d", { sport: "kraft" }), e(6, "Fatmax", "2026-06-15", "a", { geloescht: "2026-12-03" })]);
  assert.deepEqual(V.map((x) => [x.wid, x.anzahl]), [[3, 1], [2, 3]]);
  assert.equal(V.find((x) => x.wid === 2).zuletzt, "2026-07-01");
  const W2 = V65.vorlagen([e(7, "Brust", "2026-10-08", "q", { geloescht: "2026-12-03" }), e(8, "Brust", "2026-10-01", "q")]);      // neueste ist weg: die ältere, die noch in Garmin ist, ist der Vertreter
  assert.deepEqual(W2.map((x) => [x.wid, x.anzahl, x.zuletzt, !!x.geloescht]), [[8, 2, "2026-10-08", false]]);
  const W3 = V65.vorlagen([e(9, "Brust", "2026-10-08", "q", { geloescht: "2026-12-03" }), e(10, "Brust", "2026-10-01", "q", { geloescht: "2026-12-03" })]);
  assert.deepEqual(W3.map((x) => [x.wid, !!x.geloescht]), [[9, true]], "alle weg: die neueste, Aufbau bleibt als Vorlage");
});

test("Auftrag: Bibliotheks-Einheit trägt die Kopie («ersatz»); ohne Kopierbares oder ohne Bibliothek nur die Workout-ID wie bisher", () => {
  const U = [{ uid: "b1", art: "bibliothek", titel: "Test-Schwimmen", sport: "schwimm", wid: 4711, dauer: 40 }];
  const mit = V66.garminAuftrag("2027-01-05", U, SK, "senden", "2027-01-04T10:00:00Z", { bibliothek: () => SCHW });
  const e = mit.einheiten[0];
  assert.equal(e.quelle, "bibliothek"); assert.equal(e.wid, 4711); assert.equal(e.fassung, "bib-4711");
  assert.ok(e.ersatz && e.ersatz.workout.workoutName === "Test-Schwimmen" && /\[IN b1 [0-9a-f]{16}\]$/.test(e.ersatz.workout.description) && e.ersatz.fassung.length === 16);
  assert.equal(e.workout, undefined, "kein «workout» (sonst Bibliothek ungültig)");
  const ohne = V66.garminAuftrag("2027-01-05", U, SK, "senden", "2027-01-04T10:00:00Z", {}).einheiten[0];
  assert.equal(ohne.ersatz, undefined); assert.equal(ohne.wid, 4711);
  const schlecht = V66.garminAuftrag("2027-01-05", U, SK, "senden", "2027-01-04T10:00:00Z", { bibliothek: () => ({ sport: "rad", titel: "x", steps: [] }) }).einheiten[0];
  assert.equal(schlecht.ersatz, undefined);
  const wirft = V66.garminAuftrag("2027-01-05", U, SK, "senden", "2027-01-04T10:00:00Z", { bibliothek: () => { throw new Error("x"); } }).einheiten[0];
  assert.equal(wirft.ersatz, undefined);
});

test("Erkennung: eine hochgeladene Kopie ist eigen (Kennung, gespeicherte Workout-ID mit «ersatz»); ein eingeplantes Enduco-Workout nicht", () => {
  const kopie = { title: "Test-Schwimmen", desc: "Ironman Notebook. [IN b1 0123456789abcdef]", wid: 7001, date: "2027-01-05" };
  assert.equal(V66.eigenGarmin(kopie, []), true);
  assert.equal(V66.eigenGarmin({ title: "Test-Schwimmen", wid: 7001, date: "2027-01-05" }, [{ quelle: "bibliothek", ersatz: true, workout_id: 7001, wid: 4711, date: "2027-01-05" }]), true);
  assert.equal(V66.eigenGarmin({ title: "Test-Schwimmen", wid: 4711, date: "2027-01-05" }, [{ quelle: "bibliothek", workout_id: 4711, wid: 4711, date: "2027-03-01" }]), false);
});

test("Oberfläche: Vorlagen-Blatt mit Suche, Detail mit Aufbau und «Einplanen», Skripte und Cache-Name", () => {
  const ui = R("js/v66-ui.js");
  assert.match(ui, /function vorlageDetail\(/); assert.match(ui, /V65\(\)\.aufbau\(e, \{ zone:/); assert.match(ui, /V65\(\)\.vorlagen\(/);
  assert.match(ui, /bibliothek: \(e\) => bibEintrag\(e\.wid\)/);
  assert.match(R("css/v6.css"), /\.mp-aufbau/);
  assert.match(R("sw.js"), /const CACHE = "notebook-v9(39|[4-9]\d)\d{1,2}-/);
  assert.match(V66.VERSIONS.vorlagen, /^enduco-vorlagen-1\.0$/);
});
