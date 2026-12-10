/* Ironman Notebook – V9.99.9 Rennen: Verlauf aus den Sekundenreihen (rennen-verlauf-1.0).
 * Reine Rechnung und SVG-Text, ohne DOM: aus einer entschlüsselten Reihe (AN.decode: t, hr, v in m/s, w, d in m) werden
 *  – ein geglätteter Verlauf von Tempo (Lauf) bzw. Leistung (Rad) und Puls,
 *  – eine Abschnittstabelle (Lauf je km oder je 5 km, Rad je 15/30 min) und
 *  – für den Lauf Tempo der ersten und zweiten Hälfte (nach Distanz)
 * gebildet. Nichts wird geschätzt: fehlende Kanäle bleiben leer. Laden der Reihe: EX.lade (js/explorer.js), Anzeige: js/rennen-ui.js. */
(function () {
  "use strict";
  const RV = {};
  RV.VERSION = "rennen-verlauf-1.0";
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const komma = (x, n) => (isNum(x) ? x.toFixed(n || 0).replace(".", ",") : "–");     // wie js/rennen-ui.js: Dezimalkomma, keine Tausendertrennung
  const mean = (s, n) => (n > 0 ? s / n : null);
  const pace = (s) => (isNum(s) ? `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, "0")}` : "–");
  const hmm = (s) => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return h ? `${h}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}` : `${m}:${String(x).padStart(2, "0")}`; };

  /** Glatte Achsenwerte: höchstens n+1 Marken zwischen lo und hi (Schrittweiten 1, 2, 5 × 10^k). */
  RV.achse = function (lo, hi, n) {
    n = n || 3;
    if (!isNum(lo) || !isNum(hi)) return null;
    if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
    const roh = (hi - lo) / n, p = Math.pow(10, Math.floor(Math.log10(roh)));
    const f = roh / p, schritt = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
    const a = Math.floor(lo / schritt) * schritt, b = Math.ceil(hi / schritt) * schritt, marken = [];
    for (let v = a; v <= b + schritt / 2; v += schritt) marken.push(Math.round(v * 1e6) / 1e6);
    return { min: a, max: b, marken };
  };

  /** Verlauf und Tabelle aus der Reihe S. sport: "lauf" oder "rad". → null, wenn die Reihe nichts hergibt. */
  RV.verlauf = function (S, sport) {
    if (!S || !(S.n > 5) || !Array.isArray(S.t)) return null;
    const dt = S.dt || 1, tmax = S.t[S.n - 1];
    if (!isNum(tmax) || tmax < 120) return null;
    const lauf = sport === "lauf";
    const hatW = Array.isArray(S.w) && S.w.some(isNum), hatHr = Array.isArray(S.hr) && S.hr.some(isNum), hatV = Array.isArray(S.v) && S.v.some(isNum);
    const art = lauf ? (hatV ? "tempo" : null) : hatW ? "watt" : hatV ? "kmh" : null;
    if (!art && !hatHr) return null;

    /* Verlauf: Mittel je Zeitfenster (breit genug, dass Rauschen verschwindet, schmal genug für den Verlauf) */
    const W = Math.max(30, Math.ceil(tmax / 160 / 10) * 10), nb = Math.floor(tmax / W) + 1;
    const B = Array.from({ length: nb }, () => ({ sv: 0, nv: 0, sw: 0, nw: 0, sh: 0, nh: 0, n: 0 }));
    for (let i = 0; i < S.n; i++) {
      const b = B[Math.floor(S.t[i] / W)]; if (!b) continue;
      b.n++;
      const v = hatV ? S.v[i] : null, w = hatW ? S.w[i] : null, h = hatHr ? S.hr[i] : null;
      if (isNum(v) && v >= (lauf ? 1 : 0.3)) { b.sv += v; b.nv++; }       // Stillstand (Verpflegung, Ampel) zählt nicht ins Tempo
      if (isNum(w) && w >= 0) { b.sw += w; b.nw++; }
      if (isNum(h) && h > 30) { b.sh += h; b.nh++; }
    }
    const min = Math.max(2, 0.2 * W / dt), punkte = [];
    B.forEach((b, i) => {
      if (b.n < min) return;                                                 // Lücke (Pause, keine Aufzeichnung)
      const vm = mean(b.sv, b.nv);
      const y = art === "tempo" ? (b.nv >= min && vm ? 1000 / vm : null) : art === "watt" ? (b.nw >= min ? mean(b.sw, b.nw) : null) : art === "kmh" ? (b.nv >= min ? vm * 3.6 : null) : null;
      punkte.push({ i, t: (i + 0.5) * W, y, hr: b.nh >= min ? mean(b.sh, b.nh) : null });
    });
    const hat = (k) => punkte.some((p) => isNum(p[k]));
    const res = { art, sport, tmax, fenster_s: W, punkte, hatY: hat("y"), hatHr: hat("hr") };

    /* Tabelle und Hälften */
    const hatD = Array.isArray(S.d) && S.d.some(isNum);
    const mhr = (i0, i1) => { let s = 0, n = 0; for (let i = i0; i <= i1; i++) { const h = hatHr ? S.hr[i] : null; if (isNum(h) && h > 30) { s += h; n++; } } return mean(s, n); };
    const mw = (i0, i1) => { let s = 0, n = 0; for (let i = i0; i <= i1; i++) { const w = hatW ? S.w[i] : null; if (isNum(w) && w >= 0) { s += w; n++; } } return mean(s, n); };
    const mv = (i0, i1) => { let s = 0, n = 0; for (let i = i0; i <= i1; i++) { const v = hatV ? S.v[i] : null; if (isNum(v) && v >= 0.3) { s += v; n++; } } return mean(s, n); };
    const zeilen = [];
    if (lauf && hatD) {
      const d0 = S.d.find(isNum), idx1 = (() => { for (let i = S.n - 1; i >= 0; i--) if (isNum(S.d[i])) return i; return -1; })(), d1 = S.d[idx1];
      const total = d1 - d0;
      if (total >= 1000) {
        const stepm = total <= 12000 ? 1000 : 5000;
        const ab = (m) => { for (let i = 0; i <= idx1; i++) if (isNum(S.d[i]) && S.d[i] - d0 >= m) return i; return idx1; };   // erster Wert ab m Metern
        for (let m = 0; m < total - 50; m += stepm) {
          const i0 = ab(m), m2 = Math.min(m + stepm, total), i1 = m + stepm >= total - 50 ? idx1 : ab(m2);
          const dist = (m2 - m) / 1000, zeit = S.t[i1] - S.t[i0];
          if (!(zeit > 0) || dist < 0.2) continue;
          zeilen.push({ von: m / 1000, bis: m2 / 1000, zeit_s: Math.round(zeit), pace_s: zeit / dist, hr: mhr(i0, i1) });
        }
        const mid = ab(total / 2), z1 = S.t[mid] - S.t[0], z2 = S.t[idx1] - S.t[mid];
        if (z1 > 0 && z2 > 0) res.haelften = { km_halb: Math.round(total / 200) / 10, pace1_s: z1 / (total / 2000), pace2_s: z2 / (total / 2000), diff_s: Math.round(z2 / (total / 2000) - z1 / (total / 2000)), hr1: mhr(0, mid), hr2: mhr(mid, S.n - 1) };
        res.zeilen_einheit = "km";
      }
    } else if (!lauf) {
      const block = tmax <= 5400 ? 900 : 1800;
      for (let t0 = 0; t0 < tmax - 60; t0 += block) {
        const i0 = S.t.findIndex((t) => t >= t0), t1 = Math.min(t0 + block, tmax);
        let i1 = S.n - 1; for (let i = i0; i < S.n; i++) if (S.t[i] >= t1) { i1 = i; break; }
        if (i0 < 0 || i1 <= i0) continue;
        let kmh = null;
        if (hatD && isNum(S.d[i0]) && isNum(S.d[i1]) && S.t[i1] > S.t[i0]) kmh = (S.d[i1] - S.d[i0]) / (S.t[i1] - S.t[i0]) * 3.6;
        else { const v = mv(i0, i1); kmh = v ? v * 3.6 : null; }
        zeilen.push({ t0, t1, w: hatW ? mw(i0, i1) : null, hr: mhr(i0, i1), kmh });
      }
      res.zeilen_einheit = "zeit";
    }
    res.zeilen = zeilen;
    return res;
  };

  const lin = (v, a, b, c, d) => c + (v - a) * (d - c) / ((b - a) || 1);
  /** Eine Linie als SVG. was: "y" (Tempo/Watt/km/h) oder "hr". ref: [{wert, name}] gestrichelte Hilfslinien (z. B. LT1/LT2). → Text oder "". */
  RV.svg = function (v, was, ref) {
    if (!v) return "";
    const werte = v.punkte.map((p) => p[was]).filter(isNum);
    if (werte.length < 3) return "";
    const tempo = was === "y" && v.art === "tempo";
    const rs = (ref || []).map((r) => r.wert).filter(isNum);
    const sort = werte.slice().sort((a, b) => a - b), q = (p) => sort[Math.min(sort.length - 1, Math.max(0, Math.round(p * (sort.length - 1))))];
    let lo = q(0.02), hi = q(0.98); const pad = (hi - lo) * 0.08 || 1; lo -= pad; hi += pad;
    for (const r of rs) { if (r < lo) lo = Math.max(r - pad, lo - (hi - lo) * 0.6); if (r > hi) hi = Math.min(r + pad, hi + (hi - lo) * 0.6); }
    const A = RV.achse(lo, hi, 3); if (!A) return "";
    const Wd = 340, H = 104, L = 36, R = 6, T = 6, Bm = 18;
    const kl = (w) => Math.min(A.max, Math.max(A.min, w));                       // Ausreisser (Anlaufen, Schlusssprint) bleiben im Bild
    const X = (t) => lin(t, 0, v.tmax, L, Wd - R), Y = (w) => (tempo ? lin(kl(w), A.min, A.max, T, H - Bm) : lin(kl(w), A.min, A.max, H - Bm, T));   // Tempo: schnell = oben
    const fmt = (w) => (tempo ? pace(w) : komma(Math.round(w)));
    let g = "";
    for (const m of A.marken) g += `<line class="rn-vl-gitter" x1="${L}" x2="${Wd - R}" y1="${Y(m).toFixed(1)}" y2="${Y(m).toFixed(1)}"/><text class="rn-vl-ax" x="${L - 4}" y="${(Y(m) + 3).toFixed(1)}" text-anchor="end">${fmt(m)}</text>`;
    const schritte = [300, 600, 900, 1800, 3600, 7200], st = schritte.find((s) => v.tmax / s <= 6) || 7200;
    for (let t = 0; t <= v.tmax; t += st) {
      const lbl = v.tmax >= 3600 ? `${Math.floor(t / 3600)}:${String(Math.round((t % 3600) / 60)).padStart(2, "0")}` : `${Math.round(t / 60)} min`;
      g += `<line class="rn-vl-gitter v" x1="${X(t).toFixed(1)}" x2="${X(t).toFixed(1)}" y1="${T}" y2="${H - Bm}"/><text class="rn-vl-ax" x="${X(t).toFixed(1)}" y="${H - 4}" text-anchor="${t === 0 ? "start" : "middle"}">${lbl}</text>`;
    }
    for (const r of ref || []) if (isNum(r.wert) && r.wert >= A.min && r.wert <= A.max) g += `<line class="rn-vl-ref" x1="${L}" x2="${Wd - R}" y1="${Y(r.wert).toFixed(1)}" y2="${Y(r.wert).toFixed(1)}"/><text class="rn-vl-reft" x="${Wd - R - 2}" y="${(Y(r.wert) - 3).toFixed(1)}" text-anchor="end">${r.name}</text>`;
    let d = "", offen = false, last = -9;
    for (const p of v.punkte) {
      if (!isNum(p[was])) { offen = false; continue; }
      d += `${offen && p.i - last === 1 ? "L" : "M"}${X(p.t).toFixed(1)},${Y(p[was]).toFixed(1)}`; offen = true; last = p.i;
    }
    const mn = Math.min(...werte), mx = Math.max(...werte);
    const aria = `${was === "hr" ? "Puls" : tempo ? "Tempo" : v.art === "watt" ? "Leistung" : "Geschwindigkeit"} im Verlauf, geglättet über ${komma(Math.round(v.fenster_s / 6) / 10, 1)} Minuten, von ${fmt(tempo ? mx : mn)} bis ${fmt(tempo ? mn : mx)}`;
    return `<svg class="rn-vl-svg ${was === "hr" ? "hr" : "y"}" viewBox="0 0 ${Wd} ${H}" role="img" aria-label="${aria}" preserveAspectRatio="xMidYMid meet">${g}<path class="rn-vl-linie" d="${d}"/></svg>`;
  };

  /** Tabelle der Abschnitte als Text (Zeilen kommen aus RV.verlauf). */
  RV.tabelleHTML = function (v) {
    if (!v || !v.zeilen || !v.zeilen.length) return "";
    const z = v.zeilen;
    if (v.sport === "lauf") {
      const k = (x) => komma(x, Number.isInteger(x) ? 0 : 1);
      return `<div class="rn-tabelle rn-vl-tab"><table><thead><tr><th>Abschnitt</th><th>Zeit</th><th>Tempo</th><th>Puls</th></tr></thead><tbody>${z.map((r) => `<tr><td>${k(r.von)}–${k(r.bis)} km</td><td>${hmm(r.zeit_s)}</td><td>${pace(r.pace_s)}</td><td>${isNum(r.hr) ? komma(Math.round(r.hr)) : "–"}</td></tr>`).join("")}</tbody></table></div>`;
    }
    const mitW = z.some((r) => isNum(r.w));
    const t = (s) => `${Math.floor(s / 3600)}:${String(Math.round((s % 3600) / 60)).padStart(2, "0")}`;
    return `<div class="rn-tabelle rn-vl-tab"><table><thead><tr><th>Zeit</th>${mitW ? "<th>Ø Watt</th>" : ""}<th>Puls</th><th>km/h</th></tr></thead><tbody>${z.map((r) => `<tr><td>${t(r.t0)}–${t(r.t1)}</td>${mitW ? `<td>${isNum(r.w) ? komma(Math.round(r.w)) : "–"}</td>` : ""}<td>${isNum(r.hr) ? komma(Math.round(r.hr)) : "–"}</td><td>${isNum(r.kmh) ? komma(r.kmh, 1) : "–"}</td></tr>`).join("")}</tbody></table></div>`;
  };

  /** Ganzer Block: Linien, Tabelle, Hinweise. ref: { tempo: [{wert,name}], puls: [{wert,name}] } (nur Lauf). */
  RV.html = function (v, ref) {
    if (!v) return `<p class="hint">Aus dieser Aufzeichnung lässt sich kein Verlauf zeichnen.</p>`;
    const r = ref || {}, art = v.art;
    const titel = art === "tempo" ? "Tempo (min/km)" : art === "watt" ? "Leistung (W)" : art === "kmh" ? "Geschwindigkeit (km/h)" : "";
    const fen = v.fenster_s >= 60 ? `${komma(Math.round(v.fenster_s / 6) / 10, Number.isInteger(Math.round(v.fenster_s / 6) / 10) ? 0 : 1)} min` : `${v.fenster_s} s`;
    const y = v.hatY ? RV.svg(v, "y", art === "tempo" ? r.tempo : null) : "", h = v.hatHr ? RV.svg(v, "hr", r.puls) : "";
    const hb = v.haelften;
    const hl = hb ? `<p class="rn-fuss">Nach Distanz geteilt (bei ${komma(hb.km_halb, 1)} km): 1. Hälfte ${pace(hb.pace1_s)}/km${isNum(hb.hr1) ? `, Puls ${komma(Math.round(hb.hr1))}` : ""} → 2. Hälfte ${pace(hb.pace2_s)}/km${isNum(hb.hr2) ? `, Puls ${komma(Math.round(hb.hr2))}` : ""}${hb.diff_s ? ` (${hb.diff_s > 0 ? "+" : "−"}${Math.abs(hb.diff_s)} s/km)` : ""}.</p>` : "";
    if (!y && !h) return `<p class="hint">Aus dieser Aufzeichnung lässt sich kein Verlauf zeichnen.</p>`;
    return `<div class="rn-vl-box">${y ? `<figure class="rn-vl-fig"><figcaption>${titel}</figcaption>${y}</figure>` : ""}${h ? `<figure class="rn-vl-fig"><figcaption>Puls (Schläge/min)</figcaption>${h}</figure>` : ""}
      <p class="rn-fuss">Geglättet über je ${fen}${art === "tempo" ? "; Stillstand zählt nicht ins Tempo" : ""}.${(r.tempo || r.puls) ? " Gestrichelt: LT1 und LT2 des aktiven Zonenprofils." : ""}</p>${hl}${RV.tabelleHTML(v)}
      ${v.zeilen && v.zeilen.length ? `<p class="rn-fuss">${v.sport === "lauf" ? "Zeit je Abschnitt inklusive Stehen; der Puls steigt bei konstantem Tempo gegen Ende meist an." : "Abschnitte mit gleichmässiger Leistung vergleichen, nicht das Mittel der ganzen Fahrt."}</p>` : ""}</div>`;
  };

  if (typeof window !== "undefined") window.RV = RV;
  if (typeof module !== "undefined" && module.exports) module.exports = RV;
})();
