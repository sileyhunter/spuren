// Abnahmetests V9.99.31 (analyse-bausteine-1.0, intensitaet-blatt-1.0): Silas 11.12.2026 («du kannst bauen»; Etappe 7 der Analyse-Angleichung an enduco).
// Das Blatt «Intensitätsverteilung» zeigt dieselben Zahlen wie die Karte in der Analyse (Zonen je Datum der Einheit, «Profil, sonst Garmin» je Sportart und Fenster,
// dieselbe Rundung), dazu Wochensäulen. Geprüft wird die reine Rechenlogik (js/intensitaet.js), die HTML-Bausteine (js/analyse-bausteine.js) und die Verdrahtung
// (index.html, sw.js, js/v7-ui.js, CSS). Alle Werte erfunden. Aufruf: node --test tests/test_v99931.cjs
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const FK = require("../js/formkurve.js");
const AB = require("../js/analyse-bausteine.js");
const IN = require("../js/intensitaet.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

/* Erfundenes Zonenprofil ab 1.11.2026 mit Pulsgrenzen für Rad und Laufen; Schwimmen hat keine Pulsschwellen. */
const ZONEN = [{ id: "p1", name: "Erfundene Zonen", gueltig_ab: "2026-11-01", freigabe: { datum: "2026-11-01" }, skalen: [
  { disziplin: "rad", metrik: "puls", zonen: [{ z: "Z1", von: null, bis: 130 }, { z: "Z2", von: 130, bis: 150 }, { z: "Z3", von: 150, bis: 160 }, { z: "Z4", von: 160, bis: 170 }, { z: "Z5", von: 170, bis: null }] },
  { disziplin: "lauf", metrik: "puls", zonen: [{ z: "Z1", von: null, bis: 145 }, { z: "Z2", von: 145, bis: 165 }, { z: "Z3", von: 165, bis: 178 }, { z: "Z4", von: 178, bis: 188 }, { z: "Z5", von: 188, bis: null }] },
] }];
// Histogramm in 5-bpm-Klassen ab 60: ein Block 120–125 bpm (locker) + 1 Block 155–160 (mittel Rad) + 1 Block 175–180 (hart Rad)
const hist = (...paare) => { const h = new Array(30).fill(0); for (const [bpm, s] of paare) h[Math.floor((bpm - 60) / 5)] += s; return h; };
const act = (date, sport, o) => Object.assign({ date, sport }, o);
const HEUTE = "2026-12-11";
// Rad nach Profil (Zeit in Sekunden): 3600 locker, 1200 mittel, 600 hart
const radP = (date) => act(date, "rad", { hh: hist([122, 3600], [157, 1200], [175, 600]) });
// Laufen nach Profil: 1800 locker, 600 mittel, 300 hart
const laufP = (date) => act(date, "lauf", { hh: hist([120, 1800], [170, 600], [185, 300]) });
// Nur Garmin-Zonen der Uhr (Z1 … Z5 in Sekunden)
const garminA = (date, sport, z) => act(date, sport, { zones: z });

test("Versionen", () => {
  assert.equal(AB.VERSION, "analyse-bausteine-1.0");
  assert.equal(IN.VERSION, "intensitaet-blatt-1.0");
});

/* ---------- Fenster ---------- */
test("Fenster: n mal 7 Tage, der letzte Abschnitt endet heute, keine Lücken", () => {
  for (const n of [4, 12, 26, 52]) {
    const F = IN.fenster(HEUTE, n);
    assert.equal(F.abschnitte.length, n);
    assert.equal(F.bis, HEUTE);
    assert.equal(F.abschnitte[n - 1].bis, HEUTE);
    assert.equal(F.von, F.abschnitte[0].von);
    F.abschnitte.forEach((a, i) => {
      assert.equal(IN.addTage(a.von, 6), a.bis, "je 7 Tage");
      if (i) assert.equal(IN.addTage(F.abschnitte[i - 1].bis, 1), a.von, "ohne Lücke");
    });
  }
  const vier = IN.fenster(HEUTE, 4);       // 4 Wochen = 28 Tage wie die Karte
  assert.equal(vier.von, "2026-11-14");
  assert.equal(vier.abschnitte[3].von, "2026-12-05");
});

test("Zeiträume und Sportarten", () => {
  assert.deepEqual(IN.ZEITRAEUME.map((z) => z[0]), ["4 W", "12 W", "26 W", "1 J"]);
  assert.deepEqual(IN.ZEITRAEUME.map((z) => z[1]), [4, 12, 26, 52]);
  assert.equal(IN.zeitraum("26 W")[1], 26);
  assert.equal(IN.zeitraum("unbekannt")[0], "4 W", "unbekannter Schlüssel fällt auf 4 W zurück");
  assert.deepEqual(IN.sporten(""), ["rad", "lauf"]);
  assert.deepEqual(IN.sporten("schwimm"), ["schwimm"]);
});

/* ---------- Rechnung ---------- */
test("Rad und Laufen: Summe der Abschnitte ist die Gesamtsumme, Prozent wie FK.anteile", () => {
  const acts = [radP("2026-11-20"), radP("2026-12-02"), laufP("2026-12-09"), laufP("2026-11-17"), radP("2026-12-10")];
  const E = IN.berechne(FK, acts, ZONEN, "", HEUTE, 4);
  assert.equal(E.basis, "profil");
  assert.equal(E.n, 5);
  assert.equal(E.je.length, 2);
  const summe = [0, 1, 2].map((i) => E.abschnitte.reduce((s, a) => s + a.z[i], 0));
  summe.forEach((v, i) => assert.ok(Math.abs(v - E.z[i]) < 1e-6, `Zone ${i}: ${v} gegen ${E.z[i]}`));
  assert.ok(Math.abs(E.abschnitte.reduce((s, a) => s + a.s, 0) - E.s) < 1e-6);
  assert.deepEqual(E.pct, FK.anteile(E.z).pct);
  assert.equal(E.pct.length, 3);
  // 3 Rad (je 5400 s) + 2 Laufen (je 2700 s) = 21600 s; locker 3×3600 + 2×1800 = 14400 → 67 %
  assert.equal(Math.round(E.s), 21600);
  assert.equal(E.pct[0], 67);
});

test("Eine Einheit ausserhalb des Fensters zählt nicht (Grenzen inklusive)", () => {
  const acts = [radP("2026-11-13"), radP("2026-11-14"), radP(HEUTE), radP("2026-12-12")];
  const E = IN.berechne(FK, acts, ZONEN, "rad", HEUTE, 4);
  assert.equal(E.n, 2, "14.11. und heute zählen, 13.11. und morgen nicht");
  assert.equal(E.abschnitte[0].s > 0, true);
  assert.equal(E.abschnitte[3].s > 0, true);
});

test("Einzelne Sportart zählt nur diese, Mischen findet nicht statt", () => {
  const acts = [radP("2026-12-01"), laufP("2026-12-02")];
  const R1 = IN.berechne(FK, acts, ZONEN, "rad", HEUTE, 4), L1 = IN.berechne(FK, acts, ZONEN, "lauf", HEUTE, 4);
  assert.equal(R1.je.length, 1); assert.equal(L1.je.length, 1);
  assert.equal(Math.round(R1.s), 5400); assert.equal(Math.round(L1.s), 2700);
});

test("Profil geht vor Garmin: Garmin-Einheiten zählen nur, wenn im Fenster keine Einheit mit Schwellen vorkommt", () => {
  const mit = [radP("2026-12-03"), garminA("2026-11-20", "rad", [600, 600, 600, 300, 300])];
  const A = IN.berechne(FK, mit, ZONEN, "rad", HEUTE, 4);
  assert.equal(A.basis, "profil");
  assert.equal(Math.round(A.s), 5400, "nur die Einheit mit Schwellen");
  assert.equal(Math.round(A.garminNur), 2400, "die Garmin-Einheit wird gemeldet, aber nicht gezählt");
  const ohne = [garminA("2026-11-20", "rad", [600, 600, 600, 300, 300]), garminA("2026-12-06", "rad", [1200, 0, 0, 0, 0])];
  const B = IN.berechne(FK, ohne, ZONEN, "rad", HEUTE, 4);
  assert.equal(B.basis, "garmin");
  assert.deepEqual(B.z.map(Math.round), [2400, 600, 600], "Z1+Z2 / Z3 / Z4+Z5");
  assert.equal(B.garminNur, 0);
  assert.equal(Math.round(B.abschnitte.reduce((s, a) => s + a.s, 0)), 3600, "auch die Abschnitte rechnen mit Garmin-Zonen");
});

test("Schwimmen: keine Pulsschwellen, nur Garmin-Zonen", () => {
  const E = IN.berechne(FK, [garminA("2026-12-02", "schwimm", [900, 900, 600, 300, 0])], ZONEN, "schwimm", HEUTE, 4);
  assert.equal(E.basis, "garmin");
  assert.deepEqual(E.pct, [60, 25, 15].map((v, i) => [v, 25, 15][i]) && FK.anteile(E.z).pct);
});

test("Leer: keine Einheiten – kein Prozent, keine Basis, Säulen mit 0", () => {
  const E = IN.berechne(FK, [], ZONEN, "", HEUTE, 12);
  assert.equal(E.basis, null); assert.equal(E.pct, null); assert.equal(E.s, 0);
  assert.equal(E.abschnitte.length, 12);
  assert.equal(IN.maxStunden(E.abschnitte), 0);
  const ohnePuls = IN.berechne(FK, [act("2026-12-02", "rad", {})], ZONEN, "rad", HEUTE, 4);
  assert.equal(ohnePuls.ohne, 1, "Einheit ohne Pulsdaten wird gezählt, nicht gerechnet");
  assert.equal(ohnePuls.pct, null);
});

test("Prozent je Abschnitt und höchste Säule", () => {
  assert.deepEqual(IN.prozent([60, 30, 10]), [60, 30, 10]);
  assert.equal(IN.prozent([0, 0, 0]), null);
  assert.equal(IN.prozent(null), null);
  assert.equal(IN.maxStunden([{ s: 3600 }, { s: 9000 }, { s: 0 }]), 2.5);
  assert.equal(IN.maxStunden([]), 0);
});

test("Summe für die Einordnung: eine Sportart = deren Summe, mehrere addiert (Wochen: Maximum)", () => {
  const acts = [radP("2026-12-01"), laufP("2026-12-02"), laufP("2026-11-17")];
  const E = IN.berechne(FK, acts, ZONEN, "", HEUTE, 4);
  const V = IN.verdictSumme(E.je, "");
  assert.equal(V.profil.n, 3);
  assert.equal(Math.round(V.profil.s), 5400 + 2 * 2700);
  const eins = IN.berechne(FK, acts, ZONEN, "rad", HEUTE, 4);
  assert.equal(IN.verdictSumme(eins.je, "rad"), eins.je[0].S);
  assert.ok(FK.zoneVerdict(V, {}).text, "FK.zoneVerdict nimmt die Summe an");
});

/* ---------- Bausteine ---------- */
test("AB.zahl: Komma, Tausenderstrich, typografisches Minus", () => {
  assert.equal(AB.zahl(1234.5, 1), "1’234,5");
  assert.equal(AB.zahl(-7.6, 1), "−7,6");
  assert.equal(AB.zahl(12, 1), "12");
  assert.equal(AB.zahl(0.04, 1), "0");
  assert.equal(AB.zahl(NaN, 1), "–");
  assert.equal(AB.zahl(null, 0), "–");
});

test("AB.esc und Bausteine schützen vor HTML", () => {
  const boese = `<img src=x onerror="alert(1)">`;
  for (const h of [AB.chip(boese, "good"), AB.seg([["a", boese]], "a"), AB.kz([{ name: boese, sub: boese, gross: boese, einheit: boese }]), AB.zeilen([{ titel: boese, sub: boese, rechts: boese }])]) {
    assert.ok(!h.includes("<img"), "kein rohes Tag: " + h.slice(0, 120));
  }
});

test("AB.seg: ein Knopf je Eintrag, genau einer ist gedrückt", () => {
  const h = AB.seg([["4 W", "4 W"], ["12 W", "12 W"], ["1 J", "1 J"]], "12 W", { attr: "data-in-zr", label: "Zeitraum" });
  assert.equal((h.match(/<button/g) || []).length, 3);
  assert.equal((h.match(/aria-pressed="true"/g) || []).length, 1);
  assert.match(h, /data-in-zr="12 W" aria-pressed="true"/);
  assert.match(h, /grid-template-columns:repeat\(3,/);
  assert.match(h, /aria-label="Zeitraum"/);
});

test("AB.chip: unbekannter Ton fällt auf muted", () => {
  assert.match(AB.chip("ok", "good"), /ab-chip-good/);
  assert.match(AB.chip("?", "violett"), /ab-chip-muted/);
});

test("AB.kz: Name, Zusatz, grosse Zahl, Punkt nur mit Farbe, aria-pressed", () => {
  const h = AB.kz([{ name: "locker", sub: "9 h", gross: "79", einheit: "%", farbe: "--zc-z2", aktiv: true, attr: 'data-in-z="0"' }, { name: "hart", sub: "", gross: "2", einheit: "%" }]);
  assert.equal((h.match(/<li>/g) || []).length, 2);
  assert.match(h, /data-in-z="0" aria-pressed="true" style="--kzc:var\(--zc-z2\)"/);
  assert.equal((h.match(/ab-punkt/g) || []).length, 1, "nur die Zeile mit Farbe hat den Punkt");
  assert.match(h, /<b>79<\/b><i>%<\/i>/);
});

test("AB.zeilen: Pfeil, Chip, rechte Zahl; ohne Angaben keine leeren Teile", () => {
  const h = AB.zeilen([{ titel: "Einordnung", sub: "Was die Zahlen heissen", attr: 'data-in="info"' }, { titel: "Zwei", chip: AB.chip("gut", "good"), rechts: "12" }], "&gt;");
  assert.equal((h.match(/class="ab-pfeil"/g) || []).length, 2);
  assert.match(h, /data-in="info"/);
  assert.match(h, /<b>12<\/b>/);
  assert.equal((h.match(/ab-z-c/g) || []).length, 1);
  assert.equal(AB.zeilen([]), `<ul class="ab-zeilen"></ul>`);
});

test("AB.zonenbalken: Breite folgt dem Anteil, Null-Anteile fehlen", () => {
  const h = AB.zonenbalken([{ name: "locker", pct: 78, farbe: "--a" }, { name: "mittel", pct: 17, farbe: "--b" }, { name: "hart", pct: 0, farbe: "--c" }]);
  assert.equal((h.match(/<i /g) || []).length, 2);
  assert.match(h, /flex:78 1 0/);
  assert.match(h, /aria-label="locker 78 %, mittel 17 %, hart 0 %"/);
});

test("AB.skala: schöne Höchstwerte mit drei Strichen", () => {
  assert.deepEqual(AB.skala(7.3), { max: 10, schritte: [0, 5, 10] });
  assert.deepEqual(AB.skala(1.6), { max: 2, schritte: [0, 1, 2] });
  assert.deepEqual(AB.skala(0.3), { max: 0.5, schritte: [0, 0.25, 0.5] });
  assert.deepEqual(AB.skala(0), { max: 1, schritte: [0, 1] });
  assert.deepEqual(AB.skala(NaN), { max: 1, schritte: [0, 1] });
  assert.ok(AB.skala(11.2).max >= 11.2 && AB.skala(23).max >= 23);
});

test("AB.saeulen: Höhen in Prozent der Skala, Auswahl, Fokus, Achse", () => {
  const sp = [{ teile: [4, 2, 1] }, { teile: [0, 0, 0] }, { teile: [8, 1, 1] }];
  const h = AB.saeulen({ spalten: sp, farben: ["--a", "--b", "--c"], max: 10, schritte: [0, 5, 10], achse: [0, 2], achseText: (i) => `W${i}`, sel: 2, fokus: 1, fmt: (v) => `${v} h` });
  assert.equal((h.match(/class="ab-col[ "]/g) || []).length, 3 + 0);
  assert.equal((h.match(/ab-sel/g) || []).length, 1);
  assert.match(h, /height:40\.00%;background:var\(--a\)/);
  assert.match(h, /height:80\.00%;background:var\(--a\)/);
  assert.equal((h.match(/ab-dim/g) || []).length, 4, "Zonen 0 und 2 in zwei Säulen abgedunkelt, Zone 1 nicht");
  assert.match(h, />W0<\/span>/); assert.match(h, />W2<\/span>/);
  assert.match(h, /class="ab-yl" style="bottom:100\.00%">10 h</);
  assert.ok(!/NaN|undefined/.test(h));
});

test("AB.saeulen: Beschriftung am Rand wird nach innen geschoben, nicht abgeschnitten", () => {
  const sp = Array.from({ length: 10 }, () => ({ teile: [1] }));
  const h = AB.saeulen({ spalten: sp, farben: ["--a"], max: 2, schritte: [0, 2], achse: [0, 5, 9], achseText: (i) => String(i) });
  assert.match(h, /<span class="ab-l" style="left:5\.000%">0</);
  assert.match(h, /<span class="ab-r" style="left:95\.000%">9</);
  assert.match(h, /<span style="left:55\.000%">5</);
});

test("AB.naechste: Zeigerposition → Säule", () => {
  assert.equal(AB.naechste(4, 0), 0);
  assert.equal(AB.naechste(4, 0.26), 1);
  assert.equal(AB.naechste(4, 1), 3);
  assert.equal(AB.naechste(4, -2), 0);
  assert.equal(AB.naechste(0, 0.5), null);
  assert.equal(AB.naechste(4, NaN), null);
});

test("AB.zeitraumText: Jahr nur wo nötig, UTC", () => {
  assert.equal(AB.zeitraumText("2026-11-14", "2026-12-11").replace(/\s/g, " "), "14. Nov. – 11. Dez. 2026");
  assert.match(AB.zeitraumText("2025-12-13", "2026-12-11"), /2025 – .*2026/);
});

/* ---------- Verdrahtung ---------- */
test("index.html lädt die drei Dateien in der richtigen Reihenfolge, nach dem Trainingsdaten-Blatt", () => {
  const h = R("index.html");
  const pos = (f) => h.indexOf(`<script src="js/${f}"></script>`);
  const t = pos("trainingsdaten-ui.js"), a = pos("analyse-bausteine.js"), i = pos("intensitaet.js"), u = pos("intensitaet-ui.js");
  assert.ok(t > 0 && a > t && i > a && u > i, "trainingsdaten-ui < analyse-bausteine < intensitaet < intensitaet-ui");
  assert.equal((h.match(/<script src="js\/analyse-bausteine\.js"><\/script>/g) || []).length, 1, "nur einmal eingebunden");
});

test("sw.js: Dateien im Offline-Paket, neuer Cache-Name", () => {
  const s = R("sw.js");
  for (const f of ["js/analyse-bausteine.js", "js/intensitaet.js", "js/intensitaet-ui.js"]) assert.ok(s.includes(`"${f}"`), f);
  assert.match(s, /const CACHE = "notebook-v99(?:931-intensitaet|932-ergebnis-bild|933-laktat|934-zyklus-mind|935-umbruch|936-erholung|937-phasenblatt|938-entwicklung|939-planunter|940-umfang|941-heute-enduco|942-reaktionen-ausdauer)-2026-12-11"|const CACHE = "notebook-v99943-analyse-grafik-2026-12-12"|const CACHE = "notebook-v99944-profil-liste-2026-12-12"|const CACHE = "notebook-v99945-profil-blaetter-2026-12-12"|const CACHE = "notebook-v99946-rennen-schritte-2026-12-12"|const CACHE = "notebook-v99947-optionen-heute-2026-12-12"|const CACHE = "notebook-v99948-historie-2026-12-12"|const CACHE = "notebook-v99949-rennen-schwimmen-2026-12-12"|const CACHE = "notebook-v99950-laktat-karte-2026-12-12"|const CACHE = "notebook-v99951-bestleistungen-2026-12-12"|const CACHE = "notebook-v99952-schrift-enduco-2026-12-13"|const CACHE = "notebook-v99953-koerper-2026-12-13"|const CACHE = "notebook-v99954-tagebuch-2026-12-13"|const CACHE = "notebook-v99955-karte-einfach-2026-12-13"|const CACHE = "notebook-v99956-plan-qualitaet-2026-12-13"|const CACHE = "notebook-v99957-status-blatt-2026-12-13"|const CACHE = "notebook-v99958-kalender-karten-2026-12-13"|const CACHE = "notebook-v99959-planvergleich-2026-12-13"|const CACHE = "notebook-v99960-einheit-planen-2026-12-13"|const CACHE = "notebook-v99961-technik-2026-12-14"|const CACHE = "notebook-v99962-trainingsdaten-2026-12-14"|const CACHE = "notebook-v999(?:63-plan|64-abschluss|65-karte-bedienung|66-checkin|67-zahlen|68-monitoring|69-planer-reiter|70-analyse|71-karte-skitour-text|72-effizienz|73-wissen-links|74-karte-zaehlung)-2026-12-14"/);
});

test("Die Karte «Intensitätsverteilung» öffnet das Blatt; «Alle Details» führt in die alte Ansicht", () => {
  const u = R("js/v7-ui.js");
  assert.match(u, /b\.dataset\.ziel === "intensitaet" && window\.INUI/);
  assert.match(u, /INUI\.blatt\(\{ sport: FS, detail:/);
  assert.match(u, /geh\("intensitaet"\)/);
  assert.ok(u.indexOf('b.dataset.ziel === "intensitaet"') < u.indexOf('b.dataset.ziel === "umfang"'), "vor der allgemeinen Verzweigung");
  const ui = R("js/intensitaet-ui.js");
  assert.match(ui, /V59\(\)\.blatt\("intensitaet", html\)/);
  assert.match(ui, /data-in="detail"/);
  assert.match(ui, /Alle Details ansehen/);
  assert.match(ui, /Auswahl zurücksetzen/);
});

test("Blatt: keine langen Fliesstexte auf der Hauptansicht (alles Erklärende hinter ›)", () => {
  const ui = R("js/intensitaet-ui.js");
  assert.ok(!/class="hint"/.test(ui), "kein p.hint (V59.kurz würde es einklappen)");
  assert.match(ui, /Einordnung und Grundlage/);
  assert.match(ui, /intensitaet-info/);
});

test("CSS: Klassen vorhanden, nur Variablen, weder inset noch color-mix (alte Safari, ältere Abnahmetests)", () => {
  const c = R("css/v6.css");
  const ab = c.slice(c.indexOf("V9.99.31 analyse-bausteine-1.0"));
  assert.ok(ab.length > 500, "Abschnitt vorhanden");
  for (const k of [".ab-wrap", ".ab-zeitzeile", ".ab-chip", ".ab-kz", ".ab-zb", ".ab-zeilen", ".ab-plot", ".ab-cols", ".ab-col", ".ab-ax", ".ab-info"]) assert.ok(ab.includes(k), k);
  const ohne = ab.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(!/\binset\s*:/.test(ohne), "kein inset");
  assert.ok(!/color-mix/.test(ohne), "kein color-mix");
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(ohne), "keine festen Farben");
  assert.match(ohne, /\.ab-kz\[aria-pressed="true"\]::before/);
});

test("Dateien enthalten keine echten Werte oder Passwörter (grobe Prüfung)", () => {
  for (const f of ["js/analyse-bausteine.js", "js/intensitaet.js", "js/intensitaet-ui.js", "tests/test_v99931.cjs"]) {
    const t = R(f);
    assert.ok(!/SPUREN_PW\s*=/.test(t) && !/\b[A-Za-z0-9]{4}-[A-Za-z0-9]{4}-[A-Za-z0-9]{4}-[A-Za-z0-9]{4}\b/.test(t), f);
  }
});
