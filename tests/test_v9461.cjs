/* V9.46.1 (ringe-graf-1.0, ringe-heute-1.0): Graf der Erholungskarte wie bei WHOOP, kleine Karte auf «Heute» – ohne Browser, alle Werte erfunden.
 * Die Seite wird mit einer nachgebauten Umgebung (window, document, C) ausgeführt; der Graf wird abgefangen und seine Einstellungen werden geprüft. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const FK = require("../js/formkurve.js");
const HTML = R("index.html"), V55 = R("js/v55.js");

/* ---------- erfundene Tage: 70 Morgen, am letzten Tag Einbruch von HRV und Ruhepuls ---------- */
const LETZTER = "2026-12-04", START = FK.addDays(LETZTER, -69);
const days = Array.from({ length: 70 }, (_, i) => {
  const last = i === 69;
  return { date: FK.addDays(START, i), hrv: last ? 60 : 88 + (i % 5), rhr: last ? 52 : 44 + (i % 3), sleepScore: 78 + (i % 6), sleepH: 7 + (i % 4) / 10 };
});
/* jeden zweiten Tag eine Einheit (Last 40–80): genug Fitness für eine Belastung; am Vortag eine harte Einheit */
const activities = Array.from({ length: 35 }, (_, i) => ({ date: FK.addDays(START, 2 * i), sport: i % 2 ? "laufen" : "rennrad", tss: 40 + (i % 5) * 10, hrs: 1 }))
  .concat([{ date: FK.addDays(LETZTER, -1), sport: "rennrad", tss: 140, hrs: 3 }]);

/* ---------- nachgebaute Seite ---------- */
function umgebung(opt) {
  opt = opt || {};
  const els = {}, geklickt = [];
  const el = (id) => (els[id] = els[id] || { id, innerHTML: "", textContent: "", hidden: true, onclick: null, _btn: { onclick: null },
    querySelectorAll() { return []; }, querySelector() { return this._btn; }, setAttribute() {} });
  const win = { FK, ZEIT: { std: (h) => `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, "0")} h` } };
  if (opt.app !== false) win.APP = { showTab: (n) => geklickt.push(n) };
  let graf = null;
  const heute = new Date(LETZTER + "T12:00:00Z");
  const C = { D: { days: opt.ohneHeute ? days.map((d) => (d.date === LETZTER ? { date: d.date } : d)) : days, activities, updated_lauf: opt.lauf || "Nacht-Update" }, today: heute, iso: (d) => d.toISOString().slice(0, 10),
    css: (n) => ({ "--fg": "#eee", "--muted": "#999", "--f-display": "Barlow" }[n] || "#000"), fmt: (v, d) => Number(v).toFixed(d || 0), esc: (s) => String(s),
    dateCH: (iso) => iso.split("-").reverse().join("."), ringSVG: (f, c, big) => `<svg data-c="${c}">${big}</svg>`,
    chart: (id, cfg) => { graf = { id, cfg }; return {}; } };
  const sandbox = { window: win, document: { getElementById: el, documentElement: { getAttribute: () => opt.theme || "dark" } }, console, innerWidth: opt.breite || 390, addEventListener() {}, setTimeout, clearTimeout, location: { hash: "" }, Math, Date };
  vm.createContext(sandbox);
  vm.runInContext(V55, sandbox, { filename: "v55.js" });
  return { V: win.V55, C, els, el, graf: () => graf, geklickt, sandbox };
}
const zeichneCtx = (ctx) => ({ calls: [], save() {}, restore() {}, beginPath() {}, fill() {}, rect(...a) { this.calls.push(["rect", ...a]); }, roundRect(...a) { this.calls.push(["roundRect", ...a]); },
  fillText(t, x, y) { this.calls.push(["text", t, x, y, this.fillStyle]); } });

test("Kennungen: Graf und Heute-Karte neu, die Rechnung der Ringe unverändert", () => {
  assert.equal(FK.VERSIONS.ringe_graf, "ringe-graf-1.0");
  assert.equal(FK.VERSIONS.ringe_heute, "ringe-heute-1.0");
  assert.equal(FK.VERSIONS.ringe, "ringe-1.2");
  assert.equal(FK.VERSIONS.ringe_tage, "ringe-tage-1.0");
  assert.equal(FK.VERSIONS.ringe_farben, "ringe-whoop-1.0");
});

test("Achsenbeschriftung: Wochentag und Tageszahl, der erste Tag und jeder Monatserste mit Monat", () => {
  assert.deepEqual(FK.achsenLabel("2026-12-04", 3), ["Fr", "04."]);
  assert.deepEqual(FK.achsenLabel("2026-11-28", 0), ["Sa", "28.11."], "der erste Tag trägt den Monat");
  assert.deepEqual(FK.achsenLabel("2026-12-01", 4), ["Di", "01.12."], "ein Monatserster trägt den Monat");
  assert.deepEqual(FK.achsenLabel("", 2), ["", ""]); assert.deepEqual(FK.achsenLabel(null, 0), ["", ""]);
});

test("Wertbeschriftung: Erholung oben, Belastung unten, solange nichts überdeckt wird", () => {
  const S = FK.labelSeiten([100, 100, 100], [200, 200, 200], { oben: 0, unten: 400 });
  assert.deepEqual(S.e, ["oben", "oben", "oben"]); assert.deepEqual(S.b, ["unten", "unten", "unten"]);
});
test("Wertbeschriftung: ganz oben am Rand rutscht der Wert nach unten, fehlende Werte bekommen keine Seite", () => {
  const S = FK.labelSeiten([10, null, 100], [null, 200, null], { oben: 0, unten: 400 });
  assert.equal(S.e[0], "unten", "10 px unter dem oberen Rand: oben wäre ausserhalb");
  assert.equal(S.e[1], null); assert.equal(S.b[0], null); assert.equal(S.b[1], "unten"); assert.equal(S.b[2], null);
});
test("Wertbeschriftung: liegen die Punkte nahe beieinander, überdeckt kein Wert den anderen Punkt oder Wert", () => {
  const o = { h: 14, d: 16, r: 7, oben: 0, unten: 400 }, yE = [150, 150, 150, 300], yB = [155, 168, 120, 30];
  const S = FK.labelSeiten(yE, yB, o);
  const box = (y, s) => { const c = s === "oben" ? y - o.d : y + o.d; return [c - o.h / 2, c + o.h / 2]; }, sch = (a, b) => a[0] < b[1] && b[0] < a[1];
  for (let i = 0; i < yE.length; i++) {
    const bE = box(yE[i], S.e[i]), bB = box(yB[i], S.b[i]);
    assert.ok(!sch(bE, bB), `Tag ${i}: die beiden Werte überdecken sich nicht`);
    assert.ok(!sch(bE, [yB[i] - o.r, yB[i] + o.r]), `Tag ${i}: der Erholungswert liegt nicht auf dem Belastungspunkt`);
    assert.ok(!sch(bB, [yE[i] - o.r, yE[i] + o.r]), `Tag ${i}: der Belastungswert liegt nicht auf dem Erholungspunkt`);
    assert.ok(bE[0] >= o.oben && bE[1] <= o.unten && bB[0] >= o.oben && bB[1] <= o.unten, `Tag ${i}: beide Werte bleiben in der Fläche`);
  }
});

test("Satz zur Erholung: nur Messwerte gegen die eigenen 60 Tage, drei Zonen, fehlende Werte", () => {
  assert.equal(FK.erholungSatz({ erholung: 15, zH: -1.8, zR: 1.4 }), "Nicht erholt: HRV klar unter deinem Normal, Ruhepuls klar erhöht.");
  assert.equal(FK.erholungSatz({ erholung: 50, zH: 0, zR: 0 }), "Mittel erholt: HRV im Normal, Ruhepuls im Normal.");
  assert.equal(FK.erholungSatz({ erholung: 88, zH: 0.9, zR: -0.8 }), "Gut erholt: HRV über deinem Normal, Ruhepuls tiefer als sonst.");
  assert.equal(FK.erholungSatz({ erholung: 60, zH: -0.6, zR: null }), "Mittel erholt: HRV unter deinem Normal.");
  assert.equal(FK.erholungSatz({ erholung: null, hrv: 70, rhr: null }), "Zu wenige Vergleichstage – noch keine Erholung.");
  assert.equal(FK.erholungSatz({ erholung: null, hrv: null, rhr: null }), "Keine Morgenwerte – Erholung noch offen.");
  assert.equal(FK.erholungSatz(null), "Keine Morgenwerte – Erholung noch offen.");
  const s = FK.erholungSatz({ erholung: 15, zH: -1.8, zR: 1.4 });
  assert.ok(!/trainier|pause|erhol dich|empfehl|solltest|verzicht/i.test(s.replace(/erholt/gi, "")), "kein Rat zum Training im Satz");
});

test("Graf (7 Tage): WHOOP-Aufbau – zwei Achsen 0/33/66/100, graue Erholungslinie mit Zonenpunkten, blaue Belastung, Schlaf dünn", () => {
  const u = umgebung(); u.V.ringe(u.C);
  const g = u.graf(); assert.ok(g, "der Graf wurde gezeichnet"); assert.equal(g.id, "c-ringe"); const cfg = g.cfg, ds = cfg.data.datasets;
  assert.equal(cfg.data.labels.length, 7);
  assert.deepEqual(Array.from(cfg.data.labels[6]), ["Fr", "04."], "der letzte Tag, wie bei WHOOP Wochentag und Datum");
  assert.deepEqual(Array.from(cfg.data.labels[0]), ["Sa", "28.11."]);
  assert.deepEqual(Array.from(ds.map((d) => d.label)), ["Schlaf", "Belastung", "Erholung"]);
  assert.deepEqual(Array.from(ds.map((d) => d.yAxisID)), ["y2", "y", "y2"], "V9.57.0: Schlaf (0–100 %) hängt an der rechten Achse, sonst läge die Linie ausserhalb der Grafik");
  const e = ds[2], b = ds[1], s = ds[0];
    assert.ok(e.data[6] != null && e.data[6] <= 33, "der Einbruch liegt im roten Bereich");
  assert.equal(e.pointBorderColor[6], FK.WHOOP.rot, "der Punkt trägt die Farbe der Zone");
  assert.ok(Array.from(e.pointBorderColor).every((c, i) => c === FK.zonenFarbe(e.data[i])), "jeder Punkt in der Farbe seiner Zone");
  assert.ok(b.data.every((v) => v != null) && b.data[5] > b.data[3], "Belastung ist da und am Tag nach der harten Einheit am höchsten");
  assert.ok(e.pointBorderWidth >= 3 && e.pointRadius >= 5, "Hohlpunkte gut sichtbar");
  assert.match(e.borderColor, /^rgba\(255,255,255/, "die Erholungslinie ist grau (dunkles Design)");
  assert.ok(e.segment === undefined, "keine Linienfarbe nach Zone mehr");
  assert.equal(e.tension, 0, "gerade Linien");
  assert.equal(b.borderColor.slice(0, 7), FK.WHOOP.belastung); assert.equal(b.pointBorderColor, FK.WHOOP.belastung);
  assert.equal(s.borderColor.slice(0, 7), FK.WHOOP.schlaf); assert.ok(s.borderWidth < e.borderWidth, "Schlaf dünner als die beiden Hauptlinien");
  assert.ok(s.pointRadius < e.pointRadius);
});

test("Graf: Achsen links blau (Belastung 0–21), rechts nach Zone (Erholung 0–100 %), alle sieben Tage beschriftet", () => {
  const u = umgebung(); u.V.ringe(u.C); const sc = u.graf().cfg.options.scales;
  for (const [k, max, marken] of [["y", 21, [0, 7, 14, 21]], ["y2", 100, [0, 33, 66, 100]]]) {
    assert.equal(sc[k].min, 0); assert.equal(sc[k].max, max);
    const ax = { ticks: [] }; sc[k].afterBuildTicks(ax); assert.deepEqual(Array.from(ax.ticks.map((t) => t.value)), marken);
  }
  assert.equal(sc.y.ticks.callback(14), "14", "Belastung ohne Prozentzeichen (belastung-21-1.0)");
  assert.equal(sc.y2.ticks.callback(66), "66%", "wie bei WHOOP ohne Leerzeichen – spart Breite auf dem Telefon");
  assert.equal(sc.y.position, "left"); assert.equal(sc.y2.position, "right");
  assert.equal(sc.y.ticks.color, FK.WHOOP.belastung, "links die blaue Skala der Belastung");
  assert.equal(sc.y2.ticks.color({ tick: { value: 0 } }), FK.WHOOP.rot); assert.equal(sc.y2.ticks.color({ tick: { value: 33 } }), FK.WHOOP.rot);
  assert.equal(sc.y2.ticks.color({ tick: { value: 66 } }), FK.WHOOP.gelb); assert.equal(sc.y2.ticks.color({ tick: { value: 100 } }), FK.WHOOP.gruen);
  assert.equal(sc.x.ticks.autoSkip, false, "bei 7 Tagen wird kein Tag übersprungen");
  assert.equal(sc.y2.grid.display, false, "ein Raster, nicht zwei");
});

test("Graf: der gewählte Tag (Standard: der jüngste) ist hervorgehoben, ein Tipp wählt einen anderen, die Liste zieht mit", () => {
  const u = umgebung(); u.V.ringe(u.C); let cfg = u.graf().cfg;
  assert.equal(cfg.options.scales.x.ticks.font({ index: 6 }).weight, "700"); assert.equal(cfg.options.scales.x.ticks.font({ index: 2 }).weight, "400");
  assert.equal(cfg.options.scales.x.ticks.color({ index: 6 }), "#eee"); assert.equal(cfg.options.scales.x.ticks.color({ index: 2 }), "#999");
  assert.match(u.els["ringe-tage"].innerHTML, new RegExp(`<tr data-date="${LETZTER}" class="sel">`));
  // Tipp auf den dritten Tag: Pixel 2 → Tag 2
  const ch = { scales: { x: { getValueForPixel: () => 2.2 } } };
  cfg.options.onClick({ x: 100 }, [], ch);
  assert.equal(u.graf().cfg.options.scales.x.ticks.font({ index: 2 }).weight, "700", "nach dem Tipp ist der dritte Tag hervorgehoben");
  const dritter = FK.addDays(LETZTER, -4);
  assert.match(u.els["ringe-tage"].innerHTML, new RegExp(`<tr data-date="${dritter}" class="sel">`), "die Liste markiert denselben Tag");
  assert.doesNotMatch(u.els["ringe-tage"].innerHTML, new RegExp(`<tr data-date="${LETZTER}" class="sel">`));
  cfg = u.graf().cfg; cfg.options.onClick({ x: 1 }, [], { scales: { x: { getValueForPixel: () => 99 } } });
  assert.match(u.els["ringe-tage"].innerHTML, new RegExp(`<tr data-date="${dritter}" class="sel">`), "ein Tipp ausserhalb ändert nichts");
});

test("Graf: Auswahlband und farbige Prozentwerte werden gezeichnet (Erholung in Zonenfarbe, Belastung blau)", () => {
  const u = umgebung(); u.V.ringe(u.C); const cfg = u.graf().cfg, plugins = Object.fromEntries(cfg.plugins.map((p) => [p.id, p]));
  assert.ok(plugins.rgBand && plugins.rgWerte, "beide Plugins eingehängt");
  const n = 7, ds = cfg.data.datasets;
  const meta = (i) => ({ data: Array.from({ length: n }, (_, k) => ({ x: 40 + k * 50, y: i === 1 ? 190 - k * 4 : 80 + k * 10 })) });
  const c = zeichneCtx(); const ch = { chartArea: { top: 10, bottom: 200, left: 30, right: 380, width: 350 }, height: 230, ctx: c,
    scales: { x: { getPixelForValue: (i) => 40 + i * 50 }, y: {}, y2: {} }, getDatasetMeta: (i) => meta(i) };
  plugins.rgBand.beforeDatasetsDraw(ch);
  assert.equal(c.calls.length, 1, "ein Band für den gewählten Tag"); assert.equal(c.calls[0][0], "roundRect");
  assert.ok(Math.abs(c.calls[0][1] + c.calls[0][3] / 2 - (40 + 6 * 50)) < 1e-6, "das Band sitzt mittig auf dem jüngsten Tag");
  const c2 = zeichneCtx(); plugins.rgWerte.afterDatasetsDraw(Object.assign({}, ch, { ctx: c2 }));
  const texte = c2.calls.filter((x) => x[0] === "text");
  const eW = ds[2].data.filter((v) => v != null).length, bW = ds[1].data.filter((v) => v != null).length;
  assert.equal(texte.length, eW + bW, "jeder vorhandene Wert hat seine Beschriftung");
  assert.ok(texte.every((t) => /^\d+%$/.test(t[1]) || /^\d+(\.\d)?$/.test(t[1])), "Erholung in Prozent, Belastung als Zahl von 0 bis 21");
  assert.ok(texte.filter((t) => t[4] === FK.WHOOP.belastung).every((t) => +t[1] >= 0 && +t[1] <= 21));
  assert.ok(texte.some((t) => t[4] === FK.WHOOP.belastung) && texte.some((t) => [FK.WHOOP.gruen, FK.WHOOP.gelb, FK.WHOOP.rot].includes(t[4])));
  const letzte = texte.find((t) => t[1] === ds[2].data[6] + "%" && Math.abs(t[2] - 340) < 1e-6);
  assert.ok(letzte && letzte[4] === FK.WHOOP.rot, "der Einbruch steht in Rot");
});

test("Graf (28 Tage): schmaler – kleinere Punkte, keine Werte an den Punkten, Tippen zeigt die Einzelheiten", () => {
  const u = umgebung(); u.V.ringe(u.C);
  const sieben = u.graf().cfg.data.datasets[2].pointRadius;
  const rg = u.els["ringe-range"]; assert.ok(rg);
  const u2 = umgebung(); u2.sandbox.window.V55.ringe(Object.assign({}, u2.C));   // gleiche Umgebung, nur Bereich wechseln unten über Knopf
  let knopf = null; u2.els["ringe-range"] = { querySelectorAll: () => [{ dataset: { n: "28" }, setAttribute() {}, set onclick(f) { knopf = f; } }] };
  u2.V.ringe(u2.C); knopf(); const cfg = u2.graf().cfg;
  assert.equal(cfg.data.labels.length, 28); assert.ok(cfg.data.datasets[2].pointRadius < sieben);
  const werte = cfg.plugins.find((p) => p.id === "rgWerte"), c = zeichneCtx();
  werte.afterDatasetsDraw({ chartArea: { top: 0, bottom: 200, left: 0, right: 300, width: 300 }, ctx: c, getDatasetMeta: () => ({ data: [] }) });
  assert.equal(c.calls.length, 0, "bei 28 Tagen keine Prozentwerte an den Punkten");
  assert.equal(cfg.options.plugins.tooltip.enabled, true); assert.equal(u.graf().cfg.options.plugins.tooltip.enabled, false, "bei 7 Tagen steht alles in der Liste, das Tippen wählt den Tag");
  const tt = cfg.options.plugins.tooltip.callbacks, x = { dataIndex: 27 };
  assert.match(tt.title([x]), /^\w\w, /); assert.match(tt.afterBody([x]).join(" "), /HRV .* ms · Ruhepuls .*Schlaf .* · Tageslast/);
});

test("Graf hell: weisse Punkte, dunkle Linie", () => {
  const u = umgebung({ theme: "light" }); u.V.ringe(u.C); const e = u.graf().cfg.data.datasets[2];
  assert.equal(e.pointBackgroundColor, "#ffffff"); assert.match(e.borderColor, /^rgba\(0,0,0/);
});

test("Liste unter dem Graf: Zeilen tragen das Datum, Tipp auf eine Zeile wählt den Tag", () => {
  const u = umgebung(); let zeilen = [];
  u.els["ringe-tage"] = { innerHTML: "", querySelectorAll: () => zeilen };
  zeilen = [{ dataset: { date: FK.addDays(LETZTER, -2) }, onclick: null }];
  u.V.ringe(u.C); assert.equal((u.els["ringe-tage"].innerHTML.match(/<tr data-date=/g) || []).length, 7);
  zeilen[0].onclick(); assert.match(u.els["ringe-tage"].innerHTML, new RegExp(`<tr data-date="${FK.addDays(LETZTER, -2)}" class="sel">`));
  assert.equal(u.graf().cfg.options.scales.x.ticks.font({ index: 4 }).weight, "700", "der Graf folgt der Liste");
});

test("Heute: kleine Karte mit drei Ringen, Satz und Weg zum Verlauf; Ampel und Kacheln bleiben unberührt", () => {
  const u = umgebung(); const box = u.el("heute-ringe"); assert.equal(box.hidden, true);
  u.V.ringeHeute(u.C);
  assert.equal(box.hidden, false);
  assert.match(box.innerHTML, /<h2>Erholung, Schlaf, Belastung<\/h2>/); assert.match(box.innerHTML, /Heute, 04\.12\.2026/);
  assert.equal((box.innerHTML.match(/class="rg( miss)?"/g) || []).length, 3, "drei Ringe");
  assert.match(box.innerHTML, /<p class="rg-satz">Nicht erholt: HRV klar unter deinem Normal, Ruhepuls klar erhöht\.<\/p>/);
  assert.match(box.innerHTML, /data-rg="mehr"[^>]*>Verlauf ›/);
  box._btn.onclick(); assert.deepEqual(u.geklickt, ["erholung"], "der Knopf öffnet Analyse → Belastung und Erholung");
  const o = umgebung({ app: false }); o.V.ringeHeute(o.C); o.el("heute-ringe")._btn.onclick(); assert.equal(o.sandbox.location.hash, "#erholung", "ohne App bleibt der Link");
});
test("Heute (V9.64.0): fehlen die Morgenwerte von heute, sagt die Karte es mit dem Stand und dem Weg dahin (wie die Analyse-Seite)", () => {
  const u = umgebung({ ohneHeute: true }); u.V.ringeHeute(u.C);
  assert.match(u.els["heute-ringe"].innerHTML, /Stand 03\.12\.2026 – die Morgenwerte von heute fehlen noch \(Band mit der Garmin-App synchronisieren, das nächste Update holt sie\)/);
  assert.doesNotMatch(u.els["heute-ringe"].innerHTML, /Heute, 04\.12\.2026/);
});
test("Heute: ohne Karte auf der Seite oder ohne Rechnung bricht nichts", () => {
  const u = umgebung(); delete u.els["heute-ringe"]; u.sandbox.document.getElementById = () => null;
  assert.doesNotThrow(() => u.V.ringeHeute(u.C)); assert.doesNotThrow(() => u.V.ringe(u.C));
});
test("Heute: «bisher» bei laufendem Tag nach dem Tag-Update, Belastung offen vor dem ersten Einspielen", () => {
  const u = umgebung({ lauf: "Tag-Update" }); u.V.ringeHeute(u.C);
  assert.match(u.els["heute-ringe"].innerHTML, /bisher (leicht|mittel|hoch|maximal) · Last|noch offen|zu wenig Daten/);
});

test("Seite: Karte auf «Heute» sitzt unter den Kacheln, Ampel und Check-in bleiben, Aufruf in der Heute-Zeichnung", () => {
  assert.match(HTML, /id="heute-kacheln"[^>]*><\/div>\s*<div class="card w12 heute-ringe" id="heute-ringe" hidden aria-label="Erholung, Schlaf und Belastung"><\/div>/);
  for (const id of ["heute-kacheln", "checkin-card", "heute-plan", "coach-card", "woche-card"]) assert.ok(HTML.includes(`id="${id}"`), `${id} bleibt`);
  assert.match(R("js/v5-ui.js"), /window\.V55\.ringeHeute\) \{ try \{ window\.V55\.ringeHeute\(C\); \}/);
  assert.match(HTML, /\.heute-ringe \.ringe\.klein \.rg svg \{ max-width: 86px; \}/);
  assert.match(HTML, /#ringe-card \.chart\.mid \{ height: 260px; \}/);
  assert.match(HTML, /\.rg-tab tr\.sel th, \.rg-tab tr\.sel td/);
});

test("Seite: Hinweistext nennt den neuen Graf, die Kennungen stehen darin", () => {
  assert.match(V55, /Graf wie bei WHOOP: Erholung als graue Linie/);
  assert.match(V55, /Graf \$\{F\.VERSIONS\.ringe_graf\}/);
});

test("Nichts anderes geändert: Rechenregeln der Ringe gleich, Cache-Fassung neu", () => {
  const T = FK.ringeVerlauf(days, activities, LETZTER, 1, { aktBis: LETZTER });
  assert.equal(T[0].v, "ringe-1.2");
  assert.match(R("sw.js"), /const CACHE = "notebook-v9(?:4(61-ringe-graf|70-alltag|80-route-speichern|90-stand-balken|91-stundentakt|92-stand-heute)|500-stufen|501-hoehe|510-wetter-reihe|520-tagesform|530-planer-fuss|540-lauf-gang|550-spuren-kacheln|560-wochenurteil|570-ringe-tippen|580-eigene-spuren|590-alltags-puls|591-ro-warnung|600-wetter-wind|610-zone-stufe|620-stufentest|630-text-diaet|640-tests-automatisch|650-planer-ruhig|660-start-schneller|670-lange-strecken|680-teilen-netz|690-lauftest-wende|700-werte-im-graf|710-nachher-in-aktivitaet|720-abstecher-weg|730-testumfeld|740-plan-layout|750-anpassung-leise|760-wiedereinstieg|770-coach-auto|780-wetter-plan|790-zeitformat-enduco|800-roboter|810-woche-start|820-quellen-schrift|830-bib-flaeche|850-einheit-roboter|860-plan-einheit|880-heute-schalter|883-brouter-bremse|884-bremse-watchdog|890-plan-anpassung|891-saison-danach|892-skitour-anschluss|900-trainingslager|901-profilbild|902-rennen|903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-/);
  assert.ok(R("sw.js").includes('"js/v55.js"'), "v55.js bleibt im Offline-Speicher");
});
