/* V9.99.26 krank-hinweis-1.0: gespeicherte (festgehaltene) Wochen. Die Krankheits-Regel ändert eine gespeicherte Woche nie still; der Test bleibt stehen
   und der Hinweis sagt es ehrlich (statt «nicht eingeplant»). Gefunden beim Durchrechnen mit echten Wochen (eine Woche war gespeichert). */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const R = (f) => fs.readFileSync(require("node:path").join(__dirname, "..", f), "utf8");

test("Gespeicherte Woche: Hinweis «steht noch in deiner gespeicherten Woche» statt «nicht eingeplant», wenn der Test dort noch steht", () => {
  const u = R("js/v64-ui.js");
  assert.match(u, /const krankFest = \(x\) =>/);
  assert.match(u, /steht noch in deiner gespeicherten Woche/);
  assert.match(u, /e\.art === "test"/, "nur wenn die Woche den Test wirklich noch enthält");
  assert.match(u, /wPlan: krankFest\(w\)/);
  assert.match(u, /const wH = krankFest\(/);
  assert.match(u, /Diese Woche ist gespeichert und bleibt, wie sie ist/, "auch der «lockere Woche»-Hinweis sagt es, wenn die gespeicherte Woche nicht locker ist");
  // die Umschreibung selbst (gleiche Regeln wie im Code) auf Beispielen
  const re = /^(.+ am (\d+)\.(\d+)\.) nicht eingeplant (\(.+\)) – im Testkalender verschieben$/;
  const m = re.exec("Stufentest am 17.12. nicht eingeplant (Rückkehr nach Krankheit, Test frühestens ab 21.12.) – im Testkalender verschieben");
  assert.ok(m && m[1] === "Stufentest am 17.12." && +m[2] === 17 && +m[3] === 12 && m[4] === "(Rückkehr nach Krankheit, Test frühestens ab 21.12.)");
  assert.ok(re.exec("CSS-Test am 5.1. nicht eingeplant (du bist krank) – im Testkalender verschieben"));
});

test("Aufbau-Hinweis nur, wenn die Woche nicht schon eine Erholungswoche ist", () => {
  assert.match(R("js/v64.js"), /KR\.aufbau && !c\.erholung\) hinweise\.push\("Nach der Krankheit:/);
});

test("Doku und Service Worker", () => {
  assert.match(R("sw.js"), /const CACHE = "notebook-v99(?:926-krank-hinweis|927-coach-ueberschuss|928-krank-zyklus|929-coach-genau|930-coach-bild|931-intensitaet|932-ergebnis-bild|933-laktat|934-zyklus-mind|935-umbruch|936-erholung|937-phasenblatt|938-entwicklung|939-planunter|940-umfang|941-heute-enduco|942-reaktionen-ausdauer|943-analyse-grafik|944-profil-liste|945-profil-blaetter|946-rennen-schritte|947-optionen-heute|948-historie|949-rennen-schwimmen|950-laktat-karte|951-bestleistungen|952-schrift-enduco|953-koerper|954-tagebuch|955-karte-einfach|956-plan-qualitaet|957-status-blatt|958-kalender-karten|959-planvergleich|960-einheit-planen|961-technik|962-trainingsdaten|963-plan|964-abschluss|965-karte-bedienung|966-checkin|967-zahlen|968-monitoring|969-planer-reiter|970-analyse|971-karte-skitour-text|972-effizienz|973-wissen-links|974-karte-zaehlung)-2026-12-1[01234]"/);
  assert.match(R("CHANGELOG.md"), /## V9\.99\.26 · /);
  assert.match(R("docs/anleitung/plan.md"), /krank-hinweis-1\.0/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.99\.26 \(/);
});
