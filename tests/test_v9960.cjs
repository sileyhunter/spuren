// V9.96.0 Register wie enduco (register-enduco-1.0): Home · Kalender · Plan · Analyse · Karte · Profil
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const H = R("index.html");

test("Leiste: Home, Kalender, Plan, Analyse, Karte, Profil in dieser Reihenfolge, sechs Spalten", () => {
  const nav = H.match(/<nav class="leiste"[\s\S]*?<\/nav>/)[0];
  const gruppen = [...nav.matchAll(/data-gruppe="([a-z]+)"/g)].map((m) => m[1]);
  assert.deepEqual(gruppen, ["heute", "kalender", "plan", "analyse", "karte", "profil"]);
  const namen = [...nav.matchAll(/<span>([^<]+)<\/span><\/button>/g)].map((m) => m[1]);
  assert.deepEqual(namen, ["Home", "Kalender", "Plan", "Analyse", "Karte", "Profil"]);
  assert.match(H, /nav\.leiste \{[^}]*repeat\(6, minmax\(0, 1fr\)\)/);
});

test("Profil: eigener Bereich in der Leiste, Labor, Wissen und Enduco-Datenbestand gehören dazu; kein Knopf mehr oben rechts", () => {
  assert.match(H, /id="view-profil"[\s\S]{0,120}id="profil-seite"/);
  assert.match(H, /profil: \["profil", "labor", "wissen", "bibliothek"\]/);
  assert.match(H, /labor: \["profil", "Labor"\]/);
  assert.ok(!H.includes('id="btn-einst"'), "der Profilknopf oben rechts ist weg");
  assert.match(H, /profil: \{[^\n]*\n[^\n]*V59\.profilSeite\(\)/);
  const names = JSON.parse(H.match(/const TAB_NAMES = (\[[^\]]+\])/)[1].replace(/\s+/g, " "));
  assert.ok(names.includes("profil"));
});

test("Profil-Seite: Ressourcen, Training, Allgemein – nichts aus dem alten Profilblatt geht verloren", () => {
  const s = R("js/v59.js");
  const ab = s.slice(s.indexOf("V.profilSeite = function"), s.indexOf("V.einstellungen = function"));
  for (const z of ["wissen", "laktat#zc-card", '"laktat"', "einstellungen", "einstellungen#direkt", '"labor"', "bibliothek"]) assert.ok(ab.includes(z), "Zeile fehlt: " + z);
  for (const z of ["plan-modell", "plan-einstellungen", "plan-tests"]) assert.ok(!ab.includes(z), "V9.99.24: nur noch unter Plan verwalten: " + z);
  for (const t of ["Intensitätszonen", "Trainingsmetriken", "Wissen", "Labor"]) assert.ok(ab.includes(`"${t}"`), t);
  for (const t of ["Trainingsmodell", "Planeinstellungen", "Testkalender"]) assert.ok(!ab.includes(`"${t}"`), "nur noch unter Plan verwalten: " + t);
  // das Blatt «Einstellungen» behält Daten, Darstellung und ausgeblendete Karten
  const bl = s.slice(s.indexOf("V.einstellungen = function"));
  for (const id of ["es-direkt", "es-verlauf", "es-bed", "es-aus"]) assert.ok(bl.includes(`id="${id}"`), id);
});

test("Profilbild: der Kreis in der Leiste trägt das Foto, die Demo kennt es nie", () => {
  const s = R("js/v59.js");
  assert.match(s, /getElementById\("nav-profil-kreis"\)/);
  assert.match(s, /PB_KEY = "sf\.profilbild"/);
  assert.match(R("css/v6.css"), /nav\.leiste button \.nav-kreis \{[^}]*border-radius: 50%/);
});
