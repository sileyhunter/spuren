// V9.99.7 Training Status (status-verlauf-1.0), Silas 9.12.2026: «du kannst weiterbauen» – Blatt mit Verlauf über 1M/3M/6M/1J, Stufenfarben, Tage je Zustand, Sportfilter. Alle Werte erfunden.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const SV = require("../js/status-verlauf.js");
const FK = require("../js/formkurve.js");
const V78 = require("../js/v78.js");

const HEUTE = "2026-12-09";
const tage = (von, n) => Array.from({ length: n }, (_, i) => FK.addDays(von, i));
/** Eine Einheit je Tag mit gleicher Last, Sportart wechselnd oder fest. */
const acts = (von, n, tss, sport) => tage(von, n).map((d, i) => ({ date: d, sport: typeof sport === "function" ? sport(i) : sport || "rad", tss }));

test("Reihe: endet gestern, hat genau so viele Tage wie der Zeitraum, älteste zuerst", () => {
  const A = acts("2026-01-01", 340, 100);
  for (const [k, n] of [["1M", 30], ["3M", 91], ["6M", 182], ["1J", 365]]) assert.equal(SV.ZEITRAEUME.find((z) => z[0] === k)[1], n);
  const r = SV.reihe(A, HEUTE, 30);
  assert.equal(r.length, 30);
  assert.equal(r[29].date, "2026-12-08", "bis gestern: die Einheiten von heute zählen ab morgen früh");
  assert.equal(r[0].date, "2026-11-09");
  assert.deepEqual(SV.reihe([], HEUTE, 30), []);
  assert.deepEqual(SV.reihe(A, HEUTE, 0), []);
});

test("Tage vor den ersten Einheiten und Tage mit Fitness unter 1 haben keinen Wert; die Achse bleibt voll", () => {
  const A = acts("2026-12-01", 8, 100);   // erste Einheit 1.12., der Zeitraum 1M beginnt am 9.11.
  const r = SV.reihe(A, HEUTE, 30);
  assert.equal(r.length, 30);
  assert.ok(r.slice(0, 22).every((x) => x.wert === null && x.stufe === null), "vor 1.12. leer");
  assert.ok(r.slice(22).every((x) => typeof x.wert === "number"), "ab 1.12. mit Wert");
  assert.ok(SV.reihe([{ date: "2026-12-05", sport: "rad", tss: 10 }], HEUTE, 30).every((x) => x.wert === null), "eine winzige Einheit: Fitness bleibt unter 1");
  assert.equal(SV.stand(SV.reihe([{ date: "2026-12-05", sport: "rad", tss: 10 }], HEUTE, 30)), null);
});

test("Stufen wie im Kalender: unter 0,8 wenig Last, bis 1,3 üblich, bis 1,5 hoch, darüber sehr hoch", () => {
  assert.deepEqual([0.79, 0.8, 1.29, 1.3, 1.49, 1.5, 2.4].map((w) => V78.stufe(w).k), ["wenig", "ueblich", "ueblich", "hoch", "hoch", "sehr", "sehr"]);
  assert.deepEqual(SV.grenzen().map((g) => g.grenze), ["unter 0,8", "0,8 bis 1,3", "1,3 bis 1,5", "über 1,5"]);
  assert.deepEqual(SV.grenzen().map((g) => g.text), ["wenig Last", "üblich", "hoch", "sehr hoch"]);
});

test("Gleichmässige Last auf lange Sicht ergibt Status um 1,0 (üblich); Ruhe nach hartem Block sinkt unter 0,8", () => {
  const gleich = SV.reihe(acts("2026-01-01", 342, 100), HEUTE, 30);   // Einheiten bis einschliesslich 8.12. (gestern)
  const s = SV.stand(gleich);
  assert.ok(s.wert >= 0.99 && s.wert <= 1.02 && s.stufe === "ueblich", JSON.stringify(s));
  // 100 Tage mit Last, dann 20 Tage Pause bis gestern
  const pause = SV.reihe(acts("2026-08-01", 100, 100), HEUTE, 14);
  assert.equal(SV.stand(pause).stufe, "wenig");
  assert.ok(SV.stand(pause).wert < 0.8);
});

test("Dieselbe Zahl wie Kalender und Tagesblatt: letzter Wert = Ermüdung ÷ Fitness zu Tagesbeginn (FK.pmcMorgen)", () => {
  const A = acts("2026-03-01", 250, 80, (i) => (i % 3 === 0 ? "lauf" : "rad")).filter((a, i) => i % 5 !== 4);
  const P = FK.pmc(FK.dailyLoad(A), "2026-03-01", HEUTE), M = FK.pmcMorgen(P, HEUTE);
  assert.equal(SV.stand(SV.reihe(A, HEUTE, 91)).wert, V78.status(M.fitness, M.ermuedung));
});

test("Sportfilter: nur die Last der gewählten Sportart; ohne Einheiten dieser Sportart kein Wert", () => {
  const A = acts("2026-06-01", 190, 100, (i) => (i % 2 ? "rad" : "lauf"));
  const alle = SV.stand(SV.reihe(A, HEUTE, 30)), rad = SV.stand(SV.reihe(A, HEUTE, 30, "rad")), lauf = SV.stand(SV.reihe(A, HEUTE, 30, "lauf"));
  assert.ok(alle && rad && lauf);
  assert.notEqual(alle.wert, rad.wert);
  assert.equal(SV.stand(SV.reihe(A, HEUTE, 30, "schwimm")), null, "kein Schwimmen → kein Wert");
  assert.ok(SV.reihe(A, HEUTE, 30, "schwimm").every((x) => x.wert === null));
  assert.deepEqual([...SV.lasten(A, "rad").values()].every((v) => v === 100), true);
  assert.equal(SV.lasten(A, "schwimm").size, 0);
  assert.deepEqual(SV.SPORTEN, ["rad", "lauf", "schwimm"]);
});

test("Tage je Zustand: Prozent in ganzen Zahlen, Summe immer genau 100 (Rest an die grössten Brüche), ohne Werte alles 0", () => {
  const mk = (stufen) => stufen.map((k, i) => ({ date: "2026-12-0" + (i + 1), wert: k ? 1 : null, stufe: k }));
  const drei = SV.tageJeStufe(mk(["wenig", "ueblich", "sehr"]));
  assert.deepEqual(drei.map((x) => x.tage), [1, 1, 0, 1].map((v, i) => [1, 1, 0, 1][i]));
  assert.equal(drei.reduce((s, x) => s + x.pct, 0), 100);
  for (const n of [1, 2, 3, 7, 13, 91, 365]) {
    const L = Array.from({ length: n }, (_, i) => ["wenig", "ueblich", "ueblich", "hoch", "sehr"][(i * 7) % 5]);
    assert.equal(SV.tageJeStufe(mk(L)).reduce((s, x) => s + x.pct, 0), 100, "Summe bei n=" + n);
  }
  const leer = SV.tageJeStufe(mk([null, null]));
  assert.deepEqual(leer.map((x) => [x.tage, x.pct]), [[0, 0], [0, 0], [0, 0], [0, 0]]);
  assert.deepEqual(SV.tageJeStufe(mk(["ueblich", "ueblich"])).map((x) => x.pct), [0, 100, 0, 0]);
  assert.deepEqual(SV.tageJeStufe([]).map((x) => x.pct), [0, 0, 0, 0]);
});

test("Linie: Stücke nach Stufe, Lücken ohne Wert unterbrechen, Koordinaten innerhalb der Fläche", () => {
  const w = (wert) => ({ date: "x", wert, stufe: wert == null ? null : V78.stufe(wert).k });
  const R2 = [w(0.5), w(0.9), w(1.0), w(null), w(1.4), w(1.45), w(1.6), w(2.5)];
  const P = SV.pfade(R2, 100, 50);
  assert.deepEqual(P.map((p) => p.k), ["ueblich", "hoch", "sehr"], "ein Stück je zusammenhängender Strecke gleicher Stufe (Farbe = Stufe des späteren Punkts)");
  for (const p of P) for (const [x, y] of [...p.d.matchAll(/(-?\d+\.?\d*),(-?\d+\.?\d*)/g)].map((m) => [+m[1], +m[2]])) { assert.ok(x >= 0 && x <= 100, "x " + x); assert.ok(y >= 0 && y <= 50, "y " + y); }
  assert.equal(SV.hoehe(0), 0); assert.equal(SV.hoehe(1), 0.5); assert.equal(SV.hoehe(2), 1); assert.equal(SV.hoehe(9), 1); assert.equal(SV.hoehe(null), null);
  assert.deepEqual([SV.breite(0, 5), SV.breite(4, 5), SV.breite(0, 1)], [0, 1, 0.5]);
  assert.deepEqual(SV.pfade([w(1)], 100, 50), [], "ein Punkt allein ergibt keine Linie");
});

test("Achse, Auswahl per Ziehen und Pfeiltasten", () => {
  const R2 = SV.reihe(acts("2026-01-01", 340, 100), HEUTE, 91);
  const A = SV.achse(R2, 4);
  assert.equal(A.length, 4);
  assert.deepEqual([A[0].i, A[3].i], [0, 90]);
  assert.equal(A[0].date, R2[0].date);
  assert.equal(SV.naechster(R2, 0), 0); assert.equal(SV.naechster(R2, 1), 90); assert.equal(SV.naechster(R2, 0.5), 45);
  assert.equal(SV.naechster(R2, -3), 0); assert.equal(SV.naechster(R2, 7), 90); assert.equal(SV.naechster([], 0.5), null);
  const mitLuecke = [{ wert: null }, { wert: 1 }, { wert: null }, { wert: null }, { wert: 1.2 }];
  assert.equal(SV.naechsterMitWert(mitLuecke, 1, 1), 4); assert.equal(SV.naechsterMitWert(mitLuecke, 4, -1), 1); assert.equal(SV.naechsterMitWert(mitLuecke, 4, 1), null);
});

test("Einbindung: Skripte nach v78-ui.js, Service Worker kennt beide Dateien, Cache nachgeführt", () => {
  const h = R("index.html");
  const i78 = h.indexOf('<script src="js/v78-ui.js"></script>'), a = h.indexOf('<script src="js/status-verlauf.js"></script>'), b = h.indexOf('<script src="js/status-verlauf-ui.js"></script>');
  assert.ok(i78 > 0 && a > i78 && b > a, "Reihenfolge: formkurve/v78 vor status-verlauf, UI danach");
  assert.ok(h.indexOf('<script src="js/formkurve.js"></script>') < a);
  const sw = R("sw.js");
  assert.ok(sw.includes('"js/status-verlauf.js", "js/status-verlauf-ui.js"'));
  assert.match(sw, /const CACHE = "notebook-v99(?:97-status-verlauf|98-trainingsdaten|99-rennen-verlauf|910-vergleich-enduco|911-rennen-ueberlagerung|912-status-aendern|913-krank-optik|914-planliste|915-rennen-offiziell|917-wochenart-lager|918-coach-fragt|919-ergebnis-liste|920-kopf-klein|921-urlaub|922-einstellungen|923-profil-kopf|924-plan-ort|925-krank-rueckkehr|926-krank-hinweis|927-coach-ueberschuss|928-krank-zyklus|929-coach-genau|930-coach-bild|931-intensitaet|932-ergebnis-bild|933-laktat|934-zyklus-mind|935-umbruch|936-erholung|937-phasenblatt|938-entwicklung|939-planunter|940-umfang|941-heute-enduco|942-reaktionen-ausdauer|943-analyse-grafik|944-profil-liste|945-profil-blaetter|946-rennen-schritte|947-optionen-heute|948-historie|949-rennen-schwimmen|950-laktat-karte|951-bestleistungen|952-schrift-enduco|953-koerper|954-tagebuch|955-karte-einfach|956-plan-qualitaet|957-status-blatt|958-kalender-karten|959-planvergleich|960-einheit-planen|961-technik|962-trainingsdaten|963-plan|964-abschluss|965-karte-bedienung|966-checkin|967-zahlen|968-monitoring|969-planer-reiter|970-analyse|971-karte-skitour-text|972-effizienz|973-wissen-links|974-karte-zaehlung)-2026-12-(?:09|1[01234])"/);
  assert.ok(R("demo.html").includes('<script src="js/status-verlauf-ui.js"></script>'), "Demo neu erzeugt (tools/make_demo.py)");
});

test("Oberfläche: Karte in der Analyse, Blatt mit Zeitraum, Linie, Ziehen, Sportfilter, Tage je Zustand; Link in «Optionen für heute»", () => {
  const u = R("js/status-verlauf-ui.js");
  for (const s of ["U.kartenInhalt = function", "U.blatt = function", 'data-sv-zr="', 'data-sv-w="', "U.sportWahl = function", "Tage je Zustand", "Auswahl zurücksetzen", "Zu Tagesbeginn", 'class="sv-plot" tabindex="0"', "pointerdown", "pointermove", "ArrowLeft", "setPointerCapture",
    "von ${n} Tagen mit Wert", "kein medizinisches Mass", 'V59().blatt("status-verlauf"']) assert.ok(u.includes(s), s);
  assert.match(u, /e\.key === "Escape" && S\.sel != null/, "Esc ohne Auswahl schliesst das Blatt wie überall");
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(u.replace(/&#39;/g, "")), "keine festen Farben im Skript, nur Variablen");
  assert.ok(!/enduco/i.test(u.replace(/\/\*[\s\S]*?\*\//g, "")), "keine enduco-Texte im Code");
  assert.deepEqual([...u.matchAll(/(wenig|ueblich|hoch|sehr): "(--[a-z-]+)"/g)].map((m) => m[2]), ["--info", "--good", "--warn", "--bad"]);
  const a = R("js/v7-ui.js");
  assert.match(a, /karte\("statusverlauf", "status", "Training Status", SVUI\.kartenKompakt\(FS\), "v7-halb"\)/);   // V9.99.13: schmale Karte neben «Check-in»
  assert.match(a, /if \(b\.dataset\.ziel === "statusverlauf"\) \{ if \(window\.SVUI\) SVUI\.blatt\(\{ sport: FS \}\); return; \}/);
  const o = R("js/v6-heute.js");
  assert.match(o, /akt\.splice\(2, 0, \["status", "Training Status", "Verlauf über Monate, Tage je Zustand", "statusverlauf"\]\)/);
  assert.match(o, /if \(a === "statusverlauf"\) \{ window\.SVUI\.blatt\(\{ zurueck: \(\) => H\.optionen\(\) \}\); return; \}/);
});

test("CSS: nur Variablen, kein .sub, alle Klassen des Blatts vorhanden; Bewegung nur ohne «Bewegung reduzieren»", () => {
  const c = R("css/v6.css"), t = c.slice(c.indexOf("V9.99.7 status-verlauf-1.0"));
  for (const k of [".sv-nav", ".sv-pfeil", ".sv-kopf", ".sv-kz", ".sv-bel", ".sv-chip", ".sv-plot", ".sv-bg", ".sv-band", ".sv-b-wenig", ".sv-b-sehr", ".sv-gitter", ".sv-lin", ".sv-l-ueblich", ".sv-mark", ".sv-pt", ".sv-ax", ".sv-liste", ".sv-zeile", ".sv-erkl", ".sv-fuss", ".sv-pille", ".sv-sw", ".sv-mini", ".sv-wort"]) assert.ok(t.includes(k), k);
  const ohne = t.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(ohne), "keine festen Farben");
  assert.ok(!/rgba?\(/.test(ohne), "kein rgba");
  assert.ok(!/\.sub\b/.test(ohne), "keine Klasse .sub (Test V9.45.0)");
  assert.match(ohne, /\.sv-plot \{[^}]*touch-action: pan-y/, "senkrecht wischen bleibt, waagrecht gehört dem Diagramm");
  assert.match(ohne, /@media \(prefers-reduced-motion: no-preference\) \{ \.sv-pt, \.sv-mark \{ transition/);
});
