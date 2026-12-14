// V9.99.78 sicherheit-1.0 – Sicherheit, Datenschutz und Datensicherung: feste Prüfungen mit erfundenen Werten (nie echte Daten, nie das echte Passwort).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const cp = require("node:child_process");
const webcrypto = require("node:crypto").webcrypto;
const LW = require("./leck_woerter.cjs");

const ROOT = path.join(__dirname, "..");
const R = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const JS = fs.readdirSync(path.join(ROOT, "js")).filter((f) => f.endsWith(".js")).map((f) => "js/" + f);
const QUELLEN = ["index.html", "sw.js"].concat(JS);
const ohneKommentare = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");

test("Leck-Prüfer: Selbsttest an erfundenen Beispielen und Lauf ohne Passwort über alle Dateien", () => {
  const a = cp.spawnSync("python3", ["-I", "tools/leck_pruefen.py", "--selbsttest"], { cwd: ROOT, encoding: "utf8" });
  assert.equal(a.status, 0, a.stdout + a.stderr);
  assert.match(a.stdout, /SELBSTTEST: bestanden/);
  const b = cp.spawnSync("python3", ["-I", "tools/leck_pruefen.py", "--ohne-daten"], { cwd: ROOT, encoding: "utf8" });
  assert.equal(b.status, 0, b.stdout.slice(0, 600));
  assert.match(b.stdout, /LECK-PRÜFUNG OHNE DATEN: bestanden/);
});

test("Leck-Prüfer: Wörter aus der Sitzung und Passwortteile werden gefunden, ohne den Wert auszugeben", () => {
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "leck-"));
  const env = Object.assign({}, process.env, { SPUREN_LECK_WOERTER: "Mustermann,Beispielgasse", SPUREN_PW: "Zq9x-Prüfwert-1234" });
  const py = `
import sys, importlib.util
spec = importlib.util.spec_from_file_location("lp", ${JSON.stringify(path.join(ROOT, "tools/leck_pruefen.py"))}); lp = importlib.util.module_from_spec(spec); spec.loader.exec_module(lp)
w, t = lp._woerter_aus_umgebung(), lp._pw_teile()
f = lp.muster_pruefen("x.txt", "Herr Mustermann in der Beispielgasse 5; Zq9x steht hier", w, t)
print(sorted({a for _, _, a in f}))
print("Mustermann" in str(f) or "Zq9x" in str(f))
`;
  const r = cp.spawnSync("python3", ["-I", "-c", py], { cwd: dir, env, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Teil des Seitenpassworts/);
  assert.match(r.stdout, /Wort aus der Liste verbotener Wörter/);
  assert.match(r.stdout, /False\s*$/, "der Fund nennt nur Datei, Zeile und Art, nie den Wert");
});

test("Kein Name im Code: Wörter der Sitzung (falls gesetzt) kommen in keiner Seiten- oder Werkzeugdatei vor", () => {
  const m = LW.muster();
  for (const f of QUELLEN.concat(["tools/leck_pruefen.py", "tools/make_demo.py", "CLAUDE.md", "docs/anleitung/datensicherung.md"])) {
    if (fs.existsSync(path.join(ROOT, f))) assert.ok(!m.test(R(f)), f);
  }
});

test("Seite: kein eval, document.write, postMessage, javascript:-Adresse oder srcdoc; new Function nur im Featuretest", () => {
  for (const f of QUELLEN) {
    const s = ohneKommentare(R(f));
    assert.ok(!/\beval\s*\(/.test(s), f + ": eval");
    assert.ok(!/document\.write(ln)?\s*\(/.test(s), f + ": document.write");
    // Ausnahme (V9.99.89, start-speicher-1.0): Nachrichten des eigenen Service Workers (navigator.serviceWorker, nur derselbe Ursprung); window-Nachrichten bleiben verboten
    // sw.js darf seinen eigenen Fenstern etwas melden (clients → postMessage); eine eingehende «message»-Behandlung bleibt auch dort verboten
    const ohneSW = (f === "sw.js" ? s.replace(/\bc\.postMessage\(m\)/g, "") : s).replace(/navigator\.serviceWorker\.addEventListener\(\s*["']message["']/g, "");
    assert.ok(!/\bpostMessage\s*\(/.test(ohneSW) && !/addEventListener\(\s*["']message["']/.test(ohneSW), f + ": postMessage");
    assert.ok(!/javascript:/i.test(s), f + ": javascript:");
    assert.ok(!/\bsrcdoc\b/.test(s), f + ": srcdoc");
    if (f !== "js/kompat.js") assert.ok(!/new\s+Function\s*\(/.test(s), f + ": new Function");
  }
});

test("Seite: jeder Link mit target=_blank und jedes window.open hat noopener", () => {
  for (const f of QUELLEN) {
    const s = R(f);
    for (const m of s.matchAll(/target=\\?["']_blank\\?["']/g)) assert.ok(/noopener/.test(s.slice(m.index - 80, m.index + 160)), `${f}: target=_blank ohne noopener bei ${m.index}`);
    for (const m of s.matchAll(/window\.open\s*\(/g)) assert.ok(/noopener/.test(s.slice(m.index, m.index + 200)), `${f}: window.open ohne noopener bei ${m.index}`);
  }
});

test("Seite: alle Varianten von esc() ersetzen & < > \" (Attribute stehen in doppelten Anführungszeichen)", () => {
  let n = 0;
  for (const f of QUELLEN) {
    for (const m of R(f).matchAll(/const esc = \(s\) => String\([^\n]*\.replace\([^\n]*\n?/g)) {
      n++;
      for (const e of ["&amp;", "&lt;", "&gt;", "&quot;"]) assert.ok(m[0].includes(e), `${f}: esc ohne ${e}`);
    }
  }
  assert.ok(n >= 15, "esc-Definitionen gefunden: " + n);
});

test("Seite: die zwei Stellen aus dem Befund (Laktat-Erklärzeile, Rennverlauf) setzen Datentexte nur maskiert ein", () => {
  const v5 = R("js/v5-ui.js");
  const i = v5.indexOf('$("lz-note").innerHTML');
  assert.ok(i > 0);
  const zeile = v5.slice(i, i + 1400);
  assert.match(zeile, /esc\(protName\(/);
  assert.match(zeile, /esc\(dch\(ref\.datum\)\)/);
  assert.equal((zeile.match(/esc\(mName\(/g) || []).length, 2, "beide Methodenlisten maskiert");
  assert.ok(!/\$\{prots\.map\(protName\)/.test(zeile) && !/methoden\.map\(mName\)/.test(zeile));
  const rv = R("js/rennen-verlauf.js");
  assert.match(rv, /text-anchor="end">\$\{esc\(r\.name\)\}<\/text>/);
  assert.ok(!/\$\{r\.name\}<\/text>/.test(rv));
});

test("Seite: der Adress-Hash wählt nur bekannte Tabs (kein ungeprüfter Wert im DOM)", () => {
  const s = R("index.html");
  assert.match(s, /TAB_NAMES/);
  assert.ok(/location\.hash[^\n]*TAB_NAMES|TAB_NAMES[^\n]*location\.hash|hash[^\n]{0,120}TAB_NAMES/.test(s) || /TAB_NAMES\.includes\(/.test(s));
});

test("Fremddienste: nur bekannte Hosts im Code; ein neuer Host muss in docs/anleitung/datensicherung.md (Tabelle Fremddienste) und im Befund eingetragen werden", () => {
  const bekannt = new Set(["cdnjs.cloudflare.com", "fonts.googleapis.com", "fonts.gstatic.com", "brouter.de", "api3.geo.admin.ch", "wmts.geo.admin.ch", "map.geo.admin.ch", "www.swisstopo.admin.ch", "api.open-meteo.com",
    "intervals.icu", "api.github.com", "opentopomap.org", "a.tile.opentopomap.org", "b.tile.opentopomap.org", "c.tile.opentopomap.org", "waymarkedtrails.org", "tile.waymarkedtrails.org", "geoservices.ign.fr", "data.geopf.fr",
    "basemap.at", "mapsneu.wien.gv.at", "api.mapy.com", "mapy.com", "developer.mapy.com", "api.mapy.cz", "api.thunderforest.com", "www.thunderforest.com", "s3.amazonaws.com", "registry.opendata.aws",
    "wms.geo.gr.ch", "wfs.geo.gr.ch", "map.geo.gr.ch", "www.openstreetmap.org", "www.slf.ch", "www.tcs.ch", "www.mobilesport.ch", "doi.org", "www.garmin.com", "www8.garmin.com", "www.topografix.com", "nominatim.openstreetmap.org", "operations.osmfoundation.org",
    "a.tile-cyclosm.openstreetmap.fr", "b.tile-cyclosm.openstreetmap.fr", "c.tile-cyclosm.openstreetmap.fr", "www.cyclosm.org", "basemap.nationalmap.gov", "www.usgs.gov", "cyberjapandata.gsi.go.jp", "maps.gsi.go.jp"]);
  const fund = new Set();
  for (const f of QUELLEN) for (const m of R(f).matchAll(/https?:\/\/([a-z0-9.-]+\.[a-z]{2,})/gi)) if (!bekannt.has(m[1].toLowerCase())) fund.add(f + " → " + m[1]);
  assert.deepEqual([...fund], [], "neuer Host im Code");
  const doc = R("docs/anleitung/datensicherung.md");
  for (const h of ["brouter.de", "api3.geo.admin.ch", "wmts.geo.admin.ch", "api.open-meteo.com", "intervals.icu", "api.github.com", "fonts.googleapis.com", "cdnjs.cloudflare.com"]) assert.ok(doc.includes(h), "Tabelle: " + h);
});

test("Service Worker: nur GET, nur eigene Dateien, bekannte Bibliotheken und Schriften; nie Klartextdaten", () => {
  const s = R("sw.js");
  assert.match(s, /req\.method !== "GET"\) return/);
  assert.ok(!/data\.json/.test(s) && !/localStorage/.test(s) && !/api\.github\.com|brouter\.de|open-meteo\.com|intervals\.icu|api3\.geo\.admin/.test(s));
  assert.match(s, /\/data\\\.enc\\\.json\$/);
  assert.match(s, /const CDN = \["https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/maplibre-gl\/4\.7\.1\/", "https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/Chart\.js\/4\.4\.1\/"\]/);
});

test("Gerät: «Merken» legt nur den abgeleiteten Schlüssel ab, nie das Passwort; bei beschädigter Datei bleibt der Schlüssel", () => {
  const s = R("index.html");
  assert.match(s, /localStorage\.setItem\("sf\.key", b64e\(raw\)\)/);
  assert.ok(!/localStorage\.setItem\([^)]*pw\b/.test(s) && !/sessionStorage\.setItem\([^)]*pw\b/.test(s));
  assert.match(s, /if \(!dateiKaputt\(\)\) \{ try \{ localStorage\.removeItem\("sf\.key"\)/);
});

test("Datei prüfen: beschädigte data.enc.json wird an der Form erkannt, eine unsinnige Rundenzahl blockiert nichts", () => {
  const m = R("index.html").match(/const dateiKaputt = \(\) => ([\s\S]*?);\n  const derive/);
  assert.ok(m, "dateiKaputt gefunden");
  const kaputt = (payload) => new Function("payload", "return (" + m[1] + ");")(payload);
  const gut = { v: 1, salt: "AAAAAAAAAAAAAAAAAAAAAA==", iter: 250000, iv: "AAAAAAAAAAAAAAAA", ct: "A".repeat(80) };
  assert.equal(kaputt(gut), false);
  assert.equal(kaputt(null), true);
  assert.equal(kaputt(Object.assign({}, gut, { ct: "A".repeat(10) })), true, "zu kurz");
  assert.equal(kaputt(Object.assign({}, gut, { ct: 5 })), true);
  assert.equal(kaputt(Object.assign({}, gut, { iter: 4e9 })), true, "riesige Rundenzahl");
  assert.equal(kaputt(Object.assign({}, gut, { iter: 12 })), true, "winzige Rundenzahl");
  assert.equal(kaputt(Object.assign({}, gut, { iter: "250000" })), true);
  assert.equal(kaputt(Object.assign({}, gut, { salt: undefined })), true);
  assert.equal(kaputt(Object.assign({}, gut, { iter: 600000 })), false, "höhere Rundenzahl bleibt erlaubt (spätere Umstellung)");
  assert.match(R("index.html"), /Die Datendatei \(data\.enc\.json\) ist beschädigt oder unvollständig/);
});

test("Verschlüsselung: crypt.mjs ↔ Browser-Ablauf (WebCrypto) kompatibel; IV je Verschlüsselung neu, Salz bleibt, 250 000 Runden", async () => {
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "crypt-"));
  const ein = path.join(dir, "d.json"), aus = path.join(dir, "d.enc.json");
  const daten = { activities: [{ id: "erfunden-1", name: "Testlauf" }], note: "TESTWERT-ERFUNDEN" };
  fs.writeFileSync(ein, JSON.stringify(daten));
  const env = Object.assign({}, process.env, { SPUREN_PW: "Erfundenes-Testpasswort-0815" });
  // V9.99.89 (datenformat-2.0): Standard ist Format v2 (gzip, dann verschlüsselt); «--v1» schreibt das alte Format. Dieser Test prüft den alten Browser-Ablauf mit v1,
  // das v2-Format prüfen tests/test_datenformat.cjs und der Block am Ende dieses Tests.
  const enc = (...mehr) => { const r = cp.spawnSync("node", ["tools/crypt.mjs", "encrypt", ein, aus, ...mehr], { cwd: ROOT, env, encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); return JSON.parse(fs.readFileSync(aus, "utf8")); };
  const a = enc("--v1"), b = enc("--v1");
  assert.equal(a.v, 1); assert.equal(a.iter, 250000);
  assert.equal(Buffer.from(a.salt, "base64").length, 16); assert.equal(Buffer.from(a.iv, "base64").length, 12);
  assert.equal(a.salt, b.salt, "Salz bleibt (gemerkte Schlüssel bleiben gültig)");
  assert.notEqual(a.iv, b.iv, "IV je Verschlüsselung neu");
  assert.ok(!fs.readFileSync(aus, "utf8").includes("TESTWERT-ERFUNDEN"));
  // Entschlüsseln genau wie index.html (derive + open)
  const b64d = (s) => Uint8Array.from(Buffer.from(s, "base64"));
  const basis = await webcrypto.subtle.importKey("raw", new TextEncoder().encode("Erfundenes-Testpasswort-0815"), "PBKDF2", false, ["deriveBits"]);
  const raw = new Uint8Array(await webcrypto.subtle.deriveBits({ name: "PBKDF2", salt: b64d(b.salt), iterations: b.iter, hash: "SHA-256" }, basis, 256));
  const key = await webcrypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
  const pt = await webcrypto.subtle.decrypt({ name: "AES-GCM", iv: b64d(b.iv) }, key, b64d(b.ct));
  assert.deepEqual(JSON.parse(new TextDecoder().decode(pt)), daten);
  // falsches Passwort und verändertes Byte scheitern
  const falsch = new Uint8Array(await webcrypto.subtle.deriveBits({ name: "PBKDF2", salt: b64d(b.salt), iterations: b.iter, hash: "SHA-256" }, await webcrypto.subtle.importKey("raw", new TextEncoder().encode("anders"), "PBKDF2", false, ["deriveBits"]), 256));
  await assert.rejects(webcrypto.subtle.decrypt({ name: "AES-GCM", iv: b64d(b.iv) }, await webcrypto.subtle.importKey("raw", falsch, "AES-GCM", false, ["decrypt"]), b64d(b.ct)));
  const ct = b64d(b.ct); ct[3] ^= 1;
  await assert.rejects(webcrypto.subtle.decrypt({ name: "AES-GCM", iv: b64d(b.iv) }, key, ct));
  // Format v2 (Standard): gleiches Salz, gleicher Schlüssel; Inhalt gleich, Klartext nicht in der Datei, Seite liest es mit js/datenformat.js
  const c = enc();
  assert.equal(c.v, 2); assert.equal(c.salt, b.salt, "Salz bleibt auch beim Wechsel auf v2"); assert.equal(c.iter, 250000);
  assert.ok(!fs.readFileSync(aus, "utf8").includes("TESTWERT-ERFUNDEN"));
  const pt2 = new Uint8Array(await webcrypto.subtle.decrypt({ name: "AES-GCM", iv: b64d(c.iv) }, key, b64d(c.ct)));
  const DF = require(path.join(ROOT, "js/datenformat.js"));
  assert.deepEqual(JSON.parse(JSON.stringify(await DF.lesen(c, pt2))), daten);
});

test("Eingaben-Export: Hinweis auf Inhalt und Verschlüsselung steht in der Leiste; Format und Passwortbindung unverändert", () => {
  const s = R("js/v5-ui.js");
  assert.match(s, /Die Datei enthält nur diese Eingaben, mit dem Seitenpasswort verschlüsselt \(keine Trainingsdaten\)/);
  assert.match(s, /format: "spuren-eingaben-1"/);
  assert.match(s, /verschluesselt: await this\.vault\.seal\(this\.data\)/);
  assert.match(s, /if \(j\.format !== "spuren-eingaben-1"\) throw/);
});

test("Anleitung «Datensicherung und Wiederherstellung»: vorhanden, kurz, mit den Kernschritten; in CLAUDE.md verlinkt; ohne echte Werte", () => {
  const d = R("docs/anleitung/datensicherung.md");
  assert.ok(d.length > 1500 && d.length < 14000, "Länge " + d.length);
  for (const k of ["Passwort", "data.enc.json", "Sicherung laden", "Exportieren", "spuren-archiv", "Wiederherstellung", "Fremddienste", "Garmin"]) assert.ok(d.includes(k), k);
  assert.match(R("CLAUDE.md"), /datensicherung\.md/);
  assert.ok(!/ghp_|github_pat_/.test(d));
});

test("Durchklick-Skript vorhanden und mit erfundenem Testpasswort (nicht dem echten)", () => {
  const s = R("tools/durchklick_sicherheit.py");
  assert.match(s, /PW = "Pruefung-Nur-Erfunden-2026"/);
  assert.match(s, /--ohne-xss/);
  assert.ok(!/SPUREN_PW\s*=\s*os\.environ/.test(s));
});

test("Doku nennt sicherheit-1.0 (der Cache-Name wird in tests/test_offline_shell.cjs geprüft)", () => {
  assert.match(R("CHANGELOG.md"), /## V9\.99\.\d+ .*sicherheit-1\.0/);
  assert.match(R("docs/offen-nach-v55.md"), /\*\*V9\.99\.\d+ Sicherheit und Datensicherung, iPhone-Prüfung \(sicherheit-1\.0\)/);
  assert.match(R("docs/anleitung/dateien.md"), /\*\*V9\.99\.\d+ \(Sicherheit, Datenschutz und Datensicherung; sicherheit-1\.0\)/);
  assert.match(R("CLAUDE.md"), /test_sicherheit\.cjs/);
});
