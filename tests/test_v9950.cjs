// V9.95.0 Plan-Seite im Aufbau wie enduco (plan-enduco-1.0, design-1.2), Etappe 1
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("Plan-Seite: keine Funktion verschwunden – alles hinter «Plan verwalten», Saisonübersicht hinter «Training»", () => {
  const ui = R("js/v7-ui.js"), h = R("index.html");
  for (const z of ["plan-einstellungen", "plan-rennen", "plan-modell", "plan-stunden", "plan-aufbau", "plan-tests"]) assert.ok(ui.includes(`["${z}",`), z);
  assert.match(ui, /geh\("plan-saison"\)/);
  assert.match(h, /id="view-plan-saison"[\s\S]{0,200}[\s\S]*?id="pl-wochen-card"/);
  assert.match(h, /"plan-saison": \["plan", "Training"\]/);
});

test("Sonderphase: Trainingslager und Rennen mit C vorgewählt", () => {
  assert.match(R("js/v7-ui.js"), /V75UI\.lager\(/);
  assert.match(R("js/v7-ui.js"), /\{ prio: "C" \}/);
  assert.match(R("js/v75-ui.js"), /M\.lager = function \(zurueck\)/);
  assert.match(R("js/v75-ui.js"), /M\.rennenEdit = function \(rid, nachher, vor\)/);
});

test("Darstellung: automatisch wie das Gerät, hell und dunkel fest wählbar", () => {
  assert.match(R("index.html"), /prefers-color-scheme: light/);
  const s = R("js/v59.js");
  for (const w of ["auto", "hell", "dunkel"]) assert.match(s, new RegExp(`name="es-thema" value="${w}"`));
});

test("Foto der Bildkarte: nur verschlüsselt (Schlüssel «plan»), nie in der Demo", () => {
  assert.match(R("js/v7-ui.js"), /!window\.SPUREN_DEMO && window\.V73UI && window\.V73UI\.bildLaden/);
  assert.match(R("js/v73-ui.js"), /\.bildLaden = bildLaden/);
});

test("Dokumentation und Zwischenspeicher: V9.95.0", () => {
  assert.match(R("CHANGELOG.md"), /V9\.94\.0/);
  assert.match(R("docs/offen-nach-v55.md"), /plan-enduco-1\.0/);
  assert.match(R("docs/anleitung/dateien.md"), /plan-enduco-1\.0/);
  assert.match(R("CLAUDE.md"), /test_v9950/);
  assert.match(R("sw.js"), /notebook-v99[5-9][0-9]{1,2}-[a-z-]+-2026-12-/);
});
