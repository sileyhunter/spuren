// Abnahmetests V9.79.0 (Silas am 6.12.2026: «enduco gibt an x h xx min, und bei der Einheit selber jeweils Block 1, zum Beispiel xx min xx sek»; Antwort auf die Rückfrage: «Überall wie enduco»):
// zeitformat-2.0 – Gesamtdauern «1 h 18 min» (ab 10 min auf ganze Minuten), kurze Zeiten «7 min 30 sek», Blöcke und Schritte einer Einheit genau («12 min 30 sek»).
// Ersetzt h:mm:ss (zeitformat-1.0, Wunsch vom 2.12.2026). Alle Werte sind erfunden. Aufruf: node --test tests/test_v9790.cjs
// Das Verhalten im Browser prüfen die Durchklicks (Chrome, Demo); hier die Funktionen, die Aufrufstellen, das, was bleibt, und die Doku.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Z = require("../js/zeit.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("Gesamtdauer wie enduco: «1 h 18 min», «2 h», «55 min»; unter 10 min mit Sekunden; nie «0:…»", () => {
  assert.equal(Z.VERSION, "zeitformat-2.0");
  assert.deepEqual([4680, 7200, 3300, 450, 45, 600, 0].map(Z.hms), ["1 h 18 min", "2 h", "55 min", "7 min 30 sek", "45 sek", "10 min", "0 min"]);
  assert.equal(Z.hms(4699), "1 h 18 min", "ab 10 min auf ganze Minuten (hier abgerundet)");
  assert.equal(Z.hms(4711), "1 h 19 min", "… und aufgerundet");
  assert.equal(Z.hms(3599.6), "1 h", "kein «59 min 60 sek» und kein «60 min»");
  assert.equal(Z.hms(599.6), "10 min", "kein «9 min 60 sek»");
  assert.equal(Z.min(92), "1 h 32 min"); assert.equal(Z.std(13.1), "13 h 6 min"); assert.equal(Z.diff(-300), "−5 min"); assert.equal(Z.diff(0), "±0 min");
  for (const s of [0, 5, 59, 60, 61, 599, 600, 3599, 3600, 5999, 36000, 756900]) assert.ok(!/\d:\d\d/.test(Z.hms(s)), `${s}: ${Z.hms(s)}`);
});

test("Blöcke und Schritte einer Einheit: genau, nie gerundet («xx min xx sek»)", () => {
  assert.deepEqual([330, 45, 750, 3900, 3600, 120, 0].map(Z.block), ["5 min 30 sek", "45 sek", "12 min 30 sek", "1 h 5 min", "1 h", "2 min", "0 min"]);
  const V6 = require("../js/v6.js"), V65 = require("../js/v65.js"), V73 = require("../js/v73.js");
  assert.equal(V6.blockText(750), "12 min 30 sek"); assert.equal(V6.dauerText(750), "13 min", "dieselbe Zeit als Gesamtdauer: ganze Minuten");
  assert.equal(V73.dauerKurz(750), "12 min 30 sek"); assert.equal(V73.dauerKurz(30), "30 sek"); assert.equal(V73.dauerKurz(null), "");
  assert.equal(V65.dauerKurz(437), "7 min 17 sek"); assert.equal(V65.dauerKurz(-1), "");
});

test("Die Zeile eines Workouts nennt Blöcke so, wie enduco sie schreibt (Einfahren, Intervalle, Pause, Wenden)", () => {
  const V65 = require("../js/v65.js");
  const A = V65.aufbau({ sport: "schwimm", steps: [{ type: "rest", end_condition: "fixed.rest", end_condition_value: 5 }, { type: "rest", end_condition: "fixed.rest", end_condition_value: 90 }] });
  assert.deepEqual(A.zeilen.map((z) => z.text), ["Pause 5 sek", "Pause 1 min 30 sek"]);
  assert.match(R("js/v64.js"), /nach \$\{ZEIT\.block\(st\.min \* 30\)\} wenden/);
  assert.match(R("js/training-route.js"), /ZEIT\.block\(s\.dauer_s\)/);
  assert.match(R("js/v6-heute.js"), /W\.blockText\(s\.dauer_s\)/);
  assert.match(R("js/v73-ui.js"), /V6\(\)\.blockText\(dauer\)[^]*Block/);
});

test("Was bleibt: Pace, Uhrzeiten und Zeitpunkte in der Aufzeichnung stehen weiter als m:ss bzw. h:mm:ss", () => {
  const FK = require("../js/formkurve.js");
  assert.equal(FK.pace(375), "6:15");
  const ex = R("js/explorer.js");
  assert.match(ex, /const hmsL = \(s\) =>/, "Laktat-Position «bei 1:10:00» bleibt");
  assert.match(ex, /const hms = \(s\) =>/, "Zeitachse der Aufzeichnung bleibt");
  assert.match(ex, /const dur = \(s\) => \(isNum\(s\) \? window\.ZEIT\.hms\(s\) : "–"\);/, "Dauern im Explorer wie enduco");
  assert.match(ex, /\["Dauer <small class=\\"klein10\\">\(von–bis\)<\/small>", dur\(s\.dauer\)\]/);
  assert.match(R("js/v59.js"), /const hms = \(s\) => \{ s = Math\.round\(s \|\| 0\); return Math\.floor\(s \/ 3600\)/, "Laktat-Blatt: Position bleibt h:mm:ss");
});

test("Garmin-Texte und Python-Werkzeuge bleiben unverändert (kein ZEIT, keine neue Schreibweise im Auftrag an die Uhr)", () => {
  for (const f of ["tools/workouts.py", "tools/garmin_senden.py"]) assert.ok(!/ZEIT|zeitformat/.test(R(f)), f + ": ohne Seitenformat");
});

test("Keine zweite, eigene Zeitschreibweise mehr für Dauern: die lokalen Helfer der Seite führen auf ZEIT", () => {
  assert.match(R("index.html"), /const hmm = \(sec\) => ZEIT\.hms\(sec\);/);
  assert.match(R("js/formkurve.js"), /const fmtH = \(s\) => ZEIT_\.hms\(s\);/);
  assert.match(R("js/planer-schlank.js"), /PS\.zeit = \(s\) => \(!isNum\(s\) \|\| s < 0 \? null : ZEIT\.hms\(s\)\);/);
  assert.match(R("js/v6.js"), /V6\.dauerText = function \(s\) \{ return isNum\(s\) \? ZEIT\.hms\(s\) : "–"; \};/);
});

test("Darstellung: lange Zeiten brechen nicht mitten in «7 h 57 min» um (Planvergleich, Plan-Kachel, Legende)", () => {
  const css = R("css/v6.css");
  assert.match(css, /\.v7-k-zahlen b \{[^}]*white-space: nowrap/);
  assert.match(css, /\.v7-paar b \{[^}]*white-space: nowrap/);
  assert.match(css, /\.v7-paar > div \{ display: grid; grid-template-columns: 68px minmax\(0, 1fr\) 82px;/);
  assert.match(css, /\.v7-held-kacheln b small \{ white-space: nowrap; \}/);
  assert.match(css, /\.v7-k-eintrag \{ white-space: nowrap; \}/);
  assert.match(R("js/v7-ui.js"), /<span class="v7-k-eintrag"><i style="background:\$\{spVar\(k\)\}"><\/i>\$\{SPW\[k\]\} \$\{std\(u\[k\]\)\}<\/span>/);
});

test("Doku und Datenschutz: CHANGELOG (ehrlich zur Rundung), offene Punkte, Testliste, Cache, Demo; keine echten Werte", () => {
  const cl = R("CHANGELOG.md");
  assert.match(cl, /## V9\.79\.0 · 07\.12\.2026 · Zeiten wie bei enduco/); assert.match(cl, /zeitformat-2\.0/);
  assert.match(cl, /ganze Minuten/); assert.match(cl, /Positionen/);
  assert.match(R("docs/offen-nach-v55.md"), /\n278\. \*\*V9\.79\.0/);
  const k = R("CLAUDE.md"); assert.ok(k.includes("tests/test_v9790.cjs"));
  assert.match(R("sw.js"), /const CACHE = "notebook-v9(?:79|8[0-9])[0-9]-[a-z-]+-2026-12-0[67]"/);
  assert.ok(/V9\.79\.0/.test(R("docs/anleitung/dateien.md")), "dateien.md führt V9.79.0");
  assert.ok(!R("demo.html").includes("Zeitformat h:mm:ss"), "Demo aus der aktuellen index.html erzeugt");
  for (const f of ["js/zeit.js", "tests/test_v9790.cjs", "tools/durchklick_lauf.py"]) assert.ok(!/SPUREN_PW\s*=\s*\S/.test(R(f)), f + ": kein Passwort");
});
