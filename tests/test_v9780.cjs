/* V9.78.0 wetter-plan-1.0 (Silas 6.12.2026: «das mit dem Wetter kann ja auch fürs Laufen gut sein – wenn ich im Winter ohnehin Rolle fahre, bevorzuge ich schönes Wetter beim Laufen»):
   Aus der Vorhersage (Open-Meteo, Tageswerte) wird je Tag eine Note 0–100; der Planer legt wetterabhängige Einheiten (Sommer: lange Ausfahrt; Winter: Laufen, das Rad ist auf der Rolle)
   auf deutlich schönere Tage der Woche. Reine Rechentests mit erfundenen Tagen, Noten und Antworten; kein Netz. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const V64 = require("../js/v64.js");
const V66 = require("../js/v66.js");
const WP = require("../js/wetter-plan.js");

const add = (s, n) => { const d = new Date(s + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const ein = (id, dauer, extra) => Object.assign(V64.einheit(id, dauer ? { d: dauer } : {}), extra || {});
const frei = (n, sport) => ({ min: n, sport: sport || null });
const R = (f) => fs.readFileSync(require("node:path").join(__dirname, "..", f), "utf8");
const SOMMER = "2027-06-07", WINTER = "2027-01-04";
function lauf(MO, W, noten, o) {
  o = o || {};
  const T = W.map((L, i) => ({ date: add(MO, i), wt: "", ruhetag: false, fest: false, einheiten: L.map((x) => ein(x[0], x[1], x[2])) }));
  const verf = (ds) => (o.V || [])[Math.round((Date.parse(ds) - Date.parse(MO)) / 864e5)] || null;
  const wetter = {}; noten.forEach((n, i) => { if (n != null) wetter[add(MO, i)] = { n }; });
  return V66.verteilen(T, verf, { heute: o.heute || MO, wetter: o.ohne ? null : wetter, lang: o.lang });
}
const ids = (r) => r.tage.map((t) => t.einheiten.map((e) => e.id));
const tagVon = (r, id) => r.tage.findIndex((t) => t.einheiten.some((e) => e.id === id));
const SO_WOCHE = [[], [["lauf_locker", 40]], [["rad_vo2", 60]], [["lauf_locker", 40]], [], [["rad_lang", 180]], [["lauf_lang", 80]]];

test("Versionen und Festlegungen", () => {
  assert.equal(V66.VERSIONS.wetter, "wetter-plan-1.0");
  assert.equal(WP.VERSIONS.wetter, "wetter-plan-1.0");
  assert.equal(V66.WETTER.max, 2);
  assert.equal(V66.wetterGewicht(ein("rad_lang", 180), SOMMER), 1);
  assert.equal(V66.wetterGewicht(ein("rad_lang", 180), WINTER), 0, "im Winter ist das Rad auf der Rolle");
  assert.equal(V66.wetterGewicht(ein("lauf_lang", 80), WINTER), 1);
  assert.ok(V66.wetterGewicht(ein("lauf_locker", 40), WINTER) > V66.wetterGewicht(ein("lauf_locker", 40), SOMMER), "im Winter zählt das Wetter beim Laufen mehr");
  assert.equal(V66.wetterGewicht(ein("schwimm_css_200", 45), SOMMER), 0);
});

test("Note: schön, Regen, Wind, Kälte, Hitze; fehlt ein Wert, gibt es keine Note (nie 0)", () => {
  const schoen = { regen: 0, wahrsch: 5, wind: 8, tmax: 18, tmin: 8, sonne: 9 };
  assert.ok(WP.note(schoen) >= 90);
  assert.ok(WP.note(Object.assign({}, schoen, { regen: 8, wahrsch: 90 })) < 40, "Regen");
  assert.ok(WP.note(Object.assign({}, schoen, { wind: 50 })) < WP.note(schoen) - 20, "Wind");
  assert.ok(WP.note(Object.assign({}, schoen, { tmax: -4 })) < WP.note(schoen) - 20, "Kälte");
  assert.ok(WP.note(Object.assign({}, schoen, { tmax: 36 })) < WP.note(schoen) - 20, "Hitze");
  assert.equal(WP.note(Object.assign({}, schoen, { regen: null })), null);
  assert.equal(WP.note(Object.assign({}, schoen, { wind: null })), null);
  assert.equal(WP.note(null), null);
  assert.ok(WP.note({ regen: 0, wind: 0, tmax: 15, sonne: null }) <= 100);
});

test("Antwort lesen: Tage mit Note, fehlende Werte bleiben unbekannt; unlesbar gibt einen Fehler", () => {
  const r = WP.lesen({ daily: { time: ["2027-06-07", "2027-06-08", "2027-06-09"], precipitation_sum: [0, 12, null], precipitation_probability_max: [10, 95, 30],
    temperature_2m_max: [20, 14, 18], temperature_2m_min: [9, 8, 7], wind_speed_10m_max: [10, 30, 12], sunshine_duration: [36000, 3600, 20000] } });
  assert.ok(r["2027-06-07"].n >= 85); assert.ok(r["2027-06-08"].n < 40);
  assert.equal(r["2027-06-09"].n, null, "Regenmenge fehlt: keine Note");
  assert.deepEqual(WP.noten(r), { "2027-06-07": { n: r["2027-06-07"].n }, "2027-06-08": { n: r["2027-06-08"].n } });
  assert.throws(() => WP.lesen({}), /unlesbar/);
  assert.throws(() => WP.lesen({ daily: { time: [] } }), /unlesbar/);
});

test("Anfrage: nur ein auf 1 km gerundeter Punkt, Tageswerte, 10 Tage; neu laden nach drei Stunden, anderem Ort, nicht nach einem Fehler", () => {
  const u = WP.url(46.85123, 9.53219);
  assert.match(u, /^https:\/\/api\.open-meteo\.com\/v1\/forecast\?latitude=46\.85&longitude=9\.53&daily=/);
  assert.match(u, /forecast_days=10/); assert.doesNotMatch(u, /46\.851|9\.532/);
  const c = { t: 1000000, lat: 46.85, lon: 9.53, tage: { "2027-06-07": { n: 80 } } }, ort = { lat: 46.851, lon: 9.532 };
  assert.equal(WP.neuLaden(c, 1000000 + 60000, ort, 0), false);
  assert.equal(WP.neuLaden(c, 1000000 + 4 * 3600 * 1000, ort, 0), true);
  assert.equal(WP.neuLaden(c, 1000000 + 60000, { lat: 47.5, lon: 8.5 }, 0), true);
  assert.equal(WP.neuLaden(null, 1, ort, 0), true);
  assert.equal(WP.neuLaden(c, 1000000 + 4 * 3600 * 1000, ort, 1000000 + 4 * 3600 * 1000 - 60000), false, "nach einem Fehler erst nach einer Pause");
  assert.ok(WP.gleich({ a: { n: 5 } }, { a: { n: 5, regen: 1 } })); assert.ok(!WP.gleich({ a: { n: 5 } }, { a: { n: 6 } })); assert.ok(!WP.gleich({}, { a: { n: 6 } }));
});

test("Planer Sommer: die lange Ausfahrt geht auf den deutlich schöneren Tag (im Tausch mit dem langen Lauf, wo es passt)", () => {
  const wie = lauf(SOMMER, SO_WOCHE, [50, 50, 50, 50, 50, 15, 85], { lang: { rad: [6, 7] } });
  assert.equal(tagVon(wie, "rad_lang"), 6, "Sonntag (Note 85) statt Samstag (15): " + JSON.stringify(ids(wie)));
  assert.match(JSON.stringify(V66.verteilText(wie.protokoll)), /schöneres Wetter/);
  assert.equal(wie.protokoll.wetter.length, 1);
  assert.equal(wie.protokoll.hinweise.length, 0, "ohne Hinweis: nichts, was Silas wissen muss");
});

test("Planer: ohne Vorhersage, bei gleichem Wetter oder ohne Unterschied bleibt alles, wie es ist", () => {
  const ohne = lauf(SOMMER, SO_WOCHE, [50, 50, 50, 50, 50, 15, 85], { ohne: true });
  assert.deepEqual(ids(ohne), SO_WOCHE.map((L) => L.map((x) => x[0])));
  const gleich = lauf(SOMMER, SO_WOCHE, [60, 60, 60, 60, 60, 60, 60]);
  assert.deepEqual(ids(gleich), SO_WOCHE.map((L) => L.map((x) => x[0])));
  const klein = lauf(SOMMER, SO_WOCHE, [50, 50, 50, 50, 50, 45, 60]);
  assert.deepEqual(ids(klein), SO_WOCHE.map((L) => L.map((x) => x[0])), "ein kleiner Unterschied ist kein Grund");
  const luecke = lauf(SOMMER, SO_WOCHE, [null, null, null, null, null, 15, null]);
  assert.deepEqual(ids(luecke), SO_WOCHE.map((L) => L.map((x) => x[0])), "ohne Note für den anderen Tag nichts");
});

test("Planer Winter: das Rad ist auf der Rolle – der lange Lauf geht auf den schönen Tag, die Ausfahrt ist egal", () => {
  const w = lauf(WINTER, SO_WOCHE, [50, 50, 50, 50, 50, 85, 15]);
  assert.equal(tagVon(w, "lauf_lang"), 5, "Samstag (85) statt Sonntag (15): " + JSON.stringify(ids(w)));
  const nurRad = lauf(WINTER, [[], [], [], [], [], [["rad_lang", 180]], []], [50, 50, 50, 50, 50, 15, 90]);
  assert.equal(tagVon(nurRad, "rad_lang"), 5, "im Winter bewegt das Wetter die Rad-Einheit nicht");
});

test("Planer: heute und morgen bleiben, eigene und feste Einheiten und Tests werden nie bewegt", () => {
  const mo = lauf(WINTER, [[], [["lauf_locker", 40]], [], [], [], [], []], [50, 10, 50, 50, 50, 50, 95]);
  assert.equal(tagVon(mo, "lauf_locker"), 1, "morgen (Dienstag) bleibt");
  const mi = lauf(WINTER, [[], [], [["lauf_locker", 40]], [], [], [], []], [50, 50, 10, 50, 50, 95, 50]);
  assert.equal(tagVon(mi, "lauf_locker"), 5, "übermorgen ist frei");
  const eigen = lauf(SOMMER, [[], [], [], [], [], [["rad_lang", 180, { quelle: "eigen" }]], [["lauf_lang", 80]]], [50, 50, 50, 50, 50, 15, 85]);
  assert.equal(tagVon(eigen, "rad_lang"), 5, "von Silas gesetzt");
  const test = lauf(WINTER, [[], [], [], [], [], [["test_lauf", 70, { quelle: "eigen" }]], []], [50, 50, 50, 50, 50, 10, 95]);
  assert.equal(tagVon(test, "test_lauf"), 5);
});

test("Planer: bevorzugte Tage für lange Einheiten und die Zeit laut Verfügbarkeit gelten weiter", () => {
  const nurSa = lauf(SOMMER, SO_WOCHE, [50, 50, 50, 50, 50, 15, 85], { lang: { rad: [6] } });
  assert.equal(tagVon(nurSa, "rad_lang"), 5, "Silas fährt lang nur am Samstag");
  const V = [frei(0), frei(120), frei(120), frei(120), frei(120), frei(300), frei(60)];
  const zuKurz = lauf(SOMMER, [[], [], [], [], [], [["rad_lang", 180]], []], [50, 50, 50, 50, 50, 15, 85], { V });
  assert.equal(tagVon(zuKurz, "rad_lang"), 5, "am Sonntag hat er nur 60 min");
});

test("Planer: nie mehr harte Tage hintereinander als vorher", () => {
  const W = [[], [], [], [["rad_vo2", 60]], [], [["rad_lang", 180]], [["lauf_vo2", 50]]];
  const r = lauf(SOMMER, W, [50, 50, 50, 50, 50, 10, 90]);
  const hart = (t) => t.einheiten.some((e) => V66.hart(e) && (e.sport === "rad" || e.sport === "lauf"));
  for (let i = 0; i + 1 < r.tage.length; i++) assert.ok(!(hart(r.tage[i]) && hart(r.tage[i + 1])), "harte Tage hintereinander am Tag " + i + ": " + JSON.stringify(ids(r)));
});

test("Verdrahtung: Skript, Zwischenspeicher, Planer und Heute-Ansicht", () => {
  assert.match(R("index.html"), /<script src="js\/wetter-plan\.js"><\/script>/);
  assert.match(R("sw.js"), /"js\/wetter-plan\.js"/);
  assert.match(R("js/v64-ui.js"), /wetter: window\.WP \? window\.WP\.karte\(\) : null/);
  assert.match(R("js/v66-ui.js"), /wetter: window\.WP \? window\.WP\.karte\(\) : null/);
  assert.match(R("js/v6-heute.js"), /WP\.karteHTML\(\)/); assert.match(R("js/v6-heute.js"), /WP\.binden\(box\)/);
  assert.equal(WP.karte(), null, "ohne Seite: keine Noten"); assert.equal(WP.karteHTML(), "");
  const w = R("js/wetter-plan.js");
  assert.match(w, /IS_DEMO/, "in der Demo nie"); assert.match(w, /zustimmung\(\) !== true/, "ohne Zustimmung nie");
});

test("Dokumentation und Cache führen V9.78.0", () => {
  assert.match(R("sw.js"), /const CACHE = "notebook-v9[0-9]{3,4}-[a-z-]+-2026-12-(?:0[6789]|1[01234])"/);
  assert.match(R("CHANGELOG.md"), /\n## V9\.78\.0 /);
  assert.match(R("docs/anleitung/plan.md"), /wetter-plan-1\.0/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.78\.0/);
  assert.match(R("docs/offen-nach-v55.md"), /\n277\. \*\*V9\.78\.0/);
  assert.ok(R("CLAUDE.md").includes("tests/test_v9780.cjs"));
});
