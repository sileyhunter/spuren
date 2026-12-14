/* V9.99.19 ergebnis-liste-1.0 (Silas 10.12.2026, wie enduco «Trainings getauscht»): jede Änderung an einer Einheit (verschieben, kürzen, entfernen, hinzufügen, ersetzen)
   zeigt danach die Ergebnisliste mit «Akzeptieren» und «Verwerfen». Hier: die Anfrage der Planlogik (Ereignis «plan-ergebnis») mit dem Simulator (erfundener
   Athlet) und die Quelltexte der Anzeige; die Anzeige selbst prüft der Roboter (tools/roboter.py). */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { simulator, addDays } = require("./sim/lauf.cjs");

const START = "2026-11-30", W3 = "2026-12-14";
const R = (f) => fs.readFileSync(require("node:path").join(__dirname, "..", f), "utf8");
const tageDer = (sim) => Array.from({ length: 7 }, (_, i) => addDays(W3, i));
const stand = (sim) => tageDer(sim).map((d) => sim.plan(d).plan.map((e) => `${e.uid}|${e.id}|${e.dauer}`));

/** Woche W3 ab Dienstag; fängt «plan-ergebnis» ab (die Verzögerung des Simulators wird übersprungen). */
async function lauf(schritt) {
  const sim = simulator({ start: START }); await sim.tage(START, 14);
  const ev = [];
  sim.win.setTimeout = (f) => { f(); return 1; };
  sim.win.document.addEventListener("plan-ergebnis", (e) => ev.push(e.detail));
  const out = {};
  await sim.tage(W3, 2, { vorher: async (d) => { if (d !== addDays(W3, 1)) return; sim.S.neu(); await schritt(sim, ev, out); } });
  return { sim, ev, out };
}

test("Verschieben: die Planlogik fragt die Ergebnisliste an, mit den Änderungen als Zeilen; Verwerfen stellt die Woche wieder her", async () => {
  const { ev, out } = await lauf(async (sim, ev, o) => {
    o.vor = stand(sim);
    const mi = addDays(W3, 2), e0 = sim.plan(mi).plan[0];
    o.f = await sim.aendern(W3, { art: "verschieben", date: mi, uid: e0.uid, nach: addDays(W3, 6) });
    o.nach = stand(sim); o.B = sim.win.V66UI.bericht();
    o.r = await sim.win.V66UI.rueckgaengig(); sim.S.neu();
    o.zurueck = stand(sim);
  });
  assert.equal(out.f, null);
  assert.equal(ev.length, 1, "genau eine Anfrage");
  assert.equal(ev[0].art, "verschieben"); assert.equal(ev[0].mo, W3);
  assert.ok(ev[0].B.zeilen.length >= 1 && ev[0].B === out.B, "der Bericht gehört zur Änderung: " + JSON.stringify(ev[0].B.zeilen));
  assert.ok(ev[0].B.zeilen.some((z) => / → /.test(z)), "alt → neu: " + JSON.stringify(ev[0].B.zeilen));
  assert.notDeepEqual(out.nach, out.vor, "die Änderung wirkt");
  assert.equal(out.r, null, "Verwerfen (= Zurücknehmen) gelingt");
  assert.deepEqual(out.zurueck, out.vor, "nach «Verwerfen» steht die Woche wie vorher");
});

test("Kürzen, Entfernen, Hinzufügen: je eine Anfrage; Sperren ohne Änderung und «stumm» fragen nicht", async () => {
  const { ev, out } = await lauf(async (sim, ev, o) => {
    const mi = addDays(W3, 2), fr = addDays(W3, 4), e0 = sim.plan(mi).plan[0];
    o.sperre = await sim.aendern(W3, { art: "einheit", date: mi, uid: e0.uid, felder: { gesperrt: true } });
    await sim.aendern(W3, { art: "einheit", date: mi, uid: e0.uid, felder: { gesperrt: false } }); o.nSperre = ev.length;
    o.f2 = await sim.aendern(W3, { art: "dauer", date: mi, uid: e0.uid, dauer: 50 }); o.nDauer = ev.length;
    const e1 = sim.plan(fr).plan[0];
    o.f3 = await sim.aendern(W3, { art: "entfernen", date: fr, uid: e1.uid }); o.nWeg = ev.length;
    o.f4 = await sim.aendern(W3, { art: "hinzufuegen", date: addDays(W3, 3), einheit: { vorlage: "kraft", dauer: 30 }, stumm: true }); o.nStumm = ev.length;
    o.f5 = await sim.aendern(W3, { art: "hinzufuegen", date: addDays(W3, 3), einheit: { vorlage: "kraft", dauer: 30 } }); o.nHin = ev.length;
  });
  assert.deepEqual([out.sperre, out.f2, out.f3, out.f4, out.f5], [null, null, null, null, null], JSON.stringify([out.sperre, out.f2, out.f3, out.f4, out.f5]));
  assert.equal(out.nSperre, 0, "Sperren ändert nichts am Plan: keine Liste");
  assert.equal(out.nDauer, 1, "Kürzen: eine Liste");
  assert.equal(out.nWeg, 2, "Entfernen: eine Liste");
  assert.equal(out.nStumm, 2, "stumm: keine Liste");
  assert.equal(out.nHin, 3, "Hinzufügen: eine Liste");
  assert.deepEqual(ev.map((x) => x.art), ["dauer", "entfernen", "hinzufuegen"]);
});

test("Anzeige: Titel je Änderung, Blatt für alle Wege, Verwerfen nimmt gespeicherte Änderungen zurück (V66UI.rueckgaengig), Entwurf über zurueck()", () => {
  const S = R("js/v78-ui.js"), P = R("js/v66-ui.js"), K = R("js/v73-ui.js");
  assert.match(S, /document\.addEventListener\("plan-ergebnis"/);
  for (const t of ["Training verschoben", "Training angepasst", "Training entfernt", "Training hinzugefügt", "Training ersetzt"]) assert.ok(S.includes(t), t);
  assert.match(S, /M\(\)\.rueckgaengig/);
  assert.match(S, /E\.zurueck\(\)/);
  assert.match(S, /Die Änderung ist gespeichert\. «Verwerfen» nimmt sie zurück\./);
  assert.match(S, /M\(\)\.bericht\(\) !== B/, "nur für den neuesten Bericht");
  assert.match(P, /ERG_ARTEN = new Set\(\["verschieben", "dauer", "entfernen", "hinzufuegen", "ersetzen", "einheit"\]\)/);
  assert.match(P, /new CustomEvent\("plan-ergebnis"/);
  assert.match(P, /stumm: tage\.length > 1/, "Serien über mehrere Tage fragen nicht je Tag");
  assert.ok(K.includes("U66().aendern"), "die Einheit-Seite geht über V66UI.aendern und bekommt die Liste mit");
});

test("Dokumentation und Cache führen V9.99.19", () => {
  assert.match(R("CHANGELOG.md"), /\n## V9\.99\.19 /);
  assert.match(R("docs/anleitung/plan.md"), /ergebnis-liste-1\.0/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.99\.19/);
  assert.match(R("sw.js"), /const CACHE = "notebook-v99(?:919-ergebnis-liste|920-kopf-klein|921-urlaub|922-einstellungen|923-profil-kopf|924-plan-ort|925-krank-rueckkehr|926-krank-hinweis|927-coach-ueberschuss|928-krank-zyklus|929-coach-genau|930-coach-bild|931-intensitaet|932-ergebnis-bild|933-laktat|934-zyklus-mind|935-umbruch|936-erholung|937-phasenblatt|938-entwicklung|939-planunter|940-umfang|941-heute-enduco|942-reaktionen-ausdauer|943-analyse-grafik|944-profil-liste|945-profil-blaetter|946-rennen-schritte|947-optionen-heute|948-historie|949-rennen-schwimmen|950-laktat-karte|951-bestleistungen|952-schrift-enduco|953-koerper|954-tagebuch|955-karte-einfach|956-plan-qualitaet|957-status-blatt|958-kalender-karten|959-planvergleich|960-einheit-planen|961-technik|962-trainingsdaten|963-plan|964-abschluss|965-karte-bedienung|966-checkin|967-zahlen|968-monitoring|969-planer-reiter|970-analyse|971-karte-skitour-text|972-effizienz|973-wissen-links|974-karte-zaehlung)-2026-12-1[01234]"/);
});
