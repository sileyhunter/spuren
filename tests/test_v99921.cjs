/* V9.99.21 urlaub-1.0 (Silas 10.12.2026: «Urlaub mit Von/Bis, Sonderphase wie enduco»): Planeinstellung «pe-urlaub» (Liste mit von, bis, Notiz), kein Training an Urlaubstagen,
   Wiedereinstieg danach, Blatt in Sonderphase und Planeinstellungen. Planer mit dem Simulator (erfundener Athlet); die Blätter prüft tools/durchklick_urlaub.py. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { simulator, addDays } = require("./sim/lauf.cjs");
const V75 = require("../js/v75.js");
const V66 = require("../js/v66.js");

const START = "2026-11-30", W3 = "2026-12-14";
const R = (f) => fs.readFileSync(require("node:path").join(__dirname, "..", f), "utf8");
const U = (liste) => ({ id: "pe-urlaub", liste, v: "planeinstellungen-1.0" });

test("Prüfung: Liste mit von, bis, Notiz; bis nicht vor von, höchstens 60 Tage, keine Überschneidung, höchstens 12", () => {
  const ok = (liste) => V75.pruefen({ id: "pe-urlaub", liste });
  assert.equal(ok([]), null);
  assert.equal(ok([{ von: "2027-02-13", bis: "2027-02-20", notiz: "Test" }]), null);
  assert.equal(ok([{ von: "2027-02-13", bis: "2027-02-13" }]), null, "ein Tag genügt");
  assert.equal(ok([{ von: "2027-01-01", bis: "2027-03-01" }]), null, "60 Tage");
  assert.match(ok([{ von: "2027-01-01", bis: "2027-03-02" }]), /höchstens 60 Tage/);
  assert.match(ok([{ von: "2027-02-13", bis: "2027-02-12" }]), /«bis» liegt vor «von»/);
  assert.match(ok([{ von: "2027-02-13", bis: null }]), /von und bis als Datum/);
  assert.match(ok([{ von: "2027-02-13", bis: "2027-02-20" }, { von: "2027-02-20", bis: "2027-02-25" }]), /nicht überschneiden/);
  assert.match(ok([{ von: "2027-02-13", bis: "2027-02-20", notiz: "x".repeat(201) }]), /Notiz höchstens 200/);
  assert.match(ok(Array.from({ length: 13 }, (_, m) => ({ von: `2027-${String(m % 12 + 1).padStart(2, "0")}-01`, bis: `2027-${String(m % 12 + 1).padStart(2, "0")}-02` }))), /höchstens 12 Einträgen/);
  assert.match(ok(null), /Liste/);
});

test("Einlesen: urlaubListe sortiert, kürzt die Notiz und lässt Ungültiges weg; die Einstellungen führen «urlaub»", () => {
  const L = V75.urlaubListe({ liste: [{ von: "2027-04-03", bis: "2027-04-09", notiz: "  Berge  " }, { von: "2027-02-13", bis: "2027-02-20" }, { von: "2027-05-09", bis: "2027-05-01" }, { von: "x", bis: "y" }] });
  assert.deepEqual(L, [{ von: "2027-02-13", bis: "2027-02-20", notiz: null }, { von: "2027-04-03", bis: "2027-04-09", notiz: "Berge" }]);
  assert.equal(V75.standard().urlaub, null);
  assert.equal(V75.IDS.urlaub, "pe-urlaub");
});

test("mitUrlaub: Tage im Urlaub haben keine Zeit; von Hand gesetzte Tage und Tage ausserhalb bleiben; statusTag und Wiedereinstieg über die Wochengrenze", () => {
  const verf = (d) => (d === "2026-12-17" ? { min: 90, sport: null, quelle: "tag", art: "tag" } : { min: 60, sport: null, quelle: "standard" });
  const f = V66.mitUrlaub(verf, [{ von: "2026-12-16", bis: "2026-12-18" }]);
  assert.equal(f("2026-12-15").min, 60);
  assert.deepEqual([f("2026-12-16").min, f("2026-12-16").sport, f("2026-12-16").quelle], [0, [], "urlaub"]);
  assert.equal(f("2026-12-17").min, 90, "von Hand gesetzt: gilt");
  assert.equal(f("2026-12-18").quelle, "urlaub");
  assert.equal(f("2026-12-19").min, 60);
  assert.equal(!!f.statusTag("2026-12-16"), true); assert.equal(!!f.statusTag("2026-12-17"), false); assert.equal(!!f.statusTag("2026-12-19"), false);
  assert.equal(!!f.urlaubTag("2026-12-16"), true);
  assert.equal(V66.mitUrlaub(verf, []), verf, "ohne Urlaub unverändert");
  assert.equal(V66.mitUrlaub(verf, null), verf);
  const alt = V66.mitStatus(verf, { art: "krank", ab: "2026-12-30" });
  const g = V66.mitUrlaub(alt, [{ von: "2026-12-16", bis: "2026-12-18" }]);
  assert.equal(!!g.statusTag("2026-12-31"), true, "Status bleibt erhalten, Urlaub kommt dazu"); assert.equal(!!g.statusTag("2026-12-16"), true);
});

async function woche(einstellungen) {
  const sim = simulator({ start: START, einstellungen }); await sim.tage(START, 14);
  const out = {};
  await sim.tage(W3, 2, { vorher: async (d) => {
    if (d !== addDays(W3, 1)) return;
    sim.S.neu();
    out.tage = Array.from({ length: 21 }, (_, i) => sim.plan(addDays(W3, i)).plan.map((e) => `${e.id}/${e.dauer}`));
  } });
  return out.tage;
}

test("Planer: kein Training an den Urlaubstagen, davor und danach wie sonst; ohne Urlaub gleiche Woche voller", async () => {
  const mit = await woche([U([{ von: addDays(W3, 3), bis: addDays(W3, 8) }])]);     // Do bis Mi (über die Wochengrenze)
  const ohne = await woche([]);
  for (let i = 3; i <= 8; i++) assert.equal(mit[i].length, 0, "Urlaubstag " + addDays(W3, i) + " ist frei: " + mit[i]);
  assert.ok(mit[0].length + mit[1].length + mit[2].length >= 2, "davor wird trainiert: " + JSON.stringify(mit.slice(0, 3)));
  assert.ok(mit[9].length + mit[10].length + mit[11].length >= 2, "danach wird wieder trainiert: " + JSON.stringify(mit.slice(9, 13)));
  assert.ok(ohne[3].length + ohne[4].length + ohne[5].length >= 2, "ohne Urlaub steht an diesen Tagen Training: " + JSON.stringify(ohne.slice(3, 9)));
  const hart = /vo2|schwelle|tempo|css|intervall|test/i;
  assert.ok(!mit[9].concat(mit[10]).some((x) => hart.test(x)) || mit[9].concat(mit[10]).length === 0, "Wiedereinstieg: kein harter Tag direkt nach dem Urlaub: " + JSON.stringify(mit.slice(9, 11)));
});

test("Oberfläche: Zeile «Urlaub» in den Planeinstellungen, Blatt «Urlaub planen», Eintrag in der Sonderphase, Symbol und Texte", () => {
  const A = R("js/v75-ui.js"), B = R("js/v7-ui.js"), C = R("js/v6.js"), D = R("css/v6.css");
  assert.match(A, /data-pe="urlaub"`, ic\("sonne", 22\), "Urlaub", urlaubSatz\(E\)/);
  assert.match(A, /art === "urlaub" \? urlaubBlatt\(i\)/);
  assert.match(A, /M\.urlaub = function \(zurueck\)/);
  for (const t of ["Urlaub planen", "+ Urlaub hinzufügen", "Füg eine Notiz hinzu, wenn du möchtest", 'speichernUnd(ov, i, "pe-urlaub"', "Urlaub entfernt."]) assert.ok(A.includes(t), t);
  assert.match(B, /data-sp="urlaub"/); assert.match(B, /V75UI\.urlaub\(/);
  assert.match(C, /sonne: '<circle/); assert.match(D, /\.sp-k\.urlaub \{ background: var\(--pl-saeule\)/);
  assert.match(R("js/v64-ui.js"), /window\.V66\.mitUrlaub\(verfS, E75\.urlaub\)/);
  assert.match(R("js/v66-ui.js"), /v\.quelle === "urlaub" \? "Urlaub – kein Training geplant"/);
});

test("Python prüft wie die Seite, Dokumentation und Cache führen V9.99.21", () => {
  assert.match(R("tools/merge_daily.py"), /if i == "pe-urlaub":/);
  assert.match(R("tests/test_tools.py"), /Urlaub \(pe-urlaub\): Python prüft wie die Seite/);
  assert.match(R("CHANGELOG.md"), /\n## V9\.99\.21 /);
  assert.match(R("docs/anleitung/plan.md"), /urlaub-1\.0/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.99\.21/);
  assert.match(R("sw.js"), /const CACHE = "notebook-v99(?:921-urlaub|922-einstellungen|923-profil-kopf|924-plan-ort|925-krank-rueckkehr|926-krank-hinweis|927-coach-ueberschuss|928-krank-zyklus|929-coach-genau|930-coach-bild|931-intensitaet|932-ergebnis-bild|933-laktat|934-zyklus-mind|935-umbruch|936-erholung|937-phasenblatt|938-entwicklung|939-planunter|940-umfang|941-heute-enduco|942-reaktionen-ausdauer|943-analyse-grafik|944-profil-liste|945-profil-blaetter|946-rennen-schritte|947-optionen-heute|948-historie|949-rennen-schwimmen|950-laktat-karte|951-bestleistungen|952-schrift-enduco|953-koerper|954-tagebuch|955-karte-einfach|956-plan-qualitaet|957-status-blatt|958-kalender-karten|959-planvergleich|960-einheit-planen|961-technik|962-trainingsdaten|963-plan|964-abschluss|965-karte-bedienung|966-checkin|967-zahlen|968-monitoring|969-planer-reiter|970-analyse|971-karte-skitour-text|972-effizienz|973-wissen-links|974-karte-zaehlung)-2026-12-1[01234]"/);
});
