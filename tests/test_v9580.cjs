/* V9.58.0 (eigene-spuren-1.0, Karte O3): «Eigenen Spuren folgen». Reine Rechnung in js/route-spuren.js (RSP), Herkunft «spur» in js/route.js,
 * Verdrahtung in js/routen-ui.js. Alle Spuren hier sind erfunden (kleines Raster bei 8.50 / 46.90), keine echten Daten. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const RT = require("../js/route.js");
globalThis.RT = RT;
const RSP = require("../js/route-spuren.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

/* Erfundene Spur: Gerade nach Osten, alle ~50 m ein Punkt (wie die vereinfachten gespeicherten Spuren). 0.00065° Länge ≈ 50 m bei 46.9°N. */
const LAT0 = 46.9, LON0 = 8.5, SCHRITT = 0.00065;
const gerade = (n, dLat) => Array.from({ length: n }, (_, i) => [LON0 + i * SCHRITT, LAT0 + (dLat || 0)]);
const akt = (id, sport, typ, date, coords, name) => ({ id, sport, typ, date, name: name || "Tour " + id, coords });
const meterNord = (m) => m / 110540, meterOst = (m) => m / (Math.cos(LAT0 * Math.PI / 180) * 111320);

test("Kennung eigene-spuren-1.0 (RSP und RT.VERSIONS)", () => {
  assert.equal(RSP.VERSION, "eigene-spuren-1.0"); assert.equal(RT.VERSIONS.spur, "eigene-spuren-1.0"); assert.equal(RSP.ABSTAND, 30);
});

test("Welche Aktivität zu welcher Sportart passt: eng gefasst", () => {
  const P = (sp, s, t) => RSP.passt(sp, { sport: s, typ: t });
  assert.ok(P("skitour", "ski", "Skitouren")); assert.ok(!P("skitour", "ski", "Skifahren"), "Piste ist keine Skitour"); assert.ok(!P("skitour", "ski", "Langl. Freistil"));
  assert.ok(P("wandern", "wandern", "Wandern") && P("wandern", "lauf", "Laufen") && !P("wandern", "wandern", "Bergsteigen") && !P("wandern", "wandern", "Climb"));
  assert.ok(P("laufen", "lauf", "Trail Run") && P("trail", "wandern", "Gehen"));
  assert.ok(P("rennrad", "rad", "Rennrad") && !P("rennrad", "rad", "Mountainbike"), "Mountainbike-Spuren sind kein Weg fürs Rennrad");
  assert.ok(P("mtb", "rad", "Mountainbike") && !P("mtb", "rad", "Rennrad"));
  assert.ok(!P("rennrad", "rad", "Indoor") && !P("rennrad", "schwimm", "Freiwasser") && !P("skitour", "andere", "Skitouren"));
  assert.ok(!P("unbekannt", "rad", "Rennrad"));
});

test("kandidaten: nur passende Sportart, Spur nahe bei den Punkten, neueste zuerst", () => {
  const A = [
    akt("a", "ski", "Skitouren", "2026-01-10", gerade(40)), akt("b", "ski", "Skitouren", "2026-03-02", gerade(40)),
    akt("c", "ski", "Skifahren", "2026-03-03", gerade(40)), akt("d", "ski", "Skitouren", "2026-03-04", gerade(40, 0.5)),       // 55 km weiter nördlich
    akt("e", "ski", "Skitouren", "2026-03-05", null), akt("f", "rad", "Rennrad", "2026-03-06", gerade(40)),
  ];
  const k = RSP.kandidaten(A, "skitour", [[LON0 + 5 * SCHRITT, LAT0], [LON0 + 20 * SCHRITT, LAT0]]);
  assert.deepEqual(k.map((x) => x.id), ["b", "a"]);
  assert.deepEqual(RSP.kandidaten(A, "rennrad", [[LON0, LAT0], [LON0 + 20 * SCHRITT, LAT0]]).map((x) => x.id), ["f"]);
  assert.deepEqual(RSP.kandidaten(A, "gibtsnicht", [[LON0, LAT0]]), []); assert.deepEqual(RSP.kandidaten(A, "skitour", []), []);
});

test("folge: Punkte neben einer Spur (≤ 30 m) → die Linie folgt der Spur", () => {
  const sp = RSP.kandidaten([akt("s1", "ski", "Skitouren", "2026-02-01", gerade(60))], "skitour", [[LON0, LAT0], [LON0 + 40 * SCHRITT, LAT0]]);
  const a = [LON0 + 3 * SCHRITT, LAT0 + meterNord(12)], b = [LON0 + 40 * SCHRITT, LAT0 - meterNord(20)];
  const f = RSP.folge(a, b, sp);
  assert.ok(f.ok, f.grund); assert.equal(f.spur.id, "s1"); assert.equal(f.v, "eigene-spuren-1.0");
  assert.ok(f.snapA > 10 && f.snapA < 14 && f.snapB > 18 && f.snapB < 22, `Abstände ${f.snapA} / ${f.snapB}`);
  const soll = 37 * RT.hav(LON0, LAT0, LON0 + SCHRITT, LAT0);     // 37 Schritte zwischen Punkt 3 und Punkt 40
  assert.ok(Math.abs(f.len - soll) < 5, `Länge ${f.len} ≈ ${soll}`);
  assert.ok(f.pts.length >= 36 && f.pts.length <= 40, "Stützpunkte der Spur dazwischen");
  assert.ok(Math.abs(f.pts[0][1] - LAT0) < 1e-9 && Math.abs(f.pts[f.pts.length - 1][1] - LAT0) < 1e-9, "Linie liegt auf der Spur, nicht auf den Punkten");
});

test("folge: Richtung umgekehrt (Ziel vor Start) gibt dieselbe Linie rückwärts", () => {
  const sp = RSP.kandidaten([akt("s1", "ski", "Skitouren", "2026-02-01", gerade(60))], "skitour", [[LON0, LAT0]]);
  const a = [LON0 + 5 * SCHRITT, LAT0], b = [LON0 + 30 * SCHRITT, LAT0];
  const v = RSP.folge(a, b, sp), r = RSP.folge(b, a, sp);
  assert.ok(v.ok && r.ok);
  assert.equal(v.pts.length, r.pts.length);
  assert.deepEqual(r.pts, v.pts.slice().reverse().map((p) => p));
  assert.ok(Math.abs(r.pts[0][0] - b[0]) < 1e-9 && Math.abs(v.pts[0][0] - a[0]) < 1e-9);
});

test("folge sagt den Grund, nie still: weit weg, eine Seite weit weg, kein Umweg, zu nah", () => {
  const sp = RSP.kandidaten([akt("s1", "ski", "Skitouren", "2026-02-01", gerade(60))], "skitour", [[LON0, LAT0]]);
  const A = [LON0 + 3 * SCHRITT, LAT0], B = [LON0 + 40 * SCHRITT, LAT0];
  let f = RSP.folge([A[0], A[1] + meterNord(80)], B, sp); assert.ok(!f.ok); assert.match(f.grund, /erste[nm] Punkt/);
  f = RSP.folge(A, [B[0], B[1] + meterNord(80)], sp); assert.ok(!f.ok); assert.match(f.grund, /zweiten Punkt/);
  f = RSP.folge(A, B, []); assert.ok(!f.ok); assert.match(f.grund, /keine eigene Spur/);
  f = RSP.folge(A, [A[0] + meterOst(2), A[1]], sp); assert.ok(!f.ok); assert.match(f.grund, /aufeinander/);
  // Punkt genau an der Stelle einer Spur, die dazwischen einen Riesenumweg macht (Hufeisen über 30 km): Umweg-Grenze greift
  const huf = [[LON0, LAT0], [LON0, LAT0 + 0.3], [LON0 + 0.003, LAT0 + 0.3], [LON0 + 0.003, LAT0]];
  const sp2 = RSP.kandidaten([akt("u", "ski", "Skitouren", "2026-02-01", huf)], "skitour", [[LON0, LAT0]]);
  f = RSP.folge([LON0, LAT0], [LON0 + 0.003, LAT0], sp2); assert.ok(!f.ok); assert.match(f.grund, /Umweg/);
});

test("folge: mehrere Spuren – die kürzeste Verbindung gewinnt, bei Gleichstand die neuere", () => {
  const lang = [[LON0, LAT0], [LON0, LAT0 + 0.002], [LON0 + 40 * SCHRITT, LAT0 + 0.002], [LON0 + 40 * SCHRITT, LAT0]];     // Umweg über 220 m Nord
  const A = [akt("alt", "ski", "Skitouren", "2025-01-01", gerade(60)), akt("neu", "ski", "Skitouren", "2026-01-01", gerade(60)), akt("umweg", "ski", "Skitouren", "2026-06-01", lang)];
  const sp = RSP.kandidaten(A, "skitour", [[LON0, LAT0], [LON0 + 40 * SCHRITT, LAT0]]);
  const f = RSP.folge([LON0, LAT0], [LON0 + 40 * SCHRITT, LAT0], sp);
  assert.ok(f.ok); assert.equal(f.spur.id, "neu");
});

test("Spur mit Runde (führt zweimal vorbei): kürzeste Stelle, nicht die ganze Runde", () => {
  const hin = gerade(30), rueck = gerade(30).reverse().map((p) => [p[0], p[1] + meterNord(4)]);
  const rund = hin.concat(rueck);
  const sp = RSP.kandidaten([akt("r", "wandern", "Wandern", "2026-05-05", rund)], "wandern", [[LON0, LAT0]]);
  const f = RSP.folge([LON0 + 5 * SCHRITT, LAT0], [LON0 + 20 * SCHRITT, LAT0], sp);
  assert.ok(f.ok, f.grund); assert.ok(f.len < 15 * 52, `Länge ${f.len} m, nicht die Runde`);
});

test("leg: Anschluss «von Hand» nur über 5 m, die Spur als Herkunft «spur», Merkmale im Abschnitt", () => {
  const sp = RSP.kandidaten([akt("s1", "ski", "Skitouren", "2026-02-01", gerade(60), "Piz Test")], "skitour", [[LON0, LAT0]]);
  const a = [LON0 + 3 * SCHRITT, LAT0 + meterNord(15)], b = [LON0 + 40 * SCHRITT, LAT0 + meterNord(1)];
  const f = RSP.folge(a, b, sp), leg = RSP.leg(a, b, f);
  const q = leg.edges.map((e) => e.quelle);
  assert.deepEqual(q, ["hand", "spur"], "Anschluss bei a (15 m), bei b nur 1 m: kein Anschluss");
  assert.equal(leg.quelle, "spur"); assert.match(leg.props.creator, /eigene Spuren/);
  assert.deepEqual(Object.keys(leg.props.spur).sort(), ["date", "id", "len", "name"]); assert.equal(leg.props.spur.id, "s1");
  // nicht geklappt → gerade Linie von Hand wie bisher
  const g = RSP.leg(a, b, { ok: false, grund: "x" }); assert.deepEqual(g.edges.map((e) => e.quelle), ["hand"]); assert.equal(g.quelle, "hand");
});

test("RT.buildRoute: «spur» zählt als nicht geprüft, quellen.spur, trailKennzahlen, GPX-Beschreibung", () => {
  const sp = RSP.kandidaten([akt("s1", "ski", "Skitouren", "2026-02-01", gerade(60))], "skitour", [[LON0, LAT0]]);
  const a = [LON0 + 2 * SCHRITT, LAT0], b = [LON0 + 40 * SCHRITT, LAT0], leg = RSP.leg(a, b, RSP.folge(a, b, sp));
  leg.coords.forEach((c, i) => { c[2] = 2000 + i * 0.5; });
  const r = RT.buildRoute([leg], [a, b], { sport: "skitour" });
  assert.ok(r.quellen.spur > 1500 && r.quellen.osm === 0 && r.quellen.ski === 0, JSON.stringify(r.quellen));
  assert.ok(r.gezeichnet, "ohne OSM-Weg: gezeichnet, kein Wegnetz-Tab");
  const s = r.segs.find((x) => x.quelle === "spur");
  assert.equal(s.access, "ungeprueft"); assert.equal(s.surface, "hand"); assert.equal(s.way, "hand"); assert.match(s.accessNote, /eigener Spur/);
  assert.equal(r.legs[0].props.spur.id, "s1");
  const K = RT.trailKennzahlen(r); assert.ok(K.spur_m > 1500 && Math.abs(K.hand_m - K.spur_m) < 1e-6, "zählt wie von Hand, mit eigenem Zähler");
  const gpx = RT.toGPX ? RT.toGPX(r, "Test") : null;
  if (gpx) { assert.match(gpx, /eigene Spuren \d+\.\d km \(nicht geprüft\)/); assert.match(gpx, /Skitour/); assert.doesNotMatch(gpx, /Von Hand gezeichnet \(kein Routing\)/); }
});

test("Mischung: Skitourenroute + eigene Spur + von Hand – Herkunft je Stück", () => {
  const sp = RSP.kandidaten([akt("s1", "ski", "Skitouren", "2026-02-01", gerade(60))], "skitour", [[LON0, LAT0]]);
  const a = [LON0 + 2 * SCHRITT, LAT0], b = [LON0 + 30 * SCHRITT, LAT0], c = [LON0 + 30 * SCHRITT, LAT0 + 0.01];
  const l1 = RSP.leg(a, b, RSP.folge(a, b, sp)), l2 = RT.handLeg([b, c]);
  [l1, l2].forEach((l) => l.coords.forEach((p, i) => { p[2] = 2000 + i; }));
  const r = RT.buildRoute([l1, l2], [a, b, c], { sport: "skitour" });
  assert.ok(r.quellen.spur > 1000 && r.quellen.hand > 900, JSON.stringify(r.quellen));
  assert.equal(r.segs.filter((x) => x.quelle === "spur").length, 1);
});

test("RSP.text und datum", () => {
  assert.equal(RSP.datum("2026-03-02"), "2.3.2026"); assert.equal(RSP.datum(""), ""); assert.equal(RSP.datum(undefined), "");
  assert.equal(RSP.text({ date: "2026-03-02", name: "Piz Test" }), "eigene Spur vom 2.3.2026");
  assert.equal(RSP.text({ date: "2026-03-02", name: "Piz Test" }, true), "eigene Spur vom 2.3.2026 («Piz Test»)");
  assert.equal(RSP.text({ date: "", name: "" }, true), "eigene Spur"); assert.equal(RSP.text(null), "eigene Spur");
  assert.match(RSP.text({ date: "2026-03-02", name: "x".repeat(80) }, true), /…»\)$/);
});

test("Rechnung ist rein: kein fetch, kein DOM, nichts wird gesendet", () => {
  const src = R("js/route-spuren.js");
  assert.doesNotMatch(src, /\bfetch\b|XMLHttpRequest|sendBeacon|document\.|window\.|localStorage/);
});

test("Verdrahtung: Skript in index.html und sw.js, Schalter unter «Mehr» (Standard an), Rückfall in buildSkitour und handLegE", () => {
  const h = R("index.html"), u = R("js/routen-ui.js"), sw = R("sw.js");
  const tag = (n) => h.indexOf(`<script src="js/${n}"></script>`);
  assert.ok(tag("route-spuren.js") > tag("route.js") && tag("route.js") >= 0 && tag("route-spuren.js") < tag("routen-ui.js"), "Reihenfolge: nach route.js, vor routen-ui.js");
  assert.match(sw, /"js\/route-spuren\.js"/); assert.match(sw, /const CACHE = "notebook-v9(?:580-eigene-spuren|590-alltags-puls|591-ro-warnung|600-wetter-wind|610-zone-stufe|620-stufentest|630-text-diaet|640-tests-automatisch|650-planer-ruhig|660-start-schneller|670-lange-strecken|680-teilen-netz|690-lauftest-wende|700-werte-im-graf|710-nachher-in-aktivitaet|720-abstecher-weg|730-testumfeld|740-plan-layout|750-anpassung-leise|760-wiedereinstieg|770-coach-auto|780-wetter-plan|790-zeitformat-enduco|800-roboter|810-woche-start|820-quellen-schrift|830-bib-flaeche|850-einheit-roboter|860-plan-einheit|880-heute-schalter|883-brouter-bremse|884-bremse-watchdog|890-plan-anpassung|891-saison-danach|892-skitour-anschluss|900-trainingslager|901-profilbild|902-rennen|903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-/);
  assert.match(u, /S\.get\("spuren", true\) !== false/, "Standard an"); assert.match(u, /id="rp-spuren"/); assert.match(u, /id="rp-sp-sw"/);
  assert.match(u, /spOk = !!\(sp && sp\.ok\)/, "Skitour: nur wo keine Skitourenroute trägt"); assert.match(u, /const sp = spurFolgen\(a, b\), ok = !!\(sp && sp\.ok\);/);
  assert.match(u, /sg\.quelle === "hand" \|\| sg\.quelle === "spur"/, "gestrichelt wie von Hand");
  assert.doesNotMatch(R("js/route-spuren.js"), /ST\.manual/, "gerade Linie global bleibt unberührt");
});

test("Echte BRouter-Antwort bleibt unberührt: ohne «spur» keine Änderung an quellen/Kennzahlen", () => {
  const leg = RT.handLeg([[LON0, LAT0], [LON0 + 0.01, LAT0]]); leg.coords.forEach((p) => { p[2] = 1000; });
  const r = RT.buildRoute([leg], [[LON0, LAT0], [LON0 + 0.01, LAT0]], { sport: "wandern" });
  assert.equal(r.quellen.spur, 0); assert.ok(r.quellen.hand > 700);
  assert.equal(RT.trailKennzahlen(r).spur_m, 0);
});
