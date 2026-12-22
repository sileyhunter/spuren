/* V9.99.127 einheit-layout-1.0 (Silas 22.12.2026): Check-in-Knöpfe in normaler Grösse, «Training planen» im Aufbau wie enduco (ohne Rahmen, getönte Kacheln mit farbigem Strich, Profil rechts),
   Schwimm-Profile aus den echten Serien (schwimm-profil-1.0), Balken mit runden Ecken und Lücke (profil-form-1.0). Alle Werte erfunden. */
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const ROOT = path.join(__dirname, ".."), R = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
global.window = global;
const SW = require("../js/schwimmen.js"); global.SW = SW;
const V6 = require("../js/v6.js"), V64 = require("../js/v64.js"), V66 = require("../js/v66.js"), V73 = require("../js/v73.js"), V94 = require("../js/v94.js");
const baum = (id, min, o) => V73.ausSchwimm(SW.einheit(SW.artVon(id), Object.assign({ min, css_s: 95, pool: 25, tag: 1, woche: 3 }, o || {})));
const prof = (id, min, px, o) => V73.balken(baum(id, min, o), { px });

test("schwimm-profil-1.0: harte Formen zeigen jede Wiederholung als eigenen Balken, nicht einen Block", () => {
  for (const id of ["schwimm_hit", "schwimm_hit_flossen", "schwimm_kraft_power", "schwimm_vo2_int"]) {
    const B = baum(id, 50), wdh = V73.flach(B).filter((s) => s.key === "vo2").length, P = V73.balken(B, { px: 330 });
    assert.ok(wdh >= 3, `${id}: ${wdh} harte Schritte`);
    assert.equal(P.balken.filter((b) => b.key === "vo2").length, wdh, `${id}: ein Balken je Wiederholung`);
  }
});

test("schwimm-profil-1.0: die Grundlage-Formen sehen verschieden aus (vorher alle ein blauer Balken)", () => {
  const form = (id) => prof(id, 60, 110).balken.map((b) => `${b.key}${Math.round(b.w / 60)}`).join(" ");
  const F = ["schwimm_locker", "schwimm_armkraft", "schwimm_armpower", "schwimm_ausdauer"].map(form);
  assert.equal(new Set(F).size, 4, F.join(" | "));
  for (const f of F) assert.ok(f.split(" ").length >= 5, f);
});

test("schwimm-profil-1.0: Streutest – Zeiten lückenlos, nichts negativ oder NaN, Breite = Summe der Schritte, im kleinen Bild kein Balken unter 1 Bildpunkt", () => {
  let n = 0;
  for (const id of Object.keys(V64.BAUSTEINE).filter((k) => k.startsWith("schwimm_") && k !== "schwimm_kurs"))
    for (const min of [35, 50, 75]) for (const pool of [25, 50]) for (const css of [80, 95, 125, null]) {
      const S = SW.einheit(SW.artVon(id), { min, css_s: css, pool, tag: 3, woche: 5 }), B = V73.ausSchwimm(S); if (!B.length) continue;
      for (const px of [110, 330, undefined]) {
        const P = V73.balken(B, { px }); n++;
        assert.ok(P.balken.length >= 1 && P.breite_s > 0, `${id} ${min}`);
        let ende = 0;
        for (const b of P.balken) {
          assert.ok([b.x0, b.w, b.h].every(Number.isFinite) && b.w > 0 && b.h > 0 && b.h <= 1, `${id} ${min} ${JSON.stringify(b)}`);
          assert.ok(b.x0 >= ende - 1e-6, `${id} ${min} px ${px}: Balken überlappen`); ende = b.x0 + b.w;
          assert.ok(V6.ZONEN[b.key], `${id}: Zone ${b.key}`);
          if (px) assert.ok(b.w / P.breite_s * px >= 1, `${id} ${min} px ${px}: ${b.w}s von ${P.breite_s}s`);
        }
        assert.ok(ende <= P.breite_s + 1e-6);
        const roh = V73.flach(B).reduce((s, x) => s + (x.s > 0 ? x.s : x.m > 0 ? x.m * 1.4 : 20), 0);
        assert.ok(Math.abs(P.breite_s - roh) < 1, `${id}: Breite ${P.breite_s} statt ${roh}`);
      }
    }
  assert.ok(n > 400, String(n));
});

test("schwimm-profil-1.0: alle Orte nehmen dasselbe Profil (V66UI.profilBild)", () => {
  assert.match(R("js/v66-ui.js"), /M\.profilBild = /);
  for (const [f, was] of [["js/v66-ui.js", "Tagesblatt, Liste, Dauer"], ["js/v7-ui.js", "Heute"], ["js/v78-ui.js", "Kalender"], ["js/v83-ui.js", "Coach"], ["js/v73-ui.js", "Regler"]]) assert.match(R(f), /profilBild\(/, was);
});

test("profil-form-1.0: Balken mit runden Ecken und 1 Bildpunkt Lücke, Höhen wie in der Kalenderliste (0,22 + 0,78 h), nicht doppelt gerechnet", () => {
  const p = { balken: [{ x0: 0, w: 600, h: 0.19, key: "z1" }, { x0: 600, w: 1200, h: 0.37, key: "z2" }, { x0: 1800, w: 600, h: 0.87, key: "vo2" }], breite_s: 2400 };
  const svg = V6.profilSVG(p, { h: 24, px: 110 }), r = [...svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)" rx="([\d.]+)" ry="([\d.]+)"/g)].map((m) => m.slice(1).map(Number));
  assert.equal(r.length, 3);
  const luecke = (r[1][0] - (r[0][0] + r[0][2])) * 110 / 1000; assert.ok(luecke > 0.7 && luecke < 1.3, `Lücke ${luecke}`);
  assert.ok(Math.abs(r[0][4] * 110 / 1000 - r[0][5]) < 0.05, "Ecke in beiden Richtungen gleich gross");
  assert.ok(Math.abs(r[0][3] - (0.22 + 0.78 * 0.19) * 22) < 0.2, String(r[0][3]));
  assert.ok(r[2][3] > r[1][3] && r[1][3] > r[0][3], "Höhe folgt der Intensität");
  assert.ok(!/0\.22 \+ 0\.78 \* b\.h/.test(R("js/v78-ui.js")), "Kalender rechnet nicht noch einmal");
  const eng = V6.profilSVG({ balken: Array.from({ length: 60 }, (_, i) => ({ x0: i * 10, w: 10, h: 0.5, key: i % 2 ? "vo2" : "pause" })), breite_s: 600 }, { h: 24, px: 110 });
  assert.ok([...eng.matchAll(/width="([\d.]+)"/g)].every((m) => +m[1] >= 8), "schmale Balken bleiben sichtbar");
});

test("checkin-knopf-1.0: zwei gleich hohe Knöpfe auf einer Zeile, nicht grösser als «Optionen»", () => {
  const js = R("js/v59.js"), css = R("css/v6.css");
  const z = js.split("\n").find((l) => l.includes('data-ci="aus"') && l.includes('data-ci="blatt"'));
  assert.ok(z, "Knöpfe");
  assert.match(z, /aria-label="Check-in überspringen">Überspringen</, "kurzer Text, voller Name für die Sprachausgabe");
  assert.ok(!/gross/.test(z), "keine grossen Knöpfe");
  assert.match(css, /\.gr-knoepfe \.btn \{[^}]*min-height: 44px/);
});

test("planen-layout-2.0: Stufen und Vorlagen ohne Rahmen, Kachel getönt mit farbigem Zeichen, Zone als Text bei der Dauer", () => {
  const ui = R("js/v66-ui.js"), css = R("css/v6.css").split("V9.99.127 planen-layout-2.0")[1];
  assert.ok(css && css.length > 600);
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(css.split("/* =====")[0]) && !/rgba?\(/.test(css.split("/* =====")[0]), "nur Variablen");
  assert.match(css, /\.mp-stufe[^{]*\{[^}]*border: 0/); assert.match(css, /\.mp-vorlage[^{]*\{[^}]*border: 0/);
  assert.ok(!/color-mix/.test(css), "Töne stehen bei der Kachel (V9.61.0-Block)"); assert.match(R("css/v6.css"), /\.mp-st-kachel \{[^}]*color: color-mix\(in srgb, var\(--zc\)/, "Zeichen farbig");
  assert.match(ui, /<small>\$\{[^]*?\}\$\{p\.marke \? ` · \$\{p\.marke\}` : ""\}<\/small>/, "Zone hinter der Dauer");
});

test("intensitaet-symbole-2.0: Puls, Blitz, Wind und Stoppuhr; Tempo türkis, Test grün", () => {
  for (const k of ["st_grundlage", "st_tempo", "st_vo2", "st_test", "st_z1", "st_fatmax", "st_sweet"]) assert.ok(V6.ICON[k], k);
  assert.ok(new Set(["st_grundlage", "st_tempo", "st_vo2", "st_test", "st_z1", "st_fatmax", "st_sweet"].map((k) => V6.ICON[k])).size === 7);
  const z = (k) => V94.STUFEN.find((s) => s.k === k).zone;
  assert.equal(z("grundlage"), "z2"); assert.equal(z("tempo"), "z3"); assert.equal(z("vo2max"), "vo2"); assert.equal(z("test"), "z4");
});

test("Krafttraining: Kopf der Sportart, kein «Grundlage» mit Ausdauer-Text", () => {
  assert.match(R("js/v66-ui.js"), /S\[0\] && basis !== "kraft" \? S\[0\]\.k : null, true\)/);
});
