/* V9.99.118 grundlage-rotation-1.0 (Silas 21.12.2026: «bei der Webseite gibt es fast einfach nur Grundlagen locker … Fettmax-Pyramiden, Fettmax-Blöcke, Z1 lockere Läufe»):
   die beiden lockeren Einheiten unter der Woche (Rad Mittwoch, Lauf Freitag) wechseln in einer Fünfwochen-Reihe die Form (FatMax gleichmässig, FatMax-Intervalle, Z1, breites Z2);
   höchstens eine strukturierte Form je Woche; nie in Erholungs-, Taper-, Lager- und Rückkehrwochen und nie nach einer Laufpause; die Pyramide wählt die Seite nicht von selbst;
   der Planer macht aus einer Form, die nicht mehr in den Tag passt, die einfache lockere Einheit (sie entfällt nicht). Alles erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { addDays } = require("./sim/lauf.cjs");
const V64 = require("../js/v64.js");
const V66 = require("../js/v66.js");

const MO = "2026-11-16";
const FORMEN = /^(rad_fatmax_int|rad_fatmax_pyr|rad_z1|lauf_fatmax|lauf_fatmax_int|lauf_z1)$/;
const woche = (o) => V64.woche(Object.assign({ woche: MO, phase: "Aufbau", stunden: 13, modell: "polarisiert", abwechslung: true }, o));
const MODELLE = Object.keys(V64.MODELLE).filter((k) => !V64.MODELLE[k].teile);
const WOCHEN = Array.from({ length: 25 }, (_, k) => addDays("2026-12-21", 7 * k));
const tagE = (w, wt) => w.tage.find((t) => t.wt === wt).einheiten;
const mi = (w) => tagE(w, "Mi").find((e) => e.sport === "rad"), fr = (w) => tagE(w, "Fr").find((e) => e.sport === "lauf");

test("Version, Reihe und Grenzen", () => {
  assert.equal(V64.VERSIONS.grundlage, "grundlage-rotation-1.0");
  assert.equal(V64.GRUND_REIHE.length, 5, "fünf Wochen, weil die Erholungswoche alle vier kommt");
  for (const z of V64.GRUND_REIHE) assert.ok(!(z.rad === "int" && z.lauf === "int"), "höchstens eine strukturierte Form je Reihenzeile");
  assert.ok(!JSON.stringify(V64.GRUND_REIHE).includes("pyr"), "die Pyramide steht nicht in der Reihe");
  const aus = { aktiv: false };
  assert.equal(V64.grundFuer("rad", MO, 90, aus), null, "nicht aktiv: wie bisher");
  assert.equal(V64.grundFuer("rad", MO, 90, null), null);
  assert.equal(V64.grundFuer("schwimm", MO, 45, { aktiv: true }), null, "nur Rad und Lauf");
  // Grenzen: jede Form nur in ihrem Dauerbereich
  const alle = (sp, d) => new Set(WOCHEN.map((x) => (V64.grundFuer(sp, x, d, { aktiv: true }) || { id: "-" }).id));
  assert.ok(alle("rad", 90).has("rad_fatmax_int") && alle("rad", 90).has("rad_z1"));
  assert.ok(![...alle("rad", 50)].some((id) => id === "rad_fatmax_int"), "FatMax-Intervalle ab 60 min");
  assert.ok(![...alle("rad", 130)].some((id) => id === "rad_z1"), "Z1 höchstens 120 min");
  assert.ok(alle("lauf", 75).has("lauf_fatmax_int") && alle("lauf", 45).has("lauf_fatmax") && !alle("lauf", 45).has("lauf_fatmax_int"), "Lauf-Intervalle ab 60 min, sonst gleichmässig");
  assert.ok(alle("lauf", 45).has("lauf_z1") && !alle("lauf", 75).has("lauf_z1"), "Z1 beim Laufen höchstens 60 min");
});

test("ohne Abwechslung (Aufruf ohne das Merkmal) bleibt alles wie bisher: Mittwoch Rad Grundlage mit FatMax, Freitag Lauf locker", () => {
  for (const modell of MODELLE) for (const x of WOCHEN.slice(0, 10)) {
    const w = woche({ woche: x, modell, abwechslung: false });
    for (const t of w.tage) for (const e of t.einheiten) assert.ok(!FORMEN.test(e.id), `${modell} ${x}: ${e.id}`);
  }
});

test("Wochenplan über 25 Wochen, alle Modelle, Phasen und Stunden: Formen nur am Mittwoch (Rad) und Freitag (Lauf), höchstens eine strukturierte je Woche, alles locker, nie in Erholung, Taper, Lager", () => {
  const gesehen = new Set();
  for (const modell of MODELLE) for (const phase of ["Grundlage", "Aufbau", "Wettkampfspezifisch", "Taper"]) for (const stunden of [8, 11, 14]) {
    WOCHEN.forEach((x, k) => {
      const erholung = k % 4 === 3, lager = k === 7 ? 1.5 : null;
      const w = woche({ woche: x, modell, phase, stunden, erholung, lager });
      const sonder = erholung || phase === "Taper" || !!lager;
      let strukt = 0;
      for (const t of w.tage) for (const e of t.einheiten) {
        if (!FORMEN.test(e.id)) continue;
        gesehen.add(e.id);
        assert.ok(!sonder, `Form in Sonderwoche: ${modell} ${phase} ${x} ${e.id}`);
        assert.equal(t.wt, e.sport === "rad" ? "Mi" : "Fr", `${e.id} am ${t.wt}`);
        assert.equal(e.art, "locker"); assert.equal(e.schluessel, false);
        assert.equal(e.minuten.mittel, 0); assert.equal(e.minuten.hart, 0, `${e.id}: nichts Hartes`);
        assert.ok(e.dauer >= V64.GRUND_GRENZE[e.id][0] && e.dauer <= V64.GRUND_GRENZE[e.id][1], `${e.id} ${e.dauer} min`);
        if (/_int$/.test(e.id)) strukt++;
      }
      assert.ok(strukt <= 1, `${modell} ${phase} ${x}: ${strukt} strukturierte Formen`);
      // lange Ausfahrt und langer Lauf bleiben breites Z2 (nie eine Form)
      for (const e of tagE(w, "Sa").concat(tagE(w, "So"))) if (/lang/.test(e.id)) assert.ok(!e.fatmax && !e.z1, `${e.id}`);
    });
  }
  for (const id of ["rad_fatmax_int", "rad_z1", "lauf_fatmax", "lauf_fatmax_int", "lauf_z1"]) assert.ok(gesehen.has(id), `die Reihe setzt ${id}`);
  assert.ok(!gesehen.has("rad_fatmax_pyr"), "die Pyramide wählt die Seite nicht von selbst");
});

test("nach einer Laufpause (kein Lauf in den 30 Tagen) bleibt der Freitags-Lauf die einfache lockere Einheit; in einer Rückkehrwoche nach Krankheit gibt es keine Form", () => {
  const lauf = (date, km) => ({ sport: "lauf", date, km, start: "08:00", mv: km * 330 });
  let n = 0;
  for (const x of WOCHEN.slice(0, 12)) {
    const frei = fr(woche({ woche: x, stunden: 11 })), mitPause = fr(woche({ woche: x, stunden: 11, laeufe: V64.laeufe([lauf(addDays(x, -60), 12)]), heute: addDays(x, -2) }));
    if (frei && frei.id !== "lauf_locker") { n++; assert.equal(mitPause.id, "lauf_locker", `${x}: Laufpause`); }
    const krank = woche({ woche: x, stunden: 11, krank: { aktuell: false, erholung: true, grund: "krank" } });
    for (const t of krank.tage) for (const e of t.einheiten) assert.ok(!FORMEN.test(e.id), `Rückkehrwoche ${x}: ${e.id}`);
  }
  assert.ok(n > 0, "mindestens eine Woche mit einer Form beim Lauf geprüft");
});

/* ---------------- Planer und Änderungen ---------------- */
const d = (i) => addDays(MO, i);
const e = (id, dd) => V64.einheit(id, dd ? { d: dd } : {});
const verfAus = (min) => (x) => { const i = Math.round((Date.parse(x) - Date.parse(MO)) / 864e5); return min[i] == null ? null : { min: min[i], sport: null, quelle: "wochentag", id: "vf-" + x }; };
const plan = (R, verf) => V66.aendern(null, { art: "umplanen" }, { heute: MO, montag: MO, roh: (x) => R[x] || [], verf, o: {}, tl: () => null, ziel: null, jetzt: "2026-11-16T07:00:00Z" }).eintrag;
const tag = (E, i) => (E.tage[d(i)] ? E.tage[d(i)].einheiten.map((s) => `${s.vorlage}/${s.dauer}`) : []);

test("Planer: passt eine Form nur gekürzt unter ihre Mindestdauer in den Tag, wird sie die einfache lockere Einheit – sie entfällt nicht", () => {
  for (const [form, basis, tagZeit, erwartet] of [["rad_fatmax_int", "rad_locker", 45, 45], ["lauf_fatmax_int", "lauf_locker", 40, 40], ["lauf_fatmax", "lauf_locker", 25, 25]]) {
    const R = { [d(2)]: [e(form, 90)] };
    const E = plan(R, verfAus([0, 0, tagZeit, 0, 0, 0, 0]));
    assert.deepEqual(tag(E, 2), [`${basis}/${erwartet}`], `${form} bei ${tagZeit} min: ${tag(E, 2)}`);
    assert.ok(!E.verteilung.fehlt, `${form}: nichts fehlt`);
  }
  // passt sie ganz oder zu 60 min, bleibt die Form
  const E = plan({ [d(2)]: [e("rad_fatmax_int", 90)] }, verfAus([0, 0, 75, 0, 0, 0, 0]));
  assert.deepEqual(tag(E, 2), ["rad_fatmax_int/75"], "75 min: Form bleibt, kürzer");
});

test("Änderung der Dauer unter die Mindestdauer der Form: die Einheit wird die einfache lockere – kein Fehler «Dauer 1h–5h»", () => {
  const w = woche({ woche: MO }), heute = "2026-11-16";
  const ctx = { heute, montag: MO, jetzt: "2026-11-16T20:00:00Z", vorschlag: (x) => (w.tage.find((t) => t.date === x) || { einheiten: [] }).einheiten, neuId: (() => { let i = 0; return () => "e-test-" + i++; })() };
  const E = V66.aendern(null, { art: "hinzufuegen", date: d(4), einheit: { vorlage: "rad_fatmax_int", dauer: 90 } }, ctx).eintrag;
  const uid = E.tage[d(4)].einheiten.find((s) => s.vorlage === "rad_fatmax_int").uid;
  const r = V66.aendern(E, { art: "dauer", date: d(4), uid, dauer: 50 }, ctx);
  assert.ok(!r.fehler, r.fehler);
  const x = r.eintrag.tage[d(4)].einheiten.find((s) => s.uid === uid);
  assert.deepEqual([x.vorlage, x.dauer], ["rad_locker", 50]);
  // unter die Mindestdauer der einfachen Einheit bleibt es ein Fehler
  assert.match(V66.aendern(E, { art: "dauer", date: d(4), uid, dauer: 15 }, ctx).fehler || "", /Dauer/);
  // und eine Form im erlaubten Bereich bleibt, wie sie ist
  const ok = V66.aendern(E, { art: "dauer", date: d(4), uid, dauer: 75 }, ctx);
  assert.equal(ok.eintrag.tage[d(4)].einheiten.find((s) => s.uid === uid).vorlage, "rad_fatmax_int");
});

test("Coach und Verlängern kennen die Formen: Z1 bei müder Tagesform und «Tag mit viel Zeit → längere Einheit» (Tabellen)", () => {
  const fs = require("node:fs"), path = require("node:path"), R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
  for (const id of ["rad_fatmax", "rad_fatmax_int", "rad_fatmax_pyr", "lauf_fatmax", "lauf_fatmax_int"]) assert.match(R("js/v83.js"), new RegExp(`${id}: \\{ sport`), `GANG: ${id}`);
  const z1 = V64.einheit("rad_fatmax_int", { d: 90, z1: true });
  assert.equal(z1.titel, "Grundlage (Z1)"); assert.equal(z1.z1, true);
  const z1l = V64.einheit("lauf_fatmax_int", { d: 60, z1: true });
  assert.equal(z1l.titel, "Lauf locker (Z1)");
  assert.match(R("js/v66.js"), /LAENGER = new Set\(\["rad_locker", "rad_lang", "schwimm_locker", "schwimm_armkraft", "schwimm_armpower", "schwimm_ausdauer", "rad_fatmax_int", "rad_z1"\]\)/);
});
