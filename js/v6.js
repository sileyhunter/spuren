/* V6.0 Bausteine (design-1.0, profil-1.0, status-1.0): Zonen und Farben aus einer Quelle, Balkenprofil einer Einheit, Fokus-Intensitäten,
   Trainingsstatus aus der Form, Wochenleiste, eigene Symbole. Rechenteile ohne DOM (auch unter Node testbar). */
(function (root, factory) {
  const node = typeof module === "object" && module.exports;
  const V6 = factory(node ? require("./training-route.js") : root && root.TR);   // TR: Schwimm-Intensitätswörter (eine Regel)
  if (node) module.exports = V6;
  if (root) root.V6 = V6;
})(typeof window !== "undefined" ? window : null, function (TRm) {
  "use strict";
  const ZEIT = typeof module === "object" && module.exports ? require("./zeit.js") : window.ZEIT;   // V9.29.0 zeitformat-1.0
  const V6 = { VERSIONS: { design: "design-1.1", profil: "profil-1.0", status: "status-1.1" } };
  const isNum = (x) => typeof x === "number" && isFinite(x);

  /* ---------------- Zonen: eine Zone, eine Farbe (Werte wie --zc-… in css/v6.css; V9.99.104 look-enduco-1.0: gemessene enduco-Werte) ---------------- */
  V6.ZONEN = {
    z1: { kurz: "Z1", name: "Erholung", farbe: "#4d30d9", stufe: 1, css: "--zc-z1" },
    z2: { kurz: "Z2", name: "Grundlage", farbe: "#4752f9", stufe: 2, css: "--zc-z2" },
    fatmax: { kurz: "Z2", name: "FatMax", farbe: "#82aff6", stufe: 2.5, css: "--zc-fatmax" },
    z3: { kurz: "Z3", name: "Tempo", farbe: "#2cc4d1", stufe: 3, css: "--zc-z3" },
    sweet: { kurz: "Z3", name: "Sweet Spot", farbe: "#88e6e7", stufe: 3.5, css: "--zc-sweet" },
    z4: { kurz: "Z4", name: "Schwelle", farbe: "#60d789", stufe: 4, css: "--zc-z4" },
    z5: { kurz: "Z5", name: "Intensiv", farbe: "#f7bc1e", stufe: 5, css: "--zc-z5" },
    vo2: { kurz: "Z5", name: "VO2max", farbe: "#f7bc1e", stufe: 5, css: "--zc-z5" },
    anaerob: { kurz: "Z5", name: "Anaerob", farbe: "#f9a71a", stufe: 5.3, css: "--zc-anaerob" },
    neuro: { kurz: "Z5", name: "Neuro", farbe: "#d32f2c", stufe: 5.5, css: "--zc-neuro" },
    sprint: { kurz: "Z5", name: "Sprint", farbe: "#dc3f8d", stufe: 5.7, css: "--zc-sprint" },
    pause: { kurz: "", name: "Pause", farbe: "#4d30d9", stufe: 0.5, css: "--zc-z1" },
    offen: { kurz: "", name: "ohne Ziel", farbe: "#6e6e74", stufe: 0, css: "--zc-offen" },
  };
  /** Farben einmal aus den CSS-Variablen lesen (Design ändert sie an einer Stelle). */
  V6.farbenLesen = function () {
    try {
      const cs = getComputedStyle(document.documentElement);
      for (const z of Object.values(V6.ZONEN)) { const v = cs.getPropertyValue(z.css).trim(); if (v) z.farbe = v; }
    } catch (e) { /* Node oder ohne DOM */ }
  };
  V6.rgba = function (hex, a) {
    const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex || "").trim());
    return m ? `rgba(${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}, ${a})` : hex;
  };
  const SKALA = { rad: { watt: "rad_w", hf: "rad_hf" }, lauf: { pace: "lauf_pace", hf: "lauf_hf" }, wandern: { hf: "lauf_hf" } };
  V6.skalaKey = (sport, art) => (SKALA[sport] || {})[art] || null;
  const mmss = (t) => { const m = /(\d{1,2}):(\d{2})/.exec(t); return m ? +m[1] * 60 + +m[2] : null; };
  /** Unterbereiche aus dem Text einer Zone, z. B. «FatMax a–b», «SweetSpot ca. a–b», «VO2max ca. a–b», «FatMax m:ss–m:ss» (Watt bzw. Pace). */
  V6.unterbereiche = function (z) {
    const out = [], t = String((z && z.text) || "");
    const re = /(fat\s*max|sweet\s*spot|vo2\s*max|anaerob\w*|neuro|sprint)[^0-9]*?(\d{1,2}:\d{2}|\d+)\s*[–-]\s*(\d{1,2}:\d{2}|\d+)/gi;
    let m;
    while ((m = re.exec(t))) {
      const n = m[1].toLowerCase().replace(/\s+/g, ""), a = m[2].includes(":") ? mmss(m[2]) : +m[2], b = m[3].includes(":") ? mmss(m[3]) : +m[3];
      const key = n.startsWith("fat") ? "fatmax" : n.startsWith("sweet") ? "sweet" : n.startsWith("vo2") ? "vo2" : n.startsWith("anaerob") ? "anaerob" : n;
      out.push({ key, lo: Math.min(a, b), hi: Math.max(a, b) });
    }
    return out;
  };
  /** Zone eines Zielwerts in einer Skala des aktiven Zonenprofils → { key, pos } mit pos 0…5 (stetig, für die Balkenhöhe).
   *  Watt und Puls: höher = härter; Pace (s/km): tiefer = härter. Ohne Skala oder Wert: null. */
  V6.zoneVon = function (wert, zonen, art) {
    if (!isNum(wert) || !Array.isArray(zonen) || zonen.length < 2) return null;
    const s = art === "pace" ? -1 : 1, iv = (x) => (isNum(x) ? s * x : null);
    const Z = zonen.map((z) => ({ z, lo: iv(art === "pace" ? z.von : z.von), hi: iv(art === "pace" ? z.bis : z.bis) }));
    // offene Ränder: Z1 unten und Z5 oben je eine Zonenbreite der Nachbarzone
    const breite = (q) => (isNum(q.lo) && isNum(q.hi) ? Math.abs(q.hi - q.lo) : null);
    if (!isNum(Z[0].lo) && isNum(Z[0].hi)) Z[0].lo = Z[0].hi - (breite(Z[1]) || 10);
    const L = Z[Z.length - 1]; if (!isNum(L.hi) && isNum(L.lo)) L.hi = L.lo + 2 * (breite(Z[Z.length - 2]) || 10);
    const v = s * wert;
    let k = Z.findIndex((q) => isNum(q.lo) && isNum(q.hi) && v >= Math.min(q.lo, q.hi) && v < Math.max(q.lo, q.hi));
    if (k < 0) k = v < Math.min(...Z.map((q) => Math.min(q.lo, q.hi))) ? 0 : Z.length - 1;
    const q = Z[k], f = Math.max(0, Math.min(1, (v - Math.min(q.lo, q.hi)) / (Math.abs(q.hi - q.lo) || 1)));
    let key = "z" + (k + 1);
    for (const u of V6.unterbereiche(q.z)) if (wert >= u.lo && wert <= u.hi) key = u.key;
    return { key, pos: k + f };
  };
  /** Schwimmen (Beschreibung im Schritt, z. B. «3Lanes | Grundlagenausdauer | Endurance | 02:22min/100m | Finish Lane: Recovery»):
   *  zuerst ein Feld, das nur aus dem Intensitätswort besteht, sonst das erste Stichwort im Text ohne den Teil «Finish Lane: …». */
  // Schwimm-Intensität aus der Beschreibung: eine Regel für Profil und Dauer-Schätzung (js/training-route.js, TR.SCHWIMM_WORT)
  const wortZone = (t) => TRm.schwimmWortZone(t);
  V6.schwimmZone = (text) => TRm.schwimmZone(text);
  /** Name des Schritts aus der Beschreibung (ohne Bahnen, Intensitätswort, Pace und «Finish Lane …»); sonst null. */
  V6.schrittName = function (text) {
    const f = String(text || "").split("|").map((x) => x.trim()).filter(Boolean)
      .filter((x) => !/^[¼½¾\d]+\s*lanes?$/i.test(x) && !/min\s*\/\s*100\s*m/i.test(x) && !/^finish\b/i.test(x) && !/^(break|pause)\b/i.test(x)
        && !(/^[a-z₂0-9 ]{3,20}$/i.test(x) && x.split(/\s+/).length <= 2 && wortZone(x)));
    return f.length ? f.join(" · ") : null;
  };
  const POS = { z1: 0.5, z2: 1.5, fatmax: 1.85, z3: 2.5, sweet: 2.85, z4: 3.5, z5: 4.3, vo2: 4.3, anaerob: 4.6, neuro: 4.8, sprint: 5 };

  /* ---------------- Balkenprofil (profil-1.0): Breite = Dauer, Höhe = Intensität, Farbe = Zone ---------------- */
  const pace100 = (text) => { const m = /(\d{1,2}):(\d{2})\s*min\s*\/\s*100\s*m/i.exec(String(text || "")); return m ? +m[1] * 60 + +m[2] : null; };
  V6.pace100 = pace100;
  /** Zone eines Schritts (aus TR.workout) → { key, pos } oder null. */
  V6.schrittZone = function (s, wo, skalen) {
    const pause = s.typ === "rest" && !s.ziel;
    if (pause && !(wo.sport === "schwimm" && V6.schwimmZone(s.text) && !/^break\b/i.test(String(s.text || "")))) return { key: "pause", pos: 0.25 };
    if (wo.sport === "schwimm") { const k = V6.schwimmZone(s.text); return k ? { key: k, pos: POS[k] } : null; }
    const sk = (skalen || {})[V6.skalaKey(wo.sport, s.ziel ? s.ziel.art : wo.modus)] || null;
    const wert = isNum(s.mitte) ? s.mitte : s.ziel && !(wo.wattUnklar && s.ziel.art === "watt") ? (s.ziel.art === "pace" && isNum(s.ziel.v) ? 1000 / s.ziel.v : (s.ziel.lo + s.ziel.hi) / 2) : null;
    return isNum(wert) && s.ziel ? V6.zoneVon(wert, sk, s.ziel.art) : null;
  };
  /** wo: Ergebnis von TR.workout; skalen: TR.zonen(D.zonen).skalen. → { balken, dauer_s, distanz_m, geschaetzt, fokus, offen }
   *  Breite = Dauer (bekannt oder in TR.workout aus Pace/Distanz geschätzt), Höhe = Lage in der Zone, Farbe = Zone. */
  V6.profil = function (wo, skalen) {
    const out = { balken: [], dauer_s: 0, distanz_m: 0, geschaetzt: false, fokus: [], offen: 0, ohneDauer: 0 };
    if (!wo || !Array.isArray(wo.schritte) || !wo.schritte.length) return out;
    let t = 0;
    for (const s of wo.schritte) {
      let d = isNum(s.dauer_s) ? s.dauer_s : isNum(s.dauer_est) ? s.dauer_est : null;
      if (!isNum(d) && isNum(s.distanz_m) && pace100(s.text)) d = s.distanz_m / 100 * pace100(s.text);
      if (!isNum(s.dauer_s) && isNum(d)) out.geschaetzt = true;
      if (isNum(s.distanz_m)) out.distanz_m += s.distanz_m;
      const z = V6.schrittZone(s, wo, skalen);
      let key = z ? z.key : null, pos = z ? z.pos : null;
      if (!key) { key = "offen"; pos = 0.9; out.offen++; }
      if (!isNum(d)) out.ohneDauer++;
      const w = isNum(d) && d > 0 ? d : 60;      // ohne Dauer: schmaler Platzhalter, blass gezeichnet (nie als Zeit gezählt)
      out.balken.push({ i: s.i, x0: t, w, d: isNum(d) ? d : null, h: Math.max(0.12, Math.min(1, 0.1 + 0.9 * (pos / 5))), key, typ: s.typ, ohneDauer: !isNum(d) });
      t += w;
    }
    out.dauer_s = out.ohneDauer ? null : t;
    out.breite_s = t;
    // Zeit ab Zone 3 (Tempo und härter) aus den Zonen der Schritte; Schritte ohne Dauer zählen nicht
    out.intensiv_s = out.balken.filter((b) => isNum(b.d) && b.key !== "pause" && b.key !== "offen" && V6.ZONEN[b.key].stufe >= 3).reduce((a, b) => a + b.d, 0);
    // Fokus: Zeitanteile der aktiven Schritte (ohne Ein-/Ausfahren, Erholungsschritte und Pausen), ab 10 %, höchstens drei, härteste zuerst.
    // Audit V6.4 B18: nur Schritte mit Dauer zählen (nie der Platzhalter); Zonen aktiver Schritte ohne Dauer stehen getrennt in fokusOffen
    const akt = out.balken.filter((b) => b.typ !== "warmup" && b.typ !== "cooldown" && b.typ !== "rest" && b.key !== "pause" && b.key !== "offen");
    const mitD = akt.filter((b) => !b.ohneDauer), sum = mitD.reduce((s, b) => s + b.d, 0), je = {};
    for (const b of mitD) je[b.key] = (je[b.key] || 0) + b.d;
    const hart = (a, b) => V6.ZONEN[b.key].stufe - V6.ZONEN[a.key].stufe;
    out.fokus = Object.entries(je).map(([key, w]) => ({ key, anteil: sum ? w / sum : 0 })).filter((f) => f.anteil >= 0.1).sort(hart).slice(0, 3);
    out.fokusOffen = [...new Set(akt.filter((b) => b.ohneDauer).map((b) => b.key))].filter((k) => !out.fokus.some((f) => f.key === k))
      .map((key) => ({ key, anteil: null })).sort(hart);
    return out;
  };
  /** SVG des Profils (gross in der Einheit, klein in Karten). */
  V6.profilSVG = function (p, opt) {
    opt = opt || {};
    /* profil-form-1.0 (V9.99.127, wie enduco): runde Ecken und 1 Bildpunkt Lücke. Das Bild wird in der Breite gestreckt, darum rechnet opt.px (Breite in Bildpunkten, Standard volle Karte) Ecke und
       Lücke zurück. Höhen für die Anzeige flacher abgestuft (0,22 + 0,78 × h; bis V9.99.126 nur in der Kalenderliste, kalender-zeile-1.0), damit Lockeres kein dünner Strich ist. */
    const H = opt.h || 46, W = 1000, px = opt.px || 330, eins = W / px, r = opt.gross ? 3 : 1.6;
    if (!p || !p.balken.length) return "";
    const total = p.breite_s || p.dauer_s || 1;
    const rects = p.balken.map((b) => {
      const x = (b.x0 / total) * W, w = Math.max(eins, (b.w / total) * W - eins), h = (0.22 + 0.78 * b.h) * (H - 2), rr = Math.min(r, w / eins / 2);
      return `<rect x="${x.toFixed(1)}" y="${(H - h).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${(rr * eins).toFixed(2)}" ry="${rr.toFixed(2)}" fill="${V6.ZONEN[b.key].farbe}"${b.ohneDauer ? ' fill-opacity=".45"' : ""}/>`;
    }).join("");
    // stufentest-vorlage-1.0 (V9.62.0): rote senkrechte Striche an den Laktat-Messungen (p.marken = [{ x_s }])
    const lak = (p.marken || []).map((m) => { const x = Math.max(1, Math.min(W - 1, (m.x_s / total) * W)); return `<line class="profil-lak" x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="1" y2="${H}"/>`; }).join("");
    return `<svg class="profil${opt.gross ? " gross" : ""}${lak ? " mit-lak" : ""}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(opt.label || "Ablauf der Einheit: Breite = Dauer, Höhe und Farbe = Zone")}${lak ? " Rote Striche: Laktat messen." : ""}">${rects}${lak}</svg>`;
  };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  V6.zchip = function (key) {
    const z = V6.ZONEN[key] || V6.ZONEN.offen;
    return `<span class="zchip" style="--zc:${z.farbe};background:${V6.rgba(z.farbe, 0.2)}">${z.kurz ? z.kurz + "·" : ""}${esc(z.name)}</span>`;
  };
  /** Gesamtdauer wie enduco: «1 h 18 min», «36 min», «7 min 30 sek» – ab 10 min auf ganze Minuten (V9.79.0 zeitformat-2.0; V9.29.0 zeitformat-1.0 war h:mm:ss). */
  V6.dauerText = function (s) { return isNum(s) ? ZEIT.hms(s) : "–"; };
  /** Block oder Schritt innerhalb einer Einheit, genau: «6 min», «5 min 30 sek», «45 sek», «1 h 5 min» (nie gerundet). */
  V6.blockText = function (s) { return isNum(s) ? ZEIT.block(s) : "–"; };
  const fmtMs = (s) => { s = Math.round(s); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
  V6.distanzText = (m) => (!isNum(m) ? "–" : m >= 1000 ? `${(m / 1000).toFixed(m % 1000 ? 1 : 0).replace(".", ",")} km` : `${Math.round(m)} m`);
  /** Zieltext eines Schritts: «220–240 W», «5:00–5:21 /km», «135–145 bpm», Schwimmen «2:22 /100 m»; ohne Ziel null. */
  V6.zielText = function (s, wo) {
    const z = s && s.ziel, r = Math.round;
    if (z && z.art === "watt") return `${r(z.lo)}–${r(z.hi)}${wo && wo.wattUnklar ? " (Watt oder % FTP?)" : " W"}`;
    if (z && z.art === "hf") return `${r(z.lo)}–${r(z.hi)} bpm`;
    if (z && z.art === "pace") return `${fmtMs(z.lo)}–${fmtMs(z.hi)} /km`;
    const p = s && isNum(s.pace100) ? s.pace100 : pace100(s && s.text);
    return isNum(p) ? `${fmtMs(p)} /100 m` : null;
  };
  const TYP_NAME = {
    rad: { warmup: "Einfahren", cooldown: "Ausfahren" }, lauf: { warmup: "Einlaufen", cooldown: "Auslaufen" },
    schwimm: { warmup: "Einschwimmen", cooldown: "Ausschwimmen" }, andere: { warmup: "Aufwärmen", cooldown: "Abwärmen" },
  };
  /** Bezeichnung eines Schritts in der Liste. */
  V6.schrittTyp = function (s, wo) {
    const sp = TYP_NAME[wo && wo.sport] || TYP_NAME.andere;
    if (s.typ === "warmup" || s.typ === "cooldown") return sp[s.typ];
    if (s.typ === "rest") return /rest/.test(String(s.ec || "")) || !s.ziel ? "Pause" : "Erholung";
    return s.gruppe != null ? "Intervall" : "Hauptteil";
  };
  /** Schritte für die Liste: Einzelschritte und Wiederholungsblöcke («4 ×» mit den Schritten einer Runde). */
  V6.bloecke = function (wo) {
    const out = [], L = (wo && wo.schritte) || [];
    for (let i = 0; i < L.length;) {
      const s = L[i];
      if (s.gruppe != null && s.wdh === 1 && wo.gruppen && wo.gruppen[s.gruppe]) {
        const g = wo.gruppen[s.gruppe], per = Math.max(1, Math.round((g.bis - g.von + 1) / g.n));
        out.push({ art: "wdh", n: g.n, schritte: L.slice(g.von, g.von + per) });
        i = Math.max(i + 1, g.bis + 1); continue;
      }
      out.push({ art: "einzel", schritte: [s] }); i++;
    }
    return out;
  };
  /** Reihenfolge der Zonenskala (alle Intensitäten, Unterzonen zwischen ihren Zonen). */
  V6.SKALA_REIHE = ["z1", "z2", "fatmax", "z3", "sweet", "z4", "vo2", "anaerob", "neuro", "sprint"];
  V6.gruss = (stunde) => (stunde < 11 ? "Guten Morgen" : stunde < 17 ? "Guten Tag" : "Guten Abend");

  /* ---------------- Trainingsstatus (status-1.1) aus der Form = Fitness − Ermüdung (pmc-2.0) ----------------
     1.1 (Prüfbericht vom 13.11.2026, Befund 3): auf «Heute» die Form zu Tagesbeginn (FK.pmcMorgen, Last bis gestern); Bänder unverändert. */
  // Bänder nach Coggan (Training Stress Balance); eigene Wörter. «Übertraining» ist eine Diagnose und wird nie aus Zahlen behauptet.
  V6.STATUS = [
    { key: "verlust", name: "Formverlust", ab: 25, farbe: "#f9a71a", text: "lange wenig Belastung – die Fitness sinkt" },
    { key: "erholt", name: "Erholt", ab: 5, farbe: "#6a59ea", text: "frisch, gut für Rennen und Tests" },
    { key: "erhaltung", name: "Erhaltung", ab: -10, farbe: "#7ab4fa", text: "Belastung und Erholung im Gleichgewicht" },
    { key: "produktiv", name: "Produktiv", ab: -30, inkl: true, farbe: "#6ce0a4", text: "Belastung, die die Fitness aufbaut" },   // −30 … −10 (B17)
    { key: "ueberlastung", name: "Hohe Belastung", ab: -Infinity, farbe: "#fdc22b", text: "deutlich mehr Belastung als gewohnt – Erholung im Blick behalten" },
  ];
  V6.status = function (form) {
    if (!isNum(form)) return null;
    return V6.STATUS.find((b) => (b.inkl ? form >= b.ab : form > b.ab)) || V6.STATUS[V6.STATUS.length - 1];
  };
  /** Mini-Skala: Bänder von −40 bis +35 (links hohe Belastung, rechts Formverlust) und Lage der Form darauf (0…1). */
  V6.STATUS_SKALA = { min: -40, max: 35 };
  V6.statusBaender = function () {
    const { min, max } = V6.STATUS_SKALA, b = V6.STATUS.slice().reverse(), out = [];
    for (let i = 0; i < b.length; i++) {
      const lo = Math.max(min, b[i].ab), hi = i + 1 < b.length ? b[i + 1].ab : max;
      out.push({ key: b[i].key, name: b[i].name, farbe: b[i].farbe, von: (lo - min) / (max - min), bis: (Math.min(max, hi) - min) / (max - min) });
    }
    return out;
  };
  V6.statusLage = (form) => (isNum(form) ? Math.max(0, Math.min(1, (form - V6.STATUS_SKALA.min) / (V6.STATUS_SKALA.max - V6.STATUS_SKALA.min))) : null);

  /* ---------------- Wochenleiste Mo–So ---------------- */
  const addDays = (iso, n) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  V6.montag = (iso) => { const d = new Date(iso + "T12:00:00Z"); return addDays(iso, -((d.getUTCDay() + 6) % 7)); };
  /** Tage der Woche mit erledigten und geplanten Sportarten; Fortschritt Trainings und Dauer (erledigt / geplant). planDauer(p) → s */
  /** V7.6 kraft-plan-1.0: Sportart einer Aktivität für den Abgleich mit Mein Plan – Garmin-Krafttraining (Typ «Krafttraining»/«Strength») = «kraft». */
  V6.KRAFT_TYP = /^(krafttraining|strength|strength_training)$/i;
  V6.sportVon = (a) => (a && a.sport === "andere" && (V6.KRAFT_TYP.test(String(a.typ || "").replace(/\u200b/g, "")) || /^kraft\s*training$/i.test(String(a.name || "").replace(/\u200b/g, ""))) ? "kraft" : (a && a.sport) || "andere");
  /** V9.30.0 stunden-eine-zaehlweise-1.0: «Wochenstunden» = Schwimmen + Rad + Laufen, Bewegungszeit (sonst Timer-Dauer), seit V9.99.145 auch Touren (Skitour, Langlauf, Wandern; touren-zaehlen-1.0, FK.istTour
   *  in js/formkurve.js: nicht Piste, nicht «Gehen»); Kraft und andere Sportarten stehen in eigenen Zeilen. Heute, Plan (Mein Plan gegen absolviert) und Analyse (Planvergleich) rechnen alle über diese zwei Funktionen. */
  V6.SP3 = ["schwimm", "rad", "lauf"];
  const FKt = () => (typeof window !== "undefined" && window.FK) || (typeof require === "function" ? require("./formkurve.js") : null);
  V6.istTour = (x) => !!x && !V6.SP3.includes(x.sport) && !!FKt() && !!FKt().istTour(x.e && x.e.art === "draussen" ? x.e : x);
  V6.zaehltStunden = (x) => !!x && (V6.SP3.includes(x.sport) || V6.istTour(x));
  V6.stundenSek = (a) => (a ? (isNum(a.mv) ? a.mv : isNum(a.dur) ? a.dur : 0) : 0);
  /** opt (optional): { zaehlt(x), sek(a) } – nur diese Einheiten (Aktivitäten und Plan) zählen in die Dauer; ohne opt wie bisher (alles, Timer-Dauer zuerst). */
  V6.woche = function (acts, planned, heuteISO, planDauer, opt) {
    // Je Tag: Geplantes gilt als erledigt, wenn am selben Tag eine Aktivität derselben Sportart erfasst ist (jede Aktivität zählt einmal).
    // Fortschritt: erledigt / (erledigt + noch offen + verpasst) – so stimmt er auch, wenn für vergangene Tage nichts geplant war.
    const m = V6.montag(heuteISO), tage = [], dauer = (p) => (planDauer ? planDauer(p) : p.dur_s) || 0;
    let n_ist = 0, s_ist = 0, n_offen = 0, s_offen = 0, n_verpasst = 0, s_verpasst = 0;
    for (let i = 0; i < 7; i++) {
      const iso = addDays(m, i), ist = (acts || []).filter((a) => a.date === iso), plan = (planned || []).filter((p) => p.date === iso);
      n_ist += ist.length;
      s_ist += ist.filter((a) => !opt || !opt.zaehlt || opt.zaehlt(a)).reduce((s, a) => s + (opt && opt.sek ? opt.sek(a) : (a.dur || a.mv || 0)), 0);
      const frei = ist.map((a) => V6.sportVon(a)), zeichen = [];
      for (const p of plan) {
        const sp = p.sport || "andere", k = frei.indexOf(sp);
        if (k >= 0) { frei.splice(k, 1); zeichen.push({ sport: sp, art: "ist" }); continue; }
        const art = iso < heuteISO ? "verpasst" : "plan";
        zeichen.push({ sport: sp, art });
        const zd = !opt || !opt.zaehlt || opt.zaehlt(p) ? dauer(p) : 0;
        if (art === "plan") { n_offen++; s_offen += zd; } else { n_verpasst++; s_verpasst += zd; }
      }
      for (const sp of frei) zeichen.push({ sport: sp, art: "ist" });
      tage.push({ iso, wt: "MDMDFSS"[i], heute: iso === heuteISO, vorbei: iso < heuteISO, zeichen });
    }
    return { tage, n_ist, s_ist, n_offen, s_offen, n_verpasst, s_verpasst, n_woche: n_ist + n_offen + n_verpasst, s_woche: s_ist + s_offen + s_verpasst };
  };

  /** Zonenliste einer Skala (Vorlage Bild 7): je Zone Farbe, Name und Grenzen, darunter die Unterzonen aus dem Text der Zone. */
  V6.zonenZeilen = function (zonen) {
    return (zonen || []).map((z, i) => {
      const key = "z" + (i + 1), Z = V6.ZONEN[key] || V6.ZONEN.offen;
      return { key, kurz: z.z || Z.kurz, name: Z.name, von: isNum(z.von) ? z.von : null, bis: isNum(z.bis) ? z.bis : null,
        unter: V6.unterbereiche(z).map((u) => ({ key: u.key, name: (V6.ZONEN[u.key] || {}).name || u.key, lo: u.lo, hi: u.hi })) };
    });
  };

  /* ---------------- Plan (V6.0.2): Rennen, Phasen als Zeitstrahl ---------------- */
  V6.isoWoche = function (iso) {
    const d = new Date(iso + "T12:00:00Z"), t = new Date(d); t.setUTCDate(d.getUTCDate() + 3 - ((d.getUTCDay() + 6) % 7));
    const j = new Date(Date.UTC(t.getUTCFullYear(), 0, 4));
    return 1 + Math.round(((t - j) / 86400000 - 3 + ((j.getUTCDay() + 6) % 7)) / 7);
  };
  /** Rennen mit Priorität: ausdrücklich gesetzt (prio), sonst das letzte Rennen = A (nie ein C-Rennen), die übrigen B. Seit V9.99.101 gibt es keine Regel nach dem Namen mehr:
   *  das Hauptrennen trägt seine Priorität in config.races der Daten. */
  V6.rennenPrio = function (races) {
    const R = (races || []).filter((r) => r && r.date).map((r) => Object.assign({}, r)).sort((a, b) => a.date.localeCompare(b.date));
    // V9.91.1: ein ausdrücklich als C eingetragenes Rennen wird nie zum A-Rennen (sonst zwei Wochen Taper für ein C-Rennen)
    if (R.length && !R.some((r) => r.prio === "A")) { const l = R.slice().reverse().find((r) => r.prio !== "C"); if (l) l.prio = "A"; }
    for (const r of R) if (!r.prio) r.prio = "B";
    return R;
  };
  /** Offizielle Streckenlängen nach Rennformat (70.3 bzw. Halbdistanz, Ironman bzw. Langdistanz); sonst null – nie geraten. */
  V6.distanzen = function (name) {
    const n = String(name || "");
    if (/70\.3|halbdistanz|half(?![- ]?marathon)/i.test(n)) return [{ sport: "schwimm", km: 1.9 }, { sport: "rad", km: 90 }, { sport: "lauf", km: 21.1 }];
    if (/ironman|langdistanz/i.test(n)) return [{ sport: "schwimm", km: 3.8 }, { sport: "rad", km: 180 }, { sport: "lauf", km: 42.2 }];
    // V8.4.1 sportart-1.0: Laufrennen mit festem Format (Radrennen haben keine feste Strecke – nie geraten)
    if (/halbmarathon|half[- ]?marathon/i.test(n)) return [{ sport: "lauf", km: 21.1 }];
    if (/(^|[^a-zäöü])marathon/i.test(n) && !/rad|velo|bike/i.test(n)) return [{ sport: "lauf", km: 42.2 }];
    return null;
  };
  /** Wochen aus AN.saison zu Phasen zusammenfassen: [{ phase, von, bis, wochen, aktiv }]. */
  V6.phasenSegmente = function (wochen, heuteISO) {
    const out = [];
    for (const w of wochen || []) {
      const last = out[out.length - 1];
      if (last && last.phase === w.phase) { last.wochen.push(w); last.bis = addDays(w.woche, 6); }
      else out.push({ phase: w.phase, von: w.woche, bis: addDays(w.woche, 6), wochen: [w] });
    }
    for (const s of out) s.aktiv = !!heuteISO && heuteISO >= s.von && heuteISO <= s.bis;
    return out;
  };

  /* ---------------- Symbole (eigene, Linien 1,8 px) ---------------- */
  const svg = (inner, w) => `<svg viewBox="0 0 24 24" width="${w || 20}" height="${w || 20}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
  V6.ICON = {
    zelt: '<path d="M12 4.5 3.5 19.5h17L12 4.5ZM12 12.5l-3.4 7M12 12.5l3.4 7"/>',
    sonne: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5V5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>',
    rad: '<circle cx="5.5" cy="16.5" r="3.5"/><circle cx="18.5" cy="16.5" r="3.5"/><path d="M5.5 16.5 9.5 9h6l3 7.5M9.5 9 12 16.5h-1M14 6h2.5"/>',
    lauf: '<circle cx="14.5" cy="4.5" r="1.8"/><path d="m8 21 3-6 3 3v4M7 11l3-3 4 1 2 4 3 1M11 15l-1-4"/>',
    schwimm: '<circle cx="16.5" cy="7.5" r="1.8"/><path d="M3 12.5 9 9l3 2.5 3-1.5M2 17c2 0 2-1.4 4-1.4s2 1.4 4 1.4 2-1.4 4-1.4 2 1.4 4 1.4 2-1.4 4-1.4"/>',
    wandern: '<circle cx="12" cy="4.5" r="1.8"/><path d="m9 21 2-6 3 2v4M8.5 11l2.5-3 3 1 1.5 3M11 15l-.5-4M18 9v12"/>',
    ski: '<circle cx="15" cy="4.5" r="1.8"/><path d="M3 20.5 21 16M9 18l3-5 3 1 1-4M7 10l4-1 3 2"/>',
    kraft: '<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/>',
    andere: '<circle cx="12" cy="12" r="7.5"/><path d="M12 8v4l2.5 2.5"/>',
    heute: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
    kalender: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 9.5h17M8 3v4M16 3v4M8 13.5h2M14 13.5h2M8 17h2"/>',
    plan: '<path d="M6 3.5v17M6 5h11l-2.5 3.5L17 12H6"/><circle cx="6" cy="20.5" r=".6"/>',
    analyse: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    karte: '<path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6 9 4zM9 4v14M15 6v14"/>',
    check: '<path d="M12 20s-7.5-4.5-7.5-10.1A4.2 4.2 0 0 1 12 7.3a4.2 4.2 0 0 1 7.5 2.6C19.5 15.5 12 20 12 20z"/><path d="m9 12.2 2.1 2.1 4-4.2"/>',
    plus: '<circle cx="12" cy="12" r="8.5"/><path d="M12 8.5v7M8.5 12h7"/>',
    zurueck: '<path d="m14.5 5.5-6.5 6.5 6.5 6.5"/>',
    rueckgaengig: '<path d="M9 7 5 11l4 4"/><path d="M5 11h9a5 5 0 0 1 0 10h-3"/>',      // V6.6: eigener Pfeil «letzten Schritt zurück»
    loeschen: '<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12M10.5 10.5v5M13.5 10.5v5"/>',
    tausch: '<path d="M7 8h11l-3-3M17 16H6l3 3"/>',   // V9.98.0 woche-anpassen-1.0   // V6.6: eigener Papierkorb «alle Punkte löschen»
    schloss: '<rect x="6" y="11" width="12" height="9" rx="2"/><path d="M9 11V8a3 3 0 0 1 6 0v3"/>',      // V6.6: eigenes Schloss «Tag gesperrt»
    mehr: '<circle cx="6" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18" cy="12" r="1.3"/>',   // V6.6: «weitere Aktionen»
    weiter: '<path d="m9.5 5.5 6.5 6.5-6.5 6.5"/>',
    ablauf: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.5M4 12h.5M4 18h.5"/>',
    fokus: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8"/>',
    flagge: '<path d="M5.5 21V4M5.5 4.5h11l-2 3.5 2 3.5h-11"/>',
    route: '<circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="6" r="2.2"/><path d="M8 18h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7"/>',
    hoch: '<path d="m6 15 6-6 6 6"/>', runter: '<path d="m6 9 6 6 6-6"/>', pause: '<path d="M9 7v10M15 7v10"/>', intervall: '<path d="m6 13 6-6 6 6M6 18l6-6 6 6"/>',
    trend: '<path d="m4 16 5-5 4 3 7-7M15 7h5v5"/>',
    status: '<path d="M3 12h4l2.5-6 5 12 2.5-6h4"/>',
    ampel: '<rect x="7" y="2.5" width="10" height="19" rx="4"/><circle cx="12" cy="7.5" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="12" cy="16.5" r="1.6"/>',
    schlaf: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
    beine: '<path d="M9 3.5v7l-2 9.5h3l2-7 2 7h3l-2-9.5v-7"/>', energie: '<path d="M13 2.5 5 13.5h6l-1 8 8-11h-6l1-8z"/>', kopf: '<circle cx="12" cy="10" r="6.5"/><path d="M9.5 16.5V21M14.5 16.5V21M9.5 9.5h.5M14 9.5h.5"/>',
    // V7.3 Einheit-Seite (einheit-2.0): eigene Symbole für Schritte, Kacheln und Chips
    warm: '<path d="M9 14.2V5.5a2 2 0 0 1 4 0v8.7a3.8 3.8 0 1 1-4 0z"/><path d="M11 9.5v6.5M17 9.5l2.2-2.5 2.2 2.5M19.2 7v7"/>',
    kalt: '<path d="M9 14.2V5.5a2 2 0 0 1 4 0v8.7a3.8 3.8 0 1 1-4 0z"/><path d="M11 12v4M17 11.5l2.2 2.5 2.2-2.5M19.2 14V7"/>',
    runter2: '<path d="m6 6 6 6 6-6M6 11l6 6 6-6"/>',
    bahnende: '<path d="M3.5 12h12M11.5 8l4 4-4 4M20 6v12"/>',
    leiter: '<path d="M8 3.5v17M16 3.5v17M8 8h8M8 12.5h8M8 17h8"/>',
    technik: '<path d="M4 17.5c2.6-6.4 6-9.5 10-9.5 2.3 0 4.2 1.2 5.6 3"/><path d="m20.3 7.2-.6 4-3.9-.9"/><circle cx="6.5" cy="7" r="1.6"/>',
    uhr: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.6 1.6M9.5 3h5M12 3v2.5"/>',
    // V9.3 woche-look-1.0: freier Tag im Raster (Kalender mit Kreuz) und Ruhetag in der Liste
    kalenderfrei: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 9.5h17M8 3v4M16 3v4M9.5 12.5l5 5M14.5 12.5l-5 5"/>',
    mond: '<path d="M19 14.5A7.5 7.5 0 1 1 9.5 5a6 6 0 0 0 9.5 9.5z"/>',
    herz: '<path d="M12 20s-7.5-4.5-7.5-10.1A4.2 4.2 0 0 1 12 7.3a4.2 4.2 0 0 1 7.5 2.6C19.5 15.5 12 20 12 20z"/>',
    tacho: '<path d="M4.5 16.5a7.5 7.5 0 1 1 15 0"/><path d="m12 16.5 3.4-4.8M7 16.5h.5M16.5 16.5h.5"/>',
    draussen: '<path d="m2.5 19.5 6.5-11 4.2 7 2.3-3.5 6 7.5z"/><circle cx="17.5" cy="5.5" r="2"/>',
    drinnen: '<path d="M4 11.5 12 4.5l8 7M6 10v10h12V10"/><path d="M10 20v-5h4v5"/>',
    regler: '<path d="M4.5 7h9M18 7h1.5M4.5 17h3.5M12 17h7.5"/><circle cx="15.8" cy="7" r="2.1"/><circle cx="10" cy="17" r="2.1"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.2M12 7.7v.3"/>',
    play: '<path d="M8.5 5.5v13l10-6.5z"/>',
    offen: '<rect x="6" y="11" width="12" height="9" rx="2"/><path d="M9 11V8a3 3 0 0 1 5.8-1.1"/>',
    coach: '<path d="M5 5h14a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 16h-7.5L7 19.5V16H5a1.5 1.5 0 0 1-1.5-1.5v-8A1.5 1.5 0 0 1 5 5z"/><path d="M8 9.5h8M8 12.5h5"/>',
    senden: '<path d="M20.5 3.5 3.5 10.2l6.3 3.2M20.5 3.5l-4.3 16.5-6.4-6.6M20.5 3.5 9.8 13.4V19l3-2.5"/>',
    geraet: '<rect x="7" y="3.5" width="10" height="17" rx="5"/><path d="M10 8h4"/>',
    person: '<circle cx="12" cy="8.4" r="3.7"/><path d="M4.8 20.2c1.3-3.7 4.1-5.6 7.2-5.6s5.9 1.9 7.2 5.6"/>',                  // V9.3.3 Profil-Kopf (wie der Knopf oben rechts)
    becken: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 9.7h18M3 14.3h18"/>',
    // V9.61.0 intensitaet-symbole-1.0: eigene Symbole für die Kacheln der Intensitätsliste in «Training planen» (weiss auf der Zonenfarbe)
    st_z1: '<path d="M5 19c0-8.5 5-13.5 14-14.5 0 9.500-5 14.500-14 14.500z"/><path d="M5 19 13.500 10.500"/>',
    st_grundlage: '<path d="M2.5 12.5h4L9 5.500l5.5 13.5 2.6-6.500h4.4"/>',
    st_fatmax: '<path d="M12 21c3.600 0 6-2.300 6-5.600 0-3.500-2.700-4.800-3.700-8.400-2.300 1.500-3.200 3.300-3.400 5.200-1-.6-1.700-1.600-1.900-3.100C7.500 10.400 6 12.700 6 15.400 6 18.700 8.400 21 12 21z"/>',
    st_tempo: '<path fill="currentColor" d="M13.4 3 5.8 13.300h5.500L10.2 21l8-10.700h-5.700z"/>',
    st_sweet: '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="4.500"/><circle cx="12" cy="12" r=".8"/>',
    st_vo2: '<path d="M3 8.500h10.300a2.6 2.6 0 1 0-2.5-3.400M3 12.500h14.800a2.7 2.7 0 1 1-2.6 3.500M3 16.500h7.300a2.3 2.3 0 1 1-2.2 2.9"/>',
    st_test: '<circle cx="12" cy="13.9" r="7.1"/><path d="M12 10.300v3.800M9.6 2.900h4.800M12 2.900v3.900M17.9 7.200l1.4-1.4"/>',
    haken: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    // V7.6 kraft-plan-1.0: eigene Symbole für die Notiz der Übungen und eine Ausnahme in einer Woche
    notiz: '<path d="M6 3.5h8.5L18.5 7.5v13H6z"/><path d="M14.5 3.5v4h4M9 11.5h6M9 14.5h6M9 17.5h3.5"/>',
    ausnahme: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 9.5h17M8 3v4M16 3v4M10 13l4 4M14 13l-4 4"/>',
    // V7.9 bearbeiten-1.0: Griff zum Ziehen, Stift, Funken (Woche anpassen), wieder vor, schliessen
    griff: '<path d="M5 8.5h14M5 12h14M5 15.5h14"/>',
    stift: '<path d="M4.5 19.5h4l10.5-10.5-4-4L4.5 15.5z"/><path d="m13 7 4 4"/>',
    funken: '<path d="M11 3.5l1.7 4.6 4.6 1.7-4.6 1.7L11 16.1l-1.7-4.6L4.7 9.8l4.6-1.7z"/><path d="M18.2 14.2l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
    flasche: '<path d="M10 2.5h4v2.5l1.5 2v13a1.5 1.5 0 0 1-1.5 1.5h-4A1.5 1.5 0 0 1 8.5 20V7l1.5-2z"/><path d="M8.5 11h7M8.5 15.5h7"/>',   // V8.1.1 Verpflegung
    vor: '<path d="m15 7 4 4-4 4"/><path d="M19 11h-9a5 5 0 0 0 0 10h3"/>',
    schliessen: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  };
  V6.icon = (k, w) => svg(V6.ICON[k] || V6.ICON.andere, w);
  V6.sportIcon = (sport, w) => V6.icon(V6.ICON[sport] ? sport : "andere", w);
  return V6;
});
