// Abnahmetests V9.52.0 (tagesform-1.0, z1-gang-1.0): ein Tageswert aus Erholung, Ampel, Check-in und Belastung; bei Müdigkeit (oder vor einer harten Einheit
// nicht frisch) schlägt der Coach die Grundlage im oberen Z1 vor (Rad, das obere Z1 (Band unter der Obergrenze) statt Z2/FatMax, etwas länger). Alle Werte erfunden. Aufruf: node --test tests/test_v9520.cjs
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const TF = require("../js/tagesform.js");
const V64 = require("../js/v64.js");
const V66 = require("../js/v66.js");
const V73 = require("../js/v73.js");
const V83 = require("../js/v83.js");
const FK = require("../js/formkurve.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const MO = "2026-11-16", MI = "2026-11-18", DO = "2026-11-19", SA = "2026-11-21";
const SK = {   // erfundenes Zonenprofil (Rad: Z1 bis 150 W; Puls Z1 bis 120) – keine echten Werte
  rad_w: [{ z: "Z1", von: null, bis: 150 }, { z: "Z2", von: 150, bis: 190 }, { z: "Z3", von: 190, bis: 230 }, { z: "Z4", von: 230, bis: 245 }, { z: "Z5", von: 245, bis: null }],
  rad_hf: [{ z: "Z1", von: null, bis: 120 }, { z: "Z2", von: 120, bis: 135 }, { z: "Z3", von: 135, bis: 150 }, { z: "Z4", von: 150, bis: 160 }, { z: "Z5", von: 160, bis: null }],
};
/** Bereitschaft wie FK.readiness (nur die Felder, die die Tagesform liest). */
const rd = (o) => ({ status: (o && o.status) || "normal", datum: MI, indikatoren: Object.assign({
  erholung: { status: "gut", wert: 72 }, hrv: { status: "im Bereich", wert7: 60 }, rhr: { status: "im Bereich", diff: 0 }, befinden: { status: "nicht angegeben" },
  last: { status: "üblich" }, schlaf: { status: "ausreichend", wert: 7.4 }, atem: { status: "im Bereich" }, haut: { status: "im Bereich" } }, (o && o.ind) || {}) });
const FRISCH = rd(), MITTEL = rd({ ind: { erholung: { status: "mittel", wert: 45 } } });
const MUEDE = rd({ ind: { erholung: { status: "tief", wert: 28 }, befinden: { status: "mittel", skala: 7, muskel: 5, muede: 3, schlaf: 3, stress: 2 } } });

test("Versionen und Festlegungen", () => {
  assert.deepEqual(TF.VERSIONS, { tagesform: "tagesform-1.0", gang: "z1-gang-1.0" });
  assert.deepEqual(TF.GRENZE, { muede: 3, mittel: 1 }); assert.deepEqual(TF.ERHOLUNG, { rot: 34, gruen: 67 });
  assert.deepEqual(TF.PLUS, { anteil: 0.2, max: 30, min: 15 });
  assert.equal(V64.VERSIONS.z1gang, "z1-gang-1.0");
  assert.equal(V64.Z1_BAND, 0.8);
});

test("Tagesform: frisch, mittel, müde, krank, unklar – mit Gründen", () => {
  const f = TF.wert(FRISCH); assert.equal(f.stufe, "frisch"); assert.equal(f.punkte, 0); assert.ok(f.gruende.some((g) => /Erholung der Nacht 72 %/.test(g)));
  const gelb = TF.wert(rd({ ind: { erholung: { status: "gut", wert: 60 } } })); assert.equal(gelb.stufe, "mittel", "60 % ist im Ring gelb: nie «frisch» daneben"); assert.equal(TF.wert(rd({ ind: { erholung: { status: "gut", wert: 67 } } })).stufe, "frisch");
  const m = TF.wert(MITTEL); assert.equal(m.stufe, "mittel"); assert.equal(m.punkte, 1); assert.ok(m.gruende[0].includes("45 %"));
  const t = TF.wert(MUEDE); assert.equal(t.stufe, "muede"); assert.equal(t.wort, "müde"); assert.equal(t.punkte, 3, "Erholung tief 2 + Beine 5/7 mittel 1");
  assert.ok(t.gruende.some((g) => /Beine 5\/7/.test(g)) && t.gruende.some((g) => /28 %/.test(g)));
  const k = TF.wert(rd({ ind: { krank: { status: "angegeben", zeichen: ["Fieber"] } } })); assert.equal(k.stufe, "krank");
  const u = TF.wert(rd({ ind: { erholung: { status: "unbekannt" }, hrv: { status: "unbekannt" }, rhr: { status: "unbekannt" } } })); assert.equal(u.stufe, "unklar"); assert.equal(u.vertrauen, "gering");
  assert.equal(TF.wert(null).stufe, "unklar"); assert.equal(TF.wert({}).stufe, "unklar");
  // Ampel «vorsichtig» gilt mindestens als müde; ohne Morgenwerte zählt der Check-in allein (ab 3 Punkten)
  assert.equal(TF.wert(rd({ status: "vorsichtig" })).stufe, "muede");
  const nurCheckin = TF.wert(rd({ ind: { erholung: { status: "unbekannt" }, hrv: { status: "unbekannt" }, rhr: { status: "unbekannt" }, befinden: { status: "belastet", skala: 7, muskel: 7, muede: 6, schlaf: 2, stress: 2 } } }));
  assert.equal(nurCheckin.punkte, 2); assert.equal(nurCheckin.stufe, "unklar", "nur der Check-in, ohne Messwerte: noch unklar");
  // Punkte einzeln
  assert.equal(TF.wert(rd({ ind: { hrv: { status: "deutlich unter Referenz", wert7: 41 } } })).punkte, 2);
  assert.equal(TF.wert(rd({ ind: { rhr: { status: "erhöht", diff: 4 } } })).punkte, 1);
  assert.equal(TF.wert(rd({ ind: { last: { status: "hoch" } } })).punkte, 1);
  assert.equal(TF.wert(rd({ ind: { schlaf: { status: "sehr kurz", wert: 4.2 } } })).punkte, 2);
  assert.equal(TF.wert(rd({ ind: { befinden: { status: "belastet", skala: 5, muskel: 5, muede: 1, schlaf: 1, stress: 1 } } })).punkte, 2, "5er-Skala: 5 von 5 = belastet");
});

test("Tagesform aus der echten Bereitschaft (FK.readiness): tiefe Nacht + schwere Beine = müde", () => {
  const days = []; const add = (iso, n) => new Date(Date.parse(iso + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
  for (let i = 70; i >= 1; i--) days.push({ date: add(MI, -i), hrv: 60 + ((i * 7) % 5) - 2, rhr: 50 + ((i * 3) % 3) - 1, sleepH: 7.4 });
  days.push({ date: MI, hrv: 42, rhr: 58, sleepH: 6.8 });
  const bef = [{ date: MI, skala: 7, v: "befinden-2.0", schlaf: 3, muede: 5, muskel: 6, stress: 2 }];
  const r = FK.readiness(days, [], bef, MI), t = TF.wert(r);
  assert.equal(t.stufe, "muede", JSON.stringify(t));
  const r2 = FK.readiness(days.slice(0, -1).concat([{ date: MI, hrv: 61, rhr: 50, sleepH: 7.5 }]), [], [], MI);
  assert.ok(["frisch", "mittel"].includes(TF.wert(r2).stufe));
});

test("Z1 nötig: müde immer, mittel nur vor einer harten Einheit und nur bei der lockeren Grundlage, frisch nie", () => {
  const m = TF.wert(MUEDE), mi = TF.wert(MITTEL), f = TF.wert(FRISCH);
  assert.deepEqual(TF.gangNoetig(m, { art: "locker", folgeHart: false }), { warum: "muede" });
  assert.deepEqual(TF.gangNoetig(m, { art: "lang", folgeHart: false }), { warum: "muede" });
  assert.deepEqual(TF.gangNoetig(mi, { art: "locker", folgeHart: true }), { warum: "vorbereitung" });
  assert.equal(TF.gangNoetig(mi, { art: "locker", folgeHart: false }), null);
  assert.equal(TF.gangNoetig(mi, { art: "lang", folgeHart: true }), null, "lange Ausfahrt nur bei müde");
  assert.equal(TF.gangNoetig(f, { art: "locker", folgeHart: true }), null);
  assert.equal(TF.gangNoetig(TF.wert(rd({ ind: { krank: { status: "angegeben", zeichen: ["Fieber"] } } })), { art: "locker", folgeHart: true }), null);
  assert.equal(TF.gangNoetig(TF.wert(null), { art: "locker", folgeHart: true }), null);
});

test("Zusatzminuten: etwa 20 %, auf 5 min, höchstens 30, mindestens 15, nie über die Grenze", () => {
  assert.equal(TF.plus(120), 20); assert.equal(TF.plus(75), 15); assert.equal(TF.plus(60), 0, "12 min < 15: gleich lang");
  assert.equal(TF.plus(300), 30, "Obergrenze 30 min"); assert.equal(TF.plus(120, 130), 0, "nur 10 min Platz: gleich lang"); assert.equal(TF.plus(120, 145), 20);
  assert.equal(TF.plus(120, 100), 0); assert.equal(TF.plus(null), 0); assert.equal(TF.plus(-5), 0);
});

test("Z1 gleichmässig: Ziel im oberen Z1 (Band, nicht «0 bis Obergrenze»), Garmin, Zwift in der Mitte, Puls bis Z2, Einheit-Seite", () => {
  assert.equal(V64.ziel("z1b", "rad", SK), "120–150 W · Puls bis 120");
  assert.equal(V64.ziel("z1", "rad", SK), "unter 150 W · Puls unter 120", "Z1 als Einrollen bleibt, wie es war");
  assert.equal(V64.ziel("z1b", "lauf", SK), null, "nur Rad");
  assert.deepEqual(V66.garminZiel("z1b", "rad", SK), { art: "watt", lo: 120, hi: 150, offen: false });
  assert.equal(V66.garminZiel("z1", "rad", SK), null, "das gewöhnliche Z1 hat weiter kein Ziel");
  assert.equal(V66.bezug(SK, null, null).rad.wert.z1b, 135, "Zwift und Last rechnen mit der Mitte des Bands");
  assert.equal(V73.ziel("z1b", "rad", SK, null, "leistung"), "120–150 W"); assert.equal(V73.ziel("z1b", "rad", SK, null, "puls"), "Puls bis 120"); assert.equal(V73.ziel("z1b", "rad", SK, null, "rpe"), "RPE 2–3");
  const e = V66.einheit({ uid: "u", vorlage: "rad_locker", dauer: 150, quelle: "eigen", z1: true }, {});
  assert.equal(e.titel, "Grundlage (Z1)"); assert.equal(e.dauer, 150); assert.deepEqual(e.teile, [["z1", 5], ["z1b", 145]]); assert.equal(e.z1, true); assert.ok(!e.fatmax);
  assert.deepEqual(e.minuten, { locker: 150, mittel: 0, hart: 0 }); assert.equal(V64.DREI.z1b, "locker");
  const L = V66.einheit({ uid: "u", vorlage: "rad_lang", dauer: 240, quelle: "eigen", z1: true }, {});
  assert.equal(L.titel, "Lange Ausfahrt (Z1)"); assert.deepEqual(L.teile, [["z1", 10], ["z1b", 230]]);
  const schritte = V73.flach(V73.ausTeilen(e)); assert.ok(schritte.some((s) => s.key === "z1b" && /Z1|ruhig/i.test(s.text)));
  // ohne das Merkmal bleibt alles wie bisher (FatMax-Woche, gewöhnliche Grundlage)
  const fm = V66.einheit({ uid: "u", vorlage: "rad_locker", dauer: 120, quelle: "vorschlag", fatmax: true }, {}); assert.equal(fm.titel, "Grundlage (FatMax)"); assert.ok(!fm.z1);
  assert.ok(!V66.einheit({ uid: "u", vorlage: "rad_locker", dauer: 120, quelle: "vorschlag" }, {}).teile.some(([k]) => k === "z1b"));
  // zu kurz für die Z1-Fassung: bleibt die gewöhnliche Einheit
  assert.ok(!V66.einheit({ uid: "u", vorlage: "rad_locker", dauer: 30, quelle: "eigen", z1: true, }, {}).z1 === false);
  assert.equal(V66.einheitPruefen({ uid: "u", vorlage: "rad_locker", dauer: 150, quelle: "eigen", z1: true }), null);
});

/* ---------- Coach: Anlass «gang» ---------- */
const w0 = V64.woche({ woche: MO, phase: "Grundlage", stunden: 10, modell: "polarisiert" });
const tagW = (w, d) => w.tage.find((t) => t.date === d);
/** Lage wie V83UI.lage (einheiten = plan = Mein Plan; Einheiten mit uid). */
function lage(heute, readiness, extra, opt) {
  const o = opt || {};
  const tage = w0.tage.map((t, i) => {
    const E = t.einheiten.map((e, k) => Object.assign({}, e, { uid: `v-${t.date}-${k}`, quelle: "vorschlag", vorlage: e.id }));
    return { date: t.date, mo: MO, einheiten: E, plan: E, gesperrt: false, rennen: false, vorbei: t.date < heute, verf: (o.verf && o.verf[t.date]) || null, ampel: null, ctx: {}, erledigt: (o.erledigt && o.erledigt[t.date]) || [],
      phase: "Grundlage", erholung: false, laufGrenze: null };
  });
  return Object.assign({ heute, tage, days: [], ampelHeute: null, aktivitaeten: [], entscheide: [], readiness, skalen: SK }, extra || {});
}
const gang = (L) => V83.pruefen(L).vorschlaege.filter((p) => p.anlass === "gang");

test("müde: der Coach schlägt die Grundlage heute im oberen Z1 vor, 20 min länger, mit Grund, Ziel und Rückweg", () => {
  const P = gang(lage(MI, MUEDE)); assert.equal(P.length, 1);
  const p = P[0], o = p.optionen[0];
  assert.equal(p.id, `co-${MI}-gang-v-${MI}-0`); assert.equal(p.date, MI);
  assert.match(p.titel, /Heute: «Grundlage \(FatMax\)» lieber ruhig im oberen Z1\?/);
  assert.match(p.grund[0], /Tagesform heute müde \(Erholung der Nacht 28 % \(tief\)/); assert.match(p.grund[0], /120–150 W/); assert.match(p.grund[0], /15 min länger/); assert.match(p.grund[0], /morgen steht «.*» an/);
  assert.ok(p.grund.some((g) => /harten Einheiten bleiben im Plan/.test(g)));
  assert.equal(o.art, "z1"); assert.match(o.titel, /«Grundlage \(Z1\)» 1 h 30 min statt «Grundlage \(FatMax\)» 1 h 15 min/);
  assert.equal(o.aktionen[0].art, "ersetzen"); assert.equal(o.aktionen[0].einheit.vorlage, "rad_locker"); assert.equal(o.aktionen[0].einheit.dauer, 90); assert.equal(o.aktionen[0].einheit.z1, true);
  assert.equal(o.rueck[0].einheit.fatmax, true, "Zurückholen bringt die FatMax-Fassung wieder");
  assert.equal(V66.einheitPruefen(o.aktionen[0].einheit), null);
  assert.match(o.markiert[0].vorher, /statt «Grundlage \(FatMax\)» 1 h 15 min \(Tagesform müde\)/);
  // die harte Einheit morgen bleibt: der Vorschlag fasst nur die Grundlage an
  assert.ok(p.optionen.length === 1 && o.aktionen.length === 1);
});

test("frisch: kein Vorschlag; mittel nur, wenn morgen eine harte Einheit an Land steht", () => {
  assert.equal(gang(lage(MI, FRISCH)).length, 0);
  assert.equal(gang(lage(MI, MITTEL)).length, 1, "Mittwoch: Donnerstag steht die harte Radeinheit an");
  assert.equal(gang(lage(MI, null)).length, 0, "ohne Bereitschaft nichts");
  // Freitag (Lauf locker, am Samstag lange Ausfahrt – nicht hart): mittel genügt nicht; Grundlage am Samstag: nur müde
  assert.equal(gang(lage("2026-11-20", MITTEL)).length, 0, "Freitag: Laufen locker, bleibt");
  assert.equal(gang(lage(SA, MITTEL)).length, 0, "Samstag lange Ausfahrt: bei «mittel» bleibt sie");
  const sa = gang(lage(SA, MUEDE)); assert.equal(sa.length, 1); assert.equal(sa[0].optionen[0].aktionen[0].einheit.vorlage, "rad_lang");
  assert.equal(sa[0].optionen[0].aktionen[0].einheit.dauer, 165, "die lange Ausfahrt wird nicht länger");
});

test("nie: gesperrt, schon gefahren, von der Ampel gelockert, schon im Z1, krank, nicht Rad, vergangener Tag", () => {
  const L = lage(MI, MUEDE), t = L.tage.find((x) => x.date === MI);
  const mit = (f) => { const l2 = JSON.parse(JSON.stringify(L)); f(l2.tage.find((x) => x.date === MI)); return gang(l2).length; };
  assert.equal(mit((x) => { x.gesperrt = true; }), 0);
  assert.equal(mit((x) => { x.erledigt = ["rad"]; }), 0, "die Fahrt ist schon gemacht");
  assert.equal(mit((x) => { x.einheiten[0].ampel = { von: "vorsichtig" }; }), 0, "die Ampel hat schon gelockert");
  assert.equal(mit((x) => { x.einheiten[0].z1 = true; x.plan[0].z1 = true; }), 0);
  assert.equal(mit((x) => { x.einheiten[0].gesperrt = true; }), 0);
  assert.equal(gang(lage(MI, rd({ ind: { krank: { status: "angegeben", zeichen: ["Fieber"] }, erholung: { status: "tief", wert: 20 } } }))).length, 0, "krank: Ruhetag, das entscheidet die Ampel");
  assert.equal(gang(lage("2026-11-19", MUEDE)).filter((p) => p.date === MI).length, 0, "vergangene Tage nie");
  assert.ok(t.einheiten[0].id === "rad_locker");
  // Laufen: seit V9.53.0 (z1-lauf-1.0) auch Z1-Vorschläge, getestet in tests/test_v9530.cjs
});

test("Verfügbarkeit und Phase begrenzen die Zusatzminuten – nie über die Zeit des Tages", () => {
  const eng = gang(lage(MI, MUEDE, null, { verf: { [MI]: { min: 80, sport: ["rad", "lauf", "schwimm"] } } }));
  assert.equal(eng[0].optionen[0].aktionen[0].einheit.dauer, 75, "nur 5 min Platz: gleich lang");
  assert.ok(!/länger/.test(eng[0].grund[0]));
  const knapp = gang(lage(MI, MUEDE, null, { verf: { [MI]: { min: 60, sport: ["rad"] } } })); assert.equal(knapp.length, 1, "kürzer als der Plan: bleibt der Plan, nie länger");
  assert.equal(gang(lage(MI, MUEDE, null, { verf: { [MI]: { min: 120, sport: ["lauf"] } } })).length, 0, "Rad an diesem Tag nicht erlaubt");
  const weit = gang(lage(MI, MUEDE, null, { verf: { [MI]: { min: 300, sport: ["rad", "lauf"] } } })); assert.equal(weit[0].optionen[0].aktionen[0].einheit.dauer, 90);
});

test("entschieden ist entschieden: abgelehnt kommt nicht zurück; angenommen: Mein Plan zeigt Z1, Rückgängig die FatMax-Fassung", () => {
  const L = lage(MI, MUEDE), p = gang(L)[0];
  const ab = V83.eintrag(p, { status: "abgelehnt", jetzt: "2026-11-18T07:10:00.000Z" });
  assert.equal(gang(Object.assign({}, L, { entscheide: [ab] })).length, 0);
  const an = V83.eintrag(p, { status: "angenommen", option: 0, jetzt: "2026-11-18T07:10:00.000Z" });
  assert.equal(V83.eintragPruefen(an), null); assert.equal(an.art, "z1"); assert.equal(an.anlass, "gang");
  const roh = V64.woche({ woche: MO, phase: "Grundlage", stunden: 10, modell: "polarisiert" });
  const tt = tagW(roh, MI).einheiten[0]; assert.equal(tt.fatmax, true);
  // Mein Plan: die Einheit mit der Kennung des Vorschlags wird ersetzt (V66.aendern, wie V66UI.aendernFolge)
  const uid = p.uid, ctx = { heute: MI, montag: MO, vorschlag: (d) => tagW(roh, d).einheiten.map((e, k) => Object.assign({}, e, { uid: `v-${d}-${k}` })) };
  let E = null;
  for (const a of an.rueck.slice(0, 0).concat(p.optionen[0].aktionen)) { const r = V66.aendern(E, a, ctx); assert.equal(r.fehler, undefined, r.fehler); E = r.eintrag; }
  const neu = V66.meinPlan(roh, E, {}); const x = tagW(neu, MI).einheiten.find((e) => e.uid === uid);
  assert.ok(x, "Einheit vorhanden"); assert.equal(x.z1, true); assert.equal(x.dauer, 90); assert.deepEqual(x.teile.map((t) => t[0]), ["z1", "z1b"]);
  // Rückgängig
  let E2 = E; for (const a of an.rueck) { const r = V66.aendern(E2, a, ctx); assert.equal(r.fehler, undefined, r.fehler); E2 = r.eintrag; }
  const zurueck = tagW(V66.meinPlan(roh, E2, {}), MI).einheiten.find((e) => e.uid === uid);
  assert.equal(zurueck.titel, "Grundlage (FatMax)"); assert.equal(zurueck.dauer, 75); assert.ok(!zurueck.z1);
  // Python prüft denselben Entscheid
  const py = execFileSync("python3", ["-I", "-c", `import sys, json; sys.path.insert(0, ${JSON.stringify(path.join(__dirname, "..", "tools"))}); import tagescoach
for e in json.load(sys.stdin): print("ok" if tagescoach.pruefen(e) is None else "fehler")`], { input: JSON.stringify([an, ab]) }).toString().trim().split("\n");
  assert.deepEqual(py, ["ok", "ok"]);
});

test("Verschieben behält die Z1-Fassung; Verdichten und Tempo-Zusatz fassen sie nicht an", () => {
  const e = V66.einheit({ uid: "u", vorlage: "rad_locker", dauer: 120, quelle: "eigen", z1: true }, {});
  assert.equal(e.z1, true);
  const e2 = V66.einheit({ uid: "u", vorlage: "rad_locker", dauer: 120, quelle: "eigen", z1: true, dicht: { z3: 20 } }, {});
  assert.deepEqual(e2.teile.map((t) => t[0]), ["z1", "z1b"], "keine Tempo-Anteile in der Z1-Fassung");
});

test("Seite und Doku: Modul geladen, im Service Worker, Python kennt Anlass und Art, Anleitung", () => {
  const html = R("index.html");
  assert.ok(html.indexOf('<script src="js/tagesform.js"></script>') > 0 && html.indexOf("js/tagesform.js") < html.indexOf('<script src="js/v83.js"></script>'), "vor dem Coach geladen");
  assert.ok(/"js\/tagesform\.js"/.test(R("sw.js")));
  assert.ok(/umfang\|gang(?:\|ueberschuss)?\)/.test(R("tools/tagescoach.py")) && /"rad", "z1"(?:, "kuerzen")?\)/.test(R("tools/tagescoach.py")));
  assert.ok(/gang: "Tagesform"/.test(R("js/v83-ui.js")));
  assert.ok(/tagesform-1\.0/.test(R("docs/anleitung/plan.md")) && /z1-gang-1\.0/.test(R("docs/anleitung/plan.md")), "plan.md beschreibt die Festlegungen");
  assert.ok(/V9\.52\.0/.test(R("CHANGELOG.md")));
});

test("Service Worker: neuer Cache-Name für V9.52.0", () => assert.match(R("sw.js"), /const CACHE = "notebook-v9(?:520-tagesform|530-planer-fuss|540-lauf-gang|550-spuren-kacheln|560-wochenurteil|570-ringe-tippen|580-eigene-spuren|590-alltags-puls|591-ro-warnung|600-wetter-wind|610-zone-stufe|620-stufentest|630-text-diaet|640-tests-automatisch|650-planer-ruhig|660-start-schneller|670-lange-strecken|680-teilen-netz|690-lauftest-wende|700-werte-im-graf|710-nachher-in-aktivitaet|720-abstecher-weg|730-testumfeld|740-plan-layout|750-anpassung-leise|760-wiedereinstieg|770-coach-auto|780-wetter-plan|790-zeitformat-enduco|800-roboter|810-woche-start|820-quellen-schrift|830-bib-flaeche|850-einheit-roboter|860-plan-einheit|880-heute-schalter|883-brouter-bremse|884-bremse-watchdog|890-plan-anpassung|891-saison-danach|892-skitour-anschluss|900-trainingslager|901-profilbild|902-rennen|903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-/));
