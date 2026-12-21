/* Abnahmetests Plan-Prüfung Etappe 3 (V9.99.122, Auftrag claude/prompt-plan-pruefung-21-12.md): 3.1 Krafttag (kraft-vor-lang-1.0). Nur erfundene Werte. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const V64 = require("../js/v64.js");
const V66 = require("../js/v66.js");
const V75 = require("../js/v75.js");
const V76 = require("../js/v76.js");

const MO = "2026-11-23";
const kraft = (felder) => V75.eintrag("pe-kraft", Object.assign({ aktiv: true, modus: "auto", tage: [1, 2, 3, 4, 5, 6, 7], wt: null, uhrzeit: "18:00", dauer: 90, notiz: null }, felder));
const E = (felder) => V75.einstellungen([kraft(felder)], [], {});
const einh = (id, d) => V64.einheit(id, { d });
const wocheMit = (L, opt) => ({ woche: MO, phase: "Grundlage", erholung: false, tage: Array.from({ length: 7 }, (_, i) => ({ date: V64.addDays(MO, i), wt: "", ruhetag: false, einheiten: (L[i] || []).map((x) => (typeof x === "string" ? einh(x, 60) : x)) })), hinweise: [], ...(opt || {}) });
const kraftTag = (w) => { const i = w.tage.findIndex((t) => t.einheiten.some((e) => e.kraft_plan)); return i; };
const kraftMin = (w) => { const i = kraftTag(w); return i < 0 ? null : w.tage[i].einheiten.find((e) => e.kraft_plan).dauer; };

test("3.1 bewerten: Tag vor einer langen Einheit stark abgewertet, vor der Renntempo-Ausfahrt noch stärker, vor harter Einheit am stärksten", () => {
  const frei = wocheMit({ 1: ["rad_locker"] }), lang = wocheMit({ 5: ["rad_lang"] }), rt = wocheMit({ 5: ["rad_lang_rt"] }), hartW = wocheMit({ 5: ["rad_vo2"] });
  const s = (w) => V76.bewerten(w, 4, 90, null, "18:00");
  assert.ok(s(lang) <= s(frei) - 60, `vor langer Einheit ≥ 60 Punkte schlechter: ${s(lang)} gegen ${s(frei)}`);
  assert.ok(s(rt) < s(lang), "Renntempo schlechter als lang");
  assert.ok(s(hartW) < s(rt), "hart am schlechtesten");
});

test("3.1 einplanen: gibt es einen Tag ohne lange Einheit am Folgetag, wird er gewählt – nie der Tag vor der langen Ausfahrt oder dem Renntempo", () => {
  for (const id of ["rad_lang", "rad_lang_rt", "lauf_lang", "lauf_lang_rt"]) {
    const w = wocheMit({ 5: [id], 1: ["schwimm_locker"], 3: ["rad_locker"] });                      // lange Einheit am Sa
    const r = V76.einplanen(w, E({}), {});
    const i = kraftTag(r);
    assert.ok(i >= 0, "Kraft ist da");
    assert.notEqual(i, 4, `nicht am Fr vor ${id}`);
  }
});

test("3.1 einplanen: bleibt nur der Tag vor der langen Einheit, wird das automatische Krafttraining kürzer (60 min, vor Renntempo 45 min); ohne lange Einheit bleibt es 90 min", () => {
  const nurFr = E({ tage: [5] });
  assert.equal(kraftMin(V76.einplanen(wocheMit({ 5: ["rad_lang"] }), nurFr, {})), 60, "vor langer Ausfahrt 60");
  assert.equal(kraftMin(V76.einplanen(wocheMit({ 5: ["lauf_lang"] }), nurFr, {})), 60, "vor langem Lauf 60");
  assert.equal(kraftMin(V76.einplanen(wocheMit({ 5: ["rad_lang_rt"] }), nurFr, {})), 45, "vor Renntempo 45");
  assert.equal(kraftMin(V76.einplanen(wocheMit({ 5: ["rad_locker"] }), nurFr, {})), 90, "ohne lange Einheit unverändert");
  const r = V76.einplanen(wocheMit({ 5: ["rad_lang"] }), nurFr, {});
  assert.ok(r.hinweise.some((h) => /kraft-vor-lang-1\.0/.test(h)), "mit Hinweis, nicht still");
});

test("3.1 ein fester Termin von dir bleibt, wie er ist (Tag und Dauer)", () => {
  const r = V76.einplanen(wocheMit({ 5: ["rad_lang"] }), V75.einstellungen([kraft({ modus: "fest", wt: 5, tage: null })], [], {}), {});
  assert.equal(kraftTag(r), 4);
  assert.equal(kraftMin(r), 90);
});

test("3.1 verdraengt: eine harte Einheit an Land, die mit Krafttraining locker würde, gilt als Verdrängung", () => {
  const ohne = wocheMit({ 4: ["rad_vo2"] }), mit = wocheMit({ 4: ["rad_locker"] });
  assert.match(String(V76.verdraengt(ohne, mit)), /harte Einheit würde locker/);
  assert.equal(V76.verdraengt(ohne, wocheMit({ 4: ["rad_vo2"] })), null, "gleiche Woche: keine Verdrängung");
});

test("3.1 Streutest (Einheiten-Ebene): 600 Wochen mit langer Einheit – automatische Kraft nie länger als 60 min vor langer Einheit (45 vor Renntempo)", () => {
  let z = 20261222; const rnd = () => { z |= 0; z = (z + 0x6D2B79F5) | 0; let t = Math.imul(z ^ (z >>> 15), 1 | z); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const LANG = ["rad_lang", "rad_lang_rt", "lauf_lang", "lauf_lang_rt"], HART = ["rad_vo2", "lauf_vo2", "rad_tempo"], LOCKER = ["rad_locker", "lauf_locker", "schwimm_locker"];
  let vorLang = 0, gekuerzt = 0;
  for (let n = 0; n < 600; n++) {
    const L = {}, tagLang = 4 + Math.floor(rnd() * 3);                                                  // Fr, Sa oder So
    (L[tagLang] = L[tagLang] || []).push(LANG[Math.floor(rnd() * LANG.length)]);
    for (let j = 0; j < 4; j++) { const d = Math.floor(rnd() * 7); if (d === tagLang) continue; (L[d] = L[d] || []).push((rnd() < 0.35 ? HART : LOCKER)[Math.floor(rnd() * 3)]); }
    for (const d of Object.keys(L)) L[d] = L[d].filter((x, i, a) => a.indexOf(x) === i).slice(0, 2);
    const erlaubt = [1, 2, 3, 4, 5, 6, 7].filter(() => rnd() < 0.35); if (!erlaubt.length) erlaubt.push(3);
    const w = wocheMit(L), r = V76.einplanen(w, E({ tage: erlaubt }), {});
    const i = kraftTag(r); if (i < 0) continue;
    const langNx = (w.tage[i + 1] ? w.tage[i + 1].einheiten : []).filter((e) => e.art === "lang");
    if (langNx.length) { vorLang++; const grenze = langNx.some(V76.renntempo) ? 45 : 60; assert.ok(kraftMin(r) <= grenze, `n=${n}: vor ${langNx.map((e) => e.id)} höchstens ${grenze} min, ist ${kraftMin(r)}`); if (kraftMin(r) < 90) gekuerzt++; }
  }
  assert.ok(vorLang > 15 && gekuerzt > 5, `der Streutest hat den Fall wirklich gesehen: vorLang=${vorLang}, gekuerzt=${gekuerzt}`);
});

test("3.1 Streutest (ganze Wochen mit der Seite): mit Krafttraining wird innerhalb der Woche keine harte Einheit an Land weniger als ohne; über den Wochenwechsel nur mit Hinweis", async () => {
  const S = require("./sim/plan-szenarien.cjs"), P = require("./sim/plan-regeln.cjs");
  const MUSTER = 60, WOCHEN = 8, VON = "2027-01-04";
  let z = 54321; const zufall = () => { z = (Math.imul(z, 1664525) + 1013904223) >>> 0; return z / 4294967296; };
  const muster = Array.from({ length: MUSTER }, () => Array.from({ length: WOCHEN }, () => Array.from({ length: 7 }, (_, k) => {
    const r = zufall(), min = Math.floor(zufall() * 25) * 15; return [k + 1, min, r < 0.12 ? ["schwimm"] : r < 0.22 ? ["rad", "lauf"] : null]; })));
  const lauf = async (mitKraft) => {
    const sim = S.simMit([S.rennen(30, "A", "halb", "Halbdistanz")]);
    if (mitKraft) await S.kraftAuto90(sim);
    await S.langTage(sim);
    const out = [];
    for (const m of muster) {
      sim.D.plan_verfuegbarkeit = [];
      m.forEach((w, k) => S.tageswerte(sim, P.addDays(VON, 7 * k), w));
      out.push(P.wochenListe(sim, VON, WOCHEN));
    }
    return out;
  };
  const hartZahl = (wk) => wk.tage.reduce((x, t) => x + t.E.filter((e) => V66.hart(e) && (e.sport === "rad" || e.sport === "lauf")).length, 0);
  const ohne = await lauf(false), mit = await lauf(true);
  let verglichen = 0, schlechter = 0, kuerzer = 0, ueberWoche = 0, bsp = [];
  for (let m = 0; m < MUSTER; m++) for (let k = 0; k < WOCHEN; k++) {
    const a = ohne[m][k], b = mit[m][k]; verglichen++;
    if (hartZahl(b) < hartZahl(a)) {
      // erlaubt nur über den Wochenwechsel: Kraft der Vorwoche am Sa/So belastet Mo/Di (kraft-last-1.0), und die harte Einheit hatte nirgends Platz – dann immer mit Hinweis
      const vor = k > 0 ? mit[m][k - 1] : null, vorSaSo = !!vor && vor.tage.slice(-2).some((t) => t.E.some((e) => e.sport === "kraft"));
      const hinweis = (b.hinweise || []).some((h) => /kraft-last-1\.0/.test(h));
      if (vorSaSo && hinweis) ueberWoche++;
      else { schlechter++; if (bsp.length < 4) bsp.push(`Muster ${m}, Woche ${b.mo}: ${hartZahl(a)} → ${hartZahl(b)} harte Einheiten (Vorwoche Sa/So Kraft: ${vorSaSo}, Hinweis: ${hinweis})`); }
    }
    for (const t of b.tage) { const i = b.tage.indexOf(t), kr = t.E.find((e) => e.kraft_plan); const nx = b.tage[i + 1]; if (kr && nx && nx.E.some((e) => e.art === "lang" && e.sport !== "kraft") && kr.dauer > 60) kuerzer++; }
  }
  assert.ok(verglichen >= 400);
  assert.equal(kuerzer, 0, "Kraft vor langer Einheit nie länger als 60 min");
  assert.equal(schlechter, 0, `mit Kraft nie weniger harte Einheiten als ohne (ausser über den Wochenwechsel, mit Hinweis): ${bsp.join(" | ")}`);
  assert.ok(ueberWoche <= 6, `der Wochenwechsel-Fall bleibt selten (${ueberWoche})`);
});

/* ---------------- 3.2 Ampel «vorsichtig»: Kraft in halber Dauer anbieten (kraft-ampel-1.0) ---------------- */
const V74 = require("../js/v74.js");
const mitKraftWoche = (dauer, extra) => {
  const w = V66.meinPlan(V64.woche({ woche: MO, phase: "Grundlage", stunden: 9, modell: "polarisiert" }), null, {});
  const t = w.tage[2];                                                                                   // Mittwoch
  t.einheiten = t.einheiten.concat([Object.assign(V76.einheit({ date: t.date, dauer, auto: true, uhrzeit: "18:00" }), extra || {})]);
  return { w, datum: t.date, t };
};
const vors = { status: "vorsichtig", ampel: "vorsichtig", gruende: ["HRV deutlich unter Referenz"] };
const kraftVon = (w, d) => w.tage.find((x) => x.date === d).einheiten.find((e) => e.sport === "kraft");

test("3.2 «vorsichtig»: 90 min Kraft werden in halber Dauer angeboten (45 min), mit Grund, gleiche Kennung, gleiche Uhrzeit", () => {
  const { w, datum } = mitKraftWoche(90);
  const a = V74.woche(w, (d) => (d === datum ? vors : null));
  const k = kraftVon(a, datum), alt = kraftVon(w, datum);
  assert.equal(k.dauer, 45);
  assert.equal(k.uid, alt.uid, "gleiche Kennung");
  assert.equal(k.uhrzeit, "18:00");
  assert.equal(k.sport, "kraft"); assert.ok(k.kraft_plan, "bleibt Krafttraining aus den Planeinstellungen");
  const A = a.tage.find((t) => t.date === datum).ampel, g = A.geaendert.find((x) => x.von.sport === "kraft");
  assert.ok(g && g.von.dauer === 90 && g.nach.dauer === 45, "in der Ampel-Info: 90 → 45");
  assert.ok(a.hinweise.some((h) => /Ampel Mi: «Krafttraining \(Ampel\)» 45 min statt «Krafttraining» 1:30/.test(h)) || a.hinweise.some((h) => /Krafttraining/.test(h) && /Ampel/.test(h)), "steht in den Hinweisen der Woche: " + a.hinweise.join(" | "));
  assert.equal(kraftVon(w, datum).dauer, 90, "Mein Plan selbst bleibt unverändert (der Coach fragt immer)");
});

test("3.2 Kraft bleibt, wie sie ist: bei «Trotzdem wie geplant», gesperrt, ohne Entscheid und wenn sie schon kurz ist (30 min)", () => {
  const { w, datum } = mitKraftWoche(90);
  assert.equal(kraftVon(V74.woche(w, (d) => (d === datum ? Object.assign({}, vors, { trotzdem: true }) : null)), datum).dauer, 90, "trotzdem");
  assert.equal(V74.woche(w, () => null), w, "ohne Entscheid dieselbe Woche");
  const g = mitKraftWoche(90, { gesperrt: true });
  assert.equal(kraftVon(V74.woche(g.w, (d) => (d === g.datum ? vors : null)), g.datum).dauer, 90, "gesperrt: von dir festgelegt");
  const kurz = mitKraftWoche(30);
  assert.equal(kraftVon(V74.woche(kurz.w, (d) => (d === kurz.datum ? vors : null)), kurz.datum).dauer, 30, "30 min bleiben");
  assert.equal(V74.kraftLeichter(kraftVon(kurz.w, kurz.datum), {}), null);
  assert.equal(V74.kraftLeichter(kraftVon(mitKraftWoche(60).w, "2026-11-25"), {}).dauer, 30, "60 → 30");
  assert.equal(V74.kraftLeichter(kraftVon(mitKraftWoche(45).w, "2026-11-25"), {}).dauer, 30, "45 → 30 (nie unter 30)");
});

test("3.2 nach Fieber (ohne Kraft) und bei Krankheitszeichen bleibt es bei den bisherigen Regeln: Kraft entfällt, nichts wird «leichter»", () => {
  const { w, datum } = mitKraftWoche(90);
  const k = V74.woche(w, (d) => (d === datum ? { status: "krank", gruende: ["Fieber"] } : null));
  assert.equal(k.tage.find((t) => t.date === datum).einheiten.length, 0, "Ruhetag");
  const o = V74.woche(w, (d) => (d === datum ? Object.assign({}, vors, { ohneKraft: true }) : null));
  assert.equal(kraftVon(o, datum), undefined, "nach Fieber ohne Kraft");
});

test("3.2 Streutest: bei «vorsichtig» ist keine Kraft länger als in Mein Plan, nie unter 30 min, nie ohne Eintrag in der Ampel-Info", () => {
  for (const dauer of [30, 45, 60, 75, 90, 105, 120]) {
    const { w, datum } = mitKraftWoche(dauer);
    const a = V74.woche(w, () => vors), k = kraftVon(a, datum), x = kraftVon(w, datum);
    assert.ok(k.dauer <= x.dauer && k.dauer >= Math.min(30, x.dauer), `${dauer}: ${k.dauer}`);
    const A = a.tage.find((t) => t.date === datum).ampel;
    assert.equal(A.geaendert.some((g) => g.von.sport === "kraft"), k.dauer < x.dauer, `${dauer}: Eintrag genau dann, wenn geändert`);
  }
});

/* ---------------- 3.3 Status «Verletzt»: Sportarten, die noch gehen (status-sport-1.0) ---------------- */
test("3.3 pe-status: Sportarten nur bei «Verletzt», nicht leer, keine Doppelten, nur Schwimmen/Rad/Laufen", () => {
  const ok = (e) => V75.pruefen(Object.assign({ id: "pe-status", ab: "2026-12-21" }, e));
  assert.equal(ok({ art: "verletzt", sport: ["schwimm"] }), null);
  assert.equal(ok({ art: "verletzt", sport: ["schwimm", "rad", "lauf"] }), null);
  assert.equal(ok({ art: "verletzt" }), null, "ohne Angabe wie bisher: kein Training");
  assert.match(String(ok({ art: "krank", sport: ["schwimm"] })), /nur bei «Verletzt»/);
  assert.match(String(ok({ art: "pause", sport: ["rad"] })), /nur bei «Verletzt»/);
  assert.match(String(ok({ art: "verletzt", sport: [] })), /Sportarten/);
  assert.match(String(ok({ art: "verletzt", sport: ["schwimm", "schwimm"] })), /Sportarten/);
  assert.match(String(ok({ art: "verletzt", sport: ["kraft"] })), /Sportarten/);
  assert.match(String(ok({ art: "verletzt", sport: "schwimm" })), /Sportarten/);
  const E1 = V75.einstellungen([V75.eintrag("pe-status", { art: "verletzt", ab: "2026-12-21", sport: ["schwimm"] })], [], {});
  assert.deepEqual(E1.status, { art: "verletzt", ab: "2026-12-21", sport: ["schwimm"] });
  const E2 = V75.einstellungen([V75.eintrag("pe-status", { art: "verletzt", ab: "2026-12-21" })], [], {});
  assert.deepEqual(E2.status, { art: "verletzt", ab: "2026-12-21" });
});

test("3.3 V66.mitStatus: «Verletzt, nur Schwimmen» – ab dem Tag nur Schwimmen mit der Zeit des Tages, vorher unverändert; ohne Auswahl kein Training; Krank immer kein Training", () => {
  const basis = (d) => ({ min: d.endsWith("-23") ? 0 : 90, sport: d.endsWith("-24") ? ["rad", "lauf"] : null, quelle: "standard", id: null });
  const f = V66.mitStatus(basis, { art: "verletzt", ab: "2026-12-21", sport: ["schwimm"] });
  assert.deepEqual(f("2026-12-20"), basis("2026-12-20"), "vor «ab» unverändert");
  const v = f("2026-12-22");
  assert.deepEqual(v.sport, ["schwimm"]); assert.equal(v.min, 90); assert.equal(v.quelle, "status"); assert.equal(v.status, "verletzt");
  assert.equal(f("2026-12-23").min, 0, "Tag ohne Zeit bleibt ohne Training");
  assert.deepEqual(f("2026-12-23").sport, []);
  assert.equal(f("2026-12-24").min, 0, "an diesem Tag ging nur Rad/Laufen: nichts übrig");
  assert.ok(f.statusTag("2026-12-22") && !f.statusTag("2026-12-20"), "statusTag: keine Frage «Woche geht nicht auf»");
  assert.deepEqual(f.status, { art: "verletzt", ab: "2026-12-21", sport: ["schwimm"] });
  const g = V66.mitStatus(basis, { art: "verletzt", ab: "2026-12-21" });
  assert.equal(g("2026-12-22").min, 0); assert.deepEqual(g("2026-12-22").sport, []);
  const k = V66.mitStatus(basis, { art: "krank", ab: "2026-12-21", sport: ["schwimm"] });
  assert.equal(k("2026-12-22").min, 0, "bei Krank zählt die Auswahl nicht");
  assert.equal(V66.mitStatus(basis, { art: "aktiv" }), basis);
});

test("3.3 V76: bei «Verletzt» (mit oder ohne Sportarten) wird kein Krafttraining geplant", () => {
  const verf = (d) => ({ min: 90, sport: ["schwimm"], quelle: "status", id: null, status: "verletzt", statusSport: ["schwimm"] });
  const w = wocheMit({ 1: ["schwimm_locker"] });
  const r = V76.einplanen(w, E({}), { verf });
  assert.ok(kraftTag(r) < 0, "kein Krafttag");
  const r2 = V76.einplanen(w, E({}), { verf: (d) => ({ min: 90, sport: null, quelle: "standard", id: null }) });
  assert.ok(kraftTag(r2) >= 0, "Gegenprobe: ohne Status wird Kraft geplant");
});

/* ---------- 3.4 Nach dem Ironman (nach-ironman-1.0) und 3.5 Rennwoche (rennwoche-haeufigkeit-1.0) ---------- */
const IM = [{ date: "2027-06-20", name: "Ironman Test", short: "IM Test", prio: "A", klasse: "lang" }];
const H70 = [{ date: "2027-06-20", name: "Ironman 70.3 Test", short: "70.3 Test", prio: "A", klasse: "halb" }];
const nachWoche = (mo, ren, H, phase) => V64.woche({ woche: mo, phase: phase || "Grundlage", erholung: true, stunden: H || 4, modell: "polarisiert", rennen: ren, nachRennen: V64.nachRennen(ren, mo), heute: "2027-06-01" });
const alle = (w) => w.tage.flatMap((t) => t.einheiten);
const HART = (e) => ["schluessel", "lang", "koppel", "test"].includes(e.art) || /_(vo2|css|schwelle|tempo|int|lang|koppel|rt|test)/.test(String(e.id || ""));

test("3.4 nachRennen kennt Klasse und Tag des Rennens", () => {
  const a = V64.nachRennen(IM, "2027-06-21"), b = V64.nachRennen(IM, "2027-06-28"), c = V64.nachRennen(H70, "2027-06-21");
  assert.equal(a.klasse, "lang"); assert.equal(a.datum, "2027-06-20"); assert.equal(a.stufe, "frei");
  assert.equal(b.stufe, "leicht"); assert.equal(b.klasse, "lang");
  assert.equal(c.klasse, "halb");
});

test("3.4 Woche 1 nach einem Ironman: Mo und Di (Tag 1 und 2) ohne Rad/Lauf, nie Laufen, höchstens 60 min Rad und 45 min Schwimmen locker; der Kurs bleibt", () => {
  for (const H of [3, 4, 6, 9, 12]) {
    const w = nachWoche("2027-06-21", IM, H);
    for (const t of w.tage) for (const e of t.einheiten) {
      assert.notEqual(e.sport, "lauf", `H ${H}: kein Laufen in Woche 1 (${e.id})`);
      if (e.id === "schwimm_kurs") continue;
      assert.ok(!HART(e), `H ${H}: nichts Hartes (${e.id})`);
      assert.ok(e.dauer <= (e.sport === "rad" ? 60 : 45), `H ${H}: ${e.id} ${e.dauer} min zu lang`);
    }
    for (const i of [0, 1]) assert.ok(w.tage[i].einheiten.every((e) => e.id === "schwimm_kurs"), `H ${H}: Tag ${i + 1} ganz frei (ausser Kurs)`);
    assert.ok(w.hinweise.some((h) => h.includes("nach-ironman-1.0")), "Hinweis mit Kennung");
  }
});

test("3.4 Woche 2 nach einem Ironman: nichts Hartes, keine lange Einheit über 120 min Rad / 45 min Lauf, kein Koppellauf, kein Stufentest", () => {
  for (const H of [3, 4, 6, 9, 12]) {
    const test = { date: "2027-06-30", kind: "stufentest", sport: "rad" };
    const w = V64.woche({ woche: "2027-06-28", phase: "Grundlage", erholung: true, stunden: H, modell: "polarisiert", rennen: IM, nachRennen: V64.nachRennen(IM, "2027-06-28"), heute: "2027-06-01", tests: [test] });
    for (const e of alle(w)) {
      if (e.id === "schwimm_kurs") continue;
      assert.ok(!HART(e), `H ${H}: nichts Hartes (${e.id})`);
      assert.ok(e.sport !== "lauf" || e.dauer <= 45, `H ${H}: Lauf ${e.dauer} min`);
      assert.ok(e.art !== "lang", `H ${H}: keine lange Einheit (${e.id})`);
      assert.ok(e.sport !== "rad" || e.dauer <= 120, `H ${H}: Rad ${e.dauer} min`);
    }
    assert.ok(!alle(w).some((e) => e.art === "test" || e.id === "lauf_koppel"), "kein Test, kein Koppellauf");
  }
});

test("3.4 nach einem 70.3 gilt weiter die lockere Woche von nach-rennen-1.0 (kein Wochenverbot für Laufen)", () => {
  const w = nachWoche("2027-06-21", H70, 6);
  assert.ok(!w.hinweise.some((h) => h.includes("nach-ironman-1.0")), "nach-ironman-1.0 nur nach der Langdistanz");
});

test("3.4 Kraft: in Woche 1 nach der Langdistanz keine Kraft (opt.keinKraft), in Woche 2 darf sie wieder", () => {
  const w = wocheMit({ 2: ["rad_locker"] });
  const r = V76.einplanen(w, E({}), { keinKraft: "Woche nach IM Test" });
  assert.equal(kraftTag(r), -1, "keine Kraft");
  assert.equal(r.kraft.status, "weg");
  assert.ok(r.hinweise.some((h) => h.includes("nach-ironman-1.0")));
  assert.ok(kraftTag(V76.einplanen(w, E({}), {})) >= 0, "ohne Sperre geplant");
});

test("3.5 anzahl: rennnah (Taper/Rennwoche) Schwimmen 2 Mal, ab 5 h 3 Mal; sonst wie bisher", () => {
  assert.deepEqual(V64.anzahl(3, true), { schwimm: 2, rad: 2, lauf: 2 });
  assert.deepEqual(V64.anzahl(5, true), { schwimm: 3, rad: 2, lauf: 2 });
  assert.deepEqual(V64.anzahl(6), { schwimm: 1, rad: 2, lauf: 2 });
  assert.deepEqual(V64.anzahl(9), { schwimm: 2, rad: 3, lauf: 3 });
});

test("3.5 Rennwoche Ironman: Schwimmen mindestens 2 Mal, das letzte am Vortag (kurz, 15 min), Aktivierung bleibt; nichts am Renntag und davor frei", () => {
  for (const H of [3.2, 5, 6.5, 9]) {
    const w = V64.woche({ woche: "2027-06-14", phase: "Taper", stunden: H, modell: "polarisiert", rennen: IM, heute: "2027-06-01" });
    const sw = w.tage.map((t, i) => t.einheiten.some((e) => e.sport === "schwimm") ? i : -1).filter((i) => i >= 0);
    assert.ok(sw.length >= 2, `H ${H}: Schwimmen ${sw.length} Mal`);
    const vor = w.tage[5].einheiten;
    assert.ok(vor.some((e) => e.id === "aktivierung") && vor.some((e) => e.id === "schwimm_locker" && e.dauer <= 15), `H ${H}: Vortag Aktivierung + kurzes Schwimmen`);
    assert.equal(w.tage[6].einheiten.length, 0, "Renntag ohne Plan-Einheit");
    assert.equal(alle(w).filter((e) => e.sport === "rad" || e.sport === "lauf").length <= 4, true, "Rad und Lauf nicht mehr als vier");
  }
});

test("3.5 Streutest: 200 Zufallswochen in Taper/Rennwoche – vor dem Rennen noch Schwimmen (A-Rennen ab Mittwoch, jedes Rennen am Wochenende), Vortag nie hart", () => {
  let r = 1; const rnd = () => (r = (r * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let i = 0; i < 200; i++) {
    const H = 3 + Math.floor(rnd() * 12), tag = Math.floor(rnd() * 7), klasse = rnd() < 0.5 ? "lang" : "halb", prio = rnd() < 0.8 ? "A" : "B";
    const dat = V64.addDays("2027-06-14", tag), ren = [{ date: dat, name: "Rennen " + klasse, prio, klasse }];
    const w = V64.woche({ woche: "2027-06-14", phase: "Taper", stunden: H, modell: "polarisiert", rennen: ren, heute: "2027-06-01" });
    const vorher = w.tage.slice(0, tag).flatMap((t) => t.einheiten);
    if (tag >= 5 || (prio === "A" && tag >= 2)) assert.ok(vorher.some((e) => e.sport === "schwimm"), `Fall ${i}: Schwimmen vor dem Rennen (H ${H}, Renntag ${tag}, ${prio})`);
    if (tag >= 1) assert.ok(!w.tage[tag - 1].einheiten.some((e) => HART(e)), `Fall ${i}: Vortag nicht hart`);
  }
});

test("3.4 ganze Seite (Simulator): Ironman als A-Rennen, Kraft automatisch – Woche 1 danach ohne Kraft und Laufen, Woche 2 nichts Hartes; Kraft kommt danach wieder", async () => {
  const S = require("./sim/plan-szenarien.cjs"), P = require("./sim/plan-regeln.cjs");
  const sim = S.simMit([S.rennen(8, "A", "lang", "Ironman Sim")]);
  await S.kraftAuto90(sim);
  const W = P.wochenListe(sim, S.START, 13);
  const e1 = W[9].tage.flatMap((t) => t.E), e2 = W[10].tage.flatMap((t) => t.E), e3 = W.slice(11).flatMap((w) => w.tage.flatMap((t) => t.E));
  assert.ok(W[8].tage.some((t) => t.rennen), "Rennwoche an der erwarteten Stelle");
  assert.ok(!e1.some((e) => e.sport === "kraft"), "Woche 1: keine Kraft");
  assert.ok(!e1.some((e) => e.sport === "lauf"), "Woche 1: kein Laufen");
  assert.ok(e1.every((e) => e.sport === "schwimm" || e.dauer <= 60), "Woche 1: Rad höchstens 60 min");
  assert.ok(!e2.some((e) => /Tempo|Koppel|Lange|Langer/.test(e.titel || "")), "Woche 2: nichts Hartes, nichts Langes");
  assert.ok(e3.some((e) => e.sport === "kraft"), "danach wieder Kraft");
});

/* ---------- 3.6 Andere Sportarten nach Last (andere-last-1.0) ---------- */
const V83 = require("../js/v83.js");
const A36 = (sp, tss, min, plan, hart) => ({ id: "x", date: "2027-01-05", sport: sp, tss, dur_s: min * 60, hart: hart ?? null, plan: plan || null });

test("3.6 V83.haerter zählt Skitour, Wandern und andere nach Last: ab 120, oder ab 3 h mit Last ab 80; Schwimmen und Kraft nicht", () => {
  assert.equal(V83.haerter(A36("ski", 260, 270)).urteil, "haerter", "Skitour 4:30 h, Last 260 (nicht geplant)");
  assert.match(V83.haerter(A36("ski", 260, 270)).grund, /Skitour 4:30 h mit Last ≈ 260 \(nicht geplant\)/);
  assert.equal(V83.haerter(A36("ski", 260, 270)).nach, "einer langen Skitour");
  assert.equal(V83.haerter(A36("wandern", 90, 200)).urteil, "haerter", "3:20 h, Last 90");
  assert.equal(V83.haerter(A36("wandern", 70, 200)).urteil, "wie geplant", "3:20 h, aber Last nur 70");
  assert.equal(V83.haerter(A36("ski", 100, 150)).urteil, "wie geplant", "2:30 h, Last 100: darunter");
  assert.equal(V83.haerter(A36("andere", 130, 60)).nach, "einer harten Einheit", "kurz, aber hart: nicht «lang»");
  assert.equal(V83.haerter(A36("schwimm", 300, 120)).urteil, "wie geplant", "Schwimmen schont die Beine");
  assert.equal(V83.haerter(A36("kraft", 300, 120)).urteil, "wie geplant", "Kraft zählt anderswo (kraft-last-1.0)");
  assert.equal(V83.haerter({ date: "2027-01-05", sport: "ski", tss: null, dur_s: 16200 }).urteil, "wie geplant", "ohne Last kein Urteil");
});

test("3.6 mit geplanter Skitour gilt wie an Land: 1,3 × geplant und mindestens 15 mehr", () => {
  const P = { titel: "Skitour", tl: 200, stufe: "locker" };
  assert.equal(V83.haerter(A36("ski", 300, 270, P)).urteil, "haerter");
  assert.match(V83.haerter(A36("ski", 300, 270, P)).grund, /«Skitour» \(4:30 h\) mit Last ≈ 300 gemacht, geplant ≈ 200/);
  assert.equal(V83.haerter(A36("ski", 240, 270, P)).urteil, "wie geplant", "1,2 ×");
});

test("3.6 Coach: ungeplante lange Skitour gestern → «Morgen locker?» für die harte Einheit heute (locker oder verschieben), mit Grund; kein Vorschlag bei kurzer Tour", () => {
  const MOx = "2026-11-16", MIx = "2026-11-18", DOx = "2026-11-19";
  const w = V66.meinPlan(V64.woche({ woche: MOx, phase: "Grundlage", stunden: 9, modell: "polarisiert" }), null, {});
  const t = (d) => w.tage.find((x) => x.date === d);
  const tage = w.tage.map((x) => ({ date: x.date, mo: MOx, einheiten: x.einheiten, plan: x.einheiten, gesperrt: !!x.gesperrt, rennen: !!x.rennen, vorbei: x.date < DOx, verf: null, ampel: x.ampel || null, ctx: {}, erledigt: [] }));
  const lage = (akt) => ({ heute: DOx, tage, days: [], ampelHeute: null, aktivitaeten: akt, entscheide: [], befinden: [] });
  const skitour = { id: "s1", date: MIx, sport: "ski", tss: 260, dur_s: 16200, hart: null, plan: null };
  assert.ok(t(DOx).einheiten.some((e) => V83.hart(e) && (e.sport === "rad" || e.sport === "lauf")), "am Do steht eine harte Einheit an Land");
  const r = V83.pruefen(lage([skitour])), p = r.vorschlaege.find((x) => x.anlass === "last");
  assert.ok(p && p.date === DOx, JSON.stringify(r.vorschlaege.map((x) => x.anlass)));
  assert.match(p.titel, /nach einer langen Skitour/);
  assert.match(p.grund[0], /^Gestern: Skitour 4:30 h mit Last ≈ 260 \(nicht geplant\) – am Tag danach keine harte Einheit an Land/);
  assert.ok(p.optionen.length >= 1 && p.optionen.every((o) => o.aktionen.length && o.rueck.length), "jede Option mit Rückweg");
  assert.equal(V83.pruefen(lage([Object.assign({}, skitour, { tss: 70, dur_s: 5400 })])).vorschlaege.filter((x) => x.anlass === "last").length, 0, "kurze Tour: nichts");
  assert.equal(V83.pruefen(lage([Object.assign({}, skitour, { sport: "schwimm" })])).vorschlaege.filter((x) => x.anlass === "last").length, 0, "Schwimmen: nichts");
  assert.match(r.geprueft.join(" "), /1 Einheit von gestern und heute gegen den Plan/);
});

test("3.5 Plan «nur Rad und Laufen»: in der Rennwoche kein zusätzliches Schwimmen (Verfügbarkeit ohne Schwimmen); mit Schwimmen bleibt es", () => {
  const w = V64.woche({ woche: "2027-06-14", phase: "Taper", stunden: 6.5, modell: "polarisiert", rennen: IM, heute: "2027-06-01" });
  const T = w.tage.map((t) => Object.assign({}, t, { rennen: t.rennen ? { prio: "A" } : undefined }));
  const schwimm = (r) => r.tage.flatMap((t) => t.einheiten).filter((e) => e.sport === "schwimm" && e.id !== "schwimm_kurs");
  const ohne = V66.verteilen(T, () => ({ min: 300, sport: ["rad", "lauf"] }), {});
  assert.equal(schwimm(ohne).length, 0, "ohne Schwimmen verfügbar");
  assert.ok(ohne.protokoll.weg.some((x) => x.grund === "Schwimmen nicht verfügbar"), "als weggefallen gemeldet");
  const mit = V66.verteilen(T, () => ({ min: 300, sport: ["rad", "lauf", "schwimm"] }), {});
  assert.ok(schwimm(mit).length >= 2, "mit Schwimmen mindestens zwei");
});
