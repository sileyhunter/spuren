/* Ironman Notebook V9.79.0 zeitformat-2.0 (Silas, 6.12.2026: «enduco gibt an x h xx min, und bei der Einheit selber jeweils Block 1, zum Beispiel xx min xx sek»; vorher V9.29.0 zeitformat-1.0: überall h:mm:ss).
   Eine einzige Schreibweise für Zeitdauern, wie enduco: Gesamtdauern «1 h 18 min», «2 h», «55 min»; kurze Blöcke unter 10 min «5 min 30 sek», «30 sek».
   Regel: unter 10 min mit Sekunden («7 min 30 sek», «45 sek»), ab 10 min auf ganze Minuten gerundet («1 h 18 min», «10 min»). Rein, ohne DOM; im Browser window.ZEIT, in Node require("./zeit.js").
   - ZEIT.hms(sekunden)  → «1 h 18 min»       (ganze Sekunden rein, Anzeige nach der Regel oben)
   - ZEIT.min(minuten)   → «1 h 32 min»       (Minuten, auch mit Dezimalstellen: 7,5 min = «7 min 30 sek»)
   - ZEIT.std(stunden)   → «13 h 6 min»       (Stunden, auch dezimal: 13,1 h)
   - ZEIT.diff(sekunden) → «+5 min» / «−5 min» (Unterschied mit Vorzeichen)
   - ZEIT.block(sekunden) → «12 min 30 sek», «1 h 5 min» (genau, ohne Rundung: für Blöcke und Schritte einer Einheit)
   Nicht betroffen (bleibt wie es ist): Pace (m:ss/km und m:ss/100 m), Uhrzeiten, Datum, Zeitpunkte innerhalb einer Aufzeichnung (Position 1:15:02), Zeiten im Becken (Bahn- und
   Streckenzeiten wie 400 m 8:00), Achsenbeschriftung ganzer Stunden in Diagrammen. Fehlende oder ungültige Werte: «–». */
(function (root, factory) {
  const Z = factory();
  if (typeof module === "object" && module.exports) module.exports = Z;
  if (root) root.ZEIT = Z;
})(typeof window !== "undefined" ? window : (typeof self !== "undefined" ? self : null), function () {
  "use strict";
  const Z = { VERSION: "zeitformat-2.0" };
  const isNum = (x) => typeof x === "number" && isFinite(x);
  /** Sekunden → «1 h 18 min» / «55 min» / «7 min 30 sek» / «45 sek». Unter 10 min mit Sekunden, ab 10 min auf ganze Minuten (59 min 40 s → «1 h»).
   *  Negativ: Vorzeichen «−» (nur bei Unterschieden sinnvoll, siehe diff). */
  Z.hms = function (s) {
    if (!isNum(s)) return "–";
    const r = Math.round(Math.abs(s)), vz = s < 0 && r ? "−" : "";
    if (r < 600) {
      const m = Math.floor(r / 60), x = r % 60;
      return vz + (m && x ? m + " min " + x + " sek" : m ? m + " min" : x ? x + " sek" : "0 min");
    }
    const mm = Math.round(r / 60), h = Math.floor(mm / 60), mi = mm % 60;
    return vz + (h ? (mi ? h + " h " + mi + " min" : h + " h") : mi + " min");
  };
  /** Sekunden → genau, ohne Rundung: «45 sek», «2 min», «7 min 17 sek», «1 h 5 min». Für Blöcke und Schritte einer Einheit (Garmin-Workouts, Enduco-Bibliothek). */
  Z.block = function (s) {
    if (!isNum(s)) return "–";
    const r = Math.round(Math.abs(s)), vz = s < 0 && r ? "−" : "";
    const h = Math.floor(r / 3600), m = Math.floor((r % 3600) / 60), x = r % 60;
    const t = [h ? h + " h" : "", m ? m + " min" : "", x ? x + " sek" : ""].filter(Boolean);
    return vz + (t.length ? t.join(" ") : "0 min");
  };
  Z.min = (m) => (isNum(m) ? Z.hms(m * 60) : "–");
  Z.std = (h) => (isNum(h) ? Z.hms(h * 3600) : "–");
  Z.diff = function (s) {
    if (!isNum(s)) return "–";
    const r = Math.round(Math.abs(s));
    return (r === 0 ? "±" : s < 0 ? "−" : "+") + Z.hms(r);
  };
  /** V9.99.56 zahlen-vorzeichen-1.0 (Zahlen-Audit): Vorzeichen eines Unterschieds, nach dem Runden auf `dez` Stellen gewählt – «+», «−» oder «±» bei 0, nie «−0».
   *  Vorher stand das Vorzeichen vom ungerundeten Wert und die Zahl gerundet: «Vorjahr bis heute 532 h (−0 %)». Zahl dazu: Math.abs(x) in derselben Stellenzahl. */
  Z.vz = function (x, dez) {
    if (!isNum(x)) return "";
    const f = Math.pow(10, dez || 0);
    return Math.round(Math.abs(x) * f) === 0 ? "±" : x < 0 ? "−" : "+";
  };
  return Z;
});
