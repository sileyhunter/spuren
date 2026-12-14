/* V9.90.1 profilbild-1.0, tageswechsel-1.0 (Silas 7.12.2026: «kannst du freischalten, dass ich ein Profilbild wählen kann – die Funktion geht momentan nicht» und «stimmen die Datums und die KW's?»).
   Die Bedienung (Foto wählen, Verkleinern, Neuladen, Tageswechsel) prüft tools/durchklick_profilbild.py im Browser; hier: Kalenderwochen gegen eine unabhängige Rechnung und die Bauteile im Quelltext. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const V6 = require("../js/v6.js");
const R = (f) => fs.readFileSync(require("node:path").join(__dirname, "..", f), "utf8");

// ISO 8601: Woche mit dem ersten Donnerstag des Jahres ist KW 1 – hier über den Donnerstag der Woche gerechnet, unabhängig von V6.isoWoche
function kwRef(y, m, d) { const t = Date.UTC(y, m - 1, d), dow = (new Date(t).getUTCDay() + 6) % 7, thu = t + (3 - dow) * 864e5, ty = new Date(thu).getUTCFullYear(); return Math.floor((thu - Date.UTC(ty, 0, 1)) / 864e5 / 7) + 1; }

test("Kalenderwochen: V6.isoWoche stimmt an jedem Tag 2019–2041 mit der ISO-Rechnung überein", () => {
  let n = 0;
  for (let t = Date.UTC(2019, 0, 1); t < Date.UTC(2042, 0, 1); t += 864e5) {
    const D = new Date(t), iso = D.toISOString().slice(0, 10);
    assert.equal(V6.isoWoche(iso), kwRef(D.getUTCFullYear(), D.getUTCMonth() + 1, D.getUTCDate()), iso); n++;
  }
  assert.ok(n > 8000);
});

test("Kalenderwochen: bekannte Fälle (2026 hat 53 Wochen; Rennen 2027)", () => {
  const w = V6.isoWoche;
  assert.deepEqual(["2026-12-28", "2026-12-31", "2027-01-01", "2027-01-03"].map(w), [53, 53, 53, 53]);
  assert.equal(w("2027-01-04"), 1);
  assert.equal(w("2027-04-24"), 16);     // Halbdistanz (Samstag)
  assert.equal(w("2027-06-20"), 24);     // Langdistanz (Sonntag)
  assert.equal(w("2024-12-30"), 1);      // Montag der KW 1 / 2025
  assert.equal(w("2021-01-03"), 53);
});

test("Kalenderwochen der Seite (index.html, Lokalzeit des Rechners) wie die Referenz", () => {
  const src = R("index.html"), m = /function isoWeek\(dt\) \{[^\n]*\}\n/.exec(src);
  assert.ok(m, "isoWeek in index.html");
  const f = new Function("DAY", m[0] + "; return isoWeek;")(864e5);
  for (let y = 2019; y < 2042; y++) for (let mo = 0; mo < 12; mo++) for (const d of [1, 4, 10, 15, 28, 31]) {
    const D = new Date(y, mo, d, 12); if (D.getMonth() !== mo) continue;
    assert.equal(f(D), kwRef(y, mo + 1, d), `${y}-${mo + 1}-${d}`);
  }
});

test("Profilbild und Tageswechsel stehen im Quelltext (Gerät, nie Repository), Durchklick vorhanden", () => {
  const v59 = R("js/v59.js"), idx = R("index.html"), css = R("css/v6.css");
  assert.match(v59, /V\.profilbildVerkleinern = async function/);
  assert.match(v59, /createImageBitmap\(datei, \{ imageOrientation: "from-image" \}\)/);
  assert.match(v59, /cv\.toDataURL\("image\/jpeg", 0\.85\)/);
  assert.match(v59, /PB_KEY = "sf\.profilbild"/);
  assert.doesNotMatch(v59, /Inbox\.upsert\(["']profilbild/, "das Foto geht nie in die Inbox");
  assert.match(v59, /id="es-av-in" accept="image\/\*"/);
  assert.match(css, /\.kopf-knopf \.kopf-foto/);
  assert.match(idx, /const ladeTag = tagStr\(\)/);
  assert.match(idx, /if \(tagStr\(\) !== ladeTag/);
  assert.match(idx, /setInterval\(\(\) => \{ if \(document\.visibilityState === "visible"\) tagGewechselt\(\); \}, 300000\)/);
  assert.ok(fs.existsSync(require("node:path").join(__dirname, "..", "tools", "durchklick_profilbild.py")));
  assert.doesNotMatch(R("tests/test_v9901.cjs"), /SPUREN_PW\s*=\s*\S+/);
});

test("Version und Doku: V9.90.1 in CHANGELOG, offene Punkte, Anleitung, Testliste, Cache-Name", () => {
  assert.match(R("CHANGELOG.md"), /## V9\.90\.1 · 07\.12\.2026 · Profilbild, Tageswechsel, Kalenderwochen geprüft \(profilbild-1\.0, tageswechsel-1\.0\)/);
  assert.match(R("docs/offen-nach-v55.md"), /\n296\./);
  assert.match(R("docs/anleitung/bedienung-design.md"), /profilbild-1\.0/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.90\.1 \(Profilbild/);
  const c = R("CLAUDE.md");
  assert.match(c, /tests\/test_v9901\.cjs/); assert.match(c, /tools\/durchklick_profilbild\.py/);
  assert.match(R("sw.js"), /const CACHE = "notebook-v99[0-9]{2,3}-[a-z-]+-2026-12-(?:0[789]|1[01234])"/);
});
