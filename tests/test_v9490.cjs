/* V9.49.0: «Stand» der Daten (stand-1.0), Belastung 0–21 (belastung-21-1.0) und Hinweis «Neue Daten» – ohne Browser, alle Werte erfunden.
 * Geprüft: Alter und «ausgefallen»-Regel der Datenzeile, nächste Update-Zeit, Texte in der Ringe-Karte und auf «Heute» (Seite in nachgebauter Umgebung),
 * dass der Hinweis «Neue Daten» nur einen Kopfabruf macht und nie von selbst neu lädt, und die Update-Zeiten stimmen mit der Anleitung überein. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const FK = require("../js/formkurve.js");
const V55 = R("js/v55.js");
const D0 = { updated: "05.12.2026 07:04", updated_lauf: "Morgen-Update" };
const um = (h, m, tagImMonat) => new Date(2026, 11, tagImMonat || 5, h, m);

test("Kennung: stand-1.0 und belastung-21-1.0; die Rechnung bleibt ringe-1.2", () => {
  assert.equal(FK.VERSIONS.stand, "stand-1.0"); assert.equal(FK.VERSIONS.belastung_skala, "belastung-21-1.0"); assert.equal(FK.VERSIONS.ringe, "ringe-1.2");
});

test("Alter: Minuten seit dem Update; frisch, Stunden, gestern; ohne gültiges Datum nichts", () => {
  assert.equal(FK.standAlter(D0, um(7, 58)).min, 54);
  assert.equal(FK.standAlter(D0, um(7, 5)).min, 1);
  assert.equal(FK.alterText(0), "gerade eben"); assert.equal(FK.alterText(54), "vor 54 min"); assert.equal(FK.alterText(120), "vor 2 h"); assert.equal(FK.alterText(356), "vor 5 h 56 min"); assert.equal(FK.alterText(1500), "vor 1 Tg");
  assert.equal(FK.standAlter({}, um(8, 0)), null); assert.equal(FK.standAlter({ updated: "gestern" }, um(8, 0)), null); assert.equal(FK.standAlter(null, um(8, 0)), null);
  assert.equal(FK.standAlter({ updated: "05.12.2026 07:04" }, um(8, 0)).art, null, "ohne Art des Laufs: nur «Update»");
  assert.equal(FK.standAlter(D0, um(8, 0)).heute, true); assert.equal(FK.standAlter(D0, um(8, 0, 6)).heute, false);
});

test("«ausgefallen»: nur tagsüber (8–22 Uhr) und nach mehr als 2,5 Stunden; nachts ist das Alter normal", () => {
  assert.equal(FK.standAlter(D0, um(9, 34)).alt, false, "genau 2,5 h: noch nicht");
  assert.equal(FK.standAlter(D0, um(9, 35)).alt, true);
  assert.equal(FK.standAlter(D0, um(13, 0)).alt, true);
  assert.equal(FK.standAlter(D0, um(23, 30)).alt, false, "nach 22 Uhr");
  assert.equal(FK.standAlter(D0, um(3, 0, 6)).alt, false, "mitten in der Nacht");
  assert.equal(FK.standAlter(D0, um(7, 30, 6)).alt, false, "vor 8 Uhr");
});

test("offline-hinweis-1.0: ohne Netz steht «(offline)» statt «ein Update ist ausgefallen»; mit Netz wie bisher", () => {
  const alt = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  try {
    Object.defineProperty(globalThis, "navigator", { value: { onLine: false }, configurable: true, writable: true });
    const s = FK.standAlter(D0, um(13, 0));
    assert.equal(s.alt, false, "offline: keine Ausfallmeldung"); assert.equal(s.offline, true);
    assert.match(FK.standText(s, false), /^Daten: Morgen-Update 07:04 · vor 5 h 56 min \(offline\)$/);
    assert.doesNotMatch(FK.standText(s, true), /ausgefallen/);
    const frisch = FK.standAlter(D0, um(7, 58));
    assert.equal(frisch.offline, false, "offline, aber frisch: nichts zu melden"); assert.equal(FK.standText(frisch, false), "Daten: Morgen-Update 07:04 · vor 54 min");
    Object.defineProperty(globalThis, "navigator", { value: { onLine: true }, configurable: true, writable: true });
    const on = FK.standAlter(D0, um(13, 0));
    assert.equal(on.alt, true); assert.equal(on.offline, false); assert.match(FK.standText(on, false), /ein Update ist ausgefallen/);
  } finally { if (alt) Object.defineProperty(globalThis, "navigator", alt); else delete globalThis.navigator; }
});

test("Nächstes Update: die Zeiten der geplanten Läufe, nach 22:56 wieder der Morgen", () => {
  assert.deepEqual([...FK.UPDATE_ZEITEN], ["07:00", "08:15", "09:15", "10:15", "11:00", "11:15", "12:15", "13:15", "14:15", "15:15", "16:15", "17:15", "18:15", "19:15", "20:15", "21:15", "22:15", "22:56"]);
  assert.equal(FK.naechstesUpdate(um(7, 58)), "08:15"); assert.equal(FK.naechstesUpdate(um(9, 15)), "10:15"); assert.equal(FK.naechstesUpdate(um(10, 30)), "11:00"); assert.equal(FK.naechstesUpdate(um(11, 5)), "11:15"); assert.equal(FK.naechstesUpdate(um(11, 20)), "12:15"); assert.equal(FK.naechstesUpdate(um(22, 30)), "22:56");
  assert.equal(FK.naechstesUpdate(um(23, 30)), "07:00"); assert.equal(FK.naechstesUpdate(um(3, 0)), "07:00");
  const z = FK.UPDATE_ZEITEN.map((s) => s.split(":").map(Number)).map(([h, m]) => h * 60 + m);
  for (let i = 1; i < z.length; i++) if (z[i] <= 22 * 60 + 15) assert.ok(z[i] - z[i - 1] <= 75, "tagsüber nie mehr als gut eine Stunde Lücke");
});

test("Text: Art, Uhrzeit, Alter; an einem früheren Tag mit Datum; «nächstes ca.» nur auf Wunsch", () => {
  assert.equal(FK.standText(FK.standAlter(D0, um(7, 58)), true), "Daten: Morgen-Update 07:04 · vor 54 min · nächstes ca. 08:15");
  assert.equal(FK.standText(FK.standAlter(D0, um(7, 58)), false), "Daten: Morgen-Update 07:04 · vor 54 min");
  assert.match(FK.standText(FK.standAlter(D0, um(7, 1, 6)), false), /^Daten: Morgen-Update 05\.12\. 07:04 · vor 23 h 57 min$/);
  assert.match(FK.standText(FK.standAlter(D0, um(13, 0)), true), /ein Update ist ausgefallen/);
  assert.equal(FK.standText(null), "");
});

/* ---------- die Seite in nachgebauter Umgebung ---------- */
const LETZTER = "2026-12-05", START = FK.addDays(LETZTER, -69);
const days = Array.from({ length: 70 }, (_, i) => ({ date: FK.addDays(START, i), hrv: 88 + (i % 5), rhr: 44 + (i % 3), sleepScore: 78 + (i % 6), sleepH: 7 + (i % 4) / 10 }));
const activities = Array.from({ length: 35 }, (_, i) => ({ date: FK.addDays(START, 2 * i), sport: i % 2 ? "lauf" : "rad", dur: 3600, tss: 40 + (i % 5) * 10 }));
function umgebung(jetzt, D) {
  const els = {};
  const el = (id) => (els[id] = els[id] || { id, innerHTML: "", textContent: "", hidden: true, onclick: null, _btn: { onclick: null }, querySelectorAll() { return []; }, querySelector() { return this._btn; }, setAttribute() {} });
  class Jetzt extends Date { constructor(...a) { if (a.length) super(...a); else super(jetzt.getTime()); } static now() { return jetzt.getTime(); } }
  const win = { FK, ZEIT: { std: (h) => `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, "0")} h` }, APP: { showTab() {} } };
  const C = { D: Object.assign({ days, activities }, D), today: new Date(LETZTER + "T12:00:00Z"), iso: (d) => d.toISOString().slice(0, 10),
    css: (n) => ({ "--fg": "#eee", "--muted": "#999", "--f-display": "Barlow" }[n] || "#000"), fmt: (v, d) => Number(v).toFixed(d || 0), esc: (s) => String(s),
    dateCH: (iso) => iso.split("-").reverse().join("."), ringSVG: (f, c, big) => `<svg data-c="${c}">${big}</svg>`, chart: () => ({}) };
  const sandbox = { window: win, Date: Jetzt, document: { getElementById: el, documentElement: { getAttribute: () => "dark" } }, console, innerWidth: 390, addEventListener() {}, setTimeout, clearTimeout, location: {} };
  vm.createContext(sandbox); vm.runInContext(V55, sandbox, { filename: "v55.js" });
  return { V: win.V55, C, els };
}

test("Ringe-Karte: unter dem Datum die Zeile «Daten: …» mit nächstem Update; auf «Heute» ohne nächstes", () => {
  const u = umgebung(um(7, 58), D0); u.V.ringe(u.C); u.V.ringeHeute(u.C);
  assert.match(u.els["ringe-sub"].innerHTML, /Heute, 05\.12\.2026<br><span class="rg-stand" data-stand="1">Daten: Morgen-Update 07:04 · vor 54 min · nächstes ca\. 08:15<\/span>/);
  assert.match(u.els["heute-ringe"].innerHTML, /<div class="rg-standzeile"><span class="rg-stand" data-stand="0">Daten: Morgen-Update 07:04 · vor 54 min<\/span><\/div>/);
  assert.doesNotMatch(u.els["heute-ringe"].innerHTML, /<div class="sub">[^<]*<br>?[^<]*<span class="rg-stand/, "nicht im .sub: dort versteckt das ⓘ den Text (Silas sah die Zeile am 5.12. nicht)");
  assert.doesNotMatch(u.els["heute-ringe"].innerHTML, /nächstes/);
});

test("Ausgefallenes Update: Zeile in Warnfarbe; ohne «updated» keine Zeile (Demo)", () => {
  const u = umgebung(um(13, 0), D0); u.V.ringe(u.C);
  assert.match(u.els["ringe-sub"].innerHTML, /class="rg-stand alt"[^>]*>Daten: Morgen-Update 07:04 · vor 5 h 56 min – ein Update ist ausgefallen/);
  const d = umgebung(um(13, 0), {}); d.V.ringe(d.C);
  assert.doesNotMatch(d.els["ringe-sub"].innerHTML, /rg-stand/);
});

test("Fehlen die Morgenwerte von heute: Text sagt, was zu tun ist (Band synchronisieren), nicht mehr «in der Nacht»", () => {
  const ohneHeute = days.map((d) => (d.date === LETZTER ? { date: d.date } : d));
  const u = umgebung(um(7, 58), Object.assign({}, D0, { days: ohneHeute })); u.V.ringe(u.C);
  assert.match(u.els["ringe-sub"].innerHTML, /Stand 04\.12\.2026 – die Morgenwerte von heute fehlen noch \(Band mit der Garmin-App synchronisieren, das nächste Update holt sie\)/);
  assert.doesNotMatch(u.els["ringe-sub"].innerHTML, /in der Nacht/);
});

test("Belastung 0–21: Stufen und Skala (Darstellung, Rechnung bleibt)", () => {
  assert.equal(FK.STRAIN_MAX, 21);
  assert.deepEqual([9.9, 10, 13.9, 14, 17.9, 18, 21].map(FK.strainStufe), ["leicht", "mittel", "mittel", "hoch", "hoch", "maximal", "maximal"]);
  assert.equal(FK.strainStufe(null), null);
});

test("Hinweis «Neue Daten» (index.html): nur Kopfabruf, höchstens alle 3 Minuten, nie ein automatisches Neuladen, nicht in der Demo", () => {
  const h = R("index.html");
  assert.match(h, /id="neu-daten"[^>]*hidden/);
  // V9.99.89 (start-speicher-1.0): der Knopf ruft SPUREN_NEULADEN() – erst beim Server nachfragen, dann neu laden (nur auf Antippen)
  assert.match(h, /onclick="SPUREN_NEULADEN\(\)"/);
  assert.match(h, /method: "HEAD"/); assert.match(h, /Date\.now\(\) - letztePruefung > 180000/); assert.match(h, /window\.SPUREN_DEMO \|\| !geladeneMarke/);
  const stuecke = h.slice(h.indexOf("const neuePruefen"), h.indexOf("const derive = async"));
  // V9.90.1 tageswechsel-1.0: einzige Ausnahme – ein neuer Kalendertag lädt die Seite neu (nie wegen neuer Daten)
  assert.doesNotMatch(stuecke.replace(/window\.SPUREN_NEULADEN = async \(\) => \{[\s\S]*?\n  \};\n/, "").replace(/const tagGewechselt = [^\n]*\n/, ""), /location\.reload/, "kein automatisches Neuladen");
  assert.match(stuecke, /window\.SPUREN_NEULADEN = async \(\) => \{[\s\S]*?location\.reload\(\);\n  \};/, "Neuladen nur im Knopf");
  assert.match(h, /visibilitychange/);
});

test("Update-Zeiten stehen in der Anleitung (updates.md) wie in der Seite", () => {
  const md = R("docs/anleitung/updates.md");
  for (const z of ["08:15", "09:15", "10:15", "11:00", "12:15", "13:15", "14:15", "15:15", "16:15", "17:15", "18:15", "19:15", "20:15", "21:15", "22:15"]) assert.ok(md.includes(z), z + " in updates.md");
});

