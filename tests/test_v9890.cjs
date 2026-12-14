/* V9.89.0 plan-anpassung-1.0 (Silas 7.12.2026: «der Plan muss intuitiv planen – alle Szenarien abchecken»):
   Fünf Fehler aus dem Szenario-Durchlauf (Simulator, erfundener Athlet):
   (1) nachholen-eigen-1.0: Ein Ersatz, den der Coach einsetzt (ausgefallene Einheit nachholen), blieb beim Neuberechnen nicht stehen – das Nachholen tat nichts.
   (2) Abgleich: Wird die Aktivität später nachgetragen (Uhr vergessen, Sync am Abend), nimmt die Seite das automatische Nachholen zurück.
   (3) abbruch-1.0: Eine harte Einheit, die klar zu kurz gemacht wurde (zum Beispiel 25 von 60 min), gilt wie eine ausgefallene.
   (4) kein-aufholen-krank-1.0: Nach Krankheitszeichen holt der Coach nichts nach und verlängert keine Läufe.
   (5) nach-krank-1.0: Der Tag nach Krankheitszeichen ist «vorsichtig» (ein Vorschlag, den Silas annimmt oder ignoriert).
   Alles erfunden, keine echten Werte. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { simulator, addDays } = require("./sim/lauf.cjs");
const V66 = require("../js/v66.js");
const V74 = require("../js/v74.js");
const V83 = require("../js/v83.js");

const START = "2026-11-30", W3 = "2026-12-14";
const d = (i) => addDays(W3, i);
const R = (f) => fs.readFileSync(require("node:path").join(__dirname, "..", f), "utf8");
const kurz = (L) => (L || []).map((e) => `${e.sport}:${e.titel || e.art}:${e.dauer}`).join(" | ");
async function auto(sim) { const ok = []; for (let i = 0; i < 8; i++) { const r = await sim.win.V83UI.autoAnnehmen(); sim.S.neu(); if (!r || !r.length) break; ok.push(...r); } return ok; }
const autoLog = new Map();
const haken = (h) => Object.assign({ nachAmpel: async (dd, s) => { const ok = await auto(s); if (ok.length) autoLog.set(dd, ok); } }, h || {});
async function lauf(h, tage) { const sim = simulator({ start: START }); sim.win.V83.AUTO.push("ausgefallen", "nachholen", "zeit", "umfang");   // Mechanismus der stillen Annahme bleibt getestet (Standard seit coach-auto-1.2: leer)
  await sim.tage(START, 14); await sim.tage(W3, tage, haken(h)); return sim; }
const frueh = (sim, dd) => { sim.S.tag(dd, "06:30"); sim.D.days = sim.D.days.filter((x) => x.date !== dd); sim.D.days.push(sim.morgenModell(dd)); sim.S.neu(); };
const entscheide = (sim) => [...sim.win.V83UI.entscheide().values()];

test("Versionen", () => {
  assert.equal(V66.VERSIONS.nachholen, "nachholen-eigen-1.0");
  assert.equal(V83.VERSIONS.abbruch, "abbruch-1.0");
  assert.equal(V83.VERSIONS.krank, "kein-aufholen-krank-1.0");
  assert.equal(V74.VERSIONS.nachKrank, "nach-krank-1.0");
});

test("Abbruch: eine harte Einheit gilt als abgebrochen, wenn Dauer und Last klar unter dem Plan liegen", () => {
  const U = { sport: "rad", dauer: 60, art: "intervall" };
  assert.equal(V83.abgebrochen(U, { min: 25, tss: 20 }, 55), true, "25 von 60 min und 20 von 55 TL");
  assert.equal(V83.abgebrochen(U, { min: 55, tss: 50 }, 55), false, "fast vollständig");
  assert.equal(V83.abgebrochen(U, { min: 40, tss: 52 }, 55), false, "kürzer, aber die Last stimmt (zum Beispiel härter gefahren)");
  assert.equal(V83.abgebrochen(U, { min: 25 }, null), true, "ohne bekannte Last zählt allein die Dauer (unter der Hälfte)");
  assert.equal(V83.abgebrochen(U, { min: 35 }, null), false);
  assert.equal(V83.abgebrochen({ sport: "rad", dauer: 15 }, { min: 5, tss: 3 }, 12), false, "sehr kurze Einheiten nie");
});

test("Nachholen wirkt: eine am Do nicht gemachte CSS-Einheit steht danach im Plan – und die Aktivität vom Nachtrag nimmt sie wieder zurück", async () => {
  const sim = await lauf({ ausfuehren: (dd) => (dd === d(3) ? [] : null) }, 4);
  frueh(sim, d(4)); await sim.win.V74UI.pruefen(); sim.S.neu();
  const vorher = kurz(sim.plan(d(6)).plan);
  const ok = await auto(sim);
  assert.ok(ok.some((id) => /ausgefallen/.test(id)), "der Coach nimmt das Nachholen selbst an: " + ok.join(", "));
  const nach = kurz(sim.plan(d(5)).plan) + " || " + kurz(sim.plan(d(6)).plan);
  assert.match(nach, /CSS|schwimm/i, "die ausgefallene Schwimm-Einheit steht jetzt im Plan: " + nach);
  assert.notEqual(kurz(sim.plan(d(6)).plan), vorher, "der Plan hat sich wirklich geändert (vorher blieb er gleich)");
  // Nachtrag: Silas trägt die Do-Einheiten am Mittag nach
  sim.aktivitaet(d(3), "schwimm", 45, 52); sim.aktivitaet(d(3), "rad", 60, 63); sim.S.neu();
  await auto(sim);
  const e = entscheide(sim).filter((x) => /ausgefallen/.test(x.id));
  assert.ok(e.length && e.every((x) => x.status === "zurueck"), "nachgetragen: Entscheid zurückgenommen " + JSON.stringify(e.map((x) => x.id + ":" + x.status)));
  assert.equal(kurz(sim.plan(d(6)).plan), vorher, "So wie vorher, keine doppelte Schlüsseleinheit");
});

test("Abbruch im Plan: Rad 25 von 60 min und Schwimmen vollständig – am nächsten Morgen steht ein Hinweis «abgebrochen»", async () => {
  const sim = await lauf({ ausfuehren: (dd) => (dd === d(3) ? [{ sport: "rad", min: 25, tss: 20 }, { sport: "schwimm", min: 45, tss: 50 }] : null) }, 4);
  frueh(sim, d(4)); await sim.win.V74UI.pruefen(); sim.S.neu();
  const C = sim.win.V83UI.pruefen();
  const text = JSON.stringify((C.vorschlaege || []).map((p) => p.titel + " " + (p.grund || "")).concat(C.hinweise || []));
  assert.match(text, /abgebrochen/, text);
  assert.ok(!/Gestern (abgebrochen|ausgefallen): «CSS/.test(text), "die vollständige Schwimm-Einheit gilt nicht als ausgefallen: " + text);
});

test("Krank: nach Krankheitszeichen holt der Coach nichts nach und verlängert nichts", async () => {
  const KRANK = { wahl: { schlaf: 5, muede: 6, muskel: 5, stress: 4, motivation: 6 }, extra: { krank: true } };
  const sim = await lauf({
    checkin: (dd) => (dd === d(2) ? KRANK : null),
    morgen: (dd, m) => (dd === d(2) ? Object.assign({}, m, { hrv: Math.round(m.hrv * 0.8), rhr: m.rhr + 6 }) : m),
    ausfuehren: (dd) => (dd === d(1) ? [] : dd === d(2) ? [] : null),
  }, 4);
  const mi = autoLog.get(d(2)) || [], dO = autoLog.get(d(3)) || [];
  for (const id of mi.concat(dO)) assert.ok(!/-(ausgefallen|umfang)-/.test(id), "kein Aufholen am Krankheitstag oder danach: " + id);
  assert.match(sim.log.get(d(2)).ampel.status, /krank/);
});

test("Tag nach Krankheitszeichen: «vorsichtig» als Vorschlag, auch wenn die Morgenwerte unauffällig sind", () => {
  const r = { status: "bereit", datum: "2026-12-16", indikatoren: [], gruende: [] };
  const mw = { hrv: 70, rhr: 50 };
  const e = V74.entscheid(r, { morgenwerte: mw, datum: "2026-12-16", gesternKrank: true });
  assert.equal(e.status, "vorsichtig");
  assert.deepEqual(e.gruende, [V74.NACH_KRANK]);
  const ohne = V74.entscheid(r, { morgenwerte: mw, datum: "2026-12-16" });
  assert.notEqual(ohne.status, "vorsichtig", "ohne Krankheitszeichen gestern bleibt alles wie bisher");
});

test("Version und Doku: V9.89.0 in CHANGELOG, offene Punkte, Anleitung, Testliste, Cache-Name", () => {
  assert.match(R("CHANGELOG.md"), /## V9\.89\.0 · 07\.12\.2026 · Plan-Anpassung: Nachholen wirkt, Abbruch, Krankheit \(plan-anpassung-1\.0\)/);
  assert.match(R("docs/offen-nach-v55.md"), /\n292\./);
  assert.match(R("sw.js"), /const CACHE = "notebook-v9(?:890-plan-anpassung|891-saison-danach|892-skitour-anschluss|900-trainingslager|901-profilbild|902-rennen|903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-2026-12-(?:0[789]|1[01234])"/);
  assert.match(R("CLAUDE.md"), /tests\/test_v9890\.cjs/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.89\.0 \(Plan-Anpassung/);
  assert.match(R("docs/anleitung/plan.md"), /plan-anpassung-1\.0/);
  assert.doesNotMatch(R("tests/test_v9890.cjs"), /SPUREN_PW\s*=\s*\S+/);
});
