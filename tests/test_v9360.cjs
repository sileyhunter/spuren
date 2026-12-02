/* V9.36.0 (Etappe B8): Karte technisch – Heatmap zwischenspeichern, Kartenausschnitt merken, «Nacht» ohne Deckkraft-Regler (erfundene Werte) */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const KC = require("../js/karte-cache.js");
const KE = require("../js/karte-ebenen.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const spur = (id, n, x0) => ({ id, coords: Array.from({ length: n }, (_, i) => [x0 + i * 0.001, 46.8 + i * 0.0005]) });

test("Unterschrift: gleiche Liste gleich, jede Änderung ändert sie", () => {
  const a = [spur("a1", 10, 9.5), spur("a2", 20, 9.6)];
  const s = KC.signatur(a);
  assert.equal(KC.signatur([spur("a1", 10, 9.5), spur("a2", 20, 9.6)]), s);
  assert.notEqual(KC.signatur(a.slice(0, 1)), s, "Aktivität weniger");
  assert.notEqual(KC.signatur([...a, spur("a3", 5, 9.7)]), s, "Aktivität mehr");
  assert.notEqual(KC.signatur([spur("a1", 11, 9.5), spur("a2", 20, 9.6)]), s, "andere Punktzahl");
  assert.notEqual(KC.signatur([spur("a1", 10, 9.5), spur("a9", 20, 9.6)]), s, "andere ID");
  assert.notEqual(KC.signatur([spur("a1", 10, 9.5), spur("a2", 20, 9.61)]), s, "anderer Anfang");
  assert.match(s, /^heat-1:2:[0-9a-f]+$/);
  assert.equal(KC.signatur([]), "heat-1:0:811c9dc5");
});

test("Zwischenspeicher: zuletzt benutzte bleiben, die älteste fällt heraus", () => {
  const m = KC.Speicher(2);
  m.put("a", 1); m.put("b", 2); assert.equal(m.get("a"), 1);   // a ist jetzt neuer als b
  m.put("c", 3);
  assert.deepEqual(m.keys(), ["a", "c"]);
  assert.equal(m.get("b"), null);
  assert.equal(m.size, 2);
});

test("Kartenausschnitt: gültig wird bereinigt, ungültig oder alt ergibt null", () => {
  const jetzt = Date.UTC(2026, 11, 3);
  const v = KC.ansichtVon({ lng: 9.123456789, lat: 46.8 }, 11.23456, 12.4, 30.2, jetzt);
  assert.deepEqual(v.c, [9.12346, 46.8]);
  assert.equal(v.z, 11.23);
  assert.deepEqual(KC.ansicht(v, jetzt + 864e5), { c: [9.12346, 46.8], z: 11.23, b: 12, p: 30 });
  assert.equal(KC.ansicht(v, jetzt + 61 * 864e5), null, "älter als 60 Tage");
  assert.equal(KC.ansicht(null, jetzt), null);
  assert.equal(KC.ansicht({ c: [9, 91], z: 5 }, jetzt), null);
  assert.equal(KC.ansicht({ c: [9, 46], z: 0 }, jetzt), null);
  assert.equal(KC.ansicht({ c: [9, 46], z: "5" }, jetzt), null);
  assert.equal(KC.ansicht({ c: [9], z: 5 }, jetzt), null);
});

test("Zu grosse Heatmap wird nicht im Gerät gespeichert", () => {
  const f = (n) => ({ geometry: { coordinates: new Array(n) } });
  assert.equal(KC.speicherbar([f(1000), f(2000)]), true);
  assert.equal(KC.speicherbar([f(KC.PUNKTE_MAX), f(1)]), false);
});

test("«Nacht» hat keinen Deckkraft-Regler, Überlagerungen und andere Grundkarten behalten ihn", () => {
  assert.ok(KE.OHNE_REGLER.includes("nacht"));
  const n = KE.aktiveEbenen({ grund: "nacht", ebenen: ["wander"], op: { nacht: 40, wander: 50 } });
  const g = n.find((r) => r.art === "grund"), e = n.find((r) => r.key === "wander");
  assert.equal(g.op, null, "kein Regler");
  assert.equal(e.op, 50, "Überlagerung behält den Regler");
  assert.equal(KE.opWert({ nacht: 40 }, "nacht"), 100, "ein früher gespeicherter Wert wirkt nicht mehr");
  const farbe = KE.aktiveEbenen({ grund: "farbe", ebenen: [], op: { farbe: 70 } }).find((r) => r.art === "grund");
  assert.equal(farbe.op, 70);
  assert.ok(!/la-op/.test(KE.aktivHtml([g], (x) => x)), "kein Regler im HTML");
});

test("Verdrahtung: Seite lädt das Modul, Service Worker kennt es, Heatmap und Ausschnitt nutzen es", () => {
  const html = R("index.html");
  assert.match(html, /<script src="js\/karte-cache\.js"><\/script>/);
  assert.ok(R("sw.js").includes('"js/karte-cache.js"'));
  assert.match(html, /KC\.signatur\(acts\)/);
  assert.match(html, /heatMem\.get\(sig\)/);
  assert.match(html, /ansichtGemerkt = ansichtHerstellen\(\)/);
  assert.match(html, /map\.on\("moveend", ansichtMerken\)/);
  assert.match(html, /if \(fit && !ansichtGemerkt\) fitActivities\(acts\)/);
  assert.ok(!/localStorage\.setItem\([^)]*feats/.test(html), "Heatmap nie im Klartext in localStorage");
});
