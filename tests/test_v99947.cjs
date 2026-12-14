/* V9.99.47 – «Optionen für heute» ohne Erklärabsatz, Erklärung hinter «So wird gerechnet ›» (optionen-heute-2.0).
   Geprüft wird der Aufbau im Quelltext (js/v6-heute.js, css/v6.css, sw.js) und die Dokumentation; das Verhalten im Browser prüft tools/durchklick_optionen_heute.py.
   Alle Werte in diesem Test sind erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("sw.js: Cache-Name V9.99.47", () => {
  assert.match(R("sw.js"), /const CACHE = "notebook-v99(?:947-optionen-heute|948-historie|949-rennen-schwimmen|950-laktat-karte|951-bestleistungen|952-schrift-enduco|953-koerper|954-tagebuch|955-karte-einfach|956-plan-qualitaet|957-status-blatt|958-kalender-karten|959-planvergleich|960-einheit-planen|961-technik|962-trainingsdaten|963-plan|964-abschluss|965-karte-bedienung|966-checkin|967-zahlen|968-monitoring|969-planer-reiter|970-analyse|971-karte-skitour-text|972-effizienz|973-wissen-links|974-karte-zaehlung)-2026-12-1[234]"/);
});

test("Optionen für heute: nur ein Satz zum Zustand, kein Erklärabsatz, keine internen Kürzel auf dem Blatt", () => {
  const v = R("js/v6-heute.js"), a = v.indexOf("H.optionen = function"), b = v.indexOf("H.rechnung = function"), z = v.slice(a, b);
  assert.ok(a > 0 && b > a);
  assert.ok(z.includes('<p class="st-text">${esc(st.text)}.</p>'));
  assert.ok(!z.includes("Stand zu Tagesbeginn") && !z.includes("Coggan") && !z.includes("Kein medizinisches Mass"));
  assert.ok(!z.includes("pa.v") && !z.includes("VERSIONS.status"), "keine internen Kürzel");
  assert.ok(!z.includes("Eigene Einheiten planst du in Mein Plan"), "der Hinweis steht im Blatt «So wird gerechnet»");
  // Zeile im Statusblock; ohne Status als Listenzeile
  assert.ok(z.includes('class="ek-mehr" data-akt="rechnung">So wird gerechnet'));
  assert.ok(/if \(!pa\) akt\.push\(\["info", "So wird gerechnet"/.test(z));
  assert.ok(z.includes('if (a === "rechnung") { H.rechnung(); return; }'));
});

test("Blatt «So wird gerechnet»: beide Texte, ohne Kürzel, ‹ führt zurück zu den Optionen", () => {
  const v = R("js/v6-heute.js"), a = v.indexOf("H.rechnung = function"), z = v.slice(a, a + 2200);
  assert.ok(a > 0);
  for (const t of ["So wird gerechnet", "Stand zu Tagesbeginn", "Coggan", "Kein medizinisches Mass", "Eigene Einheiten und Garmin", "An Garmin senden", "ek-rechnung", "data-rz-zur", "H.optionen()"]) assert.ok(z.includes(t), t);
  assert.ok(!z.includes("pa.v") && !z.includes("VERSIONS"), "keine internen Kürzel");
});

test("CSS: nur Variablen (optionen-heute-2.0)", () => {
  const c = R("css/v6.css"), a = c.indexOf("V9.99.47 optionen-heute-2.0"), z = c.slice(a);
  assert.ok(a > 0 && z.includes(".ek-rechnung") && z.includes(".ek-mehr"));
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(z) && !/\binset\s*:/.test(z) && !/color-mix/.test(z) && !/\.sub\b/.test(z));
});

test("Dokumentation: CHANGELOG, offene Punkte, Bedienung, Dateien", () => {
  assert.ok(R("CHANGELOG.md").includes("V9.99.47"));
  assert.ok(/\n338\. \*\*V9\.99\.47/.test(R("docs/offen-nach-v55.md")));
  assert.ok(R("docs/anleitung/bedienung-design.md").includes("V9.99.47"));
  const d = R("docs/anleitung/dateien.md");
  assert.ok(d.includes("V9.99.47") && d.includes("durchklick_optionen_heute.py") && d.includes("test_v99947.cjs"));
});
