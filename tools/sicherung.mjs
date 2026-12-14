// Monatliche Sicherung (V9.99.101, sicherung-1.0): der aktuelle Stand des Repositorys sileyhunter/spuren (alle versionierten Dateien: Seite, Werkzeuge, Doku, data.enc.json, serien/, bilder/, eingang/)
// als ein tar.gz im privaten Archiv sileyhunter/spuren-archiv (Art «anderes»), dort ein zweites Mal mit dem Seitenpasswort verschlüsselt (tools/archiv.mjs).
//
// Warum ein Stand und kein «git bundle» der ganzen Historie: das Repository ist rund 1,3 GB gross (jede Fassung der verschlüsselten Daten steckt in der Historie, nichts davon lässt sich verkleinern);
// ein Bundle hätte jeden Monat so viel gebraucht und das Archiv gesprengt. Ein Stand ist rund 40 MB. Die Historie steckt in jedem vollständigen Klon (git clone --mirror, siehe datensicherung.md).
//
// Kein Geheimnis im Ablauf: das Passwort kommt nur als Umgebungsvariable SPUREN_PW, nie als Argument, nie in eine Datei. Es wird nichts committet und nichts gepusht; das macht, wer die Sicherung auslöst
// (Commit «Archiv: Sicherung JJJJ-MM» im Archiv-Klon, siehe docs/anleitung/datensicherung.md).
//
// Aufrufe:
//   SPUREN_PW=… node tools/sicherung.mjs ablegen <repo> <archiv> [--monat JJJJ-MM]   # Stand von HEAD packen und im Archiv ablegen (gleicher Stand: «schon abgelegt»)
//   SPUREN_PW=… node tools/sicherung.mjs pruefen <archiv>                            # neueste Sicherung holen, entpacken, Lesbarkeit prüfen; letzte Zeile «SICHERUNG: bestanden»
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ablegen, holen, indexLesen, schluessel } from "./archiv.mjs";
import { oeffnen, schluesselAus } from "./datenformat.mjs";

export const V = "sicherung-1.0";
export const PRAEFIX = "spuren-sicherung-";
const MONAT_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const MUSS = ["CLAUDE.md", "index.html", "sw.js", "data.enc.json", "css/v6.css", "js/kompat.js", "tools/crypt.mjs"];   // ohne diese Dateien ist eine Sicherung nicht brauchbar
const VERBOTEN = /(^|\/)(data\.json|work\/|\.env|.*\.pem)(\/|$)/;                                                  // nie Klartext-Daten, nie Schlüssel in der Sicherung

const git = (repo, ...a) => execFileSync("git", ["-C", repo, ...a], { encoding: "utf8", maxBuffer: 1 << 28 }).trim();

/** Stand von HEAD als tar.gz packen (nur versionierte Dateien, nie .git, work/ oder data.json). → { pfad, commit, dateien } */
export function packen(repo, ziel) {
  const commit = git(repo, "rev-parse", "--short=12", "HEAD");
  const liste = git(repo, "ls-files").split("\n").filter(Boolean);
  const schlecht = liste.filter((f) => VERBOTEN.test(f));
  if (schlecht.length) throw new Error(`im Repository versionierte Klartext-Datei(en): ${schlecht.slice(0, 3).join(", ")}`);
  const fehlt = MUSS.filter((f) => !liste.includes(f));
  if (fehlt.length) throw new Error(`Pflichtdatei fehlt im Stand: ${fehlt.join(", ")}`);
  execFileSync("git", ["-C", repo, "archive", "--format=tar.gz", "-o", ziel, "HEAD"], { stdio: "pipe" });
  return { pfad: ziel, commit, dateien: liste.length };
}

/** Sicherung im Archiv ablegen → { id, neu, bytes, name, commit, dateien }. Gleicher Stand ergibt dieselbe Datei und wird nicht zweimal abgelegt. */
export function sicherungAblegen(repo, archiv, pw, monat) {
  if (!MONAT_RE.test(monat)) throw new Error("Monat muss JJJJ-MM sein");
  if (!existsSync(join(archiv, "schluessel.json"))) throw new Error("kein eingerichtetes Archiv (schluessel.json fehlt)");
  const key = schluessel(archiv, pw);
  const tmp = mkdtempSync(join(tmpdir(), "sicherung-"));
  try {
    const datei = join(tmp, `${PRAEFIX}${monat}.tar.gz`);
    const p = packen(repo, datei);
    const r = ablegen(archiv, key, datei, "anderes", { name: `${PRAEFIX}${monat}.tar.gz`, notiz: `Stand ${p.commit}, ${p.dateien} Dateien` });
    return { ...r, name: `${PRAEFIX}${monat}.tar.gz`, commit: p.commit, dateien: p.dateien };
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

/** Neueste Sicherung holen, entpacken und prüfen. → Liste der Fehler (leer = in Ordnung). */
export function sicherungPruefen(archiv, pw) {
  const F = [];
  let key; try { key = schluessel(archiv, pw); } catch (e) { return [`Archiv nicht lesbar (${e.message})`]; }
  let I; try { I = indexLesen(archiv, key); } catch (e) { return [`index.bin nicht lesbar (${e.message})`]; }
  const eintraege = I.dateien.filter((e) => e.name.startsWith(PRAEFIX));
  if (!eintraege.length) return ["keine Sicherung im Archiv"];
  const e = eintraege[eintraege.length - 1];
  const tmp = mkdtempSync(join(tmpdir(), "sicherung-pruefen-"));
  try {
    const { buf } = holen(archiv, key, e.id);                                              // wirft bei falscher Prüfsumme oder falschem Passwort
    const tgz = join(tmp, "stand.tar.gz"), aus = join(tmp, "stand");
    mkdirSync(aus);
    writeFileSync(tgz, buf, { mode: 0o600 });
    execFileSync("tar", ["-xzf", tgz, "-C", aus], { stdio: "pipe" });
    for (const f of MUSS) if (!existsSync(join(aus, f))) F.push(`fehlt in der Sicherung: ${f}`);
    const namen = execFileSync("tar", ["-tzf", tgz], { encoding: "utf8", maxBuffer: 1 << 28 }).split("\n").filter(Boolean);
    const schlecht = namen.filter((n) => VERBOTEN.test(n));
    if (schlecht.length) F.push(`Klartext-Datei in der Sicherung: ${schlecht[0]}`);
    if (namen.length < 100) F.push(`auffällig wenige Dateien (${namen.length})`);
    if (existsSync(join(aus, "data.enc.json"))) {                                          // Lesbarkeit: die Daten lassen sich mit dem Passwort öffnen
      try {
        const p = JSON.parse(readFileSync(join(aus, "data.enc.json"), "utf8"));
        oeffnen(p, schluesselAus(p, pw));
      } catch (x) { F.push(`data.enc.json in der Sicherung nicht lesbar (${x.message})`); }
    }
    return F.length ? F : { ok: true, name: e.name, notiz: e.notiz, abgelegt: e.abgelegt, bytes: e.bytes, dateien: namen.length, groesse: statSync(tgz).size };
  } catch (x) { return [`Sicherung nicht lesbar (${x.message})`]; }
  finally { rmSync(tmp, { recursive: true, force: true }); }
}

/* ---------------- Befehlszeile ---------------- */
const istHaupt = process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
if (istHaupt) {
  const [cmd, a1, a2, ...rest] = process.argv.slice(2);
  const pw = process.env.SPUREN_PW;
  const raus = (t, c) => { console.error(t); process.exit(c); };
  const opt = (k) => { const i = rest.indexOf(k); return i >= 0 ? rest[i + 1] : null; };
  try {
    if (!pw) raus("Aufruf: SPUREN_PW=… node tools/sicherung.mjs ablegen <repo> <archiv> [--monat JJJJ-MM] | pruefen <archiv>", 2);
    if (cmd === "ablegen" && a1 && a2) {
      const monat = opt("--monat") || new Date().toISOString().slice(0, 7);
      const r = sicherungAblegen(a1, a2, pw, monat);
      console.log(r.neu ? `abgelegt: ${r.name} (${r.id}, ${(r.bytes / 1e6).toFixed(1)} MB, Stand ${r.commit}, ${r.dateien} Dateien)` : `schon abgelegt: ${r.name} (${r.id}, Stand ${r.commit})`);
    } else if (cmd === "pruefen" && a1) {
      const F = sicherungPruefen(a1, pw);
      if (Array.isArray(F)) { for (const f of F) console.log("FEHLER " + f); console.log(`SICHERUNG: ${F.length} Fehler`); process.exit(1); }
      console.log(`${F.name}: ${F.notiz}, abgelegt ${F.abgelegt}, ${(F.bytes / 1e6).toFixed(1)} MB, ${F.dateien} Dateien, data.enc.json mit dem Passwort lesbar`);
      console.log("SICHERUNG: bestanden");
    } else raus("Aufruf: SPUREN_PW=… node tools/sicherung.mjs ablegen <repo> <archiv> [--monat JJJJ-MM] | pruefen <archiv>", 2);
  } catch (e) { raus(`Fehler: ${e.message}`, 1); }
}
