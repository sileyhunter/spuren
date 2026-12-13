/* V9.99.7 status-verlauf-1.0 Oberfläche zu js/status-verlauf.js: Blatt «Training Status» (Vorlage enduco, eigene Worte) – Verlauf über 1M/3M/6M/1J, Linie nach Stufe
   eingefärbt, über das Diagramm ziehen zeigt den Tag, Sportfilter, «Tage je Zustand». Geöffnet aus der Analyse-Karte «Training Status» und aus «Optionen für heute».
   V9.99.10 (Vergleich mit den enduco-Bildern): Titel ohne Symbol und ohne Einleitung oben (die Erklärung steht unten), Pfeile ‹ › verschieben den Zeitraum, Kopf mit Stufe, Wert,
   Ermüdung und Fitness in TL, Gitter, schlichte Liste der Zustände, Sportart über einen Knopf unten (Auswahlblatt, auch für «Trainingsdaten»), «Auswahl zurücksetzen» unten.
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
  const FILTER = [["", "Alle Sportarten"], ["rad", "Radfahren"], ["lauf", "Laufen"], ["schwimm", "Schwimmen"]];
  const FTXT = Object.fromEntries(FILTER);
  const FKURZ = { "": "Alle", rad: "Rad", lauf: "Laufen", schwimm: "Schwimmen" };
  const FARBE = { wenig: "--info", ueblich: "--good", hoch: "--warn", sehr: "--bad" };   // Farbe je Stufe (Variablen der Seite)
  /** Ein Satz je Stufe für «So liest du den Status» (eigene Worte, eigene Stufen). */
  const STUFEN_SATZ = {
    wenig: "Du hast zuletzt deutlich weniger trainiert als in den Wochen davor. Gut zum Erholen; bleibt es lange so, lässt die Fitness nach.",
    ueblich: "Deine Last liegt nahe an dem, was du gewohnt bist. Hier bewegst du dich in den meisten Wochen.",
    hoch: "Du trainierst mehr als gewohnt. Für kurze, harte Phasen in Ordnung; plane danach Erholung ein.",
    sehr: "Deutlich mehr als gewohnt. Nur kurz sinnvoll; achte auf Schlaf, Erholung und die nächsten Einheiten.",
  };
  U.stufenSatz = STUFEN_SATZ;
  /** Bereich einer Stufe als Kurztext: «unter 0,8», «0,8–1,3», «über 1,5». */
  U.bereich = (g) => (g.von == null ? `unter ${komma(g.bis, 1)}` : g.bis == null ? `über ${komma(g.von, 1)}` : `${komma(g.von, 1)}–${komma(g.bis, 1)}`);
  const kurz = (iso) => `${+String(iso).slice(8, 10)}.${+String(iso).slice(5, 7)}.`;
  const achsText = (iso, lang) => (lang ? `${kurz(iso)}${String(iso).slice(2, 4)}` : kurz(iso));
  const lang = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("de-CH", { weekday: "short", day: "numeric", month: "long", year: "numeric" });
  const ZR = (k) => SV().ZEITRAEUME.find((z) => z[0] === k) || SV().ZEITRAEUME[1];
  const dKurz = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString("de-CH", { day: "numeric", month: "short", timeZone: "UTC" });
  const addTage = (iso, n) => new Date(Date.parse(iso + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);

  /** Auswahlblatt «Sportart» (gemeinsam mit «Trainingsdaten»): Alle Sportarten, Radfahren, Laufen, Schwimmen. o = { aktuell, zurueck(sport) } – zurueck läuft mit der gewählten Sportart,
   *  beim Zurück-Knopf mit der bisherigen; der Aufrufer öffnet sein Blatt dann wieder (dasselbe Blatt, Zeitraum und Verschiebung bleiben bei ihm). */
  U.sportWahl = function (o) {
    if (!V6() || !V59()) return;
    o = o || {};
    const W = V6(), akt = FTXT[o.aktuell || ""] ? o.aktuell || "" : "";
    const zeilen = FILTER.map(([k, t]) => `<li><button type="button" class="sv-sw" data-sv-w="${k}" role="radio" aria-checked="${k === akt}"><span class="sv-sw-i">${k ? W.sportIcon(k, 22) : W.icon("analyse", 22)}</span>
        <b>${esc(t)}</b><span class="sv-sw-h" aria-hidden="true">${k === akt ? W.icon("haken", 16) : ""}</span></button></li>`).join("");
    const ov = V59().blatt("sport-wahl", `<div class="blatt-titel"><h2 id="v59-ov-h" class="sr-only" tabindex="-1">Sportart</h2></div>
      <ul class="sv-sw-liste" role="radiogroup" aria-label="Sportart">${zeilen}</ul>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${W.icon("zurueck", 22)}</button></div>`);
    if (!ov) return;
    const fertig = (k) => { if (typeof o.zurueck === "function") o.zurueck(k); else V59().schliessen(); };
    ov.querySelectorAll("[data-sv-w]").forEach((b) => (b.onclick = () => fertig(b.dataset.svW)));
    const z = ov.querySelector(".btn-zurueck"); if (z) z.onclick = () => fertig(akt);
  };
  /** Inhalt des Sport-Knopfs unten: Symbol, Wort, Filtersymbol. */
  U.sportKnopf = (sport) => `${sport ? V6().sportIcon(sport, 20) : V6().icon("analyse", 20)}<span>${esc(FTXT[sport || ""] || FTXT[""])}</span>${V6().icon("regler", 18)}`;

  /** Linienstücke als SVG-Pfade (Klasse je Stufe). */
  function linien(R, B, H, klasse) {
    return SV().pfade(R, B, H).map((p) => `<path class="${klasse} ${klasse}-${p.k}" d="${p.d}"/>`).join("");
  }
  /** Kleine Linie für die Karte in der Analyse. */
  function mini(R) {
    return `<svg class="sv-mini" viewBox="0 0 100 24" preserveAspectRatio="none" role="img" aria-label="Verlauf des Trainingsstatus der letzten drei Monate">${linien(R, 100, 24, "sv-l")}</svg>`;
  }

  /** Inhalt der Karte «Training Status» in der Analyse (ohne Hülle) – sport: «» | rad | lauf | schwimm. */
  /** V9.99.13 (Vergleich mit den enduco-Bildern): Text der gewählten Sportart für den Knopf in der Kopfzeile der Analyse. */
  U.sportText = (sport) => FTXT[sport || ""] || FTXT[""];
  /** V9.99.13: schmale Karte «Training Status» neben «Check-in» (halbe Breite): Wort der Stufe, Band mit Marke auf einer linearen Skala (Grenzen der Stufen aus SV.grenzen), Wert. */
  U.kartenKompakt = function (sport) {
    if (!bereit()) return "";
    const R = SV().reihe(C.D.activities, heute(), 91, sport || ""), st = SV().stand(R);
    if (!st) return `<span class="v7-k-wort leer">kein Wert</span><span class="v7-k-unter">${sport ? "Die Fitness muss ab 1 liegen." : "Noch zu wenig Einheiten."}</span>`;
    const G = SV().grenzen(), gr = G.map((g) => g.bis).filter(isNum), lo = gr[0] - 0.4, hi = gr[gr.length - 1] + 0.3;
    const stufen = G.map((g, i) => { const von = i ? gr[i - 1] : lo, bis = isNum(g.bis) ? g.bis : hi; return `<i style="flex:${(bis - von).toFixed(2)};background:var(${FARBE[g.k]})"></i>`; }).join("");
    const pos = Math.max(0, Math.min(1, (st.wert - lo) / (hi - lo))) * 100;
    return `<span class="v7-k-wort" style="--stc:var(${FARBE[st.stufe]})">${esc(st.text)}</span>
      <span class="v7-band" aria-hidden="true">${stufen}<b style="left:${pos.toFixed(1)}%"></b></span>
      <span class="v7-k-gross">${komma(st.wert, 2)}</span>${mini(R)}${sport ? `<span class="v7-k-unter">${esc(FKURZ[sport])}</span>` : ""}`;   // V9.99.43: kleiner Verlauf der letzten drei Monate unter dem Wert
  };
  U.kartenInhalt = function (sport) {
    if (!bereit()) return "";
    const R = SV().reihe(C.D.activities, heute(), 91, sport || ""), st = SV().stand(R), T = SV().tageJeStufe(R), ue = T.find((x) => x.k === "ueblich");
    const unter = `<span class="v7-k-unter">Ermüdung ÷ Fitness · zu Tagesbeginn${sport ? " · " + esc(FKURZ[sport]) : ""}</span>`;
    if (!st) return `${unter}<p class="v7-k-leer">${sport ? "Für diese Sportart gibt es noch keinen Wert – die Fitness muss ab 1 liegen." : "Noch zu wenig Einheiten für den Trainingsstatus."}</p>`;
    return `${unter}<div class="v7-k-zahlen"><div><b>${komma(st.wert, 2)}</b><span>Status</span></div>
      <div><b class="sv-wort" style="--stc:var(${FARBE[st.stufe]})">${esc(st.text)}</b><span>Stufe</span></div>
      <div><b>${ue ? ue.pct : 0} %</b><span>üblich, 3 Monate</span></div></div>
      ${mini(R)}<span class="v7-k-fuss">Verlauf bis 1 Jahr, Tage je Zustand</span>`;
  };

  /** Blatt «Training Status». o = { sport, zrKey, versatz, zurueck } – zurueck: Funktion für ‹ (sonst schliesst das Blatt). */
  U.blatt = function (o) {
    if (!bereit()) return;
    o = o || {};
    const S = { zr: ZR(o.zrKey || "3M")[0], versatz: Math.max(0, o.versatz | 0), sp: FTXT[o.sport || ""] ? o.sport || "" : "", sel: null };
    const W = V6();
    const html = `<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">Training Status</h2></div>
      <div class="sv-wrap" id="sv-wrap"></div>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${W.icon("zurueck", 22)}</button><span class="sv-fuss-slot" data-sv-slot></span></div>`;
    const ov = V59().blatt("status-verlauf", html);
    if (typeof o.zurueck === "function") { const z = ov.querySelector(".btn-zurueck"); if (z) z.onclick = () => o.zurueck(); }
    const wrap = ov.querySelector("#sv-wrap"), slot = ov.querySelector("[data-sv-slot]");
    let R = [], drag = false;

    const stufe = (k) => (k ? `<i class="sv-punkt" style="--stc:var(${FARBE[k]})"></i>` : "");
    /** Unten rechts: «Auswahl zurücksetzen» solange ein Tag gewählt ist, sonst die Sportart. */
    function fussSetzen() {
      slot.innerHTML = S.sel != null ? `<button type="button" class="btn primary sv-pille" data-sv="reset">Auswahl zurücksetzen</button>`
        : `<button type="button" class="btn primary sv-pille" data-sv="sport" aria-label="Sportart wählen: ${esc(FTXT[S.sp])}">${U.sportKnopf(S.sp)}</button>`;
      const rs = slot.querySelector('[data-sv="reset"]'); if (rs) rs.onclick = () => auswahl(null);
      const sp = slot.querySelector('[data-sv="sport"]');
      if (sp) sp.onclick = () => U.sportWahl({ aktuell: S.sp, zurueck: (k) => U.blatt({ sport: k, zrKey: S.zr, versatz: S.versatz, zurueck: o.zurueck }) });
    }
    function kopfHTML() {
      const r = S.sel != null ? R[S.sel] : null;
      let z = r;
      if (!z) { const st = SV().stand(R); z = st ? R.find((x) => x.date === st.date) : null; }
      if (!z || !isNum(z.wert)) {
        const leer = S.sp ? "Für diese Sportart gibt es in diesem Zeitraum noch keinen Wert." : "Für diesen Zeitraum gibt es noch keinen Wert.";
        return `<div class="sv-kz"><span class="sv-kt"><b>Trainingsstatus</b><small>${r ? `${esc(lang(r.date))} · kein Wert (Fitness unter 1)` : esc(leer)}</small></span><span class="sv-wert">–</span></div>`;
      }
      const text = SV().stufeText(z.stufe);
      return `<div class="sv-kz"><span class="sv-kt"><b>Trainingsstatus</b><small>${r ? esc(lang(z.date)) : `Zu Tagesbeginn · Stand ${esc(kurz(z.date))}`}</small></span>
          <span class="sv-chip" style="--stc:var(${FARBE[z.stufe]})">${stufe(z.stufe)}${esc(text)}</span><b class="sv-wert">${komma(z.wert, 2)}</b></div>
        <dl class="sv-bel"><div><dt>Ermüdung (7 Tage)</dt><dd>${isNum(z.ermuedung) ? `${z.ermuedung} TL` : "–"}</dd></div><div><dt>Fitness (42 Tage)</dt><dd>${isNum(z.fitness) ? `${z.fitness} TL` : "–"}</dd></div></dl>`;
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
      fussSetzen(); markeSetzen();
    }
    function zeichnen() {
      const z = ZR(S.zr), G = SV().grenzen(), tage = z[1];
      const ende = S.versatz ? addTage(heute(), -S.versatz * tage) : heute();
      R = SV().reihe(C.D.activities, ende, tage, S.sp);
      S.sel = null;
      const erste = (C.D.activities || []).reduce((m, a) => (a && a.date && (!S.sp || a.sport === S.sp) && (m == null || a.date < m) ? a.date : m), null);
      const frueher = !!erste && R.length > 0 && erste < R[0].date;
      const n = R.length, T = SV().tageJeStufe(R);
      const E = [0, ...G.map((g) => g.bis).filter(isNum), SV().OBEN];
      const baender = G.map((g, i) => `<i class="sv-band sv-b-${g.k}" style="top:${((1 - E[i + 1] / SV().OBEN) * 100).toFixed(2)}%;height:${(((E[i + 1] - E[i]) / SV().OBEN) * 100).toFixed(2)}%"></i>`).join("");
      const ylab = E.slice(1, -1).map((e) => `<span class="sv-yl" style="bottom:${((e / SV().OBEN) * 100).toFixed(2)}%">${komma(e, 1)}</span>`).join("");
      const gh = E.slice(1, -1).map((e) => `<i class="sv-gh" style="bottom:${((e / SV().OBEN) * 100).toFixed(2)}%"></i>`).join("");
      const AX = SV().achse(R, 5);
      const gv = AX.map((a) => `<i class="sv-gv" style="left:${(SV().breite(a.i, n) * 100).toFixed(2)}%"></i>`).join("");
      const achse = AX.map((a) => `<span style="left:${(SV().breite(a.i, n) * 100).toFixed(2)}%">${esc(achsText(a.date, z[1] > 180))}</span>`).join("");
      const summe = T.reduce((s, x) => s + x.tage, 0), bereich = n ? `${dKurz(R[0].date)}${R[0].date.slice(0, 4) !== R[n - 1].date.slice(0, 4) ? " " + R[0].date.slice(0, 4) : ""} – ${dKurz(R[n - 1].date)} ${R[n - 1].date.slice(0, 4)}` : "";
      const stufenText = (g) => `<li class="sv-st" style="--stc:var(${FARBE[g.k]})"><span class="sv-st-k"><i class="sv-punkt"></i><b style="color:var(${FARBE[g.k]})">${esc(g.text)}</b><span class="sv-st-g">${esc(U.bereich(g))}</span></span><p>${esc(STUFEN_SATZ[g.k] || "")}</p></li>`;
      wrap.innerHTML = `<div class="seg sv-zr" role="group" aria-label="Zeitraum">${SV().ZEITRAEUME.map(([k]) => `<button type="button" data-sv-zr="${k}" aria-pressed="${k === S.zr}">${k}</button>`).join("")}</div>
        <div class="sv-nav"><button type="button" class="sv-pfeil" data-sv-nav="1" aria-label="Früherer Zeitraum"${frueher ? "" : " disabled"}>${W.icon("zurueck", 18)}</button>
          <span class="sv-zeit" aria-live="polite">${esc(bereich || "Noch keine Daten")}</span>
          <button type="button" class="sv-pfeil sv-pfeil-vor" data-sv-nav="-1" aria-label="Späterer Zeitraum"${S.versatz > 0 ? "" : " disabled"}>${W.icon("zurueck", 18)}</button></div>
        <div class="sv-kopf" aria-live="polite">${kopfHTML()}</div>
        <div class="sv-plot" tabindex="0" role="img" aria-label="Trainingsstatus ${esc(bereich)}; ziehen oder Pfeiltasten zeigt einen Tag"><div class="sv-bg">${baender}</div>
          <div class="sv-gitter" aria-hidden="true">${gh}${gv}</div>
          <svg class="sv-lin" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${linien(R, 100, 100, "sv-l")}</svg>${ylab}
          <i class="sv-mark" hidden></i><i class="sv-pt" hidden></i></div>
        <div class="sv-ax" aria-hidden="true">${achse}</div>
        <ul class="sv-liste" aria-label="Tage je Zustand">${T.map((x) => `<li class="sv-zeile"><i class="sv-punkt" style="--stc:var(${FARBE[x.k]})"></i><b>${esc(x.text)}</b><span class="sv-tage">${x.tage} ${x.tage === 1 ? "Tag" : "Tage"}</span><span class="sv-pct">${x.pct} %</span></li>`).join("")}</ul>
        <div class="sv-erkl"><h3>So liest du den Status</h3>
          <p>Ermüdung (7 Tage) geteilt durch Fitness (42 Tage). Ein Modell aus deiner Trainingslast, kein medizinisches Mass.</p>
          <ul class="sv-stufen">${G.map(stufenText).join("")}</ul>
          <p class="sv-fuss">${summe ? `${summe} von ${n} Tagen mit Wert` : `Kein Tag mit Wert`} · bis gestern, die Einheiten von heute zählen ab morgen früh · eigene Orientierung (${esc(SV().VERSION)}).</p></div>`;
      wrap.querySelectorAll("[data-sv-zr]").forEach((b) => (b.onclick = () => { S.zr = b.dataset.svZr; S.versatz = 0; zeichnen(); }));
      wrap.querySelectorAll("[data-sv-nav]").forEach((b) => (b.onclick = () => { if (b.disabled) return; S.versatz = Math.max(0, S.versatz + (+b.dataset.svNav)); zeichnen(); }));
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
      fussSetzen(); markeSetzen(); kopfStreifen();
    }
    /** Der Kopf (Titel, Zeitraum, Datumszeile) liegt wie bei enduco auf einem dunkleren Streifen: Höhe als Variable am Blatt. */
    function kopfStreifen() {
      const box = ov.querySelector(".te-box"), nav = wrap.querySelector(".sv-nav");
      if (!box || !nav) return;
      const b = box.getBoundingClientRect(), n = nav.getBoundingClientRect();
      if (b.height > 0) box.style.setProperty("--sv-kopfh", `${Math.round(n.bottom - b.top + box.scrollTop + 10)}px`);
    }
    zeichnen();
  };
})();
