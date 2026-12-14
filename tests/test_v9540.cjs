// Abnahmetests V9.54.0 (z1-lauf-1.0): die Tagesform steuert auch die lockere Lauf-Einheit. Müde (oder nicht frisch vor einer harten Einheit) → der Lauf heute im oberen Z1:
// vom Beginn von Z2 bis 30 s/km langsamer, Puls bis zum Beginn von Z2, gleich lang (kein Zuschlag). Alle Werte erfunden. Aufruf: node --test tests/test_v9540.cjs
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const V64 = require("../js/v64.js");
const V66 = require("../js/v66.js");
const V73 = require("../js/v73.js");
const V83 = require("../js/v83.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const MO = "2026-11-16", MI = "2026-11-18", FR = "2026-11-20", SA = "2026-11-21", SO = "2026-11-22";
const SK = {   // erfundenes Zonenprofil: Laufen Z2 ab 6:25/km (385 s), Puls Z1 bis 127; Rad nur für die Vergleiche
  rad_w: [{ z: "Z1", von: null, bis: 150 }, { z: "Z2", von: 150, bis: 190 }, { z: "Z3", von: 190, bis: 230 }, { z: "Z4", von: 230, bis: 245 }, { z: "Z5", von: 245, bis: null }],
  rad_hf: [{ z: "Z1", von: null, bis: 120 }, { z: "Z2", von: 120, bis: 135 }, { z: "Z3", von: 135, bis: 150 }, { z: "Z4", von: 150, bis: 160 }, { z: "Z5", von: 160, bis: null }],
  lauf_pace: [{ z: "Z1", von: null, bis: 385 }, { z: "Z2", von: 385, bis: 320 }, { z: "Z3", von: 320, bis: 278 }, { z: "Z4", von: 278, bis: 262 }, { z: "Z5", von: 262, bis: null }],
  lauf_hf: [{ z: "Z1", von: null, bis: 127 }, { z: "Z2", von: 127, bis: 146 }, { z: "Z3", von: 146, bis: 171 }, { z: "Z4", von: 171, bis: 184 }, { z: "Z5", von: 184, bis: null }],
};
const rd = (o) => ({ status: (o && o.status) || "normal", datum: MI, indikatoren: Object.assign({
  erholung: { status: "gut", wert: 72 }, hrv: { status: "im Bereich", wert7: 60 }, rhr: { status: "im Bereich", diff: 0 }, befinden: { status: "nicht angegeben" },
  last: { status: "üblich" }, schlaf: { status: "ausreichend", wert: 7.4 }, atem: { status: "im Bereich" }, haut: { status: "im Bereich" } }, (o && o.ind) || {}) });
const FRISCH = rd(), MITTEL = rd({ ind: { erholung: { status: "mittel", wert: 45 } } });
const MUEDE = rd({ ind: { erholung: { status: "tief", wert: 28 }, befinden: { status: "mittel", skala: 7, muskel: 5, muede: 3, schlaf: 3, stress: 2 } } });

test("Versionen und Festlegungen", () => {
  assert.equal(V64.VERSIONS.z1lauf, "z1-lauf-1.0"); assert.equal(V64.VERSIONS.z1gang, "z1-gang-1.0");
  assert.equal(V64.Z1_LAUF_PLUS, 30);
});

test("Ziele: Laufen oberes Z1 = Beginn von Z2 bis 30 s/km langsamer, Puls bis Z2-Beginn (Seite, Einheit-Seite, Garmin, Last)", () => {
  assert.equal(V64.ziel("z1b", "lauf", SK), "6:25–6:55/km · Puls bis 127");
  assert.equal(V73.ziel("z1b", "lauf", SK, null, "pace"), "6:25–6:55/km");
  assert.equal(V73.ziel("z1b", "lauf", SK, null, "puls"), "Puls bis 127");
  assert.equal(V73.ziel("z1b", "lauf", SK, null, "rpe"), "RPE 2–3");
  const g = V66.garminZiel("z1b", "lauf", SK);
  assert.equal(g.art, "tempo"); assert.ok(Math.abs(g.lo - 1000 / 415) < 0.001 && Math.abs(g.hi - 1000 / 385) < 0.001, JSON.stringify(g)); assert.ok(g.lo < g.hi);
  const b = V66.bezug(SK, null, null); assert.equal(b.lauf.pace.z1b, 400, "Last: Mitte des Bands");
  assert.equal(V64.ziel("z1b", "lauf", { lauf_pace: [] }), null, "ohne Skala nie geraten");
  assert.equal(V64.ziel("z1b", "rad", SK), "120–150 W · Puls bis 120", "Rad unverändert");
});

test("Einheit: lauf_locker, lauf_lang und lauf_fatmax mit z1 → Z1-Fassung, gleiche Dauer", () => {
  const e = V66.einheit({ uid: "u", vorlage: "lauf_locker", dauer: 60, quelle: "eigen", z1: true }, {});
  assert.equal(e.titel, "Lauf locker (Z1)"); assert.equal(e.dauer, 60); assert.deepEqual(e.teile, [["z1", 5], ["z1b", 55]]); assert.equal(e.z1, true);
  assert.deepEqual(e.minuten, { locker: 60, mittel: 0, hart: 0 }); assert.match(e.ablauf[1], /der Puls vor der Pace/);
  const l = V66.einheit({ uid: "u", vorlage: "lauf_lang", dauer: 100, quelle: "eigen", z1: true }, {});
  assert.equal(l.titel, "Langer Lauf (Z1)"); assert.deepEqual(l.teile, [["z1", 10], ["z1b", 90]]);
  const f = V66.einheit({ uid: "u", vorlage: "lauf_fatmax", dauer: 60, quelle: "eigen", z1: true }, {});
  assert.equal(f.titel, "Lauf locker (Z1)"); assert.deepEqual(f.teile, [["z1", 5], ["z1b", 55]]);
  const schritte = V73.flach(V73.ausTeilen(e)); assert.ok(schritte.some((s) => s.key === "z1b" && /oberen Z1/.test(s.text)), "Text der Einheit-Seite");
  // ohne das Merkmal und zu kurz: wie bisher
  assert.ok(!V66.einheit({ uid: "u", vorlage: "lauf_locker", dauer: 60, quelle: "eigen" }, {}).z1);
  assert.ok(!V66.einheit({ uid: "u", vorlage: "lauf_locker", dauer: 25, quelle: "eigen", z1: true }, {}).z1);
  assert.ok(!V66.einheit({ uid: "u", vorlage: "lauf_vo2", dauer: 50, quelle: "eigen", z1: true }, {}).z1, "harte Einheiten nie");
  assert.equal(V66.einheitPruefen({ uid: "u", vorlage: "lauf_locker", dauer: 60, quelle: "eigen", z1: true }), null);
});

/* ---------- Coach ---------- */
const w0 = V64.woche({ woche: MO, phase: "Grundlage", stunden: 10, modell: "polarisiert" });
const tagW = (w, d) => w.tage.find((t) => t.date === d);
function lage(heute, readiness, opt) {
  const o = opt || {};
  const tage = w0.tage.map((t) => {
    const E = t.einheiten.map((e, k) => Object.assign({}, e, { uid: `v-${t.date}-${k}`, quelle: "vorschlag", vorlage: e.id }));
    return { date: t.date, mo: MO, einheiten: E, plan: E, gesperrt: false, rennen: false, vorbei: t.date < heute, verf: (o.verf && o.verf[t.date]) || null, ampel: null, ctx: {}, erledigt: (o.erledigt && o.erledigt[t.date]) || [],
      phase: "Grundlage", erholung: false, laufGrenze: null };
  });
  return { heute, tage, days: [], ampelHeute: null, aktivitaeten: [], entscheide: [], readiness, skalen: SK };
}
const gang = (L) => V83.pruefen(L).vorschlaege.filter((p) => p.anlass === "gang");

test("müde, Freitag «Lauf locker»: Vorschlag im oberen Z1, gleich lang, mit Ziel, Grund und Rückweg", () => {
  const P = gang(lage(FR, MUEDE)); assert.equal(P.length, 1);
  const p = P[0], o = p.optionen[0];
  assert.equal(p.id, `co-${FR}-gang-v-${FR}-0`); assert.match(p.titel, /Heute: «Lauf locker» lieber ruhig im oberen Z1\?/);
  assert.match(p.grund[0], /Tagesform heute müde/); assert.match(p.grund[0], /der Lauf im oberen Z1 \(6:25–6:55\/km\)/); assert.ok(!/länger/.test(p.grund[0]), "kein Zuschlag beim Laufen");
  assert.ok(p.grund.some((g) => /Puls mehr als die Pace/.test(g) && /kein Zuschlag/.test(g)));
  assert.ok(p.grund.some((g) => /harten Einheiten bleiben im Plan/.test(g)));
  assert.equal(o.art, "z1"); assert.match(o.titel, /«Lauf locker \(Z1\)» 45 min statt «Lauf locker» 45 min/);
  const a = o.aktionen[0]; assert.equal(a.art, "ersetzen"); assert.equal(a.einheit.vorlage, "lauf_locker"); assert.equal(a.einheit.dauer, 45); assert.equal(a.einheit.z1, true);
  assert.ok(!o.rueck[0].einheit.z1); assert.equal(V66.einheitPruefen(a.einheit), null);
  assert.match(o.markiert[0].vorher, /statt «Lauf locker» 45 min \(Tagesform müde\)/);
});

test("Sonntag: der lange Lauf – nur müde; mittel genügt nicht; frisch nie", () => {
  const so = gang(lage(SO, MUEDE)); assert.equal(so.length, 1);
  assert.equal(so[0].optionen[0].aktionen[0].einheit.vorlage, "lauf_lang"); assert.equal(so[0].optionen[0].aktionen[0].einheit.dauer, 85);
  assert.match(so[0].optionen[0].titel, /«Langer Lauf \(Z1\)»/);
  assert.equal(gang(lage(SO, MITTEL)).length, 0); assert.equal(gang(lage(SO, FRISCH)).length, 0); assert.equal(gang(lage(FR, FRISCH)).length, 0);
  assert.equal(gang(lage(FR, null)).length, 0, "ohne Bereitschaft nichts");
});

test("mittel: nur, wenn morgen eine harte Einheit an Land steht", () => {
  assert.equal(gang(lage(FR, MITTEL)).length, 0, "Samstag lange Ausfahrt ist nicht hart");
  const L = lage(FR, MITTEL), sa = L.tage.find((t) => t.date === SA), don = L.tage.find((t) => t.date === "2026-11-19");
  sa.einheiten = don.einheiten.map((e, k) => Object.assign({}, e, { uid: `v-${SA}-${k}` })); sa.plan = sa.einheiten;       // Samstag: harte Radeinheit
  const P = gang(L); assert.equal(P.length, 1); assert.match(P[0].grund[0], /morgen steht «.*» an/);
  assert.match(P[0].grund.join(" "), /Ein ruhiger Lauf heute lässt dich für die harte Einheit morgen frischer/);
});

test("nie: gesperrt, schon gelaufen, von der Ampel gelockert, schon im Z1, Laufen an diesem Tag nicht erlaubt", () => {
  const L = lage(FR, MUEDE);
  const mit = (f) => { const l2 = JSON.parse(JSON.stringify(L)); f(l2.tage.find((x) => x.date === FR)); return gang(l2).length; };
  assert.equal(mit((x) => { x.gesperrt = true; }), 0);
  assert.equal(mit((x) => { x.erledigt = ["lauf"]; }), 0, "der Lauf ist schon gemacht");
  assert.equal(mit((x) => { x.einheiten[0].ampel = { von: "vorsichtig" }; }), 0);
  assert.equal(mit((x) => { x.einheiten[0].z1 = true; x.plan[0].z1 = true; }), 0);
  assert.equal(gang(lage(FR, MUEDE, { verf: { [FR]: { min: 120, sport: ["rad", "schwimm"] } } })).length, 0, "Laufen laut Verfügbarkeit nicht erlaubt");
  assert.equal(gang(lage(FR, MUEDE, { verf: { [FR]: { min: 60, sport: ["lauf"] } } })).length, 1, "mit Zeit für den Lauf: ja");
  assert.equal(gang(lage(MI, MUEDE)).filter((p) => /Lauf/.test(p.titel)).length, 0, "am Mittwoch ist die Rad-Grundlage dran, kein Lauf");
});

test("angenommen: Mein Plan zeigt «Lauf locker (Z1)»; Rückgängig stellt die alte Einheit her; Python prüft den Entscheid", () => {
  const L = lage(FR, MUEDE), p = gang(L)[0];
  const an = V83.eintrag(p, { status: "angenommen", option: 0, jetzt: "2026-11-20T07:10:00.000Z" });
  assert.equal(V83.eintragPruefen(an), null); assert.equal(an.art, "z1"); assert.equal(an.anlass, "gang");
  const roh = V64.woche({ woche: MO, phase: "Grundlage", stunden: 10, modell: "polarisiert" });
  const uid = p.uid, ctx = { heute: FR, montag: MO, vorschlag: (d) => tagW(roh, d).einheiten.map((e, k) => Object.assign({}, e, { uid: `v-${d}-${k}` })) };
  let E = null;
  for (const a of p.optionen[0].aktionen) { const r = V66.aendern(E, a, ctx); assert.equal(r.fehler, undefined, r.fehler); E = r.eintrag; }
  const x = tagW(V66.meinPlan(roh, E, {}), FR).einheiten.find((e) => e.uid === uid);
  assert.ok(x); assert.equal(x.titel, "Lauf locker (Z1)"); assert.equal(x.z1, true); assert.equal(x.dauer, 45); assert.deepEqual(x.teile.map((t) => t[0]), ["z1", "z1b"]);
  let E2 = E; for (const a of an.rueck) { const r = V66.aendern(E2, a, ctx); assert.equal(r.fehler, undefined, r.fehler); E2 = r.eintrag; }
  const z = tagW(V66.meinPlan(roh, E2, {}), FR).einheiten.find((e) => e.uid === uid); assert.equal(z.titel, "Lauf locker"); assert.ok(!z.z1);
  const py = execFileSync("python3", ["-I", "-c", `import sys, json; sys.path.insert(0, ${JSON.stringify(path.join(__dirname, "..", "tools"))}); import tagescoach
for e in json.load(sys.stdin): print("ok" if tagescoach.pruefen(e) is None else "fehler")`], { input: JSON.stringify([an]) }).toString().trim();
  assert.equal(py, "ok");
});

test("Seite und Doku: Hinweis auf Heute nennt Rad und Lauf, Anleitung, Service-Worker-Name", () => {
  assert.match(R("js/v55.js"), /Die lockere Einheit \(Rad oder Lauf\) kann heute ruhiger sein/);
  assert.match(R("docs/anleitung/plan.md"), /z1-lauf-1\.0/); assert.match(R("CHANGELOG.md"), /V9\.54\.0/);
  assert.match(R("sw.js"), /const CACHE = "notebook-v9(?:540-lauf-gang|550-spuren-kacheln|560-wochenurteil|570-ringe-tippen|580-eigene-spuren|590-alltags-puls|591-ro-warnung|600-wetter-wind|610-zone-stufe|620-stufentest|630-text-diaet|640-tests-automatisch|650-planer-ruhig|660-start-schneller|670-lange-strecken|680-teilen-netz|690-lauftest-wende|700-werte-im-graf|710-nachher-in-aktivitaet|720-abstecher-weg|730-testumfeld|740-plan-layout|750-anpassung-leise|760-wiedereinstieg|770-coach-auto|780-wetter-plan|790-zeitformat-enduco|800-roboter|810-woche-start|820-quellen-schrift|830-bib-flaeche|850-einheit-roboter|860-plan-einheit|880-heute-schalter|883-brouter-bremse|884-bremse-watchdog|890-plan-anpassung|891-saison-danach|892-skitour-anschluss|900-trainingslager|901-profilbild|902-rennen|903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-/);
  assert.match(R("docs/offen-nach-v55.md"), /253\. \*\*V9\.54\.0/);
});
