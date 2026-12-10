// V9.99.9 Rennen: Verlauf aus den Sekundenreihen (rennen-verlauf-1.0). Alle Werte erfunden.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const RV = require("../js/rennen-verlauf.js");

/** Erfundene Laufreihe wie AN.decode sie liefert: 2-s-Takt, gleichmässig 3,4 m/s, Puls steigt, nach 1000 Werten 60 s Pause. */
function lauf(n, opt) {
  opt = opt || {};
  const S = { n, dt: 2, t: [], hr: [], v: [], d: [], w: null }; let d = 0, t = 0;
  for (let i = 0; i < n; i++) {
    if (opt.pause && i === opt.pause) t += 60;
    t += 2;
    const v = i >= 1000 && i < 1010 && opt.stehen ? 0 : (opt.zweite && i >= n / 2 ? 3.6 : 3.4);
    d += v * 2; S.t.push(t); S.hr.push(150 + Math.round(i / 40)); S.v.push(v); S.d.push(Math.round(d));
  }
  return S;
}
function rad(n) {
  const S = { n, dt: 2, t: [], hr: [], v: [], d: [], w: [] }; let d = 0;
  for (let i = 0; i < n; i++) { const v = 8; d += v * 2; S.t.push(i * 2 + 2); S.hr.push(120 + Math.round(i / 60)); S.v.push(v); S.d.push(Math.round(d)); S.w.push(i % 400 < 200 ? 250 : 150); }
  return S;
}

test("Achse: glatte Marken, die den Bereich umschliessen", () => {
  const a = RV.achse(143, 187, 3);
  assert.ok(a.min <= 143 && a.max >= 187 && a.marken.length >= 3 && a.marken.length <= 6);
  assert.deepEqual(a.marken, [140, 160, 180, 200]);
  assert.ok(RV.achse(5, 5, 3).max > RV.achse(5, 5, 3).min, "gleiche Werte ergeben trotzdem einen Bereich");
  assert.equal(RV.achse(NaN, 3), null);
});

test("Lauf: Tempo aus der Geschwindigkeit, Lücken bei Pausen, Stillstand zählt nicht ins Tempo", () => {
  const v = RV.verlauf(lauf(2400, { pause: 1200, stehen: true }), "lauf");
  assert.equal(v.art, "tempo"); assert.ok(v.punkte.length > 50);
  const mitY = v.punkte.filter((p) => p.y != null);
  assert.ok(mitY.every((p) => Math.abs(p.y - 1000 / 3.4) < 6), "überall um 4:54/km, auch dort, wo kurz gestanden wurde");
  const idx = v.punkte.map((p) => p.i); let luecke = false; for (let k = 1; k < idx.length; k++) if (idx[k] - idx[k - 1] > 1) luecke = true;
  assert.ok(luecke, "die Pause von 60 s ist eine Lücke im Verlauf");
  assert.ok(v.punkte.every((p) => p.t >= 0 && p.t <= v.tmax + v.fenster_s));
});

test("Lauf: Abschnitte je Kilometer (bis 12 km) und je 5 km (länger), Hälften nach Distanz", () => {
  const kurz = RV.verlauf(lauf(2400), "lauf");                      // ca. 16 km → 5-km-Blöcke
  assert.equal(kurz.zeilen_einheit, "km");
  assert.deepEqual(kurz.zeilen.map((z) => [z.von, z.bis]).slice(0, 3), [[0, 5], [5, 10], [10, 15]]);
  assert.ok(kurz.zeilen.every((z) => Math.abs(z.pace_s - 1000 / 3.4) < 4 && z.hr > 100));
  const k10 = RV.verlauf(lauf(1400), "lauf");                       // ca. 9,5 km → je km
  assert.equal(k10.zeilen[0].bis, 1); assert.ok(k10.zeilen.length >= 9);
  const h = RV.verlauf(lauf(2400, { zweite: true }), "lauf").haelften;
  assert.ok(h.pace2_s < h.pace1_s && h.diff_s < 0, "schnellere zweite Hälfte → negative Differenz");
  assert.ok(h.hr2 > h.hr1);
  assert.ok(Math.abs(h.km_halb - 8.2) < 0.3);
});

test("Rad: Leistung, Abschnitte nach Zeit (15 min bis 1,5 h, sonst 30 min), km/h aus der Distanz", () => {
  const v = RV.verlauf(rad(3000), "rad");                           // 6000 s = 1:40 → 30-min-Blöcke
  assert.equal(v.art, "watt"); assert.equal(v.zeilen_einheit, "zeit");
  assert.equal(v.zeilen[0].t1 - v.zeilen[0].t0, 1800);
  assert.ok(Math.abs(v.zeilen[0].w - 200) < 8 && Math.abs(v.zeilen[0].kmh - 28.8) < 0.5);
  const kurz = RV.verlauf(rad(1500), "rad");                        // 50 min → 15-min-Blöcke
  assert.equal(kurz.zeilen[0].t1 - kurz.zeilen[0].t0, 900);
  const ohneW = rad(1500); ohneW.w = null;
  assert.equal(RV.verlauf(ohneW, "rad").art, "kmh", "ohne Leistungsmesser Geschwindigkeit");
});

test("fehlende oder zu kurze Reihen ergeben nichts statt Unsinn", () => {
  assert.equal(RV.verlauf(null, "lauf"), null);
  assert.equal(RV.verlauf({ n: 3, t: [0, 2, 4] }, "lauf"), null);
  assert.equal(RV.verlauf({ n: 20, dt: 2, t: Array.from({ length: 20 }, (_, i) => i * 2), hr: null, v: null, w: null, d: null }, "lauf"), null);
  assert.match(RV.html(null), /kein Verlauf/);
  const nurPuls = { n: 400, dt: 2, t: Array.from({ length: 400 }, (_, i) => i * 2 + 2), hr: Array(400).fill(140), v: null, w: null, d: null };
  const v = RV.verlauf(nurPuls, "rad"); assert.ok(v && !v.hatY && v.hatHr);
  assert.equal((RV.html(v).match(/<svg/g) || []).length, 1, "nur der Puls wird gezeichnet");
});

test("Ausgabe: zwei Grafiken, Hilfslinien LT1/LT2, Tabelle, keine NaN, Dezimalkomma, Ausreisser im Bild", () => {
  const S = lauf(2400); S.hr[3] = 60; S.v[5] = 6;                   // Ausreisser am Anfang
  const v = RV.verlauf(S, "lauf");
  const h = RV.html(v, { tempo: [{ wert: 290, name: "LT1" }, { wert: 255, name: "LT2" }], puls: [{ wert: 169, name: "LT1" }, { wert: 182, name: "LT2" }] });
  assert.equal((h.match(/<svg/g) || []).length, 2);
  assert.ok((h.match(/rn-vl-ref/g) || []).length >= 2 && /LT2/.test(h));
  assert.ok(/<table>/.test(h) && /Abschnitt/.test(h));
  assert.ok(!/NaN|undefined|Infinity/.test(h));
  assert.ok(!/\d\.\d min/.test(h), "Dezimalkomma wie in der übrigen Ansicht");
  for (const m of h.matchAll(/ d="([^"]+)"/g)) for (const [, x, y] of m[1].matchAll(/[ML]([\d.]+),([\d.]+)/g)) { assert.ok(+y >= 0 && +y <= 104 && +x >= 0 && +x <= 340, "Punkt im Bild"); }
  assert.ok(/Nach Distanz geteilt/.test(h));
  assert.ok(!/Hilfslinien|Gestrichelt/.test(RV.html(RV.verlauf(rad(1500), "rad"))), "ohne Referenz kein Hinweis auf Hilfslinien");
});

test("Seite: Knopf lädt die Reihe erst bei Bedarf, EX.lade, Skript im Shell, Stile nur mit Variablen", () => {
  const ui = R("js/rennen-ui.js"), ex = R("js/explorer.js"), idx = R("index.html"), sw = R("sw.js");
  assert.match(ex, /EX\.lade = laden;/);
  assert.match(ui, /data-rn-vl-knopf/); assert.match(ui, /EX\.lade\(a\)/); assert.match(ui, /st\.vl\.set\(id, html\)/, "fertige Verläufe bleiben beim Neuzeichnen");
  assert.ok(!/EX\.lade\(/.test(ui.slice(0, ui.indexOf("function verlaufBlock"))), "nichts wird beim Öffnen der Ansicht geladen");
  const at = (n) => idx.indexOf(`<script src="js/${n}.js`);
  assert.ok(at("rennen") > 0 && at("rennen-verlauf") > at("rennen") && at("rennen-verlauf") < at("rennen-ui"), "Reihenfolge der Skripte");
  assert.match(sw, /"js\/rennen-verlauf\.js"/); assert.match(sw, /const CACHE = "notebook-v99(?:99-rennen-verlauf|[0-9]{2,3}-[a-z-]+)-2026-12-\d\d"/);
  const c = R("css/v6.css"), a = c.slice(c.indexOf("V9.99.9 rennen-verlauf-1.0")).replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(a.length > 300 && !/#[0-9a-fA-F]{3,8}\b/.test(a), "nur Variablen");
});
