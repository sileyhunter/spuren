/* V9.26.4 jagd-ausland-1.0 (Silas 28.11.2026, im Ausland): «Bei der Karten-Funktion kann ich die Jagdposten nur auswählen, wenn ich in der Schweiz bin;
   es wäre gut, dort eine Karte anzuwählen und die Jagdposten einblenden zu können.»
   Ursachen: (1) Beim Einschalten der Jagdposten sprang die Karte zur Gruppe der Posten (Schweiz), wenn im Ausschnitt keiner lag. (2) Die Vorlage «Jagd» (und
   Wandern/Rad/Skitour) setzte immer die Schweizer Landeskarte und Schweizer Ebenen. (3) Der Schalter «Jagdposten» lag versteckt unter «Weitere Ebenen».
   Rein (js/karte-ebenen.js) plus Verdrahtung in index.html; die Bedienung prüft tools/durchklick_karte.py. Alles erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const KE = require("../js/karte-ebenen.js");
const ROOT = path.join(__dirname, "..");
const lies = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");

const PRAG = [14.42, 50.08], BERN = [7.45, 46.95];
const CH_POSTEN = [{ lon: 8.29, lat: 46.87 }, { lon: 8.31, lat: 46.86 }, { lon: 8.27, lat: 46.88 }];
const BILD_CZ = { west: 14.0, east: 14.9, south: 49.8, north: 50.4 };

test("Kennung und Schweizer Rahmen", () => {
  assert.equal(KE.JAGD_AUSLAND, "jagd-ausland-1.0");
  for (const [n, p] of Object.entries({ Chur: [9.53, 46.85], Bern: BERN, Genf: [6.14, 46.2], Basel: [7.59, 47.56], Lugano: [8.95, 46.0], Zürich: [8.54, 47.37] })) assert.ok(KE.inSchweiz(p[0], p[1]), n);
  for (const [n, p] of Object.entries({ Prag: PRAG, Wien: [16.37, 48.21], Lyon: [4.83, 45.76], Mailand: [9.19, 45.46], Berlin: [13.4, 52.52] })) assert.ok(!KE.inSchweiz(p[0], p[1]), n);
  assert.equal(KE.inSchweiz(NaN, 47), false); assert.equal(KE.inSchweiz(undefined, 47), false);
});

test("Schweizer Ebenen sind als «nur Schweiz» erkannt, Waymarked Trails nicht", () => {
  for (const k of ["wander", "velo", "mtb", "skitouren", "hang30", "wrz", "jbg", "wsg_gr", "schneeschuh", "wanderland"]) assert.ok(KE.istNurCH(k), k);
  for (const k of ["wmt_wander", "wmt_rad", "wmt_mtb"]) assert.ok(!KE.istNurCH(k), k);
  // alle Schweizer Ebenen der Vorlagen sind erfasst
  for (const v of KE.VORLAGEN) for (const k of v.ebenen) assert.ok(KE.istNurCH(k), v.id + " " + k);
});

test("Region des Standes: ausdrücklich, sonst nach Grundkarte", () => {
  assert.equal(KE.regionVonStand({ grund: "farbe" }), "ch");
  assert.equal(KE.regionVonStand({ grund: "ot" }), "ausland");
  assert.equal(KE.regionVonStand({ grund: "farbe", region: "ausland" }), "ausland", "Karte schaut nach Tschechien, Grundkarte noch Schweiz");
  assert.equal(KE.regionVonStand({ grund: "ot", region: "ch" }), "ch");
  assert.equal(KE.regionVonStand(null), "ch");
});

test("Vorlage Jagd in der Schweiz: unverändert (Landeskarte, Jagdposten, Wildruhezonen, Jagdbanngebiete)", () => {
  const p = KE.vorlagePlan("jagd", { grund: "nacht", ebenen: [], jagd: false, spuren: "heat", region: "ch" });
  assert.equal(p.grund, "farbe"); assert.deepEqual(p.an, ["wrz", "jbg"]); assert.equal(p.jagd, true); assert.equal(p.spuren, "off"); assert.equal(p.region, "ch");
  assert.match(p.info, /Landeskarte/);
});

test("Vorlage Jagd im Ausland: Auslandskarte, Jagdposten, keine Schweizer Schutzgebiete", () => {
  const ist = { grund: "nacht", ebenen: ["wrz", "jbg"], jagd: false, spuren: "heat", region: "ausland", mapy: false };
  const p = KE.vorlagePlan("jagd", ist);
  assert.equal(p.grund, "ot", "ohne Mapy-Schlüssel OpenTopoMap");
  assert.deepEqual(p.an, []); assert.deepEqual(p.aus, ["wrz", "jbg"], "Schweizer Ebenen gehen aus");
  assert.equal(p.jagd, true); assert.equal(p.region, "ausland"); assert.match(p.info, /Auslandskarte.*Jagdposten/);
  assert.equal(KE.vorlagePlan("jagd", { ...ist, mapy: true }).grund, "mapy_out", "mit Schlüssel Mapy Outdoor");
  assert.equal(KE.vorlagePlan("jagd", { ...ist, grund: "bmat" }).grund, "bmat", "eine schon gewählte Auslandskarte bleibt");
  assert.equal(KE.vorlagePlan("jagd", { ...ist, grund: "mapy_out", mapy: false }).grund, "ot", "Mapy ohne Schlüssel gibt es nicht");
  assert.equal(KE.vorlagePlan("jagd", { ...ist, grund: "mapy_win", mapy: true }).grund, "mapy_win");
});

test("Region aus der Grundkarte: Auslandskarte gewählt, Vorlage bleibt im Ausland (auch ohne `region`)", () => {
  const p = KE.vorlagePlan("jagd", { grund: "igntopo", ebenen: [], jagd: false, spuren: "off" });
  assert.equal(p.grund, "igntopo"); assert.equal(p.region, "ausland"); assert.deepEqual(p.an, []);
});

test("Vorlagen Wandern, Rad, Skitour im Ausland", () => {
  const ist = { grund: "ot", ebenen: ["wander", "velo", "hang30"], jagd: false, spuren: "off", region: "ausland" };
  const w = KE.vorlagePlan("wandern", ist);
  assert.equal(w.grund, "ot"); assert.deepEqual(w.an, ["wmt_wander"]); assert.deepEqual(w.aus.sort(), ["hang30", "velo", "wander"]); assert.equal(w.spuren, "heat");
  const r = KE.vorlagePlan("rad", ist);
  assert.deepEqual(r.an, ["wmt_rad", "wmt_mtb"]); assert.deepEqual(r.aus.sort(), ["hang30", "velo", "wander"]); assert.equal(r.spuren, "off");
  const s = KE.vorlagePlan("skitour", { ...ist, grund: "ot", mapy: true });
  assert.equal(s.grund, "mapy_win", "Skitour nimmt die Winterkarte, auch wenn eine andere Auslandskarte gewählt war");
  assert.deepEqual(s.an, []);
  assert.equal(KE.vorlagePlan("skitour", { ...ist, mapy: false }).grund, "ot");
  assert.equal(KE.vorlagePlan("x", ist), null);
});

test("vorlageErkannt im Ausland: Kachel leuchtet bei der Auslands-Kombination, in der Schweiz wie bisher", () => {
  assert.equal(KE.vorlageErkannt({ grund: "ot", ebenen: [], jagd: true, spuren: "off", region: "ausland" }), "jagd");
  assert.equal(KE.vorlageErkannt({ grund: "ot", ebenen: [], jagd: false, spuren: "off", region: "ausland" }), null);
  assert.equal(KE.vorlageErkannt({ grund: "bmat", ebenen: ["wmt_wander"], jagd: false, spuren: "heat", region: "ausland" }), "wandern");
  assert.equal(KE.vorlageErkannt({ grund: "ot", ebenen: ["wmt_mtb", "wmt_rad"], jagd: false, spuren: "off", region: "ausland" }), "rad");
  assert.equal(KE.vorlageErkannt({ grund: "ot", ebenen: [], jagd: false, spuren: "heat", region: "ausland" }), "skitour");
  assert.equal(KE.vorlageErkannt({ grund: "mapy_win", ebenen: [], jagd: false, spuren: "heat", region: "ausland", mapy: true }), "skitour");
  assert.equal(KE.vorlageErkannt({ grund: "farbe", ebenen: ["wrz", "jbg"], jagd: true, spuren: "off", region: "ch" }), "jagd");
  assert.equal(KE.vorlageErkannt({ grund: "farbe", ebenen: ["wrz", "jbg"], jagd: true, spuren: "off" }), "jagd");
});

test("Abstand in km", () => {
  const chur = [9.53, 46.85], zuerich = [8.54, 47.37];
  const d = KE.abstandKm(chur, zuerich);
  assert.ok(d > 85 && d < 105, String(d));
  assert.equal(KE.abstandKm(PRAG, PRAG), 0);
  assert.ok(KE.abstandKm(PRAG, BERN) > 550 && KE.abstandKm(PRAG, BERN) < 700);
});

test("Punkte einblenden: keine gespeichert", () => {
  assert.deepEqual(KE.punktSprung([], BILD_CZ, PRAG), { art: "keine", anzahl: 0, ziel: null });
  assert.equal(KE.punktSprung(null, BILD_CZ, PRAG).art, "keine");
});

test("Punkte einblenden: ein Posten im Bild – nichts tun", () => {
  const r = KE.punktSprung(CH_POSTEN.concat([{ lon: 14.4, lat: 50.1 }]), BILD_CZ, PRAG);
  assert.equal(r.art, "im-bild"); assert.equal(r.ziel, null); assert.equal(r.anzahl, 4);
});

test("Punkte einblenden: Karte in Tschechien, Posten nur in der Schweiz – Karte bleibt stehen, Hinweis mit Abstand", () => {
  const r = KE.punktSprung(CH_POSTEN, BILD_CZ, PRAG);
  assert.equal(r.art, "hinweis", "kein Sprung in die Schweiz");
  assert.ok(r.km > 500 && r.km < 750, String(r.km));
  assert.ok(r.ziel[0][0] > 8 && r.ziel[1][0] < 8.5, "«Hinspringen» führt zu den Jagdposten");
});

test("Punkte einblenden: Karte in Tschechien, Posten dort, aber ausserhalb des Ausschnitts – nächste Gruppe, nicht die grösste", () => {
  const cz = [{ lon: 16.6, lat: 49.2 }, { lon: 16.62, lat: 49.21 }];       // Brünn-Gegend
  const r = KE.punktSprung(CH_POSTEN.concat(CH_POSTEN, cz), BILD_CZ, PRAG);
  assert.equal(r.art, "hinweis");
  assert.ok(r.km > 100 && r.km < 250, String(r.km));
  assert.ok(r.ziel[0][0] > 16 && r.ziel[1][0] < 17, "nächste Gruppe ist die in Tschechien: " + JSON.stringify(r.ziel));
});

test("Punkte einblenden: Karte in der Schweiz – springt wie bisher zur grössten Gruppe, ohne Ausreisser", () => {
  const ausreisser = { lon: 14.4, lat: 50.1 };
  const bild = { west: 9.5, east: 9.6, south: 47.2, north: 47.3 };
  const r = KE.punktSprung(CH_POSTEN.concat([ausreisser]), bild, [9.55, 47.25]);
  assert.equal(r.art, "springen");
  assert.ok(r.ziel[0][0] >= 8.27 && r.ziel[1][0] <= 8.31 && r.ziel[1][1] <= 46.9, JSON.stringify(r.ziel));
});

test("Punkte einblenden: ohne Kartenmitte wie bisher springen", () => {
  assert.equal(KE.punktSprung(CH_POSTEN, BILD_CZ, null).art, "springen");
});

test("Verdrahtung in index.html: Jagdposten oben im Ebenen-Blatt, Region, Hinweis, Vorlage", () => {
  const h = lies("index.html");
  assert.equal((h.match(/data-pt="jagd"/g) || []).length, 1, "ein Schalter «Jagdposten» im Ebenen-Blatt");
  const mehr = h.slice(h.indexOf('<details class="lay-mehr"'), h.indexOf("</details>", h.indexOf('<details class="lay-mehr"')));
  assert.ok(!/data-pt="jagd"/.test(mehr), "nicht mehr unter «Weitere Ebenen»");
  assert.match(h, /id="lay-punkte"[^>]*>[\s\S]*?data-pt="jagd"/, "Jagdposten stehen in der Reihe «Ebenen» (ab V9.44.0 als Kachel)");
  assert.match(h, /Wild &amp; Jagd \(Schweiz\)/, "Schweizer Ebenen sind als solche beschriftet");
  assert.match(h, /KE\.punktSprung\(/, "Springen entscheidet die geprüfte Logik");
  assert.match(h, /function regionJetzt\(\)/);
  assert.match(h, /region: regionJetzt\(\), mapy: !!MAPY_KEY/, "die Vorlagen kennen Region und Mapy-Schlüssel");
  assert.match(h, /plan\.info/, "Vorlagentext kommt aus dem Plan (Schweiz oder Ausland)");
  assert.ok(!/KE\.vorlage\(id\)\.info/.test(h), "kein fester Schweizer Vorlagentext mehr");
  assert.match(h, /regionZeigen\(regionJetzt\(\)\)/, "Blatt zeigt beim Öffnen die Karten der Region, in die die Karte schaut");
  const alt = h.slice(h.indexOf("function focusPoints"), h.indexOf("async function ovSchalten"));
  assert.ok(!/fitBounds\(bb/.test(alt), "kein unbedingtes Springen mehr");
});

test("Demo und Zwischenspeicher sind nachgeführt", () => {
  assert.ok(lies("demo.html").includes('id="lay-punkte"'), "demo.html neu erzeugt (python3 -I tools/make_demo.py)");
  assert.match(lies("sw.js"), /const CACHE = "notebook-[a-z0-9-]+";/);
});
