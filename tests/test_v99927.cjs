/* V9.99.27 tagescoach-1.2: neuer Coach-Anlass «ueberschuss» (zu viel Umfang in der Woche, auch durch Training an einem freien Tag → längste kommende lockere
   Einheit kürzen). Die Rechenregeln stehen in tests/test_v83.cjs; hier: die Stellen, die Anlass und Art kennen müssen, und Doku und Service Worker. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const R = (f) => fs.readFileSync(require("node:path").join(__dirname, "..", f), "utf8");
const V83 = require("../js/v83.js");

test("Anlass und Art sind überall bekannt (JS, Python, Anzeige)", () => {
  assert.ok(V83.ANLASS.includes("ueberschuss") && V83.ARTEN.includes("kuerzen"));
  assert.match(R("js/v83.js"), /\(morgen\|last\|zeit\|nachholen\|ausgefallen\|schmerz\|umfang\|gang\|ueberschuss\)/);
  assert.match(R("tools/tagescoach.py"), /umfang\|gang\|ueberschuss\)/);
  assert.match(R("tools/tagescoach.py"), /"z1", "kuerzen"\)/);
  assert.match(R("js/v83-ui.js"), /ueberschuss: "Überschuss"/);
});

test("Kürzen bleibt vorsichtig: nie hart, nie unter 45 min, höchstens 30 %", () => {
  assert.deepEqual(V83.UEBERSCHUSS, { min_plus: 45, faktor: 1.25, anteil: 0.5, max_anteil: 0.3, min_minus: 15, min_rest: 45 });
  assert.match(V83.VERSIONS.coach, /^tagescoach-1\.(?:2|3)$/);
  assert.deepEqual(V83.AUTO, [], "immer als Frage, nichts still");
});

test("Wissen, Doku und Service Worker", () => {
  assert.match(R("js/wissen.js"), /Zu viel Umfang \(1\.2\)/);
  assert.match(R("js/wissen.js"), /tagescoach-1\.(?:2|3)\)\.<\/b> Acht Fälle/);
  assert.match(R("sw.js"), /const CACHE = "notebook-v99(?:927-coach-ueberschuss|928-krank-zyklus|929-coach-genau|930-coach-bild|931-intensitaet|932-ergebnis-bild|933-laktat|934-zyklus-mind|935-umbruch|936-erholung|937-phasenblatt|938-entwicklung|939-planunter|940-umfang|941-heute-enduco|942-reaktionen-ausdauer|943-analyse-grafik|944-profil-liste|945-profil-blaetter|946-rennen-schritte|947-optionen-heute|948-historie|949-rennen-schwimmen|950-laktat-karte|951-bestleistungen|952-schrift-enduco|953-koerper|954-tagebuch|955-karte-einfach|956-plan-qualitaet|957-status-blatt|958-kalender-karten|959-planvergleich|960-einheit-planen|961-technik|962-trainingsdaten|963-plan|964-abschluss|965-karte-bedienung|966-checkin|967-zahlen|968-monitoring|969-planer-reiter|970-analyse|971-karte-skitour-text|972-effizienz|973-wissen-links|974-karte-zaehlung)-2026-12-1[01234]"/);
  assert.match(R("CHANGELOG.md"), /## V9\.99\.27 · /);
  assert.match(R("docs/anleitung/plan.md"), /tagescoach-1\.2 \(V9\.99\.27/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.99\.27 \(/);
});
