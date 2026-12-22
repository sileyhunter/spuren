/* V9.99.139 krank-voraus-1.0: Pause für die nächsten Tage anbieten (Fieber, Magen-Darm), und wieder «Aktiv» anbieten, wenn der Check-in beschwerdefrei ist. Der Coach fragt immer. Alles erfunden. */
"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const V74 = require("../js/v74.js"), R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const H = "2027-02-10", ci = (date, krank) => ({ date, schlaf: 3, energie: 3, krank: krank || null });
const N = [{ date: "2027-02-11", titel: "VO2max 4 × 4 min", dauer: 50 }, { date: "2027-02-12", titel: "Grundlage", dauer: 75 }];
const f = (o) => V74.krankFrage(Object.assign({ heute: H, status: { art: "aktiv", ab: null }, befinden: [], naechste: N, nein: null }, o));

test("Fieber oder Magen-Darm heute und Training in den nächsten Tagen: fragt nach der Pause und nennt, was geplant ist", () => {
  for (const z of ["Fieber", "Magen-Darm"]) { const r = f({ befinden: [ci(H, ["Halsweh", z])] }); assert.equal(r.art, "melden"); assert.equal(r.seit, H); assert.deepEqual(r.liste, N); }
});
test("Fieber gestern, heute noch kein beschwerdefreier Check-in: die Frage bleibt; nach einem beschwerdefreien Check-in nicht mehr", () => {
  assert.equal(f({ befinden: [ci("2027-02-09", ["Fieber"])] }).art, "melden");
  assert.equal(f({ befinden: [ci("2027-02-09", ["Fieber"]), ci(H, null)] }), null);
  assert.equal(f({ befinden: [ci("2027-02-01", ["Fieber"])] }), null, "zu lange her");
});
test("Keine Frage: nur Erkältung oder Halsweh, Verletzung, nichts geplant, schon beantwortet, Status schon gesetzt", () => {
  assert.equal(f({ befinden: [ci(H, ["Erkältung", "Halsweh"])] }), null); assert.equal(f({ befinden: [ci(H, ["Verletzung"])] }), null);
  assert.equal(f({ befinden: [ci(H, ["Fieber"])], naechste: [] }), null); assert.equal(f({ befinden: [ci(H, ["Fieber"])], nein: H }), null);
  assert.equal(f({ befinden: [ci(H, ["Fieber"])], nein: "2027-02-09" }).art, "melden", "am nächsten Tag darf sie wieder fragen");
  for (const art of ["krank", "verletzt", "pause"]) assert.equal(f({ befinden: [ci(H, ["Fieber"])], status: { art, ab: "2027-02-09" } }), null, art);
  assert.equal(f({}), null); assert.equal(V74.krankFrage(null), null);
});
test("Status «Krank» und heute ein Check-in ohne Krankheitszeichen: fragt «Wieder gesund?»; ohne Check-in, mit Zeichen oder nach «Noch nicht» nicht", () => {
  const S = { art: "krank", ab: "2027-02-07" };
  assert.deepEqual(f({ status: S, befinden: [ci("2027-02-07", ["Fieber"]), ci(H, null)] }), { art: "gesund", seit: "2027-02-07" });
  assert.equal(f({ status: S, befinden: [ci(H, [])] }).art, "gesund"); assert.equal(f({ status: S, befinden: [ci("2027-02-09", null)] }), null, "Check-in von gestern zählt nicht");
  assert.equal(f({ status: S, befinden: [ci(H, ["Halsweh"])] }), null); assert.equal(f({ status: S, befinden: [ci(H, null)], nein: H }), null);
  assert.equal(f({ status: { art: "verletzt", ab: "2027-02-07" }, befinden: [ci(H, null)] }), null, "Verletzt beendet Silas selbst");
});
test("Die Karte ändert nichts von selbst: der Status wechselt nur über den Knopf, mit demselben Weg wie im Blatt «Status ändern»", () => {
  const u = R("js/v74-ui.js"), p = R("js/v75-ui.js"), i = u.indexOf("M.krankKarte = "), k = u.slice(i, u.indexOf("\n  };", i));
  assert.ok(i > 0); assert.doesNotMatch(k, /statusSetzen\(|aendern\(|sichern/, "beim Zeichnen wird nichts gespeichert");
  assert.match(u, /data-aa="krankja"[\s\S]*statusSetzen/); assert.match(p, /M\.statusSetzen = /); assert.equal((p.match(/sichern\("pe-status"/g) || []).length, 1, "ein einziger Weg speichert den Status");
  assert.match(p, /await frageGesperrt\(G\)/); assert.match(R("js/v6-heute.js"), /krankKarte/);
});

/* ---------- rueckkehr-sanft-1.0: die ersten Tage nach der Krankheit sind kurz ---------- */
const V75 = require("../js/v75.js"), V66 = require("../js/v66.js"), V64 = require("../js/v64.js");
const plan = (von, bis, heute, grund) => V75.krankPlan({ krank: Object.assign({ von, bis }, grund ? { grund } : null) }, heute);
test("Sanfter Einstieg: nach 3 bis 6 Tagen krank 45, 45, 60 min, ab 7 Tagen 30, 45, 45, 60, 60 min; nach 1 bis 2 Tagen, Verletzung oder solange krank keine Grenze", () => {
  assert.deepEqual(V75.sanftTage(plan("2027-02-08", "2027-02-11", "2027-02-12")), [{ date: "2027-02-12", max: 45 }, { date: "2027-02-13", max: 45 }, { date: "2027-02-14", max: 60 }]);
  assert.deepEqual(V75.sanftTage(plan("2027-02-01", "2027-02-09", "2027-02-10")).map((x) => x.max), [30, 45, 45, 60, 60]);
  assert.deepEqual(V75.sanftTage(plan("2027-02-08", "2027-02-09", "2027-02-10")), []); assert.deepEqual(V75.sanftTage(plan("2027-02-01", "2027-02-09", "2027-02-10", "verletzt")), []);
  assert.deepEqual(V75.sanftTage(V75.krankPlan({ status: { art: "krank", ab: "2027-02-08" } }, "2027-02-10")), []); assert.deepEqual(V75.sanftTage(null), []);
});
test("Die Grenze gilt in der Verfügbarkeit nur nach unten; ein von Hand gesetzter Tag und «kein Training» bleiben; die Woche hält sie ein", () => {
  const MO = "2027-02-08", L = [{ date: V64.addDays(MO, 4), max: 45 }, { date: V64.addDays(MO, 5), max: 45 }, { date: V64.addDays(MO, 6), max: 60 }];
  const roh = { 4: { min: 90, sport: null, quelle: "standard" }, 5: { min: 300, sport: ["rad", "lauf"], quelle: "standard" }, 6: { min: 30, sport: null, quelle: "standard" } }, tag = (d) => Math.round((Date.parse(d) - Date.parse(MO)) / 864e5);
  const v = V66.mitRueckkehr((d) => roh[tag(d)] || null, L);
  assert.equal(v(V64.addDays(MO, 4)).min, 45); assert.equal(v(V64.addDays(MO, 5)).min, 45); assert.deepEqual(v(V64.addDays(MO, 5)).sport, ["rad", "lauf"]); assert.equal(v(V64.addDays(MO, 6)).min, 30, "weniger Zeit bleibt weniger"); assert.equal(v(MO), null); assert.ok(v.statusTag(V64.addDays(MO, 4)) && !v.statusTag(MO));
  assert.equal(V66.mitRueckkehr(() => ({ min: 120, sport: null, quelle: "tag" }), L)(V64.addDays(MO, 4)).min, 120, "von Hand gesetzt gilt"); assert.equal(V66.mitRueckkehr(() => ({ min: 0, sport: [], quelle: "standard" }), L)(V64.addDays(MO, 4)).min, 0); assert.equal(V66.mitRueckkehr(null, L)(V64.addDays(MO, 4)).min, 45);
  const vorher = (d) => null; assert.equal(V66.mitRueckkehr(vorher, []), vorher, "ohne Rückkehr unverändert");
  const E = (id, d) => V64.einheit(id, { d, phase: "Grundlage", css_s: 125, kurz: true }), W = [0, 1, 2, 3, 4, 5, 6].map((i) => ({ date: V64.addDays(MO, i), wt: i + 1, ruhetag: i < 4, einheiten: i === 5 ? [E("rad_locker", 90), E("lauf_locker", 30)] : i === 6 ? [E("lauf_locker", 45), E("rad_locker", 50)] : [] }));
  const r = V66.verteilen(W, V66.mitRueckkehr((d) => (tag(d) < 4 ? { min: 0, sport: [], quelle: "status" } : null), L), {}); r.tage.slice(4).forEach((t, i) => assert.ok(t.einheiten.reduce((n, e) => n + e.dauer, 0) <= L[i].max, JSON.stringify(r.tage.map((x) => x.einheiten.map((e) => e.id + e.dauer)))));
  assert.ok(r.tage.slice(4).some((t) => t.einheiten.length), "etwas Lockeres bleibt");
});
test("Krank gemeldet, nachdem heute schon etwas gemacht ist: was heute noch offen wäre (Schwimmkurs), entfällt; das Gemachte, Eigenes und Gesperrtes bleiben", () => {
  const MO = "2027-02-08", DI = "2027-02-09", spec = (uid, vorlage, dauer, x) => Object.assign({ uid, vorlage, dauer, quelle: "vorschlag" }, x || {});
  const lauf = (extra) => { const Ew = V66.leer(MO); Ew.tage[DI] = { gesperrt: false, einheiten: [spec("a", "lauf_locker", 40), spec("b", "schwimm_kurs", 75)].concat(extra || []) };
    const f = V66.umplanenRein(Ew, { heute: DI, heuteFest: true, heuteSport: ["lauf"], roh: () => [], vorschlag: () => [], verf: V66.mitStatus(null, { art: "krank", ab: DI }), jetzt: DI + "T18:00:00Z" }, {}); assert.equal(f, null); return Ew.tage[DI].einheiten.map((x) => x.uid); };
  assert.deepEqual(lauf(), ["a"]); assert.deepEqual(lauf([spec("c", "rad_locker", 60, { gesperrt: true })]), ["a", "b", "c"], "Tag mit Gesperrtem bleibt, wie er ist (sperre-hand-1.0)"); assert.deepEqual(lauf([{ uid: "d", vorlage: "eigen", sport: "rad", titel: "Mein Training", rpe: 3, dauer: 45, quelle: "eigen" }]), ["a", "d"]);
  const E2 = V66.leer(MO); E2.tage[DI] = { gesperrt: false, einheiten: [spec("b", "schwimm_kurs", 75)] }; V66.umplanenRein(E2, { heute: DI, heuteFest: true, heuteSport: ["lauf"], roh: () => [], vorschlag: () => [], verf: () => null, jetzt: DI + "T18:00:00Z" }, {}); assert.equal(E2.tage[DI].einheiten.length, 1, "ohne Status bleibt der Tag fest");
});
