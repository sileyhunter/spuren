/* V9.99.20 kopf-klein-1.0 (Silas 10.12.2026, wie enduco): Kopfleiste «Ironman Notebook» nur auf Home, Seitentitel klein. Nur CSS; das Aussehen prüft der Roboter
   (tools/roboter.py, Bilder aller Ansichten). Hier die Regeln im Quelltext. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const R = (f) => fs.readFileSync(require("node:path").join(__dirname, "..", f), "utf8");
const BLOCK = () => { const c = R("css/v6.css"); const i = c.indexOf("/* V9.99.20 kopf-klein-1.0"); assert.ok(i > 0, "Block V9.99.20 fehlt"); return c.slice(i); };

test("Kopfleiste: ausserhalb von Home nur der Abstand zur Statusleiste; Home zeigt sie wie bisher", () => {
  const B = BLOCK();
  assert.match(B, /body\[data-ansicht\]:not\(\[data-ansicht="heute"\]\) header\.top > \* \{ display: none; \}/);
  assert.match(B, /header\.top \{ min-height: 0; padding-block: env\(safe-area-inset-top, 0px\) 0;/, "der Abstand zur Notch bleibt");
  assert.ok(!/body\[data-ansicht="heute"\] header\.top/.test(B), "Home wird nicht angefasst");
  assert.match(R("index.html"), /document\.body\.dataset\.ansicht = name;/, "showTab setzt die Ansicht, auf die sich die Regel stützt");
  assert.match(R("index.html"), /<header class="top">\s*<h1 class="brand">/, "die Kopfleiste bleibt im HTML (Home)");
});

test("Titel klein: Seitentitel und Kalendermonat 20 px, nur Variablen", () => {
  const B = BLOCK();
  assert.match(B, /\.v7-h1\.gross \{ font: 650 20px\/1\.2 var\(--f-body\);/);
  assert.match(B, /\.kal-v7 #cal-title \{ font: 650 20px\/1\.2 var\(--f-body\);/);
  assert.ok(!/#[0-9a-fA-F]{3,6}\b|rgba?\(/.test(B), "keine festen Farben im neuen Block");
});

test("Blatt «Anpassen oder neu?»: drei kurze Absätze statt eines langen Textes", () => {
  const S = R("js/v78-ui.js"), a = S.indexOf("function anpassenBlatt"), b = S.indexOf("data-k4we", a), t = S.slice(a, b).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  assert.ok(/<b>Anpassen<\/b>/.test(S.slice(a, b)) && /<b>Neu<\/b>/.test(S.slice(a, b)));
  const text = t.slice(t.indexOf("Anpassen zeigt")), woerter = text.split(" ").length;
  assert.ok(woerter < 120, "kurz: " + woerter + " Wörter");
  assert.ok(!/Bestimmte Einheiten behalten|Training optimieren/.test(S.slice(a, b)), "die langen Abschnitte sind weg");
});

test("Dokumentation und Cache führen V9.99.20", () => {
  assert.match(R("CHANGELOG.md"), /\n## V9\.99\.20 /);
  assert.match(R("docs/anleitung/plan.md"), /kopf-klein-1\.0/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.99\.20/);
  assert.match(R("sw.js"), /const CACHE = "notebook-v99(?:920-kopf-klein|921-urlaub|922-einstellungen|923-profil-kopf|924-plan-ort|925-krank-rueckkehr|926-krank-hinweis|927-coach-ueberschuss|928-krank-zyklus|929-coach-genau|930-coach-bild|931-intensitaet|932-ergebnis-bild|933-laktat|934-zyklus-mind|935-umbruch|936-erholung|937-phasenblatt|938-entwicklung|939-planunter|940-umfang|941-heute-enduco|942-reaktionen-ausdauer|943-analyse-grafik|944-profil-liste|945-profil-blaetter|946-rennen-schritte|947-optionen-heute|948-historie|949-rennen-schwimmen|950-laktat-karte|951-bestleistungen|952-schrift-enduco|953-koerper|954-tagebuch|955-karte-einfach|956-plan-qualitaet|957-status-blatt|958-kalender-karten|959-planvergleich|960-einheit-planen|961-technik|962-trainingsdaten|963-plan|964-abschluss|965-karte-bedienung|966-checkin|967-zahlen|968-monitoring|969-planer-reiter|970-analyse|971-karte-skitour-text|972-effizienz|973-wissen-links|974-karte-zaehlung)-2026-12-1[01234]"/);
});
