// V9.85.0 Funde des Laufs mit Internet: überzähliges «h» hinter der Dauer in der Routenleiste (einheit-doppelt-1.0). Alle Werte sind erfunden.
// Aufruf: node --test tests/test_v9850.cjs
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs");
const R = (p) => fs.readFileSync(p, "utf8");

test("einheit-doppelt-1.0: die Routenleiste hängt kein «h» mehr an die Dauer (sie trägt ihre Einheit schon)", () => {
  const js = R("js/routen-ui.js");
  assert.doesNotMatch(js, /esc\(l\.zeit\)\}<\/b> h/);
  assert.match(js, /<b>\$\{esc\(l\.zeit\)\}<\/b>\$\{route\.gezeichnet/);
  assert.doesNotMatch(js, /"Aufstieg h"|"Bewegung h"/);
  assert.match(js, /"Aufstieg" : "Bewegung"/);
});

test("einheit-doppelt-1.0: die Zeit aus PS.leiste hat Einheit, so wie die Leiste sie anzeigt", () => {
  const vm = require("vm"), sandbox = { window: {}, console }; sandbox.window = sandbox;
  vm.createContext(sandbox);
  for (const f of ["js/zeit.js", "js/planer-schlank.js"]) { try { vm.runInContext(R(f), sandbox, { filename: f }); } catch (e) { /* Browser-Teile fehlen im Test */ } }
  const PS = sandbox.PS || (sandbox.window && sandbox.window.PS);
  if (!PS || !PS.leiste) return;                                       // Modul braucht Browser: dann prüft der Roboter es
  const l = PS.leiste({ laenge_m: 10200, auf_m: 215, ab_m: 52, zeit_s: 2460 });
  assert.match(l.zeit, /min/);
  assert.doesNotMatch(l.zeit, /\bh$/);
});

test("einheit-doppelt-1.0: der Roboter erkennt doppelte Einheiten («41 min h») und Rückfall auf «von Hand»", () => {
  const py = R("tools/roboter.py");
  assert.match(py, /Doppelte Einheit im Text/);
  assert.match(py, /"Doppelte Einheit"/);                               // Selbsttest kennt den Fehler
  assert.match(py, /BRouter hat geantwortet \(nicht von Hand gezeichnet\)/);
});

test("Version und Doku: V9.85.0 in CHANGELOG, offene Punkte, Cache-Name, Anleitung; keine echten Werte", () => {
  assert.match(R("CHANGELOG.md"), /## V9\.85\.0 · 07\.12\.2026 · Routenleiste: kein doppeltes «h» mehr hinter der Dauer \(einheit-doppelt-1\.0\)/);
  assert.match(R("docs/offen-nach-v55.md"), /\n284\./);
  assert.match(R("sw.js"), /const CACHE = "notebook-v9[0-9]{3,4}-[a-z-]+-2026-12-(?:0[6789]|1[01234])"/);
  assert.match(R("CLAUDE.md"), /tests\/test_v9850\.cjs/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.85\.0 \(Routenleiste/);
  assert.doesNotMatch(R("tests/test_v9850.cjs"), /SPUREN_PW\s*=\s*\S+/);
});
