/* V9.99.134 traillauf-uhr-1.0 (Silas 22.12.2026: «bei Trailläufen geht es auf der Uhr»): Traillauf mit Intensität und als Lauf-Workout nach Puls an Garmin;
   Skitour, Langlauf und Wandern bleiben Grundlage ohne Workout. Alles erfunden. */
"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const V66 = require("../js/v66.js"), V73 = require("../js/v73.js"), V74 = require("../js/v74.js"), V77 = require("../js/v77.js"), V64 = require("../js/v64.js");
const DS = "2026-12-03", T0 = "2026-12-01T07:00:00Z";
const H = [{ z: "Z1", von: null, bis: 125 }, { z: "Z2", von: 125, bis: 145 }, { z: "Z3", von: 145, bis: 160 }, { z: "Z4", von: 160, bis: 170 }, { z: "Z5", von: 170, bis: null }];
const E = (art, min, zone) => V77.einheit(V77.eintrag(DS, { art, min, zone }, T0), {});
const G = (e, H2) => V66.garminWorkout(e, { lauf_hf: H2 === undefined ? H : H2 }, { date: DS, uid: e.uid });
const flach = (S) => S.flatMap((s) => (s.workoutSteps ? Array(s.numberOfIterations).fill(flach(s.workoutSteps)).flat() : [s]));
const schritte = (g) => flach(g.workout.workoutSegments[0].workoutSteps);
const PULS = "heart.rate.zone";

test("Sendbar ist nur der Traillauf; Skitour, Langlauf und Wandern bleiben ohne Workout, mit Grund", () => {
  for (const z of ["z1", "z2", "z3", "z4", "z5"]) assert.equal(V66.garminGrund(E("trail", 75, z)), null, z);
  for (const a of ["skitour", "langlauf", "wandern"]) { assert.match(V66.garminGrund(E(a, 120, "z2")), /ohne Workout/); assert.ok(G(E(a, 120, "z2")).fehler); }
});
test("Workout: Lauf nach Puls, Summe = Dauer, jeder Block mit Pulsziel, alle Dauern und Intensitäten höchstens 50 Schritte", () => {
  for (const z of ["z1", "z2", "z3", "z4", "z5"]) for (let d = 60; d <= 600; d += 15) {
    const e = E("trail", d, z), g = G(e), was = `${z} ${d}`;
    assert.equal(g.fehler, undefined, was); assert.equal(g.ohneZiel, 0, was + ": Schritt ohne Pulsziel"); assert.deepEqual(g.workout.sportType, { sportTypeId: 1, sportTypeKey: "running" });
    const S = schritte(g); assert.equal(S.reduce((s, x) => s + x.endConditionValue, 0), d * 60, was);
    for (const x of S) {
      assert.ok(x.description.length <= 100); assert.ok(["no.target", PULS].includes(x.targetType.workoutTargetTypeKey), was + ": nie Tempo im Gelände");
      if (x.targetType.workoutTargetTypeKey === PULS) assert.ok(x.targetValueOne >= 40 && x.targetValueOne <= x.targetValueTwo && x.targetValueTwo <= 230, was);
    }
    assert.ok(V64.KENNUNG.test(g.workout.description) && g.workout.description.length <= 600);
  }
});
test("Pulsziele der Blöcke: Tempo Z3, Schwelle Z4, VO2max Z5; der Text sagt «bergauf» und «nach Gefühl beginnen», weil der Puls nachhinkt", () => {
  for (const [z, lo, hi, n] of [["z3", 145, 160, 2], ["z4", 160, 170, 3], ["z5", 170, null, 4]]) {
    const F = V66.DRAUSSEN_HART[z], B = schritte(G(E("trail", 75, z))).filter((s) => s.stepType.stepTypeKey === "interval" && s.endConditionValue === F.block * 60 && s.targetValueOne === lo);
    assert.equal(B.length, n, z); if (hi) assert.ok(B.every((s) => s.targetValueTwo === hi), z);
    assert.ok(B.every((s) => /bergauf/.test(s.description) && /nach Gefühl beginnen/.test(s.description)), B[0].description);
  }
});
test("Grundlage im Gelände: Obergrenze wie Z2, Untergrenze tiefer (bergab fällt der Puls, die Uhr soll nicht dauernd piepsen)", () => {
  const S = schritte(G(E("trail", 90, "z2"))), M = S.reduce((a, b) => (b.endConditionValue > a.endConditionValue ? b : a));
  assert.equal(M.targetValueTwo, 145); assert.ok(M.targetValueOne < 125 && M.targetValueOne >= 95, String(M.targetValueOne)); assert.match(M.description, /Puls bis 145/); assert.match(M.description, /bergab/);
  const strasse = V66.garminPuls("z2", "lauf", { lauf_hf: H }); assert.deepEqual([strasse.lo, strasse.hi], [125, 145], "auf der Strasse wie bisher");
});
test("Name und Notiz auf der Uhr: kurz, ohne Planregeln; Ablauf vollständig", () => {
  assert.deepEqual(["z2", "z3", "z4", "z5"].map((z) => G(E("trail", 75, z)).workout.workoutName), ["Traillauf Grundlage", "Traillauf Tempo", "Traillauf Schwelle", "Traillauf VO2max"]);
  for (const z of ["z2", "z3", "z4", "z5"]) for (const d of [60, 90, 180]) { const t = G(E("trail", d, z)).workout.description; assert.doesNotMatch(t, /Ersetzt|ersetzt|Vortag|aktivitaet-/, t); assert.doesNotMatch(t, /…/, `${z} ${d}: Ablauf abgeschnitten\n${t}`); }
});
test("Fassung: gleiche Einheit gleich, andere Dauer, Intensität oder Pulszonen neu; Stand gesendet und geändert; ohne Pulszonen kein erfundenes Ziel", () => {
  const e = E("trail", 75, "z4"), f = G(e).fassung; assert.equal(G(E("trail", 75, "z4")).fassung, f);
  for (const g of [G(E("trail", 90, "z4")), G(E("trail", 75, "z3")), G(e, H.map((x) => Object.assign({}, x, { von: x.von && x.von + 3, bis: x.bis && x.bis + 3 })))]) assert.notEqual(g.fassung, f);
  const da = [{ uid: e.uid, date: DS, fassung: f }], SK = { lauf_hf: H };
  assert.equal(V66.garminStand(e, DS, SK, da, null, {}), "gesendet"); assert.equal(V66.garminStand(E("trail", 90, "z4"), DS, SK, da, null, {}), "geaendert"); assert.equal(V66.garminStand(e, DS, SK, [], null, {}), null);
  const o = G(e, null); assert.ok(o.ohneZiel > 0); assert.ok(schritte(o).every((s) => s.targetType.workoutTargetTypeKey === "no.target"));
});
test("Auftrag: Traillauf neben Skitour am anderen Tag – nur der Traillauf geht mit, samt lockerer Fassung für die Ampel", () => {
  const A = V66.garminAuftrag(DS, [E("trail", 105, "z5")], { lauf_hf: H }, "auto", T0, { ampel: (x) => V74.locker(x, {}) });
  assert.equal(A.einheiten.length, 1); assert.equal(A.einheiten[0].sport, "lauf"); assert.match(A.einheiten[0].ampel.workout.workoutName, /^Traillauf .*\(Ampel\)$/);
  assert.ok(schritte({ workout: A.einheiten[0].ampel.workout }).every((s) => (s.targetValueTwo || 0) <= 125), "Ampel: nur Z1");
  const B = V66.garminAuftrag(DS, [E("skitour", 180, "z2")], { lauf_hf: H }, "auto", T0, {}); assert.equal(B.einheiten.length, 0); assert.match(B.ohne[0].grund, /ohne Workout/);
});
test("Einheit-Seite: Blöcke in Z4 haben einen Namen und ein Pulsziel wie die anderen (vorher «Wiederholungen» ohne Text)", () => {
  const b = V73.ausTeilen(E("trail", 75, "z4"), () => null).find((x) => x.typ === "b"); assert.ok(b && b.beschreibung && !/^Wiederholungen$/.test(b.name), JSON.stringify(b));
});
test("Blatt: Intensität nur beim Traillauf wählbar; «Nicht an Garmin» steht nur bei Skitour, Langlauf, Wandern", () => {
  const q = fs.readFileSync(path.join(__dirname, "..", "js", "v77-ui.js"), "utf8");
  assert.match(q, /data-akzone/); assert.match(q, /sendbar/); assert.equal(V77.sendbar("trail"), true);
  for (const a of ["skitour", "langlauf", "wandern"]) assert.equal(V77.sendbar(a), false);
  assert.deepEqual(V77.stufen("trail").map((s) => s.zone), ["z2", "z3", "z4", "z5"]); for (const a of ["skitour", "langlauf", "wandern"]) assert.deepEqual(V77.stufen(a), []);
});

/* ---------------- ganze Seite ---------------- */
const vm = require("node:vm"), { simulator, addDays } = require("./sim/lauf.cjs");
const START = "2026-11-30", W3 = "2026-12-14", TG = Array.from({ length: 7 }, (_, i) => addDays(W3, i));
const seite = async () => { const sim = simulator({ start: START }); vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", "v77-ui.js"), "utf8"), sim.win, { filename: "js/v77-ui.js" }); await sim.tage(START, 14); sim.S.tag(W3, "07:00"); return sim; };
const hartL = (e) => (/^schluessel$/.test(e.art) && (e.sport === "rad" || e.sport === "lauf")) || !!e.hart_draussen;
test("Seite: Traillauf mit Blöcken an jedem Tag – er steht genau so, zählt als eine harte Einheit, daneben nichts Hartes an Land; Ändern und Rückgängig (freie und gespeicherte Woche)", async () => {
  for (const fest of [false, true]) {
    const sim = await seite(), U = sim.win.V66UI, N = sim.win.V77UI, X = sim.win.V77, plan = (d) => sim.plan(d).plan;
    if (fest) { assert.equal(await U.aendern(W3, { art: "festhalten" }), null); sim.S.neu(); }
    const text = () => JSON.stringify(TG.map((d) => plan(d).map((x) => `${x.id}/${x.dauer}/${x.zone || ""}`).sort().join("+"))), vor = text(), h0 = TG.flatMap(plan).filter(hartL).length;
    let u = 0; const uhr = () => { u++; sim.S.uhr(W3, `${String(8 + Math.floor(u / 12)).padStart(2, "0")}:${String((u % 12) * 5).padStart(2, "0")}`); }, jetzt = () => new sim.win.Date().toISOString();
    for (let i = 1; i < 7; i++) for (const z of ["z3", "z5"]) {
      const was = `${fest} ${i} ${z}`; uhr(); assert.equal(await N.speichern(X.eintrag(TG[i], { art: "trail", min: 75, zone: z }, jetzt())), null, was); sim.S.neu();
      const t = plan(TG[i]).filter((x) => x.art === "draussen"); assert.equal(t.map((x) => `${x.draussen} ${x.dauer} ${x.zone}`).join("+"), `trail 75 ${z}`, was);
      for (const j of [i - 1, i + 1]) if (TG[j]) assert.ok(!plan(TG[j]).some(hartL), `${was}: ${text()}`);
      assert.ok(TG.flatMap(plan).filter(hartL).length <= h0, `${was}: nicht mehr harte Einheiten als vorher: ${text()}`); assert.ok(TG.every((d) => plan(d).length <= 2), was);
      uhr(); assert.equal(await U.rueckgaengig(), null, was); sim.S.neu(); assert.equal(text(), vor, was);
    }
    uhr(); assert.equal(await N.speichern(X.eintrag(TG[3], { art: "trail", min: 60, zone: "z2" }, jetzt())), null); sim.S.neu();
    uhr(); assert.equal(await N.speichern(X.eintrag(TG[3], { art: "trail", min: 90, zone: "z4" }, jetzt())), null); sim.S.neu();
    assert.equal(plan(TG[3]).filter((x) => x.art === "draussen").map((x) => `${x.dauer} ${x.zone}`).join("+"), "90 z4", "Intensität geändert, nie zwei"); assert.equal(N.am(TG[3]).zone, "z4");
    uhr(); assert.equal(await N.entfernen(TG[3]), null); sim.S.neu(); assert.ok(!TG.flatMap(plan).some((x) => x.art === "draussen"));
  }
});
test("Seite: Traillauf aus der Verfügbarkeit ist Grundlage; auf «Schwelle» geändert gilt deine Wahl weiter, mit Export", async () => {
  const sim = await seite(), U = sim.win.V66UI, V = sim.win.V66, N = sim.win.V77UI, X = sim.win.V77, jetzt = () => new sim.win.Date().toISOString();
  assert.equal(await U.planen(W3, { vf: [V.vfEintrag({ date: TG[3] }, { min: 90, sport: [], draussen: ["trail"] }, jetzt())] }), null); sim.S.neu(); assert.equal(sim.plan(TG[3]).plan[0].zone, "z2");
  sim.S.uhr(W3, "08:00"); assert.equal(await N.speichern(X.eintrag(TG[3], { art: "trail", min: 90, zone: "z4" }, jetzt())), null); sim.S.neu();
  const L = sim.plan(TG[3]).plan; assert.equal(L.map((x) => `${x.draussen} ${x.dauer} ${x.zone}`).join("+"), "trail 90 z4"); assert.equal(V.garminGrund(L[0]), null);
});
