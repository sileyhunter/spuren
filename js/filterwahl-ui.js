/* V9.99.54 filterwahl-1.0 – gemeinsamer Baustein für Tagebuch und Bibliothek (Silas 12.12.2026, Vorlage enduco): statt einer Auswahlliste (select) steht unten rechts
   eine weisse Pille mit der gewählten Auswahl; sie öffnet ein Blatt mit allen Möglichkeiten (Zeile antippen = wählen, Haken rechts, Zurück unten).
   Nur Darstellung: der Baustein merkt sich nichts, die Auswahl bleibt beim Aufrufer. Ohne diesen Baustein (oder ohne V59/V6) bleibt die bisherige Auswahlliste stehen. */
(function () {
  "use strict";
  const FW = (window.FWUI = window.FWUI || {});
  FW.VERSION = "filterwahl-1.0";
  const V6 = () => window.V6, V59 = () => window.V59;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /** Gibt es das Blatt-Gerüst der Seite? (Sonst bleibt der Aufrufer bei seiner Auswahlliste.) */
  FW.bereit = () => !!(V6() && V59() && typeof V59().blatt === "function" && document.getElementById("v59-ov"));

  /** Beschriftung der Auswahl: Wort zum Wert k (leer, wenn unbekannt). */
  FW.wort = (optionen, k) => { const o = (optionen || []).find((x) => String(x.k) === String(k)); return o ? o.w : ""; };

  /** Auswahlblatt. o = { titel, optionen: [{ k, w, sport? }], aktuell, zurueck(k) } – zurueck läuft mit der gewählten Auswahl (beim Zurück-Knopf mit der bisherigen); das Blatt schliesst vorher. */
  FW.blatt = function (o) {
    if (!FW.bereit()) return null;
    o = o || {};
    const W = V6(), opt = o.optionen || [], akt = opt.some((x) => String(x.k) === String(o.aktuell)) ? String(o.aktuell) : String((opt[0] || {}).k ?? "");
    const ico = (x) => (x.sport ? W.sportIcon(x.sport, 22) : x.icon ? W.icon(x.icon, 22) : "");
    const zeilen = opt.map((x) => `<li><button type="button" class="sv-sw fw-sw${ico(x) ? "" : " fw-ohne"}" data-fw-w="${esc(x.k)}" role="radio" aria-checked="${String(x.k) === akt}">${ico(x) ? `<span class="sv-sw-i">${ico(x)}</span>` : ""}
        <b>${esc(x.w)}</b><span class="sv-sw-h" aria-hidden="true">${String(x.k) === akt ? W.icon("haken", 16) : ""}</span></button></li>`).join("");
    const ov = V59().blatt("filter-wahl", `<div class="blatt-titel"><h2 id="v59-ov-h" class="sr-only" tabindex="-1">${esc(o.titel || "Auswahl")}</h2></div>
      <ul class="sv-sw-liste" role="radiogroup" aria-label="${esc(o.titel || "Auswahl")}">${zeilen}</ul>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${W.icon("zurueck", 22)}</button></div>`);
    if (!ov) return null;
    const fertig = (k) => { V59().schliessen(); if (typeof o.zurueck === "function") o.zurueck(k); };
    ov.querySelectorAll("[data-fw-w]").forEach((b) => (b.onclick = () => fertig(b.dataset.fwW)));
    const z = ov.querySelector(".btn-zurueck"); if (z) z.onclick = () => fertig(akt);
    return ov;
  };

  /** Inhalt der Pille: Symbol, Wort, Filtersymbol. */
  FW.pilleInhalt = (o) => `${o.sport ? V6().sportIcon(o.sport, 20) : o.icon ? V6().icon(o.icon, 20) : ""}<span>${esc(o.text)}</span>${V6().icon("regler", 18)}`;

  /** Pille unten rechts in einer Ansicht (section.view mit der id viewId): legt Platz und Pille am Ende der Ansicht an und aktualisiert sie bei jedem Aufruf.
   *  o = { text, sport?, icon?, label, klick() } – gibt den Knopf zurück (oder null, wenn es den Baustein oder die Ansicht nicht gibt). */
  FW.pille = function (viewId, o) {
    const view = document.getElementById(viewId); if (!view || !FW.bereit()) return null;
    let slot = view.querySelector(":scope > .fw-slot");
    if (!slot) {
      view.insertAdjacentHTML("beforeend", `<div class="fw-platz" aria-hidden="true"></div><div class="fw-slot"><button type="button" class="btn primary fw-pille" aria-haspopup="dialog"></button></div>`);
      slot = view.querySelector(":scope > .fw-slot");
    }
    const b = slot.querySelector(".fw-pille");
    b.innerHTML = FW.pilleInhalt(o);
    b.setAttribute("aria-label", o.label || o.text);
    b.onclick = () => { if (typeof o.klick === "function") o.klick(b); };
    return b;
  };

  /** Pille und Platz wieder entfernen (z. B. wenn die Auswahl nicht mehr gebraucht wird). */
  FW.weg = function (viewId) {
    const view = document.getElementById(viewId); if (!view) return;
    view.querySelectorAll(":scope > .fw-slot, :scope > .fw-platz").forEach((n) => n.remove());
  };
})();
