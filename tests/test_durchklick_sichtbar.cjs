/* durchklick-sichtbar-1.0 (V9.99.90) – Befund F11 des Abschlusstests: die Blatt-Hülle #v59-ov steht immer im Dokument (hidden). Eine Prüfung «Blatt offen»,
   die nur ihr Dasein feststellt, ist immer wahr und würde auch bei einem Blatt bestehen, das gar nicht öffnet.
   Dieser Test liest alle tools/durchklick_*.py und verlangt: wer «offen» prüft, prüft Sichtbarkeit (:visible, is_visible, hidden, Grösse).
   Prüfungen auf Inhalt im Blatt («#v59-ov .klasse») und verneinende Prüfungen («geschlossen») sind in Ordnung. Alle Werte sind erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const dir = path.join(__dirname, "..", "tools");
const dateien = fs.readdirSync(dir).filter((f) => /^durchklick_.*\.py$/.test(f));
const zeilen = (f) => fs.readFileSync(path.join(dir, f), "utf8").split("\n").map((z, i) => ({ f, n: i + 1, z }));

test("kein Durchklick stellt «Blatt offen» nur durch das Dasein von #v59-ov fest", () => {
  const schlecht = [];
  for (const f of dateien) for (const { n, z } of zeilen(f)) {
    if (/!!document\.querySelector\(\s*['"]#v59-ov\s*(['"]|,)/.test(z) && !/hidden|getBoundingClientRect|visible/.test(z)) schlecht.push(`${f}:${n} ${z.trim().slice(0, 90)}`);
    if (/locator\(\s*["']#v59-ov["']\s*\)\.count\(\)\s*(>=\s*1|==\s*1|>\s*0)/.test(z)) schlecht.push(`${f}:${n} ${z.trim().slice(0, 90)}`);
  }
  assert.deepEqual(schlecht, [], "Dasein statt Sichtbarkeit (mit «#v59-ov:visible» oder is_visible() prüfen):\n" + schlecht.join("\n"));
});

test("die beiden nachgeschärften Durchklicks prüfen Sichtbarkeit und Schliessen", () => {
  const he = fs.readFileSync(path.join(dir, "durchklick_heute_enduco.py"), "utf8");
  assert.match(he, /Tag antippen öffnet das Tagesblatt \(sichtbar, mit Inhalt\)/);
  assert.match(he, /das Tagesblatt schliesst wieder/);
  const pv = fs.readFileSync(path.join(dir, "durchklick_plan_verwalten.py"), "utf8");
  assert.match(pv, /locator\("#v59-ov:visible"\)\.count\(\) == 1 and s\.locator\("#v59-ov \[data-rn-neu\]"\)/);
});

test("Dokumentation nachgeführt (V9.99.90)", () => {
  const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
  assert.match(R("CHANGELOG.md"), /## V9\.99\.90 · 14\.12\.2026 · Werkzeug: Durchklicks prüfen, dass ein Blatt wirklich offen ist \(durchklick-sichtbar-1\.0\)/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.99\.87/);
  assert.match(R("CLAUDE.md"), /node --test tests\/test_durchklick_sichtbar\.cjs/);
});
