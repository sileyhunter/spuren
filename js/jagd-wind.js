/* Ironman Notebook – V9.28.0 jagd-wind-1.0: Jagd-Windansicht.
 * Ringe mit Distanzen um den eigenen Standort (oder die Kartenmitte), Wetter-Blatt mit Stundenkarten (Wind in m/s, Pfeil, °C, Uhrzeit)
 * und eine Geruchsfahne in Windrichtung für die gewählte Stunde. Silas entscheidet selbst, welcher Posten Sinn macht; es gibt keine Bewertung je Posten.
 * Dieser Teil ist rein (läuft auch in Node, tests/test_v9280.cjs): Geometrie, Ringe nach Zoom, Open-Meteo-Anfrage und -Antwort, Texte.
 * Die Verdrahtung mit der Karte (MapLibre), das Blatt und die Zustimmung stehen in index.html.
 * Datenschutz: Standort und Kartenmitte gehen nur nach Zustimmung an Open-Meteo, auf zwei Dezimalstellen (ca. 1 km) gerundet, ohne Name und Konto. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.JW = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const JW = {};
  const RAD = Math.PI / 180, ERDE = 6371008.8;
  const isNum = (x) => typeof x === "number" && Number.isFinite(x);

  JW.VERSION = "jagd-wind-1.0";
  JW.RICHTUNGEN = ["N", "NNO", "NO", "ONO", "O", "OSO", "SO", "SSO", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
  JW.STUNDEN = 24;                 // so viele Stundenkarten
  JW.FLAUTE = 1;                   // m/s: darunter ist die Richtung unsicher
  JW.FAHNE_HALB = 25;              // Grad: halbe Öffnung der Geruchsfahne
  JW.RING_PX = 70;                 // gewünschter Abstand der Ringe auf dem Bildschirm
  JW.RINGE = 4;
  JW.ALTER_MAX = 30 * 60;          // s: Prognose gilt so lange, dann neu laden
  JW.WEG_MAX = 5000;               // m: so weit darf sich der Mittelpunkt bewegen, bevor neu geladen wird
  JW.NETT = [10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000, 20000, 50000];
  JW.HINWEIS = "Prognosewind für 10 m über Boden und ein grobes Raster. Im Wald, im Tal und nachts (Hangwinde) kann der Wind am Posten anders gehen; unter 1 m/s dreht er schnell.";
  JW.DIENST = { name: "Wetter am Standort (Open-Meteo)", wohin: "open-meteo.com", was: "dein Standort bzw. die Kartenmitte, auf etwa 1 km gerundet (ohne Name oder Konto)" };
  JW.SATZ = "Für den Wind geht dein Standort (bzw. die Kartenmitte), auf etwa 1 km gerundet, an Open-Meteo (open-meteo.com) – ohne Name oder Konto.";

  JW.norm = (g) => ((g % 360) + 360) % 360;
  JW.runden = (v, n) => { const f = Math.pow(10, n == null ? 2 : n); return Math.round(v * f) / f; };
  /** Himmelsrichtung (16 Striche) zu einem Winkel; leer, wenn unbekannt. */
  JW.name = (g) => (isNum(g) ? JW.RICHTUNGEN[Math.round(JW.norm(g) / 22.5) % 16] : "");
  /** Wohin der Wind weht, wenn er aus `von` kommt. */
  JW.nach = (von) => (isNum(von) ? JW.norm(von + 180) : null);

  /** Abstand in m (Kugel). */
  JW.abstand = (lon1, lat1, lon2, lat2) => {
    const a = Math.sin(((lat2 - lat1) * RAD) / 2) ** 2 + Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin(((lon2 - lon1) * RAD) / 2) ** 2;
    return 2 * ERDE * Math.asin(Math.min(1, Math.sqrt(a)));
  };
  /** Zielpunkt [lon, lat] im Abstand m in Richtung grad (0 = Nord, im Uhrzeigersinn). */
  JW.ziel = (lon, lat, grad, m) => {
    const d = m / ERDE, b = grad * RAD, p1 = lat * RAD, l1 = lon * RAD;
    const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(b));
    const l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
    return [+((((l2 / RAD) + 540) % 360) - 180).toFixed(6), +(p2 / RAD).toFixed(6)];
  };
  /** Kreis um den Punkt als geschlossene Punktliste. */
  JW.ring = (lon, lat, m, n) => {
    n = n || 72; const out = [];
    for (let i = 0; i < n; i++) out.push(JW.ziel(lon, lat, (360 * i) / n, m));
    out.push(out[0]);
    return out;
  };
  /** Geruchsfahne: Keil vom Punkt in Windrichtung (Wind kommt aus `von`, die Fahne zeigt in die Gegenrichtung); null ohne Richtung. */
  JW.fahne = (lon, lat, von, laenge, halb) => {
    const nach = JW.nach(von); if (nach === null || !(laenge > 0)) return null;
    halb = halb == null ? JW.FAHNE_HALB : halb;
    const pts = [[lon, lat]];
    for (let g = -halb; g <= halb + 1e-9; g += 5) pts.push(JW.ziel(lon, lat, nach + g, laenge));
    pts.push([lon, lat]);
    return pts;
  };

  /** Meter je Bildpunkt (MapLibre, 512-px-Kacheln). */
  JW.mProPixel = (zoom, lat) => (78271.517 * Math.cos(lat * RAD)) / Math.pow(2, zoom);
  /** Ringabstände zum Zoom: runde Werte, etwa RING_PX Bildpunkte auseinander. */
  JW.ringAbstaende = (zoom, lat) => {
    const ziel = JW.mProPixel(zoom, lat) * JW.RING_PX;
    let best = JW.NETT[0];
    for (const n of JW.NETT) if (Math.abs(Math.log(n / ziel)) < Math.abs(Math.log(best / ziel))) best = n;
    const radien = []; for (let i = 1; i <= JW.RINGE; i++) radien.push(best * i);
    return { schritt: best, radien };
  };
  JW.beschriftung = (m) => (m < 1000 ? m + " m" : (m % 1000 === 0 ? String(m / 1000) : String(JW.runden(m / 1000, 1))) + " km");

  /** Alles für die Karte: Ringe, Fahne, Beschriftungen. `stunde` darf fehlen (dann keine Fahne). */
  JW.karte = (lon, lat, zoom, stunde) => {
    const r = JW.ringAbstaende(zoom, lat);
    const ringe = r.radien.map((m) => ({ type: "Feature", properties: { m }, geometry: { type: "LineString", coordinates: JW.ring(lon, lat, m) } }));
    const beschriftungen = r.radien.map((m) => { const p = JW.ziel(lon, lat, 315, m); return { lon: p[0], lat: p[1], text: JW.beschriftung(m), m }; });
    const laenge = r.radien[Math.min(2, r.radien.length - 1)];
    const f = stunde && stunde.ok ? JW.fahne(lon, lat, stunde.von, laenge) : null;
    return {
      ringe: { type: "FeatureCollection", features: ringe },
      fahne: { type: "FeatureCollection", features: f ? [{ type: "Feature", properties: { schwach: !!stunde.schwach }, geometry: { type: "Polygon", coordinates: [f] } }] : [] },
      beschriftungen, schritt: r.schritt,
    };
  };

  /** Open-Meteo-Anfrage für einen Punkt, Koordinaten auf zwei Dezimalstellen gerundet; Wind in m/s, Zeit als Unix-Sekunden. */
  JW.url = (lon, lat) =>
    "https://api.open-meteo.com/v1/forecast?latitude=" + JW.runden(lat, 2) + "&longitude=" + JW.runden(lon, 2) +
    "&hourly=temperature_2m,precipitation_probability,wind_speed_10m,wind_direction_10m,wind_gusts_10m&wind_speed_unit=ms&timeformat=unixtime&timezone=GMT&forecast_days=2";

  /** Antwort lesen: Stunden ab der laufenden. Fehlende Werte bleiben unbekannt (null), nie 0 – sonst gälte «Windstille». */
  JW.lesen = (resp, jetzt, anzahl) => {
    const h = resp && resp.hourly;
    if (!h || !Array.isArray(h.time) || !h.time.length) throw new Error("Wetterantwort unlesbar.");
    const num = (a, i) => (Array.isArray(a) && isNum(a[i]) ? a[i] : null);
    let start = 0;
    for (let i = 0; i < h.time.length; i++) if (h.time[i] <= jetzt) start = i;
    const out = [];
    for (let i = start; i < h.time.length && out.length < (anzahl || JW.STUNDEN); i++) {
      const v = num(h.wind_speed_10m, i), von = num(h.wind_direction_10m, i);
      const ok = v !== null && (v === 0 || von !== null);
      out.push({
        t: h.time[i], temp: num(h.temperature_2m, i), regen: num(h.precipitation_probability, i), boe: num(h.wind_gusts_10m, i),
        v, von: v === 0 ? null : von, nach: v === 0 ? null : JW.nach(von), ok, schwach: ok && v < JW.FLAUTE,
      });
    }
    return out;
  };

  /** Uhrzeit der Stunde in der Zeit des Geräts, «22:00». */
  JW.uhr = (t) => { const d = new Date(t * 1000); return String(d.getHours()).padStart(2, "0") + ":00"; };
  JW.wind = (v) => (isNum(v) ? v.toFixed(1) + " m/s" : "–");
  JW.temp = (x) => (isNum(x) ? x.toFixed(1).replace("-", "−") + " °C" : "–");
  /** Satz zur gewählten Stunde. */
  JW.satz = (s) => {
    if (!s || !s.ok) return "Für diese Stunde fehlt der Wind.";
    if (s.v === 0) return "Windstille.";
    const von = JW.name(s.von), nach = JW.name(s.nach);
    return s.schwach ? `Kaum Wind (${JW.wind(s.v)}), aus ${von}: Richtung unsicher.` : `Wind aus ${von} (${Math.round(s.von)}°), ${JW.wind(s.v)}. Dein Geruch zieht nach ${nach}.`;
  };
  /** Muss die Prognose neu geladen werden? alt = { lon, lat, t } oder null. */
  JW.neuLaden = (alt, jetzt, lon, lat) => !alt || jetzt - alt.t > JW.ALTER_MAX || JW.abstand(alt.lon, alt.lat, lon, lat) > JW.WEG_MAX;

  return JW;
});
