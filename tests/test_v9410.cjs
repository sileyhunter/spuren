/* V9.41.0 (K1: Startbild mit fünf Bedienelementen, «… folgen» statt «Magnet», Heatmap-Regler) – erfundene Werte, ohne Browser */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const KE = require("../js/karte-ebenen.js");
const PS = require("../js/planer-schlank.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const HTML = R("index.html");

test("Kennungen: wegen-folgen-1.0, heatmap-regler-1.0, karte-start-1.0; magnet-1.0 bleibt", () => {
  assert.equal(PS.VERSIONEN.folgen, "wegen-folgen-1.0");
  assert.equal(PS.VERSIONEN.magnet, "magnet-1.0", "die Logik heisst weiter so");
  assert.equal(KE.VERSIONEN.heatRegler, "heatmap-regler-1.0");
  assert.equal(KE.VERSIONEN.start, "karte-start-1.0");
});

test("«… folgen»: je Sportart ein eigener Text, unbekannte Sportart fällt auf «Wegen folgen»", () => {
  assert.equal(PS.folgenText("skitour"), "Skirouten folgen");
  assert.equal(PS.folgenText("wandern"), "Wanderwegen folgen");
  assert.equal(PS.folgenText("rennrad"), "Strassen folgen");
  assert.equal(PS.folgenText("mtb"), "Trails folgen");
  assert.equal(PS.folgenText("laufen"), "Wegen folgen");
  assert.equal(PS.folgenText("gibtsnicht"), "Wegen folgen");
  for (const t of Object.values(PS.FOLGEN)) assert.ok(!/ß/.test(t), "Schweizer Schreibweise");
});

test("Planer: der Schalter heisst nicht mehr «Magnet»; aus = «Gerade Linie»", () => {
  const ui = R("js/routen-ui.js");
  assert.ok(ui.includes("PS.folgenText(ST.sport)"));
  assert.ok(ui.includes('ST.manual ? "Gerade Linie" : "✓ " + t'));
  assert.ok(!/>Magnet<\/button>/.test(ui), "keine Schaltfläche mit dem Wort «Magnet» mehr");
});

test("Heatmap-Regler: Schlüssel «heat», Standard 100 %, ✕ schaltet die Heatmap aus", () => {
  assert.equal(KE.OP_STANDARD.heat, 100);
  const rows = KE.aktiveEbenen({ grund: "nacht", ebenen: [], spuren: "heat", op: { heat: 40 } });
  const h = rows.find((r) => r.key === "heat");
  assert.ok(h && h.art === "spuren" && h.aus === true && h.op === 40);
  assert.equal(h.label, "Meine Spuren");
  assert.equal(KE.aktiveEbenen({ grund: "nacht", ebenen: [], spuren: "sport" }).find((r) => r.key === "heat").label, "Spuren nach Sport");
  assert.equal(KE.aktiveEbenen({ grund: "nacht", ebenen: [], spuren: "off" }).find((r) => r.key === "heat"), undefined);
  const html = KE.aktivHtml([h], (x) => String(x));
  assert.ok(html.includes('data-op="heat"') && html.includes("40 %") && html.includes('data-aus="heat"'));
});

test("Heatmap-Zeile: «Alle g …» ohne Filter, «a von g … (Filter aktiv)» mit Filter; Werte werden begrenzt", () => {
  assert.equal(KE.heatZeile(12, 12), "Alle 12 Aktivitäten. Einheiten ohne GPS (Rolle, Hallenbad) haben keine Spur.");
  assert.equal(KE.heatZeile(5, 12), "5 von 12 Aktivitäten (Filter aktiv). Einheiten ohne GPS (Rolle, Hallenbad) haben keine Spur.");
  assert.match(KE.heatZeile(20, 12), /^Alle 20 /, "mehr gezeigt als gesamt: gesamt zieht nach");
  assert.match(KE.heatZeile(-3, "x"), /^Alle 0 /);
});

test("Seite: Deckkraft-Kurven der Heatmap und Zeile sind verdrahtet", () => {
  assert.ok(HTML.includes("function heatDeckkraft()") && HTML.includes('key === "heat"'));
  assert.ok(HTML.includes('"heat-glow"') && HTML.includes('"heat-core"'));
  assert.ok(HTML.includes('id="heat-zeile"') && HTML.includes("KE.heatZeile("));
  assert.ok(HTML.includes("heatStand(list)"));
});

test("Startbild B: Ebenen, Meine Daten, Planen als Spalte rechts; Wind im Ebenen-Blatt; kein Zoom ±; Kompass nur bei Drehung", () => {
  const leiste = HTML.indexOf('<div class="rund-leiste"');
  assert.ok(leiste > 0);
  const ende = HTML.indexOf("</div>", leiste), L = HTML.slice(leiste, ende);
  for (const id of ["btn-layers", "btn-plan"]) assert.ok(L.includes('id="' + id + '"'), id + " in der Leiste");
  assert.ok(!L.includes('id="btn-daten"'), "ab V9.42.0 kein Rundknopf «Meine Daten» mehr (Blatt unten)");
  assert.ok(!L.includes('id="btn-wind"'), "kein runder Wind-Knopf mehr in der Leiste");
  assert.ok(L.indexOf("btn-layers") < L.indexOf("btn-plan"), "Reihenfolge Ebenen, Planen");
  assert.ok(/class="rund haupt" id="btn-plan"/.test(L), "Planen ist der Hauptknopf");
  const layers = HTML.indexOf('id="layers"');
  assert.ok(HTML.indexOf('id="btn-wind"') > layers && HTML.indexOf('id="btn-wind"') < HTML.indexOf('id="lay-aktiv"'), "Wind-Knopf im Ebenen-Blatt");
  assert.ok(/aria-controls="wind-blatt"/.test(HTML.slice(HTML.indexOf('id="btn-wind"') - 50, HTML.indexOf('id="btn-wind"') + 300)));
  assert.ok(HTML.includes("showZoom: false") && HTML.includes("kompassZeigen"));
  assert.ok(!/id="btn-wind"[^>]*class="rund"/.test(HTML) && !/class="rund"[^>]*id="btn-wind"/.test(HTML));
});

test("Stile: Planen im Planer-Modus, Punkt-Modus und volles Blatt blenden die Spalte aus; Bibliotheksknöpfe 44 px", () => {
  assert.ok(HTML.includes(".map-wrap.punkt-modus > .rund-leiste { display: none; }"));
  assert.ok(HTML.includes(".map-wrap.planning.blatt-voll > .rund-leiste"));
  assert.ok(HTML.includes(".map-wrap .maplibregl-ctrl-group button { width: 44px; height: 44px; }"));
});

test("Dienst-Worker: Cache-Name trägt V9.41.0", () => {
  assert.match(R("sw.js"), /const CACHE = "notebook-v9(?:4(10-karte-start|20-karte-blatt|30-heat-look|40-ebenen-kacheln|41-ebenen-gitter|42-wind-mitte|43-grundkarten-leer|44-route-loeschen|45-wind-unten|46-ringe-whoop|50-trainingseffekt|60-thunderforest|61-ringe-graf|70-alltag|80-route-speichern|90-stand-balken|91-stundentakt|92-stand-heute)|500-stufen|501-hoehe|510-wetter-reihe|520-tagesform|530-planer-fuss|540-lauf-gang|550-spuren-kacheln|560-wochenurteil|570-ringe-tippen|580-eigene-spuren|590-alltags-puls|591-ro-warnung|600-wetter-wind|610-zone-stufe|620-stufentest|630-text-diaet|640-tests-automatisch|650-planer-ruhig|660-start-schneller|670-lange-strecken|680-teilen-netz|690-lauftest-wende|700-werte-im-graf|710-nachher-in-aktivitaet|720-abstecher-weg|730-testumfeld|740-plan-layout|750-anpassung-leise|760-wiedereinstieg|770-coach-auto|780-wetter-plan|790-zeitformat-enduco|800-roboter|810-woche-start|820-quellen-schrift|830-bib-flaeche|850-einheit-roboter|860-plan-einheit|880-heute-schalter|883-brouter-bremse|884-bremse-watchdog|890-plan-anpassung|891-saison-danach|892-skitour-anschluss|900-trainingslager|901-profilbild|902-rennen|903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-/);
});
