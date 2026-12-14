/* V9.99.48 – Workout-Historie: Karte mit 4-Wochen-Raster in der Analyse und Blatt «Workout-Verlauf» (workout-historie-1.0).
   Rechnung (js/historie.js) mit erfundenen Einheiten; Aufbau im Quelltext (js/historie-ui.js, js/v7-ui.js, index.html, sw.js, css/v6.css); Verhalten im Browser: tools/durchklick_historie.py.
   Alle Werte in diesem Test sind erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const HI = require("../js/historie.js");

const ACTS = [
  { id: "a", sport: "rad", date: "2026-12-12", start: "09:58", name: "Rolle", tss: 58.4, zones: [0, 3609, 2164, 0, 0] },
  { id: "b", sport: "schwimm", date: "2026-12-11", start: "06:27", name: "Technik", tss: 58, zones: [95, 3710, 0, 0, 0] },
  { id: "c", sport: "lauf", date: "2026-12-11", start: "17:00", name: "Tempo", tss: 80, zones: [0, 600, 900, 1200, 200] },
  { id: "d", sport: "rad", date: "2026-11-02", start: "08:00", name: "Alt", tss: 30 },
  { id: "e", sport: "kraft", date: "2026-12-10", name: "Kraft", tss: 20, zones: [3000, 0, 0, 0, 0] },
];

test("sw.js: Cache-Name V9.99.48 und neue Dateien im Shell", () => {
  const s = R("sw.js");
  assert.match(s, /const CACHE = "notebook-v99948-historie-2026-12-12"|const CACHE = "notebook-v99949-rennen-schwimmen-2026-12-12"|const CACHE = "notebook-v99950-laktat-karte-2026-12-12"|const CACHE = "notebook-v99951-bestleistungen-2026-12-12"|const CACHE = "notebook-v99952-schrift-enduco-2026-12-13"|const CACHE = "notebook-v99953-koerper-2026-12-13"|const CACHE = "notebook-v99954-tagebuch-2026-12-13"|const CACHE = "notebook-v99955-karte-einfach-2026-12-13"|const CACHE = "notebook-v99956-plan-qualitaet-2026-12-13"|const CACHE = "notebook-v99957-status-blatt-2026-12-13"|const CACHE = "notebook-v99958-kalender-karten-2026-12-13"|const CACHE = "notebook-v99959-planvergleich-2026-12-13"|const CACHE = "notebook-v99960-einheit-planen-2026-12-13"|const CACHE = "notebook-v99961-technik-2026-12-14"|const CACHE = "notebook-v99962-trainingsdaten-2026-12-14"|const CACHE = "notebook-v999(?:63-plan|64-abschluss|65-karte-bedienung|66-checkin|67-zahlen|68-monitoring|69-planer-reiter|70-analyse|71-karte-skitour-text|72-effizienz|73-wissen-links|74-karte-zaehlung)-2026-12-14"/);
  assert.ok(s.includes('"js/historie.js"') && s.includes('"js/historie-ui.js"'));
});

test("Intensität einer Einheit nur aus den Zonenzeiten (hart ab 10 % Zone 4–5, mittel ab 25 % Zone 3–5, sonst locker, ohne Zonen null)", () => {
  assert.equal(HI.klasse({ zones: [0, 3609, 2164, 0, 0] }), "mittel");
  assert.equal(HI.klasse({ zones: [95, 3710, 0, 0, 0] }), "locker");
  assert.equal(HI.klasse({ zones: [0, 600, 900, 1200, 200] }), "hart");
  assert.equal(HI.klasse({ zones: [0, 0, 0, 0, 0] }), null);
  assert.equal(HI.klasse({}), null);
  assert.equal(HI.klasse(null), null);
});

test("Punkte eines Tages: höchstens zwei, härteste zuerst", () => {
  assert.deepEqual(HI.punkte(["locker", "hart"]), ["hart", "locker"]);
  assert.deepEqual(HI.punkte(["locker", "mittel", "hart"]), ["hart", "mittel"]);
  assert.deepEqual(HI.punkte(["mittel", "mittel"]), ["mittel"]);
  assert.deepEqual(HI.punkte([]), []);
});

test("Raster: vier Wochen Montag–Sonntag, die letzte ist die Woche von heute, heute und Zukunft markiert", () => {
  const r = HI.raster(ACTS, "2026-12-12", 4, "");
  assert.equal(r.wochen.length, 4);
  assert.equal(r.von, "2026-11-16");                       // Montag drei Wochen vor der laufenden Woche
  assert.equal(r.wochen[3].von, "2026-12-07");
  assert.ok(r.wochen.every((w) => w.tage.length === 7));
  const heute = r.wochen[3].tage[5], morgen = r.wochen[3].tage[6];
  assert.equal(heute.date, "2026-12-12"); assert.ok(heute.heute && !heute.zukunft);
  assert.equal(morgen.date, "2026-12-13"); assert.ok(morgen.zukunft && !morgen.heute);
  assert.equal(r.n, 4, "vier Einheiten im Fenster, die vom 2.11. zählt nicht");
  assert.equal(r.tage, 3);
  const fr = r.wochen[3].tage[4];
  assert.deepEqual(fr.sporten, ["schwimm", "lauf"]);
  assert.deepEqual(fr.punkte, ["hart", "locker"]);
});

test("Raster: Sportfilter, Einheiten ohne Zonen ergeben keinen Punkt, nichts in der Zukunft", () => {
  const rad = HI.raster(ACTS, "2026-12-12", 4, "rad");
  assert.equal(rad.n, 1);
  const spaeter = HI.raster(ACTS.concat([{ id: "z", sport: "rad", date: "2026-12-14", tss: 10, zones: [1, 0, 0, 0, 0] }]), "2026-12-12", 4, "");
  assert.equal(spaeter.n, 4, "ein Eintrag nach heute zählt nicht");
  const ohne = HI.raster([{ id: "x", sport: "lauf", date: "2026-12-12", tss: 5 }], "2026-12-12", 1, "");
  assert.deepEqual(ohne.wochen[0].tage[5].punkte, []);
  assert.deepEqual(ohne.wochen[0].tage[5].sporten, ["lauf"]);
});

test("Verlauf: Gruppen nach Woche (KW) oder Monat, neueste zuerst, Summen aus den Einheiten", () => {
  const w = HI.verlauf(ACTS, "2026-12-12", "W", 12, "", () => 1.5);
  assert.deepEqual(w.map((g) => g.titel), ["KW 50", "KW 45"]);
  assert.equal(w[0].von, "2026-12-07"); assert.equal(w[0].bis, "2026-12-13");
  assert.equal(w[0].n, 4); assert.equal(w[0].stunden, 6); assert.equal(w[0].tl, 58 + 58 + 80 + 20);
  assert.deepEqual(w[0].acts.map((a) => a.id), ["a", "c", "b", "e"], "neueste zuerst, am selben Tag die spätere Startzeit zuerst");
  const m = HI.verlauf(ACTS, "2026-12-12", "M", 12, "", () => 1);
  assert.deepEqual(m.map((g) => g.titel), ["Dezember 2026", "November 2026"]);
  assert.equal(m[0].von, "2026-12-01"); assert.equal(m[0].bis, "2026-12-31"); assert.equal(m[1].bis, "2026-11-30");
  assert.equal(HI.verlauf(ACTS, "2026-12-12", "W", 1, "", () => 1).length, 1, "höchstens n Gruppen");
  assert.equal(HI.verlauf(ACTS, "2026-12-12", "W", 12, "schwimm", () => 1)[0].n, 1);
});

test("Kalenderwoche wie die ISO-Zählung (Jahreswechsel)", () => {
  assert.equal(HI.kw("2026-12-12"), 50);
  assert.equal(HI.kw("2027-01-03"), 53);
  assert.equal(HI.kw("2027-01-04"), 1);
  assert.equal(HI.kw("2026-01-01"), 1);
});

test("Karte in der Analyse hinter dem Planvergleich, Klick öffnet das Blatt, «Aktivitäten» bleibt", () => {
  const v = R("js/v7-ui.js"), i = v.indexOf('karte("planvergleich"'), j = v.indexOf('karte("historie"'), k = v.indexOf("const weitere = ");
  assert.ok(i > 0 && j > i && k > j, "Reihenfolge Planvergleich, Historie, Weitere Analysen");
  assert.ok(v.includes('b.dataset.ziel === "historie" && window.HIUI'));
  assert.ok(v.includes('HIUI.blatt({ sport: FS, detail: () => geh("tagebuch") })'));
  assert.ok(v.includes('["tagebuch", "ablauf", "Aktivitäten"'));
  const x = R("index.html");
  assert.ok(x.indexOf("js/historie.js") > 0 && x.indexOf("js/historie-ui.js") > x.indexOf("js/historie.js"));
});

test("Oberfläche: Raster, Wochentage, Legende, Blatt mit Segment und Gruppen; Farben nur über Variablen", () => {
  const u = R("js/historie-ui.js");
  for (const t of ["hi-raster", "hi-kopf", "hi-woche", "hi-tag", "hi-legende", "Workout-Verlauf", "AB().seg", "data-hi-m", "data-hi-alle", "Alle Aktivitäten", "role=\"img\"", "--zc-z2", "--zc-z3", "--zc-z5", "var(--sp-"]) assert.ok(u.includes(t), t);
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(u.replace(/&#\d+;/g, "")), "keine festen Farben in der Oberfläche");
  const c = R("css/v6.css"), a = c.indexOf("V9.99.48 workout-historie-1.0"), z = c.slice(a);
  assert.ok(a > 0);
  for (const t of [".hi-raster", ".hi-tag", ".hi-tag.heute", ".hi-pk", ".hi-gruppe", ".hi-zeile", ".hi-legende"]) assert.ok(z.includes(t), t);
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(z) && !/\binset\s*:/.test(z) && !/color-mix/.test(z) && !/\.sub\b/.test(z));
  assert.ok(/\.hi-tag\.heute \{ outline: 2px solid var\(--bad\)/.test(z), "heute rot (Variable)");
});

test("Dokumentation: CHANGELOG, offene Punkte, Bedienung, Dateien", () => {
  assert.ok(R("CHANGELOG.md").includes("V9.99.48"));
  assert.ok(/\n339\. \*\*V9\.99\.48/.test(R("docs/offen-nach-v55.md")));
  assert.ok(R("docs/anleitung/bedienung-design.md").includes("V9.99.48"));
  const d = R("docs/anleitung/dateien.md");
  assert.ok(d.includes("V9.99.48") && d.includes("js/historie.js") && d.includes("test_v99948.cjs") && d.includes("durchklick_historie.py"));
});
