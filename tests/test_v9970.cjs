// V9.97.0 Planeinstellungen sammeln (planentwurf-1.0): Änderungen vormerken, «Plan aktualisieren», «Änderungen rückgängig machen»
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const S = R("js/v75-ui.js");

test("Speichern: in der Folge nur in den Entwurf, von aussen sofort", () => {
  assert.match(S, /async function sichern\(id, felder, sofort\)/);
  assert.match(S, /if \(!sofort\) \{ pend\(\)\[id\] = x; pendSpeichern\(\); return null; \}/);
  assert.match(S, /M\.speichern = \(id, felder\) => \(bereit\(\) \? sichern\(id, felder, true\)/);
  assert.match(S, /sichern\("pe-rennen", \{ liste: neueListe \}, true\)/);
  assert.match(S, /const gleich = sofort != null \? !!sofort : !!zur;/);
  assert.equal((S.match(/"pe-lager"[^\n]*, true\);/g) || []).length, 2, "Trainingslager speichert sofort");
});

test("Entwurf: nur auf diesem Gerät, in der Demo mit Vorsatz, gilt nur bei offenem Blatt, ungültige Einträge fallen weg", () => {
  assert.match(S, /"sf\.planentwurf"/);
  assert.match(S, /C && C\.IS_DEMO \? "demo\." : ""/);
  assert.match(S, /_ovArt === "pe"/);
  assert.match(S, /V75\(\)\.pruefen\(PEND\[id\]\)/);
  assert.match(S, /entwurfSichtbar\(\) \? roh\.concat\(Object\.values\(pend\(\)\)\) : roh/);
});

test("Bedienung: Leiste mit «Geändert», «Änderungen rückgängig machen», «Plan aktualisieren»; «Fertig» übernimmt alles", () => {
  for (const t of ["Änderungen rückgängig machen", "Plan aktualisieren", "data-pe-rueck", "data-pe-akt", "pe-geaendert"]) assert.ok(S.includes(t), t);
  assert.match(S, /M\.planAktualisieren = async function/);
  assert.match(S, /M\.entwurfVerwerfen = function/);
  assert.match(S, /const n = M\.entwurfAnzahl\(\), f2 = await M\.planAktualisieren\(\)/);
  assert.match(R("js/v7-ui.js"), /entwurfMarke/);
  assert.doesNotMatch(R("js/v59.js"), /addEventListener\("planentwurf"/);     // V9.99.24: die Marke «Geändert» steht nur noch im Blatt «Plan verwalten» (wird beim Zurückkehren neu gezeichnet)
  assert.match(R("js/v7-ui.js"), /V75UI\.flow\(\{ zurueck: \(\) => M\.planVerwalten\(\) \}\)/);
});

test("Plan rechnet erst beim Aktualisieren neu (Ereignis «meinplan» nur in nachher())", () => {
  const i = S.indexOf("async function nachher()"), j = S.indexOf("M.planAktualisieren");
  assert.ok(i > 0 && j > i);
  assert.ok(S.slice(i, j).includes('new CustomEvent("meinplan")'));
  const k = S.indexOf("async function sichern(id, felder, sofort)");
  assert.ok(!S.slice(k, k + 700).includes("meinplan") || S.slice(k, k + 700).includes("await nachher()"));
});

test("CSS: Marke und Leiste nur mit Variablen", () => {
  const c = R("css/v6.css"), a = c.slice(c.indexOf("planentwurf-1.0"));
  assert.match(a, /\.pe-geaendert \{[^}]*var\(--warn\)/);
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(a.replace(/\/\*[\s\S]*?\*\//g, "")), "keine festen Farben");
  assert.match(R("sw.js"), /notebook-v99(?:90-analyse-filter|91-status|92-checkin|93-regler|94-rennen|95-checkin-uebersicht|96-rennen-erfassen|97-status-verlauf|98-trainingsdaten|99-rennen-verlauf|910-vergleich-enduco|911-rennen-ueberlagerung|912-status-aendern|913-krank-optik|914-planliste|915-rennen-offiziell|917-wochenart-lager|918-coach-fragt|919-ergebnis-liste|920-kopf-klein|921-urlaub|922-einstellungen|923-profil-kopf|924-plan-ort|925-krank-rueckkehr|926-krank-hinweis|927-coach-ueberschuss|928-krank-zyklus|929-coach-genau|930-coach-bild|931-intensitaet|932-ergebnis-bild|933-laktat|934-zyklus-mind|935-umbruch|936-erholung|937-phasenblatt|938-entwicklung|939-planunter|940-umfang|941-heute-enduco|942-reaktionen-ausdauer|943-analyse-grafik|944-profil-liste|945-profil-blaetter|946-rennen-schritte|947-optionen-heute|948-historie|949-rennen-schwimmen|950-laktat-karte|951-bestleistungen|952-schrift-enduco|953-koerper|954-tagebuch|955-karte-einfach|956-plan-qualitaet|957-status-blatt|958-kalender-karten|959-planvergleich|960-einheit-planen|961-technik|962-trainingsdaten|963-plan|964-abschluss|965-karte-bedienung|966-checkin|967-zahlen|968-monitoring|969-planer-reiter|970-analyse|971-karte-skitour-text|972-effizienz|973-wissen-links|974-karte-zaehlung)-2026-12-(?:09|1[01234])/);
});
