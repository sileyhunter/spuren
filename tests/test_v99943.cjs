/* V9.99.43 – Grafik in den Karten der Analyse (js/analyse-grafik.js, analyse-grafik-1.0): Kurven, Ampelpunkte, Reihe aus Punkten und Balken, Zonenbalken, Laktat-Mini, Zeilen der Leistungsentwicklung.
   Geprüft wird die reine Zeichenlogik (ohne Browser), die Einbindung in index.html, sw.js, js/v7-ui.js, js/laktat-ui.js, js/status-verlauf-ui.js, das Aussehen (nur Variablen) und die Dokumentation.
   Alle Werte in diesem Test sind erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const AG = require("../js/analyse-grafik.js");
const UM = require("../js/umfang.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const ohneKommentare = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
const zaehle = (s, re) => (s.match(re) || []).length;

test("Baustein: Version und Farben nur als Variable", () => {
  assert.equal(AG.VERSION, "analyse-grafik-1.0");
  assert.equal(AG.var("--sp-lauf"), "var(--sp-lauf)");
  assert.equal(AG.var("var(--good)"), "var(--good)");
  assert.equal(AG.var('--x";bad'), "var(--xbad)", "Zeichen ausserhalb von Buchstaben, Ziffern und Strich fallen weg");
  assert.equal(AG.var(undefined), "var(--muted)");
  assert.ok(AG.pkt("--zc-z2").includes("--ag-c:var(--zc-z2)"));
});

test("Kurve: Fläche, Linie, Punkte, Marke am letzten Wert, Skala rechts, Achse", () => {
  const svg = AG.kurve([{ werte: [310, 355, 402, 380, 290, 420, 455, 430, 360, 470, 505, 410], farbe: "--sp-lauf", flaeche: true, punkte: true }],
    { min: 0, achse: [{ f: 0, text: "Okt." }, { f: 0.5, text: "Nov." }, { f: 1, text: "Dez." }], aria: "Training Load" });
  assert.ok(svg.startsWith("<svg") && svg.endsWith("</svg>"));
  assert.equal(zaehle(svg, /class="ag-fl"/g), 1);
  assert.equal(zaehle(svg, /class="ag-l"/g), 1);
  assert.equal(zaehle(svg, /class="ag-p"/g), 12, "ein Punkt je Woche");
  assert.equal(zaehle(svg, /class="ag-m"/g), 1);
  assert.equal(zaehle(svg, /class="ag-halo"/g), 1);
  assert.equal(zaehle(svg, /class="ag-yr"/g), 2, "obere und untere Marke der Skala");
  assert.ok(svg.includes(">0</text>"), "feste Untergrenze 0");
  assert.ok(svg.includes('text-anchor="start">Okt.') && svg.includes('text-anchor="end">Dez.') && svg.includes('text-anchor="middle">Nov.'));
  assert.ok(svg.includes('aria-label="Training Load"') && svg.includes('role="img"'));
  assert.ok(svg.includes("--ag-c:var(--sp-lauf)"));
  assert.ok(!/#[0-9a-fA-F]{3,8}\b|rgb\(|hsl\(/.test(svg), "keine festen Farben");
});

test("Kurve: zwei Reihen, Lücken trennen die Linie, zu wenig Werte → leer", () => {
  const zwei = AG.kurve([{ werte: [1, 2, 3, 4], farbe: "--mon-fit", flaeche: true }, { werte: [4, 3, 2, 1], farbe: "--mon-erm" }], { h: 96 });
  assert.equal(zaehle(zwei, /class="ag-l"/g), 2);
  assert.equal(zaehle(zwei, /class="ag-fl"/g), 1, "nur die erste Reihe hat eine Fläche");
  const luecke = AG.kurve([{ werte: [1, 2, null, 4, 5], farbe: "--good" }], {});
  assert.equal(zaehle(luecke, /class="ag-l"/g), 2, "zwei Stücke");
  assert.equal(AG.kurve([{ werte: [5], farbe: "--good" }], {}), "");
  assert.equal(AG.kurve([{ werte: [null, null, null], farbe: "--good" }], {}), "");
  assert.equal(AG.kurve([], {}), "");
  assert.equal(AG.kurve(null, {}), "");
  const gleich = AG.kurve([{ werte: [7, 7, 7], farbe: "--good" }], {});
  assert.ok(gleich.startsWith("<svg") && !/NaN|Infinity/.test(gleich), "gleiche Werte ergeben keine NaN");
});

test("Skala: Luft nach oben und unten, feste Grenzen gelten", () => {
  const s = AG.skala([{ werte: [10, 20] }], {});
  assert.ok(s.min < 10 && s.max > 20);
  const f = AG.skala([{ werte: [10, 20] }], { min: 0 });
  assert.equal(f.min, 0);
  assert.ok(f.max > 20, "Obergrenze bekommt Luft");
  const g = AG.skala([{ werte: [10, 20] }], { min: 0, max: 30 });
  assert.deepEqual(g, { min: 0, max: 30 });
  assert.equal(AG.skala([{ werte: [] }], {}), null);
});

test("Monatsachse: Marken an den Monatswechseln, nie dichter als 20 %, höchstens max", () => {
  const mo = []; for (let i = 0; i < 12; i++) { const d = new Date(Date.UTC(2026, 8, 21 + 7 * i)); mo.push(d.toISOString().slice(0, 10)); }
  const a = AG.monatsAchse(mo, 4);
  assert.ok(a.length >= 2 && a.length <= 4, JSON.stringify(a));
  for (let i = 1; i < a.length; i++) assert.ok(a[i].f - a[i - 1].f >= 0.2 - 1e-9, "Abstand " + JSON.stringify(a));
  assert.equal(a[a.length - 1].text, "Dez.", "die jüngste Marke bleibt");
  assert.deepEqual(AG.monatsAchse(["2026-12-01"], 4), []);
  assert.deepEqual(AG.monatsAchse([], 4), []);
  assert.ok(AG.monatsAchse(mo, 2).length <= 2);
});

test("Ampelpunkte: Farben nach Ton, leere Tage als Ring, nichts → leer", () => {
  const p = AG.punkte([{ ton: "gut", text: "1.12.: 8 von 35" }, { ton: "mittel" }, { ton: "schlecht" }, { ton: "leer" }, { ton: "unbekannt" }], "Check-in");
  assert.equal(zaehle(p, /class="ag-dot[ "]/g), 5);
  assert.equal(zaehle(p, /class="ag-dot leer"/g), 2, "leer und unbekannt");
  assert.ok(p.includes("--ag-c:var(--good)") && p.includes("--ag-c:var(--warn)") && p.includes("--ag-c:var(--bad)") && p.includes("--ag-c:var(--line-2)"));
  assert.ok(p.includes('aria-label="Check-in"') && p.includes('title="1.12.: 8 von 35"'));
  assert.equal(AG.punkte([], "x"), "");
  assert.ok(AG.punkte([{ ton: "gut", text: '"><script>' }]).includes("&quot;&gt;&lt;script&gt;"), "Text wird maskiert");
});

test("Erholung: Zonen 67 / 34, Balken aus der Belastung, letzter Tag gefüllt", () => {
  assert.equal(AG.erholungZone(95), "gut");
  assert.equal(AG.erholungZone(67), "gut");
  assert.equal(AG.erholungZone(66), "mittel");
  assert.equal(AG.erholungZone(34), "mittel");
  assert.equal(AG.erholungZone(33), "tief");
  assert.equal(AG.erholungZone(null), null);
  const T = [{ erholung: 78, strain: 8 }, { erholung: 50, strain: 0 }, { erholung: 20, strain: 21 }, { erholung: null, strain: 5 }, { erholung: 95, strain: null }];
  const svg = AG.erholung(T, {});
  assert.equal(zaehle(svg, /class="ag-er( |")/g), 4, "vier Tage mit Erholung");
  assert.equal(zaehle(svg, /class="ag-er ag-er-heute"/g), 1, "nur der letzte Tag ist gefüllt");
  assert.equal(zaehle(svg, /class="ag-bar"/g), 3, "Balken nur bei Belastung über 0");
  assert.ok(svg.includes("--ag-c:var(--good)") && svg.includes("--ag-c:var(--warn)") && svg.includes("--ag-c:var(--bad)"));
  assert.equal(AG.erholung([], {}), "");
  assert.equal(AG.erholung([{ erholung: 50, strain: 3 }], {}), "", "unter zwei Tagen keine Reihe");
  assert.equal(AG.erholung([{ erholung: null, strain: null }, { erholung: null, strain: null }], {}), "");
  assert.ok(AG.erholungLegende().includes("Balken = Belastung"));
});

test("Zonenbalken: Teile ohne Zeit fehlen, Paar mit Prozenten im Text, nichts → leer", () => {
  const z = AG.zonenbalken([10, 0, 30, 0, 60], ["--zc-z1", "--zc-z2", "--zc-z3", "--zc-z4", "--zc-z5"], "Verteilung");
  assert.equal(zaehle(z, /<i /g), 3);
  assert.ok(z.includes("flex:60") && z.includes("var(--zc-z5)"));
  assert.ok(AG.zonenbalken([0, 0], ["--a", "--b"], "keine").includes("ag-zb leer"));
  const v = ["--zc-z1", "--zc-z2", "--zc-z3", "--zc-z4", "--zc-z5"], p = AG.zonenPaar([23, 57, 20, 0, 0], [21, 55, 16, 6, 2], v, { namen: ["Z1", "Z2", "Z3", "Z4", "Z5"] });
  assert.equal(zaehle(p, /class="ag-zb"/g), 2);
  assert.ok(p.includes("geplant: Z1 23 %, Z2 57 %, Z3 20 %") && p.includes("absolviert: Z1 21 %"), "Text für Vorlesegeräte");
  assert.equal(AG.zonenPaar([0, 0, 0, 0, 0], [0, 0, 0, 0, 0], v), "");
  assert.ok(AG.zonenPaar([0, 0, 0, 0, 0], [5, 5, 0, 0, 0], v).includes("geplant: keine Zeit"));
});

test("Laktat klein: Bänder LT1 und LT2 als gestrichelte Linien, Kurve mit Punkten", () => {
  const K = { reihen: [{ punkte: [{ fx: 0, fy: 0.1 }, { fx: 0.3, fy: 0.12 }, { fx: 0.6, fy: 0.2 }, { fx: 1, fy: 0.9 }] }], baender: [{ which: "lt1", f0: 0.3, f1: 0.4 }, { which: "lt2", f0: 0.6, f1: 0.62 }] };
  const svg = AG.laktat(K, { achse: "mmol/l" });
  assert.equal(zaehle(svg, /class="ag-p"/g), 4);
  assert.equal(zaehle(svg, /class="ag-lt"/g), 2);
  assert.equal(zaehle(svg, /class="ag-band"/g), 2);
  assert.ok(svg.includes("--ag-c:var(--lt1)") && svg.includes("--ag-c:var(--lt2)") && svg.includes(">LT1<") && svg.includes(">LT2<") && svg.includes("mmol/l"));
  assert.equal(AG.laktat({ reihen: [{ punkte: [{ fx: 0, fy: 0 }] }], baender: [] }, {}), "", "unter zwei Punkten keine Kurve");
  assert.equal(AG.laktat(null, {}), "");
  assert.equal(AG.laktat({ reihen: [], baender: [] }, {}), "");
  const ohneBand = AG.laktat({ reihen: K.reihen, baender: [] }, {});
  assert.ok(ohneBand.startsWith("<svg") && !ohneBand.includes("ag-lt"));
});

test("Mini-Kurve einer Kennzahl: Linie und Marke, zu wenig Werte → leer", () => {
  const s = AG.spark([154, 153, 155, 152, 151, 149], "--good");
  assert.ok(s.includes("ag-spark") && s.includes("--ag-c:var(--good)") && zaehle(s, /class="ag-l"/g) === 1 && zaehle(s, /class="ag-m"/g) === 1);
  assert.equal(AG.spark([5], "--good"), "");
  assert.equal(AG.spark([], "--good"), "");
  assert.equal(AG.spark([null, null], "--good"), "");
});

test("Training Load je Woche aus UM.wochenlast: zwölf Wochen für die Kurve", () => {
  const acts = [];
  for (let i = 0; i < 12; i++) { const d = new Date(Date.UTC(2026, 8, 21 + 7 * i + 1)).toISOString().slice(0, 10); acts.push({ date: d, sport: i % 2 ? "rad" : "lauf", tss: 60 + 10 * i }); }
  const wl = UM.wochenlast(acts, "2026-12-10", 12, "");
  assert.equal(wl.wochen.length, 12);
  assert.ok(wl.summe > 0);
  const k = AG.kurve([{ werte: wl.wochen.map((w) => Math.round(w.summe)), farbe: "--sp-lauf", flaeche: true, punkte: true }], { min: 0, achse: AG.monatsAchse(wl.wochen.map((w) => w.von)) });
  assert.equal(zaehle(k, /class="ag-p"/g), 12);
  const nurRad = UM.wochenlast(acts, "2026-12-10", 12, "rad");
  assert.ok(nurRad.summe < wl.summe && nurRad.summe > 0, "Sportfilter wirkt");
});

test("Baustein: keine DOM-Zugriffe, keine festen Farben", () => {
  const code = ohneKommentare(R("js/analyse-grafik.js"));
  assert.ok(!/document\.|localStorage|querySelector|innerHTML\s*=/.test(code), "nur Text und Rechnung, keine DOM-Zugriffe");
  assert.ok(!/#[0-9a-fA-F]{3,8}\b|rgb\(|hsl\(/.test(code), "keine festen Farben im Skript");
});

/* ------------------------------------------------------------------ Einbindung, Aussehen, Dokumentation */
test("Einbindung: Skript nach kurve.js, Service Worker, Hooks in Analyse, Laktat und Status", () => {
  const html = R("index.html"), i = (s) => html.indexOf(`<script src="js/${s}.js">`);
  assert.ok(i("kurve") > 0 && i("analyse-grafik") > i("kurve"), "analyse-grafik.js nach kurve.js");
  assert.equal(zaehle(html, /<script src="js\/analyse-grafik\.js"><\/script>/g), 1);
  const sw = R("sw.js");
  assert.match(sw, /const CACHE = "notebook-v99(?:943-analyse-grafik|944-profil-liste|945-profil-blaetter|946-rennen-schritte|947-optionen-heute|948-historie|944-profil-liste|945-profil-blaetter|946-rennen-schritte|947-optionen-heute|948-historie|949-rennen-schwimmen|950-laktat-karte|951-bestleistungen|952-schrift-enduco|953-koerper|954-tagebuch|955-karte-einfach|956-plan-qualitaet|957-status-blatt|958-kalender-karten|959-planvergleich|960-einheit-planen|961-technik|962-trainingsdaten|963-plan|964-abschluss|965-karte-bedienung|966-checkin|967-zahlen|968-monitoring|969-planer-reiter|970-analyse|971-karte-skitour-text|972-effizienz|973-wissen-links|974-karte-zaehlung)-2026-12-1[234]"/);
  assert.ok(sw.includes('"js/analyse-grafik.js"'));
  const v7 = R("js/v7-ui.js");
  for (const k of ["gr.umfang", "gr.ci", "gr.mon", "gr.er", "gr.la", "gr.pv", "leistungFuellen", "data-ag-leistung"]) assert.ok(v7.includes(k), k);
  assert.ok(v7.includes('AGm.pkt("--zc-z2")') || v7.includes('pk("--zc-z2")'), "Punkte in der Legende der Intensität");
  assert.ok(v7.includes("miniBalken(U)"), "ohne Baustein bleibt die bisherige Karte");
  assert.ok(R("js/laktat-ui.js").includes("U.karteKurve = function"));
  assert.ok(R("js/status-verlauf-ui.js").includes("${mini(R)}"));
});

test("Karten: Fallback ohne Grafik, jede Grafik einzeln gesichert, nichts wird neu gerechnet", () => {
  const v7 = ohneKommentare(R("js/v7-ui.js"));
  assert.ok(/const sicher = \(fn\) => \{ try \{ return \(AGm && fn\(\)\) \|\| ""; \} catch/.test(v7), "sicher() fängt Fehler und fehlenden Baustein ab");
  assert.ok(v7.includes("setTimeout(leistungFuellen, 60)"), "Leistungsentwicklung füllt sich nach dem Zeichnen");
  assert.ok(v7.includes("ENUI.ergebnisse()"), "dieselbe Rechnung (mit Zwischenspeicher) wie das Blatt");
  assert.ok(!/bootstrap|V55\(\)\.rechne/i.test(v7.slice(v7.indexOf("function leistungFuellen"), v7.indexOf("const BEREIT"))), "keine eigene Rechnung in der Karte");
});

test("Aussehen: Regeln «ag-» nur mit Variablen, die es in beiden Designs gibt", () => {
  const css = R("css/v6.css"), start = css.indexOf("V9.99.43 analyse-grafik-1.0"), block = css.slice(start);
  assert.ok(start > 0);
  const regeln = block.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(!/#[0-9a-fA-F]{3,8}\b|rgb\(|rgba\(|hsl\(|color-mix|inset\s*:/.test(regeln), "nur Variablen, kein color-mix, kein inset");
  assert.ok(!/\.sub\b/.test(regeln));
  for (const kl of ["ag-svg", "ag-g", "ag-l", "ag-fl", "ag-p", "ag-halo", "ag-m", "ag-bar", "ag-er", "ag-pkt", "ag-dots", "ag-dot", "ag-zb", "ag-paar", "ag-band", "ag-lt", "ag-ltl", "ag-spark", "ag-lz"]) assert.ok(regeln.includes("." + kl), kl);
  const fertig = new Set([...(css + R("index.html")).matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
  const benutzt = new Set([...(regeln + R("js/analyse-grafik.js")).matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]));
  for (const v of benutzt) if (v !== "--ag-c" && v !== "--ag-h") assert.ok(fertig.has(v), "Variable fehlt: " + v);
  for (const v of ["--good", "--warn", "--bad", "--lt1", "--lt2", "--line-2", "--mon-fit", "--mon-erm", "--mon-form", "--sp-lauf", "--zc-z2", "--zc-z3", "--zc-z5"]) assert.ok(fertig.has(v), v);
});

test("Dokumentation: CHANGELOG, Anleitung, Dateiliste, offene Punkte", () => {
  const cl = R("CHANGELOG.md");
  assert.ok(/V9\.99\.43/.test(cl) && /analyse-grafik-1\.0/.test(cl));
  assert.ok(R("docs/anleitung/dateien.md").includes("analyse-grafik.js"));
  assert.ok(R("docs/anleitung/bedienung-design.md").includes("analyse-grafik-1.0"));
  assert.ok(/V9\.99\.43/.test(R("docs/offen-nach-v55.md")));
});
