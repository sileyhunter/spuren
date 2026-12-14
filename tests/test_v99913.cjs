// V9.99.13 «Krank» im Sonderphase-Blatt und Optik wie in den enduco-Bildern (Silas 10.12.2026: «krank fehlt noch … du kannst weiterbauen»):
// Sonderphase-Blatt mit «Krank», Status-Chip in der Plan-Kopfzeile, Profil-Kopf, Analyse-Kopfzeile mit Sportart-Knopf, Karten «Training Status» und «Check-in»
// nebeneinander, Home-Kacheln. Nur Darstellung und Bedienung: Speichern und Planlogik des Status (V9.99.1) bleiben unverändert.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const ohneKommentar = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "");

test("Sonderphase: dritte Zeile «Krank» öffnet das Blatt «Status ändern», Zurück führt zur Sonderphase zurück", () => {
  const U = R("js/v7-ui.js"), i = U.indexOf("M.sonderphase = function"), b = U.slice(i, U.indexOf("function fortschrittBlatt"));
  assert.match(b, /<li><button type="button" data-sp="krank"><span class="sp-k krank">\$\{W\.icon\("warm", 20\)\}<\/span><b>Krank<\/b>\$\{pfeil\(\)\}<\/button><\/li>/);
  assert.match(b, /data-sp="krank"\]'\)\.onclick = \(\) => window\.V75UI && window\.V75UI\.status\(\(\) => M\.neu\(\), \(\) => M\.sonderphase\(\)\)/);
  assert.ok(b.indexOf('data-sp="lager"') < b.indexOf('data-sp="rennen"') && b.indexOf('data-sp="rennen"') < b.indexOf('data-sp="krank"'), "Reihenfolge Lager, Rennen, Krank");
  const S = R("js/v75-ui.js");
  assert.match(S, /M\.status = function \(zur, zurueck\)/);
  assert.match(S, /data-pe-z\]"\)\.onclick = \(\) => \(typeof zurueck === "function" \? zurueck\(\) : V59\(\)\.schliessen\(\)\)/);
  // Speichern und Rechnen unverändert
  assert.match(S, /sichern\("pe-status", felder, true\)/);
  assert.match(S, /U66\(\)\.statusNeu\(\)/);
});

test("Plan-Kopfzeile: Status-Chip mit Symbolkreis als dritter Chip, öffnet «Status ändern» und zeichnet danach neu", () => {
  const U = R("js/v7-ui.js"), S = R("js/v75-ui.js");
  assert.match(U, /function statusChip\(\)/);
  assert.match(U, /class="ph-chip ph-status\$\{j\.art === "aktiv" \? "" : " an"\}" data-pstatus aria-label="Status ändern: \$\{esc\(u\.statusText\(j\.art\)\)\}">\$\{u\.statusSym\(j\.art, 16\)\}<span>\$\{esc\(u\.statusText\(j\.art\)\)\}<\/span>/);
  assert.match(U, /data-sonder><span class="ph-plus" aria-hidden="true">\+<\/span><span>Sonderphase<\/span><\/button>\$\{statusChip\(\)\}<\/div>/);
  assert.match(U, /\[data-pstatus\]"\); if \(stC\) stC\.onclick = \(\) => window\.V75UI\.status\(\(\) => M\.neu\(\)\)/);
  assert.match(S, /M\.statusSym = \(art, px\) => \{ const s = STATUS_SYM\[art\] \|\| STATUS_SYM\.aktiv; return `<span class="pe-st-sym" style="--stc:var\(\$\{s\[1\]\}\)" aria-hidden="true">\$\{ic\(s\[0\], px \|\| 20\)\}<\/span>`; \};/);
});

test("Profil-Kopf: Titel gross, Zeile in Kapitälchen, Chip mit Symbolkreis, Foto-Knöpfe als leise Zeile darunter; kein Name, Foto-Auswahl unverändert", () => {
  const P = R("js/v59.js"), i = P.indexOf('<div class="es-profil pf-kopf">'), blk = P.slice(i, i + 1900);
  assert.ok(i > 0);
  assert.match(blk, /Dein Profil/); assert.doesNotMatch(blk, /Silas/, "kein Name im Profil-Kopf");
  // V9.99.44 profil-kopf-2.0: Foto-Knöpfe und Hinweis stehen im Blatt «Profil» (V.profilBlatt), der Titel auf der Seite
  const bl = P.slice(P.indexOf("V.profilBlatt = function"), P.indexOf("V.profilSeite = function"));
  assert.ok(blk.indexOf('class="pf-titel"') > 0 && !blk.includes('class="es-av-k"'), "auf der Seite nur der Titel");
  assert.ok(bl.indexOf('class="pf-titel"') < bl.indexOf('class="es-av-k"') && bl.indexOf('class="es-av-k"') < bl.indexOf('id="es-av-msg"'), "Blatt: Titel, dann Foto-Knöpfe, dann Hinweis");
  assert.match(blk, /data-pf-status aria-label="Status ändern: \$\{esc\(u\.statusText\(j\.art\)\)\}">\$\{u\.statusSym\(j\.art, 16\)\}<span>\$\{esc\(u\.statusText\(j\.art\)\)\}<\/span>\$\{ico\("weiter", 14\)\}<\/button>/);
  for (const s of ['data-pb="wahl"', 'data-pb="weg"', 'id="es-av-in"', 'id="es-av"', 'id="es-av-msg"']) assert.ok(bl.includes(s), s);
  assert.match(P, /\[data-pf-status\]"\); if \(stB\) stB\.onclick = \(\) => window\.V75UI\.status\(\(\) => V\.profilSeite\(\)\)/);
});

test("Analyse: Sportart als Knopf neben dem Titel (Auswahlblatt), ohne das Modul bleiben die Chips; Auswahl nur auf diesem Gerät", () => {
  const U = R("js/v7-ui.js"), V = R("js/status-verlauf-ui.js");
  assert.match(U, /document\.querySelector\("#view-analyse \.v7-kopf\.top"\)/);
  assert.match(U, /b\.className = "v7-an-sport"; b\.dataset\.anSport = "1"; b\.setAttribute\("aria-label", `Sportart wählen: \$\{SVUI\.sportText\(FS\)\}`\)/);
  assert.match(U, /b\.innerHTML = SVUI\.sportKnopf\(FS\); kopf\.appendChild\(b\)/);
  assert.match(U, /SVUI\.sportWahl\(\{ aktuell: FS, zurueck: \(k\) => \{ V59\(\)\.schliessen\(\); filterSetzen\(k\); analyseZeichnen\(\); \} \}\)/);
  assert.match(U, /const filterHTML = knopf \? "" : `<div class="v7-filter"/, "Chips nur als Rückfall");
  assert.match(V, /U\.sportText = \(sport\) => FTXT\[sport \|\| ""\] \|\| FTXT\[""\];/);
  assert.match(U, /kopf\.querySelectorAll\("\.v7-an-sport"\)\.forEach\(\(x\) => x\.remove\(\)\)/, "kein doppelter Knopf nach dem Neuzeichnen");
});

test("Analyse: «Training Status» und «Check-in» als schmale Karten nebeneinander direkt unter dem Trainingsumfang; Kachel «Check-in» öffnet die Übersicht", () => {
  const U = R("js/v7-ui.js");
  assert.match(U, /const paar = window\.SVUI && SVUI\.kartenKompakt \? `<div class="v7-kartenpaar">\$\{karte\("statusverlauf", "status", "Training Status", SVUI\.kartenKompakt\(FS\), "v7-halb"\)\}\$\{ciInhalt \? karte\("checkin", "check", "Check-in", ciInhalt, "v7-halb"\) : ""\}<\/div>` : "";/);
  const h = U.slice(U.indexOf("const html = ["), U.indexOf("const weitere"));
  assert.ok(h.indexOf('karte("umfang"') < h.indexOf("      paar,") && h.indexOf("      paar,") < h.indexOf('karte("intensitaet"'), "Reihenfolge: Trainingsumfang, Paar, Intensitätsverteilung");
  assert.ok(!/karte\("statusverlauf"[^\n]*kartenInhalt/.test(h), "die breite Karte «Training Status» entfällt");
  assert.match(U, /if \(b\.dataset\.ziel === "checkin"\) \{ V59\(\)\.checkinUebersicht\(\); return; \}/);
  assert.match(U, /if \(b\.dataset\.ziel === "statusverlauf"\) \{ if \(window\.SVUI\) SVUI\.blatt\(\{ sport: FS \}\); return; \}/);
  assert.match(U, /ciLetzt\.summe\.klasse === "normal" \? "Normal" : "Erhöht"/);
  assert.match(U, /noch kein Check-in in den letzten \$\{ciTage\.length\} Tagen/);
});

test("Schmale Karte «Training Status»: Wort der Stufe, Band aus den Grenzen der Stufen mit Marke, Wert; Farben nur über Variablen", () => {
  const V = R("js/status-verlauf-ui.js"), i = V.indexOf("U.kartenKompakt = function"), b = V.slice(i, V.indexOf("U.kartenInhalt = function"));
  assert.ok(i > 0);
  for (const s of ["SV().grenzen()", "lo = gr[0] - 0.4", "hi = gr[gr.length - 1] + 0.3", 'class="v7-band"', "background:var(${FARBE[g.k]})", "--stc:var(${FARBE[st.stufe]})", "komma(st.wert, 2)", 'class="v7-k-wort leer"']) assert.ok(b.includes(s), s);
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(b), "keine festen Farben");
  assert.ok(V.includes("U.kartenInhalt = function"), "die breite Karte bleibt für andere Stellen erhalten");
  // Bandbreiten wie die Stufen: unter 0,8 / 0,8–1,3 / 1,3–1,5 / über 1,5 auf der Skala 0,4 bis 1,8 (Breiten 0,4 / 0,5 / 0,2 / 0,3)
  const lo = 0.8 - 0.4, hi = 1.5 + 0.3, gr = [0.8, 1.3, 1.5];
  const breiten = [0.8, 1.3, 1.5, hi].map((bis, k) => +(bis - (k ? gr[k - 1] : lo)).toFixed(2));
  assert.deepEqual(breiten, [0.4, 0.5, 0.2, 0.3]);
  const pos = (w) => Math.max(0, Math.min(1, (w - lo) / (hi - lo))) * 100;
  assert.equal(pos(0.4), 0); assert.equal(Math.round(pos(1.1)), 50); assert.equal(pos(9), 100);
});

test("CSS V9.99.13: Kartenpaar, Sportart-Knopf, Chip-Symbol, Profil-Kopf, Home-Kacheln – nur Variablen; die alte Klasse .v7-paar bleibt unberührt", () => {
  const c = R("css/v6.css"), i = c.indexOf("V9.99.13 (Vergleich mit den enduco-Bildern, Silas 10.12.2026"), t = ohneKommentar(c.slice(i));
  assert.ok(i > 0, "Block gefunden");
  for (const re of [/\.v7-kartenpaar \{[^}]*grid-column: 1 \/ -1;[^}]*display: grid;[^}]*grid-template-columns: minmax\(0, 1fr\) minmax\(0, 1fr\)/, /\.v7-kartenpaar > \.card \{ grid-column: auto;/,
    /\.v7-an-sport \{[^}]*background: var\(--btn-2\)/, /\.v7-kopf\.top \{ justify-content: space-between; \}/, /\.v7-band i \{[^}]*opacity: \.6/, /\.v7-band b \{[^}]*background: var\(--fg\)/,
    /\.v7-k-wort\.gut \{ color: var\(--good\); \}/, /\.kachel \.k-wert \{[^}]*text-transform: uppercase/, /\.kachel \.k-kopf \{ color: var\(--fg\)/]) assert.match(t, re, String(re));
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(t) && !/rgba?\(/.test(t) && !/[;{]\s*inset:/.test(t), "keine festen Farben, kein inset");
  assert.ok(!/color-mix/.test(t), "kein color-mix");
  assert.match(c, /\.ph-chip \.pe-st-sym, \.pf-status \.pe-st-sym \{ width: 24px; height: 24px; \}/);
  assert.match(c, /\.sp-k\.krank \{ background: var\(--warn\); color: var\(--bg\); \}/);
  assert.match(c, /\.es-profil \.pf-titel b \{ font: 700 24px\/1\.2 var\(--f-body\); \}/);
  assert.match(c, /\.pf-status\.an \{ border-color: var\(--warn\); \}/);
  assert.match(c, /\.v7-paar \{ display: flex; flex-direction: column; gap: 6px; \}/, "alte Klasse .v7-paar (Planvergleich) unverändert");
  assert.ok(!/\.v7-paar \{[^}]*grid-column: 1 \/ -1/.test(c), "kein Zusammenstoss mit .v7-paar");
});

test("Version: Dienst-Cache V9.99.13", () => {
  assert.match(R("sw.js"), /const CACHE = "notebook-v99(?:913-krank-optik|914-planliste|915-rennen-offiziell|917-wochenart-lager|918-coach-fragt|919-ergebnis-liste|920-kopf-klein|921-urlaub|922-einstellungen|923-profil-kopf|924-plan-ort|925-krank-rueckkehr|926-krank-hinweis|927-coach-ueberschuss|928-krank-zyklus|929-coach-genau|930-coach-bild|931-intensitaet|932-ergebnis-bild|933-laktat|934-zyklus-mind|935-umbruch|936-erholung|937-phasenblatt|938-entwicklung|939-planunter|940-umfang|941-heute-enduco|942-reaktionen-ausdauer|943-analyse-grafik|944-profil-liste|945-profil-blaetter|946-rennen-schritte|947-optionen-heute|948-historie|949-rennen-schwimmen|950-laktat-karte|951-bestleistungen|952-schrift-enduco|953-koerper|954-tagebuch|955-karte-einfach|956-plan-qualitaet|957-status-blatt|958-kalender-karten|959-planvergleich|960-einheit-planen|961-technik|962-trainingsdaten|963-plan|964-abschluss|965-karte-bedienung|966-checkin|967-zahlen|968-monitoring|969-planer-reiter|970-analyse|971-karte-skitour-text|972-effizienz|973-wissen-links|974-karte-zaehlung)-2026-12-\d\d"/);
  assert.match(R("CHANGELOG.md"), /\n## V9\.99\.13 /);
});
