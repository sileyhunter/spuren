// Abnahmetests V9.99.34 (zyklus-mind-1.0): Silas 11.12.2026 («ja beheben»): Steht bei «Mein Plan» im Zyklus-Blatt ein «mind.» (einzelne Einheiten ohne TL ≈),
// sagt das Blatt nicht mehr «unter» oder «im Bereich» des Vorschlags; sicher ist bei einer Untergrenze nur «über».
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const V78 = require("../js/v78.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("V78.lage ohne «mind.»: unverändert unter, im, über, null", () => {
  const b = [100, 120];
  assert.equal(V78.lage(99, b), "unter"); assert.equal(V78.lage(100, b), "im"); assert.equal(V78.lage(120, b), "im"); assert.equal(V78.lage(121, b), "ueber");
  assert.equal(V78.lage(90, null), null); assert.equal(V78.lage(null, b), null);
  assert.equal(V78.lage(99, b, false), "unter");
});

test("V78.lage mit «mind.» (Untergrenze): über bleibt über, sonst «offen» – nie «unter» oder «im»", () => {
  const b = [100, 120];
  assert.equal(V78.lage(130, b, true), "ueber");
  assert.equal(V78.lage(121, b, true), "ueber");
  for (const x of [0, 50, 99, 100, 110, 120]) assert.equal(V78.lage(x, b, true), "offen", `x=${x}`);
  assert.equal(V78.lage(90, null, true), null); assert.equal(V78.lage(null, b, true), null);
});

test("Zyklus-Blatt: bei «mind.» sagt der Hinweis «noch unvollständig» bzw. «schon jetzt über»; ohne «mind.» der bisherige Satz", () => {
  const u = R("js/v78-ui.js"), i = u.indexOf("function zyklusKarten"), f = u.slice(i, i + 3200);
  assert.ok(/V78\(\)\.lage\(d\.plan\.tl, d\.bereich, !!d\.plan\.offen\)/.test(f), "offen wird übergeben");
  assert.ok(/lage === "offen"/.test(f) && /noch unvollständig/.test(f) && /lässt sich erst mit vollständigen Zahlen sagen/.test(f));
  assert.ok(/d\.plan\.offen \? "schon jetzt " : ""/.test(f), "über: «schon jetzt über»");
  assert.ok(/Mein Plan liegt \$\{/.test(f), "gewohnter Satz bleibt");
  assert.ok(/LAGE = \{ unter: "unter dem Bereich des Vorschlags", im: "im Bereich des Vorschlags", ueber: "über dem Bereich des Vorschlags" \}/.test(f));
});

test("Doku und Cache: CHANGELOG, plan.md, dateien.md nennen zyklus-mind-1.0; sw.js V9.99.34", () => {
  assert.ok(/V9\.99\.34/.test(R("CHANGELOG.md")) && /zyklus-mind-1\.0/.test(R("CHANGELOG.md")));
  assert.ok(/zyklus-mind-1\.0/.test(R("docs/anleitung/plan.md")));
  assert.ok(/V9\.99\.34/.test(R("docs/anleitung/dateien.md")));
  assert.match(R("sw.js"), /const CACHE = "notebook-v99(?:934-zyklus-mind|935-umbruch|936-erholung|937-phasenblatt|938-entwicklung|939-planunter|940-umfang|941-heute-enduco|942-reaktionen-ausdauer)-2026-12-11"|const CACHE = "notebook-v99943-analyse-grafik-2026-12-12"|const CACHE = "notebook-v99944-profil-liste-2026-12-12"|const CACHE = "notebook-v99945-profil-blaetter-2026-12-12"|const CACHE = "notebook-v99946-rennen-schritte-2026-12-12"|const CACHE = "notebook-v99947-optionen-heute-2026-12-12"|const CACHE = "notebook-v99948-historie-2026-12-12"|const CACHE = "notebook-v99949-rennen-schwimmen-2026-12-12"|const CACHE = "notebook-v99950-laktat-karte-2026-12-12"|const CACHE = "notebook-v99951-bestleistungen-2026-12-12"|const CACHE = "notebook-v99952-schrift-enduco-2026-12-13"|const CACHE = "notebook-v99953-koerper-2026-12-13"|const CACHE = "notebook-v99954-tagebuch-2026-12-13"|const CACHE = "notebook-v99955-karte-einfach-2026-12-13"|const CACHE = "notebook-v99956-plan-qualitaet-2026-12-13"|const CACHE = "notebook-v99957-status-blatt-2026-12-13"|const CACHE = "notebook-v99958-kalender-karten-2026-12-13"|const CACHE = "notebook-v99959-planvergleich-2026-12-13"|const CACHE = "notebook-v99960-einheit-planen-2026-12-13"|const CACHE = "notebook-v99961-technik-2026-12-14"|const CACHE = "notebook-v99962-trainingsdaten-2026-12-14"|const CACHE = "notebook-v999(?:63-plan|64-abschluss|65-karte-bedienung|66-checkin|67-zahlen|68-monitoring|69-planer-reiter|70-analyse|71-karte-skitour-text|72-effizienz|73-wissen-links|74-karte-zaehlung)-2026-12-14"/);
  for (const f of ["js/v78.js", "js/v78-ui.js", "sw.js"]) execFileSync(process.execPath, ["--check", path.join(__dirname, "..", f)]);
});
