/* Ironman Notebook V9.99.99 zeitformat-3.0 (Silas, 14.12.2026: «je Bildschirm wie enduco»; vorher V9.79.0 zeitformat-2.0 «1 h 18 min», davor V9.29.0 h:mm:ss).
   enduco schreibt Dauern fast überall kurz: «2h 45m», «54m», «1h 47m», «5m 17s», «14h». Nur zwei Bildschirme weichen ab: die Kennzahlen der Trainingsdaten («04:29 h», «01:21 h», «377:11 h»)
   und «Zeit in Zonen» («1:08 h», «13:45 h»). Darum gibt es eine Standard-Schreibweise und zwei benannte Varianten; jeder Bildschirm wählt seine ausdrücklich, eigene Formate bleiben verboten (tests/test_v9290.cjs).
   Rein, ohne DOM; im Browser window.ZEIT, in Node require("./zeit.js").
   Standard (Gesamtdauern und Unterschiede; Regel wie bisher: unter 10 min mit Sekunden, ab 10 min auf ganze Minuten):
   - ZEIT.hms(sekunden)   → «1h 18m», «2h», «55m», «7m 30s», «45s»   (ganze Sekunden rein)
   - ZEIT.min(minuten)    → «1h 32m»                                (Minuten, auch mit Dezimalstellen: 7,5 min = «7m 30s»)
   - ZEIT.std(stunden)    → «13h 6m»                                (Stunden, auch dezimal: 13,1 h)
   - ZEIT.diff(sekunden)  → «+5m» / «−5m» / «±0m»                  (Unterschied mit Vorzeichen)
   - ZEIT.block(sekunden) → «12m 30s», «1h 5m», «0s»               (genau, ohne Rundung: Blöcke, Schritte und Zonenzeiten einer Einheit)
   Varianten (nur für den genannten Bildschirm):
   - ZEIT.hhmm(sekunden)  → «01:40 h», «377:11 h»                   (Trainingsdaten: Kennzahl Zeit, Ø und Veränderung; Stunden mindestens zweistellig, auf ganze Minuten gerundet)
   - ZEIT.hmm(sekunden)   → «1:08 h», «13:45 h»                     (Zeit in Zonen; Stunden ohne führende Null, auf ganze Minuten gerundet)
   Nicht betroffen (bleibt wie es ist): Pace (m:ss/km und m:ss/100 m), Uhrzeiten, Datum, Zeitpunkte innerhalb einer Aufzeichnung (Position 1:15:02), Zeiten im Becken (Bahn- und
   Streckenzeiten wie 400 m 8:00), Achsenbeschriftung ganzer Stunden in Diagrammen, Texte an die Uhr (Python). Fehlende oder ungültige Werte: «–». */
(function (root, factory) {
  const Z = factory();
  if (typeof module === "object" && module.exports) module.exports = Z;
  if (root) root.ZEIT = Z;
})(typeof window !== "undefined" ? window : (typeof self !== "undefined" ? self : null), function () {
  "use strict";
  const Z = { VERSION: "zeitformat-3.0" };
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const p2 = (n) => (n < 10 ? "0" : "") + n;
  /** Sekunden → «1h 18m» / «55m» / «7m 30s» / «45s». Unter 10 min mit Sekunden, ab 10 min auf ganze Minuten (59 min 40 s → «1h»).
   *  Negativ: Vorzeichen «−» (nur bei Unterschieden sinnvoll, siehe diff). */
  Z.hms = function (s) {
    if (!isNum(s)) return "–";
    const r = Math.round(Math.abs(s)), vz = s < 0 && r ? "−" : "";
    if (r < 600) {
      const m = Math.floor(r / 60), x = r % 60;
      return vz + (m && x ? m + "m " + x + "s" : m ? m + "m" : x ? x + "s" : "0m");
    }
    const mm = Math.round(r / 60), h = Math.floor(mm / 60), mi = mm % 60;
    return vz + (h ? (mi ? h + "h " + mi + "m" : h + "h") : mi + "m");
  };
  /** Sekunden → genau, ohne Rundung: «45s», «2m», «7m 17s», «1h 5m», «0s». Für Blöcke, Schritte und Zonenzeiten einer Einheit (Garmin-Workouts, Enduco-Bibliothek). */
  Z.block = function (s) {
    if (!isNum(s)) return "–";
    const r = Math.round(Math.abs(s)), vz = s < 0 && r ? "−" : "";
    const h = Math.floor(r / 3600), m = Math.floor((r % 3600) / 60), x = r % 60;
    const t = [h ? h + "h" : "", m ? m + "m" : "", x ? x + "s" : ""].filter(Boolean);
    return vz + (t.length ? t.join(" ") : "0s");
  };
  Z.min = (m) => (isNum(m) ? Z.hms(m * 60) : "–");
  Z.std = (h) => (isNum(h) ? Z.hms(h * 3600) : "–");
  Z.diff = function (s) {
    if (!isNum(s)) return "–";
    const r = Math.round(Math.abs(s));
    return (r === 0 ? "±" : s < 0 ? "−" : "+") + Z.hms(r);
  };
  /** Trainingsdaten (enduco 085/088): Stunden und Minuten als «01:40 h», «377:11 h»; Stunden mindestens zweistellig, auf ganze Minuten gerundet. */
  Z.hhmm = function (s) {
    if (!isNum(s)) return "–";
    const mm = Math.round(Math.abs(s) / 60);
    return (s < 0 && mm ? "−" : "") + p2(Math.floor(mm / 60)) + ":" + p2(mm % 60) + " h";
  };
  /** Zeit in Zonen (enduco Analyse): «1:08 h», «13:45 h»; Stunden ohne führende Null, auf ganze Minuten gerundet. */
  Z.hmm = function (s) {
    if (!isNum(s)) return "–";
    const mm = Math.round(Math.abs(s) / 60);
    return (s < 0 && mm ? "−" : "") + Math.floor(mm / 60) + ":" + p2(mm % 60) + " h";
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
