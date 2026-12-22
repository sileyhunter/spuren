/* V9.99.128 export-blatt-2.0 und meldung-oben-1.0 (Silas 22.12.2026: «kannst du den Export machen wie bei enduco: wenn ich auf Garmin Connect klicke, ist das Menü weg und oben kommt die Meldung»). */
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const V66 = require("../js/v66.js"), V6 = require("../js/v6.js");
const um = (h, m) => new Date(2026, 11, 22, h, m, 0);

test("naechstes-update-1.0: ehrliche Uhrzeit statt «sofort» – stündlich um :15 von 08:15 bis 22:15, danach 23 Uhr", () => {
  const w = (h, m) => V66.naechstesUpdate(um(h, m));
  assert.equal(w(6, 30), "08:15"); assert.equal(w(8, 5), "08:15"); assert.equal(w(8, 14), "09:15", "eine Minute vorher ist zu knapp"); assert.equal(w(8, 15), "09:15");
  assert.equal(w(14, 0), "14:15"); assert.equal(w(21, 40), "22:15"); assert.equal(w(22, 15), "23:00"); assert.equal(w(22, 29), "23:00");
  for (let m = 0; m < 24 * 60; m++) { const t = w(Math.floor(m / 60), m % 60); assert.match(t, /^(0[89]|1\d|2[0-3]):(15|00)$/, `${m}`);
    const [h, mm] = t.split(":").map(Number); if (m < 23 * 60 - 2) assert.ok(h * 60 + mm > m, `${m} → ${t} liegt nicht in der Zukunft`); }
});

test("export-blatt-2.0: Geräte als Zeilen, Einzelheiten hinter «Mehr Optionen»; Tippen schliesst das Blatt vor dem Senden", () => {
  const ui = R("js/v73-ui.js"), b = ui.slice(ui.indexOf("function exportBlatt()"));
  assert.match(b, /Training auf dein Gerät senden/); assert.match(b, /Garmin Connect/); assert.match(b, /data-v73gs/); assert.match(b, /data-v73zw/); assert.match(b, /Mehr Optionen/); assert.match(b, /data-v73mehr/);
  const los = b.slice(b.indexOf("const los = async"));
  assert.ok(los.indexOf("V59().schliessen()") > 0 && los.indexOf("V59().schliessen()") < los.indexOf("await U66().einheitSenden("), "erst zu, dann senden");
  assert.match(los, /V59\(\)\.meldung\(/);
  assert.ok(!/data-v73z=/.test(b), "keine Umschalter Garmin | Zwift mehr");
  assert.ok(V6.ICON.senden, "Papierflieger");
});

test("meldung-oben-1.0: Meldung oben mit Haken oder Warnzeichen, für die Sprachausgabe, verschwindet von selbst", () => {
  const js = R("js/v59.js"), css = R("css/v6.css");
  assert.match(js, /V\.meldung = function/); assert.match(js, /role", o\.fehler \? "alert" : "status"/);
  assert.match(css, /\.meldung-oben \{[^}]*position: fixed;[^}]*top: calc\(/); assert.match(css, /\.meldung-oben \{[^}]*border-radius: 999px/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.meldung-oben/);
  assert.match(R("js/v73-ui.js"), /function melden\(text, ok\) \{[^}]*V59\(\)\.meldung/, "alle Meldungen der Einheit-Seite oben");
});

test("Zwift: ein Tippen sendet, wenn eingerichtet; sonst öffnet sich das Einrichten", () => {
  assert.match(R("js/v66-ui.js"), /M\.zwiftSchnell = async function/); assert.match(R("js/v66-ui.js"), /M\.zwiftBereit = /);
});
