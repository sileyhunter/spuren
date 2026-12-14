/* V9.99.48 workout-historie-1.0 – Karte «Workout-Historie» (4 Wochen als Raster, je Tag Sportsymbole und Intensitätspunkte, heute rot) und Blatt «Workout-Verlauf» (Liste nach Woche oder Monat)
   in der Analyse (Silas 12.12.2026: «alle sachen die du mir gezeigt hast kannst du anpassen»; Aufbau nach den enduco-Bildern, eigene Wörter, eigene Symbole).
   Rechnung: js/historie.js. Farben nur über Variablen (Sportfarben --sp-…, Intensität --zc-z2/--zc-z3/--zc-z5). Nur Darstellung: nichts davon ändert Plan oder Daten. */
(function () {
  "use strict";
  const U = (window.HIUI = window.HIUI || {});
  const UI = () => window.V5UI, HI = () => window.HI, AB = () => window.AB, V6 = () => window.V6, V59 = () => window.V59;
  let C = null;
  const bereit = () => { C = UI() && UI().C; return !!(C && C.D && HI() && V6() && V59()); };
  const heute = () => C.iso(C.today);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const SPORT_NAME = { rad: "Rad", lauf: "Laufen", schwimm: "Schwimmen", kraft: "Kraft", ski: "Ski", wandern: "Wandern", andere: "Andere" };
  const KLASSE_VAR = { locker: "--zc-z2", mittel: "--zc-z3", hart: "--zc-z5" };
  const WT = ["M", "D", "M", "D", "F", "S", "S"], WT_LANG = ["Mo.", "Di.", "Mi.", "Do.", "Fr.", "Sa.", "So."];
  const FTXT = { "": "Alle Sportarten", rad: "Rad", lauf: "Laufen", schwimm: "Schwimmen" };
  const spVar = (s) => (["schwimm", "rad", "lauf", "wandern", "ski"].includes(s) ? s : "andere");
  const kurz = (iso) => `${+iso.slice(8, 10)}.${+iso.slice(5, 7)}.`;
  const dauer = (h) => (h > 0 ? window.ZEIT.hms(Math.round(h * 60) * 60) : "–");      // V9.99.99 zeitformat-3.0: kompakt wie enduco («3h 3m», Workout-Verlauf)
  const punkte = (L) => (L && L.length ? `<span class="hi-pk" aria-hidden="true">${L.map((k) => `<u style="--c:var(${KLASSE_VAR[k]})"></u>`).join("")}</span>` : "");
  const symbole = (L, w) => (L && L.length ? `<span class="hi-sp" aria-hidden="true">${L.map((s) => `<i style="--sp:var(--sp-${spVar(s)})">${V6().sportIcon(s, w)}</i>`).join("")}</span>` : "");
  const tagText = (d) => {
    const n = d.acts.length;
    if (!n) return `${kurz(d.date)}: kein Training`;
    return `${kurz(d.date)}: ${d.acts.map((a) => SPORT_NAME[a.sport] || a.sport).join(", ")}${d.punkte.length ? " · " + d.punkte.join(", ") : ""}`;
  };

  /** Inhalt der Analyse-Karte: Raster der letzten vier Wochen. → HTML oder «» (ohne Daten oder Baustein). */
  U.karte = function (sport) {
    if (!bereit()) return "";
    const R = HI().raster(C.D.activities, heute(), 4, sport || "");
    const kopf = `<div class="hi-kopf" aria-hidden="true">${WT.map((t) => `<span>${t}</span>`).join("")}</div>`;
    const wochen = R.wochen.map((w) => `<div class="hi-woche">${w.tage.map((d) => `<span class="hi-tag${d.heute ? " heute" : ""}${d.zukunft ? " zukunft" : ""}${d.acts.length ? " mit" : ""}"><b>${+d.date.slice(8, 10)}</b>${symbole(d.sporten.map((s) => s), 13)}${punkte(d.punkte)}</span>`).join("")}</div>`).join("");
    const text = R.wochen.map((w) => w.tage.filter((d) => d.acts.length).map(tagText).join("; ")).filter(Boolean).join("; ");
    return `<span class="v7-k-unter">Letzte 4 Wochen · ${R.n} ${R.n === 1 ? "Einheit" : "Einheiten"} an ${R.tage} ${R.tage === 1 ? "Tag" : "Tagen"}</span>
      <div class="hi-raster" role="img" aria-label="Workout-Historie, letzte 4 Wochen. ${esc(text || "Kein Training")}">${kopf}${wochen}</div>
      <span class="v7-k-fuss hi-legende" aria-hidden="true">${HI().KLASSEN.map((k) => `<span><u style="--c:var(${KLASSE_VAR[k]})"></u>${k}</span>`).join("")}</span>`;
  };

  /** Blatt «Workout-Verlauf»: Segment Woche | Monat, Gruppen mit Summen, darunter die Einheiten (Symbol, Name, Datum, Dauer, TL, Intensitätspunkt). o: { sport, modus: «W» | «M», detail }. */
  U.blatt = function (o) {
    if (!bereit()) return;
    o = o || {};
    const W = V6(), S = { sp: FTXT[o.sport || ""] != null ? o.sport || "" : "", modus: o.modus === "M" ? "M" : "W" };
    const html = `<div class="blatt-titel">${W.icon("ablauf", 34)}<h2 id="v59-ov-h" tabindex="-1">Workout-Verlauf</h2></div>
      <div class="hi-seg" data-hi-seg></div><div class="hi-liste" data-hi-liste></div>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${W.icon("zurueck", 22)}</button>${o.detail ? `<button type="button" class="btn primary" data-hi-alle>Alle Aktivitäten ${W.icon("weiter", 16)}</button>` : ""}</div>`;
    const ov = V59().blatt("historie", html);
    const seg = ov.querySelector("[data-hi-seg]"), liste = ov.querySelector("[data-hi-liste]");
    function zeichnen() {
      seg.innerHTML = (AB() ? AB().seg([["W", "Woche"], ["M", "Monat"]], S.modus, { attr: "data-hi-m", label: "Gruppieren nach" }) : "");
      const G = HI().verlauf(C.D.activities, heute(), S.modus, S.modus === "W" ? 12 : 12, S.sp, C.hrsOf);
      liste.innerHTML = G.length ? G.map((g) => `<section class="hi-gruppe"><h3><b>${esc(g.titel)}</b><span>${esc(S.modus === "W" ? kurz(g.von) + "–" + kurz(g.bis) : "")}</span></h3>
          <p class="hi-summe">${g.n} ${g.n === 1 ? "Einheit" : "Einheiten"} · ${esc(dauer(g.stunden))} · TL ${g.tl}</p>
          <ul class="v6-aktionen hi-zeilen">${g.acts.map((a) => `<li><div class="hi-zeile"><span class="hi-sym" style="--sp:var(--sp-${spVar(a.sport)})">${W.sportIcon(a.sport, 22)}</span>
            <span><b>${esc(a.name || SPORT_NAME[a.sport] || "Einheit")}</b><small>${esc(WT_LANG[(new Date(a.date + "T12:00:00Z").getUTCDay() + 6) % 7])} ${esc(kurz(a.date))}${a.start ? " · " + esc(a.start) : ""} · ${esc(dauer(a.stunden))}${a.tl != null ? " · TL " + a.tl : ""}</small></span>${a.klasse ? `<span class="hi-k" title="${esc(a.klasse)}">${punkte([a.klasse])}<em>${esc(a.klasse)}</em></span>` : ""}</div></li>`).join("")}</ul></section>`).join("")
        : `<p class="hint">Keine Einheiten${S.sp ? " in dieser Sportart" : ""} in diesem Zeitraum.</p>`;
      seg.querySelectorAll("[data-hi-m]").forEach((b) => (b.onclick = () => { S.modus = b.dataset.hiM; zeichnen(); }));
    }
    zeichnen();
    const alle = ov.querySelector("[data-hi-alle]");
    if (alle) alle.onclick = () => { V59().schliessen(); o.detail(); };
  };
})();
