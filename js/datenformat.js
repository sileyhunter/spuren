/* Ironman Notebook V9.99.89 datenformat-2.0 – Datenformat der verschlüsselten Trainingsdaten (data.enc.json) lesen.
   v1: AES-256-GCM über das JSON.  v2: AES-256-GCM über [4 Byte Länge (Big Endian) | gzip des JSON | Nullen] – erst komprimiert, dann verschlüsselt (Werkzeuge: tools/datenformat.mjs).
   Rein, ohne DOM; im Browser window.DATENFORMAT, in Node require("./datenformat.js").
   - DATENFORMAT.lesen(payload, pt, gunzip?) → Promise<Objekt>   pt = entschlüsselte Bytes (ArrayBuffer oder Uint8Array); gunzip optional (Tests), sonst DecompressionStream,
     ohne den (Safari vor 16.4) der eigene Dekoder KOMPAT.gunzip aus js/kompat.js.
   Fehler, die nicht am Passwort liegen (Format zu neu, Browser zu alt), tragen formatFehler = true: die Seite löscht dann den gemerkten Schlüssel nicht. */
(function (root, factory) {
  const D = factory(root);
  if (typeof module === "object" && module.exports) module.exports = D;
  if (root) root.DATENFORMAT = D;
})(typeof window !== "undefined" ? window : (typeof self !== "undefined" ? self : null), function (root) {
  "use strict";
  const formatFehler = (text) => Object.assign(new Error(text), { formatFehler: true });

  async function gunzip(u8) {
    if (typeof DecompressionStream === "function") {
      const ds = new Blob([u8]).stream().pipeThrough(new DecompressionStream("gzip"));
      return new Uint8Array(await new Response(ds).arrayBuffer());
    }
    const K = typeof globalThis !== "undefined" ? globalThis.KOMPAT : root && root.KOMPAT;
    if (K && K.gunzip) return K.gunzip(u8);
    throw formatFehler("Dieser Browser kann die Daten nicht entpacken (Safari ab 16.4 nötig).");
  }

  async function lesen(payload, pt, entpacker) {
    const v = payload && payload.v != null ? payload.v : 1;
    const u8 = pt instanceof Uint8Array ? pt : new Uint8Array(pt);
    if (v === 1) return JSON.parse(new TextDecoder().decode(u8));
    if (v !== 2) throw formatFehler("Diese Seite kennt das Datenformat v" + v + " noch nicht – die Seite neu laden oder aktualisieren.");
    if (u8.length < 4) throw new Error("Daten zu kurz");
    const n = ((u8[0] << 24) | (u8[1] << 16) | (u8[2] << 8) | u8[3]) >>> 0;
    if (n > u8.length - 4) throw new Error("Längenangabe ungültig");
    const klar = await (entpacker || gunzip)(u8.subarray(4, 4 + n));
    return JSON.parse(new TextDecoder().decode(klar));
  }

  return { VERSION: "datenformat-2.0", lesen, gunzip };
});
