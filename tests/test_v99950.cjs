/* V9.99.50 – Karte «Laktat und Schwellen» in der Analyse zeigt beide Sportarten (karte-laktat-sport-1.0).
   Vorher stand nur die Kurve des Rad-Tests da (Laufen nur ohne Rad-Test), der Sportfilter oben rechts wirkte nicht.
   Aufbau im Quelltext (js/laktat-ui.js, js/v7-ui.js, sw.js); Verhalten im Browser: tools/durchklick_analyse.py (Alle: zwei Kurven, Rad, Laufen: je eine). Alle Werte hier sind erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const ohneKommentare = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

test("karteKurve nimmt den Sportfilter: Rad oder Laufen einzeln, sonst beide untereinander", () => {
  const s = ohneKommentare(R("js/laktat-ui.js"));
  assert.match(s, /U\.karteKurve = function \(fs\)/);
  assert.match(s, /for \(const sp of fs === "rad" \|\| fs === "lauf" \? \[fs\] : \["rad", "lauf"\]\)/);
  assert.ok(s.includes("teile.push("), "jede Sportart bringt ihren Teil");
  assert.ok(s.includes('return teile.join("")'), "alle Teile zusammen");
  assert.ok(!/if \(svg\) return `\$\{svg\}/.test(s), "kein vorzeitiges Zurückgeben der ersten Sportart mehr");
  assert.match(s, /v7-k-unter v7-k-la">\$\{esc\(NAMEN\[sp\]\)\} · Stufentest vom/, "Zeile «Sportart · Stufentest vom …» über jeder Kurve");
});

test("Analyse-Karte: Filter geht an die Kurve und an die Zahlenzeilen", () => {
  const raw = R("js/v7-ui.js"), s = ohneKommentare(raw);
  assert.ok(s.includes("LAUI.karteKurve(FS)"), "Filter an die Kurve");
  assert.ok(s.includes('out.push({ sp: d, lab,'), "Zeile weiss ihre Sportart");
  assert.match(s, /const lOut = L \? L\.out\.filter\(\(x\) => FS !== "rad" && FS !== "lauf" \|\| x\.sp === FS\) : \[\];/);
  assert.ok(s.includes("L && lOut.length") && s.includes("lOut.map("), "Karte benutzt die gefilterten Zeilen");
  assert.ok(!s.includes("L.out.map("), "keine ungefilterte Tabelle mehr");
});

test("Filterlogik wie im Quelltext: Alle und Schwimmen beide Zeilen, Rad oder Laufen nur eine", () => {
  const out = [{ sp: "rad", lab: "Rad" }, { sp: "lauf", lab: "Laufen" }];
  const f = (FS) => out.filter((x) => FS !== "rad" && FS !== "lauf" || x.sp === FS).map((x) => x.lab);
  assert.deepEqual(f(""), ["Rad", "Laufen"]);
  assert.deepEqual(f("schwimm"), ["Rad", "Laufen"]);
  assert.deepEqual(f("rad"), ["Rad"]);
  assert.deepEqual(f("lauf"), ["Laufen"]);
});

test("Service Worker, Doku und Durchklick", () => {
  assert.match(R("sw.js"), /const CACHE = "notebook-v99950-laktat-karte-2026-12-12"|const CACHE = "notebook-v99951-bestleistungen-2026-12-12"|const CACHE = "notebook-v99952-schrift-enduco-2026-12-13"|const CACHE = "notebook-v99953-koerper-2026-12-13"|const CACHE = "notebook-v99954-tagebuch-2026-12-13"|const CACHE = "notebook-v99955-karte-einfach-2026-12-13"|const CACHE = "notebook-v99956-plan-qualitaet-2026-12-13"|const CACHE = "notebook-v99957-status-blatt-2026-12-13"|const CACHE = "notebook-v99958-kalender-karten-2026-12-13"|const CACHE = "notebook-v99959-planvergleich-2026-12-13"|const CACHE = "notebook-v99960-einheit-planen-2026-12-13"|const CACHE = "notebook-v99961-technik-2026-12-14"|const CACHE = "notebook-v99962-trainingsdaten-2026-12-14"|const CACHE = "notebook-v999(?:63-plan|64-abschluss|65-karte-bedienung|66-checkin|67-zahlen|68-monitoring|69-planer-reiter|70-analyse|71-karte-skitour-text|72-effizienz|73-wissen-links|74-karte-zaehlung)-2026-12-14"/);
  assert.match(R("CHANGELOG.md"), /## V9\.99\.50 · 13\.12\.2026 · Laktat-Karte zeigt Rad und Laufen \(karte-laktat-sport-1\.0\)/);
  assert.match(R("docs/offen-nach-v55.md"), /\n341\. \*\*V9\.99\.50 Laktat-Karte/);
  const dk = R("tools/durchklick_analyse.py");
  assert.ok(dk.includes("Laktat-Karte") && dk.includes('data-ziel="laktat"'), "Durchklick prüft die Karte");
});
