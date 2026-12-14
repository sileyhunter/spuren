/* V9.99.23 profil-kopf-1.0 (Silas 11.12.2026: «Mitglied seit = Eröffnungsdatum der Webseite; mach es wie bei enduco»): Kopf im Profil mit Kreis, Name und «Mitglied seit».
   Name nur auf dem Gerät, nie im Code. Quelltext-Prüfung und Rechenprobe der Namensregeln; den Durchklick macht tools/durchklick_profil.py. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const R = (f) => fs.readFileSync(require("node:path").join(__dirname, "..", f), "utf8");
const S = R("js/v59.js");

test("Kopf: Name (Rückfall «Dein Profil»), «Mitglied seit» mit fest eingetragenem Eröffnungsdatum, Datenzeile leiser; kein Name im Code", () => {
  const kopf = S.slice(S.indexOf("V.profilSeite = function"), S.indexOf('<section class="es" id="pf-res">'));
  assert.match(kopf, /<b>\$\{esc\(profilname\(\) \|\| "Dein Profil"\)\}<\/b>/);
  assert.match(kopf, /<small>Mitglied seit \$\{esc\(datumLang\(MITGLIED_SEIT\)\)\}<\/small>/);
  assert.match(kopf, /<span class="pf-daten">\$\{A0 \? `Trainingsdaten seit/);
  assert.match(S, /MITGLIED_SEIT = "2026-10-30"/);
  assert.equal((kopf.slice(kopf.indexOf('class="pf-titel"')).match(/<small>/g) || []).length, 1, "genau eine Kapitälchen-Zeile");
  assert.ok(!/Silas|Deplazes/.test(S.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/[^\n]*/g, "$1")), "kein Name im Code (Kommentare ausgenommen)");
  // V9.99.44: Foto- und Namenknöpfe stehen im Blatt «Profil»
  const blatt = S.slice(S.indexOf("V.profilBlatt = function"), S.indexOf("V.profilSeite = function"));
  assert.match(blatt, /data-pn="aendern">\$\{profilname\(\) \? "Name ändern" : "Name festlegen"\}/);
  assert.match(S, /localStorage «sf\.profilname»/);
});

test("Namensregeln: höchstens 40 Zeichen, Steuerzeichen und < > weg, Leerzeichen gebündelt, leer entfernt; Datum «30. Oktober 2026»; Initiale gross", () => {
  const nimm = (name) => { const m = new RegExp("const " + name + " = [\\s\\S]*?;\\n").exec(S); assert.ok(m, name); return m[0]; };
  const m = /V\.profilnameSetzen = function \(t\) \{[^\n]*\n/.exec(S); assert.ok(m);
  const speicher = {}, V = {};
  const ctx = { V, lsSet: (k, v) => { if (v == null) delete speicher[k]; else speicher[k] = v; }, PN_KEY: "sf.profilname", PN_MAX: 40 };
  vm.runInNewContext(m[0], ctx);
  const set = (t) => { V.profilnameSetzen.call(V, t); return speicher["sf.profilname"]; };
  assert.equal(set("  anna   muster  "), "anna muster");
  assert.equal(set("<b>x</b>"), "b x /b");
  assert.equal(set("a\u0000b\tc"), "a b c");
  assert.equal(set("y".repeat(60)).length, 40);
  assert.equal(set("   "), undefined, "leer entfernt");
  const dl = vm.runInNewContext(nimm("MONATE") + "\n" + nimm("datumLang") + "\ndatumLang;", {});
  assert.equal(dl("2026-10-30"), "30. Oktober 2026");
  assert.equal(dl("2026-01-05"), "5. Januar 2026");
  assert.equal(dl("kaputt"), "");
  assert.equal("ä".toLocaleUpperCase("de-CH"), "Ä");
});

test("Kreis: Foto, sonst Initiale, sonst Symbol; das Foto-Entfernen und -Wählen zeichnen den Kreis neu", () => {
  assert.match(S, /const kreisHTML = \(px\) => \{ const b = lsGet\(PB_KEY\);[^\n]*es-ini/);
  assert.equal((S.match(/kreis\.innerHTML = kreisHTML\(34\)/g) || []).length, 2);
  assert.match(S, /id="es-av">\$\{kreisHTML\(34\)\}/);
  assert.match(R("css/v6.css"), /\.es-profil \.es-ini \{/);
  assert.match(R("css/v6.css"), /\.es-profil \.pf-name-form input \{[^}]*font: 500 16px/);
});

test("Dokumentation und Cache führen V9.99.23", () => {
  assert.match(R("CHANGELOG.md"), /\n## V9\.99\.23 /);
  assert.match(R("docs/anleitung/plan.md"), /profil-kopf-1\.0/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.99\.23/);
  assert.match(R("sw.js"), /const CACHE = "notebook-v99(?:92(?:3-profil-kopf|4-plan-ort|5-krank-rueckkehr|6-krank-hinweis|7-coach-ueberschuss|8-krank-zyklus|9-coach-genau)|930-coach-bild|931-intensitaet|932-ergebnis-bild|933-laktat|934-zyklus-mind|935-umbruch|936-erholung|937-phasenblatt|938-entwicklung|939-planunter|940-umfang|941-heute-enduco|942-reaktionen-ausdauer|943-analyse-grafik|944-profil-liste|945-profil-blaetter|946-rennen-schritte|947-optionen-heute|948-historie|949-rennen-schwimmen|950-laktat-karte|951-bestleistungen|952-schrift-enduco|953-koerper|954-tagebuch|955-karte-einfach|956-plan-qualitaet|957-status-blatt|958-kalender-karten|959-planvergleich|960-einheit-planen|961-technik|962-trainingsdaten|963-plan|964-abschluss|965-karte-bedienung|966-checkin|967-zahlen|968-monitoring|969-planer-reiter|970-analyse|971-karte-skitour-text|972-effizienz|973-wissen-links|974-karte-zaehlung)-2026-12-1[01234]"/);
});
