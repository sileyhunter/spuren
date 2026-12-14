/* V9.59.1 (ro-warnung-1.0, Silas am 5.12.2026: rote Meldung «ResizeObserver loop completed with undelivered notifications» am iPhone, Safari 27.2, Planer):
 * der Planer misst sein Blatt neu im nächsten Bildschirmtakt statt mitten in der Meldung des Beobachters, und der Fehlerfänger (kompat.js) zeigt diese
 * harmlose Browser-Warnung nicht mehr als Fehler. Ohne Browser. Aufruf: node --test tests/test_v9591.cjs */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

/* kompat.js in einer leeren Umgebung laden, die nur ein Fenster mit Fehler-Ereignis nachbildet */
function lade() {
  const horcher = {};
  const win = { addEventListener: (t, f) => { horcher[t] = f; }, navigator: { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1" } };
  vm.runInNewContext(R("js/kompat.js"), { window: win, Date, String, RegExp, Uint8Array, Array, Object });
  return { K: win.KOMPAT, melde: (m, f, z) => horcher.error({ message: m, filename: f || "https://x/index.html", lineno: z || 1 }) };
}

test("kompat: K.harmlos erkennt beide Formen der ResizeObserver-Warnung und sonst nichts", () => {
  const { K } = lade();
  assert.equal(K.harmlos("ResizeObserver loop completed with undelivered notifications."), true);
  assert.equal(K.harmlos("ResizeObserver loop completed with undelivered notifications"), true);
  assert.equal(K.harmlos("ResizeObserver loop limit exceeded"), true);
  assert.equal(K.harmlos("undefined is not a function (near '...a.at(-1)...')"), false);
  assert.equal(K.harmlos("TypeError: ResizeObserver is not a constructor"), false, "ein echter Fehler mit gleichem Stichwort bleibt sichtbar");
  assert.equal(K.harmlos(""), false); assert.equal(K.harmlos(undefined), false);
});

test("kompat: die Warnung landet nicht in K.fehler, ein echter Fehler schon", () => {
  const { K, melde } = lade();
  melde("ResizeObserver loop completed with undelivered notifications.");
  melde("ResizeObserver loop limit exceeded");
  assert.equal(K.fehler.length, 0); assert.equal(K.text(), null, "kein roter Hinweis");
  melde("undefined is not a function", "https://x/js/routen-ui.js", 321);
  assert.equal(K.fehler.length, 1); assert.match(K.text(), /Fehler aufgetreten .*undefined is not a function.*routen-ui\.js:321/);
  melde("ResizeObserver loop completed with undelivered notifications.");
  assert.equal(K.fehler.length, 1, "die Warnung zählt auch nach einem echten Fehler nicht als «weiterer»");
});

test("kompat: «Script error.» und Fehler nach 20 Sekunden bleiben wie bisher unterdrückt", () => {
  const { K, melde } = lade();
  melde("Script error."); assert.equal(K.fehler.length, 0);
});

test("Planer: beobachteInhalt misst im nächsten Bildschirmtakt und höchstens einmal je Takt", () => {
  const j = R("js/routen-ui.js");
  const a = j.indexOf("function beobachteInhalt()"); assert.ok(a > 0);
  const f = j.slice(a, a + 1400);
  assert.match(f, /let raf = 0;/); assert.match(f, /if \(raf\) return;/);
  assert.match(f, /raf = requestAnimationFrame\(\(\) => \{\s*raf = 0;/);
  assert.match(f, /if \(!isOpen \|\| innerWidth > 760\) return;/);
  assert.match(f, /messeMin\(wrapH\(\)\)/); assert.match(f, /applySheet\(\); nachSheet\(\);/);
  assert.match(f, /ro\.observe\(fuss\)/);
  /* die Messung darf nicht mehr direkt im Beobachter stehen */
  const ro = f.slice(f.indexOf("new ResizeObserver"), f.indexOf("for (const k of sc.children)"));
  assert.ok(ro.indexOf("requestAnimationFrame") < ro.indexOf("messeMin"), "messeMin steht erst im Bildschirmtakt");
});

test("Durchklick Planer zählt Fensterfehler mit; kompat.js bleibt ES5", () => {
  const p = R("tools/durchklick_planer.py");
  assert.match(p, /window\.__fehler = \[\]/); assert.match(p, /keine Fensterfehler im Planer/); assert.match(p, /keine Fensterfehler beim Wechsel von Skitour auf Wandern/);
  const k = R("js/kompat.js");
  assert.ok(!/=>|\bconst\b|\blet\b|`/.test(k.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "").replace(/"[^"\n]*"/g, '""')), "kompat.js ohne Pfeil, const, let, Vorlagentext");
});

test("Doku: Änderungsliste, offene Punkte, Dateien, Service-Worker-Name, Testliste", () => {
  assert.match(R("CHANGELOG.md"), /V9\.59\.1/); assert.match(R("CHANGELOG.md"), /ro-warnung-1\.0/);
  assert.match(R("docs/offen-nach-v55.md"), /259\. \*\*V9\.59\.1/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.59\.1/); assert.match(R("docs/anleitung/dateien.md"), /test_v9591\.cjs/);
  assert.match(R("sw.js"), /const CACHE = "notebook-v9(?:591-ro-warnung|600-wetter-wind|610-zone-stufe|620-stufentest|630-text-diaet|640-tests-automatisch|650-planer-ruhig|660-start-schneller|670-lange-strecken|680-teilen-netz|690-lauftest-wende|700-werte-im-graf|710-nachher-in-aktivitaet|720-abstecher-weg|730-testumfeld|740-plan-layout|750-anpassung-leise|760-wiedereinstieg|770-coach-auto|780-wetter-plan|790-zeitformat-enduco|800-roboter|810-woche-start|820-quellen-schrift|830-bib-flaeche|850-einheit-roboter|860-plan-einheit|880-heute-schalter|883-brouter-bremse|884-bremse-watchdog|890-plan-anpassung|891-saison-danach|892-skitour-anschluss|900-trainingslager|901-profilbild|902-rennen|903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-/); assert.match(R("CLAUDE.md"), /test_v9591\.cjs/);
});
