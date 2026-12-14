/* V9.99.64 abschluss-1.0, V9.99.83 abschluss-2.0 – Querprüfungen aus dem Abschlusstest (Chat 6, 14.12.2026). Nur Quelltext, keine echten Werte. */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("Training planen: jeder Schritt setzt den Titel in die Blatt-Titel-Hülle (mittig wie alle Blätter)", () => {
  const js = R("js/v66-ui.js");
  const ab = js.indexOf("Training planen (V9.4 planen-fluss-1.0");
  assert.ok(ab > 0, "Abschnitt «Training planen» nicht gefunden");
  const ende = js.indexOf("/* ---------- Plan: Wochenblatt");   // «Training planen», Vorlagen, Vorschau und «Woche bearbeiten»
  assert.ok(ende > ab, "Ende des Abschnitts nicht gefunden");
  const teil = js.slice(ab, ende);
  const treffer = [...teil.matchAll(/<h2 id="v59-ov-h" tabindex="-1">/g)];
  assert.ok(treffer.length >= 6, "mindestens sechs Schritte mit Titel erwartet, gefunden: " + treffer.length);
  for (const m of treffer) {
    const start = teil.lastIndexOf("`", m.index);
    assert.ok(teil.slice(start, m.index).includes('class="blatt-titel'), "Titel ohne Blatt-Titel-Hülle bei: " + teil.slice(m.index, m.index + 70));
  }
});

test("Blatt-Titel: 22 px, Gewicht 650, mittig (die Grösse, gegen die der Durchklick prüft)", () => {
  const css = R("css/v6.css");
  assert.match(css, /\.blatt-titel \{[^}]*align-items: center[^}]*text-align: center/);
  assert.match(css, /\.blatt-titel h2 \{ margin: 0; font: 650 1.375rem\//);
});

test("Körper-Durchklick: Datum nicht fest eingetragen, sondern aus der Uhr gerechnet", () => {
  const py = R("tools/durchklick_koerper.py");
  assert.ok(!py.includes("13\\. Dez"), "feste Tageszahl im Test");
  assert.ok(py.includes("timedelta(days=k)") && py.includes("ZoneInfo"), "Tageszahlen aus der heutigen Zeit fehlen");
});

test("durchklick_abschluss.py: Kontrast, Training planen, gesperrtes Briefing, beide Designs", () => {
  const py = R("tools/durchklick_abschluss.py");
  for (const w of ["KONTRAST_JS", "Training planen: Titel 22 px / 650", "Entsperren", '("dark", "light")', "Kontrast Blatt"]) assert.ok(py.includes(w), "fehlt: " + w);
  assert.match(py, /for ansicht in \("heute", "kalender", "plan", "analyse", "profil"\)/);
  /* abschluss-2.0: Verläufe und Bilder an echten Pixeln, Monitoring-Blatt in der Liste der Blätter */
  for (const w of ["def messe(", "verlauf", "ImageStat", "kontrast-unsichtbar", '("analyse", "MONITORING")']) assert.ok(py.includes(w), "fehlt: " + w);
});

test("Monitoring-Blatt: Veränderung (+14, −4) hat je Reihe eine Textfarbe mit mindestens 4,5 : 1 auf Weiss (hell) und die Linienfarbe (dunkel)", () => {
  const css = R("css/v6.css");
  const hell = css.indexOf(':root[data-theme="light"] {'), ende = css.indexOf("\n}", hell);
  const blockH = css.slice(hell, ende);
  const root = css.slice(css.indexOf(":root {"), css.indexOf("\n}", css.indexOf(":root {")));
  const hexLum = (h) => { h = h.replace("#", ""); const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const kontrast = (a, b) => { const x = hexLum(a), y = hexLum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  for (const k of ["fit", "erm", "form"]) {
    const m = blockH.match(new RegExp("--mon-" + k + "-t:\\s*(#[0-9a-fA-F]{6})"));
    assert.ok(m, "--mon-" + k + "-t fehlt im hellen Block");
    assert.ok(kontrast(m[1], "#ffffff") >= 4.5, "--mon-" + k + "-t hell zu schwach: " + kontrast(m[1], "#ffffff").toFixed(2));
    assert.ok(root.includes("--mon-" + k + "-t: var(--mon-" + k + ")"), "dunkel: Textfarbe " + k + " ist nicht die Linienfarbe");
  }
  assert.match(css, /#v59-ov\[data-art="monitoring"\] \.mo-d \{[^}]*color: var\(--kzt, var\(--kzc, var\(--muted\)\)\)/);
  assert.ok(R("js/erholung-ui.js").includes("--kzt:var(${farbe}-t)"), "Zeile setzt --kzt nicht");
});

test("Farbvariablen: Kartentitel, Pille und Leiste haben im dunklen und im hellen Block je eigene Werte", () => {
  const css = R("css/v6.css");
  const hell = css.indexOf(':root[data-theme="light"] {');
  const dunkel = css.indexOf(':root:not([data-theme="light"]) {');
  assert.ok(hell > 0 && dunkel > 0);
  const ende = (ab) => css.indexOf("\n}", ab);
  const blockH = css.slice(hell, ende(hell)), blockD = css.slice(dunkel, ende(dunkel));
  for (const v of ["--tx-titel", "--pille", "--pille-fg", "--nav-aus"]) {
    assert.ok(blockH.includes(v + ":"), v + " fehlt im hellen Block");
    assert.ok(blockD.includes(v + ":"), v + " fehlt im dunklen Block");
  }
  const wert = (b, v) => (b.match(new RegExp(v + ":\\s*(#[0-9a-fA-F]{3,8})")) || [])[1];
  assert.notStrictEqual(wert(blockH, "--tx-titel"), wert(blockD, "--tx-titel"), "Kartentitel in beiden Designs gleich");
  const hexLum = (h) => { h = h.replace("#", ""); if (h.length === 3) h = [...h].map((c) => c + c).join(""); const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  assert.ok(hexLum(wert(blockD, "--tx-titel")) > 0.5, "Kartentitel im dunklen Design nicht hell");
  assert.ok(hexLum(wert(blockH, "--tx-titel")) < 0.2, "Kartentitel im hellen Design nicht dunkel");
});

test("Version V9.99.83: CHANGELOG, offener Punkt, Dateiliste, Prüfliste", () => {
  assert.match(R("CHANGELOG.md"), /^# Änderungen\n\n[\s\S]*?## V9\.99\.83 · 14\.12\.2026 · Abschlusstest, Wiederholung 2/);
  assert.match(R("docs/offen-nach-v55.md"), /374\. \*\*V9\.99\.83 /);
  assert.ok(R("docs/anleitung/dateien.md").includes("V9.99.83 (Abschlusstest, Wiederholung 2"));
});

test("Version V9.99.64: Cache-Name, CHANGELOG, offener Punkt, Dateiliste, Prüfliste", () => {
  assert.match(R("CHANGELOG.md"), /^# Änderungen\n\n[\s\S]*?## V9\.99\.64 · 14\.12\.2026 · Abschlusstest/);
  assert.match(R("docs/offen-nach-v55.md"), /355\. \*\*V9\.99\.64 /);
  assert.ok(R("docs/anleitung/dateien.md").includes("V9.99.64"));
  assert.ok(R("CLAUDE.md").includes("tools/durchklick_abschluss.py") && R("CLAUDE.md").includes("tests/test_abschlusstest.cjs"));
});
