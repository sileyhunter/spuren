/* Ganze Trainingsmonate durchspielen (V9.99.146, Silas 23.12.2026: «kannst du noch weitere Fehler finden? indem du verschiedene Szenarien durchspielst»). Erfundener Athlet, zufällige Ereignisse über mehrere Wochen:
   Zeit ändern, verschieben, löschen und rückgängig, Dauer, hinzufügen, Tour, sperren, «Neu», krank und wieder aktiv, umplanen, Check-in, Ampel, Coach annehmen und zurückholen, ausgelassen, kürzer, spontane Tour.
   Nach jedem Ereignis werden die Regeln geprüft. FEHLER = darf nie vorkommen; alles andere sind Hinweise (Eigenes, gesperrte Tage, Rennwoche). Keine echten Daten.
   Aufruf: node tools/monate_szenarien.cjs <von> <bis> [Wochen] [Häufigkeit] [--verlauf]; mit SPUR=1 jedes Ereignis mit Woche davor und danach. */
"use strict";
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm"), R = path.join(__dirname, "..", "..");
const { simulator, addDays, wochentag } = require("./lauf.cjs"), PR = require("./plan-regeln.cjs"), { AKT } = require("./touren.cjs");
const zufall = (seed) => { let a = (seed * 2654435761) >>> 0; const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; return { r, w: (L) => L[Math.floor(r() * L.length)] }; };
const RENNEN = [
  [{ name: "Halb (Sim)", short: "Halb", date: "2027-05-30", prio: "A", klasse: "halb" }],
  [{ name: "Halb (Sim)", short: "Halb", date: "2027-05-30", prio: "B", klasse: "halb" }, { name: "Lang (Sim)", short: "Lang", date: "2027-08-22", prio: "A", klasse: "lang" }],
  [{ name: "Lauf (Sim)", short: "Lauf", date: "2027-02-07", prio: "C", klasse: "hm" }, { name: "Halb (Sim)", short: "Halb", date: "2027-04-25", prio: "A", klasse: "halb" }],
];
const STARTS = ["2026-12-14", "2026-12-21", "2027-01-25", "2027-03-08", "2027-04-05"];
const kurz = (e) => `${e.id}${e.dauer}`, tagT = (E) => E.map(kurz).join("+") || "–";
const WT = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const F = new Map(); let AKTIV = null;
const fund = (k, t) => { if (!F.has(k)) F.set(k, []); F.get(k).push(`[${AKTIV}] ${t}`); };
const HINWEIS = /^(Hinweis:|abgelehnt: Dauer)/, fehler = () => [...F].filter(([k]) => !HINWEIS.test(k));
const schlecht = (t) => /undefined|NaN|null|\[object|Infinity|− ?0 |-0 min/.test(String(t));

async function lauf(seed, wochen, haeufig) {
  AKTIV = "s" + seed; const { r, w } = zufall(seed), start = w(STARTS), D = PR.athletPQ({ start, seed: seed + 1, rennen: w(RENNEN) });
  if (r() < 0.5) for (const v of D.plan_verfuegbarkeit) if (v.wt >= 2 && v.wt <= 5) v.min = w([60, 90, 120, 150]);
  if (r() < 0.3) for (const v of D.plan_verfuegbarkeit) if (v.wt === 1) v.min = 60;
  const einst = []; if (r() < 0.4) einst.push({ id: "pe-kraft", modus: "auto", tage: [2, 3, 4, 5], dauer: 45, anzahl: 1 });
  let sim; try { sim = simulator({ D, start, einstellungen: einst.filter((e) => false) }); } catch (e) { fund("Absturz Start", e.stack.slice(0, 300)); return; }
  vm.runInContext(fs.readFileSync(path.join(R, "js/v77-ui.js"), "utf8"), sim.win, { filename: "js/v77-ui.js" });
  const err0 = sim.win.console.error; let letzte = ""; sim.win.console.error = (...a) => { fund("console.error", letzte + " " + a.map((x) => (x && x.stack ? x.stack.split("\n").slice(0, 3).join(" ") : String(x))).join(" ").slice(0, 400)); };
  const U = sim.win.V66UI, V = sim.win.V66, C3 = sim.win.V83UI, mont = (d) => sim.S.montag(d), plan = (d) => sim.plan(d).plan, istH = (e) => V.hart(e) && (e.sport === "rad" || e.sport === "lauf");
  const lang = (e) => e.art === "lang" && ((e.sport === "rad" && e.dauer >= 150) || (e.sport === "lauf" && e.dauer >= 75));
  const woche = (mo) => Array.from({ length: 7 }, (_, i) => addDays(mo, i)), text = (mo) => woche(mo).map((d, i) => `${WT[i]} ${tagT(plan(d))}`).join(" | ");
  const hand = new Set(), gemacht = new Map(), verlauf = [], ereignisse = []; let krankBis = null, krankAb = null; const anker = (d) => { const E = sim.win.V64UI.planEintrag(mont(d)), t = E && E.tage && E.tage[d]; return !!t && Array.isArray(t.einheiten) && t.einheiten.some((x) => V.istAnker(x)); };
  const halten = async () => { if (U.wocheFesthalten) { const f = await U.wocheFesthalten(); if (f) fund("Festhalten ging nicht", f); sim.S.neu(); } };
  const pruefeTage = (von, was) => {                                                     // Regeln über die nächsten Tage
    for (let i = 0; i < 14; i++) {
      const d = addDays(von, i), P = sim.plan(d); if (!P.K || !P.K.w) { fund("Woche fehlt", `${d} ${was}`); return; }
      const E = P.plan.filter((e) => e.art !== "mobility"), t = P.tPlan, eigen = hand.has(d) || E.some((e) => (e.quelle && e.quelle !== "vorschlag") || e.gesperrt) || (t && t.gesperrt) || anker(d), wo = `${d} ${WT[wochentag(d) - 1]} [${tagT(E)}] nach «${was}» · ${text(mont(d))}`;
      for (const e of E) if (!(e.dauer > 0) || !Number.isFinite(e.dauer)) fund("Dauer ungültig", wo);
      const kop = E.some((e) => e.sport === "rad") && E.some((e) => e.art === "koppel") ? 1 : 0; if (!kop && !eigen && E.some((e) => e.art === "koppel")) fund("Koppellauf ohne Ausfahrt", wo); if (E.length - kop > 2 && !eigen) fund("mehr als 2 Einheiten", wo);
      if (!eigen) { const Rd = E.filter((e) => e.sport === "rad"), La = E.filter((e) => e.sport === "lauf" && e.art !== "koppel"); if (Rd.length > 1) fund("zwei Rad-Einheiten am Tag", wo); if (La.length > 1) fund(La.reduce((n, e) => n + e.dauer, 0) <= 90 ? "Hinweis: zwei kurze Läufe am Tag" : "zwei Läufe am Tag", wo); if (E.some((e) => e.id.startsWith("rad_lang") && e.dauer >= 150) && E.some((e) => e.id.startsWith("lauf_lang") && e.dauer >= 75)) fund("lange Ausfahrt und langer Lauf am Tag", wo); if (E.filter((e) => e.sport === "schwimm").length > 1) fund("zweimal Schwimmen am Tag", wo); } if (E.filter(istH).length > 1) fund(eigen ? "Hinweis: zwei harte (mit Eigenem)" : "zwei harte an Land am Tag", wo);
      if (E.some(istH) && E.some((e) => lang(e) && !istH(e))) fund(eigen ? "Hinweis: hart und lang (mit Eigenem)" : "hart und lang am Tag", wo);
      const v = P.K.verf ? P.K.verf(d) : null, S = E.filter((e) => ["rad", "lauf", "schwimm"].includes(e.sport) && e.art !== "draussen").reduce((n, e) => n + e.dauer, 0);
      if (!eigen && v && typeof v.min === "number" && S > v.min + 5 && !(t && t.rennen) && !E.some((e) => e.art === "kurs")) fund(P.K.w.taper || P.K.w.tage.some((x) => x.rennen) ? "Hinweis: Taper oder Rennwoche über der Zeit" : "über der Zeit", `${S} > ${v.min} ${wo}`);
      if (krankBis && d <= krankBis && S > 0 && !eigen) fund("Training trotz Status krank", wo);
    }
    for (const mo of [mont(von), addDays(mont(von), 7)]) { const K = sim.S.kontext(mo); for (const h of (K && K.w && K.w.hinweise) || []) if (schlecht(h)) fund("Text kaputt", h); }
  };
  const vergangen = (mo, h) => woche(mo).filter((d) => d < h).map((d) => tagT(plan(d))).join("|");
  const tu = async (was, f, danach) => {                                                  // Ereignis mit Vorher/Nachher
    const h = sim.S.heute(), mo = mont(h), vor = vergangen(mo, h); letzte = `${h} ${was}`; let e; try { e = await f(); } catch (x) { fund("Absturz", `${letzte}: ${x.stack.split("\n").slice(0, 4).join(" ")}`); return "Absturz"; }
    sim.S.neu(); ereignisse.push(letzte + (e ? ` ✗ ${e}` : "")); if (process.env.SPUR) console.log(letzte + (e ? " ✗ " + e : "") + "\n     " + text(mo) + "\n     " + text(addDays(mo, 7))); if (e) { fund("abgelehnt: " + String(e).replace(/«[^»]*»|\d+/g, "…").slice(0, 90), letzte); return e; }
    if (vergangen(mo, h) !== vor) fund("vergangene Tage geändert", `${letzte}: ${vor} → ${vergangen(mo, h)}`);
    if (danach) danach(); pruefeTage(h, was); return null;
  };
  const B = U.bericht ? () => U.bericht() : () => null;
  for (let q = 0; q < wochen; q++) for (let i = 0; i < 7; i++) {
    const d = addDays(start, 7 * q + i); letzte = d + " Tag"; const mo = mont(d);
    const vorher = async () => {
      if (krankBis && d > krankBis) { krankBis = null; await tu("wieder aktiv", async () => { await halten(); await sim.S.inbox.upsert("planeinstellung", { id: "pe-status", art: "aktiv", krank: { von: krankAb, bis: addDays(d, -1) }, geaendert: new sim.win.Date().toISOString(), v: "status-1.0" }); sim.S.neu(); return U.statusNeu(); }); }
      if (r() > haeufig) return; const x = r(), ziel = addDays(d, Math.floor(r() * 8)), zmo = mont(ziel), E = plan(ziel).filter((e) => !["test", "kurs", "mobility"].includes(e.art) && !e.test);
      if (x < 0.2) { const min = w([0, 0, 30, 45, 60, 90, 120, 180, 300]); await tu(`Zeit ${ziel} ${WT[wochentag(ziel) - 1]} ${min}`, () => U.planen(zmo, { vf: [V.vfEintrag({ date: ziel }, { min, sport: null }, new sim.win.Date().toISOString())] }), () => { hand.delete(ziel); const S = plan(ziel).filter((e) => !e.gesperrt && (!e.quelle || e.quelle === "vorschlag") && e.art !== "kurs"); if (anker(ziel)) return; const n = S.reduce((a, e) => a + (e.sport === "kraft" ? 0 : e.dauer), 0); if (n > min + 5 && !(sim.plan(ziel).tPlan || {}).gesperrt && !(sim.plan(ziel).tPlan || {}).rennen) fund("Zeit nicht eingehalten", `${ziel} ${min}: ${tagT(plan(ziel))}`); }); }
      else if (x < 0.38 && E.length) { const e = w(E), nach = addDays(zmo, Math.floor(r() * 7)); if (nach <= d || nach === ziel) return; const S = sim.D.config.races.some((y) => y.date === nach); if (S) return;
        await tu(`verschieben ${kurz(e)} ${ziel} → ${nach}`, () => U.aendern(zmo, { art: "verschieben", date: ziel, uid: e.uid, nach }), () => { hand.add(nach); if (!plan(nach).some((y) => y.id === e.id && y.dauer === e.dauer)) fund("Verschobenes nicht am Zieltag", `${kurz(e)} ${ziel} → ${nach}: ${text(zmo)}`); if (plan(ziel).some((y) => y.uid === e.uid)) fund("Verschobenes noch am alten Tag", text(zmo)); }); }
      else if (x < 0.52 && E.length) { const e = w(E), v0 = text(zmo); await tu(`löschen ${kurz(e)} ${ziel}`, () => U.aendern(zmo, { art: "entfernen", date: ziel, uid: e.uid }), () => { if (plan(ziel).some((y) => y.id === e.id)) fund("Gelöschtes ist noch da", `${kurz(e)} ${ziel}: ${v0} → ${text(zmo)}`); });
        if (r() < 0.5) await tu("rückgängig", () => U.rueckgaengig(), () => { if (text(zmo) !== v0) fund("Rückgängig stellt nicht alles her", `${v0} → ${text(zmo)}`); }); }
      else if (x < 0.62 && E.length) { const e = w(E), n = Math.max(20, Math.min(300, Math.round((e.dauer * w([0.5, 0.75, 1.25, 1.5])) / 5) * 5)); await tu(`Dauer ${kurz(e)} ${ziel} → ${n}`, () => U.aendern(zmo, { art: "dauer", date: ziel, uid: e.uid, dauer: n }), () => { hand.add(ziel); if (!plan(ziel).some((y) => y.sport === e.sport && y.dauer === n)) fund("Dauer nicht übernommen", `${kurz(e)} → ${n}: ${tagT(plan(ziel))}`); }); }
      else if (x < 0.7) { const v = w(["rad_locker", "lauf_locker", "schwimm_css", "kraft", "rad_vo2", "lauf_tempo"]), dd = w([30, 45, 60]); if (ziel < d) return; await tu(`hinzufügen ${v}${dd} ${ziel}`, () => U.aendern(zmo, { art: "hinzufuegen", date: ziel, einheit: { vorlage: v, dauer: dd } }), () => { hand.add(ziel); if (!plan(ziel).some((y) => y.id === v)) fund("Hinzugefügtes fehlt", `${v} ${ziel}: ${tagT(plan(ziel))}`); }); }
      else if (x < 0.78) { const art = w(Object.keys(AKT)), min = w([60, 120, 180, 240, 300]); await tu(`Tour ${art} ${min} ${ziel}`, () => U.planen(zmo, { vf: [V.vfEintrag({ date: ziel }, { min, sport: [], draussen: [art] }, new sim.win.Date().toISOString())] }), () => { hand.delete(ziel); const T = plan(ziel).filter((e) => e.art === "draussen"); if (!krankBis && !(sim.plan(ziel).tPlan || {}).gesperrt && !(sim.plan(ziel).tPlan || {}).rennen && (T.length !== 1 || T[0].dauer !== min)) fund("Tour stimmt nicht", `${art} ${min} ${ziel}: ${text(zmo)}`); }); }
      else if (x < 0.84) { await tu(`sperren ${ziel}`, () => U.aendern(zmo, { art: "sperren", date: ziel })); const v0 = tagT(plan(ziel)); await tu("Zeit am Nachbartag 0", () => U.planen(zmo, { vf: [V.vfEintrag({ date: addDays(zmo, (wochentag(ziel)) % 7) }, { min: 0, sport: null }, new sim.win.Date().toISOString())] }), () => { if (addDays(zmo, wochentag(ziel) % 7) !== ziel && tagT(plan(ziel)) !== v0) fund("Gesperrter Tag geändert", `${ziel}: ${v0} → ${tagT(plan(ziel))}`); }); hand.add(ziel); }
      else if (x < 0.9) await tu(`Neu ${zmo}`, () => U.neuWoche(zmo), () => { for (const y of woche(zmo)) hand.delete(y); const a = text(zmo); if (/undefined/.test(a)) fund("Text kaputt", a); });
      else if (x < 0.95) { const n = w([2, 4, 8]); krankBis = addDays(d, n - 1); krankAb = d; await tu(`krank ${n} Tage`, async () => { await halten(); await sim.S.inbox.upsert("planeinstellung", { id: "pe-status", art: "krank", ab: d, geaendert: new sim.win.Date().toISOString(), v: "status-1.0" }); sim.S.neu(); return U.statusNeu(); }); }
      else await tu("umplanen", () => U.aendern(mo, { art: "umplanen" }));
    };
    const haken = { vorher, checkin: () => (r() < 0.6 ? { wahl: { schlaf: w([2, 3, 4, 6]), muede: w([2, 3, 4, 6]), muskel: w([2, 3, 4, 6]), stress: w([2, 3, 4]) } } : null),
      ampel: () => w(["akzeptieren", "ignorieren", null]), nachAmpel: async (dd) => { for (let g = 0; g < 3; g++) { const L = (C3.pruefen() || { vorschlaege: [] }).vorschlaege; for (const v of L) if (schlecht(v.titel + v.grund.join(" ") + v.optionen.map((o) => o.titel + (o.folge || "")).join(" "))) fund("Text kaputt", JSON.stringify([v.titel, v.grund])); if (!L.length || r() > 0.6) return; const o = L[0].optionen.length > 1 && r() < 0.5 ? 1 : 0, zmo = mont(L[0].date || dd), v0 = text(zmo); const f = await tu(`Coach ${L[0].anlass}: ${L[0].optionen[o].titel}`, () => C3.annehmen(L[0].id, o)); if (f) { fund("Coach-Vorschlag nicht annehmbar", `${L[0].anlass} ${JSON.stringify(L[0].optionen[o]).slice(0, 300)}: ${f} · ${v0}`); return; } if (r() < 0.2) await tu("Coach rückgängig", () => C3.zurueck(L[0].id), () => { if (text(zmo) !== v0) fund("Coach rückgängig stellt nicht alles her", `${ereignisse.slice(-2)[0]}: ${v0} → ${text(zmo)}`); }); } },
      ausfuehren: (dd, E) => { if (krankBis && dd <= krankBis) return []; const x = r(); if (x < 0.1) return []; if (x < 0.17) { const art = w(Object.keys(AKT)), q2 = AKT[art], min = w([90, 180, 300]); return [{ sport: q2.sport, min, tss: Math.round(q2.tl * min / 60), extra: { typ: q2.typ } }]; } if (x < 0.25) return E.filter((e) => ["rad", "lauf", "schwimm"].includes(e.sport)).map((e) => ({ sport: e.sport, min: Math.round(e.dauer * 0.6), tss: Math.round(e.dauer * 0.5) })); return null; } };
    let info; try { info = await sim.tag(d, haken); } catch (e) { fund("Absturz", `${letzte} (${ereignisse.slice(-2).join("; ")}): ${e.stack.split("\n").slice(0, 4).join(" ")}`); return; }
    pruefeTage(addDays(d, 1), letzte); try { const L = C3.wochenlast(); if (L && schlecht(JSON.stringify(L).replace(/null/g, ""))) fund("Wochenlast kaputt", JSON.stringify(L)); } catch (e) { fund("Absturz", "wochenlast " + e.stack.slice(0, 200)); }
    if (process.env.SPUR) console.log(`${d} ENDE ${WT[i]}: ${tagT(plan(d))} · ist ${sim.D.activities.filter((a) => a.date === d).map((a) => a.sport + Math.round(a.dur / 60)).join("+") || "–"} · ${text(mo)}`);
    gemacht.set(d, tagT(plan(d)));
    if (i === 6) { const K = sim.S.kontext(mo), A = sim.D.activities.filter((a) => a.date >= mo && a.date <= d); verlauf.push({ mo, ziel: K.w.stunden, erh: !!K.w.erholung, phase: K.w.phase, plan: Math.round(woche(mo).flatMap(plan).filter((e) => e.sport !== "kraft").reduce((n, e) => n + e.dauer, 0) / 6) / 10, ist: Math.round(A.reduce((n, a) => n + a.dur / 360, 0)) / 10, hart: woche(mo).flatMap(plan).filter(istH).length, tage: woche(mo).filter((x) => plan(x).length).length }); }
    for (const [x, t] of gemacht) if (x >= mo && tagT(plan(x)) !== t) { fund("vergangener Tag später anders", `${x}: ${t} → ${tagT(plan(x))} am ${d} (${ereignisse.slice(-2).join("; ")})`); gemacht.set(x, tagT(plan(x))); }
  }
  return { verlauf, ereignisse, start };
}
module.exports = { lauf, F, fehler, HINWEIS };
