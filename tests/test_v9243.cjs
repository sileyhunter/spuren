// Abnahmetests V9.24.3 (js/v66-ui.js, js/v73-ui.js, css/v6.css): Export-Blatt der Einheit-Seite zeigt oben nur «Garmin | Zwift» (zwift-export-2.1).
// Bedienung im Browser: tools/durchklick_zwift.py. Aufruf: node --test tests/test_v9243.cjs
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const R = (p) => fs.readFileSync(require.resolve("../" + p), "utf8");

// V9.99.128 export-blatt-2.0 (Silas 22.12.2026, wie enduco): statt der Umschalter «Garmin | Zwift» (zwift-export-2.1) stehen beide Ziele als Zeilen; einrichten und Einzelheiten hinter «Mehr Optionen»
test("export-blatt-2.0: Rad-Einheit hat die Zeilen Garmin Connect und Zwift, der Zwift-Abschnitt steht unter «Mehr Optionen»", () => {
  const e = R("js/v73-ui.js"), b = e.slice(e.indexOf("function exportBlatt()"));
  for (const m of ['"data-v73gs", "geraet", "Garmin Connect"', '"data-v73zw", "rad", "Zwift"', 'data-v73pan="mehr" hidden', '<h3 class="abschnitt">Zwift</h3>${zwift}']) assert.ok(b.includes(m), m);
  assert.ok(!b.includes("in-export-ziel"), "keine gemerkte Wahl mehr nötig");
});

test("zwift-export-2.1: Zwift-Teil ohne Einrichtung zeigt nur das Einrichten (kein grauer Knopf); mit Einrichtung zwei Knöpfe und zugeklapptes Einrichten", () => {
  const ui = R("js/v66-ui.js");
  assert.ok(ui.includes("bereit ? `<div class=\"row mp-akt\"><button type=\"button\" class=\"btn primary gross\" data-zwsend"));
  assert.ok(ui.includes("Einmal einrichten, dann geht «An Zwift senden»."));
  assert.ok(ui.includes('<details class="mp-zw" ${bereit ? "" : "open"}>'));
  assert.ok(ui.includes("o && o.ohneKopf"), "im Export-Blatt keine eigene Überschrift");
  assert.ok(ui.includes('class="mp-zwf"'), "Felder einheitlich");
});

test("zwift-export-2.1: Stil für die Wahl und die Felder steht in css/v6.css", () => {
  const css = R("css/v6.css");
  for (const m of [".v73-ziel {", '.v73-ziel button[aria-pressed="true"]', ".mp-zwf input {", "font-size: 1rem"]) assert.ok(css.includes(m), m);
});
