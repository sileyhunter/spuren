/* V9.99.136 warum-1.0: jede geplante Einheit sagt, warum sie im Plan steht – und jeder Satz stimmt mit der Woche überein (Funktionsprüfer über viele erfundene Wochen). */
"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const V64 = require("../js/v64.js"), V66 = require("../js/v66.js"), V77 = require("../js/v77.js"), WS = require("../js/wissen.js"), W = require("../js/warum.js");
const { simulator, addDays } = require("./sim/lauf.cjs");
const TAG = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"], MUELL = /undefined|NaN|null|\[object|«»|  |\.\./;

test("Jede Vorlage der Seite hat eine Einordnung mit gültiger Stufe; jede Quelle gibt es im Wissen", () => {
  const ids = Object.keys(V64.BAUSTEINE).concat(Object.keys(V77.ARTEN), ["kraft"]);
  for (const id of ids) { const b = W.beleg(id); assert.ok(b, `${id}: keine Einordnung`); assert.ok(W.STUFEN[b.stufe] && b.name === W.STUFEN[b.stufe]); assert.ok(b.text.length > 30 && b.text.length <= 260 && !MUELL.test(b.text), id); for (const q of b.quellen) assert.ok(WS.QUELLEN[q], `${id} ${q}`); }
  for (const id of ["eigen", "bibliothek", "mobility"]) assert.equal(W.beleg(id), null, "nichts behaupten, wo die Seite nichts weiss");
});
test("Was die Einheit selbst als nicht belegt beschreibt, steht nie unter «Gut belegt»", () => {
  for (const [id, b] of Object.entries(V64.BAUSTEINE)) if (/nicht belegt|keine Studie\)|übliche Erfahrung|keinen? klare/.test(b.zweck || "")) assert.notEqual(W.beleg(id).stufe, "gut", id);
});

/** Unabhängige Gegenprobe: jeden Satz an der Woche nachrechnen. */
function pruefen(e, ds, K, was) {
  const w = K.w, T = w.tage, i = T.findIndex((t) => t.date === ds), g = W.gruende(e, { ds, w, verf: K.verf, haupt: K.S && K.S.haupt, vorher: K.vorher });
  assert.ok(g, was); const alle = g.woche.concat(g.tag), text = alle.map((x) => x.text).join(" | "); was = `${was}: ${text}`;
  assert.ok(!MUELL.test(text), was); assert.ok(g.woche.length >= 1 && g.woche.length <= 2 && g.tag.length >= 1 && g.tag.length <= 5, was); assert.equal(new Set(alle.map((x) => x.text)).size, alle.length, was + " (doppelt)");
  for (const q of g.quellen) assert.ok(WS.QUELLEN[q], was + q);
  const schwer = (x) => W.hartLand(x) || x.art === "lang" || (x.art === "test" && ["rad", "lauf"].includes(x.sport)), E = (j) => (j < 0 ? K.vorher || [] : j > 6 ? [] : T[j].einheiten);
  let m;
  if ((m = text.match(/Eine von (\d+) harten/))) assert.equal(+m[1], T.flatMap((t) => t.einheiten).filter(W.hartLand).length, was);
  if (/einzige harte/.test(text)) assert.equal(T.flatMap((t) => t.einheiten).filter(W.hartLand).length, 1, was);
  if ((m = text.match(/Eine von (\d+) Schwimm/))) assert.equal(+m[1], T.flatMap((t) => t.einheiten).filter((x) => x.sport === "schwimm").length, was);
  if ((m = text.match(/(\d+) Tage nach der letzten schweren/))) { const n = +m[1]; assert.ok(n >= 2 && E(i - n).some(schwer), was); for (let k = 1; k < n; k++) assert.ok(!E(i - k).some(schwer), was); }
  if (/startest erholt/.test(text)) for (let j = -1; j < i; j++) assert.ok(!E(j).some(schwer), was);
  if (/Enger als üblich|Hier erholst du dich/.test(text)) assert.ok(E(i - 1).some(schwer), was);
  if (/Dafür bleibst du frisch|Halte die Beinübungen kurz/.test(text)) assert.ok(E(i + 1).some(schwer), was);
  if (/höchstens Lockeres|an Land nichts Schweres/.test(text) && !/davor/i.test(text)) assert.ok(!E(i + 1).some(schwer), was);
  if (/ganz locker/.test(text)) assert.ok(!T.flatMap((t) => t.einheiten).some(W.hartLand), was);
  if (/zwischen den schweren Tagen/.test(text)) assert.ok(T.slice(0, i).some((t) => t.einheiten.some(schwer)) && T.slice(i + 1).some((t) => t.einheiten.some(schwer)), was);
  if (/Zwei lange Tage nacheinander/.test(text)) assert.ok(E(i).some((x) => x.art === "lang") && E(i + 1).some((x) => x.art === "lang"), was);
  if (/danach ist Ruhetag/.test(text)) assert.equal(T[i + 1].einheiten.length, 0, was);
  if ((m = text.match(/Umgezogen von (\S+) auf (\S+):/))) { assert.equal(m[2], TAG[i], was); assert.ok(w.verteilung.verschoben.some((x) => x.nach === ds && TAG[(new Date(x.von + "T12:00Z").getUTCDay() + 6) % 7] === m[1]), was); }
  if ((m = text.match(/noch (\d+) Wochen? bis/))) assert.equal(addDays(T[0].date, 7 * +m[1]), V64.montag(K.S.haupt.date), was);
  if (/am meisten Zeit/.test(text)) assert.ok(T.every((t) => { const a = K.verf(t.date), b = K.verf(ds); return !a || typeof a.min !== "number" || a.min <= b.min; }), was);
  if ((m = text.match(/(\d+) % deiner Rad/))) assert.ok(+m[1] >= 50 && +m[1] <= 100 && T.flatMap((t) => t.einheiten).some((x) => x.minuten && x.minuten.mittel + x.minuten.hart > 0), was);
  return g;
}
test("Funktionsprüfer: 30 Wochen bis zum Rennen, jede Einheit hat Gründe, jeder Satz stimmt (freie Wochen)", async () => {
  const sim = simulator({ start: "2026-11-30", seed: 5 }); await sim.tage("2026-11-30", 14); sim.S.tag("2026-12-14", "07:00"); sim.S.neu(); let n = 0; const texte = new Set();
  for (let k = 0; k < 30; k++) { const mo = addDays("2026-12-14", 7 * k), K = sim.S.kontext(mo); for (const t of K.w.tage) for (const e of t.einheiten) { const g = pruefen(e, t.date, K, `${t.date} ${e.titel}`); n++; g.woche.concat(g.tag).forEach((x) => texte.add(x.text)); } }
  assert.ok(n > 200, String(n)); assert.ok(texte.size > 40, `Vielfalt ${texte.size}`);
  const S = [...texte].join("\n"); for (const re of [/Phase «Grundlage»/, /Erholungswoche/, /Taper/, /lange Ausfahrt der Woche/, /Dafür bleibst du frisch/, /Tage nach der letzten schweren/]) assert.match(S, re);
});
test("Funktionsprüfer: 150 Wochen mit zufälliger Verfügbarkeit, eigenen Aktivitäten und Umzügen", async () => {
  let r = 99; const rnd = () => { r = (r * 1103515245 + 12345) & 0x7fffffff; return r / 0x7fffffff; }, pick = (a) => a[Math.floor(rnd() * a.length)], S = new Set();
  const sim = simulator({ start: "2026-11-30", seed: 5 }); await sim.tage("2026-11-30", 14); const V = sim.win.V66, X = sim.win.V77, I = sim.S.inbox; sim.S.tag("2026-12-14", "07:00");
  for (let k = 0; k < 150; k++) {
    const mo = addDays("2026-12-14", 7 * Math.floor(rnd() * 20)), TG = Array.from({ length: 7 }, (_, i) => addDays(mo, i));
    I.data.verfuegbarkeit = TG.map((d, i) => { const m = rnd() < 0.15 ? 0 : pick(i < 5 ? [45, 60, 75, 90, 120] : [90, 150, 240, 300]); return V.vfEintrag({ date: d }, { min: m, sport: m ? null : [] }, "2026-12-14T05:00:00.000Z"); });
    I.data.aktivitaet = rnd() < 0.5 ? [X.eintrag(pick(TG), { art: pick(["skitour", "langlauf", "trail", "wandern"]), min: pick([60, 120, 240]), zone: "z2" }, "2026-12-14T05:00:00.000Z")] : [];
    sim.S.neu(); const K = sim.S.kontext(mo); for (const t of K.w.tage) for (const e of t.einheiten) pruefen(e, t.date, K, `${k} ${t.date} ${e.titel}`).tag.forEach((x) => S.add(x.text));
  }
  const alle = [...S].join("\n"); assert.match(alle, /Umgezogen von/); assert.match(alle, /am meisten Zeit/); assert.match(alle, /Du hast für diesen Tag (Skitour|Langlauf|Traillauf|Wandern) gewählt/);
});
test("Krafttraining: Hinweis zu den Tagen danach, Einordnung mit Studien; eigene Einheit ohne Einordnung", async () => {
  const V76 = require("../js/v76.js"), sim = simulator({ start: "2026-11-30", seed: 5 }); await sim.tage("2026-11-30", 14); sim.S.tag("2026-12-14", "07:00"); sim.S.neu(); const K = sim.S.kontext("2026-12-14"), T = K.w.tage;
  for (let i = 0; i < 7; i++) { const k = V76.einheit({ date: T[i].date, dauer: 60, auto: true }), w = Object.assign({}, K.w, { tage: T.map((t, j) => (j === i ? Object.assign({}, t, { einheiten: t.einheiten.concat([k]) }) : t)) }), g = pruefen(k, T[i].date, Object.assign({}, K, { w }), `Kraft ${i}`);
    assert.equal(g.beleg.stufe, "gut"); assert.ok(g.quellen.includes("roennestad2014c")); assert.match(g.tag.map((x) => x.text).join(" "), /Beinübungen|nichts Schweres/); }
  const e = V66.einheit({ uid: "x", vorlage: "eigen", sport: "rad", titel: "Everesting", rpe: 5, dauer: 300, quelle: "eigen" }, {}), w = Object.assign({}, K.w, { tage: T.map((t, j) => (j === 5 ? Object.assign({}, t, { einheiten: [e] }) : t)) });
  const g = W.gruende(e, { ds: T[5].date, w, verf: null, haupt: null, vorher: [] }); assert.equal(g.beleg, null); assert.match(g.tag[0].text, /selbst geplant/);
});
test("Blatt: Knopf «Warum diese Einheit» bei jeder geplanten Einheit, auch draussen und Kraft; vier Teile, Quellen", () => {
  const q = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "js", "v73-ui.js"), "utf8");
  for (const s of ["Was sie bringt", "Warum diese Woche", "Warum an diesem Tag", "Wie sicher ist das?", "WARUM.gruende"]) assert.ok(q.includes(s), s);
  const html = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "index.html"), "utf8"), sw = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "sw.js"), "utf8");
  assert.ok(html.includes('src="js/warum.js"') && sw.includes('"js/warum.js"'));
  assert.ok(html.indexOf('src="js/warum.js"') > html.indexOf('src="js/v66.js"'), "erst nach v66.js laden: warum.js braucht V64, V66 und ZEIT beim Start");
});
