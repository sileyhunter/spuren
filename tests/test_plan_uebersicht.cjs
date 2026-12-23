/* V9.99.63 plan-uebersicht-1.0 – Plan-Tab wie enduco, Etappe A: Blatt «Wöchentliche Übersicht» (Kachel «Training») und «Phasen-Ziele» im Phasenblatt.
   Geprüft wird die Rechnung (Wochenreihe aus Ist und Plan, Durchschnitte, Phasenblöcke, Zielgruppen), die Zeichner (Säulen, Fitness-Linien, Phasenstreifen, Ziele),
   die Einbindung (index.html, sw.js, Kachel, Phasenblatt) und die CSS-Regeln (nur Variablen). Das Verhalten im Browser prüft tools/durchklick_plan_uebersicht.py.
   Alle Werte in diesem Test sind erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const PU = require("../js/plan-uebersicht.js");

const mitPlan = () => {
  const ist = PU.istWochen([
    { date: "2026-12-07", sport: "rad", mv: 7200, tss: 80 },
    { date: "2026-12-09", sport: "lauf", dur: 3600, tss: 55 },
    { date: "2026-12-10", sport: "ski", typ: "Skifahren", mv: 3600, tss: 99 },          // Piste zählt nicht
    { date: "2026-12-16", sport: "schwimm", mv: 1800, tss: 20 },       // diese Woche, schon absolviert
    { date: "2027-02-01", sport: "rad", mv: 3600, tss: 40 },           // ausserhalb von «von…bis»
  ], "2026-12-07", "2026-12-20");
  const plan = new Map([["2026-12-14", { h: { schwimm: 0.5, rad: 1, lauf: 0 }, tl: { schwimm: 25, rad: 60, lauf: 0 } }], ["2026-12-21", { h: { schwimm: 0, rad: 2, lauf: 1 }, tl: { schwimm: 0, rad: 110, lauf: 70 } }]]);
  const phase = new Map([["2026-12-07", "Grundlage"], ["2026-12-14", "Grundlage"], ["2026-12-21", "Aufbau"], ["2026-12-28", "Aufbau"]]);
  const rennen = new Map([["2026-12-28", ["Test-Lauf"]]]);
  return PU.wochenReihe({ start: "2026-12-07", ende: "2026-12-28", heute: "2026-12-16", ist, plan, phase, rennen });
};

test("Datum: Montag, Kalenderwoche und Tage addieren (auch über den Jahreswechsel)", () => {
  assert.equal(PU.VERSION, "plan-uebersicht-1.0");
  assert.equal(PU.montag("2026-12-13"), "2026-12-07");   // Sonntag → Montag davor
  assert.equal(PU.montag("2026-12-14"), "2026-12-14");
  assert.equal(PU.add("2026-12-28", 7), "2027-01-04");
  assert.equal(PU.kw("2026-12-14"), 51);
  assert.equal(PU.kw("2026-12-28"), 53);
  assert.equal(PU.kw("2027-01-04"), 1);
});

test("Ist-Wochen: Schwimmen, Rad, Laufen und Touren, nur im Zeitraum; Zeit aus Bewegungszeit, sonst Dauer", () => {
  const ist = PU.istWochen([{ date: "2026-12-07", sport: "rad", mv: 7200, tss: 80 }, { date: "2026-12-09", sport: "lauf", dur: 3600, tss: 55 }, { date: "2026-12-10", sport: "ski", typ: "Skifahren", mv: 3600, tss: 99 }, { date: "2026-12-10", sport: "ski", typ: "Skitouren", mv: 7200, tss: 90 }, { date: "2026-12-11", sport: "rad", mv: 1800 }], "2026-12-07", "2026-12-13");
  const w = ist.get("2026-12-07");
  assert.equal(ist.size, 1);
  assert.equal(w.h.rad, 2.5);
  assert.equal(w.h.lauf, 1);
  assert.equal(w.tl.rad, 80, "Aktivität ohne TL zählt 0");
  assert.equal(w.tl.lauf, 55);
  assert.equal(w.h.schwimm, 0);
  assert.deepEqual([w.h.tour, w.tl.tour], [2, 90], "touren-zaehlen-1.0 (V9.99.145): Skitour, Langlauf, Wandern als eigener Teil");
});

test("Wochenreihe: vergangene Wochen nur Ist, laufende Woche Ist plus Plan, künftige nur Plan; Phase und Rennen je Woche", () => {
  const r = mitPlan();
  assert.equal(r.length, 4);
  assert.equal(r[0].war, true); assert.equal(r[0].jetzt, false);
  assert.equal(r[0].h.summe, 3); assert.equal(r[0].tl.summe, 135);
  assert.equal(r[1].jetzt, true);
  assert.equal(r[1].h.schwimm, 0.5 + 0.5, "30 min absolviert + 30 min geplant");
  assert.equal(r[1].h.rad, 1);
  assert.equal(r[1].tl.summe, 20 + 25 + 60);
  assert.equal(r[2].war, false); assert.equal(r[2].jetzt, false);
  assert.equal(r[2].tl.summe, 180);
  assert.equal(r[3].h.summe, 0, "Woche ohne Plan: 0");
  assert.deepEqual(r.map((w) => w.phase), ["Grundlage", "Grundlage", "Aufbau", "Aufbau"]);
  assert.deepEqual(r[3].rennen, ["Test-Lauf"]);
  assert.deepEqual(r[0].rennen, []);
});

test("Durchschnitt je Woche: nur Wochen mit Werten, je Sportart; leer → null", () => {
  const r = mitPlan();
  const l = PU.schnitt(r, "last"), z = PU.schnitt(r, "zeit");
  assert.equal(l.n, 3);
  assert.equal(Math.round(l.gesamt), Math.round((135 + 105 + 180) / 3));
  assert.equal(Math.round(l.je.rad), Math.round((80 + 60 + 110) / 3));
  assert.equal(z.n, 3);
  assert.equal(PU.schnitt([], "last"), null);
  assert.equal(PU.schnitt([{ h: { summe: 0 }, tl: { summe: 0 } }], "zeit"), null);
});

test("Gesamtwerte und Phasenblöcke: Start, Ende (Sonntag), Wochenzahl; gleiche Phasen zusammengefasst", () => {
  const r = mitPlan();
  assert.deepEqual(PU.gesamtwerte(r), { start: "2026-12-07", ende: "2027-01-03", wochen: 4 });
  assert.equal(PU.gesamtwerte([]), null);
  const B = PU.phasenBloecke(r);
  assert.deepEqual(B, [{ name: "Grundlage", von: 0, n: 2 }, { name: "Aufbau", von: 2, n: 2 }]);
  const mitLuecke = PU.phasenBloecke([{ phase: null }, { phase: "A" }, { phase: "A" }, { phase: "B" }]);
  assert.deepEqual(mitLuecke.map((b) => [b.name, b.n]), [[null, 1], ["A", 2], ["B", 1]]);
});

test("Stundenanzeige ohne Abhängigkeit", () => {
  assert.equal(PU.hm(9.1666667), "9h 10m");
  assert.equal(PU.hm(0.5), "30m");
  assert.equal(PU.hm(2), "2h");
});

test("Fitness-Reihe: Wochenwert am Sonntag, geplante Last nur an Tagen ab heute ohne Aktivität; ohne Daten null", () => {
  const aufrufe = [];
  const FK = {
    dailyLoad: () => new Map([["2026-12-01", 50], ["2026-12-02", 60]]),
    pmc: (loads, von, bis) => { aufrufe.push({ loads: [...loads.keys()].sort(), von, bis }); const out = []; for (let d = von; d <= bis; d = PU.add(d, 1)) out.push({ date: d, ctl: 40 + out.length / 10, atl: 50 + out.length / 5 }); return out; },
  };
  const r = mitPlan();
  const F = PU.fitnessReihe({ FK, acts: [], geplant: new Map([["2026-12-17", 70], ["2026-12-01", 999]]), heute: "2026-12-16", reihe: r });
  assert.equal(F.length, r.length);
  assert.ok(F.every((x) => Number.isFinite(x.fit) && Number.isFinite(x.erm) && x.form === x.fit - x.erm));
  assert.ok(aufrufe[0].loads.includes("2026-12-17"), "geplanter Tag kommt dazu");
  assert.equal(aufrufe[0].von, "2026-12-01");
  assert.equal(aufrufe[0].bis, "2027-01-03");
  const leer = PU.fitnessReihe({ FK: { dailyLoad: () => new Map(), pmc: () => [] }, acts: [], geplant: new Map(), heute: "2026-12-16", reihe: r });
  assert.ok(leer.every((x) => x.fit === null));
  assert.equal(PU.fitnessSchnitt(leer), null);
  const s = PU.fitnessSchnitt([{ fit: 40, erm: 50, form: -10 }, { fit: 60, erm: 50, form: 10 }, { fit: null }]);
  assert.deepEqual(s, { fit: 50, erm: 50, form: 0 });
});

test("Säulen: eine Säule je Woche, Auswahl markiert, Achse mit Kalenderwochen, Last und Zeit getrennt skaliert", () => {
  const r = mitPlan();
  const last = PU.saeulenHTML(r, "last", 1), zeit = PU.saeulenHTML(r, "zeit", null);
  assert.equal((last.match(/class="ab-col[ "]/g) || []).length, 4);
  assert.match(last, /ab-col ab-sel/);
  assert.doesNotMatch(zeit, /ab-sel/);
  assert.match(last, /KW 50/);
  assert.match(zeit, / h</, "Zeit-Achse in Stunden");
  assert.match(last, /var\(--sp-rad\)/);
  assert.match(last, /aria-label="Training Load je Woche/);
});

test("Fitness-Linien: drei Linien, Jetzt-Linie, Auswahlpunkte, Lücken unterbrechen statt zu springen", () => {
  const r = mitPlan();
  const F = [{ mo: r[0].mo, fit: 50, erm: 60, form: -10 }, { mo: r[1].mo, fit: 52, erm: 55, form: -3 }, { mo: r[2].mo, fit: null, erm: null, form: null }, { mo: r[3].mo, fit: 54, erm: 50, form: 4 }];
  const svg = PU.fitnessSVG(F, r, 1);
  assert.match(svg, /pu-l pu-fit/); assert.match(svg, /pu-l pu-erm/); assert.match(svg, /pu-l pu-form/);
  assert.match(svg, /pu-jetzt/);
  assert.equal((svg.match(/class="pu-pt /g) || []).length, 3, "ein Punkt je Linie in der gewählten Woche");
  assert.match(svg, /ab-plot pu-plot/);
  assert.doesNotMatch(PU.fitnessSVG(F, r, null), /pu-pt/);
});

test("Phasenstreifen: Pillen nach Wochenzahl, schmale nur mit Anfangsbuchstaben, Rennflaggen an der Woche", () => {
  const r = [];
  for (let i = 0; i < 40; i++) r.push({ mo: PU.add("2026-12-07", 7 * i), phase: i < 20 ? "Grundlage" : i < 37 ? "Aufbau" : i < 39 ? "Taper" : null, rennen: i === 39 ? ["Haupt"] : [] });
  const html = PU.phasenStreifen(r);
  assert.match(html, /flex:20 1 0[^>]*title="Grundlage"><b>Grundlage<\/b>/);
  assert.match(html, /title="Taper"><b>T<\/b>/, "2 von 40 Wochen: nur der Anfangsbuchstabe (≥ 3 %)");
  assert.match(html, /pu-ph pu-ph-leer/);
  assert.match(html, /class="pu-fl" style="left:98\.75%" title="Haupt"/);
});

test("Phasen-Ziele: Zeit je Zone in drei Gruppen, Anteile summieren 100, Zeilen als Anteil in der Gruppe", () => {
  const z = PU.zeitJeZone([[{ key: "z1", d: 600 }, { key: "z2", d: 5400 }, { key: "offen", d: 999 }, { key: "z4", d: 900 }, { key: "vo2", d: 300 }, { key: "pause", d: 300 }, { key: "z2", ohneDauer: true, d: 5 }]]);
  assert.deepEqual(z, { z1: 600, z2: 5400, z4: 900, vo2: 300, pause: 300 });
  const Z = PU.ziele(z);
  assert.equal(Z.gesamt, 7500);
  assert.deepEqual(Z.gruppen.map((g) => g.pct), [84, 12, 4]);
  assert.equal(Z.gruppen.reduce((s, g) => s + g.pct, 0), 100);
  const nied = Z.gruppen[0];
  assert.equal(nied.zeilen.find((x) => x.key === "z1").pct, 14.3, "Erholung = z1 + Pause: 900 von 6300 s der Gruppe");
  assert.equal(nied.zeilen.find((x) => x.key === "z2").pct, 85.7);
  assert.equal(PU.ziele({}), null);
  assert.equal(PU.ziele({ z1: 0 }), null);
});

test("Phasen-Ziele: Karte mit Namen, Farben und Balken je Zeile; ohne Zeit leer", () => {
  const Z = PU.ziele({ z1: 600, z2: 1800, z4: 600, vo2: 300 });
  const names = { z1: "Erholung", z2: "Grundlage", z3: "Tempo", sweet: "Sweet Spot", z4: "Schwelle", vo2: "VO2max", anaerob: "Anaerob", neuro: "Neuro", sprint: "Sprint" };
  const farben = Object.fromEntries(Object.keys(names).map((k) => [k, "--zc-" + k]));
  const html = PU.zieleHTML(Z, names, farben);
  assert.match(html, /class="pu-ziele" aria-label="Phasen-Ziele"/);
  assert.equal((html.match(/class="pu-gr"/g) || []).length, 3);
  assert.equal((html.match(/class="pu-z-b"/g) || []).length, 9, "alle neun Zeilen mit Balken");
  assert.match(html, /Niedrige Intensität/); assert.match(html, /Mittlere Intensität/); assert.match(html, /Hohe Intensität/);
  assert.match(html, /Erholung/); assert.match(html, /var\(--zc-vo2\)/);
  assert.equal(PU.zieleHTML(null, names, farben), "");
});

test("Einbindung: Skripte in index.html (Rechnung vor Blatt, nach den Bausteinen) und sw.js; Kachel und Phasenblatt benutzen das Blatt", () => {
  const idx = R("index.html"), sw = R("sw.js");
  const a = idx.indexOf('<script src="js/plan-uebersicht.js">'), b = idx.indexOf('<script src="js/plan-uebersicht-ui.js">');
  assert.ok(a > 0 && b > a, "Rechnung vor Blatt");
  assert.ok(a > idx.indexOf('<script src="js/analyse-bausteine.js">') && a > idx.indexOf('<script src="js/kurve.js">'), "nach den Bausteinen");
  assert.match(sw, /"js\/plan-uebersicht\.js"/); assert.match(sw, /"js\/plan-uebersicht-ui\.js"/);
  assert.match(R("js/v7-ui.js"), /PUUI\.blatt\(\{ detail: \(\) => geh\("plan-saison"\) \}\)/, "Kachel «Training» öffnet das Blatt, dahinter die Saisonübersicht");
  assert.match(R("js/v6-plan.js"), /PUUI\.zieleHTML\(e\.wochen\.map/, "Phasen-Ziele am Ende des Phasenblatts");
  const ui = R("js/plan-uebersicht-ui.js");
  assert.match(ui, /window\.PUE/, "Rechnung als window.PUE (window.PU gehört js/plan-unter.js)");
  assert.doesNotMatch(R("js/plan-uebersicht.js"), /window\.PU = /);
  assert.match(ui, /Alle Details ansehen/);
});

test("Kein Eingriff in Plan oder Daten: die Module schreiben nichts", () => {
  for (const f of ["js/plan-uebersicht.js", "js/plan-uebersicht-ui.js"]) {
    const s = R(f);
    assert.doesNotMatch(s, /localStorage|sessionStorage|\.setItem\(|fetch\(|XMLHttpRequest|C\.D\.[a-zA-Z_.]+\s*=[^=]/, f);
  }
});

test("CSS: neuer Block nur mit Variablen, Gold als Variable, Titel 17 px", () => {
  const css = R("css/v6.css");
  const i = css.indexOf("/* ---------- V9.99.63 plan-uebersicht-1.0");
  assert.ok(i > 0, "Abschnitt am Dateiende");
  const block = css.slice(i);
  assert.doesNotMatch(block, /#[0-9a-fA-F]{3,8}\b/, "keine festen Hex-Farben im neuen Block");
  assert.doesNotMatch(block, /rgba?\(|color-mix|inset\s*:/, "kein rgba, color-mix, inset");
  assert.match(css, /:root[^}]*--pl-gold: #[0-9a-fA-F]{6}/);
  assert.match(block, /\.ph-kapsel \{ border-color: var\(--pl-gold\)/);
  assert.match(block, /\.ph-name \{ font: 700 1.0625rem/);
  assert.match(block, /\.card\.pk \{[^}]*min-height: 148px/, "Kacheln: feste Mindesthöhe wie enduco, unabhängig vom Wert");
  for (const k of [".pu-ziele", ".pu-streifen", ".pu-pillen", ".pu-gw", ".pu-leg", ".pu-fsvg", ".pu-z-b"]) assert.ok(block.includes(k), k);
});

test("Demo: demo.html enthält die neuen Skripte (nach make_demo)", () => {
  if (!fs.existsSync(path.join(__dirname, "..", "demo.html"))) return;
  const d = R("demo.html");
  assert.match(d, /js\/plan-uebersicht\.js/); assert.match(d, /js\/plan-uebersicht-ui\.js/);
});
