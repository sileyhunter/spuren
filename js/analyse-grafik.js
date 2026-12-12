/* V9.99.43 analyse-grafik-1.0 – gemeinsamer Baustein «Grafik in den Analyse-Karten» (Silas 12.12.2026: «alle sachen die du mir gezeigt hast kannst du anpassen», Vorlage: die Vergleichsbilder
   «Jetzt | Vorschlag | enduco» aus `claude/vorschlag-optik-enduco-12-12.md`, Teil A). Aufgabe: die Karten der Analyse-Übersicht (Trainingsumfang, Training Status, Check-in, Monitoring, Erholung,
   Intensitätsverteilung, Leistungsentwicklung, Laktat und Schwellen, Planvergleich) bekommen wie bei enduco eine kleine Grafik: Kurve mit Fläche und Punkten, Ampelpunkte, Reihe aus Punkten und Balken,
   Zonenbalken. Nur Text (SVG- und HTML-Zeichenketten) und Rechnung, keine DOM-Zugriffe: darum ohne Browser testbar. Farben nur über Variablen (css/v6.css, Abschnitt «ag-»): jedes Element bekommt
   die Farbe über `--ag-c`. Nichts hier rechnet Kennzahlen: die Zahlen kommen fertig aus den bestehenden Modulen (umfang.js, erholung.js, laktat.js, entwicklung.js …). */
(function () {
  "use strict";
  const node = typeof module === "object" && module.exports;
  const AG = { VERSION: "analyse-grafik-1.0" };
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const r1 = (v) => (Math.round(v * 10) / 10).toString();
  const KVm = () => (node ? require("./kurve.js") : window.KV);
  /** Breite aller Karten-SVGs (viewBox); die Höhe richtet sich nach der Grafik. */
  AG.W = 330;
  /** Farbe als Variable: «--sp-lauf» → «var(--sp-lauf)»; schon fertige «var(…)» bleiben. Nie feste Farben. */
  AG.var = (n) => (/^var\(/.test(n) ? n : `var(${String(n || "--muted").replace(/[^-\w]/g, "")})`);
  const farbe = (n) => `style="--ag-c:${AG.var(n)}"`;

  /** Punkt vor einem Namen in der Legende («• locker»). */
  AG.pkt = (n) => `<i class="ag-pkt" aria-hidden="true" ${farbe(n)}></i>`;

  /** Läufe zusammenhängender Zahlen: [[{i, v}, …], …] (Lücken = null trennen). */
  function laeufe(werte) {
    const out = []; let akt = null;
    (werte || []).forEach((v, i) => { if (isNum(v)) { if (!akt) { akt = []; out.push(akt); } akt.push({ i, v }); } else akt = null; });
    return out;
  }
  /** Skala einer oder mehrerer Reihen: min/max aus den Daten mit etwas Luft; feste Grenzen (o.min, o.max) gelten. */
  AG.skala = function (reihen, o) {
    o = o || {};
    const v = (reihen || []).flatMap((r) => (r.werte || []).filter(isNum));
    if (!v.length) return null;
    let lo = isNum(o.min) ? o.min : Math.min(...v), hi = isNum(o.max) ? o.max : Math.max(...v);
    const pad = (hi - lo) * 0.08 || Math.max(1, Math.abs(hi) * 0.05);
    if (!isNum(o.min)) lo -= pad;
    if (!isNum(o.max)) hi += pad;
    if (!(hi > lo)) { lo -= 1; hi += 1; }
    return { min: lo, max: hi };
  };

  /**
   * Kurve mit Fläche, Punkten und Skala rechts (Vorbild: enduco-Karten «Trainingsumfang», «Monitoring»).
   * reihen = [{ werte: [Zahl|null …], farbe: "--sp-lauf", flaeche?: true, punkte?: true }] – alle Reihen gleich lang, Punkt i liegt bei i/(n−1) der Breite.
   * o = { h (Höhe, 92), min, max, fmt(v) für die Skala, achse: [{ f: 0…1, text }], aria }. Ohne mindestens zwei Zahlen in einer Reihe: "".
   */
  AG.kurve = function (reihen, o) {
    o = o || {};
    reihen = (reihen || []).filter((r) => r && (r.werte || []).filter(isNum).length > 0);
    const n = Math.max(0, ...reihen.map((r) => r.werte.length)), sk = AG.skala(reihen, o);
    if (!sk || n < 2 || !reihen.some((r) => r.werte.filter(isNum).length >= 2)) return "";
    const W = AG.W, H = o.h || 92, padR = 30, padT = 8, padB = o.achse && o.achse.length ? 18 : 4, iw = W - padR, ih = H - padT - padB, fmt = o.fmt || ((v) => String(Math.round(v)));
    const X = (i) => (i * iw) / (n - 1), Y = (v) => padT + ih - ((Math.max(sk.min, Math.min(sk.max, v)) - sk.min) / (sk.max - sk.min)) * ih, KV = KVm();
    let s = `<svg class="ag-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.aria || "Verlauf")}">`;
    [0, 0.5, 1].forEach((f) => { const y = padT + ih * f; s += `<line class="ag-g" x1="0" x2="${iw}" y1="${r1(y)}" y2="${r1(y)}"/>`; });
    s += `<text class="ag-yr" x="${W}" y="${padT + 4}">${esc(fmt(sk.max))}</text><text class="ag-yr" x="${W}" y="${r1(padT + ih + 4)}">${esc(fmt(sk.min))}</text>`;
    for (const r of reihen) {
      s += `<g ${farbe(r.farbe)}>`;
      const L = laeufe(r.werte);
      for (const run of L) {
        const pts = run.map((p) => ({ x: X(p.i), y: Y(p.v) })), d = KV.pfad(pts, true);
        if (r.flaeche && pts.length > 1) s += `<path class="ag-fl" d="${d} L${r1(pts[pts.length - 1].x)},${r1(padT + ih)} L${r1(pts[0].x)},${r1(padT + ih)} Z"/>`;
        if (pts.length > 1) s += `<path class="ag-l" d="${d}"/>`;
        if (r.punkte) s += pts.map((p) => `<circle class="ag-p" cx="${r1(p.x)}" cy="${r1(p.y)}" r="3"/>`).join("");
      }
      const last = L.length ? L[L.length - 1][L[L.length - 1].length - 1] : null;
      if (last) s += `<circle class="ag-halo" cx="${r1(X(last.i))}" cy="${r1(Y(last.v))}" r="8"/><circle class="ag-m" cx="${r1(X(last.i))}" cy="${r1(Y(last.v))}" r="3.6"/>`;
      s += `</g>`;
    }
    (o.achse || []).forEach((a, k, arr) => { s += `<text class="ag-xl" x="${r1(a.f * iw)}" y="${H - 3}" text-anchor="${k === 0 && a.f <= 0.001 ? "start" : k === arr.length - 1 && a.f >= 0.999 ? "end" : "middle"}">${esc(a.text)}</text>`; });
    return s + `</svg>`;
  };

  /** Marken der Zeitachse einer Wochenreihe: erste Woche jedes Monats («Okt.», «Nov.») an ihrer Stelle; höchstens max Marken (der Platz reicht für drei bis vier). wochenMo = [ISO-Montag …]. */
  AG.monatsAchse = function (wochenMo, max) {
    const MON = ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sept.", "Okt.", "Nov.", "Dez."], n = (wochenMo || []).length, out = [];
    if (n < 2) return out;
    let m0 = null;
    wochenMo.forEach((iso, i) => {
      const m = +String(iso).slice(5, 7);
      if (m !== m0) { m0 = m; out.push({ f: i / (n - 1), text: MON[m - 1] }); }
    });
    // Marken, die sich überlappen würden (näher als 20 % der Breite), fallen weg – die jüngere bleibt, die ältere weicht (der angebrochene erste Monat gibt nach)
    const ok = [];
    for (const a of out) { while (ok.length && a.f - ok[ok.length - 1].f < 0.2) ok.pop(); ok.push(a); }
    return ok.slice(-(max || 4));
  };

  /** Ampelpunkte (Check-in, letzte 7 Tage): items = [{ ton: "gut"|"mittel"|"schlecht"|"leer", text }]; Punkt links = ältester Tag. */
  const TON = { gut: "--good", mittel: "--warn", schlecht: "--bad", leer: "--line-2" };
  AG.punkte = function (items, aria) {
    const l = (items || []).map((x) => `<i class="ag-dot${x.ton === "leer" || !TON[x.ton] ? " leer" : ""}" ${farbe(TON[x.ton] || TON.leer)} title="${esc(x.text || "")}"></i>`).join("");
    return l ? `<span class="ag-dots" role="img" aria-label="${esc(aria || "Verlauf der letzten Tage")}">${l}</span>` : "";
  };

  /** Zone der Erholung: ab 67 gut, 34–66 mittel, darunter tief (wie FK.ringFarbe); null ohne Wert. */
  AG.erholungZone = (v) => (!isNum(v) ? null : v >= 67 ? "gut" : v >= 34 ? "mittel" : "tief");
  const ZVAR = { gut: "--good", mittel: "--warn", tief: "--bad" };
  /**
   * Reihe «Erholung (Punkt, Farbe der Zone) über Belastung (Balken)» für 14 Tage (Vorbild: enduco «Erholung»).
   * T = [{ erholung: 0…100|null, strain: 0…21|null }] alt → neu; zone(v) optional (sonst AG.erholungZone). Der letzte Tag ist gefüllt, die übrigen sind Ringe; Tage ohne Wert bleiben leer.
   */
  AG.erholung = function (T, o) {
    o = o || {};
    T = T || [];
    const n = T.length;
    if (n < 2 || !T.some((x) => x && (isNum(x.erholung) || isNum(x.strain)))) return "";
    const W = AG.W, H = 74, zone = o.zone || AG.erholungZone, X = (i) => 10 + (i * (W - 20)) / (n - 1), bw = Math.min(14, ((W - 20) / (n - 1)) * 0.62);
    let s = `<svg class="ag-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.aria || "Erholung und Belastung der letzten Tage")}">`;
    T.forEach((x, i) => {
      if (!x) return;
      if (isNum(x.strain) && x.strain > 0) { const h = Math.max(2, (Math.min(21, x.strain) / 21) * 30); s += `<rect class="ag-bar" x="${r1(X(i) - bw / 2)}" y="${r1(72 - h)}" width="${r1(bw)}" height="${r1(h)}" rx="3"/>`; }
    });
    T.forEach((x, i) => {
      if (!x || !isNum(x.erholung)) return;
      const z = zone(x.erholung), y = 36 - (Math.max(0, Math.min(100, x.erholung)) / 100) * 28, letzter = i === n - 1;
      s += `<circle class="ag-er${letzter ? " ag-er-heute" : ""}" ${farbe(ZVAR[z] || "--muted")} cx="${r1(X(i))}" cy="${r1(y)}" r="${letzter ? 6 : 4.6}"/>`;
    });
    return s + `</svg>`;
  };
  /** Legende zur Erholungsreihe (HTML, eine Zeile). */
  AG.erholungLegende = () => `<span class="ag-leg">${AG.pkt("--good")}gut${AG.pkt("--warn")}mittel${AG.pkt("--bad")}tief<span class="ag-sep">·</span>Balken = Belastung</span>`;

  /** Zonenbalken (fünf oder drei Teile): teile = [Zahl …], vars = ["--zc-z1" …]; Teile mit 0 fehlen. */
  AG.zonenbalken = function (teile, vars, aria, h) {
    const t = (teile || []).reduce((s, v) => s + (isNum(v) ? v : 0), 0);
    if (!(t > 0)) return `<span class="ag-zb leer" role="img" aria-label="${esc(aria || "keine Zeit")}"></span>`;
    return `<span class="ag-zb" role="img" aria-label="${esc(aria || "Verteilung")}"${h ? ` style="--ag-h:${+h}px"` : ""}>${teile.map((v, i) => (isNum(v) && v > 0 ? `<i style="flex:${v};background:${AG.var(vars[i])}"></i>` : "")).join("")}</span>`;
  };
  /** Zwei Zeilen «geplant» / «absolviert» mit je einem Zonenbalken (Planvergleich). */
  AG.zonenPaar = function (soll, ist, vars, o) {
    o = o || {};
    const ps = (z) => { const t = (z || []).reduce((s, v) => s + (isNum(v) ? v : 0), 0); return t > 0 ? z.map((v) => Math.round((100 * v) / t)) : null; }, a = ps(soll), b = ps(ist);
    if (!a && !b) return "";
    const txt = (p, n) => (p ? `${n}: ${p.map((v, i) => `${(o.namen || [])[i] || "Zone " + (i + 1)} ${v} %`).join(", ")}` : `${n}: keine Zeit`);
    return `<span class="ag-paar"><span>geplant</span>${AG.zonenbalken(soll, vars, txt(a, "geplant"))}<span>absolviert</span>${AG.zonenbalken(ist, vars, txt(b, "absolviert"))}</span>`;
  };

  /**
   * Laktatkurve klein (Vorbild: enduco «Laktat»): Kurve eines Tests mit den Bändern von LT1 und LT2 als gestrichelte Linien.
   * K = Ergebnis von LA.kurve (alles als Anteile 0…1: reihen[].punkte[{fx, fy}], baender[{which, f0, f1}]); nur die erste Reihe wird gezeichnet. "" ohne Punkte.
   */
  AG.laktat = function (K, o) {
    o = o || {};
    const R = K && K.reihen && K.reihen[0], P = R ? R.punkte.filter((p) => isNum(p.fx) && isNum(p.fy)) : [];
    if (P.length < 2) return "";
    const W = AG.W, H = 86, x0 = 8, x1 = W - 8, y0 = 8, y1 = 66, KV = KVm(), X = (f) => x0 + f * (x1 - x0), Y = (f) => y1 - f * (y1 - y0);
    let s = `<svg class="ag-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.aria || "Laktatkurve mit den Schwellen LT1 und LT2")}">`;
    s += `<line class="ag-g" x1="${x0}" x2="${x1}" y1="${y1}" y2="${y1}"/>`;
    for (const b of K.baender || []) {
      const a = X(Math.max(0, b.f0)), z = X(Math.min(1, b.f1)), mitte = (a + z) / 2, w = Math.max(3, z - a), lt = b.which === "lt2" ? "lt2" : "lt1";
      s += `<g ${farbe("--" + lt)}><rect class="ag-band" x="${r1(mitte - w / 2)}" y="${y0 - 2}" width="${r1(w)}" height="${y1 - y0 + 2}"/><line class="ag-lt" x1="${r1(mitte)}" x2="${r1(mitte)}" y1="${y0 - 2}" y2="${y1}"/>`
        + `<text class="ag-ltl" x="${r1(Math.max(14, Math.min(W - 14, mitte)))}" y="${H - 4}" text-anchor="middle">${lt === "lt2" ? "LT2" : "LT1"}</text></g>`;
    }
    const pts = P.map((p) => ({ x: X(p.fx), y: Y(p.fy) }));
    s += `<g ${farbe("--fg")}><path class="ag-l" d="${KV.pfad(pts, true)}"/>${pts.map((p) => `<circle class="ag-p" cx="${r1(p.x)}" cy="${r1(p.y)}" r="3.2"/>`).join("")}</g>`;
    if (o.achse) s += `<text class="ag-yl" x="2" y="${y0 + 2}">${esc(o.achse)}</text>`;
    return s + `</svg>`;
  };

  /** Mini-Kurve einer Kennzahl mit Chip in einer Zeile der Leistungsentwicklung: werte = [Zahl|null …] (alt → neu), farbe, w/h in viewBox-Einheiten. */
  AG.spark = function (werte, farbeName, o) {
    o = o || {};
    const W = o.w || 62, H = o.h || 26, v = (werte || []).filter(isNum), n = (werte || []).length;
    if (v.length < 2 || n < 2) return "";
    const lo = Math.min(...v), hi = Math.max(...v), X = (i) => 3 + (i * (W - 10)) / (n - 1), Y = (x) => 4 + (H - 8) - ((x - lo) / (hi - lo || 1)) * (H - 8), KV = KVm();
    let s = `<svg class="ag-spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true" ${farbe(farbeName)}>`, last = null;
    for (const run of laeufe(werte)) {
      const pts = run.map((p) => ({ x: X(p.i), y: Y(p.v) }));
      if (pts.length > 1) s += `<path class="ag-l" d="${KV.pfad(pts, true)}"/>`;
      last = pts[pts.length - 1];
    }
    return s + (last ? `<circle class="ag-m" cx="${r1(last.x)}" cy="${r1(last.y)}" r="3"/>` : "") + `</svg>`;
  };

  if (node) module.exports = AG;
  if (typeof window !== "undefined") window.AG = AG;
})();
