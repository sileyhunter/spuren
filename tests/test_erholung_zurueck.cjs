/* V9.99.141 erholung-zurueck-1.0 und lang-am-tag-1.0 (Silas 22.12.2026: «macht es Sinn, dass ich diese Woche nur so wenige Stunden trainiere … warum haut mir die Seite am Donnerstag, wenn ich schon Zeit habe, keine
   lange Einheit rein … warum ist das gelb?»): die Erholungswoche der Ampel ist sichtbar und lässt sich zurücknehmen (die Seite fragt, ändert nichts von selbst); mit einer langen Aktivität draussen gehört dem Tag mit
   viel Zeit trotzdem die lange Ausfahrt; die Marke «Geändert» in «Plan verwalten» ist eine Pille. Alles erfunden. */
"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), vm = require("node:vm"), path = require("node:path");
const V64 = require("../js/v64.js"), V66 = require("../js/v66.js"), V74 = require("../js/v74.js"), V77 = require("../js/v77.js"), R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const { simulator, addDays } = require("./sim/lauf.cjs");

/* ---------------- Rechnung ---------------- */
const MO = "2027-02-08", D = (i) => V64.addDays(MO, i);
test("Lage: nur in der laufenden Woche mit Erholung der Ampel; «wieder» erst nach dem Start und wenn die Ampel heute nicht mehr «vorsichtig» ist", () => {
  const f = (o) => V74.erholungLage(Object.assign({ heute: D(2), ab: D(0), serie: 0, bekannt: true }, o));
  assert.deepEqual(f(), { seit: D(0), wieder: true }); assert.deepEqual(f({ serie: 3 }), { seit: D(0), wieder: false }); assert.deepEqual(f({ bekannt: false }), { seit: D(0), wieder: false }, "ohne Werte von heute keine Empfehlung");
  assert.deepEqual(f({ heute: D(0) }), { seit: D(0), wieder: false }, "am Tag der Umstellung nicht gleich zurück"); assert.equal(f({ ab: null }), null); assert.equal(f({ heute: D(7) }), null); assert.equal(f({ heute: D(-1) }), null); assert.equal(V74.erholungLage(null), null);
});
const S = (uid, vorlage, dauer) => ({ uid, vorlage, dauer, quelle: "vorschlag" }), EH = (id, dauer) => V66.einheit({ vorlage: id, dauer, quelle: "vorschlag" }, { phase: "Aufbau", css_s: 120 });
test("Aktion «erholung_weg»: danach plant die Woche ab heute wieder aus dem normalen Vorschlag; Vergangenes und Gesperrtes bleiben; ohne Erholung ein Fehlertext", () => {
  const roh = [[], [["lauf_locker", 45]], [["rad_vo2", 60]], [["lauf_locker", 50]], [["rad_locker", 75]], [["rad_lang", 180]], [["lauf_lang", 80]]], erh = [[], [["lauf_locker", 30]], [["rad_locker", 45]], [["lauf_locker", 30]], [], [["rad_locker", 60]], [["lauf_locker", 40]]];
  const von = (L) => (d) => L[[0, 1, 2, 3, 4, 5, 6].find((i) => D(i) === d)].map(([a, b]) => EH(a, b));
  const ctx = { heute: D(2), montag: MO, vorschlag: von(roh), roh: von(roh), erholung: von(erh), verf: () => null, ctxE: {}, o: { phase: "Aufbau" }, jetzt: "2027-02-10T06:00:00.000Z" };
  const a = V66.aendern(null, { art: "erholung" }, Object.assign({}, ctx, { heute: D(1) })); assert.equal(a.fehler || null, null); assert.equal(a.eintrag.erholung.ab, D(1));
  const E1 = JSON.parse(JSON.stringify(a.eintrag)); E1.tage[D(4)] = { gesperrt: true, einheiten: [S("g", "schwimm_locker", 40)] };
  const umplanen = (E) => V66.aendern(E, { art: "umplanen" }, ctx), min = (E) => Object.values(E.tage).reduce((n, t) => n + t.einheiten.reduce((m, x) => m + x.dauer, 0), 0);
  assert.ok(umplanen(E1).eintrag.erholung, "Umplanen allein lässt die Erholung stehen");
  const w = V66.aendern(E1, { art: "erholung_weg" }, ctx); assert.equal(w.fehler || null, null); assert.equal(w.eintrag.erholung, undefined); assert.equal(w.eintrag.erholung_aus.am, ctx.jetzt); const z = umplanen(w.eintrag).eintrag;
  assert.ok(min(z) > min(umplanen(E1).eintrag) + 120, `${min(z)} gegen ${min(umplanen(E1).eintrag)}`); assert.ok(Object.values(z.tage).some((t) => t.einheiten.some((x) => x.vorlage === "rad_lang")));
  assert.deepEqual(z.tage[D(1)].einheiten.map((x) => x.vorlage + x.dauer), a.eintrag.tage[D(1)].einheiten.map((x) => x.vorlage + x.dauer), "gestern bleibt"); assert.deepEqual(z.tage[D(4)], E1.tage[D(4)]);
  assert.match(V66.aendern(z, { art: "erholung_weg" }, ctx).fehler, /keine Erholungswoche/);
  assert.equal(V66.meinPlan({ tage: [0, 1, 2, 3, 4, 5, 6].map((i) => ({ date: D(i), einheiten: [] })) }, z, {}).erholung_aus, true); assert.equal(E1.erholung.ab, D(1), "die Eingabe bleibt unverändert");
});

/* ---------------- ganze Seite ---------------- */
const START = "2026-11-30", W = "2026-12-14", TG = Array.from({ length: 7 }, (_, i) => addDays(W, i));
const seite = async () => { const sim = simulator({ start: START }); vm.runInContext(R("js/v77-ui.js"), sim.win, { filename: "js/v77-ui.js" }); await sim.tage(START, 14); sim.S.tag(W, "07:00"); return sim; };
const minuten = (sim, ab) => TG.slice(ab).reduce((a, d) => a + sim.plan(d).plan.reduce((b, e) => b + (e.sport === "kraft" ? 0 : e.dauer), 0), 0);
test("Seite: nach drei Tagen «vorsichtig» Erholungswoche mit Karte; sobald die Werte normal sind, fragt die Karte; «Wieder normal planen» rechnet den Rest neu, stellt nicht von selbst zurück und lässt sich rückgängig machen", async () => {
  const sim = await seite(), N = sim.win.V74UI, U = sim.win.V66UI, warte = () => new Promise((r) => setTimeout(r, 300));
  const ci = (dd) => (dd <= TG[2] ? { schlaf: 6, muede: 6, muskel: 5, stress: 4 } : { schlaf: 2, muede: 2, muskel: 2, stress: 2 }), K = (d) => sim.S.kontext(V64.montag(d));
  await sim.tage(W, 3, { checkin: ci, ampel: () => "akzeptieren", vorher: async (dd) => { N.erholungKarte(dd, K(dd)); if (dd === TG[2]) await warte(); } }); sim.S.neu();
  assert.equal(sim.win.V64UI.planEintrag(W).erholung.ab, TG[2]);
  assert.equal(N.erholungKarte(TG[2], K(TG[2])), "", "solange die Ampel auf «vorsichtig» steht, keine Mitteilung"); assert.match(N.erholungZeile(W, K(TG[2])), /Erholungswoche seit heute[\s\S]*data-kwerh/);
  await sim.tage(TG[3], 1, { checkin: ci, ampel: () => "akzeptieren" }); sim.S.neu();
  const h = N.erholungKarte(TG[3], K(TG[3])); assert.match(h, /Erholungswoche seit Mittwoch/); assert.match(h, /Deine Werte sind heute wieder normal/); assert.match(h, /data-aa="erhweg"/); assert.match(h, /So lassen/);
  const vor = minuten(sim, 4), text = () => JSON.stringify(TG.map((d) => sim.plan(d).plan.map((e) => e.id + e.dauer))), t0 = text();
  assert.ok(sim.win.V64UI.planEintrag(W).erholung, "beim Zeichnen ändert sich nichts");
  assert.equal(await N.erholungBeenden(W), null); sim.S.neu(); const E = sim.win.V64UI.planEintrag(W);
  assert.equal(E.erholung, undefined); assert.ok(minuten(sim, 4) > vor, `mehr als vorher: ${vor} → ${minuten(sim, 4)}`); assert.equal(N.erholungKarte(TG[3], K(TG[3])), "");
  assert.equal(await U.rueckgaengig(), null); sim.S.neu(); assert.equal(text(), t0); assert.ok(sim.win.V64UI.planEintrag(W).erholung);
});
test("Seite: Erholungswoche der Ampel steht auch im Wochentitel und im Kalender; der Knopf dort nimmt denselben Weg", () => {
  assert.match(R("js/v6-heute.js"), /erholung_ab[^\n]*Erholungswoche/); assert.match(R("js/v66-ui.js"), /V74UI\.erholungBinden\(box\)/); assert.match(R("js/v78-ui.js"), /V74UI\.erholungZeile\(mo, w\.K\)/, "seit V9.99.147 auch in der Kalender-Liste");
  const u = R("js/v74-ui.js"); assert.equal((u.match(/art: "erholung_weg"/g) || []).length, 1, "ein einziger Weg"); assert.match(u, /zeigen: true/, "danach die Ergebnisliste mit «Verwerfen»");
});

/* ---------------- lang-am-tag-1.0 ---------------- */
const w0 = () => ({ stunden: 11, tage: [[], [["lauf_vo2_5x3", 50]], [["rad_locker", 85]], [["rad_vo2_4x5", 60]], [["lauf_locker", 45]], [["rad_lang", 180]], [["lauf_lang", 95]]].map((L, i) => ({ date: D(i), ruhetag: !L.length, einheiten: L.map(([a, b]) => EH(a, b)) })) });
test("Ersatz «locker»: 2 h Skitour ersetzen zuerst die lockeren Rad-Stunden, die lange Ausfahrt bleibt lang; ohne die Wahl wie bisher zuerst die lange", () => {
  const ak = (x) => new Map([[D(4), Object.assign(V77.eintrag(D(4), { art: "skitour", min: 120, zone: "z2" }, "2027-02-07T08:00:00.000Z"), x || {})]]), lang = (w) => Math.max(0, ...w.tage.flatMap((t) => t.einheiten).filter((e) => e.id === "rad_lang").map((e) => e.dauer));
  const summe = (w) => w.tage.reduce((n, t) => n + t.einheiten.reduce((m, e) => m + e.dauer, 0), 0), a = V77.einplanen(w0(), ak(), { ctxE: {} }), b = V77.einplanen(w0(), ak({ statt: "locker" }), { ctxE: {} });
  assert.equal(lang(a), 0); assert.ok(lang(b) >= 140, String(lang(b))); assert.ok(Math.abs(summe(a) - summe(b)) <= 10, "gleich viele Stunden");
});
test("Langen Lauf kürzen, damit er an einen kürzeren Tag passt: höchstens auf 55 %, nie unter 45 min, mit Hinweis; sonst unverändert", () => {
  const w = V77.laufKuerzen(w0(), 60, {}), l = w.tage[6].einheiten[0]; assert.deepEqual([l.id, l.dauer], ["lauf_lang", 60]); assert.match(w.hinweise.join(" "), /Langer Lauf/);
  for (const m of [40, 50, 95, 120, null]) assert.equal(V77.laufKuerzen(w0(), m, {}).tage[6].einheiten[0].dauer, 95, String(m));
});
test("Seite: 4 h 30 Zeit am Donnerstag, 2 h Langlauf am Freitag, Samstag 1 h nur Laufen, Sonntag frei → die lange Ausfahrt steht am Donnerstag, der lange Lauf am Samstag, nichts über der Zeit", async () => {
  const sim = await seite(), U = sim.win.V66UI, V = sim.win.V66, jetzt = () => new sim.win.Date().toISOString(), Z = [[90, ["schwimm"]], [150, null], [150, null], [270, null], [null, null, ["langlauf"], 120], [60, ["lauf"]], [0, []]];
  for (const k of [0, 14, 21]) {
    const T = TG.map((d) => addDays(d, k)); assert.ok(!sim.S.kontext(T[0]).w.erholung, `Woche +${k} ist eine normale Woche`);
    assert.equal(await U.planen(T[0], { vf: Z.map(([m, s, dr, dm], i) => V.vfEintrag({ date: T[i] }, dr ? { min: dm, sport: [], draussen: dr } : { min: m, sport: s }, jetzt())) }), null); sim.S.neu();
    const L = T.map((d) => sim.plan(d).plan), was = JSON.stringify(L.map((x) => x.map((e) => e.id + e.dauer)));
    assert.ok(L[3].some((e) => e.id.startsWith("rad_lang") && e.dauer >= 120), was); assert.ok(L[5].every((e) => e.sport === "lauf" && e.dauer <= 60), was); assert.equal(L[6].length, 0, was);
    assert.ok(L.flat().filter((e) => /^schluessel/.test(e.art) && (e.sport === "rad" || e.sport === "lauf")).length >= 1, "mindestens eine harte Einheit an Land: " + was); L.forEach((x, i) => assert.ok(x.length <= 2, was + i));
  }
});

test("Rückkehr ist sanft: in dieser Woche verlängert «Zeit als Ziel» nichts, auch wenn viel Zeit da ist", () => {
  const roh = [[], [], [["rad_locker", 60]], [["lauf_locker", 40]], [["rad_locker", 60]], [["rad_lang", 150]], []], von = (d) => roh[[0, 1, 2, 3, 4, 5, 6].find((i) => D(i) === d)].map(([a, b]) => EH(a, b));
  const ctx = { heute: D(2), montag: MO, vorschlag: von, roh: von, erholung: () => [], verf: (d) => ({ min: 270, sport: null, quelle: "tag", date: d }), ctxE: {}, o: { phase: "Aufbau" }, jetzt: "2027-02-10T06:00:00.000Z", ziel: { tl: (e) => e.dauer, tlMax: 900, zielMin: 700, minuten: { rad: 600, lauf: 100, schwimm: 0 }, o: {} } };
  const normal = V66.aendern(null, { art: "umplanen" }, ctx).eintrag; assert.ok(normal.verteilung.ziel.laenger.length >= 1, "ohne die Rückkehr wird verlängert");
  const E0 = V66.aendern(null, { art: "erholung" }, Object.assign({}, ctx, { heute: D(1) })).eintrag, E = V66.aendern(V66.aendern(E0, { art: "erholung_weg" }, ctx).eintrag, { art: "umplanen" }, ctx).eintrag;
  assert.equal(E.verteilung.ziel, undefined); assert.ok(E.erholung_aus); assert.match(R("js/v64-ui.js"), /E0\.erholung_aus \?/, "auch der automatische Vorschlag dieser Woche");
});
test("Krafttraining am Tag vor der langen Einheit: 60 min auch dann, wenn die lange Einheit erst beim Verteilen dorthin kommt; ein fester Termin bleibt", () => {
  const V76 = require("../js/v76.js"), w = (auto) => { const k = V76.einheit({ date: D(2), dauer: 90, auto }); return { kraft: { status: "geplant", auto, date: D(2), dauer: 90 }, hinweise: [], tage: [0, 1, 2, 3, 4, 5, 6].map((i) => ({ date: D(i), einheiten: i === 2 ? [EH("rad_vo2", 60), k] : i === 3 ? [EH("rad_lang", 180)] : [] })) }; };
  const k = (x) => x.tage[2].einheiten.find((e) => e.id === "kraft"), a = V76.abstimmen(w(true), {}); assert.equal(k(a).dauer, 60); assert.ok(k(a).kraft_plan); assert.match(a.hinweise.join(" "), /kraft-vor-lang/); assert.equal(k(V76.abstimmen(w(false), {})).dauer, 90);
  const o = w(true); o.tage[3].einheiten = [EH("rad_locker", 60)]; assert.equal(k(V76.abstimmen(o, {})).dauer, 90);
});

/* ---------------- Marke «Geändert» ---------------- */
test("«Plan verwalten»: die Marke «Geändert» ist eine Pille neben dem Titel, kein Balken über die ganze Breite", () => {
  const css = R("css/v6.css"), regel = (css.match(/\.v6-aktionen span\.pe-geaendert[^{]*\{[^}]*\}/) || [""])[0];
  assert.match(regel, /display:\s*inline-block/); assert.match(R("js/v7-ui.js"), /entwurfMarke/);
});
test("Doku und Version", () => {
  assert.equal(V74.VERSIONS.erholungZurueck, "erholung-zurueck-1.0"); assert.equal(V77.VERSIONS.langTag, "lang-am-tag-1.0");
  for (const f of ["CHANGELOG.md", "docs/anleitung/plan.md"]) { assert.match(R(f), /erholung-zurueck-1\.0/, f); assert.match(R(f), /lang-am-tag-1\.0/, f); }
});
