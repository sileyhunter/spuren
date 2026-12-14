// V9.99.8 Trainingsdaten (trainingsdaten-1.0), Silas 10.12.2026: «du kannst weiterbauen» – Blatt mit Balken je Tag/Woche nach Sportart, Zeitraum 1M/3M/6M/1J, Verschieben, Kennzahlen mit Ø je Woche, Einheiten je Balken. Alle Werte erfunden.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const TD = require("../js/trainingsdaten.js");

const HEUTE = "2026-12-09";   // ein Mittwoch
const tag = (iso, sport, extra) => Object.assign({ id: `${iso}-${sport}`, date: iso, sport, mv: 3600, km: 10, hm: 100, tss: 50 }, extra || {});

test("Fenster 1 Monat: 30 Tage, endet heute, lückenlos; verschoben endet es 30 Tage früher", () => {
  const F = TD.fenster(HEUTE, "1M", 0);
  assert.equal(F.art, "tag"); assert.equal(F.balken.length, 30);
  assert.equal(F.bis, "2026-12-09"); assert.equal(F.von, "2026-11-10");
  F.balken.forEach((b, i) => { assert.equal(b.von, b.bis); if (i) assert.equal(new Date(b.von + "T12:00:00Z") - new Date(F.balken[i - 1].von + "T12:00:00Z"), 86400000); });
  const G = TD.fenster(HEUTE, "1M", 1);
  assert.equal(G.bis, "2026-11-09"); assert.equal(G.von, "2026-10-11");
});

test("Fenster Wochen: ganze Wochen Montag bis Sonntag, die letzte ist die Woche von heute; 13, 26 und 52 Wochen", () => {
  assert.deepEqual(TD.ZEITRAEUME.map((z) => [z[0], z[1], z[3]]), [["1M", 30, "tag"], ["3M", 13, "woche"], ["6M", 26, "woche"], ["1J", 52, "woche"]]);
  for (const [k, n] of [["3M", 13], ["6M", 26], ["1J", 52]]) {
    const F = TD.fenster(HEUTE, k, 0);
    assert.equal(F.balken.length, n);
    assert.equal(F.balken[n - 1].von, "2026-12-07", "Montag der Woche von heute");
    assert.equal(F.balken[n - 1].bis, "2026-12-13");
    assert.equal(F.bis, "2026-12-13");
    F.balken.forEach((b) => { assert.equal(new Date(b.von + "T12:00:00Z").getUTCDay(), 1); assert.equal(new Date(b.bis + "T12:00:00Z").getUTCDay(), 0); });
  }
  const G = TD.fenster(HEUTE, "3M", 1);
  assert.equal(G.bis, "2026-09-13", "eine Spanne früher: 13 Wochen weiter zurück");
  assert.equal(G.balken.length, 13);
  assert.equal(TD.fenster("2026-12-13", "3M", 0).balken[12].von, "2026-12-07", "Sonntag gehört zur Woche davor");
  assert.equal(TD.fenster("2026-12-14", "3M", 0).balken[12].von, "2026-12-14", "Montag beginnt eine neue Woche");
  assert.equal(TD.fenster(HEUTE, "unbekannt", 0).anzahl, 13, "unbekannter Zeitraum: 3 Monate");
  assert.equal(TD.fenster(HEUTE, "3M", -4).versatz, 0, "kein Blick in die Zukunft");
});

test("Balken: Summen je Tag und Sportart, Bewegungszeit vor Dauer, übrige Sportarten unter «andere», Einheiten ausserhalb zählen nicht", () => {
  const A = [tag("2026-12-09", "rad"), tag("2026-12-09", "lauf", { mv: 1800, km: 5, hm: 20, tss: 30 }), tag("2026-12-08", "kraft", { mv: null, dur: 2400, km: null, hm: null, tss: 20 }),
    tag("2026-12-08", "wandern", { mv: 7200, km: 12, hm: 600, tss: 40 }), tag("2026-11-09", "rad"), tag("2026-12-10", "rad")];   // 9.11. liegt vor dem Fenster, 10.12. nach heute
  const F = TD.fenster(HEUTE, "1M", 0), B = TD.balken(A, F, "");
  assert.equal(B.length, 30);
  const b9 = B[29], b8 = B[28];
  assert.deepEqual([b9.von, b9.summe.s, b9.summe.km, b9.summe.hm, b9.summe.tl, b9.summe.n], ["2026-12-09", 5400, 15, 120, 80, 2]);
  assert.deepEqual([b9.sport.rad.s, b9.sport.lauf.s, b9.sport.lauf.km], [3600, 1800, 5]);
  assert.equal(b8.sport.andere.s, 2400 + 7200, "Kraft (nur Dauer) und Wandern sind «andere»");
  assert.equal(b8.sport.andere.n, 2); assert.equal(b8.summe.tl, 60); assert.equal(b8.summe.km, 12);
  const T = TD.summe(B);
  assert.deepEqual([T.s, T.n], [5400 + 9600, 4], "die Einheiten vom 9.11. und 10.12. sind nicht dabei");
  assert.equal(TD.balken([], F, "").every((b) => b.summe.n === 0), true);
  assert.equal(TD.balken(null, F, "").length, 30);
});

test("Wochen stimmen mit den Wochenstunden der Analyse (V7.wochenUmfang) überein", () => {
  const V7 = require("../js/v7.js");
  const A = [];
  for (let i = 0; i < 120; i++) {
    const d = new Date(Date.UTC(2026, 8, 1 + i)).toISOString().slice(0, 10);
    A.push({ date: d, sport: ["rad", "lauf", "schwimm", "kraft", "wandern"][i % 5], mv: i % 7 === 0 ? null : 1800 + i * 20, dur: 2000 + i * 25, km: i % 4 ? 5 + i / 10 : null, hm: i % 3 ? 10 * i : null, tss: 30 + i });
  }
  const F = TD.fenster(HEUTE, "3M", 0), B = TD.balken(A, F, ""), W = V7.wochenUmfang(A, HEUTE, 13);
  assert.equal(B.length, W.length);
  B.forEach((b, i) => {
    assert.equal(b.von, W[i].mo, "gleiche Woche");
    assert.equal(b.summe.s, W[i].s, `Woche ${b.von}: Zeit`);
    assert.equal(b.summe.n, W[i].n, `Woche ${b.von}: Einheiten`);
    assert.ok(Math.abs(b.summe.km - W[i].km) < 1e-9 && Math.abs(b.summe.hm - W[i].hm) < 1e-9, `Woche ${b.von}: km und hm`);
    for (const k of ["schwimm", "rad", "lauf", "andere"]) assert.equal(b.sport[k].s, W[i][k], `Woche ${b.von}: ${k}`);
  });
});

test("Sportfilter: nur diese Sportart; «andere» ist kein Filter der Seite, aber die Rechnung versteht es", () => {
  const A = [tag("2026-12-09", "rad"), tag("2026-12-09", "lauf"), tag("2026-12-09", "schwimm", { km: 2 }), tag("2026-12-09", "kraft")];
  const F = TD.fenster(HEUTE, "1M", 0);
  for (const [sp, n] of [["", 4], ["rad", 1], ["lauf", 1], ["schwimm", 1], ["andere", 1]]) assert.equal(TD.summe(TD.balken(A, F, sp)).n, n, sp || "alle");
  assert.equal(TD.summe(TD.balken(A, F, "schwimm")).km, 2);
});

test("Wochen: Einheiten werden der Woche (Montag bis Sonntag) zugeordnet, auch am Randtag", () => {
  const A = [tag("2026-12-06", "rad"), tag("2026-12-07", "rad"), tag("2026-12-13", "rad"), tag("2026-12-14", "rad")];   // So, Mo, So, Mo
  const B = TD.balken(A, TD.fenster(HEUTE, "3M", 0), "");
  assert.equal(B[11].summe.n, 1, "Woche 30.11.–6.12. hat nur den Sonntag");
  assert.equal(B[12].summe.n, 2, "Woche 7.–13.12. hat Montag und Sonntag");
  assert.equal(TD.summe(B).n, 3, "der 14.12. liegt ausserhalb");
});

test("Durchschnitt je Woche: nur Tage bis heute und ab der ersten Einheit; unter einer Woche keine Hochrechnung", () => {
  const A = [tag("2026-11-23", "rad"), tag("2026-12-09", "rad")];
  assert.equal(TD.erstes(A, ""), "2026-11-23"); assert.equal(TD.erstes(A, "lauf"), null); assert.equal(TD.erstes([], ""), null);
  const F1 = TD.fenster(HEUTE, "1M", 0);
  assert.equal(TD.tage(F1, HEUTE, "2026-11-23"), 17, "23.11. bis 9.12. = 17 Tage, nicht 30");
  assert.equal(TD.tage(F1, HEUTE, "2026-01-01"), 30, "die ganze Spanne, wenn die Daten früher beginnen");
  assert.equal(TD.tage(F1, HEUTE, null), 0);
  const F3 = TD.fenster(HEUTE, "3M", 0);
  assert.equal(TD.tage(F3, HEUTE, "2026-01-01"), 12 * 7 + 3, "die laufende Woche zählt nur bis heute (Mo–Mi = 3 Tage)");
  assert.equal(TD.tage(TD.fenster(HEUTE, "1M", 1), HEUTE, "2026-11-23"), 0, "Fenster vor der ersten Einheit: keine Tage");
  assert.equal(TD.proWoche(70, 14), 35); assert.equal(TD.proWoche(70, 7), 70); assert.equal(TD.proWoche(5, 6), null); assert.equal(TD.proWoche(null, 30), null);
});

test("Stapel und Skala: Reihenfolge Schwimmen, Rad, Laufen, andere; runde Stufen, Zeit in Stunden", () => {
  const F = TD.fenster(HEUTE, "1M", 0);
  const B = TD.balken([tag("2026-12-09", "lauf"), tag("2026-12-09", "schwimm"), tag("2026-12-09", "rad", { mv: 0 }), tag("2026-12-09", "kraft")], F, "");
  assert.deepEqual(TD.teile(B[29], "s").map((t) => t.k), ["schwimm", "lauf", "andere"], "leere Teile fehlen, Rad hat 0 Sekunden");
  assert.deepEqual(TD.teile(B[0], "s"), []);
  assert.equal(TD.wert(B[29], "km"), 40);
  const mk = (vals) => vals.map((s) => ({ summe: { s, km: s, hm: s, tl: s, n: 1 } }));
  const sk = TD.skala(mk([3600 * 7, 3600 * 3]), "s");
  assert.equal(sk.max, 3600 * 8, "höchster Balken 7 h → Skala bis 8 h"); assert.deepEqual(sk.schritte, [2, 4, 6, 8].map((h) => h * 3600), "Stufen in Sekunden, alle 2 h");
  assert.deepEqual(TD.skala(mk([3600 * 1.5]), "s").schritte, [0.5, 1, 1.5].map((h) => h * 3600), "kleine Werte: halbe Stunden");
  const s2 = TD.skala(mk([95]), "km");
  assert.equal(s2.max, 100); assert.deepEqual(s2.schritte, [25, 50, 75, 100]);
  for (const [vals, m] of [[[95], "km"], [[4200], "hm"], [[310], "tl"], [[3600 * 13], "s"], [[3], "km"]]) {
    const k = TD.skala(mk(vals), m || "km"), st = k.schritte, e = m === "s" ? 3600 : 1, d = st[0] / e;
    assert.ok(st.length >= 2 && st.length <= 5, JSON.stringify(k));
    assert.ok(st.every((v, i) => Math.abs(v - st[0] * (i + 1)) < 1e-6), "gleiche Abstände");
    assert.ok((m === "s" ? [1, 2, 5] : [1, 2, 2.5, 5]).some((x) => Math.abs(d / Math.pow(10, Math.floor(Math.log10(d))) - x) < 1e-9), "Schritt " + d);
    assert.ok(k.max >= Math.max(...vals) - 1e-9);
  }
  assert.deepEqual(TD.skala(mk([0, 0]), "tl").schritte, [], "ohne Werte keine Linien");
  assert.ok(TD.skala(mk([0.4]), "hm").max >= 0.4);
});

test("Auswahl, Zurückblättern, Einheiten eines Balkens", () => {
  assert.equal(TD.naechster(30, 0), 0); assert.equal(TD.naechster(30, 0.999), 29); assert.equal(TD.naechster(30, 1), 29); assert.equal(TD.naechster(30, -0.2), 0); assert.equal(TD.naechster(0, 0.5), null); assert.equal(TD.naechster(5, NaN), null);
  assert.equal(TD.naechster(4, 0.26), 1);
  const F = TD.fenster(HEUTE, "3M", 0);
  assert.equal(TD.fruehere(F, "2026-01-01"), true); assert.equal(TD.fruehere(F, F.von), false, "die erste Einheit liegt im Fenster"); assert.equal(TD.fruehere(F, null), false);
  const A = [tag("2026-12-08", "rad", { start: "17:00" }), tag("2026-12-08", "lauf", { start: "06:30" }), tag("2026-12-07", "kraft"), tag("2026-12-14", "rad")];
  assert.deepEqual(TD.einheiten(A, "2026-12-07", "2026-12-13", "").map((a) => a.id), ["2026-12-07-kraft", "2026-12-08-lauf", "2026-12-08-rad"], "älteste zuerst, am Tag nach Startzeit");
  assert.deepEqual(TD.einheiten(A, "2026-12-07", "2026-12-13", "rad").map((a) => a.id), ["2026-12-08-rad"]);
  assert.deepEqual(TD.einheiten(A, "2026-12-07", "2026-12-13", "andere").map((a) => a.id), ["2026-12-07-kraft"]);
  assert.deepEqual(TD.einheiten(null, "2026-12-07", "2026-12-13", ""), []);
});

test("Kennzahlen: vier, in der Reihenfolge Distanz, Zeit, Höhenmeter, Last (wie bei enduco, V9.99.10)", () => {
  assert.deepEqual(TD.METRIKEN, [["km", "Distanz"], ["s", "Zeit"], ["hm", "Höhenmeter"], ["tl", "Last (TL)"]]);
  assert.equal(TD.VERSION, "trainingsdaten-1.1");
  assert.deepEqual(TD.SPORTEN, ["schwimm", "rad", "lauf", "andere"]);
});

test("Einbindung: Skripte nach status-verlauf-ui.js, Service Worker kennt beide Dateien, Cache nachgeführt, Demo neu", () => {
  const h = R("index.html");
  const s0 = h.indexOf('<script src="js/status-verlauf-ui.js"></script>'), a = h.indexOf('<script src="js/trainingsdaten.js"></script>'), b = h.indexOf('<script src="js/trainingsdaten-ui.js"></script>');
  assert.ok(s0 > 0 && a > s0 && b > a, "Reihenfolge: Rechnung vor Oberfläche");
  assert.ok(h.indexOf('<script src="js/zeit.js"></script>') < b, "ZEIT vor der Oberfläche (Zeitformat)");
  const sw = R("sw.js");
  assert.ok(sw.includes('"js/trainingsdaten.js", "js/trainingsdaten-ui.js"'));
  assert.match(sw, /const CACHE = "notebook-v99(?:98-trainingsdaten|99-rennen-verlauf|910-vergleich-enduco|911-rennen-ueberlagerung|912-status-aendern|913-krank-optik|914-planliste|915-rennen-offiziell|917-wochenart-lager|918-coach-fragt|919-ergebnis-liste|920-kopf-klein|921-urlaub|922-einstellungen|923-profil-kopf|924-plan-ort|925-krank-rueckkehr|926-krank-hinweis|927-coach-ueberschuss|928-krank-zyklus|929-coach-genau|930-coach-bild|931-intensitaet|932-ergebnis-bild|933-laktat|934-zyklus-mind|935-umbruch|936-erholung|937-phasenblatt|938-entwicklung|939-planunter|940-umfang|941-heute-enduco|942-reaktionen-ausdauer|943-analyse-grafik|944-profil-liste|945-profil-blaetter|946-rennen-schritte|947-optionen-heute|948-historie|949-rennen-schwimmen|950-laktat-karte|951-bestleistungen|952-schrift-enduco|953-koerper|954-tagebuch|955-karte-einfach|956-plan-qualitaet|957-status-blatt|958-kalender-karten|959-planvergleich|960-einheit-planen|961-technik|962-trainingsdaten|963-plan|964-abschluss|965-karte-bedienung|966-checkin|967-zahlen|968-monitoring|969-planer-reiter|970-analyse|971-karte-skitour-text|972-effizienz|973-wissen-links|974-karte-zaehlung)-2026-12-(?:09|1[01234])"/);
  assert.ok(R("demo.html").includes('<script src="js/trainingsdaten-ui.js"></script>'), "Demo neu erzeugt (tools/make_demo.py)");
});

test("Oberfläche: Blatt mit Zeitraum, Pfeilen, Balken, Kennzahlen, Sportfilter und Einheiten; die Karte «Trainingsumfang» öffnet es, die alte Ansicht bleibt erreichbar", () => {
  const u = R("js/trainingsdaten-ui.js");
  for (const s of ["U.blatt = function", 'data-td-zr="', 'data-td-nav="', 'data-td-m="', 'data-td="sport"', "Auswahl zurücksetzen", 'class="td-plot${n > 31 ? " td-dicht" : ""}" tabindex="0"', "pointerdown", "pointermove", "ArrowLeft", "ArrowRight", "data-ex=",
    "Alle Wochen und Jahre ansehen", "Keine Einheiten in diesem Zeitraum", "Früherer Zeitraum", "Späterer Zeitraum", 'V59().blatt("trainingsdaten"', "Ø ${esc(fmt(m, pw))} je Woche"]) assert.ok(u.includes(s), s);
  assert.match(u, /e\.key === "Escape" && S\.sel != null/, "Esc ohne Auswahl schliesst das Blatt wie überall");
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(u.replace(/&#39;/g, "")), "keine festen Farben im Skript, nur Variablen");
  assert.ok(!/enduco/i.test(u.replace(/\/\*[\s\S]*?\*\//g, "")), "keine enduco-Texte im Code");
  assert.deepEqual([...u.matchAll(/(schwimm|rad|lauf|andere): "(--sp-[a-z]+)"/g)].map((m) => m[2]), ["--sp-schwimm", "--sp-rad", "--sp-lauf", "--sp-andere"]);
  const a = R("js/v7-ui.js");
  assert.match(a, /if \(b\.dataset\.ziel === "umfang" && window\.TDUI\) \{ TDUI\.blatt\(\{ sport: FS, detail: \(\) => geh\("umfang"\) \}\); return; \}/);
  assert.ok(a.includes('["umfang#year-card", "kalender", "Jahresstatistik"'), "die Jahresstatistik führt weiter in die alte Ansicht");
  assert.ok(R("index.html").includes('id="view-umfang"'), "die alte Ansicht Wochenumfang bleibt");
});

test("CSS: nur Variablen, kein .sub, alle Klassen des Blatts vorhanden; Bewegung nur ohne «Bewegung reduzieren»", () => {
  const c = R("css/v6.css"), t = c.slice(c.indexOf("V9.99.8 trainingsdaten-1.0"));
  for (const k of [".td-zr", ".td-nav", ".td-pfeil", ".td-zeit", ".td-plot", ".td-gitter", ".td-g", ".td-gv", ".td-svg", ".td-flaeche", ".td-linie", ".td-pkt", ".td-yl", ".td-mark", ".td-leer", ".td-ax", ".td-kz-liste", ".td-kz", ".td-kn", ".td-pw", ".td-kw",
    ".td-hinweis", ".td-e", ".td-ei", ".td-et", ".td-el", ".td-liste", ".td-leer-text", ".td-detail", ".td-fuss"]) assert.ok(t.includes(k), k);
  assert.ok(c.includes(".td-pille") && c.includes(".td-fuss-slot"), "weisse Pille unten (gemeinsam mit dem Training Status geschrieben)");
  const ohne = t.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(ohne), "keine festen Farben");
  assert.ok(!/rgba?\(/.test(ohne), "kein rgba");
  for (const m of ohne.matchAll(/([^{}]*)\{([^}]*color-mix\([^}]*)\}/g)) assert.match(m[2], /background: var\(--surface-2\);\s*background: color-mix/, "color-mix nur mit Rückfall davor: " + m[1].trim());
  assert.ok(!/\.sub\b/.test(ohne), "keine Klasse .sub (Test V9.45.0)");
  assert.ok(!/[;{]\s*inset:\s/.test(ohne), "kein inset (Safari 14.1)");
  assert.match(ohne, /\.td-plot \{[^}]*touch-action: pan-y/, "senkrecht wischen bleibt, waagrecht gehört dem Diagramm");
  assert.match(ohne, /@media \(prefers-reduced-motion: no-preference\) \{ \.td-mark \{ transition/);
});
