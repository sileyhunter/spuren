// Datenformat der Trainingsdaten (data.enc.json), gemeinsam für crypt.mjs, serienlib.mjs und archiv.mjs (datenformat-2.0, V9.99.89).
//   v1 (bis V9.99.75): AES-256-GCM über das JSON
//   v2: AES-256-GCM über  [4 Byte Länge (Big Endian) | gzip des JSON | Nullen bis zum nächsten Vielfachen von 64 KiB]
//       Erst komprimieren, dann verschlüsseln: verschlüsselte Daten lassen sich nicht mehr komprimieren, die Übertragung wird dadurch rund 75 % kleiner.
//       Die Auffüllung verdeckt die genaue Grösse (gleiches Schema wie die Sekundenreihen SPS2, nur feiner gestuft).
//   Schlüssel, Salz und Runden (PBKDF2-SHA256) sind in beiden Formaten gleich: im Browser gespeicherte Schlüssel bleiben gültig.
//   Die Seite liest beide Formate (js/datenformat.js); die Werkzeuge schreiben ab jetzt v2, `crypt.mjs encrypt … --v1` schreibt noch v1.
import { createCipheriv, createDecipheriv, pbkdf2Sync, randomBytes } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";

export const BLOCK = 64 * 1024;
export const ITER = 250000;
const b64 = (b) => Buffer.from(b).toString("base64");
const ub64 = (s) => Buffer.from(s, "base64");

export const ableiten = (pw, salt, iter) => pbkdf2Sync(pw, salt, iter, 32, "sha256");

/** Klartext (JSON-Bytes) → Bytes, die verschlüsselt werden (v2: Länge, gzip, Nullen). */
export function einpacken(plain) {
  const gz = gzipSync(plain, { level: 9 });
  const total = Math.ceil((4 + gz.length) / BLOCK) * BLOCK;
  const body = Buffer.alloc(total);                       // Nullen
  body.writeUInt32BE(gz.length, 0);
  gz.copy(body, 4);
  return body;
}

/** Entschlüsselte v2-Bytes → Klartext. Wirft bei falscher Länge oder Auffüllung. */
export function auspacken(pt) {
  if (pt.length < 4) throw new Error("Daten zu kurz");
  const n = pt.readUInt32BE(0);
  if (n > pt.length - 4) throw new Error("Längenangabe ungültig");
  for (let i = 4 + n; i < pt.length; i++) if (pt[i] !== 0) throw new Error("Auffüllung ungültig");
  return gunzipSync(pt.subarray(4, 4 + n));
}

/** Klartext → Datei-Inhalt (Objekt für data.enc.json). format 2 (Standard) oder 1. */
export function schliessen(key, salt, iter, plain, format = 2) {
  if (format !== 1 && format !== 2) throw new Error("unbekanntes Format " + format);
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([c.update(format === 2 ? einpacken(plain) : plain), c.final(), c.getAuthTag()]);
  return { v: format, salt: b64(salt), iter, iv: b64(iv), ct: b64(ct) };
}

/** Inhalt von data.enc.json (Objekt) → Klartext (Buffer). Wirft bei falschem Schlüssel, Manipulation oder unbekanntem Format. */
export function oeffnen(p, key) {
  const v = p.v == null ? 1 : p.v;
  if (v !== 1 && v !== 2) throw new Error("unbekanntes Datenformat v" + v);
  const raw = ub64(p.ct);
  const d = createDecipheriv("aes-256-gcm", key, ub64(p.iv));
  d.setAuthTag(raw.subarray(raw.length - 16));
  const pt = Buffer.concat([d.update(raw.subarray(0, raw.length - 16)), d.final()]);
  return v === 2 ? auspacken(pt) : pt;
}

/** Passwort + Datei-Objekt → Schlüssel. */
export const schluesselAus = (p, pw) => ableiten(pw, ub64(p.salt), p.iter);
