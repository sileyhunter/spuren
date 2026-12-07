// V9.88.0 Heute kompakter (erholung-kompakt-1.0), Analyse mit Schalter (analyse-schalter-1.0), Dunkel/Hell grösser (einstellungen-thema-1.0). Alle Werte sind erfunden.
// Aufruf: node --test tests/test_v9880.cjs
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs");
const R = (p) => fs.readFileSync(p, "utf8");

test("erholung-kompakt-1.0: die drei Textzeilen stehen hinter «Einordnung», nichts geht verloren", () => {
  const js = R("js/v55.js");
  assert.match(js, /<div class="rg-text" id="rg-text"\$\{RG_TEXT_OFFEN \? "" : " hidden"\}>/);
  assert.match(js, /<p class="rg-satz">\$\{C\.esc\(F\.erholungSatz\(r\)\)\}<\/p>\$\{tagesformZeile\(C, F, tag === heute\)\}\$\{wochenZeile\(C, F, tag === heute\)\}<\/div>/);   // alle drei Zeilen im aufklappbaren Teil
  assert.match(js, /data-rg="text" aria-expanded="\$\{RG_TEXT_OFFEN\}" aria-controls="rg-text"/);
  assert.match(js, /data-rg="mehr" aria-label="Verlauf der letzten Tage öffnen">Verlauf ›/);                  // «Verlauf» bleibt wie vorher
  assert.match(js, /let RG_TEXT_OFFEN = false;/);                                                                  // beim Neuladen zu
  assert.match(js, /Einordnung ▴/); assert.match(js, /Einordnung ▾/);
  assert.match(R("css/v6.css"), /\.rg-text\[hidden\] \{ display: none; \}/);
});

test("analyse-schalter-1.0: Zeitraum als Schalter, Sportart als Pille; die Auswahlfelder bleiben die Quelle", () => {
  const h = R("index.html"), c = R("css/v6.css");
  assert.match(h, /const kurz = \{ 4: "4 W", 12: "12 W", 26: "26 W", 52: "1 J" \};/);
  assert.match(h, /rng\.value = b\.dataset\.w; rng\.dispatchEvent\(new Event\("change"\)\)/);            // gleicher Weg wie die Auswahl
  assert.match(h, /aria-pressed="false" aria-label="\$\{o\.text\}"/);                                           // Vorlesetext «4 Wochen» usw.
  assert.match(h, /sp\.classList\.add\("z-pille"\)/);
  assert.match(h, /id="z-range" aria-label="Zeitraum"/);                                                         // Auswahlfelder bleiben im Dokument
  assert.match(h, /id="z-sport" aria-label="Sportart"/);
  assert.match(c, /#z-range\.z-versteckt \{ display: none; \}/);
  assert.match(c, /\.z-bedienung \.seg button \{[^}]*min-height: 36px/);                                         // Tippfläche mindestens 36 px
  assert.match(c, /#z-sport\.z-pille \{[^}]*background: var\(--fg\); color: var\(--bg\)/);                     // dunkel und hell über Variablen
});

test("einstellungen-thema-1.0: Dunkel und Hell als 36-Pixel-Zeilen", () => {
  assert.match(R("css/v6.css"), /\.es-thema label\.row \{[^}]*min-height: 36px/);
  assert.match(R("js/v59.js"), /name="es-thema" value="dunkel"/);
  assert.match(R("js/v59.js"), /name="es-thema" value="hell"/);
});

test("schrift-10-1.0: «bpm» im Verlauf und «heute» in der Kalender-Grafik nicht unter 10 px", () => {
  assert.match(R("css/v6.css"), /\.ex-lab small \{ font-size: 10px; \}/);
  assert.match(R("js/v78-ui.js"), /font-size:10px">heute<\/text><\/svg>/);
  assert.doesNotMatch(R("js/v78-ui.js"), /font-size:9px">heute<\/text>/);
});

test("tippflaeche-label-1.0: Roboter zählt bei Radio und Kontrollkästchen in einer Beschriftung die ganze Zeile", () => {
  const py = R("tools/roboter.py");
  assert.match(R("css/v6.css"), /\.rp-opt \{ min-height: 36px; \}/);
  assert.match(R("css/v6.css"), /fieldset\.seg2 label \{ min-height: 36px; \}/);
  assert.match(py, /if \(e\.tagName === 'INPUT' && \/\^\(radio\|checkbox\)\$\/\.test\(e\.type\)\) \{ const l = e\.closest\('label'\);/);
});

test("Roboter: Skitour-Test mit echter Tour statt geratener Orte", () => {
  const py = R("tools/roboter.py");
  assert.match(py, /\("skitour", None, "skitour", \[\("Parkplatz St\. Martin–Piz Titschal", \(9\.0616, 46\.7413\), \(9\.0304, 46\.7082\)\)/);
  assert.doesNotMatch(py, /Flüelapass–Schwarzhorn/);
});

test("Demo: aus index.html erzeugt und enthält die neuen Teile", () => {
  const d = R("demo.html");
  assert.match(d, /analyse-schalter-1\.0/);
  assert.match(R("js/v55.js"), /erholung-kompakt-1\.0/);
});

test("Version und Doku: V9.88.0 in CHANGELOG, offene Punkte, Cache-Name, Anleitung; keine echten Werte", () => {
  assert.match(R("CHANGELOG.md"), /## V9\.88\.0 · 07\.12\.2026 · Heute kompakter, Analyse mit Schalter, Dunkel\/Hell besser treffbar/);
  assert.match(R("docs/offen-nach-v55.md"), /\n287\./);
  assert.match(R("sw.js"), /const CACHE = "notebook-v98(?:80-heute-schalter|83-brouter-bremse|84-bremse-watchdog|90-plan-anpassung|91-saison-danach|92-skitour-anschluss)-2026-12-07"/);
  assert.match(R("CLAUDE.md"), /tests\/test_v9880\.cjs/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.88\.0 \(Heute kompakter/);
  assert.doesNotMatch(R("tests/test_v9880.cjs"), /SPUREN_PW\s*=\s*\S+/);
});
