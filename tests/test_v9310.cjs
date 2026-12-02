/* V9.31.0 (Etappe B3): Kraft wirkt als Last (kraft-last-1.0): Last = Dauer × 10 × RPE, 48 h «Beine belastet», «abgelöst»-Regel. Nur erfundene Daten. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const FK = require("../js/formkurve.js");
const V64 = require("../js/v64.js");
const V66 = require("../js/v66.js");
const V75 = require("../js/v75.js");
const V76 = require("../js/v76.js");
const V6 = require("../js/v6.js");

const kraftAkt = (o) => Object.assign({ id: "g1", gid: "g1", sport: "andere", typ: "Krafttraining", name: "Krafttraining", date: "2026-03-02", start: "18:00", dur: 3600, tss: 12 }, o || {});

test("kraft-last-1.0: Last = Dauer (h) × 10 × RPE; eine Stunde bei RPE 5 ≈ eine lockere Radstunde", () => {
  assert.equal(FK.KRAFT_RPE_STANDARD, 5); assert.equal(FK.KRAFT_TL_JE_RPE_STUNDE, 10);
  assert.equal(FK.kraftLast({ dur: 3600 }, 5), 50);
  assert.equal(FK.kraftLast({ dur: 3600 }, 8), 80);
  assert.equal(FK.kraftLast({ dur: 1800 }, 5), 25);
  assert.equal(FK.kraftLast({ dur: 3600 }), 50, "ohne RPE gilt 5");
  assert.equal(FK.kraftLast({ mv: 3600 }, 5), 50, "ohne Timer-Dauer die Bewegungszeit");
  assert.equal(FK.kraftLast({}, 5), 0);
  const lockerRad = 1 * (0.7 ** 2) * 100;                                      // TSS = h × IF² × 100 mit IF 0,7 (Z2-Obergrenze)
  assert.ok(Math.abs(FK.kraftLast({ dur: 3600 }, 5) - lockerRad) <= 2, "Kraft 1 h RPE 5 ≈ lockere Radstunde");
});

test("kraft-last-1.0: RPE von der Seite vor der Uhr vor dem Standard; kraftAnwenden setzt tss = tl2 = tss0, behält den Garmin-Wert, rechnet mehrfach gleich", () => {
  const a = kraftAkt({ id: "k1", gid: "gk1" }), b = kraftAkt({ id: "k2", gid: "gk2", date: "2026-03-03" }), c = kraftAkt({ id: "k3", gid: "gk3", date: "2026-03-04" });
  const rad = { id: "r1", sport: "rad", date: "2026-03-02", dur: 3600, tss: 70, tl2: 65 };
  const D = { activities: [a, b, c, rad], rpe: [{ id: "k1", act: "k1", rpe: 7 }], garmin_selbst: { gk2: { rpe_g: 3 } } };
  assert.deepEqual(FK.kraftRpe(a, D), { rpe: 7, quelle: "seite" });
  assert.deepEqual(FK.kraftRpe(b, D), { rpe: 3, quelle: "uhr" });
  assert.deepEqual(FK.kraftRpe(c, D), { rpe: 5, quelle: "standard" });
  assert.deepEqual(FK.kraftRpe(c, { rpe: [{ id: "k3", rpe: 0 }, { id: "k3", rpe: 11 }] }), { rpe: 5, quelle: "standard" }, "ungültiger Wert zählt nicht");
  assert.equal(FK.kraftAnwenden(D), 3);
  assert.deepEqual([a.tss, a.tl2, a.tss0, a.kraftRpe, a.kraftRpeQuelle], [70, 70, 70, 7, "seite"]);
  assert.deepEqual([b.tss, b.kraftRpe], [30, 3]); assert.deepEqual([c.tss, c.kraftRpeQuelle], [50, "standard"]);
  assert.equal(a.tssGarmin, 12, "Garmins Wert bleibt erhalten");
  assert.deepEqual([rad.tss, rad.tl2, rad.kraftRpe], [70, 65, undefined], "andere Einheiten bleiben unberührt");
  D.rpe[0].rpe = 4; FK.kraftAnwenden(D);
  assert.equal(a.tss, 40); assert.equal(a.tssGarmin, 12, "mehrfach aufrufbar, Garmin-Wert bleibt");
});

test("kraft-last-1.0: Fitness und Ermüdung steigen durch Kraft, die Wochenstunden zählen sie weiter nicht", () => {
  const acts = [{ date: "2026-03-02", sport: "rad", tss: 80 }, kraftAkt({ date: "2026-03-03", tss: 50 })];
  const ohne = FK.pmc(FK.dailyLoad(acts.filter(FK.zaehltSport)), "2026-03-01", "2026-03-05"), mit = FK.pmc(FK.dailyLoad(acts), "2026-03-01", "2026-03-05");
  const z = (L) => L[L.length - 1];
  assert.ok(z(mit).ctl > z(ohne).ctl && z(mit).atl > z(ohne).atl, "Kraft zählt als Last");
  assert.equal(V6.zaehltStunden({ sport: "rad" }), true); assert.equal(V6.zaehltStunden({ sport: "kraft" }), false);
  assert.equal(V6.zaehltStunden({ sport: "andere", typ: "Krafttraining" }), false, "Kraft aus Garmin (sport andere) zählt nicht in die Wochenstunden");
});

test("kraft-last-1.0: Beine nach Kraft belastet – 48 h (Standard), Oberkörper allein 24 h, nur solange das Fenster läuft", () => {
  assert.equal(FK.kraftStunden({ name: "Krafttraining" }), 48);
  assert.equal(FK.kraftStunden({ name: "Ganzkörper Kraft" }), 48);
  assert.equal(FK.kraftStunden({ name: "Oberkörper" }), 24);
  assert.equal(FK.kraftStunden({ name: "Oberkörper und Beine" }), 48, "mit Beinen: 48 h");
  assert.equal(FK.kraftStunden({ name: "Upper Body" }), 24);
  const k = kraftAkt({ date: "2026-03-02", start: "18:00", dur: 3600 });          // Montag 18:00–19:00 → belastet bis Mittwoch 19:00
  assert.equal(FK.beineBelastet([k], "2026-03-02", "17:00"), null, "vor dem Start nichts");
  const b = FK.beineBelastet([k], "2026-03-03", "12:00");
  assert.deepEqual([b.datum, b.zeit, b.stunden], ["2026-03-04", "19:00", 48]);
  assert.ok(FK.beineBelastet([k], "2026-03-04", "18:59"));
  assert.equal(FK.beineBelastet([k], "2026-03-04", "19:00"), null, "danach frei");
  const o = FK.beineBelastet([kraftAkt({ name: "Oberkörper", date: "2026-03-02", start: "09:00", dur: 1800 })], "2026-03-03", "08:00");
  assert.deepEqual([o.datum, o.zeit, o.stunden], ["2026-03-03", "09:30", 24]);
  assert.equal(FK.beineBelastet([{ date: "2026-03-02", sport: "rad", start: "09:00", dur: 3600 }], "2026-03-03", "08:00"), null, "ohne Kraft nichts");
  assert.equal(FK.beineBelastet([], "2026-03-03", "08:00"), null);
});

/* ---- Planer: 48 h ---- */
const MO = "2026-11-23";                                            // Montag einer erfundenen Woche
const kraftEintrag = (felder) => V75.eintrag("pe-kraft", Object.assign({ aktiv: true, wt: 1, uhrzeit: "18:00", dauer: 90, notiz: null }, felder));
const E = (daten) => V75.einstellungen(daten || [], [], {});
const woche = () => V64.woche({ woche: MO, stunden: 12, phase: "Grundlage" });
const hartLand = (e) => V66.hart(e) && (e.sport === "rad" || e.sport === "lauf");

test("kraft-last-1.0: Planer – nach Kraft (Mo 18:00) in den 48 h keine harte Rad- oder Laufeinheit; vor 12:00 nur der Folgetag", () => {
  const w0 = woche();
  assert.ok(w0.tage.some((t) => t.einheiten.some(hartLand)), "erfundene Woche mit harten Einheiten");
  const spaet = V66.wocheVerteilt(V76.einplanen(w0, E([kraftEintrag({ wt: 1, uhrzeit: "18:00" })])), null, {});
  assert.ok(spaet.tage[0].einheiten.some((e) => e.sport === "kraft"), "Kraft am Montag");
  assert.ok(!spaet.tage[1].einheiten.some(hartLand), "Dienstag ohne harte Einheit an Land");
  assert.ok(!spaet.tage[2].einheiten.some(hartLand), "Mittwoch (übernächster Tag) ohne harte Einheit an Land");
  const frueh = V66.wocheVerteilt(V76.einplanen(w0, E([kraftEintrag({ wt: 1, uhrzeit: "09:00" })])), null, {});
  assert.ok(!frueh.tage[1].einheiten.some(hartLand), "Dienstag auch bei Kraft am Morgen ohne harte Einheit");
  // die harten Einheiten ziehen um oder werden locker – nichts geht still verloren
  const anzahl = (w) => w.tage.reduce((s, t) => s + t.einheiten.length, 0);
  assert.equal(anzahl(spaet), anzahl(V66.wocheVerteilt(w0, null, {})) + 1, "nur die Kraft kommt dazu");
});

test("kraft-last-1.0: Kraft-Tag wählen – der übernächste Tag zählt (bewerten, passt), nicht bei Kraft vor 12:00", () => {
  const e = { sport: "lauf", art: "schluessel", schluessel: true, dauer: 50, titel: "hart" };   // V66.hart: Schlüsseleinheit
  const mk = (k2) => ({ tage: [{ date: MO, einheiten: [] }, { date: V64.addDays(MO, 1), einheiten: [] }, { date: V64.addDays(MO, 2), einheiten: k2 ? [Object.assign({}, e)] : [] }] });
  assert.ok(V66.hart(e), "Hilfseinheit ist hart");
  assert.ok(V76.bewerten(mk(false), 0, 90, null, "18:00") > V76.bewerten(mk(true), 0, 90, null, "18:00"), "harte Einheit am übernächsten Tag kostet Punkte");
  assert.equal(V76.bewerten(mk(false), 0, 90, null, "18:00"), V76.bewerten(mk(true), 0, 90, null, "09:00"), "bei Kraft am Morgen nicht");
  assert.equal(V76.beineZweiTage("09:00"), false); assert.equal(V76.beineZweiTage("12:00"), true); assert.equal(V76.beineZweiTage(null), true);
  const w = { kraft: { status: "geplant", date: MO, uhrzeit: "18:00" }, tage: mk(true).tage };
  assert.equal(V76.passt(w, null), false, "übernächster Tag mit harter Einheit: passt nicht");
  assert.equal(V76.passt(Object.assign({}, w, { kraft: Object.assign({}, w.kraft, { uhrzeit: "08:00" }) }), null), true);
});

test("kraft-last-1.0 «abgelöst» (Antwort 5 vom 2.12.): ist in der Woche schon Kraft gemacht, entfällt die geplante – ausser am selben Tag", () => {
  const w0 = woche(), fest = E([kraftEintrag({ wt: 7 })]), auto = E([kraftEintrag({ modus: "auto", tage: [1, 2, 3, 4, 5, 6, 7], wt: null })]);
  const a = V76.einplanen(w0, fest, { kraftGemacht: V64.addDays(MO, 0) });                     // Mo gemacht, geplant So
  assert.equal(a.kraft.status, "weg"); assert.match(a.kraft.grund, /^abgelöst durch Kraft vom 23\.11\.$/);
  assert.ok(a.hinweise.some((h) => /abgelöst durch Kraft vom 23\.11\./.test(h)));
  assert.ok(!a.tage.some((t) => t.einheiten.some((e) => e.sport === "kraft")), "keine geplante Kraft mehr");
  const b = V76.einplanen(w0, fest, { kraftGemacht: V64.addDays(MO, 6) });                     // am geplanten Tag gemacht: bleibt (erfüllt)
  assert.equal(b.kraft.status, "geplant");
  assert.equal(V76.einplanen(w0, auto, { kraftGemacht: V64.addDays(MO, 1) }).kraft.status, "weg", "automatisch: abgelöst");
  assert.equal(V76.einplanen(w0, fest, {}).kraft.status, "geplant", "ohne gemachte Kraft wie bisher");
});

/* ---- Verdrahtung ---- */
test("kraft-last-1.0: Verdrahtung (Seite, Heute, Coach, Texte)", () => {
  const R = (f) => fs.readFileSync(__dirname + "/../" + f, "utf8");
  assert.match(R("index.html"), /FK\.kraftAnwenden\(D\);/);
  assert.match(R("js/v6-heute.js"), /Beine nach Kraft belastet bis/);
  assert.match(R("js/v83.js"), /kraftBeine\(T\[j - 2\], 2\)/);
  assert.match(R("js/v66.js"), /const KRAFT_GRUND = "Beine nach dem Krafttraining belastet \(48 h\)"/);
  assert.match(R("js/v64-ui.js"), /kraftGemacht: kg \|\| null/);
  assert.match(R("js/v66-ui.js"), /window\.FK\.kraftLast/);
  assert.ok(!/zählt nicht in TL ≈, Fitness und Form|nicht in TL ≈, Fitness und Form/.test(R("js/v73-ui.js") + R("js/v75-ui.js")), "keine veralteten Hinweise mehr");
  assert.equal(FK.VERSIONS.kraft, "kraft-last-1.0");
});
