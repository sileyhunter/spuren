/* V9.92.0 (die sechs Vorschläge aus dem Szenarien-Test, Silas am 8.12.2026 «du kannst weitermachen»): Rennwoche ohne Zeit wird leer und nach dem Rennen locker
   aufgefüllt (rennwoche-3.0), Zeit als Ziel beim Wochenziel gedeckelt (zeit-intensitaet-1.1), Hinweis «leichter als geplant» (leichter-1.0), kein Nachfüllen in Renn-
   und Taperwochen. Alles mit erfundenen Daten (Simulator). */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { simulator, addDays } = require("./sim/lauf.cjs");
const V64 = require("../js/v64.js");
const V66 = require("../js/v66.js");
const V83 = require("../js/v83.js");

const START = "2026-11-30", MO = "2026-12-14";
const [DI, MI, DO, FR, SA, SO] = [1, 2, 3, 4, 5, 6].map((i) => addDays(MO, i));
const rennen = (date, prio) => ({ date, prio, name: "Testrennen " + prio, short: "TR" + prio });
const spaeter = rennen("2027-06-27", "A");                       // damit ein einzelnes B-Rennen B bleibt (sonst ist es das Hauptrennen)
const einheiten = (t) => Array.from(t.einheiten || []);
const hartOderLang = (e) => e.schluessel || e.art === "schluessel_s" || e.art === "lang";
async function mit(races, verf) {
  const sim = simulator({ start: START });
  sim.D.config.races = races;
  await sim.tage(START, 1);
  for (const [d, v] of verf || []) await sim.verfuegbarkeit({ date: d }, v);
  return sim;
}
const woche = (sim, mo) => sim.S.kontext(mo).wPlan;
const tag = (sim, d) => woche(sim, V64.montag(d)).tage.find((t) => t.date === d);
const keine = { min: 0, sport: null };

test("rennwoche-3.0: nach einem B-Rennen ist ein Tag frei, danach nur locker (nichts Hartes, Langes, kein Koppellauf)", async () => {
  const sim = await mit([rennen(MI, "B"), spaeter]);
  assert.equal(tag(sim, MI).rennen.prio, "B");
  assert.deepEqual(einheiten(tag(sim, DO)), [], "Tag nach dem Rennen frei");
  const danach = [FR, SA, SO].flatMap((d) => einheiten(tag(sim, d)));
  assert.ok(danach.length >= 2, "ab dem zweiten Tag wieder Training");
  assert.deepEqual(danach.filter((e) => hartOderLang(e) || e.art === "koppel").map((e) => e.titel), []);
  for (const e of danach) assert.ok(e.dauer <= (e.sport === "rad" ? 90 : e.sport === "lauf" ? 40 : e.id === "schwimm_kurs" ? 120 : 45), `${e.titel} ${e.dauer}`);
  assert.ok(Array.from(woche(sim, MO).hinweise).some((h) => /nach dem Rennen ein Tag frei, dann nur locker/.test(h)));
});

test("rennwoche-3.0: nach einem A-Rennen am Montag zwei Tage frei, dann kurz und locker, Laufen erst ab dem vierten Tag", async () => {
  const sim = await mit([rennen(MO, "A"), spaeter]);
  for (const d of [DI, MI]) assert.deepEqual(einheiten(tag(sim, d)), [], d);
  assert.deepEqual(einheiten(tag(sim, DO)).filter((e) => e.sport === "lauf"), [], "am dritten Tag noch kein Lauf");
  const danach = [DO, FR, SA, SO].flatMap((d) => einheiten(tag(sim, d)));
  assert.ok(danach.length >= 2);
  assert.deepEqual(danach.filter(hartOderLang).map((e) => e.titel), []);
  for (const e of danach) assert.ok(e.dauer <= (e.sport === "rad" ? 60 : e.sport === "lauf" ? 30 : 45), `${e.titel} ${e.dauer}`);
});

test("rennwoche-3.0: in der Rennwoche sind Tage ohne Zeit leer, nichts wird verschoben, und es steht da, was entfällt", async () => {
  const frei = await mit([rennen(SO, "A")]);
  const vorher = Array.from(woche(frei, MO).tage).map((t) => einheiten(t).map((e) => e.id).join(","));
  assert.ok(vorher[1] && vorher[5], "Dienstag und Vortag haben ohne Einschränkung Training: " + vorher.join("|"));
  const sim = await mit([rennen(SO, "A")], [[DI, keine], [SA, keine]]);
  const w = woche(sim, MO);
  for (const d of [DI, SA]) { assert.deepEqual(einheiten(tag(sim, d)).filter((e) => e.sport !== "kraft"), [], d); assert.equal(tag(sim, d).notiz, "keine Zeit"); }
  const nachher = Array.from(w.tage).map((t) => einheiten(t).map((e) => e.id).join(","));
  for (const i of [0, 2, 3, 4]) assert.equal(nachher[i], vorher[i], "übrige Tage unverändert " + i);
  assert.ok(Array.from(w.hinweise).some((h) => /«Aktivierung» \(Sa\) entfällt: keine Zeit/.test(h)), Array.from(w.hinweise).join("|"));
});

test("rennwoche-3.0: eigene Einheiten bleiben auch an einem Tag ohne Zeit stehen", () => {
  const e = Object.assign(V64.einheit("rad_locker", { d: 60 }), { quelle: "eigen" });
  const T = [0, 1, 2, 3, 4, 5, 6].map((i) => ({ date: addDays(MO, i), einheiten: i === 1 ? [e, V64.einheit("lauf_locker", { d: 30 })] : [] }));
  T[6].rennen = { name: "R", prio: "A" };
  const r = V66.verteilen(T, (d) => (d === DI ? keine : null), {});
  assert.deepEqual(r.tage[1].einheiten.map((x) => x.id), ["rad_locker"]);
  assert.deepEqual(r.protokoll.weg.map((x) => x.id), ["lauf_locker"]);
});

test("zeit-intensitaet-1.1: Zeit als Ziel geht höchstens 15 min über das Wochenziel", async () => {
  assert.equal(V66.ZIEL.ueber, 15);
  const T = [0, 1, 2, 3, 4, 5, 6].map((i) => ({ date: addDays(MO, i), einheiten: i === 5 ? [V64.einheit("rad_lang", { d: 120 })] : i === 2 ? [V64.einheit("rad_locker", { d: 60 })] : [] }));
  const verf = () => ({ min: 400, sport: null });
  const tl = (e) => e.dauer * 0.7;
  const summe = (r) => r.tage.flatMap((t) => t.einheiten).reduce((x, e) => x + e.dauer, 0);
  const ohne = V66.zeitZiel(T, verf, { tl, tlMax: 400, minuten: { schwimm: 0, rad: 180, lauf: 0 } });
  assert.ok(summe(ohne) > 225, "ohne Wochenziel nach Last verlängert: " + summe(ohne));
  const mitZiel = V66.zeitZiel(T, verf, { tl, tlMax: 400, zielMin: 190, minuten: { schwimm: 0, rad: 180, lauf: 0 } });
  assert.ok(summe(mitZiel) > 180 && summe(mitZiel) <= 205, String(summe(mitZiel)));
  assert.equal(V66.zeitZiel(T, verf, { tl, tlMax: 400, zielMin: 150, minuten: { schwimm: 0, rad: 180, lauf: 0 } }).geaendert, false, "Plan schon über dem Ziel");

  const sim = await mit([spaeter]);
  for (let w = 1; w <= 6; w++) {
    const p = woche(sim, addDays(START, 7 * w));
    for (const z of [p.ziel].filter(Boolean)) {
      const plus = Array.from(z.laenger).reduce((s, x) => s + x.nach - x.von, 0) + Array.from(z.zusatz).reduce((s, x) => s + x.dauer, 0);
      const min = Array.from(p.tage).flatMap(einheiten).filter((e) => ["rad", "lauf", "schwimm"].includes(e.sport)).reduce((s, e) => s + e.dauer, 0);
      if (plus) assert.ok(min <= p.stunden * 60 + 15, `${p.woche}: ${min} min bei Ziel ${p.stunden * 60}`);
    }
  }
});

/* ---------------- Coach ---------------- */
const uid = (id, d) => Object.assign(V64.einheit(id, { d: 60 }), { uid: `v-${d}-0`, quelle: "vorschlag", vorlage: id });
function lage(heuteD, gestern) {
  const gd = addDays(heuteD, -1);
  const T = [0, 1, 2, 3, 4, 5, 6].map((i) => {
    const d = addDays(MO, i);
    return { date: d, mo: MO, einheiten: [], plan: [], gesperrt: false, rennen: false, vorbei: d < heuteD, verf: null, ampel: null, ctx: {}, erledigt: [], erledigtDetail: [], tl: {}, laufGrenze: null };
  });
  Object.assign(T.find((t) => t.date === gd), gestern);
  return { heute: heuteD, tage: T, days: [], ampelHeute: null, aktivitaeten: [], entscheide: [], befinden: [] };
}
const gestern = (id, min, tss, tl) => { const U = uid(id, DI); return { einheiten: [U], plan: [U], erledigt: [U.sport], erledigtDetail: [{ sport: U.sport, min, tss }], tl: tl == null ? {} : { [U.uid]: tl } }; };

test("leichter-1.0: harte Einheit ganz gemacht, aber mit viel weniger Last → Hinweis, kein Vorschlag", () => {
  assert.deepEqual(V83.LEICHT, { dauer: 0.6, last: 0.65, min: 15 });
  const R = V83.pruefen(lage(MI, gestern("rad_vo2", 60, 38, 75)));
  assert.equal(R.leichter.length, 1);
  assert.match(R.leichter[0].text, /Leichter als geplant: «.*» mit Last 38 statt rund 75/);
  assert.equal(R.leichter[0].date, DI);
  assert.deepEqual(R.vorschlaege.filter((p) => p.anlass === "ausgefallen"), []);
});

test("leichter-1.0: kein Hinweis bei normaler Last, lockerer Einheit, Abbruch, unbekannter Last oder Krankheit", () => {
  const n = (g, extra) => V83.pruefen(Object.assign(lage(MI, g), extra || {})).leichter.length;
  assert.equal(n(gestern("rad_vo2", 60, 60, 75)), 0, "80 % ist normal");
  assert.equal(n(gestern("rad_locker", 60, 15, 45)), 0, "locker geplant");
  assert.equal(n(gestern("rad_vo2", 20, 15, 75)), 0, "abgebrochen: eigener Fall");
  assert.equal(n(gestern("rad_vo2", 60, 38, null)), 0, "ohne geplante Last");
  assert.equal(n(gestern("rad_vo2", 60, null, 75)), 0, "ohne gemessene Last");
  assert.equal(n(gestern("rad_vo2", 60, 38, 75), { befinden: [{ date: DI, krank: ["Fieber"] }] }), 0, "krank");
});

test("Kein Nachfüllen fehlender Minuten in der Renn- oder Taperwoche", () => {
  const U = uid("rad_locker", SA);
  const T = (taper) => {
    const L = lage(MI, {});
    Object.assign(L.tage.find((t) => t.date === SA), { einheiten: [U], plan: [U] });
    for (const t of L.tage) t.taper = taper;
    L.woche = { mo: MO, plan: { rad: 120 }, ist: { rad: 0 } };
    return V83.pruefen(L).vorschlaege.filter((p) => p.anlass === "umfang").length;
  };
  assert.equal(T(false), 1, "normale Woche: verlängern");
  assert.equal(T(true), 0, "Taper- oder Rennwoche: nichts");
});

test("Test macht die Woche länger: der Hinweis nennt den Test", () => {
  // V9.99.86 erholung-test-1.0: in der Erholungswoche ersetzt der Test die lange Einheit am Tag danach (dort kommt er nicht mehr «dazu»); die Belastungswoche behält sie
  const w = V64.woche({ woche: MO, phase: "Aufbau", erholung: false, stunden: 7, modell: "polarisiert", tests: [{ date: SA, kind: "stufentest", sport: "lauf" }] });
  assert.ok(w.hinweise.some((h) => /der Test kommt dazu/.test(h)), w.hinweise.join("|"));
});

/* ---------------- Mehrere Trainingslager ---------------- */
const V75 = require("../js/v75.js");
const mo = (iso) => V64.montag(iso);
const saison = (von, n) => Array.from({ length: n }, (_, i) => ({ woche: addDays(von, 7 * i), phase: "Aufbau", erholung: false }));

test("trainingslager-1.1: Liste mit mehreren Lagern; die alte Einzelform gilt weiter", () => {
  const A = { von: "2027-02-08", bis: "2027-02-14", umfang: 130 }, B = { von: "2027-04-05", bis: "2027-04-09" };
  const P = (liste) => V75.pruefen({ id: "pe-lager", liste });
  assert.equal(P([A, B]), null);
  assert.equal(P([]), null);
  assert.match(P([A, { von: "2027-02-14", bis: "2027-02-18" }]), /überschneiden/);
  assert.match(P(Array.from({ length: 7 }, (_, i) => ({ von: addDays("2027-03-01", 14 * i), bis: addDays("2027-03-04", 14 * i) }))), /höchstens 6/);
  assert.match(P([{ von: "2027-02-08", bis: null }]), /von und bis/);
  const E = V75.einstellungen([V75.eintrag("pe-lager", { liste: [B, A] }, "2026-12-14T07:00:00Z")], []);
  assert.deepEqual(E.lager.map((l) => `${l.von}/${l.umfang}`), ["2027-02-08/130", "2027-04-05/130"], "sortiert, Umfang ergänzt");
  const alt = V75.einstellungen([V75.eintrag("pe-lager", A, "2026-12-14T07:00:00Z")], []);
  assert.deepEqual(alt.lager, [A]);
  assert.equal(V75.einstellungen([V75.eintrag("pe-lager", { liste: [] }, "2026-12-14T07:00:00Z")], []).lager, null);
});

test("trainingslager-1.1: jedes Lager bekommt Zuschlag und Erholungswoche; zwei Lager hintereinander ohne Erholungswoche dazwischen", () => {
  const W = saison(mo("2027-02-08"), 12);
  const A = { von: "2027-02-08", bis: "2027-02-14", umfang: 130 }, B = { von: "2027-04-05", bis: "2027-04-11", umfang: 150 };
  const r = V75.lagerWochen(W, [A, B]);
  assert.equal(r.info.get("2027-02-08").art, "lager");
  assert.equal(r.info.get("2027-02-15").art, "nach");
  assert.equal(Math.round(r.info.get("2027-04-05").faktor * 100), 150);
  assert.equal(r.info.get("2027-04-12").art, "nach");
  assert.deepEqual(r.wochen.filter((w) => w.erholung).map((w) => w.woche), ["2027-02-15", "2027-04-12"]);
  const zus = V75.lagerWochen(W, [A, { von: "2027-02-16", bis: "2027-02-21", umfang: 130 }]);
  assert.equal(zus.info.get("2027-02-15").art, "lager", "die Woche nach dem ersten Lager ist selbst Lager");
  assert.equal(zus.info.get("2027-02-22").art, "nach");
  const eine = V75.lagerWochen(W, [{ von: "2027-02-08", bis: "2027-02-10", umfang: 130 }, { von: "2027-02-12", bis: "2027-02-14", umfang: 130 }]);
  assert.equal(eine.info.get("2027-02-08").tage, 6, "zwei kurze Lager in einer Woche zählen zusammen");
  assert.equal(Math.round(eine.info.get("2027-02-08").faktor * 1000), Math.round((1 + 0.3 * 6 / 7) * 1000));
});

test("trainingslager-1.1: Lagertage aller Lager haben Zeit für alle Sportarten", () => {
  const verf = () => ({ min: 30, sport: ["rad"], quelle: "woche" });
  const f = V66.mitLager(verf, [{ von: "2027-02-08", bis: "2027-02-10" }, { von: "2027-04-05", bis: "2027-04-07" }]);
  for (const d of ["2027-02-09", "2027-04-06"]) assert.equal(f(d).min, null, d);
  assert.equal(f("2027-03-01").min, 30);
});

/* ---------------- Vorherige Zonen ---------------- */
const V62 = require("../js/v62.js");
const skala = (bis) => ({ key: "rad_w", disziplin: "rad", metrik: "leistung", zonen: bis.concat([null]).map((b, i) => ({ z: "Z" + (i + 1), von: i ? bis[i - 1] : null, bis: b })) });
const profil = (id, ab, bis, extra) => Object.assign({ id, name: "Zonen " + id, status: "ersetzt", gueltig_ab: ab, gueltig_bis: null, skalen: [skala(bis)], methodik: { art: "manuell", bestaetigt: true, text: "Beispiel." } }, extra || {});

test("zonen-zurueck-1.0: das vorherige Profil kommt als neue Fassung ab heute zurück, nichts wird gelöscht", () => {
  const alt = profil("z-1", "2026-01-01", [150, 200, 250, 300], { gueltig_bis: "2026-11-01", methodik: { art: V62.VERSIONS.zonenvorschlag, bestaetigt: true, text: "Regel." } });
  const neu = profil("z-2", "2026-11-01", [140, 190, 240, 290], { status: "aktiv", vorgaenger: "z-1" });
  assert.equal(V62.vorherigesProfil([alt, neu], neu), alt);
  assert.equal(V62.vorherigesProfil([alt, Object.assign({}, neu, { vorgaenger: null })], Object.assign({}, neu, { vorgaenger: null })), alt, "ohne Vorgänger: das an diesem Tag ersetzte");
  assert.equal(V62.vorherigesProfil([neu], neu), null);
  assert.equal(V62.vorherigesProfil([alt, neu], null), null);
  assert.equal(V62.vorherigesProfil([profil("z-0", "2025-01-01", [140, 190, 240, 290], { id: "z-1" }), neu], neu), null, "gleiche Grenzen: nichts zurückzuholen");
  const p = V62.zonenZurueck(neu, alt, { heute: "2026-12-08", id: "zonen-20261208", zeit: "2026-12-08T08:00:00Z" });
  assert.deepEqual(V62.grenzenListe(p.skalen[0]), [150, 200, 250, 300]);
  assert.equal(p.gueltig_ab, "2026-12-08"); assert.equal(p.status, "aktiv"); assert.equal(p.vorgaenger, "z-2");
  assert.equal(p.methodik.art, "zonen-zurueck-1.0"); assert.equal(p.methodik.von, "z-1"); assert.equal(p.methodik.herkunft, V62.VERSIONS.zonenvorschlag);
  assert.match(p.freigabe.text, /wiederhergestellt: «Zonen z-1»/);
  p.skalen[0].zonen[0].bis = 1;
  assert.equal(alt.skalen[0].zonen[0].bis, 150, "Kopie, nicht dasselbe Objekt");
});

test("zonen-zurueck-1.0: das Update übernimmt die wiederhergestellte Fassung", () => {
  const alt = profil("z-1", "2026-01-01", [150, 200, 250, 300]);
  const neu = profil("z-2", "2026-11-01", [140, 190, 240, 290], { status: "aktiv", vorgaenger: "z-1" });
  const p = V62.zonenZurueck(neu, alt, { heute: "2026-12-08", id: "zonen-20261208" });
  const py = "import json,sys; sys.path.insert(0,'tools'); import merge_daily; print(merge_daily.zonen_pruefen({}, json.loads(sys.argv[1])))";
  const out = require("node:child_process").execFileSync("python3", ["-c", py, JSON.stringify(p)], { cwd: require("node:path").join(__dirname, ".."), encoding: "utf8" });
  assert.equal(out.trim(), "None");
});
