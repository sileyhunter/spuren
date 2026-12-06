/* Ironman Notebook – V9.65.0 paesse-1.0: Pässe auf der Route und Routenideen über Pässe.
 * Reine Rechnung (läuft auch in Node, tests/test_v9650.cjs): welche Pässe berührt die Route, ist dort zur geplanten Zeit üblicherweise
 * gesperrt, und welche Pässe liegen ungefähr zwischen Start und Ziel (Ideen für ein Zwischenziel). Kein Netz, kein DOM.
 *
 * WICHTIG – was das ist und was nicht: Die Sperrmonate sind die ÜBLICHEN Sperrzeiten laut TCS-Passübersicht
 * (https://www.tcs.ch/de/tools/verkehrsinfo/paesse-in-der-schweiz.php, abgelesen am 6.12.2026). Es ist KEIN aktueller Zustand: ob ein Pass
 * heute offen ist, steht nur beim TCS, beim Kanton oder bei der Passstrassen-Auskunft. Darum zeigt die Seite zu jedem Hinweis einen Link dorthin.
 * Eine Live-Abfrage (täglicher Abruf in eine Datei) ist bewusst NICHT gebaut: das TCS nennt auf der Seite weder eine Schnittstelle noch Regeln
 * für automatische Abfragen.
 * Koordinaten: Albula, Bernina, Flüela, Ofen, Oberalp, San Bernardino, Splügen, Nufenen, Susten und Klausen mit der swisstopo-Ortssuche
 * abgeglichen (6.12.2026); die übrigen aus der Karte, auf etwa 1 km genau. Darum gilt ein Pass als berührt, wenn die Route höchstens
 * RP.RADIUS_M (3 km) an der Koordinate vorbeiführt. Vorgeschlagen wird ein Pass als Zwischenziel nur über die Ortssuche (swisstopo) mit
 * dem Namen; die Koordinate hier dient nur als Ersatz, wenn die Suche nicht antwortet. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.RPASS = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const RP = { VERSION: "paesse-1.0", RADIUS_M: 3000, TCS: "https://www.tcs.ch/de/tools/verkehrsinfo/paesse-in-der-schweiz.php" };
  const isNum = (v) => typeof v === "number" && isFinite(v);
  const MONAT = ["", "Jan", "Feb", "März", "Apr", "Mai", "Juni", "Juli", "Aug", "Sep", "Okt", "Nov", "Dez"];

  /** sperre = [erster, letzter Monat] der üblichen Sperre (1–12, darf über den Jahreswechsel gehen), null = ganzjährig offen (laut TCS). */
  RP.PAESSE = [
    { k: "albula", name: "Albulapass", ele: 2312, lat: 46.5824, lon: 9.8377, sperre: [12, 5] },
    { k: "bernina", name: "Berninapass", ele: 2328, lat: 46.4130, lon: 10.0190, sperre: null },
    { k: "fluela", name: "Flüelapass", ele: 2383, lat: 46.7482, lon: 9.9507, sperre: [1, 5] },
    { k: "julier", name: "Julierpass", ele: 2284, lat: 46.4727, lon: 9.7317, sperre: null },
    { k: "maloja", name: "Malojapass", ele: 1815, lat: 46.4015, lon: 9.6975, sperre: null },
    { k: "ofen", name: "Ofenpass", ele: 2149, lat: 46.6397, lon: 10.2925, sperre: null },
    { k: "lenzerheide", name: "Lenzerheidepass", ele: 1547, lat: 46.7285, lon: 9.5560, sperre: null },
    { k: "oberalp", name: "Oberalppass", ele: 2044, lat: 46.6599, lon: 8.6716, sperre: [12, 4] },
    { k: "lukmanier", name: "Lukmanierpass", ele: 1914, lat: 46.5692, lon: 8.8003, sperre: null },
    { k: "sanbernardino", name: "San Bernardino", suche: "Passo del San Bernardino", ele: 2065, lat: 46.4971, lon: 9.1711, sperre: [11, 5] },
    { k: "spluegen", name: "Splügenpass", ele: 2113, lat: 46.5054, lon: 9.3304, sperre: [11, 3] },
    { k: "gotthard", name: "Gotthardpass", ele: 2108, lat: 46.5590, lon: 8.5640, sperre: [11, 5] },
    { k: "furka", name: "Furkapass", ele: 2429, lat: 46.5722, lon: 8.4146, sperre: [11, 6] },
    { k: "grimsel", name: "Grimselpass", ele: 2164, lat: 46.5717, lon: 8.3344, sperre: [11, 6] },
    { k: "nufenen", name: "Nufenenpass", ele: 2478, lat: 46.4776, lon: 8.3894, sperre: [11, 6] },
    { k: "susten", name: "Sustenpass", ele: 2234, lat: 46.7287, lon: 8.4491, sperre: [11, 6] },
    { k: "klausen", name: "Klausenpass", ele: 1948, lat: 46.8682, lon: 8.8555, sperre: [11, 5] },
    { k: "pragel", name: "Pragelpass", ele: 1558, lat: 46.9978, lon: 8.8933, sperre: [11, 6] },
    { k: "ibergeregg", name: "Ibergeregg", ele: 1406, lat: 47.0170, lon: 8.7330, sperre: null },
    { k: "simplon", name: "Simplonpass", ele: 2005, lat: 46.2517, lon: 8.0331, sperre: null },
    { k: "umbrail", name: "Umbrailpass", ele: 2501, lat: 46.5367, lon: 10.4290, sperre: [11, 4] },
    { k: "stbernhard", name: "Grosser St. Bernhard", suche: "Grand-Saint-Bernard", ele: 2469, lat: 45.8686, lon: 7.1711, sperre: [10, 6] },
  ];
  RP.nach = (k) => RP.PAESSE.find((p) => p.k === k) || null;

  RP.hav = function (lon1, lat1, lon2, lat2) {
    const R = 6371008.8, r = Math.PI / 180, dLat = (lat2 - lat1) * r, dLon = (lon2 - lon1) * r;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  };
  const imBereich = (m, [a, b]) => (a <= b ? m >= a && m <= b : m >= a || m <= b);
  const vorher = (m) => (m === 1 ? 12 : m - 1), nachher = (m) => (m === 12 ? 1 : m + 1);
  RP.sperreText = (p) => (p.sperre ? `${MONAT[p.sperre[0]]}–${MONAT[p.sperre[1]]}` : "ganzjährig");

  /** Pässe, an denen die Route höchstens radius Meter vorbeiführt, in Fahrtrichtung geordnet: [{ pass, d, abstand }]. route = { lon[], lat[], d[] }. */
  RP.entlang = function (route, opt) {
    if (!route || !route.lon || !route.lon.length) return [];
    const radius = (opt && opt.radius) || RP.RADIUS_M, dLat = radius / 111000 * 1.3, out = [];
    for (const p of RP.PAESSE) {
      const dLon = dLat / Math.max(0.2, Math.cos(p.lat * Math.PI / 180));
      let best = null;
      for (let i = 0; i < route.lon.length; i++) {
        if (Math.abs(route.lat[i] - p.lat) > dLat || Math.abs(route.lon[i] - p.lon) > dLon) continue;
        const a = RP.hav(route.lon[i], route.lat[i], p.lon, p.lat);
        if (a <= radius && (!best || a < best.abstand)) best = { pass: p, d: route.d ? route.d[i] : null, abstand: a };
      }
      if (best) out.push(best);
    }
    return out.sort((x, y) => (x.d || 0) - (y.d || 0));
  };

  /** Hinweis zu einem Pass für einen Monat (1–12): { stufe: "gesperrt" | "nahe" | "schnee" | null, text }. Im Sommer null – kein Hinweis. */
  RP.hinweis = function (p, monat) {
    if (!p || !(monat >= 1 && monat <= 12)) return { stufe: null, text: "" };
    const kopf = `${p.name} (${p.ele} m)`;
    if (p.sperre && imBereich(monat, p.sperre)) return { stufe: "gesperrt", text: `${kopf}: üblicherweise gesperrt (${RP.sperreText(p)})` };
    if (p.sperre && (monat === vorher(p.sperre[0]) || monat === nachher(p.sperre[1]))) return { stufe: "nahe", text: `${kopf}: Sperre üblich ${RP.sperreText(p)} – Schnee und kurzfristige Sperren möglich` };
    if (!p.sperre && p.ele >= 2000 && [11, 12, 1, 2, 3, 4].includes(monat)) return { stufe: "schnee", text: `${kopf}: ganzjährig offen, Schnee und Eis möglich` };
    return { stufe: null, text: "" };
  };
  RP.hinweise = function (route, monat, opt) {
    return RP.entlang(route, opt).map((x) => Object.assign({ pass: x.pass, d: x.d }, RP.hinweis(x.pass, monat))).filter((h) => h.stufe);
  };

  /** Ideen für ein Zwischenziel: Pässe ungefähr zwischen Start a und Ziel b = [lon, lat]. Ein Pass zählt, wenn der Weg über ihn höchstens
   *  maxUmweg (1,35) mal so lang wie die Luftlinie ist, er mindestens minAbstand (8 km) von Start und Ziel entfernt liegt und die Luftlinie
   *  mindestens minLuft (25 km) lang ist. «bekannt» = Pässe, die schon auf der Route liegen (fallen weg). Nach kleinstem Umweg geordnet. */
  RP.ideen = function (a, b, opt) {
    opt = Object.assign({ maxUmweg: 1.35, minAbstand: 8000, minLuft: 25000, max: 3, bekannt: [] }, opt || {});
    if (!a || !b) return [];
    const luft = RP.hav(a[0], a[1], b[0], b[1]);
    if (!(luft >= opt.minLuft)) return [];
    const out = [];
    for (const p of RP.PAESSE) {
      if (opt.bekannt.includes(p.k)) continue;
      const da = RP.hav(a[0], a[1], p.lon, p.lat), db = RP.hav(p.lon, p.lat, b[0], b[1]);
      if (da < opt.minAbstand || db < opt.minAbstand) continue;
      const faktor = (da + db) / luft;
      if (faktor <= opt.maxUmweg) out.push({ pass: p, faktor, plus_m: da + db - luft });
    }
    return out.sort((x, y) => x.faktor - y.faktor).slice(0, opt.max);
  };
  /** Wie gut eignet sich ein Punkt k als Zwischenpunkt zwischen a und b? Kleiner ist besser (teilen-2.0). Setzt sich zusammen aus
   *  Umweg (4 × Mehrweg der Luftlinie über k: wer nicht auf dem Weg liegt, macht eine schlechte Route), Ungleichgewicht (0,3 × wie weit k
   *  von der Mitte liegt: der Server schafft beide Hälften nur, wenn keine zu lang bleibt; eine zu lange Hälfte wird noch einmal geteilt), Art (Pass −0,12: echter Übergang; Punkt auf eigener Spur bis −0,08 je nach Zahl der Spuren: liegt auf einem
   *  Weg, den der Server kennt; Mitte der Luftlinie +0,4: nicht geprüft, kann im See oder Fels liegen). Die Gewichte sind Annahmen,
   *  nicht am echten Server abgestimmt. */
  RP.teilPunktzahl = function (a, b, k) {
    const L = RP.hav(a[0], a[1], b[0], b[1]), da = RP.hav(a[0], a[1], k.lon, k.lat), db = RP.hav(k.lon, k.lat, b[0], b[1]);
    if (!(L > 0) || !(da + db > 0)) return Infinity;
    let p = 4 * Math.max(0, (da + db) / L - 1) + 0.3 * Math.abs(da / (da + db) - 0.5) * 2;
    if (k.art === "mitte") p += 0.4;
    else if (k.art === "pass") p -= 0.12;
    else if (k.art === "netz") p -= 0.08 * Math.min(k.n || 1, 4) / 4;
    return p;
  };
  /** Kandidaten für einen Zwischenpunkt, wenn ein Abschnitt zu lang für den Server ist, nach Eignung geordnet (RP.teilPunktzahl):
   *  Pässe ungefähr zwischen a und b, die im Monat (1–12) nicht üblicherweise gesperrt sind; Stellen auf eigenen Spuren (opt.netz aus
   *  RSP.netzPunkte); Punkte auf der Luftlinie bei 50 %, 42 % und 58 %. Kandidaten, die weniger als 5 km auseinanderliegen, zählen einmal
   *  (der bessere). Der Pass-Eintrag trägt die Koordinate der Tabelle; die Seite ersetzt sie vor dem Routen durch die genaue der swisstopo-Ortssuche. */
  RP.teilKandidaten = function (a, b, monat, opt) {
    opt = Object.assign({ maxUmweg: 1.5, minAbstand: 10000, minLuft: 12000, max: 6, anteile: [0.5, 0.42, 0.58], mitPaessen: true, netz: [], sperrAbstand: 5000 }, opt || {});
    const roh = [];
    if (opt.mitPaessen) {
      for (const i of RP.ideen(a, b, { maxUmweg: opt.maxUmweg, minAbstand: opt.minAbstand, minLuft: opt.minLuft, max: 8 })) {
        if (RP.hinweis(i.pass, monat).stufe === "gesperrt") continue;
        roh.push({ lon: i.pass.lon, lat: i.pass.lat, name: i.pass.name, art: "pass", pass: i.pass.k });
      }
    }
    for (const n of opt.netz || []) if (n && isNum(n.lon) && isNum(n.lat)) roh.push({ lon: n.lon, lat: n.lat, name: null, art: "netz", n: n.n || 1, spur: n.spur || null });
    for (const f of opt.anteile) roh.push({ lon: a[0] + (b[0] - a[0]) * f, lat: a[1] + (b[1] - a[1]) * f, name: null, art: "mitte" });
    for (const k of roh) k.punkte = RP.teilPunktzahl(a, b, k);
    roh.sort((x, y) => x.punkte - y.punkte);
    const out = [];
    for (const k of roh) {
      if (!isFinite(k.punkte)) continue;
      if (out.every((o) => RP.hav(o.lon, o.lat, k.lon, k.lat) >= opt.sperrAbstand)) out.push(k);
      if (out.length >= opt.max) break;
    }
    return out;
  };
  /** Gilt für diese Fehlermeldung der Tipp «Zwischenziel setzen»? (Server hat abgebrochen oder war zu langsam.) */
  RP.zuLang = (text) => /zu lang|überlastet|Zeitüberschreitung|abgebrochen|timeout/i.test(String(text || ""));

  return RP;
});
