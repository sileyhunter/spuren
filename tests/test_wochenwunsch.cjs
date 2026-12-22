/* V9.99.131 wochenwunsch-1.0 (Silas 20.12.2026: «nur donnerstags schwimmen»): Wünsche je Sportart – an welchen Tagen; die Woche hält sich daran. Alles erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const V64 = require("../js/v64.js");
const V92 = require("../js/v92.js");
const MO = "2026-11-30", D = (i) => V64.addDays(MO, i), ALLE = ["schwimm", "rad", "lauf"];
const zeilen = (f) => Array.from({ length: 7 }, (_, i) => Object.assign({ date: D(i), vorbei: false, rennen: false, min: 90, sport: ALLE.slice(), geaendert: false, zurueck: false }, (f && f[i]) || {}));
const tage = (Z, sp) => Z.map((z, i) => (z.sport.includes(sp) ? i : null)).filter((x) => x != null);

test("Lesen: alle Tage = kein Wunsch, keiner = nie, sonst die Tage; Vergangenes, Rennen und Tage ohne Zeit zählen nicht", () => {
  assert.equal(V92.wunschVon(zeilen(), "schwimm"), null);
  assert.deepEqual(V92.wunschVon(zeilen({ 0: { sport: ["rad"] }, 1: { sport: ["rad", "lauf"] } }), "schwimm"), [D(2), D(3), D(4), D(5), D(6)]);
  assert.deepEqual(V92.wunschVon(zeilen().map((z) => Object.assign(z, { sport: ["rad", "lauf"] })), "schwimm"), []);
  assert.equal(V92.wunschVon(zeilen({ 0: { vorbei: true, sport: ["rad"] }, 5: { rennen: true, sport: ["rad"] }, 6: { min: 0, sport: ["rad"] } }), "schwimm"), null);
});

test("Tippen: erster Tipp = nur dieser Tag, weitere kommen dazu, nochmals = weg; der letzte weg = wieder jeden Tag; andere Sportarten bleiben", () => {
  const Z = zeilen();
  V92.wunschTipp(Z, "schwimm", D(3)); assert.deepEqual(tage(Z, "schwimm"), [3]); assert.deepEqual(tage(Z, "rad"), [0, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(Z.map((z) => z.geaendert), [true, true, true, false, true, true, true], "nur geänderte Tage werden gespeichert");
  V92.wunschTipp(Z, "schwimm", D(1)); assert.deepEqual(tage(Z, "schwimm"), [1, 3]);
  V92.wunschTipp(Z, "schwimm", D(3)); assert.deepEqual(tage(Z, "schwimm"), [1]);
  V92.wunschTipp(Z, "schwimm", D(1)); assert.deepEqual(tage(Z, "schwimm"), [0, 1, 2, 3, 4, 5, 6]); assert.equal(V92.wunschVon(Z, "schwimm"), null);
  assert.ok(Z.every((z) => z.sport.join() === ALLE.join()), "Reihenfolge der Sportarten bleibt");
  // gesperrt für den Finger: vergangen, Rennen, ohne Zeit
  const V = zeilen({ 0: { vorbei: true }, 5: { rennen: true }, 6: { min: 0 } }), vor = JSON.stringify(V);
  for (const i of [0, 5, 6]) V92.wunschTipp(V, "rad", D(i)); assert.equal(JSON.stringify(V), vor);
});

test("Gar nicht: nochmals tippen hebt es auf; ein Tag ohne Sportart behält seine Zeit und heisst «Kein Training»", () => {
  const Z = zeilen({ 4: { sport: ["schwimm"], min: 60 } });
  V92.wunschNie(Z, "schwimm"); assert.deepEqual(tage(Z, "schwimm"), []); assert.deepEqual(V92.wunschVon(Z, "schwimm"), []);
  assert.deepEqual([Z[4].sport, Z[4].min], [[], 60]); assert.deepEqual(V92.wunschOhne(Z), [D(4)]);
  V92.wunschNie(Z, "schwimm"); assert.equal(V92.wunschVon(Z, "schwimm"), null); assert.deepEqual(V92.wunschOhne(Z), []);
  V92.wunschNie(Z, "schwimm"); V92.wunschTipp(Z, "schwimm", D(2)); assert.deepEqual(tage(Z, "schwimm"), [2], "nach «gar nicht» ein Tag = nur dieser");
});

test("Text: jeden Tag möglich · nur Do · nur Di und Do · diese Woche nicht (Standard: nie)", () => {
  assert.deepEqual([null, [D(3)], [D(1), D(3)], [D(1), D(3), D(6)], []].map((w) => V92.wunschText(w, "woche")), ["jeden Tag möglich", "nur Do", "nur Di und Do", "nur Di, Do und So", "diese Woche nicht"]);
  assert.equal(V92.wunschText([], "standard"), "nie");
});

/* ---------- ganze Seite: die Woche hält den Wunsch ein ---------- */
const { simulator, addDays } = require("./sim/lauf.cjs");
const START = "2026-11-30", W3 = "2026-12-14";
test("Seite: jeder Wunsch (Sportart × Tag, zwei Tage, gar nicht) gilt für alles, was die Seite plant; Rückgängig stellt Woche und Tage wieder her", async () => {
  const sim = simulator({ start: START }); await sim.tage(START, 14); sim.S.tag(W3, "07:00");
  const U = sim.win.V66UI, V = sim.win.V66, TG = Array.from({ length: 7 }, (_, i) => addDays(W3, i)), plan = (d) => sim.plan(d).plan;
  const text = () => TG.map((d) => plan(d).map((x) => `${x.id}/${x.dauer}`).sort().join("+"));
  const wuensche = []; for (const sp of ALLE) { for (let i = 0; i < 7; i++) wuensche.push([sp, [i]]); wuensche.push([sp, [1, 4]], [sp, []]); }
  let drin = 0;
  for (const [sp, W] of wuensche) {
    const vor = text(), K = sim.plan(W3).K, Z = TG.map((d) => { const v = K.verf ? K.verf(d) : null; return { date: d, vorbei: false, rennen: false, min: v && v.min != null ? v.min : 120, sport: v && Array.isArray(v.sport) && v.sport.length ? v.sport.slice() : ALLE.slice(), geaendert: false }; });
    if (W.some((i) => Z[i].min === 0)) { V92.wunschTipp(Z, sp, TG[W[0]]); assert.ok(!Z.some((z) => z.geaendert), "Tag ohne Trainingszeit: nichts zu wählen"); continue; }
    if (!W.length) V92.wunschNie(Z, sp);
    else { V92.wunschTipp(Z, sp, TG[W[0]]); for (const i of W.slice(1)) V92.wunschTipp(Z, sp, TG[i]); }
    const jetzt = new Date(Date.parse(W3 + "T06:00:00Z")).toISOString(), vf = Z.filter((z) => z.geaendert).map((z) => V.vfEintrag({ date: z.date }, { min: z.min, sport: z.sport.length === 3 ? null : z.sport.slice() }, jetzt));
    for (const e of vf) assert.equal(V.vfPruefen(e), null, JSON.stringify(e));
    assert.equal(await U.planen(W3, { vf }), null, `${sp} ${W}`); sim.S.neu();
    TG.forEach((d, i) => { for (const x of plan(d)) if (x.sport === sp && x.art !== "test" && !x.test) { assert.ok(W.includes(i), `${sp} ${W}: ${x.titel} am ${d}: ${text()}`); drin++; } });
    if (W.length) assert.ok(TG.some((d) => plan(d).some((x) => x.sport === sp)), `${sp} ${W}: die Sportart steht an ihrem Tag, auch wenn dort vorher etwas anderes stand: ${text()}`);
    for (const d of TG) assert.ok(plan(d).filter((x) => x.art !== "koppel").length <= 2, `${d}: ${text()}`);
    assert.equal(await U.rueckgaengig(), null); sim.S.neu();
    assert.deepEqual(text(), vor, `zurück nach ${sp} ${W}`);
  }
  assert.ok(drin >= 12, String(drin));
});
