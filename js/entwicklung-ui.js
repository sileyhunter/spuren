/* V9.99.38 entwicklung-blatt-1.0 – Blatt «Leistungsentwicklung» (Silas 11.12.2026: «du kannst weiter machen», Etappe 10; Entscheidungen 3, 4 und 22 aus `claude/entscheidungen-enduco-10-12-analyse.md`; Aufbau nach den enduco-Bildern, eigene Worte).
   Hauptblatt: Zeitraum 4W/12W/52W, darunter eine Zeile je Kennzahl mit Chip (Verbessert, Stabil, Unklar, Verschlechtert), Median gegen Median und dem Unterschied gross; «Nicht beurteilbar (n)» als eine Zeile;
   «Als Nächstes prüfen», «Vergleich ändern» und «So wurde gerechnet» hinter Zeilen mit ›; Sportart als Knopf unten rechts. Detailblatt je Kennzahl: Kurve über die Zeit mit Fläche, Punkten je Messung, Medianen von Zeitraum und
   Referenz und Markierung des letzten Werts (js/kurve.js), Zeilen «Letzte 12 Wochen», Referenz und Unterschied, «Je Jahr ›», «So wurde gerechnet ›», Gerätesystem (Rolle, Rennrad, MTB) als Knopf unten rechts.
   Dieselbe Rechnung und dieselbe Auswahl (Zeitraum, Referenz, Sportart) wie die bisherige Seite «Meine Entwicklung»; «Alle Details ansehen» führt dorthin, damit nichts verloren geht. Rechnung: js/entwicklung.js.
   Nur Darstellung: nichts davon ändert Plan oder Daten. Farben nur über Variablen (css/v6.css, V9.99.38). */
(function () {
  "use strict";
  const U = (window.ENUI = window.ENUI || {});
  const UI = () => window.V5UI, EN = () => window.EN, KV = () => window.KV, AB = () => window.AB, ER = () => window.ER, V6 = () => window.V6, V59 = () => window.V59, FK = () => window.FK, V55 = () => window.V55;
  const isNum = (x) => typeof x === "number" && isFinite(x);
  let C = null;
  const bereit = () => { C = UI() && UI().C; return !!(C && C.D && EN() && KV() && AB() && ER() && FK() && V55() && V55().rechne && V55().zustand && V6() && V59()); };
  const heute = () => C.iso(C.today);
  const esc = (s) => AB().esc(s);
  const pfeil = () => V6().icon("zurueck", 16);
  const zeilen = (z) => AB().zeilen(z, pfeil());
  const SD = { kurve: "1J", key: null, sel: null, fokus: null, o: {} };   // bleibt beim Wechsel zwischen den Blättern erhalten
  const SPORTTEXT = { "": "Alle Sportarten", rad: "Rad", lauf: "Laufen", schwimm: "Schwimmen" };

  /** Rechnung der bisherigen Seite (V55.rechne) mit der gemeinsamen Auswahl; wird je Auswahl nur einmal gerechnet. */
  let MERK = null;
  function rechnen(neu) {
    const ST = V55().zustand, k = [ST.w, ST.ref, ST.sport, ST.von, ST.bis, heute(), (C.D.activities || []).length].join("|");
    if (neu || !MERK || MERK.k !== k) { let R = null; try { R = V55().rechne(C); } catch (e) { console.error(e); } MERK = { k, R }; }
    return MERK.R;
  }
  /** Ergebnisse der Rechnung für andere Blätter (Ausdauer und Verpflegung, V9.99.42): mit der gemeinsamen Auswahl von Zeitraum und Referenz, aber ohne den Sportfilter der Auswahl (sonst fehlte z. B. das Rad,
   *  wenn hier zuletzt «Laufen» gewählt war). Wird je Auswahl nur einmal gerechnet; die Auswahl selbst bleibt unverändert. */
  let MERK2 = null;
  U.ergebnisse = function () {
    if (!bereit()) return null;
    const ST = V55().zustand, k = [ST.w, ST.ref, ST.von, ST.bis, heute(), (C.D.activities || []).length].join("|");
    if (!MERK2 || MERK2.k !== k) {
      const alt = ST.sport; let R = null;
      ST.sport = "";
      try { R = V55().rechne(C); } catch (e) { console.error(e); } finally { ST.sport = alt; }
      MERK2 = { k, R };
    }
    return MERK2.R;
  };
  const zeitText = (z) => ER().zeitraumText(z.von, z.bis);

  /** Blatt mit Titel, Inhalt und Zurück-Knopf; zurueckFn nur, wenn das Blatt nicht einfach schliessen soll. */
  function unter(art, titel, inner, zurueckFn, fuss) {
    const ov = V59().blatt(art, `<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">${esc(titel)}</h2></div>
      <div class="td-wrap ab-wrap en-wrap">${inner}</div>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${V6().icon("zurueck", 22)}</button>${fuss || ""}</div>`);
    if (ov && typeof zurueckFn === "function") { const z = ov.querySelector(".btn-zurueck"); if (z) z.onclick = zurueckFn; }
    return ov;
  }
  const pille = (a) => `<span class="sv-fuss-slot" data-en-slot>${a || ""}</span>`;
  const absaetze = (liste) => `<div class="sv-erkl">${liste.map(([t, p]) => `<h3>${esc(t)}</h3><p>${esc(p)}</p>`).join("")}</div>`;
  const haupt = () => U.blatt(Object.assign({}, SD.o, { behalten: true }));

  /* ------------------------------------------------------------------ Hauptblatt */
  U.blatt = function (o) {
    if (!bereit()) return;
    o = o || {};
    const ST = V55().zustand;
    if (!o.behalten) { SD.o = o; SD.sel = null; SD.fokus = null; if (o.sport != null && SPORTTEXT[o.sport] != null) ST.sport = o.sport; }
    const F = FK(), E = EN(), R = rechnen(!o.behalten);
    if (!R) { unter("entwicklung", "Leistungsentwicklung", `<p class="td-hinweis">Die Entwicklung lässt sich gerade nicht rechnen.</p>`, typeof o.zurueck === "function" ? () => o.zurueck() : null); return; }
    const L = E.liste(R.ergebnisse), Z = E.zaehlung(L.bewertet), A = F.entwicklungAntworten(R.ergebnisse);
    const zr = E.ZEITRAEUME.find((x) => x[1] === ST.w) || E.ZEITRAEUME[1], refName = E.referenzName(ST.ref);
    const rows = L.bewertet.map((r) => { const z = E.zeile(F, r); return { titel: z.name, chip: AB().chip(z.wort, z.ton), sub: z.sub, rechts: `${z.rechts}${z.einheit ? " " + z.einheit : ""}`, attr: `data-en-k="${esc(z.key)}"` }; });
    const mehr = [];
    if (L.offen.length) mehr.push({ titel: `Nicht beurteilbar (${L.offen.length})`, sub: "Zu wenige vergleichbare Messungen", attr: 'data-en="offen"' });
    mehr.push({ titel: "Als Nächstes prüfen", sub: A.pruefen.length ? `${A.pruefen.length} ${A.pruefen.length === 1 ? "Hinweis" : "Hinweise"}` : "Nichts Dringendes", attr: 'data-en="pruefen"' });
    mehr.push({ titel: "Vergleich ändern", sub: refName, attr: 'data-en="vergleich"' });
    mehr.push({ titel: "So wurde gerechnet", sub: "Quellen, Regeln und Grenzen", attr: 'data-en="regeln"' });
    const SU = window.SVUI;
    const sportPille = SU && SU.sportKnopf ? `<button type="button" class="btn primary sv-pille" data-en-sport aria-label="Sportart wählen: ${esc(SU.sportText(ST.sport || ""))}">${SU.sportKnopf(ST.sport || "")}</button>` : "";
    const ov = unter("entwicklung", "Leistungsentwicklung", `${AB().seg(E.ZEITRAEUME.map((z) => [z[1] + "", z[0]]).map(([k, t]) => [k, t]), ST.w + "", { attr: "data-en-w", label: "Zeitraum" })}
      <div class="en-zeit"><b>${esc(E.zeitraumName(ST.w))}</b><small>${esc(zeitText(R.P))}</small><small>Vergleich: ${esc(E.REF_KURZ[ST.ref] || "Referenz")}, ${esc(zeitText(R.R))}</small></div>
      ${Z.length ? `<p class="ab-chiprow">${Z.map((z) => AB().chip(`${z.n} ${z.wort.toLowerCase()}`, z.ton)).join("")}</p>` : ""}
      ${rows.length ? zeilen(rows) : `<p class="td-hinweis">In diesem Vergleich hat noch keine Kennzahl genug vergleichbare Messungen.${L.offen.length ? " Was fehlt, steht unter «Nicht beurteilbar»." : ""}</p>`}
      ${zeilen(mehr)}
      ${typeof o.detail === "function" || typeof SD.o.detail === "function" ? `<button type="button" class="btn td-detail" data-en="detail">Alle Details ansehen</button>` : ""}
      <p class="td-fuss">Nur geprüfte Vergleiche aus gleichmässigen Messungen, keine Diagnose und keine Trainingsvorgabe (${esc(F.VERSIONS.entwicklung || "")}).</p>`,
    typeof o.zurueck === "function" ? () => o.zurueck() : null, pille(sportPille));
    ov.querySelectorAll("[data-en-w]").forEach((b) => (b.onclick = () => { const z = E.ZEITRAEUME.find((x) => x[1] + "" === b.dataset.enW); if (z) { ST.w = z[1]; haupt(); } }));
    ov.querySelectorAll("[data-en-k]").forEach((b) => (b.onclick = () => U.detail(b.dataset.enK)));
    const a = (k, f) => { const e = ov.querySelector(`[data-en="${k}"]`); if (e) e.onclick = f; };
    a("offen", () => U.offen());
    a("pruefen", () => U.pruefen(A.pruefen));
    a("vergleich", () => U.vergleich());
    a("regeln", () => U.regeln());
    a("detail", () => { V59().schliessen(); (SD.o.detail || o.detail)(); });
    const sp = ov.querySelector("[data-en-sport]");
    if (sp) sp.onclick = () => SU.sportWahl({ aktuell: ST.sport || "", zurueck: (k) => { ST.sport = k || ""; haupt(); } });
  };

  /* ------------------------------------------------------------------ Unterblätter der Hauptseite */
  U.offen = function () {
    if (!bereit()) return;
    const E = EN(), F = FK(), R = rechnen(), L = E.liste(R ? R.ergebnisse : []);
    const rows = L.offen.map((r) => ({ titel: E.name(r), sub: E.offenText(r), attr: `data-en-k="${esc(E.schluessel(r))}"` }));
    const ov = unter("entwicklung-offen", `Nicht beurteilbar (${L.offen.length})`, `<p class="td-hinweis">Für diese Kennzahlen gibt es in diesem Vergleich zu wenige vergleichbare Messungen. Tippe eine an, um ihre Messungen zu sehen.</p>
      ${rows.length ? zeilen(rows) : `<p class="td-hinweis">Alle Kennzahlen haben genug Messungen.</p>`}
      <p class="td-fuss">Mindestens ${F.EW.minN} Messungen je Zeitraum (Tests: je 1). Gezählt wird nur, was die Guards zulassen: kein Vorschau-Wert, keine Hitze, keine Höhe, kein unruhiger Puls.</p>`, haupt);
    ov.querySelectorAll("[data-en-k]").forEach((b) => (b.onclick = () => U.detail(b.dataset.enK, { zurueck: () => U.offen() })));
  };
  U.pruefen = function (texte) {
    if (!bereit()) return;
    unter("entwicklung-pruefen", "Als Nächstes prüfen", texte && texte.length
      ? `<div class="sv-erkl">${texte.map((t) => `<p>${esc(t)}</p>`).join("")}</div>`
      : `<p class="td-hinweis">Nichts Dringendes: die Kennzahlen haben genug vergleichbare Messungen.</p>`, haupt);
  };
  U.regeln = function () {
    if (!bereit()) return;
    const F = FK(), dv = (C.D.versions || {}).entwicklung;
    unter("entwicklung-regeln", "So wurde gerechnet", `${absaetze(EN().regeln(F))}
      <p class="td-fuss">Regeln ${esc(F.VERSIONS.entwicklung || "")}, Blöcke ${esc(dv ? (typeof dv === "string" ? dv : dv.v) : "eb-1.0")}, Blatt ${esc(EN().VERSION)}. Der Text entsteht aus festen Regeln (kein Sprachmodell). Keine medizinische Diagnose, keine Trainingsanweisung.</p>`, haupt);
  };

  /** Vergleich ändern: Vorjahr, direkt davor oder frei gewählt (von, bis). Die Auswahl gilt auch für die bisherige Seite. */
  U.vergleich = function (zeigeFrei) {
    if (!bereit()) return;
    const E = EN(), ST = V55().zustand, R = rechnen();
    let ref = zeigeFrei ? "frei" : ST.ref;
    const von = ST.von || (R ? R.R.von : ""), bis = ST.bis || (R ? R.R.bis : "");
    const rows = Object.keys(E.REFERENZEN).map((k) => ({ titel: E.REFERENZEN[k], sub: k === "vorjahr" ? "Wie der Zeitraum, ein Jahr früher" : k === "vorher" ? "Gleich lang, direkt vor dem Zeitraum" : "Eigener Von-bis-Zeitraum", rechts: k === ref ? "✓" : "", attr: `data-en-ref="${k}"` }));
    const ov = unter("entwicklung-vergleich", "Vergleich ändern", `<p class="td-hinweis">Womit sollen die letzten ${ST.w} Wochen verglichen werden?</p><div class="en-wahl">${zeilen(rows)}</div>
      ${ref === "frei" ? `<div class="en-frei"><label>Von <input type="date" data-en-von value="${esc(von)}"></label><label>Bis <input type="date" data-en-bis value="${esc(bis)}"></label>
        <button type="button" class="btn primary" data-en="frei-ok">Übernehmen</button><p class="td-hinweis" data-en-fehler hidden></p></div>` : ""}`, haupt);
    ov.querySelectorAll("[data-en-ref]").forEach((b) => (b.onclick = () => {
      const k = b.dataset.enRef;
      if (k === "frei") { if (ST.ref !== "frei") { ST.ref = "frei"; if (!ST.von || !ST.bis) { ST.von = R ? R.R.von : ""; ST.bis = R ? R.R.bis : ""; } } U.vergleich(true); return; }
      ST.ref = k; haupt();
    }));
    const ok = ov.querySelector('[data-en="frei-ok"]');
    if (ok) ok.onclick = () => {
      const v = ov.querySelector("[data-en-von]").value, b = ov.querySelector("[data-en-bis]").value, f = ov.querySelector("[data-en-fehler]");
      if (!v || !b || v > b) { f.textContent = "Bitte ein Von-Datum und ein Bis-Datum wählen, Von nicht nach Bis."; f.hidden = false; return; }
      ST.ref = "frei"; ST.von = v; ST.bis = b; haupt();
    };
  };

  /* ------------------------------------------------------------------ Detailblatt */
  /** Zeiger auf der Kurve: Maus wählt beim Drücken; Finger erst nach waagrechtem Ziehen (> 5 px) oder beim Tippen – ein senkrechtes Wischen scrollt das Blatt und wählt nichts. */
  function zeiger(box, h) {
    let drag = false, start = null;
    box.addEventListener("pointerdown", (e) => {
      drag = true; start = { x: e.clientX, touch: e.pointerType === "touch", bewegt: false };
      try { box.setPointerCapture(e.pointerId); } catch (err) { /* ohne Capture geht es auch */ }
      if (!start.touch) h.pick(e.clientX);
    });
    box.addEventListener("pointermove", (e) => {
      if (!drag) return;
      if (start && start.touch && !start.bewegt) { if (Math.abs(e.clientX - start.x) < 5) return; start.bewegt = true; }
      h.pick(e.clientX);
    });
    box.addEventListener("pointerup", (e) => { if (drag && start && start.touch && !start.bewegt) h.pick(e.clientX); drag = false; start = null; });
    box.addEventListener("pointercancel", () => { drag = false; start = null; });
    box.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && !(e.key === "Escape" && h.hatAuswahl())) return;   // Esc ohne Auswahl schliesst wie überall das Blatt
      e.preventDefault();
      if (e.key === "Escape") { e.stopPropagation(); h.esc(); return; }
      h.step(e.key === "ArrowLeft" ? -1 : 1);
    });
  }

  U.detail = function (key, o) {
    if (!bereit()) return;
    o = o || {};
    const E = EN(), F = FK(), K = KV(), ST = V55().zustand, R = rechnen();
    const r = R && R.ergebnisse.find((x) => E.schluessel(x) === key);
    if (!r) { haupt(); return; }
    if (SD.key !== key) { SD.sel = null; SD.fokus = null; }
    SD.key = key;
    const zurueck = typeof o.zurueck === "function" ? o.zurueck : haupt;
    const m = (F.EW_METRIKEN && F.EW_METRIKEN[r.metric]) || { unit: r.unit };
    const S = E.STATUS[r.status] || E.STATUS["nicht beurteilbar"];
    const ref = E.REF_KURZ[ST.ref] || "Referenz";
    const alter = R.ergebnisse.filter((x) => x.metric === r.metric && x.sys);
    const sys = r.sys && alter.length > 1;
    const sw = window.SVUI;
    const kzP = () => { const w = r.median ? E.wert(F, r, r.median.P) : null, sp = r.streuung ? r.streuung.P : null, q = (v) => E.wert(F, r, v).text;
      return { name: `${ST.w} Wochen`, sub: `n ${r.n.P}${sp ? ` · mittlere Hälfte ${q(sp[0])}–${q(sp[1])}` : ""}`, gross: w ? w.text : "–", einheit: w ? w.einheit : "", aktiv: SD.fokus === "an", farbe: "--accent", attr: 'data-en-f="an"' }; };
    const kzR = () => { const w = r.median ? E.wert(F, r, r.median.R) : null, sp = r.streuung ? r.streuung.R : null, q = (v) => E.wert(F, r, v).text;
      return { name: ref, sub: `n ${r.n.R}${sp ? ` · mittlere Hälfte ${q(sp[0])}–${q(sp[1])}` : ""}`, gross: w ? w.text : "–", einheit: w ? w.einheit : "", aktiv: SD.fokus === "ref", farbe: "--muted", attr: 'data-en-f="ref"' }; };
    const diffZeile = () => {
      if (!r.median) return "";
      const d = E.diff(F, r, r.diff), lo = E.diff(F, r, r.ci90[0]).text, hi = E.diff(F, r, r.ci90[1]).text;
      return `<div class="en-diff"><b class="en-dn">Unterschied</b><small>90-%-Intervall ${esc(lo)} bis ${esc(hi)}</small><span class="en-dw"><b>${esc(d.text)}</b><i>${esc(d.einheit)}</i></span></div>`;
    };
    const ov = unter("entwicklung-detail", E.name(r), `<p class="ab-chiprow">${AB().chip(S.wort, S.ton)}${r.vorlaeufig ? AB().chip("vorläufig", "muted") : ""}</p>
      <div class="en-zeit"><small>${esc(zeitText(R.P))}</small><small>Vergleich: ${esc(ref)}, ${esc(zeitText(R.R))}</small></div>
      ${AB().seg(E.KURVEN.map((k) => [k[0], k[0]]), SD.kurve, { attr: "data-en-kz", label: "Zeitraum der Kurve" })}
      <div data-en-kz-liste></div>
      <div class="en-plot" data-en-plot tabindex="0"></div>
      <div class="en-leg" aria-hidden="true"><span><i class="kv-leg kv-leg-an"></i>${esc(E.zeitraumName(ST.w))}</span><span><i class="kv-leg kv-leg-ref"></i>${esc(ref)}</span><span><i class="kv-leg kv-leg-hohl"></i>zählt nicht</span></div>
      <div class="en-auswahl" data-en-auswahl aria-live="polite"></div>
      ${zeilen([{ titel: "Je Jahr", sub: "Median und Streuung je Kalenderjahr", attr: 'data-en="jahre"' }, { titel: "So wurde gerechnet", sub: "Quelle und Regeln dieser Kennzahl", attr: 'data-en="rechnung"' }])}
      ${typeof SD.o.detail === "function" ? `<button type="button" class="btn td-detail" data-en="alt">Alle Details ansehen</button>` : ""}
      <p class="td-fuss">${esc((E.rechnung(F, r)[0] || [])[1] || "")}</p>`, zurueck, pille(""));
    const kzBox = ov.querySelector("[data-en-kz-liste]"), plot = ov.querySelector("[data-en-plot]"), info = ov.querySelector("[data-en-auswahl]"), slot = ov.querySelector("[data-en-slot]");
    const fenster = E.fenster(F, heute(), SD.kurve, r.alle), reihe = E.reihe(F, r, fenster), med = E.sichtbar(E.mediane(r), fenster), skala = E.skala(reihe, med);
    const lage = K.lage({ von: fenster.von, bis: fenster.bis, skala, punkte: reihe.punkte }), pts = lage.pts;
    const fmt = E.achsText(F, r, skala), letzter = E.letzter(F, r, reihe);

    function kzMalen() {
      kzBox.innerHTML = AB().kz([kzP(), kzR()]) + diffZeile();
      kzBox.querySelectorAll("[data-en-f]").forEach((b) => (b.onclick = () => { SD.fokus = SD.fokus === b.dataset.enF ? null : b.dataset.enF; kzMalen(); malen(); }));
    }
    function malen() {
      if (!pts.length) { plot.innerHTML = `<p class="td-hinweis">In diesem Zeitraum gibt es keine Messung dieser Kennzahl.</p>`; plot.removeAttribute("tabindex"); info.innerHTML = ""; return; }
      const sel = SD.sel != null && pts[SD.sel] ? pts[SD.sel] : null;
      plot.innerHTML = K.svg({ von: fenster.von, bis: fenster.bis, skala, fmt, linie: reihe.linie, punkte: reihe.punkte, hlinien: med, marke: sel && letzter ? Object.assign({}, letzter, { text: "" }) : letzter, sel: sel ? { iso: sel.iso, v: sel.v } : null, fokus: SD.fokus,
        aria: `${E.name(r)} über die Zeit, ${pts.length} Messungen; ziehen oder Pfeiltasten wählt eine Messung` });
      if (sel) { const a = E.auswahl(F, r, sel.p); info.innerHTML = `<div class="en-karte"><b>${esc(a.titel)}</b><span class="en-wert">${esc(a.wert.text)}<i>${esc(a.wert.einheit)}</i>${a.bei ? `<small>${esc(a.bei)}</small>` : ""}</span><small>${esc(a.zaehlt)}${a.teile ? " · " + esc(a.teile) : ""}</small></div>`; }
      else info.innerHTML = `<p class="td-hinweis">Tippe auf die Kurve oder zieh darüber: Datum, Wert und ob die Messung im Vergleich zählt.</p>`;
    }
    function fussSetzen() {
      if (SD.sel != null) { slot.innerHTML = `<button type="button" class="btn primary sv-pille" data-en-reset>Auswahl zurücksetzen</button>`; slot.querySelector("[data-en-reset]").onclick = () => auswahl(null); return; }
      slot.innerHTML = sys && sw ? `<button type="button" class="btn primary sv-pille" data-en-sys aria-label="Gerätesystem wählen: ${esc(E.sysText(r.sys))}"><span>${esc(E.sysText(r.sys))}</span>${V6().icon("regler", 18)}</button>` : "";
      const b = slot.querySelector("[data-en-sys]"); if (b) b.onclick = () => U.system(r, alter, o);
    }
    function auswahl(i) { SD.sel = i; malen(); fussSetzen(); }
    kzMalen(); malen(); fussSetzen();
    if (pts.length) zeiger(plot, {
      pick: (x) => { const rect = plot.querySelector("svg").getBoundingClientRect(), f = K.anteilAusX(rect, lage.M, x), i = K.naechster(pts, f); if (i != null && i !== SD.sel) auswahl(i); },
      step: (d) => { const j = Math.max(0, Math.min(pts.length - 1, (SD.sel != null ? SD.sel : d < 0 ? pts.length : -1) + d)); auswahl(j); },
      esc: () => auswahl(null), hatAuswahl: () => SD.sel != null,
    });
    ov.querySelectorAll("[data-en-kz]").forEach((b) => (b.onclick = () => { SD.kurve = b.dataset.enKz; SD.sel = null; U.detail(key, o); }));
    const a = (k, f) => { const e = ov.querySelector(`[data-en="${k}"]`); if (e) e.onclick = f; };
    a("jahre", () => U.jahre(r, () => U.detail(key, o)));
    a("rechnung", () => U.rechnung(r, () => U.detail(key, o)));
    a("alt", () => { V59().schliessen(); SD.o.detail(); });
  };

  /** Gerätesystem wählen (Rolle, Rennrad, MTB): dieselbe Kennzahl, anderes System. */
  U.system = function (r, alter, o) {
    if (!bereit()) return;
    const E = EN(), rows = alter.map((x) => ({ titel: E.sysText(x.sys), sub: x.status === "nicht beurteilbar" ? E.offenText(x) : `${E.STATUS[x.status].wort} · n ${x.n.P} gegen ${x.n.R}`, rechts: x.sys === r.sys ? "✓" : "", attr: `data-en-s="${esc(E.schluessel(x))}"` }));
    const ov = unter("entwicklung-system", "Gerätesystem", `<p class="td-hinweis">Die Systeme werden nie gemischt: jedes hat seine eigenen Messungen.</p><div class="en-wahl">${zeilen(rows)}</div>`, () => U.detail(E.schluessel(r), o));
    ov.querySelectorAll("[data-en-s]").forEach((b) => (b.onclick = () => { SD.sel = null; U.detail(b.dataset.enS, o); }));
  };

  U.jahre = function (r, zurueck) {
    if (!bereit()) return;
    const E = EN(), F = FK(), J = E.jahre(F, r), q = (v) => E.wert(F, r, v).text;
    const kz = AB().kz(J.map((j) => ({ name: j.jahr, sub: `n ${j.n}${j.q25 != null ? ` · mittlere Hälfte ${q(j.q25)}–${q(j.q75)}` : ""}`, gross: q(j.median), einheit: E.wert(F, r, j.median).einheit })));
    unter("entwicklung-jahre", "Je Jahr", `<p class="td-hinweis">${esc(E.name(r))}: Median aller Messungen je Kalenderjahr. Jahre sind nur innerhalb einer Zeile vergleichbar; ob ein Unterschied gesichert ist, sagt der Vergleich im Blatt davor.</p>
      ${J.length ? kz : `<p class="td-hinweis">Noch keine Messungen.</p>`}`, zurueck);
  };
  U.rechnung = function (r, zurueck) {
    if (!bereit()) return;
    unter("entwicklung-rechnung", "So wurde gerechnet", `${absaetze(EN().rechnung(FK(), r))}<p class="td-fuss">Regeln ${esc(FK().VERSIONS.entwicklung || "")}, Blatt ${esc(EN().VERSION)}.</p>`, zurueck);
  };
})();
