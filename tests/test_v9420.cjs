/* V9.42.0 (K2: unteres Blatt «Sport | Suche», Chips, Filter-Blatt mit Histogramm) – erfundene Werte, ohne Browser */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const KF = require("../js/karte-filter.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const HTML = R("index.html");

const SP = { rad: { label: "Rad" }, lauf: { label: "Lauf" }, schwimm: { label: "Schwimmen" }, ski: { label: "Ski & Skitour" }, andere: { label: "Andere" } };
const gps = [[8, 47], [8.01, 47.01]];
const akt = (sport, coords) => ({ sport, coords });

test("Kennungen", () => {
  assert.equal(KF.VERSIONEN.blatt, "karte-blatt-1.0");
  assert.equal(KF.VERSIONEN.sport, "sport-wahl-1.0");
  assert.equal(KF.VERSIONEN.filter, "filter-histogramm-1.0");
});

test("Sportliste: nur Sportarten mit GPS-Spur, mit Anzahl, grösste zuerst; «Alle» zuerst", () => {
  const l = KF.sportListe([akt("rad", gps), akt("rad", gps), akt("lauf", gps), akt("schwimm", null), akt("schwimm", []), akt("unbekannt", gps)], SP);
  assert.deepEqual(l.map((x) => [x.k, x.n]), [["alle", 4], ["rad", 2], ["andere", 1], ["lauf", 1]]);   // gleich viele: nach Name
  assert.ok(!l.some((x) => x.k === "schwimm"), "Hallenbad ohne GPS taucht nicht auf");
  assert.equal(l[0].label, "Alle Sportarten");
});

test("Sportmenge und Knopfbeschriftung", () => {
  const alle = ["rad", "lauf", "andere"];
  assert.deepEqual([...KF.sportMenge("rad", alle)], ["rad"]);
  assert.deepEqual([...KF.sportMenge("alle", alle)].sort(), alle.slice().sort());
  assert.deepEqual([...KF.sportMenge("gibtsnicht", alle)].sort(), alle.slice().sort());
  assert.equal(KF.sportWahl(new Set(alle), alle), "alle");
  assert.equal(KF.sportWahl(new Set(["lauf"]), alle), "lauf");
  assert.equal(KF.sportWahl(new Set(["lauf", "rad"]), alle), "mehrere");
  assert.equal(KF.sportKnopf(new Set(alle), alle, SP), "Sport");
  assert.equal(KF.sportKnopf(new Set(["lauf"]), alle, SP), "Lauf");
  assert.equal(KF.sportKnopf(new Set(["lauf", "rad"]), alle, SP), "Mehrere");
  assert.equal(KF.sportMeldung("lauf", "Lauf", 12), "Heatmap: nur Lauf · 12 Aktivitäten");
  assert.equal(KF.sportMeldung("alle", "", 1), "Heatmap: alle Sportarten · 1 Aktivität");
});

test("Planer-Sportart zur Karten-Sportart (zuletzt benutzte je Gruppe)", () => {
  assert.equal(KF.planerSport("rad", {}), "rennrad");
  assert.equal(KF.planerSport("rad", { rad: "gravel" }), "gravel");
  assert.equal(KF.planerSport("lauf", { laufen: "trail" }), "trail");
  assert.equal(KF.planerSport("wandern", {}), "wandern");
  assert.equal(KF.planerSport("ski", {}), "skitour");
  assert.equal(KF.planerSport("schwimm", {}), null);
  assert.equal(KF.planerSport("andere", null), null);
});

test("Texte: Zahl, Kennzeile (h:mm:ss), Bereich", () => {
  assert.equal(KF.zaehlText(1), "1 Aktivität");
  assert.equal(KF.zaehlText(0), "0 Aktivitäten");
  assert.equal(KF.zaehlText(1234), "1234 Aktivitäten");
  assert.equal(KF.kennzeile(128, 4520.4, 756900), "128 Aktivitäten · 4’520 km · 210 h 15 min");
  assert.equal(KF.kennzeile(0, null, null), "0 Aktivitäten · 0 km · 0 min");
  assert.equal(KF.bereichText(null, null, "km"), "");
  assert.equal(KF.bereichText(20, null, "km"), "ab 20 km");
  assert.equal(KF.bereichText(null, 80, "hm"), "bis 80 hm");
  assert.equal(KF.bereichText(20, 80, "km"), "20–80 km");
});

test("Zeitraum erkennt die Schnellwahlen (feste Uhr 15.10.2026)", () => {
  const h = "2026-10-15";
  assert.deepEqual(KF.zeit("", "", h), { key: "alles", text: "" });
  assert.equal(KF.zeit("2026-01-01", "", h).key, "jahr");
  assert.equal(KF.zeit("2025-10-15", "", h).key, "12m");
  assert.equal(KF.zeit("2026-04-01", "2026-10-31", h).key, "saison");
  assert.equal(KF.zeit("2025-04-01", "2025-10-31", "2026-02-01").key, "saison", "vor April gilt die Saison des Vorjahres");
  assert.deepEqual(KF.zeit("2024-01-01", "2024-12-31", h), { key: "jahr:2024", text: "2024" });
  assert.deepEqual(KF.zeit("2026-03-01", "2026-05-31", h), { key: "frei", text: "1.3.2026–31.5.2026" });
  assert.equal(KF.zeit("2026-03-01", "", h).text, "ab 1.3.2026");
  assert.equal(KF.zeit("", "2026-03-01", h).text, "bis 1.3.2026");
});

test("Histogramm: Skala, Balken, Balkenhöhen", () => {
  const w = [12, 18, 18, 33, 90, 91, 0, null, -3, NaN];
  const s = KF.skala(w, 5);
  assert.deepEqual(s, { schritt: 5, n: 19, max: 95 });
  assert.deepEqual(KF.skala([], 5), { schritt: 5, n: 1, max: 5 });
  const z = KF.histogramm(w, s, 19);
  assert.equal(z.length, 19);
  assert.equal(z.reduce((a, b) => a + b, 0), 6, "nur positive, gültige Werte");
  assert.equal(z[2], 1); assert.equal(z[3], 2); assert.equal(z[6], 1);
  assert.equal(z[18], 2, "höchste Werte im letzten Balken");
  const hh = KF.hoehen(z);
  assert.equal(Math.max(...hh), 1); assert.equal(hh[3], 1);
  assert.deepEqual(KF.hoehen([0, 0]), [0, 0]);
});

test("Doppelregler: ganz aussen = keine Grenze; Hin- und Rückrechnung; Balken ausserhalb", () => {
  const s = { schritt: 5, n: 20, max: 100 };
  assert.deepEqual(KF.grenzen(0, 20, s), { min: null, max: null });
  assert.deepEqual(KF.grenzen(4, 20, s), { min: 20, max: null });
  assert.deepEqual(KF.grenzen(0, 12, s), { min: null, max: 60 });
  assert.deepEqual(KF.grenzen(12, 4, s), { min: 20, max: 60 }, "vertauschte Griffe werden geordnet");
  assert.equal(KF.stellung("", s, false), 0); assert.equal(KF.stellung("", s, true), 20);
  assert.equal(KF.stellung("60", s, true), 12); assert.equal(KF.stellung(999, s, true), 20);
  assert.equal(KF.stellung("abc", s, false), 0);
  // 10 Balken über 20 Schritte: Balken 0 deckt Schritte 0–2, Balken 9 deckt 18–20
  assert.equal(KF.balkenAus(0, 10, 4, 20, s), true);
  assert.equal(KF.balkenAus(2, 10, 4, 20, s), false);
  assert.equal(KF.balkenAus(9, 10, 0, 12, s), true);
  assert.equal(KF.balkenAus(5, 10, 0, 12, s), false);
});

test("Seite: unteres Blatt mit Sport, Suche, Chips; «Meine Daten»-Knopf ist weg", () => {
  assert.ok(HTML.includes('id="unten"') && HTML.includes('id="btn-sport"') && HTML.includes('id="sport-blatt"'));
  assert.ok(HTML.includes('id="chip-gesp"') && HTML.includes('id="chip-zeit"') && HTML.includes('id="chip-laenge"') && HTML.includes('id="chip-hoehe"'));
  assert.ok(!HTML.includes('id="btn-daten"'), "kein runder Knopf «Meine Daten» mehr");
  const suche = HTML.indexOf('id="karte-suche-box"');
  assert.ok(suche > HTML.indexOf('id="unten"') && suche < HTML.indexOf('id="unten-chips"'), "die Suche steht in der unteren Zeile");
  assert.ok(HTML.includes("js/karte-filter.js"));
  assert.ok(R("sw.js").includes('"js/karte-filter.js"'));
  assert.match(R("sw.js"), /const CACHE = "notebook-v9(?:4\d+|5\d+|6\d+|7\d+|80\d+|81\d+|82\d+|83\d+)-/);      // ab V9.43.0 (K4) heisst der Speicher «notebook-v9430-…»; V9.42.0 hiess «notebook-v9420-…»
});

test("Seite: Filter-Blatt mit Histogramm, Mehr Filter und festem Fuss; alle bisherigen Filterfelder bleiben", () => {
  assert.ok(HTML.includes('id="fb-laenge"') && HTML.includes('id="fb-hoehe"') && HTML.includes('id="mehr-filter"') && HTML.includes('id="f-live"') && HTML.includes('id="f-reset"'));
  for (const id of ["f-von", "f-bis", "f-year", "f-dist-min", "f-dist-max", "f-hm-min", "f-hm-max", "f-dur-min", "f-dur-max", "f-hr-min", "f-hr-max", "f-w-min", "f-w-max", "f-typ", "f-name", "f-wd", "f-sport", "sum"])
    assert.ok(HTML.includes('id="' + id + '"'), id + " bleibt");
  for (const id of ["mode-heat", "mode-sport", "btn-3d"]) assert.ok(HTML.includes('id="' + id + '"'), id + " bleibt erreichbar (jetzt im Ebenen-Blatt)");
  assert.ok(HTML.indexOf('id="mode-heat"') > HTML.indexOf('id="layers"'), "Darstellung liegt im Ebenen-Blatt");
});

test("Seite: Gespeichert enthält Punkte und Routen mit GPX-Import", () => {
  const g = HTML.indexOf('id="dp-punkte"');
  assert.ok(g > 0 && HTML.includes('id="p-add"') && HTML.includes('id="gpx-in"') && HTML.includes('id="r-list"') && HTML.includes('id="p-export"'));
});

test("Zuletzt gesucht: höchstens 8, neuester zuerst, gleiche Namen nur einmal, ungültiges wird ignoriert", () => {
  assert.equal(KF.VERLAUF_MAX, 8);
  let v = [];
  for (let i = 0; i < 10; i++) v = KF.verlaufNeu(v, { label: "Ort " + i, lon: 8 + i / 100, lat: 47 });
  assert.equal(v.length, 8);
  assert.equal(v[0].label, "Ort 9");
  assert.equal(v[7].label, "Ort 2");
  v = KF.verlaufNeu(v, { label: "  ort 5 ", lon: 9, lat: 46 });                       // gleicher Name (Gross/klein, Leerzeichen): nach vorn, nicht doppelt
  assert.equal(v.length, 8); assert.equal(v[0].label, "ort 5"); assert.equal(v.filter((o) => o.label.toLowerCase() === "ort 5").length, 1);
  assert.deepEqual(KF.verlaufNeu(v, { label: "", lon: 1, lat: 1 }), v);
  assert.deepEqual(KF.verlaufNeu(v, { label: "ohne Ort", lon: "x", lat: 1 }), v);
  assert.deepEqual(KF.verlaufNeu(null, { label: "A", lon: 7, lat: 46 }), [{ label: "A", lon: 7, lat: 46 }]);
});

test("Seite: Zuletzt gesucht liegt nur auf dem Gerät (store), ist löschbar und hat 44-px-Löschknopf", () => {
  assert.ok(HTML.includes('store.get("sf.suchVerlauf"') && HTML.includes('store.set("sf.suchVerlauf", []'));
  assert.ok(HTML.includes("KF.verlaufNeu(") && HTML.includes("Zuletzt gesucht"));
  assert.ok(/\.verlauf-kopf \.verlauf-weg \{ min-height: 44px/.test(HTML));
  assert.ok(!/fetch\([^)]*suchVerlauf/.test(HTML), "kein Netz mit dem Verlauf");
});
