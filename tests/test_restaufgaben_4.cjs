/* Restaufgaben Etappe 4 (V9.99.98): Gestaltung – keine Tagebuch-Serie, Linien im hellen Design dunkler (linien-hell-1.0, F19), keine toten CSS-Klassen. */
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const JS = fs.readdirSync(path.join(__dirname, "..", "js")).filter((f) => f.endsWith(".js")).map((f) => R("js/" + f)).join("\n");
const INDEX = R("index.html"), CSS = R("css/v6.css");

test("Tagebuch: keine Serie («Wochen in Folge», «längste Serie») – kein Streak", () => {
  assert.ok(!/id="v53-streak"/.test(INDEX), "Serien-Zeile ist weg");
  assert.ok(!/function\s+streak\s*\(/.test(R("js/v53-extra.js")), "keine Serien-Funktion mehr");
  assert.ok(!/längste[n]? Serie|Wochen in Folge/.test(INDEX + R("js/v53-extra.js") + R("js/v7-ui.js")), "kein Serientext in Seite, Tagebuch und Plan");
  assert.ok(!/längste[n]? Serie/.test(JS), "nirgends «längste Serie»");
  assert.ok(!/\.v53-streak|\.v53-big/.test(INDEX + CSS), "kein Serien-Design mehr");
  assert.match(INDEX, /<h2>Trainingstagebuch<\/h2>/);
});

/* Kontrast nach WCAG */
const lum = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const kontrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const block = (selektor, ab = 0) => { const i = CSS.indexOf(selektor + " {", ab); assert.ok(i >= 0, selektor); let t = 1, j = CSS.indexOf("{", i) + 1; while (t && j < CSS.length) { if (CSS[j] === "{") t++; else if (CSS[j] === "}") t--; j++; } return CSS.slice(i, j); };
const wert = (b, n) => { const m = b.match(new RegExp("(?:^|[\\s;{])" + n + ":\\s*(#[0-9a-fA-F]{6})\\b")); return m && m[1]; };

test("Helles Design: Fitness- und Ermüdungslinie mindestens 3:1 auf Weiss und Karte, dunkles Design unverändert", () => {
  const hell = block(':root[data-theme="light"]'), dunkel = CSS.slice(0, CSS.indexOf(':root[data-theme="light"] {'));
  assert.equal(wert(dunkel, "--mon-fit"), "#6ce0a4", "dunkel: Mint bleibt");
  assert.equal(wert(dunkel, "--mon-erm"), "#27bdd8", "dunkel: Cyan bleibt");
  const fit = wert(hell, "--mon-fit"), erm = wert(hell, "--mon-erm"), form = wert(hell, "--mon-form") || wert(dunkel, "--mon-form");
  assert.ok(fit && erm, "hell überschreibt beide Linienfarben (als #hex, wegen des angehängten Alpha-Werts in den Diagrammen)");
  const flaechen = [wert(hell, "--bg"), wert(hell, "--surface")].filter(Boolean);
  assert.ok(flaechen.length >= 2 && flaechen.includes("#ffffff"));
  for (const f of flaechen) for (const [n, c] of [["Fitness", fit], ["Ermüdung", erm], ["Form", form]]) assert.ok(kontrast(c, f) >= 3, `${n} ${c} auf ${f}: ${kontrast(c, f).toFixed(2)}:1`);
  assert.ok(kontrast(fit, "#ffffff") >= 3.4 && kontrast(erm, "#ffffff") >= 3.4, "mit Reserve");
  assert.ok(/linien-hell-1\.0/.test(CSS));
});

test("Hex-Werte bleiben Hex (Chart.js hängt «26» als Alpha an)", () => { assert.match(INDEX, /css\("--mon-fit"\) \+ "26"/); });

const TOT = "ek-neu-h ci-skala ci-p pl-w-tags pl-w-h cd-kopf ci7 mo-int-z mo-int-n mo-int-seg mo-int-h ab-kern ab-liste ab-pl ab-u ab-leer ab-verlauf ab-reihe ab-rk ab-rn ab-rw ab-bars ab-achse mp-vf-sp kw-kopf kw-neben pl-w-klick v7-b v7-sp v7-sp-k v7-st-zeile v7-zt v7-methode v7-outdoor v73-zpunkt k4-r-kw k4-r-z k4-zw-liste k4-zw-kw k4-z-zahl k4-wkk-z k4-anp-l".split(" ");
test("Tote CSS-Klassen sind gelöscht (42) und nirgends im Skript gebaut", () => {
  assert.equal(TOT.length, 42);
  const css = (CSS + INDEX.replace(/<script[\s\S]*?<\/script>/g, "")).replace(/\/\*[\s\S]*?\*\//g, "");
  const skript = INDEX.replace(/<style[\s\S]*?<\/style>/g, "") + "\n" + JS;
  for (const k of TOT) {
    assert.ok(!new RegExp("\\." + k + "(?![\\w-])").test(css), "CSS-Regel gelöscht: ." + k);
    assert.ok(!new RegExp("(?<![\\w-])" + k + "(?![\\w-])").test(skript), "nicht im Skript benutzt: " + k);
  }
});

test("CSS bleibt wohlgeformt (Klammern ausgeglichen)", () => {
  const t = CSS.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.equal(t.split("{").length, t.split("}").length);
});
