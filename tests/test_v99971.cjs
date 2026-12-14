/* V9.99.71 – Karte, Planer: Skitouren-Meldung ohne doppelten Text (karte-skitour-text-1.0).
   Bisher stand bei nicht erreichbarem Skitouren-Dienst «nicht erreichbar (nicht erreichbar)». Der Zusatz in Klammern steht jetzt nur,
   wenn er mehr sagt (z. B. ein Statuscode). Quelltext-Prüfungen plus die Hilfsfunktion gegen erfundene Meldungen. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

function zusatz(msg) {
  const src = R("js/routen-ui.js");
  const i = src.indexOf("function skiFehlerZusatz()");
  assert.ok(i > 0, "Hilfsfunktion fehlt");
  const j = src.indexOf("\n", i);
  const ctx = { SKI: { msg }, esc: (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;") };
  vm.runInNewContext(src.slice(i, j) + "\nthis.f = skiFehlerZusatz;", ctx);
  return ctx.f();
}

test("Skitouren-Meldung: «nicht erreichbar» steht nur einmal", () => {
  assert.equal(zusatz("nicht erreichbar"), "");
  assert.equal(zusatz("  Nicht erreichbar "), "");
  assert.equal(zusatz(""), "");
  assert.equal(zusatz(undefined), "");
});

test("Skitouren-Meldung: ein Zusatz mit mehr Aussage bleibt (und wird maskiert)", () => {
  assert.equal(zusatz("503"), " (503)");
  assert.equal(zusatz("Zeitüberschreitung"), " (Zeitüberschreitung)");
  assert.equal(zusatz("<b>x</b>"), " (&lt;b&gt;x&lt;/b&gt;)");
});

test("Der Planer baut die Meldung mit der Hilfsfunktion, nicht mehr mit der rohen Fehlermeldung", () => {
  const s = R("js/routen-ui.js");
  assert.match(s, /`Skitourenrouten nicht erreichbar\$\{skiFehlerZusatz\(\)\} – Linie von Hand\.`/);
  assert.doesNotMatch(s, /Skitourenrouten nicht erreichbar \(\$\{esc\(SKI\.msg\)\}\)/);
});

test("Version V9.99.71: Cache-Name, CHANGELOG, offener Punkt, Dateiliste", () => {
  assert.match(R("sw.js"), /const CACHE = "notebook-v99971-karte-skitour-text-2026-12-14";|const CACHE = "notebook-v99972-effizienz-2026-12-14"|const CACHE = "notebook-v99973-wissen-links-2026-12-14";|const CACHE = "notebook-v99974-karte-zaehlung-2026-12-14";/);
  assert.match(R("CHANGELOG.md"), /\n## V9\.99\.71 · 14\.12\.2026 · Karte: Skitouren-Meldung ohne doppelten Text/);
  assert.match(R("docs/offen-nach-v55.md"), /363\. \*\*V9\.99\.71 /);
  assert.ok(R("docs/anleitung/dateien.md").includes("V9.99.71"));
});
