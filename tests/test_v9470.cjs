/* V9.47.0 (alltag-1.0): Alltagsbewegung (aktive Kilokalorien, Schritte) als reine Anzeige – ohne Browser, alle Werte erfunden.
 * Geprüft: die Rechnung (nur Tage ohne Einheit, Einordnung gegen die eigenen Tage), dass Last, Fitness, Form und Erholung unverändert bleiben,
 * und die Texte der Karte, der Liste und der kleinen Karte auf «Heute» (Seite in nachgebauter Umgebung ausgeführt). */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const FK = require("../js/formkurve.js");
const V55 = R("js/v55.js");

/* ---------- erfundene Tage: 70 Morgen; jeder zweite Tag eine Einheit; Alltag an allen Tagen bis gestern ---------- */
const LETZTER = "2026-12-04", START = FK.addDays(LETZTER, -69);
const basis = Array.from({ length: 70 }, (_, i) => ({ date: FK.addDays(START, i), hrv: 88 + (i % 5), rhr: 44 + (i % 3), sleepScore: 78 + (i % 6), sleepH: 7 + (i % 4) / 10 }));
const activities = Array.from({ length: 35 }, (_, i) => ({ date: FK.addDays(START, 2 * i), sport: i % 2 ? "lauf" : "rad", dur: 3600, tss: 40 + (i % 5) * 10 }));
/* Alltag: Tage ohne Einheit 100–290 kcal (Schritt 10), Trainingstage mit Einheit deutlich mehr; heute (4.12.) noch ohne Wert */
const mitAlltag = basis.map((d, i) => {
  if (d.date === LETZTER) return Object.assign({}, d);
  const einheit = activities.some((a) => a.date === d.date);
  return Object.assign({}, d, { kcalAktiv: einheit ? 900 + (i % 7) * 50 : 100 + (i % 20) * 10, schritte: 4000 + i * 100 });
});
const tag = (iso) => mitAlltag.find((d) => d.date === iso);
const fmt = (v, d) => Number(v).toFixed(d || 0);

function umgebung(opt) {
  opt = opt || {};
  const els = {};
  const el = (id) => (els[id] = els[id] || { id, innerHTML: "", textContent: "", hidden: true, onclick: null, _btn: { onclick: null },
    querySelectorAll() { return []; }, querySelector() { return this._btn; }, setAttribute() {} });
  const win = { FK, ZEIT: { std: (h) => `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, "0")} h` }, APP: { showTab() {} } };
  const heute = new Date((opt.heute || LETZTER) + "T12:00:00Z");
  const C = { D: { days: opt.days || mitAlltag, activities: opt.acts || activities, updated_lauf: "Nacht-Update" }, today: heute, iso: (d) => d.toISOString().slice(0, 10),
    css: (n) => ({ "--fg": "#eee", "--muted": "#999", "--f-display": "Barlow" }[n] || "#000"), fmt, esc: (s) => String(s),
    dateCH: (iso) => iso.split("-").reverse().join("."), ringSVG: (f, c, big) => `<svg data-c="${c}">${big}</svg>`, chart: () => ({}) };
  const sandbox = { window: win, document: { getElementById: el, documentElement: { getAttribute: () => "dark" } }, console, innerWidth: 390, addEventListener() {}, setTimeout, clearTimeout, location: { hash: "" }, Math, Date };
  vm.createContext(sandbox);
  vm.runInContext(V55, sandbox, { filename: "v55.js" });
  return { V: win.V55, C, els };
}

test("Kennung: alltag-1.0; die Rechnung der Ringe bleibt ringe-1.2", () => {
  assert.equal(FK.VERSIONS.alltag, "alltag-1.0");
  assert.equal(FK.VERSIONS.ringe, "ringe-1.2");
  assert.equal(FK.VERSIONS.pmc, "pmc-2.2");
});

test("Einheit: ab 10 Minuten (oder ohne Dauer mit Last); eine kurze Aufzeichnung zählt nicht", () => {
  assert.equal(FK.istEinheit({ date: "2026-12-01", dur: 3600, tss: 50 }), true);
  assert.equal(FK.istEinheit({ date: "2026-12-01", dur: 599, tss: 3 }), false, "unter 10 Minuten: Alltag");
  assert.equal(FK.istEinheit({ date: "2026-12-01", dur: 600 }), true);
  assert.equal(FK.istEinheit({ date: "2026-12-01", tss: 30 }), true, "ohne Dauer, aber mit Last");
  assert.equal(FK.istEinheit({ date: "2026-12-01" }), false);
  assert.equal(FK.istEinheit(null), false);
});

test("Alltag: nur an Tagen ohne Einheit, nur mit Wert; Trainingstag und Tag ohne Wert liefern keine Anzeige", () => {
  const RUHE = FK.addDays(LETZTER, -2), TRAINING = FK.addDays(LETZTER, -1);      // Einheiten an jedem zweiten Tag ab START: 3.12. mit, 2.12. ohne
  assert.ok(!activities.some((a) => a.date === RUHE) && activities.some((a) => a.date === TRAINING), "Annahme der Testdaten");
  const ruhe = FK.alltagTag(mitAlltag, activities, RUHE);
  assert.equal(ruhe.ohneEinheit, true); assert.equal(ruhe.kcal, tag(RUHE).kcalAktiv); assert.equal(ruhe.schritte, tag(RUHE).schritte);
  const training = FK.alltagTag(mitAlltag, activities, TRAINING);
  assert.equal(training.ohneEinheit, false); assert.equal(FK.alltagText(training, fmt), "", "am Trainingstag kein Alltag-Text");
  assert.equal(FK.alltagTag(mitAlltag, activities, LETZTER), null, "heute: Tag läuft noch, kein Wert");
  assert.equal(FK.alltagTag([{ date: "2026-12-03" }], [], "2026-12-03"), null);
  assert.equal(FK.alltagTag(null, null, "2026-12-03"), null);
});

test("Einordnung: unter dem unteren Viertel «wenig», über dem oberen «viel», dazwischen «üblich»; erst ab 8 Vergleichstagen", () => {
  const ref = Array.from({ length: 21 }, (_, i) => ({ date: FK.addDays("2026-11-01", i), kcalAktiv: 100 + i * 10, schritte: 5000 }));   // 100…300 → 25 %: 150, 75 %: 250, Median 200
  const mit = (kcal) => ref.concat([{ date: "2026-11-30", kcalAktiv: kcal, schritte: 7000 }]);
  assert.equal(FK.alltagTag(mit(120), [], "2026-11-30").stufe, "wenig");
  assert.equal(FK.alltagTag(mit(200), [], "2026-11-30").stufe, "üblich");
  assert.equal(FK.alltagTag(mit(330), [], "2026-11-30").stufe, "viel");
  assert.equal(FK.alltagTag(mit(330), [], "2026-11-30").ueblich, 200);
  assert.equal(FK.alltagTag(mit(330), [], "2026-11-30").n_ref, 21);
  const wenige = ref.slice(0, 7).concat([{ date: "2026-11-30", kcalAktiv: 330, schritte: 7000 }]);
  assert.equal(FK.alltagTag(wenige, [], "2026-11-30").stufe, null, "7 Vergleichstage reichen nicht");
  assert.equal(FK.alltagTag(wenige, [], "2026-11-30").ueblich, null);
});

test("Einordnung: Vergleich nur mit Tagen OHNE Einheit, nur aus den 90 Tagen davor, nie der Tag selbst", () => {
  const ref = Array.from({ length: 10 }, (_, i) => ({ date: FK.addDays("2026-11-01", i), kcalAktiv: 100, schritte: 3000 }));
  const trainiert = Array.from({ length: 10 }, (_, i) => ({ date: FK.addDays("2026-11-11", i), kcalAktiv: 2000, schritte: 15000 }));
  const einheiten = trainiert.map((d) => ({ date: d.date, sport: "rad", dur: 7200, tss: 90 }));
  const alt = [{ date: "2026-06-01", kcalAktiv: 5000, schritte: 1 }];   // älter als 90 Tage: zählt nicht
  const heute = { date: "2026-11-25", kcalAktiv: 100, schritte: 3000 };
  const r = FK.alltagTag(ref.concat(trainiert, alt, [heute]), einheiten, "2026-11-25");
  assert.equal(r.ueblich, 100, "Trainingstage und alte Tage verfälschen den Vergleich nicht"); assert.equal(r.n_ref, 10); assert.equal(r.stufe, "üblich");
});

test("Texte: «Alltag 340 kcal · 9 800 Schritte», kurz nur die Kilokalorien, Einordnung mit üblichem Wert", () => {
  const al = { ohneEinheit: true, kcal: 340, schritte: 9800, stufe: "viel", ueblich: 180 };
  assert.equal(FK.alltagText(al, fmt), "Alltag 340 kcal · 9800 Schritte");
  assert.equal(FK.alltagText(al, fmt, true), "Alltag 340 kcal");
  assert.equal(FK.alltagText({ ohneEinheit: true, kcal: 340, schritte: null }, fmt), "Alltag 340 kcal", "ohne Schritte nur die Kilokalorien");
  assert.equal(FK.alltagStufe(al, fmt), "viel (üblich 180 kcal)");
  assert.equal(FK.alltagStufe({ ohneEinheit: true, kcal: 340, stufe: null }, fmt), "");
  assert.equal(FK.alltagText({ ohneEinheit: false, kcal: 900 }, fmt), ""); assert.equal(FK.alltagText(null, fmt), "");
});

test("Reine Anzeige: Last, Fitness, Belastung, Erholung und Schlaf sind mit und ohne Alltag-Werte gleich (Test mit zwei Werten)", () => {
  const mit = FK.ringeVerlauf(mitAlltag, activities, LETZTER, 28), ohne = FK.ringeVerlauf(basis, activities, LETZTER, 28);
  assert.equal(mit.length, 28);
  const ohneAlltag = (x) => { const y = Object.assign({}, x); delete y.alltag; return y; };
  assert.deepEqual(mit.map(ohneAlltag), ohne.map(ohneAlltag), "alle Felder ausser alltag stimmen überein");
  assert.ok(mit.some((x) => x.alltag) && ohne.every((x) => x.alltag === null), "nur der Alltag-Eintrag unterscheidet sich");
  // Fitness, Ermüdung, Form (FK.pmc) bekommen den Alltag gar nicht zu sehen
  const loads = new Map(); for (const a of activities) loads.set(a.date, (loads.get(a.date) || 0) + a.tss);
  const a = FK.pmc(loads, START, LETZTER), b = FK.pmc(new Map(loads), START, LETZTER);
  assert.deepEqual(a, b);
  for (const f of ["pmc", "erholungNacht", "zaehlt"]) assert.equal(/kcalAktiv|schritte|alltag/i.test(FK[f].toString()), false, `FK.${f} kennt den Alltag nicht`);
});

test("Karte «Erholung, Schlaf, Belastung»: Alltag steht im Text der Belastung, nur am Ruhetag; Last bleibt 0", () => {
  const u = umgebung({ heute: "2026-12-02" }); u.V.ringe(u.C);
  const t = u.els["ringe"].innerHTML;
  assert.match(t, /Ruhetag<br>Alltag \d+ kcal · \d+ Schritte/);
  assert.match(t, /(wenig|üblich|viel) \(üblich \d+ kcal\)/);
  const u2 = umgebung({ heute: "2026-12-03" }); u2.V.ringe(u2.C);
  assert.doesNotMatch(u2.els["ringe"].innerHTML, /Alltag \d+ kcal/, "Trainingstag: kein Alltag");
});

test("Liste der 7 Tage und kleine Karte auf «Heute»: kurze Fassung nur mit Kilokalorien, am Trainingstag nichts", () => {
  const u = umgebung({ heute: "2026-12-02" }); u.V.ringe(u.C);
  const liste = u.els["ringe-tage"].innerHTML;
  assert.match(liste, /Last 0<br>Alltag \d+ kcal</, "Ruhetag in der Liste");
  assert.doesNotMatch(liste, /Alltag \d+ kcal · /, "in der Liste ohne Schritte");
  assert.match(liste, /Last \d+</, "Trainingstage bleiben «Last …»");
  assert.ok(liste.split("<tr data-date").slice(1).some((z) => /Last [1-9]\d*</.test(z) && !/Alltag/.test(z)), "Trainingstag ohne Alltag");
  u.V.ringeHeute(u.C);
  assert.match(u.els["heute-ringe"].innerHTML, /Last 0<br>Alltag \d+ kcal/);
});

test("Ohne Alltag-Werte (Tage vor dem Nachholen, Demo ohne Werte): Seite wie bisher, nichts «Alltag»", () => {
  const u = umgebung({ heute: "2026-12-02", days: basis }); u.V.ringe(u.C); u.V.ringeHeute(u.C);
  for (const id of ["ringe", "ringe-tage", "heute-ringe"]) assert.doesNotMatch(u.els[id].innerHTML, /Alltag/, id);
  assert.match(u.els["ringe"].innerHTML, /Ruhetag/);
});

test("Hinweistext der Karte nennt den Alltag und dass er nicht eingerechnet wird", () => {
  const u = umgebung({ heute: "2026-12-02" }); u.V.ringe(u.C);
  const n = u.els["ringe-note"].textContent;
  assert.match(n, /Alltag \(alltag-1\.0\)/); assert.match(n, /nicht in Belastung, Fitness, Form oder Ampel eingerechnet/);
});

test("Speicher, Demo und Doku: Cache-Name V9.47.0, Demo mit Alltag-Werten", () => {
  assert.match(R("sw.js"), /const CACHE = "notebook-v9(?:4(70-alltag|80-route-speichern|90-stand-balken|91-stundentakt|92-stand-heute)|500-stufen|501-hoehe|510-wetter-reihe|520-tagesform|530-planer-fuss|540-lauf-gang|550-spuren-kacheln|560-wochenurteil|570-ringe-tippen|580-eigene-spuren|590-alltags-puls|591-ro-warnung|600-wetter-wind|610-zone-stufe|620-stufentest|630-text-diaet|640-tests-automatisch|650-planer-ruhig|660-start-schneller|670-lange-strecken|680-teilen-netz|690-lauftest-wende|700-werte-im-graf|710-nachher-in-aktivitaet|720-abstecher-weg|730-testumfeld|740-plan-layout|750-anpassung-leise|760-wiedereinstieg|770-coach-auto|780-wetter-plan|790-zeitformat-enduco|800-roboter|810-woche-start|820-quellen-schrift|830-bib-flaeche|850-einheit-roboter|860-plan-einheit|880-heute-schalter|883-brouter-bremse|884-bremse-watchdog|890-plan-anpassung|891-saison-danach|892-skitour-anschluss|900-trainingslager|901-profilbild|902-rennen|903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-/);
  assert.match(R("index.html"), /d\.kcalAktiv = Math\.max\(30, d\.kcalOut - 2130\)/);
  assert.match(R("demo.html"), /d\.kcalAktiv = Math\.max\(30, d\.kcalOut - 2130\)/);
  assert.match(R("CHANGELOG.md"), /V9\.47\.0/);
  assert.match(R("docs/anleitung/updates.md"), /kcalAktiv/);
});
