/* Blatt «Training Status» im Massstab der enduco-Bilder (status-blatt-enduco-1.0, Etappe A «Analyse-Blätter wie enduco»):
   Kopfstreifen (--sheet-kopf, --sv-kopfh), kompaktere Abstände, Erklärung je Stufe, Bereichstext, und die Korrektur der Variablen --tx-titel / --pille / --nav-aus
   (standen mit den hellen Werten im dunklen Block). Das Verhalten im Browser prüft tools/durchklick_status_blatt.py. Alle Werte in diesem Test sind erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const css = R("css/v6.css"), ui = R("js/status-verlauf-ui.js");
const k = css.search(/\/\* -{10} V9\.99\.\d+ status-blatt-enduco-1\.0/);
const rest = css.slice(k), ende = rest.indexOf("/* ---------- V9.99.", 10);
const block = ende > 0 ? rest.slice(0, ende) : rest;
const blockAus = (start) => { const i = css.indexOf(start); assert.ok(i >= 0, start); const j = css.indexOf("\n}", i); return css.slice(i, j); };

test("css/v6.css: Abschnitt status-blatt-enduco-1.0 nur mit Variablen (kein color-mix, kein inset, keine festen Farben)", () => {
  assert.ok(k > 0);
  assert.doesNotMatch(block, /color-mix|inset|#[0-9a-fA-F]{3,8}\b|rgba?\(/);
});

test("Variablen: dunkle Werte im dunklen Block, helle im hellen (vorher standen die hellen am Ende des dunklen)", () => {
  const hell = blockAus(':root[data-theme="light"] {'), dunkel = blockAus(':root:not([data-theme="light"]) {');
  for (const [n, d, h] of [["--tx-titel", "#e3e3e6", "#0b0b0c"], ["--pille", "#c7c7cc", "#e5e5e5"], ["--pille-fg", "#111113", "#0b0b0c"], ["--nav-aus", "#6e6e73", "#66666b"], ["--sheet-kopf", "#0e0e0f", "#f1f1f3"]]) {
    assert.match(dunkel, new RegExp(`${n}: ${d};`), `${n} dunkel`);
    assert.match(hell, new RegExp(`${n}: ${h};`), `${n} hell`);
    assert.equal(css.split(n + ":").length - 1, 2, `${n} genau je einmal in dunkel und hell`);
  }
  assert.doesNotMatch(dunkel, /--tx-titel: #0b0b0c/);
});

test("Kopfstreifen: Verlauf am Blatt aus --sheet-kopf bis --sv-kopfh, Höhe wird nach jedem Zeichnen gesetzt", () => {
  assert.match(block, /#v59-ov\[data-art="status-verlauf"\] \.te-box \{[^}]*linear-gradient\(to bottom, var\(--sheet-kopf\)[^}]*var\(--sv-kopfh[^}]*local/);
  assert.match(ui, /function kopfStreifen\(\)/);
  assert.match(ui, /setProperty\("--sv-kopfh"/);
  assert.match(ui, /fussSetzen\(\); markeSetzen\(\); kopfStreifen\(\);/);
});

test("Masse wie enduco: Titel 18, Umschalter 26 + Rand, Pfeile 32, Kennzahl 20, Plot 210, Zeilen mit 7 + 7 Abstand", () => {
  assert.match(block, /\.blatt-titel h2 \{ font-size: 1.125rem/);
  assert.match(block, /\.sv-zr button \{ min-height: 26px/);
  assert.match(block, /\.sv-nav \{ grid-template-columns: 32px minmax\(0, 1fr\) 32px/);
  assert.match(block, /\.sv-pfeil \{ min-height: 32px/);
  assert.match(block, /\.sv-wert \{ font-size: 1.25rem/);
  assert.match(block, /\.sv-plot \{ height: 210px/);
  assert.match(block, /\.sv-zeile \{[^}]*padding: 7px 4px/);
  assert.match(block, /\.sv-tage \{ font: 650 0\.84375rem/);
});

test("Tippziele bleiben mindestens 24 Pixel hoch (Umschalter 26 + Rand, Pfeile 32, Pille 50, Sportzeile 58)", () => {
  const z = (re) => +(block.match(re) || [])[1];
  assert.ok(z(/\.sv-zr button \{ min-height: (\d+)px/) + 4 >= 24);
  assert.ok(z(/\.sv-pfeil \{ min-height: (\d+)px/) >= 24);
  assert.ok(z(/\.sv-pille, \.td-pille \{ min-height: (\d+)px/) >= 24);
  assert.ok(+((css.match(/\.sv-sw \{[^}]*min-height: (\d+)px/) || [])[1]) >= 24);
});

/* ---------------- Bereichstext und Erklärung je Stufe (aus dem Skript, ohne Browser) ---------------- */
function lade() {
  const win = {}; win.window = win;
  vm.runInNewContext(ui, { window: win, document: {}, console }, { filename: "js/status-verlauf-ui.js" });
  return win.SVUI;
}
const SV = require("../js/status-verlauf.js");

test("Bereichstext: «unter 0,8», «0,8–1,3», «über 1,5» (Gedankenstrich, Komma)", () => {
  const U = lade();
  assert.equal(U.bereich({ von: null, bis: 0.8 }), "unter 0,8");
  assert.equal(U.bereich({ von: 0.8, bis: 1.3 }), "0,8–1,3");
  assert.equal(U.bereich({ von: 1.3, bis: 1.5 }), "1,3–1,5");
  assert.equal(U.bereich({ von: 1.5, bis: null }), "über 1,5");
});

test("Bereichstext aus den echten Grenzen der Stufen: vier Stufen, lückenlos, Texte ohne NaN/undefined", () => {
  const U = lade(), G = SV.grenzen();
  assert.equal(G.length, 4);
  assert.deepEqual(G.map((g) => U.bereich(g)), ["unter 0,8", "0,8–1,3", "1,3–1,5", "über 1,5"]);
  for (let i = 1; i < G.length; i++) assert.equal(G[i].von, G[i - 1].bis, "keine Lücke zwischen den Stufen");
});

test("Stufenname in der Stufenfarbe (inline, die Variable --stc gibt es nur an den Zeilen selbst)", () => {
  assert.match(ui, /<b style="color:var\(\$\{FARBE\[g\.k\]\}\)">\$\{esc\(g\.text\)\}<\/b>/);
  assert.doesNotMatch(block, /var\(--stc/);
});

test("Erklärung: zu jeder Stufe ein eigener Satz, keine Fremdwörter von enduco, keine Zahlenversprechen", () => {
  const U = lade(), G = SV.grenzen();
  for (const g of G) {
    const t = U.stufenSatz[g.k];
    assert.ok(typeof t === "string" && t.length > 30, `Satz für ${g.k}`);
    assert.doesNotMatch(t, /NaN|undefined|null|Ermüdungslevel|Formverlust|Übertraining|Überlastung/, g.k);
  }
  assert.equal(new Set(G.map((g) => U.stufenSatz[g.k])).size, 4, "vier verschiedene Sätze");
});

test("Blatt-Gerüst und die bisherigen Zusagen bleiben (Titel, Tage je Zustand, Auswahl zurücksetzen, So liest du den Status, Fuss)", () => {
  for (const s of ['<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">Training Status</h2></div>', "Tage je Zustand", "Auswahl zurücksetzen", "So liest du den Status", 'class="sv-stufen"', 'class="sv-fuss"',
    "Früherer Zeitraum", "Späterer Zeitraum", 'data-sv="sport"', 'data-sv="reset"', "von ${n} Tagen mit Wert"]) assert.ok(ui.includes(s), s);
  assert.ok(!/Stufen: \$\{/.test(ui), "die Stufen stehen nicht mehr als Fussnote, sondern je Zeile");
});

test("Auswahlblatt Sportart: Zeilen ohne Abstand, mittelfeste Schrift", () => {
  assert.match(block, /\.sv-sw-liste \{ margin-top: 8px; gap: 0; \}/);
  assert.match(block, /\.sv-sw b \{ font-weight: 500; \}/);
  assert.match(block, /\.sv-sw \{[^}]*font: 500 0.875rem/);
});

test("Einbindung: Skripte in sw.js (SHELL), index.html und demo.html", () => {
  const sw = R("sw.js"), idx = R("index.html"), demo = R("demo.html");
  for (const f of ["js/status-verlauf.js", "js/status-verlauf-ui.js"]) {
    assert.ok(sw.includes(`"${f}"`), "sw.js " + f);
    assert.ok(idx.includes(f), "index.html " + f);
    assert.ok(demo.includes(f), "demo.html " + f);
  }
});

/* ---------------- Ziehen am Griff (blatt-griff-1.0, js/v59.js) ---------------- */
const v59 = R("js/v59.js");
function griffWelt() {
  /* Attrappe eines Blatts: .te-box mit Rechteck, scrollTop, Style und gesammelten Handlern; liefert { win, box, ov, zu } */
  const handler = {}, box = { scrollTop: 0, style: {}, getBoundingClientRect: () => ({ top: 100, left: 0, width: 390, height: 700 }), addEventListener: (n, f) => { (handler[n] = handler[n] || []).push(f); }, setPointerCapture() {} };
  const ov = { querySelector: (s) => (s === ".te-box" ? box : null) };
  const out = { zu: 0 };
  const win = {}; win.window = win;
  const doc = { getElementById: () => ({}), addEventListener() {}, body: { classList: { add() {}, remove() {} } }, createElement: () => ({ style: {}, dataset: {}, setAttribute() {}, append() {}, replaceWith() {} }), querySelectorAll: () => [] };
  vm.runInNewContext(v59, { window: win, document: doc, console, setTimeout, MutationObserver: function () { this.observe = () => {}; }, localStorage: { getItem: () => null, setItem() {} }, navigator: {} }, { filename: "js/v59.js" });
  const V = win.V59;
  const orig = V.schliessen; V.schliessen = () => { out.zu++; };
  return { V, box, ov, handler, out, orig };
}
const ereignis = (y, t, extra) => Object.assign({ touches: [{ clientY: y }], timeStamp: t, cancelable: true, preventDefault() { this.verhindert = true; } }, extra || {});
function zug(w, y0, y1, t1) {
  w.V.griff(w.ov);
  const h = w.handler;
  h.touchstart.forEach((f) => f(ereignis(y0, 0)));
  const mv = ereignis(y1, t1 / 2); h.touchmove.forEach((f) => f(mv));
  h.touchend.forEach((f) => f({ timeStamp: t1 }));
  return mv;
}

test("Griff: weiter Zug im oberen Streifen schliesst und verhindert das Mitscrollen", () => {
  const w = griffWelt(); const mv = zug(w, 110, 230, 300);
  assert.equal(w.out.zu, 1); assert.equal(mv.verhindert, true);
});
test("Griff: kurzer schneller Zug (≥ 30 px, unter 250 ms) schliesst, kurzer langsamer federt zurück (Verschiebung weg)", () => {
  let w = griffWelt(); zug(w, 110, 145, 120); assert.equal(w.out.zu, 1);
  w = griffWelt(); zug(w, 110, 150, 600); assert.equal(w.out.zu, 0); assert.equal(w.box.style.transform, "");
});
test("Griff: Zug nach oben, aus der Mitte oder bei gescrolltem Inhalt tut nichts", () => {
  let w = griffWelt(); zug(w, 110, 60, 300); assert.equal(w.out.zu, 0); assert.ok(!w.box.style.transform);
  w = griffWelt(); const mv = zug(w, 400, 600, 300); assert.equal(w.out.zu, 0); assert.ok(!mv.verhindert && !w.box.style.transform);
  w = griffWelt(); w.box.scrollTop = 80; zug(w, 110, 260, 300); assert.equal(w.out.zu, 0);
});
test("Griff: Antippen ohne Bewegung und zwei Finger lösen nichts aus", () => {
  const w = griffWelt(); w.V.griff(w.ov); const h = w.handler;
  h.touchstart.forEach((f) => f(ereignis(110, 0))); h.touchend.forEach((f) => f({ timeStamp: 50 }));
  h.touchstart.forEach((f) => f({ touches: [{ clientY: 110 }, { clientY: 150 }], timeStamp: 100 })); h.touchmove.forEach((f) => f(ereignis(300, 150)));
  assert.equal(w.out.zu, 0);
});
test("Griff: wird beim Öffnen jedes Blatts eingehängt, touchmove nicht passiv (sonst scrollt es mit), die anderen Hörer passiv", () => {
  assert.match(v59, /V\.griff\(ov\);\s*\n\s*return ov;/);
  assert.match(v59, /"touchmove"[^\n]*\{ passive: false \}/);
  assert.match(v59, /"touchstart"[^\n]*\{ passive: true \}/);
  assert.match(v59, /const GRIFF = \{ zone: 36, weit: 90, kurz: 30, zeit: 250 \}/);
});
