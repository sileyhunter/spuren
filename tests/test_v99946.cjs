/* V9.99.46 – Rennen eintragen in Schritten und Rennen-Blatt mit Kacheln (rennen-schritte-1.0, rennen-blatt-1.0).
   Geprüft wird der Aufbau im Quelltext (js/v75-ui.js, css/v6.css, sw.js) und die Dokumentation; das Verhalten im Browser prüft tools/durchklick_rennen.py.
   Alle Werte in diesem Test sind erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("sw.js: Cache-Name V9.99.46 oder neuer", () => {
  assert.match(R("sw.js"), /const CACHE = "notebook-v99(?:946-rennen-schritte|947-optionen-heute|948-historie|949-rennen-schwimmen|950-laktat-karte|951-bestleistungen|952-schrift-enduco|953-koerper|954-tagebuch|955-karte-einfach|956-plan-qualitaet|957-status-blatt|958-kalender-karten|959-planvergleich|960-einheit-planen|961-technik|962-trainingsdaten|963-plan|964-abschluss|965-karte-bedienung|966-checkin|967-zahlen|968-monitoring|969-planer-reiter|970-analyse|971-karte-skitour-text|972-effizienz|973-wissen-links|974-karte-zaehlung)-2026-12-1[234]"/);
});

test("Rennen eintragen: fünf Schritte mit Fortschritt, Prioritäts-Zeilen und Zielzeit-Kacheln", () => {
  const v = R("js/v75-ui.js"), a = v.indexOf("function rennenEdit("), b = v.indexOf("M.rennenEdit = "), z = v.slice(a, b);
  assert.ok(a > 0 && b > a);
  for (const t of ["rennen-schritte-1.0", "data-rn-fort", "Schritt ${", "data-rn-gehe", 'data-rn-s="1"', 'data-rn-s="2"', 'data-rn-s="3"', 'data-rn-s="4"', 'data-rn-s="5"', "rn-pz", "data-rn-p=", "rn-kreis", "rn-zeit rn-kacheln", "data-rn-weiter", "data-peok", "data-rn-weg", "data-pe-z"]) assert.ok(z.includes(t), t);
  // dieselbe Prüfung und Speicherung wie bisher
  assert.ok(z.includes("rennenPruefen") && z.includes("zielLesen"));
  // das Hauptrennen (A) lässt sich nicht löschen oder ausblenden
  assert.ok(/alt && R0\.prio !== "A"/.test(z));
  // Löschen und Ausblenden fragen nach (seit V9.99.61 als Blatt «… löschen?» statt zweitem Antippen)
  assert.ok(z.includes("bestaetigen(ov,") && z.includes('ausDaten ? "ausblenden" : "löschen"'));
});

test("Rennen-Blatt: Kacheln, Strecken, «Rennen ändern», Löschen mit Bestätigung, Hauptrennen ohne Löschen", () => {
  const v = R("js/v75-ui.js"), a = v.indexOf("function rennenDetail("), b = v.indexOf("function rennenEdit("), z = v.slice(a, b);
  assert.ok(a > 0 && b > a);
  for (const t of ["rn-kachel", "rn-etappen", "data-rn-aendern", "data-rn-loeschen", "Rennen ändern", "bestaetigen(ov,", "Das Hauptrennen kannst du ändern, aber nicht löschen", 'ic("flagge", 56)']) assert.ok(z.includes(t), t);
  for (const t of ["Sportart", "Distanz", "Zielzeit", "Priorität"]) assert.ok(z.includes(`kachel("${t}"`), t);
  // Einstiege: die Liste und der Plan öffnen zuerst das Blatt
  assert.ok(/data-rn="\$\{esc\(r\.rid\)\}"/.test(v) && /rennenDetail\(/.test(v));
});

test("Priorität: Blatt, Liste und Schritte zeigen die Priorität, die der Plan anwendet (kein A gespeichert → letztes Rennen ist A)", () => {
  const v = R("js/v75-ui.js");
  assert.ok(/function mitPrio\(L\)/.test(v) && v.includes("window.V6.rennenPrio"));
  assert.ok((v.match(/mitPrio\(M\.rennenAlle\(basis\(\)\)\)/g) || []).length >= 3);
  assert.ok(v.includes("RN_PRIO_KURZ") && v.includes('B: "Vorbereitung"'));
});

test("CSS: Schritte und Blatt nutzen nur Variablen (rennen-schritte-1.0, rennen-blatt-1.0)", () => {
  const c = R("css/v6.css"), a = c.indexOf("V9.99.46 rennen-schritte-1.0"), z = c.slice(a);
  assert.ok(a > 0);
  for (const t of [".rn-fort", ".rn-frage", ".rn-pz", ".rn-kreis", ".rn-kacheln", ".rn-kachel", ".rn-etappen", ".rn-weg"]) assert.ok(z.includes(t), t);
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(z.replace(/&#\d+;/g, "")), "keine festen Farben");
  assert.ok(!/\binset\s*:/.test(z) && !/color-mix/.test(z) && !/\.sub\b/.test(z));
});

test("Dokumentation: CHANGELOG, offene Punkte, Bedienung", () => {
  assert.ok(R("CHANGELOG.md").includes("V9.99.46"));
  assert.ok(/\n337\. \*\*V9\.99\.46/.test(R("docs/offen-nach-v55.md")));
  assert.ok(R("docs/anleitung/bedienung-design.md").includes("V9.99.46"));
});
