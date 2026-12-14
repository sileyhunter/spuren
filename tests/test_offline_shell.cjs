/* technik-1.0 (V9.99.56) – Offline-Speicher: Dateiliste und Update-Pfad des Service Workers (sw.js).
   Teil A (statisch): jede lokale Datei, die index.html und das CSS laden, steht in SHELL; jede SHELL-Datei gibt es; Cache-Name und CHANGELOG passen zusammen.
   Teil B (Simulation in Node, ohne Browser): Install alles oder nichts, wahlweise Dateien, Aktivieren (alte Speicher weg, Daten und Reihen übernommen),
   Abruf offline und bei langsamem Netz. Alle Werte sind erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ROOT = path.join(__dirname, "..");
const R = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const sw = R("sw.js");
const index = R("index.html");
const shell = [...((sw.match(/const SHELL = \[([\s\S]*?)\];/) || [, ""])[1]).matchAll(/"([^"]+)"/g)].map((m) => m[1]);
const wahlweise = [...((sw.match(/const WAHLWEISE = \[([\s\S]*?)\];/) || [, ""])[1]).matchAll(/"([^"]+)"/g)].map((m) => m[1]);
const lokal = (u) => !/^(https?:)?\/\//.test(u) && !/^(data|mailto|blob|#)/.test(u);
const ohneSuche = (u) => u.replace(/[?#].*$/, "");

/* ---------- Teil A: statisch ---------- */
const skripte = [...index.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]);
const links = [...index.matchAll(/<link\b[^>]*>/g)].map((m) => m[0]).filter((t) => /rel="(stylesheet|manifest|icon|apple-touch-icon|shortcut icon)"/.test(t)).map((t) => (t.match(/href="([^"]+)"/) || [, ""])[1]).filter(Boolean);
const bilder = [...index.matchAll(/<img\b[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]);
const cssDateien = ["css/v6.css"];
const cssUrls = [];
for (const f of cssDateien) for (const m of R(f).matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) cssUrls.push(path.posix.join(path.posix.dirname(f), m[1]));
const inlineStil = ((index.match(/<style>([\s\S]*?)<\/style>/g) || []).join("\n"));
for (const m of inlineStil.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) cssUrls.push(m[1]);
const manifestIcons = [];
try { for (const i of JSON.parse(R("manifest.webmanifest")).icons || []) manifestIcons.push(i.src.replace(/^\.\//, "")); } catch (e) { /* kein Manifest lesbar: der Test unten meldet es */ }

test("sw.js: Cache-Name hat das Format notebook-vNNNNN-name-JJJJ-MM-TT und gehört zur obersten Version im CHANGELOG", () => {
  const name = (sw.match(/const CACHE = "([^"]+)"/) || [])[1];
  assert.match(name, /^notebook-v\d{5,6}-[a-z0-9-]+-\d{4}-\d{2}-\d{2}$/);
  const top = (R("CHANGELOG.md").match(/^## (V[\d.]+)/m) || [])[1];
  assert.ok(top, "oberste Version im CHANGELOG");
  assert.equal(name.split("-")[1], "v" + top.slice(1).replace(/\./g, ""), "Cache-Name und CHANGELOG nennen dieselbe Version (sonst bleibt ein alter Speicher stehen oder ein Update unbemerkt)");
});

test("SHELL: keine doppelten Einträge, jede Datei gibt es, WAHLWEISE ist eine Teilmenge (data.enc.json zusätzlich erlaubt)", () => {
  assert.ok(shell.length > 100);
  assert.equal(new Set(shell).size, shell.length, "doppelte Einträge: " + shell.filter((x, i) => shell.indexOf(x) !== i));
  for (const u of shell) { if (u === "./") continue; assert.ok(fs.existsSync(path.join(ROOT, u)), "SHELL nennt eine Datei, die es nicht gibt: " + u); }
  for (const u of wahlweise) assert.ok(shell.includes(u) || u === "data.enc.json", "WAHLWEISE nicht in SHELL: " + u);
});

test("SHELL: jedes lokale Skript, Stylesheet, Manifest, Symbol, Bild und jede CSS-url aus index.html und css/v6.css steht darin", () => {
  const nötig = new Set();
  for (const u of [...skripte, ...links, ...bilder, ...cssUrls, ...manifestIcons]) if (lokal(u)) nötig.add(ohneSuche(u).replace(/^\.\//, ""));
  assert.ok(nötig.size > 100, "zu wenige Verweise gefunden: " + nötig.size);
  const fehlt = [...nötig].filter((u) => u && !shell.includes(u));
  assert.deepEqual(fehlt, [], "fehlt in SHELL (offline wäre die Seite danach kaputt): " + fehlt.join(", "));
});

test("SHELL: die js-Dateien in SHELL sind genau die, die index.html lädt (keine vergessenen, keine übrig gebliebenen)", () => {
  const ausIndex = skripte.filter(lokal).map(ohneSuche).filter((u) => u.startsWith("js/")).sort();
  const ausShell = shell.filter((u) => u.startsWith("js/")).sort();
  assert.deepEqual(ausShell.filter((u) => !ausIndex.includes(u)), [], "in SHELL, aber nicht in index.html");
  assert.deepEqual(ausIndex.filter((u) => !ausShell.includes(u)), [], "in index.html, aber nicht in SHELL");
  assert.equal(new Set(ausIndex).size, ausIndex.length, "ein Skript doppelt eingebunden");
  const imVerzeichnis = fs.readdirSync(path.join(ROOT, "js")).filter((f) => f.endsWith(".js")).map((f) => "js/" + f).sort();
  assert.deepEqual(imVerzeichnis.filter((u) => !ausIndex.includes(u)), [], "js-Datei, die niemand lädt");
});

test("SHELL: fremde Skripte und Stylesheets in index.html laufen über die Fremdquellen, die sw.js kennt", () => {
  const fremd = [...skripte, ...links].filter((u) => /^https?:\/\//.test(u));
  assert.ok(fremd.length >= 2);
  const cdn = [...((sw.match(/const CDN = \[([\s\S]*?)\];/) || [, ""])[1]).matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  for (const u of fremd) {
    const host = new URL(u).host;
    assert.ok(cdn.some((p) => u.startsWith(p)) || host === "fonts.googleapis.com" || host === "fonts.gstatic.com", "sw.js kennt diese Quelle nicht: " + u);
  }
});

/* ---------- Teil B: Simulation ---------- */
const BASE = "https://beispiel.test/spuren/";
const URLS = shell.map((u) => (u === "./" ? BASE : BASE + u));

function umgebung(opt = {}) {
  const speicher = opt.speicher || new Map();                    // Name → Map(url → Response)
  const log = { angefragt: [], skipWaiting: 0, claim: 0 };
  const Req = class extends Request { constructor(u, o) { super(typeof u === "string" ? new URL(u, BASE).href : u, o); } };
  const schluessel = (r, o) => { let u = typeof r === "string" ? new URL(r, BASE).href : r.url; if (o && o.ignoreSearch) u = u.replace(/\?.*$/, ""); return u; };
  const offen = (name) => {
    if (!speicher.has(name)) speicher.set(name, new Map());
    const m = speicher.get(name);
    return {
      async put(r, resp) { m.set(schluessel(r).replace(/\?.*$/, ""), resp); },
      async match(r, o) { const t = m.get(schluessel(r, { ignoreSearch: true })); return t ? t.clone() : undefined; },
      async keys() { return [...m.keys()].map((u) => new Req(u)); },
      async add(r) { const resp = await fetchMock(r); if (!resp.ok) throw new TypeError("Anfrage fehlgeschlagen: " + resp.status); m.set(schluessel(r).replace(/\?.*$/, ""), resp); },
    };
  };
  const fetchMock = async (r) => {
    const req = typeof r === "string" ? new Req(r) : r;
    log.angefragt.push({ url: req.url, cache: req.cache });
    if (opt.verzoegerung) await new Promise((ok) => setTimeout(ok, opt.verzoegerung));
    if (opt.offline) throw new TypeError("offline");
    const p = new URL(req.url).pathname.replace(/^\/spuren\//, "");
    if ((opt.fehlt || []).includes(p)) return new Response("nicht gefunden", { status: 404 });
    return new Response("inhalt " + p + (opt.version || ""), { status: 200, headers: { etag: '"' + (opt.version || "v1") + '"' } });
  };
  const handler = {};
  const self = {
    location: new URL(BASE + "sw.js"),
    addEventListener: (n, f) => { handler[n] = f; },
    skipWaiting: async () => { log.skipWaiting++; },
    clients: { claim: async () => { log.claim++; } },
  };
  const caches = {
    open: async (n) => offen(n),
    keys: async () => [...speicher.keys()],
    delete: async (n) => speicher.delete(n),
    match: async (r, o) => { for (const m of speicher.values()) { const t = m.get(schluessel(r, { ignoreSearch: true })); if (t) return t.clone(); } return undefined; },
  };
  const ctx = vm.createContext({ self, caches, fetch: fetchMock, Request: Req, Response, URL, Headers, Promise, setTimeout: (f, ms) => setTimeout(f, ms >= 4000 ? 40 : ms), clearTimeout, console });
  vm.runInContext(sw, ctx);
  const ereignis = async (name, extra = {}) => { let warten = Promise.resolve(); await handler[name]({ waitUntil: (p) => { warten = p; }, ...extra }); await warten; };
  return { speicher, log, handler, ereignis, CACHE: (sw.match(/const CACHE = "([^"]+)"/) || [])[1] };
}

test("Install: Grundbestand und Daten werden geladen, mit «no-cache», danach skipWaiting", async () => {
  const u = umgebung();
  await u.ereignis("install");
  const c = u.speicher.get(u.CACHE);
  for (const url of URLS) assert.ok(c.has(url), "nicht im Speicher: " + url);
  assert.ok(c.has(BASE + "data.enc.json"));
  assert.equal(u.log.skipWaiting, 1);
  assert.ok(u.log.angefragt.length >= shell.length);
  assert.ok(u.log.angefragt.every((a) => a.cache === "no-cache"), "alle Anfragen beim Install müssen am HTTP-Speicher vorbei prüfen");
});

test("Install: fehlt eine Datei des Grundbestands, schlägt die Installation fehl (kein Halb-Speicher wird aktiv)", async () => {
  for (const fehlt of ["js/v5-ui.js", "css/v6.css", "index.html", "manifest.webmanifest"]) {
    const u = umgebung({ fehlt: [fehlt] });
    await assert.rejects(() => u.ereignis("install"), /fehlgeschlagen/, fehlt);
    assert.equal(u.log.skipWaiting, 0, "ohne vollständigen Grundbestand darf die neue Fassung nicht aktiv werden: " + fehlt);
  }
});

test("Install: fehlen nur wahlweise Dateien (Demo, Demo-Manifest, BRouter-Profil, Daten), gelingt sie trotzdem", async () => {
  assert.deepEqual([...wahlweise].sort(), ["brouter/rennrad-asphalt.brf", "data.enc.json", "demo.html", "manifest-demo.webmanifest"]);
  const u = umgebung({ fehlt: wahlweise });
  await u.ereignis("install");
  assert.equal(u.log.skipWaiting, 1);
  const c = u.speicher.get(u.CACHE);
  assert.ok(c.has(BASE + "index.html"));
  for (const w of wahlweise) assert.ok(!c.has(BASE + w), "wahlweise Datei wurde trotz 404 gespeichert: " + w);
});

test("Install: ohne Netz schlägt die Installation fehl; die alte Fassung bleibt unberührt", async () => {
  const alt = new Map([["notebook-v1-alt-2026-01-01", new Map([[BASE + "index.html", new Response("alt")]])]]);
  const u = umgebung({ speicher: alt, offline: true });
  await assert.rejects(() => u.ereignis("install"));
  assert.ok(u.speicher.has("notebook-v1-alt-2026-01-01"), "alter Speicher darf beim Fehlschlag nicht gelöscht werden");
  assert.equal(u.log.skipWaiting, 0);
});

test("Aktivieren: alte Speicher werden gelöscht, Daten, Sekundenreihen und Bilder übernommen, neue Daten nicht überschrieben", async () => {
  const hex = "0123456789abcdef01234567";
  const alt = new Map([
    ["notebook-v1-alt-2026-01-01", new Map([
      [BASE + "data.enc.json", new Response("alte daten")],
      [BASE + "serien/" + hex + ".bin", new Response("reihe")],
      [BASE + "bilder/" + hex + ".bin", new Response("bild")],
      [BASE + "index.html", new Response("alte seite")],
      ["https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js", new Response("chart")],
    ])],
  ]);
  const u = umgebung({ speicher: alt, fehlt: ["data.enc.json"] });
  await u.ereignis("install");
  await u.ereignis("activate");
  assert.deepEqual([...u.speicher.keys()], [u.CACHE], "nur der neue Speicher bleibt");
  const c = u.speicher.get(u.CACHE);
  assert.equal(await c.get(BASE + "data.enc.json").clone().text(), "alte daten", "Daten aus dem alten Speicher, wenn die neuen nicht ladbar waren");
  assert.ok(c.has(BASE + "serien/" + hex + ".bin") && c.has(BASE + "bilder/" + hex + ".bin"));
  assert.notEqual(await c.get(BASE + "index.html").clone().text(), "alte seite", "die Seite selbst wird nicht aus dem alten Speicher übernommen");
  assert.ok(c.has("https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js"), "Fremdquellen (feste Versionen) werden übernommen, sonst fehlen Karte und Diagramme nach einem Update ohne Netz");
  assert.equal(u.log.claim, 1);

  const u2 = umgebung({ speicher: new Map([["notebook-v1-alt-2026-01-01", new Map([[BASE + "data.enc.json", new Response("alte daten")]])]]) });
  await u2.ereignis("install");
  await u2.ereignis("activate");
  assert.match(await u2.speicher.get(u2.CACHE).get(BASE + "data.enc.json").clone().text(), /^inhalt data\.enc\.json/, "frisch geladene Daten gewinnen gegen die alten");
});

async function abruf(u, url, extra = {}) {
  let antwort = null, warten = Promise.resolve();
  const req = new Request(url, { method: "GET" });
  Object.defineProperty(req, "mode", { value: extra.mode || "same-origin" });
  u.handler.fetch({ request: req, respondWith: (p) => { antwort = p; }, waitUntil: (p) => { warten = p; } });
  const r = antwort ? await antwort : null;
  await warten;
  return r;
}

test("Abruf: mit Netz kommt die Datei des Servers und der Speicher wird nur bei geänderter Fassung beschrieben; offline kommt die gespeicherte", async () => {
  const u = umgebung();
  await u.ereignis("install");
  const c = u.speicher.get(u.CACHE);
  const vorher = c.get(BASE + "js/v5-ui.js");
  u.log.angefragt.length = 0;
  const r = await abruf(u, BASE + "js/v5-ui.js");
  assert.match(await r.text(), /^inhalt js\/v5-ui\.js/);
  assert.equal(u.log.angefragt.at(-1).cache, "default", "beim Abruf bleibt es bei der Betriebsart der Seite: ein erzwungenes «no-cache» kostete im Messaufbau (4G) 0,2 bis 0,5 s je Start (das Auffrischen macht der Install)");
  assert.strictEqual(c.get(BASE + "js/v5-ui.js"), vorher, "gleiche Fassung (gleicher ETag): nicht neu schreiben");

  const neu = umgebung({ speicher: u.speicher, version: "-neu" });
  const r2 = await abruf(neu, BASE + "js/v5-ui.js");
  assert.match(await r2.text(), /-neu$/);
  assert.match(await c.get(BASE + "js/v5-ui.js").clone().text(), /-neu$/, "geänderte Fassung (anderer ETag) wird gespeichert");

  const aus = umgebung({ speicher: u.speicher, offline: true });
  const r3 = await abruf(aus, BASE + "js/v5-ui.js");
  assert.match(await r3.text(), /^inhalt js\/v5-ui\.js/, "offline: aus dem Speicher");
  const nav = await abruf(aus, BASE + "?von=startbild", { mode: "navigate" });
  assert.match(await nav.text(), /^inhalt (index\.html|)$/, "offline, Seitenaufruf mit Suchteil: die gespeicherte Startseite");
});

test("Abruf: langsames Netz (Antwort später als NETZ_MS) – die gespeicherte Datei antwortet, der Speicher füllt sich im Hintergrund", async () => {
  const u = umgebung();
  await u.ereignis("install");
  const lahm = umgebung({ speicher: u.speicher, verzoegerung: 400, version: "-spaet" });
  const t0 = Date.now();
  let antwort = null;
  const req = new Request(BASE + "js/v5-ui.js");
  lahm.handler.fetch({ request: req, respondWith: (p) => { antwort = p; }, waitUntil: () => {} });
  const r = await antwort;
  assert.ok(Date.now() - t0 < 300, "die gespeicherte Datei muss vor der späten Netzantwort kommen");
  assert.doesNotMatch(await r.text(), /-spaet$/);
});

test("Abruf: Fremdquellen ausser CDN und Schriften und Nicht-GET-Anfragen laufen am Service Worker vorbei", async () => {
  const u = umgebung();
  const frage = (url, method = "GET") => { let beantwortet = false; u.handler.fetch({ request: Object.assign(new Request(url, { method, ...(method === "POST" ? { body: "x" } : {}) })), respondWith: () => { beantwortet = true; }, waitUntil: () => {} }); return beantwortet; };
  assert.equal(frage("https://api3.geo.admin.ch/rest/services/x"), false);
  assert.equal(frage(BASE + "js/v5-ui.js", "POST"), false);
  assert.equal(frage("https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js"), true);
  assert.equal(frage("https://fonts.googleapis.com/css2?family=Inter"), true);
});
