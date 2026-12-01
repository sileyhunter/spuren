"use strict";
/* V9.27.1 laktat-mehrere-1.0: mehrere Laktat-Messungen je Einheit sind gut erreichbar – «Weitere Messung eintragen» bei der Liste,
   das Formular wird nach dem Öffnen ins Bild geholt (es stand unter der Intervallliste, bis zu 1500 px unter dem Bildschirmrand). */
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs");
const ex = fs.readFileSync("js/explorer.js", "utf8"), sw = fs.readFileSync("sw.js", "utf8");

test("laktat-mehrere-1.0: unter den Karten steht «Weitere Messung eintragen» und öffnet denselben Dialog wie «Laktat hier»", () => {
  assert.match(ex, /id="ex-lp-mehr">Weitere Messung eintragen</);
  assert.match(ex, /\$\("ex-lp-mehr"\)[\s\S]{0,120}?onclick = \(\) => laktatDialog\(\)/);
  assert.match(ex, /\$\("ex-la"\)\.onclick = \(\) => laktatDialog\(\)/);
});

test("laktat-mehrere-1.0: das Formular wird beim Öffnen ins Bild geholt, nach dem Speichern die Liste", () => {
  assert.match(ex, /zeigen\(\);\s*\n\s*\$\("ex-lak"\)\.scrollIntoView\(\{ block: "start" \}\)/);
  assert.match(ex, /zeichne\(\); laktat\(\); \$\("ex-lak"\)\.scrollIntoView\(\{ block: "nearest" \}\)/);
});

test("laktat-mehrere-1.0: jede Messung bekommt ihre eigene ID aus Einheit und Zeit – eine zweite ersetzt die erste nicht", () => {
  assert.match(ex, /id: idFix \|\| `lp-\$\{ST\.a\.id\}-\$\{Math\.round\(t\)\}`/);
});

test("laktat-mehrere-1.0: Cache-Name erneuert", () => {
  assert.match(sw, /const CACHE = "notebook-v9271-[a-z0-9-]+-\d{4}-\d{2}-\d{2}";/);
});
