// V9.84.0 Roboter mit Internet (netz-lauf-1.0): Option --netz, echte Strecken je Sportart, GitHub-Ablauf ohne Passwort. Alle Werte sind erfunden.
// Aufruf: node --test tests/test_v9840.cjs
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs");
const LW = require("./leck_woerter.cjs");      // persönliche Wörter nur aus der Sitzung (V9.99.78), nie im Code
const R = (p) => fs.readFileSync(p, "utf8");

test("netz-lauf-1.0: der Roboter kennt --netz und lässt dann alles ausser der Karte ins Netz", () => {
  const py = R("tools/roboter.py");
  assert.match(py, /ap\.add_argument\("--netz", action="store_true"/);
  assert.match(py, /if s\.rb\.args\.netz:\s+return sz_strecken_netz\(s\)/);
  assert.match(py, /if s\.rb\.args\.netz:[^\n]*\n\s+return route\.continue_\(\)/);
  const i = py.indexOf("def _route"), j = py.indexOf("if s.rb.args.netz:", i);
  assert.ok(py.indexOf('endswith("maplibre-gl.js")', i) < j && py.indexOf("wmts.geo.admin.ch", i) < j, "Karte bleibt Attrappe, auch mit --netz");
});

test("netz-lauf-1.0: echte Strecken für alle sieben Sportarten, je zwei Orte, nur öffentliche Orte", () => {
  const py = R("tools/roboter.py");
  const block = py.slice(py.indexOf("STRECKEN_NETZ = ["), py.indexOf("def luftlinie_m"));
  for (const sport of ["rennrad", "gravel", "mtb", "wandern", "laufen", "trail", "skitour"]) assert.match(block, new RegExp(`"${sport}", \\[`), sport);
  assert.ok((block.match(/\(\"[^"]+\", \(\d/g) || []).length >= 14);   // mindestens 7 Sportarten x 2 Orte
  assert.doesNotMatch(block, /Chur\b/); assert.doesNotMatch(block, LW.muster());                          // keine Wohnadresse und nichts Privates
});

test("netz-lauf-1.0: GitHub-Ablauf läuft nur auf Abruf oder auf dem Zweig roboter-lauf, ohne Passwort und ohne Secrets", () => {
  const y = R(".github/workflows/roboter.yml");
  assert.match(y, /workflow_dispatch:/);
  assert.match(y, /branches: \[roboter-lauf\]/);
  assert.doesNotMatch(y, /pull_request/);
  assert.doesNotMatch(y, /secrets\./);
  assert.doesNotMatch(y, /SPUREN_PW|data\.enc\.json|decrypt/);
  assert.match(y, /tools\/roboter\.py --netz/);
  assert.match(y, /permissions:\s+contents: write/);
  assert.doesNotMatch(y, /run:[^\n]*\$\{\{ *inputs\./);                    // Eingaben nur über env, nie direkt in der Befehlszeile
  assert.match(y, /roboter-bericht/);
});

test("netz-lauf-1.0: die Leck-Prüfung erlaubt nur die Bot-Adresse, nicht beliebige Adressen", () => {
  const py = R("tools/leck_pruefen.py");
  assert.match(py, /EMAIL_OK = \{"noreply@anthropic\.com", "actions@users\.noreply\.github\.com"\}/);
  assert.match(R(".github/workflows/roboter.yml"), /user\.email "actions@users\.noreply\.github\.com"/);
});

test("netz-lauf-1.0: der GitHub-Ablauf installiert das Videopaket von Playwright (ohne ffmpeg bricht der Kalender ab)", () => {
  assert.match(R(".github/workflows/roboter.yml"), /python3 -m playwright install ffmpeg/);
});

test("Version und Doku: V9.84.0 in CHANGELOG, offene Punkte, Anleitung; keine echten Werte", () => {
  assert.match(R("CHANGELOG.md"), /## V9\.84\.0 · 07\.12\.2026 · Roboter mit Internet: echte Strecken und GitHub-Ablauf \(netz-lauf-1\.0\)/);
  assert.match(R("docs/offen-nach-v55.md"), /\n283\./);
  assert.match(R("CLAUDE.md"), /tests\/test_v9840\.cjs/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.84\.0 \(Roboter mit Internet/);
  assert.doesNotMatch(R("tests/test_v9840.cjs"), /SPUREN_PW\s*=\s*\S+/);
});
