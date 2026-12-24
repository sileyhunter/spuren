/* V9.99.152: tagespille-1.0 (Silas 24.12.2026: Symbole auf Home «wie bei enduco oder so wie im Kalender»), verpasst-klar-1.0 («was macht die Seite, wenn ich etwas nicht erfüllen kann, es aber nicht lösche?»)
   und kurs-fest-1.0 (Schwimmkurs «für den Planer sperren»). Erfundener Athlet aus tests/sim/. */
"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const { simulator, addDays } = require("./sim/lauf.cjs");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8"), V83 = require("../js/v83.js"), WARUM = require("../js/warum.js");
const START = "2026-12-14", M = "2026-12-28", DI = "2026-12-29";

async function seite(kurs) {
  const sim = simulator({ start: START });
  if (kurs) {
    const e = sim.D.plan_einstellungen.find((x) => x.id === "pe-schwimm"), k = Object.assign({ kurs_von: DI, kurs_bis: "2027-03-30", kurs_nur: true }, kurs);
    if (e) Object.assign(e, k); else sim.D.plan_einstellungen.push(Object.assign({ id: "pe-schwimm", v: "planeinstellungen-1.0", hilfsmittel: [], pool: 25, stile: ["ruecken"], anfaenger: false, geaendert: "2026-12-01T08:00:00.000Z" }, k));
  }
  for (const f of ["js/v77-ui.js", "js/v78-ui.js"]) vm.runInContext(R(f), sim.win, { filename: f });
  await sim.tage(START, 14); sim.S.tag(M, "07:00"); sim.S.neu();
  return sim;
}
const pillen = (sim, mo) => [...sim.win.V78UI.pillen(mo).entries()].map(([ds, h]) => ({ ds, h, sym: (h.match(/class="k4-r-ic/g) || []).length, kug: (h.match(/class="k4-kugel/g) || []).length, weg: (h.match(/k4-r-ic weg/g) || []).length, voll: /k4-r-p voll/.test(h), frei: /k4-r-frei/.test(h) }));

test("tagespille-1.0: sieben Pillen, je Einheit Symbol und Kugel, freier Tag ohne Pille, Vergangenes gefüllt", async () => {
  const sim = await seite(), P = pillen(sim, M); assert.equal(P.length, 7); assert.deepEqual(P.map((p) => p.ds), Array.from({ length: 7 }, (_, i) => addDays(M, i)));
  for (const p of P) { const n = sim.plan(p.ds).plan.length; assert.equal(p.sym, Math.min(2, n), p.ds); assert.equal(p.kug, Math.min(3, n), p.ds); assert.equal(p.frei, n === 0, p.ds); assert.equal(p.voll, false, "kommende Tage nur mit Umriss"); assert.equal(p.weg, 0); }
  const V = pillen(sim, addDays(M, -7)).filter((p) => p.sym); assert.ok(V.length >= 5 && V.every((p) => p.voll), "vergangene Tage gefüllt"); assert.ok(V.every((p) => p.weg === 0), "alles gemacht: nichts blass");
});

test("tagespille-1.0: eine nicht gemachte Einheit steht nach dem Tag blass, am Tag selbst noch nicht; der Plan bleibt, nichts wird gelöscht", async () => {
  const sim = await seite(); let d = null;
  for (let i = 1; i < 7 && !d; i++) if (sim.plan(addDays(M, i)).plan.length === 2 && new Set(sim.plan(addDays(M, i)).plan.map((e) => e.sport)).size === 2) d = addDays(M, i);
  assert.ok(d, "ein Tag mit zwei Sportarten"); let von = M; while (von < d) { await sim.tage(von, 1); von = addDays(von, 1); }
  const [a, b] = sim.plan(d).plan, vorher = sim.plan(d).plan.map((e) => e.titel);
  await sim.tage(d, 1, { ausfuehren: () => [{ sport: b.sport, min: b.dauer, tss: 50 }] });
  assert.equal(pillen(sim, M).find((p) => p.ds === d).weg, 0, "am selben Tag noch offen, nicht verpasst");
  sim.S.tag(addDays(d, 1), "07:00"); sim.S.neu();
  const p = pillen(sim, M).find((x) => x.ds === d); assert.equal(p.weg, 1, `${a.titel} steht blass`); assert.equal(p.sym, 2); assert.deepEqual(sim.plan(d).plan.map((e) => e.titel), vorher, "die Einheit bleibt im Plan stehen");
});

test("tagespille-1.0: Home und Kalender zeichnen mit derselben Funktion", () => {
  const h = R("js/v6-heute.js"), k = R("js/v78-ui.js"), css = R("css/v6.css");
  assert.match(h, /V78UI\.pillen\(mo, KK\)/); assert.ok(!/hauptZone|wl-pille/.test(h)); assert.match(k, /const pille = tagesPille\(d, zs\);/); assert.match(k, /out\.set\(ds, tagesPille\(/);
  assert.ok(!/\.wl-pille|\.wl-pu\b|\.wl-ic\b/.test(css), "alte Kästchen sind weg"); assert.match(css, /\.k4-r-ic\.weg, \.k4-kugel\.weg \{ opacity/);
});

test("verpasst-klar-1.0: ohne guten Platz sagt der Coach, dass nichts zu tun ist; die Kalenderzeile sagt «nicht erfasst»", () => {
  const s = R("js/v83.js"); assert.match(s, /kein guter Platz dafür\. Du musst nichts nachholen und nichts löschen, der Plan geht normal weiter\./); assert.ok(!/passt kein Platz/.test(s)); assert.equal(typeof V83.ausgefallen, "function");
  const k = R("js/v78-ui.js"); assert.match(k, /weg = d\.ds < heute\(\) && !erl/); assert.match(k, /weg \? "nicht erfasst"/); assert.match(R("css/v6.css"), /\.k4-e\.verpasst \.k4-ez \.k4-q \{ display: inline/);
});

test("kurs-fest-1.0: der Kurs steht jeden Dienstag im Block; Zeiten, «Anpassen» und Coach lassen ihn stehen, löschen kannst nur du", async () => {
  const sim = await seite({}), V66 = sim.win.V66, U = sim.win.V66UI, jetzt = () => new sim.win.Date().toISOString();
  const kurs = () => sim.plan(DI).plan.filter((e) => e.id === "schwimm_kurs"), dauer = kurs()[0] && kurs()[0].dauer; assert.equal(kurs().length, 1);
  const steht = (was) => { assert.equal(kurs().length, 1, was); assert.equal(kurs()[0].dauer, dauer, was); assert.ok(!sim.plan(DI).plan.some((e) => ["rad", "lauf"].includes(e.sport)), was + ": an Kurstagen nur Schwimmen"); };
  steht("Vorschlag");
  assert.equal(await U.planen(M, { vf: [V66.vfEintrag({ date: "2026-12-30" }, { min: 45, sport: null }, jetzt()), V66.vfEintrag({ date: "2027-01-02" }, { min: 60, sport: null }, jetzt())] }), null); sim.S.neu(); steht("weniger Zeit an anderen Tagen");
  assert.equal(await sim.aendern(M, { art: "umplanen" }), null); steht("Anpassen");
  for (const v of (sim.win.V83UI.pruefen() || {}).vorschlaege || []) { assert.notEqual(v.uid, kurs()[0].uid); await sim.win.V83UI.annehmen(v.id, 0); } sim.S.neu(); steht("Coach");
  assert.equal(sim.plan(addDays(DI, 7)).plan.filter((e) => e.id === "schwimm_kurs").length, 1, "auch in der Woche danach");
  assert.equal(await sim.aendern(M, { art: "entfernen", date: DI, uid: kurs()[0].uid }), null); assert.equal(kurs().length, 0, "von Hand gelöscht (Kurs fällt aus)");
  assert.equal(await sim.aendern(M, { art: "umplanen" }), null); assert.equal(kurs().length, 0, "bleibt gelöscht"); assert.equal(sim.plan(addDays(DI, 7)).plan.filter((e) => e.id === "schwimm_kurs").length, 1, "nur dieser Dienstag");
});

test("kurs-fest-1.0: Schloss im Kalender, «Gesperrt» im Briefing, Grund im «Warum?»-Blatt", () => {
  assert.match(R("js/v78-ui.js"), /zu = e\.gesperrt \|\| e\.art === "kurs"/); const v = R("js/v73-ui.js");
  assert.match(v, /e\.art === "kurs" && !gesperrt \? `<span class="v73-chip still"/); assert.match(v, /X\.e\.art === "kurs" \? "fester Termin · Planeinstellungen"/);
  assert.match(R("js/warum.js"), /Die Seite verschiebt, kürzt und streicht ihn nicht\./); assert.ok(WARUM);
});
