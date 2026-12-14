/* V9.99.36 erholung-blatt-1.0 – Blätter «Erholung» und «Monitoring»: Rechenlogik (js/erholung.js), Einbindung (index.html, sw.js, Analyse-Karten), CSS-Regeln.
   Alle Werte sind erfunden. Die Darstellung selbst prüft tools/durchklick_erholung.py (Chrome gegen die Demo). */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const FK = require("../js/formkurve.js");
const ER = require("../js/erholung.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const HEUTE = "2026-12-11";
/* Erfundene 80 Tage: HRV und Ruhepuls wechseln um einen Mittelwert, jeder zweite Tag mit Einheit. */
function daten(opt) {
  opt = opt || {};
  const days = [], activities = [];
  for (let i = 0; i < 80; i++) {
    const date = FK.addDays(HEUTE, -79 + i);
    days.push({ date, hrv: 80 + (i % 2 ? 4 : -4), rhr: 50 + (i % 2 ? 1 : -1), sleepScore: 70 + (i % 5), sleepH: 7 + (i % 3) / 10 });
    if (i % 2) activities.push({ date, tss: 80 });
  }
  if (opt.ohneHeute) { const k = days.findIndex((d) => d.date === HEUTE); days[k] = { date: HEUTE }; }
  return { days, activities };
}

test("Version und Zeiträume", () => {
  assert.equal(ER.VERSION, "erholung-blatt-1.0");
  assert.deepEqual(ER.ZEITRAEUME.map((z) => z[1]), [7, 28, 90]);
  assert.deepEqual(ER.MON_ZEITRAEUME.map((z) => z[0]), ["1M", "3M", "6M", "1J"]);
  assert.equal(ER.zeitraum(ER.ZEITRAEUME, "28T")[1], 28);
  assert.equal(ER.zeitraum(ER.ZEITRAEUME, "xyz")[0], "28T", "unbekannt: mittlerer Zeitraum");
});

test("Datum: Wochentag und Monat ausgeschrieben, ohne führende Nullen", () => {
  assert.equal(ER.datumLang("2026-12-11"), "Fr., 11. Dez. 2026");
  assert.equal(ER.datumLang("2026-12-11", false), "Fr., 11. Dez.");
  assert.equal(ER.datumKurz("2026-10-02"), "2. Okt.");
  assert.equal(ER.datumKurz("2025-12-11", true), "11. Dez. 2025");
  assert.equal(ER.datumZiffern("2026-09-05"), "5.9.");
  assert.equal(ER.datumLang("kaputt"), "");
});

test("Teilstriche: runde Schritte, Minus bis unter null", () => {
  const t = ER.ticks(0, 87, 3);
  assert.deepEqual(t.schritte, [0, 50, 100]);
  assert.equal(t.min, 0);
  assert.equal(t.max, 100);
  const u = ER.ticks(-23, 14, 2);
  assert.deepEqual(u.schritte, [-40, -20, 0, 20]);
  assert.ok(u.min <= -23 && u.max >= 14);
});

test("Linie in Stücken: Lücken trennen, jedes Stück behält seine Tage", () => {
  const s = ER.stuecke([1, 2, null, 4, null, null, 7, 8, 9]);
  assert.deepEqual(s.map((x) => x.map((p) => p.i)), [[0, 1], [3], [6, 7, 8]]);
  assert.deepEqual(ER.stuecke([null, null]), []);
  const d = ER.pfad([{ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 20, y: 0 }], true);
  assert.match(d, /^M0\.0,0\.0/);
  assert.match(d, /C/);
  assert.ok(!/NaN/.test(d));
  assert.equal(ER.pfad([{ x: 0, y: 5 }, { x: 10, y: 5 }], false), "M0.0,5.0 L10.0,5.0");
});

test("Jüngster Tag mit Morgenwerten: heute, sonst bis 8 Tage zurück, nie eine andere Nacht für heute", () => {
  const D = daten();
  assert.equal(ER.tag(FK, D, HEUTE), HEUTE);
  const o = daten({ ohneHeute: true });
  assert.equal(ER.tag(FK, o, HEUTE), FK.addDays(HEUTE, -1));
  const R1 = ER.reihe(FK, o, HEUTE, 7);
  assert.equal(R1.istHeute, false);
  assert.equal(R1.T.length, 7);
  assert.equal(R1.T[6].date, FK.addDays(HEUTE, -1));
  const leer = { days: [{ date: HEUTE }], activities: [] };
  assert.equal(ER.tag(FK, leer, HEUTE), HEUTE, "ohne alle Werte: heute");
  assert.equal(ER.reihe(FK, D, HEUTE, 28).T.length, 28);
});

test("Stand für die Karte: Werte des jüngsten Tags wie im Blatt", () => {
  const D = daten();
  const s = ER.stand(FK, D, HEUTE), T = ER.reihe(FK, D, HEUTE, 7).T;
  assert.equal(s.tag, HEUTE);
  assert.equal(s.istHeute, true);
  const x = T[T.length - 1];
  assert.equal(s.r.erholung, x.erholung);
  assert.equal(s.r.schlaf, x.schlaf);
  assert.equal(s.r.strain, x.strain);
});

test("Zone und Worte: dieselben Grenzen wie die Ringe (ab 67 grün, ab 34 gelb)", () => {
  for (const [v, z] of [[100, "gut"], [67, "gut"], [66, "mittel"], [34, "mittel"], [33, "tief"], [0, "tief"], [null, null]]) assert.equal(ER.zone(FK, v), z, String(v));
  assert.equal(ER.WORT.gut, "Gut erholt");
  assert.equal(ER.ZONEN_VAR.mittel, "--wh-gelb");
  assert.equal(ER.zoneTon("gut"), "good");
  assert.equal(ER.zoneTon(null), "muted");
  assert.equal(ER.hrvText(-1.2), "klar unter deinem Normal");
  assert.equal(ER.hrvText(0.1), "im Normal");
  assert.equal(ER.hrvText(0.9), "über deinem Normal");
  assert.equal(ER.rhrText(1.1), "klar erhöht");
  assert.equal(ER.rhrText(-0.8), "tiefer als sonst");
  assert.equal(ER.hrvText(null), "");
});

test("Kopf und Zeilen: Zahlen kommen aus ringeVerlauf, fehlende Werte bleiben leer", () => {
  const D = daten(), x = ER.reihe(FK, D, HEUTE, 7).T[6];
  const k = ER.kopf(FK, x);
  assert.equal(k.wert, x.erholung);
  assert.equal(k.zone, ER.zone(FK, x.erholung));
  assert.equal(k.wort, ER.WORT[k.zone]);
  assert.ok(k.satz.length > 5);
  const z = ER.zeilen(FK, x, { fmt: (v, n) => String(+v.toFixed(n)), std: (h) => `${h} h` });
  assert.deepEqual(z.map((r) => r.k), ["erholung", "schlaf", "belastung", "hrv", "rhr"]);
  assert.equal(z[0].gross, String(x.erholung));
  assert.equal(z[0].einheit, "%");
  assert.equal(z[1].gross, String(x.schlaf));
  assert.match(z[1].sub, /Garmin-Schlafwert/);
  assert.ok(!/ h h/.test(z[1].sub), "Stunden nur einmal");
  assert.equal(z[2].einheit, "von 21");
  assert.equal(z[3].einheit, "ms");
  assert.equal(z[4].einheit, "bpm");
  const leer = ER.zeilen(FK, { date: HEUTE }, {});
  assert.equal(leer[0].gross, "–");
  assert.equal(leer[0].einheit, "");
  assert.equal(leer[1].sub, "Nacht fehlt");
  assert.equal(leer[3].sub, "fehlt");
  assert.deepEqual(ER.zeilen(FK, null), []);
  assert.equal(ER.kopf(FK, { date: HEUTE }).wert, null);
  assert.equal(ER.kopf(FK, { date: HEUTE }).wort, "Offen");
  const teil = ER.zeilen(FK, Object.assign({}, x, { strain: 5, tss: 40, belastungOffen: false }), { teil: true });
  assert.match(teil[2].sub, /\(bisher\)/);
  const offen = ER.zeilen(FK, Object.assign({}, x, { belastungOffen: true }), {});
  assert.match(offen[2].sub, /noch offen/);
});

test("Achse: sieben Tage mit Wochentag, sonst drei bis vier Datumsmarken mit Anfang und Ende", () => {
  const D = daten();
  const a7 = ER.achse(ER.reihe(FK, D, HEUTE, 7).T);
  assert.equal(a7.length, 7);
  assert.deepEqual(a7[6].zeilen, ["Fr", "11."]);
  assert.equal(a7[0].zeilen[1], "5.12.", "erster Tag trägt den Monat");
  const a28 = ER.achse(ER.reihe(FK, D, HEUTE, 28).T);
  assert.ok(a28.length >= 3 && a28.length <= 4);
  assert.equal(a28[0].i, 0);
  assert.equal(a28[a28.length - 1].i, 27);
  for (let i = 1; i < a28.length; i++) assert.ok(a28[i].fx > a28[i - 1].fx);
});

test("Graf: Anteile 0 bis 1, Belastung auf 21 begrenzt, Teilstriche wie WHOOP", () => {
  const T = ER.reihe(FK, daten(), HEUTE, 28).T, G = ER.graf(FK, T);
  assert.equal(G.n, 28);
  assert.equal(G.spalten.length, 28);
  assert.deepEqual(G.links.map((t) => t.v), [0, 7, 14, 21]);
  assert.deepEqual(G.rechts.map((t) => t.v), [0, 33, 66, 100]);
  for (const c of G.spalten) {
    assert.ok(c.fx > 0 && c.fx < 1);
    if (c.erh != null) assert.ok(c.erh >= 0 && c.erh <= 1);
    if (c.strain != null) assert.ok(c.strain >= 0 && c.strain <= 1);
    if (c.erh != null) assert.ok(["gut", "mittel", "tief"].includes(c.zone));
  }
  const x = T[27], c = G.spalten[27];
  assert.equal(c.erhWert, x.erholung);
  assert.equal(c.schlafWert, x.schlaf);
  assert.equal(ER.graf(FK, [{ date: HEUTE, strain: 40 }]).spalten[0].strain, 1, "über 21 wird bei 1 gekappt");
});

test("Referenz HRV und Ruhepuls: Band aus den 60 Tagen davor, erst ab 14 Werten", () => {
  const D = daten(), T = ER.reihe(FK, D, HEUTE, 7).T;
  const h = ER.referenz(FK, D, T, "hrv"), r = ER.referenz(FK, D, T, "rhr");
  assert.equal(h.punkte.length, 7);
  assert.equal(h.punkte[6].v, 76 + 8 * (79 % 2), "letzter Tag: erfundener HRV-Wert");
  for (const p of h.punkte) { assert.ok(p.lo != null && p.hi != null && p.lo < p.hi); assert.ok(p.lo > 60 && p.hi < 100); }
  assert.ok(r.punkte.every((p) => p.lo < p.hi));
  assert.ok(h.ticks.min <= Math.min(...h.punkte.map((p) => p.lo)) && h.ticks.max >= Math.max(...h.punkte.map((p) => p.hi)));
  const kurz = { days: D.days.slice(-10), activities: [] };
  const rk = ER.referenz(FK, kurz, ER.reihe(FK, kurz, HEUTE, 3).T, "hrv");
  assert.ok(rk.punkte.every((p) => p.lo == null && p.hi == null), "unter 14 Vergleichstage: kein Band");
  assert.equal(ER.referenz(FK, { days: [], activities: [] }, [{ date: HEUTE }], "hrv"), null, "ohne Werte: null");
});

test("Tagesliste: neuester Tag zuerst mit «heute» und «gestern»", () => {
  const T = ER.reihe(FK, daten(), HEUTE, 7).T, Z = ER.tage(FK, T, HEUTE);
  assert.equal(Z.length, 7);
  assert.equal(Z[0].date, HEUTE);
  assert.equal(Z[0].bezug, "heute");
  assert.equal(Z[1].bezug, "gestern");
  assert.equal(Z[2].bezug, "");
});

/* ---- Monitoring ---- */
function pmcReihe() {
  const P = [];
  for (let i = 0; i < 120; i++) {
    const date = FK.addDays(HEUTE, -119 + i), ctl = 40 + i * 0.2, atl = 45 + 10 * Math.sin(i / 5);
    P.push({ date, ctl, atl, last: i % 2 ? 70 : 0 });
  }
  return P;
}

test("Monitoring-Reihe: endet gestern, Pfeil zurück schiebt um volle Zeiträume", () => {
  const P = pmcReihe(), a = ER.monReihe(FK, P, HEUTE, 30, 0), b = ER.monReihe(FK, P, HEUTE, 30, 1);
  assert.equal(a.length, 30);
  assert.equal(a[29].date, FK.addDays(HEUTE, -1), "Stand zu Tagesbeginn: heute zählt nicht");
  assert.equal(b[29].date, FK.addDays(a[0].date, -1));
  assert.equal(b[0].date, FK.addDays(b[29].date, -29));
  const A = FK.pmcAnzeige(P.find((p) => p.date === a[29].date));
  assert.equal(a[29].fitness, A.fitness);
  assert.equal(a[29].ermuedung, A.ermuedung);
  assert.equal(a[29].form, A.fitness - A.ermuedung, "Form aus den gerundeten Werten");
  assert.equal(ER.monReihe(FK, [], HEUTE, 7, 0).every((r) => r.fitness == null), true);
});

test("Monitoring: früher ja/nein, gewählter Tag, Änderung gegenüber dem ersten Tag", () => {
  const P = pmcReihe(), Rz = ER.monReihe(FK, P, HEUTE, 30, 0);
  assert.equal(ER.monFrueher(FK, P, Rz), true);
  const alt = ER.monReihe(FK, P, HEUTE, 30, 3);
  assert.equal(ER.monFrueher(FK, P, alt), false, "vor dem ersten Wert gibt es nichts mehr");
  const s = ER.monStand(Rz, null);
  assert.equal(s.i, 29);
  assert.equal(s.ausgewaehlt, false);
  assert.equal(s.seit, Rz[0].date);
  assert.equal(s.d.fitness, Rz[29].fitness - Rz[0].fitness);
  assert.equal(s.d.form, Rz[29].form - Rz[0].form);
  const w = ER.monStand(Rz, 10);
  assert.equal(w.i, 10);
  assert.equal(w.ausgewaehlt, true);
  assert.equal(w.date, Rz[10].date);
  assert.equal(ER.monStand(Rz, 0).d.fitness, null, "erster Tag: keine Änderung");
  assert.equal(ER.monStand(ER.monReihe(FK, [], HEUTE, 7, 0), null), null);
  assert.equal(ER.deltaText(14), "+14");
  assert.equal(ER.deltaText(-4), "−4");
  assert.equal(ER.deltaText(0), "0");
  assert.equal(ER.deltaText(null), "");
});

test("Monitoring-Graf: eine Skala oben ab null, Form unten mit Nulllinie, Achse mit Anfang und Ende", () => {
  const Rz = ER.monReihe(FK, pmcReihe(), HEUTE, 90, 0), G = ER.monGraf(Rz);
  assert.equal(G.n, 90);
  assert.equal(G.oben.min, 0);
  assert.ok(G.oben.max >= Math.max(...Rz.flatMap((r) => [r.fitness, r.ermuedung])));
  assert.ok(G.unten.min <= Math.min(...Rz.map((r) => r.form)) && G.unten.max >= Math.max(0, ...Rz.map((r) => r.form)));
  assert.ok(G.nullFo > 0 && G.nullFo < 1, "Nulllinie liegt im Feld");
  for (const p of G.fit) if (p) assert.ok(p.f >= 0 && p.f <= 1);
  for (const p of G.form) if (p) assert.ok(p.f >= 0 && p.f <= 1 && p.f0 === G.nullFo);
  assert.ok(G.achse.length >= 3 && G.achse.length <= 4);
  assert.equal(G.achse[0].i, 0);
  assert.equal(G.achse[G.achse.length - 1].i, 89);
  assert.equal(ER.monGraf(ER.monReihe(FK, [], HEUTE, 7, 0)), null, "ohne Werte: kein Graf");
  const jahr = ER.monGraf(ER.monReihe(FK, pmcReihe(), HEUTE, 365, 0));
  assert.ok(jahr.achse.length <= 3, "Jahresblick: Marken mit Jahr brauchen Platz");
  assert.match(jahr.achse[0].text, /\d{4}$/);
});

test("Welcher Tag liegt unter dem Finger", () => {
  assert.equal(ER.naechster(7, 0), 0);
  assert.equal(ER.naechster(7, 1), 6);
  assert.equal(ER.naechster(7, 0.5), 3);
  assert.equal(ER.naechster(7, -3), 0);
  assert.equal(ER.naechster(7, 9), 6);
  assert.equal(ER.naechster(0, 0.5), null);
  assert.equal(ER.naechster(7, NaN), null);
});

/* ---- Einbindung ---- */
test("Skripte in index.html: nach laktat-ui.js, je einmal; im Offline-Paket", () => {
  const h = R("index.html");
  const pos = (f) => h.indexOf(`<script src="js/${f}"></script>`);
  assert.ok(pos("laktat-ui.js") > 0 && pos("erholung.js") > pos("laktat-ui.js") && pos("erholung-ui.js") > pos("erholung.js"), "laktat-ui < erholung < erholung-ui");
  assert.equal((h.match(/<script src="js\/erholung\.js"><\/script>/g) || []).length, 1);
  assert.equal((h.match(/<script src="js\/erholung-ui\.js"><\/script>/g) || []).length, 1);
  assert.match(h, /id="pmc-card"/, "Karte Fitness/Ermüdung/Form der alten Seite lässt sich anspringen");
  assert.match(h, /id="ringe-card"/);
  const s = R("sw.js");
  for (const f of ["js/erholung.js", "js/erholung-ui.js"]) assert.ok(s.includes(`"${f}"`), f);
  assert.match(s, /const CACHE = "notebook-v99(?:936-erholung|937-phasenblatt|938-entwicklung|939-planunter|940-umfang|941-heute-enduco|942-reaktionen-ausdauer)-2026-12-11"|const CACHE = "notebook-v99943-analyse-grafik-2026-12-12"|const CACHE = "notebook-v99944-profil-liste-2026-12-12"|const CACHE = "notebook-v99945-profil-blaetter-2026-12-12"|const CACHE = "notebook-v99946-rennen-schritte-2026-12-12"|const CACHE = "notebook-v99947-optionen-heute-2026-12-12"|const CACHE = "notebook-v99948-historie-2026-12-12"|const CACHE = "notebook-v99949-rennen-schwimmen-2026-12-12"|const CACHE = "notebook-v99950-laktat-karte-2026-12-12"|const CACHE = "notebook-v99951-bestleistungen-2026-12-12"|const CACHE = "notebook-v99952-schrift-enduco-2026-12-13"|const CACHE = "notebook-v99953-koerper-2026-12-13"|const CACHE = "notebook-v99954-tagebuch-2026-12-13"|const CACHE = "notebook-v99955-karte-einfach-2026-12-13"|const CACHE = "notebook-v99956-plan-qualitaet-2026-12-13"|const CACHE = "notebook-v99957-status-blatt-2026-12-13"|const CACHE = "notebook-v99958-kalender-karten-2026-12-13"|const CACHE = "notebook-v99959-planvergleich-2026-12-13"|const CACHE = "notebook-v99960-einheit-planen-2026-12-13"|const CACHE = "notebook-v99961-technik-2026-12-14"|const CACHE = "notebook-v99962-trainingsdaten-2026-12-14"|const CACHE = "notebook-v999(?:63-plan|64-abschluss|65-karte-bedienung|66-checkin|67-zahlen|68-monitoring|69-planer-reiter|70-analyse|71-karte-skitour-text|72-effizienz|73-wissen-links|74-karte-zaehlung)-2026-12-14"/);
});

test("Analyse: zwei Karten statt einer, Klick öffnet das Blatt, «Alle Details» führt in die alte Seite", () => {
  const u = R("js/v7-ui.js");
  assert.ok(!/karte\("erholung", "status", "Belastung und Erholung"/.test(u), "alte Sammelkarte ist weg");
  assert.match(u, /karte\("erholung", "herz", "Erholung"/);
  assert.match(u, /karte\("monitoring", "status", "Monitoring"/);
  assert.match(u, /b\.dataset\.ziel === "erholung" && window\.ERUI/);
  assert.match(u, /ERUI\.blatt\(\{ detail: \(\) => geh\("erholung", "ringe-card"\), detailMon: \(\) => geh\("erholung", "pmc-card"\) \}\)/);
  assert.match(u, /b\.dataset\.ziel === "monitoring"/);
  assert.match(u, /ERUI\.monitoring\(\{ detail: \(\) => geh\("erholung", "pmc-card"\) \}\)/);
  assert.ok(u.indexOf('b.dataset.ziel === "erholung"') < u.indexOf('b.dataset.ziel === "umfang"'), "vor der allgemeinen Verzweigung");
  assert.match(u, /Stand zu Tagesbeginn/);
  assert.match(u, /Trendmodell, keine Messung/);
});

test("Blätter: kein Chart.js, Zahlen aus der Logik, alle Unterblätter vorhanden", () => {
  const ui = R("js/erholung-ui.js");
  assert.ok(!/C\.chart\(|new Chart\(/.test(ui), "eigenes SVG statt Chart.js");
  assert.ok(!/<select/.test(ui), "keine Auswahlfelder");
  assert.ok(!/class="hint"/.test(ui), "kein p.hint");
  for (const id of ["erholung", "erholung-tage", "erholung-info", "monitoring"]) assert.ok(ui.includes(`"${id}"`), id);
  for (const f of ["ER().reihe(", "ER().graf(", "ER().zeilen(", "ER().referenz(", "ER().monReihe(", "ER().monGraf(", "ER().monStand("]) assert.ok(ui.includes(f), f);
  assert.match(ui, /Alle Details ansehen/);
  assert.match(ui, /Auswahl zurücksetzen/);
  assert.match(ui, /So wird gerechnet/);
  assert.match(ui, /Über Fitness, Ermüdung und Form/);
  assert.match(ui, /touch-action|pointerdown/, "Zeiger- und Fingerauswahl");
  assert.match(ui, /ArrowLeft/, "Pfeiltasten");
  assert.match(ui, /FK\(\)\.WHOOP/, "WHOOP-Farben kommen aus der Rechenschicht");
});

test("Texte: keine Behandlung, keine Vorgaben – Trendmodell, kein Mass", () => {
  const ui = R("js/erholung-ui.js");
  assert.match(ui, /Kein medizinisches Mass/);
  assert.match(ui, /keine Messung und keine Trainingsvorgabe/);
  assert.ok(!/\bIhr(?:e|en|er|em|es)?\b|\bSie (?:haben|können|sind|müssen|sollten|dürfen)\b/.test(ui.replace(/\/\*[\s\S]*?\*\//g, "")), "Du-Form");
});

test("CSS: Klassen vorhanden, nur Variablen, weder inset noch color-mix noch feste Farben", () => {
  const c = R("css/v6.css");
  const b = c.slice(c.indexOf("/* V9.99.36 erholung-blatt-1.0"));
  assert.ok(b.length > 500, "Abschnitt vorhanden");
  for (const k of [".er-svg", ".er-plot", ".er-g", ".er-bar", ".er-erh", ".er-pkt", ".er-schlaf", ".er-wert", ".er-sel", ".er-refband", ".er-ampel", ".er-zahl", ".er-fl", ".er-m-fit", ".er-m-erm", ".er-m-form", ".er-mark"]) assert.ok(b.includes(k), k);
  const ohne = b.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(!/\binset\s*:/.test(ohne), "kein inset");
  assert.ok(!/color-mix/.test(ohne), "kein color-mix");
  assert.ok(!/#[0-9a-fA-F]{3,8}\b|\brgba?\(/.test(ohne), "keine festen Farben");
  const comments = (b.match(/\/\*[\s\S]*?\*\//g) || []).join(" ");
  assert.ok(!/color-mix|\binset\b/.test(comments), "auch nicht in Kommentaren (ältere Tests schneiden das CSS ab ihrer Marke)");
});

test("Dokumentation: CHANGELOG, offene Punkte, Dateien, Bedienung, Testliste", () => {
  assert.match(R("CHANGELOG.md"), /V9\.99\.34/);
  assert.match(R("docs/offen-nach-v55.md"), /328/);
  const d = R("docs/anleitung/dateien.md");
  for (const f of ["erholung.js", "erholung-ui.js"]) assert.ok(d.includes(f), f);
  assert.match(R("docs/anleitung/bedienung-design.md"), /Erholung/);
  assert.match(R("CLAUDE.md"), /durchklick_erholung\.py/);
  assert.ok(fs.existsSync(path.join(__dirname, "..", "tools", "durchklick_erholung.py")));
});
