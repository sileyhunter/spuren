/* Restaufgaben Etappe 1 (V9.99.95): weich-1.0, grosse-schrift-1.0, planen-knopf-1.0, offline-hinweis-1.0 (Test in test_v9490.cjs), start-sport-1.0 (test_v9150.cjs).
   Läuft ohne Browser; die Wirkung im Browser prüft tools/durchklick_grosse_schrift.py. */
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const K = require("../js/kompat.js");

test("weich-1.0: sanft scrollen, ausser «Bewegung reduzieren» ist an", () => {
  const alt = globalThis.matchMedia;
  try {
    globalThis.matchMedia = (q) => ({ matches: false, media: q });
    assert.deepEqual(K.weich({ block: "start" }), { block: "start", behavior: "smooth" });
    assert.deepEqual(K.weich(), { behavior: "smooth" });
    globalThis.matchMedia = (q) => ({ matches: /reduce/.test(q), media: q });
    assert.equal(K.weich({ top: 0 }).behavior, "auto", "reduzierte Bewegung: Sprung statt Animation");
    assert.equal(K.reduziert(), true);
    globalThis.matchMedia = () => { throw new Error("kaputt"); };
    assert.equal(K.weich().behavior, "smooth", "ohne brauchbares matchMedia bleibt es beim bisherigen Verhalten");
  } finally { if (alt) globalThis.matchMedia = alt; else delete globalThis.matchMedia; }
});

test("weich-1.0: kein fest eingestelltes sanftes Scrollen mehr in Skripten und Seite; CSS nur ohne «Bewegung reduzieren»", () => {
  const dateien = fs.readdirSync(path.join(__dirname, "..", "js")).filter((f) => f.endsWith(".js")).map((f) => "js/" + f).concat(["index.html"]);
  for (const f of dateien) {
    if (f === "js/kompat.js") continue;
    const s = R(f);
    assert.doesNotMatch(s, /behavior:\s*"smooth"/, f + ": sanftes Scrollen läuft über weich()");
  }
  const css = R("css/v6.css") + R("index.html");
  const alle = css.match(/scroll-behavior:\s*smooth/g) || [];
  assert.equal(alle.length, 1, "genau eine Stelle für sanftes CSS-Scrollen");
  assert.match(R("css/v6.css"), /@media \(prefers-reduced-motion: no-preference\) \{ nav\.tabs, nav\.unter \{ scroll-behavior: smooth; \} \}/);
  assert.match(R("index.html"), /sec\.scrollTo\(weich\(\{ top: 0 \}\)\)/);
});

test("grosse-schrift-1.0: Regeln für Breiten bis 300 px und bis 240 px stehen im CSS, ohne Farbwerte", () => {
  const css = R("css/v6.css");
  const i = css.indexOf("grosse-schrift-1.0");
  assert.ok(i > 0);
  const teil = css.slice(i, i + 3200);
  assert.match(teil, /@media \(max-width: 300px\) \{[^@]*header\.top h1\.brand \{ white-space: normal;/);
  assert.match(teil, /\.v6-kacheln \{ grid-template-columns: minmax\(0, 1fr\); \}/);
  assert.match(teil, /\.gr-knoepfe \{ flex-direction: column; \}/);
  assert.match(teil, /#wochen-leiste\.wl-e \.wl \{ grid-template-columns: repeat\(7, minmax\(24px, 1fr\)\);/);
  assert.match(teil, /@media \(max-width: 240px\)/);
  assert.doesNotMatch(teil.slice(0, teil.indexOf("planen-knopf-1.0") > 0 ? teil.indexOf("planen-knopf-1.0") : undefined), /#[0-9a-f]{3,6}\b|rgba?\(|inset/i, "nur Variablen");
});

test("planen-knopf-1.0: dunkles Design schreibt «Planen» in der Hintergrundfarbe (dunkel auf Blau), helles Design bleibt", () => {
  const css = R("css/v6.css");
  assert.match(css, /:root:not\(\[data-theme="light"\]\) \.rund\.haupt, :root:not\(\[data-theme="light"\]\) \.rund\.haupt:hover \{ color: var\(--bg\); \}/);
  assert.match(R("index.html"), /\.rund\.haupt \{ background: var\(--accent\); border-color: var\(--accent\); color: #fff; \}/, "helles Design: weiss auf Teal, unverändert");
});

test("offline-hinweis-1.0: Seite rechnet die Datenzeile bei «online»/«offline» neu", () => {
  assert.match(R("index.html"), /\["online", "offline"\]\.forEach\(\(ev\) => window\.addEventListener\(ev, \(\) => \{ try \{ if \(window\.V55 && window\.V55\.standAktualisieren\)/);
});
