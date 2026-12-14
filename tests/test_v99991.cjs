/* V9.99.91 – Topo-Karten ausserhalb Europas (topo-welt-1.0): CyclOSM (weltweit), USGS Topo (USA), GSI Japan (Japan). Ohne Schlüssel, ohne Konto.
   Alle Orte sind erfunden bzw. runde Koordinaten. Das Verhalten im Browser prüft tools/durchklick_karte.py. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const KE = require("../js/karte-ebenen.js");

const IDS = ["cyclosm", "usgs", "gsijp"];

test("Liste: genau drei Weltkarten, alle unter «Ausland», ohne Schlüssel, Kachel-Adressen mit {z}/{x}/{y} über https", () => {
  assert.equal(KE.WELT_VERSION, "topo-welt-1.0");
  assert.deepEqual(KE.weltIds(), IDS);
  for (const m of KE.WELT) {
    assert.equal(m.region, "ausland", m.id);
    assert.ok(m.tiles.length >= 1, m.id);
    for (const t of m.tiles) {
      assert.match(t, /^https:\/\//, m.id);
      assert.match(t, /\{z\}/, m.id);
      assert.match(t, /\{x\}/, m.id);
      assert.match(t, /\{y\}/, m.id);
      assert.doesNotMatch(t, /key=|apikey|token|[?&]k=/i, "kein Schlüssel in der Adresse: " + m.id);
    }
    assert.ok(m.max >= 16 && m.max <= 20, "Höchstzoom " + m.id);
    assert.ok(m.attr && m.attr.length > 20, "Quellenangabe " + m.id);
  }
  assert.equal(KE.WELT.find((m) => m.id === "cyclosm").tiles.length, 3, "CyclOSM verteilt auf drei Server a/b/c");
  assert.match(KE.WELT.find((m) => m.id === "usgs").tiles[0], /\/tile\/\{z\}\/\{y\}\/\{x\}$/, "ArcGIS-Reihenfolge z/y/x");
  assert.match(KE.WELT.find((m) => m.id === "gsijp").tiles[0], /\/xyz\/std\/\{z\}\/\{x\}\/\{y\}\.png$/);
});

test("Zuordnung: istWelt, grund(id) und grundIdsAlle kennen die drei Karten; die alten Listen bleiben unverändert", () => {
  for (const id of IDS) {
    assert.ok(KE.istWelt(id), id);
    assert.equal(KE.grund(id).id, id);
    assert.ok(KE.grundIdsAlle().includes(id), "in grundIdsAlle: " + id);
    assert.ok(!KE.grundIds().includes(id), "nicht bei den festen Grundkarten: " + id);
  }
  assert.equal(KE.istWelt("ot"), false);
  assert.equal(new Set(KE.grundIdsAlle()).size, KE.grundIdsAlle().length, "keine doppelte Kennung");
  assert.deepEqual(KE.grundIds().slice(0, 5).sort(), ["farbe", "grau", "luft", "nacht", "winter"], "die fünf Schweizer Grundkarten");
});

test("Stil: je eine Rasterquelle mit Quellenangabe und eine anfangs unsichtbare Schicht", () => {
  const q = KE.weltQuellen();
  const l = KE.weltLayer();
  assert.deepEqual(Object.keys(q), IDS);
  assert.deepEqual(l.map((x) => x.id), IDS);
  for (const m of KE.WELT) {
    assert.equal(q[m.id].type, "raster");
    assert.equal(q[m.id].tileSize, 256);
    assert.equal(q[m.id].maxzoom, m.max);
    assert.deepEqual(q[m.id].tiles, m.tiles);
    assert.notEqual(q[m.id].tiles, m.tiles, "Kopie, nicht dieselbe Liste");
    assert.equal(l.find((x) => x.id === m.id).source, m.id);
  }
  for (const x of l) assert.equal(x.layout.visibility, "none", "anfangs unsichtbar: " + x.id);
  for (const id of Object.keys(KE.rasterQuellen ? KE.rasterQuellen() : {})) assert.ok(!IDS.includes(id) || false, "Welt-Quellen kommen nicht doppelt über rasterQuellen: " + id);
});

test("Abdeckung: CyclOSM überall; USGS nur USA (Alaska, Hawaii eingeschlossen), GSI nur Japan; sonst ein klarer Satz", () => {
  assert.equal(KE.abdeckung("cyclosm", 9.5, 46.8), null, "weltweit: Schweiz");
  assert.equal(KE.abdeckung("cyclosm", 100.5, 13.7), null, "weltweit: Thailand");
  assert.equal(KE.abdeckung("cyclosm", -70, -33), null, "weltweit: Südamerika");
  assert.equal(KE.abdeckung("usgs", -105, 40), null, "Colorado");
  assert.equal(KE.abdeckung("usgs", -150, 64), null, "Alaska");
  assert.equal(KE.abdeckung("usgs", -157.9, 21.3), null, "Hawaii");
  assert.equal(KE.abdeckung("usgs", -135, 58), null, "Südostalaska");
  assert.ok(KE.abdeckung("usgs", -125, 62), "Nordwestkanada (Yukon) ist nicht abgedeckt");
  assert.match(KE.abdeckung("usgs", 9.5, 46.8), /«USGS Topo» deckt nur die USA ab/);
  assert.match(KE.abdeckung("usgs", 100.5, 13.7), /deckt nur die USA ab/);
  assert.equal(KE.abdeckung("gsijp", 139.7, 35.7), null, "Tokio");
  assert.equal(KE.abdeckung("gsijp", 141.3, 43.1), null, "Hokkaido");
  assert.equal(KE.abdeckung("gsijp", 127.7, 26.2), null, "Okinawa");
  assert.equal(KE.abdeckung("gsijp", 135.5, 34.7), null, "Osaka");
  assert.equal(KE.abdeckung("gsijp", 130.4, 33.6), null, "Fukuoka");
  assert.match(KE.abdeckung("gsijp", 9.5, 46.8), /«GSI Japan» deckt nur Japan ab/);
  assert.match(KE.abdeckung("gsijp", 126.9, 37.5), /deckt nur Japan ab/, "Korea ist nicht Japan");
  assert.match(KE.abdeckung("gsijp", 121.5, 25.0), /deckt nur Japan ab/, "Taiwan ist nicht Japan");
});

test("Quellen und Lizenzen: je ein Eintrag mit Namen, Zweck, Lizenz und Adresse; kein Eintrag ohne Dienst", () => {
  for (const id of ["cyclosm", "usgs", "gsi"]) {
    const e = KE.QUELLEN.find((x) => x.id === id);
    assert.ok(e, "Eintrag " + id);
    for (const k of ["name", "wofuer", "lizenz", "url"]) assert.ok(e[k] && e[k].length > 5, id + "." + k);
    assert.match(e.url, /^https:\/\//);
  }
  assert.match(KE.QUELLEN.find((x) => x.id === "usgs").lizenz, /U\.S\. Geological Survey/);
  assert.match(KE.QUELLEN.find((x) => x.id === "cyclosm").lizenz, /OpenStreetMap/);
  assert.equal(new Set(KE.QUELLEN.map((x) => x.id)).size, KE.QUELLEN.length, "keine doppelte Quelle");
});

test("Seite: drei Kacheln im Block «Ausland» mit Vorschau, Länderkürzel und Name; zehn Karten; Quellen und Schichten im Stil", () => {
  const h = R("index.html");
  for (const id of IDS) {
    assert.match(h, new RegExp(`<button class="ebk"[^>]*data-base="${id}"[^>]*data-region="ausland"`), "Kachel " + id);
    assert.match(h, new RegExp(`\\.kp-${id}\\s*\\{`), "Vorschau " + id);
  }
  assert.match(h, /data-base="cyclosm"[^>]*>\s*<span class="kp kp-cyclosm" data-land="WELT"/);
  assert.match(h, /data-base="usgs"[^>]*>\s*<span class="kp kp-usgs" data-land="US"/);
  assert.match(h, /data-base="gsijp"[^>]*>\s*<span class="kp kp-gsijp" data-land="JP"/);
  assert.match(h, /· 10 Karten/);
  assert.match(h, /\.\.\.KE\.weltQuellen\(\)/);
  assert.match(h, /\.\.\.KE\.weltLayer\(\)/);
  assert.ok(h.indexOf("...KE.weltQuellen()") < h.indexOf("...KE.weltLayer()"), "erst Quellen, dann Schichten");
});

test("Regeln: keine Schlüssel, keine Zahlen neben Schwellen im Code, kein Vorladen für fremde Karten; Dienste in der Tabelle der Fremddienste", () => {
  const k = R("js/karte-ebenen.js");
  const block = k.slice(k.indexOf("topo-welt-1.0: drei weitere"), k.indexOf("KE.grundIds = "));
  assert.doesNotMatch(block, /apikey|api_key|token|password|passwort/i);
  assert.match(block, /Vorladen \(Offline\) gibt es für diese Karten nicht/);
  const d = R("docs/anleitung/datensicherung.md");
  for (const host of ["tile-cyclosm.openstreetmap.fr", "basemap.nationalmap.gov", "cyberjapandata.gsi.go.jp"]) assert.ok(d.includes(host), "in der Tabelle: " + host);
  const sw = R("sw.js");
  assert.doesNotMatch(sw, /cyclosm|nationalmap|gsi\.go\.jp/i, "der Service Worker legt diese Kacheln nicht ab");
});
