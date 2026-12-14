/* V9.99.54 – Filterpille und Auswahlblatt (filterwahl-1.0), Tagebuch (tagebuch-3.0: Stunden «9:06», Liste wie in den Trainingsdaten), Bibliothek (Stufe über die Pille),
   Labor als Menü mit Blättern (labor-blatt-1.0). Bausteine laufen hier gegen eine Attrappe von Seite und Blatt; das Verhalten im Browser prüft tools/durchklick_labor_tagebuch.py.
   Alle Werte in diesem Test sind erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

/** Attrappe von Seite, Symbolen und Blatt; liefert { win, blaetter } – blaetter = alle geöffneten Blätter (art, html) in der Reihenfolge. */
function welt(opt) {
  opt = opt || {};
  const blaetter = [], aufrufe = { geschlossen: 0 };
  const ov = { hidden: false, dataset: {}, nodes: {}, querySelector(sel) { return this.nodes[sel] || null; }, querySelectorAll(sel) { return this.alle && this.alle[sel] ? this.alle[sel] : []; } };
  const win = {
    V6: { icon: (n, w) => `<svg data-icon="${n}" width="${w}"/>`, sportIcon: (s, w) => `<svg data-sport="${s}" width="${w}"/>` },
    V59: opt.ohneBlatt ? undefined : { blatt: (art, html) => { blaetter.push({ art, html }); ov.dataset.art = art; ov.hidden = false; ov.html = html; return ov; }, schliessen: () => { aufrufe.geschlossen++; ov.hidden = true; } },
    AB: opt.ab,
  };
  const doc = { readyState: "complete", getElementById: (id) => (id === "v59-ov" && !opt.ohneBlatt ? ov : (opt.ids || {})[id] || null), addEventListener() {} };
  class Beob { constructor(f) { Beob.letzter = this; this.f = f; this.aktiv = true; } observe() {} disconnect() { this.aktiv = false; } }
  const ctx = { window: win, document: doc, MutationObserver: Beob, console };
  win.window = win; win.document = doc;
  return { win, doc, ov, blaetter, aufrufe, ctx, Beob };
}
function lade(datei, w) { vm.runInNewContext(R(datei), w.ctx, { filename: datei }); return w; }

/* ---------------- Filterwahl ---------------- */
const OPT = [{ k: "", w: "Alle Sportarten", icon: "analyse" }, { k: "rad", w: "Radfahren", sport: "rad" }, { k: "lauf", w: "Laufen", sport: "lauf" }];

test("Filterwahl: Beschriftung der Auswahl, Pille nur mit Blatt-Gerüst", () => {
  const w = lade("js/filterwahl-ui.js", welt()), FW = w.win.FWUI;
  assert.equal(FW.VERSION, "filterwahl-1.0");
  assert.equal(FW.wort(OPT, "rad"), "Radfahren");
  assert.equal(FW.wort(OPT, ""), "Alle Sportarten");
  assert.equal(FW.wort(OPT, "ski"), "");
  assert.equal(FW.bereit(), true);
  const ohne = lade("js/filterwahl-ui.js", welt({ ohneBlatt: true }));
  assert.equal(ohne.win.FWUI.bereit(), false, "ohne Blatt-Gerüst bleibt die Auswahlliste");
  assert.equal(ohne.win.FWUI.blatt({ optionen: OPT }), null);
  assert.equal(ohne.win.FWUI.pille("view-tagebuch", { text: "x" }), null);
});

test("Filterwahl: Inhalt der Pille mit Symbol, Wort und Filtersymbol; Text wird maskiert", () => {
  const FW = lade("js/filterwahl-ui.js", welt()).win.FWUI;
  const h = FW.pilleInhalt({ text: "A <b>&", sport: "rad" });
  assert.match(h, /data-sport="rad"/);
  assert.match(h, /<span>A &lt;b&gt;&amp;<\/span>/);
  assert.match(h, /data-icon="regler"/);
  assert.match(FW.pilleInhalt({ text: "Alle", icon: "analyse" }), /data-icon="analyse"[\s\S]*data-icon="regler"/);
  assert.ok(!/data-sport|data-icon="analyse"/.test(FW.pilleInhalt({ text: "Alle Stufen" })), "ohne Symbol nur Wort und Filtersymbol");
});

test("Filterwahl: Auswahlblatt mit Haken an der aktuellen Zeile; Antippen schliesst und meldet die Wahl, Zurück meldet die bisherige", () => {
  const w = welt(), FW = lade("js/filterwahl-ui.js", w).win.FWUI, wahl = [];
  const ov = FW.blatt({ titel: "Sportart", optionen: OPT, aktuell: "rad", zurueck: (k) => wahl.push(k) });
  assert.ok(ov);
  assert.equal(w.blaetter[0].art, "filter-wahl");
  const html = w.blaetter[0].html;
  assert.equal((html.match(/role="radio"/g) || []).length, 3, "eine Zeile je Möglichkeit");
  assert.match(html, /data-fw-w="rad" role="radio" aria-checked="true"/);
  assert.match(html, /data-fw-w="lauf" role="radio" aria-checked="false"/);
  assert.equal((html.match(/data-icon="haken"/g) || []).length, 1, "ein Haken");
  assert.match(html, /<h2 id="v59-ov-h" class="sr-only"[^>]*>Sportart<\/h2>/);
  // Klick: Knöpfe der Attrappe
  const knoepfe = ["", "rad", "lauf"].map((k) => ({ dataset: { fwW: k }, onclick: null }));
  ov.alle = { "[data-fw-w]": knoepfe }; ov.nodes[".btn-zurueck"] = { onclick: null };
  // das Blatt wurde schon verdrahtet, bevor die Attrappe ihre Knöpfe kannte – darum noch einmal öffnen
  FW.blatt({ titel: "Sportart", optionen: OPT, aktuell: "rad", zurueck: (k) => wahl.push(k) });
  knoepfe[2].onclick(); ov.nodes[".btn-zurueck"].onclick();
  assert.deepEqual(wahl, ["lauf", "rad"], "Wahl und Zurück (bisherige Auswahl)");
  assert.equal(w.aufrufe.geschlossen, 2, "das Blatt schliesst vor der Rückmeldung");
});

test("Filterwahl: unbekannte aktuelle Auswahl fällt auf die erste Zeile", () => {
  const w = welt(), FW = lade("js/filterwahl-ui.js", w).win.FWUI;
  FW.blatt({ titel: "Stufe", optionen: OPT, aktuell: "ski" });
  assert.match(w.blaetter[0].html, /data-fw-w=""[^>]*aria-checked="true"/);
});

/* ---------------- Tagebuch ---------------- */
test("Tagebuch: Wochenstunden als h:mm (gerundet auf Minuten, nie umgebrochen)", () => {
  const q = R("js/v53-extra.js"), m = /const hm = (\(sec\) => \{[^\n]*\};)/.exec(q);
  assert.ok(m, "Hilfsfunktion hm vorhanden");
  const hm = vm.runInNewContext("(" + m[1].replace(/;$/, "") + ")");
  assert.equal(hm(0), "0:00");
  assert.equal(hm(null), "0:00");
  assert.equal(hm(3600), "1:00");
  assert.equal(hm(9 * 3600 + 6 * 60), "9:06");
  assert.equal(hm(11 * 3600 + 17 * 60 + 40), "11:18", "Sekunden werden gerundet");
  assert.equal(hm(59 * 60 + 29), "0:59");
  assert.match(q, /<b title="\$\{esc\(C\.hmm\(tot\)\)\}">\$\{hm\(tot\)\}<\/b>/, "Spalte zeigt h:mm, der Beschrieb nennt «9 h 6 min»");
});

test("Tagebuch: Sportart über die Pille mit allen Sportarten, Liste wie in den Trainingsdaten, Auswahlliste als Rückfall", () => {
  const q = R("js/v53-extra.js");
  assert.match(q, /\["schwimm", "rad", "lauf", "ski", "wandern", "andere"\]/, "alle Sportarten stehen zur Wahl");
  assert.match(q, /\{ k: "", w: "Alle Sportarten", icon: "analyse" \}/);
  assert.match(q, /FWUI\.pille\("view-tagebuch"/);
  assert.match(q, /FWUI\.blatt\(\{ titel: "Sportart", optionen: SPOPT/);
  assert.match(q, /pille \? "" : `<div class="tb-filter">/, "ohne Baustein bleibt die Auswahlliste");
  assert.match(q, /class="td-e" data-ex=/, "Zeilen wie in den Trainingsdaten, antippen öffnet den Explorer");
  assert.match(q, /class="td-liste tb-liste"/);
  assert.match(q, /store\.set\("sf\.tb\.sport", TB\.sport\)/, "die Wahl bleibt auf dem Gerät gemerkt");
});

/* ---------------- Bibliothek ---------------- */
test("Bibliothek: Stufe über die Pille, fünf Möglichkeiten, Auswahlliste als Rückfall", () => {
  const q = R("js/v65-ui.js");
  const m = /const STUFEN_OPT = (\[.*\]);/.exec(q);
  assert.ok(m, "Möglichkeiten vorhanden");
  const o = JSON.parse(JSON.stringify(vm.runInNewContext(m[1])));
  assert.deepEqual(o.map((x) => x.k), ["alle", "alles", "schwelle", "locker", "offen"]);
  assert.equal(o[0].w, "Alle Stufen");
  assert.match(q, /FWUI\.pille\("view-bibliothek"/);
  assert.match(q, /\$\("bib-stufe"\)\.onchange/, "Rückfall: Auswahlliste");
  assert.match(q, /\$\{pille \? "" : `<label class="sr-only" for="bib-stufe">/);
});

/* ---------------- Labor ---------------- */
const D = {
  ok: true, datum: "2026-12-12", einheiten: 2, note: "Hinweis zur Prüfung.",
  rows: [["Referenzsatz neu gerechnet", "0 Abweichungen"], ["Bewegungszeit ≤ 1 % vom Handwert", "2 von 2"], ["Stufentests vollständig erkannt", "1 von 1"], ["Aktivitäten unverändert", "10 von 10"], ["Laktatwerte ohne Quelle", "0"], ["Nächte mit allen FIT-Dateien", "ab heute Nacht"]],
  einzel: [{ name: "Test A", warum: "Stufentest", wie: "Beispiel", mv: "58 min", hand: "58 min", abw: "+0,00 %", abwOk: true, stufen: "6 von 6", stufenOk: true, grenze: "±3 W" },
    { name: "Test <B>", warum: "", wie: "", mv: "2 h 31 min", hand: "2 h 30 min", abw: "+0,13 %", abwOk: false, stufen: null, stufenOk: null, grenze: null }],
  regeln: [{ name: "Zeitbegriffe", v: "zeit-1.0", text: "Beispieltext" }, { name: "Stufen", v: "stufen-1.0", text: "" }],
};
const AB = { chip: (t, ton) => `<span class="ab-chip ab-chip-${ton}">${t}</span>`, zeilen: (z) => `<ul class="ab-zeilen">${z.map((x) => `<li><button ${x.attr}>${x.titel}</button></li>`).join("")}</ul>` };

test("Labor: Datenbasis als Blatt mit Ergebnis, sechs Kennzahlen und zwei Zeilen dahinter", () => {
  const w = welt({ ab: AB }); w.win.LABOR_DB = D;
  const LA = lade("js/labor-ui.js", w).win.LAUI;
  assert.equal(LA.VERSION, "labor-blatt-1.0");
  const ov = LA.datenbasis();
  assert.ok(ov);
  const b = w.blaetter[0];
  assert.equal(b.art, "labor-db");
  assert.match(b.html, /ab-chip-good">Bestanden</);
  assert.match(b.html, /Letzte Prüfung 12\.12\.2026 · 2 Referenz-Einheiten/);
  assert.equal((b.html.match(/class="la-z"/g) || []).length, 6);
  assert.match(b.html, /<span class="la-n">Bewegungszeit ≤ 1 % vom Handwert<\/span><b class="la-w">2 von 2<\/b>/);
  assert.match(b.html, /data-la="ref"[\s\S]*data-la="ver"/);
  assert.match(b.html, /Hinweis zur Prüfung\./);
  const w2 = welt({ ab: AB }); w2.win.LABOR_DB = Object.assign({}, D, { ok: false });
  lade("js/labor-ui.js", w2).win.LAUI.datenbasis();
  assert.match(w2.blaetter[0].html, /ab-chip-bad">Nicht bestanden</);
});

test("Labor: ohne Daten sagt das Blatt, dass es noch keine Prüfung gibt", () => {
  const w = welt({ ab: AB }), LA = lade("js/labor-ui.js", w).win.LAUI;
  LA.datenbasis();
  assert.match(w.blaetter[0].html, /Noch keine Prüfung des Referenzsatzes/);
});

test("Labor: Einzelprüfungen und Regeln als Listen (Abweichung als Chip, Text maskiert)", () => {
  const LA = lade("js/labor-ui.js", welt({ ab: AB })).win.LAUI;
  const e = LA.einzelHTML(D);
  assert.equal((e.match(/class="la-e"/g) || []).length, 2);
  assert.match(e, /Bewegungszeit 58 min · Handwert 58 min/);
  assert.match(e, /ab-chip-good">\+0,00 %</);
  assert.match(e, /ab-chip-bad">\+0,13 %</, "Abweichung ausserhalb der Grenze ist rot");
  assert.match(e, /Stufen erkannt: 6 von 6 · Grenze ±3 W/);
  assert.match(e, /Test &lt;B&gt;/);
  assert.ok(!/Stufen erkannt: null/.test(e), "ohne Stufentest keine Stufenzeile");
  assert.match(LA.einzelHTML({ einzel: [] }), /Keine Referenz-Einheiten/);
  const r = LA.regelnHTML(D);
  assert.match(r, /<b>Zeitbegriffe<\/b><span class="la-v">zeit-1\.0<\/span>[\s\S]*Beispieltext/);
  assert.equal((r.match(/<small>/g) || []).length, 1, "leerer Regeltext ergibt keine leere Zeile");
  assert.match(LA.regelnHTML({}), /Noch keine Versionen/);
});

test("Labor: Karte zieht ins Blatt und kehrt beim Schliessen an ihren Platz zurück (auch beim Wechsel auf ein anderes Blatt)", () => {
  const w = welt({ ab: AB });
  const eltern = { isConnected: true, eingefuegt: [], insertBefore(n, ref) { this.eingefuegt.push([n, ref]); } };
  const folge = { parentNode: eltern };
  const karte = { parentNode: eltern, nextSibling: folge };
  w.doc.getElementById = ((alt) => (id) => (id === "vg-card" ? karte : alt(id)))(w.doc.getElementById);
  const platz = { isConnected: true, kinder: [], appendChild(n) { this.kinder.push(n); } };
  w.ov.nodes["#la-platz"] = platz; w.ov.nodes[".btn-zurueck"] = { onclick: null };
  const LA = lade("js/labor-ui.js", w).win.LAUI;
  assert.ok(LA.karte("vg-card"));
  assert.equal(w.blaetter[0].art, "labor-karte");
  assert.match(w.blaetter[0].html, /Vorschlag und Enduco über die Wochen/);
  assert.deepEqual(platz.kinder, [karte], "die Karte steht im Blatt");
  // Blatt schliesst → der Beobachter stellt sie zurück
  w.ov.hidden = true; w.Beob.letzter.f();
  assert.deepEqual(eltern.eingefuegt, [[karte, folge]], "zurück an die alte Stelle, vor ihren früheren Nachbarn");
  assert.equal(w.Beob.letzter.aktiv, false, "Beobachter beendet");
  // zweites Mal, Blatt wird durch ein anderes ersetzt (Platz nicht mehr im Dokument)
  w.ov.hidden = false; platz.isConnected = true;
  LA.karte("vg-card"); platz.isConnected = false; w.Beob.letzter.f();
  assert.equal(eltern.eingefuegt.length, 2);
  // doppeltes Zurückstellen tut nichts
  LA.zurueckstellen();
  assert.equal(eltern.eingefuegt.length, 2);
});

test("Labor: Modellversionen als Liste, Export über den bisherigen Knopf", () => {
  const w = welt({ ab: AB });
  let geklickt = 0;
  w.doc.getElementById = ((alt) => (id) => (id === "btn-proof" ? { click: () => geklickt++ } : id === "proof-note" ? { textContent: "Der Export bleibt auf dem Gerät." } : alt(id)))(w.doc.getElementById);
  w.win.LABOR_MODELLE = [["Fitness", "pmc-2.2", "Regeltext", "js/a.js FK.pmc"], ["Puls", "", "", ""]];
  w.ov.nodes[".btn-zurueck"] = { onclick: null };
  const knopf = { onclick: null }; w.ov.nodes['[data-la="proof"]'] = knopf;
  const LA = lade("js/labor-ui.js", w).win.LAUI;
  assert.ok(LA.karte("method-card"));
  const b = w.blaetter[0];
  assert.equal(b.art, "labor-modelle");
  assert.match(b.html, /<b>Fitness<\/b><span class="la-v">pmc-2\.2<\/span>/);
  assert.match(b.html, /<code>js\/a\.js FK\.pmc<\/code>/);
  assert.match(b.html, /<span class="la-v">–<\/span>/, "fehlende Version als Strich");
  assert.match(b.html, /Der Export bleibt auf dem Gerät\./);
  knopf.onclick();
  assert.equal(geklickt, 1, "der bisherige Export-Knopf läuft");
});

/* ---------------- Einbindung ---------------- */
test("Einbindung: Skripte vor v53-extra, je einmal; Offline-Paket; Cache-Name; Menü öffnet Blätter; Karten-Kennungen", () => {
  const h = R("index.html"), s = R("sw.js"), n = (t, x) => t.split(x).length - 1;
  for (const f of ["js/filterwahl-ui.js", "js/labor-ui.js"]) {
    assert.equal(n(h, `<script src="${f}"></script>`), 1, f + " genau einmal");
    assert.ok(s.includes(`"${f}"`), f + " im Offline-Paket");
    assert.ok(fs.existsSync(path.join(__dirname, "..", f)));
  }
  assert.ok(h.indexOf('src="js/filterwahl-ui.js"') < h.indexOf('src="js/v53-extra.js"'), "Pille steht vor Tagebuch");
  assert.ok(h.indexOf('src="js/filterwahl-ui.js"') < h.indexOf('src="js/v65-ui.js"'), "Pille steht vor Bibliothek");
  assert.match(s, /const CACHE = "notebook-v99954-tagebuch-2026-12-13"|const CACHE = "notebook-v99955-karte-einfach-2026-12-13"|const CACHE = "notebook-v99956-plan-qualitaet-2026-12-13"|const CACHE = "notebook-v99957-status-blatt-2026-12-13"|const CACHE = "notebook-v99958-kalender-karten-2026-12-13"|const CACHE = "notebook-v99959-planvergleich-2026-12-13"|const CACHE = "notebook-v99960-einheit-planen-2026-12-13"|const CACHE = "notebook-v99961-technik-2026-12-14"|const CACHE = "notebook-v99962-trainingsdaten-2026-12-14"|const CACHE = "notebook-v999(?:63-plan|64-abschluss|65-karte-bedienung|66-checkin|67-zahlen|68-monitoring|69-planer-reiter|70-analyse|71-karte-skitour-text|72-effizienz|73-wissen-links|74-karte-zaehlung)-2026-12-14"/);
  assert.match(h, /<div class="card w12" id="v56-plan-card">/);
  assert.match(h, /<div id="v56-plan"><\/div>/, "innere Kennung bleibt");
  assert.match(h, /window\.LABOR_DB = \{ ok: P \? !!P\.ok : null/);
  assert.match(h, /window\.LABOR_MODELLE = MODEL_ROWS\(\);/);
  const v7 = R("js/v7-ui.js");
  assert.match(v7, /\["labor", "v56-plan-card", "check", "Enduco-Workouts auf der Uhr"/);
  assert.match(v7, /LAUI\.karte\(id\)/);
  assert.match(R("js/v64-ui.js"), /LAUI\.karte\("mo-woche-card"\)/, "Woche antippen öffnet das Blatt «Woche nach Modell»");
});

test("CSS: Block V9.99.54 ohne Farbwerte und ohne verbotene Muster; Karten nur mit la-menue ausgeblendet", () => {
  const css = R("css/v6.css"), i = css.indexOf("V9.99.54 filterwahl-1.0");
  assert.ok(i > 0, "Block vorhanden");
  const b = css.slice(i);
  assert.ok(/\.fw-pille/.test(b) && /\.fw-slot/.test(b) && /\.la-z\b/.test(b) && /\.la-e\b/.test(b));
  assert.match(b, /#view-labor\.la-menue \.dash > \.card \{ display: none; \}/, "ohne Baustein bleibt die lange Seite stehen");
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(b), "keine Hex-Farben");
  assert.ok(!/rgba\(/.test(b), "kein rgba(");
  assert.ok(!/[;{]\s*inset:/.test(b), "kein inset:");
  assert.ok(!/color-mix/.test(b), "kein color-mix");
});

test("Doku: CHANGELOG, Punkt in offen-nach-v55, dateien.md nennen filterwahl-1.0 und labor-blatt-1.0", () => {
  assert.match(R("CHANGELOG.md"), /## V9\.99\.54 .*labor-blatt-1\.0/);
  assert.match(R("docs/offen-nach-v55.md"), /V9\.99\.54 .*labor-blatt-1\.0/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.99\.54 .*labor-blatt-1\.0/);
});
