/* V9.99.42 reaktionen-blatt-1.0 – Anordnung für das Blatt «Deine Reaktionen» (Silas 12.12.2026: «weiter», Etappe 11; Entscheidung 19 aus `claude/entscheidungen-enduco-10-12-analyse.md`).
   Reine Anordnung ohne DOM und ohne eigene Rechnung: Erholung nach harten Einheiten, Verträglichkeit, Verteilung gegen Entwicklung und Blockbilanz kommen unverändert aus js/v82.js
   (V82.erholung, V82.vertraeglich, V82.verteilung, V82.bloecke; Mindestzahlen, Intervalle und Regeln wie auf der bisherigen Seite). Dieses Modul macht daraus je Thema ein Urteil in einem Wort
   (Chip) mit einer Zeile Zusatz für die Hauptliste und ordnet die Werte für die Blätter dahinter. Nur Beobachtung, keine Ursache und keine Trainingsvorgabe. */
(function () {
  "use strict";
  const node = typeof module === "object" && module.exports;
  const RE = {
    VERSION: "reaktionen-blatt-1.0",
    /** Gruppen im Blatt «Erholung nach harten Einheiten»: [Schlüssel in V82.erholung, kurzer Name für den Schalter]. */
    GRUPPEN: [["intensiv", "Alle harten"], ["rad", "Rad"], ["lauf", "Laufen"], ["lang", "Lange"]],
    /** Einteilungen im Blatt «Was du bisher verträgst»: [Schlüssel in V82.vertraeglich, kurzer Name für den Schalter, kurzer Name im Satz]. */
    DIMS: [["harte", "Harte", "Harte Einheiten"], ["stunden", "Stunden", "Wochenstunden"], ["laufkm", "Lauf-km", "Lauf-km"]],
    /** Die vier Themen der Hauptliste: [Schlüssel, Titel, Zusatz solange noch gerechnet wird]. */
    THEMEN: [
      ["erholung", "Erholung nach harten Einheiten", "HRV, Ruhepuls und Puls an den Tagen danach"],
      ["vertraeglich", "Was du bisher verträgst", "Harte Einheiten, Stunden und Lauf-km gegen deine Erholung"],
      ["verteilung", "Verteilung und Entwicklung", "Locker, mittel, hart je Block gegen die Effizienz danach"],
      ["bloecke", "Blockbilanz", "Je vier Wochen: Umfang, Fitness, Erholung, Effizienz"],
    ],
  };
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const kurz = (iso) => `${+String(iso).slice(8, 10)}.${+String(iso).slice(5, 7)}.`;
  RE.datum = kurz;
  RE.bereich = (von, bis) => `${kurz(von)}–${kurz(bis)}`;
  const offen = (sub) => ({ wort: "Nicht berechenbar", ton: "muted", sub: sub || "" });

  /** Urteil über die Erholung nach harten Einheiten (Gruppe «alle harten», wie der Satz über der Tabelle auf der bisherigen Seite). → { wort, ton, sub } */
  RE.erholung = function (E, MIN) {
    if (!E || !E.gruppen || !E.gruppen.intensiv) return offen();
    const g = E.gruppen.intensiv, M = (MIN && MIN.faelle) || 6, t = E.erholtTag, n = `${g.n} harte Einheiten`;
    if (g.n < M) return { wort: "Zu wenig Daten", ton: "muted", sub: `${g.n} von ${M} harten Einheiten` };
    if (t === 1) return { wort: "Schnell erholt", ton: "good", sub: `HRV und Ruhepuls schon am Morgen danach im Rahmen · ${n}` };
    if (t === 2) return { wort: "Erholt ab Tag 2", ton: "good", sub: `Am ersten Morgen noch deutlich, ab Tag 2 im Rahmen · ${n}` };
    if (t === 3) return { wort: "Erholt ab Tag 3", ton: "warn", sub: `Erst ab Tag 3 wieder im Rahmen · ${n}` };
    return { wort: "Kein klares Bild", ton: "muted", sub: `Die Zahlen je Tag stehen im Blatt · ${n}` };
  };

  /** Beschreibung einer Einteilung in einem Satz: «Harte Einheiten: üblich 2, bis 3 ohne Verschlechterung, ab 4 schlechter». */
  RE.kurzDim = function (d, name) {
    if (!d || !d.bezug) return `${name}: noch zu wenig Wochen`;
    const idx = (d.gruppen || []).findIndex((q) => q.label === d.bezug), ueber = (d.gruppen || []).slice(idx + 1).some((q) => q.genug);
    let t = `${name}: üblich ${d.bezug}`;
    if (d.bis && d.bis !== d.bezug) t += /^ab |\+$/.test(d.bis) ? `, auch ${d.bis} ohne Verschlechterung` : `, bis ${d.bis} ohne Verschlechterung`;
    else if (!ueber && !d.ab) t += ", für mehr noch zu wenig Wochen";
    if (d.ab) t += `, ab ${d.ab} schlechter`;
    return t;
  };
  /** Urteil über «Was du bisher verträgst». → { wort, ton, sub } */
  RE.vertraeglich = function (T) {
    if (!T || !T.dim) return offen();
    const dims = RE.DIMS.map(([k, , n]) => ({ d: T.dim[k], n })).filter((x) => x.d);
    const ab = dims.some((x) => x.d.ab), mitBezug = dims.filter((x) => x.d.bezug);
    const ueber = mitBezug.some((x) => { const i = x.d.gruppen.findIndex((q) => q.label === x.d.bezug); return x.d.gruppen.slice(i + 1).some((q) => q.genug); });
    const sub = dims.slice(0, 2).map((x) => RE.kurzDim(x.d, x.n)).join(" · ");
    if (!mitBezug.length) return { wort: "Zu wenig Daten", ton: "muted", sub: `${T.n} Wochen, je Gruppe mindestens 4` };
    if (ab) return { wort: "Grenze erkennbar", ton: "warn", sub };
    if (ueber) return { wort: "Bisher verträglich", ton: "good", sub };
    return { wort: "Noch zu wenig für mehr", ton: "muted", sub };
  };

  /** Urteil über «Verteilung und Entwicklung». → { wort, ton, sub } */
  RE.verteilung = function (V, MIN) {
    if (!V || !V.zusammenhang) return offen();
    const Z = V.zusammenhang, ok = Z.filter((z) => z.status !== "zu wenig"), neg = Z.filter((z) => z.status === "negativ"), pos = Z.filter((z) => z.status === "positiv");
    const P = (MIN && MIN.paare) || 8;
    if (!ok.length) return { wort: "Zu wenig Daten", ton: "muted", sub: `${V.n} Block-Paare, mindestens ${P} nötig` };
    if (neg.length && pos.length) return { wort: "Gemischt", ton: "warn", sub: `${neg.length + pos.length} klare Zusammenhänge in beide Richtungen · ${V.n} Block-Paare` };
    if (neg.length) return { wort: "Zusammenhang erkennbar", ton: "warn", sub: `${neg[0].name}: eher schlechtere Effizienz` };
    if (pos.length) return { wort: "Zusammenhang erkennbar", ton: "good", sub: `${pos[0].name}: eher bessere Effizienz` };
    return { wort: "Kein klarer Zusammenhang", ton: "muted", sub: `Verteilung gegen Effizienz im Block danach · ${V.n} Block-Paare` };
  };

  /** Ein Zusammenhang aus V82.verteilung als Chip und Zusatz: «Anteil hart im Block → Rad-Effizienz im Block danach». → { wort, ton, sub } */
  RE.zusammenhang = function (z, MIN) {
    const P = (MIN && MIN.paare) || 8, kz = (v) => String(v.toFixed(2)).replace(".", ",").replace("-", "−");
    if (!z || z.status === "zu wenig") return { wort: "Zu wenig Daten", ton: "muted", sub: `${z ? z.n : 0} von ${P} Block-Paaren` };
    const zahlen = isNum(z.rho) ? `Rangkorrelation ${kz(z.rho)} · ${z.n} Block-Paare` : `${z.n} Block-Paare`;
    if (z.status === "negativ") return { wort: "Schlechtere Effizienz", ton: "warn", sub: `Mehr davon ging mit schlechterer Effizienz einher · ${zahlen}` };
    if (z.status === "positiv") return { wort: "Bessere Effizienz", ton: "good", sub: `Mehr davon ging mit besserer Effizienz einher · ${zahlen}` };
    if (z.status === "unklar") return { wort: "Unklar", ton: "muted", sub: zahlen };
    return { wort: "Kein klarer Zusammenhang", ton: "muted", sub: `${z.instabil ? "Hängt davon ab, wo die Blöcke beginnen · " : ""}${zahlen}` };
  };

  /** Urteil über die Blockbilanz (letzter Block). → { wort, ton, sub } */
  RE.bloecke = function (B) {
    if (!B || !Array.isArray(B.bloecke) || !B.bloecke.length) return offen();
    const b = B.bloecke[B.bloecke.length - 1], f = b.bilanz && b.bilanz.fitness, sub = `Letzter Block ${RE.bereich(b.von, b.bis)} · ${b.harte} harte Einheiten`;
    if (f === "steigt") return { wort: "Fitness steigt", ton: "good", sub };
    if (f === "sinkt") return { wort: "Fitness sinkt", ton: "warn", sub };
    if (f === "hält") return { wort: "Fitness hält", ton: "muted", sub };
    return { wort: "Noch offen", ton: "muted", sub };
  };

  /** Alle vier Themen: erg = { erholung, vertraeglich, verteilung, bloecke } (fehlend = noch nicht gerechnet); MIN = V82.MIN. → [{ key, titel, wort, ton, sub, offen }] */
  RE.zeilen = function (erg, MIN) {
    erg = erg || {};
    return RE.THEMEN.map(([k, titel, ersatz]) => {
      if (!(k in erg)) return { key: k, titel, wort: "Wird berechnet …", ton: "muted", sub: ersatz, offen: true };
      const f = RE[k], u = erg[k] == null ? offen("Noch zu wenig Daten") : f(erg[k], MIN);
      return Object.assign({ key: k, titel, offen: false }, u);
    });
  };

  /** Werte der Tage 1–3 einer Gruppe für das Blatt «Erholung»: je Tag drei Zeilen (HRV, Ruhepuls, Puls bei gleicher Leistung).
   *  wert = Anzeige (V82.wert), deutlich = in ungünstiger Richtung, n = Fälle, genug = Mindestzahl erreicht. */
  RE.tage = function (E, gruppe, V82) {
    const g = E && E.gruppen && E.gruppen[gruppe]; if (!g) return null;
    const M = V82.MIN.faelle, MK = V82.MARKER;
    return [0, 1, 2].map((i) => ({
      tag: i + 1,
      zeilen: ["hrv", "rhr", "puls"].map((m) => {
        const t = g.marker[m].tage[i], genug = !!t && t.n >= M, hat = genug && isNum(t.diff);
        return { marker: m, name: MK[m].name, n: t ? t.n : 0, genug, wert: hat ? V82.wert(t.diff, m) : "–", deutlich: !!(hat && V82.deutlich(t.diff, t.kiDiff, E.swc[m], MK[m].schlecht)) };
      }),
    }));
  };

  if (node) module.exports = RE;
  if (typeof window !== "undefined") window.RE = RE;
})();
