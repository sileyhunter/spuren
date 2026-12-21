/* V9.99.51 bestleistungen-blatt-1.0 – Anordnung für das Blatt «Bestleistungen» (Analyse → Weitere Analysen; Silas 13.12.2026: «die Sachen unter Analyse im enduco-Stil»).
   Laufen: die drei wichtigen Bestzeiten (10 km, Halbmarathon, Marathon) mit der FIT-Schätzung und, wenn vorhanden, der offiziellen Zeit daneben; alle Distanzen mit den letzten 12 Monaten.
   Rad: Leistungskurve je System (Draussen oder Rolle, nie gemischt): beste Ø-Watt je Dauer im Vorjahr, in diesem Jahr und in den letzten 8 Wochen, dazu eine Zeile je Dauer mit dem Bestwert der letzten 12 Monate.
   Die Rechnung bleibt, wie sie war: Lauf-Bestzeiten kommen aus tools/bestleistungen.py (D.bestleistungen), Rad-Werte aus a.pdc der Aktivitäten; hier wird nur ausgewählt und beschriftet.
   Rein, ohne DOM; im Browser window.BL, in Node require("./bestleistungen.js"). */
(function () {
  "use strict";
  const node = typeof module !== "undefined" && module.exports;
  const BL = { VERSION: "bestleistungen-blatt-1.0" };
  const isNum = (x) => typeof x === "number" && isFinite(x);

  /** Dauern der Leistungskurve: [Sekunden als Schlüssel in a.pdc, Beschriftung]. */
  BL.DAUERN = [["5", "5 s"], ["15", "15 s"], ["30", "30 s"], ["60", "1 min"], ["300", "5 min"], ["600", "10 min"], ["1200", "20 min"], ["3600", "1 h"], ["7200", "2 h"]];
  /** Systeme: Rolle und Leistungsmesser am Rad werden nie gemischt (ok = Prüfung auf FK.bikeSys). */
  BL.SYSTEME = {
    draussen: { name: "Draussen", lang: "Draussen (Leistungsmesser am Rad)", ok: (s) => s === "rennrad" || s === "mtb" },
    indoor: { name: "Rolle", lang: "Rolle (Zwift, Smarttrainer)", ok: (s) => s === "indoor" },
  };
  /** Achsenmarken der Kurve (Sekunden): Auswahl der Dauern, damit die Beschriftung nicht dichter wird als die Breite. */
  BL.ACHSE = [5, 60, 300, 1200, 3600, 7200];
  BL.text = (dauer) => (BL.DAUERN.find(([k]) => +k === +dauer) || [0, ""])[1];

  /** Zeit als m:ss oder h:mm:ss (Sekunden gerundet). */
  BL.zeit = function (s) {
    if (!isNum(s) || s < 0) return "–";
    s = Math.round(s);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    return h ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}` : `${m}:${String(r).padStart(2, "0")}`;
  };
  /** «h:mm:ss» oder «mm:ss» in Sekunden; alles andere (nur eine Zahl, Minuten oder Sekunden ab 60, null) → null. */
  BL.parseZeit = function (t) {
    const p = String(t == null ? "" : t).trim().split(":");
    if (p.length < 2 || p.length > 3 || p.some((x) => !/^\d+$/.test(x.trim()))) return null;
    const n = p.map((x) => +x.trim());
    if (n.slice(1).some((x) => x >= 60)) return null;
    const s = n.reduce((a, x) => a * 60 + x, 0);
    return s > 0 ? s : null;
  };
  /** «6.7.2026» aus ISO; "" ohne Datum. */
  BL.datum = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ""); return m ? `${+m[3]}.${+m[2]}.${m[1]}` : ""; };
  /** ISO-Datum plus n Tage (UTC, ohne Sommerzeit-Probleme). */
  BL.tag = function (iso, n) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ""); if (!m) return null;
    return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]) + n * 864e5).toISOString().slice(0, 10);
  };

  /** Laufen aus D.bestleistungen und den offiziellen Zeiten ([{dist: Name der Distanz, s, anlass, datum}]).
   *  → { top: [Zeile × 3], alle: [Zeile je Distanz], distanzen: [Namen], quelle, erstellt } oder null ohne Lauf-Bestzeiten.
   *  Zeile = { label, dist, s, text, date, name, act, off: { s, text, anlass, datum } | null, y12: Text|null (nur in «alle») }. */
  BL.lauf = function (B, offiziell) {
    if (!B || !Array.isArray(B.lauf) || !B.lauf.length) return null;
    const off = new Map((offiziell || []).map((e) => [e.dist, e]));
    const zeile = (r) => {
      const o = off.get(r.label);
      return { label: r.label, dist: r.dist, s: r.s, text: BL.zeit(r.s), date: r.date || "", name: r.name || "", act: r.act || null,
        off: o && isNum(o.s) ? { s: o.s, text: BL.zeit(o.s), anlass: o.anlass || "", datum: o.datum || "" } : null };
    };
    const top = ["10 km", "Halbmarathon", "Marathon"].map((l) => B.lauf.find((r) => r.label === l)).filter(Boolean);
    const pick = top.length >= 3 ? top : B.lauf.slice(-3);
    const alle = B.lauf.map((r) => { const y = (B.lauf_12m || []).find((x) => x.dist === r.dist), z = zeile(r); z.y12 = y ? BL.zeit(y.s) : null; return z; });
    return { top: pick.map(zeile), alle, distanzen: B.lauf.map((r) => r.label), quelle: B.quelle || "", erstellt: B.erstellt || "" };
  };

  /** V9.99.123 bestleistungen-rennen-1.0 (Plan-Prüfung 4.5): Die offizielle Zeit eines Laufrennens aus «Rennen» gilt als offizielle Bestzeit der passenden Distanz
   *  (10 km, Halbmarathon, Marathon; Streckenlänge der Aufzeichnung ±), sonst blieb die FIT-Schätzung allein stehen. Je Distanz gewinnt die schnellste offizielle Zeit, von Hand
   *  eingetragene (manuell) und Rennen zusammen. rennen = RN.alle(…).rennen. → [{ dist: Name der Distanz, s, anlass, datum }] */
  BL.RENN_DIST = [["10 km", 9.8, 10.5], ["Halbmarathon", 20.8, 21.7], ["Marathon", 41.8, 43.2]];
  BL.offiziellMitRennen = function (manuell, rennen) {
    const best = new Map();
    const nimm = (dist, s, anlass, datum) => { if (isNum(s) && s > 0 && (!best.has(dist) || s < best.get(dist).s)) best.set(dist, { dist, s, anlass: anlass || "", datum: datum || "" }); };
    for (const e of manuell || []) if (e && e.dist) nimm(e.dist, e.s, e.anlass, e.datum);
    for (const r of rennen || []) {
      if (!r || r.sport !== "lauf" || !r.offiziell || !isNum(r.offiziell.zeit_s) || !isNum(r.km) || (r.teile && r.teile.length !== 1)) continue;
      const d = BL.RENN_DIST.find(([, lo, hi]) => r.km >= lo && r.km <= hi);
      if (d) nimm(d[0], r.offiziell.zeit_s, r.name, r.datum);
    }
    return Array.from(best.values());
  };

  /** Beste Ø-Watt je Dauer aus a.pdc im Zeitraum [von, bis] und im System sys (bikeSys: Aktivität → "rennrad" | "mtb" | "indoor").
   *  → { "300": { w, date, name, id }, … } (nur Dauern mit Wert). */
  BL.radBest = function (acts, von, bis, sys, bikeSys) {
    const ok = BL.SYSTEME[sys] ? BL.SYSTEME[sys].ok : () => true, out = {};
    for (const a of acts || []) {
      if (!a || !a.pdc || (von && a.date < von) || (bis && a.date > bis) || !ok(bikeSys ? bikeSys(a) : a.indoor ? "indoor" : "rennrad")) continue;
      for (const [k] of BL.DAUERN) { const v = a.pdc[k]; if (isNum(v) && (!out[k] || v > out[k].w)) out[k] = { w: v, date: a.date, name: a.name || "", id: a.id || null }; }
    }
    return out;
  };

  /** Rad: Reihen für die Kurve und eine Zeile je Dauer mit dem Bestwert der letzten 12 Monate.
   *  → { jahr: Y, vor, dieses, w8, ref (je { "300": {w, …} }), zeilen: [{ dauer, text, ref: {w, date, name, id}, w8: {w, …} | null, pct | null }], hat } */
  BL.rad = function (acts, heute, sys, bikeSys) {
    const Y = +String(heute).slice(0, 4);
    const vor = BL.radBest(acts, `${Y - 1}-01-01`, `${Y - 1}-12-31`, sys, bikeSys), dieses = BL.radBest(acts, `${Y}-01-01`, null, sys, bikeSys);
    const w8 = BL.radBest(acts, BL.tag(heute, -56), null, sys, bikeSys), ref = BL.radBest(acts, BL.tag(heute, -365), null, sys, bikeSys);
    const zeilen = BL.DAUERN.filter(([k]) => ref[k]).map(([k, text]) => ({ dauer: +k, text, ref: ref[k], w8: w8[k] || null, pct: w8[k] ? Math.round((100 * w8[k].w) / ref[k].w) : null }));
    return { jahr: Y, vor, dieses, w8, ref, zeilen, hat: [vor, dieses, w8, ref].some((o) => Object.keys(o).length > 0) };
  };
  /** Punkte einer Reihe für die Kurve: [{ dauer, w, f }], f = Lage auf der logarithmischen Dauerachse (0 = 5 s, 1 = 2 h). */
  BL.punkte = (reihe) => BL.DAUERN.filter(([k]) => reihe && reihe[k]).map(([k]) => ({ dauer: +k, w: reihe[k].w, f: BL.lage(+k) }));
  BL.lage = (dauer) => (Math.log(dauer) - Math.log(5)) / (Math.log(7200) - Math.log(5));

  /** Skala der Watt-Achse: kleinster «runder» Schritt (50, 100, 200, 250, 500 …), mit dem höchstens fünf Abschnitte nötig sind; Maximum = nächstes Vielfaches. */
  BL.skala = function (max) {
    if (!isNum(max) || max <= 0) return { max: 1, schritte: [0, 1] };
    const schritt = [50, 100, 200, 250, 500, 1000, 2000, 5000].find((x) => Math.ceil(max / x) <= 5) || Math.ceil(max / 5);
    const n = Math.ceil(max / schritt), schritte = [];
    for (let i = 0; i <= n; i++) schritte.push(i * schritt);
    return { max: n * schritt, schritte };
  };

  /** Eintrag «offizielle Zeit» für den Eingang (gleiche Form wie die bisherige Seite): id «pb-<Distanz>», Quelle «von Hand». */
  BL.pbEintrag = (dist, s, anlass, datum, jetzt) => ({ id: "pb-" + dist, dist, s, anlass: (anlass || "").trim() || null, datum: datum || null, quelle: "von Hand (offizielles Resultat)", erfasst: jetzt });

  if (node) module.exports = BL;
  if (typeof window !== "undefined") window.BL = BL;
})();
