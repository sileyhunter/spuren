/* V9.99.49 – Blätter «Rennen» (rennen-liste-1.0) und «Schwimmen» (schwimmen-blatt-1.0).
   Anordnung (js/rennen-blatt.js, js/schwimmen-blatt.js) mit erfundenen Rennen und Tests; gemeinsame Speicherlogik (V55S.itemAus); Aufbau im Quelltext
   (js/rennen-blatt-ui.js, js/schwimmen-blatt-ui.js, js/v7-ui.js, index.html, sw.js, css/v6.css); Verhalten im Browser: tools/durchklick_rennen_blatt.py und tools/durchklick_schwimmen_blatt.py.
   Alle Werte in diesem Test sind erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const FK = require("../js/formkurve.js");
const SW = require("../js/schwimmen.js");
const L = require("../js/v59-logik.js");
const RN = require("../js/rennen.js");
global.window = global.window || {};
window.FK = FK; window.SW = SW; window.V59L = L;
require("../js/v55-schwimmen.js");
const S = window.V55S;
const RB = require("../js/rennen-blatt.js");
const SB = require("../js/schwimmen-blatt.js");

const lauf = { id: "a1", sport: "lauf", typ: "Laufen", name: "Laufen 21 km", date: "2026-10-11", start: "09:10", km: 21.1, hm: 70, dur: 5200, el: 5210, hr: 190, t0: 1000000, zones: [0, 0, 0, 4, 96],
  dr: { x1: 14.6, x2: 14.4, h1: 188, h2: 194, unit: "km/h" }, sp: [0, 1, 2, 3, 4].map((i) => ({ von: i * 300, bis: i * 300 + 300, pace: 245 + i, hr: 180 + 3 * i })) };
const swim = { id: "s1", sport: "schwimm", typ: "Freiwasser", name: "Freiwasser", date: "2026-05-31", km: 1.9, dur: 2400, el: 2400, hr: 150, t0: 2000000 };
const rad = { id: "r1", sport: "rad", typ: "Rennrad", name: "Rennrad", date: "2026-05-31", km: 90, hm: 800, dur: 9000, el: 9000, hr: 160, watt: 250, np: 255, t0: 2000000 + 2400 + 480 };
const run = { id: "l2", sport: "lauf", typ: "Laufen", name: "Laufen", date: "2026-05-31", km: 21, hm: 100, dur: 6000, el: 6000, hr: 175, t0: 2000000 + 2400 + 480 + 9000 + 360 };
const rad2 = { id: "r2", sport: "rad", typ: "Rennrad", name: "Rennrad 2025", date: "2025-08-30", km: 62, hm: 900, dur: 11000, el: 11000, hr: 165, watt: 240, np: 248, t0: 500000 };
const rad3 = { id: "r3", sport: "rad", typ: "Rennrad", name: "Rennrad 2026", date: "2026-08-29", km: 62.5, hm: 910, dur: 10800, el: 10800, hr: 162, watt: 250, np: 256, t0: 900000 };
const PROFIL = { name: "Profil", gueltig_ab: "2026-12-09", skalen: [
  { disziplin: "lauf", metrik: "pace", unit: "s/km", zonen: [{ z: "Z1", von: null, bis: 330 }, { z: "Z2", von: 330, bis: 280 }, { z: "Z3", von: 280, bis: 252 }, { z: "Z4", von: 252, bis: 234 }, { z: "Z5", von: 234, bis: null }] },
  { disziplin: "lauf", metrik: "puls", unit: "bpm", zonen: [{ z: "Z1", von: null, bis: 145 }, { z: "Z2", von: 145, bis: 165 }, { z: "Z3", von: 165, bis: 180 }, { z: "Z4", von: 180, bis: 195 }, { z: "Z5", von: 195, bis: null }] }] };
const ACTS = [lauf, swim, rad, run, rad2, rad3];
const ERG = [
  { id: "hm", name: "Halbmarathon Testdorf", datum: "2026-10-11", sport: "lauf", aktivitaeten: ["a1"], offiziell: { zeit_s: 5233, platz: 83, von: 412, liste: "Rangliste", kat: { name: "M40", platz: 9, von: 60 } } },
  { id: "tri", name: "Triathlon Testsee", datum: "2026-05-31", sport: "triathlon", aktivitaeten: ["s1", "r1", "l2"] },
  { id: "bm25", name: "Bike-Marathon", datum: "2025-08-30", sport: "rad", aktivitaeten: ["r2"], serie: "bm", serie_name: "Bike-Marathon Testtal" },
  { id: "bm26", name: "Bike-Marathon", datum: "2026-08-29", sport: "rad", aktivitaeten: ["r3"], serie: "bm", serie_name: "Bike-Marathon Testtal", notiz: "Regen." },
];
const ALLE = RN.alle({ activities: ACTS, rennen_ergebnisse: ERG }, PROFIL);
const byId = (id) => ALLE.rennen.find((r) => r.id === id);

test("Datum in Worten und nach Jahr gruppiert (neuestes Jahr zuerst)", () => {
  assert.equal(RB.datumLang("2026-10-11"), "11. Oktober 2026");
  assert.equal(RB.datumKurz("2026-05-03"), "3. Mai");
  assert.equal(RB.datumKurz("kaputt"), "");
  const J = RB.jahre(ALLE.rennen);
  assert.deepEqual(J.map((j) => j.jahr), ["2026", "2025"]);
  assert.equal(J[0].rennen.length, 3); assert.equal(J[1].rennen.length, 1);
});

test("Zeit: offizielle Zeit zuerst, sonst die Aufzeichnung (Art steht dabei)", () => {
  const hm = RB.zeit(byId("hm")), tri = RB.zeit(byId("tri"));
  assert.deepEqual([hm.text, hm.art, hm.offiziell], ["1:27:13", "offiziell", true]);
  assert.equal(tri.art, "Aufzeichnung"); assert.equal(tri.offiziell, false);
  assert.equal(tri.s, 2400 + 480 + 9000 + 360 + 6000);
  const z = RB.listenZeile(byId("hm"));
  assert.equal(z.titel, "Halbmarathon Testdorf"); assert.equal(z.rechts, "1:27:13"); assert.equal(z.offiziell, true);
  assert.match(z.sub, /11\. Okt\./); assert.match(z.sub, /Laufen/);
});

test("Rang in Worten, nur wo eingetragen", () => {
  const g = RB.rang(byId("hm"));
  assert.match(g.rang, /^Rang 83 von 412/); assert.match(g.kat, /^M40: Rang 9 von 60/);
  assert.deepEqual(RB.rang(byId("tri")), { rang: "", kat: "" });
});

test("Kennzahlen: nur vorhandene Werte, Rad mit Leistung, Lauf mit Tempo", () => {
  const l = RB.kennzahlen(byId("hm").teile[0]), n = l.map((x) => x.name);
  assert.deepEqual(n.slice(0, 4), ["Zeit", "Distanz", "Höhenmeter", "Ø Tempo"]);
  assert.ok(n.includes("Ø Puls") && !n.includes("Ø Leistung"));
  const r = RB.kennzahlen(byId("bm26").teile[0]).map((x) => x.name);
  assert.ok(r.includes("Ø Leistung") && r.includes("Normalisierte Leistung") && r.includes("Ø Geschwindigkeit"));
  assert.equal(RB.kennzahlen({ sport: "lauf", zeit_s: 600 }).length, 1, "ohne Zahlen nur die Zeit");
});

test("Zonen und Hälften und Abschnitte (nur Laufen, ab drei)", () => {
  const t = byId("hm").teile[0];
  const Z = RB.zonen(t);
  assert.equal(Z.teile.length, 5); assert.equal(Z.teile[4].pct, 96); assert.equal(Z.teile[0].farbe, "--zc-z1");
  assert.match(Z.text, /Z5 96 %/);
  assert.equal(RB.zonen({ sport: "schwimm", zonen_pct: [1, 2, 3] }), null);
  assert.equal(RB.zonen({ sport: "lauf" }), null);
  assert.match(RB.haelften(t), /188 → 194/);
  assert.equal(RB.haelften({ sport: "lauf" }), "");
  const A = RB.abschnitte(t);
  assert.equal(A.zeilen.length, 5); assert.equal(A.zeilen[0].name, "Minute 0–5"); assert.match(A.text, /180 auf 192/);
  assert.equal(RB.abschnitte({ sport: "lauf", splits: [{ von: 0, bis: 300, pace: 250, hr: 150 }] }), null);
  assert.equal(RB.abschnitte({ sport: "rad", splits: [1, 2, 3] }), null);
  assert.equal(RB.hatVerlauf({ sport: "lauf" }), true); assert.equal(RB.hatVerlauf({ sport: "schwimm" }), false);
});

test("Einordnung gegen das Profil in Worten; ohne Lauf keine Einordnung", () => {
  const E = RB.einordnung(byId("hm").einordnung);
  assert.equal(E.zeilen.length, 2); assert.match(E.zeilen[0], /schneller als LT2/); assert.match(E.zeilen[1], /über dem Puls an LT2/);
  assert.match(E.fuss, /gültig ab 9\. Dezember 2026/); assert.match(E.fuss, /nicht gegen die Zonen am Renntag/);
  assert.equal(RB.einordnung(null), null);
  assert.equal(byId("bm26").einordnung, null);
});

test("Triathlon: Teile als Zeilen, Übergänge in der Quelle", () => {
  const T = RB.teilZeilen(byId("tri"));
  assert.deepEqual(T.map((z) => z.titel), ["Schwimmen", "Rad", "Laufen"]);
  assert.equal(T[0].rechts, "40:00"); assert.match(T[1].sub, /90 km/);
  const Q = RB.quelle(byId("tri"), true);
  assert.ok(Q.zeilen.some((z) => z.name === "Übergang T1" && z.wert === "8:00"));
  assert.ok(Q.zeilen.some((z) => z.name === "Übergang T2" && z.wert === "6:00"));
  assert.equal(Q.zeilen.find((z) => z.name === "Aktivitäten").wert, "3");
  assert.equal(Q.lokal, true);
});

test("Quelle: offizielle Zeit, Abweichung der Aufzeichnung, Hinweis, Notiz", () => {
  const Q = RB.quelle(byId("hm"), false);
  assert.equal(Q.zeilen[0].name, "Offizielle Zeit"); assert.equal(Q.zeilen[0].wert, "1:27:13");
  assert.match(Q.zeilen[0].sub, /Rangliste/);
  assert.ok(Q.zeilen.some((z) => z.name === "Platz gesamt" && z.wert === "83 von 412 (Rangliste)"));
  assert.ok(Q.zeilen.some((z) => z.name === "Kategorie"));
  const a = Q.zeilen.find((z) => z.name === "Aufzeichnung"); assert.match(a.sub, /gegen die offizielle Zeit/);
  assert.ok(Q.hinweise.some((h) => /Sekunden bis Minuten/.test(h)));
  assert.equal(RB.quelle(byId("bm26"), false).notiz, "Regen.");
});

test("Reihe: Teilnahmen neueste zuerst, Unterschied zum Rennen davor in Klammern", () => {
  const s = RN.serien(ALLE.rennen);
  assert.equal(s.length, 1); assert.equal(s[0].name, "Bike-Marathon Testtal");
  const Z = RB.serieZeilen(s[0]);
  assert.deepEqual(Z.map((z) => z.id), ["bm26", "bm25"]);
  assert.equal(Z[0].titel, "29. August 2026"); assert.equal(Z[0].art, "Aufzeichnung"); assert.equal(Z[0].rechts, "3:00:00");
  assert.match(Z[0].sub, /62,5 km \(\+0,5\)/); assert.match(Z[0].sub, /Ø Puls 162 \(−3\)/); assert.match(Z[0].sub, /NP 256 W \(\+8\)/);
  assert.doesNotMatch(Z[1].sub, /\(/, "die erste Teilnahme hat keinen Vergleich");
  assert.match(RB.serieInfo(s[0]), /2 Teilnahmen/);
  assert.match(RB.serieHinweis(s[0]), /Unterschied zum vorherigen/); assert.doesNotMatch(RB.serieHinweis(s[0]), /verschieden lang/);
  assert.match(RB.serieHinweis({ strecken_verschieden: true, zeilen: [] }), /verschieden lang/);
});

test("Formular: leer und aus einem vorhandenen Rennen (offizielle Zeit als Text, Reihe)", () => {
  const f = RB.formLeer("2026-12-12");
  assert.equal(f.datum, "2026-12-12"); assert.equal(f.sport, ""); assert.deepEqual(f.aktivitaeten, []);
  const g = RB.formVon(ERG[0]);
  assert.deepEqual([g.name, g.datum, g.sport, g.off_zeit, g.off_platz, g.off_von], ["Halbmarathon Testdorf", "2026-10-11", "lauf", "1:27:13", "83", "412"]);
  assert.deepEqual(g.aktivitaeten, ["a1"]);
  const h = RB.formVon(ERG[3]); assert.deepEqual([h.serie, h.serie_name, h.notiz, h.off_zeit], ["bm", "Bike-Marathon Testtal", "Regen.", ""]);
  const aus = RN.aus(Object.assign({ id: "hm" }, g), ACTS, []);
  assert.ok(aus.eintrag, "das Formular eines vorhandenen Rennens lässt sich wieder speichern");
  assert.equal(aus.eintrag.offiziell.zeit_s, 5233); assert.equal(aus.eintrag.offiziell.platz, 83); assert.equal(aus.eintrag.offiziell.kat.name, "M40", "Kategorie bleibt erhalten");
});

/* ---------------- Schwimmen ---------------- */
const T1 = { id: "t1", datum: "2030-05-06", t400: 480, t200: 230, becken: 50, geschaetzt: true, validiert: false };                      // CSS 125 s
const T2 = { id: "t2", datum: "2030-06-17", t400: 470, t200: 226, becken: 50, validiert: true, quelle: "von Hand gestoppt", wasser: { art: "Hallen-/Freibad", temp_c: 27.5 } };   // CSS 122 s
const T3 = { id: "t3", datum: "2030-07-01", t400: 466, t200: 224, becken: 25, validiert: true };                                         // CSS 121 s

test("CSS-Zeile: Chip nach Art des Eintrags (geschätzt, Vorschau, bestätigt)", () => {
  const c = S.cssAktuell([T1, T2]);
  const z = SB.cssZeile(c);
  assert.deepEqual([z.wert, z.einheit, z.chip.text, z.chip.ton], ["2:02", "/100 m", "Bestätigt", "good"]);
  assert.match(z.sub, /17\. Juni 2030/);
  const g = SB.cssZeile(S.cssAktuell([T1]));
  assert.equal(g.chip.text, "Geschätzt"); assert.match(g.wert, /^≈ 2:05/); assert.match(g.sub, /noch nicht geschwommen/);
  assert.equal(SB.cssZeile(S.cssAktuell([{ id: "v", datum: "2030-01-01", t400: 480, t200: 230, validiert: false }])).chip.text, "Vorschau");
  assert.equal(SB.cssZeile(null), null);
});

test("Tempo-Zonen aus dem CSS wie auf der bisherigen Seite; Balken gleich breit", () => {
  const Z = SB.tempoZonen(125);
  assert.deepEqual(Z.map((z) => z.z), ["Z1", "Z2", "Z3", "Z4", "Z5"]);
  assert.equal(Z[0].text, "langsamer als 2:24"); assert.equal(Z[1].text, "2:11–2:24"); assert.equal(Z[4].text, "schneller als 2:00");
  assert.deepEqual(Z.map((z) => z.farbe), ["--zc-z1", "--zc-z2", "--zc-z3", "--zc-z4", "--zc-z5"]);
  assert.equal(SB.tempoZonen(null), null);
  const B = SB.balken(Z); assert.equal(B.length, 5); assert.ok(B.every((b) => b.pct === 20));
});

test("Pulszonen im Wasser: nur wenn festgelegt, Text wie bisher", () => {
  assert.equal(SB.pulsZonen(null), null); assert.equal(SB.pulsZonen({ zonen: [] }), null);
  const P = SB.pulsZonen({ stand: "2030-01-01", zonen: [{ z: "Z1", von: null, bis: 129 }, { z: "Z2", von: 129, bis: 142 }, { z: "Z5", von: 159, bis: null }] });
  assert.deepEqual(P.zonen.map((z) => z.text), ["unter 129", "129–142", "ab 159"]);
  assert.match(P.hinweis, /ungenau/);
  assert.equal(SB.pulsText({ von: 129, bis: 142 }), S.pulsText({ von: 129, bis: 142 }));
});

test("Test-Einheit: nächster Test und offener Test aus der Vergangenheit", () => {
  const plan = { liste: [{ date: "2030-03-01", note: "Test A", done: false }, { date: "2030-09-01", note: "Test B", done: false }], naechster: { date: "2030-09-01", note: "Test B" } };
  const T = SB.testInfo(plan, "2030-06-01", (d) => d);
  assert.match(T.sub, /2030-09-01 – Test B/); assert.match(T.verpasst, /2030-03-01/);
  assert.match(SB.testInfo({ liste: [], naechster: null }, "2030-01-01").sub, /Kein CSS-Test/);
  assert.equal(SB.testInfo({ liste: [], naechster: null }, "2030-01-01").verpasst, "");
  assert.equal(SB.TEST_SCHRITTE.length, 6);
});

test("Gespeicherte Tests: neueste zuerst, Unterschied nur im gleichen Becken", () => {
  const css = (a, b) => FK.css(a, b);
  const Z = SB.testZeilen([T1, T2, T3], css);
  assert.deepEqual(Z.map((z) => z.id), ["t3", "t2", "t1"]);
  assert.equal(Z[0].titel, "1. Juli 2030"); assert.equal(Z[0].rechts, "2:01"); assert.match(Z[0].sub, /25 m Becken/);
  assert.equal(Z[0].diff, "", "kein vorheriger Test im 25-m-Becken");
  assert.match(Z[1].diff, /^−0:03 \/100 m gegenüber/); assert.equal(Z[1].geschaetzt, false); assert.match(Z[1].sub, /27,5 °C/);
  assert.equal(Z[2].geschaetzt, true); assert.match(Z[2].rechts, /^≈ /);
  assert.deepEqual(SB.testZeilen([], css), []);
});

test("Eingabe: Anfangswerte leer oder aus einem Test; Auswahlfelder als Chips", () => {
  const e = SB.eingabeStart("2030-07-02", null);
  assert.deepEqual([e.datum, e.t400, e.t200, e.becken, e.pause, e.geschaetzt], ["2030-07-02", "", "", "25", "10", false]);
  assert.equal(e.reihenfolge, SB.REIHENFOLGE[0][0]); assert.equal(e.quelle, SB.QUELLE[0][0]);
  const k = SB.eingabeStart("2030-07-02", T2);
  assert.deepEqual([k.datum, k.t400, k.t200, k.becken, k.wtemp, k.quelle], ["2030-06-17", "7:50", "3:46", "50", "27.5", "von Hand gestoppt"]);
  assert.equal(SB.eingabeStart("x", Object.assign({}, T2, { becken: null })).becken, "frei");
  assert.equal(SB.eingabeStart("x", T1).geschaetzt, true);
  assert.deepEqual(SB.BECKEN.map((b) => b[0]), ["25", "50", "frei"]);
});

test("Technikübungen: Filter wie im Katalog, Zeile mit Hilfsmitteln und Schwerpunkt", () => {
  const alle = SB.uebungen({});
  assert.equal(alle.length, SW.UEBUNGEN.length);
  const ohne = SB.uebungen({ hilfsmittel: "ohne" });
  assert.ok(ohne.length > 0 && ohne.every((u) => !u.h.noetig.length));
  const brett = SB.uebungen({ hilfsmittel: "brett" });
  assert.ok(brett.every((u) => u.h.noetig.includes("brett") || u.h.frei.includes("brett")));
  const z = SB.uebungZeile(alle[0]);
  assert.equal(z.id, alle[0].id); assert.ok(z.sub.length > 0);
  assert.deepEqual(SB.HILFSMITTEL_FILTER.map((x) => x[0]), ["", "ohne", "brett", "pullbuoy", "flossen", "paddles"]);
});

test("Speichern: itemAus baut denselben Eintrag wie bisher (Becken, Wasser, Protokoll, Schätzung, Korrektur)", () => {
  const w = { datum: "2030-07-02", becken: "50", reihenfolge: SB.REIHENFOLGE[0][0], pause: "8", wtemp: "26", einschwimmen: " 10 min ", geschaetzt: false, quelle: "von Hand gestoppt", notiz: " Bahn geteilt " };
  const css = S.pruefe(S.parseZeit("7:50"), S.parseZeit("3:46")).css;
  const i = S.itemAus(w, {}, 470, 226, css);
  assert.match(i.id, /^css-2030-07-02-/); assert.equal(i.css_s, 122);
  assert.equal(i.becken, 50); assert.deepEqual(i.wasser, { art: "Hallen-/Freibad", temp_c: 26 });
  assert.deepEqual(i.protokoll, { reihenfolge: SB.REIHENFOLGE[0][0], pause_min: 8, einschwimmen: "10 min" });
  assert.equal(i.quelle, "von Hand gestoppt"); assert.equal(i.notiz, "Bahn geteilt"); assert.equal(i.validiert, true); assert.equal(i.geschaetzt, undefined);
  assert.equal(i.v, S.VERSION); assert.equal(i.korrigiert, undefined);
  const fw = S.itemAus(Object.assign({}, w, { becken: "frei", wtemp: "", pause: "", einschwimmen: "", notiz: "", geschaetzt: true }), {}, 470, 226, css);
  assert.equal(fw.becken, null); assert.deepEqual(fw.wasser, { art: "Freiwasser", temp_c: null });
  assert.equal(fw.protokoll.pause_min, null); assert.equal(fw.protokoll.einschwimmen, null); assert.equal(fw.notiz, null);
  assert.equal(fw.quelle, "Schätzung"); assert.equal(fw.validiert, false); assert.equal(fw.geschaetzt, true);
  const k = S.itemAus(w, { id: "alt-1", erfasst: "2030-07-01T10:00:00.000Z" }, 470, 226, css);
  assert.equal(k.id, "alt-1"); assert.equal(k.erfasst, "2030-07-01T10:00:00.000Z"); assert.ok(k.korrigiert);
  assert.equal(S.tests === undefined, false);
});

/* ---------------- Aufbau im Quelltext ---------------- */
test("sw.js: Cache-Name V9.99.49 und die vier neuen Dateien im Shell", () => {
  const s = R("sw.js");
  assert.match(s, /const CACHE = "notebook-v99949-rennen-schwimmen-2026-12-12"|const CACHE = "notebook-v99950-laktat-karte-2026-12-12"|const CACHE = "notebook-v99951-bestleistungen-2026-12-12"|const CACHE = "notebook-v99952-schrift-enduco-2026-12-13"|const CACHE = "notebook-v99953-koerper-2026-12-13"|const CACHE = "notebook-v99954-tagebuch-2026-12-13"|const CACHE = "notebook-v99955-karte-einfach-2026-12-13"|const CACHE = "notebook-v99956-plan-qualitaet-2026-12-13"|const CACHE = "notebook-v99957-status-blatt-2026-12-13"|const CACHE = "notebook-v99958-kalender-karten-2026-12-13"|const CACHE = "notebook-v99959-planvergleich-2026-12-13"|const CACHE = "notebook-v99960-einheit-planen-2026-12-13"|const CACHE = "notebook-v99961-technik-2026-12-14"|const CACHE = "notebook-v99962-trainingsdaten-2026-12-14"|const CACHE = "notebook-v999(?:63-plan|64-abschluss|65-karte-bedienung|66-checkin|67-zahlen|68-monitoring|69-planer-reiter|70-analyse|71-karte-skitour-text|72-effizienz|73-wissen-links|74-karte-zaehlung)-2026-12-14"/);
  for (const f of ["rennen-blatt", "rennen-blatt-ui", "schwimmen-blatt", "schwimmen-blatt-ui"]) assert.ok(s.includes(`"js/${f}.js"`), f);
});

test("index.html: Scripts in der richtigen Reihenfolge (Anordnung vor Oberfläche, nach den bisherigen Modulen)", () => {
  const h = R("index.html");
  const pos = (f) => h.indexOf(`<script src="js/${f}.js"></script>`);
  for (const f of ["rennen-blatt", "rennen-blatt-ui", "schwimmen-blatt", "schwimmen-blatt-ui"]) assert.ok(pos(f) > 0, f);
  assert.ok(pos("rennen-blatt") < pos("rennen-blatt-ui") && pos("schwimmen-blatt") < pos("schwimmen-blatt-ui"));
  assert.ok(pos("rennen-ui") < pos("rennen-blatt-ui") && pos("schwimmen-ui") < pos("schwimmen-blatt-ui") && pos("v55-schwimmen") < pos("schwimmen-blatt-ui"));
  assert.ok(pos("analyse-bausteine") < pos("rennen-blatt"));
});

test("v7-ui.js: «Rennen» und «Schwimmen» in der Analyse öffnen die Blätter; die bisherigen Seiten über «Alle Details ansehen»", () => {
  const s = R("js/v7-ui.js");
  assert.match(s, /ziel === "rennen" && window\.RBUI\) \{ RBUI\.blatt\(\{ detail: \(\) => geh\("rennen"\) \}\)/);
  assert.match(s, /ziel === "schwimmen" && window\.SBUI\) \{ SBUI\.blatt\(\{ detail: \(\) => geh\("schwimmen"\) \}\)/);
  assert.ok(s.includes('["rennen", "flagge", "Rennen"') && s.includes('["schwimmen", "schwimm", "Schwimmen"'));
  assert.match(R("js/rennen-blatt-ui.js"), /Alle Details ansehen/); assert.match(R("js/schwimmen-blatt-ui.js"), /Alle Details ansehen/);
});

test("Oberfläche: gleiche Speicherfunktionen wie die bisherigen Seiten, keine neue Rechnung, keine festen Farben", () => {
  const r = R("js/rennen-blatt-ui.js"), s = R("js/schwimmen-blatt-ui.js");
  assert.match(r, /RNUI\(\)\.sichern\(/); assert.match(r, /RNUI\(\)\.entfernen\(/); assert.match(r, /RN\(\)\.alle\(/);
  assert.match(s, /V55S\(\)\.itemAus\(/); assert.match(s, /V55S\(\)\.sichern\(/); assert.match(s, /V55S\(\)\.pruefe\(/);
  assert.doesNotMatch(r + s, /localStorage\.setItem\("(?!sf\.sw\.f)/, "kein eigener Speicher ausser den Filtern der Übungen");
  for (const f of ["js/rennen-blatt.js", "js/rennen-blatt-ui.js", "js/schwimmen-blatt.js", "js/schwimmen-blatt-ui.js"]) assert.doesNotMatch(R(f), /#[0-9a-fA-F]{3,6}\b|rgba?\(/, f);
  assert.match(R("js/rennen-ui.js"), /U\.sichern = async function/); assert.match(R("js/rennen-ui.js"), /U\.entfernen = async function/);
});

test("css/v6.css: Block V9.99.49 nur mit Variablen (kein color-mix, kein inset, keine festen Farben)", () => {
  const c = R("css/v6.css"), i = c.indexOf("/* V9.99.49 rennen-liste-1.0");
  assert.ok(i > 0); const b = c.slice(i);
  for (const k of [".rb-kopf", ".rb-zeit", ".sb-kopf", ".sb-css", ".sb-zeitfeld", ".sb-chip"]) assert.ok(b.includes(k), k);
  assert.doesNotMatch(b, /color-mix|inset|#[0-9a-fA-F]{3,6}\b|rgba?\(/);
});
