/* V9.99.147 zu-viel-1.0 (Silas 23.12.2026: «wenn ich in einer Woche übertreibe, wird dann die Woche darauf eine Ruhewoche?») und rennwoche-zeit-1.0 (die Rennwoche hält die eingestellte Zeit ein). Alles erfunden. */
"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), vm = require("node:vm"), path = require("node:path");
const V66 = require("../js/v66.js"), V75 = require("../js/v75.js"), { simulator, addDays } = require("./sim/lauf.cjs"), PR = require("./sim/plan-regeln.cjs"), R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const MO = "2027-02-08", akt = (W) => W.flatMap((x, k) => (x ? [{ date: addDays(MO, -7 * (k + 1) + 2), sport: "rad", dur: x[1] * 3600, tss: x[0] }] : []));      // W[0] = Woche davor, [TL, Stunden]
const n = [500, 10], acht = (a, b) => [a, b || n, n, n, n, n, n, n, n];

test("Stufen (zu-viel-1.1): bis zum 1,5-Fachen nichts, dann leichter, ab dem Doppelten Erholung; zwei grosse Wochen zählen zusammen; geplant Grosses zählt nicht", () => {
  const f = (W, o) => { const u = V75.ueberlast(akt(W), MO, o || { soll: 10 }); return u && u.stufe; };
  assert.equal(f(acht([500, 10])), null); assert.equal(f(acht([700, 14])), null); assert.equal(f(acht([760, 15])), "leichter"); assert.equal(f(acht([950, 19])), "leichter"); assert.equal(f(acht([1010, 20])), "erholung");
  assert.equal(f(acht([650, 13], [650, 13])), null, "zwei Aufbauwochen mit dem 1,3-Fachen sind normaler Aufbau"); assert.equal(f(acht([720, 14], [720, 14])), "leichter"); assert.equal(f(acht([800, 16], [800, 16])), "leichter"); assert.equal(f(acht([920, 18], [920, 18])), "erholung"); assert.equal(f(acht([720, 14], [520, 10])), null);
  assert.equal(f(acht([1010, 20]), { soll: 20 }), null, "so viel war geplant"); assert.equal(f(acht([1010, 10])), "erholung", "nur härter statt länger zählt auch");
  assert.equal(V75.ueberlast(akt([[900, 18]]), MO, null), null, "zu wenig Daten");
});
test("Nach Ferien oder Krankheit drückt eine schwache Zeit den Schnitt nicht: eine normale Woche gilt nicht als übertrieben", () => {
  const u = V75.ueberlast(akt([[500, 10], null, null, n, n, n, n, n, n]), MO, { soll: 7 }); assert.equal(u.stufe, null, JSON.stringify(u)); assert.equal(u.schnitt, 375);
});

const seite = async (bis) => { const START = "2026-12-07", D = PR.athletPQ({ start: START, seed: 7, rennen: [{ name: "Halb (Sim)", short: "Halb", date: "2027-05-30", prio: "A", klasse: "halb" }] }), sim = simulator({ D, start: START }); vm.runInContext(R("js/v77-ui.js"), sim.win, { filename: "js/v77-ui.js" }); await sim.tage(START, Math.round((Date.parse(bis) - Date.parse(START)) / 864e5)); return sim; };
const mal = async (sim, mo, f, von, bis) => { for (let i = von || 0; i < (bis || 7); i++) await sim.tage(addDays(mo, i), 1, { ausfuehren: (dd, E) => E.filter((e) => ["rad", "lauf", "schwimm"].includes(e.sport)).map((e) => ({ sport: e.sport, min: Math.round(e.dauer * f), tss: Math.round(e.dauer * f * 0.85) })) }); };
const land = (E) => E.filter((e) => e.sport === "rad" || e.sport === "lauf"), hart = (sim, mo) => Array.from({ length: 7 }, (_, i) => land(sim.plan(addDays(mo, i)).plan).filter((e) => V66.hart(e)).length).reduce((a, b) => a + b, 0);
const minuten = (sim, mo) => Array.from({ length: 7 }, (_, i) => sim.plan(addDays(mo, i)).plan.reduce((m, e) => m + (e.sport === "kraft" ? 0 : e.dauer), 0)).reduce((a, b) => a + b, 0);
test("Seite, doppelte Woche: Home sagt es schon am Samstag, am Montag ist es eine Erholungswoche, die geplante danach entfällt; «Trotzdem normal planen» nimmt es zurück", async () => {
  const W = "2027-01-11", N = "2027-01-18", sim = await seite(W); const norm = sim.S.kontext(N).w; assert.ok(!norm.erholung && sim.S.kontext("2027-01-25").w.erholung, "Ausgangslage: die übernächste Woche ist die Erholungswoche");
  await mal(sim, W, 2.6, 0, 6); sim.S.tag(addDays(W, 5), "20:00"); assert.match(sim.win.V83UI.wochenlast().folge, /^Nächste Woche: (etwas leichter|Erholung)$/); await mal(sim, W, 2.6, 6, 7);
  sim.S.tag(N, "07:00"); const K = sim.S.kontext(N).w; assert.equal(K.erholungNach, "zuviel"); assert.ok(K.erholung && K.stunden <= 0.75 * norm.stunden, `${norm.stunden} → ${K.stunden}`); assert.ok(K.hinweise.some((h) => /TL statt üblich \d+: diese Woche ist darum eine Erholungswoche/.test(h)));
  const F = sim.S.kontext("2027-01-25").w; assert.ok(!F.erholung, "nicht zwei Erholungswochen hintereinander"); assert.ok(F.hinweise.some((h) => /entfällt: die Woche davor ist schon eine/.test(h)));
  assert.match(sim.win.V74UI.erholungZeile(N, sim.S.kontext(N)), /weil die Woche davor zu viel war<\/span><button[^>]*data-kwerh="nach"[^>]*>Trotzdem normal planen/);
  const vor = minuten(sim, N); assert.equal(await sim.win.V74UI.erholungBeenden(N, true), null); sim.S.neu(); assert.ok(minuten(sim, N) > vor * 1.3, `${vor} → ${minuten(sim, N)}`);
});
test("Seite, 1,6-fache Woche: die nächste ist rund ein Fünftel kleiner mit einer harten Einheit an Land; hast du sie schon selbst geplant, bleibt dein Plan und ein Knopf bietet die leichtere an", async () => {
  const W = "2027-01-11", N = "2027-01-18", sim = await seite(W), soll = sim.S.kontext(N).w.stunden; await sim.win.V66UI.aendern(N, { art: "hinzufuegen", date: addDays(N, 1), einheit: { vorlage: "rad_locker", dauer: 60 } }); sim.S.neu(); const eigen = minuten(sim, N);
  await mal(sim, W, 1.75); sim.S.tag(N, "07:00"); const K = sim.S.kontext(N); assert.ok(K.w.ueberlast && !K.w.erholung, JSON.stringify(V75.ueberlast(sim.D.activities, N, { soll }))); assert.ok(K.w.stunden <= 0.85 * soll && K.w.stunden >= 0.7 * soll, `${soll} → ${K.w.stunden}`);
  assert.equal(minuten(sim, N), eigen, "dein Plan bleibt"); assert.match(sim.win.V74UI.erholungZeile(N, K), /Dein eigener Plan bleibt\..*data-kwerh="leichter"[^>]*>Leichter planen/);
  assert.equal(await sim.win.V74UI.leichterPlanen(N), null); sim.S.neu(); assert.ok(minuten(sim, N) < eigen * 0.9, `${eigen} → ${minuten(sim, N)}`); assert.equal(hart(sim, N), 1);
});
test("Rennwoche: kein Tag über der eingestellten Zeit; das Schwimmen zieht auf einen freien Tag um, die harte Einheit bleibt; mit genug Zeit ändert sich nichts", () => {
  for (const [min, erwartet] of [[60, "rad_tempo50"], [45, "rad_locker45"], [90, "rad_tempo50+schwimm_css30"]]) {
    const START = "2027-05-03", D = PR.athletPQ({ start: START, seed: 7, rennen: [{ name: "R", short: "R", date: "2027-05-30", prio: "A", klasse: "halb" }] }); for (const v of D.plan_verfuegbarkeit) if (v.wt >= 2 && v.wt <= 5) v.min = min;
    const sim = simulator({ D, start: START }); sim.S.tag(START, "07:00"); const K = sim.S.kontext("2027-05-24"), T = K.w.tage;
    for (const t of T) { const v = K.verf(t.date), s = t.einheiten.reduce((m, e) => m + (e.sport === "kraft" ? 0 : e.dauer), 0); if (!t.rennen) assert.ok(s <= v.min, `${min}: ${t.date} ${s} > ${v.min}`); }
    assert.equal(T[3].einheiten.map((e) => e.id + e.dauer).join("+"), erwartet); assert.equal(T.slice(0, 6).filter((t) => t.einheiten.some((e) => e.id === "schwimm_css")).length, 1, "das Schwimmen bleibt in der Woche"); assert.equal(T[4].einheiten.length, 0, "zwei Tage vor dem Rennen kommt nichts dazu");
    assert.ok(!((K.w.verteilung || {}).hinweise || []).some((h) => /passt der Plan nicht zu deiner Verfügbarkeit/.test(h)));
  }
});
test("zwei-lange-1.1: beim Platzmachen zieht der lange Lauf nicht auf den Tag der langen Ausfahrt um", () => {
  const START = "2027-05-03", D = PR.athletPQ({ start: START, seed: 7, rennen: [{ name: "R", short: "R", date: "2027-05-30", prio: "A", klasse: "halb" }] }); for (const v of D.plan_verfuegbarkeit) if (v.wt >= 2 && v.wt <= 5) v.min = 45;
  const sim = simulator({ D, start: START }); sim.S.tag(START, "07:00"); for (const t of sim.S.kontext("2027-05-10").w.tage) assert.ok(!(t.einheiten.some((e) => e.sport === "rad" && e.art === "lang") && t.einheiten.some((e) => e.sport === "lauf" && e.art === "lang")), JSON.stringify(t.einheiten.map((e) => e.id + e.dauer)));
});
