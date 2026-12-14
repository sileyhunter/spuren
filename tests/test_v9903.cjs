/* V9.90.3 mtb-anstieg-1.0 (Silas 7.12.2026: «bei MTB wäre die Idee, dass es nur Singletrails wählt, die auch befahrbar sind – nicht Anstiege, bei denen das Rad getragen werden muss;
   eigentlich Anstiege über Gravelstrassen, Abstiege dürfen über Singletrails, wenn belegt werden kann, dass andere diese Trails herunterfahren»).
   Geprüft wird die Rechnung (synthetisches Gelände mit bekannter Steigung, BRouter-Aufzeichnungen aus tests/fixtures) und die Verdrahtung; die Bedienung am Gerät bleibt offen (offen 298),
   weil BRouter hier ohne Netz nicht erreichbar ist. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const RT = require("../js/route.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const FX = (n) => JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", n), "utf8"));
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} ${a} ≉ ${b} (±${tol})`);

const FORST = { highway: "track", tracktype: "grade2", surface: "gravel" };
const PFAD = (extra) => Object.assign({ highway: "path", surface: "ground" }, extra || {});
/** Strecke nach Osten aus Abschnitten [{ m, g (Steigung, negativ = bergab), tags, quelle }] mit einem Punkt alle 20 m; Start 800 m ü. M. */
function strecke(abschnitte) {
  const coords = [], edges = [], lon0 = 8.5, lat0 = 47.0, dLon = 20 / (111320 * Math.cos((lat0 * Math.PI) / 180));
  let ele = 800, i = 0; coords.push([lon0, lat0, ele]);
  for (const a of abschnitte) {
    const i0 = coords.length - 1, n = Math.round(a.m / 20);
    for (let k = 0; k < n; k++) { i++; ele += a.g * 20; coords.push([lon0 + i * dLon, lat0, ele]); }
    edges.push({ i0, i1: coords.length - 1, tags: a.tags || FORST, nodeTags: {}, quelle: a.quelle });
  }
  const leg = { coords, edges, props: { creator: "SYNTHETISCH" } };
  return RT.buildRoute([leg], [coords[0], coords[coords.length - 1]], { sport: "mtb", engine: "mtb" });
}

test("Version und Grenzwerte: schieben ab 12 %, tragen ab 20 %, Skala bis S2 bergauf, bis S3 bergab", () => {
  assert.equal(RT.VERSIONS.mtbanstieg, "mtb-anstieg-1.0");
  const M = RT.MTB_ANSTIEG;
  assert.deepEqual([M.fenster, M.schieben, M.tragen, M.skala_anstieg, M.skala_abfahrt], [40, 0.12, 0.2, 2, 3]);
});

test("Anstieg über Forststrasse: auch sehr steil bleibt ungeprüft ok – nur Pfade zählen", () => {
  const r = strecke([{ m: 600, g: 0.18, tags: FORST }]);
  const A = RT.mtbAnstiege(r);
  assert.equal(A.stellen.length, 0); assert.equal(A.fahrbar, true); assert.equal(A.pfad_m, 0);
});

test("Pfad im Anstieg: 25 % → tragen, 14 % → schieben, 8 % ohne Skala → fahrbar; getrennte Stellen", () => {
  const r = strecke([{ m: 400, g: 0.08, tags: FORST }, { m: 400, g: 0.25, tags: PFAD() }, { m: 300, g: 0.05, tags: FORST }, { m: 300, g: 0.14, tags: PFAD() }, { m: 400, g: 0.08, tags: PFAD() }]);
  const A = RT.mtbAnstiege(r);
  assert.equal(A.stellen.length, 2, JSON.stringify(A.stellen.map((s) => [s.art, Math.round(s.d0), Math.round(s.d1)])));
  const [t, s] = A.stellen;
  assert.equal(t.art, "tragen"); near(t.L, 400, 90, "tragen-Stelle"); near(t.auf, 100, 20); near(t.steigung, 0.25, 0.04); assert.match(t.grund, /% steil/);
  assert.equal(s.art, "schieben"); near(s.L, 300, 90); near(s.steigung, 0.14, 0.04);
  assert.ok(t.d1 <= s.d0, "in Fahrtrichtung geordnet");
  near(A.tragen_m, t.L, 1e-6); near(A.schieben_m, s.L, 1e-6); assert.equal(A.fahrbar, false);
  near(A.pfad_m, 1100, 5, "Pfadanteil gesamt"); assert.ok(A.pfad_auf_hm > 155 && A.pfad_auf_hm < 190, String(A.pfad_auf_hm));
});

test("Skala: bergauf S3 oder SAC T3 → tragen (auch bei mässiger Steigung), S2 bleibt fahrbar", () => {
  const A3 = RT.mtbAnstiege(strecke([{ m: 300, g: 0.08, tags: PFAD({ "mtb:scale": "3" }) }]));
  assert.equal(A3.stellen.length, 1); assert.equal(A3.stellen[0].art, "tragen"); assert.match(A3.stellen[0].grund, /S3/); assert.equal(A3.stellen[0].skala, 3);
  const AS = RT.mtbAnstiege(strecke([{ m: 300, g: 0.08, tags: PFAD({ sac_scale: "demanding_mountain_hiking" }) }]));
  assert.equal(AS.stellen.length, 1); assert.match(AS.stellen[0].grund, /T3/);
  const A2 = RT.mtbAnstiege(strecke([{ m: 300, g: 0.08, tags: PFAD({ "mtb:scale": "2" }) }]));
  assert.equal(A2.stellen.length, 0, "S2 bei 8 % ist fahrbar");
});

test("Kleine Rampen zählen nicht: unter 4 Hm Aufstieg keine Stelle", () => {
  const A = RT.mtbAnstiege(strecke([{ m: 100, g: 0.04, tags: PFAD() }, { m: 40, g: 0.3, tags: PFAD() }, { m: 100, g: 0.04, tags: PFAD() }]));
  assert.equal(A.stellen.length, 1, "12 Hm auf 40 m: eine Stelle");
  const B = RT.mtbAnstiege(strecke([{ m: 40, g: 0.1, tags: PFAD() }]));
  assert.equal(B.stellen.length, 0, "4 Hm bei 10 % ist keine Stelle");
});

test("Abfahrt über Pfade: belegt bis S3, ohne Skala «ohne Beleg», über S3 «zu schwer» – nichts geraten", () => {
  const r = strecke([{ m: 400, g: -0.12, tags: PFAD({ "mtb:scale": "2" }) }, { m: 200, g: -0.1, tags: PFAD() }, { m: 200, g: -0.1, tags: PFAD({ "mtb:scale": "4" }) }, { m: 200, g: -0.06, tags: PFAD({ "mtb:scale": "3" }) }]);
  const F = RT.mtbAnstiege(r).abfahrt;
  near(F.belegt_m, 600, 60, "S2 und S3"); near(F.ohne_beleg_m, 200, 50); near(F.zu_schwer_m, 200, 50); near(F.pfad_m, 1000, 5);
  assert.equal(RT.mtbAnstiege(r).stellen.length, 0, "steile Abfahrten sind keine Tragestellen");
  const ASF = RT.mtbAnstiege(strecke([{ m: 300, g: -0.2, tags: FORST }])).abfahrt;
  assert.equal(ASF.pfad_m, 0, "Forststrasse bergab zählt nicht als Pfad");
});

test("Von Hand gezeichnet, eigene Spur und Skitourenroute werden nicht geprüft", () => {
  for (const q of ["hand", "spur", "ski"]) {
    const A = RT.mtbAnstiege(strecke([{ m: 300, g: 0.3, tags: PFAD(), quelle: q }]));
    assert.equal(A.stellen.length, 0, q); assert.equal(A.pfad_m, 0, q);
  }
});

test("Ohne Route oder ohne Profil: leere Antwort, nie ein Fehler", () => {
  for (const x of [null, undefined, {}, { segs: [] }]) {
    const A = RT.mtbAnstiege(x);
    assert.equal(A.stellen.length, 0); assert.equal(A.fahrbar, true); assert.equal(A.tragen_m, 0);
  }
});

test("Sperrpunkte: mitten auf der Stelle (lange Stellen zwei), Radius 20 m, nicht in der Nähe der Punkte, höchstens 12", () => {
  const r = strecke([{ m: 300, g: 0.03, tags: FORST }, { m: 600, g: 0.25, tags: PFAD() }, { m: 300, g: 0.03, tags: FORST }]);
  const A = RT.mtbAnstiege(r), st = A.stellen[0];
  const S = RT.mtbSperren(r, A.stellen, { frei: [] });
  assert.equal(S.length, 2); assert.ok(S.every((p) => p.r === 20 && p.d > st.d0 && p.d < st.d1));
  near(S[0].d, st.d0 + st.L / 3, 1); near(S[1].d, st.d0 + (2 * st.L) / 3, 1);
  const nah = RT.mtbSperren(r, A.stellen, { frei: [[S[0].lon, S[0].lat]] });
  assert.equal(nah.length, 1, "ein Punkt innerhalb 80 m eines freien Punktes entfällt");
  const kurz = strecke([{ m: 100, g: 0.03, tags: FORST }, { m: 100, g: 0.25, tags: PFAD() }]);
  assert.equal(RT.mtbSperren(kurz, RT.mtbAnstiege(kurz).stellen).length, 1, "kurze Stelle: ein Punkt");
  const viele = []; for (let i = 0; i < 10; i++) { viele.push({ m: 100, g: 0.03, tags: FORST }, { m: 120, g: 0.25, tags: PFAD() }); }
  const rv = strecke(viele); assert.ok(RT.mtbAnstiege(rv).stellen.length >= 8);
  assert.ok(RT.mtbSperren(rv, RT.mtbAnstiege(rv).stellen).length <= 12);
  assert.equal(RT.nogoParam(S).split("|").length, 2, "geht an BRouter als nogos");
});

test("Bessere Route: weniger Tragen und Schieben gewinnt, Tragen zählt dreifach, ein grosser Umweg gewinnt nie", () => {
  const A = (L, t, s) => ({ L, tragen_m: t, schieben_m: s });
  assert.equal(RT.mtbBesser(A(10000, 400, 0), A(10500, 0, 0), A(10000, 400, 0)), true);
  assert.equal(RT.mtbBesser(A(10000, 0, 300), A(10200, 0, 300), A(10000, 0, 300)), false, "nicht besser");
  assert.equal(RT.mtbBesser(A(10000, 100, 0), A(10000, 0, 250), A(10000, 100, 0)), true, "tragen 300 > schieben 250");
  assert.equal(RT.mtbBesser(A(10000, 100, 0), A(10000, 0, 350), A(10000, 100, 0)), false, "tragen 300 < schieben 350");
  assert.equal(RT.mtbBesser(A(10000, 800, 0), A(18000, 0, 0), A(10000, 800, 0)), false, "mehr als 1,5-fach plus 2 km");
  assert.equal(RT.mtbBesser(A(10000, 800, 0), A(16900, 0, 0), A(10000, 800, 0)), true);
});

test("Echte BRouter-Aufzeichnungen (OSM, ODbL): Prüfung läuft auf MTB und Wandern, Summen stimmen mit den Kennzahlen", () => {
  for (const n of ["brouter_dreieich_mtb.json", "brouter_dreieich_wandern.json", "brouter_dreieich_gravel.json"]) {
    const fx = FX(n), r = RT.buildRoute(fx.antworten.map(RT.parseBRouter), fx.punkte, { sport: fx.sport, engine: fx.engine });
    const A = RT.mtbAnstiege(r), K = RT.trailKennzahlen(r);
    assert.ok(isFinite(A.pfad_m) && A.pfad_m <= K.L + 1, n);
    near(A.pfad_m, K.trail_m - 0, K.L * 0.02 + 40, n + ": Pfadanteil wie trailKennzahlen");
    assert.ok(A.tragen_m + A.schieben_m <= A.pfad_m + 1, n);
    near(A.abfahrt.belegt_m + A.abfahrt.ohne_beleg_m + A.abfahrt.zu_schwer_m, A.abfahrt.pfad_m, 1e-6, n);
    for (const s of A.stellen) { assert.ok(s.d0 >= 0 && s.d1 <= r.L + 1 && s.d1 > s.d0 && s.auf >= RT.MTB_ANSTIEG.min_hm, n); assert.ok(["schieben", "tragen"].includes(s.art)); }
  }
});

test("Verdrahtung: Umfahrung nur bei MTB mit «Singletrails bevorzugen», Fehler ändern die Route nicht, Hinweis im MTB-Feld", () => {
  const u = R("js/routen-ui.js");
  assert.match(u, /async function mtbKorrigieren\(x, ep, vias, hand, my\)/);
  assert.match(u, /!vs && ST\.sport === "mtb" && \("trail" in ST\.opts \? ST\.opts\.trail : true\)\) \{ try \{ await mtbKorrigieren\(res\[0\], ep, vias, hand, my\); \} catch \(e\) \{ console\.error\(e\); \} \}/);
  assert.match(u, /if \(x\.mtbKorrektur\) r\.mtbKorrektur = x\.mtbKorrektur;/);
  assert.match(u, /function mtbHinweis\(\)/);
  assert.match(u, /nogos: RT\.nogoParam\(sperren\)/);
  assert.match(u, /RT\.mtbBesser\(beste\.A, A, A0\)/);
  assert.match(u, /MTB_ANSTIEG\.runden/);
  assert.ok((u.match(/box\.innerHTML = hin \+/g) || []).length === 3, "in allen drei Zuständen des MTB-Felds");
});

test("Dokumentation und Zwischenspeicher: V9.90.3 in Änderungsliste, offenen Punkten, Anleitung, Testliste", () => {
  assert.match(R("CHANGELOG.md"), /V9\.90\.3/);
  assert.match(R("docs/offen-nach-v55.md"), /mtb-anstieg-1\.0/);
  assert.match(R("docs/anleitung/karte-routen.md"), /mtb-anstieg-1\.0/);
  assert.match(R("docs/anleitung/dateien.md"), /mtb-anstieg-1\.0/);
  assert.match(R("CLAUDE.md"), /test_v9903/);
  assert.match(R("sw.js"), /notebook-v9(?:903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-2026-12-(?:0[789]|1[01234])/);
});
