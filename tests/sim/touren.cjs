/* Touren und Alltag in der Woche (V9.99.144, Silas 23.12.2026: «kannst du weitere Szenarien testen und schauen, wie die Seite reagiert bei Langlauf, Wandern, Skitouren»). Erfundener Athlet aus tests/sim/, keine echten Daten.
   geplant(n, seed)  – zufällige Wochen: 1–3 Touren (Skitour, Langlauf, Wandern, Traillauf, 1–7 h) und zufällige Zeiten → Verstösse je Regel
   mitten(n, seed)   – 1–4 Tage gemacht, zum Teil mit spontaner Tour oder ausgelassen, danach eine Tour geplant und alle Vorschläge des Coaches angenommen → Verstösse
   Aufruf mit Tabelle: node tools/touren_szenarien.cjs */
"use strict";
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const { simulator, addDays } = require("./lauf.cjs");
const START = "2026-12-14", M = "2026-12-28", T = Array.from({ length: 7 }, (_, i) => addDays(M, i)), WT = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const AKT = { skitour: { sport: "ski", typ: "Skitouren", tl: 45 }, langlauf: { sport: "ski", typ: "Langl. Freistil", tl: 55 }, wandern: { sport: "wandern", typ: "Wandern", tl: 30 }, trail: { sport: "lauf", typ: "Trailrunning", tl: 62 } };

/** Seite nach zwei gespielten Wochen, Montag früh. */
async function seite() {
  const sim = simulator({ start: START });
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "..", "js", "v77-ui.js"), "utf8"), sim.win, { filename: "js/v77-ui.js" });
  await sim.tage(START, 14); sim.S.tag(M, "07:00"); sim.S.neu();
  return sim;
}
const plan = (sim, d) => sim.plan(d).plan, kurz = (e) => e.id + e.dauer;
const text = (sim, mo) => Array.from({ length: 7 }, (_, i) => addDays(mo || M, i)).map((d, i) => `${WT[i]} ${plan(sim, d).map(kurz).join("+") || "–"}`).join(" | ");
const morgen = (sim, d) => { sim.S.tag(d, "07:00"); sim.D.days = sim.D.days.filter((x) => x.date !== d).concat({ date: d, hrv: 70, rhr: 48, sleepScore: 80 }); sim.S.neu(); };
const jetzt = (sim) => new sim.win.Date().toISOString();
const eintrag = (sim, d, art, min) => sim.win.V66.vfEintrag({ date: d }, { min, sport: [], draussen: [art] }, jetzt(sim));
const zeitEintrag = (sim, d, min) => sim.win.V66.vfEintrag({ date: d }, { min, sport: null }, jetzt(sim));
const planen = async (sim, vf) => { const f = await sim.win.V66UI.planen(M, { vf }); sim.S.neu(); return f; };
/** Tag i mit einer Tour statt des Plans (statt = true) oder zusätzlich. */
async function tour(sim, i, art, min, statt, tss) {
  const q = AKT[art], x = { sport: q.sport, min, tss: tss == null ? Math.round((q.tl * min) / 60) : tss, extra: { typ: q.typ } };
  if (statt) return sim.tage(T[i], 1, { ausfuehren: () => [x] });
  await sim.tage(T[i], 1); sim.aktivitaet(T[i], x.sport, x.min, x.tss, x.extra);
}
const coach = (sim) => sim.win.V83UI.pruefen() || { vorschlaege: [], hinweise: [] };

const zufall = (seed) => { let s = seed || 1; const r = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; return { r, w: (a) => a[Math.floor(r() * a.length)] }; };
const hartL = (V, X) => X.filter((e) => V.hart(e) && (e.sport === "rad" || e.sport === "lauf"));
const lang = (X) => X.some((e) => (e.sport === "rad" && e.art === "lang" && e.dauer >= 150) || (e.id === "lauf_lang" && e.dauer >= 75));
/** Regeln, die immer gelten (fehler), und was nur gezählt wird (hinweis). */
const FEHLER = ["Tour stimmt nicht", "mehr als 2 Einheiten am Tag", "über der Zeit", "zwei harte an Land am Tag", "hart am Tag nach einer Tour ab 2 h", "hart am Tag vor einer Tour ab 3 h", "lang direkt neben einer Tour ab 5 h", "vergangene Tage geändert", "Coach hört nicht auf", "nicht angenommen", "nicht gespeichert"];

async function geplant(n, seed) {
  const { r, w } = zufall(seed), aus = {}, add = (k, t) => (aus[k] = aus[k] || []).push(t);
  for (let q = 0; q < n; q++) {
    const sim = await seite(), V = sim.win.V66, touren = new Map(), tage = [0, 1, 2, 3, 4, 5, 6].map((i) => [r(), i]).sort((a, b) => a[0] - b[0]).map((x) => x[1]), anzahl = w([1, 1, 2, 2, 3]);
    for (let k = 0; k < anzahl; k++) touren.set(tage[k], [w(Object.keys(AKT)), w([60, 90, 120, 150, 180, 240, 300, 360, 420])]);
    const zeit = T.map((d, i) => (i === 0 ? 0 : i > 4 ? w([0, 60, 120, 240, 300]) : w([0, 45, 60, 90, 120, 150, 150, 240]))), vf = [];
    T.forEach((d, i) => { if (touren.has(i)) vf.push(eintrag(sim, d, ...touren.get(i))); else if (r() < 0.5 || i === 0) vf.push(zeitEintrag(sim, d, zeit[i])); else zeit[i] = i > 4 ? 300 : 150; });
    const f = await planen(sim, vf), was = () => `${[...touren].map(([i, [a, m]]) => `${WT[i]} ${a} ${m}`).join(", ")} · Zeit ${zeit.map((m, i) => (touren.has(i) ? "Tour" : m)).join("/")} ⇒ ${text(sim)}`;
    if (f) { add("nicht gespeichert", f + " " + was()); continue; }
    const E = T.map((d) => plan(sim, d)), H = E.map((X) => hartL(V, X).length);
    E.forEach((X, i) => {
      const t = touren.get(i), nach = E[i + 1], vor = E[i - 1];
      if (X.length > 2) add("mehr als 2 Einheiten am Tag", was());
      if (H[i] > 1) add("zwei harte an Land am Tag", was());
      if (i < 6 && H[i] && H[i + 1]) add("zwei harte Tage hintereinander", was());
      if (!t) { if (X.reduce((a, e) => a + e.dauer, 0) > zeit[i]) add("über der Zeit", was()); return; }
      const D = X.filter((e) => e.art === "draussen"); if (D.length !== 1 || D[0].dauer !== t[1] || X.length !== 1) add("Tour stimmt nicht", was());
      if (t[1] >= 120 && nach && H[i + 1]) add("hart am Tag nach einer Tour ab 2 h", was());
      if (t[1] >= 180 && vor && H[i - 1]) add("hart am Tag vor einer Tour ab 3 h", was());
      if (t[1] >= 300 && ((nach && lang(nach)) || (vor && lang(vor)))) add("lang direkt neben einer Tour ab 5 h", was());
    });
    if (!E.some((X) => !X.length)) add("kein freier Tag", was());
    if (!H.some(Boolean)) add("keine harte Einheit", was());
  }
  return aus;
}

async function mitten(n, seed) {
  const { r, w } = zufall(seed), aus = {}, add = (k, t) => (aus[k] = aus[k] || []).push(t); let vorschlaege = 0;
  for (let q = 0; q < n; q++) {
    const sim = await seite(), V = sim.win.V66, k = w([1, 2, 2, 3, 3, 4]), log = [];
    for (let i = 0; i < k; i++) {
      const x = r();
      if (x < 0.35) { const art = w(Object.keys(AKT)), min = w([90, 120, 180, 240, 300]); log.push(`${WT[i]} ${art} ${min} spontan`); await tour(sim, i, art, min, true); }
      else if (x < 0.45) { log.push(`${WT[i]} ausgelassen`); await sim.tage(T[i], 1, { ausfuehren: () => [] }); } else await sim.tage(T[i], 1);
    }
    morgen(sim, T[k]); const vorher = T.slice(0, k).map((d) => plan(sim, d).map(kurz).join("+")); let geplantT = null;
    if (r() < 0.7) { geplantT = [k + Math.floor(r() * (7 - k)), w(Object.keys(AKT)), w([90, 120, 180, 240, 300, 420])]; log.push(`geplant ${WT[geplantT[0]]} ${geplantT[1]} ${geplantT[2]}`); const f = await planen(sim, [eintrag(sim, T[geplantT[0]], geplantT[1], geplantT[2])]); if (f) add("nicht gespeichert", f + " " + log.join(", ")); }
    const schon = new Set();
    for (let g = 0; g < 7; g++) {
      const v = coach(sim).vorschlaege.find((x) => !schon.has(x.id)); if (!v) break;
      schon.add(v.id); vorschlaege++; const o = v.optionen.length > 1 && r() < 0.5 ? 1 : 0, f = await sim.win.V83UI.annehmen(v.id, o); sim.S.neu(); log.push(`[${v.anlass}: ${v.optionen[o].titel}]`);
      if (f) add("nicht angenommen", f + " " + log.join(", "));
    }
    // V9.99.153: nach einem sehr grossen Tag fragt nur die Karte auf der Startseite (grosser-tag-1.0), nicht zusätzlich der Coach → hier auf «Locker planen» tippen
    const N = sim.win.V74UI; if (N && N.grossKarte && N.grossKarte(T[k], sim.S.kontext(M))) { const f = await N.grossPlanen(); sim.S.neu(); vorschlaege++; log.push("[Karte: Locker planen]"); if (f) add("nicht angenommen", f + " " + log.join(", ")); }
    const E = T.map((d) => plan(sim, d)), was = `${log.join(", ")} ⇒ ${text(sim)}`;
    if (schon.size >= 7) add("Coach hört nicht auf", was);
    if (vorher.some((x, i) => x !== E[i].map(kurz).join("+"))) add("vergangene Tage geändert", was);
    E.forEach((X, i) => { if (i < k) return; if (X.length > 2) add("mehr als 2 Einheiten am Tag", was); if (hartL(V, X).length > 1) add("zwei harte an Land am Tag", was); });
    if (geplantT) { const D = E[geplantT[0]].filter((e) => e.art === "draussen"); if (D.length !== 1 || D[0].dauer !== geplantT[2]) add("Tour stimmt nicht", was); }
    const gestern = sim.D.activities.filter((a) => a.date === T[k - 1] && !["schwimm", "kraft"].includes(a.sport)).reduce((a, x) => a + x.dur / 60, 0);
    if (gestern >= 180 && hartL(V, E[k]).length) add("hart am Tag nach einer Tour ab 2 h", was);
  }
  return Object.assign(aus, { vorschlaege });
}
module.exports = { seite, plan, text, morgen, eintrag, zeitEintrag, planen, tour, coach, geplant, mitten, FEHLER, AKT, M, T, WT, START, addDays };
