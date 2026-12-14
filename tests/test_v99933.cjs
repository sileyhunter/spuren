/* V9.99.33 laktat-blatt-1.0 – Blätter «Laktat und Schwellen»: Rechenlogik (js/laktat.js), Einbindung (index.html, sw.js, Analyse-Karte), CSS-Regeln.
   Alle Werte sind erfunden. Die Darstellung selbst prüft tools/durchklick_laktat_blatt.py (Chrome gegen die Demo). */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const FK = require("../js/formkurve.js");
const AB = require("../js/analyse-bausteine.js");
const LA = require("../js/laktat.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const HEUTE = "2026-12-11";
/* Erfundenes Profil: Rad nach Leistung, Laufen nach Pace (Sekunden je km, langsam → schnell). */
const ZONEN = [{ id: "p1", name: "Erfundene Zonen", status: "aktiv", gueltig_ab: "2026-11-01", freigabe: { datum: "2026-11-01" }, skalen: [
  { disziplin: "rad", metrik: "leistung", unit: "W", umfang: [100, 400], zonen: [{ z: "Z1", von: null, bis: 171 }, { z: "Z2", von: 171, bis: 231 }, { z: "Z3", von: 231, bis: 262 }, { z: "Z4", von: 262, bis: 301 }, { z: "Z5", von: 301, bis: null }] },
  { disziplin: "lauf", metrik: "pace", unit: "s/km", umfang: [390, 200], zonen: [{ z: "Z1", von: null, bis: 341 }, { z: "Z2", von: 341, bis: 301 }, { z: "Z3", von: 301, bis: 277 }, { z: "Z4", von: 277, bis: 241 }, { z: "Z5", von: 241, bis: null }] },
] }];
const D = { zonen: ZONEN };

test("Version", () => { assert.equal(LA.VERSION, "laktat-blatt-1.0"); });

test("Sportart: nur Rad und Laufen, alles andere fällt auf Rad", () => {
  assert.deepEqual(LA.SPORTEN.map((s) => s[0]), ["rad", "lauf"]);
  assert.equal(LA.sport("lauf"), "lauf");
  for (const x of ["rad", "", "schwimm", undefined, null]) assert.equal(LA.sport(x), "rad");
  assert.equal(LA.einheit("rad"), "W");
  assert.equal(LA.einheit("lauf"), "km/h");
});

test("Formate: Pace wie FK.pace, Komma, Datum ohne führende Nullen", () => {
  for (const s of [180, 245.4, 299.6, 359.5, 419]) assert.equal(LA.pace(s), FK.pace(s), String(s));
  assert.equal(LA.pace(0), "–");
  assert.equal(LA.pace(null), "–");
  assert.equal(LA.zahl(1.25, 1), "1,3");
  assert.equal(LA.zahl(7, 0), "7");
  assert.equal(LA.zahl(NaN), "–");
  assert.equal(LA.datum("2026-04-09"), "9.4.2026");
  assert.equal(LA.datumKurz("2026-12-09"), "9.12.");
  assert.equal(LA.datum(null), "–");
});

test("Wert und Bereich: Rad in W, Laufen als Pace (langsam zuerst)", () => {
  assert.deepEqual(LA.wert(223.4, "rad"), { text: "223", einheit: "W" });
  assert.deepEqual(LA.wert(12, "lauf"), { text: "5:00", einheit: "/km" });
  assert.deepEqual(LA.wert(null, "rad"), { text: "–", einheit: "" });
  assert.equal(LA.bereich(231, 238.7, "rad"), "231–239 W");
  assert.equal(LA.bereich(260, 260.2, "rad"), "260 W");
  assert.equal(LA.bereich(12, 14, "lauf"), "5:00–4:17 /km");
  assert.equal(LA.bereich(null, null, "rad"), "");
});

test("Achsenwert einer Stufe: Labor = Soll, sonst Median aus der FIT-Datei", () => {
  assert.equal(LA.xMeas({ protokoll: "labor-3min-40" }, { x: 200, x_fit: 205 }), 200);
  assert.equal(LA.xMeas({ protokoll: "rad-stufen-120-20-5" }, { x: 200, x_fit: 205 }), 205);
  assert.equal(LA.xMeas({ protokoll: null }, { x: 200, x_fit: null }), 200);
  assert.equal(LA.protName("lauf-stufen"), "Lauf draussen");
  assert.equal(LA.protName(null), "Stufentest");
});

const L = { tests: [
  { id: "t-lab", sport: "rad", datum: "2024-08-15", protokoll: "labor-3min-40", datenstatus: "bestätigt", punkte: [{ nr: 1, x: 150, la: 1.1 }, { nr: 2, x: 200, la: 1.4 }] },
  { id: "t-a", sport: "rad", datum: "2025-12-04", protokoll: "rad-stufen-120-20-5", datenstatus: "bestätigt", punkte: [{ nr: 2, x: 200, x_fit: 204, la: 1.3, hf: 140 }, { nr: 1, x: 160, x_fit: 161, la: 1.0, hf: 125 }, { nr: 3, x: 240, x_fit: 238, la: null }] },
  { id: "t-b", sport: "rad", datum: "2026-04-29", protokoll: "rad-stufen-120-20-5", datenstatus: "bestätigt", punkte: [{ nr: 1, x: 160, x_fit: 160, la: 0.9, hf: 120 }] },
  { id: "t-l", sport: "lauf", datum: "2026-12-09", protokoll: "lauf-stufen", datenstatus: "bestätigt", punkte: [{ nr: 1, x: 11, la: 1.2, hf: 150 }] },
], singles: [
  { id: "s2", sport: "rad", datum: "2026-12-10", t_s: 3600, x: 220, la: 1.6 },
  { id: "s1", sport: "rad", datum: "2026-11-02", t_s: 600, x: 215, la: 1.5 },
  { id: "s3", sport: "lauf", datum: "2026-12-06", x: 12.8, la: 1.1 },
  { id: "s4", sport: "rad", datum: "2026-12-12", x: 210, la: null },
] };

test("Tests und Einzelmessungen: je Sportart, älteste zuerst, ohne Laktatwert fällt weg", () => {
  assert.deepEqual(LA.tests(L, "rad").map((t) => t.id), ["t-lab", "t-a", "t-b"]);
  assert.deepEqual(LA.tests(L, "lauf").map((t) => t.id), ["t-l"]);
  assert.deepEqual(LA.einzel(L, "rad").map((s) => s.id), ["s1", "s2"]);
  assert.deepEqual(LA.einzel(L, "lauf").map((s) => s.id), ["s3"]);
  assert.deepEqual(LA.tests(null, "rad"), []);
});

test("Standard-Auswahl: die letzten zwei Stufentests ohne Labor; sonst der letzte Test; ungültige Auswahl fällt zurück", () => {
  const rad = LA.tests(L, "rad");
  assert.deepEqual(LA.standard(rad), ["t-a", "t-b"]);
  assert.deepEqual(LA.standard(LA.tests(L, "lauf")), ["t-l"]);
  assert.deepEqual(LA.standard([rad[0]]), ["t-lab"], "nur Labor: der letzte Test");
  assert.deepEqual(LA.auswahl(rad, ["t-lab", "weg"]), ["t-lab"]);
  assert.deepEqual(LA.auswahl(rad, ["weg"]), ["t-a", "t-b"]);
  assert.deepEqual(LA.auswahl(rad, null), ["t-a", "t-b"]);
});

test("Punkte eines Tests: nur mit Laktat, nach der Achse sortiert, mit Verweis", () => {
  const p = LA.punkte(L.tests[1]);
  assert.deepEqual(p.map((x) => x.nr), [1, 2]);
  assert.deepEqual(p.map((x) => x.x), [161, 204]);
  assert.deepEqual(p[0].ref, { k: "stufe", t: "t-a", nr: 1 });
});

test("Bänder: LT2 bekommt eine Mindestbreite, ohne Wert kein Band", () => {
  const b = LA.baender({ lt1: { lo: 230, hi: 238, status: "vorläufig" }, lt2: { lo: 270, hi: 270, status: "vorläufig" } }, "rad");
  assert.equal(b.length, 2);
  assert.deepEqual(b.map((x) => x.which), ["lt1", "lt2"]);
  assert.equal(b[1].hi, 271);
  const l = LA.baender({ lt1: { lo: 12, hi: 13 }, lt2: { lo: 14.5, hi: 14.5 } }, "lauf");
  assert.ok(Math.abs(l[1].hi - 14.55) < 1e-9);
  assert.deepEqual(LA.baender({ lt1: { lo: null }, lt2: { lo: null } }, "rad"), []);
  assert.deepEqual(LA.baender(null, "rad"), []);
});

test("Referenz für die Bänder: neuester gezeigter Test mit dem Protokoll des ersten", () => {
  const rad = LA.tests(L, "rad");
  assert.equal(LA.referenz(rad, ["t-a", "t-b"]).id, "t-b");
  assert.equal(LA.referenz(rad, ["t-lab", "t-a"]).id, "t-lab", "verschiedene Protokolle: das des ersten");
  assert.equal(LA.referenz(rad, []), null);
});

test("LT1/LT2 sind die Zonengrenzen des gültigen Profils (Z2 bis, Z3 bis) – dieselbe Regel wie die Analyse-Karte", () => {
  const r = LA.kennzahlen(FK, D, HEUTE, "rad");
  assert.deepEqual([r.lt1.text, r.lt1.einheit, r.lt2.text, r.lt2.einheit], ["231", "W", "262", "W"]);
  const l = LA.kennzahlen(FK, D, HEUTE, "lauf");
  assert.deepEqual([l.lt1.text, l.lt1.einheit, l.lt2.text, l.lt2.einheit], ["5:01", "/km", "4:37", "/km"]);
  assert.equal(l.lt1.wert, 301);
  assert.equal(r.profil.name, "Erfundene Zonen");
  assert.equal(LA.kennzahlen(FK, { zonen: [] }, HEUTE, "rad"), null, "ohne Profil nichts erfinden");
  assert.equal(LA.kennzahlen(FK, { zonen: [{ id: "x", gueltig_ab: "2026-11-01", freigabe: { datum: "2026-11-01" }, skalen: [] }] }, HEUTE, "rad"), null, "Profil ohne passende Skala");
});

test("Zonenzeilen: Zahl und Vorwort getrennt, Pace von langsam nach schnell", () => {
  const rad = LA.zonenZeilen(ZONEN[0].skalen[0]);
  assert.equal(rad.length, 5);
  assert.deepEqual([rad[0].vor, rad[0].wert, rad[0].einheit], ["bis", "171", "W"]);
  assert.deepEqual([rad[1].vor, rad[1].wert], ["", "171–231"]);
  assert.deepEqual([rad[4].vor, rad[4].wert], ["ab", "301"]);
  const lauf = LA.zonenZeilen(ZONEN[0].skalen[1]);
  assert.deepEqual([lauf[0].vor, lauf[0].wert, lauf[0].einheit], ["langsamer als", "5:41", "/km"]);
  assert.equal(lauf[1].wert, "5:41–5:01");
  assert.deepEqual([lauf[4].vor, lauf[4].wert], ["schneller als", "4:01"]);
  assert.equal(lauf[4].bereich, "schneller als 4:01");
  assert.equal(LA.zonenZeilen({ metrik: "puls", unit: "bpm", zonen: [] }).length, 0);
});

test("Metriken je Sportart: Rad Puls/Leistung, Laufen Puls/Pace", () => {
  assert.deepEqual(LA.metriken("rad").map((m) => m[0]), ["puls", "leistung"]);
  assert.deepEqual(LA.metriken("lauf").map((m) => m[0]), ["puls", "pace"]);
});

test("Schwellentext in der Einheit der Skala: Pace schnell/langsam, Rad ein Wert oder Bereich, ohne Wert «nicht bestimmbar»", () => {
  const rad = ZONEN[0].skalen[0], lauf = ZONEN[0].skalen[1];
  assert.equal(LA.schwelleText({ lo: 231, hi: 238.4 }, rad), "231–238 W");
  assert.equal(LA.schwelleText({ lo: 262, hi: 262 }, rad), "262 W");
  assert.equal(LA.schwelleText({ lo: 262.4, hi: 288 }, lauf), "4:48–4:22 /km", "langsamer Wert zuerst, wie die Zonen");
  assert.equal(LA.schwelleText({ lo: null }, rad), "nicht bestimmbar");
  assert.equal(LA.schwelleText(null, rad), "nicht bestimmbar");
  const v = LA.vergleich({ aktuell: { lt1: { lo: 1 }, lt2: { lo: 2 } }, vorher: { lt1: { lo: 0 } } });
  assert.deepEqual(v.map((x) => x.which), ["lt1", "lt2"]);
  assert.equal(v[1].vorher, null);
});

test("Kurve: Anteile 0…1, Achsen mit schönen Werten, Bänder begrenzt, Lauf-Achse als Pace", () => {
  const K = LA.kurve({ sport: "rad", reihen: [{ id: "a", idx: 1, punkte: [{ x: 115, la: 1, ref: 1 }, { x: 310, la: 5.5, ref: 2 }] }],
    einzel: [{ x: 200, la: 1.4, ref: 3 }], baender: [{ which: "lt1", lo: 231, hi: 238 }, { which: "lt2", lo: 262, hi: 263 }] });
  assert.equal(K.xmin, 100);
  assert.equal(K.xmax, 350);
  assert.equal(K.ymax, 6);
  assert.deepEqual(K.xt.map((t) => t.text), ["100", "150", "200", "250", "300", "350"]);
  assert.deepEqual(K.yt.map((t) => t.text), ["0", "1", "2", "3", "4", "5", "6"]);
  for (const p of K.reihen[0].punkte.concat(K.einzel)) { assert.ok(p.fx >= 0 && p.fx <= 1 && p.fy >= 0 && p.fy <= 1); }
  assert.equal(K.reihen[0].idx, 1);
  assert.ok(Math.abs(K.reihen[0].punkte[0].fx - 0.06) < 1e-9);
  assert.ok(K.baender[0].f0 < K.baender[0].f1 && K.baender[0].f1 < K.baender[1].f0);
  const lauf = LA.kurve({ sport: "lauf", reihen: [{ id: "a", punkte: [{ x: 10.4, la: 1, ref: null }, { x: 16.5, la: 8.9, ref: null }] }], einzel: [], baender: [] });
  assert.deepEqual(lauf.xt.map((t) => t.text), ["6:00", "5:00", "4:17", "3:45", "3:20"], "Achse in Pace, nach rechts schneller");
  assert.ok(lauf.xt.length <= 7, "nicht zu viele Striche");
  assert.equal(LA.kurve({ sport: "rad", reihen: [], einzel: [], baender: [] }), null);
  const flach = LA.kurve({ sport: "rad", reihen: [{ id: "a", punkte: [{ x: 200, la: 1, ref: null }] }], einzel: [], baender: [] });
  assert.ok(flach.xmax > flach.xmin, "ein einzelner Punkt gibt keine leere Achse");
  const hoch = LA.kurve({ sport: "lauf", reihen: [{ id: "a", punkte: [{ x: 12, la: 11.2, ref: null }] }], einzel: [], baender: [] });
  assert.equal(hoch.ymax, 12);
  assert.equal(hoch.yt[1].text, "2");
});

test("Messung: Einzelwert und Stufe über den Verweis, Unbekanntes ergibt null", () => {
  const e = LA.messung(L, { k: "einzel", id: "s2" });
  assert.equal(e.la, 1.6); assert.equal(e.sport, "rad"); assert.equal(e.x, 220);
  const s = LA.messung(L, { k: "stufe", t: "t-a", nr: 2 });
  assert.equal(s.la, 1.3); assert.equal(s.x, 204); assert.equal(s.hf, 140); assert.equal(s.datum, "2025-12-04");
  assert.equal(LA.messung(L, { k: "einzel", id: "weg" }), null);
  assert.equal(LA.messung(L, { k: "stufe", t: "t-a", nr: 9 }), null);
  assert.equal(LA.messung(L, { k: "stufe", t: "weg", nr: 1 }), null);
  assert.equal(LA.messung(L, null), null);
  assert.equal(LA.letzte(L, "rad").id, "s2");
  assert.equal(LA.letzte(L, "schwimm"), null);
});

test("Schwellen eines Tests und Töne", () => {
  assert.equal(LA.schwellen({ schwellen: { tests: [{ test: "t-a", lt1: {} }] } }, "t-a").test, "t-a");
  assert.equal(LA.schwellen({ schwellen: { tests: [] } }, "t-a"), null);
  assert.equal(LA.schwellen({}, "t-a"), null);
  assert.equal(LA.urteilTon("steigt"), "warn");
  assert.equal(LA.urteilTon("gleich"), "good");
  assert.equal(LA.urteilTon("nicht vergleichbar"), "muted");
  assert.equal(LA.statusTon("bestätigt"), "good");
  assert.equal(LA.statusTon("vorläufig"), "warn");
  assert.equal(LA.statusTon("vorschau"), "warn");
  assert.equal(LA.statusTon("nicht bestimmbar"), "bad");
  assert.equal(LA.statusTon("x"), "muted");
});

test("Bausteine liefern, was das Blatt braucht (kz mit Farbe, zeilen mit Chip, chip-Ton)", () => {
  assert.match(AB.kz([{ name: "LT1", sub: "x", gross: "231", einheit: "W", farbe: "--lt1", attr: 'data-la-lt="lt1"' }]), /data-la-lt="lt1"/);
  assert.match(AB.zeilen([{ titel: "Tests", rechts: "3", attr: 'data-la="tests"' }]), /data-la="tests"/);
  assert.match(AB.chip("vorläufig", LA.statusTon("vorläufig")), /ab-chip-warn/);
});

test("index.html lädt die zwei Dateien nach den Bausteinen und dem Intensitäts-Blatt", () => {
  const h = R("index.html");
  const pos = (f) => h.indexOf(`<script src="js/${f}"></script>`);
  const a = pos("analyse-bausteine.js"), i = pos("intensitaet-ui.js"), l = pos("laktat.js"), u = pos("laktat-ui.js");
  assert.ok(a > 0 && i > a && l > i && u > l, "analyse-bausteine < intensitaet-ui < laktat < laktat-ui");
  assert.equal((h.match(/<script src="js\/laktat\.js"><\/script>/g) || []).length, 1, "nur einmal eingebunden");
});

test("sw.js: Dateien im Offline-Paket, neuer Cache-Name", () => {
  const s = R("sw.js");
  for (const f of ["js/laktat.js", "js/laktat-ui.js"]) assert.ok(s.includes(`"${f}"`), f);
  assert.match(s, /const CACHE = "notebook-v99(?:933-laktat|934-zyklus-mind|935-umbruch|936-erholung|937-phasenblatt|938-entwicklung|939-planunter|940-umfang|941-heute-enduco|942-reaktionen-ausdauer)-2026-12-11"|const CACHE = "notebook-v99943-analyse-grafik-2026-12-12"|const CACHE = "notebook-v99944-profil-liste-2026-12-12"|const CACHE = "notebook-v99945-profil-blaetter-2026-12-12"|const CACHE = "notebook-v99946-rennen-schritte-2026-12-12"|const CACHE = "notebook-v99947-optionen-heute-2026-12-12"|const CACHE = "notebook-v99948-historie-2026-12-12"|const CACHE = "notebook-v99949-rennen-schwimmen-2026-12-12"|const CACHE = "notebook-v99950-laktat-karte-2026-12-12"|const CACHE = "notebook-v99951-bestleistungen-2026-12-12"|const CACHE = "notebook-v99952-schrift-enduco-2026-12-13"|const CACHE = "notebook-v99953-koerper-2026-12-13"|const CACHE = "notebook-v99954-tagebuch-2026-12-13"|const CACHE = "notebook-v99955-karte-einfach-2026-12-13"|const CACHE = "notebook-v99956-plan-qualitaet-2026-12-13"|const CACHE = "notebook-v99957-status-blatt-2026-12-13"|const CACHE = "notebook-v99958-kalender-karten-2026-12-13"|const CACHE = "notebook-v99959-planvergleich-2026-12-13"|const CACHE = "notebook-v99960-einheit-planen-2026-12-13"|const CACHE = "notebook-v99961-technik-2026-12-14"|const CACHE = "notebook-v99962-trainingsdaten-2026-12-14"|const CACHE = "notebook-v999(?:63-plan|64-abschluss|65-karte-bedienung|66-checkin|67-zahlen|68-monitoring|69-planer-reiter|70-analyse|71-karte-skitour-text|72-effizienz|73-wissen-links|74-karte-zaehlung)-2026-12-14"/);
});

test("Die Karte «Laktat und Schwellen» öffnet das Blatt; «Alle Details» führt in die alte Seite mit gleicher Sportart", () => {
  const u = R("js/v7-ui.js");
  assert.match(u, /b\.dataset\.ziel === "laktat" && window\.LAUI/);
  assert.match(u, /LAUI\.blatt\(\{ sport: FS, detail:/);
  assert.match(u, /geh\("laktat"\)/);
  assert.match(u, /#lz-head \[data-sp=/);
  assert.ok(u.indexOf('b.dataset.ziel === "laktat"') < u.indexOf('b.dataset.ziel === "umfang"'), "vor der allgemeinen Verzweigung");
  const ui = R("js/laktat-ui.js");
  for (const id of ["laktat", "laktat-zonen", "laktat-profil", "laktat-vergleich", "laktat-tests", "laktat-test", "laktat-einzel", "laktat-messung", "laktat-angaben", "laktat-info"]) assert.ok(ui.includes(`"${id}"`), id);
  assert.match(ui, /Alle Details ansehen/);
  assert.match(ui, /Prüftabelle, Zonen-Vorschlag und Freigabe/);
  assert.match(ui, /Alle Angaben und Quelle/);
  assert.match(ui, /In dieser Einheit/);
});

test("Blatt: kein Chart.js, keine langen Fliesstexte auf der Hauptansicht, Zahlen aus der Logik", () => {
  const ui = R("js/laktat-ui.js");
  assert.ok(!/C\.chart\(|new Chart\(/.test(ui), "eigenes SVG statt Chart.js");
  assert.ok(!/class="hint"/.test(ui), "kein p.hint (V59.kurz würde es einklappen)");
  assert.ok(!/<select/.test(ui), "keine Auswahlfelder (Schalter und Chips)");
  assert.match(ui, /Einordnung und Grundlage/);
  assert.match(ui, /LA\(\)\.kennzahlen\(FK\(\), D, heute\(\), sp\)/);
  assert.match(ui, /role="button"/, "Punkte sind per Tastatur erreichbar");
});

test("CSS: Klassen vorhanden, nur Variablen, weder inset noch color-mix", () => {
  const c = R("css/v6.css");
  const b = c.slice(c.indexOf("/* V9.99.33 laktat-blatt-1.0"));
  assert.ok(b.length > 500, "Abschnitt vorhanden");
  for (const k of [".la-svg", ".la-band", ".la-line", ".la-dot", ".la-raute", ".la-hit", ".la-tchip", ".la-zk", ".la-gross", ".la-paare", ".la-dl", ".la-flags"]) assert.ok(b.includes(k), k);
  const ohne = b.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(!/\binset\s*:/.test(ohne), "kein inset");
  assert.ok(!/color-mix/.test(ohne), "kein color-mix");
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(ohne), "keine festen Farben");
  assert.ok(!/rgba?\(/.test(ohne), "keine festen Farben (rgb)");
});

test("Dateien enthalten keine Passwörter (grobe Prüfung)", () => {
  for (const f of ["js/laktat.js", "js/laktat-ui.js", "tests/test_v99933.cjs", "tools/durchklick_laktat_blatt.py"]) {
    const t = R(f);
    assert.ok(!/SPUREN_PW\s*=\s*['"]/.test(t) && !/\b[A-Za-z0-9]{4}-[A-Za-z0-9]{4}-[A-Za-z0-9]{4}-[A-Za-z0-9]{4}\b/.test(t), f);
  }
});
