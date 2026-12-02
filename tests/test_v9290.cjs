/* V9.29.0 zeitformat-1.0 (Silas 02.12.2026: «zeit einheiten überall gleich bitte wenn möglich am besten h:min:sek»).
   Eine einzige Schreibweise für Zeitdauern: h:mm:ss (js/zeit.js). Hier: die Funktion selbst, dass die bisherigen Formatierer (V6.dauerText, FK.fmtH,
   V76/V77/V91/V92, PS.zeit …) dieselbe Schreibweise liefern und dass kein Wert sich ändert (gleiche Sekunden, alte und neue Anzeige), sowie die
   Verdrahtung (Skript lädt früh, ist offline verfügbar). Alles erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Z = require("../js/zeit.js");
const ROOT = path.join(__dirname, "..");
const lies = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");

test("Kennung und Grundform h:mm:ss", () => {
  assert.equal(Z.VERSION, "zeitformat-1.0");
  assert.equal(Z.hms(5520), "1:32:00");
  assert.equal(Z.hms(3390), "0:56:30");
  assert.equal(Z.hms(30), "0:00:30");
  assert.equal(Z.hms(0), "0:00:00");
  assert.equal(Z.hms(36000 + 61), "10:01:01", "zweistellige Stunden bleiben zweistellig");
  assert.equal(Z.hms(59.6), "0:01:00", "auf ganze Sekunden gerundet, kein 0:00:60");
});

test("Minuten, Stunden und Unterschiede rechnen auf dieselbe Sekunde um", () => {
  assert.equal(Z.min(92), "1:32:00");
  assert.equal(Z.min(7.5), "0:07:30");
  assert.equal(Z.std(1.5), "1:30:00");
  assert.equal(Z.std(13.1), "13:06:00");
  assert.equal(Z.diff(300), "+0:05:00");
  assert.equal(Z.diff(-300), "−0:05:00");
  assert.equal(Z.diff(0), "±0:00:00");
});

test("fehlende oder ungültige Werte: «–», nie NaN oder undefined", () => {
  for (const f of [Z.hms, Z.min, Z.std, Z.diff]) for (const x of [null, undefined, NaN, Infinity, "abc"]) assert.equal(f(x), "–");
});

test("kein Wert ändert sich: alte Anzeige und neue Anzeige haben dieselbe Sekundenzahl", () => {
  const alt = [[5520, "1:32 h"], [3390, "56:30 min"], [2700, "45 min"], [30, "30 s"], [3600, "1:00 h"], [27000, "7:30 h"]];
  const sek = (txt) => {
    let m;
    if ((m = /^(\d+):(\d{2}) h$/.exec(txt))) return +m[1] * 3600 + +m[2] * 60;
    if ((m = /^(\d+):(\d{2}) min$/.exec(txt))) return +m[1] * 60 + +m[2];
    if ((m = /^(\d+) min$/.exec(txt))) return +m[1] * 60;
    if ((m = /^(\d+) s$/.exec(txt))) return +m[1];
    throw new Error(txt);
  };
  const zurueck = (hms) => { const [h, mi, s] = hms.split(":").map(Number); return h * 3600 + mi * 60 + s; };
  for (const [s, txt] of alt) assert.equal(zurueck(Z.hms(sek(txt))), sek(txt), `${txt} → ${Z.hms(sek(txt))}`);
});

test("die bisherigen Formatierer liefern h:mm:ss (V6, V76, V77, V91, V92, Formkurve, Planer-Leiste)", () => {
  const V6 = require("../js/v6.js"), V76 = require("../js/v76.js"), V77 = require("../js/v77.js"), V91 = require("../js/v91.js"), V92 = require("../js/v92.js");
  const FK = require("../js/formkurve.js"), PS = require("../js/planer-schlank.js");
  assert.equal(V6.dauerText(5520), "1:32:00");
  assert.equal(V6.dauerText(2156), "0:36:00", "Rundung wie bisher: ab 10 min auf ganze Minuten");
  assert.equal(V6.dauerText(150), "0:02:30", "unter 10 min auf die Sekunde");
  assert.equal(V6.dauerText(null), "–");
  assert.equal(V76.dauerText(90), "1:30:00");
  assert.equal(V76.dauerText(45), "0:45:00");
  assert.equal(V77.dauerText(90), "1:30:00");
  assert.equal(V91.dauerText(50), "0:50:00");
  assert.equal(V91.dauerText(0), "", "keine Dauer: leer wie bisher");
  assert.equal(V92.dauer(80), "1:20:00");
  assert.equal(V92.dauer(40), "0:40:00");
  assert.equal(FK.fmtH(46800), "13:00:00");
  assert.equal(PS.zeit(7380), "2:03:00");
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
