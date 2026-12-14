// V9.99.76 urlaub-sportblaetter-1.0: Urlaub planen und Indoor-Phase als Zeilen, Pille «Hinzufügen», Sportart-Blätter flach (ohne Browser: Quelltext und CSS)
const test = require("node:test"), assert = require("node:assert"), fs = require("node:fs"), path = require("node:path");
const R = path.join(__dirname, "..");
const ui = fs.readFileSync(path.join(R, "js/v75-ui.js"), "utf8"), css = fs.readFileSync(path.join(R, "css/v6.css"), "utf8");
const urlaub = () => { const a = ui.indexOf("function urlaubEdit"); assert.ok(a > 0); return ui.slice(a, a + 5200); };

test("Urlaub planen: Zeilen Start und Ende statt zwei Datumsfelder nebeneinander, Felder und Attribute bleiben", () => {
  const u = urlaub();
  assert.match(u, /<span class="pe-zl-n">Start</); assert.match(u, /<span class="pe-zl-n">Ende</);
  for (const a of ["data-pev", "data-peb", "data-pen", "data-pe-weg", "data-pe-wirkung", "data-peok"]) assert.ok(u.includes(a), a);
  assert.ok(!u.includes("pe-daten"), "altes Layout");
});
test("Urlaub planen: Notiz als Karte mit Platzhalter, Löschen als roter Symbolknopf mit Beschriftung für Vorlesehilfen", () => {
  const u = urlaub();
  assert.match(u, /class="pe-notizk"/); assert.match(u, /Füg eine Notiz hinzu, wenn du möchtest/);
  assert.match(u, /class="btn-weg" data-pe-weg aria-label="Urlaub löschen"/);
  assert.match(u, /wertAnz/);
});
test("Listen Urlaube und Trainingslager: Pille «Hinzufügen» oben (rn-add), Attribute data-ur-neu und data-lg-neu bleiben", () => {
  assert.match(ui, /<div class="rn-add"><button type="button" class="btn" data-ur-neu[^]*?>Hinzufügen /);
  assert.match(ui, /<div class="rn-add"><button type="button" class="btn" data-lg-neu[^]*?>Hinzufügen /);
  assert.ok(!ui.includes("+ Urlaub hinzufügen"));
});
test("Indoor-Phase: Zeilen Start und Ende, Info-Karte «Über die Indoor-Phase»", () => {
  const a = ui.indexOf("Über die Indoor-Phase"); assert.ok(a > 0);
  const blk = ui.slice(a - 1400, a + 200);
  assert.match(blk, /<span class="pe-zl-n">Start</); assert.match(blk, /<span class="pe-zl-n">Ende</);
  assert.ok(blk.includes("data-pev") && blk.includes("data-peb"));
});
test("Sportart-Blätter: flache Zeilen (pv-liste) für Schwimmen, Rad und Laufen; Etikett nur im Schritt-für-Schritt-Gang", () => {
  assert.match(ui, /Was dein Plan \$\{esc\(IM_SPORT\[s\]\)\} berücksichtigt\.<\/p><\/div>\$\{meldungHTML\(meldung\)\}\s*<ul class="v6-aktionen pe-liste pv-liste">/);
  assert.match(ui, /Was dein Plan im Schwimmen berücksichtigt\.<\/p><\/div>\$\{meldungHTML\(meldung\)\}\s*<ul class="v6-aktionen pe-liste pv-liste">/);
  assert.match(ui, /FLOW\.liste \? `<div class="pe-kopf pe-kopf-liste">/);
  assert.match(css, /\.pe-kopf-liste \{ display: none; \}/);
});
test("CSS: Block mit Strichen am Dateiende, nur Variablen (keine festen Farben, kein rgba/color-mix/inset)", () => {
  const i = css.indexOf("/* ---------- V9.99.76 urlaub-sportblaetter-1.0"); assert.ok(i > 0);
  const blk = css.slice(i);
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(blk), "feste Farbe");
  assert.ok(!/rgba\(|color-mix\(|\binset:/.test(blk), "rgba/color-mix/inset");
  for (const s of [".pe-notizk", ".pe-nk-n", ".pe-kt", ".pv-liste .pe-schalter-z label"]) assert.ok(blk.includes(s), s);
});
