/* V9.99.40 – Blätter hinter der Karte «Trainingsumfang» (umfang-blatt-1.0): Rechnung in js/umfang.js, Blätter in js/umfang-ui.js, Einbindung in index.html, sw.js, js/v7-ui.js.
   Alle Werte in diesem Test sind erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const UM = require("../js/umfang.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const HEUTE = "2026-12-11";          // Freitag
const hrs = (a) => (a.mv != null ? a.mv : a.dur || 0) / 3600;
const A = (date, sport, o) => Object.assign({ date, sport, dur: 3600, mv: 3600, km: 10, hm: 100, tss: 50 }, o || {});

test("Version, Zeiträume und Sportgruppen", () => {
  assert.equal(UM.VERSION, "umfang-blatt-1.0");
  assert.deepEqual(UM.LAST_ZEITRAEUME.map((z) => z[1]), [12, 26, 52]);
  assert.deepEqual(UM.LAST_SPORTEN, ["schwimm", "rad", "lauf", "andere"]);
  assert.equal(UM.spKey("ski"), "andere");
  assert.equal(UM.spKey("rad"), "rad");
  assert.equal(UM.jKey("ski"), "ski");
  assert.equal(UM.jKey("kraft"), "andere");
});

test("Wochenlast: Summen je Woche und Sportgruppe, laufende Woche, Durchschnitt nach Tagen", () => {
  const acts = [A("2026-12-07", "rad", { tss: 100 }), A("2026-12-09", "lauf", { tss: 60 }), A("2026-12-10", "ski", { tss: 20 }),         // laufende Woche (Mo 7.12.)
    A("2026-11-30", "rad", { tss: 200 }), A("2026-12-06", "schwimm", { tss: 30 }),                                                       // Vorwoche
    A("2026-12-12", "rad", { tss: 999 })];                                                                                               // morgen: zählt nicht
  const W = UM.wochenlast(acts, HEUTE, 4, "");
  assert.equal(W.wochen.length, 4);
  assert.equal(W.wochen[3].von, "2026-12-07");
  assert.equal(W.wochen[3].laufend, true);
  assert.equal(W.wochen[2].laufend, false);
  assert.deepEqual(W.wochen[3].je, { schwimm: 0, rad: 100, lauf: 60, andere: 20 });
  assert.equal(W.wochen[3].summe, 180);
  assert.equal(W.wochen[2].summe, 230);
  assert.equal(W.summe, 410, "Zukunft zählt nicht");
  assert.equal(W.n, 5);
  assert.equal(W.max, 230);
  /* Tage von der ersten Einheit (30.11.) bis heute (11.12.) = 12; 410 / 12 × 7 */
  assert.equal(W.tage, 12);
  assert.ok(Math.abs(W.proWoche.gesamt - (410 / 12) * 7) < 1e-9);
  assert.equal(W.bis, HEUTE, "das Fenster endet heute, nicht am Sonntag");
});

test("Wochenlast: Sportfilter, Fenster ohne Einheit, unter einer Woche kein Durchschnitt", () => {
  const acts = [A("2026-12-09", "rad", { tss: 70 }), A("2026-12-10", "lauf", { tss: 40 })];
  const R1 = UM.wochenlast(acts, HEUTE, 12, "lauf");
  assert.equal(R1.summe, 40);
  assert.equal(R1.wochen[11].je.rad, 0, "andere Sportart zählt nicht");
  assert.equal(R1.proWoche, null, "erste Einheit vor zwei Tagen: noch keine Woche, nichts hochrechnen");
  const R0 = UM.wochenlast([], HEUTE, 12, "");
  assert.equal(R0.n, 0);
  assert.equal(R0.max, 0);
  assert.equal(R0.proWoche, null);
  assert.equal(UM.wochenlast(acts, HEUTE, 52, "").wochen.length, 52);
});

test("Wochenlast: Aktivität ohne TL zählt als 0, nie als NaN", () => {
  const W = UM.wochenlast([A("2026-12-08", "rad", { tss: undefined }), A("2026-12-09", "rad", { tss: NaN }), A("2026-12-10", "rad", { tss: 30 })], HEUTE, 4, "");
  assert.equal(W.summe, 30);
  assert.equal(W.n, 3);
  assert.ok(!Number.isNaN(W.max));
});

test("Vergleich der Rad-Last: Zeilen, Summen und Prozent", () => {
  const vg = [{ rad: [100, 80], lauf: [50, 50] }, { rad: [200, 160] }, {}];
  const Z = UM.lastZeilen(vg, ["2026-11-16", "2026-11-23", "2026-11-30"]);
  assert.equal(Z.zeilen.length, 3);
  assert.deepEqual(Z.zeilen[0].rad, [100, 80]);
  assert.deepEqual(Z.zeilen[0].total, [150, 130], "Total = alle Sportarten der Woche");
  assert.deepEqual(Z.zeilen[2].rad, [0, 0]);
  assert.deepEqual(Z.rad, [300, 240]);
  assert.ok(Math.abs(Z.radPct - -20) < 1e-9);
  assert.deepEqual(Z.total, [350, 290]);
  assert.ok(Math.abs(Z.totalPct - (290 / 350 - 1) * 100) < 1e-9);
  assert.equal(UM.lastZeilen([{}], ["2026-12-07"]).radPct, null, "ohne Vorwert kein Prozent");
});

test("Vorjahrestag und Jahresanteil", () => {
  assert.equal(UM.vorjahrTag("2026-12-11"), "2025-12-11");
  assert.equal(UM.vorjahrTag("2028-02-29"), "2027-02-28");
  assert.ok(Math.abs(UM.jahresanteil("2026-12-31") - 1) < 1e-12);
  assert.ok(Math.abs(UM.jahresanteil("2026-01-01") - 1 / 365) < 1e-12);
  assert.ok(Math.abs(UM.jahresanteil("2028-12-31") - 1) < 1e-12);
});

test("Jahresziele ohne eigenes Ziel: nur Stand und Vorjahresvergleich, kein Soll, kein Prozent von einem Ziel", () => {
  const acts = [A("2026-03-01", "rad", { km: 100, hm: 1000 }), A("2026-12-01", "lauf", { km: 20, hm: 100 }),
    A("2025-03-01", "rad", { km: 80, hm: 800 }), A("2025-12-20", "rad", { km: 500, hm: 5000 })];           // nach dem 11.12.: zählt im Vorjahr nicht mit
  const Z = UM.ziele(acts, hrs, HEUTE, "", {});
  assert.equal(Z.jahr, 2026);
  assert.equal(Z.vorBis, "2025-12-11");
  assert.equal(Z.zeilen.length, 3);
  for (const r of Z.zeilen) {
    assert.equal(r.ziel, null, r.key);
    assert.ok(!("soll" in r) && !("abstand" in r) && !("zielPct" in r) && !("anteil" in r), "keine Soll-Felder ohne eigenes Ziel: " + r.key);
  }
  const km = Z.zeilen.find((r) => r.key === "km");
  assert.equal(km.wert, 120);
  assert.equal(km.vorher, 80);
  assert.ok(Math.abs(km.pct - 50) < 1e-9);
  assert.equal(Z.zeilen.find((r) => r.key === "h").wert, 2);
});

test("Jahresziele mit eigenem Ziel: Prozent, Soll heute und Abstand nur dafür", () => {
  const acts = [A("2026-06-01", "rad", { km: 300, hm: 3000 })];
  const Z = UM.ziele(acts, hrs, HEUTE, "", { km: 1000 });
  const km = Z.zeilen.find((r) => r.key === "km"), h = Z.zeilen.find((r) => r.key === "h");
  assert.equal(km.ziel, 1000);
  assert.equal(km.zielPct, 30);
  assert.ok(Math.abs(km.soll - 1000 * UM.jahresanteil(HEUTE)) < 1e-9);
  assert.ok(Math.abs(km.abstand - (300 - km.soll)) < 1e-9);
  assert.ok(km.anteil > 0 && km.anteil <= 1);
  assert.equal(h.ziel, null, "ein Ziel gilt nur für seine Kennzahl");
  assert.ok(!("soll" in h));
  assert.equal(UM.ziele(acts, hrs, HEUTE, "", { km: 0, h: undefined }).zeilen.every((r) => r.ziel === null), true, "0 und leer heissen: kein Ziel");
  assert.equal(UM.ziele([A("2026-01-05", "rad", { km: 5000 })], hrs, HEUTE, "", { km: 1000 }).zeilen.find((r) => r.key === "km").anteil, 1, "Balken höchstens voll");
});

test("Jahresziele: Sportfilter und Vorjahr ohne Einheiten", () => {
  const acts = [A("2026-02-01", "rad", { km: 50 }), A("2026-02-02", "lauf", { km: 10 })];
  const Z = UM.ziele(acts, hrs, HEUTE, "lauf", {});
  assert.equal(Z.zeilen.find((r) => r.key === "km").wert, 10);
  assert.equal(Z.zeilen.find((r) => r.key === "km").pct, null, "Vorjahr 0: kein Prozent");
});

test("Kumulierter Verlauf: gleiche Kalenderstelle in jedem Jahr, das laufende Jahr endet heute", () => {
  assert.equal(UM.tagImJahr("2026-01-01"), 0);
  assert.equal(UM.tagImJahr("2026-03-01"), 60, "wie im Schaltjahr");
  assert.equal(UM.tagImJahr("2025-03-01"), 60);
  const acts = [A("2026-01-02", "rad", { km: 10 }), A("2026-12-10", "rad", { km: 5 }), A("2025-01-02", "rad", { km: 7 }), A("2025-12-20", "rad", { km: 100 }), A("2024-06-01", "rad", { km: 1 })];
  const K = UM.kumuliert(acts, hrs, HEUTE, "", "km");
  assert.deepEqual(K.jahre, [2024, 2025, 2026]);
  assert.equal(K.heute, UM.tagImJahr(HEUTE));
  assert.equal(K.reihen[2].werte.length, K.heute + 1, "das laufende Jahr endet heute");
  assert.equal(K.reihen[1].werte.length, 366);
  assert.equal(K.reihen[2].werte.at(-1), 15);
  assert.equal(K.stand[2], 15);
  assert.equal(K.stand[1], 7, "Vorjahr am gleichen Kalendertag: 100 km vom 20.12. fehlen noch");
  assert.equal(K.stand[0], 1);
  assert.equal(K.max, 107, "höchster Wert über alle Jahre");
  for (const r of K.reihen) for (let i = 1; i < r.werte.length; i++) assert.ok(r.werte[i] >= r.werte[i - 1], "nie fallend");
});

test("Vergleich mit dem Vorjahr: Kilometer, Stunden oder neu", () => {
  const f = (h, km) => ({ h, km });
  assert.deepEqual(UM.vergleich(f(10, 30), f(10, 20), false), { art: "km", pct: 50 });
  assert.equal(UM.vergleich(f(10, 30), f(10, 10), false).art, "h", "Vorjahr unter 20 km: nach Stunden");
  assert.equal(UM.vergleich(f(10, 30), f(5, 30), true).art, "h", "das Total vergleicht nie nach Kilometern");
  assert.deepEqual(UM.vergleich(f(6, 0), f(2, 0), false), { art: "neu" });
  assert.equal(UM.vergleich(f(2, 0), f(2, 0), false), null);
  assert.ok(Math.abs(UM.vergleich(f(6, 0), f(3, 0), false).pct - 100) < 1e-9);
});

test("Jahresstatistik: laufendes Jahr bis heute, Sportzeilen, Rad-Systeme, Total", () => {
  const bike = (a) => (a.sport !== "rad" ? null : a.indoor ? "indoor" : "rennrad");
  const acts = [A("2026-05-01", "rad", { km: 100, hm: 900, watt: 200, hr: 140 }), A("2026-05-02", "rad", { km: 50, indoor: true, watt: 150 }), A("2026-06-01", "lauf", { km: 10, dur: 3000, mv: 3000, hr: 150 }),
    A("2026-12-12", "rad", { km: 999 }),                                          // morgen
    A("2025-05-01", "rad", { km: 100, dur: 14400, mv: 14400 }), A("2025-12-20", "rad", { km: 5000 })];
  const S = UM.statistik(acts, { jahr: 2026, heuteISO: HEUTE, hrsOf: hrs, bikeSys: bike, systeme: [{ k: "rennrad", label: "Rennrad" }, { k: "indoor", label: "Indoor" }] });
  assert.equal(S.laufend, true);
  assert.equal(S.bis, HEUTE);
  assert.equal(S.vorBis, "2025-12-11");
  assert.equal(S.gesamt.n, 3);
  assert.equal(S.gesamt.km, 160);
  assert.equal(S.vor.km, 100, "Vorjahr bis zum gleichen Datum");
  assert.deepEqual(S.zeilen.map((z) => (z.sub ? "  " : "") + z.k), ["rad", "  rad", "  rad", "lauf"]);
  const rad = S.zeilen[0], rennrad = S.zeilen[1], indoor = S.zeilen[2], lauf = S.zeilen[3];
  assert.equal(rad.km, 150);
  assert.equal(rennrad.system, "rennrad");
  assert.equal(rennrad.km, 100);
  assert.equal(indoor.km, 50);
  assert.equal(rad.vgl.art, "km");
  assert.ok(Math.abs(rad.vgl.pct - 50) < 1e-9);
  assert.equal(lauf.pace, 300, "Sekunden je km: 3000 s auf 10 km");
  assert.equal(lauf.hr, 150);
  assert.equal(rad.watt > 150 && rad.watt < 200, true, "nach Dauer gewichtet");
  assert.equal(S.total.k, "total");
  assert.equal(S.total.vgl.art, "h", "Total nie nach Kilometern");
  assert.ok(S.total.vgl.pct < 0, "weniger Stunden als im Vorjahr bis zum gleichen Datum");
  const G = UM.statistik(acts, { jahr: 2025, heuteISO: HEUTE, hrsOf: hrs });
  assert.equal(G.laufend, false);
  assert.equal(G.bis, "2025-12-31");
  assert.equal(G.gesamt.km, 5100, "ein früheres Jahr zählt ganz");
  assert.equal(G.vorBis, "2024-12-31");
});

test("Jahresstatistik: Bewegungszeit gegen Timer, Einheiten ohne Bewegungszeit, leeres Jahr", () => {
  const acts = [A("2026-03-01", "rad", { dur: 4000, mv: 3000 }), A("2026-03-02", "rad", { dur: 3600, mv: undefined })];
  const S = UM.statistik(acts, { jahr: 2026, heuteISO: HEUTE, hrsOf: hrs });
  assert.equal(S.ohneMv, 1);
  assert.equal(S.mitMv, 1);
  assert.ok(S.diffs.every(([k, d]) => d >= 0.5), "nur grosse Unterschiede");
  const leer = UM.statistik([], { jahr: 2026, heuteISO: HEUTE, hrsOf: hrs });
  assert.deepEqual(leer.zeilen, []);
  assert.equal(leer.total.n, 0);
  assert.equal(leer.total.vgl, null);
  assert.equal(leer.total.hr, null);
});

test("Jahre: nur Jahre mit Einheiten plus das laufende; Vergleich ganze Jahre oder bis zum gleichen Datum", () => {
  const acts = [A("2024-06-01", "rad", { km: 10 }), A("2024-12-20", "lauf", { km: 7 }), A("2026-01-05", "rad", { km: 1 }), A("2026-12-01", "ski", { km: 2 })];
  assert.deepEqual(UM.jahre(acts, HEUTE), [2024, 2025 - 1, 2026].filter((y, i, a) => a.indexOf(y) === i).concat([]).sort());   // 2024, 2026
  assert.deepEqual(UM.jahre([], HEUTE), [2026]);
  const G = UM.jahreVergleich(acts, hrs, HEUTE, "km", false);
  assert.deepEqual(G.jahre.map((j) => j.jahr), [2024, 2026]);
  assert.equal(G.jahre[0].summe, 17, "ganzes Jahr 2024");
  assert.equal(G.jahre[0].teilweise, false);
  assert.equal(G.jahre[1].summe, 3);
  assert.equal(G.jahre[1].je.ski, 2);
  assert.equal(G.jahre[1].teilweise, true, "das laufende Jahr endet heute");
  const B = UM.jahreVergleich(acts, hrs, HEUTE, "km", true);
  assert.equal(B.jahre[0].summe, 10, "bis 11.12.: die Einheit vom 20.12. fehlt noch");
  assert.equal(B.max, 10);
  assert.equal(UM.jahreVergleich(acts, hrs, HEUTE, "h", false).jahre[1].summe, 2, "Zeit aus hrsOf");
  assert.equal(UM.schalt(2028), true);
  assert.equal(UM.schalt(2100), false);
});

test("Erholung und Körper: Jahresmittel mit Zahl der Tage, ohne Werte null", () => {
  const days = [{ date: "2026-03-01", rhr: 50, hrv: 80, sleepH: 7 }, { date: "2026-03-02", rhr: 54, hrv: null, sleepH: 8 }, { date: "2025-03-02", rhr: 60 }];
  const K = UM.koerper(days, [{ date: "2026-02-01", kg: 70 }, { date: "2026-02-08", kg: 72 }, { date: "2025-02-01", kg: 90 }], 2026, HEUTE);
  assert.equal(K.rhr.v, 52);
  assert.equal(K.rhr.n, 2);
  assert.equal(K.hrv.n, 1);
  assert.equal(K.schlaf.v, 7.5);
  assert.equal(K.gewicht.v, 71);
  assert.equal(K.erster, "2026-03-01");
  const K0 = UM.koerper([], [], 2026, HEUTE);
  assert.equal(K0.rhr, null);
  assert.equal(K0.gewicht, null);
  assert.equal(UM.koerper(days, [], 2025, HEUTE).rhr.v, 60);
});

/* ---------------- Einbindung und Text (ohne Browser) ---------------- */
test("Einbindung: Skripte in der richtigen Reihenfolge, Service Worker, Hooks in der Analyse", () => {
  const html = R("index.html");
  const a = html.indexOf('js/kurve.js'), b = html.indexOf('js/umfang.js'), c = html.indexOf('js/umfang-ui.js');
  assert.ok(a > 0 && b > a && c > b, "kurve.js vor umfang.js vor umfang-ui.js");
  const sw = R("sw.js");
  assert.match(sw, /const CACHE = "notebook-v99(?:940-umfang|941-heute-enduco|942-reaktionen-ausdauer)-2026-12-11"|const CACHE = "notebook-v99943-analyse-grafik-2026-12-12"|const CACHE = "notebook-v99944-profil-liste-2026-12-12"|const CACHE = "notebook-v99945-profil-blaetter-2026-12-12"|const CACHE = "notebook-v99946-rennen-schritte-2026-12-12"|const CACHE = "notebook-v99947-optionen-heute-2026-12-12"|const CACHE = "notebook-v99948-historie-2026-12-12"|const CACHE = "notebook-v99949-rennen-schwimmen-2026-12-12"|const CACHE = "notebook-v99950-laktat-karte-2026-12-12"|const CACHE = "notebook-v99951-bestleistungen-2026-12-12"|const CACHE = "notebook-v99952-schrift-enduco-2026-12-13"|const CACHE = "notebook-v99953-koerper-2026-12-13"|const CACHE = "notebook-v99954-tagebuch-2026-12-13"|const CACHE = "notebook-v99955-karte-einfach-2026-12-13"|const CACHE = "notebook-v99956-plan-qualitaet-2026-12-13"|const CACHE = "notebook-v99957-status-blatt-2026-12-13"|const CACHE = "notebook-v99958-kalender-karten-2026-12-13"|const CACHE = "notebook-v99959-planvergleich-2026-12-13"|const CACHE = "notebook-v99960-einheit-planen-2026-12-13"|const CACHE = "notebook-v99961-technik-2026-12-14"|const CACHE = "notebook-v99962-trainingsdaten-2026-12-14"|const CACHE = "notebook-v999(?:63-plan|64-abschluss|65-karte-bedienung|66-checkin|67-zahlen|68-monitoring|69-planer-reiter|70-analyse|71-karte-skitour-text|72-effizienz|73-wissen-links|74-karte-zaehlung)-2026-12-14"/);
  assert.ok(sw.includes('"js/umfang.js"') && sw.includes('"js/umfang-ui.js"'));
  const v7 = R("js/v7-ui.js");
  assert.ok(/dataset\.ziel === "umfang" && window\.UMUI\) \{ UMUI\.menue\(/.test(v7), "Karte öffnet das Menü");
  assert.ok(/dataset\.ziel === "umfang#year-card" && window\.UMUI\) \{ UMUI\.statistik\(/.test(v7), "«Jahresstatistik» öffnet das Blatt");
  assert.ok(v7.indexOf("UMUI.menue") < v7.indexOf("TDUI.blatt({ sport: FS"), "das bisherige Blatt bleibt als Rückfall dahinter");
});

test("Blätter: alle Zeilen, Auswahl an Ort und Stelle, nichts über FTP oder Vorgabe-Soll", () => {
  const ui = R("js/umfang-ui.js");
  for (const f of ["U.menue", "U.wochenlast", "U.ziele", "U.statistik", "U.jahre", "U.koerper"]) assert.ok(ui.includes(f + " = function"), f);
  for (const k of ["daten", "last", "ziele", "statistik", "jahre", "koerper", "rechnung", "zieledit"]) assert.ok(ui.includes(`data-um="${k}"`), k);
  assert.ok(!/aufgerundet/.test(ui.replace(/\/\*[\s\S]*?\*\//g, "")), "keine Vorgabe aus dem Vorjahr mehr");
  assert.ok(/Alle Details ansehen/.test(ui));
  assert.ok(/const waehle = /.test(ui) && /const setzeTag = /.test(ui), "Auswahl ohne neues Zeichnen, sonst bräche das Ziehen ab");
  assert.ok(!/Fitness heute früh/.test(ui));
});

test("Alte Umfang-Seite: Fitness, Ermüdung und Form aus der Standardreihe, keine Vorgabe bei den Jahreszielen", () => {
  const html = R("index.html"), e = R("js/v53-extra.js");
  assert.ok(!/pmc\("tssL"\)/.test(html), "nicht mehr die Reihe, die vor der Kraft-Last gebildet wird");
  assert.ok(/const pS = FK\.pmcMorgen\(pmc\(\), iso\(today\)\)/.test(html));
  assert.ok(!/früher \$\{pA\[k\]\}/.test(html));
  assert.ok(!/const nice = /.test(e) && !/Vorjahr aufgerundet/.test(e), "keine Vorgabe-Ziele");
  assert.ok(/if \(!own\[k\]\) return/.test(e), "ohne eigenes Ziel nur Wert und Vorjahr");
});

test("Aussehen: CSS-Block ohne feste Farben, color-mix und inset; nur Variablen", () => {
  const css = R("css/v6.css"), i = css.indexOf("/* V9.99.40 umfang-blatt-1.0");
  assert.ok(i > 0);
  const blk = css.slice(i);
  assert.ok(!/color-mix/.test(blk) && !/inset/.test(blk), "wie bei den anderen neuen Blättern");
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(blk), "keine festen Farben");
  assert.ok(!/rgba?\(/.test(blk));
  for (const k of [".um-ziel", ".um-bar", ".um-stat", ".um-plot", ".um-k-0", ".um-leg", ".um-vg", ".um-form"]) assert.ok(blk.includes(k), k);
});

test("Dokumentation: CHANGELOG, offene Punkte, Dateiliste, Bedienung", () => {
  assert.ok(/## V9\.99\.40/.test(R("CHANGELOG.md")));
  assert.ok(/umfang-blatt-1\.0/.test(R("docs/anleitung/dateien.md")));
  assert.ok(/umfang-blatt-1\.0/.test(R("docs/anleitung/bedienung-design.md")));
  assert.ok(/\n331\. /.test(R("docs/offen-nach-v55.md")));
  assert.ok(/durchklick_umfang/.test(R("CLAUDE.md")));
});
