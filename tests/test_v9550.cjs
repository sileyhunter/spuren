/* V9.55.0 (spuren-kacheln-1.0, K4-Rest): Heatmap-Kacheln unter «Meine Spuren» (Alle · Dieses Jahr · Letzte 4 Wochen · Nach Sport),
 * Zeitraum-Chip «4 Wochen», Zeile «nur Rad · Zeitraum …». Reine Funktionen in js/karte-filter.js, Verdrahtung in index.html. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const KF = require("../js/karte-filter.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const H = "2026-12-05";

test("Kennung spuren-kacheln-1.0", () => assert.equal(KF.VERSIONEN.spuren, "spuren-kacheln-1.0"));

test("KF.zeit erkennt «Letzte 4 Wochen» (28 Tage), die anderen Schnellwahlen bleiben", () => {
  assert.deepEqual(KF.zeit("2026-11-07", "", H), { key: "4w", text: "Letzte 4 Wochen" });
  assert.equal(KF.zeit("2026-11-08", "", H).key, "frei", "29 Tage ist nicht «4 Wochen»");
  assert.equal(KF.zeit("2026-11-07", "2026-12-01", H).key, "frei", "mit Bis-Tag ist es ein freier Zeitraum");
  assert.equal(KF.zeit("2026-01-01", "", H).key, "jahr"); assert.equal(KF.zeit("", "", H).key, "alles");
  assert.equal(KF.zeit("2025-12-05", "", H).key, "12m");
});

test("KF.zeitBereich: gleiche Rechnung wie KF.zeit (Chip und Kachel setzen und erkennen denselben Zeitraum)", () => {
  for (const k of ["alles", "jahr", "12m", "4w", "saison"]) {
    const b = KF.zeitBereich(k, H); assert.ok(b, k);
    assert.equal(KF.zeit(b.von, b.bis, H).key, k, k + " wird wiedererkannt");
  }
  assert.deepEqual(KF.zeitBereich("4w", H), { von: "2026-11-07", bis: "" });
  assert.deepEqual(KF.zeitBereich("alles", H), { von: "", bis: "" });
  assert.equal(KF.zeitBereich("quatsch", H), null); assert.equal(KF.zeitBereich(undefined, H), null);
  assert.deepEqual(KF.zeitBereich("saison", "2026-02-01"), { von: "2025-04-01", bis: "2025-10-31" }, "vor April gilt die Saison des Vorjahres");
  assert.deepEqual(KF.zeitBereich("4w", "2026-03-01"), { von: "2026-02-01", bis: "" }, "über den Monatswechsel");
});

test("Kacheln: genau eine gilt; «Nach Sport» nur im Sport-Modus; aus oder fremder Zeitraum: keine", () => {
  assert.deepEqual(KF.HEAT_KACHELN.map((k) => k.label), ["Alle", "Dieses Jahr", "Letzte 4 Wochen"]);
  assert.equal(KF.heatKachel("heat", "alles"), "alle"); assert.equal(KF.heatKachel("heat", "jahr"), "jahr"); assert.equal(KF.heatKachel("heat", "4w"), "4w");
  assert.equal(KF.heatKachel("heat", "12m"), null); assert.equal(KF.heatKachel("heat", "frei"), null); assert.equal(KF.heatKachel("heat", "jahr:2024"), null);
  assert.equal(KF.heatKachel("sport", "jahr"), "sport", "Nach Sport gilt unabhängig vom Zeitraum");
  assert.equal(KF.heatKachel("off", "alles"), null);
});

test("Tipp auf eine Kachel: leuchtende schaltet aus, andere ein und setzt den Zeitraum; Nach Sport lässt ihn stehen", () => {
  assert.deepEqual(KF.heatTipp("heat", "alles", "alle"), { modus: "off", zeit: null });
  assert.deepEqual(KF.heatTipp("heat", "alles", "jahr"), { modus: "heat", zeit: "jahr" });
  assert.deepEqual(KF.heatTipp("off", "4w", "4w"), { modus: "heat", zeit: "4w" }, "aus: derselbe Zeitraum, aber die Spuren gehen an");
  assert.deepEqual(KF.heatTipp("heat", "12m", "alle"), { modus: "heat", zeit: "alles" }, "fremder Zeitraum: «Alle» setzt zurück");
  assert.deepEqual(KF.heatTipp("heat", "4w", "sport"), { modus: "sport", zeit: null });
  assert.deepEqual(KF.heatTipp("sport", "4w", "sport"), { modus: "off", zeit: null });
  assert.deepEqual(KF.heatTipp("sport", "4w", "alle"), { modus: "heat", zeit: "alles" }, "von Nach Sport zur Heatmap");
  assert.deepEqual(KF.heatTipp("heat", "alles", "unbekannt"), { modus: "heat", zeit: null }, "unbekannte Kachel ändert nichts");
});

test("Zeile unter den Kacheln: nur bei Einschränkung, nie bei aus", () => {
  const i = (o) => KF.heatInfo(o);
  assert.equal(i({ modus: "heat", wahl: "alle", zeitKey: "alles" }), "");
  assert.equal(i({ modus: "heat", wahl: "alle", zeitKey: "4w", zeitText: "Letzte 4 Wochen" }), "", "der Zeitraum steht schon auf der Kachel");
  assert.equal(i({ modus: "heat", wahl: "rad", sportLabel: "Rad", zeitKey: "alles" }), "nur Rad");
  assert.equal(i({ modus: "sport", wahl: "mehrere", zeitKey: "jahr" }), "mehrere Sportarten");
  assert.equal(i({ modus: "heat", wahl: "rad", sportLabel: "Rad", zeitKey: "12m", zeitText: "12 Monate" }), "nur Rad · Zeitraum 12 Monate");
  assert.equal(i({ modus: "heat", wahl: "alle", zeitKey: "frei", zeitText: "ab 1.3.2025" }), "Zeitraum ab 1.3.2025");
  assert.equal(i({ modus: "off", wahl: "rad", sportLabel: "Rad", zeitKey: "12m", zeitText: "12 Monate" }), "");
  assert.equal(i(null), "");
});

test("index.html: vier Kacheln mit den alten Ids, neuer Chip, Info-Zeile, Verdrahtung über KF", () => {
  const h = R("index.html");
  for (const id of ["mode-heat", "heat-jahr", "heat-4w", "mode-sport"]) assert.match(h, new RegExp(`<button class="ebk" type="button" id="${id}" data-heat="[a-z0-9]+" aria-pressed=`), id);
  assert.match(h, /id="heat-info" role="status" hidden/);
  assert.match(h, /<button class="chip" type="button" data-q="4w" aria-pressed="false">4 Wochen<\/button>/);
  assert.match(h, /KF\.zeitBereich\(key, iso\(today\)\)/); assert.match(h, /KF\.heatTipp\(mode, z\.key, kachel\)/);
  assert.match(h, /KF\.heatInfo\(\{ modus: mode,/);
  assert.match(h, /document\.querySelectorAll\("#mode-heat, #heat-jahr, #heat-4w, #mode-sport"\)\.forEach\(\(b\) => b\.addEventListener\("click", \(\) => heatKachelTipp\(b\.dataset\.heat\)\)\)/);
  const set = h.slice(h.indexOf("function setMode(m)"), h.indexOf("/* Treffer an einer Stelle */"));
  assert.match(set, /heatKachelnStand\(\);/); assert.ok(!/mode-heat.*mode-sport.*aria-pressed/.test(set), "setMode setzt die Kacheln nicht mehr von Hand");
  assert.match(h, /\$\("fb-zeit-text"\)\.textContent = z\.text \|\| "Alles";\n  heatKachelnStand\(\);/, "die Filter ziehen die Kacheln nach");
});

test("Kachel-Vorschau: zwei neue Bilder, in dunkel und hell gleich lesbar (keine neuen Farbvariablen)", () => {
  const h = R("index.html");
  assert.match(h, /\.kp-heat-jahr \{ background-image:/); assert.match(h, /\.kp-heat-4w \{ background-image:/);
  assert.ok(!/var\(--[a-z0-9-]+\)/.test((h.match(/\.kp-heat-jahr \{[^}]*\}/) || [""])[0]), "feste Farben wie bei .kp-heat");
});

test("Service Worker: neuer Cache-Name für V9.55.0", () => assert.match(R("sw.js"), /const CACHE = "notebook-v9(?:550-spuren-kacheln|560-wochenurteil|570-ringe-tippen|580-eigene-spuren|590-alltags-puls|591-ro-warnung|600-wetter-wind|610-zone-stufe|620-stufentest|630-text-diaet|640-tests-automatisch|650-planer-ruhig|660-start-schneller|670-lange-strecken|680-teilen-netz|690-lauftest-wende|700-werte-im-graf|710-nachher-in-aktivitaet|720-abstecher-weg|730-testumfeld|740-plan-layout|750-anpassung-leise|760-wiedereinstieg|770-coach-auto|780-wetter-plan|790-zeitformat-enduco|800-roboter|810-woche-start|820-quellen-schrift|830-bib-flaeche|850-einheit-roboter|860-plan-einheit|880-heute-schalter|883-brouter-bremse|884-bremse-watchdog|890-plan-anpassung|891-saison-danach|892-skitour-anschluss|900-trainingslager|901-profilbild|902-rennen|903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-/));
