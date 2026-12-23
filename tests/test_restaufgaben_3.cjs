/* Restaufgaben Etappe 3 (V9.99.97): fitness-kern-1.0 (H5) – ein Rechenkern für die Fitness-Rekursion, Ergebnis auf das letzte Bit gleich wie die sechs alten Fassungen. */
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const FK = require("../js/formkurve.js"), V66 = require("../js/v66.js"), V75 = require("../js/v75.js"), V78 = require("../js/v78.js"), V81 = require("../js/v81.js");

let seed = 20261214; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const add = (iso, n) => new Date(Date.parse(iso + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
// Reihe über 400 Tage: Ruhetage, 3 Wochen Pause, Spitzen, ganze und gebrochene Lasten
const TAGE = []; for (let i = 0; i < 400; i++) { const d = add("2026-01-05", i); TAGE.push([d, i >= 180 && i < 201 ? 0 : (i % 7 === 3 ? 0 : (i % 11 === 0 ? 140 + rnd() * 60 : rnd() * 95))]); }

/* Vorlage = die alte Zeile, unverändert */
const alt = (lasten) => { let ctl = 0, atl = 0; return lasten.map((l) => { ctl += (l - ctl) / 42; atl += (l - atl) / 7; return { ctl, atl }; }); };

test("fitness-kern-1.0: Kern und Konstanten", () => {
  assert.equal(FK.PMC.tau_fitness, 42); assert.equal(FK.PMC.tau_ermuedung, 7);
  assert.equal(FK.pmcSchritt(10, 52, 42), 10 + (52 - 10) / 42);
  assert.equal(FK.pmcSchritt(80, 0, 7), 80 + (0 - 80) / 7);
});

test("fitness-kern-1.0: FK.pmc, V66.formPrognose, V78.prognose, V81.projektion, V75.fitness = alte Rechnung (strikt gleich)", () => {
  const L = TAGE.map((t) => t[1]), soll = alt(L);
  const pmc = FK.pmc(new Map(TAGE), TAGE[0][0], TAGE[TAGE.length - 1][0]);
  pmc.forEach((p, i) => { assert.equal(p.ctl, soll[i].ctl, "FK.pmc ctl " + i); assert.equal(p.atl, soll[i].atl, "FK.pmc atl " + i); });
  const lastAm = (d) => TAGE.find((t) => t[0] === d)[1];
  // V66.formPrognose: ab Stand 0/0 vom ersten Tag bis zum Tag nach dem letzten (bis exklusiv)
  const bis = add(TAGE[TAGE.length - 1][0], 1), f = V66.formPrognose({ ctl: 0, atl: 0 }, TAGE[0][0], bis, lastAm), e = soll[soll.length - 1];
  assert.equal(f.ctl, e.ctl); assert.equal(f.atl, e.atl);
  const p78 = V78.prognose(0, TAGE[0][0], bis, lastAm);
  p78.slice(1).forEach((p, i) => assert.equal(p.f, soll[i].ctl, "V78.prognose " + i));
  const p81 = V81.projektion({ fitness: 0, ermuedung: 0 }, L);
  p81.forEach((p, i) => { assert.equal(p.fitness, soll[i].ctl); assert.equal(p.ermuedung, soll[i].atl); });
  // V75.fitness: Fitness je Sportart am Ende des Vortags von «heute», gerundet auf 0,1
  const acts = TAGE.filter((t) => t[1] > 0).map((t, i) => ({ date: t[0], sport: ["schwimm", "rad", "lauf"][i % 3], tss: t[1] })), heute = bis;
  const v75 = V75.fitness(acts, heute);
  for (const s of ["schwimm", "rad", "lauf"]) {
    const m = new Map(); for (const a of acts) if (a.sport === s) m.set(a.date, (m.get(a.date) || 0) + a.tss);
    let x = 0; const erste = acts[0].date, n = Math.round((Date.parse(heute + "T12:00:00Z") - Date.parse(erste + "T12:00:00Z")) / 864e5);
    for (let i = 0, d = erste; i < n; i++, d = add(d, 1)) x += ((m.get(d) || 0) - x) / 42;
    assert.equal(v75[s], Math.round(x * 10) / 10, "V75.fitness " + s);
  }
});

test("fitness-kern-1.0: keine zweite Fassung der Rekursion mehr (x += (Last − x) / 42 oder / 7)", () => {
  const dateien = fs.readdirSync(path.join(__dirname, "..", "js")).filter((f) => f.endsWith(".js"));
  const muster = /\+=\s*\(\s*[^()]*?-\s*[A-Za-z_][\w.\[\]]*\s*\)\s*\/\s*(42|7)\b/;
  for (const f of dateien) {
    const s = R("js/" + f);
    for (const z of s.split("\n")) if (muster.test(z)) assert.fail(f + ": eigene Fassung der Fitness-Rekursion: " + z.trim().slice(0, 120));
  }
  assert.match(R("js/formkurve.js"), /FK\.pmcSchritt = \(x, last, tau\) => x \+ \(last - x\) \/ tau;/);
  for (const f of ["js/v66.js", "js/v66-ui.js", "js/v75.js", "js/v78.js", "js/v81.js"]) assert.match(R(f), /pmcSchritt/, f + " nutzt den Kern");
});

test("ueberlappung-1.0 (H4a): gleiche Sportart, überlappende Zeit, Startversatz über 3 min = Hinweis; sonst nicht", () => {
  const E = (id, sport, start, dur, date = "2026-12-01") => ({ id, sport, date, start, dur, name: "E" + id });
  const A = [
    E(1, "rad", "08:00", 3600), E(2, "rad", "08:04", 3500),            // 4 min Versatz, fast ganz gleichzeitig → Paar
    E(3, "rad", "10:00", 3600), E(4, "rad", "10:02", 3600),            // 2 min Versatz → beim Einspielen schon als vorhanden erkannt, kein Paar
    E(5, "lauf", "08:00", 3600), E(6, "schwimm", "08:30", 1800),       // andere Sportart → kein Paar (auch nicht mit Nr. 1/2)
    E(7, "rad", "13:00", 3600), E(8, "rad", "13:50", 3600),            // nur 10 min gleichzeitig (< Hälfte der kürzeren) → kein Paar
    E(9, "rad", "16:00", 3600, "2026-12-02"), E(10, "rad", "16:10", 3000, "2026-12-02"), // 10 min Versatz, 50 min gleichzeitig → Paar
    E(11, "rad", "18:00", 0), { id: 12, sport: "rad", date: "2026-12-01", dur: 3600 }, null,  // ohne Dauer, ohne Start, leer → übergangen
  ];
  const r = FK.ueberlappungen(A);
  assert.equal(r.length, 2, JSON.stringify(r.map((p) => [p.a.id, p.b.id])));
  assert.deepEqual(r.map((p) => [p.date, p.a.id, p.b.id, p.versatz_min]), [["2026-12-01", 1, 2, 4], ["2026-12-02", 9, 10, 10]]);
  assert.deepEqual(FK.ueberlappungen([]), []); assert.deepEqual(FK.ueberlappungen(null), []);
  const vorher = JSON.stringify(A); FK.ueberlappungen(A); assert.equal(JSON.stringify(A), vorher, "nichts wird verändert");
});

test("ueberlappung-1.0 (H4a): im Blatt «Datenbasis und Prüfung» nur als Hinweis", () => {
  const h = R("index.html"), l = R("js/labor-ui.js");
  assert.match(h, /\["Überlappende Einheiten", UEB\.length/);
  assert.match(h, /ueberlappungN: UEB\.length/);
  assert.match(l, /Zählen diese Einheiten doppelt\?/);
  assert.match(l, /Die Seite löscht und rechnet nichts um/);
});

test("rueckkehr-coach-1.0: in der Rückkehrwoche holt der Coach nichts nach und verlängert nichts (Verdrahtung; die Wirkung zeigen E18–E21 in tests/sim/plan-szenarien.cjs)", () => {
  const V83 = require("../js/v83.js"), V64 = require("../js/v64.js");
  assert.equal(V83.VERSIONS.rueckkehr, "rueckkehr-coach-1.0");
  const c = R("js/v83.js"), u = R("js/v83-ui.js"), k = R("js/v64-ui.js");
  assert.match(c, /const g = krankNah \|\| rueck( \|\| pauseN)?( \|\| nachGross)? \? null : g0;/);   // V9.99.112: pause-kein-aufholen-1.0 kommt dazu
  assert.match(c, /const WB = !krankNah && !rueck( && !pauseN)?( && !nachGross)? && L\.woche/);
  assert.match(c, /holt der Coach nichts nach, die Rückkehrwoche bleibt locker/);
  assert.match(u, /rueckkehr: k\.rueckkehr && \(k\.rueckkehr\.erholung \|\| k\.rueckkehr\.aktuell\) \? k\.rueckkehr\.grund : null/);
  assert.match(k, /rueckkehr: krankW \? \{ grund: krankW\.grund \|\| "krank", erholung: !!krankW\.erholung/);
  const s = R("tests/sim/plan-szenarien.cjs");
  for (const id of ["E16", "E17", "E18", "E19", "E20", "E21"]) assert.ok(s.includes(`"${id}"`), "Szenario " + id);
  assert.equal(typeof V64.VERSIONS.aktivierungSportart, "string");
});

test("aktivierung-sportart-1.0: im reinen Lauf-Plan ist die Aktivierung vor dem Rennen ein Lauf, sonst bleibt sie Rad", () => {
  const V64 = require("../js/v64.js"), c = R("js/v64.js");
  assert.equal(V64.VERSIONS.aktivierungSportart, "aktivierung-sportart-1.0");
  assert.ok(!/\[V64\.einheit\("aktivierung", o\(null\)\)\]/.test(c), "keine direkte Rad-Aktivierung mehr in der Wochenplanung");
  assert.equal((c.match(/\[aktivierung\(\)\]/g) || []).length, 1, "V9.99.122: nur noch in vortagEinheiten (Aktivierung + kurzes Schwimmen am Vortag eines A-Rennens)");
  assert.equal((c.match(/vortagEinheiten\(/g) || []).length, 2, "zwei Stellen der Wochenplanung");
  assert.match(c, /if \(e && SA === "lauf"\) e\.sport = "lauf"/);
  assert.equal(V64.einheit("aktivierung", {}).sport, "rad", "der Baustein selbst bleibt Rad (Triathlon und Rad-Plan)");
});
