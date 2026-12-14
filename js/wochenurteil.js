/* V9.56.0 wochenurteil-1.0 / tagesform-beleg-1.0: das Urteil über die letzte Woche («zu hart / passt / Luft nach oben») und der Beleg, dass die Tagesform deinen Puls erklärt.
   Reine Rechnung ohne DOM und ohne Zugriff auf Daten (alles kommt als Parameter); die Seite ändert nie selbst etwas: das Urteil nennt einen Vorschlag, übernehmen tust du.
   Eigene Festlegungen (Annahmen aus der Trainingspraxis, nicht aus deinen Wochen belegt – dafür gibt es zu wenige Wochen mit gleichmässigen Blöcken; Wissen Kapitel «coach»):
   - Fenster: die letzten 7 Tage bis heute. Je Tag die Tagesform (TF.wert: frisch / mittel / müde). Mindestens 4 Tage mit Morgenwerten, sonst «noch unklar».
     Krankheitszeichen in den letzten 3 Tagen: kein Urteil («krank»: erst gesund werden, das entscheidet die Ampel).
   - Last: Summe der Last der 7 Tage gegen den Schnitt der 4 Wochen davor (mindestens 3 davon mit Last); das Verhältnis L.
   - **zu hart**, wenn eines gilt: (A) mindestens 3 müde Morgen; (B) mindestens 2 müde Morgen und L ≥ 1,3; (C) mindestens 1 müder Morgen und L ≥ 1,5;
     (D) mindestens 2 müde Morgen, kein frischer Morgen, und auch die Woche davor ohne frischen Morgen (zwei Wochen ohne frischen Morgen: die Erholung kommt nicht nach).
   - **Luft nach oben**: kein müder Morgen, mindestens 60 % der Morgen frisch und L ≤ 1,1 (oder keine Vergleichslast); L ≤ 1,1 heisst: Last im Rahmen deines Schnitts. Sonst **passt**.
   - Vorschlag: zu hart → etwa 15 % weniger Umfang und eine harte Einheit weniger (die Intervalle bleiben im Plan); Luft nach oben → etwa 10 % mehr Umfang, vorzugsweise locker;
     passt → weiter wie geplant. Die Prozente beziehen sich auf die Bewegungszeit der letzten 7 Tage.
   - Beleg (tagesform-beleg-1.0): Puls bei gleicher Leistung in gleichmässigen 10-min-Blöcken (FK.ampelPruefung) je Tagesform jenes Morgens; der Unterschied müde minus frisch
     gilt als belegt, wenn er mindestens 2 bpm beträgt und mehr als das Doppelte seines Fehlers (je Gruppe mindestens 5 Blöcke). Beobachtung, kein Beweis. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.WU = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const WU = { VERSIONS: { urteil: "wochenurteil-1.0", beleg: "tagesform-beleg-1.0" } };
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  const sd = (a) => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) * (x - m), 0) / Math.max(1, a.length - 1)); };
  WU.GRENZE = { tageMin: 4, muedeHart: 3, lastHoch: 1.3, lastSehrHoch: 1.5, frischAnteil: 0.6, lastNormal: 1.1, weniger: 0.15, mehr: 0.1, chronWochen: 4, chronMin: 3, belegMin: 5, belegBpm: 2 };
  WU.WORT = { zu_hart: "zu hart", passt: "passt", luft: "Luft nach oben", unklar: "noch unklar", krank: "krank" };
  const hm = (min) => { const Z = typeof module === "object" && module.exports ? require("./zeit.js") : self.ZEIT; return Z.hms(Math.max(0, Math.round(min / 5) * 5) * 60); };   // V9.99.99 zeitformat-3.0: «5h 40m», auf 5 min gerundet
  const zahl = (x, n) => (Math.round(x * 10 ** (n || 0)) / 10 ** (n || 0)).toLocaleString("de-CH").replace(/\./g, ",").replace(/^-/, "−");   // V9.99.50 zahlenformat-1.0

  /** c = { heute, tage: [{ date, stufe }] (älteste zuerst, bis 14 Tage bis heute), last: { akut, chronisch, wochen (davon mit Last), min7 } }. → Urteil (siehe Kopf). */
  WU.urteil = function (c) {
    const G = WU.GRENZE, out = { v: WU.VERSIONS.urteil, datum: c && c.heute || null, urteil: "unklar", wort: WU.WORT.unklar, tage: null, vorwoche: null, last: null, gruende: [], vorschlag: null, vertrauen: "gering",
      hinweis: "Einschätzung nach Trainingspraxis (müde Morgen und Last gegen deinen Schnitt), kein Beweis. Der Plan ändert sich nur, wenn du etwas übernimmst." };
    if (!c || !Array.isArray(c.tage)) { out.gruende.push("Keine Tagesform berechenbar."); return out; }
    const T = c.tage.slice(-14), w = T.slice(-7), vor = T.slice(0, Math.max(0, T.length - 7));
    const zaehl = (L) => { const r = { muede: 0, mittel: 0, frisch: 0, krank: 0, unklar: 0 }; for (const t of L) if (r[t.stufe] != null) r[t.stufe]++; r.bekannt = r.muede + r.mittel + r.frisch; return r; };
    const z = zaehl(w), zv = zaehl(vor);
    out.tage = z; out.vorwoche = zv;
    const lk = c.last || {}, L = isNum(lk.akut) && isNum(lk.chronisch) && lk.chronisch > 0 && (lk.wochen || 0) >= G.chronMin ? lk.akut / lk.chronisch : null;
    out.last = { akut: isNum(lk.akut) ? Math.round(lk.akut) : null, chronisch: isNum(lk.chronisch) ? Math.round(lk.chronisch) : null, verhaeltnis: L != null ? Math.round(L * 100) / 100 : null, min7: isNum(lk.min7) ? Math.round(lk.min7) : null };
    if (w.slice(-3).some((t) => t.stufe === "krank")) { out.urteil = "krank"; out.wort = WU.WORT.krank; out.gruende.push("Krankheitszeichen in den letzten 3 Tagen: erst gesund werden – ein Urteil über die Woche wartet."); return out; }
    if (z.bekannt < G.tageMin) { out.gruende.push(`Nur ${z.bekannt} von ${w.length || 7} Tagen mit Morgenwerten (mindestens ${G.tageMin} nötig).`); return out; }
    out.vertrauen = z.bekannt >= 6 && L != null ? "hoch" : z.bekannt >= 5 ? "mittel" : "gering";
    const gr = [`${z.muede} von ${z.bekannt} Morgen müde, ${z.mittel} mittel, ${z.frisch} frisch.`];
    if (L != null) gr.push(`Last der 7 Tage ${out.last.akut} gegen Ø ${out.last.chronisch} je Woche davor (${Math.round(L * 100)} %).`);
    const D = z.muede >= 2 && z.frisch === 0 && zv.bekannt >= G.tageMin && zv.frisch === 0;
    let u = "passt", warum = null, grundD = false;
    if (z.muede >= G.muedeHart) { u = "zu_hart"; warum = `${z.muede} müde Morgen in 7 Tagen.`; }
    else if (z.muede >= 2 && L != null && L >= G.lastHoch) { u = "zu_hart"; warum = `${z.muede} müde Morgen bei einer Last von ${Math.round(L * 100)} % deines Schnitts.`; }
    else if (z.muede >= 1 && L != null && L >= G.lastSehrHoch) { u = "zu_hart"; warum = `müder Morgen bei einer Last von ${Math.round(L * 100)} % deines Schnitts.`; }
    else if (D) { u = "zu_hart"; grundD = true; warum = "zwei Wochen ohne einen frischen Morgen: die Erholung kommt nicht nach."; }
    else if (z.muede === 0 && z.frisch / z.bekannt >= G.frischAnteil && (L == null || L <= G.lastNormal)) { u = "luft"; warum = `${z.frisch} von ${z.bekannt} Morgen frisch, keiner müde${L != null ? `, Last im Rahmen deines Schnitts` : ""}.`; }
    out.urteil = u; out.wort = WU.WORT[u]; if (warum && u !== "passt") gr.unshift(warum[0].toUpperCase() + warum.slice(1));
    if (D && u === "zu_hart" && !grundD) gr.push("Auch die Woche davor ohne frischen Morgen.");
    out.gruende = gr;
    const m7 = out.last.min7;
    if (u === "zu_hart") out.vorschlag = { art: "weniger", prozent: Math.round(G.weniger * 100), min: m7 != null ? Math.round(m7 * G.weniger) : null,
      text: `Nächste Woche etwa ${Math.round(G.weniger * 100)} % weniger Umfang${m7 ? ` (≈ ${hm(m7 * (1 - G.weniger))} statt ${hm(m7)} der letzten 7 Tage)` : ""} und eine harte Einheit weniger; die lockeren Einheiten im oberen Z1. Die Intervalle bleiben im Plan – nur eine weniger.` };
    else if (u === "luft") out.vorschlag = { art: "mehr", prozent: Math.round(G.mehr * 100), min: m7 != null ? Math.round(m7 * G.mehr) : null,
      text: `Platz nach oben: nächste Woche etwa ${Math.round(G.mehr * 100)} % mehr Umfang${m7 ? ` (≈ +${hm(m7 * G.mehr)})` : ""}, vorzugsweise locker – die Intervalle laufen schon nach Plan.` };
    else out.vorschlag = { art: "gleich", prozent: 0, min: 0, text: `Weiter wie geplant.${z.muede ? " An müden Morgen schlägt der Coach die lockere Einheit im oberen Z1 vor." : ""}` };
    return out;
  };

  /** Das Urteil aus den Daten: FKm = Formkurve-Modul, TFm = Tagesform-Modul. */
  WU.baue = function (FKm, TFm, days, acts, befinden, heute) {
    const tage = [];
    for (let i = 13; i >= 0; i--) {
      const d = FKm.addDays(heute, -i); let stufe = "unklar";
      try { stufe = TFm.wert(FKm.readiness(days, acts, befinden, d)).stufe; } catch (e) { stufe = "unklar"; }
      tage.push({ date: d, stufe });
    }
    const dl = FKm.dailyLoad(acts), woche = (k) => { let s = 0; for (let i = 0; i < 7; i++) s += dl.get(FKm.addDays(heute, -7 * k - i)) || 0; return s; };
    const vor = []; for (let k = 1; k <= WU.GRENZE.chronWochen; k++) vor.push(woche(k));
    let min7 = 0; const von = FKm.addDays(heute, -6);
    for (const a of acts || []) if (a && a.date >= von && a.date <= heute && (!FKm.zaehlt || FKm.zaehlt(a))) min7 += ((a.mv || a.dur || 0) / 60);
    return WU.urteil({ heute, tage, last: { akut: woche(0), chronisch: mean(vor), wochen: vor.filter((x) => x > 0).length, min7 } });
  };

  /** Beleg: zeilen = FK.ampelPruefung(...).zeilen (je Block: d = Puls Δ, r = Bereitschaft jenes Morgens). */
  WU.beleg = function (TFm, zeilen) {
    const G = WU.GRENZE, out = { v: WU.VERSIONS.beleg, n: 0, von: null, bis: null, gruppen: [], unterschied: null, aussage: "zu_wenig", text: "" };
    const Z = (zeilen || []).map((z) => { let s = "unklar"; try { s = TFm.wert(z.r).stufe; } catch (e) { s = "unklar"; } return { date: z.date, d: z.d, s }; }).filter((z) => isNum(z.d));
    out.n = Z.length; if (Z.length) { out.von = Z.reduce((m, z) => (z.date < m ? z.date : m), Z[0].date); out.bis = Z.reduce((m, z) => (z.date > m ? z.date : m), Z[0].date); }
    for (const k of ["frisch", "mittel", "muede"]) {
      const v = Z.filter((z) => z.s === k).map((z) => z.d);
      out.gruppen.push({ k, n: v.length, mittel: v.length >= G.belegMin ? Math.round(mean(v) * 10) / 10 : null, se: v.length >= G.belegMin ? Math.round(sd(v) / Math.sqrt(v.length) * 10) / 10 : null });
    }
    const f = out.gruppen[0], m = out.gruppen[2];
    if (f.mittel == null || m.mittel == null) { out.text = `Noch zu wenige Blöcke an müden oder frischen Morgen (je Gruppe mindestens ${G.belegMin}).`; return out; }
    const diff = Math.round((m.mittel - f.mittel) * 10) / 10, se = Math.round(Math.sqrt(f.se * f.se + m.se * m.se) * 10) / 10;
    out.unterschied = { bpm: diff, se };
    if (diff >= G.belegBpm && diff > 2 * se) { out.aussage = "belegt"; out.text = `An müden Morgen lag dein Puls bei gleicher Leistung im Mittel ${zahl(diff, 1)} bpm höher als an frischen (± ${zahl(se, 1)}): die Tagesform zeigt in deinen Daten, wie viel dich die gleiche Einheit kostet.`; }
    else { out.aussage = "offen"; out.text = `Zwischen müden und frischen Morgen ist in deinen Daten kein klarer Unterschied im Puls (${zahl(diff, 1)} ± ${zahl(se, 1)} bpm); die Tagesform bleibt eine Einschätzung.`; }
    return out;
  };
  return WU;
});
