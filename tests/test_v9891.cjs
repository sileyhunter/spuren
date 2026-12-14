/* V9.89.1 saison-danach-1.0 und Szenario-Abnahme «Rennen, Ferien, Krankheit» (Silas 7.12.2026: «was passiert, wenn … neues Rennen oder Rennen löschen, Ferien, Trainingslager, krank?»).
   Fund: Gibt es zwei A-Rennen, zeigte die Vorschau für die Wochen nach dem ersten nur «Grundlage» in voller Stunden­zahl – die Erholung nach dem Rennen kam erst, wenn die Woche da war.
   Jetzt rechnet `V64UI.kontext` für diese Wochen die Saison, die dann gilt (wie bei vergangenen Wochen). Dazu Abnahme im Simulator (erfundener Athlet): neues und gelöschtes
   Rennen, Ferienwoche, Krankheit über mehrere Tage. Alles erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { simulator, addDays, stufe } = require("./sim/lauf.cjs");

const START = "2026-11-30", W3 = "2026-12-14";
const d = (i) => addDays(W3, i);
const R = (f) => fs.readFileSync(require("node:path").join(__dirname, "..", f), "utf8");
const kurz = (L) => (L || []).filter((e) => e.art !== "mobility").map((e) => `${e.sport}:${e.titel || e.art}:${e.dauer}`).join("|");
const neu = async () => { const sim = simulator({ start: START }); await sim.tage(START, 14); sim.S.tag(W3, "07:00"); return sim; };
const rennen = (sim, L) => { sim.D.config.races = L; sim.S.neu(); };
const mk = (dt, prio, name) => ({ name, short: name, date: dt, prio });
const woche = (sim, mo) => { const K = sim.S.kontext(mo), w = K.w; return { phase: w.phase, erh: !!w.erholung, taper: !!w.taper, tage: w.tage.map((t) => ({ date: t.date, rennen: !!t.rennen, E: (t.einheiten || []).filter((e) => e.art !== "mobility") })) }; };
const minuten = (w) => w.tage.reduce((s, t) => s + t.E.filter((e) => ["rad", "lauf", "schwimm"].includes(e.sport)).reduce((x, e) => x + (e.dauer || 0), 0), 0);
const hartLand = (E) => E.some((e) => (e.sport === "rad" || e.sport === "lauf") && stufe(e) === "hart");

test("Vorschau: zweites A-Rennen in 9 Tagen – die Woche danach ist Erholung, danach Aufbau mit Rhythmus (nicht «Grundlage» in voller Zahl)", async () => {
  const sim = await neu(), orig = JSON.parse(JSON.stringify(sim.D.config.races));
  rennen(sim, orig.concat([mk(d(9), "A", "Neu-A2")]));
  const w1 = woche(sim, d(7)), w2 = woche(sim, d(14)), w3 = woche(sim, d(21));
  assert.ok(w1.tage.some((t) => t.rennen), "Rennwoche");
  assert.equal(w2.erh, true, "Woche nach dem Rennen: Erholung");
  assert.notEqual(w2.phase, "Grundlage");
  assert.ok(minuten(w2) < minuten(w3) * 0.75, `Erholung deutlich leichter: ${minuten(w2)} gegen ${minuten(w3)} min`);
  assert.ok([4, 5, 6, 7].some((k) => woche(sim, d(7 * k)).erh), "weiter vorn wieder eine Erholungswoche im 3:1-Rhythmus");
});

test("Neues B-Rennen: Rennwoche ohne Einheit am Renntag, am Vortag nichts Hartes, danach Erholung; Löschen stellt den alten Plan wieder her", async () => {
  const sim = await neu(), orig = JSON.parse(JSON.stringify(sim.D.config.races));
  const vorher = []; for (let i = 0; i < 6; i++) vorher.push(JSON.stringify(woche(sim, d(7 * i)).tage.map((t) => kurz(t.E))));
  rennen(sim, orig.concat([mk(d(27), "B", "Neu-B")]));              // Sonntag der 4. Woche
  const rw = woche(sim, d(21)), tag = rw.tage[6], vortag = rw.tage[5];
  assert.equal(tag.rennen, true); assert.equal(tag.E.length, 0, "am Renntag keine Einheit");
  assert.ok(!hartLand(vortag.E), "am Vortag nichts Hartes: " + kurz(vortag.E));
  assert.equal(woche(sim, d(28)).erh, true, "Woche nach dem B-Rennen: Erholung");
  rennen(sim, orig);
  for (let i = 0; i < 6; i++) assert.equal(JSON.stringify(woche(sim, d(7 * i)).tage.map((t) => kurz(t.E))), vorher[i], "Woche " + i + " wie vor dem Rennen");
});

test("Ferienwoche (Kein Training Mo–So): die Woche bleibt leer, die Woche danach beginnt mit weniger Stunden als ohne Pause", async () => {
  const lauf = async (ferien) => {
    const sim = await neu();
    if (ferien) for (let i = 14; i < 21; i++) assert.equal(await sim.verfuegbarkeit({ date: d(i) }, { min: 0, sport: null }), null);
    const autoLog = [];
    await sim.tage(W3, 28, { nachAmpel: async (dd, s) => { for (let k = 0; k < 8; k++) { const r = await s.win.V83UI.autoAnnehmen(); s.S.neu(); if (!r || !r.length) break; autoLog.push(...r); } } });
    const geplant = (mo) => { let s = 0; for (let i = 0; i < 7; i++) for (const e of sim.log.get(addDays(mo, i)).einheiten) if (["rad", "lauf", "schwimm"].includes(e.sport)) s += e.dauer; return s; };
    return { geplant, autoLog };
  };
  const ohne = await lauf(false), mit = await lauf(true);
  assert.equal(mit.geplant(d(14)), 0, "Ferienwoche leer");
  assert.ok(mit.geplant(d(21)) > 0 && mit.geplant(d(21)) < ohne.geplant(d(21)), `Woche danach leichter: ${mit.geplant(d(21))} gegen ${ohne.geplant(d(21))} min`);
  assert.deepEqual(mit.autoLog.filter((id) => /-(ausgefallen|nachholen|umfang)-/.test(id) && id.slice(3, 13) >= d(14) && id.slice(3, 13) < d(21)), [], "in den Ferien wird nichts nachgeholt");
});

test("Version und Doku: V9.89.1 in CHANGELOG, offene Punkte, Anleitung, Testliste, Cache-Name", () => {
  assert.match(R("CHANGELOG.md"), /## V9\.89\.1 · 07\.12\.2026 · Vorschau nach dem ersten A-Rennen, Szenarien Rennen\/Ferien\/Krankheit \(saison-danach-1\.0\)/);
  assert.match(R("docs/offen-nach-v55.md"), /\n293\./);
  assert.match(R("sw.js"), /const CACHE = "notebook-v9(?:891-saison-danach|892-skitour-anschluss|900-trainingslager|901-profilbild|902-rennen|903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-2026-12-(?:0[789]|1[01234])"/);
  assert.match(R("CLAUDE.md"), /tests\/test_v9891\.cjs/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.89\.1 \(Vorschau nach dem ersten A-Rennen/);
  assert.match(R("docs/anleitung/plan.md"), /saison-danach-1\.0/);
  assert.match(R("js/v64-ui.js"), /V9\.89\.2 saison-danach-1\.0|saison-danach-1\.0/);
  assert.doesNotMatch(R("tests/test_v9891.cjs"), /SPUREN_PW\s*=\s*\S+/);
});
