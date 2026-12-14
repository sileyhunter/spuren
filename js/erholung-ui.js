/* V9.99.36 erholung-blatt-1.0 – Blätter «Erholung» und «Monitoring» (Silas 11.12.2026: «du kannst weitermachen», Etappe 9; Entscheidungen 2, 4, 16 und 17 aus `claude/entscheidungen-enduco-10-12-analyse.md`; Aufbau nach den enduco-Bildern, eigene Worte).
   Erholung (Variante B, Graf wie bei WHOOP): Zeitraum 7T/28T/90T, Kopf mit Zahl, Wort und Satz, darunter der Graf – Erholung als graue Linie mit hohlen Punkten in der Farbe der Zone und mit Prozentwert,
   Belastung als blaue Balken (links 0–21), rechts die Skala 0/33/66/100 in Zonenfarben, der gewählte Tag als Band – und fünf Kennzahlzeilen (Erholung, Schlaf, Belastung, HRV, Ruhepuls), die die Reihe im Graf wählen.
   Monitoring (Variante B): Fitness (Fläche) und Ermüdung (Linie) oben, Form als Balken unten, gemeinsames Fadenkreuz, Zeitraum 1M/3M/6M/1J mit Pfeilen. Alles eigenes SVG, kein Chart.js, läuft auch offline.
   «Alle Details ansehen» führt zur bisherigen Seite «Belastung und Erholung» (Ringe, Anstieg der Belastung, Bereitschaft im Verlauf, Gefühl, Konstanz), damit nichts verloren geht.
   Rechnung: js/erholung.js. Nur Darstellung: nichts davon ändert Plan, Ampel oder Daten. Farben nur über Variablen (css/v6.css, V9.99.36); die WHOOP-Farben kommen wie bisher aus FK.WHOOP. */
(function () {
  "use strict";
  const U = (window.ERUI = window.ERUI || {});
  const UI = () => window.V5UI, ER = () => window.ER, AB = () => window.AB, V6 = () => window.V6, V59 = () => window.V59, FK = () => window.FK;
  const isNum = (x) => typeof x === "number" && isFinite(x);
  let C = null;
  const bereit = () => { C = UI() && UI().C; return !!(C && C.D && ER() && AB() && FK() && V6() && V59() && window.ZEIT); };
  const heute = () => C.iso(C.today);
  const esc = (s) => AB().esc(s);
  const zahl = (v, n) => AB().zahl(v, n);
  const std = (h) => window.ZEIT.std(h);
  const pfeil = () => V6().icon("zurueck", 16);
  const zeilen = (z) => AB().zeilen(z, pfeil());
  const whoop = () => { const W = FK().WHOOP; return `--wh-gruen:${W.gruen};--wh-gelb:${W.gelb};--wh-rot:${W.rot};--wh-schlaf:${W.schlaf};--wh-belastung:${W.belastung}`; };
  const SE = { zr: "7T", sel: null, fokus: null, o: {} };               // Erholung: bleibt beim Wechsel zwischen den Blättern erhalten
  const SM = { zr: "3M", versatz: 0, sel: null, fokus: null, o: {} };   // Monitoring
  const r1 = (v) => v.toFixed(1);

  /** Blatt mit Titel, Inhalt und Zurück-Knopf; zurueckFn nur, wenn das Blatt nicht einfach schliessen soll. */
  function unter(art, titel, inner, zurueckFn, fuss) {
    const ov = V59().blatt(art, `<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">${esc(titel)}</h2></div>
      <div class="td-wrap ab-wrap er-wrap" style="${whoop()}">${inner}</div>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${V6().icon("zurueck", 22)}</button>${fuss || ""}</div>`);
    if (ov && typeof zurueckFn === "function") { const z = ov.querySelector(".btn-zurueck"); if (z) z.onclick = zurueckFn; }
    return ov;
  }
  const pille = (a) => `<span class="sv-fuss-slot" data-er-slot>${a || ""}</span>`;
  const resetPille = () => `<button type="button" class="btn primary sv-pille" data-er-reset>Auswahl zurücksetzen</button>`;
  /** Zeiger auf der Fläche → Index des Tags (x in Pixeln der Seite; box = Element mit dem SVG; vb = Zeichenfläche des SVG). */
  const indexAus = (box, vb, n, clientX) => { const r = box.getBoundingClientRect(); if (!(r.width > 0)) return null; const vx = ((clientX - r.left) / r.width) * vb.w; return ER().naechster(n, (vx - vb.x0) / (vb.x1 - vb.x0)); };
  /** Zeiger und Tasten auf einer Fläche: pick(i) wählt einen Tag, step(±1) geht zum Nachbartag, esc() hebt die Auswahl auf (nur wenn eine besteht). */
  function zeiger(box, vb, n, h) {
    let drag = false, start = null;
    const setze = (x) => { const i = indexAus(box, vb, n, x); if (i != null) h.pick(i); };
    // Maus: wählt schon beim Drücken. Finger: erst beim waagrechten Ziehen oder beim Loslassen nach einem Tipp – ein senkrechtes Wischen über den Grafen scrollt das Blatt (der Browser bricht den Zeiger ab) und wählt nichts.
    box.addEventListener("pointerdown", (e) => {
      drag = true; start = { x: e.clientX, touch: e.pointerType === "touch", bewegt: false };
      try { box.setPointerCapture(e.pointerId); } catch (err) { /* ohne Capture geht es auch */ }
      if (!start.touch) setze(e.clientX);
    });
    box.addEventListener("pointermove", (e) => {
      if (!drag) return;
      if (start && start.touch && !start.bewegt) { if (Math.abs(e.clientX - start.x) < 5) return; start.bewegt = true; }
      setze(e.clientX);
    });
    box.addEventListener("pointerup", (e) => { if (drag && start && start.touch && !start.bewegt) setze(e.clientX); drag = false; start = null; });
    box.addEventListener("pointercancel", () => { drag = false; start = null; });
    box.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && !(e.key === "Escape" && h.hatAuswahl())) return;   // Esc ohne Auswahl schliesst wie überall das Blatt
      e.preventDefault();
      if (e.key === "Escape") { e.stopPropagation(); h.esc(); return; }
      h.step(e.key === "ArrowLeft" ? -1 : 1);
    });
  }
  const textAnker = (i, k) => (i === 0 ? "start" : i === k - 1 ? "end" : "middle");

  /* ------------------------------------------------------------------ Erholung */
  const VB = { w: 340, h: 210, x0: 30, x1: 300, y0: 22, y1: 166 };
  const zoneVar = (v) => (v < 34 ? "--wh-rot" : v < 67 ? "--wh-gelb" : "--wh-gruen");

  /** Graf mit Erholung (Linie), Belastung (Balken) und Schlaf (dünn); fokus «erholung» | «schlaf» | «belastung» stellt eine Reihe nach vorn. */
  function grafSVG(T, selI, fokus) {
    const G = ER().graf(FK(), T), n = G.n, kompakt = n > 7, dicht = n > 28;
    const px = (f) => VB.x0 + f * (VB.x1 - VB.x0), py = (f) => VB.y1 - f * (VB.y1 - VB.y0), slot = (VB.x1 - VB.x0) / n;
    const dim = (k) => !!fokus && fokus !== k, beschr = !kompakt;
    const gitter = G.rechts.map((t) => `<line class="er-g" x1="${VB.x0}" x2="${VB.x1}" y1="${r1(py(t.f))}" y2="${r1(py(t.f))}"/>`).join("")
      + G.links.map((t) => `<text class="er-yl" x="${VB.x0 - 6}" y="${r1(py(t.f) + 4)}" text-anchor="end">${t.v}</text>`).join("")
      + G.rechts.map((t) => `<text class="er-yr" style="fill:var(${zoneVar(t.v)})" x="${VB.x1 + 6}" y="${r1(py(t.f) + 4)}">${t.v}%</text>`).join("");
    const s = G.spalten[selI], bw = Math.max(1.5, slot * (dicht ? 0.7 : kompakt ? 0.55 : 0.6));
    const band = s ? `<rect class="er-sel" x="${r1(px(s.fx) - slot * 0.44)}" y="${VB.y0 - 16}" width="${r1(slot * 0.88)}" height="${VB.h - VB.y0 + 8}" rx="9"/>` : "";
    const balken = G.spalten.filter((c) => c.strain != null && c.strain > 0).map((c) => `<rect class="er-bar${dim("belastung") ? " er-dim" : ""}" x="${r1(px(c.fx) - bw / 2)}" y="${r1(py(c.strain))}" width="${r1(bw)}" height="${r1(VB.y1 - py(c.strain))}" rx="${bw > 6 ? 3 : 1}"/>`).join("");
    const lin = (werte, klasse) => ER().stuecke(werte).map((st) => `<path class="${klasse}" d="${ER().pfad(st.map(({ i, v }) => ({ x: px(G.spalten[i].fx), y: py(v) })), false)}"/>`).join("");
    const schlaf = lin(G.spalten.map((c) => c.schlaf), `er-schlaf${fokus === "schlaf" ? " er-vorn" : dim("schlaf") ? " er-dim" : ""}`)
      + (fokus === "schlaf" ? G.spalten.filter((c) => c.schlaf != null).map((c) => `<circle class="er-spkt" cx="${r1(px(c.fx))}" cy="${r1(py(c.schlaf))}" r="${kompakt ? 2 : 3.5}"/>`).join("") : "");
    const erh = lin(G.spalten.map((c) => c.erh), `er-erh${fokus === "erholung" ? " er-vorn" : dim("erholung") ? " er-dim" : ""}`);
    const punkte = G.spalten.filter((c) => c.erh != null).map((c) => `<circle class="er-pkt${dim("erholung") ? " er-dim" : ""}" style="${dicht ? "fill" : "stroke"}:var(${ER().ZONEN_VAR[c.zone] || "--muted"})" cx="${r1(px(c.fx))}" cy="${r1(py(c.erh))}" r="${dicht ? 1.8 : kompakt ? 3 : 5}"/>`).join("");
    // Werte an den Punkten (nur bei 7 Tagen): die Seite des Textes so wählen, dass nichts überdeckt wird
    let werte = "";
    if (beschr) {
      const yE = G.spalten.map((c) => (c.erh == null ? null : py(c.erh))), yB = G.spalten.map((c) => (c.strain == null ? null : py(c.strain)));
      const S = FK().labelSeiten(yE, yB, { h: 12, d: 14, r: 6, oben: 6, unten: VB.y1 + 6 });
      werte = G.spalten.map((c, i) => {
        let t = "";
        if (c.erh != null && !dim("erholung") && fokus !== "schlaf") t += `<text class="er-wert" style="fill:var(${ER().ZONEN_VAR[c.zone]})" x="${r1(px(c.fx))}" y="${r1(yE[i] + (S.e[i] === "oben" ? -10 : 17))}">${c.erhWert}%</text>`;
        if (c.strain != null && !dim("belastung") && fokus !== "schlaf") {
          const innen = S.b[i] !== "oben" && VB.y1 - yB[i] >= 24;   // in den Balken nur, wenn er hoch genug ist (Schrift hell auf Blau); sonst darüber
          t += `<text class="er-wert${innen ? " er-wert-in" : ""}" ${innen ? "" : 'style="fill:var(--wh-belastung)" '}x="${r1(px(c.fx))}" y="${r1(yB[i] + (innen ? 17 : -10))}">${zahl(c.strainWert, 1)}</text>`;
        }
        if (fokus === "schlaf" && c.schlaf != null) t += `<text class="er-wert" style="fill:var(--wh-schlaf)" x="${r1(px(c.fx))}" y="${r1(py(c.schlaf) - 9)}">${c.schlafWert}%</text>`;
        return t;
      }).join("");
    }
    const ax = G.achse.map((a, k) => `<text class="er-xl${a.i === selI ? " er-xl-an" : ""}" x="${r1(px(a.fx))}" y="${VB.y1 + 18}" text-anchor="${kompakt ? textAnker(k, G.achse.length) : "middle"}">${a.zeilen.map((z, j) => `<tspan x="${r1(px(a.fx))}" dy="${j ? 14 : 0}">${esc(z)}</tspan>`).join("")}</text>`).join("");
    const aria = `Erholung, Schlaf und Belastung der letzten ${n} Tage; ziehen oder Pfeiltasten wählt einen Tag`;
    return `<svg class="er-svg" viewBox="0 0 ${VB.w} ${VB.h}" role="img" aria-label="${esc(aria)}">${band}${gitter}${balken}${schlaf}${erh}${punkte}${werte}${ax}</svg>`;
  }

  /** Graf für HRV oder Ruhepuls: Linie der Morgenwerte vor dem Band «dein Normal» (Mittel ± 1 Streuung der 60 Tage davor). */
  function refSVG(T, selI, R) {
    const n = T.length, kompakt = n > 7, G = ER().graf(FK(), T), t = R.ticks, px = (f) => VB.x0 + f * (VB.x1 - VB.x0), slot = (VB.x1 - VB.x0) / n;
    const py = (v) => VB.y1 - ((v - t.min) / (t.max - t.min)) * (VB.y1 - VB.y0), fx = (i) => (i + 0.5) / n;
    const fmtT = (v) => zahl(v, R.art === "hrv" ? 0 : 0);
    const gitter = t.schritte.map((v) => `<line class="er-g" x1="${VB.x0}" x2="${VB.x1}" y1="${r1(py(v))}" y2="${r1(py(v))}"/><text class="er-yr" x="${VB.x1 + 6}" y="${r1(py(v) + 4)}">${esc(fmtT(v))}</text>`).join("");
    const bandStuecke = ER().stuecke(R.punkte.map((p) => (p.lo != null && p.hi != null ? 1 : null)));
    const band = bandStuecke.map((st) => { const o = st.map(({ i }) => ({ x: px(fx(i)), y: py(R.punkte[i].hi) })), u = st.map(({ i }) => ({ x: px(fx(i)), y: py(R.punkte[i].lo) })).reverse();
      return `<path class="er-refband" d="${ER().pfad(o, false)} ${ER().pfad(u, false).replace(/^M/, "L")} Z"/>`; }).join("");
    const lin = ER().stuecke(R.punkte.map((p) => p.v)).map((st) => `<path class="er-refl" d="${ER().pfad(st.map(({ i, v }) => ({ x: px(fx(i)), y: py(v) })), false)}"/>`).join("");
    const pkt = R.punkte.filter((p) => p.v != null).map((p) => `<circle class="er-refp${p.i === selI ? " er-refp-an" : ""}" cx="${r1(px(fx(p.i)))}" cy="${r1(py(p.v))}" r="${p.i === selI ? 5 : n > 28 ? 1.6 : kompakt ? 2.6 : 4}"/>`).join("");
    const s = R.punkte[selI], wert = s && s.v != null ? `<text class="er-wert" x="${r1(px(fx(selI)))}" y="${r1(py(s.v) - 11)}">${esc(zahl(s.v, 0))}</text>` : "";
    const sel = s ? `<rect class="er-sel" x="${r1(px(fx(selI)) - slot * 0.44)}" y="${VB.y0 - 16}" width="${r1(slot * 0.88)}" height="${VB.h - VB.y0 + 8}" rx="9"/>` : "";
    const ax = G.achse.map((a, k) => `<text class="er-xl${a.i === selI ? " er-xl-an" : ""}" x="${r1(px(a.fx))}" y="${VB.y1 + 18}" text-anchor="${kompakt ? textAnker(k, G.achse.length) : "middle"}">${a.zeilen.map((z, j) => `<tspan x="${r1(px(a.fx))}" dy="${j ? 14 : 0}">${esc(z)}</tspan>`).join("")}</text>`).join("");
    return `<svg class="er-svg" viewBox="0 0 ${VB.w} ${VB.h}" role="img" aria-label="${R.art === "hrv" ? "HRV" : "Ruhepuls"} der letzten ${n} Tage mit dem Band deines Normals; ziehen oder Pfeiltasten wählt einen Tag">${sel}${gitter}${band}${lin}${pkt}${wert}${ax}</svg>`;
  }

  U.blatt = function (o) {
    if (!bereit()) return;
    o = o || {};
    if (!o.behalten) { SE.sel = null; SE.fokus = o.fokus && ["erholung", "schlaf", "belastung", "hrv", "rhr"].includes(o.fokus) ? o.fokus : null; SE.o = o; }
    const zr = ER().zeitraum(ER().ZEITRAEUME, SE.zr), n = zr[1], D = C.D;
    SE.zr = zr[0];
    const Rk = ER().reihe(FK(), D, heute(), n), T = Rk.T;
    const idx = (d) => T.findIndex((x) => x.date === d);
    const selI = () => { const i = SE.sel ? idx(SE.sel) : -1; if (i < 0) SE.sel = null; return i < 0 ? T.length - 1 : i; };
    const teil = FK().tagLaeuft(D) && T[T.length - 1].date === heute();
    const fmt = (v, k) => zahl(v, k);
    const ov = unter("erholung", "Erholung", `${AB().seg(ER().ZEITRAEUME.map((z) => [z[0], z[0]]), SE.zr, { attr: "data-er-zr", label: "Zeitraum" })}
      <div data-er-kopf></div><div class="er-plot" data-er-graf tabindex="0"></div><div data-er-kz></div>
      ${zeilen([
        { titel: `Die letzten ${n} Tage`, sub: "Erholung, Schlaf und Belastung je Tag", rechts: String(n), attr: 'data-er="tage"' },
        { titel: "Monitoring", sub: "Fitness, Ermüdung und Form", attr: 'data-er="monitoring"' },
        { titel: "So wird gerechnet", sub: "Herkunft der Werte und Farben", attr: 'data-er="info"' },
      ])}
      ${typeof SE.o.detail === "function" ? `<button type="button" class="btn td-detail" data-er="detail">Alle Details ansehen</button>` : ""}
      <p class="td-fuss">Erholung: HRV und Ruhepuls des Morgens gegen deine eigenen 60 Tage. Kein medizinisches Mass.</p>`, null, pille(""));
    const slot = ov.querySelector("[data-er-slot]"), kopf = ov.querySelector("[data-er-kopf]"), graf = ov.querySelector("[data-er-graf]"), kz = ov.querySelector("[data-er-kz]");

    function kopfHTML() {
      const x = T[selI()], k = ER().kopf(FK(), x), s = FK().standAlter ? FK().standAlter(D, new Date()) : null;
      const tag = SE.sel ? ER().datumLang(SE.sel) : Rk.istHeute ? `Heute, ${ER().datumLang(Rk.tag, false)}` : `Stand ${ER().datumLang(Rk.tag)} – die Morgenwerte von heute fehlen noch`;
      const satz = k.wert != null ? k.satz.replace(/^[^:]+:\s*/, "") : k.satz;
      return `<p class="ab-zeitzeile er-stand"><span class="td-zeit">${esc(tag)}${s ? `<small class="rg-stand" data-stand="1">${esc(FK().standText(s, true))}</small>` : ""}</span></p>
        <div class="er-ampel" style="--erc:var(${k.zone ? ER().ZONEN_VAR[k.zone] : "--line-2"})"><span class="er-zahl"><b>${k.wert != null ? k.wert : "–"}</b>${k.wert != null ? "<small>%</small>" : ""}</span>
          <span class="er-text"><b class="er-wort">${esc(k.wort)}</b><span class="er-satz">${esc(satz)}</span></span></div>`;
    }
    function grafHTML() {
      const i = selI();
      if (SE.fokus === "hrv" || SE.fokus === "rhr") {
        const R = ER().referenz(FK(), D, T, SE.fokus);
        if (R) return refSVG(T, i, R) + `<p class="td-fuss er-bildtext">${SE.fokus === "hrv" ? "HRV in ms" : "Ruhepuls in bpm"} · grau hinterlegt: dein Normal der 60 Tage davor</p>`;
        return `<p class="td-hinweis">Für ${SE.fokus === "hrv" ? "die HRV" : "den Ruhepuls"} gibt es in diesem Zeitraum keine Werte.</p>`;
      }
      return grafSVG(T, i, SE.fokus);
    }
    function kzHTML() {
      const rows = ER().zeilen(FK(), T[selI()], { fmt, std, teil: teil && selI() === T.length - 1 });
      return AB().kz(rows.map((z) => ({ name: z.name, sub: z.sub, gross: z.gross, einheit: z.einheit, aktiv: SE.fokus === z.k, farbe: z.farbe, attr: `data-er-k="${z.k}"` })));
    }
    function fussSetzen() {
      slot.innerHTML = SE.sel ? resetPille() : "";
      const b = slot.querySelector("[data-er-reset]"); if (b) b.onclick = () => auswahl(null);
    }
    function bindKz() {
      kz.querySelectorAll("[data-er-k]").forEach((b) => (b.onclick = () => { SE.fokus = SE.fokus === b.dataset.erK ? null : b.dataset.erK; graf.innerHTML = grafHTML(); kz.innerHTML = kzHTML(); bindKz(); }));
    }
    function auswahl(i) {
      SE.sel = i == null ? null : T[i].date;
      kopf.innerHTML = kopfHTML(); graf.innerHTML = grafHTML(); kz.innerHTML = kzHTML(); bindKz(); fussSetzen();
    }
    kopf.innerHTML = kopfHTML(); graf.innerHTML = grafHTML(); kz.innerHTML = kzHTML(); bindKz(); fussSetzen();
    zeiger(graf, VB, T.length, {
      pick: (i) => { if (i !== selI() || !SE.sel) auswahl(i); },
      step: (d) => { const j = Math.max(0, Math.min(T.length - 1, selI() + d)); auswahl(j); },
      esc: () => auswahl(null), hatAuswahl: () => !!SE.sel,
    });
    ov.querySelectorAll("[data-er-zr]").forEach((b) => (b.onclick = () => { SE.zr = b.dataset.erZr; SE.sel = null; U.blatt(Object.assign({}, SE.o, { behalten: true })); }));
    const haupt = () => U.blatt(Object.assign({}, SE.o, { behalten: true }));
    const a = (k, f) => { const e = ov.querySelector(`[data-er="${k}"]`); if (e) e.onclick = f; };
    a("tage", () => U.tage(haupt));
    a("monitoring", () => U.monitoring({ zurueck: haupt, detail: SE.o.detailMon }));
    a("info", () => U.info(haupt));
    a("detail", () => { V59().schliessen(); SE.o.detail(); });
  };

  /** Liste der Tage des gewählten Zeitraums, neuester oben; antippen wählt den Tag im Graf. */
  U.tage = function (zurueck) {
    if (!bereit()) return;
    const n = ER().zeitraum(ER().ZEITRAEUME, SE.zr)[1], Rk = ER().reihe(FK(), C.D, heute(), n), Z = ER().tage(FK(), Rk.T, heute());
    const zeile = (z) => {
      const teile = [z.erholung != null ? `Erholung ${z.erholung} %` : "Erholung –", z.schlaf != null ? `Schlaf ${z.schlaf} %` : "Schlaf –", z.offen ? "Belastung offen" : z.strain != null ? `Belastung ${zahl(z.strain, 1)}` : "Belastung –"];
      return { titel: `${ER().datumLang(z.date, false)}${z.bezug ? " · " + z.bezug : ""}`, sub: teile.join(" · "), rechts: z.erholung != null ? `${z.erholung} %` : "", attr: `data-er-d="${esc(z.date)}"` };
    };
    const ov = unter("erholung-tage", `Die letzten ${n} Tage`, `<p class="td-hinweis">Tag antippen: der Graf zeigt ihn.</p>${zeilen(Z.map(zeile))}`, zurueck);
    ov.querySelectorAll("[data-er-d]").forEach((b) => (b.onclick = () => { SE.sel = b.dataset.erD; U.blatt(Object.assign({}, SE.o, { behalten: true })); }));
  };

  U.info = function (zurueck) {
    if (!bereit()) return;
    const F = FK(), V = F.VERSIONS || {};
    const abs = [
      ["Erholung", "HRV und Ruhepuls dieses Morgens gegen deine eigenen 60 Tage davor (mindestens 14 Werte). 50 % ist ein für dich typischer Morgen, 84 % eine Standardabweichung besser. Grün ab 67 %, gelb 34 bis 66 %, rot bis 33 %."],
      ["Schlaf", "Der Garmin-Schlafwert der Nacht, die an diesem Tag endet. Fehlt die Nacht, bleibt der Tag leer; es wird nie eine andere Nacht eingesetzt."],
      ["Belastung", "Die Skala von 0 bis 21 ist die von WHOOP (leicht bis 9,9, mittel 10 bis 13,9, hoch 14 bis 17,9, maximal ab 18), die Rechnung ist deine eigene: Tageslast gegen deine Fitness am Vortag. 10,5 heisst, die Tageslast ist so gross wie deine Fitness. Zur Tageslast zählen die Einheiten und der Puls des Bands ausserhalb der Einheiten; ein Tag, dessen Einheiten noch nicht eingespielt sind, bleibt offen."],
      ["HRV und Ruhepuls", "Das graue Band im Graf zeigt dein Normal: Mittel plus und minus eine Streuung der 60 Tage davor."],
      ["Grenzen", "Ein Trendmodell aus deinen eigenen Werten, kein medizinisches Mass und keine Trainingsvorgabe. Schritte und aktive Kilokalorien (Alltag) fliessen nicht in Belastung, Fitness, Form oder Ampel ein; du findest sie auf der bisherigen Seite unter «Alle Details ansehen»."],
    ];
    unter("erholung-info", "So wird gerechnet", `<div class="sv-erkl">${abs.map(([t, p]) => `<h3>${esc(t)}</h3><p>${esc(p)}</p>`).join("")}
      <p class="sv-fuss">Regeln: ${esc([V.ringe, V.ringe_tage, V.ringe_farben, V.ringe_graf, V.belastung_skala].filter(Boolean).join(", "))} · Blatt ${esc(ER().VERSION)}.</p></div>`, zurueck);
  };

  /* ------------------------------------------------------------------ Monitoring */
  /* V9.99.68 monitoring-enduco-1.0: Zeichenfläche so breit wie das Blatt (enduco-Bild IMG_9765: Grafik fast bis an den Rand, Skala rechts, gestrichelter Rahmen); Zahlen in Pixeln des Telefons (393 Punkte) */
  const MV = { w: 357, h: 245, x0: 4, x1: 326, ta: 6, tb: 133, ba: 152, bb: 212 };
  function monSVG(R, G, selI, markieren) {
    const n = G.n, px = (f) => MV.x0 + f * (MV.x1 - MV.x0), slot = (MV.x1 - MV.x0) / n;
    const pyo = (f) => MV.tb - f * (MV.tb - MV.ta), pyu = (f) => MV.bb - f * (MV.bb - MV.ba);
    const gOben = G.oben.schritte.map((v) => { const f = (v - G.oben.min) / (G.oben.max - G.oben.min); return `<line class="er-g" x1="${MV.x0}" x2="${MV.x1}" y1="${r1(pyo(f))}" y2="${r1(pyo(f))}"/><text class="er-yr" x="${MV.x1 + 6}" y="${r1(pyo(f) + 4)}">${esc(zahl(v, 0))}</text>`; }).join("");
    const gUnten = G.unten.schritte.map((v) => { const f = (v - G.unten.min) / (G.unten.max - G.unten.min); return `<line class="${v === 0 ? "er-null" : "er-g"}" x1="${MV.x0}" x2="${MV.x1}" y1="${r1(pyu(f))}" y2="${r1(pyu(f))}"/><text class="er-yr" x="${MV.x1 + 6}" y="${r1(pyu(f) + 4)}">${esc(zahl(v, 0))}</text>`; }).join("");
    const gV = [MV.x0, ...G.achse.map((a) => px(a.fx)), MV.x1].filter((x, i, l) => l.indexOf(x) === i).map((x) => `<line class="er-g er-gv" x1="${r1(x)}" x2="${r1(x)}" y1="${MV.ta}" y2="${MV.bb}"/>`).join("");
    const vertikal = (arr) => ER().stuecke(arr.map((p) => (p ? p.v : null))).map((st) => st.map(({ i }) => ({ x: px(arr[i].fx), y: pyo(arr[i].f) })));
    const flaeche = vertikal(G.fit).map((pts) => `<path class="er-fl" d="${ER().pfad(pts, true)} L${r1(pts[pts.length - 1].x)},${MV.tb} L${r1(pts[0].x)},${MV.tb} Z"/>`).join("");
    const fitL = vertikal(G.fit).map((pts) => `<path class="er-m-fit er-s-fit" d="${ER().pfad(pts, true)}"/>`).join("");
    const ermL = vertikal(G.erm).map((pts) => `<path class="er-m-erm er-s-erm" d="${ER().pfad(pts, true)}"/>`).join("");
    const bw = Math.max(0.8, slot * 0.72);
    const bars = G.form.filter(Boolean).map((p) => { const y = pyu(p.f), y0 = pyu(p.f0); return `<rect class="er-m-form er-s-form${p.v < 0 ? " er-neg" : ""}" x="${r1(px(p.fx) - bw / 2)}" y="${r1(Math.min(y, y0))}" width="${r1(bw)}" height="${r1(Math.max(0.8, Math.abs(y0 - y)))}"/>`; }).join("");
    const ax = G.achse.map((a, k) => `<text class="er-xl" x="${r1(px(a.fx))}" y="${MV.bb + 17}" text-anchor="${textAnker(k, G.achse.length)}">${esc(a.text)}</text>`).join("");
    let mark = "";
    if (markieren && selI != null && G.fit[selI]) {
      const x = r1(px((selI + 0.5) / n)), pf = G.fit[selI], pe = G.erm[selI];
      mark = `<line class="er-mark" x1="${x}" x2="${x}" y1="${MV.ta - 4}" y2="${MV.bb}"/><circle class="er-mp er-m-fit-p" cx="${x}" cy="${r1(pyo(pf.f))}" r="4"/>${pe ? `<circle class="er-mp er-m-erm-p" cx="${x}" cy="${r1(pyo(pe.f))}" r="4"/>` : ""}`;
    }
    return `<svg class="er-svg" viewBox="0 0 ${MV.w} ${MV.h}" role="img" aria-label="Fitness, Ermüdung und Form; ziehen oder Pfeiltasten wählt einen Tag">${gV}${gOben}${gUnten}${flaeche}${ermL}${fitL}${bars}${mark}${ax}</svg>`;
  }

  /** V9.99.68 monitoring-enduco-1.0: die Erklärung steht wie bei enduco als Karte unter der Grafik (vorher ein eigenes Blatt hinter einer Zeile). */
  function monErklaerung() {
    const F = FK(), V = F.VERSIONS || {};
    const abs = [
      ["Fitness", "Deine Trainingslast, geglättet über 42 Tage: so viel Training hast du dir über Wochen aufgebaut. Sie steigt langsam und sinkt langsam."],
      ["Ermüdung", "Dieselbe Trainingslast, geglättet über 7 Tage: wie stark die letzten harten Tage nachwirken. Sie reagiert schnell."],
      ["Form", "Fitness minus Ermüdung (mit den gerundeten Werten gerechnet, damit es sichtbar aufgeht). Positiv heisst frisch, negativ heisst müde. Etwas Müdigkeit gehört zu einem Block dazu; ist sie lange gross, leidet die Leistung, ist sie nie da, wächst die Fitness kaum."],
      ["Stand", "Die Werte gelten zu Tagesbeginn: die Einheiten von heute zählen ab morgen früh. Alle Sportarten gehen mit ihrer Trainingslast ein."],
      ["Grenzen", "Ein Trendmodell nach Banister aus deiner eigenen Last, keine Messung und keine Trainingsvorgabe."],
    ];
    return `<section class="sv-erkl mo-erkl" aria-labelledby="mo-erkl-t"><h2 class="mo-erkl-t" id="mo-erkl-t">Über Fitness, Ermüdung und Form</h2>${abs.map(([t, p]) => `<h3>${esc(t)}</h3><p>${esc(p)}</p>`).join("")}
      <p class="sv-fuss">Regel ${esc(V.pmc || "")} · Blatt ${esc(ER().VERSION)}.</p></section>`;
  }

  U.monitoring = function (o) {
    if (!bereit()) return;
    o = o || {};
    if (!o.behalten) { SM.sel = null; SM.fokus = null; SM.versatz = 0; SM.o = o; }
    const zr = ER().zeitraum(ER().MON_ZEITRAEUME, SM.zr), tage = zr[1];
    SM.zr = zr[0];
    const P = C.pmc ? C.pmc() : [], R = ER().monReihe(FK(), P, heute(), tage, SM.versatz);
    const G = ER().monGraf(R), frueher = ER().monFrueher(FK(), P, R);
    const bereich = R.length ? ER().zeitraumText(R[0].date, R[R.length - 1].date) : "";
    const ov = unter("monitoring", "Monitoring", `${AB().seg(ER().MON_ZEITRAEUME.map((z) => [z[0], z[0]]), SM.zr, { attr: "data-er-mz", label: "Zeitraum" })}
      <div class="sv-nav"><button type="button" class="sv-pfeil" data-er-nav="1" aria-label="Früherer Zeitraum"${frueher ? "" : " disabled"}>${V6().icon("zurueck", 18)}</button>
        <span class="sv-zeit" aria-live="polite" data-er-zeit>${esc(bereich || "Noch keine Daten")}</span>
        <button type="button" class="sv-pfeil sv-pfeil-vor" data-er-nav="-1" aria-label="Späterer Zeitraum"${SM.versatz > 0 ? "" : " disabled"}>${V6().icon("zurueck", 18)}</button></div>
      <div data-er-kz></div>
      ${G ? `<div class="er-plot er-mon" data-er-graf tabindex="0" data-fokus=""></div>` : `<p class="td-hinweis">In diesem Zeitraum gibt es noch keine Werte: Fitness und Ermüdung beginnen mit den ersten Einheiten.</p>`}
      ${monErklaerung()}
      ${typeof SM.o.detail === "function" ? `<button type="button" class="btn td-detail" data-er="detail">Alle Details ansehen</button>` : ""}
      <p class="td-fuss">Stand zu Tagesbeginn: die Einheiten von heute zählen ab morgen früh. Trendmodell aus deiner Trainingslast, keine Messung.</p>`,
    typeof o.zurueck === "function" ? () => o.zurueck() : null, pille(""));
    const kz = ov.querySelector("[data-er-kz]"), graf = ov.querySelector("[data-er-graf]"), slot = ov.querySelector("[data-er-slot]"), zeit = ov.querySelector("[data-er-zeit]");
    const haupt = () => U.monitoring(Object.assign({}, SM.o, { behalten: true }));

    function kzHTML() {
      const s = ER().monStand(R, SM.sel);
      if (!s) return `<p class="td-hinweis">Noch keine Werte.</p>`;
      const seit = (d) => (d == null ? (SM.sel != null ? "Beginn des Zeitraums" : "Stand zu Tagesbeginn") : `${ER().deltaText(d)} seit ${ER().datumKurz(s.seit)}`);
      const rows = [["fitness", "Fitness", "--mon-fit", s.fitness], ["ermuedung", "Ermüdung", "--mon-erm", s.ermuedung], ["form", "Form", "--mon-form", s.form]];
      /* V9.99.68 monitoring-enduco-1.0: flache Zeilen wie enduco (Punkt, Name, Zahl, Veränderung in der Farbe der Reihe); «seit …» steht im aria-label und als Tooltip */
      const liste = `<ul class="mo-liste">${rows.map(([k, name, farbe, v]) => {
        const d = s.d[k], zahlText = v == null ? "–" : v < 0 ? `−${Math.abs(v)}` : String(v);
        return `<li><button type="button" class="td-kz mo-z" data-er-m="${k}" aria-pressed="${SM.fokus === k}" style="--kzc:var(${farbe});--kzt:var(${farbe}-t)" title="${esc(seit(d))}" aria-label="${esc(`${name} ${zahlText}, ${seit(d)}`)}">`
          + `<i class="ab-punkt" aria-hidden="true"></i><b class="td-kn">${esc(name)}</b><span class="td-kw"><b>${esc(zahlText)}</b></span><span class="mo-d">${d == null ? "" : esc(ER().deltaText(d))}</span></button></li>`;
      }).join("")}</ul>`;
      const tl = `<div class="mo-tl"><span class="mo-tl-k">Trainingslast</span><small>${esc(ER().datumLang(s.date, false))}</small><span class="mo-tl-w"><b>${s.last == null ? "–" : s.last}</b><i>TL</i></span></div>`;
      if (zeit) zeit.textContent = SM.sel != null ? ER().datumLang(s.date) : bereich;
      return liste + tl;
    }
    function selI() { return SM.sel != null && R[SM.sel] && isNum(R[SM.sel].fitness) ? SM.sel : null; }
    function malen() {
      if (!graf) return;
      const s = ER().monStand(R, SM.sel), i = s ? s.i : null;
      graf.innerHTML = monSVG(R, G, i, SM.sel != null);
      graf.dataset.fokus = SM.fokus || "";
    }
    function bindKz() {
      kz.querySelectorAll("[data-er-m]").forEach((b) => (b.onclick = () => { SM.fokus = SM.fokus === b.dataset.erM ? null : b.dataset.erM; kz.innerHTML = kzHTML(); bindKz(); malen(); }));
    }
    function fussSetzen() {
      slot.innerHTML = SM.sel != null ? resetPille() : "";
      const b = slot.querySelector("[data-er-reset]"); if (b) b.onclick = () => auswahl(null);
    }
    /** V9.99.68 monitoring-enduco-1.0: der dunkle Kopfstreifen reicht bis unter die Datumsleiste (Höhe am Blatt als --sv-kopfh, wie beim Training Status und den Trainingsdaten). */
    function kopfStreifen() {
      const box = ov.querySelector(".te-box"), nav = ov.querySelector(".sv-nav");
      if (!box || !nav) return;
      const bb = box.getBoundingClientRect(), n = nav.getBoundingClientRect();
      if (bb.height > 0) box.style.setProperty("--sv-kopfh", `${Math.round(n.bottom - bb.top + box.scrollTop + 10)}px`);
    }
    function auswahl(i) { SM.sel = i; kz.innerHTML = kzHTML(); bindKz(); malen(); fussSetzen(); kopfStreifen(); }
    kz.innerHTML = kzHTML(); bindKz(); malen(); fussSetzen(); kopfStreifen();
    if (graf) zeiger(graf, MV, R.length, {
      pick: (i) => { if (isNum(R[i].fitness)) auswahl(i); },
      step: (d) => { let j = (SM.sel != null ? SM.sel : R.length - 1) + d; while (j >= 0 && j < R.length && !isNum(R[j].fitness)) j += d; if (j >= 0 && j < R.length) auswahl(j); },
      esc: () => auswahl(null), hatAuswahl: () => SM.sel != null,
    });
    ov.querySelectorAll("[data-er-mz]").forEach((b) => (b.onclick = () => { SM.zr = b.dataset.erMz; SM.sel = null; SM.versatz = 0; haupt(); }));
    ov.querySelectorAll("[data-er-nav]").forEach((b) => (b.onclick = () => { if (b.disabled) return; SM.versatz = Math.max(0, SM.versatz + (+b.dataset.erNav)); SM.sel = null; haupt(); }));
    const a = (k, f) => { const e = ov.querySelector(`[data-er="${k}"]`); if (e) e.onclick = f; };
    a("detail", () => { V59().schliessen(); SM.o.detail(); });
  };
})();
