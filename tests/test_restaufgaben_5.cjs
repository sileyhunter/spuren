/* V9.99.99 Etappe 5 «Zeitformat je Bildschirm wie enduco» (Silas 14.12.2026: «je Bildschirm wie enduco»; löst die Regel vom 6.12.2026 «überall gleich» ab).
   Standard kompakt («1h 18m», «54m», «5m 17s»), zwei benannte Varianten nur für die Bildschirme, die bei enduco abweichen: Kennzahlen der Trainingsdaten («01:40 h»,
   ZEIT.hhmm) und «Zeit in Zonen» («1:08 h», ZEIT.hmm). Eigene Zeitformate bleiben verboten (tests/test_v9290.cjs). Alles erfunden. Aufruf: node --test tests/test_restaufgaben_5.cjs */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Z = require("../js/zeit.js");
const ROOT = path.join(__dirname, "..");
const R = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");

test("Standard kompakt, zwei Varianten, Kennung zeitformat-3.0", () => {
  assert.equal(Z.VERSION, "zeitformat-3.0");
  assert.deepEqual([4680, 7200, 3300, 450, 45, 600, 9900].map(Z.hms), ["1h 18m", "2h", "55m", "7m 30s", "45s", "10m", "2h 45m"]);
  assert.equal(Z.hhmm(16140), "04:29 h");
  assert.equal(Z.hmm(4080), "1:08 h");
  for (const t of [Z.hms(4680), Z.block(317), Z.min(54), Z.std(14), Z.diff(-300)]) assert.ok(!/ (h|min|sek)\b/.test(t), t);
});

test("Zeit in Zonen (Blatt «Intensitätsverteilung») nutzt ZEIT.hmm, die Erklärtexte bleiben kompakt", () => {
  const s = R("js/intensitaet-ui.js");
  assert.match(s, /sub: p \? window\.ZEIT\.hmm\(w\.z\[j\]\) : ""/);
  assert.match(s, /const std = \(s\) => window\.ZEIT\.hms\(s\);/);
});

test("Trainingsdaten: Kennzahl, Ø je Woche und Veränderung über ZEIT.hhmm, Einheitenliste über ZEIT.hms", () => {
  const s = R("js/trainingsdaten-ui.js");
  assert.match(s, /m === "s" \? window\.ZEIT\.hhmm\(v\)/);
  assert.match(s, /window\.ZEIT\.hhmm\(v\)\.replace\(\/ h\$\/, ""\)/);
  assert.match(s, /window\.ZEIT\.hms\(s\)/);
});

test("Plan-Übersicht, Workout-Verlauf und Wochenurteil: kompakt über ZEIT, kein eigenes Format", () => {
  const PU = require("../js/plan-uebersicht.js");
  assert.equal(PU.hm(9.1666667), "9h 10m");
  assert.equal(PU.hm(2), "2h");
  assert.equal(PU.hm(0.5), "30m");
  assert.match(R("js/historie-ui.js"), /const dauer = \(h\) => \(h > 0 \? window\.ZEIT\.hms\(Math\.round\(h \* 60\) \* 60\) : "–"\);/);
  const WU = require("../js/wochenurteil.js");
  const u = WU.urteil({ heute: "2026-11-09", tage: [], last: { akut: 600, chronisch: 500, wochen: 4, min7: 660 } });
  assert.ok(u && typeof u.vorschlag !== "undefined");
  assert.ok(!/\d:\d\d h/.test(JSON.stringify(u)), "kein «5:40 h» mehr im Urteil");
});

test("Wächter: keine langen Formen («1 h 18 min», «7 min 30 sek») werden zusammengesetzt; die Varianten hhmm und hmm nutzt nur ihr Bildschirm", () => {
  const dateien = fs.readdirSync(path.join(ROOT, "js")).filter((f) => f.endsWith(".js") && f !== "zeit.js" && f !== "wissen.js").map((f) => "js/" + f).concat("index.html");
  const fehl = [];
  for (const f of dateien) {
    const s = R(f);
    if (/\} h \$\{[^}]*\} min\b|\} min \$\{[^}]*\} sek\b/.test(s)) fehl.push(f + ": lange Form");
    if (/ZEIT\.hhmm\(/.test(s) && f !== "js/trainingsdaten-ui.js") fehl.push(f + ": ZEIT.hhmm gehört nur zu den Trainingsdaten");
    if (/ZEIT\.hmm\(/.test(s) && f !== "js/intensitaet-ui.js") fehl.push(f + ": ZEIT.hmm gehört nur zu «Zeit in Zonen»");
  }
  assert.deepEqual(fehl, []);
});

test("Dokumentation: Bildschirmliste, CHANGELOG und Cache-Name zu V9.99.99", () => {
  const d = R("docs/zeitformat-bildschirme.md");
  for (const w of ["Trainingsdaten", "Zeit in Zonen", "ZEIT.hhmm", "ZEIT.hmm", "Wöchentliche Übersicht", "Workout-Verlauf"]) assert.ok(d.includes(w), w);
  assert.match(R("CHANGELOG.md"), /V9\.99\.99/);
  assert.match(R("sw.js"), /notebook-v99999-restaufgaben-5-2026-12-14/);
});
