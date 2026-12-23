/* V9.99.117 tagesregel-2.0 (Silas 20.12.2026: «mehr als 2 Einheiten am Tag machen fast keinen Sinn, auch wenn du einen Tag hast wie Samstag, Sonntag»; im Januar standen an einem Tag 4 Einheiten):
   höchstens 2 Einheiten pro Tag – an jedem Wochentag und auch an Tagen, deren Zeit von Hand gesetzt ist (der Koppellauf zählt zur Ausfahrt). Was nicht mehr passt, kommt an einen anderen Tag,
   wird mit einer lockeren Einheit derselben Sportart zusammengelegt, oder – bei einer Schlüsseleinheit – verdrängt eine lockere Einheit (nie als dritte dazu). Alles erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { addDays } = require("./sim/lauf.cjs");
const V64 = require("../js/v64.js");
const V66 = require("../js/v66.js");

const MO = "2026-11-16", d = (i) => addDays(MO, i);
const e = (id, dd) => V64.einheit(id, dd ? { d: dd } : {});
const idx = (x) => Math.round((Date.parse(x) - Date.parse(MO)) / 864e5);
const verfAus = (min, hand) => (x) => { const i = idx(x); return min[i] == null ? null : { min: min[i], sport: null, quelle: (hand || []).includes(i) ? "tag" : "wochentag", id: "vf-" + x }; };
const lauf = (R, verf) => V66.aendern(null, { art: "umplanen" }, { heute: MO, montag: MO, roh: (x) => R[x] || [], verf, o: {}, tl: () => null, ziel: null, jetzt: "2026-11-16T07:00:00Z" }).eintrag;
const tag = (E, i) => (E.tage[d(i)] ? E.tage[d(i)].einheiten.map((s) => `${s.vorlage}/${s.dauer}`) : []);
const alleE = (E) => Array.from({ length: 7 }, (_, i) => tag(E, i));
const zahlTag = (E, i) => (E.tage[d(i)] ? E.tage[d(i)].einheiten.filter((s) => s.vorlage !== "lauf_koppel").length : 0);
const ALLE = (min) => Array(7).fill(min);

test("Version und Festlegung: an jedem Tag höchstens 2", () => {
  assert.equal(V66.VERSIONS.tagesregel, "tagesregel-2.0");
  assert.equal(V66.TAGESMAX, 2);
});

test("auch Samstag und Sonntag: höchstens 2 Einheiten (früher ausgenommen)", () => {
  for (const wt of [5, 6]) {
    const R = { [d(wt)]: [e("rad_locker", 60), e("lauf_locker", 45), e("schwimm_locker", 45)] };
    const min = [0, 0, 0, 0, 0, 0, 0]; min[wt] = 300; min[wt === 5 ? 6 : 5] = 300;
    const E = lauf(R, verfAus(min));
    for (let i = 0; i < 7; i++) assert.ok(zahlTag(E, i) <= 2, `Tag ${i}: ${tag(E, i)}`);
    assert.ok(!E.verteilung.dritte, "keine Ausnahme mehr");
  }
});

test("auch an einem Tag, dessen Zeit du von Hand gesetzt hast: höchstens 2 (der Fall vom Januar: Kurs, harter Lauf, Rad und Langer Lauf an einem Tag)", () => {
  const R = { [d(1)]: [e("schwimm_kurs"), e("lauf_vo2_5x3"), e("rad_locker", 60), e("lauf_lang", 70)] };
  const E = lauf(R, verfAus([0, 480, 150, 150, 150, 240, 240], [1]));
  for (let i = 0; i < 7; i++) assert.ok(zahlTag(E, i) <= 2 || tag(E, i).every((x) => x.startsWith("schwimm_kurs") || false), `Tag ${i}: ${tag(E, i)}`);
  const di = tag(E, 1);
  assert.ok(di.length <= 2, "Dienstag von Hand: " + di);
  assert.ok(!E.verteilung.dritte, "keine dritte Einheit");
});

test("Koppellauf zählt zur Ausfahrt: Lange Ausfahrt + Koppellauf + Schwimmen = 2 Einheiten", () => {
  const R = { [d(5)]: [e("rad_lang", 180), e("lauf_koppel", 20), e("schwimm_locker", 40)] };
  const E = lauf(R, verfAus([0, 0, 0, 0, 0, 330, 0]));
  assert.equal(tag(E, 5).length, 3, "Samstag: Ausfahrt, Koppellauf und Schwimmen: " + tag(E, 5));
  assert.equal(zahlTag(E, 5), 2, "zählt als 2");
  assert.ok(!E.verteilung.dritte);
});

test("lockere Einheit ohne Platz: nur die Tagesregel verwehrt ihn → sie entfällt mit dem Grund «höchstens 2 Einheiten am Tag» (Rad und Lauf werden nicht zusammengelegt)", () => {
  const R = { [d(2)]: [e("rad_locker", 60), e("rad_locker", 45)], [d(3)]: [e("rad_locker", 30)] };
  const E = lauf(R, verfAus([0, 0, 300, 0, 0, 0, 0]));
  assert.equal(tag(E, 2).length, 2, "Mittwoch: höchstens 2: " + tag(E, 2));
  assert.deepEqual(tag(E, 2).map((x) => +x.split("/")[1]).sort(), [45, 60], "nichts wird zu einer längeren Einheit zusammengelegt (Rückkehr- und Erholungswochen haben Obergrenzen)");
  assert.ok(!E.verteilung.zusammen, "kein Zusammenlegen bei Rad");
  assert.ok(E.verteilung.fehlt && E.verteilung.fehlt.einheiten.length === 1, "die dritte fehlt – die Seite sagt es");
  assert.ok(E.verteilung.meldungen.some((m) => /«Grundlage» \(Do\) entfällt: an keinem Tag Platz \(höchstens 2 Einheiten am Tag\)/.test(m)), E.verteilung.meldungen.join(" | "));
  // Schwimmen wie bisher: «nie zweimal Schwimmen am Tag» – die lockere Einheit wird mit der des Tages zusammengelegt
  const R3 = { [d(2)]: [e("schwimm_locker", 45)], [d(3)]: [e("schwimm_locker", 30)] };
  const E3 = lauf(R3, verfAus([0, 0, 240, 0, 0, 0, 0]));
  assert.deepEqual(tag(E3, 2), ["schwimm_locker/75"]);
  assert.ok(E3.verteilung.meldungen.some((m) => /mit dem Schwimmen/.test(m) && /nie zweimal Schwimmen am Tag/.test(m)));
});

test("eine Schlüsseleinheit kommt nie als dritte dazu und entfällt nicht: sie verdrängt eine lockere Einheit – mit Meldung", () => {
  // Mi, Fr und So tragen je 2 Einheiten; die Lange Ausfahrt hat sonst keinen Platz
  const R = { [d(2)]: [e("rad_locker", 60), e("schwimm_css_200")], [d(4)]: [e("lauf_locker", 45), e("rad_vo2_4x5")], [d(6)]: [e("lauf_lang", 70), e("schwimm_locker", 45)], [d(5)]: [e("rad_lang", 120)] };
  const E = lauf(R, verfAus([0, 0, 240, 0, 240, 0, 240]));
  const ids = alleE(E).flat().map((x) => x.split("/")[0]);
  assert.ok(ids.includes("rad_lang"), "die Lange Ausfahrt bleibt in der Woche: " + JSON.stringify(alleE(E)));
  for (let i = 0; i < 7; i++) assert.ok(zahlTag(E, i) <= 2, `Tag ${i}: ${tag(E, i)}`);
  // V9.99.146 doppel-land-1.0: am Tag mit einer Grundlage derselben Sportart wird diese eingebaut statt daneben gestellt – beides nennt die Meldung
  assert.ok(E.verteilung.meldungen.some((m) => /entfällt: «Lange Ausfahrt» hatte sonst keinen Platz – höchstens 2 Einheiten am Tag|in «Lange Ausfahrt» eingebaut/.test(m)), E.verteilung.meldungen.join(" | "));
  // eine harte und eine lange Einheit verdrängen sich nicht gegenseitig weg: die lockeren gehen zuerst
  assert.ok(ids.includes("rad_vo2_4x5") && ids.includes("lauf_lang"), "die Schlüsseleinheiten bleiben");
});

test("Streutest: zufällige Wochen – nie mehr als 2 Einheiten je Tag, wenn die Seite alles setzt (Koppellauf zählt nicht mit)", () => {
  let s = 20261220; const zuf = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const POOL = ["rad_locker", "lauf_locker", "schwimm_locker", "rad_vo2_4x5", "lauf_vo2_5x3", "schwimm_css_200", "rad_lang", "lauf_lang", "rad_schwelle_4x10", "rad_fatmax", "lauf_fatmax"];
  let pruefungen = 0;
  for (let n = 0; n < 120; n++) {
    const R = {}, k = 4 + Math.floor(zuf() * 9);
    for (let j = 0; j < k; j++) { const t = d(Math.floor(zuf() * 7)); (R[t] = R[t] || []).push(e(POOL[Math.floor(zuf() * POOL.length)], zuf() < 0.5 ? 0 : 30 + Math.floor(zuf() * 6) * 15)); }
    const min = Array.from({ length: 7 }, () => [0, 60, 90, 150, 240, 360][Math.floor(zuf() * 6)]);
    const hand = [0, 1, 2, 3, 4, 5, 6].filter(() => zuf() < 0.4);
    const E = lauf(R, verfAus(min, hand));
    for (let i = 0; i < 7; i++) { assert.ok(zahlTag(E, i) <= 2, `Lauf ${n}, Tag ${i}: ${tag(E, i)} (Zeiten ${min}, von Hand ${hand})`); pruefungen++; }
  }
  assert.equal(pruefungen, 840);
});
