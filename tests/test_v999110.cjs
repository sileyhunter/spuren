// V9.99.110 Schwimmen mit vielen Technikblöcken (schwimmeinheit-1.4); alle Werte erfunden
const test = require("node:test");
const assert = require("node:assert/strict");
const SW = require("../js/schwimmen.js");
const V66 = require("../js/v66.js");
const einh = (o) => SW.einheit("locker", Object.assign({ min: 50, pool: 25, ref_s: 150 }, o));
const ids = (e) => e.bloecke.map((b) => b.id);

test("ab 60 min vier Technikübungen, 45–55 min zweiter Block «Technik im Schwimmen», ohne Wochentag wie bisher", () => {
  let vier = 0, zwei = 0;
  for (let d = 0; d < 7; d++) for (let w = 1; w <= 8; w++) {
    const l = einh({ min: 70, woche: w, tag: d }), m = einh({ min: 50, woche: w, tag: d });
    assert.equal(l.bloecke.find((b) => b.id === "technik").teile.length, 4); vier++;
    assert.ok(!ids(l).includes("technik2"), "lange Einheit: kein zweiter Block");
    if (m.form !== "technik") { assert.ok(ids(m).includes("technik2")); zwei++; }
    else assert.ok(!ids(m).includes("technik2"), "Technik-Mix hat keinen zweiten Block");
  }
  assert.ok(vier > 50 && zwei > 20);
  for (const min of [30, 50, 70]) { const o = einh({ min, woche: 3 }); assert.ok(!ids(o).includes("technik2")); assert.equal(o.bloecke.find((b) => b.id === "technik").teile.length, 3); }
});

test("Technik-Mix und zweiter Block: keine Übung doppelt, Übung + Kraul über ganze Bahnen, Dauer nahe Plandauer", () => {
  const formen = new Set();
  for (const pool of [25, 50]) for (const min of [45, 50, 60, 75]) for (let d = 0; d < 7; d++) for (let w = 1; w <= 6; w++) {
    const e = einh({ min, pool, woche: w, tag: d }); formen.add(e.form);
    const alle = e.bloecke.filter((b) => ["technik", "technik2"].includes(b.id) || (b.id === "haupt" && e.form === "technik")).flatMap((b) => b.teile.map((t) => t.uebung));
    assert.equal(new Set(alle).size, alle.length, `Übung doppelt ${pool} ${min} ${w} ${d}`);
    for (const b of e.bloecke.filter((x) => x.id === "technik2" || (x.id === "haupt" && e.form === "technik"))) for (const t of b.teile) {
      assert.equal(t.m, 25); assert.ok(t.zuende_m >= 25); assert.equal((t.m + t.zuende_m) % pool, 0, "ganze Bahnen"); assert.ok(t.uebung);
    }
    assert.ok(Math.abs(e.dauer_s / 60 - min) <= 15, `${e.form} ${min} -> ${Math.round(e.dauer_s / 60)}`);
  }
  assert.deepEqual([...formen].sort(), ["kurz", "pyramide", "serie", "technik"]);
});

test("vier Formen: je zwei Tage hintereinander (auch Jahreswechsel) und Di/Do/So verschieden", () => {
  for (let w = 1; w <= 53; w++) {
    const f = (ww, d) => einh({ min: 60, woche: ww, tag: d }).form, F = []; for (let d = 0; d < 7; d++) F.push(f(w, d));
    for (let d = 0; d < 6; d++) assert.notEqual(F[d], F[d + 1], `Woche ${w} Tag ${d}`);
    assert.equal(new Set([F[1], F[3], F[6]]).size, 3);
    assert.notEqual(F[6], f(w + 1, 0));
  }
  for (const letzte of [52, 53]) assert.notEqual(einh({ min: 60, woche: letzte, tag: 6 }).form, einh({ min: 60, woche: 1, tag: 0 }).form);
});

test("Garmin: Technik im Schwimmen und Technik-Mix tragen Übung und «dann … m Kraul», Meter und ganze Bahnen stimmen", () => {
  for (const pool of [25, 50]) for (const min of [50, 60]) for (let d = 0; d < 7; d++) {
    const S = einh({ min, pool, woche: 5, tag: d }), g = V66.garminSchwimm(S, "rpe");
    assert.ok(!g.fehler, g.fehler);
    const flach = (L) => L.flatMap((s) => (s.type === "RepeatGroupDTO" ? flach(s.workoutSteps) : [s]));
    const F = flach(g.workoutSteps || g.steps || g.workout?.workoutSegments?.[0]?.workoutSteps || []);
    for (const s of F) { assert.ok(s.description.length <= 100); if (s.endCondition.conditionTypeKey === "distance") assert.equal(s.endConditionValue % pool, 0); }
    if (S.form === "technik") assert.ok(F.some((s) => /dann \d+ m Kraul/.test(s.description)), "Mix-Schritt mit Kraul");
  }
});
