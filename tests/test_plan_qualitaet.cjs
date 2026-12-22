/* Plan-Qualität (V9.99.55, Chat 8 vom 13.12.2026): macht der Plan trainingstechnisch Sinn? Die Szenarien (tests/sim/plan-szenarien.cjs: Aufbau 4 bis 104 Wochen, B- und C-Rennen, Verteilung,
   Krank, Verletzung, Pause, Urlaub, Trainingslager, verpasste Einheit, weniger Zeit, Check-in, zwei Sportarten, Stabilität, Grenzfälle) laufen mit erfundenem Athleten durch und werden gegen die
   Regeln aus tests/sim/plan-regeln.cjs geprüft (Aufbau A, Verteilung V, Tests T, Taper Q, Ereignisse E, Stabilität S). Dazu vier gezielte Tests für die behobenen Fehler:
   koppel-vor-ausfahrt-1.0 (js/v66.js), krank-rueckkehr-2.0 (js/v64.js), taper-von-ist-1.0 (js/v75.js), erholung-kapazitaet-1.0 (js/v64-ui.js).
   V9.99.77 (zweite Runde): halbdistanz-lang-1.0 (js/v64.js: Langer Lauf bei Halbdistanz höchstens 120 min) und pause-rueckkehr-1.0 (js/v75.js, js/v75-ui.js, js/v64-ui.js:
   Verletzung und Pause ab 7 Tagen mit sanftem Wiedereinstieg wie nach einer Krankheit).
   V9.99.86 (dritte Runde): halbdistanz-lang-1.1 (Renntempo-Ausfahrt der Halbdistanz höchstens 4 h) und erholung-test-1.0 (js/v64.js: in der Erholungswoche ersetzt der Stufentest die lange Einheit
   seiner Sportart am Tag danach; nie zwei lange Einheiten an Land an einem Tag).
   V9.99.115 (Plan-Fehler 19.12.2026, Krafttraining verdrängt den langen Lauf): kraft-plan-1.3 (js/v76.js, js/v64-ui.js) und hartlang-nie-1.0 (js/v66.js) – Szenarien K1/K2 und ein Streutest
   mit zufälligen Tageswerten. Alles erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const V75 = require("../js/v75.js");
const V64 = require("../js/v64.js");
const S = require("./sim/plan-szenarien.cjs");
const P = require("./sim/plan-regeln.cjs");

const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("Alle Szenarien: keine Regelverletzung (Fehler); Hinweise bleiben erlaubt", async (t) => {
  const Z = await S.laufen();
  assert.ok(Z.length >= 30, `mindestens 30 Szenarien (${Z.length})`);
  const ids = new Set(Z.map((z) => z.id));
  assert.equal(ids.size, Z.length, "jede Kennung einmal");
  for (const z of Z) await t.test(`${z.id} ${z.name}`, () => {
    const f = z.meldungen.filter((m) => m.schwere === "fehler");
    assert.equal(f.length, 0, f.slice(0, 6).map((m) => `${m.regel} ${m.woche} ${m.text}`).join("\n"));
    assert.ok(z.erwartung && z.ergebnis && z.beleg, "Erwartung, Ergebnis und Beleg stehen in der Zeile");
  });
});

test("koppel-vor-ausfahrt-1.0: der Koppellauf fällt nicht weg, die Ausfahrt wird kürzer (Rennen in 12 Wochen; Langdistanz – bei der Halbdistanz braucht es die Kürzung nicht mehr)", async () => {
  for (const klasse of ["lang", "halb"]) {
    const sim = P.neuePlanSim({ D: P.athletPQ({ start: S.START, rennen: [{ name: "Rennen (Sim)", short: "Rennen", date: S.sonntagNach(12), prio: "A", klasse }] }), start: S.START });
    const W = P.wochenListe(sim, S.START, 13), spez = W.filter((w) => w.phase === "Wettkampfspezifisch" && !w.erh && !w.fehlt);
    assert.ok(spez.length >= 5, `${klasse}: Belastungswochen in der spezifischen Phase`);
    // ab dem Modellwechsel (Renntempo in der langen Ausfahrt) gehört der Koppellauf in jede Belastungswoche
    const renn = spez.filter((w) => P.einheiten(w).some((e) => e.art === "lang" && e.sport === "rad" && /Renntempo/.test(e.titel)));
    assert.ok(renn.length >= 3, `${klasse}: Wochen mit Renntempo-Ausfahrt: ${renn.length}`);
    for (const w of renn) assert.ok(P.einheiten(w).some((e) => e.art === "koppel"), `${klasse} ${w.mo}: Koppellauf nach der Ausfahrt mit Renntempo`);
    for (const w of spez) assert.ok(!w.hinweise.some((h) => /Koppellauf.*entfällt: keine Zeit nach der Ausfahrt/.test(h)), `${klasse} ${w.mo}: kein Wegfall wegen «keine Zeit nach der Ausfahrt»`);
    const gekuerzt = renn.flatMap((w) => w.hinweise.filter((h) => /Renntempo.* statt /.test(h)));
    // Langdistanz: Lauf bis 135 min + Ausfahrt + Koppellauf passen nicht in den Tag – die Ausfahrt wird gekürzt und das steht in den Hinweisen. Halbdistanz (Lauf höchstens 120 min): passt, nichts zu kürzen.
    if (klasse === "lang") assert.ok(gekuerzt.length > 0, "die Ausfahrt wird gekürzt und das steht in den Hinweisen der Woche");
    for (const w of renn) for (const e of P.einheiten(w).filter((x) => x.art === "lang" && x.sport === "rad")) assert.ok(e.dauer >= 0.75 * 285 - 5 && e.dauer <= 300, `${klasse} ${w.mo}: Ausfahrt ${e.dauer} min nie unter drei Viertel`);
  }
  assert.match(R("js/v66.js"), /koppel-vor-ausfahrt-1\.0/, "Kennung im Code");
});

test("krank-rueckkehr-2.0: die Rückkehrwoche ist locker – nichts Hartes, nichts Langes (3 Tage krank, Rückkehr am Samstag)", async () => {
  const Z = await S.laufen({ nur: ["E1", "E2"] });
  assert.equal(Z.length, 2);
  for (const z of Z) assert.equal(z.meldungen.filter((m) => m.schwere === "fehler").length, 0, z.name);
  // direkt: Rückkehrwoche an Land höchstens Rad 90 / Lauf 45 min, keine Schlüsseleinheit
  const sim = P.neuePlanSim({ D: P.athletPQ({ start: S.START, rennen: [{ name: "Halb (Sim)", short: "Halb", date: S.sonntagNach(22), prio: "A", klasse: "halb" }] }), start: S.START });
  await sim.tage(S.START, P.tageAbstand(S.START, "2027-01-12") + 1, {});
  sim.S.tag("2027-01-13", "07:00");
  const v = sim.win.V75, I = sim.S.inbox, ein = (id, f) => v.eintrag(id, f, "2027-01-13T06:00:00.000Z", v.aktuell(sim.D.plan_einstellungen || [], I.data.planeinstellung || [], id));
  await I.upsert("planeinstellung", ein("pe-status", { art: "krank", ab: "2027-01-13" })); sim.S.neu();
  await sim.tage("2027-01-13", 3, { ausfuehren: () => [], ampel: () => "ignorieren" });
  sim.S.tag("2027-01-16", "07:00");
  await I.upsert("planeinstellung", ein("pe-status", { art: "aktiv", krank: { von: "2027-01-13", bis: "2027-01-15" } })); sim.S.neu();
  for (const mo of ["2027-01-11", "2027-01-18"]) {
    const w = P.wochenListe(sim, mo, 1)[0];
    assert.ok(w.erh, `${mo} ist Erholung`);
    assert.ok(w.hinweise.some((h) => /nichts Hartes, nichts Langes/.test(h)), "der Hinweis steht da");
    for (const e of P.einheiten(w).filter((x) => P.LAND(x) && !x.test && x.date >= "2027-01-16")) {
      assert.notEqual(e.stufe, "hart", `${e.date} ${e.titel}`);
      assert.ok(e.dauer <= (e.sport === "rad" ? 90 : 45) + 0, `${e.date} ${e.titel} ${e.dauer} min`);
    }
  }
  assert.match(R("js/v64.js"), /krank-rueckkehr-2\.0/, "Kennung im Code");
});

test("taper-von-ist-1.0: der Taper senkt die letzte Belastungswoche, nicht eine nie erreichte Spitze (V75.rampe)", () => {
  const A = { schwimm: 0.2, rad: 0.5, lauf: 0.3 }, basis = { schwimm: { h: 2 }, rad: { h: 5 }, lauf: { h: 3 } };           // jetzt 10 h
  const wochen = (n) => { const L = []; let m = "2027-01-04"; const d = (iso, k) => new Date(Date.parse(iso + "T12:00:00Z") + k * 864e5).toISOString().slice(0, 10); for (let i = 0; i < n; i++) { L.push({ woche: m, phase: i >= n - 2 ? "Taper" : "Wettkampfspezifisch", erholung: false }); m = d(m, 7); } return L; };
  // kurze Vorlaufzeit: 2 Belastungswochen + 2 Taper-Wochen, Spitze 16 h – die Rampe kommt wegen des 10-%-Deckels nur auf etwa 11 h
  const ST = V75.STEIGERUNG.standard, kurz = V75.rampe(wochen(4), basis, 16, ST, A), last = kurz[1].roh.summe;
  assert.ok(last < 12, `die Rampe erreicht die Spitze nicht (${last.toFixed(1)} h)`);
  assert.ok(kurz[2].summe <= 0.6 * last + 0.5 + 1e-9, `Taper-Woche 1 ${kurz[2].summe} h ≤ 60 % von ${last.toFixed(1)} h`);
  assert.ok(kurz[3].summe <= 0.4 * last + 0.5 + 1e-9, `Taper-Woche 2 ${kurz[3].summe} h ≤ 40 % von ${last.toFixed(1)} h`);
  // genug Vorlauf: die Spitze ist erreicht, der Taper bleibt 60 % und 40 % der Spitze (wie vorher)
  const lang = V75.rampe(wochen(20), basis, 16, ST, A);
  assert.equal(lang[18].summe, Math.round(16 * 0.6 * 2) / 2);
  assert.equal(lang[19].summe, Math.round(16 * 0.4 * 2) / 2);
  assert.match(R("js/v75.js"), /taper-von-ist-1\.0/, "Kennung im Code");
});

test("erholung-kapazitaet-1.0: bei knapper Wochenzeit bleibt die Erholungswoche eine Erholung (≤ 80 % der Belastungswoche davor)", async () => {
  const Z = await S.laufen({ nur: ["C2"] });
  assert.equal(Z.length, 1);
  const f = Z[0].meldungen.filter((m) => m.schwere === "fehler");
  assert.equal(f.length, 0, f.map((m) => `${m.regel} ${m.woche} ${m.text}`).join("\n"));
  assert.ok(!Z[0].meldungen.some((m) => m.regel === "A3" && m.schwere === "hinweis" && /Erholungswoche \d/.test(m.text) && /9\d %/.test(m.text)), "keine Erholungswoche mit über 90 %");
  assert.match(R("js/v64-ui.js"), /erholung-kapazitaet-1\.0/, "Kennung im Code");
});

test("halbdistanz-lang-1.0 und 1.1: bei einer Halbdistanz bleibt der Lange Lauf in der wettkampfspezifischen Phase bei höchstens 120 min, die Renntempo-Ausfahrt bei höchstens 4 h, bei der Langdistanz nicht (V64.LANG_KLASSE, V64.LANG_RT_KLASSE)", async () => {
  // Klasse: eingetragene Klasse, sonst nur bei eindeutigem Namen – nie geraten
  assert.equal(V64.rennKlasse({ klasse: "halb", name: "X" }), "halb");
  assert.equal(V64.rennKlasse({ klasse: "lang", name: "Ironman 70.3" }), "lang", "die eingetragene Klasse gilt vor dem Namen");
  assert.equal(V64.rennKlasse({ name: "Ironman 70.3 Test (Sim)" }), "halb");
  assert.equal(V64.rennKlasse({ name: "Halbdistanz (Sim)" }), "halb");
  assert.equal(V64.rennKlasse({ name: "Stadt Half Marathon" }), null, "Halbmarathon ist keine Halbdistanz");
  assert.equal(V64.rennKlasse({ klasse: "eigen", name: "Mein Rennen" }), null);
  assert.equal(V64.rennKlasse(null), null);
  assert.deepEqual(V64.LANG_KLASSE, { halb: { Wettkampfspezifisch: { rad: 270, lauf: 120 } } });
  assert.deepEqual(V64.LANG_RT_KLASSE, { halb: { Wettkampfspezifisch: 240 } });
  // Simulator: Rennen in 16 Wochen, A-Rennen; dieselben Wochen, nur die Klasse wechselt
  const lauf = async (klasse) => {
    const sim = P.neuePlanSim({ D: P.athletPQ({ start: S.START, rennen: [{ name: "Rennen (Sim)", short: "Rennen", date: S.sonntagNach(16), prio: "A", klasse }] }), start: S.START });
    const W = P.wochenListe(sim, S.START, 17).filter((w) => !w.fehlt && w.phase === "Wettkampfspezifisch" && !w.erh);
    const mx = (w, sp) => Math.max(0, ...P.einheiten(w).filter((e) => e.sport === sp && e.art === "lang").map((e) => e.dauer));
    return { W, lauf: W.map((w) => mx(w, "lauf")), rad: W.map((w) => mx(w, "rad")), h: W.map((w) => P.stunden(w)) };
  };
  const halb = await lauf("halb"), lang = await lauf("lang");
  assert.ok(halb.W.length >= 4, "Belastungswochen in der spezifischen Phase");
  assert.ok(Math.max(...halb.lauf) <= 120, `Halbdistanz: Langer Lauf ${halb.lauf.join("/")} höchstens 120 min`);
  assert.ok(Math.max(...halb.rad) <= 270, `Halbdistanz: Lange Ausfahrt ${halb.rad.join("/")} höchstens 270 min`);
  assert.ok(Math.max(...lang.lauf) > 120, `Langdistanz bleibt unverändert (Langer Lauf ${lang.lauf.join("/")} über 120 min)`);
  // 1.1: die Renntempo-Ausfahrt der Halbdistanz höchstens 4 h (240 min), bei der Langdistanz bleibt sie bis 270 min; die lockere Lange Ausfahrt der Halbdistanz bleibt bei 270 min
  assert.ok(lang.rad.some((x) => x > 240), `Langdistanz: Ausfahrt über 240 min (${lang.rad.join("/")})`);
  assert.ok(halb.rad.every((x, i) => x <= lang.rad[i]), "Halbdistanz nie länger als Langdistanz");
  const rt = halb.W.flatMap((w) => P.einheiten(w).filter((e) => e.sport === "rad" && /Renntempo/.test(e.titel)).map((e) => e.dauer));
  assert.ok(rt.length >= 3, `Wochen mit Renntempo-Ausfahrt (${rt.length})`);
  assert.ok(Math.max(...rt) <= 240, `Halbdistanz: Renntempo-Ausfahrt ${rt.join("/")} höchstens 240 min`);
  const rtL = lang.W.flatMap((w) => P.einheiten(w).filter((e) => e.sport === "rad" && /Renntempo/.test(e.titel)).map((e) => e.dauer));
  assert.ok(Math.max(...rtL) > 240, `Langdistanz: Renntempo-Ausfahrt bleibt über 240 min (${rtL.join("/")})`);
  // Stunden: höchstens die Zeit der gekürzten Ausfahrt weniger (die Seite meldet sie als «nicht verteilt»), nie mehr
  // V9.99.120 (schwimm-luecke-1.0): Zeit als Ziel füllt nicht mehr mit langem Schwimmen; eine lockere Zusatz-Ausfahrt (45–50 min) kann in einer der beiden Wochen stehen und in der anderen nicht – daher 1,51 h nach unten
  halb.h.forEach((x, i) => assert.ok(x <= lang.h[i] + 0.51 && x >= lang.h[i] - 1.51, `Wochenstunden fast gleich (${x.toFixed(1)} gegen ${lang.h[i].toFixed(1)} h)`));
  assert.ok(halb.W.some((w) => (w.hinweise || []).some((h) => /nicht verteilt \(längste Ausfahrt in dieser Phase höchstens 4h, mit Renntempo\)/.test(h))), "der Rest wird gemeldet, nie still verteilt");
  assert.match(R("js/v64.js"), /halbdistanz-lang-1\.1/, "Kennung im Code");
  assert.equal(V64.VERSIONS && V64.VERSIONS.halbdistanz, "halbdistanz-lang-1.1");
});

test("pause-rueckkehr-1.0: Verletzung und Pause ab 7 Tagen wie eine Krankheit (7–13 Tage eine lockere Woche, ab 14 Tagen zwei, dann weniger Umfang); darunter nichts (V75.krankPlan)", () => {
  const E = (grund, von, bis) => ({ status: { art: "aktiv" }, krank: Object.assign({ von, bis }, grund === "krank" ? null : { grund }) });
  assert.equal(V75.VERSIONS.pause, "pause-rueckkehr-1.0");
  assert.equal(V75.KRANK.pause_mittel_ab, 7);
  assert.equal(V75.KRANK.pause_lang_ab, 14);
  // unter 7 Tagen: keine Rückkehrregel, die Seite plant weiter wie bisher
  for (const g of ["verletzt", "pause"]) assert.equal(V75.krankPlan(E(g, "2027-01-13", "2027-01-18"), "2027-01-19"), null, `${g} 6 Tage`);
  // 7–13 Tage: «mittel» – Rückkehr am Sonntag nach Mittwoch + 9 Tagen: eine lockere Woche, der Test erst danach
  const m = V75.krankPlan(E("pause", "2027-01-13", "2027-01-22"), "2027-01-23");
  assert.equal(m.art, "mittel"); assert.equal(m.grund, "pause"); assert.equal(m.tage, 10); assert.equal(m.aufbau, null);
  assert.deepEqual(m.erholung, ["2027-01-18", "2027-01-25"].slice(0, m.erholung.length)); assert.ok(m.erholung.length <= 2);
  assert.ok(m.testAb > m.erholung[m.erholung.length - 1], "Test erst nach der lockeren Woche");
  // ab 14 Tagen: «lang» – zwei lockere Wochen, danach die Aufbauwoche
  const l = V75.krankPlan(E("verletzt", "2027-01-13", "2027-02-02"), "2027-02-03");
  assert.equal(l.art, "lang"); assert.equal(l.grund, "verletzt"); assert.equal(l.tage, 21);
  assert.ok(l.erholung.length >= 2 && l.aufbau, "zwei lockere Wochen und eine Aufbauwoche");
  assert.equal(l.aufbau, P.addDays(l.erholung[l.erholung.length - 1], 7));
  // Krankheit bleibt wie bisher (ab 3 Tagen mittel, ab 7 lang) – derselbe Datensatz ohne Grund
  assert.equal(V75.krankPlan(E("krank", "2027-01-13", "2027-01-15"), "2027-01-16").art, "mittel");
  assert.equal(V75.krankPlan(E("krank", "2027-01-13", "2027-01-26"), "2027-01-27").art, "lang");
  assert.equal(V75.krankPlan(E("krank", "2027-01-13", "2027-01-26"), "2027-01-27").grund, "krank");
  // Text: das passende Wort
  assert.match(V75.krankText(m), /Pause/); assert.doesNotMatch(V75.krankText(m), /Krankheit/);
  assert.match(V75.krankText(l), /Verletzung/);
  assert.match(V75.krankText(V75.krankPlan(E("krank", "2027-01-13", "2027-01-26"), "2027-01-27")), /Krankheit/);
  assert.equal(V75.krankWoche(m, m.erholung[0]).grund, "pause");
  // Prüfung des Datensatzes: nur krank, verletzt, pause
  const eintrag = (grund) => V75.pruefen({ id: "pe-status", art: "aktiv", krank: { von: "2027-01-13", bis: "2027-01-22", grund } });
  for (const g of ["krank", "verletzt", "pause"]) assert.equal(eintrag(g), null, g);
  assert.match(String(eintrag("urlaub")), /Grund/);
});

test("pause-rueckkehr-1.0: Szenarien Verletzung 3 Wochen, Pause 10 Tage und 5 Tage – lockere Rückkehr, kein Sprung, kurze Pause ohne Regel", async () => {
  const Z = await S.laufen({ nur: ["E4", "E5", "E15"] });
  assert.equal(Z.length, 3);
  for (const z of Z) assert.equal(z.meldungen.filter((m) => m.schwere === "fehler").length, 0, `${z.id}: ` + S.kurzMeld(z.meldungen).join("\n"));
  assert.ok(/Pause|Verletz/.test(Z.map((z) => z.beleg).join(" ")));
  for (const f of ["js/v75.js", "js/v75-ui.js", "js/v64.js", "js/v64-ui.js", "js/v6-plan.js", "tools/merge_daily.py"]) assert.match(R(f), /pause-rueckkehr-1\.0|verletzt/, `${f} kennt den Grund`);
  assert.match(R("js/v75.js"), /pause-rueckkehr-1\.0/, "Kennung im Code");
  assert.match(R("js/v64-ui.js"), /pause-rueckkehr-1\.0/, "Kennung im Code (Woche nach der Aufbauwoche)");
});

test("erholung-test-1.0: in der Erholungswoche ersetzt der Stufentest die lange Einheit seiner Sportart am Tag danach (V64.woche)", () => {
  const MO = "2027-01-04", FR = "2027-01-08", SA = "2027-01-09", SO = "2027-01-10";
  const woche = (erh, test) => V64.woche({ woche: MO, phase: "Wettkampfspezifisch", erholung: erh, stunden: 10, modell: "polarisiert", tests: [test] });
  const am = (w, d) => w.tage.find((t) => t.date === d).einheiten;
  const lang = (w, d, sp) => am(w, d).filter((e) => e.sport === sp && e.art === "lang");
  // Lauf-Test am Samstag in der Erholungswoche: der Lange Lauf am Sonntag entfällt, die Lange Ausfahrt der anderen Sportart bleibt
  const a = woche(true, { date: SA, kind: "stufentest", sport: "lauf" });
  assert.equal(lang(a, SO, "lauf").length, 0, "kein Langer Lauf am Tag nach dem Lauf-Test");
  assert.ok(am(a, SA).some((e) => e.art === "test" && e.sport === "lauf"), "der Lauf-Test steht am Samstag");
  assert.ok(lang(a, SA, "rad").length === 1, "die Lange Ausfahrt (andere Sportart) bleibt im Vorschlag");
  assert.ok(a.hinweise.some((h) => /Langer Lauf am So entfällt: Lauf-Stufentest am Sa ersetzt sie in der Erholungswoche/.test(h)), a.hinweise.join("|"));
  assert.equal(am(a, SA).find((e) => e.art === "test").ersetztLang.dauer > 0, true, "der Test merkt sich, was er ersetzt");
  // Rad-Test am Freitag: die Lange Ausfahrt am Samstag entfällt; der Lange Lauf am Sonntag bleibt
  const b = woche(true, { date: FR, kind: "stufentest", sport: "rad" });
  assert.equal(lang(b, SA, "rad").length, 0, "keine Lange Ausfahrt am Tag nach dem Rad-Test");
  assert.equal(lang(b, SO, "lauf").length, 1, "der Lange Lauf der anderen Sportart bleibt");
  // Rad-Test am Samstag: ersetzt wie bisher die Lange Ausfahrt am selben Tag, der Lange Lauf am Sonntag bleibt (andere Sportart)
  const c = woche(true, { date: SA, kind: "stufentest", sport: "rad" });
  assert.equal(lang(c, SA, "rad").length, 0); assert.equal(lang(c, SO, "lauf").length, 1);
  assert.ok(!c.hinweise.some((h) => /entfällt: .*Stufentest/.test(h)), "nichts Zusätzliches ersetzt");
  // Belastungswoche und andere Tests: unverändert
  const d = woche(false, { date: SA, kind: "stufentest", sport: "lauf" });
  assert.equal(lang(d, SO, "lauf").length, 1, "Belastungswoche: der Lange Lauf bleibt");
  const e = woche(true, { date: SA, kind: "css", sport: "schwimm" });
  assert.equal(lang(e, SO, "lauf").length, 1, "CSS-Test ersetzt keine Landeinheit");
  assert.match(R("js/v64.js"), /erholung-test-1\.0/, "Kennung im Code");
  assert.equal(V64.VERSIONS.erholungtest, "erholung-test-1.0");
});

test("erholung-test-1.0: im Plan (Rennen in 12 und 20 Wochen) nie zwei lange Einheiten an Land an einem Tag der Erholungswoche, nie lang nach dem Test derselben Sportart", async () => {
  const lauf = async (n) => {
    const sim = P.neuePlanSim({ D: P.athletPQ({ start: S.START, rennen: [{ name: "Rennen (Sim)", short: "Rennen", date: S.sonntagNach(n), prio: "A", klasse: "halb" }] }), start: S.START });
    return P.wochenListe(sim, S.START, n + 1);
  };
  let mitTest = 0, ersetzt = 0;
  for (const n of [12, 20]) {
    const W = await lauf(n), m = P.pruefeVerteilung(W, {});
    assert.equal(m.filter((x) => x.regel === "V10" || x.regel === "V11").length, 0, "V10/V11: " + m.filter((x) => x.regel === "V10" || x.regel === "V11").map((x) => x.text).join("; "));
    for (const w of W.filter((x) => x.erh && !x.taper && !x.fehlt)) {
      for (let i = 0; i < w.tage.length - 1; i++) {
        const t = w.tage[i], nx = w.tage[i + 1], lang = (x, sp) => x.E.filter((e) => e.lang && (!sp || e.sport === sp));
        assert.ok(t.E.filter((e) => e.lang).length <= 1, `${t.date}: höchstens eine lange Einheit`);
        for (const x of t.E.filter((e) => e.test && (e.sport === "rad" || e.sport === "lauf"))) { mitTest++; assert.equal(lang(nx, x.sport).length, 0, `${nx.date}: nicht lang nach dem ${x.sport}-Test`); }
      }
      if ((w.hinweise || []).some((h) => /entfällt: .*ersetzt sie in der Erholungswoche/.test(h))) ersetzt++;
    }
  }
  assert.ok(mitTest >= 3, `Erholungswochen mit Rad-/Lauf-Test im Plan (${mitTest})`);
  assert.ok(ersetzt >= 1, `mindestens eine Woche, in der der Test die lange Einheit ersetzt (${ersetzt})`);
  assert.match(R("tests/sim/plan-regeln.cjs"), /V10/, "Regel V10 in der Regelbibliothek");
});

test("kraft-plan-1.3 und hartlang-nie-1.0: Kennungen und Hinweise stehen im Code", () => {
  assert.match(R("js/v76.js"), /kraft-plan-1\.3/);
  assert.match(R("js/v64-ui.js"), /kraft-plan-1\.3/);
  assert.match(R("js/v66.js"), /hartlang-nie-1\.0/);
  assert.equal(require("../js/v76.js").VERSIONS.kraft, "kraft-plan-1.3");
  assert.equal(require("../js/v66.js").VERSIONS.hartlang, "hartlang-nie-1.0");
  assert.match(R("js/v76.js"), /Krafttraining in dieser Woche ausgelassen: kein Tag ohne Verdrängung der langen Einheit/);
  assert.match(R("js/wissen.js"), /kraft-plan-1\.3/, "Wissen-Kapitel Krafttraining nennt die neue Kennung");
});

test("V76.verdraengt: lange Einheit auf anderem Tag, hart und lang am selben Tag, zwei harte am selben Tag, mehr als 1 h weniger – sonst null", () => {
  const V76 = require("../js/v76.js");
  const E = (sport, art, dauer, schluessel) => ({ sport, art, dauer, schluessel: !!schluessel, titel: art });
  const woche = (...tage) => ({ tage: tage.map((einheiten, i) => ({ date: `2027-01-${String(4 + i).padStart(2, "0")}`, einheiten })) });
  const ohne = woche([], [E("lauf", "schluessel", 50, true)], [], [], [E("rad", "locker", 90)], [E("rad", "lang", 180)], [E("lauf", "lang", 90)]);
  assert.equal(V76.verdraengt(ohne, ohne), null, "dieselbe Woche: nichts verdrängt");
  const kraft = E("kraft", "kraft", 90);
  const gleich = woche([], [E("lauf", "schluessel", 50, true)], [kraft], [], [E("rad", "locker", 90)], [E("rad", "lang", 180)], [E("lauf", "lang", 90)]);
  assert.equal(V76.verdraengt(ohne, gleich), null, "Kraft an einem freien Tag: nichts verdrängt");
  const verlegt = woche([], [E("lauf", "schluessel", 50, true), E("lauf", "lang", 90)], [], [], [E("rad", "locker", 90)], [E("rad", "lang", 180)], [kraft]);
  assert.match(V76.verdraengt(ohne, verlegt), /lange Lauf-Einheit verschoben/);
  const weg = woche([], [E("lauf", "schluessel", 50, true)], [], [], [E("rad", "locker", 90)], [E("rad", "lang", 180), E("lauf", "koppel", 20)], [kraft]);
  assert.match(V76.verdraengt(ohne, weg), /lange Lauf-Einheit entfällt/);
  // hart und lang am selben Tag nur dann ein Grund, wenn die lange Einheit sonst auf ihrem Tag bleibt (zweite Sportart)
  const ohne2 = woche([], [E("lauf", "schluessel", 50, true)], [], [E("rad", "locker", 60)], [], [E("rad", "lang", 180)], []);
  const mit2 = woche([], [E("lauf", "schluessel", 50, true)], [], [E("rad", "locker", 60)], [E("rad", "schluessel", 60, true)], [E("rad", "lang", 180)], []);
  assert.equal(V76.verdraengt(ohne2, mit2), null, "hart neben lang: nur am selben Tag zählt");
  const mit3 = woche([], [E("lauf", "schluessel", 50, true)], [], [E("rad", "locker", 60)], [], [E("rad", "lang", 180), E("lauf", "schluessel", 40, true)], []);
  assert.equal(V76.verdraengt(ohne2, mit3), "hart und lang an Land am selben Tag");
  // zwei harte Einheiten an Land am selben Tag (Kraft schiebt die zweite Schlüsseleinheit dazu): ein Grund; steht das Paar schon ohne Kraft so, nicht
  const mit4 = woche([], [E("lauf", "schluessel", 50, true), E("rad", "schluessel", 60, true)], [kraft], [], [E("rad", "locker", 60)], [E("rad", "lang", 180)], [E("lauf", "lang", 90)]);
  assert.equal(V76.verdraengt(ohne, mit4), "zwei harte Einheiten an Land am selben Tag");
  const ohne4 = woche([], [E("lauf", "schluessel", 50, true), E("rad", "schluessel", 60, true)], [], [], [E("rad", "locker", 60)], [E("rad", "lang", 180)], [E("lauf", "lang", 90)]);
  assert.equal(V76.verdraengt(ohne4, mit4), null, "dasselbe Paar steht auch ohne Kraft am selben Tag: kein neuer Grund");
  // Wochenzeit: mehr als 60 min weniger
  const kurz = woche([], [E("lauf", "schluessel", 50, true)], [kraft], [], [E("rad", "locker", 20)], [E("rad", "lang", 180)], [E("lauf", "lang", 90)]);
  assert.equal(V76.verdraengt(ohne, kurz), "mehr als 1 h weniger Wochenzeit");
  const knapp1h = woche([], [E("lauf", "schluessel", 50, true)], [kraft], [], [E("rad", "locker", 30)], [E("rad", "lang", 180)], [E("lauf", "lang", 90)]);
  assert.equal(V76.verdraengt(ohne, knapp1h), null, "genau 1 h weniger ist erlaubt");
  assert.equal(V76.verdraengt(null, ohne), null);
});

test("K1/K2 (Gegenprobe): der Fehler vom 4.1.2027 ist weg – hart und lang nie am selben Tag, Kraft verdrängt keinen langen Lauf, Hinweise stehen in den Wochen", async () => {
  const Z = await S.laufen({ nur: ["K1", "K2"] });
  assert.deepEqual(Z.map((z) => z.id).sort(), ["K1", "K2"]);
  for (const z of Z) assert.equal(z.meldungen.filter((m) => m.schwere === "fehler").length, 0, `${z.id}: ${z.meldungen.slice(0, 4).map((m) => m.text).join("; ")}`);
  // dasselbe Muster mit der Seite von vorher: Kraft auf dem Sonntag, der lange Lauf auf dem Dienstag neben dem harten Lauf – hier nachgeprüft über die Wochenliste
  const sim = S.simMit([S.rennen(22, "A", "halb", "Halbdistanz")]);
  await S.kraftAuto90(sim); await S.langTage(sim);
  S.tageswerte(sim, "2027-01-04", [[2, 240, null], [3, 75, ["schwimm"]], [5, 150, ["schwimm"]], [6, 195, null], [7, 90, null]]);
  const [w] = P.wochenListe(sim, "2027-01-04", 1);
  assert.equal(P.pruefeVerteilung([w], {}).filter((m) => m.regel === "V2").length, 0, "V2 in der Woche vom 4.1.");
  const kraftDa = w.tage.some((t) => t.E.some((e) => e.sport === "kraft"));
  assert.ok(kraftDa || (w.hinweise || []).some((h) => /Krafttraining in dieser Woche ausgelassen: kein Tag ohne Verdrängung der langen Einheit/.test(h)), "Kraft steht in der Woche oder fällt mit Hinweis aus");
});

test("Streutest (hartlang-nie-1.0, kraft-plan-1.3): 100 zufällige Tageswert-Muster × 12 Wochen, mit und ohne Krafttraining – nie hart und lang am selben Tag, nie drei Läufe am Tag, harte Tage hintereinander nur mit Meldung", async () => {
  const MUSTER = 100, WOCHEN = 12, VON = "2027-01-04";
  const Z = { V2: 0, V4: 0, V1still: 0, V1: 0, locker: 0, verschoben: 0, ausgelassen: 0 }, bsp = [];
  const MELDUNG_V1 = /Harte Einheiten an zwei Tagen hintereinander|zwei harte Einheiten an einem Tag/;
  for (const mitKraft of [false, true]) {
    const sim = S.simMit([S.rennen(30, "A", "halb", "Halbdistanz")]);
    if (mitKraft) await S.kraftAuto90(sim);
    await S.langTage(sim);
    let z = 12345;                                                                    // fester Zufall: derselbe Lauf bei jedem Test
    const zufall = () => { z = (Math.imul(z, 1664525) + 1013904223) >>> 0; return z / 4294967296; };
    for (let m = 0; m < MUSTER; m++) {
      sim.D.plan_verfuegbarkeit = [];
      for (let k = 0; k < WOCHEN; k++) {
        const w = [];
        for (let wt = 1; wt <= 7; wt++) {                                             // Zeit 0–360 min je Tag; einzelne Tage nur Schwimmen oder nur Rad/Lauf
          const r = zufall(), min = Math.floor(zufall() * 25) * 15;
          w.push([wt, min, r < 0.12 ? ["schwimm"] : r < 0.22 ? ["rad", "lauf"] : null]);
        }
        S.tageswerte(sim, P.addDays(VON, 7 * k), w);
      }
      const W = P.wochenListe(sim, VON, WOCHEN);
      for (const x of P.pruefeAlles(W, {})) {
        if (x.schwere !== "fehler") continue;
        const wk = W.find((q) => q.mo === x.woche);
        if (x.regel === "V2" || x.regel === "V4") { Z[x.regel]++; if (bsp.length < 5) bsp.push(`${mitKraft ? "mit" : "ohne"} Kraft, Muster ${m}: ${x.regel} ${x.woche} ${x.text}`); }
        if (x.regel === "V1") {                                                         // Sonntag und Montag: die Seite meldet es in der Woche danach («So, Woche davor»)
          Z.V1++; if (![wk, W[W.indexOf(wk) + 1]].some((q) => q && (q.hinweise || []).some((h) => MELDUNG_V1.test(h)))) { Z.V1still++; if (bsp.length < 5) bsp.push(`${mitKraft ? "mit" : "ohne"} Kraft, Muster ${m}: V1 ohne Meldung ${x.woche} ${x.text}`); } }
      }
      for (const wk of W) for (const h of wk.hinweise || []) {
        if (/locker statt hart \(«.*hartlang-nie-1\.0\)/.test(h)) Z.locker++;
        if (/verschoben \(hart und lang an Land nie am selben Tag\)/.test(h)) Z.verschoben++;
        if (/Krafttraining in dieser Woche ausgelassen: kein Tag ohne Verdrängung der langen Einheit/.test(h)) Z.ausgelassen++;
      }
    }
  }
  // V9 (Koppellauf) ist mit zufälligen Tageswerten nicht erreichbar (wie «knapp»: nur Hinweis) und V3/A3/A4 hängen an den wild wechselnden Tageswerten – hier gelten V2, V4 und die Meldung bei V1
  assert.equal(Z.V2, 0, `hart und lang am selben Tag: ${bsp.join(" | ")}`);
  assert.equal(Z.V4, 0, `drei Läufe an einem Tag: ${bsp.join(" | ")}`);
  assert.equal(Z.V1still, 0, `harte Tage hintereinander ohne Meldung der Seite: ${bsp.join(" | ")}`);
  assert.ok(Z.locker >= 10 && Z.verschoben >= 3, `der Nachlauf kam vor (locker ${Z.locker}, verschoben ${Z.verschoben})`);
  assert.ok(Z.ausgelassen >= 10, `das Krafttraining fiel mit Hinweis aus (${Z.ausgelassen})`);
});

test("Plan-Szenarien: Werkzeug und Regelbibliothek liegen im Repository, ohne echte Werte", () => {
  for (const f of ["tests/sim/plan-regeln.cjs", "tests/sim/plan-szenarien.cjs", "tools/plan_szenarien.cjs", "tests/test_plan_qualitaet.cjs"]) {
    const t = R(f);
    const echt = new RegExp(["depla" + "zes", "giaco" + "metti", "silas" + "@", "zf" + "mn"].join("|"), "i");
    assert.ok(!echt.test(t), `${f}: keine echten Werte`);
  }
});
