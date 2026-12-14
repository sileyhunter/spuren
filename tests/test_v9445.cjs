/* V9.44.5 (wind-unten-1.0): Wind-Blatt kompakt und ganz unten – die Karte mit den Ringen bleibt oben frei – ohne Browser, erfundene Werte */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const HTML = R("index.html");
const blatt = HTML.slice(HTML.indexOf('<section class="wind-blatt" id="wind-blatt"'), HTML.indexOf("</section>", HTML.indexOf('<section class="wind-blatt" id="wind-blatt"')));
const css = (sel) => { const i = HTML.indexOf(sel + " {"); assert.ok(i > 0, sel); return HTML.slice(i, HTML.indexOf("}", i)); };

test("Kopf: Mittelpunkt, «Neu laden», «Hinweis» und «×» in einer Zeile; Titel nur für Vorlesegeräte", () => {
  const kopf = blatt.slice(blatt.indexOf('<div class="wb-kopf">'), blatt.indexOf('<div class="wb-zust"'));
  assert.match(kopf, /<b class="sr-only">Wind &amp; Wetter<\/b>/);
  for (const id of ["wind-mitte", "wind-neu", "wind-info", "wind-zu"]) assert.ok(kopf.includes(`id="${id}"`), id);
  assert.match(kopf, /id="wind-neu" type="button" aria-label="Wetter neu laden"/);
  assert.match(kopf, /id="wind-info"[^>]*aria-expanded="false" aria-controls="wind-info-box"/);
});

test("Hinweistext und «Zustimmung widerrufen» liegen hinter «i» (zu), nichts ist entfallen", () => {
  assert.match(blatt, /<div class="wb-info" id="wind-info-box" hidden>[\s\S]*id="wind-fuss"[\s\S]*id="wind-widerruf"[\s\S]*<\/div>\s*$/);
  assert.ok(blatt.indexOf('id="wind-karten"') < blatt.indexOf('id="wind-info-box"'), "Stundenkarten stehen vor dem Hinweiskasten");
  assert.match(HTML, /\.wb-info\[hidden\][^{]*\{ display: none; \}/);
});

test("Blatt steht unten: Unterkante über Massstab und Quellenangabe, ohne Zusatzabstand für die Home-Leiste", () => {
  const c = css(".wind-blatt");
  assert.match(c, /bottom: calc\(var\(--unten-l, 28px\) \+ 6px\)/);
  assert.doesNotMatch(c, /safe-area-inset-bottom/, "die Karte endet schon über der Navigation");
  assert.match(c, /max-width: 560px/);
});

test("Das untere Blatt (Sport, Suche) und die Legende weichen, solange das Wind-Blatt offen ist", () => {
  assert.match(HTML, /\.map-wrap\.wind-offen #unten, \.map-wrap\.wind-offen \.legend \{ display: none; \}/);
  const f = HTML.slice(HTML.indexOf("function windAuf(auf) {"), HTML.indexOf("function initWind()"));
  assert.match(f, /classList\.toggle\("wind-offen", !!auf\)/);
  assert.match(f, /if \(!auf\) windInfo\(false\)/, "beim Schliessen ist der Hinweiskasten wieder zu");
  assert.match(HTML, /\$\("btn-wind"\)\.addEventListener\("click", \(\) => \{\s*if \(windPlanerGesperrt\(\)\) return;[^\n]*\n\s*windAuf\(!windOffen\(\)\); if \(windOffen\(\)\) \{ ebenenZu\(\); panelZu\(\); \}\s*windPlanerSperre\(\);\s*\}\);/);
});

test("«i» klappt den Kasten auf und zu; ohne Zustimmung gibt es kein «i» und kein «Neu laden»", () => {
  const f = HTML.slice(HTML.indexOf("function windInfo(auf) {"), HTML.indexOf("function windAuf(auf) {"));
  assert.match(f, /box\.hidden = !auf; k\.setAttribute\("aria-expanded", String\(auf\)\)/);
  assert.match(HTML, /\$\("wind-info"\)\.addEventListener\("click", \(\) => windInfo\(\$\("wind-info-box"\)\.hidden\)\)/);
  const z = HTML.slice(HTML.indexOf("function windZustAnzeigen() {"), HTML.indexOf("function windOrten()"));
  assert.match(z, /getElementById\("wind-info"\)\.hidden = !ok/);
  assert.match(z, /if \(!ok\) windInfo\(false\)/);
  assert.match(z, /getElementById\("wind-fuss"\)\.textContent = ok \? JW\.HINWEIS/, "Hinweistext bleibt wörtlich erhalten");
});

test("Tippflächen: Mittelpunkt-Knöpfe, Symbolknöpfe und «×» mindestens 44 px", () => {
  assert.match(css(".wb-mitte button"), /min-height: 44px/);
  assert.match(css(".wb-x, .wb-ic"), /width: 44px; height: 44px/);
  const k = css(".wk");
  assert.match(k, /width: 60px/);
});

test("Kompakter: Stundenkarten und Abstände kleiner als vorher (66 px breit, Symbol 24 px, Abstand 8 px)", () => {
  assert.doesNotMatch(css(".wk"), /width: 66px/);
  assert.match(css(".wk svg"), /width: 20px; height: 20px/);
  assert.match(css(".wind-blatt"), /padding: 6px 10px 8px; display: flex; flex-direction: column; gap: 5px/);
});

test("Kartenmitte bleibt die Mitte des freien Bereichs über dem Blatt; Rechnung und Zustimmung unverändert", () => {
  const JW = require("../js/jagd-wind.js");
  assert.equal(JW.VERSION, "jagd-wind-1.0");
  assert.match(HTML, /frei = br\.top - cr\.top/);
  assert.match(HTML, /new ResizeObserver\(\(\) => \{ if \(windOffen\(\) && windStand\(\)\.mitte === "karte"\) windZeichnen\(\); \}\)\.observe\(\$\("wind-blatt"\)\)/);
});

test("Service Worker: neuer Cache-Name; Blatt-Kennung im Quelltext", () => {
  assert.match(R("sw.js"), /const CACHE = "notebook-v9(?:4(45-wind-unten|46-ringe-whoop|50-trainingseffekt|60-thunderforest|61-ringe-graf|70-alltag|80-route-speichern|90-stand-balken|91-stundentakt|92-stand-heute)|500-stufen|501-hoehe|510-wetter-reihe|520-tagesform|530-planer-fuss|540-lauf-gang|550-spuren-kacheln|560-wochenurteil|570-ringe-tippen|580-eigene-spuren|590-alltags-puls|591-ro-warnung|600-wetter-wind|610-zone-stufe|620-stufentest|630-text-diaet|640-tests-automatisch|650-planer-ruhig|660-start-schneller|670-lange-strecken|680-teilen-netz|690-lauftest-wende|700-werte-im-graf|710-nachher-in-aktivitaet|720-abstecher-weg|730-testumfeld|740-plan-layout|750-anpassung-leise|760-wiedereinstieg|770-coach-auto|780-wetter-plan|790-zeitformat-enduco|800-roboter|810-woche-start|820-quellen-schrift|830-bib-flaeche|850-einheit-roboter|860-plan-einheit|880-heute-schalter|883-brouter-bremse|884-bremse-watchdog|890-plan-anpassung|891-saison-danach|892-skitour-anschluss|900-trainingslager|901-profilbild|902-rennen|903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-/);
  assert.match(HTML, /wind-unten-1\.0/);
});

test("Auch auf dem Handy bleibt der Kopf in einer Zeile: schmale Mittelpunkt-Knöpfe, Symbolknöpfe 44 px", () => {
  const m = HTML.slice(HTML.indexOf("@media (max-width: 760px), (pointer: coarse) {"), HTML.indexOf("/* ===================== V5.8"));
  assert.match(m, /\.wb-mitte button \{ min-height: 44px; padding: 0 8px; \}/);
  assert.match(m, /\.wb-x \{ width: 44px; height: 44px; \}/);
  assert.match(m, /\.wb-ic \{ width: 44px; height: 44px; \}/);
});
