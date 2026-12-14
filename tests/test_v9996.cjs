// V9.99.6 Rennen erfassen (rennen-erfassen-1.0): eintragen, ändern, löschen auf der Seite; Weg über Eingang und Merge. Alle Werte erfunden.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const RN = require("../js/rennen.js");
const EG = require("../js/eingang.js");

const acts = [
  { id: "l1", sport: "lauf", name: "Lauf am Morgen", date: "2026-10-11", start: "09:10", t0: 1000, km: 21.1, dur: 5200, el: 5210 },
  { id: "l2", sport: "lauf", name: "Auslaufen", date: "2026-10-11", start: "11:30", t0: 9000, km: 3, dur: 900, el: 900 },
  { id: "s1", sport: "schwimm", name: "Schwimmen", date: "2026-05-31", start: "08:00", t0: 100, km: 1.9, dur: 2400, el: 2400 },
  { id: "r1", sport: "rad", name: "Rad", date: "2026-05-31", start: "09:00", t0: 3000, km: 90, dur: 9000, el: 9000 },
  { id: "l3", sport: "lauf", name: "Lauf", date: "2026-05-31", start: "12:00", t0: 13000, km: 21, dur: 6000, el: 6000 },
  { id: 77, sport: "rad", name: "Mountainbike", date: "2025-08-30", start: "07:00", t0: 5, km: 106, dur: 22000, el: 23000 },
];

test("Kennung: Umlaute, Sonderzeichen, Länge; bei Gleichheit wird durchgezählt", () => {
  assert.equal(RN.slug("Zürich Marathon 2026!"), "zuerich-marathon-2026");
  assert.equal(RN.slug("  --Bike/Marathon--  "), "bike-marathon");
  assert.equal(RN.slug("x".repeat(100), 40).length, 40);
  assert.equal(RN.neueId("Halbmarathon", "2026-10-11", []), "halbmarathon-20261011");
  assert.equal(RN.neueId("Halbmarathon", "2026-10-11", ["halbmarathon-20261011", "halbmarathon-20261011-2"]), "halbmarathon-20261011-3");
  assert.ok(/^[a-z0-9-]{1,60}$/.test(RN.neueId("ÄÖÜ ???", "2026-10-11", [])));
  assert.ok(RN.neueId("n".repeat(200), "2026-10-11", []).length <= 60);
});

test("Kandidaten: nur der Tag und die Sportart, nach Start sortiert; Triathlon alle drei Sportarten", () => {
  assert.deepEqual(RN.kandidaten(acts, "2026-10-11", "lauf").map((k) => k.id), ["l1", "l2"]);
  assert.deepEqual(RN.kandidaten(acts, "2026-10-11", "rad"), []);
  assert.deepEqual(RN.kandidaten(acts, "2026-05-31", "triathlon").map((k) => k.id), ["s1", "r1", "l3"]);
  assert.deepEqual(RN.kandidaten(acts, "2026-05-31", "lauf").map((k) => k.id), ["l3"]);
  assert.deepEqual(RN.kandidaten(acts, "2025-08-30", "rad").map((k) => k.id), ["77"], "Kennungen werden zu Text");
  assert.deepEqual(RN.kandidaten(acts, "2026-10-11", "ski"), []);
  assert.deepEqual(RN.kandidaten(null, "2026-10-11", "lauf"), []);
});

test("Formular → Eintrag: Pflichtfelder, Aktivitäten müssen es geben, Reihe aus dem Namen", () => {
  const f = { name: "  Halbmarathon Tessin ", datum: "2026-10-11", sport: "lauf", aktivitaeten: ["l1"] };
  const a = RN.aus(f, acts, []);
  assert.equal(a.fehler, undefined);
  assert.deepEqual(a.eintrag, { id: "halbmarathon-tessin-20261011", name: "Halbmarathon Tessin", datum: "2026-10-11", sport: "lauf", aktivitaeten: ["l1"] });
  assert.match(RN.aus({ ...f, name: " " }, acts, []).fehler, /Name/);
  assert.match(RN.aus({ ...f, datum: "11.10.2026" }, acts, []).fehler, /Datum/);
  assert.match(RN.aus({ ...f, sport: "" }, acts, []).fehler, /Sportart/);
  assert.match(RN.aus({ ...f, aktivitaeten: [] }, acts, []).fehler, /Aktivit/);
  assert.match(RN.aus({ ...f, aktivitaeten: ["l1", "l2", "s1", "r1", "l3", "77"] }, acts, []).fehler, /fünf/);
  assert.match(RN.aus({ ...f, aktivitaeten: ["gibt-es-nicht"] }, acts, []).fehler, /nicht mehr/);
  const s = RN.aus({ ...f, serie_name: "Bike-Marathon Ende August", notiz: " nass " }, acts, []).eintrag;
  assert.equal(s.serie, "bike-marathon-ende-august"); assert.equal(s.serie_name, "Bike-Marathon Ende August"); assert.equal(s.notiz, "nass");
  const e = RN.aus({ ...f, id: "alt-1", serie: "demo-reihe", serie_name: "Demo-Reihe" }, acts, ["alt-1"]).eintrag;
  assert.equal(e.id, "alt-1", "beim Ändern bleibt die Kennung"); assert.equal(e.serie, "demo-reihe");
  assert.match(RN.aus({ ...f, serie_name: "???" }, acts, []).fehler, /Reihe/);
  assert.equal(RN.pruefen(a.eintrag), null, "was die Seite macht, besteht die Prüfung");
  assert.equal(RN.aus({ ...f, aktivitaeten: [77], datum: "2025-08-30", sport: "rad" }, acts, []).eintrag.aktivitaeten[0], "77");
});

test("Liste mit Eingaben des Geräts: lokale Fassung ersetzt, entfernte fallen weg, Daten bleiben unberührt", () => {
  const daten = [{ id: "a", name: "A" }, { id: "b", name: "B" }];
  const daten0 = JSON.stringify(daten);
  const z = RN.zusammen(daten, [{ id: "b", name: "B neu" }, { id: "c", name: "C" }], ["a"]);
  assert.deepEqual(z.map((r) => r.id), ["b", "c"]);
  assert.equal(z[0].name, "B neu"); assert.equal(z[0]._lokal, true); assert.equal(z[1]._lokal, true);
  assert.equal(JSON.stringify(daten), daten0);
  assert.deepEqual(RN.zusammen(undefined, undefined, undefined), []);
});

test("Eingang: Rennen und Entfernungen gehen mit, gleicher Stand wird nicht doppelt gesendet", () => {
  const data = { rennen: [{ id: "r-1", name: "R", _lokal: true }], rennen_entfernt: ["r-2"] };
  const o = EG.offen(data, {});
  assert.deepEqual(o.normal.daten.rennen, [{ id: "r-1", name: "R" }], "lokale Kennzeichen bleiben zu Hause");
  assert.deepEqual(o.normal.daten.rennen_entfernt, ["r-2"]);
  const gesendet = { ...o.normal.keys };
  assert.equal(EG.offen(data, gesendet).n, 0);
  assert.equal(EG.offen({ ...data, rennen: [{ id: "r-1", name: "R geändert" }] }, gesendet).n, 1);
  assert.deepEqual(Object.keys(EG.aufraeumen({ rennen: [], rennen_entfernt: [] }, gesendet)), [], "aufgeräumt, wenn nichts mehr offen ist");
});

test("Eingaben → Merge: Schlüssel rennen_add und rennen_entfernt; spätere Fassung gewinnt, Löschen und Neuanlegen heben sich auf", async () => {
  const L = await import("../tools/eingaben_lib.mjs");
  const m = L.fuerMerge({ rennen: [{ id: "r-1", name: "R", _lokal: true }], rennen_entfernt: ["r-2"] }, { quelle: "test" });
  assert.deepEqual(m.rennen_add, [{ id: "r-1", name: "R" }]); assert.deepEqual(m.rennen_entfernt, ["r-2"]);
  const z = L.zusammen([{ rennen: [{ id: "r-1", name: "alt" }] }, { rennen: [{ id: "r-1", name: "neu" }] }]);
  assert.equal(z.rennen.length, 1); assert.equal(z.rennen[0].name, "neu");
  const w = L.zusammen([{ rennen: [{ id: "r-1", name: "x" }] }, { rennen_entfernt: ["r-1"] }]);
  assert.deepEqual(w.rennen, []); assert.deepEqual(w.rennen_entfernt, ["r-1"]);
  const v = L.zusammen([{ rennen_entfernt: ["r-1"] }, { rennen: [{ id: "r-1", name: "wieder da" }] }]);
  assert.equal(v.rennen[0].name, "wieder da"); assert.deepEqual(v.rennen_entfernt, []);
});

test("Gerätespeicher und Oberfläche: Listen, Aufräumen, Zusammenzählen, Bedienung", () => {
  const ui = R("js/v5-ui.js"), rn = R("js/rennen-ui.js");
  assert.match(ui, /rennen: \[\], rennen_entfernt: \[\]/);
  assert.match(ui, /\["rennen", "rennen_ergebnisse", \(e\) => e\.id\]/, "übernommene Rennen fallen lokal weg");
  assert.match(ui, /rennen_entfernt = \(this\.data\.rennen_entfernt \|\| \[\]\)\.filter/);
  assert.ok((ui.match(/"rennen_entfernt"/g) || []).length >= 2, "gezählt und beim Importieren übernommen");
  assert.match(rn, /data-rn-neu/); assert.match(rn, /data-rn-aendern/); assert.match(rn, /data-rn-frage/); assert.match(rn, /data-rn-loeschen/);
  assert.match(rn, /Wirklich löschen/, "Löschen fragt nach, ohne Browser-Dialog");
  assert.ok(!/\b(confirm|alert|prompt)\s*\(/.test(rn), "keine blockierenden Dialoge");
  assert.match(rn, /rennen_entfernt/, "löschen merkt die Entfernung für das Update");
  assert.match(R("sw.js"), /const CACHE = "notebook-v99(?:96-rennen-erfassen|97-status-verlauf|98-trainingsdaten|99-rennen-verlauf|910-vergleich-enduco|911-rennen-ueberlagerung|912-status-aendern|913-krank-optik|914-planliste|915-rennen-offiziell|917-wochenart-lager|918-coach-fragt|919-ergebnis-liste|920-kopf-klein|921-urlaub|922-einstellungen|923-profil-kopf|924-plan-ort|925-krank-rueckkehr|926-krank-hinweis|927-coach-ueberschuss|928-krank-zyklus|929-coach-genau|930-coach-bild|931-intensitaet|932-ergebnis-bild|933-laktat|934-zyklus-mind|935-umbruch|936-erholung|937-phasenblatt|938-entwicklung|939-planunter|940-umfang|941-heute-enduco|942-reaktionen-ausdauer|943-analyse-grafik|944-profil-liste|945-profil-blaetter|946-rennen-schritte|947-optionen-heute|948-historie|949-rennen-schwimmen|950-laktat-karte|951-bestleistungen|952-schrift-enduco|953-koerper|954-tagebuch|955-karte-einfach|956-plan-qualitaet|957-status-blatt|958-kalender-karten|959-planvergleich|960-einheit-planen|961-technik|962-trainingsdaten|963-plan|964-abschluss|965-karte-bedienung|966-checkin|967-zahlen|968-monitoring|969-planer-reiter|970-analyse|971-karte-skitour-text|972-effizienz|973-wissen-links|974-karte-zaehlung)-2026-12-(?:09|1[01234])"/);
  const c = R("css/v6.css"), a = c.slice(c.indexOf("V9.99.6 rennen-erfassen-1.0"));
  assert.ok(a.length > 200 && !/#[0-9a-fA-F]{3,8}\b/.test(a.replace(/\/\*[\s\S]*?\*\//g, "")), "nur Variablen, keine festen Farben");
  assert.equal(RN.VERSION, "rennen-1.0");
});
