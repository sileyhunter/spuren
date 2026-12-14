// V9.99.12 Profil-Blatt «Status ändern» wie in den enduco-Bildern (Silas 10.12.2026: «ja du darfst das anpassen»):
// Titel «Status ändern», je Zeile ein farbiger Symbolkreis links und ein Auswahlkreis rechts, Zurück-Knopf statt «Schliessen». Speichern und Planlogik unverändert (Tests V9.99.1).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("Blatt «Status ändern»: Titel ohne Symbol, vier Zeilen mit Symbolkreis und Auswahlkreis, Zurück-Knopf unten", () => {
  const S = R("js/v75-ui.js"), i = S.indexOf("M.status = function (zur"), b = S.slice(i, S.indexOf("function toast(t)"));
  for (const t of ['<h2 id="v59-ov-h" tabindex="-1">Status ändern</h2>', 'class="pe-st-sym"', 'class="pe-st-kreis"', 'ic("haken", 14)', 'class="btn-zurueck" data-pe-z', 'ic("zurueck", 22)', 'aria-label="Zurück"', 'role="radiogroup"', 'role="radio"']) assert.ok(b.includes(t), t);
  assert.ok(!b.includes('ic("ampel", 30)') && !b.includes(">Schliessen<"), "kein Symbol im Titel, kein «Schliessen»");
  assert.match(S, /const STATUS_SYM = \{ aktiv: \["lauf", "--good"\], krank: \["warm", "--warn"\], verletzt: \["status", "--warn"\], pause: \["mond", "--sleep"\] \};/);
  // Speichern und Rechnen unverändert (wie V9.99.1)
  assert.match(b, /sichern\("pe-status", felder, true\)/);
  assert.match(b, /U66\(\)\.statusNeu\(\)/);
  assert.match(b, /ab: jetzt\.art !== "aktiv" && jetzt\.ab \? jetzt\.ab : heute\(\)/);
  assert.ok(b.includes("Seit ${esc(tagLang(jetzt.ab))}"), "«Seit …» bleibt in der Zeile des gewählten Status");
});

test("Symbole gibt es alle (lauf, warm, status, mond, haken, zurueck) und jeder Status hat Symbol und Farbe aus Variablen", () => {
  const ICON = R("js/v6.js");
  for (const k of ["lauf", "warm", "status", "mond", "haken", "zurueck"]) assert.match(ICON, new RegExp(`\\n\\s+${k}:\\s*[\`"'<]`), k);
  const V75 = require("../js/v75.js");
  const S = R("js/v75-ui.js"), m = S.match(/const STATUS_SYM = (\{[^;]*\});/);
  assert.ok(m, "STATUS_SYM gefunden");
  const sym = Function(`return ${m[1]}`)();
  assert.deepEqual(Object.keys(sym).sort(), [...V75.STATUS].sort(), "ein Symbol je Status");
  for (const [art, [name, farbe]] of Object.entries(sym)) { assert.ok(name && /^--[a-z]+$/.test(farbe), art); }
});

test("CSS: Symbolkreis und Auswahlkreis aus Variablen, gewählter Kreis grün, kein fester Farbwert", () => {
  const c = R("css/v6.css"), t = c.slice(c.indexOf("V9.99.12 (Vergleich mit den enduco-Bildern): Blatt «Status ändern»"));
  assert.ok(t.length > 100, "Block gefunden");
  const block = t.slice(0, t.indexOf("}", t.indexOf(".pe-status-z[aria-checked=\"true\"] .pe-st-kreis")) + 1), ohne = block.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(ohne, /\.pe-st-sym \{[^}]*background: var\(--stc, var\(--muted\)\)[^}]*color: var\(--bg\)/);
  assert.match(ohne, /\.pe-st-kreis \{[^}]*border-radius: 50%[^}]*border: 2px solid var\(--muted\)/);
  assert.match(ohne, /\.pe-status-z\[aria-checked="true"\] \.pe-st-kreis \{ background: var\(--good\); border-color: var\(--good\); \}/);
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(ohne) && !/rgba?\(/.test(ohne) && !/[;{]\s*inset:/.test(ohne), "keine festen Farben, kein inset");
  assert.ok(!/\.pe-status-z\[aria-checked="true"\] \{ border-color: var\(--accent\)/.test(c), "alter Rand für die Auswahl entfernt");
});

test("Dienste: Cache-Name, CHANGELOG, offene Punkte, Dateiliste", () => {
  assert.match(R("sw.js"), /const CACHE = "notebook-v99(?:912-status-aendern|913-krank-optik|914-planliste|915-rennen-offiziell|917-wochenart-lager|918-coach-fragt|919-ergebnis-liste|920-kopf-klein|921-urlaub|922-einstellungen|923-profil-kopf|924-plan-ort|925-krank-rueckkehr|926-krank-hinweis|927-coach-ueberschuss|928-krank-zyklus|929-coach-genau|930-coach-bild|931-intensitaet|932-ergebnis-bild|933-laktat|934-zyklus-mind|935-umbruch|936-erholung|937-phasenblatt|938-entwicklung|939-planunter|940-umfang|941-heute-enduco|942-reaktionen-ausdauer|943-analyse-grafik|944-profil-liste|945-profil-blaetter|946-rennen-schritte|947-optionen-heute|948-historie|949-rennen-schwimmen|950-laktat-karte|951-bestleistungen|952-schrift-enduco|953-koerper|954-tagebuch|955-karte-einfach|956-plan-qualitaet|957-status-blatt|958-kalender-karten|959-planvergleich|960-einheit-planen|961-technik|962-trainingsdaten|963-plan|964-abschluss|965-karte-bedienung|966-checkin|967-zahlen|968-monitoring|969-planer-reiter|970-analyse|971-karte-skitour-text|972-effizienz|973-wissen-links|974-karte-zaehlung)-2026-12-(?:09|1[01234])"/);
  assert.match(R("CHANGELOG.md"), /\n## V9\.99\.12 · 10\.12\.2026 · Profil-Blatt «Status ändern»/);
  assert.match(R("docs/offen-nach-v55.md"), /\n322\. \*\*V9\.99\.12 /);
  assert.match(R("docs/anleitung/dateien.md"), /\*\*V9\.99\.12 \(Status ändern/);
});
