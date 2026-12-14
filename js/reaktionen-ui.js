/* V9.99.42 reaktionen-blatt-1.0 – Blätter hinter «Deine Reaktionen» (Silas 12.12.2026: «weiter», Etappe 11; Entscheidung 19 aus `claude/entscheidungen-enduco-10-12-analyse.md`; Aufbau nach den enduco-Bildern, eigene Worte).
   Hauptblatt: vier Zeilen mit Urteil-Chip unter dem Titel (Erholung nach harten Einheiten, Was du bisher verträgst, Verteilung und Entwicklung, Blockbilanz). Die Rechnung läuft in Schritten
   (js/v82.js), jede Zeile erscheint mit «Wird berechnet …» und füllt sich, sobald ihr Ergebnis da ist; das Blatt ist nie leer.
   Blätter dahinter: Erholung (Schalter Alle harten / Rad / Laufen / Lange, Tag 1, Tag 2 und Tag 3 mit HRV, Ruhepuls und Puls bei gleicher Leistung), Verträglichkeit (Schalter Harte / Stunden / Lauf-km),
   Verteilung gegen Entwicklung, Blockbilanz; Erklärtexte («So wurde gerechnet») hinter einer Zeile mit ›. «Alle Details ansehen» führt in die bisherige Seite, damit nichts verloren geht.
   Nur Beobachtung, keine Ursache und nichts, was den Plan ändert. Anordnung: js/reaktionen.js; Rechnung und Zwischenspeicher: js/v82.js und js/v82-ui.js. Eigenes HTML, kein Chart.js. Farben nur über Variablen. */
(function () {
  "use strict";
  const U = (window.RAUI = window.RAUI || {});
  const UI = () => window.V5UI, RE = () => window.RE, AB = () => window.AB, V6 = () => window.V6, V59 = () => window.V59, V82 = () => window.V82, VU = () => window.V82UI;
  let C = null;
  const bereit = () => { C = UI() && UI().C; return !!(C && C.D && RE() && AB() && V6() && V59() && V82() && VU() && VU().ergebnis && window.ZEIT); };
  const esc = (s) => AB().esc(s);
  const pfeil = () => V6().icon("zurueck", 16);
  const zeilen = (z) => AB().zeilen(z, pfeil());
  const SD = { gruppe: "intensiv", dim: "harte", o: {} };          // bleibt beim Wechsel zwischen den Blättern erhalten
  const std = (h) => window.ZEIT.std(h);

  /** Blatt mit Titel, Inhalt und Zurück-Knopf; zurueckFn nur, wenn das Blatt nicht einfach schliessen soll. */
  function unter(art, titel, inner, zurueckFn) {
    const ov = V59().blatt(art, `<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">${esc(titel)}</h2></div>
      <div class="td-wrap ab-wrap ra-wrap">${inner}</div>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${V6().icon("zurueck", 22)}</button></div>`);
    if (ov && typeof zurueckFn === "function") { const z = ov.querySelector(".btn-zurueck"); if (z) z.onclick = zurueckFn; }
    return ov;
  }
  /** Kennzahlzeilen ohne Knopf: [{ name, sub, wert, einheit, schlecht }]. */
  const statisch = (z) => `<ul class="um-stat ra-stat">${z.map((x) => `<li${x.schlecht ? ' class="ra-schlecht"' : ""}><span class="um-sn"><b>${esc(x.name)}</b>${x.sub ? `<small>${esc(x.sub)}</small>` : ""}</span><span class="um-sw"><b>${esc(x.wert)}</b>${x.einheit ? `<i>${esc(x.einheit)}</i>` : ""}</span></li>`).join("")}</ul>`;
  const detailKnopf = (id) => (typeof SD.o.detail === "function" ? `<button type="button" class="btn td-detail" data-ra-detail="${id}">Alle Details ansehen</button>` : "");
  const detailBinden = (ov) => ov.querySelectorAll("[data-ra-detail]").forEach((b) => (b.onclick = () => { V59().schliessen(); SD.o.detail(b.dataset.raDetail); }));
  const rechnungZeile = (attr) => zeilen([{ titel: "So wurde gerechnet", sub: "Einordnung in Worten, Grenzen und Regeln", attr }]);
  const haupt = () => U.blatt({ behalten: true });
  /** Schalter über die ganze Breite; Klick setzt SD[feld] und zeichnet das Blatt neu. */
  function schalter(items, feld, attr, label) { return AB().seg(items, SD[feld], { attr, label }); }
  const schalterBinden = (ov, attr, feld, wieder) => ov.querySelectorAll(`[${attr}]`).forEach((b) => (b.onclick = () => { SD[feld] = b.getAttribute(attr); wieder(); }));

  /* ------------------------------------------------------------------ Hauptblatt */
  let lauf = 0;
  U.blatt = function (o) {
    if (!bereit()) return;
    o = o || {};
    if (!o.behalten) SD.o = o;
    const nr = ++lauf, erg = {};
    const ov = unter("ra-haupt", "Deine Reaktionen", `<p class="td-hinweis">Was deine eigene Historie über dich sagt – nur beschreibend, mit Intervall und Mindestzahl. Nichts davon ändert den Plan.</p>
      <div data-ra-liste></div>${detailKnopf("")}`, typeof o.zurueck === "function" ? () => o.zurueck() : null);
    const liste = ov.querySelector("[data-ra-liste]");
    const gehe = { erholung: () => U.erholung(), vertraeglich: () => U.vertraeglich(), verteilung: () => U.verteilung(), bloecke: () => U.bloecke() };
    function zeichne() {
      const rows = RE().zeilen(erg, V82().MIN).map((z) => ({ titel: z.titel, chip: AB().chip(z.wort, z.ton), sub: z.sub, attr: `data-ra="${z.key}"` }));
      liste.innerHTML = zeilen(rows);
      liste.querySelectorAll("[data-ra]").forEach((b) => (b.onclick = () => gehe[b.dataset.ra]()));
    }
    zeichne();
    detailBinden(ov);
    const keys = RE().THEMEN.map((t) => t[0]);
    let i = 0;
    const weiter = () => {
      if (nr !== lauf || !document.body.contains(liste)) return;                  // Blatt geschlossen oder neu gezeichnet
      const k = keys[i++];
      erg[k] = VU().ergebnis(k);
      zeichne();
      if (i < keys.length) setTimeout(weiter, 0);
    };
    setTimeout(weiter, 30);
  };

  /* ------------------------------------------------------------------ Erholung nach harten Einheiten */
  U.erholung = function () {
    if (!bereit()) return;
    const E = VU().ergebnis("erholung");
    if (!E) { unter("ra-erholung", "Erholung nach harten Einheiten", `<p class="td-hinweis">Noch zu wenig Daten für diese Auswertung.</p>`, haupt); return; }
    const MIN = V82().MIN, g = E.gruppen[SD.gruppe] || E.gruppen.intensiv, T = VU().text;
    const kopf = SD.gruppe === "intensiv" ? (() => { const u = RE().erholung(E, MIN); return `<p class="ra-kopf">${AB().chip(u.wort, u.ton)}<span>${esc(T.kopfErholung(E))}</span></p>`; })() : "";
    const tage = RE().tage(E, SD.gruppe, V82()) || [];
    const abschnitte = tage.map((t) => `<h3 class="ra-h">${t.tag === 1 ? "Tag 1 · am Morgen danach" : t.tag === 2 ? "Tag 2" : "Tag 3"}</h3>`
      + statisch(t.zeilen.map((z) => ({ name: z.name, sub: z.genug ? `n ${z.n}` : `zu wenig (${z.n} Fälle)`, wert: z.wert, schlecht: z.deutlich })))).join("");
    const ov = unter("ra-erholung", "Erholung nach harten Einheiten", `${schalter(RE().GRUPPEN.map(([k, t]) => [k, t]), "gruppe", "data-ra-g", "Gruppe")}
      <span class="td-zeit">${esc(g.name)}<small>${g.n} ${g.n === 1 ? "Einheit" : "Einheiten"} · Unterschied zu ruhigen Tagen</small></span>
      ${kopf}${abschnitte}
      <p class="td-hinweis">Rot = deutlich ungünstiger als nach ruhigen Tagen (Intervall ohne 0 und mindestens so gross wie deine tägliche Schwankung).</p>
      ${rechnungZeile('data-ra="rechnung"')}${detailKnopf("v82-erholung-card")}`, haupt);
    schalterBinden(ov, "data-ra-g", "gruppe", () => U.erholung());
    ov.querySelector('[data-ra="rechnung"]').onclick = () => {
      const worte = V82().gruppeText(g, E.swc).map((t) => `<p>${esc(t)}</p>`).join("");
      unter("ra-erholung-rechnung", "So wurde gerechnet", `<div class="sv-erkl"><h3>In Worten · ${esc(g.name)}</h3>${worte}<h3>Regeln</h3><p>${esc(T.hinweisErholung(E))}</p></div>`, () => U.erholung());
    };
    detailBinden(ov);
  };

  /* ------------------------------------------------------------------ Was du bisher verträgst */
  U.vertraeglich = function () {
    if (!bereit()) return;
    const T0 = VU().ergebnis("vertraeglich");
    if (!T0) { unter("ra-vertraeglich", "Was du bisher verträgst", `<p class="td-hinweis">Noch zu wenig Daten für diese Auswertung.</p>`, haupt); return; }
    const d = T0.dim[SD.dim] || T0.dim.harte, W = V82(), T = VU().text;
    const wert = (q, m) => (!q.genug ? "zu wenig" : q.diff && q.diff[m] ? W.wert(q.diff[m].d, m) : q.label === d.bezug ? "Bezug" : "–");
    const reihen = d.gruppen.filter((q) => q.n > 0).map((q) => `<li${q.schlechter ? ' class="ra-schlecht"' : ""}><span class="ra-g"><b>${esc(q.label)}</b><small>${q.label === d.bezug ? "üblich" : q.unter ? "weniger als üblich" : `${q.n} ${q.n === 1 ? "Woche" : "Wochen"}`}</small></span>
      <span class="ra-w">${q.n}</span><span class="ra-w">${esc(wert(q, "rhr"))}</span><span class="ra-w">${esc(wert(q, "hrv"))}</span></li>`).join("");
    const ov = unter("ra-vertraeglich", "Was du bisher verträgst", `${schalter(RE().DIMS.map(([k, t]) => [k, t]), "dim", "data-ra-d", "Einteilung")}
      <span class="td-zeit">${esc(d.name)}<small>Erholung in der Woche danach · ${T0.n} Wochen</small></span>
      <ul class="ra-tab"><li class="ra-kopfz"><span class="ra-g"></span><span class="ra-w">Wochen</span><span class="ra-w">Ruhepuls</span><span class="ra-w">HRV</span></li>${reihen || `<li><span class="ra-g">Noch keine Wochen in dieser Einteilung.</span></li>`}</ul>
      <p class="ra-satz${d.ab ? " ra-warn" : ""}">${esc(d.text)}</p>
      ${rechnungZeile('data-ra="rechnung"')}${detailKnopf("v82-vertraeglich-card")}`, haupt);
    schalterBinden(ov, "data-ra-d", "dim", () => U.vertraeglich());
    ov.querySelector('[data-ra="rechnung"]').onclick = () => unter("ra-vertraeglich-rechnung", "So wurde gerechnet", `<div class="sv-erkl"><h3>Regeln</h3><p>${esc(T.hinweisVertraeglich(T0))}</p></div>`, () => U.vertraeglich());
    detailBinden(ov);
  };

  /* ------------------------------------------------------------------ Verteilung und Entwicklung */
  U.verteilung = function () {
    if (!bereit()) return;
    const Vv = VU().ergebnis("verteilung");
    if (!Vv) { unter("ra-verteilung", "Verteilung und Entwicklung", `<p class="td-hinweis">Noch zu wenig Daten für diese Auswertung.</p>`, haupt); return; }
    const MIN = V82().MIN, T = VU().text;
    const zus = Vv.zusammenhang.map((z) => { const u = RE().zusammenhang(z, MIN); return { titel: z.name, chip: AB().chip(u.wort, u.ton), sub: u.sub }; });
    const bl = Vv.bloecke.slice(-6).reverse().map((b) => ({
      name: RE().bereich(b.von, b.bis), sub: b.tid ? `locker/mittel/hart ${b.tid.join("/")} %` : "ohne Pulszonen",
      wert: Number.isFinite(b.effRad) ? `Rad ${Math.round(b.effRad * 100)} %` : "Rad –", einheit: Number.isFinite(b.effLauf) ? `Laufen ${Math.round(b.effLauf * 100)} %` : "Laufen –" }));
    const ov = unter("ra-verteilung", "Verteilung und Entwicklung", `<p class="td-hinweis">Locker, mittel und hart je Block (vier Wochen) gegen die Effizienz im Block danach – ein Zusammenhang, keine Ursache.</p>
      <ul class="ra-zus">${zus.map((z) => `<li><b>${esc(z.titel)}</b><span class="ra-zc">${z.chip}</span><small>${esc(z.sub)}</small></li>`).join("")}</ul>
      <h3 class="ra-h">Letzte Blöcke</h3>${bl.length ? statisch(bl) : `<p class="td-hinweis">Noch keine Blöcke.</p>`}
      <p class="td-hinweis">Effizienz: 100 % = dein Median (Rad: Leistung je Pulsschlag in gleichmässigen 10-min-Blöcken bei 200 W, Laufen: Meter je Pulsschlag in Blöcken bei 5:30/km; wo davon zu wenige vorliegen, aus gleichmässigen ganzen Einheiten).</p>
      <p class="td-hinweis" data-ra="eff-quelle">${esc(V82().effQuelleText(Vv.effQuelle))}</p>
      ${rechnungZeile('data-ra="rechnung"')}${detailKnopf("v82-verteilung-card")}`, haupt);
    ov.querySelector('[data-ra="rechnung"]').onclick = () => unter("ra-verteilung-rechnung", "So wurde gerechnet",
      `<div class="sv-erkl"><h3>In Worten</h3>${Vv.zusammenhang.map((z) => `<p>${esc(z.text || z.name)}</p>`).join("")}<h3>Regeln</h3><p>${esc(T.hinweisVerteilung(Vv))}</p></div>`, () => U.verteilung());
    detailBinden(ov);
  };

  /* ------------------------------------------------------------------ Blockbilanz */
  U.bloecke = function () {
    if (!bereit()) return;
    const B = VU().ergebnis("bloecke");
    if (!B || !B.bloecke.length) { unter("ra-bloecke", "Blockbilanz", `<p class="td-hinweis">Noch zu wenig Daten für diese Auswertung.</p>`, haupt); return; }
    const T = VU().text, L = B.bloecke.slice().reverse();
    const sp = (s) => [s.rad ? `Rad ${std(s.rad)}` : "", s.lauf ? `Laufen ${std(s.lauf)}` : "", s.schwimm ? `Schwimmen ${std(s.schwimm)}` : ""].filter(Boolean).join(" · ");
    const teile = L.map((b) => `<h3 class="ra-h">${esc(RE().bereich(b.von, b.bis))}${b.tests.length ? `<small>${esc(b.tests.join(", "))}</small>` : ""}</h3>
      ${statisch([
        { name: "Stunden pro Woche", sub: "Schwimmen, Rad, Laufen", wert: std(b.stunden.proWoche) },
        { name: "Harte Einheiten", sub: "", wert: String(b.harte) },
        { name: "Locker / mittel / hart", sub: "Anteil nach Puls", wert: b.tid ? b.tid.join("/") : "–", einheit: b.tid ? "%" : "" },
        { name: "Fitness am Ende", sub: "", wert: Number.isFinite(b.ctl.ende) ? String(Math.round(b.ctl.ende)) : "–" }])}
      <p class="ra-satz">${esc(b.satz)}</p><p class="td-hinweis">${esc([sp(b.stunden), b.stunden.andere ? `andere ${std(b.stunden.andere)}` : "", b.ampel ? `Ampel vorsichtig oder krank an ${b.ampel} Tagen` : ""].filter(Boolean).join(" · ") || "Keine Einheiten")}</p>`).join("");
    const ov = unter("ra-bloecke", "Blockbilanz", `<p class="td-hinweis">Je vier Wochen: Umfang, harte Einheiten, Verteilung, Fitness, Erholung, Effizienz und Tests – der neueste Block zuerst.</p>${teile}
      ${rechnungZeile('data-ra="rechnung"')}${detailKnopf("v82-bloecke-card")}`, haupt);
    ov.querySelector('[data-ra="rechnung"]').onclick = () => unter("ra-bloecke-rechnung", "So wurde gerechnet", `<div class="sv-erkl"><h3>Regeln</h3><p>${esc(T.hinweisBloecke(B))}</p></div>`, () => U.bloecke());
    detailBinden(ov);
  };
})();
