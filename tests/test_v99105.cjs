// rennen-bild-1.0 (V9.99.105): Fotos zu Rennen und Plan-Karte, mehrere Fotos je Stelle, «wie», Logos. Quelltext-Prüfungen; das Zusammenspiel mit verschlüsselten Fotos prüft tools/durchklick_bilder.py.
const test = require("node:test"), assert = require("node:assert"), fs = require("node:fs"), path = require("node:path");
const R = path.join(__dirname, "..");
const rd = (f) => fs.readFileSync(path.join(R, f), "utf8");
const v73 = rd("js/v73-ui.js"), v7 = rd("js/v7-ui.js"), rn = rd("js/rennen-ui.js"), css = rd("css/v6.css"), tool = rd("tools/bilder_crypt.mjs");

test("bildLaden liest die Daten auch ohne geöffnete Einheit (Plan-Karte, Rennen)", () => {
  assert.match(v73, /const daten = \(\) => \(C && C\.D\) \|\| \(UI\(\) && UI\(\)\.C && UI\(\)\.C\.D\) \|\| null;/);
  assert.match(v73, /function bildLaden\(key\) \{\s*const D = daten\(\)/);
});
test("Mehrere Fotos je Stelle: Schlüssel, Schlüssel-2 bis -9, ein Foto je Tag; ohne Grundbild keins", () => {
  const i = v73.indexOf("function bildWahl(key)"); assert.ok(i > 0);
  const f = v73.slice(i, v73.indexOf("function bildLaden", i));
  assert.match(f, /!cfg\[key\]\) return null/);
  assert.match(f, /for \(let n = 2; n <= 9; n\+\+\) if \(cfg\[`\$\{key\}-\$\{n\}`\]\)/);
  assert.match(f, /Math\.floor\(Date\.UTC\(t\.getFullYear\(\), t\.getMonth\(\), t\.getDate\(\)\) \/ 864e5\)/);
  assert.match(f, /return L\[\(tag \+ h\) % L\.length\]/);
});
test("«wie»: dasselbe Foto unter einem zweiten Schlüssel, nur wenn das Ziel in config.bilder steht", () => {
  assert.match(v73, /const datei = typeof info\.wie === "string" && D\.config\.bilder\[info\.wie\] \? info\.wie : w;/);
  assert.match(v73, /"bild:" \+ datei/);
  assert.match(tool, /«wie» zeigt auf kein eigenes Foto/);
  assert.match(tool, /filter\(\(k\) => !\(cfg\[k\] && cfg\[k\]\.wie !== undefined\)\)/);
});
test("Plan-Karte: erst das Foto zum Rennen (rennen-JJJJMMTT), dann «plan»; Logo über das Wort im Namen; nie in der Demo", () => {
  assert.match(v7, /\[A && A\.date \? "rennen-" \+ A\.date\.replace\(\/-\/g, ""\) : null, "plan"\]/);
  assert.match(v7, /!window\.SPUREN_DEMO && window\.V73UI && window\.V73UI\.bildLaden\) \(async \(\) =>/);
  assert.match(v7, /<span class="ph-logo" data-logo-name=/);
  assert.match(v7, /window\.V73UI\.logoKey\(lg\.dataset\.logoName\)/);
});
test("Rennen-Karte: Foto-Feld mit Schlüssel aus dem Datum und Logo vor dem Namen; versteckt bis ein Bild da ist", () => {
  assert.match(rn, /<div class="rn-bild" data-rn-bild="rennen-\$\{esc\(String\(r\.datum \|\| ""\)\.replace\(\/-\/g, ""\)\)\}" hidden><\/div>/);
  assert.match(rn, /<summary><span class="rn-logo" data-rn-logo="\$\{esc\(r\.name\)\}" hidden><\/span>/);
  assert.match(rn, /if \(!window\.SPUREN_DEMO && window\.V73UI && window\.V73UI\.bildLaden\) for \(const f of box\.querySelectorAll\("\[data-rn-bild\]"\)\)/);
  assert.match(rn, /window\.V73UI\.logoKey\(f\.dataset\.rnLogo\)/);
});
test("Logo-Schlüssel: Wörter ab drei Zeichen, ohne Gross/Klein, nie in der Demo", () => {
  const i = v73.indexOf("function logoKey(name)"); assert.ok(i > 0);
  const f = v73.slice(i, v73.indexOf("(window.V73UI = window.V73UI", i));
  assert.match(f, /window\.SPUREN_DEMO/);
  assert.match(f, /w\.length >= 3 && n\.includes\(w\.toLowerCase\(\)\)/);
});
test("CSS: Foto 3:2, Logo 2:1, nur Variablen (keine festen Farben)", () => {
  const i = css.indexOf(".rn-bild {"); assert.ok(i > 0);
  const blk = css.slice(i, css.indexOf(".rn-logo {", i) + 200);
  assert.match(blk, /\.rn-bild \{ aspect-ratio: 3 \/ 2;/);
  assert.match(blk, /\.ph-logo \{ position: absolute; top: 16px; left: 16px; width: 92px; aspect-ratio: 2 \/ 1;/);
  assert.match(blk, /\.rn-logo \{ flex: 0 0 auto; width: 56px; aspect-ratio: 2 \/ 1;/);
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(blk), "feste Farbe");
});
test("Keine Rennnamen und keine Fotos im Klartext im Repository", () => {
  assert.ok(!fs.existsSync(path.join(R, "bilder")) || fs.readdirSync(path.join(R, "bilder")).every((f) => /^[0-9a-f]{24}\.bin$/.test(f)), "nur .bin in bilder/");
});
