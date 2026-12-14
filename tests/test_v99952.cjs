/* V9.99.52 – Schrift und Grössen wie enduco (schrift-enduco-1.0): Nebentext, Karten und Titel im gleichen Massstab neben den enduco-Bildern gemessen.
   Nur CSS (css/v6.css) und Cache-Name; keine Rechnung, kein Speicher. Aufbau im Quelltext geprüft, Wirkung im Browser mit den Durchklicks und dem Roboter.
   Alle Werte in diesem Test sind erfunden oder reine Stilwerte. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const css = R("css/v6.css");
const k = css.indexOf("/* ---------- V9.99.52 schrift-enduco-1.0");
const block = css.slice(k);

test("sw.js: Cache-Name V9.99.52", () => {
  assert.match(R("sw.js"), /const CACHE = "notebook-v99952-schrift-enduco-2026-12-13"|const CACHE = "notebook-v99953-koerper-2026-12-13"|const CACHE = "notebook-v99954-tagebuch-2026-12-13"|const CACHE = "notebook-v99955-karte-einfach-2026-12-13"|const CACHE = "notebook-v99956-plan-qualitaet-2026-12-13"|const CACHE = "notebook-v99957-status-blatt-2026-12-13"|const CACHE = "notebook-v99958-kalender-karten-2026-12-13"|const CACHE = "notebook-v99959-planvergleich-2026-12-13"|const CACHE = "notebook-v99960-einheit-planen-2026-12-13"|const CACHE = "notebook-v99961-technik-2026-12-14"|const CACHE = "notebook-v99962-trainingsdaten-2026-12-14"|const CACHE = "notebook-v999(?:63-plan|64-abschluss|65-karte-bedienung|66-checkin|67-zahlen|68-monitoring|69-planer-reiter|70-analyse|71-karte-skitour-text|72-effizienz|73-wissen-links|74-karte-zaehlung)-2026-12-14"/);
});

test("css/v6.css: Abschnitt V9.99.52 vorhanden und nur mit Variablen (kein color-mix, kein inset, keine festen Farben)", () => {
  assert.ok(k > 0);
  assert.doesNotMatch(block, /color-mix|inset|#[0-9a-fA-F]{3,8}\b|rgba?\(/);
});

test("css/v6.css: neue Variablen in dunkel und hell, Nebentext dunkler, Karte dunkler", () => {
  const dunkel = css.slice(css.indexOf("--fg: #fcfcfc;"), css.indexOf("--fg: #fcfcfc;") + 400);
  assert.match(dunkel, /--muted: #8e8e93/);
  assert.match(css, /--surface: #1c1c1e/);
  for (const v of ["--tx-titel", "--pille", "--pille-fg", "--nav-aus"]) {
    assert.equal(css.split(v + ":").length - 1, 2, v + " je einmal in dunkel und hell");
  }
});

test("Analyse: Seitentitel grau, helle Sport-Pille, Kartentitel ohne Symbol, Kennzahlen halbfett", () => {
  assert.match(block, /#view-analyse \.v7-kopf \.v7-h1\.gross \{[^}]*600 22px[^}]*color: var\(--muted\)/);
  assert.match(block, /\.v7-an-sport \{[^}]*background: var\(--pille\)[^}]*color: var\(--pille-fg\)/);
  assert.match(block, /\.v7-k-kopf > svg:first-child:not\(:last-child\) \{ display: none; \}/);
  assert.match(block, /\.v7-k-kopf \{[^}]*700 11px[^}]*var\(--tx-titel\)/);
  assert.match(block, /\.v7-k-zahlen b \{ font-weight: 600; \}/);
});

test("Heute und Plan: leisere Titel, kleinere Zeilen; untere Leiste dezent", () => {
  assert.match(block, /\.ek-kopfzeile h2 \{[^}]*500 15px[^}]*color: var\(--muted\)/);
  assert.match(block, /\.gruss h2 \{ font-size: 20px; \}/);
  assert.match(block, /\.pk-wert \{[^}]*600 19px/);
  assert.match(block, /\.pl-ph-t b \{ font-size: 15px; font-weight: 600; \}/);
  assert.match(block, /nav\.leiste button \{ color: var\(--nav-aus\)/);
  assert.match(block, /nav\.leiste button\[aria-current="page"\] \{ color: var\(--fg\)/);
});

test("Kalender: heutiger gewählter Tag weisser Kreis, flache Phasenleiste, kleinere Titel; Profil ohne Trennlinien", () => {
  assert.match(block, /#view-kalender \.k4-r-t\.heute\.sel \.k4-r-d, #view-kalender \.k4-r-t\.sel \.k4-r-d \{ background: var\(--fg\); color: var\(--bg\)/);
  assert.match(block, /#view-kalender \.k4-r-t\.heute \.k4-r-d \{ background: none; color: var\(--race\)/);
  assert.match(block, /#view-kalender \.k4-wbar b \{ font-size: 14\.5px; \}/);
  assert.match(block, /#view-kalender \.card-head h2 \{ font: 600 18px/);
  assert.match(block, /#view-profil \.es \{ border-top: 0; \}/);
  assert.match(block, /#view-profil \.pf-name-b b \{ font-size: 22px; \}/);
});

test("Doku: CHANGELOG, offene Punkte, Dateiliste", () => {
  assert.match(R("CHANGELOG.md"), /## V9\.99\.52 · 13\.12\.2026 · Schrift und Grössen wie enduco \(schrift-enduco-1\.0\)/);
  assert.match(R("docs/offen-nach-v55.md"), /V9\.99\.52/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.99\.52/);
});
