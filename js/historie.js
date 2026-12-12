/* V9.99.48 workout-historie-1.0 – Rechnung für die Karte «Workout-Historie» und das Blatt «Workout-Verlauf» in der Analyse (Silas 12.12.2026: «alle sachen die du mir gezeigt hast kannst du anpassen»;
   Vorschlag «Workout-Historie» in `claude/vorschlag-optik-enduco-12-12.md`, Aufbau nach den enduco-Bildern, eigene Wörter).
   Reine Rechnung ohne DOM (darum ohne Browser testbar); die Oberfläche steht in js/historie-ui.js. Nichts davon ändert Plan oder Daten.

   Raster: die letzten n Wochen, Montag bis Sonntag, die letzte ist die Woche von heute. Je Tag die Sportarten der Einheiten (höchstens drei) und bis zu zwei Intensitätspunkte.
   Intensität einer Einheit nur aus den Zonenzeiten (Garmin-Zonen 1–5): hart ab 10 % in Zone 4–5, mittel ab 25 % in Zone 3–5, sonst locker; ohne Zonenzeiten kein Punkt (nie geraten).
   Verlauf: dieselben Einheiten als Liste, nach Woche oder Monat gruppiert, neueste zuerst. */
(function () {
  "use strict";
  const node = typeof module === "object" && module.exports;
  const HI = { VERSION: "workout-historie-1.0", KLASSEN: ["locker", "mittel", "hart"], MONATE: ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"] };
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const dayNum = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000;
  const isoOf = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
  const add = (iso, n) => isoOf(dayNum(iso) + n);
  const montag = (iso) => add(iso, -((new Date(iso + "T12:00:00Z").getUTCDay() + 6) % 7));
  HI.add = add; HI.montag = montag;
  /** ISO-Kalenderwoche (wie V6.isoWoche). */
  HI.kw = function (iso) {
    const d = new Date(iso + "T12:00:00Z"), t = new Date(d); t.setUTCDate(d.getUTCDate() + 3 - ((d.getUTCDay() + 6) % 7));
    const j = new Date(Date.UTC(t.getUTCFullYear(), 0, 4));
    return 1 + Math.round(((t - j) / 86400000 - 3 + ((j.getUTCDay() + 6) % 7)) / 7);
  };
  /** Intensität einer Einheit: «locker» | «mittel» | «hart» | null (ohne Zonenzeiten). */
  HI.klasse = function (a) {
    const z = a && Array.isArray(a.zones) && a.zones.length >= 5 ? a.zones.map((v) => (isNum(v) && v > 0 ? v : 0)) : null;
    if (!z) return null;
    const t = z.slice(0, 5).reduce((s, v) => s + v, 0);
    if (!(t > 0)) return null;
    if ((z[3] + z[4]) / t >= 0.10) return "hart";
    if ((z[2] + z[3] + z[4]) / t >= 0.25) return "mittel";
    return "locker";
  };
  /** Bis zu zwei Punkte für einen Tag: die härteste Klasse und, wenn es eine andere gab, die nächsthärtere. */
  HI.punkte = function (klassen) {
    const got = HI.KLASSEN.filter((k) => (klassen || []).includes(k));
    return got.slice(-2).reverse();
  };
  const passt = (a, sport) => a && a.date && (!sport || a.sport === sport);
  /** Raster der letzten n Wochen. sport = «» (alle) | schwimm | rad | lauf.
   *  → { von, bis, n, tage, wochen: [{ von, bis, tage: [{ date, heute, zukunft, acts: [{ id, sport, klasse }], sporten: [sport], punkte: [klasse] }] }] } */
  HI.raster = function (acts, heuteISO, n, sport) {
    const m0 = add(montag(heuteISO), -7 * (n - 1)), bis = add(m0, 7 * n - 1), nach = new Map();
    let gesamt = 0;
    for (const a of acts || []) {
      if (!passt(a, sport) || a.date < m0 || a.date > heuteISO) continue;
      if (!nach.has(a.date)) nach.set(a.date, []);
      nach.get(a.date).push({ id: a.id, sport: a.sport, klasse: HI.klasse(a) }); gesamt++;
    }
    const wochen = []; let tageMit = 0;
    for (let w = 0; w < n; w++) {
      const von = add(m0, 7 * w), tage = [];
      for (let i = 0; i < 7; i++) {
        const date = add(von, i), L = nach.get(date) || [];
        if (L.length) tageMit++;
        tage.push({ date, heute: date === heuteISO, zukunft: date > heuteISO, acts: L,
          sporten: L.map((x) => x.sport).filter((s, k, A) => A.indexOf(s) === k).slice(0, 3), punkte: HI.punkte(L.map((x) => x.klasse).filter(Boolean)) });
      }
      wochen.push({ von, bis: add(von, 6), tage });
    }
    return { von: m0, bis, n: gesamt, tage: tageMit, wochen };
  };
  /** Verlauf als Liste. modus «W» (je Woche) oder «M» (je Monat), n Gruppen, neueste zuerst; leere Gruppen fehlen.
   *  hrsOf(a) → Stunden. → [{ key, titel, unter, von, bis, n, stunden, tl, acts: [{ id, sport, name, date, start, stunden, tl, klasse }] }] */
  HI.verlauf = function (acts, heuteISO, modus, n, sport, hrsOf) {
    const monat = modus === "M", G = [];
    const kopf = (iso) => (monat ? iso.slice(0, 7) : montag(iso));
    const m = new Map();
    for (const a of acts || []) {
      if (!passt(a, sport) || a.date > heuteISO) continue;
      const k = kopf(a.date);
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(a);
    }
    const keys = [...m.keys()].sort().reverse().slice(0, n);
    for (const k of keys) {
      const L = m.get(k).slice().sort((x, y) => (y.date + (y.start || "")).localeCompare(x.date + (x.start || "")));
      const von = monat ? k + "-01" : k, bis = monat ? add(add(von.slice(0, 7) + "-28", 4).slice(0, 7) + "-01", -1) : add(k, 6);
      const rows = L.map((a) => ({ id: a.id, sport: a.sport, name: a.name || "", date: a.date, start: a.start || "", stunden: hrsOf ? hrsOf(a) : 0, tl: isNum(a.tss) ? Math.round(a.tss) : null, klasse: HI.klasse(a) }));
      G.push({ key: k, titel: monat ? `${HI.MONATE[+k.slice(5, 7) - 1]} ${k.slice(0, 4)}` : `KW ${HI.kw(k)}`, von, bis, n: rows.length,
        stunden: rows.reduce((s, r) => s + (isNum(r.stunden) ? r.stunden : 0), 0), tl: rows.reduce((s, r) => s + (r.tl || 0), 0), acts: rows });
    }
    return G;
  };
  if (node) module.exports = HI; else window.HI = HI;
})();
