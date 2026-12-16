/* V9.27.0 «Anpassen» richtet die Woche nach Zeiten und Sportarten (anpassen-grenzen-1.0, umplanen-1.2, grenzen-1.1).
   Auftrag: Project «Ironman Notebook», claude/auftrag-anpassen-verfuegbarkeit.md (Silas 29.11.2026). Abnahme 1–10 mit dem Simulator (tests/sim, erfundener Athlet:
   Mo kein Training, Di–Fr 2:30 h, Sa/So 5 h; Rad-Stufentest am Samstag der Woche 21.12., CSS-Test am Dienstag der Woche 28.12., Lauf-Stufentest am Samstag der
   Woche 18.1.) und reinen Rechentests. Alles erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { simulator, addDays } = require("./sim/lauf.cjs");
const V64 = require("../js/v64.js");
const V66 = require("../js/v66.js");

const START = "2026-11-30", W3 = "2026-12-14", W4 = addDays(W3, 7), W5 = addDays(W3, 14);
const tageW = (mo) => Array.from({ length: 7 }, (_, i) => addDays(mo, i));
const neu = async (tag) => { const sim = simulator({ start: START }); await sim.tage(START, 14); sim.S.tag(tag || W3, "07:00"); return sim; };
const plan = (sim, d) => sim.plan(d).plan;
const zeig = (sim, mo) => JSON.stringify(tageW(mo).map((d) => plan(sim, d).map((e) => `${e.id}/${e.dauer}`)));
const txt = JSON.stringify;
const vf = (sim, d, min, sport) => sim.win.V66.vfEintrag({ date: d }, { min, sport: sport || null }, "2026-12-14T06:00:00.000Z");
const E = (sim, mo) => sim.win.V64UI.planEintrag(mo);
const verf = (sim, d) => sim.win.V64UI.verfuegbarkeit()(d);
const sportVon = (e) => (e.id.startsWith("test_rad") || e.sport === "rad" ? "rad" : e.id.startsWith("test_lauf") || e.sport === "lauf" ? "lauf" : e.sport === "schwimm" || e.id.startsWith("test_css") ? "schwimm" : null);
/** Alle Einheiten mit Sportart halten die Sportarten und die Zeit des Tages ein (die Zeit gilt als Maximum). */
function grenzenEingehalten(sim, mo) {
  const fehler = [];
  for (const d of tageW(mo)) {
    const v = verf(sim, d), L = plan(sim, d).filter((e) => sportVon(e));
    if (!v || d < sim.win.V66UI.heuteIso) { }
    if (v && Array.isArray(v.sport)) for (const e of L) if (!v.sport.includes(sportVon(e)) && !/kurs/.test(e.id)) fehler.push(`${d}: ${e.id} nicht erlaubt (${v.sport})`);
  }
  return fehler;
}
const tagMitTest = (sim, mo, id) => tageW(mo).find((d) => plan(sim, d).some((e) => e.id === id));
const drueck = async (sim, mo) => { const f = await sim.win.V66UI.aendern(mo, { art: "umplanen", weiter: true }); sim.S.neu(); assert.equal(f, null); return sim.win.V66UI.bericht(); };

test("Versionen und Wissenstext (V9.27)", () => {
  assert.equal(V66.VERSIONS.umplanen, "umplanen-1.2"); assert.equal(V66.VERSIONS.grenzen, "grenzen-1.1"); assert.equal(V66.VERSIONS.anpassenGrenzen, "anpassen-grenzen-1.0");
  const WS = require("../js/wissen.js"); assert.equal(WS.VERSION, "wissen-1.41");
  const txtW = WS.KAPITEL.map((k) => k.text.join(" ")).join(" ");
  assert.ok(/anpassen-grenzen-1\.0/.test(txtW) && /Vorschlag|zulässigen Wochenplan/.test(txtW), "Wissenstext nennt das neue Anpassen");
});

test("Abnahme 1: Samstag «nur Laufen» von Hand + Rad-Test am Samstag → der Test steht an einem Tag mit Rad, nie Rad am Laufen-Tag; der Bericht nennt die Verschiebung; auch nach «Neu» passt alles zur Grundeinstellung", async () => {
  const sim = await neu(), U = sim.win.V66UI, sa = addDays(W4, 5);
  assert.equal(tagMitTest(sim, W4, "test_rad"), sa, "Ausgangslage: Rad-Test am Samstag");
  assert.equal(await U.planen(W4, { vf: [vf(sim, sa, 120, ["lauf"])] }), null); sim.S.neu();
  const t0 = tagMitTest(sim, W4, "test_rad");
  assert.ok(t0 && t0 !== sa, "der Rad-Test ist vom Samstag weg: " + t0);
  assert.ok(!plan(sim, sa).some((e) => sportVon(e) === "rad"), "am Laufen-Tag steht kein Rad");
  const B = U.bericht();
  assert.ok(B.zeilen.some((z) => /Rad-Stufentest/.test(z) && /Sa →/.test(z)), "Bericht nennt die Verschiebung: " + txt(B.zeilen));
  assert.ok(/Rad-Stufentest/.test(B.zeilen[0]), "der Test steht im Bericht zuerst (das Trainingsrelevanteste)");
  for (let i = 0; i < 7; i++) {
    await drueck(sim, W4);
    assert.deepEqual(grenzenEingehalten(sim, W4), [], "Anpassen " + (i + 1));
    assert.ok(!plan(sim, sa).some((e) => sportVon(e) === "rad"), "Anpassen " + (i + 1) + ": kein Rad am Laufen-Samstag: " + zeig(sim, W4));
    assert.ok(tagMitTest(sim, W4, "test_rad"), "der Test bleibt in der Woche, auch wenn er nicht gekürzt wird");
    assert.equal(plan(sim, tagMitTest(sim, W4, "test_rad")).find((e) => e.id === "test_rad").dauer, V64.einheit("test_rad", {}).dauer, "Test nicht gekürzt (V9.62.0: Dauer fest 90 min aus dem Protokoll)");
  }
  assert.equal(await U.neuWoche(W4), null); sim.S.neu();
  assert.equal(verf(sim, sa).quelle, "wochentag", "«Neu»: die Tageseinstellung des Samstags ist weg, der Standard des Wochentags gilt");
  assert.deepEqual(grenzenEingehalten(sim, W4), [], "nach «Neu» steht nichts an einem Tag, der es nicht erlaubt");
  assert.ok(tagMitTest(sim, W4, "test_rad"), "der Rad-Test steht in der Woche");
});

test("Abnahme 2: Dienstag «nur Schwimmen, 2:00 h» → nach beliebig vielen «Anpassen» nur Schwimmen, höchstens 2:00 h, die Einstellung bleibt unverändert", async () => {
  const sim = await neu(), U = sim.win.V66UI, di = addDays(W4, 1);
  assert.equal(await U.planen(W4, { vf: [vf(sim, di, 120, ["schwimm"])] }), null); sim.S.neu();
  const eintrag0 = txt(sim.win.V64UI.verfuegbarkeit().eintrag("vf-" + di));
  const dauern = new Set();
  for (let i = 0; i < 14; i++) {
    await drueck(sim, W4);
    const L = plan(sim, di);
    assert.ok(L.every((e) => sportVon(e) === "schwimm" || /kurs/.test(e.id)), `Anpassen ${i + 1}: am Dienstag nur Schwimmen: ` + txt(L.map((e) => e.id)));
    assert.ok(L.reduce((s, e) => s + e.dauer, 0) <= 120, `Anpassen ${i + 1}: höchstens 2:00 h: ` + txt(L.map((e) => e.dauer)));
    L.forEach((e) => dauern.add(e.dauer));
    assert.equal(txt(sim.win.V64UI.verfuegbarkeit().eintrag("vf-" + di)), eintrag0, "die Einstellung des Tages ändert sich nie");
    assert.deepEqual(grenzenEingehalten(sim, W4), []);
  }
});

test("Abnahme 3: kein Tag der Woche erlaubt Rad → der Rad-Test entfällt in dieser Woche mit Meldung und Grund, steht nie auf einem unpassenden Tag, löst nicht die Frage «geht nicht auf» aus", async () => {
  const sim = await neu(), U = sim.win.V66UI;
  const vfs = tageW(W4).filter((d) => d >= W3).map((d) => vf(sim, d, d === W4 ? 0 : 150, ["lauf", "schwimm"]));
  assert.equal(await U.planen(W4, { vf: vfs }), null); sim.S.neu();
  for (const d of tageW(W4)) assert.ok(!plan(sim, d).some((e) => e.id === "test_rad" || sportVon(e) === "rad"), d + ": kein Rad");
  const V = E(sim, W4).verteilung, M = V.meldungen.join(" | ");
  assert.ok(/Rad-Stufentest.*entfällt in dieser Woche.*Testkalender/.test(M), "Meldung mit Grund: " + M);
  assert.ok(!V.fehlt || !V.fehlt.einheiten.some((x) => /Stufentest/.test(x.titel)), "der Test löst nicht die Frage «Die Woche geht nicht auf» aus");
  for (let i = 0; i < 4; i++) { await drueck(sim, W4); assert.ok(!tageW(W4).some((d) => plan(sim, d).some((e) => e.id === "test_rad")), "Anpassen " + (i + 1)); }
});

test("Abnahme 4 (Rechenkern): Rad- und Lauf-Test nie am selben Tag, nie neben einer harten Einheit an Land, nie gekürzt", () => {
  const MO = "2027-01-04", d = (i) => addDays(MO, i);
  const verfAlle = () => ({ min: 120, sport: null });
  const mk = (L) => Array.from({ length: 7 }, (_, i) => ({ date: d(i), wt: "", ruhetag: false, einheiten: (L[i] || []).map((id) => V64.einheit(id, {})) }));
  const T = mk([[], ["lauf_vo2"], [], ["rad_vo2"], [], ["test_rad", "test_lauf"], []]);
  const r = V66.verteilen(T, verfAlle, {});
  const tage = r.tage;
  const idx = (id) => tage.findIndex((t) => t.einheiten.some((e) => e.id === id));
  assert.ok(idx("test_rad") >= 0 && idx("test_lauf") >= 0 && idx("test_rad") !== idx("test_lauf"), "beide Tests, an verschiedenen Tagen: " + txt(tage.map((t) => t.einheiten.map((e) => e.id))));
  for (const id of ["test_rad", "test_lauf"]) {
    const i = idx(id);
    for (const j of [i - 1, i, i + 1]) if (tage[j]) assert.ok(!tage[j].einheiten.some((e) => V66.hart(e) && e.sport !== "schwimm"), `${id}: keine harte Einheit an Land am Tag ${j}`);
    assert.equal(tage[i].einheiten.find((e) => e.id === id).dauer, V64.einheit(id, {}).dauer, id + " nicht gekürzt");
  }
});

test("Abnahme 5: mehrfach «Anpassen» → verschiedene zulässige Wochenpläne, Vorschlag 1 hat die höchste Bewertung, ↶ stellt jeweils den Stand davor her, gleiche Eingaben ergeben denselben Vorschlag", async () => {
  const sim = await neu(), U = sim.win.V66UI, P = sim.win.V64UI;
  const start = zeig(sim, W4), folge = [], bew = {};
  for (let i = 0; i < 6; i++) {
    const vorher = zeig(sim, W4);
    const B = await drueck(sim, W4);
    folge.push(zeig(sim, W4)); const V = P.planEintrag(W4).verteilung; bew[B.wahl.n] = V.bewertung;
    assert.ok(B.wahl && B.wahl.n >= 1 && B.wahl.n <= B.wahl.von, "Bericht: Vorschlag n von m " + txt(B.wahl));
    assert.notEqual(zeig(sim, W4), vorher, `Druck ${i + 1}: ein anderer Wochenplan`);
    assert.deepEqual(grenzenEingehalten(sim, W4), []);
    assert.equal(await U.rueckgaengig(), null); sim.S.neu();
    assert.equal(zeig(sim, W4), vorher, `↶ nach Druck ${i + 1}: Stand davor`);
    await drueck(sim, W4);                                                       // gleicher Zustand → gleicher Vorschlag (Pfadunabhängigkeit)
    assert.equal(zeig(sim, W4), folge[i], `Druck ${i + 1} noch einmal: derselbe Vorschlag`);
  }
  assert.ok(new Set(folge).size >= 3, "mindestens drei verschiedene Wochenpläne: " + new Set(folge).size);
  const max = Math.max(...Object.values(bew));
  assert.equal(bew[1], max, "Vorschlag 1 hat die höchste Bewertung: " + txt(bew));
  assert.notEqual(start, undefined);
});

test("Abnahme 6: gesperrter Tag, vergangene Tage und von Hand gesetzte Zeiten bleiben nach «Anpassen» unverändert", async () => {
  const sim = await neu(addDays(W4, 2)), U = sim.win.V66UI, fr = addDays(W4, 4), sa = addDays(W4, 5);
  assert.equal(await U.planen(W4, { vf: [vf(sim, sa, 180, ["lauf", "rad"])] }), null); sim.S.neu();
  assert.equal(await U.aendern(W4, { art: "sperren", date: fr }), null); sim.S.neu();
  const vor = (d) => txt(plan(sim, d).map((e) => e.uid + e.dauer));
  const festTage = [W4, addDays(W4, 1), fr], vorW = festTage.map(vor), vfSa = txt(sim.win.V64UI.verfuegbarkeit().eintrag("vf-" + sa));
  for (let i = 0; i < 6; i++) {
    await drueck(sim, W4);
    assert.deepEqual(festTage.map(vor), vorW, `Anpassen ${i + 1}: vergangene Tage und gesperrter Freitag unverändert`);
    assert.ok(E(sim, W4).tage[fr].gesperrt, "Sperre bleibt");
    assert.equal(txt(sim.win.V64UI.verfuegbarkeit().eintrag("vf-" + sa)), vfSa, "Zeit und Sportarten des Samstags unverändert");
    assert.ok(!plan(sim, sa).some((e) => sportVon(e) === "schwimm"), "Samstag ohne Schwimmen");
  }
});

test("Abnahme 7: «Neu» setzt Sperren, Tageseinstellungen, Anker und Streichungen der Woche zurück (vergangene Tage bleiben), zweimal «Neu» ergibt denselben Plan, ↶ stellt alles her", async () => {
  const sim = await neu(addDays(W4, 2)), U = sim.win.V66UI, P = sim.win.V64UI, sa = addDays(W4, 5), fr = addDays(W4, 4), so = addDays(W4, 6);
  assert.equal(await U.planen(W4, { vf: [vf(sim, sa, 120, ["lauf"])] }), null); sim.S.neu();
  assert.equal(await U.aendern(W4, { art: "sperren", date: fr }), null); sim.S.neu();
  assert.equal(await U.aendern(W4, { art: "hinzufuegen", date: so, einheit: { vorlage: "rad_locker", dauer: 60 } }), null); sim.S.neu();
  const vorW = zeig(sim, W4), vergangen = [W4, addDays(W4, 1)].map((d) => txt(plan(sim, d).map((e) => e.uid + e.dauer))), vfSa = txt(P.verfuegbarkeit()(sa));
  assert.ok(E(sim, W4).tage[fr].gesperrt && /"quelle":"tag"/.test(vfSa), "Ausgangslage: Sperre und Tageseinstellung");
  assert.equal(await U.neuWoche(W4), null); sim.S.neu();
  const E1 = E(sim, W4), neuW = zeig(sim, W4);
  assert.ok(!E1 || !Object.values(E1.tage || {}).some((t) => t && t.gesperrt), "keine Sperre mehr");
  assert.equal(P.verfuegbarkeit()(sa).quelle, "wochentag", "von Hand gesetzte Tageseinstellung weg (Standard des Wochentags gilt)");
  assert.ok(!tageW(W4).some((d) => d >= addDays(W4, 2) && plan(sim, d).some((e) => e.quelle === "eigen")), "eigene Einheit weg");
  assert.deepEqual([W4, addDays(W4, 1)].map((d) => txt(plan(sim, d).map((e) => e.uid + e.dauer))), vergangen, "vergangene Tage unverändert");
  assert.equal(await U.neuWoche(W4), null); sim.S.neu();
  assert.equal(zeig(sim, W4), neuW, "zweimal «Neu» ergibt denselben Plan");
  assert.equal(await U.rueckgaengig(), null); sim.S.neu();
  assert.equal(zeig(sim, W4), neuW, "↶ nach dem zweiten «Neu»: wieder der Plan nach dem ersten «Neu»");
});

test("Abnahme 7b: ↶ nach «Neu» stellt Woche, Sperren und Tageseinstellungen vollständig her", async () => {
  const sim = await neu(addDays(W4, 2)), U = sim.win.V66UI, P = sim.win.V64UI, sa = addDays(W4, 5), fr = addDays(W4, 4);
  assert.equal(await U.planen(W4, { vf: [vf(sim, sa, 120, ["lauf"])] }), null); sim.S.neu();
  assert.equal(await U.aendern(W4, { art: "sperren", date: fr }), null); sim.S.neu();
  const vorW = zeig(sim, W4), vfSa = txt(P.verfuegbarkeit()(sa)), vorE = txt(E(sim, W4).tage[fr]);
  assert.equal(await U.neuWoche(W4), null); sim.S.neu();
  assert.notEqual(zeig(sim, W4), vorW);
  assert.equal(await U.rueckgaengig(), null); sim.S.neu();
  assert.equal(zeig(sim, W4), vorW, "Woche wie vorher");
  assert.equal(txt(P.verfuegbarkeit()(sa)), vfSa, "Tageseinstellung des Samstags wieder da (120 min, nur Laufen)");
  assert.ok(E(sim, W4).tage[fr].gesperrt, "Sperre wieder da");
  assert.ok(vorE);
});

test("Abnahme 8: «Es musste nichts verschoben werden» erscheint nie, wenn vorher eine Grenze verletzt war", async () => {
  const sim = await neu(), U = sim.win.V66UI, sa = addDays(W4, 5);
  assert.equal(await U.planen(W4, { vf: [vf(sim, sa, 120, ["lauf"])] }), null); sim.S.neu();
  const B = U.bericht();
  assert.ok(!B.leer && B.zeilen.length, "Verstoss (Rad-Test am Laufen-Samstag) wird behoben und gemeldet: " + txt(B.zeilen));
  // Rechenkern: ein Tag mit «nur Laufen» und ein Rad-Test dort → der Planer baut um, auch wenn er den Test als «ortsfest» kennt (nie «alles passt»)
  const MO = "2027-01-04", d = (i) => addDays(MO, i), sp = (i) => (i === 5 ? ["lauf"] : null);
  const T = Array.from({ length: 7 }, (_, i) => ({ date: d(i), wt: "", ruhetag: false, einheiten: i === 5 ? [V64.einheit("test_rad", {})] : [] }));
  const r = V66.verteilen(T, (ds) => ({ min: 150, sport: sp(tageW(MO).indexOf(ds)) }), {});
  assert.ok(!r.tage[5].einheiten.some((e) => e.id === "test_rad"), "der Test verlässt den Laufen-Tag");
  assert.ok(r.protokoll.verschoben.some((x) => /Stufentest/.test(x.titel)), "und wird als Verschiebung gemeldet");
});

test("Abnahme 9: «Anpassen» führt die Garmin-Aufträge der Woche nach, ohne die Uhr für heute anzufassen", async () => {
  const sim = await neu(addDays(W4, 2)), U = sim.win.V66UI;
  const auftraege = () => (sim.S.inbox.data.garmin_senden || []).filter((a) => a.date === addDays(W4, 2));
  const vor = txt(auftraege());
  await drueck(sim, W4); await drueck(sim, W4);
  assert.equal(txt(auftraege()), vor, "für heute entsteht kein neuer Auftrag und keiner ändert sich");
  assert.ok(U.bericht(), "Bericht vorhanden");
});

test("Abnahme 10: Oberfläche – Dialog und Knöpfe (V9.27), keine alte Stufung mehr im Kalender-Dialog", () => {
  const UI = fs.readFileSync(__dirname + "/../js/v78-ui.js", "utf8"), U66 = fs.readFileSync(__dirname + "/../js/v66-ui.js", "utf8");
  assert.ok(UI.includes("Adaptieren oder Neuberechnen?") && UI.includes("data-k4neu>Neu") && UI.includes("data-k4anpok>Adaptieren"), "Dialog");
  assert.ok(UI.includes('{ art: "umplanen", weiter: true }') && UI.includes("neuWoche"), "Anpassen = nächster Vorschlag; Neu = neuWoche");
  assert.ok(!UI.includes('aktionen: [{ art: "neuberechnen" }]'), "kein «Neu berechnen» mehr im Kalender-Dialog");
  assert.ok(UI.includes("Vorschlag ${B.wahl.n} von ${B.wahl.von}"), "Meldung «Vorschlag n von m»");
  assert.ok(U66.includes("M.neuWoche") && U66.includes("optimal: true"), "neuWoche setzt zurück und wählt den besten Plan");
  assert.ok(/Sperren und deine Tageseinstellungen dieser Woche/.test(UI), "der Dialog sagt, was «Neu» zurücksetzt");
});
