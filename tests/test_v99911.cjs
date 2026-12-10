// V9.99.11 Rennen: Vergleich mehrerer Rennen derselben Reihe übereinander (rennen-ueberlagerung-1.0). Alle Werte erfunden.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const RV = require("../js/rennen-verlauf.js");
const RN = require("../js/rennen.js");

/** Erfundene Radreihe im 2-s-Takt: vier gleich lange Viertel mit 150/200/250/300 W (plus `plus`), Puls 130 + Viertel·10 (plus `hrPlus`), Tempo `v` m/s;
 *  optional zehn Minuten Stillstand (v = 0, 0 W) in der Mitte des zweiten Viertels. */
function rad(sek, opt) {
  opt = opt || {};
  const n = Math.floor(sek / 2), S = { n, dt: 2, t: [], hr: [], v: [], d: [], w: [] }; let d = 0;
  const von = Math.floor(n * 0.30), bis = von + 300;
  for (let i = 0; i < n; i++) {
    const q = Math.min(3, Math.floor(i / n * 4)), steh = opt.stehen && i >= von && i < bis;
    const v = steh ? 0 : (opt.v || 8);
    d += v * 2;
    S.t.push(i * 2 + 2); S.hr.push(130 + q * 10 + (opt.hrPlus || 0)); S.v.push(v); S.d.push(Math.round(d)); S.w.push(steh ? 0 : 150 + q * 50 + (opt.plus || 0));
  }
  return S;
}
function lauf(sek, v0) {
  const n = Math.floor(sek / 2), S = { n, dt: 2, t: [], hr: [], v: [], d: [], w: null }; let d = 0;
  for (let i = 0; i < n; i++) { const v = v0 + (i > n / 2 ? -0.2 : 0); d += v * 2; S.t.push(i * 2 + 2); S.hr.push(150 + Math.round(i / 80)); S.v.push(v); S.d.push(Math.round(d)); }
  return S;
}
const A = () => ({ name: "Rennen 1", label: "31.8.24", sport: "rad", S: rad(7200) });
const B = (o) => ({ name: "Rennen 2", label: "30.8.25", sport: "rad", S: rad(7200, o) });

test("Empfehlung: nach Distanz nur bei gleich langer Strecke mit Distanzkanal, sonst nach Zeit", () => {
  assert.equal(RV.empfehlung([A(), B()]), "dist");
  assert.equal(RV.empfehlung([A(), { sport: "rad", S: rad(7200, { v: 11 }) }]), "zeit", "40 % längere Strecke");
  const ohne = rad(7200); ohne.d = ohne.d.map(() => null);
  assert.equal(RV.empfehlung([A(), { sport: "rad", S: ohne }]), "zeit", "ohne Distanz");
  assert.equal(RV.empfehlung([A()]), "zeit");
});

test("Vergleich nach Zeit: zwei Reihen, Verlauf und vier Abschnitte stimmen", () => {
  const U = RV.ueber([A(), B({ plus: 10, hrPlus: -4 })], "zeit");
  assert.equal(U.ok, true); assert.equal(U.modus, "zeit"); assert.equal(U.art, "watt"); assert.equal(U.sport, "rad");
  assert.equal(U.serien.length, 2); assert.ok(U.hatY && U.hatHr);
  assert.ok(Math.abs(U.xmax - 7200) <= 2, "Achse reicht bis zur längsten Zeit");
  assert.ok(U.serien.every((s) => s.punkte.length > 100 && s.punkte.length < 200), "etwa 160 Fenster");
  const v0 = U.serien[0].viertel, v1 = U.serien[1].viertel;
  assert.deepEqual(v0.map((v) => Math.round(v.w)), [150, 200, 250, 300]);
  assert.deepEqual(v1.map((v) => Math.round(v.w)), [160, 210, 260, 310]);
  assert.deepEqual(v0.map((v) => Math.round(v.hr)), [130, 140, 150, 160]);
  assert.deepEqual(v1.map((v) => Math.round(v.hr)), [126, 136, 146, 156]);
});

test("Vergleich nach Distanz: Stillstand zählt nicht, die Achse läuft in Kilometern", () => {
  const U = RV.ueber([A(), { name: "R2", label: "x", sport: "rad", S: rad(7200, { stehen: true }) }], "dist");
  assert.equal(U.ok, true); assert.equal(U.modus, "dist");
  assert.ok(U.xmax > 50 && U.xmax < 60, "7200 s bei 8 m/s ≈ 57,6 km, " + U.xmax);
  const w = U.serien[1].viertel.map((v) => Math.round(v.w));
  assert.deepEqual(w, [150, 205, 255, 300], "Viertel nach Strecke, die Pause (0 W) zählt nicht mit: " + w);
  const Z = RV.ueber([A(), { name: "R2", label: "x", sport: "rad", S: rad(7200, { stehen: true }) }], "zeit");
  assert.deepEqual(Z.serien[1].viertel.map((v) => Math.round(v.w)), [150, 200, 250, 300], "auch die Abschnitte nach Zeit lassen den Stillstand weg");
  assert.ok(Z.serien[1].punkte.some((p) => p.y < 100), "die Linie nach Zeit zeigt die Pause als Einbruch (wie im Verlauf des einzelnen Rennens)");
  assert.ok(U.serien[1].punkte.every((p) => !(p.y < 100)), "keine Null-Watt-Fenster aus dem Stillstand");
});

test("Lauf: Tempo statt Leistung, Abschnitte mit Tempo", () => {
  const U = RV.ueber([{ name: "a", label: "A", sport: "lauf", S: lauf(3600, 3.4) }, { name: "b", label: "B", sport: "lauf", S: lauf(3600, 3.6) }], "zeit");
  assert.equal(U.ok, true); assert.equal(U.art, "tempo"); assert.equal(U.sport, "lauf");
  const t = U.serien[0].viertel[0].pace_s; assert.ok(Math.abs(t - 1000 / 3.4) < 2, String(t));
  assert.ok(U.serien[1].viertel[0].pace_s < U.serien[0].viertel[0].pace_s, "schnelleres Rennen hat das kleinere Tempo in s/km");
  const h = RV.ueberHTML(U);
  assert.match(h, /Tempo \(min\/km\)/); assert.match(h, /\d:\d\d \/km/); assert.match(h, /s\/km (schneller|langsamer)/);
});

test("Fehlerfälle: zu wenige, gemischte Sportarten, zu kurz, ohne Distanz nach Distanz", () => {
  assert.equal(RV.ueber([A()], "zeit").ok, false);
  assert.equal(RV.ueber([A(), { sport: "lauf", S: lauf(3600, 3.4) }], "zeit").ok, false);
  assert.equal(RV.ueber([A(), { sport: "rad", S: { n: 3, t: [1, 2, 3], hr: [1, 2, 3] } }], "zeit").ok, false);
  const ohne = rad(7200); ohne.d = ohne.d.map(() => null);
  const U = RV.ueber([A(), { sport: "rad", S: ohne }], "dist");
  assert.equal(U.ok, false); assert.match(RV.ueberHTML(U), /class="hint"/);
  assert.match(RV.ueberHTML(null), /class="hint"/);
  assert.equal(RV.ueber([A(), B(), B(), B(), B()], "zeit").serien.length, 4, "höchstens vier Reihen");
});

test("Ohne Leistung fällt das Rad auf km/h zurück; ohne Puls gibt es nur eine Grafik", () => {
  const a = rad(7200), b = rad(7200); a.w = null; b.w = null;
  const U = RV.ueber([{ sport: "rad", label: "1", S: a }, { sport: "rad", label: "2", S: b }], "zeit");
  assert.equal(U.art, "kmh"); assert.match(RV.ueberHTML(U), /Geschwindigkeit \(km\/h\)/);
  const c = rad(7200), d = rad(7200); c.hr = null; d.hr = null;
  const V = RV.ueber([{ sport: "rad", label: "1", S: c }, { sport: "rad", label: "2", S: d }], "zeit");
  assert.equal(V.hatHr, false); assert.equal((RV.ueberHTML(V).match(/<svg class="rn-vl-svg/g) || []).length, 1);
});

test("Ausgabe: zwei Grafiken, Legende, Tabelle mit Unterschied, Dezimalkomma, keine NaN, Punkte im Bild", () => {
  const h = RV.ueberHTML(RV.ueber([A(), B({ plus: 10, hrPlus: -4 })], "zeit"));
  assert.equal((h.match(/<svg class="rn-vl-svg rn-ue-svg"/g) || []).length, 2);
  assert.equal((h.match(/class="rn-vl-linie rn-ue-l0"/g) || []).length, 3, "Legende + zwei Grafiken");
  assert.equal((h.match(/class="rn-vl-linie rn-ue-l1"/g) || []).length, 3);
  assert.match(h, /31\.8\.24/); assert.match(h, /30\.8\.25/);
  assert.equal((h.match(/Viertel<\/th>/g) || []).length, 4); assert.match(h, /Unterschied/);
  assert.match(h, /\+10 W<small>Puls −4<\/small>/);
  assert.match(h, /Nach Zeit/); assert.ok(!/NaN|undefined|Infinity/.test(h));
  for (const m of h.matchAll(/ d="([^"]+)"/g)) for (const [x, y] of [...m[1].matchAll(/[ML]([\d.]+),([\d.]+)/g)].map((q) => [+q[1], +q[2]])) assert.ok(x >= 0 && x <= 340 && y >= 0 && y <= 118, `Punkt im Bild ${x},${y}`);
  const dist = RV.ueberHTML(RV.ueber([A(), B()], "dist"));
  assert.match(dist, /Nach Distanz/); assert.match(dist, /\d km<\/text>/); assert.ok(!/NaN|undefined|Infinity/.test(dist));
  const drei = RV.ueberHTML(RV.ueber([A(), B(), B()], "zeit"));
  assert.ok(!/Unterschied/.test(drei), "die Spalte «Unterschied» gibt es nur bei zwei Rennen");
  assert.match(drei, /rn-ue-l2/);
});

test("Puls bei gleicher Leistung: nur gleichmässige Fenster, Stufen von 50 W, Unterschied bei zwei Rennen", () => {
  const U = RV.ueber([A(), B({ plus: 10, hrPlus: -4 })], "zeit");
  const G = U.gleich;
  assert.ok(G && G.einheit === "W" && G.schritt === 50);
  assert.deepEqual(G.zeilen.map((z) => [z.lo, z.hi]), [[150, 200], [200, 250], [250, 300], [300, 350]]);
  assert.deepEqual(G.zeilen.map((z) => Math.round(z.zellen[0].hr)), [130, 140, 150, 160]);
  assert.deepEqual(G.zeilen.map((z) => Math.round(z.zellen[1].hr)), [126, 136, 146, 156]);
  assert.ok(G.zeilen.every((z) => z.zellen.every((c) => c.n >= 30 && c.min >= 25)), "je Stufe rund eine halbe Stunde");
  const h = RV.ueberHTML(U);
  assert.match(h, /Puls bei gleicher Leistung/); assert.match(h, /150–200 W/); assert.match(h, /−4<small>Puls<\/small>/);
  assert.match(h, /Vier gleiche Abschnitte/);
  // schwankende Leistung (abwechselnd 100 und 300 W, Mittel 200 W) ist kein gleichmässiger Abschnitt
  const unruhig = rad(7200); unruhig.w = unruhig.w.map((_, i) => (i % 2 ? 300 : 100));
  const V = RV.ueber([{ sport: "rad", label: "1", S: unruhig }, { sport: "rad", label: "2", S: unruhig }], "zeit");
  assert.equal(V.gleich, null); assert.ok(!/Puls bei gleicher/.test(RV.ueberHTML(V)));
});

test("Puls bei gleichem Tempo beim Lauf: Stufen von 15 s/km, nur gemeinsame Stufen", () => {
  const U = RV.ueber([{ name: "a", label: "A", sport: "lauf", S: lauf(3600, 3.4) }, { name: "b", label: "B", sport: "lauf", S: lauf(3600, 3.6) }], "zeit");
  assert.ok(U.gleich && U.gleich.einheit === "/km" && U.gleich.schritt === 15);
  assert.deepEqual(U.gleich.zeilen.map((z) => [z.lo, z.hi]), [[285, 300]], "nur die Stufe, die beide Läufe laufen");
  const h = RV.ueberHTML(U);
  assert.match(h, /Puls bei gleichem Tempo/); assert.match(h, /4:45–5:00 \/km/);
});

test("Achsen beginnen nie unter null (Leistung mit Pausen)", () => {
  const U = RV.ueber([A(), { name: "R2", label: "x", sport: "rad", S: rad(7200, { stehen: true }) }], "zeit");
  const h = RV.ueberHTML(U);
  assert.ok(!/>−\d|>-\d/.test(h), "keine negative Achsenmarke");
  const e = RV.html(RV.verlauf(rad(7200, { stehen: true }), "rad"));
  assert.ok(!/>−\d|>-\d/.test(e), "auch im Verlauf eines einzelnen Rennens");
});

test("Serien-Zeilen tragen Aktivität und Sportart für den Vergleich", () => {
  const a = { id: "m1", sport: "rad", date: "2024-08-31", km: 140, hm: 3800, dur: 29000, el: 29540, hr: 173, watt: 240, np: 228, t0: 1 };
  const b = { id: "m2", sport: "rad", date: "2025-08-30", km: 106, hm: 1400, dur: 22600, el: 23584, hr: 172, watt: 253, np: 245, t0: 2 };
  const S = RN.serien(RN.alle({ activities: [a, b], rennen_ergebnisse: [
    { id: "x24", name: "X 2024", datum: "2024-08-31", sport: "rad", serie: "x", serie_name: "X", aktivitaeten: ["m1"] },
    { id: "x25", name: "X 2025", datum: "2025-08-30", sport: "rad", serie: "x", serie_name: "X", aktivitaeten: ["m2"] }] }, null).rennen);
  assert.deepEqual(S[0].zeilen.map((z) => [z.aid, z.sport]), [["m1", "rad"], ["m2", "rad"]]);
});

test("Seite: Knopf lädt erst beim Antippen, Wahl der Achse, Zustand bleibt, Stile nur mit Variablen, Cache nachgeführt", () => {
  const ui = R("js/rennen-ui.js"), sw = R("sw.js"), c = R("css/v6.css");
  assert.match(ui, /data-rn-ue-knopf/); assert.match(ui, /data-rn-ue-modus/); assert.match(ui, /RV\.empfehlung\(geladen\)/);
  assert.match(ui, /ue: new Map\(\)/, "fertige Vergleiche bleiben beim Neuzeichnen");
  assert.ok(!/EX\.lade\(/.test(ui.slice(0, ui.indexOf("async function ladeUeber"))) || /EX\.lade\(a\)/.test(ui), "geladen wird nur in den Lade-Funktionen");
  assert.ok(ui.indexOf("EX.lade(a)") > ui.indexOf("async function ladeVerlauf"));
  assert.match(sw, /const CACHE = "notebook-v99(?:911-rennen-ueberlagerung|[0-9]{2,3}-[a-z-]+)-2026-12-\d\d"/);
  const css = c.slice(c.indexOf("V9.99.11 rennen-ueberlagerung-1.0")).replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(css.length > 300 && !/#[0-9a-fA-F]{3,8}\b/.test(css), "nur Variablen");
  for (const k of ["--accent", "--accent-2", "--warn", "--muted"]) assert.ok(css.includes(`var(${k})`), k);
});
