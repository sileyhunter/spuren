// Abnahmetests V9.69.0 (Silas am 6.12.2026: Lauf-Stufentest von zu Hause aus mit Piepton zum Wenden in der Mitte jeder Stufe, als Vorlage, Rad ohne Piepton):
// lauftest-wende-1.0 – jede Lauf-Stufe besteht aus zwei Hälften zu 2:15; der Schrittwechsel der Uhr piept. Stufen, Tempo und Dauer bleiben.
// Alle Werte sind erfunden. Aufruf: node --test tests/test_v9690.cjs
"use strict";
const test = require("node:test");
const LW = require("./leck_woerter.cjs");      // persönliche Wörter nur aus der Sitzung (V9.99.78), nie im Code
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const V64 = require("../js/v64.js");
const V66 = require("../js/v66.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const rad = () => V66.einheit({ uid: "tr1", vorlage: "test_rad", dauer: 90, quelle: "eigen" });
const lauf = () => V66.einheit({ uid: "tl1", vorlage: "test_lauf", dauer: 70, quelle: "eigen" });

test("Protokoll: der Lauf hat Wendepunkte, das Rad nicht; Stufen, Tempo und Dauer bleiben wie vorher", () => {
  assert.equal(V64.TEST_PROTOKOLL.lauf.wende, true); assert.equal(V64.TEST_PROTOKOLL.rad.wende, undefined);
  const L = V64.testSchritte("lauf").filter((x) => x.typ === "stufe"), Rd = V64.testSchritte("rad").filter((x) => x.typ === "stufe");
  assert.equal(L.length, 8); assert.ok(L.every((x) => x.wende === true && x.min === 4.5));
  assert.deepEqual(L.map((x) => x.kmh), [10.3, 11.3, 12.3, 13.3, 14.3, 15.3, 16.3, 17.3]);
  assert.equal(Rd.length, 13); assert.ok(Rd.every((x) => !x.wende && x.min === 5));
  assert.equal(V64.testDauer("lauf"), 70); assert.equal(V64.testDauer("rad"), 90);
});

test("Python und JS beschreiben dasselbe Protokoll: wende in tools/workouts.py (LAUF_TEST) = V64.TEST_PROTOKOLL.lauf.wende", () => {
  const w = R("tools/workouts.py");
  assert.match(w, /LAUF_TEST = \{[^}]*"stufe_s": 270, "wende": True,/);
  const r = spawnSync("python3", ["-I", "-c", `import sys; sys.path.insert(0, ${JSON.stringify(path.join(__dirname, "..", "tools"))}); import workouts as w, json
l = dict(w.ALL)["stufentest-lauf-bis-ausbelastung"]["steps"]
print(json.dumps({"wende": w.LAUF_TEST["wende"], "n": len(l), "iv": [s[1] for s in l if s[0] == "interval"], "rest": sum(1 for s in l if s[0] == "rest")}))`], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const o = JSON.parse(r.stdout);
  assert.equal(o.wende, V64.TEST_PROTOKOLL.lauf.wende); assert.equal(o.n, 25); assert.equal(o.rest, 7);
  assert.deepEqual(o.iv, Array(16).fill(135));
});

test("Einheit: Stufentext nennt das Wenden nach 2 min 15 sek, der Ablauf beschreibt die zwei Hälften; das Rad bleibt unverändert", () => {
  const l = lauf(), s = l.stufen.filter((x) => x.typ === "stufe");
  assert.ok(s.every((x) => x.wende === true && /nach 2 min 15 sek wenden \(Piepton\), danach Laktat messen/.test(x.text)));
  const ab = l.ablauf.join(" ");
  assert.match(ab, /zwei Hälften zu 2:15/); assert.match(ab, /piept die Uhr/); assert.match(ab, /Haustür/); assert.match(ab, /8 Stufen à 4:30 min.*10,3 km\/h.*17,3 km\/h/);
  const r = rad(); assert.ok(r.stufen.filter((x) => x.typ === "stufe").every((x) => !x.wende && !/wenden/.test(x.text)));
  assert.ok(!/wenden|Piepton/.test(r.ablauf.join(" ")));
});

test("Garmin: Lauf 25 Schritte mit zwei gleichen Hälften je Stufe, Rad weiter 16 Schritte ohne Teilung", () => {
  const SK = { rad_w: [{ z: "Z1", von: null, bis: 150 }, { z: "Z2", von: 150, bis: 200 }], lauf_pace: [] };
  const gl = V66.garminWorkout(lauf(), SK, { date: "2026-12-09", uid: "tl1" }), gr = V66.garminWorkout(rad(), SK, { date: "2026-12-17", uid: "tr1" });
  assert.ok(!gl.fehler, gl.fehler); assert.ok(!gr.fehler, gr.fehler);
  const L = gl.workout.workoutSegments[0].workoutSteps, Rd = gr.workout.workoutSegments[0].workoutSteps;
  assert.equal(L.length, 25); assert.equal(Rd.length, 16);
  const iv = L.filter((x) => x.stepType.stepTypeKey === "interval");
  for (let i = 0; i < 16; i += 2) {
    assert.equal(iv[i].endConditionValue + iv[i + 1].endConditionValue, 270);
    assert.equal(iv[i].targetValueOne, iv[i + 1].targetValueOne); assert.equal(iv[i].targetValueTwo, iv[i + 1].targetValueTwo);
  }
  assert.ok(Rd.every((x) => x.stepType.stepTypeKey === "warmup" || x.stepType.stepTypeKey === "cooldown" || x.endConditionValue === 300 || x.endConditionValue === 600));
  assert.equal(V66.VERSIONS.lauftest, "lauftest-wende-1.0");
});

test("Prüfung vor dem Hochladen (tools/garmin_senden.py) nimmt den Lauf-Test mit Hälften an", () => {
  const SK = { rad_w: [], lauf_pace: [] };
  const w = V66.garminWorkout(lauf(), SK, { date: "2026-12-09", uid: "tl1" }).workout;
  const r = spawnSync("python3", ["-I", "-c", `import sys, json; sys.path.insert(0, ${JSON.stringify(path.join(__dirname, "..", "tools"))}); import garmin_senden as g\nW = json.load(sys.stdin)\nprint(json.dumps(g.workout_pruefen(W)))`],
    { input: JSON.stringify(w), encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr); assert.equal(JSON.parse(r.stdout), null, "gültig: " + r.stdout);
});

test("Doku und Datenschutz: Version in CHANGELOG, keine Termine oder Namen in Code und Tests", () => {
  assert.match(R("CHANGELOG.md"), /## V9\.69\.0 · 06\.12\.2026 · Lauf-Stufentest/);
  assert.match(R("CHANGELOG.md"), /lauftest-wende-1\.0/);
  for (const f of ["js/v64.js", "js/v66.js", "tools/workouts.py"]) assert.ok(!/2026-12-09|2026-12-17/.test(R(f)) && !LW.muster().test(R(f)), f);
});
