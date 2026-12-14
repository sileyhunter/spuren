// V9.83.0 Tippfläche der Übungsnamen in der Bibliothek (bib-flaeche-1.0). Alle Werte sind erfunden. Aufruf: node --test tests/test_v9830.cjs
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs");
const R = (p) => fs.readFileSync(p, "utf8");

test("bib-flaeche-1.0: Übungsname in der Bibliothek hat eine unsichtbare, mindestens 44 px hohe Tippfläche", () => {
  const css = R("css/v6.css");
  assert.match(css, /\.bib-ue \{[^}]*position: relative;[^}]*\}/);
  const m = css.match(/\.bib-ue::after \{ content: ""; position: absolute; left: -6px; right: -6px; top: -(\d+)px; bottom: -(\d+)px; \}/);
  assert.ok(m, ".bib-ue::after fehlt");
  assert.ok(22 + Number(m[1]) + Number(m[2]) >= 44, "Tippfläche unter 44 px");   // 22 px Textzeile plus oben und unten
  assert.match(R("js/v65-ui.js"), /<button type="button" class="bib-ue" data-bue=/);   // der Knopf selbst bleibt unverändert
});

test("Version und Doku: V9.83.0 in CHANGELOG, offene Punkte, Cache-Name, Anleitung; keine echten Werte", () => {
  assert.match(R("CHANGELOG.md"), /## V9\.83\.0 · 07\.12\.2026 · Übungsnamen in der Bibliothek haben eine grössere Tippfläche \(bib-flaeche-1\.0\)/);
  assert.match(R("docs/offen-nach-v55.md"), /\n282\./);
  assert.match(R("sw.js"), /const CACHE = "notebook-v9[0-9]{3,4}-[a-z-]+-2026-12-(?:0[6789]|1[01234])"/);
  assert.match(R("CLAUDE.md"), /tests\/test_v9830\.cjs/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.83\.0 \(Übungsnamen in der Bibliothek/);
  assert.doesNotMatch(R("tests/test_v9830.cjs"), /SPUREN_PW\s*=\s*\S+/);
});
