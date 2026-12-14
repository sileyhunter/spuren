/* V9.77.0 coach-auto-1.1 (Silas 6.12.2026: «du musst das beste daraus machen»; Lieferung 3a «Tagesform: harte Einheit tauschen statt nur kürzen»):
   Die Vorschläge des Coaches für einen auffälligen Morgen («morgen») und eine gestern deutlich härtere Einheit («last») nimmt die Seite selbst an: die harte Einheit
   wird mit der lockeren derselben Sportart an einem späteren Tag getauscht (so wie es der Planer kann), sonst locker gefahren. Schmerzen und Tagesform bleiben eine Frage.
   Abnahme mit dem Simulator (tests/sim, erfundener Athlet); alles erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { simulator, addDays } = require("./sim/lauf.cjs");
const V83 = require("../js/v83.js");

const START = "2026-11-30", W3 = "2026-12-14";
const R = (f) => fs.readFileSync(require("node:path").join(__dirname, "..", f), "utf8");
const planTage = (sim, mo) => Array.from({ length: 7 }, (_, i) => sim.plan(addDays(mo, i)).plan.map((e) => `${e.id}/${e.dauer}`));

test("Versionen und Liste der stillen Vorschläge", () => {
  assert.equal(V83.VERSIONS.auto, "coach-auto-1.2");   // V9.99.18: Silas 10.12.2026 «Coach-Vorschläge: immer fragen» – die Liste der stillen Vorschläge ist leer (siehe tests/test_v99918.cjs)
  assert.deepEqual(V83.AUTO, []);
});

test("Abnahme Simulator: Mittwoch deutlich härter gefahren als geplant – die harte Einheit am Donnerstag wird ohne Zutun locker", async () => {
  const mi = addDays(W3, 2), don = addDays(W3, 3);
  const sim = simulator({ start: START }); sim.win.V83.AUTO.push("ausgefallen", "nachholen", "zeit", "umfang", "morgen", "last");   // Mechanismus der stillen Annahme bleibt (Standard seit coach-auto-1.2: leer)
  await sim.tage(START, 14); sim.S.tag(W3, "07:00");
  let vor = null, nach = null, vorschlag = null, ok = null, zweites = null;
  await sim.tage(W3, 4, {
    ausfuehren: (d) => (d === mi ? [{ sport: "rad", min: 80, tss: 150 }] : null),
    ampel: () => "akzeptieren",
    vorher: async (d) => {
      sim.S.neu();
      if (d !== don) return;
      vor = planTage(sim, W3);
      vorschlag = sim.win.V83UI.pruefen().vorschlaege.map((p) => p.anlass);
      ok = [];
      for (let i = 0; i < 4; i++) { const r = await sim.win.V83UI.autoAnnehmen(); sim.S.neu(); if (!r.length) break; ok.push(...r); }
      nach = planTage(sim, W3);
      zweites = await sim.win.V83UI.autoAnnehmen();
    },
  });
  assert.ok(vorschlag.includes("last"), "der Coach sieht die härtere Einheit: " + vorschlag);
  assert.ok(ok.length >= 1 && ok.every((x) => /-last-/.test(x)), JSON.stringify(ok));
  assert.ok(vor[3].some((x) => /^rad_vo2/.test(x)), "vorher: harte Einheit am Donnerstag " + JSON.stringify(vor[3]));
  assert.ok(!nach[3].some((x) => /^rad_vo2/.test(x)), "nachher ist sie weg: " + JSON.stringify(nach[3]));
  assert.ok(nach[3].some((x) => /^rad_locker/.test(x)), "locker an ihrer Stelle: " + JSON.stringify(nach[3]));
  assert.equal(zweites.length, 0, "ein weiterer Durchgang ändert nichts mehr");
});

test("Dokumentation und Cache führen V9.77.0", () => {
  assert.match(R("sw.js"), /const CACHE = "notebook-v9[0-9]{3,4}-[a-z-]+-2026-12-(?:0[6789]|1[01234])"/);
  assert.match(R("CHANGELOG.md"), /\n## V9\.77\.0 /);
  assert.match(R("docs/anleitung/plan.md"), /coach-auto-1\.1/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.77\.0/);
  assert.match(R("docs/offen-nach-v55.md"), /\n276\. \*\*V9\.77\.0/);
  assert.ok(R("CLAUDE.md").includes("tests/test_v9770.cjs"));
});
