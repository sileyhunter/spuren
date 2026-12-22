/* V9.99.137 score-farbe-1.0 (claude/auftrag-score.md): Farbstufen und «Details» zum Score; reine Anzeige. Alles erfunden. */
"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const AN = require("../js/analyse.js"), R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("Stufen: grün ab 70, gelb 40–69, grau darunter; ohne Score keine Stufe", () => {
  for (const [s, w] of [[100, "gut"], [70, "gut"], [69, "mittel"], [40, "mittel"], [39, "tief"], [0, "tief"]]) assert.equal(AN.scoreStufe(s), w, String(s));
  for (const x of [null, undefined, NaN, "80"]) assert.equal(AN.scoreStufe(x), null);
});
test("Farbe nie rot; grau ist die gewöhnliche Textfarbe; nur Variablen", () => {
  const css = R("css/v6.css"), z = css.split("\n").filter((l) => /data-score/.test(l)).join("\n");
  assert.match(z, /data-score="gut"[^}]*var\(--ok-text\)/); assert.match(z, /data-score="mittel"[^}]*var\(--warn-text\)/); assert.match(z, /data-score="tief"[^}]*var\(--muted\)/); assert.doesNotMatch(z, /--bad/);
});
test("Anzeige: Chip in der Liste und in der Aktivität mit Stufe; Text sagt, was der Score nicht ist; Tabelle hinter «Details», zu beim Öffnen", () => {
  const v7 = R("js/v7-ui.js"), ex = R("js/explorer.js");
  assert.match(v7, /data-score="\$\{/); assert.match(ex, /data-score="\$\{/); assert.match(ex, /Sagt nichts über die Form des Tages/);
  assert.match(ex, /<details class="ex-score-mehr"><summary>Details/); assert.doesNotMatch(ex, /ex-score-mehr" open/);
});
test("Reine Anzeige: keine Rechenregel liest den Score", () => {
  for (const f of fs.readdirSync(path.join(__dirname, "..", "js")).filter((x) => x.endsWith(".js"))) {
    const q = R("js/" + f).replace(/\/\*[\s\S]*?\*\//g, ""); if (!/wkScore|scoreStufe/.test(q)) continue;
    assert.ok(["analyse.js", "explorer.js", "v56.js", "v7-ui.js"].includes(f), `${f} liest den Score`);
  }
});
