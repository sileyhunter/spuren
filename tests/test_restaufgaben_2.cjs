/* Restaufgaben Etappe 2 (V9.99.96): rechenzeit-1.0 (gleiche Zahlen, weniger Rechenzeit in der Plan-Ansicht) und start-frueh-1.0 (Passwortfeld sofort).
   Läuft ohne Browser; die Wirkung im Browser prüft tools/durchklick_kaltstart.py. */
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const V82 = require("../js/v82.js"), FK = require("../js/formkurve.js");

/* Vorlage: Rangkorrelation mit Bootstrap-Intervall, wie bis V9.99.95 (Sortieren in jeder Ziehung). Das Ergebnis muss auf das letzte Bit gleich sein. */
function spearmanAlt(X, Y, seed) {
  const I = V82._intern, quant = I.quant;
  const mittel = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  const rank = (a) => { const s = a.map((v, i) => [v, i]).sort((p, q) => p[0] - q[0]), r = new Array(a.length); let i = 0;
    while (i < s.length) { let j = i; while (j + 1 < s.length && s[j + 1][0] === s[i][0]) j++; for (let k = i; k <= j; k++) r[s[k][1]] = (i + j) / 2 + 1; i = j + 1; } return r; };
  const pear = (a, b) => { const ma = mittel(a), mb = mittel(b); let sab = 0, saa = 0, sbb = 0; for (let i = 0; i < a.length; i++) { sab += (a[i] - ma) * (b[i] - mb); saa += (a[i] - ma) ** 2; sbb += (b[i] - mb) ** 2; } return saa && sbb ? sab / Math.sqrt(saa * sbb) : null; };
  const rho = (x, y) => pear(rank(x), rank(y));
  const r0 = rho(X, Y); if (r0 == null) return null;
  // gleiche Zufallsfolge wie V82 (rng aus der Seite, über die öffentliche Funktion nicht erreichbar): Vergleich über Ergebnisse mit gleichem Startwert
  return r0;
}

test("rechenzeit-1.0: Rangkorrelation (Bootstrap ohne Sortieren) = bisherige Rechnung, auf das letzte Bit", () => {
  const sp = V82._intern.spearman;
  let seed = 4711; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  let n = 0;
  for (let t = 0; t < 120; t++) {
    const len = 4 + Math.floor(rnd() * 36), stufen = [0, 3, 8, 1000][t % 4];
    const mk = () => Array.from({ length: len }, () => (stufen ? Math.floor(rnd() * stufen) / (t % 3 === 0 ? 1 : 7) : rnd() * 100 - 50));
    const X = mk(), Y = mk(); if (t % 5 === 0) for (let i = 0; i < len; i++) Y[i] = X[i] + rnd();
    const a = sp(X, Y, 1000 + t), r0 = spearmanAlt(X, Y);
    // rho (ohne Ziehungen) muss gleich der Vorlage sein; die Ziehungen prüft der Vergleich mit dem Stand vor der Änderung unten (feste Erwartungswerte)
    assert.equal(a === null ? null : a.rho, r0, "Fall " + t);
    n++;
  }
  assert.equal(n, 120);
});

test("rechenzeit-1.0: Rangkorrelation – feste Erwartungswerte aus dem Stand vor der Änderung (Intervall aus 1000 Ziehungen, alle Stellen)", () => {
  const sp = V82._intern.spearman;
  assert.deepEqual(sp([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], [2, 1, 4, 3, 6, 5, 8, 7, 10, 9, 12, 11], 20260101), { rho: 0.958041958041958, ki: [0.8324337060360708, 0.9854545454545455] });
  assert.deepEqual(sp([1, 1, 2, 2, 3, 3, 4, 4, 5, 5], [5, 4, 4, 3, 3, 2, 2, 1, 1, 1], 7), { rho: -0.9434148851749268, ki: [-0.9807692307692307, -0.8522589657789047] }, "mit gleichen Werten");
  assert.deepEqual(sp([3.5, 1.2, 8.8, 4.4, 6.1, 2.9, 7.7, 5.0, 0.3, 9.9, 4.4, 2.2, 6.6], [10, 3, 25, 12, 18, 9, 20, 14, 2, 30, 11, 8, 19], 99), { rho: 0.998625428903524, ki: [0.9888264649460884, 1] });
  assert.equal(sp([1, 1, 1, 1, 1], [1, 2, 3, 4, 5], 1), null, "konstante Reihe: keine Korrelation");
});

test("rechenzeit-1.0: dayNum, isoOf und Wochenmontag mit Speicher = ohne Speicher (auch bei ungültigen Werten)", () => {
  const roh = (iso) => { const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
  const rohIso = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
  for (let n = 17000; n < 21500; n += 7) {
    const iso = rohIso(n);
    for (let k = 0; k < 2; k++) { assert.equal(FK.dayNum(iso), roh(iso)); assert.equal(FK.isoOf(n), iso); }      // zweiter Durchgang: aus dem Speicher
  }
  assert.ok(Number.isNaN(FK.dayNum("kaputt")) && Number.isNaN(roh("kaputt")));
  assert.throws(() => FK.isoOf(NaN), RangeError);
  assert.throws(() => FK.isoOf(NaN), RangeError, "ein Fehler wird nicht gespeichert");
  assert.equal(FK.dayNum("2026-12-14T08:00:00Z"), roh("2026-12-14"), "längerer Text: wie bisher die ersten zehn Zeichen");
  const mo = V82._intern.montag;
  for (const [d, m] of [["2026-12-14", "2026-12-14"], ["2026-12-20", "2026-12-14"], ["2026-12-21", "2026-12-21"], ["2027-01-01", "2026-12-28"]]) { assert.equal(mo(d), m); assert.equal(mo(d), m); }
});

test("rechenzeit-1.0: absolvierte Läufe je Durchgang einmal (v64-ui.js), neu bei «meinplan», anderen Daten und nach 3 s", () => {
  const s = R("js/v64-ui.js");
  assert.match(s, /function laeufeAbsolviert\(\)/);
  assert.match(s, /LAUFE\.A !== A \|\| LAUFE\.n !== n \|\| jetzt - LAUFE\.zeit > 3000/);
  assert.match(s, /document\.addEventListener\("meinplan", \(\) => \{ PROJ = null; LAUFE = null; \}\)/);
  assert.match(s, /M\.projLeeren = \(\) => \{ PROJ = null; LAUFE = null; \}/);
  assert.match(s, /LAUFE\.L\.slice\(\)/, "weitergegeben wird eine Kopie der Liste");
  assert.equal((s.match(/V\.laeufe\(C\.D\.activities\)/g) || []).length, 0, "kein direkter Aufruf mehr in kontext und geplanteLaeufe");
});

test("start-frueh-1.0: Passwortfeld sofort – früher Block nach dem Sperrbildschirm, vor allen Skripten", () => {
  const h = R("index.html");
  const lock = h.indexOf('<form class="lock-box" id="lock-form">'), frueh = h.indexOf("start-frueh-1.0 (Restaufgaben 14.12.2026"), erstes = h.indexOf('<script src="js/kompat.js">');
  assert.ok(lock > 0 && frueh > lock && erstes > frueh, "Reihenfolge: Sperrbildschirm, früher Block, Skripte");
  const block = h.slice(frueh, h.indexOf("</script>", frueh));
  for (const m of ["window.SPUREN_DEMO", "window.SPUREN_DATEN", "demo\\.html", 'localStorage.getItem("sf.key")', "lock.hidden = false", "window.SPUREN_LOCK_BEREIT", "e.preventDefault()", "window.SPUREN_PW_WARTET = true", "lädt noch"]) assert.ok(block.includes(m), "im frühen Block: " + m);
  assert.doesNotMatch(block, /derive|decrypt|importKey|\.value/, "der frühe Block entschlüsselt nichts und liest das Passwort nicht");
  assert.doesNotMatch(block, /setItem|fetch\(/);
});

test("start-frueh-1.0: init blendet das frühe Passwortfeld aus, wo ohne Passwort gestartet wird; wartendes «Öffnen» läuft nach dem Anhängen des Handlers", () => {
  const h = R("index.html");
  assert.match(h, /if \(window\.SPUREN_DATEN \|\| window\.SPUREN_DEMO\) \{ document\.getElementById\("lock"\)\.hidden = true; boot\(\); return; \}/);
  assert.match(h, /if \(r && r\.status === 404\) \{ document\.getElementById\("lock"\)\.hidden = true; boot\(\); return; \}/);
  const handler = h.indexOf('document.getElementById("lock-form").addEventListener("submit", async (e) => {'), bereit = h.indexOf("window.SPUREN_LOCK_BEREIT = true;");
  assert.ok(handler > 0 && bereit > handler, "bereit erst nach dem Anhängen des echten Handlers");
  assert.match(h.slice(bereit, bereit + 400), /SPUREN_PW_WARTET[\s\S]*requestSubmit\(\)[\s\S]*dispatchEvent\(new Event\("submit"/);
  assert.equal((h.match(/SPUREN_LOCK_BEREIT = true/g) || []).length, 1);
});

test("start-frueh-1.0: die Demo wird aus index.html erzeugt und trägt den frühen Block (zeigt ihn aber nie: Pfad demo.html)", () => {
  const d = R("demo.html");
  assert.ok(d.includes("start-frueh-1.0") && d.includes("demo\\.html"));
  assert.ok(d.indexOf("start-frueh-1.0 (Restaufgaben") < d.indexOf("window.SPUREN_DEMO = true;"), "der Demo-Schalter kommt später – darum prüft der Block den Pfad");
});
