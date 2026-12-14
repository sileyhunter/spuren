/* V9.89.2 skitour-anschluss-2.0 (Silas 7.12.2026: «ja, er darf das bei den Skirouten»): Der Skitour-Planer schliesst einen Punkt bis 300 m neben der Skitourenroute an (vorher 150 m).
   Das Anschlussstück bleibt «von Hand» (gestrichelt), die Route selbst bleibt die Skitourenroute. Beispiel nach dem Fall aus dem Roboter-Bericht (Start rund 240 m neben der Route, Ziel nah): alle Werte erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const RT = require("../js/route.js");
const R = (p) => fs.readFileSync(p, "utf8");

// erfundene Route: Tal → Gipfel, 3 km Ost-West-Linie bei 46.600 N
const route = { id: "1", name: "Testgipfel", lines: [RT.densify([[9.400, 46.600], [9.420, 46.600], [9.440, 46.600]], 80)] };
const dLat = (m) => m / 110540;

test("skitour-anschluss-2.0: Start 240 m neben der Route wird angeschlossen, Anschluss von Hand, vorher 150 m nicht", () => {
  const N = RT.skiNetz([route]);
  const a = [9.405, 46.600 + dLat(240)], b = [9.435, 46.600 + dLat(7)];
  const neu = RT.skiPfad(N, a, b);
  assert.ok(neu.ok, neu.grund);
  assert.ok(neu.snapA > 200 && neu.snapA < 280, "Anschluss " + neu.snapA);
  assert.deepEqual(neu.namen, ["Testgipfel"]);
  const alt = RT.skiPfad(N, a, b, { maxSnap: 150 });
  assert.ok(!alt.ok && /näher als 150 m beim ersten Punkt/.test(alt.grund));
  const leg = RT.skiLeg(a, b, neu);
  assert.deepEqual(leg.edges.map((e) => e.quelle), ["hand", "ski", "hand"], "Anschluss am Start von Hand, Mitte Skitourenroute");
  const Rt = RT.buildRoute([leg], [a, b], { sport: "skitour" });
  assert.ok(Rt.quellen.ski > 2000 && Rt.quellen.hand > 200 && Rt.quellen.hand < 320);
});

test("skitour-anschluss-2.0: weiter als 300 m bleibt «von Hand» mit Grund; die Grenze steht im Planer", () => {
  const N = RT.skiNetz([route]);
  const a = [9.405, 46.600 + dLat(340)], b = [9.435, 46.600 + dLat(7)];
  const p = RT.skiPfad(N, a, b);
  assert.ok(!p.ok && /näher als 300 m beim ersten Punkt/.test(p.grund));
  assert.match(R("js/route.js"), /opt = Object\.assign\(\{ maxSnap: 300, faktor: 1\.8, plus: 800 \}, opt \|\| \{\}\);/);
});

test("Version und Doku: V9.89.2 in CHANGELOG, offene Punkte, Anleitung, Testliste, Cache", () => {
  assert.match(R("CHANGELOG.md"), /## V9\.89\.2 · 07\.12\.2026 · Skitour: Anschluss bis 300 m \(skitour-anschluss-2\.0\)/);
  assert.match(R("docs/offen-nach-v55.md"), /\n294\./);
  assert.match(R("docs/offen-nach-v55.md"), /289\. \*\*V9\.88\.2 Skitour-Anschluss \(skitour-anschluss-1\.0\):\*\* Entscheid Silas/);
  assert.match(R("docs/anleitung/karte-routen.md"), /skitour-anschluss-2\.0/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.89\.2 \(Skitour: Anschluss bis 300 m/);
  assert.match(R("CLAUDE.md"), /tests\/test_v9892\.cjs/);
  assert.match(R("sw.js"), /const CACHE = "notebook-v9(?:892-skitour-anschluss|900-trainingslager|901-profilbild|902-rennen|903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-2026-12-(?:0[789]|1[01234])"/);
  assert.doesNotMatch(R("tests/test_v9892.cjs"), /SPUREN_PW\s*=\s*\S+/);
});
