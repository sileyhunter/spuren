// V9.99.4 Rennen (rennen-1.0): vergangene Rennen aus den Aktivitäten, Serien im Vergleich. Alle Werte erfunden.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const RN = require("../js/rennen.js");

const lauf = { id: "a1", sport: "lauf", typ: "Laufen", name: "Laufen 21 km", date: "2026-10-11", start: "09:10", km: 21.1, hm: 70, dur: 5200, el: 5210, hr: 190, t0: 1000000, zones: [0, 0, 0, 4, 96],
  dr: { x1: 14.6, x2: 14.4, h1: 188, h2: 194, unit: "km/h" }, sp: [0, 1, 2, 3, 4].map((i) => ({ von: i * 300, bis: i * 300 + 300, pace: 245 + i, hr: 180 + 3 * i })) };
const swim = { id: "s1", sport: "schwimm", typ: "Freiwasser", name: "Freiwasser", date: "2026-05-31", km: 1.9, dur: 2400, el: 2400, hr: 150, t0: 2000000 };
const rad = { id: "r1", sport: "rad", typ: "Rennrad", name: "Rennrad", date: "2026-05-31", km: 90, hm: 800, dur: 9000, el: 9000, hr: 160, watt: 250, np: 255, t0: 2000000 + 2400 + 480 };
const run = { id: "l2", sport: "lauf", typ: "Laufen", name: "Laufen", date: "2026-05-31", km: 21, hm: 100, dur: 6000, el: 6000, hr: 175, t0: 2000000 + 2400 + 480 + 9000 + 360 };
const PROFIL = { name: "Profil", gueltig_ab: "2026-12-09", skalen: [
  { disziplin: "lauf", metrik: "pace", unit: "s/km", zonen: [{ z: "Z1", von: null, bis: 330 }, { z: "Z2", von: 330, bis: 280 }, { z: "Z3", von: 280, bis: 252 }, { z: "Z4", von: 252, bis: 234 }, { z: "Z5", von: 234, bis: null }] },
  { disziplin: "lauf", metrik: "puls", unit: "bpm", zonen: [{ z: "Z1", von: null, bis: 145 }, { z: "Z2", von: 145, bis: 165 }, { z: "Z3", von: 165, bis: 180 }, { z: "Z4", von: 180, bis: 195 }, { z: "Z5", von: 195, bis: null }] }] };

test("Prüfung: Kennung, Name, Datum, Sportart, Serie, 1–5 Aktivitäten", () => {
  const ok = { id: "hm-2026", name: "Halbmarathon", datum: "2026-10-11", sport: "lauf", aktivitaeten: ["a1"] };
  assert.equal(RN.pruefen(ok), null);
  assert.match(RN.pruefen({ ...ok, id: "Hm 2026" }), /Kennung/);
  assert.match(RN.pruefen({ ...ok, name: " " }), /Name/);
  assert.match(RN.pruefen({ ...ok, datum: "11.10.2026" }), /Datum/);
  assert.match(RN.pruefen({ ...ok, sport: "mtb" }), /Sportart/);
  assert.match(RN.pruefen({ ...ok, serie: "Bike Marathon" }), /Serie/);
  assert.match(RN.pruefen({ ...ok, aktivitaeten: [] }), /Aktivit/);
  assert.match(RN.pruefen({ ...ok, aktivitaeten: ["1", "2", "3", "4", "5", "6"] }), /Aktivit/);
  assert.match(RN.pruefen(null), /kein Eintrag/);
});

test("Zeitformat und Tempo", () => {
  assert.equal(RN.hms(5233), "1:27:13");
  assert.equal(RN.hms(595), "9:55");
  assert.equal(RN.hms(null), "–");
  assert.equal(RN.pace(247.2), "4:07");
  assert.equal(RN.pace(0), "–");
});

test("Lauf: Zeit = Gesamtzeit (el), Tempo aus Bewegungszeit, Hälften, Zonenanteile", () => {
  const t = RN.teil(lauf);
  assert.equal(t.zeit_s, 5210); assert.equal(t.bewegt_s, 5200);
  assert.equal(t.pace_s, Math.round((5200 / 21.1) * 10) / 10);
  assert.deepEqual(t.zonen_pct, [0, 0, 0, 4, 96]);
  assert.equal(t.haelften.h2, 194);
  assert.equal(t.splits.length, 5);
});

test("Einordnung gegen das aktive Profil: Tempo und Puls gegen LT1 und LT2, Zone", () => {
  const o = RN.einordnung(RN.teil(lauf), PROFIL);
  assert.equal(o.tempo.lt2_s, 252); assert.equal(o.tempo.lt1_s, 280);
  assert.equal(o.tempo.zone, "Z4");
  assert.ok(o.tempo.gegen_lt2_s < 0, "schneller als LT2");
  assert.equal(o.puls.zone, "Z4"); assert.equal(o.puls.gegen_lt2, 190 - 180);
  assert.equal(RN.einordnung(RN.teil(rad), PROFIL), null, "nur Laufen");
  assert.equal(RN.einordnung(RN.teil(lauf), null), null);
});

test("Triathlon: Gesamtzeit von Start bis Ende, Übergänge, drei Teile", () => {
  const r = RN.rennen({ id: "tri", name: "70.3", datum: "2026-05-31", sport: "triathlon", aktivitaeten: ["s1", "r1", "l2"] }, [swim, rad, run], PROFIL);
  assert.equal(r.teile.length, 3);
  assert.equal(r.gesamt_s, 2400 + 480 + 9000 + 360 + 6000);
  assert.deepEqual(r.uebergaenge_s, [480, 360]);
  assert.equal(r.km, 1.9 + 90 + 21);
  assert.ok(r.einordnung && r.einordnung.tempo, "Lauf-Teil wird eingeordnet");
  assert.ok(r.hinweise.some((h) => /offizielle Zeit/.test(h)));
});

test("Fehlende Aktivität: Hinweis statt Absturz", () => {
  const r = RN.rennen({ id: "x", name: "X", datum: "2026-01-01", sport: "lauf", aktivitaeten: ["nope"] }, [lauf], PROFIL);
  assert.equal(r.teile.length, 0); assert.equal(r.gesamt_s, null);
  assert.ok(r.hinweise.some((h) => /nicht in den Daten/.test(h)));
});

test("Liste: neueste zuerst, ungültige und doppelte Einträge mit Grund übersprungen", () => {
  const D = { activities: [lauf, rad], rennen_ergebnisse: [
    { id: "a", name: "A", datum: "2025-01-01", sport: "lauf", aktivitaeten: ["a1"] },
    { id: "b", name: "B", datum: "2026-01-01", sport: "rad", aktivitaeten: ["r1"] },
    { id: "b", name: "B2", datum: "2026-02-01", sport: "rad", aktivitaeten: ["r1"] },
    { id: "Falsch", name: "C", datum: "2026-02-01", sport: "rad", aktivitaeten: ["r1"] }] };
  const L = RN.alle(D, null);
  assert.deepEqual(L.rennen.map((r) => r.id), ["b", "a"]);
  assert.equal(L.uebersprungen.length, 2);
  assert.equal(RN.alle({}, null).rennen.length, 0);
});

test("Serien: nur ab zwei Rennen, aufsteigend, Unterschied zum Vorjahr, Strecken verschieden erkannt", () => {
  const a = { id: "m1", sport: "rad", date: "2024-08-31", km: 140, hm: 3800, dur: 29000, el: 29540, hr: 173, watt: 240, np: 228, t0: 1 };
  const b = { id: "m2", sport: "rad", date: "2025-08-30", km: 106, hm: 1400, dur: 22600, el: 23584, hr: 172, watt: 253, np: 245, t0: 2 };
  const D = { activities: [a, b, rad], rennen_ergebnisse: [
    { id: "bm-2025", name: "BM 2025", datum: "2025-08-30", sport: "rad", serie: "bm", serie_name: "Bike-Marathon", aktivitaeten: ["m2"] },
    { id: "bm-2024", name: "BM 2024", datum: "2024-08-31", sport: "rad", serie: "bm", serie_name: "Bike-Marathon", aktivitaeten: ["m1"] },
    { id: "einzeln", name: "E", datum: "2026-01-01", sport: "rad", serie: "einzeln", aktivitaeten: ["r1"] }] };
  const S = RN.serien(RN.alle(D, null).rennen);
  assert.equal(S.length, 1);
  assert.deepEqual(S[0].zeilen.map((z) => z.jahr), [2024, 2025]);
  assert.equal(S[0].zeilen[0].diff, null);
  assert.equal(S[0].zeilen[1].diff.np, 17); assert.equal(S[0].zeilen[1].diff.hr, -1);
  assert.equal(S[0].strecken_verschieden, true);
  assert.equal(S[0].name, "Bike-Marathon");
});

test("Oberfläche: eigene Ansicht in Analyse, Skripte in index.html und sw.js, Demo mit Demo-Rennen", () => {
  const I = R("index.html"), W = R("sw.js"), V = R("js/v7-ui.js"), UIJS = R("js/rennen-ui.js");
  assert.match(I, /id="view-rennen"/); assert.match(I, /id="rn-box"/);
  assert.match(I, /"reaktionen", "rennen",\n/); assert.match(I, /rennen: \["analyse", "Rennen"\]/);
  assert.match(I, /<script src="js\/rennen\.js"><\/script>\n(<script src="js\/rennen-verlauf\.js"><\/script>\n)?<script src="js\/rennen-ui\.js"><\/script>/);
  assert.match(I, /RNUI\.gezeigt\(name\)/);
  assert.match(W, /"js\/rennen\.js", ("js\/rennen-verlauf\.js", )?"js\/rennen-ui\.js"/);
  assert.match(V, /\["rennen", "flagge", "Rennen"/);
  assert.match(I, /rennen_ergebnisse = \[\]/); assert.match(R("demo.html"), /Demo-Halbmarathon/);
  assert.match(UIJS, /window\.RNUI/); assert.match(UIJS, /Gegen das aktive Zonenprofil/);
  assert.ok(!/(^|[^&])#[0-9a-fA-F]{3,8}\b/.test(UIJS.replace(/&#39;/g, "")), "keine festen Farben in der Oberfläche");
});

test("CSS ohne feste Farben, Cache nachgeführt", () => {
  const c = R("css/v6.css"), a = c.slice(c.indexOf("V9.99.4 rennen-1.0"));
  assert.ok(a.length > 200 && !/#[0-9a-fA-F]{3,8}\b/.test(a.replace(/\/\*[\s\S]*?\*\//g, "")), "keine festen Farben");
  assert.match(R("sw.js"), /notebook-v99(?:94-rennen|95-checkin-uebersicht|96-rennen-erfassen|97-status-verlauf|98-trainingsdaten|99-rennen-verlauf|910-vergleich-enduco|911-rennen-ueberlagerung|912-status-aendern|913-krank-optik|914-planliste|915-rennen-offiziell|917-wochenart-lager|918-coach-fragt|919-ergebnis-liste|920-kopf-klein|921-urlaub|922-einstellungen|923-profil-kopf|924-plan-ort|925-krank-rueckkehr|926-krank-hinweis|927-coach-ueberschuss|928-krank-zyklus|929-coach-genau|930-coach-bild|931-intensitaet|932-ergebnis-bild|933-laktat|934-zyklus-mind|935-umbruch|936-erholung|937-phasenblatt|938-entwicklung|939-planunter|940-umfang|941-heute-enduco|942-reaktionen-ausdauer|943-analyse-grafik|944-profil-liste|945-profil-blaetter|946-rennen-schritte|947-optionen-heute|948-historie|949-rennen-schwimmen|950-laktat-karte|951-bestleistungen|952-schrift-enduco|953-koerper|954-tagebuch|955-karte-einfach|956-plan-qualitaet|957-status-blatt|958-kalender-karten|959-planvergleich|960-einheit-planen|961-technik|962-trainingsdaten|963-plan|964-abschluss|965-karte-bedienung|966-checkin|967-zahlen|968-monitoring|969-planer-reiter|970-analyse|971-karte-skitour-text|972-effizienz|973-wissen-links|974-karte-zaehlung)-2026-12-(?:09|1[01234])/);
});
