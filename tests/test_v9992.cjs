// V9.99.2 Check-in mit Reglern (checkin-regler-1.0), Silas 9.12.2026: «das mit den Schiebern von enduco übernehmen, Layout auch». Alle Werte erfunden.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const P = R("js/v59.js"), a = P.slice(P.indexOf("V.checkinBlatt = function"), P.indexOf("V.gefuehlKarte = function"));

test("Seite 1: fünf Regler 1–7, Ausgangsstellung durchschnittlich, «Weiter» statt «Speichern»", () => {
  assert.match(a, /MITTE = Math\.ceil\(N \/ 2\)/);
  assert.match(a, /CI\.wahl\[f\.k\] = MITTE/);
  assert.match(a, /<input type="range" class="ci-range" min="1" max="\$\{N\}" step="1" value="\$\{v\}" data-q="\$\{f\.k\}" aria-labelledby="ci-l-\$\{f\.k\}" aria-valuetext=/);
  assert.match(a, /data-ci="weiter">Weiter/);
  assert.match(a, /"<i><\/i>"\.repeat\(N\)/);
  assert.match(a, /setProperty\("--ci", `var\(--c7-\$\{v\}\)`\)/);
  assert.ok(!a.includes("ci-skala"), "keine Tippleiste mehr");
});

test("Seite 2: Schmerzen, krank oder verletzt, Notiz, Speichern; Zurück behält die Werte", () => {
  const b = a.slice(a.indexOf("function checkinSeite2"));
  for (const t of ["data-sz", "data-so", 'data-ci="krank"', 'class="ci-n"', 'data-ci="speichern"', 'data-ci="zurueck"']) assert.ok(b.includes(t), t);
  assert.match(a, /zu\.onclick = \(\) => V\.checkinBlatt\(1\)/);
  assert.match(a, /if \(seite === undefined\) CI\.vonEintrag = false/);
  assert.match(a, /w\.onclick = \(\) => V\.checkinBlatt\(2\)/);
});

test("Speichern wie bisher (befinden-2.1), Stufen 1–7, Entscheid der Ampel bleibt bei Krankheitszeichen und Schmerzen", () => {
  assert.match(a, /await speichern\(\); CI\.vonEintrag = false/);
  assert.match(P, /L\(\)\.checkinEintrag\(heuteISO\(\), CI\.wahl,/);
  const L = require("../js/v59-logik.js");
  const f = L.checkinEintrag("2026-12-09", { schlaf: 4, muede: 4, muskel: 4, stress: 4, motivation: 4 }, {});
  assert.ok(f && f.schlaf === 4 && f.skala === 7, "Mittelstellung ist ein gültiger Eintrag");
  const g = L.checkinEintrag("2026-12-09", { schlaf: 1, muede: 7, muskel: 4, stress: 4, motivation: 4 }, { krank: true });
  assert.ok(g && g.schlaf === 1 && g.muede === 7);
});

test("CSS: Regler mit Farbverlauf aus den Variablen, keine festen Farben, Cache nachgeführt", () => {
  const c = R("css/v6.css"), t = c.slice(c.indexOf("V9.99.2 checkin-regler-1.0"));
  assert.ok(t.includes(".ci-range::-webkit-slider-thumb") && t.includes(".ci-range::-moz-range-thumb"));
  assert.ok(t.includes("var(--c7-1), var(--c7-2), var(--c7-3), var(--c7-4), var(--c7-5), var(--c7-6), var(--c7-7)"));
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(t.replace(/\/\*[\s\S]*?\*\//g, "")), "keine festen Farben");
  assert.match(R("sw.js"), /notebook-v99(?:92-checkin|93-regler|94-rennen|95-checkin-uebersicht|96-rennen-erfassen|97-status-verlauf|98-trainingsdaten|99-rennen-verlauf|910-vergleich-enduco|911-rennen-ueberlagerung|912-status-aendern|913-krank-optik|914-planliste|915-rennen-offiziell|917-wochenart-lager|918-coach-fragt|919-ergebnis-liste|920-kopf-klein|921-urlaub|922-einstellungen|923-profil-kopf|924-plan-ort|925-krank-rueckkehr|926-krank-hinweis|927-coach-ueberschuss|928-krank-zyklus|929-coach-genau|930-coach-bild|931-intensitaet|932-ergebnis-bild|933-laktat|934-zyklus-mind|935-umbruch|936-erholung|937-phasenblatt|938-entwicklung|939-planunter|940-umfang|941-heute-enduco|942-reaktionen-ausdauer|943-analyse-grafik|944-profil-liste|945-profil-blaetter|946-rennen-schritte|947-optionen-heute|948-historie|949-rennen-schwimmen|950-laktat-karte|951-bestleistungen|952-schrift-enduco|953-koerper|954-tagebuch|955-karte-einfach|956-plan-qualitaet|957-status-blatt|958-kalender-karten|959-planvergleich|960-einheit-planen|961-technik|962-trainingsdaten|963-plan|964-abschluss|965-karte-bedienung|966-checkin|967-zahlen|968-monitoring|969-planer-reiter|970-analyse|971-karte-skitour-text|972-effizienz|973-wissen-links|974-karte-zaehlung)-2026-12-(?:09|1[01234])/);
});
