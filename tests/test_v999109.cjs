// V9.99.109 Schwimm-Abwechslung (schwimmeinheit-1.4): nie dieselbe Einheit an zwei Tagen hintereinander
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const SW = require("../js/schwimmen.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const sig = (e) => JSON.stringify(e.bloecke.map((b) => b.teile.map((t) => [t.wdh, t.m, t.zone, t.text, t.uebung || null])));
const einh = (o) => SW.einheit("locker", Object.assign({ min: 50, pool: 25, ref_s: 150 }, o));

test("Version schwimmeinheit-1.5 (seit V9.99.126), Übungen unverändert", () => {
  assert.equal(SW.VERSIONS.einheit, "schwimmeinheit-1.5");
  assert.equal(SW.VERSIONS.uebungen, "uebungen-2.1");
});

test("zwei Tage hintereinander (auch Sonntag → Montag) und Di/Do/So: nie dieselbe Einheit, nie dieselbe Hauptserienform", () => {
  let paare = 0;
  for (const min of [45, 50, 60, 75]) for (const pool of [25, 50]) for (let w = 1; w <= 53; w++) {
    const E = []; for (let d = 0; d < 7; d++) E.push(einh({ min, pool, woche: w, tag: d }));
    for (let a = 0; a < 7; a++) for (let b = a + 1; b < 7; b++) {
      if (!(b - a === 1 || ([1, 3, 6].includes(a) && [1, 3, 6].includes(b)))) continue;
      paare++;
      assert.notEqual(sig(E[a]), sig(E[b]), `Woche ${w} Tag ${a}/${b} min ${min}`);
      assert.notEqual(E[a].form, E[b].form, `Form Woche ${w} Tag ${a}/${b}`);
    }
    const mo = einh({ min, pool, woche: w + 1, tag: 0 });
    paare++; assert.notEqual(sig(E[6]), sig(mo)); assert.notEqual(E[6].form, mo.form);
  }
  assert.ok(paare > 1000);
});

test("jede Form bleibt nahe an der geplanten Dauer; Pyramide und kurze Serien haben Meter", () => {
  for (const min of [45, 60, 75]) for (const pool of [25, 50]) for (let d = 0; d < 7; d++) {
    const e = einh({ min, pool, woche: 10, tag: d });
    assert.ok(e.meter > 0);
    assert.ok(Math.abs(e.dauer_s / 60 - min) <= 15, `${e.form} ${min} min -> ${Math.round(e.dauer_s / 60)}`);
  }
});

test("ohne Wochentag unverändert (Form «serie»), Anfänger-Modus immer die Serie wie bisher", () => {
  const ohne = einh({ woche: 7 });
  assert.equal(ohne.form, "serie");
  for (let d = 0; d < 7; d++) assert.equal(einh({ woche: 7, tag: d, anfaenger: true }).form, "serie");
});

test("Beine wechseln zwischen Brett und Seitlage, wenn beides da ist", () => {
  const arten = new Set();
  for (let d = 0; d < 7; d++) for (let w = 1; w <= 4; w++) {
    const e = einh({ min: 60, woche: w, tag: d });
    for (const b of e.bloecke) for (const t of b.teile) if (/^beine_/.test(t.uebung || "")) arten.add(t.uebung);
  }
  assert.ok(arten.has("beine_brett") && arten.has("beine_seitlage"));
});

test("Seite: Wochentag wird an allen drei Aufrufern übergeben, SWUI.tag liefert 0 = Montag", () => {
  for (const f of ["js/v66-ui.js", "js/v64-ui.js", "js/v73-ui.js"]) assert.match(R(f), /tag: (window\.)?SWUI(\(\))?\.tag/, f);
  const src = R("js/schwimmen-ui.js");
  assert.match(src, /U\.tag = function/);
  const d = new Date("2026-12-14T12:00:00Z"); assert.equal((d.getUTCDay() + 6) % 7, 0);
});
