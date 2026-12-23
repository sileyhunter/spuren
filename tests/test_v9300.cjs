/* V9.30.0 (Etappe B2): eine Stundenzählweise, Planvergleich mit Mein Plan, Testkalender gegen Tageseinstellungen. Nur erfundene Daten. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const V62 = require("../js/v62.js");
const V6 = require("../js/v6.js");

test("stunden-eine-zaehlweise-1.0: V6.woche zählt mit opt nur Schwimmen, Rad, Laufen, Touren und Bewegungszeit", () => {
  assert.deepEqual(V6.SP3, ["schwimm", "rad", "lauf"]);
  assert.equal(V6.zaehltStunden({ sport: "rad" }), true);
  assert.equal(V6.zaehltStunden({ sport: "kraft" }), false);
  assert.deepEqual([{ sport: "wandern", typ: "Wandern" }, { sport: "ski", typ: "Skitouren" }, { sport: "ski", typ: "Langlauf" }, { sport: "draussen", art: "draussen", id: "skitour" }].map((x) => V6.zaehltStunden(x)), [true, true, true, true], "touren-zaehlen-1.0 (V9.99.145)");
  assert.deepEqual([{ sport: "wandern", typ: "Gehen" }, { sport: "ski", typ: "Skifahren" }, { sport: "andere", typ: "Yoga" }].map((x) => V6.zaehltStunden(x)), [false, false, false]);
  assert.equal(V6.stundenSek({ mv: 3000, dur: 3600 }), 3000, "Bewegungszeit vor Timer-Dauer");
  assert.equal(V6.stundenSek({ dur: 3600 }), 3600);
  assert.equal(V6.stundenSek({}), 0);
  const heute = "2025-03-12", mo = "2025-03-10";
  const acts = [{ date: mo, sport: "rad", mv: 3000, dur: 3600 }, { date: "2025-03-11", sport: "wandern", typ: "Gehen", mv: 5000, dur: 5000 }, { date: "2025-03-11", sport: "lauf", mv: 1800, dur: 1900 }];
  const plan = [{ date: "2025-03-13", sport: "rad", dur_s: 3600 }, { date: "2025-03-14", sport: "kraft", dur_s: 1800 }];
  const alt = V6.woche(acts, plan, heute, (p) => p.dur_s);
  const neu = V6.woche(acts, plan, heute, (p) => p.dur_s, { zaehlt: V6.zaehltStunden, sek: V6.stundenSek });
  assert.equal(neu.s_ist, 3000 + 1800, "ohne Gehen, mit Bewegungszeit");
  assert.equal(neu.s_offen, 3600, "Kraft im Plan zählt nicht in die Wochenstunden");
  assert.ok(alt.s_ist > neu.s_ist, "ohne opt wie bisher");
});

test("stunden-eine-zaehlweise-1.0: Heute, Plan und Analyse benutzen dieselben Funktionen (Quelltext)", () => {
  const heute = fs.readFileSync(__dirname + "/../js/v6-heute.js", "utf8"), plan = fs.readFileSync(__dirname + "/../js/v66-ui.js", "utf8"), ana = fs.readFileSync(__dirname + "/../js/v7-ui.js", "utf8");
  assert.match(heute, /zaehlt: W\.zaehltStunden, sek: W\.stundenSek/);
  assert.ok(!/"0 min"/.test(heute), "kein festes «0 min» mehr");
  assert.match(plan, /const SP3 = W\.SP3, sek = \(x\) => W\.stundenSek\(x\)/);
  assert.match(ana, /w\.soll\.stunden/);
  assert.ok(!/w\.soll\.s\b/.test(ana), "Analyse rechnet nicht mehr mit dem alten Soll aller Einträge");
  /* V9.99.55: die Balken sind Zeilen geworden; die Bausteine stehen in js/planvergleich-ui.js und nehmen dieselben Stunden (w.soll.stunden, w.ist.stunden) */
  const pvui = fs.readFileSync(__dirname + "/../js/planvergleich-ui.js", "utf8");
  assert.match(pvui, /PV\.hm\(w\.soll\.stunden\)/);
  assert.match(pvui, /PV\.hm\(w\.ist\.stunden\)/);
  assert.match(pvui, /name: "Netto", sub: "alle Sportarten"/, "Netto aller Sportarten steht nur noch als eigene Zeile");
});

test("subtitel: «Enduco bleibt massgebend» ist weg, Mein Plan führt", () => {
  const idx = fs.readFileSync(__dirname + "/../index.html", "utf8"), pl = fs.readFileSync(__dirname + "/../js/v6-plan.js", "utf8");
  assert.ok(!/bleibt massgebend|massgebend bleibt der Plan/.test(idx + pl));
  assert.match(idx, /Mein Plan führt, Enduco steht als Referenz daneben/);
  assert.match(pl, /Mein Plan führt/);
});

const verf = (map) => (d) => map[d] || null;
const heute = "2025-03-12";                 // Mittwoch; erfundene Daten

test("testabgleich-1.0: Tageseinstellung «nur Laufen» → Widerspruch, Wochenplan-Termin und Ersatz (nichts still verschoben)", () => {
  const tests = [{ date: "2025-03-22", kind: "stufentest", sport: "rad" }];
  const ctx = { heute, verf: verf({ "2025-03-22": { min: 90, sport: ["lauf"] } }), planTests: (mo) => (mo === "2025-03-17" ? [{ date: "2025-03-19", kind: "stufentest", sport: "rad" }] : []) };
  const [a] = V62.abgleich(tests, ctx);
  assert.equal(a.kollision, "nur Laufen eingestellt");
  assert.equal(a.plan, "2025-03-19", "Wochenplan-Termin wird gezeigt");
  assert.equal(a.ersatz, "2025-03-19", "der Wochenplan-Termin ist erlaubt und wird vorgeschlagen");
  assert.equal(tests[0].date, "2025-03-22", "Eintrag bleibt unverändert");
  // ohne Wochenplan-Eintrag: nächster freier Tag am nächsten beim Wunschtag, mit Rad erlaubt
  const [b] = V62.abgleich(tests, { heute, verf: ctx.verf });
  assert.equal(b.plan, null); assert.equal(b.ersatz, "2025-03-21");
});

test("testabgleich-1.0: kein Training, zu wenig Zeit, Sperren, Rennen und belegte Testtage", () => {
  const t = { date: "2025-03-20", kind: "css" };
  assert.match(V62.testGrund(t, "2025-03-20", verf({ "2025-03-20": { min: 0, sport: null } })), /kein Training/);
  assert.match(V62.testGrund(t, "2025-03-20", verf({ "2025-03-20": { min: 30, sport: null } })), /nur 30 min .*braucht 45/);
  assert.equal(V62.testGrund(t, "2025-03-20", verf({ "2025-03-20": { min: 60, sport: ["schwimm"] } })), null);
  assert.equal(V62.testGrund({ date: "2025-03-20", kind: "check" }, "2025-03-20", verf({ "2025-03-20": { min: 20, sport: null } })), null, "Kurzcheck braucht keine eigene Zeit");
  assert.equal(V62.testGrund(t, "2025-03-20", null), null, "ohne Einstellung gilt der Tag");
  const ctx = { heute, verf: verf({ "2025-03-20": { min: 0 }, "2025-03-21": { min: 0 } }), sperren: [{ von: "2025-03-22", bis: "2025-03-23" }],
    rennen: [{ date: "2025-03-27", name: "Testrennen" }], planTests: (mo) => (mo === "2025-03-24" ? [{ date: "2025-03-24", kind: "stufentest", sport: "lauf" }] : []) };
  const [a] = V62.abgleich([t], ctx);
  assert.match(a.kollision, /kein Training/);
  assert.ok(a.ersatz > heute && !["2025-03-20", "2025-03-21", "2025-03-22", "2025-03-23", "2025-03-24"].includes(a.ersatz), "Ersatz meidet Ruhetage, Abwesenheit und belegte Testtage: " + a.ersatz);
});

test("testabgleich-1.0: verpasste Tests bis 28 Tage zurück bekommen einen Vorschlag, ältere und erledigte nicht", () => {
  const tests = [{ date: "2025-03-01", kind: "css" }, { date: "2025-03-03", kind: "check" }, { date: "2025-01-15", kind: "css" }, { date: "2025-03-04", kind: "css", done: true }];
  const r = V62.abgleich(tests, { heute, verf: verf({}) });
  assert.equal(r[0].verpasst, true); assert.equal(r[0].ersatz, "2025-03-13", "frühestens morgen");
  assert.equal(r[1].verpasst, true);
  assert.equal(r[2].verpasst, false, "über 28 Tage zurück: keine Meldung");
  assert.equal(r[3].verpasst, false); assert.equal(r[3].ersatz, null);
  assert.equal(tests[0].date, "2025-03-01", "nichts verändert");
});

test("testabgleich-1.0: Sonderfälle ohne Absturz (ohne Einstellungen, kaputte Wochenplan-Funktion, leere Liste)", () => {
  assert.deepEqual(V62.abgleich([], { heute }), []);
  assert.deepEqual(V62.abgleich(undefined, { heute }), []);
  const r = V62.abgleich([{ date: "2025-03-25", kind: "stufentest", sport: "lauf" }], { heute, planTests: () => { throw new Error("x"); } });
  assert.deepEqual(r[0], { kollision: null, plan: null, verpasst: false, ersatz: null });
  assert.equal(V62.VERSIONS.abgleich, "testabgleich-1.0");
});

test("zeitformat-1.0 Nachtrag: Start je Sportart in der Wochenstunden-Seite steht überall über ZEIT.std (kein Dezimal-Rest)", () => {
  const v56 = fs.readFileSync(__dirname + "/../js/v56.js", "utf8");
  // V9.70.0 wochenstunden-kacheln-1.0: der Satz ist eine Kachel «Verteilung» (Schwimmen · Rad · Laufen), jede Stundenzahl weiter über ZEIT.std
  assert.match(v56, /\["schwimm", "Schwimmen", BA\.schwimm\.h\], \["rad", "Rad", BA\.rad\.h\], \["lauf", "Laufen", BA\.lauf\.h\]/);
  assert.match(v56, /<em>\$\{window\.ZEIT\.std\(hh\)\}<\/em>/);
  assert.ok(!/C\.fmt\(BA\.(schwimm|rad|lauf)\.h/.test(v56));
});
