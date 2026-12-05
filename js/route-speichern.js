/* Ironman Notebook – V9.48.0 route-speichern-1.0 (Karte K5, Teil 1: «Fertig» wird «Weiter» und öffnet das Blatt «Route speichern»).
 * Das Blatt zeigt Name, Start (Datum, Uhrzeit), eine Wetterzeile und «Speichern»; danach «GPX herunterladen» und «Teilen».
 * Dieser Teil ist rein (läuft auch in Node, tests/test_v9480.cjs): Zeitformat Zürich, Wetterpunkte entlang der Route, Wetterzeile,
 * Eintrag in der Routenliste, Texte für das GPX (Zusammenfassung und je Wegpunkt) und die Prüfung des Starts (Prognose nur 15 Tage voraus).
 * Die Verdrahtung steht in js/routen-ui.js, die Oberfläche prüft tools/durchklick_planer.py. Nie eine Zeit an den Trackpunkten (Garmin liest die Datei sonst
 * als Aktivität statt als Strecke); das Wetter steht nur in den Beschreibungen. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.RS = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const RS = { VERSION: "route-speichern-1.0", ZEITZONE: "Europe/Zurich", PUNKTE: 10, PROGNOSE_TAGE: 15 };
  const isNum = (v) => typeof v === "number" && isFinite(v);
  const WT = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
  const RICHTUNG = ["N", "NO", "O", "SO", "S", "SW", "W", "NW"];
  const kommaZahl = (x, n) => x.toFixed(n).replace(".", ",");

  /** Unix-Sekunden → Teile in Zürcher Zeit (unabhängig von der Zeitzone des Geräts). */
  RS.zuerich = function (unix) {
    if (!isNum(unix)) return null;
    const f = new Intl.DateTimeFormat("en-GB", { timeZone: RS.ZEITZONE, year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", weekday: "short" });
    const o = {}; for (const p of f.formatToParts(new Date(unix * 1000))) o[p.type] = p.value;
    const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(o.weekday);
    return { jahr: +o.year, monat: +o.month, tag: +o.day, hh: +o.hour, mm: +o.minute, wd };
  };
  const hhmm = (z) => String(z.hh).padStart(2, "0") + ":" + String(z.mm).padStart(2, "0");
  /** «13:00» */
  RS.uhr = (unix) => { const z = RS.zuerich(unix); return z ? hhmm(z) : ""; };
  /** «Do 13:00» (Start-Chip) */
  RS.startChip = (unix) => { const z = RS.zuerich(unix); return z ? `${WT[z.wd]} ${hhmm(z)}` : ""; };
  /** «Do 3.12. 13:00» */
  RS.startLang = (unix) => { const z = RS.zuerich(unix); return z ? `${WT[z.wd]} ${z.tag}.${z.monat}. ${hhmm(z)}` : ""; };
  /** «3.12. 12:47» (Stand der Prognose; mit Tag, weil der Stand in einer gespeicherten Route alt sein kann) */
  RS.standText = (unix) => { const z = RS.zuerich(unix); return z ? `${z.tag}.${z.monat}. ${hhmm(z)}` : ""; };
  /** Wert für `<input type="datetime-local">` in Zürcher Zeit: «2026-12-04T13:00». */
  RS.inputWert = function (unix) { const z = RS.zuerich(unix); return z ? `${z.jahr}-${String(z.monat).padStart(2, "0")}-${String(z.tag).padStart(2, "0")}T${hhmm(z)}` : ""; };

  /** Windrichtung (Grad, woher der Wind kommt) → «NW». */
  RS.richtung = (grad) => (isNum(grad) ? RICHTUNG[Math.round((((grad % 360) + 360) % 360) / 45) % 8] : null);
  const kmh = (ms) => (isNum(ms) ? Math.round(ms * 3.6) : null);

  /** Start prüfen: «vergangen» (mehr als eine Stunde her), «zuweit» (mehr als 15 Tage voraus: keine Prognose), sonst null. */
  RS.startProbleme = function (startUnix, jetztUnix) {
    if (!isNum(startUnix) || !isNum(jetztUnix)) return null;
    if (startUnix > jetztUnix + RS.PROGNOSE_TAGE * 86400) return "zuweit";
    if (startUnix < jetztUnix - 3600) return "vergangen";
    return null;
  };

  /** Gespeicherter Start einer Route: nur wenn er noch nicht vorbei ist, sonst gilt wieder die Standardzeit (`standard`). */
  RS.startFuerGeladene = (gespeichert, jetztUnix, standard) => (isNum(gespeichert) && gespeichert >= jetztUnix ? gespeichert : standard);

  /**
   * Wetter an etwa zehn Stellen entlang der Route (km, Durchfahrtszeit, Temperatur, Niederschlag, Wind, Richtung).
   * opt: { L: Länge in m, zeitAn(d) → Unix, feld(d, unix, kurs) → Wetter oder null, kursAn(d) → Grad oder undefined, n }
   * Fehlende Werte bleiben null (nie 0 geraten).
   */
  RS.wetterPunkte = function (opt) {
    const L = opt && opt.L, n = Math.max(2, (opt && opt.n) || RS.PUNKTE);
    if (!isNum(L) || L <= 0 || typeof opt.feld !== "function" || typeof opt.zeitAn !== "function") return [];
    const out = [];
    for (let i = 0; i < n; i++) {
      const d = (L * i) / (n - 1), t = opt.zeitAn(d), w = isNum(t) ? opt.feld(d, t, typeof opt.kursAn === "function" ? opt.kursAn(d) : undefined) : null;
      if (!w) continue;
      out.push({
        km: +(d / 1000).toFixed(1), t: Math.round(t),
        temp: isNum(w.temp) ? Math.round(w.temp) : null,
        regen: isNum(w.regen) ? +w.regen.toFixed(1) : null,
        wind: kmh(w.speed), boe: kmh(w.gust), richtung: RS.richtung(w.dirFrom),
        uv: isNum(w.uvi) ? +w.uvi.toFixed(1) : null, sonne: isNum(w.sonne) ? +w.sonne.toFixed(2) : null,      // sonne-1.0
      });
    }
    return out;
  };
  /** Eintrag in der gespeicherten Route: nur was sich lesen lässt, nichts Persönliches ausser den Zahlen der Prognose. */
  RS.wetterEintrag = function (punkte, standUnix, tag) {
    if (!Array.isArray(punkte) || !punkte.length || !isNum(standUnix)) return null;
    const e = { stand: Math.round(standUnix), quelle: "Open-Meteo", punkte };
    // sonne-1.0: Sonnenauf-/-untergang und Sonnenstunden des Tages am Start (nur wenn der Dienst sie lieferte)
    if (tag && isNum(tag.auf) && isNum(tag.unter)) e.sonne = { auf: Math.round(tag.auf), unter: Math.round(tag.unter), stunden: isNum(tag.stunden) ? +tag.stunden.toFixed(1) : null };
    return e;
  };

  const bereich = (werte, einheit) => {
    const v = werte.filter(isNum); if (!v.length) return null;
    const a = Math.min(...v), b = Math.max(...v);
    return a === b ? `${a} ${einheit}` : `${a} bis ${b} ${einheit}`;
  };
  /** Kurzfassung der Punkte: Temperatur (Bereich), Niederschlag (Höchstwert einer Stunde), Wind (Mittel und Richtung am Start). */
  RS.zusammenfassung = function (punkte) {
    if (!Array.isArray(punkte) || !punkte.length) return null;
    const temps = punkte.map((p) => p.temp), regen = punkte.map((p) => p.regen).filter(isNum), winde = punkte.map((p) => p.wind).filter(isNum);
    const tmin = temps.filter(isNum).length ? Math.min(...temps.filter(isNum)) : null, tmax = temps.filter(isNum).length ? Math.max(...temps.filter(isNum)) : null;
    const mittelTemp = tmin == null ? null : Math.round((tmin + tmax) / 2);
    const rmax = regen.length ? Math.max(...regen) : null;
    const wmitte = winde.length ? Math.round(winde.reduce((a, b) => a + b, 0) / winde.length) : null;
    const wmax = winde.length ? Math.max(...winde) : null;
    const boe = punkte.map((p) => p.boe).filter(isNum), bmax = boe.length ? Math.max(...boe) : null;
    const start = punkte[0] || {};
    const uvs = punkte.map((p) => p.uv).filter(isNum), uvMax = uvs.length ? Math.max(...uvs) : null;
    return { tmin, tmax, temp: mittelTemp, regenMax: rmax, windMittel: wmitte, windMax: wmax, boeMax: bmax, richtung: start.richtung || null, uvMax };
  };
  const tempText = (z) => (z.tmin == null ? "Temperatur unbekannt" : z.tmax - z.tmin >= 3 ? `${z.tmin} bis ${z.tmax} °C` : `${z.temp} °C`);
  const regenText = (z) => (z.regenMax == null ? "Niederschlag unbekannt" : `${kommaZahl(z.regenMax, z.regenMax < 10 ? 1 : 0).replace(",0", "")} mm`);
  const windText = (z) => (z.windMittel == null ? "Wind unbekannt" : `Wind ${z.windMittel} km/h${z.richtung ? " " + z.richtung : ""}`);
  const uvText = (z) => (z.uvMax == null ? "" : `UV ${z.uvMax < 3 ? kommaZahl(z.uvMax, 1) : Math.round(z.uvMax)}`);
  const sonneText = (w) => (w && w.sonne && isNum(w.sonne.stunden) ? `Sonne ${kommaZahl(w.sonne.stunden, 1)} h` : "");
  /** «4 °C · 0 mm · Wind 1 km/h O · UV 1,2 · Sonne 3,5 h · Stand 12:47» (UV und Sonne nur, wenn der Dienst sie lieferte; Stand mit Tag, wenn er nicht von heute ist). */
  RS.wetterZeile = function (wetter, jetztUnix) {
    const z = RS.zusammenfassung(wetter && wetter.punkte); if (!z) return "";
    const stand = isNum(wetter.stand) ? (isNum(jetztUnix) && RS.standText(wetter.stand).split(" ")[0] === RS.standText(jetztUnix).split(" ")[0] ? "Stand " + RS.uhr(wetter.stand) : "Stand " + RS.standText(wetter.stand)) : "";
    return [tempText(z), regenText(z), windText(z), uvText(z), sonneText(wetter), stand].filter(Boolean).join(" · ");
  };
  /** Kurzfassung für die Hauptleiste des Planers (stufen-1.0): wie die Wetterzeile, ohne Stand. */
  RS.wetterKurz = function (wetter) {
    const z = RS.zusammenfassung(wetter && wetter.punkte); if (!z) return "";
    return [tempText(z), regenText(z), windText(z), uvText(z), sonneText(wetter)].filter(Boolean).join(" · ");
  };
  /** Dunkelheit: «Start vor Sonnenaufgang (07:52) · Ankunft 17:12 nach Sonnenuntergang (16:44)»; leer, wenn alles im Hellen liegt oder die Zeiten fehlen. */
  RS.dunkelWarnung = function (wetter, startUnix, endeUnix) {
    const s = wetter && wetter.sonne; if (!s || !isNum(s.auf) || !isNum(s.unter)) return "";
    const t = [];
    if (isNum(startUnix) && startUnix < s.auf) t.push(`Start vor Sonnenaufgang (${RS.uhr(s.auf)})`);
    if (isNum(endeUnix) && endeUnix > s.unter) t.push(`Ankunft ${RS.uhr(endeUnix)} nach Sonnenuntergang (${RS.uhr(s.unter)})`);
    return t.join(" · ");
  };
  /** «Sonne 07:52–16:44» (Sonnenauf- bis -untergang am Start); leer ohne Angabe. */
  RS.sonnenZeiten = (wetter) => (wetter && wetter.sonne && isNum(wetter.sonne.auf) && isNum(wetter.sonne.unter) ? `Sonne ${RS.uhr(wetter.sonne.auf)}–${RS.uhr(wetter.sonne.unter)}` : "");
  /** «2026-12-08» aus einer Startzeit (Zürcher Datum). */
  RS.isoDatum = (unix) => { const v = RS.inputWert(unix); return v ? v.slice(0, 10) : ""; };

  /** Ein Zeichen kürzer: nur Temperatur für die Routenliste («4 °C» oder «3 bis 6 °C»). */
  RS.temperaturKurz = function (wetter) { const z = RS.zusammenfassung(wetter && wetter.punkte); return z && z.tmin != null ? tempText(z) : ""; };
  /** Zusatz hinter km und Hm in Gespeichert › Routen: «Do 3.12. 13:00 · 4 °C» (leer, wenn nichts gespeichert ist). */
  RS.listeZusatz = function (rec) {
    if (!rec) return "";
    return [isNum(rec.start) ? RS.startLang(rec.start) : "", RS.temperaturKurz(rec.wetter)].filter(Boolean).join(" · ");
  };

  /** Beschreibung für `<metadata><desc>` im GPX: Start und Wetterzeile ohne die Stand-Angabe von heute (steht als Stand mit Tag). */
  RS.gpxBeschreibung = function (startUnix, wetter) {
    const teile = [];
    if (isNum(startUnix)) teile.push(`Start ${RS.startLang(startUnix)}`);
    const z = RS.zusammenfassung(wetter && wetter.punkte);
    if (z) {
      const b = [tempText(z), `Niederschlag höchstens ${regenText(z)} je Stunde`, windText(z) + (z.windMax != null && z.windMax !== z.windMittel ? ` (bis ${z.windMax} km/h)` : "")];
      if (z.uvMax != null) b.push(uvText(z));
      if (sonneText(wetter)) b.push(sonneText(wetter));
      if (RS.sonnenZeiten(wetter)) b.push(RS.sonnenZeiten(wetter));
      teile.push(`Wetter (Open-Meteo, Stand ${RS.standText(wetter.stand)}): ${b.join(", ")}`);
    }
    return teile.join("; ");
  };
  /** Beschreibung eines Wegpunkts: «km 4,5 · 14:06 · 4 °C · Wind 3 km/h NW». */
  RS.gpxWegpunkt = function (p) {
    if (!p) return "";
    const t = [`km ${kommaZahl(p.km, 1)}`];
    if (isNum(p.t)) t.push(RS.uhr(p.t));
    if (isNum(p.temp)) t.push(`${p.temp} °C`);
    if (isNum(p.regen)) t.push(`${kommaZahl(p.regen, 1).replace(",0", "")} mm`);
    if (isNum(p.wind)) t.push(`Wind ${p.wind} km/h${p.richtung ? " " + p.richtung : ""}`);
    return t.join(" · ");
  };
  /** Zu jedem Wegpunkt (Start, Zwischenziele, Ziel) den nächstgelegenen Wetterpunkt (nach km). `km` = Liste der km der Wegpunkte. */
  RS.wegpunktTexte = function (punkte, kmListe) {
    if (!Array.isArray(punkte) || !punkte.length || !Array.isArray(kmListe)) return [];
    return kmListe.map((km) => {
      let best = null;
      for (const p of punkte) if (!best || Math.abs(p.km - km) < Math.abs(best.km - km)) best = p;
      return best ? RS.gpxWegpunkt(Object.assign({}, best, { km: +km.toFixed(1) })) : "";
    });
  };
  return RS;
});
