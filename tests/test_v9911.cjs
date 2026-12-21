/* V9.91.1 szenarien-1.0 (Szenarien-Test 8.12.2026): Rennen im Wochenplan (nach-rennen-1.0, rennwoche-2.0), Umplanen kennt den Renntag, keine zweite harte Einheit
   neben einer langen, Kacheln «Wochenstunden» ohne abgeschnittene Beschriftung. Alles mit erfundenen Daten (Simulator). */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { simulator, addDays } = require("./sim/lauf.cjs");
const V64 = require("../js/v64.js");
const V6 = require("../js/v6.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const START = "2026-11-30", W = "2026-12-14";
const rennen = (date, prio, name) => ({ date, prio, name: name || "Testrennen " + prio, short: name || "TR" + prio });
const einheiten = (t) => Array.from(t.einheiten || []);   // Array.from: die Listen kommen aus dem Kontext des Simulators
const hart = (e) => e.schluessel || e.art === "schluessel_s";
const hartLand = (e) => hart(e) && (e.sport === "rad" || e.sport === "lauf");
async function mit(races) {
  const sim = simulator({ start: START });
  sim.D.config.races = races;
  await sim.tage(START, 1);
  return sim;
}
const woche = (sim, mo) => sim.S.kontext(mo).wPlan;
const tag = (sim, d) => woche(sim, V64.montag(d)).tage.find((t) => t.date === d);

test("nach-rennen-1.0: Stufen nach A- und B-Rennen, C zählt nicht", () => {
  assert.equal(V64.nachRennen([rennen("2026-12-13", "A")], W).stufe, "frei");
  assert.equal(V64.nachRennen([rennen("2026-12-06", "A")], W).stufe, "leicht");
  assert.equal(V64.nachRennen([rennen("2026-12-13", "B")], W).stufe, "leicht");
  assert.equal(V64.nachRennen([rennen("2026-12-13", "C")], W), null);
  assert.equal(V64.nachRennen([rennen("2026-11-22", "A")], W), null);
});

test("Ein ausdrücklich als C eingetragenes Rennen wird nie zum A-Rennen", () => {
  const P = V6.rennenPrio([rennen("2026-12-20", "C")]);
  assert.deepEqual(P.map((r) => r.prio), ["C"]);
});

test("Woche nach dem A-Rennen: nichts Hartes, nichts Langes", async () => {
  const sim = await mit([rennen("2026-12-13", "A"), rennen("2027-06-27", "A", "Spaeter")]);
  const w = woche(sim, W);
  const E = Array.from(w.tage).flatMap(einheiten);
  assert.deepEqual(E.filter(hart).map((e) => e.titel), []);
  assert.deepEqual(E.filter((e) => e.art === "lang").map((e) => e.titel), []);
  assert.ok(w.hinweise.some((h) => /Woche nach TRA: Erholung/.test(h)), w.hinweise.join("|"));
});

test("Zwei Rennen in einer Woche: ein C am Mittwoch räumt die Woche des A-Rennens nicht leer, das A-Rennen steht als Rennen", async () => {
  const sim = await mit([rennen("2026-12-16", "C"), rennen("2026-12-20", "A")]);
  assert.equal(tag(sim, "2026-12-20").rennen.prio, "A");
  assert.equal(tag(sim, "2026-12-16").rennen.prio, "C");
  assert.ok(einheiten(tag(sim, "2026-12-19")).some((e) => e.art === "aktivierung"));
});

test("Nur ein C-Rennen: normale Woche, nur direkt davor und danach nichts Hartes oder Langes", async () => {
  const sim = await mit([rennen("2026-12-19", "C")]);
  const w = woche(sim, W);
  assert.ok(Array.from(w.tage).flatMap(einheiten).some(hart), "die Woche wird normal trainiert");
  for (const d of ["2026-12-18", "2026-12-20"]) assert.deepEqual(einheiten(tag(sim, d)).filter((e) => hart(e) || e.art === "lang").map((e) => e.titel), [], d);
});

test("C-Rennen-Woche richtet sich weiter nach der Verfügbarkeit (auch direkt neben dem Rennen)", async () => {
  const sim = await mit([rennen("2026-12-20", "C")]);
  for (let i = 0; i < 6; i++) await sim.verfuegbarkeit({ date: addDays(W, i) }, { min: 0, sport: null });
  for (let i = 0; i < 6; i++) assert.deepEqual(einheiten(tag(sim, addDays(W, i))).filter((e) => e.art !== "kurs" && e.sport !== "kraft").map((e) => e.titel), [], addDays(W, i));
});

test("Rennen am Montag: am Wochenende davor Ruhetag und Aktivierung statt vollem Training", async () => {
  const sim = await mit([rennen("2026-12-21", "A")]);
  assert.deepEqual(einheiten(tag(sim, "2026-12-19")), []);
  const vor = einheiten(tag(sim, "2026-12-20"));
  assert.equal(vor[0].art, "aktivierung");
  assert.ok(vor.slice(1).every((e) => e.sport === "schwimm" && e.dauer <= 15), "höchstens dazu ein kurzes lockeres Schwimmen (V9.99.122 rennwoche-haeufigkeit-1.0)");
  assert.ok(vor.length <= 2);
});

test("Umplanen in der Rennwoche schiebt nichts auf den Renntag", async () => {
  const sim = await mit([rennen("2026-12-20", "A")]);
  await sim.tage("2026-12-01", 14);
  sim.S.tag("2026-12-15", "06:00");
  await sim.verfuegbarkeit({ date: "2026-12-15" }, { min: 0, sport: null });
  await sim.aendern(W, { art: "umplanen" });
  const E = (sim.S.inbox.data.planwoche || []).find((x) => x.montag === W);
  const gespeichert = (((E || {}).tage || {})["2026-12-20"] || {}).einheiten || [];
  assert.deepEqual(gespeichert, []);
  assert.ok(!((E && E.verteilung && E.verteilung.meldungen) || []).some((m) => /auf So verschoben/.test(m)), JSON.stringify(E && E.verteilung));
});

test("Mo–Sa ohne Zeit: am Sonntag nie zwei harte Einheiten neben der langen", async () => {
  const sim = simulator({ start: START });
  await sim.tage(START, 14);
  sim.S.tag(W, "06:00");
  for (let i = 0; i < 6; i++) await sim.verfuegbarkeit({ date: addDays(W, i) }, { min: 0, sport: null });
  const so = einheiten(tag(sim, "2026-12-20"));
  if (so.some((e) => e.art === "lang")) assert.ok(so.filter(hartLand).length <= 1, so.map((e) => e.titel).join(", "));
  assert.ok(so.length > 0);
});

test("Wochenstunden-Kacheln: Beschriftung bricht um statt mit «…» abzuschneiden", () => {
  const css = R("css/v6.css"), zeile = css.split("\n").find((z) => z.startsWith(".v56-kacheln span {"));
  assert.ok(zeile && !/ellipsis|nowrap/.test(zeile), zeile);
  assert.match(css, /\.v56-kacheln b \{[^}]*white-space: nowrap/);
});
