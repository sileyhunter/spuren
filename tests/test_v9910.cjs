/* V9.91.0 karte-feinschliff-1.0 (Silas 7.12.2026: Karten-Layout prüfen und verbessern). Klare Mängel aus den Roboter-Bildern am iPhone-Format:
   abgeschnittener Kartenname bei «Deckkraft», «i» allein auf einer Zeile, schmale Wegpunkt-Knöpfe, abgeschnittener Platzhalter
   und eine Varianten-Tabelle, in der die Zeit über vier Zeilen lief. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

for (const seite of ["index.html", "demo.html"]) {
  test(`${seite}: Name bei der Deckkraft bricht um statt abzuschneiden`, () => {
    const regel = R(seite).match(/\.la-name \{[^}]*\}/)[0];
    assert.doesNotMatch(regel, /ellipsis|nowrap/);
  });
  test(`${seite}: Wegpunkt-Knöpfe 44 px, «i» neben Option und Suche (Regeln nach den Grundregeln der Suche)`, () => {
    const s = R(seite);
    assert.match(s, /\.rp-vias \.rp-vbtn \.btn \{ min-width: 44px; min-height: 44px; \}/);
    assert.ok(s.indexOf(".rp-search > .rp-i { grid-column: 2; grid-row: 1; }") > s.indexOf(".rp-search { display: flex; flex-direction: column;"), "Raster steht nach der Grundregel");
    assert.match(s, /\.rp-opts > \.rp-i\[open\] \{ flex-basis: 100%; \}/);
  });
  test(`${seite}: Zahlen der Varianten-Tabelle bleiben auf einer Zeile`, () => {
    assert.match(R(seite), /table\.t\.rp-vt td:not\(:first-child\) \{ white-space: nowrap; \}/);
  });
}

test("Planer: kurzer Platzhalter, Zeile neben dem «i», Zeit in der Tabelle auf Minuten, Gravel-Einheit im Kopf", () => {
  const js = R("js/routen-ui.js");
  assert.match(js, /placeholder="Ort suchen" aria-label="Ort suchen"/);
  assert.match(js, /So wird geroutet/);
  assert.match(js, /Math\.max\(1, Math\.round\(r\.t \/ 60\)\) \* 60/);
  assert.match(js, />Gravel km<\/th>/);
});

test("Dokumentation und Zwischenspeicher: V9.91.0", () => {
  assert.match(R("CHANGELOG.md"), /V9\.91\.0/);
  assert.match(R("docs/offen-nach-v55.md"), /karte-feinschliff-1\.0/);
  assert.match(R("docs/anleitung/karte-routen.md"), /karte-feinschliff-1\.0/);
  assert.match(R("docs/anleitung/dateien.md"), /karte-feinschliff-1\.0/);
  assert.match(R("CLAUDE.md"), /test_v9910/);
  assert.match(R("sw.js"), /notebook-v99(?:10-karte-feinschliff|11-szenarien|20-entscheide|30-pause|40-selbst-gefahren)-2026-12-08/);
});
