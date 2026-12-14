// V9.99.63 lager-zeilen-1.0 / lager-detail-1.0: Trainingslager als Zeilen und Detailblatt mit Mini-Kalender (ohne Browser: Quelltext und CSS)
const test = require("node:test"), assert = require("node:assert"), fs = require("node:fs"), path = require("node:path");
const R = path.join(__dirname, "..");
const ui = fs.readFileSync(path.join(R, "js/v75-ui.js"), "utf8"), css = fs.readFileSync(path.join(R, "css/v6.css"), "utf8");

test("Eingabeblatt: Zeilen Start, Ende, Umfang mit den bisherigen Feldern", () => {
  for (const a of ["data-pev", "data-peb", "data-peu", "data-pe-wirkung", "data-pef", "data-peok"]) assert.ok(ui.includes(a), a);
  assert.match(ui, /class="pe-zl"[^]*?<span class="pe-zl-n">Start</);
  assert.match(ui, /<span class="pe-zl-n">Ende</); assert.match(ui, /<span class="pe-zl-n">Umfang</);
  assert.match(ui, /const datumKurz = /); assert.match(ui, /wertAnz/);
});
test("Löschen: roter Knopf mit Beschriftung, Attribut data-pe-weg bleibt", () => {
  assert.match(ui, /class="btn-weg" data-pe-weg aria-label="Trainingslager löschen"/);
  assert.match(css, /\.btn-weg \{[^}]*background: var\(--bad-text\)/);
});
test("Detailblatt: Wochen aus V75.lagerWochen, Lagerwoche n, Erholungswoche, Hauptphase, Bearbeiten", () => {
  assert.match(ui, /function lagerDetail\(i, k, zur, aussen\)/);
  assert.match(ui, /V75\(\)\.lagerWochen\(mos\.map/);
  for (const a of ["Lagerwoche ", "Erholungswoche", "Rennwoche", "HAUPTPHASE", "data-lg-kal", "data-lg-bearb"]) assert.ok(ui.includes(a), a);
  assert.match(ui, /data-lg\]"\)\.forEach\(\(b\) => \(b\.onclick = \(\) => lagerDetail\(/);
  assert.match(ui, /lagerEdit\(i, k, \(\) => lagerDetail\(i, k, zur, aussen\), aussen\)/);
});
test("Detailblatt schreibt nichts (kein speichernUnd)", () => {
  const a = ui.indexOf("function lagerDetail"), b = ui.indexOf("function lagerEdit");
  assert.ok(a > 0 && b > a);
  assert.ok(!/speichernUnd|M\.speichern|localStorage/.test(ui.slice(a, b)));
});
test("CSS: neue Blöcke nur mit Variablen (keine festen Farben, kein rgba/color-mix/inset)", () => {
  const i = css.indexOf("V9.99.63 lager-zeilen-1.0"); assert.ok(i > 0);
  const blk = css.slice(i);
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(blk), "feste Farbe");
  assert.ok(!/rgba\(|color-mix\(|\binset:/.test(blk), "rgba/color-mix/inset");
});
test("Demo und Service Worker laden v75-ui.js (dort liegt das Detailblatt)", () => {
  const d = fs.readFileSync(path.join(R, "demo.html"), "utf8"), sw = fs.readFileSync(path.join(R, "sw.js"), "utf8");
  assert.ok(d.includes("js/v75-ui.js") && sw.includes("js/v75-ui.js"));
});
