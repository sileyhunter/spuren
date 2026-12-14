// V9.99.14 Planeinstellungen als flache Liste (Silas 10.12.2026: «fang mit den nächsten Einstellungen an», Vergleich mit den enduco-Bildern):
// Liste statt Folge, grünes «Geändert» an der Zeile, Fuss mit «Plan aktualisieren». Nur Aufbau und Bedienung: Einstellungen, Blätter, Entwurf (V9.97.0) unverändert.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const ohneKommentar = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "");

test("flow(): ohne Seite öffnet die flache Liste, mit Seite (Wochenstunden) bleibt es die Folge", () => {
  const S = R("js/v75-ui.js");
  assert.match(S, /liste: opt\.seite == null && !opt\.folge, assi: false/);
  assert.match(S, /let FLOW = \{ zurueck: null, entwurf: null, entwurfStart: null, liste: false, assi: false \};/);
  // die Aufrufer: Plan verwalten (ohne Seite); Wochenstunden mit Seite «umfang»
  assert.match(R("js/v7-ui.js"), /window\.V75UI\.flow\(\{ zurueck: \(\) => M\.planVerwalten\(\) \}\)/);
  assert.doesNotMatch(R("js/v59.js"), /V75UI\.flow\(/);     // V9.99.24: das Profil hat keine Planeinstellungen-Zeile mehr, nur noch Plan verwalten
  assert.match(R("js/v56.js"), /V75UI\.flow\(\{ seite: "umfang" \}\)/);
});

test("Liste: acht allgemeine Zeilen und je eine Zeile für Laufen, Rad, Schwimmen, Krafttraining und Trainingsumfang, jede öffnet ihr Blatt", () => {
  const S = R("js/v75-ui.js"), i = S.indexOf("const zeilenAllg = "), b = S.slice(i, S.indexOf("const letzte = i === SEITEN.length - 1;"));
  assert.ok(i > 0);
  const reihe = ["sportart", "verf", "verfwoche", "lang", "rennen", "lager", "tests", "garmin"].map((k) => b.indexOf(`data-pe="${k}"`));
  assert.ok(reihe.every((x, k) => x > 0 && (k === 0 || x > reihe[k - 1])), "acht allgemeine Zeilen in dieser Reihenfolge: " + reihe);
  assert.match(b, /zeilenSport = SEITEN\.filter\(\(x\) => x === "lauf" \|\| x === "rad"\)\.map\(sportZeile\)\.join\(""\)/);
  for (const t of ['"Schwimmen"', '"Krafttraining"', '"Trainingsumfang"']) assert.ok(b.includes(t), t);
  assert.match(b, /data-pe-seite="\$\{SEITEN\.indexOf\("umfang"\)\}"/);
  assert.match(b, /Tippe eine Zeile an\. Änderungen sammeln sich hier/);
  assert.match(b, /data-pe-assi>Schritt für Schritt durchgehen</);
  assert.match(S, /ov\.querySelectorAll\("\[data-pe-seite\]"\)\.forEach\(\(b\) => \(b\.onclick = \(\) => seite\(\+b\.dataset\.peSeite\)\)\)/);
  // ohne Liste bleibt «Allgemein» wie bisher (Folge)
  assert.match(b, /<h2 id="v59-ov-h" tabindex="-1">Allgemein<\/h2>/);
});

test("«Geändert» an der Zeile: nur wo die Einstellung im Entwurf wartet; Rennen, Trainingslager, Wochen speichern weiter sofort (kein Schild)", () => {
  const S = R("js/v75-ui.js");
  assert.match(S, /const markeFuer = \(\.\.\.ids\) => \{[\s\S]*?k === id \|\| k\.startsWith\(id \+ "-"\)[\s\S]*?pe-geaendert zeile">Geändert<\/span>/);
  for (const m of ['markeFuer("pe-sportart")', 'markeFuer("pe-lang")', 'markeFuer("pe-garmin")', 'markeFuer("pe-basis-" + sp, "pe-indoor-" + sp)', 'markeFuer("pe-schwimm", "pe-basis-schwimm")',
    'markeFuer("pe-kraft")', 'markeFuer("pe-start", "pe-steigerung")', 'markeFuer("pe-indoor-" + s)', 'markeFuer("pe-basis-" + s)']) assert.ok(S.includes(m), m);
  const i = S.indexOf("const zeilenAllg = "), b = S.slice(i, S.indexOf("if (FLOW.liste)"));
  for (const k of ["verf", "verfwoche", "rennen", "lager", "tests"]) assert.ok(!new RegExp(`data-pe="${k}"[^\\n]*markeFuer`).test(b), "kein Schild an " + k);
  // die Zeile trägt das Schild vor dem Wert
  assert.match(S, /<em>\$\{marke \|\| ""\}\$\{esc\(wert \|\| ""\)\}<\/em>/);
  // das Schild gilt für Kennungen der Sammelstelle (id oder id-…)
  const mark = (P, ...ids) => P.some((k) => ids.some((id) => k === id || k.startsWith(id + "-")));
  assert.ok(mark(["pe-kraft-2026-12-14"], "pe-kraft") && mark(["pe-basis-rad"], "pe-basis-rad") && !mark(["pe-basis-rad"], "pe-basis-lauf") && !mark(["pe-lang"], "pe-lan"));
});

test("Fuss: «Du hast n Änderungen vorgenommen», «Änderungen rückgängig machen», «Plan aktualisieren» nur in der Liste mit Änderungen; Folge behält die Leiste oben", () => {
  const S = R("js/v75-ui.js");
  assert.match(S, /const liste = FLOW\.liste, ueber = liste && i === 0;/);
  assert.match(S, /const entwurfHTML = bn && !liste \? `<div class="pe-entwurf" role="status">/);
  assert.match(S, /Du hast \$\{bn === 1 \? "1 Änderung" : bn \+ " Änderungen"\} vorgenommen\. Du kannst weitere machen, bevor der Plan neu rechnet\./);
  assert.match(S, /<button type="button" class="pe-fuss-link" data-pe-rueck>Änderungen rückgängig machen<\/button>/);
  assert.match(S, /const hauptKnopf = ueber \? \(bn \? `<button type="button" class="btn primary gross" data-pe-akt>Plan aktualisieren \$\{ic\("haken", 18\)\}<\/button>` : ""\)/);
  assert.match(S, /liste && !letzte \? `<button type="button" class="btn primary gross" data-pe-liste>Fertig/);
  assert.match(S, /if \(i > 0\) seite\(liste \? 0 : i - 1\); else if \(FLOW\.assi\) \{ FLOW\.liste = true; FLOW\.assi = false; seite\(0\); \}/);
  assert.match(S, /assi\.onclick = \(\) => \{ FLOW\.liste = false; FLOW\.assi = true; seite\(0\); \}/);
  // Speichern und Neurechnen laufen über dieselben Funktionen wie in der Folge
  assert.match(S, /M\.planAktualisieren = async function \(\)/);
  assert.match(S, /rueck\.onclick = \(\) => \{ M\.entwurfVerwerfen\(\); seite\(i, "Änderungen rückgängig gemacht\."\); \}/);
});

test("Trainingsumfang in der Liste: «Fertig» merkt nur vor und geht zurück zur Liste; in der Folge bleibt «Fertig» = Plan aktualisieren", () => {
  const S = R("js/v75-ui.js"), i = S.indexOf("function umfangBinden"), b = S.slice(i, S.indexOf("/* ---------- Unterblätter"));
  assert.ok(i > 0);
  assert.match(b, /if \(FLOW\.liste\) \{ FLOW\.entwurf = null; FLOW\.entwurfStart = null; seite\(0, L\.length \? "Trainingsumfang vorgemerkt/);
  assert.ok(b.indexOf("if (FLOW.liste) { FLOW.entwurf = null") < b.indexOf("M.planAktualisieren()"), "in der Liste vor dem Neurechnen zurück");
  assert.match(b, /if \(!L\.length && !M\.entwurfAnzahl\(\)\) \{ if \(FLOW\.liste\) seite\(0\); else V59\(\)\.schliessen\(\); return; \}/);
});

test("CSS V9.99.14: Schild, Fussleiste, Link – nur Variablen, keine festen Farben", () => {
  const c = R("css/v6.css"), i = c.indexOf("V9.99.14 planeinstellungen-liste-1.0"), t = ohneKommentar(c.slice(i));
  assert.ok(i > 0, "Block gefunden");
  for (const re of [/\.pe-geaendert\.zeile \{[^}]*background: var\(--ok-bg\); color: var\(--ok-text\)/, /\.blatt-fuss\.pe-fuss, \.v5-overlay > \.te-box > \.blatt-fuss\.pe-fuss \{ flex-wrap: wrap;/,
    /\.pe-fuss-text \{ flex: 1 0 100%;/, /\.pe-fuss-link \{[^}]*text-decoration: underline/, /\.pe-assi \.btn \{[^}]*color: var\(--muted\)/]) assert.match(t, re, String(re));
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(t) && !/rgba?\(/.test(t) && !/[;{]\s*inset:/.test(t) && !/color-mix/.test(t), "keine festen Farben, kein inset, kein color-mix");
  assert.ok(!/\.sub\b/.test(t.replace(/\.pe-[a-z-]+/g, "")), "kein .sub-Selektor");
});

test("Durchklicks und Version: planliste, Cache V9.99.14, CHANGELOG, offene Punkte", () => {
  assert.ok(fs.existsSync(path.join(__dirname, "..", "tools", "durchklick_planliste.py")));
  assert.match(R("tools/durchklick_planentwurf.py"), /data-pe-assi/, "der alte Durchklick geht über «Schritt für Schritt durchgehen»");
  assert.match(R("sw.js"), /const CACHE = "notebook-v99(?:914-planliste|915-rennen-offiziell|917-wochenart-lager|918-coach-fragt|919-ergebnis-liste|920-kopf-klein|921-urlaub|922-einstellungen|923-profil-kopf|924-plan-ort|925-krank-rueckkehr|926-krank-hinweis|927-coach-ueberschuss|928-krank-zyklus|929-coach-genau|930-coach-bild|931-intensitaet|932-ergebnis-bild|933-laktat|934-zyklus-mind|935-umbruch|936-erholung|937-phasenblatt|938-entwicklung|939-planunter|940-umfang|941-heute-enduco|942-reaktionen-ausdauer|943-analyse-grafik|944-profil-liste|945-profil-blaetter|946-rennen-schritte|947-optionen-heute|948-historie|949-rennen-schwimmen|950-laktat-karte|951-bestleistungen|952-schrift-enduco|953-koerper|954-tagebuch|955-karte-einfach|956-plan-qualitaet|957-status-blatt|958-kalender-karten|959-planvergleich|960-einheit-planen|961-technik|962-trainingsdaten|963-plan|964-abschluss|965-karte-bedienung|966-checkin|967-zahlen|968-monitoring|969-planer-reiter|970-analyse|971-karte-skitour-text|972-effizienz|973-wissen-links|974-karte-zaehlung)-2026-12-1[01234]"/);
  assert.match(R("CHANGELOG.md"), /\n## V9\.99\.14 · 10\.12\.2026 · Planeinstellungen als flache Liste/);
  assert.match(R("docs/offen-nach-v55.md"), /\n324\. \*\*V9\.99\.14 /);
  assert.match(R("docs/anleitung/dateien.md"), /\*\*V9\.99\.14 \(Planeinstellungen als flache Liste\)/);
  assert.match(R("docs/anleitung/plan.md"), /planeinstellungen-liste-1\.0 \(V9\.99\.14/);
});
