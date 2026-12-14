/* V9.99.44 – Einstellungen als Liste, Profil-Kopf mit Blatt «Profil», Reihenfolge der Analyse-Karten (einstellungen-liste-1.0, profil-kopf-2.0, analyse-reihenfolge-1.0).
   Geprüft wird der Aufbau im Quelltext (js/v59.js, js/v7-ui.js, css/v6.css, sw.js) und die Dokumentation; das Verhalten im Browser prüfen tools/durchklick_einstellungen.py, durchklick_profil.py und durchklick_profilbild.py.
   Alle Werte in diesem Test sind erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const ohneKommentare = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

test("sw.js: Cache-Name V9.99.44", () => {
  assert.match(R("sw.js"), /const CACHE = "notebook-v99(?:944-profil-liste|945-profil-blaetter|946-rennen-schritte|947-optionen-heute|948-historie|945-profil-blaetter|946-rennen-schritte|947-optionen-heute|948-historie|949-rennen-schwimmen|950-laktat-karte|951-bestleistungen|952-schrift-enduco|953-koerper|954-tagebuch|955-karte-einfach|956-plan-qualitaet|957-status-blatt|958-kalender-karten|959-planvergleich|960-einheit-planen|961-technik|962-trainingsdaten|963-plan|964-abschluss|965-karte-bedienung|966-checkin|967-zahlen|968-monitoring|969-planer-reiter|970-analyse|971-karte-skitour-text|972-effizienz|973-wissen-links|974-karte-zaehlung)-2026-12-1[234]"/);
});

test("Einstellungen: Liste mit vier Zeilen und Unterblättern, alles untereinander bleibt", () => {
  const v = R("js/v59.js"), code = ohneKommentare(v);
  assert.ok(v.includes("einstellungen-liste-1.0"));
  assert.ok(/V\.einstellungen = function \(abschnitt, ausListe\)/.test(code));
  for (const z of ["direkt", "darstellung", "erklaert", "ausgeblendet"]) assert.ok(code.includes(`zl("${z}"`), z);
  assert.ok(code.includes('data-ez="alle"') && code.includes("Alle Einstellungen untereinander"));
  // alte Namen der Abschnitte führen weiter ins richtige Unterblatt
  assert.ok(/ANAME = \{ verlauf: "direkt", bed: "darstellung", aus: "ausgeblendet"/.test(code));
  // Zurück: aus der Liste geöffnet → Liste, sonst schliessen
  assert.ok(code.includes("data-ez-zurueck") && /V\._ezListe \? "data-ez-zurueck" : "data-x"/.test(code));
  // Symbole der Zeilen
  for (const ic of ["geraet", "sonne", "ablauf", "mehr"]) assert.ok(code.includes(`"${ic}"`), ic);
});

test("Einstellungen: die Abschnitte selbst bleiben unverändert (Direkt speichern, Garmin-Verlauf, Darstellung, Erklärtexte, Karten)", () => {
  const code = ohneKommentare(R("js/v59.js"));
  for (const t of ["Direkt speichern (GitHub)", "Garmin-Verlauf einlesen", 'name="es-thema"', "data-erkl", 'data-ein="', "Ausgeblendete Karten"]) assert.ok(code.includes(t), t);
  for (const id of ["es-direkt", "es-verlauf", "es-bed", "es-aus"]) assert.ok(code.includes(`id="${id}"`), id);
});

test("Profil-Kopf: Kreis und Name sind Knöpfe, keine Knöpfe und kein Hinweis mehr auf der Seite", () => {
  const v = R("js/v59.js"), code = ohneKommentare(v);
  assert.ok(v.includes("profil-kopf-2.0"));
  const a = v.indexOf("V.profilSeite = function"), b = v.indexOf("V.profilbildBinden(el)", a);
  assert.ok(a > 0);
  const seite = v.slice(a, v.indexOf("el.querySelectorAll(\"[data-esz]\")", a));
  assert.ok(seite.includes("data-pf-profil") && seite.includes('class="pf-name-b"') && seite.includes('ico("stift"'));
  assert.ok(!seite.includes("data-pn=") && !seite.includes("data-pb=") && !seite.includes("es-av-hint") && !seite.includes("es-av-plus"), "Knöpfe und Hinweis stehen nur noch im Blatt");
  assert.equal(b, -1, "kein profilbildBinden auf der Seite");
  const blatt = v.slice(v.indexOf("V.profilBlatt = function"), a);
  for (const t of ['id="es-av"', 'id="es-av-in"', 'data-pb="wahl"', 'data-pb="weg"', 'data-pn="aendern"', 'id="es-av-msg"', "nirgends gespeichert oder gesendet", "V.profilbildBinden(ov)", "V.profilnameFormular("]) assert.ok(blatt.includes(t), t);
  assert.ok(code.includes('V._ovArt === "profil"'), "nach dem Namen wird das Blatt neu gezeichnet");
});

test("Profil: Zeilen behalten ihre Ziele, Symbole der Zeilen", () => {
  const code = ohneKommentare(R("js/v59.js"));
  for (const z of ['"wissen"', '"laktat#zc-card"', '"laktat"', '"einstellungen"', '"einstellungen#direkt"', '"labor"', '"bibliothek"']) assert.ok(code.includes(`zeile(${z}`), z);
  assert.ok(/zeile\("einstellungen#direkt", "geraet"/.test(code), "Verbundene Geräte: Symbol Gerät");
  assert.ok(/zeile\("bibliothek", "notiz"/.test(code), "Datenbestand: Symbol Notiz");
});

test("Analyse: Reihenfolge der Karten wie bei enduco", () => {
  const code = ohneKommentare(R("js/v7-ui.js"));
  const a = code.indexOf("const html = [");
  const pos = (t) => code.indexOf(t, a);
  const reihe = ['karte("umfang"', "      paar,", 'karte("monitoring"', 'karte("erholung"', 'karte("intensitaet"', 'karte("leistung"', 'karte("laktat"', 'karte("planvergleich"'].map(pos);
  assert.ok(reihe.every((p) => p > 0), String(reihe));
  assert.deepEqual([...reihe].sort((x, y) => x - y), reihe, "Umfang, Status/Check-in, Monitoring, Erholung, Intensität, Leistung, Laktat, Planvergleich");
});

test("Aussehen: Regeln nur mit Variablen, keine festen Farben", () => {
  const css = R("css/v6.css"), start = css.indexOf("V9.99.44 profil-kopf-2.0"), s0 = css.indexOf("V9.99.44 einstellungen-liste-1.0");
  assert.ok(start > 0 && s0 > 0);
  const regeln = (css.slice(s0)).replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(!/#[0-9a-fA-F]{3,8}\b|rgb\(|rgba\(|hsl\(|color-mix|inset\s*:/.test(regeln), "nur Variablen, kein color-mix, kein inset");
  assert.ok(!/\.sub\b/.test(regeln));
  for (const kl of ["es-zl", "es-wert", "es-unter", "pf-av-b", "pf-name-b", "pf-blatt"]) assert.ok(regeln.includes("." + kl), kl);
  const fertig = new Set([...(css + R("index.html")).matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
  for (const m of regeln.matchAll(/var\((--[\w-]+)/g)) assert.ok(fertig.has(m[1]), "Variable fehlt: " + m[1]);
});

test("Dokumentation: CHANGELOG, Anleitung, offene Punkte", () => {
  const cl = R("CHANGELOG.md");
  assert.ok(/V9\.99\.44/.test(cl) && /einstellungen-liste-1\.0/.test(cl) && /profil-kopf-2\.0/.test(cl));
  assert.ok(R("docs/anleitung/bedienung-design.md").includes("einstellungen-liste-1.0"));
  assert.ok(/V9\.99\.44/.test(R("docs/offen-nach-v55.md")));
});
