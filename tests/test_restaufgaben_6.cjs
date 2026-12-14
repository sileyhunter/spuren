/* V9.99.100 Etappe 6 «Schrift in rem und Massstab ×1,094 überall» (Silas 14.12.2026: «Schrift folgt der iOS-Textgrösse», «Massstab ×1,094 überall»).
   Teil 1 (textgroesse-1.0): jede Schriftgrösse steht in rem (Wurzel = 16 px mal --ts, --ts kommt aus der iOS-Textgrösse, nie unter 1), Teil 2 (massstab-430-2.0): derselbe zoom-Faktor wie
   bisher bei der Analyse jetzt für alle Ansichten und Blätter. Das Verhalten im Browser prüfen tools/durchklick_massstab.py und der Roboter. Alle Werte erfunden.
   Aufruf: node --test tests/test_restaufgaben_6.cjs */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const css = R("css/v6.css");
const idx = R("index.html");
const stil = idx.match(/<style>([\s\S]*?)<\/style>/)[1];
const ohneKomm = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "");

test("Schrift in rem: in css/v6.css und im Stilblock von index.html steht keine feste Schriftgrösse in px", () => {
  for (const [name, t] of [["css/v6.css", ohneKomm(css)], ["index.html (style)", ohneKomm(stil)]]) {
    const treffer = [...t.matchAll(/(?:^|[;{\s])font(?:-size)?\s*:[^;}]*?[0-9.]+px/g)].map((m) => m[0].trim()).filter((s) => s !== "font-size: calc(16px");   // die Wurzel (16 px mal --ts) ist die einzige Ausnahme
    assert.deepEqual(treffer, [], name + ": Schrift noch in px: " + treffer.slice(0, 5).join(" | "));
  }
});

test("Wurzel: html-Schrift = 16 px mal --ts, Textgrösse der Telefone wird nicht zusätzlich vergrössert", () => {
  assert.match(stil, /html \{ font-size: calc\(16px \* var\(--ts, 1\)\); -webkit-text-size-adjust: 100%; text-size-adjust: 100%; \}/);
  const wurzel = css.slice(css.indexOf(":root {"), css.indexOf("}", css.indexOf(":root {")));
  assert.match(wurzel, /--ts:\s*1;/);
});

test("Kopfskript textgroesse-1.0: liest -apple-system-body, nie unter 1 (iOS zoomt sonst in Eingabefelder), höchstens 3, setzt --ts und data-ts", () => {
  const m = idx.match(/<script>\/\* textgroesse-1\.0[\s\S]*?<\/script>/);
  assert.ok(m, "Kopfskript fehlt");
  const s = m[0];
  assert.match(s, /-apple-system-body/);
  assert.match(s, /CSS\.supports/);
  assert.match(s, /--ts/);
  assert.match(s, /data-ts/);
  assert.match(s, /pageshow/);
  assert.ok(idx.indexOf(m[0]) < idx.indexOf("fonts.googleapis.com"), "Skript muss vor den Schriften stehen");
  // das Skript selbst in einer Attrappe laufen lassen: Standard 17 px → 1, 34 px → 2 (data-ts «2»), 60 px → 3 (Obergrenze), 12 px → 1 (Untergrenze), ohne iOS-Schrift → 1
  const code = s.replace(/^<script>/, "").replace(/<\/script>$/, "");
  const lauf = (px, unterstuetzt = true) => {
    const stile = {}, attr = {};
    const wurzel = { style: { getPropertyValue: (k) => stile[k] || "", setProperty: (k, v) => { stile[k] = v; } }, setAttribute: (k, v) => { attr[k] = v; }, removeAttribute: (k) => { delete attr[k]; }, appendChild() {}, removeChild() {} };
    const dok = { documentElement: wurzel, hidden: false, createElement: () => ({ style: {}, textContent: "" }), addEventListener() {} };
    const win = { addEventListener() {}, CSS: { supports: () => unterstuetzt } };
    vm.runInNewContext(code, { window: win, document: dok, CSS: win.CSS, getComputedStyle: () => ({ fontSize: px + "px" }), parseFloat, Math, String });
    return { ts: stile["--ts"], ds: attr["data-ts"] };
  };
  assert.deepEqual(lauf(17), { ts: "1", ds: undefined });
  assert.deepEqual(lauf(12), { ts: "1", ds: undefined });
  assert.deepEqual(lauf(22), { ts: "1.294", ds: undefined });
  assert.deepEqual(lauf(23), { ts: "1.353", ds: "1" });
  assert.deepEqual(lauf(34), { ts: "2", ds: "2" });
  assert.deepEqual(lauf(60), { ts: "3", ds: "2" });
  assert.deepEqual(lauf(34, false), { ts: "1", ds: undefined });
});

test("data-ts: bei grosser Textgrösse brechen Kopf, Kacheln, Knöpfe und Zeilen um (gleiche Mittel wie bei Anzeigezoom), Stufe 2 mit kleinerem Titel", () => {
  const k = css.indexOf("V9.99.100 textgroesse-1.0");
  assert.ok(k > 0, "Abschnitt textgroesse-1.0 fehlt");
  const rest = css.slice(k), ende = rest.indexOf("/* ---------- V9.99.", 10);
  const b = ohneKomm(ende > 0 ? rest.slice(0, ende) : rest);
  assert.match(b, /html\[data-ts\] header\.top h1\.brand \{[^}]*white-space: normal/);
  assert.match(b, /html\[data-ts\] \.v6-kacheln \{[^}]*grid-template-columns: minmax\(0, ?1fr\)/);
  assert.match(b, /html\[data-ts="2"\] header\.top h1\.brand \{[^}]*font-size: \.?0?\.875rem/);
  assert.doesNotMatch(b, /color-mix|inset|#[0-9a-fA-F]{3,8}\b|rgba?\(/);
});

test("Zwei SVG-Ringtexte der Seite bleiben in px (SVG-Grösse ist fest, sie sollen nicht aus dem Ring wachsen)", () => {
  assert.match(idx, /font:700 36px/);
  assert.match(idx, /font:500 10\.5px/);
});

test("Massstab überall: Abschnitt massstab-430-2.0 setzt zoom für alle Ansichten ausser der Karte, den Kopf, die Karten-Bedienelemente und alle Blätter, nur auf dem Telefon, nur Variablen", () => {
  const k = css.indexOf("V9.99.100 massstab-430-2.0");
  assert.ok(k > 0, "Abschnitt fehlt");
  const rest = css.slice(k), ende = rest.indexOf("/* ---------- V9.99.", 10);
  const b = ohneKomm(ende > 0 ? rest.slice(0, ende) : rest);
  assert.doesNotMatch(b, /color-mix|inset|#[0-9a-fA-F]{3,8}\b|rgba?\(/);
  const m = b.match(/@media \(max-width: 700px\) \{([\s\S]*?)\n\}\n/);
  assert.ok(m, "Telefon-Block fehlt");
  const i = m[1];
  assert.match(i, /section\.view:not\(#view-karte\), header\.top \{ zoom: var\(--massstab\); \}/);
  assert.match(i, /#view-karte > \.panel, #view-karte \.map-wrap > :not\(#map\) \{ zoom: var\(--massstab\); \}/);
  assert.match(i, /\.v5-overlay > \.te-box > \*, \.v5-overlay > \.te-box::before \{ zoom: var\(--massstab\); \}/);
  assert.doesNotMatch(i, /\.te-box \{[^}]*zoom/, "der Blatt-Rahmen selbst wird nicht gezoomt");
  assert.doesNotMatch(i, /#map\s*\{[^}]*zoom/, "die Karte (MapLibre) bleibt unskaliert");
  assert.match(i, /\.v5-overlay > \.te-box \{ padding: calc\(12px \* var\(--massstab\)\) calc\(18px \* var\(--massstab\)\) calc\(16px \* var\(--massstab\) \+ var\(--sa-unten\)\); \}/);
});

test("vw/vh-Grössen unter zoom werden durch den Faktor geteilt (sonst wachsen sie doppelt)", () => {
  const k = css.indexOf("V9.99.100 massstab-430-2.0");
  const rest = css.slice(k), ende = rest.indexOf("/* ---------- V9.99.", 10);
  const b = ohneKomm(ende > 0 ? rest.slice(0, ende) : rest);
  assert.match(b, /\.v56-kacheln span \{ font-size: clamp\(0\.6125rem, calc\(2\.75vw \/ var\(--massstab\)\), 0\.65625rem\); \}/);
  assert.match(b, /\.v56-kacheln b \{ font-size: clamp\(0\.875rem, calc\(4\.3vw \/ var\(--massstab\)\), 1\.1875rem\); \}/);
  for (const sel of [".layers", ".idp", ".suche-liste", ".rp-qres"]) assert.ok(b.includes(sel + " { max-height: calc("), "Höhe nicht geteilt: " + sel);
});

test("Faktor je Breite unverändert: 1 bis 413 px, 1,05 ab 414 px, 1,094 ab 428 px", () => {
  assert.match(css, /@media \(min-width: 414px\) and \(max-width: 700px\) \{ :root \{ --massstab: 1\.05; \} \}/);
  assert.match(css, /@media \(min-width: 428px\) and \(max-width: 700px\) \{ :root \{ --massstab: 1\.094; \} \}/);
});
