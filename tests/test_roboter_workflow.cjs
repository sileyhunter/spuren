// Abnahmetests V9.99.101 (netz-lauf-1.3): der GitHub-Ablauf «Roboter mit Internet» ist abgesichert.
//   node --test tests/test_roboter_workflow.cjs
// Prüft nur den Text der Datei (kein Netz, kein YAML-Paket nötig): feste Commit-Nummern, kleinste Rechte, keine Geheimnisse, Eingaben nur über env.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.dirname(__dirname);
const Y = fs.readFileSync(path.join(ROOT, ".github", "workflows", "roboter.yml"), "utf8");
const ZEILEN = Y.split("\n");

/** Jobs als Textblöcke: «  name:» auf Einrückung 2 unter «jobs:». */
function jobs() {
  const i = ZEILEN.findIndex((z) => /^jobs:\s*$/.test(z));
  assert.ok(i >= 0, "jobs: fehlt");
  const out = {}; let cur = null;
  for (const z of ZEILEN.slice(i + 1)) {
    const m = /^  ([a-z][a-z0-9_-]*):\s*$/.exec(z);
    if (m) { cur = m[1]; out[cur] = []; }
    else if (cur) out[cur].push(z);
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.join("\n")]));
}
const J = jobs();

test("Alle Aktionen stehen auf festen 40-stelligen Commit-Nummern mit Versions-Kommentar (kein Etikett wie @v4)", () => {
  const verwendet = ZEILEN.filter((z) => /^\s*-?\s*uses:/.test(z));
  assert.ok(verwendet.length >= 4, "mindestens checkout, setup-python, upload-artifact, download-artifact");
  for (const z of verwendet) {
    assert.match(z, /uses: [A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+\s*$/, `nicht festgelegt: ${z.trim()}`);
  }
  assert.doesNotMatch(Y, /uses: [^\n]*@(v\d|main|master|latest)/, "kein bewegliches Etikett");
  assert.doesNotMatch(Y, /uses: \.\//, "keine lokalen Aktionen");
  assert.doesNotMatch(Y, /docker:\/\//, "keine Docker-Aktionen");
});

test("Rechte: von Haus aus keine; nur der Job «bericht» darf schreiben und führt weder Repository-Code noch Pakete aus", () => {
  assert.match(Y, /^permissions: \{\}\s*$/m, "Ablauf-Ebene: keine Rechte");
  assert.deepEqual(Object.keys(J).sort(), ["bericht", "roboter"]);
  assert.match(J.roboter, /^    permissions:\n      contents: read\s*$/m, "roboter darf nur lesen");
  assert.doesNotMatch(J.roboter, /contents: write/);
  assert.match(J.bericht, /^    permissions:\n      contents: write\s*$/m, "bericht darf schreiben");
  assert.equal((Y.match(/contents: write/g) || []).length, 1, "genau eine Stelle mit Schreibrecht");
  for (const w of ["write-all", "read-all", "id-token", "actions: write", "packages", "pull-requests", "issues"]) assert.ok(!Y.includes(w), `kein «${w}»`);
  assert.doesNotMatch(J.bericht, /actions\/checkout|actions\/setup-python|pip install|python3|node /, "der Schreib-Job holt nur das Ergebnis ab");
  assert.match(J.bericht, /needs: roboter/);
  assert.match(J.bericht, /actions\/download-artifact@/);
});

test("Zugriffs-Token wird nicht in .git gespeichert; das Token steht nur im Schritt, der den Zweig schreibt", () => {
  assert.match(J.roboter, /actions\/checkout@[0-9a-f]{40} # v[\d.]+\n        with:\n          persist-credentials: false/);
  const mitToken = ZEILEN.filter((z) => /github\.token|GITHUB_TOKEN|GH_TOKEN/.test(z));
  assert.ok(mitToken.length >= 1);
  assert.doesNotMatch(J.roboter, /github\.token|GITHUB_TOKEN|GH_TOKEN/, "im Job mit fremdem Code und Paketen kommt das Token nicht vor");
  assert.equal((Y.match(/\$\{\{ *github\.token *\}\}/g) || []).length, 1);
});

test("Keine Geheimnisse, kein Passwort, keine Daten, kein fremder Auslöser", () => {
  assert.doesNotMatch(Y, /secrets\./);
  assert.doesNotMatch(Y, /SPUREN_PW|data\.enc\.json|decrypt|serien\/|bilder\//);
  assert.doesNotMatch(Y, /pull_request|pull_request_target|workflow_run|issue_comment|schedule:|repository_dispatch/);
  assert.match(Y, /^on:\n  workflow_dispatch:\n    inputs:\n      nur:[\s\S]*\n  push:\n    branches: \[roboter-lauf\]\n/m);
  assert.doesNotMatch(Y, /curl [^\n]*\|\s*(ba)?sh|wget [^\n]*\|\s*(ba)?sh/, "nichts aus dem Netz direkt ausführen");
});

test("Eingaben und Commit-Nachricht gehen nur über env, nie in die Befehlszeile; der Ablaufname wird geprüft", () => {
  assert.doesNotMatch(Y, /run:[^\n]*\$\{\{/, "keine Ausdrücke in einzeiligen run-Befehlen");
  // in mehrzeiligen run-Blöcken (nach «run: |») darf kein ${{ ... }} stehen
  let inRun = false, ind = 0;
  for (const z of ZEILEN) {
    if (/^\s*run: \|\s*$/.test(z)) { inRun = true; ind = z.search(/\S/); continue; }
    if (inRun && z.trim() && z.search(/\S/) <= ind) inRun = false;
    if (inRun) assert.doesNotMatch(z, /\$\{\{/, `Ausdruck im Befehl: ${z.trim()}`);
  }
  assert.match(Y, /NUR: \$\{\{ inputs\.nur \}\}/);
  assert.match(Y, /NACHRICHT: \$\{\{ github\.event\.head_commit\.message \}\}/);
  assert.match(Y, /case "\$ABLAEUFE" in \*\[!a-z,\]\*\) echo "Ungültige Abläufe[^"]*"; exit 2;; esac/);
  assert.ok(Y.indexOf('case "$ABLAEUFE"') < Y.indexOf("tools/roboter.py --netz"), "erst prüfen, dann starten");
  assert.ok(Y.indexOf('case "$ABLAEUFE"') < Y.indexOf("tools/brouter_probe.py"), "auch vor der Sonde");
});

test("Pakete auf feste Versionen gelegt; Zeitgrenzen gesetzt; ein Lauf zur Zeit", () => {
  const m = /pip install ([^\n]+)/.exec(Y);
  assert.ok(m, "pip install fehlt");
  const pakete = m[1].split(/\s+/).filter((p) => !p.startsWith("-"));
  assert.ok(pakete.length >= 2);
  for (const p of pakete) assert.match(p, /^[A-Za-z0-9_.-]+==\d+(\.\d+)*(\.post\d+)?$/, `nicht festgelegt: ${p}`);
  assert.ok(pakete.some((p) => p.startsWith("playwright==")) && pakete.some((p) => p.startsWith("pillow==")));
  assert.match(J.roboter, /timeout-minutes: 120/); assert.match(J.bericht, /timeout-minutes: 15/);
  assert.match(Y, /concurrency:\n  group: roboter\n  cancel-in-progress: false/);
  assert.match(Y, /python3 -m playwright install ffmpeg/);
});

test("Der Bericht kommt über ein Artefakt in den Schreib-Job; die Bot-Adresse bleibt die erlaubte", () => {
  assert.match(J.roboter, /name: roboter-bericht\n          path: work\/bericht\n          retention-days: 1\n          if-no-files-found: error/);
  assert.match(J.bericht, /name: roboter-bericht\n          path: bericht/);
  assert.match(J.bericht, /git push -q -f "https:\/\/x-access-token:\$\{GH_TOKEN\}@github\.com\/\$\{GITHUB_REPOSITORY\}\.git" roboter-bericht/);
  assert.match(Y, /user\.email "actions@users\.noreply\.github\.com"/);
  assert.match(J.roboter, /name: roboter-netz\n          path: work\/roboter\/netz\.zip\n          retention-days: 14/);
  assert.match(J.roboter, /if: steps\.lauf\.outcome == 'failure'/, "rot, wenn der Roboter Fehler fand");
  assert.match(J.bericht, /if: \$\{\{ always\(\) && needs\.roboter\.result != 'skipped' && needs\.roboter\.result != 'cancelled' \}\}/);
});

// V9.99.102: der Roboter nummeriert die Knöpfe bei jedem Durchgang neu und löscht die alten Nummern zuerst. Sonst trägt ein Knopf hinter einem Blatt (inert, kein Kandidat mehr)
// weiter seine alte Nummer, der Tipp trifft ihn statt des Knopfs im Blatt und meldet fälschlich «verdeckt» (so am 15.12.2026 in Analyse → Deine Reaktionen).
test("Roboter: alte data-rb-Nummern werden vor dem Nummerieren gelöscht", () => {
  const R = fs.readFileSync(path.join(ROOT, "tools", "roboter.py"), "utf8");
  const k = R.slice(R.indexOf('KANDIDATEN = r"""'), R.indexOf('OFFEN = """'));
  const loesch = k.indexOf("removeAttribute('data-rb')"), setze = k.indexOf("setAttribute('data-rb'");
  assert.ok(loesch > 0 && setze > 0 && loesch < setze, "removeAttribute vor setAttribute");
});
