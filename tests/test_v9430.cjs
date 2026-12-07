/* V9.43.0 (K4: Heatmap-Look «Klar», heatmap-look-1.0) – erfundene Werte, ohne Browser */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const KH = require("../js/karte-heat.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const HTML = R("index.html");

test("Kennung und Looks: «Klar» ist Standard, «Feuer» bleibt erreichbar", () => {
  assert.equal(KH.VERSIONEN.look, "heatmap-look-1.0");
  assert.equal(KH.STANDARD, "klar");
  assert.deepEqual(KH.IDS.sort(), ["feuer", "klar"]);
  assert.equal(KH.LOOKS.klar.label, "Klar");
  assert.equal(KH.LOOKS.feuer.label, "Feuer");
  assert.equal(KH.lesen("feuer"), "feuer");
  assert.equal(KH.lesen("gibtsnicht"), "klar");
  assert.equal(KH.lesen(null), "klar");
  assert.equal(KH.lesen(undefined), "klar");
});

test("Farben: gültig, aufsteigend von 0 bis 1, auf Dunkel wird die Linie mit der Häufigkeit heller (Reihenfolge)", () => {
  assert.deepEqual(KH.pruefen(), []);
  const d = KH.LOOKS.klar.dunkel;
  assert.equal(d[0][0], 0); assert.equal(d[d.length - 1][0], 1);
  for (let i = 1; i < d.length; i++) assert.ok(KH.luminanz(d[i][1]) > KH.luminanz(d[i - 1][1]), "heller bei " + d[i][1]);
  // Farbfamilie: Magenta ganz unten, Creme ganz oben, kein Gelb und kein Dunkelrot wie im alten Look
  assert.equal(d[0][1].toUpperCase(), "#B64494");
  assert.equal(d[d.length - 1][1].toUpperCase(), "#F6D8A0");
  assert.ok(!KH.LOOKS.klar.dunkel.some(([, c]) => /^#(fcd34d|5e0b18|9a1a1c)$/i.test(c)));
});

test("Mindestkontrast: dunkle Rampe gegen dunkle Karte, helle Rampe gegen helle Karte (≥ 3 : 1)", () => {
  for (const [, c] of KH.LOOKS.klar.dunkel) assert.ok(KH.kontrast(c, KH.HINTERGRUND.dunkel) >= KH.MIN_KONTRAST, c);
  for (const [, c] of KH.LOOKS.klar.hell) assert.ok(KH.kontrast(c, KH.HINTERGRUND.hell) >= KH.MIN_KONTRAST, c);
  assert.equal(KH.MIN_KONTRAST, 3);
  // Gegenprobe: das Creme der dunklen Rampe wäre auf der hellen Karte unsichtbar – darum gibt es die helle Rampe
  assert.ok(KH.kontrast("#F6D8A0", KH.HINTERGRUND.hell) < 2);
  assert.ok(Math.abs(KH.kontrast("#000000", "#ffffff") - 21) < 1e-9);
});

test("Welche Grundkarte ist hell: nur Nacht und Luftbild sind dunkel", () => {
  for (const id of ["nacht", "luft"]) assert.equal(KH.hellerGrund(id), false, id);
  for (const id of ["farbe", "winter", "grau", "ot", "ignplan", "igntopo", "bmat", "mapy_outdoor"]) assert.equal(KH.hellerGrund(id), true, id);
});

test("Linien: «Klar» ist dünn und kaum leuchtend, «Feuer» unverändert breit mit Leuchten", () => {
  const k = KH.paint("klar", false), f = KH.paint("feuer", false);
  const kern = (p) => p.core["line-width"].slice(3).filter((_, i) => i % 2 === 1);
  assert.deepEqual(kern(k), [0.6, 1.1, 2, 2.6]);
  assert.deepEqual(kern(f), [0.6, 1.2, 2.4, 4]);
  const rand = (p) => p.glow["line-width"].slice(3).filter((_, i) => i % 2 === 1);
  assert.ok(Math.max(...rand(k)) <= 6, "höchstens 6 px Rand");
  assert.deepEqual(rand(f), [2, 5, 12, 22], "Feuer: wie bisher");
  assert.ok(k.core["line-width"][2][0] === "zoom" && k.core["line-width"][1][0] === "exponential");
  // Deckkraft: Klar beginnt bei 0.7 (nicht wie Feuer bei 0.6) und endet voll; Rand schwach
  assert.deepEqual(k.core["line-opacity"], ["interpolate", ["linear"], ["get", "h"], 0, 0.7, 0.5, 0.9, 1, 1]);
  assert.deepEqual(f.core["line-opacity"], ["interpolate", ["linear"], ["get", "h"], 0, 0.6, 0.3, 0.85, 1, 1]);
  assert.deepEqual(f.glow["line-opacity"], ["interpolate", ["linear"], ["get", "h"], 0, 0.12, 1, 0.5]);
  assert.ok(Math.max(...k.glow["line-opacity"].filter((x, i) => i >= 4 && i % 2 === 0)) <= 0.35);
  // Rand von Klar ist eine feste dunkle Farbe, bei Feuer die Rampe selbst
  assert.equal(typeof k.glow["line-color"], "string");
  assert.deepEqual(f.glow["line-color"], f.core["line-color"]);
});

test("Rampe als MapLibre-Ausdruck: hell/dunkel; Feuer ist auf beiden Grundkarten gleich", () => {
  const rd = KH.rampe("klar", false), rh = KH.rampe("klar", true);
  assert.deepEqual(rd.slice(0, 3), ["interpolate", ["linear"], ["get", "h"]]);
  assert.equal(rd.length, 3 + 2 * KH.LOOKS.klar.dunkel.length);
  assert.equal(rh.length, 3 + 2 * KH.LOOKS.klar.hell.length);
  assert.notDeepEqual(rd, rh);
  assert.deepEqual(KH.rampe("feuer", false), KH.rampe("feuer", true));
  assert.deepEqual(KH.rampe("feuer", false), ["interpolate", ["linear"], ["get", "h"], 0, "#5e0b18", 0.2, "#9a1a1c", 0.4, "#d8401c", 0.6, "#f78a1d", 0.8, "#fcd34d", 1, "#fffdf0"],
    "der alte Look ist unverändert");
});

test("Regler-Faktor: 100 % lässt die Kurve unverändert, darunter wird sie mit dem Faktor multipliziert", () => {
  const kern = KH.paint("klar", false).core["line-opacity"];
  assert.deepEqual(KH.deckkraft("klar", "heat-core", 1), kern);
  assert.deepEqual(KH.deckkraft("klar", "heat-core", 0.5), ["*", 0.5, kern]);
  assert.deepEqual(KH.deckkraft("klar", "heat-glow", 0.25)[0], "*");
  assert.deepEqual(KH.deckkraft("klar", "heat-core", 0)[1], 0);
});

test("Legende: CSS-Verlauf mit denselben Stützstellen wie die Karte", () => {
  const v = KH.verlauf("klar", false);
  assert.match(v, /^linear-gradient\(90deg, #B64494 0%, /);
  assert.ok(v.endsWith("#F6D8A0 100%)"));
  assert.equal((v.match(/#/g) || []).length, KH.LOOKS.klar.dunkel.length);
  assert.ok(KH.verlauf("klar", true).includes("#D86412 100%"));
  assert.ok(KH.verlauf("feuer", false).includes("#fffdf0 100%"));
});

test("Seite: Heatmap holt Farben und Breiten nur aus KH; der alte Look «Feuer» bleibt wählbar", () => {
  assert.ok(HTML.includes('src="js/karte-heat.js"'));
  assert.ok(HTML.indexOf('src="js/karte-heat.js"') < HTML.indexOf("const SPORT_COLOR"), "KH ist geladen, bevor die Karte gebaut wird");
  assert.ok(!HTML.includes("HEAT_RAMP") && !HTML.includes("HEAT_OP"), "keine zweite Farbtabelle in der Seite");
  assert.ok(HTML.includes("KH.paint(heatLook, KH.hellerGrund(base)).glow") && HTML.includes("KH.paint(heatLook, KH.hellerGrund(base)).core"));
  assert.ok(!/"#(5e0b18|d8401c|fcd34d)"/i.test(HTML.slice(HTML.indexOf("function initMap"), HTML.indexOf("function setMode"))), "keine Heat-Farbe mehr im Kartencode");
  for (const l of ["heat-glow", "heat-core", "sport-line"]) assert.ok(HTML.includes('id: "' + l + '"'), l + " bleibt");
  assert.ok(HTML.includes('id="heat-look"') && HTML.includes('data-look="klar"') && HTML.includes('data-look="feuer"'));
  assert.ok(HTML.includes('id="heat-look-wrap"'));
  assert.ok(HTML.indexOf('id="heat-look"') > HTML.indexOf('id="mode-heat"') && HTML.indexOf('id="heat-look"') < HTML.indexOf('id="lay-punkte"'), "unter den Spuren-Kacheln");
  assert.ok(HTML.includes('store.get("sf.heat.look", KH.STANDARD)') && HTML.includes('store.set("sf.heat.look", heatLook)'), "Wahl wird gemerkt");
});

test("Seite: Look folgt der Grundkarte und wirkt auf die Legende; Auswahl nur bei Heatmap", () => {
  const i0 = HTML.indexOf("async function setBase"), sb = HTML.slice(i0, i0 + 1600);
  assert.ok(sb.includes("heatLookAnwenden()"), "Grundkarte wechseln = Rampe hell/dunkel neu");
  const fn = HTML.slice(HTML.indexOf("function heatLookAnwenden"), HTML.indexOf("function heatLookSetzen"));
  assert.ok(fn.includes("KH.hellerGrund(base)") && fn.includes("KH.verlauf(heatLook, hell)") && fn.includes("heatDeckkraft()"));
  assert.ok(fn.includes("mapReady"), "vor dem Laden des Stils kein setPaintProperty");
  assert.ok(HTML.includes('document.getElementById("heat-look-wrap").hidden = m !== "heat"'));
});

test("Dienst: Skript im Offline-Speicher, Speichername V9.43.0", () => {
  assert.ok(R("sw.js").includes('"js/karte-heat.js"'));
  assert.match(R("sw.js"), /const CACHE = "notebook-v9(?:4\d+|5\d+|6\d+|7\d+|80\d+|81\d+|82\d+|83\d+)-/);
});

test("Bedienflächen: die neuen Knöpfe sind Teil von .seg (≥ 44 px) und gross genug", () => {
  const css = HTML.slice(0, HTML.indexOf("</style>"));
  assert.match(css, /\.seg button\s*\{[^}]*min-height:\s*44px/);
});
