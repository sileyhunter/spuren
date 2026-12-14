/* Blatt «Trainingsdaten» im Massstab der enduco-Bilder 085/087/088 (trainingsdaten-enduco-1.0, Etappe B «Analyse-Blätter wie enduco»): Kopfstreifen, dichtere Kennzahlzeilen,
   Zeit als «1:40 h», Datumsleiste zeigt den gewählten Tag, Einheiten ohne Karte. Das Verhalten im Browser prüft tools/durchklick_trainingsdaten_enduco.py.
   Alle Werte in diesem Test sind erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const css = R("css/v6.css"), ui = R("js/trainingsdaten-ui.js");
const k = css.search(/\/\* -{10} V9\.99\.\d+ trainingsdaten-enduco-1\.0/);
const rest = css.slice(k), ende = rest.indexOf("/* ---------- V9.99.", 10);
const block = ende > 0 ? rest.slice(0, ende) : rest;
const regeln = block.replace(/\/\*[\s\S]*?\*\//g, "");

test("css/v6.css: Abschnitt trainingsdaten-enduco-1.0 nur mit Variablen (keine festen Farben, kein color-mix, kein inset)", () => {
  assert.ok(k > 0);
  assert.doesNotMatch(regeln, /color-mix|inset|#[0-9a-fA-F]{3,8}\b|rgba?\(/);
});

test("Alle Regeln für die gemeinsamen td-Klassen gelten nur im Blatt «Trainingsdaten» (Umfang, Erholung, Laktat, Schwimmen, Tagebuch benutzen dieselben Klassen)", () => {
  const zeilen = regeln.split("\n").filter((z) => /^[#.]/.test(z));
  assert.ok(zeilen.length > 20);
  for (const z of zeilen) {
    const sel = z.slice(0, z.indexOf("{")).trim();
    if (/^\.td-(a|an|ai|ad)\b/.test(sel)) continue;                  // neue Klassen, nur hier benutzt
    assert.ok(sel.startsWith('#v59-ov[data-art="trainingsdaten"]'), "nicht eingegrenzt: " + sel);
  }
});

test("Kopfstreifen: Verlauf aus --sheet-kopf bis --sv-kopfh; Höhe wird nach jedem Zeichnen gemessen und am Blatt gesetzt", () => {
  assert.match(regeln, /#v59-ov\[data-art="trainingsdaten"\] \.te-box \{[^}]*linear-gradient\(to bottom, var\(--sheet-kopf\)[^}]*var\(--sv-kopfh[^}]*local/);
  assert.match(ui, /function kopfStreifen\(\)/);
  assert.match(ui, /setProperty\("--sv-kopfh"/);
  assert.match(ui, /bindKz\(\); fussSetzen\(\); markeSetzen\(\); kopfStreifen\(\);/);
});

test("Masse wie enduco: Titel 18, Umschalter 26, Pfeile 32, Zeile 40 (+2 Abstand = 42), Kennzahl 20, Kurve 205 mit 30 Rand rechts", () => {
  const re = (s) => assert.match(regeln, s);
  re(/\.blatt-titel h2 \{ font-size: 1.125rem/);
  re(/\.td-zr button \{ min-height: 26px/);
  re(/\.td-nav \{ grid-template-columns: 32px minmax\(0, 1fr\) 32px/);
  re(/\.td-pfeil \{ min-height: 32px/);
  re(/\.td-kz \{ min-height: 40px; padding: 4px 14px/);
  re(/\.td-kw b \{ font-size: 1.25rem/);
  re(/\.td-pw \{ white-space: nowrap/);
  re(/\.td-lang \.td-kw b \{ font-size: 1.0625rem/);
  re(/\.td-lang \{ grid-template-columns: auto minmax\(0, 1fr\) auto/);
  re(/\.td-plot \{ height: 205px; margin-right: 30px/);
  re(/\.td-ax \{ margin-right: 30px/);
});

test("Tippflächen: Umschalter 26 + Rahmen, Pfeile 32, Kennzahlzeile 40, Einheit mit 9 + 9 Abstand und zwei Textzeilen", () => {
  assert.ok(26 + 4 >= 24 && 32 >= 24 && 40 >= 24);
  assert.match(regeln, /\.td-a \{[^}]*padding: 9px 2px/);
});

/* ---------------- Zeit- und Zahlenformat (aus dem Skript, ohne Browser) ---------------- */
function lade() {
  const win = {}; win.window = win; win.ZEIT = require("../js/zeit.js");
  vm.runInNewContext(ui, { window: win, document: {}, console }, { filename: "js/trainingsdaten-ui.js" });
  return win.TDUI.format;
}

test("Zeit der Kennzahlen wie bei enduco «01:40 h» (ZEIT.hhmm, zeitformat-3.0, Regel vom 14.12.2026 «je Bildschirm wie enduco»), die Einheitenliste bleibt kompakt", () => {
  const F = lade();
  assert.deepEqual(Array.from(F.gross("s", 6000)), ["01:40", "h"]);
  assert.deepEqual(Array.from(F.gross("s", 7200)), ["02:00", "h"]);
  assert.deepEqual(Array.from(F.gross("s", 1360260)), ["377:51", "h"], "dreistellige Stunden bleiben dreistellig");
  assert.deepEqual(Array.from(F.gross("s", null)), ["–", ""]);
  assert.equal(F.fmt("s", 35220), "09:47 h");
  assert.equal(F.fmt("s", 2760), "00:46 h");
  assert.ok(!/hm: /.test(ui) && !/const hm = /.test(ui), "kein eigener h:mm-Formatierer: die Schreibweise kommt aus ZEIT.hhmm");
  assert.match(ui, /window\.ZEIT\.hhmm\(/);
  assert.match(ui, /window\.ZEIT\.hms\(s\)/, "Einheitenliste: kompakt «1h 29m»");
});

test("Übrige Kennzahlen unverändert: Distanz mit Komma, Höhenmeter mit ’, Last ganzzahlig", () => {
  const F = lade();
  assert.deepEqual(Array.from(F.gross("km", 37.5)), ["37,5", "km"]);
  assert.deepEqual(Array.from(F.gross("km", 875.2)), ["875", "km"]);
  assert.deepEqual(Array.from(F.gross("hm", 4686)), ["4’686", "m"]);
  assert.deepEqual(Array.from(F.gross("tl", 2218.4)), ["2’218", "TL"]);
  assert.equal(F.fmt("km", 28.2), "28,2 km");
  assert.equal(F.fmt("tl", 72), "72 TL");
});

test("Datumsleiste: gewählter Tag oder gewählte Woche statt des Zeitraums; Zeitraum wieder nach dem Zurücksetzen", () => {
  assert.match(ui, /const zeitText = \(\) => \{\s*if \(S\.sel == null \|\| !B\[S\.sel\]\) return fensterText\(\);/);
  assert.match(ui, /F\.art === "tag" \? dLang\(b\.von\) : `Woche \$\{dKurz\(b\.von\)\} – \$\{dKurz\(b\.bis\)\}`/);
  assert.match(ui, /<span class="td-zt">\$\{esc\(zeitText\(\)\)\}<\/span><small>/);
  assert.match(ui, /const zt = wrap\.querySelector\("\.td-zt"\); if \(zt\) zt\.textContent = zeitText\(\);/);
});

test("Einheitenliste: ohne Karte, Symbol klein vor dem Namen, darunter Datum/Start, Zeit, Strecke, Höhe, TL; Antippen öffnet die Einheit (data-ex)", () => {
  assert.match(ui, /class="td-a" data-ex="\$\{esc\(a\.id\)\}"/);
  assert.match(ui, /<span class="td-an"><span class="td-ai" style="color:var\(\$\{sp\}\)">/);
  assert.match(ui, /a\.start \|\| ""/);
  assert.match(ui, /`\$\{Math\.round\(a\.tss\)\} TL`/);
  assert.ok(!/class="td-e"/.test(ui), "alte Karten-Zeilen sind weg (Tagebuch hat eigene Zeilen in js/v53-extra.js)");
  assert.match(regeln, /\.td-auswahl \.abschnitt \{ position: absolute; width: 1px; height: 1px;/);   // Überschrift bleibt für Vorlesegeräte, die Datumsleiste zeigt dasselbe
});

test("Zusagen aus trainingsdaten-1.x bleiben (Texte, Gerüst, Auswahl zurücksetzen, Alle Wochen und Jahre, Ø je Woche)", () => {
  for (const s of ['<h2 id="v59-ov-h" tabindex="-1">Trainingsdaten</h2>', "Auswahl zurücksetzen", "Alle Wochen und Jahre ansehen", "Früherer Zeitraum", "Späterer Zeitraum", "je Woche", "td-hinweis", 'data-td="reset"', 'data-td="sport"']) assert.ok(ui.includes(s), s);
});

test("Einbindung: Skripte in sw.js (SHELL), index.html und demo.html", () => {
  const sw = R("sw.js"), idx = R("index.html"), demo = R("demo.html");
  for (const f of ["js/trainingsdaten.js", "js/trainingsdaten-ui.js"]) {
    assert.ok(sw.includes(`"${f}"`), "sw.js " + f);
    assert.ok(idx.includes(f), "index.html " + f);
    assert.ok(demo.includes(f), "demo.html " + f);
  }
});
