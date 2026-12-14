/* Massstab ×1,094 für Analyse-Tab und Blätter A–E (massstab-430-1.0, V9.99.88): Die enduco-Bilder stammen von einem iPhone mit 430 pt Breite; der Analyse-Tab und die Blätter Training Status,
   Sportwahl, Trainingsdaten, Check-in und Monitoring werden darum mit CSS-zoom um --massstab skaliert (1 bis 413 px, 1,05 ab 414 px, 1,094 ab 428 px). Das Verhalten im Browser prüft
   tools/durchklick_massstab.py. Alle Werte in diesem Test sind erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const css = R("css/v6.css");
const k = css.search(/\/\* -{10} V9\.99\.\d+ massstab-430-1\.0/);
const rest = css.slice(k), ende = rest.indexOf("/* ---------- V9.99.", 10);
const block = ende > 0 ? rest.slice(0, ende) : rest;
const regeln = block.replace(/\/\*[\s\S]*?\*\//g, "");
const ARTEN = ["status-verlauf", "sport-wahl", "trainingsdaten", "checkin-ueb", "checkin-wert", "checkin", "monitoring"];

test("css/v6.css: Abschnitt massstab-430-1.0 nur mit Variablen (keine festen Farben, kein color-mix, kein inset)", () => {
  assert.ok(k > 0);
  assert.doesNotMatch(regeln, /color-mix|inset|#[0-9a-fA-F]{3,8}\b|rgba?\(/);
});

test("--massstab steht im ersten :root-Block (1) und wächst mit der Breite: 1,05 ab 414 px, 1,094 ab 428 px, nur auf dem Telefon", () => {
  const wurzel = css.slice(css.indexOf(":root {"), css.indexOf("}", css.indexOf(":root {")));
  assert.match(wurzel, /--massstab:\s*1;/);
  assert.match(regeln, /@media \(min-width: 414px\) and \(max-width: 700px\) \{ :root \{ --massstab: 1\.05; \} \}/);
  assert.match(regeln, /@media \(min-width: 428px\) and \(max-width: 700px\) \{ :root \{ --massstab: 1\.094; \} \}/);
});

test("zoom nur auf dem Telefon (≤ 700 px): Analyse-Tab und der Inhalt der sieben Blätter; der Blatt-Rahmen (.te-box) selbst wird nicht gezoomt", () => {
  const m = regeln.match(/@media \(max-width: 700px\) \{([\s\S]*?)\n\}\n/);
  assert.ok(m, "Telefon-Block fehlt");
  const innen = m[1];
  assert.match(innen, /#view-analyse \{ zoom: var\(--massstab\); \}/);
  for (const a of ARTEN) assert.ok(innen.includes(`[data-art="${a}"]`), "Blatt fehlt: " + a);
  assert.match(innen, /> \.te-box > \*,\s*\n?\s*#v59-ov:is\([^)]*\) > \.te-box::before \{ zoom: var\(--massstab\); \}/);
  assert.doesNotMatch(innen, /> \.te-box \{[^}]*zoom/);
  assert.match(innen, /> \.te-box \{ padding: calc\(12px \* var\(--massstab\)\) calc\(18px \* var\(--massstab\)\) calc\(16px \* var\(--massstab\) \+ var\(--sa-unten\)\); \}/);
});

test("Alle Blatt-Arten der Liste gibt es wirklich (V59().blatt(\"<art>\") in js/)", () => {
  const js = ["status-verlauf-ui.js", "trainingsdaten-ui.js", "erholung-ui.js", "v59.js", "v7-ui.js"].map((f) => R("js/" + f)).join("\n");
  for (const a of ARTEN) assert.ok(js.includes(`"${a}"`), "Blatt-Art nicht im Code: " + a);
});

test("Zahlen der Karten: Schrift durch den Faktor geteilt, damit 4,6 vw unter zoom nicht ein zweites Mal wächst", () => {
  assert.match(regeln, /#view-analyse \.v7-k-zahlen b \{ font-size: clamp\(1rem, calc\(4\.6vw \/ var\(--massstab\)\), 1.3125rem\); \}/);
});

test("Feinabgleich Check-in-Übersicht ab 428 px steht hinter der Hauptregel für den Blatt-Rahmen (sonst gewinnt die Hauptregel bei gleicher Spezifität)", () => {
  const haupt = block.indexOf("> .te-box { padding: calc(12px");
  const fein = block.indexOf('#v59-ov[data-art="checkin-ueb"] > .te-box { padding-top: calc(13px * var(--massstab)); }');
  assert.ok(haupt > 0 && fein > haupt);
  assert.match(regeln, /@media \(min-width: 428px\) and \(max-width: 700px\) \{\s*\n\s*#v59-ov\[data-art="checkin-ueb"\] > \.te-box \{ padding-top/);
});

test("Der Abschnitt hat ausgeglichene Klammern und jede verwendete Variable ist definiert", () => {
  let d = 0;
  for (const ch of regeln) { if (ch === "{") d++; if (ch === "}") d--; assert.ok(d >= 0); }
  assert.equal(d, 0);
  for (const v of new Set([...regeln.matchAll(/var\((--[a-z0-9-]+)/g)].map((x) => x[1]))) assert.ok(css.includes(v + ":"), "nicht definiert: " + v);
});
