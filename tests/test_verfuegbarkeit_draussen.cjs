/* V9.99.132 verfuegbarkeit-draussen-1.0 (Silas 22.12.2026: «dass ich am Dienstag zum Beispiel bei Verfügbarkeit nur Langlauf, Skitour oder so eingeben kann und danach machst du ein Training …
   meistens sind Skitouren dann lange Einheiten und Trail und Langlauf nicht so lang» – «das Ziel ist, dass auch an den Tagen die richtigen Trainings vorgeschlagen werden und die Woche trotzdem aufgeht»).
   2.0 (V9.99.133, Silas 22.12.2026: «für die Sportarten nur Grundlagen … wenn ich eine Skitour auswähle, die 3 h geht, dann ist es automatisch 3 h Grundlage … dann muss die Seite aufgrund dessen die Trainings anpassen»):
   die Zeit des Tages ist die Dauer, immer Grundlage; dieselbe Wirkung, wenn man die Aktivität von Hand einträgt. Alles erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), vm = require("node:vm"), path = require("node:path");
const V64 = require("../js/v64.js"), V66 = require("../js/v66.js"), V77 = require("../js/v77.js"), V92 = require("../js/v92.js"), V78 = require("../js/v78.js");
const MO = "2026-11-30", D = (i) => V64.addDays(MO, i), JETZT = "2026-11-29T08:00:00.000Z";
const vf = (i, draussen, min) => V66.vfEintrag({ date: D(i) }, { min: min == null ? null : min, sport: [], draussen }, JETZT);

/* ---------------- Verfügbarkeit ---------------- */
test("Eintrag: draussen je Tag und je Wochentag; nur bekannte Arten, nicht zusammen mit Sportarten, mindestens 1 h", () => {
  const e = vf(1, ["langlauf", "skitour"], 180);
  assert.equal(V66.vfPruefen(e), null); assert.deepEqual([e.sport, e.draussen, e.min], [[], ["langlauf", "skitour"], 180]);
  assert.equal(V66.vfPruefen(V66.vfEintrag({ wt: 2 }, { min: null, sport: [], draussen: ["trail"] }, JETZT)), null);
  assert.match(V66.vfPruefen(Object.assign({}, e, { draussen: ["golf"] })), /unbekannte Aktivität/);
  assert.match(V66.vfPruefen(Object.assign({}, e, { draussen: ["trail", "trail"] })), /unbekannte Aktivität/);
  assert.match(V66.vfPruefen(Object.assign({}, e, { draussen: [] })), /unbekannte Aktivität/);
  assert.match(V66.vfPruefen(Object.assign({}, e, { sport: ["rad"] })), /entweder/i);
  assert.match(V66.vfPruefen(Object.assign({}, e, { min: 45 })), /mindestens 1 h/);
  assert.equal(V66.vfPruefen(Object.assign({}, e, { min: 60 })), null);
  assert.equal("draussen" in V66.vfEintrag({ date: D(1) }, { min: 60, sport: ["rad"] }, JETZT), false, "ohne draussen bleibt der Eintrag wie bisher");
});
test("verfuegbarkeit gibt «draussen» weiter; Text, leerer Tag, Zustand «kein Training» unterscheiden es von «Kein Training»", () => {
  const f = V66.verfuegbarkeit([vf(1, ["langlauf"], 120), V66.vfEintrag({ date: D(2) }, { min: 0, sport: [] }, JETZT)]);
  assert.deepEqual(f(D(1)).draussen, ["langlauf"]); assert.equal(f(D(2)).draussen, undefined);
  assert.equal(V66.vfKein(f(D(1))), false); assert.equal(V66.vfKein(f(D(2))), true); assert.equal(V66.vfKein(null), false);
  assert.match(V66.vfText(f(D(1))), /2\s?h · nur Langlauf/); assert.equal(V66.vfText(f(D(2))), "kein Training");
  assert.equal(V78.leer(f(D(1)), false).art, "ruhe"); assert.equal(V78.leer(f(D(2)), false).art, "kein");
});
test("Kurs, Lager, Status, Urlaub: am Kurstag gewinnt «nur Langlauf»; im Trainingslager gilt der Wochentag nicht, der von Hand gesetzte Tag schon; krank und Urlaub: nichts draussen", () => {
  const tag = V66.verfuegbarkeit([vf(1, ["langlauf"], 120)]), wt = V66.verfuegbarkeit([V66.vfEintrag({ wt: 2 }, { min: 120, sport: [], draussen: ["langlauf"] }, JETZT)]);
  assert.deepEqual(V66.mitKurs(tag, { nur: true, bis: null })(D(1)).draussen, ["langlauf"]);
  const L = { von: D(0), bis: D(6) };
  assert.deepEqual(V66.mitLager(tag, L)(D(1)).draussen, ["langlauf"]);
  const w = V66.mitLager(wt, L)(D(1)); assert.equal(w.sport, null); assert.ok(!w.draussen);
  assert.ok(V66.vfKein(V66.mitStatus(tag, { art: "krank", ab: D(0) })(D(1)))); assert.ok(!V66.mitStatus(tag, { art: "verletzt", ab: D(0), sport: ["schwimm"] })(D(1)).draussen);
  assert.ok(V66.vfKein(V66.mitUrlaub(wt, [{ von: D(0), bis: D(6) }])(D(1)))); assert.deepEqual(V66.mitUrlaub(tag, [{ von: D(0), bis: D(6) }])(D(1)).draussen, ["langlauf"], "von Hand gesetzt geht vor");
});

/* ---------------- Das Training dazu ---------------- */
const E = (id, dauer) => V66.einheit({ vorlage: id, dauer, quelle: "vorschlag" }, { phase: "Aufbau", css_s: 120 });
const woche = (extra) => Object.assign({ stunden: 10, tage: [[], [["lauf_vo2_5x3", 50]], [["rad_locker", 85]], [["rad_vo2_4x5", 60]], [["lauf_locker", 45]], [["rad_lang", 210]], [["lauf_lang", 80]]].map((L, i) => ({ date: D(i), ruhetag: !L.length, einheiten: L.map(([a, b]) => E(a, b)) })) }, extra || {});
const auto = (w, ...L) => { const r = V77.ausVerfuegbarkeit(w, V66.verfuegbarkeit(L), new Map(), {}); return r.auto.map((a) => [[0, 1, 2, 3, 4, 5, 6].find((i) => D(i) === a.date), a.art, a.min, a.zone]); };
test("Die eingestellte Zeit ist die Dauer: 3 h Skitour sind 3 h Grundlage; ohne Zeit die übliche Dauer (Skitour und Wandern 3 h, Langlauf 1 h 30, Traillauf 1 h)", () => {
  for (const a of ["skitour", "langlauf", "trail", "wandern"]) for (const m of [60, 90, 180, 300, 480]) for (const i of [1, 3, 5, 6]) assert.deepEqual(auto(woche(), vf(i, [a], m)), [[i, a, m, "z2"]], `${a} ${m} ${i}`);
  assert.deepEqual(["skitour", "langlauf", "trail", "wandern"].map((a) => auto(woche(), vf(4, [a]))[0][2]), [180, 90, 60, 180]);
  assert.deepEqual(auto(woche(), vf(5, ["skitour"], 200)), [[5, "skitour", 195, "z2"]], "in 15-min-Schritten"); assert.equal(auto(woche(), vf(5, ["skitour"], 720))[0][2], 600);
  assert.deepEqual(auto(woche(), vf(3, ["langlauf"], 60)), [[3, "langlauf", 60, "z2"]], "auch statt einer harten Einheit: Grundlage");
  assert.deepEqual(auto(woche(), vf(5, ["skitour"], 240), vf(6, ["skitour"], 240)).map((x) => x[2]), [240, 240], "zwei Tage: beide genau so lang");
});
test("Ältere Einträge mit mehreren Aktivitäten: viel Zeit = Skitour, sonst die andere; Vorschlag beim Antippen höchstens die Zeit des Tages", () => {
  assert.deepEqual(auto(woche(), vf(1, ["skitour", "langlauf"], 240)), [[1, "skitour", 240, "z2"]]); assert.deepEqual(auto(woche(), vf(2, ["skitour", "langlauf"], 100)), [[2, "langlauf", 90, "z2"]]);
  assert.deepEqual([["skitour", null], ["skitour", 300], ["skitour", 90], ["langlauf", 300], ["trail", 45], ["trail", 0]].map(([a, z]) => V77.dauerStart(a, z)), [180, 180, 90, 90, 60, 60]);
});
test("Erholung und Rennen: von Hand gesetzt gilt deine Dauer (mit Hinweis); aus der Standardwoche in Erholung höchstens 2 h, in der Rennwoche und neben einem C-Rennen nichts", () => {
  const wt = (i, a, m) => V66.vfEintrag({ wt: i + 1 }, { min: m, sport: [], draussen: [a] }, JETZT), R = (w, e) => V77.ausVerfuegbarkeit(w, V66.verfuegbarkeit([e]), new Map(), {});
  let r = R(woche({ erholung: true }), vf(3, ["skitour"], 240)); assert.equal(r.auto[0].min, 240); assert.match(r.hinweise.join(" "), /Erholungswoche/);
  r = R(woche({ erholung: true }), wt(3, "skitour", 240)); assert.equal(r.auto[0].min, 120); assert.match(r.hinweise.join(" "), /2\s?h/);
  const mitRennen = (i, prio) => { const w = woche(); w.tage[i].rennen = { prio, name: "Test" }; return w; };
  r = R(mitRennen(6, "A"), vf(2, ["langlauf"], 90)); assert.equal(r.auto.length, 1); r = R(mitRennen(6, "A"), wt(2, "langlauf", 90)); assert.equal(r.auto.length, 0); assert.match(r.hinweise.join(" "), /Rennwoche/);
  r = R(mitRennen(6, "C"), wt(5, "langlauf", 90)); assert.equal(r.auto.length, 0); assert.match(r.hinweise.join(" "), /neben dem Rennen/); r = R(mitRennen(6, "C"), vf(5, ["langlauf"], 90)); assert.equal(r.auto.length, 1); assert.match(r.hinweise.join(" "), /neben dem Rennen/);
  assert.equal(R(mitRennen(5, "C"), vf(5, ["skitour"], 180)).auto.length, 0, "am Renntag nie");
});
test("Von dir geplante Aktivität gewinnt; nach «Entfernen» kommt sie erst mit einer neuen Einstellung zurück", () => {
  const verf = V66.verfuegbarkeit([vf(5, ["langlauf"])]), hand = V77.eintrag(D(5), { art: "skitour", min: 300, zone: "z2" }, JETZT);
  const r = V77.ausVerfuegbarkeit(woche(), verf, V77.liste([hand], []), {}); assert.equal(r.auto.length, 0); assert.equal(r.akts.get(D(5)).art, "skitour");
  const weg = (g) => V77.ausVerfuegbarkeit(woche(), verf, new Map(), { weg: V77.entfernte([{ id: "ak-" + D(5), date: D(5), entfernt: true, geaendert: g }], []) }).auto.length;
  assert.equal(weg("2026-11-29T09:00:00.000Z"), 0); assert.equal(weg("2026-11-28T09:00:00.000Z"), 1);
});
test("In die Woche: die Aktivität steht an ihrem Tag (Quelle Vorschlag, nie Anker) und ersetzt Stunden der Sportart – die Woche wird nicht länger", () => {
  const w = woche(), r = V77.ausVerfuegbarkeit(w, V66.verfuegbarkeit([vf(1, ["skitour"], 240)]), new Map(), {}), x = V77.einplanen(w, r.akts, { ctxE: {} });
  const u = x.tage[1].einheiten.find((e) => e.art === "draussen"); assert.deepEqual([u.draussen, u.dauer, u.quelle], ["skitour", 240, "vorschlag"]); assert.equal(V66.istAnker(u.spec), false);
  const min = (y) => y.tage.reduce((s, t) => s + t.einheiten.reduce((a, e) => a + e.dauer, 0), 0); assert.ok(Math.abs(min(x) - min(w)) <= 15, `${min(w)} → ${min(x)}`);
  assert.ok(x.draussen[0].auto); assert.ok(!x.tage[5].einheiten.some((e) => e.id === "rad_lang"), "die lange Ausfahrt ist jetzt die Skitour");
});

test("Schwimmkurs am Tag «nur Langlauf»: fällt aus, dafür eine gewöhnliche Schwimmeinheit für einen anderen Tag, mit Hinweis; von dir Geplantes lässt den Kurs stehen", () => {
  const w = woche(); w.tage[1].einheiten.push(E("schwimm_kurs", 45));
  const x = V77.einplanen(w, V77.ausVerfuegbarkeit(w, V66.verfuegbarkeit([vf(1, ["langlauf"], 120)]), new Map(), {}).akts, { ctxE: {} }), S = x.tage[1].einheiten.filter((e) => e.sport === "schwimm");
  assert.equal(S.length, 1); assert.notEqual(S[0].id, "schwimm_kurs"); assert.equal(S[0].dauer, 45); assert.match(x.hinweise.join(" "), /Schwimmkurs am Di fällt aus/);
  const y = V77.einplanen(w, V77.liste([V77.eintrag(D(1), { art: "langlauf", min: 90, zone: "z2" }, JETZT)], []), { ctxE: {} }); assert.ok(y.tage[1].einheiten.some((e) => e.id === "schwimm_kurs"));
});
test("Satz unter der Auswahl: Aktivität, Dauer, Grundlage", () => {
  assert.match(V77.verfHinweis(["skitour"], 180), /Skitour, 3\s?h Grundlage/); assert.match(V77.verfHinweis(["trail"], null), /Traillauf, 1\s?h Grundlage/); assert.equal(V77.verfHinweis([], 60), "");
});

/* ---------------- Blatt «Woche einstellen» ---------------- */
test("V92.eintraege speichert draussen (Tag und Standard) und erkennt Unverändertes; Ansicht «Nach Sportart» lässt solche Tage aus", () => {
  const z = { date: D(1), min: 180, sport: [], draussen: ["langlauf"] }, w1 = V92.eintraege([z], "woche", () => null, () => null);
  assert.deepEqual(w1, [{ ziel: { date: D(1) }, wert: { min: 180, sport: [], draussen: ["langlauf"] } }]);
  const alt = V66.vfEintrag({ date: D(1) }, w1[0].wert, JETZT); assert.equal(V92.eintraege([z], "woche", (id) => (id === alt.id ? alt : null), () => null).length, 0);
  assert.equal(V92.eintraege([Object.assign({}, z, { draussen: ["skitour"] })], "woche", (id) => (id === alt.id ? alt : null), () => null).length, 1);
  assert.deepEqual(V92.eintraege([z], "standard", () => null, () => null)[0].ziel, { wt: 2 });
  const Z = Array.from({ length: 7 }, (_, i) => ({ date: D(i), vorbei: false, rennen: false, min: 90, sport: i === 1 ? [] : ["schwimm", "rad", "lauf"], draussen: i === 1 ? ["langlauf"] : [] }));
  assert.equal(V92.wunschVon(Z, "rad"), null); assert.deepEqual(V92.wunschOhne(Z), []); const vor = JSON.stringify(Z); V92.wunschTipp(Z, "rad", D(1)); assert.equal(JSON.stringify(Z), vor);
});

/* ---------------- ganze Seite ---------------- */
const { simulator, addDays } = require("./sim/lauf.cjs");
const START = "2026-11-30", W3 = "2026-12-14", TG = Array.from({ length: 7 }, (_, i) => addDays(W3, i));
const seite = async () => {
  const sim = simulator({ start: START });
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", "v77-ui.js"), "utf8"), sim.win, { filename: "js/v77-ui.js" });
  await sim.tage(START, 14); sim.S.tag(W3, "07:00"); return sim;
};
const liste = (sim, d, f) => sim.plan(d).plan.map(f || ((x) => x.draussen)).join("+");
const hart = (e) => /^schluessel/.test(e.art) || !!e.hart_draussen;
/** Eigene Änderung (Dauer des lockeren Laufs): die Woche ist danach gespeichert und folgt dem Vorschlag nicht mehr von selbst. */
const eigene = async (sim) => { const d = TG.find((x) => sim.plan(x).plan.some((e) => e.id === "lauf_locker")), e = sim.plan(d).plan.find((x) => x.id === "lauf_locker");
  assert.equal(await sim.win.V66UI.aendern(W3, { art: "dauer", date: d, uid: e.uid, dauer: e.dauer - 5 }), null); sim.S.neu(); assert.equal(Object.keys(sim.win.V64UI.planEintrag(W3).tage).length, 7); };
test("Seite: jeder Tag × jede Auswahl – das Training steht, sonst nichts an dem Tag, nichts Wichtiges fällt weg, nie über der Zeit; Rückgängig stellt alles wieder her", async () => {
  const sim = await seite(), U = sim.win.V66UI, V = sim.win.V66, plan = (d) => sim.plan(d).plan;
  const text = () => JSON.stringify(TG.map((d) => plan(d).map((x) => `${x.id}/${x.dauer}/${x.zone || ""}`).sort().join("+")));
  const min = () => TG.reduce((a, d) => a + plan(d).reduce((b, x) => b + (["rad", "lauf", "schwimm"].includes(x.sport) || x.art === "draussen" ? x.dauer : 0), 0), 0);
  const harte = () => TG.flatMap(plan).filter(hart).length;
  let vor = text(), vorMin = min(), vorHart = harte(); const klagen = [];
  for (const gespeichert of [false, true]) { if (gespeichert) { await eigene(sim); vor = text(); vorMin = min(); } for (const [arten, z] of [[["skitour"], 180], [["skitour"], 300], [["langlauf"], 90], [["langlauf"], 120], [["trail"], 60], [["trail"], 90], [["wandern"], 180]]) for (let i = 0; i < 7; i++) {
    const e = V.vfEintrag({ date: TG[i] }, { min: z, sport: [], draussen: arten }, new sim.win.Date().toISOString()); assert.equal(V.vfPruefen(e), null);
    assert.equal(await U.planen(W3, { vf: [e] }), null); sim.S.neu();
    const L = plan(TG[i]).filter((x) => !V.istAnker(x.spec || x)), was = `${gespeichert ? "gespeichert " : ""}${arten} ${z} ${i}: ${text()}`;
    assert.equal(L.length, 1, was); assert.ok(arten.includes(L[0].draussen), was); assert.equal(L[0].dauer, z, was); assert.equal(L[0].zone, "z2", was);
    assert.equal(TG.flatMap(plan).filter((x) => x.art === "draussen").length, 1, was);
    assert.ok(TG.every((d) => plan(d).length <= 2), was);
    // V9.99.142 langlauf-lauf-1.0: Langlauf ab 2 h nimmt nicht mehr die lange Ausfahrt weg; steht dazu eine eigene Einheit fest, kann eine harte Einheit locker werden (Vortag und Tag danach nichts Hartes)
    // (und der eigene lockere Lauf bleibt neben Langlauf oder Traillauf stehen, den er sonst ersetzt hätte: die Woche wird etwas länger)
    const eine = gespeichert && arten[0] === "langlauf" && z >= 120 ? 1 : 0;
    if (harte() < vorHart - eine || min() < vorMin - 60 || min() > vorMin + 60 + (gespeichert && ["langlauf", "trail"].includes(arten[0]) ? 15 : 0)) klagen.push(`${was} · hart ${harte()}/${vorHart} · min ${min()}/${vorMin}`);
    assert.equal(await U.rueckgaengig(), null); sim.S.neu(); assert.equal(text(), vor, was);
  } }
  assert.equal(klagen.length, 0, klagen.join("\n"));
});
test("Seite: knappe Standardwoche – Traillauf am Samstag übernimmt den langen Lauf, damit die lange Ausfahrt am Sonntag Platz hat; Langlauf am Montag kostet höchstens eine harte Einheit", async () => {
  const sim = await seite(), U = sim.win.V66UI, V = sim.win.V66, jetzt = () => new sim.win.Date().toISOString(), nach = (k) => TG.map((d) => addDays(d, k)), alle = (T) => T.flatMap((d) => sim.plan(d).plan);
  assert.equal(await U.planen(addDays(W3, 7), { vf: [60, 90, 90, 90, 60, 300, 240].map((m, i) => V.vfEintrag({ wt: i + 1 }, { min: m, sport: null }, jetzt())) }), null); sim.S.neu();
  let T = nach(21); assert.ok(alle(T).some((x) => x.id === "rad_lang"));
  assert.equal(await U.planen(T[0], { vf: [V.vfEintrag({ date: T[5] }, { min: 90, sport: [], draussen: ["trail"] }, jetzt())] }), null); sim.S.neu();
  assert.equal(liste(sim, T[5]), "trail"); assert.ok(alle(T).some((x) => x.id === "rad_lang" && x.dauer >= 150), "die lange Ausfahrt bleibt: " + alle(T).map((x) => x.id + x.dauer)); assert.ok(!alle(T).some((x) => x.id === "lauf_lang"));
  T = nach(14); const n0 = alle(T).filter(hart).length, m0 = alle(T).reduce((a, x) => a + x.dauer, 0); assert.ok(sim.plan(T[0]).plan.some((x) => x.sport === "lauf" && hart(x)));
  assert.equal(await U.planen(T[0], { vf: [V.vfEintrag({ date: T[0] }, { min: 90, sport: [], draussen: ["langlauf"] }, jetzt())] }), null); sim.S.neu();
  assert.equal(liste(sim, T[0], (x) => `${x.draussen} ${x.dauer} ${x.zone}`), "langlauf 90 z2"); assert.ok(alle(T).filter(hart).length >= n0 - 1 && Math.abs(alle(T).reduce((a, x) => a + x.dauer, 0) - m0) <= 45, alle(T).map((x) => x.id + x.dauer).join());
});
test("Seite: Standardwoche «Dienstag Langlauf» gilt auch in den Wochen danach; in der Vergangenheit bleibt, was war", async () => {
  const sim = await seite(), U = sim.win.V66UI, V = sim.win.V66; sim.S.tag(TG[3], "07:00");
  const di = sim.plan(TG[1]).plan.map((x) => x.id).join();
  assert.equal(await U.planen(addDays(W3, 7), { vf: [V.vfEintrag({ wt: 2 }, { min: 150, sport: [], draussen: ["langlauf"] }, new sim.win.Date().toISOString())] }), null); sim.S.neu();
  assert.equal(sim.plan(TG[1]).plan.map((x) => x.id).join(), di, "vergangener Dienstag");
  for (const k of [7, 14, 21]) assert.ok(TG.flatMap((d) => sim.plan(addDays(d, k)).plan).filter((x) => x.sport === "schwimm").length >= 2, "trotz ausgefallenem Kurs wird geschwommen");
  for (const k of [7, 14, 21]) assert.equal(liste(sim, addDays(TG[1], k)), "langlauf", `Woche +${k}`);
});
test("Seite: eigene Aktivität in einer gespeicherten Woche – ändern ersetzt sie (nie zwei), entfernen nimmt sie weg und bringt die ersetzten Einheiten zurück", async () => {
  const sim = await seite(), U = sim.win.V66UI, N = sim.win.V77UI, X = sim.win.V77, plan = (d) => sim.plan(d).plan, sa = TG[5];
  const rad = () => TG.reduce((a, d) => a + plan(d).filter((x) => x.sport === "rad").reduce((b, x) => b + x.dauer, 0), 0);
  const e1 = X.eintrag(sa, { art: "skitour", min: 240, zone: "z2" }, "2026-12-14T06:00:00.000Z");
  assert.equal(await N.speichern(e1, null), null); sim.S.neu(); const radFrei = rad(); assert.equal(await N.entfernen(sa), null); sim.S.neu();
  assert.equal(await U.aendern(W3, { art: "festhalten" }), null); sim.S.neu(); const vor = rad();
  sim.S.uhr(W3, "08:00"); assert.equal(await N.speichern(X.eintrag(sa, { art: "skitour", min: 240, zone: "z2" }, "2026-12-14T07:00:00.000Z"), null), null); sim.S.neu();
  assert.equal(liste(sim, sa), "skitour"); assert.equal(rad(), radFrei, "ersetzt gleich viel Rad wie in einer freien Woche");
  sim.S.uhr(W3, "09:00"); assert.equal(await N.speichern(X.eintrag(sa, { art: "langlauf", min: 90, zone: "z2" }, "2026-12-14T08:00:00.000Z"), N.am(sa)), null); sim.S.neu();
  assert.equal(liste(sim, sa, (x) => `${x.draussen} ${x.zone}`), "langlauf z2");
  sim.S.uhr(W3, "10:00"); assert.equal(await N.entfernen(sa), null); sim.S.neu();
  assert.ok(!TG.flatMap(plan).some((x) => x.art === "draussen")); assert.equal(rad(), vor);
});
test("Seite: Aktivität aus der Verfügbarkeit öffnen und ändern oder entfernen – N.am kennt sie; entfernt bleibt sie weg", async () => {
  const sim = await seite(), U = sim.win.V66UI, V = sim.win.V66, N = sim.win.V77UI, X = sim.win.V77, plan = (d) => sim.plan(d).plan;
  for (const fest of [false, true]) {
    if (fest) await eigene(sim);
    sim.S.uhr(W3, fest ? "09:00" : "07:30"); assert.equal(await U.planen(W3, { vf: [V.vfEintrag({ date: TG[1] }, { min: 150, sport: [], draussen: ["langlauf"] }, new sim.win.Date().toISOString())] }), null); sim.S.neu();
    assert.equal(N.am(TG[1]).art, "langlauf"); assert.equal(N.am(TG[1]).auto, true);
    sim.S.uhr(W3, fest ? "09:10" : "07:40"); assert.equal(await N.speichern(X.eintrag(TG[1], { art: "langlauf", min: 120, zone: "z2" }, new sim.win.Date().toISOString()), N.am(TG[1])), null); sim.S.neu();
    assert.equal(liste(sim, TG[1], (x) => `${x.draussen} ${x.dauer} ${x.zone}`), "langlauf 120 z2");
    sim.S.uhr(W3, fest ? "09:20" : "07:50"); assert.equal(await N.entfernen(TG[1]), null); sim.S.neu();
    assert.equal(plan(TG[1]).length, 0);
  }
});
test("Seite: in der Verfügbarkeit einstellen oder als Aktivität eintragen – dieselbe Woche danach, mit Bericht und Rückgängig (freie und gespeicherte Woche)", async () => {
  for (const [art, min, i] of [["skitour", 240, 5], ["langlauf", 90, 1], ["trail", 90, 6], ["skitour", 180, 2]]) for (const fest of [false, true]) {
    const sim = await seite(), U = sim.win.V66UI, V = sim.win.V66, N = sim.win.V77UI, X = sim.win.V77; if (fest) await eigene(sim);
    const text = () => JSON.stringify(TG.map((d) => sim.plan(d).plan.map((x) => `${x.id}/${x.dauer}/${x.zone || ""}`).sort().join("+"))), vor = text(), was = `${art} ${min} ${i} ${fest}`;
    assert.equal(await U.planen(W3, { vf: [V.vfEintrag({ date: TG[i] }, { min, sport: [], draussen: [art] }, new sim.win.Date().toISOString())] }), null); sim.S.neu(); const a = text(); assert.notEqual(a, vor, was);
    assert.equal(await U.rueckgaengig(), null); sim.S.neu(); assert.equal(text(), vor, was);
    sim.S.uhr(W3, "08:00"); assert.equal(await N.speichern(X.eintrag(TG[i], { art, min, zone: "z2" }, new sim.win.Date().toISOString()), null), null); sim.S.neu();
    const kurs = (t) => JSON.parse(t).flatMap((x) => x.split("+").filter((y) => y && !/^schwimm/.test(y))).sort().join("|");      // dieselben Einheiten an Land; der Schwimmkurs (nur beim Eintragen von Hand bleibt er) kann einen Tag verschieben assert.equal(kurs(text()), kurs(a), was);
    const B = U.bericht(); assert.ok(B && B.zeilen.length && B.undo, "Bericht: " + was);
    sim.S.uhr(W3, "08:10"); assert.equal(await U.rueckgaengig(), null); sim.S.neu(); assert.equal(text(), vor, "zurück: " + was);
  }
});
test("Training hinzufügen: kein eigener Schritt für die Intensität, gleich die Dauer (Stufen nur beim Traillauf, auf demselben Blatt: tests/test_traillauf_uhr.cjs)", () => {
  const q = fs.readFileSync(path.join(__dirname, "..", "js", "v77-ui.js"), "utf8");
  assert.doesNotMatch(q, /data-akst|data-akzonew|Intensität wählen/); assert.match(q, /Grundlage/); assert.doesNotMatch(q, /Runden-Taste/, "auf Skitour schaltet LAP zwischen Aufstieg und Abfahrt um");
});
test("Seite: neue Einstellung gilt vor der älteren Aktivität von Hand (nie zwei am Tag, nie die alte Dauer); Rückgängig bringt sie zurück", async () => {
  for (const fest of [false, true]) {
    const sim = await seite(), U = sim.win.V66UI, V = sim.win.V66, N = sim.win.V77UI, X = sim.win.V77, sa = TG[5], jetzt = () => new sim.win.Date().toISOString(); if (fest) await eigene(sim);
    sim.S.uhr(W3, "08:00"); assert.equal(await N.speichern(X.eintrag(sa, { art: "skitour", min: 300, zone: "z2" }, jetzt())), null); sim.S.neu(); assert.equal(liste(sim, sa, (x) => x.draussen + x.dauer), "skitour300");
    for (const [a, m] of [["langlauf", 90], ["skitour", 180]]) {
      sim.S.uhr(W3, a === "skitour" ? "09:00" : "08:30"); assert.equal(await U.planen(W3, { vf: [V.vfEintrag({ date: sa }, { min: m, sport: [], draussen: [a] }, jetzt())] }), null); sim.S.neu();
      assert.equal(liste(sim, sa, (x) => x.draussen + x.dauer), a + m, `${fest}`); assert.equal(TG.flatMap((d) => sim.plan(d).plan).filter((x) => x.art === "draussen").length, 1);
      sim.S.uhr(W3, a === "skitour" ? "09:10" : "08:40"); assert.equal(await U.rueckgaengig(), null); sim.S.neu(); assert.equal(liste(sim, sa, (x) => x.draussen + x.dauer), "skitour300", `zurück ${fest}`);
    }
  }
});
