// V9.88.4 Routenplaner: Bremse auch bei «killed by thread-priority-watchdog after 0 seconds» (brouter-bremse-1.1). Attrappen, keine Anfragen ins Netz.
// Aufruf: node --test tests/test_v9884.cjs
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const RT = require("../js/route.js");
const R = (p) => fs.readFileSync(p, "utf8");
const FX = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "brouter_dreieich_rennrad_hin.json"), "utf8"));
const A = FX.punkte[0], B = FX.punkte[FX.punkte.length - 1], eng = () => RT.engineFor("rennrad");

test("bremseFehler: schneller Watchdog-Abbruch (0 bis 3 s) ist eine Bremse, ein langer nicht", () => {
  assert.equal(RT.bremseFehler(400, "operation killed by thread-priority-watchdog after 0 seconds\n"), true);
  assert.equal(RT.bremseFehler(400, "operation killed by thread-priority-watchdog after 3 seconds"), true);
  assert.equal(RT.bremseFehler(400, "operation killed by thread-priority-watchdog after 30 seconds"), false);   // wirklich zu lang: teilen-1.0
  assert.equal(RT.bremseFehler(400, "no track found at pass=0"), false);
  assert.equal(RT.bremseFehler(500, "operation killed by thread-priority-watchdog after 0 seconds"), false);
});

test("Pausen: höchstens drei Wiederholungen nach 1,5 s, 3 s und 5 s", () => {
  assert.deepEqual(RT.WARTEN_MS, [1500, 3000, 5000]);
});

test("fetchLeg: ein kurzer Watchdog-Abbruch wird abgewartet, die Route kommt", async () => {
  const alt = RT.WARTEN_MS.slice(); RT.WARTEN_MS.splice(0, RT.WARTEN_MS.length, 1, 1, 1);
  try {
    let n = 0;
    const f = async () => (++n < 3 ? { ok: false, status: 400, text: async () => "operation killed by thread-priority-watchdog after 0 seconds\n" } : { ok: true, status: 200, text: async () => JSON.stringify(FX.antworten[0]) });
    const leg = await RT.fetchLeg(f, "http://x", eng(), A, B);
    assert.equal(n, 3); assert.ok(leg);
  } finally { RT.WARTEN_MS.splice(0, RT.WARTEN_MS.length, ...alt); }
});

test("fetchLeg: ein langer Watchdog-Abbruch wird sofort gemeldet und gilt weiter als «zu lang» (Teilen)", async () => {
  let n = 0; const f = async () => { n++; return { ok: false, status: 400, text: async () => "operation killed by thread-priority-watchdog after 30 seconds" }; };
  await assert.rejects(RT.fetchLeg(f, "http://x", eng(), A, B), (e) => RT.zuLangFehler(e));
  assert.equal(n, 1);
});

test("Version und Doku: V9.88.4 in CHANGELOG, offene Punkte, Anleitung, Testliste, Cache-Name", () => {
  assert.match(R("CHANGELOG.md"), /## V9\.88\.4 · 07\.12\.2026 · Routenplaner: Bremse auch bei «killed by thread-priority-watchdog», drei Wiederholungen \(brouter-bremse-1\.1\)/);
  assert.match(R("docs/offen-nach-v55.md"), /\n291\./);
  assert.match(R("sw.js"), /const CACHE = "notebook-v9(?:884-bremse-watchdog|890-plan-anpassung|891-saison-danach|892-skitour-anschluss|900-trainingslager|901-profilbild|902-rennen|903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-2026-12-(?:0[789]|1[01234])"/);
  assert.match(R("CLAUDE.md"), /tests\/test_v9884\.cjs/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.88\.4 \(Routenplaner: Bremse auch bei Watchdog-Abbruch/);
  assert.doesNotMatch(R("tests/test_v9884.cjs"), /SPUREN_PW\s*=\s*\S+/);
});
