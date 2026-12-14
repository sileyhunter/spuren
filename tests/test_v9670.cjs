// Abnahmetests V9.67.0 (Silas am 6.12.2026: «bei diesem Fall ging es nicht ohne Zwischenziel»): teilen-1.0 –
// Bricht der Server einen langen Abschnitt ab oder braucht er zu lange, teilt die Seite ihn selbst bei einem Zwischenpunkt (Pass, sonst Mitte der
// Luftlinie), rechnet die Hälften einzeln (auch rekursiv) und setzt sie zu EINEM Abschnitt zusammen. Alle Koordinaten sind erfunden oder öffentliche Passorte.
// Aufruf: node --test tests/test_v9670.cjs
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const RT = require("../js/route.js");
const RPASS = require("../js/paesse.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const FX = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "brouter_dreieich_gravel.json"), "utf8"));
const UI = R("js/routen-ui.js"), HTML = R("index.html");

const RE = RT.RouteError;
const killed = () => new RE("dienst", RT.explainError(500, "operation killed by timeout", "fastbike"), "HTTP 500: operation killed by timeout");
const keinWeg = () => new RE("dienst", RT.explainError(500, "position not mapped in existing datafile", "fastbike"), "HTTP 500: position not mapped in existing datafile");
/** Gerade Strecke a → b als Abschnitt (n Teilstücke), so wie parseBRouter ihn liefert. */
function gerade(a, b, n) {
  n = n || 8;
  const coords = [], edges = [];
  for (let i = 0; i <= n; i++) coords.push([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n, 500 + i]);
  for (let i = 0; i < n; i++) edges.push({ i0: i, i1: i + 1, tags: { highway: "secondary" }, nodeTags: {}, dist: Math.round(RT.hav(coords[i][0], coords[i][1], coords[i + 1][0], coords[i + 1][1])), ungenau: false });
  const len = Math.round(RT.hav(a[0], a[1], b[0], b[1]));
  return { coords, edges, props: { creator: "test", trackLength: len, ascend: 10, time: Math.round(len / 6) }, url: "" };
}
const km = (p, q) => RT.hav(p[0], p[1], q[0], q[1]) / 1000;

/* ---------- 1. Welche Fehler führen zum Teilen ---------- */
test("zuLangFehler: Abbruch durch den Server und Zeitüberschreitung ja, fehlender Weg und Netzausfall nein", () => {
  assert.equal(RT.zuLangFehler(killed()), true);
  assert.equal(RT.zuLangFehler(new RE("timeout", "Zeitüberschreitung beim Routing-Server.", "")), true);
  assert.equal(RT.zuLangFehler(new RE("dienst", "Der Routing-Server hat die Berechnung abgebrochen (zu lang oder überlastet).", "HTTP 500: watchdog")), true);
  assert.equal(RT.zuLangFehler(keinWeg()), false, "ein Punkt ohne Wegnetz wird durch Teilen nicht besser");
  assert.equal(RT.zuLangFehler(new RE("dienst", RT.explainError(500, "no track found", "x"), "HTTP 500: no track found")), false);
  assert.equal(RT.zuLangFehler(new RE("netz", RT.explainError(0, ""), "Failed to fetch")), false, "kein Netz: nicht mit Teilen versuchen");
  assert.equal(RT.zuLangFehler(new RE("abbruch", "Abgebrochen.")), false);
  assert.equal(RT.zuLangFehler(new RE("veraltet", "x")), false);
  assert.equal(RT.zuLangFehler(null), false);
  assert.equal(RT.zuLangFehler(new Error("irgendwas")), false);
});

/* ---------- 2. Zusammensetzen ---------- */
test("legVerbinden: ein echter Abschnitt, an einer Kantengrenze zerlegt und wieder verbunden, ist wieder derselbe", () => {
  const orig = RT.parseBRouter(FX.antworten[0]);
  const k = Math.floor(orig.edges.length / 2), m = orig.edges[k].i0;
  assert.equal(orig.edges[k - 1].i1, m, "Kanten hängen lückenlos zusammen");
  const la = { coords: orig.coords.slice(0, m + 1), edges: orig.edges.filter((e) => e.i1 <= m).map((e) => ({ ...e })), props: { ...orig.props, trackLength: 1000, ascend: 3, time: 100 }, url: "a" };
  const lb = { coords: orig.coords.slice(m), edges: orig.edges.filter((e) => e.i0 >= m).map((e) => ({ ...e, i0: e.i0 - m, i1: e.i1 - m })), props: { ...orig.props, trackLength: 1329, ascend: 4, time: 218 }, url: "b" };
  const j = RT.legVerbinden(la, lb, { lon: orig.coords[m][0], lat: orig.coords[m][1], name: "Test", art: "mitte" });
  assert.deepEqual(j.coords, orig.coords, "Linie unverändert, der doppelte Übergangspunkt fällt weg");
  assert.deepEqual(j.edges, orig.edges, "Kanten (Belag, Wegart) unverändert und richtig nummeriert");
  assert.equal(j.props.trackLength, 2329); assert.equal(j.props.ascend, 7); assert.equal(j.props.time, 318);
  assert.equal(j.geteilt.length, 1); assert.equal(j.geteilt[0].name, "Test");
  const r1 = RT.buildRoute([orig], FX.punkte, { sport: FX.sport, engine: FX.engine });
  const r2 = RT.buildRoute([j], FX.punkte, { sport: FX.sport, engine: FX.engine });
  assert.equal(r2.legs.length, 1, "weiter genau ein Abschnitt je Wegpunktpaar");
  assert.equal(r2.d[r2.d.length - 1], r1.d[r1.d.length - 1]);
  assert.equal(r2.legs[0].geteilt.length, 1);
  assert.equal(r1.legs[0].geteilt, undefined, "ohne Teilen bleibt der Abschnitt unverändert (kein neues Feld)");
});

test("legVerbinden: Lücke bis 25 m wird mit einer Kante überbrückt, grössere Lücke und leere Abschnitte ergeben null", () => {
  const a = [8.70, 50.00], m = [8.71, 50.00], b = [8.72, 50.00];
  const la = gerade(a, m, 4), lb = gerade([m[0] + 0.0001, m[1]], b, 4);     // ≈ 7 m Versatz
  const j = RT.legVerbinden(la, lb, { lon: m[0], lat: m[1], name: null, art: "mitte" });
  assert.ok(j, "7 m Lücke ist erlaubt");
  assert.equal(j.coords.length, la.coords.length + lb.coords.length);
  assert.equal(j.edges.length, la.edges.length + lb.edges.length + 1, "eine Kante über die Lücke");
  assert.ok(j.edges.every((e) => e.i1 > e.i0 && e.i1 < j.coords.length));
  const weit = gerade([m[0] + 0.001, m[1]], b, 4);                           // ≈ 70 m
  assert.equal(RT.legVerbinden(la, weit, { lon: m[0], lat: m[1] }), null);
  assert.equal(RT.legVerbinden(null, lb, null), null);
  assert.equal(RT.legVerbinden({ coords: [], edges: [], props: {} }, lb, null), null);
});

test("buildRoute: ein zusammengesetzter Abschnitt ersetzt zwei Abschnitte, Gesamtlänge und Wegpunkte stimmen", () => {
  const a = [8.70, 50.00], m = [8.76, 50.01], b = [8.82, 50.00];
  const la = gerade(a, m, 6), lb = gerade(m, b, 6), j = RT.legVerbinden(la, lb, { lon: m[0], lat: m[1], name: "Mitte", art: "mitte" });
  const r2 = RT.buildRoute([la, lb], [a, m, b], { sport: "rennrad", engine: "fastbike" });
  const r1 = RT.buildRoute([j], [a, b], { sport: "rennrad", engine: "fastbike" });
  assert.equal(r1.legs.length, 1); assert.equal(r2.legs.length, 2);
  assert.ok(Math.abs(r1.d[r1.d.length - 1] - r2.d[r2.d.length - 1]) < 1, "gleiche Länge");
  assert.equal(r1.lon.length, r2.lon.length);
  assert.equal(r1.gapMax < 1, true);
});

/* ---------- 3. Teilen mit Attrappen ---------- */
/** Server-Attrappe: Abschnitte über 'grenzeKm' Luftlinie werden abgebrochen; Punkte aus 'ohneWeg' (±2 km) haben kein Wegnetz. */
function server(grenzeKm, ohneWeg) {
  const log = [];
  const hole = async (p, q) => {
    log.push([p, q]);
    if ((ohneWeg || []).some((x) => km(x, p) < 2 || km(x, q) < 2)) throw keinWeg();
    if (km(p, q) > grenzeKm) throw killed();
    return gerade(p, q, 6);
  };
  return { hole, log };
}
const CHUR = [9.532, 46.849], REALP = [8.504, 46.600];

test("teileStrecke: zu langer Abschnitt wird beim ersten brauchbaren Zwischenpunkt geteilt und zusammengesetzt", async () => {
  const s = server(70);
  const mitte = [(CHUR[0] + REALP[0]) / 2, (CHUR[1] + REALP[1]) / 2];
  const leg = await RT.teileStrecke(s.hole, async () => [{ lon: mitte[0], lat: mitte[1], name: "Zwischenpunkt", art: "pass" }], CHUR, REALP);
  assert.ok(leg, "geteilt");
  assert.equal(leg.geteilt.length, 1); assert.equal(leg.geteilt[0].name, "Zwischenpunkt");
  assert.deepEqual(leg.coords[0].slice(0, 2), CHUR); assert.deepEqual(leg.coords[leg.coords.length - 1].slice(0, 2), REALP);
  assert.equal(s.log.length, 2, "genau zwei Anfragen (die zwei Hälften)");
  const r = RT.buildRoute([leg], [CHUR, REALP], { sport: "rennrad", engine: "fastbike" });
  assert.equal(r.legs.length, 1);
});

test("teileStrecke: ein Zwischenpunkt ohne Wegnetz wird übersprungen, der nächste genommen", async () => {
  const mitte1 = [(CHUR[0] + REALP[0]) / 2, (CHUR[1] + REALP[1]) / 2], mitte2 = [mitte1[0] + 0.1, mitte1[1] + 0.05];
  const s = server(70, [mitte1]);
  const leg = await RT.teileStrecke(s.hole, async () => [{ lon: mitte1[0], lat: mitte1[1], name: "A", art: "pass" }, { lon: mitte2[0], lat: mitte2[1], name: "B", art: "mitte" }], CHUR, REALP);
  assert.ok(leg);
  assert.equal(leg.geteilt[0].name, "B", "der brauchbare Punkt kommt zur Anzeige");
});

test("teileStrecke: sind auch die Hälften zu lang, wird noch einmal geteilt (höchstens vier Teile)", async () => {
  const s = server(40);
  const kand = async (p, q) => [{ lon: (p[0] + q[0]) / 2, lat: (p[1] + q[1]) / 2, name: null, art: "mitte" }];
  const leg = await RT.teileStrecke(s.hole, kand, CHUR, REALP);
  assert.ok(leg, "ca. 120 km: vier Teile à 30 km gehen");
  assert.equal(leg.geteilt.length, 3, "ein Punkt auf der ersten, je einer in den Hälften");
  const sehrLang = server(10);
  assert.equal(await RT.teileStrecke(sehrLang.hole, kand, CHUR, REALP), null, "tiefer als zwei Stufen wird nicht geteilt");
});

test("teileStrecke: Grenzen – kurze Abschnitte, nur ungeeignete Punkte, keine Kandidaten, ältere Berechnung", async () => {
  const kurz = [9.50, 46.85], kurz2 = [9.60, 46.86];
  const s = server(1);
  assert.equal(await RT.teileStrecke(s.hole, async () => [{ lon: 9.55, lat: 46.855 }], kurz, kurz2), null, "unter 25 km Luftlinie nicht teilen");
  assert.equal(s.log.length, 0, "dabei keine einzige Anfrage");
  assert.equal(await RT.teileStrecke(server(70).hole, async () => [], CHUR, REALP), null);
  assert.equal(await RT.teileStrecke(server(70).hole, async () => { throw new Error("Suche weg"); }, CHUR, REALP), null, "Fehler der Kandidatensuche bricht nicht ab");
  const nur = server(70, [[9.0, 46.7]]);
  assert.equal(await RT.teileStrecke(nur.hole, async () => [{ lon: 9.0, lat: 46.7 }], CHUR, REALP), null, "alle Punkte unbrauchbar: null, der Aufrufer zeigt den ursprünglichen Fehler");
  const alt = async () => { throw new RE("veraltet", "x"); };
  await assert.rejects(RT.teileStrecke(alt, async () => [{ lon: 9, lat: 46.7 }], CHUR, REALP), (e) => e.kind === "veraltet");
  let n = 0;
  const abgebrochen = await RT.teileStrecke(async () => { n++; return gerade(CHUR, REALP); }, async () => [{ lon: 9, lat: 46.7 }], CHUR, REALP, { aktiv: () => false });
  assert.equal(abgebrochen, null); assert.equal(n, 0, "wurde die Berechnung verworfen, keine weiteren Anfragen");
});

test("teileStrecke: höchstens vier Zwischenpunkte je Stufe werden ausprobiert", async () => {
  const s = server(70, [[0, 0]]);
  const viele = Array.from({ length: 9 }, (_, i) => ({ lon: 9.0 + i * 0.01, lat: 46.7, name: "p" + i, art: "mitte" }));
  const ob = server(70, viele.map((v) => [v.lon, v.lat]));
  assert.equal(await RT.teileStrecke(ob.hole, async () => viele, CHUR, REALP), null);
  assert.ok(ob.log.length <= 8, "vier Punkte × zwei Hälften, nicht alle neun: " + ob.log.length);
  assert.ok(s);
});

test("teileStrecke: höchstens 12 Anfragen für einen Abschnitt, auch wenn nie etwas klappt", async () => {
  const s = server(5);                                        // schon die kleinsten Teile sind zu lang
  const kand = async (p, q) => [0.5, 0.4, 0.6, 0.45, 0.55].map((f) => ({ lon: p[0] + (q[0] - p[0]) * f, lat: p[1] + (q[1] - p[1]) * f, name: null, art: "mitte" }));
  assert.equal(await RT.teileStrecke(s.hole, kand, CHUR, REALP), null);
  assert.ok(s.log.length <= 12, "Anfragen: " + s.log.length);
  const gut = server(70);
  const ok = await RT.teileStrecke(gut.hole, kand, CHUR, REALP);
  assert.ok(ok && gut.log.length === 2, "wenn es gleich klappt, bleibt es bei zwei Anfragen");
  const knapp = server(40);
  const z = { n: 0 };
  assert.ok(await RT.teileStrecke(knapp.hole, async (p, q) => [{ lon: (p[0] + q[0]) / 2, lat: (p[1] + q[1]) / 2 }], CHUR, REALP, { zaehler: z }));
  assert.ok(z.n <= 12 && z.n >= 4, "gezählt: " + z.n);
});

/* ---------- 4. Kandidaten aus der Pass-Tabelle ---------- */
test("teilKandidaten: Pässe zwischen den Punkten, in der Sperrzeit keine gesperrten, danach Punkte auf der Luftlinie", () => {
  const juli = RPASS.teilKandidaten(CHUR, REALP, 7);
  assert.ok(juli.some((k) => k.art === "pass"), "im Sommer Pässe dabei");
  assert.ok(juli.filter((k) => k.art === "mitte").length >= 1);
  const pz = juli.map((k) => RPASS.teilPunktzahl(CHUR, REALP, k));
  assert.deepEqual(pz.slice().sort((x, y) => x - y), pz, "nach Eignung geordnet (teilen-2.0: nicht mehr «Pässe zuerst», sondern die beste Punktzahl)");
  assert.ok(juli.findIndex((k) => k.art === "pass") < juli.findIndex((k) => k.art === "mitte"), "ein Pass auf dem Weg kommt vor der Mitte der Luftlinie");
  for (let m = 1; m <= 12; m++) {
    for (const k of RPASS.teilKandidaten(CHUR, REALP, m)) {
      assert.ok(isFinite(k.lon) && isFinite(k.lat), "Koordinate vorhanden");
      if (k.art === "pass") assert.notEqual(RPASS.hinweis(RPASS.nach(k.pass), m).stufe, "gesperrt", `${k.name} im Monat ${m}`);
    }
  }
  const mitte = RPASS.teilKandidaten(CHUR, REALP, 7).find((k) => k.art === "mitte");
  assert.ok(Math.abs(mitte.lon - (CHUR[0] + REALP[0]) / 2) < 0.5 && Math.abs(mitte.lat - (CHUR[1] + REALP[1]) / 2) < 0.5);
  const ohne = RPASS.teilKandidaten(CHUR, REALP, 7, { mitPaessen: false });
  assert.ok(ohne.every((k) => k.art === "mitte"), "zu Fuss und im Gelände keine Pässe");
  assert.deepEqual(RPASS.teilKandidaten([9.0, 46.0], [9.05, 46.02], 7, { mitPaessen: true }).filter((k) => k.art === "pass"), [], "kein Pass in der Nähe: nur die Luftlinie");
});

/* ---------- 5. Einbau in die Seite ---------- */
test("legsFor: bei «zu lang» wird geteilt, aber nicht bei Alternativen, Sperrflächen oder einer verworfenen Berechnung", () => {
  assert.match(UI, /const teilenOk = !\(opt && \(opt\.teilen === false \|\| opt\.alt \|\| opt\.nogos\)\)/);
  assert.match(UI, /RT\.zuLangFehler\(e\) && my === job && teilenOk/);
  assert.match(UI, /RT\.teileStrecke\(\(p, q\) => legHolen\(ep, eng, p, q, opt\), teilKandidaten, vias\[i\], vias\[i \+ 1\], \{ aktiv: \(\) => my === job[^}]* \}\)/);
  assert.match(UI, /CACHE\.set\(key, Promise\.resolve\(t\)\)/, "das zusammengesetzte Ergebnis kommt ins Zwischenlager");
  assert.match(UI, /async function legHolen\(/);
  assert.match(UI, /async function teilKandidaten\(/);
  assert.match(UI, /mitPaessen: sportDef\(\)\.art === "rad"/, "Pässe nur auf dem Rad");
  assert.match(UI, /RT\.zuLangFehler\(f\.e\)\) throw f;/, "«zu lang» löst kein Neuhinterlegen des Rennradprofils aus");
});

test("Fortschritt, Hinweis und Zwischenpunkte auf der Karte", () => {
  assert.match(UI, /eine lange Strecke wird geteilt, weil der Server sie nicht am Stück schafft/);
  assert.match(UI, /const teilung = \(\) => \{ geteilt\+\+; zeige\(\); \}/);
  assert.match(UI, /legsFor\(ep, e, vias, \{ hand, fort, teilung(?:, ersatz: true)? \}\)/);
  assert.match(HTML, /\.rp-pin\.teil \{[^}]*pointer-events: none/, "der kleine Punkt ist nur zum Ansehen");
  assert.doesNotMatch(HTML, /\.rp-pin\.teil[^}]*#[0-9a-fA-F]{3,6}/, "keine festen Farben");
  assert.match(UI, /Lange Strecke in Teilen gerechnet\./, "V9.71.0: kurzer Hinweis"); assert.doesNotMatch(UI, /rp-pin teil/, "V9.71.0: keine Ringe auf der Karte");
  assert.match(UI, /passLage\(/);
  assert.match(UI, /const PASSLAGE = new Map\(\)/, "genaue Passlage nur einmal suchen");
});

test("Versionen und Dokumentation", () => {
  assert.match(RT.VERSIONS.teilen, /^teilen-[1234]\.0$/);
  const cl = R("CHANGELOG.md"), offen = R("docs/offen-nach-v55.md"), dat = R("docs/anleitung/dateien.md"), kr = R("docs/anleitung/karte-routen.md"), cm = R("CLAUDE.md");
  assert.match(cl, /V9\.67\.0 · 06\.12\.2026 · .*\(teilen-1\.0\)/);
  assert.match(offen, /\n267\./);
  assert.match(dat, /teilen-1\.0/); assert.match(kr, /teilen-1\.0/);
  assert.match(cm, /tests\/test_v9670\.cjs/);
  assert.match(R("sw.js"), /const CACHE = "notebook-v9(?:6(?:70-lange-strecken|80-teilen-netz|90-lauftest-wende)|700-werte-im-graf|710-nachher-in-aktivitaet|720-abstecher-weg|730-testumfeld|740-plan-layout|750-anpassung-leise|760-wiedereinstieg|770-coach-auto|780-wetter-plan|790-zeitformat-enduco|800-roboter|810-woche-start|820-quellen-schrift|830-bib-flaeche|850-einheit-roboter|860-plan-einheit|880-heute-schalter|883-brouter-bremse|884-bremse-watchdog|890-plan-anpassung|891-saison-danach|892-skitour-anschluss|900-trainingslager|901-profilbild|902-rennen|903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-2026-12-(?:0[6789]|1[01234])"/);
});
