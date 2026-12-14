// Abnahmetests V9.99.101 (rennen-privat-1.0): keine echten Rennnamen und keine Namensregeln im öffentlichen Code. Nur erfundene Werte.
//   node --test tests/test_restaufgaben_7.cjs
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ROOT = path.dirname(__dirname);
const R = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");

test("Die feste Rennliste im echten Zweig von index.html und demo.html ist leer; die Rennen kommen aus config.races", () => {
  for (const f of ["index.html", "demo.html"]) {
    const s = R(f), i = s.indexOf("const RACES = IS_DEMO ? [");
    assert.ok(i > 0, f + ": RACES fehlt");
    const block = s.slice(i, s.indexOf("\n", s.indexOf("] : [", i)) + 1);
    assert.match(block, /\] : \[\];/, f + ": der echte Zweig ist leer");
    assert.equal((block.match(/name:/g) || []).length, 2, f + ": nur die zwei Beispiel-Rennen der Demo");
    assert.match(block, /Halbdistanz \(Beispiel\)/); assert.match(block, /Langdistanz \(Beispiel\)/);
  }
  assert.match(R("index.html"), /const b = \(D\.config && D\.config\.races\) \|\| RACES;/, "die Rennen kommen aus den Daten");
});

test("Rennen-Priorität: keine Regel nach dem Namen mehr, weder in js/v6.js noch im Rückfall von js/v56.js", () => {
  const v6 = R("js/v6.js"), a = v6.indexOf("V6.rennenPrio = function"), b = v6.indexOf("};", a);
  const f = v6.slice(a, b);
  assert.doesNotMatch(f, /\.name/, "rennenPrio liest den Namen nicht");
  assert.doesNotMatch(f, /\.test\(/, "keine Namensregel");
  assert.match(f, /r\.prio === "A"/); assert.match(f, /prio !== "C"/);
  const v56 = R("js/v56.js");
  assert.match(v56, /\.map\(\(r\) => \(\{ \.\.\.r, prio: r\.prio \|\| "B" \}\)\)/);
  assert.doesNotMatch(v56, /\/[a-zäöü]+\/i\.test\(r\.name\)/);
});

test("Rennen-Priorität rechnet: ausdrücklich gesetzt gilt, sonst das letzte Rennen A, ein C-Rennen nie A", () => {
  global.window = undefined;                         // wie tests/test_v6.cjs: die Module laden sich ohne Seite
  require("../js/formkurve.js"); require("../js/route.js"); require("../js/training-route.js");
  const V6 = require("../js/v6.js");
  assert.equal(typeof V6.rennenPrio, "function");
  const P = (l) => V6.rennenPrio(l).map((r) => r.prio);
  assert.deepEqual(P([{ name: "X", date: "2027-06-06", prio: "A" }, { name: "Y", date: "2027-09-01" }]), ["A", "B"]);
  assert.deepEqual(P([{ name: "X", date: "2027-04-24" }, { name: "Y", date: "2027-09-01" }]), ["B", "A"]);
  assert.deepEqual(P([{ name: "X", date: "2027-04-24" }, { name: "Y", date: "2027-09-01", prio: "C" }]), ["A", "C"]);
  assert.deepEqual(P([]), []);
});

test("Die Leck-Prüfung liest config.leck_woerter aus den Daten (so kommen die echten Rennnamen nie in das Repository)", () => {
  const py = R("tools/leck_pruefen.py");
  assert.match(py, /\(\(D or \{\}\)\.get\("config"\) or \{\}\)\.get\("leck_woerter"\)/);
  assert.match(R("CHANGELOG.md"), /rennen-privat-1\.0/);
});
