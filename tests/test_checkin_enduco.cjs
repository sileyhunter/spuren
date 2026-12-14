/* Check-in-Blätter im Massstab der enduco-Bilder 006–009 (checkin-enduco-1.0, Etappe C «Analyse-Blätter wie enduco»): Übersicht, Wert-Blatt und Regler mit enduco-Massen,
   Verlauf 90 px hoch. Das Verhalten im Browser prüft tools/durchklick_checkin_enduco.py. Alle Werte in diesem Test sind erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const css = R("css/v6.css"), js = R("js/v59.js");
const k = css.search(/\/\* -{10} V9\.99\.\d+ checkin-enduco-1\.0/);
const rest = css.slice(k), ende = rest.indexOf("/* ---------- V9.99.", 10);
const block = ende > 0 ? rest.slice(0, ende) : rest;
const regeln = block.replace(/\/\*[\s\S]*?\*\//g, "");

test("css/v6.css: Abschnitt checkin-enduco-1.0 nur mit Variablen (keine festen Farben, kein color-mix, kein inset)", () => {
  assert.ok(k > 0);
  assert.doesNotMatch(regeln, /color-mix|inset|#[0-9a-fA-F]{3,8}\b|rgba?\(/);
});

test("Alle Regeln gelten nur in den drei Check-in-Blättern (checkin-ueb, checkin-wert, checkin)", () => {
  const zeilen = regeln.split("\n").filter((z) => /^[#.]/.test(z));
  assert.ok(zeilen.length >= 18);
  for (const z of zeilen) {
    const sel = z.slice(0, z.indexOf("{")).trim();
    for (const teil of sel.split(",").map((x) => x.trim())) assert.match(teil, /^#v59-ov\[data-art="checkin(-ueb|-wert)?"\]/, "nicht eingegrenzt: " + teil);
  }
});

test("Masse wie enduco 006/007: Titel 18, Symbol 32 ohne Kreis, Einleitung in Titelfarbe, Zahlen 20, Beschriftungen 11 fett, Chips 11, Regler: Wert 17, Frage 12", () => {
  const re = (s) => assert.match(regeln, s);
  re(/\[data-art="checkin-ueb"\] \.blatt-titel h2, #v59-ov\[data-art="checkin-wert"\] \.blatt-titel h2, #v59-ov\[data-art="checkin"\] \.blatt-titel h2 \{ font-size: 18px/);
  re(/\.blatt-titel > svg, #v59-ov\[data-art="checkin-wert"\] \.blatt-titel > svg \{ width: 32px; height: 32px; padding: 0; background: none/);
  re(/\.cu-intro \{[^}]*color: var\(--tx-titel\)/);
  re(/\.cu-gross, #v59-ov\[data-art="checkin-wert"\] \.cu-gross \{ font-size: 20px/);
  re(/\.cu-wk-n \{ font-size: 20px/);
  re(/\.cu-ueb \{[^}]*font: 700 11px[^}]*color: var\(--tx-titel\)/);
  re(/\.cu-chip, #v59-ov\[data-art="checkin-wert"\] \.cu-chip \{ font-size: 11px/);
  re(/\[data-art="checkin"\] \.ci-r-frage \.ci-text \{ font-size: 12px/);
  re(/\[data-art="checkin"\] \.ci-r-frage \.ci-wert \{ font-size: 17px/);
  re(/\.cu-liste \{ gap: 17px/);
});

test("Verlauf 90 px hoch: JS-Konstante, Bänder, viewBox und CSS stimmen überein", () => {
  assert.match(js, /const PLOT_H = 90;/);
  assert.match(js, /const PLOT_ZEILEN = \[\[0, 9\], \[13, 43\], \[47, 77\], \[81, PLOT_H\]\];/);
  assert.match(js, /viewBox="0 0 \$\{n\} \$\{PLOT_H\}"/);
  assert.match(css, /\.cu-plot \{ position: relative; height: 90px; \}/);
  assert.match(css, /\.cu-lin \{ position: absolute; left: 0; top: 0; width: 100%; height: 90px;/);
  assert.doesNotMatch(js.replace(/\/\/.*$/gm, ""), /\b104\b/);
});

test("Punktlage im Verlauf: zwei breite Bänder stufenlos, zwei dünne mittig (Rechnung wie plotY, erfundene Werte)", () => {
  const Z = [[0, 9], [13, 43], [47, 77], [81, 90]];
  const band = (m) => (m >= 6.5 ? 0 : m >= 4.5 ? 1 : m >= 2.5 ? 2 : 3);
  const y = (m) => { const b = band(m), [a, z] = Z[b]; if (b === 0 || b === 3) return (a + z) / 2; const t = Math.min(1, Math.max(0, (m - (b === 1 ? 4.5 : 2.5)) / 2)); return z - 5 - (z - a - 10) * t; };
  const nah = (x, y2) => assert.ok(Math.abs(x - y2) < 1e-9, `${x} ≠ ${y2}`);
  nah(y(7), 4.5); nah(y(1), 85.5);
  nah(y(4.5), 38);                     // unten im erhöhten Band: 43 − 5
  nah(y(6.4), 19);                     // oben im erhöhten Band: 43 − 5 − 20·0,95
  nah(y(2.5), 72);                     // unten im normalen Band: 77 − 5
  nah(y(4.4), 53);                     // oben im normalen Band: 77 − 5 − 20·0,95
});

test("Eingebunden: sw.js hat einen Cache-Namen mit checkin, CHANGELOG und Doku nennen checkin-enduco-1.0", () => {
  assert.match(R("sw.js"), /const CACHE = "notebook-v999\d+-[a-z0-9-]+-2026-12-1\d"/);
  assert.match(R("CHANGELOG.md"), /checkin-enduco-1\.0/);
  assert.match(R("docs/anleitung/bedienung-design.md"), /checkin-enduco-1\.0/);
  assert.match(R("docs/anleitung/dateien.md"), /checkin-enduco-1\.0/);
});
