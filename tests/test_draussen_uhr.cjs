/* V9.99.140 draussen-uhr-1.0 (Silas 22.12.2026: Langlauf Freistil, Wandern und Traillauf können auf der Uhr Trainings starten, Skitour nicht – dafür eine eigene Aktivität): alle vier gehen als Workout nach Puls an
   Garmin, der Traillauf als Lauf, die anderen als Typ «other» (Sonstiges). Alles erfunden. */
"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const V66 = require("../js/v66.js"), V74 = require("../js/v74.js"), V77 = require("../js/v77.js"), V64 = require("../js/v64.js");
const DS = "2027-01-14", T0 = "2027-01-12T07:00:00Z", OTHER = { sportTypeId: 3, sportTypeKey: "other" };
const H = [{ z: "Z1", von: null, bis: 125 }, { z: "Z2", von: 125, bis: 145 }, { z: "Z3", von: 145, bis: 160 }, { z: "Z4", von: 160, bis: 170 }, { z: "Z5", von: 170, bis: null }];
const E = (art, min, zone) => V77.einheit(V77.eintrag(DS, { art, min, zone }, T0), {}), G = (e) => V66.garminWorkout(e, { lauf_hf: H }, { date: DS, uid: e.uid });
const flach = (S) => S.flatMap((s) => (s.workoutSteps ? Array(s.numberOfIterations).fill(flach(s.workoutSteps)).flat() : [s])), schritte = (g) => flach(g.workout.workoutSegments[0].workoutSteps);
const ARTEN = ["skitour", "langlauf", "wandern"];

test("Skitour, Langlauf und Wandern: Workout Typ «other», nur Pulsziele, Summe = Dauer, höchstens 50 Schritte, in jeder Dauer und Intensität", () => {
  for (const art of ARTEN) for (const z of V66.draussenZonen(art)) for (let d = 60; d <= 600; d += 15) {
    const e = E(art, d, z), g = G(e), was = `${art} ${z} ${d}`; assert.equal(V66.garminGrund(e), null, was); assert.equal(g.fehler, undefined, was); assert.equal(g.ohneZiel, 0, was);
    assert.deepEqual(g.workout.sportType, OTHER, was); assert.deepEqual(g.workout.workoutSegments[0].sportType, OTHER); assert.ok(g.schritte <= 50);
    const S = schritte(g); assert.equal(S.reduce((s, x) => s + x.endConditionValue, 0), d * 60, was);
    for (const x of S) { assert.ok(["no.target", "heart.rate.zone"].includes(x.targetType.workoutTargetTypeKey), was); assert.ok(x.description.length <= 100); if (x.targetValueOne) assert.ok(x.targetValueOne >= 40 && x.targetValueOne <= x.targetValueTwo, was); }
    assert.ok(V64.KENNUNG.test(g.workout.description) && g.workout.description.length <= 600); assert.doesNotMatch(g.workout.description, /Ersetzt|Vortag|aktivitaet-|…/, was);
  }
});
test("Namen auf der Uhr; Grundlage mit tiefer Untergrenze (Abfahrt), Blöcke mit Rat; Langlauf ohne «bergauf»", () => {
  assert.deepEqual(ARTEN.map((a) => G(E(a, 180, "z2")).workout.workoutName), ["Skitour Grundlage", "Langlauf Grundlage", "Wandern Grundlage"]); assert.equal(G(E("langlauf", 90, "z5")).workout.workoutName, "Langlauf VO2max"); assert.equal(G(E("skitour", 90, "z1")).workout.workoutName, "Skitour locker");
  const lo = (a) => schritte(G(E(a, 180, "z2"))).reduce((x, y) => (y.endConditionValue > x.endConditionValue ? y : x)); for (const a of ARTEN) { assert.equal(lo(a).targetValueTwo, 145, a); assert.ok(lo(a).targetValueOne < 125, a); }
  assert.ok(lo("skitour").targetValueOne < lo("langlauf").targetValueOne, "Skitour: in der Abfahrt fällt der Puls am tiefsten"); assert.match(lo("skitour").description, /Abfahrt/);
  const B = (a) => schritte(G(E(a, 90, "z4"))).find((s) => s.targetValueOne === 160); assert.match(B("skitour").description, /Aufstieg/); assert.doesNotMatch(B("langlauf").description, /bergauf|Aufstieg/); assert.match(B("langlauf").description, /nach Gefühl beginnen/);
});
test("Traillauf bleibt ein Lauf-Workout mit derselben Fassung wie in V9.99.134 (nichts Gesendetes gilt als geändert)", () => {
  const g = G(E("trail", 90, "z4")); assert.deepEqual(g.workout.sportType, { sportTypeId: 1, sportTypeKey: "running" }); assert.equal(g.fassung, "a220acb2b83b1565"); assert.equal(G(E("trail", 90, "z2")).fassung, "177573edcc5879ae");
});
test("Eigene Aktivitäten (RPE, andere Sportarten) gehen weiter nicht als Workout; Auftrag mit lockerer Fassung für die Ampel", () => {
  const e = V66.einheit({ uid: "x", vorlage: "eigen", sport: "andere", titel: "Klettern", rpe: 4, dauer: 90, quelle: "eigen" }, {}); assert.ok(V66.garminGrund(e));
  const A = V66.garminAuftrag(DS, [E("langlauf", 105, "z5")], { lauf_hf: H }, "auto", T0, { ampel: (x) => V74.locker(x, {}) }); assert.equal(A.einheiten.length, 1); assert.deepEqual(A.einheiten[0].ampel.workout.sportType, OTHER); assert.ok(schritte({ workout: A.einheiten[0].ampel.workout }).every((s) => (s.targetValueTwo || 0) <= 125));
});
test("Intensität wählbar: Skitour und Langlauf bis VO2max, Wandern bis Tempo; Standard bleibt Grundlage mit deiner Dauer; je Aktivität der Weg auf der Uhr", () => {
  assert.deepEqual(V77.stufen("skitour").map((s) => s.zone), ["z2", "z3", "z4", "z5"]); assert.deepEqual(V77.stufen("langlauf").map((s) => s.name), ["Grundlage", "Tempo", "Schwelle", "VO2max"]); assert.deepEqual(V77.stufen("wandern").map((s) => s.zone), ["z2", "z3"]);
  for (const a of ["trail", ...ARTEN]) { assert.ok(V77.sendbar(a)); assert.equal(E(a, 180).zone, "z2"); assert.ok(V77.uhrWeg(a).length > 20); }
  assert.match(V77.uhrWeg("langlauf"), /Langlauf Freistil/); assert.match(V77.uhrWeg("trail"), /Traillauf/); assert.match(V77.uhrWeg("skitour"), /eigene Aktivität «Skitour»/); assert.match(V77.uhrAnlegen, /Sonstiges/); assert.equal(V77.sendbar("kajak"), false);
});
