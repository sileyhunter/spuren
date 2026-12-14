// Abnahmetests V9.71.0 (Silas am 6.12.2026: Ampel-Text weg, «Nach dem Training» in die Aktivität, Aktivität und Kalender mehr nach enduco):
// nachher-in-aktivitaet-1.0, ampel-still-1.0, kalender-enduco-1.1. Alle Werte sind erfunden. Aufruf: node --test tests/test_v9710.cjs
// Das Verhalten im Browser prüft tools/durchklick_aktivitaet.py (Chrome, Demo); hier die Quelltexte, die Daten und die Doku.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const V81 = require("../js/v81.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("Die Leiste «Nach dem Training» unter den Aktivitäten ist weg (Heute, Tagesblatt), die Funktionen für die Aktivität sind da", () => {
  const ui = R("js/v81-ui.js");
  assert.ok(!/N\.zeile\s*=/.test(ui), "V81UI.zeile entfernt");
  assert.match(ui, /N\.karte = function \(host, a, offen\)/); assert.match(ui, /N\.notizKurz = function \(a\)/); assert.match(ui, /N\.blatt = function \(aid, zurueck\)/);
  assert.ok(!R("js/v6-heute.js").includes("V81UI.zeile"), "Heute ruft die Leiste nicht mehr auf");
  assert.ok(!R("index.html").includes("V81UI.zeile") && !R("index.html").includes("V81UI ? V81UI.zeile"), "Tagesblatt auch nicht");
  for (const f of ["css/v6.css", "index.html", "js/v7-ui.js"]) assert.ok(!/nt-zeile/.test(R(f)), f + ": keine Reste der Leiste");
});

test("Blatt und Karte teilen sich die Eingaben: eine Quelle für RPE, Gefühl, Erwartung, Intervalle, Magen, Energie, Notiz", () => {
  const ui = R("js/v81-ui.js");
  assert.match(ui, /function kontext\(a\)/); assert.match(ui, /function felderHtml\(k\)/); assert.match(ui, /function binden\(root, k, nachSpeichern\)/);
  assert.equal((ui.match(/data-ntn/g) || []).length >= 2, true, "Notizfeld einmal im Aufbau, einmal beim Lesen");
  assert.equal((ui.match(/Inbox\.upsert\("rpe"/g) || []).length, 1, "ein einziger Speicherweg in die Liste «rpe»");
  const ex = R("js/explorer.js");
  assert.match(ex, /<div id="ex-nt"><\/div>/); assert.match(ex, /V81UI\.karte\(\$\("ex-nt"\), a, !!\(opt && opt\.rpe\)\)/);
  assert.match(R("js/v7-ui.js"), /V81UI\.notizKurz\(a\)/);
});

test("Datenformat unverändert: ein Eintrag «rpe» braucht weiter eine ganze RPE von 1 bis 10; die Notiz bleibt im Eintrag", () => {
  const a = { id: "a1", date: "2026-12-05", sport: "rad", dur: 4700, mv: 4700 };
  assert.equal(V81.eintrag(a, { rpe: null, notiz: "nur Notiz" }, "2026-12-05T18:00:00.000Z", null), null, "ohne RPE kein Eintrag");
  const e = V81.eintrag(a, { rpe: 6, notiz: "Wind von vorn", gefuehl: "normal", erwartung: "wie erwartet" }, "2026-12-05T18:00:00.000Z", null);
  assert.ok(e && e.rpe === 6 && e.notiz === "Wind von vorn");
});

test("Ampel still: entschieden heisst keine Karte; die Frage und der Krankheits-Ruhetag bleiben im Code", () => {
  const u = R("js/v74-ui.js");
  assert.match(u, /ampel-still-1\.0 \(V9\.71\.0/);
  assert.match(u, /A\.status === "vorsichtig" && ds === h && !A\.offen\) \{\s*\/\/ ampel-still-1\.0/);
  assert.match(u, /Heute lieber locker\?/); assert.match(u, /A\.status === "krank"/);
  assert.ok(!/Ampel: Vorsicht – heute wie geplant \(deine Wahl\)/.test(u), "der Hinweis mit «Doch anpassen» ist weg");
});

test("Aktivität nach enduco: Kopf mit Etikett, Titel, Chips, Kennzahlen; «Mein Plan» als Karte; keine Versionskennung im Text", () => {
  const ex = R("js/explorer.js");
  assert.match(ex, /function kopfHtml\(c, a\)/); assert.match(ex, /class="ex-etikett"/); assert.match(ex, /class="card ex-kpi"/);
  assert.ok(!/<small>\(\$\{esc\(r\.v\)\}\)<\/small>/.test(ex), "«(laufvergleich-1.1)» nicht mehr als Text");
  const ui = R("js/v81-ui.js");
  assert.match(ui, /ex-plankarte/); assert.match(ui, /geplant<\/small>/); assert.match(ui, /absolviert<\/small>/);
  const css = R("css/v6.css");
  for (const k of [".nt-karte", ".nt-kopf", ".ex-kpi", ".ex-plankarte", ".ex-vgl-z", ".ek-notiz"]) assert.ok(css.includes(k), k + " im CSS");
});

test("Kalender: Wochentitel wird nicht mehr abgeschnitten, Pillen mit zwei Sportarten passen", () => {
  const css = R("css/v6.css"), i = css.indexOf("kalender-enduco-1.1");
  assert.ok(i > 0, "Abschnitt vorhanden"); const teil = css.slice(i);
  assert.match(teil, /\.kal-v7\.k4 \.k4-wbar \{ flex-direction: column;/); assert.match(teil, /white-space: normal; overflow: visible; text-overflow: clip/);
  assert.match(teil, /\.k4-r-p:has\(\.k4-r-ic \+ \.k4-r-ic\)/);
});

test("Doku und Datenschutz: CHANGELOG, offene Punkte, Testliste, Cache, Demo; keine echten Werte", () => {
  assert.match(R("CHANGELOG.md"), /## V9\.71\.0 · 06\.12\.2026 · «Nach dem Training»/); assert.match(R("CHANGELOG.md"), /nachher-in-aktivitaet-1\.0/);
  assert.match(R("docs/offen-nach-v55.md"), /\n271\. \*\*V9\.71\.0/);
  const cl = R("CLAUDE.md"); assert.ok(cl.includes("tests/test_v9710.cjs") && cl.includes("tools/durchklick_aktivitaet.py"));
  assert.match(R("sw.js"), /const CACHE = "notebook-v9(?:710-nachher-in-aktivitaet|720-abstecher-weg|730-testumfeld|740-plan-layout|750-anpassung-leise|760-wiedereinstieg|770-coach-auto|780-wetter-plan|790-zeitformat-enduco|800-roboter|810-woche-start|820-quellen-schrift|830-bib-flaeche|850-einheit-roboter|860-plan-einheit|880-heute-schalter|883-brouter-bremse|884-bremse-watchdog|890-plan-anpassung|891-saison-danach|892-skitour-anschluss|900-trainingslager|901-profilbild|902-rennen|903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-/);
  assert.ok(!R("demo.html").includes("V81UI.zeile"), "Demo neu erzeugt (ohne die Leiste im Tagesblatt)");
  for (const f of ["js/v81-ui.js", "js/explorer.js", "tools/durchklick_aktivitaet.py"]) assert.ok(!/SPUREN_PW\s*=\s*\S/.test(R(f)), f + ": kein Passwort");
  assert.ok(/V9\.71\.0/.test(R("docs/anleitung/dateien.md")), "dateien.md führt V9.71.0");
});
