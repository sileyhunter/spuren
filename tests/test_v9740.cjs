// Abnahmetests V9.74.0 (Silas am 6.12.2026: Verfügbarkeit einstellbar machen, Plan-Seiten aufräumen, Dauer und Training Score je Woche in den Phasen):
// standard-editor-1.0, wochenwechsel-1.0, phasen-wochen-1.0, doppelte-titel-1.0, saison-achse-1.0, wochenstunden-kacheln-1.0, monatskopf-1.0.
// Die Oberfläche selbst prüft tools/durchklick_plan_layout.py (Chrome, Demo); hier die Regeln, die ohne Browser prüfbar sind. Alle Werte sind erfunden.
// Aufruf: node --test tests/test_v9740.cjs
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const V92 = require("../js/v92.js");
const ZE = require("../js/zeit.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("Standard speichern: der Editor schreibt den Standard des Wochentags (wt), nie einen Tagseintrag", () => {
  const zeilen = [{ date: "2027-01-04", min: 0, sport: [] }, { date: "2027-01-05", min: 150, sport: null }, { date: "2027-01-06", min: 90, sport: ["lauf"] }];
  const e = V92.eintraege(zeilen, "standard", () => null, () => null);
  assert.deepEqual(e.map((x) => x.ziel), [{ wt: 1 }, { wt: 2 }, { wt: 3 }]);
  assert.deepEqual(e[0].wert, { min: 0, sport: [] });
  assert.deepEqual(e[2].wert, { min: 90, sport: ["lauf"] });
  assert.ok(e.every((x) => !("date" in x.ziel)));
});

test("Zeitformat: seit V9.79.0 wie enduco (zeitformat-2.0, Wunsch vom 6.12.2026 – ersetzt h:mm:ss vom 2.12.2026): «2 h 30 min», Blöcke «5 min 30 sek»", () => {
  assert.equal(ZE.std(2.5), "2 h 30 min"); assert.equal(ZE.hms(9000), "2 h 30 min");
  assert.equal(ZE.block(330), "5 min 30 sek");
  assert.match(R("js/zeit.js"), /zeitformat-2\.0/);
});

test("Standard-Editor und Wochenblatt: eigener Modus, Wochenwechsel, kein Versionstext im Blatt, «Vergangen» nicht je Tag", () => {
  const s = R("js/v92-ui.js");
  assert.match(s, /standard-editor-1\.0/); assert.match(s, /opt\.standard/);
  assert.match(s, /data-wenav="-1"/); assert.match(s, /data-wenav="1"/);
  // Zeile: keine Zusatzzeile «Vergangen – nur lesen.» mehr (steht einmal als Satz über der Liste)
  assert.doesNotMatch(s, /Vergangen – nur lesen/);
  assert.match(s, /Vergangene Tage sind ausgeblendet/);      // vergangene Zeilen werden nicht mehr gezeichnet (V9.70.0 der anderen Sitzung), ein Satz sagt es
  // die Versionskennungen stehen nur noch eingeklappt
  const i = s.indexOf('<details class="we-info">'), k = s.indexOf("VERSIONS.woche");
  assert.ok(i > 0 && k > i, "VERSIONS.woche steht hinter ⓘ");
  // im Standard-Editor nur Speichern der Standards: keine Sperr-Aktionen, Bezugswoche = die nächste
  assert.match(s, /const aktionen = stdM \? \[\]/);
  assert.match(s, /kontextFuer\(nae\)/);
  // Wochenwechsel nur ohne ungespeicherte Änderung
  assert.match(s, /Erst speichern oder abbrechen, dann die Woche wechseln/);
});

test("Planeinstellungen: zwei Felder – «Standardwoche» öffnet den Standard-Editor, «Einzelne Woche» die Wochenansicht; der Kalender die gewählte Woche", () => {
  const p = R("js/v75-ui.js");
  assert.match(p, /verfuegbarkeitWoche\(\(\) => seite\(i\), null, \{ standard: true \}\)/);
  assert.match(p, /data-pe="verf"`, ic\("kalender", 22\), "Standardwoche"/);
  assert.match(p, /data-pe="verfwoche"`, ic\("kalender", 22\), "Einzelne Woche"/);
  assert.match(p, /art === "verfwoche"/);
  assert.match(R("js/v66-ui.js"), /standard: !!\(opt && opt\.standard\)/);
  assert.match(R("js/v78-ui.js"), /verfuegbarkeitWoche\(null, ZS\.mo\)/);
});

test("Zwei Reiter im Blatt: «Standardwoche» und «Einzelne Woche»; keine alten Chips «nur diese Woche · jede Woche so»; Wochenstart ab drei offenen Tagen", () => {
  const s = R("js/v92-ui.js");
  assert.match(s, /zwei-felder-1\.0/); assert.match(s, /data-wetab="standard"/); assert.match(s, /data-wetab="woche"/);
  assert.doesNotMatch(s, /data-wemod="woche"/); assert.doesNotMatch(s, /jede Woche so</);
  assert.match(s, /Ohne eigene Einstellung gilt deine Standardwoche/);
  assert.match(s, /return offen >= 3 \? mo : add\(mo, 7\)/);
});

test("Phasen ohne Mein Plan: Rückfall auf den Vorschlag (nicht leer), Beschriftung «Vorschlag»", () => {
  const k = R("js/v78-ui.js");
  assert.match(k, /was: "Vorschlag"/); assert.match(k, /w\.mo >= V78\(\)\.montag\(h\)/);
});

test("Phasen: Dauer und TL je Woche aus derselben Rechnung wie das Kalenderband (V78UI.wochenZahlenFuer)", () => {
  const p = R("js/v6-plan.js"), k = R("js/v78-ui.js");
  assert.match(p, /data-kwz="\$\{esc\(mo\)\}"/);   // V9.99.36 phase-blatt-1.0: die Wochen stehen im Phasenblatt (mo = Montag der Woche)
  assert.match(p, /window\.V78UI/); assert.match(p, /wochenZahlenFuer\(/); assert.match(p, /wochenZahlenPille\(ov\.querySelector\("\.pb-wochen"\)\)/);
  assert.match(k, /N\.wochenZahlenFuer = function/);
  assert.match(k, /const w = woche\(V78\(\)\.montag\(m\)\); let Z = wochenZahlen\(w, h\);/);          // gleiche Funktion wie das Band
  // die frühere Summe «absolviert · geplant» aus anderer Quelle ist weg
  assert.doesNotMatch(p, /absolviert`/); assert.doesNotMatch(p, /geplant`/);
  // TL-Anzeige wie im Kalender: «mind.» wird «≥»
  assert.match(p, /replace\(\/\^mind\\\. \/, "≥ "\)/);
});

test("Doppelte Titel auf den Plan-Unterseiten entfallen, Untertitel bleibt; Rennen ohne Karte um die Karten", () => {
  const h = R("index.html");
  assert.match(h, /doppelte-titel-1\.0/); assert.match(h, /v7-h2-doppelt/);
  assert.match(R("css/v6.css"), /#pl-rennen-card \{ background: none;/);
});

test("Saisonübersicht: Label alle 6 Wochen ab «jetzt», letztes Label rechtsbündig, Erklärung hinter ⓘ", () => {
  const p = R("js/v6-plan.js");
  assert.match(p, /D\.length > 28 \? 6/); assert.match(p, /\(i - jetztI\) % jede === 0/);
  assert.match(p, /text-anchor="\$\{rand \? "end" : "middle"\}"/);
  assert.doesNotMatch(p, /r\.jetzt \? "jetzt" : "KW "/);
  assert.match(p, /<details class="we-info pl-info"><summary>ⓘ So liest du das Diagramm/);
});

test("Wochenstunden: Kacheln statt Textwand, Reihenfolge Schwimmen · Rad · Laufen, Wochenkarte mit Details", () => {
  const s = R("js/v56.js");
  assert.match(s, /v56-kacheln/); assert.match(s, /v56-wk-d/);
  assert.doesNotMatch(s, /Rad · Lauf · Schwimmen/); assert.match(s, /Schwimmen · Rad · Laufen/);
  assert.doesNotMatch(s, /überschreibt Enduco nicht/);
  const i = s.indexOf("[[\"schwimm\", \"Schwimmen\""), j = s.indexOf("[\"rad\", \"Rad\""), k = s.indexOf("[\"lauf\", \"Laufen\"");
  assert.ok(i > 0 && i < j && j < k, "Verteilung in der Reihenfolge Schwimmen, Rad, Laufen");
});

test("Trainingsmodell: die Gründe der Automatik stehen hinter «Details», die Kernaussage bleibt oben", () => {
  const s = R("js/v85-ui.js");
  assert.match(s, /<details class="v85-det we-info"><summary>Details ▾/);
  assert.ok(s.indexOf("v85-kurz") < s.indexOf("v85-det"), "Kernaussage vor den Details");
  assert.match(s, /ⓘ So rechnet «Automatisch»/);
});

test("Kalender-Monatskopf der Zwei-Wochen-Karte folgt heute bzw. der Wochenmitte, nicht dem Montag", () => {
  assert.match(R("js/v78-ui.js"), /monatskopf-1\.0/);
});

test("Der Durchklick-Test liegt im Repository und ist gültiges Python", () => {
  const { spawnSync } = require("node:child_process");
  const r = spawnSync("python3", ["-I", "-m", "py_compile", path.join(__dirname, "..", "tools", "durchklick_plan_layout.py")], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
});

test("Keine Zugangsdaten oder E-Mail-Adressen in den neuen Dateien", () => {
  for (const f of ["tests/test_v9740.cjs", "tools/durchklick_plan_layout.py"]) {
    const t = R(f);
    assert.doesNotMatch(t, /[\w.+-]+@[\w-]+\.[a-z]{2,}/i, f);
    assert.doesNotMatch(t, /SPUREN_PW\s*=\s*\S+/, f);
  }
});
