#!/usr/bin/env node
/* Plan-Qualität (V9.99.55): die Szenarien aus tests/sim/plan-szenarien.cjs laufen lassen und als Tabelle ausgeben.
   node tools/plan_szenarien.cjs            → Kurzfassung (ein Block je Szenario, Abweichungen darunter)
   node tools/plan_szenarien.cjs --md       → Markdown-Tabelle (Szenario, Erwartung, Ergebnis, ok, Beleg)
   node tools/plan_szenarien.cjs A3 E1 …    → nur diese Kennungen
   Alles mit erfundenem Athleten (tests/sim/athlet.cjs); keine echten Daten, kein Passwort. */
"use strict";
const S = require("../tests/sim/plan-szenarien.cjs");
(async () => {
  const arg = process.argv.slice(2), md = arg.includes("--md"), nur = arg.filter((a) => !a.startsWith("--"));
  const Z = await S.laufen(nur.length ? { nur } : {});
  if (md) {
    const c = (t) => String(t == null ? "" : t).replace(/\|/g, "/").replace(/\n/g, " ");
    console.log("| Kennung | Szenario | Erwartung nach Regel | Ergebnis | ok | Abweichungen und Hinweise |\n|---|---|---|---|---|---|");
    for (const z of Z) console.log(`| ${z.id} | ${c(z.name)} | ${c(z.erwartung)} | ${c(z.ergebnis)} | ${z.ok ? "ok" : "ABWEICHUNG"} | ${c(S.kurzMeld(z.meldungen).slice(0, 6).join("; "))} |`);
    console.log("\n### Belege (erfundene Wochenlisten)\n");
    for (const z of Z) console.log(`- **${z.id}** ${c(z.beleg)}`);
  } else {
    for (const z of Z) {
      console.log(`\n[${z.ok ? "ok " : "ABW"}] ${z.id} ${z.name}\n   Ergebnis: ${z.ergebnis}`);
      for (const x of S.kurzMeld(z.meldungen).slice(0, 12)) console.log("     " + x);
    }
  }
  const bad = Z.filter((z) => !z.ok);
  console.error(`\n${Z.length} Szenarien, ${bad.length} mit Abweichung`);
  process.exit(bad.length ? 1 : 0);
})();
