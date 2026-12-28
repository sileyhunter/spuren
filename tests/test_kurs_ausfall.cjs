/* V9.99.153: kurs-ausfall-1.0 (Schwimmkurs aus Silas' Kalender: ein Block mit einzelnen Dienstagen ohne Kurs), gross-ohne-hart-1.0 und kraft-vor-tour-1.0 (sehr grosser Tag und Skitour am Tag danach).
   Erfundener Athlet aus tests/sim/. */
"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8"), V64 = require("../js/v64.js"), V66 = require("../js/v66.js"), V75 = require("../js/v75.js"), V76 = require("../js/v76.js"), V83 = require("../js/v83.js");
const { simulator, addDays } = require("./sim/lauf.cjs"), START = "2026-12-14", M = "2026-12-28", DI = "2026-12-29", T = Array.from({ length: 7 }, (_, i) => addDays(M, i));
const seite = async (kurs) => {
  const sim = simulator({ start: START });
  if (kurs) { const e = sim.D.plan_einstellungen.find((x) => x.id === "pe-schwimm"); if (e) Object.assign(e, kurs); else sim.D.plan_einstellungen.push(Object.assign({ id: "pe-schwimm", v: "planeinstellungen-1.0", hilfsmittel: [], pool: 25, stile: ["ruecken"], anfaenger: false, geaendert: "2026-12-01T08:00:00.000Z" }, kurs)); }
  vm.runInContext(R("js/v77-ui.js"), sim.win, { filename: "js/v77-ui.js" }); await sim.tage(START, 14); sim.S.tag(M, "07:00"); sim.S.neu(); return sim;
};

test("kurs-ausfall-1.0: Kurstag nur im Block und nicht an den genannten Tagen; Prüfung der Einstellung", () => {
  const k = { kurs_von: "2027-02-02", kurs_bis: "2027-03-30", kurs_aus: ["2027-02-16"] };
  assert.deepEqual(["2027-01-26", "2027-02-02", "2027-02-09", "2027-02-16", "2027-02-23", "2027-03-30", "2027-04-06"].map((d) => V64.kursTag(d, k)), [false, true, true, false, true, true, false]);
  assert.equal(V64.kursTag("2027-02-16", {}), true, "ohne Angaben jeden Dienstag"); assert.equal(V64.kursTag("2027-02-16", null), true);
  const f = V66.mitKurs(() => null, { nur: true, von: k.kurs_von, bis: k.kurs_bis, aus: k.kurs_aus }); assert.deepEqual(f("2027-02-09").sport, ["schwimm"]); assert.equal(f("2027-02-16"), null, "ohne Kurs gilt die normale Verfügbarkeit");
  const e = (x) => V75.pruefen ? V75.pruefen(Object.assign({ id: "pe-schwimm", hilfsmittel: [], pool: 25, stile: [], geaendert: "2026-12-01T08:00:00.000Z", v: "planeinstellungen-1.0" }, x)) : null;
  if (V75.pruefen) { assert.equal(e(k), null); assert.match(String(e({ kurs_aus: ["16.2.2027"] })), /Tage ohne Kurs/); assert.match(String(e({ kurs_aus: "2027-02-16" })), /Tage ohne Kurs/); assert.match(String(e({ kurs_aus: ["2027-02-16", "2027-02-16"] })), /Tage ohne Kurs/); }
});

test("kurs-ausfall-1.0: im Plan steht der Kurs an jedem Dienstag des Blocks, ausser an den Tagen ohne Kurs; dort plant die Seite normal", async () => {
  const sim = await seite({ kurs_von: DI, kurs_bis: "2027-02-02", kurs_nur: true, kurs_aus: ["2027-01-19"] }), kurs = (d) => sim.plan(d).plan.some((e) => e.id === "schwimm_kurs");
  assert.deepEqual([0, 7, 14, 21, 28, 35, 42].map((n) => kurs(addDays(DI, n))), [true, true, true, false, true, true, false]);
  assert.ok(sim.plan("2027-01-19").plan.length > 0, "am freien Dienstag steht ein normales Training"); assert.equal(sim.win.V75UI.einstellungen().schwimm.kurs_aus.length, 1);
});

test("kurs-fest-1.1: ein vorgeschlagener CSS-Test verdrängt den Kurs nicht, er geht auf einen anderen Schwimmtag derselben Woche", async () => {
  const sim = await seite({ kurs_von: DI, kurs_bis: "2027-06-29", kurs_nur: true }); let tests = 0, vorher = 0;
  for (let n = 0; n < 24; n++) {
    const di = addDays(DI, 7 * n), mo = addDays(di, -1), w = Array.from({ length: 7 }, (_, i) => sim.plan(addDays(mo, i)).plan), css = w.map((L, i) => (L.some((e) => e.id === "test_css") ? i : -1)).filter((i) => i >= 0);
    assert.ok(w[1].some((e) => e.id === "schwimm_kurs"), `${di}: ${w[1].map((e) => e.titel)}`); assert.ok(css.length <= 1 && !css.includes(1), mo + " " + css); assert.equal(w[1].filter((e) => e.sport === "schwimm").length, 1); tests += css.length;
    vorher += (sim.S.kontext(mo).w.hinweise || []).filter((h) => /kurs-fest-1\.1/.test(String(h.text || h))).length;
  }
  assert.ok(tests >= 2, "die CSS-Tests stehen weiter im Plan: " + tests); assert.ok(vorher >= 1, "mindestens einer wäre auf den Kurs gefallen");
});

test("kurs-sofort-1.0: die Antworten auf der Startseite werden gleich gespeichert, nicht nur für «Speichern» in den Planeinstellungen gesammelt", async () => {
  const sim = await seite({ kurs_bis: "2026-12-22", kurs_nur: true }), N = sim.win.V75UI, knopf = (sel) => { const k = {}, w = { querySelector: (q) => (q === sel ? k : q === "[data-kurs-f]" ? { hidden: true } : null) }; return [k, w]; };
  assert.match(N.kursFrage(), /Neuer Block/); const [k, w] = knopf("[data-kurs-ende]"); let fertig = 0; N.kursBinden(w, () => fertig++); await k.onclick();
  assert.equal(fertig, 1); assert.equal(N.einstellungen().schwimm.kurs_gefragt, "2026-12-22"); assert.equal(N.kursFrage(), "", "die Frage kommt nicht wieder");
  assert.match(R("js/v75-ui.js"), /schwimmSpeichern\(E, aend, true\)/);
});

test("gross-ohne-hart-1.0: nach einem riesigen Tag bleibt auch am 5. und 6. Tag nichts Hartes an Land, auch über die Wochengrenze; Eigenes und Schwimmen bleiben; ab dem 7. Tag wieder normal", () => {
  const E = (id, dauer, x) => Object.assign(V66.einheit({ vorlage: id, dauer, quelle: "vorschlag" }, { phase: "Aufbau", css_s: 120 }), x || {}), G = { tag: "2027-02-08", stufe: "riesig", bis: "2027-02-12" };
  const w = (mo, x) => Array.from({ length: 7 }, (_, i) => ({ date: addDays(mo, i), einheiten: (x[i] || []).slice() }));
  const a = V66.nachGross(w("2027-02-08", { 5: [E("lauf_vo2_5x3", 50), E("schwimm_css_300", 45)], 6: [E("rad_vo2_4x5", 70, { quelle: "eigen" })] }), G, {});
  assert.deepEqual(a.tage[5].einheiten.map((e) => [e.id, e.dauer]), [["lauf_locker", 50], ["schwimm_css_300", 45]]); assert.deepEqual(a.tage[6].einheiten.map((e) => e.id), ["rad_vo2_4x5"], "Eigenes bleibt");
  const mi = { tag: "2027-02-10", stufe: "riesig", bis: "2027-02-14" }, b = V66.nachGross(w("2027-02-15", { 0: [E("rad_vo2_4x5", 70)], 1: [E("lauf_vo2_5x3", 50)], 2: [E("rad_vo2_4x5", 70)] }), mi, {});
  assert.deepEqual(b.tage.slice(0, 3).map((t) => t.einheiten.map((e) => [e.id, e.dauer])), [[["rad_locker", 60]], [["lauf_locker", 50]], [["rad_vo2_4x5", 70]]]);
  assert.equal(V66.grossEnde(mi), "2027-02-16"); assert.equal(V66.grossEnde({ tag: "2027-02-08", stufe: "gross", bis: "2027-02-10" }), "2027-02-10"); assert.match(V66.grossText(G, true), /bis Sonntag nichts Hartes/);
});

test("Everesting heute, Skitour morgen: nur eine Frage am Morgen danach; nach «Locker planen» bis Sonntag nichts Hartes an Land", async () => {
  const sim = await seite(), U = sim.win.V66UI, jetzt = () => new sim.win.Date().toISOString();
  assert.equal(await U.planen(M, { vf: [sim.win.V66.vfEintrag({ date: DI }, { min: 270, sport: [], draussen: ["skitour"] }, jetzt())] }), null); sim.S.neu();
  const heuteKraft = sim.plan(M).plan.filter((e) => e.sport === "kraft"); assert.ok(heuteKraft.every((e) => e.dauer <= V76.VOR_LANG_MAX), "am Tag vor der grossen Tour höchstens 60 min Kraft: " + JSON.stringify(heuteKraft.map((e) => e.dauer)));
  sim.aktivitaet(M, "rad", 780, 560); sim.S.tag(DI, "07:00"); sim.S.neu();
  assert.match(sim.win.V74UI.grossKarte(DI, sim.S.kontext(M)), /Grosser Tag gestern/); assert.equal((sim.win.V83UI.pruefen().vorschlaege || []).filter((v) => v.anlass === "last").length, 0, "der Coach fragt nicht zusätzlich");
  assert.equal(await sim.win.V74UI.grossPlanen(), null); sim.S.neu();
  for (const d of T.slice(1)) assert.ok(!sim.plan(d).plan.some((e) => ["rad", "lauf"].includes(e.sport) && V66.hart(e)), d + " " + sim.plan(d).plan.map((e) => e.titel));
  assert.ok(sim.plan(DI).plan.some((e) => e.art === "draussen" && e.dauer === 270), "die Tour bleibt");
});

test("Everesting ohne eingetragene Tour: auch dann nur die Karte, keine zweite Frage vom Coach", async () => {
  const sim = await seite(); assert.ok(sim.plan(DI).plan.some((e) => V66.hart(e) && ["rad", "lauf"].includes(e.sport)), "am Dienstag steht etwas Hartes");
  sim.aktivitaet(M, "rad", 780, 560); sim.S.tag(DI, "07:00"); sim.S.neu(); assert.notEqual(sim.win.V74UI.grossKarte(DI, sim.S.kontext(M)), "");
  assert.equal((sim.win.V83UI.pruefen().vorschlaege || []).filter((v) => v.anlass === "last").length, 0); assert.ok(V83.haerter({ sport: "rad", dur_s: 46800, tss: 560 }).lang, "ohne die Karte würde er fragen");
});

test("kraft-vor-tour-1.0: der Tag vor einer grossen Tour wird für die Kraft abgewertet, eine kurze Tour nicht", () => {
  const w = (dauer) => ({ tage: Array.from({ length: 7 }, (_, i) => ({ date: addDays(M, i), einheiten: i === 1 ? [{ art: "draussen", sport: "ski", dauer }] : [] })) });
  assert.equal(V76.bewerten(w(270), 0, 60, null) - V76.bewerten(w(90), 0, 60, null), -60); assert.equal(V76.langDanach(w(270), 0, null).length, 1); assert.equal(V76.langDanach(w(90), 0, null).length, 0); assert.equal(V76.TOUR_LANG, V66.TOUR_VORTAG);
});
