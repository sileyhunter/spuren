// Hilfe für Tests, die «nichts Privates im Code» prüfen (V9.99.78 leck-pruefer-2.0).
// Persönliche Wörter (Name, Strasse, Vornamen von Angehörigen) stehen NICHT im Repository: Sie kommen aus der Umgebungsvariablen
// SPUREN_LECK_WOERTER (kommagetrennt; nur in der Sitzung gesetzt) bzw. aus config.leck_woerter der verschlüsselten Daten (tools/leck_pruefen.py).
// Ohne Variable prüft ein Test nur die fest eingebauten, nicht personenbezogenen Wörter – der Rest läuft in tools/leck_pruefen.py.
"use strict";
const esc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function woerter() {
  return (process.env.SPUREN_LECK_WOERTER || "").split(",").map((w) => w.trim()).filter((w) => w.length >= 3);
}
/** RegExp aus festen Wörtern (nicht personenbezogen) und den Wörtern der Sitzung; ohne Treffermöglichkeit, wenn beides leer ist. */
function muster(fest = [], flags = "i") {
  const alle = fest.concat(woerter());
  return alle.length ? new RegExp(alle.map(esc).join("|"), flags) : /(?!)/;
}
module.exports = { woerter, muster };
