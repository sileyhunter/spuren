/* V9.99.18 coach-auto-1.2 (Silas 10.12.2026: «Coach-Vorschläge: immer fragen»): die Seite nimmt keinen Vorschlag des Coaches still an; jeder erscheint als Frage
   (Karte auf Home, im Tagesblatt) und wird erst mit Tipp angenommen. Abnahme mit dem Simulator (tests/sim, erfundener Athlet); alles erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { simulator, addDays } = require("./sim/lauf.cjs");
const V83 = require("../js/v83.js");

const START = "2026-11-30", W3 = "2026-12-14";
const R = (f) => fs.readFileSync(require("node:path").join(__dirname, "..", f), "utf8");
const planTage = (sim, mo) => Array.from({ length: 7 }, (_, i) => sim.plan(addDays(mo, i)).plan.map((e) => `${e.id}/${e.dauer}`));

test("Liste der stillen Vorschläge ist leer, Version coach-auto-1.2", () => {
  assert.equal(V83.VERSIONS.auto, "coach-auto-1.2");
  assert.deepEqual(V83.AUTO, []);
});

test("Mittwoch deutlich härter gefahren als geplant: der Coach fragt, der Plan bleibt bis zum Tipp unverändert", async () => {
  const mi = addDays(W3, 2), don = addDays(W3, 3);
  const sim = simulator({ start: START }); await sim.tage(START, 14); sim.S.tag(W3, "07:00");
  let vor = null, nach = null, offen = null, angenommen = null;
  await sim.tage(W3, 4, {
    ausfuehren: (d) => (d === mi ? [{ sport: "rad", min: 80, tss: 150 }] : null),
    ampel: () => "akzeptieren",
    vorher: async (d) => {
      sim.S.neu();
      if (d !== don) return;
      vor = planTage(sim, W3);
      angenommen = await sim.win.V83UI.autoAnnehmen();
      sim.S.neu();
      nach = planTage(sim, W3);
      offen = sim.win.V83UI.pruefen().vorschlaege.map((p) => p.anlass);
    },
  });
  assert.equal(angenommen.length, 0, "nichts wird still angenommen");
  assert.deepEqual(nach, vor, "der Plan ändert sich nicht ohne Tipp");
  assert.ok(offen.includes("last"), "die Frage bleibt offen: " + offen);
});

test("Dokumentation und Cache führen V9.99.18", () => {
  assert.match(R("CHANGELOG.md"), /\n## V9\.99\.18 /);
  assert.match(R("docs/anleitung/plan.md"), /coach-auto-1\.2/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.99\.18/);
});
