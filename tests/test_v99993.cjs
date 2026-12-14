/* V9.99.93 karte-offline-1.0 – «Gebiet laden» (Offline-Karte).
   A: Rechnung (js/karte-offline.js): Kachelnummern gegen eine zweite Formel, Zahl und Reihenfolge der Kacheln, Stufen, Grenzen, Quellen ohne Doppelte, Liste der Gebiete, Löschen nur der verwaisten Kacheln.
   B: Service Worker (sw.js, in Node simuliert): Kacheln von swisstopo kommen aus «notebook-kacheln», sonst aus dem Netz; ein Update löscht den Kachelspeicher nicht; andere Hosts bleiben unberührt.
   C: Einbau (index.html, sw.js, Oberfläche): Skripte, Reiter «Karte», Versionskennung, offen-Punkt, Quellenangaben. Alle Zahlen sind erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ROOT = path.join(__dirname, "..");
const R = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const KO = require("../js/karte-offline.js");

/* ---------- A: Rechnung ---------- */
// zweite, unabhängige Formel (Standard der Kachelschemata: Mercator mit asinh)
const refX = (lon, z) => Math.floor(((lon + 180) / 360) * 2 ** z);
const refY = (lat, z) => Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * 2 ** z);
const BEISPIEL = [8.0, 46.7, 8.1, 46.8];                 // etwa 7,7 × 11 km, erfunden

test("Kachelnummern stimmen mit einer zweiten Formel überein, auch an den Rändern", () => {
  for (const z of [0, 1, 5, 8, 12, 14, 16, 18]) for (const [lon, lat] of [[8.2, 46.8], [-179.99, 0], [179.99, -60], [0, 84], [7.44, 46.95], [-122.4, 37.8]]) {
    assert.equal(KO.kachelX(lon, z), refX(lon, z), `x z${z} ${lon}`);
    assert.equal(KO.kachelY(lat, z), refY(lat, z), `y z${z} ${lat}`);
  }
  assert.equal(KO.bereich([-180, -85, 180, 85], 0).n, 1);
  assert.equal(KO.bereich([-180, -85, 180, 85], 3).n, 64);
  const b = KO.bereich([-180, -90, 180, 90], 4);            // über den Rand hinaus: auf die Welt begrenzt
  assert.deepEqual([b.x0, b.x1, b.y0, b.y1], [0, 15, 0, 15]);
});

test("bereich: ungültige Eingaben ergeben null, kein Absturz", () => {
  for (const x of [null, [], [1, 2, 3], [NaN, 0, 1, 1], [5, 0, 4, 1], [0, 5, 1, 4], "x"]) assert.equal(KO.bereich(x, 5), null);
  assert.equal(KO.bereich(BEISPIEL, -1), null);
  assert.equal(KO.bereich(BEISPIEL, 2.5), null);
  assert.equal(KO.bereich(BEISPIEL, 30), null);
});

test("zaehle und liste: gleiche Zahl, keine doppelten Kacheln, Stufe für Stufe, jede Kachel liegt im Bereich", () => {
  const c = KO.zaehle(BEISPIEL, 8, 14), l = KO.liste(BEISPIEL, 8, 14);
  assert.equal(l.length, c.n);
  assert.equal(new Set(l.map((k) => k.join("/"))).size, l.length);
  assert.deepEqual(c.proZoom.map((p) => p.z), [8, 9, 10, 11, 12, 13, 14]);
  let i = 0;
  for (const p of c.proZoom) {
    const b = KO.bereich(BEISPIEL, p.z);
    for (let k = 0; k < p.n; k++, i++) { const [z, x, y] = l[i]; assert.equal(z, p.z); assert.ok(x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1); }
  }
  // je Stufe ungefähr viermal so viele Kacheln wie auf der Stufe davor (ab dort, wo der Ausschnitt mehrere Kacheln hat)
  const hoch = KO.zaehle(BEISPIEL, 15, 17).proZoom.map((p) => p.n);
  assert.ok(hoch[1] / hoch[0] > 3.5 && hoch[1] / hoch[0] < 4.5 && hoch[2] / hoch[1] > 3.5 && hoch[2] / hoch[1] < 4.5, hoch.join(","));
  // Mittelpunkt des Ausschnitts steckt auf jeder Stufe in der Liste
  for (let z = 8; z <= 14; z++) assert.ok(l.some(([zz, x, y]) => zz === z && x === refX(8.05, z) && y === refY(46.75, z)), "Mitte fehlt auf z" + z);
});

test("liste: ein zu grosser Auftrag ergibt nichts (Schutz des Speichers), die Welt auf Stufe 8 hat 65’536 Kacheln", () => {
  assert.equal(KO.zaehle([-180, -85, 180, 85], 8, 8).n, 65536);
  assert.deepEqual(KO.liste([-180, -85, 180, 85], 8, 8), []);
  assert.deepEqual(KO.liste(BEISPIEL, 8, -1), []);
});

test("url: Form wie in index.html (WMTS 3857, Zoom/Spalte/Zeile), nur der Dienst von swisstopo", () => {
  const q = KO.quelle("farbe");
  assert.equal(KO.url(q, 12, 2134, 1436), "https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.pixelkarte-farbe/default/current/3857/12/2134/1436.jpeg");
  const index = R("index.html");
  assert.ok(index.includes("https://wmts.geo.admin.ch/1.0.0/${layer}/default/current/3857/{z}/{x}/{y}.${ext}"), "Adressform in index.html geändert: karte-offline.js anpassen");
  for (const [k, q2] of Object.entries(KO.GRUND).concat(Object.entries(KO.EBENEN))) {
    assert.match(KO.url(q2, 9, 1, 2), /^https:\/\/wmts\.geo\.admin\.ch\/1\.0\.0\/ch\.[a-z0-9._-]+\/default\/current\/3857\/9\/1\/2\.(jpeg|png)$/, k);
    assert.ok(q2.kb > 0 && q2.label, k);
  }
  // die Ebenen-Namen und -Formate stimmen mit den Schweizer Karten in index.html überein
  for (const [layer, ext] of [["ch.swisstopo.pixelkarte-grau", "jpeg"], ["ch.swisstopo.pixelkarte-farbe", "jpeg"], ["ch.swisstopo.swissimage", "jpeg"], ["ch.swisstopo.swisstlm3d-wanderwege", "png"], ["ch.astra.veloland", "png"], ["ch.astra.mountainbikeland", "png"]]) {
    assert.ok(index.includes(`WMTS("${layer}", "${ext}")`), "index.html kennt " + layer + " nicht mit " + ext);
  }
  for (const id of ["ch.swisstopo.pixelkarte-farbe-winter", "ch.swisstopo-karto.skitouren", "ch.swisstopo-karto.schneeschuhrouten", "ch.swisstopo.hangneigung-ueber_30", "ch.bafu.wrz-wildruhezonen_portal", "ch.bafu.bundesinventare-jagdbanngebiete", "ch.astra.wanderland"]) {
    assert.ok(index.includes(`id: "${id}"`), "WMTS_EXTRA in index.html kennt " + id + " nicht");
  }
});

test("quellenFuer: Grundkarte zuerst, eingeschaltete Zusatzebenen danach, «Nacht» und «Landeskarte s/w» sind dieselben Kacheln (nur einmal)", () => {
  assert.deepEqual(KO.quellenFuer("farbe", ["wander", "skitouren"]).map((q) => q.key), ["farbe", "wander", "skitouren"]);
  assert.deepEqual(KO.quellenFuer("nacht", ["nacht", "grau", "wander"]).map((q) => q.key), ["nacht", "wander"]);
  assert.deepEqual(KO.quellenFuer("ot", ["wander"]).map((q) => q.key), ["wander"], "Auslandskarte: keine Grundkarte");
  assert.deepEqual(KO.quellenFuer("luft", ["gibtsnicht", "velo", "velo"]).map((q) => q.key), ["luft", "velo"]);
  assert.deepEqual(KO.quellenFuer("luft", null).map((q) => q.key), ["luft"]);
});

test("erlaubt: nur die fünf Schweizer Grundkarten; Auslandskarten nicht, mit Begründung", () => {
  for (const id of ["grau", "nacht", "farbe", "winter", "luft"]) assert.equal(KO.erlaubt(id).ok, true, id);
  for (const id of ["ot", "ignplan", "igntopo", "bmat", "mapy_out", "mapy_win", "tf_out", "nix"]) {
    const e = KO.erlaubt(id);
    assert.equal(e.ok, false, id);
    assert.match(e.grund, /Schweizer Karten/);
  }
  // jede Grundkarte, die index.html anbietet, ist entweder freigegeben oder ausdrücklich nicht
  const ids = [...R("index.html").matchAll(/data-base="([a-z_]+)"/g)].map((m) => m[1]);
  assert.ok(ids.length >= 12);
  for (const id of new Set(ids)) assert.equal(typeof KO.erlaubt(id).ok, "boolean");
});

test("plan: Stufen, Schätzung, Grenzen; ein Ausschnitt ausserhalb der Schweiz und ein zu grosser werden abgelehnt", () => {
  const qs = KO.quellenFuer("farbe", ["wander"]);
  const p = KO.plan(BEISPIEL, "normal", qs);
  assert.equal(p.ok, true);
  assert.equal(p.z2, 14);
  assert.equal(p.kacheln, KO.zaehle(BEISPIEL, 8, 14).n * 2);
  assert.ok(Math.abs(p.mb - (KO.zaehle(BEISPIEL, 8, 14).n * (24 + 6)) / 1024) < 1e-9);
  assert.ok(KO.plan(BEISPIEL, "fein", qs).kacheln > p.kacheln && KO.plan(BEISPIEL, "uebersicht", qs).kacheln < p.kacheln);
  assert.equal(KO.stufe("quatsch").id, "normal", "unbekannte Stufe → Standard");
  // die ganze Schweiz in «Fein» ist zu viel
  const ch = KO.plan([5.9, 45.8, 10.6, 47.9], "fein", qs);
  assert.equal(ch.ok, false); assert.match(ch.grund, /Zu gross/);
  // ein Gebiet ohne Karte, ein ungültiges und eines im Ausland
  assert.match(KO.plan(BEISPIEL, "normal", []).grund, /Keine Karte/);
  assert.match(KO.plan([1, 2, 1, 1], "normal", qs).grund, /Ungültig/);
  const aus = KO.plan([100.0, 8.0, 100.1, 8.1], "uebersicht", qs);
  assert.equal(aus.ok, false); assert.match(aus.grund, /ausserhalb der Schweiz/);
  // Grenzwerte
  assert.equal(KO.MAX_KACHELN, 8000); assert.equal(KO.MAX_MB, 250);
  const gross = KO.plan([6.0, 46.0, 10.0, 47.5], "uebersicht", KO.quellenFuer("luft", ["wander", "velo", "mtb", "skitouren", "schneeschuh", "hang30", "wrz", "jbg", "wanderland"]));
  assert.equal(gross.ok, gross.kacheln <= KO.MAX_KACHELN && gross.mb <= KO.MAX_MB);
});

test("Anzeige: Zahlen mit ’, MB mit passender Stelle, Name aus Eingabe oder Datum, Ausschnittsgrösse in km", () => {
  assert.equal(KO.zahl(1234567), "1’234’567"); assert.equal(KO.zahl(12), "12"); assert.equal(KO.zahl(null), "0");
  assert.equal(KO.mbText(0.04), "unter 0.1 MB"); assert.equal(KO.mbText(3.456), "3.5 MB"); assert.equal(KO.mbText(48.4), "48 MB");
  assert.equal(KO.bytesText(5 * 1048576), "5.0 MB");
  assert.equal(KO.name("  Mein   Gebiet ", "2026-12-14T10:00:00Z"), "Mein Gebiet");
  assert.equal(KO.name("", "2026-12-14T10:00:00Z"), "Gebiet vom 14.12.");
  assert.equal(KO.name(null, "kaputt"), "Gebiet");
  assert.equal(KO.name("x".repeat(80), null).length, 40);
  const b = KO.breiteKm([8, 46, 8.1, 46.1]), h = KO.hoeheKm([8, 46, 8.1, 46.1]);
  assert.ok(Math.abs(b - 7.7) < 0.3 && Math.abs(h - 11.1) < 0.2, b + " × " + h);
});

test("Gebiete: lesen filtert Kaputtes, eintragen ersetzt gleiche id und begrenzt, verwaist löscht nur, was kein anderes Gebiet braucht", () => {
  const g1 = KO.gebietNeu({ id: "a", name: "A", bbox: [8.0, 46.7, 8.1, 46.8], stufe: "uebersicht", quellen: ["farbe"], kacheln: 10, bytes: 1000, am: "2026-12-14T10:00:00Z" });
  const g2 = KO.gebietNeu({ id: "b", name: "B", bbox: [8.05, 46.75, 8.15, 46.85], stufe: "uebersicht", quellen: ["farbe", "wander"], am: "2026-12-14T11:00:00Z" });
  assert.equal(KO.gebietOk(g1), true);
  assert.deepEqual(KO.gebieteLesen([g1, null, { id: "x" }, { ...g1, quellen: ["gibtsnicht"] }, { ...g1, bbox: [1, "a", 3, 4] }, "text", g2]).map((g) => g.id), ["a", "b"]);
  assert.deepEqual(KO.gebieteLesen("kaputt"), []);
  assert.equal(KO.gebietEintragen([g1], { ...g1, name: "neu" }).length, 1);
  assert.equal(KO.gebietEintragen([g1], g2).length, 2);
  const voll = Array.from({ length: KO.MAX_GEBIETE }, (_, i) => ({ ...g1, id: "g" + i }));
  assert.equal(KO.gebietEintragen(voll, g2), null);
  assert.deepEqual(KO.summe([{ kacheln: 3, bytes: 10 }, { kacheln: 4, bytes: 5 }]), { kacheln: 7, bytes: 15 });
  // Löschen von A: Kacheln, die B auch braucht (Überlappung, gleiche Karte), bleiben
  const urlsA = KO.gebietUrls(g1), urlsB = new Set(KO.gebietUrls(g2));
  const weg = KO.verwaist([g1, g2], "a");
  assert.ok(weg.length > 0 && weg.length < urlsA.length, "es überlappt, aber nicht ganz");
  assert.ok(weg.every((u) => !urlsB.has(u)) && weg.every((u) => urlsA.includes(u)));
  assert.equal(KO.verwaist([g1], "a").length, urlsA.length, "ohne anderes Gebiet geht alles");
  assert.deepEqual(KO.verwaist([g1, g2], "nix"), []);
  // Fortsetzen: gleiche Adressen wie beim ersten Mal
  assert.deepEqual(KO.gebietUrls(g1), KO.gebietUrls({ ...g1 }));
});

/* ---------- B: Service Worker ---------- */
const sw = R("sw.js");
const BASE = "https://beispiel.test/spuren/";
function umgebung(opt = {}) {
  const speicher = opt.speicher || new Map();
  const log = { netz: [] };
  const open = (n) => { if (!speicher.has(n)) speicher.set(n, new Map()); return speicher.get(n); };
  const key = (r) => (typeof r === "string" ? r : r.url);
  const caches = {
    has: async (n) => speicher.has(n),
    open: async (n) => { const m = open(n); return { put: async (r, resp) => { m.set(key(r), resp); }, match: async (r) => { const t = m.get(key(r)); return t ? t.clone() : undefined; }, keys: async () => [...m.keys()].map((u) => new Request(u)), delete: async (r) => m.delete(key(r)) }; },
    keys: async () => [...speicher.keys()],
    delete: async (n) => speicher.delete(n),
    match: async (r) => { for (const m of speicher.values()) { const t = m.get(key(r)); if (t) return t.clone(); } return undefined; },
  };
  const fetchMock = async (r) => { const req = typeof r === "string" ? new Request(r) : r; log.netz.push(req.url); if (opt.offline) throw new TypeError("offline"); return new Response("netz " + req.url, { status: 200 }); };
  const handler = {};
  const self = { location: new URL(BASE + "sw.js"), addEventListener: (n, f) => { handler[n] = f; }, skipWaiting: async () => {}, clients: { claim: async () => {} } };
  const ctx = vm.createContext({ self, caches, fetch: fetchMock, Request, Response, URL, Headers, Promise, setTimeout, clearTimeout, console });
  vm.runInContext(sw, ctx);
  return { speicher, log, handler, open };
}
async function abruf(u, url) {
  let antwort = null;
  const req = new Request(url, { method: "GET" });
  u.handler.fetch({ request: req, respondWith: (p) => { antwort = p; }, waitUntil: () => {} });
  return antwort ? await antwort : null;
}
const KACHEL = "https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.pixelkarte-farbe/default/current/3857/12/2134/1436.jpeg";

test("sw: eine gespeicherte Kachel kommt aus «notebook-kacheln» (auch ohne Netz), eine fehlende aus dem Netz", async () => {
  const u = umgebung();
  u.open("notebook-kacheln").set(KACHEL, new Response("gespeichert", { status: 200 }));
  const r = await abruf(u, KACHEL);
  assert.equal(await r.text(), "gespeichert");
  assert.deepEqual(u.log.netz, [], "ohne Netz-Anfrage");
  const fehlt = KACHEL.replace("/2134/", "/2135/");
  const r2 = await abruf(u, fehlt);
  assert.equal(await r2.text(), "netz " + fehlt);
  const off = umgebung({ offline: true });
  off.open("notebook-kacheln").set(KACHEL, new Response("gespeichert"));
  assert.equal(await (await abruf(off, KACHEL)).text(), "gespeichert", "offline: gespeicherte Kachel da");
  await assert.rejects(() => abruf(off, fehlt), /offline/, "offline: nicht geladene Kachel wie bisher ein Netzfehler (leere Stelle in der Karte)");
});

test("sw: ohne Kachelspeicher läuft alles wie vorher durch das Netz; andere Fremdhosts rührt der Worker nicht an", async () => {
  const u = umgebung();
  assert.equal(await (await abruf(u, KACHEL)).text(), "netz " + KACHEL);
  assert.ok(!u.speicher.has("notebook-kacheln"), "der Worker legt den Speicher nie selbst an");
  const fremd = "https://tile.opentopomap.org/5/1/1.png";
  assert.equal(await abruf(u, fremd), null, "respondWith nicht aufgerufen: der Browser holt es selbst");
  const api = "https://api3.geo.admin.ch/rest/services/api/SearchServer?searchText=x";
  assert.equal(await abruf(u, api), null);
});

test("sw: das Aktivieren einer neuen Fassung löscht alte Speicher, aber nicht «notebook-kacheln»", async () => {
  const u = umgebung({ speicher: new Map([["notebook-v1-alt-2026-01-01", new Map()], ["notebook-kacheln", new Map([[KACHEL, new Response("k")]])]]) });
  let warten = Promise.resolve();
  await u.handler.activate({ waitUntil: (p) => { warten = p; } }); await warten;
  assert.deepEqual([...u.speicher.keys()].sort(), ["notebook-kacheln", (sw.match(/const CACHE = "([^"]+)"/) || [])[1]].sort());
  assert.ok(u.speicher.get("notebook-kacheln").has(KACHEL));
});

test("sw: der Name des Kachelspeichers ist in sw.js und karte-offline.js derselbe, ohne Versionsteil", () => {
  assert.equal((sw.match(/const KACHELN = "([^"]+)"/) || [])[1], KO.CACHE);
  assert.equal((sw.match(/const KACHEL_HOST = "([^"]+)"/) || [])[1], KO.HOST);
  assert.ok(!/v\d{5}/.test(KO.CACHE));
});

/* ---------- C: Einbau ---------- */
test("Einbau: Skripte in index.html (Modul vor Oberfläche) und in SHELL, Zeile «Offline-Karte» im Reiter «Karte», Init im Ebenen-Blatt", () => {
  const index = R("index.html");
  const i1 = index.indexOf('<script src="js/karte-offline.js"></script>'), i2 = index.indexOf('<script src="js/karte-offline-ui.js"></script>');
  assert.ok(i1 > 0 && i2 > i1);
  const shell = (sw.match(/const SHELL = \[([\s\S]*?)\];/) || [, ""])[1];
  assert.ok(shell.includes('"js/karte-offline.js"') && shell.includes('"js/karte-offline-ui.js"'));
  const karte = index.slice(index.indexOf('id="lp-karte"'), index.indexOf('id="lp-spuren"'));
  assert.ok(karte.includes('id="lay-offline"') && karte.includes('id="off-body"'), "Offline-Karte liegt im Reiter «Karte»");
  assert.ok(/if \(window\.KOFFUI\) KOFFUI\.init\(\{ map: \(\) => map, base: \(\) => base, esc \}\)/.test(index));
  assert.ok(karte.indexOf('id="lay-base"') < karte.indexOf('id="lay-offline"'), "unter den Kartentypen");
});

test("Oberfläche: Zustimmung nicht nötig (nur Kachel-Adressen wie in jeder Kartenansicht), aber Grenzen, Abbrechen, Fortsetzen, zweistufiges Löschen und Gerätespeicher-Prüfung stehen im Code", () => {
  const ui = R("js/karte-offline-ui.js");
  for (const teil of ["KO.PARALLEL", 'data-off="abbruch"', 'data-off="weiter"', "Wirklich löschen?", "Wirklich alle löschen?", "QuotaExceededError", "caches.has(KO.CACHE)", "wakeLock", "navigator.storage.persist", "credentials: \"omit\"", "r.status === 404"]) assert.ok(ui.includes(teil), "fehlt: " + teil);
  assert.ok(!/fetch\(\s*["'`]https?:/.test(ui), "keine festen Fremdadressen in der Oberfläche; Adressen kommen aus KO.url");
  assert.ok(!/localStorage\.setItem\([^)]*SKEY/.test(ui), "die Liste der Gebiete gilt für Demo und echte Seite gemeinsam (der Kachelspeicher ist gemeinsam)");
  assert.ok(/KO\.KEY/.test(ui));
});

test("Quellen: die Kacheln gehören swisstopo (Freigabe der Geodaten, Quellenangabe), Auslandskarten sind ausdrücklich nicht freigegeben; Hinweis in den Quellen und Lizenzen", () => {
  const ke = R("js/karte-ebenen.js");
  assert.match(ke, /Offline/, "Quellen und Lizenzen nennen die Regel für das Vorladen");
  const kopf = R("js/karte-offline.js").slice(0, 1200);
  assert.match(kopf, /tile\.openstreetmap\.org verbietet das Vorladen/);
});

test("Version: CHANGELOG, Cache-Name, offen-Punkt und dateien.md nennen karte-offline-1.0", () => {
  const cl = R("CHANGELOG.md");
  const kopf = cl.match(/^## (V9\.99\.93) · [^\n]*karte-offline-1\.0[^\n]*/m);
  assert.ok(kopf, "CHANGELOG: V9.99.93 mit karte-offline-1.0");
  assert.match(R("sw.js"), /const CACHE = "notebook-v9\d{3,6}-/);   // V9.99.94: nicht mehr an V9.99.93 gebunden (Cache-Name prüft nur tests/test_offline_shell.cjs gegen den obersten CHANGELOG-Eintrag)
  assert.match(R("docs/offen-nach-v55.md"), /karte-offline-1\.0/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.99\.93[^\n]*karte-offline-1\.0/);
});
