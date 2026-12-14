// V9.99.1 Status (status-1.0): Aktiv · Krank · Verletzt · Trainingspause (Profil → Chip), Silas 9.12.2026 «Status wie enduco». Alle Werte erfunden.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const V66 = require("../js/v66.js");
const V75 = require("../js/v75.js");

test("pe-status: Prüfung (Art, Datum nur ausser bei Aktiv)", () => {
  assert.deepEqual(V75.STATUS, ["aktiv", "krank", "verletzt", "pause"]);
  assert.equal(V75.pruefen({ id: "pe-status", art: "aktiv" }), null);
  assert.equal(V75.pruefen({ id: "pe-status", art: "krank", ab: "2026-12-09" }), null);
  assert.equal(V75.pruefen({ id: "pe-status", art: "pause", ab: "2026-12-09" }), null);
  assert.ok(V75.pruefen({ id: "pe-status", art: "krank" }), "ohne Datum");
  assert.ok(V75.pruefen({ id: "pe-status", art: "krank", ab: "2026-13-40" }), "kein Datum");
  assert.ok(V75.pruefen({ id: "pe-status", art: "gesund", ab: "2026-12-09" }), "unbekannte Art");
});

test("Einstellungen: Status gilt, Aktiv hebt ihn wieder auf; die neuere Fassung gewinnt", () => {
  assert.equal(V75.standard().status, null);
  const k = { id: "pe-status", art: "krank", ab: "2026-12-09", geaendert: "2026-12-09T10:00:00Z" };
  assert.deepEqual(V75.einstellungen([k], []).status, { art: "krank", ab: "2026-12-09" });
  const a = { id: "pe-status", art: "aktiv", geaendert: "2026-12-12T10:00:00Z" };
  assert.equal(V75.einstellungen([k, a], []).status, null);
  assert.deepEqual(V75.einstellungen([a], [k], { startBis: "2026-12-14", montag: "2026-12-14" }).status, null, "Fassung des Geräts ist älter als die der Daten");
});

test("V66.mitStatus: ab dem Tag kein Training, davor unverändert; Aktiv ändert nichts", () => {
  const basis = V66.verfuegbarkeit([{ id: "vf-wt-3", art: "wochentag", wt: 3, min: 90, sport: null }]);
  const f = V66.mitStatus(basis, { art: "krank", ab: "2026-12-09" });
  assert.deepEqual(f("2026-12-02"), { min: 90, sport: null, quelle: "wochentag", id: "vf-wt-3" }, "davor wie bisher");
  const v = f("2026-12-09");
  assert.equal(v.min, 0); assert.deepEqual(v.sport, []); assert.equal(v.status, "krank");
  assert.equal(f("2027-03-01").min, 0, "ohne Ende, bis wieder Aktiv");
  assert.equal(V66.vfText(v), "kein Training");
  assert.ok(f.statusTag("2026-12-09") && !f.statusTag("2026-12-08"));
  assert.equal(V66.mitStatus(basis, { art: "aktiv" }), basis);
  assert.equal(V66.mitStatus(basis, null), basis);
  // ein von Hand gesetzter Tag geht nicht vor
  const hand = V66.verfuegbarkeit([{ id: "vf-2026-12-10", art: "tag", date: "2026-12-10", min: 120, sport: null }]);
  assert.equal(V66.mitStatus(hand, { art: "verletzt", ab: "2026-12-09" })("2026-12-10").min, 0);
});

test("Python-Prüfung wie JS (merge_daily.planeinstellung_pruefen)", () => {
  const py = R("tools/merge_daily.py"), i = py.indexOf('if i == "pe-status"');
  assert.ok(i > 0);
  const t = py.slice(i, py.indexOf('if i == "pe-verpflegung"'));
  for (const w of ['"aktiv", "krank", "verletzt", "pause"', 'e.get("art") != "aktiv"', "_pe_datum(e.get(\"ab\"))"]) assert.ok(t.includes(w), w);
});

test("Planer: Status in der Verfügbarkeit der Wochen, keine Frage «Woche geht nicht auf», Wochen rechnen neu", () => {
  const K = R("js/v64-ui.js"), U = R("js/v66-ui.js");
  assert.match(K, /E75\.status && window\.V66 && window\.V66\.mitStatus \? window\.V66\.mitStatus\(verfL, E75\.status\) : verfL/);
  assert.match(U, /K\.verf\.statusTag && K\.w\.tage\.some\(\(t\) => K\.verf\.statusTag\(t\.date\)\)\) return null;/);
  assert.match(U, /fehlt: V && V\.fehlt && !statusWoche\(mo\) \? V\.fehlt : null/);
  assert.match(U, /M\.statusNeu = async function/);
  assert.match(U, /art: "festhalten"[\s\S]{0,700}await planen\(m, \{ still: true, ohneFolge: true, grund: "status" \}\)/);
});

test("Oberfläche: Chip im Profil, Blatt Status speichert sofort und rechnet neu", () => {
  const P = R("js/v59.js"), S = R("js/v75-ui.js");
  assert.match(P, /data-pf-status/);
  assert.match(P, /window\.V75UI\.status\(\(\) => V\.profilSeite\(\)\)/);
  assert.match(S, /M\.status = function \(zur(, zurueck)?\)/);   // V9.99.13: zweiter Parameter «zurueck»
  assert.match(S, /sichern\("pe-status", felder, true\)/);
  assert.match(S, /U66\(\)\.statusNeu\(\)/);
  assert.match(S, /ab: jetzt\.art !== "aktiv" && jetzt\.ab \? jetzt\.ab : heute\(\)/);
  for (const t of ["Kein Training, solange du krank bist", "Geplante Pause"]) assert.ok(S.includes(t), t);
});

test("CSS ohne feste Farben, Cache nachgeführt", () => {
  const c = R("css/v6.css"), a = c.slice(c.indexOf("V9.99.1 status-1.0"));
  assert.ok(a.length > 50);
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(a.replace(/\/\*[\s\S]*?\*\//g, "")), "keine festen Farben");
  assert.match(R("sw.js"), /notebook-v99(?:91-status|92-checkin|93-regler|94-rennen|95-checkin-uebersicht|96-rennen-erfassen|97-status-verlauf|98-trainingsdaten|99-rennen-verlauf|910-vergleich-enduco|911-rennen-ueberlagerung|912-status-aendern|913-krank-optik|914-planliste|915-rennen-offiziell|917-wochenart-lager|918-coach-fragt|919-ergebnis-liste|920-kopf-klein|921-urlaub|922-einstellungen|923-profil-kopf|924-plan-ort|925-krank-rueckkehr|926-krank-hinweis|927-coach-ueberschuss|928-krank-zyklus|929-coach-genau|930-coach-bild|931-intensitaet|932-ergebnis-bild|933-laktat|934-zyklus-mind|935-umbruch|936-erholung|937-phasenblatt|938-entwicklung|939-planunter|940-umfang|941-heute-enduco|942-reaktionen-ausdauer|943-analyse-grafik|944-profil-liste|945-profil-blaetter|946-rennen-schritte|947-optionen-heute|948-historie|949-rennen-schwimmen|950-laktat-karte|951-bestleistungen|952-schrift-enduco|953-koerper|954-tagebuch|955-karte-einfach|956-plan-qualitaet|957-status-blatt|958-kalender-karten|959-planvergleich|960-einheit-planen|961-technik|962-trainingsdaten|963-plan|964-abschluss|965-karte-bedienung|966-checkin|967-zahlen|968-monitoring|969-planer-reiter|970-analyse|971-karte-skitour-text|972-effizienz|973-wissen-links|974-karte-zaehlung)-2026-12-(?:09|1[01234])/);
});
