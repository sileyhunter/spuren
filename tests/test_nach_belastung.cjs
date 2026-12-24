/* V9.99.150 nach-belastung-1.0 (Silas 24.12.2026: «okee» zu «Am Tag nach einer Belastung ab TL 200 plant die Seite nichts Hartes»): der Planer verlegt oder tauscht die harte Einheit; geht es nicht, bleibt sie stehen und der Coach
   fragt am Tag selbst, wenn die Last wirklich so hoch war. Alles erfunden. */
"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const V64 = require("../js/v64.js"), V66 = require("../js/v66.js"), V83 = require("../js/v83.js"), { T } = require("./sim/touren.cjs");
const EH = (id, dauer) => V66.einheit({ vorlage: id, dauer, quelle: "vorschlag" }, { phase: "Aufbau", css_s: 120 });
const woche = (W) => W.map((L, i) => ({ date: T[i], ruhetag: !L.length, einheiten: L.map(([id, d]) => EH(id, d)), fest: false }));
const verf = (min) => (d) => ({ min: min[T.indexOf(d)], sport: null }), los = (W, min, o) => V66.verteilen(woche(W), verf(min), o || {});
const kurz = (r) => r.tage.map((t) => t.einheiten.map((e) => e.id + e.dauer).join("+")), hartAm = (r, i) => r.tage[i].einheiten.some((e) => V66.hart(e) && (e.sport === "rad" || e.sport === "lauf"));
const LANG = [["rad_lang", 240]];

test("Last eines Tages: rund 220 min Rad oder lange Ausfahrt mit Koppellauf erreichen 200, 3 h Rad nicht; Kraft und Schwimmen zählen nicht", () => {
  const f = (L) => V66.tagLast(L.map(([id, d]) => EH(id, d))); assert.ok(f([["rad_lang", 220]]) >= V66.NACH_BELASTUNG.tl); assert.ok(f([["rad_lang", 180]]) < V66.NACH_BELASTUNG.tl);
  assert.ok(f([["rad_lang", 180], ["lauf_locker", 40]]) >= V66.NACH_BELASTUNG.tl); assert.equal(V66.tagLast([{ sport: "kraft", dauer: 90 }]), 0); assert.equal(V66.tagLast([{ sport: "schwimm", dauer: 300 }]), 0); assert.equal(V66.tagLast(null), 0); assert.equal(V66.NACH_BELASTUNG.tl, 200);
});
test("Lange Ausfahrt am Mittwoch, VO2max am Donnerstag: die harte Einheit geht auf einen freien passenden Tag oder tauscht mit einer lockeren; nichts entfällt", () => {
  const a = los([[], [["lauf_locker", 45]], LANG, [["rad_vo2", 60]], [], [], [["lauf_lang", 90]]], [0, 60, 300, 60, 60, 0, 120]); assert.ok(!hartAm(a, 3), kurz(a).join(" | ")); assert.equal(a.protokoll.weg.length, 0); assert.equal(a.tage[4].einheiten[0].id, "rad_vo2");
  assert.match(V66.verteilText(a.protokoll).join(" "), /VO2max.*verschoben \(nicht am Tag nach einer grossen Belastung/);
  const b = los([[], [["lauf_locker", 45]], LANG, [["rad_vo2", 60]], [["rad_locker", 60]], [], [["lauf_lang", 90]]], [0, 60, 300, 60, 60, 0, 120]); assert.deepEqual(kurz(b).slice(3, 5), ["rad_locker60", "rad_vo260"]); assert.equal(b.protokoll.weg.length, 0);
});
test("Kein anderer Tag passt: die harte Einheit bleibt (nie still gestrichen) und die Woche sagt es; nach 3 h Rad ändert sich nichts", () => {
  const a = los([[], [], LANG, [["rad_vo2", 60]], [], [], []], [0, 0, 300, 60, 0, 0, 0]); assert.ok(hartAm(a, 3)); assert.match(a.protokoll.hinweise.join(" "), /nach-belastung-1\.0/);
  const W = [[], [["lauf_locker", 45]], [["rad_lang", 180]], [["rad_vo2", 60]], [], [], [["lauf_lang", 90]]], b = los(W, [0, 60, 300, 60, 60, 0, 120]); assert.ok(hartAm(b, 3)); assert.equal(b.protokoll.verschoben.length, 0);
});
test("Heute und Vergangenes bleiben, der Sonntag der Woche davor zählt, eigene Einheiten bleiben, und es entstehen keine zwei harten Tage hintereinander", () => {
  const W = [[], [["lauf_locker", 45]], LANG, [["rad_vo2", 60]], [["rad_locker", 60]], [], []], Z = [0, 60, 300, 60, 60, 0, 0]; assert.ok(hartAm(los(W, Z, { heute: T[3] }), 3), "heute ist gesendet"); assert.ok(!hartAm(los(W, Z, { heute: T[2] }), 3));
  const v = los([[["rad_vo2", 60]], [["rad_locker", 60]], [], [], [], [], []], [60, 60, 0, 0, 0, 0, 0], { vorher: [EH("rad_lang", 240)], vorherDatum: "2026-12-27" }); assert.deepEqual(kurz(v).slice(0, 2), ["rad_locker60", "rad_vo260"]);
  const e = woche(W); Object.assign(e[3].einheiten[0], { quelle: "eigen", eigen: true, spec: { quelle: "eigen" } }); const re = V66.verteilen(e, verf(Z), {}); assert.ok(hartAm(re, 3), "deine eigene Einheit bleibt");
  const h = los([[], [], LANG, [["rad_vo2", 60]], [["rad_locker", 60]], [["lauf_vo2", 50]], []], [0, 0, 300, 60, 60, 60, 0]); for (let i = 0; i < 6; i++) assert.ok(!(hartAm(h, i) && hartAm(h, i + 1)), kurz(h).join(" | "));
});
test("Coach: gestern zusammen Last ab 200 und heute etwas Hartes → eine Frage mit «locker», auch wenn die lange Ausfahrt so geplant war; darunter, ohne Hartes oder bei einem sehr grossen Tag (eigene Karte) keine", () => {
  const MO = "2026-11-16", MI = "2026-11-18", DO = "2026-11-19", w = V66.meinPlan(V64.woche({ woche: MO, phase: "Grundlage", stunden: 9, modell: "polarisiert" }), null, {});
  const tage = w.tage.map((x) => ({ date: x.date, mo: MO, einheiten: x.einheiten, plan: x.einheiten, gesperrt: false, rennen: false, vorbei: x.date < DO, verf: null, ampel: null, ctx: {}, erledigt: [] }));
  const f = (akt, o) => V83.pruefen(Object.assign({ heute: DO, tage, days: [], ampelHeute: null, aktivitaeten: akt.map((a, i) => Object.assign({ id: "a" + i, date: MI, sport: "rad", dur_s: 14400, hart: null, plan: { tl: a.tss, titel: "Lange Ausfahrt", stufe: "locker" } }, a)), entscheide: [], befinden: [] }, o)).vorschlaege.filter((x) => x.anlass === "last");
  const v = f([{ tss: 212 }]); assert.equal(v.length, 1); assert.match(v[0].titel, /nach einer grossen Belastung/); assert.match(v[0].grund[0], /^Gestern: Trainingslast 212/); assert.ok(v[0].optionen.some((o) => o.art === "locker"));
  assert.equal(f([{ tss: 150 }, { tss: 60, sport: "lauf" }]).length, 1, "zwei Einheiten zählen zusammen"); assert.equal(f([{ tss: 190 }]).length, 0); assert.equal(f([{ tss: 150 }, { tss: 70, sport: "kraft" }]).length, 0, "Kraft zählt nicht"); assert.equal(f([{ tss: 170 }, { tss: 45, sport: "schwimm" }]).length, 0, "Schwimmen zählt nicht");
  assert.equal(f([{ tss: 212 }], { gross: { tag: MI, bis: "2026-11-20", stufe: "gross" } }).length, 0, "dafür gibt es die Karte «Grosser Tag»"); assert.equal(f([{ tss: 260, plan: null }]).length, 1, "ungeplant: nur eine Frage");
});
