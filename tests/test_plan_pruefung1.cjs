/* V9.99.119 plan-pruefung-1 (Prüfung 21.12.2026, Etappe 1): 1.2 Schwimm-Distanz = Meter des Ablaufs. Alles erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const V64 = require("../js/v64.js");
const V66 = require("../js/v66.js");

const SK = { rad: {}, lauf: {} };
const BZ = V66.bezug(SK, 90);

test("1.2 Schwimmen: die Distanz der Schätzung kommt nur aus dem Ablauf, nie aus Zonenminuten mal Tempo", () => {
  const e = V64.einheit("schwimm_locker", { d: 50 });
  const alt = V66.schaetzung(e, BZ);
  assert.equal(alt.km, null, "ohne Tag und Ablauf keine Distanz (lieber keine als eine falsche)");
  assert.ok(!("kmMin" in alt) || alt.kmMin !== true);
  const vorher = V66.schwimmMeter;
  try {
    const gesehen = [];
    V66.schwimmMeter = (x, ds) => { gesehen.push([x.id, ds]); return 1600; };
    assert.equal(V66.schaetzung(e, BZ).km, null, "ohne Tag: keine Distanz");
    const S = V66.schaetzung(e, BZ, "2026-12-21");
    assert.equal(S.km, 1.6); assert.equal(S.meter, 1600);
    assert.deepEqual(gesehen, [[e.id, "2026-12-21"]]);
    V66.schwimmMeter = () => 2250; assert.equal(V66.schaetzung(e, BZ, "2026-12-21").km, 2.3, "auf 100 m gerundet (2250 → 2,3 km wie 2 250 m)");
    V66.schwimmMeter = () => { throw new Error("kaputt"); }; assert.equal(V66.schaetzung(e, BZ, "2026-12-21").km, null, "Fehler im Ablauf: keine Distanz, kein Absturz");
    V66.schwimmMeter = () => null; assert.equal(V66.schaetzung(e, BZ, "2026-12-21").km, null, "Kurs und Tests haben keine Meter");
    // Rad hat keine Distanz; der Haken wird für andere Sportarten nicht gefragt
    V66.schwimmMeter = () => { throw new Error("nur für Schwimmen"); };
    assert.equal(V66.schaetzung(V64.einheit("rad_locker", { d: 60 }), BZ, "2026-12-21").km, null);
  } finally { V66.schwimmMeter = vorher; }
});

/* ---------- 1.5 Kraft nie als dritte Einheit ---------- */
const V75 = require("../js/v75.js");
const V76 = require("../js/v76.js");
const MO = "2026-11-23";
const add = (d, n) => V64.addDays(d, n);
const auto = (felder) => V75.eintrag("pe-kraft", Object.assign({ aktiv: true, modus: "auto", tage: [1, 2, 3, 4, 5, 6, 7], wt: null, uhrzeit: "18:00", dauer: 60, notiz: null }, felder), "2026-11-01T00:00:00Z", null);
const E = (k) => V75.einstellungen([k], [], {});
const e = (sport, art, dauer, extra) => Object.assign({ sport, art, dauer, titel: sport + art, id: sport + "_" + art }, extra || {});
const tag = (i, E1) => ({ date: add(MO, i), wt: ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"][i], einheiten: E1 || [], ruhetag: !(E1 && E1.length) });
const zaehlOhneKraft = (t) => t.einheiten.filter((x) => x.sport !== "kraft" && x.art !== "koppel").length;

test("1.5 automatisches Krafttraining kommt nie als dritte Einheit an einen Tag", () => {
  // Jeder Tag hat zwei Einheiten ausser Sonntag (eine) – nur dort ist Platz
  const t = [0, 1, 2, 3, 4, 5].map((i) => tag(i, [e("lauf", "locker", 40), e("schwimm", "locker", 45)]));
  t.push(tag(6, [e("rad", "locker", 60)]));
  const w = Object.assign({}, V64.woche({ woche: MO, stunden: 9, phase: "Grundlage" }), { tage: t });
  const r = V76.einplanen(w, E(auto({})));
  const mitKraft = r.tage.filter((x) => x.einheiten.some((y) => y.kraft_plan));
  assert.equal(mitKraft.length, 1);
  assert.equal(mitKraft[0].date, add(MO, 6), "der einzige Tag mit Platz");
  for (const x of r.tage) assert.ok(x.einheiten.length <= 2, `Tag ${x.date} höchstens 2 Einheiten (inkl. Kraft)`);
  // Kein Tag mit Platz: das Krafttraining fällt in dieser Woche aus (mit Meldung), statt als dritte Einheit zu kommen
  const voll = Object.assign({}, w, { tage: [0, 1, 2, 3, 4, 5, 6].map((i) => tag(i, [e("lauf", "locker", 40), e("schwimm", "locker", 45)])) });
  const r2 = V76.einplanen(voll, E(auto({})));
  assert.ok(!r2.tage.some((x) => x.einheiten.some((y) => y.kraft_plan)), "keine dritte Einheit");
  assert.equal(r2.kraft.status, "weg");
  assert.ok(r2.hinweise.some((h) => /Krafttraining/.test(h)), "mit Meldung");
  // Koppellauf zählt zur Ausfahrt: Ausfahrt + Koppellauf = eine Einheit, es ist noch Platz für Kraft
  const kop = Object.assign({}, w, { tage: [0, 1, 2, 3, 4, 5, 6].map((i) => tag(i, i === 5 ? [e("rad", "lang", 150), e("lauf", "koppel", 20)] : [e("lauf", "locker", 40), e("schwimm", "locker", 45)])) });
  const r3 = V76.einplanen(kop, E(auto({})));
  assert.equal(r3.tage.filter((x) => x.einheiten.some((y) => y.kraft_plan)).length, 1);
  assert.equal(r3.tage.find((x) => x.einheiten.some((y) => y.kraft_plan)).date, add(MO, 5), "Ausfahrt mit Koppellauf zählt als eine");
  // Ein fester Termin bleibt dort, wo du ihn gesetzt hast (du entscheidest)
  const fest = V76.einplanen(voll, E(auto({ modus: "fest", wt: 3, tage: null })));
  assert.ok(fest.tage[2].einheiten.some((y) => y.kraft_plan), "fester Termin bleibt stehen");
});

test("1.5 V76.passt: ein Tag mit zwei anderen Einheiten passt für Kraft nicht", () => {
  const t = [0, 1, 2].map((i) => tag(i, [e("lauf", "locker", 40), e("schwimm", "locker", 45)]));
  const k = { status: "geplant", date: add(MO, 1), auto: true, uhrzeit: null };
  assert.equal(V76.passt({ tage: t, kraft: k }, null), false);
  const t2 = [0, 1, 2].map((i) => tag(i, i === 1 ? [e("lauf", "locker", 40)] : [e("lauf", "locker", 40), e("schwimm", "locker", 45)]));
  assert.equal(V76.passt({ tage: t2, kraft: k }, null), true);
});

/* ---------- 1.1 Krankheit ---------- */
const V74 = require("../js/v74.js");
const ampelR = (zeichen) => ({ datum: "2026-12-22", status: "normal", indikatoren: zeichen ? { krank: { zeichen } } : {}, alle_gruende: [] });
const bef = (date, krank) => ({ date, krank: krank || undefined, wahl: { schlaf: 2, muede: 2, muskel: 2, stress: 2 } });

test("1.1 krankSeit: letzter Tag mit Zeichen, schwer (Fieber, Magen-Darm), beschwerdefreier Check-in danach", () => {
  assert.equal(V74.krankSeit([], "2026-12-22"), null);
  const a = V74.krankSeit([bef("2026-12-21", ["Fieber", "Halsweh"])], "2026-12-22");
  assert.deepEqual([a.tage, a.schwer, a.frei], [1, true, false]);
  const b = V74.krankSeit([bef("2026-12-20", ["Fieber"]), bef("2026-12-21")], "2026-12-22");
  assert.deepEqual([b.tage, b.schwer, b.frei, b.freiAb], [2, true, true, "2026-12-21"], "ein Check-in ohne Zeichen nach dem Fieber = beschwerdefrei");
  const c = V74.krankSeit([bef("2026-12-21", ["Erkältung"])], "2026-12-22");
  assert.deepEqual([c.schwer, c.frei], [false, false]);
  assert.equal(V74.krankSeit([bef("2026-12-10", ["Fieber"])], "2026-12-22"), null, "zu lange her");
  assert.equal(V74.krankSeit([bef("2026-12-22", ["Fieber"])], "2026-12-22"), null, "heute zählt nicht als «seit»");
});

test("1.1 Zeichen heute: Fieber, Magen-Darm → Ruhetag (Pause); nur Erkältung oder Halsweh → locker statt hart (Vorschlag)", () => {
  const f = V74.entscheid(ampelR(["Fieber", "Halsweh"]), { datum: "2026-12-22" });
  assert.equal(f.status, "krank"); assert.equal(f.schwer, true);
  assert.match(f.hinweis, /beschwerdefrei/);
  const m = V74.entscheid(ampelR(["Magen-Darm"]), { datum: "2026-12-22" });
  assert.equal(m.status, "krank");
  const h = V74.entscheid(ampelR(["Halsweh"]), { datum: "2026-12-22" });
  assert.equal(h.status, "vorsichtig", "nur Halsweh: locker statt hart, kein Ruhetag"); assert.equal(h.leicht, true);
  const e = V74.entscheid(ampelR(["Erkältung", "Halsweh"]), { datum: "2026-12-22" });
  assert.equal(e.status, "vorsichtig");
  const v = V74.entscheid(ampelR(["Verletzung"]), { datum: "2026-12-22" });
  assert.equal(v.status, "krank", "Verletzung bleibt wie bisher (Etappe 3)");
  assert.equal(V74.entscheid(ampelR(["Erkältung", "Fieber"]), { datum: "2026-12-22" }).status, "krank", "ein schweres Zeichen genügt");
});

test("1.1 Tage danach: nach Fieber Pause, bis ein Check-in beschwerdefrei ist; danach 2–3 Tage nur locker und ohne Kraft", () => {
  const seit = (b, d) => V74.krankSeit(b, d);
  // gestern Fieber, heute noch kein Check-in: Pause bleibt
  let x = V74.entscheid(ampelR(null), { datum: "2026-12-22", krankSeit: seit([bef("2026-12-21", ["Fieber"])], "2026-12-22") });
  assert.equal(x.status, "krank"); assert.match(x.gruende[0], /Fieber|schwer/i); assert.equal(x.pauseFolge, true);
  // vor drei Tagen Fieber, seitdem nie ein Check-in: die Pause bleibt, bis einer beschwerdefrei ist
  x = V74.entscheid(ampelR(null), { datum: "2026-12-24", krankSeit: seit([bef("2026-12-21", ["Fieber"])], "2026-12-24") });
  assert.equal(x.status, "krank");
  // beschwerdefreier Check-in: ab da locker, am ersten, zweiten und dritten Tag, ohne Kraft
  const fr = [bef("2026-12-21", ["Fieber"]), bef("2026-12-22")];
  for (const [d, st] of [["2026-12-22", "vorsichtig"], ["2026-12-23", "vorsichtig"], ["2026-12-24", "vorsichtig"], ["2026-12-25", "wie_geplant"]]) {
    x = V74.entscheid(ampelR(null), { datum: d, krankSeit: seit(fr, d) });
    assert.equal(x.status, st, d); if (st === "vorsichtig") assert.equal(x.ohneKraft, true, d + " ohne Kraft");
  }
  // wer nur Halsweh hatte: wie bisher der Tag danach locker
  x = V74.entscheid(ampelR(null), { datum: "2026-12-22", krankSeit: seit([bef("2026-12-21", ["Halsweh"])], "2026-12-22") });
  assert.equal(x.status, "vorsichtig");
  x = V74.entscheid(ampelR(null), { datum: "2026-12-23", krankSeit: seit([bef("2026-12-21", ["Halsweh"])], "2026-12-23") });
  assert.equal(x.status, "wie_geplant");
  // altes Merkmal gesternKrank bleibt wirksam
  assert.equal(V74.entscheid(ampelR(null), { datum: "2026-12-22", gesternKrank: true }).status, "vorsichtig");
});

/* ---------- 1.3 / 1.4 Verteilung: eine Radfahrt am Tag, Tausch statt Streichen ---------- */
const WT7 = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const tg = (i, E1) => ({ date: add(MO, i), wt: WT7[i], einheiten: E1 || [], ruhetag: !(E1 && E1.length) });
const keinTag = { min: 0, sport: [] };
const radE = (t) => t.einheiten.filter((x) => x.sport === "rad");

test("1.3 lange Ausfahrt geht vor: die FatMax-Fahrt am Tag wird in die lange Ausfahrt eingebaut, nie zwei Radfahrten am Tag", () => {
  const fm = V64.einheit("rad_locker", { d: 85, fatmax: true }), lang = V64.einheit("rad_lang", { d: 150 });
  const T = [0, 1, 2, 3, 4, 5, 6].map((i) => tg(i, i === 2 ? [fm] : i === 5 ? [lang] : []));
  const verf = (d) => (d === add(MO, 2) ? { min: 180, sport: null } : keinTag);
  const r = V66.verteilen(T, verf, { ctxE: {} });
  const mi = r.tage[2];
  assert.equal(radE(mi).length, 1, "eine Radfahrt am Mittwoch: " + radE(mi).map((x) => x.id + "/" + x.dauer).join(", "));
  assert.equal(radE(mi)[0].art, "lang", "die lange Ausfahrt bleibt lang");
  assert.ok(radE(mi)[0].dauer >= 150 * 0.75 && radE(mi)[0].dauer <= 150, "Dauer " + radE(mi)[0].dauer);
  assert.ok(r.protokoll.zusammen.some((z) => z.sport === "rad"), "gemeldet");
});

test("1.4 Einheiten fallen nicht weg, obwohl ein anderer Tag Platz hat: erst Tage mit nur einer erlaubten Sportart belegen", () => {
  // Fr: 150 min nur Schwimmen; Do: 150 min Rad und Lauf. Vorschläge: Schwimmen locker, Rad FatMax, Lauf locker – alle drei haben Platz (Schwimmen Fr, Rad und Lauf Do)
  const sw = V64.einheit("schwimm_locker", { d: 45 }), rad = V64.einheit("rad_locker", { d: 70 }), lauf = V64.einheit("lauf_locker", { d: 40 });
  const T = [0, 1, 2, 3, 4, 5, 6].map((i) => tg(i, i === 1 ? [sw] : i === 2 ? [rad] : i === 3 ? [lauf] : []));
  const verf = (d) => {
    const i = Math.round((Date.parse(d + "T12:00:00Z") - Date.parse(MO + "T12:00:00Z")) / 864e5);
    return i === 4 ? { min: 150, sport: ["schwimm"] } : i === 3 ? { min: 150, sport: ["rad", "lauf"] } : keinTag;
  };
  const r = V66.verteilen(T, verf, { ctxE: {} });
  const ids = r.tage.flatMap((t) => t.einheiten.map((x) => x.sport));
  assert.deepEqual(ids.slice().sort(), ["lauf", "rad", "schwimm"], "nichts fällt weg: " + JSON.stringify(r.protokoll.weg.map((x) => x.titel)));
  assert.equal(r.protokoll.weg.length, 0);
});

test("Streutest: 400 zufällige Wochen – nie mehr als 2 Einheiten am Tag (Koppellauf zählt zur Ausfahrt), nicht mehr verlorene Einheiten als vor V9.99.119", () => {
  let seed = 4711; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }, pick = (a) => a[Math.floor(rnd() * a.length)];
  const PLAN = [["lauf_vo2", 50], ["rad_locker", 70], ["rad_vo2", 60], ["schwimm_css", 55], ["lauf_locker", 40], ["rad_lang", 150], ["lauf_lang", 70], ["schwimm_locker", 45]];
  const SP = [["schwimm"], ["rad"], ["lauf"], ["rad", "lauf"], ["schwimm", "rad"], ["schwimm", "lauf"], null];
  let verloren = 0;
  for (let n = 0; n < 400; n++) {
    const spec = Array.from({ length: 7 }, () => (rnd() < 0.12 ? { min: 0, sport: [] } : { min: pick([60, 90, 120, 150, 180, 240]), sport: pick(SP) }));
    const T = [0, 1, 2, 3, 4, 5, 6].map((i) => tg(i, []));
    for (const [id, d] of PLAN) T[Math.floor(rnd() * 7)].einheiten.push(V64.einheit(id, { d }));
    const r = V66.verteilen(T, (d) => spec[Math.round((Date.parse(d + "T12:00:00Z") - Date.parse(MO + "T12:00:00Z")) / 864e5)], { ctxE: {} });
    for (const t of r.tage) {
      assert.ok(t.einheiten.filter((x) => x.art !== "koppel").length <= 2, `Woche ${n}, ${t.wt}: höchstens 2 Einheiten`);
    }
    verloren += r.protokoll.weg.length;
  }
  assert.ok(verloren <= 295, "verlorene Einheiten in 400 Wochen: " + verloren + " (vor V9.99.119: 303, jetzt 289)");
});
