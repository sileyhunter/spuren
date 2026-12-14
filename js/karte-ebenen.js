/* Ironman Notebook – V9.13.0 karte-einfach-1.0 (Outdoor O1): Karte einfach.
 * Drei runde Knöpfe (Ebenen · Planen · Meine Daten), Ebenen-Blatt mit vier Vorlagen, Grundkarten Schweiz und Ausland ohne Schlüssel,
 * Deckkraft-Regler je Ebene, Liste «Aktive Ebenen», Quellen und Lizenzen, Reiter im Blatt «Meine Daten».
 * Dieser Teil ist rein (läuft auch in Node, tests/test_v9130.cjs): Dienste, Vorlagen, Deckkraft, aktive Ebenen, Reiter. Die Verdrahtung mit der
 * Karte (MapLibre) steht in index.html. Alles ohne Schlüssel und ohne Konto; Koordinaten gehen nur in Kachel-Anfragen an den jeweiligen Dienst
 * (Kartenausschnitt), nie Spuren oder Routen.
 * V9.26.4 jagd-ausland-1.0: Jagdposten und Vorlagen gelten auch im Ausland (Region, Auslandskarte, Springen nur in der Schweiz; tests/test_v9264.cjs). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.KE = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const KE = { VERSION: "karte-einfach-1.0" };
  const OSM = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>-Mitwirkende';

  /* Grundkarten. Die fünf Schweizer stehen schon im Kartenstil (swisstopo), die vier ausländischen kommen mit `tiles` dazu. */
  KE.GRUND = [
    { id: "nacht", label: "Nacht", region: "ch", quelle: "swisstopo" },
    { id: "farbe", label: "Landeskarte", region: "ch", quelle: "swisstopo" },
    { id: "winter", label: "Winterkarte", region: "ch", quelle: "swisstopo" },
    { id: "grau", label: "Landeskarte s/w", region: "ch", quelle: "swisstopo" },
    { id: "luft", label: "Luftbild", region: "ch", quelle: "swisstopo" },
    { id: "ot", label: "OpenTopoMap", region: "ausland", quelle: "opentopomap", max: 17,
      tiles: ["https://a.tile.opentopomap.org/{z}/{x}/{y}.png", "https://b.tile.opentopomap.org/{z}/{x}/{y}.png", "https://c.tile.opentopomap.org/{z}/{x}/{y}.png"],
      attr: `Kartendaten: ${OSM}, SRTM | Darstellung: © <a href="https://opentopomap.org" target="_blank" rel="noopener">OpenTopoMap</a> (CC-BY-SA)` },
    { id: "ignplan", label: "IGN Plan", region: "ausland", quelle: "ign", max: 18, land: "Frankreich", bbox: [[-5.6, 42.3, 8.3, 51.2], [8.4, 41.3, 9.7, 43.1]],
      tiles: ["https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal&FORMAT=image/png&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}"],
      attr: '© <a href="https://geoservices.ign.fr" target="_blank" rel="noopener">IGN</a> (Géoplateforme)' },
    { id: "igntopo", label: "IGN Topo", region: "ausland", quelle: "ign", max: 16, land: "Frankreich", bbox: [[-5.6, 42.3, 8.3, 51.2], [8.4, 41.3, 9.7, 43.1]],
      tiles: ["https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.MAPS&STYLE=normal&FORMAT=image/jpeg&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}"],
      attr: '© <a href="https://geoservices.ign.fr" target="_blank" rel="noopener">IGN</a> (Géoplateforme)' },
    { id: "bmat", label: "basemap.at", region: "ausland", quelle: "basemapat", max: 19, land: "Österreich", bbox: [[9.6, 46.85, 10.3, 47.6], [10.1, 46.3, 17.3, 49.1]],
      tiles: ["https://mapsneu.wien.gv.at/basemap/geolandbasemap/normal/google3857/{z}/{y}/{x}.png"],
      attr: 'Grundkarte: <a href="https://basemap.at" target="_blank" rel="noopener">basemap.at</a> (CC BY 4.0)' },
  ];
  /** V9.44.3: Deckt die Grundkarte `id` den Ort (lon, lat) ab? Gibt einen Satz zurück, wenn nicht (Karten eines einzelnen Landes sind ausserhalb leer), sonst null. */
  KE.abdeckung = function (id, lon, lat) {
    const g = KE.grund(id);
    if (!g || !g.bbox || !Number.isFinite(lon) || !Number.isFinite(lat)) return null;
    const drin = g.bbox.some(([w, s, e, n]) => lon >= w && lon <= e && lat >= s && lat <= n);
    return drin ? null : `«${g.label}» deckt nur ${g.land} ab – an diesem Ort ist sie leer. Für die Schweiz: Landeskarte, Luftbild oder OpenTopoMap.`;
  };
  /* Zusätzliche Ebenen (Waymarked Trails, aus OpenStreetMap), liegen über der Grundkarte */
  const WMT_ATTR = `© <a href="https://waymarkedtrails.org" target="_blank" rel="noopener">waymarkedtrails.org</a>, ${OSM} (CC BY-SA)`;
  KE.EBENEN_NEU = [
    { id: "wmt_wander", label: "Wanderwege (OSM)", quelle: "wmt", art: "hiking" },
    { id: "wmt_rad", label: "Radrouten (OSM)", quelle: "wmt", art: "cycling" },
    { id: "wmt_mtb", label: "MTB-Routen (OSM)", quelle: "wmt", art: "mtb" },
  ].map((e) => Object.assign(e, { max: 18, tiles: [`https://tile.waymarkedtrails.org/${e.art}/{z}/{x}/{y}.png`], attr: WMT_ATTR }));

  /* V9.20.0 mapy-1.0 (Outdoor O4): Mapy.com (Seznam.cz) als Grundkarte Ausland. Braucht einen eigenen API-Schlüssel (Silas, Basic-Tarif).
   * Der Schlüssel steht NIE im Code, nur verschlüsselt in der Konfiguration (config.mapy_key in data.enc.json) und wird erst nach dem Entschlüsseln
   * gelesen. Ohne Schlüssel werden keine Mapy-Quellen und -Schichten angelegt und keine Anfrage an Mapy gesendet. Adressen und Kartenarten aus der
   * Mapy-Dokumentation (api.mapy.com/v1/maptiles/<Kartenart>/256/z/x/y?apikey=…); am iPhone nicht geprüft. Logo und Quellenhinweis gehören bei
   * Mapy-Karten in die Karte (Bedingung von Mapy), siehe `KE.MAPY_LOGO` und `attr`. */
  KE.MAPY_VERSION = "mapy-1.0";
  KE.MAPY = [
    { id: "mapy_out", label: "Mapy Outdoor", mapset: "outdoor", region: "ausland", quelle: "mapy", max: 19 },
    { id: "mapy_win", label: "Mapy Winter", mapset: "winter", region: "ausland", quelle: "mapy", max: 19 },
  ];
  KE.MAPY_ATTR = '© <a href="https://api.mapy.cz/copyright" target="_blank" rel="noopener">Seznam.cz a.s. a další</a>';
  KE.MAPY_LOGO = { href: "https://mapy.com", img: "https://api.mapy.com/img/api/logo.svg", alt: "Mapy.com" };
  KE.mapyIds = () => KE.MAPY.map((m) => m.id);
  KE.istMapy = (id) => KE.MAPY.some((m) => m.id === id);
  /** Schlüssel aus der entschlüsselten Konfiguration: nur Buchstaben, Ziffern, «-» und «_» (Länge 20–100); sonst null (dann keine Mapy-Karte). */
  KE.mapySchluessel = function (cfg) {
    const k = cfg && typeof cfg === "object" ? cfg.mapy_key : null;
    return typeof k === "string" && /^[A-Za-z0-9_-]{20,100}$/.test(k.trim()) ? k.trim() : null;
  };
  KE.mapyTiles = (mapset, key) => [`https://api.mapy.com/v1/maptiles/${mapset}/256/{z}/{x}/{y}?apikey=${encodeURIComponent(key)}`];
  /** Quellen und Schichten für den Kartenstil; ohne gültigen Schlüssel leer. */
  KE.mapyQuellen = function (key) {
    const q = {};
    if (!key) return q;
    for (const m of KE.MAPY) q[m.id] = { type: "raster", tiles: KE.mapyTiles(m.mapset, key), tileSize: 256, maxzoom: m.max, attribution: KE.MAPY_ATTR };
    return q;
  };
  KE.mapyLayer = (key) => (key ? KE.MAPY.map((m) => ({ id: m.id, type: "raster", source: m.id, layout: { visibility: "none" } })) : []);
  /** Logo und Quellenhinweis werden gezeigt, solange eine Mapy-Karte die Grundkarte ist. */
  KE.mapyLogoSichtbar = (grundId) => KE.istMapy(grundId);

  /* V9.46.0 thunderforest-1.0: Thunderforest Outdoors als zweite Topokarte für das Ausland (Silas 4.12.2026: für Italien «die mit der besseren Karte»).
   * Gleiches Muster wie Mapy: eigener Schlüssel (kostenloser Plan «Hobby Project», Silas), nie im Code, nur verschlüsselt in der Konfiguration
   * (config.thunderforest_key in data.enc.json), erst nach dem Entschlüsseln gelesen. Ohne Schlüssel keine Quelle, keine Schicht, keine Anfrage an Thunderforest.
   * Adresse aus der Dokumentation von Thunderforest (api.thunderforest.com/<Stil>/z/x/y.png?apikey=…, Zoom 0–22); von hier nicht live geprüft.
   * Bedingung: Quellenangabe «Maps © Thunderforest, Data © OpenStreetMap contributors» bleibt in der Karte (steht in `attribution` der Quelle). Kein Logo nötig. */
  KE.TF_VERSION = "thunderforest-1.0";
  KE.TF = [
    { id: "tf_out", label: "Thunderforest Outdoors", stil: "outdoors", region: "ausland", quelle: "thunderforest", max: 22 },
  ];
  KE.TF_ATTR = 'Maps © <a href="https://www.thunderforest.com" target="_blank" rel="noopener">Thunderforest</a>, Data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>';
  KE.tfIds = () => KE.TF.map((m) => m.id);
  KE.istTf = (id) => KE.TF.some((m) => m.id === id);
  /** Schlüssel aus der entschlüsselten Konfiguration: nur Buchstaben, Ziffern, «-» und «_» (Länge 20–100); sonst null (dann keine Thunderforest-Karte). */
  KE.tfSchluessel = function (cfg) {
    const k = cfg && typeof cfg === "object" ? cfg.thunderforest_key : null;
    return typeof k === "string" && /^[A-Za-z0-9_-]{20,100}$/.test(k.trim()) ? k.trim() : null;
  };
  KE.tfTiles = (stil, key) => [`https://api.thunderforest.com/${stil}/{z}/{x}/{y}.png?apikey=${encodeURIComponent(key)}`];
  /** Quellen und Schichten für den Kartenstil; ohne gültigen Schlüssel leer. */
  KE.tfQuellen = function (key) {
    const q = {};
    if (!key) return q;
    for (const m of KE.TF) q[m.id] = { type: "raster", tiles: KE.tfTiles(m.stil, key), tileSize: 256, maxzoom: m.max, attribution: KE.TF_ATTR };
    return q;
  };
  KE.tfLayer = (key) => (key ? KE.TF.map((m) => ({ id: m.id, type: "raster", source: m.id, layout: { visibility: "none" } })) : []);

  /* V9.99.91 topo-welt-1.0: drei weitere Auslandskarten ohne Schlüssel und ohne Konto (Silas 14.12.2026: «Karten ausserhalb von Europa, wenn möglich Topo»).
   * CyclOSM: weltweit, Radkarte aus OpenStreetMap mit Höhenlinien und Radrouten. USGS Topo: USA (amtliche Karte des U.S. Geological Survey).
   * GSI Japan: Japan (Standardkarte der Geospatial Information Authority). Kachel-Adressen aus den Beschreibungen der Dienste; von hier nicht live geprüft.
   * Wie bei OpenTopoMap: Koordinaten gehen nur als Kachelnummern an den Dienst. Vorladen (Offline) gibt es für diese Karten nicht. */
  KE.WELT_VERSION = "topo-welt-1.0";
  KE.WELT = [
    { id: "cyclosm", label: "CyclOSM", region: "ausland", quelle: "cyclosm", max: 20,
      tiles: ["https://a.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png", "https://b.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png", "https://c.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png"],
      attr: `<a href="https://www.cyclosm.org" target="_blank" rel="noopener">CyclOSM</a> | Kartendaten: ${OSM}` },
    { id: "usgs", label: "USGS Topo", region: "ausland", quelle: "usgs", max: 16, land: "die USA", bbox: [[-125, 24, -66.5, 49.5], [-180, 54.5, -141, 71.5], [-141, 54.5, -129.5, 60.4], [172, 51, 180, 53], [-161, 18.5, -154, 22.5]],
      tiles: ["https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}"],
      attr: 'Tiles courtesy of the <a href="https://www.usgs.gov" target="_blank" rel="noopener">U.S. Geological Survey</a>' },
    { id: "gsijp", label: "GSI Japan", region: "ausland", quelle: "gsi", max: 18, land: "Japan", bbox: [[128.5, 30, 142.3, 41.6], [139.3, 41.3, 145.9, 45.6], [122.9, 24, 131.4, 28.6], [139.5, 24, 142.5, 28]],
      tiles: ["https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png"],
      attr: '<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイル</a> (国土地理院)' },
  ];
  KE.weltIds = () => KE.WELT.map((m) => m.id);
  KE.istWelt = (id) => KE.WELT.some((m) => m.id === id);
  KE.weltQuellen = function () {
    const q = {};
    for (const m of KE.WELT) q[m.id] = { type: "raster", tiles: m.tiles.slice(), tileSize: 256, maxzoom: m.max, attribution: m.attr };
    return q;
  };
  KE.weltLayer = () => KE.WELT.map((m) => ({ id: m.id, type: "raster", source: m.id, layout: { visibility: "none" } }));

  KE.grundIds = () => KE.GRUND.map((g) => g.id);
  KE.grund = (id) => KE.GRUND.find((g) => g.id === id) || KE.WELT.find((g) => g.id === id) || KE.MAPY.find((g) => g.id === id) || KE.TF.find((g) => g.id === id) || null;
  /** Alle Grundkarten-Kennungen inklusive Mapy und Thunderforest (die Schichten gibt es nur mit Schlüssel; `getLayer` prüft das). */
  KE.grundIdsAlle = () => KE.grundIds().concat(KE.weltIds(), KE.mapyIds(), KE.tfIds());
  KE.regionVon = (id) => { const g = KE.grund(id); return g ? g.region : "ch"; };
  KE.grundNeu = () => KE.GRUND.filter((g) => g.tiles);

  /* Quellen und Layer für den Kartenstil (nur die neuen; die Schweizer stehen schon im Stil) */
  KE.rasterQuellen = function () {
    const q = {};
    for (const e of KE.grundNeu().concat(KE.EBENEN_NEU)) q[e.id] = { type: "raster", tiles: e.tiles.slice(), tileSize: 256, maxzoom: e.max, attribution: e.attr };
    return q;
  };
  KE.grundLayer = () => KE.grundNeu().map((g) => ({ id: g.id, type: "raster", source: g.id, layout: { visibility: "none" } }));
  KE.ebenenLayer = () => KE.EBENEN_NEU.map((e) => ({ id: e.id, type: "raster", source: e.id, layout: { visibility: "none" }, paint: { "raster-opacity": 0.85 } }));

  /* Namen aller schaltbaren Ebenen (für «Aktive Ebenen») */
  KE.NAMEN = {
    wander: "Wanderwege", velo: "Veloland", mtb: "MTB-Land", wanderland: "Wanderland",
    skitouren: "Skitouren", schneeschuh: "Schneeschuhrouten", hang30: "Hangneigung über 30°",
    wrz: "Wildruhezonen", jbg: "Eidg. Jagdbanngebiete", wsg_gr: "Wildschutzgebiete GR",
    wmt_wander: "Wanderwege (OSM)", wmt_rad: "Radrouten (OSM)", wmt_mtb: "MTB-Routen (OSM)",
  };
  /* Standard-Deckkraft in % (so, wie die Ebenen vor V9.13.0 gezeichnet wurden) */
  KE.OP_STANDARD = { heat: 100, wander: 90, velo: 90, mtb: 90, skitouren: 85, schneeschuh: 85, hang30: 85, wrz: 85, jbg: 85, wanderland: 85, wsg_gr: 75, wmt_wander: 85, wmt_rad: 85, wmt_mtb: 85 };
  KE.opStandard = (key) => (KE.grund(key) ? 100 : KE.OP_STANDARD[key] != null ? KE.OP_STANDARD[key] : 85);
  KE.klemme = (v) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : null; };
  /** Gespeicherte Deckkraft lesen: nur Schlüssel mit Zahl 0–100 bleiben, alles andere fällt weg. */
  KE.opLesen = function (raw) {
    let o = raw;
    if (typeof raw === "string") { try { o = JSON.parse(raw); } catch (e) { o = null; } }
    const out = {};
    if (!o || typeof o !== "object" || Array.isArray(o)) return out;
    for (const [k, v] of Object.entries(o)) { const n = KE.klemme(v); if (n != null && /^[a-z0-9_]{1,24}$/.test(k)) out[k] = n; }
    return out;
  };
  /* V9.36.0 (B8): die Grundkarte «Nacht» hat keinen Deckkraft-Regler (er hellte nur den schwarzen Grund auf); Regler gibt es für Überlagerungen. */
  KE.OHNE_REGLER = ["nacht"];
  /* V9.44.3 grundkarten-leer-1.0: eine Grundkarte mit Deckkraft unter 30 % ist unsichtbar (Silas: «wie viele Kartentypen einfach leer sind»; eine früher gespeicherte 0 % machte die Landeskarte leer).
     Darum: Regler der Grundkarten ab 30 %, ein gespeicherter Wert darunter gilt als Standard (100 %). */
  KE.OP_MIN_GRUND = 30;
  KE.opWert = (op, key) => {
    if (KE.OHNE_REGLER.includes(key)) return 100;
    const v = op && op[key] != null ? op[key] : KE.opStandard(key);
    return KE.grund(key) && v < KE.OP_MIN_GRUND ? 100 : v;
  };
  /** Neuer Stand; entspricht der Wert dem Standard, fällt der Eintrag weg (nur Abweichungen werden gespeichert). */
  KE.opSetzen = function (op, key, wert) {
    const neu = Object.assign({}, KE.opLesen(op)), n = KE.klemme(wert);
    if (n == null) return neu;
    if (KE.grund(key) && n < KE.OP_MIN_GRUND) { delete neu[key]; return neu; }      // Grundkarten nie unsichtbar
    if (n === KE.opStandard(key)) delete neu[key]; else neu[key] = n;
    return neu;
  };

  /* Vorlagen: ein Tipp setzt die ganze Kombination (Silas, 23.11.2026) */
  KE.VORLAGEN = [
    { id: "skitour", label: "Skitour", grund: "winter", ebenen: ["skitouren", "hang30", "wrz", "wsg_gr"], jagd: false, spuren: true,
      info: "Winterkarte, Skitouren, Hangneigung über 30°, Wildruhezonen, Wildschutzgebiete GR, meine Spuren" },
    { id: "wandern", label: "Wandern", grund: "farbe", ebenen: ["wander"], jagd: false, spuren: true, info: "Landeskarte, Wanderwege, meine Spuren" },
    { id: "rad", label: "Rad", grund: "farbe", ebenen: ["velo", "mtb"], jagd: false, spuren: false, info: "Landeskarte, Veloland, MTB-Land" },
    { id: "jagd", label: "Jagd", grund: "farbe", ebenen: ["wrz", "jbg"], jagd: true, spuren: false, info: "Landeskarte, Jagdposten, Wildruhezonen, Jagdbanngebiete" },
  ];
  KE.vorlage = (id) => KE.VORLAGEN.find((v) => v.id === id) || null;

  /* V9.26.4 jagd-ausland-1.0 (Silas 28.11.2026, im Ausland): Jagdposten und Vorlagen gelten überall, nicht nur in der Schweiz.
   * Die Ebenen von swisstopo, BAFU und Kanton Graubünden gibt es nur in der Schweiz; im Ausland nimmt eine Vorlage stattdessen eine
   * Auslandskarte (Mapy, sonst OpenTopoMap) und, wo es sie gibt, die OpenStreetMap-Routen (Waymarked Trails). */
  KE.JAGD_AUSLAND = "jagd-ausland-1.0";
  KE.NUR_CH = ["wander", "velo", "mtb", "wanderland", "skitouren", "schneeschuh", "hang30", "wrz", "jbg", "wsg_gr"];
  KE.istNurCH = (k) => KE.NUR_CH.includes(k);
  /** Grober Rahmen der Schweiz (mit Rand): nur für die Frage «schaut die Karte gerade in die Schweiz?», keine Grenze. */
  KE.CH_RAHMEN = { west: 5.8, east: 10.7, south: 45.7, north: 47.9 };
  KE.inSchweiz = (lon, lat) => Number.isFinite(lon) && Number.isFinite(lat) && lon >= KE.CH_RAHMEN.west && lon <= KE.CH_RAHMEN.east && lat >= KE.CH_RAHMEN.south && lat <= KE.CH_RAHMEN.north;
  /** Region des Standes: ausdrücklich `region`, sonst die der Grundkarte. */
  KE.regionVonStand = (ist) => (ist && (ist.region === "ch" || ist.region === "ausland") ? ist.region : KE.regionVon(ist && ist.grund));
  const AUSLAND = {
    skitour: { grund: ["mapy_win", "ot"], ebenen: [], info: "Winterkarte Ausland, meine Spuren" },
    wandern: { grund: ["mapy_out", "tf_out", "ot"], ebenen: ["wmt_wander"], info: "Auslandskarte, Wanderwege (OSM), meine Spuren" },
    rad: { grund: ["mapy_out", "tf_out", "ot"], ebenen: ["wmt_rad", "wmt_mtb"], info: "Auslandskarte, Radrouten, MTB-Routen (OSM)" },
    jagd: { grund: ["mapy_out", "tf_out", "ot"], ebenen: [], info: "Auslandskarte, Jagdposten (Wildruhezonen und Jagdbanngebiete gibt es nur in der Schweiz)" },
  };
  /** Grundkarte einer Vorlage im Ausland: bleibt auf der gewählten Auslandskarte (ausser «Skitour»), sonst Mapy (nur mit Schlüssel `ist.mapy`), dann Thunderforest (nur mit Schlüssel `ist.tf`), sonst OpenTopoMap. */
  KE.grundFuerAusland = function (id, ist) {
    const a = AUSLAND[id]; if (!a) return "ot";
    const frei = (g) => (!KE.istMapy(g) || !!(ist && ist.mapy)) && (!KE.istTf(g) || !!(ist && ist.tf));
    const jetzt = ist && ist.grund;
    if (id !== "skitour" && jetzt && KE.regionVon(jetzt) === "ausland" && frei(jetzt)) return jetzt;
    return a.grund.find(frei) || "ot";
  };
  /** Grundkarte, Ebenen und Text der Vorlage `v` für den Stand `ist` (Schweiz oder Ausland). */
  KE.vorlageSoll = function (v, ist) {
    if (KE.regionVonStand(ist) !== "ausland" || !AUSLAND[v.id]) return { grund: v.grund, ebenen: v.ebenen.slice(), info: v.info, region: "ch" };
    const a = AUSLAND[v.id];
    return { grund: KE.grundFuerAusland(v.id, ist), ebenen: a.ebenen.slice(), info: a.info, region: "ausland" };
  };
  /** Was ändert sich, wenn die Vorlage `id` auf den Stand `ist` ({ grund, ebenen:[…], jagd, spuren, region?, mapy? }) angewendet wird? */
  KE.vorlagePlan = function (id, ist) {
    const v = KE.vorlage(id); if (!v) return null;
    const s = KE.vorlageSoll(v, ist);
    const jetzt = new Set((ist && ist.ebenen) || []), soll = new Set(s.ebenen);
    return {
      grund: s.grund,
      an: s.ebenen.filter((k) => !jetzt.has(k)),
      aus: [...jetzt].filter((k) => !soll.has(k)),
      jagd: !!v.jagd, spuren: v.spuren ? "heat" : "off", vorlage: v.id, region: s.region, info: s.info,
    };
  };
  /** Stimmt der aktuelle Stand genau mit einer Vorlage überein (dann leuchtet ihre Kachel)? */
  KE.vorlageErkannt = function (ist) {
    if (!ist) return null;
    const jetzt = [...new Set(ist.ebenen || [])].sort().join(",");
    for (const v of KE.VORLAGEN) {
      const s = KE.vorlageSoll(v, ist);
      if (s.grund === ist.grund && s.ebenen.slice().sort().join(",") === jetzt && !!v.jagd === !!ist.jagd && (v.spuren ? ist.spuren === "heat" : ist.spuren !== "heat")) return v.id;
    }
    return null;
  };

  /* Punkte einblenden (Jagdposten …): Was soll die Karte tun, wenn im Ausschnitt keiner liegt? In der Schweiz springt sie wie bisher zur grössten
   * Gruppe; im Ausland bleibt sie stehen (sonst landet man beim Einschalten der Jagdposten in der Schweiz) und nennt den Abstand zum nächsten. */
  KE.abstandKm = function (a, b) {
    const k = Math.cos((((a[1] + b[1]) / 2) * Math.PI) / 180);
    return Math.hypot((a[0] - b[0]) * 111.32 * k, (a[1] - b[1]) * 110.57);
  };
  KE.grenzen = function (pts) {
    if (!pts || !pts.length) return null;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of pts) { if (p.lon < x0) x0 = p.lon; if (p.lon > x1) x1 = p.lon; if (p.lat < y0) y0 = p.lat; if (p.lat > y1) y1 = p.lat; }
    return [[x0, y0], [x1, y1]];
  };
  /** Gruppe um einen Mittelpunkt (alle Punkte im Umkreis in km). */
  KE.gruppeUm = (pts, mitte, km) => pts.filter((p) => KE.abstandKm([p.lon, p.lat], mitte) < (km || 30));
  KE.punktSprung = function (pts, bild, mitte) {
    const n = pts ? pts.length : 0;
    if (!n) return { art: "keine", anzahl: 0, ziel: null };
    if (bild && pts.some((p) => p.lon >= bild.west && p.lon <= bild.east && p.lat >= bild.south && p.lat <= bild.north)) return { art: "im-bild", anzahl: n, ziel: null };
    const med = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
    if (mitte && KE.inSchweiz(mitte[0], mitte[1])) {
      const c = [med(pts.map((p) => p.lon)), med(pts.map((p) => p.lat))];      // wie bisher: grösste Gruppe, ohne Ausreisser weit weg
      return { art: "springen", anzahl: n, ziel: KE.grenzen(KE.gruppeUm(pts, c, 30)) };
    }
    if (!mitte) return { art: "springen", anzahl: n, ziel: KE.grenzen(KE.gruppeUm(pts, [med(pts.map((p) => p.lon)), med(pts.map((p) => p.lat))], 30)) };
    let best = pts[0], bd = Infinity;
    for (const p of pts) { const d = KE.abstandKm([p.lon, p.lat], mitte); if (d < bd) { bd = d; best = p; } }
    return { art: "hinweis", anzahl: n, km: Math.max(1, Math.round(bd)), ziel: KE.grenzen(KE.gruppeUm(pts, [best.lon, best.lat], 30)) };
  };

  /* Aktive Ebenen: Grundkarte, eingeschaltete Ebenen, Jagdposten, Spuren */
  KE.aktiveEbenen = function (st) {
    const s = st || {}, op = KE.opLesen(s.op), rows = [];
    const g = KE.grund(s.grund) || KE.grund("nacht");
    rows.push({ key: g.id, art: "grund", label: g.label, op: KE.OHNE_REGLER.includes(g.id) ? null : KE.opWert(op, g.id), aus: false });
    for (const k of s.ebenen || []) rows.push({ key: k, art: "ebene", label: (s.namen && s.namen[k]) || KE.NAMEN[k] || k, op: KE.opWert(op, k), aus: true });
    if (s.jagd) rows.push({ key: "jagd", art: "punkte", label: "Jagdposten", op: null, aus: true });
    // heatmap-regler-1.0 (V9.41.0, aus der Sicherung vom 25.11.): auch die Heatmap hat einen Deckkraft-Regler (Schlüssel «heat»); das ✕ schaltet sie aus
    if (s.spuren === "heat" || s.spuren === "sport") rows.push({ key: "heat", art: "spuren", label: s.spuren === "heat" ? "Meine Spuren" : "Spuren nach Sport", op: KE.opWert(op, "heat"), aus: true });
    return rows;
  };
  KE.aktivHtml = function (rows, esc) {
    const e = esc || ((x) => String(x));
    return rows.map((r) => `<li class="la-row" data-key="${e(r.key)}" data-art="${e(r.art)}"><span class="la-name">${e(r.label)}</span>` +
      (r.op != null ? `<input class="la-op" type="range" min="${r.art === "grund" ? KE.OP_MIN_GRUND : 0}" max="100" step="5" value="${r.op}" data-op="${e(r.key)}" aria-label="Deckkraft ${e(r.label)}"><output class="la-pct">${r.op} %</output>` : `<span class="la-leer"></span>`) +
      (r.aus ? `<button class="la-x" type="button" data-aus="${e(r.key)}" data-art="${e(r.art)}" aria-label="${e(r.label)} ausschalten">✕</button>` : `<span class="la-leer"></span>`) + `</li>`).join("");
  };

  /* Quellen und Lizenzen (je Dienst; was nicht geprüft ist, steht dabei) */
  KE.QUELLEN = [
    { id: "swisstopo", name: "swisstopo", wofuer: "Landeskarte, Winterkarte, Luftbild, Wanderwege, Veloland, MTB-Land, Skitouren, Schneeschuhrouten, Hangneigung", lizenz: "Quellenangabe «© swisstopo» in der Karte", url: "https://www.swisstopo.admin.ch", hinweis: "Dienste von geo.admin.ch; ein Teil der Ebenen wird beim ersten Einschalten geprüft. Die Kacheln dürfen für «Offline-Karte» auf dem Gerät vorgeladen werden (freie Geodaten, Quellenangabe, Mass halten)" },
    { id: "bafu", name: "BAFU und Kanton Graubünden", wofuer: "Wildruhezonen, Jagdbanngebiete, Wildschutzgebiete GR", lizenz: "Quelle: Bundesamt für Umwelt bzw. Amt für Jagd und Fischerei GR", url: "https://map.geo.admin.ch", hinweis: "Zur Orientierung; massgebend sind die amtlichen Karten und Verordnungen" },
    { id: "opentopomap", name: "OpenTopoMap", wofuer: "Grundkarte Ausland (Gelände, Höhenlinien)", lizenz: "CC-BY-SA; Daten © OpenStreetMap-Mitwirkende, SRTM", url: "https://opentopomap.org", hinweis: "Freier Dienst, nur mässige Nutzung; am iPhone nicht geprüft; kein Vorladen («Offline-Karte» nur für die Schweizer Karten)" },
    { id: "ign", name: "IGN (Géoplateforme)", wofuer: "Grundkarte Frankreich: IGN Plan und IGN Topo", lizenz: "Quelle «IGN»; Nutzungsbedingungen von geoservices.ign.fr", url: "https://geoservices.ign.fr", hinweis: "Nicht verifiziert: Ebenennamen und Zugang ohne Schlüssel am iPhone prüfen (IGN Topo besonders)" },
    { id: "basemapat", name: "basemap.at", wofuer: "Grundkarte Österreich", lizenz: "CC BY 4.0, «Grundkarte: basemap.at»", url: "https://basemap.at", hinweis: "Am iPhone nicht geprüft" },
    { id: "wmt", name: "Waymarked Trails", wofuer: "Wander-, Rad- und MTB-Routen aus OpenStreetMap (weltweit)", lizenz: "CC BY-SA; Daten © OpenStreetMap-Mitwirkende", url: "https://waymarkedtrails.org", hinweis: "Am iPhone nicht geprüft" },
    { id: "mapy", name: "Mapy.com (Seznam.cz)", wofuer: "Grundkarte Ausland: Mapy Outdoor und Mapy Winter (nur mit eigenem Schlüssel)", lizenz: "© Seznam.cz a.s. a další; Logo und Quellenhinweis stehen in der Karte (Bedingung von Mapy); eigener Schlüssel, Basic-Tarif", url: "https://developer.mapy.com", hinweis: "Adressen aus der Mapy-Dokumentation, am iPhone nicht geprüft; Schlüssel nur verschlüsselt gespeichert" },
    { id: "thunderforest", name: "Thunderforest (Gravitystorm Ltd)", wofuer: "Grundkarte Ausland: Thunderforest Outdoors (nur mit eigenem Schlüssel)", lizenz: "Maps © Thunderforest, Data © OpenStreetMap contributors (ODbL); Quellenangabe steht in der Karte; eigener Schlüssel, kostenloser Plan «Hobby Project» (nicht kommerziell, Thunderforest kann den Plan ändern)", url: "https://www.thunderforest.com", hinweis: "Adresse aus der Thunderforest-Dokumentation, am iPhone nicht geprüft; Schlüssel nur verschlüsselt in der Konfiguration" },
    { id: "nominatim", name: "Nominatim (OpenStreetMap Foundation)", wofuer: "Weltweite Ortssuche, nur nach deiner Zustimmung und nur auf Tippen auf «Weltweit suchen» (Suchtext und Geräteadresse gehen an den Dienst)", lizenz: "Orte © OpenStreetMap-Mitwirkende (ODbL); höchstens eine Anfrage pro Sekunde, Treffer werden zwischengespeichert", url: "https://operations.osmfoundation.org/policies/nominatim/", hinweis: "Zustimmung lässt sich unter den Treffern zurücknehmen; am iPhone nicht geprüft" },
    { id: "cyclosm", name: "CyclOSM (OpenStreetMap Frankreich)", wofuer: "Grundkarte Ausland weltweit: Radkarte mit Höhenlinien, Wegen und Radrouten", lizenz: "Quellenangabe in der Karte; Kartendaten © OpenStreetMap-Mitwirkende (ODbL)", url: "https://www.cyclosm.org", hinweis: "Freier Dienst der OSM-Gemeinschaft, nur mässige Nutzung, kein Vorladen; am iPhone nicht geprüft" },
    { id: "usgs", name: "U.S. Geological Survey (The National Map)", wofuer: "Grundkarte USA: USGS Topo (nur USA, ausserhalb leer)", lizenz: "Quellenangabe «Tiles courtesy of the U.S. Geological Survey» in der Karte", url: "https://www.usgs.gov", hinweis: "Am iPhone nicht geprüft" },
    { id: "gsi", name: "GSI Japan (国土地理院)", wofuer: "Grundkarte Japan: Standardkarte (nur Japan, ausserhalb leer)", lizenz: "Quelle «地理院タイル» in der Karte; Nutzungsbedingungen der GSI", url: "https://maps.gsi.go.jp/development/ichiran.html", hinweis: "Am iPhone nicht geprüft" },
    { id: "terrain", name: "Mapzen / AWS Terrain Tiles", wofuer: "3D-Gelände", lizenz: "Quellenangabe in der Karte", url: "https://registry.opendata.aws/terrain-tiles/", hinweis: "" },
  ];
  KE.quellenHtml = (esc) => { const e = esc || ((x) => String(x)); return KE.QUELLEN.map((q) => `<li><b>${e(q.name)}</b>: ${e(q.wofuer)}.<br><small>${e(q.lizenz)}${q.hinweis ? " · " + e(q.hinweis) : ""} · <a href="${e(q.url)}" target="_blank" rel="noopener">${e(q.url.replace(/^https?:\/\//, ""))}</a></small></li>`).join(""); };

  /** Zeile zur Heatmap: wie viele Aktivitäten gerade gezeigt werden (heatmap-regler-1.0; Wortlaut aus der Sicherung vom 25.11.). */
  KE.heatZeile = function (n, gesamt) {
    const a = Math.max(0, Math.round(Number(n) || 0)), g = Math.max(a, Math.round(Number(gesamt) || 0));
    return a >= g ? "Alle " + g + " Aktivitäten. Einheiten ohne GPS (Rolle, Hallenbad) haben keine Spur." : a + " von " + g + " Aktivitäten (Filter aktiv). Einheiten ohne GPS (Rolle, Hallenbad) haben keine Spur.";
  };

  /* Reiter im Blatt «Meine Daten» */
  KE.TABS = [{ id: "spuren", label: "Spuren" }, { id: "punkte", label: "Punkte" }, { id: "routen", label: "Routen" }];
  KE.tab = (raw) => (KE.TABS.some((t) => t.id === raw) ? raw : "spuren");

  /* Versionskennungen (für den Vorher-Nachher-Abgleich) */
  KE.VERSIONEN = { karte: "karte-einfach-1.0", vorlagen: "ebenen-vorlagen-1.0", deckkraft: "deckkraft-1.0", auslandkarten: "grundkarten-ausland-1.0", daten: "meine-daten-1.0", suche: "kartensuche-1.0", heatRegler: "heatmap-regler-1.0", start: "karte-start-1.0", kacheln: "ebenen-kacheln-1.0", grundkarten: "grundkarten-sw-1.0", leer: "grundkarten-leer-1.0" };
  return KE;
});
