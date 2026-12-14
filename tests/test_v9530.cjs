/* V9.53.0 (planer-fuss-1.0): Planer-Fuss kürzen – ✕ nur bei ganz offenem Blatt (Silas am 5.12.2026: «✕ weglassen»), Kälte-Hinweis ab 8 °C.
 * Die Zählung «im Bild» (Gruppen als eins) steckt im Durchklick tools/durchklick_planer.py; hier die Bausteine, die ohne Browser prüfbar sind. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const RW = require("../js/route-wetter.js");

/** Der Teil von index.html, der nur auf dem Handy gilt (max-width: 760px, Planer als Blatt). */
function handyBlock() {
  const h = R("index.html"), i = h.indexOf("@media (max-width: 760px) {\n  .planner.rp { top: auto;");
  assert.ok(i > 0, "Handy-Block des Planers gefunden");
  return h.slice(i, h.indexOf("\n}\n", i));
}

test("✕ ist im kleinen und halben Blatt ausgeblendet, nur im Handy-Block", () => {
  const b = handyBlock();
  assert.match(b, /\.planner\.rp:not\(\[data-sheet="full"\]\) \.rp-x \{ display: none; \}/);
  const h = R("index.html");
  assert.equal(h.split(".rp-x { display: none").length, 2, "genau eine solche Regel");
  assert.ok(!/\.rp-x\s*\{[^}]*display:\s*none/.test(h.replace(b, "")), "am Desktop bleibt ✕ sichtbar (Regel steht nur im Handy-Block)");
});

test("✕ bleibt im Bau und schliesst weiter; ganz offen verdeckt das Blatt die Karte samt Planen-Knopf", () => {
  const ui = R("js/routen-ui.js");
  assert.match(ui, /id="pl-close"/); assert.match(ui, /\$\("pl-close"\)\.onclick = \(\) => C\.close && C\.close\(\)/);
  assert.match(R("index.html"), /\.map-wrap\.planning\.blatt-voll \.map-ctrl, \.map-wrap\.planning\.blatt-voll > \.rund-leiste/, "ganz offen: Karte und Knöpfe verdeckt, darum braucht es dort ✕");
  assert.match(ui, /wrap\.classList\.toggle\("blatt-voll", !!\(active\(\) && mobile && ST\.sheet === "full"\)\)/);
});

test("Planen-Knopf schliesst den Planer (Weg ohne ✕)", () => {
  const h = R("index.html");
  assert.match(h, /document\.getElementById\("btn-plan"\)\.addEventListener\("click", \(\) => setPlanActive\(!plan\.active\)\)/);
});

test("Kälte-Hinweis ab 8 °C (Silas am 5.12.2026), Hitze weiter ab 28 °C", () => {
  assert.equal(RW.SCHWELLEN.kalt_c, 8); assert.equal(RW.SCHWELLEN.heiss_c, 28);
  assert.match(RW.empfehlungen({ tempMin: 8, tempMax: 12 }).join(" "), /Kalt \(bis 8 °C hinunter\)/, "8 °C löst den Hinweis aus");
  assert.match(RW.empfehlungen({ tempMin: 5, tempMax: 9 }).join(" "), /Kalt/);
  assert.deepEqual(RW.empfehlungen({ tempMin: 9, tempMax: 12 }), [], "9 °C nicht mehr");
  assert.match(RW.empfehlungen({ tempMin: 20, tempMax: 28 }).join(" "), /Heiss/);
});

test("Durchklick zählt «im Bild» mit Gruppen als eins und prüft höchstens 8", () => {
  const d = R("tools/durchklick_planer.py");
  assert.match(d, /ZAEHLER_BILD = """/); assert.match(d, /\[role=radiogroup\],\[role=tablist\],#rp-tabs/);
  assert.match(d, /zb\["n"\] <= 8/); assert.match(d, /zp\["n"\] <= 8/);
  assert.match(R("tools/durchklick_karte.py"), /schliesst der Planen-Knopf/);
});

test("Service Worker: neuer Cache-Name für V9.53.0", () => assert.match(R("sw.js"), /const CACHE = "notebook-v9(?:530-planer-fuss|540-lauf-gang|550-spuren-kacheln|560-wochenurteil|570-ringe-tippen|580-eigene-spuren|590-alltags-puls|591-ro-warnung|600-wetter-wind|610-zone-stufe|620-stufentest|630-text-diaet|640-tests-automatisch|650-planer-ruhig|660-start-schneller|670-lange-strecken|680-teilen-netz|690-lauftest-wende|700-werte-im-graf|710-nachher-in-aktivitaet|720-abstecher-weg|730-testumfeld|740-plan-layout|750-anpassung-leise|760-wiedereinstieg|770-coach-auto|780-wetter-plan|790-zeitformat-enduco|800-roboter|810-woche-start|820-quellen-schrift|830-bib-flaeche|850-einheit-roboter|860-plan-einheit|880-heute-schalter|883-brouter-bremse|884-bremse-watchdog|890-plan-anpassung|891-saison-danach|892-skitour-anschluss|900-trainingslager|901-profilbild|902-rennen|903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-/));
