/* V9.99.138 tausch-vor-streichen-1.0 (Punkt 408, Plan-Prüfung 21.12.2026, 1.4): bevor eine Einheit entfällt, macht eine andere auf einem anderen Tag Platz. Alles erfunden. */
"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const V64 = require("../js/v64.js"), V66 = require("../js/v66.js"), V76 = require("../js/v76.js"), V75 = require("../js/v75.js");
const MO = "2027-01-11", add = (d, n) => V64.addDays(d, n), TG = [0, 1, 2, 3, 4, 5, 6].map((i) => add(MO, i));
const E = (id, d) => V64.einheit(id, { d, phase: "Aufbau", css_s: 125 });
const woche = (P) => TG.map((date, i) => ({ date, wt: i + 1, ruhetag: !(P[i] || []).length, einheiten: (P[i] || []).map(([id, d]) => E(id, d)) }));
const verf = (L) => (d) => { const x = L[TG.indexOf(d)]; return x == null ? null : Array.isArray(x) ? { min: x[0], sport: x[1] ? x[1].map((k) => ({ s: "schwimm", r: "rad", l: "lauf" })[k]) : null, quelle: "tag" } : { min: x, sport: x ? null : [], quelle: "tag" }; };
const plan = (r) => r.tage.map((t) => t.einheiten.map((e) => e.id).join("+"));
const land = (e) => e.sport === "rad" || e.sport === "lauf", hart = (e) => V66.hart(e) && land(e), lang = (e) => e.art === "lang" && land(e);

test("Fall aus der Prüfung: der Tag nur für Schwimmen bleibt nicht leer, während der Lauf keinen Platz hat – CSS weicht dorthin, der Lauf bleibt", () => {
  const W = woche({ 0: [["lauf_locker", 45]], 1: [["rad_locker", 60]], 3: [["schwimm_css", 45], ["rad_vo2", 60]], 5: [["rad_lang", 180]], 6: [["lauf_lang", 80]] });
  const v = verf([0, [60, ["r"]], 0, 110, [150, ["s"]], [180, ["r"]], [90, ["l"]]]);
  const alt = V66.verteilen(W, v, { ohnePlatz: true }), neu = V66.verteilen(W, v, {});
  assert.ok(alt.protokoll.weg.length >= 1 && !alt.tage[4].einheiten.length, "Ausgangslage: etwas entfällt, der Freitag ist leer");
  assert.equal(neu.protokoll.weg.length, 0, JSON.stringify(plan(neu))); assert.deepEqual(plan(neu)[4], "schwimm_css"); assert.ok(neu.tage[3].einheiten.some((e) => e.id === "lauf_locker") && neu.tage[3].einheiten.some((e) => e.id === "rad_vo2"));
  const txt = V66.verteilText(neu.protokoll).join(" | "); assert.match(txt, /auf Fr verschoben \(Platz für «Lauf locker»\)/, txt); assert.match(txt, /«Lauf locker» von Mo auf Do verschoben/);
});
test("Eine lange Ausfahrt entfällt nicht, wenn der lange Lauf auf den anderen Tag passt", () => {
  const W = woche({ 5: [["rad_lang", 200]], 6: [["lauf_lang", 85]] }), v = verf([0, 0, 0, 0, 0, [90, ["l"]], 210]);
  const L = V66.verteilen(woche({ 6: [["rad_lang", 200], ["lauf_lang", 85]] }), v, {});
  assert.equal(L.protokoll.weg.length, 0); assert.deepEqual(plan(L).slice(5), ["lauf_lang", "rad_lang"]); assert.equal(V66.verteilen(W, v, {}).protokoll.weg.length, 0);
});
test("Für eine lockere Einheit wandern keine harten oder langen Einheiten an Land; heute, Gesperrtes und Eigenes bewegt sich nie", () => {
  const W = woche({ 1: [["rad_vo2", 60]], 3: [["schwimm_locker", 40]], 5: [["schwimm_css", 40]] }), v = verf([0, 60, [60, ["r"]], 0, 0, 40, 0]);
  const r = V66.verteilen(W, v, {}); assert.deepEqual(plan(r).slice(1, 3), ["rad_vo2", ""], "VO2max bleibt am Dienstag"); assert.equal(r.protokoll.weg.length, 1);
  const css = { 0: [["lauf_locker", 45]], 3: [["schwimm_css", 45], ["rad_vo2", 60]] }, v2 = verf([0, 0, 0, 110, [150, ["s"]], 0, 0]);
  assert.equal(V66.verteilen(woche(css), v2, {}).protokoll.weg.length, 0);
  assert.equal(V66.verteilen(woche(css), v2, { heute: add(MO, 3) }).protokoll.platz.length, 0, "Donnerstag ist heute: nichts weicht mehr");
  const G = woche(css); G[3].einheiten[0].gesperrt = true; const g = V66.verteilen(G, v2, {}); assert.ok(g.tage[3].einheiten.some((e) => e.id === "schwimm_css")); assert.equal(g.protokoll.platz.length, 0);
});
test("Der letzte ganz freie Tag bleibt frei", () => {
  const voll = { 0: [["schwimm_locker", 40]], 1: [["rad_vo2", 60]], 2: [["lauf_locker", 45], ["schwimm_css", 40]], 3: [["lauf_vo2", 50]], 5: [["rad_lang", 180]], 6: [["lauf_lang", 80], ["rad_locker", 40]] };
  const v = verf([40, 60, 85, 50, 60, 180, 80]), r = V66.verteilen(woche(voll), v, {});
  assert.ok(r.tage.some((t) => !t.einheiten.length) || V66.verteilen(woche(voll), v, { ohnePlatz: true }).tage.every((t) => t.einheiten.length), JSON.stringify(plan(r)));
});

test("Streutest über 600 erfundene Wochen: nie entfällt mehr als ohne Tausch, alle Regeln gelten, nichts verschwindet still, zweimal gerechnet ist gleich", () => {
  let s = +(process.env.SAAT || 20271); const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }, pick = (L) => L[Math.floor(rnd() * L.length)];
  const NUR = [["s"], ["r"], ["l"], ["s", "l"], ["r", "l"], ["s", "r"], null, null, null, null], ALLE = { rad_locker: [60, 90], rad_z1: [60], rad_vo2: [60], rad_lang: [180, 210], lauf_locker: [40, 45], lauf_vo2: [50], lauf_lang: [80, 90], schwimm_locker: [40, 45], schwimm_css: [40, 45] };
  let weg0 = 0, weg1 = 0, tausche = 0, kr0 = 0, kr1 = 0;
  for (let k = 0; k < +(process.env.WOCHEN || 600); k++) {
    const P = {}; const setz = (id, tage) => { const i = pick(tage), L = P[i] || (P[i] = []); L.push([id, pick(ALLE[id])]); };
    setz("rad_vo2", [1, 2]); setz("lauf_vo2", [3, 4]); setz("schwimm_css", [2, 3]); setz("rad_lang", [5]); setz("lauf_lang", [6]); setz("schwimm_locker", [0, 1, 6]); if (rnd() < 0.8) setz("lauf_locker", [0, 2, 4]); if (rnd() < 0.7) setz(pick(["rad_locker", "rad_z1"]), [0, 3, 6]);
    const L = TG.map((_, i) => (rnd() < 0.15 ? 0 : [pick(i < 5 ? [45, 60, 75, 90, 120, 150] : [90, 150, 240, 300]), pick(NUR)])), v = verf(L), W = woche(P), txt = () => `Woche ${k}: ${JSON.stringify(P)} | ${JSON.stringify(L)}`;
    const heute = rnd() < 0.3 ? TG[Math.floor(rnd() * 5)] : null, opt = heute ? { heute } : {};
    const a = V66.verteilen(W, v, Object.assign({ ohnePlatz: true }, opt)), b = V66.verteilen(W, v, opt); weg0 += a.protokoll.weg.length; weg1 += b.protokoll.weg.length; tausche += b.protokoll.platz.length;
    assert.ok(b.protokoll.weg.length <= a.protokoll.weg.length, `mehr entfällt – ${txt()}`);
    assert.deepEqual(plan(V66.verteilen(W, v, opt)), plan(b), "gleich gerechnet");
    if (!b.protokoll.platz.length) assert.deepEqual(plan(a), plan(b), `ohne Tausch ändert sich nichts – ${txt()}`);
    const nachb = (r) => r.tage.slice(1).filter((t, i) => t.einheiten.some(hart) && r.tage[i].einheiten.some(hart)).length; assert.ok(nachb(b) <= nachb(a), `harte Tage hintereinander – ${txt()}`);
    const zahl = (r, f) => r.tage.reduce((m, t) => m + t.einheiten.filter(f).length, 0); assert.ok(zahl(b, hart) >= zahl(a, hart) && zahl(b, (e) => e.art === "lang") >= zahl(a, (e) => e.art === "lang"), `weniger harte oder lange Einheiten – ${txt()} | ${plan(a)} | ${plan(b)}`);
    if (a.tage.some((t) => !t.einheiten.length)) assert.ok(b.tage.some((t) => !t.einheiten.length), `kein freier Tag mehr – ${txt()}`);
    b.tage.forEach((t, i) => {
      const X = t.einheiten, wo = `${txt()} | ${plan(b)}`, sp = Array.isArray(L[i]) ? L[i][1] : null, min = Array.isArray(L[i]) ? L[i][0] : L[i];
      if (heute && t.date <= heute) assert.deepEqual(plan(a)[i], plan(b)[i], `bis heute ändert der Tausch nichts – ${wo}`);
      if (!b.protokoll.platz.length) return;
      assert.ok(X.length <= 2, `mehr als 2 – ${wo}`); assert.ok(X.filter((e) => e.sport === "schwimm").length <= 1, `zweimal Schwimmen – ${wo}`); assert.ok(!(X.some(hart) && X.some(lang)), `hart und lang – ${wo}`); assert.ok(X.filter(hart).length <= 1 || a.tage[i].einheiten.filter(hart).length > 1, `zwei harte – ${wo}`);
      assert.ok(X.reduce((n, e) => n + e.dauer, 0) <= min, `über der Zeit – ${wo}`); if (sp) for (const e of X) assert.ok(sp.includes({ schwimm: "s", rad: "r", lauf: "l" }[e.sport]), `Sportart – ${wo}`);
      if (i < 5) { const S = (r) => [0, 1, 2].every((q) => r.tage[i + q].einheiten.some((e) => e.sport === "schwimm")); assert.ok(!S(b) || S(a), `drei Tage Schwimmen – ${wo}`); }
    });
    // Buchhaltung: jede Einheit steht im Plan oder in den Meldungen (weg, umbenannt, zusammengelegt, eingebaut)
    const n = W.reduce((m, t) => m + t.einheiten.length, 0), da = b.tage.reduce((m, t) => m + t.einheiten.length, 0); assert.equal(da + b.protokoll.weg.length + b.protokoll.zusammen.length, n, `Einheit still verschwunden – ${txt()} | ${plan(b)}`);
    for (const x of b.protokoll.verschoben) assert.ok(b.tage.find((t) => t.date === x.nach).einheiten.some((e) => e.titel === x.titel) || b.protokoll.hinweise.some((h) => h.includes(`«${x.titel}»`)), `Meldung «${x.titel}» auf ${x.nach} stimmt nicht – ${txt()} | ${plan(b)}`);
    for (const x of b.protokoll.gekuerzt) if (!x.umbenannt) assert.ok(b.tage.find((t) => t.date === x.date).einheiten.some((e) => e.dauer === x.nach), `gekürzt am falschen Tag – ${txt()}`);
    const kraft = (r) => { const K = V76.einplanen({ tage: r.tage }, V75.einstellungen([V75.eintrag("pe-kraft", { aktiv: true, modus: "auto", tage: [1, 2, 3, 4, 5, 6, 7], wt: null, uhrzeit: "18:00", dauer: 60, notiz: null }, "2026-11-01T00:00:00Z", null)], [], {}), {}); return K.tage.some((t) => t.einheiten.some((e) => e.sport === "kraft")) ? 1 : 0; };
    kr0 += kraft(a); kr1 += kraft(b);
  }
  assert.ok(tausche > 60, `Tausche: ${tausche}`); assert.ok(weg1 < 0.9 * weg0, `weniger entfällt: ${weg0} → ${weg1}`); assert.ok(kr1 >= 0.98 * kr0, `Krafttage: ${kr0} → ${kr1}`);
  if (process.env.ZEIG) console.log(`weg ${weg0} → ${weg1}, Tausche ${tausche}, Krafttage ${kr0} → ${kr1}`);
});
