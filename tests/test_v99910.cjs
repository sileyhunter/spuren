// V9.99.10 Vergleich mit den enduco-Bildern (Silas 10.12.2026: «du kannst das was du gemacht hast durchchecken mit dem Roboter und direkt mit den enduco Screenshots vergleichen»):
// Blätter «Trainingsdaten» und «Training Status» im Aufbau angeglichen – Kurve statt Balken, Pfeile, Kennzahlen, Sportart über Auswahlblatt, weisse Pille unten.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const TD = require("../js/trainingsdaten.js");

/** Alle Zahlenpaare «x,y» eines Pfads. */
const paare = (d) => [...d.matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)].map((m) => [+m[1], +m[2]]);

test("Kurve: ohne Punkte leer, ein Punkt nur «M», Anfang und Ende sind die ersten und letzten Punkte", () => {
  assert.equal(TD.glatt([]), "");
  assert.equal(TD.glatt(null), "");
  assert.equal(TD.glatt([[5, 7]]), "M5,7");
  const P = [[0, 10], [10, 40], [20, 15], [30, 15], [40, 60]], d = TD.glatt(P), p = paare(d);
  assert.match(d, /^M0,10 C/);
  assert.deepEqual(p[0], [0, 10]);
  assert.deepEqual(p[p.length - 1], [40, 60]);
  assert.equal((d.match(/ C/g) || []).length, P.length - 1, "ein Bogen je Abschnitt");
});

test("Kurve: monoton – schwingt nie über oder unter die Werte (also nie unter 0 bei lauter Werten ≥ 0)", () => {
  const werte = [0, 0, 30, 5, 0, 0, 80, 79, 10, 0, 45, 0, 0, 100, 3];
  const P = werte.map((v, i) => [i * 7, 100 - v]);
  const ys = paare(TD.glatt(P)).map((x) => x[1]);
  assert.ok(Math.max(...ys) <= 100 + 1e-9, "nie unter die Null-Linie");
  assert.ok(Math.min(...ys) >= 0 - 1e-9, "nie über den höchsten Wert");
  // zwischen zwei gleich hohen Punkten bleibt die Kurve waagrecht
  const flach = paare(TD.glatt([[0, 50], [10, 50], [20, 50]])).map((x) => x[1]);
  assert.ok(flach.every((y) => y === 50), "gleiche Werte bleiben auf einer Linie");
  // Rundung: höchstens zwei Nachkommastellen
  assert.ok(!/\d\.\d{3,}/.test(TD.glatt(P)));
});

test("Mitte eines Punkts, Achsenpunkte: etwa sechs, gleicher Abstand, der erste immer dabei", () => {
  assert.equal(TD.mitte(0, 4), 0.125); assert.equal(TD.mitte(3, 4), 0.875); assert.equal(TD.mitte(0, 0), 0.5);
  assert.deepEqual(TD.achse(13, 6), [0, 3, 6, 9, 12]);
  assert.deepEqual(TD.achse(30, 6), [0, 5, 10, 15, 20, 25]);
  assert.deepEqual(TD.achse(52, 6), [0, 9, 18, 27, 36, 45]);
  assert.deepEqual(TD.achse(1, 6), [0]);
  assert.deepEqual(TD.achse(0, 6), []);
  for (const n of [5, 13, 26, 30, 52]) { const a = TD.achse(n, 6); assert.ok(a.length >= 3 && a.length <= 7, `${n}: ${a}`); }
});

test("Kennzahlen: Distanz, Zeit, Höhenmeter, Last in dieser Reihenfolge; Rechnung der Summen unverändert", () => {
  assert.deepEqual(TD.METRIKEN.map((m) => m[0]), ["km", "s", "hm", "tl"]);
  assert.equal(TD.VERSION, "trainingsdaten-1.1");
  const F = TD.fenster("2026-12-09", "3M", 0), B = TD.balken([{ date: "2026-12-08", sport: "rad", mv: 3600, km: 30, hm: 200, tss: 60 }], F, "");
  const T = TD.summe(B);
  assert.deepEqual([T.s, T.km, T.hm, T.tl, T.n], [3600, 30, 200, 60, 1]);
});

test("Blatt «Training Status»: kein Symbol, keine Einleitung oben, ‹ › verschieben, Kopf mit Ermüdung und Fitness, schlichte Liste, Erklärung unten, Sportart unten", () => {
  const u = R("js/status-verlauf-ui.js");
  for (const s of ['<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">Training Status</h2></div>', "versatz", 'data-sv-nav="', "Früherer Zeitraum", "Späterer Zeitraum", "Ermüdung (7 Tage)", "Fitness (42 Tage)", 'class="sv-bel"',
    'class="sv-gitter"', "So liest du den Status", 'data-sv="sport"', 'data-sv="reset"', "U.sportWahl = function", "U.sportKnopf", 'class="sv-fuss-slot"', "sv-pille"]) assert.ok(u.includes(s), s);
  assert.ok(!u.includes('class="sv-intro"') && !u.includes('W.icon("status", 34)'), "kein Symbol, keine Einleitung oben");
  assert.ok(!/data-sv-sp=/.test(u), "keine Sport-Chips im Inhalt mehr");
  assert.match(u, /zurueck: \(k\) => U\.blatt\(\{ sport: k, zrKey: S\.zr, versatz: S\.versatz, zurueck: o\.zurueck \}\)/, "nach der Auswahl öffnet dasselbe Blatt mit Zeitraum und Verschiebung");
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(u.replace(/&#39;/g, "")), "keine festen Farben im Skript");
  assert.ok(!/enduco/i.test(u.replace(/\/\*[\s\S]*?\*\//g, "")), "keine enduco-Texte im Code");
});

test("Sportart-Blatt: Alle Sportarten, Radfahren, Laufen, Schwimmen; gewählte mit Haken; Zurück gibt die bisherige zurück; Titel nur für Screenreader", () => {
  const u = R("js/status-verlauf-ui.js");
  assert.match(u, /const FILTER = \[\["", "Alle Sportarten"\], \["rad", "Radfahren"\], \["lauf", "Laufen"\], \["schwimm", "Schwimmen"\]\];/);
  for (const s of ['V59().blatt("sport-wahl"', 'role="radiogroup"', 'role="radio"', "aria-checked=", 'class="sr-only"', "data-sv-w=", 'W.icon("haken", 16)', "fertig(akt)"]) assert.ok(u.includes(s), s);
  const c = R("css/v6.css");
  for (const k of [".sv-sw-liste", ".sv-sw ", ".sv-sw-i", ".sv-sw-h", ".sv-pille", ".sv-fuss-slot", ".td-fuss-slot"]) assert.ok(c.includes(k), k);
});

test("Blatt «Trainingsdaten»: Kurve mit Fläche, Punkten und Fadenkreuz, Kennzahlen über der Kurve, Sportart über dasselbe Auswahlblatt", () => {
  const u = R("js/trainingsdaten-ui.js");
  for (const s of ["TD().glatt(xy)", 'class="td-flaeche"', 'class="td-linie"', 'class="td-pkt"', "td-sel", "TD().mitte(", "TD().achse(n, 6)", "window.SVUI", "SU.sportWahl", "SU.sportKnopf", 'data-td="sport"', 'data-td="reset"', "td-hinweis",
    "td-dicht", 'class="td-fuss-slot"']) assert.ok(u.includes(s), s);
  assert.ok(!u.includes('class="td-intro"') && !u.includes('W.icon("kalender", 34)'), "kein Symbol, keine Einleitung oben");
  assert.ok(!/td-r"|td-farben|td-kreis|td-sport|data-td-sp=/.test(u), "keine Balken, Legende, Kreise und Sport-Chips mehr");
  const i = (s) => u.indexOf(s);
  assert.ok(i('class="td-kz-liste"') < i('class="td-plot'), "Kennzahlen stehen über der Kurve");
  assert.match(u, /zurueck: \(k\) => U\.blatt\(\{ sport: k, zrKey: S\.zr, metrik: S\.m, versatz: S\.versatz, zurueck: o\.zurueck, detail: o\.detail \}\)/);
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(u.replace(/&#39;/g, "")), "keine festen Farben im Skript");
});

test("CSS (V9.99.10): Pfeile mit Rand beziehungsweise grau gefüllt, getönte gewählte Kennzahl mit Rückfall, Kurve und Punkte aus Variablen, Pille weiss", () => {
  const c = R("css/v6.css"), t = c.slice(c.indexOf("V9.99.7 status-verlauf-1.0")), ohne = t.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(ohne, /\.td-pfeil:disabled \{[^}]*background: var\(--btn-back\)/);
  assert.match(ohne, /\.sv-pfeil:disabled \{[^}]*background: var\(--btn-back\)/);
  assert.match(ohne, /\.td-kz\[aria-pressed="true"\] \{ background: var\(--surface-2\); background: color-mix\(in srgb, var\(--sleep\) 20%, var\(--surface-2\)\); \}/);
  assert.match(ohne, /\.td-linie \{[^}]*stroke: var\(--sleep\)[^}]*vector-effect: non-scaling-stroke/);
  assert.match(ohne, /\.td-flaeche \{[^}]*fill: var\(--sleep\)/);
  assert.match(ohne, /\.td-yl \{[^}]*left: 100%/, "Achsenzahlen rechts ausserhalb des Rahmens");
  assert.match(ohne, /\.td-plot \{[^}]*margin: 4px 36px 0 2px/);
  assert.match(ohne, /\.sv-zr \{[^}]*width: 100%/); assert.match(ohne, /\.td-zr \{[^}]*width: 100%/);
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(ohne) && !/rgba?\(/.test(ohne), "keine festen Farben");
  assert.ok(!/[;{]\s*inset:\s/.test(ohne), "kein inset (Safari 14.1)");
  assert.ok(!/\.sub\b/.test(ohne), "keine Klasse .sub (Test V9.45.0)");
});

test("Dienste: Cache-Name, CHANGELOG, offene Punkte, Dateiliste", () => {
  assert.match(R("sw.js"), /const CACHE = "notebook-v99(?:910-vergleich-enduco|911-rennen-ueberlagerung|912-status-aendern|913-krank-optik|914-planliste|915-rennen-offiziell|917-wochenart-lager|918-coach-fragt|919-ergebnis-liste|920-kopf-klein|921-urlaub|922-einstellungen|923-profil-kopf|924-plan-ort|925-krank-rueckkehr|926-krank-hinweis|927-coach-ueberschuss|928-krank-zyklus|929-coach-genau|930-coach-bild|931-intensitaet|932-ergebnis-bild|933-laktat|934-zyklus-mind|935-umbruch|936-erholung|937-phasenblatt|938-entwicklung|939-planunter|940-umfang|941-heute-enduco|942-reaktionen-ausdauer|943-analyse-grafik|944-profil-liste|945-profil-blaetter|946-rennen-schritte|947-optionen-heute|948-historie|949-rennen-schwimmen|950-laktat-karte|951-bestleistungen|952-schrift-enduco|953-koerper|954-tagebuch|955-karte-einfach|956-plan-qualitaet|957-status-blatt|958-kalender-karten|959-planvergleich|960-einheit-planen|961-technik|962-trainingsdaten|963-plan|964-abschluss|965-karte-bedienung|966-checkin|967-zahlen|968-monitoring|969-planer-reiter|970-analyse|971-karte-skitour-text|972-effizienz|973-wissen-links|974-karte-zaehlung)-2026-12-(?:09|1[01234])"/);
  assert.match(R("CHANGELOG.md"), /\n## V9\.99\.10 · 10\.12\.2026 · Vergleich mit den enduco-Bildern/);
  assert.match(R("docs/offen-nach-v55.md"), /\n320\. \*\*V9\.99\.10 /);
  assert.match(R("docs/anleitung/dateien.md"), /\*\*V9\.99\.10 \(Vergleich/);
});
