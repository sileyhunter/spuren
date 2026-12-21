/* Abnahmetests Plan-Prüfung Etappe 4 (V9.99.123, Auftrag claude/prompt-plan-pruefung-21-12.md): 4.2 protokoll-ableiten-1.0 u. a. Nur erfundene Werte. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const FK = require("../js/formkurve.js");
const AD = require("../js/ausdauer.js");

const stufen = (von, schritt, n) => Array.from({ length: n }, (_, i) => ({ x: von + schritt * i, la: 1 + i * 0.3, hf: 110 + 4 * i }));
const testRad = (extra) => Object.assign({ test: "t1", datum: "2026-12-17", sport: "rad", protokoll: null, datenstatus: "bestätigt", ausbelastet: false, lt1: { lo: 205, hi: 215 }, stufen: stufen(120, 20, 12) }, extra || {});

test("4.2 FK.protokollAus: Rad 20 W ab 120–160 W, 40 W, Laufen, Labor-Kennung, sonst unbekannt", () => {
  assert.equal(FK.protokollAus("rad", stufen(120, 20, 12).map((s) => s.x)), "rad-stufen-120-20-5");
  assert.equal(FK.protokollAus("rad", stufen(160, 20, 8).map((s) => s.x)), "rad-stufen-120-20-5");
  assert.equal(FK.protokollAus("rad", stufen(120, 40, 6).map((s) => s.x)), "labor-3min-40");
  assert.equal(FK.protokollAus("lauf", [10, 11, 12]), "lauf-stufen");
  assert.equal(FK.protokollAus("rad", [100, 200, 300], "labor-1"), "labor-3min-40");
  assert.equal(FK.protokollAus("rad", stufen(200, 20, 6).map((s) => s.x)), "unbekannt", "Start ausserhalb 120–160 W");
  assert.equal(FK.protokollAus("rad", [120, 140]), "unbekannt", "zu wenige Stufen");
  assert.equal(FK.protokollAus("ski", [1, 2, 3, 4]), "unbekannt");
});

test("4.2 FK.protokollVon: eine Angabe im Test gewinnt, sonst Ableitung", () => {
  assert.equal(FK.protokollVon(testRad({ protokoll: "rad-check-220-10" })), "rad-check-220-10");
  assert.equal(FK.protokollVon(testRad()), "rad-stufen-120-20-5");
  assert.equal(FK.protokollVon(null), "unbekannt");
});

test("4.2 FK.lactateData: bestätigter Test ohne Protokoll trägt das abgeleitete (nie null), Laktat-Vergleich gruppiert danach", () => {
  const D = { schwellen: { tests: [testRad(), testRad({ test: "t2", datum: "2026-12-01", protokoll: "rad-stufen-120-20-5" })] }, lactate: [], laktat_vorschau: [] };
  const L = FK.lactateData(D);
  assert.deepEqual(L.tests.map((t) => t.protokoll), ["rad-stufen-120-20-5", "rad-stufen-120-20-5"]);
  assert.ok(!L.tests.some((t) => t.protokoll == null || t.protokoll === "null"));
});

test("4.2 AD.lt1Indoor: auch ein Stufentest ohne Protokollangabe liefert den LT1-Deckel für die Rolle; Laufen und andere Protokolle nicht", () => {
  assert.equal(AD.lt1Indoor({ schwellen: { tests: [testRad()] } }), 205, "ohne Angabe, an den Stufen erkannt");
  assert.equal(AD.lt1Indoor({ schwellen: { tests: [testRad({ protokoll: "rad-stufen-120-20-5" })] } }), 205);
  assert.equal(AD.lt1Indoor({ schwellen: { tests: [testRad({ stufen: stufen(120, 40, 6) })] } }), null, "Labor-Protokoll: kein Rollen-Test");
  assert.equal(AD.lt1Indoor({ schwellen: { tests: [testRad({ sport: "lauf", stufen: stufen(10, 1, 6) })] } }), null);
  const neuer = testRad({ test: "t3", datum: "2027-01-05", lt1: { lo: 212, hi: 220 } });
  assert.equal(AD.lt1Indoor({ schwellen: { tests: [testRad(), neuer] } }), 212, "der jüngste Test zählt");
});

/* ---------- 4.3 Score «Zeit im Ziel» (score-ziel-1.0) ---------- */
const AN = require("../js/analyse.js");
const S = (typ, plan, ist, im) => Object.assign({ typ, plan_s: plan, ist_s: ist }, im == null ? null : { im_ziel: im });
const wk = (schritte, plan) => ({ name: "Langer Lauf", plan_s: plan != null ? plan : schritte.reduce((x, r) => x + r.plan_s, 0), schritte });

test("4.3 Score: alles im Ziel bei voller Dauer = 100; Überlänge gibt keinen Bonus", () => {
  assert.equal(AN.wkScore(wk([S("aufwaermen", 600, 600, 100), S("aktiv", 1800, 1800, 100), S("auslaufen", 300, 300, 100)])).score, 100);
  assert.equal(AN.wkScore(wk([S("aufwaermen", 600, 700, 100), S("aktiv", 1800, 2400, 100)])).score, 100, "ist länger als geplant: höchstens 100");
});

test("4.3 Score: nur 77 % der Dauer, alles im Ziel → 77 (Beispiel des Auftrags: 26:21 von 34 min)", () => {
  const w = wk([S("aktiv", 2040, 1581, 100)]);
  assert.equal(AN.wkScore(w).score, 78, "26:21 ÷ 34:00 = 77,5 → 78");
  assert.equal(AN.wkScore(wk([S("aktiv", 1000, 770, 100)])).score, 77);
});

test("4.3 Score: volle Dauer, nichts im Ziel → 0; halb im Ziel → 50", () => {
  assert.equal(AN.wkScore(wk([S("aktiv", 1800, 1800, 0)])).score, 0);
  assert.equal(AN.wkScore(wk([S("aktiv", 1800, 1800, 50)])).score, 50);
});

test("4.3 Der Fall der Prüfung: Workout nach 8 von 50 Intervallminuten beendet, 95 % davon im Ziel → tiefer Score, nicht 95", () => {
  const w = wk([S("aufwaermen", 600, 600, 100), S("intervall", 3000, 480, 95), S("auslaufen", 600, 0 + 0, null)].filter((r) => r.ist_s > 0), 4200);
  const r = AN.wkScore(w);
  assert.equal(r.score, Math.round((100 * (600 + 480 * 0.95)) / 4200), "(600 + 456) ÷ 4200");
  assert.ok(r.score < 30, "nicht 95: " + r.score);
  assert.equal(r.abgebrochen, true);
  assert.equal(AN.wkScore(wk([S("aktiv", 1800, 1800, 90)])).abgebrochen, false);
});

test("4.3 Score: Schritte ohne Zielwert zählen mit ihrer gemachten Zeit, nicht gemachte mit 0", () => {
  assert.equal(AN.wkScore(wk([S("ruhe", 300, 300, null), S("aktiv", 300, 300, 100)])).score, 100);
  assert.equal(AN.wkScore(wk([S("ruhe", 300, 300, null), S("aktiv", 300, 300, 100)], 1200)).score, 50, "Plan 20 min, nur 10 min Schritte");
});

test("4.3 Score: ohne bekannte Plandauer, ohne Schritte oder mit Schritt ohne Plandauer → null (kein Score, nie eine falsche Zahl)", () => {
  assert.equal(AN.wkScore(null), null);
  assert.equal(AN.wkScore({ plan_s: null, schritte: [S("aktiv", 100, 100, 100)] }), null);
  assert.equal(AN.wkScore({ plan_s: 600, schritte: [] }), null);
  assert.equal(AN.wkScore(wk([{ typ: "aktiv", plan_m: 400, ist_s: 300, im_ziel: 100 }], 600)), null, "Schritt nach Distanz");
});

test("4.3 Anzeige: Chip, Explorer und Liste nutzen den Score statt der Intervallzeit im Ziel", () => {
  const fs = require("node:fs");
  const v7 = fs.readFileSync("js/v7-ui.js", "utf8"), ex = fs.readFileSync("js/explorer.js", "utf8"), v56 = fs.readFileSync("js/v56.js", "utf8");
  assert.ok(/wkScore\(a\.wk\)/.test(v7) && !/a\.wk\.im_ziel/.test(v7.replace(/\/\*[\s\S]*?\*\//g, "")));
  assert.ok(/wkScore\(W\)/.test(ex) && !/der Intervallzeit im Zielbereich/.test(ex));
  assert.ok(/wkScore\(a\.wk\)/.test(v56) && !/a\.wk\.im_ziel/.test(v56));
});

/* ---------- 4.4 «protokolliert» gegen alle Einheiten ab 60 Minuten ---------- */
test("4.4 Train your Gut: Anteil protokolliert zählt gegen alle Rad- und Laufeinheiten ab 60 Minuten (nicht «11 von 11»)", () => {
  const AD = require("../js/ausdauer.js");
  const A = new Map([
    ["a1", { id: "a1", sport: "rad", dur: 7200, mv: 7000 }], ["a2", { id: "a2", sport: "rad", dur: 5400 }], ["a3", { id: "a3", sport: "lauf", dur: 4000 }],
    ["a4", { id: "a4", sport: "lauf", dur: 2400 }], ["a5", { id: "a5", sport: "schwimm", dur: 5000 }], ["a6", { id: "a6", sport: "rad", dur: 3600 }]]);
  const logs = [{ id: "e1", date: "2026-12-01", activity_id: "a1", sport: "rad", status: "protokolliert", events: [{ t_min: 30, kh_g: 60 }] },
    { id: "e2", date: "2026-12-02", activity_id: "a3", sport: "lauf", status: "protokolliert", events: [{ t_min: 30, kh_g: 40 }] },
    { id: "e4", date: "2026-12-03", activity_id: "a4", sport: "lauf", status: "protokolliert", events: [{ t_min: 10, kh_g: 20 }] }];
  const g = AD.gut(logs, A, "", null);
  assert.deepEqual([g.nEinh, g.nMit], [4, 2], "a1, a2, a3, a6 sind ≥ 60 Min. (Schwimmen und 40 Min. zählen nicht); mit Eintrag: a1, a3");
  assert.deepEqual([g.n, g.nProto], [3, 3], "Eintragsliste bleibt wie sie war");
  assert.match(AD.zeileGut(g).sub, /2 von 4 Einheiten ab 60 Min\. protokolliert/);
  const r = AD.gut(logs, A, "rad", null);
  assert.deepEqual([r.nEinh, r.nMit], [3, 1], "Sportfilter wirkt auch auf den Nenner");
  const ohne = AD.gut(logs, new Map(), "", null);
  assert.equal(ohne.nEinh, 0);
  assert.match(AD.zeileGut(ohne).sub, /3 von 3 Einheiten protokolliert/, "ohne Aktivitäten: alte Zählung, keine erfundene Zahl");
});

/* ---------- 4.5 kleine Anzeigefehler ---------- */
test("4.5 Bestleistungen: offizielle Zeit aus «Rennen» ersetzt die FIT-Schätzung als offizielle Bestzeit (nach Distanz, schnellste gewinnt)", () => {
  const BL = require("../js/bestleistungen.js");
  const R = (id, km, s, extra) => Object.assign({ id, name: "Rennen " + id, datum: "2026-05-0" + id, sport: "lauf", km, teile: [{}], offiziell: { zeit_s: s } }, extra || {});
  const rennen = [R("1", 42.4, 11000), R("2", 42.2, 10800), R("3", 21.2, 5400), R("4", 10.1, 2700), R("5", 15, 4000), R("6", 42.3, 9000, { sport: "rad" }), R("7", 42.3, 9000, { offiziell: null }), R("8", 42.3, 9500, { teile: [{}, {}] })];
  const o = BL.offiziellMitRennen([{ dist: "10 km", s: 2600, anlass: "von Hand" }], rennen);
  const von = (d) => o.find((x) => x.dist === d);
  assert.equal(von("Marathon").s, 10800, "schnellster Marathon; Rad, ohne offizielle Zeit und Triathlon-Teile zählen nicht");
  assert.equal(von("Halbmarathon").s, 5400);
  assert.equal(von("10 km").s, 2600, "von Hand eingetragene, schnellere Zeit bleibt");
  assert.ok(!o.some((x) => x.s === 4000), "15 km passt zu keiner Distanz");
  const B = { lauf: [{ label: "Marathon", dist: 42195, s: 10700, date: "2026-05-02", name: "Fahrt" }], lauf_12m: [] };
  const z = BL.lauf(B, o);
  assert.equal(z.alle[0].off.s, 10800, "die Zeile Marathon zeigt die offizielle Zeit daneben");
});
test("4.5 Zahlenformat: Komma bei Unterschieden und im Datei-Import, «Zu langsam um» ohne Minus, Schwimmen je 100 m", () => {
  const fs = require("node:fs");
  const FK = require("../js/formkurve.js");
  assert.match(FK.entwicklungAntworten([{ metric: Object.keys(FK.EW_METRIKEN)[0], label: "X", name: "X", unit: "bpm", status: "verbessert", diff: -7.94, n: { P: 4, R: 4 }, urteil: "besser", vorlaeufig: false }]).verbessert[0].replace(/^X: /, "").slice(0, 4), /^[−+]\d/);
  assert.ok(!/[−+]\d+\.\d bpm/.test(JSON.stringify(FK.entwicklungAntworten([{ metric: Object.keys(FK.EW_METRIKEN)[0], label: "X", name: "X", unit: "bpm", status: "verbessert", diff: -7.94, n: { P: 4, R: 4 }, urteil: "besser" }]))), "kein Punkt");
  assert.ok(/\.replace\(\/\\\.\/g, ","\) \+ " km"/.test(fs.readFileSync("js/datei-import.js", "utf8")), "Distanz im Datei-Import mit Komma");
  assert.ok(/res < 0 \? window\.ZEIT\.hms\(-res\)/.test(fs.readFileSync("js/rennstrategie-ui.js", "utf8")));
  const AN = require("../js/analyse.js");
  const mk = (id, date, v) => ({ id, date, sport: "schwimm", wk: { name: "CSS", schritte: [{ typ: "intervall", ist_s: 600, v, hr: 140 }] } });
  const g = AN.gleicheEinheiten([mk("a", "2026-12-01", 1.0), mk("b", "2026-12-10", 1.0)], mk("c", "2026-12-20", 1.0));
  assert.match(g[0].text, /^1:40 \/100 m bei 140 bpm$/, g[0].text);
  const o = AN.gleicheEinheiten([{ id: "a", date: "2026-12-01", sport: "schwimm", wk: { name: "CSS", schritte: [{ typ: "intervall", ist_s: 600, hr: 191 }] } }], mk("c", "2026-12-20", 1.0));
  assert.ok(!/^–/.test(o[0].text) && /191 bpm/.test(o[0].text), "kein «– bei 191 bpm»: " + o[0].text);
});

test("4.5 Hilfe: «Wann ist mein nächster Test?» findet den Testkalender als erste Antwort, nicht «Rechenregeln dieser Seite»", () => {
  const H = require("../js/hilfe.js"), WS = require("../js/wissen.js");
  const idx = H.index(WS);
  for (const f of ["Wann ist mein nächster Test?", "nächster Test", "Wann ist der nächste Stufentest"]) {
    const r = H.suche(f, idx, 5);
    assert.ok(r.length && r[0].id === "naechster-test", `${f}: ${r.map((x) => x.id).join(", ")}`);
  }
});

test("4.5 LT1-Puls: der Wert der Zonengrenze steht gross, die Streuung der Methoden klein dazu", () => {
  const LA = require("../js/laktat.js");
  const s = { metrik: "puls", unit: "bpm", zonen: [{ z: "Z1", von: null, bis: 144 }, { z: "Z2", von: 144, bis: 154 }, { z: "Z3", von: 154, bis: 172 }, { z: "Z4", von: 172, bis: 182 }, { z: "Z5", von: 182, bis: null }] };
  assert.equal(LA.schwelleGrenze("lt1", s), 154);
  assert.equal(LA.schwelleGrenze("lt2", s), 172);
  assert.equal(LA.schwelleText({ lo: 145, hi: 165 }, s), "145–165 bpm", "die Spanne bleibt als Streuung abrufbar");
  assert.equal(LA.schwelleGrenze("lt1", { metrik: "pace", zonen: s.zonen }), null, "Pace: weiter die Spanne");
  assert.equal(LA.schwelleGrenze("lt1", { metrik: "puls", zonen: [] }), null);
  const ui = require("node:fs").readFileSync("js/laktat-ui.js", "utf8");
  assert.ok(/Streuung der Methoden/.test(ui) && /Streuung \$\{sp/.test(ui));
});

test("4.5 Schwimmzonen: Einheit, Garmin-Ziel und Wochenvorschlag nutzen dieselbe Tabelle wie die CSS-Seite (eine Quelle, keine Lücken)", () => {
  const SW = require("../js/schwimmen.js"), V64 = require("../js/v64.js");
  for (const css of [90, 100, 110, 125, 140]) {
    const Z = SW.cssZonen(css);
    assert.deepEqual(SW.tempo("z2", css), [Z[1].bis, Z[1].von], "Z2 der Einheit = Z2 der CSS-Seite");
    assert.deepEqual(SW.tempo("z3", css), [Z[2].bis, Z[2].von]);
    assert.equal(SW.tempo("z1", css)[0], Z[0].bis, "locker beginnt dort, wo Z2 endet");
    assert.equal(SW.tempo("z2", css)[1], SW.tempo("z1", css)[0], "keine Lücke zwischen locker und Grundlage");
    assert.equal(SW.tempo("z3", css)[1], SW.tempo("z2", css)[0], "keine Lücke zwischen Grundlage und zügig");
    assert.equal(SW.tempo("z3", css)[0], css, "zügig beginnt beim CSS-Tempo");
  }
  assert.equal(SW.tempo("z2", 20), null, "ungültiger CSS: kein Tempo erfunden");
  const mm = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`, Z = SW.cssZonen(125);
  assert.equal(V64.ziel("z2", "schwimm", {}, 125), `${mm(Z[1].bis)}–${mm(Z[1].von)}/100 m (Zone 2: 105–115 % der CSS-Zeit)`);
  assert.ok(!/CSS \+ 8/.test(require("node:fs").readFileSync("js/v64.js", "utf8")), "kein zweiter Satz Abstände im Wochenvorschlag");
});

/* ---------- 4.6 CSS-Test: Plausibilität, Rückfrage, Becken-Vorgabe ---------- */
test("4.6 CSS-Test: 400 m müssen mehr als doppelt so lang dauern wie 200 m; der Fall der Prüfung (6:00 und 4:00) wird abgelehnt", () => {
  const FK = require("../js/formkurve.js"), SW = require("../js/schwimmen.js"), L = require("../js/v59-logik.js");
  global.window = global.window || {}; window.FK = FK; window.SW = SW; window.V59L = L;
  require("../js/v55-schwimmen.js");
  const S = window.V55S;
  const bad = S.pruefe(360, 240);
  assert.ok(bad.fehler.length && /doppelt so lang/.test(bad.fehler[0]) && /8:00/.test(bad.fehler[0]), "400 m in 6:00 und 200 m in 4:00: abgelehnt, Text nennt die Grenze 8:00 · " + bad.fehler.join("|"));
  assert.equal(bad.css, null, "kein CSS bei Fehler");
  assert.ok(S.pruefe(480, 240).fehler.length, "genau doppelt: abgelehnt (gleiches Tempo ist kein CSS)");
  assert.ok(S.pruefe(240, 360).fehler.length, "vertauscht: abgelehnt wie bisher");
  const ok = S.pruefe(528, 250);
  assert.deepEqual(ok.fehler, []); assert.equal(ok.css, 139);
  assert.equal(S.pruefe(528, 250, 139).frage, null, "gleich wie zuletzt: keine Rückfrage");
  assert.equal(S.pruefe(528, 250, 130).frage, null, "7 % Abweichung: keine Rückfrage");
  const f = S.pruefe(528, 250, 115);
  assert.match(f.frage, /21 % langsamer als deine letzte CSS \(1:55\)/, f.frage);
  assert.match(f.frage, /noch einmal «Speichern»/);
  assert.match(S.pruefe(528, 250, 160).frage, /schneller/);
  assert.equal(S.pruefe(528, 250, null).frage, null, "ohne frühere CSS gibt es nichts zu vergleichen");
  assert.equal(S.standardBecken(), "25", "ohne Planeinstellung: 25");
  window.SWUI = { becken: () => 50 };
  assert.equal(S.standardBecken(), "50", "Becken aus den Planeinstellungen");
  delete window.SWUI;
  const SB = require("../js/schwimmen-blatt.js");
  assert.equal(SB.eingabeStart("2026-12-21", null, "50").becken, "50");
  assert.equal(SB.eingabeStart("2026-12-21", null).becken, "25");
  const fs = require("node:fs");
  const ui = fs.readFileSync("js/schwimmen-blatt-ui.js", "utf8"), alt = fs.readFileSync("js/v55-schwimmen.js", "utf8");
  assert.ok(/letzteCss\(SD\.edit\)/.test(ui) && /SD\.bestaetigt/.test(ui), "Blatt: Rückfrage vor dem Speichern");
  assert.ok(/BESTAETIGT/.test(alt) && /standardBecken\(\)/.test(alt), "alte Seite: Rückfrage und Becken");
});
