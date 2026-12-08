/* V9.93.0 (Silas 8.12.2026: «falls noch was offen ist, kannst du das fertig machen», offen 293 b und c; Trainingsregeln von Claude):
   (1) wiedereinstieg-1.1: eine Pause, die über den Montag reicht (Tage der Woche davor von Hand auf «keine Zeit»), gilt wie eine Pause innerhalb der Woche.
   (2) rhythmus-ohne-rennen-1.0: ohne kommendes A-/B-Rennen bleibt jede vierte Woche eine Erholungswoche.
   Alles mit erfundenen Daten. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { simulator, addDays } = require("./sim/lauf.cjs");
const V64 = require("../js/v64.js");
const V66 = require("../js/v66.js");

const MO = "2027-01-04", d = (i) => addDays(MO, i);
const ein = (id, dauer) => V64.einheit(id, { d: dauer });
const mk = (W) => W.map((L, i) => ({ date: d(i), wt: "", ruhetag: false, fest: false, einheiten: L.map((x) => ein(x[0], x[1])) }));
const W = [[["rad_vo2", 60]], [["lauf_locker", 40]], [["rad_locker", 60]], [["schwimm_locker", 45]], [["lauf_locker", 40]], [["rad_locker", 90]], []];
const woche = { min: 180, sport: null, quelle: "standard" }, weg = { min: 0, sport: null, quelle: "tag" };
const verf = (davor) => (ds) => { const i = Math.round((Date.parse(ds) - Date.parse(MO)) / 864e5); return i < 0 ? (davor[i] || woche) : woche; };
const hartAm = (r, i) => r.tage[i].einheiten.some((e) => V66.hart(e) && (e.sport === "rad" || e.sport === "lauf"));
const lauf = (davor, opt) => V66.verteilen(mk(W), verf(davor), opt || {});

test("Versionen", () => {
  assert.equal(V66.VERSIONS.wiedereinstieg, "wiedereinstieg-1.1");
  assert.equal(V64.VERSIONS.rhythmusohne, "rhythmus-ohne-rennen-1.0");
});

test("wiedereinstieg-1.1: Ferien über das Wochenende – am Montag danach nichts Hartes, die Einheit kommt später in der Woche", () => {
  const r = lauf({ "-4": weg, "-3": weg, "-2": weg, "-1": weg });
  assert.ok(!hartAm(r, 0) && !hartAm(r, 1), "die ersten zwei Tage locker");
  assert.ok([2, 3, 4, 5, 6].some((i) => hartAm(r, i)), "die harte Einheit fällt nicht weg");
  assert.match(JSON.stringify(V66.verteilText(r.protokoll)), /Wiedereinstieg nach der Pause/);
});

test("wiedereinstieg-1.1: freie Tage der Standardwoche, nur zwei freie Tage oder ein Training am Sonntag sind keine Pause", () => {
  const std = { min: 0, sport: null, quelle: "standard" };
  assert.ok(hartAm(lauf({ "-3": std, "-2": std, "-1": std }), 0), "Standardwoche: jede Woche gleich, keine Pause");
  assert.ok(hartAm(lauf({ "-2": weg, "-1": weg }), 0), "zwei Tage genügen nicht");
  const sonntag = { vorher: [ein("lauf_locker", 40)] };
  assert.ok(hartAm(lauf({ "-3": weg, "-2": weg, "-1": weg }, sonntag), 0), "am Sonntag trainiert, davor nur zwei Tage weg");
  const r = lauf({ "-4": weg, "-3": weg, "-2": weg }, sonntag);
  assert.ok(!hartAm(r, 0) && hartAm(r, 1), "am Sonntag wieder angefangen: Montag ist der zweite lockere Tag, Dienstag darf hart sein");
});

test("rhythmus-ohne-rennen-1.0: ab dem letzten Rennen Woche 5, 9, 13; mit kommendem Rennen nie; ohne Rennen jede vierte Woche", () => {
  const w = (n) => addDays(MO, 7 * n), alt = [{ date: addDays(MO, 6), prio: "A" }];     // Rennen am Sonntag der Woche 0
  assert.deepEqual(Array.from({ length: 14 }, (_, n) => n).filter((n) => V64.ohneRennenErholung(alt, w(n))), [5, 9, 13]);
  const kommend = alt.concat({ date: w(30), prio: "B" });
  assert.equal(Array.from({ length: 14 }, (_, n) => n).some((n) => V64.ohneRennenErholung(kommend, w(n))), false);
  const frei = Array.from({ length: 12 }, (_, n) => n).filter((n) => V64.ohneRennenErholung([], w(n)));
  assert.equal(frei.length, 3);
  assert.deepEqual(frei.map((n) => n - frei[0]), [0, 4, 8]);
  assert.deepEqual(Array.from({ length: 12 }, (_, n) => n).filter((n) => V64.ohneRennenErholung([{ date: w(0), prio: "C" }], w(n))), frei, "C-Rennen zählen nicht");
});

test("rhythmus-ohne-rennen-1.0 auf der Seite: ohne Rennen ist jede vierte Woche eine Erholungswoche mit weniger Stunden", async () => {
  const sim = simulator({ start: "2026-11-30" });
  sim.D.config.races = [];
  await sim.tage("2026-11-30", 1);
  const K = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => sim.S.kontext(addDays("2026-11-30", 7 * n)).wPlan);
  const erh = K.filter((k) => k.erholung), last = K.filter((k) => !k.erholung);
  assert.equal(erh.length, 2, JSON.stringify(K.map((k) => [k.woche, k.erholung, k.stunden])));
  assert.ok(Math.max(...erh.map((k) => k.stunden)) < Math.min(...last.map((k) => k.stunden)));
});

test("Mit kommendem Rennen ändert sich nichts am Saisonplan (Erholung kommt aus der Saison)", async () => {
  const sim = simulator({ start: "2026-11-30" });
  sim.D.config.races = [{ date: "2027-06-27", prio: "A", name: "Testrennen", short: "TR" }];
  await sim.tage("2026-11-30", 1);
  const k = sim.S.kontext("2026-12-14").wPlan;
  const S = sim.win.AN.saison("2026-11-30", sim.D.config.races), s = S.wochen.find((x) => x.woche === "2026-12-14");
  assert.equal(!!k.erholung, !!s.erholung);
});

test("Trainingslager nach dem letzten Rennen steht schon in der Vorschau (mehr Stunden)", async () => {
  const V75 = require("../js/v75.js");
  const sim = simulator({ start: "2026-11-30" });
  sim.D.config.races = [{ date: "2026-12-13", prio: "A", name: "Testrennen", short: "TR" }];
  await sim.tage("2026-11-30", 1);
  const stunden = () => sim.S.kontext("2027-01-11").wPlan.stunden, ohne = stunden();
  sim.D.plan_einstellungen.push(V75.eintrag("pe-lager", { liste: [{ von: "2027-01-11", bis: "2027-01-17", umfang: 140 }] }, "2026-11-30T07:00:00Z", null));
  sim.S.neu();
  assert.ok(stunden() > ohne, `${ohne} → ${stunden()}`);
});
