/* V9.45.0 trainingseffekt-1.0: Garmins Trainingseffekt je Aktivität (aerob, anaerob, Hauptnutzen) – nur Anzeige, ohne Browser, alle Werte erfunden */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const TE = require("../js/trainingseffekt.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const D = { garmin_te: {
  g1: { aerob: 3.4, anaerob: 1.2, label: "LACTATE_THRESHOLD", abgerufen: "2027-01-10" },
  g2: { aerob: 0.4, anaerob: 0, label: "RECOVERY" },
  g3: { aerob: 4.6, anaerob: 3.2, label: "ANAEROBIC_CAPACITY" },
  g4: { aerob: 2.5, anaerob: null, label: "NEUES_LABEL" },
  g5: { aerob: null, anaerob: null, label: null, abgerufen: "2027-01-10" },
  g6: { aerob: 7, anaerob: -1, label: "" },
  g7: { aerob: 5, anaerob: 5, label: "SPRINT" }
} };

test("Kennung", () => assert.equal(TE.VERSION, "trainingseffekt-1.2"));

test("Werte je Garmin-ID: fehlt oder ist leer oder ungültig → nichts", () => {
  assert.deepEqual(TE.von(D, { gid: "g1" }), { aerob: 3.4, anaerob: 1.2, label: "LACTATE_THRESHOLD" });
  assert.equal(TE.von(D, { gid: "g99" }), null, "Aktivität ohne Eintrag");
  assert.equal(TE.von(D, { id: "x" }), null, "Aktivität ohne Garmin-ID");
  assert.equal(TE.von(D, { gid: "g5" }), null, "abgerufen, aber Garmin hat nichts");
  assert.equal(TE.von(D, { gid: "g6" }), null, "Zahlen ausserhalb 0–5 zählen nicht");
  assert.equal(TE.von({}, { gid: "g1" }), null);
  assert.equal(TE.von(null, { gid: "g1" }), null);
  assert.deepEqual(TE.von(D, { gid: "g4" }), { aerob: 2.5, anaerob: null, label: "NEUES_LABEL" });
});

test("Skala 0–5: Stufe (Farbe wie in Garmin Connect), Zahl mit Komma; keine eigenen Wörter", () => {
  assert.deepEqual([0, 0.9, 1, 1.9, 2, 2.9, 3, 3.9, 4, 4.9, 5].map(TE.stufe), [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4], "grau bis 2, blau 2–3, grün 3–4, orange 4–5, rot bei 5");
  assert.equal(TE.wort, undefined, "kein eigenes Wort zur Skala");
  assert.equal(TE.WORTE, undefined);
  assert.equal(TE.ERKLAERUNG, undefined, "kein selbst geschriebener Erklärtext");
  assert.equal(TE.stufe(null), null);
  assert.equal(TE.zahl(3.4), "3,4"); assert.equal(TE.zahl(2), "2,0"); assert.equal(TE.zahl(null), "–");
});

test("Hauptnutzen: Namen und Gruppen wie in Garmin Connect, ein unbekanntes Label steht lesbar da (ohne Unterstriche)", () => {
  assert.deepEqual(TE.hauptnutzen("RECOVERY"), { name: "Erholung", gruppe: "Leicht aerob", art: "aerob", punkt: "--te-2", roh: false });
  assert.equal(TE.hauptnutzen("BASE").name, "Basis");
  assert.deepEqual(TE.hauptnutzen("lactate_threshold"), { name: "Schwelle", gruppe: "Hoch aerob", art: "aerob", punkt: "--te-3", roh: false });
  assert.equal(TE.hauptnutzen("VO2MAX").gruppe, "Hoch aerob");
  assert.deepEqual(TE.hauptnutzen("ANAEROBIC_CAPACITY"), { name: "Anaerober Bereich", gruppe: "Anaerob", art: "anaerob", punkt: "--te-an", roh: false });
  assert.deepEqual(TE.hauptnutzen("EINE_NEUE_ART"), { name: "Eine neue art", gruppe: null, art: null, punkt: "--te-0", roh: true });
  assert.equal(TE.hauptnutzen(""), null); assert.equal(TE.hauptnutzen(null), null);
});

test("Karte: Hauptnutzen, zwei Balken mit Zahl, Garmins Überschrift dort, wo übernommen; ⓘ-Knopf, Text zu Beginn zu", () => {
  const h = TE.karte({ gid: "g1" }, D);
  assert.match(h, /Trainingseffekt/); assert.match(h, /<b>Schwelle<\/b><span>Hoch aerob<\/span>/); assert.match(h, /Hauptnutzen/);
  assert.match(h, /<span class="te-wort">Auswirkung auf die Laktatschwelle<\/span>/);
  assert.match(h, /<span class="te-wort">Geringer anaerober Nutzen<\/span>/);
  assert.match(h, /<em class="te-marke te-m-gruen" style="left:40%"><u><\/u><b class="te-zahl">3,4<\/b><\/em>/, "3,4: Marke im grünen Abschnitt (3–4), 40 % darin, Wert darunter");
  assert.match(h, /<i class="te-seg te-grau"><em class="te-marke te-m-grau" style="left:20%"><u><\/u><b class="te-zahl">1,2<\/b>/, "1,2 liegt im zweiten, grauen Abschnitt");
  assert.equal((h.match(/class="te-seg /g) || []).length, 12, "je Balken sechs Abschnitte: grau, grau, blau, grün, orange, rotes Ende");
  assert.match(h, /<i class="te-punkt" style="background:var\(--te-3\)"><\/i><b>Schwelle/, "Punkt: hoch aerob = orange, wie in Garmin Connect");
  assert.match(h, /<button type="button" class="te-i" aria-expanded="false"/);
  assert.match(h, /<div class="te-erkl" hidden>/);
  assert.doesNotMatch(h, /Von Garmin berechnet|Beinmuskulatur|nicht, ob du sie wie geplant/, "kein selbst geschriebener Text");
  assert.doesNotMatch(h, /Score/i, "vom Score steht im Text nichts, bis es ihn gibt");
  assert.match(TE.karte({ gid: "g3" }, D), /<i class="te-punkt" style="background:var\(--te-an\)"><\/i><b>Anaerober Bereich/, "Punkt: anaerob = violett");
  assert.match(TE.karte({ gid: "g2" }, D), /Erholung<\/b><span>Leicht aerob/);
  assert.match(TE.karte({ gid: "g2" }, D), /<i class="te-punkt" style="background:var\(--te-2\)">/, "leicht aerob = grün");
});

test("Garmins Texte stehen wörtlich da (aus Garmin Connect, 4.12.2026); nichts Eigenes", () => {
  const h = TE.karte({ gid: "g1" }, D);
  assert.match(h, /<p>Toll! Aktivitäten wie diese verbessern deine muskuläre Ausdauer und deine Ermüdungswiderstandsfähigkeit, sodass du eine harte Anstrengung längere Zeit beibehalten kannst\. Hiermit wurde deine hohe aerobe Trainingsbelastung gesteigert\.<\/p>/);
  assert.match(h, /<p><b>Aerob<\/b> Diese Aktivität enthielt eine intensive aerobe Anstrengung bei oder an deiner Laktatschwelle\. Dieses Training wird voraussichtlich deine Laktatschwelle verbessern\.<\/p>/);
  assert.match(h, /<p><b>Anaerob<\/b> Diese Aktivität hatte einen geringfügigen anaeroben Nutzen\.<\/p>/);
  const sechs = TE.texte({ aerob: 3.4, anaerob: 0, label: "BASE" });
  assert.equal(sechs.aerob.titel, "Auswirkung auf die aerobe Basis"); assert.equal(sechs.anaerob.satz, "Diese Aktivität hatte keinen anaeroben Nutzen.");
  assert.equal(TE.texte({ aerob: 2.1, anaerob: 0.8, label: "RECOVERY" }).aerob.titel, "Geringer aerober Nutzen");
  assert.equal(TE.texte({ aerob: 3.6, anaerob: 3.6, label: "ANAEROBIC_CAPACITY" }).anaerob.titel, "Auswirkung auf anaeroben Bereich und Leistung");
  assert.match(TE.texte({ aerob: 3.6, anaerob: 3.6, label: "anaerobic_capacity" }).haupt, /^Gute Intensität! Aktivitäten wie diese verbessern die Effizienz der Bewegung/);
  // Kombination, zu der kein Text vorliegt: kein Text, und kein ⓘ-Knopf (nichts erfinden)
  assert.equal(TE.texte({ aerob: 3.4, anaerob: 1.2, label: "TEMPO" }), null, "Tempo: noch keine Garmin-Seite übernommen");
  assert.equal(TE.texte({ aerob: 5, anaerob: 5, label: "SPRINT" }), null);
  assert.equal(TE.texte({ aerob: 2.5, anaerob: null, label: "NEUES_LABEL" }), null);
  assert.equal(TE.texte({ aerob: 4.6, anaerob: null, label: "BASE" }).aerob, null, "Basis 4,x: dazu liegt kein Text vor");
  assert.equal(TE.texte(null), null);
  for (const g of ["g7", "g4"]) { const x = TE.karte({ gid: g }, D); assert.doesNotMatch(x, /te-i"|te-erkl/, g + ": ohne Text kein ⓘ"); }
  // jede Überschrift und jeder Satz kommt nur aus der Tabelle TE.TEXTE
  const alle = [...Object.values(TE.TEXTE.haupt), ...Object.values(TE.TEXTE.aerob).flatMap((e) => [e.titel, e.satz]), ...Object.values(TE.TEXTE.anaerob).flatMap((e) => [e.titel, e.satz])];
  assert.equal(alle.length, 4 + 8 + 8); assert.ok(alle.every((x) => typeof x === "string" && x.length > 10));
});

test("Karte: fehlende Werte → keine Karte; ein einzelner Wert → nur dieser; unbekanntes Label roh ohne Gruppe", () => {
  assert.equal(TE.karte({ gid: "g99" }, D), ""); assert.equal(TE.karte({ gid: "g5" }, D), ""); assert.equal(TE.karte({ gid: "g6" }, D), "");
  const h = TE.karte({ gid: "g4" }, D);
  assert.match(h, /<b>Neues label<\/b><small>Hauptnutzen/);
  assert.match(h, /<b class="te-zahl">2,5<\/b>/); assert.equal((h.match(/class="te-marke /g) || []).length, 1, "ohne Wert keine Marke");
  assert.match(h, /Anaerob: kein Wert/);
});

test("Listen: «3,4 · 1,2»; ohne Werte nichts", () => {
  assert.match(TE.klein({ gid: "g1" }, D), /^<span class="te-klein"[^>]*>3,4 · 1,2<\/span>$/);
  assert.match(TE.klein({ gid: "g4" }, D), />2,5 · –</);
  assert.match(TE.klein({ gid: "g1" }, D, true), />TE 3,4 · 1,2</, "in einer Wertezeile mit «TE»");
  assert.equal(TE.klein({ gid: "g5" }, D), ""); assert.equal(TE.klein({ gid: "g99" }, D), ""); assert.equal(TE.klein({ gid: "g6" }, D), "");
});

test("Nur Anzeige: kein anderes Modul liest garmin_te, die Werte fliessen in keine Rechnung", () => {
  const dateien = fs.readdirSync(path.join(__dirname, "..", "js")).filter((f) => f.endsWith(".js") && f !== "trainingseffekt.js");
  for (const f of dateien) assert.doesNotMatch(R("js/" + f), /garmin_te|\bTE\.(von|stufe|texte)\b/, f + " darf den Trainingseffekt nicht lesen");
  // die drei Stellen der Anzeige: Einheit-Seite, Karte der Aktivität, Listen
  assert.match(R("js/explorer.js"), /window\.TE \? window\.TE\.karte\(a, c\.D\)/);
  assert.match(R("js/v7-ui.js"), /window\.TE \? window\.TE\.klein\(a\)/);
  const html = R("index.html");
  assert.equal((html.match(/TE\.klein\(a, D[,)]/g) || []).length >= 2, true, "Aktivitätenliste und Tagesblatt");
  assert.match(html, /<script src="js\/trainingseffekt\.js"><\/script>/);
  assert.match(R("sw.js"), /"js\/trainingseffekt\.js"/);
  assert.match(R("sw.js"), /const CACHE = "notebook-v9(?:4(50-trainingseffekt|60-thunderforest|61-ringe-graf|70-alltag|80-route-speichern|90-stand-balken|91-stundentakt|92-stand-heute)|500-stufen|501-hoehe|510-wetter-reihe|520-tagesform|530-planer-fuss|540-lauf-gang|550-spuren-kacheln|560-wochenurteil|570-ringe-tippen|580-eigene-spuren|590-alltags-puls|591-ro-warnung|600-wetter-wind|610-zone-stufe|620-stufentest|630-text-diaet|640-tests-automatisch|650-planer-ruhig|660-start-schneller|670-lange-strecken|680-teilen-netz|690-lauftest-wende|700-werte-im-graf|710-nachher-in-aktivitaet|720-abstecher-weg|730-testumfeld|740-plan-layout|750-anpassung-leise|760-wiedereinstieg|770-coach-auto|780-wetter-plan|790-zeitformat-enduco|800-roboter|810-woche-start|820-quellen-schrift|830-bib-flaeche|850-einheit-roboter|860-plan-einheit|880-heute-schalter|883-brouter-bremse|884-bremse-watchdog|890-plan-anpassung|891-saison-danach|892-skitour-anschluss|900-trainingslager|901-profilbild|902-rennen|903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-/);
});

test("Stil: Farben der Skala hell und dunkel als Variablen, ⓘ-Knopf mit 44 px Tippfläche", () => {
  const css = R("css/v6.css");
  const blk = (kopf) => { const i = css.indexOf(kopf); return css.slice(i, css.indexOf("}", i)); };
  for (const kopf of [':root:not([data-theme="light"]) {', ':root[data-theme="light"] {']) for (let i = 0; i < 5; i++) assert.match(blk(kopf), new RegExp(`--te-${i}: #[0-9a-f]{6}`), kopf + " --te-" + i);
  for (const kopf of [':root:not([data-theme="light"]) {', ':root[data-theme="light"] {']) assert.match(blk(kopf), /--te-an: #[0-9a-f]{6}/, kopf + " --te-an (Punkt des anaeroben Hauptnutzens)");
  assert.ok(!/(^|\n):root \{[^}]*--te-/.test(css), "kein eigener :root-Block (der Designtest liest den ersten als gemeinsamen)");
  assert.doesNotMatch(css.slice(css.indexOf("V9.45.0 Trainingseffekt von Garmin")), /#[0-9a-fA-F]{3,4}\b/, "unten nur Variablen");
  assert.match(css, /\.te-i \{[^}]*width: 44px; height: 44px/);
  assert.doesNotMatch(css.slice(css.indexOf(".te-karte")), /\.sub\b/, "keine Klasse .sub: sonst klappt die Info-Logik der Seite den Text ein");
});

test("Daten: nur optionale Angaben, Demo zeigt den Trainingseffekt mit erfundenen Werten", () => {
  const demo = R("demo.html");
  assert.match(demo, /trainingseffekt\.js/);
});

test("Garmin-Skala (trainingseffekt-1.1): Abschnitte und Lage der Marke, Garmin-Beispiele 3,8 und 1,7", () => {
  assert.deepEqual(TE.ABSCHNITTE, ["grau", "grau", "blau", "gruen", "orange", "rot"]);
  assert.deepEqual(TE.marke(3.8), { seg: 3, farbe: "gruen", links: 80 });
  assert.deepEqual(TE.marke(1.7), { seg: 1, farbe: "grau", links: 70 });
  assert.deepEqual(TE.marke(0), { seg: 0, farbe: "grau", links: 0 });
  assert.equal(TE.marke(2).farbe, "blau"); assert.equal(TE.marke(4).farbe, "orange"); assert.equal(TE.marke(5).farbe, "rot");
  assert.equal(TE.marke(null), null); assert.equal(TE.marke(5.1), null); assert.equal(TE.marke(-1), null);
  const css = fs.readFileSync(path.join(__dirname, "..", "css", "v6.css"), "utf8");
  for (const [n, hex] of [["grau", "#6c6c6c"], ["blau", "#54a9fe"], ["gruen", "#60d275"], ["orange", "#fd9d39"], ["rot", "#e02c2c"]]) assert.match(css, new RegExp(`--tb-${n}: ${hex}`), "Farbe " + n + " wie im Bildschirmfoto von Garmin Connect");
});

test("Garmin-Namen mit Vorsilbe (trainingseffekt-1.2): AEROBIC_BASE ist Basis, unbekannte Namen lesbar", () => {
  assert.equal(TE.hauptnutzen("AEROBIC_BASE").name, "Basis"); assert.equal(TE.hauptnutzen("AEROBIC_BASE").roh, false);
  assert.equal(TE.hauptnutzen("aerobic_tempo").name, "Tempo");
  assert.equal(TE.hauptnutzen("SOME_NEW_THING").name, "Some new thing"); assert.equal(TE.hauptnutzen("SOME_NEW_THING").roh, true);
  const x = TE.texte({ label: "AEROBIC_BASE", aerob: 3.3, anaerob: 0 });
  assert.ok(x && x.aerob && /aerobe Basis/.test(x.aerob.titel), "Text von BASE|3 auch für AEROBIC_BASE");
});
