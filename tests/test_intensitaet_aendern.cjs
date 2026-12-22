/* V9.99.130 intensitaet-aendern-1.0 (Silas 20. und 22.12.2026): die Intensität einer geplanten Einheit ändern, auch heute; die Woche reagiert. Alles erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const V64 = require("../js/v64.js");
const V66 = require("../js/v66.js");
const V83 = require("../js/v83.js");

const MO = "2026-11-30", add = (d, n) => V64.addDays(d, n), D = (i) => add(MO, i);
/** Woche aus Bausteinen: { Tag-Nr.: [[Vorlage, Dauer, Felder] …] } → Tage wie V83UI.wechselLage (eine Woche, dazu der Tag davor und danach leer). */
function lage(plan, heute) {
  const T = [];
  for (let i = -1; i <= 7; i++) {
    const d = D(i), E = (plan[i] || []).map(([id, dauer, f], k) => {
      const s = Object.assign({ uid: `v-${d}-${k}`, vorlage: id, dauer, quelle: "vorschlag" }, f || {}), e = V66.einheit(s, {});
      assert.ok(e, id); return Object.assign(e, { spec: s, uid: s.uid });
    });
    T.push({ date: d, mo: V64.montag(d), einheiten: E, plan: E, gesperrt: false, rennen: false, vorbei: d < heute, verf: null, ampel: null, ctx: {}, erledigt: [] });
  }
  return T;
}
const neu = (T, i, k, vorlage, dauer) => { const U = T[i + 1].einheiten[k]; return V66.einheit({ uid: U.uid, vorlage, dauer, quelle: "eigen" }, {}); };
const wechsel = (T, i, k, vorlage, dauer, heute) => V83.wechsel(T, i + 1, T[i + 1].einheiten[k].uid, neu(T, i, k, vorlage, dauer), heute || MO);
const kurzA = (r) => r.aktionen.map((a) => [a.art, a.date, a.einheit ? a.einheit.vorlage : a.nach]);

test("aendern «wechseln»: gleiche Kennung, Uhrzeit, Metrik und Sperre bleiben; Vorgänger gemerkt; nur ab heute und mit gültiger Dauer", () => {
  const s0 = { uid: "x1", vorlage: "rad_locker", dauer: 60, quelle: "vorschlag", uhrzeit: "18:00", metrik: "puls", gesperrt: true };
  const E = { id: "pw-" + MO, montag: MO, ganz: true, tage: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((i) => [D(i), { gesperrt: false, einheiten: i === 2 ? [s0] : [] }])) };
  const ctx = { heute: D(1), montag: MO, vorschlag: () => [] }, a = { art: "wechseln", date: D(2), uid: "x1", einheit: { vorlage: "rad_vo2", dauer: 60 } };
  assert.match(V66.aendern(E, a, ctx).fehler, /gesperrt/, "ohne Hand bleibt Gesperrtes");
  const r = V66.aendern(E, Object.assign({ hand: true }, a), ctx); assert.equal(r.fehler, undefined);
  assert.deepEqual(r.eintrag.tage[D(2)].einheiten, [{ quelle: "eigen", vorlage: "rad_vo2", dauer: 60, uid: "x1", uhrzeit: "18:00", metrik: "puls", gesperrt: true, statt: "rad_locker" }]);
  assert.equal(E.tage[D(2)].einheiten[0].vorlage, "rad_locker", "Eingabe unverändert");
  // zurück auf die ursprüngliche Vorlage: kein «statt» mehr
  const z = V66.aendern(r.eintrag, { art: "wechseln", hand: true, date: D(2), uid: "x1", einheit: { vorlage: "rad_locker", dauer: 60 } }, ctx);
  assert.equal(z.eintrag.tage[D(2)].einheiten[0].statt, undefined);
  assert.match(V66.aendern(E, Object.assign({}, a, { hand: true }), Object.assign({}, ctx, { heute: D(3) })).fehler, /vergangen/);
  assert.match(V66.aendern(E, { art: "wechseln", hand: true, date: D(2), uid: "x1", einheit: { vorlage: "rad_vo2", dauer: 300 } }, ctx).fehler, /Dauer/);
  assert.match(V66.aendern(E, { art: "wechseln", hand: true, date: D(2), uid: "x1", einheit: { vorlage: "gibtsnicht", dauer: 60 } }, ctx).fehler, /Vorlage/);
  assert.match(V66.aendern(E, { art: "wechseln", hand: true, date: D(2), uid: "x9", einheit: { vorlage: "rad_vo2", dauer: 60 } }, ctx).fehler, /nicht gefunden/);
  // eine andere Sportart ist kein Wechsel der Intensität
  assert.match(V66.aendern(E, { art: "wechseln", hand: true, date: D(2), uid: "x1", einheit: { vorlage: "lauf_vo2", dauer: 60 } }, ctx).fehler, /Sportart/);
});

test("locker → hart: die nächste harte Einheit derselben Sportart tauscht die Intensität, die Zahl der harten bleibt", () => {
  const T = lage({ 1: [["rad_fatmax", 75]], 3: [["rad_vo2", 60]], 5: [["rad_lang", 150]] }, MO);
  const r = wechsel(T, 1, 0, "rad_vo2", 70);
  assert.deepEqual(kurzA(r), [["wechseln", D(1), "rad_vo2"], ["wechseln", D(3), "rad_fatmax"]]);
  assert.equal(r.aktionen[1].einheit.dauer, 60, "nie länger als vorher");
  assert.ok(r.aktionen.every((a) => a.hand === true));
  assert.equal(r.zeilen.length, 1); assert.match(r.zeilen[0], /^Do: «.+» statt «VO2max/);
  assert.deepEqual(r.hinweise, []);
  assert.equal(T[2].einheiten[0].id, "rad_fatmax", "Eingabe unverändert");
});

test("Tausch: eine lange Einheit wird nicht als lange Einheit an den anderen Tag geschoben", () => {
  const T = lage({ 3: [["rad_vo2", 60]], 6: [["rad_lang", 180]] }, MO), r = wechsel(T, 6, 0, "rad_vo2", 90);
  assert.deepEqual(kurzA(r)[1], ["wechseln", D(3), "rad_locker"]);
  assert.ok(r.hinweise.some((x) => /lange/i.test(x)), JSON.stringify(r.hinweise));
});

test("Von dir gesetzte, gesperrte Einheiten, Tests und vergangene Tage bleiben; dafür steht ein Hinweis", () => {
  for (const f of [{ quelle: "eigen" }, { gesperrt: true }]) {
    const T = lage({ 1: [["rad_locker", 60]], 3: [["rad_vo2", 60, f]] }, MO), r = wechsel(T, 1, 0, "rad_vo2", 60);
    assert.deepEqual(kurzA(r), [["wechseln", D(1), "rad_vo2"]]);
    assert.ok(r.hinweise.some((x) => /2 harte Einheiten in dieser Woche, vorher 1/.test(x)), JSON.stringify(r.hinweise));
  }
  const T = lage({ 0: [["rad_vo2", 60]], 3: [["rad_locker", 60]] }, D(3)), r = wechsel(T, 3, 0, "rad_tempo", 60, D(3));
  assert.deepEqual(kurzA(r), [["wechseln", D(3), "rad_tempo"]]);
  const T2 = lage({ 2: [["rad_locker", 60]], 3: [["test_rad", 90]] }, MO), r2 = wechsel(T2, 2, 0, "rad_vo2", 60);
  assert.deepEqual(kurzA(r2), [["wechseln", D(2), "rad_vo2"]]); assert.ok(r2.hinweise.some((x) => /Test/.test(x)));
});

test("Neben der neuen harten Einheit bleibt nichts Hartes an Land: Tausch mit einem späteren Tag, sonst locker; Schwimmen stört nicht", () => {
  // Do harter Lauf neben Mi (neu hart); am Sa ein lockerer Lauf → der harte Lauf zieht auf Sa
  const T = lage({ 2: [["rad_locker", 60]], 3: [["lauf_vo2", 50], ["schwimm_css", 60]], 5: [["lauf_locker", 45]] }, MO), r = wechsel(T, 2, 0, "rad_vo2", 60);
  assert.deepEqual(kurzA(r).slice(1).sort(), [["verschieben", D(3), D(5)], ["verschieben", D(5), D(3)]].sort());
  // ohne passenden Tag: locker
  const T2 = lage({ 2: [["rad_locker", 60]], 3: [["lauf_vo2", 50]] }, MO), r2 = wechsel(T2, 2, 0, "rad_vo2", 60);
  assert.deepEqual(kurzA(r2)[1], ["wechseln", D(3), "lauf_locker"]);
  assert.match(r2.zeilen[0], /^Do: «.+» statt «VO2max/);
  // Schwimmen hart: berührt Rad und Lauf nicht
  const T3 = lage({ 2: [["schwimm_locker", 45]], 3: [["lauf_vo2", 50]] }, MO), r3 = wechsel(T3, 2, 0, "schwimm_hit", 45);
  assert.equal(r3.aktionen.length, 1);
});

test("hart → locker: sonst ändert sich nichts, die Seite sagt es; ein früherer Tausch geht zurück", () => {
  const T = lage({ 1: [["rad_vo2", 60]], 3: [["lauf_vo2", 50]], 5: [["rad_lang", 150]] }, MO), r = wechsel(T, 1, 0, "rad_locker", 60);
  assert.equal(r.aktionen.length, 1); assert.ok(r.hinweise.some((x) => /holt sie nicht nach/.test(x)));
  // Mi wurde auf hart gewechselt, Fr dafür locker; Mi zurück → Fr wieder hart
  const T2 = lage({ 2: [["rad_vo2", 60, { quelle: "eigen", statt: "rad_locker" }]], 4: [["rad_locker", 60, { quelle: "eigen", statt: "rad_vo2" }]] }, MO), r2 = wechsel(T2, 2, 0, "rad_locker", 60);
  assert.deepEqual(kurzA(r2), [["wechseln", D(2), "rad_locker"], ["wechseln", D(4), "rad_vo2"]]); assert.deepEqual(r2.hinweise, []);
  // die harte Einheit war der Vorschlag selbst (nicht aus einem Wechsel): der lockere Freitag bleibt locker (vom Coach gewollt)
  const T3 = lage({ 2: [["rad_tempo", 60]], 4: [["rad_locker", 60, { quelle: "eigen", statt: "rad_vo2" }]] }, MO), r3 = wechsel(T3, 2, 0, "rad_locker", 60);
  assert.equal(r3.aktionen.length, 1);
});

test("hart → anders hart und locker → anders locker: kein Tausch, kein falscher Hinweis", () => {
  const T = lage({ 1: [["rad_vo2", 60]], 4: [["rad_tempo", 60]] }, MO);
  assert.deepEqual([wechsel(T, 1, 0, "rad_schwelle", 60).aktionen.length, wechsel(T, 1, 0, "rad_schwelle", 60).hinweise], [1, []]);
  const T2 = lage({ 1: [["rad_locker", 60]], 4: [["rad_tempo", 60]] }, MO);
  assert.deepEqual([wechsel(T2, 1, 0, "rad_fatmax", 60).aktionen.length, wechsel(T2, 1, 0, "rad_fatmax", 60).hinweise], [1, []]);
});

test("Hinweise: gestern hart, Krafttraining am Vortag, Erholungswoche, lange Aktivität daneben", () => {
  const T = lage({ 0: [["lauf_vo2", 50]], 1: [["rad_locker", 60]] }, D(1)), r = wechsel(T, 1, 0, "rad_vo2", 60, D(1));
  assert.ok(r.hinweise.some((x) => /zwei harte Tage/i.test(x)), JSON.stringify(r.hinweise));
  const T2 = lage({ 0: [["kraft", 60]], 1: [["rad_locker", 60]] }, MO), r2 = wechsel(T2, 1, 0, "rad_vo2", 60);
  assert.ok(r2.hinweise.some((x) => /Krafttraining/.test(x)));
  const T3 = lage({ 1: [["rad_locker", 60]] }, MO); T3.forEach((t) => { t.schonung = true; });
  assert.ok(wechsel(T3, 1, 0, "rad_vo2", 60).hinweise.some((x) => /Erholungs-|Rennwoche|Taper/.test(x)));
  assert.equal(wechsel(T3, 1, 0, "rad_fatmax", 60).hinweise.length, 0);
});

/* ---------- ganze Seite im Simulator: der Weg, den die Oberfläche geht ---------- */
const { simulator, addDays } = require("./sim/lauf.cjs");
const START = "2026-11-30", W3 = "2026-12-14";
test("Seite: Wechsel heute speichert, die Woche hat danach nicht mehr harte Einheiten, nicht berührte Tage bleiben; Rückgängig stellt alles her", async () => {
  const sim = simulator({ start: START }); await sim.tage(START, 14); sim.S.tag(W3, "07:00");
  const U = sim.win.V66UI, G = sim.win.V83, V = sim.win.V66, tag = (d) => sim.plan(d).plan;
  const TG = Array.from({ length: 7 }, (_, i) => addDays(W3, i)), text = () => TG.map((d) => tag(d).map((x) => `${x.id}/${x.dauer}`).sort().join("+"));
  let n = 0;
  for (const d of TG) for (const e of tag(d).slice()) {
    if (!["rad", "lauf", "schwimm"].includes(e.sport) || !U.wechselbar(e, d)) continue;
    const vor = text(), hart0 = TG.reduce((s, x) => s + tag(x).filter((y) => G.hart(y)).length, 0);
    for (const v of V.vorlagen(e.sport).filter((x) => ["vo2max", "tempo", "grundlage"].includes(x.art) && !x.fest).filter((x, i) => i % 3 === 0)) {
      const dauer = Math.min(v.max, Math.max(v.min, Math.round(e.dauer / 5) * 5)), F = U.wechselFolge(d, e.uid, v.id, dauer);
      assert.ok(F && F.aktionen.length >= 1, `${d} ${e.id} → ${v.id}`);
      const f = await U.wechseln(d, F); assert.equal(f, null, `${d} ${e.id} → ${v.id}: ${f}`); sim.S.neu(); n++;
      const x = tag(d).find((y) => y.uid === e.uid); assert.ok(x, "gleiche Kennung"); assert.equal(x.id, v.id); assert.equal(x.dauer, dauer);
      const hart1 = TG.reduce((s, y) => s + tag(y).filter((z) => G.hart(z)).length, 0);
      assert.ok(hart1 <= hart0 + (F.hinweise.some((h) => /harte Einheiten in dieser Woche/.test(h)) ? 1 : 0), `${d} ${e.id} → ${v.id}: ${hart0} → ${hart1}`);
      if (G.hart(x) && ["rad", "lauf"].includes(x.sport)) for (const j of [-1, 1]) { const dj = addDays(d, j); if (dj >= W3 && dj <= TG[6]) assert.ok(!tag(dj).some((y) => G.hart(y) && ["rad", "lauf"].includes(y.sport) && !(y.gesperrt || y.quelle === "eigen")), `${d} ${v.id}: ${dj} auch hart: ${text()}`); }
      for (const t of TG) assert.ok(tag(t).filter((y) => y.art !== "koppel").length <= Math.max(2, vor[TG.indexOf(t)].split("+").length), `${t}: ${text()}`);
      assert.equal(await U.rueckgaengig(), null); sim.S.neu();
      assert.deepEqual(text(), vor, `zurück nach ${d} ${e.id} → ${v.id}`);
    }
  }
  assert.ok(n >= 15, String(n));
});

test("Coach: findet auch eine andere Form der Grundlage als Tauschpartner (seit der Rotation steht selten «Grundlage»)", () => {
  const T = lage({ 1: [["rad_vo2", 60]], 4: [["rad_fatmax", 75]] }, D(2)); T.forEach((t) => { t.plan = t.einheiten; });
  const p = V83.pruefen({ heute: D(2), tage: T.filter((t) => t.date >= D(1)), days: [], ampelHeute: null, aktivitaeten: [], entscheide: [], befinden: [] }).vorschlaege.find((x) => x.anlass === "ausgefallen");
  assert.ok(p, "Nachholen wird angeboten"); assert.equal(p.optionen[0].aktionen[0].date, D(4));
  // eine lange Ausfahrt ist kein Tauschpartner
  const T2 = lage({ 1: [["rad_vo2", 60]], 4: [["rad_lang", 180]] }, D(2));
  assert.ok(!V83.pruefen({ heute: D(2), tage: T2.filter((t) => t.date >= D(1)), days: [], ampelHeute: null, aktivitaeten: [], entscheide: [], befinden: [] }).vorschlaege.some((x) => x.anlass === "ausgefallen"));
});

test("Löschen und Ändern heute: mit «Akzeptieren» entsteht der Auftrag «heute» ohne die gelöschte bzw. mit der neuen Fassung; ohne Ja passiert nichts; nichts auf der Uhr → nichts zu tun", async () => {
  const sim = simulator({ start: START }); await sim.tage(START, 14); const h = addDays(W3, 1); sim.S.tag(h, "07:00");
  const U = sim.win.V66UI, tag = () => sim.plan(h).plan, G = () => (sim.I ? sim.I.data.garmin_senden : sim.win.V5UI.Inbox.data.garmin_senden) || [];
  const e = tag().find((x) => U.wechselbar(x, h)); assert.ok(e, JSON.stringify(tag().map((x) => x.id)));
  assert.equal(await U.heuteNachfuehren(h, { trocken: true }), null, "nichts auf der Uhr");
  sim.D.plan_garmin = (sim.D.plan_garmin || []).concat({ uid: e.uid, date: h, titel: e.titel, sport: e.sport, fassung: "alt", scheduled_id: 1, workout_id: 2, quelle: "vorschlag" });
  const vorher = G().length;
  const ziel = U.stufeName(e) === "Grundlage" ? { rad: "rad_tempo", lauf: "lauf_tempo", schwimm: "schwimm_tempo_int" }[e.sport] : { rad: "rad_locker", lauf: "lauf_locker", schwimm: "schwimm_locker" }[e.sport];
  assert.equal(await U.wechseln(h, U.wechselFolge(h, e.uid, ziel, 60)), null); sim.S.neu();
  const p = await U.heuteNachfuehren(h, { trocken: true }); assert.ok(p && (p.geaendert.includes(e.uid) || p.weg.includes(e.uid)), JSON.stringify(p));
  assert.equal(G().filter((a) => a.modus === "heute").length, 0, "ohne Ja kein Auftrag"); assert.equal(G().length, vorher);
  assert.equal(await U.aendern(W3, { art: "entfernen", date: h, uid: e.uid }), null); sim.S.neu();
  const q = await U.heuteNachfuehren(h); assert.equal(q && q.weg, 1);
  const A = G().find((a) => a.modus === "heute" && a.date === h); assert.ok(A, "Auftrag «heute»"); assert.ok(!A.einheiten.some((u) => u.uid === e.uid));
});
