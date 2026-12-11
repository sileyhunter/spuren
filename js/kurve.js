/* V9.99.38 kurve-1.0 – gemeinsamer Baustein «Kurve über die Zeit» für die neuen Analyse-Blätter (Silas 11.12.2026: «du kannst weiter machen», Etappe 10; Entscheidungen 8 und 22 aus
   `claude/entscheidungen-enduco-10-12-analyse.md`: weiche Kurve mit Fläche, Skala rechts, Punkte je Messung, Markierung des letzten Werts, Fadenkreuz bei Auswahl).
   Nur Text (SVG-Zeichenketten) und Rechnung, keine DOM-Zugriffe: darum ohne Browser testbar. Die Zeitachse ist echte Zeit (Abstände zwischen Messungen bleiben sichtbar), nicht «je Punkt gleich breit».
   Genutzt zuerst vom Blatt «Leistungsentwicklung» (js/entwicklung-ui.js); die Blätter Erholung/Monitoring (js/erholung-ui.js) und Trainingsdaten haben noch ihre eigenen Zeichner
   und folgen mit «Diagramme überall» (Etappe 12). Farben nur über Variablen (css/v6.css, Abschnitt «kv-»). Nichts hier ändert Plan oder Daten. */
(function () {
  "use strict";
  const node = typeof module === "object" && module.exports;
  const KV = { VERSION: "kurve-1.0" };
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const MON = ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sept.", "Okt.", "Nov.", "Dez."];
  const r1 = (v) => v.toFixed(1);

  /** Tag-Nummer (UTC) eines ISO-Datums; null bei Unsinn. */
  KV.tagNr = function (iso) { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ""); return m ? Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5) : null; };
  KV.iso = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
  /** Lage eines Datums im Fenster [von, bis] als Anteil 0…1 (ausserhalb: null). */
  KV.anteil = function (iso, von, bis) {
    const a = KV.tagNr(iso), v = KV.tagNr(von), b = KV.tagNr(bis);
    if (a == null || v == null || b == null || b <= v || a < v || a > b) return null;
    return (a - v) / (b - v);
  };

  /** Marken der Zeitachse: n gleichmässig verteilte Daten mit Text (bis 200 Tage «11. Dez.», sonst «Dez. 2025»). → [{ iso, f, text }] */
  KV.achse = function (von, bis, n) {
    const v = KV.tagNr(von), b = KV.tagNr(bis);
    if (v == null || b == null || b <= v) return [];
    n = Math.max(2, Math.min(6, n || 4));
    const lang = b - v > 200, out = [];
    for (let i = 0; i < n; i++) {
      const f = i / (n - 1), iso = KV.iso(v + Math.round(f * (b - v))), d = { j: +iso.slice(0, 4), m: +iso.slice(5, 7), t: +iso.slice(8, 10) };
      out.push({ iso, f, text: lang ? `${MON[d.m - 1]} ${d.j}` : `${d.t}. ${MON[d.m - 1]}` });
    }
    return out;
  };

  /** «Schöne» Teilstriche: { min, max, schritte } mit etwa n Abschnitten, Grenzen auf Vielfache des Schritts gerundet (Schritt 1, 2, 2,5, 5 oder 10 mal eine Zehnerpotenz). */
  KV.ticks = function (min, max, n) {
    n = n || 3;
    if (!isNum(min) || !isNum(max)) return { min: 0, max: 1, schritte: [0, 1], schritt: 1 };
    if (!(max > min)) { min = min - 1; max = max + 1; }
    const roh = (max - min) / n, p = Math.pow(10, Math.floor(Math.log10(roh))), f = roh / p, st = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
    const lo = Math.floor(min / st + 1e-9) * st, hi = Math.ceil(max / st - 1e-9) * st, s = [];
    for (let v = lo; v <= hi + st / 2; v += st) s.push(Math.round(v * 1000) / 1000);
    return { min: lo, max: hi, schritte: s, schritt: st };
  };

  /** Weicher Pfad durch Punkte [{x, y}] (Catmull-Rom; die Steuerpunkte bleiben zwischen den Nachbarwerten, es schwingt nichts über). weich false: Linienzug. */
  KV.pfad = function (pts, weich) {
    const p = (pts || []).filter((q) => q && isNum(q.x) && isNum(q.y));
    if (!p.length) return "";
    if (p.length === 1) return `M${r1(p[0].x)},${r1(p[0].y)}`;
    if (!weich) return p.map((q, i) => `${i ? "L" : "M"}${r1(q.x)},${r1(q.y)}`).join(" ");
    let d = `M${r1(p[0].x)},${r1(p[0].y)}`;
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c, lo = Math.min(b.y, c.y), hi = Math.max(b.y, c.y);
      const y1 = Math.max(lo, Math.min(hi, b.y + (c.y - a.y) / 6)), y2 = Math.max(lo, Math.min(hi, c.y - (e.y - b.y) / 6));
      const x1 = Math.min(c.x, Math.max(b.x, b.x + (c.x - a.x) / 6)), x2 = Math.max(b.x, Math.min(c.x, c.x - (e.x - b.x) / 6));   // auch die Steuerpunkte in x bleiben zwischen den Nachbarn: keine Schleifen bei dicht und weit gemischten Abständen
      d += ` C${r1(x1)},${r1(y1)} ${r1(x2)},${r1(y2)} ${r1(c.x)},${r1(c.y)}`;
    }
    return d;
  };

  /** Standardmasse der Zeichenfläche (viewBox 340 × 230): Fläche x0…x1, y ya…yb, Skala rechts, Achsentext unter yb. */
  KV.MASSE = { w: 340, h: 218, x0: 8, x1: 296, ya: 14, yb: 176 };

  /** Lage der Punkte in der Zeichenfläche. o = { von, bis, skala:{min,max}, masse? , punkte:[{iso, v, …}] } → Kopien mit x, y, f (nur Punkte im Fenster mit Zahl). */
  KV.lage = function (o) {
    const M = Object.assign({}, KV.MASSE, o.masse || {}), s = o.skala || { min: 0, max: 1 }, sp = s.max - s.min || 1;
    const px = (f) => M.x0 + f * (M.x1 - M.x0), py = (v) => M.yb - ((v - s.min) / sp) * (M.yb - M.ya);
    const pts = (o.punkte || []).map((p) => { const f = KV.anteil(p.iso, o.von, o.bis); return f != null && isNum(p.v) ? Object.assign({}, p, { f, x: px(f), y: py(Math.max(s.min, Math.min(s.max, p.v))), p }) : null; }).filter(Boolean);
    return { M, px, py, pts };
  };

  /** Index des Punkts, der einem Anteil der Breite (0…1 über die Zeichenfläche) am nächsten liegt; null ohne Punkte. */
  KV.naechster = function (pts, f) {
    if (!pts || !pts.length || !isNum(f)) return null;
    let best = 0, bd = Infinity;
    pts.forEach((p, i) => { const d = Math.abs(p.f - f); if (d < bd) { bd = d; best = i; } });
    return best;
  };
  /** Anteil der Zeichenfläche (0…1) aus der Stelle des Zeigers; box = Rechteck des SVG (Pixel), M = Masse. */
  KV.anteilAusX = function (rect, M, clientX) {
    if (!rect || !(rect.width > 0)) return null;
    const vx = ((clientX - rect.left) / rect.width) * M.w;
    return Math.max(0, Math.min(1, (vx - M.x0) / (M.x1 - M.x0)));
  };

  /**
   * SVG der Kurve. o = {
   *   von, bis (ISO), skala: { min, max, schritte }, fmt(v) für die Skala, masse?,
   *   linie: [{ iso, v }] (die Kurve geht durch diese Punkte, alt → neu), flaeche: true,
   *   punkte: [{ iso, v, art }] – Punkte; art wird zur Klasse kv-p-<art> (z. B. an, ref, hohl),
   *   hlinien: [{ von, bis, v, klasse }] – waagrechte Linien (z. B. Median eines Zeitraums),
   *   marke: { iso, v, text } – letzter Wert, hervorgehoben,
   *   sel: { iso, v } – gewählter Punkt (Fadenkreuz), fokus: null | art (andere Arten blasser),
   *   achse: [{ iso, text }] (sonst KV.achse), aria }
   */
  KV.svg = function (o) {
    const L = KV.lage(o), M = L.M, s = o.skala || { min: 0, max: 1, schritte: [0, 1] }, fmt = o.fmt || ((v) => String(v));
    const gitter = (s.schritte || []).map((v) => { const y = L.py(v); return `<line class="kv-g" x1="${M.x0}" x2="${M.x1}" y1="${r1(y)}" y2="${r1(y)}"/><text class="kv-yr" x="${M.x1 + 8}" y="${r1(y + 4)}">${esc(fmt(v))}</text>`; }).join("");
    const lp = (o.linie || []).map((p) => { const f = KV.anteil(p.iso, o.von, o.bis); return f != null && isNum(p.v) ? { x: L.px(f), y: L.py(Math.max(s.min, Math.min(s.max, p.v))) } : null; }).filter(Boolean);
    const flaeche = o.flaeche !== false && lp.length > 1 ? `<path class="kv-fl" d="${KV.pfad(lp, true)} L${r1(lp[lp.length - 1].x)},${M.yb} L${r1(lp[0].x)},${M.yb} Z"/>` : "";
    const linie = lp.length > 1 ? `<path class="kv-l" d="${KV.pfad(lp, true)}"/>` : "";
    const hl = (o.hlinien || []).map((h) => {
      const a = Math.max(0, KV.anteil(h.von < o.von ? o.von : h.von, o.von, o.bis) ?? 0), b = KV.anteil(h.bis > o.bis ? o.bis : h.bis, o.von, o.bis);
      if (b == null || !isNum(h.v) || KV.tagNr(h.bis) < KV.tagNr(o.von) || KV.tagNr(h.von) > KV.tagNr(o.bis)) return "";
      const y = L.py(Math.max(s.min, Math.min(s.max, h.v)));
      return `<line class="kv-h ${esc(h.klasse || "")}" x1="${r1(L.px(a))}" x2="${r1(L.px(b))}" y1="${r1(y)}" y2="${r1(y)}"/>`;
    }).join("");
    const dots = L.pts.map((p) => `<circle class="kv-p kv-p-${esc(p.art || "an")}${o.fokus && p.art !== o.fokus ? " kv-dim" : ""}" cx="${r1(p.x)}" cy="${r1(p.y)}" r="${p.art === "hohl" ? 3 : 3.6}"/>`).join("");
    let marke = "";
    if (o.marke && isNum(o.marke.v)) {
      const f = KV.anteil(o.marke.iso, o.von, o.bis);
      if (f != null) { const x = L.px(f), y = L.py(Math.max(s.min, Math.min(s.max, o.marke.v))), links = f > 0.82; marke = `<circle class="kv-m" cx="${r1(x)}" cy="${r1(y)}" r="5.6"/><text class="kv-mt" x="${r1(links ? x - 9 : x)}" y="${r1(links ? y + 4 : Math.max(M.ya + 2, y - 11))}" text-anchor="${links ? "end" : "middle"}">${esc(o.marke.text || fmt(o.marke.v))}</text>`; }
    }
    let sel = "";
    if (o.sel && isNum(o.sel.v)) {
      const f = KV.anteil(o.sel.iso, o.von, o.bis);
      if (f != null) { const x = L.px(f), y = L.py(Math.max(s.min, Math.min(s.max, o.sel.v))); sel = `<line class="kv-sel" x1="${r1(x)}" x2="${r1(x)}" y1="${M.ya - 4}" y2="${M.yb}"/><circle class="kv-sp" cx="${r1(x)}" cy="${r1(y)}" r="5.2"/>`; }
    }
    const ac = o.achse || KV.achse(o.von, o.bis, 4);
    const ax = ac.map((a, k) => { const f = a.f != null ? a.f : KV.anteil(a.iso, o.von, o.bis); return f == null ? "" : `<text class="kv-xl" x="${r1(L.px(f))}" y="${M.yb + 20}" text-anchor="${k === 0 ? "start" : k === ac.length - 1 ? "end" : "middle"}">${esc(a.text)}</text>`; }).join("");
    return `<svg class="kv-svg" viewBox="0 0 ${M.w} ${M.h}" role="img" aria-label="${esc(o.aria || "Kurve über die Zeit; ziehen oder Pfeiltasten wählt eine Messung")}">${gitter}${hl}${flaeche}${linie}${dots}${marke}${sel}${ax}</svg>`;
  };

  if (node) module.exports = KV;
  if (typeof window !== "undefined") window.KV = KV;
})();
