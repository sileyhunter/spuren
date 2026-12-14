// V9.86.0 Plan-Aufbau: kein doppeltes «h» bei der Wochenzeit (einheit-doppelt-1.1); Lauf mit Internet liest Fehlertexte und lässt sich per Commit-Nachricht verkürzen. Alle Werte sind erfunden.
// Aufruf: node --test tests/test_v9860.cjs
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs");
const R = (p) => fs.readFileSync(p, "utf8");

test("einheit-doppelt-1.1: die Zeile «diese Woche · Spitze» im Plan-Aufbau hängt keine Einheit an eine Zeit mit Einheit", () => {
  const js = R("js/v64-ui.js");
  assert.doesNotMatch(js, /diese Woche · Spitze \$\{fmt\(max\)\} \$\{einheit\}/);
  // V9.99.39: die Zeile steht unter der Kurve («pu-unter»); die Einheit kommt genau einmal aus wort() – bei der Zeit steckt das «h» schon in hm()
  assert.match(js, /<p class="pu-unter">\$\{esc\(x\.wort\(jt\)\)\} diese Woche · Spitze \$\{esc\(x\.wort\(max\)\)\}<\/p>/);
  assert.match(js, /rad: \{ name: "Rad", reihe: Wk\.map\(\(w\) => \(\{ iso: w\.woche, v: w\.rad_h \}\)\), fmt: n1, marke: \(v\) => hm\(v \* 60\), wort: \(v\) => hm\(v \* 60\) \}/);   // Zeit mit Einheit, darum keine zusätzliche
  assert.match(js, /wort: \(v\) => `\$\{km1\(v\)\} km`/);       // Zahlen ohne Einheit bekommen ihre genau einmal
});

test("netz-lauf-1.1: Fehlertexte von BRouter im Bericht, Abläufe per Commit-Nachricht «roboter-nur: …»", () => {
  const py = R("tools/roboter.py"), y = R(".github/workflows/roboter.yml");
  assert.match(py, /def antworttext\(rs\)/);
  assert.match(py, /" ⇒ " \+ antworttext\(rs\)/);
  assert.match(y, /roboter-nur: \[a-z,\]\*/);
  assert.match(y, /NACHRICHT: \$\{\{ github\.event\.head_commit\.message \}\}/);
  assert.doesNotMatch(y, /run:[^\n]*\$\{\{ *github\.event\.head_commit/);                  // Nachricht nur über env, nie direkt in der Befehlszeile
  assert.doesNotMatch(y, /secrets\./);
});

test("Version und Doku: V9.86.0 in CHANGELOG, offene Punkte, Cache-Name, Anleitung; keine echten Werte", () => {
  assert.match(R("CHANGELOG.md"), /## V9\.86\.0 · 07\.12\.2026 · Plan-Aufbau: kein doppeltes «h» bei der Wochenzeit; Roboter-Lauf liest Fehlertexte \(einheit-doppelt-1\.1, netz-lauf-1\.1\)/);
  assert.match(R("docs/offen-nach-v55.md"), /\n285\./);
  assert.match(R("sw.js"), /const CACHE = "notebook-v9[0-9]{3,4}-[a-z-]+-2026-12-(?:0[6789]|1[01234])"/);
  assert.match(R("CLAUDE.md"), /tests\/test_v9860\.cjs/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.86\.0 \(Plan-Aufbau/);
  assert.doesNotMatch(R("tests/test_v9860.cjs"), /SPUREN_PW\s*=\s*\S+/);
});
