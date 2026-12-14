/* V9.99.82 – Weltweite Ortssuche (welt-suche-1.0): Nominatim (OpenStreetMap) hinter dem Knopf «Weltweit suchen», nur nach Zustimmung und nur auf Tippen.
   Alle Antworten und Orte sind erfunden. Das Verhalten im Browser prüft tools/durchklick_karte.py (Karte) und tools/durchklick_planer.py (Planer). */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const W = require("../js/welt-suche.js");

const eintrag = (o) => Object.assign({ lat: "10.5", lon: "20.25", name: "Musterstadt", display_name: "Musterstadt, Bezirk Nord, Musterland", type: "city", address: { city: "Musterstadt", country: "Musterland" } }, o);

test("Adresse: nur der Text, bereinigt und auf 80 Zeichen gekürzt; keine Standort- oder Kennungsangaben", () => {
  const u = W.url("  Muster   stadt  ");
  assert.ok(u.startsWith("https://nominatim.openstreetmap.org/search?"));
  assert.match(u, /[?&]q=Muster%20stadt($|&)/);
  assert.match(u, /format=jsonv2/);
  assert.match(u, /limit=8/);
  assert.doesNotMatch(u, /viewbox|lat=|lon=|email|key=/i, "kein Standort, keine Kennung");
  assert.equal(decodeURIComponent(W.url("a".repeat(200)).split("q=")[1]).length, 80);
  assert.equal(W.norm(null), "");
});

test("Ergebnisse: «Name (Ort, Land)», ungültige Koordinaten und Doppelte fallen weg", () => {
  const r = W.ergebnisse([
    eintrag({}),
    eintrag({ name: "Roter Gipfel", display_name: "Roter Gipfel, Gebirge, Musterland", type: "peak", address: { hamlet: "Hinterdorf", country: "Musterland" } }),
    eintrag({}),                                                  // doppelt
    eintrag({ lat: "x" }), eintrag({ lat: "95" }), eintrag({ lon: "181" }), eintrag({ name: "", display_name: "" }), null,
    { lat: "1", lon: "2", display_name: "Nur, Anzeigename, Land" },
  ]);
  assert.deepEqual(r.map((x) => x.label), ["Musterstadt (Musterland)", "Roter Gipfel (Hinterdorf, Musterland)", "Nur (Land)"]);
  assert.equal(r[0].origin, "osm");
  assert.equal(r[0].lon, 20.25);
  assert.equal(r[0].lat, 10.5);
  assert.deepEqual(W.ergebnisse(null), []);
  assert.deepEqual(W.ergebnisse({ nicht: "eine Liste" }), []);
});

function umgebung() {
  let t = 1000;
  const aufrufe = [];
  const f = (antwort) => async (url) => { aufrufe.push({ url, t }); const a = typeof antwort === "function" ? antwort(url) : antwort; return a; };
  return { aufrufe, jetzt: () => t, warte: async (ms) => { t += ms; }, f };
}
const ok = (daten) => ({ ok: true, status: 200, json: async () => daten });

test("Wartezeit: drei gleichzeitige Suchen gehen mindestens 1,1 s auseinander; gleiche Suche kommt aus dem Zwischenspeicher", async () => {
  W.zuruecksetzen();
  const u = umgebung();
  const o = { fetch: u.f(ok([eintrag({})])), jetzt: u.jetzt, warte: u.warte };
  const [a, b, c] = await Promise.all([W.suche("Alpha", o), W.suche("Beta", o), W.suche("Gamma", o)]);
  assert.equal(u.aufrufe.length, 3);
  for (let i = 1; i < 3; i++) assert.ok(u.aufrufe[i].t - u.aufrufe[i - 1].t >= W.ABSTAND_MS, "Abstand " + i);
  assert.equal(a[0].label, "Musterstadt (Musterland)");
  const vorher = u.aufrufe.length;
  await W.suche("  ALPHA ", o);                                  // gleiche Suche (Gross-/Kleinschreibung, Leerraum): kein Abruf
  assert.equal(u.aufrufe.length, vorher);
  assert.equal(W.cacheGroesse(), 3);
});

test("Fehler: 429 wird nicht zwischengespeichert, die Warteschlange läuft weiter, kurze Suchen gehen gar nicht hinaus", async () => {
  W.zuruecksetzen();
  const u = umgebung();
  let n = 0;
  const o = { fetch: u.f(() => (++n === 1 ? { ok: false, status: 429, json: async () => ({}) } : ok([eintrag({})]))), jetzt: u.jetzt, warte: u.warte };
  await assert.rejects(W.suche("Alpha", o), (e) => e.status === 429);
  assert.equal(W.cacheGroesse(), 0);
  const r = await W.suche("Alpha", o);
  assert.equal(r.length, 1);
  assert.equal(u.aufrufe.length, 2);
  assert.deepEqual(await W.suche("a", o), []);
  assert.equal(u.aufrufe.length, 2, "ein Zeichen: keine Anfrage");
  assert.match(W.fehlerText({ status: 429 }), /bremst/);
  assert.match(W.fehlerText(new Error("x")), /nicht erreichbar/);
});

test("Zwischenspeicher bleibt klein (höchstens 30) und gibt Kopien heraus", async () => {
  W.zuruecksetzen();
  const u = umgebung();
  const o = { fetch: u.f(ok([eintrag({})])), jetzt: u.jetzt, warte: u.warte };
  for (let i = 0; i < 35; i++) await W.suche("Ort " + i, o);
  assert.equal(W.cacheGroesse(), 30);
  const a = await W.suche("Ort 34", o); a[0].label = "geändert";
  assert.equal((await W.suche("Ort 34", o))[0].label, "Musterstadt (Musterland)");
});

test("Zustimmung: nur {ja, am} auf diesem Gerät, widerrufbar", () => {
  const m = new Map();
  const st = { get: (k, d) => (m.has(k) ? m.get(k) : d), set: (k, v) => m.set(k, v) };
  assert.equal(W.zugestimmt(st), false);
  W.zustimmen(st, "2026-12-14T10:00:00.000Z");
  assert.equal(W.zugestimmt(st), true);
  assert.deepEqual(m.get("sf.weltsuche"), { ja: true, am: "2026-12-14T10:00:00.000Z" });
  W.widerrufen(st);
  assert.equal(W.zugestimmt(st), false);
  assert.equal(W.zugestimmt(null), false);
});

test("Seite: die Suche läuft nur über den Knopf (nie beim Tippen), in Karte, Planer und Ort-Wahl; Nominatim steht nur im Modul", () => {
  for (const f of ["index.html", "js/routen-ui.js", "js/training-ui.js"]) {
    const s = R(f);
    assert.match(s, /WSUCHE\.zeile\(/, f + " hängt die Zeile «Weltweit suchen» an");
    assert.doesNotMatch(s, /WSUCHE\.suche\(/, f + ": keine Suche ohne Knopf");
    assert.doesNotMatch(s, /nominatim\.openstreetmap\.org/, f + ": die Adresse steht nur im Modul");
  }
  const modul = R("js/welt-suche.js");
  assert.equal((modul.match(/"https:\/\/nominatim\.openstreetmap\.org\/search"/g) || []).length, 1);
  assert.match(R("index.html"), /<script src="js\/welt-suche\.js"><\/script>/);
  assert.match(R("sw.js"), /"js\/welt-suche\.js"/);
  assert.match(R("js/karte-ebenen.js"), /id: "nominatim"/, "Quellen und Lizenzen nennen den Dienst");
  assert.match(modul, /Zustimmen und suchen/);
  assert.match(modul, /Zustimmung zurücknehmen/);
  assert.match(modul, /OpenStreetMap<\/a>-Mitwirkende/, "Quelle bei den Treffern");
});

test("CSS: eigener Block, nur Variablen (keine festen Farben, kein color-mix, kein inset)", () => {
  const css = R("css/v6.css"), i = css.indexOf("V9.99.82 welt-suche-1.0");
  assert.ok(i > 0);
  const block = css.slice(i);
  assert.doesNotMatch(block, /#[0-9a-fA-F]{3,8}\b|rgba?\(|color-mix|inset/);
  assert.match(block, /\.welt-knopf \{[^}]*min-height: 44px/);
});

test("Änderungsliste, offener Punkt, Anleitung, Durchklicks", () => {
  assert.match(R("CHANGELOG.md"), /## V9\.99\.82 .*welt-suche-1\.0/);
  assert.match(R("docs/offen-nach-v55.md"), /\*\*V9\.99\.82 .*welt-suche-1\.0/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.99\.82 .*welt-suche-1\.0/);
  assert.ok(R("tools/durchklick_karte.py").includes("welt-suche-1.0"), "Karten-Durchklick prüft die weltweite Suche");
});
