// V9.88.1 Roboter: Skitour-Diagnose, lesbare Planer-Fehler, Sonde mit Wiederholungen (netz-lauf-1.3). Seite unverändert. Alle Werte sind erfunden bzw. öffentlich.
// Aufruf: node --test tests/test_v9881.cjs
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs");
const R = (p) => fs.readFileSync(p, "utf8");

test("netz-lauf-1.3: Fehlertext des Planers wird gelesen, nicht «[object Object]»", () => {
  const py = R("tools/roboter.py");
  const neu = "e ? (e.text ? e.text + (e.detail ? ' · ' + e.detail : '') : String(e.message || e)) : null";
  assert.equal(py.split(neu).length - 1, 2);                                  // im Ablauf «strecken» und im Lauf mit Internet
  assert.doesNotMatch(py, /fehler: e \? String\(e\.message \|\| e\) : null/);
  assert.match(py, /a\[:330\] for a in anfragen\[:4\]/);
});

test("skitour-diagnose-1.0: der Roboter fragt swisstopo wie die Seite und schreibt Abstand und Grund in den Bericht", () => {
  const py = R("tools/roboter.py");
  assert.match(py, /SKI_DIAGNOSE = """/);
  assert.match(py, /RT\.skiIdentifyUrl\(bb, page \* 50\)/);
  assert.match(py, /RT\.skiSnap\(netz, v\[0\], v\[1\], 20000\)/);
  assert.match(py, /nächste Skitourenroute: Start \{dg\['snap'\]\[0\]\} m, Ziel \{dg\['snap'\]\[-1\]\} m/);
  assert.match(py, /if sport == "skitour":\n\s+dg = s\.p\.evaluate\(SKI_DIAGNOSE\)/);
});

test("rennrad-varianten-1.0: die Sonde fragt jede Variante mehrmals hintereinander", () => {
  const py = R("tools/brouter_probe.py");
  assert.match(py, /def wiederholung\(pid, n=8\)/);
  for (const k of ["schnell", "velo", "ruhig"]) assert.match(py, new RegExp(`\\("${k}", "&profile:consider_traffic=`));
  assert.match(py, /wiederholung\(pid\)/);
  assert.match(py, /import json, pathlib, urllib\.request/);                     // nur Standardbibliothek
  assert.doesNotMatch(py, /\bimport (requests|playwright)\b/);
});

test("Version und Doku: V9.88.1 in CHANGELOG, offene Punkte, Anleitung, Testliste; Seite und Cache unverändert", () => {
  assert.match(R("CHANGELOG.md"), /## V9\.88\.1 · 07\.12\.2026 · Roboter: Skitour-Diagnose, lesbare Planer-Fehler, Sonde mit Wiederholungen \(netz-lauf-1\.3\)/);
  assert.match(R("docs/offen-nach-v55.md"), /\n288\./);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.88\.1 \(Roboter: Skitour-Diagnose/);
  assert.match(R("CLAUDE.md"), /tests\/test_v9881\.cjs/);
  assert.match(R("sw.js"), /const CACHE = "notebook-v98(?:80-heute-schalter|83-brouter-bremse|84-bremse-watchdog|90-plan-anpassung|91-saison-danach|92-skitour-anschluss)-2026-12-07"/);
  assert.doesNotMatch(R("tests/test_v9881.cjs"), /SPUREN_PW\s*=\s*\S+/);
});
