/* Ironman Notebook V9.32.0 – Oberfläche Lauf-Übungen (lauf-uebungen-1.0): jede Übung des Lauf-ABC als Blatt (Wofür, So geht's, Worauf achten, Typische Fehler,
   Dosierung), gleiche Gestalt wie die Technikübungen beim Schwimmen (js/schwimmen-ui.js). Rechenteil und Texte in js/lauf-uebungen.js. */
(function () {
  "use strict";
  const U = (window.LUUI = window.LUUI || {});
  const LU = () => window.LU, V6 = () => window.V6, V59 = () => window.V59;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function inhalt(u) {
    const L = LU();
    return `<p class="ek-text"><b>Wofür:</b> ${esc(u.zweck)}</p>
      <h3 class="abschnitt">So geht's</h3><ol class="sw-ablauf">${u.ablauf.map((x) => `<li>${esc(x)}</li>`).join("")}</ol>
      <h3 class="abschnitt">Worauf achten</h3><ul class="sw-achten">${u.achten.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
      <h3 class="abschnitt">Typische Fehler</h3><ul class="sw-fehler">${u.fehler.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
      <p class="hint voll">Dosierung: ${esc(u.dos)}. ${esc(L.ALLGEMEIN)} (${esc(L.VERSIONS.uebungen)}, eigene Beschreibung.)</p>`;
  }
  /** Eine Übung als Blatt; zurueck() öffnet die Einheit-Seite wieder. */
  U.uebungBlatt = function (id, zurueck) {
    const u = LU() && LU().uebung(id); if (!u || !V59()) return;
    const ov = V59().blatt("lu-uebung", `<h2 id="v59-ov-h" tabindex="-1">${esc(u.name)}</h2>${inhalt(u)}
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${V6() ? V6().icon("zurueck", 22) : "‹"}</button></div>`);
    if (ov) ov.querySelectorAll("[data-x]").forEach((b) => (b.onclick = zurueck || (() => V59().schliessen())));
  };
})();
