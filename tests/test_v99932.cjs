// Abnahmetests V9.99.32 (ergebnis-bild-1.0, «Garmin sofort» ausgebaut): Silas 11.12.2026: «dann lassen wir das mit einer Stunde. du kannst weitermachen».
// Das Ergebnisblatt nach einer Änderung an der Woche zeigt die Änderungen wie die Coach-Karte als Bild (Zeilen mit Symbol, Profil-Bild, Abschnitte).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const V92 = require("../js/v92.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const tage = (L) => { const m = {}; for (const x of L) (m[x.date] = m[x.date] || { date: x.date, einheiten: [] }).einheiten.push({ uid: x.uid, id: x.id, titel: x.titel, dauer: x.dauer, sport: x.sport, teile: [["z1", x.dauer * 60]] }); return Object.values(m); };
const E = (uid, id, titel, date, dauer, sport) => ({ uid, id, titel, date, dauer, sport });
const VOR = [E("a", "g", "Grundlage", "2026-12-14", 60, "rad"), E("b", "l", "Lange Ausfahrt", "2026-12-19", 120, "rad"), E("c", "t", "Tempo", "2026-12-16", 45, "lauf"), E("d", "w", "Locker", "2026-12-17", 40, "lauf")];
const NACH = [E("a", "g", "Grundlage", "2026-12-15", 60, "rad"), E("b", "l", "Lange Ausfahrt", "2026-12-19", 90, "rad"), E("e", "x", "Lauf locker", "2026-12-16", 45, "lauf"), E("f", "n", "Schwimmen Technik", "2026-12-18", 30, "schwimm")];
const lauf = () => { const vor = V92.liste(tage(VOR)), nach = V92.liste(tage(NACH)), D = V92.diff(vor, nach); const z = V92.zeilen(D, null, [{ titel: "Tempo", tag: V92.kurz("2026-12-16"), neu: "Lauf locker", grund: "Test am Donnerstag" }]); return { vor, nach, D, z }; };

test("V92.liste und V92.diff: die Einheit hängt nicht aufzählbar dran – JSON und Vergleiche bleiben unverändert", () => {
  const { vor, D } = lauf();
  assert.ok(vor.every((x) => x.e && x.e.teile), "e ist da");
  assert.deepEqual(Object.keys(vor[0]).sort(), ["date", "dauer", "id", "sport", "titel", "uid"].sort());
  assert.ok(!JSON.stringify(vor).includes("teile"));
  assert.deepEqual(Object.keys(D.verschoben[0]).sort(), ["dauer", "nach", "titel", "von", "vorher"]);
  assert.ok(D.verschoben[0].b && D.verschoben[0].b.e, "a/b vorhanden");
});

test("V92.bild: eine Nummer je Änderung; Verschoben, Dauer (Vorher/Neu), Getauscht (Vorher/Neu mit Grund), Entfällt, Hinzugefügt", () => {
  const { D, z } = lauf();
  assert.equal(z.length, 5, "gleiche Änderungen wie in den Textzeilen");
  const B = V92.bild(D, null, []);
  const K = new Map(); for (const b of B) { if (!K.has(b.k)) K.set(b.k, []); K.get(b.k).push(b.was); }
  assert.deepEqual([...K.values()], [["Verschoben"], ["Vorher", "Neu"], ["Vorher", "Neu"], ["Entfällt"], ["Neu"]]);
  const vs = B.find((b) => b.was === "Verschoben");
  assert.equal(vs.name, "Grundlage"); assert.equal(vs.date, "2026-12-14"); assert.equal(vs.nach, "2026-12-15"); assert.equal(vs.min, 60); assert.equal(vs.sport, "rad"); assert.ok(vs.e && vs.e.teile);
  const d = B.filter((b) => b.aktion === "dauer"); assert.deepEqual(d.map((b) => [b.was, b.min]), [["Vorher", 120], ["Neu", 90]]);
  const t = B.filter((b) => b.aktion === "ersetzen"); assert.deepEqual(t.map((b) => [b.was, b.name, b.sport]), [["Vorher", "Tempo", "lauf"], ["Neu", "Lauf locker", "lauf"]]);
  assert.deepEqual(t[1].ziele, ["Test am Donnerstag"], "Grund als kleine Zeile");
  assert.equal(B.find((b) => b.was === "Entfällt").name, "Locker");
  const n = B.find((b) => b.aktion === "hinzufuegen"); assert.equal(n.name, "Schwimmen Technik"); assert.equal(n.sport, "schwimm");
});

test("V92.bild: Verschoben mit kürzerer Dauer trägt vorMin; ein Eintrag, der verschoben und gekürzt ist, erscheint nur einmal", () => {
  const vor = V92.liste(tage([E("a", "g", "Grundlage", "2026-12-14", 60, "rad")])), nach = V92.liste(tage([E("a", "g", "Grundlage", "2026-12-15", 45, "rad")]));
  const D = V92.diff(vor, nach); V92.zeilen(D, null, null);
  const B = V92.bild(D, (t) => (t === "Grundlage" ? "Verfügbarkeit" : null), []);
  assert.equal(B.length, 1); assert.equal(B[0].was, "Verschoben"); assert.equal(B[0].vorMin, 60); assert.equal(B[0].min, 45);
  assert.deepEqual(B[0].ziele, ["Verfügbarkeit"]);
});

test("V92.bild: kurze Gründe aus dem Zielprotokoll hängen an der passenden Einheit (Datum und Titel)", () => {
  const { D } = lauf();
  const B = V92.bild(D, null, [{ date: "2026-12-18", titel: "Schwimmen Technik", text: "Zusätzlich, die Zeit war da" }]);
  assert.deepEqual(B.find((b) => b.name === "Schwimmen Technik").ziele, ["Zusätzlich, die Zeit war da"]);
});

test("Verdrahtung: berichtBauen legt detail und rest ab; das Blatt nimmt das Bild, sonst die Textliste", () => {
  const b = R("js/v66-ui.js"), i = b.indexOf("function berichtBauen"), f = b.slice(i, i + 5200);
  assert.ok(/V92\(\)\.bild\(D0,/.test(f) && /kurzGrund/.test(b) && /rest\.push/.test(f));
  assert.ok(/return \{ mo, am: Date\.now\(\), zeilen, detail, rest,/.test(f));
  const u = R("js/v78-ui.js"), j = u.indexOf("function ergebnisBlatt"), g = u.slice(j, j + 3200);
  assert.ok(/V83UI\.bildHTML\(B\.detail\)/.test(g) && /k4-erg-rest/.test(g) && /k4-erg-l/.test(g), "Bild, Rest und Text als Rückfall");
  const c = R("js/v83-ui.js");
  assert.ok(/U\.bildHTML = \(detail\) => bildHTML\(null, \{ detail \}\)/.test(c));
  assert.ok(/n\.vorMin != null && n\.vorMin !== n\.min/.test(c), "verschoben und gekürzt: Dauer-Pfeil");
});

test("Garmin sofort ist weg: keine Reste im Code, kein Ablauf; Karte und Notiz sagen «nächstes Update (:15)»", () => {
  const code = R("js/eingang.js") + R("js/v83-ui.js") + R("js/v59.js");
  assert.ok(!/sofortAn|sofortSetzen|sofortAnfrage|EG\.sofort|garmin-heute|data-es-sofort/.test(code));
  assert.ok(!fs.existsSync(path.join(__dirname, "..", ".github/workflows/garmin-sofort.yml")));
});

test("Doku: CHANGELOG, plan.md, dateien.md, garmin.md nennen V9.99.32", () => {
  assert.ok(/V9\.99\.32/.test(R("CHANGELOG.md")) && /ergebnis-bild-1\.0/.test(R("CHANGELOG.md")));
  assert.ok(/ergebnis-bild-1\.0/.test(R("docs/anleitung/plan.md")));
  assert.ok(/V9\.99\.32/.test(R("docs/anleitung/dateien.md")));
  assert.ok(/ausgebaut/.test(R("docs/anleitung/garmin.md")));
});

test("sw.js: Cache-Name V9.99.32; Syntax der geänderten Dateien", () => {
  assert.match(R("sw.js"), /const CACHE = "notebook-v99(?:932-ergebnis-bild|933-laktat|934-zyklus-mind|935-umbruch|936-erholung|937-phasenblatt|938-entwicklung|939-planunter|940-umfang|941-heute-enduco|942-reaktionen-ausdauer)-2026-12-11"|const CACHE = "notebook-v99943-analyse-grafik-2026-12-12"|const CACHE = "notebook-v99944-profil-liste-2026-12-12"|const CACHE = "notebook-v99945-profil-blaetter-2026-12-12"|const CACHE = "notebook-v99946-rennen-schritte-2026-12-12"|const CACHE = "notebook-v99947-optionen-heute-2026-12-12"|const CACHE = "notebook-v99948-historie-2026-12-12"|const CACHE = "notebook-v99949-rennen-schwimmen-2026-12-12"|const CACHE = "notebook-v99950-laktat-karte-2026-12-12"|const CACHE = "notebook-v99951-bestleistungen-2026-12-12"|const CACHE = "notebook-v99952-schrift-enduco-2026-12-13"|const CACHE = "notebook-v99953-koerper-2026-12-13"|const CACHE = "notebook-v99954-tagebuch-2026-12-13"|const CACHE = "notebook-v99955-karte-einfach-2026-12-13"|const CACHE = "notebook-v99956-plan-qualitaet-2026-12-13"|const CACHE = "notebook-v99957-status-blatt-2026-12-13"|const CACHE = "notebook-v99958-kalender-karten-2026-12-13"|const CACHE = "notebook-v99959-planvergleich-2026-12-13"|const CACHE = "notebook-v99960-einheit-planen-2026-12-13"|const CACHE = "notebook-v99961-technik-2026-12-14"|const CACHE = "notebook-v99962-trainingsdaten-2026-12-14"|const CACHE = "notebook-v999(?:63-plan|64-abschluss|65-karte-bedienung|66-checkin|67-zahlen|68-monitoring|69-planer-reiter|70-analyse|71-karte-skitour-text|72-effizienz|73-wissen-links|74-karte-zaehlung)-2026-12-14"/);
  for (const f of ["js/v92.js", "js/v66-ui.js", "js/v78-ui.js", "js/v83-ui.js", "js/eingang.js", "js/v59.js", "sw.js"]) execFileSync(process.execPath, ["--check", path.join(__dirname, "..", f)]);
});
