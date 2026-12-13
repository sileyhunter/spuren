/* V9.99.80 heute-woche-1.0 (Silas am 13.12.2026, Auftrag Chat 5: «Du bist in Woche X von Y» wie bei enduco): rechnet aus dem Anfang des Plans, dem Hauptrennen und
   dem heutigen Tag die Wochennummer; rein (ohne DOM, auch in Node), die Seite zeichnet nur den Text und die Punktelinie.
   Anfang des Plans = Montag der Woche, in der die Seite eröffnet wurde (wie «Mitglied seit»); Ende = Woche des Hauptrennens. Sonderphasen (Lager, Urlaub, Krank)
   schneiden die Phasen, nicht die Wochenzählung: eine Woche im Lager bleibt eine Woche des Plans. Ist das Hauptrennen vorbei oder gibt es keines, gibt es keine Zeile. */
(function (root) {
  "use strict";
  const HW = {};
  const ISO = /^\d{4}-\d{2}-\d{2}$/;
  const T = (iso) => Date.parse(iso + "T12:00:00Z");
  const addTage = (iso, n) => new Date(T(iso) + n * 864e5).toISOString().slice(0, 10);
  const montag = (iso) => addTage(iso, -((new Date(T(iso)).getUTCDay() + 6) % 7));
  const wochen = (a, b) => Math.round((T(b) - T(a)) / 6048e5);
  HW.montag = montag;
  HW.VERSIONS = { woche: "heute-woche-1.0" };

  /** { nr, n, von, bis, anteil } oder null: Woche nr von n (ab 1), von = Montag der ersten, bis = Sonntag der letzten Woche, anteil 0–1 (nr ÷ n).
   *  Null bei fehlendem oder ungültigem Datum, Ziel vor dem Anfang oder schon vergangenem Ziel. */
  HW.planWoche = function (heute, anfang, ziel) {
    if (![heute, anfang, ziel].every((d) => typeof d === "string" && ISO.test(d)) || isNaN(T(heute)) || isNaN(T(anfang)) || isNaN(T(ziel))) return null;
    const m0 = montag(anfang), mh = montag(heute), mz = montag(ziel);
    if (mz < m0 || mh > mz) return null;
    const n = wochen(m0, mz) + 1, nr = Math.min(n, Math.max(1, wochen(m0, mh) + 1));
    return { nr, n, von: m0, bis: addTage(mz, 6), anteil: Math.round((nr / n) * 1000) / 1000 };
  };
  /** «Du bist in Woche 7 von 39.» */
  HW.text = (p) => (p ? `Du bist in Woche ${p.nr} von ${p.n}.` : "");
  /** Punktelinie als Fortschritt im Plan: graue Punkte über die ganze Breite, die grünen bis zum Anteil. Browser-Prozent, keine Farben im Markup. */
  HW.punkte = function (p) {
    if (!p) return "";
    const w = Math.round(p.anteil * 1000) / 10;
    return `<div class="hw-punkte" role="progressbar" aria-label="Fortschritt im Plan" aria-valuemin="1" aria-valuemax="${p.n}" aria-valuenow="${p.nr}" aria-valuetext="Woche ${p.nr} von ${p.n}"><i style="width:${w}%"></i></div>`;
  };
  if (typeof module !== "undefined" && module.exports) module.exports = HW; else root.HW = HW;
})(typeof window !== "undefined" ? window : globalThis);
