/* Abnahmetests Plan-Prüfung Etappe 5 (V9.99.124, Auftrag claude/prompt-plan-pruefung-21-12.md): 5.1 Schwimmtext und Tempo-Reize, 5.2 Kursblöcke, 5.3 Wochenbau, 5.4 Testrhythmus,
   5.5 Rennstrategie, 5.6 Puls bei 240 W, 5.7 Test starten. Nur erfundene Werte. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const SW = require("../js/schwimmen.js");
const V64 = require("../js/v64.js");
const V75 = require("../js/v75.js");

const haupt = (S) => S.bloecke.find((b) => b.id === "haupt").teile[0];
const meterH = (S) => haupt(S).wdh * haupt(S).m;

/* ---------- 5.1 Text und Hauptserie ---------- */
test("5.1 CSS-Hauptserie 1200–2000 m (100er, 200er, 300er), bei kurzen Einheiten kürzer, Anfänger-Modus wie bisher", () => {
  for (const [cm, min] of [[null, 60], [200, 60], [300, 60], [null, 75], [200, 75], [300, 75], [null, 50], [200, 50], [300, 50]]) {
    const S = SW.einheit("css", { css_m: cm, min, css_s: 100, pool: 25, ref_s: 110, woche: 3, tag: 3 }), m = meterH(S);
    assert.ok(m >= 1200 && m <= 2000, `CSS ${cm || 100} m, ${min} min: Hauptserie ${m} m`);
  }
  const kurz = SW.einheit("css", { min: 35, css_s: 100, pool: 25, ref_s: 110, woche: 3, tag: 3 });
  assert.ok(meterH(kurz) < 1200 && meterH(kurz) >= 600, "kurze Einheit darf kürzer sein: " + meterH(kurz));
  const anf = SW.einheit("css", { min: 60, css_s: 100, pool: 25, anfaenger: true, woche: 3, tag: 3 });
  assert.ok(meterH(anf) <= 1200, "Anfänger-Modus bleibt kurz: " + meterH(anf));
});

test("5.1 Ablauf-Zeilen kommen aus den Schritten: «n × m m im CSS-Tempo» gleich Wiederholungen mal Strecke der Hauptserie, nie eine eigene Rechnung", () => {
  for (const cm of [null, 200, 300]) {
    const S = SW.einheit("css", { css_m: cm, min: 60, css_s: 85, pool: 25, ref_s: 100, woche: 3, tag: 3 }), t = haupt(S), z = SW.ablaufZeilen(S);
    const zeile = z.find((x) => /im CSS-Tempo/.test(x));
    assert.ok(zeile, "Hauptserie in den Zeilen");
    assert.ok(zeile.startsWith(`${t.wdh} × ${t.m} m im CSS-Tempo`), `Zeile «${zeile}» passt zu ${t.wdh} × ${t.m}`);
    assert.match(zeile, new RegExp(`${t.pause_s} s Pause`));
    assert.match(z[0], /^Einschwimmen \d+ m$/); assert.match(z[z.length - 1], /^Ausschwimmen \d+ m$/);
    assert.ok(z.some((x) => /^Technikübungen: /.test(x)), "Technik dabei");
  }
  assert.deepEqual(SW.ablaufZeilen(SW.einheit("kurs", {})), [], "Kurs: kein Ablauf");
  assert.deepEqual(SW.ablaufZeilen(null), []);
  const S = SW.einheit("css", { css_m: 200, min: 60, css_s: 85, pool: 25, woche: 3, tag: 3 }), satz = SW.ablaufSatz(S);
  assert.ok(/^Einschwimmen/.test(satz) && /Ausschwimmen \d+ m\.$/.test(satz), satz);
});

test("5.1 Locker-Einheit: der Text nennt dieselben Wiederholungen wie der Ablauf (vorher stand «4 × 300» statt 2 × 300)", () => {
  const S = SW.einheit("locker", { min: 60, css_s: 85, pool: 25, ref_s: 100, woche: 3, tag: 3 }), t = haupt(S), z = SW.ablaufZeilen(S).find((x) => /ruhig/.test(x));
  assert.ok(z.startsWith(`${t.wdh} × ${t.m} m ruhig`), z);
});

test("5.1 Coach-Text und «Warum» der Seite lesen den Ablauf aus der Einheit (SW.ablaufSatz, SW.ablaufZeilen), nicht aus e.ablauf", () => {
  const ui = fs.readFileSync(__dirname + "/../js/v73-ui.js", "utf8");
  assert.match(ui, /SW\(\)\.ablaufSatz\(X\.S\)/); assert.match(ui, /SW\(\)\.ablaufZeilen\(X\.S\)/);
});

/* ---------- 5.1 zwei Tempo-Reize ---------- */
const swEinheiten = (w) => w.tage.flatMap((t) => t.einheiten.filter((e) => e.sport === "schwimm").map((e) => ({ wt: t.wt, id: e.id, art: e.art })));
const woche = (extra) => V64.woche(Object.assign({ woche: "2027-03-01", phase: "Aufbau", stunden: 11.5, modell: "polarisiert", css_s: 95, abwechslung: true, kurs_bis: "2026-12-15" }, extra || {}));    // Standard: Kurs vorbei
const tempoSw = (w) => swEinheiten(w).filter((e) => /^schwimm_css/.test(e.id) || e.id === "schwimm_kurs");

test("5.1 Aufbau, drei Schwimmtage, kein Kurs: zwei Tempo-Reize (Donnerstag und Sonntag, verschiedene CSS-Form); mit Kurs am Dienstag bleibt der Sonntag locker (Kurs zählt als einer)", () => {
  const ohne = swEinheiten(woche({})), t = ohne.filter((e) => /^schwimm_css/.test(e.id));
  assert.equal(ohne.length, 3, "drei Schwimmtage");
  assert.equal(t.length, 2, JSON.stringify(ohne));
  assert.deepEqual(t.map((e) => e.wt), ["Do", "So"]);
  assert.notEqual(t[0].id, t[1].id, "andere Form am Sonntag");
  const mit = swEinheiten(woche({ kurs_bis: "2027-12-31" })), ohneEnde = swEinheiten(woche({ kurs_bis: null }));
  assert.ok(["schwimm_locker", "schwimm_armkraft", "schwimm_armpower", "schwimm_ausdauer"].includes(ohneEnde.find((e) => e.wt === "So").id), "ohne Enddatum läuft der Kurs weiter: Sonntag Grundlage (seit V9.99.126 im Wechsel)");
  assert.deepEqual(mit.map((e) => e.id).filter((i) => i === "schwimm_kurs").length, 1, "Kurs am Dienstag");
  assert.equal(mit.filter((e) => /^schwimm_css/.test(e.id)).length, 1, "Kurs + Donnerstag = zwei Reize, Sonntag locker");
  assert.ok(["schwimm_locker", "schwimm_armkraft", "schwimm_armpower", "schwimm_ausdauer"].includes(mit.find((e) => e.wt === "So").id), "Sonntag locker (Grundlage-Form)");
});

test("5.1 kein zweiter Reiz in Grundlage, Erholungs-, Taper- und Lagerwoche, bei gewählter Stufe «locker» und bei Krankheit; mit zwei Schwimmtagen bleibt es bei einem", () => {
  for (const extra of [{ phase: "Grundlage" }, { erholung: true }, { phase: "Taper" }, { lager: 1.3 }, { krank: true }, { intensitaet: { schwimm: "locker", rad: "alles", lauf: "alles" } }]) {
    const t = swEinheiten(woche(extra)).filter((e) => /^schwimm_css/.test(e.id));
    assert.ok(t.length <= 1, `${JSON.stringify(extra)}: ${t.length} Reize`);
  }
  assert.equal(swEinheiten(woche({ phase: "Wettkampfspezifisch" })).filter((e) => /^schwimm_css/.test(e.id)).length, 2, "wettkampfspezifisch: zwei");
  assert.equal(swEinheiten(woche({ stunden: 8 })).filter((e) => /^schwimm_css/.test(e.id)).length, 1, "zwei Schwimmtage: ein Reiz (wie bisher)");
});

test("5.1 Streutest: 60 Wochen × Phasen × Stunden – nie mehr als zwei CSS-Einheiten, nie zwei am selben Tag, nie am Sonntag die gleiche Form wie am Donnerstag", () => {
  for (let k = 0; k < 60; k++) for (const phase of ["Aufbau", "Wettkampfspezifisch"]) for (const stunden of [7, 9, 10, 12, 14]) {
    const w = V64.woche({ woche: V64.addDays("2027-01-04", 7 * k), phase, stunden, modell: "polarisiert", css_s: 90, abwechslung: true, erholung: k % 4 === 3, kurs_bis: k % 2 ? "2026-12-15" : null });
    const t = swEinheiten(w).filter((e) => /^schwimm_css/.test(e.id));
    assert.ok(t.length <= 2, `${k} ${phase} ${stunden}`);
    assert.equal(new Set(t.map((e) => e.wt)).size, t.length);
    if (t.length === 2) assert.notEqual(t[0].id, t[1].id);
  }
});

/* ---------- 5.2 Kursblöcke ---------- */
test("5.2 Kursblock mit Start und Ende: Dienstag ist nur im Block ein Kurs", () => {
  const di = (mo, extra) => swEinheiten(V64.woche(Object.assign({ woche: mo, phase: "Aufbau", stunden: 11.5, modell: "polarisiert", css_s: 95 }, extra))).find((e) => e.wt === "Di").id;
  const blk = { kurs_von: "2027-01-12", kurs_bis: "2027-03-30" };
  assert.equal(di("2026-12-14", Object.assign({}, blk)), "schwimm_locker", "vor dem Start");
  assert.equal(di("2027-01-11", blk), "schwimm_kurs", "erster Kurstag 12.1.");
  assert.equal(di("2027-02-15", blk), "schwimm_kurs");
  assert.equal(di("2027-03-29", blk), "schwimm_kurs", "letzter Kurstag 30.3.");
  assert.equal(di("2027-04-05", blk), "schwimm_locker", "nach dem Block");
  assert.equal(di("2027-02-15", { kurs_bis: "2027-03-30" }), "schwimm_kurs", "ohne Start wie bisher");
  assert.equal(di("2027-02-15", { kurs_von: "2027-01-12" }), "schwimm_kurs", "ohne Ende wie bisher");
});

test("5.2 Einstellung: kurs_von und kurs_gefragt werden geprüft, übernommen und stehen im Standard", () => {
  assert.deepEqual([V75.standard().schwimm.kurs_von, V75.standard().schwimm.kurs_gefragt], [null, null]);
  const ok = { hilfsmittel: ["brett"], pool: 25, stile: ["ruecken"], anfaenger: false, kurs_nur: true };
  const p = (x) => V75.pruefen({ id: "pe-schwimm", ...ok, ...x });
  assert.equal(p({ kurs_von: "2027-01-12", kurs_bis: "2027-03-30", kurs_gefragt: "2026-12-15" }), null);
  assert.match(p({ kurs_von: "12.1.2027" }), /erster Kurstag/);
  assert.match(p({ kurs_gefragt: "gestern" }), /Rückfrage/);
  assert.match(p({ kurs_von: "2027-04-01", kurs_bis: "2027-03-30" }), /nach dem letzten/);
  const E = V75.einstellungen([V75.eintrag("pe-schwimm", Object.assign({}, ok, { kurs_von: "2027-01-12", kurs_bis: "2027-03-30", kurs_gefragt: "2026-12-15" }), "2026-12-21T10:00:00Z")], []);
  assert.deepEqual([E.schwimm.kurs_von, E.schwimm.kurs_bis, E.schwimm.kurs_gefragt], ["2027-01-12", "2027-03-30", "2026-12-15"]);
  const E2 = V75.einstellungen([V75.eintrag("pe-schwimm", Object.assign({}, ok, { kurs_von: "kaputt" }), "2026-12-21T10:00:00Z")], []);
  assert.equal(E2.schwimm.kurs_von, null, "ungültiges Datum wird verworfen");
});

test("5.2 Verfügbarkeit: am Kurstag nur Schwimmen gilt nur im Block (V66.mitKurs mit von)", () => {
  const V66 = require("../js/v66.js");
  const f = V66.mitKurs(null, { nur: true, bis: "2027-03-30", von: "2027-01-12" });
  assert.ok(f.kursTag("2027-01-12") && f.kursTag("2027-03-30"));
  assert.ok(!f.kursTag("2027-01-05") && !f.kursTag("2027-04-06"));
});

test("5.2 Startseite: einmalige Frage nach dem letzten Kurstag (Quelltext: Karte, «Neuer Block», «Kurs ist zu Ende», nur bis beantwortet)", () => {
  const ui = fs.readFileSync(__dirname + "/../js/v75-ui.js", "utf8"), he = fs.readFileSync(__dirname + "/../js/v6-heute.js", "utf8");
  assert.match(ui, /S\.kurs_gefragt === S\.kurs_bis\) return ""/); assert.match(ui, /data-kurs-neu/); assert.match(ui, /data-kurs-ende/); assert.match(ui, /M\.kurs = function/);
  assert.match(he, /V75UI\.kursFrage/); assert.match(he, /V75UI\.kursBinden/);
});

/* ---------- Wiedereinstieg 1.2: lange Einheit direkt nach einer ausdrücklichen Pause ---------- */
test("wiedereinstieg-1.2: lange Einheit in den ersten zwei Tagen nach Urlaub auf drei Viertel gekürzt; ohne ausdrückliche Pause (Standardwoche ohne Zeit) bleibt sie", () => {
  const V64 = require("../js/v64.js"), V66 = require("../js/v66.js");
  const MO = "2026-11-16", add = (iso, n) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10);
  const idx = (x) => Math.round((Date.parse(x) - Date.parse(MO)) / 864e5);
  const verf = (quelle) => (x) => { const i = idx(x), min = i <= 4 ? 0 : 300; return { min, sport: null, quelle: i <= 4 ? quelle : "wochentag", id: "vf-" + x }; };
  const lauf = (q) => V66.aendern(null, { art: "umplanen" }, { heute: MO, montag: MO, roh: (x) => (x === add(MO, 5) ? [V64.einheit("rad_lang", { d: 220 })] : x === add(MO, 6) ? [V64.einheit("lauf_lang", { d: 90 })] : []), verf: verf(q), o: {}, tl: () => null, ziel: null, jetzt: "2026-11-16T07:00:00Z" }).eintrag;
  const dauer = (E, i, v) => (E.tage[add(MO, i)] ? E.tage[add(MO, i)].einheiten.filter((s) => s.vorlage === v).map((s) => s.dauer) : []);
  const urlaub = lauf("urlaub");
  assert.deepEqual(dauer(urlaub, 5, "rad_lang"), [165], "Sa nach 5 Tagen Urlaub: 220 → 165 (drei Viertel)");
  assert.deepEqual(dauer(urlaub, 6, "lauf_lang"), [70], "So (zweiter Tag): 90 → 70 (drei Viertel, auf 5 aufgerundet)");
  const hand = lauf("tag");
  assert.deepEqual(dauer(hand, 5, "rad_lang"), [165], "«Kein Training» von Hand zählt ebenso");
  const standard = lauf("wochentag");
  assert.deepEqual(dauer(standard, 5, "rad_lang"), [220], "Tage ohne Zeit in der Standardwoche sind keine Pause: Ausfahrt bleibt ganz");
  assert.deepEqual(dauer(standard, 6, "lauf_lang"), [90]);
});

/* ---------- 5.3 Wochenbau: CSS-Test ohne zweite harte Einheit am Tag, nie Kraft am Tag der Renntempo-Ausfahrt ---------- */
test("5.3 CSS-Test: am selben Tag keine harte Einheit an Land (sie zieht um oder wird locker); Schwimmen neben dem Test bleibt wie bisher", () => {
  const V64 = require("../js/v64.js"), V66 = require("../js/v66.js");
  const MO = "2027-01-04", add = (iso, n) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10);
  const frei = (n) => ({ min: n, sport: null }), VF = [frei(0), frei(150), frei(150), frei(150), frei(150), frei(150), frei(300)];
  const verf = (ds) => VF[Math.round((Date.parse(ds) - Date.parse(MO)) / 864e5)] || null;
  const ein = (id, d, extra) => Object.assign(V64.einheit(id, d ? { d } : {}), extra || {});
  const tage = (W) => W.map((L, i) => ({ date: add(MO, i), wt: "", ruhetag: false, fest: false, einheiten: L.map((x) => ein(x[0], x[1], x[2])) }));
  const css = ["test_css", 45, { quelle: "eigen", test: "css" }];
  const hart = (e) => V66.hart(e) && (e.sport === "rad" || e.sport === "lauf");
  // CSS-Test und VO2max-Rad am selben Donnerstag
  const r = V66.verteilen(tage([[], [["lauf_locker", 40]], [], [css, ["rad_vo2", 60]], [], [], [["rad_lang", 180]]]), verf, {});
  const do_ = r.tage[3].einheiten;
  assert.ok(do_.some((e) => e.id === "test_css"), "der Test bleibt am Do");
  assert.ok(!do_.some(hart), "am CSS-Testtag keine harte Einheit an Land: " + JSON.stringify(r.tage.map((t) => t.einheiten.map((e) => e.id))));
  assert.ok(r.tage.some((t) => t.einheiten.some((e) => e.id === "rad_vo2" || e.statt === "rad_vo2")), "die Schlüsseleinheit ist nicht verloren");
  // Schwimmen neben dem Test (Vortag) bleibt – nur der Testtag selbst ist betroffen
  const n = V66.verteilen(tage([[], [], [["rad_vo2", 60]], [css], [], [], [["rad_lang", 180]]]), verf, {});
  assert.ok(n.tage[2].einheiten.some((e) => e.id === "rad_vo2"), "harte Einheit am Vortag des CSS-Tests bleibt: " + JSON.stringify(n.tage.map((t) => t.einheiten.map((e) => e.id))));
});

test("5.3 Kraft: nie am Tag einer Renntempo-Ausfahrt (V76.einplanen, V76.passt); an einem anderen Tag wie bisher", () => {
  const V76 = require("../js/v76.js"), V64 = require("../js/v64.js");
  const MO = "2027-03-01", add = (iso, n) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10);
  const mk = (L) => ({ woche: MO, phase: "Wettkampfspezifisch", tage: L.map((es, i) => ({ date: add(MO, i), wt: "", einheiten: es.map((id) => V64.einheit(id, {})) })), hinweise: [] });
  const w = mk([[], ["lauf_locker"], [], ["rad_locker"], [], ["rad_lang_rt"], ["lauf_locker"]]);
  assert.ok(w.tage[5].einheiten.some((e) => V76.renntempo(e)), "Ausgangslage: Sa trägt die Renntempo-Ausfahrt");
  assert.equal(V76.passt(Object.assign({}, w, { kraft: { status: "geplant", date: add(MO, 5), auto: true } }), null), false, "Kraft am Tag der Renntempo-Ausfahrt passt nicht");
  const E = { kraft: { aktiv: true, modus: "auto", tage: [1, 2, 3, 4, 5, 6, 7], dauer: 60, uhrzeit: null } };
  assert.ok(V76.termin(E, MO) && V76.termin(E, MO).auto, "Ausgangslage: automatischer Termin");
  const e = V76.einplanen(w, E, {});
  assert.equal(e.kraft.status, "geplant", JSON.stringify(e.kraft));
  assert.notEqual(e.kraft.date, add(MO, 5), "die Seite setzt Kraft nie auf den Tag der Renntempo-Ausfahrt");
  assert.ok(e.tage.some((t) => t.einheiten.some((x) => x.sport === "kraft")), "die Kraft steht an einem anderen Tag in der Woche");
  // nur der Renntempo-Tag ist erlaubt → Kraft fällt aus (nie dort)
  const nur = V76.einplanen(w, { kraft: Object.assign({}, E.kraft, { tage: [6] }) }, {});
  assert.ok(nur.kraft.status === "weg" && !nur.tage.some((t) => t.einheiten.some((x) => x.sport === "kraft")), "ohne anderen Tag fällt die Kraft aus: " + JSON.stringify(nur.kraft));
  // fester Termin von dir: bleibt (dein Tag)
  const fest = V76.einplanen(w, { kraft: { aktiv: true, modus: "fest", wt: 6, dauer: 60, uhrzeit: null } }, {});
  assert.equal(fest.kraft.date, add(MO, 5), "ein fester Termin bleibt, wo du ihn gesetzt hast");
});

/* ---------- 5.4 Testrhythmus: LT1 und LT2 bestimmt + Zonen bestätigt → kein neuer Rad-Stufentest nach wenigen Wochen ---------- */
test("5.4 Rad-Stufentest: ein vollständiger Test (LT1 und LT2 bestimmt, Zonen bestätigt) gilt auch ohne Ausbelastung; ein unvollständiger löst weiter den ausbelasteten Test aus", () => {
  const FK = require("../js/formkurve.js"); globalThis.FK = FK;
  const AN = require("../js/analyse.js"), V62 = require("../js/v62.js");
  const HEUTE = "2026-12-21", RENNEN = [{ name: "Rennen A", short: "A", date: "2027-06-06", prio: "A" }];
  const S = AN.saison(HEUTE, RENNEN);
  const ctx = (rad) => ({ heute: HEUTE, bis: "2027-06-06", wochen: S.wochen, rennen: RENNEN, erledigt: { css: [], rad, lauf: [], check: [] }, fest: [], planned: [], sperren: [] });
  const erste = (rad) => V62.testplan(ctx(rad)).vorschlaege.filter((v) => v.kind === "stufentest" && v.sport === "rad").sort((a, b) => a.date.localeCompare(b.date))[0];
  const tage = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  const T = (datum, extra) => Object.assign({ date: datum, ausbelastet: false }, extra || {});
  const roh = erste([T("2026-12-17")]);
  assert.ok(roh && /nicht ausbelastet/.test(roh.note), "ohne «fertig»: wie bisher der ausbelastete Test");
  const voll = erste([T("2026-12-17", { fertig: true })]);
  assert.ok(!voll || tage("2026-12-17", voll.date) >= 49, `mit «fertig»: erst nach dem normalen Abstand (8 Wochen): ${voll && voll.date}`);
  assert.ok(!voll || !/nicht ausbelastet/.test(voll.note));
  // Aufbau des Kennzeichens aus einem Eintrag von D.schwellen.tests
  const lt = (x) => ({ status: "vorläufig", lo: x, hi: x + 4, methoden: ["dickhuth"] });
  assert.equal(V62.testFertig({ datenstatus: "bestätigt", lt1: lt(180), lt2: lt(236) }), true);
  assert.equal(V62.testFertig({ datenstatus: "vorschau", lt1: lt(180), lt2: lt(236) }), false, "Zonen nicht bestätigt");
  assert.equal(V62.testFertig({ datenstatus: "bestätigt", lt1: lt(180), lt2: { status: "nicht", methoden: [] } }), false, "LT2 nicht bestimmt");
  assert.equal(V62.testFertig({ datenstatus: "bestätigt", lt1: lt(180) }), false, "LT2 fehlt");
  assert.equal(V62.testFertig(null), false);
  const ix = require("fs").readFileSync(__dirname + "/../index.html", "utf8");
  assert.match(ix, /fertig: V62\.testFertig\(t\)/, "die Seite reicht das Kennzeichen an den Testplan weiter");
  assert.match(fs.readFileSync(`${__dirname}/sim/seite.cjs`, "utf8"), /fertig: win\.V62\.testFertig\(t\)/, "der Simulator rechnet den Testplan wie die Seite (31.12.2026: er zeigte einen Rad-Stufentest zu viel)");
});

/* ---------- 5.5 Rennstrategie: Neopren-Tempo, eine Rad-Regel (höchstens ~80 % LT2), Verpflegung mit Aufbau ---------- */
const RSTx = require("../js/rennstrategie.js"), VPx = require("../js/verpflegung.js"), V64x = require("../js/v64.js");
const IRON = { sport: "triathlon", klasse: "lang", rad_km: 180, lauf_km: 42.2, schwimm_m: 3800, ziel_s: 36000 };
const EIN = { kg: 75, lt1_w: 200, lt2_w: 215, lt1_pace: 330, css_s: 125 };      // erfunden: LT2 nah an LT1 → die 80-%-Regel greift

test("5.5 Neopren-Tempo: die Schwimmzeit der Strategie rechnet mit dem eingegebenen Tempo statt mit der CSS", () => {
  const ohne = RSTx.strategie(IRON, EIN), mit = RSTx.strategie(IRON, Object.assign({ neo_s: 115 }, EIN));
  assert.equal(mit.schwimm.pace100_s, 115); assert.equal(mit.schwimm.neopren, true);
  assert.equal(Math.round(mit.schwimm.zeit_s), Math.round(3800 / 100 * 115));
  assert.ok(ohne.schwimm.zeit_s - mit.schwimm.zeit_s > 8 * 60, "mit Neopren-Tempo über 8 Minuten schneller als CSS × 1,03");
  assert.ok(mit.summe_s < ohne.summe_s);
  assert.ok(mit.annahmen.some((a) => /Neopren/.test(a)));
  const nurNeo = RSTx.strategie(IRON, { kg: 75, lt1_w: 200, lt1_pace: 330, neo_s: 115 });
  assert.ok(!nurNeo.luecken.some((l) => /CSS fehlt/.test(l)), "mit Neopren-Tempo ist die fehlende CSS keine Lücke");
});
test("5.5 Neopren-Tempo: die Einstellung wird geprüft (50 bis 300 s je 100 m) und von der Seite übernommen", () => {
  const V75 = require("../js/v75.js");
  const pr = (neo) => V75.pruefen({ id: "pe-schwimm", hilfsmittel: [], pool: 25, stile: ["ruecken"], anfaenger: false, neo_s: neo });
  assert.equal(pr(115), null); assert.equal(pr(null), null); assert.equal(pr(50), null); assert.equal(pr(300), null);
  for (const falsch of [10, 49, 301, "1:55", NaN]) assert.ok(pr(falsch), "abgelehnt: " + falsch);
  const E = V75.einstellungen([V75.eintrag("pe-schwimm", { hilfsmittel: ["brett"], pool: 50, stile: ["ruecken"], anfaenger: false, neo_s: 115 }, "2026-12-01T10:00:00Z")], []);
  assert.equal(E.schwimm.neo_s, 115, "gespeichertes Neopren-Tempo kommt in den Einstellungen an");
  assert.equal(V75.einstellungen([], []).schwimm.neo_s, null);
  const q = require("fs").readFileSync(__dirname + "/../js/v75.js", "utf8"), py = require("fs").readFileSync(__dirname + "/../tools/merge_daily.py", "utf8");
  assert.match(q, /neo_s != null && !\(typeof e\.neo_s === "number"/); assert.match(py, /50 <= n <= 300/);
  const ui = require("fs").readFileSync(__dirname + "/../js/v75-ui.js", "utf8"), rs = require("fs").readFileSync(__dirname + "/../js/rennstrategie-ui.js", "utf8");
  assert.match(ui, /data-pe="neo"/); assert.match(ui, /art === "neo" \? neoBlatt\(i\)/); assert.match(rs, /neo_s: neoS\(\)/);
});
test("5.5 Rad-Regel: Langdistanz höchstens 80 % der Leistung an LT2 – Strategie und Training rechnen gleich", () => {
  assert.equal(RSTx.KLASSEN.lang.rad_max_lt2, V64x.RENNTEMPO.lang.rad_max_lt2, "eine Zahl für beide");
  const S = RSTx.strategie(IRON, EIN), deckel = Math.floor(215 * 0.8 / 5) * 5;       // 170
  assert.equal(deckel, 170);
  assert.ok(S.rad.watt <= deckel && S.rad.bis <= deckel, `Strategie Rad ≤ ${deckel} W: ${S.rad.watt}/${S.rad.bis}`);
  assert.equal(S.rad.deckel_w, deckel); assert.equal(S.rad.deckel_wirkt, true);
  const B = V64x.renntempoBereich("rad", 200, "lang", 215);
  assert.ok(B.hi <= deckel && B.lo <= B.hi && B.kapp === true, `Training Rad ≤ ${deckel} W: ${B.lo}–${B.hi}`);
  // Ohne LT2 oder bei weit entferntem LT2 bleibt alles wie bisher
  assert.deepEqual([V64x.renntempoBereich("rad", 200, "lang").lo, V64x.renntempoBereich("rad", 200, "lang").hi], [180, 190]);
  const B2 = V64x.renntempoBereich("rad", 200, "lang", 240); assert.deepEqual([B2.lo, B2.hi, B2.kapp], [180, 190, false]);
  assert.equal(RSTx.strategie(IRON, Object.assign({}, EIN, { lt2_w: 240 })).rad.deckel_wirkt, false);
  // 70.3 und ohne Klasse: keine 80-%-Regel
  assert.equal(V64x.renntempoBereich("rad", 200, "halb", 215).hi, 200); assert.equal(V64x.renntempoBereich("rad", 200, null, 215).hi, 200);
  // Zieltext im Training nennt die gekappten Werte
  const SK = { rad_w: [{ z: "Z1", von: null, bis: 160 }, { z: "Z2", von: 160, bis: 200 }, { z: "Z3", von: 200, bis: 215 }, { z: "Z4", von: 215, bis: 230 }, { z: "Z5", von: 230, bis: null }] };
  assert.match(V64x.ziel("renntempo", "rad", SK, null, "lang"), /^160–170 W \(LT1 200 W\)/);
  const G = require("../js/v66.js").garminZiel("renntempo", "rad", SK, "lang"); assert.ok(G.hi <= 170);
  const wk = require("fs").readFileSync(__dirname + "/../js/wissen.js", "utf8"); assert.match(wk, /höchstens etwa 80 % der Leistung an LT2/);
});
test("5.5 Verpflegung: Aufbau 60 → 90 g/h für die Langdistanz, eigene Stufe gewinnt, Lauf im Rennen weniger", () => {
  assert.deepEqual([20, 16, 15, 12, 11, 8, 7, 0].map((w) => VPx.aufbauStufe(w)), [60, 60, 70, 70, 80, 80, 90, 90]);
  assert.equal(VPx.aufbauStufe(null), null); assert.equal(VPx.aufbauStufe(-1), null);
  const lang = { sport: "rad", dauer: 330, art: "lang", teile: [["z2", 330]], minuten: { hart: 0 } };
  const ziel = (W, e) => VPx.ziel(e || lang, Object.assign(VPx.wahl([], null), W));
  assert.equal(ziel({}).g_h, 60, "ohne Rennen: wie bisher 60");
  assert.equal(ziel({ aufbau_wochen: 20 }).g_h, 60);
  assert.equal(ziel({ aufbau_wochen: 6 }).g_h, 90, "die 5h30-Ausfahrt nahe am Rennen: nicht pauschal 60");
  assert.ok(ziel({ aufbau_wochen: 6 }).aufbau && /Aufbau/.test(ziel({ aufbau_wochen: 6 }).gruende.join(" ")));
  assert.equal(ziel({ aufbau_wochen: 6, max_eigen: true, max_g_h: 70 }).g_h, 70, "eine eigene Stufe gewinnt");
  assert.equal(ziel({ aufbau_wochen: 6 }, Object.assign({}, lang, { dauer: 130, teile: [["z2", 130]] })).g_h, 60, "unter 2,5 h kein Aufbau");
  // Rennen: Rad 90, Lauf 15 g/h weniger; andere Klassen ohne Abzug
  const rad = ziel({ aufbau_wochen: 0 }, Object.assign({}, lang, { rennen: "lang", dauer: 330 })), lauf = ziel({ aufbau_wochen: 0 }, { sport: "lauf", dauer: 240, art: "lang", rennen: "lang", teile: [["renntempo", 240]], minuten: { hart: 0 } });
  assert.equal(rad.g_h, 90); assert.equal(lauf.g_h, 75);
  const R = VPx.plan(Object.assign({}, lang, { uid: "x" }), { W: Object.assign(VPx.wahl([], null), { aufbau_wochen: 6 }), kg: 75 });
  assert.ok(R.hinweise.some((h) => /Darmtraining-Aufbau/.test(h)));
  const wk = require("fs").readFileSync(__dirname + "/../js/wissen.js", "utf8");
  assert.match(wk, /60 g bis 16 Wochen vor dem Rennen, dann 70 g, ab 8 Wochen vorher 80 g und in den letzten Wochen 90 g/);
  const ui = require("fs").readFileSync(__dirname + "/../js/verpflegung-ui.js", "utf8"); assert.match(ui, /aufbau_wochen: aufbauWochen\(ds, e\)/);
});
test("5.5 Strategie: Verpflegung im Rennen kommt aus dem Aufbau (Rad 90, Lauf 75) – über die Verpflegungs-Funktion der Seite", () => {
  const verp = (e) => { const R = VPx.plan(Object.assign({ uid: "r" }, e), { W: Object.assign(VPx.wahl([], null), { aufbau_wochen: e.rennen === "lang" ? 0 : null }), kg: 75 }); return { R, K: VPx.knapp(R, e, { naechsteStd: null }) }; };
  const S = RSTx.strategie(IRON, Object.assign({ verpflegung: verp }, EIN));
  assert.equal(S.verpflegung.rad.g_h, 90); assert.equal(S.verpflegung.lauf.g_h, 75);
});

/* ---------- 5.6 Puls bei 240 W ---------- */
test("5.6 Puls bei 240 W: je Stufentest zwischen den Stufen berechnet, Zeile mit Ziel 145", () => {
  const FKx = require("../js/formkurve.js"), ENx = require("../js/entwicklung.js");
  assert.equal(FKx.hfInterp([{ x: 220, hf: 140 }, { x: 240, hf: 150 }, { x: 260, hf: 160 }], 240), 150);
  assert.equal(FKx.hfInterp([{ x: 220, hf: 140 }, { x: 260, hf: 160 }], 240), 150, "linear zwischen zwei Stufen");
  assert.equal(FKx.hfInterp([{ x: 220, hf: 140 }, { x: 230, hf: 145 }], 240), null, "nie über die gemessenen Stufen hinaus");
  assert.equal(FKx.hfInterp([{ x: 220, hf: 140 }], 220), null);
  assert.deepEqual(FKx.EW_HF_ZIEL, { x: 240, hf: 145 }); assert.ok(FKx.EW_METRIKEN.hf240);
  const test = (id, datum, hf240) => ({ test: id, datum, sport: "rad", datenstatus: "bestätigt", protokoll: "rad-stufen-120-20-5", stufen: [{ x: 200, la: 1.4, hf: hf240 - 12 }, { x: 220, la: 1.8, hf: hf240 - 6 }, { x: 260, la: 3.5, hf: hf240 + 8 }] });
  const D = { schwellen: { tests: [test("a", "2026-03-01", 156), test("b", "2026-12-17", 150)] }, lactate: [], laktat_vorschau: [] };
  const P = FKx.entwicklungPunkte(D, "hf240", { x: 240 });
  assert.deepEqual(P.map((p) => p.date), ["2026-03-01", "2026-12-17"]); assert.ok(P.every((p) => p.v > 100 && p.v < 200));
  assert.ok(Math.abs(P[1].v - 150 - 0.0) < 8, "Wert aus den Stufen");
  const r = { metric: "hf240", status: "verbessert", median: { P: 150, R: 156 }, diff: -6, n: { P: 1, R: 1 }, ziel: 145, letzter: { v: 150 } };
  const z = ENx.zeile(FKx, r); assert.match(z.sub, /Ziel 145 bpm, zuletzt 150/);
  const v55 = require("fs").readFileSync(__dirname + "/../js/v55.js", "utf8"); assert.match(v55, /entwicklungPunkte\(D, "hf240"/);
});

/* ---------- 5.7 Test starten: dieselbe Quelle wie der geplante Test, Ende über LT2 ---------- */
test("5.7 Test starten: Vorlage aus dem geplanten Test (Rad ab 160 W bis 400 W, Lauf 8 Stufen bis 17,3 km/h), Ende über LT2", () => {
  const rad = V64x.testVorlage("rad"), lauf = V64x.testVorlage("lauf");
  assert.deepEqual([rad.start, rad.schritt, rad.stufe_s, rad.n, rad.ende], [160, 20, 300, 13, 400]);
  assert.deepEqual([lauf.start, lauf.schritt, lauf.stufe_s, lauf.n, lauf.ende], [10.3, 1, 270, 8, 17.3]);
  // dieselbe Zahl wie die Stufen des geplanten Tests
  assert.equal(V64x.testStufen("lauf").filter((s) => s.typ === "stufe").length, lauf.n);
  assert.equal(V64x.testStufen("rad").filter((s) => s.typ === "stufe").length, rad.n);
  // LT2 Lauf ≈ 14,5 km/h: der Test endet klar darüber; die alte Vorlage (5 Stufen von 10 bis 14) hätte darunter geendet
  assert.ok(lauf.ende > 14.5 + 2 && 10 + 4 * 1 < 14.5);
  assert.ok(V64x.testVorlage("lauf", 18.5).ende >= 18.5 + 2, "bei höherer LT2 wird die Reihe verlängert");
  const ui = require("fs").readFileSync(__dirname + "/../js/v5-ui.js", "utf8");
  assert.match(ui, /V64\.testVorlage\(sp\)/); assert.match(ui, /vorlagenAusPlan\(\);/); assert.match(ui, /start: 10\.3, schritt: 1, stufe_s: 270, n: 8/);
  assert.doesNotMatch(ui, /start: 120, schritt: 20, stufe_s: 300, n: 10/); assert.doesNotMatch(ui, /start: 10, schritt: 1, stufe_s: 300, n: 5/);
  assert.match(ui, /name="start"/); assert.doesNotMatch(ui, /step="0\.5" name="start"/);
});
