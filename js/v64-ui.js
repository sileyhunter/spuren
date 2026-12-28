/* V6.4 Etappe 4 · Oberfläche: Plan → «Woche nach Modell» und «Trainingsmodell», Ansicht «Wissen» (Plan → Wissen).
   Rechenlogik in js/v64.js (modell-1.0, wochenplan-1.2, tid-1.0, intensitaet-1.1, aufbau-1.2), Inhalte in js/wissen.js.
   V6.4.2: Karte «Aufbau-Check» (Plan) und «Intensität je Sportart» im Trainingsmodell (gespeichert im selben Eintrag «modell»).
   V6.4.3: «Woche nach Modell» auch für vergangene Wochen (nachgerechnet mit dem Stand vor dem Montag) mit «Vergleich mit Enduco» (vergleich-1.1;
   V6.5 vergleich-1.2: «Ich folge» je Tag, gespeichert als Eingabe «planwahl» → plan_wahl; V6.6 vergleich-1.3/1.4: «Vorschlag» ist die in Mein Plan
   bearbeitete Woche, falls es eine gibt – Stunden und Verteilung aus deinen Einheiten, gekennzeichnet «bearbeitet»; 1.4: selbst gesendete
   Workouts «IN · » sind nie Enduco)
   und Karte «Vorschlag und Enduco über die Wochen».
   Das Modell wird verschlüsselt über «Direkt speichern» gespeichert (Liste «modell» → plan_modell). Die Seite schreibt nichts nach
   Garmin oder Enduco; der Wochenvorschlag steht neben dem Enduco-Plan. Links mit data-wissen="<Kapitel>" öffnen das Wissen überall. */
(function () {
  "use strict";
  const M = (window.V64UI = window.V64UI || {});
  const $ = (id) => document.getElementById(id);
  const V64 = () => window.V64, WS = () => window.WS, V6 = () => window.V6, AN = () => window.AN, FK = () => window.FK, TR = () => window.TR;
  const UI = () => window.V5UI, V59 = () => window.V59, H = () => window.V6H, PU = () => window.PU, AB = () => window.AB;   // V9.99.39: Bausteine der Plan-Unterseiten (js/plan-unter.js, js/analyse-bausteine.js)
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let C = null, WOCHE = 0, LETZTE = null;
  const heuteISO = () => C.iso(C.today);
  const dkurz = (iso) => { const [, m, d] = iso.split("-"); return `${+d}.${+m}.`; };
  const dch = (iso) => { const [y, m, d] = iso.split("-"); return `${+d}.${+m}.${y}`; };
  const hm = (min) => window.ZEIT.min(min);   // V9.79.0 zeitformat-2.0 (wie enduco: «1 h 18 min»)
  const komma = (x) => String(x).replace(".", ",");
  const tagText = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("de-CH", { weekday: "long", day: "numeric", month: "long" });
  const SPORT_WORT = { rad: "Rad", lauf: "Laufen", schwimm: "Schwimmen", wandern: "Wandern", ski: "Ski", kraft: "Kraft", andere: "Training" };
  const spFarbe = (sp) => `var(--sp-${["rad", "lauf", "schwimm", "wandern", "ski"].includes(sp) ? sp : "andere"})`;
  const ZKURZ = { z1: "Z1", z1b: "Z1", z2: "Z2", fatmax: "FatMax", renntempo: "Renntempo", z3: "Z3 Tempo", z3o: "unter LT2", vo2: "VO2max", css: "CSS", z4: "Z4 Schwelle", test: "Test", abc: "Lauf-ABC" };
  const STUFE = { test: 0, pause: 0, z1: 1, z1b: 1.1, z2: 2, fatmax: 2.4, renntempo: 2.5, z3: 3, z3o: 3.5, css: 4, z4: 4, vo2: 5 };
  const POS = { pause: 0.25, z1: 0.5, z1b: 0.6, z2: 1.5, fatmax: 1.75, renntempo: 1.9, z3: 2.5, z3o: 2.9, css: 3.6, z4: 3.6, vo2: 4.3, test: 2.2 };
  const FARB3 = { locker: "--zc-z2", mittel: "--zc-z3", hart: "--zc-z5" };

  /* ---------- Daten ---------- */
  function wahlEintrag() {
    const f = (L) => (L || []).find((e) => e && e.id === "modell") || null;
    return f((UI().Inbox.data || {}).modell) || f(C.D.plan_modell);
  }
  const rennen = () => V6().rennenPrio(C.races ? C.races() : []);
  M.rennen = rennen;
  function saison() { try { return AN().saison(heuteISO(), rennen()); } catch (e) { console.error(e); return null; } }
  function cssAktuell(bis) {
    const L = (UI().merged ? UI().merged("css_tests", "css") : C.D.css_tests || []).filter((c) => c && c.datum && isNum(c.t400) && isNum(c.t200) && (!bis || c.datum <= bis)).sort((a, b) => b.datum.localeCompare(a.datum));
    const v = L[0] ? FK().css(L[0].t400, L[0].t200) : null;
    return isNum(v) ? { s: v, datum: L[0].datum } : null;
  }
  /* kurz-saetze-1.0 (V9.99.150): kurze Intervalle auf Zwift haben keine Schritte der Uhr. Die Seite holt darum einmal die Sekundenwerte der letzten solchen Fahrten (höchstens drei) und merkt sich auf diesem Gerät nur
     die Zahl der Wiederholungen und die Leistung in Prozent des ersten Satzes (keine Watt); ändert das die Zahl der Serien im Plan, zeichnet sie neu. Fehlen die Sekundenwerte noch, versucht sie es beim nächsten Öffnen wieder. */
  const KSATZ = "in-kurz-saetze"; let KSATZ_A = null;
  const ksatzLesen = () => { try { return JSON.parse(localStorage.getItem(KSATZ) || "{}") || {}; } catch (e) { return {}; } };
  function kurzMitSaetzen() {
    const A = C.D.activities || [], V = V64(); if (KSATZ_A === A || !V.kurzFahrten) return A;
    KSATZ_A = A; const m = ksatzLesen(), offen = [];
    for (const a of V.kurzFahrten(A)) { if (((a.wk || {}).schritte || []).some((r) => r && r.typ === "intervall" && (r.ist_s || 0) <= V.KURZ.max_s) || a.kurz_saetze) continue; const x = m[a.gid || a.id]; if (Array.isArray(x)) a.kurz_saetze = x; else offen.push(a); }
    if (offen.length && window.EX && window.EX.lade && window.AN && window.AN.kurzSaetze) setTimeout(() => M.kurzSaetzeLaden(offen.slice(-3)), 0);
    return A;
  }
  M.kurzSaetzeLaden = async function (L) {
    const V = V64(), A = C.D.activities || [], vor = V.kurzStand(A), m = ksatzLesen();
    for (const a of L || []) {
      try { const s = window.AN.kurzSaetze(await window.EX.lade(a)); if (!s) continue; a.kurz_saetze = s.map((x) => ({ n: x.n, w: Math.round((1000 * x.w) / s[0].w) / 10 })); m[a.gid || a.id] = a.kurz_saetze; } catch (e) { if (!e || e.art !== "fehlt") console.warn("Sätze nicht gelesen", e); }
    }
    try { const k = Object.keys(m).slice(-20); localStorage.setItem(KSATZ, JSON.stringify(Object.fromEntries(k.map((x) => [x, m[x]])))); } catch (e) { /* ohne Speicher rechnet die Seite beim nächsten Öffnen neu */ }
    if (V.kurzStand(A) !== vor) document.dispatchEvent(new Event("meinplan"));
  };

  /** Woche nach Modell (Abstand zur laufenden Woche: −8 … +1) mit Phase und Stunden aus saison-1.2, Tests aus testplan-1.0, Rennen und CSS.
   *  Vergangene Wochen (vergleich-1.1, V64.stand): nachgerechnet mit dem Stand vor ihrem Montag – Saison ab jener Woche, Stunden aus den Wochen davor,
   *  CSS bis dahin; Modell, Intensität je Sportart und Zonenprofil wie heute eingestellt. */
  function kontext(offset) {
    const V = V64(), h = heuteISO(), mo = V.addDays(V.montag(h), 7 * offset), vorbei = offset < 0;
    let S = saison();
    if (vorbei) { try { S = AN().saison(mo, rennen()); } catch (e) { console.error(e); S = null; } }
    // V9.89.1 saison-danach-1.0: eine Woche nach dem nächsten Hauptrennen (A), wenn später noch ein A-Rennen kommt: die Saison, die dann gilt (wie bei vergangenen Wochen mit dem Stand
    // vom Montag) – so stehen Erholung nach dem Rennen und der Aufbau zum nächsten Ziel schon in der Vorschau, nicht erst, wenn die Zeit gekommen ist
    if (!vorbei && S && Array.isArray(S.wochen) && S.wochen.length && mo > S.wochen[S.wochen.length - 1].woche) {
      try { const S2 = AN().saison(mo, rennen()); if (S2) S = S2; } catch (e) { console.error(e); }
    }
    // Audit V6.4 B7: vergangene Wochen mit dem Stand vom Montag (V64.stand)
    const st = V.stand(mo, h, C.testsPlan ? C.testsPlan() : C.tests ? C.tests() : [], window.V56 && window.V56.saisonLokal ? window.V56.saisonLokal(C) : {});
    // V7.5 Planeinstellungen (js/v75.js): Stunden je Sportart von deiner Basis zur Spitze (basis-1.1, steigerung-1.0). Vergangene Wochen mit den
    // Einstellungen, die vor ihrem Montag gespeichert waren (wie V64.stand); Start und eigene Basis-Fitness gelten ab der Woche nach dem Speichern
    // (startBis), die Basis-Fitness mit dem Stand vom Montag der laufenden bzw. der vergangenen Woche (V75.basisDaten).
    const P75 = window.V75, U75 = window.V75UI;
    const E75 = U75 && U75.einstellungen ? U75.einstellungen(vorbei ? { bis: mo, montag: mo } : { startBis: mo, montag: mo }) : null;
    // V8.4.1 sportart-1.0: Triathlon, nur Rad oder nur Laufen – «jetzt» und «Spitze» nur aus den Stunden dieser Sportarten, Aufteilung entsprechend
    const SA = E75 && E75.sportart ? E75.sportart : "triathlon", tri = SA === "triathlon";
    const vg = AN().saisonVorgaben(C.D.activities, vorbei ? mo : h, st.lokal, P75 && P75.sportenVon ? P75.sportenVon(SA) : null);
    const AUF = P75 && P75.aufteilungFuer ? P75.aufteilungFuer(SA) : V.AUFTEILUNG;
    const D75 = U75 && U75.basisDaten ? U75.basisDaten(vorbei ? mo : V.montag(h)) : null;
    const ba = P75 && E75 ? P75.basis(vg, E75, AUF, D75) : null;
    const anteile = (b) => (b && b.summe > 0 ? { schwimm: b.schwimm.h / b.summe, rad: b.rad.h / b.summe, lauf: b.lauf.h / b.summe } : null);
    let lagerW = null, phase = "Grundlage", erholung = false, stunden = ba ? Math.round(ba.summe * 2) / 2 : vg.jetzt, ausSaison = false, aufteilung = anteile(ba), R = null; let ri = -1;
    if (S) {
      const i = S.wochen.findIndex((w) => w.woche === mo);
      if (i >= 0) {
        phase = S.wochen[i].phase; erholung = !!S.wochen[i].erholung; ausSaison = true;
        if (ba) { R = P75.rampe(S.wochen, ba, vg.spitze, E75.steigerung, AUF, vorbei ? null : E75.lager); ri = i; stunden = R[i].summe; aufteilung = R[i].aufteilung; erholung = !!R[i].erholung; lagerW = R[i].lager || null;   // V9.90.0 trainingslager-1.0: Zuschlag im Lager, Erholung danach
          // V9.99.55 erholung-kapazitaet-1.0 (Plan-Qualität 13.12.2026): ist deine Wochenzeit kleiner als die Belastungswoche, die die Saison rechnet (z. B. 10 h Zeit bei 14 h Ziel), füllt die Belastungswoche
          // die ganze Zeit – eine Erholungswoche mit 65 % des Ziels (9 h) wäre dann 92 % der Belastungswoche und keine Erholung mehr; ebenso der Taper. Darum zählt für Erholung, B-Rennen und Taper die
          // Zeit, die wirklich da ist: Faktor × (Wochenzeit, höchstens das Ziel). Ohne Zeitangabe oder mit genug Zeit bleibt alles, wie es war.
          const rohH = R[i].roh && isFinite(R[i].roh.summe) ? R[i].roh.summe : 0, fakR = rohH > 0 ? R[i].summe / rohH : 1;
          if (!vorbei && !lagerW && fakR < 0.99 && rohH > 0 && verfuegbarkeit()) {
            const vf0 = verfuegbarkeit(); let kap = 0, alle = true;
            for (let k = 0; k < 7; k++) { const x = vf0(V.addDays(mo, k)); if (!x || !isNum(x.min)) { alle = false; break; } kap += x.min; }
            if (alle && kap > 0 && (kap / 60) * 0.95 < rohH) stunden = Math.max(1, Math.round(fakR * (kap / 60) * 0.95 * 2) / 2);
          } }
        else stunden = AN().saisonStunden(S.wochen, vg.jetzt, vg.spitze)[i];
      }
    }
    if (!ausSaison && !vorbei && E75 && E75.lager && P75 && P75.lagerWochen) {
      // V9.90.0 trainingslager-1.0 ohne Saison (kein kommendes Rennen): die Woche allein – Zuschlag im Lager, Erholungswoche danach
      const I = P75.lagerWochen([{ woche: mo, phase, erholung: false }], E75.lager).info.get(mo);
      if (I && I.art === "lager" && I.faktor > 1) { stunden = Math.round(Math.min(P75.LAGER.max_h, stunden * I.faktor) * 2) / 2; lagerW = { art: "lager", faktor: I.faktor, tage: I.tage, nr: I.nr, rennen: false }; }
      else if (I && I.art === "nach") { erholung = true; stunden = Math.round(stunden * 0.65 * 2) / 2; lagerW = { art: "nach", faktor: 1, tage: 0, nr: 0, rennen: false }; }
    }
    // V9.93.0 rhythmus-ohne-rennen-1.0: ohne Saisonplan trotzdem jede vierte Woche Erholung (nicht in oder direkt nach einem Trainingslager)
    if (!ausSaison && !lagerW && V.ohneRennenErholung && V.ohneRennenErholung(rennen(), mo)) { erholung = true; stunden = Math.max(1, Math.round(stunden * 0.65 * 2) / 2); }
    // V9.91.1 nach-rennen-1.0 (js/v64.js): Erholung nach A- und B-Rennen, auch ohne weiteres Rennen (dann gibt es keine Saison)
    const nachR = V.nachRennen ? V.nachRennen(rennen(), mo) : null;
    if (nachR && !nachR.rennwoche) {
      const basisH = ba ? ba.summe : vg.jetzt, halb = (x) => Math.max(1, Math.round(x * 2) / 2);
      if (!erholung) { erholung = true; stunden = halb(Math.min(stunden, basisH) * 0.65); }
      if (nachR.stufe === "frei") stunden = halb(Math.min(stunden, basisH * 0.55));
    }
    // V9.99.25 krank-rueckkehr-1.0 (js/v75.js: V75.krankPlan): nach einer Krankheit eine lockere Rückkehrwoche (bei 7 und mehr Tagen zwei, die zweite mit dem Test), danach etwas weniger
    // Umfang; Rennen, Taper und Trainingslager gehen vor. Tests in der Sperre plant V.woche nicht ein (Hinweis im Testkalender).
    const krankP = !vorbei && E75 && P75 && P75.krankPlan ? P75.krankPlan(E75, h) : null, krankW0 = krankP && P75.krankWoche ? P75.krankWoche(krankP, mo) : null;
    let krankW = krankW0;
    // V9.99.119 krank-vor-lager-1.0 (Prüfung 21.12.2026: «Die Rückkehrwoche nach Krankheit muss gegen das Trainingslager-Plus gewinnen»): in einer Woche, die Rückkehr nach Krankheit und Trainingslager
    // zugleich ist, entfällt der Lager-Zuschlag (+10 %); es gilt die lockere Rückkehrwoche. Rennen und Taper gehen weiter vor.
    if (krankW && lagerW && lagerW.art === "lager" && !lagerW.rennen && !(phase === "Taper" || String(phase).startsWith("B-Rennen")) && !rennen().some((r) => r && r.date >= mo && r.date <= V.addDays(mo, 6))) {
      if (lagerW.faktor > 1.005) stunden = Math.max(1, Math.round((stunden / lagerW.faktor) * 2) / 2);
      lagerW = Object.assign({}, lagerW, { faktor: 1, krank: true });
    }
    if (krankW && !(lagerW && lagerW.art === "lager" && !lagerW.krank) && !(phase === "Taper" || String(phase).startsWith("B-Rennen")) && !rennen().some((r) => r && r.date >= mo && r.date <= V.addDays(mo, 6))) {
      const halbK = (x) => Math.max(1, Math.round(x * 2) / 2);
      if (krankW.erholung && !erholung) { erholung = true; stunden = halbK(stunden * 0.65); }
      else if (krankW.aufbau && !erholung) stunden = halbK(stunden * P75.KRANK.aufbau_faktor);
      else if (krankW.folge && erholung && !lagerW && !(nachR && !nachR.rennwoche)) {
        // V9.99.28 krank-zyklus-1.0: nach den lockeren Rückkehrwochen entfällt eine ohnehin geplante Erholungswoche in den zwei Wochen danach – es gibt nichts abzubauen, der Zyklus
        // beginnt mit der Aufbauwoche neu (Aufbauwoche 85 % des normalen Umfangs, die Woche danach 92 %). Rennen, Taper, Trainingslager und die Erholung nach einem Rennen gehen vor.
        const roh = R && ri >= 0 && R[ri] && R[ri].roh && isFinite(R[ri].roh.summe) ? R[ri].roh.summe : stunden / 0.65;
        erholung = false; stunden = halbK(roh * (krankW.aufbau ? P75.KRANK.aufbau_faktor : P75.KRANK.folge_faktor));
        krankW = Object.assign({}, krankW, { entfaellt: true });
      }
      // V9.99.77 pause-rueckkehr-1.0: die Woche nach der Aufbauwoche (85 %) steigt nicht gleich wieder auf den vollen Wert der Rampe – sonst springt der Umfang nach einer langen Pause von 5,8 auf 8,3 h (+43 %,
      // die Rampe der Seite erlaubt +10 % bzw. +0,5 h). Wie in der Zeile oben × 0,92, nur in dieser einen Woche nach langer Pause (ab 14 Tage, Erholung in dieser Woche, Rennen, Taper und Lager gehen vor).
      else if (krankW.folge && krankP.aufbau && V.addDays(krankP.aufbau, 7) === mo && !erholung && !(nachR && !nachR.rennwoche)) stunden = halbK(stunden * P75.KRANK.folge_faktor);
    }
    // V9.99.111 erholung-ist-1.0 (Silas am 17.12.2026: «alles anpassen»): eine im Rhythmus geplante Erholungswoche entfällt, wenn die Vorwoche tatsächlich schon leicht war (unter drei Vierteln des
    // geplanten Umfangs, z. B. wegen knapper Zeit): es gibt dann nichts abzubauen, und ein zweiter lockerer Block in Folge kostet Form. Gilt für die laufende Woche, sobald die Vorwoche vorbei ist
    // (wie die Rückkehr nach Krankheit: «Ermüdung zeigt sich am Montag»); Rennen, Taper, Lager, Krankheit und die Erholung nach einem Rennen gehen vor. Die Woche steigt mit 90 % des normalen Umfangs ein.
    let leicht = null, nachGrosserWoche = null;
    // V9.99.145 nach-grosser-woche-1.0: nach einer Woche deutlich über dem Üblichen (V75.grosseVorwoche) gilt für die laufende Woche höchstens das Ziel, das ohne diese Woche gegolten hätte
    if (!vorbei && !erholung && ba && R && ri >= 0 && mo === V.montag(h) && !lagerW && !krankW && !nachR && phase !== "Taper" && P75.grosseVorwoche) {
      try {
        const G = P75.grosseVorwoche(C.D.activities, mo), Dv = G && U75.basisDaten ? U75.basisDaten(V.addDays(mo, -7)) : null, bv = Dv ? P75.basis(vg, E75, AUF, Dv) : null;
        const Rv = bv ? P75.rampe(S.wochen, bv, vg.spitze, E75.steigerung, AUF, E75.lager) : null, hv = Rv && Rv[ri] ? Rv[ri].summe : null;
        if (isNum(hv) && hv < stunden) { nachGrosserWoche = G; stunden = hv; }
      } catch (e) { console.error(e); }
    }
    // zu-viel-1.0 (V9.99.147) und erholung-nachholen-1.1 (V9.99.146): nach einer Woche weit über dem Üblichen wird diese Woche leichter (rund vier Fünftel, eine harte Einheit an Land) oder eine Erholungswoche; war die
    // Vorwoche als Erholung geplant und so gross wie sonst, fehlt die Erholung und kommt jetzt. Für die laufende Woche und als Vorschau für die nächste, sobald es klar ist (die Last wächst nur noch).
    // «Trotzdem normal planen» im Kalender nimmt es zurück (erholung_aus). Rennen A und B, Taper, Lager, Krankheit und die Erholung nach einem Rennen gehen vor.
    let erholungNach = null, ueberlast = null; const eigenE = !vorbei ? planEintrag(mo) : null, halbU = (x) => Math.max(1, Math.round(x * 2) / 2), wettR = phase === "Taper" || String(phase).startsWith("B-Rennen");
    const vorU = () => {                                                       // die Woche davor, wie sie geplant war (die Saison beginnt oft mit der laufenden Woche – dann nachgerechnet)
      if (R && ri > 0 && R[ri - 1]) return { soll: R[ri - 1].summe, erh: !!R[ri - 1].erholung, lager: !!R[ri - 1].lager };
      if (offset === 0) { try { const Kv = kontext(-1); if (Kv && Kv.w) return { soll: Kv.w.stunden, erh: !!Kv.w.erholung, lager: !!Kv.lagerW }; } catch (e) { console.error(e); } }
      return null;
    };
    if (!erholung && (offset === 0 || offset === 1) && !lagerW && !krankW && !nachR && !wettR && P75 && P75.ueberlast && !(eigenE && eigenE.erholung_aus) && !rennen().some((r) => r && r.prio !== "C" && r.date >= V.addDays(mo, -7) && r.date <= V.addDays(mo, 6))) {
      const vor = vorU(), U = vor && vor.lager ? null : P75.ueberlast(C.D.activities, mo, { soll: vor && isNum(vor.soll) ? vor.soll : stunden });
      // fehlt die Erholung wirklich? Nicht, wenn schon die Woche vor der geplanten Erholungswoche leicht war – dann ist sie zu Recht entfallen (erholung-ist-1.0, zu-viel-1.0)
      const D7 = U && vor && vor.erh ? P75.ueberlast(C.D.activities, V.addDays(mo, -7), null) : null, warLeicht = !!D7 && D7.faktor < P75.UEBERLAST.leicht;
      if (U && vor && vor.erh && !warLeicht && U.faktor >= P75.UEBERLAST.fehlend) erholungNach = Object.assign({}, U, { art: "geplant" });
      else if (U && U.stufe === "erholung") erholungNach = Object.assign({}, U, { art: "zuviel" });
      else if (U && U.stufe === "leichter") ueberlast = U;
      if (erholungNach) { erholung = true; stunden = halbU(stunden * 0.65); } else if (ueberlast) stunden = halbU(stunden * P75.UEBERLAST.anteil);
      if (erholungNach || ueberlast) nachGrosserWoche = null;
    } else if (erholung && (offset === 0 || offset === 1) && ausSaison && R && ri >= 0 && R[ri].erholung && !lagerW && !krankW && !nachR && !wettR && P75 && P75.ueberlast) {
      // die Woche davor war schon die Erholung nach der zu grossen Woche – die geplante entfällt, sonst stünden zwei hintereinander. Als Vorschau, solange die Woche läuft; am Montag nur, wenn sie wirklich leicht war
      try {
        let schon = false;
        if (offset === 1) { const K0 = kontext(0); schon = !!(K0 && K0.w && K0.w.erholungNach); }
        else { const v = vorU(), m7 = V.addDays(mo, -7), U7 = v && !v.erh && !v.lager ? P75.ueberlast(C.D.activities, m7, { soll: v.soll }) : null, t7 = P75.ueberlast(C.D.activities, mo, null); schon = !!(U7 && U7.stufe === "erholung" && (!t7 || t7.tl < P75.UEBERLAST.leicht * U7.schnitt)); }
        if (schon) { const roh = R[ri].roh && isFinite(R[ri].roh.summe) ? R[ri].roh.summe : stunden / 0.65; erholung = false; stunden = halbU(roh * 0.9); leicht = { schon: true }; }
      } catch (e) { console.error(e); }
    }
    if (erholung && !erholungNach && ausSaison && !vorbei && !lagerW && !krankW && !nachR && R && ri >= 0 && V.addDays(mo, -1) < h
        && !(phase === "Taper" || String(phase).startsWith("B-Rennen")) && !rennen().some((r) => r && r.date >= V.addDays(mo, -7) && r.date <= V.addDays(mo, 6))) {
      // Die Vorwoche: in der Saison, solange sie dort steht (ri > 0), sonst – für die laufende Woche, mit der die Saison beginnt – so, wie sie nachgerechnet gewesen wäre (kontext(offset − 1)).
      let vor = null;
      if (ri > 0 && R[ri - 1] && S.wochen[ri - 1]) vor = { soll: R[ri - 1].summe, erh: !!R[ri - 1].erholung, lager: !!R[ri - 1].lager, phase: String(S.wochen[ri - 1].phase) };
      else if (ri === 0 && offset === 0) { try { const Kv = kontext(-1); if (Kv && Kv.ausSaison && Kv.w) vor = { soll: Kv.w.stunden, erh: !!Kv.w.erholung, lager: !!Kv.lagerW, phase: Kv.w.taper ? "Taper" : String(Kv.w.phase) }; } catch (e) { console.error(e); } }
      if (vor && isNum(vor.soll) && vor.soll > 0 && !vor.erh && !vor.lager && vor.phase !== "Taper" && !vor.phase.startsWith("B-Rennen")) {
        const vMo = V.addDays(mo, -7), vSo = V.addDays(mo, -1), soll = vor.soll;
        const ist = (C.D.activities || []).filter((a) => a && a.date >= vMo && a.date <= vSo).reduce((x, a) => x + (["schwimm", "rad", "lauf"].includes(a.sport) ? (isNum(a.dur) ? a.dur : 0) / 3600 : FK().tourStunden ? FK().tourStunden(a) : 0), 0);      // touren-zaehlen-1.0: ein Skitour-Wochenende ist keine leichte Woche
        if (ist < 0.75 * soll) {
          // Der Umfang steigt gegenüber der tatsächlichen Vorwoche höchstens um 10 % (bzw. 0,5 h, auf halbe Stunden abgerundet) und nie über 90 % der normalen Woche; die Erholungswoche entfällt nur,
          // wenn das mindestens eine Stunde mehr ist als die Erholungswoche selbst (sonst ist sie schon der sanfte Wiedereinstieg und bleibt, wie sie ist).
          const roh = R[ri].roh && isFinite(R[ri].roh.summe) ? R[ri].roh.summe : stunden / 0.65;
          const neu = Math.min(Math.max(1, Math.round(roh * 0.9 * 2) / 2), Math.floor(Math.max(ist * 1.1, ist + 0.5) * 2) / 2);
          if (neu >= stunden + 1) { erholung = false; stunden = neu; leicht = { ist: Math.round(ist * 10) / 10, soll: Math.round(soll * 10) / 10 }; }
        }
      }
    }
    const wahl = V.wahl(wahlEintrag(), S && S.haupt ? S.haupt.date : null, mo), basisModell = V.modellFuer(wahl, mo);
    // V8.5 automatisch-1.0 (js/v85.js, js/v85-ui.js): mit «Automatisch» je Woche Verteilung und Zahl harter Einheiten an Land aus Phase, Zeit, Verträglichkeit
    // und Ermüdung (startet wie «kombiniert»); autoIn bleibt für die Vorschau im Trainingsmodell, auch wenn ein anderes Modell gewählt ist
    const autoIn = { woche: mo, basis: basisModell, wechsel: wahl.wechsel, phase, erholung, taper: phase === "Taper" || String(phase).startsWith("B-Rennen"),
      rennwoche: rennen().some((r) => r && r.date >= mo && r.date <= V.addDays(mo, 6)), stunden, sportart: SA, wochen: S ? (S.alle || []).concat(S.wochen || []) : [] };
    const auto = wahl.modell === "automatisch" && window.V85UI && window.V85UI.entscheid ? window.V85UI.entscheid(autoIn) : null;
    const modell = auto ? auto.modell : basisModell, harte = auto ? auto.harte : null, autoGrund = auto && auto.grund ? auto.grund : null;
    const tests = st.tests;
    const css = cssAktuell(vorbei ? V.addDays(mo, -1) : null), sk = TR() ? TR().zonen(C.D.zonen).skalen : null;
    // V6.6 eigenplan-1.0: «Mein Plan» = Vorschlag mit deinen Änderungen (hinzugefügt, verschoben, gesperrt)
    const klasseA = V.rennKlasse(rennen().filter((r) => r && r.prio === "A" && r.date >= mo).sort((x, y) => x.date.localeCompare(y.date))[0]);      // renntempo-klasse-1.0: Klasse des nächsten A-Rennens bestimmt das Renntempo
    const ctxE = { phase, klasse: klasseA || null, css_s: css ? css.s : null, bibStufe: (wid) => (window.V65UI && window.V65UI.stufeWid ? window.V65UI.stufeWid(wid) : null) };
    // V7.6.2 kurs-1.0: an Kurstagen nur Schwimmen (Planeinstellungen → Schwimmen → Schwimmkurs)
    const KS = tri && E75 && E75.schwimm ? E75.schwimm : null;                       // sportart-1.0: Schwimmkurs nur im Triathlon
    const verf0 = window.V66 && window.V66.mitKurs && KS ? window.V66.mitKurs(verfuegbarkeit(), { nur: KS.kurs_nur, bis: KS.kurs_bis, von: KS.kurs_von, aus: KS.kurs_aus }) : verfuegbarkeit(), lang = E75 ? E75.lang : null;
    // V9.90.0 trainingslager-1.0: an Lagertagen Zeit für alle Sportarten (die Standardwoche gilt dort nicht)
    const verfL = !vorbei && E75 && E75.lager && E75.lager.some((l) => l.von <= V.addDays(mo, 6) && l.bis >= mo) && window.V66 && window.V66.mitLager ? window.V66.mitLager(verf0, E75.lager) : verf0;
    // V9.99.1 status-1.0: Krank, Verletzt, Trainingspause – ab dem gewählten Tag kein Training (Planeinstellungen «pe-status», Profil → Status)
    const verfS = !vorbei && E75 && E75.status && window.V66 && window.V66.mitStatus ? window.V66.mitStatus(verfL, E75.status) : verfL;
    // V9.99.139 rueckkehr-sanft-1.0: die ersten Tage nach einer Krankheit sind kurz (gilt auch im Trainingslager)
    const sanft = krankP && P75.sanftTage ? P75.sanftTage(krankP).filter((x) => x.date >= mo && x.date <= V.addDays(mo, 6)) : [], verfK = sanft.length && window.V66 && window.V66.mitRueckkehr ? window.V66.mitRueckkehr(verfS, sanft) : verfS;
    // V9.99.21 urlaub-1.0: an Urlaubstagen (Planeinstellungen «pe-urlaub», Sonderphase → Urlaub) kein Training, ausser du hast den Tag von Hand gesetzt
    const verf = !vorbei && E75 && E75.urlaub && window.V66 && window.V66.mitUrlaub ? window.V66.mitUrlaub(verfK, E75.urlaub) : verfK;
    // V7.6 kraft-plan-1.1 (js/v76.js): das Krafttraining aus den Planeinstellungen am passenden Tag. Den Tag wählt es an der schon verteilten Woche
    // (so steht jede Einheit an ihrem Tag); passt es dort (V76.passt), bleibt diese Woche, sonst wird mit dem Krafttraining neu verteilt (es belegt seine
    // Zeit, am Tag danach keine harte Einheit an Land). Regel 2 danach (V76.abstimmen). → { roh: unverteilt mit Krafttraining, v: verteilt }
    // V9.2.1 umplanen-1.1 (Folgewoche): der letzte Tag der Woche davor bindet den Montag (harte Einheit an Land, Krafttraining, lange Aktivität draussen)
    const vorher = vorbei ? null : vortag(offset), vorherDatum = V.addDays(mo, -1);
    // V9.5 zeit-intensitaet-1.0 (Auftrag «Woche wie Enduco», Etappe W4): Verdichten beim Verteilen, Zeit als Ziel danach – TL ≈ wie der Wochenkopf (V66.schaetzung),
    // nicht in vergangenen, Renn-, Erholungs- und Taperwochen und nicht, solange «Neu berechnen» gilt (V66.zielAusGilt); Verdichten nicht bei Ampel «vorsichtig» (laufende Woche)
    const E0 = planEintrag(mo), V66z = window.V66 && window.V66.zeitZiel ? window.V66 : null;
    // V9.99.143 grosser-tag-1.0: lockere Tage nach einem sehr grossen Tag – aus dem Eintrag dieser Woche oder, wenn sie über den Sonntag reichen, der Vorwoche
    const gross = [E0, planEintrag(V.addDays(mo, -7))].map((x) => (x && x.gross ? x.gross : null)).find((g) => g && window.V66 && window.V66.nachGross && window.V66.grossEnde(g) >= mo) || null;
    const BZ = V66z ? V66z.bezug(sk, css ? css.s : null) : null, tlZ = (e) => { try { return V66z.schaetzung(e, BZ).tl; } catch (err) { return null; } };
    const taperW = phase === "Taper" || String(phase).startsWith("B-Rennen"), rennW = rennen().some((r) => r && r.date >= mo && r.date <= V.addDays(mo, 6));
    const ampelV = !vorbei && mo === V.montag(h) && (() => { try { const A = window.V74UI && window.V74UI.stand ? window.V74UI.stand(h) : null;
      return !!(A && (A.offen || !A.trotzdem) && (A.status === "vorsichtig" || A.status === "krank")); } catch (err) { return false; } })();
    const ziel = V66z ? { v: V66z.VERSIONS.ziel, tl: tlZ, vorsichtig: ampelV,
      aus: vorbei ? "vergangen" : verf && verf.status && verf.status.sport && verf.status.ab <= V.addDays(mo, 6) ? "Verletzung" : rennW ? "Rennwoche" : erholung ? "Erholungswoche" : taperW ? "Taper" : gross ? "Nach einem grossen Tag" : ueberlast ? "Nach einer zu grossen Woche" : V66z.zielAusGilt(E0, verf) ? "neu" : E0 && E0.erholung_aus ? "Rückkehr aus der Erholung" : null } : null;   // erholung-zurueck-1.0: nach der Rückkehr nichts verlängern
    if (ziel && V.LANG && V.LANG[phase]) ziel.langMax = V.LANG[phase].rad;                                    // lange-tage-1.0
    const verteilt = (w) => (!vorbei && window.V66 && window.V66.wocheVerteilt ? window.V66.wocheVerteilt(w, verf, { css_s: css ? css.s : null, lang, ctxE, vorher, vorherDatum, heute: h,
      ziel: ziel && w && w.erholung ? Object.assign({}, ziel, { aus: "Erholungswoche" }) : ziel,
      wetter: window.WP ? window.WP.karte() : null }) : w);                      // V9.78.0 wetter-plan-1.0: Noten der Tage (nur mit Zustimmung, nie in der Demo)
    const mitKraft = (roh) => {
      const D76 = window.V76;
      if (!D76 || !E75) return { roh, v: verteilt(roh) };
      // kraft-last-1.0 «abgelöst»: die erste in dieser Woche gemachte Krafteinheit (bis heute) ersetzt die geplante
      const FKm = window.FK, bisH = V.addDays(mo, 6), kg = FKm && FKm.istKraft ? (C.D.activities || []).filter((a) => a && a.date >= mo && a.date <= bisH && a.date <= h && FKm.istKraft(a)).map((a) => a.date).sort()[0] : null;
      const gesperrt = E0 && E0.tage ? Object.keys(E0.tage).filter((d) => E0.tage[d] && E0.tage[d].gesperrt) : [];      // gesperrt-kraft-1.0: gesperrte Tage nimmt V76.einplanen nie
      const o = { verf: vorbei ? null : verf, haupt: S && S.haupt ? S.haupt.date : null, ctxE, kraftGemacht: kg || null, gesperrt,
        keinKraft: nachR && nachR.a && nachR.klasse === "lang" && nachR.stufe === "frei" && !nachR.rennwoche ? `Woche nach ${nachR.name}` : null };   // nach-ironman-1.0
      if (vorbei) { const r = D76.einplanen(roh, E75, o); return { roh: r, v: r }; }
      const vw = verteilt(roh), kP = D76.einplanen(vw, E75, o), d = kP.kraft && kP.kraft.status === "geplant" ? kP.kraft.date : null;
      const r = D76.einplanen(roh, E75, Object.assign({}, o, d ? { tag: d } : {}));
      if (!d || D76.passt(kP, o.verf)) return { roh: r, v: kP };
      const v1 = verteilt(r), zwei = (x) => ((x && x.verteilung && x.verteilung.zweiHart) || []).length;
      // kraft-plan-1.2 / verfuegbarkeit-1.2: schiebt der gewählte Krafttag zwei harte Einheiten an Land an Tage hintereinander, ein Tag, an dem nichts umziehen muss
      if (zwei(v1) > zwei(vw)) {
        const kP2 = D76.einplanen(vw, E75, Object.assign({}, o, { nurPassend: true }));
        if (kP2.kraft && kP2.kraft.status === "geplant") return { roh: D76.einplanen(roh, E75, Object.assign({}, o, { tag: kP2.kraft.date })), v: kP2 };
      }
      // kraft-plan-1.3 (Plan-Fehler 19.12.2026, «Krafttraining verdrängt den langen Lauf»): ein automatischer Tag, der die lange Einheit auf einen anderen Tag schiebt, «hart und lang»
      // an einen Tag bringt oder mehr als 1 h Wochenzeit kostet (V76.verdraengt), gilt nicht. Zuerst ein Tag, an dem nichts umziehen muss, dann die nächsten Tage nach Wertung (höchstens
      // drei) – nur einer, nach dem die Woche nicht schlechter ist als ohne Kraft; gibt es keinen, fällt das Krafttraining in dieser Woche aus (Hinweis in der Woche).
      if (kP.kraft.auto && D76.verdraengt && D76.verdraengt(vw, v1)) {
        const probiert = [d], tag = (x) => (x.kraft && x.kraft.status === "geplant" ? x.kraft.date : null);
        const kN = D76.einplanen(vw, E75, Object.assign({}, o, { nurPassend: true }));
        if (tag(kN)) return { roh: D76.einplanen(roh, E75, Object.assign({}, o, { tag: tag(kN) })), v: kN };
        for (let n = 0; n < 3; n++) {
          const dq = tag(D76.einplanen(vw, E75, Object.assign({}, o, { ausser: probiert })));
          if (!dq) break;
          probiert.push(dq);
          const rq = D76.einplanen(roh, E75, Object.assign({}, o, { tag: dq })), vq = verteilt(rq);
          if (!D76.verdraengt(vw, vq) && zwei(vq) <= zwei(vw)) return { roh: rq, v: vq };
        }
        const aus = Object.assign({}, o, { ausgelassen: true });
        return { roh: D76.einplanen(roh, E75, aus), v: D76.einplanen(vw, E75, aus) };
      }
      return { roh: r, v: v1 };
    };
    const abgestimmt = (w) => (window.V76 && window.V76.abstimmen ? window.V76.abstimmen(w, { ctxE }) : w);
    // V7.7 aktivitaet-plan-1.0 (js/v77.js): geplante Aktivitäten draussen dieser Woche in den unverteilten Vorschlag (Einheit an ihrem Tag, Ersatz von Rad- bzw.
    // Lauf-Stunden); verteilt wird danach wie immer (der Tag gehört der Aktivität, Vortag und Tag danach ohne harte Einheit an Land). Vergangene Wochen nicht.
    const AK = !vorbei && window.V77 ? window.V77.liste(C.D.plan_aktivitaeten || [], ((UI() && UI().Inbox && UI().Inbox.data) || {}).aktivitaet || []) : null;
    // V9.99.132 verfuegbarkeit-draussen-1.0: an Tagen «nur Skitour, Langlauf …» plant die Seite das Training selbst (V77.ausVerfuegbarkeit); von dir Geplantes geht vor. AUTO = was sie geplant hat (letzte Rechnung)
    const AKweg = AK && window.V77.entfernte ? window.V77.entfernte(C.D.plan_aktivitaeten || [], ((UI() && UI().Inbox && UI().Inbox.data) || {}).aktivitaet || []) : null;
    // V9.99.146 tour-gesperrter-tag-1.0: ein gesperrter Tag nimmt keine neue Tour an – dann zählt sie auch für den Rest der Woche nicht (vorher blieb am gesperrten Donnerstag das Rad-Tempo, am Samstag entfiel aber
    // die lange Ausfahrt, als wäre die Tour gemacht). Stand die Tour schon da, als du gesperrt hast, zählt sie wie bisher.
    const GT = AK ? (() => { try { const e = planEintrag(mo), t = (e && e.tage) || {}; return new Set(Object.keys(t).filter((d) => t[d] && t[d].gesperrt && !(t[d].einheiten || []).some((s) => s && window.V66.VF_DRAUSSEN.includes(s.vorlage)))); } catch (e) { return new Set(); } })() : new Set();
    const verfA = verf && GT.size ? (d) => { const v = verf(d); return GT.has(d) && window.V66.vfDraussen(v) ? Object.assign({}, v, { draussen: undefined }) : v; } : verf;
    const mitAktA = (w, o) => {
      if (!AK) return { w, auto: [], akts: [] };
      if (o && o.laufKurz) w = window.V77.laufKuerzen(w, o.laufKurz, ctxE);                // lang-am-tag-1.0
      if (o && o.langAuf) w = window.V77.tauschen(w, o.langAuf);
      if (o && o.laufAuf) w = window.V77.tauschen(w, o.laufAuf);
      if (o && o.tausch) w = window.V77.tauschen(w, o.tausch);
      const R = verfA && window.V77.ausVerfuegbarkeit ? window.V77.ausVerfuegbarkeit(w, verfA, AK, Object.assign({ weg: AKweg }, o || {})) : { akts: AK, auto: [], hinweise: [] };
      const x = R.akts.size ? window.V77.einplanen(w, R.akts, { ctxE }) : w;
      for (const d of GT) { const v = d >= mo && d <= V.addDays(mo, 6) && d >= h ? window.V66.vfDraussen(verf ? verf(d) : null) : null; if (v) R.hinweise = R.hinweise.concat([`${["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"][new Date(d + "T12:00:00Z").getUTCDay()]} ist gesperrt: die Aktivität draussen ist nicht eingeplant – zuerst den Tag entsperren`]); }
      return { w: R.hinweise.length ? Object.assign({}, x, { hinweise: (x.hinweise || []).concat(R.hinweise) }) : x, auto: R.auto, akts: [...R.akts.values()].filter((a) => a.date >= mo && a.date <= V.addDays(mo, 6)) };
    };
    const mitAkt = (w) => mitAktA(w).w;
    // aufbau-1.2 (V7.6.2): für Wochen nach der laufenden zählen die geplanten Läufe der Wochen dazwischen mit (V64.laufGrenze, r.geplant)
    const laeufe = laeufeAbsolviert().concat(offset > 0 ? geplanteLaeufe(offset) : []);
    const halten = V.laufHalten ? V.laufHalten(laeufe, mo, h) : null;                        // lauf-halten-1.0
    const W0 = V.woche({ kurzErst: V.kurzStand(kurzMitSaetzen(), mo), laufKm: halten && !ueberlast ? halten.km : null, lager: lagerW && lagerW.art === "lager" && !lagerW.rennen && lagerW.faktor > 1 ? lagerW.faktor : null, woche: mo, phase, erholung, stunden, aufteilung, modell, tests, nachRennen: nachR, krank: krankW, leicht, nachGrosserWoche, erholungNach, ueberlast, ohneVo2: !!(E75 && E75.urlaub && E75.urlaub.some && E75.urlaub.some((u) => u && u.von <= V.addDays(mo, 6) && u.bis >= V.addDays(mo, -7))), rennen: rennen(), css_s: css ? css.s : null,
      intensitaet: V.intensitaet(wahlEintrag()), laeufe, heute: st.heute, skalen: sk, kurs_bis: KS ? KS.kurs_bis : null, kurs_von: KS ? KS.kurs_von : null, kurs_aus: KS ? KS.kurs_aus : null, abwechslung: true, sportart: SA, harte: ueberlast ? Math.min(isNum(harte) ? harte : 2, 1) : harte, autoGrund: ueberlast ? "die Vorwoche war zu viel" : autoGrund });
    const A0 = mitAktA(W0);
    let X0 = mitKraft(A0.w), akAuto = A0.auto;
    // «die Woche soll trotzdem aufgehen» (Silas 22.12.2026): kosten die Aktivitäten draussen eine harte Einheit, die lange Einheit oder viel Zeit, rechnet die Seite Auswege durch (V77.varianten: die Aktivität
    // übernimmt die lange Einheit, oder zwei Tage tauschen vorher) und nimmt den, der am wenigsten verliert – drei Runden; nur in Wochen mit einer Aktivität draussen (aus der Verfügbarkeit oder von Hand)
    if (AK && window.V77.varianten && !W0.erholung && !W0.taper && !W0.tage.some((t) => t.rennen && t.rennen.prio !== "C")) {
      const belegt = new Set(A0.akts.map((a) => a.date)), geht = (v, sp) => !v.sport || v.sport.includes(sp);          // lang-am-tag-1.0: Tage mit bekannter Zeit, an denen nichts draussen steht
      const zeiten = verf ? W0.tage.filter((t) => !belegt.has(t.date) && !t.rennen).map((t) => ({ date: t.date, v: verf(t.date) })).filter((x) => x.v && isNum(x.v.min) && !window.V66.vfKein(x.v) && !window.V66.vfDraussen(x.v)).map((x) => ({ date: x.date, min: x.v.min, lauf: geht(x.v, "lauf"), rad: geht(x.v, "rad") })) : [];
      let best = window.V77.verlust(W0, X0.v, zeiten), o0 = null;
      const suchen = A0.akts.length > 0 || window.V77.langFehlt(W0, X0.v, zeiten);              // lange-tage-1.0: ohne Aktivität nur, wenn die lange Ausfahrt leidet oder der Tag mit viel Zeit halb leer steht
      for (let n = 0; suchen && n < 3 && best >= 8; n++) {
        let neu = null;
        for (const o of window.V77.varianten(W0, X0.v, A0.akts, o0, zeiten)) { const A1 = mitAktA(W0, o), X1 = mitKraft(A1.w), x = window.V77.verlust(W0, X1.v, zeiten); if (x < best - 5) { best = x; neu = { o, A1, X1 }; } }
        if (!neu) break;
        o0 = neu.o; X0 = neu.X1; akAuto = neu.A1.auto;
      }
    }
    // touren-woche-1.0, freier-tag-1.0: derselbe letzte Schritt für den Vorschlag und fürs Umplanen (K.nachTouren → V66 «umplanen»)
    const tourZeit = AK && A0.akts.length && verf ? W0.tage.map((t) => ({ date: t.date, v: verf(t.date) })).filter((x) => x.v && isNum(x.v.min) && !window.V66.vfKein(x.v) && !window.V66.vfDraussen(x.v)).map((x) => ({ date: x.date, min: x.v.min })) : [];
    const nachTouren = AK && A0.akts.length && window.V77.nachTouren ? (wv) => window.V77.nachTouren(W0, wv, tourZeit, ctxE) : null;
    if (nachTouren) { const n = nachTouren(X0.v); if (n !== X0.v) X0 = Object.assign({}, X0, { v: window.V66.summen ? window.V66.summen(n, X0.v) : n }); }
    const w0 = X0.roh;
    // V7.2 verfuegbarkeit-1.0 / eigenplan-1.1: ab der laufenden Woche nach deiner Verfügbarkeit verteilt (ganze Woche, unabhängig vom heutigen Tag).
    // Wochen ohne eigene Änderungen folgen ihr von selbst; ganz festgehaltene Wochen zeigen das Gespeicherte; ältere, nur teilweise gespeicherte
    // Wochen (eigenplan-1.0) bleiben beim unverteilten Vorschlag, bis du «Anpassen» wählst. w0 = Vorschlag, auf dem Mein Plan aufbaut; w0roh = unverteilt.
    const E = E0;
    const w0v = X0.v;
    const teilweise = !!(E && !E.ganz && E.tage && Object.values(E.tage).some((t) => t && Array.isArray(t.einheiten)));
    const basis0 = abgestimmt(teilweise ? w0 : w0v);
    // V9.5 Zeit als Ziel: Obergrenze = Korridor der Woche (zyklus-1.0: TL ≈ des verteilten Vorschlags + 7,5 %), Wochenverteilung = Minuten je Sportart im Vorschlag
    let basis = basis0, zielK = null;
    if (ziel && !teilweise) {
      // wie zyklusDaten (js/v78-ui.js): Einheiten ohne TL ≈ zählen nicht mit. zeit-nutzen-1.0: gemessen am Vorschlag, bevor beim Verteilen etwas entfiel – sonst sänke die Grenze mit jeder entfallenen Einheit
      // und die freie Zeit bliebe leer
      const tlSumme = (L) => { let n = 0; for (const t of L || []) if (!t.rennen) for (const e of t.einheiten || []) if (["rad", "lauf", "schwimm"].includes(e.sport) || e.art === "draussen") { const x = tlZ(e); if (isNum(x)) n += x; } return Math.round(n); };
      const tlV = Math.max(tlSumme(basis0.tage), tlSumme(w0.tage));
      const BR = window.V78 && window.V78.bereich ? window.V78.bereich(tlV) : tlV > 0 ? [Math.round(tlV * 0.925), Math.round(tlV * 1.075)] : null;
      const minuten = { schwimm: 0, rad: 0, lauf: 0 };
      for (const t of w0.tage || []) for (const e of t.einheiten || []) if (minuten[e.sport] != null) minuten[e.sport] += e.dauer || 0;
      zielK = Object.assign({}, ziel, { tlMax: BR ? BR[1] : null, zielMin: isNum(stunden) && stunden > 0 ? Math.round(stunden * 60) : null, minuten, o: { phase, css_s: css ? css.s : null, kurz: taperW || !!erholung } });
      basis = V66z.zielWoche(basis0, verf, zielK);
    }
    if (gross) basis = window.V66.grossWoche(basis, gross, { phase, css_s: css ? css.s : null });                  // grosser-tag-1.0: auch die nicht gespeicherte Folgewoche
    const wM = window.V66 ? window.V66.meinPlan(basis, E, ctxE) : basis;
    // V7.5 indoor-phase-1.0: Rad und Laufen in der Indoor-Phase drinnen (ausser ausdrücklich anders gewählt) – vor der Ampel, damit die lockere
    // Fassung und der Garmin-Auftrag drinnen bleiben
    const w = P75 && E75 ? P75.indoorAnwenden(wM, E75) : wM;
    // V7.4 ampel-plan-1.0 (js/v74.js): die Ampel-Schicht – was galt bzw. gilt (Heute, Kalender, Tagesblatt, Einheit-Seite, TL ≈, Form);
    // Mein Plan selbst bleibt in wPlan, Änderungen gehen weiter über den gespeicherten Eintrag (V66.aendern)
    const wa = window.V74UI && window.V74UI.anwenden ? window.V74UI.anwenden(w, { ctx: ctxE, verf }) : w;
    // eigenplan-1.2 «Woche anpassen?»: Vorschlag dieser Woche als Erholungswoche (65 % der Stunden wie in saison-1.2), nach der Verfügbarkeit verteilt
    let wErh = null;
    const erh = (d) => {
      if (!wErh) {
        wErh = abgestimmt(mitKraft(mitAkt(V.woche({ woche: mo, phase, erholung: true, stunden: Math.max(1, Math.round(stunden * 0.65 * 2) / 2), aufteilung, modell, tests, nachRennen: nachR, krank: krankW, rennen: rennen(), css_s: css ? css.s : null,
          intensitaet: V.intensitaet(wahlEintrag()), laeufe, heute: st.heute, skalen: sk, kurs_bis: KS ? KS.kurs_bis : null, kurs_von: KS ? KS.kurs_von : null, kurs_aus: KS ? KS.kurs_aus : null, abwechslung: true, sportart: SA }))).v);
      }
      return ((wErh.tage.find((t) => t.date === d) || {}).einheiten) || [];
    };
    // V9.90.0 trainingslager-1.0: Hinweis zur Woche (Lagerwoche mit Zuschlag, Erholungswoche danach)
    const lagerHinweis = !lagerW ? null : lagerW.art === "nach" ? "Erholungswoche nach dem Trainingslager: weniger Umfang, nur eine Schlüsseleinheit – der Körper nimmt die Lagerwochen jetzt auf."
      : lagerW.rennen ? "Trainingslager in einer Rennwoche: kein Zuschlag, das Rennen geht vor."
      : lagerW.krank ? "Trainingslager in dieser Woche, aber die Rückkehr nach der Krankheit geht vor: kein Zuschlag, lockere Rückkehrwoche."
      : `Trainingslager (${lagerW.tage} Tag${lagerW.tage === 1 ? "" : "e"} in dieser Woche): ${lagerW.faktor > 1.005 ? "+" + Math.round((lagerW.faktor - 1) * 100) + " % Umfang, alle Sportarten haben Zeit" : "Umfang wie geplant (Grenze 20 h)"}.`;
    // V9.99.25 krank-rueckkehr-1.0: eine festgehaltene (gespeicherte) Woche ändert die Krankheits-Regel nie still – der Test bleibt stehen und der Hinweis sagt das ehrlich
    const krankFest = (x) => {
      if (!krankW || !x || !Array.isArray(x.hinweise) || !Array.isArray(x.tage)) return x;
      let geaendert = false;
      const h = x.hinweise.map((t) => {
        const m = typeof t === "string" ? /^(.+ am (\d+)\.(\d+)\.) nicht eingeplant (\(.+\)) – im Testkalender verschieben$/.exec(t) : null;
        if (m && x.tage.some((d) => d.date && +d.date.slice(8) === +m[2] && +d.date.slice(5, 7) === +m[3] && (d.einheiten || []).some((e) => e.art === "test"))) { geaendert = true; return `${m[1]} steht noch in deiner gespeicherten Woche ${m[4]} – im Testkalender verschieben`; }
        if (x.festgehalten && !x.erholung && typeof t === "string" && /^Rückkehr nach (längerer )?Krankheit: lockere Woche/.test(t)) { geaendert = true; return t + ". Diese Woche ist gespeichert und bleibt, wie sie ist – «Anpassen» rechnet sie locker"; }
        return t;
      });
      return geaendert ? Object.assign({}, x, { hinweise: h }) : x;
    };
    const wa1 = sanft.length && wa && Array.isArray(wa.hinweise) ? Object.assign({}, wa, { hinweise: wa.hinweise.concat(`Sanfter Einstieg nach der Krankheit: ${sanft.map((x) => `${["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"][Math.round((Date.parse(x.date) - Date.parse(mo)) / 864e5)]} höchstens ${x.max} min`).join(", ")}. Mit 10 bis 20 Minuten ganz locker beginnen und spüren, wie es geht. Mehr Zeit setzt du beim Tag selbst.`) }) : wa;
    const wH = krankFest(lagerHinweis && wa1 && Array.isArray(wa1.hinweise) ? Object.assign({}, wa1, { hinweise: [lagerHinweis].concat(wa1.hinweise) }) : wa1);
    return { lagerW, w: wH, wPlan: krankFest(w), w0: basis, w0vorZiel: basis0, ziel: zielK || ziel, w0roh: w0, verteilt: !teilweise && !!(w0v && w0v.verteilung), verf, lang, ctxE, wahl, S, css, vg, ausSaison, vorbei, offset, erh, E75, basis75: ba, rampe: R, skalen: sk, gross, nachTouren,
      vorher, vorherDatum, akAuto,                                           // verfuegbarkeit-draussen-1.0: Aktivitäten aus der Verfügbarkeit (Einträge wie V77.eintrag, auto: true)
      rueckkehr: krankW ? { grund: krankW.grund || "krank", erholung: !!krankW.erholung, aufbau: !!krankW.aufbau, folge: !!krankW.folge, aktuell: !!krankW.aktuell } : null,   // rueckkehr-coach-1.0: Woche nach Krankheit, Verletzung oder Pause
      sportart: SA, aufteilung75: AUF, auto, autoIn, modell };
  }
  /** aufbau-1.2 (V7.6.2): geplante Läufe ab heute aus den Wochen vor der Woche «offset» (was dort gilt: Mein Plan mit Verteilung und Ampel), Distanz
   *  aus dem Zonenprofil wie der Vorschlag (V64.kmSchaetzung). Nur die Wochen, die ins 30-Tage-Fenster reichen; jede Woche einmal je Durchgang
   *  (zwischengespeichert: neu bei «meinplan», neuen Daten, neuem Tag, spätestens nach 3 s). */
  let PROJ = null, LAUFE = null;
  document.addEventListener("meinplan", () => { PROJ = null; LAUFE = null; });
  M.projLeeren = () => { PROJ = null; LAUFE = null; };                                     // V9.2.1: nach einer gespeicherten Woche, bevor die Folgewoche rechnet
  /** V9.2.1 umplanen-1.1 (Folgewoche): Einheiten am letzten Tag der Woche vor «offset» (was dort gilt: Mein Plan mit Verteilung und Ampel) – für den
   *  Montag der Woche «offset». Zwischengespeichert wie geplanteLaeufe (je Durchgang einmal je Woche, neu bei «meinplan»). */
  function vortag(offset) {
    const h = heuteISO(), jetzt = Date.now();
    if (!PROJ || PROJ.D !== C.D || PROJ.h !== h || jetzt - PROJ.zeit > 3000) PROJ = { D: C.D, h, zeit: jetzt, wochen: new Map() };
    const P = PROJ; if (!P.vortag) P.vortag = new Map();
    if (P.vortag.has(offset)) return P.vortag.get(offset);
    P.vortag.set(offset, []);                                                  // gegen Wiederholung
    let L = [];
    try {
      const K = kontext(offset - 1), d = V64().addDays(V64().addDays(V64().montag(h), 7 * offset), -1);
      const t = K && K.w ? K.w.tage.find((x) => x.date === d) : null;
      L = t && !t.rennen ? (t.einheiten || []).slice() : [];
    } catch (err) { console.error(err); L = []; }
    P.vortag.set(offset, L);
    return L;
  }
  /** rechenzeit-1.0 (Restaufgaben 14.12.2026): die absolvierten Läufe (V64.laeufe) einmal je Durchgang statt bei jeder der gut 60 Wochen-Rechnungen in der Plan-Ansicht
   *  (Filter, Umformen und Sortieren aller Aktivitäten); gleiche Regel wie PROJ: neu bei anderen Daten, anderer Zahl Aktivitäten, «meinplan», spätestens nach 3 s.
   *  Die Läufe werden nur gelesen (V64.laufGrenze, V66.aufbauHinweis); weitergegeben wird eine Kopie der Liste. */
  function laeufeAbsolviert() {
    const A = C.D.activities, n = A ? A.length : -1, jetzt = Date.now();
    if (!LAUFE || LAUFE.A !== A || LAUFE.n !== n || jetzt - LAUFE.zeit > 3000) LAUFE = { A, n, zeit: jetzt, L: V64().laeufe(A) };
    return LAUFE.L.slice();
  }
  function geplanteLaeufe(offset) {
    const V = V64(), h = heuteISO(), jetzt = Date.now();
    if (!PROJ || PROJ.D !== C.D || PROJ.h !== h || jetzt - PROJ.zeit > 3000) PROJ = { D: C.D, h, zeit: jetzt, wochen: new Map() };
    const P = PROJ, gelaufen = new Set(laeufeAbsolviert().filter((r) => r.date === h).map((r) => r.date)), out = [];
    for (let k = Math.max(0, offset - 5); k < offset; k++) {
      if (!P.wochen.has(k)) {
        P.wochen.set(k, []);                                                  // gegen Wiederholung, falls die Woche sich selbst bräuchte
        let L = [];
        try {
          const K = kontext(k);
          if (K && K.w) for (const t of K.w.tage || []) {
            if (t.date < h || (t.date === h && gelaufen.has(h))) continue;
            for (const e of t.einheiten || []) {
              if (e.sport !== "lauf" || e.art === "draussen") continue;      // V7.7: Traillauf ohne bekannte Distanz – erhöht die Grenze nicht
              const km = V.kmSchaetzung(e, K.skalen);
              if (isNum(km) && km >= 0.5) L.push({ date: t.date, km, min: e.dauer || null, name: e.titel || "", id: null, geplant: true });
            }
          }
        } catch (err) { console.error(err); L = []; }
        P.wochen.set(k, L);
      }
      for (const r of P.wochen.get(k)) out.push(r);
    }
    return out;
  }
  /** V7.2 verfuegbarkeit-1.0: Verfügbarkeit aus den Daten, darüber die noch nicht eingespielten Eingaben auf diesem Gerät. */
  function verfuegbarkeit() {
    if (!window.V66 || !window.V66.verfuegbarkeit) return null;
    // V9.2 woche-einstellen-1.0: im Bearbeiten-Modus gilt darüber die Verfügbarkeit des Entwurfs (erst mit ✓ gespeichert)
    const e = ENT && ENT.aktiv() ? ENT.vf() : [];
    return window.V66.verfuegbarkeit(C.D.plan_verfuegbarkeit || [], ((UI() && UI().Inbox && UI().Inbox.data) || {}).verfuegbarkeit || [], e);
  }
  M.verfuegbarkeit = () => { C = C || (UI() && UI().C); return C ? verfuegbarkeit() : null; };
  /** V6.6 eigenplan-1.0: Mein Plan einer Woche (Daten, darüber die noch nicht eingespielte Fassung auf diesem Gerät). */
  function gespeichert(mo) {
    const id = "wo-" + mo, f = (L) => (L || []).find((e) => e && e.id === id) || null;
    return f(((UI() && UI().Inbox && UI().Inbox.data) || {}).planwoche) || f(C.D.plan_woche);
  }
  /* V7.9 bearbeiten-1.0 (Vorlage «Bearbeiten»): im Bearbeiten-Modus gilt für jede geänderte Woche der Entwurf; gespeichert wird erst mit ✓
     (V66UI.entwurfSpeichern), ✕ verwirft ihn. Jeder Schritt (V66.aendern) bleibt im Verlauf für ↶ und ↷. */
  let ENT = null;
  const ent = () => { if (!ENT && window.V78 && window.V78.entwurf) ENT = window.V78.entwurf((mo) => (C ? gespeichert(mo) : null), () => { PROJ = null; }); return ENT; };
  function planEintrag(mo) { const e = ent(); return e && e.hat(mo) ? e.eintrag(mo) : gespeichert(mo); }
  /** V78.entwurf (js/v78.js): aktiv, starten, beenden, neu, zurueck, vor, kannZurueck, kannVor, aenderungen, schritte */
  Object.defineProperty(M, "entwurf", { get: ent, enumerable: true });
  /** V6.6: Woche nach Modell (Mein Plan) für einen beliebigen Montag – für Kalender, Tagesblatt und Wochenblatt (js/v66-ui.js). */
  M.kontextFuer = function (mo) {
    C = C || (UI() && UI().C); if (!C || !V64() || !AN()) return null;
    const off = Math.round((Date.parse(mo + "T12:00:00Z") - Date.parse(V64().montag(heuteISO()) + "T12:00:00Z")) / (7 * 864e5));
    return kontext(off);
  };
  M.planEintrag = (mo) => { C = C || (UI() && UI().C); return C ? planEintrag(mo) : null; };
  /** Enduco-Plan der Woche (Garmin-Kalender): Stunden und Verteilung aus den Workout-Schritten (Rad und Laufen); liste = Einheiten für
   *  vergleich-1.1 (Kalender und, wo dort nichts stand, Workouts, die auf der Uhr liefen). */
  function enducoWoche(mo) {
    // vergleich-1.4: selbst gesendete Einheiten (Mein Plan, garmin-senden-1.0) sind nie Enduco
    const eigen = (p) => (window.V66 && window.V66.eigenGarmin ? window.V66.eigenGarmin(p, C.D.plan_garmin) : false);
    const bis = V64().addDays(mo, 6), P = (C.D.planned || []).filter((p) => p && p.date >= mo && p.date <= bis && !eigen(p));
    const z = { locker: 0, mittel: 0, hart: 0, offen: 0 }, stufen = [], liste = []; let s = 0, mit = 0, ohne = 0;
    for (const p of P) {
      const e = H() && H().profilVon ? H().profilVon(p) : null, d = e ? e.dauer : p.dur_s;
      if (isNum(d)) s += d;
      if (["schwimm", "rad", "lauf"].includes(p.sport)) {
        const st = V64().planStufe(e && e.pr ? e.pr.balken : null, `${p.title || ""} ${p.desc || ""}`), k = p.sport === "lauf" && e ? V64().planKm(e.wo) : null;
        stufen.push({ p, st });
        liste.push({ date: p.date, sport: p.sport, titel: p.title, dauer_s: isNum(d) ? d : null, stufe: st ? st.stufe : null, quelle: st ? st.quelle : null,
          km: k && k.km > 0 ? k.km : null, kmVollst: !!(k && k.vollst), herkunft: "kalender" });
      }
      if (p.sport !== "rad" && p.sport !== "lauf") continue;
      if (e && e.pr && e.pr.balken.length) { const t = V64().tidAusBalken(e.pr.balken); for (const k in z) z[k] += t[k]; mit++; } else ohne++;
    }
    const uhr = V64().enducoAusUhr((C.D.activities || []).filter((a) => a && a.date >= mo && a.date <= bis), P, C.D.plan_garmin);
    return { P, stunden: s / 3600, z, mit, ohne, stufen, liste: liste.concat(uhr) };
  }
  /** V6.5 planwahl-1.0: deine Wahl je Tag (Daten, darüber die noch nicht eingespielten Eingaben auf diesem Gerät). */
  function wahlMap() {
    const m = new Map();
    for (const w of (C.D.plan_wahl || [])) if (w && w.date) m.set(w.date, w.wahl);
    const lok = UI() && UI().Inbox && UI().Inbox.data ? UI().Inbox.data.planwahl || [] : [];
    for (const w of lok) if (w && w.date) m.set(w.date, w.wahl);
    return m;
  }
  const WAHL_WORT = { enduco: "Enduco", vorschlag: "Vorschlag", frei: "frei" };
  async function wahlSetzen(date, wahl) {
    const I = UI() && UI().Inbox; if (!I || !I.data) return;
    await I.upsert("planwahl", { id: "pw-" + date, date, wahl, v: "planwahl-1.0", gespeichert: new Date().toISOString() });
    wocheZeichnen();
    try { verlaufZeichnen(); } catch (e) { console.error(e); }
  }
  /** Absolvierte Einheiten einer Woche (Schwimmen, Rad, Laufen) für vergleich-1.1. */
  function istWoche(mo) {
    const bis = V64().addDays(mo, 6);
    return (C.D.activities || []).filter((a) => a && a.date >= mo && a.date <= bis && ["schwimm", "rad", "lauf"].includes(a.sport))
      .map((a) => ({ date: a.date, sport: a.sport, dauer_s: a.mv || a.dur || 0, km: a.km }));
  }
  /** Absolviert, letzte 4 Wochen, Rad und Laufen: Puls in den Bereichen des aktiven Zonenprofils (sonst Garmin-Zonen). */
  function istTid() {
    const h = heuteISO(), von = FK().addDays(h, -27), z = [0, 0, 0], g = [0, 0, 0]; let n = 0, ng = 0;
    for (const sp of ["rad", "lauf"]) {
      const S = FK().zoneSummary(C.D.activities, C.D.zonen, sp, von, h);
      S.profil.z.forEach((v, j) => (z[j] += v)); n += S.profil.n; S.garmin.z.forEach((v, j) => (g[j] += v)); ng += S.garmin.n;
    }
    const q = n ? z : g;
    return { z: { locker: q[0], mittel: q[1], hart: q[2] }, n: n || ng, basis: n ? "profil" : ng ? "garmin" : null };
  }

  /* ---------- Bausteine der Anzeige ---------- */
  function zFarbe(k) { const Z = V6().ZONEN[V64().FARBE[k] || "offen"] || V6().ZONEN.offen; return Z.farbe; }
  function chip(k) { const f = zFarbe(k); return `<span class="zchip" style="--zc:${f};background:${V6().rgba(f, 0.2)}">${esc(ZKURZ[k] || k)}</span>`; }
  function hauptKey(e) { let best = null; for (const [k] of e.teile) if (STUFE[k] != null && (best == null || STUFE[k] > STUFE[best])) best = k; return best; }
  /** Balkenprofil eines Vorschlags im Format von V6.profil (für V6.profilSVG). */
  function profil(e, sk) {
    if (Array.isArray(e.stufen) && e.stufen.length) return stufenProfil(e, sk);
    let t = 0; const balken = e.teile.map(([k, m]) => { const b = { x0: t, w: m * 60, d: m * 60, key: V64().FARBE[k] || "offen", h: Math.max(0.12, Math.min(1, 0.1 + 0.9 * ((POS[k] ?? 1) / 5))) }; t += m * 60; return b; });
    return { balken, breite_s: t, dauer_s: t };
  }
  /** Stufentest (stufentest-vorlage-1.0, V9.62.0): Einfahren und Ausfahren niedrig, Stufen steigend in der Zonenfarbe ihres Zielwerts (nur mit Zonenprofil, sonst grau), rote Striche am Ende jeder Stufe (Laktat). */
  function stufenProfil(e, sk) {
    const V = V6(), n = e.stufen.filter((x) => x.typ === "stufe").length; let t = 0; const balken = [], marken = [];
    for (const st of e.stufen) {
      const s = st.min * 60; let key = st.typ === "stufe" ? "offen" : st.typ === "pause" ? "pause" : "z1";
      if (st.typ === "stufe" && sk && V.skalaKey) {
        const art = isNum(st.w) ? "watt" : "pace", wert = isNum(st.w) ? st.w : 3600 / st.kmh, k = V.skalaKey(e.sport, art), z = k && sk[k] ? V.zoneVon(wert, sk[k], art) : null;
        if (z && V.ZONEN[z.key]) key = z.key;
      }
      balken.push({ x0: t, w: s, d: s, key, h: st.typ === "stufe" ? 0.3 + 0.7 * (st.nr / n) : st.typ === "pause" ? 0.12 : 0.22 });
      if (st.lak) marken.push({ x_s: t + s - Math.min(15, s / 4) });
      t += s;
    }
    return { balken, marken, breite_s: t, dauer_s: t };
  }
  function quelleLi(id) {
    const q = WS() && WS().QUELLEN[id]; if (!q) return "";
    const l = WS().link(id);
    return `<li>${l ? `<a href="${esc(l)}" target="_blank" rel="noopener">${esc(q.zit)}</a>` : `<b>${esc(q.zit)}</b>`} – ${esc(q.kern)}</li>`;
  }
  function tidZeile(name, t, zusatz) {
    if (!t) return `<div class="mo-tz leer"><div class="mo-tk2"><span class="mo-tn">${esc(name)}</span></div><p class="mo-leer">${esc(zusatz || "keine Zeiten mit Zielbereich")}</p></div>`;
    const seg = ["locker", "mittel", "hart"].map((k, i) => (t.anteil[i] > 0 ? `<i style="flex:${t.anteil[i].toFixed(4)};background:var(${FARB3[k]})"></i>` : "")).join("");
    return `<div class="mo-tz"><div class="mo-tk2"><span class="mo-tn">${esc(name)}</span><span class="mo-tm">${esc(t.muster)}${t.pi != null ? ` · PI ${komma(t.pi.toFixed(2))}` : ""}</span></div>
      <div class="mo-bar" role="img" aria-label="${esc(name)}: ${t.pct[0]} % locker, ${t.pct[1]} % mittel, ${t.pct[2]} % hart">${seg}</div>
      <div class="mo-tp"><span><i style="background:var(${FARB3.locker})"></i>${t.pct[0]} % locker</span><span><i style="background:var(${FARB3.mittel})"></i>${t.pct[1]} % mittel</span><span><i style="background:var(${FARB3.hart})"></i>${t.pct[2]} % hart</span></div>
      ${zusatz ? `<small class="mo-tz-z">${esc(zusatz)}</small>` : ""}</div>`;
  }

  /* ---------- Vergleich mit Enduco (vergleich-1.1) ---------- */
  const STUFE_WORT = { alles: "hart", schwelle: "Schwelle", locker: "locker", test: "Test", offen: "offen" };
  function stufeTag(st) { const k = STUFE_WORT[st] ? st : "offen"; return `<span class="vg-st ${k}">${STUFE_WORT[k]}</span>`; }
  const wtag = (iso) => ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"][new Date(iso + "T12:00:00").getDay()];
  /** V6.5: Zusammenfassung deiner Wahl je Tag (vergleich-1.2; 1.3: «Vorschlag» = bearbeitete Woche, falls bearbeitet). */
  function wahlHTML(g) {
    if (!g || !(g.n.enduco + g.n.vorschlag + g.n.frei)) return "";
    const n = [g.n.enduco ? `Enduco an ${g.n.enduco} ${g.n.enduco === 1 ? "Tag" : "Tagen"}` : "", g.n.vorschlag ? `Vorschlag an ${g.n.vorschlag}` : "", g.n.frei ? `frei an ${g.n.frei}` : ""].filter(Boolean).join(", ");
    return `<p class="vg-ist keep">Deine Wahl: ${esc(n)}.${g.fertig ? ` An ${g.fertig} abgeschlossenen ${g.fertig === 1 ? "Tag" : "Tagen"} mit Enduco oder Vorschlag lag das Training ${hm(g.abw_min)} neben dem gewählten Plan (geplant ${hm(g.plan_min)}, absolviert ${hm(g.ist_min)}; je Sportart gezählt).` : g.n.enduco + g.n.vorschlag ? " Noch kein abgeschlossener Tag mit Enduco oder Vorschlag." : ""}${g.n.frei ? " Frei gewählte Tage werden nicht mit einem Plan verglichen." : ""}${g.ohneDauer ? ` ${g.ohneDauer} ${g.ohneDauer === 1 ? "Tag" : "Tage"} ohne bekannte Enduco-Dauer nicht gezählt.` : ""}</p>`;
  }
  function vergleichHTML(VG, K) {
    const titel = `<h3 class="abschnitt">Vergleich mit Enduco</h3>`;
    if (VG.leer) return `${titel}${wahlHTML(VG.gewaehlt)}<p class="vg-leer">${K.vorbei ? "Für diese Woche gibt es keine Enduco-Daten (weder im Garmin-Kalender noch als Workout auf der Uhr)." : "Von Enduco steht für diese Woche noch nichts im Garmin-Kalender – du exportierst meist am Vortag."}</p>`;
    // V6.4.4 (Audit D11): Enduco nur teilweise bekannt → Summen und Stufen als «mind.», nicht als Vergleich
    const S = VG.summen, teil = !!(VG.abdeckung && !VG.sicher), mind = (x) => (teil ? `mind. ${x}` : x), zeile = (n, a, b) => `<tr><th scope="row">${n}</th><td>${a}</td><td>${b}</td></tr>`;
    const zelle = (x) => `${hm(x.min)}${x.n ? ` <small>(${x.n})</small>` : ""}${x.offen ? ` <small>+${x.offen} ohne Dauer</small>` : ""}`;
    const fenster = VG.vorbei ? "ganze Woche" : `bis ${wtag(VG.planBis)} ${dkurz(VG.planBis)} (so weit Enduco im Kalender steht)`;
    const uhr = VG.E.filter((x) => x.herkunft === "uhr").length;
    const ist = VG.naeher ? `<p class="vg-ist keep">Absolviert bis ${esc(wtag(VG.naeher.bis))} ${esc(dkurz(VG.naeher.bis))}: ${hm(S.I.total.min)} – ${VG.naeher.urteil === "ähnlich" ? "<b>etwa gleich nah</b> an beiden Plänen" : `<b>näher an ${VG.naeher.urteil === "Enduco" ? "Enduco" : "deinem Vorschlag"}</b>`} (Abweichung je Sportart zusammen: Enduco ${hm(VG.naeher.E)}, Vorschlag ${hm(VG.naeher.V)}${VG.naeher.ohne && VG.naeher.ohne.length ? `; ohne ${VG.naeher.ohne.map((sp) => SPORT_WORT[sp] || sp).join(" und ")}, weil dort die Enduco-Dauer nicht bekannt ist` : ""}).</p>`
      : VG.abdeckung && !VG.sicher ? `<p class="vg-ist keep">Absolviert: ${hm(S.I ? S.I.total.min : 0)} – kein Urteil, weil der Enduco-Plan nur teilweise bekannt ist.</p>` : "";
    return `${titel}<p class="vg-fenster">Geplant, ${esc(fenster)}${uhr ? ` · ${uhr} Enduco-Einheit${uhr > 1 ? "en" : ""} nur von der Uhr (ausgeführt)` : ""}:</p>
      <table class="vg-t" data-keine-liste><thead><tr><th></th><th scope="col">Enduco</th><th scope="col">Vorschlag${K.w && K.w.bearbeitet ? " <small>bearbeitet</small>" : ""}</th></tr></thead><tbody>
        ${zeile("Schwimmen", zelle(S.E.schwimm), zelle(S.V.schwimm))}${zeile("Rad", zelle(S.E.rad), zelle(S.V.rad))}${zeile("Laufen", zelle(S.E.lauf), zelle(S.V.lauf))}
        ${zeile("<b>Total</b>", `<b>${mind(zelle(S.E.total))}</b>`, `<b>${zelle(S.V.total)}</b>`)}
        ${zeile("hart", mind(VG.stufen.E.alles.length), VG.stufen.V.alles.length)}${zeile("Tempo, Schwelle", mind(VG.stufen.E.schwelle.length), VG.stufen.V.schwelle.length)}</tbody></table>
      ${teil ? `<p class="vg-fenster">Enduco nur teilweise bekannt: «mind.» = was im Kalender oder auf der Uhr stand.</p>` : ""}
      ${ist}${wahlHTML(VG.gewaehlt)}
      ${VG.unterschiede.length ? `<ul class="mo-hinweise vg-u">${VG.unterschiede.map((u) => `<li${u.art === "abdeckung" ? ' class="warn-t"' : ""}>${esc(u.text)}</li>`).join("")}</ul>` : `<p class="vg-leer">Keine grossen Unterschiede in Stunden, Intensität und langen Einheiten.</p>`}`;
  }
  /** Karte «Vorschlag und Enduco über die Wochen»: letzte 8 Wochen, je nachgerechneter Vorschlag gegen Enduco und Absolviertes. */
  function verlaufZeichnen() {
    const box = $("vg-verlauf"); if (!box) return;
    const V = V64(), h = heuteISO(), rows = [], WM = wahlMap(); let nE = 0, nV = 0, nG = 0;
    for (let off = -1; off >= -8; off--) {
      const K = kontext(off), w = K.w, E = enducoWoche(w.woche), VG = V.vergleich({ w, enduco: E.liste, ist: istWoche(w.woche), heute: h, wahl: WM });
      const kw = V6().isoWoche(w.woche), S = VG.summen, iMin = VG.I.reduce((a, x) => a + x.min, 0);
      const urteil = VG.naeher ? VG.naeher.urteil : null;
      if (urteil === "Enduco") nE++; else if (urteil === "Vorschlag") nV++; else if (urteil === "ähnlich") nG++;
      const info = VG.leer ? "keine Enduco-Daten" : !VG.sicher ? `Enduco nur teilweise bekannt (${VG.abdeckung.mitPlan} von ${VG.abdeckung.n} Einheiten)`
        : `Enduco ${hm(S.E.total.min)} · Vorschlag ${hm(S.V.total.min)} · absolviert ${hm(iMin)} · hart ${VG.stufen.E.alles.length}/${VG.stufen.V.alles.length}`;
      const gw = VG.gewaehlt, gwText = gw && (gw.n.enduco || gw.n.vorschlag) ? ` · gewählt: ${[gw.n.enduco ? `Enduco ${gw.n.enduco}` : "", gw.n.vorschlag ? `Vorschlag ${gw.n.vorschlag}` : ""].filter(Boolean).join(", ")}` : "";
      rows.push(`<li><button type="button" class="vg-w" data-vgw="${off}"><span class="vg-wk"><b>KW ${kw}</b> ${esc(dkurz(w.woche))}–${esc(dkurz(V.addDays(w.woche, 6)))}<small>${esc(info + gwText)}</small></span>${urteil ? `<span class="vg-urteil ${urteil === "Enduco" ? "e" : urteil === "Vorschlag" ? "v" : "g"}">${urteil === "ähnlich" ? "ähnlich" : `näher an ${urteil === "Enduco" ? "Enduco" : "Vorschlag"}`}</span>` : ""}</button></li>`);
    }
    const n = nE + nV + nG;
    box.innerHTML = `<p class="vg-sum keep" role="status">${n ? `In ${n} ${n === 1 ? "Woche" : "Wochen"} mit bekanntem Enduco-Plan: ${nE}× näher an Enduco, ${nV}× näher am Vorschlag${nG ? `, ${nG}× ähnlich` : ""}.` : "Noch keine Woche, in der der Enduco-Plan genug bekannt ist – der Vergleich füllt sich mit jeder Woche."}</p>
      <ul class="vg-liste">${rows.join("")}</ul>
      <div class="row mo-knoepfe"><button type="button" class="btn" data-wissen="vergleich">Vergleich erklärt</button></div>
      <p class="hint">${esc(V.VERSIONS.vergleich)}: Enduco = Garmin-Kalender (Export meist am Vortag), dazu Workouts, die auf der Uhr liefen; Zwift-Einheiten ohne Uhr-Workout und ausgelassene Einheiten fehlen. «näher an» = kleinere Abweichung der Stunden je Sportart, nur bei Wochen, in denen mindestens 60 % der absolvierten Einheiten einen Enduco-Eintrag haben. Welcher Plan besser ist, zeigt erst die Entwicklung – und nur, wenn du einem Plan auch folgst.</p>`;
    box.querySelectorAll("[data-vgw]").forEach((b) => (b.onclick = () => { WOCHE = +b.dataset.vgw; wocheZeichnen(); if (window.LAUI && LAUI.bereit() && $("view-labor") && $("view-labor").classList.contains("la-menue")) { LAUI.karte("mo-woche-card"); return; } const c = $("mo-woche-card"); if (c) c.scrollIntoView(weich({ block: "start" })); }));
  }

  /* ---------- Plan: Zeichnen ---------- */
  M.zeichnen = function () {
    C = UI() && UI().C; if (!C || !V64() || !V6() || !AN()) return;
    try { V6().farbenLesen(); } catch (e) { /* ohne Farben weiter */ }
    try { wocheZeichnen(); } catch (e) { console.error(e); const b = $("mo-woche"); if (b) b.innerHTML = `<p class="warn-t">Wochenvorschlag nicht berechenbar.</p>`; }
    try { modellZeichnen(); } catch (e) { console.error(e); }
    try { verlaufZeichnen(); } catch (e) { console.error(e); const b = $("vg-verlauf"); if (b) b.innerHTML = `<p class="warn-t">Verlauf nicht berechenbar.</p>`; }
    try { aufbauZeichnen(); } catch (e) { console.error(e); const b = $("ab-inhalt"); if (b) b.innerHTML = `<p class="warn-t">Aufbau-Check nicht berechenbar.</p>`; }
  };

  function wocheZeichnen() {
    const box = $("mo-woche"); if (!box) return;
    const K = (LETZTE = kontext(WOCHE)), w = K.w, E = enducoWoche(w.woche), h = heuteISO(), V = V64();
    const WM = wahlMap(), VG = V.vergleich({ w, enduco: E.liste, ist: istWoche(w.woche), heute: h, wahl: WM });
    const planDauer = (p) => (H() && H().planDauer ? H().planDauer(p) : p.dur_s);
    const tage = w.tage.map((t, ti) => {
      const ist = (C.D.activities || []).filter((a) => a.date === t.date), plan = E.P.filter((p) => p.date === t.date);
      const vor = t.rennen ? `<div class="mo-rennen">${V6().icon("flagge", 17)}<b>${esc(t.rennen.name)}</b>${t.rennen.prio ? `<span class="pl-prio">${esc(t.rennen.prio)}</span>` : ""}</div>`
        : !t.einheiten.length ? `<span class="mo-frei">${esc(t.notiz || "frei")}</span>`
        : t.einheiten.map((e, ei) => `<button type="button" class="mo-e${e.art === "test" ? " test" : ""}" data-moe="${ti}:${ei}">
            <span class="mo-sp" style="--sp:${spFarbe(e.sport)}">${V6().sportIcon(e.sport, 16)}</span>
            <span class="mo-et"><b>${esc(e.titel)}</b><small>${hm(e.dauer)}${e.check ? " · mit Laktat-Check" : ""}${e.ersetzt ? " · statt " + esc(e.ersetzt) : ""}${e.gekappt ? " · statt " + esc(e.gekappt) : ""}${e.vorTest ? " · locker vor dem Test" : ""}</small></span>
            ${hauptKey(e) ? chip(hauptKey(e)) : ""}</button>`).join("");
      const eTag = VG.E.filter((x) => x.date === t.date), andere = plan.filter((p) => !["schwimm", "rad", "lauf"].includes(p.sport));
      const end = eTag.length || andere.length ? `<p class="mo-neben"><span class="mo-q">Enduco</span>${eTag.map((x) => `${esc(x.titel)}${isNum(x.min) ? " " + hm(x.min) : ""} ${stufeTag(x.stufe)}${x.herkunft === "uhr" ? " <small>(Uhr)</small>" : ""}`)
        .concat(andere.map((p) => { const d = planDauer(p); return `${esc(p.title || SPORT_WORT[p.sport] || "Einheit")}${isNum(d) ? " " + hm(d / 60) : ""}`; })).join(" · ")}</p>` : "";
      const done = ist.length ? `<p class="mo-neben ist"><span class="mo-q">absolviert</span>${ist.map((a) => `${esc(SPORT_WORT[a.sport] || a.sport)} ${hm((a.mv || a.dur || 0) / 60)}`).join(" · ")}</p>` : "";
      const wa = WM.get(t.date) || null, wahlOk = !t.rennen && (t.einheiten.length || eTag.length || wa);   // V6.5 planwahl-1.0
      const wahl = wahlOk ? `<div class="mo-wahl" role="group" aria-label="${esc(t.wt)} ${esc(dkurz(t.date))}: welchem Plan folgst du?"><span>Ich folge</span>${V.WAHLEN.map((k) =>
        `<button type="button" data-mowahl="${esc(t.date)}|${k}" aria-pressed="${wa === k}">${WAHL_WORT[k]}</button>`).join("")}</div>` : "";
      return `<li class="mo-tag${t.date === h ? " heute" : ""}${t.date < h ? " vorbei" : ""}"><div class="mo-tk"><b>${esc(t.wt)}</b><small>${esc(dkurz(t.date))}</small></div><div class="mo-te">${vor}${end}${done}${wahl}</div></li>`;
    }).join("");
    const tE = V.tid(E.z), pE = tE ? V.pruefen(w.modell, tE, { erholung: w.erholung, taper: w.taper, rennwoche: w.tage.some((t) => t.rennen) }) : null;
    const I = istTid(), tI = V.tid(I.z);
    const offen = E.z.offen ? ` · ${window.ZEIT.hms(E.z.offen)} ohne Zielbereich` : "";
    const kw = V6().isoWoche(w.woche), WT = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
    const konflikt = E.stufen.filter((x) => x.st && V.RANG[x.st.stufe] > V.RANG[w.intensitaet[x.p.sport]]).map((x) =>
      `<li>${esc(WT[new Date(x.p.date + "T12:00:00").getDay()])} ${esc(dkurz(x.p.date))} · ${esc(SPORT_WORT[x.p.sport])} «${esc(String(x.p.title || "Einheit").trim())}»: ${x.st.stufe === "alles" ? "harte Abschnitte" : "Tempo oder Schwelle"}${x.st.quelle === "titel" ? " (laut Titel)" : ""} – du hast «${esc(V.STUFE_TEXT[w.intensitaet[x.p.sport]])}» gewählt</li>`).join("");
    const eMin = VG.E.reduce((a, x) => a + (isNum(x.min) ? x.min : 0), 0), iMin = VG.I.reduce((a, x) => a + x.min, 0);
    box.innerHTML = `<div class="seg mo-seg" role="group" aria-label="Woche wählen"><button type="button" data-mow="-1" aria-pressed="${WOCHE === -1}">Letzte</button><button type="button" data-mow="0" aria-pressed="${WOCHE === 0}">Diese Woche</button><button type="button" data-mow="1" aria-pressed="${WOCHE === 1}">Nächste</button></div>
      <p class="mo-titel keep">KW ${kw} · ${esc(dkurz(w.woche))}–${esc(dkurz(V.addDays(w.woche, 6)))} · <b>${esc(w.modellName)}</b> · ${esc(w.phase)}${w.erholung ? " · Erholungswoche" : ""}${K.vorbei ? ` · <span class="mo-nach">nachgerechnet</span>` : ""}${w.bearbeitet ? ` · <span class="mo-nach">bearbeitet</span>` : ""}</p>
      <div class="kv mo-kv"><div><b>${hm(w.minuten.total)}</b><span>${w.bearbeitet ? "Vorschlag, bearbeitet" : "Vorschlag"}</span></div><div><b>${eMin ? hm(eMin) : "–"}</b><span>Enduco bekannt</span></div><div><b>${K.vorbei || iMin ? hm(iMin) : isNum(w.stunden) ? hm(w.stunden * 60) : "–"}</b><span>${K.vorbei || iMin ? "absolviert" : "laut Phase"}</span></div></div>
      <ol class="mo-tage">${tage}</ol>
      <h3 class="abschnitt">Intensität Rad und Laufen</h3>
      <div class="mo-tid">${tidZeile(w.bearbeitet ? "Vorschlag, bearbeitet" : "Vorschlag", w.tid, w.pruefung.text)}
        ${tidZeile("Enduco geplant", tE, tE ? (pE && pE.text ? pE.text : "") + offen : E.P.length ? "Keine Rad- oder Lauf-Workouts mit Schritten in dieser Woche." : "Nichts im Garmin-Kalender für diese Woche.")}
        ${tidZeile("Absolviert, letzte 4 Wochen", tI, tI ? `${I.n} Einheiten, nach Puls${I.basis === "garmin" ? " (Garmin-Zonen, andere Grenzen)" : ""} – zählt harte Anteile eher zu tief` : "Keine Einheiten mit Pulszonen in den letzten 4 Wochen.")}</div>
      ${w.hinweise.length ? (w.bearbeitet ? `<details class="mo-hin-alt"><summary>Hinweise zum ursprünglichen Vorschlag</summary><ul class="mo-hinweise">${w.hinweise.map((x) => `<li>${esc(x)}</li>`).join("")}</ul><p class="hint">Sie gelten für den Vorschlag vor deinen Änderungen, nicht für die Tage oben.</p></details>` : `<ul class="mo-hinweise">${w.hinweise.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`) : ""}
      ${vergleichHTML(VG, K)}
      ${konflikt ? `<h3 class="abschnitt">Enduco und deine Intensität je Sportart</h3><ul class="mo-hinweise mo-konflikt">${konflikt}</ul>
        <p class="hint">Enduco lässt sich hier nicht ändern; die Seite zeigt nur, wo sein Plan über deiner Wahl liegt (${esc(V.VERSIONS.intensitaet)}: aus den Zielen der Schritte, ohne Ziele aus dem Titel).</p>` : ""}
      <div class="row mo-knoepfe"><button type="button" class="btn" data-wissen="modelle">Vorschlag erklärt</button><button type="button" class="btn" data-wissen="tid">Verteilung erklärt</button></div>
      <p class="hint">${K.vorbei ? "Vergangene Woche: so hätte die Seite am Montag geplant – Saison ab jener Woche, Stunden aus den 8 Wochen davor (von Hand gesetzte nur, wenn sie damals schon galten), CSS, Läufe und Aufbau-Grenze bis zum Sonntag davor, Tests der Woche auch wenn inzwischen erledigt; Modell, Intensität je Sportart und Zonenprofil wie heute eingestellt (Testvorschläge nach Regel gibt es nur ab heute). " : ""}Vorschlag neben Enduco (${esc(V.VERSIONS.woche)}, ${esc(V.VERSIONS.tid)}, ${esc(V.VERSIONS.vergleich)}): Phase und Stunden aus dem Wochenstunden-Vorschlag${K.ausSaison ? "" : " (Woche ausserhalb der Saisonplanung: Stunden «jetzt»)"}, Tests aus dem Testkalender, Ziele aus dem aktiven Zonenprofil${K.css ? `, CSS vom ${esc(dch(K.css.datum))}` : ", noch kein CSS-Test"}. Vorschlag und Enduco werden nach den Zielen der Abschnitte gezählt (nur die Arbeitsintervalle hart), Absolviertes nach Puls. «Ich folge» hält je Tag fest, welchem Plan du folgst (verschlüsselt mit «Direkt speichern», ${esc(V.VERSIONS.vergleich)}); es ändert nichts in Enduco oder Garmin. Stunden nur Schwimmen, Rad und Laufen (Heute und Kalender zählen alle Sportarten); «Enduco bekannt» = Garmin-Kalender (Dauer aus den Workout-Schritten) und Workouts, die nur auf der Uhr liefen – darum kann es etwas mehr sein als «geplant» unter Phasen. Von hier geht nichts nach Garmin oder Enduco (Senden: im Kalender, Tagesblatt «Garmin»).</p>`;
    box.querySelectorAll("[data-mow]").forEach((b) => (b.onclick = () => { WOCHE = +b.dataset.mow; wocheZeichnen(); }));
    box.querySelectorAll("[data-moe]").forEach((b) => (b.onclick = () => { const [ti, ei] = b.dataset.moe.split(":").map(Number); M.einheit(ti, ei); }));
    box.querySelectorAll("[data-mowahl]").forEach((b) => (b.onclick = () => { const [d, k] = b.dataset.mowahl.split("|"); wahlSetzen(d, k); }));   // V6.5 planwahl-1.0
  }

  /** Blatt einer vorgeschlagenen Einheit: Ablauf, Ziele aus dem Zonenprofil, Zweck und Quellen. */
  M.einheit = function (ti, ei) {
    C = C || (UI() && UI().C); if (!C || !LETZTE) return;
    const t = LETZTE.w.tage[ti], e = t && t.einheiten[ei]; if (!e) return;
    if (window.V66UI && window.V66UI.einheit) { window.V66UI.einheit(t.date, e.uid, { K: LETZTE }); return; }   // V6.6: mit Ändern, Verschieben, Entfernen
    M.einheitE(e, t.date, { K: LETZTE });
  };
  /** V6.6: Blatt einer Einheit aus «Mein Plan» bzw. dem Vorschlag; opt.K = Wochenkontext, opt.extra = HTML vor dem Fuss, opt.nachher(ov). */
  M.einheitE = function (e, date, opt) {
    opt = opt || {}; C = C || (UI() && UI().C);
    const K = opt.K || LETZTE; if (!C || !K || !e) return;
    const t = { date };
    const W = V6(), sk = TR() ? TR().zonen(C.D.zonen).skalen : {}, css = K.css ? K.css.s : null;
    const ziele = V64().ziele(e, sk, css), ueber = Math.round(e.minuten.mittel + e.minuten.hart);
    const fehlt = e.sport === "schwimm" ? "noch kein CSS-Test: nach Gefühl" : "kein aktives Zonenprofil: nach Gefühl";
    // V7.2 schwimmeinheit-1.0: Schwimm-Einheiten als Serien wie im Becken (Übungen, Hilfsmittel, Pausen), nicht nur als Text
    let swim = null;
    try {
      if (e.sport === "schwimm" && window.SW && window.SWUI && e.art !== "bibliothek")
        swim = window.V66UI && window.V66UI.schwimmEinheit ? window.V66UI.schwimmEinheit(e, date, K)     // V7.5: dieselbe Einheit wie Einheit-Seite und Export
          : window.SW.einheit(window.SW.artVon(e.id), { css_m: window.SW.cssStrecke ? window.SW.cssStrecke(e.id) : null, min: e.dauer, css_s: css, pool: e.pool || window.SWUI.becken(), ref_s: window.SW.refTempo(C.D.activities), woche: window.SWUI.woche(date), tag: window.SWUI.tag ? window.SWUI.tag(date) : null });
    } catch (err) { console.error(err); }
    const html = `<div class="ek-blatt-kopf"><span class="ek-sport gross" style="--sp:${spFarbe(e.sport)}">${W.sportIcon(e.sport, 28)}</span>
        <div><h2 id="v59-ov-h" tabindex="-1">${esc(e.titel)}</h2><p class="sub">${esc(tagText(t.date))} · ${e.quelle === "eigen" ? "eigene Einheit (Mein Plan)" : `Vorschlag «${esc(K.w.modellName)}»`}</p></div></div>
      <div class="kv ek-kv"><div><b>${hm(e.dauer)}</b><span>Dauer</span></div>${(e.sport === "rad" || e.sport === "lauf") && e.art !== "test" ? `<div><b>${window.ZEIT.min(ueber)}</b><span>über LT1</span></div>` : ""}${e.check ? `<div><b>Laktat</b><span>Kurzcheck</span></div>` : ""}</div>
      <h3 class="abschnitt">${W.icon("ablauf", 15)}Ablauf</h3>
      ${swim ? window.SWUI.html(swim) : `${e.art !== "test" || e.stufen ? W.profilSVG(profil(e), { gross: true, h: 96, label: "Ablauf: Breite = Dauer, Höhe und Farbe = Intensität" }) : ""}
      <ul class="mo-ablauf">${e.ablauf.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`}
      ${ziele.length ? `<h3 class="abschnitt">${W.icon("fokus", 15)}Ziele</h3><ul class="mo-ziele">${ziele.map((z) => `<li>${chip(z.key)}<span>${z.text ? esc(z.text) : `<em>${esc(fehlt)}</em>`}</span></li>`).join("")}</ul>` : ""}
      <h3 class="abschnitt">Warum</h3><p class="ek-text">${esc(e.zweck)}</p>
      ${e.quellen.length ? `<ul class="mo-quellen">${e.quellen.map(quelleLi).join("")}</ul>` : ""}
      <p class="ek-quelle">Vorschlag nach ${esc(V64().VERSIONS.woche)} und ${esc(V64().VERSIONS.modell)}; Ziele aus dem aktiven Zonenprofil${ziele.some((z) => z.key === "renntempo") ? ", Renntempo = knapp unter LT1 (eigene Festlegung)" : ""}. Nur ein Vorschlag – geändert wird nichts in Garmin oder Enduco.</p>
      ${opt.extra || ""}
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${W.icon("zurueck", 22)}</button>
        ${e.wissen ? `<button type="button" class="btn primary gross" data-wissen="${esc(e.wissen)}">Im Wissen nachlesen</button>` : ""}</div>`;
    const ov = V59().blatt("modell-einheit", html);
    if (swim) window.SWUI.binden(ov, () => M.einheitE(e, date, opt), () => M.einheitE(e, date, opt));
    if (opt.nachher) opt.nachher(ov);
  };
  M.cssAktuell = (bis) => { C = C || (UI() && UI().C); return C ? cssAktuell(bis) : null; };   // V9.99.127: für das Schwimm-Profil, ohne die ganze Woche zu rechnen
  M.profil = (e, sk) => profil(e, sk); M.chip = (k) => chip(k); M.hauptKey = (e) => hauptKey(e);

  /* V9.99.39 plan-unter-1.0: Trainingsmodell als Liste (Name und eine Zeile), Einzelheiten im Blatt dahinter; die Auswahl gilt erst nach «Übernehmen» */
  let MOST = null;
  function modellZeichnen() {
    const box = $("mo-wahl"); if (!box) return;
    const V = V64(), S = saison(), e = wahlEintrag(), wahl = V.wahl(e, S && S.haupt ? S.haupt.date : null, V.montag(heuteISO()));
    const jetzt = V.modellFuer(wahl, V.montag(heuteISO())), I = V.intensitaet(e), autoGew = wahl.modell === "automatisch";
    const mitWechsel = (m) => m === "kombiniert" || m === "automatisch";
    const SPN = { schwimm: "Schwimmen", rad: "Rad", lauf: "Laufen" }, SPW = ["schwimm", "rad", "lauf"];
    const weicht = (x) => x.m !== wahl.modell || (mitWechsel(x.m) && x.w !== wahl.wechsel) || SPW.some((sp) => x.i[sp] !== I[sp]);
    if (!MOST || !weicht(MOST)) MOST = { m: wahl.modell, w: wahl.wechsel, i: Object.assign({}, I) };   // ohne offene Änderung immer der gespeicherte Stand
    const st = MOST, dirty = weicht(st);
    const iText = SPW.map((sp) => `${SPN[sp]} ${V.STUFE_TEXT[I[sp]]}`).join(" · ");
    const modelle = V.REIHE.map((id) => { const Mo = V.MODELLE[id];
      return { id, name: Mo.name, kurz: Mo.kurz, standard: !!Mo.standard, quellen: (Mo.quellen || []).length, teile: (Mo.teile || []).map((t) => ({ name: V.MODELLE[t].name, kurz: V.MODELLE[t].kurz })) }; });
    const pf = V6().icon("zurueck", 16), zu = V6().icon("zurueck", 22);
    const hint = `Gespeichert wird verschlüsselt mit «Direkt speichern» (${esc(V.VERSIONS.modell)}, ${esc(V.VERSIONS.intensitaet)}). Das Modell bestimmt die Schlüsseleinheiten im Wochenvorschlag; liegt eine über deiner Intensität je Sportart, nimmt der Vorschlag die nächst leichtere derselben Sportart und verschiebt nichts. Phase und Stunden bleiben wie im Wochenstunden-Vorschlag. Enduco und Garmin bleiben unverändert.`;
    box.innerHTML = `<p class="mo-jetzt keep" role="status">${autoGew ? `Diese Woche entscheidet <b>«Automatisch»</b> (Gründe unten)` : `Diese Woche gilt <b>${esc(V.MODELLE[jetzt].name)}</b>${wahl.modell === "kombiniert" ? (jetzt === "polarisiert" ? `, ab ${esc(dch(wahl.wechsel))} rennspezifisch` : ` (seit ${esc(dch(wahl.wechsel))})`) : ""}`}.${e ? "" : " Standard – noch nicht gespeichert."}<br><span class="mo-int-jetzt">Intensität: ${esc(iText)}</span></p>
      <h3 class="abschnitt">Modell</h3>
      ${PU().modellListe(modelle, st.m, pf)}
      <h3 class="abschnitt">Intensität je Sportart</h3>
      ${PU().intensitaetListe(SPW.map((sp) => ({ sp, name: SPN[sp], text: V.STUFE_TEXT[st.i[sp]] })), pf)}
      ${dirty ? `<div class="row mo-knoepfe"><button class="btn primary" type="button" data-mo-ok>Übernehmen</button><button class="btn" type="button" data-mo-zurueck>Zurücksetzen</button></div>` : ""}
      <div id="mo-auto" class="v85-box"></div>
      ${PU().zeilen([{ titel: "Modelle erklärt", sub: "Im Wissen nachlesen", attr: 'data-wissen="modelle"' }, { titel: "So wirkt das Modell", sub: "Speichern, Schlüsseleinheiten, Grenzen", attr: "data-mo-info" }], pf)}`;
    if (window.V85UI && window.V85UI.zeichnen) window.V85UI.zeichnen($("mo-auto"), autoGew);
    // Blatt eines Modells: Beschreibung, Bestandteile, Wechseldatum; «Dieses Modell wählen» nimmt es in die Auswahl (gespeichert wird erst mit «Übernehmen»)
    box.querySelectorAll("[data-mm]").forEach((b) => (b.onclick = () => {
      const id = b.dataset.mm, m = modelle.find((x) => x.id === id); if (!m) return;
      const ov = V59().blatt("modell-wahl", PU().modellBlatt(m, { gewaehlt: st.m === id, mitWechsel: mitWechsel(id), wechsel: st.w, zurueck: zu }));
      const k = ov.querySelector("[data-mm-wahl]");
      if (k) k.onclick = () => {
        if (mitWechsel(id)) { const f = ov.querySelector('input[name="w"]'); if (!f || !/^\d{4}-\d{2}-\d{2}$/.test(f.value)) { if (f && f.reportValidity) f.reportValidity(); return; } st.w = f.value; }
        st.m = id; V59().schliessen(); modellZeichnen();
      };
    }));
    // Blatt der Intensität einer Sportart: drei Stufen, wählt sofort in die Auswahl
    box.querySelectorAll("[data-mi]").forEach((b) => (b.onclick = () => {
      const sp = b.dataset.mi, HILFE = { locker: "Nur Grundlage (Renntempo zählt dazu).", schwelle: sp === "schwimm" ? "Bis CSS-Tempo, keine VO2max-Intervalle." : "Bis Tempo und knapp unter LT2, keine VO2max-Intervalle.", alles: "Auch VO2max-Intervalle und harte Abschnitte." };
      const ov = V59().blatt("modell-intensitaet", PU().intensitaetBlatt(SPN[sp], V.STUFEN.map((x) => ({ id: x, text: V.STUFE_TEXT[x], hilfe: HILFE[x] })), st.i[sp],
        "Im Schwimmen plant der Vorschlag ohnehin höchstens CSS.", zu));
      ov.querySelectorAll("[data-mi-w]").forEach((k) => (k.onclick = () => { st.i[sp] = k.dataset.miW; V59().schliessen(); modellZeichnen(); }));
    }));
    const info = box.querySelector("[data-mo-info]");
    if (info) info.onclick = () => V59().blatt("modell-info", `${PU().titel("So wirkt das Modell")}<p class="ek-text">${hint}</p>${PU().fuss(zu)}`);
    const zr = box.querySelector("[data-mo-zurueck]"); if (zr) zr.onclick = () => { MOST = null; modellZeichnen(); };
    const ok = box.querySelector("[data-mo-ok]");
    if (ok) ok.onclick = async () => {
      const m = st.m, w = st.w;
      if (!V.MODELLE[m] || (mitWechsel(m) && !/^\d{4}-\d{2}-\d{2}$/.test(w))) return;
      const intensitaet = {}; for (const sp of SPW) intensitaet[sp] = V.STUFEN.includes(st.i[sp]) ? st.i[sp] : "alles";
      await UI().Inbox.upsert("modell", { id: "modell", modell: m, wechsel: mitWechsel(m) ? w : wahl.wechsel, intensitaet, v: V.VERSIONS.modell, vi: V.VERSIONS.intensitaet, geaendert: new Date().toISOString() });
      MOST = null; M.zeichnen();
    };
  }

  /* ---------- Aufbau-Check (aufbau-1.2) ---------- */
  const km1 = (x) => komma((Math.round(x * 10) / 10).toFixed(1));
  const tausend = (x) => Math.round(x).toLocaleString("de-CH");
  function aufbauZeichnen() {
    const box = $("ab-inhalt"); if (!box) return;
    const V = V64(), W = V6(), h = heuteISO(), A = V.aufbau(C.D.activities, h), g = A.grenze, jetzt = A.wochen[A.wochen.length - 1];
    const WT = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"], wt = (iso) => WT[new Date(iso + "T12:00:00").getDay()];
    const fuer = A.naechster === h ? "für einen Lauf heute" : "ab morgen";
    const kern = g ? `Höchstens 10 % über deinem längsten Lauf der letzten 30 Tage (<b>${km1(g.ref.km)} km</b> am ${esc(dkurz(g.ref.date))}). Er zählt bis ${esc(dkurz(g.bis))}; ${
        A.danach && isNum(A.danach.km) ? `danach höchstens <b>${km1(A.danach.km)} km</b> (${km1(A.danach.ref.km)} km vom ${esc(dkurz(A.danach.ref.date))}), wenn bis dahin kein längerer Lauf dazukommt.`
        : "danach fehlt ohne neue Läufe der Vergleich – dann kurz und locker wieder beginnen."}`
      : "In den letzten 30 Tagen kein Lauf: kein Vergleich möglich. Nach einer Pause kurz und locker wieder beginnen und erst dann verlängern.";
    // geplante Läufe (Enduco über Garmin), heute bis +13 Tage
    const bis = V.addDays(h, 13), plan = (C.D.planned || []).filter((p) => p && p.sport === "lauf" && p.date >= h && p.date <= bis).sort((a, b) => a.date.localeCompare(b.date));
    const planZ = plan.map((p) => {
      const e = H() && H().profilVon ? H().profilVon(p) : null, k = e ? V.planKm(e.wo) : null, gr = V.laufGrenze(A.laeufe, p.date, h);
      const hat = k && k.km > 0, d = e && isNum(e.dauer) ? e.dauer : p.dur_s;
      const chip = !hat || !gr ? { text: !gr ? "kein Vergleich" : "Distanz offen", ton: "muted" }
        : k.km > gr.km ? { text: `über ${km1(gr.km)} km`, ton: "warn" } : k.vollst ? { text: "passt", ton: "good" } : { text: "bis hier passt", ton: "muted" };
      return { titel: String(p.title || "Lauf").trim(), sub: `${wt(p.date)} ${dkurz(p.date)} · ${isNum(d) ? hm(d / 60) : "Dauer offen"}${hat ? ` · ${k.vollst ? "≈" : "mind. ≈"} ${km1(k.km)} km` : ""}`, chip };
    });
    // Sprünge der letzten 12 Wochen: der Chip nennt die Klasse, die Studienzahl steht in der Zeile
    const sprZ = A.spruenge.map((r) => ({ titel: `${dkurz(r.date)} · ${km1(r.km)} km`, chip: { text: V.KLASSE_TEXT[r.klasse].replace(/ \(.*\)$/, ""), ton: r.klasse === "gross" ? "bad" : "warn" },
      sub: `+${Math.round(r.anteil * 100)} % gegenüber ${km1(r.ref.km)} km (${dkurz(r.ref.date)}) · in der Studie rund ${komma(V.HRR[r.klasse].toFixed(1))}-mal so hohe Verletzungsrate` }));
    // Verlauf: 12 Wochen je Sportart als Kurve (Schalter Laufen / Schwimmen / Rad)
    const Wk = A.wochen, n1 = (v) => komma(String(Math.round(v * 10) / 10));
    const SER = { lauf: { name: "Laufen", reihe: Wk.map((w) => ({ iso: w.woche, v: w.lauf_km })), fmt: n1, marke: (v) => `${n1(v)} km`, wort: (v) => `${km1(v)} km` },
      schwimm: { name: "Schwimmen", reihe: Wk.map((w) => ({ iso: w.woche, v: w.schwimm_m })), fmt: tausend, marke: (v) => `${tausend(v)} m`, wort: (v) => `${tausend(v)} m` },
      rad: { name: "Rad", reihe: Wk.map((w) => ({ iso: w.woche, v: w.rad_h })), fmt: n1, marke: (v) => hm(v * 60), wort: (v) => hm(v * 60) } };
    const kurve = (k) => { const x = SER[k], max = Math.max(0, ...x.reihe.map((q) => q.v)), jt = x.reihe[x.reihe.length - 1].v;
      return `${PU().aufbauKurve(x.reihe, x.fmt, `${x.name} je Woche, letzte ${x.reihe.length} Wochen: ${x.reihe.map((q) => x.wort(q.v)).join(", ")}`, x.marke)}
        <p class="pu-unter">${esc(x.wort(jt))} diese Woche · Spitze ${esc(x.wort(max))}</p>`; };
    const hint = `${esc(V.VERSIONS.aufbau)} nach Frandsen et al. 2025: jeder Lauf gegen den längsten Lauf der 30 Tage davor (Distanz; frühere Läufe am selben Tag zählen mit). Die Raten stammen aus einer Beobachtungsstudie mit über 5000 Läuferinnen und Läufern und sagen über einen einzelnen Lauf nichts Sicheres. Geplante Läufe: Distanz aus den Pace-Zielen der Schritte geschätzt (≈); offene Schritte zählen nicht. Schwimmen und Rad: keine geprüfte Grenze – der Verlauf zeigt, wie schnell du steigerst. Der Wochenvorschlag hält die Grenze selbst ein (${esc(V.VERSIONS.woche)}).`;
    const grundText = `${kern} <span class="ab-fuer">(${fuer})</span>`;
    const blatt = () => {
      const ov = V59().blatt("aufbau-grundlage", `${PU().titel("So wurde gerechnet")}
        <h3 class="abschnitt">Deine Grenze</h3><p class="ek-text pu-roh" role="status">${grundText}</p>
        <h3 class="abschnitt">Methode</h3><p class="ek-text">${hint}</p>
        ${PU().fuss(V6().icon("zurueck", 22), `<button type="button" class="btn primary gross" data-wissen="aufbau">Aufbau erklärt</button>`)}`);
      return ov;
    };
    const zeilenPf = V6().icon("zurueck", 16);
    box.innerHTML = `${PU().aufbauKz({ naechster: g ? km1(g.km) : null, laengster: g ? km1(g.ref.km) : null, woche: km1(jetzt.lauf_km), fuer: fuer === "ab morgen" ? "ab morgen" : "heute" })}
      <p class="pu-hinweis" role="status">${g ? `Zählt bis ${esc(dkurz(g.bis))}${A.danach && isNum(A.danach.km) ? `; danach höchstens <b>${km1(A.danach.km)} km</b>, wenn kein längerer Lauf dazukommt` : ""}.` : "In den letzten 30 Tagen kein Lauf: kein Vergleich möglich. Nach einer Pause kurz und locker wieder beginnen."}</p>
      <h3 class="abschnitt">Verlauf, 12 Wochen</h3>
      ${AB().seg([["lauf", "Laufen"], ["schwimm", "Schwimmen"], ["rad", "Rad"]], ABSP, { attr: "data-abs", label: "Sportart" })}
      <div class="pu-plot" data-abplot>${kurve(ABSP)}</div>
      ${plan.length ? `<h3 class="abschnitt">Geplante Läufe (Enduco, 14 Tage)</h3>${PU().laeufeListe(planZ)}` : ""}
      <h3 class="abschnitt">Sprünge der letzten 12 Wochen</h3>
      ${sprZ.length ? PU().laeufeListe(sprZ) : `<p class="pu-leer">Kein Lauf mehr als 10 % über dem längsten der 30 Tage davor.</p>`}
      ${PU().zeilen([{ titel: "So wurde gerechnet", sub: "Grenze, Studie und Schätzung der Distanz", attr: 'data-abk="grenze"' }, { titel: "Aufbau erklärt", sub: "Im Wissen nachlesen", attr: 'data-wissen="aufbau"' }], zeilenPf)}`;
    box.querySelectorAll("[data-abs]").forEach((b) => (b.onclick = () => {
      ABSP = b.dataset.abs;
      box.querySelectorAll("[data-abs]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      box.querySelector("[data-abplot]").innerHTML = kurve(ABSP);
    }));
    box.querySelectorAll("[data-abk]").forEach((b) => (b.onclick = () => blatt()));
  }
  let ABSP = "lauf";   // V9.99.39: gewählte Sportart der Verlaufskurve (bleibt beim Neuzeichnen)

  /* ---------- Wissen ---------- */
  const version = (mod, key) => { const o = window[mod]; return o && o.VERSIONS && o.VERSIONS[key] ? o.VERSIONS[key] : null; };
  function zitat(id) {
    const W = WS(), q = W.QUELLEN[id]; if (!q) return esc(id);
    const l = W.link(id);
    return l ? `<a class="ws-zit" href="${esc(l)}" target="_blank" rel="noopener" title="${esc(q.t)}">${esc(q.zit)}</a>` : `<span class="ws-zit" title="${esc(q.t)}">${esc(q.zit)}</span>`;
  }
  /** [[a]] [[b]] → (Autor Jahr; Autor Jahr) mit DOI-Links; [[#kapitel]] → Link auf das Kapitel. */
  function textHTML(t) {
    const W = WS();
    return String(t)
      .replace(/\[\[[a-z0-9-]+\]\](?:\s*\[\[[a-z0-9-]+\]\])*/g, (m) => `(${m.match(/[a-z0-9-]+/g).map(zitat).join("; ")})`)
      .replace(/\[\[#([a-z0-9-]+)\]\]/g, (_, id) => { const k = W.kapitel(id); return `<a href="#wissen" class="ws-kap" data-wissen="${esc(id)}">«${esc(k ? k.titel : id)}»</a>`; })
      .replace(/(\d) %/g, "$1&nbsp;%");   // «10 %» nicht umbrechen
  }
  function quelleVoll(id) {
    const q = WS().QUELLEN[id], l = WS().link(id);
    return `<li data-quelle="${esc(id)}"><span class="ws-qa">${esc(q.a)} (${q.j}).</span> ${esc(q.t)}. <i>${esc(q.q)}</i>.
      ${l ? `<a href="${esc(l)}" target="_blank" rel="noopener">${q.doi ? "doi:" + esc(q.doi) : "Dokument"}</a>` : `<span class="ws-ohne">${esc(q.ohneDoi || "")}</span>`}
      <span class="ws-kern">${esc(q.kern)}</span></li>`;
  }
  function regelnHTML() {
    const D = (C && C.D) || {};
    const zeilen = WS().REGELN.map(([mod, key, text, kap]) => `<li><span class="ws-rn">${esc(text)}<a href="#wissen" class="ws-kap" data-wissen="${esc(kap)}">${esc((WS().kapitel(kap) || {}).titel || kap)}</a></span><code>${esc(version(mod, key) || "–")}</code></li>`).join("");
    const werkz = Object.entries(D.versions || {}).map(([k, v]) => `<li><code>${esc(typeof v === "string" ? v : v.v || k)}</code> ${esc(typeof v === "string" ? k : v.text || k)}</li>`).join("");
    return `<ul class="ws-regeln">${zeilen}</ul>
      ${werkz ? `<h4 class="mini-h">Werkzeuge (Version in deinen Daten)</h4><ul class="ws-werkz">${werkz}</ul>` : ""}`;
  }
  M.wissenZeichnen = function (neu) {
    C = C || (UI() && UI().C);
    const box = $("ws-inhalt"); if (!box || !WS()) return;
    if (box.dataset.fertig && !neu) return;                       // Inhalt ist fest: einmal zeichnen (Suche und offene Kapitel bleiben)
    box.dataset.fertig = C ? "1" : "";                             // ohne Daten (vor dem Entsperren): später nochmals mit den Werkzeug-Versionen
    const W = WS(), K = W.KAPITEL, offen = new Set([...box.querySelectorAll("details[open]")].map((d) => d.dataset.k));
    const kap = (k, i) => `<details class="ws-k" id="ws-${esc(k.id)}" data-k="${esc(k.id)}"${offen.has(k.id) ? " open" : ""}>
        <summary><span class="ws-nr">${i + 1}</span><span class="ws-t"><b>${esc(k.titel)}</b>${k.quellen.length ? `<small>${k.quellen.length} ${k.quellen.length === 1 ? "Quelle" : "Quellen"}</small>` : ""}</span>${V6() ? V6().icon("runter", 18) : ""}</summary>
        <div class="ws-body">
          <div class="ws-kurz keep"><b>Kurz gesagt</b><div>${textHTML(k.kurz)}</div></div>
          ${k.text.map((p) => `<div class="ws-p">${textHTML(p)}</div>`).join("")}
          ${k.regeln ? regelnHTML() : ""}
          ${(k.seite || []).length ? `<p class="ws-seite"><b>In der Seite:</b> ${k.seite.map(([m, key]) => version(m, key)).filter(Boolean).map((v) => `<code>${esc(v)}</code>`).join(" ")}</p>` : ""}
          ${k.quellen.length ? `<h4 class="mini-h">Quellen</h4><ol class="ws-ql">${k.quellen.map(quelleVoll).join("")}</ol>` : ""}
        </div></details>`;
    const alle = Object.keys(W.QUELLEN).sort((a, b) => W.QUELLEN[a].a.localeCompare(W.QUELLEN[b].a, "de") || W.QUELLEN[a].j - W.QUELLEN[b].j);
    /* V9.99.59 (wissen-blatt-1.0): die Einleitung steht nicht mehr oben auf der Seite, sondern hinter einer Zeile mit › in einem Blatt (wie enduco) */
    const intro = `Nach welchen Modellen die Seite rechnet und wie sie funktionieren – in eigenen Worten, mit den Studien zum Nachlesen. Kursive Kurzzitate wie <a class="ws-zit" href="${esc(W.link("seiler2010"))}" target="_blank" rel="noopener">Seiler 2010</a> öffnen die Studie (DOI). Antippen öffnet ein Kapitel.`;
    const hatBlatt = !!(AB() && V6() && V59() && V59().blatt);
    box.innerHTML = `${hatBlatt ? AB().zeilen([{ titel: "Über dieses Wissen", sub: "Modelle, Kurzzitate und Quellen", attr: 'id="ws-ueber"' }], V6().icon("zurueck", 16)) : `<p class="ws-intro">${intro}</p>`}
      <label class="ws-such"><span class="mini-h">Suchen</span><input type="search" id="ws-suche" placeholder="z. B. Laktat, Taper, CSS, HRV" autocomplete="off" aria-label="Im Wissen suchen"></label>
      <p class="ws-treffer" id="ws-treffer" role="status" aria-live="polite"></p>
      <div class="ws-liste">${K.map(kap).join("")}
        <details class="ws-k" id="ws-quellen" data-k="quellen"${offen.has("quellen") ? " open" : ""}><summary><span class="ws-nr">∑</span><span class="ws-t"><b>Alle Quellen</b><small>${alle.length} Arbeiten, alphabetisch</small></span>${V6() ? V6().icon("runter", 18) : ""}</summary>
          <div class="ws-body"><ol class="ws-ql">${alle.map(quelleVoll).join("")}</ol>
          <p class="ws-p">Alle Texte hier sind eigene Zusammenfassungen; für Einzelheiten gilt die Originalarbeit. ${esc(W.VERSION)}.</p></div></details></div>`;
    const ub = $("ws-ueber");
    if (ub) ub.onclick = () => {
      const ov = V59().blatt("wissen-ueber", `<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">Über dieses Wissen</h2></div><div class="td-wrap ab-wrap ws-ueber-wrap"><p>${intro}</p><p class="td-hinweis">${esc(W.VERSION)}</p></div>
        <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${V6().icon("zurueck", 22)}</button></div>`);
      if (ov) ov.querySelectorAll("a").forEach((l) => { l.target = "_blank"; l.rel = "noopener"; });
    };
    const such = $("ws-suche"), tr = $("ws-treffer");
    such.oninput = () => {
      const q = such.value.trim().toLowerCase(); let n = 0;
      box.querySelectorAll("details.ws-k").forEach((d) => {
        const hit = !q || d.textContent.toLowerCase().includes(q);
        d.hidden = !hit; if (hit && q) { d.open = true; n++; }
      });
      tr.textContent = q ? (n ? `${n} ${n === 1 ? "Kapitel" : "Kapitel"} mit «${such.value.trim()}»` : `Nichts gefunden für «${such.value.trim()}».`) : "";
    };
  };
  /** Kapitel öffnen (aus jedem Teil der Seite): Ansicht «Wissen», Kapitel aufklappen und hinscrollen. */
  M.oeffneWissen = function (id) {
    if (V59() && V59()._ovArt) V59().schliessen();
    if (window.V73UI && window.V73UI.offen && window.V73UI.offen()) window.V73UI.schliessen({ still: true });   // V7.3: Einheit-Seite zu
    if (window.APP && window.APP.showTab) window.APP.showTab("wissen"); else location.hash = "#wissen";
    setTimeout(() => {
      M.wissenZeichnen();
      const d = id ? document.getElementById("ws-" + id) : null;
      if (d) { d.hidden = false; d.open = true; d.scrollIntoView(weich({ block: "start" })); const s = d.querySelector("summary"); if (s) s.focus({ preventScroll: true }); }
    }, 60);
  };
  document.addEventListener("click", (ev) => {
    const a = ev.target.closest && ev.target.closest("[data-wissen]");
    if (!a) return;
    ev.preventDefault();
    M.oeffneWissen(a.dataset.wissen);
  });
})();
