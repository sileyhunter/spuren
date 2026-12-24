/* Ironman Notebook – Offline-Speicher (V5.3, Dateiliste V5.7, V8.1: js/v81.js, js/v81-ui.js, V8.1.1: js/verpflegung.js, js/verpflegung-ui.js, V8.2: js/v82.js, js/v82-ui.js, V8.3: js/v83.js, js/v83-ui.js, V8.5: js/v85.js, js/v85-ui.js, V9.1: js/v91.js, V9.2: js/v92.js, js/v92-ui.js, V7.0: js/v7.js, js/v7-ui.js; V7.3: js/v73.js, js/v73-ui.js, logo-einheit.jpg; V7.4: js/v74.js, js/v74-ui.js; V7.5: js/v75.js, js/v75-ui.js; V7.6: js/v76.js). Netz zuerst, bei fehlendem Netz die zuletzt geladene Fassung.
   Gespeichert werden nur die Seite, die Skripte, die verschlüsselte data.enc.json und (V5.6) bereits geöffnete, ebenfalls
   verschlüsselte Sekundenreihen aus serien/ und (V7.6.2) die verschlüsselten Fotos aus bilder/; Kartenkacheln und Fremddienste nie – ausser den Offline-Gebieten (karte-offline-1.0, V9.99.93): die lädt die Seite auf Wunsch
   selbst in den eigenen Speicher «notebook-kacheln» (nur swisstopo, siehe js/karte-offline.js); der Worker liefert daraus aus und lässt sonst das Netz arbeiten. */
const CACHE = "notebook-v999150-folgetag-uhr-saetze-2026-12-24";
const SHELL = ["./", "index.html", "demo.html", "js/kompat.js", "js/zeit.js", "js/datenformat.js", "js/formkurve.js", "js/v5-ui.js", "js/v5-ausdauer.js", "js/v5-extra.js", "js/route.js", "js/karte-ebenen.js", "js/karte-offline.js", "js/karte-offline-ui.js", "js/karte-cache.js", "js/welt-suche.js", "js/karte-filter.js", "js/karte-heat.js", "js/jagd-wind.js", "js/strecke-garmin.js", "js/planer-schlank.js", "js/route-speichern.js", "js/route-wetter.js", "js/paesse.js", "js/route-spuren.js", "js/routen-ui.js", "js/training-route.js", "js/training-ui.js", "js/v53-extra.js", "js/v55.js", "js/v55-schwimmen.js", "js/analyse.js", "js/explorer.js", "js/v56.js", "js/eingang.js", "js/v59-logik.js", "js/v59.js", "js/v6.js", "js/zonen-ansicht.js", "js/heute-woche.js", "js/v6-heute.js", "js/datei-import.js", "js/v6-plan.js", "js/v61.js", "js/v62.js", "js/v64.js", "js/wissen.js", "js/hilfe.js", "js/warum.js", "js/schwimmen.js", "js/schwimmen-ui.js", "js/lauf-uebungen.js", "js/lauf-uebungen-ui.js", "js/v64-ui.js", "js/v65.js", "js/v65-ui.js", "js/v66.js", "js/v66-ui.js", "js/v7.js", "js/v7-ui.js", "js/rennen.js", "js/rennen-verlauf.js", "js/rennen-ui.js", "js/status-verlauf.js", "js/status-verlauf-ui.js", "js/trainingsdaten.js", "js/trainingsdaten-ui.js", "js/analyse-bausteine.js", "js/intensitaet.js", "js/intensitaet-ui.js", "js/laktat.js", "js/laktat-ui.js", "js/erholung.js", "js/erholung-ui.js", "js/kurve.js", "js/plan-uebersicht.js", "js/plan-uebersicht-ui.js", "js/analyse-grafik.js", "js/historie.js", "js/historie-ui.js", "js/entwicklung.js", "js/entwicklung-ui.js", "js/umfang.js", "js/umfang-ui.js", "js/reaktionen.js", "js/reaktionen-ui.js", "js/ausdauer.js", "js/ausdauer-ui.js", "js/rennen-blatt.js", "js/rennen-blatt-ui.js", "js/schwimmen-blatt.js", "js/schwimmen-blatt-ui.js", "js/koerper.js", "js/koerper-ui.js", "js/filterwahl-ui.js", "js/labor-ui.js", "js/planvergleich-ui.js", "js/bestleistungen.js", "js/bestleistungen-ui.js", "js/plan-unter.js", "js/v73.js", "js/einheit-texte.js", "js/v73-ui.js", "js/v74.js", "js/v74-ui.js", "js/wetter-plan.js", "js/v75.js", "js/v75-ui.js", "js/v76.js", "js/v77.js", "js/v77-ui.js", "js/v78.js", "js/v78-ui.js", "js/trainingseffekt.js", "js/tagesform.js", "js/wochenurteil.js", "js/v81.js", "js/v81-ui.js", "js/verpflegung.js", "js/verpflegung-ui.js", "js/rennstrategie.js", "js/rennstrategie-ui.js", "js/v82.js", "js/v82-ui.js", "js/v83.js", "js/v83-ui.js", "js/v85.js", "js/v85-ui.js", "js/v91.js", "js/v94.js", "js/v92.js", "js/v93.js", "js/v92-ui.js", "css/v6.css", "brouter/rennrad-asphalt.brf",
  "manifest.webmanifest", "manifest-demo.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png", "logo.jpg", "logo-kopf.jpg", "logo-einheit.jpg"];
const CDN = ["https://cdnjs.cloudflare.com/ajax/libs/maplibre-gl/4.7.1/", "https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/"];
// karte-offline-1.0 (V9.99.93): Offline-Gebiete. Der Speicher hat einen festen Namen (kein Teil von CACHE), damit ein Update der Seite ihn nicht löscht;
// geschrieben und geleert wird er nur von der Seite («Gebiet laden», «Löschen»). Der Worker liest nur: Treffer → gespeicherte Kachel, sonst Netz wie bisher.
const KACHELN = "notebook-kacheln";
const KACHEL_HOST = "wmts.geo.admin.ch";
const kachelAntwort = async (req) => {
  try {
    if (await caches.has(KACHELN)) { const c = await caches.open(KACHELN); const t = await c.match(req.url, { ignoreVary: true }); if (t) return t; }
  } catch (err) { /* Speicher nicht lesbar: Netz */ }
  return fetch(req);
};
// V5.7.1: data.enc.json gehört zum Grundbestand, und beim Wechsel auf eine neue Fassung werden die bereits gespeicherten Daten und
// Sekundenreihen (beide verschlüsselt) übernommen – sonst stünde die Seite direkt nach einem Update ohne Netz ohne Daten da.
// technik-1.0 (V9.99.56): Grundbestand alles oder nichts. Vorher wurde jeder Fehler beim Laden verschluckt: brach die Verbindung mitten im Update ab,
// stand ein halber Speicher unter dem neuen Namen und wurde beim Aktivieren trotzdem zur Seite (neue index.html mit fehlenden Skripten, offline weisse Seite).
// Jetzt schlägt die Installation fehl, die alte Fassung bleibt aktiv, und der Browser versucht es beim nächsten Start noch einmal. Nur die Dateien in WAHLWEISE
// (Demo, Demo-Manifest, BRouter-Profil, Daten) dürfen fehlen; die Daten kommen dann aus dem alten Speicher (activate) oder beim nächsten Abruf.
// «no-cache»: c.add() liest sonst aus dem HTTP-Speicher des Browsers (GitHub Pages: max-age=600) und könnte kurz nach einem Veröffentlichen alte Dateien einfrieren.
const WAHLWEISE = ["demo.html", "manifest-demo.webmanifest", "brouter/rennrad-asphalt.brf", "data.enc.json"];
const ladeNeu = (c, u) => c.add(new Request(u, { cache: "no-cache" }));
self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(SHELL.filter((u) => !WAHLWEISE.includes(u)).map((u) => ladeNeu(c, u)));
    await Promise.all(WAHLWEISE.map((u) => ladeNeu(c, u).catch(() => null)));
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    const neu = await caches.open(CACHE);
    for (const k of await caches.keys()) {
      if (k === CACHE || k === KACHELN) continue;
      try {
        const alt = await caches.open(k);
        for (const req of await alt.keys()) {
          const ur = new URL(req.url), p = ur.pathname;
          // technik-1.0 (V9.99.56): auch die Fremdquellen (MapLibre, Chart.js, Schriften; feste Versionen) übernehmen. Vorher fehlten sie nach jedem Update, bis die Seite einmal mit Netz gestartet war:
          // ein Start ohne Netz direkt nach einem Update hatte dann weder Karte noch Diagramme (im Chrome-Test: 0 statt 4 Einträge von Fremdquellen im neuen Speicher).
          if ((ur.origin !== self.location.origin || /\/data\.enc\.json$/.test(p) || /\/(serien|bilder)\/[0-9a-f]{24}\.bin$/.test(p)) && !(await neu.match(req))) { const m = await alt.match(req); if (m) await neu.put(req, m); }
        }
      } catch (err) { /* alte Fassung nicht lesbar: weiter */ }
      await caches.delete(k);
    }
    await self.clients.claim();
  })());
});
// start-schneller-2.0 (V9.66.0): Netz zuerst wie bisher, aber
// (1) kommt innerhalb von NETZ_MS keine Antwort (schwache Verbindung), antwortet die gespeicherte Kopie; die Anfrage läuft weiter und füllt den Speicher für den nächsten Start;
// (2) in den Speicher wird nur geschrieben, wenn die Datei neu ist (ETag oder Last-Modified anders): sonst würden bei jedem Start rund 80 Dateien und die 5 MB Daten neu geschrieben.
const NETZ_MS = 4000;
const gleichWie = (a, b) => {
  const ea = a.headers.get("etag"), eb = b.headers.get("etag");
  if (ea && eb) return ea === eb;
  const la = a.headers.get("last-modified"), lb = b.headers.get("last-modified");
  return !!(la && lb && la === lb);
};
// start-speicher-1.0 (V9.99.89, Silas 14.12.2026: «ja» zu «sofort mit den gespeicherten Daten starten»): Die Daten (data.enc.json) kommen beim Start sofort aus dem Speicher; ob es neuere gibt,
// wird im Hintergrund beim Server geprüft (nur ein «unverändert» wenn alles gleich ist). Gibt es neuere, werden sie gespeichert und die Seite meldet «Neue Daten vom Update – antippen»
// (message «daten-neu»; «daten-gleich», wenn nichts Neues da ist). Vorher wartete der Start bis zu 4 s auf das Netz (auf 4G nach jedem Update rund 5 s statt 2 s).
// Ohne gespeicherte Kopie, oder wenn sie älter als DATEN_MAX_ALTER ist (lange nicht geöffnet), bleibt es beim Netz zuerst. Der Abruf mit Suchteil (?frisch=…) – hinter dem Knopf «Neue Daten» –
// holt immer beim Server und schreibt in den Speicher, bevor die Seite neu lädt.
const DATEN_MAX_ALTER = 48 * 3600 * 1000;
const meldung = (m) => self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => cs.forEach((c) => c.postMessage(m))).catch(() => null);
const datenErneuern = async (req, key, alt) => {
  try {
    const r = await fetch(req);
    if (!r || !r.ok) return;
    if (gleichWie(alt, r)) { try { if (r.body) r.body.cancel().catch(() => null); } catch (err) { /* schon geschlossen */ } await meldung({ typ: "daten-gleich" }); return; }
    const c = await caches.open(CACHE);
    await c.put(key, r.clone());        // erst speichern, dann melden: tippt man danach auf «Neue Daten», liegen sie schon im Speicher
    await meldung({ typ: "daten-neu", marke: r.headers.get("etag") || r.headers.get("last-modified") || "" });
  } catch (err) { /* ohne Netz: es bleibt bei der gespeicherten Kopie */ }
};
const datenSchnell = async (e, req, key) => {
  const m = await caches.match(key, { ignoreSearch: true });
  if (!m) return null;
  const d = Date.parse(m.headers.get("date") || "");
  if (isFinite(d) && Date.now() - d > DATEN_MAX_ALTER) return null;
  e.waitUntil(datenErneuern(req, key, m));
  const h = new Headers(m.headers);
  h.set("x-spuren-speicher", "1");      // die Seite weiss: das sind gespeicherte Daten, die Prüfung beim Server läuft noch
  return new Response(m.body, { status: m.status, statusText: m.statusText, headers: h });
};
const datenFrisch = async (req, key) => {
  try {
    const r = await fetch(req);
    if (r && r.ok) { const c = await caches.open(CACHE), v = await c.match(key); if (!v || !gleichWie(v, r)) await c.put(key, r.clone()); }
    return r;
  } catch (err) { return (await caches.match(key, { ignoreSearch: true })) || Response.error(); }
};
const netzZuerst = (e, req, key) => {
  const ausSpeicher = () => caches.match(key, { ignoreSearch: true }).then((m) => m || (req.mode === "navigate" ? caches.match("index.html") : null));
  let schreiben = null;
  // technik-1.0 (V9.99.56): beim Abruf bleibt es bei der Betriebsart der Seite (die Daten fragt die Seite selbst mit «no-cache» an). Ein erzwungenes «no-cache» für alle
  // eigenen Dateien kostete im Messaufbau (4G) beim Start 0,2 bis 0,5 s und brachte nichts: «Alte Fassung nach dem Veröffentlichen» verhindert das Laden beim Install (oben, «no-cache»),
  // das auch den HTTP-Speicher des Browsers mit der neuen Fassung auffrischt.
  const holen = fetch(req).then((r) => {
    if (r && (r.ok || r.type === "opaque")) {
      const cp = r.clone();       // gleich hier kopieren: später ist der Inhalt schon an die Seite gegangen
      schreiben = caches.open(CACHE).then(async (c) => {
        const vorhanden = r.type === "opaque" ? null : await c.match(key);
        if (vorhanden && gleichWie(vorhanden, cp)) { try { if (cp.body) cp.body.cancel().catch(() => null); } catch (err) { /* schon geschlossen */ } return; }       // Kopie verwerfen, ohne auf die Seite zu warten
        await c.put(key, cp);
      }).catch(() => null);
    }
    return r;
  });
  e.waitUntil(holen.then(() => schreiben).catch(() => null));
  return new Promise((antwort) => {
    let fertig = false;
    const zu = (r) => { if (!fertig) { fertig = true; clearTimeout(t); antwort(r); } };
    const t = setTimeout(() => { ausSpeicher().then((m) => { if (m) zu(m); }).catch(() => null); }, NETZ_MS);
    holen.then(zu, () => ausSpeicher().then((m) => zu(m || Response.error())).catch(() => zu(Response.error())));
  });
};
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const u = new URL(req.url);
  if (u.host === KACHEL_HOST) { e.respondWith(kachelAntwort(req)); return; }
  const same = u.origin === self.location.origin;
  const cdn = CDN.some((p) => req.url.startsWith(p)) || u.host === "fonts.googleapis.com" || u.host === "fonts.gstatic.com";
  if (!same && !cdn) return;
  const key = same ? new Request(u.origin + u.pathname) : req;
  if (same && /\/data\.enc\.json$/.test(u.pathname)) {
    if (u.search) { e.respondWith(datenFrisch(req, key)); return; }
    e.respondWith(datenSchnell(e, req, key).then((m) => m || netzZuerst(e, req, key), () => netzZuerst(e, req, key)));
    return;
  }
  e.respondWith(netzZuerst(e, req, key));
});
