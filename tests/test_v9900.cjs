/* V9.90.0 trainingslager-1.0 (Silas 7.12.2026: «du kannst das mit dem Trainingslager planen»): ein Zeitraum mit mehr Umfang in den Planeinstellungen. Der Plan hebt die Stunden der
   Lagerwochen an (Standard 130 %, die ersten 7 Lagertage voll, danach die Hälfte des Zuschlags, höchstens 20 h), gibt den Lagertagen Zeit für alle Sportarten, lässt die Erholung im Lager
   entfallen und plant danach eine Erholungswoche (ab 5 Lagertagen). Taper-, B-Rennen- und Rennwochen bekommen keinen Zuschlag. Alles im Simulator mit erfundenem Athleten. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const V75 = require("../js/v75.js");
const V66 = require("../js/v66.js");
const { simulator, addDays } = require("./sim/lauf.cjs");

const START = "2026-11-30", W3 = "2026-12-14";
const d = (i) => addDays(W3, i);
const R = (f) => fs.readFileSync(require("node:path").join(__dirname, "..", f), "utf8");
const neu = async () => { const sim = simulator({ start: START }); await sim.tage(START, 14); sim.S.tag(W3, "07:00"); return sim; };
const lager = (sim, L) => { sim.D.plan_einstellungen = (sim.D.plan_einstellungen || []).filter((x) => x.id !== "pe-lager"); if (L) sim.D.plan_einstellungen.push(V75.eintrag("pe-lager", L, "2026-12-14T07:00:00Z", null)); sim.S.neu(); };
const woche = (sim, mo) => { const K = sim.S.kontext(mo), w = K.w; return { phase: w.phase, erh: !!w.erholung, taper: !!w.taper, hinweise: w.hinweise || [], std: w.stunden,
  tage: w.tage.map((t) => ({ date: t.date, rennen: !!t.rennen, E: (t.einheiten || []).filter((e) => e.art !== "mobility") })) }; };
const minuten = (w) => w.tage.reduce((s, t) => s + t.E.filter((e) => ["rad", "lauf", "schwimm"].includes(e.sport)).reduce((x, e) => x + (e.dauer || 0), 0), 0);
const kurz = (w) => JSON.stringify(w.tage.map((t) => t.E.map((e) => `${e.sport}:${e.titel || e.art}:${e.dauer}`).join("|")));

test("V75.pruefen: Trainingslager 3–28 Tage, Umfang 110–160 in 5er-Schritten, beide leer = keines", () => {
  const ok = (e) => V75.pruefen(Object.assign({ id: "pe-lager" }, e));
  assert.equal(ok({ von: "2027-02-13", bis: "2027-02-28", umfang: 130 }), null);
  assert.equal(ok({ von: "2027-02-13", bis: "2027-02-28" }), null, "ohne Umfang gilt der Standard");
  assert.equal(ok({ von: null, bis: null }), null);
  assert.match(ok({ von: "2027-02-13", bis: "2027-02-14" }), /mindestens 3 Tage/);
  assert.match(ok({ von: "2027-02-01", bis: "2027-03-01" }), /höchstens 28 Tage/);
  assert.match(ok({ von: "2027-02-13", bis: null }), /von und bis/);
  assert.match(ok({ von: "2027-03-05", bis: "2027-03-01" }), /liegt vor/);
  for (const u of [105, 165, 133, "130", true]) assert.match(ok({ von: "2027-02-13", bis: "2027-02-20", umfang: u }), /Umfang 110–160/);
  assert.equal(V75.einstellungen([V75.eintrag("pe-lager", { von: "2027-02-13", bis: "2027-02-20" }, "2026-12-14T07:00:00Z")], []).lager[0].umfang, 130);
});

test("V75.lagerWochen: Zuschlag je Woche aus den Lagertagen, Erholung im Lager entfällt, danach Erholungswoche, nie zwei Erholungswochen hintereinander", () => {
  const W = []; let m = "2027-02-01";
  for (let i = 0; i < 10; i++) { W.push({ woche: m, phase: "Aufbau", erholung: i === 2 || i === 6 }); m = addDays(m, 7); }
  const r = V75.lagerWochen(W, { von: "2027-02-13", bis: "2027-02-28", umfang: 130 });
  const f = (mo) => r.info.get(mo);
  assert.equal(f("2027-02-08").tage, 2); assert.ok(Math.abs(f("2027-02-08").faktor - (1 + 0.3 * 2 / 7)) < 1e-9, "2 Tage voll");
  assert.ok(Math.abs(f("2027-02-15").faktor - (1 + 0.3 * (5 + 2 * 0.5) / 7)) < 1e-9, "5 volle und 2 halbe Tage");
  assert.ok(Math.abs(f("2027-02-22").faktor - (1 + 0.3 * 0.5)) < 1e-9, "ganze Woche mit halbem Zuschlag");
  assert.equal(f("2027-03-01").art, "nach");
  const E = (mo) => r.wochen.find((w) => w.woche === mo).erholung;
  assert.equal(E("2027-02-15"), false, "die Erholungswoche im Lager entfällt"); assert.equal(E("2027-03-01"), true, "danach Erholung"); assert.equal(E("2027-03-08"), false);
  // kurzes Lager (3 Tage): Zuschlag, aber keine Erholungswoche danach
  const k = V75.lagerWochen(W, { von: "2027-02-19", bis: "2027-02-21", umfang: 130 });
  assert.equal([...k.info.values()].some((x) => x.art === "nach"), false);
  // ohne Lager oder ungültig: unverändert
  assert.equal(V75.lagerWochen(W, null).wochen, W); assert.equal(V75.lagerWochen(W, { von: "2027-02-13", bis: "2027-02-14" }).info.size, 0);
  // Taper und B-Rennen: kein Zuschlag
  const T = [{ woche: "2027-02-08", phase: "Taper", erholung: false }, { woche: "2027-02-15", phase: "B-Rennen", erholung: false }];
  const t = V75.lagerWochen(T, { von: "2027-02-09", bis: "2027-02-20", umfang: 130 });
  assert.equal(t.info.get("2027-02-08").faktor, 1); assert.equal(t.info.get("2027-02-15").faktor, 1);
});

test("V75.rampe: Stunden mit Lagerzuschlag, nie über 20 h; nach dem Lager 65 %; ohne Lager unverändert", () => {
  const W = []; let m = "2027-02-01";
  for (let i = 0; i < 8; i++) { W.push({ woche: m, phase: "Aufbau", erholung: false }); m = addDays(m, 7); }
  const basis = { schwimm: { h: 3 }, rad: { h: 5 }, lauf: { h: 4 } };
  const ohne = V75.rampe(W, basis, 14, 100), mit = V75.rampe(W, basis, 14, 100, null, { von: "2027-02-15", bis: "2027-02-21", umfang: 130 });
  const i = W.findIndex((w) => w.woche === "2027-02-15");
  assert.ok(mit[i].summe > ohne[i].summe * 1.25 && mit[i].summe <= 20, `Lagerwoche ${mit[i].summe} gegen ${ohne[i].summe}`);
  assert.deepEqual(mit[i].lager && { a: mit[i].lager.art, t: mit[i].lager.tage }, { a: "lager", t: 7 });
  assert.equal(mit[i + 1].erholung, true); assert.ok(Math.abs(mit[i + 1].summe - ohne[i + 1].summe * 0.65) < 0.51, "Erholungswoche danach 65 %");
  assert.equal(mit[0].summe, ohne[0].summe);
  const gross = V75.rampe(W, { schwimm: { h: 3 }, rad: { h: 6 }, lauf: { h: 4 } }, 17, 100, null, { von: "2027-02-15", bis: "2027-02-21", umfang: 160 });
  assert.ok(gross[i].summe <= 20 && gross[i].summe >= 19.5, "auf 20 h begrenzt: " + gross[i].summe);
  assert.deepEqual(V75.rampe(W, basis, 14, 100, null, null).map((r) => r.summe), ohne.map((r) => r.summe));
});

test("Plan im Simulator: Lagerwoche mit mehr Umfang und Zeit an allen Tagen, danach Erholungswoche; Lager entfernen stellt den alten Plan wieder her", async () => {
  const sim = await neu(), W = 12, vor = []; for (let i = 0; i < W; i++) vor.push(kurz(woche(sim, d(7 * i))));
  const m0 = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => minuten(woche(sim, d(7 * i))));
  lager(sim, { von: d(26), bis: d(34), umfang: 130 });               // Sa 9.1. bis So 17.1.
  const lw = woche(sim, d(28)), nach = woche(sim, d(35));
  assert.ok(minuten(lw) > m0[4] * 1.12, `Lagerwoche ${minuten(lw)} gegen ${m0[4]} min`);
  assert.ok(lw.hinweise.some((h) => /Trainingslager \(7 Tage in dieser Woche\): \+\d+ % Umfang/.test(h)), lw.hinweise.join(" | "));
  assert.ok(lw.tage.filter((t) => t.E.some((e) => ["rad", "lauf", "schwimm"].includes(e.sport))).length >= 6, "Training an mindestens 6 Tagen");
  assert.equal(nach.erh, true); assert.ok(nach.hinweise.some((h) => /Erholungswoche nach dem Trainingslager/.test(h)), nach.hinweise.join(" | "));
  lager(sim, null);
  for (let i = 0; i < W; i++) assert.equal(kurz(woche(sim, d(7 * i))), vor[i], "Woche " + i + " wie vor dem Lager");
});

test("Lager über einer Erholungswoche: die Erholung entfällt im Lager, die Woche danach wird Erholung, keine zwei Erholungswochen hintereinander", async () => {
  const sim = await neu();
  assert.equal(woche(sim, d(7)).erh, true, "Ausgangslage: Woche vom 21.12. ist Erholung");
  lager(sim, { von: d(10), bis: d(16), umfang: 130 });               // Do 24.12. bis Mi 30.12.
  assert.equal(woche(sim, d(7)).erh, false, "Lagerwoche ist keine Erholung");
  assert.equal(woche(sim, d(14)).erh, false);
  assert.equal(woche(sim, d(21)).erh, true, "danach Erholung");
  for (let i = 0; i < 8; i++) assert.ok(!(woche(sim, d(7 * i)).erh && woche(sim, d(7 * i + 7)).erh), `keine zwei Erholungswochen hintereinander (${i})`);
});

test("Lager in der Rennwoche: kein Zuschlag, das Rennen geht vor", async () => {
  const sim = await neu(), B = sim.D.config.races.find((r) => r.prio === "B");
  const mo = V75.lagerWochen ? addDays(B.date, -((new Date(B.date + "T12:00:00Z").getUTCDay() + 6) % 7)) : null;
  const ohne = woche(sim, mo);
  lager(sim, { von: addDays(mo, -2), bis: addDays(mo, 6), umfang: 150 });
  const mit = woche(sim, mo);
  assert.ok(minuten(mit) <= minuten(ohne), `Rennwoche nicht länger: ${minuten(mit)} gegen ${minuten(ohne)}`);
  assert.ok(mit.hinweise.some((h) => /Rennwoche: kein Zuschlag/.test(h)) || !mit.hinweise.some((h) => /\+\d+ % Umfang/.test(h)), mit.hinweise.join(" | "));
});

test("Ohne kommendes Rennen: Zuschlag im Lager und Erholungswoche danach (Woche allein gerechnet)", async () => {
  const sim = await neu(); sim.D.config.races = []; sim.S.neu();
  const mo0 = d(0), ohne = minuten(woche(sim, mo0));
  lager(sim, { von: mo0, bis: addDays(mo0, 6), umfang: 140 });
  const lw = woche(sim, mo0), nach = woche(sim, d(7));
  assert.ok(minuten(lw) > ohne * 1.2, `Lagerwoche ${minuten(lw)} gegen ${ohne}`);
  assert.equal(nach.erh, true); assert.ok(minuten(nach) < ohne * 0.8, `Erholung ${minuten(nach)}`);
});

test("V66.mitLager: Lagertage ohne Begrenzung, «kein Training» und ein Tag mit eigenem Eintrag gehen vor", () => {
  const vf = V66.verfuegbarkeit([
    { id: "vf-wt-3", art: "wochentag", wt: 3, min: 60, sport: ["rad"], geaendert: "2026-12-01T08:00:00Z" },
    { id: "vf-2027-01-13", art: "tag", date: "2027-01-13", min: 0, sport: null, geaendert: "2026-12-01T08:00:00Z" },
    { id: "vf-2027-01-14", art: "tag", date: "2027-01-14", min: 90, sport: ["lauf"], geaendert: "2026-12-01T08:00:00Z" }]);
  const f = V66.mitLager(vf, { von: "2027-01-11", bis: "2027-01-17" });
  assert.equal(f("2027-01-06").min, 60, "vor dem Lager unverändert");
  assert.deepEqual([f("2027-01-12").min, f("2027-01-12").sport, f("2027-01-12").lager], [null, null, true], "Mittwoch im Lager: offen, alle Sportarten");
  assert.equal(f("2027-01-13").min, 0, "kein Training bleibt");
  assert.deepEqual([f("2027-01-14").min, f("2027-01-14").sport], [90, ["lauf"]], "eigener Eintrag für das Datum bleibt");
  assert.equal(f("2027-01-18"), vf("2027-01-18")); assert.equal(f.lagerTag("2027-01-17"), true); assert.equal(f.lagerTag("2027-01-18"), false);
  assert.equal(V66.mitLager(vf, null), vf);
});

test("Version und Doku: V9.90.0 in CHANGELOG, offene Punkte, Anleitung, Testliste, Cache-Name", () => {
  assert.equal(V75.VERSIONS.lager, "trainingslager-1.1");          // 1.1 V9.92.0: mehrere Lager
  assert.match(R("CHANGELOG.md"), /## V9\.90\.0 · 07\.12\.2026 · Trainingslager in den Planeinstellungen \(trainingslager-1\.0\)/);
  assert.match(R("docs/offen-nach-v55.md"), /\n295\./);
  assert.match(R("docs/anleitung/plan.md"), /trainingslager-1\.0/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.90\.0 \(Trainingslager/);
  assert.match(R("CLAUDE.md"), /tests\/test_v9900\.cjs/);
  assert.match(R("sw.js"), /const CACHE = "notebook-v99[0-9]{2,3}-[a-z-]+-2026-12-(?:0[789]|1[01234])"/);
  assert.match(R("js/v75-ui.js"), /data-pe="lager"/); assert.match(R("tools/merge_daily.py"), /pe-lager/);
  assert.doesNotMatch(R("tests/test_v9900.cjs"), /SPUREN_PW\s*=\s*\S+/);
});
