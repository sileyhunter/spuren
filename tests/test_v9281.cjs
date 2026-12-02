/* V9.28.1 blatt-hoehe-1.0 (Silas 01.12.2026: «die karte hinten ist … überhaupt noch nicht fertig, dort funktionieren viel zu viele sachen noch nicht einfach genug»;
   02.12.: «karte ist nicht praktikabel, zu viele knöpfe, zu …»; weiter: 02.12. 19:11).
   Das kleine Planer-Blatt war fest 200 px hoch: Hinweiszeile und «Magnet» wurden abgeschnitten (mit Home-Balken blieben 49 von 140 px sichtbar), und viele
   Tippflächen der Karte waren kleiner als 44 px. Jetzt ist das kleine Blatt so hoch wie sein Inhalt, und alle Tippflächen der Karte sind mindestens 44 px.
   Hier: die Rechnung (rein, js/planer-schlank.js) und die Verdrahtung. Gemessen wird im Browser: tools/durchklick_karte.py (Abschnitt «V9.28.1»,
   Sichtbarkeit und Tippflächen bei 390 × 844 mit nachgestelltem Home-Balken). Alles erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const PS = require("../js/planer-schlank.js");
const ROOT = path.join(__dirname, "..");
const lies = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");

test("Kennung", () => {
  assert.equal(PS.VERSIONEN.blatt, "blatt-hoehe-1.0");
  assert.equal(PS.VERSION, "planer-schlank-1.0", "die Planer-Kennung bleibt");
});

test("Blatthöhen: klein nach Inhalt, halb 54 %, ganz 6 px unter dem oberen Rand", () => {
  assert.deepEqual(PS.blattHoehen(748, 278), { min: 278, half: 404, full: 742 });
  assert.equal(PS.blattHoehen(748, 277.2).min, 278, "aufgerundet: lieber 1 px zu viel als abgeschnitten");
  assert.equal(PS.blattHoehen(748, 278).half, Math.round(748 * 0.54));
  assert.equal(PS.blattHoehen(1000, 300).full, 994);
});

test("Blatthöhen: nie höher als halb, nie niedriger als 120 px, ohne Messung 200 px wie früher", () => {
  assert.equal(PS.blattHoehen(748, 900).min, 404, "zu viel Inhalt: höchstens halb, der Rest scrollt");
  assert.equal(PS.blattHoehen(500, 900).min, 270);
  assert.equal(PS.blattHoehen(748, 50).min, 120);
  for (const leer of [0, -5, NaN, null, undefined, "x"]) assert.equal(PS.blattHoehen(748, leer).min, 200, `ohne gültige Messung (${String(leer)}) gilt 200`);
  for (const H of [0, -1, NaN, null, undefined]) assert.equal(PS.blattHoehen(H, 280), null, "ohne Kartenhöhe keine Rechnung");
});

test("Blatthöhen: die drei Stufen bleiben geordnet (klein ≤ halb < ganz)", () => {
  for (const H of [500, 600, 667, 748, 844, 1000]) for (const inhalt of [0, 100, 250, 280, 330, 500, 2000]) {
    const z = PS.blattHoehen(H, inhalt);
    assert.ok(z.min <= z.half && z.half < z.full, `H ${H}, Inhalt ${inhalt}: ${JSON.stringify(z)}`);
    assert.ok(Number.isInteger(z.min) && Number.isInteger(z.half) && Number.isInteger(z.full));
  }
});

test("Einrasten: beim Loslassen gilt die nächstgelegene Höhe (bei Gleichstand die kleinere)", () => {
  const z = { min: 278, half: 404, full: 742 };
  assert.equal(PS.naechsteStufe(278, z), "min");
  assert.equal(PS.naechsteStufe(298, z), "min", "20 px hochgezogen: bleibt klein");
  assert.equal(PS.naechsteStufe(341, z), "min", "genau in der Mitte zwischen klein und halb: die kleinere");
  assert.equal(PS.naechsteStufe(342, z), "half");
  assert.equal(PS.naechsteStufe(404, z), "half");
  assert.equal(PS.naechsteStufe(573, z), "half", "Mitte zwischen halb und ganz: die kleinere");
  assert.equal(PS.naechsteStufe(574, z), "full");
  assert.equal(PS.naechsteStufe(742, z), "full");
  assert.equal(PS.naechsteStufe(0, z), "min");
  assert.equal(PS.naechsteStufe(5000, z), "full");
  assert.equal(PS.naechsteStufe(NaN, z), "half");
  assert.equal(PS.naechsteStufe(300, null), "half");
});

test("Einrasten: mit dem alten festen Anteil (30 %) wäre das kleine Blatt beim Loslassen auf halb gesprungen – jetzt nicht", () => {
  // klein = 278 px bei 748 px Karte = 37 %: früher «frac < 0.3 → klein», also landete ein Blatt in genau dieser Höhe bei «halb»
  const z = PS.blattHoehen(748, 278);
  assert.ok(278 / 748 >= 0.3);
  assert.equal(PS.naechsteStufe(z.min, z), "min");
});

test("Verdrahtung CSS: eine Variable für den Home-Balken, kleines Blatt nach Inhalt, Griff 44 px", () => {
  const h = lies("index.html");
  assert.match(h, /--sab: env\(safe-area-inset-bottom, 0px\);/, "eine Stelle für den Home-Balken (der Durchklick stellt ihn mit 34 px nach)");
  const fuss = h.match(/^\.rp-fuss \{[^\n]*\}/m);
  assert.ok(fuss, ".rp-fuss gefunden");
  assert.ok(fuss[0].includes("calc(10px + var(--sab))") && !fuss[0].includes("env("), "Fuss rechnet mit --sab");
  assert.match(h, /\.planner\.rp\[data-sheet="min"\] \{ --rp-min: calc\(280px \+ var\(--sab\)\); height: var\(--rp-min\); \}/, "Ersatzwert, bis die Seite misst; --rp-min ist am Blatt selbst definiert (Test design-1.1 in test_v6)");
  assert.ok(!/\.planner\.rp\[data-sheet="min"\] \{ height: 200px; \}/.test(h), "die feste Höhe ist weg");
  assert.match(h, /\.planner\.rp\[data-sheet="half"\] \{ height: 54%; \}/, "halb bleibt 54 %");
  assert.match(h, /\.rp-grip \{ display: flex; justify-content: center; align-items: center; height: 44px;/, "Griff: Tippfläche 44 px");
});

test("Verdrahtung CSS: Tippflächen der Karte mindestens 44 px", () => {
  const h = lies("index.html");
  assert.match(h, /\.rp-sport2 \.rp-g \{[^}]*min-height: 44px;/, "Sportknöpfe");
  assert.match(h, /\.rp-magnet \{ min-height: 44px;/, "Magnet");
  assert.match(h, /\.rp-x \{ min-width: 44px;/, "Planer schliessen");
  const i = h.indexOf("V9.28.1 blatt-hoehe-1.0 (K5");
  assert.ok(i > 0, "eigener Block für Ebenen, Meine Daten und Wind");
  const block = h.slice(i, h.indexOf("\n}\n", i) + 3);
  assert.ok(block.includes("@media (max-width: 760px), (pointer: coarse)"), "Handy und Touch-Geräte");
  for (const regel of [
    /\.seg button \{ min-height: 44px; \}/, /\.seg #btn-3d \{ min-width: 44px; \}/, /\.daten-tabs button \{ min-height: 44px; \}/, /\.vorl \{ min-height: 44px; \}/,
    /\.la-row \{ grid-template-columns: minmax\(0, 1fr\) 84px 38px 44px; min-height: 44px; \}/, /\.la-x \{ min-width: 44px; min-height: 44px; \}/,
    /\.wb-mitte button \{ min-height: 44px;/, /\.wb-x \{ width: 44px; height: 44px; \}/,
  ]) assert.match(block, regel, String(regel));
});

test("Verdrahtung JS: Höhe nach Inhalt, Einrasten über PS, Beobachter, keine festen 200 px mehr", () => {
  const j = lies("js/routen-ui.js");
  assert.ok(j.includes("PS.blattHoehen(H, inhaltHoehe())"), "gerechnet wird im reinen Modul");
  assert.ok(j.includes('setProperty("--rp-min"'), "das Mass geht als --rp-min ins Blatt");
  assert.ok(j.includes("PS.naechsteStufe(hgt, messeMin(H))"), "Loslassen rastet auf die nächste Stufe");
  assert.ok(j.includes("new ResizeObserver") && j.includes("beobachteInhalt();"), "Inhalt ändert sich → das Blatt misst neu");
  assert.ok(j.includes('const WICHTIG_KLEIN = ".rp-top, .rp-sports, .rp-line, .rp-consent, .rp-status";'), "was im kleinen Blatt ganz sichtbar sein muss");
  assert.ok(!/ziel = \{ min: 200, half:/.test(j), "keine feste Mindesthöhe mehr in der Kartenpolsterung");
  assert.ok(!j.includes("frac < 0.3"), "keine festen Anteile beim Loslassen");
  assert.ok(j.includes("Math.max(minH || 96,"), "beim Ziehen nie niedriger als der Inhalt");
});

test("Verdrahtung: Service Worker, Demo, Durchklick", () => {
  const sw = lies("sw.js");
  assert.match(sw, /const CACHE = "notebook-v9281-blatt-hoehe-2026-12-02";/);
  const demo = lies("demo.html");
  assert.ok(demo.includes("--rp-min: calc(280px + var(--sab))"), "Demo neu erzeugt (tools/make_demo.py)");
  const dk = lies("tools/durchklick_karte.py");
  assert.ok(dk.includes("KLEIN_JS") && dk.includes("SICHT_JS") && dk.includes("--sab: {HOME}px"), "der Durchklick prüft Sichtbarkeit und Tippflächen mit nachgestelltem Home-Balken");
  assert.ok(dk.includes("Planer klein: Sportleiste, Hinweiszeile, Magnet ganz sichtbar"), "Sichtbarkeit des kleinen Blatts");
  assert.ok(dk.includes("Griff: bis etwa halb hochziehen → halb"), "Einrasten");
});

test("Nicht geändert: Planer-Bausteine und ihre Kennungen bleiben, jede genau einmal", () => {
  const j = lies("js/routen-ui.js");
  for (const id of ["rp-grip", "rp-scroll", "rp-sport2", "rp-magnet", "rp-bar", "rp-mini", "rp-det-btn", "rp-more", "pl-fertig", "pl-close", "rp-consent", "rp-status"]) {
    assert.equal((j.match(new RegExp(`id="${id}"`, "g")) || []).length, 1, id);
  }
  assert.ok(j.includes('const SHEETS = ["min", "half", "full"];'), "drei Stufen wie bisher");
});
