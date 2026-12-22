/* V9.99.116 (Chat vom 20.12.2026, Wochenanpassung): sperre-hand-1.0 und woche-akzeptieren-1.0.
   - sperre-hand-1.0: die Sperre hält die Seite zurück, nicht Silas. Was er selbst in der Seite ändert (hinzufügen, entfernen, Dauer, verschieben, Einheit; V66.aendern mit
     a.hand === true, V66UI.aendern setzt es selbst) geht auch an gesperrten Tagen und mit gesperrten Einheiten; die Sperre bleibt. Coach, Aktivität draussen und alles ohne a.hand
     lassen Gesperrtes weiter in Ruhe.
   - woche-akzeptieren-1.0: geht eine Woche nicht auf, fragt die Seite nicht mehr von selbst (V66UI.frageWennNoetig); das Frage-Blatt bleibt auf Wunsch (frageDaten mit immer: true).
   Alles erfunden (Simulator, erfundener Athlet). */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { simulator, addDays } = require("./sim/lauf.cjs");
const V64 = require("../js/v64.js");
const V66 = require("../js/v66.js");

const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const MO = "2026-11-16";
const woche = () => V64.woche({ woche: MO, phase: "Grundlage", stunden: 9, modell: "polarisiert" });
const ctxFuer = (w, heute) => ({ heute, montag: MO, jetzt: "2026-11-17T20:00:00Z", vorschlag: (d) => (w.tage.find((t) => t.date === d) || { einheiten: [] }).einheiten,
  neuId: (() => { let i = 0; return () => "e-sh-" + i++; })() });
const hand = (a) => Object.assign({ hand: true }, a);

test("Versionen", () => {
  assert.equal(V66.VERSIONS.sperrehand, "sperre-hand-1.0");
  assert.equal(V66.VERSIONS.eigenplan, "eigenplan-1.3", "das Format der Woche bleibt");
});

test("sperre-hand-1.0: ohne a.hand bleibt Gesperrtes unveränderlich (wie bisher)", () => {
  const w = woche(), ctx = ctxFuer(w, "2026-11-17");
  const tag = w.tage.find((t) => t.date >= "2026-11-19" && t.einheiten.length), d = tag.date, uid = `v-${d}-0`;
  let E = V66.aendern(null, { art: "sperren", date: d }, ctx).eintrag;
  for (const a of [{ art: "entfernen", date: d, uid }, { art: "dauer", date: d, uid, dauer: 60 }, { art: "verschieben", date: d, uid, nach: "2026-11-22" },
    { art: "hinzufuegen", date: d, einheit: { vorlage: "kraft", dauer: 30 } }, { art: "einheit", date: d, uid, felder: { uhrzeit: "07:00" } }])
    assert.match(V66.aendern(E, a, ctx).fehler, /gesperrt/, a.art);
  // gesperrte Einheit an offenem Tag
  const E2 = V66.aendern(null, { art: "einheit", date: d, uid, felder: { gesperrt: true } }, ctx).eintrag;
  for (const a of [{ art: "entfernen", date: d, uid }, { art: "verschieben", date: d, uid, nach: "2026-11-22" }, { art: "einheit", date: d, uid, felder: { uhrzeit: "07:00" } }])
    assert.match(V66.aendern(E2, a, ctx).fehler, /gesperrt/, a.art);
});

test("sperre-hand-1.0: mit a.hand geht alles an gesperrten Tagen und mit gesperrten Einheiten – die Sperre bleibt", () => {
  const w = woche(), ctx = ctxFuer(w, "2026-11-17");
  const tage = w.tage.filter((t) => t.date >= "2026-11-19" && t.einheiten.length), d = tage[0].date, nach = "2026-11-22", uid = `v-${d}-0`;
  const gestrichenVon = (E) => (E.gestrichen || []).length;
  // gesperrter Tag
  let E = V66.aendern(null, { art: "sperren", date: d }, ctx).eintrag;
  let r = V66.aendern(E, hand({ art: "hinzufuegen", date: d, einheit: { vorlage: "kraft", dauer: 30 } }), ctx);
  assert.ok(!r.fehler, r.fehler); assert.equal(r.eintrag.tage[d].gesperrt, true, "der Tag bleibt gesperrt");
  const neu = r.eintrag.tage[d].einheiten.find((s) => s.quelle === "eigen");
  assert.ok(neu, "die neue Einheit steht am gesperrten Tag");
  r = V66.aendern(r.eintrag, hand({ art: "entfernen", date: d, uid }), ctx);
  assert.ok(!r.fehler, r.fehler); assert.ok(!r.eintrag.tage[d].einheiten.some((s) => s.uid === uid), "die Einheit ist gelöscht");
  assert.equal(r.eintrag.tage[d].gesperrt, true, "der Tag bleibt gesperrt");
  assert.ok(gestrichenVon(r.eintrag) >= 1, "gelöscht heisst gestrichen: kein heimlicher Ersatz");
  r = V66.aendern(r.eintrag, hand({ art: "dauer", date: d, uid: neu.uid, dauer: 45 }), ctx);
  assert.ok(!r.fehler, r.fehler); assert.equal(r.eintrag.tage[d].einheiten.find((s) => s.uid === neu.uid).dauer, 45);
  r = V66.aendern(r.eintrag, hand({ art: "verschieben", date: d, uid: neu.uid, nach }), ctx);
  assert.ok(!r.fehler, r.fehler); assert.ok(r.eintrag.tage[nach].einheiten.some((s) => s.uid === neu.uid), "verschoben");
  // Ziel darf ein gesperrter Tag sein
  const E3 = V66.aendern(r.eintrag, { art: "sperren", date: nach }, ctx).eintrag;
  assert.match(V66.aendern(E3, { art: "hinzufuegen", date: nach, einheit: { vorlage: "kraft", dauer: 30 } }, ctx).fehler, /gesperrt/, "ohne hand weiter nicht");
  const rv = V66.aendern(E3, hand({ art: "verschieben", date: nach, uid: neu.uid, nach: d }), ctx);
  assert.ok(!rv.fehler, rv.fehler);
  // gesperrte Einheit (Tag offen)
  const E4 = V66.aendern(null, { art: "einheit", date: d, uid, felder: { gesperrt: true } }, ctx).eintrag;
  let r4 = V66.aendern(E4, hand({ art: "einheit", date: d, uid, felder: { uhrzeit: "07:00" } }), ctx);
  assert.ok(!r4.fehler, r4.fehler);
  const s = r4.eintrag.tage[d].einheiten.find((x) => x.uid === uid);
  assert.equal(s.uhrzeit, "07:00"); assert.equal(s.gesperrt, true, "die Einheit bleibt gesperrt");
  r4 = V66.aendern(r4.eintrag, hand({ art: "verschieben", date: d, uid, nach }), ctx);
  assert.ok(!r4.fehler, r4.fehler); assert.equal(r4.eintrag.tage[nach].einheiten.find((x) => x.uid === uid).gesperrt, true, "auch am neuen Tag gesperrt");
  r4 = V66.aendern(E4, hand({ art: "entfernen", date: d, uid }), ctx);
  assert.ok(!r4.fehler, r4.fehler); assert.ok(!r4.eintrag.tage[d].einheiten.some((x) => x.uid === uid));
});

test("sperre-hand-1.0: vergangene Tage bleiben nur lesen; Coach und Aktivität draussen ändern Gesperrtes nie", () => {
  const w = woche(), ctx = ctxFuer(w, "2026-11-18");
  const heute = w.tage.find((t) => t.date === "2026-11-18"), vorbei = "2026-11-17";
  assert.match(V66.aendern(null, hand({ art: "hinzufuegen", date: vorbei, einheit: { vorlage: "kraft", dauer: 30 } }), ctx).fehler, /vergangen/);
  assert.match(V66.aendern(null, hand({ art: "entfernen", date: vorbei, uid: "x" }), ctx).fehler, /vergangen/);
  const tag = w.tage.find((t) => t.date >= "2026-11-19" && t.einheiten.length), d = tag.date, uid = `v-${d}-0`;
  const E = V66.aendern(null, { art: "sperren", date: d }, ctx).eintrag;
  const einheit = Object.assign({}, tag.einheiten[0], { dauer: tag.einheiten[0].dauer });
  // «ersetzen» = angenommener Vorschlag des Coaches: mit und ohne hand nie an einem gesperrten Tag
  assert.match(V66.aendern(E, { art: "ersetzen", date: d, uid, einheit }, ctx).fehler, /gesperrt/);
  assert.match(V66.aendern(E, hand({ art: "ersetzen", date: d, uid, einheit }), ctx).fehler, /gesperrt/, "a.hand öffnet den Coach nicht");
  assert.match(V66.aendern(E, hand({ art: "aktivitaet_weg", date: d }), ctx).fehler, /gesperrt/, "Aktivität draussen: nie");
  void heute;
});

test("sperre-hand-1.0 (Simulator): Silas löscht, kürzt und verschiebt Gesperrtes; die Seite fasst es beim Neurechnen nicht an", async () => {
  const START = "2026-11-30", W3 = "2026-12-14";
  const sim = simulator({ start: START }); await sim.tage(START, 14); sim.S.tag(W3, "07:00");
  const U = sim.win.V66UI, T = Array.from({ length: 7 }, (_, i) => addDays(W3, i)), [, , , , fr, sa, so] = T;
  const plan = (d) => sim.plan(d).plan, E = () => sim.win.V64UI.planEintrag(W3);
  // Tag sperren und eine Einheit sperren
  assert.equal(await U.aendern(W3, { art: "sperren", date: sa }), null); sim.S.neu();
  const eFr = plan(fr)[0]; assert.ok(eFr, "Freitag hat eine Einheit");
  assert.equal(await U.aendern(W3, { art: "einheit", date: fr, uid: eFr.uid, felder: { gesperrt: true } }), null); sim.S.neu();
  // Samstag (gesperrt): löschen von Hand
  const eSa = plan(sa)[0]; assert.ok(eSa, "Samstag hat eine Einheit");
  assert.equal(await U.aendern(W3, { art: "entfernen", date: sa, uid: eSa.uid }), null, "von Hand löschen geht am gesperrten Tag"); sim.S.neu();
  assert.ok(!plan(sa).some((e) => e.uid === eSa.uid), "die Einheit ist weg");
  assert.equal(E().tage[sa].gesperrt, true, "der Tag bleibt gesperrt");
  // Freitag (gesperrte Einheit): Zeit setzen und löschen von Hand
  assert.equal(await U.aendern(W3, { art: "einheit", date: fr, uid: eFr.uid, felder: { uhrzeit: "06:30" } }), null); sim.S.neu();
  assert.equal(plan(fr).find((e) => e.uid === eFr.uid).uhrzeit, "06:30");
  assert.equal(await U.aendern(W3, { art: "entfernen", date: fr, uid: eFr.uid }), null, "gesperrte Einheit löschen von Hand"); sim.S.neu();
  assert.ok(!plan(fr).some((e) => e.uid === eFr.uid));
  // die Seite rechnet neu (Anpassen, Neu berechnen): nichts kommt an den gesperrten Samstag zurück, nichts wird dort hineingeplant
  assert.equal(await U.aendern(W3, { art: "umplanen" }), null); sim.S.neu();
  assert.equal(plan(sa).length, 0, "nach dem Umplanen bleibt der gesperrte Samstag leer: " + JSON.stringify(plan(sa).map((e) => e.id)));
  assert.equal(await U.aendern(W3, { art: "anpassen" }), null); sim.S.neu();
  assert.equal(plan(sa).length, 0, "auch nach «Anpassen»");
  assert.ok(!plan(fr).some((e) => e.uid === eFr.uid), "und die gelöschte Einheit kommt nicht zurück");
  // von Hand etwas auf den gesperrten Samstag legen: es bleibt (Anker), der Tag bleibt gesperrt
  assert.equal(await U.aendern(W3, { art: "hinzufuegen", date: sa, einheit: { vorlage: "lauf_locker", dauer: 40 } }), null); sim.S.neu();
  assert.ok(plan(sa).some((e) => e.id === "lauf_locker" && e.dauer === 40), "von Hand hinzugefügt: " + JSON.stringify(plan(sa).map((e) => e.id + "/" + e.dauer)));
  assert.equal(E().tage[sa].gesperrt, true);
  assert.equal(await U.aendern(W3, { art: "anpassen" }), null); sim.S.neu();
  assert.ok(plan(sa).some((e) => e.id === "lauf_locker" && e.dauer === 40), "bleibt auch nach «Anpassen»");
  // Coach: dieselben Aktionen über aendernFolge (ohne hand) gehen am gesperrten Tag nicht
  const x = plan(sa).find((e) => e.id === "lauf_locker");
  const f = await U.aendernFolge(W3, [{ art: "entfernen", date: sa, uid: x.uid }]); sim.S.neu();
  assert.match(String(f), /gesperrt/, "der Coach darf am gesperrten Tag nichts löschen: " + f);
  assert.ok(plan(sa).some((e) => e.uid === x.uid), "die Einheit steht noch");
  void so;
});

test("woche-akzeptieren-1.0: geht eine Woche nicht auf, kommt die Frage nicht von selbst – die Woche bleibt, der Bericht nennt, was fehlt", async () => {
  const START = "2026-11-30", W3 = "2026-12-14";
  const sim = simulator({ start: START }); await sim.tage(START, 14); sim.S.tag(W3, "07:00");
  const U = sim.win.V66UI, T = Array.from({ length: 7 }, (_, i) => addDays(W3, i)), sa = T[5], so = T[6];
  const vf = (d, min) => sim.win.V66.vfEintrag({ date: d }, { min, sport: null }, "2026-12-14T06:00:00.000Z");
  assert.equal(await U.planen(W3, { vf: T.slice(0, 5).map((d) => vf(d, 0)).concat([vf(sa, 180), vf(so, 180)]), grund: "woche" }), null); sim.S.neu();
  assert.ok(sim.win.V64UI.planEintrag(W3).verteilung.fehlt, "es fehlt Last");
  let offen = 0; sim.win.V92UI.frage = () => { offen++; };
  assert.equal(U.frageWennNoetig(W3), false, "keine Frage von selbst");
  assert.equal(offen, 0, "das Blatt öffnet sich nicht");
  const D = U.frageDaten(W3, { immer: true }); assert.ok(D && D.fehlt.min > 0, "auf Wunsch (Bericht: «Mehr Zeit erlauben …») gibt es die Frage weiter");
  const B = U.bericht(); assert.ok(!B || !B.mo || B.fehlt === undefined || B.fehlt.min > 0, "der Bericht nennt, was fehlt");
  // Texte
  for (const f of ["js/v66-ui.js", "js/v78-ui.js"]) {
    const s = R(f);
    assert.ok(!/mit ✓ fragt die Seite/.test(s) && !/Beim Schliessen fragt die Seite/.test(s), `${f}: kein Hinweis mehr auf eine Frage von selbst`);
    assert.ok(/die Woche bleibt so|Die Woche bleibt so/.test(s), `${f}: «Die Woche bleibt so»`);
  }
});

test("sperre-hand-1.0: Oberfläche – nichts blockiert Handänderungen an gesperrten Tagen mehr (Texte und Bedingungen)", () => {
  const v73 = R("js/v73-ui.js"), v78 = R("js/v78-ui.js"), v66 = R("js/v66-ui.js");
  assert.ok(!/Der Tag ist gesperrt – im Tagesblatt entsperren/.test(v73 + v66), "keine Meldung «im Tagesblatt entsperren» mehr");
  assert.ok(!/Einheit gesperrt – zuerst entsperren/.test(v73), "keine Meldung «zuerst entsperren» in der Einheit-Seite");
  assert.ok(!/nicht gesperrten Tag derselben Woche/.test(v78), "Ziehen: keine Meldung über gesperrte Zieltage");
  assert.ok(/darf: !vorbei && !nachgeholt,/.test(v73), "Einheit-Seite: darf gilt auch an gesperrten Tagen");
  assert.ok(/const beweglich = \(e, d\) => d\.ds >= heute\(\) && !\["test", "kurs", "draussen"\]/.test(v78), "Bearbeiten: gesperrte Tage beweglich");
  assert.ok(/const HAND_ARTEN = new Set\(\["hinzufuegen", "entfernen", "dauer", "verschieben", "einheit", "wechseln"\]\)/.test(v66), "V66UI.aendern markiert Handänderungen");
  assert.ok(/Von Hand änderst du hier alles/.test(v66), "Tagesblatt erklärt es");
  const css = R("css/v6.css"); assert.ok(!/V9\.99\.116[^]*?(rgba\(|color-mix|inset)/.test(css), "kein neues CSS mit festen Farben");
});
