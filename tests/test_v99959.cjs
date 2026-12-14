/* V9.99.59 – Planvergleich wie enduco (planvergleich-blatt-1.0: Kennzahlzeilen, Zeilen je Sportart, zwei Zonenbalken, Zeit/Verlauf/«So wird gerechnet» in Blättern)
   und Wissen mit Einleitung hinter einer Zeile (wissen-blatt-1.0). Die Bausteine rechnen nichts, sie bauen HTML aus fertigen Wochen; das Verhalten im Browser prüft
   tools/durchklick_planvergleich.py. Alle Werte in diesem Test sind erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const PV = require("../js/planvergleich-ui.js");

const VARS = ["--z1", "--z2", "--z3", "--z4", "--z5"], NAMEN = ["Z1", "Z2", "Z3", "Z4", "Z5"];
const woche = (o) => Object.assign({
  soll: { stunden: 6 * 3600 + 30 * 60, quelle: "enduco", n: 5 }, ist: { stunden: 7 * 3600, netto: 7 * 3600 + 60, brutto: 7 * 3600 + 20 * 60, pausen: 19 * 60 },
  diff_s: 30 * 60, diff_pct: 8,
  je: { schwimm: { soll: 3600, ist: 5400, diff_s: 1800, diff_pct: 50 }, rad: { soll: 4 * 3600, ist: 3 * 3600, diff_s: -3600, diff_pct: -25 }, lauf: { soll: 1800, ist: 1800, diff_s: 0, diff_pct: 0 } },
}, o || {});

test("Modul: Version und Export", () => {
  assert.equal(PV.VERSION, "planvergleich-blatt-1.0");
  for (const f of ["hm", "vzHm", "vzProzent", "kz", "kopfZeilen", "sportZeilen", "prozente", "zonenTeile", "legende", "zonenListe", "zeitSub", "zeitZeilen", "verlaufSub"]) assert.equal(typeof PV[f], "function", f);
});

test("Zeit als h:mm, Unterschied mit Vorzeichen und typografischem Minus", () => {
  assert.equal(PV.hm(0), "0:00");
  assert.equal(PV.hm(9 * 3600 + 6 * 60), "9:06");
  assert.equal(PV.hm(-5), "0:00");
  assert.equal(PV.hm(NaN), "0:00");
  assert.equal(PV.hm(59 * 60 + 40), "1:00");
  assert.equal(PV.vzHm(1920), "+0:32");
  assert.equal(PV.vzHm(-4260), "−1:11");
  assert.equal(PV.vzHm(10), "±0:00");
  assert.equal(PV.vzProzent(8), "+8 %");
  assert.equal(PV.vzProzent(-28), "−28 %");
  assert.equal(PV.vzProzent(0), "±0 %");
  assert.equal(PV.vzProzent(null), "");
});

test("Kopfzeilen: Geplant, Absolviert, Unterschied – mit Prozent oder «n. v.»", () => {
  const z = PV.kopfZeilen(woche());
  assert.deepEqual(z.map((x) => x.name), ["Geplant", "Absolviert", "Unterschied"]);
  assert.equal(z[0].sub, "Enduco geplant");
  assert.equal(z[0].gross, "6:30");
  assert.equal(z[1].sub, "Garmin");
  assert.equal(z[1].gross, "7:00");
  assert.equal(z[2].gross, "+0:30");
  assert.equal(z[2].sub, "+8 %");
  const mein = PV.kopfZeilen(woche({ soll: { stunden: 3600, quelle: "mein", n: 2 } }));
  assert.equal(mein[0].sub, "Mein Plan");
  const ohne = PV.kopfZeilen(woche({ diff_pct: null, diff_s: null }));
  assert.equal(ohne[2].gross, "n. v.");
  assert.equal(ohne[2].einheit, "");
  assert.equal(ohne[2].sub, "Abweichung");
  assert.ok(!/NaN|undefined/.test(JSON.stringify([z, mein, ohne])));
});

test("Kennzahlzeilen: kein Knopf, Farbpunkt nur mit Farbe, Text maskiert", () => {
  const h = PV.kz([{ name: "A <b>", sub: "x & y", gross: "1:00", einheit: "h", farbe: "--sp-rad" }, { name: "B", sub: "", gross: "–", einheit: "" }]);
  assert.ok(!/<button/.test(h));
  assert.equal((h.match(/class="ab-punkt"/g) || []).length, 1);
  assert.match(h, /--kzc:var\(--sp-rad\)/);
  assert.match(h, /A &lt;b&gt;/);
  assert.match(h, /x &amp; y/);
  assert.match(h, /<i>h<\/i>/);
  assert.equal((h.match(/<li>/g) || []).length, 2);
});

test("Sportzeilen: drei Sportarten mit geplant, absolviert und Unterschied", () => {
  const farben = { schwimm: "--s", rad: "--r", lauf: "--l" }, namen = { schwimm: "Schwimmen", rad: "Rad", lauf: "Laufen" };
  const z = PV.sportZeilen(woche(), namen, farben);
  assert.deepEqual(z.map((x) => x.name), ["Schwimmen", "Rad", "Laufen"]);
  assert.equal(z[0].gross, "+0:30");
  assert.match(z[0].sub, /geplant 1:00 · absolviert 1:30 · \+50 %/);
  assert.equal(z[1].gross, "−1:00");
  assert.match(z[1].sub, /−25 %/);
  assert.equal(z[2].gross, "±0:00");
  assert.deepEqual(z.map((x) => x.farbe), ["--s", "--r", "--l"]);
  const nur = PV.sportZeilen(woche({ je: { schwimm: { soll: 0, ist: 1800, diff_s: null, diff_pct: null }, rad: { soll: 0, ist: 0, diff_s: null, diff_pct: null }, lauf: { soll: 600, ist: 0, diff_s: -600, diff_pct: -100 } } }), namen, farben);
  assert.equal(nur[0].gross, "–");
  assert.match(nur[0].sub, /nicht geplant/);
  assert.equal(nur[1].gross, "–");
  assert.ok(!/nicht geplant/.test(nur[1].sub));
});

test("Zonen: Anteile summieren auf 100, ohne Zeit gibt es keine Teile", () => {
  const p = PV.prozente([600, 1200, 1200, 0, 0]);
  assert.deepEqual(p, [20, 40, 40, 0, 0]);
  assert.equal(PV.prozente([0, 0, 0, 0, 0]), null);
  assert.equal(PV.prozente(null), null);
  const t = PV.zonenTeile([600, 1200, 1200, 0, 0], VARS, NAMEN);
  assert.equal(t.length, 5);
  assert.deepEqual(t[1], { pct: 40, farbe: "--z2", name: "Z2" });
  assert.deepEqual(PV.zonenTeile([0, 0, 0, 0, 0], VARS, NAMEN), []);
  const l = PV.legende(VARS, NAMEN);
  assert.equal((l.match(/class="v7-dot"/g) || []).length, 5);
  assert.match(l, /var\(--z3\)/);
});

test("Zonenliste: je Zone geplant und absolviert mit Zeit, leere Seite ohne «NaN»", () => {
  const h = PV.zonenListe([600, 1200, 1200, 0, 0], [0, 1800, 0, 0, 0], VARS, NAMEN);
  assert.equal((h.match(/class="pv-zr"/g) || []).length, 5);
  assert.match(h, /20 %/);
  assert.match(h, /100 %/);
  assert.match(h, /0:10/);
  const leer = PV.zonenListe([0, 0, 0, 0, 0], [0, 0, 0, 0, 0], VARS, NAMEN);
  assert.ok(!/NaN|undefined|null/.test(leer));
  assert.equal((leer.match(/–/g) || []).length, 10);
});

test("Zeit und Verlauf: Zusatztexte", () => {
  const w = woche();
  assert.equal(PV.zeitSub(w), "Netto 7:01 · Brutto 7:20 · Pausen 0:19");
  assert.deepEqual(PV.zeitZeilen(w).map((x) => x.name), ["Netto", "Brutto", "Pausen"]);
  assert.match(PV.verlaufSub({ n: 3, soll_s: 3600 * 27, ist_s: 3600 * 23 }), /Stunden in 3 abgeschlossenen Wochen: geplant 27:00, absolviert 23:00/);
  assert.match(PV.verlaufSub({ n: 1, soll_s: 3600, ist_s: 3600 }), /1 abgeschlossenen Woche:/);
  assert.match(PV.verlaufSub({ n: 0 }), /Noch keine abgeschlossene Woche/);
  assert.match(PV.verlaufSub(null), /Noch keine abgeschlossene Woche/);
});

test("Seite: Planvergleich nutzt die Bausteine, behält Mein-Plan-Text, Leerfall und Rechenmodul", () => {
  const u = R("js/v7-ui.js");
  assert.match(u, /window\.PVUI/);
  assert.match(u, /PV\.kz\(PV\.kopfZeilen\(w\)\)/);
  assert.match(u, /PV\.sportZeilen\(/);
  assert.match(u, /B\.zonenbalken\(/);
  for (const k of ["zonen", "zeit", "verlauf", "methode"]) assert.match(u, new RegExp(`data-pvb="${k}"`));
  assert.match(u, /Kein Prozent:/);
  assert.match(u, /Enduco zur Referenz:/);
  assert.match(u, /Noch kein Enduco-Plan erfasst/);
  assert.match(u, /data-pvn=/);
  assert.match(u, /data-pvz=|data-pvz"/);
  assert.match(u, /data-pvw=/);
  assert.ok(!/function balkenPaar/.test(u));
  assert.ok(!/class="v7-methode"/.test(u), "«So wird gerechnet» ist ein Blatt, kein aufklappbarer Block mehr");
});

test("Wissen: Einleitung hinter einer Zeile mit ›, Rückfall ohne Blatt", () => {
  const u = R("js/v64-ui.js");
  assert.match(u, /id="ws-ueber"/);
  assert.match(u, /Über dieses Wissen/);
  assert.match(u, /V59\(\)\.blatt\("wissen-ueber"/);
  assert.match(u, /<p class="ws-intro">\$\{intro\}<\/p>/);
  assert.match(u, /seiler2010/);
});

test("Einbindung: Skript in index.html vor v7-ui.js, in sw.js, Cache-Name V9.99.59", () => {
  const h = R("index.html"), i = h.indexOf('<script src="js/planvergleich-ui.js">'), j = h.indexOf('<script src="js/v7-ui.js">');
  assert.ok(i > 0 && j > i);
  const sw = R("sw.js");
  assert.match(sw, /"js\/planvergleich-ui\.js"/);
  assert.match(sw, /const CACHE = "notebook-v999(?:59-planvergleich|60-einheit-planen|61-technik|62-trainingsdaten|63-plan|64-abschluss|65-karte-bedienung|66-checkin|67-zahlen|68-monitoring|69-planer-reiter|70-analyse|71-karte-skitour-text|72-effizienz|73-wissen-links|74-karte-zaehlung)-2026-12-1[34]"/);
});

test("CSS: nur Variablen, keine Farbwerte; Kennzahlzeile als zwei Zeilen", () => {
  const css = R("css/v6.css"), blk = css.slice(css.indexOf("/* V9.99.59 planvergleich-blatt-1.0"));
  assert.ok(blk.length > 300);
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(blk));
  assert.ok(!/rgba\(/.test(blk));
  assert.ok(!/[;{]\s*inset:/.test(blk));
  assert.ok(!/color-mix/.test(blk));
  assert.match(blk, /\.pv-kz \{[^}]*grid-template-areas/);
  assert.match(css, /\.v7-k-zahlen b \{/);
  assert.match(css, /\.v7-paar b \{[^}]*white-space: nowrap/);
});

test("Doku: CHANGELOG, Punkt in offen-nach-v55, dateien.md nennen planvergleich-blatt-1.0", () => {
  assert.match(R("CHANGELOG.md"), /## V9\.99\.59 .*planvergleich-blatt-1\.0/);
  assert.match(R("docs/offen-nach-v55.md"), /planvergleich-blatt-1\.0/);
  assert.match(R("docs/anleitung/dateien.md"), /planvergleich-ui\.js/);
  assert.match(R("CLAUDE.md"), /durchklick_planvergleich\.py/);
});
