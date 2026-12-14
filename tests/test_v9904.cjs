/* V9.90.4 stufentest-plausibel-1.0 (Silas 7.12.2026: «was passiert, wenn die Laktatwerte auf einmal schlecht sind, der Stufentest schlecht läuft – werden die Zonen richtig angepasst?
   wertet er die Stufentests richtig aus?»). Ein Stufentest ändert die Zonen nie von selbst; der Vorschlag braucht Silas' Bestätigung. Neu prüft er die Abweichung der neuen
   Schwellen von den aktiven Zonen und warnt bei einem Einbruch oder Sprung. Alles mit erfundenen Tests. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const V62 = require("../js/v62.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const rad = (lt1, lt2, o) => Object.assign({ test: "t-rad-" + lt1 + "-" + lt2, datum: "2026-12-01", sport: "rad", protokoll: "demo-rad", datenstatus: "bestätigt", ausbelastet: true,
  stufen: [120, 160, 200, 240, 280, 320].map((x, i) => ({ x, la: [1, 1, 1.2, 1.8, 3, 5][i], hf: 110 + i * 10 })),
  methoden: { a: { x: lt1, hf: 140 }, b: { x: lt2, hf: 165 } }, lt1: { lo: lt1, hi: lt1, methoden: ["a"] }, lt2: { lo: lt2, hi: lt2, methoden: ["b"] } }, o || {});
const lauf = (lt1, lt2) => ({ test: "t-lauf", datum: "2026-12-01", sport: "lauf", protokoll: "demo-lauf", datenstatus: "bestätigt", ausbelastet: true,
  stufen: [9, 10, 11, 12, 13, 14].map((x, i) => ({ x, hf: 135 + i * 9 })), methoden: { a: { x: lt1, hf: 150 }, b: { x: lt2, hf: 172 } }, lt1: { lo: lt1, hi: lt1, methoden: ["a"] }, lt2: { lo: lt2, hi: lt2, methoden: ["b"] } });
const aktiv = (t) => ({ skalen: V62.zonenVorschlag(t, {}).skalen });

test("Version und Grenzwerte: LT2 ab 5 %, LT1 ab 8 % tiefer, Sprung ab 8 % höher", () => {
  assert.equal(V62.VERSIONS.plausibel, "stufentest-plausibel-1.0");
  assert.deepEqual(V62.PLAUSIBEL, { lt1_runter: 0.08, lt2_runter: 0.05, hoch: 0.08 });
});

test("Ohne aktive Zonen oder bei gleichem Test: keine Warnung", () => {
  const t = rad(200, 280);
  assert.deepEqual(V62.zonenVorschlag(t, {}).warnungen, []);
  assert.deepEqual(V62.zonenVorschlag(t, {}, { basis: null }).warnungen, []);
  assert.deepEqual(V62.zonenVorschlag(t, {}, { basis: aktiv(t) }).warnungen, [], "unverändert");
});

test("Kleine Abweichung (LT2 −3 %, LT1 −4 %): keine Warnung – Messschwankung", () => {
  const v = V62.zonenVorschlag(rad(192, 272), {}, { basis: aktiv(rad(200, 280)) });
  assert.ok(v.ok); assert.deepEqual(v.warnungen, []);
});

test("LT2 bricht ein (300 → 280 W, −6,7 %): Warnung mit Hinweis auf Umfeld und Wiederholung; aktive Zonen bleiben", () => {
  const v = V62.zonenVorschlag(rad(200, 280), {}, { basis: aktiv(rad(205, 300)) });
  assert.equal(v.ok, true, "der Vorschlag selbst bleibt (Bestätigung entscheidet)");
  assert.equal(v.warnungen.length, 1, v.warnungen.join("|"));
  assert.match(v.warnungen[0], /^LT2-Leistung liegt 6,\d % unter deinen aktiven Zonen/);
  assert.match(v.warnungen[0], /müder Testtag/); assert.match(v.warnungen[0], /wiederhol den Test/); assert.match(v.warnungen[0], /bleiben bis zu deiner Bestätigung unverändert/);
});

test("LT1 bricht ein (−10 %): eigene Warnung; beide zusammen zwei Warnungen", () => {
  const nur1 = V62.zonenVorschlag(rad(180, 300), {}, { basis: aktiv(rad(200, 300)) });
  assert.equal(nur1.warnungen.length, 1); assert.match(nur1.warnungen[0], /^LT1-Leistung liegt 10,0 % unter/);
  const beide = V62.zonenVorschlag(rad(180, 270), {}, { basis: aktiv(rad(200, 300)) });
  assert.equal(beide.warnungen.length, 2); assert.match(beide.warnungen[0], /^LT1/); assert.match(beide.warnungen[1], /^LT2/);
});

test("Sprung nach oben (+10 %): Prüfung des Protokolls statt Jubel", () => {
  const v = V62.zonenVorschlag(rad(220, 330), {}, { basis: aktiv(rad(200, 300)) });
  assert.equal(v.warnungen.length, 2); assert.match(v.warnungen[1], /^LT2-Leistung liegt 10,0 % über deinen aktiven Zonen/);
  assert.match(v.warnungen[1], /gleiches Protokoll/); assert.match(v.warnungen[1], /ausbelastet/);
  const klein = V62.zonenVorschlag(rad(208, 312), {}, { basis: aktiv(rad(200, 300)) });
  assert.deepEqual(klein.warnungen, [], "+4 % ist normaler Fortschritt");
});

test("Laufen: Tempo (s/km) – langsamer ist schlechter, schneller besser; Text sagt «Tempo»", () => {
  const alt = aktiv(lauf(11, 13.4)), schlecht = V62.zonenVorschlag(lauf(10, 12.5), {}, { basis: alt });
  assert.ok(schlecht.ok); assert.equal(schlecht.warnungen.length, 2, schlecht.warnungen.join("|"));
  assert.match(schlecht.warnungen[0], /^LT1-Tempo liegt .* % unter deinen aktiven Zonen/);
  const gut = V62.zonenVorschlag(lauf(12, 14.5), {}, { basis: alt });
  assert.ok(gut.warnungen.every((w) => /über deinen aktiven Zonen/.test(w)) && gut.warnungen.length === 2);
});

test("Puls zählt nicht: andere Pulsgrenzen allein lösen nie eine Warnung aus", () => {
  const w = V62.plausibel([{ key: "rad_hf", metrik: "puls", zonen: [] }], { skalen: [{ key: "rad_hf", metrik: "puls", zonen: [] }] }, "rad");
  assert.deepEqual(w, []);
  assert.deepEqual(V62.plausibel(null, null, "rad"), []);
});

test("Seite: Warnungen stehen als Hinweis über dem Knopf «Zonen übernehmen» und werden dem Vorschlag mit dem aktiven Profil übergeben", () => {
  const u = R("js/v5-ui.js");
  assert.match(u, /W\.zonenVorschlag\(t, ZV\.wahl\[sp\], \{ namen, basis \}\)/);
  assert.match(u, /\(v\.warnungen \|\| \[\]\)\.map\(\(w\) => `<p class="verdict warn" role="status">\$\{esc\(w\)\}<\/p>`\)/);
});

test("Dokumentation und Zwischenspeicher: V9.90.4", () => {
  assert.match(R("CHANGELOG.md"), /V9\.90\.4/);
  assert.match(R("docs/offen-nach-v55.md"), /stufentest-plausibel-1\.0/);
  assert.match(R("docs/anleitung/laktat.md"), /stufentest-plausibel-1\.0/);
  assert.match(R("docs/anleitung/dateien.md"), /stufentest-plausibel-1\.0/);
  assert.match(R("CLAUDE.md"), /test_v9904/);
  assert.match(R("sw.js"), /notebook-v9(?:904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-2026-12-(?:0[789]|1[01234])/);
});
