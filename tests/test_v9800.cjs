// Abnahmetests V9.80.0 (Silas am 6.12.2026, Test-Roboter): roboter-1.0 und strecken-1.0 (tools/roboter.py, prüft nur die Demo), legende-ebenen-1.0
// (am Handy weicht die Legende «Häufigkeit» dem offenen Ebenen-Blatt). Alle Werte sind erfunden. Aufruf: node --test tests/test_v9800.cjs
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const HTML = R("index.html");

test("legende-ebenen-1.0: im Handy-Format weicht die Legende dem offenen Ebenen-Blatt", () => {
  const m = HTML.match(/@media \(max-width: 760px\) \{ \.map-wrap:has\(#layers:not\(\[hidden\]\)\) \.legend \{ display: none; \} \}/);
  assert.ok(m, "Regel steht im Handy-Format");
});

test("legende-ebenen-1.0: kein allgemeines Ausblenden; die Legende bleibt am Desktop und bei geschlossenem Blatt", () => {
  const regeln = HTML.split("\n").filter((l) => /\.legend\s*\{\s*display:\s*none/.test(l) && !/^@media/.test(l.trim()));
  // erlaubt sind nur die älteren Regeln für Wind-Blatt und Planen
  for (const l of regeln) assert.match(l, /wind-offen|planning/, "unerwartetes Ausblenden: " + l.slice(0, 100));
  assert.match(HTML, /\.map-wrap\.wind-offen #unten, \.map-wrap\.wind-offen \.legend \{ display: none; \}/);
  assert.match(HTML, /id="layers" hidden>/, "das Blatt ist beim Start zu, also bleibt die Legende sichtbar");
});

test("roboter-1.0: das Werkzeug läuft nur gegen die Demo, nie gegen die echte Seite", () => {
  const py = R("tools/roboter.py");
  assert.match(py, /demo\.html/);
  assert.doesNotMatch(py, /goto\([^)]*index\.html/);
  assert.doesNotMatch(py, /SPUREN_PW/, "kein Passwort im Roboter");
  assert.match(py, /def selbsttest/);
  assert.match(R(".gitignore"), /\*\.webm/);
});

test("Version und Doku: V9.80.0 in CHANGELOG, offene Punkte, Cache-Name, Anleitung; keine echten Werte", () => {
  assert.match(R("CHANGELOG.md"), /## V9\.80\.0 · 07\.12\.2026 · Test-Roboter für die ganze Seite, Legende weicht dem Ebenen-Blatt/);
  assert.match(R("CHANGELOG.md"), /roboter-1\.0/); assert.match(R("CHANGELOG.md"), /legende-ebenen-1\.0/);
  assert.match(R("docs/offen-nach-v55.md"), /\n279\./);
  assert.match(R("sw.js"), /const CACHE = "notebook-v9[0-9]{3,4}-[a-z-]+-2026-12-(?:0[6789]|1[01234])"/);
  assert.match(R("CLAUDE.md"), /tests\/test_v9800\.cjs/);
  assert.match(R("CLAUDE.md"), /tools\/roboter\.py/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.80\.0 \(Test-Roboter/);
  assert.doesNotMatch(R("tests/test_v9800.cjs"), /SPUREN_PW\s*=\s*\S+/);
});

test("strecken-1.0: Ablauf «strecken» prüft alle Sportarten im Planer ohne Netz", () => {
  const py = R("tools/roboter.py");
  assert.match(py, /def sz_strecken\(/);
  for (const sport of ["skitour", "wandern", "laufen", "trail", "rennrad", "gravel", "mtb"]) assert.ok(py.includes('"' + sport + '"'), "Sportart " + sport);
  assert.match(py, /--nur", default="[^"]*strecken/);
  assert.match(py, /"profile=custom_"/);                                // Rennrad: eigenes Profil «rennrad-asphalt» (kommt als custom_… zurück)
  assert.match(py, /brouter_dreieich_wandern\.json/);                  // aufgezeichnete Antwort statt Netz
  assert.match(R("CHANGELOG.md"), /strecken-1\.0/);
  assert.match(R("docs/anleitung/dateien.md"), /sz_strecken/);
});

test("kalender-tagkopf-1.0: der Tagestitel im Kalender wird nicht mehr abgeschnitten", () => {
  const css = R("css/v6.css");
  assert.match(css, /\.kal-v7\.k4 \.k4-tk \{ flex-wrap: wrap; row-gap: 2px; \}/);
  assert.match(css, /\.kal-v7\.k4 \.k4-tk b \{ white-space: nowrap; flex: 0 0 auto; max-width: 100%; \}/);
  assert.match(css, /\.kal-v7\.k4 \.k4-tk > span \{ flex: none; margin-left: auto; \}/);
  assert.doesNotMatch(css, /\.kal-v7\.k4 \.k4-tk b \{[^}]*text-overflow: ellipsis/);
  assert.match(R("CHANGELOG.md"), /kalender-tagkopf-1\.0/);
});

test("status-wort-1.0: «Formverlust» bricht in der schmalen Status-Kachel an der Silbengrenze", () => {
  const js = R("js/v6-heute.js");
  assert.match(js, /\.replace\("Formverlust", "Form&shy;verlust"\)/);
  assert.match(R("js/v6.js"), /name: "Formverlust"/);                   // der Name selbst bleibt unverändert (Texte, Tests, Vorlesen)
  assert.match(R("CHANGELOG.md"), /status-wort-1\.0/);
});
