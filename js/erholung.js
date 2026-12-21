/* V9.99.36 erholung-blatt-1.0 – Rechnung für die Blätter «Erholung» und «Monitoring» (Silas 11.12.2026: «du kannst weitermachen», Etappe 9; Entscheidungen 2, 4, 16 und 17 aus
   `claude/entscheidungen-enduco-10-12-analyse.md`). Reine Rechnung ohne DOM, FK (js/formkurve.js) wird übergeben; Aussehen und Bedienung stehen in js/erholung-ui.js.
   Nichts hier rechnet neu: Erholung, Schlaf, Belastung, HRV und Ruhepuls kommen aus FK.ringeVerlauf (ringe-1.2, dieselben Zahlen wie auf «Heute» und in der bisherigen Ansicht),
   Fitness, Ermüdung und Form aus FK.pmc / FK.pmcAnzeige (dieselben Zahlen wie die Analyse-Karte, Stand zu Tagesbeginn). Dieses Modul ordnet sie für das Blatt an: Zeitraum, Tag,
   Kennzahlzeilen, Lage der Punkte und Balken im Graf, Referenzband von HRV und Ruhepuls, Zeitraum und Änderung bei Fitness/Ermüdung/Form. Kein medizinisches Mass. */
(function () {
  "use strict";
  const node = typeof module === "object" && module.exports;
  const ER = {
    VERSION: "erholung-blatt-1.0",
    ZEITRAEUME: [["7T", 7, "7 Tage"], ["28T", 28, "28 Tage"], ["90T", 90, "90 Tage"]],
    MON_ZEITRAEUME: [["1M", 30, "1 Monat"], ["3M", 91, "3 Monate"], ["6M", 182, "6 Monate"], ["1J", 365, "1 Jahr"]],
    STRAIN_MAX: 21,
  };
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
  const sd = (a) => { if (a.length < 2) return null; const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };
  const WT = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"], MON = ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sept.", "Okt.", "Nov.", "Dez."];
  const teile = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ""); return m ? { j: +m[1], m: +m[2], t: +m[3], wt: WT[new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay()] } : null; };

  /** «Fr., 11. Dez. 2026» (ohne Gerätesprache, damit überall dasselbe steht); mitJahr false: «Fr., 11. Dez.». */
  ER.datumLang = function (iso, mitJahr) { const d = teile(iso); return d ? `${d.wt}., ${d.t}. ${MON[d.m - 1]}${mitJahr === false ? "" : " " + d.j}` : ""; };
  /** «11. Dez.» bzw. «11. Dez. 2026». */
  ER.datumKurz = function (iso, mitJahr) { const d = teile(iso); return d ? `${d.t}. ${MON[d.m - 1]}${mitJahr ? " " + d.j : ""}` : ""; };
  /** «11.12.» */
  ER.datumZiffern = function (iso) { const d = teile(iso); return d ? `${d.t}.${d.m}.` : ""; };
  ER.zeitraumText = function (vonISO, bisISO) {
    const a = teile(vonISO), b = teile(bisISO); if (!a || !b) return "";
    return `${ER.datumKurz(vonISO, a.j !== b.j)} – ${ER.datumKurz(bisISO, true)}`;
  };
  ER.zeitraum = (liste, k) => liste.find((z) => z[0] === k) || liste[1];

  /** «Schöne» Teilstriche: { min, max, schritte } mit etwa n Abschnitten, Grenzen auf Vielfache des Schritts gerundet. */
  ER.ticks = function (min, max, n) {
    n = n || 3;
    if (!isNum(min) || !isNum(max)) return { min: 0, max: 1, schritte: [0, 1] };
    if (!(max > min)) { min = min - 1; max = max + 1; }
    const roh = (max - min) / n, p = Math.pow(10, Math.floor(Math.log10(roh))), f = roh / p, st = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
    const lo = Math.floor(min / st + 1e-9) * st, hi = Math.ceil(max / st - 1e-9) * st, s = [];
    for (let v = lo; v <= hi + st / 2; v += st) s.push(Math.round(v * 1000) / 1000);
    return { min: lo, max: hi, schritte: s };
  };

  /** Pfad aus Punkten [{x, y}] (Pixel der Zeichenfläche). weich: Kurve (Catmull-Rom, die Steuerpunkte bleiben zwischen den Nachbarwerten, ohne Überschwingen), sonst Linienzug. */
  ER.pfad = function (pts, weich) {
    const p = (pts || []).filter((q) => q && isNum(q.x) && isNum(q.y)), r = (v) => v.toFixed(1);
    if (!p.length) return "";
    if (p.length === 1) return `M${r(p[0].x)},${r(p[0].y)}`;
    if (!weich) return p.map((q, i) => `${i ? "L" : "M"}${r(q.x)},${r(q.y)}`).join(" ");
    let d = `M${r(p[0].x)},${r(p[0].y)}`;
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c, lo = Math.min(b.y, c.y), hi = Math.max(b.y, c.y);
      const y1 = Math.max(lo, Math.min(hi, b.y + (c.y - a.y) / 6)), y2 = Math.max(lo, Math.min(hi, c.y - (e.y - b.y) / 6));
      d += ` C${r(b.x + (c.x - a.x) / 6)},${r(y1)} ${r(c.x - (e.x - b.x) / 6)},${r(y2)} ${r(c.x)},${r(c.y)}`;
    }
    return d;
  };
  /** Zusammenhängende Strecken einer Reihe mit Lücken: [[{i, v}, …], …]; v = null/fehlt trennt. */
  ER.stuecke = function (werte) {
    const out = []; let akt = null;
    (werte || []).forEach((v, i) => { if (isNum(v)) { if (!akt) { akt = []; out.push(akt); } akt.push({ i, v }); } else akt = null; });
    return out;
  };

  /* ------------------------------------------------------------------ Erholung */
  /** Jüngster Tag mit Morgenwerten (höchstens 8 Tage zurück), sonst heute – wie die bisherige Karte (V.ringe): nie eine andere Nacht für heute einsetzen. */
  ER.tag = function (FK, D, heute) {
    for (let i = 0; i < 8; i++) {
      const d = FK.addDays(heute, -i), r = ((D && D.days) || []).find((x) => x && x.date === d);
      if (r && (isNum(r.hrv) || isNum(r.rhr) || isNum(r.sleepScore))) return d;
    }
    return heute;
  };
  /** Die letzten n Tage bis zu diesem Tag: { tag, istHeute, T } mit T = FK.ringeVerlauf (alt → neu, Lücken bleiben null). */
  ER.reihe = function (FK, D, heute, n) {
    const tag = ER.tag(FK, D, heute);
    const T = FK.ringeVerlauf((D && D.days) || [], (D && D.activities) || [], tag, n, { aktBis: FK.aktivitaetenBis ? FK.aktivitaetenBis(D) : null, lthr: FK.lthrAus ? FK.lthrAus(D) : null });
    return { tag, istHeute: tag === heute, T };
  };
  /** Für die Analyse-Karte: nur der jüngste Tag mit Morgenwerten { tag, istHeute, r }. */
  ER.stand = function (FK, D, heute) { const R = ER.reihe(FK, D, heute, 1); return { tag: R.tag, istHeute: R.istHeute, r: R.T[R.T.length - 1] }; };
  /** Zone der Erholung: «gut» (ab 67 %), «mittel» (34–66 %), «tief» (bis 33 %), null ohne Wert – wie FK.ringFarbe. */
  ER.zone = (FK, v) => (v == null ? null : { gut: "gut", mittel: "mittel", tief: "tief" }[FK.ringFarbe(v)] || null);
  ER.WORT = { gut: "Gut erholt", mittel: "Mittel erholt", tief: "Nicht erholt" };
  ER.ZONEN_VAR = { gut: "--wh-gruen", mittel: "--wh-gelb", tief: "--wh-rot" };
  ER.zoneTon = (z) => (z === "gut" ? "good" : z === "mittel" ? "warn" : z === "tief" ? "bad" : "muted");
  /** Wort zur HRV dieses Morgens gegen die eigenen 60 Tage (z = Abweichung in Standardabweichungen; dieselben Schwellen wie FK.erholungSatz). */
  ER.hrvText = (z) => (z == null ? "" : z <= -1 ? "klar unter deinem Normal" : z <= -0.5 ? "unter deinem Normal" : z >= 0.5 ? "über deinem Normal" : "im Normal");
  ER.rhrText = (z) => (z == null ? "" : z >= 1 ? "klar erhöht" : z >= 0.5 ? "leicht erhöht" : z <= -0.5 ? "tiefer als sonst" : "im Normal");

  /** Kopf des Blatts für einen Tag: Zone, Wort, Satz und Zahl. x = Eintrag aus ringeVerlauf. */
  ER.kopf = function (FK, x) {
    const z = ER.zone(FK, x && x.erholung);
    return { wert: x && x.erholung != null ? x.erholung : null, zone: z, wort: z ? ER.WORT[z] : "Offen", ton: ER.zoneTon(z), satz: x ? FK.erholungSatz(x) : "" };
  };

  /** Die Kennzahlzeilen für einen Tag. o = { fmt(v, n), std(h) → «7:12», teil (der Tag läuft noch) }. k: erholung | schlaf | belastung | hrv | rhr (wählt die Reihe im Graf).
   *  farbe = CSS-Variable (die Blätter setzen --wh-… aus FK.WHOOP). */
  ER.zeilen = function (FK, x, o) {
    o = o || {}; const fmt = o.fmt || ((v, n) => (isNum(v) ? v.toFixed(n || 0) : "–")), std = o.std || ((h) => String(h));
    if (!x) return [];
    const z = ER.zone(FK, x.erholung);
    const quelle = x.erholung != null ? (x.quelleE || "gegen deine 60 Tage") : x.hrv == null && x.rhr == null ? "keine Morgenwerte" : "zu wenig Vergleichstage";
    const belSub = x.belastungOffen ? "noch offen (kommt mit dem Update)" : x.strain == null ? "zu wenig Daten für die Fitness"
      : `${FK.strainStufe(x.strain)}${o.teil ? " (bisher)" : ""} · Last ${fmt(x.tss, 0)}`;
    return [
      { k: "erholung", name: "Erholung", gross: x.erholung != null ? String(x.erholung) : "–", einheit: x.erholung != null ? "%" : "", sub: quelle, farbe: z ? ER.ZONEN_VAR[z] : "--muted" },
      { k: "schlaf", name: "Schlaf", gross: x.schlaf != null ? String(x.schlaf) : "–", einheit: x.schlaf != null ? "%" : "", sub: x.schlaf == null ? "Nacht fehlt" : x.sleepH != null ? `Garmin-Schlafwert · geschlafen ${FK.schlafDauerText(x.sleepH, x.bedarfH, std)}` : "Garmin-Schlafwert", farbe: "--wh-schlaf" },
      { k: "belastung", name: "Belastung", gross: x.strain != null ? fmt(x.strain, 1) : "–", einheit: x.strain != null ? "von 21" : "", sub: belSub, farbe: "--wh-belastung" },
      { k: "hrv", name: "HRV", gross: x.hrv != null ? fmt(x.hrv, 0) : "–", einheit: x.hrv != null ? "ms" : "", sub: x.hrv == null ? "fehlt" : ER.hrvText(x.zH) || "noch ohne Vergleich", farbe: "--muted" },
      { k: "rhr", name: "Ruhepuls", gross: x.rhr != null ? fmt(x.rhr, 0) : "–", einheit: x.rhr != null ? "bpm" : "", sub: x.rhr == null ? "fehlt" : ER.rhrText(x.zR) || "noch ohne Vergleich", farbe: "--muted" },
    ];
  };

  /** Beschriftung der Zeitachse: bei 7 Tagen jeder Tag (Wochentag und Tageszahl), sonst drei bis vier Marken mit Datum. → [{ i, fx, zeilen: [..] }] */
  ER.achse = function (T) {
    const n = (T || []).length, out = [];
    if (!n) return out;
    const fx = (i) => (i + 0.5) / n;
    if (n <= 7) return T.map((x, i) => { const d = teile(x.date); return { i, fx: fx(i), zeilen: [d.wt, i === 0 || d.t === 1 ? `${d.t}.${d.m}.` : `${d.t}.`] }; });
    const k = Math.min(n > 200 ? 3 : 4, n);
    for (let j = 0; j < k; j++) { const i = Math.round((j * (n - 1)) / (k - 1)); if (!out.length || out[out.length - 1].i !== i) out.push({ i, fx: fx(i), zeilen: [ER.datumZiffern(T[i].date)] }); }
    return out;
  };

  /** Lage im Graf (Anteile 0 bis 1; y von unten): je Tag { i, date, fx, erh, zone, schlaf, strain, offen }; Teilstriche links (Belastung 0/7/14/21) und rechts (Erholung 0/33/66/100). */
  ER.graf = function (FK, T) {
    const n = (T || []).length;
    const sp = (T || []).map((x, i) => ({ i, date: x.date, fx: (i + 0.5) / n, erh: x.erholung != null ? x.erholung / 100 : null, zone: ER.zone(FK, x.erholung), erhWert: x.erholung,
      schlaf: x.schlaf != null ? x.schlaf / 100 : null, schlafWert: x.schlaf, strain: x.strain != null ? Math.min(1, x.strain / ER.STRAIN_MAX) : null, strainWert: x.strain, offen: !!x.belastungOffen }));
    return { n, spalten: sp, links: [0, 7, 14, 21].map((v) => ({ v, f: v / ER.STRAIN_MAX })), rechts: [0, 33, 66, 100].map((v) => ({ v, f: v / 100 })), achse: ER.achse(T) };
  };

  /** Referenz für HRV («hrv») oder Ruhepuls («rhr»): die Werte der Tage und je Tag das Normalband (Mittel ± 1 Standardabweichung der 60 Tage davor, mindestens 14 Werte,
   *  HRV auf der Log-Skala wie in FK.erholungNacht). → { punkte: [{ i, v, lo, hi }], ticks } oder null ohne einen Wert. */
  ER.referenz = function (FK, D, T, art) {
    const byDate = new Map(((D && D.days) || []).filter((d) => d && d.date).map((d) => [d.date, d])), R = FK.RINGE, hrv = art === "hrv";
    const wert = (r) => (r && isNum(hrv ? r.hrv : r.rhr) && (hrv ? r.hrv : r.rhr) > 0 ? (hrv ? r.hrv : r.rhr) : null);
    const punkte = (T || []).map((x, i) => {
      const ref = []; for (let k = 1; k <= R.ref_tage; k++) { const w = wert(byDate.get(FK.addDays(x.date, -k))); if (w != null) ref.push(hrv ? Math.log(w) : w); }
      let lo = null, hi = null;
      if (ref.length >= R.min_ref) { const m = mean(ref), s = Math.max(hrv ? R.sd_ln_hrv : R.sd_rhr, sd(ref)); lo = hrv ? Math.exp(m - s) : m - s; hi = hrv ? Math.exp(m + s) : m + s; }
      return { i, date: x.date, v: wert(x), lo, hi };
    });
    const alle = punkte.flatMap((p) => [p.v, p.lo, p.hi]).filter(isNum);
    if (!punkte.some((p) => p.v != null) || !alle.length) return null;
    const lo = Math.min(...alle), hi = Math.max(...alle), pad = (hi - lo) * 0.12 || 1;
    return { art, punkte, ticks: ER.ticks(lo - pad, hi + pad, 4) };
  };

  /** Liste der Tage (neuester oben) für das Listenblatt: FK.ringeZeilen auf die ganze Reihe. */
  ER.tage = (FK, T, heute) => FK.ringeZeilen(T, heute);

  /* ------------------------------------------------------------------ Monitoring: Fitness, Ermüdung, Form */
  /** Reihe der Tage bis gestern (Stand zu Tagesbeginn, wie die Analyse-Karte), um versatz Zeiträume zurückgeschoben: je Tag { date, fitness, ermuedung, form, last } aus
   *  FK.pmcAnzeige (ganze Zahlen, Form = Fitness − Ermüdung der gerundeten Werte); Tage vor der ersten Last haben null. P = Ergebnis von pmc() der Seite. */
  ER.monReihe = function (FK, P, heute, tage, versatz) {
    const ende = FK.addDays(FK.addDays(heute, -1), -(versatz || 0) * tage), von = FK.addDays(ende, -(tage - 1));
    const nach = new Map((P || []).filter((p) => p && p.date).map((p) => [p.date, p])), out = [];
    for (let d = von; d <= ende; d = FK.addDays(d, 1)) {
      const p = nach.get(d), A = p ? FK.pmcAnzeige(p) : null;
      out.push({ date: d, fitness: A ? A.fitness : null, ermuedung: A ? A.ermuedung : null, form: A ? A.form : null, last: p && isNum(p.last) ? Math.round(p.last) : null });
    }
    return out;
  };
  /** Gibt es vor dem Zeitraum noch Tage mit Wert (für den Pfeil ‹)? */
  ER.monFrueher = (FK, P, R) => !!(R && R.length && (P || []).some((p) => p && p.date && p.date < R[0].date && FK.pmcAnzeige(p)));
  /** Werte des gewählten Tags (sel = Index oder null = jüngster Tag mit Wert) und die Änderung gegenüber dem ersten Tag mit Wert im Zeitraum (wie bei enduco). */
  ER.monStand = function (R, sel) {
    const mit = (R || []).map((r, i) => (isNum(r.fitness) ? i : -1)).filter((i) => i >= 0);
    if (!mit.length) return null;
    const i = sel != null && R[sel] && isNum(R[sel].fitness) ? sel : mit[mit.length - 1], r = R[i], a = R[mit[0]];
    const d = (k) => (i === mit[0] ? null : r[k] - a[k]);
    return { i, date: r.date, ausgewaehlt: sel != null && i === sel, fitness: r.fitness, ermuedung: r.ermuedung, form: r.form, last: r.last,
      d: { fitness: d("fitness"), ermuedung: d("ermuedung"), form: d("form") }, seit: a.date };
  };
  /** Änderung als Text mit typografischem Minus: «+14», «−4», «0»; null → «». */
  ER.deltaText = (v) => (v == null ? "" : v > 0 ? `+${v}` : v < 0 ? `−${Math.abs(v)}` : "0");
  /** Lage im Graf: oben Fitness (Fläche) und Ermüdung (Linie) mit gemeinsamer Skala, unten Form als Balken mit Nulllinie. Jeder Tag in der Mitte seiner Spalte (wie die Balken). */
  ER.monGraf = function (R) {
    const n = (R || []).length, fx = (i) => (i + 0.5) / n;
    const fe = R.flatMap((r) => [r.fitness, r.ermuedung]).filter(isNum), fo = R.map((r) => r.form).filter(isNum);
    if (!fe.length) return null;
    const oben = ER.ticks(0, Math.max(...fe), 3), unten = ER.ticks(Math.min(0, ...fo), Math.max(0, ...fo), 2);
    const fo1 = (v) => (v - unten.min) / (unten.max - unten.min), fo0 = fo1(0);
    return { n, oben, unten, nullFo: fo0,
      fit: R.map((r, i) => (isNum(r.fitness) ? { i, fx: fx(i), f: (r.fitness - oben.min) / (oben.max - oben.min), v: r.fitness } : null)),
      erm: R.map((r, i) => (isNum(r.ermuedung) ? { i, fx: fx(i), f: (r.ermuedung - oben.min) / (oben.max - oben.min), v: r.ermuedung } : null)),
      form: R.map((r, i) => (isNum(r.form) ? { i, fx: fx(i), f: fo1(r.form), f0: fo0, v: r.form } : null)),
      achse: ER.monAchse(R) };
  };
  /** Marken der Zeitachse (drei bis vier, erste und letzte dabei): «12. Okt.» → [{ i, fx, text }]. */
  ER.monAchse = function (R) {
    const n = (R || []).length, out = [], k = Math.min(n > 200 ? 3 : 4, n);
    for (let j = 0; j < k; j++) { const i = Math.round((j * (n - 1)) / Math.max(1, k - 1)); if (!out.length || out[out.length - 1].i !== i) out.push({ i, fx: (i + 0.5) / n, text: ER.datumKurz(R[i].date, n > 200) }); }
    return out;
  };
  /** Welcher Tag liegt bei Anteil x (0…1) der Breite? */
  ER.naechster = (n, x) => (n > 0 && isNum(x) ? Math.max(0, Math.min(n - 1, Math.floor(Math.max(0, Math.min(0.999999, x)) * n))) : null);

  if (node) module.exports = ER;
  if (typeof window !== "undefined") window.ER = ER;
})();
