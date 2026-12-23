/* V9.99.145 (Silas 23.12.2026: «die Tour muss in der Wochenbilanz mitzählen, es muss irgendwo einen Trainingsscore geben, und anhand dessen muss auch beurteilt werden / hat eine lange Skitour am Wochenende Einfluss auf die
   folgenden Wochen? / was passiert, wenn ich eine Woche keine Intervalle mache?»). Befunde mit erfundenen Daten: Skitouren fehlten in Fitness je Sportart und Vorgaben, darum plante die Seite nach einem grossen Wochenende rund
   1 h weniger statt gleich viel; der Coach urteilte nach Minuten; zwei Tage mit je 5 h Skitour galten nicht als gross. Alles erfunden. */
"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const FK = require("../js/formkurve.js"), AN = require("../js/analyse.js"), V6 = require("../js/v6.js"), V66 = require("../js/v66.js"), V7 = require("../js/v7.js"), V75 = require("../js/v75.js"), V83 = require("../js/v83.js"), WARUM = require("../js/warum.js"), PV = require("../js/planvergleich-ui.js"), S = require("./sim/touren.cjs");
const { M, T, START } = S, H = (h) => h * 60, R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8"), D = (n) => FK.addDays("2026-12-28", n), EH = (id, dauer) => V66.einheit({ vorlage: id, dauer, quelle: "vorschlag" }, { phase: "Aufbau", css_s: 120 });
const ski = (min, tss, typ) => ({ sport: "ski", typ: typ || "Skitouren", min, tss }), anlass = (C, a) => C.vorschlaege.filter((v) => v.anlass === a);

test("touren-zaehlen-1.0: eine Regel, was eine Tour ist, mit Last aus dem Puls, sonst nach Art und Dauer; Stunden nach Last nie mehr als die echte Dauer", () => {
  assert.deepEqual([ski(60, 1), ski(60, 1, "Langlauf"), { sport: "wandern", typ: "Wandern" }, { art: "draussen", id: "skitour", sport: "rad" }, ski(60, 1, "Skifahren"), { sport: "wandern", typ: "Gehen" }, { sport: "rad" }, null].map((a) => FK.tourArt(a)), ["skitour", "langlauf", "wandern", "skitour", "piste", null, null, null]);
  const a = (h, tss, typ) => ({ date: M, sport: "ski", typ: typ || "Skitouren", mv: h * 3600, dur: h * 3600, tss });
  assert.equal(FK.tourLast(a(4, 220)), 220); assert.equal(Math.round(FK.tourLast(a(2, null))), 90, "ohne Puls: 45 TL pro Stunde"); assert.equal(FK.tourStunden(a(4, 150)), 3); assert.equal(FK.tourStunden(a(2, 300)), 2); assert.equal(FK.tourStunden(a(4, 200, "Skifahren")), 0);
  const w = AN.wochenIst([a(4, 150), { date: M, sport: "rad", mv: 3600, tss: 50 }], M, D(6)).get(M); assert.deepEqual([w.rad, w.tour, w.tourH], [1, 3, 4]);
  const f = (x) => V75.fitness(x, D(1)).rad; assert.ok(f([{ date: M, sport: "rad", tss: 50 }, a(4, 220)]) > f([{ date: M, sport: "rad", tss: 50 }]) + 4, "Touren heben die Basis fürs Rad"); assert.equal(FK.VERSIONS.tourenZaehlen, "touren-zaehlen-1.0");
});
test("bilanz-last-1.0: die Woche wird nach Trainingslast verglichen; Kraft zählt nicht, ohne Last wird geschätzt, Langlauf füllt zuerst das fehlende Laufen", () => {
  const B = (plan, ist, tl) => V83.bilanz([{ date: M, plan, ist }], tl ? { tl } : null).tl, je = (e) => ({ rad_locker: 50, lauf_locker: 60, skitour: 180 })[e.id];
  const b = B([EH("rad_locker", 60), EH("lauf_locker", 60)], [{ sport: "rad", min: 60, tss: 55 }, ski(H(4), 210)], je); assert.deepEqual([b.plan, b.ist, b.je.plan.rad, b.je.ist.rad, b.je.ist.lauf || 0], [110, 265, 50, 265, 0]);
  const l = B([EH("lauf_locker", 60)], [ski(H(2), 110, "Langlauf")], je); assert.deepEqual([l.plan, l.ist, l.je.ist.lauf, l.je.ist.rad], [60, 110, 60, 50]);
  const o = B([], [{ sport: "rad", min: 60 }]); assert.equal(o.ist, 48, "ohne TL geschätzt"); assert.deepEqual(B([{ sport: "kraft", dauer: 90 }], [{ sport: "kraft", min: 90, tss: 60 }], () => 60), { plan: 0, ist: 0, je: { plan: {}, ist: {} } });
});
test("Seite: gleiche Dauer, andere Last – nach 4 h strenger Skitour fragt der Coach wegen der langen Ausfahrt und nennt die TL, nach 4 h ruhiger Wanderung nicht; Home, Kalender und Wochenstunden zählen die Tour", async () => {
  const s = await S.seite(); await s.tage(M, 2); await S.tour(s, 2, "skitour", H(4), true, 230); S.morgen(s, T[3]); const u = anlass(S.coach(s), "ueberschuss")[0]; assert.ok(u, S.text(s)); assert.match(u.grund.join(" "), /Trainingslast liegt diese Woche mit der Tour bei \d+ TL statt \d+: \d+ mehr/);
  const w = s.win.V83UI.wochenlast(); assert.equal(w.tour, "Skitour"); assert.ok(w.ist >= 230 && w.bis.ist === w.ist && w.woche > w.bis.plan && w.bis.ist - w.bis.plan > 100, JSON.stringify(w));
  const t = await S.seite(); await t.tage(M, 2); await S.tour(t, 2, "wandern", H(4), true, 75); S.morgen(t, T[3]); assert.equal(anlass(S.coach(t), "ueberschuss").length, 0, "ruhige Wanderung: kaum mehr Last als geplant"); assert.equal(anlass(S.coach(t), "umfang").length, 0);
  assert.equal(V6.woche([{ date: M, sport: "ski", typ: "Skitouren", mv: 7200 }], [{ date: D(3), sport: "rad", dur_s: 3600, e: { art: "draussen", id: "skitour", sport: "ski" } }], D(1), (p) => p.dur_s, { zaehlt: V6.zaehltStunden, sek: V6.stundenSek }).s_ist, 7200);
  assert.match(R("js/v6-heute.js"), /wl-last[\s\S]{0,200}Trainingslast<\/span>/); assert.match(R("js/v66-ui.js"), /ist = alle\.filter\(\(a\) => V6\(\)\.zaehltStunden\(a\)\)/);
});
test("Planvergleich: Touren in eigener Zeile und in den Stunden, wenn Mein Plan gilt; gegen den Enduco-Plan bleiben sie ausserhalb", () => {
  const soll = (h) => [{ date: M, sport: "rad", dauer_s: 7200, zonen: null, herkunft: h }], ist = [{ date: M, sport: "rad", netto_s: 7200 }, { date: D(1), sport: "ski", netto_s: 10800, tour: true }, { date: D(2), sport: "ski", netto_s: 3600 }];
  const a = V7.woche(soll("mein"), ist, { mo: M, heute: D(8) }), b = V7.woche(soll("kalender"), ist, { mo: M, heute: D(8) });
  assert.deepEqual([a.ist.stunden, a.je.touren.ist, a.je.andere.ist, b.ist.stunden, b.mitTouren], [18000, 10800, 3600, 7200, false]);
  const n = { schwimm: "S", rad: "R", lauf: "L" }; assert.deepEqual([PV.sportZeilen(a, n, {}).map((z) => z.name), PV.sportZeilen(b, n, {}).map((z) => z.name)], [["S", "R", "L", "Touren"], ["S", "R", "L"]]);
});
test("zwei-grosse-1.0: zwei Tage hintereinander mit zusammen 9 h oder TL 450 gelten vom zweiten Tag an als gross; ein übliches Wochenende nicht", () => {
  const a = (n, h, tss) => ({ date: D(n), sport: "ski", typ: "Skitouren", dur: h * 3600, mv: h * 3600, tss }), f = (L, r) => V66.grosserTag({ heute: D(2), aktivitaeten: L, rennen: r || [] });
  const g = f([a(0, 5, 225), a(1, 5, 225)]); assert.deepEqual([g.tag, g.stufe, g.bis, g.h, g.tl, g.zwei], [D(1), "gross", D(3), 10, 450, true]); assert.equal(f([a(0, 4, 200), a(1, 2, 130)]), null, "4 h und 2 h"); assert.equal(f([a(0, 5.9, 200), a(1, 1, 60)]), null, "zweiter Tag kurz");
  assert.equal(f([a(-1, 5, 225), a(1, 5, 225)]), null, "ein freier Tag dazwischen"); assert.equal(f([a(0, 5, 225), a(1, 5, 225)], [{ date: D(0), prio: "A" }]), null, "Renntag"); const e = f([a(0, 5, 225), a(1, 6, 290)]); assert.deepEqual([e.h, e.zwei], [6, undefined]);
});
/* Folgewochen: zwei Wochen wie geplant, dann eine besondere, danach die nächste und übernächste Woche ansehen. */
const folge = async (woche) => {
  const s = await S.seite(); await woche(s); const mo = FK.addDays(M, 7), aus = [];
  S.morgen(s, mo);
  for (const m of [mo, FK.addDays(mo, 7)]) { const k = s.S.kontext(m), E = Array.from({ length: 7 }, (_, i) => s.plan(FK.addDays(m, i)).plan).flat(); aus.push({ ziel: k.w.stunden, hart: E.filter((e) => V66.hart(e) && (e.sport === "rad" || e.sport === "lauf")).length, h: k.w.hinweise.join(" | "), erholung: k.w.erholung, E }); }
  return aus;
};
test("Folgewochen: nach einem Wochenende mit zweimal 5 h Skitour ist das Ziel nicht kleiner als sonst, die nächste Woche steigt nicht weiter und sagt warum, danach darf es mehr sein", async () => {
  const n = await folge((s) => s.tage(M, 7)), g = await folge(async (s) => { await s.tage(M, 5); await S.tour(s, 5, "skitour", H(5), true, 225); await S.tour(s, 6, "skitour", H(5), true, 225); });
  assert.ok(g[0].ziel >= n[0].ziel && g[1].ziel >= n[1].ziel, JSON.stringify([n, g].map((x) => x.map((y) => [y.ziel, y.erholung])))); assert.ok(g[0].ziel <= g[1].ziel || g[1].erholung);
  if (/deutlich grösser als sonst/.test(g[0].h)) assert.match(g[0].h, /Letzte Woche war mit \d+ TL deutlich grösser als sonst \(Ø \d+\): der Umfang steigt diese Woche noch nicht/);
});
test("nach-grosser-woche-1.0: ab 1,3-mal dem Schnitt der vier Wochen davor; Krafttraining und wenig Training zählen nicht", () => {
  const L = (letzte, sonst) => [1, 2, 3, 4, 5].map((k) => ({ date: D(-7 * k + 2), sport: "rad", tss: k === 1 ? letzte : sonst })), f = (l, s, x) => V75.grosseVorwoche(L(l, s).concat(x || []), D(0));
  assert.deepEqual(f(520, 400), { tl: 520, schnitt: 400 }); assert.equal(f(519, 400), null); assert.equal(f(300, 100), null, "kaum Training davor"); assert.equal(V75.grosseVorwoche(null, D(0)), null);
  assert.deepEqual(f(400, 400, [{ date: D(-1), sport: "ski", typ: "Skitouren", tss: 200 }]), { tl: 600, schnitt: 400 }, "die Tour zählt, der Sonntag gehört zur Vorwoche"); assert.match(R("js/v64-ui.js"), /nachGrosserWoche = G; stunden = hv/);
});
test("intervall-pause-1.0: eine Woche ohne harte Einheit verdoppelt nichts – die nächste hat höchstens zwei an Land und gleich viele Stunden; «Warum?» sagt, dass nichts nachzuholen ist", async () => {
  const n = await folge((s) => s.tage(M, 7)), o = await folge((s) => s.tage(M, 7, { ausfuehren: (d, L) => L.filter((e) => e.sport !== "kraft").map((e) => ({ sport: e.sport, min: e.dauer, tss: Math.round(e.dauer * 0.75) })) }));
  assert.ok(o[0].hart <= 2 && o[1].hart <= 2, JSON.stringify(o.map((x) => x.hart))); assert.ok(Math.abs(o[0].ziel - n[0].ziel) <= 1, `${o[0].ziel} statt ${n[0].ziel}`);
  const w = { phase: "Aufbau", tage: T.map((date, i) => ({ date, einheiten: i === 1 || i === 3 ? [Object.assign(EH("rad_vo2_4x5", 60), { uid: "u" + i })] : [] })) }, g = (i, letzteHart) => WARUM.gruende(w.tage[i].einheiten[0], { ds: T[i], w, letzteHart }).tag.map((x) => x.text).join(" ");
  assert.match(g(1, D(-12)), /13 Tage zurück\. Nachholen musst du nichts: Es geht mit der normalen Menge weiter\./); assert.doesNotMatch(g(1, D(-12)), /unteren Rand/); assert.match(g(1, D(-25)), /26 Tage zurück[\s\S]*unteren Rand/);
  assert.doesNotMatch(g(1, D(-6)), /Nachholen/); assert.doesNotMatch(g(3, D(-12)), /Nachholen/, "am Dienstag steht schon eine harte"); assert.doesNotMatch(g(1, null), /Nachholen/);
});
