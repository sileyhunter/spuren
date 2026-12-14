// Abnahmetests V9.99.37 (phase-blatt-1.0): Phase antippen = Blatt mit Wochen (Tage + Pille); «Alle anzeigen» = volle Liste mit Lager, Urlaub, Krank.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("v6-plan: Phase öffnet ein Blatt, keine aufklappbaren KW-Karten mehr in der Seite", () => {
  const s = R("js/v6-plan.js");
  assert.ok(/P\.phasenBlatt = function \(i\)/.test(s) && /P\.alleBlatt = function/.test(s));
  assert.ok(/data-plph="\$\{idx\}" aria-haspopup="dialog"/.test(s), "Phasenzeile öffnet das Blatt");
  assert.ok(!/class="pl-wochen" hidden/.test(s) && !/aria-expanded="false"><span class="pl-marke"/.test(s), "kein Aufklappen mehr");
  assert.ok(/V59\.blatt\("phase"/.test(s) && /V59\.blatt\("phasen-alle"/.test(s));
});

test("Phasenblatt: ‹ › , sieben Tageszahlen, Pille mit Phase | Wochenart, Dauer, TL; Woche öffnet das Wochenblatt", () => {
  const s = R("js/v6-plan.js"), i = s.indexOf("P.phasenBlatt = function"), f = s.slice(i, i + 4200);
  assert.ok(/data-pb="\$\{d\}"/.test(f) && /Vorherige Phase/.test(f) && /Nächste Phase/.test(f));
  assert.ok(/\[0, 1, 2, 3, 4, 5, 6\]\.map/.test(f), "sieben Tage");
  assert.ok(/\$\{esc\(e\.name\)\}\$\{wa \? ` \| \$\{esc\(wa\)\}` : ""\}/.test(f), "Phase | Wochenart");
  assert.ok(/wochenZahlenFuer/.test(s) && /V66UI\.wochenblatt/.test(f));
});

test("volle Liste: Lager, Urlaub und Krank aus den Planeinstellungen als eigene Einträge, nach Beginn sortiert", () => {
  const s = R("js/v6-plan.js");
  assert.ok(/for \(const l of E\.lager \|\| \[\]\) sond\.push\(sonder\("lager"/.test(s));
  assert.ok(/for \(const u of E\.urlaub \|\| \[\]\) sond\.push\(sonder\("urlaub"/.test(s));
  assert.ok(/sonder\("krank"/.test(s) && /localeCompare/.test(s));
  const c = R("css/v6.css");
  assert.ok(/\.pl-so-lager/.test(c) && /\.pl-so-urlaub/.test(c) && /\.pl-so-krank/.test(c) && /\.pb-pille/.test(c));
});

test("Doku und Cache: CHANGELOG, plan.md, dateien.md nennen phase-blatt-1.0; sw.js V9.99.37", () => {
  assert.ok(/V9\.99\.37/.test(R("CHANGELOG.md")) && /phase-blatt-1\.0/.test(R("CHANGELOG.md")));
  assert.ok(/phase-blatt-1\.0/.test(R("docs/anleitung/plan.md")));
  assert.ok(/V9\.99\.37/.test(R("docs/anleitung/dateien.md")));
  assert.match(R("sw.js"), /const CACHE = "notebook-v99(?:937-phasenblatt|938-entwicklung|939-planunter|940-umfang|941-heute-enduco|942-reaktionen-ausdauer)-2026-12-11"|const CACHE = "notebook-v99943-analyse-grafik-2026-12-12"|const CACHE = "notebook-v99944-profil-liste-2026-12-12"|const CACHE = "notebook-v99945-profil-blaetter-2026-12-12"|const CACHE = "notebook-v99946-rennen-schritte-2026-12-12"|const CACHE = "notebook-v99947-optionen-heute-2026-12-12"|const CACHE = "notebook-v99948-historie-2026-12-12"|const CACHE = "notebook-v99949-rennen-schwimmen-2026-12-12"|const CACHE = "notebook-v99950-laktat-karte-2026-12-12"|const CACHE = "notebook-v99951-bestleistungen-2026-12-12"|const CACHE = "notebook-v99952-schrift-enduco-2026-12-13"|const CACHE = "notebook-v99953-koerper-2026-12-13"|const CACHE = "notebook-v99954-tagebuch-2026-12-13"|const CACHE = "notebook-v99955-karte-einfach-2026-12-13"|const CACHE = "notebook-v99956-plan-qualitaet-2026-12-13"|const CACHE = "notebook-v99957-status-blatt-2026-12-13"|const CACHE = "notebook-v99958-kalender-karten-2026-12-13"|const CACHE = "notebook-v99959-planvergleich-2026-12-13"|const CACHE = "notebook-v99960-einheit-planen-2026-12-13"|const CACHE = "notebook-v99961-technik-2026-12-14"|const CACHE = "notebook-v99962-trainingsdaten-2026-12-14"|const CACHE = "notebook-v999(?:63-plan|64-abschluss|65-karte-bedienung|66-checkin|67-zahlen|68-monitoring|69-planer-reiter|70-analyse|71-karte-skitour-text|72-effizienz|73-wissen-links|74-karte-zaehlung)-2026-12-14"/);
  for (const f of ["js/v6-plan.js", "sw.js"]) execFileSync(process.execPath, ["--check", path.join(__dirname, "..", f)]);
});
