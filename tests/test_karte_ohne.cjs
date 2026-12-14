/* karte-ohne-1.0 (V9.99.84) – die Brücke zwischen den Ansichten (window.APP: Tabwechsel, Tagesblatt, Kalenderwoche, Kalenderliste) entsteht auch ohne Karte
   (Befund F10 des Abschlusstests: sie hing am Start des Planers, der erst am Ende von initMap() läuft; ohne MapLibre oder ohne WebGL2 blieb sie leer und
   Tagesblatt und Wochenstreifen im Kalender taten nichts, ohne Fehlermeldung).
   Statisch: appBruecke() steht ausserhalb von initPlanner(), initPlanner() und initKarte() benutzen sie, Dokumentation und Werkzeuge sind nachgeführt.
   Simulation in Node: die Funktion wird aus index.html herausgelesen und mit Attrappen ausgeführt (mit und ohne Karte).
   Das Verhalten im Browser (MapLibre gesperrt, kein WebGL2) prüft tools/durchklick_karte_ohne.py. Alle Werte sind erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const index = R("index.html");
const iBruecke = index.indexOf("function appBruecke()");
const iPlaner = index.indexOf("function initPlanner()");
const iKarte = index.indexOf("function initKarte()");
const iKarteEnde = index.indexOf("initKarte();", iKarte + 20);
const quelle = (ab) => { const m = index.slice(ab).match(/^function [\s\S]*?\n}\n/); return m ? m[0] : ""; };

test("appBruecke() steht ausserhalb von initPlanner() und liefert alle fünf Funktionen", () => {
  assert.ok(iBruecke > 0, "function appBruecke() vorhanden");
  assert.ok(iPlaner > iBruecke, "appBruecke() steht vor initPlanner(), nicht darin");
  const q = quelle(iBruecke);
  for (const k of ["showTab", "setPlanActive", "tagBlatt", "kalenderWoche", "kalenderListe"]) assert.match(q, new RegExp("\\b" + k + "\\b"), k + " in der Brücke");
  assert.doesNotMatch(q, /maplibregl|new\s+RT|RTUI/, "die Brücke selbst braucht weder MapLibre noch den Routenplaner");
});

test("initPlanner() setzt window.APP über appBruecke(); initKarte() holt es nach, wenn die Karte fehlt", () => {
  const planer = quelle(iPlaner);
  assert.match(planer, /window\.APP\s*=\s*appBruecke\(\)/, "initPlanner() benutzt appBruecke()");
  assert.doesNotMatch(planer, /window\.APP\s*=\s*\{/, "keine zweite, abweichende Liste in initPlanner()");
  const karte = quelle(iKarte);
  const iMap = karte.indexOf("initMap();");
  const iApp = karte.indexOf("if (!window.APP) window.APP = appBruecke();");
  assert.ok(iMap > 0 && iApp > iMap, "initKarte(): nach initMap() steht «if (!window.APP) window.APP = appBruecke();»");
  assert.ok(iKarteEnde > iKarte, "initKarte() wird aufgerufen");
});

/* ---------- Simulation: die Funktion wirklich ausführen ---------- */
function lauf(mitKarte) {
  const log = [];
  const ctx = {
    map: mitKarte ? { id: "karte" } : null,
    showTab: (t) => log.push("showTab:" + t),
    setPlanActive: (on) => log.push("setPlanActive:" + on),
    TABS: { kalender: { blatt: (ds) => log.push("blatt:" + ds), zurWoche: (mo) => log.push("zurWoche:" + mo), zurListe: (ds) => log.push("zurListe:" + ds) } },
  };
  vm.createContext(ctx);
  vm.runInContext("let map = this.map;\n" + quelle(iBruecke) + "\nthis.B = appBruecke();", ctx);
  return { B: ctx.B, log };
}

test("ohne Karte: Tagesblatt, Kalenderwoche und Kalenderliste funktionieren; «Planer» führt auf die Karten-Ansicht", () => {
  const { B, log } = lauf(false);
  B.tagBlatt("2026-12-18");
  B.kalenderWoche("2026-12-14");
  B.kalenderListe("2026-12-18");
  B.setPlanActive(true);
  assert.deepEqual(log, ["blatt:2026-12-18", "showTab:kalender", "zurWoche:2026-12-14", "showTab:kalender", "zurListe:2026-12-18", "showTab:karte"]);
});

test("mit Karte: setPlanActive geht an den Planer weiter, der Rest ist gleich", () => {
  const { B, log } = lauf(true);
  B.setPlanActive(true);
  B.setPlanActive(false);
  B.tagBlatt("2026-12-19");
  B.showTab("plan");
  assert.deepEqual(log, ["setPlanActive:true", "setPlanActive:false", "blatt:2026-12-19", "showTab:plan"]);
});

test("Dokumentation und Werkzeuge nachgeführt (V9.99.84)", () => {
  assert.ok(fs.existsSync(path.join(__dirname, "..", "tools", "durchklick_karte_ohne.py")), "tools/durchklick_karte_ohne.py");
  assert.match(R("CHANGELOG.md"), /## V9\.99\.84 · 14\.12\.2026 · Karte ohne MapLibre: Kalender und Tagesblatt gehen weiter \(karte-ohne-1\.0\)/, "CHANGELOG");
  assert.match(R("docs/offen-nach-v55.md"), /\n375\./, "offen-nach-v55: Punkt 375");
  assert.match(R("docs/anleitung/dateien.md"), /V9\.99\.76/, "dateien.md");
  const cl = R("CLAUDE.md");
  assert.match(cl, /node --test tests\/test_karte_ohne\.cjs/, "CLAUDE.md: Test");
  assert.match(cl, /tools\/durchklick_karte_ohne\.py/, "CLAUDE.md: Durchklick");
});
