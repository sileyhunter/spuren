// Abnahmetests V9.72.0 (Silas am 6.12.2026 nach dem zweiten Video: «die Zwischenpunkte machen keinen Sinn», «es soll eigentlich immer den Strassen folgen,
// ausser in den Bergen, wo es keine Wege hat»): abstecher-weg-1.0 (kein Abstecher zum Zwischenpunkt), kein-weg-1.0 (gerade Linie nur, wo der Server kein Wegnetz kennt),
// teilen-4.0 (keine Ringe auf der Karte, kurzer Hinweis). Alle Werte sind erfunden. Aufruf: node --test tests/test_v9720.cjs
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const RT = require("../js/route.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const UI = R("js/routen-ui.js");
const FX = JSON.parse(R("tests/fixtures/brouter_dreieich_wandern.json"));
const ganz = () => RT.parseBRouter(JSON.parse(JSON.stringify(FX.antworten[0])));
const kopie = (c) => c.map((x) => x.slice());

/** Die Strecke bei Index m teilen und den Zwischenpunkt auf einen Abstecher von s Punkten (je ≈ 60 m) neben die Strecke legen. */
function mitAbstecher(leg, m, s) {
  const C = leg.coords, M = C[m], spur = [];
  for (let i = 1; i <= s; i++) spur.push([M[0] + 0.0008 * i, M[1] + 0.0003 * i, (M[2] || 0) + i]);
  const hin = C.slice(0, m + 1).concat(spur), rueck = spur.slice().reverse().concat([M]).map((x) => x.slice()).concat(C.slice(m + 1));
  const kanten = (n, t) => [{ i0: 0, i1: n - 1, tags: t, nodeTags: {}, dist: 1000 }];
  return { la: { coords: kopie(hin), edges: kanten(hin.length, { highway: "primary" }), props: { creator: "x", trackLength: 1000, ascend: 1, time: 1 } },
    lb: { coords: kopie(rueck), edges: kanten(rueck.length, { highway: "primary" }), props: { creator: "x", trackLength: 1000, ascend: 1, time: 1 } } };
}

test("abstecher-weg-1.0: ein Zwischenpunkt neben der Strecke ergibt keinen Abstecher – die Route läuft am Abzweig vorbei", () => {
  const leg = ganz(), { la, lb } = mitAbstecher(leg, 28, 3);
  const v = RT.legVerbinden(la, lb, { lon: la.coords[la.coords.length - 1][0], lat: la.coords[la.coords.length - 1][1], art: "luft" });
  assert.ok(v, "zusammengesetzt");
  assert.equal(v.coords.length, leg.coords.length, "genau die Punkte der geraden Strecke, ohne Hin und Zurück");
  v.coords.forEach((c, i) => { assert.ok(Math.abs(c[0] - leg.coords[i][0]) < 1e-9 && Math.abs(c[1] - leg.coords[i][1]) < 1e-9, "Punkt " + i); });
  assert.equal(v.geteilt.length, 1); assert.equal(v.geteilt[0].abseits, true, "der Punkt liegt nicht mehr auf der Route");
  assert.ok(v.edges.every((e) => e.i0 >= 0 && e.i1 < v.coords.length && e.i1 >= e.i0), "Kanten bleiben im Bereich");
  assert.ok(v.edges.length >= 1 && v.edges.every((e) => !e.ohne_meldung || e.ohne_meldung), "Kanten da");
});

test("abstecher-weg-1.0: liegt der Zwischenpunkt auf der Strecke, bleibt alles wie vorher (kein Kürzen)", () => {
  const leg = ganz(), m = 28;
  const la = { coords: kopie(leg.coords.slice(0, m + 1)), edges: [{ i0: 0, i1: m, tags: {}, nodeTags: {}, dist: 1 }], props: { creator: "x" } };
  const lb = { coords: kopie(leg.coords.slice(m)), edges: [{ i0: 0, i1: leg.coords.length - 1 - m, tags: {}, nodeTags: {}, dist: 1 }], props: { creator: "x" } };
  assert.equal(RT.abstecherKuerzen(la, lb), null);
  const v = RT.legVerbinden(la, lb, { lon: la.coords[m][0], lat: la.coords[m][1], art: "luft" });
  assert.equal(v.coords.length, leg.coords.length); assert.equal(v.geteilt[0].abseits, false);
});

test("abstecher-weg-1.0: ein kurzer Schnörkel (unter 20 m) wird nicht als Abstecher gewertet", () => {
  const leg = ganz(), M = leg.coords[20];
  const la = { coords: kopie(leg.coords.slice(0, 21)).concat([[M[0] + 0.00005, M[1], M[2]]]), edges: [{ i0: 0, i1: 21, tags: {}, nodeTags: {}, dist: 1 }], props: {} };
  const lb = { coords: [[M[0] + 0.00005, M[1], M[2]], kopie(leg.coords)[20]].concat(kopie(leg.coords.slice(21))), edges: [{ i0: 0, i1: leg.coords.length - 20, tags: {}, nodeTags: {}, dist: 1 }], props: {} };
  assert.equal(RT.abstecherKuerzen(la, lb), null);
});

test("abstecher-weg-1.0: Kanten werden mitgekürzt (Herkunft der Wegstücke bleibt, Längen neu)", () => {
  const leg = ganz(), { la, lb } = mitAbstecher(leg, 28, 4);
  la.edges = [{ i0: 0, i1: 28, tags: { highway: "a" }, nodeTags: {}, dist: 800 }, { i0: 28, i1: la.coords.length - 1, tags: { highway: "stich" }, nodeTags: {}, dist: 500 }];
  lb.edges = [{ i0: 0, i1: 4, tags: { highway: "stich" }, nodeTags: {}, dist: 500 }, { i0: 4, i1: lb.coords.length - 1, tags: { highway: "b" }, nodeTags: {}, dist: 700 }];
  const v = RT.legVerbinden(la, lb, { lon: 0, lat: 0, art: "luft" });
  assert.equal(v.coords.length, leg.coords.length);
  assert.ok(!v.edges.some((e) => e.tags && e.tags.highway === "stich"), "die Kanten des Abstechers sind weg");
  assert.ok(v.edges.some((e) => e.tags && e.tags.highway === "a") && v.edges.some((e) => e.tags && e.tags.highway === "b"));
  for (let i = 1; i < v.edges.length; i++) assert.ok(v.edges[i].i0 >= v.edges[i - 1].i0, "Reihenfolge");
});

test("kein-weg-1.0: RT.keinWegFehler erkennt «kein Wegnetz hier», nicht «zu lang» oder «Dienst gestört»", () => {
  const f = (kind, detail, message) => ({ kind, detail, message });
  assert.equal(RT.keinWegFehler(f("dienst", "HTTP 500: from-position not mapped in existing datafile")), true);
  assert.equal(RT.keinWegFehler(f("dienst", "HTTP 500: no track found")), true);
  assert.equal(RT.keinWegFehler(f("dienst", "HTTP 500: target island detected for section 0")), true);
  assert.equal(RT.keinWegFehler(f("dienst", "HTTP 500: operation killed by timeout")), false);
  assert.equal(RT.keinWegFehler(f("timeout", "")), false); assert.equal(RT.keinWegFehler(f("netz", "")), false);
  assert.equal(RT.keinWegFehler(f("veraltet", "position not mapped")), false); assert.equal(RT.keinWegFehler(null), false);
  assert.equal(RT.zuLangFehler(f("dienst", "HTTP 500: no track found")), false, "bleibt getrennt");
});

test("kein-weg-1.0 (Seite): nur die Hauptberechnung bekommt die Ersatzlinie, nur für «kein Wegnetz», sie ist gekennzeichnet", () => {
  assert.match(UI, /if \(opt && opt\.ersatz && my === job && RT\.keinWegFehler\(e\)\)/);
  assert.match(UI, /l\.ersatz = true; legs\[i\] = l; hand\[i\] = true;/);
  assert.match(UI, /legs: await legsFor\(ep, e, vias, \{ hand, fort, teilung, ersatz: true \}\)/, "Varianten Rad");
  assert.match(UI, /legsFor\(ep, RT\.engineFor\(ST\.sport, ST\.opts\), vias, \{ ersatz: true, hand/, "übrige Sportarten");
  assert.doesNotMatch(UI, /legsFor\(ep, eng, vias, \{ alt: k, ersatz/, "Alternativen bekommen keine Ersatzlinie");
  assert.match(UI, /kein Weg gefunden, gerade Linie \(nicht geprüft\)/);
  assert.match(UI, /const legs = Array\.from\(\{ length: vias\.length - 1 \}, \(\) => null\), errs = \[\], hand = \(\(opt && opt\.hand\) \|\| \[\]\)\.slice\(\)/, "eigene Kopie von hand");
  assert.match(R("js/route.js"), /if \(leg\.ersatz\) legInfo\[legInfo\.length - 1\]\.ersatz = true;/);
});

test("teilen-4.0 (Seite): keine Ringe auf der Karte, kurzer Hinweis, «Neu» schaltet «Strassen folgen» wieder ein", () => {
  assert.doesNotMatch(UI, /rp-pin teil/);
  assert.match(UI, /<p class="rp-teil">Lange Strecke in Teilen gerechnet\.<\/p>/);
  assert.doesNotMatch(UI, /Eine andere Strecke: selbst ein Zwischenziel setzen/);
  assert.match(UI, /\$\("rp-new"\)\.onclick = \(\) => \{ ST\.manual = PS\.istNurHand\(consent\(\)\); renderMagnet\(\);/);
  assert.equal(RT.VERSIONS.teilen, "teilen-4.0");
});

test("Version und Doku: V9.72.0 in CHANGELOG, offene Punkte, Cache-Name; keine echten Werte", () => {
  assert.match(R("CHANGELOG.md"), /## V9\.72\.0 · 06\.12\.2026 · Zwischenpunkte ohne Abstecher/);
  assert.match(R("CHANGELOG.md"), /abstecher-weg-1\.0/); assert.match(R("CHANGELOG.md"), /kein-weg-1\.0/);
  assert.match(R("docs/offen-nach-v55.md"), /\n272\./);
  assert.match(R("sw.js"), /const CACHE = "notebook-v9[0-9]{3,4}-[a-z-]+-2026-12-(?:0[6789]|1[01234])"/);
  assert.match(R("CLAUDE.md"), /tests\/test_v9720\.cjs/);
  assert.doesNotMatch(R("tests/test_v9720.cjs"), /SPUREN_PW\s*=\s*\S+/);
});
