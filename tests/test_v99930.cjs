// Abnahmetests V9.99.30 (anpassung-bild-1.0, garmin-sofort-1.0): Silas 11.12.2026: «das so einrichten, dass es direkt an Garmin geht und nicht erst in einer Stunde» und
// «mit weniger Text und grafisch lösen, wie bei enduco, wenn ein Training vertauscht oder geändert wird». Alle Werte erfunden. Aufruf: node --test tests/test_v99930.cjs
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const V64 = require("../js/v64.js");
const V66 = require("../js/v66.js");
const V83 = require("../js/v83.js");
const EG = require("../js/eingang.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const SA = "2026-11-21";
const SK = {
  rad_w: [{ z: "Z1", von: null, bis: 150 }, { z: "Z2", von: 150, bis: 190 }, { z: "Z3", von: 190, bis: 230 }, { z: "Z4", von: 230, bis: 245 }, { z: "Z5", von: 245, bis: null }],
  rad_hf: [{ z: "Z1", von: null, bis: 120 }, { z: "Z2", von: 120, bis: 135 }, { z: "Z3", von: 135, bis: 150 }, { z: "Z4", von: 150, bis: 160 }, { z: "Z5", von: 160, bis: null }],
};

/* ---------- Beschreibung trägt die Felder für die Grafik ---------- */
const U = V66.einheit({ uid: "u1", vorlage: "rad_lang", dauer: 210, quelle: "vorschlag" }, {});
const T = [{ date: SA, einheiten: [Object.assign({}, U, { uid: "u1", vorlage: "rad_lang", quelle: "vorschlag" })], plan: [], phase: "Grundlage" }];

test("Dauer: Neu und Vorher gehören zusammen (k), tragen Sportart, Name, Minuten und die Einheit fürs Profil-Bild", () => {
  const d = V83.beschreibe({ aktionen: [{ art: "dauer", date: SA, uid: "u1", dauer: 150 }] }, T, SK);
  assert.deepEqual(d.map((x) => x.was), ["Neu", "Vorher"]);
  assert.ok(d.every((x) => x.k === 0 && x.aktion === "dauer" && x.sport === "rad" && typeof x.name === "string" && !/[«»]/.test(x.name)), JSON.stringify(d.map((x) => [x.k, x.aktion, x.sport, x.name])));
  assert.equal(d[0].min, 150); assert.equal(d[1].min, 210);
  assert.ok(Array.isArray(d[0].e.teile) && d[0].e.teile.length > 0, "Einheit mit Abschnitten für das Profil");
});

test("zwei Aktionen: je eine eigene Nummer k; Verschieben trägt den Zieltag (nach)", () => {
  const d = V83.beschreibe({ aktionen: [{ art: "verschieben", date: SA, uid: "u1", nach: "2026-11-22" }, { art: "entfernen", date: SA, uid: "u1" }] }, T, SK);
  assert.deepEqual(d.map((x) => [x.was, x.k]), [["Verschoben", 0], ["Entfällt", 1]]);
  assert.equal(d[0].nach, "2026-11-22"); assert.equal(d[1].nach, null);
});

test("Entscheid und Anzeige-Text: keine NaN/undefined in den Namen", () => {
  const d = V83.beschreibe({ aktionen: [{ art: "dauer", date: SA, uid: "u1", dauer: 120 }] }, T, SK);
  assert.ok(!/NaN|undefined/.test(JSON.stringify(d.map((x) => [x.name, x.min, x.titel]))));
});

/* ---------- Oberfläche ---------- */
test("Karte: Zeilen mit Symbol, Titel, Tag, Dauer und Profil-Bild; Getauscht, Geändert, Hinzugefügt, Entfällt; die zweite Option hinter «Oder»", () => {
  const ui = R("js/v83-ui.js");
  for (const w of ["function bildHTML", "function zeileHTML", "profilSVG", "sportIcon", "co-gruen", '"Getauscht"', '"Geändert"', '"Hinzugefügt"', '"Entfällt"', "co-tz", "<details class=\"co-oder\">"]) assert.ok(ui.includes(w), w);
  assert.ok(/<s>\$\{esc\(b\.name\)\}<\/s>/.test(ui), "alte Einheit durchgestrichen");
  assert.ok(/data-co="an"[^`]*data-o="0"/.test(ui) && /data-o="1"/.test(ui) && /data-co="ab"/.test(ui), "Knöpfe Annehmen, Ablehnen und die zweite Option");
  assert.ok(!ui.includes("detailHTML"), "die alte Textliste ist weg");
  const css = R("css/v6.css");
  for (const k of [".co-bild", ".co-z", ".co-zb", ".co-gruen", ".co-oder"]) assert.ok(css.includes(k), k);
});

test("Texte: kurz – ein Satz Grund, kein Fliesstext je Option mehr", () => {
  const f = R("js/v83-ui.js"), i = f.indexOf("function vorschlagHTML");
  const k = f.slice(i, i + 1600);
  assert.ok(/co-grund/.test(k) && /bildHTML\(p, o1\)/.test(k));
  assert.ok(!/co-opt co-alt/.test(k));
});

/* ---------- Garmin sofort: mit V9.99.32 wieder ausgebaut (Silas 11.12.2026: «dann lassen wir das mit einer Stunde») ---------- */
test("Garmin sofort ist ausgebaut: kein Ereignis, kein Schalter, kein Ablauf; die Karte sagt «beim nächsten Update (:15)»", () => {
  const e = R("js/eingang.js"), ui = R("js/v83-ui.js"), v59 = R("js/v59.js");
  assert.ok(!/sofortAn|sofortSetzen|sofortAnfrage|garmin-heute/.test(e + ui + v59), "keine Reste");
  assert.ok(!fs.existsSync(path.join(__dirname, "..", ".github/workflows/garmin-sofort.yml")));
  const i = ui.indexOf("async function garminHeute"), f = ui.slice(i, i + 900);
  assert.ok(/wird mit dem nächsten Update ersetzt \(:15\)/.test(f));
  assert.ok(/beim nächsten Update \(:15\) ersetzt/.test(ui));
});

test("Doku: CHANGELOG nennt V9.99.30 (Karte als Bild) und den Ausbau von «Garmin sofort»", () => {
  const c = R("CHANGELOG.md");
  assert.ok(/V9\.99\.30/.test(c) && /anpassung-bild-1\.0/.test(c) && /garmin-sofort-1\.0/.test(c) && /ausgebaut/.test(c));
});

test("sw.js: Cache-Name V9.99.30", () => { assert.match(R("sw.js"), /notebook-v99(?:930-coach-bild-2026-12-10|931-intensitaet-2026-12-11|932-ergebnis-bild-2026-12-11|933-laktat-2026-12-11|934-zyklus-mind-2026-12-11|935-umbruch-2026-12-11|936-erholung-2026-12-11|937-phasenblatt-2026-12-11|938-entwicklung-2026-12-11|939-planunter-2026-12-11|940-umfang-2026-12-11|941-heute-enduco-2026-12-11|942-reaktionen-ausdauer-2026-12-11|943-analyse-grafik-2026-12-12|944-profil-liste-2026-12-12|945-profil-blaetter-2026-12-12|946-rennen-schritte-2026-12-12|947-optionen-heute-2026-12-12|948-historie-2026-12-12|949-rennen-schwimmen-2026-12-12|950-laktat-karte-2026-12-12|951-bestleistungen-2026-12-12|952-schrift-enduco-2026-12-13|953-koerper-2026-12-13|954-tagebuch-2026-12-13|955-karte-einfach-2026-12-13|956-plan-qualitaet-2026-12-13|957-status-blatt-2026-12-13|958-kalender-karten-2026-12-13|959-planvergleich-2026-12-13|960-einheit-planen-2026-12-13|961-technik-2026-12-14|962-trainingsdaten-2026-12-14|963-plan-2026-12-14|964-abschluss-2026-12-14|965-karte-bedienung-2026-12-14|966-checkin-2026-12-14|967-zahlen-2026-12-14|968-monitoring|969-planer-reiter-2026-12-14|970-analyse-2026-12-14|971-karte-skitour-text-2026-12-14|972-effizienz-2026-12-14|973-wissen-links|974-karte-zaehlung-2026-12-14)/); });
test("Syntax aller geänderten Dateien", () => {
  for (const f of ["js/v83.js", "js/v83-ui.js", "js/eingang.js", "js/v59.js", "sw.js"]) execFileSync(process.execPath, ["--check", path.join(__dirname, "..", f)]);
});

test("Grund in der Karte: auf zwei Zeilen gekürzt, antippen zeigt ihn ganz", () => {
  const ui = R("js/v83-ui.js");
  const css = R("css/v6.css");
  assert.match(ui, /class="co-grund" tabindex="0" role="button"/);
  assert.match(ui, /const grundUm = /);
  assert.match(css, /\.co-grund \{[^}]*-webkit-line-clamp: 2/);
  assert.match(css, /\.co-grund\.offen \{/);
});
