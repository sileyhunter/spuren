/* V9.60.0 (windpfeile-1.2, wetter-grafik-1.0; Silas am 5.12.2026 nach den Videos vom Planer: «die Windpfeile sind nicht zahlreich genug», «alle Wetterdaten in einem Paket:
 * Niederschlag, Wind, UV, Temperatur, eine Grafik mit vier Kurven»): Windpfeile nach Bildschirmabstand (Zoom und Ausschnitt), im Wetter-Reiter alle vier Kurven
 * als Streifen in einem Diagramm. Ohne Browser, Geometrie ausdrücklich SYNTHETISCH. Aufruf: node --test tests/test_v9600.cjs */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const RT = require("../js/route.js");
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} ${a} ≉ ${b} (±${tol})`);

function synthRoute(L, dirDeg) {
  const n = Math.round(L / 10), lon0 = 8.5, lat0 = 47.0, br = (dirDeg == null ? 90 : dirDeg) * Math.PI / 180, coords = [];
  for (let i = 0; i <= n; i++) { const d = (i * L) / n; coords.push([lon0 + (d * Math.sin(br)) / (111320 * Math.cos(lat0 * Math.PI / 180)), lat0 + (d * Math.cos(br)) / 110540, 450]); }
  const leg = { coords, edges: [{ i0: 0, i1: n, tags: { highway: "tertiary", surface: "asphalt" }, nodeTags: {} }], props: { creator: "SYNTHETISCH" } };
  return RT.buildRoute([leg], [coords[0], coords[n]], { sport: "rennrad" });
}

test("windpfeile-1.2: ohne Karte und weit herausgezoomt bleibt es beim bisherigen Raster (3 bis 20)", () => {
  const lang = synthRoute(200000, 90), kurz = synthRoute(2500, 90);
  assert.deepEqual(RT.windPositionsZoom(lang).map((p) => p.d), RT.windPositions(lang).map((p) => p.d), "ohne Angaben: wie bisher");
  assert.equal(RT.windPositionsZoom(lang, { mpp: 1200 }).length, 20, "ganze Route im Bild: höchstens 20 wie bisher, nie weniger");
  assert.equal(RT.windPositionsZoom(kurz, { mpp: 200 }).length, 3, "kurze Route: 3 wie bisher");
  assert.equal(RT.windPositionsZoom(lang, { mpp: 0 }).length, 20); assert.equal(RT.windPositionsZoom(lang, { mpp: NaN }).length, 20);
});

test("windpfeile-1.2: hineingezoomt kommen Pfeile dazu, im Abstand von rund 52 Bildpunkten (V9.70.0: wieder lichter), nie auf Start oder Ziel", () => {
  const r = synthRoute(30000, 90);            // 30 km
  const P = RT.windPositionsZoom(r, { mpp: 20 });          // 52 px × 20 m = 1,04 km → 29 Pfeile
  assert.equal(P.length, 29, "30 km bei 20 m je Bildpunkt");
  const abst = P.slice(1).map((p, i) => p.d - P[i].d); near(Math.min(...abst), 30000 / 29, 5, "gleichmässig"); near(Math.max(...abst), 30000 / 29, 5);
  assert.ok(P.every((p) => p.d > 0 && p.d < r.L), "nie auf Start/Ziel");
  assert.ok(P.every((p) => Math.abs(p.head - 90) < 1), "mit Fahrtrichtung (Ost)");
  assert.equal(RT.windPositions(r).length, 10, "Grundraster dieser Route");
  assert.equal(RT.windPositionsZoom(r, { mpp: 1 }).length, 100, "kleinster Abstand 300 m: 30 km → 100");
  assert.equal(RT.windPositionsZoom(r, { mpp: 20, px: 120 }).length, 13, "Abstand in Bildpunkten einstellbar (120 px = 2,4 km → 13)");
  assert.equal(RT.windPositionsZoom(r, { mpp: 20, px: 600 }).length, 10, "weiter auseinander als das Grundraster: das Grundraster bleibt");
});

test("windpfeile-1.2: nur Pfeile im Ausschnitt der Karte; Obergrenze je Ausschnitt", () => {
  const r = synthRoute(30000, 90);
  const all = RT.windPositionsZoom(r, { mpp: 20 }), mitte = all[12];
  const b = [mitte.lon - 0.01, 46.9, mitte.lon + 0.01, 47.1], P = RT.windPositionsZoom(r, { mpp: 20, bounds: b });
  assert.ok(P.length > 0 && P.length < all.length, "nur ein Teil: " + P.length);
  assert.ok(P.every((p) => p.lon >= b[0] && p.lon <= b[2] && p.lat >= b[1] && p.lat <= b[3]), "alle im Ausschnitt");
  assert.equal(RT.windPositionsZoom(r, { mpp: 20, bounds: [0, 0, 1, 1] }).length, 0, "Route ausserhalb: kein Pfeil");
  const lang = synthRoute(400000, 90);
  const viele = RT.windPositionsZoom(lang, { mpp: 1 });
  assert.equal(viele.length, 160, "höchstens 160 je Ausschnitt (maxN, V9.70.0)");
  assert.ok(viele.every((p, i) => i === 0 || p.d > viele[i - 1].d), "bleiben geordnet");
  assert.equal(RT.windPositionsZoom(lang, { mpp: 1, maxN: 40 }).length, 40);
});

test("windpfeile-1.2: Meter je Bildpunkt wie bei MapLibre (512er-Kacheln)", () => {
  near(RT.meterJeBildpunkt(0, 0), 78271.517, 0.01, "Zoom 0 am Äquator");
  near(RT.meterJeBildpunkt(9, 47), 78271.517 * Math.cos(47 * Math.PI / 180) / 512, 0.001);
  assert.ok(RT.meterJeBildpunkt(15, 47) < RT.meterJeBildpunkt(9, 47) / 60, "sechs Stufen näher = 64-mal feiner");
});

test("windpfeile-1.2: Planer zeichnet die Pfeile bei jedem Ausschnittwechsel neu, nur die Pfeile", () => {
  const j = R("js/routen-ui.js");
  assert.match(j, /function windPos\(\)/); assert.match(j, /RT\.windPositionsZoom\(route, o\)/); assert.match(j, /RT\.meterJeBildpunkt\(map\.getZoom\(\), map\.getCenter\(\)\.lat\)/);
  assert.match(j, /map\.on\("moveend", \(\) => renderWind\(false\)\)/); assert.match(j, /function renderWind\(erzwingen\)/);
  assert.match(j, /renderWind\(true\);\s*const draft =/, "renderMap setzt die Pfeile immer");
  assert.match(j, /return RT\.windArrows\(windPos\(\), field, tAt\)/); assert.match(j, /const n = windPos\(\)\.length, fehlt = n - A\.length/);
  assert.ok(!/RT\.windPositions\(route\)/.test(j.replace(/\/\*[\s\S]*?\*\//g, "")), "kein festes Raster mehr im Planer");
});

test("wetter-grafik-1.0: im Wetter vier Streifen in einem Diagramm; Tempo bleibt ein Streifen", () => {
  const j = R("js/routen-ui.js");
  assert.match(j, /const WX_STREIFEN = \["temp", "regen", "wind", "sonne"\]/); assert.match(j, /function overlayStreifen\(\)/); assert.match(j, /function overlaySeries\(tab\)/);
  assert.match(j, /Object\.assign\(o, \{ tab: t, on: false, zus, anteil \}\)/, "V9.65.0: nichts mehr hervorgehoben, keine Unterreiter (V9.70.0: dazu Ø-Wert und Wind-Anteile in der Beschriftung)");
  for (const k of ["Temperatur °C", "Regen mm/h", "UV-Index (Stärke der UV-Strahlung)", "Wind km/h"]) assert.ok(j.includes(`kurz: "${k}"`), "Kurzbeschriftung " + k);
  assert.match(j, /ovs\.forEach\(\(ov, i\) =>/); assert.match(j, /const ovH = mehr \? 44 : ov \? 62 : 0, ovGap = mehr \? 8 : 0/);
  assert.match(j, /box\.classList\.toggle\("with-wx", mehr\)/); assert.match(j, /box\.classList\.toggle\("with-ov", !!ov && !mehr\)/);
  assert.match(j, /<line y1="\$\{pt\}" y2="\$\{pt \+ h \+ gap \+ ovAll\}"\/>/, "ein Cursor durch alle Streifen");
  assert.match(j, /aria-label="\$\{esc\(aktiv\.k === "wetter" \? "Karte einfärben nach" : aktiv\.label\)\}"/);
  const i = html().indexOf(".rp-chart.with-wx"); assert.ok(i > 0, "CSS für die höhere Grafik");
  assert.match(html(), /\.rp-chart \.ovl \{/); assert.doesNotMatch(html(), /\.rp-chart \.ovbg\.ovon \{/, "V9.65.0: keine hervorgehobene Ansicht mehr");
  const css = R("css/v6.css"); assert.equal((css.match(/--wx-temp:/g) || []).length, 2, "Temperaturfarbe hell und dunkel"); assert.equal((css.match(/--wx-uv:/g) || []).length, 2, "UV-Farbe hell und dunkel");
});
function html() { return R("index.html"); }

test("Durchklick Planer prüft Wetter-Grafik und Zoom-Windpfeile; Anleitung und Doku nachgeführt", () => {
  const p = R("tools/durchklick_planer.py");
  assert.match(p, /V9\.60\.0 Wetter-Grafik: vier Streifen/); assert.match(p, /V9\.60\.0 Windpfeile hineingezoomt/); assert.match(p, /V9\.60\.0 wieder herausgezoomt/);
  assert.match(R("docs/anleitung/karte-routen.md"), /windpfeile-1\.2/); assert.match(R("docs/anleitung/karte-routen.md"), /wetter-grafik-1\.0/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.60\.0/); assert.match(R("docs/anleitung/dateien.md"), /test_v9600\.cjs/);
  assert.match(R("CHANGELOG.md"), /V9\.60\.0/); assert.match(R("docs/offen-nach-v55.md"), /260\. \*\*V9\.60\.0/);
  assert.match(R("sw.js"), /const CACHE = "notebook-v9(?:600-wetter-wind|610-zone-stufe|620-stufentest|630-text-diaet|640-tests-automatisch|650-planer-ruhig|660-start-schneller|670-lange-strecken|680-teilen-netz|690-lauftest-wende|700-werte-im-graf|710-nachher-in-aktivitaet|720-abstecher-weg|730-testumfeld|740-plan-layout|750-anpassung-leise|760-wiedereinstieg|770-coach-auto|780-wetter-plan|790-zeitformat-enduco|800-roboter|810-woche-start|820-quellen-schrift|830-bib-flaeche|850-einheit-roboter|860-plan-einheit|880-heute-schalter|883-brouter-bremse|884-bremse-watchdog|890-plan-anpassung|891-saison-danach|892-skitour-anschluss|900-trainingslager|901-profilbild|902-rennen|903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-/); assert.match(R("CLAUDE.md"), /test_v9600\.cjs/);
});
