// Abnahmetests V6.4 Etappe 4: Trainingsmodell, Woche nach Modell, Intensitätsverteilung (js/v64.js) und Wissen (js/wissen.js).
// Erfundene Werte, keine persönlichen Daten. node --test tests/test_v64.cjs
const test = require("node:test");
const assert = require("node:assert/strict");
const V64 = require("../js/v64.js");
const WS = require("../js/wissen.js");
const FK = require("../js/formkurve.js");
const AN = require("../js/analyse.js");
const V6 = require("../js/v6.js");
const V62 = require("../js/v62.js");
const L = require("../js/v59-logik.js");

// Erfundene Beispielzonen (gleiche Form wie TR.zonen(D.zonen).skalen; Pace: von = langsamer Rand)
const SK = {
  rad_w: [{ z: "Z1", von: null, bis: 160 }, { z: "Z2", von: 160, bis: 200 }, { z: "Z3", von: 200, bis: 240 }, { z: "Z4", von: 240, bis: 257 }, { z: "Z5", von: 257, bis: null }],
  rad_hf: [{ z: "Z1", von: null, bis: 120 }, { z: "Z2", von: 120, bis: 138 }, { z: "Z3", von: 138, bis: 156 }, { z: "Z4", von: 156, bis: 165 }, { z: "Z5", von: 165, bis: null }],
  lauf_pace: [{ z: "Z1", von: null, bis: 380 }, { z: "Z2", von: 380, bis: 330 }, { z: "Z3", von: 330, bis: 290 }, { z: "Z4", von: 290, bis: 270 }, { z: "Z5", von: 270, bis: null }],
  lauf_hf: [{ z: "Z1", von: null, bis: 128 }, { z: "Z2", von: 128, bis: 146 }, { z: "Z3", von: 146, bis: 162 }, { z: "Z4", von: 162, bis: 171 }, { z: "Z5", von: 171, bis: null }],
};
const woche = (o) => V64.woche(Object.assign({ woche: "2026-11-16", phase: "Grundlage", stunden: 9, modell: "polarisiert" }, o));
const alle = (w) => w.tage.flatMap((t) => t.einheiten);

test("Modelle: vollständig, Schlüsseleinheiten und Quellen vorhanden, Standard = kombiniert", () => {
  assert.deepEqual(V64.REIHE.slice().sort(), Object.keys(V64.MODELLE).sort());
  assert.equal(V64.MODELLE.kombiniert.standard, true);
  for (const [id, M] of Object.entries(V64.MODELLE)) {
    assert.ok(M.name && M.kurz, id);
    for (const q of M.quellen) assert.ok(WS.QUELLEN[q], `${id}: Quelle ${q}`);
    if (M.teile) { for (const t of M.teile) assert.ok(V64.MODELLE[t] && !V64.MODELLE[t].teile, `${id}: Teil ${t}`); continue; }
    for (const sp of ["rad", "lauf"]) { const b = V64.BAUSTEINE[M.schluessel[sp]]; assert.ok(b && b.sport === sp && b.art === "schluessel", `${id}: ${sp}`); }
    assert.ok(M.erwartet && M.erwartet.muster.length && M.erwartet.locker_min >= 70, id);
  }
  for (const [id, b] of Object.entries(V64.BAUSTEINE)) {
    for (const q of b.quellen) assert.ok(WS.QUELLEN[q], `${id}: Quelle ${q}`);
    assert.ok(WS.kapitel(b.wissen), `${id}: Kapitel ${b.wissen}`);
    assert.ok(b.zweck && b.titel, id);
  }
});

test("Kombiniert: Wechsel am 1. Februar im Jahr des Hauptrennens, ab der Woche des Wechsels rennspezifisch", () => {
  assert.equal(V64.wechselStandard("2027-06-06"), "2027-02-01");
  assert.equal(V64.wechselStandard("2028-02-20"), "2027-02-01", "Rennen im Februar: Wechsel im Jahr davor");
  const w = V64.wahl(null, "2027-06-06");
  assert.deepEqual(w, { modell: "kombiniert", wechsel: "2027-02-01" });
  assert.equal(V64.modellFuer(w, "2027-01-25"), "polarisiert");
  assert.equal(V64.modellFuer(w, "2027-02-01"), "rennspezifisch");
  assert.equal(V64.modellFuer(V64.wahl({ modell: "kombiniert", wechsel: "2027-02-10" }), "2027-02-08"), "rennspezifisch", "Woche, in der der Wechsel liegt");
  assert.equal(V64.modellFuer(V64.wahl({ modell: "pyramidal" }), "2027-04-05"), "pyramidal");
  assert.equal(V64.wahl({ modell: "erfunden", wechsel: "morgen" }, "2027-06-06").modell, "kombiniert", "unbekannt → Standard");
  assert.equal(V64.wahl({ modell: "schwelle", wechsel: "morgen" }, "2027-06-06").wechsel, "2027-02-01");
});

test("Woche: Struktur Mo frei, Schlüssel Di Laufen und Do Rad, lang Sa Rad und So Laufen, höchstens zwei Einheiten pro Tag", () => {
  for (const modell of ["polarisiert", "pyramidal", "schwelle", "rennspezifisch"]) for (const stunden of [6, 9, 12]) {
    const w = woche({ modell, stunden });
    const T = Object.fromEntries(w.tage.map((t) => [t.wt, t]));
    assert.equal(T.Mo.ruhetag, true); assert.equal(T.Mo.einheiten.length, 0);
    assert.equal(T.Di.einheiten[0].id, V64.MODELLE[modell].schluessel.lauf, `${modell} ${stunden} h`);
    assert.equal(T.Do.einheiten[0].id, V64.MODELLE[modell].schluessel.rad);
    assert.ok(T.Sa.einheiten[0].id.startsWith("rad_lang")); assert.ok(T.So.einheiten[0].id.startsWith("lauf_lang"));
    assert.ok(w.tage.every((t) => t.einheiten.length <= 2), "höchstens zwei Einheiten pro Tag");
    assert.ok(Math.abs(w.minuten.total - stunden * 60) <= 25, `${modell} ${stunden} h: ${w.minuten.total} min`);
    assert.ok(w.tage.flatMap((t) => t.einheiten).every((e) => e.dauer > 0 && Number.isInteger(e.dauer)));
  }
});

test("Woche: Aufteilung 20/50/30, Anzahl nach Stunden, lange Einheiten je Phase begrenzt", () => {
  const w = woche({ stunden: 10 });
  assert.ok(Math.abs(w.minuten.rad - 300) <= 15 && Math.abs(w.minuten.lauf - 180) <= 15 && Math.abs(w.minuten.schwimm - 120) <= 15, JSON.stringify(w.minuten));
  assert.deepEqual(V64.anzahl(6), { schwimm: 1, rad: 2, lauf: 2 }); assert.deepEqual(V64.anzahl(9), { schwimm: 2, rad: 3, lauf: 3 }); assert.deepEqual(V64.anzahl(12), { schwimm: 3, rad: 3, lauf: 3 });
  const g = woche({ stunden: 16, phase: "Grundlage" }), a = alle(g);
  assert.ok(a.find((e) => e.id === "rad_lang").dauer <= V64.LANG.Grundlage.rad); assert.ok(a.find((e) => e.id === "lauf_lang").dauer <= V64.LANG.Grundlage.lauf);
  assert.ok(g.hinweise.some((h) => /nicht verteilt/.test(h)), "zu viele Stunden für die Phase: gemeldet, nicht still verteilt");
  const s = alle(woche({ stunden: 18, phase: "Wettkampfspezifisch", modell: "rennspezifisch" })).find((e) => e.id === "rad_lang_rt");
  assert.ok(s.dauer <= V64.LANG.Wettkampfspezifisch.rad && s.dauer > V64.LANG.Grundlage.rad);
});

test("Intensitätsverteilung des Vorschlags passt zum Modell; Renntempo zählt als locker", () => {
  const p = woche({ modell: "polarisiert" });
  assert.equal(p.tid.muster, "polarisiert"); assert.equal(p.zonen.mittel, 0); assert.ok(p.zonen.hart > 0); assert.equal(p.pruefung.ok, true);
  const y = woche({ modell: "pyramidal" });
  assert.equal(y.tid.muster, "pyramidal"); assert.ok(y.zonen.mittel > y.zonen.hart && y.zonen.hart > 0); assert.equal(y.pruefung.ok, true);
  const n = woche({ modell: "schwelle" });
  assert.equal(n.zonen.hart, 0); assert.equal(n.pruefung.ok, true);
  assert.ok(alle(n).some((e) => e.ablauf.some((z) => /Laktat nach der 2\. und 4\./.test(z))), "Laktat-Kontrolle in der Schwellen-Einheit");
  const r = woche({ modell: "rennspezifisch", phase: "Wettkampfspezifisch", stunden: 12 }), ra = alle(r);
  assert.ok(ra.some((e) => e.id === "lauf_koppel") && ra.some((e) => e.id === "rad_lang_rt") && ra.some((e) => e.id === "lauf_lang_rt"));
  const lang = ra.find((e) => e.id === "rad_lang_rt");
  assert.ok(lang.teile.some(([k]) => k === "renntempo")); assert.equal(lang.minuten.mittel, 0, "Renntempo (knapp unter LT1) = locker");
  assert.equal(r.pruefung.ok, true);
  assert.equal(alle(p).filter((e) => e.sport === "schwimm").reduce((s, e) => s + e.minuten.locker + e.minuten.mittel + e.minuten.hart, 0), 0, "Schwimmen zählt nicht zur Verteilung (Puls im Wasser)");
});

test("Erholungswoche: eine gekürzte Schlüsseleinheit (Rad), Laufen locker; Taper: Schlüssel halbiert, Intensität bleibt", () => {
  const e = woche({ erholung: true, stunden: 6.5, phase: "Aufbau" }), ea = alle(e);
  assert.deepEqual(ea.filter((x) => x.schluessel).map((x) => x.id), ["rad_vo2"]);
  assert.equal(ea.find((x) => x.id === "rad_vo2").kurz, true);
  assert.ok(ea.find((x) => x.id === "rad_vo2").ablauf[1].startsWith("2 Serien"));
  assert.ok(!ea.some((x) => x.id === "lauf_koppel"));
  const t = woche({ phase: "Taper", stunden: 7, modell: "rennspezifisch" }), ta = alle(t);
  assert.deepEqual(ta.filter((x) => x.schluessel).map((x) => x.id).sort(), ["lauf_tempo", "rad_tempo"]);
  assert.ok(ta.filter((x) => x.schluessel).every((x) => x.kurz));
  assert.ok(ta.find((x) => x.id === "rad_tempo").teile.filter(([k]) => k === "z3").length === 1, "1 × 20 statt 2 × 20 min");
  assert.ok(ta.find((x) => x.id.startsWith("rad_lang")).dauer <= V64.LANG.Taper.rad);
});

test("Tests: CSS ersetzt das Schwimmen, Kurzcheck in der Ausfahrt, Stufentest ersetzt die lange Ausfahrt und macht den Schlüssel davor locker", () => {
  const w = woche({ css_s: 105, tests: [{ date: "2026-11-19", kind: "css", status: "geplant" }, { date: "2026-11-21", kind: "check" }, { date: "2026-11-20", kind: "css", done: true }] });
  const Do = w.tage[3], Sa = w.tage[5];
  assert.equal(Do.einheiten.find((e) => e.sport === "schwimm").id, "test_css"); assert.equal(Do.einheiten.find((e) => e.sport === "schwimm").ersetzt, "CSS-Wiederholungen");
  assert.equal(Sa.einheiten[0].check, "2026-11-21");
  assert.ok(!w.tage[4].einheiten.some((e) => e.test), "erledigte Tests bleiben weg");
  const s = woche({ erholung: true, stunden: 7, tests: [{ date: "2026-11-21", kind: "stufentest", sport: "rad" }] });
  assert.equal(s.tage[5].einheiten[0].id, "test_rad"); assert.equal(s.tage[5].einheiten[0].ersetzt, "Lange Ausfahrt");
  assert.equal(s.tage[3].einheiten[0].id, "rad_locker"); assert.equal(s.tage[3].einheiten[0].vorTest, true);
  assert.ok(s.hinweise.some((h) => /locker statt hart/.test(h)));
  const l = woche({ tests: [{ date: "2026-11-16", kind: "stufentest", sport: "lauf" }] });
  assert.equal(l.tage[0].einheiten[0].id, "test_lauf"); assert.equal(l.tage[0].ruhetag, false, "Test am freien Tag wird ergänzt");
  const ohne = woche({ stunden: 6, tests: [{ date: "2026-11-18", kind: "check" }] });          // Mi ohne Rad (unter 7 h): nächste Ausfahrt in ±2 Tagen
  assert.equal(ohne.tage[3].einheiten.find((e) => e.sport === "rad").check, undefined, "nie in der Schlüsseleinheit");
  assert.ok(ohne.hinweise.some((h) => /Kurzcheck/.test(h)));
});

test("Rennwoche: zwei Tage vorher frei, Vortag Aktivierung, Renntag, danach frei; Verteilung nicht beurteilt", () => {
  const w = woche({ woche: "2027-04-19", phase: "B-Rennen (Mini-Taper)", stunden: 7, modell: "rennspezifisch", rennen: [{ date: "2027-04-24", name: "70.3 Beispiel", short: "Beispiel", prio: "B" }] });
  const T = Object.fromEntries(w.tage.map((t) => [t.wt, t]));
  assert.equal(T.Sa.rennen.short, "Beispiel"); assert.equal(T.Sa.einheiten.length, 0);
  assert.equal(T.Fr.einheiten[0].id, "aktivierung"); assert.equal(T.Do.ruhetag, true); assert.equal(T.So.ruhetag, true);
  assert.ok(!alle(w).some((e) => e.art === "lang"), "keine langen Einheiten in der Rennwoche");
  assert.equal(w.pruefung.ok, null);
});

test("tid-1.0: Muster und Polarisierungsindex nach Treff 2019", () => {
  const t = (l, m, h) => V64.tid({ locker: l, mittel: m, hart: h });
  assert.equal(t(80, 5, 15).muster, "polarisiert"); assert.equal(t(80, 5, 15).pi, 2.38);           // log10(16 × 0,15 × 100)
  assert.equal(t(92, 0, 8).muster, "polarisiert"); assert.equal(t(92, 0, 8).pi, null, "ohne Mitte nicht berechenbar");
  assert.equal(t(75, 20, 5).muster, "pyramidal"); assert.equal(t(80, 10, 10).muster, "pyramidal");
  assert.equal(t(60, 15, 25).muster, "gemischt", "PI genau 2,00: nicht polarisiert");
  assert.equal(t(30, 50, 20).muster, "schwellenbetont"); assert.equal(t(30, 20, 50).muster, "hochintensiv");
  assert.equal(t(99, 0.5, 0.5).muster, "nur locker"); assert.equal(t(0, 0, 0), null);
  assert.deepEqual(t(1, 1, 2).pct, [25, 25, 50]);
  const p = V64.pruefen("polarisiert", t(70, 20, 10));
  assert.equal(p.ok, false); assert.equal(p.probleme.length, 2);
  assert.equal(V64.pruefen("polarisiert", t(99, 0.5, 0.5), { erholung: true }).ok, true);
  assert.equal(V64.pruefen("polarisiert", t(99, 0.5, 0.5)).ok, false, "normale Woche ohne Schlüsseleinheiten");
  assert.equal(V64.pruefen("schwelle", t(80, 12, 8)).ok, false, "hart über 5 %");
  assert.equal(V64.pruefen("polarisiert", null).ok, null);
});

test("Enduco-Plan: Balken der Workouts (profil-1.0) in drei Bereiche, ohne Ziel = offen", () => {
  const z = V64.tidAusBalken([{ key: "z2", d: 600 }, { key: "fatmax", d: 300 }, { key: "sweet", d: 600 }, { key: "z4", d: 240 }, { key: "vo2", d: 120 }, { key: "pause", d: 60 }, { key: "offen", d: 100 }, { key: "z1", d: null }]);
  assert.deepEqual(z, { locker: 960, mittel: 600, hart: 360, offen: 100 });
  for (const k of Object.keys(V6.ZONEN)) if (k !== "offen") assert.ok(V64.DREI[k], `Zone ${k} zugeordnet`);
  for (const k of Object.keys(V64.FARBE)) assert.ok(V6.ZONEN[V64.FARBE[k]], `Farbe ${k}`);
});

test("Ziele aus dem Zonenprofil: Watt, Pace, Puls; ohne Skala bzw. CSS nichts geraten", () => {
  assert.equal(V64.ziel("z2", "rad", SK), "160–200 W · Puls 120–138");
  assert.equal(V64.ziel("renntempo", "rad", SK), "190–200 W (LT1 200 W) · Puls bis 138");
  assert.equal(V64.ziel("z3o", "rad", SK), "225–240 W, nicht über LT2 (240 W)");
  assert.equal(V64.ziel("vo2", "rad", SK), "257–295 W · Puls über 165 (steigt verzögert)");     // V9.24.0: Z5 mit Obergrenze (115 %, auf 5 W)
  assert.equal(V64.ziel("z2", "lauf", SK), "6:20–5:30/km · Puls 128–146");
  assert.equal(V64.ziel("renntempo", "lauf", SK), "5:40–5:30/km (LT1 5:30/km) · Puls bis 146");
  assert.equal(V64.ziel("z3o", "lauf", SK), "5:03–4:50/km, nicht über LT2 (4:50/km)");
  assert.equal(V64.ziel("z2", "rad", {}), null); assert.equal(V64.ziel("z2", "rad", null), null);
  assert.equal(V64.ziel("css", "schwimm", SK, 105), "1:45/100 m (CSS)"); assert.equal(V64.ziel("css", "schwimm", SK, null), null);
  const e = V64.einheit("rad_laktat", { phase: "Grundlage" });
  assert.deepEqual(V64.ziele(e, SK).map((z) => z.key), ["z1", "z2", "z3o"]);
  const css = V64.einheit("schwimm_css", { d: 45, css_s: 110 });
  assert.equal(css.dauer, 45); assert.ok(css.ablauf[1].startsWith("12 × 100 m in 1:50"));
  assert.ok(V64.einheit("schwimm_css", { d: 45 }).ablauf[1].includes("noch kein CSS-Test"));
});

test("Bausteine: feste Dauer der Schlüsseleinheiten, gekürzt halbiert; Wiederholungen wie beschrieben", () => {
  const z = (e, k) => e.teile.filter(([x]) => x === k);
  const v = V64.einheit("rad_vo2", {}), vk = V64.einheit("rad_vo2", { kurz: true });
  assert.equal(v.dauer, 60); assert.equal(z(v, "vo2").length, 39); assert.equal(v.minuten.hart, 19.5);
  assert.equal(vk.dauer, 50); assert.equal(z(vk, "vo2").length, 26);
  const l = V64.einheit("lauf_vo2", {}); assert.equal(l.dauer, 50); assert.equal(z(l, "vo2").length, 4); assert.equal(l.minuten.hart, 16);
  assert.equal(V64.einheit("lauf_vo2", { kurz: true }).minuten.hart, 8);
  assert.equal(V64.einheit("rad_laktat", {}).minuten.mittel, 40); assert.equal(V64.einheit("lauf_laktat", {}).minuten.mittel, 30);
  assert.equal(V64.einheit("rad_schwelle", {}).minuten.mittel, 45); assert.equal(V64.einheit("rad_tempo", {}).minuten.mittel, 40);
  const lr = V64.einheit("rad_lang_rt", { d: 240, phase: "Wettkampfspezifisch" });
  assert.equal(lr.dauer, 240); assert.equal(z(lr, "renntempo").length, 3); assert.equal(z(lr, "renntempo")[0][1], 30);
  assert.equal(V64.einheit("rad_lang_rt", { d: 120, phase: "Aufbau" }).teile.filter(([k]) => k === "renntempo").length, 1);
  assert.equal(V64.einheit("lauf_koppel", { d: 20 }).dauer, 20);
  assert.equal(V64.einheit("unbekannt", {}), null);
});

test("Speichern: Liste «modell» auf Seite, Eingang und Werkzeugen gleich; Modelle wie in merge_daily.py", () => {
  const fs = require("node:fs"), path = require("node:path"), R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
  const EG = require("../js/eingang.js");
  assert.equal(typeof EG.LISTEN.modell, "function");
  assert.match(R("tools/eingaben_lib.mjs"), /modell: \(e\) => e\.id/); assert.match(R("tools/eingaben_lib.mjs"), /modell_add: clean\(d\.modell\)/);
  assert.match(R("js/v5-ui.js"), /\["modell", "plan_modell", \(e\) => e\.id\]/);
  const py = /MODELLE = \(([^)]*)\)/.exec(R("tools/merge_daily.py"));
  assert.ok(py, "MODELLE in merge_daily.py");
  assert.deepEqual(py[1].split(",").map((x) => x.trim().replace(/"/g, "")).filter(Boolean).sort(), V64.REIHE.slice().sort());
});

/* ---------------- Wissen (wissen-1.3) ---------------- */
test("Wissen: Kapitel eindeutig, vollständig, Verweise auflösbar", () => {
  const ids = WS.KAPITEL.map((k) => k.id);
  assert.equal(new Set(ids).size, ids.length, "Kapitel-IDs eindeutig");
  for (const k of WS.KAPITEL) {
    assert.ok(k.titel && k.kurz && Array.isArray(k.text) && k.text.length, k.id);
    const v = WS.verweise(k.text.join(" ") + " " + k.kurz);
    for (const q of v.quellen) { assert.ok(WS.QUELLEN[q], `${k.id}: Quelle ${q} fehlt`); assert.ok(k.quellen.includes(q), `${k.id}: ${q} im Text, aber nicht in der Liste`); }
    for (const q of k.quellen) assert.ok(v.quellen.includes(q), `${k.id}: ${q} in der Liste, aber nicht im Text`);
    for (const x of v.kapitel) assert.ok(ids.includes(x), `${k.id}: Kapitel ${x}`);
  }
});

test("Wissen: jede Quelle mit Autoren, Jahr, Titel, Zeitschrift und DOI (sonst Begründung) und mindestens einmal verwendet", () => {
  const benutzt = new Set(WS.KAPITEL.flatMap((k) => k.quellen));
  for (const [id, q] of Object.entries(WS.QUELLEN)) {
    assert.ok(q.zit && q.a && q.t && q.q && q.kern, id);
    assert.ok(Number.isInteger(q.j) && q.j >= 1970 && q.j <= 2026, `${id}: Jahr`);
    assert.ok(q.zit.includes(String(q.j)), `${id}: Kurzzitat mit Jahr`);
    assert.ok((q.doi && /^10\.\d{4,9}\/\S+$/.test(q.doi)) || (q.url && /^https:\/\//.test(q.url)) || q.ohneDoi, `${id}: DOI oder URL`);
    assert.ok(benutzt.has(id), `${id}: in keinem Kapitel verwendet`);
  }
  const doi = Object.values(WS.QUELLEN).map((q) => q.doi).filter(Boolean);
  assert.equal(new Set(doi.map((d) => d.toLowerCase())).size, doi.length, "kein DOI doppelt");
  assert.equal(WS.link("seiler2010"), "https://doi.org/10.1123/ijspp.5.3.276");
  assert.equal(WS.link("banister1975"), null);
});

test("Wissen: Schweizer Schreibweise (ss), keine Platzhalter, keine persönlichen Zahlen", () => {
  const alles = JSON.stringify([WS.KAPITEL, WS.QUELLEN, V64.MODELLE, Object.values(V64.BAUSTEINE).map((b) => [b.titel, b.zweck])]);
  assert.ok(!alles.includes("ß"), "kein ß");
  assert.ok(!/TODO|XXX|lorem/i.test(alles));
  assert.ok(!/\b\d{2,3} ?W\b/.test(JSON.stringify(WS.KAPITEL)), "keine Wattwerte in den Texten");
});

test("Wissen: Regel-Liste verweist auf vorhandene Versionen und Kapitel", () => {
  const M = { AN, FK, V62, V64, V59L: L, V66: require("../js/v66.js"), SW: require("../js/schwimmen.js"), V73: require("../js/v73.js"), V74: require("../js/v74.js"), V75: require("../js/v75.js"), V76: require("../js/v76.js"), V77: require("../js/v77.js"), V78: require("../js/v78.js"), V81: require("../js/v81.js"), VP: require("../js/verpflegung.js"), V82: require("../js/v82.js"), V85: require("../js/v85.js"), V83: require("../js/v83.js"), WARUM: require("../js/warum.js") };
  for (const [mod, key, text, kap] of WS.REGELN) {
    assert.ok(M[mod] && M[mod].VERSIONS && M[mod].VERSIONS[key], `${mod}.${key}`);
    assert.ok(text && WS.kapitel(kap), `${mod}.${key}: Kapitel ${kap}`);
  }
  for (const k of WS.KAPITEL) for (const [mod, key] of k.seite || []) assert.ok(M[mod] && M[mod].VERSIONS[key], `${k.id}: ${mod}.${key}`);
});

test("Wissen 1.2/1.3: Kapitel «aufbau» und «vergleich» mit Quellen und Regeln", () => {
  const WS = require("../js/wissen.js");
  assert.equal(WS.VERSION, "wissen-1.41");                                    // V9.5 zeit-intensitaet-1.0; 1.37 V9.3.2: eigene Markierung (analyse-gesund-1.1); 1.36 kranke Tage; 1.35 Folgewoche
  const k = WS.kapitel("aufbau");
  assert.ok(k, "Kapitel aufbau fehlt");
  const v = WS.verweise(k.text.join(" ") + " " + k.kurz);
  for (const q of ["frandsen2025", "knechtle2011", "millet2002", "millet2009", "etxebarria2019", "buist2008", "lauersen2014", "garmin2025last", "impellizzeri2021"]) assert.ok(v.quellen.includes(q), q);
  for (const q of k.quellen) assert.ok(v.quellen.includes(q), "Liste ohne Verweis im Text: " + q);
  for (const key of ["aufteilung", "aufbau", "intensitaet"]) assert.ok(WS.REGELN.some((r) => r[0] === "V64" && r[1] === key && r[3] === "aufbau"), key);
  for (const [m, key] of k.seite) assert.ok(m !== "V64" || V64.VERSIONS[key], "Version fehlt: " + key);
  assert.ok(WS.kapitel("modelle").text.join(" ").includes("[[#aufbau]]"));
  const vg = WS.kapitel("vergleich");
  assert.ok(vg && WS.verweise(vg.text.join(" ")).quellen.includes("hecksteden2015"));
  assert.ok(WS.REGELN.some((r) => r[0] === "V64" && r[1] === "vergleich" && r[3] === "vergleich"));
});

/* ---------------- V6.4.2: Intensität je Sportart (intensitaet-1.1) ---------------- */
test("Intensität je Sportart: Standard «alles», Ersatz derselben Sportart, nichts verschoben", () => {
  assert.deepEqual(V64.intensitaet(null), { schwimm: "alles", rad: "alles", lauf: "alles" });
  assert.deepEqual(V64.intensitaet({ intensitaet: { rad: "locker", lauf: "unsinn" } }), { schwimm: "alles", rad: "locker", lauf: "alles" });
  assert.equal(V64.kappen("rad_vo2", "alles"), "rad_vo2");
  assert.equal(V64.kappen("rad_vo2", "schwelle"), "rad_schwelle");
  assert.equal(V64.kappen("lauf_vo2", "schwelle"), "lauf_tempo");
  assert.equal(V64.kappen("rad_laktat", "locker"), "rad_locker");
  assert.equal(V64.kappen("schwimm_css", "locker"), "schwimm_locker");
  assert.equal(V64.kappen("lauf_lang_rt", "locker"), "lauf_lang_rt");              // Renntempo zählt als locker
  const ohne = woche({ modell: "polarisiert" }), mit = woche({ modell: "polarisiert", intensitaet: { schwimm: "locker", rad: "locker", lauf: "alles" } });
  assert.equal(alle(ohne).filter((e) => e.gekappt).length, 0);
  const radDo = mit.tage[3].einheiten.find((e) => e.sport === "rad");
  assert.equal(radDo.id, "rad_locker"); assert.equal(radDo.gekappt, "VO2max 30/15");
  assert.equal(radDo.dauer, ohne.tage[3].einheiten.find((e) => e.sport === "rad").dauer, "gleiche Dauer wie die Schlüsseleinheit");
  assert.ok(alle(mit).filter((e) => e.sport === "rad").every((e) => e.minuten.hart === 0 && e.minuten.mittel === 0));
  assert.equal(mit.tage[1].einheiten.find((e) => e.sport === "lauf").id, "lauf_vo2", "Laufen bleibt wie im Modell, keine zweite harte Einheit");
  assert.equal(alle(mit).filter((e) => e.sport === "lauf" && e.minuten.hart > 0).length, 1);
  const swDo = mit.tage[3].einheiten.find((e) => e.sport === "schwimm");
  assert.equal(swDo.id, "schwimm_locker"); assert.equal(swDo.gekappt, "CSS-Wiederholungen");
  assert.ok(mit.hinweise.some((h) => /nicht auf eine andere Sportart verschoben/.test(h)));
  assert.ok(mit.hinweise.some((h) => /Rad: «Grundlage» statt «VO2max 30\/15»/.test(h)));
  assert.equal(Math.round(mit.minuten.rad), Math.round(ohne.minuten.rad), "Stunden je Sportart bleiben");
  const schw = woche({ modell: "polarisiert", intensitaet: { lauf: "schwelle", rad: "schwelle" } });
  assert.equal(schw.tage[1].einheiten.find((e) => e.sport === "lauf").id, "lauf_tempo");
  assert.equal(schw.tage[3].einheiten.find((e) => e.sport === "rad").id, "rad_schwelle");
  assert.equal(schw.zonen.hart, 0);
  assert.equal(schw.pruefung.ok, null, "Abweichung wegen eigener Wahl: nicht als Fehler");
  assert.match(schw.pruefung.text, /weil du die Intensität je Sportart begrenzt hast/);
  assert.equal(woche({ modell: "polarisiert" }).pruefung.ok, true);
});

test("Enduco gegen die Intensität: aus den Zielen der Schritte, sonst aus dem Titel, sonst offen", () => {
  assert.deepEqual(V64.planStufe([{ key: "z2", d: 600 }, { key: "vo2", d: 30 }], ""), { stufe: "alles", quelle: "ziele" });
  assert.deepEqual(V64.planStufe([{ key: "z2", d: 600 }, { key: "sweet", d: 600 }], "VO2max"), { stufe: "schwelle", quelle: "ziele" });
  assert.deepEqual(V64.planStufe([{ key: "z2", d: 3600 }], ""), { stufe: "locker", quelle: "ziele" });
  assert.deepEqual(V64.planStufe([{ key: "offen", d: 600 }], "VO₂max & Tempo"), { stufe: "alles", quelle: "titel" });
  assert.deepEqual(V64.planStufe(null, "Tempo Über-Unter"), { stufe: "schwelle", quelle: "titel" });
  assert.deepEqual(V64.planStufe(null, "Grundlagenausdauer"), { stufe: "locker", quelle: "titel" });
  assert.deepEqual(V64.planStufe(null, "Fatmax Pyramide"), { stufe: "locker", quelle: "titel" });
  assert.deepEqual(V64.planStufe(null, "Neuro Intervalle & Ausdauer"), { stufe: "alles", quelle: "titel" }, "das stärkste Wort zählt");
  assert.equal(V64.planStufe(null, "Kraft & Power"), null, "nicht beurteilbar bleibt offen");
});

/* ---------------- V6.4.2: Aufbau-Check (aufbau-1.1) ---------------- */
const lauf = (date, km, start, extra) => Object.assign({ sport: "lauf", date, km, start: start || "08:00", mv: km * 330 }, extra || {});
test("Aufbau: jeder Lauf gegen den längsten der 30 Tage davor, Klassen nach Frandsen 2025", () => {
  const acts = [lauf("2026-08-01", 30), lauf("2026-09-01", 8), lauf("2026-09-20", 10), lauf("2026-09-25", 10.9), lauf("2026-10-05", 13),
    lauf("2026-10-12", 21), lauf("2026-10-20", 45), lauf("2026-10-20", 5, "18:00"), lauf("2026-10-21", 46, "07:00", { km: 120 }),
    { sport: "rad", date: "2026-11-10", km: 80, mv: 9000 }, { sport: "schwimm", date: "2026-11-10", km: 2.4, mv: 3000 }];
  const A = V64.aufbau(acts, "2026-11-13"), L = A.laeufe, k = (d, s) => L.find((r) => r.date === d && (!s || r.start === s));
  assert.equal(L.length, 8, "nur 0,5–100 km");
  assert.equal(k("2026-09-01").klasse, "ohne", "30 km vom 1.8. liegt 31 Tage zurück");
  assert.equal(k("2026-09-20").klasse, "klein");                         // 10 gegen 8 = +25 %
  assert.equal(k("2026-09-25").klasse, "ok");                            // 10,9 gegen 10 = +9 %
  assert.equal(k("2026-10-05").klasse, "klein");                         // 13 gegen 10,9
  assert.equal(k("2026-10-12").klasse, "mittel");                        // 21 gegen 13 = +62 %
  assert.equal(k("2026-10-20", "08:00").klasse, "gross");                // 45 gegen 21
  assert.equal(k("2026-10-20", "18:00").ref.km, 45, "früherer Lauf am selben Tag zählt");
  assert.equal(V64.sprungKlasse(0.1), "ok"); assert.equal(V64.sprungKlasse(0.3), "klein"); assert.equal(V64.sprungKlasse(1), "mittel");
  assert.deepEqual(A.spruenge.map((r) => r.date), ["2026-10-20", "2026-10-12", "2026-10-05", "2026-09-20"]);
  assert.equal(A.grenze.km, 49.5); assert.equal(A.grenze.ref.date, "2026-10-20"); assert.equal(A.grenze.bis, "2026-11-19");
  assert.equal(A.danach.ab, "2026-11-20"); assert.equal(A.danach.km, null, "keine späteren Läufe");
  const w = A.wochen[A.wochen.length - 1];
  assert.equal(A.wochen.length, 12); assert.equal(w.woche, "2026-11-09"); assert.equal(w.laufend, true);
  assert.equal(w.schwimm_m, 2400); assert.equal(w.rad_h, 2.5); assert.equal(w.lauf_km, 0);
  assert.equal(V64.HRR.klein, 1.64); assert.equal(V64.HRR.gross, 2.28);
});

test("Aufbau: Grenze für einen Tag (nur absolvierte Läufe), danach und auf 0,1 km abgerundet", () => {
  const L = V64.laeufe([lauf("2026-10-20", 16.4), lauf("2026-10-28", 11.3), lauf("2026-11-03", 12.9)]);
  assert.deepEqual(V64.laufGrenze(L, "2026-11-13", "2026-11-13").km, 18);
  assert.equal(V64.laufGrenze(L, "2026-11-19", "2026-11-13").ref.km, 16.4, "Fenster 20.10.–13.11. (nur absolvierte Läufe)");
  assert.equal(V64.laufGrenze(L, "2026-11-20", "2026-11-13").ref.km, 12.9, "ab dem 31. Tag zählt der 20.10. nicht mehr");
  assert.equal(V64.laufGrenze(L, "2026-12-30", "2026-11-13"), null);
  // aufbau-1.2 (V7.6.2): geplante Läufe der Wochen dazwischen zählen bis zum Vortag (nicht nur bis heute) – keine Scheinpause weit voraus
  const G = L.concat([{ date: "2026-12-20", km: 14.5, geplant: true }, { date: "2026-12-31", km: 20, geplant: true }]);
  assert.equal(V64.laufGrenze(G, "2026-12-30", "2026-11-13").ref.km, 14.5, "geplanter Lauf im Fenster");
  assert.equal(V64.laufGrenze(G, "2026-12-30", "2026-11-13").km, 15.9);
  assert.equal(V64.laufGrenze(G, "2026-11-19", "2026-11-13").ref.km, 16.4, "geplante Läufe nach dem Tag zählen nicht");
  assert.equal(V64.VERSIONS.aufbau, "aufbau-1.2");
  const A = V64.aufbau([lauf("2026-10-20", 16.4), lauf("2026-10-28", 11.3), lauf("2026-11-03", 12.9)], "2026-11-13");
  assert.equal(A.naechster, "2026-11-13"); assert.equal(A.danach.ab, "2026-11-20"); assert.equal(A.danach.km, 14.1);
  assert.equal(V64.aufbau([lauf("2026-11-13", 5)], "2026-11-13").naechster, "2026-11-14", "heute schon gelaufen: ab morgen");
});

test("wochenplan-1.2: kein Lauf im Vorschlag über der Aufbau-Grenze; ohne Zonenprofil keine Begrenzung", () => {
  const L = V64.laeufe([lauf("2026-11-01", 8)]);                       // Grenze 8,8 km
  const w = woche({ stunden: 12, laeufe: L, heute: "2026-11-13", skalen: SK });
  const so = w.tage[6].einheiten.find((e) => e.sport === "lauf"), fr = w.tage[4].einheiten.find((e) => e.sport === "lauf");
  assert.ok(V64.kmSchaetzung(so, SK) <= 8.8 + 1e-9, "langer Lauf gekürzt");
  assert.ok(!fr || V64.kmSchaetzung(fr, SK) <= 8.8 + 1e-9, "lockerer Lauf gekürzt");
  assert.ok(w.hinweise.some((h) => /Aufbau-Grenze von 8,8 km/.test(h)));
  assert.ok(w.hinweise.some((h) => /VO2max 4 × 4 min am Di: ≈ .* km, über deiner Aufbau-Grenze/.test(h)) || V64.kmSchaetzung(w.tage[1].einheiten[0], SK) <= 8.8);
  const ohneSk = woche({ stunden: 12, laeufe: L, heute: "2026-11-13" });
  assert.equal(ohneSk.tage[6].einheiten.find((e) => e.sport === "lauf").dauer, woche({ stunden: 12 }).tage[6].einheiten.find((e) => e.sport === "lauf").dauer);
  // Distanzschätzung: 60 min Z2 bei Mitte 5:55/km (380/330 s) ≈ 10,1 km; Z1 mit dem langsamen Rand gerechnet
  assert.equal(Math.round(V64.kmSchaetzung({ sport: "lauf", teile: [["z2", 60]] }, SK) * 10) / 10, 10.1);
  assert.equal(V64.kmSchaetzung({ sport: "lauf", teile: [["z2", 60]] }, {}), null);
  assert.equal(V64.kmSchaetzung({ sport: "rad", teile: [["z2", 60]] }, SK), null);
});

test("Geplanter Lauf: Distanz aus Distanzschritten und Pace-Zielen, offene Schritte → unvollständig", () => {
  const wo = { schritte: [{ dauer_s: 600, ziel: { art: "pace", lo: 360, hi: 330 } }, { distanz_m: 5000 }, { dauer_s: 1200, ziel: { art: "pace", lo: 300, hi: 300 }, mitte: 300 }] };
  const k = V64.planKm(wo);
  assert.equal(Math.round(k.km * 100) / 100, Math.round((600 / 345 + 5 + 1200 / 300) * 100) / 100);
  assert.equal(k.vollst, true); assert.equal(k.geschaetzt, true);
  const offen = V64.planKm({ schritte: [{ dauer_s: 600, ziel: { art: "pace", lo: 360, hi: 330 } }, { dauer_s: null, ziel: { art: "pace", lo: 400, hi: 360 } }, { dauer_s: 600, ziel: { art: "hf", lo: 130, hi: 140 } }] });
  assert.equal(offen.vollst, false);
  assert.equal(V64.planKm(null), null);
});

/* ---------------- V6.4.3: Vergleich mit Enduco (vergleich-1.1) ---------------- */
test("Enduco von der Uhr: nur wo nichts im Kalender stand, ohne Tests, Dauer = geplante Zeit (vergleich-1.1: nie die gelaufene)", () => {
  const acts = [
    { date: "2026-11-17", sport: "rad", wk: { name: "Kurze VO2max Intervalle ", plan_s: 3600, ist_s: 3500 } },
    { date: "2026-11-18", sport: "lauf", wk: { name: "Fatmax", plan_s: null, ist_s: 2700 } },
    { date: "2026-11-19", sport: "rad", wk: { name: "Stufentest Rad", plan_s: 4500 } },
    { date: "2026-11-20", sport: "lauf", wk: { name: "Tempo Intervalle", plan_s: 3000 } },
    { date: "2026-11-20", sport: "lauf" }];
  const U = V64.enducoAusUhr(acts, [{ date: "2026-11-20", sport: "lauf" }]);
  assert.deepEqual(U.map((x) => [x.date, x.titel, x.dauer_s, x.stufe, x.herkunft]), [
    ["2026-11-17", "Kurze VO2max Intervalle", 3600, "alles", "uhr"], ["2026-11-18", "Fatmax", null, "locker", "uhr"]]);
  assert.match(U[1].dauerOffen, /Plandauer unbekannt/);
});
test("Vergleich 1.1 (Audit V6.4 B10): verschobenes Workout (Kalender Di, gefahren Mi) zählt einmal; am eigenen Tag gelaufen = zwei Einheiten", () => {
  const kal = [{ date: "2026-11-17", sport: "rad", title: "Kurze VO2max Intervalle", dur_s: 3600 }];
  const mi = { date: "2026-11-18", sport: "rad", wk: { name: "Kurze VO2max Intervalle", plan_s: 3600, ist_s: 3550 } };
  assert.equal(V64.enducoAusUhr([mi], kal).length, 0, "verschoben: steht schon im Kalender");
  const di = { date: "2026-11-17", sport: "rad", wk: { name: "Kurze VO2max Intervalle", plan_s: 3600 } };
  assert.equal(V64.enducoAusUhr([di, mi], kal).length, 1, "Di lief nach Plan, Mi ein zweites Mal");
  assert.equal(V64.enducoAusUhr([{ ...mi, date: "2026-11-21" }], kal).length, 1, "mehr als 2 Tage daneben: eigene Einheit");
});
test("Vergleich 1.1 (Audit V6.4 B11): Sportart mit Enduco-Einheit ohne Dauer zählt für «näher an» nicht", () => {
  const w = woche({ stunden: 9 });
  const enduco = [{ date: "2026-11-17", sport: "rad", titel: "VO2max", dauer_s: 3600, stufe: "alles" },
    { date: "2026-11-18", sport: "schwimm", titel: "Technik", dauer_s: null, stufe: "locker", herkunft: "uhr" }];
  const ist = [{ date: "2026-11-17", sport: "rad", dauer_s: 3600 }, { date: "2026-11-18", sport: "schwimm", dauer_s: 1800 }];
  const VG = V64.vergleich({ w, enduco, ist, heute: "2026-11-19" });
  assert.deepEqual(VG.naeher.ohne, ["schwimm"]);
  assert.equal(VG.naeher.E, 0, "nur Rad verglichen: Enduco 60 min = absolviert 60 min");
  // mehr als die Hälfte des Trainings ohne bekannte Enduco-Dauer: kein Urteil, mit Grund
  const nur = V64.vergleich({ w, enduco: [{ date: "2026-11-17", sport: "rad", titel: "Grundlage mit Sprints", dauer_s: null, stufe: "locker", herkunft: "uhr" }],
    ist: [{ date: "2026-11-17", sport: "rad", dauer_s: 5400 }], heute: "2026-11-18" });
  assert.equal(nur.naeher, null);
  assert.ok(nur.unterschiede.some((u) => u.art === "dauer" && /Rad/.test(u.text)));
});

test("Vergleich: Fenster, Summen, Stufen, Unterschiede und welchem Plan das Training näher war", () => {
  const w = woche({ stunden: 9 });                                     // Woche ab 16.11.2026, polarisiert
  assert.equal(V64.stufeVon(w.tage[3].einheiten.find((e) => e.sport === "rad")), "alles");
  assert.equal(V64.stufeVon({ id: "lauf_lang", art: "lang" }), "locker"); assert.equal(V64.stufeVon({ id: "test_rad", art: "test" }), "test");
  assert.equal(V64.vergleich({ w, enduco: [], ist: [], heute: "2026-11-18" }).leer, true);
  const enduco = [
    { date: "2026-11-17", sport: "rad", titel: "Sweet Spot", dauer_s: 5400, stufe: "schwelle" },
    { date: "2026-11-18", sport: "lauf", titel: "VO2max Intervalle", dauer_s: 3600, stufe: "alles" },
    { date: "2026-11-19", sport: "rad", titel: "Über-Unter", dauer_s: 6000, stufe: "schwelle" },
    { date: "2026-11-19", sport: "schwimm", titel: "VO₂max & Tempo", dauer_s: 3000, stufe: "alles" }];
  const ist = [{ date: "2026-11-17", sport: "rad", dauer_s: 5300 }, { date: "2026-11-18", sport: "lauf", dauer_s: 3500 }];
  const r = V64.vergleich({ w, enduco, ist, heute: "2026-11-19" });
  assert.equal(r.leer, false); assert.equal(r.vorbei, false);
  assert.equal(r.planBis, "2026-11-19", "Pläne bis zum letzten exportierten Tag"); assert.equal(r.istBis, "2026-11-18", "Absolviertes bis gestern");
  assert.equal(Math.round(r.summen.E.rad.min), 190); assert.equal(r.summen.E.total.n, 4);
  assert.equal(r.summen.V.total.min, w.tage.filter((t) => t.date <= "2026-11-19").flatMap((t) => t.einheiten).reduce((a, e) => a + e.dauer, 0));
  assert.deepEqual([r.stufen.E.alles.length, r.stufen.E.schwelle.length], [2, 2]);
  assert.equal(r.abdeckung.anteil, 1); assert.equal(r.sicher, true);
  assert.equal(r.naeher.urteil, "Enduco", "das Training lag am Enduco-Plan");
  assert.ok(r.unterschiede.some((u) => u.art === "schwelle" && /Enduco 2 – Di Rad «Sweet Spot», Do Rad «Über-Unter»/.test(u.text)));
  assert.ok(r.unterschiede.some((u) => u.art === "schwimmen"));
  // vergangene Woche: ganze Woche; Training ohne Enduco-Einträge → nur teilweise bekannt, kein Urteil
  const ist2 = ist.concat([{ date: "2026-11-20", sport: "schwimm", dauer_s: 2400 }, { date: "2026-11-21", sport: "rad", dauer_s: 9000 }, { date: "2026-11-22", sport: "lauf", dauer_s: 4000 }]);
  const r2 = V64.vergleich({ w, enduco, ist: ist2, heute: "2026-11-30" });
  assert.equal(r2.vorbei, true); assert.equal(r2.planBis, "2026-11-22"); assert.equal(r2.abdeckung.mitPlan, 2); assert.equal(r2.sicher, false);
  assert.equal(r2.naeher, null);
  assert.ok(r2.unterschiede.some((u) => u.art === "abdeckung") && !r2.unterschiede.some((u) => ["stunden", "hart", "frei"].includes(u.art)));
});

/* ---------------- Audit V6.4: aufbau-1.1, wochenplan-1.2, Stand vergangener Wochen, Wechseldatum, Texte ---------------- */
test("aufbau-1.1 (B8): nach einer Laufpause (kein Lauf in 30 Tagen) langer und lockerer Lauf höchstens 30 min locker, harte Läufe gemeldet", () => {
  const w = woche({ phase: "Aufbau", stunden: 12, laeufe: V64.laeufe([lauf("2026-10-06", 12)]), heute: "2026-11-15", skalen: SK });
  const so = w.tage[6].einheiten.find((e) => e.sport === "lauf");
  assert.deepEqual([so.id, so.dauer], ["lauf_locker", V64.PAUSE_MIN]);
  assert.ok(w.hinweise.some((h) => /kein Lauf in den 30 Tagen davor/.test(h)));
  assert.ok(w.hinweise.some((h) => /am Di: kein Lauf in den 30 Tagen davor – harte Läufe/.test(h)));
  assert.ok(/^aufbau-1\.[12]$/.test(V64.VERSIONS.aufbau));                // seit 1.2 auch geplante Läufe (Test oben)
  // ohne Läufe in den Daten: keine Begrenzung (nicht bestimmbar)
  assert.ok(woche({ phase: "Aufbau", stunden: 12, laeufe: [], heute: "2026-11-15", skalen: SK }).tage[6].einheiten.find((e) => e.sport === "lauf").dauer > V64.PAUSE_MIN);
});
test("aufbau-1.1 (B12): gekürzter Lauf mit der Schätzung nachgeprüft; liegt auch die Untergrenze darüber, ausdrücklich gemeldet", () => {
  const w = woche({ stunden: 9, laeufe: V64.laeufe([lauf("2026-11-10", 1)]), heute: "2026-11-15", skalen: SK });
  assert.ok(w.hinweise.some((h) => /auch mit 20m .* über deiner Aufbau-Grenze von 1,1 km – kürzer laufen oder auslassen/.test(h)), w.hinweise.join(" | "));
  for (let km10 = 60; km10 <= 160; km10 += 7) {                        // Renntempo-Schluss: nie über der Grenze, wenn über 20 min
    const g = km10 / 10, Lx = V64.laeufe([lauf("2026-11-01", g / 1.1 + 0.001)]);
    for (const stunden of [8, 12, 16]) {
      const x = woche({ phase: "Wettkampfspezifisch", stunden, modell: "rennspezifisch", laeufe: Lx, heute: "2026-11-15", skalen: SK });
      const e = x.tage[6].einheiten.find((y) => y.sport === "lauf");
      if (e.dauer > 20) assert.ok(V64.kmSchaetzung(e, SK) <= V64.laufGrenze(Lx, "2026-11-22", "2026-11-15").km + 1e-9, `${g} km, ${stunden} h`);
    }
  }
});
test("wochenplan-1.2 (B13/B14): zu wenig Zeit gemeldet; Erholungswoche nur eine Schlüsseleinheit; Taper-Text wie gerechnet", () => {
  const w2 = woche({ stunden: 2 });
  assert.ok(w2.minuten.total > 2 * 60 && w2.hinweise.some((h) => /statt 2h/.test(h)), w2.hinweise.join(" | "));
  const e = woche({ stunden: 9, erholung: true });
  assert.equal(alle(e).filter((x) => /^schluessel/.test(x.art)).length, 1, "nur die Rad-Schlüsseleinheit");
  assert.ok(alle(e).some((x) => x.id === "schwimm_locker") && !alle(e).some((x) => x.id === "schwimm_css"));
  assert.ok(woche({ stunden: 9, phase: "Taper" }).hinweise.some((h) => /einem Drittel bis der Hälfte/.test(h)));
  assert.equal(V64.VERSIONS.woche, "wochenplan-1.2");
});
test("Stand vergangener Wochen (B7): wie am Montag – Läufe bis Sonntag davor, erledigte Tests bleiben, Stunden von Hand nur, wenn sie damals galten", () => {
  const acts = [lauf("2026-10-20", 10), lauf("2026-11-03", 16)], mo = "2026-11-02";
  const tests = [{ date: "2026-11-05", kind: "css", status: "geplant", done: true }, { date: "2026-11-20", kind: "css", status: "geplant", done: false }];
  const st = V64.stand(mo, "2026-11-13", tests, { jetzt: 12, geaendert: "2026-11-10T07:00:00Z" });
  assert.equal(st.vorbei, true); assert.equal(st.heute, "2026-11-01");
  assert.deepEqual(st.tests.map((t) => [t.date, t.done, t.erledigt]), [["2026-11-05", false, true]]);
  assert.deepEqual(st.lokal, {}, "erst nach dem Montag gesetzt");
  assert.equal(V64.stand(mo, "2026-11-13", [], { jetzt: 12, geaendert: "2026-10-30T07:00:00Z" }).lokal.jetzt, 12);
  const basis = { woche: mo, phase: "Grundlage", stunden: 12, modell: "polarisiert", laeufe: V64.laeufe(acts), skalen: SK };
  const amMontag = V64.woche({ ...basis, heute: mo }), nach = V64.woche({ ...basis, heute: st.heute, tests: st.tests });
  assert.equal(nach.tage[6].einheiten.find((e) => e.sport === "lauf").dauer, amMontag.tage[6].einheiten.find((e) => e.sport === "lauf").dauer);
  assert.ok(nach.tage[3].einheiten.some((e) => e.test === "css"), "der damals geplante CSS-Test steht im Plan");
  const jetzt = V64.stand("2026-11-09", "2026-11-13", tests, { jetzt: 12, geaendert: "2026-11-10T07:00:00Z" });
  assert.deepEqual([jetzt.vorbei, jetzt.heute, jetzt.lokal.jetzt], [false, "2026-11-13", 12]);
});
test("Wechsel «kombiniert» (B15): Rennen am 29.2. im Vorjahr; ohne Hauptrennen nie von der Uhr abhängig – polarisiert", () => {
  assert.equal(V64.wechselStandard("2028-02-29"), "2027-02-01");
  assert.equal(V64.wechselStandard(null, "2026-11-16"), "2027-02-01"); assert.equal(V64.wechselStandard(null, "2027-03-01"), "2028-02-01");
  for (const mo of ["2026-11-16", "2027-01-04", "2027-03-01", "2027-06-07"]) assert.equal(V64.modellFuer(V64.wahl(null, null, mo), mo), "polarisiert", mo);
});
test("Ziele (B23): Laufen Z1 «langsamer als», Rad «unter»; Titel-Regel als intensitaet-1.1 (B25)", () => {
  assert.match(V64.ziel("z1", "lauf", SK), /^langsamer als 6:20\/km/);
  assert.match(V64.ziel("z1", "rad", SK), /^unter 160 W/);
  assert.equal(V64.VERSIONS.intensitaet, "intensitaet-1.1");
  assert.deepEqual(["Neuro Aktivierung", "Locker 60", "Sweet Spot"].map((t) => V64.planStufe(null, t).stufe), ["alles", "locker", "schwelle"]);
});

test("Wissen 1.4 (Audit V6.4): Versionsangaben in den Texten entsprechen dem Code", () => {
  const TR = require("../js/training-route.js");
  const aktuell = new Map();
  for (const V of [FK.VERSIONS, AN.VERSIONS, V64.VERSIONS, V62.VERSIONS, L.VERSIONS, V6.VERSIONS, TR.VERSIONS, require("../js/v66.js").VERSIONS, require("../js/schwimmen.js").VERSIONS, require("../js/v74.js").VERSIONS, require("../js/v75.js").VERSIONS, require("../js/v76.js").VERSIONS, require("../js/v81.js").VERSIONS, require("../js/verpflegung.js").VERSIONS, require("../js/v82.js").VERSIONS, require("../js/v83.js").VERSIONS, require("../js/v85.js").VERSIONS])
    for (const v of Object.values(V || {})) { const m = /^(.*)-(\d+\.\d+)$/.exec(v); if (m) aktuell.set(m[1], v); }
  const text = WS.KAPITEL.map((k) => k.text.join(" ") + " " + k.kurz).join(" ");
  const alt = [...text.matchAll(/\b([a-z]+(?:-[a-z]+)*)-(\d+\.\d+)\b/g)].map((m) => m[0]).filter((v) => { const p = v.replace(/-\d+\.\d+$/, ""); return aktuell.has(p) && aktuell.get(p) !== v; });
  assert.deepEqual(alt, [], "veraltete Versionen im Wissenstext");
  assert.ok(/readiness-3\.0/.test(text) && /tl-plan-1\.1/.test(text) && /saison-1\.2/.test(text) && /aufbau-1\.2/.test(text) && /vergleich-1\.4/.test(text) && /intensitaet-1\.1/.test(text));
  // Audit B: Titel Rosenblat 2019, sechsstufige Skala, keine «trainierbare» Ermüdungsresistenz, Muñoz 2014b nicht als Überlegenheit
  assert.match(WS.QUELLEN.rosenblat2019.t, /intensity distribution on endurance sport performance/);
  assert.ok(!/Fünf-Zonen-Skala|trainierbare Eigenschaft|Hälfte der Wiederholungen|Stark für die VO2max/.test(text + JSON.stringify(WS.QUELLEN)));
  assert.match(WS.QUELLEN.munoz2014b.kern, /nicht gesichert/);
});

test("Woche (Audit V6.4 B6): gemeinsamer Rad- und Lauf-Stufentest ohne Feld sport setzt beide Tests ein", () => {
  const w = woche({ stunden: 9, tests: [{ date: "2026-11-21", kind: "stufentest", note: "Basistest Rad und Lauf", status: "vorschlag" }] });
  const sa = w.tage[5].einheiten.map((e) => e.id);
  assert.ok(sa.includes("test_rad") && sa.includes("test_lauf"), sa.join(", "));
  const nurLauf = woche({ stunden: 9, tests: [{ date: "2026-11-21", kind: "stufentest", note: "Lauf-Stufentest Bahn" }] });
  assert.ok(nurLauf.tage[5].einheiten.some((e) => e.id === "test_lauf") && !nurLauf.tage[5].einheiten.some((e) => e.id === "test_rad"), "Lauf-Test ersetzt keine Rad-Einheit");
});
test("Woche nach Modell (Audit V6.4 D5): Rest aus der Rundung wird gemeldet, nichts doppelt", () => {
  const w = V64.woche({ woche: "2027-03-01", phase: "Aufbau", stunden: 11.5, modell: "polarisiert" });
  assert.equal(w.minuten.total, 680);
  assert.ok(w.hinweise.some((t) => /11h 20m statt 11h 30m: 10m nicht verteilt/.test(t)), w.hinweise.join(" | "));
  const v = V64.woche({ woche: "2027-03-01", phase: "Aufbau", stunden: 15, modell: "polarisiert" });
  assert.equal(v.hinweise.filter((t) => /nicht verteilt/.test(t)).length, 1, "Rest Laufen schon gemeldet: kein zweiter Hinweis");
});
test("Vergleich (Audit V6.4 D12): laufende Woche – jeder Unterschied nennt sein Fenster", () => {
  const w = woche({ stunden: 9 });
  const enduco = [{ date: "2026-11-17", sport: "rad", titel: "Sweet Spot", dauer_s: 5400, stufe: "schwelle" },
    { date: "2026-11-18", sport: "lauf", titel: "VO2max Intervalle", dauer_s: 3600, stufe: "alles" },
    { date: "2026-11-19", sport: "rad", titel: "Über-Unter", dauer_s: 6000, stufe: "schwelle" }];
  const r = V64.vergleich({ w, enduco, ist: [{ date: "2026-11-17", sport: "rad", dauer_s: 5300 }], heute: "2026-11-19" });
  const mitFenster = r.unterschiede.filter((u) => ["stunden", "sportart", "hart", "schwelle", "lang", "frei"].includes(u.art));
  assert.ok(mitFenster.length >= 2);
  for (const u of mitFenster) assert.match(u.text, /\(bis Do 19\.11\.\)/, u.text);
});
test("Vergleich 1.2 (V6.5 planwahl-1.0): Wahl je Tag – Abweichung je Sportart nur für abgeschlossene Tage mit bekannter Dauer", () => {
  const w = woche({ stunden: 9 });                                     // Woche ab 16.11.2026
  const di = w.tage[1], vMin = di.einheiten.filter((e) => e.sport === "lauf").reduce((s, e) => s + e.dauer, 0);
  const enduco = [{ date: "2026-11-17", sport: "rad", titel: "Beispiel Rad", dauer_s: 3600, stufe: "locker" },
    { date: "2026-11-18", sport: "lauf", titel: "Beispiel ohne Dauer", dauer_s: null, stufe: "locker" }];
  const ist = [{ date: "2026-11-17", sport: "lauf", dauer_s: vMin * 60 }, { date: "2026-11-18", sport: "lauf", dauer_s: 1800 }, { date: "2026-11-19", sport: "rad", dauer_s: 3600 }];
  const wahl = { "2026-11-16": "frei", "2026-11-17": "vorschlag", "2026-11-18": "enduco", "2026-11-20": "enduco", "2026-11-21": "quatsch" };
  const r = V64.vergleich({ w, enduco, ist, heute: "2026-11-20", wahl });
  assert.equal(r.v, "vergleich-1.4");
  const g = r.gewaehlt;
  assert.deepEqual(g.n, { enduco: 2, vorschlag: 1, frei: 1 }, "unbekannte Wahl zählt nicht");
  const t = Object.fromEntries(g.tage.map((x) => [x.date, x]));
  assert.equal(t["2026-11-16"].abw_min, null, "frei = keinem Plan gefolgt: nicht mit einem leeren Plan verglichen");
  assert.equal(t["2026-11-16"].ist_min, 0);
  const radV = di.einheiten.filter((e) => e.sport !== "lauf").reduce((s, e) => s + e.dauer, 0);   // Dienstag: Laufen und Schwimmkurs
  assert.ok(radV > 0);
  assert.equal(t["2026-11-17"].abw_min, radV, "Lauf wie im Vorschlag, nur das Schwimmen des Vorschlags fehlt (je Sportart gezählt)");
  assert.equal(t["2026-11-18"].abw_min, null, "Enduco-Einheit ohne Dauer: nicht beurteilt");
  assert.equal(t["2026-11-20"].ist_min, null, "heute zählt noch nicht");
  assert.equal(g.fertig, 1, "nur Tage mit Enduco oder Vorschlag"); assert.equal(g.abw_min, radV); assert.equal(g.ohneDauer, 1, "frei zählt nicht als «ohne Dauer»");
  assert.deepEqual(V64.vergleich({ w, enduco: [], ist: [], heute: "2026-11-20", wahl: new Map([["2026-11-17", "vorschlag"]]) }).gewaehlt.n, { enduco: 0, vorschlag: 1, frei: 0 }, "auch ohne Enduco-Daten");
  const fr = V64.vergleich({ w, enduco, ist, heute: "2026-11-20", wahl: { "2026-11-19": "frei" } }).gewaehlt;
  assert.equal(fr.tage[0].ist_min, 60); assert.equal(fr.tage[0].abw_min, null); assert.equal(fr.fertig, 0, "frei mit Training: keine Abweichung zu einem leeren Plan");
});

test("abwechslung-1.0 (V8.4): gleicher Reiz in anderer Form, jede dritte Woche die Vergleichseinheit; ohne Schalter unverändert", () => {
  assert.equal(V64.VERSIONS.abwechslung, "abwechslung-1.0");
  const F = (mo) => V64.formFuer("rad_vo2", mo);
  assert.equal(F(V64.FORM_START).id, "rad_vo2"); assert.equal(F(V64.FORM_START).vergleich, true);
  assert.equal(F("2026-01-12").id, "rad_vo2_4x5"); assert.equal(F("2026-01-19").id, "rad_vo2_4020"); assert.equal(F("2026-01-26").id, "rad_vo2");
  assert.equal(V64.formFuer("rad_tempo", "2026-01-19").id, "rad_tempo_3x15", "zwei Formen: Variante in Woche 1 und 2");
  assert.equal(V64.formFuer("rad_laktat", "2026-01-12").id, "rad_laktat", "Schwelle mit Laktat bleibt gleich");
  const kern = (w) => w.tage.flatMap((t) => t.einheiten.filter((e) => ["schluessel", "schluessel_s"].includes(e.art)).map((e) => ({ id: e.id, sport: e.sport, dauer: e.dauer, hart: e.minuten.hart, mittel: e.minuten.mittel })));
  const c = { phase: "Grundlage", stunden: 9, modell: "polarisiert", css_s: 110 };
  const ohne = kern(V64.woche(Object.assign({ woche: "2026-01-12" }, c))), mit = kern(V64.woche(Object.assign({ woche: "2026-01-12", abwechslung: true }, c)));
  assert.deepEqual(ohne.map((e) => e.id), ["lauf_vo2", "rad_vo2", "schwimm_css"], "ohne Schalter wie bisher");
  assert.deepEqual(mit.map((e) => e.id), ["lauf_vo2_5x3", "rad_vo2_4x5", "schwimm_css_200"]);
  for (let i = 0; i < ohne.length; i++) {
    assert.equal(mit[i].sport, ohne[i].sport);
    assert.ok(Math.abs(mit[i].dauer - ohne[i].dauer) <= 15, `${mit[i].id}: ${mit[i].dauer} gegen ${ohne[i].dauer} min`);
    if (ohne[i].hart > 0) assert.ok(mit[i].hart >= 0.6 * ohne[i].hart && mit[i].hart <= 1.6 * ohne[i].hart, `${mit[i].id}: ${mit[i].hart} gegen ${ohne[i].hart} min hart`);
  }
  // Varianten erben Stufe und Ersatz (intensitaet-1.1): «bis Schwelle» macht aus jeder VO2max-Form die Schwelle (in ihrer Form der Woche)
  assert.equal(V64.kappen("rad_vo2_4020", "schwelle"), "rad_schwelle");
  const sw = kern(V64.woche(Object.assign({ woche: "2026-01-12", abwechslung: true, intensitaet: { rad: "schwelle" } }, c)));
  assert.ok(sw.some((e) => e.id === "rad_schwelle_4x10"), sw.map((e) => e.id).join(","));
  // jede Form hat eine Wissens-Seite, Quellen und eine Vorlage für Mein Plan
  const V66 = require("../js/v66.js");
  for (const L of Object.values(V64.FAMILIEN)) for (const id of L) {
    const b = V64.BAUSTEINE[id]; assert.ok(b && b.wissen && b.quellen.length, id);
    assert.ok(V66.bereich(id), "Vorlage " + id);
  }
});

test("lauf-abc-1.0 (V8.4.1): Lauf-ABC nach dem Einlaufen jedes harten Laufs, gleich lang wie geplant; Mobility nicht mehr angeboten", () => {
  assert.equal(V64.VERSIONS.abc, "lauf-abc-1.0");
  const V66 = require("../js/v66.js");
  for (const id of Object.keys(V64.BAUSTEINE)) {
    const b = V64.BAUSTEINE[id], e = V64.einheit(id, { d: 60, css_s: 110 }), o = V64.einheit(id, { d: 60, css_s: 110, abc: false });
    const soll = b.sport === "lauf" && b.art === "schluessel";
    assert.equal(!!e.abc, soll, id);
    if (!soll) { assert.deepEqual(e.teile, o.teile, id + " ohne Lauf-ABC unverändert"); continue; }
    assert.equal(e.abc, V64.familieVon(id) === "lauf_vo2" ? "B" : "A", id);
    const i = e.teile.findIndex((t) => t[0] === "abc");
    assert.deepEqual(e.teile.slice(0, i).reduce((s, t) => s + t[1], 0), 10, id + ": 10 min einlaufen");
    assert.equal(e.teile[i][1], V64.LAUF_ABC[e.abc].dauer);
    assert.ok(Math.abs(e.dauer - o.dauer) <= 1, `${id}: ${e.dauer} statt ${o.dauer} min`);
    assert.ok(e.teile[e.teile.length - 1][1] >= 5, id + ": Auslaufen mindestens 5 min");
    assert.equal(e.minuten.hart, o.minuten.hart, id); assert.equal(e.minuten.mittel, o.minuten.mittel, id);
    assert.ok(e.ablauf.some((z) => /^10 min einlaufen/.test(z)) && e.ablauf.some((z) => /^Lauf-ABC/.test(z)), id);
    assert.ok(e.quellen.includes("mcgowan2015"));
  }
  for (const v of ["A", "B"]) { const A = V64.LAUF_ABC[v]; assert.ok(A.uebungen.length >= 5 && A.uebungen.every((u) => u.name && u.text && u.saetze === 2)); assert.ok(V64.abcText(v).length <= 100); }
  // Strecke ≈ ohne die Lauf-ABC, TL ≈ vollständig
  const sk = { lauf_pace: [{ z: "Z1", von: 409, bis: 351 }, { z: "Z2", von: 351, bis: 323 }, { z: "Z3", von: 323, bis: 297 }, { z: "Z4", von: 297, bis: 277 }, { z: "Z5", von: 277, bis: 249 }] };
  const e = V64.einheit("lauf_vo2", {}), o = V64.einheit("lauf_vo2", { abc: false });
  assert.ok(V64.kmSchaetzung(e, sk) > 0 && V64.kmSchaetzung(e, sk) < V64.kmSchaetzung(o, sk), "Lauf-ABC zählt nicht als Strecke");
  // Mobility: nicht mehr in «Training hinzufügen» und «Eigene Aktivität»
  assert.ok(!V66.SPORTARTEN.some(([k]) => k === "mobility")); assert.ok(!V66.EIGEN_SPORT.includes("mobility"));
  const py = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "tools", "merge_daily.py"), "utf8").match(/^EIGEN_SPORT = \(([^)]*)\)/m)[1];
  assert.deepEqual(py.split(",").map((x) => x.trim().replace(/"/g, "")).filter(Boolean), V66.EIGEN_SPORT, "gleich wie merge_daily.py");
  // Garmin: Lauf-ABC als Einlauf-Schritt ohne Ziel, mit den Übungen im Text
  const SKH = { lauf_pace: sk.lauf_pace, lauf_hf: [{ z: "Z1", von: 97, bis: 123 }, { z: "Z2", von: 123, bis: 139 }, { z: "Z3", von: 139, bis: 153 }, { z: "Z4", von: 153, bis: 167 }, { z: "Z5", von: 167, bis: 183 }] };
  const g = V66.garminWorkout(V66.einheit({ uid: "q", vorlage: "lauf_vo2", dauer: 50, quelle: "eigen" }), SKH, { uid: "q" });
  // seit V9.32.0 (lauf-abc-uhr-1.0) ein Schritt je Übung mit Name, Dosierung und Merksatz; zusammen weiter 7:30 min, Einlauf-Schritte ohne Ziel
  const stL = g.workout.workoutSegments[0].workoutSteps.filter((x) => V64.LAUF_ABC.B.uebungen.some((u) => (x.description || "").startsWith(u.uhr || u.name)));
  assert.equal(stL.length, V64.LAUF_ABC.B.uebungen.length, "ein Schritt je Übung");
  for (const st of stL) { assert.equal(st.stepType.stepTypeKey, "warmup"); assert.equal(st.targetType.workoutTargetTypeKey, "no.target"); }
  assert.equal(stL.reduce((a, x) => a + x.endConditionValue, 0), 450);
  assert.equal(g.ohneZiel, 0);
});

test("sportart-1.0 (V8.4.1): nur Rad bzw. nur Laufen – eigene Woche, zweite Schlüsseleinheit, lange Einheit, nur Tests dieser Sportart", () => {
  assert.equal(V64.VERSIONS.sportart, "sportart-1.0");
  const W = (sa, H, x) => V64.woche(Object.assign({ woche: "2026-11-30", phase: "Aufbau", stunden: H, modell: "polarisiert", sportart: sa, abwechslung: true }, x || {}));
  for (const [sa, H] of [["rad", 3], ["rad", 5], ["rad", 8], ["rad", 12], ["lauf", 3], ["lauf", 4], ["lauf", 6], ["lauf", 8]]) {
    const w = W(sa, H), alle = w.tage.flatMap((t) => t.einheiten);
    assert.equal(w.sportart, sa); assert.ok(alle.every((e) => e.sport === sa), `${sa} ${H} h: nur ${sa}`);
    assert.equal(w.tage[0].einheiten.length, 0, "Montag frei");
    assert.ok(alle.length >= 3 && alle.length <= V64.EINZEL[sa].n(H), `${sa} ${H} h: ${alle.length} Einheiten`);
    const k = alle.filter((e) => e.schluessel), lang = alle.find((e) => e.art === "lang");
    assert.equal(k.length, H >= V64.EINZEL[sa].zweiter_h ? 2 : 1, `${sa} ${H} h: Schlüssel`);
    if (k.length === 2) assert.notEqual(k[0].id, k[1].id, "zwei verschiedene Formen");
    assert.ok(lang && w.tage.find((t) => t.einheiten.includes(lang)).wt === V64.EINZEL[sa].lang_tag, `${sa}: lange Einheit am ${V64.EINZEL[sa].lang_tag}`);
    for (const e of alle) if (e.art === "locker") assert.ok(e.dauer <= lang.dauer, `${sa} ${H} h: locker ${e.dauer} > lang ${lang.dauer}`);
    assert.ok(Math.abs(w.minuten.total - H * 60) <= 20 || w.hinweise.some((h) => /nicht verteilt/.test(h)), `${sa} ${H} h: ${w.minuten.total} min`);
  }
  // Erholungswoche Laufen: alle locker; Rad: eine Schlüsseleinheit
  assert.ok(W("lauf", 5, { erholung: true }).tage.flatMap((t) => t.einheiten).every((e) => !e.schluessel));
  assert.equal(W("rad", 8, { erholung: true }).tage.flatMap((t) => t.einheiten).filter((e) => e.schluessel).length, 1);
  // Tests: nur die der Sportart (kein CSS, kein Kurzcheck beim Laufen, kein Lauf-Test beim Rad)
  const tests = [{ date: "2026-12-01", kind: "css" }, { date: "2026-12-05", kind: "stufentest", sport: "lauf" }, { date: "2026-12-03", kind: "check" }];
  const wl = W("lauf", 5, { tests }), wr = W("rad", 6, { tests });
  assert.deepEqual(wl.tage.flatMap((t) => t.einheiten).filter((e) => e.art === "test").map((e) => e.id), ["test_lauf"]);
  assert.ok(!wr.tage.flatMap((t) => t.einheiten).some((e) => e.art === "test"), "Rad: kein CSS- und kein Lauf-Test");
  assert.ok(wr.tage.flatMap((t) => t.einheiten).some((e) => e.check === "2026-12-03"), "Kurzcheck in einer lockeren Ausfahrt");
  // ohne Wahl wie bisher Triathlon
  const tri = V64.woche({ woche: "2026-11-30", phase: "Aufbau", stunden: 10, modell: "polarisiert" });
  assert.equal(tri.sportart, "triathlon"); assert.ok(["schwimm", "rad", "lauf"].every((s) => tri.tage.some((t) => t.einheiten.some((e) => e.sport === s))));
});

