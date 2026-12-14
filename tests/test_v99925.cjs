/* V9.99.25 krank-rueckkehr-1.0 (Silas 11.12.2026: «wenn ich krank bin macht es keinen Sinn zu testen … nach der Krankheit mit einer Erholungswoche starten,
   vielleicht eine zweite für den Test, erst dann wieder Belastungswochen»): Rückkehr-Regel nach Krankheitsdauer, Sperre für Tests, Hinweise im Plan.
   Rechen-Prüfung der Regel (V75.krankPlan/krankWoche/krankText) und Quelltext-Prüfung der Anbindung; den Durchklick macht tools/durchklick_krank.py. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const R = (f) => fs.readFileSync(require("node:path").join(__dirname, "..", f), "utf8");
const V75 = require("../js/v75.js");

const aktiv = (von, bis) => ({ status: null, krank: { von, bis } });

test("Krank: zählt ab «Krank ab», Sperre bis in drei Tage, keine Erholungswoche, solange die Rückkehr offen ist", () => {
  const P = V75.krankPlan({ status: { art: "krank", ab: "2026-12-14" }, krank: null }, "2026-12-15");
  assert.equal(P.aktuell, true);
  assert.equal(P.tage, 2);
  assert.equal(P.sperreVon, "2026-12-14");
  assert.equal(P.sperreBis, "2026-12-18");
  assert.deepEqual(P.erholung, []);
  assert.equal(V75.krankText(P), "", "während der Krankheit kein Bestätigungs-Text");
});

test("Kurz (1–2 Tage): keine Erholungswoche, die ersten zwei Tage danach kein Test", () => {
  const P = V75.krankPlan(aktiv("2026-12-14", "2026-12-15"), "2026-12-16");
  assert.equal(P.art, "kurz");
  assert.equal(P.tage, 2);
  assert.deepEqual(P.erholung, []);
  assert.equal(P.aufbau, null);
  assert.equal(P.sperreBis, "2026-12-17");
  assert.equal(P.testAb, "2026-12-18");
  assert.match(V75.krankText(P), /^Nach 2 Tagen Krankheit: noch kein Test bis 17\.12\./);
  assert.match(V75.krankText(V75.krankPlan(aktiv("2026-12-14", "2026-12-14"), "2026-12-15")), /^Nach 1 Tag Krankheit/);
});

test("Mittel (3–6 Tage): eine Rückkehrwoche als Erholungswoche, Test erst danach; Rückkehr ab Freitag: Rest der Woche locker plus die Woche danach", () => {
  const unter = V75.krankPlan(aktiv("2026-12-14", "2026-12-17"), "2026-12-18");            // Mo–Do krank, Rückkehr Fr 18.12.
  assert.equal(unter.art, "mittel");
  assert.deepEqual(unter.erholung, ["2026-12-14", "2026-12-21"]);
  assert.equal(unter.sperreBis, "2026-12-27");
  assert.equal(unter.testAb, "2026-12-28");
  const frueh = V75.krankPlan(aktiv("2026-12-07", "2026-12-10"), "2026-12-11");            // Rückkehr Fr 11.12.
  assert.deepEqual(frueh.erholung, ["2026-12-07", "2026-12-14"]);
  const mo = V75.krankPlan(aktiv("2026-12-08", "2026-12-13"), "2026-12-14");               // 6 Tage, Rückkehr Mo 14.12.
  assert.equal(mo.art, "mittel");
  assert.deepEqual(mo.erholung, ["2026-12-14"]);
  assert.equal(mo.sperreBis, "2026-12-20");
  assert.equal(V75.krankText(mo), "Nach 6 Tagen Krankheit: eine lockere Rückkehrwoche, Test frühestens ab 21.12.");
});

test("Lang (ab 7 Tagen): Rückkehrwoche + zweite leichte Woche mit Test, danach Aufbau mit weniger Umfang", () => {
  const P = V75.krankPlan(aktiv("2026-12-07", "2026-12-14"), "2026-12-15");                // 8 Tage, Rückkehr Di 15.12.
  assert.equal(P.art, "lang");
  assert.equal(P.tage, 8);
  assert.deepEqual(P.erholung, ["2026-12-14", "2026-12-21"]);
  assert.equal(P.sperreBis, "2026-12-20", "gesperrt bis Ende der ersten Rückkehrwoche");
  assert.equal(P.testAb, "2026-12-21", "der Test kommt in der zweiten leichten Woche");
  assert.equal(P.aufbau, "2026-12-28");
  assert.equal(V75.KRANK.aufbau_faktor, 0.85);
  assert.match(V75.krankText(P), /^Nach 8 Tagen Krankheit: zwei lockere Wochen, der Test in der zweiten \(ab 21\.12\.\)/);
  const W = (mo) => V75.krankWoche(P, mo);
  assert.equal(W("2026-12-14").erholung, true);
  assert.equal(W("2026-12-21").erholung, true);
  assert.equal(W("2026-12-21").testSperreBis, null, "in der zweiten Woche ist der Test erlaubt");
  assert.equal(W("2026-12-28").aufbau, true);
  assert.equal(W("2026-12-28").erholung, false);
  assert.equal(W("2027-01-04").folge, true, "V9.99.28: die Woche danach gehört noch zum Neustart (eine geplante Erholungswoche entfällt)");
  assert.equal(W("2027-01-04").erholung, false);
  assert.equal(W("2027-01-11"), null, "danach wieder nach Plan");
  assert.equal(W("2026-11-30"), null, "vor der Krankheit nichts");
});

test("Ohne Angabe oder bei ungültigen Daten: nichts (null), nie ein Fehler", () => {
  assert.equal(V75.krankPlan(null, "2026-12-11"), null);
  assert.equal(V75.krankPlan({ status: null, krank: null }, "2026-12-11"), null);
  assert.equal(V75.krankPlan({ status: { art: "verletzt", ab: "2026-12-01" }, krank: null }, "2026-12-11"), null, "nur «Krank», nicht Verletzt oder Pause");
  assert.equal(V75.krankPlan(aktiv("2026-12-14", "2026-12-07"), "2026-12-15"), null);
  assert.equal(V75.krankPlan(aktiv("2026-12-07", "2026-12-14"), "kein-datum"), null);
  assert.equal(V75.krankWoche(null, "2026-12-14"), null);
  assert.equal(V75.krankText(null), "");
});

test("Jahreswechsel, KW 53 und Schaltjahr: kein NaN, kein undefined", () => {
  for (const [v, b] of [["2026-12-24", "2027-01-02"], ["2027-12-30", "2028-01-03"], ["2028-02-25", "2028-03-02"], ["2027-03-24", "2027-03-30"]]) {
    const P = V75.krankPlan(aktiv(v, b), b);
    assert.ok(P, v);
    const s = JSON.stringify(P) + V75.krankText(P);
    assert.ok(!/NaN|undefined|null,null/.test(s.replace(/"aufbau":null/, "")), s);
    for (const m of P.erholung) assert.match(m, /^\d{4}-\d\d-\d\d$/);
  }
});

test("pe-status: Krankheit nur bei «Aktiv», mit Datum, bis nicht vor von, höchstens 120 Tage; Einstellungen geben sie zurück", () => {
  const gut = { id: "pe-status", art: "aktiv", krank: { von: "2026-12-07", bis: "2026-12-14" } };
  assert.equal(V75.pruefen(gut), null);
  assert.ok(V75.pruefen({ id: "pe-status", art: "krank", ab: "2026-12-09", krank: gut.krank }));
  assert.ok(V75.pruefen({ id: "pe-status", art: "aktiv", krank: { von: "2026-12-14", bis: "2026-12-07" } }));
  assert.ok(V75.pruefen({ id: "pe-status", art: "aktiv", krank: { von: "2026-01-01", bis: "2026-05-02" } }));
  assert.equal(V75.pruefen({ id: "pe-status", art: "aktiv", krank: null }), null);
  assert.deepEqual(V75.standard().krank, null);
  assert.equal(V75.VERSIONS.krank, "krank-rueckkehr-1.0");
});

test("Plan: Erholung und Aufbau in V64UI.kontextFuer, Hinweise und Test-Sperre in V64.woche (nichts still verschoben)", () => {
  const u = R("js/v64-ui.js"), w = R("js/v64.js");
  assert.match(u, /krankPlan\(E75, h\)/);
  assert.match(u, /krankWoche\(krankP, mo\)/);
  assert.match(u, /P75\.KRANK\.aufbau_faktor/);
  assert.equal((u.match(/krank: krankW/g) || []).length, 2, "an beide V.woche-Aufrufe");
  assert.match(w, /const KR = c\.krank \|\| null/);
  assert.match(w, /KR\.testSperreBis/);
  assert.match(w, /im Testkalender verschieben/);
  assert.match(w, /Du bist krank: Tests nicht eingeplant/);
  assert.match(w, /Rückkehr nach Krankheit: lockere Woche/);
});

test("Testkalender: automatische Krank-Sperre zählt als Kollision, bleibt aber nicht als manuelle Abwesenheit gespeichert", () => {
  const a = R("js/v62.js"), i = R("index.html"), h = R("js/v6-heute.js");
  assert.match(a, /as && as\.auto && as\.text \? as\.text : null/);
  assert.match(a, /!sperre\(aus\.plan, ctx\.sperren\)/, "der Ersatz-Vorschlag liegt nie selbst in der Sperre");
  assert.match(i, /function tpKrankSperre\(\)/);
  assert.match(i, /const tpSperrenAlle = \(\) => tpSperren\(\)\.concat\(tpKrankSperre\(\)\)/);
  assert.equal((i.match(/sperren: tpSperrenAlle\(\)/g) || []).length, 2, "testplan und Abgleich");
  assert.match(i, /TP_KEY === kKey/, "Cache wird bei Wechsel Krank/Aktiv neu gerechnet");
  assert.ok(!/tp-sperren"[^;]*tpKrankSperre/.test(i), "Auto-Sperre wird nie in die Notiz tp-sperren geschrieben");
  assert.match(h, /krankPlan\(E, day\)/, "Home: kein «Test heute/morgen» in der Sperre");
});

test("Status-Blatt: beim Wechsel Krank → Aktiv wird die Krankheit festgehalten und der Plan neu gerechnet; Toast nennt die Regel", () => {
  const u = R("js/v75-ui.js"), m = u.slice(u.indexOf("M.status = "));
  assert.match(m, /jetzt\.art === "krank"/);
  assert.match(m, /krank: \{ von: jetzt\.ab, bis: V64\(\)\.addDays\(heute\(\), -1\) \}/);
  assert.match(m, /krankText\(V75\(\)\.krankPlan\(M\.einstellungen\(\), heute\(\)\)\)/);
  assert.ok(m.includes('ab: jetzt.art !== "aktiv" && jetzt.ab ? jetzt.ab : heute()'));
  const py = R("tools/merge_daily.py");
  assert.match(py, /Status: Krankheit nur bei «Aktiv» mit von und bis/);
});

test("Doku und Service Worker", () => {
  assert.match(R("sw.js"), /const CACHE = "notebook-v99(?:92(?:5-krank-rueckkehr|6-krank-hinweis|7-coach-ueberschuss|8-krank-zyklus|9-coach-genau)|930-coach-bild|931-intensitaet|932-ergebnis-bild|933-laktat|934-zyklus-mind|935-umbruch|936-erholung|937-phasenblatt|938-entwicklung|939-planunter|940-umfang|941-heute-enduco|942-reaktionen-ausdauer|943-analyse-grafik|944-profil-liste|945-profil-blaetter|946-rennen-schritte|947-optionen-heute|948-historie|949-rennen-schwimmen|950-laktat-karte|951-bestleistungen|952-schrift-enduco|953-koerper|954-tagebuch|955-karte-einfach|956-plan-qualitaet|957-status-blatt|958-kalender-karten|959-planvergleich|960-einheit-planen|961-technik|962-trainingsdaten|963-plan|964-abschluss|965-karte-bedienung|966-checkin|967-zahlen|968-monitoring|969-planer-reiter|970-analyse|971-karte-skitour-text|972-effizienz|973-wissen-links|974-karte-zaehlung)-2026-12-1[01234]"/);
  assert.match(R("CHANGELOG.md"), /## V9\.99\.25 · /);
  assert.match(R("docs/anleitung/plan.md"), /krank-rueckkehr-1\.0/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.99\.25 \(/);
});
