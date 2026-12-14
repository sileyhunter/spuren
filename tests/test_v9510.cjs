/* V9.51.0 (wetter-reihe-1.0, Karte K6): Wetter als Datenreihe – Reiter Sonne/UV, Kopfzeile «Dauer · Ø °C · Σ mm · Ø km/h», Wettersymbole,
 * Anteil Gegen-/Seiten-/Rückenwind, regelbasierte Empfehlungen (höchstens drei Sätze), Uhrzeit an der Profil-Linie.
 * Rechnung rein (js/route-wetter.js); die Seite im Browser prüft tools/durchklick_planer.py. Nur erfundene Werte. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const RW = require("../js/route-wetter.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const sch = (n, f) => Array.from({ length: n }, (_, i) => Object.assign({ ds: 1000, dt: 150, temp: 6, regen: 0, pop: 10, boe: 20, along: 0, uvi: 1, sonne: 0.5, unix: 1000 + i * 150 }, f ? f(i) : {}));

test("Kennung und Schwellen als Konstanten", () => {
  assert.equal(RW.VERSION, "wetter-reihe-1.0");
  assert.deepEqual(Object.keys(RW.SCHWELLEN).sort(), ["boe_kmh", "gegen_pct", "heiss_c", "kalt_c", "max_saetze", "pop_pct", "regen_mm", "uv", "wind_kmh"]);
  assert.equal(RW.SCHWELLEN.kalt_c, 8); assert.equal(RW.SCHWELLEN.pop_pct, 40, "Vorgabe aus dem Auftrag: ab 40 % Regenwahrscheinlichkeit wasserdichte Jacke");
});

test("UV-Stufen nach WHO: Grenzen 3, 6, 8, 11; unbekannt bleibt unbekannt", () => {
  const k = RW.uvStufe;
  assert.equal(k(0), "u0"); assert.equal(k(2.9), "u0"); assert.equal(k(3), "u3"); assert.equal(k(5.9), "u3"); assert.equal(k(6), "u6");
  assert.equal(k(7.9), "u6"); assert.equal(k(8), "u8"); assert.equal(k(10.9), "u8"); assert.equal(k(11), "u11"); assert.equal(k(14), "u11");
  assert.equal(k(null), null); assert.equal(k(undefined), null); assert.equal(k(NaN), null);
  assert.equal(RW.UV_STUFEN.length, 5);
  assert.equal(RW.uvText(1.04), "UV 1,0"); assert.equal(RW.uvText(3.4), "UV 3"); assert.equal(RW.uvText(null), "UV unbekannt");
});

test("Windklasse: Grenzen wie die Legende (unter −5 Gegenwind, ab +5 Rückenwind), unbekannt = null", () => {
  assert.equal(RW.windKlasse(-5.01), "gegen"); assert.equal(RW.windKlasse(-5), "seite"); assert.equal(RW.windKlasse(0), "seite");
  assert.equal(RW.windKlasse(4.99), "seite"); assert.equal(RW.windKlasse(5), "rueck"); assert.equal(RW.windKlasse(null), null);
});

test("Windanteile nach Länge: Summe 100; unbekannt separat; ohne Länge nichts", () => {
  const a = RW.windAnteile([{ ds: 2000, along: -10 }, { ds: 1000, along: 0 }, { ds: 1000, along: 12 }, { ds: 1000, along: null }]);
  assert.ok(Math.abs(a.gegen - 40) < 1e-9 && Math.abs(a.seite - 20) < 1e-9 && Math.abs(a.rueck - 20) < 1e-9 && Math.abs(a.unbekannt - 20) < 1e-9);
  assert.ok(Math.abs(a.gegen + a.seite + a.rueck + a.unbekannt - 100) < 1e-9);
  assert.equal(RW.windAnteileText(a), "Gegenwind 40 % · seitlich 20 % · Rückenwind 20 % · unbekannt 20 %");
  assert.equal(RW.windAnteileText(RW.windAnteile(sch(4))), "Gegenwind 0 % · seitlich 100 % · Rückenwind 0 %");
  assert.equal(RW.windAnteile([]), null); assert.equal(RW.windAnteile(null), null); assert.equal(RW.windAnteile([{ ds: 0, along: 1 }]), null);
  assert.equal(RW.windAnteileText(null), "");
});

test("Kopfzeile: Ø Temperatur zeitgewichtet, Σ mm über die Fahrzeit, Ø km/h aus Länge und Fahrzeit", () => {
  const s = [{ dt: 3600, temp: 10, regen: 1 }, { dt: 1800, temp: 4, regen: 0 }, { dt: 1800, temp: 4, regen: 2 }];
  const k = RW.kopfzeile(s, 7500, 40000, 7200);
  assert.ok(Math.abs(k.temp - 7) < 1e-9, "(10·1 + 4·0,5 + 4·0,5) / 2 = 7");
  assert.ok(Math.abs(k.regen_mm - (1 + 0 + 1)) < 1e-9, "1 mm/h · 1 h + 0 + 2 mm/h · 0,5 h = 2 mm");
  assert.ok(Math.abs(k.kmh - 20) < 1e-9); assert.equal(k.dauer_s, 7500); assert.equal(k.regenUnvollstaendig, false);
  assert.equal(RW.kopfText(k, "2:05:00"), "2:05:00 · Ø 7 °C · Σ 2 mm · Ø 20 km/h");
});

test("Kopfzeile: fehlende Werte zählen nicht; weniger als die Hälfte bekannt = unbekannt; Σ mm dann nie 0 geraten", () => {
  const k = RW.kopfzeile([{ dt: 100, temp: null, regen: null }, { dt: 100, temp: null, regen: null }, { dt: 100, temp: 8, regen: 0 }], 300, 3000, 300);
  assert.equal(k.temp, null); assert.equal(k.regen_mm, null);
  assert.equal(RW.kopfText(k, ""), "Ø 36 km/h", "nur das Bekannte steht da");
  const teil = RW.kopfzeile([{ dt: 100, temp: 8, regen: 1 }, { dt: 100, temp: 8, regen: 1 }, { dt: 100, temp: null, regen: null }], 300, 3000, 300);
  assert.equal(teil.regenUnvollstaendig, true); assert.match(RW.kopfText(teil, ""), /Σ mind\. 0,1 mm/);
  assert.equal(RW.kopfText(RW.kopfzeile([{ dt: 3600, temp: 5, regen: 0 }], 3600, 1000, 3600), ""), "Ø 5 °C · Σ 0 mm · Ø 1 km/h");
  assert.equal(RW.kopfText(null), ""); assert.deepEqual(Object.keys(RW.kopfzeile([], null, null, null)).sort(), ["dauer_s", "kmh", "regenUnvollstaendig", "regen_mm", "temp"]);
});

test("Wettersymbole: Nacht vor Regen vor Sonne; ohne Angaben kein Symbol", () => {
  assert.equal(RW.symbol({ regen: 0, sonne: 1 }, true).text, "Nacht");
  assert.equal(RW.symbol({ regen: 0.1, sonne: 1 }, false).text, "Regen");
  assert.equal(RW.symbol({ regen: 0, sonne: 0.6 }, false).text, "sonnig");
  assert.equal(RW.symbol({ regen: 0, sonne: 0.25 }, false).text, "wechselhaft");
  assert.equal(RW.symbol({ regen: 0, sonne: 0.24 }, false).text, "bewölkt");
  assert.equal(RW.symbol({ regen: 0, sonne: null }, false), null, "ohne Sonnenwert nichts raten");
  assert.equal(RW.symbol({ regen: null, sonne: null }, false), null); assert.equal(RW.symbol(null, false), null);
  assert.equal(RW.symbol({ regen: null, sonne: 0.9 }, false).text, "sonnig");
});

test("Empfehlungen: jede Regel einzeln, Reihenfolge nach Dringlichkeit, höchstens drei Sätze, nichts bei fehlenden Werten", () => {
  const E = RW.empfehlungen;
  assert.deepEqual(E({}), []); assert.deepEqual(E(null), []);
  assert.deepEqual(E({ regenMax: 0.4, popMax: 39, gegenPct: 39, boeMax: 49, tempMax: 27, tempMin: 9, uvMax: 5.9 }), [], "knapp unter allen Schwellen");
  assert.deepEqual(E({ popMax: 40 }), ["Regen möglich (bis 40 %): wasserdichte Jacke einpacken."]);
  assert.deepEqual(E({ regenMax: 1.2, popMax: 80 }), ["Regen erwartet (bis 1,2 mm/h): wasserdichte Jacke einpacken."], "gemessener Regen vor Wahrscheinlichkeit, nur ein Satz");
  assert.deepEqual(E({ dunkelEnde: true, unterText: "16:44" }), ["Ende nach Sonnenuntergang (16:44): Licht mitnehmen."]);
  assert.deepEqual(E({ dunkelStart: true, aufText: "07:52" }), ["Start vor Sonnenaufgang (07:52): Licht mitnehmen."]);
  assert.deepEqual(E({ dunkelStart: true, dunkelEnde: true }), ["Teile der Fahrt im Dunkeln: Licht mitnehmen."]);
  assert.deepEqual(E({ gegenPct: 55 }), ["Viel Gegenwind (55 % der Strecke): andere Richtung oder Startzeit prüfen."]);
  assert.deepEqual(E({ boeMax: 62 }), ["Starke Böen (bis 62 km/h): vorsichtig fahren."]);
  assert.deepEqual(E({ tempMax: 31 }), ["Heiss (bis 31 °C): genug Wasser mitnehmen."]);
  assert.deepEqual(E({ tempMin: -2 }), ["Kalt (bis -2 °C hinunter): Handschuhe und warme Kleidung mitnehmen."]);
  assert.equal(E({ tempMin: 8 }).length, 1, "ab 8 °C kalt (Silas, 5.12.2026)"); assert.equal(E({ tempMin: 8.1 }).length, 0);
  assert.deepEqual(E({ uvMax: 7.6 }), ["Hoher UV-Index (8): Sonnencreme und Sonnenbrille."]);
  const alle = E({ dunkelEnde: true, regenMax: 2, gegenPct: 60, boeMax: 70, tempMax: 30, tempMin: 0, uvMax: 9 });
  assert.equal(alle.length, 3); assert.match(alle[0], /Licht/); assert.match(alle[1], /Regen/); assert.match(alle[2], /Gegenwind/);
});

test("Auswerten: Schritte und Sonnenzeiten ergeben Kopfzeile, Windanteile und Empfehlungen; Dunkelheit aus Start und Ende", () => {
  const s = sch(10, (i) => ({ along: i < 6 ? -9 : 0, regen: i === 4 ? 0.8 : 0, pop: 70 }));
  const a = RW.auswerten(s, { dauerS: 1500, laengeM: 10000, fahrS: 1500, sonne: { auf: 500, unter: 2000 }, startUnix: 1000, endeUnix: 2600, aufText: "07:52", unterText: "16:44" });
  assert.equal(a.dunkelStart, false); assert.equal(a.dunkelEnde, true);
  assert.ok(Math.abs(a.wind.gegen - 60) < 1e-9);
  assert.match(a.empfehlungen[0], /^Ende nach Sonnenuntergang \(16:44\)/); assert.match(a.empfehlungen[1], /Regen erwartet \(bis 0,8 mm\/h\)/); assert.match(a.empfehlungen[2], /Gegenwind \(60 %/);
  assert.equal(a.extreme.regenMax, 0.8); assert.equal(a.extreme.popMax, 70);
  const ohne = RW.auswerten(s, { dauerS: 1500, laengeM: 10000, fahrS: 1500, startUnix: 1000, endeUnix: 2600 });
  assert.equal(ohne.dunkelEnde, false, "ohne Sonnenzeiten keine Warnung");
});

test("Seite: Reiter Sonne/UV, UV-Farben, Kopfzeile, Symbole, Empfehlungen, Uhrzeit an der Linie, Skript und Offline-Speicher (Quelltext)", () => {
  const ui = R("js/routen-ui.js"), html = R("index.html"), sw = R("sw.js"), css = R("css/v6.css");
  assert.match(ui, /sonne: \{ label: "Sonne\/UV", cats: \(\) => defFrom\(UV\), wetter: true \}/);
  assert.match(ui, /keys: \["temp", "regen", "wind", "sonne"\]/);
  assert.match(ui, /RW\.auswerten\(/); assert.doesNotMatch(ui, /RW\.symbol\(/, "V9.65.0: keine Symbolzeile mehr unter der Grafik"); assert.match(ui, /RW\.kopfText\(/); assert.doesNotMatch(ui, /RW\.windAnteileText\(/, "V9.70.0: die Windanteile stehen an der Beschriftung im Diagramm, nicht mehr als Satz darunter");
  assert.match(ui, /UV-Index zur Durchfahrtszeit/); assert.match(ui, /Wind gilt für 10 m über Boden/);
  assert.match(ui, /flag\.textContent = `km \$\{km\(d\)\} · \$\{fmt\(a\.ele\)\} m · \$\{a\.grade >= 0 \? "↗" : "↘"\} \$\{fmt\(Math\.abs\(a\.grade\) \* 100, 1\)\} %` \+ \(fo && isNum\(fo\.t\)/, "Uhrzeit an der senkrechten Linie (V9.70.0: dazu die Steigung)");
  for (const v of ["u0", "u3", "u6", "u8", "u11"]) assert.ok(css.includes(`--rp-uv-${v.slice(1)}:`), v);
  assert.ok(html.indexOf('src="js/route-wetter.js"') > html.indexOf('src="js/route-speichern.js"') && html.indexOf('src="js/route-wetter.js"') < html.indexOf('src="js/routen-ui.js"'), "geladen vor dem Planer");
  assert.ok(sw.includes('"js/route-wetter.js"')); assert.match(sw, /const CACHE = "notebook-v9(?:510-wetter-reihe|520-tagesform|530-planer-fuss|540-lauf-gang|550-spuren-kacheln|560-wochenurteil|570-ringe-tippen|580-eigene-spuren|590-alltags-puls|591-ro-warnung|600-wetter-wind|610-zone-stufe|620-stufentest|630-text-diaet|640-tests-automatisch|650-planer-ruhig|660-start-schneller|670-lange-strecken|680-teilen-netz|690-lauftest-wende|700-werte-im-graf|710-nachher-in-aktivitaet|720-abstecher-weg|730-testumfeld|740-plan-layout|750-anpassung-leise|760-wiedereinstieg|770-coach-auto|780-wetter-plan|790-zeitformat-enduco|800-roboter|810-woche-start|820-quellen-schrift|830-bib-flaeche|850-einheit-roboter|860-plan-einheit|880-heute-schalter|883-brouter-bremse|884-bremse-watchdog|890-plan-anpassung|891-saison-danach|892-skitour-anschluss|900-trainingslager|901-profilbild|902-rennen|903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-/);
  assert.ok(fs.existsSync(path.join(__dirname, "..", "js", "route-wetter.js")));
  assert.doesNotMatch(R("js/route-wetter.js"), /fetch\(|XMLHttpRequest|document\.|window\./, "rein: kein Netz, kein DOM");
});
