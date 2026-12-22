/* V9.99.129 aktivitaet-intensitaet-1.0 (Silas 22.12.2026: «bei Skitouren und anderen Sportarten könnte man ja auch solche Trainings machen, nicht nur Grundlage … halt einfach nach Puls»):
   Tempo, Schwelle und VO2max nach Puls für Skitour, Langlauf und Traillauf, Tempo für Wandern. Alle Werte erfunden.
   Seit V9.99.133 (aktivitaet-grundlage-1.0) plant die Seite Skitour, Langlauf und Wandern nur noch als Grundlage; diese Tests halten ältere Einträge mit Blöcken lesbar und richtig gerechnet.
   Für den Traillauf gelten die Blöcke seit V9.99.134 wieder (tests/test_traillauf_uhr.cjs). */
const test = require("node:test"), assert = require("node:assert/strict");
const V64 = require("../js/v64.js"), V66 = require("../js/v66.js"), V73 = require("../js/v73.js"), V74 = require("../js/v74.js"), V76 = require("../js/v76.js"), V77 = require("../js/v77.js"), V94 = require("../js/v94.js");
const T0 = "2026-11-18T07:00:00Z", MO = "2026-11-30";
const ak = (ds, art, min, zone) => V77.eintrag(ds, { art, min, zone }, T0);
const E = (art, min, zone) => V77.einheit(ak("2026-12-05", art, min, zone), {});
const tag = (w, ds) => w.tage.find((t) => t.date === ds), HARTLAND = (e) => (e.sport === "rad" || e.sport === "lauf") && V66.hart(e);
const W = (h, mehr) => V64.woche(Object.assign({ woche: MO, stunden: h || 10 }, mehr || {}));
const hartN = (w) => w.tage.flatMap((t) => t.einheiten).filter((e) => HARTLAND(e) || e.hart_draussen).length;

test("Zonen je Sportart: Skitour, Langlauf, Traillauf Z1–Z5; Wandern bis Z3 (bergauf); Unbekanntes abgelehnt", () => {
  for (const a of ["skitour", "langlauf", "trail"]) for (const z of ["z1", "z2", "z3", "z4", "z5"]) assert.equal(V77.pruefen(ak("2026-12-05", a, 90, z)), null, `${a} ${z}`);
  for (const z of ["z1", "z2", "z3"]) assert.equal(V77.pruefen(ak("2026-12-05", "wandern", 90, z)), null, z);
  for (const z of ["z4", "z5"]) assert.match(V77.pruefen(ak("2026-12-05", "wandern", 90, z)), /Wandern/);
  for (const z of ["z6", "", null, "Z3", 3]) assert.ok(V77.pruefen(Object.assign(ak("2026-12-05", "skitour", 90, "z2"), { zone: z })), String(z));
  assert.equal(V66.einheitPruefen(E("skitour", 90, "z4").spec), null); assert.match(V66.einheitPruefen(Object.assign({}, E("wandern", 90, "z2").spec, { zone: "z5" })), /Intensität/);
});

test("Aufbau: Einlaufen, Blöcke mit Pausen, Rest locker – Summe = Dauer, Blöcke nie unter 4 min (der Puls hinkt nach), harte Minuten begrenzt (alle Dauern 1–10 h)", () => {
  const BLOCK = { z3: [12, 48], z4: [8, 40], z5: [4, 20] };
  for (const a of ["skitour", "langlauf", "trail", "wandern"]) for (const z of a === "wandern" ? ["z3"] : ["z3", "z4", "z5"]) {
    let vor = 0;
    for (let d = 60; d <= 600; d += 15) {
      const e = E(a, d, z), key = z === "z5" ? "vo2" : z, B = e.teile.filter((t) => t[0] === key), n = B.reduce((s, t) => s + t[1], 0);
      assert.equal(e.teile.reduce((s, t) => s + t[1], 0), d, `${a} ${z} ${d}: Summe`);
      assert.ok(e.teile.every((t) => t[1] > 0), `${a} ${z} ${d}: ${JSON.stringify(e.teile)}`);
      assert.ok(B.length >= 2 && B.every((t) => t[1] === BLOCK[z][0]), `${a} ${z} ${d}`); assert.ok(BLOCK[z][0] >= 4);
      assert.ok(n <= BLOCK[z][1] && n >= vor, `${a} ${z} ${d}: ${n} min`); vor = n;
      const i0 = e.teile.findIndex((t) => t[0] === key), ein = e.teile.slice(0, i0).reduce((s, t) => s + t[1], 0); assert.ok(ein >= 15, "mindestens 15 min einlaufen");
      assert.ok(["z1", "z2"].includes(e.teile[e.teile.length - 1][0]) && e.teile[e.teile.length - 1][1] >= 5, "locker am Schluss");
      assert.equal(e.minuten.locker + e.minuten.mittel + e.minuten.hart, d);
      assert.equal(e.hart_draussen, true); assert.equal(e.metrik, "puls"); assert.equal(e.art, "draussen");
      assert.ok(e.ablauf.length >= 3 && e.ablauf.join(" ").includes(`${B.length} × ${BLOCK[z][0]} min`), e.ablauf.join(" | "));
      assert.match(V94.zoneVon(e.teile.filter((t) => ["z3", "z4", "vo2"].includes(t[0]))).text, new RegExp({ z3: "Z3", z4: "Z4", z5: "Z5" }[z]), `${d}`);
    }
  }
  assert.equal(E("skitour", 120, "z3").titel, "Skitour Tempo"); assert.equal(E("langlauf", 90, "z4").titel, "Langlauf Schwelle"); assert.equal(E("trail", 90, "z5").titel, "Traillauf VO2max");
  assert.equal(E("skitour", 300, "z2").titel, "Skitour Z2", "Grundlage wie bisher"); assert.equal(E("skitour", 300, "z2").hart_draussen, undefined);
});

test("Ersatz: eine harte Aktivität ersetzt genau eine harte Einheit der Sportart – die Zahl der harten Einheiten steigt nicht; Tests und eigene nie", () => {
  for (const [a, sp] of [["skitour", "rad"], ["langlauf", "lauf"], ["trail", "lauf"]]) for (const ds of ["2026-12-01", "2026-12-03", "2026-12-05"]) for (const z of ["z3", "z4", "z5"]) for (const h of [8, 10, 13]) {
    const w = W(h), H = w.tage.flatMap((t) => t.einheiten).filter((e) => e.sport === sp && V66.hart(e) && !e.test && e.art !== "test"), x = V77.einplanen(w, V77.liste([ak(ds, a, 90, z)], []), {});
    const H2 = x.tage.flatMap((t) => t.einheiten).filter((e) => e.sport === sp && V66.hart(e) && !e.test && e.art !== "test");
    if (H.length) { assert.equal(H2.length, H.length - 1, `${a} ${ds} ${z} ${h}h`); assert.equal(hartN(x), hartN(w)); assert.match(x.draussen[0].text, /statt der harten Einheit/); }
    else assert.equal(hartN(x), hartN(w) + 1);
  }
  const w = W(10), z2 = V77.einplanen(w, V77.liste([ak("2026-12-03", "skitour", 90, "z2")], []), {});
  assert.equal(hartN(z2), hartN(w), "Grundlage ersetzt wie bisher keine Schlüsseleinheit");
});

test("Vortag und Tag danach: keine harte Einheit an Land, auch bei kurzer harter Aktivität (unter 2 h)", () => {
  for (const ds of ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"]) for (const z of ["z3", "z5"]) {
    const v = V66.wocheVerteilt(V77.einplanen(W(11), V77.liste([ak(ds, "skitour", 75, z)], []), {}), () => null, {}), i = v.tage.findIndex((t) => t.date === ds);
    assert.deepEqual(v.tage[i].einheiten.map((e) => e.id).filter((x) => x !== "schwimm_kurs"), ["skitour"], "der Tag gehört der Aktivität (der Kurs ist ein fester Termin)");
    for (const j of [i - 1, i + 1]) if (v.tage[j]) assert.ok(!v.tage[j].einheiten.some((e) => HARTLAND(e)), `${ds} ${z}: ${v.tage[j].date} ${v.tage[j].einheiten.map((e) => e.id)}`);
  }
  assert.ok(V66.vortagBindet([E("skitour", 75, "z4")]), "auch über den Sonntag hinaus"); assert.ok(!V66.vortagBindet([E("wandern", 75, "z2")]));
});

test("Krafttraining nicht am Vortag einer harten Aktivität; Ampel «vorsichtig» macht daraus Z1", () => {
  const x = V77.einplanen(W(10), V77.liste([ak("2026-12-04", "skitour", 90, "z5")], []), {});
  const k = V76.einplanen(x, { kraft: { aktiv: true, modus: "auto", tage: [1, 2, 3, 4, 5, 6, 7], dauer: 60 } }, {});
  if (k.kraft && k.kraft.date) assert.ok(!["2026-12-03", "2026-12-04"].includes(k.kraft.date), k.kraft.date);
  const l = V74.locker(E("skitour", 75, "z5"), {}); assert.deepEqual([l.zone, l.dauer, l.hart_draussen], ["z1", 75, undefined]); assert.match(l.ampel.grund.join(" "), /nur Z1/);
});

test("TL ≈: aus den eigenen Aktivitäten derselben Art, harte Minuten zählen mehr; ohne Vergleichswerte keine Zahl", () => {
  const B = { draussen: { skitour: 60 } }, tl = (z, d) => V66.schaetzung(E("skitour", d, z), B).tl;
  assert.equal(tl("z2", 120), 120); for (const d of [60, 90, 120, 240]) assert.ok(tl("z1", d) < tl("z2", d) && tl("z2", d) < tl("z3", d) && tl("z5", d) < tl("z2", d) * 1.6, String(d));
  assert.equal(V66.schaetzung(E("langlauf", 90, "z4"), B).tl, undefined === V66.schaetzung(E("langlauf", 90, "z2"), B).tl ? undefined : V66.schaetzung(E("langlauf", 90, "z2"), B).tl);
});

test("Gespeicherte Woche: harte Aktivität ersetzt eine harte Einheit ab heute, alle Einheiten bleiben gültig; nochmals speichern ersetzt nichts doppelt", () => {
  const w = W(10), E0 = { montag: MO, ganz: true, tage: {} };
  w.tage.forEach((t) => (E0.tage[t.date] = { gesperrt: false, einheiten: t.einheiten.map((e, i) => ({ uid: `v-${t.date}-${i}`, vorlage: e.id, dauer: e.dauer, quelle: "vorschlag" })) }));
  const harte = (Ex) => Object.values(Ex.tage).flatMap((t) => t.einheiten).map((s) => V66.einheit(s, {})).filter((e) => e && e.sport === "rad" && V66.hart(e)).length;
  const a = ak("2026-12-05", "skitour", 90, "z4"), u = V77.einheit(a, {}), ctx = { heute: MO, montag: MO, ersetzen: (Ex, x) => V77.ersetzenGespeichert(Ex, x.akt, MO, {}, x.schon) };
  const r = V66.aendern(E0, { art: "aktivitaet", date: a.date, einheit: u.spec, akt: a, schon: 0 }, ctx); assert.ok(!r.fehler, r.fehler);
  assert.equal(harte(r.eintrag), harte(E0) - 1); assert.ok(Object.values(r.eintrag.tage).flatMap((t) => t.einheiten).every((s) => V66.einheitPruefen(s) === null));
  const r2 = V66.aendern(r.eintrag, { art: "aktivitaet", date: a.date, einheit: u.spec, akt: a, schon: V77.ersatzMin(a), schonHart: true }, Object.assign({}, ctx, { ersetzen: (Ex, x) => V77.ersetzenGespeichert(Ex, x.akt, MO, {}, x.schon, x.schonHart) }));
  assert.equal(harte(r2.eintrag), harte(r.eintrag), "nicht doppelt ersetzt");
});

test("Hinweis in Erholungswoche und vor einem Test; Profil zeigt die Blöcke", () => {
  const x = V77.einplanen(W(7, { erholung: true }), V77.liste([ak("2026-12-03", "skitour", 90, "z5")], []), {});
  assert.match(x.hinweise.join(" "), /Erholungswoche/);
  const b = V73.balken(V73.ausTeilen(E("skitour", 120, "z4"), () => null), { px: 110 }).balken; assert.equal(b.filter((y) => y.key === "z4").length, E("skitour", 120, "z4").teile.filter((t) => t[0] === "z4").length);
});

test("Verpflegung: draussen mit harten Blöcken gilt die Grenze für lockere Touren (45 g/h) nicht; Z1 und Z2 wie bisher", () => {
  const VP = require("../js/verpflegung.js");
  const z = (zone, min) => VP.ziel(V77.einheit(V77.eintrag("2026-12-30", { art: "skitour", min, zone }, "2026-12-22T00:00:00Z"), {}), null, {});
  assert.equal(z("z2", 180).g_h, 45); assert.equal(z("z1", 180).g_h, 30);
  for (const zone of ["z3", "z4", "z5"]) { const r = z(zone, 180); assert.ok(r.g_h >= 60, `${zone} ${r.g_h}`); assert.doesNotMatch(r.gruende.join(" "), /niedrige Intensität/, zone); }
});

test("Coach: holt eine harte Einheit nie am Tag neben einer langen oder harten Aktivität draussen nach", () => {
  const V83 = require("../js/v83.js"), MO = "2026-11-16", add = (d, n) => V64.addDays(d, n);
  const bau = (akt) => { const T = [];
    const P = { 1: ["rad_vo2"], 3: ["rad_locker"], 6: ["rad_locker"] };
    for (let i = 0; i < 7; i++) { const d = add(MO, i);
      const E = (P[i] || []).map((id, k) => Object.assign(V64.einheit(id, id === "rad_locker" ? { d: 70 } : {}), { uid: `v-${d}-${k}`, quelle: "vorschlag", vorlage: id }));
      if (akt && i === 4) E.push(Object.assign(V77.einheit(V77.eintrag(d, akt, "2026-11-15T07:00:00Z"), {}), { uid: `ak-${d}` }));
      T.push({ date: d, mo: MO, einheiten: E, plan: E, gesperrt: false, rennen: false, vorbei: d < add(MO, 2), verf: null, ampel: null, ctx: {}, erledigt: [], phase: "Grundlage", erholung: false, laufGrenze: null }); }
    return V83.pruefen({ heute: add(MO, 2), tage: T, days: [], ampelHeute: null, aktivitaeten: [], entscheide: [], befinden: [] }).vorschlaege.find((x) => x.anlass === "ausgefallen"); };
  const ziel = (p) => p && p.optionen[0].aktionen.map((a) => a.date).sort().pop();
  assert.equal(ziel(bau(null)), add(MO, 3), "ohne Aktivität am Donnerstag");
  assert.equal(ziel(bau({ art: "skitour", min: 60, zone: "z1" })), add(MO, 3), "kurz und locker stört nicht");
  for (const a of [{ art: "skitour", min: 90, zone: "z4" }, { art: "skitour", min: 240, zone: "z2" }, { art: "trail", min: 75, zone: "z3" }]) assert.equal(ziel(bau(a)), add(MO, 6), JSON.stringify(a));
});
