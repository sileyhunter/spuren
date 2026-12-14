/* Ironman Notebook V9.42.0 – Karte, Etappe K2: unteres Blatt «Sport | Suche», Chips, Filter-Blatt (karte-blatt-1.0, sport-wahl-1.0, filter-histogramm-1.0).
   Rein, ohne DOM: im Browser window.KF, in Node per require. Rechnet nur; die Oberfläche steht in index.html.
   - Sportwahl: nur Sportarten mit GPS-Spuren, mit Anzahl (Einheiten ohne GPS wie Rolle und Hallenbad haben keine Spur).
   - Histogramm mit Doppelregler (Komoot-Filter): Balken über alle eigenen Aktivitäten, Regler in ganzen Schritten (km, Höhenmeter);
     ganz links / ganz rechts heisst «keine Grenze» (leeres Feld in den bisherigen Filtern, damit `filtered()` unverändert bleibt).
   - Chip-Texte (Zeitraum, Länge, Höhe), Kennzahlzeile, Planer-Sportart zur gewählten Karten-Sportart. */
(function (root, factory) {
  const K = factory(typeof module === "object" && module.exports ? require("./zeit.js") : (root && root.ZEIT) || null);
  if (typeof module === "object" && module.exports) module.exports = K;
  if (root) root.KF = K;
})(typeof window !== "undefined" ? window : (typeof self !== "undefined" ? self : null), function (ZEIT) {
  "use strict";
  const KF = { VERSION: "karte-blatt-1.0", VERSIONEN: { blatt: "karte-blatt-1.0", sport: "sport-wahl-1.0", filter: "filter-histogramm-1.0", spuren: "spuren-kacheln-1.0" } };
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const p2 = (n) => String(n).padStart(2, "0");

  /* ---------- Sportwahl ---------- */
  KF.hatGps = (a) => !!(a && a.coords && a.coords.length > 1);
  /** Sportart-Schlüssel einer Aktivität, wie `filtered()` sie zuordnet (unbekannte → «andere»). */
  KF.sportVon = (a, SPORTS) => (a && SPORTS && SPORTS[a.sport] ? a.sport : "andere");
  /** [{k:"alle", n}, …Sportarten mit GPS-Spuren, grösste zuerst]. Sportarten ohne Spur fehlen. */
  KF.sportListe = function (acts, SPORTS) {
    const n = {}; let gesamt = 0;
    for (const a of acts || []) if (KF.hatGps(a)) { const k = KF.sportVon(a, SPORTS); n[k] = (n[k] || 0) + 1; gesamt++; }
    const arten = Object.keys(n).sort((x, y) => n[y] - n[x] || String((SPORTS[x] || {}).label || x).localeCompare(String((SPORTS[y] || {}).label || y), "de"))
      .map((k) => ({ k, label: (SPORTS[k] && SPORTS[k].label) || k, n: n[k] }));
    return [{ k: "alle", label: "Alle Sportarten", n: gesamt }].concat(arten);
  };
  /** Menge der gezeigten Sportarten nach einem Tipp: «alle» (oder unbekannt) = alle Schlüssel, sonst nur diese eine. */
  KF.sportMenge = (k, alleKeys) => (alleKeys.includes(k) ? new Set([k]) : new Set(alleKeys));
  /** Was ist gerade gewählt: «alle», ein Schlüssel oder «mehrere» (z. B. nach Mehrfachwahl unter «Mehr Filter»). */
  KF.sportWahl = function (menge, alleKeys) {
    const m = menge instanceof Set ? menge : new Set(menge || []);
    if (alleKeys.every((k) => m.has(k))) return "alle";
    if (m.size === 1) return [...m][0];
    return "mehrere";
  };
  /** Beschriftung des Knopfes: «Sport» (alle), Name der Sportart oder «Mehrere». */
  KF.sportKnopf = function (menge, alleKeys, SPORTS) {
    const w = KF.sportWahl(menge, alleKeys);
    return w === "alle" ? "Sport" : w === "mehrere" ? "Mehrere" : (SPORTS[w] && SPORTS[w].label) || w;
  };
  /** Kurze Meldung nach der Wahl. */
  KF.sportMeldung = (wahl, label, n) => (wahl === "alle" ? "Heatmap: alle Sportarten" : "Heatmap: nur " + label) + " · " + KF.zaehlText(n);
  /** Karten-Sportart → Sportart des Planers (`gemerkt` = zuletzt benutzte je Gruppe). Ohne Entsprechung (Schwimmen, Andere, Alle): null. */
  KF.planerSport = function (karteSport, gemerkt) {
    const g = gemerkt || {};
    return { rad: g.rad || "rennrad", lauf: g.laufen || "laufen", wandern: "wandern", ski: "skitour" }[karteSport] || null;
  };

  /* ---------- Texte ---------- */
  KF.zaehlText = (n) => { const x = Math.max(0, Math.round(Number(n) || 0)); return x === 1 ? "1 Aktivität" : x + " Aktivitäten"; };
  const tausend = (x) => String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g, "’");
  /** «128 Aktivitäten · 4’520 km · 210 h 15 min» (Zeit wie enduco, zeitformat-2.0). */
  KF.kennzeile = (n, km, sek, mitSpur) => KF.zaehlText(n) + (isNum(mitSpur) && mitSpur < n ? " (" + Math.max(0, Math.round(mitSpur)) + " mit Spur)" : "") + " · " + tausend(isNum(km) ? km : 0) + " km · " + (ZEIT ? ZEIT.hms(isNum(sek) ? sek : 0) : "–");   // karte-zaehlung-1.0: «1466 Aktivitäten (862 mit Spur)», wenn nicht alle eine GPS-Spur haben
  /** Chip «Länge»/«Höhe»: leer = keine Grenze. */
  KF.bereichText = function (min, max, einheit) {
    const a = isNum(min) ? min : null, b = isNum(max) ? max : null, e = " " + einheit;
    if (a == null && b == null) return "";
    if (b == null) return "ab " + a + e;
    if (a == null) return "bis " + b + e;
    return a + "–" + b + e;
  };

  /* ---------- Zeitraum ---------- */
  const isoTag = (d) => d.getUTCFullYear() + "-" + p2(d.getUTCMonth() + 1) + "-" + p2(d.getUTCDate());
  const aus = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || "")); return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null; };
  const dCH = (s) => { const d = aus(s); return d ? d.getUTCDate() + "." + (d.getUTCMonth() + 1) + "." + d.getUTCFullYear() : ""; };
  /** Welcher Schnellwahl entspricht der gesetzte Zeitraum? {key, text}; key: alles | jahr | 12m | 4w | saison | jahr:JJJJ | frei */
  KF.zeit = function (von, bis, heute) {
    const v = von || "", b = bis || "";
    if (!v && !b) return { key: "alles", text: "" };
    const h = aus(heute) || new Date(), y = h.getUTCFullYear(), sy = h.getUTCMonth() >= 3 ? y : y - 1;
    if (v === y + "-01-01" && !b) return { key: "jahr", text: "Dieses Jahr" };
    const vor = new Date(h.getTime() - 365 * 86400000);
    if (v === isoTag(vor) && !b) return { key: "12m", text: "12 Monate" };
    if (v === isoTag(new Date(h.getTime() - 28 * 86400000)) && !b) return { key: "4w", text: "Letzte 4 Wochen" };
    if (v === sy + "-04-01" && b === sy + "-10-31") return { key: "saison", text: "Saison Apr–Okt" };
    const m = /^(\d{4})-01-01$/.exec(v);
    if (m && b === m[1] + "-12-31") return { key: "jahr:" + m[1], text: m[1] };
    if (v && !b) return { key: "frei", text: "ab " + dCH(v) };
    if (!v && b) return { key: "frei", text: "bis " + dCH(b) };
    return { key: "frei", text: dCH(v) + "–" + dCH(b) };
  };

  /** Von-/Bis-Tag (ISO) einer Zeitraum-Schnellwahl (alles | jahr | 12m | 4w | saison) für den Tag `heute` (ISO); sonst null.
   *  Gleiche Rechnung wie KF.zeit, damit Chip und Kachel denselben Zeitraum setzen und wiedererkennen. */
  KF.zeitBereich = function (key, heute) {
    const h = aus(heute) || new Date(), y = h.getUTCFullYear(), sy = h.getUTCMonth() >= 3 ? y : y - 1;
    const vor = (tage) => isoTag(new Date(h.getTime() - tage * 86400000));
    if (key === "alles") return { von: "", bis: "" };
    if (key === "jahr") return { von: y + "-01-01", bis: "" };
    if (key === "12m") return { von: vor(365), bis: "" };
    if (key === "4w") return { von: vor(28), bis: "" };
    if (key === "saison") return { von: sy + "-04-01", bis: sy + "-10-31" };
    return null;
  };

  /* ---------- Heatmap-Kacheln unter «Meine Spuren» (K4-Rest, spuren-kacheln-1.0) ---------- */
  /** Drei Zeitraum-Kacheln (Alle · Dieses Jahr · Letzte 4 Wochen) und «Nach Sport»; sie schliessen sich gegenseitig aus. */
  KF.HEAT_KACHELN = [{ id: "alle", zeit: "alles", label: "Alle" }, { id: "jahr", zeit: "jahr", label: "Dieses Jahr" }, { id: "4w", zeit: "4w", label: "Letzte 4 Wochen" }];
  /** Welche Kachel gilt: «Nach Sport» (Modus sport), eine Zeitraum-Kachel (Modus heat und Zeitraum passt) oder keine (aus, oder Zeitraum aus dem Filter). */
  KF.heatKachel = function (modus, zeitKey) {
    if (modus === "sport") return "sport";
    if (modus !== "heat") return null;
    const k = KF.HEAT_KACHELN.find((x) => x.zeit === zeitKey);
    return k ? k.id : null;
  };
  /** Was ein Tipp auf eine Kachel bewirkt: {modus, zeit}; zeit = Schnellwahl-Schlüssel oder null (Zeitraum unverändert).
   *  Die schon gewählte Kachel schaltet die Spuren aus; jede andere schaltet sie ein (Zeitraum-Kacheln setzen den Zeitraum). */
  KF.heatTipp = function (modus, zeitKey, kachel) {
    if (KF.heatKachel(modus, zeitKey) === kachel) return { modus: "off", zeit: null };
    if (kachel === "sport") return { modus: "sport", zeit: null };
    const k = KF.HEAT_KACHELN.find((x) => x.id === kachel);
    return k ? { modus: "heat", zeit: k.zeit } : { modus, zeit: null };
  };
  /** Eine Zeile unter den Kacheln, wenn die Spuren eingeschränkt sind: «nur Rad · Zeitraum 12 Monate»; sonst leer.
   *  wahl = KF.sportWahl (alle | mehrere | Schlüssel), zeitKey/zeitText aus KF.zeit. */
  KF.heatInfo = function (o) {
    if (!o || (o.modus !== "heat" && o.modus !== "sport")) return "";
    const t = [];
    if (o.wahl && o.wahl !== "alle") t.push(o.wahl === "mehrere" ? "mehrere Sportarten" : "nur " + (o.sportLabel || o.wahl));
    if (o.zeitKey && !KF.HEAT_KACHELN.some((x) => x.zeit === o.zeitKey) && o.zeitText) t.push("Zeitraum " + o.zeitText);
    return t.join(" · ");
  };

  /* ---------- Histogramm mit Doppelregler ---------- */
  /** Skala: grösster Wert nach oben auf ganze Schritte gerundet, mindestens ein Schritt. n = Zahl der Regler-Schritte. */
  KF.skala = function (werte, schritt) {
    const s = isNum(schritt) && schritt > 0 ? schritt : 1;
    let mx = 0; for (const w of werte || []) if (isNum(w) && w > mx) mx = w;
    const n = Math.max(1, Math.ceil(mx / s));
    return { schritt: s, n, max: n * s };
  };
  /** Balken: Anzahl Werte je Bereich (Werte ≤ 0, fehlende und ungültige zählen nicht; der höchste Wert fällt in den letzten Balken). */
  KF.histogramm = function (werte, skala, balken) {
    const b = Math.max(1, Math.round(balken || 24)), z = new Array(b).fill(0);
    for (const w of werte || []) if (isNum(w) && w > 0) z[Math.min(b - 1, Math.floor((w / skala.max) * b))]++;
    return z;
  };
  /** Balkenhöhen 0–1 (höchster Balken = 1). */
  KF.hoehen = (z) => { const m = Math.max(0, ...z); return z.map((x) => (m ? x / m : 0)); };
  /** Reglerstellungen (0…n) → Grenzen; ganz links / ganz rechts = keine Grenze (null). */
  KF.grenzen = function (lo, hi, skala) {
    const a = Math.max(0, Math.min(skala.n, Math.round(lo))), b = Math.max(0, Math.min(skala.n, Math.round(hi)));
    const l = Math.min(a, b), h = Math.max(a, b);
    return { min: l <= 0 ? null : l * skala.schritt, max: h >= skala.n ? null : h * skala.schritt };
  };
  /** Wert eines Feldes → Reglerstellung (leer = ganz links bzw. rechts). */
  KF.stellung = function (wert, skala, istMax) {
    if (wert === "" || wert == null || !isNum(Number(wert))) return istMax ? skala.n : 0;
    return Math.max(0, Math.min(skala.n, Math.round(Number(wert) / skala.schritt)));
  };
  /** Ist der Balken i (von b) ausserhalb der gewählten Reglerstellungen? */
  KF.balkenAus = function (i, balken, lo, hi, skala) {
    const von = (i / balken) * skala.n, bis = ((i + 1) / balken) * skala.n;
    return bis <= lo || von >= hi;
  };

  /** «Zuletzt gesucht»: höchstens 8 Orte, nur auf diesem Gerät. Neuester zuerst, gleiche Namen nur einmal. */
  KF.VERLAUF_MAX = 8;
  KF.verlaufNeu = function (liste, ort) {
    const name = String((ort && ort.label) || "").trim();
    if (!name || !isNum(ort.lon) || !isNum(ort.lat)) return (liste || []).slice(0, KF.VERLAUF_MAX);
    const rest = (liste || []).filter((o) => o && String(o.label).trim().toLowerCase() !== name.toLowerCase());
    return [{ label: name, lon: ort.lon, lat: ort.lat }].concat(rest).slice(0, KF.VERLAUF_MAX);
  };

  return KF;
});
