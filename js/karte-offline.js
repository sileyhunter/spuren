/* Ironman Notebook – V9.99.93 karte-offline-1.0: «Gebiet laden» (Offline-Karte).
 * Dieser Teil ist rein (läuft auch in Node, tests/test_v99993.cjs): Kachelrechnung, Stufen, Grenzen, Schätzung der Grösse, Adressen der
 * Kacheln, Liste der geladenen Gebiete. Das Laden und Löschen (Cache-Speicher des Geräts) steht in js/karte-offline-ui.js, das Ausliefern
 * ohne Netz im Service Worker (sw.js, Speicher «notebook-kacheln»).
 * Nur Kacheln von swisstopo (wmts.geo.admin.ch): swisstopo gibt die Geodaten frei (Quellenangabe, «fair use»). Die Auslandskarten sind nicht
 * freigegeben: tile.openstreetmap.org verbietet das Vorladen ausdrücklich, bei den anderen Diensten ist es nicht geprüft oder an einen Schlüssel gebunden.
 * Gesendet wird beim Laden nur, was jede Kartenansicht auch sendet: die Adresse einer Kachel (Zoom, Spalte, Zeile). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.KOFF = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const KO = { VERSION: "karte-offline-1.0", CACHE: "notebook-kacheln", HOST: "wmts.geo.admin.ch", KEY: "sf.offline.gebiete" };

  /* Grenzen: ein Gebiet ist ein Ausschnitt, kein Land. Wer mehr will, lädt mehrere Gebiete. */
  KO.MAX_KACHELN = 8000;      // alle Karten zusammen, je Gebiet
  KO.MAX_MB = 250;            // geschätzte Grösse je Gebiet
  KO.MAX_GEBIETE = 12;
  KO.PARALLEL = 6;            // gleichzeitige Anfragen (ein Browser darf ohnehin nur etwa so viele je Dienst)

  /* Grundkarten der Schweiz. kb = durchschnittliche Grösse einer Kachel (Schätzwert für die Anzeige vorher; nachher steht die gemessene Zahl da). */
  KO.GRUND = {
    grau: { layer: "ch.swisstopo.pixelkarte-grau", ext: "jpeg", kb: 14, label: "Landeskarte s/w" },
    nacht: { layer: "ch.swisstopo.pixelkarte-grau", ext: "jpeg", kb: 14, label: "Nacht" },
    farbe: { layer: "ch.swisstopo.pixelkarte-farbe", ext: "jpeg", kb: 24, label: "Landeskarte" },
    winter: { layer: "ch.swisstopo.pixelkarte-farbe-winter", ext: "jpeg", kb: 24, label: "Winterkarte" },
    luft: { layer: "ch.swisstopo.swissimage", ext: "jpeg", kb: 32, label: "Luftbild" },
  };
  /* Zusatzebenen von swisstopo, die zur Karte gehören, wenn sie eingeschaltet sind (Schlüssel wie in index.html) */
  KO.EBENEN = {
    wander: { layer: "ch.swisstopo.swisstlm3d-wanderwege", ext: "png", kb: 6, label: "Wanderwege" },
    velo: { layer: "ch.astra.veloland", ext: "png", kb: 5, label: "Veloland" },
    mtb: { layer: "ch.astra.mountainbikeland", ext: "png", kb: 5, label: "MTB-Land" },
    skitouren: { layer: "ch.swisstopo-karto.skitouren", ext: "png", kb: 5, label: "Skitouren" },
    schneeschuh: { layer: "ch.swisstopo-karto.schneeschuhrouten", ext: "png", kb: 5, label: "Schneeschuhrouten" },
    hang30: { layer: "ch.swisstopo.hangneigung-ueber_30", ext: "png", kb: 6, label: "Hangneigung" },
    wrz: { layer: "ch.bafu.wrz-wildruhezonen_portal", ext: "png", kb: 4, label: "Wildruhezonen" },
    jbg: { layer: "ch.bafu.bundesinventare-jagdbanngebiete", ext: "png", kb: 4, label: "Jagdbanngebiete" },
    wanderland: { layer: "ch.astra.wanderland", ext: "png", kb: 5, label: "Wanderland" },
  };
  KO.quelle = (key) => KO.GRUND[key] || KO.EBENEN[key] || null;
  KO.ebenenIds = () => Object.keys(KO.EBENEN);

  /* Stufen: bis zu welcher Kachelstufe (Zoom z der Kachel) geladen wird. Die Karte zeigt Kacheln der Stufe «Kartenzoom + 1». */
  KO.Z_MIN = 8;
  KO.STUFEN = [
    { id: "uebersicht", label: "Übersicht", text: "Orte, Strassen, Gelände", z2: 12 },
    { id: "normal", label: "Normal", text: "Wege und Höhenlinien", z2: 14 },
    { id: "fein", label: "Fein", text: "einzelne Wege und Gebäude", z2: 16 },
  ];
  KO.STANDARD_STUFE = "normal";
  KO.stufe = (id) => KO.STUFEN.find((s) => s.id === id) || KO.STUFEN.find((s) => s.id === KO.STANDARD_STUFE);

  /* Ist die gewählte Grundkarte freigegeben? Nur die Schweizer Karten von swisstopo. */
  KO.erlaubt = function (baseId) {
    if (KO.GRUND[baseId]) return { ok: true, grund: "" };
    return { ok: false, grund: "Offline laden geht nur mit den Schweizer Karten von swisstopo. Bei den Auslandskarten ist das Vorladen nicht freigegeben (OpenStreetMap-Dienste verbieten es ausdrücklich)." };
  };
  /* Schweiz grob (Rechteck um das Land und den Rand, den swisstopo noch liefert) */
  KO.CH = [5.7, 45.6, 10.8, 48.0];
  KO.inSchweiz = (bbox) => !!bbox && bbox[0] <= KO.CH[2] && bbox[2] >= KO.CH[0] && bbox[1] <= KO.CH[3] && bbox[3] >= KO.CH[1];

  /* ---------- Kachelrechnung (Web-Mercator, Kachelgrösse 256, wie WMTS «3857») ---------- */
  const LAT_MAX = 85.0511287798;
  const kl = (v, a, b) => Math.min(b, Math.max(a, v));
  KO.kachelX = (lon, z) => Math.floor(((lon + 180) / 360) * 2 ** z);
  KO.kachelY = function (lat, z) {
    const r = (kl(lat, -LAT_MAX, LAT_MAX) * Math.PI) / 180;
    return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z);
  };
  /** Kachelbereich einer Ausdehnung [west, süd, ost, nord] auf Stufe z; ungültige Eingaben ergeben null. */
  KO.bereich = function (bbox, z) {
    if (!Array.isArray(bbox) || bbox.length !== 4 || !bbox.every(Number.isFinite) || !Number.isInteger(z) || z < 0 || z > 22) return null;
    let [w, s, e, n] = bbox;
    if (w > e || s > n) return null;
    w = kl(w, -180, 180); e = kl(e, -180, 180);
    const max = 2 ** z - 1;
    const x0 = kl(KO.kachelX(w, z), 0, max), x1 = kl(KO.kachelX(e, z), 0, max);
    const y0 = kl(KO.kachelY(n, z), 0, max), y1 = kl(KO.kachelY(s, z), 0, max);
    return { z, x0, x1, y0, y1, n: (x1 - x0 + 1) * (y1 - y0 + 1) };
  };
  /** Anzahl Kacheln je Stufe von z1 bis z2 und zusammen (ohne die Kacheln aufzuzählen) */
  KO.zaehle = function (bbox, z1, z2) {
    const proZoom = []; let n = 0;
    for (let z = z1; z <= z2; z++) { const b = KO.bereich(bbox, z); if (!b) return { proZoom: [], n: 0 }; proZoom.push({ z, n: b.n }); n += b.n; }
    return { proZoom, n };
  };
  /** Alle Kacheln [z, x, y], Stufe für Stufe, Zeile für Zeile. Über KO.MAX_HART gibt es nichts (Schutz vor einem Fehlgriff, der den Speicher füllt). */
  KO.MAX_HART = 60000;
  KO.liste = function (bbox, z1, z2) {
    const c = KO.zaehle(bbox, z1, z2);
    if (!c.n || c.n > KO.MAX_HART) return [];
    const out = [];
    for (let z = z1; z <= z2; z++) { const b = KO.bereich(bbox, z); for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) out.push([z, x, y]); }
    return out;
  };
  KO.url = (q, z, x, y) => `https://${KO.HOST}/1.0.0/${q.layer}/default/current/3857/${z}/${x}/${y}.${q.ext}`;

  /** Welche Karten gehören zum Laden? Die Grundkarte zuerst, dann die eingeschalteten Zusatzebenen (ohne Doppelte: «Nacht» und «Landeskarte s/w» sind dieselben Kacheln). */
  KO.quellenFuer = function (baseId, ebenenIds) {
    const out = [], layer = new Set();
    const add = (key) => { const q = KO.quelle(key); if (q && !layer.has(q.layer)) { layer.add(q.layer); out.push(Object.assign({ key }, q)); } };
    if (KO.GRUND[baseId]) add(baseId);
    for (const k of ebenenIds || []) if (KO.EBENEN[k]) add(k);
    return out;
  };

  /** Rechnet ein Vorhaben durch: wie viele Kacheln, wie gross, geht es? */
  KO.plan = function (bbox, stufeId, quellen) {
    const st = KO.stufe(stufeId), qs = Array.isArray(quellen) ? quellen : [];
    const c = KO.zaehle(bbox, KO.Z_MIN, st.z2);
    const kacheln = c.n * qs.length;
    const mb = (c.n * qs.reduce((a, q) => a + q.kb, 0)) / 1024;
    let grund = "";
    if (!qs.length) grund = "Keine Karte gewählt.";
    else if (!c.n) grund = "Ungültiger Ausschnitt.";
    else if (!KO.inSchweiz(bbox)) grund = "Dieser Ausschnitt liegt ausserhalb der Schweiz; die Schweizer Karten sind dort leer.";
    else if (kacheln > KO.MAX_KACHELN) grund = `Zu gross (${KO.zahl(kacheln)} Kacheln, höchstens ${KO.zahl(KO.MAX_KACHELN)}). Zoome näher heran oder wähle weniger Detail.`;
    else if (mb > KO.MAX_MB) grund = `Zu gross (rund ${KO.mbText(mb)}, höchstens ${KO.MAX_MB} MB). Zoome näher heran oder wähle weniger Detail.`;
    return { stufe: st, z1: KO.Z_MIN, z2: st.z2, proZoom: c.proZoom, kacheln, mb, ok: !grund, grund, breiteKm: KO.breiteKm(bbox), hoeheKm: KO.hoeheKm(bbox) };
  };

  /* ---------- Anzeige ---------- */
  KO.zahl = (n) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, "’");
  KO.mbText = function (mb) {
    const v = Number(mb) || 0;
    if (v < 0.1) return "unter 0.1 MB";
    return (v < 10 ? v.toFixed(1) : String(Math.round(v))) + " MB";
  };
  KO.bytesText = (b) => KO.mbText((Number(b) || 0) / 1048576);
  KO.breiteKm = (b) => (Array.isArray(b) ? Math.round((b[2] - b[0]) * 111.32 * Math.cos((((b[1] + b[3]) / 2) * Math.PI) / 180) * 10) / 10 : 0);
  KO.hoeheKm = (b) => (Array.isArray(b) ? Math.round((b[3] - b[1]) * 110.57 * 10) / 10 : 0);
  KO.kmText = (km) => (km < 10 ? km.toFixed(1) : String(Math.round(km))).replace(".", ".");

  /* ---------- Liste der geladenen Gebiete (steht im Gerät, nicht in der verschlüsselten Datei) ---------- */
  const ISO = /^\d{4}-\d{2}-\d{2}/;
  KO.gebietOk = (g) => !!g && typeof g === "object" && typeof g.id === "string" && g.id.length > 0 && Array.isArray(g.bbox) && g.bbox.length === 4 && g.bbox.every(Number.isFinite)
    && typeof g.stufe === "string" && Array.isArray(g.quellen) && g.quellen.length > 0 && g.quellen.every((k) => !!KO.quelle(k));
  KO.gebieteLesen = (raw) => (Array.isArray(raw) ? raw.filter(KO.gebietOk).slice(0, KO.MAX_GEBIETE) : []);
  KO.name = (text, am) => {
    const t = String(text || "").replace(/\s+/g, " ").trim().slice(0, 40);
    if (t) return t;
    const d = ISO.test(am || "") ? am.slice(8, 10) + "." + am.slice(5, 7) + "." : "";
    return d ? "Gebiet vom " + d : "Gebiet";
  };
  KO.gebietNeu = (o) => ({
    id: o.id || "g" + Date.now().toString(36), name: KO.name(o.name, o.am), bbox: o.bbox.map((v) => +Number(v).toFixed(5)), stufe: KO.stufe(o.stufe).id,
    quellen: o.quellen.slice(), kacheln: Math.max(0, Math.round(o.kacheln || 0)), bytes: Math.max(0, Math.round(o.bytes || 0)), am: o.am || new Date().toISOString(),
  });
  /** Alle Adressen eines Gebiets */
  KO.gebietUrls = function (g) {
    const st = KO.stufe(g.stufe), out = [];
    for (const k of g.quellen) { const q = KO.quelle(k); if (!q) continue; for (const [z, x, y] of KO.liste(g.bbox, KO.Z_MIN, st.z2)) out.push(KO.url(q, z, x, y)); }
    return out;
  };
  /** Beim Löschen eines Gebiets: nur die Adressen, die kein anderes Gebiet mehr braucht */
  KO.verwaist = function (alle, id) {
    const g = (alle || []).find((x) => x.id === id); if (!g) return [];
    const behalten = new Set();
    for (const o of alle) if (o.id !== id) for (const u of KO.gebietUrls(o)) behalten.add(u);
    return KO.gebietUrls(g).filter((u) => !behalten.has(u));
  };
  KO.summe = (gebiete) => (gebiete || []).reduce((a, g) => ({ kacheln: a.kacheln + (g.kacheln || 0), bytes: a.bytes + (g.bytes || 0) }), { kacheln: 0, bytes: 0 });
  /** Nach dem Laden: Gebietsliste ergänzen (gleiche id ersetzt); mehr als KO.MAX_GEBIETE gibt es nicht. */
  KO.gebietEintragen = function (alle, g) {
    const rest = (alle || []).filter((x) => x.id !== g.id);
    return rest.length >= KO.MAX_GEBIETE ? null : rest.concat([g]);
  };

  KO.VERSIONEN = { karteOffline: "karte-offline-1.0" };
  return KO;
});
