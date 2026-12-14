/* V9.99.45 – Profil: Blätter «Intensitätszonen» und «Trainingsmetriken» (profil-blaetter-1.0).
   Geprüft wird der Aufbau im Quelltext (js/laktat-ui.js, js/v59.js, css/v6.css, sw.js) und die Dokumentation; das Verhalten im Browser prüft tools/durchklick_profil_blaetter.py.
   Alle Werte in diesem Test sind erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("sw.js: Cache-Name V9.99.45", () => {
  assert.match(R("sw.js"), /const CACHE = "notebook-v99(?:945-profil-blaetter|946-rennen-schritte|947-optionen-heute|948-historie|949-rennen-schwimmen|950-laktat-karte|951-bestleistungen|952-schrift-enduco|953-koerper|954-tagebuch|955-karte-einfach|956-plan-qualitaet|957-status-blatt|958-kalender-karten|959-planvergleich|960-einheit-planen|961-technik|962-trainingsdaten|963-plan|964-abschluss|965-karte-bedienung|966-checkin|967-zahlen|968-monitoring|969-planer-reiter|970-analyse|971-karte-skitour-text|972-effizienz|973-wissen-links|974-karte-zaehlung)-2026-12-1[234]"/);
});

test("Profil: «Intensitätszonen» und «Trainingsmetriken» öffnen zuerst ein Blatt, die bisherige Seite bleibt hinter dem Knopf", () => {
  const v = R("js/v59.js");
  assert.ok(v.includes("profil-blaetter-1.0"));
  assert.ok(/L\.profilZonen\(\{ detail: \(\) => gehe\("laktat", "zc-card"\) \}\)/.test(v));
  assert.ok(/L\.metriken\(\{ detail: \(\) => gehe\("laktat"\) \}\)/.test(v));
  // Fallback: ohne das Modul geht es wie bisher auf die Seite
  assert.ok(/\n      gehe\(v, id\);\n/.test(v));
  // die Ziele der Zeilen bleiben unverändert
  assert.ok(v.includes('zeile("laktat#zc-card", "fokus", "Intensitätszonen"') && v.includes('zeile("laktat", "ampel", "Trainingsmetriken"'));
});

test("Blatt «Intensitätszonen»: Sportart, Messgrösse, Balken, Zonenzeilen, Freigabe-Hinweis, Anpassen; Zurück schliesst", () => {
  const u = R("js/laktat-ui.js"), a = u.indexOf("U.zonen = function"), b = u.indexOf("U.profil = function (ck)"), z = u.slice(a, b);
  assert.ok(a > 0 && b > a);
  for (const t of ['data-la-sp', "Intensitätszonen", "Anpassen", "nie automatisch aus LT1 und LT2", "Ruhepuls", "ZA.ruhepuls", "() => V59().schliessen()", "ST.profil"]) assert.ok(z.includes(t), t);
  assert.ok(/U\.profilZonen = function \(o\)/.test(z) && /U\.metriken = function \(o\)/.test(z) && /U\.herzfrequenz = function \(\)/.test(z));
  assert.ok(u.includes("ST.profil = false; ST.o = { zurueck: o.zurueck, detail: o.detail }"), "das Hauptblatt der Analyse verlässt den Profil-Modus");
});

test("Blatt «Trainingsmetriken»: Körpergewicht, Herzfrequenz (Unterblatt), Laktat und Schwellen, Alle Details; keine FTP-Eingabe", () => {
  const u = R("js/laktat-ui.js"), a = u.indexOf("U.metriken = function"), b = u.indexOf("U.profil = function (ck)"), m = u.slice(a, b);
  for (const t of ["Körpergewicht", "Herzfrequenz", "Laktat und Schwellen", "Alle Details ansehen", "Ruhepuls", "Schwellenpuls", "U.herzfrequenz()"]) assert.ok(m.includes(t), t);
  assert.ok(!/FTP/i.test(m), "Silas testet keine FTP: keine FTP-Angabe, keine Eingabe");
  assert.ok(!/<input|localStorage|\.save\(/.test(m), "nur Anzeige: nichts wird gespeichert");
});

test("Aussehen: Regel nur mit Variablen", () => {
  const css = R("css/v6.css"), s0 = css.indexOf("V9.99.45 profil-blaetter-1.0");
  assert.ok(s0 > 0);
  const regeln = css.slice(s0).replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(regeln.includes(".la-eck"));
  assert.ok(!/#[0-9a-fA-F]{3,8}\b|rgb\(|rgba\(|hsl\(|color-mix|inset\s*:/.test(regeln));
});

test("Dokumentation: CHANGELOG, Anleitung, offene Punkte", () => {
  const cl = R("CHANGELOG.md");
  assert.ok(/V9\.99\.45/.test(cl) && /profil-blaetter-1\.0/.test(cl));
  assert.ok(R("docs/anleitung/bedienung-design.md").includes("profil-blaetter-1.0"));
  assert.ok(/V9\.99\.45/.test(R("docs/offen-nach-v55.md")));
});
