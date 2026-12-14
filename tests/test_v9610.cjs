// Abnahmetests V9.61.0 (Auftrag «Training planen: Z1, Intensität anschreiben, Layout wie Enduco», Teil A): z1-stufe-1.0, intensitaet-marke-1.0, planen-layout-1.0.
// Alle Zonen und Werte sind erfunden (keine persönlichen Werte im öffentlichen Repository). Aufruf: node --test tests/test_v9610.cjs
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const V64 = require("../js/v64.js");
const V66 = require("../js/v66.js");
const V94 = require("../js/v94.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const SK = {   // erfundenes Zonenprofil
  rad_w: [{ z: "Z1", von: null, bis: 150 }, { z: "Z2", von: 150, bis: 200 }, { z: "Z3", von: 200, bis: 240 }, { z: "Z4", von: 240, bis: 260 }, { z: "Z5", von: 260, bis: null }],
  rad_hf: [{ z: "Z1", von: null, bis: 120 }, { z: "Z2", von: 120, bis: 138 }, { z: "Z3", von: 138, bis: 156 }, { z: "Z4", von: 156, bis: 165 }, { z: "Z5", von: 165, bis: null }],
};

/* ---------- A1: Z1 als Stufe ---------- */
test("Z1-Stufe: ganz oben, Zone z1, nur die Art z1; Unbekanntes bleibt bei der Grundlage", () => {
  const z1 = V94.STUFEN[0];
  assert.equal(z1.k, "z1"); assert.equal(z1.name, "Z1 · Regeneration"); assert.equal(z1.zone, "z1"); assert.deepEqual(z1.arten, ["z1"]);
  assert.ok(z1.text.length > 20 && !z1.unter, "eigener Kurztext, keine Unterstufe");
  assert.equal(V94.stufeVon("z1"), "z1"); assert.equal(V94.stufeVon("unbekannt"), "grundlage"); assert.equal(V94.stufeVon("lang"), "grundlage");
  assert.equal(V66.ARTEN.z1, "Z1"); assert.equal(Object.keys(V66.ARTEN)[0], "z1", "Reihenfolge der Arten = Sortierung: Z1 vorne");
});

test("Z1-Stufe: nur für Rad und Lauf (auch drinnen), mit genau einer Vorlage; Schwimmen und Kraft bekommen keine", () => {
  for (const sp of ["rad", "lauf", "rad_drinnen", "lauf_drinnen"]) {
    const S = V94.stufen(V66.vorlagen(sp)), z = S.find((s) => s.k === "z1");
    assert.ok(z, sp); assert.equal(S[0].k, "z1", `${sp}: Z1 steht zuerst`); assert.equal(z.vorlagen.length, 1, sp);
  }
  for (const sp of ["schwimm", "kraft"]) assert.ok(!V94.stufen(V66.vorlagen(sp)).some((s) => s.k === "z1"), sp);
  assert.deepEqual(V66.vorlagen("rad").filter((v) => v.art === "z1").map((v) => v.id), ["rad_z1"]);
  assert.deepEqual(V66.vorlagen("lauf").filter((v) => v.art === "z1").map((v) => v.id), ["lauf_z1"]);
});

test("Z1-Vorlagen: Rad 30 min bis 2 h (Standard 60), Lauf 30 bis 60 min (Standard 45); Dauer folgt dem Regler über den ganzen Bereich", () => {
  assert.deepEqual(V66.bereich("rad_z1"), { min: 30, max: 120, std: 60, fest: false });
  assert.deepEqual(V66.bereich("lauf_z1"), { min: 30, max: 60, std: 45, fest: false });
  for (const [id, a, b] of [["rad_z1", 30, 120], ["lauf_z1", 30, 60]]) {
    for (let d = a; d <= b; d += 5) {
      const e = V66.einheit({ uid: "x", vorlage: id, dauer: d, quelle: "eigen" }, {});
      assert.equal(e.dauer, d, `${id} ${d}`); assert.equal(e.teile.reduce((s, t) => s + t[1], 0), d, `${id} ${d}: Abschnitte ergeben die Dauer`);
      assert.deepEqual(e.teile.map((t) => t[0]), ["z1", "z1b"], id); assert.equal(e.minuten.hart, 0); assert.equal(e.minuten.mittel, 0); assert.equal(e.schluessel, false);
      assert.equal(e.z1, true, `${id}: gilt wie die Z1-Fassung der Tagesform`);
    }
  }
});

test("Z1-Vorlagen: gleiche Titel und Abschnitte wie die Z1-Fassung, die die Tagesform setzt; Ziele aus dem Profil, nie geraten", () => {
  for (const [vorlage, basis] of [["rad_z1", "rad_locker"], ["lauf_z1", "lauf_locker"]]) {
    const a = V64.einheit(vorlage, { d: 60 }), b = V64.einheit(basis, { d: 60, z1: true });
    assert.equal(a.titel, b.titel, vorlage); assert.deepEqual(a.teile, b.teile, vorlage); assert.deepEqual(a.minuten, b.minuten, vorlage);
  }
  assert.equal(V64.ziel("z1b", "rad", SK), "120–150 W · Puls bis 120", "Rad: 80–100 % der Obergrenze von Z1");
  assert.equal(V64.ziel("z1b", "rad", { rad_w: [] }), null);
  assert.equal(V64.Z1_BAND, 0.8, "V64.Z1_BAND unverändert"); assert.equal(V64.Z1_LAUF_PLUS, 30, "V64.Z1_LAUF_PLUS unverändert");
});

test("Z1-Vorlage verlängert und ersetzt wie bisher: bleibt Z1, die Tagesform fasst sie nicht an", () => {
  const e = V66.einheit({ uid: "x", vorlage: "rad_z1", dauer: 45, quelle: "eigen" }, {});
  const l = V66.verlaengern ? V66.verlaengern(e, 15, {}) : null;
  if (l) { assert.equal(l.dauer, 60); assert.deepEqual(l.teile.map((t) => t[0]), ["z1", "z1b"]); }
  const v83 = R("js/v83.js");
  assert.ok(!/rad_z1|lauf_z1/.test(v83), "der Coach kennt die Z1-Vorlagen nicht (sie stehen nicht in der GANG-Tabelle)");
  assert.match(R("js/v66.js"), /z1: e\.z1 === true/, "Verlängern gibt das Z1-Flag weiter");
});

test("Die Wochenplanung wählt Z1 nie von selbst (alle Modelle, alle Phasen)", () => {
  for (const modell of Object.keys(V64.MODELLE).filter((k) => !V64.MODELLE[k].teile)) {
    for (const phase of ["Grundlage", "Aufbau", "Spezifisch", "Taper"]) {
      for (const stunden of [6, 10, 14]) {
        const w = V64.woche({ woche: "2026-11-16", phase, stunden, modell });
        for (const t of w.tage) for (const e of t.einheiten) assert.ok(!/_z1$/.test(String(e.vorlage || e.id || "")) && !e.z1, `${modell} ${phase} ${stunden} h: ${e.vorlage || e.id}`);
      }
    }
  }
  const quelle = ["js/v64.js", "js/v66.js", "js/v74.js", "js/v83.js", "js/v75.js"].map(R).join("\n");
  const zeilen = quelle.split("\n").filter((z) => /["']rad_z1["']|["']lauf_z1["']/.test(z));
  assert.equal(zeilen.length, 1, "die IDs stehen nur als Schlüssel (ohne Anführungszeichen) in den Tabellen, nie in einer Auswahlliste; einzige Ausnahme ist das Z1-Flag in V64.einheit");
  assert.match(zeilen[0], /e\.z1 = true/);
});

test("Der Coach-Anlass «Tagesform» bleibt: Z1-Fassung von rad_locker wie bisher", () => {
  const e = V64.einheit("rad_locker", { d: 60, z1: true });
  assert.equal(e.titel, "Grundlage (Z1)"); assert.equal(e.z1, true);
  assert.match(R("js/v83.js"), /sp\.z1 = true/);
});

/* ---------- A2: Zone des Hauptteils aus den Abschnitten ---------- */
test("Zonenmarke: aus den Abschnitten der Vorlage abgeleitet, Einrollen und Pausen zählen nicht", () => {
  const z = (teile) => V94.zoneVon(teile).text;
  assert.equal(z([["z1", 10], ["z2", 50]]), "Z2");
  assert.equal(z([["z1", 5], ["z1b", 55]]), "Z1");
  assert.equal(z([["z1", 5], ["z2", 5], ["fatmax", 45], ["z1", 5]]), "Z2 oben (FatMax)");
  assert.equal(z([["z1", 5], ["z2", 10], ["z3", 40], ["z1", 10]]), "Z3");
  assert.equal(z([["z1", 5], ["z2", 10], ["z3o", 40], ["z1", 10]]), "Z3 oben (Sweet Spot)");
  assert.equal(z([["z1", 10], ["z2", 40], ["css", 20]]), "Z2 + Z4", "mehr als 20 min Z2 sind kein Einrollen mehr");
  assert.equal(z([["z1", 10], ["z2", 20], ["css", 30]]), "Z4", "bis 20 min Z2 vor einem längeren harten Teil = Einrollen");
  assert.equal(z([["z1", 5], ["vo2", 30], ["pause", 20]]), "Z5");
  assert.equal(z([["z1", 5], ["z2", 10], ["z3", 12], ["z2", 10], ["z3", 12], ["z1", 5]]), "Z3", "Z2 zwischen harten Blöcken ist Erholung");
  assert.equal(z([["z1", 10], ["z2", 8], ["z3", 1], ["z1", 2], ["z3", 1], ["z1", 2], ["z3", 1], ["z1", 5]]), "Z2 + Z3", "drei kurze Steigerungen machen kein Z3-Training, aber sie stehen dabei");
  assert.equal(z([["z1", 5], ["z2", 10], ["z3o", 20], ["z2", 20], ["z1", 5]]), "Z3 oben (Sweet Spot)", "Z2 danach bis 20 min = Auslaufen");
  assert.equal(z([["z1", 5], ["z2", 10], ["z3o", 20], ["z2", 45]]), "Z2 + Z3 oben (Sweet Spot)", "ein langes Z2 danach bleibt Teil der Einheit");
  assert.equal(z([["test", 60]]), "Test");
  assert.equal(z([["z1", 40]]), "Z1", "ein Abschnitt nur Z1 bleibt Z1");
  assert.equal(z([["renntempo", 10], ["z2", 40]]), "Z2", "Renntempo = knapp unter LT1 = oberes Z2");
  assert.equal(V94.zoneVon([["ohne", 60]]), null); assert.equal(V94.zoneVon([]), null); assert.equal(V94.zoneVon(null), null);
});

test("Zonenmarke: gemischte Vorlagen = tiefste + höchste Zone mit mindestens 20 % der Zeit; darunter fällt weg", () => {
  assert.equal(V94.zoneVon([["z2", 80], ["css", 20]]).text, "Z2 + Z4", "genau 20 % zählt");
  assert.equal(V94.zoneVon([["z2", 81], ["css", 19]]).text, "Z2", "unter 20 % fällt weg");
  assert.equal(V94.zoneVon([["z2", 30], ["z3", 30], ["vo2", 40]]).text, "Z2 + Z5", "höchste und tiefste, nicht jede Zone dazwischen");
  assert.equal(V94.zoneVon([["z2", 40], ["z3", 30], ["z3o", 30]]).text, "Z2 + Z3 oben (Sweet Spot)", "die tiefere Zone steht kurz, die höchste mit ihrem Namen");
  assert.equal(V94.zoneVon([["z2", 30], ["z3", 30], ["vo2", 40]]).plus, true);
  assert.equal(V94.zoneVon([["z2", 50], ["fatmax", 50]]).text, "Z2 oben (FatMax)", "gleiche Zonenfamilie: kein «+»");
  assert.equal(V94.zoneVon([["z3", 50], ["z3o", 50]]).text, "Z3 oben (Sweet Spot)");
  assert.equal(V94.zoneVon([["z2", 80], ["css", 20]]).farbe, "z4", "Farbe = die der höchsten Zone");
  assert.equal(V94.zoneVon([["test", 60]]).farbe, "neuro");
});

test("Zonenmarke: jede echte Vorlage der Seite bekommt aus ihren Abschnitten eine Marke (Rad, Lauf, Schwimmen), nie eine geratene", () => {
  const alle = new Set(["Z1", "Z2", "Z2 oben (FatMax)", "Z3", "Z3 oben (Sweet Spot)", "Z4", "Z5", "Test"]);
  let n = 0;
  for (const sp of ["rad", "lauf", "schwimm"]) for (const v of V66.vorlagen(sp)) {
    const e = V66.einheit({ uid: "x", vorlage: v.id, dauer: v.std, quelle: "eigen" }, { css_s: 100 });
    const Z = V94.zoneVon(e.teile); assert.ok(Z, `${sp} ${v.id}`);
    for (const teil of Z.text.split(" + ")) assert.ok(alle.has(teil), `${v.id}: ${Z.text}`);
    n++;
    if (v.art === "test") assert.equal(Z.text, "Test", v.id);
    if (v.art === "z1") assert.equal(Z.text, "Z1", v.id);
    if (v.art === "fatmax") assert.match(Z.text, /FatMax|^Z2 \+ Z3$/, v.id);      // FatMax-Pyramide hat Z3-Blöcke und ist darum gemischt
    if (v.art === "sweet") assert.match(Z.text, /Sweet Spot/, v.id);
    const z5 = Z.zonen.find((z) => z.kurz === "Z5");
    if (v.art === "vo2max" && z5 && z5.anteil >= 0.2) assert.match(Z.text, /Z5/, v.id);      // wenig VO2max in einem Sweet-Spot-Block (lauf_sweet_vo2) bleibt unter der 20-%-Schwelle
  }
  assert.ok(n >= 30, `geprüfte Vorlagen: ${n}`);
});

test("Zonenmarke einer Stufe: die Zone, die die meisten Vorlagen als Hauptteil haben; Ausreisser ändern sie nicht", () => {
  const marke = (sp, k) => {
    const s = V94.stufen(V66.vorlagen(sp)).find((x) => x.k === k);
    return V94.zoneStufe(s.vorlagen.map((v) => V94.zoneVon(V66.einheit({ uid: "x", vorlage: v.id, dauer: v.std, quelle: "eigen" }, { css_s: 100 }).teile))).text;
  };
  for (const sp of ["rad", "lauf"]) {
    assert.equal(marke(sp, "z1"), "Z1", sp); assert.equal(marke(sp, "grundlage"), "Z2", sp); assert.equal(marke(sp, "fatmax"), "Z2 oben (FatMax)", sp);
    assert.equal(marke(sp, "tempo"), "Z3", `${sp}: Tempo mit Z3 und Z3 oben → die Familie`); assert.equal(marke(sp, "sweet"), "Z3 oben (Sweet Spot)", sp);
    assert.equal(marke(sp, "vo2max"), "Z5", sp); assert.equal(marke(sp, "test"), "Test", sp);
  }
  assert.equal(marke("schwimm", "grundlage"), "Z2"); assert.equal(marke("schwimm", "tempo"), "Z4"); assert.equal(marke("schwimm", "test"), "Test");
  const a = V94.zoneVon([["z2", 60]]), b = V94.zoneVon([["z2", 40], ["css", 20]]), c = V94.zoneVon([["z3", 60]]);
  assert.equal(V94.zoneStufe([a, a, b]).text, "Z2", "zwei von drei Z2 → Z2"); assert.equal(V94.zoneStufe([a, c]).text, "Z3", "Gleichstand → die höhere");
  assert.equal(V94.zoneStufe([]), null); assert.equal(V94.zoneStufe([null]), null);
});

test("Marke in der Oberfläche: Stufenzeile, Vorlagenzeile, Dauerblatt, Einheit-Seite, Wochenliste und Heute-Karte", () => {
  const ui = R("js/v66-ui.js");
  assert.match(ui, /M\.marke = markeHtml/); assert.match(ui, /class="zmarke"/);
  assert.match(ui, /markeStufe\(st\)/, "Stufenzeile");
  assert.match(ui, /const p = profil\(v\); return[^]*p\.marke/, "Vorlagenzeile");
  assert.match(ui, /data-mpmarke/, "Dauerblatt");
  assert.match(ui, /markeHtml\(e\) \|\| \(hk \? P\(\)\.chip\(hk\) : ""\)/, "Karte im Tag/Kalender: Marke, sonst bisheriger Chip");
  assert.match(ui, /<small>\$\{markeHtml\(e\)\}\$\{esc\(z\)\}/, "Zeile der Wochenliste");
  assert.match(R("js/v73-ui.js"), /window\.V66UI\.marke\(X\.e\)/, "Einheit-Seite");
  assert.match(R("js/v7-ui.js"), /window\.V66UI\.marke\(e\)/, "Heute-Karte");
  assert.match(ui, /Zone des Hauptteils/);
});

test("«Über» zeigt deine Grenzen nur, wo das Profil sie kennt (V64.ziel, sonst nichts)", () => {
  const ui = R("js/v66-ui.js");
  assert.match(ui, /const STUFEN_ZIEL = \{ z1: "z1b", grundlage: "z2", fatmax: "fatmax", tempo: "z3", sweet: "z3o", vo2max: "vo2" \}/);
  assert.match(ui, /V64\(\)\.ziel\(k, basis, skalen\(\)/); assert.match(ui, /if \(z\) grenzen = /);
  for (const k of ["z1b", "z2", "fatmax", "z3", "z3o", "vo2"]) assert.ok(V64.ziel(k, "rad", SK), `Rad ${k} mit Profil`);
  for (const k of ["z1b", "z2", "fatmax", "z3", "z3o", "vo2"]) assert.equal(V64.ziel(k, "rad", {}), null, `Rad ${k} ohne Profil: keine Zahl`);
});

/* ---------- A3: Layout wie Enduco ---------- */
test("Layout: Kopf zentriert mit Kachel, Symbole in den Kacheln, Trennlinie vor «Test», Sport-Symbol vor dem Vorlagennamen, «Über» als Karte", () => {
  const ui = R("js/v66-ui.js"), css = R("css/v6.css"), ic = R("js/v6.js");
  assert.match(ui, /function kopfKachel\(/); assert.match(ui, /class="blatt-titel mp-kopf"/);
  assert.equal((ui.match(/kopfKachel\(/g) || []).length >= 3, true, "Stufen- und Vorlagenblatt (beide Fälle) nutzen den Kopf");
  assert.match(ui, /mp-kopf-kachel zone/, "Vorlagenblatt: Kachel in der Farbe der Stufe");
  assert.match(ui, /mp-dauer-titel mp-kopf/, "Dauerblatt");
  assert.match(ui, /st\.k === "test" \? '<li class="mp-trenner"/, "Trennlinie vor Test");
  assert.match(ui, /W\.icon\(STUFEN_SYMBOL\[st\.k\] \|\| "st_grundlage"/, "Symbol in der Kachel");
  assert.match(ui, /<span class="mp-sp-w"[^>]*>\$\{W\.sportIcon\(basis, 20\)\}<\/span>\s*<span class="mp-vt">/, "Sport-Symbol vor dem Vorlagennamen");
  assert.match(ui, /<section class="mp-ueber-karte"><h3 class="abschnitt">Über<\/h3>/);
  for (const k of ["st_z1", "st_grundlage", "st_fatmax", "st_tempo", "st_sweet", "st_vo2", "st_test"]) assert.match(ic, new RegExp(`${k}: '<`), `Symbol ${k}`);
  for (const k of ["z1", "grundlage", "fatmax", "tempo", "sweet", "vo2max", "test"]) assert.match(ui, new RegExp(`${k}: "st_`), `Zuordnung ${k}`);
  for (const sel of [".zmarke", ".mp-kz", ".mp-kopf-kachel", ".mp-kopf-kachel.zone", ".mp-trenner", ".mp-ueber-karte", ".mp-grenzen"]) assert.ok(css.includes(sel + " {"), sel);
  assert.match(css, /\.mp-st-kachel \{[^}]*color: var\(--wk-weiss\)/, "Symbol in der Kachel weiss");
});

test("Stil: neue CSS ohne feste Farben, hell und dunkel über Variablen; Version und Abnahme nachgeführt", () => {
  const css = R("css/v6.css"), neu = css.split("V9.61.0 z1-stufe-1.0")[1];
  assert.ok(neu && neu.length > 500);
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(neu) && !/rgba?\(/.test(neu), "nur Variablen");
  assert.match(neu, /:root\[data-theme="light"\] \.zmarke/, "heller Modus eigens");
  assert.match(neu, /\.mp-ueber-karte \{[^}]*border-radius: 18px/);
  assert.match(R("sw.js"), /notebook-v9(?:6(?:10-zone-stufe|20-stufentest|30-text-diaet|40-tests-automatisch|50-planer-ruhig|60-start-schneller|70-lange-strecken|80-teilen-netz|90-lauftest-wende)|700-werte-im-graf|710-nachher-in-aktivitaet|720-abstecher-weg|730-testumfeld|740-plan-layout|750-anpassung-leise|760-wiedereinstieg|770-coach-auto|780-wetter-plan|790-zeitformat-enduco|800-roboter|810-woche-start|820-quellen-schrift|830-bib-flaeche|850-einheit-roboter|860-plan-einheit|880-heute-schalter|883-brouter-bremse|884-bremse-watchdog|890-plan-anpassung|891-saison-danach|892-skitour-anschluss|900-trainingslager|901-profilbild|902-rennen|903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-/, "Service-Worker-Cache");
  assert.match(R("CHANGELOG.md"), /V9\.61\.0/); assert.match(R("docs/offen-nach-v55.md"), /\b261\b/);
  assert.match(R("CLAUDE.md"), /test_v9610\.cjs/);
});

test("Keine echten Werte in den neuen Teilen (Testdaten erfunden)", () => {
  for (const f of ["js/v94.js", "js/v66-ui.js", "css/v6.css"]) assert.ok(!/Deplazes|Chur\b|giacometti/i.test(R(f)), f);
});
