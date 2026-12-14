// V9.99.3 Regler gleiten und passen (regler-gleiten-1.0), Silas 9.12.2026 nach seiner Aufnahme: «der Regler geht stufenweise, ist das bei enduco auch so?» – ja, nur gleitet der Griff dort in ca. 0,07 s. Alle Werte erfunden.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const P = R("js/v59.js"), a = P.slice(P.indexOf("V.checkinBlatt = function"), P.indexOf("V.gefuehlKarte = function"));
const css = R("css/v6.css"), blk = css.slice(css.indexOf("V9.99.3 regler-gleiten-1.0"));

test("Markup: sichtbarer Griff .ci-dau gleich nach dem eingebauten Regler, Stellung als --p (0 bis 1)", () => {
  assert.match(a, /<input type="range" class="ci-range"[^>]*><span class="ci-dau" aria-hidden="true"><\/span>/);
  assert.match(a, /--p:\$\{\(v - 1\) \/ \(N - 1\)\}/);
  assert.match(a, /reg\.style\.setProperty\("--p", String\(\(v - 1\) \/ \(L\(\)\.SKALA - 1\)\)\)/);
  assert.ok(a.includes("Ziehe jeden Regler dorthin, wo du dich fühlst."), "Untertitel passt in eine Zeile");
});

test("CSS: Griff gleitet kurz (70 ms), bei «Bewegung reduzieren» sofort; eingebauter Griff unsichtbar; Fokusring am sichtbaren Griff", () => {
  assert.match(blk, /\.ci-dau \{[^}]*left: calc\(15px \+ \(100% - 30px\) \* var\(--p, \.5\)\)/);
  assert.match(blk, /transition: left 70ms cubic-bezier\(\.2, \.7, \.3, 1\), background-color 70ms linear/);
  assert.match(blk, /@media \(prefers-reduced-motion: reduce\) \{ \.ci-dau \{ transition: none; \} \}/);
  assert.match(blk, /\.ci-dau \{[^}]*pointer-events: none/);
  assert.match(blk, /\.ci-range:focus-visible \+ \.ci-dau \{ outline: 2px solid var\(--accent\)/);
  const nat = css.slice(css.indexOf(".ci-range::-webkit-slider-thumb"), css.indexOf(".ci-reg .ci-range"));
  assert.match(nat, /-webkit-slider-thumb \{[^}]*background: transparent; border: 0/);
  assert.match(nat, /-moz-range-thumb \{[^}]*background: transparent; border: 4px solid transparent/);
  assert.ok(!/focus-visible::-webkit-slider-thumb/.test(css), "kein Fokusring mehr am eingebauten Griff");
});

test("Punkte und Griff haben dieselbe Mitte (15 px vom Rand, Punkt 4 px breit mit 13 px Innenabstand)", () => {
  assert.match(css, /\.ci-pt \{[^}]*padding: 0 13px;/);
  assert.match(css, /\.ci-pt i \{ width: 4px; height: 4px;/);
  assert.match(blk, /\.ci-dau \{[^}]*width: 30px; height: 30px; margin-left: -15px/);
});

test("Layout: Kopfstück klein, Abstände eng, kleine iPhones ohne Symbol; nur Variablen, keine festen Farben", () => {
  assert.match(blk, /#v59-ov\[data-art="checkin"\] \.blatt-titel > svg \{ width: 32px; height: 32px; padding: 0; background: none; \}/);
  assert.match(blk, /#v59-ov\[data-art="checkin"\] \.ci-r-frage \{ gap: 0; padding-bottom: 0; \}/);
  assert.match(blk, /#v59-ov\[data-art="checkin"\] \.ci-r-frage \.ci-enden \{ margin-top: -5px;/);
  assert.match(blk, /@media \(max-height: 880px\) \{ #v59-ov\[data-art="checkin"\] \.blatt-titel > svg \{ display: none; \} \}/);
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(blk.replace(/\/\*[\s\S]*?\*\//g, "").replace(/#v59-ov/g, "")), "keine festen Farben");
  assert.ok(!/rgba?\(/.test(blk), "kein rgba");
});

test("Cache nachgeführt", () => {
  assert.match(R("sw.js"), /const CACHE = "notebook-v99(?:93-regler|94-rennen|95-checkin-uebersicht|96-rennen-erfassen|97-status-verlauf|98-trainingsdaten|99-rennen-verlauf|910-vergleich-enduco|911-rennen-ueberlagerung|912-status-aendern|913-krank-optik|914-planliste|915-rennen-offiziell|917-wochenart-lager|918-coach-fragt|919-ergebnis-liste|920-kopf-klein|921-urlaub|922-einstellungen|923-profil-kopf|924-plan-ort|925-krank-rueckkehr|926-krank-hinweis|927-coach-ueberschuss|928-krank-zyklus|929-coach-genau|930-coach-bild|931-intensitaet|932-ergebnis-bild|933-laktat|934-zyklus-mind|935-umbruch|936-erholung|937-phasenblatt|938-entwicklung|939-planunter|940-umfang|941-heute-enduco|942-reaktionen-ausdauer|943-analyse-grafik|944-profil-liste|945-profil-blaetter|946-rennen-schritte|947-optionen-heute|948-historie|949-rennen-schwimmen|950-laktat-karte|951-bestleistungen|952-schrift-enduco|953-koerper|954-tagebuch|955-karte-einfach|956-plan-qualitaet|957-status-blatt|958-kalender-karten|959-planvergleich|960-einheit-planen|961-technik|962-trainingsdaten|963-plan|964-abschluss|965-karte-bedienung|966-checkin|967-zahlen|968-monitoring|969-planer-reiter|970-analyse|971-karte-skitour-text|972-effizienz|973-wissen-links|974-karte-zaehlung)-2026-12-(?:09|1[01234])"/);
});
