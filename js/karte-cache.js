/* Ironman Notebook V9.36.0 – Karte: Heatmap zwischenspeichern, Kartenausschnitt merken (karte-cache-1.0, Etappe B8 «Bereinigung»).
 * Reine Rechnung ohne Karte und ohne Speicher (läuft auch in Node, tests/test_v9360.cjs): Unterschrift einer Aktivitätenliste, kleiner Zwischenspeicher
 * (zuletzt benutzt), Prüfung eines gemerkten Kartenausschnitts. Das Speichern selbst (Arbeitsspeicher, verschlüsselt im Gerät) steht in index.html. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.KC = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const KC = { VERSION: "karte-cache-1.0", ALGO: "heat-1", ANSICHT_MAX_TAGE: 60 };
  const isNum = (x) => typeof x === "number" && isFinite(x);

  /** Unterschrift der Liste: ändert sich, sobald eine Aktivität dazukommt, wegfällt oder ihre Spur sich ändert (Punktzahl, Anfang, Ende). */
  KC.signatur = function (acts) {
    let h = 0x811c9dc5, n = 0;
    const mix = (s) => { for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } };
    for (const a of acts || []) {
      const c = (a && a.coords) || [], p = c[0] || [], q = c[c.length - 1] || [];
      mix(`${a && a.id}|${c.length}|${p[0]},${p[1]}|${q[0]},${q[1]};`);
      n++;
    }
    return `${KC.ALGO}:${n}:${h.toString(16)}`;
  };

  /** Zwischenspeicher mit den zuletzt benutzten Einträgen. */
  KC.Speicher = function (max) {
    const m = new Map(), limit = Math.max(1, max || 4);
    return {
      get(k) { if (!m.has(k)) return null; const v = m.get(k); m.delete(k); m.set(k, v); return v; },
      put(k, v) { m.delete(k); m.set(k, v); while (m.size > limit) m.delete(m.keys().next().value); return v; },
      has: (k) => m.has(k),
      get size() { return m.size; },
      keys: () => [...m.keys()],
    };
  };

  /** Gemerkter Kartenausschnitt {c:[lng,lat], z, b, p, t} → bereinigt oder null (ungültig, zu alt). */
  KC.ansicht = function (v, jetztMs) {
    if (!v || !Array.isArray(v.c) || v.c.length !== 2 || !isNum(v.c[0]) || !isNum(v.c[1]) || !isNum(v.z)) return null;
    if (v.c[0] < -180 || v.c[0] > 180 || v.c[1] < -85 || v.c[1] > 85 || v.z < 1 || v.z > 22) return null;
    if (isNum(v.t) && isNum(jetztMs) && jetztMs - v.t > KC.ANSICHT_MAX_TAGE * 864e5) return null;
    return { c: [v.c[0], v.c[1]], z: v.z, b: isNum(v.b) ? v.b : 0, p: isNum(v.p) && v.p >= 0 && v.p <= 85 ? v.p : 0 };
  };
  KC.ansichtVon = (c, z, b, p, jetztMs) => ({ c: [Math.round(c.lng * 1e5) / 1e5, Math.round(c.lat * 1e5) / 1e5], z: Math.round(z * 100) / 100, b: Math.round(b || 0), p: Math.round(p || 0), t: jetztMs });

  /** Nicht speichern, wenn die Heatmap sehr gross ist (Speicher des Geräts): Punktzahl der Linien. */
  KC.PUNKTE_MAX = 1500000;
  KC.speicherbar = (feats) => { let n = 0; for (const f of feats || []) { n += (f.geometry && f.geometry.coordinates && f.geometry.coordinates.length) || 0; if (n > KC.PUNKTE_MAX) return false; } return true; };
  return KC;
});
