/* Ironman Notebook – V5.6 Analyse-Rechenkern (ohne DOM, in Node testbar).
 * Aktivitäts-Explorer (explorer-1.0): Reihe entpacken, Kennzahlen eines Abschnitts, NP, Drift, Intervalle, Blockvergleich.
 * Geplant/Ist (plan-1.0, aus tools/serien.py), Ermüdungsresistenz (ermuedung-1.0), RPE/Belastung (rpe-1.0),
 * Energie (energie-1.0), Saison (saison-1.2). Unbekannt bleibt unbekannt (null), nie 0. */
(function (root, factory) {
  const AN = factory(root.FK || (typeof require === "function" ? require("./formkurve.js") : null));
  if (typeof module === "object" && module.exports) module.exports = AN;
  root.AN = AN;
})(typeof window !== "undefined" ? window : globalThis, function (FK) {
  "use strict";
  const ZEIT = typeof module === "object" && module.exports ? require("./zeit.js") : (typeof window !== "undefined" ? window : globalThis).ZEIT;   // V9.29.0 zeitformat-1.0
  const AN = {};
  AN.VERSIONS = { score: "score-ziel-1.0", score_farbe: "score-farbe-1.0", explorer: "explorer-1.0", intervalle: "intervalle-1.0", plan: "plan-1.0", ermuedung: "ermuedung-1.0", rpe: "rpe-1.0", energie: "energie-1.0", saison: "saison-1.2", laktat_hf: "laktat-hf-1.0" };
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const mean = (a) => { let s = 0, n = 0; for (const x of a) if (isNum(x)) { s += x; n++; } return n ? s / n : null; };
  const maxOf = (a) => { let m = null; for (const x of a) if (isNum(x) && (m == null || x > m)) m = x; return m; };
  const median = (a) => { const v = a.filter(isNum).sort((x, y) => x - y); if (!v.length) return null; const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
  AN.util = { mean, median, isNum };

  /* ---------------- Reihe (serie-1.0) entpacken ---------------- */
  /** JSON aus tools/serien.py → {dt, t[], hr[], w[], cad[], v[] (m/s), alt[] (m), d[] (m), tw[], laps, len, wkt}. */
  AN.decode = function (R) {
    const dt = R.dt || 2, t = [];
    for (const [b0, n] of R.seg || []) for (let j = 0; j < n; j++) t.push((b0 + j) * dt);
    // Nur Listen sind Kanäle ("v" = Tempo in cm/s; die Formatversion steht unter "ver" – ein Text unter "v" wird nie als Kanal gelesen)
    const ch = (k, f) => (Array.isArray(R[k]) ? R[k].map((x) => (x == null ? null : f ? f(x) : x)) : null);
    return { id: R.id, sport: R.sport, dt, t0: R.t0, t, n: t.length, hr: ch("hr"), w: ch("w"), cad: ch("cad"), v: ch("v", (x) => x / 100),
      alt: ch("alt", (x) => x / 10), d: ch("d"), tw: ch("tw"), laps: R.laps || [], len: R.len || [], wkt: R.wkt || null };
  };
  /** Dateiname der Reihe in serien/: erste 24 Hex-Zeichen von SHA-256("<serien_salz>:<Schlüssel>") – gleich wie
   *  tools/serienlib.mjs. serien_salz (128 Bit, Zufall) steht nur verschlüsselt in den Daten, die Namen verraten also keine IDs. */
  /** Schlüssel einer Aktivität für den Dateinamen (V5.7.1): Garmin-ID (gid, «g…»), sonst die ID – bleibt beim Monatsexport gleich. */
  AN.serieKey = (a) => String((a && a.gid) || (a && a.id));
  AN.serieName = async function (salz, id) {
    const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salz}:${id}`)));
    return Array.from(h.slice(0, 12), (b) => b.toString(16).padStart(2, "0")).join("");
  };
  /** Index der Probe zur Zeit ts (Sekunden ab Start), nächstgelegen. */
  AN.idxAt = function (S, ts) {
    const t = S.t; let lo = 0, hi = t.length - 1;
    if (!t.length) return -1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (t[m] <= ts) lo = m; else hi = m; }
    return Math.abs(t[hi] - ts) < Math.abs(t[lo] - ts) ? hi : lo;
  };

  /* ---------------- Kennzahlen ---------------- */
  /** Normierte Leistung: 30-s-Mittel, 4. Potenz, Wurzel. Lücken (null) beenden das gleitende Fenster. */
  AN.np = function (w, dt) {
    const k = Math.max(1, Math.round(30 / (dt || 1))); let s = 0, q = [], acc = 0, n = 0;
    for (const x of w) {
      if (!isNum(x)) { s = 0; q = []; continue; }
      q.push(x); s += x; if (q.length > k) s -= q.shift();
      if (q.length === k) { acc += Math.pow(s / k, 4); n++; }
    }
    return n ? Math.pow(acc / n, 0.25) : null;
  };
  /** Höhenmeter mit Hysterese (gegen Rauschen). */
  AN.hm = function (alt, schwelle) {
    schwelle = schwelle || 2; let up = 0, down = 0, ref = null;
    for (const a of alt || []) { if (!isNum(a)) continue; if (ref == null) { ref = a; continue; } const d = a - ref; if (d >= schwelle) { up += d; ref = a; } else if (d <= -schwelle) { down -= d; ref = a; } }
    return { up, down };
  };
  /** Kennzahlen für den Abschnitt [i0, i1] (Indizes, einschliesslich). Für jede Grösse nur vorhandene Werte; fehlt sie, null. */
  AN.stats = function (S, i0, i1) {
    i0 = Math.max(0, i0 | 0); i1 = Math.min(S.n - 1, i1 == null ? S.n - 1 : i1 | 0);
    if (i1 < i0) return null;
    const sl = (a) => (a ? a.slice(i0, i1 + 1) : []), dt = S.dt;
    const w = sl(S.w), hr = sl(S.hr), v = sl(S.v), cad = sl(S.cad), alt = sl(S.alt), d = sl(S.d);
    const dauer = S.t[i1] - S.t[i0] + dt, bewegt = (S.v ? v.filter((x) => isNum(x) && x > 0.5).length : (S.w ? w.filter((x) => isNum(x) && x > 0).length : hr.filter(isNum).length)) * dt;
    const d0 = d.find(isNum), d1 = [...d].reverse().find(isNum), strecke = isNum(d0) && isNum(d1) ? d1 - d0 : null;
    const wm = S.w ? mean(w.map((x) => (isNum(x) ? x : null))) : null, np = S.w ? AN.np(w, dt) : null;
    const k30 = Math.max(1, Math.round(30 / dt));
    const hrA = mean(hr.slice(0, k30)), hrE = mean(hr.slice(-k30)), hrm = mean(hr);
    const halbe = (arr) => [arr.slice(0, arr.length >> 1), arr.slice(arr.length >> 1)];
    let drift = null, driftGrund = null;
    // Drift nur bei gleichmässiger Belastung sinnvoll: Rad VI ≤ 1.10, Laufen 30-s-Tempo mit Variationskoeffizient ≤ 15 %
    const vi0 = S.w && wm > 50 ? AN.np(w, dt) / wm : null;
    const vv = S.v ? v.filter(isNum) : [], vmean = vv.length ? vv.reduce((x, y) => x + y, 0) / vv.length : null;
    const vcv = vmean ? Math.sqrt(vv.reduce((x, y) => x + (y - vmean) ** 2, 0) / vv.length) / vmean : null;
    const gleich = S.w && wm > 50 ? isNum(vi0) && vi0 <= 1.10 : isNum(vcv) && vcv <= 0.15;
    if (!gleich) driftGrund = "nicht sinnvoll: Belastung ungleichmässig";
    else if (hr.filter(isNum).length > 0.8 * hr.length && hr.length * dt >= 600) {
      const [h1, h2] = halbe(hr), out = S.w && wm > 50 ? halbe(w) : S.v ? halbe(v) : null;
      if (out) { const e1 = mean(out[0]) / mean(h1), e2 = mean(out[1]) / mean(h2); if (isNum(e1) && isNum(e2) && e1 > 0) drift = 100 * (e1 - e2) / e1; }
    }
    const vm = S.v ? mean(v) : null, H = AN.hm(alt);
    return { i0, i1, von: S.t[i0], bis: S.t[i1] + dt, dauer, bewegt, strecke, w: wm, wmax: S.w ? maxOf(w) : null, np,
      vi: np && wm ? np / wm : null, hr: hrm, hrmax: maxOf(hr), hrA, hrE, dhr: isNum(hrA) && isNum(hrE) ? hrE - hrA : null,
      wproschlag: wm && hrm ? wm / hrm : null, drift, driftGrund, v: vm, vmax: S.v ? maxOf(v) : null,
      pace: vm && vm > 0.3 ? 1000 / vm : null, mproschlag: vm && hrm ? vm * 60 / hrm : null, cad: S.cad ? mean(cad.map((x) => (x > 0 ? x : null))) : null,
      hm_auf: S.alt ? H.up : null, hm_ab: S.alt ? H.down : null };
  };
  /* ---------------- Intervalle und Pausen (intervalle-1.0) ---------------- */
  /** Automatisch: Runden mit Workout-Schritt, sonst Abschnitte über 115 % des Medians (30-s-Mittel), ≥ 60 s,
   *  Lücken < 20 s überbrückt. Pausen: Zeitlücken ≥ 30 s (Timer gestoppt) und Stillstand ≥ 30 s. */
  AN.intervalle = function (S) {
    const out = [], dt = S.dt;
    if (S.laps && S.laps.some((L) => L.length > 3 && L[3] != null)) {
      for (const L of S.laps) { const i0 = AN.idxAt(S, L[0]), i1 = AN.idxAt(S, L[1] - dt); if (i1 > i0) out.push({ i0, i1, quelle: "Runde/Workout-Schritt", schritt: L[3], typ: ({ 1: "Pause", 2: "Einlaufen", 3: "Auslaufen", 4: "Erholung" }[L[2]]) || "Intervall" }); }
      return { liste: out, quelle: "Runden aus dem Workout" };
    }
    const sig = S.w && S.w.some((x) => x > 0) ? S.w : S.v;
    if (!sig) return { liste: [], quelle: "keine Leistungs- oder Tempodaten" };
    const k = Math.max(1, Math.round(30 / dt)), sm = [];
    let s = 0, q = [];
    for (const x of sig) { const y = isNum(x) ? x : 0; q.push(y); s += y; if (q.length > k) s -= q.shift(); sm.push(s / q.length); }
    const ref = median(sm.filter((x) => x > (sig === S.w ? 30 : 0.8)));
    if (!ref) return { liste: [], quelle: "zu wenig Bewegung" };
    const thr = ref * 1.15, minN = Math.round(60 / dt), gapN = Math.round(20 / dt);
    let i = 0;
    while (i < sm.length) {
      if (sm[i] < thr) { i++; continue; }
      let j = i, last = i;
      while (j < sm.length && (sm[j] >= thr || j - last <= gapN)) { if (sm[j] >= thr) last = j; j++; }
      if (last - i + 1 >= minN) out.push({ i0: Math.max(0, i - Math.round(k / 2)), i1: Math.min(S.n - 1, last - Math.round(k / 2)), quelle: "erkannt (> 115 % des Medians)", typ: "Intervall" });
      i = j;
    }
    return { liste: out, quelle: `erkannt: 30-s-Mittel über ${Math.round(thr)}${sig === S.w ? " W" : " m/s"} (115 % des Medians), ≥ 60 s` };
  };
  /** kurz-saetze-1.0 (V9.99.150): Sätze kurzer Intervalle (30/15, 40/20 …) aus den Sekundenwerten, für Fahrten ohne Schritte der Uhr (Zwift). Belastung = mindestens drei Viertel des 95-%-Werts der Leistung, 14 bis 90 s
   *  lang (Lücken bis 4 s überbrückt); ab 90 s Abstand beginnt ein neuer Satz; Sätze unter 3 Belastungen zählen nicht (Antritte). → [{ n, w (Ø Watt der Belastungen) }] oder null (keine Leistung, zu kurz, zu grob). */
  AN.kurzSaetze = function (S) {
    if (!S || !Array.isArray(S.w) || !(S.dt > 0) || S.dt > 5) return null;
    const dt = S.dt, w = S.w.map((x) => (isNum(x) ? x : 0)), n = w.length, zeit = (i) => (S.t && isNum(S.t[i]) ? S.t[i] : i * dt), hoch = w.filter((x) => x > 50).sort((a, b) => a - b);
    if (hoch.length * dt < 600) return null;
    const thr = 0.75 * hoch[Math.floor(0.95 * hoch.length)], out = []; let vor = null;
    for (let i = 0; i < n; i++) {
      if (w[i] < thr) continue;
      let j = i, last = i; while (j < n && (w[j] >= thr || (j - last) * dt <= 4)) { if (w[j] >= thr) last = j; j++; }
      const d = (last - i + 1) * dt;
      if (d >= 14 && d <= 90) { if (vor == null || zeit(i) - zeit(vor) >= 90) out.push([]); let s = 0; for (let k = i; k <= last; k++) s += w[k]; out[out.length - 1].push(s / (last - i + 1)); vor = last; }
      i = last;
    }
    return out.filter((x) => x.length >= 3).map((x) => ({ n: x.length, w: Math.round(mean(x)) }));
  };
  AN.pausen = function (S) {
    const out = [], dt = S.dt;
    for (let k = 1; k < S.n; k++) if (S.t[k] - S.t[k - 1] >= 30) out.push({ von: S.t[k - 1] + dt, bis: S.t[k], art: "Timer gestoppt" });
    if (S.v) { let st = null; for (let k = 0; k <= S.n; k++) { const still = k < S.n && isNum(S.v[k]) && S.v[k] < 0.3; if (still && st == null) st = k; if (!still && st != null) { if ((k - st) * dt >= 30) out.push({ von: S.t[st], bis: S.t[k - 1] + dt, art: "Stillstand" }); st = null; } } }
    return out.sort((a, b) => a.von - b.von);
  };
  /** Manuelle Korrektur anwenden: {zeiten: [[von, bis, typ]]} ersetzt die automatische Liste ganz. */
  AN.mitKorrektur = function (S, auto, korr) {
    if (!korr || !korr.zeiten) return auto;
    return { liste: korr.zeiten.map(([a, b, typ]) => ({ i0: AN.idxAt(S, a), i1: AN.idxAt(S, b), quelle: "von Hand", typ: typ || "Intervall" })).filter((x) => x.i1 > x.i0), quelle: "von Hand korrigiert" };
  };

  /* ---------------- Laktat einem Abschnitt zuordnen ---------------- */
  /** Messpunkt zur Zeit ts: Abschnitt = das Intervall, das ts enthält oder direkt davor endet (≤ 60 s), sonst die letzten 5 min. */
  /** V7.6.2 laktat-hf-1.0 (Silas' Wunsch vom 17.11.2026): Puls aus der Aufzeichnung für die «min» Minuten vor der Messung (10, 15 oder 20) –
   *  für Einheiten nach Puls (Skitour, Wandern, Langlauf, Grundlage), wo es kein Intervall gibt. Beginnt die Aufzeichnung später, ab Start. */
  AN.laktatFenster = function (S, ts, min) {
    const m = [10, 15, 20].includes(min) ? min : 10, i1 = AN.idxAt(S, ts), i0 = AN.idxAt(S, Math.max(0, ts - m * 60));
    return { i0, i1, fenster_s: m * 60, grund: `${ZEIT.min(m)} vor der Messung (Puls aus der Aufzeichnung, ${AN.VERSIONS.laktat_hf})` };
  };
  /** Pulsanstieg im Abschnitt wie beim Kurzcheck: Ø Puls der 2. Hälfte gegenüber der 1. Hälfte in % (eine Nachkommastelle). */
  AN.pulsAnstieg = function (S, i0, i1) {
    if (!S.hr || i1 - i0 < 2) return null;
    const h = S.hr.slice(i0, i1 + 1), m = h.length >> 1, a = mean(h.slice(0, m)), b = mean(h.slice(m));
    return isNum(a) && isNum(b) && a > 0 ? Math.round(1000 * (b / a - 1)) / 10 : null;
  };
  /** V9.26.1 laktat-eingabe-1.0: Zeit der Messung aus dem Eingabefeld lesen (Sekunden seit Start der Aufzeichnung, mit Timer-Pausen wie die Zeitachse).
   *  Drei Teile = h:mm:ss; eine Zahl = Minuten («70»); zwei Teile = h:mm, wenn die Aufzeichnung mindestens 1 h dauert und die Zeit darin liegt (1:10 bei einer Fahrt von 1:30 h = 1 h 10 min),
   *  sonst min:s (12:30 = 12 min 30 s). Vorher las die Seite «1:10» immer als 1 min 10 s und nahm dann das Einfahren statt der 20 min vor Minute 70.
   *  Gibt { t, art } zurück oder null (nicht lesbar: Buchstaben, Minuten oder Sekunden ab 60 ausser im ersten Teil, leer). Die Seite zeigt die gelesene Zeit immer als h:mm:ss. */
  AN.zeitLesen = function (text, dauer_s) {
    const s = String(text == null ? "" : text).replace(/\s+/g, "");
    if (!/^\d{1,3}(:\d{1,2}){0,2}$/.test(s)) return null;
    const p = s.split(":").map(Number);
    if (p.length === 1) return { t: p[0] * 60, art: "min" };
    if (p.length === 3) return p[1] < 60 && p[2] < 60 ? { t: p[0] * 3600 + p[1] * 60 + p[2], art: "h:mm:ss" } : null;
    if (p[1] >= 60) return null;
    const hm = p[0] * 3600 + p[1] * 60;
    if (isNum(dauer_s) && dauer_s >= 3600 && hm <= dauer_s + 60) return { t: hm, art: "h:mm" };
    return { t: p[0] * 60 + p[1], art: "min:s" };
  };
  AN.laktatAbschnitt = function (S, ts, liste) {
    const hit = (liste || []).find((x) => S.t[x.i0] <= ts && ts <= S.t[x.i1] + S.dt) || (liste || []).filter((x) => S.t[x.i1] <= ts && ts - S.t[x.i1] <= 60).pop();
    if (hit) return { i0: hit.i0, i1: hit.i1, grund: "Intervall, in dem oder direkt nach dem gemessen wurde" };
    const i1 = AN.idxAt(S, ts), i0 = AN.idxAt(S, ts - 300);
    return { i0, i1, grund: "letzte 5 min vor der Messung (kein Intervall gefunden)" };
  };

  /* ---------------- Ermüdungsresistenz (ermuedung-1.0) ---------------- */
  /** Je Fahrt: Puls bei gleicher Leistung früh (Start < 90 min) gegenüber spät (Start ≥ 150 min), Leistung ±10 W. */
  AN.ermuedungRad = function (fr) {
    if (!fr || !fr.bl) return null;
    const fr1 = fr.bl.filter((b) => b[0] < 90), sp = fr.bl.filter((b) => b[0] >= 150);
    let best = null;
    for (const a of fr1) for (const b of sp) { const dw = Math.abs(b[1] - a[1]); if (dw <= 10 && (!best || dw < best.dw)) best = { dw, frueh: a, spaet: b }; }
    if (!best) return { status: "nicht vergleichbar", grund: fr1.length && sp.length ? "keine Blöcke mit ähnlicher Leistung (±10 W) früh und spät" : "kein gleichmässiger Block früh und spät (≥ 2.5 h)" };
    const d = best.spaet[2] - best.frueh[2];
    return { status: "ok", dhr: d, frueh: best.frueh, spaet: best.spaet, ef_frueh: best.frueh[1] / best.frueh[2], ef_spaet: best.spaet[1] / best.spaet[2],
      ef_rel: (best.spaet[1] / best.spaet[2]) / (best.frueh[1] / best.frueh[2]) - 1 };
  };
  AN.ermuedungLauf = function (fr) {
    if (!fr || !fr.bl) return null;
    const fr1 = fr.bl.filter((b) => b[0] < 40), sp = fr.bl.filter((b) => b[0] >= 60);
    let best = null;
    for (const a of fr1) for (const b of sp) { const dp = Math.abs(b[1] - a[1]); if (dp <= 10 && (!best || dp < best.dp)) best = { dp, frueh: a, spaet: b }; }
    if (!best) return { status: "nicht vergleichbar", grund: "kein gleichmässiger flacher Block früh (< 40 min) und spät (≥ 60 min) im gleichen Tempo (±10 s/km)" };
    return { status: "ok", dhr: best.spaet[2] - best.frueh[2], frueh: best.frueh, spaet: best.spaet };
  };
  /** Leistung nach X Stunden relativ zur frischen besten 20-min-Leistung derselben Fahrt (nur Fahrten, die so lange dauerten). */
  AN.dauerleistung = function (fr) {
    if (!fr || !fr.p20 || !isNum(fr.p20[0])) return null;
    const [p0, p2, p3, p4, p5] = fr.p20;
    const rel = (p) => (isNum(p) ? p / p0 : null);
    return { p0, nach: { 2: p2, 3: p3, 4: p4, 5: p5 }, rel: { 2: rel(p2), 3: rel(p3), 4: rel(p4), 5: rel(p5) } };
  };

  /** Frühere Ausführungen desselben Workouts (gleicher Name): Hauptteil (längster aktiver Schritt) Ø W bzw. Pace und Puls. */
  AN.hauptteil = (W) => (W && W.schritte ? W.schritte.filter((r) => r.typ === "aktiv" || r.typ === "intervall").sort((x, y) => (y.ist_s || 0) - (x.ist_s || 0))[0] || null : null);
  /** V9.99.123 score-ziel-1.0 (Plan-Prüfung 4.3; Auftrag claude/auftrag-score.md): Anteil der GEPLANTEN Zeit, die im Zielbereich lag = Summe je Schritt (Zeit im Ziel, höchstens die Schrittdauer) ÷ geplante Gesamtdauer.
   *  Ein abgebrochenes Workout (8 von 50 Intervallminuten, Rest frei gelaufen) zeigt so einen tiefen Wert, nicht «95 % im Ziel»; Überlänge gibt keinen Bonus. Schritte ohne Zielwert zählen mit ihrer gemachten Zeit
   *  (höchstens die Plandauer), nicht gemachte Schritte mit 0. Ohne bekannte Plandauer (Schritte nach Distanz oder «bis Taste») oder ohne Schritte: null («kein Score», nie eine falsche Zahl).
   *  → { score 0–100, ziel_s, plan_s, ist_s, abgebrochen (weniger als 90 % der Plandauer gemacht) } | null */
  AN.wkScore = function (W) {
    if (!W || !Array.isArray(W.schritte) || !W.schritte.length || !isNum(W.plan_s) || W.plan_s <= 0) return null;
    let ziel = 0, ist = 0;
    for (const r of W.schritte) {
      if (!isNum(r.ist_s) || r.ist_s < 0 || !isNum(r.plan_s) || r.plan_s <= 0) return null;
      const im = isNum(r.im_ziel) ? Math.max(0, Math.min(100, r.im_ziel)) / 100 : 1;
      ziel += Math.min(r.ist_s * im, r.plan_s); ist += Math.min(r.ist_s, r.plan_s);
    }
    return { score: Math.min(100, Math.round((100 * ziel) / W.plan_s)), ziel_s: Math.round(ziel), plan_s: W.plan_s, ist_s: Math.round(ist), abgebrochen: ist < 0.9 * W.plan_s };
  };
  /** V9.99.137 score-farbe-1.0: Farbstufe des Scores für die Anzeige – ab 70 «gut» (grün), 40–69 «mittel» (gelb), darunter «tief» (grau, nie rot: ein tiefer Wert ist kein Fehler). Reine Anzeige, keine Rechenregel liest sie. */
  AN.scoreStufe = (s) => (typeof s === "number" && isFinite(s) ? (s >= 70 ? "gut" : s >= 40 ? "mittel" : "tief") : null);
  AN.gleicheEinheiten = function (acts, a) {
    const norm = (x) => String(x || "").toLowerCase().replace(/\s+/g, " ").trim();
    if (!a || !a.wk || !a.wk.name) return [];
    return (acts || []).filter((b) => b !== a && b.wk && b.sport === a.sport && norm(b.wk.name) === norm(a.wk.name) && b.date < a.date)
      .sort((x, y) => y.date.localeCompare(x.date)).map((b) => {
        const h = AN.hauptteil(b.wk);
        const mss = (s) => { s = Math.round(s); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
        const wert = h ? (isNum(h.w) && b.sport === "rad" ? `${Math.round(h.w)} W` : isNum(h.v) && h.v > 0 ? (b.sport === "schwimm" ? `${mss(100 / h.v)} /100 m` : `${mss(1000 / h.v)} /km`) : null) : null;   // V9.99.123: Schwimmen je 100 m, nie «–»
        return { id: b.id, date: b.date, haupt: h, text: h ? [wert ? `${wert}${isNum(h.hr) ? " bei " + h.hr + " bpm" : ""}` : isNum(h.hr) ? `Ø ${h.hr} bpm` : "ohne Messwerte", isNum(h.im_ziel) ? `${h.im_ziel} % im Ziel` : null].filter(Boolean).join(", ") : "ohne Hauptteil" };
      });
  };

  /* ---------------- Subjektiv (rpe-1.0) ---------------- */
  /** Session-RPE (Foster): RPE × Bewegungsminuten. */
  AN.srpe = (rpe, mv_s) => (isNum(rpe) && isNum(mv_s) ? Math.round(rpe * mv_s / 60) : null);
  /** Individueller Zusammenhang Morgenwert ↔ RPE (Spearman), erst ab n ≥ 20 Einträgen mit beiden Werten. */
  AN.rang = function (xs, ys) {
    const n = xs.length; if (n < 3) return null;
    const rk = (a) => { const o = a.map((v, i) => [v, i]).sort((p, q) => p[0] - q[0]), r = new Array(n); for (let i = 0; i < n;) { let j = i; while (j + 1 < n && o[j + 1][0] === o[i][0]) j++; for (let k = i; k <= j; k++) r[o[k][1]] = (i + j) / 2 + 1; i = j + 1; } return r; };
    const rx = rk(xs), ry = rk(ys), mx = mean(rx), my = mean(ry);
    let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < n; i++) { sxy += (rx[i] - mx) * (ry[i] - my); sxx += (rx[i] - mx) ** 2; syy += (ry[i] - my) ** 2; }
    return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
  };

  /* ---------------- Energie (energie-1.0) ---------------- */
  /** Rad: Arbeit kJ = Ø W × Bewegungszeit; Energieverbrauch kcal ≈ kJ × 1/(4.184 × 0.22…0.25) (Bruttowirkungsgrad, Annahme).
   *  Ohne Leistung: Garmin-Kalorien, falls vorhanden; sonst unbekannt. Nie erfunden: Herkunft immer dabei. */
  AN.energie = function (a, garminKcal) {
    if (a && a.sport === "rad" && isNum(a.watt) && isNum(a.mv || a.dur)) {
      const kj = a.watt * (a.mv || a.dur) / 1000;
      return { kj: Math.round(kj), kcal: [Math.round(kj / (4.184 * 0.25)), Math.round(kj / (4.184 * 0.22))], quelle: "aus Leistung (Ø W × Bewegungszeit), Wirkungsgrad 22–25 % angenommen" };
    }
    if (isNum(garminKcal)) return { kcal: [garminKcal, garminKcal], quelle: "Garmin-Schätzung (Puls, Profil)" };
    return { kcal: null, quelle: "unbekannt" };
  };

  /* ---------------- Saison (saison-1.2) ---------------- */
  /** Phasen rückwärts vom Hauptwettkampf: Taper 2 Wochen, Wettkampfspezifisch 8, Aufbau 2 × 8, davor Grundlage. B-Rennen: Woche mit
   *  Mini-Taper, die Woche danach Erholung. saison-1.2 (Audit V6.4, B1): auch der 3:1-Rhythmus ist fest am Hauptrennen verankert – rückwärts ab
   *  der Woche vor dem Taper ist jede 4. Woche Erholung (die drei Wochen vor dem Taper sind Belastungswochen). Eine Erholungswoche aus dem
   *  Rhythmus entfällt in der Woche vor einem B-Rennen und in den zwei Wochen nach dessen Erholungswoche (sonst drei leichte Wochen in Folge
   *  bzw. nur eine Belastungswoche dazwischen). Bis 1.1 begann der Rhythmus bei «heute» und rückte jede Woche weiter. Nur Rennen ab der
   *  laufenden Woche können Hauptrennen sein. wochen = ab der laufenden Woche; alle = dazu die Wochen von Aufbau bis Taper davor; ab = Beginn
   *  der laufenden Phase (Grundlage: die laufende Woche). Je Woche phaseNr/phaseN = Woche x von y der Phase (Grundlage ohne festen Beginn: null).
   *  Nur Vorschlag, frei änderbar. */
  AN.saison = function (heute, rennen, opt) {
    opt = Object.assign({ taper: 2, spezifisch: 8, aufbau: 16, rhythmus: 4 }, opt || {});
    if (!FK || !heute) return null;
    const wk = (d) => FK.addDays(d, -((new Date(d + "T12:00:00Z").getUTCDay() + 6) % 7));   // Montag der Woche
    const nWo = (a, b) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 6048e5);
    const w0 = wk(heute);
    const A = (rennen || []).filter((r) => r && r.date && r.prio !== "C").sort((x, y) => x.date.localeCompare(y.date));
    const kommend = A.filter((r) => wk(r.date) >= w0);
    const haupt = kommend.find((r) => r.prio === "A") || kommend[kommend.length - 1];
    if (!haupt) return null;
    const ziel = wk(haupt.date), T = opt.taper, SP = T + opt.spezifisch, AU = SP + opt.aufbau, rest = (d) => nWo(d, ziel);
    const basis = (d) => { const r = rest(d); return r < T ? "Taper" : r < SP ? "Wettkampfspezifisch" : r < AU ? "Aufbau" : "Grundlage"; };
    const nr = (d) => { const r = rest(d); return r < T ? [T - r, T] : r < SP ? [SP - r, opt.spezifisch] : r < AU ? [AU - r, opt.aufbau] : [null, null]; };
    const bWo = new Map(), bErh = new Map();                 // B-Rennen (auch vergangene) vor dem Taper des Hauptrennens
    for (const r of A) { const m = wk(r.date); if (r !== haupt && m <= ziel && rest(m) >= T && !bWo.has(m)) bWo.set(m, r); }
    for (const [m, r] of bWo) { const n = FK.addDays(m, 7); if (!bWo.has(n) && rest(n) >= T) bErh.set(n, r); }   // zwei in Folge: nach dem zweiten
    const ohneRhythmus = (d) => bWo.has(FK.addDays(d, 7)) || bErh.has(FK.addDays(d, -7)) || bErh.has(FK.addDays(d, -14));
    const start = [w0, FK.addDays(ziel, -7 * (AU - 1))].sort()[0], alle = [];
    for (let d = start; d <= ziel; d = FK.addDays(d, 7)) {
      const [n, N] = nr(d), w = { woche: d, phase: basis(d), erholung: false, phaseNr: n, phaseN: N,
        rennen: (rennen || []).filter((r) => r && r.date >= d && r.date <= FK.addDays(d, 6)).map((r) => r.short || r.name) };
      if (w.phase !== "Taper") {
        if (bWo.has(d)) { w.basis = w.phase; w.phase = "B-Rennen (Mini-Taper)"; }
        else if (bErh.has(d)) { const b = bErh.get(d); w.erholung = true; w.grund = "nach " + (b.short || b.name); }
        else if ((rest(d) - T + 1) % opt.rhythmus === 0 && !ohneRhythmus(d)) { w.erholung = true; w.grund = `${opt.rhythmus - 1}:1-Rhythmus`; }
      }
      alle.push(w);
    }
    const n0 = nr(w0)[0], ab = n0 ? FK.addDays(w0, -7 * (n0 - 1)) : w0;
    return { haupt, wochen: alle.filter((w) => w.woche >= w0), alle, ab, regel: AN.VERSIONS.saison,
      annahmen: `Taper ${opt.taper} Wochen, wettkampfspezifisch ${opt.spezifisch}, Aufbau ${opt.aufbau}; Erholung jede ${opt.rhythmus}. Woche, fest ab ${haupt.short || haupt.name} gezählt (die ${opt.rhythmus - 1} Wochen vor dem Taper sind Belastung); B-Rennen mit Mini-Taper und Erholungswoche danach` };
  };
  /** Stunden je Woche (seit saison-1.1, V6.4 ausgelagert aus js/v56.js): linear von «jetzt» bis zur Spitzenwoche vor dem Taper;
   *  Erholungswochen 65 %, Woche mit B-Rennen 50 %, Taper 60 % und 40 % der Spitze; auf halbe Stunden gerundet. W = AN.saison(…).wochen. */
  AN.saisonStunden = function (W, jetzt, spitze) {
    const iT = W.findIndex((w) => w.phase === "Taper"), N = iT > 0 ? iT : W.length;
    return W.map((w, i) => {
      if (w.phase === "Taper") return Math.round(spitze * (i === W.length - 1 ? 0.4 : 0.6) * 2) / 2;
      const ziel = jetzt + (spitze - jetzt) * Math.min(1, i / Math.max(1, N - 1));
      return Math.round(ziel * (w.erholung ? 0.65 : w.phase.startsWith("B-Rennen") ? 0.5 : 1) * 2) / 2;
    });
  };
  /** Vorbelegung (seit saison-1.1): «jetzt» = Median der 8 abgeschlossenen Wochen vor der Woche von «heute» (Schwimmen, Rad, Laufen; ohne Daten
   *  8 h), «Spitze» = grösserer Wert aus 1.35 × jetzt und dem Ø der 4 grössten Wochen der 52 davor – nie über die eigene Erfahrung hinaus
   *  geraten. Werte von der Seite gehen vor. 1.1: die laufende Woche zählt nicht mehr mit (vorher halbe Woche im Median) – so bleibt der
   *  Vorschlag die ganze Woche gleich und lässt sich für vergangene Wochen genau so nachrechnen (vergleich-1.1). 1.2 (Audit V6.4 B16): jede der
   *  8 Wochen zählt, auch ohne Schwimmen, Rad und Laufen (0 h, z. B. Pause oder nur Skitouren) – nach einer Pause beginnt der Vorschlag tiefer;
   *  Wochen vor der ersten Aktivität in den Daten zählen nicht (keine Daten ist keine Pause). */
  /** V8.4.1 sportart-1.0: sportarten = Sportarten des Plans (Standard Schwimmen, Rad, Laufen); «jetzt» und «Spitze» nur aus ihren Stunden. */
  AN.saisonVorgaben = function (acts, heute, lokal, sportarten) {
    lokal = lokal || {};
    const SP = Array.isArray(sportarten) && sportarten.length ? sportarten : ["rad", "lauf", "schwimm"], sum = (r) => SP.reduce((x, k) => x + (r[k] || 0), 0) + (SP.includes("rad") ? r.tour || 0 : 0);      // touren-zaehlen-1.0: Skitour, Langlauf, Wandern in Rad-Stunden
    const wkM = (d) => FK.addDays(d, -((new Date(d + "T12:00:00Z").getUTCDay() + 6) % 7));
    const mo = wkM(heute), bis = FK.addDays(mo, -1);
    const erste = (acts || []).reduce((m, a) => (a && a.date && (!m || a.date < m) ? a.date : m), null);
    const von8 = erste ? [FK.addDays(mo, -56), wkM(erste)].sort()[1] : mo;
    const ist8 = AN.wochenIst(acts, von8, bis), h8 = [];
    for (let d = von8; d < mo; d = FK.addDays(d, 7)) { const r = ist8.get(d); h8.push(r ? sum(r) : 0); }
    const j52 = AN.wochenIst(acts, FK.addDays(mo, -364), bis), h52 = [...j52.values()].map(sum).sort((a, b) => b - a);
    const top4 = h52.length >= 4 ? (h52[0] + h52[1] + h52[2] + h52[3]) / 4 : null;
    const jetzt = isNum(lokal.jetzt) ? lokal.jetzt : h8.length ? Math.round(median(h8) * 2) / 2 : 8;
    const spitze = isNum(lokal.spitze) ? lokal.spitze : Math.round(Math.max(jetzt * 1.35, top4 || 0) * 2) / 2;
    return { jetzt, spitze, h8, h52, top4, ist8 };
  };
  /** Ist-Stunden je Woche und Sportart (Bewegungszeit) aus den Aktivitäten. */
  const _mo = new Map();   // rechenzeit-1.0: Montag der Woche zu einem Datum (reine Funktion, viele Einheiten am gleichen Tag)
  const montagVon = (datum) => {
    let mo = _mo.get(datum);
    if (mo === undefined) { mo = FK.addDays(datum, -((new Date(datum + "T12:00:00Z").getUTCDay() + 6) % 7)); if (_mo.size > 20000) _mo.clear(); _mo.set(datum, mo); }
    return mo;
  };
  AN.wochenIst = function (acts, von, bis) {
    const m = new Map();
    for (const a of acts || []) {
      if (a.date < von || a.date > bis) continue;
      const mo = montagVon(a.date);
      const r = m.get(mo) || { rad: 0, lauf: 0, schwimm: 0, andere: 0, tour: 0, tourH: 0, tss: 0, lang: 0, koppel: 0 };
      const h = (a.mv || a.dur || 0) / 3600, k = ["rad", "lauf", "schwimm"].includes(a.sport) ? a.sport : "andere";
      r[k] += h; r.tss += a.tss || 0;
      if (k === "andere" && FK.tourStunden) { r.tour += FK.tourStunden(a); if (FK.istTour(a)) r.tourH += h; }     // touren-zaehlen-1.0: tour = Stunden nach Last (für die Vorgaben), tourH = echte Dauer (für die Anzeige; steckt auch in «andere»)
      if ((a.sport === "rad" && h >= 3) || (a.sport === "lauf" && h >= 1.5)) r.lang++;
      m.set(mo, r);
    }
    return m;
  };
  return AN;
});
