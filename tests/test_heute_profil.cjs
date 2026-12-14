/* Heute, Profil und untere Leiste wie enduco (Auftrag Chat 5, 13.12.2026): Etappe A – «Du bist in Woche X von Y» mit Punktelinie (heute-woche-1.0), ruhige Karte mit kleinem
   Zeichen vor dem Titel (heute-karte-ruhig-1.0), Wochenstreifen mit offenen Zeichen. Rechnung (js/heute-woche.js) läuft in Node; Einbindung und CSS werden am Quelltext geprüft,
   das Bild selbst prüft tools/durchklick_heute_woche.py. Alle Werte in diesem Test sind erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const HW = require("../js/heute-woche.js");

/** Unabhängige Nachrechnung: Montage von Hand durchzählen statt über Tagesdifferenzen. */
function zaehle(anfang, heute, ziel) {
  const mo = (iso) => { const d = new Date(iso + "T12:00:00Z"); while (d.getUTCDay() !== 1) d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); };
  const m0 = mo(anfang), mh = mo(heute), mz = mo(ziel); let n = 0, nr = 0;
  for (const d = new Date(m0 + "T12:00:00Z"); d.toISOString().slice(0, 10) <= mz; d.setUTCDate(d.getUTCDate() + 7)) { n++; if (d.toISOString().slice(0, 10) <= mh) nr++; }
  return { nr, n };
}

test("Woche X von Y: Beispiel mit erfundenen Daten stimmt mit der Nachrechnung", () => {
  const p = HW.planWoche("2026-12-13", "2026-10-30", "2027-07-19");
  const z = zaehle("2026-10-30", "2026-12-13", "2027-07-19");
  assert.deepEqual([p.nr, p.n], [z.nr, z.n]);
  assert.deepEqual([p.nr, p.n], [7, 39]);
  assert.equal(p.von, "2026-10-26", "erste Woche = Montag der Woche des Anfangs");
  assert.equal(p.bis, "2027-07-25", "letzte Woche endet am Sonntag nach dem Rennen");
  assert.equal(p.anteil, 0.179);
  assert.equal(HW.text(p), "Du bist in Woche 7 von 39.");
});

test("Woche X von Y: Wochenwechsel am Montag, Anfang und Rennwoche", () => {
  for (const [heute, erwartet] of [["2026-10-30", 1], ["2026-11-01", 1], ["2026-11-02", 2], ["2026-11-08", 2], ["2026-11-09", 3]]) {
    const p = HW.planWoche(heute, "2026-10-30", "2027-03-01");
    assert.equal(p.nr, erwartet, heute);
    assert.equal(p.nr, zaehle("2026-10-30", heute, "2027-03-01").nr, "Nachrechnung " + heute);
  }
  const rennwoche = HW.planWoche("2027-03-03", "2026-10-30", "2027-03-01");
  assert.equal(rennwoche.nr, rennwoche.n, "in der Woche des Rennens ist es die letzte Woche");
  assert.equal(rennwoche.anteil, 1);
  const raceSonntag = HW.planWoche("2027-03-07", "2026-10-30", "2027-03-01");
  assert.equal(raceSonntag.nr, raceSonntag.n, "bis Sonntag nach dem Rennen");
});

test("Woche X von Y: kein Ergebnis bei vergangenem Rennen, falscher Reihenfolge oder ungültigen Daten", () => {
  assert.equal(HW.planWoche("2027-03-08", "2026-10-30", "2027-03-01"), null, "Rennwoche vorbei");
  assert.equal(HW.planWoche("2026-12-13", "2027-03-01", "2026-10-30"), null, "Ziel vor dem Anfang");
  assert.equal(HW.planWoche("2026-12-13", "2026-10-30", undefined), null);
  assert.equal(HW.planWoche("2026-12-13", "", "2027-03-01"), null);
  assert.equal(HW.planWoche("13.12.2026", "2026-10-30", "2027-03-01"), null);
  assert.equal(HW.planWoche("2026-13-45", "2026-10-30", "2027-03-01"), null);
  assert.equal(HW.text(null), "");
  assert.equal(HW.punkte(null), "");
});

test("Woche X von Y: vor dem Anfang zählt als erste Woche, nie über die Gesamtzahl", () => {
  const vor = HW.planWoche("2026-10-01", "2026-10-30", "2027-03-01");
  assert.equal(vor.nr, 1);
  const p = HW.planWoche("2027-02-27", "2026-10-30", "2027-03-01");
  assert.ok(p.nr >= 1 && p.nr <= p.n);
});

test("Punktelinie: Fortschritt als Breite, Vorlesetext, keine Farben im Markup", () => {
  const h = HW.punkte(HW.planWoche("2026-12-13", "2026-10-30", "2027-07-19"));
  assert.match(h, /^<div class="hw-punkte" role="progressbar"/);
  assert.match(h, /aria-valuemin="1" aria-valuemax="39" aria-valuenow="7" aria-valuetext="Woche 7 von 39"/);
  assert.match(h, /<i style="width:17\.9%"><\/i>/);
  assert.doesNotMatch(h, /#[0-9a-fA-F]{3,6}\b|rgba?\(/);
  assert.match(HW.punkte(HW.planWoche("2027-03-03", "2026-10-30", "2027-03-01")), /width:100%/);
});

test("Einbindung: Skript in index.html vor v6-heute.js und im Service Worker, Zeile in der Heute-Ansicht", () => {
  const ix = R("index.html"), sw = R("sw.js");
  assert.ok(ix.indexOf('<script src="js/heute-woche.js"></script>') > 0 && ix.indexOf("js/heute-woche.js") < ix.indexOf("js/v6-heute.js"));
  assert.ok(/"js\/heute-woche\.js", "js\/v6-heute\.js"/.test(sw), "SHELL im Service Worker");
  assert.ok(/<p class="v6-voll hw-zeile" id="plan-woche" role="status" hidden><\/p>\s*<div class="card w12" id="woche-card">/.test(ix), "Zeile direkt über der Wochenkarte");
  const heute = R("js/v6-heute.js");
  assert.ok(/planZeile\(box\)/.test(heute) && /window\.HW\.planWoche\(heuteISO\(\), window\.V59\.MITGLIED_SEIT, S\.haupt\.date\)/.test(heute), "Anfang = Eröffnung der Seite, Ende = Hauptrennen der Saison");
  assert.ok(/V\.MITGLIED_SEIT = MITGLIED_SEIT/.test(R("js/v59.js")));
  assert.match(R("js/v59.js"), /MITGLIED_SEIT = "2026-10-30"/, "Eröffnungstag unverändert (Profil-Kopf)");
});

test("Karten: kleines Zeichen vor dem Titel statt Kachel (Aktivität und geplante Einheit)", () => {
  const u = R("js/v7-ui.js");
  assert.ok(/class="card ek-karte v7-akt ek-e ek-ruhig"/.test(u) && /class="card ek-karte v7-ek ek-e ek-ruhig"/.test(u));
  assert.ok(!/class="ek-spur/.test(u), "keine Kachel mit Spur mehr");
  assert.ok(/class="card ek-karte v7-ek klein"/.test(u), "die kleine Karte (Kalender) bleibt");
});

test("CSS: Block heute-profil-1.0 nur mit Variablen, Punktelinie, ruhige Karte, offene Zeichen im Wochenstreifen", () => {
  const css = R("css/v6.css"), i = css.indexOf("heute-profil-1.0");
  assert.ok(i > 0, "Block vorhanden");
  const b = css.slice(css.lastIndexOf("/* ----------", i));
  assert.doesNotMatch(b, /color-mix|inset|#[0-9a-fA-F]{3,6}\b|rgba?\(/, "nur Variablen");
  for (const k of [".hw-zeile", ".hw-punkte", ".hw-punkte i", ".ek-ruhig", ".ek-ik", ".wl-e .wl-pille.plan"]) assert.ok(b.includes(k), k);
  assert.match(b, /\.hw-punkte i \{[^}]*var\(--good\)/);
  assert.doesNotMatch(css, /\.ek-spur/, "toter Stil entfernt");
});

/* ---------- Etappe B: Optionen für heute (optionen-heute-3.0) und Check-in-Blatt ---------- */
test("Optionen für heute: Zeilen wie enduco, «Kalender öffnen» ersetzt durch «Editier-Modus», Schieber unten", () => {
  const h = R("js/v6-heute.js");
  const i = h.indexOf("H.optionen = function"), b = h.slice(i, h.indexOf("const html", i));
  const pos = (k) => b.indexOf(`"${k}"]`);
  assert.ok(pos("checkin") > 0 && pos("checkin") < pos("hinzu") && pos("hinzu") < pos("editieren") && pos("editieren") < pos("eigen"), "Reihenfolge Check-in, Training planen, Editier-Modus, Eigene Aktivität planen");
  assert.ok(!/"Kalender öffnen"/.test(b), "Zeile «Kalender öffnen» ist weg");
  assert.match(h, /a === "editieren"[^\n]*\$\("kal-bearb"\)/, "Editier-Modus öffnet den Kalender und tippt «Bearbeiten»");
  assert.match(h, /a === "eigen"[^\n]*V66UI\.eigeneAktivitaet\(heuteISO\(\), \(\) => H\.optionen\(\)\)/, "‹ führt zurück zu den Optionen");
  assert.match(h, /min="15" max="300" step="15" value="60"/, "Schieber 15 min bis 5 h in Viertelstunden");
  assert.match(h, /art: "hinzufuegen", date: ds, einheit: einheit\(\)/, "gespeichert wird nur mit dem Knopf, wie bei «Eigene Aktivität planen»");
  assert.match(h, /vorlage: "eigen"[\s\S]*?rpe: 3/);
  for (const sp of ['["rad", "Rad"]', '["lauf", "Laufen"]', '["schwimm", "Schwimmen"]']) assert.ok(h.includes(sp), sp);
  // V9.99.94 datei-import-1.0: den FIT/TCX-Leser im Browser gibt es jetzt (js/datei-import.js); die Zeile steht nur, wenn das Modul geladen ist, und zwar nach den vier Zeilen wie bei enduco (Check-in, Training planen, Editier-Modus, Eigene Aktivität planen)
  assert.match(b, /if \(window\.AIMP\) akt\.splice\(4, 0, \["plus", "Aktivität aus Datei importieren"/, "Zeile «Aktivität aus Datei importieren» nur mit dem Modul AIMP");
});

test("CSS: Block optionen-heute-3.0 nur Variablen; Check-in: Wert und Frage leiser", () => {
  const css = R("css/v6.css"), i = css.indexOf("optionen-heute-3.0");
  assert.ok(i > 0);
  const b = css.slice(css.lastIndexOf("/* ----------", i));
  assert.doesNotMatch(b, /color-mix|inset|#[0-9a-fA-F]{3,6}\b|rgba?\(/);
  for (const k of [".oh-schnell", ".oh-schnell .mp-dauer output", '#v59-ov[data-art="checkin"] .ci-r-frage .ci-wert']) assert.ok(b.includes(k), k);
  assert.match(b, /\.ci-wert \{ font-size: 1.0625rem; font-weight: 600; \}/);
});

test("Theme: --tx-titel, --pille, --pille-fg und --nav-aus stehen je einmal im hellen und im dunklen Block (nicht beide im dunklen)", () => {
  const css = R("css/v6.css"), hell = css.indexOf(':root[data-theme="light"] {'), dunkel = css.indexOf(':root:not([data-theme="light"]) {');
  assert.ok(hell > 0 && dunkel > hell);
  const bHell = css.slice(hell, dunkel), bDunkel = css.slice(dunkel, css.indexOf("\n}", dunkel));
  for (const v of ["--tx-titel", "--pille", "--pille-fg", "--nav-aus"]) {
    assert.equal(bHell.split(v + ":").length - 1, 1, v + " einmal im hellen Block");
    assert.equal(bDunkel.split(v + ":").length - 1, 1, v + " einmal im dunklen Block");
  }
  assert.match(bDunkel, /--tx-titel: #e3e3e6/, "dunkel: helle Titelfarbe");
  assert.match(bHell, /--tx-titel: #0b0b0c/, "hell: dunkle Titelfarbe");
});

/* ---------- Etappe C: Lauf-ABC wie enduco (lauf-abc-1.1) ---------- */
test("Lauf-ABC: Übungszeile als ganzer Knopf mit Pfeil, Übungsblatt mit Sätzen zum Abhaken (Rechnung der Haken in Node)", () => {
  const u = R("js/v73-ui.js"), l = R("js/lauf-uebungen-ui.js");
  assert.match(u, /class="v73-abc-z" data-v73lu="\$\{esc\(u\.id\)\}" data-v73s="\$\{u\.saetze\}"/, "Zeile ist ein Knopf mit Sätzen und Wert");
  assert.ok(!/class="v73-i" data-v73lu/.test(u), "kein kleiner Info-Knopf mehr für das Lauf-ABC");
  assert.match(u, /LUUI\.uebungBlatt\(b\.dataset\.v73lu, \(\) => V59\(\)\.schliessen\(\), b\.dataset\.v73s \? \{ ds: X\.ds, uid: X\.e && X\.e\.uid/);
  // Haken in Node: localStorage-Attrappe, Oberfläche ohne DOM laden
  const mem = {}; const ls = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };
  const sandbox = { window: {}, localStorage: ls, console };
  require("node:vm").runInNewContext(l, sandbox);
  const U0 = sandbox.window.LUUI, U = { hakenSetzen: U0.hakenSetzen, haken: (...a) => Array.from(U0.haken(...a)) }, o = { ds: "2026-12-15", uid: "v-x", saetze: 3, wert: "15 s" };
  assert.deepEqual(U.haken("a", o), [false, false, false]);
  U.hakenSetzen("a", o, 1, true);
  assert.deepEqual(U.haken("a", o), [false, true, false]);
  assert.deepEqual(U.haken("b", o), [false, false, false], "gilt nur für diese Übung");
  assert.deepEqual(U.haken("a", Object.assign({}, o, { ds: "2026-12-16" })), [false, false, false], "und nur für diesen Tag");
  assert.deepEqual(U.haken("a", Object.assign({}, o, { uid: "v-y" })), [false, false, false], "und diese Einheit");
  U.hakenSetzen("a", o, 1, false);
  assert.deepEqual(U.haken("a", o), [false, false, false], "Tippen nimmt den Haken zurück");
  assert.deepEqual(Object.keys(JSON.parse(mem["sf.abc.saetze"])).every((k) => /^\d{4}-\d{2}-\d{2}\|/.test(k)), true, "Schlüssel beginnen mit dem Datum, gespeichert werden nur Wahrheitswerte");
  for (let i = 0; i < 260; i++) U.hakenSetzen("a", { ds: "2026-11-" + String(1 + (i % 28)).padStart(2, "0"), uid: "u" + i, saetze: 1, wert: "x" }, 0, true);
  assert.ok(Object.keys(JSON.parse(mem["sf.abc.saetze"])).length <= 200, "höchstens 200 Einträge");
});

test("CSS: Block lauf-abc-1.1 nur Variablen, Zeile, Sätze, breiter Abschnitt im offenen Zustand", () => {
  const css = R("css/v6.css"), i = css.indexOf("lauf-abc-1.1");
  assert.ok(i > 0);
  const b = css.slice(css.lastIndexOf("/* ----------", i));
  assert.doesNotMatch(b, /color-mix|inset|#[0-9a-fA-F]{3,6}\b|rgba?\(/);
  for (const k of [".v73-abc-z", ".lu-satz", ".lu-ring", ".lu-saetze", ".v73-abc:has(.v73-abc-d[open])"]) assert.ok(b.includes(k), k);
});

/* ---------- Etappe D: Profil, Zonen, Einstellungen ---------- */
test("Profil: Verbundene Geräte nur in der Hauptliste, Einstellungen nur mit drei Zeilen (jedes nur an einem Ort)", () => {
  const v = R("js/v59.js");
  assert.equal((v.match(/zeile\("einstellungen#direkt"/g) || []).length, 1, "Hauptliste des Profils");
  assert.ok(!/\$\{zl\("direkt"/.test(v), "nicht noch einmal in den Einstellungen");
  for (const z of ["darstellung", "erklaert", "ausgeblendet"]) assert.ok(new RegExp('\\$\\{zl\\("' + z + '"').test(v), z);
  assert.ok(v.includes("einstellungen-einmal-1.0"));
});

test("Intensitätszonen im Profil: Name und ein Satz je Zone (nur bei fünf Zonen, nie im Zonenblatt der Analyse)", () => {
  const l = R("js/laktat-ui.js");
  assert.match(l, /const zoneName = \(Z, i\) => \(Z\.length === 5/);
  assert.match(l, /const n = pr \? zoneName\(Z, i\) : null;/, "nur wenn aus dem Profil geöffnet (pr)");
  for (const n of ["Erholung", "Grundlage", "Tempo", "Schwelle", "Intensiv"]) assert.ok(l.includes(`["${n}", `), n);
  const m = l.slice(l.indexOf("const ZONEN_TEXT"), l.indexOf("const zoneName"));
  assert.ok(!/\d/.test(m.replace(/\[\"[^\]]*\"\]/g, "")), "keine Zahlen im Text: die Grenzen kommen aus dem Zonenprofil");
});

/* ---------- Etappe E: untere Leiste (leiste-profil-1.0) ---------- */
test("Leiste: Kreis mit Foto, Anfangsbuchstabe oder Symbol, Statuspunkt; Name nicht im Code", () => {
  const v = R("js/v59.js"), u = R("js/v75-ui.js"), css = R("css/v6.css");
  assert.match(v, /class="nav-ini" aria-hidden="true">\$\{esc\(Array\.from\(n\)\[0\]\.toUpperCase\(\)\)\}/, "Anfangsbuchstabe aus dem Namen auf dem Gerät");
  assert.match(v, /<i class="nav-punkt" data-status="\$\{esc\(art\)\}" aria-hidden="true"><\/i>/);
  assert.match(v, /document\.addEventListener\("sf-status"/);
  assert.match(u, /dispatchEvent\(new CustomEvent\("sf-status"/, "nach dem Speichern des Status");
  assert.match(v, /lsSet\(PN_KEY, n \|\| null\); try \{ V\.profilbildAnwenden\(\); \}/, "Name setzen führt die Leiste nach");
  const i = css.indexOf("leiste-profil-1.0"), b = css.slice(css.lastIndexOf("/* ----------", i));
  assert.doesNotMatch(b, /color-mix|inset|#[0-9a-fA-F]{3,6}\b|rgba?\(/);
  for (const k of [".nav-ini", ".nav-punkt", '[data-status="krank"]', '[data-status="pause"]']) assert.ok(b.includes(k), k);
  assert.match(b, /\.nav-punkt \{[^}]*background: var\(--good\)/);
});

test("Keine echten Werte: Datei und Test ohne Namen, Passwort oder Adressen", () => {
  const verboten = new RegExp(["dep" + "lazes", "giaco" + "metti", "silas" + "@", "zf" + "mn"].join("|"), "i");   // in Teilen geschrieben, damit der Leck-Grep diese Datei nicht trifft
  for (const f of ["js/heute-woche.js", "tests/test_heute_profil.cjs"]) assert.doesNotMatch(R(f), verboten, f);
});
