/* V9.63.0 (planer-text-diaet-1.0; Silas am 5.12.2026 nach den Videos vom Planer: «es sind einfach zu viele Texte auf der Seite, das macht es unübersichtlich»):
 * Erklärtexte im Planer liegen hinter einem «i», Einstellungen und Ankunftszeiten in zugeklappten Gruppen, «Route wird berechnet» steht nur noch einmal.
 * Quelltext-Prüfung ohne Browser; das Verhalten im Browser prüft tools/durchklick_planer.py. Aufruf: node --test tests/test_v9630.cjs */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const J = R("js/routen-ui.js"), H = R("index.html");

test("planer-text-diaet-1.0: gut zwei Dutzend reine Erklärtexte sind markiert (Quelle, Methode, Grenzwerte)", () => {
  const n = (J.match(/class="hint erkl[ "]/g) || []).length;
  assert.ok(n >= 20 && n <= 30, "markierte Erklärabsätze: " + n);
  for (const t of ["Glättung: Höhe auf 20 m", "Quelle: swisstopo-Ebene «Skitourenrouten»", "Gelände an der Linie und je 20 m daneben", "Alle drei mit dem Rennradprofil ohne Gravel", "Open-Meteo-Prognose, Stand", "Prognose (Open-Meteo), grobes Raster", "Wo kein Weg gefunden wird (Skitour", "Inklusive Pausen", "Suche über swisstopo"])
    assert.match(J, new RegExp('class="hint erkl[^"]*"[^>]*>(?:\\$\\{[^}]*`?)?' + t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")), t + " ist markiert");
});

test("planer-text-diaet-1.0: Zustimmungs- und Fehlertexte bleiben sichtbar (nie hinter «i»)", () => {
  for (const t of ["Dafür werden Stützpunkte der Route (Koordinaten, etwa alle 5 km)", "${esc(PS.SATZ)}", "werden an den öffentlichen BRouter-Server", "Auch auf dem Weg dorthin fand ich kein Wegende", "wird gesucht …"]) {
    const i = J.indexOf(t); assert.ok(i > 0, "Text vorhanden: " + t);
    assert.ok(!/hint erkl/.test(J.slice(Math.max(0, i - 80), i)), "nicht markiert: " + t);
  }
  assert.ok(!/class="verdict[^"]*"[^>]*>[^<]*erkl/.test(J) && !/bad-t[^>]*erkl/.test(J), "Warnungen nicht markiert");
});

test("planer-text-diaet-1.0: erklaerungen() legt p.hint.erkl hinter ein «i», Absätze nebeneinander teilen eines, Gruppen ohne Inhalt verschwinden", () => {
  assert.match(J, /function erklaerungen\(root\)/); assert.match(J, /querySelectorAll\("p\.hint\.erkl"\)/);
  assert.match(J, /d\.className = "rp-i"; d\.dataset\.auto = "1"; sm\.textContent = "i"; sm\.setAttribute\("aria-label", "Erklärung"\)/);
  assert.match(J, /vor\.matches\("details\.rp-i\[data-auto\]"\)\) \{ vor\.appendChild\(p\); return; \}/, "benachbarte Absätze: ein «i»");
  assert.match(J, /querySelectorAll\("details\.rp-grp"\)/); assert.match(J, /if \(g\.hidden !== leer\) g\.hidden = leer;/);
  assert.match(J, /new MutationObserver\(\(rec\) => \{ if \(!rec\.every\(\(r\) => r\.target\.closest && r\.target\.closest\("#rp-svg"\)\)\) erklaerungen\(\$\("planner"\)\); \}\)/, "Diagramm-Cursor löst es nicht aus");
  assert.match(J, /attributes: true, attributeFilter: \["hidden"\]/);
  assert.match(J, /skeleton\(\);\s*erklaerungen\(\$\("planner"\)\);/, "auch gleich beim Aufbau");
});

test("planer-text-diaet-1.0: Gruppen «Ankunft an den Wegpunkten» und «Wetter, Dienste, Eigene Spuren» sind zugeklappt, die Behälter behalten ihre Kennungen", () => {
  assert.match(J, /<details class="rp-grp" id="rp-grp-arr" hidden><summary>Ankunft an den Wegpunkten<\/summary><div class="rp-arr" id="rp-arr"><\/div><\/details>/);
  assert.match(J, /<details class="rp-grp" id="rp-grp-set"><summary>Wetter, Dienste, Eigene Spuren<\/summary>\s*<div class="rp-wx" id="rp-wx"><\/div>\s*<div class="rp-dienste" id="rp-dienste"><\/div>\s*<div class="rp-spuren" id="rp-spuren"><\/div>/);
  assert.ok(!/id="rp-grp-(arr|set)"[^>]*\sopen/.test(J), "beide starten zu");
  assert.ok(!J.includes("<h3>Ankunft an den Wegpunkten</h3>"), "keine doppelte Überschrift (steht in der Kopfzeile der Gruppe)");
  assert.match(J, /box\.innerHTML = `<ol class="rp-arrl">/);
  assert.match(J, /<details class="rp-src" id="rp-srcbox"><summary>Herkunft, Methode, Annahmen/, "Herkunft blieb eigene zugeklappte Gruppe");
});

test("planer-text-diaet-1.0: «Route wird berechnet» steht nur noch im Statuskasten, im Fuss dreht nur der Spinner", () => {
  assert.match(J, /if \(ST\.busy\) \{ box\.innerHTML = `<span class="spin" role="img" aria-label="Route wird berechnet"><\/span>`; return; \}/);
  assert.equal((J.match(/Route wird berechnet …/g) || []).length, 1, "sichtbarer Text nur einmal (renderStatus)");
});

test("planer-text-diaet-1.0: Aussehen: «i» als Kreis von 26 px in einer Tippfläche von 44 × 44 px, Gruppen-Kopfzeile 44 px, kein «inset»", () => {
  assert.match(H, /\.rp-i > summary \{[^}]*width: 44px; height: 44px; margin: -9px 0 -9px -9px;[^}]*radial-gradient\(circle, var\(--surface-2\) 0 12px, var\(--line\) 12px 13px, transparent 13\.5px\)/);
  assert.match(H, /\.rp-i\[open\] > summary \{ background: radial-gradient\(circle, var\(--fg\) 0 13px, transparent 13\.5px\); color: var\(--bg\); \}/);
  assert.match(H, /\.rp-grp > summary \{[^}]*min-height: 44px;/); assert.match(H, /\.rp-grp\[hidden\] \{ display: none; \}/);
  assert.ok(!/\.rp-i[^{]*\{[^}]*inset/.test(H) && !/\.rp-grp[^{]*\{[^}]*inset/.test(H), "kein inset (Safari vor 14.1)");
});

test("Durchklick Planer prüft die Text-Diät; Anleitung und Doku nachgeführt", () => {
  const p = R("tools/durchklick_planer.py");
  assert.match(p, /V9\.63\.0 Text-Diät: Gruppe «Wetter, Dienste, Eigene Spuren» ist zu/); assert.match(p, /V9\.63\.0 Text-Diät: kein Erklärabsatz liegt offen/); assert.match(p, /V9\.63\.0 Text-Diät: «i» antippen zeigt den Text/);
  assert.match(R("docs/anleitung/karte-routen.md"), /planer-text-diaet-1\.0/); assert.match(R("docs/anleitung/dateien.md"), /V9\.63\.0/); assert.match(R("docs/anleitung/dateien.md"), /test_v9630\.cjs/);
  assert.match(R("CHANGELOG.md"), /V9\.63\.0/); assert.match(R("docs/offen-nach-v55.md"), /263\. \*\*V9\.63\.0/);
  assert.match(R("sw.js"), /const CACHE = "notebook-v9(?:6(?:30-text-diaet|40-tests-automatisch|50-planer-ruhig|60-start-schneller|70-lange-strecken|80-teilen-netz|90-lauftest-wende)|700-werte-im-graf|710-nachher-in-aktivitaet|720-abstecher-weg|730-testumfeld|740-plan-layout|750-anpassung-leise|760-wiedereinstieg|770-coach-auto|780-wetter-plan|790-zeitformat-enduco|800-roboter|810-woche-start|820-quellen-schrift|830-bib-flaeche|850-einheit-roboter|860-plan-einheit|880-heute-schalter|883-brouter-bremse|884-bremse-watchdog|890-plan-anpassung|891-saison-danach|892-skitour-anschluss|900-trainingslager|901-profilbild|902-rennen|903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-/); assert.match(R("CLAUDE.md"), /test_v9630\.cjs/);
});
