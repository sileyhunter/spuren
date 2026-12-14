/* V9.99.89 start-speicher-1.0 – Start mit den gespeicherten Daten (sw.js, index.html, js/formkurve.js).
   Simulation des Service Workers in Node (wie tests/test_offline_shell.cjs, ohne Browser): data.enc.json kommt sofort aus dem Speicher, im Hintergrund wird beim Server nachgefragt;
   neuere Daten werden gespeichert und gemeldet («daten-neu», erst nach dem Speichern), sonst «daten-gleich»; ohne Kopie, bei alter Kopie und mit Suchteil (?frisch=…) bleibt es beim Netz.
   Alle Werte erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ROOT = path.join(__dirname, "..");
const R = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const sw = R("sw.js");
const BASE = "https://beispiel.test/spuren/";
const DATEN = BASE + "data.enc.json";

function umgebung({ netz, verzoegerung = 0, vorhanden } = {}) {
  const speicher = new Map([["notebook-test", new Map()]]);
  const log = { angefragt: [], nachrichten: [], beiNachricht: [] };
  const antwort = (e) => new Response("daten " + e.version, { status: 200, headers: { etag: '"' + e.version + '"', date: new Date(e.alter == null ? Date.now() : Date.now() - e.alter).toUTCString() } });
  if (vorhanden) speicher.get("notebook-test").set(DATEN, antwort(vorhanden));
  const Req = class extends Request { constructor(u, o) { super(typeof u === "string" ? new URL(u, BASE).href : u, o); } };
  const schluessel = (r, o) => { let u = typeof r === "string" ? new URL(r, BASE).href : r.url; if (o && o.ignoreSearch) u = u.replace(/\?.*$/, ""); return u; };
  const fetchMock = async (r) => {
    const req = typeof r === "string" ? new Req(r) : r;
    log.angefragt.push(req.url);
    if (verzoegerung) await new Promise((ok) => setTimeout(ok, verzoegerung));
    if (!netz) throw new TypeError("offline");
    return antwort(netz);
  };
  const handler = {};
  const self = {
    location: new URL(BASE + "sw.js"),
    addEventListener: (n, f) => { handler[n] = f; },
    clients: { claim: async () => {}, matchAll: async () => [{ postMessage: (m) => { log.nachrichten.push(m); log.beiNachricht.push(speicher.get("notebook-test").get(DATEN) ? speicher.get("notebook-test").get(DATEN).headers.get("etag") : null); } }] },
  };
  const offen = () => {
    const m = speicher.get("notebook-test");
    return {
      async put(r, resp) { m.set(schluessel(r).replace(/\?.*$/, ""), resp); },
      async match(r) { const t = m.get(schluessel(r, { ignoreSearch: true })); return t ? t.clone() : undefined; },
    };
  };
  const caches = {
    open: async () => offen(),
    match: async (r) => { for (const m of speicher.values()) { const t = m.get(schluessel(r, { ignoreSearch: true })); if (t) return t.clone(); } return undefined; },
  };
  const ctx = vm.createContext({ self, caches, fetch: fetchMock, Request: Req, Response, URL, Headers, Promise, Date, isFinite, setTimeout: (f, ms) => setTimeout(f, ms >= 4000 ? 60 : ms), clearTimeout, console });
  vm.runInContext(sw, ctx);
  return { speicher, log, handler, gespeichert: () => speicher.get("notebook-test").get(DATEN) };
}

async function abruf(u, url) {
  let antwort = null, warten = Promise.resolve();
  const req = new Request(url, { method: "GET", cache: "no-cache" });
  Object.defineProperty(req, "mode", { value: "same-origin" });
  u.handler.fetch({ request: req, respondWith: (p) => { antwort = p; }, waitUntil: (p) => { warten = Promise.all([warten, p]); } });
  const r = await antwort;
  return { r, fertig: () => warten };
}
const text = (r) => r.clone().text();

test("Kopie da, Server unverändert: sofort die Kopie (mit Kennzeichen), «daten-gleich», nichts neu geschrieben", async () => {
  const u = umgebung({ vorhanden: { version: "v1" }, netz: { version: "v1" } });
  const vorher = u.gespeichert();
  const { r, fertig } = await abruf(u, DATEN);
  assert.equal(await text(r), "daten v1");
  assert.equal(r.headers.get("x-spuren-speicher"), "1", "die Seite erfährt, dass es gespeicherte Daten sind");
  assert.equal(r.headers.get("etag"), '"v1"', "ETag der Kopie bleibt erhalten (Vergleichsmarke der Seite)");
  await fertig();
  assert.equal(JSON.stringify(u.log.nachrichten), JSON.stringify([{ typ: "daten-gleich" }]));
  assert.equal(u.gespeichert(), vorher, "unveränderte Daten werden nicht neu in den Speicher geschrieben");
});

test("Kopie da, Server hat neuere: die Seite bekommt zuerst die Kopie; danach gespeichert und erst dann «daten-neu» mit der neuen Marke", async () => {
  const u = umgebung({ vorhanden: { version: "v1" }, netz: { version: "v2" }, verzoegerung: 30 });
  const { r, fertig } = await abruf(u, DATEN);
  assert.equal(await text(r), "daten v1", "Start mit den gespeicherten Daten, ohne auf das Netz zu warten");
  assert.equal(u.log.nachrichten.length, 0, "beim Antworten ist noch nichts gemeldet");
  await fertig();
  assert.equal(JSON.stringify(u.log.nachrichten), JSON.stringify([{ typ: "daten-neu", marke: '"v2"' }]));
  assert.equal(u.log.beiNachricht[0], '"v2"', "beim Melden liegen die neuen Daten schon im Speicher (Knopf «Neue Daten» findet sie sofort)");
  assert.equal(await text(u.gespeichert()), "daten v2");
});

test("Der Start wartet nicht auf ein langsames Netz", async () => {
  const u = umgebung({ vorhanden: { version: "v1" }, netz: { version: "v2" }, verzoegerung: 400 });
  const t0 = Date.now();
  const { r, fertig } = await abruf(u, DATEN);
  assert.ok(Date.now() - t0 < 200, "Antwort aus dem Speicher in " + (Date.now() - t0) + " ms, das Netz braucht 400");
  assert.equal(await text(r), "daten v1");
  await fertig();
});

test("Kopie da, kein Netz: die Kopie, keine Meldung, kein Fehler", async () => {
  const u = umgebung({ vorhanden: { version: "v1" }, netz: null });
  const { r, fertig } = await abruf(u, DATEN);
  assert.equal(await text(r), "daten v1");
  await fertig();
  assert.equal(u.log.nachrichten.length, 0);
});

test("Keine Kopie: wie bisher Netz zuerst; die Antwort wird gespeichert", async () => {
  const u = umgebung({ netz: { version: "v3" } });
  const { r, fertig } = await abruf(u, DATEN);
  assert.equal(await text(r), "daten v3");
  assert.equal(r.headers.get("x-spuren-speicher"), null);
  await fertig();
  assert.equal(await text(u.gespeichert()), "daten v3");
  assert.equal(u.log.nachrichten.length, 0);
});

test("Kopie älter als 48 Stunden: Netz zuerst (nach langer Pause nicht tagealte Zahlen als Erstes)", async () => {
  const u = umgebung({ vorhanden: { version: "v1", alter: 50 * 3600 * 1000 }, netz: { version: "v2" } });
  const { r, fertig } = await abruf(u, DATEN);
  assert.equal(await text(r), "daten v2");
  await fertig();
  assert.equal(u.log.nachrichten.length, 0);
  const u2 = umgebung({ vorhanden: { version: "v1", alter: 47 * 3600 * 1000 }, netz: { version: "v1" } });
  assert.equal(await text((await abruf(u2, DATEN)).r), "daten v1");
});

test("Knopf «Neue Daten»: der Abruf mit Suchteil holt beim Server und schreibt in den Speicher, bevor die Antwort bei der Seite ist; offline kommt die Kopie", async () => {
  const u = umgebung({ vorhanden: { version: "v1" }, netz: { version: "v2" } });
  const { r } = await abruf(u, DATEN + "?frisch=123");
  assert.equal(await text(r), "daten v2");
  assert.equal(await text(u.gespeichert()), "daten v2", "schon gespeichert, wenn die Seite die Antwort hat");
  const u2 = umgebung({ vorhanden: { version: "v1" }, netz: null });
  assert.equal(await text((await abruf(u2, DATEN + "?frisch=1")).r), "daten v1");
});

test("Andere Dateien bleiben bei Netz zuerst (index.html, Skripte)", async () => {
  const u = umgebung({ vorhanden: { version: "v1" }, netz: { version: "v9" } });
  const { r, fertig } = await abruf(u, BASE + "js/v6.js");
  assert.equal(await text(r), "daten v9", "die Antwort des Servers, nicht eine Kopie");
  await fertig();
  assert.equal(u.log.nachrichten.length, 0);
});

test("Seite: Meldungen des Service Workers, Knopf «Neue Daten» und Kennzeichen «aus dem Speicher» sind eingebaut", () => {
  const index = R("index.html");
  assert.match(index, /navigator\.serviceWorker\.addEventListener\("message"/);
  assert.match(index, /d\.typ === "daten-gleich"/);
  assert.match(index, /d\.typ === "daten-neu" && \(!d\.marke \|\| d\.marke !== geladeneMarke\)/);
  assert.match(index, /window\.SPUREN_AUS_SPEICHER = r\.headers\.get\("x-spuren-speicher"\) === "1" && !window\.SPUREN_BESTAETIGT/);
  assert.match(index, /window\.SPUREN_BESTAETIGT = true;/, "«daten-gleich» vor dem Laden der Daten wird nicht überschrieben");
  assert.match(index, /<button type="button" onclick="SPUREN_NEULADEN\(\)">Neue Daten vom Update – antippen zum Aktualisieren<\/button>/);
  assert.match(index, /fetch\("data\.enc\.json\?frisch=" \+ Date\.now\(\), \{ cache: "no-cache" \}\)/);
  assert.ok(!/neu-daten[^\n]*onclick="location\.reload\(\)"/.test(index), "der Knopf lädt nicht mehr blind neu");
});

test("«Update ausgefallen» steht nie, solange die Daten aus dem Speicher stammen und noch nicht bestätigt sind", () => {
  const FK = require("../js/formkurve.js");
  const D = { updated: "14.12.2026 07:04", updated_lauf: "Morgen-Update" };
  const jetzt = new Date(2026, 11, 14, 12, 30);
  assert.equal(FK.standAlter(D, jetzt).alt, true, "ohne Speicher-Kennzeichen wie bisher");
  global.window = { SPUREN_AUS_SPEICHER: true };
  try {
    assert.equal(FK.standAlter(D, jetzt).alt, false);
    global.window.SPUREN_AUS_SPEICHER = false;                                  // «daten-gleich»: der Server hat bestätigt
    assert.equal(FK.standAlter(D, jetzt).alt, true);
  } finally { delete global.window; }
});
