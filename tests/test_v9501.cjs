/* V9.50.1 (hoehe-1.1): Höhenmeter zählen jede Welle ab 1 m (vorher 3 m); die 25-m-Regel gilt nur für die Anstiegsliste.
 * Silas am 5.12.2026: «bei Distanz und Höhenmeter muss alles aufgelistet werden, sonst verfälscht es die Route». Nur erfundene Strecken. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const RT = require("../js/route.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

function synth(eleFn, L) {
  const n = Math.round(L / 10), lon0 = 8.5, lat0 = 47.0, coords = [];
  for (let i = 0; i <= n; i++) { const d = (i * L) / n; coords.push([lon0 + d / (111320 * Math.cos((lat0 * Math.PI) / 180)), lat0 + (d * 0) / 110540, eleFn(d)]); }
  const leg = { coords, edges: [{ i0: 0, i1: n, tags: { highway: "tertiary", surface: "asphalt" }, nodeTags: {} }], props: { creator: "SYNTHETISCH" } };
  return RT.buildRoute([leg], [coords[0], coords[n]], { sport: "rennrad" });
}
const welle = (a, lang) => (d) => 400 + a * Math.sin((2 * Math.PI * d) / lang);

test("Kennung und Schwelle: hoehe-1.1, 1 m", () => {
  assert.equal(RT.VERSIONS.hoehe, "hoehe-1.1"); assert.equal(RT.HM_SCHWELLE, 1);
});

test("Kleine Wellen zählen mit: 10 Wellen von ±1,5 m (Wellenlänge 600 m, nach dem 100-m-Mittel knapp 2,9 m hoch) geben etwa 29 Hm; die alte 3-m-Schwelle sah gar nichts", () => {
  const r = synth(welle(1.5, 600), 6000);
  assert.ok(r.profile.up > 20 && r.profile.up < 35, "jede Welle zählt: " + r.profile.up);
  assert.ok(r.profile.down > 20 && r.profile.down < 35);
  const alt = RT.HM_SCHWELLE; RT.HM_SCHWELLE = 3;
  try { assert.equal(synth(welle(1.5, 600), 6000).profile.up, 0, "mit 3 m: nichts"); } finally { RT.HM_SCHWELLE = alt; }
});

test("25-m-Regel nur für die Anstiegsliste: Wellen von ±1,5 m ergeben keinen «Anstieg», zählen aber in der Summe", () => {
  const r = synth(welle(1.5, 600), 6000);
  assert.equal(RT.climbs(r).up.length, 0, "keine Anstiegsliste für Wellen unter 25 Hm");
  assert.ok(r.profile.up > 20, "die Summe zählt sie trotzdem: " + r.profile.up);
});

test("Ein echter Anstieg bleibt: 120 Hm bei 6 % geben weiter etwa 120 Hm (Glättung und Schwelle ändern daran nichts)", () => {
  const r = synth((d) => (d < 1000 ? 500 : d < 3000 ? 500 + (d - 1000) * 0.06 : 620), 4000);
  assert.ok(Math.abs(r.profile.up - 120) < 6, String(r.profile.up));
  assert.equal(RT.climbs(r).up.length, 1);
});

test("RT.hm über die ganze Route und profile.up stimmen überein; Teilstrecken addieren sich nicht über die Summe hinaus", () => {
  const r = synth(welle(1.5, 600), 6000);
  const ganz = RT.hm(r, 0, r.L);
  assert.ok(Math.abs(ganz.up - r.profile.up) < 1e-9 && Math.abs(ganz.down - r.profile.down) < 1e-9);
  const a = RT.hm(r, 0, 3000), b = RT.hm(r, 3000, r.L);
  assert.ok(a.up + b.up >= ganz.up - 3, "Teile nicht kleiner als die Summe (nur Rundung an der Nahtstelle)");
});

test("Glatte Strecke bleibt glatt: konstante Höhe gibt 0 Hm, Rauschen unter 1 m zählt nicht", () => {
  assert.equal(synth(() => 500, 4000).profile.up, 0);
  const r = synth((d) => 500 + 0.3 * Math.sin(d / 37), 4000);
  assert.equal(r.profile.up, 0, "Wellen von 0,3 m bleiben unter der Schwelle");
});

test("Texte: Kommentar nennt hoehe-1.1 und die 1-m-Schwelle; die Anleitung ebenso", () => {
  const js = R("js/route.js");
  assert.match(js, /\(hoehe-1\.1\)/); assert.doesNotMatch(js, /3-m-Hysterese/);
  assert.match(R("docs/anleitung/karte-routen.md"), /hoehe-1\.1: 100-m-Mittel, 1 m Hysterese/);
  assert.match(R("sw.js"), /const CACHE = "notebook-v9(?:501-hoehe|510-wetter-reihe|520-tagesform|530-planer-fuss|540-lauf-gang|550-spuren-kacheln|560-wochenurteil|570-ringe-tippen|580-eigene-spuren|590-alltags-puls|591-ro-warnung|600-wetter-wind|610-zone-stufe|620-stufentest|630-text-diaet|640-tests-automatisch|650-planer-ruhig|660-start-schneller|670-lange-strecken|680-teilen-netz|690-lauftest-wende|700-werte-im-graf|710-nachher-in-aktivitaet|720-abstecher-weg|730-testumfeld|740-plan-layout|750-anpassung-leise|760-wiedereinstieg|770-coach-auto|780-wetter-plan|790-zeitformat-enduco|800-roboter|810-woche-start|820-quellen-schrift|830-bib-flaeche|850-einheit-roboter|860-plan-einheit|880-heute-schalter|883-brouter-bremse|884-bremse-watchdog|890-plan-anpassung|891-saison-danach|892-skitour-anschluss|900-trainingslager|901-profilbild|902-rennen|903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-/);
});
