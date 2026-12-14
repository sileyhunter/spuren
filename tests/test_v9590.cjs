/* V9.59.0 (alltag-puls-1.0, Silas 5.12.2026: «immer der Puls von Cirqa, fortlaufend aktualisiert; kommt eine Einheit, überschreibt sie den Zeitabschnitt»;
 * «Belastung ist immer noch 0.0»): der Puls des Bands ausserhalb der Einheiten zählt zur Belastung des Tages (nur Anzeige); das Tag-Update läuft neu auch um 11:15.
 * Ohne Browser, alle Werte erfunden. Aufruf: node --test tests/test_v9590.cjs */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const FK = require("../js/formkurve.js");

const leer = () => Array(19).fill(0);
const heute = "2026-12-05";
const basis = () => ({
  dd: Array.from({ length: 40 }, (_, i) => ({ date: FK.addDays("2026-10-27", i), hrv: 80, rhr: 50, sleepScore: 80, sleepH: 7.5 })).concat([{ date: heute, hrv: 80, rhr: 50, sleepScore: 80, sleepH: 7.5 }]),
  acts: Array.from({ length: 39 }, (_, i) => ({ date: FK.addDays("2026-10-27", i), sport: "rennrad", tss: 100, hrs: 1.5 })),
});

test("alltagPuls: Last je Minute vom Ruhepuls aus gerechnet, Stufen ab 70 bpm, Mitte der Stufe", () => {
  const h = leer(); h[4] = 10; h[18] = 6;        // 10 min bei 90–94 (Mitte 92,5), 6 min bei 160 und mehr (Mitte 165)
  const a = FK.alltagPuls({ pulsAlltag: { h, min: 400, ex: 90, bis: "12:58" } }, 50, 170);
  const erwartet = 10 * (100 / 60) * ((92.5 - 50) / 120) ** 2 + 6 * (100 / 60) * ((165 - 50) / 120) ** 2;
  assert.ok(Math.abs(a.tss - Math.round(erwartet * 10) / 10) < 1e-9, `${a.tss} gegen ${erwartet}`);
  assert.equal(a.minuten, 16); assert.equal(a.bis, "12:58"); assert.equal(a.gezaehlt, 400); assert.equal(a.ausgenommen, 90); assert.equal(a.v, "alltag-puls-1.0");
  assert.equal(FK.VERSIONS.alltag_puls, "alltag-puls-1.0");
});
test("alltagPuls: ohne Pulsverteilung, mit falscher Länge oder ohne Ruhe-/Schwellenpuls nichts (nie geschätzt)", () => {
  assert.equal(FK.alltagPuls({}, 50, 170), null); assert.equal(FK.alltagPuls(null, 50, 170), null);
  assert.equal(FK.alltagPuls({ pulsAlltag: { h: [1, 2, 3] } }, 50, 170), null, "falsche Länge");
  assert.equal(FK.alltagPuls({ pulsAlltag: { h: leer() } }, null, 170), null, "kein Ruhepuls");
  assert.equal(FK.alltagPuls({ pulsAlltag: { h: leer() } }, 50, undefined), null, "kein Schwellenpuls");
  assert.equal(FK.alltagPuls({ pulsAlltag: { h: leer() } }, 50, 60), null, "Schwelle unsinnig nah am Ruhepuls");
  assert.equal(FK.alltagPuls({ pulsAlltag: { h: leer() } }, 50, 170).tss, 0);
});
test("lthrAus und ruhepulsFuer: Schwellenpuls aus der Konfiguration; fehlt der Ruhepuls des Tages, der Median der letzten 14 Tage (mindestens 5)", () => {
  assert.equal(FK.lthrAus({ config: { lthr: { default: 170, rad: 172 } } }), 170); assert.equal(FK.lthrAus({ config: { lthr: { rad: 172 } } }), 172);
  assert.ok(!FK.lthrAus({ config: {} })); assert.ok(!FK.lthrAus(null));
  const m = new Map(Array.from({ length: 10 }, (_, i) => [FK.addDays("2026-12-01", -i), { rhr: 44 + i }]));
  m.set(heute, { hrv: 70 });
  assert.equal(FK.ruhepulsFuer(m, "2026-12-01"), 44, "der Wert des Tages"); assert.equal(FK.ruhepulsFuer(m, heute), 48.5, "Median der zehn Werte der letzten 14 Tage");
  assert.equal(FK.ruhepulsFuer(new Map([[heute, {}]]), heute), null);
});
test("Belastung: ein Tag ohne Einheit mit Alltags-Puls steht nicht mehr auf 0, die Einheiten allein bleiben unverändert; Fitness und Last der Einheiten ändern sich nicht", () => {
  const { dd, acts } = basis();
  const o = { aktBis: heute, lthr: 170 };
  const ohne = FK.ringeVerlauf(dd, acts, heute, 1, o)[0];
  assert.equal(ohne.strain, 0); assert.equal(ohne.tss, 0); assert.equal(ohne.tssAlltag, null); assert.equal(ohne.alltagPuls, null);
  const h = leer(); h[1] = 40; h[2] = 40; h[3] = 40;                       // zwei Stunden zwischen 75 und 90 bpm: ein Bürotag mit Spaziergang
  const dm = dd.map((d) => (d.date === heute ? Object.assign({ pulsAlltag: { h, min: 700, ex: 0, bis: "13:10", v: 1 } }, d) : d));
  const mit = FK.ringeVerlauf(dm, acts, heute, 1, o)[0];
  assert.ok(mit.tssAlltag > 0 && mit.strain > 0, "Belastung über 0");
  assert.equal(mit.tssE, 0); assert.equal(mit.tss, mit.tssAlltag); assert.equal(mit.alltagPuls.bis, "13:10");
  assert.equal(mit.strain, Math.round(100 * (1 - Math.pow(2, -mit.tss / mit.ctl)) * 0.21 * 10) / 10);
  assert.ok(mit.strain > 0.5 && mit.strain < 5, `ein Alltag ohne Einheit bleibt leicht: ${mit.strain}`);
  assert.equal(mit.ctl, ohne.ctl, "die Fitness rechnet nur mit den Einheiten");
  const ohneLthr = FK.ringeVerlauf(dm, acts, heute, 1, { aktBis: heute })[0];
  assert.equal(ohneLthr.strain, 0, "ohne Schwellenpuls nichts geschätzt"); assert.equal(ohneLthr.tssAlltag, null);
});
test("Belastung: Einheiten und Alltag addieren sich, ein offener Tag bleibt offen", () => {
  const { dd, acts } = basis(); acts.push({ date: heute, sport: "rennrad", tss: 80, hrs: 1.5 });
  const h = leer(); h[4] = 30;
  const dm = dd.map((d) => (d.date === heute ? Object.assign({ pulsAlltag: { h, min: 500, ex: 90, bis: "20:15", v: 1 } }, d) : d));
  const r = FK.ringeVerlauf(dm, acts, heute, 1, { aktBis: heute, lthr: 170 })[0];
  assert.equal(r.tssE, 80); assert.ok(r.tssAlltag > 0); assert.ok(Math.abs(r.tss - (80 + r.tssAlltag)) < 1e-9);
  const offen = FK.ringeVerlauf(dm, acts, heute, 1, { aktBis: FK.addDays(heute, -1), lthr: 170 })[0];
  assert.equal(offen.belastungOffen, true); assert.equal(offen.strain, null); assert.equal(offen.tssAlltag, null);
});
test("Text: «davon Alltag 14 (Band-Puls bis 12:58)» nur, wo der Alltag etwas beiträgt", () => {
  const f = (v) => String(Math.round(v));
  assert.equal(FK.alltagPulsText({ alltagPuls: { bis: "12:58" }, tssAlltag: 14.2 }, f), "davon Alltag 14 (Band-Puls bis 12:58)");
  assert.equal(FK.alltagPulsText({ alltagPuls: {}, tssAlltag: 14.2 }, f), "davon Alltag 14");
  assert.equal(FK.alltagPulsText({ alltagPuls: { bis: "12:58" }, tssAlltag: 0.2 }, f), ""); assert.equal(FK.alltagPulsText({ alltagPuls: null, tssAlltag: null }, f), ""); assert.equal(FK.alltagPulsText(null, f), "");
});
test("Seite: die Texte in Heute, Verlauf und Tabelle nennen den Alltag; Schwellenpuls wird durchgereicht", () => {
  const v55 = R("js/v55.js");
  assert.equal((v55.match(/lthr: F\.lthrAus\(D\)/g) || []).length, 2); assert.match(v55, /F\.alltagPulsText\(r, C\.fmt\)/); assert.match(v55, /\(Alltag \$\{C\.fmt\(z\.tssAlltag, 0\)\}\)/);
  assert.match(v55, /\(Alltag \$\{C\.fmt\(r\.tssAlltag, 0\)\}\)/); assert.match(v55, /Puls deines Bands ausserhalb der Einheiten/);
  assert.match(R("js/v6-heute.js"), /lthr: F\.lthrAus \? F\.lthrAus\(D\) : null/);
});
test("Tag-Update um 11:15: die Zeiten der Seite kennen es", () => {
  assert.ok(FK.UPDATE_ZEITEN.includes("11:15"));
  assert.equal(FK.naechstesUpdate(new Date(2026, 11, 5, 11, 5)), "11:15");
});
test("Werkzeug und Anleitung: wellness.py puls, Tag- und Nacht-Update-Schritt, Version", () => {
  const w = R("tools/wellness.py"); assert.match(w, /PULS_V = "alltag-puls-1\.0"/); assert.match(w, /def aus_puls\(antwort, fenster=\(\)\)/); assert.match(w, /choices=\["offen", "nacht", "alltag", "puls"\]/);
  const u = R("docs/anleitung/updates.md");
  assert.match(u, /get_heart_rates/); assert.match(u, /wellness\.py puls/); assert.match(u, /alltag-puls-1\.0/); assert.match(u, /von 08:15 bis 22:15, auch um 11:15/);
});
test("Doku: Anleitung, Änderungsliste, offene Punkte, Service-Worker-Name", () => {
  assert.match(R("docs/anleitung/plan.md"), /alltag-puls-1\.0/); assert.match(R("docs/anleitung/dateien.md"), /test_v9590\.cjs/);
  assert.match(R("CHANGELOG.md"), /V9\.59\.0/); assert.match(R("docs/offen-nach-v55.md"), /258\. \*\*V9\.59\.0/);
  assert.match(R("sw.js"), /const CACHE = "notebook-v9(?:590-alltags-puls|591-ro-warnung|600-wetter-wind|610-zone-stufe|620-stufentest|630-text-diaet|640-tests-automatisch|650-planer-ruhig|660-start-schneller|670-lange-strecken|680-teilen-netz|690-lauftest-wende|700-werte-im-graf|710-nachher-in-aktivitaet|720-abstecher-weg|730-testumfeld|740-plan-layout|750-anpassung-leise|760-wiedereinstieg|770-coach-auto|780-wetter-plan|790-zeitformat-enduco|800-roboter|810-woche-start|820-quellen-schrift|830-bib-flaeche|850-einheit-roboter|860-plan-einheit|880-heute-schalter|883-brouter-bremse|884-bremse-watchdog|890-plan-anpassung|891-saison-danach|892-skitour-anschluss|900-trainingslager|901-profilbild|902-rennen|903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-/); assert.match(R("CLAUDE.md"), /test_v9590\.cjs/);
});
