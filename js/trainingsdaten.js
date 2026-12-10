/* V9.99.8 trainingsdaten-1.0 (Silas 10.12.2026: «du kannst weiterbauen»; Vorlage: das Blatt «Trainingsdaten» von enduco, hier in eigenen Worten und mit deinen Sportarten):
   Zeit, Distanz, Höhenmeter und Last über 1 Monat (je Tag) oder 3 Monate, 6 Monate, 1 Jahr (je Woche), nach Sportart, mit Durchschnitt je Woche, Verschieben in frühere
   Zeiträume und den Einheiten eines gewählten Tags oder einer Woche. Reine Rechnung ohne DOM; nichts davon ändert den Plan oder die Daten.

   Zeit = Bewegungszeit (mv, sonst Dauer) wie in den Wochenstunden der Analyse (V7.wochenUmfang); Last = TL (tss) der Einheit. Wochen laufen Montag bis Sonntag; in der laufenden Woche
   zählen die Tage ab morgen noch nichts. Der Durchschnitt je Woche rechnet nur mit den Tagen bis heute und ab der ersten Einheit der gewählten Sportart (sonst wäre er am Anfang der Daten zu klein). */
(function () {
  "use strict";
  const node = typeof module === "object" && module.exports;
  const TD = {
    VERSION: "trainingsdaten-1.1",
    /* [Schlüssel, Anzahl Balken, Wort, Balkenart]: 1 Monat = 30 Tage, sonst ganze Wochen */
    ZEITRAEUME: [["1M", 30, "1 Monat", "tag"], ["3M", 13, "3 Monate", "woche"], ["6M", 26, "6 Monate", "woche"], ["1J", 52, "1 Jahr", "woche"]],
    SPORTEN: ["schwimm", "rad", "lauf", "andere"],     // Reihenfolge der Stapel von unten nach oben
    METRIKEN: [["km", "Distanz"], ["s", "Zeit"], ["hm", "Höhenmeter"], ["tl", "Last (TL)"]],     // Reihenfolge wie bei enduco (V9.99.10)
  };
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const dayNum = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000;
  const isoOf = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
  const add = (iso, n) => isoOf(dayNum(iso) + n);
  const montag = (iso) => add(iso, -((new Date(iso + "T12:00:00Z").getUTCDay() + 6) % 7));
  const zr = (key) => TD.ZEITRAEUME.find((z) => z[0] === key) || TD.ZEITRAEUME[1];
  const spKey = (s) => (TD.SPORTEN.includes(s) && s !== "andere" ? s : "andere");

  /** Fenster mit seinen Balken. versatz = 0 (bis heute), 1 (eine Spanne früher) … Je Balken { von, bis } (Datum ISO, beide inklusive).
   *  1M: 30 Tage, die am Stichtag (heute − versatz × 30 Tage) enden. Sonst ganze Wochen Montag–Sonntag, die letzte ist die Woche des Stichtags. */
  TD.fenster = function (heuteISO, key, versatz) {
    const z = zr(key), n = z[1], v = Math.max(0, versatz | 0), balken = [];
    if (z[3] === "tag") {
      const ende = add(heuteISO, -v * n);
      for (let i = n - 1; i >= 0; i--) { const d = add(ende, -i); balken.push({ von: d, bis: d }); }
    } else {
      const m0 = add(montag(heuteISO), -7 * n * v);
      for (let i = n - 1; i >= 0; i--) { const mo = add(m0, -7 * i); balken.push({ von: mo, bis: add(mo, 6) }); }
    }
    return { key: z[0], art: z[3], anzahl: n, versatz: v, von: balken[0].von, bis: balken[n - 1].bis, balken };
  };

  const leer = () => ({ s: 0, km: 0, hm: 0, tl: 0, n: 0 });
  const dauer = (a) => (isNum(a.mv) ? a.mv : isNum(a.dur) ? a.dur : 0);

  /** Die Einheiten einer Sportart (leer = alle) in einem Zeitraum, älteste zuerst. */
  TD.einheiten = function (acts, von, bis, sport) {
    return (acts || []).filter((a) => a && a.date && a.date >= von && a.date <= bis && (!sport || spKey(a.sport) === sport))
      .sort((x, y) => (x.date === y.date ? String(x.start || "").localeCompare(String(y.start || "")) : x.date < y.date ? -1 : 1));
  };

  /** Summen je Balken und Sportart: [{ von, bis, summe: {s,km,hm,tl,n}, sport: { schwimm: {…}, rad, lauf, andere } }]. sport = «» (alle) | schwimm | rad | lauf. */
  TD.balken = function (acts, fenster, sport) {
    const out = fenster.balken.map((b) => ({ von: b.von, bis: b.bis, summe: leer(), sport: { schwimm: leer(), rad: leer(), lauf: leer(), andere: leer() } }));
    const nach = new Map(); out.forEach((b, i) => { for (let d = dayNum(b.von); d <= dayNum(b.bis); d++) nach.set(d, i); });
    for (const a of acts || []) {
      if (!a || !a.date) continue;
      const k = spKey(a.sport); if (sport && k !== sport) continue;
      const i = nach.get(dayNum(a.date)); if (i == null) continue;
      for (const t of [out[i].summe, out[i].sport[k]]) {
        t.s += dauer(a); t.n++;
        if (isNum(a.km)) t.km += a.km;
        if (isNum(a.hm)) t.hm += a.hm;
        if (isNum(a.tss)) t.tl += a.tss;
      }
    }
    return out;
  };

  /** Summe über alle Balken, der Auswahl ({ s, km, hm, tl, n }). */
  TD.summe = (B) => B.reduce((t, b) => { for (const k of ["s", "km", "hm", "tl", "n"]) t[k] += b.summe[k]; return t; }, leer());

  /** Erstes Datum mit einer Einheit (der Sportart) oder null. */
  TD.erstes = function (acts, sport) {
    let m = null;
    for (const a of acts || []) if (a && a.date && (!sport || spKey(a.sport) === sport) && (m == null || a.date < m)) m = a.date;
    return m;
  };

  /** Tage, über die der Durchschnitt gerechnet wird: vom Beginn des Fensters (oder der ersten Einheit) bis heute bzw. Fensterende. Mindestens 1; ohne Einheit im Fenster 0. */
  TD.tage = function (fenster, heuteISO, erstesISO) {
    if (!erstesISO) return 0;
    const von = erstesISO > fenster.von ? erstesISO : fenster.von, bis = fenster.bis < heuteISO ? fenster.bis : heuteISO;
    return bis < von ? 0 : dayNum(bis) - dayNum(von) + 1;
  };

  /** Durchschnitt je Woche aus einer Summe und der Zahl der Tage (null ohne Tage). Unter einer Woche wird nicht hochgerechnet: dann null. */
  TD.proWoche = function (wert, tage) { return isNum(wert) && tage >= 7 ? (wert / tage) * 7 : null; };

  /** Wert eines Balkens in der gewählten Metrik (ganze Summe). */
  TD.wert = (b, metrik) => b.summe[metrik] || 0;

  /** Stapelteile eines Balkens in der Metrik, von unten nach oben: [{ k, v }] ohne leere Teile. */
  TD.teile = (b, metrik) => TD.SPORTEN.map((k) => ({ k, v: b.sport[k][metrik] || 0 })).filter((x) => x.v > 0);

  /** Skala 0…max mit «runden» Stufen. Zeit wird in Stunden gerechnet (metrik «s»): gibt { max, schritte: [Wert, …] } in der Einheit der Metrik zurück (Sekunden für «s»). */
  TD.skala = function (B, metrik) {
    const einheit = metrik === "s" ? 3600 : 1;
    const hoch = Math.max(0, ...B.map((b) => TD.wert(b, metrik))) / einheit;
    if (!(hoch > 0)) return { max: einheit, schritte: [] };
    const roh = hoch / 4, pot = Math.pow(10, Math.floor(Math.log10(roh))), f = roh / pot;     // etwa vier Linien; Zeit in glatten Stunden (1, 2, 5), sonst auch 2,5
    const schritt = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 && metrik !== "s" ? 2.5 : f <= 5 ? 5 : 10) * pot;
    const max = Math.ceil(hoch / schritt - 1e-9) * schritt, st = [];
    for (let v = schritt; v <= max + 1e-9; v += schritt) st.push(Math.round(v * 1000) / 1000 * einheit);
    return { max: max * einheit, schritte: st };
  };

  /** Weiche Kurve durch die Punkte P = [[x, y], …] (x aufsteigend) als SVG-Pfad «M … C …». Monoton (Fritsch–Carlson): schwingt nie über oder unter die Werte, die Kurve bleibt also
   *  über 0, wenn alle Werte es sind. Zahlen mit 2 Nachkommastellen. Ohne Punkte: «», ein Punkt: nur «M». */
  TD.glatt = function (P) {
    const n = (P || []).length, f = (v) => (Math.round(v * 100) / 100).toString();
    if (!n) return "";
    if (n === 1) return `M${f(P[0][0])},${f(P[0][1])}`;
    const dx = [], m = [], t = new Array(n).fill(0);
    for (let i = 0; i < n - 1; i++) { dx[i] = P[i + 1][0] - P[i][0]; m[i] = dx[i] > 0 ? (P[i + 1][1] - P[i][1]) / dx[i] : 0; }
    t[0] = m[0]; t[n - 1] = m[n - 2];
    for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
    for (let i = 0; i < n - 1; i++) {
      if (m[i] === 0) { t[i] = 0; t[i + 1] = 0; continue; }
      const a = t[i] / m[i], b = t[i + 1] / m[i], s = a * a + b * b;
      if (s > 9) { const k = 3 / Math.sqrt(s); t[i] = k * a * m[i]; t[i + 1] = k * b * m[i]; }
    }
    let d = `M${f(P[0][0])},${f(P[0][1])}`;
    for (let i = 0; i < n - 1; i++) d += ` C${f(P[i][0] + dx[i] / 3)},${f(P[i][1] + (t[i] * dx[i]) / 3)} ${f(P[i + 1][0] - dx[i] / 3)},${f(P[i + 1][1] - (t[i + 1] * dx[i]) / 3)} ${f(P[i + 1][0])},${f(P[i + 1][1])}`;
    return d;
  };

  /** Lage des Balkens/Punkts i von n auf der Waagrechten (Mitte seines Abschnitts), 0 bis 1. */
  TD.mitte = (i, n) => (n > 0 ? (i + 0.5) / n : 0.5);

  /** Welche Punkte tragen eine Beschriftung der Zeitachse? Etwa `soll` Stück, in gleichem Abstand vom ersten Punkt aus. → [Index, …] */
  TD.achse = function (n, soll) {
    if (!(n > 0)) return [];
    const schritt = Math.max(1, Math.ceil(n / Math.max(2, soll || 6))), out = [];
    for (let i = 0; i < n; i += schritt) out.push(i);
    return out;
  };

  /** Welcher Balken liegt bei Anteil x (0 links … 1 rechts) der Breite? */
  TD.naechster = function (n, x) { return n > 0 && isNum(x) ? Math.max(0, Math.min(n - 1, Math.floor(x * n))) : null; };

  /** Gibt es vor diesem Fenster noch Einheiten (zum Zurückblättern)? */
  TD.fruehere = (fenster, erstesISO) => !!erstesISO && erstesISO < fenster.von;

  if (node) module.exports = TD;
  if (typeof window !== "undefined") window.TD = TD;
})();
