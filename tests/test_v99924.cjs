/* V9.99.24 plan-ort-1.0 (Silas 10./11.12.2026: «wie bei enduco, jedes nur an einem Ort»): Planeinstellungen, Trainingsmodell und Testkalender stehen
   nur noch unter Plan → «Plan verwalten», nicht mehr zusätzlich im Bereich Profil. Quelltext-Prüfung; den Durchklick macht tools/durchklick_planliste.py. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const R = (f) => fs.readFileSync(require("node:path").join(__dirname, "..", f), "utf8");
const S = R("js/v59.js");
const profil = S.slice(S.indexOf("V.profilSeite = function"), S.indexOf("V.einstellungen = function"));

test("Profil: keine Zeilen für Planeinstellungen, Trainingsmodell, Testkalender mehr; Training enthält Zonen und Metriken", () => {
  for (const z of ["plan-einstellungen", "plan-modell", "plan-tests", "pe-geaendert", "entwurfAnzahl"]) assert.ok(!profil.includes(z), z);
  for (const t of ['"Intensitätszonen"', '"Trainingsmetriken"']) assert.ok(profil.includes(t), t);
  assert.ok(!/V75UI\.flow\(/.test(S), "kein Planeinstellungen-Aufruf mehr in v59.js");
});

test("Plan verwalten: führt die drei Zeilen weiterhin (Planeinstellungen mit «Geändert»-Marke, Trainingsmodell, Testkalender)", () => {
  const u = R("js/v7-ui.js");
  const pv = u.slice(u.indexOf("M.planVerwalten = function"), u.indexOf("M.sonderphase = function"));
  for (const z of ["plan-einstellungen", "plan-rennen", "plan-modell", "plan-stunden", "plan-aufbau", "plan-tests"]) assert.ok(pv.includes(`"${z}"`), z);
  assert.ok(pv.includes("entwurfMarke"), "Marke «Geändert» an der Zeile Planeinstellungen");
  assert.match(pv, /V75UI\.flow\(\{ zurueck: \(\) => M\.planVerwalten\(\) \}\)/);
});

test("Jede Planzeile hat genau einen Ort: nirgends sonst im Profil oder in den Einstellungen", () => {
  const e = S.slice(S.indexOf("V.einstellungen = function"));
  for (const z of ["plan-einstellungen", "plan-modell", "plan-tests"]) assert.ok(!e.includes(z), "Einstellungen: " + z);
});

test("Doku und Service Worker", () => {
  assert.match(R("sw.js"), /const CACHE = "notebook-v99(?:92(?:4-plan-ort|5-krank-rueckkehr|6-krank-hinweis|7-coach-ueberschuss|8-krank-zyklus|9-coach-genau)|930-coach-bild|931-intensitaet|932-ergebnis-bild|933-laktat|934-zyklus-mind|935-umbruch|936-erholung|937-phasenblatt|938-entwicklung|939-planunter|940-umfang|941-heute-enduco|942-reaktionen-ausdauer|943-analyse-grafik|944-profil-liste|945-profil-blaetter|946-rennen-schritte|947-optionen-heute|948-historie|949-rennen-schwimmen|950-laktat-karte|951-bestleistungen|952-schrift-enduco|953-koerper|954-tagebuch|955-karte-einfach|956-plan-qualitaet|957-status-blatt|958-kalender-karten|959-planvergleich|960-einheit-planen|961-technik|962-trainingsdaten|963-plan|964-abschluss|965-karte-bedienung|966-checkin|967-zahlen|968-monitoring|969-planer-reiter|970-analyse|971-karte-skitour-text|972-effizienz|973-wissen-links|974-karte-zaehlung)-2026-12-1[01234]"/);
  assert.match(R("CHANGELOG.md"), /## V9\.99\.24 · /);
  assert.match(R("docs/anleitung/plan.md"), /plan-ort-1\.0/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.99\.24 \(/);
});
