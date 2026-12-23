#!/usr/bin/env node
/* Touren und Alltag in der Woche (V9.99.144): zufällige Wochen mit Skitour, Langlauf, Wandern und Traillauf, geplant und spontan, gegen die Regeln aus tests/sim/touren.cjs.
   node tools/touren_szenarien.cjs [Wochen, Standard 150] [Startwert, Standard 7] [--beispiele]
   Alles erfunden; keine echten Daten, kein Passwort. Exit 1, wenn eine Regel verletzt ist. */
"use strict";
const S = require("../tests/sim/touren.cjs");
(async () => {
  const arg = process.argv.slice(2), z = arg.filter((a) => !a.startsWith("--")).map(Number), n = z[0] || 150, seed = z[1] || 7;
  const A = await S.geplant(n, seed), B = await S.mitten(Math.round(n / 2), seed), v = B.vorschlaege; delete B.vorschlaege;
  let fehler = 0;
  for (const [name, R] of [[`${n} Wochen mit geplanten Touren`, A], [`${Math.round(n / 2)} Wochen mitten drin, ${v} Vorschläge angenommen`, B]]) {
    console.log(`\n${name}`); const K = Object.keys(R); if (!K.length) console.log("  nichts auffällig");
    for (const k of K) { const f = S.FEHLER.includes(k); if (f) fehler += R[k].length; console.log(`  ${f ? "FEHLER " : "Hinweis"} ${k}: ${R[k].length}`); if (arg.includes("--beispiele") || f) for (const t of R[k].slice(0, 3)) console.log("     " + t); }
  }
  console.log(`\nTOUREN-SZENARIEN: ${fehler ? fehler + " Verstösse" : "bestanden"}`); process.exit(fehler ? 1 : 0);
})();
