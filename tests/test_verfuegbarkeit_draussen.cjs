/* V9.99.132 verfuegbarkeit-draussen-1.0 (Silas 22.12.2026: «dass ich am Dienstag zum Beispiel bei Verfügbarkeit nur Langlauf, Skitour oder so eingeben kann und danach machst du ein Training …
   meistens sind Skitouren dann lange Einheiten und Trail und Langlauf nicht so lang» – «das Ziel ist, dass auch an den Tagen die richtigen Trainings vorgeschlagen werden und die Woche trotzdem aufgeht»).
   Alles erfunden. */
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
test("Skitour lang wie die lange Ausfahrt (3–5 h, höchstens die Zeit des Tages); Langlauf 1 h 30, Traillauf 1 h (am Tag des langen Laufs so lang wie dieser), Wandern bis 3 h", () => {
  assert.deepEqual(auto(woche(), vf(5, ["skitour"])), [[5, "skitour", 210, "z2"]]);
  assert.deepEqual(auto(woche(), vf(5, ["skitour"], 200)), [[5, "skitour", 195, "z2"]], "auf 15 min abgerundet, nie über der Zeit");
  assert.deepEqual(auto(woche(), vf(4, ["langlauf"])), [[4, "langlauf", 90, "z2"]]);
  assert.deepEqual(auto(woche(), vf(4, ["trail"])), [[4, "trail", 60, "z2"]]); assert.deepEqual(auto(woche(), vf(6, ["trail"])), [[6, "trail", 75, "z2"]]);
  assert.deepEqual(auto(woche(), vf(4, ["wandern"])), [[4, "wandern", 180, "z2"]]);
  assert.deepEqual(auto(woche(), vf(4, ["langlauf"], 70)), [[4, "langlauf", 60, "z2"]]);
});
test("Mehrere erlaubt: mit viel Zeit die Skitour, mit wenig der Langlauf; die zweite lange Skitour der Woche ist kürzer", () => {
  assert.deepEqual(auto(woche(), vf(1, ["skitour", "langlauf"], 240)), [[1, "skitour", 210, "z2"]]);
  assert.deepEqual(auto(woche(), vf(2, ["skitour", "langlauf"], 100)), [[2, "langlauf", 90, "z2"]]);
  const zwei = auto(woche(), vf(5, ["skitour"]), vf(6, ["skitour"])); assert.equal(zwei.length, 2); assert.ok(zwei.some((x) => x[2] === 210) && zwei.some((x) => x[2] <= 150), JSON.stringify(zwei));
});
test("Steht an dem Tag eine harte Einheit der ersetzten Sportart, wird die kurze Aktivität hart (VO2max bleibt VO2max); lange Skitour und Wandern nie", () => {
  assert.deepEqual(auto(woche(), vf(3, ["langlauf"], 120)), [[3, "langlauf", 90, "z5"]]);
  assert.deepEqual(auto(woche(), vf(1, ["trail"])), [[1, "trail", 60, "z5"]]);
  assert.deepEqual(auto(woche(), vf(1, ["langlauf"])), [[1, "langlauf", 90, "z2"]], "harter Lauf gehört nicht zum Langlauf (ersetzt Rad)");
  assert.deepEqual(auto(woche(), vf(3, ["skitour"])), [[3, "skitour", 210, "z2"]]);
  assert.deepEqual(auto(woche(), vf(3, ["skitour"], 105)), [[3, "skitour", 105, "z5"]]);
  assert.equal(auto(woche(), vf(3, ["wandern"]))[0][3], "z2");
  const w = woche(); w.tage[2].einheiten = [E("lauf_vo2_5x3", 50)]; w.tage[1].einheiten = [];
  assert.equal(auto(w, vf(2, ["trail"], 90), vf(3, ["langlauf"], 90)).filter((x) => x[3] !== "z2").length, 1, "nie zwei harte Aktivitäten hintereinander");
});
test("Erholung und Taper: kurz und locker; A-Rennwoche und der Tag neben einem C-Rennen: nichts, mit Hinweis; unter 1 h nichts", () => {
  assert.deepEqual(auto(woche({ erholung: true }), vf(3, ["skitour"])), [[3, "skitour", 120, "z2"]]);
  assert.deepEqual(auto(woche({ taper: true }), vf(3, ["langlauf"])), [[3, "langlauf", 60, "z1"]]);
  const mitRennen = (i, prio) => { const w = woche(); w.tage[i].rennen = { prio, name: "Test" }; return w; };
  const A = V77.ausVerfuegbarkeit(mitRennen(6, "A"), V66.verfuegbarkeit([vf(2, ["langlauf"])]), new Map(), {}); assert.equal(A.auto.length, 0); assert.match(A.hinweise.join(" "), /Rennwoche/);
  const C1 = V77.ausVerfuegbarkeit(mitRennen(6, "C"), V66.verfuegbarkeit([vf(5, ["langlauf"])]), new Map(), {}); assert.equal(C1.auto.length, 0); assert.match(C1.hinweise.join(" "), /neben dem Rennen/);
  assert.equal(auto(mitRennen(6, "C"), vf(2, ["skitour"]))[0][2], 120, "C-Rennen: kurz");
});
test("Von dir geplante Aktivität gewinnt; nach «Entfernen» kommt sie erst mit einer neuen Einstellung zurück", () => {
  const verf = V66.verfuegbarkeit([vf(5, ["langlauf"])]), hand = V77.eintrag(D(5), { art: "skitour", min: 300, zone: "z2" }, JETZT);
  const r = V77.ausVerfuegbarkeit(woche(), verf, V77.liste([hand], []), {}); assert.equal(r.auto.length, 0); assert.equal(r.akts.get(D(5)).art, "skitour");
  const weg = (g) => V77.ausVerfuegbarkeit(woche(), verf, new Map(), { weg: V77.entfernte([{ id: "ak-" + D(5), date: D(5), entfernt: true, geaendert: g }], []) }).auto.length;
  assert.equal(weg("2026-11-29T09:00:00.000Z"), 0); assert.equal(weg("2026-11-28T09:00:00.000Z"), 1);
});
test("In die Woche: die Aktivität steht an ihrem Tag (Quelle Vorschlag, nie Anker) und ersetzt Stunden der Sportart – die Woche wird nicht länger", () => {
  const w = woche(), r = V77.ausVerfuegbarkeit(w, V66.verfuegbarkeit([vf(1, ["skitour"], 240)]), new Map(), {}), x = V77.einplanen(w, r.akts, { ctxE: {} });
  const u = x.tage[1].einheiten.find((e) => e.art === "draussen"); assert.deepEqual([u.draussen, u.dauer, u.quelle], ["skitour", 210, "vorschlag"]); assert.equal(V66.istAnker(u.spec), false);
  const min = (y) => y.tage.reduce((s, t) => s + t.einheiten.reduce((a, e) => a + e.dauer, 0), 0); assert.ok(Math.abs(min(x) - min(w)) <= 15, `${min(w)} → ${min(x)}`);
  assert.ok(x.draussen[0].auto); assert.ok(!x.tage[5].einheiten.some((e) => e.id === "rad_lang"), "die lange Ausfahrt ist jetzt die Skitour");
});

test("Schwimmkurs am Tag «nur Langlauf»: fällt aus, dafür eine gewöhnliche Schwimmeinheit für einen anderen Tag, mit Hinweis; von dir Geplantes lässt den Kurs stehen", () => {
  const w = woche(); w.tage[1].einheiten.push(E("schwimm_kurs", 45));
  const x = V77.einplanen(w, V77.ausVerfuegbarkeit(w, V66.verfuegbarkeit([vf(1, ["langlauf"], 120)]), new Map(), {}).akts, { ctxE: {} }), S = x.tage[1].einheiten.filter((e) => e.sport === "schwimm");
  assert.equal(S.length, 1); assert.notEqual(S[0].id, "schwimm_kurs"); assert.equal(S[0].dauer, 45); assert.match(x.hinweise.join(" "), /Schwimmkurs am Di fällt aus/);
  const y = V77.einplanen(w, V77.liste([V77.eintrag(D(1), { art: "langlauf", min: 90, zone: "z2" }, JETZT)], []), { ctxE: {} }); assert.ok(y.tage[1].einheiten.some((e) => e.id === "schwimm_kurs"));
});
test("Satz unter der Auswahl passt zu dem, was geplant wird", () => {
  assert.match(V77.verfHinweis(["skitour", "langlauf"], null), /lange, lockere Skitour/); assert.match(V77.verfHinweis(["skitour", "langlauf"], 120), /Langlauf, etwa/); assert.match(V77.verfHinweis(["trail"], 45), /mindestens 1 h/); assert.equal(V77.verfHinweis([], 60), "");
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
  for (const gespeichert of [false, true]) { if (gespeichert) { await eigene(sim); vor = text(); vorMin = min(); } for (const [arten, z] of [[["skitour"], 300], [["skitour", "langlauf"], 120], [["langlauf"], 120], [["trail"], 90], [["wandern"], null]]) for (let i = 0; i < 7; i++) {
    const e = V.vfEintrag({ date: TG[i] }, { min: z, sport: [], draussen: arten }, new sim.win.Date().toISOString()); assert.equal(V.vfPruefen(e), null);
    assert.equal(await U.planen(W3, { vf: [e] }), null); sim.S.neu();
    const L = plan(TG[i]).filter((x) => !V.istAnker(x.spec || x)), was = `${gespeichert ? "gespeichert " : ""}${arten} ${z} ${i}: ${text()}`;
    assert.equal(L.length, 1, was); assert.ok(arten.includes(L[0].draussen), was); if (z) assert.ok(L[0].dauer <= z, was);
    assert.equal(TG.flatMap(plan).filter((x) => x.art === "draussen").length, 1, was);
    assert.ok(TG.every((d) => plan(d).length <= 2), was);
    if (harte() < vorHart || min() < vorMin - 60 || min() > vorMin + 60) klagen.push(`${was} · hart ${harte()}/${vorHart} · min ${min()}/${vorMin}`);
    assert.equal(await U.rueckgaengig(), null); sim.S.neu(); assert.equal(text(), vor, was);
  } }
  assert.equal(klagen.length, 0, klagen.join("\n"));
});
test("Seite: knappe Standardwoche – Traillauf am Samstag übernimmt den langen Lauf, damit die lange Ausfahrt am Sonntag Platz hat; Langlauf am Montag übernimmt den harten Lauf", async () => {
  const sim = await seite(), U = sim.win.V66UI, V = sim.win.V66, jetzt = () => new sim.win.Date().toISOString(), nach = (k) => TG.map((d) => addDays(d, k)), alle = (T) => T.flatMap((d) => sim.plan(d).plan);
  assert.equal(await U.planen(addDays(W3, 7), { vf: [60, 90, 90, 90, 60, 300, 240].map((m, i) => V.vfEintrag({ wt: i + 1 }, { min: m, sport: null }, jetzt())) }), null); sim.S.neu();
  let T = nach(21); assert.ok(alle(T).some((x) => x.id === "rad_lang"));
  assert.equal(await U.planen(T[0], { vf: [V.vfEintrag({ date: T[5] }, { min: 90, sport: [], draussen: ["trail"] }, jetzt())] }), null); sim.S.neu();
  assert.equal(liste(sim, T[5]), "trail"); assert.ok(alle(T).some((x) => x.id === "rad_lang" && x.dauer >= 150), "die lange Ausfahrt bleibt: " + alle(T).map((x) => x.id + x.dauer)); assert.ok(!alle(T).some((x) => x.id === "lauf_lang"));
  T = nach(14); const n0 = alle(T).filter(hart).length; assert.ok(sim.plan(T[0]).plan.some((x) => x.sport === "lauf" && hart(x)));
  assert.equal(await U.planen(T[0], { vf: [V.vfEintrag({ date: T[0] }, { min: 120, sport: [], draussen: ["langlauf"] }, jetzt())] }), null); sim.S.neu();
  assert.equal(liste(sim, T[0]), "langlauf"); assert.ok(sim.plan(T[0]).plan[0].dauer <= 120, "Langlauf bleibt kurz"); assert.equal(alle(T).filter(hart).length, n0, "gleich viele harte Einheiten: " + alle(T).map((x) => x.id + (x.zone || "")));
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
  sim.S.uhr(W3, "09:00"); assert.equal(await N.speichern(X.eintrag(sa, { art: "langlauf", min: 90, zone: "z5" }, "2026-12-14T08:00:00.000Z"), N.am(sa)), null); sim.S.neu();
  assert.equal(liste(sim, sa, (x) => `${x.draussen} ${x.zone}`), "langlauf z5");
  sim.S.uhr(W3, "10:00"); assert.equal(await N.entfernen(sa), null); sim.S.neu();
  assert.ok(!TG.flatMap(plan).some((x) => x.art === "draussen")); assert.equal(rad(), vor);
});
test("Seite: Aktivität aus der Verfügbarkeit öffnen und ändern oder entfernen – N.am kennt sie; entfernt bleibt sie weg", async () => {
  const sim = await seite(), U = sim.win.V66UI, V = sim.win.V66, N = sim.win.V77UI, X = sim.win.V77, plan = (d) => sim.plan(d).plan;
  for (const fest of [false, true]) {
    if (fest) await eigene(sim);
    sim.S.uhr(W3, fest ? "09:00" : "07:30"); assert.equal(await U.planen(W3, { vf: [V.vfEintrag({ date: TG[1] }, { min: 150, sport: [], draussen: ["langlauf"] }, new sim.win.Date().toISOString())] }), null); sim.S.neu();
    assert.equal(N.am(TG[1]).art, "langlauf"); assert.equal(N.am(TG[1]).auto, true);
    sim.S.uhr(W3, fest ? "09:10" : "07:40"); assert.equal(await N.speichern(X.eintrag(TG[1], { art: "langlauf", min: 120, zone: "z3" }, new sim.win.Date().toISOString()), N.am(TG[1])), null); sim.S.neu();
    assert.equal(liste(sim, TG[1], (x) => `${x.draussen} ${x.dauer} ${x.zone}`), "langlauf 120 z3");
    sim.S.uhr(W3, fest ? "09:20" : "07:50"); assert.equal(await N.entfernen(TG[1]), null); sim.S.neu();
    assert.equal(plan(TG[1]).length, 0);
  }
});
