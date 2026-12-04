/* V9.45.0 trainingseffekt-1.0: Garmins Trainingseffekt je Aktivität (aerob, anaerob, Hauptnutzen) – nur Anzeige, ohne Browser, alle Werte erfunden */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const TE = require("../js/trainingseffekt.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const D = { garmin_te: {
  g1: { aerob: 3.4, anaerob: 1.2, label: "LACTATE_THRESHOLD", abgerufen: "2027-01-10" },
  g2: { aerob: 0.4, anaerob: 0, label: "RECOVERY" },
  g3: { aerob: 4.6, anaerob: 3.2, label: "ANAEROBIC_CAPACITY" },
  g4: { aerob: 2.5, anaerob: null, label: "NEUES_LABEL" },
  g5: { aerob: null, anaerob: null, label: null, abgerufen: "2027-01-10" },
  g6: { aerob: 7, anaerob: -1, label: "" },
  g7: { aerob: 5, anaerob: 5, label: "SPRINT" }
} };

test("Kennung", () => assert.equal(TE.VERSION, "trainingseffekt-1.0"));

test("Werte je Garmin-ID: fehlt oder ist leer oder ungültig → nichts", () => {
  assert.deepEqual(TE.von(D, { gid: "g1" }), { aerob: 3.4, anaerob: 1.2, label: "LACTATE_THRESHOLD" });
  assert.equal(TE.von(D, { gid: "g99" }), null, "Aktivität ohne Eintrag");
  assert.equal(TE.von(D, { id: "x" }), null, "Aktivität ohne Garmin-ID");
  assert.equal(TE.von(D, { gid: "g5" }), null, "abgerufen, aber Garmin hat nichts");
  assert.equal(TE.von(D, { gid: "g6" }), null, "Zahlen ausserhalb 0–5 zählen nicht");
  assert.equal(TE.von({}, { gid: "g1" }), null);
  assert.equal(TE.von(null, { gid: "g1" }), null);
  assert.deepEqual(TE.von(D, { gid: "g4" }), { aerob: 2.5, anaerob: null, label: "NEUES_LABEL" });
});

test("Skala 0–5: Stufe, Wort, Zahl mit Komma", () => {
  assert.deepEqual([0, 0.9, 1, 1.9, 2, 2.9, 3, 3.9, 4, 4.9, 5].map(TE.stufe), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 4]);
  assert.deepEqual([0.4, 1.5, 2.5, 3.5, 4.5, 5].map(TE.wort), ["Kein Nutzen", "Geringer Nutzen", "Erhaltend", "Verbessernd", "Stark verbessernd", "Überlastend"]);
  assert.equal(TE.stufe(null), null); assert.equal(TE.wort(null), null);
  assert.equal(TE.zahl(3.4), "3,4"); assert.equal(TE.zahl(2), "2,0"); assert.equal(TE.zahl(null), "–");
});

test("Hauptnutzen: Namen und Gruppen wie in Garmin Connect, ein unbekanntes Label steht roh da", () => {
  assert.deepEqual(TE.hauptnutzen("RECOVERY"), { name: "Erholung", gruppe: "Leicht aerob", art: "aerob", roh: false });
  assert.equal(TE.hauptnutzen("BASE").name, "Basis");
  assert.deepEqual(TE.hauptnutzen("lactate_threshold"), { name: "Schwelle", gruppe: "Hoch aerob", art: "aerob", roh: false });
  assert.equal(TE.hauptnutzen("VO2MAX").gruppe, "Hoch aerob");
  assert.deepEqual(TE.hauptnutzen("ANAEROBIC_CAPACITY"), { name: "Anaerober Bereich", gruppe: "Anaerob", art: "anaerob", roh: false });
  assert.deepEqual(TE.hauptnutzen("EINE_NEUE_ART"), { name: "EINE_NEUE_ART", gruppe: null, art: null, roh: true });
  assert.equal(TE.hauptnutzen(""), null); assert.equal(TE.hauptnutzen(null), null);
});

test("Karte: Hauptnutzen, zwei Balken mit Zahl und Wort, ⓘ-Knopf; Erklärung zu Beginn zu", () => {
  const h = TE.karte({ gid: "g1" }, D);
  assert.match(h, /Trainingseffekt/); assert.match(h, /<b>Schwelle<\/b><span>Hoch aerob<\/span>/); assert.match(h, /Hauptnutzen/);
  assert.match(h, /<b class="te-zahl">3,4<\/b><span class="te-wort">Verbessernd<\/span>/);
  assert.match(h, /<b class="te-zahl">1,2<\/b><span class="te-wort">Geringer Nutzen<\/span>/);
  assert.match(h, /width:68%;background:var\(--te-3\)/, "3,4 von 5 = 68 %, Stufe orange");
  assert.match(h, /<button type="button" class="te-i" aria-expanded="false"/);
  assert.match(h, /<p class="te-erkl" hidden>Von Garmin berechnet\./);
  assert.match(h, /nicht, ob du sie wie geplant gemacht hast/);
  assert.match(h, /Garmin rechnet vor allem aus dem Puls: Ist das Limit die Beinmuskulatur/, "Hinweis zu beinlimitierten Einheiten");
  assert.doesNotMatch(h, /Score/i, "vom Score steht im Text nichts, bis es ihn gibt");
  assert.match(TE.karte({ gid: "g3" }, D), /<i class="te-punkt" style="background:var\(--te-3\)"><\/i><b>Anaerober Bereich/, "Punkt zeigt die Stufe des anaeroben Werts");
  assert.match(TE.karte({ gid: "g2" }, D), /Erholung<\/b><span>Leicht aerob/);
  assert.match(TE.karte({ gid: "g7" }, D), /Überlastend/);
});

test("Karte: fehlende Werte → keine Karte; ein einzelner Wert → nur dieser; unbekanntes Label roh ohne Gruppe", () => {
  assert.equal(TE.karte({ gid: "g99" }, D), ""); assert.equal(TE.karte({ gid: "g5" }, D), ""); assert.equal(TE.karte({ gid: "g6" }, D), "");
  const h = TE.karte({ gid: "g4" }, D);
  assert.match(h, /<b>NEUES_LABEL<\/b><small>Hauptnutzen/);
  assert.match(h, /<b class="te-zahl">2,5<\/b>/); assert.match(h, /<b class="te-zahl">–<\/b>/);
  assert.match(h, /Anaerob: kein Wert/);
});

test("Listen: «3,4 · 1,2»; ohne Werte nichts", () => {
  assert.match(TE.klein({ gid: "g1" }, D), /^<span class="te-klein"[^>]*>3,4 · 1,2<\/span>$/);
  assert.match(TE.klein({ gid: "g4" }, D), />2,5 · –</);
  assert.match(TE.klein({ gid: "g1" }, D, true), />TE 3,4 · 1,2</, "in einer Wertezeile mit «TE»");
  assert.equal(TE.klein({ gid: "g5" }, D), ""); assert.equal(TE.klein({ gid: "g99" }, D), ""); assert.equal(TE.klein({ gid: "g6" }, D), "");
});

test("Nur Anzeige: kein anderes Modul liest garmin_te, die Werte fliessen in keine Rechnung", () => {
  const dateien = fs.readdirSync(path.join(__dirname, "..", "js")).filter((f) => f.endsWith(".js") && f !== "trainingseffekt.js");
  for (const f of dateien) assert.doesNotMatch(R("js/" + f), /garmin_te|\bTE\.(von|stufe|wort)\b/, f + " darf den Trainingseffekt nicht lesen");
  // die drei Stellen der Anzeige: Einheit-Seite, Karte der Aktivität, Listen
  assert.match(R("js/explorer.js"), /window\.TE \? window\.TE\.karte\(a, c\.D\)/);
  assert.match(R("js/v7-ui.js"), /window\.TE \? window\.TE\.klein\(a\)/);
  const html = R("index.html");
  assert.equal((html.match(/TE\.klein\(a, D[,)]/g) || []).length >= 2, true, "Aktivitätenliste und Tagesblatt");
  assert.match(html, /<script src="js\/trainingseffekt\.js"><\/script>/);
  assert.match(R("sw.js"), /"js\/trainingseffekt\.js"/);
  assert.match(R("sw.js"), /const CACHE = "notebook-v9450-trainingseffekt-/);
});

test("Stil: Farben der Skala hell und dunkel als Variablen, ⓘ-Knopf mit 44 px Tippfläche", () => {
  const css = R("css/v6.css");
  const blk = (kopf) => { const i = css.indexOf(kopf); return css.slice(i, css.indexOf("}", i)); };
  for (const kopf of [':root:not([data-theme="light"]) {', ':root[data-theme="light"] {']) for (let i = 0; i < 5; i++) assert.match(blk(kopf), new RegExp(`--te-${i}: #[0-9a-f]{6}`), kopf + " --te-" + i);
  assert.ok(!/(^|\n):root \{[^}]*--te-/.test(css), "kein eigener :root-Block (der Designtest liest den ersten als gemeinsamen)");
  assert.doesNotMatch(css.slice(css.indexOf("V9.45.0 Trainingseffekt von Garmin")), /#[0-9a-fA-F]{3,4}\b/, "unten nur Variablen");
  assert.match(css, /\.te-i \{[^}]*width: 44px; height: 44px/);
  assert.doesNotMatch(css.slice(css.indexOf(".te-karte")), /\.sub\b/, "keine Klasse .sub: sonst klappt die Info-Logik der Seite den Text ein");
});

test("Daten: nur optionale Angaben, Demo zeigt den Trainingseffekt mit erfundenen Werten", () => {
  const demo = R("demo.html");
  assert.match(demo, /trainingseffekt\.js/);
});
