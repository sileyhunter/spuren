// Abnahmetests V9.99.101 für die monatliche Sicherung (tools/sicherung.mjs, sicherung-1.0) – nur erfundene Inhalte und ein Test-Passwort.
//   node --test tests/test_sicherung.cjs
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");

const ROOT = path.dirname(__dirname);
const PW = "test-passwort-nur-fuer-tests";
const neu = () => fs.mkdtempSync(path.join(os.tmpdir(), "sicherung-test-"));
const git = (repo, ...a) => execFileSync("git", ["-C", repo, "-c", "user.name=Test", "-c", "user.email=test@example.invalid", ...a], { encoding: "utf8" }).trim();

function datenEnc(p, pw) {                      // wie tools/crypt.mjs encrypt (Format v1), mit erfundenem Inhalt
  const salt = crypto.randomBytes(16), iter = 1000, key = crypto.pbkdf2Sync(pw, salt, iter, 32, "sha256"), iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([c.update(Buffer.from(JSON.stringify({ beispiel: true }))), c.final(), c.getAuthTag()]);
  fs.writeFileSync(p, JSON.stringify({ v: 1, salt: salt.toString("base64"), iter, iv: iv.toString("base64"), ct: ct.toString("base64") }));
}
/** Erfundenes Repository mit den Pflichtdateien und genug Füll-Dateien; optional ohne eine Datei oder mit einer Klartext-Datei. */
function repoBauen(opt) {
  opt = opt || {};
  const d = neu(), repo = path.join(d, "repo"); fs.mkdirSync(repo);
  git(repo, "init", "-q", "-b", "main");
  for (const f of ["CLAUDE.md", "index.html", "sw.js", "css/v6.css", "js/kompat.js", "tools/crypt.mjs"]) {
    if (f === opt.ohne) continue;
    fs.mkdirSync(path.dirname(path.join(repo, f)), { recursive: true }); fs.writeFileSync(path.join(repo, f), `// erfunden ${f}\n`);
  }
  if (opt.ohne !== "data.enc.json") datenEnc(path.join(repo, "data.enc.json"), opt.pw || PW);
  fs.mkdirSync(path.join(repo, "serien"));
  for (let i = 0; i < 120; i++) fs.writeFileSync(path.join(repo, "serien", `s${i}.bin`), crypto.randomBytes(64));
  if (opt.klartext) fs.writeFileSync(path.join(repo, "data.json"), "{}");
  fs.writeFileSync(path.join(repo, ".gitignore"), "work/\n");
  fs.mkdirSync(path.join(repo, "work")); fs.writeFileSync(path.join(repo, "work", "data.json"), '{"geheim":"nie in die Sicherung"}');
  git(repo, "add", "-A"); git(repo, "commit", "-q", "-m", "Stand");   // work/ steht in .gitignore und kommt nie in den Stand
  return { d, repo };
}
async function archivBauen(d, pw) {
  const A = await import(path.join(ROOT, "tools", "archiv.mjs"));
  const ar = path.join(d, "archiv"); fs.mkdirSync(ar);
  const enc = path.join(d, "enc.json"); datenEnc(enc, pw || PW);
  A.einrichten(ar, pw || PW, enc);
  return ar;
}

test("Sicherung: Stand ablegen, gleicher Stand nur einmal, prüfen: Dateien da, data.enc.json mit dem Passwort lesbar, kein work/ und kein Klartext", async () => {
  const S = await import(path.join(ROOT, "tools", "sicherung.mjs"));
  const { d, repo } = repoBauen(), ar = await archivBauen(d);
  const r = S.sicherungAblegen(repo, ar, PW, "2026-12");
  assert.equal(r.neu, true); assert.equal(r.name, "spuren-sicherung-2026-12.tar.gz"); assert.ok(r.dateien > 100);
  const r2 = S.sicherungAblegen(repo, ar, PW, "2026-12");
  assert.equal(r2.neu, false, "gleicher Stand wird nicht zweimal abgelegt"); assert.equal(r2.id, r.id);
  const F = S.sicherungPruefen(ar, PW);
  assert.ok(!Array.isArray(F), "Prüfung bestanden: " + JSON.stringify(F));
  assert.equal(F.name, "spuren-sicherung-2026-12.tar.gz"); assert.ok(F.dateien > 100);
  const A = await import(path.join(ROOT, "tools", "archiv.mjs"));
  const key = A.schluessel(ar, PW), e = A.indexLesen(ar, key).dateien[0];
  assert.equal(e.art, "anderes"); assert.match(e.notiz, /^Stand [0-9a-f]{12}, \d+ Dateien$/);
  const roh = Buffer.concat(fs.readdirSync(path.join(ar, "daten")).map((n) => fs.readFileSync(path.join(ar, "daten", n))));
  assert.ok(!roh.includes(Buffer.from("nie in die Sicherung")) && !roh.includes(Buffer.from("erfunden index.html")), "im Archiv liegt nichts im Klartext");
  const tmp = neu(), tgz = path.join(tmp, "s.tar.gz"); fs.writeFileSync(tgz, A.holen(ar, key, e.id).buf);
  const namen = execFileSync("tar", ["-tzf", tgz], { encoding: "utf8" }).split("\n");
  assert.ok(!namen.some((n) => n.startsWith("work/") || n === ".git" || n.startsWith(".git/")), "weder work/ noch .git in der Sicherung");
  assert.ok(namen.includes("data.enc.json") && namen.includes("CLAUDE.md"));
});

test("Sicherung: neuer Stand im selben Monat ergibt einen zweiten Eintrag, geprüft wird der neueste", async () => {
  const S = await import(path.join(ROOT, "tools", "sicherung.mjs"));
  const { d, repo } = repoBauen(), ar = await archivBauen(d);
  const a = S.sicherungAblegen(repo, ar, PW, "2026-12");
  fs.writeFileSync(path.join(repo, "CLAUDE.md"), "// geändert\n"); git(repo, "commit", "-q", "-am", "zweiter Stand");
  const b = S.sicherungAblegen(repo, ar, PW, "2026-12");
  assert.equal(b.neu, true); assert.notEqual(b.id, a.id); assert.notEqual(b.commit, a.commit);
  const F = S.sicherungPruefen(ar, PW);
  assert.equal(F.notiz.split(",")[0], `Stand ${b.commit}`, "die Prüfung nimmt die neueste Sicherung");
});

test("Sicherung: falsches Passwort, falscher Monat, fehlende Pflichtdatei, versionierte Klartext-Datei, kein eingerichtetes Archiv", async () => {
  const S = await import(path.join(ROOT, "tools", "sicherung.mjs"));
  const { d, repo } = repoBauen(), ar = await archivBauen(d);
  assert.throws(() => S.sicherungAblegen(repo, ar, "falsch", "2026-12"), /./, "falsches Passwort: nichts abgelegt");
  assert.throws(() => S.sicherungAblegen(repo, ar, PW, "2026-13"), /JJJJ-MM/);
  assert.throws(() => S.sicherungAblegen(repo, ar, PW, "dezember"), /JJJJ-MM/);
  assert.throws(() => S.sicherungAblegen(repo, path.join(d, "gibt-es-nicht"), PW, "2026-12"), /Archiv/);
  const o = repoBauen({ ohne: "sw.js" }), ao = await archivBauen(o.d);
  assert.throws(() => S.sicherungAblegen(o.repo, ao, PW, "2026-12"), /Pflichtdatei fehlt.*sw\.js/);
  const k = repoBauen({ klartext: true }), ak = await archivBauen(k.d);
  assert.throws(() => S.sicherungAblegen(k.repo, ak, PW, "2026-12"), /Klartext/);
  const F = S.sicherungPruefen(ar, PW);
  assert.deepEqual(F, ["keine Sicherung im Archiv"], "nichts abgelegt, also nichts zu prüfen");
  assert.ok(S.sicherungPruefen(ar, "falsch")[0].includes("nicht lesbar"));
});

test("Sicherung: Prüfung schlägt an, wenn die Daten in der Sicherung zu einem anderen Passwort gehören", async () => {
  const S = await import(path.join(ROOT, "tools", "sicherung.mjs"));
  const { d, repo } = repoBauen({ pw: "ein-ganz-anderes-passwort" }), ar = await archivBauen(d);
  S.sicherungAblegen(repo, ar, PW, "2026-12");
  const F = S.sicherungPruefen(ar, PW);
  assert.ok(Array.isArray(F) && F.some((f) => /data\.enc\.json in der Sicherung nicht lesbar/.test(f)), JSON.stringify(F));
});

test("Befehlszeile: Passwort nur aus der Umgebung, letzte Zeile «SICHERUNG: bestanden», kein Passwort in der Ausgabe", async () => {
  const { d, repo } = repoBauen(), ar = await archivBauen(d);
  const lauf = (...a) => execFileSync("node", [path.join(ROOT, "tools", "sicherung.mjs"), ...a], { encoding: "utf8", env: { ...process.env, SPUREN_PW: PW } });
  const o1 = lauf("ablegen", repo, ar, "--monat", "2026-12");
  assert.match(o1, /^abgelegt: spuren-sicherung-2026-12\.tar\.gz /);
  assert.match(lauf("ablegen", repo, ar, "--monat", "2026-12"), /^schon abgelegt/);
  const o2 = lauf("pruefen", ar);
  assert.ok(o2.trim().endsWith("SICHERUNG: bestanden"), o2);
  assert.ok(!o1.includes(PW) && !o2.includes(PW));
  assert.throws(() => execFileSync("node", [path.join(ROOT, "tools", "sicherung.mjs"), "pruefen", ar], { encoding: "utf8", stdio: "pipe", env: { ...process.env, SPUREN_PW: "" } }), /./, "ohne Passwort kein Lauf");
});

test("Kein Geheimnis im Werkzeug und in der Anleitung; das Archiv-Werkzeug bleibt unverändert benutzbar", () => {
  const q = fs.readFileSync(path.join(ROOT, "tools", "sicherung.mjs"), "utf8");
  assert.ok(!/process\.env\.SPUREN_PW\s*=|writeFileSync\([^)]*pw/.test(q), "das Passwort wird nie geschrieben");
  assert.ok(/process\.env\.SPUREN_PW/.test(q) && !/process\.argv[^;]*pw/.test(q));
  const doc = fs.readFileSync(path.join(ROOT, "docs", "anleitung", "datensicherung.md"), "utf8");
  assert.match(doc, /sicherung\.mjs ablegen/); assert.match(doc, /SICHERUNG: bestanden/); assert.match(doc, /git clone --mirror/);
});
