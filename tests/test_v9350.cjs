/* V9.35.0 (Etappe B7): Jagd unter 5 min im Kalender ausgeblendet, Zählung der Eingaben im leeren Profil – erfundene Werte */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const V78 = require("../js/v78.js");
const EG = require("../js/eingang.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("V78.versteckt: kurze Jagd-Aktivität ja, lange Jagd und andere Sportarten nein", () => {
  assert.equal(V78.versteckt({ sport: "andere", typ: "Hunting", dur: 120 }), true);
  assert.equal(V78.versteckt({ sport: "andere", typ: "Hunting", dur: 299 }), true);
  assert.equal(V78.versteckt({ sport: "andere", typ: "Hunting", dur: 300 }), false);
  assert.equal(V78.versteckt({ sport: "andere", typ: "Hunting", dur: 7200 }), false);
  assert.equal(V78.versteckt({ sport: "andere", name: "Jagd am Morgen", dur: 60 }), true);
  assert.equal(V78.versteckt({ sport: "lauf", typ: "Running", dur: 120 }), false);
  assert.equal(V78.versteckt({ sport: "andere", typ: "Walking", dur: 120 }), false);
  assert.equal(V78.versteckt({ sport: "andere", typ: "Hunting" }), false);
  assert.equal(V78.versteckt(null), false);
});

test("Kalender nutzt die Regel; Karte und Daten bleiben unberührt", () => {
  assert.match(R("js/v78-ui.js"), /akt = ist\.filter\(\(a\) => a\.date === ds && !V78\(\)\.versteckt\(a\)\)/);
  assert.ok(!/versteckt/.test(R("js/karte-ebenen.js")));
});

test("Eingaben nur auf diesem Gerät: ein leeres Profil zählt 0 (Hinweis erscheint nur mit echten lokalen Einträgen)", () => {
  const leer = { fueling: [], befinden: [], routen: [], planwoche: [], verfuegbarkeit: [], garmin_senden: [], planeinstellung: [], garmin_verlauf: null, startorte: null, fueling_produkte: null, notizen: {}, eg: { gesendet: {}, dateien: [] } };
  const E = EG.EG || EG;
  assert.equal(E.offen(leer, {}).n, 0);
  assert.equal(E.offen(Object.assign({}, leer, { befinden: [{ date: "2026-01-02", x: 1 }] }), {}).n, 1);
});

test("Phasenliste: die laufende Phase ohne bekannten Beginn heisst «noch n Wochen» statt «n Wochen»", () => {
  const q = R("js/v6-plan.js");
  assert.match(q, /\$\{s\.aktiv && !wiText \? "noch " : ""\}\$\{n\} \$\{n === 1 \? "Woche" : "Wochen"\}\$\{wiText\}/);
});

/* Kurzcheck: an die nächste passende Grundlagenfahrt hängen (erfundene Termine) */
global.window = undefined;
const FK_ = require("../js/formkurve.js");
globalThis.FK = FK_;
const AN_ = require("../js/analyse.js");
const V62 = require("../js/v62.js");
const HEUTE = "2026-11-16";
const RENNEN = [{ name: "Rennen A", short: "A", date: "2027-06-06", prio: "A" }];
const S = AN_.saison(HEUTE, RENNEN);
const ctx = (x) => Object.assign({ heute: HEUTE, bis: "2027-06-06", wochen: S.wochen, rennen: RENNEN, erledigt: { css: [], rad: [], lauf: [], check: ["2026-11-03"] }, fest: [], planned: [], sperren: [] }, x || {});
const tage = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

test("Kurzcheck: ohne Grundlagenfahrt im Fenster wandert er an die nächste passende Fahrt (bis 10 Tage nach dem Stichtag)", () => {
  // Stichtag = 3.11. + 14 = 17.11.; die einzige Grundlagenfahrt liegt 6 Tage danach (ausserhalb des Fensters von 3 Tagen)
  const fahrt = { date: "2026-11-23", sport: "rad", title: "Grundlage", dur_s: 5400, desc: "locker" };
  const ch = V62.testplan(ctx({ planned: [fahrt] })).vorschlaege.filter((v) => v.kind === "check");
  assert.ok(ch.length >= 1);
  assert.equal(ch[0].date, "2026-11-23");
  assert.match(ch[0].note, /In «Grundlage»/);
});

test("Kurzcheck: Fahrt weiter als 10 Tage nach dem Stichtag zieht ihn nicht an (bisherige Regel, Tag um den Stichtag)", () => {
  const fahrt = { date: "2026-12-05", sport: "rad", title: "Grundlage", dur_s: 5400, desc: "locker" };
  const ch = V62.testplan(ctx({ planned: [fahrt] })).vorschlaege.filter((v) => v.kind === "check");
  assert.ok(ch.length >= 1);
  assert.ok(Math.abs(tage("2026-11-17", ch[0].date)) <= 3);
});
