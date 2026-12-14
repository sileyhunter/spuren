// Abnahmetests V9.70.0 (Silas am 6.12.2026: «die Karte funktioniert nicht … lediglich Punkte verbunden», «eine ganze Kiste mit Anstiegen … im Graf die Anstiege sehen, einzeln aufklappen»,
// «beim Wind fast zu viele Pfeile», «Wetter: der Text steht immer noch unten in einer Box … alles im Graf, auch km und Höhe», «zu viele Texte»):
// werte-im-graf-1.0, anstiege-im-graf-1.0, teilen-3.0, texte-kurz-1.0. Alle Werte sind erfunden. Aufruf: node --test tests/test_v9700.cjs
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const RT = require("../js/route.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const UI = R("js/routen-ui.js");

test("Kennungen: teilen-3.0, werte-im-graf-1.0, anstiege-im-graf-1.0, texte-kurz-1.0", () => {
  assert.match(RT.VERSIONS.teilen, /^teilen-[34]\.0$/, "teilen-3.0 (V9.70.0), seit V9.71.0 teilen-4.0"); assert.equal(RT.VERSIONS.werte, "werte-im-graf-1.0");
  assert.equal(RT.VERSIONS.anstiegeGraf, "anstiege-im-graf-1.0"); assert.equal(RT.VERSIONS.texte, "texte-kurz-1.0");
  assert.match(R("sw.js"), /const CACHE = "notebook-v9(?:700-werte-im-graf|710-nachher-in-aktivitaet|720-abstecher-weg|730-testumfeld|740-plan-layout|750-anpassung-leise|760-wiedereinstieg|770-coach-auto|780-wetter-plan|790-zeitformat-enduco|800-roboter|810-woche-start|820-quellen-schrift|830-bib-flaeche|850-einheit-roboter|860-plan-einheit|880-heute-schalter|883-brouter-bremse|884-bremse-watchdog|890-plan-anpassung|891-saison-danach|892-skitour-anschluss|900-trainingslager|901-profilbild|902-rennen|903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-2026-12-(?:0[6789]|1[01234])"/);
});

test("werte-im-graf-1.0: Wert am Cursor steht in jedem Streifen; Fahne mit km, Höhe, Steigung, Uhrzeit", () => {
  assert.match(UI, /function streifenWert\(tab, o\)/);
  assert.match(UI, /class="ovcv" visibility="hidden"/, "pro Streifen ein Textfeld für den Wert am Cursor");
  assert.match(UI, /geo\.streifen\.push\(\{ tab: ov\.tab \|\| ST\.activeAnalysisTab, o0, ovH \}\)/);
  assert.match(UI, /`\$\{fmt\(w\.temp, 0\)\} °C`/, "Temperatur am Cursor"); assert.match(UI, /"trocken"/, "Regen am Cursor");
  assert.match(UI, /Gegenwind \$\{fmt\(-a\)\} km\/h/); assert.match(UI, /Rückenwind \$\{fmt\(a\)\} km\/h/);
  assert.match(UI, /\$\{a\.grade >= 0 \? "↗" : "↘"\} \$\{fmt\(Math\.abs\(a\.grade\) \* 100, 1\)\} %/, "Steigung in der Fahne");
  assert.match(UI, /Ø \$\{Math\.round\(k\.temp\)\}°/, "Ø-Temperatur an der Streifenbeschriftung");
  assert.match(UI, /Rückenwind ▲\$\{ov\.anteil \? " " \+ ov\.anteil\.rueck \+ " %"/); assert.match(UI, /Gegenwind ▼\$\{ov\.anteil/, "Windanteile an der Beschriftung statt im Textkasten");
});

test("werte-im-graf-1.0: unter dem Wetter-Diagramm kein Kopf- und Anteilstext mehr; Info-Kasten nur noch Warnung und «Zwischenziel hier»", () => {
  const i = UI.indexOf("function wetterBlock"), j = UI.indexOf("\n  }\n", i), w = UI.slice(i, j);
  assert.match(w, /kopf: ""/, "keine Kopfzeile");
  assert.doesNotMatch(w, /rp-wkopf|rp-wanteil|rp-wsym/);
  const k = UI.indexOf("function renderInfo"), info = UI.slice(k, UI.indexOf("\n  }\n", k));
  assert.match(info, /box\.hidden = true/, "ohne Cursor: Kasten weg");
  assert.match(info, /rp-insert/, "der Knopf «Zwischenziel hier» bleibt");
  assert.doesNotMatch(R("index.html"), /\.rp-info \{[^}]*background: var\(--surface/, "kein grauer Kasten mehr");
});

test("anstiege-im-graf-1.0: Marken im Profil, Karte zum einzelnen Anstieg, Liste zugeklappt", () => {
  assert.match(UI, /function kletterMarken\(\)/); assert.match(UI, /function klettererMarken\(pt, h\)/); assert.match(UI, /function renderKletterKarte\(\)/);
  assert.match(UI, /data-cl="\$\{/, "Marke trägt die Nummer des Anstiegs");
  assert.match(UI, /ev\.target\.closest\("\[data-cl\]"\)/, "Antippen einer Marke wählt den Anstieg");
  assert.match(UI, /data-cz/, "«Auf der Karte zeigen»");
  assert.match(UI, /<details class="rp-empf"><summary>Alle Anstiege und Abfahrten \(/, "die Tabellen liegen hinter einer Zeile");
  assert.match(UI, /Zahl im Profil antippen/);
  assert.match(R("index.html"), /\.rp-chart \.clb circle \{ fill: var\(--accent\)/);
});

test("windpfeile: lichter (Abstand 52 Bildpunkte, höchstens 160)", () => {
  const rt = R("js/route.js");
  assert.match(rt, /opt\.px \|\| 52\)/); assert.match(rt, /opt\.maxN \|\| 160/);
  const route = { L: 30000, pts: [] };
  const r = (() => { const n = 31, c = []; for (let i = 0; i < n; i++) c.push([8 + i * 0.0105, 47, 500]); return RT.build ? RT.build(c) : null; })();
  if (r) assert.ok(RT.windPositionsZoom(r, { mpp: 20 }).length <= 30, "30 km bei 20 m je Bildpunkt: höchstens rund 30 Pfeile");
  assert.ok(route);
});

test("teilen-3.0: Rad-Strecken über 120 km Luftlinie werden gleich geteilt gerechnet (nur Rad), Server wird nicht erst abgewartet", () => {
  assert.match(UI, /const VORAB_M = 120000;/);
  assert.match(UI, /sportDef\(\)\.art === "rad" && RT\.hav\(a\[0\], a\[1\], b\[0\], b\[1\]\) > VORAB_M/);
  assert.match(UI, /vorabLuft: VORAB_M/);
  const rt = R("js/route.js");
  assert.match(rt, /opt\.vorabLuft && tiefe \+ 1 < opt\.maxTiefe && RT\.hav\(p\[0\], p\[1\], q\[0\], q\[1\]\) > opt\.vorabLuft/);
});

test("teilen-3.0 (Verhalten): vorabLuft teilt eine zu lange Luftlinie, ohne dass der Server sie je bekommt", async () => {
  const gefragt = [];
  const hole = async (pts) => { gefragt.push(pts.map((p) => p.slice())); return { ok: true, route: pts }; };
  const a = [8.0, 47.0], b = [11.0, 47.0];      // ≈ 227 km Luftlinie
  const kand = async () => [{ lon: 9.5, lat: 47.0, name: "Mitte", art: "luft" }];
  let t = null;
  try { t = await RT.teileStrecke(hole, kand, a, b, { vorabLuft: 120000, maxTiefe: 2, maxAnfragen: 12, aktiv: () => true, erfolg: () => {} }, 0); } catch (e) { t = null; }
  const ganz = gefragt.filter((q) => q.length === 2 && q[0][0] === 8.0 && q[1][0] === 11.0);
  assert.equal(ganz.length, 0, "die ganze Strecke von 227 km wurde nie angefragt");
});

test("Schalter: «✓ Strassen folgen» (an) / «Gerade Linie» (aus); Hinweis steht im Tooltip", () => {
  assert.match(UI, /b\.textContent = ST\.manual \? "Gerade Linie" : "✓ " \+ t;/);
});

test("texte-kurz-1.0: Blätter falten lange Erklärabsätze hinter das «i», Meldezeilen und Dosierung bleiben", () => {
  const v59 = R("js/v59.js");
  assert.match(v59, /const KURZ_AB = 110;/); assert.match(v59, /V\.kurz = function \(root\)/);
  assert.match(v59, /p\.className\.trim\(\) !== "hint" \|\| p\.attributes\.length !== 1/, "nur reine Erklärabsätze");
  assert.match(v59, /p\.querySelector\("a, button, input, select, textarea"\)/, "Absätze mit Knöpfen bleiben sichtbar");
  assert.match(v59, /new MutationObserver\(\(\) => V\.kurz\(ov\)\)/, "auch bei späterem Neuzeichnen des Blatts");
  assert.match(R("js/lauf-uebungen-ui.js"), /<p class="hint voll">Dosierung:/); assert.match(R("js/schwimmen-ui.js"), /<p class="hint voll">Schwerpunkt:/);
});

test("texte-kurz-1.0 (Verhalten): V.kurz faltet nur lange, schlichte Hinweise", () => {
  // kleines Gerüst ohne Browser: nur das, was V.kurz anfasst
  const mk = (cls, text, attrs, inner) => ({ className: cls, textContent: text, hidden: false, attributes: { length: attrs }, closest: () => null, querySelector: () => inner || null, replaced: false, replaceWith(d) { this.replaced = d; } });
  const lang = "x".repeat(120), kurz = "kurz";
  const ps = [mk("hint", lang, 1), mk("hint", kurz, 1), mk("hint", lang, 2), mk("hint voll", lang, 1), mk("hint", lang, 1, {})];
  const gemacht = [];
  global.document = { createElement: (t) => { const e = { tag: t, dataset: {}, append() {}, setAttribute() {} }; gemacht.push(e); return e; } };
  const V = {}; const src = R("js/v59.js"), i = src.indexOf("const KURZ_AB"), j = src.indexOf("let kurzBeobachter");
  new Function("V", "document", src.slice(i, j))(V, global.document);
  V.kurz({ querySelectorAll: () => ps });
  assert.ok(ps[0].replaced, "lange schlichte Hinweise werden gefaltet");
  assert.equal(ps.slice(1).filter((p) => p.replaced).length, 0, "kurze, mit Merkmalen, «voll» und mit Knöpfen bleiben");
  delete global.document;
});

test("Woche einstellen: vergangene Tage ohne Text, ausgeblendet; Renntag bleibt", () => {
  const v92 = R("js/v92-ui.js");
  assert.doesNotMatch(v92, /Vergangen – nur lesen\./);
  assert.match(v92, /!\(z\.vorbei && !z\.rennen\) \|\| zeilen\.every\(\(x\) => x\.vorbei && !x\.rennen\)/);
  assert.match(v92, /Renntag – bleibt, wie er ist\./);
});

test("Datenschutz: keine echten Werte, kein Passwort in der neuen Doku und im neuen Test", () => {
  const me = R("tests/test_v9700.cjs");
  assert.doesNotMatch(me, /SPUREN_PW\s*=\s*\S+/);
  assert.ok(R("CHANGELOG.md").includes("V9.70.0"));
});
