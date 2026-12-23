/* V9.99.63 plan-uebersicht-1.0 – Rechnung und Zeichner für das Blatt «Wöchentliche Übersicht» (Plan → Kachel «Training») und die «Phasen-Ziele» im Phasenblatt
   (Silas 13.12.2026, Auftrag Chat 2: «Plan wie enduco», Bilder 059–063). Reine Funktionen und Text-Zeichner (HTML/SVG als Zeichenketten), keine DOM-Zugriffe:
   darum ohne Browser testbar. Die Oberfläche steht in js/plan-uebersicht-ui.js.
   Zahlen: Stunden und Last (TL) je Woche und Sportart – bis heute aus den Aktivitäten, danach aus Mein Plan (TL ≈ wie überall). Fitness, Ermüdung und Form
   als Tagesrechnung (FK.pmc) über die ganze Strecke, ab heute mit der geplanten Last. Phasen-Ziele: geplante Zeit je Zone aus Mein Plan (Rad und Laufen, nur
   mit Zielzonen), in drei Gruppen wie die Intensitätsverteilung. Nichts hier ändert den Plan oder die Daten. */
(function () {
  "use strict";
  const node = typeof module === "object" && module.exports;
  const PU = { VERSION: "plan-uebersicht-1.0" };
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const AB = () => (node ? require("./analyse-bausteine.js") : window.AB);
  const KV = () => (node ? require("./kurve.js") : window.KV);

  const FKx = () => (node ? require("./formkurve.js") : window.FK);
  PU.SP = ["schwimm", "rad", "lauf", "tour"];
  PU.SPNAME = { schwimm: "Schwimmen", rad: "Rad", lauf: "Laufen", tour: "Touren" };
  PU.SPFARBE = { schwimm: "--sp-schwimm", rad: "--sp-rad", lauf: "--sp-lauf", tour: "--sp-ski" };
  /** touren-zaehlen-1.0 (V9.99.145): Skitour, Langlauf und Wandern als eigener Teil der Woche; null = zählt nicht (Kraft, Piste, Gehen …). Aktivität oder geplante Einheit. */
  PU.teil = (x) => (!x ? null : ["schwimm", "rad", "lauf"].includes(x.sport) ? x.sport : FKx() && FKx().istTour(x) ? "tour" : null);
  /** Umschalter wie bei enduco: Training Load · Zeit · Fitness. */
  PU.MODI = [["last", "Training Load"], ["zeit", "Zeit"], ["fitness", "Fitness"]];

  const dayNum = (iso) => Math.floor(Date.parse(iso + "T12:00:00Z") / 864e5);
  const isoOf = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
  PU.add = (iso, n) => isoOf(dayNum(iso) + n);
  PU.montag = (iso) => { const d = dayNum(iso), w = (d + 3) % 7; return isoOf(d - w); };   // 1.1.1970 war ein Donnerstag: (Tag + 3) % 7 = 0 am Montag
  const leer = () => ({ schwimm: 0, rad: 0, lauf: 0, tour: 0 });
  const summe = (o) => PU.SP.reduce((s, k) => s + (o[k] || 0), 0);

  /** Absolvierte Stunden und TL je Woche (Montag) und Sportart. acts = Aktivitäten, von/bis = ISO (einschliesslich). → Map Montag → { h, tl } */
  PU.istWochen = function (acts, von, bis) {
    const m = new Map();
    for (const a of acts || []) {
      const sp = PU.teil(a); if (!sp || !a.date || a.date < von || a.date > bis) continue;
      const mo = PU.montag(a.date); if (!m.has(mo)) m.set(mo, { h: leer(), tl: leer() });
      const w = m.get(mo), s = isNum(a.mv) ? a.mv : isNum(a.dur) ? a.dur : 0;
      w.h[sp] += s / 3600; w.tl[sp] += isNum(a.tss) ? a.tss : 0;
    }
    return m;
  };

  /** Eine Zeile je Woche von start bis ende (Montage). o = { start, ende, heute, ist: Map, plan: Map (nur Tage ab heute), phase: Map Montag → Name, rennen: Map Montag → [Namen] }.
   *  Die laufende Woche zählt absolviert plus noch Geplantes. → [{ mo, jetzt, war, h:{…,summe}, tl:{…,summe}, phase, rennen }] */
  PU.wochenReihe = function (o) {
    const out = [], heuteMo = PU.montag(o.heute);
    for (let mo = o.start, i = 0; mo <= o.ende && i < 200; mo = PU.add(mo, 7), i++) {
      const jetzt = mo === heuteMo, war = mo < heuteMo, I = mo <= heuteMo && o.ist && o.ist.get(mo), P = mo >= heuteMo && o.plan && o.plan.get(mo);
      const h = leer(), tl = leer();
      for (const k of PU.SP) { h[k] = ((I && I.h[k]) || 0) + ((P && P.h[k]) || 0); tl[k] = ((I && I.tl[k]) || 0) + ((P && P.tl[k]) || 0); }
      h.summe = summe(h); tl.summe = summe(tl);
      out.push({ mo, jetzt, war, h, tl, phase: (o.phase && o.phase.get(mo)) || null, rennen: (o.rennen && o.rennen.get(mo)) || [] });
    }
    return out;
  };

  /** Durchschnitt je Woche über alle Wochen mit Werten. modus: «last» (TL) | «zeit» (Stunden). → { gesamt, je:{…}, n } (null ohne Wochen) */
  PU.schnitt = function (reihe, modus) {
    const f = modus === "zeit" ? "h" : "tl", L = (reihe || []).filter((w) => w[f].summe > 0);
    if (!L.length) return null;
    const je = leer(); for (const k of PU.SP) je[k] = L.reduce((s, w) => s + w[f][k], 0) / L.length;
    return { gesamt: L.reduce((s, w) => s + w[f].summe, 0) / L.length, je, n: L.length };
  };

  /** Start, Ende und Dauer in Wochen. */
  PU.gesamtwerte = function (reihe) {
    if (!reihe || !reihe.length) return null;
    return { start: reihe[0].mo, ende: PU.add(reihe[reihe.length - 1].mo, 6), wochen: reihe.length };
  };

  /** Aufeinanderfolgende Wochen derselben Phase zu Blöcken: [{ name, von (Index), n }] (Wochen ohne Phase: name null). */
  PU.phasenBloecke = function (reihe) {
    const out = [];
    (reihe || []).forEach((w, i) => { const l = out[out.length - 1]; if (l && l.name === w.phase) l.n++; else out.push({ name: w.phase, von: i, n: 1 }); });
    return out;
  };

  const ZE = () => (node ? require("./zeit.js") : window.ZEIT);
  /** Stunden als «11h 4m» (V9.99.99 zeitformat-3.0: ZEIT.hms auf ganze Minuten, wie enduco «Wöchentliche Übersicht»). */
  PU.hm = (h) => ZE().hms(Math.round(h * 60) * 60);

  /* ------------------------------------------------------------------ Fitness, Ermüdung, Form */
  /** Wochenwerte (Stand am Sonntagabend) aus der Tagesrechnung FK.pmc. acts, geplant: Map Datum → TL (nur Tage ab heute), FK = Formkurven-Modul.
   *  Tage ab heute: gibt es schon eine Aktivität, zählt sie, sonst die geplante Last. → [{ mo, fit, erm, form }] gleiche Reihenfolge wie reihe. */
  PU.fitnessReihe = function (o) {
    const FK = o.FK, loads = FK.dailyLoad(o.acts), ersteTage = [...loads.keys()].sort(), von = ersteTage[0];
    const mos = o.reihe.map((w) => w.mo); if (!von || !mos.length) return mos.map((mo) => ({ mo, fit: null, erm: null, form: null }));
    const ende = PU.add(mos[mos.length - 1], 6);
    for (let d = o.heute; d <= ende; d = PU.add(d, 1)) if (!loads.has(d) && o.geplant && o.geplant.get(d) > 0) loads.set(d, o.geplant.get(d));
    const P = FK.pmc(loads, von, ende), nach = new Map(P.map((p) => [p.date, p]));
    return mos.map((mo) => { const p = nach.get(PU.add(mo, 6)); return p ? { mo, fit: Math.round(p.ctl), erm: Math.round(p.atl), form: Math.round(p.ctl) - Math.round(p.atl) } : { mo, fit: null, erm: null, form: null }; });
  };
  PU.fitnessSchnitt = function (F) {
    const L = (F || []).filter((x) => isNum(x.fit)); if (!L.length) return null;
    const mw = (k) => L.reduce((s, x) => s + x[k], 0) / L.length;
    return { fit: mw("fit"), erm: mw("erm"), form: mw("form") };
  };

  /* ------------------------------------------------------------------ Zeichner */
  /** Diagramm der Wochen als gestapelte Säulen (Training Load oder Stunden), Skala rechts wie bei den übrigen Analyse-Blättern. */
  PU.saeulenHTML = function (reihe, modus, sel) {
    const f = modus === "zeit" ? "h" : "tl", sk = AB().skala(Math.max(0, ...reihe.map((w) => w[f].summe)) * 1.04), n = reihe.length, schritt = Math.max(1, Math.ceil(n / 5)), achse = [];
    for (let i = 0; i < n; i += schritt) achse.push(i);
    return AB().saeulen({ spalten: reihe.map((w) => ({ teile: PU.SP.map((k) => w[f][k]) })), farben: PU.SP.map((k) => PU.SPFARBE[k]), max: sk.max, schritte: sk.schritte, achse,
      achseText: (i) => `KW ${PU.kw(reihe[i].mo)}`, sel, fmt: (v) => (modus === "zeit" ? `${AB().zahl(v, 0)} h` : AB().zahl(v, 0)),
      aria: `${modus === "zeit" ? "Stunden" : "Training Load"} je Woche nach Sportart, ${n} Wochen; ziehen oder Pfeiltasten wählt eine Woche` });
  };

  /** Kalenderwoche (ISO 8601) eines Montags. */
  PU.kw = (mo) => { const t = new Date(Date.parse(mo + "T12:00:00Z")); t.setUTCDate(t.getUTCDate() + 3); const j = t.getUTCFullYear(), a = new Date(Date.UTC(j, 0, 4)); a.setUTCDate(a.getUTCDate() + 3 - ((a.getUTCDay() + 6) % 7)); return 1 + Math.round((t - a) / 6048e5); };

  /** Linien Fitness, Ermüdung, Form über die Wochen (eigenes SVG; Skala rechts, KW unten). sel = Index der gewählten Woche oder null. */
  PU.fitnessSVG = function (F, reihe, sel) {
    const L = F.map((x, i) => (isNum(x.fit) ? { i, fit: x.fit, erm: x.erm, form: x.form } : null)).filter(Boolean), n = F.length;
    if (L.length < 2) return `<p class="td-hinweis">Für den Verlauf fehlen Aktivitäten oder Plan.</p>`;
    const alle = L.flatMap((x) => [x.fit, x.erm, x.form]), T = KV().ticks(Math.min(0, ...alle), Math.max(...alle), 3), M = KV().MASSE, r1 = (v) => v.toFixed(1);
    const px = (i) => M.x0 + ((i + 0.5) / n) * (M.x1 - M.x0), py = (v) => M.yb - ((v - T.min) / (T.max - T.min || 1)) * (M.yb - M.ya);
    const pfad = (k) => KV().pfad(L.map((x) => ({ x: px(x.i), y: py(x[k]) })), true);
    const gitter = T.schritte.map((v) => `<line class="kv-g" x1="${M.x0}" x2="${M.x1}" y1="${r1(py(v))}" y2="${r1(py(v))}"/><text class="kv-yr" x="${M.x1 + 8}" y="${r1(py(v) + 4)}">${AB().zahl(v, 0)}</text>`).join("");
    const schritt = Math.max(1, Math.ceil(n / 5)); let ax = "";
    for (let i = 0; i < n; i += schritt) ax += `<text class="kv-xl" x="${r1(px(i))}" y="${M.yb + 20}" text-anchor="${i === 0 ? "start" : "middle"}">KW ${PU.kw(reihe[i].mo)}</text>`;
    const jetzt = reihe.findIndex((w) => w.jetzt), jl = jetzt >= 0 ? `<line class="pu-jetzt" x1="${r1(px(jetzt))}" x2="${r1(px(jetzt))}" y1="${M.ya - 4}" y2="${M.yb}"/>` : "";
    let s = ""; if (sel != null && isNum(F[sel] && F[sel].fit)) s = `<line class="kv-sel" x1="${r1(px(sel))}" x2="${r1(px(sel))}" y1="${M.ya - 4}" y2="${M.yb}"/>` +
      ["fit", "erm", "form"].map((k) => `<circle class="pu-pt pu-${k}" cx="${r1(px(sel))}" cy="${r1(py(F[sel][k]))}" r="4.4"/>`).join("");
    const nulllinie = T.min < 0 && T.max > 0 ? `<line class="pu-null" x1="${M.x0}" x2="${M.x1}" y1="${r1(py(0))}" y2="${r1(py(0))}"/>` : "";
    return `<div class="ab-plot pu-plot" tabindex="0" role="img" aria-label="Fitness, Ermüdung und Form je Woche; ziehen oder Pfeiltasten wählt eine Woche"><svg class="kv-svg pu-fsvg" viewBox="0 0 ${M.w} ${M.h}" aria-hidden="true">${gitter}${nulllinie}${jl}<path class="pu-l pu-erm" d="${pfad("erm")}"/><path class="pu-l pu-form" d="${pfad("form")}"/><path class="pu-l pu-fit" d="${pfad("fit")}"/>${s}${ax}</svg></div>`;
  };

  /** Streifen unter dem Diagramm: je Phase eine Pille, Breite nach Wochen, dazu Flaggen der Rennwochen. */
  PU.phasenStreifen = function (reihe) {
    const B = PU.phasenBloecke(reihe), n = reihe.length || 1;
    const text = (b) => (!b.name ? "" : b.n / n >= 0.12 ? b.name : b.n / n >= 0.03 ? b.name.slice(0, 1) : "");   // schmale Pillen: nur der Anfangsbuchstabe, der volle Name steht beim Antippen einer Woche
    const pillen = B.map((b) => `<span class="pu-ph${b.name ? "" : " pu-ph-leer"}" style="flex:${b.n} 1 0" title="${esc(b.name || "")}"><b>${esc(text(b))}</b></span>`).join("");
    const flaggen = reihe.map((w, i) => (w.rennen.length ? `<i class="pu-fl" style="left:${(((i + 0.5) / n) * 100).toFixed(2)}%" title="${esc(w.rennen.join(", "))}"></i>` : "")).join("");
    return `<div class="pu-streifen"><div class="pu-flaggen" aria-hidden="true">${flaggen}</div><div class="pu-pillen">${pillen}</div></div>`;
  };

  /* ------------------------------------------------------------------ Phasen-Ziele */
  /** Gruppen wie bei der Intensitätsverteilung: niedrig (Erholung, Grundlage, FatMax), mittel (Tempo, Sweet Spot, Schwelle), hoch (VO2max, Anaerob, Neuro, Sprint). */
  PU.GRUPPEN = [
    { name: "Niedrige Intensität", zonen: [["z1", ["z1", "pause"]], ["z2", ["z2", "fatmax"]]] },
    { name: "Mittlere Intensität", zonen: [["z3", ["z3"]], ["sweet", ["sweet"]], ["z4", ["z4"]]] },
    { name: "Hohe Intensität", zonen: [["vo2", ["vo2", "z5"]], ["anaerob", ["anaerob"]], ["neuro", ["neuro"]], ["sprint", ["sprint"]]] },
  ];
  /** Zeit je Zone (Sekunden, Schlüssel wie V6.ZONEN) → { gesamt, gruppen: [{ name, pct, zeilen: [{ key, s, pct (Anteil in der Gruppe) }] }] } oder null ohne Zeit. */
  PU.ziele = function (zeiten) {
    const sek = (keys) => keys.reduce((s, k) => s + (+zeiten[k] || 0), 0);
    const G = PU.GRUPPEN.map((g) => ({ name: g.name, zeilen: g.zonen.map(([key, ks]) => ({ key, s: sek(ks) })) }));
    G.forEach((g) => (g.s = g.zeilen.reduce((s, z) => s + z.s, 0)));
    const gesamt = G.reduce((s, g) => s + g.s, 0); if (!(gesamt > 0)) return null;
    const rd = (v) => Math.round(v * 10) / 10;
    G.forEach((g) => { g.pct = Math.round((100 * g.s) / gesamt); g.zeilen.forEach((z) => (z.pct = g.s > 0 ? rd((100 * z.s) / g.s) : 0)); });
    // gerundete Gruppenanteile ergeben 100 (Rest an die grösste Gruppe)
    const rest = 100 - G.reduce((s, g) => s + g.pct, 0); if (rest) G.slice().sort((a, b) => b.s - a.s)[0].pct += rest;
    return { gesamt, gruppen: G };
  };
  /** Summe der Balkenzeit je Zone-Schlüssel (Sekunden) aus mehreren Balkenprofilen. */
  PU.zeitJeZone = function (balkenListen) {
    const z = {}; for (const bl of balkenListen || []) for (const b of bl || []) if (isNum(b.d) && !b.ohneDauer && b.key && b.key !== "offen") z[b.key] = (z[b.key] || 0) + b.d;
    return z;
  };
  /** Karte «Phasen-Ziele»: Zonenbalken, drei Gruppen mit Anteil, Zeilen mit Balken (Anteil in der Gruppe). names = { key: Name }, farben = { key: CSS-Variable }. */
  PU.zieleHTML = function (Z, names, farben) {
    if (!Z) return "";
    const bar = AB().zonenbalken(Z.gruppen.flatMap((g) => g.zeilen.filter((z) => z.s > 0).map((z) => ({ name: names[z.key], pct: Math.round((1000 * z.s) / Z.gesamt) / 10, farbe: farben[z.key] }))), "Zeit je Zone");
    const gr = Z.gruppen.map((g) => `<section class="pu-gr"><h4 class="pu-gr-k"><span>${esc(g.name)}</span><b>${g.pct} %</b></h4>${g.zeilen.map((z) => `<div class="pu-z"><span class="pu-z-n"><i style="background:var(${farben[z.key]})" aria-hidden="true"></i>${esc(names[z.key])}</span><b>${AB().zahl(z.pct, 1)} %</b></div>
        <div class="pu-z-b" aria-hidden="true"><i style="width:${Math.max(0, Math.min(100, z.pct))}%;background:var(${farben[z.key]})"></i></div>`).join("")}</section>`).join("");
    return `<section class="pu-ziele" aria-label="Phasen-Ziele"><h3 class="pu-ziele-k">Phasen-Ziele</h3>${bar}<div class="pu-skala" aria-hidden="true"><span>locker</span><span>Schwelle</span><span>max</span></div>${gr}</section>`;
  };

  if (node) module.exports = PU;
  if (typeof window !== "undefined") window.PUE = PU;
})();
