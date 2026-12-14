// V9.99.67 zahlen-zeit-1.0 (Zahlen-Audit): Wochenstart Montag in jeder Zeitzone, auch über die Sommerzeit-Umstellungen (25.10.2026, 28.3.2027).
// Fehler vorher: weekKey() im Tagebuch nahm toISOString() auf lokaler Mitternacht → in Zürich der Sonntag davor (Woche Sonntag–Samstag).
// Alle Daten erfunden. Die Rechnung läuft in Kindprozessen mit eigener Zeitzone (TZ), denn in UTC fällt der Fehler nicht auf.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const { execFileSync } = require("node:child_process");
const SRC = fs.readFileSync(path.join(__dirname, "..", "js", "v53-extra.js"), "utf8");

// Die drei Hilfsfunktionen wörtlich aus dem Seitencode holen (nicht nachgebaut): was hier getestet wird, ist, was die Seite ausführt.
const teile = ["const ortsIso =", "const tagePlus =", "const weekKey ="].map((k) => {
  const z = SRC.split("\n").find((l) => l.trim().startsWith(k));
  assert.ok(z, `${k} fehlt in js/v53-extra.js`);
  return z.trim();
});

const KIND = `
${teile.join("\n")}
const aus = [];
const reihe = [];
for (let t = Date.UTC(2026, 9, 12); t <= Date.UTC(2027, 3, 12); t += 864e5) {            // 12.10.2026 – 12.4.2027
  const u = new Date(t), y = u.getUTCFullYear(), m = u.getUTCMonth(), d = u.getUTCDate();
  const soll = new Date(Date.UTC(y, m, d - ((u.getUTCDay() + 6) % 7))).toISOString().slice(0, 10);   // Montag, reine Kalenderrechnung
  for (const [h, mi] of [[0, 0], [0, 30], [1, 59], [12, 0], [23, 59]]) {
    const ist = weekKey(new Date(y, m, d, h, mi));
    if (ist !== soll) aus.push(y + "-" + (m + 1) + "-" + d + " " + h + ":" + mi + " → " + ist + " statt " + soll);
  }
}
// Rückwärts in Wochenschritten (wie streak()): jeder Schritt = genau 7 Kalendertage, auch über die Umstellungen
for (const start of [[2026, 11, 13], [2027, 3, 11], [2027, 2, 29], [2026, 9, 28]]) {
  let cur = new Date(start[0], start[1], start[2]);
  let prev = weekKey(cur);
  for (let i = 0; i < 30; i++) {
    cur = tagePlus(cur, -7);
    const k = weekKey(cur);
    const dd = Math.round((Date.parse(prev + "T12:00:00Z") - Date.parse(k + "T12:00:00Z")) / 864e5);
    if (dd !== 7) aus.push("Wochenschritt " + prev + " → " + k + " = " + dd + " Tage");
    prev = k;
  }
}
process.stdout.write(JSON.stringify({ tz: process.env.TZ, aus }));
`;

for (const tz of ["Europe/Zurich", "UTC", "America/Los_Angeles", "Asia/Tokyo", "Pacific/Auckland", "Australia/Lord_Howe"]) {
  test(`Wochenstart Montag und Wochenschritt 7 Tage in ${tz} (12.10.2026 – 12.4.2027, jede Tageszeit)`, () => {
    const o = JSON.parse(execFileSync(process.execPath, ["-e", KIND], { env: Object.assign({}, process.env, { TZ: tz }), encoding: "utf8" }));
    assert.equal(o.tz, tz);
    assert.deepEqual(o.aus, []);
  });
}

test("Tagebuch und Serie: kein UTC-Umweg und kein «+ n · 24 h» mehr bei Wochen", () => {
  const z = SRC.split("\n");
  const wk = z.find((l) => l.trim().startsWith("const weekKey ="));
  assert.ok(!/toISOString|getTime|DAY/.test(wk), "weekKey darf nicht über UTC oder Millisekunden rechnen");
  const streak = SRC.slice(SRC.indexOf("function streak(C)"), SRC.indexOf("const esc ="));
  assert.ok(!/getTime\(\)\s*-\s*7/.test(streak), "streak(): Wochenschritt nicht als 7 · 24 h");
  const diary = SRC.slice(SRC.indexOf("function diary(C)"), SRC.indexOf("const legende"));
  assert.ok(!/\*\s*DAY|\+\s*\d+\s*\*\s*864e5/.test(diary), "diary(): Wochen und Tage über Kalendertage, nicht über Millisekunden");
  assert.match(diary, /wk0 = C\.pd\(weekKey\(C\.today\)\)/);
});
