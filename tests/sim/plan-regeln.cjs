/* Plan-Qualität (Chat 8, 13.12.2026): Regeln, nach denen ein Wochenplan trainingstechnisch Sinn macht, als Prüfungen.
   Arbeitet mit dem Simulator (tests/sim/lauf.cjs) und erfundenen Daten; echte Werte kommen hier nie vor.
   Jede Prüfung liefert Meldungen { regel, schwere: "fehler" | "hinweis", woche, text }.
   «fehler» = belegbarer Regelverstoss ohne Zielkonflikt (Test schlägt fehl), «hinweis» = Geschmacks- oder Abwägungsfrage (nur gemeldet).
   Quellen der Regeln: Seiler 2010 (Intensitätsverteilung etwa 80/20), Treff et al. 2019 (Polarisationsindex), Mujika & Padilla 2003 und
   Bosquet et al. 2007 (Taper: etwa 8–14 Tage, Umfang um 40–60 % senken, Intensität und Häufigkeit halten), übliche Praxis für Steigerung
   (höchstens etwa 10 % je Woche) und Entlastungswochen (alle 3–4 Wochen, rund zwei Drittel des Umfangs). */
"use strict";
const { simulator, addDays, wochentag, stufe } = require("./lauf.cjs");
const { athlet } = require("./athlet.cjs");

const LAND = (e) => e.sport === "rad" || e.sport === "lauf";
/** Eine «lange Einheit» im Sinn der Regeln: so benannt UND wirklich lang (Rad ab 150 min, Laufen ab 75 min); die gekürzten «langen» Einheiten der Erholungswochen zählen nicht. */
const LANG_MIN = { rad: 150, lauf: 75 };
const SPORTEN = ["schwimm", "rad", "lauf"];
const montag = (iso) => addDays(iso, 1 - wochentag(iso));
const wochenAbstand = (a, b) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 6048e5);
const tageAbstand = (a, b) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 864e5);

/** Erfundener Athlet für die Szenarien: 16 Wochen Geschichte (rund 12 h je Woche), Verfügbarkeit Mo frei, Di–Fr 2:30 h, Sa und So 5 h.
 *  opt = { start, seed, rennen: [{ name, short, date, prio, klasse }], wochen } */
function athletPQ(opt) {
  opt = opt || {};
  const start = opt.start || "2026-12-14", D = athlet(start, { seed: opt.seed || 3, wochen: opt.wochen || 16 });
  D.config.races = (opt.rennen || [{ name: "Halbdistanz (Sim)", short: "Halbdistanz", date: "2027-06-13", prio: "A", klasse: "halb" }]).map((r) => Object.assign({}, r));
  return D;
}

/** Simulator mit erfundenem Athleten. Ereignisse (Krank, Urlaub, Lager …) setzt `ereignis.cjs`-ähnlich der Aufrufer über sim.D / sim.win. */
function neuePlanSim(opt) {
  opt = opt || {};
  const D = opt.D || athletPQ(opt), start = (opt.start || "2026-12-14");
  const sim = simulator({ D, start, einstellungen: opt.einstellungen });
  sim.start = start;
  return sim;
}

/** Eine Einheit in die Form für die Regeln bringen. */
function norm(e) {
  return { sport: e.sport, art: e.art || "", id: e.id || "", titel: e.titel || "", dauer: e.dauer || 0, stufe: stufe(e), test: e.test || (e.art === "test" ? e.id : null),
    lang: e.art === "lang" && (e.dauer || 0) >= (LANG_MIN[e.sport] || 1e9), langName: e.art === "lang", koppel: e.art === "koppel", schluessel: !!e.schluessel || e.art === "schluessel" || e.art === "schluessel_s", kurs: e.art === "kurs",
    eigen: !!e.quelle && e.quelle !== "vorschlag", gesperrt: !!e.gesperrt, hart: (e.minuten && e.minuten.hart) || 0, mittel: (e.minuten && e.minuten.mittel) || 0 };
}

/** n Wochen ab dem Montag «von» wie die Seite sie plant (Mein Plan, Verteilung, Ampel-Schicht). */
function wochenListe(sim, von, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const mo = addDays(montag(von), 7 * i), K = sim.S.kontext(mo), w = K && K.w;
    if (!w) { out.push({ mo, fehlt: true, tage: [], min: { schwimm: 0, rad: 0, lauf: 0, total: 0 }, zonen: { locker: 0, mittel: 0, hart: 0 } }); continue; }
    const tage = w.tage.map((t) => ({ date: t.date, wt: wochentag(t.date), rennen: !!t.rennen, verf: K.verf ? K.verf(t.date) : null,
      E: (t.einheiten || []).filter((e) => e.art !== "mobility").map(norm) }));
    const min = { schwimm: 0, rad: 0, lauf: 0 };
    for (const t of tage) for (const e of t.E) if (SPORTEN.includes(e.sport)) min[e.sport] += e.dauer;
    min.total = min.schwimm + min.rad + min.lauf;
    let locker = 0, mittel = 0, hart = 0;
    for (const t of tage) for (const e of t.E) if (LAND(e)) { hart += e.hart; mittel += e.mittel; locker += Math.max(0, e.dauer - e.hart - e.mittel); }
    out.push({ mo, phase: w.phase, erh: !!w.erholung, taper: !!w.taper, ziel: w.stunden, modell: w.modell, hinweise: w.hinweise || [], tage, min, zonen: { locker, mittel, hart },
      rennen: tage.filter((t) => t.rennen).map((t) => t.date), eigenplan: !!w.eigenplan, festgehalten: !!w.festgehalten, K });
  }
  return out;
}

/** Alle Einheiten einer Woche als flache Liste mit Tag. */
const einheiten = (w) => w.tage.flatMap((t) => t.E.map((e) => Object.assign({ date: t.date, wt: t.wt }, e)));
const istB = (w) => String(w.phase || "").startsWith("B-Rennen");
const istRennwoche = (w) => w.taper || istB(w) || (w.rennen && w.rennen.length > 0);
const stunden = (w) => w.min.total / 60;

/* ------------------------------------------------------------------ Aufbau */
/** Aufbau: Phasenfolge, Rhythmus, Steigerung, Spitze, Verfügbarkeit. opt = { spitzeH (Obergrenze der Seite), lagerWochen: Set der Montage mit Trainingslager, abHeute } */
function pruefeAufbau(W, opt) {
  opt = opt || {};
  const m = [], add = (regel, schwere, w, text) => m.push({ regel, schwere, woche: w.mo, text });
  const rang = { Grundlage: 0, Aufbau: 1, Wettkampfspezifisch: 2, Taper: 3 };
  let letzt = -1, ziel = null;
  // A1 Phasen laufen vorwärts bis zum Rennen (B-Rennen und die Erholung danach sind eingeschoben)
  for (const w of W) {
    if (w.fehlt) { add("A0", "fehler", w, "Woche konnte nicht geplant werden"); continue; }
    const r = rang[w.phase];
    if (r === undefined) continue;
    if (r < letzt && letzt !== 3) add("A1", "fehler", w, `Phase «${w.phase}» nach einer späteren Phase (Reihenfolge Grundlage → Aufbau → Wettkampfspezifisch → Taper)`);
    if (r === 3 && letzt !== 3) ziel = w.mo;
    if (letzt === 3 && r < 3 && !opt.mehrereRennen) add("A1", "hinweis", w, `nach dem Taper beginnt wieder «${w.phase}» (zweites Hauptrennen?)`);
    letzt = r;
  }
  // A2 Rhythmus: höchstens drei Belastungswochen hintereinander (3:1)
  let serie = 0;
  for (const w of W) {
    if (w.fehlt || istRennwoche(w)) { serie = 0; continue; }
    if (w.erh) serie = 0; else serie++;
    if (serie > 3 && !(opt.lagerWochen && opt.lagerWochen.has(w.mo))) add("A2", serie > 4 ? "fehler" : "hinweis", w, `${serie}. Belastungswoche in Folge (Rhythmus 3:1 bis 4:1, danach Erholung)`);
  }
  // A3 Erholungswoche: weniger als die Belastungswoche davor (höchstens 80 %), mindestens die Hälfte; Belastung 1 danach über der Erholung
  for (let i = 1; i < W.length; i++) {
    const w = W[i], v = W[i - 1];
    if (w.fehlt || v.fehlt) continue;
    if (w.erh && !istRennwoche(w) && !v.erh && !istRennwoche(v) && v.min.total > 0) {
      const q = w.min.total / v.min.total;
      if (q > 0.8) add("A3", "fehler", w, `Erholungswoche ${stunden(w).toFixed(1)} h = ${Math.round(100 * q)} % der Woche davor (${stunden(v).toFixed(1)} h), erwartet höchstens 80 %`);
      if (q < 0.45) add("A3", "hinweis", w, `Erholungswoche nur ${Math.round(100 * q)} % der Woche davor`);
    }
    if (v.erh && !w.erh && !istRennwoche(w) && !istRennwoche(v) && w.min.total <= v.min.total) add("A3", "fehler", w, `Belastung nach der Erholung (${stunden(w).toFixed(1)} h) nicht über der Erholungswoche (${stunden(v).toFixed(1)} h)`);
  }
  // A4 Steigerung: Belastungswoche höchstens 10 % (mindestens +0,5 h Spielraum) über der letzten Belastungswoche davor; nach Erholung gegen die Woche vor der Erholung
  let ref = null;
  for (const w of W) {
    if (w.fehlt || istRennwoche(w)) { if (istRennwoche(w)) ref = null; continue; }
    if (w.erh) continue;
    const hh = stunden(w);
    if (hh < 2) { ref = null; continue; }                              // Pause (Urlaub, Krankheit): danach beginnt die Steigerung neu
    if (ref != null && !(opt.lagerWochen && opt.lagerWochen.has(w.mo)) && hh > ref * 1.1 + 0.5 + 0.26) add("A4", hh > ref * 1.2 + 0.5 + 0.26 ? "fehler" : "hinweis", w, `Steigerung von ${ref.toFixed(1)} h auf ${hh.toFixed(1)} h (+${Math.round(100 * (hh / ref - 1))} %), erwartet höchstens +10 % bzw. +0,5 h`);
    ref = hh;
  }
  // A5 Spitze nie über der Obergrenze der Seite (Ziel der Woche + Rundung) und nie über der Verfügbarkeit
  for (const w of W) {
    if (w.fehlt) continue;
    if (opt.spitzeH && stunden(w) > opt.spitzeH + 0.5 && !(opt.lagerWochen && opt.lagerWochen.has(w.mo))) add("A5", "fehler", w, `Woche ${stunden(w).toFixed(1)} h über der Obergrenze ${opt.spitzeH} h`);
    if (opt.lagerWochen && opt.lagerWochen.has(w.mo) && stunden(w) > 20.01) add("A5", "fehler", w, `Lagerwoche ${stunden(w).toFixed(1)} h über 20 h`);
    if (typeof w.ziel === "number" && stunden(w) > w.ziel + 0.76 && !w.eigenplan) add("A5", "hinweis", w, `geplant ${stunden(w).toFixed(1)} h, Ziel der Woche ${w.ziel} h`);
    for (const t of w.tage) {
      const tot = t.E.filter((e) => SPORTEN.includes(e.sport) && !e.kurs).reduce((s, e) => s + e.dauer, 0), v0 = t.verf && typeof t.verf.min === "number" ? t.verf.min : null;
      const kursMin = t.E.filter((e) => e.kurs).reduce((s, e) => s + e.dauer, 0), v = v0 == null ? null : Math.max(0, v0 - kursMin);   // der Schwimmkurs ist ein fester Termin
      const eigen = t.E.some((e) => e.eigen || e.gesperrt);
      if (v != null && tot > v + 5 && !eigen && !t.rennen) add("A6", istRennwoche(w) ? "hinweis" : "fehler", w, `${t.date.slice(5)}: ${tot} min geplant, verfügbar ${v} min${istRennwoche(w) ? " (Rennwoche: die Seite verschiebt dort nichts und meldet es)" : ""}`);
      if (v === 0 && tot > 0 && !eigen && !t.rennen) add("A6", istRennwoche(w) ? "hinweis" : "fehler", w, `${t.date.slice(5)}: Training an einem Tag ohne Zeit`);
    }
  }
  return m;
}

/* -------------------------------------------------------------- Verteilung */
/** Verteilung innerhalb der Wochen und über die Wochengrenze. opt = { schwimmMin: Mindestzahl Schwimmeinheiten je Belastungswoche, kraft: true } */
function pruefeVerteilung(W, opt) {
  opt = opt || {};
  const m = [], add = (regel, schwere, w, text) => m.push({ regel, schwere, woche: w.mo, text });
  const tage = W.filter((w) => !w.fehlt).flatMap((w) => w.tage.map((t) => Object.assign({ w }, t)));
  const istHart = (e) => LAND(e) && e.stufe === "hart", istLang = (e) => LAND(e) && e.lang;
  for (let i = 0; i < tage.length; i++) {
    const t = tage[i], n = tage[i + 1];
    // V9.99.124 (Plan-Prüfung 21.12.2026, 5.3): V3 gilt für Rad- und Lauf-Tests (Stufentests); der CSS-Test (Schwimmen) belastet die Beine kaum – für ihn gilt nur V3c: am Testtag selbst keine harte Einheit an Land
    const landTestE = (e) => e.test && LAND(e);
    const hart = t.E.some(istHart), lang = t.E.some(istLang), test = t.E.some(landTestE);
    const hartN = n ? n.E.some(istHart) : false, langN = n ? n.E.some(istLang) : false, testN = n ? n.E.some(landTestE) : false;
    if (t.E.some((e) => e.test && !LAND(e)) && hart) add("V3c", opt.knapp ? "hinweis" : "fehler", t.w, `CSS-Test und harte Einheit an Land am selben Tag (${t.date.slice(5)})`);
    if (hart && hartN) add("V1", opt.knapp ? "hinweis" : "fehler", t.w, `harte Einheiten an Land an zwei Tagen hintereinander (${t.date.slice(5)} und ${n.date.slice(5)})`);
    if (hart && lang) add("V2", opt.knapp ? "hinweis" : "fehler", t.w, `hart und lang an Land am selben Tag (${t.date.slice(5)})`);
    const schl = (x) => x.E.some((e) => LAND(e) && e.schluessel && !e.test);
    if (n && schl(t) && schl(n) && !(hart && hartN)) add("V1", "hinweis", t.w, `zwei Schlüsseleinheiten an Land hintereinander (${t.date.slice(5)} und ${n.date.slice(5)})`);
    if (test && hartN) add("V3", opt.knapp ? "hinweis" : "fehler", t.w, `harte Einheit direkt nach dem Test (${t.date.slice(5)} → ${n.date.slice(5)})`);
    if (test && langN && !hartN) add("V3", "hinweis", t.w, `lange Einheit direkt nach dem Test (${t.date.slice(5)} → ${n.date.slice(5)}: ${n.E.filter(istLang).map((e) => e.titel + " " + e.dauer + "'").join(" + ")})`);
    if (testN && (hart || lang)) add("V3", opt.knapp ? "hinweis" : "fehler", t.w, `hart oder lang direkt vor dem Test (${t.date.slice(5)} → ${n.date.slice(5)})`);
    const lauf = t.E.filter((e) => e.sport === "lauf");
    if (lauf.length >= 3) add("V4", "fehler", t.w, `${lauf.length} Läufe am selben Tag (${t.date.slice(5)})`);
    if (opt.kraft && n && t.E.some((e) => e.sport === "kraft") && hartN) add("V5", "fehler", t.w, `harte Einheit am Tag nach dem Krafttraining (${n.date.slice(5)})`);
    const lang2 = t.E.filter(istLang);
    if (lang2.length > 1) add("V2", "hinweis", t.w, `zwei lange Einheiten an Land am selben Tag (${t.date.slice(5)}: ${lang2.map((e) => e.titel + " " + e.dauer + "'").join(" + ")})`);
    // V10/V11 (V9.99.86, erholung-test-1.0): in einer Erholungswoche nie zwei lange Einheiten an Land an einem Tag, und am Tag nach einem Rad-/Lauf-Stufentest keine lange Einheit derselben Sportart
    if (t.w.erh && !t.w.taper && lang2.length > 1) add("V10", "fehler", t.w, `Erholungswoche: zwei lange Einheiten an Land am selben Tag (${t.date.slice(5)}: ${lang2.map((e) => e.titel + " " + e.dauer + "'").join(" + ")})`);
    if (t.w.erh && !t.w.taper && n && n.w === t.w) for (const x of t.E.filter((e) => e.test && (e.sport === "rad" || e.sport === "lauf"))) if (n.E.some((e) => istLang(e) && e.sport === x.sport)) add("V11", "fehler", t.w, `Erholungswoche: lange ${x.sport === "lauf" ? "Lauf" : "Rad"}-Einheit direkt nach dem Stufentest (${t.date.slice(5)} → ${n.date.slice(5)})`);
  }
  for (const w of W) {
    if (w.fehlt || istRennwoche(w)) continue;
    const E = einheiten(w);
    // V6 Intensitätsverteilung an Land (Seiler: etwa 80/20; Treff: PI > 2 = polarisiert); Erholungswochen ausgenommen
    const z = w.zonen, tot = z.locker + z.mittel + z.hart;
    if (tot > 0 && !w.erh) {
      const l = z.locker / tot, h = z.hart / tot, mi = z.mittel / tot;
      if (l < 0.7) add("V6", "fehler", w, `nur ${Math.round(100 * l)} % locker an Land (erwartet mindestens 70 %)`);
      if (h > 0.25) add("V6", "fehler", w, `${Math.round(100 * h)} % hart an Land (erwartet höchstens 25 %)`);
      if (mi > 0.3) add("V6", "hinweis", w, `${Math.round(100 * mi)} % mittlere Zone (Z3) an Land, viel für eine Grundlagenphase`);
    }
    // V7 Schwimmhäufigkeit (Schwäche): mindestens zwei Einheiten, sobald das Schwimmen Zeit hat
    const sw = E.filter((e) => e.sport === "schwimm");
    if (!w.erh && opt.schwimmMin && sw.length < opt.schwimmMin) add("V7", "fehler", w, `nur ${sw.length} Schwimmeinheit(en), erwartet mindestens ${opt.schwimmMin}`);
    if (w.min.total > 0 && opt.schwimmAnteil && w.min.schwimm / w.min.total < opt.schwimmAnteil && !w.erh) add("V7", "hinweis", w, `Schwimmen nur ${Math.round(100 * w.min.schwimm / w.min.total)} % der Woche`);
    // V8 lange Einheiten: höchstens eine je Sportart und Woche
    for (const sp of ["rad", "lauf"]) if (E.filter((e) => e.sport === sp && e.lang).length > 1) add("V8", "fehler", w, `mehr als eine lange Einheit ${sp}`);
  }
  // V9 Koppeleinheiten vor dem Rennen: in Wettkampfspezifisch mindestens in jeder zweiten Belastungswoche, die letzte nicht später als drei Wochen vor dem Taper
  const spez = W.filter((w) => !w.fehlt && w.phase === "Wettkampfspezifisch" && !w.erh);
  const mitK = spez.filter((w) => einheiten(w).some((e) => e.koppel));
  if (spez.length >= 3 && opt.koppel !== false) {
    if (mitK.length < Math.floor(spez.length / 2)) add("V9", opt.knapp ? "hinweis" : "fehler", spez[0], `nur ${mitK.length} von ${spez.length} Belastungswochen der spezifischen Phase mit Koppellauf`);
    const taper = W.find((w) => !w.fehlt && w.taper);
    const letzte = mitK.filter((w) => !w.taper).pop();
    if (taper && letzte && wochenAbstand(letzte.mo, taper.mo) > 3) add("V9", opt.knapp ? "hinweis" : "fehler", letzte, `letzter Koppellauf ${wochenAbstand(letzte.mo, taper.mo)} Wochen vor dem Taper (erwartet höchstens 3)`);
    for (const w of spez) for (const h of w.hinweise) if (/Koppellauf.*entfällt/.test(h)) add("V9", opt.knapp ? "hinweis" : "fehler", w, `Koppellauf gestrichen: ${h}`);
  }
  return m;
}

/* -------------------------------------------------------- Tests und Laktat */
/** Tests: nie im Taper, in der Rennwoche und der Woche nach einem Rennen, Abstand gleicher Tests, nicht in der Sperre nach Krankheit. opt = { sperre: [von, bis] } */
function pruefeTests(W, opt) {
  opt = opt || {};
  const m = [], add = (regel, schwere, w, text) => m.push({ regel, schwere, woche: w.mo, text });
  const last = {};
  W.forEach((w, i) => {
    if (w.fehlt) return;
    for (const t of w.tage) for (const e of t.E) {
      if (!e.test) continue;
      const stufentest = /stufentest/.test(e.test) || /test_(rad|lauf)/.test(e.id);
      const art = e.id || e.test;
      if (w.taper && stufentest) add("T1", "fehler", w, `${e.titel} im Taper (${t.date.slice(5)})`);
      if (w.taper && !stufentest) add("T1", "hinweis", w, `${e.titel} im Taper (${t.date.slice(5)})`);
      if (istB(w) || (w.rennen && w.rennen.length)) add("T1", "fehler", w, `${e.titel} in einer Rennwoche (${t.date.slice(5)})`);
      const v = W[i - 1];
      if (v && !v.fehlt && (v.rennen && v.rennen.length) && stufentest) add("T1", "fehler", w, `${e.titel} in der Woche nach einem Rennen (${t.date.slice(5)})`);
      if (stufentest && !w.erh && !W[i - 1]?.erh && w.phase !== "Grundlage") add("T2", "hinweis", w, `${e.titel} (${t.date.slice(5)}) weder in einer Erholungswoche noch in der Woche danach`);
      if (last[art] && tageAbstand(last[art], t.date) < 28) add("T3", "fehler", w, `${e.titel}: nur ${tageAbstand(last[art], t.date)} Tage nach dem vorigen gleichen Test`);
      last[art] = t.date;
      if (opt.sperre && t.date >= opt.sperre[0] && t.date <= opt.sperre[1]) add("T4", "fehler", w, `${e.titel} (${t.date.slice(5)}) in der Sperre nach Krankheit`);
    }
  });
  // zwei Stufentests (Rad und Lauf) nicht in derselben Woche
  for (const w of W) {
    if (w.fehlt) continue;
    const s = einheiten(w).filter((e) => e.test && /stufentest/.test(e.test));
    if (s.length > 1) add("T3", "fehler", w, `${s.length} Stufentests in derselben Woche`);
  }
  return m;
}

/* ------------------------------------------------------------ Taper, Rennen */
/** Taper vor dem Hauptrennen und B/C-Rennen. opt = { rennen: [{ date, prio }] } */
function pruefeTaper(W, opt) {
  opt = opt || {};
  const m = [], add = (regel, schwere, w, text) => m.push({ regel, schwere, woche: w.mo, text });
  for (const r of opt.rennen || []) {
    const i = W.findIndex((w) => !w.fehlt && w.tage.some((t) => t.date === r.date));
    if (i < 0) continue;
    const w = W[i], t = w.tage.find((x) => x.date === r.date);
    // Q1 Renntag: kein weiteres Training am selben Tag, Vortag höchstens 40 min locker, zwei Tage vorher höchstens 45 min
    const andere = t.E.filter((e) => SPORTEN.includes(e.sport));
    if (andere.length) add("Q1", "fehler", w, `Renntag ${r.date.slice(5)}: zusätzlich ${andere.map((e) => e.titel + " " + e.dauer + "'").join(", ")}`);
    const tg = (n) => W.flatMap((x) => x.tage).find((x) => x.date === addDays(r.date, -n));
    const mn = (x) => (x ? x.E.filter((e) => SPORTEN.includes(e.sport)).reduce((s, e) => s + e.dauer, 0) : 0), hh = (x) => (x ? x.E.some((e) => LAND(e) && (e.stufe === "hart" || e.lang)) : false);
    if (r.prio !== "C") {
      if (mn(tg(1)) > 45 || hh(tg(1))) add("Q1", "fehler", w, `Vortag des Rennens ${r.date.slice(5)}: ${mn(tg(1))} min${hh(tg(1)) ? " hart oder lang" : ""} (erwartet höchstens 45 min locker)`);
      if (hh(tg(2))) add("Q1", "fehler", w, `zwei Tage vor dem Rennen ${r.date.slice(5)} hart oder lang`);
      // Q2 die Woche nach dem Rennen: nichts Hartes oder Langes in den ersten 3 Tagen, kein Stufentest
      for (let k = 1; k <= 3; k++) { const x = tg(-k); if (x && x.E.some((e) => LAND(e) && (e.stufe === "hart" || e.lang || e.test))) add("Q2", "fehler", w, `${x.date.slice(5)}: ${k}. Tag nach dem Rennen mit harter, langer oder Testeinheit`); }
    }
    if (r.prio === "A") {
      const vor = i >= 2 ? W.slice(Math.max(0, i - 9), i - 1).filter((x) => !x.fehlt && !x.erh && !x.taper) : [];
      const peak = Math.max(0, ...vor.map((x) => stunden(x)));
      const v1 = W[i - 1];
      if (v1 && peak > 0) {
        const q = stunden(v1) / peak;
        if (q > 0.75) add("Q3", "fehler", v1, `Taper-Woche vor dem Rennen: ${stunden(v1).toFixed(1)} h = ${Math.round(100 * q)} % der Spitze (${peak.toFixed(1)} h), erwartet höchstens 75 % (Mujika: Umfang um 40–60 % senken)`);
        if (q < 0.4) add("Q3", "hinweis", v1, `Taper-Woche nur ${Math.round(100 * q)} % der Spitze`);
        const hart1 = einheiten(v1).some((e) => LAND(e) && (e.stufe === "hart" || e.stufe === "mittel" || e.schluessel));
        if (!hart1) add("Q4", "fehler", v1, "Taper-Woche ohne Intensität (Mujika: Intensität halten)");
        const n1 = einheiten(v1).length, nPeak = Math.max(...vor.map((x) => einheiten(x).length));
        if (n1 < 0.6 * nPeak) add("Q4", "hinweis", v1, `Taper-Woche mit ${n1} Einheiten (Spitze ${nPeak}); Häufigkeit halten`);
      }
      if (peak > 0 && stunden(w) > 0.6 * peak) add("Q3", "fehler", w, `Rennwoche ${stunden(w).toFixed(1)} h (ohne Rennen) = ${Math.round(100 * stunden(w) / peak)} % der Spitze`);
      const taperN = W.filter((x) => !x.fehlt && x.taper).length;
      if (taperN > 3) add("Q5", "fehler", w, `Taper ${taperN} Wochen (Mujika: etwa 8–14 Tage)`);
    }
    if (r.prio === "B") {
      const v = W[i + 1], vor = W[i - 1];
      if (v && !v.fehlt && !v.erh && !istRennwoche(v)) add("Q6", "fehler", v, `Woche nach dem B-Rennen ${r.date.slice(5)} keine Erholungswoche`);
      if (vor && !vor.fehlt && !vor.erh && !vor.taper && stunden(w) > 0.75 * stunden(vor)) add("Q6", "hinweis", w, `B-Rennwoche ${stunden(w).toFixed(1)} h, Woche davor ${stunden(vor).toFixed(1)} h`);
    }
    if (r.prio === "C") {
      for (const k of [-1, 1]) { const x = tg(-k * 0); void x; }
      const vor = tg(1), nach = tg(-1);
      for (const x of [vor, nach]) if (x && x.E.some((e) => LAND(e) && (e.stufe === "hart" || e.lang))) add("Q6", "fehler", w, `C-Rennen ${r.date.slice(5)}: ${x.date.slice(5)} hart oder lang direkt davor/danach`);
    }
  }
  return m;
}

/** Stabilität: gleiche Daten → gleicher Plan; keine leeren oder negativen Wochen. */
function momentaufnahme(W) { return JSON.stringify(W.map((w) => w.fehlt ? null : [w.mo, w.phase, w.erh, w.tage.map((t) => t.E.map((e) => `${e.sport}${e.id}${e.dauer}`).join("+"))])); }
function pruefeStabil(W) {
  const m = [], add = (regel, schwere, w, text) => m.push({ regel, schwere, woche: w.mo, text });
  for (const w of W) {
    if (w.fehlt) { add("S3", "fehler", w, "Woche fehlt"); continue; }
    if (w.min.total < 0 || !isFinite(w.min.total)) add("S3", "fehler", w, "negative oder unendliche Minuten");
    const vorhanden = w.tage.some((t) => t.verf && t.verf.min > 0);
    if (w.min.total === 0 && vorhanden && !w.rennen.length && !w.eigenplan) add("S3", "fehler", w, "leere Woche trotz Verfügbarkeit");
    for (const t of w.tage) for (const e of t.E) if (!(e.dauer > 0) && SPORTEN.includes(e.sport)) add("S3", "fehler", w, `${t.date.slice(5)}: Einheit «${e.titel}» ohne Dauer`);
  }
  return m;
}

/** Alle Prüfungen auf eine Wochenliste. */
function pruefeAlles(W, opt) { return [].concat(pruefeAufbau(W, opt), pruefeVerteilung(W, opt), pruefeTests(W, opt), pruefeTaper(W, opt), pruefeStabil(W)); }

/** Wochenliste als Text: eine Zeile je Woche (für Befund und Beleg). */
function wochenText(W) {
  return W.map((w) => w.fehlt ? `${w.mo.slice(5)} fehlt` : `${w.mo.slice(5)} ${String(w.phase || "").slice(0, 4)}${w.erh ? " E" : w.taper ? " T" : ""} ${stunden(w).toFixed(1)}h`).join(" · ");
}

module.exports = { athletPQ, neuePlanSim, wochenListe, einheiten, norm, montag, wochenAbstand, tageAbstand, stunden, istRennwoche, pruefeAufbau, pruefeVerteilung, pruefeTests, pruefeTaper, pruefeStabil, pruefeAlles,
  momentaufnahme, wochenText, addDays, wochentag, stufe, LAND };
