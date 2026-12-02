/* Ironman Notebook V9.29.0 zeitformat-1.0 (Silas, 2.12.2026: «zeit einheiten überall gleich bitte, wenn möglich am besten h:min:sek»).
   Eine einzige Schreibweise für Zeitdauern: h:mm:ss («1:32:00», «0:56:30», «0:00:30»). Rein, ohne DOM; im Browser window.ZEIT, in Node require("./zeit.js").
   - ZEIT.hms(sekunden)  → «1:32:00»          (ganze Sekunden, kein Rundungsverlust auf Minuten)
   - ZEIT.min(minuten)   → «1:32:00»          (Minuten, auch mit Dezimalstellen: 7,5 min = «0:07:30»)
   - ZEIT.std(stunden)   → «13:06:00»         (Stunden, auch dezimal: 13,1 h)
   - ZEIT.diff(sekunden) → «+0:05:00» / «−0:05:00» (Unterschied mit Vorzeichen)
   Nicht betroffen (bleibt wie es ist): Pace (m:ss/km und m:ss/100 m), Uhrzeiten, Datum, Zeiten im Becken (Bahn- und Streckenzeiten wie 400 m 8:00),
   Achsenbeschriftung ganzer Stunden in Diagrammen. Fehlende oder ungültige Werte: «–». */
(function (root, factory) {
  const Z = factory();
  if (typeof module === "object" && module.exports) module.exports = Z;
  if (root) root.ZEIT = Z;
})(typeof window !== "undefined" ? window : (typeof self !== "undefined" ? self : null), function () {
  "use strict";
  const Z = { VERSION: "zeitformat-1.0" };
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const p2 = (n) => String(n).padStart(2, "0");
  /** Sekunden → «h:mm:ss». Negativ: Vorzeichen «−» (nur bei Unterschieden sinnvoll, siehe diff). */
  Z.hms = function (s) {
    if (!isNum(s)) return "–";
    const neg = s < 0, r = Math.round(Math.abs(s));
    const h = Math.floor(r / 3600), m = Math.floor((r % 3600) / 60), x = r % 60;
    return (neg && r ? "−" : "") + h + ":" + p2(m) + ":" + p2(x);
  };
  Z.min = (m) => (isNum(m) ? Z.hms(m * 60) : "–");
  Z.std = (h) => (isNum(h) ? Z.hms(h * 3600) : "–");
  Z.diff = function (s) {
    if (!isNum(s)) return "–";
    const r = Math.round(Math.abs(s));
    return (r === 0 ? "±" : s < 0 ? "−" : "+") + Z.hms(r);
  };
  return Z;
});
