/* V9.44.6 (ringe-tage-1.0, ringe-whoop-1.0): 7-Tage-Liste mit Wochentag und Datum unter den Ringen, Farben der WHOOP-Richtlinien – ohne Browser, erfundene Werte */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const FK = require("../js/formkurve.js");
const HTML = R("index.html"), V55 = R("js/v55.js");

/* erfundene Tage: 8 Morgen mit gleichmässigen Werten, am letzten Tag ein Einbruch */
const tage = (start, n) => Array.from({ length: n }, (_, i) => ({ date: FK.addDays(start, i), hrv: 90 + (i % 3), rhr: 44 + (i % 2), sleepScore: 80 + (i % 5), sleepH: 7 + (i % 3) / 10 }));

test("Kennungen", () => {
  assert.equal(FK.VERSIONS.ringe_tage, "ringe-tage-1.0");
  assert.equal(FK.VERSIONS.ringe_farben, "ringe-whoop-1.0");
  assert.equal(FK.VERSIONS.ringe, "ringe-1.2", "die Rechnung der Ringe bleibt unverändert");
});

test("Farben: WHOOP-Richtlinien (Recovery hoch/mittel/tief, Sleep, Strain), Schwellen 67 und 34", () => {
  assert.deepEqual({ ...FK.WHOOP, hintergrund: [...FK.WHOOP.hintergrund] }, { gruen: "#16EC06", gelb: "#FFDE00", rot: "#FF0026", schlaf: "#7BA1BB", belastung: "#0093E7", hintergrund: ["#283339", "#101518"] });
  assert.equal(FK.zonenFarbe(100), "#16EC06"); assert.equal(FK.zonenFarbe(67), "#16EC06"); assert.equal(FK.zonenFarbe(66), "#FFDE00");
  assert.equal(FK.zonenFarbe(34), "#FFDE00"); assert.equal(FK.zonenFarbe(33), "#FF0026"); assert.equal(FK.zonenFarbe(0), "#FF0026");
  assert.equal(FK.zonenFarbe(null), null, "ohne Wert keine Zonenfarbe");
});

test("Farben: CSS und JS tragen dieselben Werte", () => {
  const css = (n) => new RegExp(`--wh-${n}: (#[0-9A-Fa-f]{6})`).exec(HTML)[1].toUpperCase();
  assert.equal(css("gruen"), FK.WHOOP.gruen); assert.equal(css("gelb"), FK.WHOOP.gelb); assert.equal(css("rot"), FK.WHOOP.rot);
  assert.equal(css("schlaf"), FK.WHOOP.schlaf); assert.equal(css("belastung"), FK.WHOOP.belastung);
  assert.match(HTML, /:root:not\(\[data-theme="light"\]\) #ringe-card \{ background: linear-gradient\(180deg, #283339, #101518\); \}/);
});

test("Ringe und Grafik benutzen die WHOOP-Farben, die alten Seitenfarben nicht mehr", () => {
  const f = V55.slice(V55.indexOf("V.ringe = function"), V55.indexOf("V.verlauf = function"));
  assert.match(f, /ring\(e, zf\(e\), "Erholung", sE\)/);
  assert.match(f, /ring\(r\.schlaf, WH\.schlaf, "Schlaf", sS\)/);
  assert.match(f, /ring\(r\.strain, WH\.belastung, "Belastung"/);
  assert.match(f, /pointBorderColor: farben/, "die Punkte der Erholung tragen die Farbe ihrer Zone (ab V9.46.1 ringe-graf-1.0, vorher Linie nach Zone)");
  assert.match(f, /legend: \{ display: false \}/, "die Legende steht als Zeile mit Zonen darunter");
  assert.ok(!/--good|--warn|--bad|--sleep|--strain/.test(f), "keine alten Farbvariablen in der Ringe-Karte");
});

test("Wochentag und Datum (UTC, zweistellig)", () => {
  assert.equal(FK.wochentag("2026-12-04"), "Fr"); assert.equal(FK.wochentag("2026-11-28"), "Sa"); assert.equal(FK.wochentag("2026-11-29"), "So");
  assert.equal(FK.wochentag("2026-11-30"), "Mo"); assert.equal(FK.wochentag("2026-12-01"), "Di"); assert.equal(FK.wochentag("2026-12-02"), "Mi"); assert.equal(FK.wochentag("2026-12-03"), "Do");
  assert.equal(FK.wochentag(""), ""); assert.equal(FK.wochentag(null), "");
  assert.equal(FK.datumKurz("2026-12-04"), "04.12."); assert.equal(FK.datumKurz("2026-01-09"), "09.01.");
});

test("Liste: sieben Zeilen, neuester Tag oben, mit Wochentag, Datum und Bezug «heute»/«gestern»", () => {
  const d = tage("2026-11-20", 15);                                    // 20.11. bis 04.12.
  const T = FK.ringeVerlauf(d, [], "2026-12-04", 7);
  const Z = FK.ringeZeilen(T, "2026-12-04");
  assert.equal(Z.length, 7);
  assert.deepEqual(Z.map((z) => `${z.wt} ${z.datum}`), ["Fr 04.12.", "Do 03.12.", "Mi 02.12.", "Di 01.12.", "Mo 30.11.", "So 29.11.", "Sa 28.11."]);
  assert.equal(Z[0].bezug, "heute"); assert.equal(Z[1].bezug, "gestern"); assert.equal(Z[2].bezug, "");
  assert.equal(Z[0].date, "2026-12-04"); assert.equal(Z[6].date, "2026-11-28");
});

test("Liste: Werte stimmen mit den Ringen überein; Lücken bleiben Lücken", () => {
  const d = tage("2026-10-01", 66); d[d.length - 2].hrv = null; d[d.length - 2].rhr = null;     // 05.12. – 1 Tag vor dem letzten ohne Morgenwerte
  const bis = d[d.length - 1].date;
  const T = FK.ringeVerlauf(d, [], bis, 7), Z = FK.ringeZeilen(T, bis);
  Z.forEach((z, i) => { const x = T[T.length - 1 - i]; assert.equal(z.erholung, x.erholung); assert.equal(z.schlaf, x.schlaf); assert.equal(z.belastung, x.belastung); assert.equal(z.zone, FK.ringFarbe(x.erholung)); });
  assert.equal(Z[1].erholung, null, "ohne HRV und Ruhepuls keine Erholung – kein Wert eingesetzt");
  assert.equal(Z[1].zone, "unbekannt");
});

test("Liste: Tag ohne eingespielte Einheiten bleibt «offen» (kein falscher Ruhetag)", () => {
  const d = tage("2026-10-01", 66), bis = d[d.length - 1].date;
  const T = FK.ringeVerlauf(d, [{ date: FK.addDays(bis, -3), tss: 80, sport: "rad", dauer: 3600 }], bis, 7, { aktBis: FK.addDays(bis, -1) });
  const Z = FK.ringeZeilen(T, bis);
  assert.equal(Z[0].offen, true); assert.equal(Z[0].belastung, null); assert.equal(Z[0].tss, null);
  assert.equal(Z[1].offen, false);
});

test("Seite: Liste, Legende und Achsenbeschriftung sind verdrahtet", () => {
  assert.match(HTML, /<h3 class="rg-tage-h">Die letzten 7 Tage<\/h3>\s*<div class="rg-tage" id="ringe-tage"><\/div>/);
  assert.match(HTML, /id="ringe-legende"[\s\S]*?Erholung 67–100 %[\s\S]*?34–66 %[\s\S]*?0–33 %[\s\S]*?Schlaf[\s\S]*?Belastung/);
  const f = V55.slice(V55.indexOf("V.ringe = function"), V55.indexOf("V.verlauf = function"));
  assert.match(f, /const labs = T\.map\(\(x, i\) => \(kompakt \? \[F\.wochentag\(x\.date\), F\.datumKurz\(x\.date\)\] : F\.achsenLabel\(x\.date, i\)\)\)/, "jeder Tag mit Wochentag und Datum auf der Achse (ab V9.46.1 bei 7 Tagen mit achsenLabel)");
  assert.match(f, /autoSkip: kompakt/, "bei 7 Tagen werden alle sieben Tage beschriftet, nichts wird übersprungen");
  assert.match(f, /title: \(it\) => \{ const x = T\[it\[0\]\.dataIndex\]; return `\$\{F\.wochentag\(x\.date\)\}, \$\{C\.dateCH\(x\.date\)\}`;/);
  assert.match(f, /F\.ringeZeilen\(RG\.n === 7 \? T : F\.ringeVerlauf\(D\.days, D\.activities, tag, 7, \{ aktBis, lthr: F\.lthrAus\(D\) \}\), heute\)/, "bei 28 Tagen bleibt die Liste bei 7 Zeilen");
  assert.match(f, /<th scope="col">Tag<\/th><th scope="col">Erholung<\/th><th scope="col">Schlaf<\/th><th scope="col">Belastung<\/th>/);
});

test("Nichts anderes geändert: Rechenregeln der Ringe gleich, Cache-Fassung neu", () => {
  const T = FK.ringeVerlauf(tage("2026-10-01", 66), [], "2026-12-05", 1);
  assert.equal(T[0].v, "ringe-1.2");
  assert.match(R("sw.js"), /const CACHE = "notebook-v9(?:4(46-ringe-whoop|50-trainingseffekt|60-thunderforest|61-ringe-graf|70-alltag|80-route-speichern|90-stand-balken|91-stundentakt|92-stand-heute)|500-stufen|501-hoehe|510-wetter-reihe|520-tagesform|530-planer-fuss|540-lauf-gang|550-spuren-kacheln|560-wochenurteil|570-ringe-tippen|580-eigene-spuren|590-alltags-puls|591-ro-warnung|600-wetter-wind|610-zone-stufe|620-stufentest|630-text-diaet|640-tests-automatisch|650-planer-ruhig|660-start-schneller|670-lange-strecken|680-teilen-netz|690-lauftest-wende|700-werte-im-graf|710-nachher-in-aktivitaet|720-abstecher-weg|730-testumfeld|740-plan-layout|750-anpassung-leise|760-wiedereinstieg|770-coach-auto|780-wetter-plan|790-zeitformat-enduco|800-roboter|810-woche-start|820-quellen-schrift|830-bib-flaeche|850-einheit-roboter|860-plan-einheit|880-heute-schalter|883-brouter-bremse|884-bremse-watchdog|890-plan-anpassung|891-saison-danach|892-skitour-anschluss|900-trainingslager|901-profilbild|902-rennen|903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-/);
});
