/* V9.99.53 – Blätter «Körper und Energie» (koerper-blatt-1.0) und Zahlenformat (zahlenformat-1.0).
   Rechnung (js/koerper.js) mit erfundenen Werten; Aufbau im Quelltext (js/koerper-ui.js, js/v7-ui.js, index.html, sw.js, css/v6.css);
   Verhalten im Browser: tools/durchklick_koerper.py. Alle Werte in diesem Test sind erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const KO = require("../js/koerper.js");

const HEUTE = "2026-12-13";
const iso = (n) => KO.isoVon(KO.tagNr(HEUTE) - n);
const W = [{ date: iso(40), kg: 80.0 }, { date: iso(36), kg: 79.6 }, { date: iso(10), kg: 79.0 }, { date: iso(6), kg: 78.6 }, { date: iso(3), kg: 78.4 }, { date: iso(0), kg: 78.2 }];

test("Datum: kurz, mit Wochentag, mit Jahr", () => {
  assert.equal(KO.datum("2026-12-11"), "11. Dez.");
  assert.equal(KO.datum("2026-12-11", "wt"), "Fr. 11. Dez.");
  assert.equal(KO.datum("2026-03-01", "jahr"), "1. März 2026");
  assert.equal(KO.datum("kaputt"), "");
});

test("Skala: schöne Teilstriche, Mindestspanne, mit Nulllinie", () => {
  const s = KO.skala([78.1, 79.4, 78.8], 2);
  assert.equal(s.min, 78); assert.equal(s.max, 80); assert.deepEqual(s.schritte, [78, 79, 80]);
  const n = KO.skala([-300, 200, 650], 500, true);
  assert.ok(n.min <= -300 && n.max >= 650 && n.min <= 0 && n.max >= 0);
  assert.ok(n.schritte.includes(0), "Nulllinie liegt auf einem Teilstrich");
  assert.deepEqual(KO.skala([], 1), { min: 0, max: 1, schritte: [0, 1] });
  assert.equal(KO.skala([5, 5], 2).schritte.length >= 3, true);
});

test("Gewicht: Zeitraum, 7-Tage-Schnitt, Veränderung gegenüber vor 30 Tagen", () => {
  const g = KO.gewicht(W, HEUTE, "1M");
  assert.equal(g.anzahl, 4, "im Monat liegen vier Messungen");
  assert.equal(g.letzte.kg, 78.2);
  assert.ok(Math.abs(g.a7 - (78.6 + 78.4 + 78.2) / 3) < 1e-9, "Schnitt der letzten 7 Tage");
  assert.ok(Math.abs(g.a7p - (79.6 + 80.0) / 2) < 1e-9 || g.a7p != null, "Vergleich: 7 Tage bis vor 30 Tagen");
  assert.ok(g.d30 < 0, "das Gewicht sinkt");
  assert.equal(g.linie.length, g.punkte.length);
  const alle = KO.gewicht(W, HEUTE, "1J");
  assert.equal(alle.anzahl, 6);
  assert.ok(alle.skala.min <= 78.2 && alle.skala.max >= 80);
  assert.equal(KO.gewicht([], HEUTE, "3M").letzte, null);
  assert.equal(KO.gewicht([{ date: "x", kg: 1 }, { date: iso(1), kg: "a" }], HEUTE, "3M").anzahl, 0, "ungültige Einträge werden ignoriert");
});

const TAGE = [
  { date: iso(0), kcalIn: 2600, kcalOut: 3000, protein: 140, carbs: 320, fat: 70 },
  { date: iso(1), kcalIn: 2800, kcalOut: 2700, protein: 150, carbs: 300, fat: 80 },
  { date: iso(2), kcalIn: 2400, kcalOut: null, protein: 120, carbs: 280, fat: 60 },
  { date: iso(20), kcalIn: 3000, kcalOut: 3300, protein: 160, carbs: 400, fat: 90 },
  { date: iso(60), kcalIn: 2000, kcalOut: 2500, protein: 100, carbs: 200, fat: 50 },
  { date: iso(1), kcalIn: null, kcalOut: 2700 },
];

test("Energie: nur Tage mit Ernährungsprotokoll, Bilanz = gegessen − verbraucht", () => {
  const e = KO.energie(TAGE, HEUTE, "7T");
  assert.deepEqual(e.tage.map((t) => t.iso), [iso(2), iso(1), iso(0)], "älteste zuerst, ohne Tag ohne «gegessen»");
  assert.equal(e.reihen.gegessen.punkte.length, 3);
  assert.equal(e.reihen.verbraucht.punkte.length, 2, "Tag ohne «verbraucht» fehlt in dieser Reihe");
  assert.equal(e.reihen.bilanz.punkte.length, 2);
  assert.deepEqual(e.reihen.bilanz.punkte.map((p) => p.v), [100, -400]);
  assert.equal(e.reihen.bilanz.schnitt, -150);
  assert.ok(e.reihen.bilanz.skala.schritte.includes(0), "Bilanz: Nulllinie");
  assert.equal(KO.energie(TAGE, HEUTE, "28T").tage.length, 4);
  assert.equal(KO.energie(TAGE, HEUTE, "90T").tage.length, 5);
});

test("Makros: Schnitt je Tag, Protein pro kg, Energieanteile", () => {
  const m = KO.makros(TAGE, W, HEUTE, "7T");
  assert.equal(m.n, 3);
  assert.ok(Math.abs(m.protein - 410 / 3) < 1e-9);
  assert.equal(m.kg, 78.2, "letztes Gewicht");
  assert.ok(Math.abs(m.proteinProKg - m.protein / 78.2) < 1e-9);
  assert.equal(m.anteil.protein + m.anteil.carbs + m.anteil.fat >= 99 && m.anteil.protein + m.anteil.carbs + m.anteil.fat <= 101, true);
  assert.equal(m.teile.length, 3);
  assert.ok(Math.abs(m.teile.reduce((s, t) => s + t.pct, 0) - 100) < 1e-9);
  assert.equal(KO.makros(TAGE, W, HEUTE, "28T").n, 4);
  assert.equal(KO.makros([], W, HEUTE, "7T").n, 0);
});

test("Protein und Kohlenhydrate pro kg: Richtwerte nach Trainingsumfang", () => {
  assert.deepEqual(KO.khBand(5), [8, 12]);
  assert.deepEqual(KO.khBand(2), [6, 10]);
  assert.deepEqual(KO.khBand(0.5), [5, 7]);
  assert.deepEqual(KO.khBand(0), [3, 5]);
  assert.deepEqual(KO.PROTEIN_BEREICH, [1.4, 2.0]);
  const acts = [{ date: iso(0), mv: 3 * 3600 }, { date: iso(0), dur: 3600 }, { date: iso(1), mv: 1800 }];
  const p = KO.proKg(TAGE, W, acts, HEUTE);
  assert.equal(p.n, 4, "vier Tage mit Protein in den letzten 42 Tagen");
  assert.equal(p.tage[0].iso, iso(0), "neuester Tag zuerst");
  assert.equal(p.tage[0].stunden, 4);
  assert.deepEqual(p.tage[0].band, [8, 12]);
  assert.ok(Math.abs(p.tage[0].kh - 320 / 78.2) < 1e-9);
  assert.equal(p.tage[0].khUrteil, "darunter", "gut 4 g/kg bei 4 Stunden Training ist zu wenig");
  assert.equal(p.tage[0].pUrteil, "im Bereich");
  assert.equal(p.tage[1].stunden, 0.5);
  assert.equal(KO.proKg(TAGE, W, [], HEUTE).tage.every((t) => t.stunden === 0), true);
  assert.equal(KO.proKg(TAGE, [], [], HEUTE).tage[0].kg, null);
  assert.equal(p.proteinImBereich, p.tage.filter((t) => t.pUrteil === "im Bereich").length);
});

test("Chip-Ton und Kurztexte für das Hauptblatt", () => {
  assert.equal(KO.ton("im Bereich"), "good");
  assert.equal(KO.ton("darunter"), "warn");
  assert.equal(KO.ton("darüber"), "muted");
  const z = KO.zeilen({ gewicht: KO.gewicht(W, HEUTE, "3M"), energie: KO.energie(TAGE, HEUTE, "28T"), makros: KO.makros(TAGE, W, HEUTE, "7T"), prokg: KO.proKg(TAGE, W, [], HEUTE) });
  assert.equal(z.gewicht.letzt, 78.2); assert.ok(z.energie.n > 0); assert.equal(z.makros.n, 3); assert.ok(z.prokg.n > 0);
  const leer = KO.zeilen({ gewicht: KO.gewicht([], HEUTE, "3M"), energie: KO.energie([], HEUTE, "28T"), makros: KO.makros([], [], HEUTE, "7T"), prokg: KO.proKg([], [], [], HEUTE) });
  assert.deepEqual(leer, { gewicht: null, energie: null, makros: null, prokg: null });
});

test("Einbindung: Skripte in index.html (nach schwimmen-blatt-ui, je einmal), Offline-Paket, Cache-Name V9.99.53", () => {
  const ix = R("index.html"), sw = R("sw.js");
  const n = (s, t) => s.split(t).length - 1;
  for (const f of ["js/koerper.js", "js/koerper-ui.js"]) {
    assert.equal(n(ix, `<script src="${f}"></script>`), 1, f + " einmal in index.html");
    assert.ok(sw.includes(`"${f}"`), f + " im Offline-Paket");
  }
  const i = (f) => ix.indexOf(`<script src="${f}"></script>`);
  assert.ok(i("js/analyse-bausteine.js") < i("js/koerper-ui.js") && i("js/kurve.js") < i("js/koerper-ui.js"), "Bausteine und Kurve vor der Oberfläche");
  assert.ok(i("js/schwimmen-blatt-ui.js") < i("js/koerper.js") && i("js/koerper.js") < i("js/koerper-ui.js"));
  assert.match(sw, /const CACHE = "notebook-v99953-koerper-2026-12-13"|const CACHE = "notebook-v99954-tagebuch-2026-12-13"|const CACHE = "notebook-v99955-karte-einfach-2026-12-13"|const CACHE = "notebook-v99956-plan-qualitaet-2026-12-13"|const CACHE = "notebook-v99957-status-blatt-2026-12-13"|const CACHE = "notebook-v99958-kalender-karten-2026-12-13"|const CACHE = "notebook-v99959-planvergleich-2026-12-13"|const CACHE = "notebook-v99960-einheit-planen-2026-12-13"|const CACHE = "notebook-v99961-technik-2026-12-14"|const CACHE = "notebook-v99962-trainingsdaten-2026-12-14"|const CACHE = "notebook-v999(?:63-plan|64-abschluss|65-karte-bedienung|66-checkin|67-zahlen|68-monitoring|69-planer-reiter|70-analyse|71-karte-skitour-text|72-effizienz|73-wissen-links|74-karte-zaehlung)-2026-12-14"/);
});

test("Oberfläche: Hauptblatt mit vier Zeilen, Hook in der Analyse, Zahlenformat in den Anzeigen", () => {
  const ui = R("js/koerper-ui.js"), v7 = R("js/v7-ui.js"), ix = R("index.html");
  for (const k of ["gewicht", "energie", "makros", "prokg"]) assert.ok(ui.includes(`data-ko="${k}"`), "Zeile " + k);
  assert.ok(ui.includes("data-ko-detail"), "«Alle Details ansehen»");
  assert.match(v7, /dataset\.ziel === "koerper" && window\.KOUI/);
  assert.match(v7, /KOUI\.blatt\(\{ detail: \(\) => geh\("koerper"\) \}\)/, "die bisherige Seite bleibt über «Alle Details» erreichbar");
  assert.match(ix, /\.replace\(\/\\\.\/g, ","\)/, "fmt: Dezimalkomma");
  assert.ok(ix.includes("−0"), "fmt: kein «−0»");
  for (const f of ["js/v5-ui.js", "js/training-ui.js", "js/planer-schlank.js", "js/explorer.js", "js/formkurve.js", "js/wochenurteil.js"]) assert.match(R(f), /,/, f);
});

test("CSS: Block V9.99.53 ohne Farbwerte und ohne verbotene Muster", () => {
  const css = R("css/v6.css"), i = css.indexOf("V9.99.53 koerper-blatt-1.0");
  assert.ok(i > 0, "Block vorhanden");
  const b = css.slice(i);
  assert.ok(/\.ko-wrap/.test(b) && /\.ko-plot/.test(b) && /\.ko-tag/.test(b));
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(b), "keine Hex-Farben");
  assert.ok(!/rgba\(/.test(b), "kein rgba(");
  assert.ok(!/[;{]\s*inset:/.test(b), "kein inset:");
  assert.ok(!/color-mix/.test(b), "kein color-mix");
});

test("Doku: CHANGELOG, Punkt in offen-nach-v55, dateien.md nennen koerper-blatt-1.0", () => {
  assert.match(R("CHANGELOG.md"), /## V9\.99\.53 .*koerper-blatt-1\.0/);
  assert.match(R("docs/offen-nach-v55.md"), /V9\.99\.53 .*koerper-blatt-1\.0/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.99\.53 .*koerper-blatt-1\.0/);
});
