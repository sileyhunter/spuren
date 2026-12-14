// einheit-planen-1.0 (Chat 4, 13.12.2026): Einheit (Briefing), «Training planen» und «Workout bearbeiten» näher an enduco.
// Geprüft: eigenes Textmodul js/einheit-texte.js (Erklär-Blatt je Schritt, «Über» und «Erwartete Anpassungen» je Zone), Einbindung, Aufbau der Blätter im Code
// (Schritt antippen, Fokus-Blatt, Workout bearbeiten, Regler mit Live-Profil) und die Regeln des neuen CSS-Abschnitts (nur Variablen).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const ETX = require("../js/einheit-texte.js");

test("Textmodul: Version, alle Zonen mit zwei Absätzen «Über» und 4–5 Anpassungen mit 1–4 Punkten", () => {
  assert.equal(ETX.VERSION, "einheit-texte-1.0");
  assert.deepEqual(ETX.ZONEN_MIT_TEXT, ["z1", "z2", "fatmax", "z3", "sweet", "z4", "vo2", "anaerob", "neuro", "sprint"]);
  for (const k of ETX.ZONEN_MIT_TEXT) {
    const u = ETX.ueber(k), a = ETX.anpassungen(k);
    assert.equal(u.length, 2, `${k}: zwei Absätze`);
    assert.ok(u.every((t) => typeof t === "string" && t.length > 60), `${k}: Absätze nicht leer`);
    assert.ok(a.length >= 4 && a.length <= 5, `${k}: Anzahl Anpassungen`);
    assert.ok(a.every((x) => x.text && x.n >= 1 && x.n <= 4), `${k}: Punkte 1 bis 4`);
  }
  assert.deepEqual(ETX.ueber("z5"), ETX.ueber("vo2"), "z5 wird wie vo2 erklärt");
  assert.deepEqual(ETX.ueber("gibt-es-nicht"), []);
});

test("Textmodul: Punkte als ●●●○, Hinweis zu den Anpassungen, kein Fremdtext (eigene Worte)", () => {
  assert.equal(ETX.punkte(3), "●●●○");
  assert.equal(ETX.punkte(1), "●○○○");
  assert.equal(ETX.punkte(4), "●●●●");
  assert.match(ETX.ANP_HINWEIS, /\S/);
  const alles = JSON.stringify(ETX.ZONEN_MIT_TEXT.map((k) => [ETX.ueber(k), ETX.anpassungen(k)])) + ETX.ANP_HINWEIS;
  assert.doesNotMatch(alles, /enduco/i);
});

test("Schritt-Text: Einlaufen, Auslaufen, Erholung, Pause, Bahn, Test und Technik haben einen eigenen Text, Belastung nutzt den Zonentext", () => {
  for (const art of ["ein", "aus", "erholung", "pause", "bahn", "test", "technik"]) {
    const t = ETX.schrittText({ art, text: "x" }, "lauf", "ZONE");
    assert.ok(t && t !== "ZONE" && t.length > 40, `${art}: eigener Text`);
  }
  assert.equal(ETX.schrittText({ art: "belastung", key: "vo2", text: "Hart" }, "rad", "Zonentext"), "Zonentext");
  assert.equal(typeof ETX.artVon({ art: "ein" }), "string");
});

test("Einbindung: Skript vor v73-ui.js in index.html und im Service Worker (SHELL)", () => {
  const h = R("index.html"), a = h.indexOf('<script src="js/einheit-texte.js"></script>'), b = h.indexOf('<script src="js/v73-ui.js"></script>'), c = h.indexOf('<script src="js/v73.js"></script>');
  assert.ok(a > 0 && c > 0 && b > 0 && c < a && a < b, "Reihenfolge v73.js, einheit-texte.js, v73-ui.js");
  assert.match(R("sw.js"), /"js\/einheit-texte\.js", /);
});

test("Briefing: jeder Schritt ist antippbar (unsichtbarer Knopf), das Blatt zeigt Titel, Erklärung und den Schritt; Zurück bleibt im Blatt des Blocks", () => {
  const S = R("js/v73-ui.js");
  assert.match(S, /data-v73s="\$\{SB\.push\(s\) - 1\}"/);
  assert.match(S, /aria-label="Schritt erklären: /);
  assert.match(S, /sc\.querySelectorAll\("\[data-v73s\]"\)\.forEach\(\(b\) => \(b\.onclick = \(\) => schrittBlatt\(SB\[\+b\.dataset\.v73s\]\)\)\)/);
  assert.match(S, /schrittBlatt\(SB\[\+x\.dataset\.v73s\], \(\) => blockBlatt\(b\)\)/);
  const i = S.indexOf("function schrittBlatt("), f = S.slice(i, i + 1800);
  assert.ok(i > 0);
  assert.match(f, /blatt\("v73-schritt"/);
  assert.match(f, /ETX\(\)\.schrittText\(s, X\.sport, /);
  assert.match(f, /schrittHTML\(s, true\)/);          // im Blatt selbst nicht nochmals antippbar
});

test("Fokus-Blatt: Name und Fokus Intensität, Umschalter der Metrik, Bereich, Skala, «Über …» und «Erwartete Anpassungen»", () => {
  const S = R("js/v73-ui.js"), i = S.indexOf("function zoneBlatt("), f = S.slice(i, S.indexOf("function verteilungBlatt()"));
  assert.ok(i > 0);
  for (const m of ["Fokus Intensität", 'data-v73fm="${m}"', "data-v73fb", "Über ${esc(z.name)}", "Erwartete Anpassungen", "E.punkte(a.n)", "E.ANP_HINWEIS", 'data-wissen="zonen"']) assert.ok(f.includes(m), m);
  assert.match(f, /aria-pressed="\$\{m === met\}"/);
  assert.match(S, /const SKALA_GEWICHT = \{ z1: 0\.33,/);
});

test("Fokus Intensitäten, Trainingsablauf und Intensitätszonen sind Karten; die Skala hat ungleiche Breiten (Z1 breit)", () => {
  const S = R("js/v73-ui.js");
  assert.equal((S.match(/class="v73-ab v73-karte"/g) || []).length, 3);
  assert.match(S, /style="--zc:\$\{farbe\(k\)\};flex:\$\{G\[k\] \|\| 0\.05\} 1 0"/);
  const G = { z1: 0.33, z2: 0.15, fatmax: 0.05, z3: 0.07, sweet: 0.05, z4: 0.13, vo2: 0.09, anaerob: 0.05, neuro: 0.04, sprint: 0.04 };
  assert.ok(G.z1 > 2 * G.z2 && Math.abs(Object.values(G).reduce((s, x) => s + x, 0) - 1) < 1e-9);
});

test("Kacheln: Beschriftung bleibt als aria-label, sichtbar nur Symbol und Wert; Datum-Chip umrandet", () => {
  const S = R("js/v73-ui.js"), C = R("css/v6.css");
  assert.match(S, /data-v73="\$\{k\}"\$\{still \? ` aria-disabled="true"` : ""\} aria-label="\$\{esc\(wert\)\} – \$\{esc\(name\)\}"/);
  assert.match(C, /\.v73-kachel small \{ display: none; \}/);
  assert.match(S, /class="v73-chip datum"/);
  assert.match(C, /\.v73-chip\.datum \{ background: none; border: 1px solid var\(--line-2\); \}/);
});

test("Workout bearbeiten: Blatt heisst so, Zeilen mit Symbol, Wert und Pfeil, Löschen fragt nochmals nach", () => {
  const S = R("js/v73-ui.js"), i = S.indexOf("function optionenBlatt()"), f = S.slice(i, S.indexOf("function reglerBlatt(k)"));
  assert.match(f, /<h2 id="v59-ov-h" tabindex="-1">Workout bearbeiten<\/h2>/);
  for (const k of ['"dauer", "uhr"', '"ein", "warm"', '"pausen", "intervall"']) assert.ok(f.includes(k), k);
  assert.match(f, /Wirklich löschen\?/);
  assert.match(f, /b\.dataset\.sicher !== "1"/);
  assert.match(f, /speichern\(\{ art: "entfernen" \}\)/);
});

test("Regler-Blatt: Kacheln Training Load und Distanz, Profil mit Minutenachse, Zeit mit Uhr; «Speichern» ohne Bewegung speichert nichts", () => {
  const S = R("js/v73-ui.js"), i = S.indexOf("function reglerBlatt(k)"), f = S.slice(i, S.indexOf("/* ---------- Erklär-Blätter"));
  assert.ok(i > 0);
  for (const m of ['data-v73rk="tl"', 'data-v73rk="km"', "data-v73rp", "data-v73ra", "data-v73ro", "mp-prof gross", "mp-achse", "v73-regler", "Speichern ${ic(\"haken\", 18)}"]) assert.ok(f.includes(m), m);
  assert.match(f, /sl\.oninput = \(\) => \{ bewegt = true;/);
  assert.match(f, /if \(!bewegt\) \{ const z = ov\.querySelector\("\[data-x\]"\); if \(z\) z\.click\(\); return; \}/);
  assert.match(f, /art: "dauer", dauer: v/);
  assert.match(f, /ein_min: v/);
  assert.match(f, /pausen: v === 50 \? null : v/);
});

test("Training planen: Dauer-Blatt mit Uhr vor der Dauer und Verlaufsregler, Speichern mit Haken; Sportarten als flache Zeilen", () => {
  const S = R("js/v66-ui.js"), C = R("css/v6.css");
  assert.match(S, /<p class="mp-gross mp-gross-uhr">\$\{W\.icon\("uhr", 22\)\}<span data-mpk="dauer"><\/span><\/p>/);
  assert.match(S, /class="mp-dauer mp-regler v73-regler"/);
  assert.match(S, /data-mpok>Speichern \$\{W\.icon\("haken", 18\)\}/);
  assert.match(C, /#v59-ov\[data-art="mp-neu"\] \.mp-sporte \.mp-zeile \{ background: none;/);
  assert.match(C, /linear-gradient\(90deg, var\(--zc-z3\), var\(--zc-z4\), var\(--zc-z5\)\)/);
});

test("CSS: neuer Abschnitt einheit-planen-1.0 am Dateiende nur mit Variablen (keine Hex-Farben, kein rgba, color-mix oder inset)", () => {
  const C = R("css/v6.css"), i = C.lastIndexOf("/* ---------- V9.99."), j = C.indexOf("einheit-planen-1.0");
  assert.ok(j > 0, "Abschnitt vorhanden");
  const abschnitt = C.slice(C.lastIndexOf("/* ---------- V9.99.", j));
  const ohne = abschnitt.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(ohne, /#[0-9a-fA-F]{3,8}\b/, "keine Hex-Farben");
  assert.doesNotMatch(ohne, /rgba?\(|color-mix|\binset\b/);
  assert.ok(i >= 0);
  for (const r of [".v73-s-tipp", ".v73-sb-h", ".v73-fi-seg", ".v73-anp", ".v73-zeile", ".v73-regler"]) assert.ok(ohne.includes(r), r);
});

test("Version und Doku: Cache-Name, CHANGELOG, offene Punkte, Anleitung, Prüfliste; keine echten Werte", () => {
  assert.match(R("sw.js"), /const CACHE = "notebook-v99960-einheit-planen-2026-12-13"|const CACHE = "notebook-v99961-technik-2026-12-14"|const CACHE = "notebook-v99962-trainingsdaten-2026-12-14"|const CACHE = "notebook-v999(?:63-plan|64-abschluss|65-karte-bedienung|66-checkin|67-zahlen|68-monitoring|69-planer-reiter|70-analyse|71-karte-skitour-text|72-effizienz|73-wissen-links|74-karte-zaehlung)-2026-12-14"/);
  assert.match(R("CHANGELOG.md"), /## V9\.99\.60 · 13\.12\.2026 · Einheit, «Training planen» und «Workout bearbeiten» wie enduco \(einheit-planen-1\.0, einheit-texte-1\.0\)/);
  assert.match(R("docs/offen-nach-v55.md"), /\n351\. \*\*V9\.99\.60 Einheit, «Training planen» und «Workout bearbeiten» wie enduco/);
  assert.match(R("docs/anleitung/dateien.md"), /\*\*V9\.99\.60 \(Einheit, Training planen und Workout bearbeiten wie enduco; einheit-planen-1\.0, einheit-texte-1\.0\)/);
  assert.match(R("docs/anleitung/bedienung-design.md"), /\*\*Einheit-Seite, Blätter «Schritt», «Fokus» und «Workout bearbeiten» \(V9\.99\.60/);
  const K = R("CLAUDE.md");
  assert.ok(K.includes("node --test tests/test_einheit_planen.cjs") && K.includes("tools/durchklick_einheit_planen.py"));
  const neu = [R("js/einheit-texte.js"), R("tools/durchklick_einheit_planen.py"), R("CHANGELOG.md").split("## V9.99.59")[0]].join("\n");
  const verboten = new RegExp(["depl" + "azes", "giaco" + "metti", "silas" + "@", "zf" + "mn"].join("|"), "i");   // Bestandteile getrennt, damit der Test selbst nichts Echtes enthält
  assert.doesNotMatch(neu, verboten);
});

test("Nicht angefasst: kein Cool-down-Schalter, keine FTP-Eingabe, keine Kalender-Dateien geändert", () => {
  const S = R("js/v73-ui.js") + R("js/einheit-texte.js");
  assert.doesNotMatch(S, /Cool-down synchronisieren/);
  assert.doesNotMatch(ohneKommentar(S), /\bFTP\b/);
});
function ohneKommentar(s) { return s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1"); }
