/* V9.99.146: Funde aus ganzen durchgespielten Monaten (Silas 23.12.2026: «kannst du noch weitere Fehler finden? indem du verschiedene Szenarien durchspielst»). Je Fund ein Test, am Schluss vier Läufe der Simulation.
   Alles erfunden. Andere Wurzel zum Gegenprüfen: MONATE_WURZEL=<Ordner> node --test tests/test_monate.cjs */
"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), path = require("node:path"), fs = require("node:fs"), vm = require("node:vm");
const W = process.env.MONATE_WURZEL || path.join(__dirname, ".."), R = (f) => require(path.join(W, f));
const V62 = R("js/v62.js"), V64 = R("js/v64.js"), V66 = R("js/v66.js"), V74 = R("js/v74.js"), V83 = R("js/v83.js"), { simulator, addDays } = R("tests/sim/lauf.cjs"), PR = R("tests/sim/plan-regeln.cjs");
const MO = "2027-01-11", TG = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(MO, i)), E = (id, d, x) => Object.assign(V64.einheit(id, { d, phase: "Aufbau", css_s: 125 }), x || {});
const woche = (P) => TG.map((date, i) => ({ date, wt: i + 1, ruhetag: !(P[i] || []).length, einheiten: (P[i] || []).map(([id, d]) => E(id, d)) }));
const verf = (L) => (d) => { const x = L[TG.indexOf(d)]; return x == null ? null : { min: x, sport: x ? null : [], quelle: "tag" }; };
const kern = (r) => r.tage.map((t) => t.einheiten.map((e) => e.id + e.dauer).join("+")), text = (r) => V66.verteilText(r.protokoll).join(" | ");

/* ---------------- Verteilen ---------------- */
test("doppel-land-1.0: neben der langen Ausfahrt steht nie eine zweite Ausfahrt, neben dem langen Lauf kein zweiter Lauf; zwei kurze derselben Sportart bleiben möglich", () => {
  const r = V66.verteilen(woche({ 2: [["rad_locker", 75]], 4: [["lauf_locker", 45]], 5: [["rad_lang", 180]], 6: [["lauf_lang", 90]] }), verf([0, 0, 0, 0, 0, 150, 90]), {});
  for (const t of r.tage) for (const sp of ["rad", "lauf"]) { const X = t.einheiten.filter((e) => e.sport === sp && e.art !== "koppel"); assert.ok(X.length <= 1 || !X.some((e) => e.art === "lang"), `${t.date}: ${kern(r)}`); }
});
test("koppel-mit-rad-1.0: ein Koppellauf ohne Rad-Einheit am Tag entfällt", () => {
  const r = V66.verteilen(woche({ 5: [["lauf_koppel", 30]], 6: [["lauf_lang", 80]] }), verf([0, 60, 60, 60, 60, 200, 120]), {}); assert.ok(!kern(r).join().includes("lauf_koppel"), String(kern(r)));
});
test("zwei-lange-1.0: der lange Lauf steht nicht neben der langen Ausfahrt – er tauscht mit dem lockeren Lauf; ist kein anderer Tag frei, wird er kurz und locker", () => {
  const P = { 3: [["lauf_locker", 45]], 5: [["rad_lang", 200]], 6: [["lauf_lang", 90]] }, r = V66.verteilen(woche(P), verf([0, 0, 0, 120, 0, 300, 0]), {});
  const beide = (x) => x.tage.some((t) => t.einheiten.some((e) => e.sport === "rad" && e.art === "lang") && t.einheiten.some((e) => e.sport === "lauf" && e.art === "lang"));
  assert.ok(!beide(r), String(kern(r))); assert.ok(kern(r)[3].includes("lauf_lang90"), String(kern(r))); assert.match(text(r), /nicht am Tag der langen Ausfahrt/);
  const k = V66.verteilen(woche({ 5: [["rad_lang", 200]], 6: [["lauf_lang", 90]] }), verf([0, 0, 0, 0, 0, 300, 0]), {}); assert.ok(!beide(k), String(kern(k)));
  assert.deepEqual(k.tage[5].einheiten.filter((e) => e.sport === "lauf").map((e) => [e.id, e.dauer]), [["lauf_locker", 45]]); assert.match(text(k), /nicht lang neben der langen Ausfahrt/);
});
test("eigener-tag-zuerst-1.0: hat der Samstag 2 h, bleibt dort eine Grundlage – die lange Ausfahrt verdrängt nicht die FatMax-Einheit am Mittwoch und lässt den Samstag leer", () => {
  const r = V66.verteilen(woche({ 2: [["rad_fatmax", 75]], 5: [["rad_lang", 165]], 6: [["lauf_lang", 80]] }), verf([0, 0, 150, 0, 0, 120, 120]), {});
  assert.ok(r.tage[5].einheiten.some((e) => e.sport === "rad" && e.dauer === 120), String(kern(r))); assert.ok(r.tage[2].einheiten.some((e) => e.id === "rad_fatmax"), String(kern(r)));
});

/* ---------------- Dauer, Festhalten ---------------- */
const ctx = (heute, W0) => ({ heute, montag: MO, vorschlag: (d) => (W0.find((t) => t.date === d) || { einheiten: [] }).einheiten, roh: () => ({ tage: W0 }), verf: verf([0, 150, 150, 150, 150, 300, 300]), css_s: 125 });
test("dauer-kurz-1.0: eine von der Seite unter die Mindestdauer gekürzte lange Ausfahrt lässt sich verlängern (vorher «Dauer 2h–6h»), sie bleibt an ihrem Tag", () => {
  const W0 = woche({ 5: [["rad_lang_rt", 90]] }), r = V66.aendern(null, { art: "dauer", date: TG[5], uid: `v-${TG[5]}-0`, dauer: 110, hand: true }, ctx(MO, W0)); assert.equal(r.fehler, undefined);
  const s = r.eintrag.tage[TG[5]].einheiten[0]; assert.deepEqual([s.vorlage, s.dauer, s.anker], ["rad_lang_rt", 110, true]);
});
test("schwimm-dauer-1.0: 35 min Schwimmen bleiben beim Festhalten der Woche 35 min (vorher 32)", () => {
  for (const id of ["schwimm_css_300", "schwimm_css_200", "schwimm_css"]) for (const css of [95, 100, 105]) for (const d of [35, 40, 45]) assert.equal(V66.einheit({ vorlage: id, dauer: d, quelle: "vorschlag" }, { css_s: css }).dauer, d, `${id} ${css} ${d}`);
});

/* ---------------- Tests ---------------- */
const TP = (heute, x) => V62.testplan(Object.assign({ heute, bis: "2027-06-06", wochen: [{ woche: MO, phase: "Aufbau", erholung: true }], rennen: [], fest: [], planned: [], sperren: [], erledigt: { css: ["2026-12-30"], rad: [], lauf: [], check: [] } }, x || {})).vorschlaege.filter((t) => t.kind === "stufentest");
test("test-bleibt-1.0: der Stufentest vom Samstag bleibt am Freitag und am Samstag im Plan; ist er gemacht, folgt nicht noch in derselben Woche der andere", () => {
  for (const i of [0, 3, 4, 5]) assert.deepEqual(TP(TG[i]).map((t) => t.date), [TG[5]], "am Tag " + i);
  assert.deepEqual(TP(TG[5], { erledigt: { css: ["2026-12-30"], rad: [{ date: TG[5], ausbelastet: true }], lauf: [], check: [] } }), [], "Rad gemacht: kein Lauf-Test in derselben Woche");
});
test("test-bleibt-1.0: auch nach dem Testtag gehört der Test vom Montagsplan zur Woche; was diese Woche gemacht wurde, zählt für den Montagsplan nicht", () => {
  const vor = [{ date: TG[1], kind: "css", sport: "schwimm" }, { date: TG[5], kind: "stufentest", sport: "rad" }], L = V62.testsDerWoche({ heute: TG[2], tests: [{ date: TG[5], kind: "stufentest", sport: "rad" }], montagsPlan: () => vor, status: (x) => x.map((t) => Object.assign({ done: true }, t)) });
  assert.deepEqual(L.map((t) => [t.date, t.kind]), [[TG[1], "css"], [TG[5], "stufentest"]]);
  assert.deepEqual(V62.erledigtVor({ css: [TG[1], "2026-12-30"], rad: [{ date: TG[5] }, { date: "2026-10-01" }] }, MO), { css: ["2026-12-30"], rad: [{ date: "2026-10-01" }] });
});
test("test-nach-gross-1.0: in den 7 Tagen nach einem riesigen Tag kein Stufentest; ein eingetragener bekommt Hinweis und Ersatztermin", () => {
  const A = [{ date: MO, sport: "rad", dur: 11 * 3600, mv: 11 * 3600, tss: 420 }, { date: TG[1], sport: "rad", dur: 4 * 3600, tss: 200 }], G = V66.riesigeTage(A, addDays(MO, -8), TG[2]); assert.deepEqual(G.map((g) => g.date), [MO]);
  assert.deepEqual(TP(TG[1], { rennen: G }), []); assert.deepEqual(TP(TG[1]).length, 1);
  const [a] = V62.abgleich([{ date: TG[5], kind: "stufentest", sport: "rad" }], { heute: TG[1], rennen: G }); assert.match(a.kollision, /nur 5 Tage nach deinem sehr grossen Tag/); assert.ok(a.ersatz > TG[6], a.ersatz);
});

/* ---------------- Coach ---------------- */
test("hart-nicht-neben-lang-1.0: der Coach legt eine harte Einheit nie auf den Tag des langen Laufs oder der langen Ausfahrt", () => {
  const tage = woche({ 1: [["lauf_vo2", 50]], 5: [["rad_lang", 200], ["lauf_locker", 45]], 6: [["schwimm_locker", 40]] }).map((t) => { const X = t.einheiten.map((e, k) => Object.assign(e, { uid: `v-${t.date}-${k}`, quelle: "vorschlag", vorlage: e.id }));
    return { date: t.date, mo: MO, einheiten: X, plan: X, gesperrt: false, rennen: false, vorbei: t.date < TG[2], verf: null, ampel: null, ctx: {}, erledigt: [], phase: "Aufbau", erholung: false, laufGrenze: null }; });
  const V = V83.pruefen({ heute: TG[2], tage, days: [], ampelHeute: null, aktivitaeten: [], entscheide: [] }).vorschlaege; assert.ok(!V.some((v) => v.optionen.some((o) => o.aktionen.some((a) => a.date === TG[5] && a.einheit && a.einheit.vorlage === "lauf_vo2"))), JSON.stringify(V.map((v) => v.titel)));
  const w = { tage: woche({ 1: [["lauf_vo2", 50]], 5: [["rad_lang", 200], ["lauf_locker", 45]] }).map((t) => Object.assign(t, { einheiten: t.einheiten.map((e, k) => Object.assign(e, { uid: `v-${t.date}-${k}`, quelle: "vorschlag" })) })) };
  const a = V74.woche(w, (d) => (d === TG[1] ? { status: "vorsichtig", gruende: [] } : null), {}); assert.ok(!(a.tage[1].ampel.nachholen || []).length, JSON.stringify(a.tage[1].ampel.nachholen));
});

/* ---------------- ganze Seite ---------------- */
const lauf = async (o) => { const x = o || {}, sim = simulator(x.rennen ? { D: PR.athletPQ({ start: x.start, seed: 7, rennen: x.rennen }), start: x.start } : { start: x.start }); vm.runInContext(fs.readFileSync(path.join(W, "js/v77-ui.js"), "utf8"), sim.win, { filename: "js/v77-ui.js" }); await sim.tage(x.start, x.tage || 14); return sim; };
const wo = (sim, mo) => Array.from({ length: 7 }, (_, i) => sim.plan(addDays(mo, i)).plan.map((e) => e.id + e.dauer).join("+") || "–");
test("vergangenes-bleibt-1.0 und krank-nicht-nachholen-1.0: «Krank» und «Neu» mitten in der Woche lassen die Tage davor, wie sie waren; nach «Wieder aktiv» rückt nichts aus den kranken Tagen nach", async () => {
  const sim = await lauf({ start: "2026-11-30" }), M = "2026-12-14"; await sim.tage(M, 2); const d = addDays(M, 2); sim.S.tag(d, "07:00"); const vor = wo(sim, M).slice(0, 2), jetzt = () => new sim.win.Date().toISOString(), U = sim.win.V66UI;
  assert.equal(await U.neuWoche(M), null); sim.S.neu(); assert.deepEqual(wo(sim, M).slice(0, 2), vor, "«Neu» am Mittwoch");
  await U.wocheFesthalten(); await sim.S.inbox.upsert("planeinstellung", { id: "pe-status", art: "krank", ab: d, geaendert: jetzt(), v: "status-1.0" }); sim.S.neu(); await U.statusNeu(); sim.S.neu();
  assert.deepEqual(wo(sim, M).slice(0, 2), vor, "nach «Krank»"); assert.deepEqual(wo(sim, M).slice(2), ["–", "–", "–", "–", "–"]);
  sim.S.tag(addDays(M, 4), "07:00"); await U.wocheFesthalten(); await sim.S.inbox.upsert("planeinstellung", { id: "pe-status", art: "aktiv", krank: { von: d, bis: addDays(M, 3) }, ab: addDays(M, 4), geaendert: jetzt(), v: "status-1.0" }); sim.S.neu(); await U.statusNeu(); sim.S.neu();
  const n = wo(sim, M); assert.deepEqual(n.slice(0, 2), vor, "nach «Wieder aktiv»"); for (const t of n.slice(4)) assert.ok(t.split("+").filter((e) => /^rad_/.test(e)).length <= 1 && !/_vo2/.test(t), String(n));
});
test("frage-echt-1.0: «Die Woche geht nicht auf» nennt, was nach dem Ja wirklich noch fehlt; Nachrechnen speichert nichts", async () => {
  const sim = await lauf({ start: "2026-11-30" }), M = "2026-12-14", U = sim.win.V66UI, vf = (d, min) => sim.win.V66.vfEintrag({ date: d }, { min, sport: null }, new sim.win.Date().toISOString()); sim.S.tag(M, "07:00");
  await U.planen(M, { vf: [1, 2, 3, 4].map((i) => vf(addDays(M, i), 60)).concat(vf(addDays(M, 5), 120), vf(addDays(M, 6), 90)) }); sim.S.neu(); const D = U.frageDaten(M), vor = JSON.stringify([wo(sim, M), sim.S.inbox.data.verfuegbarkeit]); assert.ok(D);
  const mehr = { [addDays(M, 2)]: 165 }, r = U.probeEcht(M, mehr); assert.equal(JSON.stringify([wo(sim, M), sim.S.inbox.data.verfuegbarkeit]), vor, "nichts gespeichert");
  await U.frageJa(M, { art: "tag", tage: [{ date: addDays(M, 2), min: 165, plus: 105 }], plus: 105 }); sim.S.neu(); const f = sim.win.V64UI.planEintrag(M).verteilung.fehlt; assert.equal(f ? f.min : 0, r);
});
test("tour-gesperrter-tag-1.0: an einem gesperrten Tag wird keine Tour eingeplant – dann bleibt auch die lange Ausfahrt am Samstag, und ein Hinweis steht da", async () => {
  const sim = await lauf({ start: "2026-11-30" }), M = "2026-12-14", U = sim.win.V66UI, d = addDays(M, 3); sim.S.tag(M, "07:00"); assert.equal(await U.aendern(M, { art: "sperren", date: d }), null); sim.S.neu(); const vor = wo(sim, M);
  await U.planen(M, { vf: [sim.win.V66.vfEintrag({ date: d }, { min: 300, sport: [], draussen: ["skitour"] }, new sim.win.Date().toISOString())] }); sim.S.neu(); const n = wo(sim, M);
  assert.equal(n[3], vor[3], "der gesperrte Tag bleibt"); assert.match(n[5], /rad_lang/, `vorher ${vor} | nachher ${n}`); assert.ok(sim.S.kontext(M).w.hinweise.some((h) => /Do ist gesperrt/.test(h)), JSON.stringify(sim.S.kontext(M).w.hinweise));
});
test("erholung-nachholen-1.0: war die geplante Erholungswoche viel grösser als sonst (Everesting, Rapha 500), kommt die Erholung in der Woche danach; «Trotzdem normal planen» nimmt es zurück", async () => {
  const RE = [{ name: "Halb (Sim)", short: "Halb", date: "2027-05-30", prio: "A", klasse: "halb" }], sim = await lauf({ start: "2026-12-07", tage: 21, rennen: RE }), M = "2026-12-28", N = "2027-01-04"; sim.S.tag(M, "07:00"); assert.ok(sim.S.kontext(M).w.erholung, "Ausgangslage: Erholungswoche");
  for (let i = 0; i < 7; i++) { const d = addDays(M, i); await sim.tage(d, 1, { ausfuehren: () => (i === 0 ? [{ sport: "rad", min: 660, tss: 420 }] : i < 4 ? [{ sport: "rad", min: 130, tss: 100 }] : []) }); }
  sim.S.tag(N, "07:00"); const K = sim.S.kontext(N).w; assert.ok(K.erholung && K.erholungNach, `${K.stunden} h`); assert.ok(K.hinweise.some((h) => /die Erholung kommt darum in dieser Woche nach/.test(h))); const lang = sim.plan(addDays(N, 5)).plan.find((e) => e.art === "lang"); assert.ok(!lang || lang.dauer <= 180, JSON.stringify(lang && lang.dauer));
  assert.equal(await sim.win.V66UI.planen(N, { aktionen: [{ art: "erholung_weg", nach: true }] }), null); sim.S.neu(); const K2 = sim.S.kontext(N).w; assert.ok(!K2.erholung && K2.stunden > K.stunden, `${K.stunden} → ${K2.stunden}`);
});
test("Vier Läufe der Simulation über drei Wochen: kein Verstoss gegen eine Regel (mehr mit node tools/monate_szenarien.cjs)", async () => {
  const S = R("tests/sim/monate.cjs"); for (const s of [5, 19, 73, 87]) await S.lauf(s, 3, 0.5);
  assert.deepEqual(S.fehler().map(([k, L]) => `${k}: ${L[0].slice(0, 300)}`), []);
});
