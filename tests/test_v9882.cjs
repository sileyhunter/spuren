// V9.88.2 Roboter: Skitour-Diagnose zeigt, was ein grösserer Anschluss fände (skitour-anschluss-1.0). Seite und Planer unverändert. Alle Werte sind erfunden bzw. öffentlich.
// Aufruf: node --test tests/test_v9882.cjs
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs");
const R = (p) => fs.readFileSync(p, "utf8");

test("skitour-anschluss-1.0: der Roboter rechnet mit 150, 300 und 500 m Anschluss und meldet es", () => {
  const py = R("tools/roboter.py");
  assert.match(py, /mit: \[150, 300, 500\]\.map\(\(m\) => \{ const p = netz\.leer \|\| vias\.length < 2 \? null : RT\.skiPfad\(netz, vias\[0\], vias\[vias\.length - 1\], \{ maxSnap: m \}\)/);
  assert.match(py, /mit grösserem Anschluss: \{' \/ '\.join\(dg\['mit'\]\)\}/);
});

test("Der Planer schliesst bis 300 m an (Entscheid Silas 7.12.2026, V9.89.2 skitour-anschluss-2.0; vorher 150 m)", () => {
  const js = R("js/route.js");
  assert.match(js, /opt = Object\.assign\(\{ maxSnap: 300, faktor: 1\.8, plus: 800 \}, opt \|\| \{\}\);/);
  assert.match(js, /höchstens 300 m daneben/);
});

test("Version und Doku: V9.88.2 in CHANGELOG, offene Punkte, Anleitung, Testliste; Cache unverändert", () => {
  assert.match(R("CHANGELOG.md"), /## V9\.88\.2 · 07\.12\.2026 · Roboter: Skitour-Diagnose zeigt, was ein grösserer Anschluss fände \(skitour-anschluss-1\.0\)/);
  assert.match(R("docs/offen-nach-v55.md"), /\n289\./);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.88\.2 \(Roboter: Skitour-Diagnose mit grösserem Anschluss/);
  assert.match(R("CLAUDE.md"), /tests\/test_v9882\.cjs/);
  assert.match(R("sw.js"), /const CACHE = "notebook-v98(?:80-heute-schalter|83-brouter-bremse|84-bremse-watchdog|90-plan-anpassung|91-saison-danach|92-skitour-anschluss)-2026-12-07"/);
  assert.doesNotMatch(R("tests/test_v9882.cjs"), /SPUREN_PW\s*=\s*\S+/);
});
