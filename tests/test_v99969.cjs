/* V9.99.69 – Planer aufgeräumt (planer-reiter-1.0): «Mehr» im Planer in vier Reiter gegliedert (Route, Tempo, Punkte, Optionen), es steht immer nur einer;
   alle Kennungen und Rechnungen bleiben. Dazu: Leistungsfeld nicht mehr abgeschnitten, Pfeile an allen Einklappzeilen im Planer und an «GPX laden und sichern».
   Das Verhalten im Browser prüft tools/durchklick_planer.py (Reiter, Zuordnung, höchstens 10 Bedienelemente je Reiter, Pfeiltasten, Merken). */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const UI = R("js/routen-ui.js");
const details = () => { const a = UI.indexOf('<div class="rp-details" id="rp-details" hidden>'); return UI.slice(a, UI.indexOf('id="rp-live"', a)); };
const panes = () => {
  const d = details(); const teile = d.split('<div class="rpd-pane" id="rpd-').slice(1);
  return Object.fromEntries(teile.map((t) => [t.slice(0, t.indexOf('"')), t]));
};
const ids = (t) => [...t.matchAll(/ id="((?:rp|rpd)-[a-z0-9-]+)"/g)].map((m) => m[1]);
const BLOCK = () => { const c = R("css/v6.css"); const a = c.indexOf("V9.99.69 planer-reiter-1.0"); const b = c.indexOf("/* ---------- V", a + 10); return c.slice(a, b < 0 ? undefined : b); };

test("«Mehr» hat vier Reiter in fester Reihenfolge: Route, Tempo, Punkte, Optionen", () => {
  const d = details();
  const leiste = d.slice(d.indexOf('id="rpd-tabs"'), d.indexOf('class="rpd-pane" id="rpd-route"'));
  assert.match(leiste, /role="tablist"/);
  assert.deepEqual([...leiste.matchAll(/data-dt="([a-z]+)"/g)].map((m) => m[1]), ["route", "tempo", "punkte", "optionen"]);
  assert.deepEqual([...leiste.matchAll(/data-dt="[a-z]+"[^>]*>([^<]+)</g)].map((m) => m[1]), ["Route", "Tempo", "Punkte", "Optionen"]);
  assert.equal([...leiste.matchAll(/role="tab"/g)].length, 4);
  assert.equal((leiste.match(/aria-selected="true"/g) || []).length, 1, "genau ein Reiter gewählt");
  assert.deepEqual(Object.keys(panes()), ["route", "tempo", "punkte", "optionen"]);
  assert.equal((d.match(/role="tabpanel"/g) || []).length, 4);
  assert.equal((d.match(/class="rpd-pane" id="rpd-[a-z]+" role="tabpanel"[^>]* hidden>/g) || []).length, 3, "nur «Route» ist zu Beginn offen");
});

test("Jede Kennung von «Mehr» liegt in genau einem Reiter, die Rechenteile sind nicht verloren gegangen", () => {
  const p = panes();
  const soll = {
    route: ["rp-ski", "rp-kpis", "rp-var", "rp-mtb", "rp-alt", "rp-ideen", "rp-winter"],
    tempo: ["rp-when", "rp-int", "rp-grp-arr", "rp-arr"],
    punkte: ["rp-search", "rp-q", "rp-qrole", "rp-qres", "rp-vias"],
    optionen: ["rp-opts", "rp-grp-set", "rp-wx", "rp-dienste", "rp-spuren", "rp-srcbox", "rp-src"],
  };
  for (const [reiter, liste] of Object.entries(soll)) for (const i of liste) {
    assert.ok(ids(p[reiter]).includes(i), `${i} gehört in «${reiter}»`);
    for (const andere of Object.keys(soll).filter((k) => k !== reiter)) assert.ok(!ids(p[andere]).includes(i), `${i} steht nicht auch in «${andere}»`);
  }
  const alle = [...details().matchAll(/ id="(rp-[a-z0-9-]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(alle).size, alle.length, "keine Kennung doppelt");
});

test("Umschalter: detailTab, detailTabVon, Merken, Vorgabe ohne Route = Punkte, Pfeiltasten", () => {
  assert.match(UI, /function detailTab\(t, vorgabe\)/);
  assert.match(UI, /const DT = \["route", "tempo", "punkte", "optionen"\]/);
  assert.match(UI, /if \(!vorgabe\) detTab = t;/, "nur eine Wahl des Menschen wird gemerkt, nicht die Vorgabe");
  assert.match(UI, /detailTab\(detTab \|\| \(route \? "route" : "punkte"\), true\)/, "ohne Route öffnet «Punkte»");
  assert.match(UI, /p\.hidden = k !== t/);
  assert.match(UI, /\$\("rpd-tabs"\)\.addEventListener\("click"/);
  assert.match(UI, /e\.key !== "ArrowRight" && e\.key !== "ArrowLeft"/);
  assert.match(UI, /window\.RTUI = \{ init, open, close, active, mapClick, detailTab, detailTabVon,/);
  assert.match(UI, /const leer = \$\("rpd-leer"\); if \(leer\) leer\.hidden = !!route;/, "Hinweis «Noch keine Route» nur ohne Route");
  assert.match(details(), /id="rpd-leer" hidden>Noch keine Route\./);
});

test("Darstellung: Reiterleiste, Blätter, Pfeile; nur Variablen", () => {
  const b = BLOCK();
  for (const s of [".rpd-tabs {", ".rpd-tabs button {", '.rpd-tabs button[aria-selected="true"]', ".rpd-pane {", ".rpd-pane[hidden] { display: none; }",
    ".rp-grp > summary::before, .rp-src > summary::before", "#view-karte .gpx-mehr > summary::before", "#view-karte .rp-val input"]) assert.ok(b.includes(s), "fehlt: " + s);
  assert.match(b, /\.rpd-tabs button \{[^}]*min-height: 44px/);
  assert.match(b, /\.rpd-tabs \{[^}]*position: sticky/);
  const code = b.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(code), "keine festen Hex-Farben");
  assert.ok(!/rgba?\(|hsla?\(/.test(code), "keine festen rgb/hsl-Farben");
  assert.ok(!/color-mix|inset/.test(b), "weder color-mix noch inset (auch nicht im Kommentar)");
});

test("Cache-Name, Änderungsliste, offener Punkt, Anleitung, Demo", () => {
  assert.match(R("sw.js"), /const CACHE = "notebook-v999(?:69-planer-reiter|7\d-[a-z0-9-]+|[89]\d-[a-z0-9-]+)-2026-12-1\d"/);
  assert.match(R("CHANGELOG.md"), /## V9\.99\.69 .*planer-reiter-1\.0/);
  assert.match(R("docs/offen-nach-v55.md"), /361\. \*\*V9\.99\.69 .*planer-reiter-1\.0/);
  assert.match(R("docs/anleitung/karte-routen.md"), /Planer-Blatt «Mehr» in vier Reitern \(V9\.99\.69, planer-reiter-1\.0\)/);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.99\.69 .*planer-reiter-1\.0/);
  assert.ok(R("tools/durchklick_planer.py").includes("planer-reiter-1.0: vier Reiter in fester Reihenfolge"), "Durchklick prüft die Reiter");
  assert.ok(R("demo.html").includes("js/routen-ui.js"), "die Demo lädt den Planer aus js/routen-ui.js (Vorlage der Reiter steht dort)");
  assert.ok(R("sw.js").includes("js/routen-ui.js"), "Planer-Skript steht in der Offline-Hülle");
});
