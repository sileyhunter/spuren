/* V9.99.143 grosser-tag-1.0 (Silas 23.12.2026: «ich schaue spontan, ob ich den Everesting mache»): nach einem sehr grossen Tag fragt die Seite, ob sie die nächsten Tage locker planen soll. Vorher blieb nach 10 h Rad am
   Montag das VO2max-Training am Dienstag stehen und der Coach wollte den Lauf am Freitag verlängern. Dazu hinweise-woche-1.0. Alles erfunden. */
"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), vm = require("node:vm"), path = require("node:path");
const V64 = require("../js/v64.js"), V66 = require("../js/v66.js"), V83 = require("../js/v83.js"), R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const MO = "2027-02-08", D = (i) => V64.addDays(MO, i), EH = (id, dauer, x) => Object.assign(V66.einheit({ vorlage: id, dauer, quelle: "vorschlag" }, { phase: "Aufbau", css_s: 120 }), x || {});
const akt = (i, h, tss, sport) => ({ date: D(i), sport: sport || "rad", dur: h * 3600, mv: h * 3600, tss });

test("Erkennen: ab 6 h oder TL 300 zwei lockere Tage, ab 9 h oder TL 450 vier; mehrere Einheiten zählen zusammen; Kraft, normale lange Tage und A-/B-Rennen nicht", () => {
  const f = (L, heute, rennen) => V66.grosserTag({ heute: heute || D(1), aktivitaeten: L, rennen: rennen || [] }), kurz = (g) => g && [g.tag, g.stufe, g.bis];
  assert.deepEqual(kurz(f([akt(0, 10, 480)])), [D(0), "riesig", D(4)]); assert.deepEqual(kurz(f([akt(0, 6.2, 260, "ski")])), [D(0), "gross", D(2)]); assert.deepEqual(kurz(f([akt(0, 4, 200), akt(0, 2, 110, "lauf")])), [D(0), "gross", D(2)]);
  assert.equal(f([akt(0, 4.5, 240)]), null); assert.equal(f([akt(0, 7, 350, "kraft")]), null); assert.equal(f([]), null); assert.equal(f(null), null);
  assert.equal(f([akt(0, 10, 480)], D(5)), null, "nach dem letzten lockeren Tag vorbei"); assert.ok(f([akt(0, 10, 480)], D(4))); assert.ok(f([akt(0, 10, 480)], D(0)), "schon am Abend desselben Tages");
  for (const p of ["A", "B"]) assert.equal(f([akt(0, 10, 480)], D(1), [{ date: D(0), prio: p }]), null); assert.ok(f([akt(0, 10, 480)], D(1), [{ date: D(0), prio: "C" }]));
});
const woche = () => [[], [EH("lauf_vo2_5x3", 50), EH("schwimm_css_300", 50)], [EH("rad_locker", 90)], [EH("rad_vo2_4x5", 60), EH("schwimm_locker", 40)], [EH("lauf_locker", 60)], [EH("rad_lang", 210)], [EH("lauf_lang", 95)]].map((L, i) => ({ date: D(i), einheiten: L }));
const minuten = (t) => t.einheiten.reduce((n, e) => n + e.dauer, 0), G = { tag: D(0), stufe: "riesig", bis: D(4) };
test("Danach: an den lockeren Tagen nichts Hartes und nichts Langes, höchstens 40, 45, 60, 60 min; an den ersten zwei Tagen kein Laufen; die lange Ausfahrt der Woche ist gemacht; der lange Lauf wird kürzer", () => {
  const vor = woche(), r = V66.nachGross(vor, G, { phase: "Aufbau", css_s: 120 }), T = r.tage, max = [40, 45, 60, 60];
  max.forEach((m, k) => { const t = T[k + 1]; assert.ok(minuten(t) <= m, `${t.date}: ${minuten(t)}`); assert.ok(t.einheiten.every((e) => e.art === "locker" || e.art === "erholung" || e.sport === "schwimm"), JSON.stringify(t.einheiten.map((e) => e.id))); assert.ok(!t.einheiten.some((e) => V66.hart(e))); });
  assert.ok(!T[1].einheiten.concat(T[2].einheiten).some((e) => e.sport === "lauf")); assert.ok(T[5].einheiten.every((e) => e.art !== "lang" && e.dauer <= 75)); assert.deepEqual(T[6].einheiten.map((e) => [e.id, e.dauer]), [["lauf_lang", 75]]);
  assert.ok(r.geaendert.length >= 5); assert.equal(JSON.stringify(V66.nachGross(T, G, {}).tage.map((t) => t.einheiten.map((e) => e.id + e.dauer))), JSON.stringify(T.map((t) => t.einheiten.map((e) => e.id + e.dauer))), "zweimal ändert nichts mehr");
  assert.equal(JSON.stringify(vor.map(minuten)), JSON.stringify(woche().map(minuten)), "die Eingabe bleibt");
});
test("Grosser, nicht riesiger Tag: nur zwei Tage locker; ab dem dritten bleibt die Woche, auch die harten Einheiten; Eigenes, Tests, Kurs, feste Tage und Rennen bleiben immer", () => {
  const r = V66.nachGross(woche(), { tag: D(0), stufe: "gross", bis: D(2) }, {}); assert.ok(!r.tage[1].einheiten.some((e) => V66.hart(e))); assert.deepEqual(r.tage[3].einheiten.map((e) => e.id), ["rad_vo2_4x5", "schwimm_locker"]); assert.deepEqual(r.tage[6].einheiten.map((e) => e.dauer), [95]);
  const w = woche(); w[1].einheiten = [EH("lauf_vo2_5x3", 50, { quelle: "eigen" }), EH("schwimm_kurs", 70)]; w[2].fest = true; w[3].einheiten = [EH("rad_vo2_4x5", 60, { gesperrt: true })]; const x = V66.nachGross(w, G, {});
  assert.deepEqual(x.tage[1].einheiten.map((e) => e.id), ["lauf_vo2_5x3", "schwimm_kurs"]); assert.deepEqual(x.tage[2].einheiten.map((e) => e.dauer), [90]); assert.deepEqual(x.tage[3].einheiten.map((e) => e.id), ["rad_vo2_4x5"]);
  assert.equal(V66.nachGross(woche(), null, {}).geaendert.length, 0);
});
test("Über die Wochengrenze: ein riesiger Samstag macht Montag bis Mittwoch der neuen Woche locker; deren lange Ausfahrt bleibt", () => {
  const r = V66.nachGross(woche(), { tag: D(-2), stufe: "riesig", bis: D(2) }, {}); assert.ok(!r.tage[1].einheiten.some((e) => V66.hart(e))); assert.equal(minuten(r.tage[2]) <= 60, true); assert.deepEqual(r.tage[5].einheiten.map((e) => e.dauer), [210]); assert.deepEqual(r.tage[3].einheiten.map((e) => e.id), ["rad_locker", "schwimm_locker"], "gross-ohne-hart-1.0 (V9.99.153): am 5. Tag noch nichts Hartes an Land");
});

/* ---------------- ganze Seite ---------------- */
const { simulator, addDays } = require("./sim/lauf.cjs"), START = "2026-12-14", M = "2026-12-28", T = Array.from({ length: 7 }, (_, i) => addDays(M, i));
const seite = async () => { const sim = simulator({ start: START }); vm.runInContext(R("js/v77-ui.js"), sim.win, { filename: "js/v77-ui.js" }); await sim.tage(START, 14); sim.S.tag(M, "07:00"); return sim; };
const everesting = (sim) => { sim.aktivitaet(M, "rad", 600, 480, { hm: 8848, name: "Grosser Tag" }); sim.S.neu(); }, text = (sim) => JSON.stringify(T.map((d) => sim.plan(d).plan.map((e) => e.id + e.dauer)));
const morgen = (sim, d) => { sim.S.tag(d, "07:00"); sim.D.days.push({ date: d, hrv: 70, rhr: 48, sleepScore: 80 }); sim.S.neu(); };
test("Seite: am Tag danach fragt die Karte und nennt, was sich ändert; beim Zeichnen ändert sich nichts; «Plan lassen» blendet sie aus; «Locker planen» macht vier lockere Tage; ↶ bringt alles zurück; spätere Änderungen holen nichts Hartes zurück", async () => {
  const sim = await seite(), N = sim.win.V74UI, U = sim.win.V66UI, K = () => sim.S.kontext(M); assert.equal(N.grossKarte(M, K()), "", "ohne grossen Tag keine Karte");
  everesting(sim); morgen(sim, T[1]); const t0 = text(sim), h = N.grossKarte(T[1], K()); assert.match(t0, /vo2/);
  assert.match(h, /Grosser Tag gestern: 10 h/); assert.match(h, /VO2max/); assert.match(h, /Plan lassen/); assert.match(h, /Locker planen/); assert.equal(text(sim), t0);
  assert.equal(await N.grossPlanen(), null); sim.S.neu(); const L = T.map((d) => sim.plan(d).plan), was = text(sim); [40, 45, 60, 60].forEach((m, k) => assert.ok(L[k + 1].filter((e) => e.id !== "schwimm_kurs").reduce((n, e) => n + e.dauer, 0) <= m, was));
  assert.ok(!L.flat().some((e) => /vo2/.test(e.id)) && !L.flat().some((e) => e.id === "rad_lang"), was); assert.equal(N.grossKarte(T[1], K()), "", "danach keine Karte mehr");
  assert.equal(await U.rueckgaengig(), null); sim.S.neu(); assert.equal(text(sim), t0, "↶ bringt die Woche zurück"); assert.ok(N.grossKarte(T[1], K()), "und die Frage");
  assert.equal(await N.grossPlanen(), null); sim.S.neu(); assert.equal(text(sim), was);
  assert.equal(await U.planen(M, { vf: [sim.win.V66.vfEintrag({ date: T[5] }, { min: 240, sport: null }, new sim.win.Date().toISOString())] }), null); sim.S.neu(); assert.ok(!/vo2|rad_lang/.test(text(sim)), text(sim));
});
test("Seite: solange die Tage locker sein sollten, schlägt der Coach weder Verlängern noch Nachholen vor, auch wenn du den Plan lässt; die Ampel stellt nach «Locker planen» nicht zusätzlich auf Erholung um", async () => {
  const lage = { heute: T[2], tage: [], aktivitaeten: [], gross: { tag: M, stufe: "riesig", bis: T[4] } }; assert.ok(V83.VERSIONS.gross); assert.match(R("js/v83-ui.js"), /gross:/); assert.doesNotThrow(() => V83.pruefen(lage));
  const sim = await seite(); everesting(sim);
  for (const d of T.slice(1, 5)) { morgen(sim, d); const V = sim.win.V83UI.pruefen ? sim.win.V83UI.pruefen() : null, L = sim.win.V83UI.lage ? sim.win.V83.pruefen(sim.win.V83UI.lage()) : V; assert.ok(L, "Coach-Lage"); assert.ok(!L.vorschlaege.some((x) => ["umfang", "ausgefallen", "nachholen", "ueberschuss"].includes(x.anlass)), d + " " + JSON.stringify(L.vorschlaege.map((x) => x.titel))); }
  assert.match(R("js/v74-ui.js"), /K\.w\.gross/);
});
test("Seite: ein riesiger Sonntag – am Montag darauf gilt die Frage für die neue Woche; ein riesiger Samstag macht auch die nicht gespeicherte Folgewoche locker", async () => {
  const sim = await seite(), N = sim.win.V74UI, So = T[6], Mo = addDays(M, 7), hart = (d) => sim.plan(d).plan.some((e) => /vo2|z3o|lang/.test(e.id)), min = (d) => sim.plan(d).plan.filter((e) => e.id !== "schwimm_kurs").reduce((n, e) => n + e.dauer, 0);
  await sim.tage(M, 5); sim.aktivitaet(T[5], "rad", 600, 480, {}); sim.S.tag(T[5], "21:00"); sim.S.neu(); assert.match(N.grossKarte(T[5], sim.S.kontext(M)), /Grosser Tag heute/); assert.equal(await N.grossPlanen(), null); sim.S.neu();
  assert.equal(sim.win.V64UI.planEintrag(M).gross.tag, T[5]); assert.ok(min(So) <= 40, String(min(So))); [Mo, addDays(Mo, 1), addDays(Mo, 2)].forEach((d, k) => { assert.ok(!hart(d), d + JSON.stringify(sim.plan(d).plan.map((e) => e.id))); assert.ok(min(d) <= [45, 60, 60][k], d); });
  const s2 = await seite(), N2 = s2.win.V74UI; await s2.tage(M, 6); s2.aktivitaet(So, "rad", 600, 480, {}); s2.S.tag(Mo, "07:00"); s2.S.neu(); const h = N2.grossKarte(Mo, s2.S.kontext(Mo));
  if (h) { assert.equal(await N2.grossPlanen(), null); s2.S.neu(); assert.equal(s2.win.V64UI.planEintrag(Mo).gross.tag, So); }
  for (let k = 0; k < 4; k++) { const d = addDays(Mo, k), P = s2.plan(d).plan; assert.ok(!P.some((e) => /vo2|z3o|lang/.test(e.id)), d + JSON.stringify(P.map((e) => e.id))); }
});
test("Hinweise unter der Woche: bei einer selbst geänderten Woche stehen die des ursprünglichen Vorschlags zugeklappt und so benannt (hinweise-woche-1.0)", () => {
  assert.match(R("js/v64-ui.js"), /w\.bearbeitet \? `<details[^`]*>[^`]*Hinweise zum ursprünglichen Vorschlag/);
});
test("Doku und Version", () => {
  assert.equal(V66.VERSIONS.gross, "grosser-tag-1.0"); for (const f of ["CHANGELOG.md", "docs/anleitung/plan.md", "js/wissen.js"]) assert.ok(R(f).includes("grosser-tag-1.0"), f);
});
