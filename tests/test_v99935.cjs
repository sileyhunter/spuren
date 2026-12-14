// Abnahmetests V9.99.35 (bild-umbruch-1.0): Bild-Zeilen (Ergebnisblatt, Coach-Karte) brechen nicht mitten in einer Dauer oder vor dem Pfeil um.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("v83-ui: dauerK schützt die Leerzeichen, Pfeile hängen am Wort davor", () => {
  const s = R("js/v83-ui.js");
  assert.ok(/const NB = "\\u00a0"/.test(s), "NB definiert");
  assert.ok(/dauerK = \(m\) => .*\.replace\(\/ \/g, NB\)/.test(s), "dauerK ersetzt Leerzeichen");
  assert.equal((s.match(/\$\{NB\}→ /g) || []).length, 3, "drei Pfeil-Stellen (Verschoben, Dauer, Tausch)");
});

test("Verhalten: eine Dauer enthält nur geschützte Leerzeichen", () => {
  const s = R("js/v83-ui.js"), m = s.match(/const NB = [^\n]*\n\s*const dauerK = [^\n]*/);
  assert.ok(m, "Zeilen gefunden");
  const f = new Function("V6", m[0] + "; return dauerK;");
  const dauerK = f(() => ({ dauerText: (sek) => `${Math.floor(sek / 3600)} h ${Math.round((sek % 3600) / 60)} min` }));
  const t = dauerK(65);
  assert.equal(t, "1\u00a0h\u00a05\u00a0min");
  assert.ok(!/ /.test(t), "kein normales Leerzeichen");
});

test("Doku und Cache: CHANGELOG, plan.md, dateien.md nennen bild-umbruch-1.0; sw.js V9.99.35", () => {
  assert.ok(/V9\.99\.35/.test(R("CHANGELOG.md")) && /bild-umbruch-1\.0/.test(R("CHANGELOG.md")));
  assert.ok(/bild-umbruch-1\.0/.test(R("docs/anleitung/plan.md")));
  assert.ok(/V9\.99\.35/.test(R("docs/anleitung/dateien.md")));
  assert.match(R("sw.js"), /const CACHE = "notebook-v99(?:935-umbruch|936-erholung|937-phasenblatt|938-entwicklung|939-planunter|940-umfang|941-heute-enduco|942-reaktionen-ausdauer)-2026-12-11"|const CACHE = "notebook-v99943-analyse-grafik-2026-12-12"|const CACHE = "notebook-v99944-profil-liste-2026-12-12"|const CACHE = "notebook-v99945-profil-blaetter-2026-12-12"|const CACHE = "notebook-v99946-rennen-schritte-2026-12-12"|const CACHE = "notebook-v99947-optionen-heute-2026-12-12"|const CACHE = "notebook-v99948-historie-2026-12-12"|const CACHE = "notebook-v99949-rennen-schwimmen-2026-12-12"|const CACHE = "notebook-v99950-laktat-karte-2026-12-12"|const CACHE = "notebook-v99951-bestleistungen-2026-12-12"|const CACHE = "notebook-v99952-schrift-enduco-2026-12-13"|const CACHE = "notebook-v99953-koerper-2026-12-13"|const CACHE = "notebook-v99954-tagebuch-2026-12-13"|const CACHE = "notebook-v99955-karte-einfach-2026-12-13"|const CACHE = "notebook-v99956-plan-qualitaet-2026-12-13"|const CACHE = "notebook-v99957-status-blatt-2026-12-13"|const CACHE = "notebook-v99958-kalender-karten-2026-12-13"|const CACHE = "notebook-v99959-planvergleich-2026-12-13"|const CACHE = "notebook-v99960-einheit-planen-2026-12-13"|const CACHE = "notebook-v99961-technik-2026-12-14"|const CACHE = "notebook-v99962-trainingsdaten-2026-12-14"|const CACHE = "notebook-v999(?:63-plan|64-abschluss|65-karte-bedienung|66-checkin|67-zahlen|68-monitoring|69-planer-reiter|70-analyse|71-karte-skitour-text|72-effizienz|73-wissen-links|74-karte-zaehlung)-2026-12-14"/);
  for (const f of ["js/v83-ui.js", "sw.js"]) execFileSync(process.execPath, ["--check", path.join(__dirname, "..", f)]);
});
