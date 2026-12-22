/* V9.76.0 wiedereinstieg-1.0 und erholung-auto-1.0 (Silas 6.12.2026: «ich vertraue dir, die Seite soll mitdenken»):
   (1) Nach drei oder mehr Tagen am Stück ohne Training (keine Zeit oder keine Sportart) kommt eine harte Einheit an Land nicht gleich wieder dran: der Planer legt sie
       auf einen sauberen Tag der Woche, wenn es einen gibt; sonst bleibt sie, wo sie ist (nie eine Schlüsseleinheit streichen); Eigenes bleibt unangetastet.
   (2) Ab dem dritten Tag «vorsichtig» oder krank in Folge rechnet die Seite den Rest der Woche selbst als Erholungswoche – ohne Knopf.
   Reine Rechentests mit erfundenen Tagen, dazu Abnahme mit dem Simulator (tests/sim, erfundener Athlet). */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { simulator, addDays } = require("./sim/lauf.cjs");
const V64 = require("../js/v64.js");
const V66 = require("../js/v66.js");
const V74 = require("../js/v74.js");

const MO = "2027-01-04", d = (i) => addDays(MO, i);
const frei = (n) => ({ min: n, sport: null }), keine = { min: 120, sport: [] };
const verfVon = (V) => (ds) => V[Math.round((Date.parse(ds) - Date.parse(MO)) / 864e5)] || null;
const ein = (id, dauer, extra) => Object.assign(V64.einheit(id, dauer ? { d: dauer } : {}), extra || {});
const mk = (W) => W.map((L, i) => ({ date: d(i), wt: "", ruhetag: false, fest: false, einheiten: L.map((x) => ein(x[0], x[1], x[2])) }));
const lauf = (W, V, opt) => V66.verteilen(mk(W), verfVon(V), opt || {});
const ids = (r) => r.tage.map((t) => t.einheiten.map((e) => e.id));
const hartLand = (e) => V66.hart(e) && (e.sport === "rad" || e.sport === "lauf");
const tagVon = (r, id) => r.tage.findIndex((t) => t.einheiten.some((e) => e.id === id));
const R = (f) => fs.readFileSync(require("node:path").join(__dirname, "..", f), "utf8");

// drei Tage weg (Mo–Mi), danach Donnerstag Rad hart, Freitag Lauf hart, Wochenende locker (Platz für eine harte Einheit)
const W3 = [[], [], [], [["rad_vo2", 60]], [["lauf_vo2", 50]], [["rad_locker", 60]], [["lauf_locker", 40]]];
const V3 = [frei(0), frei(0), frei(0), frei(120), frei(120), frei(240), frei(240)];
// dieselbe Pause, aber ein dichtes Wochenende (lange Ausfahrt und langer Lauf): kein sauberer Tag
const WDICHT = [[], [], [], [["rad_vo2", 60]], [["lauf_vo2", 50]], [["rad_lang", 180]], [["lauf_lang", 80]]];

test("Versionen", () => {
  assert.equal(V66.VERSIONS.wiedereinstieg, "wiedereinstieg-1.1");
  assert.equal(V74.VERSIONS.erholungAuto, "erholung-auto-1.0");
});

test("Drei Tage ohne Training: die harte Einheit am ersten Tag danach geht auf einen sauberen Tag, mit Grund im Protokoll", () => {
  const r = lauf(W3, V3);
  assert.ok(!r.tage[3].einheiten.some(hartLand), "am ersten Tag nach der Pause nichts Hartes: " + JSON.stringify(ids(r)[3]));
  assert.equal(r.tage[0].einheiten.length + r.tage[1].einheiten.length + r.tage[2].einheiten.length, 0, "an den freien Tagen steht nichts");
  assert.equal(tagVon(r, "rad_vo2"), 6, "auf den Sonntag, den einzigen Tag ohne harten Nachbarn");
  assert.match(JSON.stringify(V66.verteilText(r.protokoll)), /Wiedereinstieg nach der Pause/);
  assert.equal(r.protokoll.hinweise.length, 0, "ohne Hinweis: nichts, was Silas wissen muss");
});

test("Keine Sportart zählt wie keine Zeit; zwei freie Tage genügen nicht", () => {
  const ohneSport = lauf(W3, [keine, keine, keine, frei(120), frei(120), frei(240), frei(240)]);
  assert.ok(!ohneSport.tage[3].einheiten.some(hartLand));
  const zwei = lauf([[], [], [["rad_vo2", 60]], [["lauf_locker", 40]], [], [["rad_locker", 60]], []], [frei(0), frei(0), frei(120), frei(120), frei(120), frei(240), frei(240)]);
  assert.deepEqual(ids(zwei)[2], ["rad_vo2"], "nach nur zwei Tagen bleibt alles, wie es ist");
  assert.equal(zwei.protokoll.verschoben.length + zwei.protokoll.hinweise.length, 0);
});

test("Kein sauberer Tag (dichte Woche): die Schlüsseleinheiten bleiben, wo sie sind; flexible Woche mit freiem Wochenende: nichts fällt weg, nie hart und lang am selben Tag (hartlang-nie-1.0)", () => {
  const dicht = lauf(WDICHT, V3);
  assert.deepEqual(ids(dicht)[3], ["rad_vo2"]); assert.deepEqual(ids(dicht)[4], ["lauf_vo2"]);
  assert.ok(!/Wiedereinstieg/.test(JSON.stringify(V66.verteilText(dicht.protokoll))));
  const wochenende = lauf([[], [], [], [], [], [["rad_vo2", 60], ["lauf_vo2", 50]], [["rad_lang", 150]]], [frei(0), frei(0), frei(0), frei(0), frei(0), frei(300), frei(300)]);
  const alle = ids(wochenende).flat();
  // V9.99.115 hartlang-nie-1.0 (Silas 19.12.2026: hart und lang an Land nie am selben Tag, auch nicht als Notlösung): mit nur zwei freien Tagen steht eine der beiden harten Einheiten locker (statt hart)
  // neben der langen – nichts fällt weg, nie hart und lang an einem Tag, die Meldung nennt es
  assert.ok(alle.includes("rad_vo2") && alle.includes("rad_lang") && wochenende.tage.some((t) => t.einheiten.some((e) => e.statt === "lauf_vo2")), "nichts fällt weg: " + JSON.stringify(ids(wochenende)));
  for (const t of wochenende.tage) assert.ok(!(t.einheiten.some(hartLand) && t.einheiten.some((e) => e.art === "lang" && (e.sport === "rad" || e.sport === "lauf"))), "nie hart und lang am selben Tag: " + JSON.stringify(ids(wochenende)));
  assert.match(JSON.stringify(V66.verteilText(wochenende.protokoll)), /hart und lang an Land nie am selben Tag/);
});

test("Von Silas gesetzte Einheiten bleiben stehen", () => {
  const r = lauf([[], [], [], [["rad_vo2", 60, { quelle: "eigen" }]], [["lauf_vo2", 50]], [["rad_locker", 60]], [["lauf_locker", 40]]], V3);
  assert.deepEqual(ids(r)[3], ["rad_vo2"], "eigene Einheit bleibt am Donnerstag");
});

test("Das Umfeld eines Tests gilt weiter: der Test bleibt, wo Silas ihn gesetzt hat", () => {
  const r = lauf([[], [], [], [], [["test_rad", 90, { quelle: "eigen" }]], [], []], [frei(0), frei(0), frei(0), frei(120), frei(120), frei(120), frei(120)]);
  assert.deepEqual(ids(r)[4], ["test_rad"]);
});

test("Abnahme Simulator: drei Tage «vorsichtig» – die Seite stellt den Rest der Woche selbst um, nur einmal", async () => {
  const START = "2026-11-30", W = "2026-12-14";
  const lauf2 = async (schlecht) => {
    const sim = simulator({ start: START }); await sim.tage(START, 14); sim.S.tag(W, "07:00");
    const f = (dd, m) => (schlecht && dd >= W && dd <= addDays(W, 3) ? Object.assign({}, m, { hrv: 40, rhr: 62, sleepScore: 35 }) : m);
    const stand = [];
    await sim.tage(W, 4, { morgen: f, ampel: () => "akzeptieren", vorher: async (dd) => {
      const K = sim.S.kontext(W), h = sim.win.V74UI.erholungKarte(dd, K);
      stand.push(typeof h === "string" ? h : "?");
      if (dd === addDays(W, 3)) await new Promise((r) => setTimeout(r, 300));
    } });
    sim.S.neu();
    const rad = [2, 5].map((i) => sim.plan(addDays(W, i)).plan.reduce((s, e) => s + (e.sport === "rad" ? e.dauer : 0), 0));
    return { zustand: sim.win.V74UI.autoErholungZustand(W), rad, stand };
  };
  const gut = await lauf2(false), schlecht = await lauf2(true);
  assert.equal(gut.zustand, null, "bei guten Werten rührt die Seite nichts an");
  assert.equal(schlecht.zustand, "fertig");
  assert.ok(schlecht.rad[0] + schlecht.rad[1] < gut.rad[0] + gut.rad[1] && schlecht.rad[1] < gut.rad[1], `Rad kürzer: ${schlecht.rad} gegen ${gut.rad}`);
  assert.ok(schlecht.stand.every((h) => h === ""), "keine Karte mit Knopf: die Seite macht es selbst");
});

test("Doku und Zwischenspeicher", () => {
  assert.match(R("CHANGELOG.md"), /\n## V9\.76\.0/);
  assert.match(R("docs/anleitung/plan.md"), /wiedereinstieg-1\.0/);
  assert.match(R("docs/anleitung/plan.md"), /erholung-auto-1\.0/);
  assert.match(R("docs/offen-nach-v55.md"), /wiedereinstieg-1\.0/);
  assert.match(R("CLAUDE.md"), /test_v9760\.cjs/);
});
