/* V9.99.142 zeit-nutzen-1.0, lauf-halten-1.0, langlauf-lauf-1.0 (Silas 22.12.2026: «die Wochenplanung soll sich nicht zu sehr an die Verteilung 20/30/50 richten. Wenn sie sieht, dass an einem Tag Zeit vorhanden ist, soll sie
   die auch nutzen … das Ziel ist ja, auf Stunden zu kommen … die letzten Wochen bin ich ca. 35–45 km gelaufen und das würde ich gerne weiter beibehalten … Langlauf und Trailrun würde ich zu Laufen zählen, Skitouren und Wandern
   eher Radfahren» – «an Tagen mit viel Zeit müssen längere Sachen drin, damit die restlichen Tage ein wenig entlastet werden»). Alles erfunden. */
"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), vm = require("node:vm"), path = require("node:path");
const V64 = require("../js/v64.js"), V66 = require("../js/v66.js"), V77 = require("../js/v77.js"), R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const MO = "2027-02-08", D = (i) => V64.addDays(MO, i), EH = (id, dauer) => V66.einheit({ vorlage: id, dauer, quelle: "vorschlag" }, { phase: "Aufbau", css_s: 120 });
const W = (L) => L.map((x, i) => ({ date: D(i), ruhetag: !x.length, einheiten: x.map(([a, b]) => EH(a, b)) })), min = (T, sp) => T.reduce((n, t) => n + t.einheiten.reduce((m, e) => m + (!sp || e.sport === sp ? e.dauer : 0), 0), 0);

/* ---------------- langlauf-lauf-1.0 ---------------- */
const w0 = () => ({ stunden: 11, tage: W([[], [["lauf_vo2_5x3", 50]], [["rad_locker", 85]], [["rad_vo2_4x5", 60]], [["lauf_locker", 60]], [["rad_lang", 180]], [["lauf_lang", 95]]]) });
const mit = (art, m, i, x, zone) => V77.einplanen(w0(), new Map([[D(i), Object.assign(V77.eintrag(D(i), { art, min: m, zone: zone || "z2" }, "2027-02-07T08:00:00.000Z"), x || {})]]), { ctxE: {} });
const ids = (w) => w.tage.flatMap((t) => t.einheiten).filter((e) => e.art !== "draussen").map((e) => e.id + e.dauer);
test("Langlauf zählt zum Laufen: er ersetzt den lockeren Lauf, was länger dauert, lockere Rad-Zeit; der lange und der schnelle Lauf und die lange Ausfahrt bleiben; die Woche wird nicht länger", () => {
  for (const m of [60, 90, 120]) { const w = mit("langlauf", m, 5), L = ids(w); assert.ok(!L.some((x) => x.startsWith("lauf_locker")), `${m}: ${L}`); assert.ok(L.includes("lauf_lang95") && L.includes("lauf_vo2_5x350") && L.includes("rad_lang180"), `${m}: ${L}`); assert.ok(Math.abs(min(w.tage) - min(w0().tage)) <= 30, `${m}: ${min(w.tage)}`); }
  assert.match(mit("langlauf", 90, 5).hinweise.join(" "), /Laufen/); assert.ok(ids(mit("langlauf", 240, 5)).some((x) => x.startsWith("lauf_lang")), "auch bei 4 h bleibt der lange Lauf");
});
test("Es bleiben immer mindestens zwei echte Läufe: mit nur zwei Läufen in der Woche ersetzt Langlauf Rad-Zeit", () => {
  const w = { stunden: 8, tage: W([[], [["lauf_locker", 45]], [["rad_locker", 85]], [["rad_vo2_4x5", 60]], [], [["rad_lang", 180]], [["lauf_lang", 95]]]) }, x = V77.einplanen(w, new Map([[D(4), V77.eintrag(D(4), { art: "langlauf", min: 90, zone: "z2" }, "2027-02-07T08:00:00.000Z")]]), { ctxE: {} });
  assert.equal(x.tage.flatMap((t) => t.einheiten).filter((e) => e.sport === "lauf").length, 2);
});
test("Harter Langlauf steht für den harten Lauf; Skitour und Wandern bleiben beim Rad, Traillauf beim Laufen", () => {
  assert.ok(!ids(mit("langlauf", 90, 2, null, "z5")).includes("lauf_vo2_5x350")); assert.ok(ids(mit("langlauf", 90, 2, null, "z5")).includes("rad_vo2_4x560"));
  for (const a of ["skitour", "wandern"]) { const L = ids(mit(a, 180, 5)); assert.equal(L.filter((x) => x.startsWith("lauf")).length, 3, `${a}: ${L}`); assert.ok(!L.includes("rad_lang180")); }
  const t = ids(mit("trail", 60, 5)); assert.equal(t.filter((x) => x.startsWith("rad")).length, 3); assert.equal(V77.ARTEN.trail.ersetzt, "lauf"); assert.equal(V77.ARTEN.langlauf.ersetzt, "lauf"); assert.equal(V77.ARTEN.skitour.ersetzt, "rad");
});

/* ---------------- lauf-halten-1.0 ---------------- */
const laeufe = (km) => km.flatMap((x, k) => { const mo = V64.addDays(MO, -7 * (km.length - k)); return x > 0 ? [[1, 0.3], [4, 0.25], [6, 0.45]].map(([d, f]) => ({ date: V64.addDays(mo, d), km: x * f, min: x * f * 5.8 })) : []; });
test("Laufkilometer halten: Mittel der stärkeren Hälfte der letzten zehn Wochen, etwas darunter; einzelne schwache Wochen drücken das Ziel nicht; nach mehreren schwachen Wochen steigt es sanft", () => {
  const a = V64.laufHalten(laeufe([40, 38, 42, 40, 41, 39, 40, 42, 38, 40]), MO); assert.ok(a.km >= 36 && a.km <= 40, String(a.km)); assert.equal(Math.round(a.ueblich), 41);
  const b = V64.laufHalten(laeufe([40, 38, 42, 40, 41, 39, 40, 42, 40, 5]), MO); assert.ok(b.km >= 36, "eine schwache Woche: " + b.km);
  const c = V64.laufHalten(laeufe([40, 38, 42, 40, 41, 39, 10, 10, 12, 12]), MO); assert.ok(c.km <= 15 && c.km >= 12, "vier schwache Wochen: höchstens 30 % über ihrem Mittel: " + c.km);
  const d = V64.laufHalten(laeufe([40, 38, 42, 40, 41, 39, 10, 10, 12, 12]), V64.addDays(MO, 14), V64.addDays(MO, 0)); assert.ok(d.km > c.km && d.km <= c.km * 1.25, "zwei Wochen voraus etwas mehr: " + d.km);
  assert.equal(V64.laufHalten(laeufe([20, 0, 0, 0, 0, 0, 0, 0, 0, 0]), MO), null, "zu wenig Wochen"); assert.equal(V64.laufHalten([], MO), null); assert.equal(V64.laufHalten(null, MO), null);
});
const SK = { lauf_pace: [{ z: "Z1", von: 420, bis: 380 }, { z: "Z2", von: 380, bis: 320 }, { z: "Z3", von: 320, bis: 290 }, { z: "Z4", von: 290, bis: 270 }, { z: "Z5", von: 270, bis: 240 }] };
const wo = (x) => V64.woche(Object.assign({ woche: MO, phase: "Aufbau", stunden: 11, modell: "polarisiert", css_s: 120, skalen: SK, heute: MO, laeufe: laeufe([40, 40, 40, 40, 40, 40, 40, 40, 40, 40]) }, x || {}));
const km = (w) => w.tage.flatMap((t) => t.einheiten).reduce((n, e) => n + (V64.kmSchaetzung(e, SK) || 0), 0);
test("Woche mit Laufziel: mehr Laufkilometer, die Minuten kommen vom Rad, die Wochenzeit bleibt; Obergrenze je Lauf und Anteil bleiben; ohne Ziel, in Erholung und Taper wie bisher", () => {
  const a = wo(), b = wo({ laufKm: 40 }); assert.ok(km(a) < 36, "Ausgangslage " + km(a).toFixed(1)); assert.ok(km(b) >= Math.min(38, km(a) + 3), `${km(a).toFixed(1)} → ${km(b).toFixed(1)}`);
  assert.ok(Math.abs(min(b.tage) - min(a.tage)) <= 15, `${min(a.tage)} → ${min(b.tage)}`); assert.ok(min(b.tage, "rad") < min(a.tage, "rad")); assert.equal(min(b.tage, "schwimm"), min(a.tage, "schwimm")); assert.ok(min(b.tage, "lauf") <= 0.42 * min(b.tage));
  assert.match(b.hinweise.join(" "), /lauf-halten-1\.0/); assert.equal(km(wo({ laufKm: 20 })).toFixed(2), km(a).toFixed(2), "ist das Ziel schon erreicht, ändert sich nichts");
  for (const x of [{ erholung: true }, { phase: "Taper" }]) assert.equal(JSON.stringify(ids(wo(Object.assign({ laufKm: 45 }, x)))), JSON.stringify(ids(wo(x))));
});

/* ---------------- zeit-nutzen-1.0 ---------------- */
const Z = (o) => Object.assign({ tl: (e) => e.dauer, tlMax: 2000, zielMin: 600, minuten: { schwimm: 120, rad: 300, lauf: 180 }, o: { phase: "Aufbau" } }, o || {}), vz = (L) => (d) => { const i = [0, 1, 2, 3, 4, 5, 6].find((k) => D(k) === d); return { min: L[i], sport: null, quelle: "tag" }; };
test("Fehlen der Woche Stunden, nutzt sie freie Zeit auch gegen die Verteilung: lockere Einheit an einem leeren Tag, ein freier Tag bleibt, nie über der Zeit, nie drei Einheiten", () => {
  const T = () => W([[], [["lauf_vo2_5x3", 50]], [], [["rad_vo2_4x5", 60]], [["rad_z1", 90]], [["rad_lang", 150]], []]), K = [90, 60, 120, 60, 90, 150, 60], r = V66.zeitZiel(T(), vz(K), Z());
  assert.ok(min(r.tage) >= min(T()) + 60, `${min(T())} → ${min(r.tage)}`); assert.ok(r.tage.some((t) => !t.einheiten.length), "ein freier Tag bleibt"); r.tage.forEach((t, i) => { assert.ok(t.einheiten.reduce((n, e) => n + e.dauer, 0) <= K[i]); assert.ok(t.einheiten.length <= 2); });
  assert.ok(r.protokoll.zusatz.length >= 1); assert.ok(r.tage.flatMap((t) => t.einheiten).filter((e) => e.zusatz).every((e) => e.art === "locker"));
  const nah = V66.zeitZiel(T(), vz(K), Z({ zielMin: 380 })); assert.equal(nah.protokoll.zusatz.length, 0, "fehlt weniger als 1 h, bleiben freie Tage frei");
  const voll = V66.zeitZiel(T(), vz([0, 60, 0, 60, 90, 150, 60]), Z()); assert.equal(voll.tage[6].einheiten.length + voll.tage[0].einheiten.length + voll.tage[2].einheiten.length > 0, true); assert.equal(voll.tage[0].einheiten.length, 0, "0 min heisst frei");
});
test("Die Verteilung ist ein Richtwert: eine Sportart, die ihren Anteil schon hat, darf den Tag trotzdem füllen; Laufen höchstens 10 % über dem Vorschlag; die Lastgrenze gilt weiter", () => {
  const T = () => W([[], [["lauf_vo2_5x3", 50]], [["lauf_locker", 60]], [["rad_vo2_4x5", 60]], [], [["rad_lang", 180]], [["lauf_lang", 90]]]), K = [0, 50, 180, 60, 0, 180, 90], r = V66.zeitZiel(T(), vz(K), Z({ minuten: { schwimm: 60, rad: 200, lauf: 200 }, zielMin: 560 }));
  assert.ok(r.tage[2].einheiten.length === 2 && r.tage[2].einheiten[1].zusatz, JSON.stringify(r.tage[2].einheiten.map((e) => e.id + e.dauer))); assert.ok(min(r.tage, "lauf") <= 220);
  assert.equal(V66.zeitZiel(T(), vz(K), Z({ tlMax: 440 })).geaendert, false);
});
test("Tag mit viel Zeit: lockere Rad-Minuten knapper Tage wandern in seine Ausfahrt; gleiche Wochenzeit, höchstens ein Viertel länger, wer abgibt, behält 45 min; Laufen, Schwimmen, Hartes und Eigenes bleiben", () => {
  const T = () => W([[], [["lauf_vo2_5x3", 50]], [["rad_z1", 90]], [["rad_vo2_4x5", 60]], [["lauf_locker", 60]], [["rad_lang", 180]], [["lauf_lang", 90]]]), K = [0, 60, 90, 60, 60, 300, 90], voll = Z({ zielMin: 515 }), r = V66.zeitZiel(T(), vz(K), voll), d = (x, i) => x.tage[i].einheiten.map((e) => e.dauer).join("+");
  assert.equal(min(r.tage), min(T())); assert.equal(d(r, 5), "225"); assert.equal(d(r, 2), "45"); assert.equal(r.protokoll.entlastet.length, 1); assert.match(V66.zielText("entlastet", r.protokoll.entlastet[0]), /Samstag: «Lange Ausfahrt» 3h 45m, weil der Tag viel Zeit hat; dafür Mittwoch/);
  for (const i of [1, 3, 4, 6]) assert.equal(d(r, i), d({ tage: T() }, i)); const eng = V66.zeitZiel(T(), vz([0, 60, 90, 60, 60, 190, 90]), voll); assert.equal(d(eng, 5), "180", "ohne freie Zeit bleibt alles");
  assert.equal(d(V66.zeitZiel(T(), vz(K), Object.assign({}, voll, { aus: "Erholungswoche" })), 5), "180"); assert.equal(d(V66.zeitZiel(T(), vz(K), Object.assign({}, voll, { langMax: 210 })), 5), "210");
  const fest = T(); fest[2].fest = true; assert.equal(d(V66.zeitZiel(fest, vz(K), voll), 2), "90"); const eigen = T(); eigen[2].einheiten[0].quelle = "eigen"; assert.equal(d(V66.zeitZiel(eigen, vz(K), voll), 2), "90");
});

/* ---------------- ganze Seite ---------------- */
const { simulator, addDays } = require("./sim/lauf.cjs");
test("Seite: fällt die lange Ausfahrt mangels langem Tag weg, füllt die Seite die Woche mit kürzeren Einheiten – nah am Wochenziel, höchstens 2 Einheiten am Tag, nie über der Zeit, ein freier Tag", async () => {
  const START = "2026-11-30", W3 = "2026-12-14", sim = simulator({ start: START }); vm.runInContext(R("js/v77-ui.js"), sim.win, { filename: "js/v77-ui.js" }); await sim.tage(START, 14); sim.S.tag(W3, "07:00");
  const U = sim.win.V66UI, V = sim.win.V66, T = Array.from({ length: 7 }, (_, i) => addDays(W3, i + 14)), K = [0, 120, 120, 120, 120, 120, 120];
  assert.equal(await U.planen(T[0], { vf: T.map((d, i) => V.vfEintrag({ date: d }, { min: K[i], sport: K[i] ? null : [] }, new sim.win.Date().toISOString())) }), null); sim.S.neu();
  const L = T.map((d) => sim.plan(d).plan), was = JSON.stringify(L.map((x) => x.map((e) => e.id + e.dauer))), s = L.flat().reduce((n, e) => n + (e.sport === "kraft" ? 0 : e.dauer), 0), ziel = sim.S.kontext(T[0]).ziel.zielMin;
  assert.ok(s >= 0.85 * ziel, `${s} von ${ziel}: ${was}`); L.forEach((x, i) => { assert.ok(x.length <= 2, was); assert.ok(x.reduce((n, e) => n + e.dauer, 0) <= K[i], was); }); assert.ok(L.some((x) => !x.length));
});
test("Doku und Version", () => {
  assert.equal(V66.VERSIONS.zeitNutzen, "zeit-nutzen-1.0"); assert.equal(V64.VERSIONS.laufHalten, "lauf-halten-1.0"); assert.equal(V77.VERSIONS.langlauf, "langlauf-lauf-1.0");
  assert.equal(V66.VERSIONS.langeTage, "lange-tage-1.0");
  for (const v of ["lange-tage-1.0", "zeit-nutzen-1.0", "lauf-halten-1.0", "langlauf-lauf-1.0"]) for (const f of ["CHANGELOG.md", "docs/anleitung/plan.md", "js/wissen.js"]) assert.ok(R(f).includes(v), `${v} fehlt in ${f}`);
});
