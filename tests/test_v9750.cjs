/* V9.75.0 anpassung-leise-1.0 und coach-auto-1.0 (Silas 6.12.2026: «ich brauche keine Mitteilung, wenn etwas angepasst wird – ich vertraue dir»):
   (1) Die Berichtskarte «Woche neu geplant» erscheint nur noch, wenn Silas etwas entscheiden oder wissen muss (es fehlt Zeit, ein Hinweis) oder «Anpassen» gedrückt hat.
   (2) Vorschläge zum Nachholen (ausgefallen, Nachholen nach der Ampel, Zeit, Umfang) nimmt die Seite selbst an; Schmerzen und Tagesform bleiben eine Frage.
   Abnahme mit dem Simulator (tests/sim, erfundener Athlet); alles erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { simulator, addDays } = require("./sim/lauf.cjs");
const V66 = require("../js/v66.js");
const V83 = require("../js/v83.js");

const START = "2026-11-30", W2 = "2026-12-07", W3 = "2026-12-14", W4 = addDays(W3, 7), W5 = addDays(W3, 14);
const R = (f) => fs.readFileSync(require("node:path").join(__dirname, "..", f), "utf8");
const neu = async (tag, tage) => { const sim = simulator({ start: START }); await sim.tage(START, tage || 14); sim.S.tag(tag || W3, "07:00"); return sim; };
const vf = (sim, d, min, sport) => sim.win.V66.vfEintrag({ date: d }, { min, sport: sport || null }, "2026-12-14T06:00:00.000Z");
const planTage = (sim, mo) => Array.from({ length: 7 }, (_, i) => sim.plan(addDays(mo, i)).plan.map((e) => `${e.id}/${e.dauer}`));

test("Versionen und Liste der stillen Vorschläge", () => {
  assert.equal(V66.VERSIONS.leise, "anpassung-leise-1.0");
  assert.match(V83.VERSIONS.auto, /^coach-auto-1\.\d$/);
  assert.deepEqual(V83.AUTO, [], "seit coach-auto-1.2 (V9.99.18, Silas 10.12.2026 «immer fragen») nimmt die Seite nichts still an");
});

test("Leise: eine Änderung der Verfügbarkeit verschiebt Einheiten, aber keine Berichtskarte erscheint", async () => {
  const sim = await neu(), U = sim.win.V66UI, html = () => sim.win.V92UI.berichtHTML();
  assert.equal(html(), "");
  assert.equal(await U.planen(W4, { vf: [vf(sim, addDays(W4, 5), 120, ["lauf"])] }), null); sim.S.neu();
  const B = U.bericht();
  assert.ok(B && B.zeilen.length > 0, "der Planer hat etwas verschoben: " + JSON.stringify(B && B.zeilen));
  assert.equal(html(), "", "ohne Karte, ohne Mitteilung");
});

test("Karte bleibt, wo Silas etwas wissen oder entscheiden muss: «Anpassen» (Vorschlag n von m) und wenn Zeit fehlt oder ein Hinweis da ist", async () => {
  const sim = await neu(), U = sim.win.V66UI, html = () => sim.win.V92UI.berichtHTML();
  await U.planen(W4, { vf: [vf(sim, addDays(W4, 5), 120, ["lauf"])] }); sim.S.neu();
  assert.equal(await U.aendern(W4, { art: "umplanen", weiter: true }), null); sim.S.neu();
  assert.match(html(), /Vorschlag \d+ von \d+/, "wer «Anpassen» drückt, sieht den Vorschlag");
  // V9.99.55 erholung-kapazitaet-1.0: in einer Erholungswoche (W4) rechnet die Seite das Ziel schon auf die Zeit, die da ist – die Zeitnot meldet darum eine Belastungswoche (W5)
  await U.planen(W5, { vf: Array.from({ length: 7 }, (_, i) => vf(sim, addDays(W5, i), 30)) }); sim.S.neu();
  const B = U.bericht();
  assert.ok(B.fehlt || (B.hinweise && B.hinweise.length), "die Woche hat zu wenig Zeit: " + JSON.stringify(B.hinweise));
  assert.match(html(), /k4-bericht/, "dann bleibt die Karte");
});

test("Coach-auto: der Umfang-Vorschlag (fehlender Lauf-Umfang nach ausgelassenem Dienstag) wird ohne Zutun angenommen; die Tagesform-Frage bleibt offen", async () => {
  const sim = await neu(W2, 7), di = addDays(W2, 1), mi = addDays(W2, 2);
  // V9.99.118 grundlage-rotation-1.0: in W2 steht am Mittwoch nach der Reihe schon Z1 – dann fragt die Tagesform nichts mehr; der Test braucht die gewöhnliche Grundlage, darum beginnt die Reihe hier eine Woche später
  sim.win.V64.GRUND_START = "2026-01-12";
  sim.win.V83.AUTO.push("ausgefallen", "nachholen", "zeit", "umfang");   // Mechanismus der stillen Annahme bleibt (Standard seit coach-auto-1.2: leer)
  let vorher = null, danach = null, ok = null, offen = null, zweites = null;
  await sim.tage(W2, 3, {
    ausfuehren: (d) => (d === di ? [] : null),
    vorher: async (d) => {
      if (d !== mi) return;
      vorher = planTage(sim, W2);
      const V = sim.win.V83UI.pruefen().vorschlaege;
      assert.ok(V.some((p) => p.anlass === "umfang") && V.some((p) => p.anlass === "gang"), V.map((p) => p.id).join(", "));
      ok = [];
      for (let i = 0; i < 6; i++) { const r = await sim.win.V83UI.autoAnnehmen(); sim.S.neu(); if (!r.length) break; ok.push(...r); }   // wie im Browser: jede Annahme zeichnet neu und prüft wieder
      danach = planTage(sim, W2);
      offen = sim.win.V83UI.pruefen().vorschlaege.map((p) => p.anlass);
      zweites = await sim.win.V83UI.autoAnnehmen();
    },
  });
  assert.ok(ok.length >= 1 && ok.length <= 3, JSON.stringify(ok)); assert.match(ok[0], /^co-.*-umfang-/); assert.ok(ok.every((x) => /-umfang-/.test(x)), JSON.stringify(ok));
  assert.notDeepEqual(danach, vorher, "Mein Plan hat sich geändert: " + JSON.stringify(vorher) + " → " + JSON.stringify(danach));
  assert.ok(!offen.includes("umfang"), "angenommen: nicht mehr offen");
  assert.ok(offen.includes("gang"), "die Frage zur Tagesform bleibt eine Frage");
  assert.equal(zweites.length, 0, "ein weiterer Durchgang ändert nichts mehr");
});

test("Dokumentation und Cache führen V9.75.0", () => {
  assert.match(R("CHANGELOG.md"), /\n## V9\.75\.0 /);
  assert.match(R("docs/anleitung/plan.md"), /anpassung-leise-1\.0/);
  assert.match(R("docs/anleitung/plan.md"), /coach-auto-1\.0/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.75\.0/);
  assert.match(R("docs/offen-nach-v55.md"), /\n274\. \*\*V9\.75\.0/);
  assert.ok(R("CLAUDE.md").includes("tests/test_v9750.cjs"));
});
