// V9.82.0 Funde des Test-Roboters vom 7.12.2026 (langer Lauf): doppelte Quellen-IDs in «Wissen», Beschriftungen nicht unter 10 px,
// Tippflächen im Roboter mit unsichtbarer Trefferfläche (quellen-ids-1.0, schrift-10-1.0, tippflaeche-1.0). Alle Werte sind erfunden. Aufruf: node --test tests/test_v9820.cjs
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs");
const R = (p) => fs.readFileSync(p, "utf8");

test("quellen-ids-1.0: Quellenliste in «Wissen» vergibt keine mehrfachen IDs mehr", () => {
  const js = R("js/v64-ui.js");
  assert.doesNotMatch(js, /id="ws-q-/);
  assert.match(js, /<li data-quelle="\$\{esc\(id\)\}">/);
  for (const f of fs.readdirSync("js")) assert.doesNotMatch(R("js/" + f), /getElementById\(["']ws-q-|#ws-q-/, f);   // niemand sprang auf diese IDs
});

test("schrift-10-1.0: die drei Beschriftungen knapp unter 10 px sind jetzt 10 px", () => {
  assert.match(R("index.html"), /font: 600 10px\/1\.05 var\(--f-body, inherit\); text-align: center; \}/);   // Beschriftung der runden Kartenknöpfe («Ebenen»)
  assert.match(R("css/v6.css"), /\.pl-chart \.pl-ax \{ font: 500 10px var\(--f-body\); fill: var\(--faint\); \}/);   // Achsen im Plan-Diagramm («0 h»)
  assert.match(R("css/v6.css"), /\.klein10 \{ font-size: 10px; \}/);
  assert.match(R("js/explorer.js"), /<small class=\\"klein10\\">\(von–bis\)<\/small>/);
});

test("tippflaeche-1.0: der Roboter zählt eine absolut gelegte ::before/::after-Fläche zur Tippfläche", () => {
  const py = R("tools/roboter.py");
  assert.match(py, /const tippGroesse = \(e, r\) =>/);
  assert.match(py, /getComputedStyle\(e, ps\)/);
  assert.match(R("index.html"), /\.ltm::after \{ content: ""; position: absolute; left: -18px; right: -18px;/);   // die Fläche, die der Roboter früher übersah
});

test("Version und Doku: V9.82.0 in CHANGELOG, offene Punkte, Cache-Name, Anleitung; keine echten Werte", () => {
  assert.match(R("CHANGELOG.md"), /## V9\.82\.0 · 07\.12\.2026 · Funde des Roboters: Quellen-IDs, Beschriftungen ab 10 px, Tippflächen \(quellen-ids-1\.0, schrift-10-1\.0, tippflaeche-1\.0\)/);
  assert.match(R("docs/offen-nach-v55.md"), /\n281\./);
  assert.match(R("sw.js"), /const CACHE = "notebook-v9[0-9]{3,4}-[a-z-]+-2026-12-(?:0[6789]|1[01234])"/);
  assert.match(R("CLAUDE.md"), /tests\/test_v9820\.cjs/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.82\.0 \(Funde des Roboters/);
  assert.doesNotMatch(R("tests/test_v9820.cjs"), /SPUREN_PW\s*=\s*\S+/);
});
