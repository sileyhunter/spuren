/* V9.99.74 – Kleine Fehler der Karte (karte-zaehlung-1.0): Kennzahlzeile nennt «(m mit Spur)», wenn nicht alle Aktivitäten eine GPS-Spur haben
   (vorher «1466 Aktivitäten» unten, «Alle Sportarten 862» im Sport-Blatt).
   Das Verhalten im Browser prüfen tools/durchklick_karte.py. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const KF = require("../js/karte-filter.js");

test("Kennzeile: ohne vierte Angabe wie bisher, mit «mit Spur» nur wenn weniger Spuren als Aktivitäten", () => {
  assert.equal(KF.kennzeile(128, 4520.4, 756900), "128 Aktivitäten · 4’520 km · 210 h 15 min");
  assert.equal(KF.kennzeile(128, 4520.4, 756900, 128), "128 Aktivitäten · 4’520 km · 210 h 15 min", "alle mit Spur: nichts anhängen");
  assert.equal(KF.kennzeile(128, 4520.4, 756900, 90), "128 Aktivitäten (90 mit Spur) · 4’520 km · 210 h 15 min");
  assert.equal(KF.kennzeile(1, 5, 3600, 0), "1 Aktivität (0 mit Spur) · 5 km · 1 h 0 min".replace("1 h 0 min", KF.kennzeile(1, 5, 3600).split(" · ")[2]));
  assert.equal(KF.kennzeile(0, null, null, 0), "0 Aktivitäten · 0 km · 0 min", "keine Aktivität: kein «(0 mit Spur)»");
  assert.equal(KF.kennzeile(10, 1, 60, undefined), KF.kennzeile(10, 1, 60), "ungültige Angabe wird ignoriert");
  assert.equal(KF.kennzeile(10, 1, 60, NaN), KF.kennzeile(10, 1, 60));
});

test("Seite: die Zahl «mit Spur» kommt aus derselben Regel wie das Sport-Blatt (hatGps)", () => {
  const html = R("index.html");
  assert.match(html, /KF\.kennzeile\(list\.length, km, h \* 3600, list\.filter\(KF\.hatGps\)\.length\)/);
  assert.match(R("js/karte-filter.js"), /KF\.hatGps = \(a\) => !!\(a && a\.coords && a\.coords\.length > 1\)/);
});

test("Cache-Name, Änderungsliste, offener Punkt, Anleitung, Durchklicks", () => {
  assert.match(R("sw.js"), /const CACHE = "notebook-v999(?:74-karte-zaehlung|75-[a-z0-9-]+|[89]\d-[a-z0-9-]+)-2026-12-1\d"/);
  assert.match(R("CHANGELOG.md"), /## V9\.99\.74 .*karte-zaehlung-1\.0/);
  assert.match(R("docs/offen-nach-v55.md"), /366\. \*\*V9\.99\.74 .*karte-zaehlung-1\.0/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.99\.74 .*karte-zaehlung-1\.0/);
  assert.ok(R("tools/durchklick_karte.py").includes("karte-zaehlung-1.0: Kennzahlzeile"), "Karten-Durchklick prüft die Zeile");
});
