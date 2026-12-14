// V9.81.0 «Einzelne Woche» öffnet sich auch direkt aus «Plan verwalten» (woche-start-1.0). Funde des Test-Roboters vom 7.12.2026.
// Alle Werte sind erfunden. Aufruf: node --test tests/test_v9810.cjs
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs");
const R = (p) => fs.readFileSync(p, "utf8");

test("woche-start-1.0: startWoche prüft zuerst, ob V92UI bereit ist (sonst TypeError auf null.iso)", () => {
  const js = R("js/v92-ui.js");
  const i = js.indexOf("N.startWoche = function () {");
  assert.ok(i > 0);
  const kopf = js.slice(i, i + 400);
  assert.match(kopf, /if \(!bereit\(\)\) return null;/);
  assert.ok(kopf.indexOf("if (!bereit())") < kopf.indexOf("heute()"), "die Prüfung steht vor dem ersten Zugriff auf C");
  // der Aufrufer reicht null weiter, die Gegenseite fällt auf ihre eigene Startwoche zurück
  assert.match(R("js/v75-ui.js"), /window\.V92UI\.startWoche \? window\.V92UI\.startWoche\(\) : null/);
});

test("Version und Doku: V9.81.0 in CHANGELOG, offene Punkte, Cache-Name, Anleitung; keine echten Werte", () => {
  assert.match(R("CHANGELOG.md"), /## V9\.81\.0 · 07\.12\.2026 · «Einzelne Woche» öffnet sich auch direkt aus dem Plan \(woche-start-1\.0\)/);
  assert.match(R("docs/offen-nach-v55.md"), /\n280\./);
  assert.match(R("sw.js"), /const CACHE = "notebook-v9[0-9]{3,4}-[a-z-]+-2026-12-(?:0[6789]|1[01234])"/);
  assert.match(R("CLAUDE.md"), /tests\/test_v9810\.cjs/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.81\.0 \(Einzelne Woche/);
  assert.doesNotMatch(R("tests/test_v9810.cjs"), /SPUREN_PW\s*=\s*\S+/);
});
