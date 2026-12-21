/* V9.99.33 laktat-blatt-1.0 – Rechenlogik zu den Blättern «Laktat und Schwellen» (js/laktat-ui.js). Reine Funktionen, ohne Browser testbar.
   Zahlen wie die Karte in der Analyse und wie die bisherige Seite «Laktat & Trainingszonen»: LT1/LT2 sind die Zonengrenzen des gültigen Profils (Z2 bis, Z3 bis),
   die Messpunkte kommen aus FK.lactateData (Stufentests und Einzelmessungen), die Schwellenbereiche aus den Stufentests (D.schwellen.tests). Eine Schwelle entsteht nie aus einer Einzelmessung.
   Nichts davon ändert Zonen, Tests oder Pläne; es ist nur Darstellung. */
(function () {
  "use strict";
  const node = typeof module !== "undefined" && module.exports;
  const LA = { VERSION: "laktat-blatt-1.0" };
  const isNum = (x) => typeof x === "number" && isFinite(x);

  /** Sportarten mit Laktatdaten: [Schlüssel, Name]. Alles andere (Alle, Schwimmen) fällt auf Rad zurück. */
  LA.SPORTEN = [["rad", "Rad"], ["lauf", "Laufen"]];
  LA.sport = (s) => (s === "lauf" ? "lauf" : "rad");
  LA.einheit = (sport) => (sport === "lauf" ? "km/h" : "W");

  /** Zahl mit Komma (Schweiz), n Nachkommastellen. */
  LA.zahl = (x, n) => (isNum(x) ? x.toFixed(n == null ? 0 : n).replace(".", ",") : "–");
  /** m:ss aus Sekunden je km (wie FK.pace). */
  LA.pace = (s) => { if (!isNum(s) || s <= 0) return "–"; let m = Math.floor(s / 60), r = Math.round(s - m * 60); if (r === 60) { m += 1; r = 0; } return `${m}:${String(r).padStart(2, "0")}`; };
  /** d.m.yyyy aus ISO. */
  LA.datum = (iso) => (iso ? `${+iso.slice(8, 10)}.${+iso.slice(5, 7)}.${iso.slice(0, 4)}` : "–");
  LA.datumKurz = (iso) => (iso ? `${+iso.slice(8, 10)}.${+iso.slice(5, 7)}.` : "–");

  /** Wert auf der Achse (W bzw. km/h) als {text, einheit}: Laufen wird als Pace gezeigt. */
  LA.wert = (x, sport) => (!isNum(x) ? { text: "–", einheit: "" } : sport === "lauf" ? { text: LA.pace(3600 / x), einheit: "/km" } : { text: String(Math.round(x)), einheit: "W" });
  /** Bereich lo–hi auf der Achse als Text; Laufen als Pace (schneller Wert zuerst wäre verwirrend: langsam – schnell wie bei den Zonen). */
  LA.bereich = (lo, hi, sport) => {
    if (!isNum(lo)) return "";
    const h = isNum(hi) ? hi : lo, a = Math.min(lo, h), b = Math.max(lo, h);
    if (sport === "lauf") { const x = LA.pace(3600 / a), y = LA.pace(3600 / b); return x === y ? `${x} /km` : `${x}–${y} /km`; }
    const x = Math.round(a), y = Math.round(b); return x === y ? `${x} W` : `${x}–${y} W`;
  };

  /** Messgrösse einer Stufe auf der Achse: Labor = Sollwert, sonst Median der Stufe aus der FIT-Datei (wie die bisherige Seite). */
  LA.xMeas = (t, p) => (/^labor/.test(String((t && t.protokoll) || "")) ? p.x : (p.x_fit != null ? p.x_fit : p.x));
  const PROT = { "rad-stufen-120-20-5": "Zwift 5 min +20 W", "labor-3min-40": "Labor 3 min +40 W", "lauf-stufen": "Lauf draussen", "rad-check-220-10": "Kurzcheck" };
  LA.protName = (p) => PROT[p] || (p ? String(p) : "Stufentest");

  /** Tests der Sportart, älteste zuerst. */
  LA.tests = (L, sport) => ((L && L.tests) || []).filter((t) => t.sport === sport).slice().sort((a, b) => a.datum.localeCompare(b.datum));
  /** Einzelmessungen der Sportart, älteste zuerst. */
  LA.einzel = (L, sport) => ((L && L.singles) || []).filter((s) => s.sport === sport && isNum(s.la)).slice().sort((a, b) => (a.datum + String(a.t_s || 0).padStart(6, "0")).localeCompare(b.datum + String(b.t_s || 0).padStart(6, "0")));
  /** Welche Tests zuerst in der Kurve stehen: die letzten zwei Stufentests (ohne Labor), sonst der letzte Test; wie die bisherige Seite. */
  LA.standard = (tests) => { const last = tests.filter((t) => !/^labor/.test(String(t.protokoll || ""))).slice(-2).map((t) => t.id); return last.length ? last : tests.slice(-1).map((t) => t.id); };
  /** Gültige Auswahl: nur Tests, die es gibt; leer → Standard. */
  LA.auswahl = (tests, shown) => { const ok = (shown || []).filter((id) => tests.some((t) => t.id === id)); return ok.length ? ok : LA.standard(tests); };
  /** Punkte eines Tests mit Laktatwert, nach der Achse sortiert: [{nr, x, la, hf, ref}]. */
  LA.punkte = (t) => (t.punkte || []).filter((p) => isNum(p.la)).map((p) => ({ nr: p.nr, x: LA.xMeas(t, p), la: p.la, hf: p.hf, ref: { k: "stufe", t: t.id, nr: p.nr } })).sort((a, b) => a.x - b.x);

  /** Schwellenbereiche eines Tests (D.schwellen.tests) oder null. */
  LA.schwellen = (D, testId) => (((D && D.schwellen && D.schwellen.tests) || []).find((x) => x.test === testId)) || null;
  /** Bänder für die Kurve: LT2 bekommt eine Mindestbreite, damit ein Einzelwert sichtbar bleibt (wie die bisherige Seite). */
  LA.baender = (r, sport) => {
    const out = [];
    if (r && r.lt1 && isNum(r.lt1.lo)) out.push({ which: "lt1", lo: r.lt1.lo, hi: isNum(r.lt1.hi) ? r.lt1.hi : r.lt1.lo, status: r.lt1.status });
    if (r && r.lt2 && isNum(r.lt2.lo)) out.push({ which: "lt2", lo: r.lt2.lo, hi: Math.max(isNum(r.lt2.hi) ? r.lt2.hi : r.lt2.lo, r.lt2.lo + (sport === "lauf" ? 0.05 : 1)), status: r.lt2.status });
    return out;
  };
  /** Der Test, dessen Bänder in der Kurve stehen: der neueste gezeigte Test mit demselben Protokoll wie der erste gezeigte (wie die bisherige Seite). */
  LA.referenz = (tests, shownIds) => {
    const sh = tests.filter((t) => shownIds.includes(t.id));
    if (!sh.length) return null;
    const prot = sh[0].protokoll;
    return sh.filter((t) => t.protokoll === prot).slice(-1)[0] || null;
  };

  /** LT1/LT2 als Zonengrenzen des gültigen Profils (Z2 bis, Z3 bis) – dieselben Zahlen wie die Analyse-Karte.
   *  FK = window.FK; Ergebnis {profil, lt1:{wert,text,einheit}, lt2:{…}, skala} oder null ohne Profil. */
  LA.kennzahlen = (FK, D, heute, sport) => {
    const P0 = FK.activeProfile(D.zonen, heute);
    if (!P0) return null;
    const [disz, metrik] = sport === "lauf" ? ["lauf", "pace"] : ["rad", "leistung"];
    const sc = (P0.skalen || []).find((x) => x.disziplin === disz && x.metrik === metrik);
    if (!sc) return null;
    const grenze = (a) => { const z = (sc.zonen || []).find((x) => x.z === a); return z && isNum(z.bis) ? z.bis : null; };
    const fmt = (v) => (!isNum(v) ? { wert: null, text: "–", einheit: "" } : metrik === "pace" ? { wert: v, text: LA.pace(v), einheit: "/km" } : { wert: v, text: String(Math.round(v)), einheit: sc.unit || "W" });
    return { profil: P0, skala: sc, lt1: fmt(grenze("Z2")), lt2: fmt(grenze("Z3")) };
  };
  /** Schwellen aus dem Test hinter dem Profil (Cockpit, je Skala: aktuell/vorher). */
  LA.cockpitSkala = (ck, sport, metrik) => (ck && ck.skalen || []).find((k) => k.skala.disziplin === sport && k.skala.metrik === metrik) || null;
  /** Angebot der Zonenansicht je Sportart: Rad Puls/Leistung, Laufen Puls/Pace. */
  LA.metriken = (sport) => (sport === "lauf" ? [["puls", "Puls"], ["pace", "Pace"]] : [["puls", "Puls"], ["leistung", "Leistung"]]);

  /** Zonen einer Skala als Zeilen: [{z, text, bereich, einheit, von, bis}]. Pace läuft von langsam nach schnell. */
  LA.zonenZeilen = (skala) => {
    const pace = skala.metrik === "pace", f = (v) => (pace ? LA.pace(v) : String(Math.round(v)));
    const einheit = pace ? "/km" : skala.unit || "";
    return (skala.zonen || []).map((z) => {
      const von = isNum(z.von) ? z.von : null, bis = isNum(z.bis) ? z.bis : null;
      let vor = "", wert;
      if (von == null && bis != null) { vor = pace ? "langsamer als" : "bis"; wert = f(bis); }
      else if (von != null && bis == null) { vor = pace ? "schneller als" : "ab"; wert = f(von); }
      else if (von != null && bis != null) wert = `${f(von)}–${f(bis)}`;
      else wert = "–";
      return { z: z.z, text: z.text || "", vor, wert, bereich: `${vor ? vor + " " : ""}${wert}`, einheit, von, bis };
    });
  };
  /** Vergleich jetzt/vorher für LT1 und LT2 aus einer Cockpit-Skala; Bereiche in der Einheit der Skala. */
  LA.vergleich = (k) => ["lt1", "lt2"].map((w) => ({ which: w, jetzt: (k && k.aktuell && k.aktuell[w]) || null, vorher: (k && k.vorher && k.vorher[w]) || null }));
  /** Bereich einer Schwelle in der Einheit der Skala (Pace in s/km, sonst Zahl). */
  /** V9.99.123 (Plan-Prüfung 4.5, schwelle-wert-1.0): der Wert der Schwelle im Zonenprofil (Grenze Z2/Z3 = LT1, Z3/Z4 = LT2; Puls und Leistung), sonst null. Die Streuung der Methoden
   *  (schwelleText) steht klein daneben: «LT1 154 bpm, Streuung 145–165» statt nur der Spanne, die zwei Zahlen weit von der Zonengrenze liegen kann. */
  LA.schwelleGrenze = (w, skala) => {
    if (!skala || skala.metrik === "pace") return null;
    const Z = skala.zonen || [], a = w === "lt1" ? Z[2] && Z[2].von : Z[3] && Z[3].von, b = w === "lt1" ? Z[1] && Z[1].bis : Z[2] && Z[2].bis;
    return isNum(a) ? a : isNum(b) ? b : null;
  };
  LA.schwelleText = (s, skala) => {
    if (!s || !isNum(s.lo)) return "nicht bestimmbar";
    const pace = skala.metrik === "pace", f = (v) => (pace ? LA.pace(v) : String(Math.round(v))), a = Math.min(s.lo, s.hi == null ? s.lo : s.hi), b = Math.max(s.lo, s.hi == null ? s.lo : s.hi);
    const x = f(pace ? b : a), y = f(pace ? a : b);
    return `${x === y ? x : `${x}–${y}`} ${pace ? "/km" : skala.unit || ""}`.trim();
  };

  /** Kurvenform (alles als Anteile 0…1 der Zeichenfläche, damit die Darstellung frei skalieren kann).
   *  o = { sport, reihen:[{id, punkte:[{x, la, ref}]}], einzel:[{x, la, ref}], baender:[{which, lo, hi}] }; null ohne Punkte. */
  LA.kurve = (o) => {
    const sport = LA.sport(o.sport), xs = [], ys = [];
    for (const r of o.reihen || []) for (const p of r.punkte) { xs.push(p.x); ys.push(p.la); }
    for (const p of o.einzel || []) { xs.push(p.x); ys.push(p.la); }
    for (const b of o.baender || []) { xs.push(b.lo, b.hi); }
    const xv = xs.filter(isNum), yv = ys.filter(isNum);
    if (!xv.length || !yv.length) return null;
    const lo = Math.min(...xv), hi = Math.max(...xv), span = hi - lo;
    const step = sport === "lauf" ? (span <= 4 ? 0.5 : span <= 6 ? 1 : span <= 12 ? 2 : 4) : span <= 120 ? 20 : span <= 300 ? 50 : 100;
    let xmin = Math.floor(lo / step) * step, xmax = Math.ceil(hi / step) * step;
    if (xmax <= xmin) xmax = xmin + step;
    const ym = Math.max(...yv), ymax = Math.max(4, ym <= 8 ? Math.ceil(ym + 0.5) : Math.ceil((ym + 0.5) / 2) * 2), ystep = ymax <= 8 ? 1 : 2;
    const fx = (x) => (x - xmin) / (xmax - xmin), fy = (y) => y / ymax;
    const xt = [], yt = [];
    for (let v = xmin; v <= xmax + 1e-9; v += step) xt.push({ f: fx(v), v, text: sport === "lauf" ? LA.pace(3600 / v) : String(Math.round(v)) });
    for (let v = 0; v <= ymax + 1e-9; v += ystep) yt.push({ f: fy(v), v, text: String(v) });
    return {
      sport, xmin, xmax, ymax, xt, yt,
      reihen: (o.reihen || []).map((r) => ({ id: r.id, idx: r.idx, punkte: r.punkte.map((p) => ({ fx: fx(p.x), fy: fy(p.la), x: p.x, la: p.la, ref: p.ref })) })),
      einzel: (o.einzel || []).map((p) => ({ fx: fx(p.x), fy: fy(p.la), x: p.x, la: p.la, ref: p.ref })),
      baender: (o.baender || []).map((b) => ({ which: b.which, f0: Math.max(0, fx(Math.min(b.lo, b.hi))), f1: Math.min(1, fx(Math.max(b.lo, b.hi))), lo: b.lo, hi: b.hi })),
    };
  };

  /** Eine Messung (Einzelwert im Training oder Stufe eines Tests) aus dem Verweis {k:"einzel", id} bzw. {k:"stufe", t, nr}; null, wenn es sie nicht gibt. */
  LA.messung = (L, ref) => {
    if (!ref) return null;
    if (ref.k === "einzel") { const s = ((L && L.singles) || []).find((x) => x.id === ref.id); return s ? { k: "einzel", s, sport: s.sport, la: s.la, x: s.x, hf: s.hf, datum: s.datum, status: s.status } : null; }
    if (ref.k === "stufe") {
      const t = ((L && L.tests) || []).find((x) => x.id === ref.t); if (!t) return null;
      const p = (t.punkte || []).find((x) => x.nr === ref.nr); if (!p) return null;
      return { k: "stufe", t, p, sport: t.sport, la: p.la, x: LA.xMeas(t, p), hf: p.hf, datum: t.datum, status: t.datenstatus };
    }
    return null;
  };
  /** Die letzte Einzelmessung der Sportart (Vorgabe fürs Messblatt) oder null. */
  LA.letzte = (L, sport) => { const e = LA.einzel(L, sport); return e.length ? e[e.length - 1] : null; };
  /** Urteil → Ton für den Chip. */
  LA.urteilTon = (u) => (u === "steigt" ? "warn" : u === "nicht vergleichbar" ? "muted" : "good");
  /** Ton für den Status einer Messung oder Schwelle. */
  LA.statusTon = (s) => (s === "bestätigt" ? "good" : s === "vorschau" || s === "vorläufig" ? "warn" : s === "nicht bestimmbar" ? "bad" : "muted");

  if (node) module.exports = LA;
  if (typeof window !== "undefined") window.LA = LA;
})();
