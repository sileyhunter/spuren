/* V9.44.4 (route-loeschen-1.0): Eine gespeicherte Route lässt sich wirklich löschen – ⋯-Menü im Planer, Liste unter «Gespeichert», Planer wird mitgeleert – ohne Browser, erfundene Werte */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const PS = require("../js/planer-schlank.js");
const HTML = R("index.html"), UI = R("js/routen-ui.js");

test("Kennung und Menüeintrag", () => {
  assert.equal(PS.LOESCHEN, "route-loeschen-1.0");
  assert.deepEqual(PS.MENUE.slice(-2).map((m) => m.id), ["rp-new", "rp-del"]);
  assert.equal(PS.MENUE.find((m) => m.id === "rp-del").text, "Gespeicherte Route löschen");
  assert.match(UI, /id="rp-del" hidden/, "ohne gespeicherte Route bleibt der Eintrag verborgen");
});

test("Planer: zwei Tipps (Rückfrage), das Menü bleibt beim ersten offen, Eintrag nur mit gespeicherter Route", () => {
  assert.match(UI, /\$\("rp-del"\)\.onclick = \(\) => \{[\s\S]*?if \(!ST\.editId\) \{ b\.hidden = true; return; \}[\s\S]*?Wirklich löschen\?[\s\S]*?C\.routes\.del\(ST\.editId\)/);
  assert.match(UI, /e\.target\.closest\("#rp-del"\) && \$\("rp-del"\)\.classList\.contains\("armed"\)\) return;/);
  assert.match(UI, /function delZurueck\(\) \{[^}]*b\.hidden = !ST\.editId;/);
  assert.match(UI, /function menuUmschalten\(\) \{[^}]*if \(an\) delZurueck\(\);/);
});

test("Planer: nach dem Löschen wird er geleert, damit «Fertig» die Route nicht neu anlegt", () => {
  const f = UI.slice(UI.indexOf("function routeGeloescht(id)"), UI.indexOf("function menuUmschalten"));
  assert.match(f, /ST\.editId !== id \|\| !\$\("rp-new"\)\) return;/, "nur wenn er genau diese Route hält");
  assert.match(f, /\$\("rp-new"\)\.click\(\)/);
  assert.match(f, /gelöscht – auch aus Gespeichert → Routen und von der Karte/);
  assert.match(UI, /window\.RTUI = \{[^}]*routeGeloescht/);
});

test("«Alle Punkte löschen» sagt, dass die gespeicherte Route bleibt", () => {
  const f = UI.slice(UI.indexOf('$("rp-clear").onclick'), UI.indexOf('$("rp-del").onclick'));
  assert.match(f, /const gespeichert = !!ST\.editId; \$\("rp-new"\)\.click\(\);/, "editId vor dem Leeren merken");
  assert.match(f, /Die gespeicherte Route bleibt in «Gespeichert → Routen»; ⋯ → «Gespeicherte Route löschen» entfernt sie\./);
});

test("Seite: ein Löschweg für Liste und Planer", () => {
  assert.match(HTML, /async function routeLoeschen\(id\) \{/);
  assert.match(HTML, /armDelete\(b, \(\) => routeLoeschen\(b\.dataset\.id\)\)/, "die Liste benutzt ihn");
  assert.match(HTML, /del: \(id\) => routeLoeschen\(id\) \}/, "der Planer benutzt ihn");
  const f = HTML.slice(HTML.indexOf("async function routeLoeschen(id)"), HTML.indexOf("function renderRoutes()"));
  assert.match(f, /userRoutes = userRoutes\.filter/);
  assert.match(f, /routen_entfernt/, "Eingaben und andere Geräte bleiben wie bisher");
  assert.match(f, /if \(hlOwner === "list"\) hlSet\(\[\]\);/, "die Hervorhebung aus der Liste verschwindet mit");
  assert.match(f, /window\.RTUI\.routeGeloescht\(id\)/);
});

test("Wieder gespeichert (gleiche Kennung): nicht mehr «entfernt», Sendestand zurückgesetzt", () => {
  const f = HTML.slice(HTML.indexOf("routes: { save(rec)"), HTML.indexOf("del: (id) => routeLoeschen(id)"));
  assert.match(f, /d\.routen_entfernt = \(d\.routen_entfernt \|\| \[\]\)\.filter\(\(x\) => x !== rec\.id\)/);
  assert.match(f, /delete d\.eg\.gesendet\["routen_entfernt\|" \+ rec\.id\]/);
  assert.match(f, /V5UI\.Inbox\.upsert\("routen"/);
});

test("Menü: Rückfrage-Farbe und verborgener Eintrag per CSS", () => {
  assert.match(HTML, /\.rp-menu \.btn\[hidden\] \{ display: none; \}|\.rp-menu\[hidden\], \.rp-menu \.btn\[hidden\] \{ display: none; \}/);
  assert.match(HTML, /\.rp-menu \.btn\.armed \{ color: var\(--bad\); \}/);
});

test("Karte lädt nicht (Ausland): der Hinweis nennt Mapy Outdoor als Ausweichkarte, nur mit Schlüssel", () => {
  const f = HTML.slice(HTML.indexOf("function kartenHinweis(b)"), HTML.indexOf("async function setBase(b)"));
  assert.match(f, /const ers = \(MAPY_KEY && \(KE\.grund\(b\) \|\| \{\}\)\.region === "ausland" \?/);
  assert.match(f, /Mapy Outdoor ist eine Topokarte für ganz Europa \(auch Italien\)\./);
  assert.match(f, /\$\{ers\}`/);
});

test("Service Worker und Dokumentation", () => {
  assert.match(R("sw.js"), /const CACHE = "notebook-v9(?:4(44-route-loeschen|45-wind-unten|46-ringe-whoop|50-trainingseffekt|60-thunderforest|61-ringe-graf|70-alltag|80-route-speichern|90-stand-balken|91-stundentakt|92-stand-heute)|500-stufen|501-hoehe|510-wetter-reihe|520-tagesform|530-planer-fuss|540-lauf-gang|550-spuren-kacheln|560-wochenurteil|570-ringe-tippen|580-eigene-spuren|590-alltags-puls|591-ro-warnung|600-wetter-wind|610-zone-stufe|620-stufentest|630-text-diaet|640-tests-automatisch|650-planer-ruhig|660-start-schneller|670-lange-strecken|680-teilen-netz|690-lauftest-wende|700-werte-im-graf|710-nachher-in-aktivitaet|720-abstecher-weg|730-testumfeld|740-plan-layout|750-anpassung-leise|760-wiedereinstieg|770-coach-auto|780-wetter-plan|790-zeitformat-enduco|800-roboter|810-woche-start|820-quellen-schrift|830-bib-flaeche|850-einheit-roboter|860-plan-einheit|880-heute-schalter|883-brouter-bremse|884-bremse-watchdog|890-plan-anpassung|891-saison-danach|892-skitour-anschluss|900-trainingslager|901-profilbild|902-rennen|903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-/);
  assert.match(R("CHANGELOG.md"), /V9\.44\.4/);
  assert.match(R("docs/offen-nach-v55.md"), /V9\.44\.4/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.44\.4/);
  assert.match(R("CLAUDE.md"), /tests\/test_v9444\.cjs/);
});
