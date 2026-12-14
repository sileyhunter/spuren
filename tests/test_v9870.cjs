// V9.87.0 BRouter-Sonde (netz-lauf-1.2): zeigt, wo das eigene Rennradprofil «no track found» liefert. Alle Werte sind erfunden bzw. öffentliche Orte.
// Aufruf: node --test tests/test_v9870.cjs
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs");
const LW = require("./leck_woerter.cjs");      // persönliche Wörter nur aus der Sitzung (V9.99.78), nie im Code
const R = (p) => fs.readFileSync(p, "utf8");

test("netz-lauf-1.2: die Sonde nutzt nur die Standardbibliothek, hat kein Passwort und keine privaten Orte", () => {
  const py = R("tools/brouter_probe.py");
  assert.doesNotMatch(py, /^\s*(import|from) (requests|playwright|numpy)/m);
  assert.doesNotMatch(py, /SPUREN_PW|data\.enc\.json|Chur\b/); assert.doesNotMatch(py, LW.muster());
  assert.match(py, /"brouter" \/ "rennrad-asphalt\.brf"/);
  assert.match(py, /fastbike/);
  assert.ok((py.match(/^    \("/gm) || []).length >= 6, "mindestens sechs Strecken");
});

test("netz-lauf-1.2: der GitHub-Ablauf kennt den Modus «roboter-nur: probe»", () => {
  const y = R(".github/workflows/roboter.yml");
  assert.match(y, /\[ "\$ABLAEUFE" = "probe" \]/);
  assert.match(y, /tools\/brouter_probe\.py/);
  assert.doesNotMatch(y, /secrets\./);
});

test("Version und Doku: V9.87.0 in CHANGELOG, offene Punkte, Anleitung; keine echten Werte", () => {
  assert.match(R("CHANGELOG.md"), /## V9\.87\.0 · 07\.12\.2026 · BRouter-Sonde für das Rennradprofil \(netz-lauf-1\.2\)/);
  assert.match(R("docs/offen-nach-v55.md"), /\n286\./);
  assert.match(R("CLAUDE.md"), /tests\/test_v9870\.cjs/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.87\.0 \(BRouter-Sonde/);
  assert.doesNotMatch(R("tests/test_v9870.cjs"), /SPUREN_PW\s*=\s*\S+/);
});
