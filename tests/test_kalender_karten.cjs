/* V9.99.58 – Kalender wie enduco: Zeile (kalender-zeile-1.0) und Zyklus-Karten (zyklus-karten-1.0). Chat 3, Bilder 022–032 und 037–045.
   Gerechnet wird wie bisher; geändert sind Darstellung, ⓘ-Blätter, Fokus-Blatt, die Farbvariablen-Zuordnung (hell/dunkel) und die Erklärung von «Anpassen oder neu?».
   Alle Werte in diesem Test sind erfunden oder reine Stilwerte. Wirkung im Browser: tools/durchklick_kalender_karten.py. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const css = R("css/v6.css");
const k = css.indexOf("/* ---------- V9.99.58 kalender-zeile-1.0");
const block = css.slice(k);
const js = R("js/v78-ui.js");

test("sw.js: Cache-Name V9.99.58", () => {
  assert.match(R("sw.js"), /const CACHE = "notebook-v99958-kalender-karten-2026-12-13"|const CACHE = "notebook-v99959-planvergleich-2026-12-13"|const CACHE = "notebook-v99960-einheit-planen-2026-12-13"|const CACHE = "notebook-v99961-technik-2026-12-14"|const CACHE = "notebook-v99962-trainingsdaten-2026-12-14"|const CACHE = "notebook-v999(?:63-plan|64-abschluss|65-karte-bedienung|66-checkin|67-zahlen|68-monitoring|69-planer-reiter|70-analyse|71-karte-skitour-text|72-effizienz|73-wissen-links|74-karte-zaehlung)-2026-12-14"/);
});

test("css/v6.css: Abschnitt V9.99.58 nur mit Variablen (kein color-mix, kein inset, keine festen Farben)", () => {
  assert.ok(k > 0);
  assert.doesNotMatch(block, /color-mix|inset|#[0-9a-fA-F]{3,8}\b|rgba?\(/);
});

test("css/v6.css: --tx-titel, --pille, --pille-fg, --nav-aus je einmal in dunkel und einmal in hell (nicht beide im Dunkel-Block)", () => {
  const hell = css.indexOf(':root[data-theme="light"] {'), dunkel = css.indexOf(':root:not([data-theme="light"]) {');
  assert.ok(hell > 0 && dunkel > hell);
  const ende = css.indexOf("\n}", dunkel);
  const hellBlock = css.slice(hell, dunkel), dunkelBlock = css.slice(dunkel, ende);
  for (const v of ["--tx-titel", "--pille", "--pille-fg", "--nav-aus"]) {
    assert.equal(hellBlock.split(v + ":").length - 1, 1, v + " im hellen Block");
    assert.equal(dunkelBlock.split(v + ":").length - 1, 1, v + " im dunklen Block");
  }
  assert.match(dunkelBlock, /--tx-titel: #e3e3e6/);
  assert.match(hellBlock, /--tx-titel: #0b0b0c/);
});

test("Liste: Phasenzeile flach in einer Reihe, Profil mit Stufen (0,22 + 0,78 · Höhe)", () => {
  assert.match(block, /#view-kalender \.k4-wbar \{ flex-direction: row;/);
  assert.match(block, /#view-kalender \.k4-prof \{ width: 108px; \}/);
  assert.match(js, /0\.22 \+ 0\.78 \* b\.h/);
  assert.match(block, /\.k4-tk \.k4-mehr svg[^{]*\{ width: 15px; height: 15px;/);
});

test("Zyklus: vier Karten mit Titel, Symbol und ⓘ; Erklärungen hinter ⓘ, Rechnung unverändert", () => {
  for (const key of ["umfang", "fitness", "tid", "fokus"]) assert.match(js, new RegExp(`ZS\\.info\\.${key} = \\{ titel:`));
  assert.match(js, /data-k4zi="\$\{k\}"/);
  assert.match(js, /Bereich = TL ≈ des Wochenvorschlags \(\$\{d\.vor\.tl\}\) ± 7,5 %/);   // Bereich ± 7,5 % unverändert
  assert.match(js, /Bis heute gemessen \(pmc-2\.1\)/);
  assert.match(js, /\(tid-1\.0\)/);
  assert.match(js, /V78\(\)\.lage\(d\.plan\.tl, d\.bereich, !!d\.plan\.offen\)/);   // gleiche Lage-Rechnung wie vorher
});

test("Zyklus: Fokus-Chip ist Knopf und öffnet ein Blatt mit Zeit, Erklärung und «Im Wissen nachlesen»", () => {
  assert.match(js, /data-k4fz="\$\{esc\(kk\)\}"/);
  assert.match(js, /window\.V59\.blatt\("k4-zfokus"/);
  assert.match(js, /data-wissen="zonen">Im Wissen nachlesen/);
  assert.match(js, /querySelectorAll\("\[data-k4fz\]"\)\.forEach/);
  assert.match(js, /querySelectorAll\("\[data-k4zi\]"\)\.forEach/);
  assert.doesNotMatch(js, /v73-ui/);   // Einheit-Briefing (Chat 4) bleibt unberührt
});

test("Zyklus: Raster – heute als Zahl in Warnfarbe ohne Füllung, gewählter Tag weisser Kreis", () => {
  assert.match(block, /span\.heute i \{ background: none; color: var\(--race\);/);
  assert.match(block, /span\.sel\.heute i \{ background: var\(--fg\); color: var\(--bg\);/);
});

test("Anpassen oder neu?: Erklärung mittig und gedämpft", () => {
  assert.match(block, /#v59-ov\[data-art="k4-anp"\] \.k4-anp-t \{ text-align: center;/);
  assert.match(js, /<p class="k4-anp-t"><b>Anpassen<\/b>/);
  assert.doesNotMatch(block.replace(/\/\*[\s\S]*?\*\//g, ""), /\.sub\b/);   // ältere Tests verbieten die Klasse .sub in späteren Abschnitten
});

test("fitnessSVG: kompakte Variante ohne «heute»-Text", () => {
  assert.match(js, /function fitnessSVG\(von, ende, selEnde, klein\)/);
  assert.match(js, /klein \? 200 : 320/);
  assert.match(block, /\.k4-fit\.klein \.k4-fit-heute \{ display: none; \}/);
});

test("Kalender-Tests laufen im Durchklick: Datei vorhanden und im Prüfkatalog genannt", () => {
  assert.ok(fs.existsSync(path.join(__dirname, "..", "tools/durchklick_kalender_karten.py")));
  assert.match(R("CLAUDE.md"), /durchklick_kalender_karten\.py|tools\/durchklick_kalender_karten/);
});
