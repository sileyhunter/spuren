// V9.88.3 Routenplaner: kurze Bremse von brouter.de abfangen (brouter-bremse-1.0). Attrappen, keine Anfragen ins Netz; alle Werte sind erfunden.
// Aufruf: node --test tests/test_v9883.cjs
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const RT = require("../js/route.js");
const R = (p) => fs.readFileSync(p, "utf8");
const FX = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "brouter_dreieich_rennrad_hin.json"), "utf8"));
const ok = async () => ({ ok: true, status: 200, text: async () => JSON.stringify(FX.antworten[0]) });
const bremse = async () => ({ ok: false, status: 403, text: async () => "Please, retry later!\n" });
const eng = () => RT.engineFor("rennrad"), A = FX.punkte[0], B = FX.punkte[FX.punkte.length - 1];

test("bremseFehler: nur 403/429/503 mit «retry», «later», «try again» oder «too many»", () => {
  assert.equal(RT.bremseFehler(403, "Please, retry later!"), true);
  assert.equal(RT.bremseFehler(429, "Too many requests"), true);
  assert.equal(RT.bremseFehler(503, "try again"), true);
  assert.equal(RT.bremseFehler(400, "no track found at pass=0"), false);
  assert.equal(RT.bremseFehler(400, "retry later"), false);               // 400 mit «retry later» ist kein Server-Hinweis
  assert.equal(RT.bremseFehler(403, "Forbidden"), false);
  assert.equal(RT.bremseFehler(500, "killed by watchdog"), false);
});

test("fetchLeg: eine Bremse wird abgewartet, die Route kommt trotzdem", async () => {
  const alt = RT.WARTEN_MS.slice(); RT.WARTEN_MS.splice(0, RT.WARTEN_MS.length, 1, 1, 1);
  try {
    let n = 0; const f = async (...a) => (++n < 3 ? bremse() : ok(...a));          // zwei Absagen, dann die Antwort
    const leg = await RT.fetchLeg(f, "http://x", eng(), A, B);
    assert.equal(n, 3);
    assert.ok(leg && leg.coords ? leg.coords.length > 1 : leg);
  } finally { RT.WARTEN_MS.splice(0, RT.WARTEN_MS.length, ...alt); }
});

test("fetchLeg: bleibt der Server gesperrt, gibt es nach vier Versuchen (eine Anfrage und drei Wiederholungen) die Meldung des Servers wie vorher", async () => {
  const alt = RT.WARTEN_MS.slice(); RT.WARTEN_MS.splice(0, RT.WARTEN_MS.length, 1, 1, 1);
  try {
    let n = 0; const f = async () => { n++; return bremse(); };
    await assert.rejects(RT.fetchLeg(f, "http://x", eng(), A, B), (e) => e.kind === "dienst" && e.status === 403 && /HTTP 403/.test(e.detail));
    assert.equal(n, 4);
  } finally { RT.WARTEN_MS.splice(0, RT.WARTEN_MS.length, ...alt); }
});

test("fetchLeg: echte Fehler und Abbruch werden nicht wiederholt", async () => {
  let n = 0; const keinWeg = async () => { n++; return { ok: false, status: 400, text: async () => "no track found at pass=0" }; };
  await assert.rejects(RT.fetchLeg(keinWeg, "http://x", eng(), A, B), (e) => e.kind === "dienst" && /HTTP 400/.test(e.detail));
  assert.equal(n, 1);
  n = 0; const ctl = new AbortController(); ctl.abort();
  const gebremst = async () => { n++; return bremse(); };
  await assert.rejects(RT.fetchLeg(gebremst, "http://x", eng(), A, B, { signal: ctl.signal }), (e) => e.kind === "dienst");
  assert.equal(n, 1);
});

test("Version und Doku: V9.88.3 in CHANGELOG, offene Punkte, Anleitung, Testliste, Cache-Name", () => {
  assert.match(R("CHANGELOG.md"), /## V9\.88\.3 · 07\.12\.2026 · Routenplaner: kurze Bremse von brouter\.de abfangen \(brouter-bremse-1\.0\)/);
  assert.match(R("docs/offen-nach-v55.md"), /\n290\./);
  assert.match(R("sw.js"), /const CACHE = "notebook-v98(?:83-brouter-bremse|84-bremse-watchdog|90-plan-anpassung|91-saison-danach|92-skitour-anschluss)-2026-12-07"/);
  assert.match(R("CLAUDE.md"), /tests\/test_v9883\.cjs/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.88\.3 \(Routenplaner: kurze Bremse/);
  assert.doesNotMatch(R("tests/test_v9883.cjs"), /SPUREN_PW\s*=\s*\S+/);
});
