/* Analyse-Tab, Kopf und Kacheln im Massstab des enduco-Bilds 084 (analyse-kacheln-enduco-1.0, Etappe E «Analyse-Blätter wie enduco»): kleinere Sportart-Pille, mehr Luft unter dem Kopf,
   kompaktere Kacheln, Abstand 17. Das Verhalten im Browser prüft tools/durchklick_analyse_kacheln.py. Alle Werte in diesem Test sind erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const css = R("css/v6.css"), ui = R("js/v7-ui.js");
const k = css.search(/\/\* -{10} V9\.99\.\d+ analyse-kacheln-enduco-1\.0/);
const rest = css.slice(k), ende = rest.indexOf("/* ---------- V9.99.", 10);
const block = ende > 0 ? rest.slice(0, ende) : rest;
const regeln = block.replace(/\/\*[\s\S]*?\*\//g, "");

test("css/v6.css: Abschnitt analyse-kacheln-enduco-1.0 nur mit Variablen (keine festen Farben, kein color-mix, kein inset)", () => {
  assert.ok(k > 0);
  assert.doesNotMatch(regeln, /color-mix|inset|#[0-9a-fA-F]{3,8}\b|rgba?\(/);
});

test("Alle Regeln gelten nur im Analyse-Tab (#view-analyse): die Klassen v7-karte und v7-gitter nutzen auch Plan und Heute", () => {
  const zeilen = regeln.split("\n").filter((z) => /^[#.]/.test(z));
  assert.ok(zeilen.length >= 12);
  for (const z of zeilen) {
    const sel = z.slice(0, z.indexOf("{")).trim();
    for (const teil of sel.split(",").map((x) => x.trim())) assert.match(teil, /^#view-analyse /, "nicht eingegrenzt: " + teil);
  }
});

test("Masse wie enduco 084: Pille 32 hoch, Luft unter dem Kopf 26, Abstand der Kacheln 17, Kartenrand 13/16/12, Paar ohne Mindesthöhe", () => {
  const re = (s) => assert.match(regeln, s);
  re(/\.v7-kopf\.top \{ padding: 10px 18px 26px; \}/);
  re(/\.v7-an-sport \{ min-height: 32px;/);
  re(/\.v7-gitter \{ gap: 17px; \}/);
  re(/\.v7-karte \{ gap: 6px; padding: 13px 16px 12px; \}/);
  re(/\.v7-kartenpaar \{ gap: 17px; \}/);
  re(/\.v7-kartenpaar > \.card \{ min-height: 0; padding: 13px 14px 12px; \}/);
  re(/\.v7-k-kopf svg:last-child \{ width: 14px; height: 14px; \}/);
});

test("Kurven in den Karten: Trainingsumfang 86, Monitoring 88 (vorher 92 und 96); Fusszeilen und Inhalt der Karten bleiben", () => {
  assert.match(ui, /\{ h: 86, min: 0, aria: `Training Load je Woche/);
  assert.match(ui, /\{ h: 88, aria: "Fitness und Ermüdung der letzten 12 Wochen/);
  assert.match(ui, /Training Load je Woche · \$\{Math\.round/);
  assert.match(ui, /Trendmodell, keine Messung/);
});
