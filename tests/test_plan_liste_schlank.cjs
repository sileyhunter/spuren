// planliste-schlank-1.0 (Chat 2, Etappe B-Nachtrag): Planeinstellungen als kurze Liste wie enduco «Allgemeine Planeinstellungen»; Rennen, Lager, Urlaub und Sportarten nur in «Plan verwalten»
const test = require("node:test"), assert = require("node:assert"), fs = require("node:fs"), path = require("node:path");
const R = path.join(__dirname, "..");
const ui = fs.readFileSync(path.join(R, "js/v75-ui.js"), "utf8"), v7 = fs.readFileSync(path.join(R, "js/v7-ui.js"), "utf8"), css = fs.readFileSync(path.join(R, "css/v6.css"), "utf8");

test("Liste: nur die sechs allgemeinen Zeilen, die Folge «Schritt für Schritt» zeigt weiter alle neun", () => {
  const z0 = ui.indexOf("const Z = {"); assert.ok(z0 > 0); const zb = ui.slice(z0, ui.indexOf("const zeilenAllg", z0));
  for (const k of ["sportart", "verf", "verfwoche", "lang", "rennen", "lager", "urlaub", "tests", "garmin"]) assert.ok(new RegExp("\\n\\s+" + k + ": ").test(zb), "Zeile " + k);
  assert.match(ui, /const zeilenAllg = \["sportart", "verf", "verfwoche", "lang", "rennen", "lager", "urlaub", "tests", "garmin"\]\.map\(\(k\) => Z\[k\]\)\.join\(""\)/);
  assert.match(ui, /const zeilenListe = \["sportart", "verf", "verfwoche", "lang", "tests", "garmin"\]\.map\(\(k\) => Z\[k\]\)\.join\(""\)/);
  assert.match(ui, /<ul class="v6-aktionen pe-liste pv-liste">\$\{zeilenListe\}<\/ul>/);
  assert.ok(!ui.includes("zeilenSport") && !ui.includes("data-pe-seite"), "Sportzeilen stehen nicht mehr in der Liste");
});
test("Plan verwalten: Sportzeilen und Steigerungsrate tragen das Schild «Geändert» (Entwurf wartet dort)", () => {
  assert.match(v7, /const MARKEN = \{ schwimm: \["pe-schwimm", "pe-basis-schwimm"\], rad: \["pe-basis-rad", "pe-indoor-rad"\], lauf: \["pe-basis-lauf", "pe-indoor-lauf"\], kraft: \["pe-kraft"\] \}/);
  assert.match(v7, /U75\.marke\("pe-start", "pe-steigerung"\)/);
  assert.match(v7, /U75\.marke\("pe-kraft"\)/);
  assert.match(v7, /Sportart, Verfügbarkeit, Tage für lange Einheiten, Leistungstests/);
  assert.match(ui, /M\.marke = \(\.\.\.ids\) => markeFuer\(\.\.\.ids\);/);
});
test("Fuss der Liste nennt Änderungen, die unter «Plan verwalten» warten; «Fertig» führt aus Plan verwalten dorthin zurück", () => {
  assert.match(ui, /const wartetAusserhalb = \(\) =>/);
  assert.match(ui, /davon unter «Plan verwalten»: /);
  assert.match(ui, /if \(FLOW\.direkt && FLOW\.zurueck\) \{ FLOW\.zurueck\(\); return; \}/);
  assert.ok(!ui.includes("Rennen, Trainingslager und die Wochen gelten sofort"), "alter Hinweis");
});
test("Tage für lange Einheiten: gefüllte Pillen, vier und drei in der Reihe, gewählt in der Akzentfarbe (CSS, nur Variablen)", () => {
  const i = css.search(/\/\* -{10} V9\.99\.\d+ planliste-schlank-1\.0/); assert.ok(i > 0, "Kopfzeile mit Strichen");
  let blk = css.slice(i); const n = blk.indexOf("/* ---------- V", 10); if (n > 0) blk = blk.slice(0, n);
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(blk), "feste Farbe");
  assert.ok(!/rgba\(|color-mix\(|\binset:/.test(blk), "rgba/color-mix/inset");
  assert.match(blk, /\.pe-tage \{ grid-template-columns: repeat\(4, minmax\(0, 1fr\)\);/);
  assert.match(blk, /\.pe-tage button\[aria-checked="true"\]/);
  assert.match(blk, /background: var\(--sel\)/);   // V9.99.104 look-enduco-1.0: Auswahl weiss (--sel) statt Akzentblau
  assert.match(blk, /\.pv-liste b \.pe-geaendert\.zeile/);
});
