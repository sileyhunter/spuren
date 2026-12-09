/* V9.99.7 status-verlauf-1.0 Oberfläche zu js/status-verlauf.js: Blatt «Training Status» (Vorlage enduco, eigene Worte) – Verlauf über 1M/3M/6M/1J, Linie nach Stufe
   eingefärbt, über das Diagramm ziehen zeigt den Tag, Sportfilter, «Tage je Zustand». Geöffnet aus der Analyse-Karte «Training Status» und aus «Optionen für heute».
   Nur Darstellung: nichts davon ändert den Plan oder die Daten. Farben nur über Variablen (css/v6.css, V9.99.7). */
(function () {
  "use strict";
  const U = (window.SVUI = window.SVUI || {});
  const UI = () => window.V5UI, SV = () => window.SV, V6 = () => window.V6, V59 = () => window.V59;
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const komma = (x, n) => (isNum(x) ? x.toFixed(n == null ? 0 : n).replace(".", ",") : "–");
  let C = null;
  const bereit = () => { C = UI() && UI().C; return !!(C && C.D && SV() && V6() && V59()); };
  const heute = () => C.iso(C.today);
  const FILTER = [["", "Alle"], ["rad", "Rad"], ["lauf", "Laufen"], ["schwimm", "Schwimmen"]];
  const FTXT = Object.fromEntries(FILTER);
  const FARBE = { wenig: "--info", ueblich: "--good", hoch: "--warn", sehr: "--bad" };   // Farbe je Stufe (Variablen der Seite)
  const kurz = (iso) => `${+String(iso).slice(8, 10)}.${+String(iso).slice(5, 7)}.`;
  const achsText = (iso, lang) => (lang ? `${kurz(iso)}${String(iso).slice(2, 4)}` : kurz(iso));
  const lang = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("de-CH", { weekday: "short", day: "numeric", month: "long", year: "numeric" });
  const ZR = (k) => SV().ZEITRAEUME.find((z) => z[0] === k) || SV().ZEITRAEUME[1];

  /** Linienstücke als SVG-Pfade (Klasse je Stufe). */
  function linien(R, B, H, klasse) {
    return SV().pfade(R, B, H).map((p) => `<path class="${klasse} ${klasse}-${p.k}" d="${p.d}"/>`).join("");
  }
  /** Kleine Linie für die Karte in der Analyse. */
  function mini(R) {
    return `<svg class="sv-mini" viewBox="0 0 100 24" preserveAspectRatio="none" role="img" aria-label="Verlauf des Trainingsstatus der letzten drei Monate">${linien(R, 100, 24, "sv-l")}</svg>`;
  }

  /** Inhalt der Karte «Training Status» in der Analyse (ohne Hülle) – sport: «» | rad | lauf | schwimm. */
  U.kartenInhalt = function (sport) {
    if (!bereit()) return "";
    const R = SV().reihe(C.D.activities, heute(), 91, sport || ""), st = SV().stand(R), T = SV().tageJeStufe(R), ue = T.find((x) => x.k === "ueblich");
    const unter = `<span class="v7-k-unter">Ermüdung ÷ Fitness · zu Tagesbeginn${sport ? " · " + esc(FTXT[sport]) : ""}</span>`;
    if (!st) return `${unter}<p class="v7-k-leer">${sport ? "Für diese Sportart gibt es noch keinen Wert – die Fitness muss ab 1 liegen." : "Noch zu wenig Einheiten für den Trainingsstatus."}</p>`;
    return `${unter}<div class="v7-k-zahlen"><div><b>${komma(st.wert, 2)}</b><span>Status</span></div>
      <div><b class="sv-wort" style="--stc:var(${FARBE[st.stufe]})">${esc(st.text)}</b><span>Stufe</span></div>
      <div><b>${ue ? ue.pct : 0} %</b><span>üblich, 3 Monate</span></div></div>
      ${mini(R)}<span class="v7-k-fuss">Verlauf bis 1 Jahr, Tage je Zustand</span>`;
  };

  /** Blatt «Training Status». o = { sport, zrKey, zurueck } – zurueck: Funktion für ‹ (sonst schliesst das Blatt). */
  U.blatt = function (o) {
    if (!bereit()) return;
    o = o || {};
    const S = { zr: ZR(o.zrKey || "3M")[0], sp: FTXT[o.sport || ""] ? o.sport || "" : "", sel: null };
    const W = V6();
    const html = `<div class="blatt-titel">${W.icon("status", 34)}<h2 id="v59-ov-h" tabindex="-1">Training Status</h2></div>
      <p class="sv-intro">Ermüdung (7 Tage) geteilt durch Fitness (42 Tage): unter 0,8 hast du zuletzt wenig trainiert, über 1,3 deutlich mehr als gewohnt. Ein Modell aus deiner Trainingslast, kein medizinisches Mass.</p>
      <div class="sv-wrap" id="sv-wrap"></div>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${W.icon("zurueck", 22)}</button></div>`;
    const ov = V59().blatt("status-verlauf", html);
    if (typeof o.zurueck === "function") { const z = ov.querySelector(".btn-zurueck"); if (z) z.onclick = () => o.zurueck(); }
    const wrap = ov.querySelector("#sv-wrap");
    let R = [], drag = false;

    const stufe = (k) => (k ? `<i class="sv-punkt" style="--stc:var(${FARBE[k]})"></i>` : "");
    function kopfHTML() {
      const r = S.sel != null ? R[S.sel] : null;
      const st = r ? (isNum(r.wert) ? { date: r.date, wert: r.wert, stufe: r.stufe, text: SV().stufeText(r.stufe) } : { date: r.date, wert: null }) : SV().stand(R);
      if (!st) return `<div class="sv-gross"><b>–</b></div><p class="sv-stand">${S.sp ? "Für diese Sportart gibt es in diesem Zeitraum noch keinen Wert." : "Für diesen Zeitraum gibt es noch keinen Wert."}</p>`;
      const zeile = r ? `${esc(lang(st.date))}${isNum(st.wert) ? "" : " · kein Wert (Fitness unter 1)"}` : `Zu Tagesbeginn · Stand ${esc(kurz(st.date))}`;
      return `<div class="sv-gross"><b>${komma(st.wert, 2)}</b>${st.stufe ? `<span class="sv-chip" style="--stc:var(${FARBE[st.stufe]})">${stufe(st.stufe)}${esc(st.text)}</span>` : ""}</div>
        <p class="sv-stand">${zeile}${S.sel != null ? ` <button type="button" class="sv-reset" data-sv="reset">Auswahl zurücksetzen</button>` : ""}</p>`;
    }
    function markeSetzen() {
      const m = wrap.querySelector(".sv-mark"), p = wrap.querySelector(".sv-pt"); if (!m || !p) return;
      let i = S.sel;
      if (i == null) { for (let j = R.length - 1; j >= 0; j--) if (isNum(R[j].wert)) { i = j; break; } }
      const r = i != null ? R[i] : null;
      m.hidden = S.sel == null || !r;
      if (r) m.style.left = `${(SV().breite(i, R.length) * 100).toFixed(2)}%`;
      p.hidden = !r || !isNum(r.wert);
      if (r && isNum(r.wert)) { p.style.left = `${(SV().breite(i, R.length) * 100).toFixed(2)}%`; p.style.bottom = `${(SV().hoehe(r.wert) * 100).toFixed(2)}%`; p.style.setProperty("--stc", `var(${FARBE[r.stufe]})`); }
    }
    function auswahl(i) {
      S.sel = i;
      wrap.querySelector(".sv-kopf").innerHTML = kopfHTML();
      const rs = wrap.querySelector('[data-sv="reset"]'); if (rs) rs.onclick = () => auswahl(null);
      markeSetzen();
    }
    function zeichnen() {
      const z = ZR(S.zr), G = SV().grenzen();
      R = SV().reihe(C.D.activities, heute(), z[1], S.sp);
      S.sel = null;
      const n = R.length, T = SV().tageJeStufe(R), mitWert = R.some((r) => isNum(r.wert));
      const E = [0, ...G.map((g) => g.bis).filter(isNum), SV().OBEN];
      const baender = G.map((g, i) => `<i class="sv-band sv-b-${g.k}" style="top:${((1 - E[i + 1] / SV().OBEN) * 100).toFixed(2)}%;height:${(((E[i + 1] - E[i]) / SV().OBEN) * 100).toFixed(2)}%"></i>`).join("");
      const ylab = E.slice(1, -1).map((e) => `<span class="sv-yl" style="bottom:${((e / SV().OBEN) * 100).toFixed(2)}%">${komma(e, 1)}</span>`).join("");
      const achse = SV().achse(R, 4).map((a) => `<span>${esc(achsText(a.date, z[1] > 180))}</span>`).join("");
      const summe = T.reduce((s, x) => s + x.tage, 0);
      wrap.innerHTML = `<div class="sv-kopf" aria-live="polite">${kopfHTML()}</div>
        <div class="seg sv-zr" role="group" aria-label="Zeitraum">${SV().ZEITRAEUME.map(([k]) => `<button type="button" data-sv-zr="${k}" aria-pressed="${k === S.zr}">${k}</button>`).join("")}</div>
        <div class="sv-plot" tabindex="0" role="img" aria-label="Trainingsstatus der letzten ${esc(z[2])}; ziehen oder Pfeiltasten zeigt einen Tag"><div class="sv-bg">${baender}</div>
          <svg class="sv-lin" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${linien(R, 100, 100, "sv-l")}</svg>${ylab}
          <i class="sv-mark" hidden></i><i class="sv-pt" hidden></i></div>
        <div class="sv-ax" aria-hidden="true">${achse}</div>
        <div class="sv-sport" role="group" aria-label="Sportart">${FILTER.map(([k, t]) => `<button type="button" class="chip" data-sv-sp="${k}" aria-pressed="${k === S.sp}">${esc(t)}</button>`).join("")}</div>
        <h3 class="abschnitt sv-abschnitt">Tage je Zustand</h3>
        ${mitWert ? `<div class="sv-balken" role="img" aria-label="${T.map((x) => `${x.text} ${x.pct} Prozent`).join(", ")}">${T.filter((x) => x.tage).map((x) => `<i style="flex:${x.tage};background:var(${FARBE[x.k]})"></i>`).join("")}</div>` : ""}
        <ul class="sv-liste">${T.map((x) => `<li class="sv-zeile"><i class="sv-punkt" style="--stc:var(${FARBE[x.k]})"></i><span><b>${esc(x.text)}</b><small>${esc(x.grenze)}</small></span><span class="sv-zahl"><small>${x.tage} ${x.tage === 1 ? "Tag" : "Tage"}</small><b>${x.pct} %</b></span></li>`).join("")}</ul>
        <p class="sv-fuss">${summe ? `${summe} von ${n} Tagen mit Wert` : `Kein Tag mit Wert`} · bis gestern, die Einheiten von heute zählen ab morgen früh · Stufen sind eine eigene Orientierung (${esc(SV().VERSION)}).</p>`;
      wrap.querySelectorAll("[data-sv-zr]").forEach((b) => (b.onclick = () => { S.zr = b.dataset.svZr; zeichnen(); }));
      wrap.querySelectorAll("[data-sv-sp]").forEach((b) => (b.onclick = () => { S.sp = b.dataset.svSp; zeichnen(); }));
      const plot = wrap.querySelector(".sv-plot");
      const setze = (x) => { const r = plot.getBoundingClientRect(); if (r.width > 0) auswahl(SV().naechster(R, (x - r.left) / r.width)); };
      plot.addEventListener("pointerdown", (e) => { drag = true; try { plot.setPointerCapture(e.pointerId); } catch (err) { /* ohne Capture geht es auch */ } setze(e.clientX); });
      plot.addEventListener("pointermove", (e) => { if (drag) setze(e.clientX); });
      ["pointerup", "pointercancel"].forEach((ev) => plot.addEventListener(ev, () => { drag = false; }));
      plot.addEventListener("keydown", (e) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && !(e.key === "Escape" && S.sel != null)) return;   // Esc ohne Auswahl schliesst wie überall das Blatt
        e.preventDefault();
        if (e.key === "Escape") { e.stopPropagation(); auswahl(null); return; }
        const von = S.sel != null ? S.sel : R.length - 1, j = SV().naechsterMitWert(R, von, e.key === "ArrowLeft" ? -1 : 1);
        if (j != null) auswahl(j);
      });
      markeSetzen();
    }
    zeichnen();
  };
})();
