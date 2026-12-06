/* Ironman Notebook V9.78.0 – Wetter in der Wochenplanung (wetter-plan-1.0).
   Silas am 6.12.2026: «das mit dem Wetter kann ja auch fürs Laufen gut sein – wenn ich im Winter ohnehin Rolle fahre, bevorzuge ich schönes Wetter beim Laufen».
   - Rechenteil (rein, ohne Netz): `WP.lesen` macht aus der Antwort von Open-Meteo (Tageswerte, 10 Tage) je Tag eine Note 0–100 (100 = schön): Regen, Regenwahrscheinlichkeit,
     Wind, Kälte, Hitze, Sonne. Fehlt ein Wert, bleibt der Tag ohne Note (nie 0 – sonst gälte er als schlechtes Wetter). Der Planer (`V66.verteilen`, Option `wetter`) legt
     wetterabhängige Einheiten auf die schöneren Tage (V66.wetterGewicht: im Sommer die lange Ausfahrt, im Winter das Laufen).
   - Oberfläche: nur mit Zustimmung (einmal, Karte auf «Heute»). Gesendet wird ein Punkt – der erste Startort, auf etwa 1 km gerundet – an Open-Meteo, ohne Name oder Konto.
     Nie in der Demo. Die Vorhersage wird höchstens alle drei Stunden geholt und auf dem Gerät gemerkt; ändert sich eine Note, zeichnet die Seite den Plan neu. */
(function (root, factory) {
  const WP = factory();
  if (typeof module === "object" && module.exports) module.exports = WP; else root.WP = WP;
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";
  const WP = { VERSIONS: { wetter: "wetter-plan-1.0" }, ALTER_MAX_MS: 3 * 3600 * 1000, FEHLER_PAUSE_MS: 30 * 60 * 1000, TAGE: 10 };
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const runden = (x, n) => { const f = Math.pow(10, n); return Math.round(x * f) / f; };

  /** Anfrage für einen Punkt, Koordinaten auf zwei Dezimalstellen (etwa 1 km) gerundet; Wind in km/h, Tage nach Zürcher Zeit. */
  WP.url = (lat, lon) =>
    "https://api.open-meteo.com/v1/forecast?latitude=" + runden(lat, 2) + "&longitude=" + runden(lon, 2) +
    "&daily=precipitation_sum,precipitation_probability_max,temperature_2m_max,temperature_2m_min,wind_speed_10m_max,sunshine_duration" +
    "&wind_speed_unit=kmh&timezone=Europe%2FZurich&forecast_days=" + WP.TAGE;

  /** Note eines Tages, 0–100 (100 = schön), oder null, wenn Regenmenge, Wind oder Höchsttemperatur fehlen. */
  WP.note = function (t) {
    if (!t || !isNum(t.regen) || !isNum(t.wind) || !isNum(t.tmax)) return null;
    let n = 90;
    n -= Math.min(50, t.regen * 6);                                   // 3 mm → −18, 8 mm und mehr → −48/−50
    if (isNum(t.wahrsch)) n -= Math.min(20, t.wahrsch * 0.2);
    if (t.wind > 20) n -= Math.min(25, t.wind - 20);                  // ab 20 km/h, bei 45 km/h −25
    if (t.tmax < 5) n -= Math.min(25, (5 - t.tmax) * 3);
    if (t.tmax > 28) n -= Math.min(25, (t.tmax - 28) * 4);
    if (isNum(t.sonne)) n += Math.min(10, t.sonne * 1.5);             // Sonnenstunden
    return Math.max(0, Math.min(100, Math.round(n)));
  };

  /** Antwort von Open-Meteo lesen → { "JJJJ-MM-TT": { n, regen, wahrsch, wind, tmax, tmin, sonne } }; n = null, wenn die Note fehlt. */
  WP.lesen = function (resp) {
    const d = resp && resp.daily;
    if (!d || !Array.isArray(d.time) || !d.time.length) throw new Error("Wetterantwort unlesbar.");
    const num = (a, i) => (Array.isArray(a) && isNum(a[i]) ? a[i] : null);
    const out = {};
    d.time.forEach((tag, i) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(tag)) return;
      const s = num(d.sunshine_duration, i);
      const t = { regen: num(d.precipitation_sum, i), wahrsch: num(d.precipitation_probability_max, i), wind: num(d.wind_speed_10m_max, i),
        tmax: num(d.temperature_2m_max, i), tmin: num(d.temperature_2m_min, i), sonne: s == null ? null : s / 3600 };
      out[tag] = Object.assign({ n: WP.note(t) }, t);
    });
    return out;
  };

  /** Nur die Noten (was der Planer braucht): { "JJJJ-MM-TT": { n } } ohne Tage ohne Note. */
  WP.noten = function (tage) {
    const o = {};
    for (const k of Object.keys(tage || {})) if (tage[k] && isNum(tage[k].n)) o[k] = { n: tage[k].n };
    return o;
  };
  /** Gleiche Noten? (Nur dann bleibt der Plan, wie er ist – kein Neuzeichnen.) */
  WP.gleich = function (a, b) {
    const x = WP.noten(a), y = WP.noten(b), kx = Object.keys(x), ky = Object.keys(y);
    return kx.length === ky.length && kx.every((k) => y[k] && y[k].n === x[k].n);
  };
  /** Muss die Vorhersage neu geholt werden? c = { t, lat, lon, tage } oder null; fehler = Zeit des letzten Fehlers (ms). */
  WP.neuLaden = (c, jetzt, ort, fehlerT) => {
    if (fehlerT && jetzt - fehlerT < WP.FEHLER_PAUSE_MS) return false;
    return !c || !c.tage || jetzt - c.t > WP.ALTER_MAX_MS || !ort || runden(c.lat, 2) !== runden(ort.lat, 2) || runden(c.lon, 2) !== runden(ort.lon, 2);
  };
  /** Wörter für die Note (Anzeige). */
  WP.wort = (n) => (!isNum(n) ? "unbekannt" : n >= 75 ? "schön" : n >= 50 ? "ordentlich" : n >= 30 ? "mässig" : "schlecht");

  /* ---------------- Oberfläche (nur im Browser) ---------------- */
  let CACHE = null, LAEDT = false, FEHLER_T = 0;
  const UI = () => (typeof window !== "undefined" ? window.V5UI : null);
  const core = () => { const u = UI(); return u && u.C ? u.C : null; };
  const SCHLUESSEL = "sf.wp.consent", SPEICHER = "sf.wp.vorhersage";
  // Speicher nur auf diesem Gerät (localStorage, JSON); in einem privaten Fenster ohne Speicher bleibt alles im Arbeitsspeicher dieser Sitzung
  const MEM = {};
  const lsGet = (k) => { try { const x = localStorage.getItem(k); return x == null ? (MEM[k] ?? null) : JSON.parse(x); } catch (e) { return MEM[k] ?? null; } };
  const lsSet = (k, v) => { MEM[k] = v; try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* privater Modus: nur Arbeitsspeicher */ } };
  const store = () => (typeof window !== "undefined" ? { get: (k, d) => { const x = lsGet(k); return x == null ? d : x; }, set: lsSet } : null);
  /** Zustimmung: true, false oder null (noch nicht gefragt). */
  WP.zustimmung = () => { const s = store(); const x = s ? s.get(SCHLUESSEL, null) : null; return x && typeof x.ja === "boolean" ? x.ja : null; };
  WP.zustimmen = (ja) => { const s = store(); if (s) s.set(SCHLUESSEL, { ja: !!ja, am: new Date().toISOString() }); if (ja) { FEHLER_T = 0; neuZeichnen(); } };
  /** Erster Startort mit Koordinaten (Eingaben auf dem Gerät, sonst die gespeicherten Daten) → { lat, lon, name } oder null. */
  WP.ort = function () {
    const u = UI(), c = core(); if (!u || !c) return null;
    const ib = u.Inbox && u.Inbox.data, D = c.D || {};
    const L = ib && Array.isArray(ib.startorte) ? ib.startorte : Array.isArray(D.startorte) ? D.startorte : [];
    const o = L.find((x) => x && isNum(x.lat) && isNum(x.lon));
    return o ? { lat: o.lat, lon: o.lon, name: o.name || "Startort" } : null;
  };
  const neuZeichnen = () => { try { document.dispatchEvent(new CustomEvent("meinplan")); } catch (e) { /* ohne Seite */ } };
  const lesenSpeicher = () => { const s = store(); const x = s ? s.get(SPEICHER, null) : null; return x && x.tage && isNum(x.t) ? x : null; };

  /** Vorhersage holen und merken; zeichnet den Plan neu, wenn sich Noten geändert haben. */
  WP.laden = async function (ort) {
    if (LAEDT || typeof fetch !== "function") return;
    LAEDT = true;
    try {
      const r = await fetch(WP.url(ort.lat, ort.lon));
      if (!r.ok) throw new Error("Wetter: " + r.status);
      const tage = WP.lesen(await r.json()), alt = CACHE && CACHE.tage;
      CACHE = { t: Date.now(), lat: ort.lat, lon: ort.lon, tage };
      const s = store(); if (s) s.set(SPEICHER, CACHE);
      if (!alt || !WP.gleich(alt, tage)) neuZeichnen();
    } catch (e) { FEHLER_T = Date.now(); console.error(e); }
    finally { LAEDT = false; }
  };

  /** Noten für den Planer: { "JJJJ-MM-TT": { n } } oder null (keine Zustimmung, Demo, kein Startort, noch nichts geholt). Holt bei Bedarf im Hintergrund nach. */
  WP.karte = function () {
    const c = core(); if (!c || c.IS_DEMO || WP.zustimmung() !== true) return null;
    const ort = WP.ort(); if (!ort) return null;
    if (!CACHE) CACHE = lesenSpeicher();
    if (WP.neuLaden(CACHE, Date.now(), ort, FEHLER_T)) WP.laden(ort);
    return CACHE && CACHE.tage && runden(CACHE.lat, 2) === runden(ort.lat, 2) && runden(CACHE.lon, 2) === runden(ort.lon, 2) ? WP.noten(CACHE.tage) : null;
  };

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  /** Einmalige Frage auf «Heute» (nicht in der Demo, nicht ohne Startort, nicht nach einer Antwort). */
  WP.karteHTML = function () {
    const c = core(); if (!c || c.IS_DEMO || WP.zustimmung() !== null) return "";
    const o = WP.ort(); if (!o) return "";
    return `<div class="card aa-banner wp-karte" role="status"><div class="aa-kopf"><b>Wetter in die Planung?</b></div>
      <p class="aa-text">Dann legt die Seite die lange Ausfahrt im Sommer und das Laufen im Winter (wenn du ohnehin Rolle fährst) von selbst auf die schönsten Tage der Woche. Dafür geht dein Startort «${esc(o.name)}», auf etwa 1 km gerundet, an Open-Meteo (open-meteo.com), ohne Name oder Konto. Heute und morgen, von dir gesetzte Einheiten und Tests bleiben, wie sie sind.</p>
      <div class="row aa-knoepfe"><button type="button" class="btn primary" data-wp="ja">Ja, Wetter nutzen</button><button type="button" class="btn" data-wp="nein">Nein</button></div></div>`;
  };
  WP.binden = function (box) {
    if (!box) return;
    box.querySelectorAll("[data-wp]").forEach((b) => (b.onclick = () => { WP.zustimmen(b.getAttribute("data-wp") === "ja"); neuZeichnen(); }));
  };
  return WP;
});
