"use strict";
/* V9.27.2 laktat-eindeutig-1.0: Eine neue Messung ersetzt nie eine andere. Zur selben Zeit (gleiche Sekunde) bekommt sie eine eigene ID (-2, -3 …);
   vorher hiess die ID nur «lp-<Einheit>-<Sekunde>», die zweite Messung zur selben Zeit überschrieb die erste (und erbte deren Bestätigung). */
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs");
const ex = fs.readFileSync("js/explorer.js", "utf8"), sw = fs.readFileSync("sw.js", "utf8");

test("laktat-eindeutig-1.0: die ID einer neuen Messung wird hochgezählt, solange sie schon vorkommt; nur beim Ändern bleibt die alte ID", () => {
  assert.match(ex, /let lid = idFix;/);
  assert.match(ex, /if \(!lid\) \{ const basis = `lp-\$\{ST\.a\.id\}-\$\{Math\.round\(t\)\}`, da = new Set\(laktatPunkte\(\)\.map\(\(x\) => x\.id\)\); lid = basis; for \(let k = 2; da\.has\(lid\); k\+\+\) lid = `\$\{basis\}-\$\{k\}`; \}/);
  assert.match(ex, /Inbox\.upsert\("laktat_punkte", \{ id: lid,/);
  assert.doesNotMatch(ex, /id: idFix \|\| `lp-/);
});

test("laktat-eindeutig-1.0: die ID-Zählung hält für beliebige Reihenfolgen (Nachbau der Zeile)", () => {
  const neu = (act, t, vorhanden) => { const basis = `lp-${act}-${Math.round(t)}`, da = new Set(vorhanden); let lid = basis; for (let k = 2; da.has(lid); k++) lid = `${basis}-${k}`; return lid; };
  assert.equal(neu("g1", 4980, []), "lp-g1-4980");
  assert.equal(neu("g1", 4980, ["lp-g1-4980"]), "lp-g1-4980-2");
  assert.equal(neu("g1", 4980, ["lp-g1-4980", "lp-g1-4980-2"]), "lp-g1-4980-3");
  assert.equal(neu("g1", 4980, ["lp-g1-4980-2"]), "lp-g1-4980");
  assert.equal(neu("g1", 5400, ["lp-g1-4980", "lp-g1-4980-2"]), "lp-g1-5400");
});

test("laktat-eindeutig-1.0: der Dialog weist auf eine Messung zur selben Zeit hin (± 1 min), die bestätigte Karte sagt, wo man sie ändert", () => {
  assert.match(ex, /Zu dieser Zeit gibt es schon \$\{gleich\.length === 1 \? "eine Messung"/);
  assert.match(ex, /Math\.abs\(x\.t - t\) < 60/);
  assert.match(ex, /Bestätigt: nur noch über den Chat änderbar\./);
});

test("laktat-eindeutig-1.0: IDs mit Zähler brauchen im Einspielen nichts Besonderes (die ID ist ein freier Text, «gleiche ID ersetzt»)", () => {
  const md = fs.readFileSync("tools/merge_daily.py", "utf8");
  assert.match(md, /\("laktat_punkte", "laktat_punkte_add", lambda e: e\["id"\]\)/);
  assert.doesNotMatch(md, /re\.(fullmatch|match)\([^)]*lp-/);
});

test("laktat-eindeutig-1.0: Cache-Name erneuert", () => {
  assert.match(sw, /const CACHE = "notebook-v\d+-[a-z0-9-]+-\d{4}-\d{2}-\d{2}";/);   // V9.28.0: nicht auf v9272 festgenagelt, jede spätere Version erneuert den Namen
});
