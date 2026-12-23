#!/usr/bin/env node
/* Ganze Trainingsmonate durchspielen (V9.99.146, tests/sim/monate.cjs): node tools/monate_szenarien.cjs [von=1] [bis=7] [Wochen=6] [Häufigkeit=0.5] [--verlauf]
   Erfundener Athlet, zufällige Ereignisse; «MONATE-SZENARIEN: bestanden», wenn keine Regel verletzt ist. SPUR=1 zeigt jedes Ereignis. Ein Lauf über sechs Wochen dauert rund 25 s. */
"use strict";
const { lauf, F, fehler } = require("../tests/sim/monate.cjs");
(async () => {
  const [a, b, wochen, h] = process.argv.slice(2).filter((x) => !x.startsWith("--")).map(Number), V = [], ok = (x, y) => (Number.isFinite(x) ? x : y);
  for (let s = ok(a, 1); s < ok(b, 7); s++) { const x = await lauf(s, ok(wochen, 6), ok(h, 0.5)); if (x) V.push([s, x]); }
  for (const [k, L] of [...F].sort((x, y) => y[1].length - x[1].length)) { console.log(`\n### ${k}: ${L.length}`); for (const t of L.slice(0, 3)) console.log("   " + t.slice(0, 520)); }
  if (process.argv.includes("--verlauf")) for (const [s, x] of V) console.log(`s${s} ` + x.verlauf.map((v) => `${v.mo.slice(5)}${v.erh ? "E" : ""} ${v.ziel}/${v.plan}/${v.ist} h${v.hart} t${v.tage}`).join(" · "));
  const n = fehler().length; console.log(`\nMONATE-SZENARIEN: ${n ? `${n} Arten von Fehlern` : "bestanden"} (${V.length} Läufe)`); process.exit(n ? 1 : 0);
})();
