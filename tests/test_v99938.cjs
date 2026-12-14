/* V9.99.38 – Blatt «Leistungsentwicklung» (entwicklung-blatt-1.0): Kurve über die Zeit (js/kurve.js), Anordnung der Rechnung (js/entwicklung.js), Blätter (js/entwicklung-ui.js).
   Alle Werte in diesem Test sind erfunden. Die Rechnung selbst (Median, Bootstrap, Guards) prüft tests/test_formkurve.cjs; hier geht es um Anordnung, Punktarten, Skala, Zeiger und Einbindung. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const FK = require("../js/formkurve.js");
const KV = require("../js/kurve.js");
const EN = require("../js/entwicklung.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const HEUTE = "2026-12-11";
const blk = (date, hr, o) => ({ date, v: hr, id: "a" + date, name: "E " + date, x: 200, q: { wx: null, alt: 500, dhr: 1, n: 1, ...(o || {}) } });
const P = { von: "2026-09-18", bis: "2026-12-11" }, REF = { von: "2025-09-18", bis: "2025-12-11" };
const PTS = [blk("2026-10-01", 140), blk("2026-10-08", 141), blk("2026-10-15", 139), blk("2026-10-20", 150, { wx: 30 }), blk("2026-03-01", 143),
  blk("2025-10-02", 145), blk("2025-10-09", 146), blk("2025-10-16", 147), blk("2025-10-18", 120, { status: "vorschau" })];
function ergebnis(metric, pts, extra) {
  const r = FK.entwicklung(metric, pts, P, REF);
  return Object.assign(r, { alle: pts, kurz: metric === "rad200" ? "Rad Rolle" : "Laufen 5:30/km", label: metric === "rad200" ? "Rad Rolle: Puls bei 200 W" : "Laufen", sys: metric === "rad200" ? "indoor" : undefined, naechstes: "mehr Blöcke" }, extra || {});
}

test("Version, Zeiträume, Kurvenfenster und Urteilsworte", () => {
  assert.equal(EN.VERSION, "entwicklung-blatt-1.0");
  assert.equal(KV.VERSION, "kurve-1.0");
  assert.deepEqual(EN.ZEITRAEUME.map((z) => z[1]), [4, 12, 52]);
  assert.deepEqual(EN.KURVEN.map((k) => k[0]), ["3M", "6M", "1J", "Alle"]);
  assert.deepEqual(Object.keys(EN.STATUS).sort(), ["nicht beurteilbar", "stabil", "unklar", "verbessert", "verschlechtert"]);
  assert.equal(EN.STATUS.verbessert.wort, "Verbessert");
  assert.equal(EN.STATUS.verschlechtert.ton, "bad");
  assert.equal(EN.zeitraumName(12), "Letzte 12 Wochen");
  assert.equal(EN.referenzName("vorjahr"), "Gleicher Zeitraum im Vorjahr");
});

test("Kurve: Tage, Anteile und Achse", () => {
  assert.equal(KV.tagNr("2026-12-11") - KV.tagNr("2026-12-01"), 10);
  assert.equal(KV.iso(KV.tagNr("2026-12-11") + 30), "2027-01-10");
  assert.equal(KV.anteil("2026-12-06", "2026-12-01", "2026-12-11"), 0.5);
  assert.equal(KV.anteil("2026-11-30", "2026-12-01", "2026-12-11"), null, "ausserhalb des Fensters");
  const kurz = KV.achse("2026-11-11", "2026-12-11", 4), lang = KV.achse("2025-12-11", "2026-12-11", 4);
  assert.deepEqual(kurz.map((a) => a.text), ["11. Nov.", "21. Nov.", "1. Dez.", "11. Dez."]);
  assert.deepEqual(lang.map((a) => a.text), ["Dez. 2025", "Apr. 2026", "Aug. 2026", "Dez. 2026"]);
  assert.equal(kurz[0].f, 0); assert.equal(kurz[3].f, 1);
});

test("Teilstriche: runde Schritte, immer ein Strich ausserhalb der Werte", () => {
  const t = KV.ticks(137.2, 151.9, 4);
  assert.deepEqual(t.schritte, [135, 140, 145, 150, 155]);
  assert.ok(t.min <= 137.2 && t.max >= 151.9);
  const k = KV.ticks(0.8, 1.9, 4);
  assert.deepEqual(k.schritte, [0.5, 1, 1.5, 2]);
});

test("Linienpfad: weich, ohne Überschwingen über die Nachbarpunkte", () => {
  const pts = [{ x: 0, y: 100 }, { x: 10, y: 20 }, { x: 20, y: 100 }, { x: 30, y: 20 }];
  const d = KV.pfad(pts, true);
  assert.match(d, /^M0\.0,100\.0 C/);
  const ys = [...d.matchAll(/C([\d.-]+),([\d.-]+) ([\d.-]+),([\d.-]+)/g)].flatMap((m) => [+m[2], +m[4]]);
  assert.ok(ys.every((y) => y >= 20 && y <= 100), "Steuerpunkte bleiben zwischen den Nachbarn: " + ys);
  const dicht = KV.pfad([{ x: 0, y: 50 }, { x: 100, y: 10 }, { x: 101, y: 90 }, { x: 102, y: 20 }], true);
  const xs = [...dicht.matchAll(/C([\d.-]+),[\d.-]+ ([\d.-]+),[\d.-]+ ([\d.-]+),/g)].map((m) => [+m[1], +m[2], +m[3]]);
  assert.ok(xs.every(([a, b, c], i) => a >= (i ? xs[i - 1][2] : 0) && b <= c && a <= c), "Steuerpunkte in x zwischen den Nachbarn (keine Schleife): " + dicht);
  assert.equal(KV.pfad([{ x: 5, y: 6 }], true), "M5.0,6.0");
  assert.equal(KV.pfad([], true), "");
  assert.equal(KV.pfad(pts, false), "M0.0,100.0 L10.0,20.0 L20.0,100.0 L30.0,20.0");
});

test("Lage: jeder Punkt behält seine Messdaten (x der Messung ist nicht das x im Bild)", () => {
  const L = KV.lage({ von: "2026-12-01", bis: "2026-12-11", skala: { min: 130, max: 150 }, punkte: [{ iso: "2026-12-06", v: 140, x: 200, art: "an" }, { iso: "2026-11-01", v: 140 }, { iso: "2026-12-07", v: null }] });
  assert.equal(L.pts.length, 1, "ausserhalb und ohne Wert fallen weg");
  const p = L.pts[0];
  assert.equal(p.f, 0.5);
  assert.equal(p.p.x, 200, "Originalpunkt mit Wert der Messung (hier Watt)");
  assert.ok(p.x > KV.MASSE.x0 && p.x < KV.MASSE.x1 && p.y > KV.MASSE.ya && p.y < KV.MASSE.yb);
  assert.equal(L.py(150), KV.MASSE.ya); assert.equal(L.py(130), KV.MASSE.yb);
  const rand = KV.lage({ von: "2026-12-01", bis: "2026-12-11", skala: { min: 130, max: 150 }, punkte: [{ iso: "2026-12-05", v: 99 }, { iso: "2026-12-06", v: 500 }] });
  assert.equal(rand.pts[0].y, KV.MASSE.yb, "unter der Skala sitzt der Punkt am unteren Rand");
  assert.equal(rand.pts[1].y, KV.MASSE.ya, "über der Skala am oberen");
});

test("Zeiger: nächster Punkt und Anteil aus der Bildschirmposition", () => {
  const pts = [{ f: 0.1 }, { f: 0.5 }, { f: 0.9 }];
  assert.equal(KV.naechster(pts, 0.46), 1);
  assert.equal(KV.naechster(pts, 0.99), 2);
  assert.equal(KV.naechster([], 0.5), null);
  const rect = { left: 10, width: 340 };
  assert.equal(KV.anteilAusX(rect, KV.MASSE, 10 + KV.MASSE.x0), 0);
  assert.equal(KV.anteilAusX(rect, KV.MASSE, 10 + KV.MASSE.x1), 1);
  assert.equal(KV.anteilAusX(rect, KV.MASSE, -50), 0, "links daneben bleibt bei 0");
  assert.equal(KV.anteilAusX(rect, KV.MASSE, 999), 1);
});

test("Kurve als SVG: Raster, Fläche, Linie, Punkte je Art, Median, letzter Wert, Auswahl, Achse", () => {
  const o = { von: "2026-09-01", bis: "2026-12-01", skala: KV.ticks(135, 150, 3), fmt: (v) => String(v),
    linie: [{ iso: "2026-09-10", v: 140 }, { iso: "2026-10-10", v: 142 }, { iso: "2026-11-10", v: 141 }],
    punkte: [{ iso: "2026-09-10", v: 140, art: "ref" }, { iso: "2026-10-10", v: 142, art: "an" }, { iso: "2026-11-10", v: 141, art: "frei" }, { iso: "2026-11-15", v: 149, art: "hohl" }],
    hlinien: [{ von: "2026-09-01", bis: "2026-12-01", v: 141, klasse: "kv-h-an" }, { von: "2025-09-01", bis: "2025-12-01", v: 145, klasse: "kv-h-ref" }],
    marke: { iso: "2026-11-10", v: 141, text: "141" }, sel: { iso: "2026-10-10", v: 142 }, aria: "Test" };
  const s = KV.svg(o);
  assert.match(s, /^<svg class="kv-svg" viewBox="0 0 340 218"/);
  assert.equal((s.match(/class="kv-g"/g) || []).length, o.skala.schritte.length);
  assert.equal((s.match(/class="kv-fl"/g) || []).length, 1);
  assert.equal((s.match(/class="kv-l"/g) || []).length, 1);
  for (const a of ["an", "ref", "frei", "hohl"]) assert.equal((s.match(new RegExp(`kv-p kv-p-${a}`, "g")) || []).length, 1, a);
  assert.equal((s.match(/kv-h kv-h-an/g) || []).length, 1);
  assert.equal((s.match(/kv-h kv-h-ref/g) || []).length, 0, "Median ausserhalb des Fensters wird nicht gezeichnet");
  assert.match(s, /class="kv-m"/); assert.match(s, /class="kv-mt"[^>]*>141</);
  assert.match(s, /class="kv-sel"/); assert.match(s, /class="kv-sp"/);
  assert.ok(!/NaN|undefined/.test(s));
  const fokus = KV.svg(Object.assign({}, o, { fokus: "an" }));
  assert.equal((fokus.match(/kv-dim/g) || []).length, 3, "alle Punkte ausser dem fokussierten werden blasser");
  const leer = KV.svg({ von: "2026-09-01", bis: "2026-12-01", skala: KV.ticks(0, 1, 3), punkte: [] });
  assert.ok(!/kv-fl|kv-l"|kv-p /.test(leer) && !/NaN/.test(leer));
});

test("Werte und Unterschiede: Pace als m:ss, Minus typografisch, Vorzeichen immer sichtbar", () => {
  assert.deepEqual(EN.wert(FK, { metric: "css" }, 95), { text: "1:35", einheit: "/100 m" });
  assert.deepEqual(EN.wert(FK, { metric: "lauf_hf150" }, 331), { text: "5:31", einheit: "/km" });
  assert.deepEqual(EN.wert(FK, { metric: "rad200" }, 143.84), { text: "143,8", einheit: "bpm" });
  assert.equal(EN.wert(FK, { metric: "rad200" }, null).text, "–");
  assert.equal(EN.diff(FK, { metric: "rad200" }, -1.7).text, "−1,7");
  assert.equal(EN.diff(FK, { metric: "rad200" }, 2.04).text, "+2");
  assert.equal(EN.diff(FK, { metric: "rad200" }, 0).text, "±0");
  assert.equal(EN.diff(FK, { metric: "css" }, -3.2).einheit, "s/100 m");
});

test("Liste: beurteilte Kennzahlen oben, nicht beurteilbare getrennt, Zählung je Urteil", () => {
  const rad = ergebnis("rad200", PTS), lauf = ergebnis("lauf330", []);
  assert.equal(rad.status, "verbessert");
  assert.equal(lauf.status, "nicht beurteilbar");
  const L = EN.liste([lauf, rad]);
  assert.deepEqual(L.bewertet.map((r) => r.metric), ["rad200"]);
  assert.deepEqual(L.offen.map((r) => r.metric), ["lauf330"]);
  const Z = EN.zaehlung(L.bewertet);
  assert.deepEqual(Z.map((z) => [z.status, z.n, z.wort]), [["verbessert", 1, "Verbessert"]]);
  const z = EN.zeile(FK, rad);
  assert.equal(z.key, "rad200:indoor");
  assert.equal(z.name, "Rad Rolle");
  assert.equal(z.wort, "Verbessert");
  assert.equal(z.ton, "good");
  assert.equal(z.rechts, "−6");
  assert.equal(z.einheit, "bpm");
  assert.match(z.sub, /^140 gegen 146 bpm · n 3 gegen 3/);
  assert.ok(z.vorlaeufig && /vorläufig/.test(z.sub), "unter 6 Messungen je Seite heisst vorläufig");
  assert.equal(EN.offenText(lauf), "keine Messung");
  assert.equal(EN.offenText({ n: { P: 1, R: 4 } }), "1 gegen 4 Messungen");
  assert.equal(EN.schluessel(lauf), "lauf330");
  assert.equal(EN.name(rad), "Rad Rolle");
});

test("Guards: jeder Ausschlussgrund hat einen Satz, ein sauberer Wert keinen", () => {
  const g = (q) => EN.grund(FK, { v: 140, q });
  assert.equal(g({ wx: 30 }), "Hitze ab 25 °C");
  assert.equal(g({ alt: 1600 }), "Höhe ab 1500 m");
  assert.equal(g({ dhr: 9 }), "unruhiger Puls im Block");
  assert.equal(g({ status: "vorschau" }), "noch Vorschau (nicht bestätigt)");
  assert.equal(g({ nicht: true }), "krank, kurz danach oder Ruhepuls erhöht");
  assert.equal(g({}), null);
});

test("Fenster der Kurve: 3 Monate, 6 Monate, 1 Jahr, alle Messungen (sonst 8 Wochen)", () => {
  assert.deepEqual(EN.fenster(FK, HEUTE, "3M", []), { key: "3M", von: "2026-09-11", bis: HEUTE });
  assert.deepEqual(EN.fenster(FK, HEUTE, "6M", []), { key: "6M", von: "2026-06-12", bis: HEUTE });
  assert.deepEqual(EN.fenster(FK, HEUTE, "1J", []), { key: "1J", von: "2025-12-11", bis: HEUTE });
  assert.deepEqual(EN.fenster(FK, HEUTE, "Alle", [{ date: "2024-03-05" }, { date: "2026-01-01" }]), { key: "Alle", von: "2024-03-05", bis: HEUTE });
  assert.equal(EN.fenster(FK, HEUTE, "Alle", []).von, "2026-10-16");
});

test("Punkte: Zeitraum, Referenz, dazwischen, ausgeschlossen – die Linie läuft nur durch zählende Werte", () => {
  const r = ergebnis("rad200", PTS), fe = EN.fenster(FK, HEUTE, "Alle", PTS), re = EN.reihe(FK, r, fe);
  const art = Object.fromEntries(re.punkte.map((p) => [p.iso, p.art]));
  assert.deepEqual(art, { "2025-10-02": "ref", "2025-10-09": "ref", "2025-10-16": "ref", "2025-10-18": "hohl", "2026-03-01": "frei", "2026-10-01": "an", "2026-10-08": "an", "2026-10-15": "an", "2026-10-20": "hohl" });
  const grund = Object.fromEntries(re.punkte.filter((p) => p.grund).map((p) => [p.iso, p.grund]));
  assert.deepEqual(grund, { "2025-10-18": "noch Vorschau (nicht bestätigt)", "2026-10-20": "Hitze ab 25 °C" });
  assert.ok(!re.linie.some((p) => p.iso === "2026-10-20" || p.iso === "2025-10-18"), "ausgeschlossene Werte stehen nicht in der Linie");
  assert.equal(re.linie.length, 7);
  assert.deepEqual(re.linie.map((p) => p.iso), [...re.linie.map((p) => p.iso)].sort(), "alt → neu");
  assert.equal(re.punkte.filter((p) => p.art === "an").length, r.n.P, "Punkte «Zeitraum» = n der Zeile");
  assert.equal(re.punkte.filter((p) => p.art === "ref").length, r.n.R, "Punkte «Referenz» = n der Zeile");
});

test("Mediane und Skala: ausgeschlossene Ausreisser dehnen die Skala nicht, Mediane gehören dazu", () => {
  const r = ergebnis("rad200", PTS), fe = EN.fenster(FK, HEUTE, "Alle", PTS), re = EN.reihe(FK, r, fe), med = EN.mediane(r);
  assert.deepEqual(med.map((m) => [m.klasse, m.v]), [["kv-h-an", 140], ["kv-h-ref", 146]]);
  const sk = EN.skala(re, EN.sichtbar(med, fe));
  assert.ok(sk.min <= 139 && sk.max >= 147, JSON.stringify(sk));
  assert.ok(sk.min >= 130 && sk.max <= 155, "weder die 120 (Vorschau) noch die 150 (Hitze) ziehen die Skala auf: " + JSON.stringify(sk));
  const eng = EN.fenster(FK, HEUTE, "3M", PTS);
  assert.equal(EN.sichtbar(med, eng).length, 1, "die Referenz vom Vorjahr liegt ausserhalb des Dreimonatsfensters");
  assert.deepEqual(EN.skala({ punkte: [] }, []).schritte.length >= 2, true);
});

test("Achsenbeschriftung: Pace als m:ss, sonst so viele Stellen, wie der Teilstrich braucht", () => {
  const f1 = EN.achsText(FK, { metric: "rad200" }, { schritt: 5 }), f2 = EN.achsText(FK, { metric: "laktat" }, { schritt: 0.5 }), f3 = EN.achsText(FK, { metric: "css" }, { schritt: 5 });
  assert.equal(f1(145), "145");
  assert.equal(f2(1.5), "1,5");
  assert.equal(f3(95), "1:35");
});

test("Je Jahr: Median je Kalenderjahr, jüngstes zuerst, mittlere Hälfte erst ab vier Werten", () => {
  const r = ergebnis("rad200", PTS), J = EN.jahre(FK, r);
  assert.deepEqual(J.map((j) => j.jahr), ["2026", "2025"]);
  assert.equal(J[0].n, 5);
  assert.equal(J[0].q25, 140, "fünf Werte (140, 141, 139, 150, 143): ab vier wird die mittlere Hälfte gezeigt");
  assert.equal(J[1].n, 4);
  assert.ok(J[1].q25 != null);
  const kurz = EN.jahre(FK, ergebnis("rad200", PTS.slice(5, 7)));
  assert.equal(kurz[0].q25, null, "bei zwei Werten keine Streuung");
});

test("Auswahl einer Messung: Datum, Wert, Leistung der Messung, ob sie zählt und warum nicht", () => {
  const r = ergebnis("rad200", PTS), fe = EN.fenster(FK, HEUTE, "Alle", PTS), re = EN.reihe(FK, r, fe);
  const von = (iso) => re.punkte.find((p) => p.iso === iso);
  const a = EN.auswahl(FK, r, von("2026-10-08"));
  assert.match(a.titel, /8\. Okt\. 2026 · E 2026-10-08$/);
  assert.deepEqual(a.wert, { text: "141", einheit: "bpm" });
  assert.equal(a.bei, "bei 200 W");
  assert.equal(a.zaehlt, "Zählt im Vergleich (Zeitraum)");
  assert.equal(EN.auswahl(FK, r, von("2025-10-02")).zaehlt, "Zählt im Vergleich (Referenz)");
  assert.equal(EN.auswahl(FK, r, von("2026-03-01")).zaehlt, "Liegt ausserhalb der beiden Vergleichszeiträume");
  assert.equal(EN.auswahl(FK, r, von("2026-10-20")).zaehlt, "Zählt nicht: Hitze ab 25 °C");
  assert.match(EN.auswahl(FK, r, von("2026-10-20")).teile, /30 °C/);
});

test("So wurde gerechnet: Quelle, Vergleich, Grenzen, Unsicherheit, Urteil; allgemeine Regeln", () => {
  const r = ergebnis("rad200", PTS), t = EN.rechnung(FK, r);
  assert.deepEqual(t.map((x) => x[0]), ["Quelle", "Vergleich", "Was nicht zählt", "Unsicherheit", "Urteil"]);
  assert.match(t[0][1], /je Gerätesystem getrennt/);
  assert.match(t[1][1], /2026-09-18 bis 2026-12-11 gegen 2025-09-18 bis 2025-12-11/);
  assert.match(t[2][1], /1 Hitze ab 25 °C/); assert.match(t[2][1], /1 Vorschau/);
  assert.match(t[3][1], /2000 Bootstrap/);
  assert.match(t[4][1], /Messschwelle \(3 bpm\)/);
  const g = EN.regeln(FK);
  assert.deepEqual(g.map((x) => x[0]), ["Vergleich", "Rad", "Laufen", "Laktat und CSS", "Was nicht zählt", "Unsicherheit", "Urteil"]);
  assert.ok(g.every((x) => x[1].length > 30));
});

test("Gerätesysteme: Namen ohne Mischung", () => {
  assert.equal(EN.sysText("indoor"), "Rolle (Zwift)");
  assert.equal(EN.sysText("rennrad"), "Rennrad draussen");
  assert.equal(EN.sysText("mtb"), "MTB/Gravel draussen");
});

test("V55: Zustand und Rechnung stehen dem Blatt zur Verfügung, die bisherige Seite bleibt", () => {
  const v = R("js/v55.js");
  assert.match(v, /V\.zustand = ST; V\.rechne = \(C\) => rechne\(C\); V\.perioden = \(C\) => perioden\(C\);/);
  assert.match(v, /V\.entwicklung = function/, "alte Seite «Meine Entwicklung» ist unverändert da");
  assert.match(R("index.html"), /id="dev-card"/);
});

test("Skripte in index.html: nach erholung-ui.js, kurve vor entwicklung vor entwicklung-ui, je einmal; im Offline-Paket", () => {
  const h = R("index.html");
  const pos = (f) => h.indexOf(`<script src="js/${f}"></script>`);
  assert.ok(pos("erholung-ui.js") > 0 && pos("kurve.js") > pos("erholung-ui.js") && pos("entwicklung.js") > pos("kurve.js") && pos("entwicklung-ui.js") > pos("entwicklung.js"));
  for (const f of ["kurve", "entwicklung", "entwicklung-ui"]) assert.equal((h.match(new RegExp(`<script src="js/${f}\\.js"></script>`, "g")) || []).length, 1, f);
  const s = R("sw.js");
  for (const f of ["js/kurve.js", "js/entwicklung.js", "js/entwicklung-ui.js"]) assert.ok(s.includes(`"${f}"`), f);
  assert.match(s, /const CACHE = "notebook-v99(?:938-entwicklung|939-planunter|940-umfang|941-heute-enduco|942-reaktionen-ausdauer)-2026-12-11"|const CACHE = "notebook-v99943-analyse-grafik-2026-12-12"|const CACHE = "notebook-v99944-profil-liste-2026-12-12"|const CACHE = "notebook-v99945-profil-blaetter-2026-12-12"|const CACHE = "notebook-v99946-rennen-schritte-2026-12-12"|const CACHE = "notebook-v99947-optionen-heute-2026-12-12"|const CACHE = "notebook-v99948-historie-2026-12-12"|const CACHE = "notebook-v99949-rennen-schwimmen-2026-12-12"|const CACHE = "notebook-v99950-laktat-karte-2026-12-12"|const CACHE = "notebook-v99951-bestleistungen-2026-12-12"|const CACHE = "notebook-v99952-schrift-enduco-2026-12-13"|const CACHE = "notebook-v99953-koerper-2026-12-13"|const CACHE = "notebook-v99954-tagebuch-2026-12-13"|const CACHE = "notebook-v99955-karte-einfach-2026-12-13"|const CACHE = "notebook-v99956-plan-qualitaet-2026-12-13"|const CACHE = "notebook-v99957-status-blatt-2026-12-13"|const CACHE = "notebook-v99958-kalender-karten-2026-12-13"|const CACHE = "notebook-v99959-planvergleich-2026-12-13"|const CACHE = "notebook-v99960-einheit-planen-2026-12-13"|const CACHE = "notebook-v99961-technik-2026-12-14"|const CACHE = "notebook-v99962-trainingsdaten-2026-12-14"|const CACHE = "notebook-v999(?:63-plan|64-abschluss|65-karte-bedienung|66-checkin|67-zahlen|68-monitoring|69-planer-reiter|70-analyse|71-karte-skitour-text|72-effizienz|73-wissen-links|74-karte-zaehlung)-2026-12-14"/);
});

test("Analyse: Karte «Leistungsentwicklung» öffnet das Blatt, «Alle Details» führt in die alte Seite", () => {
  const u = R("js/v7-ui.js");
  assert.match(u, /karte\("leistung", "trend", "Leistungsentwicklung"/);
  assert.match(u, /b\.dataset\.ziel === "leistung" && window\.ENUI/);
  assert.match(u, /ENUI\.blatt\(\{ sport: FS, detail: \(\) => geh\("leistung"\) \}\)/);
  assert.ok(u.indexOf('b.dataset.ziel === "leistung"') < u.indexOf('b.dataset.ziel === "umfang"'), "vor der allgemeinen Verzweigung");
  assert.match(u, /Bestleistungen/, "Link auf die Bestleistungen der alten Seite bleibt");
});

test("Blätter: kein Chart.js, kein Auswahlfeld, Zahlen aus der Logik, alle Unterblätter, Zeiger und Tasten", () => {
  const ui = R("js/entwicklung-ui.js");
  assert.ok(!/C\.chart\(|new Chart\(/.test(ui), "eigenes SVG statt Chart.js");
  assert.ok(!/<select/.test(ui), "keine Auswahlfelder");
  assert.ok(!/class="hint"/.test(ui), "kein p.hint");
  for (const id of ["entwicklung", "entwicklung-offen", "entwicklung-pruefen", "entwicklung-regeln", "entwicklung-vergleich", "entwicklung-detail", "entwicklung-system", "entwicklung-jahre", "entwicklung-rechnung"]) assert.ok(ui.includes(`"${id}"`), id);
  for (const f of ["E.liste(", "E.zaehlung(", "E.zeile(", "EN().regeln(", "EN().rechnung(", "E.jahre(", "E.fenster(", "E.reihe(", "E.mediane(", "E.skala(", "E.auswahl(", "K.svg(", "F.entwicklungAntworten("]) assert.ok(ui.includes(f), f);
  assert.match(ui, /V55\(\)\.rechne/, "dieselbe Rechnung wie die bisherige Seite");
  assert.match(ui, /V55\(\)\.zustand/, "dieselbe Auswahl wie die bisherige Seite");
  for (const w of ["Alle Details ansehen", "Auswahl zurücksetzen", "Nicht beurteilbar", "Als Nächstes prüfen", "Vergleich ändern", "So wurde gerechnet", "Übernehmen"]) assert.ok(ui.includes(w), w);
  assert.match(ui, /pointerdown/); assert.match(ui, /pointercancel/); assert.match(ui, /ArrowLeft/);
  assert.match(ui, /< 5\)/, "Finger: erst nach waagrechtem Ziehen wählen");
  assert.match(ui, /hatAuswahl/, "Esc hebt nur die Auswahl auf, sonst schliesst es das Blatt");
});

test("Texte: Du-Form, keine Diagnose, keine Trainingsvorgabe", () => {
  const ui = R("js/entwicklung-ui.js");
  assert.match(ui, /keine Diagnose und keine Trainingsvorgabe/);
  assert.match(ui, /kein Sprachmodell/);
  const ohneKommentar = ui.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(!/\bIhr(?:e|en|er|em|es)?\b|\bSie (?:haben|können|sind|müssen|sollten|dürfen)\b/.test(ohneKommentar), "Du-Form");
});

test("CSS: Klassen vorhanden, nur Variablen, weder inset noch color-mix noch feste Farben", () => {
  const c = R("css/v6.css");
  const b = c.slice(c.indexOf("/* V9.99.38 entwicklung-blatt-1.0"));
  assert.ok(b.length > 500, "Abschnitt vorhanden");
  for (const k of [".en-zeit", ".en-plot", ".en-leg", ".en-karte", ".en-diff", ".en-frei", ".en-wahl", ".kv-svg", ".kv-g", ".kv-fl", ".kv-l", ".kv-h-an", ".kv-h-ref", ".kv-p-an", ".kv-p-ref", ".kv-p-frei", ".kv-p-hohl", ".kv-dim", ".kv-m", ".kv-mt", ".kv-sel", ".kv-sp", ".kv-xl", ".kv-yr"]) assert.ok(b.includes(k), k);
  const ohne = b.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(!/\binset\s*:/.test(ohne), "kein inset");
  assert.ok(!/color-mix/.test(ohne), "kein color-mix");
  assert.ok(!/#[0-9a-fA-F]{3,8}\b|\brgba?\(/.test(ohne), "keine festen Farben");
  const comments = (b.match(/\/\*[\s\S]*?\*\//g) || []).join(" ");
  assert.ok(!/color-mix|\binset\b/.test(comments), "auch nicht in Kommentaren");
  assert.match(ohne, /\.kv-svg \{[^}]*touch-action: pan-y/, "senkrechtes Wischen scrollt das Blatt");
});

test("Dokumentation: CHANGELOG, offene Punkte, Dateien, Bedienung, Testliste", () => {
  assert.match(R("CHANGELOG.md"), /## V9\.99\.38/);
  assert.match(R("docs/offen-nach-v55.md"), /329/);
  const d = R("docs/anleitung/dateien.md");
  for (const f of ["kurve.js", "entwicklung.js", "entwicklung-ui.js"]) assert.ok(d.includes(f), f);
  assert.match(R("docs/anleitung/bedienung-design.md"), /Leistungsentwicklung/);
  assert.match(R("CLAUDE.md"), /durchklick_entwicklung\.py/);
  assert.ok(fs.existsSync(path.join(__dirname, "..", "tools", "durchklick_entwicklung.py")));
});
