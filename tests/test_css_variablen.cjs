/* css-variablen-1.0 – Farb- und Schriftvariablen in dunkel und hell vollständig (Technik und Bedienbarkeit, Chat 10).
   Anlass: In V9.99.52 standen die hellen Werte von --tx-titel, --pille, --pille-fg und --nav-aus am Ende des Dunkel-Blocks. Sie überschrieben dort die dunklen Werte
   (Kartentitel in der dunklen Analyse dunkelgrau auf dunkelgrau, Kontrast 1,2 : 1), und im Hell-Design fehlten sie ganz.
   Der Test liest nur css/v6.css und den Stilblock in index.html; alle Werte sind Stilwerte, keine Daten. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const ohneKommentar = (t) => t.replace(/\/\*[\s\S]*?\*\//g, "");
const css = ohneKommentar(R("css/v6.css"));
const indexStil = ohneKommentar((R("index.html").match(/<style>([\s\S]*?)<\/style>/) || [, ""])[1]);

const bloecke = (txt) => { const o = []; const re = /([^{}]+)\{([^{}]*)\}/g; let m; while ((m = re.exec(txt))) o.push([m[1].trim(), m[2]]); return o; };
const namen = (body) => [...body.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]);
const SEL = { base: [":root", "html"], dunkel: [':root:not([data-theme="light"])'], hell: [':root[data-theme="light"]', 'html[data-theme="light"]'] };
const def = { base: new Set(), dunkel: new Set(), hell: new Set() };
const proBlock = [];                                    // {sel, n} für die Doppelt-Prüfung
for (const txt of [indexStil, css]) {
  for (const [sel, body] of bloecke(txt)) {
    const n = namen(body); if (!n.length) continue;
    for (const teil of sel.split(",").map((s) => s.trim())) {
      for (const art of Object.keys(SEL)) if (SEL[art].includes(teil)) n.forEach((x) => def[art].add(x));
    }
    proBlock.push({ sel, n });
  }
}
const dunkel = new Set([...def.base, ...def.dunkel]);
const hell = new Set([...def.base, ...def.hell]);
const verwendet = new Set([...(css + indexStil).matchAll(/var\((--[a-z0-9-]+)\)/g)].map((m) => m[1]));   // ohne Rückfallwert

test("Variablen: jede Variable, die dunkel gilt, gilt auch hell (und umgekehrt)", () => {
  const nurDunkel = [...verwendet].filter((v) => dunkel.has(v) && !hell.has(v)).sort();
  const nurHell = [...verwendet].filter((v) => hell.has(v) && !dunkel.has(v)).sort();
  assert.deepEqual(nurDunkel, [], "nur im Dunkel-Design definiert: " + nurDunkel.join(", "));
  assert.deepEqual(nurHell, [], "nur im Hell-Design definiert: " + nurHell.join(", "));
});

test("Variablen: im Dunkel- und im Hell-Block wird keine Variable zweimal gesetzt (die zweite überschreibt die erste still)", () => {
  const doppelt = [];
  for (const b of proBlock) {
    if (![...SEL.base, ...SEL.dunkel, ...SEL.hell].includes(b.sel)) continue;
    for (const x of new Set(b.n)) if (b.n.filter((y) => y === x).length > 1) doppelt.push(b.sel + " " + x);
  }
  assert.deepEqual(doppelt, []);
});

test("Variablen: --tx-titel, --pille, --pille-fg, --nav-aus haben im Dunkel-Block die dunklen, im Hell-Block die hellen Werte", () => {
  const dunkelBlock = bloecke(css).find(([s]) => s === ':root:not([data-theme="light"])')[1];
  const hellBlock = bloecke(css).find(([s]) => s === ':root[data-theme="light"]')[1];
  const wert = (b, v) => (b.match(new RegExp(v + ":\\s*([^;]+);")) || [])[1];
  assert.equal(wert(dunkelBlock, "--tx-titel"), "#e3e3e6");
  assert.equal(wert(dunkelBlock, "--pille"), "#c7c7cc");
  assert.equal(wert(dunkelBlock, "--pille-fg"), "#111113");
  assert.equal(wert(dunkelBlock, "--nav-aus"), "#6e6e73");
  assert.equal(wert(hellBlock, "--tx-titel"), "#0b0b0c");
  assert.equal(wert(hellBlock, "--pille"), "#e5e5e5");
  assert.equal(wert(hellBlock, "--pille-fg"), "#0b0b0c");
  assert.equal(wert(hellBlock, "--nav-aus"), "#66666b");
});

// Kontrast nach WCAG 2.x für die wichtigsten Paare aus den Variablen (nur volldeckende Farben; Werte werden aus der Datei gelesen)
const hex = (h) => { h = h.replace("#", ""); if (h.length === 3) h = h.split("").map((c) => c + c).join(""); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); };
const lum = (c) => { const k = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * k[0] + 0.7152 * k[1] + 0.0722 * k[2]; };
const verh = (a, b) => { const x = lum(hex(a)), y = lum(hex(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const werteVon = (art) => { const w = {}; for (const txt of [indexStil, css]) for (const [sel, body] of bloecke(txt)) { if (!(SEL.base.includes(sel) || SEL[art].includes(sel))) continue; for (const m of body.matchAll(/(--[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{3,6})\s*[;}]/g)) w[m[1]] = m[2]; } return w; };

test("Kontrast: Haupttext und Kartentitel auf Karte und Seite mindestens 4,5 : 1 (dunkel und hell)", () => {
  for (const art of ["dunkel", "hell"]) {
    const w = werteVon(art);
    for (const t of ["--fg", "--tx-titel"]) for (const g of ["--bg", "--surface", "--surface-2"]) {
      assert.ok(w[t] && w[g], `${art}: ${t} oder ${g} fehlt`);
      assert.ok(verh(w[t], w[g]) >= 4.5, `${art}: ${t} ${w[t]} auf ${g} ${w[g]} = ${verh(w[t], w[g]).toFixed(2)}`);
    }
    assert.ok(verh(w["--pille-fg"], w["--pille"]) >= 4.5, `${art}: Pille ${verh(w["--pille-fg"], w["--pille"]).toFixed(2)}`);
  }
});
