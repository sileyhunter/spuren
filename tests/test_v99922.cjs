/* V9.99.22 einstellungen-ordnung-1.0 (Silas 10.12.2026: «Einstellungen aufräumen wie enduco, jedes nur an einem Ort»): das Blatt «Einstellungen» führt nur Daten, Darstellung
   und ausgeblendete Karten; Training und Labor stehen nur im Profil. Quelltext-Prüfung; den Durchklick macht tools/durchklick_einstellungen.py. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const R = (f) => fs.readFileSync(require("node:path").join(__dirname, "..", f), "utf8");
const S = R("js/v59.js");
const profil = S.slice(S.indexOf("V.profilSeite = function"), S.indexOf("V.einstellungen = function"));
const blatt = S.slice(S.indexOf("V.einstellungen = function"));

test("Profil führt Training und Labor, jede Zeile genau einmal", () => {
  for (const z of ['zeile("wissen"', 'zeile("laktat#zc-card"', 'zeile("laktat"', 'zeile("einstellungen"', 'zeile("einstellungen#direkt"', 'zeile("labor"', 'zeile("bibliothek"'])
    assert.equal(profil.split(z).length - 1, 1, z);
});

test("Blatt «Einstellungen»: Daten, Darstellung, ausgeblendete Karten – ohne Zeilen, die das Profil schon hat", () => {
  for (const id of ["es-direkt", "es-verlauf", "es-bed", "es-aus"]) assert.ok(blatt.includes(`id="${id}"`), id);
  assert.ok(!/data-esz/.test(blatt.slice(0, blatt.indexOf("V.profilbildBinden"))), "keine Profil-Zeilen mehr im Blatt");
  for (const t of ["es-training", "es-labor", "Labor öffnen", "Methodische Grundlagen", "Laktat und Schwellen", "Labor (Expertenbereich)"]) assert.ok(!blatt.includes(t), t + " nur noch im Profil");
  assert.ok(!/es-training|es-labor/.test(R("css/v6.css")), "CSS der entfernten Abschnitte weg");
});

test("Dokumentation und Cache führen V9.99.22", () => {
  assert.match(R("CHANGELOG.md"), /\n## V9\.99\.22 /);
  assert.match(R("docs/anleitung/plan.md"), /einstellungen-ordnung-1\.0/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.99\.22/);
  assert.match(R("sw.js"), /const CACHE = "notebook-v99(?:922-einstellungen|923-profil-kopf|924-plan-ort|925-krank-rueckkehr|926-krank-hinweis|927-coach-ueberschuss|928-krank-zyklus|929-coach-genau|930-coach-bild|931-intensitaet|932-ergebnis-bild|933-laktat|934-zyklus-mind|935-umbruch|936-erholung|937-phasenblatt|938-entwicklung|939-planunter|940-umfang|941-heute-enduco|942-reaktionen-ausdauer|943-analyse-grafik|944-profil-liste|945-profil-blaetter|946-rennen-schritte|947-optionen-heute|948-historie|949-rennen-schwimmen|950-laktat-karte|951-bestleistungen|952-schrift-enduco|953-koerper|954-tagebuch|955-karte-einfach|956-plan-qualitaet|957-status-blatt|958-kalender-karten|959-planvergleich|960-einheit-planen|961-technik|962-trainingsdaten|963-plan|964-abschluss|965-karte-bedienung|966-checkin|967-zahlen|968-monitoring|969-planer-reiter|970-analyse|971-karte-skitour-text|972-effizienz|973-wissen-links|974-karte-zaehlung)-2026-12-1[01234]"/);
});
