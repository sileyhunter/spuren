/* V9.44.0 (K3: Ebenen-Blatt aus Kacheln, ebenen-kacheln-1.0; Grundkarten: Landeskarte s/w als Start, kein CARTO, grundkarten-sw-1.0) – ohne Browser, erfundene Werte */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const KE = require("../js/karte-ebenen.js");
const KH = require("../js/karte-heat.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const HTML = R("index.html");
const blatt = () => HTML.slice(HTML.indexOf('<div class="layers" id="layers" hidden>'), HTML.indexOf('<div class="unten" id="unten"'));

test("Kennungen im Modul", () => {
  assert.equal(KE.VERSIONEN.kacheln, "ebenen-kacheln-1.0");
  assert.equal(KE.VERSIONEN.grundkarten, "grundkarten-sw-1.0");
});

test("Grundkarte: «grau» heisst Landeskarte s/w und ist die Startkarte; Nacht bleibt erreichbar", () => {
  const g = KE.GRUND.find((x) => x.id === "grau");
  assert.equal(g.label, "Landeskarte s/w");
  assert.equal(g.region, "ch");
  assert.ok(KE.GRUND.some((x) => x.id === "nacht"), "Nacht bleibt in der Liste");
  assert.match(HTML, /base = "grau"/);
  assert.doesNotMatch(HTML, /let map = null, mapReady = false, mode = "heat", addMode = false, base = "nacht"/);
});

test("Kein CARTO mehr: keine Kachel-Adresse, keine Quelle, kein Layer mit Welt-Kacheln", () => {
  assert.doesNotMatch(HTML, /basemaps\.cartocdn\.com|cartocdn|carto\.com\/attributions/i);
  assert.ok(!KE.QUELLEN.some((q) => q.id === "carto"), "keine CARTO-Quelle mehr");
  assert.match(HTML, /\{ id: "weltDunkel", type: "background"/);
  assert.match(HTML, /\{ id: "weltHell", type: "background"/);
  assert.doesNotMatch(HTML, /id: "weltDunkel", type: "raster"/);
  const alle = JSON.stringify(KE.QUELLEN);
  assert.doesNotMatch(alle, /carto/i);
});

test("Nacht ist die Landeskarte s/w, abgedunkelt (keine eigene Kachelquelle)", () => {
  assert.match(HTML, /\{ id: "nacht", type: "raster", source: "grau"/);
  assert.match(HTML, /\{ id: "grau", type: "raster", source: "grau" \}/);
});

test("Kartentyp-Kacheln: alle Typen in einer Reihe, je ein Vorschaubild und ein Name, nichts ging verloren", () => {
  const b = blatt();
  const reihe = b.slice(b.indexOf('id="lay-base"'), b.indexOf('<div class="lay-pane" id="lp-spuren"'));
  const ids = [...reihe.matchAll(/data-base="([a-z_]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids, ["grau", "farbe", "nacht", "winter", "luft", "ot", "ignplan", "igntopo", "bmat", "mapy_out", "mapy_win", "tf_out"]);
  assert.equal([...reihe.matchAll(/class="kp kp-/g)].length, ids.length, "ein Vorschaubild je Kartentyp");
  assert.equal([...reihe.matchAll(/class="kn"/g)].length, ids.length, "ein Name je Kartentyp");
  for (const g of KE.GRUND) assert.ok(ids.includes(g.id), "fehlt als Kachel: " + g.id);
  assert.doesNotMatch(b, /id="lay-region"/, "kein Umschalter Schweiz/Ausland mehr");
});

test("Sport-Karten: Keine · Skitour · Wandern · Rad · Jagd, «Keine» zuerst und gewählt", () => {
  const b = blatt();
  const reihe = b.slice(b.indexOf('id="lay-vorlagen"'), b.indexOf('id="lay-punkte"'));
  const ids = [...reihe.matchAll(/data-vorlage="([a-z]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids, ["keine", "skitour", "wandern", "rad", "jagd"]);
  assert.match(reihe, /data-vorlage="keine" aria-pressed="true"/);
  assert.match(HTML, /if \(id === "keine"\)/);
});

test("Reihenfolge im Blatt (ab V9.99.55 drei Reiter): Kartentyp, Meine Spuren, Farben, Sport-Karten, Ebenen, Weitere Ebenen, Gelände, Deckkraft, Quellen", () => {
  const b = blatt();
  const pos = ["Kartentyp</div>", "Meine Spuren</div>", "Farben der Heatmap</div>", "Sport-Karten</div>", 'id="lay-punkte"', 'id="lay-mehr"', "Gelände</div>", "Deckkraft</summary>", 'id="lay-quellen"']
    .map((s) => b.indexOf(s));
  pos.forEach((p, i) => assert.ok(p >= 0, "fehlt Nr. " + i));
  for (let i = 1; i < pos.length; i++) assert.ok(pos[i] > pos[i - 1], "Reihenfolge bei Nr. " + i);
});

test("Weitere Ebenen bleiben alle erreichbar (aufklappbar) – 14 Ebenen plus Wind, Jagdposten und 3D", () => {
  const b = blatt();
  const mehr = b.slice(b.indexOf('id="lay-mehr"'), b.indexOf('<div class="lay-h">Gelände</div>'));
  const ov = [...mehr.matchAll(/data-ov="([a-z0-9_]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ov, ["wander", "velo", "mtb", "wanderland", "skitouren", "schneeschuh", "wrz", "jbg", "wsg_gr", "wmt_wander", "wmt_rad", "wmt_mtb"]);
  assert.match(b, /data-ov="hang30"/);
  assert.match(b, /id="btn-3d"/);
  assert.match(b, /id="btn-wind"/);
  assert.match(b, /data-pt="jagd"/);
  assert.match(b, /id="mode-heat"/);
  assert.match(b, /id="mode-sport"/);
});

test("Zahl am Ebenen-Knopf: Ebenen ohne Kartentyp und Spuren, Jagdposten zählt mit", () => {
  assert.match(HTML, /id="ebenen-zahl"/);
  assert.match(HTML, /st\.ebenen\.length \+ \(st\.jagd \? 1 : 0\)/);
});

test("Tippflächen und Lesbarkeit: Kacheln mindestens 44 px, Namen mit weichen Trennstrichen statt Umbruch mitten im Wort", () => {
  const css = HTML.slice(HTML.indexOf("/* V9.44.0 ebenen-kacheln-1.0 (K3)"), HTML.indexOf(".lay-mehr summary, .lay-quellen summary {"));
  assert.match(css, /\.ebk \{[^}]*flex: 0 0 74px/);
  assert.match(css, /\.ebk \{[^}]*min-height: 76px/);
  assert.match(css, /\.ebk-reihe \{[^}]*overflow-x: auto/);
  assert.match(css, /hyphens: manual/);
  assert.match(css, /\.ebk\[aria-pressed="true"\] \{[^}]*border-color: var\(--accent\)[^}]*background: none/);
  assert.match(blatt(), /Landes&shy;karte s\/w/);
  // Der Name im Fehlertext und in der Liste «Aktive Ebenen» enthält keine weichen Trennstriche
  assert.match(HTML, /replace\(\/\\u00ad\/g, ""\)/);
});

test("Vorschaubilder sind eigene CSS-Bilder: keine Fremdanfrage, keine Marken", () => {
  const css = HTML.slice(HTML.indexOf("/* V9.44.0 ebenen-kacheln-1.0 (K3)"), HTML.indexOf(".lay-mehr summary, .lay-quellen summary {"));
  assert.doesNotMatch(css, /url\(/i, "keine Bilddateien und keine Adressen");
  assert.doesNotMatch(css, /https?:\/\//i);
  assert.match(css, /\.kp \{/);
  for (const k of ["kp-grau", "kp-farbe", "kp-nacht", "kp-winter", "kp-luft", "kp-ot", "kp-keine", "kp-skitour", "kp-wandern", "kp-rad", "kp-jagd", "kp-heat", "kp-sport", "kp-wind", "kp-punkt", "kp-hang", "kp-3d", "kp-linie", "kp-schraffur"]) assert.ok(css.includes(k), "Vorschau fehlt: " + k);
  assert.doesNotMatch(blatt(), /strava|komoot/i);
});

test("Klassenname «ebk»: kein Zusammenstoss mit den Heute-Kacheln (.kachel in css/v6.css)", () => {
  const b = blatt();
  assert.doesNotMatch(b, /class="kachel/);
  assert.doesNotMatch(b, /class="kacheln/);
  assert.match(R("css/v6.css"), /\.kachel \{ display: flex;/);
});

test("Heatmap-Farben: auf der Landeskarte s/w (hell) gilt die dunklere Rampe, auf Nacht und Luftbild die helle", () => {
  assert.equal(KH.hellerGrund("grau"), true);
  assert.equal(KH.hellerGrund("nacht"), false);
  assert.equal(KH.hellerGrund("luft"), false);
  const hell = KH.paint("klar", KH.hellerGrund("grau"));
  const dunkel = KH.paint("klar", KH.hellerGrund("nacht"));
  assert.notDeepEqual(JSON.stringify(hell.core), JSON.stringify(dunkel.core));
});

test("V9.44.1: Kartentypen als Gitter mit den Überschriften «Schweiz» und «Ausland» – alle sichtbar, nichts hinter dem Rand versteckt", () => {
  const b = blatt();
  assert.match(b, /class="ebk-reihe ebk-gitter" id="lay-base"/);
  const reihe = b.slice(b.indexOf('id="lay-base"'), b.indexOf('<div class="lay-pane" id="lp-spuren"'));
  assert.match(reihe, /<div class="lay-h2" data-region="ch">Schweiz<\/div>/);
  assert.match(reihe, /<details class="ebk-ausland" id="lay-ausland">\s*<summary class="lay-h2" data-region="ausland">Ausland/);      // V9.44.2: zugeklappt, höchstens 10 Bedienelemente ohne Blättern
  assert.ok(reihe.indexOf('data-region="ch">Schweiz') < reihe.indexOf('data-base="grau"'), "Schweiz steht vor den Schweizer Karten");
  assert.ok(reihe.indexOf('data-region="ausland">Ausland') < reihe.indexOf('data-base="ot"'), "Ausland steht vor den Auslandskarten");
  assert.ok(reihe.indexOf('data-base="luft"') < reihe.indexOf('data-region="ausland">Ausland'), "Schweizer Karten stehen vor «Ausland»");
  const innen = reihe.slice(reihe.indexOf('id="lay-ausland"'));
  assert.deepEqual([...innen.matchAll(/data-base="([a-z_]+)"/g)].map((m) => m[1]), ["ot", "ignplan", "igntopo", "bmat", "mapy_out", "mapy_win", "tf_out"], "alle sieben Auslandskarten im aufklappbaren Block (V9.45.0: mit Thunderforest)");
  assert.doesNotMatch(reihe.slice(0, reihe.indexOf('id="lay-ausland"')), /data-region="ausland" aria-pressed/, "ausserhalb des Blocks keine Auslandskarte");
  const css = HTML.slice(HTML.indexOf("/* V9.44.0 ebenen-kacheln-1.0 (K3)"), HTML.indexOf(".lay-mehr summary, .lay-quellen summary {"));
  assert.match(css, /\.ebk-reihe\.ebk-gitter \{ display: grid; grid-template-columns: repeat\(auto-fill, minmax\(62px, 1fr\)\); overflow: visible/);
  // regionZeigen scrollt nichts mehr, sondern hebt die Region hervor
  const i0 = HTML.indexOf("function regionZeigen(r) {"), f = HTML.slice(i0, HTML.indexOf("/* V9.20.0 mapy-1.0", i0));
  assert.match(f, /reihe\.dataset\.region = r/);
  assert.match(f, /getElementById\("lay-ausland"\)[^;]*; if \(a && r === "ausland"\) a\.open = true/, "schaut die Karte ins Ausland, klappt «Ausland» von selbst auf");
  assert.doesNotMatch(f, /scrollLeft/);
});

test("V9.44.2: Wind-Fenster – «Kartenmitte» ist die Mitte des Bereichs über dem Fenster, nicht die Mitte der ganzen Karte (wind-mitte-frei-1.0)", () => {
  const i0 = HTML.indexOf("function windMitte() {"), f = HTML.slice(i0, HTML.indexOf("function windSatz()", i0));
  assert.match(f, /wind-mitte-frei-1\.0/);
  assert.match(f, /map\.unproject\(\[cr\.width \/ 2, frei \/ 2\]\)/, "Bildpunkt: waagrecht Mitte, senkrecht Mitte des freien Bereichs");
  assert.match(f, /frei = br\.top - cr\.top/, "frei = Oberkante des Fensters");
  assert.match(f, /typeof map\.unproject === "function"/, "ohne unproject bleibt es die Kartenmitte");
  assert.match(f, /mitte === "gps" && windPos/, "Mein Standort bleibt unverändert");
  assert.match(HTML, /new ResizeObserver\(\(\) => \{ if \(windOffen\(\) && windStand\(\)\.mitte === "karte"\) windZeichnen\(\); \}\)\.observe\(\$\("wind-blatt"\)\)/, "wird das Fenster höher oder niedriger, wandert der Mittelpunkt mit");
});

test("V9.44.3 grundkarten-leer-1.0: eine Grundkarte ist nie unsichtbar – Regler ab 30 %, gespeicherte 0 % gilt als Standard", () => {
  assert.equal(KE.VERSIONEN.leer, "grundkarten-leer-1.0");
  assert.equal(KE.OP_MIN_GRUND, 30);
  assert.equal(KE.opWert({ farbe: 0 }, "farbe"), 100, "früher gespeichert 0 % → Standard");
  assert.equal(KE.opWert({ ot: 20 }, "ot"), 100);
  assert.equal(KE.opWert({ farbe: 60 }, "farbe"), 60);
  assert.equal(KE.opWert({ velo: 0 }, "velo"), 0, "Überlagerungen dürfen bis 0 % (wie bisher)");
  assert.deepEqual(KE.opSetzen({}, "farbe", 10), {}, "unter 30 % wird bei Grundkarten nichts gespeichert");
  assert.deepEqual(KE.opSetzen({}, "farbe", 60), { farbe: 60 });
  assert.deepEqual(KE.opSetzen({}, "velo", 0), { velo: 0 });
  const h = KE.aktivHtml([{ key: "farbe", art: "grund", label: "Landeskarte", op: 100, aus: false }, { key: "velo", art: "ebene", label: "Veloland", op: 90, aus: true }]);
  assert.match(h, /min="30"[^>]*data-op="farbe"/);
  assert.match(h, /min="0"[^>]*data-op="velo"/);
});

test("V9.44.3: Karten eines einzelnen Landes sagen, dass sie ausserhalb leer sind (IGN Frankreich, basemap.at Österreich)", () => {
  const chur = [9.53, 46.85];
  for (const id of ["ignplan", "igntopo", "bmat"]) assert.match(KE.abdeckung(id, ...chur), new RegExp("deckt nur (Frankreich|Österreich) ab"), id);
  assert.equal(KE.abdeckung("ignplan", 2.35, 48.85), null, "Paris");
  assert.equal(KE.abdeckung("igntopo", 9.2, 42.0), null, "Korsika");
  assert.equal(KE.abdeckung("bmat", 16.37, 48.2), null, "Wien");
  assert.equal(KE.abdeckung("bmat", 9.9, 47.2), null, "Vorarlberg");
  assert.equal(KE.abdeckung("ot", ...chur), null, "OpenTopoMap deckt auch hier ab");
  assert.equal(KE.abdeckung("farbe", ...chur), null);
  assert.equal(KE.abdeckung("ignplan", NaN, 1), null);
  assert.match(HTML, /id="lay-base-msg" role="status" hidden/);
  assert.match(HTML, /kartenHinweis\(b\);\s*\n\s*return true;/, "setBase ruft den Hinweis auf");
  assert.match(HTML, /kartenFehler\[e\.sourceId\]/, "fehlende Kacheln werden je Quelle gezählt");
});

test("Service Worker: neuer Speichername und alle Module in der Hülle", () => {
  const sw = R("sw.js");
  assert.match(sw, /const CACHE = "notebook-v9(?:4(4[0-6]|50|6[01]|70|80|90|91|92)-(ebenen-kacheln|ebenen-gitter|wind-mitte|grundkarten-leer|route-loeschen|wind-unten|ringe-whoop|trainingseffekt|thunderforest|ringe-graf|alltag|route-speichern|stand-balken|stundentakt|stand-heute)|500-stufen|501-hoehe|510-wetter-reihe|520-tagesform|530-planer-fuss|540-lauf-gang|550-spuren-kacheln|560-wochenurteil|570-ringe-tippen|580-eigene-spuren|590-alltags-puls|591-ro-warnung|600-wetter-wind|610-zone-stufe|620-stufentest|630-text-diaet|640-tests-automatisch|650-planer-ruhig|660-start-schneller|670-lange-strecken|680-teilen-netz|690-lauftest-wende|700-werte-im-graf|710-nachher-in-aktivitaet|720-abstecher-weg|730-testumfeld|740-plan-layout|750-anpassung-leise|760-wiedereinstieg|770-coach-auto|780-wetter-plan|790-zeitformat-enduco|800-roboter|810-woche-start|820-quellen-schrift|830-bib-flaeche|850-einheit-roboter|860-plan-einheit|880-heute-schalter|883-brouter-bremse|884-bremse-watchdog|890-plan-anpassung|891-saison-danach|892-skitour-anschluss|900-trainingslager|901-profilbild|902-rennen|903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-/);
  for (const f of ["js/karte-ebenen.js", "js/karte-heat.js", "js/karte-filter.js"]) assert.ok(sw.includes(`"${f}"`), "fehlt in sw.js: " + f);
});

test("Dokumentation: CHANGELOG, Prüfliste und Dateiübersicht kennen V9.44.0", () => {
  assert.match(R("CHANGELOG.md"), /V9\.44\.0/);
  assert.match(R("docs/offen-nach-v55.md"), /V9\.44\.0/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.44\.0/);
  assert.match(R("CLAUDE.md"), /tests\/test_v9440\.cjs/);
});
