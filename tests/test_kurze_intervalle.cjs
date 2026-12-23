/* V9.99.148 kurze-intervalle-1.0 (Silas 23.12.2026: «kurze Intervalle müssen höher angesetzt werden als lange»): VO2max-Intervalle bis 90 s bekommen höhere Ziele als lange, die langen bleiben, wie sie waren.
   Alle Zonen sind erfunden; geprüft werden Verhältnisse, keine festen Watt. Aufruf: node --test tests/test_kurze_intervalle.cjs */
"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const V64 = require("../js/v64.js"), V66 = require("../js/v66.js"), V73 = require("../js/v73.js"), V83 = require("../js/v83.js"), WS = require("../js/wissen.js");
const R = (p) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const zonen = (g, bis5) => g.concat([null]).map((x, i) => ({ z: "Z" + (i + 1), von: i ? g[i - 1] : null, bis: i < g.length ? g[i] : bis5 || null }));
const Z1 = 153, Z5 = 263;      // erfunden, bewusst krumm
const SK = { rad_w: zonen([Z1, 207, 251, Z5]), rad_hf: zonen([120, 138, 156, 165]), lauf_pace: zonen([380, 330, 290, 270]), lauf_hf: zonen([128, 146, 162, 172]) };
const E = (id, dauer, mehr) => V66.einheit(Object.assign({ uid: "u", vorlage: id, dauer, quelle: "eigen" }, mehr || {}), {});
const flach = (S) => S.flatMap((s) => (s.workoutSteps ? Array(s.numberOfIterations).fill(flach(s.workoutSteps)).flat() : [s]));
const garmin = (e, sk) => { const g = V66.garminWorkout(e, sk || SK, { uid: "u", date: "2026-12-29" }); assert.equal(g.fehler, undefined); return flach(g.workout.workoutSegments[0].workoutSteps); };
const hart = (e, sk) => garmin(e, sk).filter((s) => /VO2max/.test(s.description));
const mitte = (s) => (s.targetValueOne + s.targetValueTwo) / 2;
const zwift = (e, sk) => { const t = V66.zwiftText(e, sk || SK, { ftp: 100 }); assert.equal(t.fehler, undefined); return t.text.split("\n").map((z) => /^- (\S+) (\d+)%/.exec(z)).filter(Boolean).map((m) => [m[1], +m[2]]); };   // FTP 100: Prozent = Watt
const schritte = (e) => V73.flach(V73.ausTeilen(e, () => null));
const TL = (e) => V66.schaetzung(e, V66.bezug(SK, null, null)).tl;
const KURZ_RAD = [["rad_vo2", 60], ["rad_vo2", 50], ["rad_vo2_4020", 60], ["rad_vo2_4020", 50]], LANG_LAUF = [["lauf_vo2", 50], ["lauf_vo2", 35], ["lauf_vo2_5x3", 50], ["lauf_vo2_4x5", 55], ["lauf_vo2_tempo", 90]];

test("Rad: 30/15 und 40/20 liegen höher als 4 × 5 min (111–118 % vom Beginn von Z5), 4 × 5 min bleibt genau wie vorher", () => {
  const lang = hart(E("rad_vo2_4x5", 60)); assert.ok(lang.length === 4 && lang.every((s) => s.targetValueOne === Z5 && s.targetValueTwo === V64.z5Oben("rad", Z5)));
  for (const [id, d] of KURZ_RAD) { const L = hart(E(id, d)); assert.ok(L.length >= 20, id);
    for (const s of L) { assert.ok(Math.abs(s.targetValueOne / Z5 - 1.11) < 0.012 && Math.abs(s.targetValueTwo / Z5 - 1.18) < 0.012, `${id} ${s.targetValueOne}–${s.targetValueTwo}`); assert.equal(s.targetValueOne % 5, 0); assert.ok(mitte(s) > mitte(lang[0])); } }
  assert.equal(V64.ziel("vo2", "rad", SK), `${Z5}–${V64.z5Oben("rad", Z5)} W · Puls über 165 (steigt verzögert)`, "ohne Angabe wie bisher");
});
test("Laufen: 30/30 ist schneller als jede lange Form (Mitte 3 bis 5 %), die langen bleiben genau wie vorher", () => {
  const k = hart(E("lauf_vo2_3030", V64.einheit("lauf_vo2_3030", {}).dauer)); assert.equal(k.length, 24);
  for (const [id, d] of LANG_LAUF) { const L = hart(E(id, d)); assert.ok(L.length >= 2, id);
    for (const s of L) { assert.ok(Math.abs(1000 / s.targetValueOne - 270) < 0.2 && Math.abs(1000 / s.targetValueTwo - 270 / 1.15) < 0.2, id); const q = mitte(k[0]) / mitte(s); assert.ok(q >= 1.03 && q <= 1.05, `${id} ${q}`); assert.ok(k[0].targetValueOne > s.targetValueOne); } }
});
test("Einheit-Seite, Garmin und Zwift zeigen denselben Bereich; Zwift nimmt die Mitte", () => {
  for (const [id, d] of KURZ_RAD.concat([["rad_vo2_4x5", 60]])) { const e = E(id, d), g = hart(e)[0], s = schritte(e).filter((x) => x.key === "vo2");
    for (const x of s) assert.equal(V73.ziel("vo2", "rad", SK, null, "leistung", null, x.kurz), `${g.targetValueOne}–${g.targetValueTwo} W`, id);
    assert.ok(g.description.includes(`${g.targetValueOne}–${g.targetValueTwo} W`)); const z = zwift(e).filter((x) => ["40s", "30s", "5m"].includes(x[0]) && x[1] > Z5); assert.ok(z.length && z.every((x) => Math.abs(x[1] - mitte(g)) <= 1), `${id} ${JSON.stringify(z)}`); }
  const e = E("lauf_vo2_3030", 50), g = hart(e)[0], mm = (v) => { const s = Math.round(1000 / v); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
  assert.equal(V73.ziel("vo2", "lauf", SK, null, "pace", null, schritte(e).find((x) => x.key === "vo2").kurz), `${mm(g.targetValueOne)}–${mm(g.targetValueTwo)}/km`);
  assert.match(R("js/v73-ui.js"), /V73\(\)\.ziel\(s\.key, X\.sport, X\.sk, X\.css, X\.metrik, X\.e && X\.e\.klasse, s\.kurz\)/, "die Seite reicht das Merkmal weiter");
  assert.match(V83.zieleZeilen(E("rad_vo2_4020", 50), SK).join(" "), new RegExp(`${hart(E("rad_vo2_4020", 50))[0].targetValueOne}–`), "auch der Coach nennt den höheren Bereich");
});
test("Pausen zwischen kurzen Intervallen rund 80 % der Obergrenze von Z1; Serienpausen und Pausen langer Intervalle wie vorher", () => {
  const alt = Math.round(((V66.RAMPE.watt_von + V66.RAMPE.watt_aus) / 2) * Z1);
  for (const [id, sek] of [["rad_vo2", "15s"], ["rad_vo2_4020", "20s"]]) { const Z = zwift(E(id, 60)), p = Z.filter((x) => x[0] === sek), s = Z.filter((x) => x[0] === "3m");
    assert.ok(p.length && p.every((x) => x[1] === Math.round(0.8 * Z1)), JSON.stringify(p)); assert.ok(s.length && s.every((x) => x[1] === alt), JSON.stringify(s)); }
  assert.ok(zwift(E("rad_vo2_4x5", 60)).filter((x) => x[0] === "2m30s").every((x) => x[1] === alt));
  const e = E("rad_vo2_4020", 60), p = schritte(e).filter((x) => x.key === "pause"); assert.ok(p.length === 30 && p.every((x) => x.kurz)); assert.equal(V73.ziel("pause", "rad", SK, null, "leistung", null, true), `rund ${Math.round((0.8 * Z1) / 5) * 5} W`); assert.equal(V73.ziel("pause", "rad", SK, null, "leistung"), `unter ${Z1} W`);
  const g = garmin(e).filter((s) => s.endConditionValue === 20); assert.ok(g.length === 30 && g.every((s) => /rund \d+ W/.test(s.description) && s.targetValueOne === undefined), "auf der Uhr als Text, ohne Alarm");
});
test("Grenze 90 s: das Ziel folgt der Dauer; ein kurzer Antritt direkt nach einem Block zählt nicht als kurzes Intervall", () => {
  const T = (min, p) => [["z1", 5], ["z2", 10]].concat(...Array.from({ length: 6 }, () => [["vo2", min], ["pause", p]]), [["z1", 5]]), m = (min, p) => { const M = V64.kurzMarken(T(min, p)); return [M[2], M[3]]; };
  for (const s of [10, 30, 40, 60, 75, 90]) assert.deepEqual(m(s / 60, 0.5), [true, true], `${s} s`); for (const s of [91, 120, 180, 300]) assert.deepEqual(m(s / 60, 0.5), [false, false], `${s} s`);
  const e = E("rad_vo2_4020", 60), l = Object.assign({}, e, { teile: e.teile.map((t) => (t[0] === "vo2" ? ["vo2", 3] : t)) }); assert.ok(mitte(hart(e)[0]) > mitte(hart(l)[0])); assert.equal(hart(l)[0].targetValueOne, Z5, "40 s auf 3 min geändert: Ziel der langen");
  assert.equal(schritte(l).find((x) => x.key === "vo2").kurz, undefined);
  const s = E("lauf_sweet_vo2", 80), h = hart(s); assert.ok(h.length >= 2 && h.every((x) => x.endConditionValue === 30 && Math.abs(1000 / x.targetValueOne - 270) < 0.2), "30 s am Ende eines Schwellenblocks: Ziel wie bisher");
  const p = E("rad_vo2_4020", 60, { pausen: 100 }); assert.ok(p.teile.some((t) => t[0] === "pause" && t[1] < 0.3)); assert.equal(hart(p)[0].targetValueOne, hart(e)[0].targetValueOne, "kürzere Pausen ändern das Ziel nicht");
});
test("geplante Last rechnet mit den neuen Werten: kurze Formen etwas höher, alle anderen genau wie vorher; Laufdistanz passt zum Tempo", () => {
  const B = V66.bezug(SK, null, null), ohne = Object.assign({}, B, { rad: Object.assign({}, B.rad, { kurz: null }), lauf: Object.assign({}, B.lauf, { kurz: null }) }), alt = (e) => V66.schaetzung(e, ohne);
  for (const [id, d] of KURZ_RAD) assert.ok(TL(E(id, d)) > alt(E(id, d)).tl, id); const k = E("lauf_vo2_3030", 50); assert.ok(V66.schaetzung(k, B).km > alt(k).km);
  for (const [id, d] of LANG_LAUF.concat([["rad_vo2_4x5", 60], ["rad_schwelle", 80], ["rad_locker", 90], ["lauf_sweet_vo2", 80]])) assert.deepEqual(V66.schaetzung(E(id, d), B), alt(E(id, d)), id);
});
test("Standarddauer einer harten Einheit ergibt immer ihre volle Fassung (30/30 hatte mit 50 min nur eine statt zwei Serien)", () => {
  const n = (e) => e.teile.filter((t) => ["vo2", "z3", "z3o", "css"].includes(t[0])).length;
  for (const id of Object.keys(V64.BAUSTEINE)) { const b = V64.BAUSTEINE[id], B = V66.bereich(id); if (b.art !== "schluessel" || b.dyn || b.fix || !B || B.fest) continue; assert.equal(n(E(id, B.std)), n(V64.einheit(id, {})), id); }
});
test("Ohne Zonenprofil weiterhin kein Ziel und kein geratener Wert; geschlossenes Z5: kurz bleibt über lang", () => {
  assert.match(V66.zwiftText(E("rad_vo2_4020", 60), { rad_w: [] }, { ftp: 250 }).fehler, /Zonenprofil/); assert.equal(V64.ziel("vo2", "rad", {}, null, null, true), null); assert.equal(V66.garminZiel("vo2", "lauf", {}, null, true), null); assert.equal(V73.ziel("pause", "rad", {}, null, "leistung", null, true), null);
  for (const bis of [280, 300, 340, 380]) { const sk = { rad_w: zonen([Z1, 207, 251, Z5], bis) }, a = V66.garminZiel("vo2", "rad", sk), b = V66.garminZiel("vo2", "rad", sk, null, true); assert.equal(a.hi, bis); assert.ok(b.lo + b.hi > a.lo + a.hi && b.lo < b.hi, `${bis}: ${b.lo}–${b.hi}`); }
});
test("Erste kurze Rad-Einheit mit den höheren Werten: 2 Serien; danach 3, ausser der letzte Satz fällt ab", () => {
  const A = (date, name, wk) => ({ date, name, sport: "rad", dur: 3000, mv: 3000, wk }), S = (w1, w2) => ({ schritte: [].concat(...[w1, w2].map((w) => Array.from({ length: 20 }, (_, i) => (i % 2 ? { typ: "erholung", ist_s: 20, w: 140 } : { typ: "intervall", ist_s: 40, w })).concat([{ typ: "erholung", ist_s: 180, w: 130 }]))) });
  const D = V64.KURZ.seit; assert.equal(V64.kurzErst([]), true); assert.equal(V64.kurzErst([A("2026-12-23", "VO2max 40/20")]), true, "vor der Änderung zählt nicht");
  assert.equal(V64.kurzErst([A(D, "Zwift - Intervals icu: VO2max 40/20")]), false); assert.equal(V64.kurzErst([A(D, "VO2max 4 × 5 min")]), true); assert.equal(V64.kurzErst([Object.assign(A(D, "VO2max 30/15"), { dur: 900, mv: 900 })]), true, "abgebrochen zählt nicht");
  assert.equal(V64.kurzErst([A(D, "VO2max 30/15", S(300, 296))]), false); assert.equal(V64.kurzErst([A(D, "VO2max 30/15", S(300, 270))]), true, "zweiter Satz fällt ab"); assert.equal(V64.kurzErst([A(D, "VO2max 30/15", S(300, 270)), A(V64.addDays(D, 7), "VO2max 40/20", S(300, 298))]), false);
  assert.equal(V64.kurzErst([], "2026-12-21"), false, "die laufende Woche vor der Umstellung bleibt"); assert.equal(V64.kurzErst([], "2026-12-28"), true); assert.equal(V64.kurzErst([A("2026-12-31", "VO2max 40/20")], "2026-12-28"), true, "die Woche ändert sich nicht, sobald gefahren ist"); assert.equal(V64.kurzErst([A("2026-12-31", "VO2max 40/20")], "2027-01-04"), false);
  const w = (o) => { const L = []; for (let k = 0; k < 9; k++) for (const t of V64.woche(Object.assign({ woche: V64.addDays("2027-01-04", 7 * k), stunden: 11, modell: "polarisiert", abwechslung: true, phase: "Grundlage" }, o)).tage) for (const e of t.einheiten) if (e.sport === "rad" && /^rad_vo2/.test(e.id)) L.push(e); return L; };
  const a = w({ kurzErst: true }), b = w({}); assert.ok(a.some((e) => e.id === "rad_vo2") && a.some((e) => e.id === "rad_vo2_4020"));
  for (const e of a.filter((x) => x.id !== "rad_vo2_4x5")) { assert.equal(e.dauer, 50); assert.match(e.ablauf.join(" "), /2 Serien/); assert.match(e.ablauf.join(" "), /höheren Werten/); } assert.ok(a.filter((x) => x.id === "rad_vo2_4x5").every((e) => e.dauer === 60)); assert.ok(b.every((e) => e.dauer === 60));
  assert.match(R("js/v64-ui.js"), /kurzErst: /, "die Seite gibt es der Woche mit");
});
test("Texte: Wissen und Anleitung nennen kurz höher als lang als eigene Festlegung; keine festen Watt im Code", () => {
  const K = JSON.stringify(WS.KAPITEL || WS); assert.match(K, /kurze-intervalle-1\.0/); assert.match(R("docs/anleitung/plan.md"), /kurze-intervalle-1\.0/); assert.equal(V64.VERSIONS.kurz, "kurze-intervalle-1.0");
  assert.ok(V73.BLOCK_TEXT.vo2_kurz && V73.ausTeilen(E("rad_vo2_4020", 60), () => null).some((b) => b.typ === "b" && JSON.stringify(b).includes(V73.BLOCK_TEXT.vo2_kurz)));
});
