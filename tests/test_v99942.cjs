/* V9.99.42 – Blätter «Deine Reaktionen» (js/reaktionen.js, js/reaktionen-ui.js, reaktionen-blatt-1.0) und «Ausdauer und Verpflegung» (js/ausdauer.js, js/ausdauer-ui.js, ausdauer-blatt-1.0):
   Anordnung ohne neue Rechnung, Einbindung in index.html, sw.js, js/v7-ui.js, Aussehen, Dokumentation. Alle Werte in diesem Test sind erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const RE = require("../js/reaktionen.js");
const AD = require("../js/ausdauer.js");
const FK = require("../js/formkurve.js");
const V82 = require("../js/v82.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const ohneKommentare = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

/* ------------------------------------------------------------------ Deine Reaktionen */
const MIN = { faelle: 6, wochen: 4, paare: 8, block: 3 };

test("Reaktionen: Version, Gruppen, Einteilungen und vier Themen", () => {
  assert.equal(RE.VERSION, "reaktionen-blatt-1.0");
  assert.deepEqual(RE.GRUPPEN.map((g) => g[0]), ["intensiv", "rad", "lauf", "lang"]);
  assert.deepEqual(RE.DIMS.map((d) => d[0]), ["harte", "stunden", "laufkm"]);
  assert.deepEqual(RE.THEMEN.map((t) => t[0]), ["erholung", "vertraeglich", "verteilung", "bloecke"]);
  assert.equal(RE.datum("2026-11-02"), "2.11.");
  assert.equal(RE.bereich("2026-11-02", "2026-11-29"), "2.11.–29.11.");
});

test("Erholung: Urteil je Tag, zu wenig Fälle, kein klares Bild", () => {
  const E = (n, t) => ({ gruppen: { intensiv: { n } }, erholtTag: t });
  assert.deepEqual(RE.erholung(E(3, 1), MIN), { wort: "Zu wenig Daten", ton: "muted", sub: "3 von 6 harten Einheiten" });
  assert.equal(RE.erholung(E(40, 1), MIN).wort, "Schnell erholt");
  assert.equal(RE.erholung(E(40, 1), MIN).ton, "good");
  assert.equal(RE.erholung(E(40, 2), MIN).wort, "Erholt ab Tag 2");
  assert.equal(RE.erholung(E(40, 3), MIN).ton, "warn");
  assert.equal(RE.erholung(E(40, null), MIN).wort, "Kein klares Bild");
  assert.equal(RE.erholung(null, MIN).wort, "Nicht berechenbar", "nichts erfinden, wenn die Rechnung nichts liefert");
});

test("Verträglichkeit: Grenze, bisher verträglich, noch zu wenig, zu wenig Daten", () => {
  const dim = (o) => Object.assign({ bezug: "2", bis: "3", ab: null, gruppen: [{ label: "1", genug: true }, { label: "2", genug: true }, { label: "3", genug: true }] }, o);
  const T = (d) => ({ n: 40, dim: { harte: d, stunden: d, laufkm: d } });
  assert.equal(RE.vertraeglich(T(dim({ ab: "4+" })), MIN).wort, "Grenze erkennbar");
  assert.equal(RE.vertraeglich(T(dim({})), MIN).wort, "Bisher verträglich");
  assert.equal(RE.vertraeglich(T(dim({ bis: "2", gruppen: [{ label: "1", genug: true }, { label: "2", genug: true }, { label: "3", genug: false }] })), MIN).wort, "Noch zu wenig für mehr");
  assert.equal(RE.vertraeglich(T(dim({ bezug: null })), MIN).wort, "Zu wenig Daten");
  assert.equal(RE.kurzDim(dim({ ab: "4+" }), "Harte Einheiten"), "Harte Einheiten: üblich 2, bis 3 ohne Verschlechterung, ab 4+ schlechter");
  assert.equal(RE.kurzDim(null, "Harte Einheiten"), "Harte Einheiten: noch zu wenig Wochen");
  assert.equal(RE.kurzDim(dim({ bezug: "6–8 h", bis: "ab 14 h" }), "Wochenstunden"), "Wochenstunden: üblich 6–8 h, auch ab 14 h ohne Verschlechterung", "kein «bis ab»");
  assert.equal(RE.kurzDim(dim({ bis: "4+" }), "Harte Einheiten"), "Harte Einheiten: üblich 2, auch 4+ ohne Verschlechterung");
});

test("Verteilung: gemischt, in eine Richtung, kein klarer Zusammenhang, zu wenig", () => {
  const Z = (...st) => ({ n: 20, zusammenhang: st.map((status, i) => ({ name: "Z" + i, status, n: 20, rho: 0.4 })) });
  assert.equal(RE.verteilung(Z("negativ", "positiv"), MIN).wort, "Gemischt");
  const neg = RE.verteilung(Z("negativ", "kein"), MIN), pos = RE.verteilung(Z("positiv", "kein"), MIN);
  assert.deepEqual([neg.wort, neg.ton, pos.ton], ["Zusammenhang erkennbar", "warn", "good"]);
  assert.equal(RE.verteilung(Z("kein", "unklar"), MIN).wort, "Kein klarer Zusammenhang");
  assert.equal(RE.verteilung(Z("zu wenig", "zu wenig"), MIN).wort, "Zu wenig Daten");
  const z = RE.zusammenhang({ status: "negativ", rho: -0.3, n: 23 }, MIN);
  assert.deepEqual([z.wort, z.ton], ["Schlechtere Effizienz", "warn"]);
  assert.ok(z.sub.includes("−0,30") && z.sub.includes("23 Block-Paare"), z.sub);
  assert.equal(RE.zusammenhang({ status: "zu wenig", n: 5 }, MIN).sub, "5 von 8 Block-Paaren");
});

test("Blockbilanz: letzter Block, Fitness steigt, sinkt, hält, offen", () => {
  const B = (f) => ({ bloecke: [{ von: "2026-10-05", bis: "2026-11-01", harte: 4, bilanz: { fitness: "hält" } }, { von: "2026-11-02", bis: "2026-11-29", harte: 7, bilanz: { fitness: f } }] });
  assert.deepEqual(RE.bloecke(B("steigt")), { wort: "Fitness steigt", ton: "good", sub: "Letzter Block 2.11.–29.11. · 7 harte Einheiten" });
  assert.equal(RE.bloecke(B("sinkt")).ton, "warn");
  assert.equal(RE.bloecke(B("hält")).wort, "Fitness hält");
  assert.equal(RE.bloecke(B(undefined)).wort, "Noch offen");
  assert.equal(RE.bloecke({ bloecke: [] }).wort, "Nicht berechenbar");
});

test("Reaktionen: Hauptliste füllt sich nach und nach, nie leer", () => {
  const leer = RE.zeilen({}, MIN);
  assert.equal(leer.length, 4);
  assert.ok(leer.every((z) => z.offen && z.wort === "Wird berechnet …" && z.sub), "Zusatztext steht auch vor dem Ergebnis");
  const z = RE.zeilen({ erholung: { gruppen: { intensiv: { n: 30 } }, erholtTag: 1 }, vertraeglich: null }, MIN);
  assert.equal(z[0].wort, "Schnell erholt");
  assert.equal(z[1].wort, "Nicht berechenbar", "null = gerechnet, aber nichts da");
  assert.equal(z[2].offen, true);
});

test("Reaktionen: Tage 1 bis 3 mit Mindestzahl, deutlich nur mit Intervall ohne 0", () => {
  const mk = (n, diff, kiDiff) => ({ n, diff, kiDiff });
  const E = { swc: { hrv: 5, rhr: 2, puls: 1 }, gruppen: { rad: { marker: {
    hrv: { tage: [mk(30, -12, [-20, -4]), mk(30, -1, [-5, 3]), mk(3, -9, [-30, 10])] },
    rhr: { tage: [mk(30, 4, [2, 6]), mk(30, 0.5, [-1, 2]), null] },
    puls: { tage: [mk(30, 0, [-1, 1]), mk(30, 0, [-1, 1]), mk(30, 0, [-1, 1])] } } } } };
  const T = RE.tage(E, "rad", V82);
  assert.equal(T.length, 3);
  assert.deepEqual(T[0].zeilen.map((z) => z.marker), ["hrv", "rhr", "puls"]);
  assert.equal(T[0].zeilen[0].deutlich, true, "HRV deutlich tiefer: ungünstig");
  assert.equal(T[0].zeilen[1].deutlich, true, "Ruhepuls deutlich höher: ungünstig");
  assert.equal(T[1].zeilen[0].deutlich, false, "Intervall schliesst 0 ein");
  assert.equal(T[2].zeilen[0].genug, false, "nur 3 Fälle");
  assert.equal(T[2].zeilen[0].wert, "–", "ohne Mindestzahl keine Zahl");
  assert.equal(T[2].zeilen[1].n, 0, "fehlender Tag");
  assert.equal(RE.tage(E, "gibtsnicht", V82), null);
});

/* ------------------------------------------------------------------ Ausdauer und Verpflegung */
const rad = (id, date, o) => Object.assign({ id, date, sport: "rad", name: "Fahrt " + id, dur: 9000, mv: 9000 }, o || {});
const logE = (id, date, kh, extra) => Object.assign({ id, date, activity_id: "a" + id, sport: "rad", status: "protokolliert", events: [{ t_min: 10, kh_g: kh, wasser_ml: 300 }] }, extra || {});

test("Ausdauer: Version, Themen, Dauern und Systeme", () => {
  assert.equal(AD.VERSION, "ausdauer-blatt-1.0");
  assert.deepEqual(AD.THEMEN.map((t) => t[0]), ["ermuedung", "langfahrt", "koppel", "gut", "energie"]);
  assert.deepEqual(AD.DAUERN, [2, 3, 4, 5, 6]);
  assert.deepEqual(AD.SYSTEME.map((s) => s[0]), ["rennrad", "mtb", "indoor"]);
  const leer = AD.zeilen({});
  assert.equal(leer.length, 5);
  assert.ok(leer.every((z) => z.offen && z.wort === "Wird berechnet …" && z.sub), "Zusatztext steht auch vor dem Ergebnis");
  assert.equal(AD.zeilen({ gut: { wort: "x", ton: "good", sub: "", rechts: "" } })[3].offen, false);
});

test("Ermüdungsresistenz: Fahrten mit Sekundenwerten, Median, Zeile", () => {
  const acts = [
    rad("1", "2026-12-01", { fr: { bl: [[20, 200, 128], [160, 202, 139]], p20: [250, 240, 230, 220, null] } }),
    rad("2", "2026-12-05", { fr: { bl: [[30, 190, 124], [170, 188, 131]], p20: [240, 232, 221, null, null] } }),
    rad("3", "2026-12-09", { fr: { bl: [[30, 210, 133]], p20: [260, 250, null, null, null] } }),
    rad("4", "2026-12-10"),                                                      // ohne Sekundenwerte: kommt nicht vor
    { id: "5", date: "2026-12-11", sport: "lauf", fr: { bl: [[10, 1, 1]] } }];   // Laufen: nicht hier
  const f = AD.ermuedungFahrten(acts, 10);
  assert.deepEqual(f.map((x) => x.id), ["3", "2", "1"], "neueste zuerst, nur Rad mit Sekundenwerten");
  assert.equal(f[0].ok, false);
  assert.match(f[0].grund, /kein gleichmässiger Block/);
  assert.equal(f[1].dhr, 7);
  assert.equal(f[1].frueh_w, 190);
  assert.equal(f[2].dhr, 11);
  assert.ok(Math.abs(f[2].rel[3] - 230 / 250) < 1e-9);
  const M = AD.ermuedungMittel(f);
  assert.deepEqual([M.n, M.nOk, M.dhr], [3, 2, 9], "Median aus 7 und 11");
  assert.ok(Math.abs(M.rel3 - 0.92) < 0.01, "Median aus 0,92 und 0,92 (Fahrt 3 hat keinen Wert nach 3 h)");
  assert.equal(AD.ermuedungFahrten(acts, 2).length, 2, "höchstens n Fahrten");
  const keine = AD.zeileErmuedung(null, AD.ermuedungMittel([]), "Letzte 12 Wochen");
  assert.deepEqual([keine.wort, keine.ton], ["Keine Fahrten", "muted"]);
  const ohneUrteil = AD.zeileErmuedung({ status: "nicht beurteilbar", sub: "2 gegen 1 Messungen" }, M, "Letzte 12 Wochen");
  assert.deepEqual([ohneUrteil.wort, ohneUrteil.ton], ["Nicht beurteilbar", "muted"]);
  assert.equal(ohneUrteil.sub, "2 von 3 Fahrten mit Ergebnis · Letzte 12 Wochen gegen Referenz: 2 gegen 1 Messungen", "die Zahl der Messungen statt einer Vermutung");
  assert.equal(AD.zeileErmuedung(null, { n: 3, nOk: 0, dhr: null }, "x").wort, "Noch nicht vergleichbar");
  assert.equal(ohneUrteil.rechts, "+9 bpm");
  const mit = AD.zeileErmuedung({ status: "stabil", wort: "Stabil", ton: "muted", sub: "10 gegen 9 bpm", sys: "draussen" }, M, "Letzte 12 Wochen");
  assert.equal(mit.wort, "Stabil");
  assert.ok(mit.sub.startsWith("Letzte 12 Wochen · draussen: "), mit.sub);
});

const ZONEN = [{ id: "p1", name: "Testprofil", gueltig_ab: "2026-01-01", skalen: [
  { disziplin: "rad", metrik: "leistung", geraet: "Zwift", zonen: [{ z: "Z2", von: 150, bis: 190 }] },
  { disziplin: "rad", metrik: "puls", zonen: [{ z: "Z2", von: 110, bis: 135 }] }] }];

test("Lange Ausfahrt: Sollband aus den Zonen nach Dauer, Warnung bei Rollen-Zonen draussen", () => {
  const D = { activities: [], zonen: ZONEN, schwellen: { tests: [] } };
  const l4 = AD.langfahrt(D, { h: 4, system: "rennrad", heute: "2026-12-12" });
  const zb = FK.zonenBand(ZONEN, "2026-12-12", 4);
  assert.equal(l4.watt.quelle, "zonen");
  assert.deepEqual([l4.watt.lo, l4.watt.hi], [zb.lo, zb.hi]);
  assert.deepEqual([l4.watt.lo, l4.watt.hi], [158, 168], "bei 4 h: von 18,75 % bis 43,75 % der Z2-Breite");
  assert.equal(l4.puls.text, "≤ 135");
  assert.ok(l4.warnung && l4.warnung.includes("Zwift") && l4.warnung.includes("135"), "Zonen von der Rolle gelten draussen nicht");
  assert.equal(AD.langfahrt(D, { h: 4, system: "indoor", heute: "2026-12-12" }).warnung, null, "auf der Rolle keine Warnung");
  const l2 = AD.langfahrt(D, { h: 2, system: "rennrad", heute: "2026-12-12" }), l6 = AD.langfahrt(D, { h: 6, system: "rennrad", heute: "2026-12-12" });
  assert.ok(l2.watt.hi > l4.watt.hi && l4.watt.hi > l6.watt.hi, "kürzer = weiter oben in Z2");
  assert.ok(l6.watt.lo === 150, "ab 5 h unten in Z2");
  assert.equal(l4.r.status, "nicht bestimmbar", "ohne Fahrten kein beobachtetes Band");
  assert.ok(l4.risiken.length >= 2 && l4.risiken.some((x) => /Höhe und Gelände/.test(x)));
  assert.equal(l4.maxDec, FK.ZWECK.longride.maxDec);
  const z = AD.zeileLangfahrt(l4, (h) => h + " h");
  assert.deepEqual([z.wort, z.ton, z.rechts], ["Zonen gelten für die Rolle", "warn", "158–168 W"]);
  const zi = AD.zeileLangfahrt(AD.langfahrt(D, { h: 4, system: "indoor", heute: "2026-12-12" }), (h) => h + " h");
  assert.deepEqual([zi.wort, zi.ton], ["Aus deinen Zonen", "good"]);
});

test("Lange Ausfahrt: ohne Zonenprofil und ohne Fahrten nicht bestimmbar, nichts erfunden", () => {
  const l = AD.langfahrt({ activities: [], zonen: [] }, { h: 4, system: "rennrad", heute: "2026-12-12" });
  assert.equal(l.watt, null);
  assert.equal(l.puls, null);
  assert.equal(l.warnung, null);
  const z = AD.zeileLangfahrt(l, (h) => h + " h");
  assert.deepEqual([z.wort, z.ton, z.rechts], ["Nicht bestimmbar", "warn", ""]);
  assert.equal(AD.lt1Indoor({ schwellen: { tests: [] } }), null);
  assert.equal(AD.lt1Indoor(null), null);
});

test("Train your Gut: Garmin-Einträge treten zurück, Rate je Stunde, nie 0 g für Fehlendes, Planungsbereich", () => {
  const alle = [logE("e1", "2026-12-01", 120), logE("fg-1", "2026-12-01", 999, { activity_id: "ae1" }),      // Garmin-Eintrag derselben Einheit: ausgeblendet
    logE("fg-2", "2026-12-03", 60, { activity_id: "ae9" }),                                                        // nur Garmin: bleibt
    { id: "e3", date: "2026-11-20", activity_id: "ae3", sport: "rad", status: "nicht protokolliert", events: [] }];
  const L = AD.fuelingListe(alle);
  assert.equal(L.verdeckt, 1);
  assert.deepEqual(L.logs.map((e) => e.id), ["fg-2", "e1", "e3"], "neueste zuerst");
  const A = new Map([["ae1", { id: "ae1", name: "Fahrt eins", dur: 7200, mv: 7200 }], ["ae9", { id: "ae9", name: "Fahrt neun", dur: 3600, mv: 3600 }], ["ae3", { id: "ae3", name: "Fahrt drei", dur: 7200 }]]);
  const g = AD.gut(L.logs, A, "", "60–90");
  assert.deepEqual([g.n, g.nProto, g.nRate], [3, 2, 2]);
  assert.equal(g.medianKH, 60, "Median aus 60 g/h (e1: 120 g in 2 h) und 60 g/h (fg-2)");
  assert.deepEqual(g.bereich, [60, 90]);
  const nr = g.zeilen.find((z) => z.id === "e3");
  assert.deepEqual([nr.proto, nr.kh_g, nr.kh_g_h], [false, null, null], "nicht protokolliert ist nie 0 g");
  assert.equal(AD.zielBereich("60–90")[1], 90);
  assert.equal(AD.zielBereich("viel"), null);
  assert.equal(AD.gut(L.logs, A, "lauf", null).n, 0, "Sportfilter");
  const z = AD.zeileGut(g);
  assert.deepEqual([z.wort, z.ton, z.rechts], ["Im Bereich", "good", "Ø 60 g/h"]);
  assert.equal(AD.zeileGut(AD.gut(L.logs, A, "", "80–100")).wort, "Unter deinem Bereich");
  assert.equal(AD.zeileGut(AD.gut(L.logs, A, "", null)).wort, "Protokolliert");
  assert.equal(AD.zeileGut(AD.gut([], A, "", null)).wort, "Noch nichts");
  assert.equal(AD.zeileGut(AD.gut([L.logs[2]], A, "", null)).wort, "Nicht protokolliert");
  const gi = AD.gut([logE("e4", "2026-12-04", 90, { activity_id: "ae1", gi: [{ schwere: 2 }, { schwere: 4 }] })], A, "", null);
  assert.deepEqual([gi.maxGI, gi.nGI], [4, 1]);
});

test("Energie langer Einheiten: Richtwert nach Dauer, Verbrauch nur mit Leistung, KH-Modell, nicht protokolliert", () => {
  assert.deepEqual([AD.richtwert(3).text, AD.richtwert(2.2).text, AD.richtwert(1.5).text, AD.richtwert(0.5).text], ["bis 90 g/h", "bis 60 g/h", "ca. 30 g/h", "–"]);
  const acts = [rad("1", "2026-12-01", { watt: 180, zones: [3600, 3600, 1800, 0, 0], dur: 9000, mv: 9000 }),
    { id: "2", date: "2026-12-05", sport: "lauf", name: "Lauf", dur: 6000, mv: 6000 },
    rad("3", "2026-12-08", { dur: 3600, mv: 3600, watt: 200 })];                                          // unter 90 min: zählt nicht
  const E = AD.energie(acts, [logE("e1", "2026-12-01", 150, { activity_id: "1" })], 8);
  assert.deepEqual(E.map((e) => e.id), ["2", "1"], "neueste zuerst, nur ab 90 min");
  const r = E[1];
  assert.equal(r.protokolliert, true);
  assert.equal(r.aufgenommen, 60, "150 g in 2,5 h");
  assert.deepEqual(r.kcal, [Math.round(180 * 9000 / 1000 / (4.184 * 0.25)), Math.round(180 * 9000 / 1000 / (4.184 * 0.22))]);
  assert.ok(Array.isArray(r.kh) && r.kh[0] > 0 && r.kh[1] > r.kh[0], "KH-Verbrauch als Bereich");
  assert.equal(r.richtwert, "bis 90 g/h");
  const lauf = E[0];
  assert.deepEqual([lauf.kcal, lauf.kh, lauf.aufgenommen, lauf.protokolliert], [null, null, null, false], "ohne Leistung unbekannt, nie 0");
  assert.equal(AD.energie(acts, [], 1).length, 1, "höchstens n Einheiten");
  const z = AD.zeileEnergie(E);
  assert.deepEqual([z.wort, z.ton, z.rechts], ["1 von 2 protokolliert", "warn", "2"]);
  assert.equal(AD.zeileEnergie([]).wort, "Keine langen Einheiten");
});

test("Koppelläufe: Zusammenfassung leer und mit Kandidat", () => {
  const leer = AD.koppel([], new Map(), [], 45, 12);
  assert.deepEqual([leer.live, leer.direkt, leer.zeilen.length], [0, 0, 0]);
  assert.equal(AD.zeileKoppel(leer, (s) => s).wort, "Keine Koppelläufe");
  const z = AD.zeileKoppel({ live: 3, direkt: 2, maxMin: 45, zeilen: [{ date: "2026-12-05", wechsel_min: 6.5, pace05: 330 }] }, (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`);
  assert.deepEqual([z.wort, z.ton, z.rechts], ["2 direkt", "good", "3"]);
  assert.ok(z.sub.includes("Letzter 5.12.") && z.sub.includes("5:30 /km"), z.sub);
});

/* ------------------------------------------------------------------ Einbindung, Aussehen, Dokumentation */
test("Einbindung: Skripte in der richtigen Reihenfolge, Service Worker, Hooks in der Analyse", () => {
  const html = R("index.html");
  const i = (s) => html.indexOf(`<script src="js/${s}.js">`);
  assert.ok(i("umfang-ui") > 0 && i("reaktionen") > i("umfang-ui") && i("reaktionen-ui") > i("reaktionen") && i("ausdauer") > i("reaktionen-ui") && i("ausdauer-ui") > i("ausdauer"), "Reihenfolge der Skripte");
  const sw = R("sw.js");
  assert.match(sw, /const CACHE = "notebook-v99942-reaktionen-ausdauer-2026-12-11"|const CACHE = "notebook-v99943-analyse-grafik-2026-12-12"|const CACHE = "notebook-v99944-profil-liste-2026-12-12"|const CACHE = "notebook-v99945-profil-blaetter-2026-12-12"|const CACHE = "notebook-v99946-rennen-schritte-2026-12-12"|const CACHE = "notebook-v99947-optionen-heute-2026-12-12"|const CACHE = "notebook-v99948-historie-2026-12-12"|const CACHE = "notebook-v99949-rennen-schwimmen-2026-12-12"|const CACHE = "notebook-v99950-laktat-karte-2026-12-12"|const CACHE = "notebook-v99951-bestleistungen-2026-12-12"|const CACHE = "notebook-v99952-schrift-enduco-2026-12-13"|const CACHE = "notebook-v99953-koerper-2026-12-13"|const CACHE = "notebook-v99954-tagebuch-2026-12-13"|const CACHE = "notebook-v99955-karte-einfach-2026-12-13"|const CACHE = "notebook-v99956-plan-qualitaet-2026-12-13"|const CACHE = "notebook-v99957-status-blatt-2026-12-13"|const CACHE = "notebook-v99958-kalender-karten-2026-12-13"|const CACHE = "notebook-v99959-planvergleich-2026-12-13"|const CACHE = "notebook-v99960-einheit-planen-2026-12-13"|const CACHE = "notebook-v99961-technik-2026-12-14"|const CACHE = "notebook-v99962-trainingsdaten-2026-12-14"|const CACHE = "notebook-v999(?:63-plan|64-abschluss|65-karte-bedienung|66-checkin|67-zahlen|68-monitoring|69-planer-reiter|70-analyse|71-karte-skitour-text|72-effizienz|73-wissen-links|74-karte-zaehlung)-2026-12-14"/);
  for (const f of ["reaktionen", "reaktionen-ui", "ausdauer", "ausdauer-ui"]) assert.ok(sw.includes(`"js/${f}.js"`), f);
  const v7 = R("js/v7-ui.js");
  assert.ok(/dataset\.ziel === "reaktionen" && window\.RAUI\) \{ RAUI\.blatt\(/.test(v7), "Karte öffnet das Blatt «Deine Reaktionen»");
  assert.ok(/dataset\.ziel === "ausdauer" && window\.ADUI\) \{ ADUI\.blatt\(/.test(v7), "Karte öffnet das Blatt «Ausdauer und Verpflegung»");
  assert.ok(v7.includes('geh("reaktionen"') && v7.includes('geh("ausdauer"'), "«Alle Details ansehen» führt zur bisherigen Seite");
});

test("Blätter: alle Zeilen, «Alle Details ansehen», kein Chart.js, keine Vorgabe", () => {
  const ra = R("js/reaktionen-ui.js"), ad = R("js/ausdauer-ui.js");
  for (const f of ["U.blatt", "U.erholung", "U.vertraeglich", "U.verteilung", "U.bloecke"]) assert.ok(ra.includes(f + " = function"), f);
  for (const f of ["U.blatt", "U.ermuedung", "U.langfahrt", "U.koppel", "U.koppelDetail", "U.gut", "U.gutDetail", "U.energie", "U.energieDetail"]) assert.ok(ad.includes(f + " = function"), f);
  for (const k of ["ermuedung", "langfahrt", "koppel", "gut", "energie", "rechnung", "grund", "fahrten"]) assert.ok(ad.includes(`data-ad="${k}"`) || ad.includes(`data-ad="\${`) || k === "fahrten" || ad.includes(`'data-ad="${k}"'`), k);
  assert.ok(/Alle Details ansehen/.test(ra) && /Alle Details ansehen/.test(ad));
  for (const s of [ra, ad]) {
    const code = ohneKommentare(s);
    assert.ok(!/new Chart\(|<canvas/.test(code), "eigenes HTML, kein Chart.js");
    assert.ok(!/\bFTP\b/.test(code), "kein FTP: du trainierst nach Laktat");
    assert.ok(!/ausgewogen|solltest|musst|empfehle/i.test(code), "keine Trainingsvorgabe");
  }
  assert.ok(/data-ex="\$\{esc\(f\.id\)\}"/.test(ad) && /data-ex="\$\{esc\(b\.id\)\}"/.test(ad), "Fahrten öffnen die Einheit");
  assert.ok(!/UI\(\)\.Inbox\.upsert|V5UI\.Inbox\.upsert|Inbox\.upsert/.test(ad), "nur Ansehen: Eintragen und Koppeln bleiben auf der bisherigen Seite");
});

test("Alte Seiten: «Deine Reaktionen» rechnet über dieselbe Rechnung, Ergebnisse für andere Blätter", () => {
  const v = R("js/v82-ui.js");
  assert.ok(/U\.ergebnis = function/.test(v) && /U\.text = /.test(v));
  for (const k of ["erholung", "vertraeglich", "verteilung", "bloecke"]) assert.ok(v.includes(k), k);
  assert.ok(/U\.ergebnisse = function/.test(R("js/entwicklung-ui.js")), "ENUI.ergebnisse für die Ermüdungsresistenz");
  assert.ok(/ST\.sport = ""/.test(R("js/entwicklung-ui.js")), "ohne Sportfilter der Leistungsentwicklung, danach wieder zurück");
});

test("Aussehen: CSS-Block ohne feste Farben, color-mix und inset; nur Variablen", () => {
  const css = R("css/v6.css"), i = css.indexOf("/* V9.99.42 reaktionen-blatt-1.0");
  assert.ok(i > 0);
  const blk = css.slice(i);
  assert.ok(!/color-mix/.test(blk) && !/inset/.test(blk), "wie bei den anderen neuen Blättern");
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(blk), "keine festen Farben");
  assert.ok(!/rgba?\(/.test(blk));
  for (const k of [".ra-wrap", ".ra-kopf", ".ra-h", ".ra-tab", ".ra-zus", ".ra-satz", ".ra-warnung", ".ra-schlecht"]) assert.ok(blk.includes(k), k);
});

test("Dokumentation: CHANGELOG, offene Punkte, Dateiliste, Bedienung, Durchklicks", () => {
  assert.ok(/## V9\.99\.42/.test(R("CHANGELOG.md")));
  assert.ok(/reaktionen-blatt-1\.0/.test(R("docs/anleitung/dateien.md")) && /ausdauer-blatt-1\.0/.test(R("docs/anleitung/dateien.md")));
  assert.ok(/reaktionen-blatt-1\.0/.test(R("docs/anleitung/bedienung-design.md")) && /ausdauer-blatt-1\.0/.test(R("docs/anleitung/bedienung-design.md")));
  assert.ok(/\n333\. /.test(R("docs/offen-nach-v55.md")));
  const cl = R("CLAUDE.md");
  assert.ok(/durchklick_reaktionen/.test(cl) && /durchklick_ausdauer/.test(cl));
  assert.ok(fs.existsSync(path.join(__dirname, "..", "tools", "durchklick_reaktionen.py")) && fs.existsSync(path.join(__dirname, "..", "tools", "durchklick_ausdauer.py")));
});
