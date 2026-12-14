/* Blatt «Monitoring» im Massstab der enduco-Bilder IMG_9765 bis 9767 (monitoring-enduco-1.0, Etappe D «Analyse-Blätter wie enduco»): flache Zeilen mit Veränderung neben der Zahl,
   Trainingslast als Zeile, breite Grafik mit gestricheltem Raster, Erklärung als Karte, kein Blatt «monitoring-info» mehr. Das Verhalten im Browser prüft tools/durchklick_monitoring_enduco.py.
   Alle Werte in diesem Test sind erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const css = R("css/v6.css"), ui = R("js/erholung-ui.js");
const k = css.search(/\/\* -{10} V9\.99\.\d+ monitoring-enduco-1\.0/);
const rest = css.slice(k), ende = rest.indexOf("/* ---------- V9.99.", 10);
const block = ende > 0 ? rest.slice(0, ende) : rest;
const regeln = block.replace(/\/\*[\s\S]*?\*\//g, "");

test("css/v6.css: Abschnitt monitoring-enduco-1.0 nur mit Variablen (keine festen Farben, kein color-mix, kein inset)", () => {
  assert.ok(k > 0);
  assert.doesNotMatch(regeln, /color-mix|inset|#[0-9a-fA-F]{3,8}\b|rgba?\(/);
});

test("Alle Regeln gelten nur im Blatt «monitoring» (die td-Klassen teilen sich mehrere Blätter)", () => {
  const zeilen = regeln.split("\n").filter((z) => /^[#.]/.test(z));
  assert.ok(zeilen.length >= 20);
  for (const z of zeilen) {
    const sel = z.slice(0, z.indexOf("{")).trim();
    for (const teil of sel.split(",").map((x) => x.trim())) assert.match(teil, /^#v59-ov\[data-art="monitoring"\]/, "nicht eingegrenzt: " + teil);
  }
});

test("Masse wie enduco: Titel 18, Zeitraum-Knöpfe 26 hoch, Zeilen 40 hoch mit Name 13,5 und Zahl 20, Veränderung in der Reihenfarbe, Trainingslast mit grossgeschriebener Beschriftung", () => {
  const re = (s) => assert.match(regeln, s);
  re(/\.blatt-titel h2 \{ font-size: 1.125rem; line-height: 1\.3; \}/);
  re(/\.td-zr button \{ min-height: 26px; border-radius: 8px; font: 600 0\.71875rem/);
  re(/\.mo-z \{[^}]*min-height: 40px/);
  re(/\.mo-z \.td-kn \{ font-size: 0\.84375rem; font-weight: 500; \}/);
  re(/\.mo-z \.td-kw b \{ font-size: 1.25rem; \}/);
  re(/\.mo-d \{[^}]*color: var\(--kzt, var\(--kzc, var\(--muted\)\)\)/);   /* V9.99.83: Textfarbe der Reihe (hell dunkler), Rückfall auf die Reihenfarbe */
  re(/\.mo-tl-k \{[^}]*text-transform: uppercase/);
  re(/\.mo-tl-w b \{ font: 700 1.25rem/);
  re(/\.er-plot \{ max-width: none;/);
  re(/\.er-yr, #v59-ov\[data-art="monitoring"\] \.er-xl \{ font: 400 0.625rem var\(--f-body\); fill: var\(--muted\); \}/);
});

test("Kopfstreifen wie bei Training Status und Trainingsdaten: --sheet-kopf bis --sv-kopfh, im Blatt gemessen", () => {
  assert.match(regeln, /\.te-box \{ background: linear-gradient\(to bottom, var\(--sheet-kopf\) 0, var\(--sheet-kopf\) calc\(var\(--sv-kopfh, 150px\) - 10px\), var\(--sheet\) var\(--sv-kopfh, 150px\)\)/);
  assert.match(ui, /function kopfStreifen\(\)/);
  assert.match(ui, /setProperty\("--sv-kopfh"/);
  assert.ok((ui.match(/kopfStreifen\(\)/g) || []).length >= 3, "nach dem Aufbau und nach jeder Auswahl messen");
});

test("Zeichenfläche: ganze Blattbreite 357, Höhe 245 (Rahmen 206 wie enduco 207), gestricheltes Raster auch senkrecht, Beschriftung am rechten Rand", () => {
  const m = /const MV = \{ w: (\d+), h: (\d+), x0: (\d+), x1: (\d+), ta: (\d+), tb: (\d+), ba: (\d+), bb: (\d+) \};/.exec(ui);
  assert.ok(m);
  const [w, h, x0, x1, ta, tb, ba, bb] = m.slice(1).map(Number);
  assert.equal(w, 357); assert.equal(h, 245);
  assert.ok(x1 + 6 + 20 <= w, "Beschriftung rechts passt noch ins Bild");
  assert.ok(ta < tb && tb < ba && ba < bb && bb + 17 < h && x0 < x1);
  assert.ok(Math.abs(bb - ta - 207) <= 3, `Rahmenhöhe ${bb - ta}`);
  assert.match(ui, /class="er-g er-gv"/);
});

test("Zeilen: Punkt, Name, Zahl, Veränderung; «seit …» im aria-label und Tooltip; Trainingslast als eine Zeile; Erklärung als Karte, kein Blatt «monitoring-info»", () => {
  assert.match(ui, /class="td-kz mo-z" data-er-m="\$\{k\}"/);
  assert.match(ui, /<span class="mo-d">/);
  assert.match(ui, /class="mo-tl"><span class="mo-tl-k">Trainingslast<\/span>/);
  assert.match(ui, /function monErklaerung\(\)/);
  assert.match(ui, /\$\{monErklaerung\(\)\}/);
  assert.doesNotMatch(ui, /monitoring-info|U\.monInfo/);
  for (const t of ["Fitness", "Ermüdung", "Form", "Stand", "Grenzen"]) assert.ok(ui.includes(`["${t}", "`), t);
});

test("Zeit-Regel: keine eigenen Dauerformate im Monitoring-Blatt (Trainingslast ist eine Zahl in TL, keine Dauer)", () => {
  const mon = ui.slice(ui.indexOf("U.monitoring = function"));
  assert.doesNotMatch(mon, /\$\{hm\(/);
});
