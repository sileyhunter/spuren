/* Ironman Notebook – V9.51.0 wetter-reihe-1.0 (Karte K6): Wetter entlang der Route als Datenreihe.
 * Reine Rechnung (läuft auch in Node, tests/test_v9510.cjs): UV-Stufen, Kopfzeile «Dauer · Ø °C · Σ mm · Ø km/h», Anteil Gegen-/Seiten-/Rückenwind,
 * Wettersymbole, regelbasierte Empfehlungen (kein Sprachmodell; Schwellen als Konstanten unten). Kein Netz, kein DOM.
 * Grundsatz wie im Rest des Planers: fehlt ein Wert, ist er unbekannt – es wird nichts geraten und nie «0» angezeigt.
 * Eingabe sind «Schritte» (je 20 m der Route, von routen-ui.js aus dem Wetterfeld gebaut):
 *   { ds: Länge m, dt: Zeit s, temp: °C, regen: mm/h, pop: %, boe: km/h, along: km/h (+ Rückenwind, − Gegenwind), uvi, sonne: 0–1, unix } */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.RW = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const RW = { VERSION: "wetter-reihe-1.0" };
  const isNum = (v) => typeof v === "number" && isFinite(v);
  const komma = (x, n) => x.toFixed(n).replace(".", ",");

  /** Schwellen der Empfehlungen und der Windanteile (Entscheid im CHANGELOG V9.51.0). */
  RW.SCHWELLEN = {
    wind_kmh: 5,          // wie die Legende: unter −5 km/h Gegenwind, ab +5 km/h Rückenwind, dazwischen seitlich/schwach
    regen_mm: 0.5,        // mm/h an mindestens einem Punkt → Regen erwartet
    pop_pct: 40,          // Regenwahrscheinlichkeit an mindestens einem Punkt → Regen möglich (Vorgabe aus dem Auftrag K6)
    gegen_pct: 40,        // Anteil Gegenwind an der Strecke
    boe_kmh: 50,          // Böen
    heiss_c: 28, kalt_c: 8,        // kalt: Silas am 5.12.2026 «schon bis 8 °C» (vorher 3 °C)
    uv: 6,                // «hoch» nach WHO
    max_saetze: 3,
  };

  /** UV-Stufen nach WHO: [Schlüssel, Beschriftung, von (einschliesslich), bis (ausschliesslich)]. */
  RW.UV_STUFEN = [
    ["u0", "niedrig (UV 0–2)", -1, 3], ["u3", "mässig (UV 3–5)", 3, 6], ["u6", "hoch (UV 6–7)", 6, 8],
    ["u8", "sehr hoch (UV 8–10)", 8, 11], ["u11", "extrem (UV ab 11)", 11, 99],
  ];
  RW.uvStufe = (v) => { if (!isNum(v)) return null; const s = RW.UV_STUFEN.find((x) => v >= x[2] && v < x[3]); return s ? s[0] : null; };
  RW.uvText = (v) => (isNum(v) ? `UV ${v < 3 ? komma(v, 1) : Math.round(v)}` : "UV unbekannt");

  /** Klasse des Längswinds (km/h; + Rückenwind): «gegen», «seite», «rueck» oder null (unbekannt). Grenzen wie die Legende im Planer. */
  RW.windKlasse = (alongKmh) => (!isNum(alongKmh) ? null : alongKmh < -RW.SCHWELLEN.wind_kmh ? "gegen" : alongKmh >= RW.SCHWELLEN.wind_kmh ? "rueck" : "seite");

  /** Anteile der Strecke (in %, nach Länge): {gegen, seite, rueck, unbekannt}; Summe 100, wenn die Strecke eine Länge hat. */
  RW.windAnteile = function (schritte) {
    const s = { gegen: 0, seite: 0, rueck: 0, unbekannt: 0 };
    let L = 0;
    for (const x of schritte || []) { if (!x || !isNum(x.ds) || x.ds <= 0) continue; L += x.ds; s[RW.windKlasse(x.along) || "unbekannt"] += x.ds; }
    if (!L) return null;
    const p = (m) => (100 * m) / L;
    return { gegen: p(s.gegen), seite: p(s.seite), rueck: p(s.rueck), unbekannt: p(s.unbekannt), laenge_m: L };
  };
  /** «Gegenwind 20 % · seitlich 50 % · Rückenwind 30 %» (unbekannt nur, wenn es einen Anteil gibt). */
  RW.windAnteileText = function (a) {
    if (!a) return "";
    const r = (v) => Math.round(v);
    const t = [`Gegenwind ${r(a.gegen)} %`, `seitlich ${r(a.seite)} %`, `Rückenwind ${r(a.rueck)} %`];
    if (a.unbekannt >= 0.5) t.push(`unbekannt ${r(a.unbekannt)} %`);
    return t.join(" · ");
  };

  /**
   * Kopfzeile wie bei Komoot: Dauer, Ø Temperatur (zeitgewichtet), Σ Niederschlag (mm über die Fahrzeit), Ø Tempo.
   * Fehlende Werte zählen nicht mit; ist weniger als die Hälfte der Zeit bekannt, bleibt der Wert null. Σ mm ist dann eine Untergrenze (`regenUnvollstaendig`).
   */
  RW.kopfzeile = function (schritte, dauerS, laengeM, fahrS) {
    let tT = 0, tN = 0, rS = 0, rN = 0, zeit = 0;
    for (const x of schritte || []) {
      if (!x || !isNum(x.dt) || x.dt <= 0) continue;
      zeit += x.dt;
      if (isNum(x.temp)) { tT += x.temp * x.dt; tN += x.dt; }
      if (isNum(x.regen)) { rS += (x.regen * x.dt) / 3600; rN += x.dt; }
    }
    const genug = (n) => zeit > 0 && n >= zeit * 0.5;
    const fahr = isNum(fahrS) && fahrS > 0 ? fahrS : zeit;
    return {
      dauer_s: isNum(dauerS) ? dauerS : zeit || null,
      temp: genug(tN) ? tT / tN : null,
      regen_mm: genug(rN) ? rS : null, regenUnvollstaendig: genug(rN) && rN < zeit * 0.99,
      kmh: isNum(laengeM) && laengeM > 0 && fahr > 0 ? (laengeM / fahr) * 3.6 : null,
    };
  };
  /** «2:05 h · Ø 6 °C · Σ 0,3 mm · Ø 24 km/h»; dauerText kommt von der Seite (gleiche Schreibweise wie die Zahlenzeile). */
  RW.kopfText = function (k, dauerText) {
    if (!k) return "";
    const t = [];
    if (dauerText) t.push(dauerText);
    if (isNum(k.temp)) t.push(`Ø ${Math.round(k.temp)} °C`);
    if (isNum(k.regen_mm)) t.push(`Σ ${k.regenUnvollstaendig ? "mind. " : ""}${k.regen_mm < 0.05 ? "0" : komma(k.regen_mm, k.regen_mm < 10 ? 1 : 0).replace(",0", "")} mm`);
    if (isNum(k.kmh)) t.push(`Ø ${Math.round(k.kmh)} km/h`);
    return t.join(" · ");
  };

  /**
   * Wettersymbol: nachts Mond (ausserhalb von Sonnenauf- bis -untergang), Regen vor Sonne, sonst nach dem Sonnenanteil der Stunde.
   * Ohne Angabe (kein Regenwert und kein Sonnenwert) kein Symbol – nichts raten.
   */
  RW.symbol = function (w, nacht) {
    if (!w) return null;
    if (nacht) return { z: "🌙", text: "Nacht" };
    if (isNum(w.regen) && w.regen >= 0.1) return { z: "🌧️", text: "Regen" };
    if (!isNum(w.sonne)) return null;
    return w.sonne >= 0.6 ? { z: "☀️", text: "sonnig" } : w.sonne >= 0.25 ? { z: "⛅", text: "wechselhaft" } : { z: "☁️", text: "bewölkt" };
  };

  /**
   * Empfehlungen: höchstens drei kurze Sätze, in dieser Reihenfolge der Dringlichkeit: Dunkelheit, Regen, Gegenwind, Böen, Hitze, Kälte, UV.
   * z: { dunkelStart, dunkelEnde (bool), aufText, unterText, regenMax, popMax, gegenPct, boeMax, tempMax, tempMin, uvMax }; fehlt ein Feld, greift die Regel nicht.
   */
  RW.empfehlungen = function (z) {
    if (!z) return [];
    const S = RW.SCHWELLEN, out = [];
    if (z.dunkelStart && z.dunkelEnde) out.push("Teile der Fahrt im Dunkeln: Licht mitnehmen.");
    else if (z.dunkelEnde) out.push(`Ende nach Sonnenuntergang${z.unterText ? " (" + z.unterText + ")" : ""}: Licht mitnehmen.`);
    else if (z.dunkelStart) out.push(`Start vor Sonnenaufgang${z.aufText ? " (" + z.aufText + ")" : ""}: Licht mitnehmen.`);
    if (isNum(z.regenMax) && z.regenMax >= S.regen_mm) out.push(`Regen erwartet (bis ${komma(z.regenMax, 1).replace(",0", "")} mm/h): wasserdichte Jacke einpacken.`);
    else if (isNum(z.popMax) && z.popMax >= S.pop_pct) out.push(`Regen möglich (bis ${Math.round(z.popMax)} %): wasserdichte Jacke einpacken.`);
    if (isNum(z.gegenPct) && z.gegenPct >= S.gegen_pct) out.push(`Viel Gegenwind (${Math.round(z.gegenPct)} % der Strecke): andere Richtung oder Startzeit prüfen.`);
    if (isNum(z.boeMax) && z.boeMax >= S.boe_kmh) out.push(`Starke Böen (bis ${Math.round(z.boeMax)} km/h): vorsichtig fahren.`);
    if (isNum(z.tempMax) && z.tempMax >= S.heiss_c) out.push(`Heiss (bis ${Math.round(z.tempMax)} °C): genug Wasser mitnehmen.`);
    if (isNum(z.tempMin) && z.tempMin <= S.kalt_c) out.push(`Kalt (bis ${Math.round(z.tempMin)} °C hinunter): Handschuhe und warme Kleidung mitnehmen.`);
    if (isNum(z.uvMax) && z.uvMax >= S.uv) out.push(`Hoher UV-Index (${Math.round(z.uvMax)}): Sonnencreme und Sonnenbrille.`);
    return out.slice(0, S.max_saetze);
  };

  /** Höchst- und Tiefstwerte der Schritte für die Empfehlungen (nur bekannte Werte). */
  RW.extreme = function (schritte) {
    const m = { regenMax: null, popMax: null, boeMax: null, tempMax: null, tempMin: null, uvMax: null };
    for (const x of schritte || []) {
      if (!x) continue;
      if (isNum(x.regen)) m.regenMax = m.regenMax == null ? x.regen : Math.max(m.regenMax, x.regen);
      if (isNum(x.pop)) m.popMax = m.popMax == null ? x.pop : Math.max(m.popMax, x.pop);
      if (isNum(x.boe)) m.boeMax = m.boeMax == null ? x.boe : Math.max(m.boeMax, x.boe);
      if (isNum(x.temp)) { m.tempMax = m.tempMax == null ? x.temp : Math.max(m.tempMax, x.temp); m.tempMin = m.tempMin == null ? x.temp : Math.min(m.tempMin, x.temp); }
      if (isNum(x.uvi)) m.uvMax = m.uvMax == null ? x.uvi : Math.max(m.uvMax, x.uvi);
    }
    return m;
  };

  /** Alles für die Seite aus einer Schrittliste und den Sonnenzeiten (Unix) des Starttags: Kopfzeile, Windanteile, Empfehlungen. */
  RW.auswerten = function (schritte, opt) {
    opt = opt || {};
    const ex = RW.extreme(schritte), wind = RW.windAnteile(schritte);
    const s = opt.sonne && isNum(opt.sonne.auf) && isNum(opt.sonne.unter) ? opt.sonne : null;
    const dunkelStart = !!(s && isNum(opt.startUnix) && opt.startUnix < s.auf), dunkelEnde = !!(s && isNum(opt.endeUnix) && opt.endeUnix > s.unter);
    const empf = RW.empfehlungen(Object.assign({}, ex, { dunkelStart, dunkelEnde, aufText: opt.aufText || "", unterText: opt.unterText || "", gegenPct: wind ? wind.gegen : null }));
    return { kopf: RW.kopfzeile(schritte, opt.dauerS, opt.laengeM, opt.fahrS), wind, empfehlungen: empf, extreme: ex, dunkelStart, dunkelEnde };
  };

  return RW;
});
