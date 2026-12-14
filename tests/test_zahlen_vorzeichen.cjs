// V9.99.67 zahlen-vorzeichen-1.0 (Zahlen-Audit): das Vorzeichen eines Unterschieds wird nach dem Runden gewählt – nie «−0 %», «−0,0 %», «+0 km».
// Fehler vorher (Demo, Trainingsumfang): «Vorjahr bis heute 532 h (−0 %)» – Vorzeichen vom ungerundeten Wert, Zahl gerundet. Alle Werte erfunden.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const Z = require("../js/zeit.js");
const RT = require("../js/route.js");

test("ZEIT.vz: Vorzeichen nach dem Runden, «±» bei null", () => {
  assert.equal(Z.vz(-0.4), "±");          // rundet auf 0 → nicht «−0»
  assert.equal(Z.vz(0.4), "±");
  assert.equal(Z.vz(-0.5), "−");          // rundet auf 1 (von null weg)
  assert.equal(Z.vz(0.5), "+");
  assert.equal(Z.vz(0), "±");
  assert.equal(Z.vz(-0), "±");
  assert.equal(Z.vz(-0.04, 1), "±");      // eine Dezimalstelle: −0,04 → 0,0
  assert.equal(Z.vz(-0.05, 1), "−");
  assert.equal(Z.vz(0.049, 1), "±");
  assert.equal(Z.vz(-0.004, 2), "±");
  assert.equal(Z.vz(-0.005, 2), "−");
  assert.equal(Z.vz(12.3), "+");
  assert.equal(Z.vz(-12.3), "−");
  assert.equal(Z.vz(NaN), "");
  assert.equal(Z.vz(undefined), "");
  assert.equal(Z.vz(Infinity), "");
});

test("Vorzeichen und Zahl stimmen überein: aus (Vorzeichen + gerundete Zahl) wird nie «−0»", () => {
  const fmt0 = (x) => String(Math.round(Math.abs(x)));
  for (let i = -300; i <= 300; i++) {
    const x = i / 100;                    // −3,00 … 3,00 in Hundertsteln
    const t = Z.vz(x) + fmt0(x);
    assert.ok(!/^−0$/.test(t), `x=${x}: ${t}`);
    assert.ok(!/^\+0$/.test(t), `x=${x}: ${t}`);
    if (Math.round(Math.abs(x)) === 0) assert.equal(t, "±0", `x=${x}`);
  }
});

test("Variantenwahl: Mehrzeit −0,3 % wird «±0 %», nicht «−0 %» (velofreundlich und am ruhigsten)", () => {
  // direkteste 3000 s, velofreundlich 2991 s (−0,3 %), ruhig weniger Verkehr
  const rows = [
    { k: "schnell", label: "Direkteste", t: 3000, L: 50000, gravel_m: 0, haupt_pct: 30, radweg_pct: 5, verkehr_pct: 35 },
    { k: "velo", label: "Velofreundlich", t: 2991, L: 50200, gravel_m: 0, haupt_pct: 10, radweg_pct: 20, verkehr_pct: 12 },
  ];
  const w = RT.waehleVariante(rows, 10);
  assert.equal(w.k, "velo");
  assert.match(w.text, /\(±0 %/);
  assert.ok(!/−0 %|\+0 %/.test(w.text), w.text);
});

test("Quelltext: kein Vorzeichen mehr aus dem ungerundeten Wert vor einer gerundeten Zahl (die behobenen Stellen)", () => {
  const alt = [
    ['js/v53-extra.js', /b >= a \? "\+" : "−"\}\$\{C\.fmt\(Math\.abs/],
    ['js/v53-extra.js', /diff >= 0 \? "\+" : "−"\}\$\{C\.fmt/],
    ['js/v53-extra.js', /\$\{d >= 0 \? "\+" : "−"\}\$\{C\.fmt/],
    ['js/v53-extra.js', /prev\.p\[(top|i)\] >= 0 \? "\+" : "−"/],
    ["index.html", /\(a \? `\$\{b >= a \? "\+" : "−"\}/],
    ["index.html", /\(d >= 0 \? "\+" : "−"\) \+ fmt\(Math\.abs\(d\)\)/],
    ["js/umfang-ui.js", /const vz = \(d\) => \(d >= 0/],
    ["js/route.js", /plus >= 0 \? "\+" : "−"\}\$\{Math\.abs\(plus\)\.toFixed/],
    ["js/training-route.js", /g >= 0 \? "\+" : "−"\}\$\{Math\.abs\(g \* 100\)\.toFixed/],
    ["js/training-route.js", /K\.abw >= 0 \? "\+" : "−"/],
    ["js/training-ui.js", /K\.abw >= 0 \? "\+" : "−"/],
    ["js/training-ui.js", /\(V\.fehler >= 0 \? "\+" : "−"\)/],
    ["js/training-ui.js", /\(G\.bias >= 0 \? "\+" : "−"\)/],
    ["js/routen-ui.js", /auto\.ruhig\.plus >= 0 \? "\+" : "−"/],
  ];
  for (const [f, re] of alt) assert.ok(!re.test(R(f)), `${f}: altes Muster ${re}`);
  for (const f of ["js/v53-extra.js", "js/umfang-ui.js", "js/route.js", "js/training-route.js", "js/training-ui.js", "js/routen-ui.js", "index.html"]) assert.match(R(f), /ZEIT\.vz\(/, f);
});

test("Version V9.99.67: Cache-Name, CHANGELOG, offene Punkte, Dateiliste", () => {
  assert.match(R("sw.js"), /const CACHE = "notebook-v999(?:67-zahlen|68-monitoring|69-planer-reiter|70-analyse|71-karte-skitour-text|72-effizienz|73-wissen-links|74-karte-zaehlung)-2026-12-14"/);
  assert.match(R("CHANGELOG.md"), /\n## V9\.99\.67 · 14\.12\.2026 · Zahlen-Audit/);
  assert.match(R("docs/offen-nach-v55.md"), /\n\d+\. \*\*V9\.99\.67 Zahlen-Audit/);
  assert.match(R("docs/anleitung/dateien.md"), /\*\*V9\.99\.67 \(Zahlen-Audit; zahlen-zeit-1\.0, zahlen-vorzeichen-1\.0, zahlen-audit-1\.0\)/);
});
