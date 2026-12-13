/* Plan-Qualität (V9.99.55, Chat 8 vom 13.12.2026): macht der Plan trainingstechnisch Sinn? Die Szenarien (tests/sim/plan-szenarien.cjs: Aufbau 4 bis 104 Wochen, B- und C-Rennen, Verteilung,
   Krank, Verletzung, Pause, Urlaub, Trainingslager, verpasste Einheit, weniger Zeit, Check-in, zwei Sportarten, Stabilität, Grenzfälle) laufen mit erfundenem Athleten durch und werden gegen die
   Regeln aus tests/sim/plan-regeln.cjs geprüft (Aufbau A, Verteilung V, Tests T, Taper Q, Ereignisse E, Stabilität S). Dazu vier gezielte Tests für die behobenen Fehler:
   koppel-vor-ausfahrt-1.0 (js/v66.js), krank-rueckkehr-2.0 (js/v64.js), taper-von-ist-1.0 (js/v75.js), erholung-kapazitaet-1.0 (js/v64-ui.js). Alles erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const V75 = require("../js/v75.js");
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

test("koppel-vor-ausfahrt-1.0: der Koppellauf fällt nicht weg, die Ausfahrt wird kürzer (Rennen in 12 Wochen, Halbdistanz)", async () => {
  const sim = P.neuePlanSim({ D: P.athletPQ({ start: S.START, rennen: [{ name: "Halb (Sim)", short: "Halb", date: S.sonntagNach(12), prio: "A", klasse: "halb" }] }), start: S.START });
  const W = P.wochenListe(sim, S.START, 13), spez = W.filter((w) => w.phase === "Wettkampfspezifisch" && !w.erh && !w.fehlt);
  assert.ok(spez.length >= 5, "Belastungswochen in der spezifischen Phase");
  // ab dem Modellwechsel (Renntempo in der langen Ausfahrt) gehört der Koppellauf in jede Belastungswoche
  const renn = spez.filter((w) => P.einheiten(w).some((e) => e.art === "lang" && e.sport === "rad" && /Renntempo/.test(e.titel)));
  assert.ok(renn.length >= 3, `Wochen mit Renntempo-Ausfahrt: ${renn.length}`);
  for (const w of renn) assert.ok(P.einheiten(w).some((e) => e.art === "koppel"), `${w.mo}: Koppellauf nach der Ausfahrt mit Renntempo`);
  for (const w of spez) assert.ok(!w.hinweise.some((h) => /Koppellauf.*entfällt: keine Zeit nach der Ausfahrt/.test(h)), `${w.mo}: kein Wegfall wegen «keine Zeit nach der Ausfahrt»`);
  const gekuerzt = renn.flatMap((w) => w.hinweise.filter((h) => /Renntempo.* statt /.test(h)));
  assert.ok(gekuerzt.length > 0, "die Ausfahrt wird gekürzt und das steht in den Hinweisen der Woche");
  for (const w of renn) for (const e of P.einheiten(w).filter((x) => x.art === "lang" && x.sport === "rad")) assert.ok(e.dauer >= 0.75 * 285 - 5 && e.dauer <= 300, `${w.mo}: Ausfahrt ${e.dauer} min nie unter drei Viertel`);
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

test("Plan-Szenarien: Werkzeug und Regelbibliothek liegen im Repository, ohne echte Werte", () => {
  for (const f of ["tests/sim/plan-regeln.cjs", "tests/sim/plan-szenarien.cjs", "tools/plan_szenarien.cjs", "tests/test_plan_qualitaet.cjs"]) {
    const t = R(f);
    const echt = new RegExp(["depla" + "zes", "giaco" + "metti", "silas" + "@", "zf" + "mn"].join("|"), "i");
    assert.ok(!echt.test(t), `${f}: keine echten Werte`);
  }
});
