// Ver- und Entschlüsseln der Trainingsdaten (AES-256-GCM, Schlüssel per PBKDF2-SHA256 aus dem Passwort).
// Kompatibel mit der Entschlüsselung im Browser (WebCrypto).
// Aufruf:  SPUREN_PW=... node tools/crypt.mjs encrypt data.json data.enc.json [--v1]
//          SPUREN_PW=... node tools/crypt.mjs decrypt data.enc.json data.json
// V9.99.89 datenformat-2.0: encrypt schreibt Format v2 (erst gzip, dann verschlüsseln, Auffüllung auf 64 KiB; Einzelheiten in tools/datenformat.mjs),
// `--v1` das alte Format. decrypt liest beide. Vor dem Schreiben wird die neue Datei wieder geöffnet und mit der Eingabe verglichen; geschrieben wird erst in eine
// Zwischendatei und dann umbenannt, damit eine unterbrochene Ausführung nie eine halbe data.enc.json hinterlässt.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { ITER, ableiten, oeffnen, schliessen } from "./datenformat.mjs";

const [mode, inp, out, ...opt] = process.argv.slice(2);
const pw = process.env.SPUREN_PW;
if (!pw || !mode || !inp || !out) {
  console.error("Aufruf: SPUREN_PW=... node tools/crypt.mjs encrypt|decrypt <ein> <aus> [--v1]");
  process.exit(2);
}
const ub64 = (s) => Buffer.from(s, "base64");

if (mode === "encrypt") {
  // Salz bleibt gleich, damit im Browser gespeicherte Schlüssel gültig bleiben
  let salt = randomBytes(16), iter = ITER;
  if (existsSync(out)) {
    try { const old = JSON.parse(readFileSync(out, "utf8")); salt = ub64(old.salt); iter = old.iter; } catch {}
  }
  const klar = readFileSync(inp);
  try { JSON.parse(klar.toString("utf8")); } catch { console.error("Eingabe ist kein gültiges JSON – nichts geschrieben."); process.exit(1); }
  const format = opt.includes("--v1") ? 1 : 2;
  const key = ableiten(pw, salt, iter);
  const p = schliessen(key, salt, iter, klar, format);
  if (!oeffnen(JSON.parse(JSON.stringify(p)), key).equals(klar)) { console.error("Prüfung nach dem Verschlüsseln fehlgeschlagen – nichts geschrieben."); process.exit(1); }
  const text = JSON.stringify(p), tmp = out + ".neu";
  writeFileSync(tmp, text);
  renameSync(tmp, out);
  console.log(`verschlüsselt: ${out} (Format v${format}, ${(text.length / 1e6).toFixed(2)} MB)`);
} else if (mode === "decrypt") {
  const p = JSON.parse(readFileSync(inp, "utf8"));
  const pt = oeffnen(p, ableiten(pw, ub64(p.salt), p.iter));
  writeFileSync(out, pt, { mode: 0o600 });             // Klartext nur für den eigenen Benutzer lesbar (Audit V6.4 C, N4)
  console.log(`entschlüsselt: ${out}`);
} else {
  console.error("Modus muss encrypt oder decrypt sein");
  process.exit(2);
}
