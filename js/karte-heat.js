/* Ironman Notebook V9.43.0 – Karte, Etappe K4: Heatmap-Look «Klar» (heatmap-look-1.0).
   Rein, ohne DOM: im Browser window.KH, in Node per require. Rechnet nur; die Karte steht in index.html.
   Alle Farben, Linienbreiten und Deckkraft-Kurven der Heatmap stehen NUR hier (eine Stelle), samt Test auf Reihenfolge und Mindestkontrast.
   - «Klar» (Standard): dünne, scharfe Linien, Magenta → Rosa → Lachs → Creme, kaum Leuchten. Auf hellen Grundkarten läuft die Rampe
     dunkler (Magenta → Rot → Orange), weil Creme auf Hell nicht zu sehen wäre.
   - «Feuer»: der bisherige Look (breites Leuchten, Dunkelrot → Orange → Gelb → Weiss), unverändert.
   Nur Look und Bedienung sind einem fremden Vorbild nachempfunden; kein Name, kein Zeichen, keine Datei daraus. */
(function (root, factory) {
  const K = factory();
  if (typeof module === "object" && module.exports) module.exports = K;
  if (root) root.KH = K;
})(typeof window !== "undefined" ? window : (typeof self !== "undefined" ? self : null), function () {
  "use strict";
  const KH = { VERSION: "heatmap-look-1.0", VERSIONEN: { look: "heatmap-look-1.0" } };

  /* Zoomstufen, an denen die Breiten gelten (dazwischen exponentiell, wie bisher) */
  const ZOOM = [6, 10, 14, 17];

  /* ---------- Farben und Linien ---------- */
  KH.LOOKS = {
    klar: {
      id: "klar", label: "Klar",
      /* Stützstellen der Häufigkeit h (0 = einmal, 1 = ab der Referenz); dunkle Grundkarte (Nacht, Luftbild) */
      dunkel: [[0, "#B64494"], [0.15, "#CB508E"], [0.3, "#DF5289"], [0.5, "#EC6F81"], [0.7, "#F09B79"], [0.85, "#F5C490"], [1, "#F6D8A0"]],
      /* helle Grundkarten (Landeskarte, Winter, Grau, Ausland): dunkler, damit die häufigsten Wege nicht verschwinden */
      hell: [[0, "#B64494"], [0.3, "#C0356F"], [0.5, "#CC3A4E"], [0.7, "#D4562A"], [1, "#D86412"]],
      kern: { breite: [0.6, 1.1, 2, 2.6], deckkraft: [[0, 0.7], [0.5, 0.9], [1, 1]] },
      /* Rand statt Leuchten: sehr schmal, schwach, dunkel (hebt die Linie von hellen und bunten Karten ab) */
      rand: { farbe: "#140b12", breite: [1.4, 2.6, 4.4, 5.6], unschaerfe: [0.5, 1, 1.6, 2], deckkraft: [[0, 0.18], [1, 0.32]] },
    },
    feuer: {
      id: "feuer", label: "Feuer",
      dunkel: [[0, "#5e0b18"], [0.2, "#9a1a1c"], [0.4, "#d8401c"], [0.6, "#f78a1d"], [0.8, "#fcd34d"], [1, "#fffdf0"]],
      hell: [[0, "#5e0b18"], [0.2, "#9a1a1c"], [0.4, "#d8401c"], [0.6, "#f78a1d"], [0.8, "#fcd34d"], [1, "#fffdf0"]],
      kern: { breite: [0.6, 1.2, 2.4, 4], deckkraft: [[0, 0.6], [0.3, 0.85], [1, 1]] },
      rand: { farbe: null, breite: [2, 5, 12, 22], unschaerfe: [2, 5, 12, 22], deckkraft: [[0, 0.12], [1, 0.5]] },
    },
  };
  KH.STANDARD = "klar";
  KH.IDS = Object.keys(KH.LOOKS);
  /** Gültiger Look-Schlüssel (unbekannt → Standard). */
  KH.lesen = (x) => (typeof x === "string" && KH.LOOKS[x] ? x : KH.STANDARD);

  /** Dunkle Grundkarten: Nacht und Luftbild; alle anderen (Landeskarte, Winter, Grau, Ausland, Mapy) sind hell. */
  KH.DUNKLE_GRUENDE = ["nacht", "luft"];
  KH.hellerGrund = (baseId) => !KH.DUNKLE_GRUENDE.includes(baseId);

  /* ---------- Kontrast (WCAG) für den Test und die Prüfung ---------- */
  const hexRgb = (h) => { const m = /^#([0-9a-f]{6})$/i.exec(String(h)); if (!m) return null; const n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  KH.luminanz = function (hex) {
    const c = hexRgb(hex); if (!c) return NaN;
    const l = c.map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); });
    return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2];
  };
  KH.kontrast = function (a, b) { const x = KH.luminanz(a), y = KH.luminanz(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  /** Hintergründe, gegen die der Mindestkontrast gilt (schlechtester Fall: sehr dunkle Nachtkarte, helle Landeskarte). */
  KH.HINTERGRUND = { dunkel: "#1a1a1a", hell: "#f2f0e9" };
  KH.MIN_KONTRAST = 3;

  /* ---------- Ausdrücke für MapLibre ---------- */
  const stopsFlach = (stops) => stops.flatMap(([h, c]) => [h, c]);
  const kurve = (stops) => ["interpolate", ["linear"], ["get", "h"], ...stops.flatMap(([h, v]) => [h, v])];
  const zoomKurve = (werte) => ["interpolate", ["exponential", 1.4], ["zoom"], ...ZOOM.flatMap((z, i) => [z, werte[i]])];
  KH.rampe = function (look, hell) {
    const L = KH.LOOKS[KH.lesen(look)];
    return ["interpolate", ["linear"], ["get", "h"], ...stopsFlach(hell ? L.hell : L.dunkel)];
  };
  /** CSS-Verlauf für die Legende (gleiche Stützstellen wie die Karte). */
  KH.verlauf = function (look, hell) {
    const L = KH.LOOKS[KH.lesen(look)], s = hell ? L.hell : L.dunkel;
    return "linear-gradient(90deg, " + s.map(([h, c]) => c + " " + Math.round(h * 100) + "%").join(", ") + ")";
  };
  /** Paint-Eigenschaften der beiden Linienebenen: `rand` (heat-glow) und `kern` (heat-core). */
  KH.paint = function (look, hell) {
    const k = KH.lesen(look), L = KH.LOOKS[k], farbe = KH.rampe(k, !!hell);
    return {
      glow: { "line-color": L.rand.farbe || farbe, "line-opacity": kurve(L.rand.deckkraft), "line-width": zoomKurve(L.rand.breite), "line-blur": zoomKurve(L.rand.unschaerfe) },
      core: { "line-color": farbe, "line-opacity": kurve(L.kern.deckkraft), "line-width": zoomKurve(L.kern.breite) },
    };
  };
  /** Deckkraft einer Ebene mit Regler-Faktor f (1 = unverändert, wie `heatDeckkraft`). */
  KH.deckkraft = function (look, ebene, f) {
    const p = KH.paint(look, false)[ebene === "heat-glow" ? "glow" : "core"]["line-opacity"];
    return !(f < 1) ? p : ["*", Math.max(0, f), p];
  };

  /* ---------- Prüfungen (für den Test und die Durchklicks) ---------- */
  /** Fehlerliste (leer = in Ordnung): Stützstellen aufsteigend von 0 bis 1, Farben gültig, Kontrast, Reihenfolge. */
  KH.pruefen = function () {
    const f = [];
    for (const L of Object.values(KH.LOOKS)) {
      for (const art of ["dunkel", "hell"]) {
        const s = L[art];
        if (s[0][0] !== 0 || s[s.length - 1][0] !== 1) f.push(L.id + "/" + art + ": Stützstellen müssen bei 0 beginnen und bei 1 enden");
        for (let i = 1; i < s.length; i++) if (!(s[i][0] > s[i - 1][0])) f.push(L.id + "/" + art + ": Stützstellen nicht aufsteigend");
        for (const [, c] of s) if (!hexRgb(c)) f.push(L.id + "/" + art + ": ungültige Farbe " + c);
        if (L.id === "klar") for (const [, c] of s) if (KH.kontrast(c, KH.HINTERGRUND[art]) < KH.MIN_KONTRAST) f.push(L.id + "/" + art + ": Kontrast zu klein bei " + c);
      }
      // auf dunklem Grund wird die Linie mit der Häufigkeit heller
      for (let i = 1; i < L.dunkel.length; i++) if (!(KH.luminanz(L.dunkel[i][1]) > KH.luminanz(L.dunkel[i - 1][1]))) f.push(L.id + ": Rampe wird nicht heller bei " + L.dunkel[i][1]);
      if (L.kern.breite.length !== ZOOM.length || L.rand.breite.length !== ZOOM.length || L.rand.unschaerfe.length !== ZOOM.length) f.push(L.id + ": Breiten müssen zu den Zoomstufen passen");
    }
    return f;
  };
  KH.ZOOM = ZOOM.slice();
  return KH;
});
