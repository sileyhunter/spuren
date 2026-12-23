/* V9.38.0 (Namen alt → neu, garmin-senden-1.3, erkennung-eigen-1.0): Garmin-Name = nur der Inhalt, Erkennung an Kennung und Workout-ID – erfundene Werte */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const V64 = require("../js/v64.js");
const V66 = require("../js/v66.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const SK = {   // erfundenes Zonenprofil
  rad_w: [{ z: "Z1", von: null, bis: 160 }, { z: "Z2", von: 160, bis: 200 }, { z: "Z3", von: 200, bis: 240 }, { z: "Z4", von: 240, bis: 257 }, { z: "Z5", von: 257, bis: null }],
  lauf_pace: [{ z: "Z1", von: null, bis: 380 }, { z: "Z2", von: 380, bis: 330 }, { z: "Z3", von: 330, bis: 290 }, { z: "Z4", von: 290, bis: 270 }, { z: "Z5", von: 270, bis: null }],
};

test("Namenstabelle D6: genau die vereinbarten Namen, übrige unverändert, Zusätze bleiben", () => {
  const n = (t) => V66.garminName({ titel: t });
  assert.deepEqual(
    ["Lauf locker", "Schwimmen locker", "Langer Lauf", "Langer Lauf, Schluss im Renntempo", "Lange Ausfahrt", "Lange Ausfahrt mit Renntempo", "Koppellauf", "Traillauf", "Lauf-Stufentest", "Rad-Stufentest", "Schwimmkurs", "Krafttraining"].map(n),
    ["Locker", "Locker", "Lang", "Lang, Schluss im Renntempo", "Lang", "Lang mit Renntempo", "Koppel", "Trail", "Stufentest", "Stufentest", "Kurs", "Kraft"]);
  for (const t of ["Grundlage", "VO2max 30/30", "FatMax Intervalle", "Schwelle 3 × 15 min", "Sweet Spot Intervalle", "CSS 300er", "CSS-Test", "Aktivierung", "Mobility"]) assert.equal(n(t), t, t);
  assert.equal(n("Lauf locker (Ampel)"), "Locker (Ampel)");
  assert.equal(n("Langer Lauf (Ampel)"), "Lang (Ampel)");
  assert.equal(n(""), "Training"); assert.equal(V66.garminName(null), "Training");
  assert.ok(n("x".repeat(100)).length <= 60);
});

test("garmin-senden-1.3: Rad- und Lauf-Workout heissen wie ihr Inhalt, ohne «IN · », Kennung am Ende der Beschreibung", () => {
  assert.equal(V66.VERSIONS.garmin, "garmin-senden-1.3");
  const e = V66.einheit({ uid: "e-1", vorlage: "lauf_locker", dauer: 45, quelle: "eigen" });
  const g = V66.garminWorkout(e, SK, { date: "2026-11-20" });
  assert.ok(!g.fehler, g.fehler);
  assert.equal(g.workout.workoutName, "Locker");
  assert.match(g.workout.description, /\[IN e-1 [0-9a-f]+\]$/);
  assert.ok(V64.istEigenText(g.workout.description));
  const r = V66.einheit({ uid: "e-2", vorlage: "rad_locker", dauer: 60, quelle: "eigen" });
  assert.equal(V66.garminWorkout(r, SK, { date: "2026-11-20" }).workout.workoutName, "Grundlage");
});

test("Erkennung eigener Einträge: Kennung, gespeicherte Workout-ID, Altlast «IN · »; Enduco bleibt Enduco", () => {
  const G = [{ uid: "u1", date: "2026-11-20", workout_id: 777, quelle: "vorschlag" }, { uid: "u2", date: "2026-11-21", workout_id: 888, quelle: "vorschlag", entfernt: "2026-11-20T10:00:00Z" }];
  assert.equal(V66.eigenGarmin({ title: "Locker", date: "2026-11-20", desc_voll: "Ironman Notebook · Mein Plan. [IN u1 0123abcd]" }, []), true, "Kennung");
  assert.equal(V66.eigenGarmin({ title: "Locker", date: "2026-11-20", desc: "Text [IN u1 0123abcd]" }, []), true, "Kennung in desc");
  assert.equal(V66.eigenGarmin({ title: "FatMax Intervalle", date: "2026-11-20", wid: 777 }, G), true, "gespeicherte Workout-ID");
  assert.equal(V66.eigenGarmin({ title: "FatMax Intervalle", date: "2026-11-21", wid: 888 }, G), false, "ausgetragener Eintrag zählt nicht mehr");
  assert.equal(V66.eigenGarmin({ title: "IN · Grundlage", date: "2026-11-20" }, []), true, "Altlast");
  assert.equal(V66.eigenGarmin({ title: "FatMax Intervalle", date: "2026-11-20", wid: 5, desc_voll: "Der Ablauf besteht aus … [IN-Text ohne Kennung]" }, G), false, "Enduco gleichen Namens");
  assert.equal(V64.istEigenText("[IN u1 0123abcd] und danach mehr"), false, "Kennung nur am Ende");
});

test("Enduco aus der Uhr: eine gesendete Einheit gleichen Tags, gleicher Sportart und gleichen Namens zählt nicht als Enduco", () => {
  const acts = [{ date: "2026-11-18", sport: "lauf", wk: { name: "Locker", plan_s: 2700 } }, { date: "2026-11-19", sport: "lauf", wk: { name: "Locker", plan_s: 2700 } }];
  const G = [{ uid: "u1", date: "2026-11-18", sport: "lauf", name: "Locker", workout_id: 1 }];
  assert.deepEqual(V64.enducoAusUhr(acts, [], G).map((x) => x.date), ["2026-11-19"], "nur der Tag mit gesendeter Einheit fällt weg");
  assert.equal(V64.enducoAusUhr(acts, [], []).length, 2, "ohne Vermerk bleibt es Enduco");
  assert.equal(V64.enducoAusUhr(acts, [], [{ date: "2026-11-18", sport: "rad", name: "Locker" }]).length, 2, "andere Sportart: nicht eigen");
  assert.equal(V64.enducoAusUhr(acts, [], [Object.assign({}, G[0], { entfernt: "x" })]).length, 2, "ausgetragen: nicht eigen");
});

test("Zwift (Intervals.icu) heisst seit V9.99.148 wie in Garmin, ohne «IN · »; Texte der Seite nennen den neuen Namen", () => {
  const e = V66.einheit({ uid: "e-3", vorlage: "rad_locker", dauer: 60, quelle: "eigen" });
  const x = V66.zwiftEintrag(e, "2026-11-20", SK, { ftp: 250 });
  assert.ok(!x.fehler, x.fehler);
  assert.equal(x.eintrag.name, V66.garminName(e)); assert.doesNotMatch(x.eintrag.name, /^IN ·/); assert.equal(x.eintrag.external_id, "in-e-3");
  assert.match(R("js/wissen.js"), /Der Name in Garmin ist nur der Inhalt/);
  assert.doesNotMatch(R("js/v66-ui.js"), /Name «IN · »/);
  assert.match(R("tools/garmin_senden.py"), /KENNUNG = re\.compile/);
});
