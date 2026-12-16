/* V9.99.81 – Kalender: Tagesblatt kompakter wie enduco 028 (kalender-tagesblatt-1.0). Chat 3, Etappe C.
   Gerechnet wird nichts Neues; geändert sind nur Schriftgrössen, Abstände und die Breite des Profils in der Zeile.
   Alle Werte sind reine Stilwerte. Wirkung im Browser: tools/durchklick_kalender_karten.py (Tagesblatt-Prüfungen). */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const css = R("css/v6.css");
const k = css.indexOf("/* ---------- V9.99.81 kalender-tagesblatt-1.0");
const naechster = css.indexOf("\n/* ---------- V", k + 10);
const block = css.slice(k, naechster > 0 ? naechster : undefined);   // nur der eigene Abschnitt, spätere Abschnitte anderer Etappen zählen nicht mit

test("css/v6.css: Abschnitt V9.99.81 enthält nur Variablen (keine festen Farben, kein color-mix, kein inset, kein .sub)", () => {
  assert.ok(k > 0, "Abschnittskopf vorhanden");
  assert.equal(css.indexOf("/* ---------- V9.99.81 kalender-tagesblatt-1.0", k + 10), -1, "nur einmal");
  assert.doesNotMatch(block, /color-mix|inset|#[0-9a-fA-F]{3,8}\b|rgba?\(/);
  assert.doesNotMatch(block, /\.sub\b/);
});

test("Tagesblatt: Titel 18 px, Zahlen 22 px mit der Änderung in der Zeile, Beschriftung 10 px, Kachel enger", () => {
  assert.match(block, /\[data-art="tag"\] #v59-ov-h \{[^}]*font-size: 1.125rem/);
  assert.match(block, /\.mp-form4 > div b \{[^}]*font-size: 1.375rem/);
  assert.match(block, /\.mp-form4 > div b \.mp-dl \{[^}]*display: inline/);
  assert.match(block, /\.mp-form4 > div span \{[^}]*font-size: 0.625rem/);
  assert.match(block, /\.mp-form4 \{[^}]*padding: 12px 10px/);
});

test("Tagesblatt: Profil der Einheit hat feste Breite 108 px und Höhe 19 px (wie in der Wochenliste)", () => {
  assert.match(block, /\.tb-e \.k4-prof \{[^}]*width: 108px/);
  assert.match(block, /\.tb-e \.k4-prof svg \{[^}]*height: 19px/);
});

test("Tagesblatt: die Farben der Änderungen (grün/rot) und die Karte mit Verfügbarkeit bleiben unverändert (bewusst anders als enduco)", () => {
  assert.match(css, /\[data-art="tag"\] \.mp-form4 > div:nth-child\(1\) \.mp-dl \{ color: var\(--good\)/);
  assert.match(css, /\[data-art="tag"\] \.mp-form4 > div:nth-child\(2\) \.mp-dl \{ color: var\(--bad-t\)/);
  assert.match(R("js/v66-ui.js"), /data-tbvfmin/, "Verfügbarkeit im Tagesblatt bleibt");
});

test("Durchklick-Datei prüft das Tagesblatt-Layout", () => {
  const d = R("tools/durchklick_kalender_karten.py");
  assert.match(d, /Tagesblatt: Titel höchstens 18 px/);
  assert.match(d, /Profil der Einheit sichtbar/);
});
