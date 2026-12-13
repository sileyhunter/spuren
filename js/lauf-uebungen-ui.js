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
  /* V9.99.80 lauf-abc-1.1 (Auftrag Chat 5, enduco 011): oben «n Sätze», darunter jeder Satz als Zeile mit Kreis zum Abhaken (Haken gelten für diesen Tag und diese Einheit und bleiben auf diesem Gerät,
     localStorage «sf.abc.saetze», nur Wahrheitswerte); darunter die Anleitung wie bisher. */
  const SK = "sf.abc.saetze";
  const lesen = () => { try { return JSON.parse(localStorage.getItem(SK) || "{}") || {}; } catch (e) { return {}; } };
  const schluessel = (id, o) => `${o.ds}|${o.uid}|${id}`;
  U.haken = (id, o) => { const a = lesen()[schluessel(id, o)]; return Array.from({ length: o.saetze }, (_, i) => !!(a && a[i])); };
  U.hakenSetzen = (id, o, i, v) => {
    const all = lesen(), k = schluessel(id, o), a = U.haken(id, o); a[i] = !!v; all[k] = a;
    const ks = Object.keys(all).sort();            // Datum steht vorn: die ältesten fallen weg, es bleiben höchstens 200 Einträge
    for (const x of ks.slice(0, Math.max(0, ks.length - 200))) delete all[x];
    try { localStorage.setItem(SK, JSON.stringify(all)); } catch (e) { /* ohne Speicher: nur für diese Ansicht */ }
    return a;
  };
  function saetzeHTML(id, o) {
    if (!o || !(o.saetze >= 1)) return "";
    const h = U.haken(id, o), W = V6();
    return `<h3 class="abschnitt">Sätze</h3><ul class="lu-saetze">${h.map((v, i) => `<li><button type="button" class="lu-satz" data-lusatz="${i}" aria-pressed="${v}" aria-label="Satz ${i + 1} ${esc(o.wert)}: ${v ? "erledigt" : "offen"}"><span class="lu-ring" aria-hidden="true">${v && W ? W.icon("haken", 14) : ""}</span><b>Satz ${i + 1}</b><span>${esc(o.wert)}</span></button></li>`).join("")}</ul>`;
  }
  /** Eine Übung als Blatt; zurueck() öffnet die Einheit-Seite wieder. opt = { ds, uid, saetze, wert } zeigt die Sätze zum Abhaken. */
  U.uebungBlatt = function (id, zurueck, opt) {
    const u = LU() && LU().uebung(id); if (!u || !V59()) return;
    const o = opt && opt.saetze >= 1 && opt.ds && opt.uid ? opt : null;
    const ov = V59().blatt("lu-uebung", `<h2 id="v59-ov-h" tabindex="-1">${esc(u.name)}</h2>${o ? `<p class="lu-sub">${o.saetze} ${o.saetze === 1 ? "Satz" : "Sätze"}</p>` : ""}${saetzeHTML(id, o)}${inhalt(u)}
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${V6() ? V6().icon("zurueck", 22) : "‹"}</button></div>`);
    if (!ov) return;
    ov.querySelectorAll("[data-x]").forEach((b) => (b.onclick = zurueck || (() => V59().schliessen())));
    ov.querySelectorAll("[data-lusatz]").forEach((b) => (b.onclick = () => {
      const i = +b.dataset.lusatz, neu = b.getAttribute("aria-pressed") !== "true";
      U.hakenSetzen(id, o, i, neu);
      b.setAttribute("aria-pressed", String(neu)); b.setAttribute("aria-label", `Satz ${i + 1} ${o.wert}: ${neu ? "erledigt" : "offen"}`);
      const r = b.querySelector(".lu-ring"); if (r) r.innerHTML = neu && V6() ? V6().icon("haken", 14) : "";
    }));
  };
})();
