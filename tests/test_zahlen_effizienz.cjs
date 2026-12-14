// V9.99.72 effizienz-bloecke-1.0 (Zahlen-Audit): die Effizienz kommt aus gleichmässigen 10-min-Blöcken (eb-1.0), nicht aus dem Durchschnitt der ganzen Einheit.
// Erfundene Werte. Die bisherige Rechnung bleibt, wo zu wenige Blöcke vorliegen (je System, nie in einer Reihe gemischt).
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const V82 = require("../js/v82.js");
const R = (p) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");

const addDays = (iso, n) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
// Fahrt: Puls = 90 + 0,25 · Watt (gleiche Fitness an jedem Tag); Aufbau gleichmässig (160 W) oder ungleichmässig (45 min 130 W + 45 min 190 W, VI 1,05)
function fahrt(i, aufbau, mitBlock, opt) {
  opt = opt || {};
  const watt = aufbau === "gleich" ? 160 : 160, np = aufbau === "gleich" ? 160 : 168;           // Ø-Watt gleich, NP bei ungleichmässigem Aufbau höher (VI 1,05)
  const hr = aufbau === "gleich" ? 90 + 0.25 * 160 : (90 + 0.25 * 130 + 90 + 0.25 * 190) / 2;   // Ø-Puls (halb/halb)
  const a = { id: "r" + i, sport: "rad", date: addDays("2026-01-05", i * 3), indoor: !!opt.indoor, dur: 5400, mv: 5400, np, watt, hr };
  if (mitBlock) a.eb = { v: "eb-1.0", art: "rad200", n: 1, w: 200, hr: 90 + 0.25 * 200 + (opt.dhr || 0) };
  return a;
}
const rennen = (n, aufbau, mitBlock, opt) => Array.from({ length: n }, (_, i) => fahrt(i, aufbau, mitBlock, opt));

test("Block: Aufbau der Fahrt spielt keine Rolle – gleiche Fitness ergibt überall 100 %", () => {
  const acts = [];
  for (let i = 0; i < 14; i++) acts.push(fahrt(i, i % 2 ? "gleich" : "ungleich", true));
  const e = V82.radEffizienz(acts, null, "2026-12-31");
  assert.strictEqual(e.length, 14);
  for (const p of e) { assert.strictEqual(p.quelle, "bloecke"); assert.ok(Math.abs(p.y - 1) < 1e-9, String(p.y)); }
});

test("Ganze Einheit (bisher): derselbe Aufbau-Unterschied verschiebt die Effizienz um rund 5 %", () => {
  const acts = [];
  for (let i = 0; i < 14; i++) acts.push(fahrt(i, i % 2 ? "gleich" : "ungleich", false));
  const e = V82.radEffizienz(acts, null, "2026-12-31");
  assert.strictEqual(e.length, 14);
  assert.ok(e.every((p) => p.quelle === "einheit"));
  const g = e.filter((_, i) => i % 2 === 1).map((p) => p.y), u = e.filter((_, i) => i % 2 === 0).map((p) => p.y);
  const diff = (u[0] / g[0] - 1) * 100;
  assert.ok(Math.abs(diff - 4.9) < 0.3, "Aufbau allein: " + diff.toFixed(2) + " %");
});

test("Ein besserer Puls bei 200 W zeigt sich im Block (−3 bpm → rund +2 %)", () => {
  const acts = rennen(10, "gleich", true).concat(rennen(10, "gleich", true, { dhr: -3 }).map((a, i) => Object.assign(a, { id: "n" + i, date: addDays("2026-06-01", i * 3) })));
  const e = V82.radEffizienz(acts, null, "2026-12-31");
  const frueh = e.filter((p) => p.date < "2026-06-01"), spaet = e.filter((p) => p.date >= "2026-06-01");
  assert.strictEqual(frueh.length + spaet.length, 20);
  const r = spaet[0].y / frueh[0].y;
  assert.ok(Math.abs(r - 140 / 137) < 1e-9, String(r));
});

test("Zu wenige Blöcke (unter 10 Einheiten): bisherige Rechnung bleibt", () => {
  const acts = rennen(20, "gleich", false).map((a, i) => (i < 9 ? Object.assign(a, { eb: { v: "eb-1.0", art: "rad200", n: 1, w: 200, hr: 140 } }) : a));
  const e = V82.radEffizienz(acts, null, "2026-12-31");
  assert.ok(e.length === 20 && e.every((p) => p.quelle === "einheit"));
});

test("Blöcke tragen den Verlauf nicht (unter 60 % der bisher nutzbaren Einheiten): bisherige Rechnung bleibt", () => {
  const acts = rennen(30, "gleich", false).map((a, i) => (i < 17 ? Object.assign(a, { eb: { v: "eb-1.0", art: "rad200", n: 1, w: 200, hr: 140 } }) : a));
  assert.ok(V82.radEffizienz(acts, null, "2026-12-31").every((p) => p.quelle === "einheit"));          // 17 < 0,6 · 30
  const acts2 = rennen(30, "gleich", false).map((a, i) => (i < 18 ? Object.assign(a, { eb: { v: "eb-1.0", art: "rad200", n: 1, w: 200, hr: 140 } }) : a));
  const e2 = V82.radEffizienz(acts2, null, "2026-12-31");
  assert.ok(e2.length === 18 && e2.every((p) => p.quelle === "bloecke"));                                // 18 = 0,6 · 30
});

test("Drinnen und draussen werden getrennt entschieden und nie in einer Reihe gemischt", () => {
  const innen = rennen(12, "gleich", true, { indoor: true }), aussen = rennen(12, "gleich", false).map((a) => Object.assign(a, { id: "o" + a.id, date: addDays(a.date, 1) }));
  const e = V82.radEffizienz(innen.concat(aussen), null, "2026-12-31");
  assert.deepStrictEqual(new Set(e.filter((p) => p.sys === "drinnen").map((p) => p.quelle)), new Set(["bloecke"]));
  assert.deepStrictEqual(new Set(e.filter((p) => p.sys === "draussen").map((p) => p.quelle)), new Set(["einheit"]));
  const q = V82.effQuelle(e, []);
  assert.deepStrictEqual(q.rad, { drinnen: "bloecke", draussen: "einheit" });
  assert.strictEqual(q.lauf, null);
});

test("Laufen: Meter je Pulsschlag aus dem Block bei 5:30/km, nicht auf dem Laufband und nicht auf dem Trail", () => {
  const lauf = (i, opt) => Object.assign({ id: "l" + i, sport: "lauf", date: addDays("2026-02-01", i * 3), dur: 3000, mv: 3000, km: 9, hr: 150, eb: { v: "eb-1.0", art: "lauf330", n: 1, pace: 330, hr: 150 } }, opt || {});
  const acts = Array.from({ length: 12 }, (_, i) => lauf(i)).concat([lauf(20, { indoor: true }), lauf(21, { typ: "Trail" }), lauf(22, { eb: { v: "eb-1.0", art: "rad200", n: 1, pace: 330, hr: 150 } })]);
  assert.ok(Math.abs(V82.effBlock(acts[0]).ef - (1000 / 330) * 60 / 150) < 1e-12);
  assert.strictEqual(V82.effBlock(acts[12]), null);
  assert.strictEqual(V82.effBlock(acts[13]), null);
  assert.strictEqual(V82.effBlock(acts[14]), null);
  const e = V82.laufEffizienz(acts);
  assert.strictEqual(e.length, 12);
  assert.ok(e.every((p) => p.quelle === "bloecke" && Math.abs(p.y - 1) < 1e-9));
});

test("Block ohne Puls oder mit unmöglichem Puls zählt nicht", () => {
  assert.strictEqual(V82.effBlock({ sport: "rad", eb: { art: "rad200", w: 200 } }), null);
  assert.strictEqual(V82.effBlock({ sport: "rad", eb: { art: "rad200", w: 200, hr: 60 } }), null);
  assert.strictEqual(V82.effBlock({ sport: "rad", eb: { art: "rad200", w: 0, hr: 140 } }), null);
  assert.strictEqual(V82.effBlock({ sport: "lauf", eb: { art: "lauf330", pace: 330, hr: 210 } }), null);
});

test("Ohne Blöcke verhält sich alles wie bisher (Reihen leer bei zu wenig Einheiten)", () => {
  assert.deepStrictEqual(V82.radEffizienz([], null, "2026-12-31"), []);
  assert.deepStrictEqual(V82.laufEffizienz([]), []);
  assert.deepStrictEqual(V82.radEffizienz(rennen(9, "gleich", false), null, "2026-12-31"), []);
});

test("Quelle in der Anzeige (effizienz-quelle-1.0): Satz je System und Ergebnis von Verteilung und Blockbilanz tragen sie", () => {
  const t = V82.effQuelleText({ rad: { drinnen: "einheit", draussen: "bloecke" }, lauf: null });
  assert.match(t, /Rad draussen: Blöcke bei 200 W/);
  assert.match(t, /Rad drinnen: ganze Einheiten/);
  assert.match(t, /Laufen: zu wenig Messungen/);
  assert.match(V82.effQuelleText({ rad: { drinnen: null, draussen: null }, lauf: "bloecke" }), /Laufen: Blöcke bei 5:30\/km/);
  assert.strictEqual(V82.effQuelleText(null), "");
  const acts = [];
  for (let i = 0; i < 60; i++) acts.push({ id: "r" + i, sport: "rad", date: addDays("2026-01-05", i * 3), indoor: false, dur: 5400, mv: 5400, np: 160, watt: 160, hr: 130, tss: 60,
    eb: { v: "eb-1.0", art: "rad200", n: 1, w: 200, hr: 140 + (i % 5) } });
  const v = V82.verteilung({ activities: acts }, { heute: "2026-12-31" }), b = V82.bloecke({ activities: acts }, { heute: "2026-12-31" });
  for (const r of [v, b]) { assert.strictEqual(r.effQuelle.rad.draussen, "bloecke"); assert.strictEqual(r.effQuelle.rad.drinnen, null); assert.strictEqual(r.effQuelle.lauf, null); }
  const ohne = V82.verteilung({ activities: acts.map((a) => { const c = Object.assign({}, a); delete c.eb; return c; }) }, { heute: "2026-12-31" });
  assert.strictEqual(ohne.effQuelle.rad.draussen, "einheit");
  assert.match(R("js/reaktionen-ui.js"), /effQuelleText\(Vv\.effQuelle\)/);
  assert.match(R("js/v82-ui.js"), /effQuelleText\(V\.effQuelle\)/);
});

test("Texte nennen die Blöcke; Version, CHANGELOG, offene Punkte, Dateiliste", () => {
  assert.match(R("js/v82-ui.js"), /gleichmässigen 10-min-Blöcken bei 200 W/);
  assert.match(R("js/reaktionen-ui.js"), /gleichmässigen 10-min-Blöcken bei 200 W/);
  assert.match(R("js/wissen.js"), /effizienz-bloecke-1\.0/);
  assert.match(R("CHANGELOG.md"), /effizienz-bloecke-1\.0/);
  assert.match(R("docs/offen-nach-v55.md"), /effizienz-bloecke-1\.0/);
  assert.match(R("docs/anleitung/dateien.md"), /effizienz-bloecke-1\.0/);
  assert.match(R("CHANGELOG.md"), /effizienz-quelle-1\.0/);
  assert.match(R("docs/offen-nach-v55.md"), /effizienz-quelle-1\.0/);
  assert.match(R("docs/anleitung/dateien.md"), /effizienz-quelle-1\.0/);
});
