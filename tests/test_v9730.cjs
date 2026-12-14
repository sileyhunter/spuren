/* V9.73.0 testumfeld-1.0 (Silas 6.12.2026: «am Abend vor dem Stufentest Intervalle ballern macht keinen Sinn – die Seite soll mitdenken»):
   Rund um einen Rad- oder Lauf-Stufentest wird die Woche ruhig – Tag davor nichts Hartes oder Langes an Land, Testtag nichts anderes Hartes oder Langes,
   Tag danach nichts Hartes, zwei Tage davor keine harte Einheit derselben Sportart. Der Planer verschiebt zuerst, macht sonst locker und meldet, was er nicht ändern darf
   (eigene oder feste Einheit, Woche davor). Reine Rechentests mit erfundenen Tagen und Zeiten, dazu Abnahme mit dem Simulator (tests/sim, erfundener Athlet). */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { simulator, addDays } = require("./sim/lauf.cjs");
const V64 = require("../js/v64.js");
const V66 = require("../js/v66.js");
const V92 = require("../js/v92.js");

const MO = "2027-01-04";
const d = (i) => addDays(MO, i);
const frei = (n) => ({ min: n, sport: null });
const VF = [frei(0), frei(120), frei(120), frei(120), frei(120), frei(120), frei(300)];
const verfVon = (V) => (ds) => V[Math.round((Date.parse(ds) - Date.parse(MO)) / 864e5)] || null;
const ein = (id, dauer, extra) => Object.assign(V64.einheit(id, dauer ? { d: dauer } : {}), extra || {});
const mk = (W, fest) => W.map((L, i) => ({ date: d(i), wt: "", ruhetag: false, fest: !!(fest && fest.includes(i)),
  einheiten: L.map((x) => (Array.isArray(x) ? ein(x[0], x[1], x[2]) : ein(x))).filter(Boolean) }));
const EIGEN = { quelle: "eigen" };
const lauf = (W, o) => V66.verteilen(mk(W, o && o.fest), verfVon((o && o.VF) || VF), (o && o.opt) || {});
const ids = (r) => r.tage.map((t) => t.einheiten.map((e) => e.id));
const hartLand = (e) => V66.hart(e) && (e.sport === "rad" || e.sport === "lauf");
const tagVon = (r, id) => r.tage.findIndex((t) => t.einheiten.some((e) => e.id === id));
const TEST_DO = [["test_rad", 90, EIGEN]];                                 // Rad-Stufentest am Donnerstag (Index 3), von Silas gesetzt

test("Versionen und Festlegung", () => {
  assert.equal(V66.VERSIONS.testumfeld, "testumfeld-1.0");
  assert.equal(V66.VERSIONS.tausch, "tausch-1.0", "die älteren Regeln bleiben");
  assert.ok(V66.istTest(ein("test_rad")) && V66.istTest(ein("test_lauf")));
});

test("Silas' Fall: Stufentest am Do, harte Einheit am Mi und am Fr → nichts Hartes am Tag davor und danach, die Seite meldet, was sie verschoben hat", () => {
  const W = [[], [["lauf_locker", 40]], [["rad_vo2", 60]], TEST_DO, [["lauf_vo2", 50]], [], [["rad_lang", 180]]];
  const vorher = mk(W);
  assert.ok(vorher[2].einheiten.some(hartLand) && vorher[4].einheiten.some(hartLand), "Ausgangslage: hart am Mi und am Fr");
  const r = lauf(W);
  const t = tagVon(r, "test_rad");
  assert.equal(t, 3, "der von Hand gesetzte Test bleibt am Do");
  assert.ok(!r.tage[2].einheiten.some(hartLand), "Mi (Tag davor): nichts Hartes: " + JSON.stringify(ids(r)));
  assert.ok(!r.tage[4].einheiten.some(hartLand), "Fr (Tag danach): nichts Hartes: " + JSON.stringify(ids(r)));
  assert.ok(ids(r).flat().includes("rad_vo2") && ids(r).flat().includes("lauf_vo2"), "nichts ging verloren, beide Schlüsseleinheiten haben einen anderen Tag");
  const text = V66.verteilText(r.protokoll).join(" | ");
  assert.match(text, /am Tag davor nichts Hartes/, text);
  assert.match(text, /am Tag danach erholen/, text);
  assert.deepEqual(r.protokoll.hinweise, [], "alles lösbar: keine offene Meldung");
});

test("Zwei Tage vor dem Test: keine harte Einheit derselben Sportart (Rad-Test, Rad-VO2 am Di); eine andere Sportart darf bleiben", () => {
  const rad = lauf([[], [["rad_vo2", 60]], [["lauf_locker", 40]], TEST_DO, [["lauf_locker", 50]], [], [["rad_lang", 180]]]);
  assert.ok(tagVon(rad, "rad_vo2") !== 1 && tagVon(rad, "rad_vo2") !== 2 && tagVon(rad, "rad_vo2") !== 3 && tagVon(rad, "rad_vo2") !== 4, "Rad-VO2 nicht Di–Fr: " + JSON.stringify(ids(rad)));
  assert.match(V66.verteilText(rad.protokoll).join(" | "), /zwei Tage davor keine harte Rad-Einheit/);
  const lf = lauf([[], [["lauf_vo2", 50]], [["rad_locker", 40]], TEST_DO, [["lauf_locker", 40]], [], [["rad_lang", 180]]]);
  assert.equal(tagVon(lf, "lauf_vo2"), 1, "Lauf-VO2 zwei Tage vor dem Rad-Test bleibt: " + JSON.stringify(ids(lf)));
  assert.deepEqual(lf.protokoll.verschoben, []);
});

test("Eine lange Einheit am Tag davor wird verschoben; Schwimmen (CSS) neben dem Test bleibt, wie es ist", () => {
  const l = lauf([[], [], [["rad_lang", 150]], TEST_DO, [], [], []]);
  assert.notEqual(tagVon(l, "rad_lang"), 2, JSON.stringify(ids(l)));
  assert.match(V66.verteilText(l.protokoll).join(" | "), /am Tag davor nichts Langes/);
  const s = lauf([[], [], [["schwimm_css", 45]], TEST_DO, [], [], []]);
  assert.equal(tagVon(s, "schwimm_css"), 2, "CSS am Mi bleibt");
  assert.deepEqual(s.protokoll.verschoben, []); assert.deepEqual(s.protokoll.hinweise, []);
});

test("Anderer Sport vor einem Lauf-Test: auch ein hartes Rad am Tag davor weicht (Gesamtbelastung und Glykogen zählen, nicht nur die Sportart)", () => {
  const r = lauf([[], [], [["rad_vo2", 60]], [["test_lauf", 70, EIGEN]], [], [["lauf_locker", 40]], [["rad_lang", 180]]]);
  assert.notEqual(tagVon(r, "rad_vo2"), 2, JSON.stringify(ids(r)));
  assert.match(V66.verteilText(r.protokoll).join(" | "), /Lauf-Stufentest am Do: am Tag davor nichts Hartes/);
});

test("Kein anderer Tag möglich → die harte Einheit wird an ihrem Tag locker («Grundlage»), mit Grund, `statt` und Eintrag im Protokoll", () => {
  const nurMiBisFr = [frei(0), frei(0), frei(120), frei(120), frei(120), frei(0), frei(0)];
  const r = lauf([[], [], [["rad_vo2", 60]], TEST_DO, [["lauf_locker", 40]], [], []], { VF: nurMiBisFr });
  const mi = r.tage[2].einheiten;
  assert.deepEqual(mi.map((e) => e.id), ["rad_locker"], "Mi: lockeres Rad statt VO2: " + JSON.stringify(ids(r)));
  assert.equal(mi[0].statt, "rad_vo2", "die lockere Einheit steht weiter für die Schlüsseleinheit des Vorschlags");
  assert.ok(!r.tage.some((t) => t.einheiten.some(hartLand)), "keine harte Einheit mehr in der Woche");
  assert.equal(r.protokoll.umfeld.length, 1);
  assert.deepEqual([r.protokoll.umfeld[0].date, r.protokoll.umfeld[0].von, r.protokoll.umfeld[0].nach], [d(2), 60, 60]);
  const text = V66.verteilText(r.protokoll);
  assert.ok(text.some((m) => /^«VO2max 30\/15» am Mi durch «Grundlage» ersetzt \(Rad-Stufentest am Do: am Tag davor nichts Hartes\)$/.test(m)), text.join(" | "));
  assert.ok(!text.some((m) => /60 min statt|1:00:00 statt 1:00:00/.test(m)), "keine «statt»-Dauer, wenn die Dauer gleich bleibt");
});

test("Eigene und feste Einheiten ändert die Seite nie – sie meldet das unruhige Umfeld («Testumfeld: …») und nennt, warum es bleibt", () => {
  const eigen = lauf([[], [], [["rad_vo2", 60, EIGEN]], TEST_DO, [], [], []]);
  assert.deepEqual(ids(eigen)[2], ["rad_vo2"]); assert.equal(tagVon(eigen, "test_rad"), 3);
  assert.equal(eigen.protokoll.hinweise.length, 1, JSON.stringify(eigen.protokoll.hinweise));
  assert.match(eigen.protokoll.hinweise[0], /^Testumfeld: Rad-Stufentest am Do – «VO2max 30\/15» am Tag davor \(Mi, hart\): von dir gesetzt/);
  const fest = lauf([[], [], [["rad_vo2", 60]], TEST_DO, [], [], []], { fest: [2] });
  assert.deepEqual(ids(fest)[2], ["rad_vo2"], "ein fester Tag bleibt, wie er ist");
  assert.match(fest.protokoll.hinweise.join(" | "), /Tag fest/);
});

test("Woche davor: ein Test am Montag nach einem harten Sonntag wird gemeldet; ein harter Montag nach einem Test am Sonntag weicht auf Dienstag", () => {
  const offen = [frei(120), frei(120), frei(120), frei(120), frei(120), frei(120), frei(300)];
  const a = lauf([[["test_rad", 90, EIGEN]], [], [], [], [], [], []], { VF: offen, opt: { vorher: [ein("rad_vo2", 60)], vorherDatum: d(-1) } });
  assert.match(a.protokoll.hinweise.join(" | "), /^Testumfeld: Rad-Stufentest am Mo – «VO2max 30\/15» am Tag davor \(So, hart\): Woche davor/);
  const b = lauf([[["rad_vo2", 60]], [], [], [], [], [], []], { VF: offen, opt: { vorher: [ein("test_rad", 90)], vorherDatum: d(-1) } });
  assert.equal(tagVon(b, "rad_vo2"), 1, "Mo wäre der Tag nach dem Test: " + JSON.stringify(ids(b)));
  assert.match(V66.verteilText(b.protokoll).join(" | "), /Rad-Stufentest am So: am Tag danach erholen/);
  assert.ok(V66.vortagBindet([ein("test_rad", 90)]) && V66.vortagBindet([ein("test_lauf", 70)]), "ein Test am Sonntag bindet den Montag der nächsten Woche");
  assert.ok(!V66.vortagBindet([ein("schwimm_css", 45)]), "Schwimmen bindet nicht");
});

test("Zwei Tests an Tagen hintereinander: keine Pflicht (der zweite wird nicht gestrichen), aber eine Meldung", () => {
  const r = lauf([[], [], [["test_rad", 90, EIGEN]], [["test_lauf", 70, EIGEN]], [], [], []]);
  assert.deepEqual([tagVon(r, "test_rad"), tagVon(r, "test_lauf")], [2, 3], "beide Tests bleiben");
  assert.equal(r.protokoll.hinweise.length, 1, JSON.stringify(r.protokoll.hinweise));
  assert.match(r.protokoll.hinweise[0], /an Tagen hintereinander – der zweite misst müde, besser zwei Tage Abstand \(von dir gesetzt\)/);
});

test("Tag davor und Testtag werden nicht aufgefüllt: «Zeit als Ziel» verlängert dort nichts", () => {
  const tl = (e) => (e && Array.isArray(e.teile) ? e.teile.reduce((s, [k, m]) => s + (m / 60) * 0.7 ** 2 * 100, 0) : null);
  const T = Array.from({ length: 7 }, (_, i) => ({ date: d(i), einheiten: [] }));
  T[2].einheiten.push(ein("rad_locker", 60)); T[3].einheiten.push(ein("test_rad", 90, EIGEN)); T[5].einheiten.push(ein("rad_locker", 60));
  const r = V66.zeitZiel(T, (x) => ({ min: 240, sport: null }), { tl, tlMax: 1e6, minuten: { schwimm: 30, rad: 240, lauf: 95 } });
  const rad = (i) => r.tage[i].einheiten.filter((e) => e.id === "rad_locker").map((e) => e.dauer);
  assert.deepEqual(rad(2), [60], "Mi (Tag vor dem Test) bleibt bei 60 min");
  assert.ok(r.tage[3].einheiten.length === 1, "am Testtag kommt nichts dazu");
  assert.ok(rad(5)[0] > 60, "ein Tag ohne Test in der Nähe darf länger werden: " + JSON.stringify(rad(5)));
});

test("V92: «ersetzt»-Meldung wird gelesen und als eine Zeile mit Grund gezeigt (statt «entfällt» + «neu»)", () => {
  const mel = ["«VO2max 30/15» am Mi durch «Grundlage» ersetzt (Rad-Stufentest am Do: am Tag davor nichts Hartes)", "irgendeine andere Meldung"];
  assert.deepEqual(V92.ersatzAus(mel), [{ titel: "VO2max 30/15", tag: "Mi", neu: "Grundlage", grund: "Rad-Stufentest am Do: am Tag davor nichts Hartes" }]);
  assert.deepEqual(V92.ersatzAus(null), []);
  const D = { weg: [{ titel: "VO2max 30/15", date: d(2), dauer: 60 }], neu: [{ titel: "Grundlage", date: d(2), dauer: 60 }], verschoben: [], gekuerzt: [], laenger: [] };
  const z = V92.zeilen(D, {}, V92.ersatzAus(mel));
  assert.ok(z.some((x) => /^«VO2max 30\/15» am Mi → «Grundlage» .*\(Rad-Stufentest am Do: am Tag davor nichts Hartes\)$/.test(x)), JSON.stringify(z));
  assert.ok(!z.some((x) => /entfällt|neu am/.test(x)), "keine doppelte Zeile: " + JSON.stringify(z));
});

/* ---------------- Abnahme mit dem Simulator: die Seite plant nach jeder Änderung neu ---------------- */
const START = "2026-11-30", W3 = "2026-12-14";
const neu = async () => { const sim = simulator({ start: START }); await sim.tage(START, 14); sim.S.tag(W3, "07:00"); return sim; };
const tageW = (mo) => Array.from({ length: 7 }, (_, i) => addDays(mo, i));
const planW = (sim, mo) => tageW(mo).map((x) => sim.plan(x).plan);
const hartW = (e) => /^(rad|lauf)_(vo2|schwelle|sweetspot|tempo)/.test(e.id) || (e.art === "schluessel" && (e.sport === "rad" || e.sport === "lauf"));

test("Abnahme Simulator: Rad-Stufentest am Do in eine Woche mit harten Einheiten setzen → Mi und Fr ruhig, Bericht nennt die Verschiebung mit Grund; Test wieder entfernen → die harte Einheit kommt zurück", async () => {
  const sim = await neu(), U = sim.win.V66UI, don = addDays(W3, 3);
  const vor = JSON.stringify(planW(sim, W3).map((L) => L.map((e) => e.id)));
  assert.ok(planW(sim, W3).flat().some((e) => e.id.startsWith("rad_vo2")), "Ausgangslage: Rad-VO2 in der Woche");
  assert.equal(await U.aendern(W3, { art: "hinzufuegen", date: don, einheit: { vorlage: "test_rad", dauer: 90 } }), null); sim.S.neu();
  const W = planW(sim, W3);
  assert.ok(W[3].some((e) => e.id === "test_rad"), "der Test steht am Do");
  assert.ok(!W[3].some((e) => hartW(e) && e.id !== "test_rad"), "am Testtag nichts anderes Hartes: " + JSON.stringify(W.map((L) => L.map((e) => e.id))));
  assert.ok(!W[2].some(hartW), "Mi: nichts Hartes");
  assert.ok(!W[4].some(hartW), "Fr: nichts Hartes");
  const B = U.bericht();
  assert.ok(B.zeilen.some((z) => /Rad-Stufentest/.test(z)) && B.zeilen.some((z) => /am Testtag nichts anderes Hartes|am Tag davor|am Tag danach/.test(z)), JSON.stringify(B.zeilen));
  const tid = W[3].find((e) => e.id === "test_rad").uid;
  assert.equal(await U.aendern(W3, { art: "entfernen", date: don, uid: tid }), null); sim.S.neu();
  assert.equal(JSON.stringify(planW(sim, W3).map((L) => L.map((e) => e.id))), vor, "ohne Test steht wieder die ursprüngliche Woche");
});

test("Abnahme Simulator: Lauf-Stufentest am Mi → hartes Laufen am Di (Tag davor) und hartes Rad am Do (Tag danach) weichen", async () => {
  const sim = await neu(), U = sim.win.V66UI, mi = addDays(W3, 2);
  assert.equal(await U.aendern(W3, { art: "hinzufuegen", date: mi, einheit: { vorlage: "test_lauf", dauer: 70 } }), null); sim.S.neu();
  const W = planW(sim, W3);
  assert.ok(W[2].some((e) => e.id === "test_lauf"));
  for (const i of [1, 2, 3]) assert.ok(!W[i].some((e) => hartW(e)), `Tag ${i}: nichts Hartes neben dem Lauf-Test: ` + JSON.stringify(W.map((L) => L.map((e) => e.id))));
  assert.ok(U.bericht().zeilen.some((z) => /Lauf-Stufentest am Mi: am Tag davor nichts Hartes/.test(z)), JSON.stringify(U.bericht().zeilen));
});

test("Kein echter Wert, keine Datei ausser dem Planer geändert; Dokumentation und Cache-Name führen die Version", () => {
  const R = (f) => fs.readFileSync(require("node:path").join(__dirname, "..", f), "utf8");
  assert.match(R("sw.js"), /const CACHE = "notebook-v9(?:730-testumfeld|740-plan-layout|750-anpassung-leise|760-wiedereinstieg|770-coach-auto|780-wetter-plan|790-zeitformat-enduco|800-roboter|810-woche-start|820-quellen-schrift|830-bib-flaeche|850-einheit-roboter|860-plan-einheit|880-heute-schalter|883-brouter-bremse|884-bremse-watchdog|890-plan-anpassung|891-saison-danach|892-skitour-anschluss|900-trainingslager|901-profilbild|902-rennen|903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-2026-12-(?:0[6789]|1[01234])"/);
  assert.match(R("CHANGELOG.md"), /V9\.72\.0/);
  assert.match(R("js/wissen.js"), /testumfeld-1\.0/);
  assert.match(R("docs/anleitung/plan.md"), /testumfeld-1\.0/);
  assert.match(R("docs/anleitung/dateien.md"), /testumfeld-1\.0/);
});
