// V9.99.113 Prüfung der Rennstrategie (rennstrategie-1.0, js/rennstrategie.js, js/rennstrategie-ui.js; alles erfundene Werte, keine echten Rennen oder Schwellen):
// Zielwerte je Teilstrecke aus LT1 und CSS, Radzeit aus der Leistung, Summe gegen die Zielzeit, Urteil, was die Zielzeit verlangt, Einzelrennen, Verpflegung, Einbindung.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const RST = require("../js/rennstrategie.js");
const VP = require("../js/verpflegung.js");

const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const W = VP.wahl(VP.produkte({}, []), null, new Map());
const verp = (e) => { const R2 = VP.plan(e, { W, kg: 70, naechsteStd: null, schweiss_ml_h: null, genutzt: new Set() }); return { R: R2, K: VP.knapp(R2, e, {}) }; };
const C = { kg: 70, lt1_w: 200, lt2_w: 230, lt1_pace: 300, lt2_pace: 270, lt1_hf_rad: 140, lt1_hf_lauf: 160, css_s: 110, verpflegung: verp };
const LANG = { sport: "triathlon", schwimm_m: 3800, rad_km: 180, rad_hm: 600, lauf_km: 42.2, lauf_hm: 0, ziel_s: 11 * 3600 };
const HALB = { sport: "triathlon", schwimm_m: 1900, rad_km: 90, rad_hm: 0, lauf_km: 21.1, ziel_s: 5 * 3600 + 1800 };

test("Klasse aus der Radstrecke", () => {
  assert.equal(RST.klasse({ rad_km: 180 }), "lang");
  assert.equal(RST.klasse({ rad_km: 90 }), "halb");
  assert.equal(RST.klasse({ rad_km: 40 }), "olympisch");
  assert.equal(RST.klasse({ rad_km: 20 }), "sprint");
  assert.equal(RST.klasse({ rad_km: 90, klasse: "lang" }), "lang", "gespeicherte Klasse gilt");
  assert.equal(RST.klasse({}), null);
});

test("Radphysik: Leistung und Geschwindigkeit sind Umkehr voneinander, mehr Watt heisst schneller, Steigung kostet Zeit", () => {
  for (const P of [120, 200, 300]) assert.ok(Math.abs(RST.leistungFuer(RST.geschwindigkeit(P, 70, 100, 0), 70, 100, 0) - P) < 0.01);
  assert.ok(RST.radZeit(220, 70, 100, 0) < RST.radZeit(200, 70, 100, 0));
  assert.ok(RST.radZeit(200, 70, 100, 1500) > RST.radZeit(200, 70, 100, 0));
  assert.ok(RST.radZeit(200, 90, 100, 1500) > RST.radZeit(200, 70, 100, 1500), "schwerer ist am Berg langsamer");
  const kmh = (200 * 0 + (100 * 1000) / RST.radZeit(200, 70, 100, 0)) * 3.6;
  assert.ok(kmh > 28 && kmh < 40, `200 W bei 70 kg auf flacher Strecke: ${kmh.toFixed(1)} km/h`);
});

test("Langdistanz: Ziel Rad 0,93 × LT1, Lauf 1,06 × LT1-Pace, CSS × 1,03; Teile und Summe stimmen", () => {
  const S = RST.strategie(LANG, C);
  assert.equal(S.klasse, "lang");
  assert.equal(S.rad.watt, 180);                      // 0,93 × 200 = 186; die Rad-Regel (höchstens 80 % der Leistung an LT2) kappt auf 180 (rad-regel-1.0, V9.99.124)
  assert.equal(S.rad.von, 170); assert.equal(S.rad.bis, 180); assert.equal(S.rad.deckel_wirkt, true);
  assert.equal(S.lauf.pace, "5:18");                  // 300 × 1,06 = 318 s
  assert.equal(S.schwimm.pace100, "1:53");            // 110 × 1,03 = 113,3 s
  assert.equal(S.teile.length, 5);
  assert.deepEqual(S.teile.map((t) => t.art), ["schwimm", "t1", "rad", "t2", "lauf"]);
  const summe = S.teile.reduce((a, t) => a + t.zeit_s, 0);
  assert.ok(Math.abs(summe - S.summe_s) < 0.5, "Summe der Teile = Gesamtzeit");
  assert.ok(S.summe_von_s < S.summe_s && S.summe_s < S.summe_bis_s, "Spanne um die Prognose");
  assert.ok(S.rad.hf_deckel === 140 && S.lauf.hf_deckel === 160, "Puls-Deckel Langdistanz = LT1-Puls");
});

test("Urteil: passt, knapp, zu ehrgeizig und «ohne Ziel» nach der Reserve zur Zielzeit", () => {
  const p = RST.strategie(LANG, C).summe_s;
  const u = (ziel) => RST.strategie(Object.assign({}, LANG, { ziel_s: Math.round(ziel) }), C);
  assert.equal(u(p * 1.05).urteil, "passt");
  assert.equal(u(p * 1.011).urteil, "passt");
  assert.equal(u(p * 1.0).urteil, "knapp");
  assert.equal(u(p * 0.985).urteil, "knapp");
  assert.equal(u(p * 0.95).urteil, "zu ehrgeizig");
  const o = RST.strategie(Object.assign({}, LANG, { ziel_s: null }), C);
  assert.equal(o.urteil, "ohne Ziel"); assert.ok(o.summe_s > 0 && o.reserve_s == null);
  assert.ok(u(p * 1.2).urteil_text.includes("viel Luft"), "sehr lockeres Ziel wird gesagt");
});

test("Was die Zielzeit verlangt: die Radleistung bringt genau die Zielzeit, bei zu ehrgeizigem Ziel steht es im Text", () => {
  const p = RST.strategie(LANG, C), ziel = Math.round(p.summe_s * 0.95), S = RST.strategie(Object.assign({}, LANG, { ziel_s: ziel }), C);
  assert.equal(S.urteil, "zu ehrgeizig");
  assert.ok(S.verlangt.rad_w > S.rad.bis, "verlangt mehr als das obere Ende");
  const radS = ziel - (S.schwimm.zeit_s + 300 + 270 + S.lauf.zeit_s);
  assert.ok(Math.abs(RST.radZeit(S.verlangt.rad_w, 70, 180, 600) - radS) / radS < 0.01, "verlangte Watt führen zur nötigen Radzeit");
  assert.ok(S.urteil_text.includes(`${S.verlangt.rad_w} W`));
  const unmoeglich = RST.strategie(Object.assign({}, LANG, { ziel_s: 8 * 3600 }), C);
  assert.equal(unmoeglich.urteil, "zu ehrgeizig"); assert.ok(/nicht erreichbar/.test(unmoeglich.urteil_text) || unmoeglich.verlangt.anteil_lt1 <= 1.3);
});

test("Halbdistanz: Rad 1,00 × LT1, Lauf 1,02 × LT1-Pace; Höhenmeter beim Laufen kosten Zeit", () => {
  const S = RST.strategie(HALB, C);
  assert.equal(S.klasse, "halb"); assert.equal(S.rad.watt, 200); assert.equal(S.lauf.pace, "5:06");
  assert.equal(S.teile[1].zeit_s, 240); assert.equal(S.teile[3].zeit_s, 180);
  const berg = RST.strategie(Object.assign({}, HALB, { lauf_hm: 200 }), C);
  assert.ok(Math.abs(berg.lauf.zeit_s - S.lauf.zeit_s - 200) < 0.5, "1 s je Höhenmeter");
});

test("Fehlende Werte werden genannt, nichts wird geraten", () => {
  const ohneCss = RST.strategie(HALB, Object.assign({}, C, { css_s: null }));
  assert.equal(ohneCss.urteil, "unvollständig"); assert.equal(ohneCss.summe_s, null); assert.equal(ohneCss.schwimm, null);
  assert.ok(ohneCss.luecken.some((x) => /CSS/.test(x))); assert.ok(ohneCss.rad && ohneCss.lauf, "Rad und Lauf bleiben da");
  const ohneKg = RST.strategie(HALB, Object.assign({}, C, { kg: null }));
  assert.ok(ohneKg.luecken.some((x) => /75 kg/.test(x)) && ohneKg.summe_s > 0);
  const ohneLt = RST.strategie(HALB, Object.assign({}, C, { lt1_w: null, lt1_pace: null }));
  assert.equal(ohneLt.rad, null); assert.equal(ohneLt.lauf, null); assert.equal(ohneLt.urteil, "unvollständig"); assert.equal(ohneLt.luecken.length, 2);
  const ohneRad = RST.strategie({ sport: "triathlon", schwimm_m: 750, lauf_km: 5 }, C);
  assert.equal(ohneRad.klasse, null); assert.ok(ohneRad.luecken[0].includes("Radstrecke"));
  assert.equal(RST.strategie(null, C).luecken[0], "Sportart fehlt.");
});

test("Olympisch und Sprint sind als Näherung gekennzeichnet", () => {
  const S = RST.strategie({ sport: "triathlon", schwimm_m: 1500, rad_km: 40, lauf_km: 10 }, C);
  assert.equal(S.klasse, "olympisch"); assert.ok(S.annahmen.some((x) => /Näherung/.test(x)));
  assert.ok(S.rad.watt > 200, "über LT1");
});

test("Verpflegung: Vortage und Frühstück nach Gewicht, Rad und Lauf mit g/h aus verpflegung.js, ohne Verpflegung-Rückruf keine Mengen", () => {
  const S = RST.strategie(LANG, C), V = S.verpflegung;
  assert.ok(/8–12 g/.test(V.vorher[0]) && /560–840 g/.test(V.vorher[0]), "8–12 g/kg bei 70 kg");
  assert.ok(/70–140 g/.test(V.vorher[1]), "Frühstück 1–2 g/kg");
  assert.equal(V.rad.g_h, 60); assert.ok(V.rad.gramm > 250);
  assert.ok(V.lauf.g_h >= 45); assert.equal(V.gesamt_g, V.rad.gramm + V.lauf.gramm);
  assert.ok(V.trinken[0].includes("nach Durst"));
  assert.ok(!V.rad.wann.includes("harten"), "im Rennen kein Hinweis auf harte Abschnitte");
  const ohne = RST.strategie(LANG, Object.assign({}, C, { verpflegung: undefined }));
  assert.equal(ohne.verpflegung.rad, null); assert.equal(ohne.verpflegung.gesamt_g, null); assert.ok(ohne.verpflegung.vorher.length >= 2);
  const heiss = RST.strategie(LANG, Object.assign({}, C, { schweiss_ml_h: 620 }));
  assert.ok(heiss.verpflegung.trinken.some((x) => /600 ml/.test(x)), "Schweissverlust gerundet genannt");
});

test("Laufrennen: Marathon-Schwellen 60 % und 85 %, Halbmarathon 85 % und 100 %", () => {
  const l = (km, pace) => RST.strategie({ sport: "lauf", km, ziel_s: Math.round(km * pace) }, C).urteil;
  assert.equal(l(42.2, 300 - 0.5 * 30), "passt");           // 50 %
  assert.equal(l(42.2, 300 - 0.7 * 30), "knapp");           // 70 %
  assert.equal(l(42.2, 300 - 0.95 * 30), "zu ehrgeizig");   // 95 %
  assert.equal(l(21.1, 300 - 0.8 * 30), "passt");
  assert.equal(l(21.1, 300 - 0.95 * 30), "knapp");
  assert.equal(l(21.1, 300 - 1.1 * 30), "zu ehrgeizig");
  const S = RST.strategie({ sport: "lauf", km: 10, ziel_s: 10 * 280 }, C);
  assert.equal(S.lauf.pace, "4:40"); assert.ok(S.lauf.start_pace === "4:48");
  assert.equal(RST.strategie({ sport: "lauf", km: 10 }, C).urteil, "ohne Ziel");
  assert.equal(RST.strategie({ sport: "lauf", ziel_s: 3000 }, C).luecken[0], "Strecke fehlt.");
  assert.equal(RST.strategie({ sport: "lauf", km: 10, ziel_s: 3000 }, Object.assign({}, C, { lt2_pace: null })).urteil, "unvollständig");
});

test("Radrennen: nötige Leistung aus der Zielzeit, Einordnung gegen LT1; Schwimmrennen gegen CSS", () => {
  const S = RST.strategie({ sport: "rad", km: 100, hm: 0, ziel_s: 4 * 3600 }, C);
  assert.equal(S.rad.watt % 5, 0); assert.ok(S.rad.kmh > 24 && S.rad.kmh < 26);
  assert.equal(S.urteil, "passt"); assert.ok(S.urteil_text.includes("LT1"));
  assert.equal(RST.strategie({ sport: "rad", km: 100, hm: 0, ziel_s: 2.5 * 3600 }, C).urteil, "zu ehrgeizig");
  const sw = (m, ziel) => RST.strategie({ sport: "schwimm", schwimm_m: m, ziel_s: ziel }, C).urteil;
  assert.equal(sw(3000, 3000 * 1.15 * 1.1), "passt");         // 1,15 × CSS = 126 s/100 m … deutlich langsamer
  assert.equal(sw(1500, 1500 / 100 * 98), "zu ehrgeizig");    // schneller als CSS
  assert.equal(RST.strategie({ sport: "schwimm", schwimm_m: 1500, ziel_s: 1500 / 100 * 110 }, Object.assign({}, C, { css_s: null })).urteil, "unvollständig");
});

test("MTB, Trail und Skitour: nur Verpflegung nach der Zielzeit, keine Watt und keine Pace", () => {
  for (const sport of ["mtb", "trail", "ski"]) {
    const S = RST.strategie({ sport, km: 50, hm: 2000, ziel_s: 5 * 3600 }, C);
    assert.equal(S.nur_verpflegung, true); assert.equal(S.rad, null); assert.equal(S.lauf, null); assert.ok(S.verpflegung.rad.g_h > 0);
  }
  const o = RST.strategie({ sport: "mtb", km: 50 }, C); assert.ok(o.luecken.some((x) => /Zielzeit/.test(x)));
});

test("Kurzform für die Zeile im Rennen-Blatt", () => {
  assert.equal(RST.kurz(RST.strategie(HALB, C)), "Rad 200 W · Lauf 5:06/km");
  assert.equal(RST.kurz(RST.strategie({ sport: "schwimm", schwimm_m: 1500, ziel_s: 1800 }, C)), "2:00/100 m");
  assert.equal(RST.kurz(null), null);
});

test("Einbindung: Skripte in index.html und Offline-Liste, Zeile im Rennen-Blatt, kein Namenskonflikt mit RS, nur Variablen im CSS", () => {
  const idx = R("index.html"), sw = R("sw.js"), ui = R("js/v75-ui.js"), css = R("css/v6.css");
  assert.ok(idx.includes('<script src="js/rennstrategie.js"></script>') && idx.includes('<script src="js/rennstrategie-ui.js"></script>'));
  assert.ok(sw.includes('"js/rennstrategie.js"') && sw.includes('"js/rennstrategie-ui.js"'));
  assert.ok(/data-rn-strategie/.test(ui) && /RSUI\.blatt\(r/.test(ui) && /r\.date >= heute\(\)/.test(ui), "nur für kommende Rennen");
  assert.ok(/root\.RST = factory\(/.test(R("js/rennstrategie.js")), "eigener Name, RS gehört route-speichern.js");
  assert.ok(!/\bRS\./.test(R("js/rennstrategie.js")) && !/window\.RS\b/.test(R("js/rennstrategie-ui.js")));
  assert.ok(idx.indexOf("js/verpflegung-ui.js") < idx.indexOf("js/rennstrategie.js"));
  const rs = css.split("\n").filter((l) => /^\.rs-/.test(l));
  assert.ok(rs.length >= 6 && rs.every((l) => !/#[0-9a-fA-F]{3,8}\b|rgb\(/.test(l)), "Farben nur über Variablen");
  assert.ok(/VPUI\.gewicht|vp\.gewicht/.test(R("js/rennstrategie-ui.js")) && /U\.gewicht = /.test(R("js/verpflegung-ui.js")));
});
