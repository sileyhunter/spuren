// V9.99.112 Prüfung der geplanten Einheiten und Anpassung bei Ausfall (alles erfundene Werte):
// titel-wdh-1.0 (js/v64.js): gekürzte Tempo-/Schwellen-/VO2-Einheiten heissen so, wie viele Wiederholungen sie wirklich haben;
// pause-kein-aufholen-1.0 (js/v83.js, js/v83-ui.js): nach zwei geplanten Trainingstagen in Folge ohne Aktivität holt der Coach nichts nach und sagt es;
// Szenarien I (nicht trainiert) und J (Check-in wirkt auf den Plan) in tests/sim/plan-szenarien.cjs.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const V64 = require("../js/v64.js");
const V83 = require("../js/v83.js");
const S = require("./sim/plan-szenarien.cjs");

const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const szenario = async (id) => {
  const f = S.ALLE.find((fn) => new RegExp(`(nichtTrainiert|checkinWirkung)\\("${id}"`).test(String(fn)));
  assert.ok(f, `Szenario ${id} gefunden`);
  return f();
};
const fehler = (z) => z.meldungen.filter((m) => m.schwere === "fehler").map((m) => `${m.regel} ${m.woche} ${m.text}`);

test("Titel und Wiederholungen: gekürzte Fassung sagt, wie oft sie wirklich wiederholt", () => {
  const t = (id, kurz) => V64.einheit(id, { kurz }).titel;
  assert.equal(t("rad_tempo_3x15", false), "Tempo 3 × 15 min");
  assert.equal(t("rad_tempo_3x15", true), "Tempo 2 × 15 min");
  assert.equal(t("lauf_tempo", true), "Tempo 2 × 10 min");
  assert.equal(t("lauf_tempo_4x8", true), "Tempo 3 × 8 min");
  assert.equal(t("rad_tempo", false), "Tempo 2 × 20 min");
  assert.equal(t("rad_tempo", true), "Tempo 20 min", "eine Wiederholung: ohne «1 ×»");
  assert.equal(t("lauf_tempo_2x15", true), "Tempo 15 min");
});

test("Titel und Wiederholungen: bei jedem Baustein mit «N × M min» im Titel stimmt N mit den Blöcken überein (voll und kurz)", () => {
  let geprueft = 0;
  for (const [id, b] of Object.entries(V64.BAUSTEINE)) {
    if (!/\d+ × \d+ min/.test(b.titel || "")) continue;
    for (const kurz of [false, true]) {
      const e = V64.einheit(id, { kurz, d: b.fix });
      const m = /(\d+) × (\d+) min/.exec(e.titel), einzel = /^(.*?)(\d+) min/.exec(e.titel);
      const d = m ? +m[2] : +einzel[2], n = m ? +m[1] : 1;
      const bloecke = e.teile.filter((x) => x[1] === d && !["z1", "z2", "abc", "aus", "ein"].includes(x[0])).length;
      assert.equal(bloecke, n, `${id} ${kurz ? "kurz" : "voll"}: Titel «${e.titel}», Blöcke ${bloecke}`);
      geprueft++;
    }
  }
  assert.ok(geprueft >= 20, `mindestens 20 Fassungen geprüft (${geprueft})`);
});

test("Pause: Regel und Version stehen im Coach, die Karte zeigt den Hinweis", () => {
  assert.equal(V83.VERSIONS.pause, "pause-kein-aufholen-1.0");
  assert.equal(V83.PAUSE.min_tage, 2);
  const ui = R("js/v83-ui.js"), co = R("js/v83.js");
  assert.match(ui, /R\.pause \? `<p class="co-hinweis">/, "Hinweis auf der Karte «Coach»");
  assert.match(co, /pauseN/, "Coach rechnet mit pauseN");
  assert.match(co, /!krankNah && !rueck && !pauseN( && !nachGross)? && L\.woche/, "kein Umfang-Aufholen nach der Pause");
});

test("Szenario I2: ein ausgelassener Tag – der Coach darf wie bisher Umfang vorschlagen, kein Pause-Hinweis", async () => {
  const z = await szenario("I2");
  assert.deepEqual(fehler(z), []);
  assert.match(z.ergebnis, /Hinweis «Pause»: nein/);
  assert.match(z.ergebnis, /umfang/);
});

for (const id of ["I3", "I4", "I5", "I6"]) {
  test(`Szenario ${id}: zwei und mehr Tage ohne Training – Hinweis, kein Aufholen`, async () => {
    const z = await szenario(id);
    assert.deepEqual(fehler(z), []);
    assert.match(z.ergebnis, /Hinweis «Pause»: ja/);
    assert.match(z.ergebnis, /Vorschläge: keine/);
  });
}

test("Szenario I1: nur die Lange Ausfahrt ausgelassen – nichts wird gedoppelt, nichts still geändert", async () => {
  const z = await szenario("I1");
  assert.deepEqual(fehler(z), []);
  assert.match(z.ergebnis, /Vorschläge: keine/);
});

for (const id of ["J1", "J2", "J3", "J4"]) {
  test(`Szenario ${id}: Check-in wirkt auf den Plan, wie erwartet`, async () => {
    const z = await szenario(id);
    assert.deepEqual(fehler(z), []);
  });
}
