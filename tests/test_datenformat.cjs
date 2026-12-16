/* V9.99.89 datenformat-2.0 – Datenformat der verschlüsselten Trainingsdaten (data.enc.json): erst komprimieren, dann verschlüsseln.
   Prüft: Werkzeuge (tools/datenformat.mjs, tools/crypt.mjs) schreiben und lesen v1 und v2; die Seite (js/datenformat.js, mit WebCrypto wie im Browser) liest beides;
   Auffüllung, Manipulation, falsches Passwort, unbekanntes Format, Browser ohne DecompressionStream (eigener Dekoder aus js/kompat.js). Alle Werte erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const ROOT = path.join(__dirname, "..");
const DF = require("../js/datenformat.js");
const ITER = 1000;                                   // nur für die Tests (Format hängt nicht von den Runden ab)

const erfunden = () => {
  const a = [];
  for (let i = 0; i < 4000; i++) a.push({ id: "a" + i, d: "2026-01-" + String(1 + (i % 28)).padStart(2, "0"), sport: ["rad", "lauf", "schwimm"][i % 3], dist: 1000 + ((i * 37) % 90000), hr: 100 + (i % 70), name: "Beispieleinheit " + (i % 50) });
  return Buffer.from(JSON.stringify({ aktivitaeten: a, config: { name: "Beispiel" } }), "utf8");
};

async function lib() { return import("../tools/datenformat.mjs"); }
const browserOeffnen = async (p, pw) => {            // wie index.html: PBKDF2 und AES-GCM mit WebCrypto, dann DATENFORMAT.lesen
  const b64d = (s) => new Uint8Array(Buffer.from(s, "base64"));
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveBits"]);
  const raw = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", salt: b64d(p.salt), iterations: p.iter, hash: "SHA-256" }, base, 256));
  const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64d(p.iv) }, key, b64d(p.ct));
  return DF.lesen(p, pt);
};

test("v2: Werkzeuge schreiben und lesen; Auffüllung ein Vielfaches von 64 KiB; viel kleiner als v1", async () => {
  const L = await lib();
  const klar = erfunden(), salt = Buffer.alloc(16, 7), key = L.ableiten("geheim", salt, ITER);
  const p1 = L.schliessen(key, salt, ITER, klar, 1), p2 = L.schliessen(key, salt, ITER, klar, 2);
  assert.equal(p1.v, 1); assert.equal(p2.v, 2);
  assert.ok(L.oeffnen(p1, key).equals(klar)); assert.ok(L.oeffnen(p2, key).equals(klar));
  const ctLen = Buffer.from(p2.ct, "base64").length - 16;
  assert.equal(ctLen % L.BLOCK, 0, "Länge des Klartexts vor der Verschlüsselung ist ein Vielfaches von 64 KiB");
  assert.ok(JSON.stringify(p2).length < JSON.stringify(p1).length / 4, "v2 höchstens ein Viertel von v1 (" + JSON.stringify(p2).length + " gegen " + JSON.stringify(p1).length + ")");
});

test("Seite: liest v1 und v2 mit WebCrypto, gleicher Inhalt", async () => {
  const L = await lib();
  const klar = erfunden(), salt = Buffer.alloc(16, 9), key = L.ableiten("passwort", salt, ITER), soll = JSON.parse(klar.toString("utf8"));
  assert.deepEqual(await browserOeffnen(L.schliessen(key, salt, ITER, klar, 1), "passwort"), soll);
  assert.deepEqual(await browserOeffnen(L.schliessen(key, salt, ITER, klar, 2), "passwort"), soll);
  const alt = JSON.parse(JSON.stringify(L.schliessen(key, salt, ITER, klar, 1))); delete alt.v;       // ganz alte Dateien ohne Format-Angabe = v1
  assert.deepEqual(await browserOeffnen(alt, "passwort"), soll);
});

test("falsches Passwort und Manipulation: Fehler, kein Teilergebnis", async () => {
  const L = await lib();
  const klar = erfunden(), salt = Buffer.alloc(16, 3), key = L.ableiten("richtig", salt, ITER), p = L.schliessen(key, salt, ITER, klar, 2);
  assert.throws(() => L.oeffnen(p, L.ableiten("falsch", salt, ITER)));
  await assert.rejects(browserOeffnen(p, "falsch"));
  const ct = Buffer.from(p.ct, "base64"); ct[100] ^= 1;
  assert.throws(() => L.oeffnen({ ...p, ct: ct.toString("base64") }, key));
  assert.throws(() => L.oeffnen({ ...p, v: 3 }, key), /unbekanntes Datenformat/);
});

test("v2: ungültige Länge und Auffüllung werden erkannt (Werkzeuge und Seite)", async () => {
  const L = await lib();
  const gz = require("node:zlib").gzipSync(Buffer.from("{}")), body = Buffer.alloc(L.BLOCK);
  body.writeUInt32BE(gz.length, 0); gz.copy(body, 4);
  assert.deepEqual(L.auspacken(body).toString(), "{}");
  const lang = Buffer.from(body); lang.writeUInt32BE(L.BLOCK, 0);
  assert.throws(() => L.auspacken(lang), /Längenangabe/);
  const dreck = Buffer.from(body); dreck[L.BLOCK - 1] = 1;
  assert.throws(() => L.auspacken(dreck), /Auffüllung/);
  await assert.rejects(DF.lesen({ v: 2 }, lang), /Längenangabe/);
});

test("Seite: Format v3 oder Browser ohne Entpacker → formatFehler (der gemerkte Schlüssel bleibt), mit KOMPAT geht es auch ohne DecompressionStream", async () => {
  const L = await lib();
  await assert.rejects(DF.lesen({ v: 3 }, new Uint8Array(8)), (e) => e.formatFehler === true && /v3/.test(e.message));
  const klar = erfunden(), body = L.einpacken(klar), soll = JSON.parse(klar.toString("utf8"));
  const gespeichert = globalThis.DecompressionStream, kompat = globalThis.KOMPAT;
  try {
    delete globalThis.KOMPAT; globalThis.DecompressionStream = undefined;
    await assert.rejects(DF.lesen({ v: 2 }, body), (e) => e.formatFehler === true && /Safari ab 16\.4/.test(e.message));
    globalThis.KOMPAT = require("../js/kompat.js");
    assert.deepEqual(await DF.lesen({ v: 2 }, body), soll);
  } finally { globalThis.DecompressionStream = gespeichert; if (kompat) globalThis.KOMPAT = kompat; else delete globalThis.KOMPAT; }
});

test("crypt.mjs: encrypt schreibt v2 (mit --v1 v1), decrypt liest beide, Salz bleibt, nichts Halbes bei falscher Eingabe", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "df-"));
  const env = { ...process.env, SPUREN_PW: "wegwerf-nur-test" };
  const run = (...a) => execFileSync("node", [path.join(ROOT, "tools/crypt.mjs"), ...a], { env, cwd: dir, encoding: "utf8" });
  fs.writeFileSync(path.join(dir, "d.json"), erfunden());
  assert.match(run("encrypt", "d.json", "d.enc.json"), /Format v2/);
  const s1 = JSON.parse(fs.readFileSync(path.join(dir, "d.enc.json"), "utf8"));
  assert.equal(s1.v, 2);
  run("decrypt", "d.enc.json", "d2.json");
  assert.ok(fs.readFileSync(path.join(dir, "d2.json")).equals(fs.readFileSync(path.join(dir, "d.json"))));
  assert.match(run("encrypt", "d.json", "d.enc.json", "--v1"), /Format v1/);
  const s2 = JSON.parse(fs.readFileSync(path.join(dir, "d.enc.json"), "utf8"));
  assert.equal(s2.v, 1); assert.equal(s2.salt, s1.salt, "Salz bleibt (gespeicherte Schlüssel im Browser bleiben gültig)");
  run("decrypt", "d.enc.json", "d3.json");
  assert.ok(fs.readFileSync(path.join(dir, "d3.json")).equals(fs.readFileSync(path.join(dir, "d.json"))));
  fs.writeFileSync(path.join(dir, "kaputt.json"), "{ nicht json");
  const vorher = fs.readFileSync(path.join(dir, "d.enc.json"), "utf8");
  assert.throws(() => run("encrypt", "kaputt.json", "d.enc.json"));
  assert.equal(fs.readFileSync(path.join(dir, "d.enc.json"), "utf8"), vorher, "bei ungültiger Eingabe bleibt die bisherige Datei unverändert");
  assert.ok(!fs.existsSync(path.join(dir, "d.enc.json.neu")));
  fs.rmSync(dir, { recursive: true, force: true });
});

test("crypt.mjs: Schlüssel-Wache – ein neues Salz, zu dem serien/ und bilder/ nicht passen, wird nicht geschrieben (schluessel-wache-1.0)", async () => {
  const S = await import("../tools/serienlib.mjs"), crypto = require("node:crypto");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "df-wache-"));
  const env = { ...process.env, SPUREN_PW: "wegwerf-nur-test" };
  const run = (...a) => execFileSync("node", [path.join(ROOT, "tools/crypt.mjs"), ...a], { env, cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  fs.writeFileSync(path.join(dir, "d.json"), erfunden());
  run("encrypt", "d.json", "data.enc.json");
  const { key } = S.datenOeffnen(path.join(dir, "data.enc.json"), "wegwerf-nur-test");
  fs.mkdirSync(path.join(dir, "serien")); fs.mkdirSync(path.join(dir, "bilder"));
  fs.writeFileSync(path.join(dir, "serien", "0123456789abcdef01234567.bin"), S.schliessen(key, Buffer.from('{"x":1}')));
  fs.writeFileSync(path.join(dir, "bilder", "abcdef0123456789abcdef01.bin"), S.schliessen(key, Buffer.from("bild")));
  run("encrypt", "d.json", "data.enc.json");                                   // gleiches Salz: passt, geht durch
  const vorher = fs.readFileSync(path.join(dir, "data.enc.json"), "utf8");
  fs.rmSync(path.join(dir, "data.enc.json"));                                  // Zieldatei fehlt → neues Salz → Reihen und Fotos wären unlesbar
  assert.throws(() => run("encrypt", "d.json", "data.enc.json"), (e) => /Der Schlüssel passt nicht/.test(String(e.stderr)));
  assert.ok(!fs.existsSync(path.join(dir, "data.enc.json")), "es wird nichts geschrieben");
  assert.match(run("encrypt", "d.json", "data.enc.json", "--ohne-pruefung"), /verschlüsselt/);   // bewusster Wechsel
  assert.notEqual(fs.readFileSync(path.join(dir, "data.enc.json"), "utf8"), vorher);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("serienlib.datenOeffnen und archiv.einrichten lesen v1 und v2", async () => {
  const L = await lib(), S = await import("../tools/serienlib.mjs");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "df-")), salt = Buffer.alloc(16, 5), key = L.ableiten("pw-test", salt, ITER);
  for (const f of [1, 2]) {
    const pfad = path.join(dir, "e" + f + ".json");
    fs.writeFileSync(pfad, JSON.stringify(L.schliessen(key, salt, ITER, erfunden(), f)));
    const r = S.datenOeffnen(pfad, "pw-test");
    assert.equal(r.D.config.name, "Beispiel"); assert.ok(r.key.equals(key));
    assert.throws(() => S.datenOeffnen(pfad, "falsch"));
  }
  fs.rmSync(dir, { recursive: true, force: true });
});

test("index.html und sw.js: Seite lädt js/datenformat.js vor dem Startskript, Service Worker kennt die Datei, Format-Fehler löschen den Schlüssel nicht", () => {
  const index = fs.readFileSync(path.join(ROOT, "index.html"), "utf8"), sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  const a = index.indexOf('<script src="js/datenformat.js"></script>'), b = index.indexOf("const open = async (raw)");
  assert.ok(a > 0 && b > a, "Skript steht vor dem Startskript");
  assert.ok(index.indexOf('<script src="js/kompat.js"></script>') < a, "kompat.js (eigener gzip-Dekoder) steht davor");
  assert.match(index, /window\.DATENFORMAT\.lesen\(payload, pt\)/);
  assert.match(index, /if \(e && e\.formatFehler\) \{ formatMeldung\(e\); return; \}/);
  assert.ok(sw.includes('"js/datenformat.js"'));
});
