/* V9.99.28 krank-zyklus-1.0: Nach einer langen Krankheit (ab 7 Tagen: zwei lockere Wochen, Aufbauwoche) beginnt der Zyklus neu – eine ohnehin geplante Erholungswoche in den
   zwei Wochen nach der letzten lockeren Woche entfällt (Aufbauwoche 85 %, die Woche danach 92 % des normalen Umfangs); die Beschriftung der Wochen stimmt mit dem Plan überein. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const R = (f) => fs.readFileSync(require("node:path").join(__dirname, "..", f), "utf8");
const V75 = require("../js/v75.js");

const aktiv = (von, bis) => ({ status: null, krank: { von, bis } });
const wo = (woche, extra) => Object.assign({ woche, phase: "Grundlage", erholung: false }, extra || {});

test("krankPlan: Folgewochen (zwei Wochen nach der letzten lockeren Woche) bei mittel und lang, keine bei kurz", () => {
  assert.equal(V75.KRANK.folge_wochen, 2);
  assert.equal(V75.KRANK.folge_faktor, 0.92);
  const lang = V75.krankPlan(aktiv("2026-12-07", "2026-12-14"), "2026-12-15");
  assert.deepEqual(lang.folge, ["2026-12-28", "2027-01-04"]);
  assert.equal(lang.aufbau, "2026-12-28", "die erste Folgewoche ist die Aufbauwoche");
  const mittel = V75.krankPlan(aktiv("2026-12-14", "2026-12-17"), "2026-12-18");              // 4 Tage, Rückkehr Fr
  assert.deepEqual(mittel.erholung, ["2026-12-14", "2026-12-21"]);
  assert.deepEqual(mittel.folge, ["2026-12-28", "2027-01-04"]);
  assert.equal(mittel.aufbau, null);
  assert.deepEqual(V75.krankPlan(aktiv("2026-12-14", "2026-12-15"), "2026-12-16").folge, []);
  assert.deepEqual(V75.krankPlan({ status: { art: "krank", ab: "2026-12-07" }, krank: null }, "2026-12-09").folge, [], "solange du krank bist: keine");
  assert.equal(V75.krankWoche(lang, "2027-01-04").folge, true);
  assert.equal(V75.krankWoche(lang, "2027-01-04").aufbau, false);
  assert.equal(V75.krankWoche(lang, "2027-01-11"), null);
});

test("krankWochen: Rückkehrwochen Erholung, geplante Erholungswoche in den zwei Wochen danach entfällt, danach alles wie geplant", () => {
  const P = V75.krankPlan(aktiv("2026-12-07", "2026-12-14"), "2026-12-15");
  const W = [wo("2026-12-14"), wo("2026-12-21", { erholung: true }), wo("2026-12-28", { erholung: true }), wo("2027-01-04", { erholung: true }), wo("2027-01-11"), wo("2027-01-18", { erholung: true })];
  const X = V75.krankWochen(W, P).map((w) => [w.woche, w.erholung, w.krank || null, !!w.entfaellt]);
  assert.deepEqual(X, [
    ["2026-12-14", true, "rueckkehr", false],       // war geplant als Belastung: jetzt locker
    ["2026-12-21", true, "rueckkehr", false],
    ["2026-12-28", false, "aufbau", true],          // geplante Erholung entfällt → Aufbauwoche
    ["2027-01-04", false, "folge", true],           // geplante Erholung entfällt (zwei lockere Wochen davor)
    ["2027-01-11", false, null, false],
    ["2027-01-18", true, null, false],              // spätere geplante Erholungswoche bleibt
  ]);
  // ohne geplante Erholung in den Folgewochen: nur die Marke, nichts entfällt
  const Y = V75.krankWochen([wo("2026-12-28"), wo("2027-01-04")], P);
  assert.deepEqual(Y.map((w) => [w.erholung, w.krank, !!w.entfaellt]), [[false, "aufbau", false], [false, "folge", false]]);
  // Eingaben bleiben unverändert (neue Liste)
  assert.equal(W[2].erholung, true);
});

test("krankWochen: Rennen, Taper, B-Rennen, Erholung nach einem Rennen und Ausnahmen (Lager) bleiben; kurze Krankheit und «noch krank» ändern nichts", () => {
  const P = V75.krankPlan(aktiv("2026-12-07", "2026-12-14"), "2026-12-15");
  const W = [wo("2026-12-28", { erholung: true, grund: "nach Rennen A" }), wo("2027-01-04", { erholung: true, phase: "Taper" }), wo("2027-01-11", { erholung: true, rennen: [{ name: "x" }] }),
    wo("2027-01-18", { erholung: true, phase: "B-Rennen 1" })];
  assert.deepEqual(V75.krankWochen(W, P).map((w) => w.erholung), [true, true, true, true]);
  const L = [wo("2026-12-28", { erholung: true })];
  assert.equal(V75.krankWochen(L, P, new Set(["2026-12-28"]))[0].erholung, true, "Trainingslager: die Woche bleibt, wie sie ist");
  const kurz = V75.krankPlan(aktiv("2026-12-14", "2026-12-15"), "2026-12-16");
  assert.equal(V75.krankWochen(L, kurz), L);
  const noch = V75.krankPlan({ status: { art: "krank", ab: "2026-12-07" }, krank: null }, "2026-12-09");
  assert.equal(V75.krankWochen(L, noch), L);
  assert.equal(V75.krankWochen(L, null), L);
  assert.deepEqual(V75.krankWochen(null, P), []);
});

test("Einbau: Stunden und Hinweise in kontextFuer und V64.woche, Beschriftung in wochenMitLager", () => {
  const u = R("js/v64-ui.js");
  assert.match(u, /krankW\.folge && erholung && !lagerW && !\(nachR && !nachR\.rennwoche\)/);
  assert.match(u, /P75\.KRANK\.folge_faktor/);
  assert.match(u, /R\[ri\]\.roh\.summe/, "Stunden aus der Rampe ohne Erholungsfaktor");
  assert.match(u, /entfaellt: true/);
  assert.match(R("js/v64.js"), /KR && KR\.entfaellt && !c\.erholung/);
  assert.match(R("js/v64.js"), /Zyklus beginnt hier neu/);
  assert.match(R("js/v75-ui.js"), /V75\(\)\.krankWochen\(W, P, ausser\)/);
});

test("Doku und Service Worker", () => {
  assert.equal(V75.VERSIONS.krankzyklus, "krank-zyklus-1.0");
  assert.match(R("sw.js"), /const CACHE = "notebook-v99(?:928-krank-zyklus|929-coach-genau|930-coach-bild|931-intensitaet|932-ergebnis-bild|933-laktat|934-zyklus-mind|935-umbruch|936-erholung|937-phasenblatt|938-entwicklung|939-planunter|940-umfang|941-heute-enduco|942-reaktionen-ausdauer|943-analyse-grafik|944-profil-liste|945-profil-blaetter|946-rennen-schritte|947-optionen-heute|948-historie|949-rennen-schwimmen|950-laktat-karte|951-bestleistungen|952-schrift-enduco|953-koerper|954-tagebuch|955-karte-einfach|956-plan-qualitaet|957-status-blatt|958-kalender-karten|959-planvergleich|960-einheit-planen|961-technik|962-trainingsdaten|963-plan|964-abschluss|965-karte-bedienung|966-checkin|967-zahlen|968-monitoring|969-planer-reiter|970-analyse|971-karte-skitour-text|972-effizienz|973-wissen-links|974-karte-zaehlung)-2026-12-1[01234]"/);
  assert.match(R("CHANGELOG.md"), /## V9\.99\.28 · /);
  assert.match(R("docs/anleitung/plan.md"), /krank-zyklus-1\.0/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.99\.28 \(/);
});
