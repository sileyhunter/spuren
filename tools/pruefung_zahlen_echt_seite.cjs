/* Zahlen-Prüfung mit echten Daten (V9.99.102, zahlen-echt-1.0): Seitenlogik der Zyklus-Karte (PU.istWochen) und der Effizienz-Quelle (V82.*) auf den Einheiten aus stdin.
   Aufruf nur über tools/pruefung_zahlen_echt.py. Gibt nur Summen und Zählwerte aus, nie Namen oder Einheiten. */
"use strict";
const path = require("path");
const J = (f) => require(path.join(__dirname, "..", "js", f));
const FK = J("formkurve.js"); global.FK = FK;
const PU = J("plan-uebersicht.js"), V82 = J("v82.js");
const S = JSON.parse(require("fs").readFileSync(0, "utf8"));
const acts = (S.daten && S.daten.activities) || [];
const wochen = {};
for (const [mo, w] of PU.istWochen(acts, "1970-01-01", S.heute)) wochen[mo] = [PU.SP.reduce((s, k) => s + w.h[k], 0), PU.SP.reduce((s, k) => s + w.tl[k], 0)];
const zonen = (S.daten && S.daten.config && S.daten.config.zonen) || null;
const rad = V82.radEffizienz(acts, zonen, S.heute), lauf = V82.laufEffizienz(acts);
const n = (f) => acts.filter(f).length;
process.stdout.write(JSON.stringify({
  wochen,
  effizienz: { quelle: V82.effQuelle(rad, lauf), rad: n((a) => a.sport === "rad"), rad_bloecke: n((a) => a.sport === "rad" && V82.effBlock(a)), lauf: n((a) => a.sport === "lauf"), lauf_bloecke: n((a) => a.sport === "lauf" && V82.effBlock(a)) },
}));
