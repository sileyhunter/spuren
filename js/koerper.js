/* V9.99.53 koerper-blatt-1.0 – Rechnung und Anordnung für die Blätter «Körper und Energie» (Silas 13.12.2026: «kannst du eieter machen?», Etappe 14a; Entscheidung 11 aus
   `claude/entscheidungen-enduco-10-12-analyse.md`: Gewicht als Blatt im Trainingsdaten-Stil mit Kennzahlzeilen, Kurve und Zeitraum 1M/3M/6M/1J; Energiebilanz und Makros in eigenen Blättern).
   Dieselben Zahlen wie die bisherige Seite «Körper» (Gewicht: 7-Tage-Schnitt und «Gegenüber vor 30 T»; Energie: gegessen gegen verbraucht; Makros: Schnitt, Protein pro kg;
   Protein und Kohlenhydrate pro kg: Richtwerte IOC/ACSM und ISSN); nur anders angeordnet. Nur Rechnung, keine DOM-Zugriffe: darum ohne Browser testbar. Nichts hier ändert Plan oder Daten. */
(function () {
  "use strict";
  const node = typeof module === "object" && module.exports;
  const KO = { VERSION: "koerper-blatt-1.0" };
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const MON = ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sept.", "Okt.", "Nov.", "Dez."];
  const WT = ["So.", "Mo.", "Di.", "Mi.", "Do.", "Fr.", "Sa."];

  const tagNr = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ""); return m ? Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5) : null; };
  const isoVon = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
  KO.tagNr = tagNr; KO.isoVon = isoVon;
  const mean = (l) => (l.length ? l.reduce((s, x) => s + x, 0) / l.length : null);
  const runde = (x, n) => { const f = Math.pow(10, n || 0); return Math.round(x * f) / f; };

  /** «11. Dez.», mit Wochentag «Mi., 11. Dez.», mit Jahr «11. Dez. 2026». */
  KO.datum = function (iso, wie) {
    const n = tagNr(iso); if (n == null) return "";
    const d = new Date(n * 864e5), t = `${d.getUTCDate()}. ${MON[d.getUTCMonth()]}`;
    return wie === "wt" ? `${WT[d.getUTCDay()]} ${t}` : wie === "jahr" ? `${t} ${d.getUTCFullYear()}` : t;
  };

  /** Eine «schöne» Skala: Höchstwert, Tiefstwert und Teilstriche (Schrittweite 1, 2, 2,5, 5 × Zehnerpotenz). mindest = kleinste angezeigte Spanne. */
  KO.skala = function (werte, mindest, mitNull) {
    const v = (werte || []).filter(isNum);
    if (!v.length) return { min: 0, max: 1, schritte: [0, 1] };
    let lo = Math.min.apply(null, v), hi = Math.max.apply(null, v);
    if (mitNull) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
    const spanne = Math.max(hi - lo, mindest || 1), roh = spanne / 3, p = Math.pow(10, Math.floor(Math.log10(roh))), f = roh / p;
    const schritt = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
    let min = Math.floor(lo / schritt) * schritt, max = Math.ceil(hi / schritt) * schritt;
    if (max - min < schritt * 2) max = min + schritt * 2;
    const s = []; for (let x = min; x <= max + schritt / 1e6; x += schritt) s.push(runde(x, 6));
    return { min, max, schritte: s };
  };

  /* ------------------------------------------------------------------ Gewicht */
  KO.ZR_GEWICHT = [["1M", "1 M"], ["3M", "3 M"], ["6M", "6 M"], ["1J", "1 J"]];
  KO.TAGE_GEWICHT = { "1M": 30, "3M": 90, "6M": 180, "1J": 365 };

  /** Gewichtsreihe im Zeitraum: Messungen, 7-Tage-Schnitt je Messung, Kennzahlen wie die bisherige Seite.
   *  weights = [{ date, kg }]; heute = ISO; key = 1M | 3M | 6M | 1J. */
  KO.gewicht = function (weights, heute, key) {
    const alle = (weights || []).filter((w) => w && isNum(w.kg) && tagNr(w.date) != null).map((w) => ({ iso: String(w.date).slice(0, 10), kg: w.kg })).sort((a, b) => a.iso.localeCompare(b.iso));
    const t0 = tagNr(heute), n = KO.TAGE_GEWICHT[key] || 90, von = isoVon(t0 - n);
    const schnitt = (t) => { const w = alle.filter((x) => { const u = tagNr(x.iso); return u <= t && u > t - 7; }); return w.length ? mean(w.map((x) => x.kg)) : null; };
    const im = alle.filter((x) => tagNr(x.iso) > t0 - n && tagNr(x.iso) <= t0);
    const punkte = im.map((x) => ({ iso: x.iso, v: x.kg })), linie = im.map((x) => ({ iso: x.iso, v: runde(schnitt(tagNr(x.iso)), 2) }));
    const a7 = mean(alle.filter((x) => tagNr(x.iso) > t0 - 7).map((x) => x.kg));
    const a7p = mean(alle.filter((x) => { const u = tagNr(x.iso); return u > t0 - 37 && u <= t0 - 30; }).map((x) => x.kg));
    const d30 = a7 != null && a7p != null ? a7 - a7p : null, letzte = alle.length ? alle[alle.length - 1] : null;
    return { von, bis: heute, punkte, linie, a7, a7p, d30, letzte, anzahl: im.length, skala: KO.skala(punkte.map((p) => p.v).concat(linie.map((p) => p.v)), 2), schnittAm: (iso) => schnitt(tagNr(iso)) };
  };

  /* ------------------------------------------------------------------ Energie */
  KO.ZR_ENERGIE = [["7T", "7 T"], ["28T", "28 T"], ["90T", "90 T"]];
  KO.TAGE_ENERGIE = { "7T": 7, "28T": 28, "90T": 90 };
  KO.REIHEN = [["bilanz", "Bilanz", "--accent"], ["gegessen", "Gegessen", "--good"], ["verbraucht", "Verbraucht", "--muted"]];

  /** Gegessen, verbraucht und Bilanz je Tag mit Ernährungsprotokoll (wie die bisherige Seite: Tage mit Wert für «gegessen»). days = [{ date, kcalIn, kcalOut }]. */
  KO.energie = function (days, heute, key) {
    const t0 = tagNr(heute), n = KO.TAGE_ENERGIE[key] || 28;
    const tage = (days || []).filter((d) => d && isNum(d.kcalIn) && tagNr(d.date) != null && tagNr(d.date) > t0 - n && tagNr(d.date) <= t0).sort((a, b) => a.date.localeCompare(b.date))
      .map((d) => ({ iso: String(d.date).slice(0, 10), gegessen: d.kcalIn, verbraucht: isNum(d.kcalOut) ? d.kcalOut : null, bilanz: isNum(d.kcalOut) ? d.kcalIn - d.kcalOut : null }));
    const reihe = (k) => tage.filter((d) => isNum(d[k])).map((d) => ({ iso: d.iso, v: d[k] }));
    const S = {}; KO.REIHEN.forEach(([k]) => { const r = reihe(k); S[k] = { punkte: r, schnitt: r.length ? mean(r.map((p) => p.v)) : null, skala: KO.skala(r.map((p) => p.v), 500, k === "bilanz") }; });
    return { von: isoVon(t0 - n), bis: heute, tage, reihen: S };
  };

  /* ------------------------------------------------------------------ Makros */
  KO.ZR_MAKROS = [["7T", "7 Tage"], ["28T", "28 Tage"]];
  KO.TAGE_MAKROS = { "7T": 7, "28T": 28 };

  /** Schnitt je Tag über die Tage mit Protein-Eintrag, Protein pro kg (letztes Gewicht) und Energieanteile (4 · 4 · 9 kcal je g). */
  KO.makros = function (days, weights, heute, key) {
    const t0 = tagNr(heute), n = KO.TAGE_MAKROS[key] || 7;
    const w = (days || []).filter((d) => d && isNum(d.protein) && tagNr(d.date) != null && tagNr(d.date) > t0 - n && tagNr(d.date) <= t0);
    if (!w.length) return { n: 0 };
    const m = (k) => mean(w.map((d) => d[k] || 0));
    const ws = (weights || []).filter((x) => isNum(x.kg)).sort((a, b) => String(a.date).localeCompare(String(b.date))), kg = ws.length ? ws[ws.length - 1].kg : null;
    const p = m("protein"), c = m("carbs"), f = m("fat"), kcal = { protein: p * 4, carbs: c * 4, fat: f * 9 }, summe = kcal.protein + kcal.carbs + kcal.fat;
    const pct = (x) => (summe > 0 ? Math.round((x / summe) * 100) : null);
    return { n: w.length, protein: p, carbs: c, fat: f, kg, proteinProKg: kg && p ? p / kg : null, kcal, anteil: { protein: pct(kcal.protein), carbs: pct(kcal.carbs), fat: pct(kcal.fat) },
      teile: [{ key: "protein", name: "Protein", farbe: "--accent", g: p, pct: summe > 0 ? (kcal.protein / summe) * 100 : 0 }, { key: "carbs", name: "Kohlenhydrate", farbe: "--sp-rad", g: c, pct: summe > 0 ? (kcal.carbs / summe) * 100 : 0 },
        { key: "fat", name: "Fett", farbe: "--sp-schwimm", g: f, pct: summe > 0 ? (kcal.fat / summe) * 100 : 0 }] };
  };

  /* ------------------------------------------------------------------ Protein und Kohlenhydrate pro kg */
  KO.PROTEIN_BEREICH = [1.4, 2.0];
  /** V9.99.125 protein-ab-1-4-1.0 (Prüfung 21.12.2026): erfüllt ist Protein ab 1,4 g/kg; mehr als 2,0 g/kg ist nicht «daneben» (die Obergrenze bleibt nur Richtwert für die Spanne). */
  KO.PROTEIN_MIN = KO.PROTEIN_BEREICH[0];
  /** Richtwert Kohlenhydrate in g/kg je Trainingsumfang des Tages (IOC/ACSM, Thomas et al. 2016). */
  KO.khBand = (h) => (h >= 4 ? [8, 12] : h >= 1 ? [6, 10] : h > 0 ? [5, 7] : [3, 5]);

  /** Je Tag der letzten 42 Tage mit Protein-Eintrag: Kohlenhydrate und Protein pro kg (Gewicht am Tag oder davor), Trainingsstunden, Urteil gegen die Richtwerte; neuester Tag zuerst. */
  KO.proKg = function (days, weights, activities, heute) {
    const t0 = tagNr(heute);
    const ws = (weights || []).filter((x) => isNum(x.kg)).sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const kgAt = (iso) => { let k = null; for (const w of ws) if (String(w.date).slice(0, 10) <= iso) k = w.kg; return k || (ws[0] && ws[0].kg) || null; };
    const stunden = new Map(); for (const a of activities || []) stunden.set(a.date, (stunden.get(a.date) || 0) + (a.mv || a.dur || 0) / 3600);
    const tage = (days || []).filter((d) => d && isNum(d.protein) && tagNr(d.date) != null && tagNr(d.date) > t0 - 42 && tagNr(d.date) <= t0).sort((a, b) => b.date.localeCompare(a.date)).map((d) => {
      const iso = String(d.date).slice(0, 10), kg = kgAt(iso), h = stunden.get(iso) || 0, band = KO.khBand(h);
      const kh = kg && isNum(d.carbs) ? d.carbs / kg : null, p = kg ? d.protein / kg : null;
      const khUrteil = kh == null ? null : kh < band[0] ? "darunter" : kh > band[1] ? "darüber" : "im Bereich";
      const pUrteil = p == null ? null : p < KO.PROTEIN_MIN ? "darunter" : "im Bereich";
      return { iso, kg, stunden: h, band, kh, p, khUrteil, pUrteil };
    });
    return { tage, n: tage.length, proteinImBereich: tage.filter((t) => t.pUrteil === "im Bereich").length, khImBereich: tage.filter((t) => t.khUrteil === "im Bereich").length, mitKh: tage.filter((t) => t.khUrteil).length };
  };

  /** Chip-Ton je Urteil: im Bereich = gut, darunter = Warnung, darüber = Hinweis (wie die Farben der bisherigen Balken). */
  KO.ton = (u) => (u === "im Bereich" ? "good" : u === "darunter" ? "warn" : "muted");

  /** Kurztexte für die Zeilen im Hauptblatt (nur Text, Zahlen als Zahlen; die Formatierung macht die Oberfläche). */
  KO.zeilen = function (o) {
    const G = o.gewicht, E = o.energie, M = o.makros, P = o.prokg;
    return {
      gewicht: G && G.letzte ? { letzt: G.letzte.kg, am: G.letzte.iso, a7: G.a7, d30: G.d30 } : null,
      energie: E && E.reihen.bilanz.schnitt != null ? { bilanz: E.reihen.bilanz.schnitt, n: E.reihen.bilanz.punkte.length } : null,
      makros: M && M.n ? { proteinProKg: M.proteinProKg, protein: M.protein, n: M.n } : null,
      prokg: P && P.n ? { n: P.n, proteinImBereich: P.proteinImBereich } : null,
    };
  };

  if (node) module.exports = KO;
  if (typeof window !== "undefined") window.KO = KO;
})();
