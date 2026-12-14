/* wissen-links-1.0 (V9.99.73) – Studienlinks im Wissen haben eine Tippfläche von mindestens 24 px (Befund F14 des Abschlusstests: «Seiler 2010» war 17 px hoch).
   Statisch: das CSS-Polster ist gross genug, der Link bleibt ein gewöhnlicher Inline-Link (sonst ändern sich Umbruch und Zeilenhöhe), der Abschnitt hält die CSS-Regeln
   (nur Variablen), Dokumentation und Werkzeuge sind nachgeführt. Das Verhalten im Browser (wirkliche Tippfläche, Kapitelhöhen) prüft tools/durchklick_wissen_links.py.
   Alle Werte sind erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const css = R("css/v6.css");
const start = css.indexOf("/* ---------- V9.99.73 wissen-links-1.0");
const block = start >= 0 ? css.slice(start) : "";
const regel = (sel) => { const m = block.match(new RegExp("(?:^|\\n)" + sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*\\{([^}]*)\\}")); return m ? m[1] : ""; };
const senkrecht = (decl) => { const m = decl.match(/padding:\s*(\d+(?:\.\d+)?)px\s+\d+(?:\.\d+)?(?:px)?\b/); return m ? parseFloat(m[1]) : 0; };

test("Kurzzitate: senkrechtes Polster macht aus 17 px Textkasten mindestens 24 px Tippfläche, Link bleibt inline", () => {
  const d = regel("a.ws-zit");
  assert.ok(d, "Regel a.ws-zit im Abschnitt V9.99.73 vorhanden");
  const p = senkrecht(d);
  assert.ok(17 + 2 * p >= 24, "17 px + 2 × Polster ≥ 24, Polster = " + p);
  assert.ok(p <= 8, "Polster nicht grösser als nötig (überdeckt sonst die Nachbarzeilen)");
  assert.doesNotMatch(d, /display\s*:/, "kein display-Wechsel: sonst ändern sich Umbruch und Zeilenhöhe (inline-block lässt Zeilen anders umbrechen)");
  assert.doesNotMatch(d, /margin/, "kein Aussenabstand");
});

test("Quellenliste: Polster macht jede Zeile mindestens 24 px antippbar", () => {
  const d = regel(".ws-ql a");
  assert.ok(d, "Regel .ws-ql a vorhanden");
  assert.ok(15 + 2 * senkrecht(d) >= 24, "13-px-Text (Kasten ca. 15 px) + 2 × Polster ≥ 24");
});

test("Abschnitt hält die CSS-Regeln: nur Variablen, keine Festfarben, rgba, color-mix, inset", () => {
  assert.ok(block.length > 0);
  assert.doesNotMatch(block, /#[0-9a-fA-F]{3,8}\b/);
  assert.doesNotMatch(block, /rgba\(|color-mix|[;{]\s*inset:/);
});

test("Version, Anleitung und Werkzeuge sind nachgeführt", () => {
  assert.match(R("CHANGELOG.md"), /## V9\.99\.73 · 14\.12\.2026 · Wissen: Studienlinks tippbar \(wissen-links-1\.0\)/);
  assert.match(R("docs/offen-nach-v55.md"), /\n365\. \*\*V9\.99\.73 Wissen: Studienlinks tippbar/);
  assert.match(R("docs/anleitung/dateien.md"), /\*\*V9\.99\.73 \(Wissen: Studienlinks tippbar; wissen-links-1\.0\)/);
  const claude = R("CLAUDE.md");
  assert.match(claude, /node --test tests\/test_wissen_links\.cjs/);
  assert.match(claude, /tools\/durchklick_wissen_links\.py/);
  assert.ok(fs.existsSync(path.join(__dirname, "..", "tools", "durchklick_wissen_links.py")));
  // das Wissen-Blatt führt weiter genau die Kurzzitat-Links aus V9.99.59
  const ui = R("js/v64-ui.js");
  assert.match(ui, /<a class="ws-zit" href="\$\{esc\(W\.link\("seiler2010"\)\)\}" target="_blank" rel="noopener">Seiler 2010<\/a>/);
});
