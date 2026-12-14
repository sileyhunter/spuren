/* V9.99.55 – Karte einfacher (karte-einfach-2.0): Ebenen-Blatt mit drei Reitern, Einklapp-Felder, einheitliche Felder, Garmin-Hilfetext,
   GPX-Datei aus aufgezeichneten Routen (Dreieich, OpenStreetMap-Testausschnitt aus dem BRouter-Repository). Das Verhalten im Browser prüft tools/durchklick_karte.py. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const RT = require("../js/route.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const HTML = R("index.html");
const blatt = () => HTML.slice(HTML.indexOf('<div class="layers" id="layers" hidden>'), HTML.indexOf('<div class="unten" id="unten"'));
const pane = (b, id) => { const i = b.indexOf(`id="${id}"`); const j = ["lp-karte", "lp-spuren", "lp-ebenen"].map((x) => b.indexOf(`id="${x}"`)).filter((x) => x > i).sort((a, c) => a - c)[0]; return b.slice(i, j == null ? undefined : j); };

test("Ebenen-Blatt: Reiterleiste Karte · Spuren · Ebenen, drei Bereiche in dieser Reihenfolge", () => {
  const b = blatt();
  const tabs = b.slice(b.indexOf('id="lay-tabs"'), b.indexOf('id="lp-karte"'));
  assert.deepEqual([...tabs.matchAll(/data-lt="([a-z]+)"/g)].map((m) => m[1]), ["karte", "spuren", "ebenen"]);
  assert.match(tabs, /role="tablist"/);
  assert.equal([...tabs.matchAll(/role="tab"/g)].length, 3);
  assert.equal((tabs.match(/aria-selected="true"/g) || []).length, 1, "genau ein Reiter gewählt");
  const p = [...b.matchAll(/class="lay-pane" id="(lp-[a-z]+)"/g)].map((m) => m[1]);
  assert.deepEqual(p, ["lp-karte", "lp-spuren", "lp-ebenen"]);
  assert.doesNotMatch(b.slice(b.indexOf('id="lp-karte"') - 20, b.indexOf('id="lp-karte"') + 140), /hidden>/, "der erste Bereich ist offen");
  assert.match(b, /id="lp-spuren"[^>]*hidden>/);
  assert.match(b, /id="lp-ebenen"[^>]*hidden>/);
});

test("Ebenen-Blatt: jede Kachel liegt im richtigen Reiter, nichts ging verloren", () => {
  const b = blatt();
  const karte = pane(b, "lp-karte"), spuren = pane(b, "lp-spuren"), ebenen = pane(b, "lp-ebenen");
  assert.equal([...karte.matchAll(/data-base="/g)].length, 12, "zwölf Kartentypen im Reiter Karte");
  assert.match(karte, /id="lay-ausland"/);
  assert.deepEqual([...spuren.matchAll(/data-heat="([a-z0-9]+)"/g)].map((m) => m[1]), ["alle", "jahr", "4w", "sport"]);
  assert.deepEqual([...spuren.matchAll(/data-look="([a-z]+)"/g)].map((m) => m[1]), ["klar", "feuer"]);
  assert.deepEqual([...ebenen.matchAll(/data-vorlage="([a-z]+)"/g)].map((m) => m[1]), ["keine", "skitour", "wandern", "rad", "jagd"]);
  for (const id of ["btn-wind", "lay-punkte", "lay-mehr", "btn-3d"]) assert.ok(ebenen.includes(`id="${id}"`), id + " im Reiter Ebenen");
  assert.match(ebenen, /data-pt="jagd"/);
  assert.match(ebenen, /data-ov="hang30"/);
  assert.equal([...ebenen.matchAll(/data-ov="/g)].length, 13, "13 Zusatzebenen (inkl. Hangneigung)");
  assert.ok(!/data-base=|data-vorlage=|data-ov=|data-pt=/.test(spuren), "keine fremden Kacheln im Reiter Spuren");
});

test("Deckkraft ist ein Einklapp-Feld (zu), die Liste lay-aktiv bleibt darin; Quellen bleiben unten", () => {
  const b = blatt();
  const d = b.slice(b.indexOf('id="lay-deck"'), b.indexOf('id="lay-msg"'));
  assert.match(b, /<details class="lay-deck" id="lay-deck">\s*<summary class="lay-h">Deckkraft<\/summary>/);
  assert.ok(d.includes('id="lay-aktiv"'));
  assert.ok(b.indexOf('id="lay-msg"') < b.indexOf('id="lay-quellen"'));
});

test("Reiter-Umschaltung: Funktion vorhanden, wirkt auf Reiter und Bereiche, meldet sich beim Öffnen des Blatts nicht ab", () => {
  assert.match(HTML, /function ebenenReiter\(t\) \{[\s\S]*?aria-selected[\s\S]*?\.lay-pane[\s\S]*?\.hidden = p\.id !== "lp-" \+ ok/);
  assert.match(HTML, /window\.ebenenReiter = ebenenReiter;/);
  assert.match(HTML, /#lay-tabs \[data-lt\]"\)\.forEach\(\(b\) => b\.addEventListener\("click", \(\) => ebenenReiter\(b\.dataset\.lt\)\)\)/);
});

test("Gespeichert → Punkte: GPX-Import und -Export im Einklapp-Feld, Ids unverändert; Routen mit eigenem Knopf", () => {
  const i = HTML.indexOf('id="dp-punkte"'), j = HTML.indexOf('id="dp-routen"');
  const punkte = HTML.slice(i, j), routen = HTML.slice(j, HTML.indexOf("</aside>", j));
  assert.match(punkte, /<details class="gpx-mehr" id="gpx-mehr">\s*<summary>GPX laden und sichern<\/summary>/);
  const det = punkte.slice(punkte.indexOf('id="gpx-mehr"'), punkte.indexOf("</details>", punkte.indexOf('id="gpx-mehr"')));
  for (const id of ["p-imp-cat", "gpx-in", "p-export", "imp-msg"]) assert.ok(det.includes(`id="${id}"`), id + " im Einklapp-Feld");
  for (const id of ["p-add", "p-search", "p-cats", "p-list"]) assert.ok(punkte.includes(`id="${id}"`) && !det.includes(`id="${id}"`), id + " ausserhalb des Felds");
  assert.ok(punkte.indexOf('id="p-add"') < punkte.indexOf('id="gpx-mehr"') && punkte.indexOf('id="gpx-mehr"') < punkte.indexOf('id="p-search"'), "Reihenfolge: Punkt setzen, GPX-Feld, Suche");
  assert.match(routen, /id="r-gpx-laden"/);
  assert.match(HTML, /getElementById\("r-gpx-laden"\)\.addEventListener\("click", \(\) => \{ datenTab\("punkte"\)/);
  assert.match(HTML, /getElementById\("gpx-mehr"\)\.open = true;/, "nach dem Import klappt das Feld mit der Meldung auf");
});

test("CSS: Block V9.99.55 – Reiter, Pillen-Felder, Einklapp-Felder; ohne Farbwerte und ohne verbotene Muster", () => {
  const css = R("css/v6.css"), i = css.indexOf("V9.99.55 karte-einfach-2.0");
  assert.ok(i > 0, "Block vorhanden");
  const b = css.slice(i);
  assert.match(b, /\.lay-tabs button\[aria-selected="true"\]/);
  assert.match(b, /\.lay-pane\[hidden\] \{ display: none; \}/);
  assert.match(b, /#view-karte input\[type=search\][^{]*#view-karte select \{[^}]*border-radius: 999px/);
  assert.match(b, /\.lay-tabs button \{[^}]*min-height: 44px/);
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(b), "keine Hex-Farben");
  assert.ok(!/rgba?\(/.test(b), "keine festen Farben");
  assert.ok(!/inset/.test(b), "kein inset");
  assert.ok(!/color-mix/.test(b), "kein color-mix");
});

test("Garmin-Hilfetext: zuerst Teilen → Connect, danach der Umweg über die Dateien-App", () => {
  const s = R("js/routen-ui.js"), i = s.indexOf('id="rp-garmin"'), t = s.slice(i, s.indexOf("SG.UPLOAD_MOEGLICH", i));
  assert.ok(t.indexOf("«Teilen» tippen") > 0 && t.indexOf("«Teilen» tippen") < t.indexOf("«GPX herunterladen»"), "Teilen steht vor dem Umweg");
  assert.match(t, /Streckentyp wählen/);
  assert.match(t, /«An Gerät senden»/);
});

test("GPX aus aufgezeichneten Routen: wohlgeformt, Höhe je Trackpunkt, Wegpunkte, Maskierung", () => {
  const FX = path.join(__dirname, "fixtures");
  for (const n of ["brouter_dreieich_rennrad_hin", "brouter_dreieich_runde", "brouter_dreieich_gravel", "brouter_dreieich_mtb", "brouter_dreieich_wandern"]) {
    const fx = JSON.parse(fs.readFileSync(path.join(FX, n + ".json"), "utf8"));
    const r = RT.buildRoute(fx.antworten.map(RT.parseBRouter), fx.punkte, { sport: fx.sport, engine: fx.engine });
    const g = RT.gpx(r, "Prüf Ü & <x> \"q\"", ["Start Ä", "Ziel"]);
    assert.match(g, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<gpx version="1\.1" creator="Ironman Notebook" xmlns="http:\/\/www\.topografix\.com\/GPX\/1\/1">/);
    assert.ok(g.endsWith("</gpx>\n"));
    const trk = (g.match(/<trkpt /g) || []).length;
    assert.equal(trk, r.lon.length, n + ": ein Trackpunkt je Punkt der Linie");
    assert.equal((g.match(/<ele>/g) || []).length, trk, n + ": eine Höhe je Trackpunkt");
    assert.equal((g.match(/<wpt /g) || []).length, r.vias.length, n + ": ein Wegpunkt je Routenpunkt");
    const offen = (g.match(/<(?!\/|\?)[a-zA-Z]+/g) || []).length, zu = (g.match(/<\/[a-zA-Z]+>/g) || []).length;
    assert.equal(offen, zu, n + ": jedes Element wird geschlossen");
    assert.ok(g.includes("Prüf Ü &amp; &lt;x&gt; &quot;q&quot;"), n + ": Name maskiert");
    assert.ok(!/&(?!amp;|lt;|gt;|quot;)/.test(g), n + ": kein rohes &");
    assert.ok(!/<time>/.test(g), n + ": keine Zeit an den Trackpunkten (bleibt eine Strecke, kein Aufzeichnung)");
    const lat = [...g.matchAll(/<trkpt lat="(-?[0-9.]+)" lon="(-?[0-9.]+)"/g)].map((m) => [+m[1], +m[2]]);
    assert.ok(lat.every(([la, lo]) => la > -90 && la < 90 && lo > -180 && lo < 180), n + ": Koordinaten im Bereich");
    assert.ok(g.length < 100000, n + ": Datei klein genug fürs Teilen");
  }
});

test("Cache-Name und Doku nennen karte-einfach-2.0", () => {
  assert.match(R("sw.js"), /const CACHE = "notebook-v99955-karte-einfach-2026-12-13"|const CACHE = "notebook-v99956-plan-qualitaet-2026-12-13"|const CACHE = "notebook-v99957-status-blatt-2026-12-13"|const CACHE = "notebook-v99958-kalender-karten-2026-12-13"|const CACHE = "notebook-v99959-planvergleich-2026-12-13"|const CACHE = "notebook-v99960-einheit-planen-2026-12-13"|const CACHE = "notebook-v99961-technik-2026-12-14"|const CACHE = "notebook-v99962-trainingsdaten-2026-12-14"|const CACHE = "notebook-v999(?:63-plan|64-abschluss|65-karte-bedienung|66-checkin|67-zahlen|68-monitoring|69-planer-reiter|70-analyse|71-karte-skitour-text|72-effizienz|73-wissen-links|74-karte-zaehlung)-2026-12-14"/);
  assert.match(R("CHANGELOG.md"), /## V9\.99\.55 .*karte-einfach-2\.0/);
  assert.match(R("docs/offen-nach-v55.md"), /346\. \*\*V9\.99\.55 .*karte-einfach-2\.0/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.99\.55 .*karte-einfach-2\.0/);
  assert.match(R("docs/anleitung/karte-routen.md"), /Ebenen-Blatt \(V9\.99\.55, karte-einfach-2\.0\)/);
  assert.ok(R("demo.html").includes('id="lay-tabs"'), "demo.html neu erzeugt (python3 -I tools/make_demo.py)");
});
