// V9.99.0 Analyse: Filter Sportart (analyse-filter-1.0), Etappe 6 der Übernahme aus enduco
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const S = R("js/v7-ui.js");

test("Filter: Alle, Rad, Laufen, Schwimmen; Auswahl nur auf dem Gerät, Demo mit Vorsatz", () => {
  assert.match(S, /"sf\.analyse\.sport"/);
  assert.match(S, /C && C\.IS_DEMO \? "demo\." : ""/);
  assert.match(S, /const FILTER_TXT = \{ "": "Alle", rad: "Rad", lauf: "Laufen", schwimm: "Schwimmen" \}/);
  assert.match(S, /data-v7sp="\$\{k\}" aria-pressed="\$\{k === FS\}"/);
});

test("Filter wirkt auf Trainingsumfang und Intensitätsverteilung, nicht auf Belastung, Laktat und die übrigen Karten", () => {
  assert.match(S, /wochenUmfang\(FS \? \(D\.activities \|\| \[\]\)\.filter\(\(a\) => a && a\.sport === FS\) : D\.activities, t, 8\)/);
  assert.match(S, /intensitaet28\(FS\)/);
  assert.match(S, /function intensitaet28\(nur\)/);
  assert.match(S, /Beim Schwimmen gibt es keine Pulszonen/);
  assert.match(S, /karte\("laktat", "ampel", "Laktat und Schwellen"/);       // Laktat bleibt, unabhängig vom Filter
  assert.match(S, /karte\("monitoring", "status", "Monitoring"/);   // V9.99.36: die Karte «Belastung und Erholung» ist in «Erholung» und «Monitoring» aufgeteilt
  assert.match(S, /karte\("erholung", "herz", "Erholung"/);
});

test("Laktat, Trainingsmodell und Zonen bleiben erreichbar (Analyse und Profil)", () => {
  const P = R("js/v59.js"), a = P.slice(P.indexOf("V.profilSeite = function"), P.indexOf("V.einstellungen = function"));
  for (const t of ["laktat#zc-card", "Trainingsmetriken", "Intensitätszonen"]) assert.ok(a.includes(t), t);
  assert.match(S, /"laktat#?[^"]*"|karte\("laktat"/);
});

test("CSS ohne feste Farben, Cache nachgeführt", () => {
  const c = R("css/v6.css"), a = c.slice(c.indexOf("V9.99.0 analyse-filter-1.0"));
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(a.replace(/\/\*[\s\S]*?\*\//g, "")), "keine festen Farben");
  assert.match(R("sw.js"), /notebook-v99(?:90-analyse-filter|91-status|92-checkin|93-regler|94-rennen|95-checkin-uebersicht|96-rennen-erfassen|97-status-verlauf|98-trainingsdaten|99-rennen-verlauf|910-vergleich-enduco|911-rennen-ueberlagerung|912-status-aendern|913-krank-optik|914-planliste|915-rennen-offiziell|917-wochenart-lager|918-coach-fragt|919-ergebnis-liste|920-kopf-klein|921-urlaub|922-einstellungen|923-profil-kopf|924-plan-ort|925-krank-rueckkehr|926-krank-hinweis|927-coach-ueberschuss|928-krank-zyklus|929-coach-genau|930-coach-bild|931-intensitaet|932-ergebnis-bild|933-laktat|934-zyklus-mind|935-umbruch|936-erholung|937-phasenblatt|938-entwicklung|939-planunter|940-umfang|941-heute-enduco|942-reaktionen-ausdauer|943-analyse-grafik|944-profil-liste|945-profil-blaetter|946-rennen-schritte|947-optionen-heute|948-historie|949-rennen-schwimmen|950-laktat-karte|951-bestleistungen|952-schrift-enduco|953-koerper|954-tagebuch|955-karte-einfach|956-plan-qualitaet|957-status-blatt|958-kalender-karten|959-planvergleich|960-einheit-planen|961-technik|962-trainingsdaten|963-plan|964-abschluss|965-karte-bedienung|966-checkin|967-zahlen|968-monitoring|969-planer-reiter|970-analyse|971-karte-skitour-text|972-effizienz|973-wissen-links|974-karte-zaehlung)-2026-12-(?:09|1[01234])/);
});
