// Abnahmetests V9.66.0 (Silas am 6.12.2026: «Ladezeit weiter senken»): start-schneller-2.0 – schnellere Base64-Decodierung der 5 MB Daten,
// Service Worker schreibt nur noch, was neu ist, und antwortet bei Netzstau aus dem Speicher; korrigiertes Messwerkzeug (start-messen-2.0).
// Alle Daten der Prüfungen sind erfunden. Aufruf: node --test tests/test_v9660.cjs
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

/* ---------- 1. Base64-Decodierung ---------- */
function b64dAus(quelltext) {
  const m = quelltext.match(/const b64d = \(s\) => \{[^\n]*\};/);
  assert.ok(m, "b64d-Zeile gefunden");
  return vm.runInNewContext(`${m[0]}; b64d`, { atob, Uint8Array });
}
test("b64d in index.html und js/v5-ui.js: Schleife statt Uint8Array.from, gleiches Ergebnis wie Buffer, auch bei Auffüllzeichen", () => {
  for (const f of ["index.html", "js/v5-ui.js"]) {
    const q = R(f);
    assert.doesNotMatch(q, /const b64d = \(s\) => Uint8Array\.from/, f);
    const b64d = b64dAus(q);
    for (const n of [0, 1, 2, 3, 4, 5, 16, 255, 1000, 4097]) {
      const u = Uint8Array.from({ length: n }, (_, i) => (i * 37 + 11) & 255);
      const s = Buffer.from(u).toString("base64");
      const r = b64d(s);
      assert.ok(r instanceof Uint8Array, `${f} ${n}: Uint8Array`);
      assert.equal(Buffer.compare(Buffer.from(r), Buffer.from(u)), 0, `${f}: ${n} Bytes`);
    }
  }
});
test("b64d: 4 MB in deutlich weniger als einer Sekunde (die alte Fassung brauchte ein Mehrfaches)", () => {
  const b64d = b64dAus(R("index.html"));
  const u = new Uint8Array(4 * 1024 * 1024); for (let i = 0; i < u.length; i++) u[i] = (i * 31 + 7) & 255;
  const s = Buffer.from(u).toString("base64");
  const t0 = process.hrtime.bigint(); const r = b64d(s); const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  assert.equal(r.length, u.length);
  assert.ok(ms < 250, `4 MB in ${ms.toFixed(0)} ms`);
});

/* ---------- 2. Service Worker, simuliert ---------- */
// Der Service Worker läuft in einer eigenen Umgebung mit Attrappen für Speicher (caches), Netz (fetch) und Ereignisse. NETZ_MS wird für den Test auf 40 ms gesetzt.
function sw(opts) {
  const src = R("sw.js").replace("const NETZ_MS = 4000;", "const NETZ_MS = 40;");
  assert.match(src, /const NETZ_MS = 40;/);
  const handler = {}, speicher = new Map(), puts = [], neu = { n: 0 };
  const sk = (r) => { const u = new URL(typeof r === "string" ? r : r.url, "https://beispiel.test/app/"); return u.origin + u.pathname; };
  const cacheObj = {
    match: async (r) => speicher.get(sk(r)) ? speicher.get(sk(r)).clone() : undefined,
    put: async (r, resp) => { const t = await resp.text(); puts.push(sk(r)); speicher.set(sk(r), new Response(t, { headers: resp.headers })); },
    keys: async () => [], add: async () => null,
  };
  const ctx = {
    URL, Request, Response, Promise, setTimeout, clearTimeout, console,
    self: { addEventListener: (n, f) => { handler[n] = f; }, location: new URL("https://beispiel.test/app/"), skipWaiting: () => null, clients: { claim: async () => null } },
    caches: { open: async () => cacheObj, match: async (r, o) => (speicher.get(sk(r)) ? speicher.get(sk(r)).clone() : undefined), keys: async () => [], delete: async () => true },
    fetch: (req) => { neu.n++; return opts.netz(req); },
  };
  vm.runInNewContext(src, ctx);
  const anfrage = async (url, o) => {
    const req = new Request(url, o && o.mode ? { } : {});
    if (o && o.mode) Object.defineProperty(req, "mode", { value: o.mode });
    let antwort = null, warten = null;
    const e = { request: req, respondWith: (p) => { antwort = Promise.resolve(p); }, waitUntil: (p) => { warten = Promise.resolve(p); } };
    handler.fetch(e);
    return { antwort, warten, gestartet: () => antwort !== null };
  };
  return { anfrage, speicher, puts, neu, handler, setze: (url, body, kopf) => speicher.set(sk(url), new Response(body, { headers: kopf || {} })) };
}
const U = "https://beispiel.test/app/data.enc.json";

test("Service Worker: ruft das Netz zuerst; unverändert (gleicher ETag) wird NICHT erneut in den Speicher geschrieben", async () => {
  const s = sw({ netz: async () => new Response("DATEN", { headers: { etag: '"a1"' } }) });
  s.setze(U, "DATEN", { etag: '"a1"' });
  const a = await s.anfrage(U);
  const r = await a.antwort; assert.equal(await r.text(), "DATEN");
  await a.warten;
  assert.deepEqual(s.puts, [], "keine Schreibvorgänge bei gleichem ETag");
});
test("Service Worker: geänderter ETag oder neuer Eintrag wird geschrieben", async () => {
  const s = sw({ netz: async () => new Response("NEU", { headers: { etag: '"b2"' } }) });
  s.setze(U, "ALT", { etag: '"a1"' });
  const a = await s.anfrage(U); assert.equal(await (await a.antwort).text(), "NEU"); await a.warten;
  assert.equal(s.puts.length, 1);
  assert.equal(await s.speicher.get("https://beispiel.test/app/data.enc.json").text(), "NEU");
  const s2 = sw({ netz: async () => new Response("X", { headers: { "last-modified": "Sun, 06 Dec 2026 09:00:00 GMT" } }) });
  const b = await s2.anfrage("https://beispiel.test/app/index.html"); await b.antwort; await b.warten;
  assert.equal(s2.puts.length, 1, "noch nicht im Speicher: schreiben");
  const s3 = sw({ netz: async () => new Response("X", { headers: { "last-modified": "Sun, 06 Dec 2026 09:00:00 GMT" } }) });
  s3.setze("https://beispiel.test/app/index.html", "X", { "last-modified": "Sun, 06 Dec 2026 09:00:00 GMT" });
  const c = await s3.anfrage("https://beispiel.test/app/index.html"); await c.antwort; await c.warten;
  assert.equal(s3.puts.length, 0, "gleiches Last-Modified: nicht schreiben");
});
test("Service Worker: ohne ETag und ohne Last-Modified wird sicherheitshalber geschrieben", async () => {
  const s = sw({ netz: async () => new Response("Z") });
  s.setze(U, "Z");
  const a = await s.anfrage(U); await a.antwort; await a.warten;
  assert.equal(s.puts.length, 1);
});
test("Service Worker: antwortet das Netz nicht innerhalb von NETZ_MS, kommt die gespeicherte Kopie; die Anfrage läuft weiter und füllt den Speicher", async () => {
  let freigeben;
  const s = sw({ netz: () => new Promise((ok) => { freigeben = () => ok(new Response("FRISCH", { headers: { etag: '"n"' } })); }) });
  s.setze(U, "GESTERN", { etag: '"alt"' });
  const a = await s.anfrage(U);
  const r = await a.antwort;
  assert.equal(await r.text(), "GESTERN", "Kopie nach dem Zeitlimit");
  assert.deepEqual(s.puts, [], "noch nichts geschrieben");
  freigeben(); await a.warten;
  assert.equal(s.puts.length, 1, "später kommt die frische Datei in den Speicher");
  assert.equal(await s.speicher.get("https://beispiel.test/app/data.enc.json").text(), "FRISCH");
});
test("Service Worker: ohne gespeicherte Kopie wird auf das Netz gewartet, auch über das Zeitlimit hinaus", async () => {
  let freigeben;
  const s = sw({ netz: () => new Promise((ok) => { freigeben = () => ok(new Response("SPAET")); }) });
  const a = await s.anfrage("https://beispiel.test/app/js/route.js");
  let fertig = false; a.antwort.then(() => { fertig = true; });
  await new Promise((ok) => setTimeout(ok, 120));
  assert.equal(fertig, false, "keine Kopie da: weiter warten");
  freigeben();
  assert.equal(await (await a.antwort).text(), "SPAET");
});
test("Service Worker: bei Netzfehler Kopie aus dem Speicher; Seitenaufruf ohne Kopie fällt auf index.html zurück; sonst Fehlerantwort", async () => {
  const s = sw({ netz: async () => { throw new TypeError("offline"); } });
  s.setze(U, "KOPIE");
  const a = await s.anfrage(U); assert.equal(await (await a.antwort).text(), "KOPIE");
  s.setze("https://beispiel.test/app/index.html", "STARTSEITE");
  const n = await s.anfrage("https://beispiel.test/app/unbekannt", { mode: "navigate" });
  assert.equal(await (await n.antwort).text(), "STARTSEITE");
  const f = await s.anfrage("https://beispiel.test/app/js/fehlt.js");
  assert.equal((await f.antwort).type, "error");
});
test("Service Worker: fasst nur GET derselben Herkunft (und die erlaubten Kartenbibliotheken) an", async () => {
  const s = sw({ netz: async () => new Response("X") });
  const post = new Request("https://beispiel.test/app/x", { method: "POST", body: "a" });
  let beruehrt = false; s.handler.fetch({ request: post, respondWith: () => { beruehrt = true; }, waitUntil: () => null });
  assert.equal(beruehrt, false);
  const fremd = await s.anfrage("https://fremd.example/x.js");
  assert.equal(fremd.gestartet(), false, "fremde Herkunft bleibt unberührt");
  const cdn = await s.anfrage("https://cdnjs.cloudflare.com/ajax/libs/maplibre-gl/4.7.1/maplibre-gl.js");
  assert.equal(cdn.gestartet(), true);
  await cdn.antwort;
});
test("Service Worker: neuer Cache-Name für V9.66.0, Zeitlimit 4 s, Schreiben nur bei Änderung", () => {
  const q = R("sw.js");
  assert.match(q, /const CACHE = "notebook-v9(?:6(?:60-start-schneller|70-lange-strecken|80-teilen-netz|90-lauftest-wende)|700-werte-im-graf|710-nachher-in-aktivitaet|720-abstecher-weg|730-testumfeld|740-plan-layout|750-anpassung-leise|760-wiedereinstieg|770-coach-auto|780-wetter-plan|790-zeitformat-enduco|800-roboter|810-woche-start|820-quellen-schrift|830-bib-flaeche|850-einheit-roboter|860-plan-einheit|880-heute-schalter|883-brouter-bremse|884-bremse-watchdog|890-plan-anpassung|891-saison-danach|892-skitour-anschluss|900-trainingslager|901-profilbild|902-rennen|903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-2026-12-(?:0[6789]|1[01234])"/);
  assert.match(q, /const NETZ_MS = 4000;/);
  assert.match(q, /gleichWie\(vorhanden, cp\)/);
  assert.match(q, /e\.waitUntil\(holen\.then\(\(\) => schreiben\)/);
  assert.match(q, /js\/paesse\.js/, "das Gerüst bleibt vollständig");
});

/* ---------- 3. Messwerkzeug ---------- */
test("Messwerkzeug start-messen-2.0: Fremddienste über den Namensauflöser gesperrt (kein page.route), Serverzählung, erster und zweiter Start", () => {
  const q = R("tools/messen_start.py");
  assert.match(q, /start-messen-2\.0/);
  assert.match(q, /--host-resolver-rules=MAP \* ~NOTFOUND, EXCLUDE 127\.0\.0\.1/);
  assert.doesNotMatch(q, /^\s*seite\.route\(/m, "page.route würde den Zwischenspeicher des Browsers abschalten");
  assert.match(q, /Serverzählung/);
  assert.match(q, /window\.SPUREN_DATEN/);
  assert.match(q, /SPUREN_PW/);
  assert.match(q, /PW = os\.environ\.get\("SPUREN_PW", ""\)/, "das Passwort kommt nur aus der Umgebungsvariable");
  assert.doesNotMatch(q, /SPUREN_PW\s*=\s*["'][^"']+["']/, "kein Passwort in der Datei");
});

/* ---------- 4. Seite ---------- */
test("Seite: Datenabruf weiter im Kopf mit no-cache; Skript- und Dateiliste unverändert vollständig", () => {
  const h = R("index.html");
  assert.match(h, /window\.SPUREN_FRUEH = fetch\("data\.enc\.json", \{ cache: "no-cache" \}\)/);
  assert.match(h, /<script src="js\/paesse\.js"><\/script>/);
  assert.match(R("demo.html"), /const b64d = \(s\) => \{ const bin = atob\(s\)/, "Demo trägt die gleiche Decodierung");
});

/* ---------- 5. Dokumentation ---------- */
test("Dokumentation: CHANGELOG, offene Punkte, Dateien, Karte und Routen, Prüfliste, Berichtigung der V9.65.0-Messwerte", () => {
  const c = R("CHANGELOG.md");
  assert.match(c, /## V9\.66\.0 · 06\.12\.2026/);
  assert.match(c, /Berichtigung zu V9\.65\.0/);
  assert.doesNotMatch(c, /zweiter Start Seite geladen nach rund 0,6 s und `data\.enc\.json` 0 kB übertragen/, "die fehlerhafte Messaussage ist ersetzt");
  assert.match(R("docs/offen-nach-v55.md"), /\*\*V9\.66\.0/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.66\.0/);
  assert.match(R("docs/anleitung/karte-routen.md"), /V9\.66\.0/);
  assert.match(R("CLAUDE.md"), /tests\/test_v9660\.cjs/);
});
