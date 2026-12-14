/* V9.99.39 – Plan-Unterseiten als Zeilen und Blätter (plan-unter-1.0): Testkalender, Trainingsmodell, Aufbau-Check (js/plan-unter.js, Einbindung in index.html und js/v64-ui.js).
   Alle Werte in diesem Test sind erfunden. Gerechnet wird in plan-unter.js nichts; geprüft werden Status, Anordnung, Texte hinter dem Blatt und die Einbindung. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const PU = require("../js/plan-unter.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("Version und Chip: nur bekannte Töne, Text wird maskiert", () => {
  assert.equal(PU.VERSION, "plan-unter-1.0");
  assert.match(PU.chip("passt", "good"), /ab-chip-good/);
  assert.match(PU.chip("geplant", "info"), /ab-chip-info/);
  assert.match(PU.chip("x", "gibtsnicht"), /ab-chip-muted/);
  assert.ok(!PU.chip("<b>x</b>", "warn").includes("<b>"));
});

test("Teststatus: erledigt, als Nächstes, verpasst, geplant, Vorschlag (wie die frühere Tabelle)", () => {
  assert.deepEqual(PU.testStatus({ done: true, date: "2026-12-01" }, { naechster: true }), { art: "erledigt", text: "erledigt", ton: "good" });
  assert.equal(PU.testStatus({ date: "2026-12-17" }, { naechster: true }).text, "als Nächstes");
  assert.equal(PU.testStatus({ date: "2026-12-01" }, { vorbei: true }).text, "verpasst");
  assert.equal(PU.testStatus({ date: "2026-12-01" }, { heute: "2026-12-11" }).text, "verpasst");
  assert.equal(PU.testStatus({ date: "2026-12-20", status: "geplant" }, {}).text, "geplant");
  assert.equal(PU.testStatus({ date: "2026-12-20", status: "vorschlag" }, {}).text, "Vorschlag");
  assert.equal(PU.testStatus({ date: "2026-12-20" }, {}).ton, "muted");
});

test("Testliste: eine Zeile je Test mit Name, Datum, Status-Chip; «Tag passt nicht» als zweiter Chip; leer gibt einen Hinweis", () => {
  const rows = [{ name: "CSS-Test", datum: "Do 17.12.2026", status: { text: "als Nächstes", ton: "warn" } },
    { name: "Stufentest Rad", datum: "Sa 26.12.2026", status: { text: "Vorschlag", ton: "muted" }, kollision: "nur Laufen eingestellt" }];
  const h = PU.testListe(rows, "›");
  assert.equal((h.match(/data-tk="/g) || []).length, 2);
  assert.match(h, /CSS-Test[\s\S]*Do 17\.12\.2026[\s\S]*als Nächstes/);
  assert.equal((h.match(/Tag passt nicht/g) || []).length, 1, "nur beim Test mit Widerspruch");
  assert.match(PU.testListe([]), /Noch keine Tests/);
});

test("Testblatt: Warum, Regel; Widerspruch mit Wochenplan und Vorschlag; verpasst mit Ersatztermin; nichts ohne dein Ja", () => {
  const basis = { name: "Laktat-Check", datum: "Di 29.12.2026", status: { text: "Vorschlag", ton: "muted" }, grund: "Kurzcheck 10 min", regel: "testplan-1.0", zurueck: "‹" };
  const a = PU.testBlatt(basis);
  assert.match(a, /<h2 id="v59-ov-h"[^>]*>Laktat-Check/);
  assert.match(a, /Warum[\s\S]*Kurzcheck 10 min \(testplan-1\.0\)/);
  assert.ok(!/Tag passt nicht/.test(a));
  const b = PU.testBlatt(Object.assign({}, basis, { kollision: "nur Laufen eingestellt", plan: "Mi 30.12.2026", ersatz: "Do 31.12.2026" }));
  assert.match(b, /Tag passt nicht: nur Laufen eingestellt\. Im Wochenplan: Mi 30\.12\.2026\. Vorschlag: Do 31\.12\.2026\./);
  const c = PU.testBlatt(Object.assign({}, basis, { kollision: "nur Laufen eingestellt", plan: "Mi 30.12.2026", ersatz: "Mi 30.12.2026" }));
  assert.ok(!/Vorschlag: Mi/.test(c), "Ersatz gleich dem Termin im Plan: nicht doppelt");
  const d = PU.testBlatt(Object.assign({}, basis, { verpasst: true, ersatz: "Fr 1.1.2027" }));
  assert.match(d, /Ersatztermin-Vorschlag: Fr 1\.1\.2027 – eingeplant wird nur mit deinem Ja\./);
  const e = PU.testBlatt(Object.assign({}, basis, { plan: "Mi 30.12.2026" }));
  assert.match(e, /Im Wochenplan: Mi 30\.12\.2026\./);
  assert.ok(!/NaN|undefined/.test(a + b + c + d + e));
  assert.ok(!/<script/.test(PU.testBlatt(Object.assign({}, basis, { grund: "<script>x</script>" }))), "Texte werden maskiert");
});

test("Modellliste: Name und eine Zeile, Marke und Chip beim gewählten; Blatt mit Bestandteilen, Wechseldatum und Wahlknopf", () => {
  const M = [{ id: "kombiniert", name: "Winter polarisiert", kurz: "Bis zum Wechsel polarisiert.", standard: true, quellen: 4, teile: [{ name: "Polarisiert", kurz: "Fast alles locker." }, { name: "Rennspezifisch", kurz: "Tempo-Einheiten." }] },
    { id: "pyramidal", name: "Pyramidal", kurz: "Mehr Mitte als hart.", quellen: 1, teile: [] }];
  const l = PU.modellListe(M, "kombiniert", "›");
  assert.equal((l.match(/data-mm="/g) || []).length, 2);
  assert.equal((l.match(/pu-rad an/g) || []).length, 1, "eine Marke");
  assert.match(l, /gewählt/); assert.match(l, /Standard/);
  const b = PU.modellBlatt(M[0], { gewaehlt: false, mitWechsel: true, wechsel: "2027-02-01", zurueck: "‹" });
  assert.match(b, /Besteht aus[\s\S]*Polarisiert[\s\S]*Rennspezifisch/);
  assert.match(b, /name="w" value="2027-02-01" required/);
  assert.match(b, /data-mm-wahl="kombiniert">Dieses Modell wählen/);
  assert.match(b, /4 Studien/);
  const g = PU.modellBlatt(M[1], { gewaehlt: true, mitWechsel: false });
  assert.match(g, /data-mm-wahl="pyramidal" disabled>Gewählt/);
  assert.ok(!/name="w"/.test(g) && !/Besteht aus/.test(g) && /1 Studie /.test(g));
  const k = PU.modellBlatt(M[0], { gewaehlt: true, mitWechsel: true, wechsel: "2027-02-01" });
  assert.ok(!/disabled/.test(k) && /Datum übernehmen/.test(k), "gewähltes Modell mit Wechseldatum: Datum lässt sich ändern");
});

test("Intensität je Sportart: Zeilen mit Wert; Blatt mit drei Stufen, gewählte markiert", () => {
  const z = PU.intensitaetListe([{ sp: "rad", name: "Rad", text: "bis Schwelle" }, { sp: "lauf", name: "Laufen", text: "alles" }], "›");
  assert.match(z, /data-mi="rad"[\s\S]*Rad[\s\S]*bis Schwelle/);
  const b = PU.intensitaetBlatt("Rad", [{ id: "locker", text: "nur locker", hilfe: "a" }, { id: "schwelle", text: "bis Schwelle", hilfe: "b" }, { id: "alles", text: "alles", hilfe: "c" }], "schwelle", "Hinweis", "‹");
  assert.equal((b.match(/data-mi-w="/g) || []).length, 3);
  assert.match(b, /data-mi-w="schwelle" aria-pressed="true"/);
  assert.match(b, /data-mi-w="locker" aria-pressed="false"/);
  assert.equal((b.match(/pu-rad an/g) || []).length, 1);
});

test("Aufbau-Check: Kennzahlzeilen, Kurve aus Wochenreihe, geplante Läufe mit Chip", () => {
  const kz = PU.aufbauKz({ naechster: "12,9", laengster: "11,8", woche: "21,1", fuer: "ab morgen" });
  assert.equal((kz.match(/class="td-kz ab-kz"/g) || []).length, 3);
  assert.match(kz, /12,9<\/b><i>km/); assert.match(kz, /höchstens, ab morgen/);
  assert.ok(!/aria-pressed/.test(kz), "kein Umschalter");
  assert.match(PU.aufbauKz({ naechster: null, laengster: null, woche: "0", fuer: "heute" }), /<b>–<\/b>/, "ohne Lauf in 30 Tagen: Strich statt Zahl");
  const reihe = [], tage = ["2026-09-21", "2026-09-28", "2026-10-05", "2026-10-12", "2026-10-19", "2026-10-26"];
  tage.forEach((d, i) => reihe.push({ iso: d, v: 10 + i * 3 }));
  const svg = PU.aufbauKurve(reihe, (v) => String(v), "Laufen je Woche", (v) => v + " km");
  assert.match(svg, /^<svg class="kv-svg"/);
  assert.match(svg, /kv-mt[^>]*>25 km</, "letzter Wert mit Einheit");
  assert.equal((svg.match(/<circle class="kv-p /g) || []).length, 6);
  assert.match(PU.aufbauKurve([{ iso: "2026-09-21", v: 3 }]), /Noch zu wenig Wochen/);
  assert.ok(!/NaN|undefined/.test(PU.aufbauKurve(reihe.map((p) => ({ iso: p.iso, v: 0 })), String)), "alles null: keine NaN");
  const l = PU.laeufeListe([{ titel: "Langer Lauf", sub: "So 13.12. · 1 h 30 min · ≈ 15,4 km", chip: { text: "über 12,9 km", ton: "warn" } }, { titel: "Lauf locker", sub: "x", chip: { text: "passt", ton: "good" } }]);
  assert.equal((l.match(/class="ab-z pu-r"/g) || []).length, 2);
  assert.match(l, /ab-chip-warn[^>]*>über 12,9 km/); assert.match(l, /ab-chip-good[^>]*>passt/);
});

test("Skript in index.html (nach entwicklung-ui, einmal) und im Offline-Paket; Cache-Name", () => {
  const h = R("index.html");
  const tag = '<script src="js/plan-unter.js"></script>';
  assert.equal(h.split(tag).length - 1, 1);
  assert.ok(h.indexOf(tag) > h.indexOf('<script src="js/entwicklung-ui.js"></script>'));
  assert.ok(R("sw.js").includes('"js/plan-unter.js"'));
  assert.match(R("sw.js"), /const CACHE = "notebook-v99(?:939-planunter|940-umfang|941-heute-enduco|942-reaktionen-ausdauer)-2026-12-11"|const CACHE = "notebook-v99943-analyse-grafik-2026-12-12"|const CACHE = "notebook-v99944-profil-liste-2026-12-12"|const CACHE = "notebook-v99945-profil-blaetter-2026-12-12"|const CACHE = "notebook-v99946-rennen-schritte-2026-12-12"|const CACHE = "notebook-v99947-optionen-heute-2026-12-12"|const CACHE = "notebook-v99948-historie-2026-12-12"|const CACHE = "notebook-v99949-rennen-schwimmen-2026-12-12"|const CACHE = "notebook-v99950-laktat-karte-2026-12-12"|const CACHE = "notebook-v99951-bestleistungen-2026-12-12"|const CACHE = "notebook-v99952-schrift-enduco-2026-12-13"|const CACHE = "notebook-v99953-koerper-2026-12-13"|const CACHE = "notebook-v99954-tagebuch-2026-12-13"|const CACHE = "notebook-v99955-karte-einfach-2026-12-13"|const CACHE = "notebook-v99956-plan-qualitaet-2026-12-13"|const CACHE = "notebook-v99957-status-blatt-2026-12-13"|const CACHE = "notebook-v99958-kalender-karten-2026-12-13"|const CACHE = "notebook-v99959-planvergleich-2026-12-13"|const CACHE = "notebook-v99960-einheit-planen-2026-12-13"|const CACHE = "notebook-v99961-technik-2026-12-14"|const CACHE = "notebook-v99962-trainingsdaten-2026-12-14"|const CACHE = "notebook-v999(?:63-plan|64-abschluss|65-karte-bedienung|66-checkin|67-zahlen|68-monitoring|69-planer-reiter|70-analyse|71-karte-skitour-text|72-effizienz|73-wissen-links|74-karte-zaehlung)-2026-12-14"/);
});

test("Testkalender in index.html: Liste statt Tabelle, Blatt je Test, Warnungen bleiben sichtbar, Abwesenheiten und Regeln hinter Zeilen", () => {
  const h = R("index.html");
  assert.ok(!/<table class="t" id="t-tests"/.test(h), "keine Tabelle mehr");
  assert.match(h, /<div id="t-tests"><\/div>/);
  const f = h.slice(h.indexOf("function drawTests()"), h.indexOf("function calEvents("));
  assert.match(f, /PU\.testListe\(rows/);
  assert.match(f, /PU\.testStatus\(t, \{ naechster: t === next, vorbei: pd\(t\.date\) < today \}\)/);
  assert.match(f, /V59\.blatt\("test", PU\.testBlatt/);
  assert.match(f, /class="verdict warn">\$\{esc\(k\.text\)\}/, "Regelverstösse bleiben auf der Seite");
  assert.match(f, /Kein Test: \$\{esc\(x\.text\)\}/, "Sperre nach Krankheit bleibt auf der Seite");
  assert.match(f, /data-tpa/); assert.match(f, /data-tpr/);
  assert.match(f, /abwBlatt\(\)/, "nach dem Speichern zeichnet das Blatt neu");
  assert.match(f, /Kurz-Checks am besten am Ende einer lockeren Woche/, "der frühere Kopftext steht im Regelblatt");
  assert.match(f, /CSS alle 6–8 Wochen am gleichen Wochentag/, "Regeltext vollständig");
  assert.match(f, /data-tpx/); assert.match(f, /tp-sp-form/);
  assert.match(f, /kollision: a\.kollision \|\| null/);
});

test("Trainingsmodell und Aufbau-Check in js/v64-ui.js: Bausteine, Auswahl erst mit «Übernehmen», alle Texte bleiben", () => {
  const u = R("js/v64-ui.js");
  const m = u.slice(u.indexOf("function modellZeichnen()"), u.indexOf("/* ---------- Aufbau-Check"));
  assert.match(m, /PU\(\)\.modellListe\(modelle, st\.m/);
  assert.match(m, /PU\(\)\.intensitaetListe\(/);
  assert.match(m, /data-mo-ok/); assert.match(m, /Direkt speichern/, "Speicherhinweis bleibt (im Blatt)");
  assert.match(m, /UI\(\)\.Inbox\.upsert\("modell"/, "gespeichert wie zuvor");
  assert.match(m, /intensitaet\[sp\] = V\.STUFEN\.includes\(st\.i\[sp\]\) \? st\.i\[sp\] : "alles"/);
  assert.match(m, /\/\^\\d\{4\}-\\d\{2\}-\\d\{2\}\$\/\.test\(w\)/, "Wechseldatum wird geprüft");
  assert.match(m, /V85UI\.zeichnen/, "Vorschau «Automatisch» bleibt");
  assert.match(m, /data-wissen="modelle"/);
  assert.ok(!/<input type="radio" name="m"/.test(m), "keine Radio-Liste mehr");
  const a = u.slice(u.indexOf("function aufbauZeichnen()"), u.indexOf("/* ---------- Wissen ---------- */"));
  assert.match(a, /PU\(\)\.aufbauKz\(/);
  assert.match(a, /PU\(\)\.aufbauKurve\(/);
  assert.match(a, /AB\(\)\.seg\(\[\["lauf", "Laufen"\], \["schwimm", "Schwimmen"\], \["rad", "Rad"\]\]/);
  assert.match(a, /PU\(\)\.laeufeListe\(planZ\)/); assert.match(a, /PU\(\)\.laeufeListe\(sprZ\)/);
  assert.match(a, /Frandsen et al\. 2025/, "Quelle bleibt im Blatt «So wurde gerechnet»");
  assert.match(a, /Verletzungsrate/, "Studienzahl bleibt in der Zeile");
  assert.match(a, /data-wissen="aufbau"/);
  assert.ok(!/class="ab-bars"/.test(a), "keine Balkenreihen mehr");
});

test("CSS: Block V9.99.39 nur mit Variablen", () => {
  const c = R("css/v6.css"), b = c.slice(c.indexOf("/* V9.99.39 plan-unter-1.0"));
  assert.ok(b.length > 200);
  assert.ok(!/#[0-9a-fA-F]{3,8}\b|rgba\(|inset|color-mix|\.sub\b/.test(b));
  for (const k of [".pu-rad.an", ".ab-chip-info", ".pu-plot", ".pu-info", "#mo-wahl"]) assert.ok(b.includes(k), k);
});

test("Version und Doku: CHANGELOG, offene Punkte, Anleitung, Durchklick in der Prüfliste; keine echten Werte", () => {
  assert.match(R("CHANGELOG.md"), /## V9\.99\.39 · 11\.12\.2026 · Plan-Unterseiten als Zeilen und Blätter wie in enduco \(plan-unter-1\.0\)/);
  assert.match(R("docs/offen-nach-v55.md"), /\n330\. \*\*V9\.99\.39 Plan-Unterseiten/);
  assert.match(R("docs/anleitung/dateien.md"), /\*\*V9\.99\.39 \(Plan-Unterseiten/);
  assert.match(R("docs/anleitung/plan.md"), /\*\*plan-unter-1\.0 \(V9\.99\.39/);
  assert.match(R("CLAUDE.md"), /durchklick_plan_unter\.py/);
  assert.ok(fs.existsSync(path.join(__dirname, "..", "tools", "durchklick_plan_unter.py")));
  assert.doesNotMatch(R("tests/test_v99939.cjs") + R("js/plan-unter.js") + R("tools/durchklick_plan_unter.py"), /SPUREN_PW\s*=\s*\S+/);
});
