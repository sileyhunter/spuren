/* V9.99.51 – Blatt «Bestleistungen» (bestleistungen-blatt-1.0): Laufen mit Bestzeiten und offizieller Zeit, Rad mit Leistungskurve je System.
   Rechnung rein in js/bestleistungen.js (Node-fähig); Aufbau im Quelltext (js/bestleistungen-ui.js, js/v7-ui.js, index.html, sw.js, css/v6.css);
   Verhalten im Browser: tools/durchklick_bestleistungen.py. Alle Werte hier sind erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const BL = require("../js/bestleistungen.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const ohneKommentare = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

test("Zeit und Eingabe: m:ss, h:mm:ss, Eingabe nur mit Doppelpunkten und gültigen Minuten und Sekunden", () => {
  assert.equal(BL.zeit(84), "1:24");
  assert.equal(BL.zeit(2650), "44:10");
  assert.equal(BL.zeit(5910), "1:38:30");
  assert.equal(BL.zeit(12980), "3:36:20");
  assert.equal(BL.zeit(59.6), "1:00");
  assert.equal(BL.zeit(NaN), "–");
  assert.equal(BL.parseZeit("1:26:54"), 5214);
  assert.equal(BL.parseZeit("43:58"), 2638);
  assert.equal(BL.parseZeit(" 0:43:58 "), 2638);
  for (const schlecht of ["", "90", "1:75:00", "1:30:75", "a:b", "1:2:3:4", null, "0:00", "-5:00", "1.5:00"]) assert.equal(BL.parseZeit(schlecht), null, String(schlecht));
});

test("Datum und Tage", () => {
  assert.equal(BL.datum("2026-07-06"), "6.7.2026");
  assert.equal(BL.datum(""), "");
  assert.equal(BL.datum(null), "");
  assert.equal(BL.tag("2026-03-01", -1), "2026-02-28");
  assert.equal(BL.tag("2026-12-13", -56), "2026-10-18");
  assert.equal(BL.tag("kaputt", 1), null);
});

const B = {
  erstellt: "2026-12-01", quelle: "Aufzeichnungen (erfunden)",
  lauf: [
    { dist: 5000, label: "5 km", s: 1262, date: "2026-10-14", act: "a1", name: "Lauf eins" },
    { dist: 10000, label: "10 km", s: 2650, date: "2026-10-14", act: "a1", name: "Lauf eins" },
    { dist: 21097.5, label: "Halbmarathon", s: 5910, date: "2026-09-14", act: "a2", name: "Lauf zwei" },
    { dist: 42195, label: "Marathon", s: 12980, date: "2025-11-08", act: null, name: "Lauf drei" }],
  lauf_12m: [{ dist: 10000, label: "10 km", s: 2701, date: "2026-10-14" }],
};

test("Laufen: drei Zeilen 10 km, Halbmarathon, Marathon, mit Datum, Lauf und Zeit", () => {
  const L = BL.lauf(B, []);
  assert.deepEqual(L.top.map((z) => z.label), ["10 km", "Halbmarathon", "Marathon"]);
  assert.deepEqual(L.top.map((z) => z.text), ["44:10", "1:38:30", "3:36:20"]);
  assert.equal(L.top[0].act, "a1");
  assert.equal(L.top[2].act, null);
  assert.equal(L.top[0].off, null, "ohne Eintrag keine offizielle Zeit");
  assert.equal(L.erstellt, "2026-12-01");
  assert.equal(L.quelle, "Aufzeichnungen (erfunden)");
});

test("Laufen: alle Distanzen mit der Zeit der letzten 12 Monate, wo es eine gibt", () => {
  const L = BL.lauf(B, []);
  assert.equal(L.alle.length, 4);
  assert.deepEqual(L.distanzen, ["5 km", "10 km", "Halbmarathon", "Marathon"]);
  assert.equal(L.alle.find((z) => z.label === "10 km").y12, "45:01");
  assert.equal(L.alle.find((z) => z.label === "5 km").y12, null);
});

test("Laufen: offizielle Zeit steht daneben und wird nie verrechnet", () => {
  const L = BL.lauf(B, [{ dist: "10 km", s: 2638, anlass: "Testlauf", datum: "2026-10-14" }, { dist: "Marathon", s: "kaputt" }]);
  const z = L.top[0];
  assert.equal(z.text, "44:10", "die Zeit aus der Aufzeichnung bleibt unverändert");
  assert.deepEqual(z.off, { s: 2638, text: "43:58", anlass: "Testlauf", datum: "2026-10-14" });
  assert.equal(L.top[2].off, null, "unbrauchbare Zeile wird ignoriert");
});

test("Laufen: ohne die drei Standarddistanzen die letzten drei; ohne Daten null", () => {
  const kurz = { lauf: [{ dist: 1000, label: "1 km", s: 230 }, { dist: 5000, label: "5 km", s: 1260 }, { dist: 3000, label: "3 km", s: 700 }, { dist: 400, label: "400 m", s: 80 }] };
  assert.deepEqual(BL.lauf(kurz, []).top.map((z) => z.label), ["5 km", "3 km", "400 m"]);
  assert.equal(BL.lauf(null, []), null);
  assert.equal(BL.lauf({ lauf: [] }, []), null);
});

const A = (id, date, indoor, pdc) => ({ id, date, sport: "rad", name: id, indoor, pdc });
const bikeSys = (a) => (a.indoor ? "indoor" : "rennrad");
const acts = [
  A("v1", "2025-06-01", false, { 5: 800, 300: 300, 1200: 250 }),
  A("d1", "2026-02-01", false, { 5: 850, 300: 310, 1200: 260, 3600: 230 }),
  A("d2", "2026-11-20", false, { 5: 820, 300: 330, 1200: 255 }),
  A("r1", "2026-11-25", true, { 5: 900, 300: 340, 1200: 270, 7200: 200 }),
  A("x", "2026-11-26", false, null),
  { id: "k", date: "2026-11-27", sport: "rad", indoor: false, pdc: { 5: "viel", 300: NaN } },
];

test("Rad: Bestwerte je Dauer, Draussen und Rolle nie gemischt", () => {
  const dr = BL.radBest(acts, null, null, "draussen", bikeSys), ro = BL.radBest(acts, null, null, "indoor", bikeSys);
  assert.equal(dr["5"].w, 850); assert.equal(dr["5"].id, "d1");
  assert.equal(dr["300"].w, 330); assert.equal(dr["300"].id, "d2");
  assert.equal(dr["3600"].w, 230);
  assert.equal(dr["7200"], undefined, "der Rolle-Wert zählt draussen nicht");
  assert.equal(ro["5"].w, 900); assert.equal(ro["7200"].w, 200);
  assert.equal(ro["3600"], undefined);
  assert.deepEqual(BL.radBest(acts, "2026-11-22", null, "draussen", bikeSys), {}, "d2 liegt vor dem Zeitraum, x und k haben keine brauchbaren Werte");
  assert.deepEqual(Object.keys(BL.radBest(acts, "2026-11-01", "2026-11-21", "draussen", bikeSys)).sort(), ["1200", "300", "5"]);
});

test("Rad: Zeilen mit 12-Monats-Bestwert, 8-Wochen-Vergleich in Prozent und «keine Fahrt»", () => {
  const r = BL.rad(acts, "2026-12-13", "draussen", bikeSys);
  assert.equal(r.jahr, 2026);
  assert.deepEqual(r.zeilen.map((z) => z.text), ["5 s", "5 min", "20 min", "1 h"]);
  const z5 = r.zeilen[0];
  assert.equal(z5.ref.w, 850);
  assert.equal(z5.w8.w, 820);
  assert.equal(z5.pct, Math.round((100 * 820) / 850));
  const z1h = r.zeilen[3];
  assert.equal(z1h.ref.w, 230);
  assert.equal(z1h.w8, null, "in den letzten 8 Wochen keine so lange Fahrt");
  assert.equal(z1h.pct, null);
  assert.equal(r.vor["5"].w, 800, "Vorjahr getrennt");
  assert.equal(r.dieses["300"].w, 330);
  assert.ok(r.hat);
  const leer = BL.rad(acts, "2026-12-13", "indoor", (a) => "rennrad");
  assert.equal(leer.zeilen.length, 0);
  assert.equal(BL.rad([], "2026-12-13", "draussen", bikeSys).hat, false);
});

test("Rad: 12 Monate zählen ab dem gleichen Tag vor einem Jahr", () => {
  const r = BL.rad([A("alt", "2025-12-12", false, { 300: 400 }), A("neu", "2025-12-14", false, { 300: 350 })], "2026-12-13", "draussen", bikeSys);
  assert.equal(r.zeilen[0].ref.w, 350, "die Fahrt vor mehr als 365 Tagen zählt nicht mehr");
});

test("Kurve: Punkte in Reihenfolge der Dauern, Lage logarithmisch von 0 (5 s) bis 1 (2 h)", () => {
  const p = BL.punkte({ 5: { w: 800 }, 60: { w: 400 }, 7200: { w: 200 }, 99: { w: 1 } });
  assert.deepEqual(p.map((x) => x.dauer), [5, 60, 7200]);
  assert.equal(p[0].f, 0);
  assert.equal(p[2].f, 1);
  assert.ok(p[1].f > 0 && p[1].f < 0.5, "1 min liegt vor der Mitte");
  assert.deepEqual(BL.punkte(null), []);
  for (let i = 1; i < BL.DAUERN.length; i++) assert.ok(BL.lage(+BL.DAUERN[i][0]) > BL.lage(+BL.DAUERN[i - 1][0]));
  assert.ok(BL.ACHSE.every((d) => BL.text(d) !== ""), "jede Achsenmarke hat einen Namen");
});

test("Watt-Achse: höchstens fünf Abschnitte, Maximum knapp über dem höchsten Wert", () => {
  assert.deepEqual(BL.skala(1031), { max: 1250, schritte: [0, 250, 500, 750, 1000, 1250] });
  assert.deepEqual(BL.skala(900), { max: 1000, schritte: [0, 200, 400, 600, 800, 1000] });
  assert.deepEqual(BL.skala(300), { max: 300, schritte: [0, 100, 200, 300] });
  assert.deepEqual(BL.skala(0), { max: 1, schritte: [0, 1] });
  assert.deepEqual(BL.skala(NaN), { max: 1, schritte: [0, 1] });
  for (const m of [37, 120, 480, 777, 1500, 2999, 8000]) { const k = BL.skala(m); assert.ok(k.max >= m && k.schritte.length <= 7, String(m)); }
});

test("offizielle Zeit speichern: gleiche Form wie die bisherige Seite (id pb-<Distanz>, korrigierbar)", () => {
  const e = BL.pbEintrag("10 km", 2638, "  Testlauf ", "2026-10-14", "2026-12-13T10:00:00.000Z");
  assert.deepEqual(e, { id: "pb-10 km", dist: "10 km", s: 2638, anlass: "Testlauf", datum: "2026-10-14", quelle: "von Hand (offizielles Resultat)", erfasst: "2026-12-13T10:00:00.000Z" });
  const o = BL.pbEintrag("Marathon", 12000, "", "", "x");
  assert.equal(o.anlass, null); assert.equal(o.datum, null);
  const alt = R("js/v53-extra.js");
  assert.ok(alt.includes('id: "pb-" + t.d.value, dist: t.d.value, s: sec,'), "die bisherige Karte schreibt dieselbe Form");
});

test("Blatt: Aufbau im Quelltext (Schalter, Unterblätter, Speichern, Alle Details)", () => {
  const s = ohneKommentare(R("js/bestleistungen-ui.js"));
  assert.match(s, /window\.BLUI = window\.BLUI \|\| \{\}/);
  for (const k of ["blatt", "alle", "quelle", "rechnung", "eintragen", "speichern"]) assert.ok(s.includes(`U.${k} = `), k);
  assert.ok(s.includes('data-bl-tab') && s.includes('data-bl-sys'), "Schalter Laufen | Rad und Draussen | Rolle");
  assert.ok(s.includes('UI().Inbox.upsert("pb", BL().pbEintrag('), "Speichern wie bisher in den Eingang");
  assert.ok(s.includes("BL().parseZeit(f.zeit.value)"), "Eingabe wird geprüft");
  assert.ok(s.includes("data-bl-detail") && s.includes("SD.o.detail()"), "«Alle Details ansehen» führt zur bisherigen Karte");
  assert.ok(s.includes("BL().skala(max)"), "eigene Watt-Skala");
  assert.ok(s.includes("KV().pfad(pts, false)"), "Kurve aus dem bestehenden Pfadbau, ohne Chart.js");
  assert.ok(!/Chart\(/.test(s), "kein Chart.js");
});

test("Analyse: Zeile «Bestleistungen» öffnet das Blatt mit der Sportart des Filters, Rückfall auf die bisherige Karte", () => {
  const raw = R("js/v7-ui.js"), s = ohneKommentare(raw);
  assert.match(s, /b\.dataset\.ziel === "leistung#bests-card" && window\.BLUI\) \{ BLUI\.blatt\(\{ sport: FS, detail: \(\) => geh\("leistung", "bests-card"\) \}\); return; \}/);
  assert.ok(s.includes('"Bestzeiten Laufen, Leistungskurve Rad"'));
  assert.ok(s.indexOf('"leistung#bests-card" && window.BLUI') < s.indexOf('const [v, id] = b.dataset.ziel.split("#")'), "vor dem allgemeinen Weiterleiten");
});

test("Einbindung: index.html, Service Worker, CSS nur mit Variablen", () => {
  const ix = R("index.html"), sw = R("sw.js"), css = R("css/v6.css");
  assert.ok(ix.indexOf("js/bestleistungen.js") > 0 && ix.indexOf("js/bestleistungen.js") < ix.indexOf("js/bestleistungen-ui.js"), "Rechnung vor Oberfläche");
  assert.ok(ix.indexOf("js/bestleistungen-ui.js") > ix.indexOf("js/schwimmen-blatt-ui.js"));
  assert.ok(sw.includes('"js/bestleistungen.js"') && sw.includes('"js/bestleistungen-ui.js"'));
  assert.match(sw, /const CACHE = "notebook-v99951-bestleistungen-2026-12-12"|const CACHE = "notebook-v99952-schrift-enduco-2026-12-13"|const CACHE = "notebook-v99953-koerper-2026-12-13"|const CACHE = "notebook-v99954-tagebuch-2026-12-13"|const CACHE = "notebook-v99955-karte-einfach-2026-12-13"|const CACHE = "notebook-v99956-plan-qualitaet-2026-12-13"|const CACHE = "notebook-v99957-status-blatt-2026-12-13"|const CACHE = "notebook-v99958-kalender-karten-2026-12-13"|const CACHE = "notebook-v99959-planvergleich-2026-12-13"|const CACHE = "notebook-v99960-einheit-planen-2026-12-13"|const CACHE = "notebook-v99961-technik-2026-12-14"|const CACHE = "notebook-v99962-trainingsdaten-2026-12-14"|const CACHE = "notebook-v999(?:63-plan|64-abschluss|65-karte-bedienung|66-checkin|67-zahlen|68-monitoring|69-planer-reiter|70-analyse|71-karte-skitour-text|72-effizienz|73-wissen-links|74-karte-zaehlung)-2026-12-14"/);
  const block = css.slice(css.indexOf("/* V9.99.51 bestleistungen-blatt-1.0"));
  assert.ok(block.length > 300);
  assert.ok(!/#[0-9a-fA-F]{3,8}\b|rgb\(|rgba\(|hsl\(/.test(block), "keine festen Farben");
  assert.ok(!/color-mix|inset/.test(block), "kein color-mix, kein inset");
});

test("Dokumentation und Durchklick", () => {
  assert.match(R("CHANGELOG.md"), /## V9\.99\.51 · 13\.12\.2026 · Blatt «Bestleistungen» \(bestleistungen-blatt-1\.0\)/);
  assert.match(R("docs/offen-nach-v55.md"), /\n342\. \*\*V9\.99\.51 Blatt «Bestleistungen»/);
  assert.ok(R("CLAUDE.md").includes("tools/durchklick_bestleistungen.py"), "Durchklick steht in der Liste");
  const dk = R("tools/durchklick_bestleistungen.py");
  assert.ok(dk.includes("Offizielle Zeit") && dk.includes("Draussen") && dk.includes("ERWARTUNG"), "Durchklick prüft Eintragen, Systeme und rechnet unabhängig nach");
});
