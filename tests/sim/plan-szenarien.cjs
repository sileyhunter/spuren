/* Plan-Qualität (Chat 8, 13.12.2026): die Szenarien. Jedes Szenario baut einen Plan mit dem Simulator (erfundener Athlet, tests/sim/), wendet ein Ereignis an,
   prüft das Ergebnis gegen die Regeln aus plan-regeln.cjs und liefert eine Zeile { id, gruppe, name, erwartung, ergebnis, ok, meldungen, beleg }.
   Aufruf: `node tools/plan_szenarien.cjs` druckt die Tabelle; `tests/test_plan_qualitaet.cjs` prüft, dass keine Zeile «fehler» enthält. Alle Werte erfunden. */
"use strict";
const P = require("./plan-regeln.cjs");
const { addDays, wochentag } = P;

const START = "2026-12-14";                                       // Montag; «heute» der Szenarien
const WT = ["", "Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const sonntagNach = (n) => addDays(START, 7 * n + 6);               // Sonntag der Woche n (0 = laufende Woche)
const rennen = (n, prio, klasse, name) => ({ name: (name || "Rennen") + " (Sim)", short: name || "Rennen", date: sonntagNach(n), prio: prio || "A", klasse: klasse || "halb" });

/* ------------------------------------------------------------ Hilfen für Ereignisse */
async function peSetzen(sim, id, felder) {
  const V75 = sim.win.V75, I = sim.S.inbox, alt = V75.aktuell(sim.D.plan_einstellungen || [], I.data.planeinstellung || [], id);
  const x = V75.eintrag(id, felder, new sim.win.Date().toISOString(), alt), f = V75.pruefen(x);
  if (f) throw new Error(`${id}: ${f}`);
  await I.upsert("planeinstellung", x); sim.S.neu();
  return x;
}
/** Wie die Seite (V75UI, V9.99.25): von «Krank» zurück auf «Aktiv» hält sie die Krankheit {von, bis} fest. */
async function statusSetzen(sim, art, ab, krank) { await peSetzen(sim, "pe-status", art === "aktiv" ? Object.assign({ art }, krank ? { krank } : null) : { art, ab }); return await sim.win.V66UI.statusNeu(); }
const urlaubSetzen = (sim, liste) => peSetzen(sim, "pe-urlaub", { liste });
const lagerSetzen = (sim, liste) => peSetzen(sim, "pe-lager", { liste });
const kraftSetzen = (sim) => peSetzen(sim, "pe-kraft", { aktiv: true, modus: "auto", tage: [2, 3, 5, 6, 7], dauer: 60 });
/** Tage ab «von» (inklusive) bis «bis» (inklusive) spielen; ohne Haken führt der Athlet aus, was geplant ist. */
const spiele = (sim, von, bis, haken) => sim.tage(von, P.tageAbstand(von, bis) + 1, haken || {});
const liste = (W) => P.wochenText(W);
const meld = (m, schwere) => m.filter((x) => x.schwere === schwere);
const kurzMeld = (m) => m.map((x) => `${x.schwere === "fehler" ? "✗" : "·"} ${x.regel} ${x.woche.slice(5)} ${x.text}`);
const SPITZE_H = 16.5;                                               // Obergrenze des erfundenen Athleten (1,35 × Ø 12 h)

/** Tage einer Woche als Text. */
function tageText(w) {
  return w.tage.map((t) => `${WT[t.wt]} ${t.date.slice(8)}.: ` + (t.E.map((e) => `${e.sport[0].toUpperCase()}${e.test ? " Test" : ""} ${e.titel.replace(/ \d+ × .*/, "").slice(0, 18)} ${e.dauer}'`).join(" + ") || "–")).join(" | ");
}
const einsatz = (W, f) => W.filter((w) => !w.fehlt).flatMap((w) => P.einheiten(w).map((e) => Object.assign({ mo: w.mo }, e))).filter(f);

/** Zeile bauen. */
function zeile(id, gruppe, name, erwartung, ergebnis, beleg, m, extra) {
  const f = meld(m, "fehler");
  return Object.assign({ id, gruppe, name, erwartung, ergebnis, ok: f.length === 0, meldungen: m, beleg }, extra || {});
}

/** Plan-Simulator mit Rennen. opt = { rennen: [...], start, D (andere Daten) } */
const simMit = (rennenListe, opt) => {
  opt = opt || {};
  const D = P.athletPQ({ start: opt.start || START, rennen: rennenListe });
  return P.neuePlanSim({ D, start: opt.start || START });
};

/* ================================================================ A  Aufbau */
async function aufbau(n, id) {
  const sim = simMit([rennen(n, "A", "halb", "Halbdistanz")]);
  const W = P.wochenListe(sim, START, n + 1);
  const m = P.pruefeAlles(W, { spitzeH: SPITZE_H, schwimmMin: 2, rennen: [{ date: sonntagNach(n), prio: "A" }] });
  const zaehl = (p) => W.filter((w) => w.phase === p).length;
  const ph = `Grundlage ${zaehl("Grundlage")} · Aufbau ${zaehl("Aufbau")} · Spezifisch ${zaehl("Wettkampfspezifisch")} · Taper ${zaehl("Taper")}`;
  const erh = W.filter((w) => w.erh).length;
  const spitze = Math.max(...W.map((w) => P.stunden(w)));
  // Erwartung der Phasenlängen aus AN.saison (Taper 2, spezifisch 8, Aufbau 16)
  const erw = { Taper: Math.min(2, n + 1), Wettkampfspezifisch: Math.max(0, Math.min(8, n + 1 - 2)), Aufbau: Math.max(0, Math.min(16, n + 1 - 10)) };
  for (const [p, k] of Object.entries(erw)) if (zaehl(p) !== k) m.push({ regel: "A1", schwere: "fehler", woche: START, text: `${zaehl(p)} Wochen «${p}», erwartet ${k}` });
  return zeile(id, "A Aufbau", `Rennen in ${n} Wochen (Halbdistanz, A)`, "Taper 2, spezifisch bis 8, Aufbau bis 16 Wochen; 3:1; Steigerung ≤ 10 %; Spitze ≤ Obergrenze; Tag ≤ Verfügbarkeit; Regeln der Verteilung",
    `${ph} · ${erh} Erholungswochen · Spitze ${spitze.toFixed(1)} h`, liste(W), m, { sim, W });
}

/* ================================================================ B/C  Rennen im Plan */
async function renntage() {
  const sim = simMit([rennen(5, "C", "olympisch", "Cup"), rennen(11, "B", "olympisch", "Vorbereitungsrennen"), rennen(22, "A", "halb", "Halbdistanz")]);
  const W = P.wochenListe(sim, START, 23);
  const m = P.pruefeAlles(W, { spitzeH: SPITZE_H, schwimmMin: 2, rennen: [{ date: sonntagNach(5), prio: "C" }, { date: sonntagNach(11), prio: "B" }, { date: sonntagNach(22), prio: "A" }] });
  return zeile("B1", "B Rennen", "C-Rennen (Woche 5), B-Rennen (Woche 11), A-Rennen (Woche 22)", "C: davor und danach nichts Hartes oder Langes; B: Mini-Taper, Erholung danach, Renntag frei von Training; A: Taper nach Mujika (Umfang −40 bis −60 %, Intensität halten), Vortag ≤ 45 min locker",
    `${W[5].phase.slice(0, 8)} · ${W[11].phase.slice(0, 10)} · Woche 12 ${W[12].erh ? "Erholung" : "keine Erholung"}`, liste(W), m, { sim, W });
}

/* ================================================================ C  Verteilung unter anderen Bedingungen */
async function verteilung(name, id, einstellen, optPruefen) {
  const sim = simMit([rennen(22, "A", "halb", "Halbdistanz")]);
  await einstellen(sim);
  const W = P.wochenListe(sim, START, 23);
  const m = P.pruefeAlles(W, Object.assign({ spitzeH: SPITZE_H, schwimmMin: 2, rennen: [{ date: sonntagNach(22), prio: "A" }] }, optPruefen || {}));
  return zeile(id, "C Verteilung", name, "keine zwei harten Landeinheiten hintereinander; hart nicht mit lang; vor/nach Tests ruhig; Schwimmen ≥ 2; Koppel vor dem Rennen; Kraft nicht vor harten Tagen",
    `${einsatz(W, (e) => e.sport === "kraft").length} Krafteinheiten · ${einsatz(W, (e) => e.koppel).length} Koppelläufe · ${einsatz(W, (e) => e.test).length} Tests`, liste(W), m, { sim, W });
}

/* ================================================================ E  Ereignisse */
/** Vergleich vorher/nachher: welche Einheiten (Sportart, Vorlage, Tag, Dauer) sind neu oder weg. */
function unterschied(Wa, Wb) {
  const f = (W) => new Set(W.filter((w) => !w.fehlt).flatMap((w) => w.tage.flatMap((t) => t.E.map((e) => `${t.date}|${e.sport}|${e.id}|${e.dauer}`))));
  const a = f(Wa), b = f(Wb);
  return { weg: [...a].filter((x) => !b.has(x)), neu: [...b].filter((x) => !a.has(x)) };
}

async function krank(tage, beginnWt, name, id, grund) {
  // Beginn mitten in der Woche (Mittwoch 13.1.2027 = Woche 4); Spiel bis dahin, dann «Krank», dann die Tage ohne Aktivität, dann «Aktiv» (die Seite hält die Krankheit {von, bis} fest)
  // grund (V9.99.77 pause-rueckkehr-1.0): «verletzt» oder «pause» statt «krank»; ab 7 Tagen hält die Seite auch dann {von, bis, grund} fest (unter 7 Tagen nichts)
  const art = grund || "krank", sim = simMit([rennen(22, "A", "halb", "Halbdistanz")]), wort = { krank: "Krankheit", verletzt: "Verletzung", pause: "Pause" }[art];
  const beginn = addDays("2027-01-11", beginnWt - 1);
  await spiele(sim, START, addDays(beginn, -1));
  sim.S.tag(beginn, "07:00");
  const vorher = P.wochenListe(sim, P.montag(beginn), 8);
  await statusSetzen(sim, art, beginn);
  const waehrend = P.wochenListe(sim, P.montag(beginn), 1);
  const ende = addDays(beginn, tage - 1), rueck = addDays(ende, 1), m = [];
  // solange du krank bist: ab dem Krankheitstag keine Einheit an Land oder im Wasser
  for (const t of waehrend[0].tage) if (t.date >= beginn && t.E.some((e) => P.LAND(e) || e.sport === "schwimm")) m.push({ regel: "E3", schwere: "fehler", woche: P.montag(beginn), text: `${t.date.slice(5)}: Training an einem kranken Tag` });
  await spiele(sim, beginn, ende, { ausfuehren: () => [], ampel: () => "ignorieren" });
  sim.S.tag(rueck, "07:00");
  await statusSetzen(sim, "aktiv", null, art === "krank" || tage >= sim.win.V75.KRANK.pause_mittel_ab ? Object.assign({ von: beginn, bis: ende }, art === "krank" ? null : { grund: art }) : null);
  const W = P.wochenListe(sim, P.montag(rueck), 8), KP = sim.win.V75.krankPlan(sim.win.V75UI.einstellungen(), rueck) || { art: "keine", erholung: [], sperreBis: addDays(rueck, -1), testAb: rueck, aufbau: null };
  if (art !== "krank" && tage < sim.win.V75.KRANK.pause_mittel_ab && KP.art !== "keine") m.push({ regel: "E1", schwere: "fehler", woche: P.montag(rueck), text: `kurze ${wort} (${tage} Tage) löst eine Rückkehrregel aus` });
  const moR = P.montag(rueck);
  m.push(...P.pruefeTests(W, { sperre: [beginn, KP.sperreBis] }), ...P.pruefeAufbau(W.slice(0, 5), {}), ...P.pruefeVerteilung(W, { koppel: false }), ...P.pruefeStabil(W));
  // Erwartung der Seite (V75.KRANK): kurz (1–2 Tage) = weiter nach Plan, 2 Tage kein Test; mittel (3–6) = Rückkehrwoche locker; lang (ab 7) = zwei lockere Wochen, Test in der zweiten, danach weniger Umfang
  const alle = W.flatMap((w) => w.tage), erholungsTage = alle.filter((t) => W.find((w) => w.mo === P.montag(t.date)) && KP.erholung.includes(P.montag(t.date)) && t.date >= rueck);
  for (const t of erholungsTage) for (const e of t.E) if (P.LAND(e) && !e.test && (e.stufe === "hart" || e.stufe === "mittel" || (e.lang && e.dauer > (e.sport === "rad" ? 95 : 50)))) m.push({ regel: "E1", schwere: "fehler", woche: P.montag(t.date), text: `${t.date.slice(5)}: ${e.titel} ${e.dauer}' in der lockeren Rückkehrwoche («nichts Hartes, nichts Langes»)` });
  if (KP.art === "kurz") for (const t of alle.filter((x) => x.date >= rueck).slice(0, 2)) for (const e of t.E) if (P.LAND(e) && (e.stufe === "hart" || e.lang)) m.push({ regel: "E1", schwere: "hinweis", woche: moR, text: `${t.date.slice(5)}: ${e.titel} gleich am ersten oder zweiten Tag nach ${tage} Tagen ${wort} (die Seite plant dort bewusst weiter; der Coach fragt beim Check-in)` });
  const vorH = Math.max(...vorher.slice(0, 3).filter((w) => !w.erh && !w.fehlt).map((w) => P.stunden(w)), 0);
  const nachErh = W.filter((w) => !KP.erholung.includes(w.mo) && w.mo > (KP.erholung[KP.erholung.length - 1] || moR) && !w.fehlt);
  for (const mo of KP.erholung) { const w = W.find((x) => x.mo === mo); if (w && !w.erh) m.push({ regel: "E2", schwere: "fehler", woche: mo, text: `Rückkehrwoche ohne Erholung (${P.stunden(w).toFixed(1)} h)` }); if (w && P.stunden(w) > 0.75 * vorH && !(w.mo === P.montag(rueck) && P.tageAbstand(w.mo, rueck) > 0)) m.push({ regel: "E2", schwere: "fehler", woche: mo, text: `Rückkehrwoche ${P.stunden(w).toFixed(1)} h, erwartet höchstens 75 % von ${vorH.toFixed(1)} h` }); }
  if (KP.art === "lang" && nachErh[0] && P.stunden(nachErh[0]) > 0.9 * vorH) m.push({ regel: "E2", schwere: "fehler", woche: nachErh[0].mo, text: `Aufbauwoche ${P.stunden(nachErh[0]).toFixed(1)} h, erwartet höchstens 90 % von ${vorH.toFixed(1)} h` });
  if (KP.art === "lang" && nachErh[0] && P.stunden(nachErh[0]) < 0.5 * vorH) m.push({ regel: "E2", schwere: "hinweis", woche: nachErh[0].mo, text: `Aufbauwoche ${P.stunden(nachErh[0]).toFixed(1)} h = ${Math.round(100 * P.stunden(nachErh[0]) / vorH)} % von ${vorH.toFixed(1)} h (sehr zurückhaltend)` });
  const nT = einsatz(W.slice(0, 4), (e) => e.test).length;
  const beleg = `${{ krank: "Krank", verletzt: "Verletzt", pause: "Pause" }[art]} ab ${WT[wochentag(beginn)]} ${beginn.slice(5)} (${tage} Tage, «${KP.art}»), Rückkehr ${WT[wochentag(rueck)]} ${rueck.slice(5)} · ohne Krankheit ${liste(vorher.slice(0, 5))} → mit ${liste(W.slice(0, 6))}`;
  return zeile(id, "E Ereignisse", name, art === "krank" ? "keine Einheit an kranken Tagen; Rückkehrwoche(n) locker (nichts Hartes, nichts Langes), Tests erst nach der Sperre; ab 7 Tagen zwei leichte Wochen, dann Aufbau mit weniger Umfang"
      : "ab dem Tag der Pause keine Einheiten; ab 7 Tagen wie nach einer Krankheit: 7–13 Tage eine lockere Rückkehrwoche, ab 14 Tagen zwei lockere Wochen mit dem Test in der zweiten, dann weniger Umfang; unter 7 Tagen weiter nach Plan",
    `${W.slice(0, 5).map((w) => P.stunden(w).toFixed(1) + (w.erh ? "E" : "")).join(" / ")} h; ${nT} Tests in den ersten 4 Wochen`, beleg, m, { sim, W, vorher });
}

async function urlaub(von, bis, name, id) {
  const sim = simMit([rennen(22, "A", "halb", "Halbdistanz")]);
  await spiele(sim, START, addDays(von, -8));
  const tag0 = addDays(von, -7); sim.S.tag(tag0, "07:00");
  await urlaubSetzen(sim, [{ von, bis, notiz: "Ferien" }]);
  const W = P.wochenListe(sim, P.montag(tag0), 9), m = [];
  m.push(...P.pruefeAufbau(W, { spitzeH: SPITZE_H }), ...P.pruefeVerteilung(W, { koppel: false }), ...P.pruefeTests(W), ...P.pruefeStabil(W.map((w) => w)));
  const tage = W.flatMap((w) => w.tage);
  for (const t of tage) if (t.date >= von && t.date <= bis && t.E.some((e) => ["rad", "lauf", "schwimm"].includes(e.sport))) m.push({ regel: "E3", schwere: "fehler", woche: P.montag(t.date), text: `${t.date.slice(5)}: Training im Urlaub` });
  const nach = tage.filter((t) => t.date > bis).slice(0, 2);
  for (const t of nach) for (const e of t.E) if (P.LAND(e) && (e.stufe === "hart" || e.lang)) m.push({ regel: "E1", schwere: "fehler", woche: P.montag(t.date), text: `${t.date.slice(5)}: ${e.titel} an einem der ersten zwei Tage nach dem Urlaub` });
  const wVor = W.slice(0, 1).concat(W.filter((w) => w.mo < P.montag(von))).filter((w) => !w.erh).pop();
  const wNach = W.find((w) => w.mo > bis);
  const dauer = P.tageAbstand(von, bis) + 1;
  if (dauer >= 7 && wNach && wVor && P.stunden(wNach) > 0.9 * P.stunden(wVor)) m.push({ regel: "E2", schwere: "hinweis", woche: wNach.mo, text: `erste Woche nach ${dauer} Tagen Urlaub ${P.stunden(wNach).toFixed(1)} h, davor ${P.stunden(wVor).toFixed(1)} h` });
  // Test direkt nach dem Urlaub
  for (const w of W) for (const t of w.tage) for (const e of t.E) if (e.test && t.date > bis && t.date <= addDays(bis, 7) && /stufentest/.test(e.test)) m.push({ regel: "T4", schwere: "hinweis", woche: w.mo, text: `${e.titel} (${t.date.slice(5)}) in der ersten Woche nach dem Urlaub` });
  return zeile(id, "E Ereignisse", name, "keine Einheit im Urlaub; danach nichts Hartes/Langes in den ersten 2 Tagen; keine Steigerung über 10 %; Rhythmus bleibt 3:1",
    `${W.map((w) => P.stunden(w).toFixed(1) + (w.erh ? "E" : "")).join(" / ")} h`, `Urlaub ${von.slice(5)}–${bis.slice(5)} · ${liste(W)}`, m, { sim, W });
}

async function lager(von, bis, umfang, name, id) {
  const sim = simMit([rennen(22, "A", "halb", "Halbdistanz")]);
  const tag0 = addDays(von, -21); await spiele(sim, START, addDays(tag0, -1)); sim.S.tag(tag0, "07:00");
  await lagerSetzen(sim, [{ von, bis, umfang }]);
  const W = P.wochenListe(sim, P.montag(tag0), 10), m = [];
  const lw = new Set(W.filter((w) => w.mo <= bis && addDays(w.mo, 6) >= von).map((w) => w.mo));
  m.push(...P.pruefeAufbau(W, { spitzeH: SPITZE_H, lagerWochen: lw }), ...P.pruefeVerteilung(W, { koppel: false }), ...P.pruefeTests(W), ...P.pruefeStabil(W));
  const anzahl = P.tageAbstand(von, bis) + 1;
  // Last im Lager: höher als davor, höchstens 20 h, keine Erholungswoche im Lager, Erholung danach (ab 5 Tagen), Woche davor nicht höher als die normale Belastungswoche
  const lagerWochen = W.filter((w) => lw.has(w.mo)), davor = W.filter((w) => w.mo < von && !w.erh).pop(), danach = W.find((w) => w.mo > bis);
  for (const w of lagerWochen) { if (w.erh) m.push({ regel: "E4", schwere: "fehler", woche: w.mo, text: "Erholungswoche mitten im Lager" }); if (P.stunden(w) > 20.01) m.push({ regel: "E4", schwere: "fehler", woche: w.mo, text: `Lagerwoche ${P.stunden(w).toFixed(1)} h über 20 h` }); }
  if (anzahl >= 5 && danach && !danach.erh) m.push({ regel: "E4", schwere: "fehler", woche: danach.mo, text: "keine Erholungswoche nach dem Lager" });
  if (lagerWochen[0] && davor && P.stunden(lagerWochen[0]) <= P.stunden(davor)) m.push({ regel: "E4", schwere: "hinweis", woche: lagerWochen[0].mo, text: `Lagerwoche ${P.stunden(lagerWochen[0]).toFixed(1)} h nicht über der Woche davor ${P.stunden(davor).toFixed(1)} h` });
  // Woche vor dem Lager: wer frisch ankommen will, trainiert die Woche davor nicht mehr als sonst
  const vorLager = W.find((w) => addDays(w.mo, 7) === P.montag(von));
  if (vorLager && davor && !vorLager.erh && P.stunden(vorLager) > P.stunden(davor) * 1.1 + 0.8) m.push({ regel: "E4", schwere: "fehler", woche: vorLager.mo, text: `Woche vor dem Lager ${P.stunden(vorLager).toFixed(1)} h über der Belastung davor` });
  // lange Einheiten im Lager nicht über 1,25-fach der Phasenobergrenze, kein harter Tag-an-Tag
  return zeile(id, "E Ereignisse", name, "Lagerwochen über den normalen, höchstens 20 h; keine Erholung im Lager; Erholungswoche danach (ab 5 Tagen); Steigerung ausser im Lager ≤ 10 %",
    `${W.map((w) => P.stunden(w).toFixed(1) + (w.erh ? "E" : lw.has(w.mo) ? "L" : "")).join(" / ")} h`, `Lager ${von.slice(5)}–${bis.slice(5)} (${umfang} %) · ${liste(W)}`, m, { sim, W });
}

async function verpasst(tag, id, wochentagName) {
  // Der Athlet lässt die Schlüsseleinheit eines Tages aus; am Morgen danach prüft der Tagescoach. Er fragt (V83: nie still), ändert nichts von selbst; angenommen liegt die nachgeholte Einheit nicht neben einer
  // harten Landeinheit. Findet sich in der Woche kein Platz zum Nachholen, bietet der Coach nichts an (die Seite stopft die Einheit nicht dazu) – das ist ok.
  const sim = simMit([rennen(22, "A", "halb", "Halbdistanz")]);
  const m = [], mo = P.montag(tag), danach = addDays(tag, 1);
  await spiele(sim, START, addDays(tag, -1));
  const hartTag = sim.plan(tag).einheiten.filter((e) => P.LAND(e) && (e.schluessel || e.art === "schluessel_s"));
  await sim.tag(tag, { ausfuehren: () => [] });                                          // nichts gemacht
  const vorMorgen = P.wochenListe(sim, mo, 2);
  const info = await sim.tag(danach, { ausfuehren: () => [], ampel: () => null });                          // Morgen danach: Seite öffnen, Coach prüft (nichts wird angenommen)
  // «still» = was die Seite nach dem Öffnen von selbst annimmt (V83UI.autoAnnehmen; V83.AUTO ist leer): der Plan vorher und nachher ist derselbe
  const vorAuto = P.wochenListe(sim, mo, 2), still = await sim.win.V83UI.autoAnnehmen(); sim.S.neu();
  const nachMorgen = P.wochenListe(sim, mo, 2), u = unterschied(vorAuto, nachMorgen);
  const anl = info.coach.map((p) => p.anlass);
  void vorMorgen; if (still && still.length) m.push({ regel: "E10", schwere: "fehler", woche: mo, text: `der Coach hat still angenommen: ${still.length}` });
  if (u.weg.length || u.neu.length) m.push({ regel: "E10", schwere: "fehler", woche: mo, text: `der Coach hat still geändert (${u.weg.length} weg, ${u.neu.length} neu)` });
  let ergebnis = "keine Schlüsseleinheit an diesem Tag";
  if (hartTag.length) ergebnis = `Vorschlag «ausgefallen» ${anl.includes("ausgefallen") ? "ja" : "nein (kein Platz zum Nachholen)"}`;
  const p = info.coach.find((x) => x.anlass === "ausgefallen");
  if (p) {
    const f = await sim.win.V83UI.annehmen(p.id, 0); sim.S.neu();
    if (f) m.push({ regel: "E10", schwere: "fehler", woche: mo, text: `Annehmen schlug fehl: ${f}` });
    const nach = P.wochenListe(sim, mo, 2), uu = unterschied(nachMorgen, nach);
    m.push(...P.pruefeVerteilung(nach, { koppel: false }));
    ergebnis = `Vorschlag «${p.titel}» (${p.arten.join("/")}); angenommen: ${uu.weg.length} weg, ${uu.neu.length} neu`;
    if (uu.weg.length + uu.neu.length === 0) m.push({ regel: "E10", schwere: "fehler", woche: mo, text: "Annehmen ändert nichts" });
  }
  return zeile(id, "E Ereignisse", `Verpasste Schlüsseleinheit (${wochentagName}), Coach am Morgen danach`, "der Coach fragt (nie still); bietet er die Einheit zum Nachholen an, liegt sie angenommen nicht neben einer harten Landeinheit",
    `Schlüsseleinheit: ${hartTag.length ? hartTag[0].titel : "keine"}; Vorschläge: ${anl.join(", ") || "keine"}; stille Änderungen: ${u.weg.length + u.neu.length}; ${ergebnis}`, `${liste(vorMorgen)} → ${liste(nachMorgen)}`, m, { sim });
}

async function wenigerZeit() {
  // Donnerstag der Woche: nur 60 min statt 150; die Woche wird angepasst, Schlüsseleinheit bleibt, Ergebnisliste vollständig
  const sim = simMit([rennen(22, "A", "halb", "Halbdistanz")]);
  const m = [];
  await spiele(sim, START, "2027-01-17");
  sim.S.tag("2027-01-18", "07:00");
  const mo = "2027-01-25", vorher = P.wochenListe(sim, mo, 3);
  const f = await sim.verfuegbarkeit({ date: "2027-01-28" }, { min: 60, sport: null });
  if (f) m.push({ regel: "E6", schwere: "fehler", woche: mo, text: `Verfügbarkeit nicht gespeichert: ${f}` });
  const f2 = await sim.aendern(mo, { art: "anpassen" });
  if (f2) m.push({ regel: "E6", schwere: "fehler", woche: mo, text: `Anpassen schlug fehl: ${f2}` });
  const nachher = P.wochenListe(sim, mo, 3);
  m.push(...P.pruefeAufbau(nachher, { spitzeH: SPITZE_H }), ...P.pruefeVerteilung(nachher, { koppel: false }), ...P.pruefeStabil(nachher));
  const tag = nachher[0].tage.find((t) => t.date === "2027-01-28"), tot = tag.E.reduce((s, e) => s + e.dauer, 0);
  if (tot > 65) m.push({ regel: "A6", schwere: "fehler", woche: mo, text: `Do 28.1.: ${tot} min bei 60 min Zeit` });
  const schlV = vorher[0].tage.flatMap((t) => t.E).filter((e) => e.schluessel && P.LAND(e)).length, schlN = nachher[0].tage.flatMap((t) => t.E).filter((e) => e.schluessel && P.LAND(e)).length;
  if (schlN < schlV) m.push({ regel: "E6", schwere: "hinweis", woche: mo, text: `Schlüsseleinheiten an Land ${schlV} → ${schlN}` });
  const u = unterschied(vorher.slice(0, 1), nachher.slice(0, 1));
  const verlorenMin = P.stunden(vorher[0]) - P.stunden(nachher[0]);
  if (verlorenMin > 2.1) m.push({ regel: "E6", schwere: "hinweis", woche: mo, text: `Woche ${P.stunden(nachher[0]).toFixed(1)} h statt ${P.stunden(vorher[0]).toFixed(1)} h (−${verlorenMin.toFixed(1)} h für 90 min weniger Zeit)` });
  // Ergebnisliste (Bericht) deckt die Änderungen ab
  const B = sim.win.V66UI.bericht && sim.win.V66UI.bericht();
  const genannt = B && B.detail ? B.detail.length : 0;
  return zeile("E11", "E Ereignisse", "Ein Tag mit weniger Zeit (Do 60 statt 150 min), «Anpassen»", "Tag ≤ Verfügbarkeit; Schlüsseleinheiten bleiben (verschoben statt gestrichen); Rest der Woche bleibt, wie er war; Ergebnisliste nennt alle Änderungen",
    `Do ${tot} min; ${u.weg.length} Einheiten weg, ${u.neu.length} neu; Woche ${P.stunden(vorher[0]).toFixed(1)} → ${P.stunden(nachher[0]).toFixed(1)} h; Ergebnisliste ${genannt} Zeilen`,
    `${tageText(vorher[0])} ⇒ ${tageText(nachher[0])}`, m, { sim, u });
}

async function checkinHoch() {
  const sim = simMit([rennen(22, "A", "halb", "Halbdistanz")]);
  const m = [];
  await spiele(sim, START, "2027-01-18");
  const d = "2027-01-19";   // Dienstag: Lauf-Schlüssel steht an
  const vor = P.wochenListe(sim, "2027-01-18", 1);
  sim.S.tag(d, "06:30");
  await sim.checkin(d, { schlaf: 7, muede: 7, muskel: 6, stress: 7 }, {});
  const st = await sim.win.V74UI.pruefen(); sim.S.neu();
  const stand = sim.win.V74UI.stand ? sim.win.V74UI.stand(d) : null;
  const mitAmpel = P.wochenListe(sim, "2027-01-18", 1);
  const t0 = vor[0].tage.find((t) => t.date === d), t1 = mitAmpel[0].tage.find((t) => t.date === d);
  const hart0 = t0.E.some((e) => P.LAND(e) && e.stufe === "hart"), hart1 = t1.E.some((e) => P.LAND(e) && e.stufe === "hart");
  void st;
  if (hart0 && hart1 && !(stand && stand.offen)) m.push({ regel: "E7", schwere: "fehler", woche: "2027-01-18", text: "Check-in mit sehr schlechten Werten: harte Einheit bleibt, keine Frage der Ampel" });
  const offen = stand && stand.offen ? "Vorschlag «vorsichtig» offen" : stand ? `Stand: ${JSON.stringify({ ampel: stand.ampel || stand.farbe || null }).slice(0, 60)}` : "kein Stand";
  // die Ampel ändert nur nach Frage (V9.8): ohne Antwort bleibt der Plan, wie er war
  const gleich = P.momentaufnahme(vor) === P.momentaufnahme(P.wochenListe(sim, "2027-01-18", 1));
  return zeile("E12", "E Ereignisse", "Check-in mit sehr hohen Werten (Schlaf 7, Müdigkeit 7, Muskeln 6, Stress 7) am Tag mit Schlüsseleinheit", "die Ampel meldet «vorsichtig» als Frage; der Plan ändert sich erst mit Antwort; keine harte Einheit still entfernt",
    `${offen}; harte Einheit vorher ${hart0 ? "ja" : "nein"}, jetzt ${hart1 ? "ja" : "nein"}; Plan unverändert: ${gleich ? "ja" : "nein"}`, `${tageText(vor[0])}`, m, { sim });
}

async function zweiSportarten() {
  // nur Rad und Laufen (kein Schwimmen) an allen Tagen
  const sim = simMit([rennen(22, "A", "halb", "Halbdistanz")]);
  const m = [];
  for (let wt = 1; wt <= 7; wt++) { const v = sim.win.V66.vfEintrag({ wt }, { min: wt === 1 ? 0 : wt >= 6 ? 300 : 150, sport: ["rad", "lauf"] }, new sim.win.Date().toISOString()); sim.D.plan_verfuegbarkeit = sim.D.plan_verfuegbarkeit.filter((x) => x.id !== v.id).concat([v]); }
  sim.S.neu();
  const W = P.wochenListe(sim, START, 23);
  m.push(...P.pruefeAufbau(W, { spitzeH: SPITZE_H, rennen: [] }), ...P.pruefeVerteilung(W, { koppel: true }), ...P.pruefeTests(W, {}), ...P.pruefeTaper(W, { rennen: [{ date: sonntagNach(22), prio: "A" }] }), ...P.pruefeStabil(W));
  const sw = einsatz(W, (e) => e.sport === "schwimm" && !e.kurs);
  if (sw.length) m.push({ regel: "E8", schwere: "fehler", woche: START, text: `${sw.length} Schwimmeinheiten trotz «nur Rad und Laufen»` });
  const sumH = W.map((w) => P.stunden(w)), ref = P.wochenListe(simMit([rennen(22, "A", "halb", "Halbdistanz")]), START, 23).map((w) => P.stunden(w));
  const zuWenig = sumH.filter((h, i) => h < 0.85 * ref[i] && !W[i].taper).length;
  if (zuWenig > 3) m.push({ regel: "E8", schwere: "hinweis", woche: START, text: `${zuWenig} Wochen mit weniger als 85 % der Stunden des Dreikampf-Plans (Schwimmzeit geht verloren)` });
  return zeile("E13", "E Ereignisse", "Plan mit nur zwei Sportarten (Rad und Laufen, kein Schwimmen)", "kein Schwimmen im Plan; Stunden bleiben bei Rad und Laufen; Regeln der Verteilung gelten weiter",
    `${sw.length} Schwimmeinheiten; Spitze ${Math.max(...sumH).toFixed(1)} h (Dreikampf: ${Math.max(...ref).toFixed(1)} h)`, liste(W), m, { sim, W });
}

async function nurEineSportart(art, id) {
  // Planeinstellung «Sportart» (sportart-1.0, V75.SPORTARTEN): die Seite plant nur Rad oder nur Laufen. Die Einstellung gilt ab der Woche nach dem Speichern (V75 startBis), darum zählen die Wochen ab
  // der übernächsten (Index 2); davor steht noch der Dreikampf-Plan. Erwartung: keine Einheit der anderen Sportarten (auch kein CSS-Test), die Stunden bleiben bei der einen Sportart, die Regeln gelten weiter.
  const sim = simMit([rennen(22, "A", "halb", art === "rad" ? "Radrennen" : "Laufrennen")]);
  const m = [], wort = art === "rad" ? "Rad" : "Laufen", fremd = (e) => e.sport !== art && e.sport !== "kraft" && !e.kurs;
  await peSetzen(sim, "pe-sportart", { art });
  const W = P.wochenListe(sim, START, 23), Wn = W.slice(2);
  m.push(...P.pruefeAufbau(Wn, { spitzeH: SPITZE_H, rennen: [] }), ...P.pruefeVerteilung(Wn, { koppel: false }), ...P.pruefeStabil(W));
  const fr = einsatz(Wn, (e) => fremd(e) && !(e.sport === "andere"));
  if (fr.length) m.push({ regel: "E16", schwere: "fehler", woche: START, text: `${fr.length} Einheiten anderer Sportarten trotz «nur ${wort}» (${[...new Set(fr.map((e) => e.sport))].join(", ")})` });
  const sumH = Wn.map((w) => P.stunden(w)), leer = Wn.filter((w, i) => !(P.stunden(w) > 0) && !w.rennen).length;
  if (leer) m.push({ regel: "E16", schwere: "fehler", woche: START, text: `${leer} Wochen ohne Einheiten` });
  const mehr = Math.max(...sumH);
  if (mehr > SPITZE_H) m.push({ regel: "E16", schwere: "fehler", woche: START, text: `Spitze ${mehr.toFixed(1)} h über der Obergrenze ${SPITZE_H} h` });
  const eine = einsatz(Wn, (e) => e.sport === art).length;
  if (!(eine > 0)) m.push({ regel: "E16", schwere: "fehler", woche: START, text: `keine ${wort}-Einheit im Plan` });
  return zeile(id, "E Ereignisse", `Plan nur für eine Sportart (${wort}; Planeinstellung «Sportart»)`, `ab der Woche nach dem Speichern nur ${wort} im Plan (kein Schwimmen, kein CSS-Test); Aufbau, Taper und Verteilung gelten weiter`,
    `${eine} ${wort}-Einheiten in ${Wn.length} Wochen; Spitze ${mehr.toFixed(1)} h; ${fr.length} fremde Einheiten`, liste(W), m, { sim, W });
}

async function rueckkehrCoach(tage, beginnWt, grund, id, wortTitel) {
  // rueckkehr-coach-1.0: Nach Krankheit, Verletzung oder Pause (Status wieder «Aktiv») prüft der Tagescoach an den ersten Tagen der Rückkehrwoche. Er holt nichts nach und verlängert nichts (kein «ausgefallen», «nachholen»
  // oder «umfang»); der Plan bleibt dabei unverändert (der Coach ändert nie still).
  const art = grund || "krank", sim = simMit([rennen(22, "A", "halb", "Halbdistanz")]);
  const beginn = addDays("2027-01-11", beginnWt - 1), ende = addDays(beginn, tage - 1), rueck = addDays(ende, 1), m = [];
  await spiele(sim, START, addDays(beginn, -1));
  sim.S.tag(beginn, "07:00");
  await statusSetzen(sim, art, beginn);
  await spiele(sim, beginn, ende, { ausfuehren: () => [], ampel: () => "ignorieren" });
  sim.S.tag(rueck, "07:00");
  await statusSetzen(sim, "aktiv", null, art === "krank" || tage >= sim.win.V75.KRANK.pause_mittel_ab ? Object.assign({ von: beginn, bis: ende }, art === "krank" ? null : { grund: art }) : null);
  const anlaesse = [];
  for (let i = 0; i < 3; i++) {
    const tag = addDays(rueck, i);
    const info = await sim.tag(tag, { ausfuehren: () => [], ampel: () => null });
    const vor = P.wochenListe(sim, P.montag(tag), 2), still = await sim.win.V83UI.autoAnnehmen(); sim.S.neu();       // was die Seite nach dem Öffnen von selbst annimmt (wie bei «Verpasste Schlüsseleinheit»)
    const nach = P.wochenListe(sim, P.montag(tag), 2), u = unterschied(vor, nach);
    if (still && still.length) m.push({ regel: "E10", schwere: "fehler", woche: P.montag(tag), text: `${tag.slice(5)}: der Coach hat still angenommen: ${still.length}` });
    for (const p of info.coach || []) { anlaesse.push(`${tag.slice(5)} ${p.anlass}`); if (["ausgefallen", "nachholen", "umfang"].includes(p.anlass)) m.push({ regel: "E18", schwere: "fehler", woche: P.montag(tag), text: `${tag.slice(5)}: Coach schlägt «${p.anlass}» in der Rückkehrwoche vor (${p.titel})` }); }
    if (u.weg.length || u.neu.length) m.push({ regel: "E10", schwere: "fehler", woche: P.montag(tag), text: `${tag.slice(5)}: der Coach hat still geändert (${u.weg.length} weg, ${u.neu.length} neu)` });
  }
  return zeile(id, "E Ereignisse", `Coach nach ${wortTitel}: nichts nachholen in der Rückkehrwoche`, "in den ersten 3 Tagen nach der Rückkehr kein Coach-Vorschlag «ausgefallen», «nachholen» oder «umfang»; nichts wird still geändert",
    anlaesse.length ? `Vorschläge: ${anlaesse.join(", ")}` : "keine Vorschläge", `Rückkehr ${rueck.slice(5)} (${tage} Tage ${art})`, m, { sim });
}

/* ================================================================ F  Stabilität und Grenzfälle */
async function neuBerechnenZweimal() {
  const sim = simMit([rennen(22, "A", "halb", "Halbdistanz")]);
  const m = [];
  await spiele(sim, START, "2027-01-17");
  sim.S.tag("2027-01-18", "07:00");
  const W0 = P.wochenListe(sim, "2027-01-18", 8), a0 = P.momentaufnahme(W0);
  const W0b = P.wochenListe(sim, "2027-01-18", 8);
  if (P.momentaufnahme(W0b) !== a0) m.push({ regel: "S1", schwere: "fehler", woche: "2027-01-18", text: "zweimal lesen gibt zwei Pläne" });
  const f1 = await sim.aendern("2027-01-18", { art: "neuberechnen" });
  const W1 = P.wochenListe(sim, "2027-01-18", 8), a1 = P.momentaufnahme(W1);
  const f2 = await sim.aendern("2027-01-18", { art: "neuberechnen" });
  const W2 = P.wochenListe(sim, "2027-01-18", 8), a2 = P.momentaufnahme(W2);
  if (f1 || f2) m.push({ regel: "S1", schwere: "fehler", woche: "2027-01-18", text: `Neu berechnen meldet: ${f1 || f2}` });
  if (a1 !== a2) m.push({ regel: "S1", schwere: "fehler", woche: "2027-01-18", text: "«Neu berechnen» zweimal hintereinander gibt zwei verschiedene Pläne" });
  const u = unterschied(W0, W1);
  if (u.weg.length + u.neu.length > 0) m.push({ regel: "S2", schwere: "hinweis", woche: "2027-01-18", text: `«Neu berechnen» ohne Änderung verändert ${u.weg.length} Einheiten (${u.weg.slice(0, 3).join(", ")})` });
  const f3 = await sim.aendern("2027-01-18", { art: "anpassen" });
  const W3 = P.wochenListe(sim, "2027-01-18", 8), u3 = unterschied(W1, W3);
  if (u3.weg.length + u3.neu.length > 0) m.push({ regel: "S2", schwere: "fehler", woche: "2027-01-18", text: `«Anpassen» ohne Änderung verändert ${u3.weg.length} Einheiten: ${u3.weg.slice(0, 3).join(", ")} → ${u3.neu.slice(0, 3).join(", ")}${f3 ? " (" + f3 + ")" : ""}` });
  const f4 = await sim.aendern("2027-01-18", { art: "anpassen" });
  const W4 = P.wochenListe(sim, "2027-01-18", 8);
  if (P.momentaufnahme(W3) !== P.momentaufnahme(W4)) m.push({ regel: "S1", schwere: "fehler", woche: "2027-01-18", text: `«Anpassen» zweimal gibt zwei Pläne${f4 ? " (" + f4 + ")" : ""}` });
  return zeile("F1", "F Stabilität", "Plan zweimal hintereinander neu berechnen, «Anpassen» ohne Änderung", "gleiche Daten → gleicher Plan; «Neu berechnen» zweimal = einmal; «Anpassen» ohne Änderung verändert nichts",
    `Neu berechnen: ${u.weg.length} geändert; Anpassen: ${u3.weg.length} geändert; zweimal gleich: ${a1 === a2 ? "ja" : "nein"}`, liste(W0), m, { sim });
}

async function kleineAenderung() {
  // eine kleine Änderung (Lange Ausfahrt um einen Tag verschieben) darf die Woche nicht stillschweigend verkleinern; Ergebnisliste vollständig
  const sim = simMit([rennen(22, "A", "halb", "Halbdistanz")]);
  const m = [];
  await spiele(sim, START, "2027-01-17");
  sim.S.tag("2027-01-18", "07:00");
  const mo = "2027-01-25", vor = P.wochenListe(sim, mo, 4);
  const K = sim.S.kontext(mo), e = K.w.tage.flatMap((t) => t.einheiten.map((x) => Object.assign({ date: t.date }, x))).find((x) => x.id === "rad_lang");
  const f = await sim.aendern(mo, { art: "verschieben", date: e.date, uid: e.uid, nach: addDays(e.date, 1) });
  if (f) m.push({ regel: "S2", schwere: "fehler", woche: mo, text: `Verschieben schlug fehl: ${f}` });
  const nach = P.wochenListe(sim, mo, 4), u = unterschied(vor, nach);
  const dh = P.stunden(vor[0]) - P.stunden(nach[0]);
  if (dh > 0.6) m.push({ regel: "S2", schwere: "fehler", woche: mo, text: `Woche schrumpft von ${P.stunden(vor[0]).toFixed(1)} auf ${P.stunden(nach[0]).toFixed(1)} h durch das Verschieben` });
  for (let i = 1; i < 4; i++) if (Math.abs(P.stunden(vor[i]) - P.stunden(nach[i])) > 0.6) m.push({ regel: "S2", schwere: "fehler", woche: vor[i].mo, text: `Folgewoche ändert sich von ${P.stunden(vor[i]).toFixed(1)} auf ${P.stunden(nach[i]).toFixed(1)} h` });
  const B = sim.win.V66UI.bericht && sim.win.V66UI.bericht(), nenn = new Set(((B && B.detail) || []).map((x) => `${x.name}`)), fehltIm = [];
  const geaendertNamen = new Set(); for (const k of [...u.weg, ...u.neu]) { const [, , id] = k.split("|"); geaendertNamen.add(id); }
  const namenZuId = (id) => { const x = nach[0].tage.flatMap((t) => t.E).concat(vor[0].tage.flatMap((t) => t.E)).find((y) => y.id === id); return x ? x.titel : id; };
  for (const id of geaendertNamen) if (![...nenn].some((n) => n === namenZuId(id))) fehltIm.push(namenZuId(id));
  if (fehltIm.length) m.push({ regel: "S4", schwere: "fehler", woche: mo, text: `Ergebnisliste nennt nicht: ${fehltIm.join(", ")}` });
  if (nach.slice(0, 1).some((w) => w.tage.some((t) => t.E.some((x) => x.test) !== vor[0].tage.find((v) => v.date === t.date).E.some((x) => x.test)))) m.push({ regel: "S4", schwere: "fehler", woche: mo, text: "ein Test ist verschwunden oder hinzugekommen" });
  return zeile("F2", "F Stabilität", "Kleine Änderung: Lange Ausfahrt um einen Tag verschieben", "nur die betroffenen Einheiten ändern sich; Wochenstunden bleiben (±0,5 h), Folgewochen unverändert; Ergebnisliste nennt jede Änderung; Tests bleiben",
    `${u.weg.length} weg / ${u.neu.length} neu; Woche ${P.stunden(vor[0]).toFixed(1)} → ${P.stunden(nach[0]).toFixed(1)} h; Liste: ${[...nenn].length} Zeilen`, `${liste(vor)} ⇒ ${liste(nach)}`, m, { sim });
}

async function grenzfall(name, id, rennenListe, n, opt) {
  opt = opt || {};
  const sim = simMit(rennenListe);
  const W = P.wochenListe(sim, START, n);
  const a = rennenListe.filter((r) => r.prio === "A");
  const m = P.pruefeAlles(W, { spitzeH: SPITZE_H, schwimmMin: 2, rennen: a.map((r) => ({ date: r.date, prio: "A" })), koppel: opt.koppel });
  if (opt.erwarteLeerOk === false) for (const w of W) if (w.min.total === 0) m.push({ regel: "S3", schwere: "fehler", woche: w.mo, text: "leere Woche" });
  const erh = W.filter((w) => w.erh).length, spitze = Math.max(...W.map((w) => P.stunden(w)));
  return zeile(id, "F Stabilität", name, opt.erwartung || "keine leeren oder negativen Wochen; Rhythmus 3:1; Steigerung ≤ 10 %; Spitze ≤ Obergrenze", `${W.length} Wochen · ${erh} Erholungswochen · Spitze ${spitze.toFixed(1)} h · Phasen ${[...new Set(W.map((w) => w.phase))].map((p) => p.slice(0, 5)).join("→")}`, liste(W), m, { sim, W });
}

async function rennenGeloescht() {
  // A-Rennen vorhanden → gelöscht: Plan ohne Rennen (Rhythmus ohne Rennen), danach wieder eingetragen: derselbe Plan wie vorher
  const sim = simMit([rennen(22, "A", "halb", "Halbdistanz")]);
  const m = [];
  const mit = P.wochenListe(sim, START, 12), a = P.momentaufnahme(mit);
  const D = sim.D; const races = D.config.races; D.config.races = []; sim.S.neu();
  const ohne = P.wochenListe(sim, START, 12);
  m.push(...P.pruefeAufbau(ohne, { spitzeH: SPITZE_H }), ...P.pruefeVerteilung(ohne, { koppel: false }), ...P.pruefeStabil(ohne));
  const erhO = ohne.filter((w) => w.erh).length;
  if (erhO < 2) m.push({ regel: "F3", schwere: "fehler", woche: START, text: `ohne Rennen nur ${erhO} Erholungswochen in 12 Wochen (Rhythmus 3:1 gilt auch ohne Rennen)` });
  D.config.races = races; sim.S.neu();
  const wieder = P.wochenListe(sim, START, 12);
  if (P.momentaufnahme(wieder) !== a) m.push({ regel: "S1", schwere: "fehler", woche: START, text: "Rennen wieder eintragen stellt den alten Plan nicht her" });
  return zeile("F3", "F Stabilität", "A-Rennen gelöscht und wieder eingetragen", "ohne Rennen: Rhythmus 3:1 und Grundlage; mit demselben Rennen wieder: derselbe Plan wie vorher",
    `ohne Rennen ${erhO} Erholungswochen in 12 Wochen; Rückkehr zum alten Plan: ${P.momentaufnahme(wieder) === a ? "ja" : "nein"}`, `${liste(mit)} ⇒ ohne: ${liste(ohne)}`, m, { sim });
}

/* ================================================================ alle */

/* ================================================================ G  Änderungen von Hand (V9.99.110, Silas 16.12.2026: «wenn etwas angepasst wird, muss die Seite danach stimmen») */
/** Längste Kette von Tagen hintereinander mit Schwimmen in einer Woche (Tage mit eigener Einheit zählen mit). */
const schwimmKette = (w) => { let best = 0, n = 0; for (const t of w.tage) { if (t.E.some((e) => e.sport === "schwimm")) { n++; best = Math.max(best, n); } else n = 0; } return best; };
const schwimmTage = (w) => w.tage.filter((t) => t.E.some((e) => e.sport === "schwimm")).map((t) => WT[t.wt]).join("/");
async function handAenderung(id, name, erwartung, tun, pruefen) {
  const sim = simMit([rennen(22, "A", "halb", "Halbdistanz")]), m = [], mo = "2027-01-25";
  await spiele(sim, START, "2027-01-17"); sim.S.tag("2027-01-18", "07:00");
  const vor = P.wochenListe(sim, mo, 1)[0];
  const f = await tun(sim, mo, (fn) => fn); if (f) m.push({ regel: "G0", schwere: "fehler", woche: mo, text: `Änderung schlug fehl: ${f}` });
  const f2 = await sim.aendern(mo, { art: "umplanen" }); if (f2) m.push({ regel: "G0", schwere: "fehler", woche: mo, text: `Woche anpassen schlug fehl: ${f2}` });
  const nach = P.wochenListe(sim, mo, 2);
  m.push(...P.pruefeVerteilung(nach, { koppel: false }).filter((x) => x.schwere === "fehler"));
  m.push(...(pruefen ? pruefen(vor, nach[0], mo) : []));
  return zeile(id, "G Änderungen von Hand", name, erwartung, `Schwimmen vorher ${schwimmTage(vor)}, danach ${schwimmTage(nach[0])}; ${P.stunden(vor).toFixed(1)} → ${P.stunden(nach[0]).toFixed(1)} h`, `${liste([vor])} ⇒ ${liste(nach.slice(0, 1))}`, m, { sim });
}
/** V9.99.111 erholung-ist-1.0: die Vorwoche einer im Rhythmus geplanten Erholungswoche war tatsächlich leicht (Samstag ausgelassen) – die Erholungswoche entfällt, der Umfang steigt höchstens um 10 %. */
async function leichteVorwoche(id, name, ausgelassen) {
  const sim = simMit([rennen(22, "A", "halb", "Halbdistanz")]), m = [];
  const W0 = P.wochenListe(sim, START, 14), i = W0.findIndex((w, k) => k >= 2 && w.erh && !w.taper && !String(w.phase).startsWith("B-Rennen"));
  const erhMo = W0[i].mo, vorMo = addDays(erhMo, -7);
  await spiele(sim, START, addDays(vorMo, -1));
  await spiele(sim, vorMo, addDays(vorMo, 6), ausgelassen ? { ausfuehren: (d) => (wochentag(d) === 6 ? [] : null) } : {});
  sim.S.tag(erhMo, "07:00");
  const [vor, w] = P.wochenListe(sim, vorMo, 2), ist = (sim.D.activities || []).filter((a) => a.date >= vorMo && a.date <= addDays(vorMo, 6) && ["schwimm", "rad", "lauf"].includes(a.sport)).reduce((x, a) => x + (a.dur || 0), 0) / 3600;
  const entfaellt = !w.erh && w.hinweise.some((h) => /Erholungswoche entfällt/.test(h));
  // erholung-ist-1.0: die Erholungswoche entfällt nur, wenn der neue Umfang (höchstens +10 % bzw. +0,5 h über der wirklichen Vorwoche, auf halbe Stunden abgerundet) mindestens eine Stunde über der
  // Erholungswoche selbst liegt – sonst ist sie schon der sanfte Wiedereinstieg und bleibt (V9.99.124: Vorwoche 6,3 statt 6,5 h reichte für 6,5 h, die Erholungswoche hat 6 h)
  const KE = sim.S.kontext(erhMo), erhH = KE && KE.w && Number.isFinite(KE.w.stunden) ? KE.w.stunden : null;
  const erreichbar = erhH == null || Math.floor(Math.max(ist * 1.1, ist + 0.5) * 2) / 2 >= erhH + 1;
  if (ausgelassen && !entfaellt && erreichbar) m.push({ regel: "H1", schwere: "fehler", woche: erhMo, text: `Vorwoche nur ${ist.toFixed(1)} h (Plan ${P.stunden(vor).toFixed(1)} h), aber die Erholungswoche blieb` });
  if (!ausgelassen && entfaellt) m.push({ regel: "H1", schwere: "fehler", woche: erhMo, text: "Vorwoche wie geplant, trotzdem entfiel die Erholungswoche" });
  if (entfaellt && P.stunden(w) > Math.max(ist * 1.1, ist + 0.5) + 0.26) m.push({ regel: "H1", schwere: "fehler", woche: erhMo, text: `Umfang ${P.stunden(w).toFixed(1)} h nach ${ist.toFixed(1)} h: mehr als +10 %` });
  return zeile(id, "H Rhythmus nach Ist", name, ausgelassen ? "war die Vorwoche tatsächlich leicht (unter drei Vierteln), entfällt die geplante Erholungswoche; der Umfang steigt höchstens um 10 % gegenüber der wirklichen Vorwoche"
      : "war die Vorwoche wie geplant, bleibt die Erholungswoche", `Vorwoche ${ist.toFixed(1)} h (Plan ${P.stunden(vor).toFixed(1)} h) → ${P.stunden(w).toFixed(1)} h, Erholung ${w.erh ? "bleibt" : "entfällt"}`, `${liste([vor, w])}`, m, { sim });
}
/** V9.99.112 pause-kein-aufholen-1.0 (Silas am 17.12.2026: «was passiert, wenn ich heute nicht trainiere?»): ein oder mehrere Tage ausgelassen (ganz, oder nur die lange Einheit), am Morgen danach prüft der Coach.
 *  Erwartung: nie still ändern; nach zwei geplanten Trainingstagen in Folge ohne Aktivität kein Aufholen, nur der Hinweis; sonst höchstens Vorschläge, die angenommen die Regeln einhalten und die Woche
 *  (Gemachtes + Rest) nicht über Mein Plan heben. */
async function nichtTrainiert(id, name, tag, tage, opt) {
  opt = opt || {};
  const sim = simMit([rennen(22, "A", "halb", "Halbdistanz")]), m = [], mo = P.montag(tag), danach = addDays(tag, tage);
  await spiele(sim, START, addDays(tag, -1));
  const geplant = P.wochenListe(sim, mo, 2), geplantH = P.stunden(geplant[0]);
  const tpl = (d) => geplant[0].tage.find((t) => t.date === d);
  const aus = opt.nurLang ? (d, E) => E.filter((e) => e.art !== "lang" && e.art !== "mobility" && e.sport !== "kraft").map((e) => ({ sport: e.sport, min: e.dauer, tss: Math.round(e.dauer * 0.8) })) : () => [];
  for (let i = 0; i < tage; i++) await sim.tag(addDays(tag, i), { ausfuehren: aus, ampel: () => null });
  const info = await sim.tag(danach, { ausfuehren: () => [], ampel: () => null });
  const R = sim.win.V83UI.pruefen(), anl = info.coach.map((p) => p.anlass);
  const vorAuto = P.wochenListe(sim, mo, 2), still = await sim.win.V83UI.autoAnnehmen(); sim.S.neu();
  const u = unterschied(vorAuto, P.wochenListe(sim, mo, 2));
  if ((still && still.length) || u.weg.length || u.neu.length) m.push({ regel: "I1", schwere: "fehler", woche: mo, text: `der Coach hat still geändert (${(still || []).length} angenommen, ${u.weg.length} weg, ${u.neu.length} neu)` });
  const trainTage = [];                                                       // geplante Trainingstage in Folge ohne Aktivität (wie die Seite zählt)
  for (let d = addDays(danach, -1); d >= mo; d = addDays(d, -1)) { const t = tpl(d); const g = (sim.D.activities || []).some((a) => a.date === d); if (g) break; if (t && !t.rennen && t.E.some((e) => ["schwimm", "rad", "lauf"].includes(e.sport))) trainTage.push(d); }
  const pauseErwartet = trainTage.length >= 2, pauseIst = !!(R && R.pause);
  if (pauseErwartet !== pauseIst) m.push({ regel: "I2", schwere: "fehler", woche: mo, text: `${trainTage.length} geplante Trainingstage ohne Aktivität: Hinweis «Pause» ${pauseIst ? "da" : "fehlt"}, erwartet ${pauseErwartet ? "ja" : "nein"}` });
  const aufhol = info.coach.filter((p) => ["umfang", "ausgefallen", "nachholen"].includes(p.anlass));
  if (pauseErwartet && aufhol.length) m.push({ regel: "I3", schwere: "fehler", woche: mo, text: `nach ${trainTage.length} Tagen ohne Training holt der Coach nach: ${aufhol.map((p) => p.anlass).join(", ")}` });
  let angenommen = 0;
  for (let k = 0; k < 4; k++) {
    const r = sim.win.V83UI.pruefen(), p = r && r.vorschlaege.find((x) => !x.abgelehnt);
    if (!p) break;
    const f = await sim.win.V83UI.annehmen(p.id, 0); sim.S.neu();
    if (f) { m.push({ regel: "I1", schwere: "fehler", woche: mo, text: `Annehmen schlug fehl: ${f}` }); break; }
    angenommen++;
  }
  const nach = P.wochenListe(sim, mo, 3);
  m.push(...P.pruefeVerteilung(nach, { koppel: false }), ...P.pruefeStabil(nach));
  const gemacht = (sim.D.activities || []).filter((a) => a.date >= mo && a.date <= addDays(mo, 6)).reduce((x, a) => x + (a.dur || 0), 0) / 3600;
  const rest = nach[0].tage.filter((t) => t.date >= danach).reduce((x, t) => x + t.E.reduce((y, e) => y + e.dauer, 0), 0) / 60;
  if (gemacht + rest > geplantH + 0.6) m.push({ regel: "I4", schwere: "fehler", woche: mo, text: `Gemachtes ${gemacht.toFixed(1)} h + Rest ${rest.toFixed(1)} h = ${(gemacht + rest).toFixed(1)} h, über Mein Plan (${geplantH.toFixed(1)} h)` });
  if (opt.erholung) {                                                         // «Woche anpassen?»-Weg: der Rest der Woche wie eine Erholungswoche
    const f = await sim.aendern(mo, { art: "erholung" }); if (f) m.push({ regel: "I1", schwere: "fehler", woche: mo, text: `Erholung rechnen schlug fehl: ${f}` });
    const e2 = P.wochenListe(sim, mo, 3), restE = e2[0].tage.filter((t) => t.date >= danach).reduce((x, t) => x + t.E.reduce((y, e) => y + e.dauer, 0), 0) / 60;
    if (e2[0].tage.some((t) => t.date >= danach && t.E.some((e) => P.LAND(e) && e.stufe === "hart"))) m.push({ regel: "I5", schwere: "fehler", woche: mo, text: "nach drei Vorsichtstagen bleibt eine harte Landeinheit im Rest der Woche" });
    if (restE > rest + 0.1) m.push({ regel: "I5", schwere: "fehler", woche: mo, text: `Erholung rechnet den Rest länger (${restE.toFixed(1)} h statt ${rest.toFixed(1)} h)` });
    m.push(...P.pruefeVerteilung(e2, { koppel: false }), ...P.pruefeStabil(e2));
  }
  return zeile(id, "I Nicht trainiert", name, opt.erwartung || "der Coach ändert nichts still; nach zwei geplanten Trainingstagen ohne Aktivität holt er nichts nach (Hinweis); sonst nur Vorschläge, die die Regeln einhalten und die Woche nicht über Mein Plan heben",
    `${trainTage.length} geplante Trainingstage ohne Aktivität; Vorschläge: ${anl.join(", ") || "keine"}; Hinweis «Pause»: ${pauseIst ? "ja" : "nein"}; angenommen ${angenommen}; Gemachtes + Rest ${(gemacht + rest).toFixed(1)} h von ${geplantH.toFixed(1)} h`, `${liste(geplant)}`, m, { sim });
}
/** V9.99.112 checkin-wirkung (Silas am 17.12.2026: «bei enduco wird beim Check-in angepasst – kann die Seite das auch?»): was ein Check-in am Plan ändert.
 *  J1 sehr schlechte Werte + Ja zur Ampel → nur die harte Einheit des Tages wird locker; J2 Schmerz an Wade/Achilles → Coach schlägt vor (nie still), nach Ja sind die Läufe der nächsten Tage locker;
 *  J3 drei schlechte Morgen in Folge → «Woche anpassen?» und der Rest der Woche wird leichter; J4 Krankheitszeichen → Ruhetag, danach wird nichts nachgeholt. */
const SCHLECHT = { schlaf: 7, muede: 7, muskel: 6, stress: 7 };
async function checkinWirkung(id, name, tage, opt) {
  const sim = simMit([rennen(22, "A", "halb", "Halbdistanz")]), m = [];
  if (opt.hart) {                                                             // erster Tag ab dem 26.1. mit einer harten Landeinheit (Di bis Do), die folgenden Tage hängen daran
    await spiele(sim, START, "2027-01-24");
    const W0 = P.wochenListe(sim, "2027-01-25", 1)[0], t0 = W0.tage.find((t) => t.wt >= 2 && t.wt <= 4 && t.E.some((e) => P.LAND(e) && e.stufe === "hart"));
    if (!t0) return zeile(id, "J Check-in", name, opt.erwartung, "keine harte Landeinheit Di bis Do in der Testwoche", "", [{ regel: "J0", schwere: "fehler", woche: "2027-01-25", text: "Testwoche ohne harte Einheit Di bis Do" }], { sim });
    tage = tage.map((_, i) => addDays(t0.date, i));
  }
  const d0 = tage[0], mo = P.montag(d0);
  await spiele(sim, opt.hart ? "2027-01-25" : START, addDays(d0, -1));
  const vor = P.wochenListe(sim, mo, 3), tpl0 = (W, d) => W[0].tage.find((t) => t.date === d);
  const nehmen = [];
  let letzte = null;
  for (const d of tage) {
    const info = await sim.tag(d, { checkin: () => ({ wahl: opt.wahl || SCHLECHT, extra: opt.extra || {} }), ampel: () => "akzeptieren", ausfuehren: () => [],
      coach: (dd, vorschlaege) => (opt.coachJa ? vorschlaege.filter((p) => p.anlass === opt.coachJa).map((p) => p.id) : []) });
    letzte = info; nehmen.push(info.coach.map((p) => p.anlass).join("+") || "–");
  }
  const nach = P.wochenListe(sim, mo, 3);
  const aend = [];
  for (const t of nach[0].tage) { const v = tpl0(vor, t.date); const a = (v ? v.E : []).map((e) => `${e.sport}${e.id}${e.dauer}`).join("+"), b = t.E.map((e) => `${e.sport}${e.id}${e.dauer}`).join("+"); if (a !== b) aend.push(`${t.date.slice(5)} ${a || "-"} → ${b || "-"}`); }
  m.push(...P.pruefeVerteilung(nach, { koppel: false }), ...P.pruefeStabil(nach));
  const tDay = tpl0(nach, d0), tVor = tpl0(vor, d0), hartVor = tVor.E.some((e) => P.LAND(e) && e.stufe === "hart"), hartNach = tDay.E.some((e) => P.LAND(e) && e.stufe === "hart");
  if (opt.pruefe) m.push(...(await opt.pruefe({ sim, vor, nach, mo, d0, tage, aend, hartVor, hartNach, letzte, nehmen, add: (regel, text) => m.push({ regel, schwere: "fehler", woche: mo, text }) }) || []));
  if (P.stunden(nach[0]) > P.stunden(vor[0]) + 0.3) m.push({ regel: "J0", schwere: "fehler", woche: mo, text: `der Check-in macht die Woche länger (${P.stunden(vor[0]).toFixed(1)} → ${P.stunden(nach[0]).toFixed(1)} h)` });
  return zeile(id, "J Check-in", name, opt.erwartung, `${tage.length} Check-in(s); Coach-Vorschläge je Tag: ${nehmen.join(" | ")}; geänderte Tage: ${aend.length ? aend.join("; ") : "keine"}; Woche ${P.stunden(vor[0]).toFixed(1)} → ${P.stunden(nach[0]).toFixed(1)} h`, `${liste(vor)}`, m, { sim });
}
const eigenesSchwimmen = (tag, min) => (sim, mo) => sim.aendern(mo, { art: "hinzufuegen", date: tag, einheit: { vorlage: "schwimm_locker", dauer: min, quelle: "eigen" } });
const ketteMax = (n, text) => (vor, nach, mo) => (schwimmKette(nach) > n ? [{ regel: "G1", schwere: "fehler", woche: mo, text: `${text}: ${schwimmKette(nach)} Schwimmtage hintereinander (${schwimmTage(nach)})` }] : []);

/* ================================================================ K  Kraft und lange Einheit, hart und lang (19.12.2026, Plan-Fehler Krafttraining verdrängt den langen Lauf) */
/** Tageswerte setzen wie die Seite (Verfügbarkeit je Datum): werte = [[Wochentag 1–7, Minuten, Sportarten | null]] für die Woche ab Montag mo. Eine Neuberechnung am Ende. */
function tageswerte(sim, mo, werte) {
  for (const [wt, min, sport] of werte) {
    const e = sim.win.V66.vfEintrag({ date: addDays(mo, wt - 1) }, { min, sport }, new sim.win.Date().toISOString());
    sim.D.plan_verfuegbarkeit = sim.D.plan_verfuegbarkeit.filter((x) => x.id !== e.id).concat([e]);
  }
  sim.S.neu();
}
/** Krafttraining automatisch (Mo, Di, Mi, Fr, Sa, So, 90 min) und lange Einheiten (Lauf Do und So, Rad Sa und So) wie in den Einstellungen von Silas (erfundene Werte im Simulator). */
const kraftAuto90 = (sim) => peSetzen(sim, "pe-kraft", { aktiv: true, modus: "auto", tage: [1, 2, 3, 5, 6, 7], dauer: 90 });
const langTage = (sim) => peSetzen(sim, "pe-lang", { lauf: [4, 7], rad: [6, 7] });
/** Tag der langen Einheit je Sportart einer Woche (aus wochenListe), z. B. { lauf: "2027-01-24", rad: "2027-01-23" }. */
const langTageVon = (w) => { const o = {}; for (const t of w.tage) for (const e of t.E) if (e.lang) o[e.sport] = t.date; return o; };

async function kraftLang() {
  // Tageswerte der Wochen 4.1. bis 1.2.2027 knapp: Di 240, Mi 75 nur Schwimmen, Fr 150 nur Schwimmen, Sa 195, So 90 (Mo 0, Do 150 nach Standard); dieselben Wochen mit und ohne Kraft
  const MONTAGE = ["2027-01-04", "2027-01-11", "2027-01-18", "2027-01-25", "2027-02-01"], WERTE = [[2, 240, null], [3, 75, ["schwimm"]], [5, 150, ["schwimm"]], [6, 195, null], [7, 90, null]];
  const bau = async (kraft) => {
    const sim = simMit([rennen(22, "A", "halb", "Halbdistanz")]);
    if (kraft) await kraftAuto90(sim);
    await langTage(sim);
    for (const mo of MONTAGE) tageswerte(sim, mo, WERTE);
    return sim;
  };
  const mit = await bau(true), ohne = await bau(false);
  const Wm = P.wochenListe(mit, MONTAGE[0], MONTAGE.length), Wo = P.wochenListe(ohne, MONTAGE[0], MONTAGE.length), m = [];
  m.push(...P.pruefeVerteilung(Wm, { kraft: true }), ...P.pruefeStabil(Wm));
  // K1: das Krafttraining verdrängt keine lange Einheit auf einen anderen Tag und kostet höchstens 1 h Wochenzeit (sonst fällt es in dieser Woche aus, mit Hinweis)
  let kraftTage = 0, ausgelassen = 0;
  Wm.forEach((w, i) => {
    const a = langTageVon(w), b = langTageVon(Wo[i]);
    for (const sp of Object.keys(b)) if (a[sp] !== b[sp]) m.push({ regel: "K1", schwere: "fehler", woche: w.mo, text: `lange Einheit ${sp === "lauf" ? "Lauf" : "Rad"} ${b[sp] ? "von " + b[sp].slice(5) : ""} ${a[sp] ? "auf " + a[sp].slice(5) : "entfällt"} (Krafttraining verdrängt sie)` });
    if (P.stunden(Wo[i]) - P.stunden(w) > 1.01) m.push({ regel: "K1", schwere: "fehler", woche: w.mo, text: `Woche ${P.stunden(w).toFixed(1)} h mit Kraft gegen ${P.stunden(Wo[i]).toFixed(1)} h ohne (mehr als 1 h weniger)` });
    if (w.tage.some((t) => t.E.some((e) => e.sport === "kraft"))) kraftTage++;
    else if (w.hinweise.some((h) => /Krafttraining in dieser Woche ausgelassen: kein Tag ohne Verdrängung/.test(h))) ausgelassen++;
  });
  return zeile("K1", "K Kraft und lange Einheit", "Krafttraining automatisch (90 min) bei knappen Tageswerten (Di 240, Mi/Fr nur Schwimmen, Sa 195, So 90 min)",
    "das Krafttraining verdrängt keine lange Einheit auf einen anderen Tag, kein «hart und lang am selben Tag», höchstens 1 h weniger Wochenzeit; sonst fällt es in dieser Woche aus (Hinweis in der Woche)",
    `${kraftTage} Wochen mit Krafttraining, ${ausgelassen} ausgelassen; mit Kraft ${Wm.map((w) => P.stunden(w).toFixed(1)).join("/")} h, ohne ${Wo.map((w) => P.stunden(w).toFixed(1)).join("/")} h`,
    `${liste(Wm)} (ohne Kraft ${liste(Wo)})`, m, { sim: mit, W: Wm });
}

async function hartUndLang() {
  // ohne Krafttraining: am Sonntag nur 30 min Zeit, Do 150 min mit Rad-Schlüsseleinheit und CSS – der lange Lauf (Do/So gewählt) hat nur am Dienstag Platz, wo auch der harte Lauf steht
  const sim = simMit([rennen(22, "A", "halb", "Halbdistanz")]);
  await langTage(sim);
  const MONTAG = "2027-01-25", WERTE = [[2, 240, null], [3, 75, ["schwimm"]], [5, 150, ["schwimm"]], [6, 195, null], [7, 30, null]];
  tageswerte(sim, MONTAG, WERTE);
  const W = P.wochenListe(sim, MONTAG, 3), m = [];
  m.push(...P.pruefeVerteilung(W, {}), ...P.pruefeStabil(W));
  const w = W[0], ds = w.tage.find((t) => t.E.some((e) => e.lang && e.sport === "lauf")), d2 = w.tage.find((t) => t.E.some((e) => e.lang && e.sport === "lauf") && t.E.some((e) => e.stufe === "hart" && P.LAND(e)));
  if (!ds) m.push({ regel: "K2", schwere: "fehler", woche: w.mo, text: "der lange Lauf fehlt in der Woche (er wird gekürzt, verlegt oder umbenannt, nie still gestrichen)" });
  if (d2) m.push({ regel: "K2", schwere: "fehler", woche: w.mo, text: `${d2.date.slice(5)}: harter Lauf und langer Lauf am selben Tag` });
  // jede Änderung steht in den Hinweisen der Woche (alt → neu)
  const hl = w.hinweise.filter((h) => /hart und lang/.test(h));
  return zeile("K2", "K Kraft und lange Einheit", "Hart und lang an Land: nur ein Tag mit Platz für den langen Lauf (So 30 min), ohne Krafttraining",
    "nie ein harter und ein langer Lauf oder eine harte und eine lange Ausfahrt am selben Tag; geht es nicht anders: die lange Einheit kürzen, dann die harte verlegen oder locker stellen, zuletzt weglassen – jedes Mal mit Hinweis (alt → neu)",
    `langer Lauf ${ds ? ds.date.slice(5) : "fehlt"}; Hinweise «hart und lang»: ${hl.length}; Woche ${P.stunden(w).toFixed(1)} h`, liste(W), m, { sim, W });
}

const ALLE = [
  () => aufbau(4, "A1"), () => aufbau(8, "A2"), () => aufbau(12, "A3"), () => aufbau(16, "A4"), () => aufbau(20, "A5"), () => aufbau(26, "A6"), () => aufbau(40, "A7"),
  () => grenzfall("Rennen in 2 Jahren (A, Langdistanz)", "A8", [rennen(104, "A", "lang", "Langdistanz")], 60),
  () => renntage(),
  () => verteilung("Kraft automatisch (60 min) im Plan", "C1", kraftSetzen, { kraft: true }),
  () => verteilung("Wenig Wochenzeit: Di–Fr 1 h, Sa/So 3 h (Verfügbarkeit knapp)", "C2", async (sim) => {
    for (let wt = 1; wt <= 7; wt++) { const v = sim.win.V66.vfEintrag({ wt }, { min: wt === 1 ? 0 : wt >= 6 ? 180 : 60, sport: null }, new sim.win.Date().toISOString()); sim.D.plan_verfuegbarkeit = sim.D.plan_verfuegbarkeit.filter((x) => x.id !== v.id).concat([v]); }
    sim.S.neu();
  }, { schwimmMin: 1, knapp: true }),
  () => krank(3, 3, "Krank ab Mittwoch, 3 Tage (Rückkehr Samstag)", "E1"),
  () => krank(14, 3, "Krank ab Mittwoch, 2 Wochen (Rückkehr Mittwoch)", "E2"),
  () => krank(2, 3, "Krank ab Mittwoch, 2 Tage (kurz)", "E3"),
  () => krank(21, 3, "Verletzt ab Mittwoch, 3 Wochen", "E4", "verletzt"),
  () => krank(10, 3, "Trainingspause ab Mittwoch, 10 Tage", "E5", "pause"),
  () => krank(5, 3, "Trainingspause ab Mittwoch, 5 Tage (kurz)", "E15", "pause"),
  () => urlaub("2027-03-08", "2027-03-14", "Urlaub 1 Woche (Mo–So)", "E6"),
  () => urlaub("2027-03-06", "2027-03-19", "Urlaub 2 Wochen (Sa–Fr)", "E7"),
  () => lager("2027-03-06", "2027-03-20", 130, "Trainingslager 2 Wochen (130 %, Sa–Sa)", "E8"),
  () => lager("2027-03-10", "2027-03-14", 130, "Trainingslager 5 Tage (Mi–So)", "E9"),
  () => verpasst("2027-01-12", "E10", "Di"), () => verpasst("2027-01-14", "E14", "Do"), () => wenigerZeit(), () => checkinHoch(), () => zweiSportarten(), () => nurEineSportart("rad", "E16"), () => nurEineSportart("lauf", "E17"),
  () => rueckkehrCoach(3, 3, null, "E18", "Krankheit (3 Tage)"), () => rueckkehrCoach(14, 3, null, "E19", "Krankheit (2 Wochen)"), () => rueckkehrCoach(10, 3, "pause", "E20", "Pause (10 Tage)"), () => rueckkehrCoach(21, 3, "verletzt", "E21", "Verletzung (3 Wochen)"),
  () => neuBerechnenZweimal(), () => kleineAenderung(),
  () => grenzfall("Rennen in dieser Woche (A am Sonntag)", "F4", [rennen(0, "A", "halb", "Halbdistanz")], 3, { koppel: false }),
  () => grenzfall("Rennen in 2 Wochen (A)", "F5", [rennen(2, "A", "halb", "Halbdistanz")], 5, { koppel: false }),
  () => rennenGeloescht(),
  () => handAenderung("G1", "Eigenes Schwimmen am Mittwoch dazu (neben dem Kurs am Dienstag)", "die Seite setzt kein weiteres Schwimmen daneben: nie drei Schwimmtage hintereinander", eigenesSchwimmen("2027-01-27", 45), ketteMax(2, "neben dem eigenen Schwimmen")),
  () => handAenderung("G2", "Drei Tage Schwimmen von Hand (Di Kurs, Mi und Do eigen)", "was von Hand gesetzt ist, bleibt; die Seite verlängert die Kette nicht (höchstens 3 Tage)", async (sim, mo) => {
    const a = await eigenesSchwimmen("2027-01-27", 45)(sim, mo); return a || await eigenesSchwimmen("2027-01-28", 45)(sim, mo); }, ketteMax(3, "Kette von Hand")),
  () => handAenderung("G3", "Lange Ausfahrt von 180 auf 120 min kürzen", "die Woche schrumpft nicht stärker als die Kürzung; Schwimmen bleibt locker 90 min oder weniger", async (sim, mo) => {
    const K = sim.S.kontext(mo), e = K.w.tage.flatMap((t) => t.einheiten.map((x) => Object.assign({ date: t.date }, x))).find((x) => x.id === "rad_lang");
    return sim.aendern(mo, { art: "dauer", date: e.date, uid: e.uid, dauer: 120 }); }, (vor, nach, mo) => (P.stunden(vor) - P.stunden(nach) > 1.1 ? [{ regel: "G3", schwere: "fehler", woche: mo, text: `Woche schrumpft von ${P.stunden(vor).toFixed(1)} auf ${P.stunden(nach).toFixed(1)} h` }] : [])),
  () => leichteVorwoche("H1", "Vorwoche war leicht (Samstag ausgelassen), danach Erholungswoche geplant", true),
  () => leichteVorwoche("H2", "Vorwoche wie geplant, danach Erholungswoche", false),
  () => checkinWirkung("J1", "Sehr schlechter Check-in am Tag mit harter Landeinheit, Ja zur Ampel", ["x"], { hart: true, erwartung: "die harte Einheit des Tages wird locker; höchstens zwei Tage ändern sich; Woche nicht länger",
    pruefe: async (c) => { const m = []; if (c.hartVor && c.hartNach) m.push({ regel: "J1", schwere: "fehler", woche: c.mo, text: "nach Ja zur Ampel bleibt die harte Einheit" }); if (c.aend.length > 2) m.push({ regel: "J1", schwere: "fehler", woche: c.mo, text: `zu viele Tage geändert: ${c.aend.join("; ")}` }); return m; } }),
  () => checkinWirkung("J2", "Schmerz an Wade/Achilles (deutlich) an einem Tag mit harter Landeinheit, normale Werte", ["x"], { hart: true, wahl: { schlaf: 3, muede: 3, muskel: 3, stress: 3 }, extra: { schmerz: { stufe: "deutlich", ort: ["Achilles/Wade"] } },
    erwartung: "der Coach schlägt vor (Anlass «schmerz»), ändert nichts still; nach Ja sind die Läufe der nächsten drei Tage locker und nicht länger", coachJa: "schmerz",
    pruefe: async (c) => { const m = []; if (!c.nehmen.some((x) => x.includes("schmerz"))) m.push({ regel: "J2", schwere: "fehler", woche: c.mo, text: "kein Vorschlag «schmerz» trotz deutlichem Schmerz an der Wade" });
      for (let i = 0; i < 3; i++) { const t = c.nach[0].tage.find((x) => x.date === addDays(c.d0, i)); if (t && t.E.some((e) => e.sport === "lauf" && (e.stufe === "hart" || e.schluessel))) m.push({ regel: "J2", schwere: "fehler", woche: c.mo, text: `${t.date.slice(5)}: harter Lauf trotz Schmerz` }); } return m; } }),
  () => checkinWirkung("J3", "Drei schlechte Check-ins in Folge ab dem Tag mit harter Landeinheit, Ja zur Ampel", ["x", "y", "z"], { hart: true, erwartung: "ab dem dritten Tag «Vorsicht» rechnet die Seite den Rest der Woche selbst als Erholungswoche (erholung-auto-1.0): weniger Stunden, keine harte Landeinheit mehr, gesperrte Tage bleiben",
    pruefe: async (c) => { const m = []; const K = c.sim.S.kontext(c.mo), W = c.sim.win.V74UI; const restVor = c.vor[0].tage.filter((t) => t.date > c.tage[2]).reduce((x, t) => x + t.E.reduce((y, e) => y + e.dauer, 0), 0) / 60;
      W.erholungKarte(c.tage[2], K); for (let i = 0; i < 60 && W.autoErholungZustand(c.mo) === "laeuft"; i++) await new Promise((r) => setTimeout(r, 25)); c.sim.S.neu();
      const z = W.autoErholungZustand(c.mo); if (z !== "fertig") m.push({ regel: "J3", schwere: "fehler", woche: c.mo, text: `nach drei Vorsichtstagen rechnet die Seite die Woche nicht um (Zustand: ${z})` });
      const e2 = P.wochenListe(c.sim, c.mo, 2), rest = e2[0].tage.filter((t) => t.date > c.tage[2]); const restH = rest.reduce((x, t) => x + t.E.reduce((y, e) => y + e.dauer, 0), 0) / 60;
      const hart = rest.filter((t) => t.E.some((e) => P.LAND(e) && e.stufe === "hart")); if (hart.length) m.push({ regel: "J3", schwere: "fehler", woche: c.mo, text: `nach der Umrechnung bleibt hart: ${hart.map((t) => t.date.slice(5)).join(", ")}` });
      if (restH > restVor + 0.1) m.push({ regel: "J3", schwere: "fehler", woche: c.mo, text: `Rest der Woche länger statt kürzer (${restVor.toFixed(1)} → ${restH.toFixed(1)} h)` });
      m.push(...P.pruefeVerteilung(e2, { koppel: false }), ...P.pruefeStabil(e2)); return m; } }),
  () => checkinWirkung("J4", "Krankheitszeichen im Check-in am Tag mit harter Landeinheit, danach ohne Training", ["x"], { hart: true, wahl: { schlaf: 5, muede: 6, muskel: 5, stress: 4 }, extra: { krank: ["Erkältung"] }, erwartung: "Ruhetag; am Tag danach holt der Coach nichts nach und verlängert nichts",
    pruefe: async (c) => { const m = []; const t = c.nach[0].tage.find((x) => x.date === c.d0); if (t && t.E.some((e) => P.LAND(e) && (e.stufe === "hart" || e.lang))) m.push({ regel: "J4", schwere: "fehler", woche: c.mo, text: "am Krankheitstag bleibt eine harte oder lange Einheit" });
      const info = await c.sim.tag(addDays(c.d0, 1), { ausfuehren: () => [], ampel: () => null }); const auf = info.coach.filter((p) => ["umfang", "ausgefallen", "nachholen"].includes(p.anlass)); if (auf.length) m.push({ regel: "J4", schwere: "fehler", woche: c.mo, text: `am Tag nach der Krankheit holt der Coach nach: ${auf.map((p) => p.anlass).join(", ")}` }); return m; } }),
  () => nichtTrainiert("I1", "Lange Ausfahrt am Samstag ausgelassen (Rest wie geplant)", "2027-01-30", 1, { nurLang: true, erwartung: "kein Doppeln der langen Einheit; nichts still geändert; die Woche bleibt unter Mein Plan" }),
  () => nichtTrainiert("I2", "Ein lockeres Rad am Mittwoch ausgelassen", "2027-01-27", 1),
  () => nichtTrainiert("I3", "Zwei Tage hintereinander nichts (Di und Mi)", "2027-01-26", 2),
  () => nichtTrainiert("I4", "Drei Tage hintereinander nichts (Di bis Do)", "2027-01-26", 3),
  () => nichtTrainiert("I5", "Eine ganze Woche nichts (Di bis So), Montag danach", "2027-01-26", 6),
  () => nichtTrainiert("I6", "Drei Tage nichts, danach «Rest der Woche wie Erholung»", "2027-01-26", 3, { erholung: true }),
  () => handAenderung("G4", "Alle Schwimmeinheiten einer Woche gelöscht", "bleibt gelöscht (bewusst), kein heimlicher Ersatz; Rad und Laufen nehmen nur zu, wo die Grenzen es erlauben", async (sim, mo) => {
    const K = sim.S.kontext(mo); for (const e of K.w.tage.flatMap((t) => t.einheiten.map((x) => Object.assign({ date: t.date }, x))).filter((x) => /^schwimm/.test(x.id))) { const f = await sim.aendern(mo, { art: "entfernen", date: e.date, uid: e.uid }); if (f) return f; } return null; },
    (vor, nach, mo) => (nach.min.schwimm > 0 ? [{ regel: "G4", schwere: "fehler", woche: mo, text: `gelöschtes Schwimmen kam zurück (${nach.min.schwimm} min)` }] : [])),
  () => kraftLang(), () => hartUndLang(),
];

/** Alle Szenarien laufen lassen → [{ id, gruppe, name, erwartung, ergebnis, ok, meldungen, beleg }] (ohne sim und W). opt.nur = [Kennungen]. */
async function laufen(opt) {
  opt = opt || {};
  const out = [];
  for (const f of ALLE) {
    let z;
    try { z = await f(); } catch (e) { z = { id: "?", gruppe: "?", name: String(f).slice(0, 60), erwartung: "", ergebnis: "Fehler: " + (e && e.stack ? e.stack.split("\n").slice(0, 3).join(" ") : e), ok: false, meldungen: [{ regel: "X", schwere: "fehler", woche: START, text: String(e && e.message || e) }], beleg: "" }; }
    if (opt.nur && !opt.nur.includes(z.id)) continue;
    delete z.sim; delete z.W; delete z.vorher; delete z.u;
    out.push(z);
  }
  return out;
}

module.exports = { laufen, ALLE, START, sonntagNach, kurzMeld, tageText, peSetzen, simMit, tageswerte, kraftAuto90, langTage, langTageVon, rennen };
