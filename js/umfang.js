/* V9.99.40 umfang-blatt-1.0 – Rechnung für die Blätter hinter der Karte «Trainingsumfang» (Silas 11.12.2026: «fahre fort», Etappe 10b; Entscheidungen 20 und 21 aus
   `claude/entscheidungen-enduco-10-12-analyse.md`): Wochenlast je Sportart, Jahresziele ohne Vorgabe-Soll, Jahresstatistik je Sportart, Jahre im Vergleich, Erholung und Körper als Jahresmittel.
   Reine Rechnung ohne DOM (darum ohne Browser testbar); die Oberfläche steht in js/umfang-ui.js. Nichts davon ändert Plan oder Daten.

   Zeit = hrsOf(a) (Bewegungszeit seit 3.11.2026, sonst Timer) wie auf der bisherigen Seite; Last = TL (tss) der Einheit, Krafttraining zählt mit (pmc-2.2).
   Ziele: Es gibt keinen Vorgabewert mehr (früher: Vorjahr aufgerundet, dazu «Soll heute»). Ohne eigenes Ziel nur der Wert und der Vergleich mit dem gleichen Zeitraum des Vorjahrs;
   mit eigenem Ziel (Zeit, Distanz oder Höhenmeter) zusätzlich Prozent, Soll heute und Abstand – nur für dieses Ziel. */
(function () {
  "use strict";
  const node = typeof module === "object" && module.exports;
  const UM = {
    VERSION: "umfang-blatt-1.0",
    LAST_ZEITRAEUME: [["12W", 12, "12 Wochen"], ["26W", 26, "26 Wochen"], ["52W", 52, "52 Wochen"]],
    LAST_SPORTEN: ["schwimm", "rad", "lauf", "andere"],               // Reihenfolge der Stapel von unten nach oben (wie bei «Trainingsdaten»)
    JAHR_SPORTEN: ["schwimm", "rad", "lauf", "wandern", "ski", "andere"],
    METRIKEN: [["h", "Zeit", "h"], ["km", "Distanz", "km"], ["hm", "Höhenmeter", "m"]],
  };
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const dayNum = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000;
  const isoOf = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
  const add = (iso, n) => isoOf(dayNum(iso) + n);
  const montag = (iso) => add(iso, -((new Date(iso + "T12:00:00Z").getUTCDay() + 6) % 7));
  UM.add = add; UM.montag = montag; UM.dayNum = dayNum;
  /** Sportgruppe der Wochenlast (wie bei «Trainingsdaten»): schwimm, rad, lauf, sonst andere. */
  UM.spKey = (s) => (["schwimm", "rad", "lauf"].includes(s) ? s : "andere");
  /** Sportart der Jahresstatistik: schwimm, rad, lauf, wandern, ski, sonst andere. */
  UM.jKey = (s) => (UM.JAHR_SPORTEN.includes(s) ? s : "andere");
  const last = (a) => (a && isNum(a.tss) ? a.tss : 0);

  /* ---------------------------------------------------------------- Wochenlast */
  /** Last (TL) je Woche und Sportgruppe. n ganze Wochen Montag–Sonntag, die letzte ist die Woche von heute. sport = «» (alle) | schwimm | rad | lauf.
   *  → { von, bis, wochen: [{ von, bis, je: {schwimm, rad, lauf, andere}, summe, n, laufend }], je, summe, n, tage, proWoche: {…, gesamt} | null, max }
   *  proWoche rechnet mit den Tagen vom Beginn des Fensters (oder der ersten Einheit) bis heute; unter einer Woche null (nicht hochrechnen). */
  UM.wochenlast = function (acts, heuteISO, n, sport) {
    const m0 = add(montag(heuteISO), -7 * (n - 1)), wochen = [], nach = new Map();
    for (let i = 0; i < n; i++) {
      const von = add(m0, 7 * i), bis = add(von, 6);
      wochen.push({ von, bis, je: { schwimm: 0, rad: 0, lauf: 0, andere: 0 }, summe: 0, n: 0, laufend: von <= heuteISO && heuteISO <= bis });
      for (let d = dayNum(von); d <= dayNum(bis); d++) nach.set(d, i);
    }
    let erstes = null;
    const je = { schwimm: 0, rad: 0, lauf: 0, andere: 0 };
    let summe = 0, anz = 0;
    for (const a of acts || []) {
      if (!a || !a.date) continue;
      const k = UM.spKey(a.sport); if (sport && k !== sport) continue;
      if (erstes == null || a.date < erstes) erstes = a.date;
      if (a.date > heuteISO) continue;
      const i = nach.get(dayNum(a.date)); if (i == null) continue;
      const w = wochen[i], t = last(a);
      w.je[k] += t; w.summe += t; w.n++; je[k] += t; summe += t; anz++;
    }
    const bis = wochen[n - 1].bis < heuteISO ? wochen[n - 1].bis : heuteISO;
    const von = erstes && erstes > m0 ? erstes : m0, tage = erstes && bis >= von ? dayNum(bis) - dayNum(von) + 1 : 0;
    const pw = (v) => (tage >= 7 ? (v / tage) * 7 : null);
    return { von: m0, bis, wochen, je, summe, n: anz, tage, proWoche: tage >= 7 ? Object.assign({ gesamt: pw(summe) }, { schwimm: pw(je.schwimm), rad: pw(je.rad), lauf: pw(je.lauf), andere: pw(je.andere) }) : null,
      max: Math.max(0, ...wochen.map((w) => w.summe)) };
  };

  /** Vergleich «bisher → neu» der Rad-Last (V59L.lastVergleich) für die Erklärung: 12 abgeschlossene Wochen vor der laufenden und deren Summen.
   *  vg = Ergebnis von V59L.lastVergleich für die Montage in `montage`. → { zeilen: [{ von, rad: [alt, neu], total: [alt, neu] }], rad: [alt, neu], total: [alt, neu], radPct, totalPct } */
  UM.lastZeilen = function (vg, montage) {
    const zeilen = (vg || []).map((r, i) => {
      const s = (j) => Object.values(r || {}).reduce((t, x) => t + (x ? x[j] : 0), 0), rad = r && r.rad ? r.rad : [0, 0];
      return { von: montage[i], rad: [rad[0], rad[1]], total: [s(0), s(1)] };
    });
    const sum = (f) => zeilen.reduce((t, z) => [t[0] + f(z)[0], t[1] + f(z)[1]], [0, 0]);
    const rad = sum((z) => z.rad), total = sum((z) => z.total), pct = (p) => (p[0] ? (p[1] / p[0] - 1) * 100 : null);
    return { zeilen, rad, total, radPct: pct(rad), totalPct: pct(total) };
  };

  /* ---------------------------------------------------------------- Jahresziele */
  /** Das gleiche Kalenderdatum im Vorjahr (29. Februar → 28. Februar). */
  UM.vorjahrTag = function (iso) {
    const y = +iso.slice(0, 4) - 1; let md = iso.slice(5);
    if (md === "02-29") md = "02-28";
    return `${y}-${md}`;
  };
  /** Summe von Zeit (h), Kilometer, Höhenmeter, Last und Anzahl über die Einheiten [von, bis] (nur der Sportart, wenn gesetzt); ohneMv = Einheiten ohne Bewegungszeit. */
  UM.summe = function (acts, hrsOf, von, bis, sport, jKey) {
    const o = { n: 0, h: 0, km: 0, hm: 0, tl: 0, ohneMv: 0 };
    for (const a of acts || []) {
      if (!a || !a.date || a.date < von || a.date > bis) continue;
      if (sport && (jKey ? UM.jKey(a.sport) : a.sport) !== sport) continue;
      o.n++; o.h += hrsOf ? hrsOf(a) : 0; o.km += isNum(a.km) ? a.km : 0; o.hm += isNum(a.hm) ? a.hm : 0; o.tl += isNum(a.tss) ? a.tss : 0;
      if (!isNum(a.mv)) o.ohneMv++;
    }
    return o;
  };
  const prozent = (neu, alt) => (isNum(alt) && alt > 0 ? (neu / alt - 1) * 100 : null);
  UM.prozent = prozent;
  /** Anteil des Jahres bis einschliesslich heute (0…1). */
  UM.jahresanteil = function (heuteISO) {
    const y = +heuteISO.slice(0, 4), doy = dayNum(heuteISO) - dayNum(`${y}-01-01`) + 1, n = dayNum(`${y + 1}-01-01`) - dayNum(`${y}-01-01`);
    return doy / n;
  };
  /** Jahresziele: je Kennzahl (Zeit, Distanz, Höhenmeter) der Stand seit 1. Januar, das gleiche Datum im Vorjahr, der Unterschied; Ziel, Prozent, Soll heute und Abstand NUR bei eigenem Ziel.
   *  eigene = { h, km, hm } (leer/0 = kein Ziel); sport = «» | rad | lauf | schwimm | wandern | ski (Sportart der Einheit). */
  UM.ziele = function (acts, hrsOf, heuteISO, sport, eigene) {
    const Y = +heuteISO.slice(0, 4), vor = UM.vorjahrTag(heuteISO), frac = UM.jahresanteil(heuteISO);
    const jetzt = UM.summe(acts, hrsOf, `${Y}-01-01`, heuteISO, sport), davor = UM.summe(acts, hrsOf, `${Y - 1}-01-01`, vor, sport);
    const zeilen = UM.METRIKEN.map(([k, name, einheit]) => {
      const wert = jetzt[k], vorher = davor[k], z = eigene && isNum(eigene[k]) && eigene[k] > 0 ? eigene[k] : null;
      const r = { key: k, name, einheit, wert, vorher, diff: wert - vorher, pct: prozent(wert, vorher), ziel: z };
      if (z) { r.zielPct = Math.round((100 * wert) / z); r.soll = z * frac; r.abstand = wert - r.soll; r.anteil = Math.min(1, wert / z); r.sollAnteil = frac; }
      return r;
    });
    return { jahr: Y, von: `${Y}-01-01`, bis: heuteISO, vorVon: `${Y - 1}-01-01`, vorBis: vor, frac, zeilen, ohneMv: jetzt.ohneMv + davor.ohneMv, n: jetzt.n, nVor: davor.n };
  };
  /** Tag im Jahr nach Kalenderdatum eines Schaltjahrs (1. März ist in jedem Jahr dieselbe Stelle). */
  UM.tagImJahr = (iso) => Math.round((Date.UTC(2024, +iso.slice(5, 7) - 1, +iso.slice(8, 10)) - Date.UTC(2024, 0, 1)) / 86400000);
  /** Kumulierter Verlauf seit 1. Januar je Jahr (Y−2, Y−1, Y); das laufende Jahr endet heute. metrik h | km | hm.
   *  → { jahre: [Y−2, Y−1, Y], reihen: [{ jahr, werte: [kumuliert je Tag 0…] }], heute: Tag im Jahr, max, stand: [Wert heute je Jahr bis zum gleichen Tag] } */
  UM.kumuliert = function (acts, hrsOf, heuteISO, sport, metrik) {
    const Y = +heuteISO.slice(0, 4), jahre = [Y - 2, Y - 1, Y], heute = UM.tagImJahr(heuteISO);
    const val = (a) => (metrik === "h" ? (hrsOf ? hrsOf(a) : 0) : metrik === "km" ? (isNum(a.km) ? a.km : 0) : (isNum(a.hm) ? a.hm : 0));
    const reihen = jahre.map((y) => {
      const t = new Array(366).fill(0);
      for (const a of acts || []) if (a && a.date && a.date.startsWith(String(y)) && (!sport || a.sport === sport)) t[Math.min(365, UM.tagImJahr(a.date))] += val(a);
      let c = 0; const kum = t.map((v) => (c += v));
      return { jahr: y, werte: y === Y ? kum.slice(0, heute + 1) : kum };
    });
    return { jahre, reihen, heute, max: Math.max(0, ...reihen.map((r) => Math.max(0, ...r.werte))), stand: reihen.map((r) => r.werte[Math.min(heute, r.werte.length - 1)] || 0) };
  };

  /* ---------------------------------------------------------------- Jahresstatistik */
  /** Vergleich einer Sportzeile mit dem Vorjahr: nach Kilometern, wenn beide Jahre mindestens 20 km haben (nie beim Total), sonst nach Stunden (ab 3 h im Vorjahr).
   *  → { art: «km» | «h», pct } | { art: «neu» } (dieses Jahr ≥ 3 h, Vorjahr zu wenig) | null */
  UM.vergleich = function (jetzt, davor, total) {
    const useKm = !total && jetzt.km >= 20 && davor.km >= 20;
    if (useKm) return { art: "km", pct: prozent(jetzt.km, davor.km) };
    if (davor.h >= 3) return { art: "h", pct: prozent(jetzt.h, davor.h) };
    return jetzt.h >= 3 ? { art: "neu" } : null;
  };
  /** Dauer-gewichteter Mittelwert eines Felds (nur Einheiten mit Wert und Dauer) – wie wavg der bisherigen Seite. */
  UM.wavg = function (liste, k) {
    let t = 0, s = 0;
    for (const a of liste || []) if (a && a[k] && a.dur) { t += a.dur; s += a[k] * a.dur; }
    return t ? s / t : null;
  };
  /** Jahresstatistik. o = { jahr, heuteISO, hrsOf, bikeSys(a) → «indoor» | «mtb» | «rennrad» | null, systeme: [{k, label}] }.
   *  Das laufende Jahr zählt bis heute und wird mit dem gleichen Datum des Vorjahrs verglichen, ein früheres Jahr ganz mit dem Jahr davor.
   *  → { jahr, laufend, von, bis, vorVon, vorBis, gesamt, vor, zeilen: [{ k, sub: bool, system, n, h, timerH, km, hm, tl, hr, watt, pace, vgl }], total: {…}, ohneMv, diffs: [[k, Stunden Timer−Bewegung]] } */
  UM.statistik = function (acts, o) {
    const Y = o.jahr, laufend = o.heuteISO.startsWith(String(Y)), von = `${Y}-01-01`, bis = laufend ? o.heuteISO : `${Y}-12-31`;
    const vorVon = `${Y - 1}-01-01`, vorBis = laufend ? UM.vorjahrTag(o.heuteISO) : `${Y - 1}-12-31`;
    const L = (acts || []).filter((a) => a && a.date >= von && a.date <= bis), Lp = (acts || []).filter((a) => a && a.date >= vorVon && a.date <= vorBis);
    const hrs = o.hrsOf || (() => 0);
    const feld = (l) => {
      const dur = l.reduce((x, a) => x + (isNum(a.dur) ? a.dur : 0), 0), km = l.reduce((x, a) => x + (isNum(a.km) ? a.km : 0), 0);
      return { n: l.length, h: l.reduce((x, a) => x + hrs(a), 0), timerH: dur / 3600, km, hm: l.reduce((x, a) => x + (isNum(a.hm) ? a.hm : 0), 0), tl: l.reduce((x, a) => x + (isNum(a.tss) ? a.tss : 0), 0),
        hr: UM.wavg(l, "hr"), watt: UM.wavg(l, "watt"), pace: km >= 0.5 && dur ? dur / km : null };   // pace = Sekunden je km
    };
    const zeile = (k, l, lp, extra) => {
      if (!l.length && !lp.length) return null;
      const f = feld(l), p = feld(lp);
      return Object.assign({ k, sub: false, vgl: UM.vergleich(f, p, k === "total") }, f, extra || {});
    };
    const zeilen = [];
    for (const k of UM.JAHR_SPORTEN) {
      const l = L.filter((a) => UM.jKey(a.sport) === k), lp = Lp.filter((a) => UM.jKey(a.sport) === k), z = zeile(k, l, lp);
      if (!z) continue;
      zeilen.push(z);
      if (k === "rad" && o.bikeSys) for (const b of o.systeme || []) {
        const ls = l.filter((a) => o.bikeSys(a) === b.k), lps = lp.filter((a) => o.bikeSys(a) === b.k), s = zeile("rad", ls, lps, { sub: true, system: b.k, label: b.label });
        if (s) zeilen.push(s);
      }
    }
    const total = zeile("total", L, Lp) || Object.assign({ k: "total", sub: false, vgl: null }, feld([]));
    const diffs = UM.JAHR_SPORTEN.map((k) => { const l = L.filter((a) => UM.jKey(a.sport) === k), f = feld(l); return [k, f.timerH - f.h]; }).filter(([, d]) => d >= 0.5).sort((a, b) => b[1] - a[1]);
    return { jahr: Y, laufend, von, bis, vorVon, vorBis, zeilen, total, vor: feld(Lp), gesamt: feld(L), ohneMv: L.filter((a) => !isNum(a.mv)).length, mitMv: L.filter((a) => isNum(a.mv)).length, diffs };
  };
  /** Jahre, für die es Einheiten gibt (aufsteigend), plus das laufende Jahr. */
  UM.jahre = function (acts, heuteISO) {
    const s = new Set((acts || []).filter((a) => a && a.date).map((a) => +a.date.slice(0, 4)));
    s.add(+heuteISO.slice(0, 4));
    return [...s].sort((a, b) => a - b);
  };

  /* ---------------------------------------------------------------- Jahre im Vergleich */
  /** Umfang je Jahr und Sportart. metrik h | km | hm; bisHeute = true: jedes Jahr nur bis zum gleichen Datum wie heute (sonst ganze Jahre; das laufende endet heute).
   *  → { jahre: [{ jahr, je: {schwimm, rad, lauf, wandern, ski, andere}, summe, teilweise }], max } */
  UM.jahreVergleich = function (acts, hrsOf, heuteISO, metrik, bisHeute) {
    const ys = UM.jahre(acts, heuteISO), md = heuteISO.slice(5), Yh = +heuteISO.slice(0, 4);
    const val = (a) => (metrik === "h" ? (hrsOf ? hrsOf(a) : 0) : metrik === "km" ? (isNum(a.km) ? a.km : 0) : (isNum(a.hm) ? a.hm : 0));
    const jahre = ys.map((y) => {
      const bis = y === Yh ? heuteISO : bisHeute ? `${y}-${md === "02-29" && !UM.schalt(y) ? "02-28" : md}` : `${y}-12-31`;
      const je = { schwimm: 0, rad: 0, lauf: 0, wandern: 0, ski: 0, andere: 0 };
      for (const a of acts || []) if (a && a.date && a.date >= `${y}-01-01` && a.date <= bis) je[UM.jKey(a.sport)] += val(a);
      const summe = UM.JAHR_SPORTEN.reduce((t, k) => t + je[k], 0);
      return { jahr: y, je, summe, teilweise: y === Yh || !!bisHeute };
    });
    return { jahre, max: Math.max(0, ...jahre.map((j) => j.summe)) };
  };
  UM.schalt = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

  /* ---------------------------------------------------------------- Erholung und Körper */
  /** Mittel im Jahr (bis heute): Ruhepuls, HRV, Schlaf (Stunden), Gewicht (kg). days = D.days (rhr, hrv, sleepH), gewichte = [{ date, kg }].
   *  → { rhr, hrv, schlaf, gewicht: { v, n } | null, erster: Datum des ersten Tages mit Werten | null } */
  UM.koerper = function (days, gewichte, jahr, heuteISO) {
    const von = `${jahr}-01-01`, bis = heuteISO.startsWith(String(jahr)) ? heuteISO : `${jahr}-12-31`;
    const dl = (days || []).filter((d) => d && d.date >= von && d.date <= bis);
    const mittel = (liste) => (liste.length ? { v: liste.reduce((x, y) => x + y, 0) / liste.length, n: liste.length } : null);
    const feld = (k) => mittel(dl.map((d) => d[k]).filter((x) => isNum(x)));
    const wl = (gewichte || []).filter((w) => w && w.date >= von && w.date <= bis && isNum(w.kg));
    const erster = (days || []).length ? days[0].date : null;
    return { rhr: feld("rhr"), hrv: feld("hrv"), schlaf: feld("sleepH"), gewicht: mittel(wl.map((w) => w.kg)), erster, von, bis };
  };

  if (node) module.exports = UM;
  if (typeof window !== "undefined") window.UM = UM;
})();
