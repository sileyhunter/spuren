/* V9.94.0 (Silas 8.12.2026, «du kannst weiterfahren»):
   planer-blatt-2.0 – «Mehr» zieht das Blatt am Handy ganz auf; steht die Route, verschwindet die Anleitungszeile und «… folgen» liegt im ⋯-Menü (Bedienung: tools/durchklick_planer.py).
   mtb-selbst-1.0 – ein Stück Abfahrt über Pfade (höchstens etwa 300 m) gilt als selbst gefahren, wenn eine eigene Mountainbike-Spur mindestens 80 % davon in Abfahrtsrichtung abdeckt. Alle Spuren hier sind erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const RT = require("../js/route.js");
const RSP = require("../js/route-spuren.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} ${a} ≉ ${b} (±${tol})`);

const FORST = { highway: "track", tracktype: "grade2", surface: "gravel" };
const PFAD = (extra) => Object.assign({ highway: "path", surface: "ground" }, extra || {});
const LON0 = 8.5, LAT0 = 47.0, KX = 111320 * Math.cos((LAT0 * Math.PI) / 180), KY = 110540;
const ll = (x, y) => [LON0 + x / KX, LAT0 + y / KY];                       // Meter → [lon, lat]
/** Route aus Punkten [x, y] (Meter) mit Abschnitten [{ bis (Index des letzten Punkts), g (Steigung), tags }]. */
function route(xy, abschnitte) {
  const coords = [], edges = []; let ele = 1500, i0 = 0, k = 0;
  coords.push([...ll(...xy[0]), ele]);
  for (const a of abschnitte) {
    for (k = i0 + 1; k <= a.bis; k++) { ele += a.g * Math.hypot(xy[k][0] - xy[k - 1][0], xy[k][1] - xy[k - 1][1]); coords.push([...ll(...xy[k]), ele]); }
    edges.push({ i0, i1: a.bis, tags: a.tags || FORST, nodeTags: {} }); i0 = a.bis;
  }
  return RT.buildRoute([{ coords, edges, props: { creator: "SYNTHETISCH" } }], [coords[0], coords[coords.length - 1]], { sport: "mtb", engine: "mtb" });
}
/** Punkte alle 20 m entlang eines Streckenzugs aus Ecken. */
function dicht(ecken) {
  const out = [ecken[0]];
  for (let i = 1; i < ecken.length; i++) {
    const [ax, ay] = ecken[i - 1], [bx, by] = ecken[i], n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 20));
    for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]);
  }
  return out;
}
const GERADE = dicht([[0, 0], [1200, 0]]);                                  // 1,2 km nach Osten
const abwaerts = (tags) => route(GERADE, [{ bis: GERADE.length - 1, g: -0.1, tags: tags || PFAD() }]);
const fahrt = (xy, extra) => Object.assign({ id: "s1", sport: "rad", typ: "Mountainbike", date: "2025-06-14", name: "Probefahrt", coords: xy.map((p) => ll(...p)) }, extra || {});
const bilanz = (r, acts) => RSP.abfahrtBilanz(r, RT.mtbAnstiege(r).abfahrt, acts);
const versatz = (xy, m) => xy.map(([x, y]) => [x, y + m]);

test("Version und Grenzwerte: 30 m daneben, 80 % der Abfahrt", () => {
  assert.equal(RT.VERSIONS.mtbselbst, "mtb-selbst-1.0"); assert.equal(RSP.SELBST.VERSION, "mtb-selbst-1.0");
  assert.deepEqual([RSP.SELBST.abstand, RSP.SELBST.anteil], [30, 0.8]);
});

test("Abfahrten über Pfade in Stücken bis etwa 300 m: kurzer Unterbruch überbrückt, langer trennt, nichts geht verloren", () => {
  const xy = dicht([[0, 0], [1000, 0]]), i = (m) => Math.round(m / 20);
  const kurz = RT.mtbAnstiege(route(xy, [{ bis: i(400), g: -0.1, tags: PFAD() }, { bis: i(460), g: -0.05, tags: FORST }, { bis: i(1000), g: -0.1, tags: PFAD({ "mtb:scale": "2" }) }])).abfahrt;
  const summe = (S, k) => S.reduce((a, s) => a + s[k], 0);
  assert.equal(kurz.stellen.length, 1, "eine Abfahrt"); const T = kurz.stellen[0].teile; assert.equal(T.length, 4, "in vier Stücken"); near(T[0].d0, 0, 3); near(T[3].d1, 1000, 3);
  near(summe(T, "pfad_m"), 940, 5); near(summe(T, "belegt_m"), 540, 5); near(summe(T, "ohne_beleg_m"), 400, 5); near(kurz.stellen[0].pfad_m, 940, 5);
  assert.ok(T.every((s) => s.d1 - s.d0 <= 300 * 1.1));
  const lang = RT.mtbAnstiege(route(xy, [{ bis: i(300), g: -0.1, tags: PFAD() }, { bis: i(600), g: -0.05, tags: FORST }, { bis: i(1000), g: -0.1, tags: PFAD() }])).abfahrt;
  assert.equal(lang.stellen.length, 2, "zwei Abfahrten"); assert.deepEqual(lang.stellen.map((s) => s.teile.length), [1, 2]); near(lang.stellen[1].d0, 600, 3);
});

test("Eigene Mountainbike-Fahrt in Abfahrtsrichtung (12 m daneben): selbst gefahren, mit Datum", () => {
  const B = bilanz(abwaerts(), [fahrt(versatz(GERADE, 12))]);
  near(B.selbst_m, 1200, 30); assert.equal(B.nicht_m, 0); assert.equal(B.zuletzt, "2025-06-14");
});

test("Nur bergauf gefahren, zu weit daneben, Rennrad-, Wander- oder Rollenfahrt: zählt nicht", () => {
  const r = abwaerts();
  for (const [was, akt] of [["bergauf", fahrt([...GERADE].reverse())], ["45 m daneben", fahrt(versatz(GERADE, 45))], ["Rennrad", fahrt(GERADE, { typ: "Rennradfahren" })],
    ["Wanderung", fahrt(GERADE, { sport: "wandern", typ: "Wandern" })], ["Rolle", fahrt(GERADE, { typ: "Mountainbike indoor" })]]) {
    const B = bilanz(r, [akt]);
    assert.equal(B.selbst_m, 0, was); near(B.ohne_beleg_m, 1200, 30, was);
  }
});

test("Teile zählen als Teile (80 % je Stück); quer über den Weg zählt nicht", () => {
  const r = abwaerts();
  const H = bilanz(r, [fahrt(dicht([[0, 0], [600, 0]]))]);
  near(H.selbst_m, 600, 30, "erste Hälfte gefahren"); near(H.nicht_m, 600, 30);
  near(bilanz(r, [fahrt(dicht([[0, 0], [1030, 0]]))]).selbst_m, 900, 30, "vom letzten Stück nur 43 %");
  near(bilanz(r, [fahrt(dicht([[0, 0], [1170, 0]]))]).selbst_m, 1200, 30, "letztes Stück zu 90 %");
  assert.equal(bilanz(r, [fahrt(dicht([[600, -200], [600, 200]]))]).selbst_m, 0, "Kreuzung");
  const kurz = route(dicht([[0, 0], [60, 0]]), [{ bis: 3, g: -0.1, tags: PFAD() }]);
  assert.equal(bilanz(kurz, [fahrt(dicht([[30, -100], [30, 100]]))]).selbst_m, 0, "Kreuzung bei kurzem Stück");
});

test("Auch wenige Spurpunkte (vereinfachte Spur) werden erkannt", () => {
  near(bilanz(abwaerts(), [fahrt([[0, 3], [700, -4], [1200, 2]])]).selbst_m, 1200, 30);
});

test("Enge Kehren: dieselbe Spur bergab ja, bergauf nein (auch wenn die Nachbarschlaufe nur 20 m weg liegt)", () => {
  const ecken = [[0, 0], [160, 0], [160, -20], [0, -20], [0, -40], [160, -40], [160, -60], [0, -60], [0, -80], [160, -80]];
  const xy = dicht(ecken), r = route(xy, [{ bis: xy.length - 1, g: -0.12, tags: PFAD() }]);
  const L = RT.mtbAnstiege(r).abfahrt.pfad_m;
  near(bilanz(r, [fahrt(xy)]).selbst_m, L, 1, "bergab");
  assert.equal(bilanz(r, [fahrt([...xy].reverse())]).selbst_m, 0, "bergauf");
  // auch mit GPS-Versatz bis 12 m und enger oder weiter liegenden Schlaufen darf eine Bergauf-Fahrt nie als Abfahrt zählen
  for (const [bein, ab] of [[60, 15], [160, 12], [160, 25], [300, 15], [500, 20]]) {
    const e = []; for (let k = 0; k < 6; k++) e.push([k % 2 ? bein : 0, -k * ab], [k % 2 ? 0 : bein, -k * ab]);
    const q = dicht(e), rq = route(q, [{ bis: q.length - 1, g: -0.12, tags: PFAD() }]), Lq = RT.mtbAnstiege(rq).abfahrt.pfad_m;
    for (const off of [0, 8, 12]) {
      const v = (P) => P.map(([x, y]) => [x + off / 2, y + off]);
      assert.equal(bilanz(rq, [fahrt(v([...q].reverse()))]).selbst_m, 0, `bergauf ${bein}/${ab}/${off}`);
      if (off <= 8) assert.ok(bilanz(rq, [fahrt(v(q))]).selbst_m >= 0.8 * Lq, `bergab ${bein}/${ab}/${off}`);
    }
  }
});

test("Zwei Abfahrten, nur eine gefahren; die jüngste passende Fahrt gibt das Datum", () => {
  const xy = dicht([[0, 0], [2000, 0]]), i = (m) => Math.round(m / 20);
  const r = route(xy, [{ bis: i(500), g: -0.1, tags: PFAD({ "mtb:scale": "4" }) }, { bis: i(1500), g: -0.02, tags: FORST }, { bis: i(2000), g: -0.1, tags: PFAD({ "mtb:scale": "1" }) }]);
  const B = bilanz(r, [fahrt(dicht([[0, 0], [500, 0]]), { id: "alt", date: "2024-05-01" }), fahrt(dicht([[0, 0], [520, 0]]), { id: "neu", date: "2025-09-03" })]);
  near(B.selbst_m, 500, 30); near(B.nicht_m, 500, 30); near(B.belegt_m, 500, 30); assert.equal(B.zu_schwer_m, 0); near(B.selbst_schwer_m, 500, 30, "über S3 auf eigener Spur wird gemeldet");
  assert.equal(B.zuletzt, "2025-09-03");
});

test("Ohne eigene Spuren bleibt alles wie bisher: nichts selbst gefahren, OSM-Aufteilung vollständig", () => {
  const B = bilanz(abwaerts(PFAD({ "mtb:scale": "2" })), []);
  assert.equal(B.selbst_m, 0); near(B.belegt_m, 1200, 30); assert.equal(B.zuletzt, "");
});

test("Verdrahtung: Hinweis und Abfahrtskarten zeigen «selbst gefahren», nichts wird gesendet", () => {
  const ui = R("js/routen-ui.js");
  assert.match(ui, /selbst gefahren \$\{km\(B\.selbst_m\)\} km/);
  assert.match(ui, /<span>Gefahren<\/span>/);
  assert.match(ui, /ob du dort geschoben hast, sagt sie nicht/);
  assert.doesNotMatch(R("js/route-spuren.js"), /fetch\(|XMLHttpRequest|sendBeacon/);
});

test("planer-blatt-2.0: «Mehr» zieht das Blatt ganz auf und stellt es zurück; Anleitungszeile weg, sobald die Route den Wegen folgt", () => {
  const ui = R("js/routen-ui.js"), html = R("index.html");
  assert.match(ui, /vorMehr = ST\.sheet === "min" \? "half" : ST\.sheet; setSheet\("full"\)/);
  assert.match(ui, /else if \(zurueck\) \{ vorMehr = null; setSheet\(zurueck\); \}/);
  assert.match(ui, /if \(an\) vorMehr = null;/, "kein alter Merker, wenn das Blatt schon ganz offen war");
  assert.match(ui, /const weg = !!route && ST\.vias\.length >= 2 && !ST\.manual/);
  assert.match(ui, /id="rp-magnet-m"/);
  assert.match(ui, /ST\.sheet === "full"\) setSheet\("half"\); map\.easeTo/, "Wegpunkt antippen zeigt die Karte");
  assert.match(html, /\.rp-line\[hidden\] \{ display: none; \}/);
});

test("Beginnt die Route am höchsten Punkt, wird der Start nicht als Umkehrpunkt angeboten", () => {
  assert.equal(RT.hoechsterPunkt(abwaerts()).am_start, true);
  const xy = dicht([[0, 0], [1000, 0]]), H = RT.hoechsterPunkt(route(xy, [{ bis: 25, g: 0.08 }, { bis: xy.length - 1, g: -0.08 }]));
  assert.equal(H.am_start, false);
  assert.match(R("js/routen-ui.js"), /H\.am_ende \|\| H\.am_start \|\| H\.ab < 30/);
});
