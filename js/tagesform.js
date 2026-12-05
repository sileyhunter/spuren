/* V9.52.0 tagesform-1.0 / z1-gang-1.0: ein einziger Tageswert aus Erholung der Nacht, Ampel, Check-in und Belastung – und was er mit der Grundlage macht.
   Reine Rechenlogik ohne DOM, ohne Zugriff auf Daten (alles kommt als Parameter). Die Seite zeigt zwei Dinge, die sich bisher teils widersprachen
   (Ampel «normal» bei Erholung 81 %, «bereit» bei 60 %): die Ampel prüft Grenzen (Krankheit, Schmerz, Schlaf, Last) und entscheidet über harte Einheiten,
   die Erholung ist ein Messwert der Nacht. Die Tagesform fasst beides zu einer Aussage zusammen: frisch, mittel oder müde – mit den Gründen daneben.
   Eigene Festlegungen (Annahmen, nicht gemessen; Wissen Kapitel «coach»):
   - Punkte: Erholung der Nacht tief (unter 34 %) 2, mittel (34–66 %, die gelbe Zone des Rings) 1; HRV 7 Tage deutlich unter Referenz 2, unter Referenz 1; Ruhepuls deutlich erhöht 2,
     erhöht 1; Check-in Beine, Energie oder Schlaf belastet (ab 75 % der Skala) 2, mittel (ab 50 %) 1 – es zählt der schlechteste; Belastung hoch 1; Schlaf
     sehr kurz 2; Atemfrequenz oder Hauttemperatur erhöht je 1. Zeigt die Ampel «vorsichtig», gilt mindestens «müde». Krankheitszeichen: «krank» (Ruhetag,
     das entscheidet die Ampel, nicht diese Logik).
   - Stufen: 0 Punkte frisch, 1–2 mittel, ab 3 müde. Ohne Morgenwerte (Erholung, HRV, Ruhepuls alle unbekannt) und unter 3 Punkten: «unklar».
   - Grundlage bei Müdigkeit: Rad und Laufen (Laufen seit V9.54.0, z1-lauf-1.0). Müde: die lockere Einheit heute im oberen Z1 statt Z2/FatMax – Rad 80–100 % der Obergrenze
     von Z1 (z. B. Z1 bis 150 W → 120–150 W), Laufen vom Beginn von Z2 bis 30 s/km langsamer (z. B. Z2 ab 6:00 → 6:00–6:30/km), Puls bei beiden bis zum Beginn von Z2.
     Mittel: nur, wenn morgen eine harte Einheit an Land steht (dann ist die Grundlage heute die Vorbereitung darauf). Frisch: nie. Lange Ausfahrt und langer Lauf: nur bei «müde».
   - Z1 setzt auf dem Rad weniger Ermüdung pro Minute als Z2: die Rad-Grundlage wird darum um etwa 20 % länger (höchstens 30 min, mindestens 15 min), nie über die Zeit
     laut Verfügbarkeit und nie über die längste Einheit der Phase. Beim Laufen kein Zuschlag (Sehnen und Muskeln tragen mehr Stoss): gleich lang. Die harten Einheiten
     bleiben im Plan – das ist der Reiz, nicht die Grundlage.
   Die Seite ändert nie selbst etwas: der Vorschlag erscheint im Täglichen Coach (Anlass «gang»), Annehmen und Ablehnen wie dort. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.TF = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const TF = { VERSIONS: { tagesform: "tagesform-1.0", gang: "z1-gang-1.0" } };
  const isNum = (x) => typeof x === "number" && isFinite(x);
  TF.GRENZE = { muede: 3, mittel: 1 };
  TF.ERHOLUNG = { rot: 34, gruen: 67 };                              // Erholung der Nacht: unter 34 % tief (2 Punkte), 34–66 % mittel (1), ab 67 % gut (0)
  TF.PLUS = { anteil: 0.2, max: 30, min: 15 };                      // Z1-Fassung: etwa 20 % länger, höchstens 30 min, mindestens 15 min (sonst gleich lang)
  TF.STUFEN = ["frisch", "mittel", "muede", "krank", "unklar"];
  TF.WORT = { frisch: "frisch", mittel: "mittel", muede: "müde", krank: "krank", unklar: "unklar" };

  /** Tagesform aus dem Ergebnis von FK.readiness (Tag = heute). → { v, stufe, wort, punkte, gruende [Text], vertrauen } */
  TF.wert = function (r) {
    const out = { v: TF.VERSIONS.tagesform, stufe: "unklar", wort: TF.WORT.unklar, punkte: null, gruende: [], vertrauen: "gering" };
    if (!r || !r.indikatoren) { out.gruende.push("Ampel nicht berechenbar"); return out; }
    const ind = r.indikatoren;
    if (ind.krank && ind.krank.status === "angegeben") {
      Object.assign(out, { stufe: "krank", wort: TF.WORT.krank, punkte: 99, gruende: [`Krankheitszeichen angegeben (${(ind.krank.zeichen || []).join(", ")})`] });
      return out;
    }
    let p = 0; const gr = [];
    const add = (n, txt) => { if (n > 0) { p += n; gr.push({ n, txt }); } };
    const e = ind.erholung || {};
    if (isNum(e.wert) && e.status !== "nicht vergleichbar") {          // Grenzen wie die Farben des Rings (WHOOP): unter 34 % rot, bis 66 % gelb, ab 67 % grün – nie «Mittel erholt» im Ring und «frisch» daneben
      if (e.wert < TF.ERHOLUNG.rot) add(2, `Erholung der Nacht ${e.wert} % (tief)`);
      else if (e.wert < TF.ERHOLUNG.gruen) add(1, `Erholung der Nacht ${e.wert} % (mittel)`);
    }
    const h = ind.hrv || {};
    if (h.status === "deutlich unter Referenz") add(2, `HRV 7 Tage Ø ${h.wert7} ms deutlich unter deiner Referenz`);
    else if (h.status === "unter Referenz") add(1, `HRV 7 Tage Ø ${h.wert7} ms unter deiner Referenz`);
    const rh = ind.rhr || {};
    if (rh.status === "deutlich erhöht") add(2, `Ruhepuls ${rh.diff > 0 ? "+" : ""}${Math.round(rh.diff * 10) / 10} bpm über deinem Schnitt`);
    else if (rh.status === "erhöht") add(1, `Ruhepuls ${rh.diff > 0 ? "+" : ""}${Math.round(rh.diff * 10) / 10} bpm über deinem Schnitt`);
    // Check-in: schlechtester der drei Werte Beine, Energie, Schlaf (Anteil an der Skala 0 … 1)
    const b = ind.befinden || {};
    if (b.status && b.status !== "nicht angegeben" && isNum(b.skala)) {
      const teile = [["muskel", "Beine"], ["muede", "Energie"], ["schlaf", "Schlaf"]].filter(([k]) => isNum(b[k]) && b[k] >= 1 && b[k] <= b.skala)
        .map(([k, l]) => ({ l, v: b[k], a: (b[k] - 1) / (b.skala - 1) })).sort((x, y) => y.a - x.a);
      const w = teile[0];
      if (w && w.a >= 0.75) add(2, `${w.l} ${w.v}/${b.skala} im Check-in (belastet)`);
      else if (w && w.a >= 0.5) add(1, `${w.l} ${w.v}/${b.skala} im Check-in (mittel)`);
    }
    if (ind.last && ind.last.status === "hoch") add(1, "Belastung der letzten Tage hoch");
    if (ind.schlaf && ind.schlaf.status === "sehr kurz") add(2, `Schlaf nur ${Math.round(ind.schlaf.wert * 10) / 10} h`);
    if (ind.atem && ind.atem.status === "erhöht") add(1, "Atemfrequenz im Schlaf erhöht");
    if (ind.haut && ind.haut.status === "erhöht") add(1, "Hauttemperatur in der Nacht erhöht");
    const ampelVorsichtig = r.status === "vorsichtig";
    if (ampelVorsichtig && p < TF.GRENZE.muede) { gr.push({ n: 0, txt: "Ampel zeigt «vorsichtig»" }); p = TF.GRENZE.muede; }
    const bekannt = ["erholung", "hrv", "rhr"].filter((k) => ind[k] && !["unbekannt", "nicht vergleichbar"].includes(ind[k].status)).length;
    out.punkte = p;
    out.vertrauen = bekannt >= 3 ? "hoch" : bekannt >= 2 ? "mittel" : "gering";
    if (p >= TF.GRENZE.muede) out.stufe = "muede";
    else if (bekannt === 0) out.stufe = "unklar";
    else out.stufe = p >= TF.GRENZE.mittel ? "mittel" : "frisch";
    out.wort = TF.WORT[out.stufe];
    out.gruende = gr.sort((x, y) => y.n - x.n).map((x) => x.txt);
    if (out.stufe === "frisch") {
      if (isNum(e.wert)) out.gruende.push(`Erholung der Nacht ${e.wert} %`);
      if (h.wert7 && (h.status === "im Bereich" || h.status === "über Referenz")) out.gruende.push(`HRV 7 Tage Ø ${h.wert7} ms im Bereich`);
    } else if (out.stufe === "unklar") out.gruende.push("Die Morgenwerte von heute fehlen noch (Erholung, HRV, Ruhepuls)");
    return out;
  };

  /** Soll die Grundlage heute im oberen Z1 statt Z2/FatMax sein? tf = Ergebnis von TF.wert, o = { art: "locker"|"lang", folgeHart: ob morgen eine harte Einheit
   *  an Land steht }. → { warum: "muede"|"vorbereitung" } oder null. */
  TF.gangNoetig = function (tf, o) {
    if (!tf || !o) return null;
    if (tf.stufe === "muede") return { warum: "muede" };
    if (tf.stufe === "mittel" && o.art === "locker" && o.folgeHart) return { warum: "vorbereitung" };
    return null;
  };

  /** Zusätzliche Minuten für die Z1-Fassung (Z1 ermüdet weniger pro Minute): etwa 20 %, auf 5 min abgerundet, höchstens 30, mindestens 15 – sonst 0.
   *  grenze = höchste erlaubte Dauer (Verfügbarkeit, Phase, Baustein). */
  TF.plus = function (dauer, grenze) {
    if (!isNum(dauer) || dauer <= 0) return 0;
    let p = Math.min(Math.floor((dauer * TF.PLUS.anteil) / 5) * 5, TF.PLUS.max);
    if (isNum(grenze)) p = Math.min(p, Math.floor((grenze - dauer) / 5) * 5);
    return p >= TF.PLUS.min ? p : 0;
  };

  return TF;
});
