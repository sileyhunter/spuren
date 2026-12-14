/* V9.46.0 (thunderforest-1.0): Thunderforest Outdoors als zweite Auslandskarte, nur mit eigenem Schlüssel – ohne Browser, erfundener Schlüssel */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const KE = require("../js/karte-ebenen.js");
const HTML = R("index.html");
const ERFUNDEN = "TESTSCHLUESSEL0123456789abcdefgh";      // erfunden, kein echter Schlüssel

test("Kennung und Karte: Thunderforest Outdoors, Region Ausland", () => {
  assert.equal(KE.TF_VERSION, "thunderforest-1.0");
  assert.deepEqual(KE.tfIds(), ["tf_out"]);
  const m = KE.TF[0];
  assert.equal(m.label, "Thunderforest Outdoors"); assert.equal(m.stil, "outdoors"); assert.equal(m.region, "ausland"); assert.equal(m.max, 22);
  assert.equal(KE.regionVon("tf_out"), "ausland"); assert.equal(KE.grund("tf_out").label, "Thunderforest Outdoors");
  assert.ok(KE.istTf("tf_out") && !KE.istTf("mapy_out") && !KE.istTf("ot"));
  assert.ok(KE.istMapy("mapy_out") && !KE.istMapy("tf_out"), "Mapy bleibt, wie es war");
  assert.deepEqual(KE.grundIdsAlle().slice(-3), ["mapy_out", "mapy_win", "tf_out"]);
});

test("Schlüssel: nur aus der Konfiguration, geprüft; ohne gültigen Schlüssel null", () => {
  assert.equal(KE.tfSchluessel({ thunderforest_key: ERFUNDEN }), ERFUNDEN);
  assert.equal(KE.tfSchluessel({ thunderforest_key: `  ${ERFUNDEN}  ` }), ERFUNDEN);
  for (const schlecht of [undefined, null, "", "kurz", "x".repeat(101), "mit leerzeichen und mehr als zwanzig", "a/b".repeat(10), 12345678901234567890, {}]) assert.equal(KE.tfSchluessel({ thunderforest_key: schlecht }), null, String(schlecht));
  assert.equal(KE.tfSchluessel(null), null); assert.equal(KE.tfSchluessel({}), null); assert.equal(KE.tfSchluessel({ mapy_key: ERFUNDEN }), null, "der Mapy-Schlüssel ist kein Thunderforest-Schlüssel");
  assert.equal(KE.mapySchluessel({ thunderforest_key: ERFUNDEN }), null, "und umgekehrt");
});

test("Ohne Schlüssel keine Quelle, keine Schicht, keine Anfrage", () => {
  for (const k of [null, undefined, ""]) { assert.deepEqual(KE.tfQuellen(k), {}); assert.deepEqual(KE.tfLayer(k), []); }
  assert.ok(!/thunderforest/i.test(JSON.stringify(KE.rasterQuellen())), "keine Thunderforest-Adresse in den festen Quellen");
  assert.ok(!/thunderforest/i.test(JSON.stringify(KE.mapyQuellen(ERFUNDEN))));
  assert.ok(!/api\.thunderforest\.com/.test(R("sw.js")), "der Service Worker kennt Thunderforest nicht und legt nie Kacheln davon ab");
});

test("Mit Schlüssel: Kachel-Adresse, Zoom, Quellenangabe, Schicht zuerst unsichtbar", () => {
  const q = KE.tfQuellen(ERFUNDEN).tf_out;
  assert.deepEqual(q.tiles, [`https://api.thunderforest.com/outdoors/{z}/{x}/{y}.png?apikey=${ERFUNDEN}`]);
  assert.equal(q.type, "raster"); assert.equal(q.tileSize, 256); assert.equal(q.maxzoom, 22);
  assert.match(q.attribution, /Maps © <a href="https:\/\/www\.thunderforest\.com"[^>]*>Thunderforest<\/a>, Data © <a href="https:\/\/www\.openstreetmap\.org\/copyright"[^>]*>OpenStreetMap contributors<\/a>/);
  assert.deepEqual(KE.tfLayer(ERFUNDEN), [{ id: "tf_out", type: "raster", source: "tf_out", layout: { visibility: "none" } }]);
  assert.equal(KE.tfTiles("outdoors", "a b").length, 1); assert.ok(KE.tfTiles("outdoors", "a b")[0].includes("apikey=a%20b"), "Schlüssel wird kodiert");
});

test("Quellenliste: Thunderforest mit Lizenz und Adresse, eigener Schlüssel genannt", () => {
  const q = KE.QUELLEN.find((x) => x.id === "thunderforest");
  assert.ok(q && q.name && q.wofuer && q.lizenz && /^https:\/\//.test(q.url));
  assert.ok(KE.QUELLEN.some((x) => x.id === KE.TF[0].quelle));
  assert.match(q.lizenz, /OpenStreetMap contributors/); assert.match(q.lizenz, /Hobby Project/);
});

test("Vorlagen im Ausland: Mapy zuerst, dann Thunderforest (nur mit Schlüssel), dann OpenTopoMap", () => {
  const ist = (o) => Object.assign({ grund: "luft", region: "ausland" }, o);
  assert.equal(KE.grundFuerAusland("wandern", ist({ mapy: true, tf: true })), "mapy_out");
  assert.equal(KE.grundFuerAusland("wandern", ist({ mapy: false, tf: true })), "tf_out");
  assert.equal(KE.grundFuerAusland("wandern", ist({ mapy: false, tf: false })), "ot");
  assert.equal(KE.grundFuerAusland("rad", ist({ mapy: false, tf: true })), "tf_out");
  assert.equal(KE.grundFuerAusland("jagd", ist({ mapy: false, tf: true })), "tf_out");
  assert.equal(KE.grundFuerAusland("wandern", ist({ grund: "tf_out", mapy: true, tf: true })), "tf_out", "eine gewählte Auslandskarte bleibt");
  assert.equal(KE.grundFuerAusland("wandern", ist({ grund: "tf_out", mapy: true, tf: false })), "mapy_out", "ohne Schlüssel bleibt Thunderforest nicht gewählt");
  assert.equal(KE.grundFuerAusland("skitour", ist({ mapy: false, tf: true })), "ot", "Skitour: Winterkarte von Mapy oder OpenTopoMap, nie Outdoors");
});

test("Seite: Schlüssel nur aus D.config, Quellen und Schichten nur mit Schlüssel, Kachel im Block «Ausland»", () => {
  assert.match(HTML, /const TF_KEY = KE\.tfSchluessel\(D\.config\);/);
  assert.match(HTML, /\.\.\.KE\.tfQuellen\(TF_KEY\),/); assert.match(HTML, /\.\.\.KE\.tfLayer\(TF_KEY\),/);
  const innen = HTML.slice(HTML.indexOf('id="lay-ausland"'), HTML.indexOf('<div class="lay-h">Sport-Karten</div>'));
  assert.deepEqual([...innen.matchAll(/data-base="([a-z_]+)"/g)].map((m) => m[1]), ["ot", "ignplan", "igntopo", "bmat", "mapy_out", "mapy_win", "tf_out"]);
  assert.match(HTML, /<span aria-hidden="true">· 7 Karten<\/span>/);
  assert.match(HTML, /\.kp-tfo \{ background-image: linear-gradient/, "Vorschau aus CSS, keine Bilder von Dritten");
  assert.match(HTML, /region: regionJetzt\(\), mapy: !!MAPY_KEY, tf: !!TF_KEY \}/);
});

test("Seite: ohne Schlüssel nur eine Meldung, mit Schlüssel läuft setBase wie bei Mapy; Hinweistext nennt Thunderforest", () => {
  const i0 = HTML.indexOf("async function setBase(b)"), f = HTML.slice(i0, i0 + 1400);
  assert.match(f, /if \(KE\.istTf\(b\) && !TF_KEY\) \{[^}]*Thunderforest braucht einen eigenen Schlüssel \(thunderforest\.com\)\. Er ist noch nicht eingetragen\.[^}]*return false;/);
  const h = HTML.slice(HTML.indexOf("function kartenHinweis(b)"), HTML.indexOf("async function setBase(b)"));
  assert.match(h, /TF_KEY && \(KE\.grund\(b\) \|\| \{\}\)\.region === "ausland" && !KE\.istTf\(b\)/);
  assert.match(h, /Thunderforest Outdoors ist eine zweite Topokarte für Europa\./);
});

test("Datenschutz: der Schlüssel steht nirgends im Klartext im Repository (nur erfundene Werte in Tests)", () => {
  for (const f of ["index.html", "demo.html", "js/karte-ebenen.js", "sw.js", "CHANGELOG.md", "docs/offen-nach-v55.md", "docs/anleitung/karte-routen.md"]) {
    assert.ok(!/thunderforest_key\s*[:=]\s*["'][A-Za-z0-9_-]{20,}["']/.test(R(f)), f);
    assert.ok(!/apikey=[A-Za-z0-9]{32}\b/.test(R(f)), f + ": keine fest eingetragene Kachel-Adresse mit Schlüssel");
  }
});

test("Service Worker: neuer Speichername; Dokumentation führt V9.46.0", () => {
  assert.match(R("sw.js"), /const CACHE = "notebook-v9(?:4(60-thunderforest|61-ringe-graf|70-alltag|80-route-speichern|90-stand-balken|91-stundentakt|92-stand-heute)|500-stufen|501-hoehe|510-wetter-reihe|520-tagesform|530-planer-fuss|540-lauf-gang|550-spuren-kacheln|560-wochenurteil|570-ringe-tippen|580-eigene-spuren|590-alltags-puls|591-ro-warnung|600-wetter-wind|610-zone-stufe|620-stufentest|630-text-diaet|640-tests-automatisch|650-planer-ruhig|660-start-schneller|670-lange-strecken|680-teilen-netz|690-lauftest-wende|700-werte-im-graf|710-nachher-in-aktivitaet|720-abstecher-weg|730-testumfeld|740-plan-layout|750-anpassung-leise|760-wiedereinstieg|770-coach-auto|780-wetter-plan|790-zeitformat-enduco|800-roboter|810-woche-start|820-quellen-schrift|830-bib-flaeche|850-einheit-roboter|860-plan-einheit|880-heute-schalter|883-brouter-bremse|884-bremse-watchdog|890-plan-anpassung|891-saison-danach|892-skitour-anschluss|900-trainingslager|901-profilbild|902-rennen|903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-/);
  assert.match(R("CHANGELOG.md"), /V9\.45\.0/); assert.match(R("docs/offen-nach-v55.md"), /V9\.45\.0/); assert.match(R("docs/anleitung/dateien.md"), /V9\.45\.0/);
  assert.match(R("CLAUDE.md"), /tests\/test_v9460\.cjs/);
});
