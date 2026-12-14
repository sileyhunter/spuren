/* V9.99.54 labor-blatt-1.0 – Labor als Menü mit Blättern (Silas 12.12.2026, Vorlage enduco): die Seite «Labor» zeigt nur noch das Menü; jeder Eintrag öffnet ein Blatt.
   «Datenbasis und Prüfung» ist ein eigenes Blatt (Ergebnis, sechs Kennzahlen, dahinter «Einzelprüfungen» und «Regeln und Versionen»); die vier übrigen Karten
   (Woche nach Modell, Vorschlag und Enduco über die Wochen, Enduco-Workouts auf der Uhr, Modellversionen und Rechennachweis) ziehen mit ihrem Inhalt in ein Blatt und
   kehren beim Schliessen an ihren Platz zurück – gerechnet und gezeichnet wird wie bisher (dieselben Elemente, dieselben Knöpfe). Nur Darstellung; ohne diesen Baustein
   bleibt die bisherige lange Seite stehen (die Karten werden erst mit der Klasse «la-menue» ausgeblendet). */
(function () {
  "use strict";
  const LA = (window.LAUI = window.LAUI || {});
  LA.VERSION = "labor-blatt-1.0";
  const V6 = () => window.V6, V59 = () => window.V59, AB = () => window.AB;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  /** Titel der Blätter (die Karten selbst zeigen ihren Titel im Blatt nicht noch einmal). */
  LA.TITEL = { "mo-woche-card": "Woche nach Modell", "vg-card": "Vorschlag und Enduco über die Wochen", "v56-plan-card": "Enduco-Workouts auf der Uhr", "method-card": "Modellversionen und Rechennachweis", "db-card": "Datenbasis und Prüfung" };
  LA.bereit = () => !!(V6() && V59() && typeof V59().blatt === "function" && document.getElementById("v59-ov"));
  const dch = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || "")); return m ? `${+m[3]}.${+m[2]}.${m[1]}` : ""; };

  /* ---------- Karten ziehen in ein Blatt und zurück ---------- */
  let belegt = null, wacht = null;
  /** Karte (oder Tabellenkasten) wieder an ihren Platz stellen. */
  LA.zurueckstellen = function () {
    if (!belegt) return;
    const b = belegt; belegt = null;
    if (b.eltern && b.eltern.isConnected) b.eltern.insertBefore(b.knoten, b.nach && b.nach.parentNode === b.eltern ? b.nach : null);
  };
  function beobachten(ov, platz) {
    if (wacht) wacht.disconnect();
    wacht = new MutationObserver(() => { if (!platz.isConnected || ov.hidden) { LA.zurueckstellen(); if (wacht) { wacht.disconnect(); wacht = null; } } });
    wacht.observe(ov, { childList: true, attributes: true, attributeFilter: ["hidden"] });
  }
  /** Blatt mit einem vorhandenen Element (Karte oder Tabellenkasten) darin. o = { knoten, titel, art, zurueck() } – zurueck: Zurück-Knopf öffnet das Blatt davor wieder. */
  LA.knotenBlatt = function (o) {
    if (!LA.bereit() || !o || !o.knoten) return null;
    LA.zurueckstellen();
    const W = V6();
    belegt = { knoten: o.knoten, eltern: o.knoten.parentNode, nach: o.knoten.nextSibling };
    const ov = V59().blatt(o.art || "labor-karte", `<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">${esc(o.titel || "")}</h2></div>
      <div class="td-wrap ab-wrap la-wrap" id="la-platz"></div>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${W.icon("zurueck", 22)}</button></div>`);
    if (!ov) { LA.zurueckstellen(); return null; }
    const platz = ov.querySelector("#la-platz"); platz.appendChild(o.knoten);
    beobachten(ov, platz);
    if (typeof o.zurueck === "function") { const z = ov.querySelector(".btn-zurueck"); if (z) z.onclick = () => o.zurueck(); }
    return ov;
  };
  /** Eine der Karten im Blatt öffnen (id der Karte). */
  LA.karte = function (id) {
    if (id === "db-card") return LA.datenbasis();
    if (id === "method-card" && Array.isArray(window.LABOR_MODELLE)) return LA.modelle();
    const k = document.getElementById(id); if (!k) return null;
    return LA.knotenBlatt({ knoten: k, titel: LA.TITEL[id] || "", art: "labor-karte" });
  };
  LA.oeffne = function (id) { return LA.bereit() ? LA.karte(id) : null; };

  /* ---------- Unterblätter als Listen (statt breiter Tabellen) ---------- */
  /** Blatt mit fertigem HTML und Zurück-Knopf. o = { titel, art, html, zurueck() } */
  LA.listenBlatt = function (o) {
    if (!LA.bereit()) return null;
    LA.zurueckstellen();
    const ov = V59().blatt(o.art || "labor-liste", `<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">${esc(o.titel || "")}</h2></div>
      <div class="td-wrap ab-wrap la-wrap">${o.html || ""}</div>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${V6().icon("zurueck", 22)}</button></div>`);
    if (ov && typeof o.zurueck === "function") { const z = ov.querySelector(".btn-zurueck"); if (z) z.onclick = () => o.zurueck(); }
    return ov;
  };
  /** Einzelprüfungen: je Referenz-Einheit Name, Handprüfung und die Abweichung (Bewegungszeit, erkannte Stufen). */
  LA.einzelHTML = function (D) {
    const B = AB(), e = (D && D.einzel) || [];
    if (!e.length) return `<p class="td-hinweis">Keine Referenz-Einheiten vorhanden.</p>`;
    return `<ul class="la-liste la-einzel">${e.map((x) => `<li class="la-e"><b>${esc(x.name)}</b>
      ${x.warum || x.wie ? `<small>${esc(x.warum)}${x.warum && x.wie ? ". " : ""}${x.wie ? "Geprüft: " + esc(x.wie) : ""}</small>` : ""}
      ${x.mv != null ? `<div class="la-d"><span>Bewegungszeit ${esc(x.mv)} · Handwert ${esc(x.hand)}</span>${B ? B.chip(`${x.abw}`, x.abwOk ? "good" : "bad") : `<b>${esc(x.abw)}</b>`}</div>` : ""}
      ${x.stufen != null ? `<div class="la-d"><span>Stufen erkannt: ${esc(x.stufen)} · Grenze ${esc(x.grenze)}</span>${B ? B.chip(x.stufenOk ? "ok" : "prüfen", x.stufenOk ? "good" : "bad") : ""}</div>` : ""}</li>`).join("")}</ul>`;
  };
  /** Regeln und Versionen: je Kennzahl die Version der Regel und ihr Text. */
  LA.regelnHTML = function (D) {
    const r = (D && D.regeln) || [];
    if (!r.length) return `<p class="td-hinweis">Noch keine Versionen gespeichert.</p>`;
    return `<ul class="la-liste la-einzel">${r.map((x) => `<li class="la-e"><div class="la-d"><b>${esc(x.name)}</b><span class="la-v">${esc(x.v)}</span></div>${x.text ? `<small>${esc(x.text)}</small>` : ""}</li>`).join("")}</ul>`;
  };

  /** Modellversionen und Rechennachweis: je Bereich Version, Regel und Codeort als Liste; der Export läuft über den bisherigen Knopf (gleicher Ablauf, gleiche Datei). */
  LA.modelle = function () {
    if (!LA.bereit()) return null;
    const M = window.LABOR_MODELLE || [], note = document.getElementById("proof-note");
    const ov = LA.listenBlatt({ titel: LA.TITEL["method-card"], art: "labor-modelle", html: `<ul class="la-liste la-einzel">${M.map((r) => `<li class="la-e"><div class="la-d"><b>${esc(r[0])}</b><span class="la-v">${esc(r[1] || "–")}</span></div>
        ${r[2] ? `<small>${esc(r[2])}</small>` : ""}${r[3] ? `<small><code>${esc(r[3])}</code></small>` : ""}</li>`).join("")}</ul>
      <div class="row la-export"><button type="button" class="btn" data-la="proof">Rechennachweis exportieren</button></div>
      ${note ? `<p class="td-hinweis">${esc(note.textContent)}</p>` : ""}` });
    const b = ov && ov.querySelector('[data-la="proof"]'); if (b) b.onclick = () => { const o = document.getElementById("btn-proof"); if (o) o.click(); };
    return ov;
  };

  /* ---------- Blatt «Datenbasis und Prüfung» ---------- */
  LA.datenbasis = function () {
    if (!LA.bereit()) return null;
    const W = V6(), B = AB(), D = window.LABOR_DB;
    if (!D) {
      return V59().blatt("labor-db", `<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">${esc(LA.TITEL["db-card"])}</h2></div>
        <div class="td-wrap ab-wrap la-wrap"><p class="td-hinweis">Noch keine Prüfung des Referenzsatzes.</p></div>
        <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${W.icon("zurueck", 22)}</button></div>`);
    }
    const chip = D.ok == null ? "" : B ? B.chip(D.ok ? "Bestanden" : "Nicht bestanden", D.ok ? "good" : "bad") : "";
    const rows = (D.rows || []).map(([k, v]) => `<li class="la-z"><span class="la-n">${esc(k)}</span><b class="la-w">${esc(v)}</b></li>`).join("");
    // ueberlappung-1.0 (H4a): Paare gleicher Sportart mit überlappender Zeit und mehr als 3 min Startversatz – möglicherweise zweimal aufgezeichnet (Uhr und Zwift); nur ein Hinweis, nichts wird gelöscht oder umgerechnet
    const ueb = D.ueberlappungN > 0 ? `<div class="la-ueb"><p class="td-hinweis"><b>Zählen diese Einheiten doppelt?</b> Gleiche Sportart, am selben Tag, die Zeit überlappt, der Start liegt mehr als 3 Minuten auseinander. Prüfe in Garmin Connect, ob es zwei Aufzeichnungen derselben Einheit sind. Die Seite löscht und rechnet nichts um.</p>
      <ul class="la-liste la-einzel">${(D.ueberlappung || []).map((u) => `<li class="la-e"><b>${esc(u.datum)} · ${esc(u.sport)}</b><small>${esc(u.a)} und ${esc(u.b)}: Start ${esc(u.versatz)} min auseinander, ${esc(u.ueber)} min gleichzeitig</small></li>`).join("")}</ul>
      ${D.ueberlappungN > (D.ueberlappung || []).length ? `<p class="td-hinweis">… und ${esc(D.ueberlappungN - D.ueberlappung.length)} weitere.</p>` : ""}</div>` : "";
    const zeilen = B ? B.zeilen([{ titel: "Einzelprüfungen", sub: "Referenz-Einheiten mit Handwert", attr: 'data-la="ref"' }, { titel: "Regeln und Versionen", sub: "Welche Regel welche Zahl erzeugt", attr: 'data-la="ver"' }], W.icon("zurueck", 16)) : "";
    const ov = V59().blatt("labor-db", `<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">${esc(LA.TITEL["db-card"])}</h2></div>
      <div class="td-wrap ab-wrap la-wrap">
        <div class="la-kopf">${chip}${D.datum ? `<span class="td-hinweis">Letzte Prüfung ${esc(dch(D.datum))}${D.einheiten != null ? ` · ${esc(D.einheiten)} Referenz-Einheiten mit von Hand geprüften Werten` : ""}</span>` : ""}</div>
        <ul class="la-liste">${rows}</ul>
        ${ueb}
        ${zeilen}
        <p class="td-hinweis la-note">${esc(D.note || "")}</p>
      </div>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${W.icon("zurueck", 22)}</button></div>`);
    if (!ov) return null;
    const unter = (taste, titel, inhalt) => { const b = ov.querySelector(`[data-la="${taste}"]`); if (!b) return;
      b.onclick = () => LA.listenBlatt({ titel, art: "labor-liste", html: inhalt(D), zurueck: () => LA.datenbasis() }); };
    unter("ref", "Einzelprüfungen", LA.einzelHTML);
    unter("ver", "Regeln und Versionen", LA.regelnHTML);
    return ov;
  };

  /* ---------- Seite «Labor»: nur das Menü ---------- */
  LA.menueModus = function () { const v = document.getElementById("view-labor"); if (v) v.classList.add("la-menue"); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", LA.menueModus); else LA.menueModus();
})();
