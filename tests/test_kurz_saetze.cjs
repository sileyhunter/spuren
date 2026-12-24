/* V9.99.150 kurz-saetze-1.0 (Silas 24.12.2026: «okee» zu «Bei 40/20 auf Zwift prüft die Seite, ob du den zweiten Satz gehalten hast, bevor sie drei Sätze plant»): Zwift-Fahrten tragen keine Schritte der Uhr; die Sätze kommen aus den
   Sekundenwerten. Alles erfunden. */
"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const V64 = require("../js/v64.js"), AN = require("../js/analyse.js"), R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
let r = 5; const rausch = () => ((r = (r * 16807) % 2147483647) / 2147483647 - 0.5) * 24;
/** Teile [[Watt, Sekunden]] → Reihe alle dt Sekunden */
const reihe = (T, dt) => { const w = []; for (const [p, s] of T) for (let k = 0; k < s / dt; k++) w.push(p == null ? null : Math.max(0, Math.round(p + rausch()))); return { dt, n: w.length, t: w.map((_, i) => i * dt), w }; };
const satz = (n, an, aus, w, p) => Array.from({ length: n }, () => [[w, an], [p || 140, aus]]).flat(), EIN = [[120, 300], [170, 360], [215, 120], [130, 120]], AUS = [[120, 480]];
const zwei = (w1, w2, n2, an, aus) => reihe([...EIN, ...satz(10, an || 40, aus || 20, w1), [130, 180], ...satz(n2 == null ? 10 : n2, an || 40, aus || 20, w2), ...AUS], 2);

test("Sätze aus den Sekundenwerten: 2 × 10 × 40/20 und 30/15, drei Sätze, Serienpause trennt; Leistung je Satz stimmt auf wenige Watt", () => {
  const a = AN.kurzSaetze(zwei(320, 316)); assert.deepEqual(a.map((x) => x.n), [10, 10]); assert.ok(Math.abs(a[0].w - 320) < 8 && Math.abs(a[1].w - 316) < 8, JSON.stringify(a));
  assert.deepEqual(AN.kurzSaetze(zwei(320, 316, 13, 30, 15)).map((x) => x.n), [10, 13]); assert.deepEqual(AN.kurzSaetze(reihe([...EIN, ...satz(8, 40, 20, 300), [120, 180], ...satz(8, 40, 20, 300), [120, 180], ...satz(5, 40, 20, 296), ...AUS], 2)).map((x) => x.n), [8, 8, 5]);
  assert.deepEqual(AN.kurzSaetze(zwei(320, 262)).map((x) => x.n), [10, 10], "auch ein deutlich schwächerer Satz wird erkannt");
});
test("Lange Intervalle, Grundlage, keine Leistung, zu grobe oder zu kurze Reihen ergeben keine Sätze", () => {
  assert.deepEqual(AN.kurzSaetze(reihe([...EIN, [300, 300], [130, 180], [300, 300], [130, 180], [300, 300], ...AUS], 2)), []); assert.deepEqual(AN.kurzSaetze(reihe([[180, 3600]], 2)), []);
  assert.equal(AN.kurzSaetze({ dt: 2, n: 3, t: [0, 2, 4], w: null }), null); assert.equal(AN.kurzSaetze(null), null); assert.equal(AN.kurzSaetze(reihe([[200, 2400]], 10)), null); assert.equal(AN.kurzSaetze(reihe([[200, 300]], 2)), null);
});
test("Nächste kurze Einheit: gehalten → 3 Serien; schwächer, abgebrochen oder nur ein Satz → 2 Serien mit passendem Satz; ohne Sekundenwerte wie bisher", () => {
  const D = V64.KURZ.seit, A = (s) => ({ date: D, name: "Zwift - Intervals icu: VO2max 40/20", sport: "rad", dur: 3000, mv: 3000, kurz_saetze: s }), st = (s) => V64.kurzStand([A(s)]);
  assert.equal(st([{ n: 10, w: 320 }, { n: 10, w: 316 }]), null); assert.equal(st([{ n: 10, w: 320 }, { n: 10, w: 296 }]), "abfall"); assert.equal(st([{ n: 10, w: 320 }, { n: 6, w: 320 }]), "abfall", "abgebrochener Satz"); assert.equal(st([{ n: 10, w: 320 }]), "abfall"); assert.equal(st([{ n: 10, w: 320 }, { n: 2, w: 320 }]), "abfall");
  assert.equal(st(undefined), null); assert.equal(st([]), null, "nichts erkannt: wie bisher gelungen"); assert.equal(V64.kurzStand([]), "erst"); assert.equal(V64.kurzErst([A([{ n: 10, w: 320 }, { n: 5, w: 280 }])]), true); assert.equal(V64.kurzErst([A(null)]), false);
  const w = (k) => { for (let i = 0; i < 9; i++) for (const t of V64.woche({ woche: V64.addDays("2027-01-04", 7 * i), stunden: 11, modell: "polarisiert", abwechslung: true, phase: "Grundlage", kurzErst: k }).tage) for (const e of t.einheiten) if (e.sport === "rad" && e.id === "rad_vo2_4020") return e.ablauf.join(" "); return null; };
  assert.match(w("abfall"), /letzten Mal.*2 Serien/); assert.doesNotMatch(w("abfall"), /zum ersten Mal/); assert.match(w("erst"), /zum ersten Mal/); assert.match(w(true), /zum ersten Mal/); assert.doesNotMatch(w(null), /2 Serien/);
});
test("Seite: lädt die Reihe höchstens einmal je Fahrt, merkt sich nur das Ergebnis und zeichnet nur neu, wenn sich etwas ändert", () => {
  const u = R("js/v64-ui.js"); assert.match(u, /kurzSaetze/); assert.match(u, /kurzErst: V\.kurzStand\(/); assert.match(u, /EX\.lade/);
});
