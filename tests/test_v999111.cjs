// V9.99.111 Langdistanz (langdistanz-1.0), VO2max-Erhalt (vo2-erhalt-1.0), Erholung nach leichter Vorwoche (erholung-ist-1.0); alle Werte erfunden
const test = require("node:test");
const assert = require("node:assert/strict");
const V = require("../js/v64.js");

const RENNEN = (name) => [{ date: "2027-09-12", prio: "A", name, id: "r1" }];
const woche = (mo, over) => V.woche(Object.assign({ woche: mo, phase: "Wettkampfspezifisch", erholung: false, stunden: 15, modell: "rennspezifisch", rennen: RENNEN("Ironman Teststadt"), sportart: "triathlon" }, over || {}));
const einheiten = (w) => w.tage.flatMap((t) => t.einheiten || []);
const lang = (w) => einheiten(w).find((e) => e.sport === "rad" && /^rad_lang/.test(e.id || ""));
const radSchluessel = (w) => einheiten(w).filter((e) => e.sport === "rad" && e.schluessel).map((e) => e.id);

test("Rennklasse: «Ironman …» ist die Langdistanz, 70.3 und Halbdistanz bleiben «halb», eine eigene Klasse geht vor", () => {
  assert.equal(V.rennKlasse({ name: "Ironman Teststadt" }), "lang");
  assert.equal(V.rennKlasse({ name: "Ironman 70.3 Testsee" }), "halb");
  assert.equal(V.rennKlasse({ name: "Mein Halbdistanz-Rennen" }), "halb");
  assert.equal(V.rennKlasse({ name: "Langdistanz Test" }), "lang");
  assert.equal(V.rennKlasse({ name: "Ironman Test", klasse: "halb" }), "halb");
  assert.equal(V.rennKlasse({ name: "Stadtlauf" }), null);
  assert.equal(V.rennKlasse(null), null);
});

test("Zielwerte der Langen Ausfahrt: nur Langdistanz, nur Wettkampfspezifisch, vier/drei/zwei Wochen vor der Rennwoche", () => {
  assert.equal(V.langZiel("lang", "Wettkampfspezifisch", 4), 300);
  assert.equal(V.langZiel("lang", "Wettkampfspezifisch", 3), 330);
  assert.equal(V.langZiel("lang", "Wettkampfspezifisch", 2), 300);
  assert.equal(V.langZiel("lang", "Wettkampfspezifisch", 5), null);
  assert.equal(V.langZiel("lang", "Wettkampfspezifisch", 1), null);
  assert.equal(V.langZiel("lang", "Aufbau", 3), null);
  assert.equal(V.langZiel("halb", "Wettkampfspezifisch", 3), null);
  assert.equal(V.langZiel(null, "Wettkampfspezifisch", 3), null);
});

test("Langdistanz: Lange Ausfahrt 5 h, 5 h 30 min, 5 h in den drei Wochen vor dem Taper, mit Hinweis; sonst unverändert", () => {
  const dauer = (mo, over) => lang(woche(mo, over)).dauer;
  assert.equal(dauer("2027-08-09"), 300, "vier Wochen vor der Rennwoche");
  assert.equal(dauer("2027-08-16"), 330, "drei Wochen vor der Rennwoche");
  assert.equal(dauer("2027-08-23"), 300, "zwei Wochen vor der Rennwoche");
  assert.ok(woche("2027-08-16").hinweise.some((h) => /Langdistanz/.test(h) && /5h 30m/.test(h)));
  // früher: nicht verlängert (die Grösse ergibt sich wie bisher aus Stunden und Phase)
  assert.ok(dauer("2027-07-19") <= 300);
  // Halbdistanz als A-Rennen: gleiche Wochen, keine Verlängerung und kein Langdistanz-Hinweis
  const halb = woche("2027-08-16", { rennen: RENNEN("Ironman 70.3 Test") });
  assert.ok(lang(halb).dauer <= 270 && !halb.hinweise.some((h) => /Langdistanz/.test(h)));
  // Erholungswoche, Taper und Trainingslager lassen die Lange Ausfahrt kurz
  assert.ok(lang(woche("2027-08-16", { erholung: true, stunden: 9 })).dauer < 300);
  const taper = woche("2027-08-30", { phase: "Taper", stunden: 9 });
  assert.ok(!taper.hinweise.some((h) => /Langdistanz/.test(h)));
});

test("VO2max-Erhalt: Muster nach Phase, nur auf dem Rad, nur im Modell «rennspezifisch»", () => {
  assert.equal(V.vo2Erhalt("2027-02-08", "Aufbau"), "rad");
  assert.equal(V.vo2Erhalt("2027-02-15", "Aufbau"), "rad");
  const wk = ["2027-04-05", "2027-07-19", "2027-04-19", "2027-04-26"].map((m) => V.vo2Erhalt(m, "Wettkampfspezifisch"));
  assert.deepEqual(wk.map((x) => x === "rad"), [wk[0] === "rad", wk[0] !== "rad", wk[0] === "rad", wk[0] !== "rad"], "jede zweite Woche");
  assert.ok(wk.includes("rad") && wk.includes(null));
  assert.equal(V.vo2Erhalt("2027-02-08", "Grundlage"), null);
  assert.equal(V.vo2Erhalt("2027-08-30", "Taper"), null);
  assert.equal(V.MODELLE.rennspezifisch.vo2erhalt, true);
  assert.ok(!V.MODELLE.polarisiert.vo2erhalt && !V.MODELLE.pyramidal.vo2erhalt);
});

test("Aufbauwoche im Modell «rennspezifisch»: Rad-Schlüsseleinheit ist VO2max, Lauf bleibt Tempo; Hinweis; entfällt in Erholung, Krankheit und bei ohneVo2", () => {
  const aufbau = (over) => woche("2027-02-08", Object.assign({ phase: "Aufbau", stunden: 12 }, over || {}));
  const w = aufbau();
  assert.deepEqual(radSchluessel(w), ["rad_vo2"]);
  assert.ok(einheiten(w).some((e) => e.sport === "lauf" && e.schluessel && /tempo/.test(e.id)), "Lauf: Tempo");
  assert.ok(w.hinweise.some((h) => /VO2max-Erhalt/.test(h)));
  assert.ok(!radSchluessel(aufbau({ erholung: true, stunden: 7 })).includes("rad_vo2"));
  assert.ok(!radSchluessel(aufbau({ ohneVo2: true })).includes("rad_vo2"));
  assert.ok(!radSchluessel(aufbau({ krank: { aktuell: true, grund: "krank" } })).includes("rad_vo2"));
  assert.ok(!aufbau({ modell: "pyramidal" }).hinweise.some((h) => /VO2max-Erhalt/.test(h)));
});

test("leichte Vorwoche: Hinweis, wenn die Erholungswoche entfällt (erholung-ist-1.0)", () => {
  const w = woche("2027-02-08", { phase: "Aufbau", stunden: 7.5, leicht: { ist: 6.5, soll: 9.7 } });
  assert.ok(w.hinweise.some((h) => /Erholungswoche entfällt/.test(h) && /6h 30m/.test(h) && /9h 42m|9h 40m/.test(h)), w.hinweise.join(" | "));
  assert.ok(!woche("2027-02-08", { phase: "Aufbau", stunden: 7.5 }).hinweise.some((h) => /Erholungswoche entfällt/.test(h)));
  // in einer wirklichen Erholungswoche kein Hinweis
  assert.ok(!woche("2027-02-08", { phase: "Aufbau", stunden: 7.5, erholung: true, leicht: { ist: 6.5, soll: 9.7 } }).hinweise.some((h) => /Erholungswoche entfällt/.test(h)));
});
