// Abnahmetests V9.99.29 (tagescoach-1.3, anpassung-genau-1.0): Silas 11.12.2026: «dort fehlt mir die genaue Bezeichnung der Anpassung … ich will sehen: ah, Pace so und so».
// Jede Coach-Option trägt `detail`: was nachher gilt und was vorher galt, mit den Zielen in Zahlen (Pace bzw. Watt und Puls je Abschnittsart). Dazu der Garmin-Weg: Nach dem Annehmen
// einer Änderung an einer heute schon gesendeten Einheit legt die Seite einen Auftrag «heute» an (V66UI.heuteNachfuehren). Alle Werte erfunden. Aufruf: node --test tests/test_v99929.cjs
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const V64 = require("../js/v64.js");
const V66 = require("../js/v66.js");
const V83 = require("../js/v83.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const MO = "2026-11-16", MI = "2026-11-18", FR = "2026-11-20", SA = "2026-11-21", SO = "2026-11-22";
const SK = {   // erfundenes Zonenprofil: Laufen Z2 ab 6:25/km (385 s), Puls Z1 bis 127; Rad nur für die Vergleiche
  rad_w: [{ z: "Z1", von: null, bis: 150 }, { z: "Z2", von: 150, bis: 190 }, { z: "Z3", von: 190, bis: 230 }, { z: "Z4", von: 230, bis: 245 }, { z: "Z5", von: 245, bis: null }],
  rad_hf: [{ z: "Z1", von: null, bis: 120 }, { z: "Z2", von: 120, bis: 135 }, { z: "Z3", von: 135, bis: 150 }, { z: "Z4", von: 150, bis: 160 }, { z: "Z5", von: 160, bis: null }],
  lauf_pace: [{ z: "Z1", von: null, bis: 385 }, { z: "Z2", von: 385, bis: 320 }, { z: "Z3", von: 320, bis: 278 }, { z: "Z4", von: 278, bis: 262 }, { z: "Z5", von: 262, bis: null }],
  lauf_hf: [{ z: "Z1", von: null, bis: 127 }, { z: "Z2", von: 127, bis: 146 }, { z: "Z3", von: 146, bis: 171 }, { z: "Z4", von: 171, bis: 184 }, { z: "Z5", von: 184, bis: null }],
};
const rd = (o) => ({ status: (o && o.status) || "normal", datum: MI, indikatoren: Object.assign({
  erholung: { status: "gut", wert: 72 }, hrv: { status: "im Bereich", wert7: 60 }, rhr: { status: "im Bereich", diff: 0 }, befinden: { status: "nicht angegeben" },
  last: { status: "üblich" }, schlaf: { status: "ausreichend", wert: 7.4 }, atem: { status: "im Bereich" }, haut: { status: "im Bereich" } }, (o && o.ind) || {}) });
const FRISCH = rd(), MITTEL = rd({ ind: { erholung: { status: "mittel", wert: 45 } } });
const MUEDE = rd({ ind: { erholung: { status: "tief", wert: 28 }, befinden: { status: "mittel", skala: 7, muskel: 5, muede: 3, schlaf: 3, stress: 2 } } });

test("Version", () => { assert.equal(V83.VERSIONS.coach, "tagescoach-1.3"); });

/* ---------- Coach ---------- */
const w0 = V64.woche({ woche: MO, phase: "Grundlage", stunden: 10, modell: "polarisiert" });
const tagW = (w, d) => w.tage.find((t) => t.date === d);
function lage(heute, readiness, opt) {
  const o = opt || {};
  const tage = w0.tage.map((t) => {
    const E = t.einheiten.map((e, k) => Object.assign({}, e, { uid: `v-${t.date}-${k}`, quelle: "vorschlag", vorlage: e.id }));
    return { date: t.date, mo: MO, einheiten: E, plan: E, gesperrt: false, rennen: false, vorbei: t.date < heute, verf: (o.verf && o.verf[t.date]) || null, ampel: null, ctx: {}, erledigt: (o.erledigt && o.erledigt[t.date]) || [],
      phase: "Grundlage", erholung: false, laufGrenze: null };
  });
  return { heute, tage, days: [], ampelHeute: null, aktivitaeten: [], entscheide: [], readiness, skalen: SK };
}
const gang = (L) => V83.pruefen(L).vorschlaege.filter((p) => p.anlass === "gang");

test("Lauf müde: oberes Z1 – Neu mit Pace und Puls, Vorher mit Z2-Pace und Puls", () => {
  const p = gang(lage(FR, MUEDE))[0], d = p.optionen[0].detail;
  assert.ok(Array.isArray(d) && d.length === 2, JSON.stringify(d));
  const kern = (x) => ({ was: x.was, date: x.date, titel: x.titel, ziele: x.ziele });   // ab V9.99.30 tragen die Einträge zusätzlich Felder für die Grafik (siehe test_v99930)
  assert.deepEqual(kern(d[0]), { was: "Neu", date: FR, titel: "«Lauf locker (Z1)» 45 min", ziele: ["oberes Z1: 6:25–6:55/km · Puls bis 127"] });
  assert.equal(d[1].was, "Vorher"); assert.equal(d[1].titel, "«Lauf locker» 45 min");
  assert.deepEqual(d[1].ziele, ["Z2: 6:25–5:20/km · Puls 127–146"], "Vorher: das Z2 der Einheit, wie es die Einheit-Seite zeigt");
});

test("Rad müde: oberes Z1 in Watt, länger – Neu und Vorher mit Watt und Puls", () => {
  const p = gang(lage(MI, MUEDE))[0], d = p.optionen[0].detail;
  assert.equal(d[0].was, "Neu"); assert.match(d[0].titel, /^«Grundlage \(Z1\)» 1 h 30 min$/); assert.deepEqual(d[0].ziele, ["oberes Z1: 120–150 W · Puls bis 120"]);
  assert.equal(d[1].was, "Vorher"); assert.match(d[1].titel, /^«Grundlage \(FatMax\)» 1 h 15 min$/); assert.deepEqual(d[1].ziele, ["Z2: 150–190 W · Puls 120–135", "FatMax: 170–190 W · Puls 128–135"]);
});

test("ohne Zonenprofil keine Zahlen (nie geraten), die Titel bleiben", () => {
  const L = lage(MI, MUEDE); L.skalen = null;
  const d = gang(L)[0].optionen[0].detail;
  assert.ok(d.length === 2 && d.every((x) => Array.isArray(x.ziele) && x.ziele.length === 0), JSON.stringify(d));
  assert.match(d[0].titel, /Grundlage \(Z1\)/);
});

test("Dauer, Entfernen, Verschieben: Beschreibung je Aktion; die Ziele bleiben bei der Dauer gleich", () => {
  const E = (d, titel, vorlage, dauer, uid) => ({ uid, titel, vorlage, id: vorlage, sport: "rad", dauer, quelle: "vorschlag" });
  const U = V66.einheit({ uid: "u1", vorlage: "rad_lang", dauer: 210, quelle: "vorschlag" }, {});
  const T = [{ date: SA, einheiten: [Object.assign({}, U, { uid: "u1", vorlage: "rad_lang", quelle: "vorschlag" })], plan: [], phase: "Grundlage" }];
  const dauer = V83.beschreibe({ aktionen: [{ art: "dauer", date: SA, uid: "u1", dauer: 150 }] }, T, SK);
  assert.deepEqual(dauer.map((x) => x.was), ["Neu", "Vorher"]);
  assert.match(dauer[0].titel, /«[^»]+» 2 h 30 min$/); assert.match(dauer[1].titel, /«[^»]+» 3 h 30 min$/);
  assert.ok(dauer[0].ziele.length >= 1 && dauer[0].ziele.every((z) => /W/.test(z)), JSON.stringify(dauer[0]));
  const weg = V83.beschreibe({ aktionen: [{ art: "entfernen", date: SA, uid: "u1" }] }, T, SK); assert.equal(weg[0].was, "Entfällt");
  const vs = V83.beschreibe({ aktionen: [{ art: "verschieben", date: SA, uid: "u1", nach: "2026-11-22" }] }, T, SK);
  assert.equal(vs[0].was, "Verschoben"); assert.match(vs[0].titel, /von Sa auf So$/);
  assert.deepEqual(V83.beschreibe({ aktionen: [{ art: "dauer", date: SA, uid: "fehlt", dauer: 90 }] }, T, SK), [], "unbekannte Einheit: nichts erfunden");
  assert.deepEqual(V83.beschreibe(null, T, SK), []); assert.deepEqual(V83.beschreibe({ aktionen: [] }, [], SK), []);
});

test("jede Option der Lage trägt `detail` (auch Tauschen, Locker, Kürzen): nie undefined, keine NaN", () => {
  const L = lage(MI, MUEDE), R0 = V83.pruefen(L);
  for (const p of R0.vorschlaege) for (const o of p.optionen) { assert.ok(Array.isArray(o.detail), p.id); assert.ok(!/NaN|undefined/.test(JSON.stringify(o.detail)), JSON.stringify(o.detail)); }
});

test("Entscheid enthält `detail` nicht (nur abgeleitet, nichts gespeichert)", () => {
  const p = gang(lage(FR, MUEDE))[0], e = V83.eintrag(p, { status: "angenommen", option: 0, jetzt: "2026-11-20T07:00:00Z" });
  assert.ok(!("detail" in e) && !JSON.stringify(e).includes("Puls bis"));
  assert.equal(V83.eintragPruefen(e), null);
});

/* ---------- Oberfläche und Garmin ---------- */
test("Oberfläche: die Karte zeigt Neu und Vorher mit den Zielen, die zweite Option sichtbar; nach dem Annehmen geht ein Auftrag «heute» an Garmin", () => {
  const ui = R("js/v83-ui.js"), g = R("js/v66-ui.js");
  assert.ok(ui.includes("co-bild") && ui.includes("bildHTML"), "Karte: Beschreibung der Anpassung (ab V9.99.30 als Bild-Zeilen)");
  assert.ok(/U66\(\)\.heuteNachfuehren/.test(ui), "nach Annehmen und Rückgängig: Garmin nachführen");
  assert.ok(g.includes("M.heuteNachfuehren = async function") && g.includes("M.heuteAufUhr"), "V66UI: Garmin nachführen und Anzeige");
  assert.ok(/garminAuftragSpeichern\(ds, "heute"/.test(g), "Auftrag «heute»");
  assert.ok(g.includes('"geaendert"') || g.includes("geaendert"), "nur geänderte Fassungen");
  assert.ok(R("css/v6.css").includes(".co-bild"));
});

test("Garmin: nur heute, nur bis 22:30, nur Einheiten, die schon auf der Uhr sind – sonst nichts senden", () => {
  const g = R("js/v66-ui.js"), i = g.indexOf("M.heuteNachfuehren = async function"), f = g.slice(i, i + 2600);
  assert.ok(/garminHeute\(ds\)/.test(f), "bis 22:30");
  assert.ok(/gesendet\(\)\.filter\(\(g\) => g && g\.date === ds && !g\.entfernt\)/.test(f), "nur, was schon in Garmin ist");
  assert.ok(/if \(!G\.length\) return null/.test(f), "nichts auf der Uhr: nichts senden");
  assert.ok(/entwurf/.test(f), "nie aus dem Bearbeiten-Modus");
});

test("Texte: das Update läuft stündlich (nicht mehr «13, 15, 17, 19, 21 oder 23 Uhr»)", () => {
  assert.ok(!R("js/v66-ui.js").includes("um 13, 15, 17, 19, 21 oder 23 Uhr"));
  assert.ok(/stündlich/.test(R("js/v66-ui.js")));
});

test("sw.js: Cache-Name V9.99.29", () => {
  assert.match(R("sw.js"), /notebook-v99(?:929-coach-genau|930-coach-bild|931-intensitaet|932-ergebnis-bild|933-laktat|934-zyklus-mind|935-umbruch|936-erholung|937-phasenblatt|938-entwicklung|939-planunter|940-umfang|941-heute-enduco|942-reaktionen-ausdauer|943-analyse-grafik|944-profil-liste|945-profil-blaetter|946-rennen-schritte|947-optionen-heute|948-historie|949-rennen-schwimmen|950-laktat-karte|951-bestleistungen|952-schrift-enduco|953-koerper|954-tagebuch|955-karte-einfach|956-plan-qualitaet|957-status-blatt|958-kalender-karten|959-planvergleich|960-einheit-planen|961-technik|962-trainingsdaten|963-plan|964-abschluss|965-karte-bedienung|966-checkin|967-zahlen|968-monitoring|969-planer-reiter|970-analyse|971-karte-skitour-text|972-effizienz|973-wissen-links|974-karte-zaehlung)-2026-12-1[01234]/);
});
test("Syntax aller geänderten Dateien", () => {
  for (const f of ["js/v83.js", "js/v83-ui.js", "js/v66-ui.js", "sw.js"]) execFileSync(process.execPath, ["--check", path.join(__dirname, "..", f)]);
});
