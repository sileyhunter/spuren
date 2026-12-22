/* V9.99.135 trittfrequenz-1.0 und vo2max-lang-1.0 (Silas 20.12.2026: Trittfrequenz-Einheiten fürs Rad, lange VO2max-Intervalle fürs Laufen). Alles erfunden. */
"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const V64 = require("../js/v64.js"), V66 = require("../js/v66.js"), V73 = require("../js/v73.js"), V74 = require("../js/v74.js"), V94 = require("../js/v94.js"), WS = require("../js/wissen.js");
const SK = { rad_w: [{ z: "Z1", von: null, bis: 160 }, { z: "Z2", von: 160, bis: 200 }, { z: "Z3", von: 200, bis: 240 }, { z: "Z4", von: 240, bis: 257 }, { z: "Z5", von: 257, bis: null }],
  rad_hf: [{ z: "Z1", von: null, bis: 120 }, { z: "Z2", von: 120, bis: 138 }, { z: "Z3", von: 138, bis: 156 }, { z: "Z4", von: 156, bis: 165 }, { z: "Z5", von: 165, bis: null }],
  lauf_pace: [{ z: "Z1", von: null, bis: 380 }, { z: "Z2", von: 380, bis: 330 }, { z: "Z3", von: 330, bis: 290 }, { z: "Z4", von: 290, bis: 270 }, { z: "Z5", von: 270, bis: null }] };
const E = (id, dauer, mehr) => V66.einheit(Object.assign({ uid: "u", vorlage: id, dauer, quelle: "eigen" }, mehr || {}), {});
const flach = (S) => S.flatMap((s) => (s.workoutSteps ? Array(s.numberOfIterations).fill(flach(s.workoutSteps)).flat() : [s]));
const schritte = (e) => { const g = V66.garminWorkout(e, SK, { uid: "u", date: "2026-12-29" }); assert.equal(g.fehler, undefined); return flach(g.workout.workoutSegments[0].workoutSteps); };
const mitTf = (e) => e.teile.filter((t) => t[2] && t[2].tf), KAD = { workoutTargetTypeId: 3, workoutTargetTypeKey: "cadence" };

test("Trittfrequenz-Wechsel: Grundlage in Z2, 5-min-Blöcke mit hoher Trittfrequenz, Summe = Dauer, zählt als locker (45–180 min)", () => {
  const B = V66.bereich("rad_tf_wechsel"); assert.deepEqual([B.min, B.max, B.fest], [45, 180, false]);
  let vor = 0; for (let d = B.min; d <= B.max; d += 5) {
    const e = E("rad_tf_wechsel", d), T = mitTf(e); assert.equal(e.teile.reduce((s, t) => s + t[1], 0), d, `${d}`); assert.equal(e.dauer, d);
    assert.ok(e.teile.every((t) => ["z1", "z2"].includes(t[0]) && t[1] > 0)); assert.ok(T.length >= 3 && T.length <= 8 && T.length >= vor, `${d}: ${T.length}`); vor = T.length;
    assert.ok(T.every((t) => t[0] === "z2" && t[1] === 5 && t[2].tf[0] >= 95 && t[2].tf[1] <= 115)); assert.equal(e.minuten.locker, d); assert.equal(V66.hart(e), false); assert.equal(e.art, "locker");
    assert.ok(e.ablauf.join(" ").includes(`${T.length} × 5 min`) && /Trittfrequenz 100–110/.test(e.ablauf.join(" ")));
  }
});
test("Berg-Intervalle: Sweet Spot mit tiefer Trittfrequenz, Schlüsseleinheit bis Schwelle, Hinweis Knie; nur von Hand – die Woche plant keine von beiden", () => {
  const B = V66.bereich("rad_berg"); for (let d = B.min; d <= B.max; d += 5) {
    const e = E("rad_berg", d), T = mitTf(e); assert.ok(Math.abs(e.teile.reduce((s, t) => s + t[1], 0) - d) < 1e-9, `${d}`); assert.ok(T.length >= 2 && T.length <= 6);
    assert.ok(T.every((t) => t[0] === "z3o" && t[2].tf[1] <= 70 && t[2].tf[0] >= 50)); assert.ok(e.minuten.mittel <= 48); assert.equal(V66.hart(e), true);
  }
  assert.match(E("rad_berg", 75).ablauf.join(" "), /Knie/); assert.equal(V64.kappen("rad_berg", "locker"), "rad_locker"); assert.equal(V64.kappen("rad_berg", "schwelle"), "rad_berg");
  for (let k = 0; k < 30; k++) for (const modell of ["polarisiert", "pyramidal", "schwelle"]) { const w = V64.woche({ woche: V64.addDays("2026-12-28", 7 * k), stunden: 11, modell, abwechslung: true, phase: "Grundlage" });
    assert.ok(!w.tage.some((t) => t.einheiten.some((e) => /rad_tf_wechsel|rad_berg/.test(e.id)))); }
  const L = V94.stufen(V66.vorlagen("rad")); assert.ok(L.find((s) => s.k === "grundlage").vorlagen.some((v) => v.id === "rad_tf_wechsel")); assert.ok(L.find((s) => s.k === "sweet").vorlagen.some((v) => v.id === "rad_berg"));
});
test("Export: Trittfrequenz als Nebenziel neben Watt (wie in enduco-Workouts); nach Puls oder RPE nur im Text; Blöcke bleiben getrennt, obwohl alles Z2 ist", () => {
  const e = E("rad_tf_wechsel", 75), S = schritte(e), T = S.filter((s) => s.secondaryTargetType);
  assert.equal(T.length, mitTf(e).length); assert.ok(T.every((s) => JSON.stringify(s.secondaryTargetType) === JSON.stringify(KAD) && s.secondaryTargetValueOne === 100 && s.secondaryTargetValueTwo === 110 && s.endConditionValue === 300 && s.targetValueOne === 160 && s.targetValueTwo === 200));
  assert.ok(T.every((s) => /Trittfrequenz 100–110/.test(s.description))); assert.equal(S.reduce((a, s) => a + s.endConditionValue, 0), 75 * 60);
  for (const metrik of ["puls", "rpe"]) { const P = schritte(E("rad_tf_wechsel", 75, { metrik })); assert.ok(!P.some((s) => s.secondaryTargetType), metrik); assert.equal(P.filter((s) => /Trittfrequenz 100–110/.test(s.description)).length, T.length, metrik); }
  const b = schritte(E("rad_berg", 75)).filter((s) => s.secondaryTargetType); assert.ok(b.length >= 3 && b.every((s) => s.secondaryTargetValueTwo <= 70));
  assert.ok(!schritte(E("rad_locker", 75)).some((s) => s.secondaryTargetType || /Trittfrequenz/.test(s.description)), "andere Einheiten wie bisher");
});
test("Zwift: eigene Trittfrequenz im Text, sonst wie bisher", () => {
  const t = V66.zwiftText(E("rad_tf_wechsel", 75), SK, { ftp: 250 }); assert.equal(t.fehler, undefined); assert.match(t.text, /5m \d+% 100-110rpm/); assert.match(t.text, /Intervalle \d+x/);
  assert.match(V66.zwiftText(E("rad_berg", 75), SK, { ftp: 250 }).text, /8m \d+% 55-65rpm/); assert.match(V66.zwiftText(E("rad_vo2", 60), SK, { ftp: 250 }).text, /90-120rpm/);
});
test("Einheit-Seite: Block «Trittfrequenz-Wechsel» mit Trittfrequenz je Schritt, Pausen als Erholung; Anpassen der Pausen behält die Trittfrequenz", () => {
  const b = V73.ausTeilen(E("rad_tf_wechsel", 75), () => null).find((x) => x.typ === "b"); assert.ok(b && b.wdh >= 3, JSON.stringify(b)); assert.match(b.name, /Trittfrequenz/); assert.ok(b.beschreibung);
  assert.match(b.schritte[0].kad, /100–110/); assert.equal(b.schritte[0].art, "belastung"); assert.equal(b.schritte[1].kad, undefined); assert.equal(b.schritte[1].art, "erholung");
  const e = E("rad_berg", 75, { pausen: 80, ein_min: 20 }); assert.ok(mitTf(e).length >= 3 && mitTf(e).every((t) => t[2].tf[0] === 55));
  assert.match(V73.ausTeilen(e, () => null).find((x) => x.typ === "b").schritte[0].kad, /55–65/);
});
test("VO2max 4 × 5 min (Laufen): 20 min hart, kurze Fassung 2 ×, Titel stimmt; steht ab 4.1.2027 in der Reihe, die Wochen davor bleiben unverändert", () => {
  const e = V64.einheit("lauf_vo2_4x5", {}), k = V64.einheit("lauf_vo2_4x5", { kurz: true }); assert.equal(e.minuten.hart, 20); assert.equal(k.minuten.hart, 10); assert.equal(k.titel, "VO2max 2 × 5 min"); assert.ok(e.dauer <= 55 && k.dauer <= 40);
  assert.ok(e.abc, "mit Lauf-ABC wie die anderen harten Läufe"); assert.equal(V64.kappen("lauf_vo2_4x5", "schwelle"), "lauf_tempo");
  const alt = (mo) => { const n = Math.round((Date.parse(mo) - Date.parse(V64.FORM_START)) / 6048e5) % 3; return ["lauf_vo2", "lauf_vo2_5x3", "lauf_vo2_3030"][n]; };
  for (let i = 0; i < 52; i++) { const mo = V64.addDays("2026-01-05", 7 * i); assert.equal(V64.formFuer("lauf_vo2", mo).id, alt(mo), mo); }
  const neu = Array.from({ length: 24 }, (_, i) => V64.formFuer("lauf_vo2", V64.addDays("2027-01-04", 7 * i)));
  for (const id of V64.FAMILIEN.lauf_vo2) assert.ok(neu.filter((x) => x.id === id).length >= 4, `${id}: ${neu.map((x) => x.id)}`);
  neu.forEach((x, i) => { if (i) assert.notEqual(x.id, neu[i - 1].id); assert.equal(x.vergleich, x.id === "lauf_vo2"); if (i >= 3) assert.equal(x.vergleich, neu[i - 3].vergleich, "jede dritte Woche die Vergleichseinheit"); });
  for (const f of ["rad_vo2", "rad_tempo", "lauf_tempo", "schwimm_css"]) for (let i = 0; i < 40; i++) { const mo = V64.addDays("2026-12-28", 7 * i), F = V64.FAMILIEN[f], n = ((Math.round((Date.parse(mo) - Date.parse(V64.FORM_START)) / 6048e5) % 3) + 3) % 3; assert.equal(V64.formFuer(f, mo).id, F[n === 0 ? 0 : 1 + ((n - 1) % (F.length - 1))], "andere Familien unverändert"); }
});
test("Quellen und Wissen: jede neue Einheit mit Quellen, die es gibt; das Wissen sagt, dass der Nutzen der Trittfrequenz nicht belegt ist", () => {
  for (const id of ["rad_tf_wechsel", "rad_berg", "lauf_vo2_4x5"]) { const b = V64.BAUSTEINE[id]; assert.ok(b.quellen.length); for (const q of b.quellen) assert.ok(WS.QUELLEN[q] && WS.QUELLEN[q].doi, `${id} ${q}`); }
  assert.match(V64.BAUSTEINE.rad_tf_wechsel.zweck + V64.BAUSTEINE.rad_berg.zweck, /nicht belegt|kein(en)? klare/);
});
test("Ampel und Coach: Berg-Intervalle werden bei «vorsichtig» locker, der Trittfrequenz-Wechsel bleibt locker", () => {
  const a = V74.locker(E("rad_berg", 75), {}); assert.ok(a && a.minuten.mittel === 0); const b = V74.locker(E("rad_tf_wechsel", 75), {}); assert.ok(!b || b.minuten.mittel === 0);
});
