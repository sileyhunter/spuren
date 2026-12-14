/* Ironman Notebook – Routenplaner V5.3 (Oberfläche). Rechenlogik in js/route.js (window.RT).
 * Ein Zustand für Karte, Profil, Listen, Tastatur und Finger: ST (activeRouteId, cursorDistance_m, selectedSegmentIds,
 * activeAnalysisTab, routeDirection, effortMode, effortValue). Jede Anzeige liest nur aus ST und dem Routenmodell. */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const isNum = (v) => typeof v === "number" && isFinite(v);
  const reduce = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  let C = null, RT = null, FK = null, map = null, BF = null;   // BF: BRouter-Anfragen über eine Warteschlange (höchstens 2 gleichzeitig)

  const ST = {
    activeRouteId: null, cursorDistance_m: null, selectedSegmentIds: new Set(), selectedCat: null, selectedClimb: null,
    activeAnalysisTab: "hoehe", routeDirection: "hin", effortMode: "watt", effortValue: 200,
    sport: "rennrad", opts: {}, vias: [], names: [], addMode: true, sheet: "half", startUnix: null, pause: "auto",
    busy: false, error: null, legsOk: null, wetter: { status: "aus", t: null, msg: "" }, editId: null,
  };
  let route = null, sim = null, climbs = null, pieces = [], stats = [], field = null, wpts = null;
  let job = 0, wjob = 0, history = [], markers = [], cursorMarker = null, dragCursor = false, altMarkers = [];
  const CACHE = new Map();
  // V5.6 Routenplaner: Varianten automatisch (varianten-2.0), Gravel-Meldung und Umfahrung (gravel-rt-1.0), andere Routen (alternativen-1.0)
  let VAR = { key: null, rows: null, wahl: null };                 // beide Rennrad-Varianten der aktuellen Wegpunkte
  let GRV = { key: null, ok: false, busy: false, umf: null, sel: null, offen: false };       // Gravel: «für mich ok», Umfahrung (Route + Info)
  let ALT = { key: null, busy: false, list: null, chosen: null };  // andere Routen
  let PROF = { ep: null, id: null, busy: null, fehler: null };     // eigenes Rennradprofil auf dem BRouter-Server
  // V5.8: MTB-Abfahrten (mtb-abfahrt-1.0), Skitourenrouten (skiroute-1.0), Hangneigung (hangneigung-1.0)
  let MTB = { key: null, busy: false, list: null, chosen: null, fehler: null };
  let SKI = { status: "aus", key: null, netz: null, msg: "", n: 0 };
  // karte-skitour-text-1.0: «nicht erreichbar (nicht erreichbar)» sagte es doppelt; der Zusatz in Klammern steht nur, wenn er mehr sagt (z. B. ein Statuscode)
  function skiFehlerZusatz() { const m = String(SKI.msg || "").trim(); return m && !/^nicht erreichbar$/i.test(m) ? ` (${esc(m)})` : ""; }
  let HANG = { key: null, status: "aus", H: null };
  const SKINETZ = new Map();                                         // Netz je Suchrechteck (nur in diesem Tab, nicht gespeichert)
  const ALTPOS = new Map();                                          // Lage der Nummer je grauer Linie (Abweichung von der gewählten)
  const SNAP_WARN = 60, SNAP_ERR = 500;      // m zwischen gesetztem Punkt und erlaubtem Weg

  /* ---------------- Speicher (nur auf diesem Gerät) ---------------- */
  const S = {
    get: (k, d) => C.store.get("sf.rt." + k, d),
    set: (k, v) => C.store.set("sf.rt." + k, v),
  };
  const PS = window.PS;
  const consent = () => S.get("consent", {});
  const fmt = (v, d) => C.fmt(v, d || 0);
  const km = (m) => fmt(m / 1000, m < 10000 ? 2 : 1);
  const tz = new Intl.DateTimeFormat("de-CH", { timeZone: "Europe/Zurich", hour: "2-digit", minute: "2-digit" });
  const tzd = new Intl.DateTimeFormat("de-CH", { timeZone: "Europe/Zurich", weekday: "short", day: "numeric", month: "numeric" });
  const clock = (u) => tz.format(new Date(u * 1000));
  const dur = (s) => (isNum(s) ? window.ZEIT.hms(s) : "–");   // V9.29.0 zeitformat-1.0
  const esc = (s) => C.esc(s);
  const sportDef = () => RT.SPORTS[ST.sport];
  const drawn = () => ST.sport === "skitour" || ST.manual;
  /* Zu jedem Wegpunkt gehören Name, Pause und «Abschnitt danach von Hand» (hand-1.0) – parallel zu ST.vias gehalten. */
  const PAR = { names: null, pausen: 0, handNach: null };
  const par = (k) => Array.from({ length: ST.vias.length }, (_, i) => ((ST[k] || [])[i] != null ? ST[k][i] : PAR[k]));
  /** Punkt an Stelle i einfügen; ein Punkt in einem Abschnitt von Hand macht beide Teile von Hand. */
  function einfuegen(v, i, ll, name) {
    const nm = par("names"), pz = par("pausen"), hn = par("handNach");
    v.splice(i, 0, ll); nm.splice(i, 0, name || null); pz.splice(i, 0, 0); hn.splice(i, 0, i > 0 ? hn[i - 1] : null);
    ST.names = nm; ST.pausen = pz; ST.handNach = hn;
  }
  const istHand = (i) => !!(ST.handNach || [])[i];
  const winterFuss = () => { const m = new Date(ST.startUnix * 1000).getMonth(); return (m >= 10 || m <= 3) && (ST.sport === "wandern" || ST.sport === "trail"); };

  /* ---------------- Kategorien je Analyseansicht ---------------- */
  // design-1.1: Farben nur über CSS-Variablen (css/v6.css). Im Profil (SVG) und in der Legende als var(--…); die Karte (MapLibre)
  // kennt keine CSS-Variablen und bekommt den berechneten Wert über farbe(). Daten- und Kartenfarben sind in beiden Designs gleich.
  const cv = (n) => `var(--${n})`;
  const FARBEN = new Map();
  function farbe(c) {
    if (typeof c !== "string" || c.slice(0, 4) !== "var(") return c;
    const name = c.slice(4, -1).trim();
    if (!FARBEN.has(name)) { let v = ""; try { v = getComputedStyle(document.documentElement).getPropertyValue(name).trim(); } catch (e) { /* ohne DOM */ } FARBEN.set(name, v || "#888888"); }
    return FARBEN.get(name);
  }
  const TEMP = [["t0", "unter 0 °C", -99, 0, cv("rp-temp-0")], ["t5", "0–5 °C", 0, 5, cv("rp-temp-5")], ["t10", "5–10 °C", 5, 10, cv("rp-temp-10")], ["t15", "10–15 °C", 10, 15, cv("rp-temp-15")],
    ["t20", "15–20 °C", 15, 20, cv("rp-temp-20")], ["t25", "20–25 °C", 20, 25, cv("rp-temp-25")], ["t30", "über 25 °C", 25, 99, cv("rp-temp-30")]];
  const RAIN = [["r0", "trocken (< 0,1 mm/h)", -1, 0.1, cv("rp-regen-0")], ["r1", "leicht (0,1–1 mm/h)", 0.1, 1, cv("rp-regen-1")], ["r4", "mässig (1–4 mm/h)", 1, 4, cv("rp-regen-4")], ["r9", "stark (> 4 mm/h)", 4, 999, cv("rp-regen-9")]];
  const WIND = [["wg2", "Gegenwind > 15 km/h", -99, -15, cv("rp-wind-g2")], ["wg1", "Gegenwind 5–15 km/h", -15, -5, cv("rp-wind-g1")], ["ws", "seitlich/schwach (±5 km/h)", -5, 5, cv("rp-wind-s")],
    ["wr1", "Rückenwind 5–15 km/h", 5, 15, cv("rp-wind-r1")], ["wr2", "Rückenwind > 15 km/h", 15, 99, cv("rp-wind-r2")]];
  const UV = RW.UV_STUFEN.map((x) => [x[0], x[1], x[2], x[3], cv("rp-uv-" + x[0].slice(1))]);      // V9.51.0 wetter-reihe-1.0
  const T5 = [1, 2, 3, 4, 5].map((i) => cv("rp-tempo-" + i));
  const SPEED_RAD = [["v1", "unter 10 km/h", 0, 10, T5[0]], ["v2", "10–20 km/h", 10, 20, T5[1]], ["v3", "20–30 km/h", 20, 30, T5[2]], ["v4", "30–40 km/h", 30, 40, T5[3]], ["v5", "über 40 km/h", 40, 999, T5[4]]];
  const SPEED_FUSS = [["p1", "langsamer als 8:00 /km", 0, 7.5, T5[0]], ["p2", "6:00–8:00 /km", 7.5, 10, T5[1]], ["p3", "5:00–6:00 /km", 10, 12, T5[2]], ["p4", "4:00–5:00 /km", 12, 15, T5[3]], ["p5", "schneller als 4:00 /km", 15, 999, T5[4]]];
  const SPEED_GEH = [["h1", "unter 2 km/h", 0, 2, T5[0]], ["h2", "2–3 km/h", 2, 3, T5[1]], ["h3", "3–4 km/h", 3, 4, T5[2]], ["h4", "4–5 km/h", 4, 5, T5[3]], ["h5", "über 5 km/h", 5, 99, T5[4]]];
  const UNK = { label: "Unbekannt", color: cv("rp-unbekannt") };
  // wetter-rt-1.2: unbekannt bleibt sichtbar unbekannt; 0 km/h nur bei gemeldeter Windstille
  const windKurz = (w) => (!w || !isNum(w.speed) ? "Wind unbekannt" : w.speed < 1e-6 ? "windstill (0 km/h)" : `Wind ${fmt(w.speed * 3.6)} km/h ${isNum(w.dirFrom) ? "aus " + dirName(w.dirFrom) : "(Richtung unbekannt)"}`);
  const tempKurz = (w) => (w && isNum(w.temp) ? `${fmt(w.temp, 0)} °C` : "Temperatur unbekannt");
  const regenKurz = (w) => (w && isNum(w.regen) ? `${fmt(w.regen, 1)} mm/h` : "Regen unbekannt");
  const bin = (list, v) => { if (!isNum(v)) return "unbekannt"; const b = list.find((x) => v >= x[2] && v < x[3]); return b ? b[0] : "unbekannt"; };
  const defFrom = (list) => Object.fromEntries(list.map((x) => [x[0], { label: x[1], color: x[4] }]).concat([["unbekannt", UNK]]));
  const TABS = {
    hoehe: { label: "Höhe", cats: () => Object.fromEntries(RT.GRADE_BINS.map((b) => [b.k, { label: b.label, color: b.color }])) },
    anstiege: { label: "Anstiege" },
    wegart: { label: "Wegart", cats: () => RT.WAY, netz: true },
    belag: { label: "Belag", cats: () => RT.SURFACE, netz: true },
    zugang: { label: "Erlaubt?", cats: () => RT.ACCESS, netz: true },
    hang: { label: "Hangneigung", cats: () => Object.fromEntries(RT.HANG_KLASSEN.map((c) => [c.k, { label: c.label, color: c.color }]).concat([["unbekannt", UNK]])), hang: true },
    temp: { label: "Temperatur", cats: () => defFrom(TEMP), wetter: true },
    regen: { label: "Regen", cats: () => defFrom(RAIN), wetter: true },
    wind: { label: "Wind", cats: () => defFrom(WIND), wetter: true },
    sonne: { label: "Sonne/UV", cats: () => defFrom(UV), wetter: true },
    tempo: { label: "Tempo", cats: () => defFrom(speedBins()) },
  };
  const speedBins = () => (sportDef().art === "rad" ? SPEED_RAD : ST.sport === "laufen" || ST.sport === "trail" ? SPEED_FUSS : SPEED_GEH);
  const wxAt = (k) => { if (!field || !sim || sim.unzureichend) return null; const P = route.profile; return field((P.d[k] + P.d[k + 1]) / 2, ST.startUnix + sim.t[k] + RT.pauseBefore(pausenList(), P.d[k]), P.head[k]); };
  /** Pausen an Zwischenzielen (Minuten je Wegpunkt) → [{d, s}] entlang der Route (V5.5, zeit-rt-1.1). */
  function pausenList() {
    if (!route || !route.vias) return [];
    return route.vias.map((v, i) => ({ d: v.d, s: ((ST.pausen || [])[i] || 0) * 60, i })).filter((p) => p.i > 0 && p.i < route.vias.length - 1 && p.s > 0);
  }
  function catOfStep(tab) {
    const P = route.profile;
    if (tab === "hoehe") return (k) => RT.gradeBin(P.grade[k]);
    if (tab === "temp") return (k) => { const w = wxAt(k); return bin(TEMP, w && w.temp); };
    if (tab === "regen") return (k) => { const w = wxAt(k); return bin(RAIN, w && w.regen); };
    if (tab === "wind") return (k) => { const w = wxAt(k); return bin(WIND, w && isNum(w.along) ? w.along * 3.6 : null); };
    if (tab === "sonne") return (k) => { const w = wxAt(k); return bin(UV, w && w.uvi); };
    if (tab === "tempo") return (k) => (sim && !sim.unzureichend && isNum(sim.v[k]) ? bin(speedBins(), sim.v[k] * 3.6) : "unbekannt");
    if (tab === "hang") return (k) => (HANG.H && HANG.key === route.id ? RT.hangKlasse(HANG.H.deg[k]) : "unbekannt");
    return () => "unbekannt";
  }

  /* ---------------- Aufbau ---------------- */
  function skeleton() {
    const ic = (k) => (window.V6 ? window.V6.icon(k, 20) : k === "rueckgaengig" ? "↶" : "⌫");   // V6.6: eigene Symbole
    const el = $("planner");
    el.className = "planner rp";
    el.setAttribute("aria-label", "Routenplaner");
    el.innerHTML = `
      <div class="rp-grip" id="rp-grip" role="button" tabindex="0" aria-controls="planner" aria-label="Routenplaner: Höhe umschalten"><span></span></div>
      <div class="rp-scroll" id="rp-scroll">
        <h2 class="sr-only">Route planen</h2>
        <div class="rp-top">
          <div class="rp-sport2" id="rp-sport2" role="radiogroup" aria-label="Sportart"></div>
          <button class="btn rp-x" id="pl-close" aria-label="Planer schliessen">✕</button>
        </div>
        <div class="chips rp-sports" id="rp-sports" role="radiogroup" aria-label="Genauere Sportart" hidden></div>
        <div class="rp-line">
          <p class="hint" id="rp-sub"></p>
          <button class="btn rp-magnet" id="rp-magnet" aria-pressed="true" title="Linie rastet auf Wege bzw. Skitourenrouten ein; aus = gerade Linie von Hand">Wegen folgen</button>
        </div>
        <div class="rp-consent" id="rp-consent" hidden></div>
        <div class="rp-train" id="rp-train" hidden></div>
        <div class="rp-status" id="rp-status" role="status" aria-live="polite"></div>
        <div class="rp-gap" id="rp-gap" hidden></div>
        <div class="rp-gravel" id="rp-gravel" hidden></div>
        <p class="hint" id="pl-msg" role="status"></p>
        <div class="rp-ana" id="rp-ana" hidden>
          <div class="rp-tabs" id="rp-tabs" role="tablist" aria-label="Analyse"></div>
          <div class="rp-chart" id="rp-chart" tabindex="0" role="slider" aria-label="Höhenprofil: Position auf der Route (Pfeiltasten)" aria-valuemin="0">
            <svg id="rp-svg" aria-hidden="true"></svg>
            <div class="rp-flag" id="rp-flag" hidden></div>
          </div>
          <div class="rp-info" id="rp-info"></div>
          <div class="rp-legend" id="rp-legend"></div>
        </div>
        <div class="rp-details" id="rp-details" hidden>
          <div class="rpd-tabs" id="rpd-tabs" role="tablist" aria-label="Mehr zur Route">
            <button type="button" role="tab" id="rpdt-route" data-dt="route" aria-selected="true" aria-controls="rpd-route">Route</button>
            <button type="button" role="tab" id="rpdt-tempo" data-dt="tempo" aria-selected="false" aria-controls="rpd-tempo" tabindex="-1">Tempo</button>
            <button type="button" role="tab" id="rpdt-punkte" data-dt="punkte" aria-selected="false" aria-controls="rpd-punkte" tabindex="-1">Punkte</button>
            <button type="button" role="tab" id="rpdt-optionen" data-dt="optionen" aria-selected="false" aria-controls="rpd-optionen" tabindex="-1">Optionen</button>
          </div>
          <div class="rpd-pane" id="rpd-route" role="tabpanel" aria-labelledby="rpdt-route">
            <p class="hint" id="rpd-leer" hidden>Noch keine Route. Start und Ziel in die Karte tippen oder unter «Punkte» einen Ort suchen.</p>
            <div class="rp-ski" id="rp-ski" hidden></div>
            <div class="rp-kpis" id="rp-kpis"></div>
            <div class="rp-var" id="rp-var" hidden></div>
            <div class="rp-mtb" id="rp-mtb" hidden></div>
            <div class="rp-alt" id="rp-alt" hidden></div>
            <div class="rp-ideen" id="rp-ideen" hidden></div>
            <div class="rp-winter" id="rp-winter" hidden></div>
          </div>
          <div class="rpd-pane" id="rpd-tempo" role="tabpanel" aria-labelledby="rpdt-tempo" hidden>
            <div class="row rp-when" id="rp-when" hidden></div>
            <div class="rp-int" id="rp-int" hidden></div>
            <details class="rp-grp" id="rp-grp-arr" hidden><summary>Ankunft an den Wegpunkten</summary><div class="rp-arr" id="rp-arr"></div></details>
          </div>
          <div class="rpd-pane" id="rpd-punkte" role="tabpanel" aria-labelledby="rpdt-punkte" hidden>
          <div class="rp-search" id="rp-search">
            <div class="row"><input type="search" id="rp-q" placeholder="Ort suchen" aria-label="Ort suchen" autocomplete="off" enterkeyhint="search">
              <select id="rp-qrole" aria-label="Nächster Punkt aus Karte oder Suche wird"><option value="auto">automatisch</option><option value="start">als Start</option><option value="ziel">als Ziel</option><option value="via">als Zwischenziel</option></select></div>
            <ul class="rp-qres" id="rp-qres" role="listbox" aria-label="Suchergebnisse" hidden></ul>
            <p class="hint erkl rp-qhint">Suche über swisstopo (api3.geo.admin.ch); gesendet wird nur der eingegebene Text.</p>
          </div>
          <ol class="rp-vias" id="rp-vias" aria-label="Wegpunkte"></ol>
          </div>
          <div class="rpd-pane" id="rpd-optionen" role="tabpanel" aria-labelledby="rpdt-optionen" hidden>
            <div class="rp-opts" id="rp-opts"></div>
            <details class="rp-grp" id="rp-grp-set"><summary>Wetter, Dienste, Eigene Spuren</summary>
              <div class="rp-wx" id="rp-wx"></div>
              <div class="rp-dienste" id="rp-dienste"></div>
              <div class="rp-spuren" id="rp-spuren"></div>
            </details>
            <details class="rp-src" id="rp-srcbox"><summary>Herkunft, Methode, Annahmen</summary><div id="rp-src"></div></details>
          </div>
        </div>
        <div class="sr-only" id="rp-live" aria-live="polite"></div>
      </div>
      <div class="rp-fuss" id="rp-bar">
        <div class="rp-mini" id="rp-mini" aria-live="off"></div>
        <div class="rp-wxz" id="rp-wxz" hidden>
          <label class="rp-startchip" id="rp-startchip" title="Start: Datum und Uhrzeit"><span id="rp-startchip-t"></span><input type="datetime-local" id="rp-start2" aria-label="Start: Datum und Uhrzeit"></label>
          <button class="rp-wxz-t" id="rp-wxz-t" type="button"></button>
        </div>
        <p class="rp-wxz-dunkel warn-t" id="rp-wxz-dunkel" hidden></p>
        <div class="rp-menu" id="rp-menu" role="menu" aria-label="Weitere Werkzeuge" hidden>
          <button class="btn" role="menuitem" id="rp-add" aria-pressed="true" title="Tippen in die Karte setzt Punkte">＋ Punkt</button>
          <button class="btn on" role="menuitem" id="rp-magnet-m" aria-pressed="true" hidden></button>
          <button class="btn" role="menuitem" id="rp-rev" title="Reihenfolge umdrehen und neu routen">Route umkehren</button>
          <button class="btn" role="menuitem" id="rp-loop">Hin und zurück</button>
          <button class="btn" role="menuitem" id="rp-tr" title="Passende Route zu einer geplanten Einheit">Training → Route</button>
          <button class="btn" role="menuitem" id="rp-undo">Rückgängig</button>
          <button class="btn" role="menuitem" id="rp-clear" title="Alle Punkte löschen (mit ↶ zurückholen)">Alle Punkte löschen</button>
          <button class="btn" role="menuitem" id="rp-new">Neu</button>
          <button class="btn" role="menuitem" id="rp-del" hidden title="Löscht die gespeicherte Route auch aus «Gespeichert → Routen» und von der Karte">Gespeicherte Route löschen</button>
        </div>
        <div class="rp-btns">
          <button class="btn rp-ib" id="rp-undo-k" title="Letzten Schritt rückgängig" aria-label="Letzten Schritt rückgängig">${ic("rueckgaengig")}</button>
          <button class="btn" id="rp-det-btn" aria-expanded="false" aria-controls="rp-details">Mehr ▾</button>
          <button class="btn rp-ib" id="rp-more" aria-haspopup="menu" aria-expanded="false" aria-controls="rp-menu" aria-label="Weitere Werkzeuge" title="Weitere Werkzeuge">⋯</button>
          <button class="btn primary rp-fertig" id="pl-fertig" title="Name, Start und Wetter prüfen und speichern">Weiter</button>
        </div>
      </div>
      <div class="rp-speichern" id="rp-speichern" role="dialog" aria-label="Route speichern" hidden>
        <div class="rs-kopf"><button class="btn rs-zurueck" id="rs-zurueck" aria-label="Zurück zum Planer">‹ Zurück</button><b>Route speichern</b></div>
        <div class="rs-body">
          <label class="rs-feld">Name <input type="text" id="pl-name" aria-label="Name der Route" autocomplete="off"></label>
          <label class="rs-feld">Start <input type="datetime-local" id="rs-start" aria-label="Start: Datum und Uhrzeit"></label>
          <p class="hint" id="rs-start-hinweis" hidden></p>
          <div class="rs-wetter" id="rs-wetter" aria-live="polite"></div>
          <button class="btn primary rs-ok" id="pl-save">Speichern</button>
          <p class="hint" id="rs-msg" role="status"></p>
          <div class="row rp-save" id="rp-saverow" hidden>
            <button class="btn primary" id="pl-gpx" title="Teilen-Menü des Geräts">Teilen</button>
            <button class="btn" id="pl-gpx-dl" title="Als Datei sichern (iPhone: Dateien → Downloads)">GPX herunterladen</button>
            <button class="btn" id="pl-garmin" title="Strecke in Garmin Connect anlegen (nur mit deinem Ja)">An Garmin senden</button>
          </div>
          <div class="rp-gs" id="pl-gs" hidden role="group" aria-label="Strecke an Garmin senden">
            <p id="pl-gs-text"></p>
            <div class="row"><button class="btn primary" id="pl-gs-ja">Ja, senden</button><button class="btn" id="pl-gs-nein">Abbrechen</button></div>
          </div>
          <p class="hint" id="pl-gs-stand" role="status"></p>
          <details class="rp-garmin" id="rp-garmin" hidden><summary>So kommt die Strecke auf Fenix und Edge</summary>
            <ol><li>«Teilen» tippen und im Teilen-Menü «Connect» (Garmin Connect) wählen.</li>
              <li>Streckentyp wählen (z. B. Rennradfahren), Vorschau prüfen, «Speichern».</li>
              <li>In Garmin Connect bei der Strecke «An Gerät senden».</li></ol>
            <p class="hint">Fehlt «Connect» im Teilen-Menü: «GPX herunterladen», dann in der Dateien-App die Datei lange drücken → Teilen → Connect (allenfalls unter «Mehr»).
              Sonst geht es in Garmin Connect im Browser: Training → Strecken → Importieren.</p>
            ${SG.UPLOAD_MOEGLICH ? `<p class="hint"><b>Kürzer:</b> «An Garmin senden» bereitet die Strecke nach deinem Ja vor; auf Zuruf im Chat («schick die Strecken») legt Claude sie in Garmin Connect an (nur dort, nie aufs Gerät). Dann in Garmin Connect bei der
              Strecke «An Gerät senden» tippen.</p>` : `<p class="hint">Direkt aus dem Notebook nach Garmin senden geht noch nicht: Der Garmin-Dienst kann die Datei nicht aus dem Notebook übernehmen (am 24.11.2026 geprüft). Bis dahin der Weg oben.</p>`}</details>
        </div>
      </div>
      `;
  }

  /** planer-text-diaet-1.0 (V9.62.0): Erklärtexte (p.hint.erkl) liegen hinter einem «i»; aufeinanderfolgende Absätze teilen sich eines.
   *  Gruppen (details.rp-grp) ohne sichtbaren Inhalt werden ausgeblendet. Der Text bleibt im Dokument (nur zugeklappt). */
  function erklaerungen(root) {
    if (!root) return;
    root.querySelectorAll("p.hint.erkl").forEach((p) => {
      if (p.closest("details.rp-i")) return;
      const vor = p.previousElementSibling;
      if (vor && vor.matches("details.rp-i[data-auto]")) { vor.appendChild(p); return; }
      const d = document.createElement("details"), sm = document.createElement("summary");
      d.className = "rp-i"; d.dataset.auto = "1"; sm.textContent = "i"; sm.setAttribute("aria-label", "Erklärung"); sm.title = "Erklärung";
      p.replaceWith(d); d.append(sm, p);
    });
    root.querySelectorAll("details.rp-grp").forEach((g) => {
      const leer = ![...g.children].some((c) => c.tagName !== "SUMMARY" && !c.hidden && c.textContent.trim() !== "");
      if (g.hidden !== leer) g.hidden = leer;
    });
  }

  function init(ctx) {
    C = ctx; RT = window.RT; FK = window.FK; map = ctx.map;
    BF = RT.gate(window.fetch.bind(window), 2);
    skeleton();
    erklaerungen($("planner"));
    new MutationObserver((rec) => { if (!rec.every((r) => r.target.closest && r.target.closest("#rp-svg"))) erklaerungen($("planner")); }).observe($("planner"), { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });   // planer-text-diaet-1.0
    // planer-schlank-1.0: zuletzt benutzte Sportart (Schlüssel sport2; der alte «sport» zählt nicht mehr); start-sport-1.0: beim ersten Mal die Sportart des Plans von heute, sonst Rennrad
    ST.sport = PS.startSport(S.get("sport2", null), Object.keys(RT.SPORTS), PS.planSport(C.D && C.D.planned, C.iso(C.today)));
    if (!RT.SPORTS[ST.sport]) ST.sport = "skitour";
    ST.manual = PS.istNurHand(consent());                  // Magnet: je Sitzung an; bleibend aus nur nach «Nur von Hand»
    ST.opts = S.get("opts", {});
    loadEffort();
    ST.startUnix = defaultStart();
    bind();
    renderSports(); renderOpts(); renderDienste(); renderSpuren(); renderVias(); renderAll();
    if (map) { if (map.loaded()) layers(); else map.once("load", layers); }
    window.addEventListener("resize", () => { if (route) drawChart(); applySheet(); });
    beobachteInhalt();
  }
  /** V9.28.1: Erscheint eine Frage oder Meldung, klappt die Sportart auf oder ändert sich der Fuss, misst das Blatt neu (kein Dauerlauf:
   *  nur wenn sich das Mass wirklich ändert, und die Höhe des Blatts selbst ändert keines der beobachteten Stücke). */
  function beobachteInhalt() {
    if (!window.ResizeObserver) return;
    const sc = $("rp-scroll"), fuss = $("rp-bar"); if (!sc || !fuss) return;
    let raf = 0;     // V9.59.1: im nächsten Bildschirmtakt messen, nicht mitten in der Meldung des Beobachters (sonst «ResizeObserver loop completed with undelivered notifications»)
    const ro = new ResizeObserver(() => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        if (!isOpen || innerWidth > 760) return;
        const vorher = minH; messeMin(wrapH());
        if (minH !== vorher) { applySheet(); nachSheet(); }
      });
    });
    for (const k of sc.children) if (k.matches(WICHTIG_KLEIN)) ro.observe(k);
    ro.observe(fuss);
  }
  const wrapH = () => { const el = $("planner"), w = el && el.parentElement; return w ? w.clientHeight : innerHeight; };
  function defaultStart() {
    const now = Date.now() / 1000, p = FK.zurichParts(now);
    if (p.hh >= 6 && p.hh < 18) return Math.ceil(now / 3600) * 3600;
    const tomorrow = FK.addDays(p.date, p.hh >= 18 ? 1 : 0);
    return FK.zurichToUnix(tomorrow, "09:00");
  }
  function loadEffort() {
    const all = S.get("effort", {}), def = sportDef(), mine = all[ST.sport] || {};
    ST.effortMode = mine.mode && def.modi.includes(mine.mode) ? mine.mode : def.modi[0];
    ST.effortValue = isNum(mine[ST.effortMode]) ? mine[ST.effortMode] : defaultValue(ST.effortMode);
  }
  function defaultValue(mode) {
    const K = kal(), def = sportDef();
    if (mode === "hf") {
      const k = def.art === "rad" ? K.rad_hf_w : def.art === "ski" ? K.skitour_hf_vam : ST.sport === "wandern" ? K.wandern_hf_vam : K.lauf_hf_pace;
      if (k && k.ok && k.x_bereich) return Math.round((k.x_bereich[0] + k.x_bereich[1]) / 2);
    }
    if (mode === "hmh") { const k = def.art === "ski" ? K.skitour_vam : K.wandern_vam; if (k && k.ok) return Math.round(k.median / 10) * 10; }
    return def.wert[mode];
  }
  function saveEffort() {
    const all = S.get("effort", {});
    all[ST.sport] = Object.assign({}, all[ST.sport] || {}, { mode: ST.effortMode, [ST.effortMode]: ST.effortValue });
    S.set("effort", all);
  }
  const kal = () => (C.D && C.D.kalibrierung) || {};

  /* ---------------- Karte: Ebenen ---------------- */
  function layers() {
    if (!map || map.getSource("rt")) return;
    const E = { type: "FeatureCollection", features: [] };
    map.addSource("rt", { type: "geojson", data: E, lineMetrics: false });
    map.addSource("rt-draft", { type: "geojson", data: E });
    map.addSource("rt-cur", { type: "geojson", data: E });
    map.addSource("rt-wind", { type: "geojson", data: E });
    map.addSource("rt-alt", { type: "geojson", data: E });
    map.addSource("rt-grv", { type: "geojson", data: E });         // gravel-ruhig-1.0: Gravel-Abschnitte als gelbe Streifen
    map.addSource("rt-hand", { type: "geojson", data: E });        // hand-1.0: Abschnitte ohne Wegnetz gestrichelt darüber
    map.addSource("rt-gap", { type: "geojson", data: E });         // wegende-1.0: Wegende und Punkt ohne Weg (keine Linie)
    // Richtungspfeile als kleines Bild (keine Schrift nötig)
    const lw = document.createElement("canvas"); lw.width = lw.height = 24;
    const g = lw.getContext("2d"); g.fillStyle = farbe(cv("mk-ring")); g.strokeStyle = farbe(cv("rp-pfeil-rand")); g.lineWidth = 2;
    g.beginPath(); g.moveTo(5, 5); g.lineTo(19, 12); g.lineTo(5, 19); g.lineTo(9, 12); g.closePath(); g.stroke(); g.fill();
    map.addImage("rt-arrow", { width: 24, height: 24, data: g.getImageData(0, 0, 24, 24).data }, { pixelRatio: 2 });
    // Windpfeil: zeigt nach oben (Norden) und wird um die Richtung gedreht, WOHIN der Wind weht; SDF = Farbe je Gegen-/Rückenwind
    const wv = document.createElement("canvas"); wv.width = wv.height = 48;
    const wg = wv.getContext("2d"); wg.fillStyle = "#ffffff"; wg.lineJoin = "round";     // SDF-Maske (nur die Deckkraft zählt, Farbe kommt aus icon-color)
    wg.beginPath(); wg.moveTo(24, 5); wg.lineTo(38, 23); wg.lineTo(29, 23); wg.lineTo(29, 43); wg.lineTo(19, 43); wg.lineTo(19, 23); wg.lineTo(10, 23); wg.closePath(); wg.fill();
    map.addImage("rt-wind", { width: 48, height: 48, data: wg.getImageData(0, 0, 48, 48).data }, { pixelRatio: 2, sdf: true });
    const lay = { "line-join": "round", "line-cap": "round" };
    map.addLayer({ id: "rt-draft", type: "line", source: "rt-draft", layout: lay, paint: { "line-color": farbe(cv("rp-entwurf")), "line-width": 3, "line-dasharray": [1.5, 1.5] } });
    // Andere Routen und Umfahrung: grau unter der gewählten Route, antippen = wählen
    map.addLayer({ id: "rt-alt-case", type: "line", source: "rt-alt", layout: lay, paint: { "line-color": farbe(cv("mk-ring")), "line-width": 7, "line-opacity": 0.9 } });
    map.addLayer({ id: "rt-alt-line", type: "line", source: "rt-alt", layout: lay, paint: { "line-color": ["case", ["==", ["get", "art"], "umfahrung"], farbe(cv("rp-alt-umfahrung")), farbe(cv("rp-alt-linie"))], "line-width": 4, "line-opacity": 0.85 } });
    map.addLayer({ id: "rt-alt-hit", type: "line", source: "rt-alt", layout: lay, paint: { "line-color": "#000", "line-width": 22, "line-opacity": 0.001 } });     // unsichtbare Trefferfläche
    map.addLayer({ id: "rt-case", type: "line", source: "rt", layout: lay, paint: { "line-color": farbe(cv("mk-ring")), "line-width": 10.5, "line-opacity": 0.95 } });
    map.addLayer({ id: "rt-selcase", type: "line", source: "rt", layout: lay, filter: ["==", ["get", "sel"], 1], paint: { "line-color": farbe(cv("rp-auswahl-karte")), "line-width": 12.5 } });
    map.addLayer({ id: "rt-line", type: "line", source: "rt", layout: lay,
      paint: { "line-color": ["get", "color"], "line-width": ["case", ["==", ["get", "sel"], 1], 8, 6.5], "line-opacity": ["case", ["==", ["get", "dim"], 1], 0.28, 1] } });
    map.addLayer({ id: "rt-grv-dash", type: "line", source: "rt-grv", layout: { "line-join": "round", "line-cap": "butt" }, filter: ["==", ["get", "sel"], 0], paint: { "line-color": farbe(cv("rp-gravel-markierung")), "line-width": 4, "line-dasharray": [1.2, 1.2] } });
    map.addLayer({ id: "rt-grv-case", type: "line", source: "rt-grv", layout: lay, filter: ["==", ["get", "sel"], 1], paint: { "line-color": farbe(cv("rp-gravel-rand")), "line-width": 17 } });
    map.addLayer({ id: "rt-grv-sel", type: "line", source: "rt-grv", layout: lay, filter: ["==", ["get", "sel"], 1], paint: { "line-color": farbe(cv("rp-gravel-markierung")), "line-width": 11 } });
    map.addLayer({ id: "rt-hand", type: "line", source: "rt-hand", layout: { "line-join": "round", "line-cap": "butt" }, paint: { "line-color": farbe(cv("mk-ring")), "line-width": 2.6, "line-dasharray": [2, 2.2] } });
    map.addLayer({ id: "rt-arrows", type: "symbol", source: "rt", layout: { "symbol-placement": "line", "symbol-spacing": 90, "icon-image": "rt-arrow", "icon-size": 0.9, "icon-allow-overlap": true, "icon-ignore-placement": true } });
    map.addLayer({ id: "rt-gap", type: "circle", source: "rt-gap", paint: { "circle-radius": ["case", ["==", ["get", "art"], "ziel"], 17, 7], "circle-color": ["case", ["==", ["get", "art"], "ziel"], "rgba(0,0,0,0)", farbe(cv("rp-luecke"))],
      "circle-stroke-color": farbe(cv("rp-luecke")), "circle-stroke-width": ["case", ["==", ["get", "art"], "ziel"], 3, 2.5], "circle-stroke-opacity": 0.9 } });
    // Nur Bild, keine Schrift: der Kartenstil hat keine Glyphen (eine Textebene würde von MapLibre verworfen)
    map.addLayer({ id: "rt-wind", type: "symbol", source: "rt-wind", layout: { "icon-image": "rt-wind", "icon-rotate": ["get", "rot"], "icon-rotation-alignment": "map",
      "icon-size": ["interpolate", ["linear"], ["get", "kmh"], 0, 0.9, 30, 1.6], "icon-allow-overlap": true, "icon-ignore-placement": true },
      paint: { "icon-color": ["match", ["get", "art"], "gegen", farbe(cv("rp-windpfeil-gegen")), "rueck", farbe(cv("rp-windpfeil-rueck")), farbe(cv("rp-windpfeil-seite"))], "icon-halo-color": farbe(cv("mk-ring")), "icon-halo-width": 2.2 } });
    map.on("moveend", () => renderWind(false));      // windpfeile-1.2: Zoom und Ausschnitt bestimmen, wie viele Pfeile es gibt
    map.addLayer({ id: "rt-hit", type: "line", source: "rt", layout: lay, paint: { "line-color": "#000", "line-width": 26, "line-opacity": 0.001 } });     // unsichtbare Trefferfläche
    map.addLayer({ id: "rt-cur-halo", type: "circle", source: "rt-cur", paint: { "circle-radius": 16, "circle-color": farbe(cv("rp-cursor")), "circle-opacity": 0.18 } });
    map.addLayer({ id: "rt-cur", type: "circle", source: "rt-cur", paint: { "circle-radius": 8, "circle-color": farbe(cv("mk-ring")), "circle-stroke-color": farbe(cv("rp-cursor")), "circle-stroke-width": 4 } });
    map.addLayer({ id: "rt-cur-hit", type: "circle", source: "rt-cur", paint: { "circle-radius": 26, "circle-opacity": 0.001 } });
    // Cursor ziehen (Finger oder Maus): Karte schiebt nicht, Punkt gleitet entlang der echten Linie
    const startDrag = (e) => { if (!route) return; e.preventDefault(); dragCursor = true; map.getCanvas().style.cursor = "grabbing"; };
    map.on("touchstart", "rt-cur-hit", startDrag);
    map.on("mousedown", "rt-cur-hit", startDrag);
    const moveDrag = (e) => { if (!dragCursor || !route) return; const p = RT.project(route, e.lngLat.lng, e.lngLat.lat, { near_d: ST.cursorDistance_m }); if (p) setCursor(p.d, "karte"); };
    map.on("touchmove", moveDrag); map.on("mousemove", moveDrag);
    const endDrag = () => { if (dragCursor) { dragCursor = false; map.getCanvas().style.cursor = ""; } };
    map.on("touchend", endDrag); map.on("mouseup", endDrag); map.on("touchcancel", endDrag);
    // Maus über der Route (Desktop): Profil folgt
    map.on("mousemove", "rt-hit", (e) => { if (!active() || dragCursor || !route) return; const p = RT.project(route, e.lngLat.lng, e.lngLat.lat, { near_d: ST.cursorDistance_m }); if (p) setCursor(p.d, "hover"); });
    map.on("mouseenter", "rt-hit", () => { if (active()) map.getCanvas().style.cursor = "pointer"; });
    map.on("mouseleave", "rt-hit", () => { if (active()) map.getCanvas().style.cursor = ST.addMode ? "crosshair" : ""; });
    renderMap();
  }

  /** Windpfeile entlang der Route zur geschätzten Durchfahrtszeit (Pausen an Wegpunkten eingerechnet). */
  function windArrowsNow() {
    if (!route || !field || !wpts || !sim || sim.unzureichend) return [];
    const P = route.profile, pl = pausenList(), tAt = (dd) => { const k = Math.min(P.n, Math.round(dd / P.step)); return ST.startUnix + sim.t[k] + RT.pauseBefore(pl, dd); };
    return RT.windArrows(windPos(), field, tAt);     // windpfeile-1.1: mit Fahrtrichtung → Gegen-/Rückenwind je Pfeil
  }
  /** windpfeile-1.2: Orte der Pfeile nach Zoom und Ausschnitt der Karte (nie weniger als das Grundraster); ohne Karte das Grundraster. */
  function windPos() {
    if (!route) return [];
    let o = null;
    try {
      if (map && map.getZoom && map.getBounds) {
        const b = map.getBounds(), w = b.getWest(), e = b.getEast(), s = b.getSouth(), n = b.getNorth(), mx = (e - w) * 0.1, my = (n - s) * 0.1;
        o = { mpp: RT.meterJeBildpunkt(map.getZoom(), map.getCenter().lat), bounds: [w - mx, s - my, e + mx, n + my] };
      }
    } catch (x) { o = null; }
    return RT.windPositionsZoom(route, o);
  }
  let windStand = "";
  /** Nur die Windpfeile neu setzen (nach dem Verschieben oder Zoomen der Karte), ohne die Linie neu zu zeichnen. */
  function renderWind(erzwingen) {
    if (!map || !map.getSource("rt-wind") || !isOpen) return;
    const wf = windKarte() ? windArrowsNow().map((a) => ({ type: "Feature", properties: { rot: a.rot, kmh: a.speed * 3.6, art: a.art }, geometry: { type: "Point", coordinates: [a.lon, a.lat] } })) : [];
    const stand = wf.map((f) => f.geometry.coordinates.join(",") + f.properties.rot.toFixed(0) + f.properties.art).join("|");
    if (!erzwingen && stand === windStand) return;
    windStand = stand;
    map.getSource("rt-wind").setData({ type: "FeatureCollection", features: wf });
  }
  const windKarte = () => S.get("windkarte", true) !== false;
  function renderMap() {
    if (!map || !map.getSource("rt") || !isOpen) return;      // geschlossen: nichts auf die Karte (K4), auch nicht nach späten Antworten
    const feats = [];
    if (route && pieces.length) {
      const cats = (TABS[ST.activeAnalysisTab].cats || (() => ({})))();
      const anySel = ST.selectedSegmentIds.size > 0;
      for (const p of pieces) {
        const sel = ST.selectedSegmentIds.has(p.id) ? 1 : 0;
        const color = farbe(p.color || (cats[p.cat] || UNK).color);
        feats.push({ type: "Feature", properties: { id: p.id, cat: p.cat, color, sel, dim: anySel && !sel ? 1 : 0 }, geometry: { type: "LineString", coordinates: RT.slice(route, p.d0, p.d1) } });
      }
    }
    map.getSource("rt").setData({ type: "FeatureCollection", features: feats });
    // hand-1.0: Abschnitte ohne Wegnetz (von Hand, Anschlüsse) gestrichelt über der Linie
    const hf = [];
    if (route) { let a = null; for (const sg of route.segs) { if (sg.quelle === "hand" || sg.quelle === "spur") { if (a && Math.abs(a.d1 - sg.d0) < 0.5) a.d1 = sg.d1; else { a = { d0: sg.d0, d1: sg.d1 }; hf.push(a); } } } }
    if (map.getSource("rt-hand")) map.getSource("rt-hand").setData({ type: "FeatureCollection", features: hf.filter((x) => x.d1 - x.d0 > 1).map((x) => ({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: RT.slice(route, x.d0, x.d1) } })) });
    // wegende-1.0: Wegende (Punkt) und dein Punkt (Ring) – bewusst keine Linie dazwischen
    const gf = [];
    if (route) for (const g of ST.luecken || []) { const v = route.vias[g.i]; if (!v) continue; gf.push({ type: "Feature", properties: { art: "weg" }, geometry: { type: "Point", coordinates: g.weg } }, { type: "Feature", properties: { art: "ziel" }, geometry: { type: "Point", coordinates: [v.lon, v.lat] } }); }
    if (ST.wegende && ST.wegende.weg) gf.push({ type: "Feature", properties: { art: "weg" }, geometry: { type: "Point", coordinates: ST.wegende.weg } });
    if (map.getSource("rt-gap")) map.getSource("rt-gap").setData({ type: "FeatureCollection", features: gf });
    // Windpfeile (windpfeile-1.1): mit Prognose immer entlang der Route (abschaltbar); Farbe = Gegen-, Rücken- oder Seitenwind
    renderWind(true);
    const draft = !route && ST.vias.length > 1 && (drawn() || ST.error || ST.busy) ? ST.vias : null;
    map.getSource("rt-draft").setData(draft && (drawn() || ST.busy) ? { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: draft } } : { type: "FeatureCollection", features: [] });
    renderAltMap();
    renderMarkers();
    renderCursorMap();
  }
  /** Graue Linien: nicht gewählte Variante, andere Routen, Umfahrung – mit Nummer (Bild-Marker, der Kartenstil hat keine Schrift). */
  function altOptions() {
    const out = [];
    if (!route || route.gezeichnet) return out;
    if (VAR.rows && VAR.key === sigOf()) for (const r of VAR.rows) if (r.route && r.route !== route && !r.doppelt) out.push({ id: "v:" + r.k, art: "variante", nr: r.k === "velo" ? "V" : r.k === "ruhig" ? "R" : "D", label: r.label, route: r.route });
    if (MTB.list && MTB.key === sigOf()) for (const o of MTB.list) if (o.route !== route && !o.doppelt) out.push({ id: "m:" + o.k, art: "abfahrt", nr: o.nr, label: "Abfahrt: " + o.label, route: o.route });
    if (ALT.list && ALT.key === sigOf()) ALT.list.forEach((a, i) => { if (a.route !== route) out.push({ id: "a:" + a.k, art: "alternative", nr: String(i + 2), label: a.label, route: a.route }); });
    if (GRV.umf && GRV.umf.route && GRV.key === sigOf() && GRV.umf.route !== route) out.push({ id: "u", art: "umfahrung", nr: "U", label: "Umfahrung ohne Gravel", route: GRV.umf.route });
    return out;
  }
  function renderAltMap() {
    if (!map || !map.getSource("rt-alt") || !isOpen) return;
    altMarkers.forEach((m) => m.remove()); altMarkers = [];
    const opts = altOptions();
    map.getSource("rt-alt").setData({ type: "FeatureCollection", features: opts.map((o) => ({ type: "Feature", properties: { id: o.id, art: o.art }, geometry: { type: "LineString", coordinates: o.route.lon.map((x, i) => [x, o.route.lat[i]]) } })) });
    if (!window.maplibregl) return;
    for (const o of opts) {
      const ck = route.id + "|" + o.route.id;
      if (!ALTPOS.has(ck)) { const v = RT.vergleicheRouten(route, o.route); ALTPOS.set(ck, v && v.ab ? (v.ab.d0 + v.ab.d1) / 2 : o.route.L / 2); }
      const p = RT.at(o.route, ALTPOS.get(ck));
      const el = document.createElement("button");
      el.type = "button"; el.className = "rp-altpin " + o.art; el.textContent = o.nr; el.title = o.label + " – antippen zum Wählen";
      el.setAttribute("aria-label", o.label + " wählen");
      el.addEventListener("click", (ev) => { ev.stopPropagation(); waehleOption(o.id); });
      altMarkers.push(new maplibregl.Marker({ element: el }).setLngLat([p.lon, p.lat]).addTo(map));
    }
  }
  /** Eine graue Linie übernehmen (Variante, andere Route oder Umfahrung). */
  function waehleOption(id) {
    const o = altOptions().find((x) => x.id === id); if (!o) return;
    if (o.art === "variante") ST.variantWahl = id.slice(2);
    if (o.art === "alternative") ALT.chosen = id.slice(2);
    if (o.art === "umfahrung") GRV.umf.gewaehlt = true;
    if (o.art === "abfahrt") { waehleAbfahrt(id.slice(2)); return; }
    route = o.route; ST.activeRouteId = route.id;
    afterRoute(false);
    live(`«${o.label}» gewählt.`);
  }

  function viaLabel(i, n) { return i === 0 ? "A" : i === n - 1 && n > 1 ? "B" : String(i); }
  /** punkt-sofort-1.0 (V9.65.0): kleines Klopfen beim Setzen eines Punkts (iPhone: Schalter-Haptik von Safari, sonst Vibration; fehlt beides, bleibt der Ring). */
  let haptikEl = null;
  function haptik() {
    try {
      if (navigator.vibrate && !/iPhone|iPad/.test(navigator.userAgent)) { navigator.vibrate(14); return; }
      if (!haptikEl) {
        const l = document.createElement("label"), i = document.createElement("input");
        l.setAttribute("aria-hidden", "true"); l.style.display = "none"; i.type = "checkbox"; i.setAttribute("switch", ""); l.appendChild(i);
        document.head.appendChild(l); haptikEl = l;
      }
      haptikEl.click();
    } catch (x) { /* keine Rückmeldung möglich: der Ring zeigt es trotzdem */ }
  }
  function renderMarkers() {
    if (!map || !window.maplibregl || !isOpen) return;
    markers.forEach((m) => m.remove()); markers = [];
    const puls = ST.puls; ST.puls = null;
    ST.vias.forEach((p, i) => {
      const el = document.createElement("div");
      const n = ST.vias.length, lab = viaLabel(i, n);
      el.className = "rp-pin" + (i === 0 ? " a" : i === n - 1 && n > 1 ? " b" : "") + (puls === i ? " neu" : "");
      el.textContent = lab;
      el.setAttribute("role", "img"); el.setAttribute("aria-label", i === 0 ? "Start" : i === n - 1 ? "Ziel" : "Zwischenziel " + i);
      const m = new maplibregl.Marker({ element: el, draggable: true }).setLngLat(p).addTo(map);
      m.on("dragend", () => { const ll = m.getLngLat(); const v = ST.vias.slice(); v[i] = [+ll.lng.toFixed(6), +ll.lat.toFixed(6)]; setVias(v, "verschoben", { puls: i }); });
      el.addEventListener("click", (ev) => { ev.stopPropagation(); });
      markers.push(m);
    });
    // teilen-4.0 (V9.71.0): keine Ringe mehr für automatisch gesetzte Zwischenpunkte – sie lagen oft neben der Strecke und sagten nichts (Video 6.12.2026)
  }
  function renderCursorMap() {
    if (!map || !map.getSource("rt-cur") || !isOpen) return;
    const d = ST.cursorDistance_m;
    if (!route || d == null) { map.getSource("rt-cur").setData({ type: "FeatureCollection", features: [] }); return; }
    const a = RT.at(route, d);
    map.getSource("rt-cur").setData({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [a.lon, a.lat] } });
  }

  /* ---------------- Interaktion Karte ---------------- */
  function mapClick(e) {
    if (!active()) return false;
    if (window.TRUI && window.TRUI.wantsMapClick && window.TRUI.wantsMapClick()) { window.TRUI.mapClick([+e.lngLat.lng.toFixed(6), +e.lngLat.lat.toFixed(6)]); return true; }
    if (window.TRUI && window.TRUI.kartenKlick && window.TRUI.kartenKlick(e)) return true;          // trainingsroute-1.2: Vorschlagslinie antippen = markieren
    // Route antippen = Position im Profil (immer, auch im Punkt-Modus); daneben tippen = Punkt setzen (im Punkt-Modus)
    if (route) {
      const box = [[e.point.x - 14, e.point.y - 14], [e.point.x + 14, e.point.y + 14]];
      const own = map.queryRenderedFeatures(box, { layers: ["rt-hit"] });
      const alt = own.length ? [] : map.queryRenderedFeatures(box, { layers: ["rt-alt-hit"] });
      if (alt.length && alt[0].properties && alt[0].properties.id) { waehleOption(alt[0].properties.id); return true; }
      const f = own;
      if (f.length) { const p = RT.project(route, e.lngLat.lng, e.lngLat.lat, { near_d: ST.cursorDistance_m }); if (p) { setCursor(p.d, "karte"); gravelBei(p.d); return true; } }
    }
    if (ST.addMode || ST.vias.length < 2) { addPoint([+e.lngLat.lng.toFixed(6), +e.lngLat.lat.toFixed(6)], null, takeRole()); return true; }
    if (route) setCursor(null, "karte");
    return true;
  }
  /** wegpunkte-1.0: erster Punkt = Start, zweiter = Ziel; jeder weitere wird als Zwischenziel dort eingefügt, wo er den
   *  kleinsten Umweg macht – Start und Ziel bleiben fest. role: "auto" | "start" | "ziel" | "via". */
  function addPoint(ll, name, role) {
    const v = ST.vias.slice();
    role = role || "auto";
    let i, why;
    if (role === "start" && v.length) { const nm = par("names"); v[0] = ll; nm[0] = name || null; ST.names = nm; i = 0; why = "Start gesetzt"; }
    else if (role === "ziel" && v.length >= 2) { const nm = par("names"); v[v.length - 1] = ll; nm[v.length - 1] = name || null; ST.names = nm; i = v.length - 1; why = "Ziel gesetzt"; }
    else if (v.length < 2 || role === "ziel") { einfuegen(v, v.length, ll, name); i = v.length - 1; why = v.length === 1 ? "Start gesetzt" : "Ziel gesetzt"; }
    else {
      // wegpunkte-1.1: zwischen die beiden Punkte, zwischen denen die neue Stelle auf der bestehenden Linie liegt; keine Obergrenze
      const lin = route && !ST.busy && route.vias && route.vias.length === v.length ? route : null;
      i = RT.einfuegeIndex(v, ll, lin); einfuegen(v, i, ll, name); why = "Zwischenziel eingefügt";
    }
    // Punkt-Modus bleibt an (V5.8): weitere Punkte einfach antippen; «Punkte: aus» zum reinen Ansehen
    setVias(v, why, { fit: v.length === 2, puls: i });
    const n = v.length;
    live(why === "Zwischenziel eingefügt" ? `Zwischenziel ${i} zwischen ${viaLabel(i - 1, n)} und ${viaLabel(i + 1, n)} eingefügt; Start und Ziel bleiben.` : why + ".");
  }
  /** Rolle des nächsten Punkts (Karte oder Suche): automatisch, Start, Ziel oder Zwischenziel; gilt einmal, dann wieder automatisch. */
  function takeRole() { const sel = $("rp-qrole"), r = sel ? sel.value : "auto"; if (sel && r !== "auto") sel.value = "auto"; return r; }
  function setAddMode(on) {
    ST.addMode = on;
    const viaMode = ST.vias.length >= 2;
    $("rp-add").setAttribute("aria-pressed", String(on));
    $("rp-add").textContent = on ? (viaMode ? "＋ Punkte: an" : "＋ Punkt: tippen") : viaMode ? "＋ Punkte: aus" : "＋ Punkt";
    $("rp-add").title = on ? "Tippen in die Karte setzt Punkte (beliebig viele, sie kommen zwischen die passenden Nachbarn). Antippen schaltet aus." : "Punkte setzen einschalten";
    $("rp-add").classList.toggle("on", on);
    if (map) map.getCanvas().style.cursor = on ? "crosshair" : "";
    renderSub();
  }
  function setVias(v, why, opt) {
    history.push({ vias: ST.vias.slice(), names: par("names"), pausen: par("pausen"), handNach: par("handNach") }); if (history.length > 60) history.shift();
    ST.vias = v;
    ST.names = (ST.names || []).slice(0, v.length); ST.pausen = (ST.pausen || []).slice(0, v.length); ST.handNach = (ST.handNach || []).slice(0, v.length);
    if (!opt || !opt.keepCursor) ST.cursorDistance_m = null;
    clearSel(true);
    renderVias();
    setAddMode(ST.addMode);              // Knopf «＋ Punkt» / «＋ Zwischenziel» nachführen
    if (opt && opt.puls != null) { ST.puls = opt.puls; haptik(); }
    renderMarkers();                     // punkt-sofort-1.0: der Pin steht gleich, nicht erst nach der Berechnung
    reroute(opt && opt.fit);
  }

  /* ---------------- Routing ---------------- */
  /** Alle Abschnitte mit einem Profil routen (Cache je Abschnitt). Wirft {i, e, n, ok} mit dem ersten fehlerhaften Abschnitt. */
  /** Ein Abschnitt über das gemeinsame Zwischenlager (gleiche Anfrage nur einmal), auch für die Hälften beim automatischen Teilen. */
  async function legHolen(ep, eng, a, b, opt) {
    const key = [ep, eng.engine, JSON.stringify(eng.params), a.join(","), b.join(","), (opt && opt.alt) || 0, (opt && opt.nogos) || ""].join("|");
    if (!CACHE.has(key)) CACHE.set(key, RT.fetchLeg(BF, ep, eng, a, b, opt));
    try { return await CACHE.get(key); } catch (e) { CACHE.delete(key); throw e; }
  }
  /** teilen-2.0: gelungene Teilungen merken (je Abschnitt, Rad oder zu Fuss, 14 Tage, nur im Gerät). */
  const merkerGruppe = () => sportDef().art;
  const merkerLesen = (a, b) => RT.merkerLesen(S.get("teilmerker", {}), RT.merkerSchluessel(a, b, merkerGruppe()), Date.now());
  function merkerSchreiben(a, b, k) { try { S.set("teilmerker", RT.merkerSchreiben(S.get("teilmerker", {}), RT.merkerSchluessel(a, b, merkerGruppe()), k, Date.now())); } catch (e) { /* Merken ist nur eine Hilfe */ } }
  /** teilen-1.0/2.0: Kandidaten für den Zwischenpunkt nach Eignung: Gemerktes zuerst, dann Stellen auf DEINEN Spuren (Wegnetz, das der Server kennt), Pässe, die zur
   *  geplanten Zeit nicht üblicherweise gesperrt sind, und die Mitte der Luftlinie (RPASS.teilKandidaten, RSP.netzPunkte). */
  async function teilKandidaten(a, b) {
    const P = window.RPASS; if (!P) return [];
    const gemerkt = merkerLesen(a, b);
    let netz = [];
    try { if (spurenAn() && C.D) netz = window.RSP.netzPunkte(C.D.activities, ST.sport, a, b); } catch (e) { netz = []; }
    const k = P.teilKandidaten(a, b, new Date(ST.startUnix * 1000).getMonth() + 1, { mitPaessen: sportDef().art === "rad", netz });
    await Promise.all(k.map(async (x) => { if (x.art === "pass") { const ll = await passLage(P.nach(x.pass)); x.lon = ll[0]; x.lat = ll[1]; } }));
    return gemerkt.concat(k.filter((x) => gemerkt.every((g) => P.hav(g.lon, g.lat, x.lon, x.lat) >= 3000)));
  }
  /** teilen-3.0 (V9.70.0): auf dem Rad ab rund 120 km Luftlinie am Stück schafft der öffentliche Server es nicht (Video 6.12.2026: 300 km, nichts kam) –
   *  solche Abschnitte werden gleich geteilt gerechnet, statt erst bis zur Zeitgrenze zu warten. Zu Fuss und bei Handlinien gilt das nicht. */
  const VORAB_M = 120000;
  const sehrLang = (a, b) => sportDef().art === "rad" && RT.hav(a[0], a[1], b[0], b[1]) > VORAB_M;
  async function legsFor(ep, eng, vias, opt) {
    const legs = Array.from({ length: vias.length - 1 }, () => null), errs = [], hand = ((opt && opt.hand) || []).slice(), my = job;
    const teilenOk = !(opt && (opt.teilen === false || opt.alt || opt.nogos));
    /** Abschnitt i bei einem Zwischenpunkt teilen (Abschnitt oder null). Gemerkt wird nur, was in der fertigen Strecke steckt: gelang das Ganze nicht,
     *  bleibt auch eine gelungene Teilung eines Stücks davon ungemerkt. */
    const teilen = async (i) => {
      if (opt && opt.teilung) opt.teilung();
      const log = [];
      const t = await RT.teileStrecke((p, q) => legHolen(ep, eng, p, q, opt), teilKandidaten, vias[i], vias[i + 1], { aktiv: () => my === job, erfolg: (p, q, k) => log.push([p, q, k]), vorabLuft: VORAB_M });
      if (t) for (const [p, q, k] of log) if ((t.geteilt || []).some((g) => RT.hav(g.lon, g.lat, k.lon, k.lat) < 3000)) merkerSchreiben(p, q, k);
      return t;
    };
    await Promise.all(legs.map(async (_, i) => {
      if (hand[i]) { legs[i] = await handLegE(vias[i], vias[i + 1]); if (opt && opt.fort) opt.fort(); return; }        // hand-1.0: kein Routing, deine Linie
      const key = [ep, eng.engine, JSON.stringify(eng.params), vias[i].join(","), vias[i + 1].join(","), (opt && opt.alt) || 0, (opt && opt.nogos) || ""].join("|");
      // teilen-2.0: was hier schon einmal nur geteilt gelang, gleich geteilt rechnen – der aussichtslose Versuch am Stück würde bis zur Zeitgrenze (30 s) dauern
      let teilenVersucht = false;                       // wurde schon vollständig geteilt versucht, wird es nach einem Fehler am Stück nicht wiederholt
      if (teilenOk && my === job && !CACHE.has(key) && (merkerLesen(vias[i], vias[i + 1]).length || sehrLang(vias[i], vias[i + 1]))) {
        try {
          const t = await teilen(i);
          if (t) { CACHE.set(key, Promise.resolve(t)); legs[i] = t; if (opt && opt.fort) opt.fort(); return; }
          teilenVersucht = true;
        } catch (e0) { if (!(e0 && e0.kind === "veraltet")) teilenVersucht = true; /* gemerkter Punkt geht nicht mehr: weiter wie sonst (am Stück) */ }
      }
      for (let versuch = 0; versuch < 2; versuch++) {
        try {
          if (!CACHE.has(key)) CACHE.set(key, RT.fetchLeg(BF, ep, eng, vias[i], vias[i + 1], opt));
          legs[i] = await CACHE.get(key);
          if (opt && opt.fort) opt.fort();
          return;
        } catch (e) {
          CACHE.delete(key);
          if (e && e.kind === "veraltet" && my === job && versuch === 0) continue;     // eine ältere Berechnung wurde verworfen, diese hier gilt noch: noch einmal
          if (RT.zuLangFehler(e) && my === job && teilenOk && !teilenVersucht) {       // teilen-1.0: zu lang für den Server → bei einem Zwischenpunkt teilen
            try {
              const t = await teilen(i);
              if (t) { CACHE.set(key, Promise.resolve(t)); legs[i] = t; if (opt && opt.fort) opt.fort(); return; }
            } catch (e2) {
              if (e2 && e2.kind === "veraltet" && my === job && versuch === 0) continue;
            }
          }
          // kein-weg-1.0 (V9.71.0): meldet der Server «kein Wegnetz hier» (Berge ohne Weg), wird DIESER Abschnitt als gerade Linie gezeichnet und im Hinweis genannt;
          // alle anderen Fehler (zu lang, Dienst gestört, kein Netz) bleiben Fehler. Der nächste Versuch routet wieder.
          if (opt && opt.ersatz && my === job && RT.keinWegFehler(e)) {
            try { const l = await handLegE(vias[i], vias[i + 1]); l.ersatz = true; legs[i] = l; hand[i] = true; if (opt.fort) opt.fort(); return; } catch (e3) { /* Linie nicht möglich: der Fehler bleibt */ }
          }
          errs.push({ i, e }); return;
        }
      }
    }));
    if (errs.length) { errs.sort((a, b) => a.i - b.i); throw { i: errs[0].i, e: errs[0].e, n: errs.length, ok: legs.map((l) => !!l) }; }
    if (hand.some(Boolean)) verbindeHand(legs, hand);
    return legs;
  }
  /** Höhen für eine Linie ohne Wegnetz aus dem Höhenmodell (Mapzen/AWS Terrain Tiles); fehlende bleiben leer. */
  async function fillEle(leg) {
    const ll = leg.coords.map((c) => [c[0], c[1]]);
    let e = null; try { e = await C.elevations(ll); } catch (x) { e = null; }
    leg.coords.forEach((c, i) => { c[2] = e && isNum(e[i]) ? e[i] : null; });
    leg.hoehe_ok = !!e && e.filter(isNum).length >= ll.length * 0.8;
    return leg;
  }
  /** eigene-spuren-1.0: wo sonst eine gerade Linie käme, einer eigenen Spur folgen – nur wenn eingeschaltet (Mehr), nur wenn eine Spur der
   *  passenden Sportart bei beiden Punkten höchstens 30 m daneben liegt und kein grosser Umweg ist. Rechnet im Gerät, sendet nichts. */
  const spurenAn = () => S.get("spuren", true) !== false && !!window.RSP;
  const SPCACHE = new Map();
  function spurFolgen(a, b) {
    if (!spurenAn() || !C.D) return null;
    const key = [ST.sport, a.join(","), b.join(",")].join("|");
    if (!SPCACHE.has(key)) SPCACHE.set(key, window.RSP.folge(a, b, window.RSP.kandidaten(C.D.activities, ST.sport, [a, b])));
    return SPCACHE.get(key);
  }
  function handLegE(a, b) {
    const sp = spurFolgen(a, b), ok = !!(sp && sp.ok);
    const key = ["hand", ok ? "spur:" + ST.sport + ":" + sp.spur.id + ":" + Math.round(sp.len) : "gerade", a.join(","), b.join(",")].join("|");
    if (!CACHE.has(key)) CACHE.set(key, fillEle(ok ? window.RSP.leg(a, b, sp) : RT.handLeg([a, b])));
    return CACHE.get(key).then((l) => JSON.parse(JSON.stringify(l)));
  }
  /** Ein Abschnitt von Hand beginnt dort, wo der geroutete davor aufhört (BRouter schiebt Punkte auf den Weg), und endet dort,
   *  wo der nächste beginnt – das kurze Stück zum Wegpunkt gehört zur Linie von Hand (keine Lücke, kein «unvollständig»). */
  function verbindeHand(legs, hand) {
    for (let i = 0; i < legs.length; i++) {
      if (!hand[i] || !legs[i]) continue;
      const L = legs[i], c = L.coords;
      const prev = i > 0 && !hand[i - 1] ? legs[i - 1] : null, next = i < legs.length - 1 && !hand[i + 1] ? legs[i + 1] : null;
      if (prev) { const p = prev.coords[prev.coords.length - 1]; if (RT.hav(p[0], p[1], c[0][0], c[0][1]) > 0.5) { c.unshift([p[0], p[1], p[2]]); L.edges.forEach((e) => { e.i0 = e.i0 === 0 ? 0 : e.i0 + 1; e.i1 += 1; }); } }
      if (next) { const q = next.coords[0], z = c[c.length - 1]; if (RT.hav(q[0], q[1], z[0], z[1]) > 0.5) { c.push([q[0], q[1], q[2]]); L.edges[L.edges.length - 1].i1 = c.length - 1; } }
    }
  }
  /** Eigenes Rennradprofil (brouter/rennrad-asphalt.brf) beim Server hinterlegen – einmal je Endpunkt, ID 6 h wiederverwendet.
   *  Nimmt der Server es nicht an, gilt das Standardprofil fastbike (mit Hinweis). Gesendet wird nur der Profiltext. */
  async function profilId(sport, ep, neu) {
    const def = RT.SPORTS[sport]; if (!def || !def.profil) return null;
    if (!neu && PROF.ep === ep && PROF.fehler) return null;
    if (!neu && PROF.ep === ep && PROF.id) return PROF.id;
    const saved = S.get("profil", null);
    if (!neu && saved && saved.ep === ep && saved.v === RT.VERSIONS.gravel && saved.id && Date.now() - saved.t < 6 * 3600e3) { PROF = { ep, id: saved.id }; return saved.id; }
    if (!neu && PROF.ep === ep && PROF.busy) return PROF.busy;
    const p = (async () => {
      const res = await fetch("brouter/" + def.profil + ".brf", { cache: "no-cache" });
      if (!res.ok) throw new Error("Profildatei nicht gefunden (HTTP " + res.status + ")");
      const id = await RT.uploadProfile(window.fetch.bind(window), ep, await res.text());
      PROF = { ep, id }; S.set("profil", { ep, id, v: RT.VERSIONS.gravel, t: Date.now() });
      return id;
    })().catch((e) => { PROF = { ep, id: null, fehler: (e && (e.detail || e.message)) || String(e) }; return null; });
    PROF = { ep, id: null, busy: p };
    return p;
  }
  /** Rennrad (varianten-3.0): alle drei Varianten mit dem eigenen Profil; fehlt es beim Server, einmal neu hinterlegen, sonst fastbike. */
  async function routeVarianten(ep, vias, hand, fort, teilung) {
    const vs = RT.VARIANTEN[ST.sport].filter((v) => v.k !== "ruhig");
    // schnell-1.0 (V9.65.0): «Am ruhigsten» wird erst nach der Anzeige nachgerechnet (ruhigNachrechnen); fehlt sie, gelten die anderen beiden wie bisher
    const run = async (pid) => {
      const res = await Promise.allSettled(vs.map(async (v) => {
        const e = RT.engineVariant(ST.sport, ST.opts, v.k); if (pid) e.engine = pid;
        return { k: v.k, label: v.label, eng: e, legs: await legsFor(ep, e, vias, { hand, fort, teilung, ersatz: true }) };
      }));
      const bad = res.find((r) => r.status === "rejected");
      if (bad) throw bad.reason;
      return res.map((r) => r.value);
    };
    let pid = await profilId(ST.sport, ep);
    try { return await run(pid); }
    catch (f) {
      if (!pid || !f.e || !(f.e.status >= 500) || RT.zuLangFehler(f.e)) throw f;     // teilen-1.0: «zu lang» ist kein Profilfehler
      pid = await profilId(ST.sport, ep, true);
      if (pid) { try { return await run(pid); } catch (f2) { if (!(f2.e && f2.e.status >= 500)) throw f2; } }
      PROF = { ep, id: null, fehler: "Der Server kennt das hinterlegte Rennradprofil nicht" };
      return run(null);
    }
  }
  async function reroute(fit) {
    const my = ++job;
    if (BF && BF.leere) BF.leere();                 // schnell-1.0: noch nicht gestartete Anfragen der vorigen Berechnung fallen weg
    ST.error = null; ST.legsOk = null; ST.wegende = null; ST.luecken = []; ST.fertig = false;
    route = null; sim = null; climbs = null; pieces = []; field = null; ST.wetter = { status: consent().wetter ? "warte" : "aus", msg: "" };
    ALT = { key: null, busy: false, list: null, chosen: null }; GRV = { key: null, ok: false, busy: false, umf: null, sel: null, offen: false }; ALTPOS.clear();
    if (MTB.key !== sigOf()) MTB = { key: null, busy: false, list: null, chosen: null, fehler: null };
    if (ST.vias.length < 2) { ST.busy = false; VAR = { key: null, rows: null, wahl: null }; renderAll(); return; }
    if (!ST.manual && PS.buendelOffen(consent())) { ST.busy = false; VAR = { key: null, rows: null, wahl: null }; showConsent(); renderAll(); return; }   // planer-schlank: einmal gebündelt fragen
    if (ST.sport === "skitour" && !ST.manual) { VAR = { key: null, rows: null, wahl: null }; await buildSkitour(my, fit); return; }
    if (drawn()) { VAR = { key: null, rows: null, wahl: null }; await buildDrawnRoute(my); return; }
    const c = consent();
    if (!c.routing) { ST.busy = false; showConsent(); renderAll(); return; }
    const ep = S.get("endpoint", RT.ENDPOINT), vias = ST.vias.slice(), vs = RT.VARIANTEN[ST.sport], hand = par("handNach").slice(0, vias.length - 1);
    ST.busy = true;
    const gesamt = (vias.length - 1) * (vs ? vs.filter((v) => v.k !== "ruhig").length : 1); let fertig = 0;
    const kopfTxt = `Route wird berechnet … (${vias.length - 1} Abschnitt${vias.length > 2 ? "e" : ""}, ${esc(sportDef().label)}${vs ? ", direkteste und velofreundliche Variante" : ""}${hand.some(Boolean) ? ", Abschnitte von Hand ohne Routing" : ""})`;
    renderStatus(kopfTxt); renderMap();                 // punkt-sofort-1.0: gestrichelte Linie zwischen den Punkten, bis die Route da ist
    let geteilt = 0;
    const zeige = () => { if (my === job && ST.busy) renderStatus(`${kopfTxt}<br><small> ${fertig} von ${gesamt} Teilstrecken fertig${geteilt ? " · eine lange Strecke wird geteilt, weil der Server sie nicht am Stück schafft" : ""}</small>`); };
    const fort = () => { fertig = Math.min(gesamt, fertig + 1); zeige(); };
    const teilung = () => { geteilt++; zeige(); };
    let res;
    try { res = vs ? await routeVarianten(ep, vias, hand, fort, teilung) : [{ k: null, label: null, eng: RT.engineFor(ST.sport, ST.opts), legs: await legsFor(ep, RT.engineFor(ST.sport, ST.opts), vias, { ersatz: true, hand, fort, teilung }) }];
      // mtb-anstieg-1.0: Anstiege über Pfade, die man schieben oder tragen müsste, nach Möglichkeit umfahren (Fehler hier ändern die Route nicht)
      if (!vs && ST.sport === "mtb" && ("trail" in ST.opts ? ST.opts.trail : true)) { try { await mtbKorrigieren(res[0], ep, vias, hand, my); } catch (e) { console.error(e); } }
    }
    catch (f) {
      if (my !== job) return;
      ST.busy = false;
      const e0 = f && f.e ? f : { i: 0, e: f, n: 1, ok: [] };
      ST.error = { abschnitt: e0.i, text: (e0.e && e0.e.message) || String(e0.e), detail: (e0.e && e0.e.detail) || "", kind: (e0.e && e0.e.kind) || "", n: e0.n };
      ST.legsOk = e0.ok;
      VAR = { key: null, rows: null, wahl: null };
      renderAll();
      // wegende-1.0: zu Fuss kein Weg bis zum Punkt → Wegende auf der Luftlinie suchen (höchstens 4 Anfragen), dann Hinweis
      if (sportDef().art === "fuss" && /mapped|no track|island/i.test(ST.error.detail + " " + ST.error.text)) sucheWegende(my, ep, vias, hand, e0.i);
      return;
    }
    if (my !== job) return;
    ST.busy = false;
    const meta = { sport: ST.sport, prov: { endpoint: ep.replace(/^https?:\/\//, ""), abgerufen: new Date().toISOString() } };
    try {
      const inp = effortInput();
      const rows = res.map((x) => {
        const r = RT.buildRoute(x.legs, vias, Object.assign({}, meta, { engine: x.eng.engine }));
        if (x.k) r.variante = x.k;
        if (x.mtbKorrektur) r.mtbKorrektur = x.mtbKorrektur;
        const sv = RT.eta(r, inp), sh = RT.wayShare(r), g = RT.gravelAbschnitte(r);
        return { k: x.k, label: x.label, eng: x.eng, route: r, t: sv.unzureichend ? null : sv.moving_s, L: r.L, up: r.profile.up, gravel_m: g.gravel_m, haupt_pct: sh.haupt_pct, strasse_pct: sh.strasse_pct, verkehr_pct: sh.verkehr_pct, radweg_pct: sh.radweg_pct };
      });
      if (vs) {
        const auto = RT.waehleVariante(rows, toleranz());
        const wahl = ST.variantWahl && ST.variantWahl !== "auto" && rows.some((r) => r.k === ST.variantWahl) ? ST.variantWahl : auto.k;
        VAR = { key: sigOf(), rows, wahl, auto };
        route = rows.find((r) => r.k === wahl).route;
        for (const r of rows) r.doppelt = r.route !== route && (auto.gleich || RT.istDoppelt(route, r.route));   // gleiche Wege nicht doppelt grau zeigen
        const rq = rows.find((r) => r.k === "ruhig"), rv = rows.find((r) => r.k === "velo");
        if (rq && rv && rq.route !== route && !rq.doppelt && RT.istDoppelt(rq.route, rv.route)) rq.doppelt = "velo";
      } else { VAR = { key: null, rows: null, wahl: null }; route = rows[0].route; }
    } catch (e) { ST.error = { text: "Antwort konnte nicht verarbeitet werden.", detail: String(e.message || e) }; renderAll(); return; }
    if (route.unvollstaendig) { ST.error = { text: `Ein Zwischenziel liegt neben dem Wegnetz (Sprung ${fmt(route.gapMax)} m). Punkt näher an einen Weg setzen.` }; route = null; renderAll(); return; }
    // zu Fuss (wegende-1.0): Punkte neben dem Wegnetz sind kein Fehler – die Lücke wird gezeigt und kann von Hand geschlossen werden
    const far = sportDef().art === "fuss" ? -1 : route.vias.findIndex((v, i) => v.snap_m > SNAP_ERR && !istHand(i) && !istHand(i - 1));
    if (far >= 0) {
      ST.error = { abschnitt: Math.max(0, far - 1), punkt: far, text: `Punkt ${viaLabel(far, ST.vias.length)} liegt ${km(route.vias[far].snap_m)} km vom nächsten erlaubten Weg entfernt. Punkt näher an einen Weg setzen.` };
      route = null; renderAll(); return;
    }
    ST.activeRouteId = route.id;
    ST.luecken = sportDef().art === "fuss" ? RT.luecken(route, SNAP_WARN).filter((x) => !istHand(x.i) && !istHand(x.i - 1)) : [];
    afterRoute(fit === true);
    if (vs && VAR.rows) ruhigNachrechnen(my, ep, vias, hand, meta);
  }
  /** schnell-1.0: die «ruhigste» Variante kommt nach der Anzeige dazu (Tabelle und graue Linie ergänzen sich); scheitert sie, bleibt alles wie es ist. */
  async function ruhigNachrechnen(my, ep, vias, hand, meta) {
    const v = RT.VARIANTEN[ST.sport].find((x) => x.k === "ruhig"); if (!v || !VAR.rows) return;
    const sig = sigOf();
    try {
      const e = RT.engineVariant(ST.sport, ST.opts, v.k); if (PROF.id && RT.SPORTS[ST.sport].profil) e.engine = PROF.id;
      const legs = await legsFor(ep, e, vias, { hand });
      if (my !== job || sigOf() !== sig || !VAR.rows || VAR.key !== sig) return;
      const r = RT.buildRoute(legs, vias, Object.assign({}, meta, { engine: e.engine })); r.variante = v.k;
      const inp = effortInput(), sv = RT.eta(r, inp), sh = RT.wayShare(r), g = RT.gravelAbschnitte(r);
      const row = { k: v.k, label: v.label, eng: e, route: r, t: sv.unzureichend ? null : sv.moving_s, L: r.L, up: r.profile.up, gravel_m: g.gravel_m, haupt_pct: sh.haupt_pct, strasse_pct: sh.strasse_pct, verkehr_pct: sh.verkehr_pct, radweg_pct: sh.radweg_pct };
      const cur = VAR.rows.find((x) => x.route === route) || VAR.rows[0];
      row.doppelt = route !== r && RT.istDoppelt(route, r);
      const rv = VAR.rows.find((x) => x.k === "velo");
      if (rv && route !== r && !row.doppelt && RT.istDoppelt(r, rv.route)) row.doppelt = "velo";
      VAR.rows.push(row);
      if (cur) renderVar(); renderAltMap();
    } catch (x) { /* ohne die ruhigste Variante geht alles weiter */ }
  }
  /** Skitour (skiroute-1.0): je Abschnitt Skitourenroute von swisstopo/SAC, wenn es eine in der Nähe gibt und du zugestimmt
   *  hast; sonst und auf deinen Wunsch («von Hand») die gerade Linie zwischen deinen Punkten. Grund je Abschnitt sichtbar. */
  async function buildSkitour(my, fit) {
    const vias = ST.vias.slice(), hand = par("handNach");
    ST.busy = true; renderStatus(consent().skirouten ? "Skitourenrouten werden geladen und die Linie wird aufgebaut …" : "Höhen für die gezeichnete Linie werden geladen …");
    let netz = null;
    if (consent().skirouten) {
      try { netz = await skiNetzFuer(vias); } catch (e) { SKI = { status: "fehler", msg: String(e.message || e), key: null, netz: null }; }
    } else SKI = { status: "aus", key: null, netz: null, msg: "" };
    if (my !== job) return;
    const legs = [], info = [];
    for (let i = 0; i < vias.length - 1; i++) {
      const a = vias[i], b = vias[i + 1];
      const pf = !hand[i] && netz && !netz.leer ? RT.skiPfad(netz, a, b) : null;
      const sp = pf && pf.ok ? null : spurFolgen(a, b), spOk = !!(sp && sp.ok);     // eigene-spuren-1.0: nur wo keine Skitourenroute trägt
      legs.push(pf && pf.ok ? RT.skiLeg(a, b, pf) : spOk ? window.RSP.leg(a, b, sp) : RT.handLeg([a, b]));
      info.push({ i, ski: !!(pf && pf.ok), spur: spOk ? sp.spur : null, namen: pf && pf.ok ? pf.namen : [], len: pf && pf.ok ? pf.len : spOk ? sp.len : null,
        grund: hand[i] ? "von dir auf «von Hand» gestellt" : !consent().skirouten ? "ohne Zustimmung zu den Skitourenrouten: von Hand"
          : SKI.status === "fehler" ? "Skitourenrouten nicht erreichbar: von Hand" : !netz || netz.leer ? "keine Skitourenroute im Ausschnitt: von Hand" : pf && !pf.ok ? pf.grund + ": von Hand" : "" });
    }
    await Promise.all(legs.map(fillEle));
    if (my !== job) return;
    ST.busy = false;
    const ski = info.some((x) => x.ski), eig = info.some((x) => x.spur);
    route = RT.buildRoute(legs, vias, { sport: "skitour", prov: { routing: ski ? "Skitourenrouten swisstopo/SAC" + (eig ? ", eigenen Spuren" : "") + " und von Hand" : eig ? "eigene Spuren und von Hand (kein Routing)" : "von Hand gezeichnet (kein Routing)",
      osm: ski ? "Skitourenrouten: swisstopo, erstellt mit dem SAC" + (eig ? "; eigene Aufzeichnungen" : "") : eig ? "eigene Aufzeichnungen (Garmin)" : "–" } });
    route.skiInfo = info;
    if (legs.some((l) => !l.hoehe_ok)) route.hoehe_fehlt = true;
    ST.activeRouteId = route.id;
    afterRoute(fit === true);
  }
  /** Skitourenrouten im Rechteck um die Punkte (identify, LV95, je Seite 50 Objekte, höchstens 4 Seiten); je Rechteck einmal. */
  async function skiNetzFuer(vias) {
    const bb = RT.skiBbox(vias, 1500), key = bb.map((v) => Math.round(v / 500)).join(",");
    if (SKINETZ.has(key)) { const n = await SKINETZ.get(key); SKI = { status: n.leer ? "leer" : "ok", key, netz: n, msg: "", n: n.features.length }; return n; }
    SKI = { status: "laedt", key, netz: null, msg: "" };
    const p = (async () => {
      const seen = new Map();
      for (let page = 0; page < 4; page++) {
        const js = await C.getJSON(RT.skiIdentifyUrl(bb, page * 50, S.get("skiurl", RT.SKI_IDENTIFY)));
        const res = (js && js.results) || [];
        for (const f of RT.skiFeatures(js)) if (!seen.has(f.id)) seen.set(f.id, f);
        if (res.length < 50) break;
      }
      return RT.skiNetz([...seen.values()]);
    })();
    SKINETZ.set(key, p);
    try { const n = await p; SKI = { status: n.leer ? "leer" : "ok", key, netz: n, msg: "", n: n.features.length }; return n; }
    catch (e) { SKINETZ.delete(key); throw e; }
  }
  /** wegende-1.0: BRouter fand keinen Weg zum Punkt – Ersatzziele auf der Luftlinie (85/70/50/30 %), bis eines klappt. */
  async function sucheWegende(my, ep, vias, hand, i) {
    const eng = RT.engineFor(ST.sport, ST.opts), a = vias[i], b = vias[i + 1];
    ST.wegende = { status: "sucht", i }; renderStatus();
    for (const f of RT.WEGENDE_STUFEN) {
      const z = RT.zwischenPunkt(a, b, f);
      let leg = null;
      try { leg = await RT.fetchLeg(BF, ep, eng, a, z); } catch (e) { leg = null; }
      if (my !== job) return;
      if (leg) {
        const c = leg.coords[leg.coords.length - 1], gap = RT.hav(z[0], z[1], c[0], c[1]);
        if (gap <= 250) { ST.wegende = { status: "gefunden", i, weg: [+c[0].toFixed(6), +c[1].toFixed(6)], rest: RT.hav(c[0], c[1], b[0], b[1]), f }; renderStatus(); return; }
      }
    }
    ST.wegende = { status: "keins", i }; renderStatus();
  }
  async function buildDrawnRoute(my) {
    ST.busy = true; renderStatus("Höhen für die gezeichnete Linie werden geladen …");
    const dense = C.densifyLL(ST.vias, 20);
    let ele = null;
    try { ele = await C.elevations(dense); } catch (e) { ele = null; }
    if (my !== job) return;
    ST.busy = false;
    const ok = ele && ele.filter((v) => v != null).length > dense.length * 0.8;
    route = RT.buildDrawn(dense, ok ? ele : null, { sport: ST.sport });
    if (!ok) route.hoehe_fehlt = true;
    ST.activeRouteId = route.id;
    afterRoute(false);
  }
  function afterRoute(fit) {
    if (innerWidth <= 760 && ST.sheet === "min" && isOpen) { ST.sheet = "half"; applySheet(); }
    climbs = RT.climbs(route);
    recomputeSim();
    buildPieces();
    renderAll();
    renderMarkers();                    // teilen-1.0: automatische Zwischenpunkte
    if (fit) fitRoute();
    maybeWeather();
    maybeHang();
  }
  /** hangneigung-1.0: Höhenraster (Zoom 14, bei sehr langen Touren 13) für das Rechteck um die Linie laden und je 20 m die
   *  Geländeneigung rechnen – bei Skitouren und im Winter zu Fuss. */
  async function maybeHang() {
    if (!route || !(ST.sport === "skitour" || winterFuss())) { HANG = { key: null, status: "aus", H: null }; return; }
    const r = route, key = r.id;
    if (HANG.key === key && HANG.status !== "fehler") return;
    HANG = { key, status: "laedt", H: null };
    if (ST.activeAnalysisTab === "hang") renderLegend();
    const lo0 = Math.min(...r.lon) - 0.001, lo1 = Math.max(...r.lon) + 0.001, la0 = Math.min(...r.lat) - 0.001, la1 = Math.max(...r.lat) + 0.001;
    let z = 14, tiles = RT.demKacheln(lo0, la0, lo1, la1, z);
    if (tiles.length > 90) { z = 13; tiles = RT.demKacheln(lo0, la0, lo1, la1, z); }
    if (tiles.length > 120 || !C.demTile) { HANG = { key, status: "fehler", H: null }; renderWinter(); return; }
    const data = new Map();
    await Promise.all(tiles.map(async (t) => { try { const d = await C.demTile(t.z, t.x, t.y); if (d) data.set(t.x + "/" + t.y, d); } catch (e) { /* fehlt: unbekannt */ } }));
    if (!route || route.id !== key) return;
    if (!data.size) { HANG = { key, status: "fehler", H: null }; renderWinter(); if (ST.activeAnalysisTab === "hang") renderLegend(); return; }
    HANG = { key, status: "ok", H: RT.hangProfil(route, RT.demSampler(data, z)), z, kacheln: data.size, fehlen: tiles.length - data.size };
    renderWinter();
    if (ST.activeAnalysisTab === "hang") { buildPieces(); renderMap(); drawChart(); renderLegend(); }
  }
  function recomputeSim() {
    if (!route) { sim = null; return; }
    const inp = effortInput();
    sim = field ? RT.etaWithWeather(route, inp, field) : RT.eta(route, inp);
  }
  /** Eingabe für die Zeitprognose einer Sportart (auch für Trainingsvorschläge, ohne den Planer zu verändern). */
  function inputFor(sport, mode, value) {
    const def = RT.SPORTS[sport] || sportDef(), B = RT.RAD[def.rad || "rennrad"];
    const rad = S.get("rad", {});
    const w = C.weights ? C.weights() : [];
    const rider = isNum(rad.fahrer) ? rad.fahrer : (w.length ? w[w.length - 1].kg : 75);
    const bikeKg = isNum(rad["kg_" + def.rad]) ? rad["kg_" + def.rad] : B.kg;
    const cda = isNum(rad["cda_" + def.rad]) ? rad["cda_" + def.rad] : B.cda;
    return { mode, value, kal: kal(), start_unix: ST.startUnix, rad: { m: rider + bikeKg, cda, rider, bikeKg }, korrektur: S.get("korrektur", true), pausen: [] };
  }
  function effortInput() {
    const inp = inputFor(ST.sport, ST.effortMode, ST.effortValue);
    inp.pausen = pausenList();
    // V5.7: geplantes Workout aktiv (Smart Training Routes) → Leistung bzw. Tempo je Workout-Schritt
    const tp = window.TRUI && window.TRUI.planFor ? window.TRUI.planFor(ST.sport, ST.effortMode, ST.effortValue) : null;
    if (tp) inp.plan = tp;
    return inp;
  }
  function buildPieces() {
    const tab = ST.activeAnalysisTab;
    if (!route) { pieces = []; stats = []; return; }
    if (tab === "anstiege") {
      pieces = [];
      let last = 0;
      const all = climbs.up.map((c) => ({ ...c, kind: "up" })).concat(climbs.down.map((c) => ({ ...c, kind: "down" }))).sort((a, b) => a.d0 - b.d0);
      for (const c of all) {
        if (c.d0 > last) pieces.push({ id: "f" + pieces.length, d0: last, d1: c.d0, cat: "flach", color: cv("rp-anstieg-flach") });
        pieces.push({ id: c.id, d0: c.d0, d1: c.d1, cat: c.kind, color: cv(c.kind === "up" ? "rp-anstieg-auf" : "rp-anstieg-ab") });
        last = c.d1;
      }
      if (last < route.L) pieces.push({ id: "f" + pieces.length, d0: last, d1: route.L, cat: "flach", color: cv("rp-anstieg-flach") });
      stats = [];
      return;
    }
    if (TABS[tab].netz && route.gezeichnet && !(tab === "wegart" && route.quellen && route.quellen.ski > 0)) { pieces = [{ id: tab + ":0", d0: 0, d1: route.L, cat: "unbekannt" }]; stats = RT.stats(pieces, route.L); return; }
    pieces = RT.pieces(route, tab, catOfStep(tab));
    stats = RT.stats(pieces, route.L);
  }

  /* ---------------- Auswahl (ein Modell für Karte, Profil, Listen) ---------------- */
  function clearSel(silent) {
    const had = ST.selectedSegmentIds.size > 0;
    ST.selectedSegmentIds = new Set(); ST.selectedCat = null; ST.selectedClimb = null;
    if (!silent) { renderMap(); drawChart(); renderLegend(); if (had) live("Auswahl aufgehoben."); }
  }
  function selectCat(cat) {
    if (ST.selectedCat === cat) { clearSel(); return; }
    ST.selectedCat = cat; ST.selectedClimb = null;
    ST.selectedSegmentIds = new Set(pieces.filter((p) => p.cat === cat).map((p) => p.id));
    renderMap(); drawChart(); renderLegend();
    const st = stats.find((s) => s.cat === cat), defs = (TABS[ST.activeAnalysisTab].cats || (() => ({})))();
    live(`${(defs[cat] || UNK).label}: ${ST.selectedSegmentIds.size} Abschnitt${ST.selectedSegmentIds.size === 1 ? "" : "e"}, ${st ? km(st.len) + " km, " + fmt(st.pct, 0) + " %" : ""} hervorgehoben.`);
  }
  function selectClimb(id, zoom) {
    if (ST.selectedClimb === id) { clearSel(); return; }
    const c = climbs.up.concat(climbs.down).find((x) => x.id === id); if (!c) return;
    ST.selectedClimb = id; ST.selectedCat = null; ST.selectedSegmentIds = new Set([id]);
    renderMap(); drawChart(); renderLegend();
    setCursor(c.d0, "liste");
    if (zoom !== false) fitCoords(RT.slice(route, c.d0, c.d1));
    live(`${c.id[0] === "a" ? "Anstieg" : "Abfahrt"} km ${km(c.d0)} bis ${km(c.d1)}, ${fmt(c.hm)} Höhenmeter, Mittel ${fmt(c.mittel * 100, 1)} %.`);
  }

  /* ---------------- Cursor ---------------- */
  function setCursor(d, src) {
    ST.cursorDistance_m = d == null || !route ? null : Math.max(0, Math.min(route.L, d));
    renderCursorMap(); drawCursor(); renderInfo();
    if (src === "taste") live(infoText(true));
  }
  function infoAt(d) {
    const a = RT.at(route, d), P = route.profile, k = Math.min(P.n - 1, Math.max(0, a.k));
    const s = a.seg;
    const o = { d, ele: a.ele, grade: a.grade, surf: s ? RT.SURFACE[s.surface].label : "–", way: s ? RT.WAY[s.way].label : "–", acc: s ? s.access : null, accNote: s ? s.accessNote : "",
      sac: s && s.sac, mtb: s && s.mtb, k };
    if (sim && !sim.unzureichend) {
      const t = sim.t[k] + (sim.t[k + 1] - sim.t[k]) * Math.max(0, Math.min(1, (d - P.d[k]) / ((P.d[k + 1] - P.d[k]) || 1)));
      o.t = t; o.v = sim.v[k];
      o.band = sim.band ? [t * sim.band[0] / sim.moving_s, t * sim.band[1] / sim.moving_s] : null;
    }
    if (field && isNum(o.t)) o.wx = field(d, ST.startUnix + o.t, P.head[k]);
    return o;
  }
  function infoText(short) {
    if (!route || ST.cursorDistance_m == null) return "";
    const o = infoAt(ST.cursorDistance_m);
    const parts = [`km ${km(o.d)}`, `${fmt(o.ele)} m ü. M.`, `${o.grade >= 0 ? "↗" : "↘"} ${fmt(o.grade * 100, 1)} %`];
    if (!route.gezeichnet) parts.push(o.surf, o.way);
    if (isNum(o.t)) parts.push(`Ankunft ${clock(ST.startUnix + o.t)}`);
    if (o.wx && !short) parts.push(`${fmt(o.wx.temp, 0)} °C`);
    return parts.join(" · ");
  }
  function renderInfo() {
    const box = $("rp-info"); if (!box) return;
    if (!route || ST.cursorDistance_m == null) { box.innerHTML = ""; box.hidden = true; return; }       // werte-im-graf-1.0: die Werte stehen in der Grafik, hier bleibt nur der Knopf
    box.hidden = false;
    const o = infoAt(ST.cursorDistance_m);
    const accTxt = o.acc && o.acc !== "ok" ? `<span class="rp-acc ${o.acc}">${esc(RT.ACCESS[o.acc].label)}${o.accNote ? ": " + esc(o.accNote) : ""}</span>` : "";
    const diff = [o.sac ? "SAC " + o.sac : "", o.mtb ? "MTB " + o.mtb : ""].filter(Boolean).join(" · ");
    const wx = o.wx ? `<span>${tempKurz(o.wx)} · ${regenKurz(o.wx)} · ${windKurz(o.wx)}${isNum(o.wx.along) && isNum(o.wx.dirFrom) ? ` (${o.wx.along < -1.4 ? "Gegenwind " + fmt(-o.wx.along * 3.6) : o.wx.along > 1.4 ? "Rückenwind " + fmt(o.wx.along * 3.6) : "seitlich"}${Math.abs(o.wx.along) > 1.4 ? " km/h" : ""})` : ""}</span>` : "";
    const bandTxt = o.band && clock(ST.startUnix + o.band[0]) !== clock(ST.startUnix + o.band[1]) ? ` (${clock(ST.startUnix + o.band[0])}–${clock(ST.startUnix + o.band[1])})` : "";
    const eta = isNum(o.t) ? `<span>Ankunft <b>${clock(ST.startUnix + o.t)}</b>${bandTxt} · ${speedTxt(o.v)}</span>` : "";
    box.innerHTML = `${diff || accTxt ? `<div class="rp-info-sub">${diff ? `<span>${esc(diff)}</span>` : ""}${accTxt}</div>` : ""}<button class="btn rp-insert" id="rp-insert">＋ Zwischenziel hier</button>`;
    const ins = $("rp-insert"); if (ins) ins.onclick = () => insertViaAt(ST.cursorDistance_m);
  }
  const DIRS = ["N", "NO", "O", "SO", "S", "SW", "W", "NW"];
  const dirName = (deg) => DIRS[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
  function speedTxt(v) {
    if (!isNum(v)) return "";
    if (sportDef().art === "rad" || ST.sport === "wandern" || ST.sport === "skitour") return `${fmt(v * 3.6, 1)} km/h`;
    return `${FK.pace(1000 / v)} /km`;
  }
  function insertViaAt(d) {
    if (!route) return;
    const a = RT.at(route, d);
    let i = 1; while (i < route.vias.length && route.vias[i].d < d) i++;
    const v = ST.vias.slice(); einfuegen(v, i, [+a.lon.toFixed(6), +a.lat.toFixed(6)], null);
    setVias(v, "Zwischenziel eingefügt", { fit: false });
  }

  /* ---------------- Profil (SVG) ---------------- */
  let geo = null;      // Massstab des letzten Zeichnens
  function drawChart() {
    const svg = $("rp-svg"), box = $("rp-chart");
    if (!svg || !route || box.offsetParent === null) return;
    const ovs = overlayStreifen(), mehr = ovs.length > 1, ov = ovs[0] || null;
    box.classList.toggle("with-ov", !!ov && !mehr); box.classList.toggle("with-wx", mehr);
    const W = Math.max(240, box.clientWidth), H = box.clientHeight || 190;
    // eigener Streifen unter dem Höhenprofil, gleiche km-Achse; V9.60.0 wetter-grafik-1.0: im Wetter vier schmale Streifen untereinander (ein gemeinsamer Cursor)
    const ovH = mehr ? 44 : ov ? 62 : 0, ovGap = mehr ? 8 : 0, gap = ov ? (mehr ? 12 : 20) : 0, ovAll = ovs.length ? ovs.length * ovH + (ovs.length - 1) * ovGap : 0;
    const pl = 40, pr = 10, pt = 14, pb = 22, w = W - pl - pr, h = H - pt - pb - ovAll - gap;
    const P = route.profile, L = route.L;
    let e0 = P.min, e1 = P.max;
    const pad = Math.max(10, (e1 - e0) * 0.12); e0 = Math.floor((e0 - pad) / 10) * 10; e1 = Math.ceil((e1 + pad) / 10) * 10;
    const X = (d) => pl + (d / L) * w, Y = (e) => pt + (1 - (e - e0) / (e1 - e0)) * h;
    geo = { X, Y, pl, pt, w, h, W, H, L, streifen: [] };
    const stride = Math.max(1, Math.floor(P.n / (w * 1.5)));
    const ptsBetween = (d0, d1) => {
      const k0 = Math.ceil(d0 / P.step), k1 = Math.floor(d1 / P.step), out = [[d0, RT.at(route, d0).ele]];
      for (let k = k0; k <= k1; k += (k1 - k0 > 2 * stride ? stride : 1)) out.push([P.d[k], P.ele[k]]);
      out.push([d1, RT.at(route, d1).ele]);
      return out;
    };
    const area = (d0, d1) => { const p = ptsBetween(d0, d1); return `M${X(d0).toFixed(1)},${Y(e0).toFixed(1)} ` + p.map(([d, e]) => `L${X(d).toFixed(1)},${Y(e).toFixed(1)}`).join(" ") + ` L${X(d1).toFixed(1)},${Y(e0).toFixed(1)} Z`; };
    const line = (d0, d1) => ptsBetween(d0, d1).map(([d, e], i) => `${i ? "L" : "M"}${X(d).toFixed(1)},${Y(e).toFixed(1)}`).join(" ");
    const cats = (TABS[ST.activeAnalysisTab].cats || (() => ({})))();
    const anySel = ST.selectedSegmentIds.size > 0;
    let s = "";
    // Gitter und Achsen
    const yt = niceTicks(e0, e1, 4);
    for (const v of yt) s += `<line x1="${pl}" x2="${pl + w}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" class="g"/><text x="${pl - 6}" y="${(Y(v) + 3.5).toFixed(1)}" class="ya">${fmt(v)}</text>`;
    const xt = niceTicks(0, L / 1000, Math.max(3, Math.round(w / 90)));
    for (const v of xt) if (v * 1000 <= L + 1 && X(v * 1000) < pl + w - 26) s += `<text x="${X(v * 1000).toFixed(1)}" y="${H - 6}" class="xa">${fmt(v, v % 1 ? 1 : 0)}</text>`;
    s += `<text x="${pl + w}" y="${H - 6}" class="xa end">km</text>`;
    // Flächen je Kategorie
    for (const p of pieces) {
      if (p.d1 - p.d0 < 0.5) continue;
      const color = p.color || (cats[p.cat] || UNK).color, sel = ST.selectedSegmentIds.has(p.id);
      s += `<path d="${area(p.d0, p.d1)}" style="fill:${color}" fill-opacity="${anySel ? (sel ? 0.95 : 0.14) : 0.62}" stroke="none"/>`;
    }
    s += `<path d="${line(0, L)}" class="el"/>`;
    // V5.7: geplante Intervalle (intervall-rt-1.0) als Bänder über dem Profil – Farbe = Eignung des Abschnitts
    const bands = window.TRUI && window.TRUI.chartBands ? window.TRUI.chartBands(route, sim) : null;
    if (bands) for (const b of bands) {
      const x0 = X(Math.max(0, b.d0)), x1 = X(Math.min(L, b.d1)), col = cv(b.note === "gut" ? "iv-gut" : b.note === "bedingt" ? "iv-bedingt" : "iv-ungeeignet");
      s += `<rect x="${x0.toFixed(1)}" y="${pt}" width="${Math.max(1.5, x1 - x0).toFixed(1)}" height="${h}" style="fill:${col}" fill-opacity=".1"/><rect x="${x0.toFixed(1)}" y="${pt}" width="${Math.max(1.5, x1 - x0).toFixed(1)}" height="7" style="fill:${col}"><title>Intervall ${b.nr}: ${esc(b.note)}</title></rect>`;
      if (x1 - x0 > 9) s += `<text x="${((x0 + x1) / 2).toFixed(1)}" y="${pt + 17}" class="ivl">${b.nr}</text>`;
    }
    for (const p of pieces) if (ST.selectedSegmentIds.has(p.id)) s += `<path d="${line(p.d0, p.d1)}" class="sel"/><line x1="${X(p.d0).toFixed(1)}" x2="${X(p.d0).toFixed(1)}" y1="${pt}" y2="${pt + h}" class="selb"/><line x1="${X(p.d1).toFixed(1)}" x2="${X(p.d1).toFixed(1)}" y1="${pt}" y2="${pt + h}" class="selb"/>`;
    // Wetter bzw. Tempo im eigenen Streifen mit eigener Skala (nie über der Höhenachse)
    ovs.forEach((ov, i) => {
      const o0 = pt + h + gap + i * (ovH + ovGap), v0 = ov.min, v1 = ov.max === ov.min ? ov.min + 1 : ov.max, Yo = (v) => o0 + (1 - (v - v0) / (v1 - v0)) * ovH;
      const strich = ov.strich ? cv(ov.strich) : null;
      s += `<rect x="${pl}" y="${o0}" width="${w}" height="${ovH}" class="ovbg${mehr && ov.on ? " ovon" : ""}"/>`;
      if (!mehr) s += `<text x="${pl}" y="${o0 - 5}" class="ova">${esc(ov.label)}</text>`;
      if (ov.trocken) s += `<text x="${pl + w / 2}" y="${o0 + ovH / 2 + 4}" class="ovt">${mehr ? "trocken" : "trocken – 0 mm/h entlang der Route (Prognose)"}</text>`;
      else {
        for (const v of ov.ticks || niceTicks(v0, v1, mehr ? 1 : 2)) s += `<line x1="${pl}" x2="${pl + w}" y1="${Yo(v).toFixed(1)}" y2="${Yo(v).toFixed(1)}" class="${v === 0 ? "g0" : "g"}"/><text x="${pl - 6}" y="${(Yo(v) + 3.5).toFixed(1)}" class="ya">${fmt(v)}</text>`;
        if (ov.bars) for (const b of ov.pts) s += `<rect x="${X(b[0]).toFixed(1)}" y="${Yo(Math.max(0, b[1])).toFixed(1)}" width="${Math.max(1, (X(b[2]) - X(b[0]))).toFixed(1)}" height="${Math.abs(Yo(b[1]) - Yo(0)).toFixed(1)}" style="fill:${b[3] || cv("rp-balken-regen")}" opacity=".85"/>`;
        else {
          let pen = false;
          const dd = ov.pts.map((q) => { if (!isNum(q[1])) { pen = false; return ""; } const c = `${pen ? "L" : "M"}${X(q[0]).toFixed(1)},${Yo(q[1]).toFixed(1)}`; pen = true; return c; }).join(" ");
          if (mehr && ov.flaeche && ov.pts.length > 1 && !ov.pts.some((q) => !isNum(q[1]))) s += `<path d="${dd} L${X(ov.pts[ov.pts.length - 1][0]).toFixed(1)},${Yo(v0).toFixed(1)} L${X(ov.pts[0][0]).toFixed(1)},${Yo(v0).toFixed(1)} Z" style="fill:${strich}" fill-opacity=".28" stroke="none"/>`;
          s += `<path d="${dd}" class="ov"${strich ? ` style="stroke:${strich}"` : ""}/>`;
        }
      }
      if (mehr && ov.schwelle && ov.schwelle.v < v1) s += `<line x1="${pl}" x2="${pl + w}" y1="${Yo(ov.schwelle.v).toFixed(1)}" y2="${Yo(ov.schwelle.v).toFixed(1)}" class="ovs"/><text x="${pl + w - 3}" y="${(Yo(ov.schwelle.v) - 3).toFixed(1)}" class="ovr">${esc(ov.schwelle.text)}</text>`;
      if (mehr && ov.werte) for (const wv of ov.werte) {
        const x = Math.max(pl + 12, Math.min(pl + w - 12, X(wv.d))), yv = Yo(wv.v), y = wv.oben ? Math.max(o0 + 21, yv - 3) : Math.min(o0 + ovH - 3, yv + 12);
        s += `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" class="ovv">${esc(wv.t)}</text>`;
      }
      if (mehr && ov.richtung) s += `<text x="${pl + w - 3}" y="${o0 + 11}" class="ovr" style="fill:${cv("rp-balken-rueck")}">Rückenwind ▲${ov.anteil ? " " + ov.anteil.rueck + " %" : ""}</text><text x="${pl + w - 3}" y="${o0 + ovH - 3}" class="ovr" style="fill:${cv("rp-balken-gegen")}">Gegenwind ▼${ov.anteil ? " " + ov.anteil.gegen + " %" : ""}</text>`;
      if (mehr) s += `<text x="${pl + 5}" y="${o0 + 11}" class="ovl">${esc(ov.kurz || ov.label)}${ov.zus ? " · " + esc(ov.zus) : ""}${ov.luecke ? esc(ov.luecke) : ""}</text>`;
      geo.streifen.push({ tab: ov.tab || ST.activeAnalysisTab, o0, ovH });                                    // werte-im-graf-1.0: Wert am Cursor steht im Streifen selbst
      s += `<text id="rp-cv${i}" class="ovcv" visibility="hidden"></text>`;
    });
    s += klettererMarken(pt, h);
    // Zwischenziele
    route.vias.forEach((v, i) => { const x = X(v.d); s += `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${pt}" y2="${pt + h}" class="via"/><circle cx="${x.toFixed(1)}" cy="${pt + h}" r="7" class="viac"/><text x="${x.toFixed(1)}" y="${(pt + h + 3.5).toFixed(1)}" class="vial">${viaLabel(i, route.vias.length)}</text>`; });
    s += `<g id="rp-cur" class="cur" visibility="hidden"><line y1="${pt}" y2="${pt + h + gap + ovAll}"/><circle r="5"/></g>`;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("width", W); svg.setAttribute("height", H);
    svg.innerHTML = s;
    box.setAttribute("aria-valuemax", String(Math.round(L)));
    drawCursor();
  }
  /** anstiege-im-graf-1.0 (V9.70.0): die grössten Anstiege als nummerierte Marken im Profil (nach Höhenmetern, nicht enger als 24 Bildpunkte, höchstens 9),
   *  nummeriert in Fahrtrichtung; nur im Reiter «Anstiege». Antippen öffnet die Karte des Anstiegs. */
  function kletterMarken() {
    if (ST.activeAnalysisTab !== "anstiege" || !route || !climbs || !geo) return [];
    const X = geo.X, setz = [];
    for (const c of climbs.up.slice().sort((a, b) => b.hm - a.hm)) {
      const x = X((c.d0 + c.d1) / 2);
      if (setz.length >= 9 || setz.some((q) => Math.abs(q.x - x) < 24)) continue;
      setz.push({ c, x });
    }
    return setz.sort((a, b) => a.c.d0 - b.c.d0).map((q, i) => ({ id: q.c.id, nr: i + 1, c: q.c }));
  }
  function klettererMarken(pt, h) {
    const ms = kletterMarken(); let s = "";
    for (const m of ms) {
      const mid = (m.c.d0 + m.c.d1) / 2, x = geo.X(mid), y = Math.max(pt + 10, geo.Y(RT.at(route, mid).ele) - 14);
      s += `<g class="clb${ST.selectedClimb === m.id ? " on" : ""}" data-cl="${m.id}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="10"/><text x="${x.toFixed(1)}" y="${(y + 3.8).toFixed(1)}">${m.nr}</text></g>`;
    }
    return s;
  }
  /** Die Karte zum angetippten Anstieg (oder zu dem, in dem der Cursor steht): ein Block statt einer langen Liste. */
  function renderKletterKarte() {
    const box = $("rp-clcard"); if (!box || !route || !climbs) return;
    const alle = climbs.up.concat(climbs.down), d = ST.cursorDistance_m;
    const c = alle.find((x) => x.id === ST.selectedClimb) || (d != null ? alle.find((x) => d >= x.d0 && d <= x.d1) : null);
    if (!c) { box.innerHTML = `<p class="hint">${climbs.up.length} Anstiege, ${climbs.down.length} Abfahrten · Zahl im Profil antippen</p>`; return; }
    const m = kletterMarken().find((q) => q.id === c.id), up = c.id[0] === "a";
    box.innerHTML = `<div class="rp-clcard"><b>${up ? "Anstieg" : "Abfahrt"}${m ? " " + m.nr : ""}</b> · km ${km(c.d0)}–${km(c.d1)} · ${km(c.len)} km
      <div class="rp-cl-z"><span><b>${up ? "+" : "−"}${fmt(c.hm)} m</b></span><span>Ø ${fmt(c.mittel * 100, 1)} %</span>${c.max != null ? `<span>max ${fmt(c.max * 100, 1)} %</span>` : ""}<span>${fmt(c.e0)} → ${fmt(c.e1)} m</span></div>
      <button class="btn rp-cl-karte" data-cz="${c.id}">Auf der Karte zeigen</button></div>`;
  }
  const WX_STREIFEN = ["temp", "regen", "wind", "sonne"];
  /** V9.60.0 wetter-grafik-1.0: im Wetter alle vier Kurven in einer Grafik (Temperatur, Regen, Wind, UV als Streifen untereinander, gleiche km-Achse);
   *  V9.65.0 wetter-beschriftet-1.0: ohne Unterreiter, jeder Streifen trägt seine Beschriftung und Höchst-/Tiefstwerte in der Grafik. Sonst höchstens ein Streifen (Tempo). */
  function overlayStreifen() {
    const tab = ST.activeAnalysisTab;
    if (!route || !field || !sim || sim.unzureichend || !WX_STREIFEN.includes(tab)) { const o = route ? overlaySeries(tab) : null; return o ? [o] : []; }
    const wa = wetterAus(), k = wa && wa.kopf;
    return WX_STREIFEN.map((t) => {
      const o = overlaySeries(t); if (!o) return null;
      const zus = !k ? "" : t === "temp" && isNum(k.temp) ? `Ø ${Math.round(k.temp)}°` : t === "regen" && isNum(k.regen_mm) ? RW.kopfText({ regen_mm: k.regen_mm, regenUnvollstaendig: k.regenUnvollstaendig }, "") : "";
      const anteil = t === "wind" && wa && wa.wind ? { gegen: Math.round(wa.wind.gegen), rueck: Math.round(wa.wind.rueck) } : null;
      return Object.assign(o, { tab: t, on: false, zus, anteil });
    }).filter(Boolean);
  }
  /** werte-im-graf-1.0 (V9.70.0): der Wert an der Cursor-Stelle, als kurzer Text im jeweiligen Streifen (Temperatur, Regen, Wind, UV, Tempo). */
  function streifenWert(tab, o) {
    if (tab === "tempo") return isNum(o.v) ? speedTxt(o.v) : "";
    const w = o.wx; if (!w) return "";
    if (tab === "temp") return isNum(w.temp) ? `${fmt(w.temp, 0)} °C` : "";
    if (tab === "regen") return isNum(w.regen) ? (w.regen < 0.05 ? "trocken" : `${fmt(w.regen, w.regen < 10 ? 1 : 0)} mm/h`) : "";
    if (tab === "sonne") return isNum(w.uvi) ? RW.uvText(w.uvi) : "";
    if (tab === "wind") {
      if (!isNum(w.along)) return "";
      const a = w.along * 3.6, g = RW.SCHWELLEN.wind_kmh;
      return a < -g ? `Gegenwind ${fmt(-a)} km/h` : a >= g ? `Rückenwind ${fmt(a)} km/h` : `seitlich ${fmt(Math.abs(a))} km/h`;
    }
    return "";
  }
  function overlaySeries(tab) {
    tab = tab || ST.activeAnalysisTab; const P = route.profile;
    if (!sim || sim.unzureichend) return null;
    const N = Math.min(P.n, 300), step = P.n / N, out = [];
    if (tab === "tempo") {
      for (let i = 0; i < N; i++) { const k = Math.floor(i * step); out.push([P.d[k], sportDef().art === "rad" || ST.sport === "wandern" || ST.sport === "skitour" ? sim.v[k] * 3.6 : sim.v[k] * 3.6]); }
      const vs = out.map((q) => q[1]).filter(isNum);
      return vs.length ? { pts: out.filter((q) => isNum(q[1])), min: 0, max: Math.max(...vs) * 1.05, label: "Tempo (km/h)" } : null;
    }
    if (!field || !TABS[tab].wetter) return null;
    let unbekannt = 0;
    for (let i = 0; i < N; i++) {
      const k = Math.floor(i * step), w = wxAt(k); if (!w) { unbekannt++; continue; }
      if (tab === "temp") { if (!isNum(w.temp)) unbekannt++; out.push([P.d[k], isNum(w.temp) ? w.temp : null]); }
      else if (tab === "regen") { if (isNum(w.regen)) out.push([P.d[k], w.regen, P.d[Math.min(P.n, Math.floor((i + 1) * step))], cv("rp-balken-regen")]); else unbekannt++; }
      else if (tab === "sonne") { if (isNum(w.uvi)) out.push([P.d[k], w.uvi]); else unbekannt++; }
      else if (tab === "wind") { if (isNum(w.along)) { const a = w.along * 3.6; out.push([P.d[k], a, P.d[Math.min(P.n, Math.floor((i + 1) * step))], cv(a < 0 ? "rp-balken-gegen" : "rp-balken-rueck")]); } else unbekannt++; }
    }
    const lueckeTxt = unbekannt ? ` · Lücken = unbekannt (${fmt(100 * unbekannt / N)} %)` : "";
    const luecke = unbekannt ? ` · ${fmt(100 * unbekannt / N)} % unbekannt` : "";
    const vs = out.map((q) => q[1]).filter(isNum);
    if (!vs.length) return null;
    /* Höchst- und Tiefstwerte als Zahl direkt in der Kurve (wetter-beschriftet-1.0) */
    const extrem = (fmtT, mitMin) => {
      const pk = out.filter((q) => isNum(q[1])); if (!pk.length) return [];
      const hi = pk.reduce((a, q) => (q[1] > a[1] ? q : a)), lo = pk.reduce((a, q) => (q[1] < a[1] ? q : a)), r = [{ d: hi[0], v: hi[1], t: fmtT(hi[1]), oben: true }];
      if (mitMin && lo !== hi && Math.abs(hi[1] - lo[1]) >= 0.5) r.push({ d: lo[0], v: lo[1], t: fmtT(lo[1]), oben: false });
      return r;
    };
    if (tab === "temp") return { pts: out, min: Math.floor(Math.min(...vs) - 1), max: Math.ceil(Math.max(...vs) + 1), label: "Temperatur (°C) zur Durchfahrtszeit" + lueckeTxt, kurz: "Temperatur °C", luecke, strich: "wx-temp", werte: extrem((v) => fmt(v, 0) + "°", true) };
    if (tab === "regen") return { pts: out, bars: true, min: 0, max: Math.max(1, ...vs), label: "Niederschlag (mm/h) zur Durchfahrtszeit" + lueckeTxt, kurz: "Regen mm/h", luecke, trocken: !unbekannt && vs.every((v) => !v), werte: Math.max(...vs) > 0 ? extrem((v) => fmt(v, v < 10 ? 1 : 0), false) : [] };
    if (tab === "sonne") return { pts: out, min: 0, max: Math.max(6, Math.ceil(Math.max(...vs)) + 1), label: "UV-Index zur Durchfahrtszeit (0 nachts)" + lueckeTxt, kurz: "UV-Index (Stärke der UV-Strahlung)", luecke, strich: "wx-uv", flaeche: true, schwelle: { v: 3, text: "ab 3 Sonnenschutz" }, werte: Math.max(...vs) > 0 ? extrem((v) => fmt(v, 0), false) : [] };
    const m = Math.max(5, Math.ceil(Math.max(...vs.map(Math.abs)) / 5) * 5);
    const wv = []; const wmax = out.filter((q) => isNum(q[1])).reduce((a, q) => (q[1] > a[1] ? q : a)), wmin = out.filter((q) => isNum(q[1])).reduce((a, q) => (q[1] < a[1] ? q : a));
    if (wmax[1] >= 1) wv.push({ d: wmax[0], v: wmax[1], t: "+" + fmt(wmax[1], 0), oben: true });
    if (wmin[1] <= -1) wv.push({ d: wmin[0], v: wmin[1], t: "−" + fmt(-wmin[1], 0), oben: false });
    return { pts: out, bars: true, min: -m, max: m, ticks: [-m, 0, m], label: "Wind längs (km/h): + Rückenwind, − Gegenwind" + lueckeTxt, kurz: "Wind km/h", luecke, richtung: true, werte: wv };
  }
  function niceTicks(a, b, n) {
    const span = b - a; if (span <= 0) return [a];
    const raw = span / n, mag = 10 ** Math.floor(Math.log10(raw)), f = raw / mag, st = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag;
    const out = []; for (let v = Math.ceil(a / st) * st; v <= b + 1e-9; v += st) out.push(+v.toFixed(6));
    return out;
  }
  function drawCursor() {
    const g = document.getElementById("rp-cur"), flag = $("rp-flag"), box = $("rp-chart");
    if (!g || !geo || !route) return;
    const d = ST.cursorDistance_m;
    if (d == null) { (geo.streifen || []).forEach((st, i) => { const el = document.getElementById("rp-cv" + i); if (el) el.setAttribute("visibility", "hidden"); }); g.setAttribute("visibility", "hidden"); flag.hidden = true; box.setAttribute("aria-valuenow", "0"); box.setAttribute("aria-valuetext", "keine Position gewählt"); return; }
    const a = RT.at(route, d), x = geo.X(d), y = geo.Y(a.ele);
    g.setAttribute("visibility", "visible");
    g.querySelector("line").setAttribute("x1", x); g.querySelector("line").setAttribute("x2", x);
    g.querySelector("circle").setAttribute("cx", x); g.querySelector("circle").setAttribute("cy", y);
    flag.hidden = false;
    const fo = sim && !sim.unzureichend ? infoAt(d) : null;
    const tabNow = ST.activeAnalysisTab, ia = infoAt(d);
    const zusatz = tabNow === "belag" && !route.gezeichnet ? ia.surf : tabNow === "wegart" && !route.gezeichnet ? ia.way : tabNow === "zugang" && ia.acc ? RT.ACCESS[ia.acc].label : "";
    flag.textContent = `km ${km(d)} · ${fmt(a.ele)} m · ${a.grade >= 0 ? "↗" : "↘"} ${fmt(Math.abs(a.grade) * 100, 1)} %` + (fo && isNum(fo.t) ? ` · ${clock(ST.startUnix + fo.t)}` : "") + (zusatz ? ` · ${zusatz}` : "");     // werte-im-graf-1.0: km, Höhe, Steigung, Uhrzeit (und Belag/Wegart) in der Fahne
    (geo.streifen || []).forEach((st, i) => {
      const el = document.getElementById("rp-cv" + i); if (!el) return;
      const t = streifenWert(st.tab, ia);
      if (!t) { el.setAttribute("visibility", "hidden"); return; }
      const rechts = x < geo.pl + geo.w * 0.6;
      el.textContent = t; el.setAttribute("visibility", "visible"); el.setAttribute("text-anchor", rechts ? "start" : "end");
      el.setAttribute("x", (rechts ? x + 6 : x - 6).toFixed(1)); el.setAttribute("y", (st.o0 + st.ovH / 2 + 4).toFixed(1));
    });
    if (tabNow === "anstiege") renderKletterKarte();
    const fw = flag.offsetWidth || 110;
    flag.style.left = Math.max(0, Math.min(geo.W - fw, x - fw / 2)) + "px";
    box.setAttribute("aria-valuenow", String(Math.round(d)));
    box.setAttribute("aria-valuetext", infoText(true));
  }
  function chartEvents() {
    const box = $("rp-chart");
    const dAt = (ev) => { const r = box.getBoundingClientRect(); return geo ? ((ev.clientX - r.left - geo.pl) / geo.w) * geo.L : null; };
    let down = false;
    box.addEventListener("pointerdown", (ev) => {
      if (!route) return;
      const cl = ev.target && ev.target.closest ? ev.target.closest("[data-cl]") : null;
      if (cl) { selectClimb(cl.dataset.cl, false); return; }                       // anstiege-im-graf-1.0
      down = true; try { box.setPointerCapture(ev.pointerId); } catch (e) { /* */ } const d = dAt(ev); if (d != null) setCursor(d, "profil"); });
    box.addEventListener("pointermove", (ev) => { if (!route) return; if (down || ev.pointerType === "mouse") { const d = dAt(ev); if (d != null && d >= -10 && d <= route.L + 10) setCursor(d, "profil"); } });
    const up = (ev) => { down = false; try { box.releasePointerCapture(ev.pointerId); } catch (e) { /* */ } };
    box.addEventListener("pointerup", up); box.addEventListener("pointercancel", up);
    box.addEventListener("keydown", (ev) => {
      if (!route) return;
      const d = ST.cursorDistance_m == null ? 0 : ST.cursorDistance_m;
      const step = { ArrowRight: 100, ArrowLeft: -100, ArrowUp: 100, ArrowDown: -100, PageUp: 1000, PageDown: -1000 }[ev.key];
      if (step != null) { ev.preventDefault(); setCursor(d + step * (ev.shiftKey ? 10 : 1), "taste"); }
      else if (ev.key === "Home") { ev.preventDefault(); setCursor(0, "taste"); }
      else if (ev.key === "End") { ev.preventDefault(); setCursor(route.L, "taste"); }
      else if (ev.key === "Escape") { clearSel(); setCursor(null, "taste"); }
    });
  }

  /* ---------------- Listen und Kennzahlen ---------------- */
  /** Sportleiste: Skitour · Wandern · Laufen ▾ · Rad ▾; bei Laufen und Rad erscheinen darunter die genaueren Sportarten. */
  function renderSports() {
    const g = PS.gruppeVon(ST.sport);
    $("rp-sport2").innerHTML = PS.GRUPPEN.map((x) => `<button class="chip rp-g" role="radio" aria-checked="${!!g && x.id === g.id}" aria-pressed="${!!g && x.id === g.id}" data-g="${x.id}">${esc(x.label)}${PS.klappt(x) ? " ▾" : ""}</button>`).join("");
    const sub = $("rp-sports");
    sub.hidden = !PS.klappt(g);
    sub.innerHTML = PS.klappt(g) ? g.sportarten.filter((k) => RT.SPORTS[k]).map((k) => `<button class="chip" role="radio" aria-checked="${k === ST.sport}" aria-pressed="${k === ST.sport}" data-s="${k}">${esc(RT.SPORTS[k].label)}</button>`).join("") : "";
    renderMagnet();
  }
  function renderMagnet() {
    const b = $("rp-magnet"); if (!b) return;
    b.setAttribute("aria-pressed", String(!ST.manual));
    b.classList.toggle("on", !ST.manual);
    const t = PS.folgenText(ST.sport);          // wegen-folgen-1.0: Beschriftung je Sportart
    b.textContent = ST.manual ? "Gerade Linie" : "✓ " + t;          // aus: der Schalter nennt, was jetzt gilt; an: mit Haken (V9.70.0: im Video tippte Silas «Strassen folgen» und schaltete es damit aus)
    b.title = ST.manual ? "Gerade Linie von Hand zwischen deinen Punkten (nicht geprüft). Antippen: " + t + "." : ST.sport === "skitour" ? t + ": die Linie folgt den Skitourenrouten, wo es welche gibt. Antippen = gerade Linie von Hand." : t + ": die Linie rastet auf erlaubte Wege ein. Antippen = gerade Linie von Hand.";
  }
  /** planer-blatt-2.0 (Silas 8.12.2026): steht die Route und folgt sie den Wegen, verschwindet die Anleitungszeile, damit Hinweise, Warnungen und Profil
   *  weiter oben stehen; der Schalter «… folgen» liegt dann im ⋯-Menü. Bei «Gerade Linie» bleibt die Zeile (der Zustand soll sichtbar sein). */
  function zeileZeigen() {
    const sub = $("rp-sub"), m = $("rp-magnet-m"), b = $("rp-magnet"); if (!sub || !m || !b) return;
    if (ST.busy && ST.vias.length >= 2) return;                             // während neu gerechnet wird, springt nichts
    const weg = !!route && ST.vias.length >= 2 && !ST.manual, zeile = sub.parentElement;
    m.hidden = !weg; m.textContent = b.textContent; m.title = b.title;
    if (zeile.hidden !== weg) { zeile.hidden = weg; nachSheet(); }          // das kleine Blatt richtet seine Höhe nach dem Inhalt
  }
  const gemerkt = () => S.get("sport2_gruppe", {});
  /** Sportart wechseln (Leiste, Unterleiste): merkt sie für nächstes Mal und je Gruppe. */
  function setSport(s) {
    if (!RT.SPORTS[s]) return;
    ST.sport = s; S.set("sport2", s); const g = PS.gruppeVon(s); if (g) S.set("sport2_gruppe", Object.assign(gemerkt(), { [g.id]: s }));
    ST.manual = PS.istNurHand(consent()); ST.variantWahl = "auto";
    loadEffort(); renderSports(); renderOpts(); renderDienste(); renderSpuren();
    clearSel(true);
    if (ST.vias.length >= 2) reroute(false); else renderAll();
  }
  function renderOpts() {
    const def = sportDef(), opts = def.optionen || {};
    const parts = Object.entries(opts).map(([k, o]) => {
      const v = k in ST.opts ? ST.opts[k] : o.standard;
      if (o.werte) return `<label class="rp-opt">${esc(o.label)} <select data-o="${k}">${o.werte.map((w) => `<option value="${w}" ${String(v) === w ? "selected" : ""}>T${w}</option>`).join("")}</select></label>`;
      return `<label class="rp-opt"><input type="checkbox" data-o="${k}" ${v ? "checked" : ""}> ${esc(o.label)}</label>`;
    });
    $("rp-opts").innerHTML = `<p class="hint erkl">${esc(def.text)}</p><div class="row">${parts.length ? parts.join("") : `<span class="hint">So wird geroutet</span>`}</div>`;
  }
  function renderVias() {
    const n = ST.vias.length;
    $("rp-vias").innerHTML = ST.vias.map((p, i) => {
      const lab = viaLabel(i, n), name = (ST.names && ST.names[i]) || (i === 0 ? "Start" : i === n - 1 && n > 1 ? "Ziel" : "Zwischenziel " + i);
      return `<li><span class="rp-pin sm${i === 0 ? " a" : i === n - 1 && n > 1 ? " b" : ""}" aria-hidden="true">${lab}</span>
        <button class="rp-vname" data-z="${i}" title="Auf der Karte zeigen">${esc(name)}<small>${p[1].toFixed(4)}, ${p[0].toFixed(4)}</small></button>
        ${i > 0 && i < n - 1 ? `<label class="rp-pz">Pause <select data-pz="${i}" aria-label="Pause bei ${esc(name)}">${[0, 5, 10, 15, 20, 30, 45, 60, 90].map((m) => `<option value="${m}" ${((ST.pausen || [])[i] || 0) === m ? "selected" : ""}>${m ? window.ZEIT.min(m) : "keine"}</option>`).join("")}</select></label>` : ""}
        <span class="rp-vbtn"><button class="btn icon" data-up="${i}" aria-label="${esc(name)} nach oben" ${i === 0 ? "disabled" : ""}>↑</button><button class="btn icon" data-dn="${i}" aria-label="${esc(name)} nach unten" ${i === n - 1 ? "disabled" : ""}>↓</button><button class="btn icon" data-del="${i}" aria-label="${esc(name)} entfernen">✕</button></span>
        ${i < n - 1 && !ST.manual ? legChip(i, n) : ""}</li>`;
    }).join("");
  }
  /** Abschnitt nach dem Punkt: Wegnetz bzw. Skitourenroute oder von Hand (hand-1.0) – antippen wechselt. */
  /** eigene-spuren-1.0: Herkunft der eigenen Spur dieses Abschnitts (aus den Abschnitts-Merkmalen, auch nach dem Speichern) oder null. */
  const spurLeg = (i) => { const l = route && route.legs && route.legs[i]; return l && l.props && l.props.spur ? l.props.spur : null; };
  function legChip(i, n) {
    const h = istHand(i), ski = ST.sport === "skitour", inf = ski && route && route.skiInfo ? route.skiInfo[i] : null;
    const eig = spurLeg(i);     // eigene-spuren-1.0: dieser Abschnitt folgt einer eigenen Spur
    const was = h ? (eig ? window.RSP.text(eig) + " ✎" : "von Hand ✎") : ski ? (inf ? (inf.ski ? "Skitourenroute" : eig ? window.RSP.text(eig) + " – keine Skitourenroute" : "von Hand – " + inf.grund.replace(/: von Hand$/, "")) : "Skitourenroute, wo vorhanden") : "Wegnetz";
    return `<button class="rp-leg${h ? " on" : ""}" data-hand="${i}" aria-pressed="${h}" title="${h ? "Zurück auf " + (ski ? "Skitourenroute" : "Wegnetz") : "Diesen Abschnitt von Hand zeichnen (gerade Linie zwischen deinen Punkten oder, wenn eine passt, einer eigenen Spur; nicht geprüft)"}">${viaLabel(i, n)} → ${viaLabel(i + 1, n)}: ${esc(was)}</button>`;
  }
  /** Die Abschnitts-Knöpfe nach dem Berechnen nachführen (Herkunft je Abschnitt: Wegnetz, Skitourenroute, eigene Spur, von Hand),
   *  ohne die Liste neu zu bauen – eine Eingabe in einem Namensfeld behält ihren Fokus. */
  function renderLegChips() {
    const box = $("rp-vias"); if (!box) return;
    const n = ST.vias.length, tmp = document.createElement("div");
    box.querySelectorAll("button.rp-leg[data-hand]").forEach((b) => {
      const i = +b.dataset.hand; if (!(i >= 0 && i < n - 1)) return;
      tmp.innerHTML = legChip(i, n); const nb = tmp.firstElementChild; if (!nb) return;
      b.textContent = nb.textContent; b.className = nb.className; b.title = nb.title; b.setAttribute("aria-pressed", nb.getAttribute("aria-pressed"));
    });
  }
  function renderSub() {
    const n = ST.vias.length;
    $("rp-sub").textContent = drawn() ? (n < 2 ? "Skitour: Linie von Hand zeichnen – Tippen setzt Punkte." : "Von Hand gezeichnet, kein Wegnetz.")
      : ST.addMode ? (n === 0 ? "Tippe in die Karte oder suche einen Ort: Start setzen." : n === 1 ? "Tippe in die Karte oder suche einen Ort: Ziel setzen."
        : "Tippe in die Karte: Zwischenziel einfügen – Start A und Ziel B bleiben fest.")
      : n >= 2 ? "Route antippen oder Profil ziehen. «＋ Zwischenziel» fügt Punkte ein; A und B verschieben = Start bzw. Ziel ändern." : "";
    zeileZeigen();
  }
  function renderStatus(busyText) {
    const box = $("rp-status");
    renderMini();
    if (busyText) { box.className = "rp-status busy"; box.innerHTML = `<span class="spin" aria-hidden="true"></span>${busyText}`; return; }
    if (ST.error) {
      const from = ST.error.punkt != null ? "" : ST.error.abschnitt != null ? `${viaLabel(ST.error.abschnitt, ST.vias.length)} → ${viaLabel(ST.error.abschnitt + 1, ST.vias.length)}` : "";
      box.className = "rp-status err";
      blattMindestensHalb();
      const W = ST.wegende && ST.wegende.i === ST.error.abschnitt ? ST.wegende : null;
      const weTxt = !W ? "" : W.status === "sucht" ? `<p class="hint"><span class="spin" aria-hidden="true"></span> Wegende in Richtung ${viaLabel(W.i + 1, ST.vias.length)} wird gesucht …</p>`
        : W.status === "gefunden" ? `<p><b>Der Weg endet ${km(W.rest)} km vor Punkt ${viaLabel(W.i + 1, ST.vias.length)}.</b> Bis dort kann ich routen; den Rest musst du von Hand ergänzen (Punkte setzen) – er wird nicht geprüft.</p><div class="row"><button class="btn primary" id="rp-we-ok">Bis zum Wegende routen, Rest von Hand</button></div>`
        : `<p class="hint">Auch auf dem Weg dorthin fand ich kein Wegende. Punkt ${viaLabel(W.i + 1, ST.vias.length)} näher an einen Weg setzen oder den Abschnitt von Hand zeichnen.</p>`;
      box.className = "rp-status err";
      const idTipp = window.RPASS && window.RPASS.zuLang(ST.error.text + " " + (ST.error.detail || "")) && ideenListe().length ? ` <b>Tipp: ein Zwischenziel auf halbem Weg hilft</b> – Vorschläge unten unter «Auch möglich».` : "";
      box.innerHTML = `<b>Routing nicht möglich${from ? " (Abschnitt " + from + ")" : ""}.</b> ${esc(ST.error.text)}${idTipp} Es wird keine Ersatzlinie gezeichnet.${ST.error.detail ? `<details><summary>Meldung des Dienstes</summary><code>${esc(ST.error.detail)}</code></details>` : ""}${weTxt}
        <div class="row"><button class="btn" id="rp-retry">Erneut versuchen</button>${ST.error.abschnitt != null && !ST.manual ? `<button class="btn" id="rp-err-hand">Abschnitt ${from} von Hand zeichnen</button>` : ""}</div>`;
      $("rp-retry").onclick = () => reroute(false);
      const eh = $("rp-err-hand"); if (eh) eh.onclick = () => { const hn = par("handNach"); hn[ST.error.abschnitt] = true; ST.handNach = hn; setVias(ST.vias.slice(), "von Hand", { fit: false }); };
      const wo = $("rp-we-ok"); if (wo) wo.onclick = () => wegendeUebernehmen(W.i, W.weg);
      return;
    }
    if (!route) { box.className = "rp-status"; box.innerHTML = ""; return; }
    const warn = [];
    const st = (tab) => RT.stats(RT.pieces(route, tab), route.L);
    if (!route.gezeichnet) {
      const acc = st("zugang"), surf = st("belag");
      for (const a of acc) if (a.cat !== "ok" && a.len >= 5) warn.push(`${(RT.ACCESS[a.cat] || { label: "Zugang unbekannt" }).label}: ${km(a.len)} km`);
      if (ST.sport === "rennrad") { const G = RT.gravelAbschnitte(route); if (G.gravel_m >= 1 && !GRV.ok) warn.push(`Rennrad: ${km(G.gravel_m)} km Gravel – siehe Warnung «Gravel-Abschnitte»`); }
      // V5.7: Ersatzprofil nie unbemerkt (das eigene Rennradprofil meidet Gravel stärker)
      if (RT.SPORTS[ST.sport] && RT.SPORTS[ST.sport].profil && route.engine && !/^custom_/.test(route.engine)) warn.push(`Eigenes Rennradprofil nicht verfügbar – berechnet mit dem Standardprofil «${route.engine}», das Gravel weniger meidet`);
      const unk = surf.find((x) => x.cat === "unbekannt"); if (unk && unk.pct > 20) warn.push(`Belag zu ${fmt(unk.pct)} % unbekannt`);
      if (route.segs.some((s) => s.way === "autobahn")) warn.push("Autobahn in der Route – bitte melden, sollte nie vorkommen");
      route.vias.forEach((v, i) => { if (v.snap_m > SNAP_WARN && !istHand(i) && !istHand(i - 1) && sportDef().art !== "fuss") warn.push(`Punkt ${viaLabel(i, route.vias.length)} liegt ${fmt(v.snap_m)} m neben dem Weg (Route beginnt/endet am Weg)`); });
      const ersatz = route.legs.map((l, i) => (l.ersatz ? i : -1)).filter((i) => i >= 0);
      ersatz.forEach((i) => warn.push(`Abschnitt ${viaLabel(i, route.vias.length)} → ${viaLabel(i + 1, route.vias.length)}: kein Weg gefunden, gerade Linie (nicht geprüft)`));    // kein-weg-1.0
      if (route.quellen && route.quellen.hand > 1 && !(ersatz.length && !route.legs.some((l, i) => istHand(i)))) warn.push(`${km(route.quellen.hand)} km von Hand gezeichnet (kein Wegnetz, nicht geprüft)`);
      if (route.quellen && route.quellen.spur > 1) warn.push(`${km(route.quellen.spur)} km aus eigener Spur (nicht geprüft: Zugang, Gelände und Verhältnisse)`);
    } else if (route.quellen && route.quellen.spur > 1 && !(route.quellen.ski > 1)) warn.push(`${route.sport === "skitour" ? "Skitour: " : ""}${km(route.quellen.spur)} km aus eigener Spur, ${km(route.quellen.hand)} km von Hand – eine alte Spur sagt nichts über Zugang, Gelände, Lawinen oder Verhältnisse von heute`);
    else if (route.quellen && route.quellen.ski > 1) warn.push(`Skitour: ${km(route.quellen.ski)} km auf Skitourenrouten (swisstopo/SAC), ${route.quellen.spur > 1 ? km(route.quellen.spur) + " km aus eigener Spur, " : ""}${km(route.quellen.hand)} km von Hand – Gelände, Lawinen und Zugang nicht geprüft`);
    else warn.push("Von Hand gezeichnet: kein Wegnetz, keine Zugangsprüfung");
    if (route.hoehe_fehlt) warn.push("Höhendaten fehlen teilweise");
    const pa = passHinweise(), tp = route.legs.flatMap((l) => l.geteilt || []);
    box.className = "rp-status" + (warn.length || pa.length || tp.length ? " warn" : " ok");
    const teilHtml = tp.length ? `<p class="rp-teil">Lange Strecke in Teilen gerechnet.</p>` : "";
    const passHtml = pa.length ? `<p class="rp-pass"><b>Pässe:</b> ${pa.map((h) => esc(h.text)).join(" · ")} – <a href="${esc(window.RPASS.TCS)}" target="_blank" rel="noopener">aktueller Stand beim TCS</a> <small>(übliche Sperrzeiten laut TCS, kein aktueller Zustand)</small></p>` : "";
    box.innerHTML = (warn.length ? `<b>Hinweise:</b> ${warn.map(esc).join(" · ")}` : pa.length || tp.length ? "" : `Route über laut OSM erlaubte Wege berechnet (${esc(route.prov.routing)}, Profil ${esc(RT.profilName(route.engine))}). Das hängt von den Kartendaten ab und ist keine rechtliche Garantie.`) + teilHtml + passHtml;
  }
  /** paesse-1.0 (V9.65.0): Pässe, die die Route berührt und die zur geplanten Zeit üblicherweise gesperrt sind oder Schnee haben können. */
  function passHinweise() {
    if (!route || !window.RPASS || sportDef().art !== "rad") return [];
    return window.RPASS.hinweise(route, new Date(ST.startUnix * 1000).getMonth() + 1);
  }
  /** Untere Leiste: km · ↑ · ↓ · Zeit (planer-leiste-1.0). */
  function renderMini() {
    const box = $("rp-mini"); if (!box) return;
    if (ST.busy) { box.innerHTML = `<span class="spin" role="img" aria-label="Route wird berechnet"></span>`; return; }
    if (ST.error) { box.innerHTML = `<span class="bad-t">Routing nicht möglich – Meldung oben</span>`; return; }
    if (!route) { box.textContent = ST.vias.length < 2 ? (ST.vias.length ? "Ziel antippen" : "Start antippen") : ""; return; }
    const ok = sim && !sim.unzureichend;
    const l = PS.leiste({ laenge_m: route.L, auf_m: route.profile.up, ab_m: route.profile.down, zeit_s: ok ? sim.moving_s : null });
    box.innerHTML = `<b>${esc(l.km)}</b> km · ↑ <b>${esc(l.auf)}</b> m · ↓ <b>${esc(l.ab)}</b> m · <b>${esc(l.zeit)}</b>${route.gezeichnet ? " · " + (route.quellen && route.quellen.spur > 1 ? (route.quellen.hand > 1 ? "eigene Spur, von Hand" : "eigene Spur") : "von Hand") : ""}`;
  }
  function renderKpis() {
    const box = $("rp-kpis");
    renderMini(); renderWxz();
    const leer = $("rpd-leer"); if (leer) leer.hidden = !!route;
    if (!route) { box.innerHTML = ""; return; }
    const P = route.profile, ok = sim && !sim.unzureichend;
    const pz = pauseShare();
    box.innerHTML = `<div><b>${km(route.L)}</b><span>km</span></div><div><b>${fmt(P.up)}</b><span>m Aufstieg</span></div><div><b>${fmt(P.down)}</b><span>m Abstieg</span></div>
      <div><b>${ok ? dur(sim.moving_s) : "–"}</b><span>${ok && sim.info.abfahrt_m ? "Aufstieg" : "Bewegung"}</span></div>
      <div><b>${ok ? (sportDef().art === "rad" || ST.sport === "wandern" || ST.sport === "skitour" ? fmt(route.L / sim.moving_s * 3.6, 1) : FK.pace(sim.moving_s / route.L * 1000)) : "–"}</b><span>${sportDef().art === "fuss" && ST.sport !== "wandern" ? "Ø /km" : "Ø km/h"}</span></div>
      <div><b>${ok ? dur(sim.moving_s * (1 + pz.share) + (pz.wegpunkte || 0)) : "–"}</b><span>mit Pausen</span></div>`;
  }
  function pauseShare() {
    const pw = RT.pausenSumme(pausenList());
    if (pw > 0) return { share: 0, wegpunkte: pw, text: `an Wegpunkten ${window.ZEIT.hms(pw)}` };     // keine Doppelzählung mit pauschal
    const fam = sportDef().art === "rad" ? "rad" : ST.sport === "wandern" ? "wandern" : ST.sport === "skitour" ? "skitour" : "lauf";
    const pz = (kal().pausen || {})[fam];
    if (ST.pause === "auto") return pz && isNum(pz.median) ? { share: pz.median, text: `wie bisher (${fmt(pz.median * 100)} %, ${pz.n} Einheiten ≥ 90 min)` } : { share: 0, text: "keine Daten" };
    const min = +ST.pause || 0;
    return { share: sim && sim.moving_s ? (min * 60) / sim.moving_s : 0, text: window.ZEIT.min(min) };
  }
  /** Welche Ansichten passen zur Route: ohne Wegnetz keine Belag/Zugang-Ansicht (Wegart nur mit Skitourenroute), Hangneigung
   *  bei Skitouren und im Winter zu Fuss. Alle Reiter umbrechen (V5.8), damit jeder ohne seitliches Wischen erreichbar ist. */
  const tabPasst = (k, t) => !(t.netz && route && route.gezeichnet && !(k === "wegart" && route.quellen && route.quellen.ski > 0)) && !(t.hang && !(ST.sport === "skitour" || winterFuss()));
  /** stufen-1.0: fünf Gruppen statt zehn Reiter; die Ansichten innerhalb einer Gruppe stehen als zweite Reihe darunter. */
  const GRUPPEN = [
    { k: "hoehe", label: "Höhe", keys: ["hoehe"] },
    { k: "steigung", label: "Steigung", keys: ["anstiege", "hang"] },
    { k: "weg", label: "Weg", keys: ["wegart", "belag", "zugang"] },
    { k: "wetter", label: "Wetter", keys: ["temp", "regen", "wind", "sonne"] },
    { k: "tempo", label: "Tempo", keys: ["tempo"] },
  ];
  const gruppeVon = (key) => GRUPPEN.find((g) => g.keys.includes(key));
  const letzteAnsicht = {};                                           // je Gruppe die zuletzt gewählte Ansicht
  function renderTabs() {
    if (!tabPasst(ST.activeAnalysisTab, TABS[ST.activeAnalysisTab])) { ST.activeAnalysisTab = "hoehe"; buildPieces(); }
    if (gruppeVon(ST.activeAnalysisTab).k === "wetter" && ST.activeAnalysisTab !== "temp") { ST.activeAnalysisTab = "temp"; buildPieces(); }     // wetter-beschriftet-1.0: keine Unterreiter, alle vier Kurven stehen in der Grafik
    const aktiv = gruppeVon(ST.activeAnalysisTab); letzteAnsicht[aktiv.k] = ST.activeAnalysisTab;
    const sicht = (g) => g.keys.filter((k) => tabPasst(k, TABS[k]));
    const gruppen = GRUPPEN.filter((g) => sicht(g).length);
    const knopf = (g) => {
      const vk = sicht(g), an = g === aktiv, einzel = vk.length === 1;
      const rep = an ? ST.activeAnalysisTab : g.k === "wetter" ? "temp" : (vk.includes(letzteAnsicht[g.k]) ? letzteAnsicht[g.k] : vk[0]);
      return `<button role="tab" id="${einzel ? "rpt-" + vk[0] : "rpg-" + g.k}" aria-selected="${an}" aria-controls="rp-legend" data-t="${rep}" data-g="${g.k}">${esc(einzel ? TABS[vk[0]].label : g.label)}</button>`;
    };
    const vk = sicht(aktiv);
    $("rp-tabs").innerHTML = gruppen.map(knopf).join("") + (vk.length > 1 && aktiv.k !== "wetter" ? `<div class="rp-subtabs" role="group" aria-label="${esc(aktiv.k === "wetter" ? "Karte einfärben nach" : aktiv.label)}">${vk.map((k) =>
      `<button role="tab" id="rpt-${k}" aria-selected="${k === ST.activeAnalysisTab}" aria-controls="rp-legend" data-t="${k}">${esc(TABS[k].label)}</button>`).join("")}</div>` : "");
  }
  function renderLegend() {
    const box = $("rp-legend"); if (!route) { box.innerHTML = ""; return; }
    const tab = ST.activeAnalysisTab;
    if (tab === "anstiege") {
      const row = (c) => `<tr class="${ST.selectedClimb === c.id ? "on" : ""}"><td><button class="rp-cl" data-c="${c.id}" aria-pressed="${ST.selectedClimb === c.id}">km ${km(c.d0)}–${km(c.d1)}</button><small>${fmt(c.e0)}–${fmt(c.e1)} m ü. M.</small></td><td>${km(c.len)} km</td><td>${fmt(c.hm)} m</td><td>${fmt(c.mittel * 100, 1)} %</td><td>${c.max != null ? fmt(c.max * 100, 1) + " %" : `<span title="${esc(c.max_grund)}">–</span>`}</td></tr>`;
      const tbl = (list, title) => `<h4>${title} <small>${list.length}</small></h4>${list.length ? `<div class="tbl-wrap"><table class="t rp-tbl"><thead><tr><th>Abschnitt</th><th>Länge</th><th>Hm</th><th>Ø</th><th>Max.</th></tr></thead><tbody>${list.map(row).join("")}</tbody></table></div>` : `<p class="hint">Keine (Schwelle: ≥ 25 Hm und ≥ 2,5 % im Mittel).</p>`}`;
      box.innerHTML = `<div id="rp-clcard"></div><details class="rp-empf"><summary>Alle Anstiege und Abfahrten (${climbs.up.length + climbs.down.length})</summary>${tbl(climbs.up, "Anstiege")}${tbl(climbs.down, "Abfahrten")}</details>` + `<p class="hint erkl">Glättung: Höhe auf 20 m abgetastet, Mittel über 100 m; Wendepunkte ab 15 m Umkehr. Max. = steilste 100 m, nur bei genügend dichten Höhenpunkten.</p>`;
      renderKletterKarte();
      return;
    }
    if (TABS[tab].wetter && !field) {
      box.innerHTML = `<p class="hint">${ST.wetter.status === "laedt" ? "Wetter wird geladen …" : "Für diese Ansicht braucht es die Wetterprognose entlang der Route (unten «Wetter laden»)."}</p>`;
      return;
    }
    if (tab === "tempo" && (!sim || sim.unzureichend)) { box.innerHTML = `<p class="hint">${esc(sim && sim.grund || "Keine Tempoberechnung.")}</p>`; return; }
    if (tab === "hang" && !(HANG.H && HANG.key === route.id)) { box.innerHTML = `<p class="hint">${HANG.status === "laedt" ? '<span class="spin" aria-hidden="true"></span> Höhenraster wird geladen …' : HANG.status === "fehler" ? "Höhenraster nicht erreichbar: Hangneigung unbekannt." : "Hangneigung wird berechnet …"}</p>`; return; }
    const defs = TABS[tab].cats();
    const order = Object.keys(defs);
    const wb = TABS[tab].wetter ? wetterBlock(tab) : null;           // V9.51.0 wetter-reihe-1.0: Kopfzeile, Symbole, Windanteile, Empfehlungen
    if (wb) { box.innerHTML = wb.kopf + wb.fuss; return; }          // wetter-beschriftet-1.0: Zahlen und Beschriftung stehen in der Grafik, darunter nur die Kopfzeile
    const rows = stats.slice().sort((a, b) => (order.indexOf(a.cat) - order.indexOf(b.cat)) || b.len - a.len);
    const total = rows.reduce((s, x) => s + x.pct, 0);
    box.innerHTML = (wb ? wb.kopf : "") + `<div class="rp-bar" aria-hidden="true">${rows.map((r) => `<span style="flex:${r.len};background:${(defs[r.cat] || UNK).color}" class="${ST.selectedCat === r.cat ? "on" : ""}"></span>`).join("")}</div>
      <ul class="rp-cats">${rows.map((r) => `<li><button data-k="${esc(r.cat)}" aria-pressed="${ST.selectedCat === r.cat}"><span class="sw" style="background:${(defs[r.cat] || UNK).color}"></span>${esc((defs[r.cat] || UNK).label)}<b>${km(r.len)} km</b><i>${fmt(r.pct, r.pct < 1 ? 1 : 0)} %</i></button></li>`).join("")}</ul>
      ${tab === "zugang" ? `<p class="hint erkl rp-def"><b>Was heisst «Erlaubt?»</b> ${esc(RT.ZUGANG_TEXT)}</p>` : ""}
      <p class="hint erkl">Summe ${fmt(total, 0)} %. ${TABS[tab].netz ? "Quelle: OSM-Merkmale der Routing-Antwort; ohne Angabe = unbekannt (nicht geraten); von Hand gezeichnete Stücke = nicht geprüft." : TABS[tab].wetter ? `Quelle: Open-Meteo, je Abschnitt zur geschätzten Durchfahrtszeit.${tab === "wind" ? windText() : tab === "sonne" ? " UV-Stufen nach WHO; nachts und im Winter ist der Index oft 0." : ""}` : tab === "tempo" ? "Quelle: Tempomodell unten." : tab === "hang" ? `Neigung des Geländes an der Linie und 20 m daneben (nicht der Steigung der Spur): ${esc(HANG.H.quelle)}. Klassen nach SLF: ab 30° steil (Lawinengelände), ab 35° sehr steil, ab 40° extrem steil; 25–30° als Hinweis, weil die Gradgrenzen Richtwerte sind und das Raster kurze Steilstufen glättet. Keine Lawinenbeurteilung.` : "Steigung je 20 m aus der geglätteten Höhe."} Antippen hebt alle Abschnitte hervor.</p>` + (wb ? wb.fuss : "");
  }
  /** V9.51.0 wetter-reihe-1.0: Schritte (je 20 m) mit Wetter zur Durchfahrtszeit für js/route-wetter.js. */
  function wetterSchritte() {
    if (!route || !field || !sim || sim.unzureichend) return [];
    const P = route.profile, pa = pausenList(), out = [];
    for (let k = 0; k < P.n; k++) {
      const w = wxAt(k);
      out.push({ ds: P.d[k + 1] - P.d[k], dt: sim.t[k + 1] - sim.t[k], temp: w ? w.temp : null, regen: w ? w.regen : null, pop: w ? w.pop : null,
        boe: w && isNum(w.gust) ? w.gust * 3.6 : null, along: w && isNum(w.along) ? w.along * 3.6 : null, uvi: w ? w.uvi : null, sonne: w ? w.sonne : null,
        unix: ST.startUnix + sim.t[k] + RT.pauseBefore(pa, P.d[k]) });
    }
    return out;
  }
  /** Auswertung des Wetters (Kopfzeile, Windanteile, Empfehlungen), je Route, Start und Tempo nur einmal gerechnet. */
  let WA = { key: null, a: null };
  function wetterAus() {
    if (!route || !field || !sim || sim.unzureichend) return null;
    const key = [route.id, ST.startUnix, sim.moving_s, (ST.pausen || []).join(",")].join("|");
    if (WA.key === key) return WA.a;
    const sch = wetterSchritte(); if (!sch.length) return null;
    const ende = endeUnix(), tag = field.sonnenTag ? field.sonnenTag(ST.startUnix) : null;
    const a = RW.auswerten(sch, { dauerS: isNum(ende) ? ende - ST.startUnix : null, laengeM: route.L, fahrS: sim.moving_s, sonne: tag, startUnix: ST.startUnix, endeUnix: ende,
      aufText: tag ? RS.uhr(tag.auf) : "", unterText: tag ? RS.uhr(tag.unter) : "" });
    WA = { key, a };
    return a;
  }
  /** werte-im-graf-1.0 (V9.70.0): unter dem Diagramm nur noch aufklappbar «Zum Mitnehmen» und die Erklärung hinter dem «i»; Ø-Temperatur, Regensumme und Windanteile
   *  stehen an den Streifen im Diagramm selbst (overlayStreifen), die Werte an der Cursor-Stelle in den Streifen (drawCursor). */
  function wetterBlock(tab) {
    const a = wetterAus(); if (!a) return null;
    const em = a.empfehlungen.length ? `<details class="rp-empf"><summary>Zum Mitnehmen (${a.empfehlungen.length})</summary><ul>${a.empfehlungen.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></details>` : "";
    const erkl = `Blau = Rückenwind (schiebt), rot = Gegenwind (bremst), jeweils in Fahrtrichtung; auf der Karte zeigen die Pfeile, wohin der Wind weht. UV-Index = Stärke der UV-Strahlung (0–11+), nicht die Sonnenzeit; ab 3 lohnt sich Sonnenschutz, nachts ist er 0. Regen in mm pro Stunde.${ST.sport === "skitour" ? " Wind gilt für 10 m über Boden; keine Lawinen- oder Schneeaussagen." : ""}`;
    return { kopf: "", fuss: em + `<p class="hint erkl">Prognose (Open-Meteo), grobes Raster; im Gelände kann es anders sein. ${esc(erkl)}</p>` };
  }
  function windText() {
    const A = windArrowsNow(); if (!A.length) return field && sim && !sim.unzureichend ? " Karte: keine Windpfeile – Wind auf der ganzen Strecke unbekannt oder windstill." : "";
    const pick = A.length > 3 ? [A[0], A[Math.floor(A.length / 2)], A[A.length - 1]] : A;
    const n = windPos().length, fehlt = n - A.length;
    return ` Karte: Pfeile zeigen, wohin der Wind weht (aus W → Pfeil nach Osten), grösser = stärker. ${pick.map((a) => `km ${km(a.d)}: ${fmt(a.speed * 3.6)} km/h aus ${a.aus}`).join(" · ")}.${fehlt ? ` An ${fehlt} von ${n} Stellen kein Pfeil: Wind unbekannt oder windstill.` : ""}`;
  }
  function renderInt() {
    const box = $("rp-int");
    if (!route) { box.hidden = true; return; }
    box.hidden = false;
    const def = sportDef(), m = ST.effortMode;
    const LAB = { watt: "Watt", hf: "Puls", pace: "Pace", faktor: "Tempo", hmh: "Hm/h" };
    const R = range(m);
    const val = ST.effortValue;
    const shown = m === "pace" ? FK.pace(val) : fmt(val);
    const unit = { watt: "W", hf: "bpm", pace: "min/km", faktor: "% pers.", hmh: "Hm/h" }[m];
    let res = "";
    if (!sim) res = "";
    else if (sim.unzureichend) res = `<div class="verdict warn">${esc(sim.grund)}</div>`;
    else {
      const pz = pauseShare(), pw = pz.wegpunkte || 0, arr = ST.startUnix + sim.moving_s * (1 + pz.share) + pw;
      const band = sim.band || [sim.moving_s, sim.moving_s];
      res = `<div class="rp-res"><div><span>Bewegungszeit</span><b>${dur(sim.moving_s)}</b><small><span class="nw">${dur(band[0])}</span>–<span class="nw">${dur(band[1])}</span></small></div>
        <div><span>Ankunft</span><b>${clock(arr)}</b><small>${clock(ST.startUnix + band[0] * (1 + pz.share) + pw)}–${clock(ST.startUnix + band[1] * (1 + pz.share) + pw)}</small></div>
        <div><span>Ø ${def.art === "fuss" && ST.sport !== "wandern" ? "Pace" : "Tempo"}</span><b>${def.art === "fuss" && ST.sport !== "wandern" ? FK.pace(sim.moving_s / route.L * 1000) : fmt(route.L / sim.moving_s * 3.6, 1)}</b><small>${def.art === "fuss" && ST.sport !== "wandern" ? "min/km" : "km/h"}</small></div></div>
        <p class="hint erkl">${esc(sim.info.modell)}${sim.info.korrektur ? " · " + esc(sim.info.korrektur.text) : ""} · Band: ${esc(sim.fehler.quelle)} ±${fmt(sim.fehler.rel * 100)} %${sim.wind && sim.wind.status === "Prognose" ? ", Wind aus Prognose" : ""}. ${sim.info.hinweise.map(esc).join(" ")}</p>${windHinweis(sim)}`;
    }
    const kOk = (m === "hf" && hfCal()) ? hfCal() : null;
    const calNote = m === "hf" ? (kOk && kOk.ok ? `<p class="hint erkl">Kalibrierung: ${kOk.n} Blöcke aus ${kOk.n_aktiv} Einheiten, Hold-out-Fehler ±${fmt(kOk.mae)} ${esc(kOk.einheit_fehler)} (ohne Puls ±${fmt(kOk.mae_konstant)})${kOk.schwach ? " – schwacher Zusammenhang" : ""}. Bereich ${fmt(kOk.x_bereich[0])}–${fmt(kOk.x_bereich[1])} bpm.</p>` : `<p class="hint">Unzureichende Daten für eine persönliche Puls-Kalibrierung.</p>`) : "";
    const outside = m === "hf" && kOk && kOk.ok && (val < kOk.x_bereich[0] - 3 || val > kOk.x_bereich[1] + 3);
    box.innerHTML = `<div class="rp-int-head"><h3>Intensität</h3><div class="seg" role="group" aria-label="Eingabe">${def.modi.map((x) => `<button data-m="${x}" aria-pressed="${x === m}">${LAB[x]}</button>`).join("")}</div></div>
      <div class="rp-dial"><button class="btn icon" id="rp-minus" aria-label="weniger">−</button>
        <label class="rp-val"><input id="rp-num" type="${m === "pace" ? "text" : "number"}" inputmode="${m === "pace" ? "text" : "numeric"}" value="${shown}" aria-label="${LAB[m]} (${unit})"><span>${unit}</span></label>
        <button class="btn icon" id="rp-plus" aria-label="mehr">+</button></div>
      <input type="range" id="rp-range" min="${R[0]}" max="${R[1]}" step="${R[2]}" value="${val}" aria-label="${LAB[m]}" ${m === "pace" ? 'style="direction:rtl"' : ""}>
      ${outside ? `<p class="hint warn-t">Ausserhalb der kalibrierten Werte: grössere Unsicherheit.</p>` : ""}${calNote}
      ${res}`;
    bindInt();
  }
  /** Fahrzeit ohne (vollständigen) Wind: ausdrücklich sagen und das Band erklären (zeit-rt-1.2). */
  function windHinweis(sim) {
    const W = sim && sim.wind; if (!W || W.status === "Prognose") return "";
    const grund = W.status === "keine Prognose" ? (ST.wetter && ST.wetter.status === "fehler" ? "Wetterdienst nicht erreichbar" : "keine Wetterprognose geladen")
      : W.status === "unbekannt" ? "Prognose ohne Winddaten" : `Winddaten fehlen auf ${km(W.unbekannt_m)} km (${fmt(W.anteil * 100)} % der Strecke)`;
    return `<p class="hint warn-t"><b>Wind ${W.status === "teilweise" ? "teilweise " : ""}nicht berücksichtigt</b> (${grund}): ${W.status === "teilweise" ? "dort ohne Wind gerechnet" : "ohne Wind gerechnet"}, vereinfachte Schätzung. Das Band enthält dafür ±7 km/h Gegen- bis Rückenwind (±2 m/s auf Fahrhöhe)${W.status === "teilweise" ? " auf diesen Abschnitten" : ""}.</p>`;
  }
  function pauseShareText() {
    const fam = sportDef().art === "rad" ? "rad" : ST.sport === "wandern" ? "wandern" : ST.sport === "skitour" ? "skitour" : "lauf";
    const pz = (kal().pausen || {})[fam];
    return pz && isNum(pz.median) ? `wie bisher (+${fmt(pz.median * 100)} %)` : "wie bisher (keine Daten)";
  }
  function hfCal() { const K = kal(), def = sportDef(); return def.art === "rad" ? K.rad_hf_w : def.art === "ski" ? K.skitour_hf_vam : ST.sport === "wandern" ? K.wandern_hf_vam : K.lauf_hf_pace; }
  function range(m) {
    if (m === "watt") return [60, 420, 5];
    if (m === "hf") return [90, 195, 1];
    if (m === "pace") return [180, 720, 5];
    if (m === "faktor") return [50, 160, 5];
    return [150, 1200, 10];
  }
  function localInput(u) { const p = FK.zurichParts(u); return `${p.date}T${String(p.hh).padStart(2, "0")}:${String(p.mm).padStart(2, "0")}`; }
  function bindInt() {
    const R = range(ST.effortMode);
    const set = (v, src) => {
      v = Math.max(R[0], Math.min(R[1], Math.round(v / R[2]) * R[2]));
      if (v === ST.effortValue && src !== "force") return;
      ST.effortValue = v; saveEffort();
      effortChanged();
    };
    $("rp-minus").onclick = () => set(ST.effortValue - R[2] * (ST.effortMode === "pace" ? -1 : 1));
    $("rp-plus").onclick = () => set(ST.effortValue + R[2] * (ST.effortMode === "pace" ? -1 : 1));
    $("rp-range").oninput = (e) => set(+e.target.value);
    $("rp-num").onchange = (e) => { const t = e.target.value.trim(); const v = ST.effortMode === "pace" ? paceIn(t) : +t; if (isNum(v)) set(v, "force"); else e.target.value = ST.effortMode === "pace" ? FK.pace(ST.effortValue) : ST.effortValue; };
    $("rp-int").querySelectorAll("[data-m]").forEach((b) => (b.onclick = () => { ST.effortMode = b.dataset.m; const all = S.get("effort", {}); const mine = all[ST.sport] || {}; ST.effortValue = isNum(mine[ST.effortMode]) ? mine[ST.effortMode] : defaultValue(ST.effortMode); saveEffort(); effortChanged(); }));
  }
  /* ---------- Wandern/Trail (wegende-1.0): Lücke zum Wegnetz zeigen, auf Wunsch von Hand schliessen ---------- */
  function wegendeUebernehmen(i, weg) {
    // Abschnitt i (A → B) endet am Wegende: Wegende als Punkt vor B einfügen, Wegende → B von Hand
    const v = ST.vias.slice(); einfuegen(v, i + 1, [weg[0], weg[1]], "Wegende");
    ST.handNach = ST.handNach.map((x, k) => (k === i + 1 ? true : x));          // Wegende → Punkt von Hand
    ST.wegende = null;
    setVias(v, "Wegende gesetzt", { fit: false });
    live("Bis zum Wegende geroutet; der Rest ist von Hand gezeichnet. Weitere Punkte kommen in diesen Abschnitt.");
  }
  function renderGap() {
    const box = $("rp-gap"); if (!box) return;
    const L = route && sportDef().art === "fuss" ? (ST.luecken || []) : [];
    if (!L.length) { box.hidden = true; box.innerHTML = ""; return; }
    box.hidden = false;
    const n = ST.vias.length;
    box.innerHTML = `<div class="rp-card rp-warncard"><b>Kein Weg bis ${L.length === 1 ? "Punkt " + viaLabel(L[0].i, n) : L.length + " Punkte"}</b>
      <p class="hint erkl">Die Route folgt den Wegen so weit wie möglich und endet am Wegende (roter Punkt auf der Karte); dein Punkt ist rot umrandet. Dazwischen zeichne ich keine Linie. Wenn du weiter willst: Lücke von Hand schliessen und mit weiteren Punkten präzisieren – dieser Teil ist dann «von Hand» (nicht geprüft, kein Weg, Gelände selbst beurteilen).</p>
      <ul class="rp-gl">${L.map((g) => `<li><span>Punkt ${viaLabel(g.i, n)}: <b>${g.m >= 1000 ? km(g.m) + " km" : fmt(g.m) + " m"}</b> neben dem nächsten Weg${g.m > 1500 ? " – sehr weit, stimmt der Punkt?" : ""}</span><button class="btn" data-gap="${g.i}">Lücke von Hand schliessen</button></li>`).join("")}</ul></div>`;
    box.querySelectorAll("[data-gap]").forEach((b) => (b.onclick = () => {
      const g = L.find((x) => x.i === +b.dataset.gap); if (!g) return;
      const r = RT.lueckeSchliessen(ST.vias, g.i, g.weg, { names: par("names"), pausen: par("pausen"), handNach: par("handNach") });
      ST.names = r.names; ST.pausen = r.pausen; ST.handNach = r.handNach;
      setVias(r.vias, "Lücke von Hand", { fit: false });
      live(`Lücke bei Punkt ${viaLabel(g.i, n)} von Hand geschlossen. Tippe in die Karte, um die Linie dort zu präzisieren.`);
    }));
  }
  /* ---------- Skitour (skiroute-1.0): Zustimmung, Abschnitte, Skitourenrouten auf der Karte ---------- */
  function overlay(k, on) { const b = document.querySelector(`[data-ov="${k}"]`); if (b && (b.getAttribute("aria-pressed") === "true") !== on && b.getAttribute("aria-disabled") !== "true") b.click(); }
  function renderSki() {
    const box = $("rp-ski"); if (!box) return;
    if (ST.sport !== "skitour") { box.hidden = true; return; }
    box.hidden = false;
    const c = consent();
    if (!c.skirouten) {
      box.innerHTML = `<div class="rp-card"><b>Skitourenrouten von swisstopo/SAC nutzen?</b>
        <p class="hint erkl">Dann folgt die Linie zwischen deinen Punkten den hinterlegten Skitourenrouten (Karte «Skitouren»), wo es welche gibt. Dafür wird ein Rechteck um deine Punkte (Schweizer Koordinaten, ohne Namen oder Konto) an swisstopo (api3.geo.admin.ch) gesendet. Ohne Zustimmung bleibt die Linie von Hand gezeichnet.</p>
        <div class="row"><button class="btn primary" id="rp-ski-ok">Zustimmen und Skitourenrouten nutzen</button></div></div>`;
      $("rp-ski-ok").onclick = () => { S.set("consent", Object.assign(consent(), { skirouten: true, skirouten_am: new Date().toISOString() })); overlay("skitouren", true); if (ST.vias.length >= 2) reroute(false); else renderSki(); };
      return;
    }
    const inf = route && route.skiInfo ? route.skiInfo : [], n = ST.vias.length;
    const st = SKI.status === "laedt" ? '<span class="spin" aria-hidden="true"></span> Skitourenrouten werden geladen …' : SKI.status === "fehler" ? `Skitourenrouten nicht erreichbar${skiFehlerZusatz()} – Linie von Hand.` : SKI.status === "leer" ? "Im Ausschnitt gibt es keine Skitourenroute – Linie von Hand." : SKI.status === "ok" ? `${SKI.n} Skitourenroute${SKI.n === 1 ? "" : "n"} im Ausschnitt.` : "";
    box.innerHTML = `<div class="rp-card"><b>Skitour: Linie aus Skitourenrouten, eigenen Spuren und von Hand</b>
      <p class="hint">${st}</p>
      ${inf.length ? `<ol class="rp-skil">${inf.map((x) => `<li><span class="rp-pin sm" aria-hidden="true">${viaLabel(x.i, n)}</span>→<span class="rp-pin sm" aria-hidden="true">${viaLabel(x.i + 1, n)}</span> ${x.ski ? `<b>Skitourenroute</b> ${esc(x.namen.join(", ") || "")} <small>${km(x.len)} km</small>` : x.spur ? `<b>${esc(window.RSP.text(x.spur, true))}</b> <small>${km(x.len)} km, nicht geprüft</small>` : `<b>von Hand</b> <small>${esc(x.grund.replace(/: von Hand$/, ""))}</small>`}</li>`).join("")}</ol>` : ""}
      <p class="hint erkl">Quelle: swisstopo-Ebene «Skitourenrouten» (mit dem SAC, jährlich auf Wildverträglichkeit geprüft) – nicht markiert und keine Aussage über Lawinen oder Verhältnisse; swisstopo übernimmt keine Haftung. Anschlüsse von deinem Punkt zur Route, eigene Spuren und Abschnitte ohne Route sind gestrichelt (nicht geprüft). Wo keine Skitourenroute trägt, folge ich einer deiner früheren Skitouren, wenn eine bei beiden Punkten höchstens 30 m daneben liegt (Schalter unter «Mehr»). Mit «→ von Hand» im Wegpunkt-Verzeichnis wählst du für einen Abschnitt bewusst deine eigene Linie.</p>
      <div class="row"><button class="btn" id="rp-ski-ov">Karte: Skitourenrouten ${document.querySelector('[data-ov="skitouren"][aria-pressed="true"]') ? "ausblenden" : "einblenden"}</button><button class="btn" id="rp-hang-ov">Karte: Hangneigung über 30° ${document.querySelector('[data-ov="hang30"][aria-pressed="true"]') ? "ausblenden" : "einblenden"}</button></div></div>`;
    $("rp-ski-ov").onclick = () => { const on = !document.querySelector('[data-ov="skitouren"][aria-pressed="true"]'); overlay("skitouren", on); setTimeout(renderSki, 400); };
    $("rp-hang-ov").onclick = () => { const on = !document.querySelector('[data-ov="hang30"][aria-pressed="true"]'); overlay("hang30", on); setTimeout(renderSki, 400); };
  }
  /* ---------- MTB (mtb-abfahrt-1.0): Aufstieg auf Forstwegen, Abfahrt wählen ---------- */
  function renderMtb() {
    const box = $("rp-mtb"); if (!box) return;
    if (ST.sport !== "mtb" || !route || route.gezeichnet || ST.busy) { box.hidden = true; return; }
    const sig = sigOf();
    if (MTB.key !== sig) MTB = { key: sig, busy: false, list: null, chosen: null, fehler: null };
    const basis = MTB.basis || route, H = RT.hoechsterPunkt(basis), n = ST.vias.length;
    const hin = mtbHinweis();
    if (H.am_ende || H.am_start || H.ab < 30) { box.innerHTML = hin; box.hidden = !hin; return; }       // beginnt die Route am höchsten Punkt, gibt es keinen Umkehrpunkt zu setzen
    box.hidden = false;
    if (H.via == null) {
      box.innerHTML = hin + `<div class="rp-card"><b>Abfahrt wählen</b><p class="hint">Höchster Punkt bei km ${km(H.d)} (${fmt(H.ele)} m ü. M.), danach ${fmt(H.ab)} Hm bergab. Setze ihn als Umkehrpunkt, dann prüfe ich die Abfahrt über Singletrail, eine andere Strasse oder den gleichen Weg.</p>
        <div class="row"><button class="btn primary" id="rp-mtb-top">Höchsten Punkt als Umkehrpunkt setzen</button></div></div>`;
      $("rp-mtb-top").onclick = () => { const v = ST.vias.slice(), ll = [+H.lon.toFixed(6), +H.lat.toFixed(6)]; einfuegen(v, RT.einfuegeIndex(v, ll, route), ll, "Höchster Punkt"); setVias(v, "Umkehrpunkt gesetzt", { fit: false }); };
      return;
    }
    const top = ST.names && ST.names[H.via] ? ST.names[H.via] : "Punkt " + viaLabel(H.via, n);
    const kopf = `<b>Abfahrt ab «${esc(top)}»</b><p class="hint">${("trail" in ST.opts ? ST.opts.trail : true) ? `Weg bis km ${km(H.d)} mit Singletrails (${fmt(H.auf)} Hm)` : `Aufstieg bis km ${km(H.d)} über Forst- und Kieswege (${fmt(H.auf)} Hm)`}. Abfahrt ${fmt(H.ab)} Hm bergab – wählbar:</p>`;
    if (!MTB.list) {
      box.innerHTML = hin + `<div class="rp-card">${kopf}<div class="row"><button class="btn primary" id="rp-mtb-go" ${MTB.busy ? "disabled" : ""}>${MTB.busy ? '<span class="spin" aria-hidden="true"></span> Abfahrten werden gesucht …' : "Abfahrten prüfen (Singletrail, andere Strasse, gleicher Weg)"}</button></div>
        ${MTB.fehler ? `<p class="verdict unsure">${esc(MTB.fehler)}</p>` : ""}<p class="hint erkl">Je Abfahrt eine Anfrage an BRouter pro Abschnitt; Singletrail mit dem MTB-Profil (reine Fusswege gesperrt), andere Strasse mit Sperrpunkten auf deinem Aufstieg.</p></div>`;
      const go = $("rp-mtb-go"); if (go) go.onclick = () => sucheAbfahrten(H);
      return;
    }
    // je Abfahrt eine Karte statt einer breiten Tabelle (auf dem Handy ohne Wischen lesbar)
    const z = (o) => { const K = o.K, on = o.route === route;
      const belag = [["Natur", K.natur_m], ["Kies", K.kies_m], ["Asphalt", K.asphalt_m]].filter((x) => x[1] > 1).map((x) => `${x[0]} ${km(x[1])} km`).join(" · ") || "–";
      const erl = K.unklar_m + K.verboten_m + K.schieben_m > 20 ? `<span class="warn-t">${[["verboten", K.verboten_m], ["schieben", K.schieben_m], ["unklar", K.unklar_m]].filter((x) => x[1] > 20).map((x) => `${x[0]} ${km(x[1])} km`).join(" · ")}</span>` : "ok";
      const skala = K.trail_m > 1 ? (K.mtbMax ? ` (Skala bis ${K.mtbMax}${K.ohne_skala_m > 50 ? `, ${km(K.ohne_skala_m)} km ohne Angabe` : ""})` : " (MTB-Skala: keine Angabe)") : "";
      const F = RT.mtbAnstiege(o.route).abfahrt, B = F.pfad_m > 50 ? abfahrtBilanz(o.route, F) : null;
      const gef = !B ? "" : `<div class="rp-mo-k"><span>Gefahren</span>${B.selbst_m > 20 ? `${km(B.selbst_m)} von ${km(F.pfad_m)} km Pfad-Abfahrt${B.zuletzt && window.RSP ? ` (${window.RSP.datum(B.zuletzt)})` : ""}` : "noch nie selbst"}</div>`;
      return `<div class="rp-mo${on ? " on" : ""}"><div class="rp-mo-h"><span class="rp-altnr abfahrt">${o.nr}</span> <b>${esc(o.label)}</b>${on ? '<span class="sel">gewählt</span>' : `<button class="btn rp-vbtn" data-mtb="${o.k}" aria-label="Abfahrt «${esc(o.label)}» wählen">Wählen</button>`}</div>
        ${o.doppelt ? `<small class="muted">${o.fast ? "grösstenteils " : ""}gleich wie «${esc(o.doppelt)}»</small>` : ""}
        <div class="rp-mo-k">${km(K.L)} km · ↓ ${fmt(K.ab)} Hm · Trail ${fmt(K.trail_pct)} %${skala}</div>
        <div class="rp-mo-k"><span>Belag</span>${belag}</div>${gef}
        <div class="rp-mo-k"><span>Erlaubt?</span>${erl}${K.einbahn_m > 20 ? ` · <span class="warn-t">Einbahn ${km(K.einbahn_m)} km</span>` : ""}</div></div>`; };
    box.innerHTML = hin + `<div class="rp-card">${kopf}
      <div class="rp-mol">${MTB.list.map(z).join("")}</div>
      <p class="hint erkl">Grau auf der Karte (Buchstabe antippen = wählen). Trail = Pfade laut OSM, MTB-Skala S0–S5 aus OSM (fehlt oft: «keine Angabe», nie geraten). «Unklar» = Pfad ohne Velo-Angabe: kantonale Regel und Signalisation prüfen. ${MTB.list.some((o) => o.k === "gleich") ? "Gleicher Weg = dein Aufstieg rückwärts (Einbahnen werden gemeldet)." : ""}</p></div>`;
    box.querySelectorAll("[data-mtb]").forEach((b) => (b.onclick = () => waehleAbfahrt(b.dataset.mtb)));
  }
  /** mtb-selbst-1.0: je Route einmal rechnen (nur eigene Mountainbike-Fahrten, bleibt im Gerät). */
  const BILANZ = new WeakMap();
  function abfahrtBilanz(r, F) {
    if (!window.RSP) return { selbst_m: 0, selbst_schwer_m: 0, nicht_m: F.pfad_m, belegt_m: F.belegt_m, ohne_beleg_m: F.ohne_beleg_m, zu_schwer_m: F.zu_schwer_m, zuletzt: "" };
    if (!BILANZ.has(r)) BILANZ.set(r, window.RSP.abfahrtBilanz(r, F, C.D ? C.D.activities : []));
    return BILANZ.get(r);
  }
  /** mtb-anstieg-1.0: was die Prüfung der Route gefunden hat (Anstiege über Pfade, Abfahrten über Pfade mit und ohne Beleg) – nichts geraten. */
  function mtbHinweis() {
    if (ST.sport !== "mtb" || !route || route.gezeichnet) return "";
    const A = RT.mtbAnstiege(route), K = route.mtbKorrektur, trail = "trail" in ST.opts ? ST.opts.trail : true, teile = [];
    if (A.stellen.length) {
      const wo = A.stellen.slice(0, 4).map((st) => "km " + km(st.d0)).join(", ") + (A.stellen.length > 4 ? " …" : "");
      const was = [A.tragen_m ? `tragen ${km(A.tragen_m)} km` : "", A.schieben_m ? `schieben ${km(A.schieben_m)} km` : ""].filter(Boolean).join(" · ");
      teile.push(`<p class="verdict unsure"><b>Anstieg über Pfad:</b> ${A.stellen.length === 1 ? "eine Stelle" : A.stellen.length + " Stellen"} (${was}) bei ${wo}.${K && K.versucht ? " Eine Umfahrung wurde gesucht, BRouter fand keine bessere Linie." : ""}${trail ? " Mit «Singletrails bevorzugen» aus führt die Route über Forst- und Kieswege." : ""}</p>`);
    } else if (K && K.versucht && K.vorher_m > 0) {
      teile.push(`<p class="hint"><b>Anstiege fahrbar:</b> ${km(K.vorher_m)} km Anstieg über Pfade zum Schieben oder Tragen wurden umfahren${K.umweg_m > 50 ? ` (${K.umweg_m > 0 ? "+" : "−"}${km(Math.abs(K.umweg_m))} km)` : ""}.</p>`);
    }
    const F = A.abfahrt;
    if (F.pfad_m > 50) {                       // mtb-selbst-1.0: zuerst, was du selbst schon gefahren bist; für den Rest sagt nur OSM etwas
      const B = abfahrtBilanz(route, F);
      const eigen = B.selbst_m > 20 ? `selbst gefahren ${km(B.selbst_m)} km${B.zuletzt && window.RSP ? ` (zuletzt ${window.RSP.datum(B.zuletzt)})` : ""}` : "noch keine selbst gefahren";
      const osm = [["Skala bis S3", B.belegt_m], ["ohne Angabe", B.ohne_beleg_m], ["über S3, zu schwer", B.zu_schwer_m]].filter((x) => x[1] > 20).map((x) => `${x[0]} ${km(x[1])} km`).join(" · ");
      teile.push(`<p class="hint rp-selbst"><b>Abfahrten über Pfade:</b> ${eigen}${B.selbst_m > 20 && B.nicht_m > 20 ? `, nicht selbst gefahren ${km(B.nicht_m)} km` : ""}.${osm ? ` Nicht selbst gefahren laut OSM: ${osm}.` : ""}${B.selbst_schwer_m > 20 ? " Auf deiner Spur liegen Stellen über S3; ob du dort geschoben hast, sagt sie nicht." : ""}</p>`);
    }
    return teile.length ? `<div class="rp-card">${teile.join("")}</div>` : "";
  }
  /** mtb-anstieg-1.0: Route mit dem MTB-Profil prüfen; Pfadabschnitte im Anstieg, die man schieben oder tragen müsste, mit Sperrpunkten (höchstens zwei Runden) umfahren.
   *  Die neue Linie gilt nur, wenn sie weniger Tragen und Schieben hat und nicht viel länger ist (RT.mtbBesser); sonst bleibt die erste. */
  async function mtbKorrigieren(x, ep, vias, hand, my) {
    const eng = x.eng, meta = { sport: "mtb", engine: eng.engine };
    const r0 = RT.buildRoute(x.legs, vias, meta), A0 = RT.mtbAnstiege(r0), m0 = A0.tragen_m + A0.schieben_m;
    const info = { versucht: false, runden: 0, stellen: A0.stellen.length, vorher_m: m0, nachher_m: m0, umweg_m: 0 };
    x.mtbKorrektur = info;
    if (!A0.stellen.length) return;
    info.versucht = true;
    let beste = { legs: x.legs, route: r0, A: A0 }, aktuell = beste, sperren = [];
    const frei = vias.map((v) => [v[0], v[1]]);
    for (let runde = 1; runde <= RT.MTB_ANSTIEG.runden && aktuell.A.stellen.length; runde++) {
      sperren = sperren.concat(RT.mtbSperren(aktuell.route, aktuell.A.stellen, { frei }));
      if (!sperren.length) break;
      let legs; try { legs = await legsFor(ep, eng, vias, { hand, nogos: RT.nogoParam(sperren) }); } catch (e) { break; }
      if (my !== job) return;
      const r = RT.buildRoute(legs, vias, meta); if (r.unvollstaendig) break;
      const A = RT.mtbAnstiege(r); info.runden = runde; aktuell = { legs, route: r, A };
      if (RT.mtbBesser(beste.A, A, A0)) beste = aktuell;
    }
    x.legs = beste.legs; info.nachher_m = beste.A.tragen_m + beste.A.schieben_m; info.umweg_m = Math.round(beste.route.L - r0.L);
    info.vorher_m = m0;
  }
  function waehleAbfahrt(k) {
    const o = MTB.list && MTB.list.find((x) => x.k === k); if (!o) return;
    MTB.chosen = k; route = o.route; ST.activeRouteId = route.id;
    afterRoute(false);
    live(`Abfahrt «${o.label}» gewählt.`);
  }
  async function sucheAbfahrten(H) {
    if (!route || MTB.busy) return;
    const sig = sigOf(), basis = route, ep = S.get("endpoint", RT.ENDPOINT), vias = ST.vias.slice(), t = H.via, hand = par("handNach");
    MTB = { key: sig, busy: true, list: null, chosen: null, fehler: null, basis }; renderMtb();
    const auf = RT.legsAusRoute(basis).slice(0, t), ab = vias.slice(t), abHand = hand.slice(t, vias.length - 1);
    const voll = (legs) => RT.buildRoute(auf.concat(legs), vias, { sport: "mtb", engine: basis.engine, prov: basis.prov });
    const kand = [{ k: "plan", nr: "P", label: "Wie geplant (Forstwege)", route: basis }];
    const top = [vias[t][0], vias[t][1]], ziel = vias[vias.length - 1];
    try { kand.push({ k: "trail", nr: "S", label: "Singletrail", route: voll(await legsFor(ep, RT.MTB_TRAIL, ab, { hand: abHand })) }); } catch (e) { kand.push({ k: "trail", fehlt: (e.e && e.e.message) || "keine Verbindung mit dem MTB-Profil" }); }
    const sperren = RT.abfahrtSperren(basis, 0, H.d, { frei: [top, ziel] });
    if (sperren.length) {
      try { kand.push({ k: "strasse", nr: "A", label: "Andere Strasse", route: voll(await legsFor(ep, RT.MTB_STRASSE, ab, { hand: abHand, nogos: RT.nogoParam(sperren) })) }); } catch (e) { kand.push({ k: "strasse", fehlt: "ohne deinen Aufstieg findet BRouter keine andere erlaubte Verbindung" }); }
    }
    if (ab.length === 2 && RT.hav(vias[0][0], vias[0][1], ziel[0], ziel[1]) <= 60) {
      const zur = RT.umkehrLeg(RT.legsZuEinem(auf));
      kand.push({ k: "gleich", nr: "G", label: "Gleicher Weg zurück", route: voll([zur]) });
    }
    if (MTB.key !== sig) return;
    const ok = kand.filter((o) => o.route);
    for (const o of ok) { o.K = RT.trailKennzahlen(o.route, o.route.vias[t].d, o.route.L); o.route.mtbAbfahrt = o.k; }
    // nur die Abfahrten vergleichen (der Aufstieg ist bei allen gleich); «gleich» nur bei gleicher Länge (±2 %), sonst «grösstenteils gleich»
    const abT = (o) => [o.route.vias[t].d, o.route.L];
    for (let i = 1; i < ok.length; i++) {
      const d = ok.slice(0, i).find((x) => RT.istDoppelt(x.route, ok[i].route, 0.85, { a: abT(x), b: abT(ok[i]) }));
      if (d) { ok[i].doppelt = d.label; ok[i].fast = Math.abs(d.K.L - ok[i].K.L) > 0.02 * Math.max(d.K.L, ok[i].K.L); }
    }
    const fehlt = kand.filter((o) => o.fehlt).map((o) => `${o.k === "trail" ? "Singletrail" : "Andere Strasse"}: ${o.fehlt}`);
    MTB = { key: sig, busy: false, list: ok, chosen: "plan", fehler: fehlt.join(" · ") || null, basis };
    renderMtb(); renderAltMap();
    live(`${ok.length - 1} Abfahrt${ok.length === 2 ? "" : "en"} zum Vergleich, grau auf der Karte.`);
  }

  /* ---------- Varianten (varianten-3.0): direkteste, velofreundliche und ruhigste, automatisch gewählt ---------- */
  const sigOf = () => [ST.sport, JSON.stringify(ST.opts || {}), ST.vias.map((v) => v.join(",")).join("|")].join("#");
  const toleranz = () => { const t = +S.get("toleranz", RT.TOLERANZ_STANDARD); return isNum(t) && t >= 0 ? t : RT.TOLERANZ_STANDARD; };
  const tdur = (x) => (isNum(x) ? dur(x) : "–");
  function renderVar() {
    const box = $("rp-var"); if (!box) return;
    if (!route || route.gezeichnet || !RT.VARIANTEN[ST.sport] || !VAR.rows || VAR.key !== sigOf()) { box.hidden = true; return; }
    box.hidden = false;
    const tol = toleranz(), auto = RT.waehleVariante(VAR.rows, tol), manuell = ST.variantWahl && ST.variantWahl !== "auto";
    const on = (r) => route.variante === r.k && !ALT.chosen && !(GRV.umf && GRV.umf.gewaehlt && GRV.umf.route === route);
    const pin = (r) => (r.k === "velo" ? "V" : r.k === "ruhig" ? "R" : "D");
    const vk = (r) => (isNum(r.verkehr_pct) ? r.verkehr_pct : (r.haupt_pct || 0) + 0.5 * (r.strasse_pct || 0));
    const fast = (r) => { const ref = r.doppelt === true ? route : (VAR.rows.find((x) => x.k === "velo") || {}).route; return !!ref && Math.abs(r.L - ref.L) > 0.01 * Math.max(r.L, ref.L); };   // nicht ganz gleich
    box.innerHTML = `<div class="rp-card"><b>Routen zur Auswahl: direkt bis ruhig</b>
      <div class="tbl-wrap"><table class="t rp-vt"><tr><th>Route</th><th>Zeit</th><th>km</th><th>Hm</th><th title="Verkehrsstrassen laut OSM: Hauptstrasse + ½ Verbindungsstrasse">Ver&shy;kehr %</th><th title="Anteil Radweg/offizieller Veloweg laut OSM">Rad&shy;weg %</th><th title="Gravel laut OSM">Gravel km</th></tr>${VAR.rows.map((r) =>
        `<tr class="${on(r) ? "on" : ""}"><td><span class="rp-altnr variante">${pin(r)}</span> ${esc(r.label)}${r.doppelt && !on(r) ? `<br><small>${fast(r) ? "fast " : ""}${r.doppelt === true ? "gleiche Wege wie die gewählte" : "gleiche Wege wie «Velofreundlich»"}</small>` : ""}<br>${on(r) ? `<span class="pill">gewählt${manuell ? "" : " (auto)"}</span>` : `<button class="btn rp-vbtn" data-var="${r.k}" aria-label="Route «${esc(r.label)}» übernehmen">Wählen</button>`}</td>
        <td>${tdur(isNum(r.t) ? Math.max(1, Math.round(r.t / 60)) * 60 : r.t)}</td><td>${km(r.L)}</td><td>${fmt(r.up)}</td><td>${fmt(vk(r))}</td><td>${fmt(r.radweg_pct)}</td><td>${r.gravel_m >= 1 ? km(r.gravel_m) : "–"}</td></tr>`).join("")}</table></div>
      <p class="hint">${esc(auto.text)}${auto.ruhig && auto.k !== "ruhig" && !auto.ruhig.gleich ? ` «Am ruhigsten» kostet ${window.ZEIT.vz(auto.ruhig.plus)}${fmt(Math.abs(auto.ruhig.plus))} % ${auto.ruhig.mass === "t" ? "Zeit" : "Distanz"}${auto.ruhig.ruhiger ? "" : " und ist hier nicht ruhiger"}.` : ""}${manuell ? " Du hast von Hand gewählt." : ""}</p>
      <div class="row"><label class="rp-opt">Ruhiger bis <select id="rp-tol" aria-label="Toleranz in Prozent mehr Fahrzeit">${[0, 5, 10, 15, 20, 30, 50].map((x) => `<option value="${x}" ${x === tol ? "selected" : ""}>+${x} %</option>`).join("")}</select> Zeit</label>
        ${manuell ? `<button class="btn" id="rp-var-auto">Automatisch wählen</button>` : ""}</div>
      <p class="hint erkl">Alle drei mit dem Rennradprofil ohne Gravel (asphaltiert oder Pflaster) und nur über Wege, die laut OSM für Velos erlaubt sind. «Am direktesten» achtet wenig auf Verkehr, «Velofreundlich» stark (asphaltierte Radwege wie ruhige Nebenstrassen), «Am ruhigsten» sehr stark – mit mehr Umweg. Grau auf der Karte mit D, V, R. Laut OSM erlaubt ist keine rechtliche Garantie – vor Ort gilt die Signalisation.</p></div>`;
    box.querySelectorAll("[data-var]").forEach((b) => (b.onclick = () => waehleOption("v:" + b.dataset.var)));
    $("rp-tol").onchange = (e) => {
      S.set("toleranz", +e.target.value);
      if (!ST.variantWahl || ST.variantWahl === "auto") { const k = RT.waehleVariante(VAR.rows, toleranz()).k, r = VAR.rows.find((x) => x.k === k); if (r && r.route !== route && !ALT.chosen) { route = r.route; ST.activeRouteId = route.id; afterRoute(false); return; } }
      renderVar();
    };
    const a = $("rp-var-auto"); if (a) a.onclick = () => { ST.variantWahl = "auto"; const k = RT.waehleVariante(VAR.rows, toleranz()).k; ALT.chosen = null; route = VAR.rows.find((x) => x.k === k).route; ST.activeRouteId = route.id; afterRoute(false); };
  }

  /** gravel-ruhig-1.0 (V9.65.0): die Abschnitte als gelbe Streifen auf der Karte; der angetippte ganz und dick, die anderen dünn gestrichelt. */
  function gravelKarte(G) {
    if (!map || !isOpen || !map.getSource("rt-grv")) return;
    const f = [];
    if (G && route) G.abschnitte.forEach((a, i) => f.push({ type: "Feature", properties: { sel: GRV.sel === i ? 1 : 0, i }, geometry: { type: "LineString", coordinates: RT.slice(route, a.d0, a.d1) } }));
    map.getSource("rt-grv").setData({ type: "FeatureCollection", features: f });
  }
  /** Die Gravel-Abschnitte der aktuellen Rennrad-Route, sonst null. */
  function gravelListe() {
    if (!route || route.gezeichnet || sportDef().rad !== "rennrad" || ST.sport !== "rennrad") return null;
    return RT.gravelAbschnitte(route);
  }
  /** Antippen der Route auf der Karte an einer Gravel-Stelle: der ganze Abschnitt wird markiert (Liste klappt auf). */
  function gravelBei(d) {
    const G = gravelListe(); if (!G || !G.abschnitte.length) return false;
    const i = G.abschnitte.findIndex((a) => d >= a.d0 - 40 && d <= a.d1 + 40);
    if (i < 0) return false;
    GRV.sel = i; GRV.offen = true; renderGravel(); live(`Gravel-Abschnitt ${i + 1} markiert.`);
    return true;
  }
  /* ---------- Gravel beim Rennrad (gravel-ruhig-1.0): EINE aufklappbare Warnung, Abschnitt antippen = ganzer Abschnitt auf der Karte ---------- */
  function renderGravel() {
    const box = $("rp-gravel"); if (!box) return;
    const G = gravelListe(), sig = sigOf();
    if (!G) { box.hidden = true; gravelKarte(null); return; }
    if (GRV.key !== sig) GRV = { key: sig, ok: false, busy: false, umf: null, sel: null, offen: false };
    const istUmf = GRV.umf && GRV.umf.route === route;
    if (!G.abschnitte.length && !istUmf) { box.hidden = true; gravelKarte(null); return; }
    box.hidden = false;
    if (!G.abschnitte.length && istUmf) {
      gravelKarte(null);
      box.innerHTML = `<div class="rp-card ok"><b>Umfahrung ohne Gravel gewählt.</b> <button class="btn" id="rp-g-zur">Zurück zur Route mit Gravel</button></div>`;
      $("rp-g-zur").onclick = () => { const r = GRV.umf.vorher; GRV.umf.gewaehlt = false; if (r) { route = r; ST.activeRouteId = r.id; afterRoute(false); } };
      return;
    }
    if (GRV.sel != null && !G.abschnitte[GRV.sel]) GRV.sel = null;
    gravelKarte(G);
    const artTxt = (a) => Object.entries(a.arten).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${RT.GRAVEL_ARTEN[k]} ${fmt(v)} m`).join(", ");
    const wegTxt = (a) => Object.entries(a.wege).sort((x, y) => y[1] - x[1]).slice(0, 2).map(([k]) => (RT.WAY[k] || RT.WAY.unbekannt).label).join(", ");
    const sicher = G.sicher_m >= 1;
    const U = GRV.umf, uRoute = U && U.route;
    let umfTxt = "";
    if (GRV.busy) umfTxt = `<p class="hint"><span class="spin" role="img" aria-label="Umfahrung wird gesucht"></span> Umfahrung wird gesucht …</p>`;
    else if (U && U.fehler && !uRoute) umfTxt = `<p class="hint">Umfahrung nicht möglich: ${esc(U.fehler)}</p>`;
    else if (uRoute) {
      const Gu = RT.gravelAbschnitte(uRoute), dt = isNum(U.t) && isNum(U.t0) ? U.t - U.t0 : null;
      umfTxt = `<div class="rp-umf"><b>${Gu.gravel_m < 1 ? "Ohne Gravel" : `Weniger Gravel (${km(Gu.gravel_m)} km)`}:</b> ${window.ZEIT.vz((uRoute.L - route.L) / 1000, Math.abs(uRoute.L - route.L) < 10000 ? 2 : 1)}${km(Math.abs(uRoute.L - route.L))} km${isNum(dt) ? `, ${Math.abs(dt) < 60 ? "Zeit ±0" : `${dt >= 0 ? "+" : "−"}${window.ZEIT.hms(Math.abs(dt))}`}` : ""}
        <div class="row"><button class="btn primary" id="rp-g-take">Übernehmen</button><button class="btn" id="rp-g-show">Auf der Karte zeigen</button></div></div>`;
    } else if (U && U.keine) umfTxt = `<p class="hint">Keine Umfahrung gefunden.</p>`;
    box.innerHTML = `<details class="rp-grp rp-grvbox" id="rp-g-det"${GRV.offen ? " open" : ""}><summary><b>Achtung: ${sicher ? "Gravel-Abschnitte" : "Feldwege ohne Belagsangabe"}</b> · ${G.abschnitte.length} · ${km(G.sicher_m + G.unklar_m)} km</summary>
      <ol class="rp-glist">${G.abschnitte.map((a, i) => `<li><button class="rp-gsec${GRV.sel === i ? " on" : ""}" data-g="${i}" aria-pressed="${GRV.sel === i}">km ${km(a.d0)}–${km(a.d1)}</button> <b>${fmt(a.gravel_m)} m</b> · ${esc(artTxt(a))}${wegTxt(a) ? " · " + esc(wegTxt(a)) : ""}${RT.amWegpunkt(route, a) ? " · <small>am Wegpunkt</small>" : ""}</li>`).join("")}</ol>
      <div class="row"><button class="btn" id="rp-g-umf" ${GRV.busy || uRoute ? "disabled" : ""}>Umfahrung suchen</button></div>${umfTxt}</details>`;
    const det = $("rp-g-det"); det.addEventListener("toggle", () => { GRV.offen = det.open; });
    box.querySelectorAll("[data-g]").forEach((b) => (b.onclick = () => {
      const i = +b.dataset.g, a = G.abschnitte[i];
      if (GRV.sel === i) { GRV.sel = null; renderGravel(); return; }       // zweites Antippen hebt die Markierung auf
      GRV.sel = i; GRV.offen = true; renderGravel();
      setCursor((a.d0 + a.d1) / 2, "liste"); fitCoords(RT.slice(route, Math.max(0, a.d0 - 150), Math.min(route.L, a.d1 + 150)));
    }));
    $("rp-g-umf").onclick = () => { GRV.offen = true; sucheUmfahrung(); };
    const tk = $("rp-g-take"); if (tk) tk.onclick = () => waehleOption("u");
    const sh = $("rp-g-show"); if (sh) sh.onclick = () => fitCoords(uRoute.lon.map((x, i) => [x, uRoute.lat[i]]).concat(route.lon.map((x, i) => [x, route.lat[i]])));
  }
  async function sucheUmfahrung() {
    if (!route || GRV.busy) return;
    const sig = sigOf(), vorher = route, ep = S.get("endpoint", RT.ENDPOINT), vias = ST.vias.slice();
    const eng = Object.assign({}, (VAR.rows && (VAR.rows.find((r) => r.route === vorher) || VAR.rows[0]).eng) || RT.engineFor(ST.sport, ST.opts));
    eng.engine = vorher.engine || eng.engine;
    GRV.busy = true; GRV.umf = null; renderGravel();
    let umf;
    try {
      const { legs, info } = await RT.umfahrung(BF, ep, eng, vias, vorher);
      const r = RT.buildRoute(legs, vias, { sport: ST.sport, engine: eng.engine, prov: vorher.prov });
      r.variante = vorher.variante;
      const besser = RT.gravelAbschnitte(r).gravel_m < RT.gravelAbschnitte(vorher).gravel_m - 1;
      const inp = effortInput(), t = RT.eta(r, inp), t0 = RT.eta(vorher, inp);
      umf = besser ? { route: r, vorher, info, t: t.unzureichend ? null : t.moving_s, t0: t0.unzureichend ? null : t0.moving_s }
        : { vorher, info, keine: info.fehler.length ? info.fehler[0].text : info.amWegpunkt.length ? "der Gravel liegt an einem Wegpunkt (Punkt verschieben)" : "ohne die gesperrten Stücke findet BRouter keine erlaubte Verbindung mit weniger Gravel" };
    } catch (e) { umf = { vorher, fehler: e.message || String(e) }; }
    if (GRV.key !== sig) return;
    GRV.busy = false; GRV.umf = umf;
    renderGravel(); renderAltMap();
    if (umf.route) live("Umfahrung gefunden – grau auf der Karte (U).");
  }

  /* ---------- Andere Routen (alternativen-1.0), wie bei Google Maps ---------- */
  function renderAlt() {
    const box = $("rp-alt"); if (!box) return;
    if (!route || route.gezeichnet) { box.hidden = true; return; }
    box.hidden = false;
    const sig = sigOf();
    if (ALT.key !== sig) ALT = { key: sig, busy: false, list: null, chosen: null };
    if (!ALT.list) {
      box.innerHTML = `<div class="rp-card"><div class="row"><button class="btn" id="rp-alt-go" ${ALT.busy ? "disabled" : ""}>${ALT.busy ? '<span class="spin" aria-hidden="true"></span> Andere Routen werden gesucht …' : "Andere Routen"}</button></div>
        <p class="hint erkl">BRouter sucht bis zu zwei weitere Wege zwischen denselben Punkten (z. B. über einen anderen Pass) – gleiche Regeln wie oben${RT.SPORTS[ST.sport].profil ? ", nur asphaltiert (ohne zusätzlichen Gravel)" : ""}.</p></div>`;
      const go = $("rp-alt-go"); if (go) go.onclick = () => sucheAlternativen();
      return;
    }
    const main = VAR.rows && VAR.key === sig ? (VAR.rows.find((r) => r.k === VAR.wahl) || {}).route : null;
    const basis = ALT.basis || main || route;
    const zeile = (o, nr, gew) => { const G = RT.gravelAbschnitte(o.route), sh = RT.wayShare(o.route), v = o.v;
      return `<tr class="${gew ? "on" : ""}"><td><span class="rp-altnr ${o.art || ""}">${nr}</span> ${esc(o.label)}${v && v.ab ? `<br><small>anders km ${km(v.ab.d0)}–${km(v.ab.d1)}</small>` : ""}<br>${gew ? '<span class="pill">gewählt</span>' : `<button class="btn rp-vbtn" data-alt="${o.k}">Wählen</button>`}</td>
        <td>${tdur(o.t)}</td><td>${km(o.route.L)}</td><td>${fmt(o.route.profile.up)}</td><td>${isNum(o.maxEle) ? fmt(o.maxEle) : "–"}</td><td>${fmt(sh.haupt_pct)}</td><td>${G.gravel_m >= 1 ? km(G.gravel_m) : "–"}</td></tr>`; };
    const rows = [{ k: "0", label: "Vorschlag oben", route: basis, t: ALT.t0, maxEle: ALT.maxEle0, art: "haupt" }].concat(ALT.list);
    box.innerHTML = `<div class="rp-card"><b>Andere Routen</b>${ALT.list.length ? "" : " – BRouter fand keine deutlich andere Route."}
      <div class="tbl-wrap"><table class="t rp-vt"><tr><th>Route</th><th>Zeit</th><th>km</th><th>Hm</th><th title="höchster Punkt">max. m</th><th title="Anteil Hauptstrasse">Haupt&shy;str. %</th><th>Gravel km</th></tr>${rows.map((o, i) => zeile(o, i === 0 ? "1" : String(i + 1), o.route === route)).join("")}</table></div>
      <p class="hint erkl">Grau auf der Karte mit Nummer; antippen wählt. Doppelte Wege (≥ 85 % gleich) werden weggelassen. Je Route ${ST.vias.length - 1} Anfrage${ST.vias.length > 2 ? "n" : ""} an BRouter.</p></div>`;
    box.querySelectorAll("[data-alt]").forEach((b) => (b.onclick = () => { const k = b.dataset.alt; if (k === "0") { ALT.chosen = null; route = basis; ST.activeRouteId = route.id; afterRoute(false); } else waehleOption("a:" + k); }));
  }
  async function sucheAlternativen() {
    if (!route || ALT.busy) return;
    const sig = sigOf(), basis = route, ep = S.get("endpoint", RT.ENDPOINT), vias = ST.vias.slice(), inp = effortInput();
    const eng = Object.assign({}, (VAR.rows && (VAR.rows.find((r) => r.route === basis) || VAR.rows[0]).eng) || RT.engineFor(ST.sport, ST.opts));
    eng.engine = basis.engine || eng.engine;
    ALT = { key: sig, busy: true, list: null, chosen: null }; renderAlt();
    const kand = [];
    const bau = (legs, k, label, e, art) => { const r = RT.buildRoute(legs, vias, { sport: ST.sport, engine: e.engine, prov: basis.prov }); r.variante = basis.variante; r.alternative = k; const sv = RT.eta(r, inp); return { k, label, route: r, t: sv.unzureichend ? null : sv.moving_s, art: art || "alternative" }; };
    for (const k of [1, 2]) { try { kand.push(bau(await legsFor(ep, eng, vias, { alt: k }), String(k), `Alternative ${k}`, eng)); } catch (e) { /* Alternative nicht gefunden: weglassen */ } }
    // alternativen-1.1: beim Rennrad nur Routen ohne zusätzlichen Gravel (früher zum Vergleich auch das Standardprofil mit Gravel)
    const g0 = RT.gravelAbschnitte(basis).gravel_m, rennrad = !!RT.SPORTS[ST.sport].profil;
    const liste = [];
    for (const c of kand) {
      if (rennrad && RT.gravelAbschnitte(c.route).gravel_m > g0 + 50) continue;
      if (RT.istDoppelt(basis, c.route) || liste.some((x) => RT.istDoppelt(x.route, c.route))) continue;
      c.v = RT.vergleicheRouten(basis, c.route); c.maxEle = c.v.maxEleProfil;
      liste.push(c);
    }
    if (ALT.key !== sig) return;
    const sv0 = RT.eta(basis, inp);
    ALT = { key: sig, busy: false, list: liste, chosen: null, basis, t0: sv0.unzureichend ? null : sv0.moving_s, maxEle0: RT.vergleicheRouten(basis, basis).maxEleProfil };
    renderAlt(); renderAltMap();
    live(liste.length ? `${liste.length} andere Route${liste.length === 1 ? "" : "n"} gefunden, grau auf der Karte.` : "Keine deutlich andere Route gefunden.");
  }

  /* ---------- Ideen über Pässe (paesse-1.0): Zwischenziel mit einem Tipp setzen ---------- */
  function ideenListe() {
    const P = window.RPASS;
    if (!P || ST.vias.length < 2 || sportDef().art !== "rad") return [];
    const a = ST.vias[0], b = ST.vias[ST.vias.length - 1];
    const auf = route ? P.entlang(route).map((x) => x.pass.k) : [];
    const gesetzt = P.PAESSE.filter((p) => ST.vias.some((v) => P.hav(v[0], v[1], p.lon, p.lat) <= P.RADIUS_M)).map((p) => p.k);
    return P.ideen(a, b, { bekannt: auf.concat(gesetzt) });
  }
  function renderIdeen() {
    const box = $("rp-ideen"); if (!box) return;
    const L = ST.busy ? [] : ideenListe();
    if (!L.length) { box.hidden = true; box.innerHTML = ""; return; }
    box.hidden = false;
    box.innerHTML = `<div class="rp-card"><b>Auch möglich:</b> <span class="row">${L.map((i) => `<button class="btn rp-idee" data-pass="${i.pass.k}" aria-label="Zwischenziel ${esc(i.pass.name)} setzen">über ${esc(i.pass.name)}</button>`).join("")}</span></div>`;
    box.querySelectorAll("[data-pass]").forEach((b) => (b.onclick = () => { b.disabled = true; passZwischenziel(b.dataset.pass); }));
  }
  /** Den Pass mit seinem Namen bei swisstopo suchen (genaue Koordinate); antwortet die Suche nicht, gilt die Koordinate aus der Liste. */
  const PASSLAGE = new Map();
  async function passLage(p) {
    const P = window.RPASS;
    if (!PASSLAGE.has(p.k)) {
      PASSLAGE.set(p.k, (async () => {
        let ll = [p.lon, p.lat];
        try {
          const r = await fetch(RT.sucheUrl(p.suche || p.name, S.get("suche", RT.SUCHE)));
          if (r.ok) {
            const hit = RT.sucheErgebnisse(await r.json()).map((o) => ({ o, a: P.hav(o.lon, o.lat, p.lon, p.lat) })).filter((x) => x.a < 5000).sort((x, y) => x.a - y.a)[0];
            if (hit) ll = [hit.o.lon, hit.o.lat];
          }
        } catch (e) { /* Suche nicht erreichbar: Koordinate aus der Liste */ }
        return ll;
      })());
    }
    return PASSLAGE.get(p.k);
  }
  async function passZwischenziel(k) {
    const P = window.RPASS, p = P && P.nach(k); if (!p) return;
    const ll = await passLage(p);
    addPoint(ll, p.name, "via");
    if (map) map.easeTo({ center: ll, duration: reduce() ? 0 : 400 });
  }
  /* ---------- Ortssuche (ortssuche-1.0, swisstopo): nur der eingegebene Text wird gesendet ---------- */
  let qTimer = null, qJob = 0;
  /** Treffer der Suche (Schweiz oder weltweit) als Punkt setzen und die Karte hinführen. */
  function wahlOrt(o) {
    $("rp-qres").hidden = true; $("rp-q").value = "";
    addPoint([o.lon, o.lat], o.label.replace(/\s*\(.*?\)\s*$/, "").slice(0, 40), takeRole());
    if (map) map.easeTo({ center: [o.lon, o.lat], zoom: Math.max(map.getZoom(), 11), duration: reduce() ? 0 : 500 });
  }
  /** welt-suche-1.0: unter den Schweizer Treffern «Weltweit suchen» (erst nach Zustimmung, nur auf Tippen, Nominatim/OpenStreetMap). */
  const weltZeile = (list, text) => window.WSUCHE.zeile(list, text, { esc, store: C.store, knopf: "rp-qhit", onWahl: wahlOrt });
  function sucheOrt(text) {
    const list = $("rp-qres");
    clearTimeout(qTimer);
    if (!text || text.trim().length < 2) { list.hidden = true; list.innerHTML = ""; return; }
    qTimer = setTimeout(async () => {
      const my = ++qJob;
      list.hidden = false; list.innerHTML = `<li class="hint"><span class="spin" aria-hidden="true"></span> Suche …</li>`;
      let res = [];
      try { const r = await fetch(RT.sucheUrl(text, S.get("suche", RT.SUCHE))); if (!r.ok) throw new Error("HTTP " + r.status); res = RT.sucheErgebnisse(await r.json()); }
      catch (e) { if (my === qJob) { list.innerHTML = `<li class="hint">Suche nicht erreichbar (${esc(String(e.message || e))}). Punkt in der Karte antippen.</li>`; weltZeile(list, text); } return; }
      if (my !== qJob) return;
      list.innerHTML = res.length ? res.map((o, i) => `<li role="option"><button class="rp-qhit" data-q="${i}">${esc(o.label)}<small>${esc(o.origin === "gg25" ? "Gemeinde" : o.origin === "gazetteer" ? "Ort/Name" : o.origin === "zipcode" ? "PLZ" : o.origin === "address" ? "Adresse" : o.origin)}</small></button></li>`).join("")
        : `<li class="hint">Nichts gefunden (nur Orte in der Schweiz). Punkt in der Karte antippen.</li>`;
      list.querySelectorAll("[data-q]").forEach((b) => (b.onclick = () => wahlOrt(res[+b.dataset.q])));
      weltZeile(list, text);
    }, 350);
  }
  /** Winter und Skitouren: Gelände, Lawinen, Wildruhezonen, Regeln – Navigation garantiert keine Sicherheit. */
  function renderWinter() {
    const box = $("rp-winter"); if (!box) return;
    const m = new Date(ST.startUnix * 1000).getMonth(), winter = m >= 10 || m <= 3;
    const show = ST.sport === "skitour" || (winter && (ST.sport === "wandern" || ST.sport === "trail"));
    box.hidden = !show || !ST.vias.length;
    if (box.hidden) return;
    box.innerHTML = `<div class="rp-card rp-warncard"><b>${ST.sport === "skitour" ? "Skitour" : "Winter"}: Sicherheit liegt nicht in der Linie</b>
      ${hangBox()}
      <ul class="flags"><li>Lawinenbulletin des SLF vor jeder Tour lesen (<a href="https://www.slf.ch" target="_blank" rel="noopener">slf.ch</a>, App «White Risk»); laut SLF gilt ohne Angabe ab etwa 30° als Steilhang, 97 % der tödlichen Skifahrerlawinen lösten sich in Hängen steiler als 30°.</li>
        <li>Wildruhezonen und Wildschutzgebiete respektieren (Karte «Wildruhezonen» auf <a href="https://map.geo.admin.ch" target="_blank" rel="noopener">map.geo.admin.ch</a>); Betretungsverbote und Routengebote gelten auch, wenn hier eine Linie durchführt.</li>
        <li>${ST.sport === "skitour" ? "Skitourenrouten sind nicht markiert; Abschnitte von Hand haben kein Wegnetz. Gelände, Zugang und Gefahren prüft die Linie nicht." : "Sommerwege können im Winter gesperrt, vereist oder lawinengefährdet sein; «erlaubt laut OSM» gilt nicht für Winterverhältnisse."}</li>
        <li>Keine Navigation garantiert Sicherheit: Verhältnisse vor Ort, Ausbildung und Ausrüstung entscheiden.</li></ul></div>`;
    box.querySelectorAll("[data-hg]").forEach((b) => (b.onclick = () => { const a = HANG.H.abschnitte[+b.dataset.hg]; setCursor((a.d0 + a.d1) / 2, "liste"); fitCoords(RT.slice(route, Math.max(0, a.d0 - 200), Math.min(route.L, a.d1 + 200))); }));
    const t = $("rp-hg-tab"); if (t) t.onclick = () => { const b = $("rpt-hang"); if (b) b.click(); };
  }
  /** Warnstellen der Hangneigung (hangneigung-1.0): ab 30° Warnung, 25–30° Hinweis, je Stelle km und steilster Wert. */
  function hangBox() {
    if (!route) return "";
    if (HANG.status === "laedt") return `<p class="hint"><span class="spin" aria-hidden="true"></span> Hangneigung wird aus dem Höhenraster berechnet …</p>`;
    if (HANG.status === "fehler" || !HANG.H || HANG.key !== route.id) return HANG.status === "fehler" ? `<p class="hint warn-t">Höhenraster nicht erreichbar oder Tour zu gross: Hangneigung unbekannt – nicht «flach».</p>` : "";
    const H = HANG.H, A = H.abschnitte, w = A.filter((a) => a.max >= 30), h = A.filter((a) => a.max < 30);
    const K = (k) => RT.HANG_KLASSEN.find((c) => c.k === k);
    const li = (a, i) => `<li class="hg-${a.klasse}"><button class="rp-gsec" data-hg="${i}">km ${km(a.d0)}–${km(a.d1)}</button> bis <b>${fmt(a.max)}°</b> · ${esc(K(a.klasse).label)}</li>`;
    return `<div class="rp-hang"><b>Hangneigung entlang der Linie: ${H.max != null ? `steilste Stelle ${fmt(H.max)}°` : "unbekannt"}</b>
      ${w.length ? `<p class="hg-warn">⚠ ${w.length} Warnstelle${w.length === 1 ? "" : "n"} ab 30° (${km(H.ab30_m)} km)${H.ab35_m > 1 ? `, davon ${km(H.ab35_m)} km ab 35°` : ""}${H.ab40_m > 1 ? `, ${km(H.ab40_m)} km ab 40°` : ""}:</p>` : `<p class="hint">Keine Stelle ab 30° an der Linie erkannt (Raster ~25–30 m).</p>`}
      ${A.length ? `<ol class="rp-glist">${A.map((a, i) => (a.max >= 30 ? li(a, i) : "")).join("")}${h.length ? A.map((a, i) => (a.max < 30 ? li(a, i) : "")).join("") : ""}</ol>` : ""}
      <p class="hint erkl">Gelände an der Linie und je 20 m daneben, nicht die Steigung der Spur (eine flache Querung kann in einem 35°-Hang liegen). Grenzen nach SLF: ab 30° steil (Lawinengelände), ab 35° sehr steil, ab 40° extrem steil; 25–30° als Hinweis, weil Gradangaben Richtwerte sind und das Raster kurze Steilstufen glättet. Auch flacheres Gelände kann im Auslauf grosser Lawinen liegen. ${H.bekannt_pct < 99 ? `Auf ${fmt(100 - H.bekannt_pct)} % der Linie fehlt das Raster (unbekannt). ` : ""}<button class="lnk" id="rp-hg-tab">Als Ansicht im Profil</button></p></div>`;
  }
  /** Start und Pausen sichtbar über dem Profil (Primärbedienung, V5.5). */
  function renderWhen() {
    const box = $("rp-when"); if (!box) return;
    if (!route) { box.hidden = true; return; }
    box.hidden = false;
    const pw = RT.pausenSumme(pausenList());
    box.innerHTML = `<label title="Halte unterwegs: «wie bisher» = dein üblicher Stopp-Anteil aus früheren Touren; verschiebt Ankunft und Wetter entlang der Strecke">Stopps unterwegs <select id="rp-pause" ${pw ? "disabled" : ""}>${pw ? `<option>an Wegpunkten: ${window.ZEIT.hms(pw)}</option>` : `<option value="auto" ${ST.pause === "auto" ? "selected" : ""}>${esc(pauseShareText())}</option>${[0, 10, 15, 20, 30, 45, 60, 90].map((x) => `<option value="${x}" ${String(ST.pause) === String(x) ? "selected" : ""}>${x ? "+" + window.ZEIT.min(x) : "keine"}</option>`).join("")}`}</select></label>`;
    if (!pw) $("rp-pause").onchange = (e) => { ST.pause = e.target.value; renderInt(); renderKpis(); renderArr(); };
  }
  const paceIn = (t) => { const m = /^(\d{1,2})[:.,](\d{1,2})$/.exec(t); return m ? +m[1] * 60 + +m[2] : /^\d+$/.test(t) ? +t * 60 : NaN; };
  let rafPending = false;
  function effortChanged() {
    if (rafPending) return; rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      recomputeSim();
      if (ST.activeAnalysisTab === "tempo" || TABS[ST.activeAnalysisTab].wetter) { buildPieces(); renderMap(); renderLegend(); }
      renderInt(); renderKpis(); renderArr(); drawChart(); renderInfo();
      const r = $("rp-range"); if (r && document.activeElement !== r) r.value = ST.effortValue;
    });
  }
  function renderArr() {
    const box = $("rp-arr");
    if (!route || !sim || sim.unzureichend) { box.innerHTML = ""; return; }
    const P = route.profile, pz = pauseShare();
    const tAt = (d) => { const k = Math.min(P.n, Math.round(d / P.step)); return sim.t[k]; };
    const band = sim.band || [sim.moving_s, sim.moving_s], pl = pausenList();
    box.innerHTML = `<ol class="rp-arrl">${route.vias.map((v, i) => {
      const pv = RT.pauseBefore(pl.filter((q) => q.i < i), v.d), t = tAt(v.d) * (1 + pz.share), lo = t * band[0] / sim.moving_s, hi = t * band[1] / sim.moving_s;
      const w = field ? field(v.d, ST.startUnix + tAt(v.d) + pv, P.head[Math.min(P.n - 1, Math.round(v.d / P.step))]) : null;
      const halt = ((ST.pausen || [])[i] || 0);
      return `<li><span class="rp-pin sm${i === 0 ? " a" : i === route.vias.length - 1 ? " b" : ""}">${viaLabel(i, route.vias.length)}</span><span>km ${km(v.d)}</span><b>${clock(ST.startUnix + t + pv)}</b><small>${i ? clock(ST.startUnix + lo + pv) + "–" + clock(ST.startUnix + hi + pv) : tzd.format(new Date(ST.startUnix * 1000))}</small>${halt && i < route.vias.length - 1 && i > 0 ? `<small>Pause ${window.ZEIT.min(halt)}, weiter ${clock(ST.startUnix + t + pv + halt * 60)}</small>` : ""}${w ? `<small>${tempKurz(w)} · ${windKurz(w)}</small>` : ""}</li>`;
    }).join("")}</ol>${pz.share ? `<p class="hint erkl">Inklusive Pausen ${esc(pz.text)}, gleichmässig verteilt.</p>` : pl.length ? `<p class="hint erkl">Pausen an Wegpunkten verschieben die späteren Durchfahrtszeiten und das Wetter dort.</p>` : ""}`;
  }
  function renderWx() {
    renderSpWx(); renderWxz();
    const box = $("rp-wx");
    if (!route) { box.innerHTML = ""; return; }
    const c = consent();
    if (!c.wetter) {
      box.innerHTML = `<div class="rp-card"><b>Wetter entlang der Route</b><p class="hint">Dafür werden Stützpunkte der Route (Koordinaten, etwa alle 5 km) und die geplanten Durchfahrtszeiten an Open-Meteo (open-meteo.com) gesendet – ohne Name oder Konto.</p>
        <div class="row"><button class="btn primary" id="rp-wx-ok">Wetter laden (zustimmen)</button></div></div>`;
      $("rp-wx-ok").onclick = () => { S.set("consent", Object.assign(consent(), { wetter: true, wetter_am: new Date().toISOString() })); maybeWeather(true); };
      return;
    }
    const q = field && field.quality ? field.quality : [];
    const dmax = q.reduce((m, x) => Math.max(m, Math.abs(x.diff || 0)), 0);
    const st = ST.wetter;
    box.innerHTML = `<div class="rp-card"><b>Wetter entlang der Route</b> ${st.status === "laedt" ? '<span class="spin" aria-hidden="true"></span> wird geladen …' : ""}
      <p class="hint erkl">${st.status === "ok" ? `Open-Meteo-Prognose, Stand ${clock(st.t)}; ${wpts ? wpts.length : 0} Stützpunkte, je Abschnitt zur geschätzten Durchfahrtszeit (Zeitzone Europe/Zurich). Windrichtung = woher der Wind kommt; auf Fahrhöhe ×${String(RT.WIND_HEIGHT)} gerechnet. ${dmax > 250 ? `<b>Qualität eingeschränkt:</b> Modellgitter bis ${fmt(dmax)} m neben der Streckenhöhe (Berggelände).` : ""}` : st.status === "fehler" ? `Wetter nicht verfügbar: ${esc(st.msg)}` : st.status === "zuweit" ? "Start liegt mehr als 15 Tage voraus: keine Prognose." : ""}</p>
      ${st.status === "ok" ? `<p class="hint erkl">Karte: ${windKarte() ? "Windpfeile entlang der Route zur Durchfahrtszeit – der Pfeil zeigt, wohin der Wind weht; rot = Gegenwind, blau = Rückenwind, grau = seitlich (je ±5 km/h), grösser = stärker." : "Windpfeile ausgeblendet."}</p>` : ""}
      <div class="row"><button class="btn" id="rp-wx-re">Neu laden</button>${st.status === "ok" ? `<button class="btn" id="rp-wx-pf" aria-pressed="${windKarte()}">Windpfeile ${windKarte() ? "aus" : "ein"}</button>` : ""}<button class="btn" id="rp-wx-off">Wetter ausschalten</button></div></div>`;
    $("rp-wx-re").onclick = () => maybeWeather(true);
    const pf = $("rp-wx-pf"); if (pf) pf.onclick = () => { S.set("windkarte", !windKarte()); renderWx(); renderMap(); };
    $("rp-wx-off").onclick = () => { S.set("consent", Object.assign(consent(), { wetter: false })); field = null; ST.wetter = { status: "aus" }; recomputeSim(); buildPieces(); renderAll(); };
  }
  async function maybeWeather(force) {
    if (!route || !consent().wetter || !sim || sim.unzureichend) { renderWx(); return; }
    const t0 = ST.startUnix, t1 = ST.startUnix + sim.moving_s * 1.6;
    if (t0 > Date.now() / 1000 + 15 * 86400) { field = null; ST.wetter = { status: "zuweit" }; recomputeSim(); renderAll(); return; }
    const my = ++wjob;
    ST.wetter = { status: "laedt" }; renderWx();
    try {
      wpts = RT.weatherPoints(route);
      const url = RT.openMeteoUrl(wpts, t0, t1);
      const res = await fetch(url);
      const js = await res.json();
      if (!res.ok || js.error) throw new Error(js.reason || "HTTP " + res.status);
      if (my !== wjob) return;
      field = RT.weatherField(wpts, js);
      ST.wetter = { status: "ok", t: Date.now() / 1000 };
    } catch (e) {
      if (my !== wjob) return;
      field = null; ST.wetter = { status: "fehler", msg: String(e.message || e) };
    }
    recomputeSim(); buildPieces(); renderAll();
  }
  function renderSrc() {
    const box = $("rp-src"); if (!route) { box.innerHTML = '<p class="hint">Noch keine Route.</p>'; return; }
    const B = RT.RAD[sportDef().rad || "rennrad"], inp = effortInput(), K = kal();
    const rows = [
      ["Routing", route.gezeichnet ? (route.quellen && route.quellen.ski > 0 ? `${esc(RT.VERSIONS.skiroute)}: Skitourenrouten von swisstopo (mit dem SAC, Ebene ${esc(RT.SKI_LAYER)}) über api3.geo.admin.ch (identify, Rechteck um deine Punkte), kürzester Weg im Netz; Anschlüsse und Abschnitte ohne Route von Hand (${km(route.quellen.hand)} km)${route.quellen.spur > 0 ? `; eigene Spur ${km(route.quellen.spur)} km` : ""}` : route.quellen && route.quellen.spur > 0 ? `${esc(RT.VERSIONS.spur)}: eigene Spuren und von Hand (kein Wegnetz, kein Zugangscheck)` : "von Hand gezeichnet (kein Wegnetz, kein Zugangscheck)") : `${esc(route.prov.routing)} über ${esc(route.prov.endpoint || "")}, Profil «${esc(RT.profilName(route.engine))}»${/^custom_/.test(route.engine || "") ? " – Datei brouter/rennrad-asphalt.brf, abgeleitet von BRouter fastbike (MIT): Feinkies und Naturbelag gemieden, Pflaster ok" : RT.SPORTS[ST.sport].profil && PROF.fehler ? ` – <b>eigenes Rennradprofil nicht verfügbar</b> (${esc(PROF.fehler)}), darum Standardprofil fastbike (meidet Feinkies weniger)` : ""} (${esc(sportDef().label)}); Abschnitte einzeln berechnet; Stand ${new Date(route.created).toLocaleString("de-CH")}`],
      ["Wegdaten", route.gezeichnet ? "–" : `${esc(route.prov.osm)}; Belag/Wegart/Zugang aus den OSM-Merkmalen jedes Abschnitts, fehlende = unbekannt`],
      ["Höhe", route.gezeichnet ? "Höhenmodell Mapzen/AWS Terrain Tiles" : `BRouter (SRTM-Höhenmodell an den OSM-Knoten)${route.quellen && (route.quellen.hand > 1 || route.quellen.spur > 1) ? "; Abschnitte von Hand und aus eigener Spur: Höhenmodell Mapzen/AWS Terrain Tiles" : ""}; 20-m-Abtastung, Mittel über 100 m, Auf-/Abstieg mit 3-m-Hysterese`],
      ...(HANG.H && HANG.key === route.id ? [["Hangneigung", `${esc(HANG.H.v)}: ${esc(HANG.H.quelle)}; ${HANG.kacheln} Kacheln Zoom ${HANG.z}${HANG.fehlen ? `, ${HANG.fehlen} nicht geladen (unbekannt)` : ""}; Klassen nach SLF-Interpretationshilfe (30/35/40°), 25° als Hinweis`]] : []),
      ...(route.quellen && route.quellen.spur > 1 ? [["Eigene Spur", `${esc(RT.VERSIONS.spur)}: ${km(route.quellen.spur)} km aus deinen eigenen Aufzeichnungen der passenden Sportart (Garmin), die bei beiden Punkten höchstens 30 m daneben lagen und keinen grossen Umweg machen; die gespeicherten Spuren sind vereinfacht, die Linie ist etwas glatter als die Aufzeichnung; nicht geprüft (Zugang, Gelände, Verhältnisse); gerechnet im Gerät, nichts wird gesendet`]] : []),
      ...(route.quellen && route.quellen.hand > 1 && !route.gezeichnet ? [["Von Hand", `${esc(RT.VERSIONS.hand)}: ${km(route.quellen.hand)} km gerade Linien zwischen deinen Punkten (deine Wahl), nicht geprüft`]] : []),
      ["Tempo", sportDef().art === "rad" ? `Leistungsbilanz je 20 m: Fahrer ${fmt(inp.rad.rider, 1)} kg + Rad ${fmt(inp.rad.bikeKg, 1)} kg, CdA ${String(inp.rad.cda)}, Crr je Belag (Annahmen), Wirkungsgrad 97,6 %, Luftdichte aus Höhe und Temperatur; bergab rollen (≤ −5 %: 0 W), Abfahrt ≤ ${B.vmax.asphalt} km/h auf Asphalt und Kurven ≤ √(${B.alat}·r); bei Regen −15 %` :
        ST.sport === "wandern" ? "Tobler-Gehfunktion je 20 m × persönlicher Faktor; Hm/h-Modus: bergauf Vertikaltempo" : ST.sport === "skitour" ? "Aufstieg aus Hm/h, flach 4 km/h; Abfahrt nicht bestimmt" : "Flachtempo × Minetti-Energiekosten je Steigung; bergab höchstens +20 % (Trail +10 %, ab T3 0 %); über 20 % gehen"],
      ...(RT.VARIANTEN[ST.sport] ? [["Varianten", `${esc(RT.VERSIONS.varianten)}: schnellste (Verkehr wenig gewichtet) und velofreundlich (Verkehr wichtig, asphaltierte Radwege bevorzugt, Hauptstrassen ohne Radstreifen zusätzlich gemieden); velofreundlich, solange höchstens ${toleranz()} % mehr Fahrzeit (ohne Zeitprognose: Distanz), nicht mehr Gravel und tatsächlich ruhiger (weniger Verkehrsstrassen oder mehr Radweg)`],
        ["Gravel", `${esc(RT.VERSIONS.gravel)}: Belag laut OSM Kies/Feinkies, Naturweg oder unbefestigt, ohne Belag auch tracktype grade2–5; Feldweg ohne Angabe = «möglicherweise»; Umfahrung mit Sperrpunkten (5–10 m) auf den Gravel-Stücken, Abschnitte an Wegpunkten nicht gesperrt`]] : []),
      ["Kalibrierung", K.v ? `${esc(K.v)} vom ${esc(K.erstellt)} – ${esc(K.quelle)}` : "keine"],
      ["Wetter", field ? "Open-Meteo Forecast API (best_match), stündlich, linear in Zeit und Strecke interpoliert, Wind als Vektor" : "nicht geladen"],
      ["Nicht modelliert", "Ampeln, Kreuzungen, Verkehr, Bremsen vor Kurven ausser Kurvengrenze, Ermüdung, Schnee; Abfahrtsgrenzen sind Annahmen"],
    ];
    box.innerHTML = `<dl class="dl">${rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join("")}</dl>${sportDef().art === "rad" ? radForm(inp) : ""}`;
    const f = $("rp-radf");
    if (f) f.onchange = () => {
      const r = S.get("rad", {}), b = sportDef().rad;
      const g = (n) => { const v = parseFloat(String(f[n].value).replace(",", ".")); return isNum(v) ? v : undefined; };
      r.fahrer = g("fahrer"); r["kg_" + b] = g("kg"); r["cda_" + b] = g("cda");
      S.set("rad", r); S.set("korrektur", f.korr.checked);
      effortChanged(); renderSrc();
    };
  }
  function radForm(inp) {
    return `<form id="rp-radf" class="rp-radf"><label>Fahrer kg<input name="fahrer" inputmode="decimal" value="${fmt(inp.rad.rider, 1)}"></label><label>Rad + Gepäck kg<input name="kg" inputmode="decimal" value="${fmt(inp.rad.bikeKg, 1)}"></label>
      <label>CdA m²<input name="cda" inputmode="decimal" value="${inp.rad.cda}"></label><label class="ck"><input type="checkbox" name="korr" ${S.get("korrektur", true) ? "checked" : ""}> Korrektur aus echten Fahrten</label></form>`;
  }

  function renderAll() {
    renderSub(); renderStatus(ST.busy ? $("rp-status").textContent : null);
    renderKpis();
    $("rp-ana").hidden = !route;
    $("rp-saverow").hidden = !ST.fertig || !route;
    $("pl-gpx").disabled = !route; $("pl-gpx").title = route ? "Teilen-Menü des Geräts" : "Erst nach erfolgreichem Routing";
    $("pl-gpx-dl").disabled = !route; $("rp-garmin").hidden = !route || !ST.fertig;
    $("pl-garmin").style.display = SG.UPLOAD_MOEGLICH ? "" : "none"; $("pl-garmin").disabled = !route; renderGarminStand();
    renderGap(); renderSki(); renderLegChips(); renderGravel(); renderWhen(); renderVar(); renderMtb(); renderAlt(); renderIdeen(); renderWinter(); renderTabs(); renderLegend(); renderInt(); renderArr(); renderWx(); renderSrc();
    renderMap(); renderSpeichern();
    requestAnimationFrame(() => { drawChart(); renderInfo(); });
    if (C.onRouteChange) C.onRouteChange();
    if (window.TRUI && window.TRUI.onPlanner) { try { window.TRUI.onPlanner(route, sim); } catch (e) { console.error(e); } }
  }
  function live(t) { const el = $("rp-live"); if (el) { el.textContent = ""; setTimeout(() => (el.textContent = t), 30); } }

  /* ---------------- Einwilligung ---------------- */
  /** Handy: ein Hinweis, der entschieden werden muss (Einwilligung, Fehler), darf nicht im kleinsten Blatt versteckt sein. */
  function blattMindestensHalb() { if (innerWidth <= 760 && ST.sheet === "min" && active()) setSheet("half"); }
  function showConsent() {
    const box = $("rp-consent");
    blattMindestensHalb();
    if (!PS.buendelOffen(consent())) { showConsentRouting(box); return; }
    box.hidden = false;
    const D = PS.DIENST_TEXT;
    box.innerHTML = `<div class="rp-card"><b>Planen mit Wegnetz, Skitourenrouten und Wetter?</b>
      <p class="hint">${esc(PS.SATZ)} Nie Namen oder ein Konto.</p>
      <div class="row"><button class="btn primary" id="rp-ok">Erlauben</button><button class="btn" id="rp-manual">Nur von Hand</button></div>
      <details class="rp-src"><summary>Was geht wohin?</summary><p class="hint">${PS.DIENSTE.map((k) => `${esc(D[k].name)}: ${esc(D[k].was)} an ${esc(D[k].wohin)}`).join("; ")}. Das Wegnetz kommt von OpenStreetMap, ohne Verfügbarkeitsgarantie; fürs Rennrad wird einmal das eigene Profil «ohne Gravel» hinterlegt (nur Text). «Nur von Hand» zeichnet gerade Linien, gekennzeichnet und nicht geprüft. Einzeln ändern: unter «Details».</p></details></div>`;
    $("rp-ok").onclick = () => buendelErlauben();
    $("rp-manual").onclick = () => buendelNurHand();
  }
  /** Einmal gebündelt erlauben (routing + skirouten + wetter). */
  function buendelErlauben() {
    S.set("consent", PS.erlauben(consent()));
    $("rp-consent").hidden = true; ST.manual = false;
    if (ST.sport === "skitour") overlay("skitouren", true);
    renderMagnet(); renderDienste();
    if (ST.vias.length >= 2) reroute(true); else renderAll();
  }
  /** «Nur von Hand»: alle drei Dienste widerrufen, Magnet aus (bleibend). */
  function buendelNurHand() {
    S.set("consent", PS.nurVonHand(consent()));
    $("rp-consent").hidden = true; ST.manual = true; field = null;
    renderMagnet(); renderDienste();
    if (ST.vias.length >= 2) reroute(true); else renderAll();
  }
  /** Einwilligung nur für das Wegnetz (wenn schon etwas entschieden war, z. B. nach «Nur von Hand» oder früher einzeln erteilt). */
  function showConsentRouting(box) {
    box.hidden = false;
    box.innerHTML = `<div class="rp-card"><b>Echtes Routing über das Wegnetz</b>
      <p class="hint">Die gesetzten Punkte (nur Koordinaten, ohne Namen oder Konto) werden an den öffentlichen BRouter-Server ${esc(S.get("endpoint", RT.ENDPOINT).replace(/^https?:\/\//, ""))} gesendet. Er berechnet die Route über erlaubte Wege (OpenStreetMap) – ohne Verfügbarkeitsgarantie. Fürs Rennrad wird einmal das eigene Profil «ohne Gravel» hinterlegt (nur Text, keine Koordinaten); für eine Umfahrung gehen zusätzlich Sperrpunkte auf den Gravel-Stücken mit. Ohne Zustimmung gibt es nur die von Hand gezeichnete Linie (Luftlinie).</p>
      <div class="row"><button class="btn primary" id="rp-ok">Zustimmen und routen</button><button class="btn" id="rp-manual">Nur Luftlinie zeichnen</button></div></div>`;
    $("rp-ok").onclick = () => { S.set("consent", PS.einzeln(consent(), "routing", true)); box.hidden = true; ST.manual = false; renderMagnet(); renderDienste(); reroute(true); };
    $("rp-manual").onclick = () => { ST.manual = true; box.hidden = true; renderMagnet(); reroute(true); };
  }
  /** Magnet an/aus (je Sitzung). An ohne nötige Zustimmung → die Frage. Aus → gerade Linie von Hand (hand-1.0). */
  function magnetUmschalten() {
    if (ST.manual) {
      if (PS.buendelOffen(consent()) || PS.magnetBrauchtZustimmung(ST.sport, consent())) {
        if (PS.buendelOffen(consent())) { showConsent(); return; }
        if (ST.sport === "skitour") { S.set("consent", PS.einzeln(consent(), "skirouten", true)); overlay("skitouren", true); }
        else { showConsentRouting($("rp-consent")); return; }
      }
      ST.manual = false;
    } else ST.manual = true;
    renderMagnet(); renderDienste();
    if (ST.vias.length >= 2) reroute(false); else renderAll();
    live(ST.manual ? "Gerade Linie von Hand, nicht geprüft. " + PS.folgenText(ST.sport) + " ist aus." : PS.folgenText(ST.sport) + " an.");
  }
  /** Details: die drei Einwilligungen einzeln ansehen und widerrufen. */
  function renderDienste() {
    const box = $("rp-dienste"); if (!box) return;
    const c = consent(), D = PS.DIENST_TEXT;
    box.innerHTML = `<div class="rp-card"><b>Dienste</b>
      <p class="hint">${esc(PS.SATZ)} ${PS.anzahlErlaubt(c)} von 3 erlaubt.</p>
      <div class="row">${PS.DIENSTE.map((k) => `<button class="btn" data-dienst="${k}" aria-pressed="${!!c[k]}" title="${esc(D[k].was)} an ${esc(D[k].wohin)}">${esc(D[k].name)}: ${c[k] ? "an" : "aus"}</button>`).join("")}</div>
      <div class="row"><button class="btn" id="rp-d-alle">Alle erlauben</button><button class="btn" id="rp-d-hand">Nur von Hand (alle widerrufen)</button></div></div>`;
    box.onclick = (e) => {
      const b = e.target.closest("[data-dienst]");
      if (b) {
        const k = b.dataset.dienst, an = !consent()[k];
        S.set("consent", PS.einzeln(consent(), k, an));
        if (k === "wetter" && !an) { field = null; ST.wetter = { status: "aus" }; }
        if (k === "routing" && !an && !ST.manual && ST.sport !== "skitour") ST.manual = true;
        if (k === "skirouten" && !an && !ST.manual && ST.sport === "skitour") ST.manual = true;
        if ((k === "routing" && an && ST.sport !== "skitour") || (k === "skirouten" && an && ST.sport === "skitour")) ST.manual = false;
        $("rp-consent").hidden = true; renderMagnet(); renderDienste();
        if (ST.vias.length >= 2) reroute(false); else renderAll();
        return;
      }
      if (e.target.id === "rp-d-alle") buendelErlauben();
      if (e.target.id === "rp-d-hand") buendelNurHand();
    };
  }

  /** eigene-spuren-1.0: Schalter «Eigenen Spuren folgen» unter «Mehr». Standard an; bleibt auf diesem Gerät (sf.rt.spuren). */
  function renderSpuren() {
    const box = $("rp-spuren"); if (!box) return;
    const an = S.get("spuren", true) !== false, RSP = window.RSP;
    const n = RSP && C.D ? (C.D.activities || []).filter((a) => a && a.coords && a.coords.length > 1 && RSP.passt(ST.sport, a)).length : 0;
    box.innerHTML = `<div class="rp-card"><b>Eigenen Spuren folgen</b>
      <p class="hint erkl">Wo kein Weg gefunden wird (Skitour ohne Skitourenroute, Abschnitt von Hand), folgt die Linie einer deiner früheren Spuren der gleichen Sportart, wenn eine bei beiden Punkten höchstens 30 m daneben liegt und kein grosser Umweg ist. Gekennzeichnet «eigene Spur», nicht geprüft. Gerechnet im Gerät, nichts wird gesendet.${an ? ` Für ${esc(sportDef().label)} gibt es ${n} passende eigene Spur${n === 1 ? "" : "en"}.` : ""}</p>
      <div class="row"><button class="btn" id="rp-sp-sw" aria-pressed="${an}">Eigenen Spuren folgen: ${an ? "an" : "aus"}</button></div></div>`;
    $("rp-sp-sw").onclick = () => { S.set("spuren", S.get("spuren", true) === false); SPCACHE.clear(); renderSpuren(); live("Eigenen Spuren folgen: " + (S.get("spuren", true) === false ? "aus" : "an") + "."); if (ST.vias.length >= 2) reroute(false); };
  }

  /* ---------------- Ansicht ---------------- */
  function fitRoute() { if (route) fitCoords(route.lon.map((x, i) => [x, route.lat[i]])); }
  function fitCoords(cs) {
    if (!map || !cs.length) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of cs) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    // Platz für Kartenknöpfe (oben links/rechts) und – Teil 0b (K7) – unten für Massstab und Quellenangabe samt halbem Marker:
    // Start und Ziel liegen ganz im freien Kartenbereich. Das Bottom Sheet ist über die Kartenpolsterung berücksichtigt.
    const box = map.getContainer().parentElement, hoehe = (sel) => { const e = box && box.querySelector(sel); return e ? e.getBoundingClientRect().height : 0; };
    const unten = Math.max(hoehe(".maplibregl-ctrl-bottom-left"), hoehe(".maplibregl-ctrl-bottom-right"));
    map.fitBounds([[x0, y0], [x1, y1]], { padding: { top: 120, bottom: 30 + Math.round(unten), left: 30, right: 64 }, maxZoom: 16, duration: reduce() ? 0 : 600 });
  }
  const SHEETS = ["min", "half", "full"];
  /** Teil 0b (K7): die Blatthöhe wechselt animiert (0,25 s); danach die Kartenpolsterung mit der endgültigen Höhe setzen,
   *  sonst passt ein Einpassen kurz danach die Route mit der alten Höhe ein (Ziel unter dem Blatt). */
  let sheetT = 0;
  function nachSheet() { clearTimeout(sheetT); sheetT = setTimeout(applySheet, 300); }
  function setSheet(s) { ST.sheet = s; applySheet(); nachSheet(); }
  /** V9.28.1 (K1): Das kleine Blatt ist so hoch wie sein Inhalt statt fest 200 px: Griff + was oben ganz sichtbar sein muss (Sportleiste, Hinweiszeile
   *  mit Magnet, wenn gerade da die Wegwahl-Frage und die Statusmeldung) + Fuss samt Home-Balken. Gerechnet wird in PS.blattHoehen (rein, getestet). */
  const WICHTIG_KLEIN = ".rp-top, .rp-sports, .rp-line, .rp-consent, .rp-status";
  let minH = 0;
  function inhaltHoehe() {
    const el = $("planner"), sc = $("rp-scroll"), fuss = $("rp-bar"), grip = $("rp-grip");
    if (!el || !sc || !fuss || !grip || el.hidden) return 0;
    const oben = sc.getBoundingClientRect().top - sc.scrollTop;               // Oberkante des Inhalts, auch wenn das Blatt gerade gescrollt ist
    let bis = 0;
    for (const k of sc.children) { if (!k.matches(WICHTIG_KLEIN)) continue; const r = k.getBoundingClientRect(); if (r.height > 0) bis = Math.max(bis, r.bottom - oben); }
    if (!bis) return 0;
    return (el.offsetHeight - el.clientHeight) + grip.getBoundingClientRect().height + bis + 8 + fuss.getBoundingClientRect().height;
  }
  /** misst neu, schreibt das Mass als --rp-min ins Blatt und gibt die drei Höhen zurück */
  function messeMin(H) {
    const el = $("planner"), z = PS.blattHoehen(H, inhaltHoehe());
    if (z && el && z.min !== minH) { minH = z.min; el.style.setProperty("--rp-min", z.min + "px"); }
    return z;
  }
  function applySheet() {
    const el = $("planner"); if (!el) return;
    const mobile = innerWidth <= 760;
    el.dataset.sheet = ST.sheet;
    const wrap = el.parentElement;
    if (!map) return;
    if (wrap) wrap.classList.toggle("blatt-voll", !!(active() && mobile && ST.sheet === "full"));     // K7: ganz offen = Karte verdeckt
    if (!active()) { map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 }); if (wrap) wrap.style.removeProperty("--rp-h"); return; }
    if (mobile) {
      // Zielhöhe statt der gerade animierten Höhe (gleiche Werte wie im CSS: klein nach Inhalt (--rp-min), halb 54 %, ganz 100 % − 6 px)
      const H = wrap ? wrap.clientHeight : innerHeight, z = messeMin(H), ziel = z && z[ST.sheet];
      const hgt = (!el.classList.contains("dragging") && ziel) || el.getBoundingClientRect().height || 0;
      if (wrap) wrap.style.setProperty("--rp-h", Math.round(hgt) + "px");
      map.setPadding({ top: 0, left: 0, right: 0, bottom: Math.min(hgt, innerHeight * 0.6) });
    } else { if (wrap) wrap.style.setProperty("--rp-h", "0px"); map.setPadding({ top: 0, bottom: 0, left: 0, right: el.getBoundingClientRect().width || 0 }); }
  }
  function gripEvents() {
    const g = $("rp-grip"), el = $("planner");
    let y0 = null, h0 = 0, moved = false;
    g.addEventListener("pointerdown", (e) => { y0 = e.clientY; h0 = el.getBoundingClientRect().height; moved = false; try { g.setPointerCapture(e.pointerId); } catch (x) { /* */ } el.classList.add("dragging"); });
    g.addEventListener("pointermove", (e) => { if (y0 == null) return; const dy = e.clientY - y0; if (Math.abs(dy) > 4) moved = true; el.style.height = Math.max(minH || 96, Math.min(el.parentElement.clientHeight - 20, h0 - dy)) + "px"; });
    const end = () => {
      if (y0 == null) return;
      el.classList.remove("dragging");
      const H = el.parentElement.clientHeight, hgt = el.getBoundingClientRect().height;
      el.style.height = "";
      y0 = null;
      if (!moved) { setSheet(SHEETS[(SHEETS.indexOf(ST.sheet) + 1) % 3]); return; }
      setSheet(PS.naechsteStufe(hgt, messeMin(H)));          // V9.28.1: nächstgelegene Höhe statt fester Anteile (das kleine Blatt richtet sich nach dem Inhalt)
      setTimeout(() => { drawChart(); applySheet(); }, 260);
    };
    g.addEventListener("pointerup", end); g.addEventListener("pointercancel", end);
    g.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSheet(SHEETS[(SHEETS.indexOf(ST.sheet) + 1) % 3]); }
      if (e.key === "ArrowUp") { e.preventDefault(); setSheet(SHEETS[Math.min(2, SHEETS.indexOf(ST.sheet) + 1)]); }
      if (e.key === "ArrowDown") { e.preventDefault(); setSheet(SHEETS[Math.max(0, SHEETS.indexOf(ST.sheet) - 1)]); }
    });
    el.addEventListener("transitionend", () => { drawChart(); applySheet(); });
  }

  /* ---------------- Ereignisse ---------------- */
  function bind() {
    chartEvents(); gripEvents();
    $("rp-sport2").addEventListener("click", (e) => { const b = e.target.closest("[data-g]"); if (b) setSport(PS.nachGruppenTipp(b.dataset.g, ST.sport, gemerkt())); });
    $("rp-sports").addEventListener("click", (e) => { const b = e.target.closest("[data-s]"); if (b) setSport(b.dataset.s); });
    $("rp-magnet").onclick = () => magnetUmschalten();
    $("rp-magnet-m").onclick = () => magnetUmschalten();
    $("rp-opts").addEventListener("change", (e) => {
      const o = e.target.dataset.o; if (!o) return;
      ST.opts[o] = e.target.type === "checkbox" ? e.target.checked : e.target.value; S.set("opts", ST.opts);
      if (ST.vias.length >= 2) reroute(false);
    });
    $("rp-vias").addEventListener("change", (e) => {
      const sel = e.target.closest("[data-pz]"); if (!sel) return;
      ST.pausen = Array.from({ length: ST.vias.length }, (_, i) => (ST.pausen || [])[i] || 0);
      ST.pausen[+sel.dataset.pz] = +sel.value;
      recomputeSim(); buildPieces(); renderAll();
      live(`Pause ${window.ZEIT.min(+sel.value)}: spätere Durchfahrtszeiten und Wetter verschoben.`);
    });
    $("rp-vias").addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      const v = ST.vias.slice(), nm = par("names"), pz = par("pausen"), hn = par("handNach");
      const swap = (i, j) => { [v[i], v[j]] = [v[j], v[i]]; [nm[i], nm[j]] = [nm[j], nm[i]]; [pz[i], pz[j]] = [pz[j], pz[i]]; [hn[i], hn[j]] = [hn[j], hn[i]]; };
      const fertig = (why) => { ST.names = nm; ST.pausen = pz; ST.handNach = hn; setVias(v, why, { fit: false }); };
      if (b.dataset.hand != null) { const i = +b.dataset.hand; hn[i] = !hn[i] || null; fertig(hn[i] ? "von Hand" : "Wegnetz"); live(hn[i] ? `Abschnitt ${viaLabel(i, v.length)} → ${viaLabel(i + 1, v.length)} von Hand: gerade Linie zwischen deinen Punkten, nicht geprüft.` : `Abschnitt ${viaLabel(i, v.length)} → ${viaLabel(i + 1, v.length)} wieder über ${ST.sport === "skitour" ? "Skitourenrouten" : "das Wegnetz"}.`); }
      else if (b.dataset.up != null) { const i = +b.dataset.up; swap(i, i - 1); fertig("umsortiert"); }
      else if (b.dataset.dn != null) { const i = +b.dataset.dn; swap(i, i + 1); fertig("umsortiert"); }
      else if (b.dataset.del != null) { const i = +b.dataset.del; if (i > 0) hn[i - 1] = hn[i - 1] || hn[i] || null; v.splice(i, 1); nm.splice(i, 1); pz.splice(i, 1); hn.splice(i, 1); fertig("entfernt"); }
      else if (b.dataset.z != null && map) { if (innerWidth <= 760 && ST.sheet === "full") setSheet("half"); map.easeTo({ center: ST.vias[+b.dataset.z], zoom: Math.max(map.getZoom(), 14), duration: reduce() ? 0 : 500 }); }
    });
    $("rp-add").onclick = () => setAddMode(!ST.addMode);
    $("rp-tr").onclick = () => { if (window.TRUI) window.TRUI.show({}); };
    $("rp-q").addEventListener("input", (e) => sucheOrt(e.target.value));
    $("rp-q").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); const b = $("rp-qres").querySelector("[data-q]") || $("rp-qres").querySelector("[data-welt]"); if (b) b.click(); } if (e.key === "Escape") { $("rp-qres").hidden = true; } });
    $("rp-rev").onclick = () => {
      if (ST.vias.length < 2) return;
      ST.routeDirection = ST.routeDirection === "hin" ? "rueck" : "hin";
      ST.names = par("names").reverse();
      ST.pausen = par("pausen").reverse();
      const hn = par("handNach"), n = hn.length; ST.handNach = hn.map((_, i) => (i < n - 1 ? hn[n - 2 - i] : null));   // Abschnitt i rückwärts = alter Abschnitt n−2−i
      setVias(ST.vias.slice().reverse(), "umgekehrt", { fit: false });
      live("Route umgekehrt: Wegpunkte in umgekehrter Reihenfolge, wird neu berechnet.");
    };
    $("rp-loop").onclick = () => { if (ST.vias.length < 2) return; const a = ST.vias[0], b = ST.vias[ST.vias.length - 1]; if (a[0] === b[0] && a[1] === b[1]) return; const v = ST.vias.slice(); einfuegen(v, v.length, a.slice(), (ST.names || [])[0] || null); ST.handNach[v.length - 2] = null; setVias(v, "Rundtour", { fit: false }); };
    $("rp-undo").onclick = () => { if (!history.length) return; const h = history.pop(); if (Array.isArray(h)) { ST.vias = h; } else { ST.vias = h.vias; ST.names = h.names; ST.pausen = h.pausen; ST.handNach = h.handNach; } renderVias(); reroute(false); };
    $("rp-new").onclick = () => { ST.manual = PS.istNurHand(consent()); renderMagnet(); history.push({ vias: ST.vias.slice(), names: par("names"), pausen: par("pausen"), handNach: par("handNach") }); ST.vias = []; ST.names = []; ST.pausen = []; ST.wetterGespeichert = null; ST.handNach = []; ST.editId = null; ST.manual = false; $("pl-name").value = ""; $("pl-msg").textContent = ""; setAddMode(true); renderVias(); reroute(false); };
    // V6.6 (Teil 0): «Rückgängig» und «Alle Punkte löschen» auch im eingeklappten Blatt (vorher nur unten in der Werkzeugzeile)
    $("rp-undo-k").onclick = () => $("rp-undo").click();
    $("rp-clear").onclick = () => {
      if (!ST.vias.length) return;
      const gespeichert = !!ST.editId; $("rp-new").click();
      $("rp-sub").textContent = "Alle Punkte gelöscht – ↶ holt sie zurück. Tippe in die Karte: Start setzen." + (gespeichert ? " Die gespeicherte Route bleibt in «Gespeichert → Routen»; ⋯ → «Gespeicherte Route löschen» entfernt sie." : "");
    };
    /* V9.44.4 route-loeschen-1.0: «Alle Punkte löschen» und «Neu» leeren nur den Planer – eine gespeicherte Route blieb als gestrichelte Linie auf der Karte
       («ich habe sie mehrmals gelöscht, sie wird immer wieder angezeigt»). Jetzt löscht ⋯ → «Gespeicherte Route löschen» (zwei Tipps) sie wirklich. */
    $("rp-del").onclick = () => {
      const b = $("rp-del"); if (!ST.editId) { b.hidden = true; return; }
      if (!b.classList.contains("armed")) { b.classList.add("armed"); b.textContent = "Wirklich löschen?"; clearTimeout(delT); delT = setTimeout(delZurueck, 3500); return; }
      clearTimeout(delT); delZurueck();
      if (C.routes.del) C.routes.del(ST.editId);
    };
    $("rp-tabs").addEventListener("click", (e) => {
      const b = e.target.closest("[data-t]"); if (!b) return;
      if (ST.activeAnalysisTab === b.dataset.t) return;
      const had = ST.selectedSegmentIds.size > 0;
      ST.activeAnalysisTab = b.dataset.t;
      clearSel(true); buildPieces(); renderTabs(); renderLegend(); renderMap(); drawChart();
      if (had) live("Ansicht gewechselt, Auswahl aufgehoben.");
      const f = $("rpt-" + ST.activeAnalysisTab) || $("rpg-" + gruppeVon(ST.activeAnalysisTab).k); if (f) f.focus();
    });
    $("rp-tabs").addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      const bs = [...$("rp-tabs").querySelectorAll("button[data-g]")], i = bs.findIndex((b) => b.dataset.g === gruppeVon(ST.activeAnalysisTab).k);
      bs[(i + (e.key === "ArrowRight" ? 1 : -1) + bs.length) % bs.length].click();
    });
    $("rp-legend").addEventListener("click", (e) => {
      const k = e.target.closest("[data-k]"); if (k) { selectCat(k.dataset.k); return; }
      const c = e.target.closest("[data-c]"); if (c) selectClimb(c.dataset.c);
      const cz = e.target.closest("[data-cz]");
      if (cz && climbs) { const k = climbs.up.concat(climbs.down).find((x) => x.id === cz.dataset.cz); if (k) fitCoords(RT.slice(route, k.d0, k.d1)); }      // anstiege-im-graf-1.0
    });
    $("pl-close").onclick = () => C.close && C.close();
    $("pl-save").onclick = fertig;                                  // «Speichern» im Blatt «Route speichern»
    $("pl-fertig").onclick = weiter;                                // «Weiter» öffnet das Blatt
    $("rs-zurueck").onclick = () => speichernAuf(false);
    $("rp-start2").onchange = (e) => startSetzen(e.target.value);       // Stufe 1: Start-Chip
    $("rp-wxz-t").onclick = () => wxzTippen();                          // Stufe 1: Wetterzeile
    $("rs-start").onchange = (e) => {
      startSetzen(e.target.value);
    };
    $("rp-det-btn").onclick = () => detailsUmschalten();
    $("rpd-tabs").addEventListener("click", (e) => { const b = e.target.closest("[data-dt]"); if (b) detailTab(b.dataset.dt); });
    $("rpd-tabs").addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      const i = DT.indexOf(detAkt), n = DT[(i + (e.key === "ArrowRight" ? 1 : DT.length - 1)) % DT.length];
      detailTab(n); const b = $("rpdt-" + n); if (b) b.focus(); e.preventDefault();
    });
    $("rp-more").onclick = (e) => { e.stopPropagation(); menuUmschalten(); };
    $("rp-menu").addEventListener("click", (e) => { if (e.target.closest("#rp-del") && $("rp-del").classList.contains("armed")) return; setTimeout(menuZu, 0); });   // V9.44.4: der erste Tipp auf «Gespeicherte Route löschen» lässt das Menü offen (Rückfrage)
    $("rp-menu").addEventListener("keydown", (e) => { if (e.key === "Escape") { menuZu(); $("rp-more").focus(); } });
    document.addEventListener("click", (e) => { const m = $("rp-menu"); if (m && !m.hidden && !e.target.closest("#rp-bar")) menuZu(); });
    $("pl-gpx").onclick = () => gpx(false);
    $("pl-gpx-dl").onclick = () => gpx(true);
    $("pl-garmin").onclick = garminOeffnen; $("pl-gs-ja").onclick = garminSenden; $("pl-gs-nein").onclick = garminZu;
  }

  /* ---------------- Speichern / GPX / Laden ---------------- */
  function packRoute() {
    if (!route) return null;
    // Antworten kompakt speichern: Linie (Polyline 1e6), Höhe (dm-Differenzen), Abschnitte mit Merkmalen – offline wieder aufbaubar
    const legs = route.legs.map((lg, li) => {
      const i0 = lg.i0, i1 = lg.i1;
      const lon = route.lon.slice(i0, i1 + 1), lat = route.lat.slice(i0, i1 + 1), ele = route.ele.slice(i0, i1 + 1);
      const edges = route.segs.filter((s) => s.leg === li).map((s) => { const e = [s.i0 - i0, s.i1 - i0, Object.entries(s.tags).map(([k, v]) => k + "=" + v).join(" ")]; if (s.quelle && s.quelle !== "osm") e.push(s.quelle); return e; });
      return { c: encPoly(lon, lat), e: ele.map((v) => (isNum(v) ? Math.round(v * 4) : null)), ed: edges, p: lg.props };
    });
    return { legs, engine: route.engine, prov: route.prov, created: route.created };
  }
  function unpackRoute(rec) {
    const legs = rec.route.legs.map((l) => {
      const ll = decPoly(l.c);
      return { coords: ll.map((p, i) => [p[0], p[1], l.e[i] == null ? null : l.e[i] / 4]), edges: l.ed.map(([a, b, t, q]) => ({ i0: a, i1: b, tags: RT.parseTags(t), nodeTags: {}, quelle: q || "osm" })), props: l.p || {} };
    });
    return RT.buildRoute(legs, rec.vias, { sport: rec.sport, engine: rec.route.engine, prov: rec.route.prov, created: rec.route.created });
  }
  function encPoly(lon, lat) {
    let out = "", px = 0, py = 0;
    const enc = (v) => { v = v < 0 ? ~(v << 1) : v << 1; let s = ""; while (v >= 0x20) { s += String.fromCharCode((0x20 | (v & 0x1f)) + 63); v >>>= 5; } return s + String.fromCharCode(v + 63); };
    for (let i = 0; i < lon.length; i++) { const y = Math.round(lat[i] * 1e6), x = Math.round(lon[i] * 1e6); out += enc(y - py) + enc(x - px); py = y; px = x; }
    return out;
  }
  function decPoly(str) {
    let i = 0, lat = 0, lon = 0; const out = [];
    while (i < str.length) {
      for (let pass = 0; pass < 2; pass++) {
        let b, shift = 0, res = 0;
        do { b = str.charCodeAt(i++) - 63; res |= (b & 31) << shift; shift += 5; } while (b >= 32);
        const v = (res & 1) ? ~(res >> 1) : (res >> 1);
        if (pass === 0) lat += v; else lon += v;
      }
      out.push([lon / 1e6, lat / 1e6]);
    }
    return out;
  }
  function save() {
    const msg = (t) => ($("rs-msg").textContent = t);
    if (ST.vias.length < 2) { msg("Setze zuerst mindestens zwei Punkte."); return false; }
    const name = PS.name($("pl-name").value, sportDef().label, C.dateCH(RS.isoDatum(ST.startUnix) || C.iso(C.today)));
    const rec = { id: ST.editId || "u-r" + Date.now(), v: RT.VERSIONS.route, name, sport: ST.sport, opts: ST.opts, vias: ST.vias.slice(), names: ST.names, hand: par("handNach").some(Boolean) ? par("handNach") : undefined,
      coords: route ? route.lon.map((x, i) => [+x.toFixed(5), +route.lat[i].toFixed(5)]).filter((_, i, a) => i % Math.max(1, Math.round(a.length / 1500)) === 0 || i === a.length - 1) : [],
      route: route ? packRoute() : null, gezeichnet: !!(route && route.gezeichnet), km: route ? +(route.L / 1000).toFixed(2) : null, hm: route ? Math.round(route.profile.up) : null,
      start: ST.startUnix, pause: ST.pause };                  // V9.48.0 route-speichern-1.0: Start, Stopps und (wenn geladen) das Wetter mit Stand
    const wx = wetterFuerRec(); if (wx) rec.wetter = wx;
    if (!C.routes.save(rec)) { msg("Speichern nicht möglich (Speicher des Browsers voll?)."); return false; }
    ST.editId = rec.id;
    msg(PS.fertigText(name, route, ST.error));
    ST.wetterGespeichert = rec.wetter || null; ST.startGespeichert = rec.start;
    return true;
  }
  /* ---------------- V9.48.0 route-speichern-1.0: «Weiter» öffnet das Blatt «Route speichern» (Name, Start, Wetter, Speichern; danach GPX) ---------------- */
  /** Wetter an etwa zehn Stellen der Route zu den Durchfahrtszeiten – nur wenn die Prognose geladen ist. */
  function wetterEintrag() {
    if (!route || !field || !sim || sim.unzureichend || !ST.wetter || ST.wetter.status !== "ok") return null;
    const P = route.profile, pl = pausenList();
    const punkte = RS.wetterPunkte({ L: route.L, feld: field,
      zeitAn: (dd) => ST.startUnix + sim.t[Math.min(P.n, Math.round(dd / P.step))] + RT.pauseBefore(pl, dd),
      kursAn: (dd) => P.head[Math.min(P.n - 1, Math.round(dd / P.step))] });
    return RS.wetterEintrag(punkte, ST.wetter.t, field.sonnenTag ? field.sonnenTag(ST.startUnix) : null);
  }
  /** Was zur Route gespeichert wird: frische Prognose, sonst der geladene Stand derselben Route mit demselben Start (nie ein fremder Stand). */
  function wetterFuerRec() {
    const neu = wetterEintrag(); if (neu) return neu;
    return ST.wetterGespeichert && ST.fertig && ST.startGespeichert === ST.startUnix ? ST.wetterGespeichert : null;
  }
  /** GPX mit Start und Wetter nur als Text (Beschreibung und je Wegpunkt); nie eine Zeit an den Trackpunkten. */
  function gpxText(name) {
    const extra = window.TRUI && window.TRUI.gpxExtras ? window.TRUI.gpxExtras(route, sim) : null;
    const w = wetterFuerRec();
    const wx = w ? { desc: RS.gpxBeschreibung(ST.startUnix, w), vias: RS.wegpunktTexte(w.punkte, (route.vias || []).map((v) => (isNum(v.d) ? v.d : 0) / 1000)) } : null;
    return RT.gpx(route, name, ST.names, extra, wx);
  }
  const jetztS = () => Date.now() / 1000;
  /** Start ändern (Chip in der Hauptleiste oder Feld im Blatt «Route speichern»; Wert «JJJJ-MM-TTThh:mm» in Zürcher Zeit): Zeiten, Ankunft und Wetter ziehen nach. */
  function startSetzen(wert) {
    const [dd, tt] = String(wert || "").split("T");
    if (dd && tt) { ST.startUnix = FK.zurichToUnix(dd, tt.slice(0, 5)); ST.fertig = false; effortChanged(); maybeWeather(true); }
    renderWxz(); renderSpeichern();
  }
  /** Voraussichtliche Ankunft (Unix) mit Pausen, für die Dunkelheits-Warnung. */
  function endeUnix() {
    if (!route || !sim || sim.unzureichend) return null;
    const pz = pauseShare();
    return ST.startUnix + sim.moving_s * (1 + pz.share) + (pz.wegpunkte || 0);
  }
  /** Stufe 1 (stufen-1.0): Start-Chip und Wetterzeile stehen immer im Fuss, auch bei geschlossenem «Mehr». */
  function renderWxz() {
    const box = $("rp-wxz"); if (!box) return;
    const dk = $("rp-wxz-dunkel");
    if (!route) { box.hidden = true; if (dk) dk.hidden = true; return; }
    box.hidden = false;
    $("rp-startchip-t").textContent = RS.startLang(ST.startUnix) + " ✎";
    $("rp-start2").value = RS.inputWert(ST.startUnix);
    const c = consent(), st = ST.wetter || {}, w = wetterEintrag(), t = $("rp-wxz-t");
    let text, aktion = "neu";
    if (!c.wetter) { text = "Wetter laden (zustimmen)"; aktion = "zustimmen"; }
    else if (st.status === "laedt") { text = "Wetter wird geladen …"; aktion = "nichts"; }
    else if (w) { text = RS.wetterKurz(w); aktion = "wetter"; }
    else if (st.status === "zuweit") { text = `Prognose höchstens ${RS.PROGNOSE_TAGE} Tage voraus`; aktion = "nichts"; }
    else { text = st.status === "fehler" ? "Wetter nicht erreichbar – tippen zum Neuladen" : "Wetter laden"; aktion = "neu"; }
    t.textContent = text; t.dataset.aktion = aktion; t.disabled = aktion === "nichts";
    const warn = w ? RS.dunkelWarnung(w, ST.startUnix, endeUnix()) : "";
    if (dk) { dk.hidden = !warn; dk.textContent = warn ? "⚠ " + warn : ""; }
    nachSheet();
  }
  /** Tippen auf die Wetterzeile: ohne Zustimmung fragen/laden, ohne Daten neu laden, mit Daten die Wetter-Ansicht im Profil zeigen. */
  function wxzTippen() {
    const a = $("rp-wxz-t").dataset.aktion;
    if (a === "zustimmen") { S.set("consent", Object.assign(consent(), { wetter: true, wetter_am: new Date().toISOString() })); maybeWeather(true); }
    else if (a === "neu") maybeWeather(true);
    else if (a === "wetter") wetterReiter();
  }
  function wetterReiter() {
    ST.activeAnalysisTab = "temp"; clearSel(true); buildPieces(); renderTabs(); renderLegend(); renderMap();
    if (ST.sheet === "min") setSheet("half"); else nachSheet();
    requestAnimationFrame(() => { const a = $("rp-ana"), sc = $("rp-scroll"); if (a && sc) sc.scrollTop += a.getBoundingClientRect().top - sc.getBoundingClientRect().top - 4; drawChart(); renderInfo(); });
  }
  function renderSpWx() {
    const box = $("rs-wetter"); if (!box) return;
    if (!route) { box.innerHTML = '<p class="hint">Das Wetter gibt es, sobald die Route berechnet ist.</p>'; return; }
    const c = consent(), st = ST.wetter || {}, w = wetterEintrag(), alt = ST.wetterGespeichert && ST.startGespeichert === ST.startUnix ? ST.wetterGespeichert : null;
    if (!c.wetter) {
      box.innerHTML = `<p class="hint">Wetter: nicht geladen. Dafür gehen Stützpunkte der Route und die Zeiten an Open-Meteo (ohne Name oder Konto).</p><button class="btn" id="rs-wx-ok">Wetter laden (zustimmen)</button>`;
      $("rs-wx-ok").onclick = () => { S.set("consent", Object.assign(consent(), { wetter: true, wetter_am: new Date().toISOString() })); maybeWeather(true); };
    } else if (st.status === "laedt") box.innerHTML = '<p class="hint"><span class="spin" aria-hidden="true"></span> Wetter wird geladen …</p>';
    else if (w) {
      const dk = RS.dunkelWarnung(w, ST.startUnix, endeUnix()), sz = RS.sonnenZeiten(w);
      box.innerHTML = `<p class="rs-zeile" id="rs-wx-zeile">${esc(RS.wetterZeile(w, jetztS()))}</p>${sz ? `<p class="hint" id="rs-sonne">${esc(sz)} (Sonnenstunden: ganzer Tag am Start)</p>` : ""}${dk ? `<p class="warn-t" id="rs-dunkel">⚠ ${esc(dk)}</p>` : ""}<button class="btn" id="rs-wx-neu">Aktualisieren</button>`;
      $("rs-wx-neu").onclick = () => maybeWeather(true);
    }
    else if (st.status === "zuweit") box.innerHTML = `<p class="hint">Eine Prognose gibt es höchstens ${RS.PROGNOSE_TAGE} Tage im Voraus. Stelle den Start früher ein, dann lädt das Wetter.</p>`;
    else {
      const grund = st.status === "fehler" ? "Wetterdienst nicht erreichbar." : "Wetter noch nicht geladen.";
      box.innerHTML = `<p class="hint">${grund}${alt ? ` Gespeichert ist: <span id="rs-wx-alt">${esc(RS.wetterZeile(alt, jetztS()))}</span>` : ""}</p><button class="btn" id="rs-wx-neu">Aktualisieren</button>`;
      $("rs-wx-neu").onclick = () => maybeWeather(true);
    }
  }
  function renderSpeichern() {
    const p = $("rp-speichern"); if (!p || p.hidden) return;
    $("pl-name").placeholder = PS.name("", sportDef().label, C.dateCH(RS.isoDatum(ST.startUnix) || C.iso(C.today)));
    $("rs-start").value = RS.inputWert(ST.startUnix);
    const h = $("rs-start-hinweis"), pr = RS.startProbleme(ST.startUnix, jetztS());
    h.hidden = pr !== "vergangen"; h.textContent = pr === "vergangen" ? "Der Start liegt in der Vergangenheit; die Prognose gilt dann für diese Zeit." : "";
    renderSpWx();
  }
  function speichernAuf(an) {
    const p = $("rp-speichern"); if (!p) return;
    p.hidden = !an; $("planner").classList.toggle("rs-offen", !!an);
    if (an) {
      menuZu(); $("rs-msg").textContent = "";
      if (innerWidth <= 760 && ST.sheet === "min") setSheet("half"); else nachSheet();
      renderSpeichern();
    } else nachSheet();
  }
  /** «Weiter» (früher «Fertig»): öffnet das Blatt; gespeichert wird erst mit «Speichern». */
  function weiter() {
    if (ST.vias.length < 2) { $("pl-msg").textContent = "Setze zuerst mindestens zwei Punkte."; return; }
    speichernAuf(true);
  }
  /** Fertig (fertig-1.0): speichert sofort unter «Sportart Datum» (oder dem eigenen Namen aus «Details»), ohne Namensdialog; darunter GPX und Garmin. */
  function fertig() {
    if (!save()) return;
    ST.fertig = !!route; menuZu();
    renderAll(); renderGarminStand(); renderSpeichern();
    if (innerWidth <= 760 && ST.sheet === "min") setSheet("half");
    const sr = $("rp-saverow"); if (sr && !sr.hidden && sr.scrollIntoView) sr.scrollIntoView({ block: "nearest" });
  }
  /** Mehr ▾ (stufen-1.0, früher «Details»): alles Bisherige ausser dem Profil (Einstellungen, Wegpunkte, Profil, Wetter …); zu Beginn zu.
   *  planer-blatt-2.0 (Silas 8.12.2026): am Handy zieht «Mehr» das Blatt ganz auf; beim Zuklappen kommt die Höhe davor zurück (mindestens halb). */
  let vorMehr = null;
  /** planer-reiter-1.0 (Silas 14.12.2026: «zu unübersichtlich»): «Mehr» in vier Reiter gegliedert, es steht immer nur einer. Alle Kennungen und Rechnungen
   *  bleiben, nur die Aufstellung ändert sich. Route = Kennzahlen und Varianten, Tempo = Start, Intensität, Ankunft, Punkte = Suche und Wegpunkte,
   *  Optionen = So wird geroutet, Wetter und Dienste, Herkunft. Der gewählte Reiter bleibt beim Zu- und Aufklappen; ohne Route öffnet «Punkte». */
  const DT = ["route", "tempo", "punkte", "optionen"];
  let detTab = null, detAkt = "route";                      // detTab: vom Menschen gewählt (bleibt); detAkt: gerade offen (auch bei selbstgewählter Vorgabe)
  function detailTab(t, vorgabe) {
    if (!DT.includes(t)) t = "route";
    detAkt = t; if (!vorgabe) detTab = t;
    DT.forEach((k) => {
      const b = $("rpdt-" + k), p = $("rpd-" + k); if (!b || !p) return;
      b.setAttribute("aria-selected", String(k === t)); b.tabIndex = k === t ? 0 : -1; p.hidden = k !== t;
    });
    const sc = $("rp-scroll"), d = $("rp-details");
    if (sc && d && !d.hidden) { const ab = d.getBoundingClientRect().top - sc.getBoundingClientRect().top - 4; if (ab < 0) sc.scrollTop += ab; }   // neuer Reiter beginnt oben
  }
  /** Reiter, in dem ein Element von «Mehr» steht (für Tests und Sprünge aus anderen Teilen); null, wenn es nicht in einem Reiter liegt. */
  function detailTabVon(el) { const p = el && el.closest ? el.closest(".rpd-pane") : null; return p ? p.id.replace("rpd-", "") : null; }
  function detailsUmschalten(an) {
    const d = $("rp-details"), b = $("rp-det-btn"); if (!d || !b) return;
    an = an === undefined ? d.hidden : !!an;
    d.hidden = !an; b.setAttribute("aria-expanded", String(an)); b.textContent = an ? "Mehr ▴" : "Mehr ▾"; b.classList.toggle("on", an);
    if (an) { detailTab(detTab || (route ? "route" : "punkte"), true); menuZu(); }
    const zurueck = !an && innerWidth <= 760 && ST.sheet === "full" ? vorMehr : null;
    if (an) vorMehr = null;                                                // war das Blatt schon ganz offen, bleibt es beim Zuklappen ganz offen
    if (an && innerWidth <= 760 && ST.sheet !== "full") { vorMehr = ST.sheet === "min" ? "half" : ST.sheet; setSheet("full"); }
    else if (zurueck) { vorMehr = null; setSheet(zurueck); }
    else nachSheet();
    requestAnimationFrame(() => {
      if (an) { const sc = $("rp-scroll"); sc.scrollTop += d.getBoundingClientRect().top - sc.getBoundingClientRect().top - 4; }      // Details beginnen am oberen Rand des Blatts
      drawChart(); renderInfo();
    });
  }
  /** ⋯: Punkte setzen, Route umkehren, Hin und zurück, Training → Route, Rückgängig, Alle Punkte löschen, Neu. */
  function menuZu() { const m = $("rp-menu"); if (m) { m.hidden = true; $("rp-more").setAttribute("aria-expanded", "false"); } }
  let delT = null;
  function delZurueck() { const b = $("rp-del"); if (!b) return; b.classList.remove("armed"); b.textContent = "Gespeicherte Route löschen"; b.hidden = !ST.editId; }
  /** Eine gespeicherte Route wurde gelöscht (Liste oder ⋯-Menü): hält der Planer sie gerade, wird er geleert, sonst würde «Fertig» sie wieder anlegen. */
  function routeGeloescht(id) {
    if (!id || ST.editId !== id || !$("rp-new")) return;
    const name = $("pl-name").value.trim() || "Die Route";
    $("rp-new").click(); menuZu(); delZurueck();
    $("pl-msg").textContent = `«${name}» gelöscht – auch aus Gespeichert → Routen und von der Karte.`;
    $("rp-sub").textContent = "Route gelöscht. Tippe in die Karte: Start setzen.";
  }
  function menuUmschalten() { const m = $("rp-menu"), an = m.hidden; if (an) delZurueck(); m.hidden = !an; $("rp-more").setAttribute("aria-expanded", String(an)); if (an) { const b = m.querySelector("button"); if (b) b.focus(); } }
  /** Dateiname der GPX (stufen-1.0): ohne eigenen Namen «Sportart JJJJ-MM-TT» mit dem Startdatum, sonst der eigene Name; Punkte werden zu «-», Leerzeichen zu «-». */
  function gpxDatei(name) {
    const eigen = $("pl-name").value.trim(), t = window.TRUI && window.TRUI.gpxName && window.TRUI.gpxName();
    const basis = !eigen && !t && RS.isoDatum(ST.startUnix) ? `${sportDef().label} ${RS.isoDatum(ST.startUnix)}` : name.replace(/\./g, "-");
    return basis.replace(/[^\wäöüÄÖÜ -]+/g, "").trim().replace(/\s+/g, "-") + ".gpx";
  }
  async function gpx(alsDatei) {
    const msg = (t) => ($("rs-msg").textContent = t);
    if (!route) { msg("GPX gibt es nur für eine erfolgreich berechnete Route – nie als Ersatzlinie."); return; }
    const name = $("pl-name").value.trim() || (window.TRUI && window.TRUI.gpxName && window.TRUI.gpxName()) || `${sportDef().label} ${C.dateCH(RS.isoDatum(ST.startUnix) || C.iso(C.today))}`;
    const file = gpxDatei(name);
    const text = gpxText(name);
    if (alsDatei) { dateiSichern(file, text); msg(`«${file}» gesichert (Dateien → Downloads) – weiter mit «So kommt die Strecke auf Fenix und Edge».`); $("rp-garmin").open = true; return; }
    msg(await C.shareOrDownload(file, text));
  }
  /* ---------------- V9.14.0 gpx-export-2.0 (Routen 7.2): Strecke an Garmin senden ----------------
   * Nur mit ausdrücklichem Ja (Knopf «Ja, senden»). Die Seite legt nur einen verschlüsselten Auftrag an (Eingabe strecke_senden); das nächste Update lädt die
   * Strecke in Garmin Connect hoch (tools/strecken_senden.py). Aufs Gerät geschickt wird nie; nie automatisch, nie über «Alle Tage senden». */
  let GS = { bereit: null };                                       // geprüfter Auftrag, der auf das Ja wartet
  const gsId = () => "sg-" + String(ST.editId || "").replace(/[^\w.-]+/g, "").slice(0, 60);
  const gsInbox = () => (window.V5UI && window.V5UI.Inbox) || null;
  function garminZu() { GS.bereit = null; $("pl-gs").hidden = true; }
  /** Stand dieser Strecke (Auftrag liegt bereit · in Garmin Connect · nicht übernommen · Fehler) unter dem Speichern-Block. */
  function renderGarminStand() {
    const el = $("pl-gs-stand"); if (!el) return;
    const SG = window.SG, I = gsInbox();
    if (!SG || !I || !ST.editId) { el.textContent = ""; return; }
    const s = SG.stand(C.D, I.data && I.data.strecke_senden, gsId(), GS.sum);
    el.textContent = s.status ? "Garmin Connect: " + s.text : "";
  }
  async function garminOeffnen() {
    const msg = (t) => ($("rs-msg").textContent = t), SG = window.SG, I = gsInbox();
    if (!route) { msg("Garmin gibt es nur für eine erfolgreich berechnete Route – nie als Ersatzlinie."); return; }
    if (!SG || !I || !I.data) { msg("Senden an Garmin ist hier nicht verfügbar."); return; }
    if (!ST.editId) save();                                         // die Strecke gehört zu einer gespeicherten Route
    if (!ST.editId) return;
    const name = $("pl-name").value.trim() || (window.TRUI && window.TRUI.gpxName && window.TRUI.gpxName()) || `${sportDef().label} ${C.dateCH(RS.isoDatum(ST.startUnix) || C.iso(C.today))}`;
    const text = gpxText(name);
    const Q = route.quellen || {}, hm = route.profile && route.profile.up;
    const o = await SG.auftrag({ routeId: ST.editId, name, sport: ST.sport, gpx: text, hm, handKm: Q.hand > 0.5 && Q.hand < route.L - 0.5 ? Q.hand / 1000 : 0 });
    if (o.fehler) { garminZu(); msg("Nicht gesendet: " + o.fehler); return; }
    GS.sum = o.pruefsumme;
    const st = SG.stand(C.D, I.data.strecke_senden, o.id, o.pruefsumme);
    if (st.status === "gesendet" && st.gleich) { garminZu(); msg("Diese Fassung ist schon in Garmin Connect – dort bei der Strecke «An Gerät senden» tippen."); renderGarminStand(); return; }
    if (st.status === "offen" && st.gleich) { garminZu(); msg("Für diese Fassung liegt schon ein Auftrag bereit – sag im Chat «schick die Strecken»."); renderGarminStand(); return; }
    GS.bereit = o;
    $("pl-gs-text").textContent = (`«${o.name}» (${SG.TYP_TEXT[o.typ]}, ${o.km.toFixed(1).replace(".", ",")} km${o.hm != null ? ", " + o.hm + " Hm" : ""}) in Garmin Connect anlegen? Claude legt sie danach dort an, sobald du im Chat «schick die Strecken» sagst;` +
      ` aufs Gerät schickst du sie danach in Garmin Connect selbst.` + (st.status === "gesendet" ? " Eine ältere Fassung bleibt dort liegen, bis du sie löschst." : "") +
      (/von Hand gezeichnet/.test(o.beschreibung) ? " Achtung: ein Teil ist von Hand gezeichnet (kein Wegnetz) und steht so in der Beschreibung." : ""));
    $("pl-gs").hidden = false; msg("");
  }
  async function garminSenden() {
    const msg = (t) => ($("rs-msg").textContent = t), o = GS.bereit, I = gsInbox();
    if (!o || !I) { garminZu(); return; }
    o.erstellt = o.ja_am = new Date().toISOString();                // der Zeitpunkt des Ja
    if (!Array.isArray(I.data.strecke_senden)) I.data.strecke_senden = [];
    try { await I.upsert("strecke_senden", o); } catch (e) { msg("Der Auftrag konnte nicht gespeichert werden."); return; }
    garminZu(); msg(`Auftrag für «${o.name}» liegt bereit – sag im Chat «schick die Strecken», dann legt Claude sie in Garmin Connect an.`); renderGarminStand();
  }
  /** V6.6 (Teil 0): GPX als Datei sichern statt teilen – im Teilen-Menü fehlt Garmin Connect oft, aus der Dateien-App klappt es meist. */
  function dateiSichern(file, text) {
    const blob = new Blob([text], { type: "application/gpx+xml" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  function loadSaved(rec) {
    open();
    ST.editId = rec.id; $("pl-name").value = rec.name || "";
    if (rec.sport && RT.SPORTS[rec.sport]) ST.sport = rec.sport;
    else if (rec.sport === "laufen" || rec.sport === "wandern" || rec.sport === "mtb" || rec.sport === "rennrad" || rec.sport === "skitour") ST.sport = rec.sport;
    ST.opts = rec.opts || {}; ST.names = rec.names || []; ST.handNach = rec.hand || []; ST.pausen = [];
    // V9.48.0: gespeicherter Start gilt nur, solange er nicht vorbei ist (sonst die Standardzeit); Stopps und der gespeicherte Wetterstand kommen mit
    ST.startUnix = RS.startFuerGeladene(rec.start, jetztS(), defaultStart()); ST.pause = rec.pause != null ? String(rec.pause) : "auto";
    ST.wetterGespeichert = rec.wetter || null; ST.startGespeichert = isNum(rec.start) ? rec.start : null;
    loadEffort(); renderSports(); renderOpts();
    ST.fertig = false;
    if (rec.v && rec.route) {
      ST.vias = rec.vias.slice(); renderVias(); setAddMode(false);
      try { route = unpackRoute(rec); ST.activeRouteId = route.id; ST.error = null; ST.fertig = true; afterRoute(true); $("pl-msg").textContent = `Gespeicherte Route vom ${new Date(rec.route.created).toLocaleDateString("de-CH")} (offline aus dem Speicher).`; return; }
      catch (e) { route = null; }
    }
    const pts = rec.vias || (rec.coords || []).map((c) => [c[0], c[1]]);
    if (!rec.v && pts.length > 25) { ST.manual = true; $("pl-msg").textContent = "Früher als Luftlinie gespeichert (viele Punkte): als von Hand gezeichnete Linie geladen."; }
    else if (!rec.v) $("pl-msg").textContent = "Früher als Luftlinie gespeichert: die Punkte werden jetzt als Wegpunkte geroutet.";
    ST.vias = pts; renderVias(); setAddMode(false); reroute(true);
  }

  /* ---------------- Öffnen / Schliessen ---------------- */
  let isOpen = false;
  function active() { return isOpen; }
  function open() {
    if (isOpen) return;
    isOpen = true; $("planner").hidden = false;
    setAddMode(ST.vias.length < 2);
    // iPhone: beim Punktesetzen möglichst viel Karte, mit Route halbhoch
    if (innerWidth <= 760) ST.sheet = ST.vias.length < 2 ? "min" : "half";
    applySheet(); nachSheet(); renderAll();
    if (map) renderMap();             // Teil 0b (K4): zeichnet den letzten Stand wieder (Route, Marker, Varianten, Windpfeile)
    if (window.TRUI && window.TRUI.planerAuf) { try { window.TRUI.planerAuf(); } catch (e) { console.error(e); } }
  }
  /** Teil 0b (K4): Schliessen nimmt alles von der Karte, was Planer und «Training → Route» gezeichnet haben; gespeicherte Routen
   *  (Ebene routes) bleiben. Der Stand bleibt erhalten und erscheint beim nächsten Öffnen wieder. */
  const PLANER_QUELLEN = ["rt", "rt-cur", "rt-draft", "rt-alt", "rt-wind", "rt-hand", "rt-gap", "rt-grv"];
  function close() {
    isOpen = false; $("planner").hidden = true;
    const wrap = $("planner").parentElement; if (wrap) wrap.classList.remove("blatt-voll");
    if (map) {
      map.getCanvas().style.cursor = "";
      markers.forEach((m) => m.remove()); markers = [];
      altMarkers.forEach((m) => m.remove()); altMarkers = [];
      for (const id of PLANER_QUELLEN) if (map.getSource(id)) map.getSource(id).setData({ type: "FeatureCollection", features: [] });
      map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
    }
    if (window.TRUI && window.TRUI.planerZu) { try { window.TRUI.planerZu(); } catch (e) { console.error(e); } }
  }
  function planRoute() {
    if (!route) return null;
    return { ll: route.lon.map((x, i) => [x, route.lat[i]]), ele: route.ele.map((e) => (isNum(e) ? e : null)), label: route.gezeichnet ? "von Hand gezeichnet" : `geroutet (${route.prov.routing}, Profil ${RT.profilName(route.engine)})` };
  }

  /** V5.7 Smart Training Routes: einen Vorschlag in den Planer laden (gleiche Wegpunkte, Variante fest, Workout-Intensität). */
  function loadTraining(cfg) {
    open();
    ST.sport = cfg.sport; S.set("sport2", ST.sport); ST.opts = Object.assign({}, cfg.opts || {}); ST.manual = false;
    ST.names = (cfg.names || []).slice(); ST.pausen = []; ST.handNach = []; ST.editId = null; ST.wetterGespeichert = null; $("pl-name").value = cfg.name || "";
    if (isNum(cfg.startUnix)) ST.startUnix = cfg.startUnix;
    ST.pause = isNum(cfg.pauseMin) ? String(cfg.pauseMin) : "auto";
    const def = sportDef();
    if (cfg.effort && def.modi.includes(cfg.effort.mode) && isNum(cfg.effort.value)) { ST.effortMode = cfg.effort.mode; ST.effortValue = cfg.effort.value; } else loadEffort();
    ST.variantWahl = cfg.variantWahl || "auto";
    renderSports(); renderOpts();
    ST.vias = cfg.vias.map((p) => [+p[0], +p[1]]); renderVias(); setAddMode(false);
    clearSel(true);
    reroute(true);
  }
  /** Abschnitte einer bereits gerechneten Antwort in den Cache legen (gleicher Schlüssel wie legsFor): keine Doppelanfrage. */
  function primeLegs(ep, eng, vias, legs, opt) {
    legs.forEach((leg, i) => { const key = [ep, eng.engine, JSON.stringify(eng.params), vias[i].join(","), vias[i + 1].join(","), (opt && opt.alt) || 0, (opt && opt.nogos) || ""].join("|"); CACHE.set(key, Promise.resolve(leg)); });
  }
  window.RTUI = { init, open, close, active, mapClick, detailTab, detailTabVon, loadSaved, planRoute, routeGeloescht, state: () => ST, route: () => route, sim: () => sim, climbs: () => climbs, pieces: () => pieces, farbe,
    setCursor: (d) => setCursor(d, "api"), selectCat, selectClimb, setSheet, setSport, map: () => map,
    loadTraining, primeLegs, inputFor, bfetch: () => BF, endpoint: () => S.get("endpoint", RT.ENDPOINT), profilId: (sport, neu) => profilId(sport, S.get("endpoint", RT.ENDPOINT), neu),
    profilFehler: () => PROF.fehler || null, consent, setConsent: (o) => S.set("consent", Object.assign(consent(), o)), fitCoords, redraw: () => { drawChart(); renderInfo(); }, recompute: () => effortChanged(), store: S, get roh() { return C ? C.store : null; } };
})();
