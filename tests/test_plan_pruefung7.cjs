/* Abnahmetests Etappe 7 (V9.99.126, «Schwimmen ausbauen»): zehn neue Schwimm-Einheiten in Anlehnung an die enduco-Listen (Grundlage, Tempo, VO2max), alles Kraul.
   Vorlagen in V64/V66, Ablauf in SW.einheit (schwimmeinheit-1.5), Rotation in der Wochenplanung (Dienstag/Sonntag Grundlage, jede vierte Do-Woche eine Tempo-Form),
   Garmin-Export und Zeit/TL. Nur erfundene Werte. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const SW = require("../js/schwimmen.js");
global.SW = SW;
const V64 = require("../js/v64.js");
const V66 = require("../js/v66.js");
const V94 = require("../js/v94.js");

const GRUND = ["schwimm_armkraft", "schwimm_armpower", "schwimm_ausdauer"];
const TEMPO = ["schwimm_tempo_atmung", "schwimm_tempo_flossen", "schwimm_tempo_int"];
const HART = ["schwimm_hit", "schwimm_hit_flossen", "schwimm_kraft_power", "schwimm_vo2_int"];
const ALLE = GRUND.concat(TEMPO, HART);
const ART = { schwimm_armkraft: "armkraft", schwimm_armpower: "armpower", schwimm_ausdauer: "ausdauer", schwimm_tempo_atmung: "tempo_atmung", schwimm_tempo_flossen: "tempo_flossen",
  schwimm_tempo_int: "tempo_int", schwimm_hit: "hit", schwimm_hit_flossen: "hit_flossen", schwimm_kraft_power: "kraft_power", schwimm_vo2_int: "vo2_int" };
const zonen = (S) => S.bloecke.flatMap((b) => b.teile.map((t) => t.zone));
const opt = (extra) => Object.assign({ min: 60, css_s: 95, pool: 25, woche: 3, tag: 1 }, extra || {});

test("7.1 zehn neue Bausteine mit Art Grundlage/Tempo/VO2max, Stufe und Ersatz", () => {
  assert.equal(ALLE.length, 10);
  for (const id of ALLE) assert.ok(V64.BAUSTEINE[id], id + " fehlt in V64.BAUSTEINE");
  const v = V66.vorlagen("schwimm"), art = (id) => (v.find((x) => x.id === id) || {}).art;
  for (const id of GRUND) assert.equal(art(id), "grundlage", id);
  for (const id of TEMPO) assert.equal(art(id), "tempo", id);
  for (const id of HART) assert.equal(art(id), "vo2max", id);
  for (const id of TEMPO) assert.equal(V64.STUFE_BAUSTEIN[id], "schwelle", id);
  for (const id of HART) assert.equal(V64.STUFE_BAUSTEIN[id], "alles", id);
  for (const id of TEMPO.concat(HART)) assert.ok(V64.ERSATZ[id] && V64.ERSATZ[id].locker, "Ersatz «nur locker» für " + id);
  // Schwimmen hat jetzt eine VO2max-Stufe in «Training planen»
  const stufen = V94.stufen(v).map((s) => s.k || (s.stufe && s.stufe.k));
  assert.ok(stufen.includes("vo2max"), JSON.stringify(stufen));
});

test("7.2 SW.artVon kennt alle zehn, jede Einheit hat Ein- und Ausschwimmen, Meter und Dauer nahe der gewählten Zeit", () => {
  for (const id of ALLE) {
    assert.equal(SW.artVon(id), ART[id], id);
    for (const min of [40, 60, 75]) {
      const S = SW.einheit(SW.artVon(id), opt({ min }));
      assert.ok(S.bloecke.some((b) => b.id === "ein") && S.bloecke.some((b) => b.id === "aus"), id);
      assert.ok(S.meter > 600, `${id} ${min} min: ${S.meter} m`);
      assert.ok(S.dauer_s <= min * 60 * 1.08 && S.dauer_s >= min * 60 * 0.7, `${id} ${min} min: ${S.dauer_s / 60} min`);
    }
  }
});

test("7.3 Zonen: Grundlage ohne Z3/Z5, Tempo mit Z3 ohne Z5, harte Einheiten mit Z5; Kraul überall", () => {
  for (const id of GRUND) { const z = zonen(SW.einheit(ART[id], opt())); assert.ok(!z.includes("z5") && !z.includes("css"), id); assert.ok(z.includes("z2"), id); }
  for (const id of TEMPO) { const z = zonen(SW.einheit(ART[id], opt())); assert.ok(z.includes("z3") && !z.includes("z5"), id); }
  for (const id of HART) { const z = zonen(SW.einheit(ART[id], opt())); assert.ok(z.includes("z5"), id); }
  for (const id of ALLE) for (const b of SW.einheit(ART[id], opt({ stile: [] })).bloecke) for (const t of b.teile) assert.ok(!t.stil || t.stil === "kraul", `${id}: ${t.stil}`);
});

test("7.4 Z5-Tempo liegt schneller als CSS, Z3 knapp darüber; Garmin-Ziel nur mit CSS", () => {
  const z5 = SW.tempo("z5", 95), z3 = SW.tempo("z3", 95);
  assert.ok(z5 && z5[0] < z5[1] && z5[1] < 95, JSON.stringify(z5));
  assert.ok(z3[0] >= 95 - 1, JSON.stringify(z3));
  const S = SW.einheit("hit", opt()), t = S.bloecke.flatMap((b) => b.teile).find((x) => x.zone === "z5");
  assert.ok(t.tempo && t.tempo_s && /RPE/.test(t.rpe), JSON.stringify(t));
  const ohne = SW.einheit("hit", opt({ css_s: null, ref_s: 110 })).bloecke.flatMap((b) => b.teile).find((x) => x.zone === "z5");
  assert.equal(ohne.tempo, null);
});

test("7.5 Hilfsmittel: Flossen-Einheiten nennen Flossen, ohne Flossen kommt keine Flossen-Pflicht; Pull braucht Pullbuoy, Paddles freiwillig", () => {
  const hm = (S) => S.bloecke.flatMap((b) => b.teile.flatMap((t) => t.hilfsmittel || []));
  assert.ok(hm(SW.einheit("tempo_flossen", opt())).includes("flossen"));
  assert.ok(hm(SW.einheit("hit_flossen", opt())).includes("flossen"));
  assert.ok(!hm(SW.einheit("tempo_flossen", opt({ hilfsmittel: ["brett", "pullbuoy"] }))).includes("flossen"));
  assert.ok(!hm(SW.einheit("hit_flossen", opt({ hilfsmittel: [] }))).includes("flossen"));
  assert.ok(hm(SW.einheit("armkraft", opt())).includes("pullbuoy"));
  assert.ok(!hm(SW.einheit("armkraft", opt({ hilfsmittel: ["flossen"] }))).includes("pullbuoy"));
  assert.ok(hm(SW.einheit("kraft_power", opt())).includes("paddles") || SW.einheit("kraft_power", opt()).frei.includes("paddles"));
});

test("7.6 Garmin-Export: jede Einheit liefert Schritte, die Meter stimmen mit dem Ablauf überein, Z5 wird als Intervall mit CSS-Ziel gesendet", () => {
  for (const id of ALLE) {
    const S = SW.einheit(ART[id], opt()), G = V66.garminSchwimm(S, "css");
    assert.ok(!G.fehler && G.schritte > 3, id + " " + JSON.stringify(G.fehler));
    assert.equal(G.meter, S.meter, `${id}: Garmin ${G.meter} m, Ablauf ${S.meter} m`);
  }
  const G = V66.garminSchwimm(SW.einheit("hit", opt()), "css");
  const flach = JSON.stringify(G.steps);
  assert.match(flach, /swim\.css\.offset/);
  assert.match(flach, /schnell/);
});

test("7.7 Ablaufzeilen: Tempo steht bei Z3- und Z5-Serien, dieselben Wiederholungen wie im Ablauf", () => {
  for (const id of TEMPO.concat(HART)) {
    const S = SW.einheit(ART[id], opt()), Z = SW.ablaufZeilen(S).join(" | ");
    const t = S.bloecke.filter((b) => /^serie/.test(b.id)).flatMap((b) => b.teile).find((x) => x.zone === "z3" || x.zone === "z5");
    assert.ok(t.tempo && Z.includes(t.tempo), `${id}: ${Z}`);
    assert.ok(Z.includes(`${t.wdh} × ${t.m} m`), `${id}: ${Z}`);
  }
});

test("7.8 V64.einheit: Ablauf, Teile (z3/vo2), Dauer = gewählte Zeit, TL der Planung nicht «offen»", () => {
  for (const id of ALLE) {
    const e = V64.einheit(id, { d: 60, css_s: 95 });
    assert.ok(e && e.ablauf.length >= 3 && e.zweck && e.quellen.length, id);
    assert.ok(Math.abs(e.dauer - 60) <= 1, `${id}: ${e.dauer}`);
    const s = V66.schaetzung(e, { schwimm: { css: 95 } });
    assert.ok(s.tl > 0 && s.vollstaendig, `${id}: ${JSON.stringify(s)}`);
  }
  for (const id of HART) assert.ok(V64.einheit(id, { d: 60, css_s: 95 }).teile.some((t) => t[0] === "vo2"), id);
  for (const id of TEMPO) assert.ok(V64.einheit(id, { d: 60, css_s: 95 }).teile.some((t) => t[0] === "z3"), id);
});

/* ---------- Wochenplan ---------- */
const sw = (w) => w.tage.flatMap((t) => t.einheiten.filter((e) => e && e.sport === "schwimm").map((e) => ({ wt: t.wt, id: e.id })));
const woche = (k, extra) => V64.woche(Object.assign({ woche: V64.addDays("2027-01-04", 7 * k), phase: "Grundlage", stunden: 11.5, modell: "polarisiert", css_s: 95, abwechslung: true, kurs_bis: "2026-12-15" }, extra || {}));

test("7.9 Rotation: Dienstag und Sonntag nehmen Grundlage-Formen im Wechsel (nie dieselbe Form an beiden Tagen), alle vier kommen vor", () => {
  const gesehen = new Set();
  for (let k = 0; k < 24; k++) {
    const L = sw(woche(k)).filter((e) => e.wt === "Di" || e.wt === "So");
    for (const e of L) assert.ok(["schwimm_locker"].concat(GRUND).includes(e.id), `${k}: ${e.wt} ${e.id}`);
    if (L.length === 2) assert.notEqual(L[0].id, L[1].id, `${k}: ${JSON.stringify(L)}`);
    L.forEach((e) => gesehen.add(e.id));
  }
  for (const id of ["schwimm_locker"].concat(GRUND)) assert.ok(gesehen.has(id), "kommt nie vor: " + id);
});

test("7.10 ohne «Abwechslung» bleibt alles wie bisher (Dienstag und Sonntag schwimm_locker)", () => {
  for (let k = 0; k < 8; k++) for (const e of sw(woche(k, { abwechslung: false })).filter((x) => x.wt === "Di" || x.wt === "So")) assert.equal(e.id, "schwimm_locker");
});

test("7.11 Donnerstag: jede fünfte Woche eine Tempo-Form statt CSS (nie in Erholung, Taper, Lager, Krankheit); HIT-Formen plant die Seite nie von selbst", () => {
  let tempo = 0;
  for (let k = 0; k < 60; k++) for (const extra of [{}, { erholung: true }, { phase: "Taper" }, { lager: 1.3 }, { krank: true }, { phase: "Aufbau" }, { stunden: 8 }]) {
    const L = sw(woche(k, extra));
    for (const e of L) assert.ok(!HART.includes(e.id), `${k} ${JSON.stringify(extra)}: ${e.id}`);
    const t = L.filter((e) => TEMPO.includes(e.id));
    if (t.length) { tempo++; assert.deepEqual(t.map((e) => e.wt), ["Do"]); assert.ok(!extra.erholung && !extra.krank && !extra.lager && extra.phase !== "Taper", JSON.stringify(extra)); }
    assert.ok(L.filter((e) => e.wt === "Do").length <= 1);
  }
  assert.ok(tempo > 20, "Tempo-Formen kommen vor: " + tempo);
});

test("7.12 gewählte Intensität «locker» (Schwimmen) ersetzt Tempo- und HIT-Formen durch lockeres Schwimmen; «bis Schwelle» ersetzt HIT durch eine Tempo-Form", () => {
  for (const id of TEMPO.concat(HART)) assert.equal(V64.kappen(id, "locker"), "schwimm_locker", id);
  for (const id of HART) assert.ok(TEMPO.concat(["schwimm_css"]).includes(V64.kappen(id, "schwelle")), id);
  for (const id of TEMPO) assert.equal(V64.kappen(id, "schwelle"), id);
  for (const id of HART) assert.equal(V64.kappen(id, "alles"), id);
});

test("7.13 Streutest: 300 Einheiten (Zeit, CSS, Becken, Hilfsmittel, Anfänger) – nie ohne Meter, nie Dauer über Wunsch +10 %, Garmin-Meter = Ablauf", () => {
  let n = 0;
  for (const id of ALLE) for (const min of [30, 40, 50, 60, 75, 90]) for (const pool of [25, 50]) for (const hilfsmittel of [undefined, [], ["brett"], ["flossen", "paddles"], ["pullbuoy", "paddles"]]) for (const anfaenger of [false, true]) {
    const S = SW.einheit(ART[id], opt({ min, pool, hilfsmittel, anfaenger, woche: n % 7, tag: n % 7 })); n++;
    assert.ok(S.meter > 0, `${id} ${min}`);
    assert.ok(S.dauer_s <= min * 60 * 1.1, `${id} ${min} ${pool} ${anfaenger}: ${S.dauer_s / 60}`);
    const G = V66.garminSchwimm(S, "css");
    assert.ok(!G.fehler, id); assert.equal(G.meter, S.meter, `${id} ${min} ${pool}`);
  }
  assert.ok(n >= 300);
});

test("7.14 Quelltext: Wissen/Quellen der neuen Bausteine gibt es, Versionskennung schwimmeinheit-1.5", () => {
  assert.equal(SW.VERSIONS.einheit, "schwimmeinheit-1.5");
  const WS = require("../js/wissen.js");
  for (const id of ALLE) for (const q of V64.BAUSTEINE[id].quellen) assert.ok(WS.QUELLEN[q], `${id}: Quelle ${q}`);
  assert.ok(fs.readFileSync(__dirname + "/../js/schwimmen.js", "utf8").includes("schwimmeinheit-1.5"));
});

test("7.15 von Hand eingeplant («Training planen»): Abschnitte und Zonenmarke stimmen (Tempo Z3, harte Formen Z5), Summe = gewählte Dauer", () => {
  for (const id of TEMPO.concat(HART)) {
    for (const dauer of [40, 50, 60, 75]) {
      const e = V66.einheit({ uid: "u7", vorlage: id, dauer, quelle: "eigen" }, { phase: "Aufbau", css_s: 95 });
      assert.ok(e, id);
      const sum = e.teile.reduce((s, t) => s + t[1], 0);
      assert.ok(Math.abs(sum - dauer) <= 1, `${id} ${dauer}: Summe der Abschnitte ${sum}`);
      const harte = e.teile.filter((t) => t[0] === (HART.includes(id) ? "vo2" : "z3"));
      assert.ok(harte.length >= 1 && harte.reduce((s, t) => s + t[1], 0) >= 6, `${id} ${dauer}: harter Abschnitt fehlt (${JSON.stringify(e.teile)})`);
      const m = V94.zoneVon(e.teile);
      assert.ok(m && /Z3|Z5/.test(m.text) && !/^Z2$/.test(m.text), `${id} ${dauer}: Marke ${m && m.text}`);
    }
  }
  for (const id of GRUND) {
    const e = V66.einheit({ uid: "u8", vorlage: id, dauer: 60, quelle: "eigen" }, { phase: "Grundlage", css_s: 95 });
    assert.equal(e.teile.reduce((s, t) => s + t[1], 0), 60, id);
  }
});

test("7.16 Wochen vor dem 28.12.2026 bleiben unverändert (schon geplant oder gesendet): Dienstag/Sonntag schwimm_locker, Donnerstag nie eine Tempo-Form", () => {
  for (let k = 0; k < 40; k++) {
    const mo = V64.addDays("2026-10-05", 7 * k);
    if (mo >= "2026-12-28") break;
    const L = sw(V64.woche({ woche: mo, phase: "Grundlage", stunden: 11.5, modell: "polarisiert", css_s: 95, abwechslung: true, kurs_bis: "2026-09-01" }));
    for (const e of L) assert.ok(e.id === "schwimm_locker" || e.id === "schwimm_css" || e.id.startsWith("schwimm_css") || e.id === "schwimm_pyramide" || e.id === "schwimm_technik" || !ALLE.includes(e.id), `${mo}: ${e.wt} ${e.id}`);
    for (const e of L) assert.ok(!ALLE.includes(e.id), `${mo}: neue Form vor dem Stichtag: ${e.wt} ${e.id}`);
  }
  assert.equal(V64.SCHWIMM_AB, "2026-12-28");
});
