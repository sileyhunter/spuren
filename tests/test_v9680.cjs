// Abnahmetests V9.68.0 (Silas am 6.12.2026: «Teilen mit Wegnetz-Analyse»): teilen-2.0 –
// Zwischenpunkte klüger wählen: Stellen auf DEINEN eigenen Spuren (Wegnetz, das der Server kennt), Pässe und Luftlinie nach einer Punktzahl
// (Umweg, Gleichgewicht, Art) geordnet; gelungene Teilungen im Gerät merken (je Abschnitt 14 Tage), damit der aussichtslose Versuch am Stück
// bis zur Zeitgrenze entfällt. Alle Koordinaten sind erfunden oder öffentliche Passorte, alle Spuren erfunden.
// Aufruf: node --test tests/test_v9680.cjs
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const RT = require("../js/route.js");
const RPASS = require("../js/paesse.js");
const RSP = require("../js/route-spuren.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const UI = R("js/routen-ui.js");

const RE = RT.RouteError;
const killed = () => new RE("dienst", RT.explainError(500, "operation killed by timeout", "fastbike"), "HTTP 500: operation killed by timeout");
const km = (p, q) => RT.hav(p[0], p[1], q[0], q[1]) / 1000;
function gerade(a, b, n) {
  n = n || 6;
  const coords = [], edges = [];
  for (let i = 0; i <= n; i++) coords.push([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n, 500 + i]);
  for (let i = 0; i < n; i++) edges.push({ i0: i, i1: i + 1, tags: { highway: "secondary" }, nodeTags: {}, dist: 100, ungenau: false });
  const len = Math.round(RT.hav(a[0], a[1], b[0], b[1]));
  return { coords, edges, props: { creator: "test", trackLength: len, ascend: 10, time: Math.round(len / 6) }, url: "" };
}
const CHUR = [9.532, 46.849], REALP = [8.504, 46.600];

/* ---------- 1. Wegnetz aus eigenen Spuren ---------- */
const A = [9.0, 46.8], B = [10.3, 46.8];                           // rund 99 km West–Ost
const linie = (a, b, n, dy) => Array.from({ length: n + 1 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n + (dy || 0)]);
const spur = (id, pts, o) => Object.assign({ id, name: "Fahrt " + id, date: "2026-05-0" + id, sport: "rad", typ: "Rennrad", coords: pts }, o || {});

test("netzPunkte: Stellen auf eigenen Spuren im Streifen um die Luftlinie, mittleres Stück, echte Punkte der Spur", () => {
  const s1 = spur(1, linie(A, B, 200, 0.02));
  const r = RSP.netzPunkte([s1], "rennrad", A, B);
  assert.ok(r.length >= 5 && r.length <= 12, "mehrere Zellen, höchstens 12: " + r.length);
  for (const p of r) {
    assert.ok(p.t >= 0.2 && p.t <= 0.8, "nur das mittlere Stück: " + p.t);
    assert.ok(p.quer <= Math.max(5000, 0.12 * RT.hav(A[0], A[1], B[0], B[1])), "im Streifen");
    assert.ok(s1.coords.some((c) => c[0] === p.lon && c[1] === p.lat), "ein echter Punkt der Spur, nichts Erfundenes");
    assert.equal(p.n, 1); assert.equal(p.spur.id, "1"); assert.equal(p.spur.date, "2026-05-01");
  }
});

test("netzPunkte: Spuren zählen je Zelle einmal, öfter befahrene Stellen kommen zuerst", () => {
  const s1 = spur(1, linie(A, B, 200, 0.02)), s2 = spur(2, linie(A, B, 200, 0.021)), s3 = spur(3, linie([9.4, 46.9], [9.9, 46.9], 100, 0));
  const r = RSP.netzPunkte([s1, s2, s3], "rennrad", A, B);
  assert.equal(r[0].n, 2, "zwei Spuren in der gleichen Zelle");
  assert.ok(r.every((p, i) => i === 0 || r[i - 1].n >= p.n), "nach Zahl der Spuren geordnet");
  assert.ok(r.every((p) => p.n <= 3));
});

test("netzPunkte: falsche Sportart, zu weit weg, kurze Abschnitte, fehlende Daten ergeben nichts", () => {
  const lauf = spur(1, linie(A, B, 200, 0.02), { sport: "lauf", typ: "Laufen" });
  assert.deepEqual(RSP.netzPunkte([lauf], "rennrad", A, B), [], "eine Laufspur ist kein Rennradweg");
  assert.ok(RSP.netzPunkte([lauf], "laufen", A, B).length > 0, "für Laufen schon");
  for (const typ of ["Indoor-Radfahren", "Virtual Ride"]) assert.deepEqual(RSP.netzPunkte([spur(1, linie(A, B, 200, 0.02), { typ })], "rennrad", A, B), [], typ + " ist kein Weg");
  const weit = spur(1, linie(A, B, 200, 0.5));
  assert.deepEqual(RSP.netzPunkte([weit], "rennrad", A, B), [], "55 km neben der Luftlinie liegt ausserhalb des Streifens");
  assert.deepEqual(RSP.netzPunkte([spur(1, linie(A, [9.1, 46.8], 50, 0))], "rennrad", A, [9.1, 46.8]), [], "unter 15 km nicht teilen");
  assert.deepEqual(RSP.netzPunkte([], "rennrad", A, B), []);
  assert.deepEqual(RSP.netzPunkte(null, "rennrad", A, B), []);
  assert.deepEqual(RSP.netzPunkte([spur(1, linie(A, B, 20, 0))], "unbekannt", A, B), []);
  assert.deepEqual(RSP.netzPunkte([{ id: 9, sport: "rad", typ: "Rennrad" }], "rennrad", A, B), [], "Aktivität ohne GPS-Spur");
});

test("netzPunkte: nah an Start und Ziel (erstes und letztes Fünftel) wird nicht vorgeschlagen", () => {
  const r = RSP.netzPunkte([spur(1, linie(A, B, 400, 0.01))], "rennrad", A, B);
  assert.ok(r.length > 0 && r.every((p) => p.t >= 0.2 && p.t <= 0.8));
  const nurRand = RSP.netzPunkte([spur(1, linie(A, [9.2, 46.8], 50, 0.01))], "rennrad", A, B);
  assert.deepEqual(nurRand, [], "eine Spur, die nur am Start liegt, hilft nicht");
});

/* ---------- 2. Bewertung der Kandidaten ---------- */
test("teilKandidaten mit Netz: Stelle auf eigener Spur vor Pass vor Luftlinie, nach Punktzahl geordnet", () => {
  const netz = [{ lon: 9.02, lat: 46.74, n: 2, spur: { id: "1" } }];
  const k = RPASS.teilKandidaten(CHUR, REALP, 7, { netz });
  assert.equal(k[0].art, "netz");
  assert.equal(k[0].n, 2);
  const arten = k.map((x) => x.art), ersterPass = arten.indexOf("pass"), ersteMitte = arten.indexOf("mitte");
  assert.ok(ersterPass > 0 && ersteMitte > ersterPass, "netz, dann Pässe, dann Luftlinie: " + arten.join(","));
  const pz = k.map((x) => RPASS.teilPunktzahl(CHUR, REALP, x));
  assert.deepEqual(pz.slice().sort((x, y) => x - y), pz, "aufsteigend");
  assert.ok(k.length <= 6);
});

test("teilKandidaten: der Pass auf dem Weg schlägt den Pass mit grossem Umweg; gesperrte Pässe fehlen; nah beieinander zählt einmal", () => {
  const juli = RPASS.teilKandidaten(CHUR, REALP, 7);
  const namen = juli.filter((k) => k.art === "pass").map((k) => k.pass);
  assert.ok(namen.indexOf("oberalp") >= 0 && namen.indexOf("oberalp") < namen.indexOf("klausen"), "Oberalp (auf dem Weg) vor Klausen (Umweg): " + namen.join(","));
  const dez = RPASS.teilKandidaten(CHUR, REALP, 12);
  assert.ok(!dez.some((k) => k.pass === "oberalp"), "im Dezember ist der Oberalppass üblicherweise gesperrt");
  for (const k of [juli, dez]) for (let i = 0; i < k.length; i++) for (let j = i + 1; j < k.length; j++)
    assert.ok(RT.hav(k[i].lon, k[i].lat, k[j].lon, k[j].lat) >= 5000, "keine zwei Kandidaten näher als 5 km");
  const dicht = [{ lon: 9.02, lat: 46.74, n: 1 }, { lon: 9.021, lat: 46.741, n: 3 }, { lon: 9.022, lat: 46.742, n: 2 }];
  const k2 = RPASS.teilKandidaten(CHUR, REALP, 12, { netz: dicht, mitPaessen: false });
  assert.equal(k2.filter((k) => k.art === "netz").length, 1, "drei Punkte auf 200 m: einer");
  assert.equal(k2.filter((k) => k.art === "netz")[0].n, 3, "der bestbewertete (meiste Spuren)");
});

test("teilPunktzahl: Umweg wiegt schwer, Gleichgewicht mittel, Mitte der Luftlinie nicht geprüft", () => {
  const a = [9.0, 46.8], b = [10.0, 46.8];
  const mitte = { lon: 9.5, lat: 46.8, art: "netz", n: 1 }, nah = { lon: 9.8, lat: 46.8, art: "netz", n: 1 }, umweg = { lon: 9.5, lat: 47.3, art: "netz", n: 1 };
  assert.ok(RPASS.teilPunktzahl(a, b, mitte) < RPASS.teilPunktzahl(a, b, nah), "die Mitte ist ausgewogener");
  assert.ok(RPASS.teilPunktzahl(a, b, nah) < RPASS.teilPunktzahl(a, b, umweg), "ein grosser Umweg ist schlechter als ein unausgewogener Punkt");
  assert.ok(RPASS.teilPunktzahl(a, b, { ...mitte, art: "mitte" }) > RPASS.teilPunktzahl(a, b, mitte), "Luftlinie ist nicht geprüft");
  assert.ok(RPASS.teilPunktzahl(a, b, { ...mitte, n: 4 }) < RPASS.teilPunktzahl(a, b, { ...mitte, n: 1 }), "mehr Spuren sind besser");
  assert.equal(RPASS.teilPunktzahl(a, a, mitte), Infinity, "Start gleich Ziel");
});

/* ---------- 3. Merken ---------- */
const TAG = 864e5, T0 = Date.UTC(2026, 11, 6, 12);
test("merkerSchluessel: Start und Ziel auf rund 1 km, getrennt nach Rad und zu Fuss", () => {
  assert.equal(RT.merkerSchluessel([9.5321, 46.8491], REALP, "rad"), RT.merkerSchluessel([9.5349, 46.8512], REALP, "rad"));
  assert.notEqual(RT.merkerSchluessel(CHUR, REALP, "rad"), RT.merkerSchluessel(CHUR, REALP, "fuss"));
  assert.notEqual(RT.merkerSchluessel(CHUR, REALP, "rad"), RT.merkerSchluessel(REALP, CHUR, "rad"), "Hin und zurück sind zwei Abschnitte");
  assert.notEqual(RT.merkerSchluessel(CHUR, REALP, "rad"), RT.merkerSchluessel([9.60, 46.849], REALP, "rad"), "7 km weiter ist ein anderer Abschnitt");
});

test("merkerSchreiben/-Lesen: neuester Punkt zuerst, 14 Tage, höchstens 3 Punkte und 20 Abschnitte, Eingabe bleibt unverändert", () => {
  const k = RT.merkerSchluessel(CHUR, REALP, "rad");
  const leer = {};
  const s1 = RT.merkerSchreiben(leer, k, { lon: 8.8, lat: 46.57, name: "Lukmanierpass", art: "pass" }, T0);
  assert.deepEqual(leer, {}, "die Eingabe wird nicht verändert");
  const l1 = RT.merkerLesen(s1, k, T0 + TAG);
  assert.equal(l1.length, 1); assert.equal(l1[0].name, "Lukmanierpass"); assert.equal(l1[0].gemerkt, true);
  assert.equal(RT.merkerLesen(s1, k, T0 + 13 * TAG).length, 1, "nach 13 Tagen noch gültig");
  assert.deepEqual(RT.merkerLesen(s1, k, T0 + 15 * TAG), [], "nach 15 Tagen abgelaufen");
  assert.deepEqual(RT.merkerLesen(s1, k, T0 - 3 * TAG), [], "Uhr geht vor: nichts Unsinniges");
  assert.deepEqual(RT.merkerLesen(s1, "anderer", T0), []);
  assert.deepEqual(RT.merkerLesen(null, k, T0), []);
  let s = s1;
  s = RT.merkerSchreiben(s, k, { lon: 9.02, lat: 46.74, name: null, art: "netz", spur: { id: "1", name: "Fahrt", date: "2026-05-01" } }, T0 + TAG);
  s = RT.merkerSchreiben(s, k, { lon: 9.4, lat: 46.9, art: "mitte" }, T0 + 2 * TAG);
  s = RT.merkerSchreiben(s, k, { lon: 8.6, lat: 46.7, art: "mitte" }, T0 + 3 * TAG);
  const l = RT.merkerLesen(s, k, T0 + 3 * TAG);
  assert.equal(l.length, 3, "höchstens drei Punkte");
  assert.equal(l[0].lon, 8.6, "neuester zuerst");
  s = RT.merkerSchreiben(s, k, { lon: 8.6005, lat: 46.7005, art: "mitte" }, T0 + 4 * TAG);
  assert.equal(RT.merkerLesen(s, k, T0 + 4 * TAG).filter((x) => Math.abs(x.lon - 8.6) < 0.01).length, 1, "Punkte unter 2 km zusammen");
  let viele = {};
  for (let i = 0; i < 25; i++) viele = RT.merkerSchreiben(viele, "k" + i, { lon: 9 + i / 100, lat: 46.5, art: "mitte" }, T0 + i * 1000);
  assert.equal(Object.keys(viele).length, 20, "höchstens 20 Abschnitte");
  assert.ok(viele.k24 && !viele.k0, "die ältesten fallen weg");
  const abgelaufen = RT.merkerSchreiben({ alt: { am: T0 - 20 * TAG, p: [{ lon: 9, lat: 46 }] } }, "neu", { lon: 9, lat: 46.1 }, T0);
  assert.ok(!abgelaufen.alt, "beim Schreiben verschwinden abgelaufene Einträge");
});

test("merkerLesen/-Schreiben: kaputte Einträge und Punkte werden ignoriert", () => {
  const k = "x";
  assert.deepEqual(RT.merkerSchreiben({}, k, { lon: "a", lat: 1 }, T0), {}, "ungültiger Punkt wird nicht gemerkt");
  assert.deepEqual(RT.merkerSchreiben({}, k, { lon: 200, lat: 1 }, T0), {});
  assert.deepEqual(RT.merkerSchreiben({}, k, null, T0), {});
  const kaputt = { x: { am: T0, p: [{ lon: NaN, lat: 1 }, { lon: 9, lat: 46.5, name: "ok" }, null, "text"] } };
  const l = RT.merkerLesen(kaputt, k, T0);
  assert.equal(l.length, 1); assert.equal(l[0].name, "ok");
  assert.deepEqual(RT.merkerLesen({ x: { am: "gestern", p: [] } }, k, T0), []);
  assert.deepEqual(RT.merkerLesen({ x: { am: T0, p: "kaputt" } }, k, T0), []);
  assert.doesNotThrow(() => RT.merkerSchreiben("kein Objekt", k, { lon: 9, lat: 46 }, T0));
});

/* ---------- 4. Meldung gelungener Teilungen ---------- */
test("teileStrecke: jede gelungene Teilung wird gemeldet (auch die der Hälften); ein Fehler beim Merken stört nicht", async () => {
  const hole = async (p, q) => { if (km(p, q) > 40) throw killed(); return gerade(p, q); };
  const kand = async (p, q) => [{ lon: (p[0] + q[0]) / 2, lat: (p[1] + q[1]) / 2, name: null, art: "mitte" }];
  const gemeldet = [];
  const leg = await RT.teileStrecke(hole, kand, CHUR, REALP, { erfolg: (a, b, k) => gemeldet.push([a, b, k.art]) });
  assert.ok(leg);
  assert.equal(gemeldet.length, 3, "oben und in beiden Hälften");
  assert.deepEqual(gemeldet.map((x) => x[2]), ["mitte", "mitte", "mitte"]);
  const oben = gemeldet.find((x) => x[0] === CHUR && x[1] === REALP);
  assert.ok(oben, "auch der ganze Abschnitt");
  const leg2 = await RT.teileStrecke(hole, kand, CHUR, REALP, { erfolg: () => { throw new Error("Speicher voll"); } });
  assert.ok(leg2, "Fehler beim Merken stört das Teilen nicht");
  const nichts = [];
  const sehrKurz = await RT.teileStrecke(async () => { throw killed(); }, kand, CHUR, REALP, { erfolg: (a, b, k) => nichts.push(k) });
  assert.equal(sehrKurz, null); assert.equal(nichts.length, 0, "wo nichts gelang, wird nichts gemerkt");
});

test("legVerbinden: gemerkt und Spur wandern in die Liste der Zwischenpunkte", () => {
  const a = [8.7, 50.0], m = [8.76, 50.01], b = [8.82, 50.0];
  const j = RT.legVerbinden(gerade(a, m), gerade(m, b), { lon: m[0], lat: m[1], name: null, art: "netz", gemerkt: true, spur: { id: "7", name: "Fahrt", date: "2026-05-02" } });
  assert.equal(j.geteilt[0].gemerkt, true); assert.equal(j.geteilt[0].art, "netz"); assert.equal(j.geteilt[0].spur.date, "2026-05-02");
  const r = RT.buildRoute([j], [a, b], { sport: "rennrad", engine: "fastbike" });
  assert.equal(r.legs[0].geteilt[0].spur.id, "7");
  const j2 = RT.legVerbinden(gerade(a, m), gerade(m, b), { lon: m[0], lat: m[1], art: "mitte" });
  assert.equal(j2.geteilt[0].gemerkt, false); assert.equal(j2.geteilt[0].spur, null);
});

/* ---------- 5. Einbau in die Seite ---------- */
test("Seite: Kandidaten (gemerkt, eigene Spuren, Pässe, Luftlinie), Merken und Abkürzung über den Merker", () => {
  assert.match(UI, /const merkerLesen = \(a, b\) => RT\.merkerLesen\(S\.get\("teilmerker", \{\}\), RT\.merkerSchluessel\(a, b, merkerGruppe\(\)\), Date\.now\(\)\)/);
  assert.match(UI, /S\.set\("teilmerker", RT\.merkerSchreiben\(/);
  assert.match(UI, /window\.RSP\.netzPunkte\(C\.D\.activities, ST\.sport, a, b\)/);
  assert.match(UI, /if \(spurenAn\(\) && C\.D\) netz = /, "nur mit eingeschaltetem «Eigene Spuren» (Mehr)");
  assert.match(UI, /P\.teilKandidaten\(a, b, [^)]*\)\.getMonth\(\) \+ 1, \{ mitPaessen: sportDef\(\)\.art === "rad", netz \}\)/);
  assert.match(UI, /return gemerkt\.concat\(k\.filter\(/, "Gemerktes zuerst, ohne Doppelte");
  assert.match(UI, /await Promise\.all\(k\.map\(async \(x\) => \{ if \(x\.art === "pass"\)/, "Ortssuche der Pässe gleichzeitig, nicht nacheinander");
  assert.match(UI, /let teilenVersucht = false;/, "nach einem gescheiterten Teilen mit gemerktem Punkt nicht gleich nochmals teilen");
  assert.match(UI, /RT\.zuLangFehler\(e\) && my === job && teilenOk && !teilenVersucht/);
  assert.match(UI, /erfolg: \(p, q, k\) => log\.push\(\[p, q, k\]\)/, "Erfolge werden gesammelt …");
  assert.match(UI, /if \(t\) for \(const \[p, q, k\] of log\) if \(\(t\.geteilt \|\| \[\]\)\.some\(\(g\) => RT\.hav\(g\.lon, g\.lat, k\.lon, k\.lat\) < 3000\)\) merkerSchreiben\(p, q, k\)/, "… und nur gemerkt, wenn das Ganze gelang und der Punkt in der fertigen Strecke steckt");
  assert.match(UI, /teilenOk && my === job && !CACHE\.has\(key\) && \(merkerLesen\(vias\[i\], vias\[i \+ 1\]\)\.length \|\| sehrLang\(vias\[i\], vias\[i \+ 1\]\)\)/, "Gemerktes (und V9.70.0: sehr lange Rad-Strecken): gleich geteilt rechnen");
  assert.match(UI, /gemerkter Punkt geht nicht mehr: weiter wie sonst/, "geht der gemerkte Punkt nicht mehr, gilt der alte Weg");
});

test("Seite: Hinweis nennt Pass, Spur mit Datum, Luftlinie und «vom letzten Mal gemerkt»", () => {
  assert.match(UI, /einen Punkt auf deiner Spur/);
  assert.match(UI, /window\.RSP\.datum\(g\.spur\.date\)/);
  assert.match(UI, /\(vom letzten Mal gemerkt\)/);
  assert.match(UI, /einen Zwischenpunkt \(Mitte der Luftlinie\)/);
  assert.match(UI, /selbst ein Zwischenziel setzen/);
});

test("Datenschutz: gemerkt wird nur im Gerät, Spuren werden nicht gesendet", () => {
  const r = R("js/route-spuren.js"), k = r.slice(r.indexOf("RSP.netzPunkte"), r.indexOf("Längs der Spur: Laufstrecke"));
  assert.doesNotMatch(k, /fetch\(|XMLHttpRequest|navigator\.sendBeacon|localStorage/, "die Rechnung sendet und speichert nichts");
  const p = R("js/paesse.js");
  assert.doesNotMatch(p.slice(p.indexOf("RP.teilPunktzahl")), /fetch\(|localStorage/);
  const m = R("js/route.js"), mm = m.slice(m.indexOf("Gelungene Teilungen merken"), m.indexOf("Anfragen schonen"));
  assert.doesNotMatch(mm, /fetch\(|localStorage/, "die Merker-Rechnung rechnet nur auf einem Objekt");
  assert.match(UI, /spurenAn\(\) && C\.D/, "Schalter «Eigene Spuren» gilt auch hier");
});

test("Versionen und Dokumentation", () => {
  assert.equal(RT.VERSIONS.teilen, "teilen-3.0");   // V9.70.0: sehr lange Rad-Strecken werden gleich geteilt (vorher teilen-2.0)
  const cl = R("CHANGELOG.md"), offen = R("docs/offen-nach-v55.md"), dat = R("docs/anleitung/dateien.md"), kr = R("docs/anleitung/karte-routen.md"), cm = R("CLAUDE.md");
  assert.match(cl.split("\n").slice(0, 30).join("\n"), /V9\.68\.0 · 06\.12\.2026 · .*\(teilen-2\.0\)/);
  assert.match(offen, /\n268\./);
  assert.match(dat, /teilen-2\.0/); assert.match(kr, /teilen-2\.0/);
  assert.match(cm, /tests\/test_v9680\.cjs/);
  assert.match(R("sw.js"), /const CACHE = "notebook-v9[67]\d0-[a-z-]+-2026-12-06"/);
});
