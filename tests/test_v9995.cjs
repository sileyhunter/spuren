// V9.99.5 Check-in-Übersicht (checkin-uebersicht-1.0), Silas 9.12.2026: «du kannst fortfahren» – Kachel öffnet Übersicht mit Summe, Verlauf, n/7 und Normal/Erhöht je Wert. Alle Werte erfunden.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const L = require("../js/v59-logik.js");
const eintrag = (date, w, skala) => Object.assign(skala === 5 ? { date, v: "befinden-1.1" } : { date, skala: 7, v: "befinden-2.1" }, w);   // 5er-Skala = alter Eintrag ohne «skala 7» und ohne Version 2.x
const WERTE = (a, b, c, d, e) => ({ schlaf: a, muede: b, muskel: c, stress: d, motivation: e });

test("Summe: fünf Werte auf der 7er-Skala, Normal bis Durchschnitt unter 4,5, Erhöht ab 4,5", () => {
  const s = L.checkinSumme(eintrag("2026-12-09", WERTE(3, 4, 3, 3, 2)));
  assert.deepEqual([s.summe, s.n, s.max, s.klasse], [15, 5, 35, "normal"]);
  const e = L.checkinSumme(eintrag("2026-12-09", WERTE(5, 5, 5, 4, 4)));
  assert.deepEqual([e.summe, e.klasse], [23, "erhoeht"]);
  assert.equal(L.checkinSumme(eintrag("2026-12-09", WERTE(4, 4, 4, 4, 4))).klasse, "normal", "alles durchschnittlich ist normal");
  assert.equal(L.checkinSumme(eintrag("2026-12-09", WERTE(5, 5, 4, 4, 4))).klasse, "normal", "Durchschnitt 4,4 bleibt normal");
});

test("Summe ohne Motivation (befinden-2.0): vier Werte, Höchstwert 28; fehlende Pflichtfrage → null; alte 5er-Skala wird nicht umgedeutet", () => {
  const s = L.checkinSumme(eintrag("2026-11-20", { schlaf: 3, muede: 3, muskel: 3, stress: 3 }));
  assert.deepEqual([s.summe, s.n, s.max, s.klasse], [12, 4, 28, "normal"]);
  assert.equal(L.checkinSumme(eintrag("2026-11-20", { schlaf: 3, muede: 3, muskel: 3 })), null);
  assert.equal(L.checkinSumme(eintrag("2026-11-20", WERTE(3, 3, 3, 3, 3), 5)), null);
  assert.equal(L.checkinSumme({ date: "2026-11-01", muede: 3, muskel: 2, stress: 2 }), null, "befinden-1.1 ohne skala");
  assert.equal(L.checkinSumme(null), null);
});

test("Wert je Frage: Normal bis 4, Erhöht ab 5 (Beispiel in enduco: 4/7 normal, 5/7 erhöht); ungültig oder fehlend → null", () => {
  assert.equal(L.CI_ERHOEHT, 5);
  assert.deepEqual([1, 4, 5, 7].map((v) => L.checkinKlasse(v)), ["normal", "normal", "erhoeht", "erhoeht"]);
  assert.equal(L.checkinKlasse(null), null);
  const b = eintrag("2026-12-09", WERTE(3, 8, 0, 4.5, 2));
  assert.deepEqual(["schlaf", "muede", "muskel", "stress", "motivation"].map((k) => L.checkinWert(b, k)), [3, null, null, null, 2]);
});

test("Verlauf: 14 Tage bis heute, älteste zuerst; Lücken, Einträge auf der 5er-Skala und Einträge ausserhalb fehlen", () => {
  const bef = [eintrag("2026-12-09", WERTE(4, 4, 4, 4, 4)), eintrag("2026-12-07", WERTE(5, 5, 5, 4, 4)), eintrag("2026-11-25", WERTE(3, 3, 3, 3, 3)), eintrag("2026-12-08", WERTE(3, 3, 3, 3, 3), 5)];
  const T = L.checkinTage(bef, "2026-12-09");
  assert.equal(T.length, 14);
  assert.equal(T[0].date, "2026-11-26");
  assert.equal(T[13].date, "2026-12-09");
  assert.deepEqual(T.map((t) => (t.summe ? 1 : 0)), [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1]);
  assert.deepEqual(T[11].werte, WERTE(5, 5, 5, 4, 4));
  assert.equal(T[12].werte, null);
  assert.equal(L.checkinLetzter(T).date, "2026-12-09");
  assert.equal(L.checkinLetzter(L.checkinTage([], "2026-12-09")), null);
  assert.equal(L.checkinTage(bef, "2026-12-09", 3).length, 3);
});

test("Bänder im Verlauf: stark erhöht ab 6,5, erhöht ab 4,5, normal ab 2,5, darunter sehr gut – Grenze erhöht passt zu «ab 5 von 7»", () => {
  assert.deepEqual([7, 6.5, 6.4, 5, 4.5, 4.4, 4, 2.5, 2.4, 1].map((m) => L.checkinBand(m)), [0, 0, 1, 1, 1, 2, 2, 2, 3, 3]);
  for (let v = 1; v <= 7; v++) assert.equal(L.checkinBand(v) <= 1, L.checkinKlasse(v) === "erhoeht", "Band und Wort stimmen bei " + v);
});

test("Oberfläche: Blatt Übersicht und Blatt je Wert, Kachel und Optionen öffnen die Übersicht, Bearbeiten/Check-in unten", () => {
  const P = R("js/v59.js"), a = P.slice(P.indexOf("V.checkinUebersicht = function"), P.indexOf("function bindRegler"));
  assert.ok(a.includes('oeffne("checkin-ueb"') && a.includes('oeffne("checkin-wert"'));
  assert.match(a, /\$\{b \? "Bearbeiten" : "Check-in"\}/);
  assert.match(a, /bt\.onclick = \(\) => V\.checkinBlatt\(\)/);
  assert.match(a, /x\.onclick = \(\) => V\.checkinWert\(x\.dataset\.ciw\)/);
  assert.match(a, /zu\.onclick = \(\) => V\.checkinUebersicht\(\)/);
  assert.ok(a.includes("Individuelle Werte") && a.includes("Über ${esc(f.label)}"));
  assert.ok(a.includes("keine Daten") && a.includes("Keine Daten"));
  assert.ok(a.includes("Kein medizinisches Mass"), "Hinweis: eigene Wörter, kein medizinisches Mass");
  assert.ok(!/enduco/i.test(a.replace(/\/\*[\s\S]*?\*\//g, "")), "keine Texte von enduco im Code");
  const H = R("js/v6-heute.js");
  assert.match(H, /if \(a === "checkin"\) V59\(\)\.checkinUebersicht\(\)/);
  assert.match(H, /if \(a === "checkin"\) \{ V59\(\)\.checkinUebersicht\(\); return; \}/);
  assert.match(H, /const cs = b && L\(\)\.checkinSumme \? L\(\)\.checkinSumme\(b\) : null/);
  assert.match(H, /cs\.klasse === "normal" \? "Normal" : "Erhöht"/);
  assert.match(H, /\$\{cs\.summe\} von \$\{cs\.max\}/);
});

test("Datum «8.12.» statt «8.12.2» (dateCH liefert «8.12.2026»; slice(0, 6) schnitt falsch ab)", () => {
  assert.ok(!/dateCH\([^)]*\)\.slice\(0, 6\)/.test(R("js/v59.js")), "v59.js");
  assert.ok(!/dateCH\([^)]*\)\.slice\(0, 6\)/.test(R("js/v6-heute.js")), "v6-heute.js");
  const kurz = (iso) => `${+String(iso).slice(8, 10)}.${+String(iso).slice(5, 7)}.`;
  assert.deepEqual(["2026-12-08", "2026-12-10", "2026-01-05"].map(kurz), ["8.12.", "10.12.", "5.1."]);
  assert.ok(R("js/v59.js").includes("const kurzDatum = (iso) => `${+String(iso).slice(8, 10)}.${+String(iso).slice(5, 7)}.`;"));
});

test("Demo: acht erfundene Check-ins der letzten Tage auf der 7er-Skala", () => {
  const x = R("js/v5-extra.js");
  assert.match(x, /const DEMO_BEF = \[\[-9,/);
  assert.match(x, /skala: 7, v: "befinden-2\.1", quelle: "checkin"/);
  const m = x.match(/const DEMO_BEF = (\[\[[\s\S]*?\]\]);/);
  const E = eval(m[1]);
  assert.equal(E.length, 8);
  assert.ok(E.every((r) => r.length === 6 && r.slice(1).every((v) => v >= 1 && v <= 7)));
  assert.ok(E.some((r) => L.checkinSumme({ date: "2026-12-01", skala: 7, schlaf: r[1], muede: r[2], muskel: r[3], stress: r[4], motivation: r[5] }).klasse === "erhoeht"), "ein erhöhter Tag zum Zeigen");
});

test("CSS: nur Variablen, kein .sub, helle Ansicht mit feinem Rand; Cache nachgeführt", () => {
  const c = R("css/v6.css"), t = c.slice(c.indexOf("V9.99.5 checkin-uebersicht-1.0"));
  for (const k of [".cu-karte", ".cu-chip.normal", ".cu-chip.erhoeht", ".cu-plot", ".cu-band", ".cu-d.erhoeht", ".cu-ax", ".cu-wk", ".cu-mini", ".cu-ueber"]) assert.ok(t.includes(k), k);
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(t.replace(/\/\*[\s\S]*?\*\//g, "")), "keine festen Farben");
  assert.ok(!/rgba?\(/.test(t), "kein rgba");
  assert.ok(!/\.sub\b/.test(t.replace(/\/\*[\s\S]*?\*\//g, "")), "keine Klasse .sub (Test V9.45.0)");
  assert.match(t, /:root\[data-theme="light"\] \.cu-karte, :root\[data-theme="light"\] \.cu-wk \{ box-shadow: 0 0 0 1px var\(--line\); \}/);
  assert.match(R("sw.js"), /const CACHE = "notebook-v99(?:95-checkin-uebersicht|96-rennen-erfassen|97-status-verlauf|98-trainingsdaten|99-rennen-verlauf|910-vergleich-enduco|911-rennen-ueberlagerung|912-status-aendern|913-krank-optik|914-planliste|915-rennen-offiziell|917-wochenart-lager|918-coach-fragt|919-ergebnis-liste|920-kopf-klein|921-urlaub|922-einstellungen|923-profil-kopf|924-plan-ort|925-krank-rueckkehr|926-krank-hinweis|927-coach-ueberschuss|928-krank-zyklus|929-coach-genau|930-coach-bild|931-intensitaet|932-ergebnis-bild|933-laktat|934-zyklus-mind|935-umbruch|936-erholung|937-phasenblatt|938-entwicklung|939-planunter|940-umfang|941-heute-enduco|942-reaktionen-ausdauer|943-analyse-grafik|944-profil-liste|945-profil-blaetter|946-rennen-schritte|947-optionen-heute|948-historie|949-rennen-schwimmen|950-laktat-karte|951-bestleistungen|952-schrift-enduco|953-koerper|954-tagebuch|955-karte-einfach|956-plan-qualitaet|957-status-blatt|958-kalender-karten|959-planvergleich|960-einheit-planen|961-technik|962-trainingsdaten|963-plan|964-abschluss|965-karte-bedienung|966-checkin|967-zahlen|968-monitoring|969-planer-reiter|970-analyse|971-karte-skitour-text|972-effizienz|973-wissen-links|974-karte-zaehlung)-2026-12-(?:09|1[01234])"/);
});
