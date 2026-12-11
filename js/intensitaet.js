/* V9.99.31 intensitaet-blatt-1.0 – Rechenlogik zum Blatt «Intensitätsverteilung» (js/intensitaet-ui.js). Reine Funktionen, ohne Browser testbar.
   Zahlen wie die Karte in der Analyse: dieselben Zonen (FK.zoneSummary, Grenzen je Datum der Einheit), dieselbe Wahl «Profil, sonst Garmin» je Sportart und Fenster,
   dieselbe Rundung (V7.prozent). Das Fenster sind die letzten n × 7 Tage bis heute (4 Wochen = 28 Tage wie die Karte), unterteilt in n Abschnitte zu je 7 Tagen
   (der letzte endet heute). Die Summe der Abschnitte ist darum genau die Gesamtsumme. Nichts davon ändert Plan oder Daten. */
(function () {
  "use strict";
  const node = typeof module !== "undefined" && module.exports;
  const IN = { VERSION: "intensitaet-blatt-1.0" };
  const isNum = (x) => typeof x === "number" && isFinite(x);
  /** Zeiträume: [Schlüssel, Wochen, Text]. */
  IN.ZEITRAEUME = [["4 W", 4, "letzte 4 Wochen"], ["12 W", 12, "letzte 12 Wochen"], ["26 W", 26, "letzte 26 Wochen"], ["1 J", 52, "letzte 52 Wochen"]];
  IN.zeitraum = (k) => IN.ZEITRAEUME.find((z) => z[0] === k) || IN.ZEITRAEUME[0];
  /** Sportarten, die zählen: ohne Auswahl Rad und Laufen (wie die Karte), sonst genau die gewählte. */
  IN.sporten = (sport) => (sport ? [sport] : ["rad", "lauf"]);
  IN.addTage = (iso, n) => new Date(Date.parse(iso + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);

  /** Fenster der letzten n Wochen bis «bis» (inklusive): { von, bis, abschnitte: [{ von, bis }] }, älteste zuerst, je 7 Tage. */
  IN.fenster = function (bisISO, n) {
    const abschnitte = [];
    for (let i = 0; i < n; i++) abschnitte.push({ von: IN.addTage(bisISO, -7 * (n - i) + 1), bis: IN.addTage(bisISO, -7 * (n - 1 - i)) });
    return { von: abschnitte[0].von, bis: bisISO, abschnitte };
  };

  /** Summen für Sportart (oder Rad und Laufen), n Wochen bis «bis».
   *  Ergebnis: { von, bis, z: [locker, mittel, hart] in Sekunden, s, n (Einheiten), ohne (Einheiten ohne Pulsdaten), basis: "profil" | "garmin" | null, pct | null,
   *  garminNur: Sekunden Pulszeit nur mit Garmin-Zonen, abschnitte: [{ von, bis, z, s }], je: [{ sport, S, basis }] }. */
  IN.berechne = function (FK, acts, zonen, sport, bisISO, n) {
    const F = IN.fenster(bisISO, n), out = { von: F.von, bis: F.bis, z: [0, 0, 0], s: 0, n: 0, ohne: 0, basis: null, pct: null, garminNur: 0,
      abschnitte: F.abschnitte.map((a) => ({ von: a.von, bis: a.bis, z: [0, 0, 0], s: 0 })), je: [] };
    let profil = false, garmin = false;
    for (const sp of IN.sporten(sport)) {
      const S = FK.zoneSummary(acts, zonen, sp, F.von, F.bis), basis = S.profil.s > 0 ? "profil" : S.garmin.s > 0 ? "garmin" : null;
      out.je.push({ sport: sp, S, basis });
      out.ohne += S.ohne;
      if (S.profil.s > 0 && S.garmin.s > 0) out.garminNur += S.garmin.s;      // diese Einheiten haben nur Garmin-Zonen und zählen nicht mit
      if (!basis) continue;
      const B = S[basis];
      B.z.forEach((v, i) => (out.z[i] += v)); out.s += B.s; out.n += B.n;
      if (basis === "profil") profil = true; else garmin = true;
      out.abschnitte.forEach((a) => { const T = FK.zoneSummary(acts, zonen, sp, a.von, a.bis)[basis]; T.z.forEach((v, i) => (a.z[i] += v)); a.s += T.s; });
    }
    out.basis = profil ? "profil" : garmin ? "garmin" : null;
    const t = out.z.reduce((s, v) => s + v, 0);
    out.pct = t > 0 ? out.z.map((v) => Math.round((100 * v) / t)) : null;
    return out;
  };

  /** Anteile eines einzelnen Abschnitts (gleiche Rundung); null ohne Pulszeit. */
  IN.prozent = (z) => { const t = (z || []).reduce((s, v) => s + (v || 0), 0); return t > 0 ? z.map((v) => Math.round((100 * (v || 0)) / t)) : null; };

  /** Höchste Säule in Stunden für die Skala. */
  IN.maxStunden = (abschnitte) => Math.max(0, ...(abschnitte || []).map((a) => a.s / 3600));

  /** Summe für die Einordnung (FK.zoneVerdict) aus den Summen je Sportart: eine Sportart = deren Summe, mehrere = addiert (Wochenzahl: das Maximum). */
  IN.verdictSumme = function (je, sport) {
    if (je.length === 1) return je[0].S;
    const leer = () => ({ z: [0, 0, 0], s: 0, n: 0, wochen: 0, grenzen: [] });
    const out = { v: je[0] ? je[0].S.v : null, sport: sport || "", von: je[0] ? je[0].S.von : null, bis: je[0] ? je[0].S.bis : null, profil: leer(), garmin: leer(), ohne: 0 };
    for (const e of je) {
      out.ohne += e.S.ohne;
      for (const k of ["profil", "garmin"]) {
        const B = e.S[k], T = out[k];
        B.z.forEach((v, i) => (T.z[i] += v)); T.s += B.s; T.n += B.n; T.wochen = Math.max(T.wochen, B.wochen || 0); T.grenzen = T.grenzen.concat(B.grenzen || []);
      }
    }
    return out;
  };

  if (node) module.exports = IN;
  if (typeof window !== "undefined") window.IN = IN;
})();
