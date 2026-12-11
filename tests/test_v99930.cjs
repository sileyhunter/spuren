// Abnahmetests V9.99.30 (anpassung-bild-1.0, garmin-sofort-1.0): Silas 11.12.2026: «das so einrichten, dass es direkt an Garmin geht und nicht erst in einer Stunde» und
// «mit weniger Text und grafisch lösen, wie bei enduco, wenn ein Training vertauscht oder geändert wird». Alle Werte erfunden. Aufruf: node --test tests/test_v99930.cjs
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const V64 = require("../js/v64.js");
const V66 = require("../js/v66.js");
const V83 = require("../js/v83.js");
const EG = require("../js/eingang.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const SA = "2026-11-21";
const SK = {
  rad_w: [{ z: "Z1", von: null, bis: 150 }, { z: "Z2", von: 150, bis: 190 }, { z: "Z3", von: 190, bis: 230 }, { z: "Z4", von: 230, bis: 245 }, { z: "Z5", von: 245, bis: null }],
  rad_hf: [{ z: "Z1", von: null, bis: 120 }, { z: "Z2", von: 120, bis: 135 }, { z: "Z3", von: 135, bis: 150 }, { z: "Z4", von: 150, bis: 160 }, { z: "Z5", von: 160, bis: null }],
};

/* ---------- Beschreibung trägt die Felder für die Grafik ---------- */
const U = V66.einheit({ uid: "u1", vorlage: "rad_lang", dauer: 210, quelle: "vorschlag" }, {});
const T = [{ date: SA, einheiten: [Object.assign({}, U, { uid: "u1", vorlage: "rad_lang", quelle: "vorschlag" })], plan: [], phase: "Grundlage" }];

test("Dauer: Neu und Vorher gehören zusammen (k), tragen Sportart, Name, Minuten und die Einheit fürs Profil-Bild", () => {
  const d = V83.beschreibe({ aktionen: [{ art: "dauer", date: SA, uid: "u1", dauer: 150 }] }, T, SK);
  assert.deepEqual(d.map((x) => x.was), ["Neu", "Vorher"]);
  assert.ok(d.every((x) => x.k === 0 && x.aktion === "dauer" && x.sport === "rad" && typeof x.name === "string" && !/[«»]/.test(x.name)), JSON.stringify(d.map((x) => [x.k, x.aktion, x.sport, x.name])));
  assert.equal(d[0].min, 150); assert.equal(d[1].min, 210);
  assert.ok(Array.isArray(d[0].e.teile) && d[0].e.teile.length > 0, "Einheit mit Abschnitten für das Profil");
});

test("zwei Aktionen: je eine eigene Nummer k; Verschieben trägt den Zieltag (nach)", () => {
  const d = V83.beschreibe({ aktionen: [{ art: "verschieben", date: SA, uid: "u1", nach: "2026-11-22" }, { art: "entfernen", date: SA, uid: "u1" }] }, T, SK);
  assert.deepEqual(d.map((x) => [x.was, x.k]), [["Verschoben", 0], ["Entfällt", 1]]);
  assert.equal(d[0].nach, "2026-11-22"); assert.equal(d[1].nach, null);
});

test("Entscheid und Anzeige-Text: keine NaN/undefined in den Namen", () => {
  const d = V83.beschreibe({ aktionen: [{ art: "dauer", date: SA, uid: "u1", dauer: 120 }] }, T, SK);
  assert.ok(!/NaN|undefined/.test(JSON.stringify(d.map((x) => [x.name, x.min, x.titel]))));
});

/* ---------- Oberfläche ---------- */
test("Karte: Zeilen mit Symbol, Titel, Tag, Dauer und Profil-Bild; Getauscht, Geändert, Hinzugefügt, Entfällt; die zweite Option hinter «Oder»", () => {
  const ui = R("js/v83-ui.js");
  for (const w of ["function bildHTML", "function zeileHTML", "profilSVG", "sportIcon", "co-gruen", '"Getauscht"', '"Geändert"', '"Hinzugefügt"', '"Entfällt"', "co-tz", "<details class=\"co-oder\">"]) assert.ok(ui.includes(w), w);
  assert.ok(/<s>\$\{esc\(b\.name\)\}<\/s>/.test(ui), "alte Einheit durchgestrichen");
  assert.ok(/data-co="an"[^`]*data-o="0"/.test(ui) && /data-o="1"/.test(ui) && /data-co="ab"/.test(ui), "Knöpfe Annehmen, Ablehnen und die zweite Option");
  assert.ok(!ui.includes("detailHTML"), "die alte Textliste ist weg");
  const css = R("css/v6.css");
  for (const k of [".co-bild", ".co-z", ".co-zb", ".co-gruen", ".co-oder"]) assert.ok(css.includes(k), k);
});

test("Texte: kurz – ein Satz Grund, kein Fliesstext je Option mehr", () => {
  const f = R("js/v83-ui.js"), i = f.indexOf("function vorschlagHTML");
  const k = f.slice(i, i + 1600);
  assert.ok(/co-grund/.test(k) && /bildHTML\(p, o1\)/.test(k));
  assert.ok(!/co-opt co-alt/.test(k));
});

/* ---------- Garmin sofort ---------- */
test("Eingang: Ereignis «garmin-heute» an das Repository, derselbe Schlüssel, nur POST, nichts anderes im Inhalt", () => {
  const q = EG.sofortAnfrage("github_pat_test");
  assert.equal(q.url, "https://api.github.com/repos/sileyhunter/spuren/dispatches");
  assert.equal(q.init.method, "POST"); assert.equal(q.init.headers.Authorization, "Bearer github_pat_test");
  assert.deepEqual(JSON.parse(q.init.body), { event_type: "garmin-heute" });
  assert.equal(EG.EREIGNIS, "garmin-heute");
});

test("Eingang: ohne Schalter geht nichts raus; erst werden offene Eingaben gesendet, dann das Ereignis", async () => {
  assert.equal(EG.sofortAn(), false, "Node ohne localStorage: aus");
  assert.deepEqual(await EG.sofort(), { ok: false, grund: "aus" });
  const src = R("js/eingang.js"), i = src.indexOf("EG.sofort = async function"), f = src.slice(i, i + 1300);
  assert.ok(f.indexOf("EG.senden()") > 0 && f.indexOf("EG.senden()") < f.indexOf("fetch(q.url"), "zuerst senden");
  assert.ok(/st\.offen > 0/.test(f) && /r\.status === 204/.test(f));
});

test("Coach: nach dem Annehmen mit Auftrag «heute» ruft die Seite EG.sofort (nur wenn eingeschaltet) und sagt es in einem Satz; sonst :15", () => {
  const ui = R("js/v83-ui.js"), i = ui.indexOf("async function garminHeute"), f = ui.slice(i, i + 1900);
  assert.ok(/sofortAn\(\) \? await EG\(\)\.sofort\(\)/.test(f), "nur mit Schalter");
  assert.ok(/wird jetzt ersetzt/.test(f) && /nächsten Update/.test(f) && /Sofort ging nicht/.test(f));
  assert.ok(/sofort ersetzt/.test(ui) && /beim nächsten Update \(:15\)/.test(ui), "Zeile in der Karte vorher");
});

test("Einstellungen: Schalter «Garmin sofort» mit Anleitung (nur mit Schlüssel); pro Gerät", () => {
  const f = R("js/v59.js");
  assert.ok(f.includes("data-es-sofort") && f.includes("sofortSetzen") && f.includes("ROUTINE_FIRE_URL") && f.includes("ROUTINE_FIRE_TOKEN") && f.includes("claude.ai/code/routines"));
});

test("Ablauf garmin-sofort.yml: nur repository_dispatch «garmin-heute», keine Rechte, ohne Geheimnisse still, URL geprüft, Token nie ausgegeben", () => {
  const y = R(".github/workflows/garmin-sofort.yml");
  assert.ok(/repository_dispatch:\s*\n\s*types: \[garmin-heute\]/.test(y));
  assert.ok(/permissions: \{\}/.test(y));
  assert.ok(/if \[ -z "\$ROUTINE_FIRE_URL" \] \|\| \[ -z "\$ROUTINE_FIRE_TOKEN" \]/.test(y) && /exit 0/.test(y), "nicht eingerichtet: kein Fehler");
  assert.ok(/https:\/\/api\.anthropic\.com\/v1\/claude_code\/routines\/\*\/fire/.test(y), "URL-Form geprüft");
  assert.ok(/anthropic-beta: experimental-cc-routine-2026-04-01/.test(y) && /Authorization: Bearer \$ROUTINE_FIRE_TOKEN/.test(y));
  assert.ok(!/echo[^\n]*ROUTINE_FIRE_TOKEN/.test(y) && !/set -x/.test(y), "Token nie ausgeben");
  assert.ok(!/checkout|SPUREN_PW|data\.enc/.test(y), "kein Zugriff auf das Repository oder das Seitenpasswort");
  assert.ok(R("js/eingang.js").includes('"garmin-heute"'), "gleicher Ereignisname wie die Seite");
});
test("Ablauf: das Shell-Skript im Ablauf ist syntaktisch in Ordnung", () => {
  const y = R(".github/workflows/garmin-sofort.yml"), i = y.indexOf("run: |\n") + 7, sh = y.slice(i).split("\n").map((l) => l.replace(/^ {10}/, "")).join("\n");
  const tmp = path.join(require("node:os").tmpdir(), `gs-${process.pid}.sh`);
  fs.writeFileSync(tmp, sh); try { execFileSync("bash", ["-n", tmp]); } finally { fs.unlinkSync(tmp); }
});

test("Doku: Anleitung beschreibt Einrichtung und Grenzen", () => {
  const g = R("docs/anleitung/garmin.md"), c = R("CHANGELOG.md");
  assert.ok(/garmin-sofort-1\.0/.test(g) && /ROUTINE_FIRE_TOKEN/.test(g));
  assert.ok(/V9\.99\.30/.test(c) && /anpassung-bild-1\.0/.test(c) && /garmin-sofort-1\.0/.test(c));
});

test("sw.js: Cache-Name V9.99.30", () => { assert.match(R("sw.js"), /notebook-v99(?:930-coach-bild-2026-12-10|931-intensitaet-2026-12-11)/); });
test("Syntax aller geänderten Dateien", () => {
  for (const f of ["js/v83.js", "js/v83-ui.js", "js/eingang.js", "js/v59.js", "sw.js"]) execFileSync(process.execPath, ["--check", path.join(__dirname, "..", f)]);
});

test("Grund in der Karte: auf zwei Zeilen gekürzt, antippen zeigt ihn ganz", () => {
  const ui = R("js/v83-ui.js");
  const css = R("css/v6.css");
  assert.match(ui, /class="co-grund" tabindex="0" role="button"/);
  assert.match(ui, /const grundUm = /);
  assert.match(css, /\.co-grund \{[^}]*-webkit-line-clamp: 2/);
  assert.match(css, /\.co-grund\.offen \{/);
});
