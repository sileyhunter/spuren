/* V9.99.65 – Karte: Bedienung der Blätter und kleine Darstellungsfehler (karte-bedienung-1.0).
   Quelltext-Prüfungen plus ein Baustein (Wind im Planer) gegen eine Attrappe; das Verhalten im Browser prüft tools/durchklick_karte_bedienung.py.
   Alle Werte in diesem Test sind erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("Ebenen-Blatt: «Weitere Ebenen» und «Quellen und Lizenzen» zeigen ihr Pfeilzeichen (auf dem Handy fehlte es)", () => {
  const css = R("css/v6.css");
  assert.match(css, /\.lay-mehr > summary, \.lay-quellen > summary \{ display: flex; align-items: center; gap: 6px; list-style: none; \}/);
  assert.match(css, /\.lay-mehr > summary::-webkit-details-marker, \.lay-quellen > summary::-webkit-details-marker \{ display: none; \}/);
  assert.match(css, /\.lay-mehr > summary::before, \.lay-quellen > summary::before \{ content: "▸"/);
  assert.match(css, /\.lay-mehr\[open\] > summary::before, \.lay-quellen\[open\] > summary::before \{ transform: rotate\(90deg\); \}/);
  const h = R("index.html");
  assert.match(h, /<details class="lay-mehr" id="lay-mehr">\s*<summary>Weitere Ebenen<\/summary>/);
  assert.match(h, /<details class="lay-quellen" id="lay-quellen"><summary>Quellen und Lizenzen<\/summary>/);
});

test("Ebenen öffnen schliesst Filter-/Gespeichert-Blatt und Sportwahl (wie Wind und Sport es schon tun)", () => {
  const h = R("index.html");
  assert.match(h, /if \(open\) \{ panelZu\(\); sportBlattZu\(\); regionZeigen\(regionJetzt\(\)\); aktivNeu\(\); \}/);
  // die Gegenstücke, auf die sich das stützt, gibt es weiter
  assert.match(h, /function panelZu\(\) \{ document\.getElementById\("panel"\)\.classList\.add\("closed"\); \}/);
  assert.match(h, /function sportBlattZu\(\)/);
});

/** Bausteine «Wind im Planer» aus index.html gegen eine Attrappe laufen lassen. */
function windWelt(planer, windAn) {
  const h = R("index.html");
  const g = h.match(/function windPlanerGesperrt\(\)[^\n]*\n/)[0], s = h.match(/function windPlanerSperre\(\)[^\n]*\n/)[0];
  const attr = {};
  const knopf = { setAttribute: (k, v) => { attr[k] = v; }, removeAttribute: (k) => { delete attr[k]; } };
  const ctx = {
    document: { querySelector: () => ({ classList: { contains: (c) => c === "planning" && planer } }), getElementById: (id) => (id === "btn-wind" ? knopf : null) },
    windOffen: () => windAn,
  };
  vm.runInNewContext(g + s + "this.gesperrt = windPlanerGesperrt; this.sperre = windPlanerSperre;", ctx);
  return { ctx, attr };
}

test("Wind im Planer: einschalten gesperrt (Blatt ausgeblendet), ausschalten erlaubt, ohne Planer alles frei", () => {
  let w = windWelt(true, false);
  assert.equal(w.ctx.gesperrt(), true);
  w.ctx.sperre(); assert.equal(w.attr["aria-disabled"], "true");
  w = windWelt(true, true);
  assert.equal(w.ctx.gesperrt(), false, "war Wind schon an, lässt es sich im Planer ausschalten");
  w.ctx.sperre(); assert.equal(w.attr["aria-disabled"], undefined);
  w = windWelt(false, false);
  assert.equal(w.ctx.gesperrt(), false);
  w.attr["aria-disabled"] = "true"; w.ctx.sperre(); assert.equal(w.attr["aria-disabled"], undefined, "Sperre fällt mit dem Planer weg");
});

test("Wind-Knopf: im Planer kein Tipp ins Leere (Sperre vor dem Umschalten, danach neu setzen), Kachel ausgegraut", () => {
  const h = R("index.html");
  assert.match(h, /\$\("btn-wind"\)\.addEventListener\("click", \(\) => \{\s*if \(windPlanerGesperrt\(\)\) return;/);
  assert.match(h, /windAuf\(!windOffen\(\)\); if \(windOffen\(\)\) \{ ebenenZu\(\); panelZu\(\); \}\s*windPlanerSperre\(\);/);
  assert.match(h, /windPlanerSperre\(\);\s+\/\/ karte-bedienung-1\.0: Wind-Kachel im Planer ausgegraut\s*\n\s*document\.body\.classList\.toggle\("plan-aktiv"/);
  assert.match(R("css/v6.css"), /#btn-wind\[aria-disabled="true"\] \{ opacity: \.45; \}/);
  // das Blatt bleibt im Planer ausgeblendet (Entscheid wind-unten-1.0), darum die Sperre
  assert.match(h, /\.map-wrap\.planning \.wind-blatt \{ display: none; \}/);
});

test("Kartentyp-Beschriftungen: kein «-&shy;» mehr (zeigte «MTB--Routen»), lange Wörter trennen weiter sauber", () => {
  const h = R("index.html");
  assert.doesNotMatch(h, /-&shy;/);
  assert.match(h, /<span class="kn">MTB-Routen<\/span>/);
  assert.match(h, /Wander&shy;wege/);
});

test("Planer: Zeitspanne bricht nur am Strich um, Kachelbeschriftung passt, Leerzeichen in «Achtung: Gravel-Abschnitte»", () => {
  const ui = R("js/routen-ui.js"), css = R("css/v6.css");
  assert.match(ui, /<small><span class="nw">\$\{dur\(band\[0\]\)\}<\/span>–<span class="nw">\$\{dur\(band\[1\]\)\}<\/span><\/small>/);
  assert.match(css, /\.rp-res \.nw \{ white-space: nowrap; \}/);
  assert.match(css, /\.rp-res > div > span:first-child \{ font-size: clamp\(9px, 2\.6vw, 11px\); letter-spacing: 0; \}/);
  assert.match(css, /\.rp-grvbox > summary > b \{ margin-right: \.35em; \}/);
});

test("Training → Route: «Trainingsziel» über die ganze Breite", () => {
  assert.match(R("js/training-ui.js"), /<label class="tr-voll">Trainingsziel <select id="tr-ziel">/);
  assert.match(R("css/v6.css"), /\.tr-voll \{ grid-column: 1 \/ -1; \}/);
  assert.match(R("index.html"), /\.tr-grid \{ display: grid; grid-template-columns: repeat\(auto-fill, minmax\(140px, 1fr\)\)/);
});

test("CSS dieser Etappe: nur Variablen, keine festen Farben", () => {
  const css = R("css/v6.css");
  const i = css.indexOf("/* ---------- V9.99.65 karte-bedienung-1.0");
  assert.ok(i > 0, "Abschnitt vorhanden");
  const teil = css.slice(i);
  assert.doesNotMatch(teil, /#[0-9a-fA-F]{3,8}\b/);
  assert.doesNotMatch(teil, /rgba?\(/);
  assert.doesNotMatch(teil, /color-mix/);
});

test("Dokumentation und Zwischenspeicher: V9.99.65", () => {
  assert.match(R("CHANGELOG.md"), /## V9\.99\.65 · 14\.12\.2026 · Karte: Bedienung/);
  assert.match(R("docs/offen-nach-v55.md"), /karte-bedienung-1\.0/);
  assert.match(R("docs/anleitung/dateien.md"), /karte-bedienung-1\.0/);
  assert.match(R("docs/anleitung/bedienung-design.md"), /karte-bedienung-1\.0/);
  assert.match(R("CLAUDE.md"), /durchklick_karte_bedienung/);
  assert.match(R("sw.js"), /const CACHE = "notebook-v99965-karte-bedienung-2026-12-14";|const CACHE = "notebook-v99966-checkin-2026-12-14";|const CACHE = "notebook-v99967-zahlen-2026-12-14";|const CACHE = "notebook-v99968-monitoring-2026-12-14";|const CACHE = "notebook-v99969-planer-reiter-2026-12-14";|const CACHE = "notebook-v99970-analyse-2026-12-14"|const CACHE = "notebook-v99971-karte-skitour-text-2026-12-14";|const CACHE = "notebook-v99972-effizienz-2026-12-14"|const CACHE = "notebook-v99973-wissen-links-2026-12-14";|const CACHE = "notebook-v99974-karte-zaehlung-2026-12-14";/);
});
