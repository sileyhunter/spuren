/* V9.40.0 (tausch-1.0): findet das Verschieben einer einzelnen Einheit keinen Tag, tauschen zwei Einheiten derselben Sportart an Land ihre Tage,
   damit harte Einheiten nicht an zwei Tagen hintereinander liegen. Alles erfunden (Zeiten und Tage), keine echten Daten. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const V64 = require("../js/v64.js");
const V66 = require("../js/v66.js");

const MO = "2027-01-04";
const add = (s, n) => { const d = new Date(s + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const d = (i) => add(MO, i);
const ein = (id, dauer) => V64.einheit(id, dauer ? { d: dauer } : {});
const hartLand = (e) => V66.hart(e) && (e.sport === "rad" || e.sport === "lauf");
// Lage wie in einer Kurswoche: Mo frei, Di nur Schwimmen (Kurs), Mi–Do Zeit, Fr nur Laufen und wenig Zeit, Sa/So lang
const WOCHE = [[], ["schwimm_kurs"], [["rad_locker", 90], ["lauf_vo2", 50]], [["rad_vo2", 60], ["schwimm_css", 50]], [["lauf_locker", 75]], [["rad_lang", 225]], [["lauf_lang", 90]]];
const VERF = [{ min: 0, sport: [] }, { min: 150, sport: ["schwimm"] }, { min: 150, sport: null }, { min: 195, sport: null }, { min: 90, sport: ["lauf"] }, { min: 300, sport: null }, { min: 300, sport: null }];
const mk = (W, fest) => (W || WOCHE).map((L, i) => ({ date: d(i), wt: "", ruhetag: false, fest: !!(fest && fest.includes(i)),
  einheiten: L.map((x) => (Array.isArray(x) ? ein(x[0], x[1]) : ein(x))).filter(Boolean) }));
const verfVon = (V) => (ds) => V[(new Date(ds + "T12:00:00Z") - new Date(MO + "T12:00:00Z")) / 864e5] || null;
const tagIds = (r) => r.tage.map((t) => t.einheiten.map((e) => e.id));
const zweiHartHintereinander = (r) => { let n = 0; for (let i = 0; i + 1 < r.tage.length; i++) if (r.tage[i].einheiten.some(hartLand) && r.tage[i + 1].einheiten.some(hartLand)) n++; return n; };

test("Ausgangslage ist wirklich festgefahren: ohne Tausch bleiben Mi und Do hart nebeneinander (Probe der Lage, nicht der neuen Regel)", () => {
  const T = mk();
  assert.ok(T[2].einheiten.some(hartLand) && T[3].einheiten.some(hartLand), "Mi und Do hart");
  assert.equal(V66.VERSIONS.tausch, "tausch-1.0");
});

test("Tausch: Rad-Schlüssel gegen lockeres Rad und Lauf-Schlüssel gegen lockeren Lauf – nie zwei harte Tage hintereinander, nichts entfällt, nichts wird gekürzt", () => {
  const r = V66.verteilen(mk(), verfVon(VERF), {});
  assert.equal(zweiHartHintereinander(r), 0, JSON.stringify(tagIds(r)));
  assert.equal(r.protokoll.zweiHart.length, 0);
  assert.equal(r.protokoll.hinweise.filter((h) => /hintereinander/.test(h)).length, 0, "keine Meldung «zwei harte Tage», weil gelöst");
  assert.equal(r.protokoll.tausch.length, 2, JSON.stringify(r.protokoll.tausch));
  assert.deepEqual(r.protokoll.weg, []);
  assert.deepEqual(r.protokoll.gekuerzt, []);
  assert.deepEqual(tagIds(r)[2].sort(), ["lauf_locker", "rad_vo2"].sort(), "Mi: Rad-Schlüssel und lockerer Lauf");
  assert.deepEqual(tagIds(r)[3].sort(), ["rad_locker", "schwimm_css"].sort(), "Do: lockeres Rad und CSS");
  assert.deepEqual(tagIds(r)[4], ["lauf_vo2"], "Fr: Lauf-Schlüssel (Fr erlaubt nur Laufen)");
  r.tage.forEach((t, i) => {
    const sum = t.einheiten.reduce((s, e) => s + e.dauer, 0), cap = VERF[i].min;
    assert.ok(sum <= cap, `Tag ${i}: ${sum} ≤ ${cap}`);
    for (const e of t.einheiten) if (VERF[i].sport) assert.ok(VERF[i].sport.includes(e.sport), `Tag ${i}: ${e.id} Sportart erlaubt`);
  });
});

test("Tausch wird in Worten gemeldet (Verschiebung mit Grund), die Dauer jeder Einheit bleibt wie im Vorschlag", () => {
  const r = V66.verteilen(mk(), verfVon(VERF), {});
  const text = V66.verteilText(r.protokoll).join(" | ");
  assert.equal(r.protokoll.verschoben.length, 4, text);
  assert.ok(r.protokoll.verschoben.every((x) => /getauscht/.test(x.grund)), text);
  const vorher = mk().flatMap((t) => t.einheiten).map((e) => `${e.id}:${e.dauer}`).sort();
  const nachher = r.tage.flatMap((t) => t.einheiten).map((e) => `${e.id}:${e.dauer}`).sort();
  assert.deepEqual(nachher, vorher, "dieselben Einheiten in derselben Dauer");
});

test("Reicht schon ein einzelnes Verschieben (Freitag erlaubt Rad), wird nicht getauscht – das bisherige Verhalten bleibt", () => {
  const V = VERF.map((v, i) => (i === 4 ? { min: 150, sport: null } : v));
  const r = V66.verteilen(mk(), verfVon(V), {});
  assert.equal(r.protokoll.tausch.length, 0);
  assert.equal(zweiHartHintereinander(r), 0, JSON.stringify(tagIds(r)));
});

test("Geht es auch mit Tausch nicht (Freitag ganz frei), bleibt alles wie bisher und die Woche meldet es", () => {
  const V = VERF.map((v, i) => (i === 4 ? { min: 0, sport: [] } : v));
  const r = V66.verteilen(mk([[], ["schwimm_kurs"], [["rad_locker", 90], ["lauf_vo2", 50]], [["rad_vo2", 60], ["schwimm_css", 50]], [], [["rad_lang", 225]], [["lauf_lang", 90]]]), verfVon(V), {});
  assert.equal(r.protokoll.tausch.length, 0);
  assert.equal(r.protokoll.zweiHart.length, 1);
  assert.ok(r.protokoll.hinweise.some((h) => /Harte Einheiten an zwei Tagen hintereinander/.test(h)), r.protokoll.hinweise.join(" | "));
});

test("Feste Tage (vergangen oder gesperrt) bleiben, wie sie sind: der Tausch fasst sie nicht an", () => {
  const T = mk(null, [2]);                                           // Mi ist vorbei
  const r = V66.verteilen(T, verfVon(VERF), {});
  assert.deepEqual(r.tage[2].einheiten.map((e) => `${e.id}:${e.dauer}`), T[2].einheiten.map((e) => `${e.id}:${e.dauer}`), "Mi unverändert");
  assert.ok(r.protokoll.tausch.every((x) => !x.tage.includes(d(2))), JSON.stringify(r.protokoll.tausch));
});

test("Tausch nie mit eigenen Einheiten, Tests oder langen Einheiten", () => {
  const T = mk();
  T[4].einheiten[0] = Object.assign({}, T[4].einheiten[0], { quelle: "eigen" });       // lockerer Lauf am Freitag gehört dir
  const r = V66.verteilen(T, verfVon(VERF), {});
  assert.ok(r.protokoll.tausch.every((x) => x.a !== "Lauf locker" && x.b !== "Lauf locker"), JSON.stringify(r.protokoll.tausch));
  assert.ok(r.tage[4].einheiten.some((e) => e.id === "lauf_locker" && e.quelle === "eigen"), "eigene Einheit bleibt am Freitag");
  for (const i of [5, 6]) assert.ok(r.tage[i].einheiten.some((e) => e.art === "lang"), "lange Einheit bleibt an ihrem Tag");
});

test("Laufende Woche (opt.heute): heute und früher bleiben unberührt – war Mittwoch schon, wird nicht mehr getauscht; liegt heute davor, wird getauscht", () => {
  const spaet = V66.verteilen(mk(), verfVon(VERF), { heute: d(3) });                  // heute = Donnerstag: Mi und Do sind gemacht bzw. gesendet
  assert.equal(spaet.protokoll.tausch.length, 0);
  assert.deepEqual(tagIds(spaet)[2].sort(), ["lauf_vo2", "rad_locker"].sort(), "Mi bleibt");
  assert.deepEqual(tagIds(spaet)[3].sort(), ["rad_vo2", "schwimm_css"].sort(), "Do bleibt");
  assert.equal(spaet.protokoll.zweiHart.length, 1, "die Woche meldet es weiter");
  const mittwoch = V66.verteilen(mk(), verfVon(VERF), { heute: d(2) });               // heute = Mittwoch: der Mittwoch zählt nicht mehr
  assert.equal(mittwoch.protokoll.tausch.length, 0);
  const frueh = V66.verteilen(mk(), verfVon(VERF), { heute: d(1) });                  // heute = Dienstag: Mi bis Fr liegen noch vor uns
  assert.equal(frueh.protokoll.tausch.length, 2);
  assert.equal(zweiHartHintereinander(frueh), 0);
});

test("Gleiche Eingaben ergeben denselben Plan (kein Zufall im Tausch)", () => {
  const a = V66.verteilen(mk(), verfVon(VERF), {}), b = V66.verteilen(mk(), verfVon(VERF), {});
  assert.deepEqual(tagIds(a), tagIds(b));
  assert.deepEqual(a.protokoll.tausch, b.protokoll.tausch);
});
