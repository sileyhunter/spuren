/* zahlen-echt-1.0 (V9.99.102): die Prüfung mit den echten Daten läuft im Selbsttest mit erfundenen Einheiten durch, gibt nie Werte aus und enthält weder Passwort noch Daten. */
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");

test("Selbsttest: alle neun Prüfungen bestehen", () => {
  const p = spawnSync("python3", ["-I", "tools/pruefung_zahlen_echt.py", "--selbsttest"], { cwd: ROOT, encoding: "utf8", env: { ...process.env, TZ: "Europe/Zurich" }, timeout: 280000 });
  assert.strictEqual(p.status, 0, p.stdout + p.stderr);
  assert.match(p.stdout, /ZAHLEN-PRÜFUNG \(echte Daten\): bestanden \(9 von 9\)/);
  assert.ok(!/FEHLER/.test(p.stdout.replace("ZAHLEN-PRÜFUNG (echte Daten):", "")), p.stdout);
});

test("ohne Pfad und ohne --selbsttest: Hinweis zum Aufruf, kein Absturz mit Spur", () => {
  const p = spawnSync("python3", ["-I", "tools/pruefung_zahlen_echt.py"], { cwd: ROOT, encoding: "utf8" });
  assert.notStrictEqual(p.status, 0);
  assert.match(p.stderr, /Aufruf: python3 -I tools\/pruefung_zahlen_echt\.py/);
  assert.ok(!/Traceback/.test(p.stderr), p.stderr);
});

test("beide Dateien enthalten kein Passwort und geben keine Einheiten-Werte aus", () => {
  for (const f of ["tools/pruefung_zahlen_echt.py", "tools/pruefung_zahlen_echt_seite.cjs"]) {
    const t = fs.readFileSync(path.join(ROOT, f), "utf8");
    assert.ok(!/SPUREN_PW\s*=\s*["'][^"']+["']/.test(t), f);
    assert.ok(!/print\([^)]*\ba\[["'](name|date|sport)["']\]/.test(t), f + ": gibt Einheiten-Felder aus");
  }
});
