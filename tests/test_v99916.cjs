// V9.99.16 «undefined» im Text der Leistungsentwicklung und Tippziel «Einrichten»; V9.99.17 Wochenbeschriftung folgt der Lagerplanung (lager-wochenart-1.0).
// Alle Daten erfunden. Aufruf: node --test tests/test_v99916.cjs
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const V66 = require("../js/v66.js");
const V75 = require("../js/v75.js");

test("V9.99.16: Ausschlussgrund «krank» hat einen Text, unbekannte Schlüssel erscheinen nie als «undefined»", () => {
  const S = R("js/v55.js");
  assert.ok(S.includes('krank: "krank oder Ruhepuls erhöht" }[k] || k}'), "krank in der Zuordnung, Rückfall auf den Schlüssel");
  for (const k of ["hitze", "hoehe", "drift", "vorschau", "ausreisser", "krank"]) assert.ok(S.includes(`${k}: "`), k);
  // jeder Schlüssel, den die Auswertung zählt, steht in der Zuordnung
  const F = R("js/formkurve.js"), m = F.match(/const ex = \{ hitze: 0[^}]*\}/);
  assert.ok(m, "Zähler der Entwicklung gefunden");
  for (const k of m[0].match(/\w+(?=: 0)/g)) assert.ok(S.includes(`${k}: "`), `Zuordnung kennt ${k}`);
});

test("V9.99.16: «Einrichten» im Hinweis auf Home ist mindestens 44 px hoch", () => {
  assert.match(R("css/v6.css"), /\.ci-warten \.lnk \{[^}]*min-height: 44px/);
});

test("V9.99.17: Wochenart folgt der Lagerplanung – Lagerwoche ohne Erholung, die Woche danach Erholung, Beschriftung = geplante Woche", () => {
  const flags = [true, false, false, false, true, false];
  const W = ["2027-01-04", "2027-01-11", "2027-01-18", "2027-01-25", "2027-02-01", "2027-02-08"].map((woche, i) => ({ woche, erholung: flags[i], phase: "Aufbau" }));
  const text = (L) => [...V66.wochenart(L)].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([, v]) => v.text);
  assert.deepEqual(text(W), ["Erholung", "Belastung 1", "Belastung 2", "Belastung 3", "Erholung", "Belastung 1"], "ohne Lager wie bisher");
  const lager = [{ von: "2027-01-04", bis: "2027-01-09", umfang: 110 }];
  const mitLager = V75.lagerWochen(W, lager).wochen;
  assert.deepEqual(text(mitLager), ["Belastung 1", "Erholung", "Belastung 1", "Belastung 2", "Erholung", "Belastung 1"], "Lagerwoche zählt als Last, danach Erholung");
  // dieselben Flags rechnet die Planung (Rampe): Erholung dort, wo die Beschriftung «Erholung» sagt
  const basis = { schwimm: { h: 2 }, rad: { h: 4 }, lauf: { h: 2 }, summe: 8 };
  const R2 = V75.rampe(W, basis, 12, 100, { schwimm: 0.2, rad: 0.5, lauf: 0.3 }, lager);
  assert.deepEqual(R2.map((r) => r.erholung), mitLager.map((w) => !!w.erholung));
  const art = V66.wochenart(mitLager);
  R2.forEach((r) => assert.equal(r.erholung, art.get(r.woche).art === "erholung", r.woche));
});

test("V9.99.17: Phasenliste, Kalender und Wochenblatt holen die Wochenart über V75UI.wochenMitLager", () => {
  assert.match(R("js/v75-ui.js"), /M\.wochenMitLager = function \(wochen\)[\s\S]*?lagerWochen\(wochen, E\.lager\)[\s\S]*?\.wochen/);
  assert.ok(R("js/v6-plan.js").includes("window.V75UI.wochenMitLager(S.alle || S.wochen)"));
  assert.ok(R("js/v66-ui.js").includes("window.V75UI.wochenMitLager(S.alle || S.wochen)"));
});
