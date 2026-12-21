/* V9.99.120+ plan-pruefung-2 (Prüfung 21.12.2026, Etappe 2): 2.3 lockeres Schwimmen ist kein Lückenfüller. Alles erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const V64 = require("../js/v64.js");
const V66 = require("../js/v66.js");

const IF = { z1: 0.55, z2: 0.7, renntempo: 0.78, z3: 0.85, z3o: 0.95, vo2: 1.1, pause: 0.5, css: 0.95, abc: 0.6 };
const tl = (e) => (e && Array.isArray(e.teile) ? e.teile.reduce((s, [k, m]) => s + (m / 60) * (IF[k] || 0.7) ** 2 * 100, 0) : null);
const MO = "2026-11-16";
const add = (x, n) => new Date(Date.parse(x) + n * 864e5).toISOString().slice(0, 10);
const tage = (L) => Array.from({ length: 7 }, (_, i) => ({ date: add(MO, i), einheiten: (L[i] || []).slice() }));
const verf = (min) => (x) => { const i = Math.round((Date.parse(x) - Date.parse(MO)) / 864e5); return min[i] == null ? null : { min: min[i], sport: null }; };
const e = (id, dd) => V64.einheit(id, dd ? { d: dd } : {});
const tlSumme = (T) => T.reduce((s, t) => s + t.einheiten.reduce((x, y) => x + (tl(y) || 0), 0), 0);
const schwimm = (r) => r.tage.flatMap((t) => t.einheiten.filter((x) => x.sport === "schwimm").map((x) => ({ date: t.date, dauer: x.dauer, zusatz: !!x.zusatz })));

test("2.3 Zeit als Ziel verlängert lockeres Schwimmen höchstens bis 60 min (vorher bis 90)", () => {
  const T = tage({ 1: [e("schwimm_locker", 45)], 3: [e("rad_locker", 60)], 5: [e("rad_lang", 180)] });
  const Zx = { tl, tlMax: tlSumme(T) + 200, minuten: { schwimm: 200, rad: 300, lauf: 0 } };
  const r = V66.zeitZiel(T, verf([0, 150, 0, 60, 0, 200, 0]), Zx);
  const s = schwimm(r);
  assert.ok(s.length >= 1 && s.every((x) => x.dauer <= 60), "Schwimmen ≤ 60 min: " + JSON.stringify(s));
  assert.equal(V66.ZIEL.schwimmMax, 60);
});

test("2.3 kein zusätzliches Schwimmen neben einem Schwimmtag (nie an zwei Tagen hintereinander)", () => {
  // Mo und Di haben je 120 min Platz; Mo schwimmt schon, Di hat nur Rad → Schwimmen als Zusatz am Di wäre der zweite Schwimmtag in Folge
  const T = tage({ 0: [e("schwimm_locker", 45)], 1: [e("rad_locker", 45)], 4: [e("rad_locker", 60)] });
  const Zx = { tl, tlMax: tlSumme(T) + 200, minuten: { schwimm: 400, rad: 100, lauf: 0 } };
  const r = V66.zeitZiel(T, verf([120, 150, 0, 0, 90, 0, 0]), Zx);
  const tg = schwimm(r).map((x) => x.date);
  for (const d of tg) assert.ok(!tg.includes(add(d, 1)), `Schwimmen an zwei Tagen hintereinander: ${tg}`);
  assert.ok(schwimm(r).filter((x) => x.zusatz).every((x) => ![add(x.date, -1), add(x.date, 1)].includes(add(MO, 0))), "kein Zusatz-Schwimmen neben dem Schwimmtag");
});

test("2.3 entfällt in der Woche etwas, füllt kein lockeres Schwimmen die Lücke (weder länger noch zusätzlich)", () => {
  const T = tage({ 2: [e("schwimm_locker", 45)], 4: [e("rad_locker", 60)] });
  const mit = (extra) => V66.zeitZiel(T, verf([0, 0, 150, 0, 90, 0, 0]), Object.assign({ tl, tlMax: tlSumme(T) + 200, minuten: { schwimm: 300, rad: 100, lauf: 0 } }, extra));
  const frei = mit({}), weg = mit({ entfaellt: true });
  assert.ok(schwimm(frei).some((x) => x.dauer > 45), "ohne Ausfall wird das Schwimmen länger (Prüfung der Prüfung)");
  assert.ok(schwimm(weg).every((x) => x.dauer === 45 && !x.zusatz), "mit Ausfall: Schwimmen bleibt wie geplant");
  // Rad darf weiter verlängert werden
  assert.ok(weg.tage[4].einheiten.find((x) => x.sport === "rad").dauer >= 60);
});

test("2.3 zielWoche: eine Woche mit Meldung «entfällt» (verteilung.weg) lässt das Schwimmen unverändert", () => {
  const T = tage({ 2: [e("schwimm_locker", 45)], 4: [e("rad_locker", 60)] });
  const w = { tage: T, hinweise: [], verteilung: { weg: [{ titel: "Langer Lauf", date: add(MO, 6) }] } };
  const Zx = { tl, tlMax: tlSumme(T) + 200, minuten: { schwimm: 300, rad: 100, lauf: 0 } };
  const out = V66.zielWoche(w, verf([0, 0, 150, 0, 90, 0, 0]), Zx);
  assert.ok(out.tage.flatMap((t) => t.einheiten).filter((x) => x.sport === "schwimm").every((x) => x.dauer === 45));
});

/* ---------------- 2.1 Änderungen von Hand würfeln die Woche nicht um ---------------- */
const { simulator, addDays } = require("./sim/lauf.cjs");
const V75 = require("../js/v75.js");
const V76 = require("../js/v76.js");

const START = "2026-11-30", W3 = "2026-12-14";
const TG = Array.from({ length: 7 }, (_, i) => addDays(W3, i));
const planTag = (sim, d) => sim.plan(d).plan;
const woText = (sim) => TG.map((d) => planTag(sim, d).map((x) => `${x.id}/${x.dauer}`).sort().join("+"));
const vfE = (sim, d, min) => sim.win.V66.vfEintrag({ date: d }, { min, sport: null }, "2026-12-14T06:00:00.000Z");
async function aufbau() {
  const sim = simulator({ start: START }); await sim.tage(START, 14); sim.S.tag(W3, "07:00");
  const U = sim.win.V66UI;
  assert.equal(await U.planen(W3, { vf: [vfE(sim, TG[5], 0), vfE(sim, TG[6], 330)] }), null); sim.S.neu();
  assert.equal(await U.aendern(W3, { art: "hinzufuegen", date: TG[6], einheit: { vorlage: "rad_lang", dauer: 150 } }), null); sim.S.neu();
  assert.equal(await U.aendern(W3, { art: "hinzufuegen", date: TG[6], einheit: { vorlage: "lauf_lang", dauer: 75 } }), null); sim.S.neu();
  return { sim, U };
}

test("2.1 Löschen: am Löschtag steht danach nichts Neues, alle anderen Tage bleiben genau, wie sie waren", async () => {
  const { sim, U } = await aufbau();
  const vor = woText(sim);
  const i = TG.findIndex((d) => planTag(sim, d).some((x) => x.id === "rad_locker" && x.dauer === 105));
  assert.ok(i >= 0, "Ausgangslage: eine Grundlage 105 min: " + vor.join(" | "));
  const x = planTag(sim, TG[i]).find((y) => y.id === "rad_locker" && y.dauer === 105);
  assert.equal(await U.aendern(W3, { art: "entfernen", date: TG[i], uid: x.uid }), null); sim.S.neu();
  const nach = woText(sim);
  nach.forEach((t, k) => { if (k !== i) assert.equal(t, vor[k], `Tag ${TG[k]} bleibt: ${vor[k]} → ${t}`); });
  assert.equal(nach[i], vor[i].split("+").filter((z) => z !== `rad_locker/105`).join("+"), "am Löschtag nur das Gelöschte weniger, nichts Neues: " + nach[i]);
});

test("2.1 Dauer ändern: nur der berührte Tag ändert sich", async () => {
  const { sim, U } = await aufbau();
  const vor = woText(sim);
  const i = TG.findIndex((d) => planTag(sim, d).some((x) => x.id === "rad_locker"));
  const x = planTag(sim, TG[i]).find((y) => y.id === "rad_locker");
  const neu = Math.max(30, x.dauer - 30);
  assert.equal(await U.aendern(W3, { art: "dauer", date: TG[i], uid: x.uid, dauer: neu }), null); sim.S.neu();
  const nach = woText(sim);
  nach.forEach((t, k) => { if (k !== i) assert.equal(t, vor[k], `Tag ${TG[k]} bleibt`); });
  assert.ok(planTag(sim, TG[i]).some((y) => y.id === "rad_locker" && y.dauer === neu), "die neue Dauer steht");
});

test("2.1 Verschieben: nur Herkunfts- und Zieltag ändern sich", async () => {
  const { sim, U } = await aufbau();
  const vor = woText(sim);
  const von = TG.findIndex((d, k) => k < 4 && planTag(sim, d).some((x) => x.id === "lauf_locker" || x.id === "schwimm_locker"));
  if (von < 0) return;                                                                                // Szenario ohne passende Einheit: nichts zu prüfen
  const x = planTag(sim, TG[von]).find((y) => y.id === "lauf_locker" || y.id === "schwimm_locker");
  const nach = TG.findIndex((d, k) => k !== von && k < 6 && !planTag(sim, d).some((y) => y.sport === x.sport) && k > 0);
  if (nach < 0) return;
  const f = await U.aendern(W3, { art: "verschieben", date: TG[von], uid: x.uid, nach: TG[nach] }); sim.S.neu();
  if (f) return;                                                                                       // die Seite lehnt ab (Regel): auch gut
  const ende = woText(sim);
  ende.forEach((t, k) => { if (k !== von && k !== nach) assert.equal(t, vor[k], `Tag ${TG[k]} bleibt: ${vor[k]} → ${t}`); });
});

test("2.1 «Einheit» (Uhrzeit, Metrik): die Woche bleibt ganz, wie sie war", async () => {
  const { sim, U } = await aufbau();
  const vor = woText(sim);
  const i = TG.findIndex((d) => planTag(sim, d).some((x) => x.sport === "rad"));
  const x = planTag(sim, TG[i]).find((y) => y.sport === "rad");
  assert.equal(await U.aendern(W3, { art: "einheit", date: TG[i], uid: x.uid, felder: { uhrzeit: "06:30" } }), null); sim.S.neu();
  assert.deepEqual(woText(sim), vor);
});

test("2.1 keinNeu: V66.verteilen setzt an einem Tag mit Löschung keine fremde Einheit ein, auch wenn dort Platz ist", () => {
  const MO = "2026-11-16", MIN = [0, 100, 180, 0, 0, 0, 0];
  const T = (L) => Array.from({ length: 7 }, (_, i) => ({ date: addDays(MO, i), wt: "", ruhetag: false, fest: false, einheiten: (L[i] || []).slice() }));
  const verf = (d) => ({ min: MIN[Math.round((Date.parse(d) - Date.parse(MO)) / 864e5)], sport: null });
  const mk = (id, d) => V64.einheit(id, { d });
  // Di hat 100 min Zeit für Rad 90 + Schwimmen 40: das Schwimmen geht auf Mi (180 min frei) – ausser an diesem Tag wurde etwas gelöscht
  const L = { 1: [mk("rad_locker", 90), mk("schwimm_locker", 40)] };
  const ids = (r) => r.tage.map((t) => t.einheiten.map((e) => e.id).join("+"));
  assert.deepEqual(ids(V66.verteilen(T(L), verf, {})), ["", "rad_locker", "schwimm_locker", "", "", "", ""], "Prüfung der Prüfung: ohne Regel geht es auf Mi");
  const r = V66.verteilen(T(L), verf, { keinNeu: new Set([addDays(MO, 2)]) });
  assert.deepEqual(ids(r), ["", "rad_locker", "", "", "", "", ""], "mit Löschung am Mi bleibt Mi leer");
  assert.ok(r.protokoll.weg.some((x) => x.id === "schwimm_locker"), "die Einheit steht als «fehlt», nicht still woanders");
  // die Heimat-Einheit darf zurück: dieselbe Einheit mit Heimat Mi liegt am Mi
  const heim = V66.verteilen(T({ 2: [mk("schwimm_locker", 40)] }), verf, { keinNeu: new Set([addDays(MO, 2)]) });
  assert.deepEqual(ids(heim), ["", "", "schwimm_locker", "", "", "", ""]);
});

test("2.1 gesperrter Tag: das automatische Krafttraining wählt ihn nie (V76.einplanen, opt.gesperrt)", () => {
  const MO = "2026-11-23";
  const kraft = V75.eintrag("pe-kraft", { aktiv: true, modus: "auto", tage: [1, 2, 3, 4, 5, 6, 7], wt: null, uhrzeit: "18:00", dauer: 90, notiz: null });
  const E = V75.einstellungen([kraft], [], {});
  const w0 = V64.woche({ woche: MO, stunden: 9, phase: "Grundlage" });
  const frei = V76.einplanen(w0, E, {});
  const tagFrei = frei.tage.find((t) => t.einheiten.some((e) => e.kraft_plan)).date;
  const gesperrt = V76.einplanen(w0, E, { gesperrt: [tagFrei] });
  const tagGesperrt = (gesperrt.tage.find((t) => t.einheiten.some((e) => e.kraft_plan)) || {}).date;
  assert.ok(tagGesperrt && tagGesperrt !== tagFrei, `der gesperrte Tag (${tagFrei}) wird nicht gewählt, sondern ${tagGesperrt}`);
  const alle = V76.einplanen(w0, E, { gesperrt: w0.tage.map((t) => t.date) });
  assert.ok(!alle.tage.some((t) => t.einheiten.some((e) => e.kraft_plan)), "sind alle Tage gesperrt, fällt sie aus (mit Hinweis)");
  assert.ok(alle.hinweise.some((h) => /Krafttraining/.test(h)), "mit Meldung, nicht still");
});

/* ---------------- 2.2 Gestrichenes sichtbar (V66.gestrichen, gestrichen-sicht-1.0) ---------------- */
const wegE = (id, titel, d, dauer, extra) => Object.assign({ titel, id, dauer, date: d, grund: "keine Zeit" }, extra || {});

test("2.2 zeigt nur Schlüssel-, lange, Test- und Krafteinheiten – nie Lockeres oder Aktivierung, nie Ortsfestes", () => {
  const w = { verteilung: { weg: [wegE("rad_lang", "Lange Ausfahrt", "2026-12-19", 150), wegE("rad_locker", "Rad locker", "2026-12-16", 45), wegE("rad_vo2", "VO2max", "2026-12-15", 60),
    wegE("aktivierung", "Aktivierung", "2026-12-18", 20), wegE("schwimm_kurs", "Schwimmkurs", "2026-12-15", 60, { ortsfest: true })] } };
  const g = V66.gestrichen(w, null, null);
  assert.deepEqual(g.liste.map((x) => x.titel), ["VO2max", "Lange Ausfahrt"], "nach Tag geordnet, nur Wichtiges");
  assert.equal(g.alt, false);
  assert.match(V66.gestrichenText(g, (d) => d.slice(8)), /^Entfällt: VO2max \(15\), Lange Ausfahrt \(19\)$/);
});

test("2.2 Krafttraining: «weg» ohne gewollten Grund steht da, Rennwoche, Taper, «abgelöst» und «ausgelassen» nicht", () => {
  const k = (status, grund) => V66.gestrichen({ verteilung: { weg: [] } }, null, { status, grund }).liste.map((x) => x.titel);
  assert.deepEqual(k("weg", "kein möglicher Tag"), ["Krafttraining"]);
  assert.deepEqual(k("weg", "Verdrängung der langen Einheit"), ["Krafttraining"]);
  for (const g of ["Rennwoche", "Taper", "abgelöst durch Kraft vom 15.12."]) assert.deepEqual(k("weg", g), [], g);
  assert.deepEqual(k("aus", "ausgelassen"), [], "was du in den Planeinstellungen ausgelassen hast, ist deine Wahl");
  assert.deepEqual(k("geplant", null), []);
});

test("2.2 gespeicherte Woche: Quelle ist E.verteilung.fehlt; alt = Regelstand fehlt oder älter UND es fehlt etwas UND die Woche ist gespeichert (nie bei Vorschlag)", () => {
  const fehlt = { min: 150, einheiten: [{ titel: "Lange Ausfahrt", vorlage: "rad_lang", dauer: 150, date: "2026-12-19", grund: "keine Zeit" }] };
  const E = (v) => ({ ganz: true, verteilung: Object.assign({ v: "x", fehlt }, v) });
  assert.equal(V66.gestrichen({}, E({}), null).alt, true, "ohne Regelstand = alt");
  assert.equal(V66.gestrichen({}, E({ regeln: "plan-regeln-0.0.1" }), null).alt, true, "älterer Stand");
  assert.equal(V66.gestrichen({}, E({ regeln: V66.VERSIONS.regeln }), null).alt, false, "heutiger Stand");
  assert.equal(V66.gestrichen({}, { ganz: true, verteilung: { v: "x" } }, null).alt, false, "alte Regel, aber nichts fehlt: kein Angebot");
  assert.equal(V66.gestrichen({ verteilung: { weg: fehlt.einheiten.map((x) => ({ id: x.vorlage, titel: x.titel, dauer: x.dauer, date: x.date })) } }, null, null).alt, false, "Vorschlag: rechnet immer nach heutigen Regeln");
  assert.equal(V66.gestrichen({}, E({}), null).liste[0].grund, "keine Zeit", "der Grund bleibt erhalten");
});

test("2.2 beim Umplanen werden Regelstand und Grund je fehlender Einheit mitgespeichert", async () => {
  const sim = simulator({ start: START }); await sim.tage(START, 14); sim.S.tag(W3, "07:00");
  const vf = TG.map((d, i) => sim.win.V66.vfEintrag({ date: d }, { min: i < 5 ? 25 : 0, sport: null }, "2026-12-14T06:00:00.000Z"));
  assert.equal(await sim.win.V66UI.planen(W3, { vf }), null); sim.S.neu();
  const E = sim.win.V64UI.planEintrag(W3);
  assert.equal(E.verteilung.regeln, V66.VERSIONS.regeln);
  assert.ok(E.verteilung.fehlt && E.verteilung.fehlt.einheiten.length > 0, "es fehlt etwas");
  assert.ok(E.verteilung.fehlt.einheiten.every((x) => typeof x.grund === "string" && x.grund.length > 0), "jede fehlende Einheit hat einen Grund");
  const K = sim.win.V64UI.kontextFuer(W3);
  const g = V66.gestrichen(K.w, E, K.w0roh && K.w0roh.kraft);
  assert.ok(g.liste.length > 0 && g.alt === false, "Zeile hat Inhalt, Regelstand ist heutig");
  const z = sim.win.V66UI.gestrichenZeile(W3, K);
  assert.match(z, /data-kwgestr="2026-12-14"/); assert.match(z, /Entfällt:/);
  assert.doesNotMatch(z, /locker|Locker|Aktivierung/, "nichts Lockeres in der Zeile");
});

test("2.2 ohne Engpass: keine Zeile", async () => {
  const sim = simulator({ start: START }); await sim.tage(START, 14); sim.S.tag(W3, "07:00");
  const K = sim.win.V64UI.kontextFuer(W3);
  assert.equal(sim.win.V66UI.gestrichenZeile(W3, K), "");
});

test("2.1 Streutest: 600 Zufallswochen – am Löschtag steht nie etwas Fremdes, nie mehr als 2 Einheiten am Tag, gleiche Eingaben = gleiche Woche", () => {
  const MO = "2026-11-16";
  let z = 20261221; const rnd = () => { z |= 0; z = (z + 0x6D2B79F5) | 0; let t = Math.imul(z ^ (z >>> 15), 1 | z); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const IDS = ["rad_locker", "lauf_locker", "schwimm_locker", "rad_lang", "rad_vo2", "lauf_vo2", "rad_fatmax", "lauf_tempo", "schwimm_css"];
  let geprueft = 0, mitFremdem = 0;
  for (let n = 0; n < 600; n++) {
    const MIN = Array.from({ length: 7 }, () => [0, 0, 30, 45, 60, 90, 120, 180, 240][Math.floor(rnd() * 9)]);
    const loesch = Math.floor(rnd() * 7), heim = new Map(), L = {};
    const k = 3 + Math.floor(rnd() * 5), mische = IDS.slice().sort(() => rnd() - 0.5);          // jede Vorlage höchstens einmal je Woche: so ist der Heimtag eindeutig
    for (let j = 0; j < k; j++) {
      const id = mische[j], tag = Math.floor(rnd() * 7);
      if (tag === loesch && rnd() < 0.5) continue;                                 // die Hälfte der Einheiten des Löschtags ist «gelöscht» (steht nicht mehr da)
      let e; try { e = V64.einheit(id, { d: 60 }); } catch (err) { continue; }
      if (!e) continue;
      (L[tag] = L[tag] || []).push(e); heim.set(e, tag);
    }
    const T = () => Array.from({ length: 7 }, (_, i) => ({ date: addDays(MO, i), wt: "", ruhetag: false, fest: false, einheiten: (L[i] || []).slice() }));
    const verf = (d) => ({ min: MIN[Math.round((Date.parse(d) - Date.parse(MO)) / 864e5)], sport: null });
    const opt = { keinNeu: new Set([addDays(MO, loesch)]) };
    const r = V66.verteilen(T(), verf, opt), r2 = V66.verteilen(T(), verf, opt);
    assert.deepEqual(r.tage.map((t) => t.einheiten.map((e) => e.id + ":" + e.dauer)), r2.tage.map((t) => t.einheiten.map((e) => e.id + ":" + e.dauer)), "gleiche Eingaben, gleiche Woche (n=" + n + ")");
    r.tage.forEach((t, i) => {
      assert.ok(t.einheiten.length <= 2, `Tag ${i}: höchstens 2 Einheiten (n=${n}): ${t.einheiten.map((e) => e.id).join("+")}`);
      if (i !== loesch) return;
      for (const e of t.einheiten) { geprueft++; const h = [...heim].find(([x]) => x.id === e.id); if (!h || h[1] !== loesch) mitFremdem++; }   // gekürzte Fassungen tragen einen anderen Titel: über die Vorlage zuordnen
    });
  }
  assert.equal(mitFremdem, 0, "am Löschtag nie eine Einheit mit anderem Heimtag");
  assert.ok(geprueft > 50, "der Streutest hat den Löschtag wirklich belegt gesehen: " + geprueft);
});
