/* V9.29.0 zeitformat-1.0 → V9.79.0 zeitformat-2.0 (Silas 02.12.2026: «zeit einheiten überall gleich»; 06.12.2026: «enduco gibt an xh xxmin und bei der Einheit selber
   dann jeweils block 1 zum beispiel xxmin xxsek»). Eine einzige Schreibweise für Zeitdauern (js/zeit.js): Gesamtdauer «1 h 18 min» (ab 10 min auf ganze Minuten),
   unter 10 min mit Sekunden «7 min 30 sek»; Blöcke in der Einheit genau («5 min 30 sek», ZEIT.block). Hier: die Funktion selbst, dass die bisherigen Formatierer
   (V6.dauerText, FK.fmtH, V76/V77/V91/V92, PS.zeit …) dieselbe Schreibweise liefern und dass nur die Schreibweise ändert (unter 10 min gleiche Sekunden, darüber
   höchstens 30 s Rundung), sowie die Verdrahtung (Skript lädt früh, ist offline verfügbar). Alles erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Z = require("../js/zeit.js");
const ROOT = path.join(__dirname, "..");
const lies = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");

test("Kennung und Grundform: «1h 18m», «7m 30s», «45s» (enduco-Schreibweise, zeitformat-3.0)", () => {
  assert.equal(Z.VERSION, "zeitformat-3.0");
  assert.equal(Z.hms(5520), "1h 32m");
  assert.equal(Z.hms(4680), "1h 18m");
  assert.equal(Z.hms(3390), "57m", "56:30 min: ab 10 min auf ganze Minuten");
  assert.equal(Z.hms(7200), "2h", "volle Stunden ohne «0m»");
  assert.equal(Z.hms(450), "7m 30s", "unter 10 min mit Sekunden");
  assert.equal(Z.hms(300), "5m");
  assert.equal(Z.hms(30), "30s");
  assert.equal(Z.hms(0), "0m");
  assert.equal(Z.hms(600), "10m");
  assert.equal(Z.hms(36000 + 61), "10h 1m", "zweistellige Stunden bleiben zweistellig");
  assert.equal(Z.hms(59.6), "1m", "auf ganze Sekunden gerundet, kein «60s»");
  assert.equal(Z.hms(599.6), "10m", "an der Grenze kein «9m 60s»");
  assert.equal(Z.hms(47160), "13h 6m");
});

test("Blöcke in der Einheit: genau, nie gerundet (ZEIT.block)", () => {
  assert.equal(Z.block(330), "5m 30s");
  assert.equal(Z.block(45), "45s");
  assert.equal(Z.block(750), "12m 30s", "ein Block von 12:30 bleibt 12m 30s (Gesamtdauer würde runden)");
  assert.equal(Z.block(3900), "1h 5m");
  assert.equal(Z.block(3600), "1h");
  assert.equal(Z.block(0), "0s", "wie enduco bei leerer Zone: «0s»");
  assert.equal(Z.block(null), "–");
});

test("zwei Sonderformen wie bei enduco: «01:40 h» (Trainingsdaten, hhmm) und «1:08 h» (Zeit in Zonen, hmm)", () => {
  assert.equal(Z.hhmm(6000), "01:40 h");
  assert.equal(Z.hhmm(1360200), "377:50 h", "Stunden dreistellig, auf die Minute gerundet");
  assert.equal(Z.hhmm(16140), "04:29 h");
  assert.equal(Z.hhmm(0), "00:00 h");
  assert.equal(Z.hhmm(-3660), "−01:01 h");
  assert.equal(Z.hhmm(59), "00:01 h", "59 s runden auf eine Minute");
  assert.equal(Z.hmm(4080), "1:08 h");
  assert.equal(Z.hmm(3120), "0:52 h");
  assert.equal(Z.hmm(31860), "8:51 h");
  assert.equal(Z.hmm(49500), "13:45 h");
  for (const f of [Z.hhmm, Z.hmm]) for (const x of [null, undefined, NaN, Infinity, "abc"]) assert.equal(f(x), "–");
});

test("Minuten, Stunden und Unterschiede rechnen auf dieselbe Sekunde um", () => {
  assert.equal(Z.min(92), "1h 32m");
  assert.equal(Z.min(7.5), "7m 30s");
  assert.equal(Z.std(1.5), "1h 30m");
  assert.equal(Z.std(13.1), "13h 6m");
  assert.equal(Z.diff(300), "+5m");
  assert.equal(Z.diff(-300), "−5m");
  assert.equal(Z.diff(0), "±0m");
});

test("fehlende oder ungültige Werte: «–», nie NaN oder undefined", () => {
  for (const f of [Z.hms, Z.min, Z.std, Z.diff, Z.block, Z.hhmm, Z.hmm]) for (const x of [null, undefined, NaN, Infinity, "abc"]) assert.equal(f(x), "–");
});

test("nur die Schreibweise ändert sich: unter 10 min gleiche Sekunden, darüber höchstens 30 s Rundung; Stunden und Minuten stimmen", () => {
  const zurueck = (t) => { let s = 0, m; if ((m = /(\d+)h/.exec(t))) s += +m[1] * 3600; if ((m = /(\d+)m/.exec(t))) s += +m[1] * 60; if ((m = /(\d+)s/.exec(t))) s += +m[1]; return s; };
  for (const s of [0, 1, 30, 59, 60, 61, 119, 330, 450, 599, 600, 629, 631, 2700, 3390, 3600, 3629, 5520, 7380, 27000, 47160, 756900]) {
    const r = zurueck(Z.hms(s));
    if (s < 600) assert.equal(r, s, `${s} s → ${Z.hms(s)}`);
    else assert.ok(Math.abs(r - s) <= 30, `${s} s → ${Z.hms(s)} (${r})`);
    assert.equal(zurueck(Z.block(s)), s, `block ${s} s → ${Z.block(s)}`);
  }
});

test("die bisherigen Formatierer liefern die neue Schreibweise (V6, V76, V77, V91, V92, Formkurve, Planer-Leiste)", () => {
  const V6 = require("../js/v6.js"), V76 = require("../js/v76.js"), V77 = require("../js/v77.js"), V91 = require("../js/v91.js"), V92 = require("../js/v92.js");
  const FK = require("../js/formkurve.js"), PS = require("../js/planer-schlank.js");
  assert.equal(V6.dauerText(5520), "1h 32m");
  assert.equal(V6.dauerText(2156), "36m", "Rundung wie bisher: ab 10m auf ganze Minuten");
  assert.equal(V6.dauerText(150), "2m 30s", "unter 10m auf die Sekunde");
  assert.equal(V6.dauerText(null), "–");
  assert.equal(V6.blockText(750), "12m 30s", "Block: genau");
  assert.equal(V6.blockText(null), "–");
  assert.equal(V76.dauerText(90), "1h 30m");
  assert.equal(V76.dauerText(45), "45m");
  assert.equal(V77.dauerText(90), "1h 30m");
  assert.equal(V91.dauerText(50), "50m");
  assert.equal(V91.dauerText(0), "", "keine Dauer: leer wie bisher");
  assert.equal(V92.dauer(80), "1h 20m");
  assert.equal(V92.dauer(40), "40m");
  assert.equal(FK.fmtH(46800), "13h");
  assert.equal(PS.zeit(7380), "2h 3m");
});

test("Verdrahtung: zeit.js lädt gleich nach kompat.js, vor allen anderen Skripten; offline im Service Worker; Demo gleich", () => {
  for (const f of ["index.html", "demo.html"]) {
    const h = lies(f), s = [...h.matchAll(/<script src="(js\/[^"]+)"/g)].map((m) => m[1]);
    assert.equal(s[0], "js/kompat.js", f);
    assert.equal(s[1], "js/zeit.js", f + ": zeit.js direkt danach");
  }
  assert.match(lies("sw.js"), /"js\/kompat\.js", "js\/zeit\.js", /);
});

test("Quelle: keine Anzeige hängt mehr « h» oder « min» an einen Zeit-Aufruf (hmm, dur, hm, std, dauerText …)", () => {
  const dateien = fs.readdirSync(path.join(ROOT, "js")).filter((f) => f.endsWith(".js") && f !== "wissen.js" && f !== "zeit.js").map((f) => "js/" + f).concat("index.html");
  const re = /(?<![\w.])(?:[A-Za-z_]\w*(?:\(\))?\.)?(?:hmm|hm|dur|tdur|std|dauerText|dauer)\(/g;
  const fehl = [];
  for (const f of dateien) {
    const s = lies(f);
    for (const m of s.matchAll(re)) {
      let d = 0, j = m.index + m[0].length - 1;
      for (; j < s.length; j++) { if (s[j] === "(") d++; else if (s[j] === ")") { d--; if (!d) break; } }
      if (/^\}\s?(h|min)(?![a-zäöüA-Z])/.test(s.slice(j + 1, j + 8)) || /^\s*\+\s*(["'`]) (h|min)\1/.test(s.slice(j + 1, j + 14))) fehl.push(f + ":" + s.slice(0, m.index).split("\n").length);
    }
  }
  assert.deepEqual(fehl, []);
});
