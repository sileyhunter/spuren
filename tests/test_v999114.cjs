// V9.99.114 «Ansehen» im Testzentrum (ansehen-stufe-1.0, js/v5-ui.js): Tests, deren erste Stufen ohne Laktat sind, öffnen mit der ersten Stufe mit Wert (erfundene Werte).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const src = fs.readFileSync(path.join(__dirname, "..", "js", "v5-ui.js"), "utf8");

test("«Ansehen» wählt die erste Stufe mit Laktatwert, nicht fest Stufe 1", () => {
  const zeile = src.split("\n").find((l) => l.includes('b.dataset.a === "show"'));
  assert.ok(zeile, "Zeile mit dem Ansehen-Knopf der Testbibliothek");
  assert.ok(/ersteStufe/.test(zeile) && /p\.la != null/.test(zeile), "erste Stufe mit Laktat");
  assert.ok(!/nr:\s*1\s*\}/.test(zeile.replace(/ersteStufe \? ersteStufe\.nr : 1/, "")), "keine feste Stufe 1 mehr");
});

test("Die Karte «Ausgewählte Messung» fällt auf die erste Stufe mit Wert zurück", () => {
  const zeile = src.split("\n").find((l) => l.includes("const p = t.punkte.find((x) => x.nr === LZ.sel.nr)"));
  assert.ok(zeile && /\|\| t\.punkte\.find\(\(x\) => x\.la != null\) \|\| \{\}/.test(zeile));
});

test("Auswahllogik mit erfundenen Stufen: Laktat erst ab Stufe 3", () => {
  const punkte = [{ nr: 1, la: null }, { nr: 2, la: null }, { nr: 3, la: 1.2 }, { nr: 4, la: 1.4 }];
  const erste = punkte.find((p) => p.la != null);
  assert.equal(erste.nr, 3);
  const gewaehlt = punkte.find((x) => x.nr === 1 && x.la != null) || punkte.find((x) => x.la != null) || {};
  assert.equal(gewaehlt.nr, 3, "gewählte Stufe 1 hat keinen Wert: erste mit Wert");
});
