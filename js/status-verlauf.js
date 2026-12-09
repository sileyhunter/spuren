/* V9.99.7 status-verlauf-1.0 (Silas 9.12.2026: «du kannst weiterbauen»; Vorlage: das Blatt «Training Status» von enduco, hier in eigenen Worten und mit deinen Stufen):
   Verlauf des Trainingsstatus über 1 Monat, 3 Monate, 6 Monate oder 1 Jahr, je Sportart oder für alle, mit «Tage je Zustand». Reine Rechnung ohne DOM; nichts davon
   ändert den Plan oder die Daten.

   Trainingsstatus = Ermüdung ÷ Fitness (V78.status, trainingsstatus-1.0) – dieselbe Zahl wie im Kalender und im Tagesblatt. Fitness und Ermüdung wie pmc-2.2
   (FK.pmc, 42 bzw. 7 Tage, Krafttraining zählt als Last, auf ganze Zahlen gerundet wie in der Anzeige), hier mit der Last der gewählten Sportart allein oder aller Einheiten. Stufen = V78.STUFEN
   (unter 0,8 wenig Last, bis 1,3 üblich, bis 1,5 hoch, darüber sehr hoch): eigene Orientierung, kein medizinisches Mass.
   Stand zu Tagesbeginn: die Reihe endet gestern, die Einheiten von heute zählen ab morgen früh (wie die Ampel). Tage, an denen die Fitness unter 1 liegt (Anfang
   der Daten, oder in dieser Sportart noch zu wenig Last), haben keinen Wert und zählen nicht mit; die Achse läuft trotzdem über den ganzen Zeitraum. */
(function () {
  "use strict";
  const node = typeof module === "object" && module.exports;
  const FK = node ? require("./formkurve.js") : window.FK;
  const V78 = node ? require("./v78.js") : window.V78;
  const SV = {
    VERSION: "status-verlauf-1.0",
    ZEITRAEUME: [["1M", 30, "1 Monat"], ["3M", 91, "3 Monate"], ["6M", 182, "6 Monate"], ["1J", 365, "1 Jahr"]],
    SPORTEN: ["rad", "lauf", "schwimm"],
    OBEN: 2,                       // Höhe der Skala: Status 0 bis 2 (darüber wird an der oberen Kante gezeichnet)
  };
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const komma = (x, n) => (isNum(x) ? x.toFixed(n == null ? 0 : n).replace(".", ",") : "–");

  /** Tageslast (TSS-Summe) je Datum, für eine Sportart oder – ohne Angabe – für alle Einheiten. */
  SV.lasten = (acts, sport) => FK.dailyLoad((acts || []).filter((a) => a && a.date && (!sport || a.sport === sport)));

  /** Die letzten `tage` Tage bis gestern (heuteISO − 1), älteste zuerst: je Tag { date, fitness, ermuedung, wert, stufe }.
   *  wert = Ermüdung ÷ Fitness oder null (Fitness unter 1 oder vor den ersten Einheiten); stufe = «wenig» | «ueblich» | «hoch» | «sehr» | null. Ohne Einheiten: []. */
  SV.reihe = function (acts, heuteISO, tage, sport) {
    const alle = (acts || []).filter((a) => a && a.date);
    if (!alle.length || !heuteISO || !(tage >= 1)) return [];
    const gestern = FK.addDays(heuteISO, -1), erste = alle.reduce((m, a) => (a.date < m ? a.date : m), alle[0].date);
    const von = FK.addDays(gestern, -(Math.floor(tage) - 1));
    const P = erste <= gestern ? FK.pmc(SV.lasten(alle, sport), erste, gestern) : [], nach = new Map(P.map((p) => [p.date, p]));
    const out = [];
    for (let d = von; d <= gestern; d = FK.addDays(d, 1)) {
      const A = FK.pmcAnzeige(nach.get(d)), w = A ? V78.status(A.fitness, A.ermuedung) : null, st = V78.stufe(w);   // mit den gerundeten Werten der Anzeige – dieselbe Zahl wie im Kalender und im Tagesblatt
      out.push({ date: d, fitness: A ? A.fitness : null, ermuedung: A ? A.ermuedung : null, wert: w, stufe: st ? st.k : null });
    }
    return out;
  };

  /** Jüngster Tag mit Wert: { date, wert, stufe, text } oder null. */
  SV.stand = function (reihe) {
    for (let i = (reihe || []).length - 1; i >= 0; i--) if (isNum(reihe[i].wert)) return { date: reihe[i].date, wert: reihe[i].wert, stufe: reihe[i].stufe, text: SV.stufeText(reihe[i].stufe) };
    return null;
  };

  SV.stufeText = (k) => { const x = V78.STUFEN.find((s) => s[1] === k); return x ? x[2] : ""; };
  /** Grenzen der Stufen als Text für die Liste: «unter 0,8», «0,8 bis 1,3», «1,3 bis 1,5», «über 1,5». */
  SV.grenzen = function () {
    const S = V78.STUFEN, out = [];
    for (let i = 0; i < S.length; i++) {
      const bis = S[i][0], von = i ? S[i - 1][0] : null;
      out.push({ k: S[i][1], text: S[i][2], von, bis: isFinite(bis) ? bis : null, grenze: von == null ? `unter ${komma(bis, 1)}` : isFinite(bis) ? `${komma(von, 1)} bis ${komma(bis, 1)}` : `über ${komma(von, 1)}` });
    }
    return out;
  };

  /** Tage je Zustand: für jede Stufe { k, text, grenze, tage, pct } – pct in ganzen Prozent, Summe genau 100 (Rest an die grössten Brüche); ohne Werte alle 0. */
  SV.tageJeStufe = function (reihe) {
    const G = SV.grenzen(), n = (reihe || []).filter((r) => r.stufe).length;
    const out = G.map((g) => ({ k: g.k, text: g.text, grenze: g.grenze, tage: (reihe || []).filter((r) => r.stufe === g.k).length, pct: 0 }));
    if (!n) return out;
    const roh = out.map((o) => (o.tage / n) * 100), boden = roh.map(Math.floor);
    let rest = 100 - boden.reduce((s, x) => s + x, 0);
    roh.map((x, i) => [x - boden[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).forEach(([, i]) => { if (rest > 0) { boden[i]++; rest--; } });
    out.forEach((o, i) => (o.pct = boden[i]));
    return out;
  };

  /** Höhe eines Werts auf der Skala als Anteil 0 (unten) bis 1 (oben). */
  SV.hoehe = (w) => (isNum(w) ? Math.max(0, Math.min(1, w / SV.OBEN)) : null);
  /** Lage des Tages i von n auf der Waagrechten, 0 bis 1. */
  SV.breite = (i, n) => (n > 1 ? i / (n - 1) : 0.5);

  /** Linienstücke für eine SVG-Fläche der Grösse B × H: je ein Stück pro zusammenhängender Strecke gleicher Stufe (Farbe = Stufe des späteren Punkts). → [{ k, d }] */
  SV.pfade = function (reihe, B, H) {
    const n = (reihe || []).length, out = [];
    const xy = (i) => `${(SV.breite(i, n) * B).toFixed(2)},${((1 - SV.hoehe(reihe[i].wert)) * H).toFixed(2)}`;
    let akt = null;
    for (let i = 1; i < n; i++) {
      const a = reihe[i - 1], b = reihe[i];
      if (!isNum(a.wert) || !isNum(b.wert)) { akt = null; continue; }
      if (akt && akt.k === b.stufe) akt.d += ` L${xy(i)}`;
      else { akt = { k: b.stufe, d: `M${xy(i - 1)} L${xy(i)}` }; out.push(akt); }
    }
    return out;
  };

  /** Beschriftungen der Zeitachse: `anzahl` gleichmässig verteilte Tage → [{ i, date }] (erster und letzter immer dabei). */
  SV.achse = function (reihe, anzahl) {
    const n = (reihe || []).length;
    if (!n) return [];
    const k = Math.max(2, Math.min(anzahl || 4, n)), out = [];
    for (let j = 0; j < k; j++) { const i = Math.round((j * (n - 1)) / (k - 1)); if (!out.length || out[out.length - 1].i !== i) out.push({ i, date: reihe[i].date }); }
    return out;
  };

  /** Welcher Tag liegt an der Stelle x (0 bis 1) der Waagrechten am nächsten? → Index oder null. */
  SV.naechster = function (reihe, x) {
    const n = (reihe || []).length;
    return n && isNum(x) ? Math.max(0, Math.min(n - 1, Math.round(Math.max(0, Math.min(1, x)) * (n - 1)))) : null;
  };

  /** Nächster Tag mit Wert von i aus in Richtung dir (+1/−1); ohne ein weiterer: null. */
  SV.naechsterMitWert = function (reihe, i, dir) {
    for (let j = i + dir; j >= 0 && j < (reihe || []).length; j += dir) if (isNum(reihe[j].wert)) return j;
    return null;
  };

  if (node) module.exports = SV;
  if (typeof window !== "undefined") window.SV = SV;
})();
