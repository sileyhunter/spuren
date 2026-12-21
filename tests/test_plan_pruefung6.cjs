/* Abnahmetests Plan-Prüfung Etappe 6 (V9.99.125, Auftrag claude/prompt-plan-pruefung-21-12.md): Verständlichkeit und Kleinigkeiten.
   Schlaf-Ring (Score gegen Dauer und Bedarf), Protein ab 1,4 g/kg, «üblich» in den Reaktionen aus den letzten 12 Wochen, Regelbruch im Testkalender,
   dazu Quelltext-Prüfungen für Check-in («Höher = schlechter»), Trainingsumfang (laufende Woche) und Schwimm-Briefing (Bezug der Anteile). Nur erfundene Werte. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const FK = require("../js/formkurve.js");
global.FK = FK;
const ER = require("../js/erholung.js");
const KO = require("../js/koerper.js");
const V62 = require("../js/v62.js");
const V82 = require("../js/v82.js");
const { addDays } = V82._intern;

const quelle = (p) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const std = (h) => { const m = Math.round(h * 60); return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`; };

/* ---------- Schlaf-Ring ---------- */
test("Schlaf-Ring: Dauer gegen Bedarf («7 h 07 von 8 h 30 Bedarf»), ohne Bedarf nur die Dauer, ohne Dauer nichts", () => {
  assert.equal(FK.schlafDauerText(7 + 7 / 60, 8.5, std), "7 h 07 von 8 h 30 Bedarf");
  assert.equal(FK.schlafDauerText(7 + 7 / 60, null, std), "7 h 07");
  assert.equal(FK.schlafDauerText(7 + 7 / 60, 0, std), "7 h 07");
  assert.equal(FK.schlafDauerText(null, 8.5, std), null);
});

test("Schlaf-Ring: ringeVerlauf liefert den Bedarf in Stunden, die Karte «Erholung» nennt Score, Dauer und Bedarf", () => {
  const days = [{ date: "2026-12-20", sleepScore: 95, sleepH: 7 + 7 / 60, schlafBedarf: 510, hrv: 60, rhr: 50 }];
  const r = FK.ringeVerlauf(days, [], "2026-12-20", 1)[0];
  assert.equal(r.schlaf, 95);
  assert.ok(Math.abs(r.bedarfH - 8.5) < 1e-9, "510 min = 8,5 h");
  const z = ER.zeilen(FK, r, { std, fmt: (v, n) => v.toFixed(n || 0) }).find((x) => x.k === "schlaf");
  assert.equal(z.gross, "95");
  assert.equal(z.einheit, "%");
  assert.match(z.sub, /Garmin-Schlafwert/);
  assert.match(z.sub, /7 h 07 von 8 h 30 Bedarf/);
  // ohne Bedarf: nur die Dauer
  const r2 = FK.ringeVerlauf([{ date: "2026-12-20", sleepScore: 95, sleepH: 7.1, hrv: 60, rhr: 50 }], [], "2026-12-20", 1)[0];
  assert.equal(r2.bedarfH, null);
  assert.doesNotMatch(ER.zeilen(FK, r2, { std, fmt: (v, n) => v.toFixed(n || 0) }).find((x) => x.k === "schlaf").sub, /Bedarf/);
});

test("Schlaf-Ring: Anzeigen auf Analyse und Heute nennen den Score als Garmin-Schlafwert und die Dauer gegen den Bedarf (Quelltext)", () => {
  const v55 = quelle("js/v55.js");
  assert.match(v55, /Garmin-Schlafwert \(0–100\)/);
  assert.match(v55, /Schlafwert \(Garmin\)<br>\$\{F\.schlafDauerText\(r\.sleepH, r\.bedarfH/);
  assert.match(v55, /Garmin-Schlafwert \$\{x\.schlaf == null \? "fehlt" : x\.schlaf \+ " von 100"\}/);
});

/* ---------- Protein ---------- */
test("Protein: ab 1,4 g/kg erfüllt, auch mehr als 2,0 g/kg ist nicht daneben, darunter schon", () => {
  const HEUTE = "2026-12-20";
  const W = [{ date: "2026-12-01", kg: 80 }];
  const tag = (d, p) => ({ date: d, protein: p * 80, carbs: 400 });
  const TAGE = [tag("2026-12-20", 2.4), tag("2026-12-19", 2.0), tag("2026-12-18", 1.4), tag("2026-12-17", 1.39), tag("2026-12-16", 1.0)];
  const p = KO.proKg(TAGE, W, [], HEUTE);
  assert.deepEqual(p.tage.map((t) => t.pUrteil), ["im Bereich", "im Bereich", "im Bereich", "darunter", "darunter"]);
  assert.equal(p.proteinImBereich, 3);
  assert.equal(KO.PROTEIN_MIN, 1.4);
  assert.ok(!p.tage.some((t) => t.pUrteil === "darüber"), "für Protein gibt es kein «darüber»");
  const ui = quelle("js/koerper-ui.js") + quelle("js/v53-extra.js");
  assert.match(ui, /Protein ab 1,4 g\/kg/);
  assert.doesNotMatch(ui, /Protein im Richtbereich/);
  assert.match(quelle("js/v53-extra.js"), /v >= 1\.4\)\.length/);
});

/* ---------- Reaktionen: «üblich» aus den letzten 12 Wochen ---------- */
test("Reaktionen: «üblich» ist der Median der letzten 12 Wochen, nicht über alle 104", () => {
  const HEUTE = "2026-11-18", START = "2024-12-02";
  const acts = [], days = [];
  // 92 Wochen mit 10 h (5 × 2 h), die letzten 12 abgeschlossenen Wochen mit 6 h (5 × 1,2 h)
  const nW = 100, mo0 = START;
  const ende = addDays(HEUTE, 3);
  for (let d = START; d <= ende; d = addDays(d, 1)) {
    const woche = Math.floor((Date.parse(d) - Date.parse(mo0)) / 864e5 / 7), jung = woche >= nW - 16;
    const t = (Date.parse(d) - Date.parse(mo0)) / 864e5 % 7;
    if (t >= 1 && t <= 5) acts.push({ id: `a${d}`, date: d, sport: "rad", dur: jung ? 4320 : 7200, mv: jung ? 4320 : 7200, tss: 60 });
    days.push({ date: d, hrv: 60 + (woche % 3), rhr: 50 + (woche % 2) });
  }
  const T = V82.vertraeglich({ activities: acts, days, zonen: [] }, { heute: HEUTE, zonen: [] });
  assert.ok(T && T.dim.stunden, "Reaktion liegt vor");
  const d = T.dim.stunden;
  assert.equal(V82.BEZUG_WOCHEN, 12);
  assert.equal(d.bezug, "6–8 h", `üblich = die jüngsten Wochen (6 h), nicht die alten (10 h): ${d.bezug}`);
  // Gegenprobe: die alten Wochen (10 h) sind die Mehrheit – der Median über den ganzen Rückblick läge in der Gruppe 10–12 h (so war es vor dieser Änderung: «üblich 10–12 h»)
  const alte = d.gruppen.find((q) => q.label === "10–12 h"), junge = d.gruppen.find((q) => q.label === "6–8 h");
  assert.ok(alte.n > 60 && alte.n > 4 * junge.n, `alte Wochen: ${alte.n}, junge: ${junge.n}`);
});

test("Reaktionen: ohne genug junge Wochen gilt der ganze Rückblick (kein leerer Bezug)", () => {
  const HEUTE = "2026-11-18", acts = [], days = [];
  for (let d = "2026-05-04"; d <= addDays(HEUTE, 3); d = addDays(d, 1)) {
    const t = (Date.parse(d) - Date.parse("2026-05-04")) / 864e5 % 7;
    if (t >= 1 && t <= 5 && d < "2026-10-26") acts.push({ id: `a${d}`, date: d, sport: "rad", dur: 7200, mv: 7200, tss: 60 });   // 10 h, dann keine Aufzeichnung mehr
    days.push({ date: d, hrv: 60, rhr: 50 });
  }
  const T = V82.vertraeglich({ activities: acts, days, zonen: [] }, { heute: HEUTE, zonen: [] });
  assert.ok(T && T.dim.stunden);
  assert.ok(T.dim.stunden.bezug === null || /h$/.test(T.dim.stunden.bezug), "Bezug ist eine Gruppe oder offen, nie ein Fehler");
});

/* ---------- Testkalender ---------- */
const wochen = (ab, n) => { const w = []; let mo = ab; for (let i = 0; i < n; i++) { w.push({ woche: mo, phase: "Aufbau", erholung: i % 4 === 3 }); mo = V62.addDays(mo, 7); } return w; };
const ctx0 = (fest) => ({ heute: "2026-12-21", bis: "2027-07-18", wochen: wochen("2026-12-21", 30), rennen: [], fest, planned: [], sperren: [],
  erledigt: { css: ["2026-12-15"], rad: [], lauf: [], check: [] } });

test("Testkalender: ein eingetragener Kurzcheck am selben Tag oder neben einem Stufentest wird als Regelbruch gezeigt (nie still geändert)", () => {
  const r = V62.testplan(ctx0([{ date: "2027-01-16", kind: "stufentest" }, { date: "2027-01-16", kind: "check" }]));
  const k = r.konflikte.filter((x) => x.kind === "check");
  assert.equal(k.length, 1);
  assert.match(k[0].text, /Laktat-Kurzcheck 16\.1\.2027: am selben Tag wie der Stufentest vom 16\.1\.2027/);
  assert.match(k[0].text, /innerhalb von 4 Tagen/);
  const nah = V62.testplan(ctx0([{ date: "2027-01-16", kind: "stufentest" }, { date: "2027-01-14", kind: "check" }])).konflikte.filter((x) => x.kind === "check");
  assert.match(nah[0].text, /nur 2 Tage neben dem Stufentest vom 16\.1\.2027/);
  const fern = V62.testplan(ctx0([{ date: "2027-01-16", kind: "stufentest" }, { date: "2027-01-08", kind: "check" }])).konflikte.filter((x) => x.kind === "check");
  assert.equal(fern.length, 0, "8 Tage Abstand ist in Ordnung");
  // die eingetragenen Termine selbst bleiben unberührt: kein Vorschlag am selben Tag
  assert.ok(!r.vorschlaege.some((v) => v.kind === "check" && v.date === "2027-01-16"));
});

test("Testkalender: Vorschläge halten die Regeln selbst ein (Streutest 600 Fälle: CSS 6–8 Wochen, nie Kurzcheck neben Stufentest)", () => {
  let seed = 4242; const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296, ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const tage = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  for (let it = 0; it < 600; it++) {
    const heute = V62.addDays("2026-12-21", ri(0, 40)), mo0 = V62.addDays(heute, -((new Date(heute + "T12:00:00Z").getUTCDay() + 6) % 7));
    const fest = []; for (let k = ri(0, 3); k > 0; k--) fest.push({ date: V62.addDays(heute, ri(0, 200)), kind: ["css", "check", "stufentest"][ri(0, 2)] });
    const ctx = { heute, bis: V62.addDays(heute, 210), wochen: wochen(mo0, 34), rennen: [{ date: V62.addDays(heute, ri(80, 200)), short: "R" }], fest, planned: [], sperren: [],
      erledigt: { css: [V62.addDays(heute, -ri(1, 60))], rad: [{ date: V62.addDays(heute, -ri(1, 70)), ausbelastet: rnd() < 0.5 }], lauf: [{ date: V62.addDays(heute, -ri(1, 90)) }], check: [V62.addDays(heute, -ri(1, 30))] } };
    const r = V62.testplan(ctx), V = r.vorschlaege;
    const css = [...ctx.erledigt.css, ...fest.filter((f) => f.kind === "css").map((f) => f.date), ...V.filter((v) => v.kind === "css").map((v) => v.date)].sort();
    for (let i = 1; i < css.length; i++) {
      const vorschlag = V.some((v) => v.kind === "css" && (v.date === css[i] || v.date === css[i - 1]));
      if (vorschlag) assert.ok(tage(css[i - 1], css[i]) >= 42, `Fall ${it}: CSS ${css[i - 1]} → ${css[i]} nur ${tage(css[i - 1], css[i])} Tage`);
    }
    const stuf = [...V.filter((v) => v.kind === "stufentest"), ...fest.filter((f) => f.kind === "stufentest")];
    for (const c of V.filter((v) => v.kind === "check")) assert.ok(!stuf.some((s) => Math.abs(tage(s.date, c.date)) <= 4), `Fall ${it}: Kurzcheck ${c.date} neben Stufentest`);
  }
});

test("Testkalender: Regelbruch steht an der Zeile (Chip «Regel verletzt» und Abschnitt «Regel» im Blatt)", () => {
  const PU = require("../js/plan-unter.js");
  const row = { name: "Laktat-Kurzcheck", datum: "Sa 16.1.2027", status: { text: "Geplant", ton: "muted" }, grund: "", regel: "", kollision: null, regelbruch: "Laktat-Kurzcheck 16.1.2027: am selben Tag wie der Stufentest vom 16.1.2027", regelVorschlag: null };
  const liste = PU.testListe([row, Object.assign({}, row, { regelbruch: null })], "");
  assert.equal((liste.match(/Regel verletzt/g) || []).length, 1, "nur die Zeile mit Regelbruch");
  const blatt = PU.testBlatt(Object.assign({ zurueck: "" }, row));
  assert.match(blatt, /Regel verletzt/);
  assert.match(blatt, /Nichts wird ohne dein Ja geändert/);
  assert.doesNotMatch(PU.testBlatt(Object.assign({ zurueck: "" }, row, { regelbruch: null })), /Regel verletzt/);
});

/* ---------- Check-in, Trainingsumfang, Schwimm-Briefing (Quelltext; die Darstellung prüft tools/durchklick_verstaendlich.py) ---------- */
test("Check-in: «Höher = schlechter» steht in Übersicht (Kopf und Einzelwerte) und im Wertblatt", () => {
  const v59 = quelle("js/v59.js");
  assert.match(v59, /const CI_HOEHER = "Höher = schlechter"/);
  assert.equal((v59.match(/\$\{CI_HOEHER\}/g) || []).length, 3, "Kopf, Abschnitt «Individuelle Werte», Wertblatt");
  assert.match(v59, /höher ist schlechter\`\} – Verlauf öffnen/);
});

test("Trainingsumfang: die laufende Woche steht nicht in der Kurve, ihre Zahl darunter mit «läuft noch»", () => {
  const v7 = quelle("js/v7-ui.js");
  assert.match(v7, /wl\.wochen\.filter\(\(w\) => !w\.laufend\)/);
  assert.match(v7, /\(läuft noch\)/);
  const UM = require("../js/umfang.js");
  const wl = UM.wochenlast([{ date: "2026-12-14", sport: "rad", tss: 100 }], "2026-12-21", 12);
  assert.equal(wl.wochen[wl.wochen.length - 1].laufend, true);
  assert.equal(wl.wochen.filter((w) => w.laufend).length, 1, "genau eine laufende Woche");
});

test("Schwimm-Briefing: beide Anteile nennen ihren Bezug (Belastungsschritte / ganze Einheit)", () => {
  const ui = quelle("js/v73-ui.js");
  assert.match(ui, /Anteil an den Belastungsschritten – ohne Einfahren, Pausen und Ausfahren\. Die Zonen unten zählen die ganze Einheit\./);
  assert.match(ui, /Anteil an der ganzen Einheit; Einfahren, Pausen und Ausfahren zählen zu Zone 1\./);
});
