/* V9.99.63 plan-uebersicht-1.0 – Blatt «Wöchentliche Übersicht» (Plan → Kachel «Training») und «Phasen-Ziele» im Phasenblatt (Silas 13.12.2026, Auftrag Chat 2, enduco-Bilder 059–063;
   Aufbau nach den Bildern, Texte, Zahlen und Grafiken eigen). Oben drei Zeilen Training Load · Zeit · Fitness mit dem Durchschnitt je Woche (antippen wechselt das Diagramm),
   darunter Diagramm über alle Wochen vom Beginn bis zum Hauptrennen (Säulen je Sportart, bei Fitness drei Linien), Phasenstreifen mit Rennflaggen und «Plan-Gesamtwerte».
   Woche antippen oder ziehen zeigt deren Werte. «Alle Details ansehen» führt zur bisherigen Saisonübersicht (Stunden, absolviert und geplant).
   Rechnung und Zeichner: js/plan-uebersicht.js. Nichts davon ändert Plan oder Daten. */
(function () {
  "use strict";
  const U = (window.PUUI = window.PUUI || {});
  const UI = () => window.V5UI, PU = () => window.PUE, AB = () => window.AB, KV = () => window.KV, V6 = () => window.V6, V59 = () => window.V59, V7U = () => window.V7UI, V64U = () => window.V64UI,
    V66 = () => window.V66, V66U = () => window.V66UI, AN = () => window.AN, FK = () => window.FK, TR = () => window.TR;
  const isNum = (x) => typeof x === "number" && isFinite(x);
  let C = null;
  const bereit = () => { C = UI() && UI().C; return !!(C && C.D && PU() && AB() && KV() && V6() && V59() && FK() && V7U() && V64U() && V66()); };
  const heute = () => C.iso(C.today);
  const dCH = (iso) => { const [y, m, d] = iso.split("-"); return `${+d}.${+m}.${y}`; };
  const dKurz = (iso) => `${+iso.slice(8, 10)}.${+iso.slice(5, 7)}.`;
  const MON = ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sept.", "Okt.", "Nov.", "Dez."];
  const dLang = (iso) => `${+iso.slice(8, 10)}. ${MON[+iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}`;
  const rennen = () => { try { return V6().rennenPrio(C.races ? C.races() : []); } catch (e) { console.error(e); return []; } };
  const PHASE = () => (window.V6P && window.V6P.PHASE) || {};

  /* ---------------------------------------------------------------- Daten */
  /** Geplante Stunden und TL je Woche (nur Tage ab heute) und geplante Last je Tag, aus Mein Plan. */
  function planDaten(mos, h) {
    const plan = new Map(), geplant = new Map(), M7 = V7U(), K64 = V64U();
    for (const mo of mos) {
      if (mo < PU().montag(h) || !M7.planGilt || !M7.planGilt(mo)) continue;
      let K = null; try { K = K64.kontextFuer(mo); } catch (e) { console.error(e); }
      if (!K || !K.w) continue;
      let BZ = null; try { BZ = V66().bezug(TR() ? TR().zonen(C.D.zonen).skalen : null, K.css ? K.css.s : null); } catch (e) { BZ = null; }
      const w = { h: { schwimm: 0, rad: 0, lauf: 0, tour: 0 }, tl: { schwimm: 0, rad: 0, lauf: 0, tour: 0 } };
      for (const t of K.w.tage || []) {
        if (t.rennen || t.date < h) continue;
        for (const e of t.einheiten || []) {
          const sp = PU().teil(e); if (!sp) continue;
          if (t.date === h && (C.D.activities || []).some((a) => a && a.date === h && PU().teil(a) === sp)) continue;   // heute schon erledigt
          let tl = 0; try { const L = V66U() && V66U().lastGeplant ? V66U().lastGeplant(e, BZ) : null; tl = L && isNum(L.tl) ? L.tl : 0; } catch (err) { tl = 0; }
          w.h[sp] += (e.dauer || 0) / 60; w.tl[sp] += tl;
          geplant.set(t.date, (geplant.get(t.date) || 0) + tl);
        }
      }
      plan.set(mo, w);
    }
    return { plan, geplant };
  }

  /** Alle Wochen vom Beginn des Plans (mindestens 8 Wochen zurück) bis zur Woche des Hauptrennens. */
  function daten() {
    const h = heute(), mo0 = PU().montag(h), R = rennen(), zuk = R.filter((r) => r.date >= h), A = zuk.find((r) => r.prio === "A") || zuk[0] || null;
    let S = null; try { S = AN() && R.length ? AN().saison(h, R) : null; } catch (e) { console.error(e); }
    const kand = [mo0];
    if (S && S.alle && S.alle.length) kand.push(S.alle[0].woche);
    const vor = R.filter((r) => r.date < h).pop();
    if (vor && (Date.parse(h) - Date.parse(vor.date)) / 864e5 <= 366) kand.push(PU().add(PU().montag(vor.date), 7));
    const planStart = kand.sort()[0], start = planStart < PU().add(mo0, -56) ? planStart : PU().add(mo0, -56);
    let ende = A ? PU().montag(A.date) : S && S.wochen && S.wochen.length ? S.wochen[S.wochen.length - 1].woche : PU().add(mo0, 7 * 11);
    if (ende < mo0) ende = mo0;
    if (Date.parse(ende) - Date.parse(start) > 7 * 864e5 * 110) ende = PU().add(start, 7 * 109);
    const mos = []; for (let mo = start; mo <= ende; mo = PU().add(mo, 7)) mos.push(mo);
    const phase = new Map(), rmap = new Map();
    for (const w of (S && (S.alle || S.wochen)) || []) { const N = PHASE()[w.phase]; if (w.woche >= planStart) phase.set(w.woche, N ? N[0] : w.phase); }
    for (const r of R) { const mo = PU().montag(r.date); if (mo >= start && mo <= ende) { if (!rmap.has(mo)) rmap.set(mo, []); rmap.get(mo).push(r.short || r.name); } }
    const ist = PU().istWochen(C.D.activities, start, h), P = planDaten(mos, h);
    const reihe = PU().wochenReihe({ start, ende, heute: h, ist, plan: P.plan, phase, rennen: rmap });
    return { h, reihe, geplant: P.geplant, planStart, gesamt: PU().gesamtwerte(reihe.filter((w) => w.mo >= planStart)), A };
  }

  /* ---------------------------------------------------------------- Blatt */
  /** o = { zurueck: Funktion für ‹ (sonst schliesst das Blatt), detail: Funktion für «Alle Details ansehen» (sonst fehlt der Knopf), modus: «last» | «zeit» | «fitness» }. */
  U.blatt = function (o) {
    if (!bereit()) return;
    o = o || {};
    const W = V6(), esc = AB().esc, S = { modus: PU().MODI.some((m) => m[0] === o.modus) ? o.modus : "last", sel: null };
    const D = daten(), reihe = D.reihe;
    let F = null; try { F = PU().fitnessReihe({ FK: FK(), acts: C.D.activities, geplant: D.geplant, heute: D.h, reihe }); } catch (e) { console.error(e); F = reihe.map((w) => ({ mo: w.mo, fit: null, erm: null, form: null })); }
    const ov = V59().blatt("plan-uebersicht", `<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">Wöchentliche Übersicht</h2></div>
      <div class="td-wrap ab-wrap" id="pu-wrap"></div>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="${o.zurueck ? "Zurück" : "Schliessen"}">${W.icon(o.zurueck ? "zurueck" : "schliessen", 22)}</button><span class="td-fuss-slot" data-pu-slot></span></div>`);
    if (typeof o.zurueck === "function") { const z = ov.querySelector(".btn-zurueck"); if (z) z.onclick = () => o.zurueck(); }
    const wrap = ov.querySelector("#pu-wrap"), slot = ov.querySelector("[data-pu-slot]");
    let drag = false;
    const zahl = (v) => AB().zahl(v, 0);
    const kv = (w) => w;
    const fussSetzen = () => {
      slot.innerHTML = S.sel != null ? `<button type="button" class="btn primary td-pille" data-pu="reset">Auswahl zurücksetzen</button>` : "";
      const r = slot.querySelector('[data-pu="reset"]'); if (r) r.onclick = () => auswahl(null);
    };
    function zeilen() {
      const w = S.sel != null ? reihe[S.sel] : null, SP = PU().SP, N = PU().SPNAME;
      const KURZ = { schwimm: "Schw.", rad: "Rad", lauf: "Lauf", tour: "Tour" };
      const mitT = reihe.some((x) => x.h.tour > 0), sub = (f, fmt) => SP.filter((k) => k !== "tour" || mitT).map((k) => `${KURZ[k]} ${fmt((w || sch)[f][k])}`).join(" · ");
      const hk = (v) => { const m = Math.round(v * 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`; };
      const rows = [];
      const sl = PU().schnitt(reihe, "last"), sz = PU().schnitt(reihe, "zeit");
      const fs = PU().fitnessSchnitt(F), fw = S.sel != null ? F[S.sel] : null;
      const sch = { tl: sl ? sl.je : { schwimm: 0, rad: 0, lauf: 0 }, h: sz ? sz.je : { schwimm: 0, rad: 0, lauf: 0 } };
      rows.push({ name: "Training Load", sub: sl || w ? sub("tl", zahl) + " TL" : "", gross: w ? zahl(w.tl.summe) : sl ? zahl(sl.gesamt) : "–", einheit: w ? "TL" : "Ø TL", aktiv: S.modus === "last", attr: 'data-pu-m="last"' });
      rows.push({ name: "Zeit", sub: sz || w ? sub("h", hk) : "", gross: w ? hk(w.h.summe) : sz ? hk(sz.gesamt) : "–", einheit: w ? "h" : "h Ø", aktiv: S.modus === "zeit", attr: 'data-pu-m="zeit"' });
      rows.push({ name: "Fitness", sub: fw && isNum(fw.fit) ? `Erm. ${fw.erm} · Form ${fw.form >= 0 ? "+" : "−"}${Math.abs(fw.form)}` : fs ? `Erm. ${zahl(fs.erm)} · Form ${fs.form >= 0 ? "+" : "−"}${zahl(Math.abs(fs.form))}` : "", gross: fw ? (isNum(fw.fit) ? String(fw.fit) : "–") : fs ? zahl(fs.fit) : "–", einheit: fw ? "" : "Ø", aktiv: S.modus === "fitness", attr: 'data-pu-m="fitness"' });
      return AB().kz(rows);
    }
    function kopfZeile() {
      const w = S.sel != null ? reihe[S.sel] : null;
      return `<span class="td-zeit" aria-live="polite">${esc(w ? `KW ${PU().kw(w.mo)} · ${dKurz(w.mo)} – ${dKurz(PU().add(w.mo, 6))}` : `${dKurz(reihe[0].mo)} – ${dCH(PU().add(reihe[reihe.length - 1].mo, 6))}`)}<small>${esc(w ? [w.phase, w.jetzt ? "diese Woche" : w.war ? "absolviert" : "geplant"].filter(Boolean).join(" · ") : `${reihe.length} Wochen · Durchschnitt je Woche`)}</small></span>`;
    }
    function diagramm() {
      if (S.modus === "fitness") return PU().fitnessSVG(F, reihe, S.sel) + legendeFitness();
      return PU().saeulenHTML(reihe, S.modus, S.sel) + legendeSport();
    }
    const legendeSport = () => `<p class="pu-leg" aria-hidden="true">${PU().SP.filter((k) => k !== "tour" || reihe.some((x) => x.h.tour > 0)).map((k) => `<span><i style="background:var(${PU().SPFARBE[k]})"></i>${esc(PU().SPNAME[k])}</span>`).join("")}</p>`;
    const legendeFitness = () => `<p class="pu-leg" aria-hidden="true"><span><i class="pu-fit"></i>Fitness</span><span><i class="pu-erm"></i>Ermüdung</span><span><i class="pu-form"></i>Form</span></p>`;
    function gesamtwerte() {
      const G = D.gesamt; if (!G) return "";
      return `<h3 class="abschnitt pu-gw-k">Plan-Gesamtwerte</h3><ul class="pu-gw"><li><span>Start- und Enddatum</span><b>${esc(dLang(G.start))} – ${esc(dLang(G.ende))}</b></li><li><span>Dauer</span><b>${G.wochen} Wochen</b></li></ul>`;
    }
    function zeichnen() {
      wrap.innerHTML = `<div data-pu-kz>${zeilen()}</div><div class="ab-zeitzeile" data-pu-zeit>${kopfZeile()}</div><div data-pu-dia>${diagramm()}</div>${PU().phasenStreifen(reihe)}${gesamtwerte()}
        ${typeof o.detail === "function" ? `<button type="button" class="btn td-detail" data-pu="detail">Alle Details ansehen</button>` : ""}
        <p class="td-fuss">Stunden und Last: bis heute aus deinen Aktivitäten, danach aus Mein Plan (TL ≈). Fitness, Ermüdung und Form gerechnet wie überall, ab heute mit der geplanten Last. Zeit und Last zählen Schwimmen, Rad, Laufen und Touren (Skitour, Langlauf, Wandern).</p>`;
      bindZeilen(); bindPlot(); fussSetzen();
      const d = wrap.querySelector('[data-pu="detail"]'); if (d) d.onclick = () => { V59().schliessen(); o.detail(); };
    }
    function bindZeilen() { wrap.querySelectorAll("[data-pu-m]").forEach((b) => (b.onclick = () => { S.modus = b.dataset.puM; zeichnen(); })); }
    function auswahl(i) {
      S.sel = i;
      wrap.querySelector("[data-pu-kz]").innerHTML = zeilen(); wrap.querySelector("[data-pu-zeit]").innerHTML = kopfZeile();
      if (S.modus === "fitness") wrap.querySelector("[data-pu-dia]").innerHTML = diagramm() + ""; else wrap.querySelectorAll(".ab-col").forEach((c, j) => c.classList.toggle("ab-sel", j === S.sel));
      bindZeilen(); if (S.modus === "fitness") bindPlot(); fussSetzen();
    }
    function bindPlot() {
      const plot = wrap.querySelector(".ab-plot"); if (!plot) return;
      const m = reihe.length, svg = plot.querySelector("svg.pu-fsvg");
      const setze = (x) => {
        const r = (svg || plot).getBoundingClientRect(); if (!(r.width > 0)) return;
        const j = svg ? AB().naechste(m, KV().anteilAusX(r, KV().MASSE, x)) : AB().naechste(m, (x - r.left) / r.width);
        if (j != null && j !== S.sel) auswahl(j);
      };
      plot.addEventListener("pointerdown", (e) => { drag = true; try { plot.setPointerCapture(e.pointerId); } catch (err) { /* geht auch ohne */ } setze(e.clientX); });
      plot.addEventListener("pointermove", (e) => { if (drag) setze(e.clientX); });
      ["pointerup", "pointercancel"].forEach((ev) => plot.addEventListener(ev, () => { drag = false; }));
      plot.addEventListener("keydown", (e) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && !(e.key === "Escape" && S.sel != null)) return;
        e.preventDefault();
        if (e.key === "Escape") { e.stopPropagation(); auswahl(null); return; }
        const von = S.sel != null ? S.sel : e.key === "ArrowLeft" ? m : -1;
        auswahl(Math.max(0, Math.min(m - 1, von + (e.key === "ArrowLeft" ? -1 : 1))));
      });
    }
    zeichnen();
    return ov;
  };

  /* ---------------------------------------------------------------- Phasen-Ziele */
  /** HTML der Karte «Phasen-Ziele» für die Wochen einer Phase (Montage); leer, wenn für diese Phase noch kein Plan mit Zielzonen vorliegt. */
  U.zieleHTML = function (montage) {
    if (!bereit()) return "";
    const Z = V6().ZONEN, balken = [];
    for (const mo of montage || []) {
      if (!V7U().planGilt || !V7U().planGilt(mo)) continue;
      for (const x of V7U().meinPlanWoche(mo)) {
        if (!(x.sport === "rad" || x.sport === "lauf") || !x.e) continue;
        try { const pr = V7U().profil(x.e); if (pr && pr.balken && pr.balken.length) balken.push(pr.balken); } catch (e) { console.error(e); }
      }
    }
    const Zi = PU().ziele(PU().zeitJeZone(balken));
    if (!Zi) return `<section class="pu-ziele" aria-label="Phasen-Ziele"><h3 class="pu-ziele-k">Phasen-Ziele</h3><p class="td-hinweis">Für diese Phase gibt es noch keinen Plan mit Zielzonen (Rad und Laufen).</p></section>`;
    const namen = {}, farben = {}; for (const k of Object.keys(Z)) { namen[k] = Z[k].name; farben[k] = Z[k].css; }
    return PU().zieleHTML(Zi, namen, farben) + `<p class="pu-ziele-fuss">Anteil an der geplanten Zeit in Rad und Laufen (Mein Plan); die Prozent unter den Gruppen sind der Anteil innerhalb der Gruppe.</p>`;
  };
})();
