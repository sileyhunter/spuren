/* V9.99.120 renntempo-klasse-1.0 (Prüfung 21.12.2026, Punkt 5.0): Renntempo je Rennklasse – Langdistanz wie die Rennstrategie, 70.3 und ohne Klasse wie bisher. Alles erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const V64 = require("../js/v64.js");
const V66 = require("../js/v66.js");
const RST = require("../js/rennstrategie.js");

const SK = {   // erfundenes Zonenprofil: LT1 Rad 200 W, LT1 Lauf 330 s/km (5:30)
  rad_w: [{ z: "Z1", von: null, bis: 160 }, { z: "Z2", von: 160, bis: 200 }, { z: "Z3", von: 200, bis: 240 }, { z: "Z4", von: 240, bis: 257 }, { z: "Z5", von: 257, bis: null }],
  lauf_pace: [{ z: "Z1", von: null, bis: 380 }, { z: "Z2", von: 380, bis: 330 }, { z: "Z3", von: 330, bis: 290 }, { z: "Z4", von: 290, bis: 270 }, { z: "Z5", von: 270, bis: null }],
};

test("5.0 Faktoren: die Langdistanz im Training = tief und hoch der Rennstrategie (eine Quelle der Wahrheit)", () => {
  const F = RST.KLASSEN.lang;
  assert.deepEqual(V64.RENNTEMPO.lang.rad, [F.rad[0], F.rad[2]]);
  assert.deepEqual(V64.RENNTEMPO.lang.lauf, [F.lauf[0], F.lauf[2]]);
});

test("5.0 renntempoBereich: Langdistanz 90–95 % (Rad) bzw. 4–8 % langsamer (Lauf), sonst wie bisher", () => {
  const rl = V64.renntempoBereich("rad", 200, "lang"), rs = V64.renntempoBereich("rad", 200, null), rh = V64.renntempoBereich("rad", 200, "halb");
  assert.deepEqual([rl.lo, rl.hi], [180, 190]);
  assert.deepEqual([rs.lo, rs.hi], [190, 200]);
  assert.deepEqual([rh.lo, rh.hi], [190, 200], "70.3: LT1-nah wie heute");
  const ll = V64.renntempoBereich("lauf", 330, "lang"), ls = V64.renntempoBereich("lauf", 330, null);
  assert.ok(Math.abs(ll.lo - 343.2) < 0.01 && Math.abs(ll.hi - 356.4) < 0.01, "Lauf Langdistanz: 4–8 % langsamer als LT1 (5:43–5:56)");
  assert.ok(Math.abs(ls.lo - 330) < 0.01 && Math.abs(ls.hi - 339.9) < 0.01, "Lauf sonst: bis 3 % langsamer");
  assert.ok(ll.lo > ls.lo && ll.hi > ls.hi, "Langdistanz ist langsamer als bisher");
  assert.equal(V64.renntempoBereich("schwimm", 100, "lang"), null);
  assert.equal(V64.renntempoBereich("rad", null, "lang"), null);
});

test("5.0 Zieltext: «Renntempo» der Langdistanz liegt unter dem der Halbdistanz, die Strategie nennt dieselben Werte", () => {
  const lang = V64.ziel("renntempo", "rad", SK, null, "lang"), std = V64.ziel("renntempo", "rad", SK, null), halb = V64.ziel("renntempo", "rad", SK, null, "halb");
  assert.match(lang, /^180–190 W \(LT1 200 W\)/); assert.match(std, /^190–200 W \(LT1 200 W\)/); assert.equal(halb, std);
  const ln = V64.ziel("renntempo", "lauf", SK, null, "lang"), sn = V64.ziel("renntempo", "lauf", SK, null);
  assert.match(ln, /^5:56–5:43\/km/); assert.match(sn, /^5:40–5:30\/km/);
  // Rennstrategie mit demselben LT1: Rad tief–hoch und Lauf tief–hoch sind dieselben Zahlen
  const S = RST.strategie({ sport: "triathlon", klasse: "lang", rad_km: 180, lauf_km: 42.2, schwimm_m: 3800, ziel_s: 36000 }, { kg: 75, lt1_w: 200, lt1_pace: 330, css_s: 100 });
  assert.deepEqual([S.rad.von, S.rad.bis], [180, 190]);
  assert.equal(S.lauf.von, "5:43"); assert.equal(S.lauf.bis, "5:56");
});

test("5.0 Garmin-Ziel: der Schritt «Renntempo» trägt das Renntempo der Klasse (Rad Watt, Lauf m/s)", () => {
  const std = V66.garminZiel("renntempo", "rad", SK), lang = V66.garminZiel("renntempo", "rad", SK, "lang");
  assert.deepEqual([std.lo, std.hi], [190, 200]); assert.deepEqual([lang.lo, lang.hi], [180, 190]);
  const ls = V66.garminZiel("renntempo", "lauf", SK), ll = V66.garminZiel("renntempo", "lauf", SK, "lang");
  assert.ok(ll.hi < ls.lo + 1e-9 || ll.hi < ls.hi, "Langdistanz: langsamer (kleinere m/s)");
  assert.ok(ll.lo < ls.lo && ll.hi < ls.hi);
  assert.equal(V66.garminZiel("renntempo", "rad", SK, "halb").lo, std.lo);
});

test("5.0 Wochenplan: Einheiten mit Renntempo tragen die Klasse des nächsten A-Rennens; ohne Rennen oder bei 70.3 nicht «lang»", () => {
  const MO = "2026-05-04";
  const woche = (rennen) => V64.woche({ woche: MO, phase: "Wettkampfspezifisch", stunden: 12, modell: "rennspezifisch", rennen, css_s: 100 });
  const mitRT = (w) => w.tage.flatMap((t) => t.einheiten).filter((e) => (e.teile || []).some((x) => x[0] === "renntempo"));
  const lang = mitRT(woche([{ name: "Ironman Test", date: "2026-08-02", prio: "A" }]));
  assert.ok(lang.length >= 1, "die Woche hat Renntempo-Einheiten");
  assert.ok(lang.every((e) => e.klasse === "lang"), "Langdistanz: " + lang.map((e) => e.id + ":" + e.klasse));
  const halb = mitRT(woche([{ name: "Ironman 70.3 Test", date: "2026-08-02", prio: "A" }]));
  assert.ok(halb.every((e) => e.klasse === "halb"));
  const ohne = mitRT(woche([]));
  assert.ok(ohne.every((e) => !e.klasse));
  // die Ziele der Einheit zeigen es
  const e = lang.find((x) => x.sport === "rad" || x.sport === "lauf");
  const z = V64.ziele(e, SK, 100).find((x) => x.key === "renntempo");
  assert.ok(z && /W|\/km/.test(z.text));
  const e0 = (ohne.find((x) => x.sport === e.sport) || null);
  if (e0) assert.notEqual(V64.ziele(e0, SK, 100).find((x) => x.key === "renntempo").text, z.text, "Langdistanz weicht vom Standard ab");
});

test("5.0 V66.einheit: eine gespeicherte Einheit bekommt die Klasse aus dem Kontext der Woche", () => {
  const e = V66.einheit({ uid: "u1", vorlage: "rad_lang_rt", dauer: 180, quelle: "plan" }, { phase: "Wettkampfspezifisch", css_s: 100, klasse: "lang" });
  assert.equal(e.klasse, "lang");
  const o = V66.einheit({ uid: "u2", vorlage: "rad_lang_rt", dauer: 180, quelle: "plan" }, { phase: "Wettkampfspezifisch", css_s: 100 });
  assert.ok(!o.klasse);
  const l = V66.einheit({ uid: "u3", vorlage: "rad_locker", dauer: 60, quelle: "plan" }, { phase: "Grundlage", css_s: 100, klasse: "lang" });
  assert.ok(!l.klasse, "ohne Renntempo-Abschnitt keine Klasse");
});
