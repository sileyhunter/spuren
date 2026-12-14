// V9.98.0 Kalender wie enduco, Etappen 3 und 4 (woche-anpassen-1.0, verfuegbarkeit-balken-1.0)
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("✨ → Anpassen/Neu: Ergebnisblatt mit alt → neu, Verwerfen und Akzeptieren, nur im Bearbeiten-Modus und nur bei Änderungen", () => {
  const S = R("js/v78-ui.js");
  assert.match(S, /if \(!B\.leer && B\.zeilen && B\.zeilen\.length && ST\.edit\) \{ ergebnisBlatt\(mo, B, was\); return; \}/);
  for (const t of ["Woche angepasst", "Woche neu geplant", "Folgende Änderungen wurden vorgenommen", "data-k4ev", "data-k4ea", "Verwerfen", "Akzeptieren"]) assert.ok(S.includes(t), t);
  assert.match(S, /E\.zurueck\(\)/);                                        // Verwerfen = ein Schritt zurück im Entwurf
  assert.match(S, /<s>\$\{esc\(z\.slice\(0, k\)\)\}<\/s>/);               // alt durchgestrichen
  assert.match(R("js/v6.js"), /tausch: '<path/);
  assert.match(R("css/v6.css"), /\.k4-erg-z s \{/);
});

test("Verfügbarkeit: Balken Workout-Dauer gegen Trainingsverfügbarkeit, rechnen mit; vergangene Tage zählen nicht", () => {
  const S = R("js/v92-ui.js");
  for (const t of ["data-webal", "Workout-Dauer", "Trainingsverfügbarkeit", "we-bal-b", "data-wealle", "Alle Tage zurücksetzen"]) assert.ok(S.includes(t), t);
  assert.match(S, /t\.rennen \|\| t\.date < h \? 0/);
  assert.match(S, /if \(z\.rennen \|\| z\.vorbei\) continue;/);
  assert.match(S, /summen\(\);\n\s*const al = /);                             // der Regler und die Chips rechnen über zeig() mit
  assert.match(S, /\$\{stdM \? "" : `<div class="we-bal"/);                 // nur in «Einzelne Woche»
});

test("CSS ohne feste Farben, Cache nachgeführt", () => {
  const c = R("css/v6.css"), a = c.slice(c.indexOf("V9.98.0 woche-anpassen-1.0"));
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(a.replace(/\/\*[\s\S]*?\*\//g, "")), "keine festen Farben");
  assert.match(R("sw.js"), /notebook-v99(?:90-analyse-filter|91-status|92-checkin|93-regler|94-rennen|95-checkin-uebersicht|96-rennen-erfassen|97-status-verlauf|98-trainingsdaten|99-rennen-verlauf|910-vergleich-enduco|911-rennen-ueberlagerung|912-status-aendern|913-krank-optik|914-planliste|915-rennen-offiziell|917-wochenart-lager|918-coach-fragt|919-ergebnis-liste|920-kopf-klein|921-urlaub|922-einstellungen|923-profil-kopf|924-plan-ort|925-krank-rueckkehr|926-krank-hinweis|927-coach-ueberschuss|928-krank-zyklus|929-coach-genau|930-coach-bild|931-intensitaet|932-ergebnis-bild|933-laktat|934-zyklus-mind|935-umbruch|936-erholung|937-phasenblatt|938-entwicklung|939-planunter|940-umfang|941-heute-enduco|942-reaktionen-ausdauer|943-analyse-grafik|944-profil-liste|945-profil-blaetter|946-rennen-schritte|947-optionen-heute|948-historie|949-rennen-schwimmen|950-laktat-karte|951-bestleistungen|952-schrift-enduco|953-koerper|954-tagebuch|955-karte-einfach|956-plan-qualitaet|957-status-blatt|958-kalender-karten|959-planvergleich|960-einheit-planen|961-technik|962-trainingsdaten|963-plan|964-abschluss|965-karte-bedienung|966-checkin|967-zahlen|968-monitoring|969-planer-reiter|970-analyse|971-karte-skitour-text|972-effizienz|973-wissen-links|974-karte-zaehlung)-2026-12-(?:09|1[01234])/);
});
