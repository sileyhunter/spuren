/* V9.99.144 (Silas 23.12.2026: «kannst du weitere Szenarien testen und schauen, wie die Seite reagiert bei Langlauf, Wandern, Skitouren oder sonst Szenarien auf die Trainings während der Woche?»): Touren, geplant und
   spontan. Befunde mit erfundenen Daten: Nach 4 h spontaner Skitour wollte der Coach die lange Ausfahrt verlängern (die Tour zählte nicht); nach einem spontanen Traillauf von 3 h blieb VO2max am nächsten Tag ohne Frage
   stehen; 2 h Langlauf sperrten auch den Vortag, darum standen zwei harte Einheiten am selben Tag; eine Tour am freien Montag gab sieben Trainingstage. Alles erfunden. */
"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), { spawnSync } = require("node:child_process");
const V66 = require("../js/v66.js"), V77 = require("../js/v77.js"), V83 = require("../js/v83.js"), S = require("./sim/touren.cjs"), { M, T } = S, R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const J = (x) => JSON.parse(JSON.stringify(x)), EH = (id, dauer, x) => Object.assign(V66.einheit({ vorlage: id, dauer, quelle: "vorschlag" }, { phase: "Aufbau", css_s: 120 }), x || {}), ids = (L) => L.map((e) => e.id + e.dauer), H = (h) => h * 60;
const anlass = (C, a) => C.vorschlaege.filter((v) => v.anlass === a);

test("tour-nachbarn-1.0: der Tag nach einer Tour ist ab 2 h geschützt, der Tag davor erst ab 3 h; hart immer beide", () => {
  const D = (dauer, x) => Object.assign({ art: "draussen", dauer }, x);
  assert.deepEqual([90, 120, 179, 180].map((m) => [V66.draussenBindet(D(m)), V66.draussenVortag(D(m))]), [[false, false], [true, false], [true, false], [true, true]]);
  assert.equal(V66.draussenVortag(D(90, { hart_draussen: true })), true); assert.equal(V66.draussenVortag({ art: "lang", dauer: 200 }), false); assert.equal(V66.draussenVortag(null), false);
  assert.match(R("js/v77-ui.js"), /TOUR_VORTAG[\s\S]{0,260}Am Tag danach keine harte/);
});
test("touren-bilanz-1.0: Skitour und Wandern zählen zum Rad, Langlauf zuerst zum fehlenden Laufen; wie geplant gemacht ist ausgeglichen; Piste und Gehen zählen nicht; ganz ruhige Zusatzminuten höchstens halb", () => {
  const tour = (id, min) => V66.einheit({ vorlage: id, dauer: min, zone: "z2", quelle: "eigen" }, {}), B = (plan, ist) => V83.bilanz([{ date: T[0], plan, ist }]);
  assert.deepEqual(["Skitouren", "Langl. Freistil", "Langlauf", "Skifahren", "Snowboard", ""].map((typ) => V83.tourArt({ sport: "ski", typ })), ["skitour", "langlauf", "langlauf", "piste", "piste", "skitour"]);
  assert.deepEqual([V83.tourArt({ sport: "wandern", typ: "Wandern" }), V83.tourArt({ sport: "wandern", typ: "Gehen" }), V83.tourArt({ sport: "rad" }), V83.tourArt(null)], ["wandern", null, null, null]);
  const a = B([EH("rad_locker", 45)], [{ sport: "ski", typ: "Skitouren", min: H(4), tss: 220 }]); assert.deepEqual([a.plan.rad, a.ist.rad], [45, 240]); assert.deepEqual([a.lang.rad.min, a.lang.rad.art, a.lang.rad.dauer], [180, "skitour", 240]);
  const w = B([tour("wandern", H(4))], [{ sport: "wandern", typ: "Wandern", min: H(4), tss: 100 }]); assert.deepEqual([w.plan.rad, w.ist.rad], [240, 240], "geplant und ruhig gemacht: nichts fehlt"); assert.equal(w.lang.rad, undefined);
  assert.equal(B([], [{ sport: "wandern", typ: "Wandern", min: H(4), tss: 60 }]).ist.rad, 120);
  const l = B([EH("lauf_locker", 60)], [{ sport: "ski", typ: "Langl. Freistil", min: H(2), tss: 120 }]); assert.deepEqual([l.ist.lauf, l.ist.rad], [60, 60]);
  const lw = B([tour("langlauf", H(2))], []); assert.deepEqual([lw.plan.rad, lw.plan.lauf || 0], [120, 0], "geplanter Langlauf fiel aus: fehlt beim Rad");
  assert.deepEqual(B([], [{ sport: "ski", typ: "Skifahren", min: 300, tss: 120 }, { sport: "wandern", typ: "Gehen", min: 60 }]).ist, {}); assert.deepEqual(V83.bilanz(null), { plan: {}, ist: {}, lang: {}, tl: { plan: 0, ist: 0, je: { plan: {}, ist: {} } } });
});
test("Seite: 4 h Skitour statt 45 min Rad am Mittwoch – der Coach verlängert nichts mehr, fragt wegen VO2max am Donnerstag und bietet für die lange Ausfahrt «kürzen» oder «locker» an; angenommen kommt die Frage nicht wieder", async () => {
  const s = await S.seite(); await s.tage(M, 2); await S.tour(s, 2, "skitour", H(4), true); S.morgen(s, T[3]); let C = S.coach(s);
  assert.equal(anlass(C, "umfang").length, 0, JSON.stringify(C.vorschlaege.map((v) => v.titel))); assert.match(anlass(C, "last")[0].titel, /nach einer langen Skitour/);
  const u = anlass(C, "ueberschuss")[0]; assert.match(u.titel, /Lange Ausfahrt.*kürzen oder locker/); assert.deepEqual(J(u.optionen.map((o) => o.art)), ["kuerzen", "locker"]); assert.match(u.grund.join(" "), /mit der Skitour vom Mi/);
  assert.equal(await s.win.V83UI.annehmen(u.id, 1), null); s.S.neu(); assert.deepEqual(J(ids(S.plan(s, T[5]))), ["rad_locker90"]); assert.equal(anlass(S.coach(s), "ueberschuss").length, 0);
});
test("Seite: eine kurze Tour an Stelle anderer Minuten ist kein Überschuss (2 h Skitour statt Lauf und Schwimmkurs); 90 min Traillauf bremsen nur das Laufen", async () => {
  const s = await S.seite(); await s.tage(M, 1); await S.tour(s, 1, "skitour", H(2), true); S.morgen(s, T[2]); let C = S.coach(s); assert.deepEqual(J(C.vorschlaege.filter((v) => v.anlass !== "gang").map((v) => v.titel)), []);
  const t = await S.seite(); await t.tage(M, 2); await S.tour(t, 2, "trail", 90, true); S.morgen(t, T[3]); C = S.coach(t); assert.equal(anlass(C, "umfang").length, 0, "die Ausfahrt wird nicht länger, nur weil das Rad ausfiel");
  const u = anlass(C, "ueberschuss")[0]; assert.match(u.titel, /Langer Lauf/); assert.deepEqual(J(u.optionen.map((o) => o.art)), ["locker", "kuerzen"], "beim Laufen steht locker zuerst");
});
test("ungeplant-lang-1.0: ein langer Traillauf oder eine lange Ausfahrt ohne Plan schützt den nächsten Tag; Übliches nicht; Langlauf heisst Langlauf", async () => {
  const f = (a) => V83.haerter(Object.assign({ plan: null }, a)), l = f({ sport: "lauf", typ: "Trailrunning", tss: 110, dur_s: 7200 });
  assert.equal(l.urteil, "haerter"); assert.equal(l.nach, "einem langen Traillauf"); assert.match(l.grund, /Traillauf 2:00 h/); assert.equal(f({ sport: "rad", tss: 130, dur_s: 9000 }).nach, "einer langen Ausfahrt");
  assert.equal(f({ sport: "rad", tss: 90, dur_s: 7200 }).urteil, "wie geplant"); assert.equal(f({ sport: "lauf", tss: 80, dur_s: 5400 }).urteil, "wie geplant"); assert.equal(f({ sport: "rad", tss: 150, dur_s: 10800, plan: { tl: 150, titel: "Lange Ausfahrt", stufe: "locker" } }).urteil, "wie geplant");
  assert.equal(f({ sport: "ski", typ: "Langl. Freistil", tss: 150, dur_s: 9000 }).nach, "einem langen Langlauf"); assert.equal(f({ sport: "ski", typ: "Skitouren", tss: 150, dur_s: 9000 }).nach, "einer langen Skitour");
  const s = await S.seite(); await S.tour(s, 0, "trail", H(3), false); S.morgen(s, T[1]); assert.match(anlass(S.coach(s), "last")[0].titel, /VO2max.*nach einem langen Traillauf/);
});
test("tour-ausgefallen-1.0: eine abgesagte Tour, die Rad-Stunden ersetzt hatte, ergibt eine Frage nach einer längeren Rad-Einheit; annehmen setzt sie ein, der Eintrag gilt auch in Python; reicht die Zeit nicht, bleibt es beim Hinweis", async () => {
  const s = await S.seite(); assert.equal(await S.planen(s, [S.eintrag(s, T[2], "skitour", H(4))]), null); await s.tage(M, 2); await s.tage(T[2], 1, { ausfuehren: () => [{ sport: "rad", min: 90, tss: 70 }] }); S.morgen(s, T[3]);
  const v = anlass(S.coach(s), "ausgefallen").find((x) => /Skitour/.test(x.titel)); assert.ok(v, S.text(s)); assert.match(v.titel, /Gestern ausgefallen: «Skitour[^»]*» 4h.*«Grundlage»/); assert.ok(V83.ARTEN.includes(v.optionen[0].art));
  assert.equal(await s.win.V83UI.annehmen(v.id, 0), null); s.S.neu(); assert.ok(T.slice(3).some((d) => S.plan(s, d).some((e) => e.sport === "rad" && e.dauer >= 90)), S.text(s));
  const E = s.S.inbox.data.tagescoach.slice(-1)[0], py = spawnSync("python3", ["-I", "-c", "import sys,json;sys.path.insert(0,sys.argv[1]);import tagescoach;print(tagescoach.pruefen(json.load(sys.stdin)))", path.join(__dirname, "..", "tools")], { input: JSON.stringify(E), encoding: "utf8" });
  assert.equal(py.stdout.trim(), "None", py.stdout + py.stderr);
  const n = await S.seite(); await S.planen(n, [S.eintrag(n, T[5], "skitour", H(4))]); await n.tage(M, 5); await n.tage(T[5], 1, { ausfuehren: () => [] }); S.morgen(n, T[6]); const C = S.coach(n);
  assert.ok(!C.vorschlaege.some((x) => /Skitour/.test(x.titel))); assert.match(C.hinweise.join(" "), /Skitour.*der Plan bleibt/);
});
const w0 = () => [[], ["lauf_vo2_5x3", 50], ["rad_locker", 60], ["rad_vo2_4x5", 60], ["lauf_locker", 60], ["rad_lang", 200], ["lauf_lang", 90]].map((x, i) => ({ date: T[i], ruhetag: !x.length, einheiten: x.length ? [EH(...x)] : [] }));
const TOUR = (min, art) => Object.assign(V66.einheit({ vorlage: art || "skitour", dauer: min, zone: "z2", quelle: "eigen" }, {}), { aktivitaet: true }), zeiten = T.map((date) => ({ date, min: 240 })), W = (f) => { const t = w0(); f(t); return { tage: t, hinweise: [] }; };
test("freier-tag-1.0: gehört dein freier Tag einer Tour, wird ein anderer frei – Lockeres an Land entfällt, Schwimmen zieht um; Eigenes und Hartes bleiben; sonst ändert sich nichts", () => {
  const f = (w) => V77.nachTouren({ tage: w0() }, w, zeiten, {}), a = f(W((t) => { t[0].einheiten = [TOUR(180)]; })); assert.deepEqual(a.tage[2].einheiten, []); assert.equal(a.tage[2].ruhetag, true); assert.match(a.hinweise.join(" "), /Mi frei: dein freier Tag gehört der Tour am Mo/);
  const b = f(W((t) => { t[0].einheiten = [TOUR(180)]; t[2].einheiten = [EH("schwimm_css_200", 40)]; t[4].einheiten = [EH("lauf_locker", 60), EH("schwimm_locker", 40)]; })); assert.equal(b.tage[2].einheiten.length, 0); assert.ok(b.tage.some((t, i) => i !== 2 && t.einheiten.some((e) => e.id === "schwimm_css_200")), "die Schwimmeinheit bleibt in der Woche");
  const c = f(W((t) => { t[0].einheiten = [TOUR(180)]; t[2].einheiten = [EH("rad_locker", 60, { quelle: "eigen" })]; t[4].einheiten = [EH("lauf_locker", 60, { gesperrt: true })]; })); assert.equal(c.touren, undefined, "nichts Bewegliches: die Woche bleibt");
  const d = W((t) => { t[5].einheiten = [TOUR(180)]; }); assert.equal(f(d), d, "Tour an einem Trainingstag"); const g = W(() => {}); assert.equal(f(g), g);
});
test("touren-woche-1.0: nie zwei harte an Land am selben Tag, neben einer Tour ab 5 h nichts Langes, kein zweiter Lauf neben dem langen, wenn die Touren die Stunden bringen; feste Tage und Eigenes bleiben; zweimal ändert nichts mehr", () => {
  const f = (w) => V77.nachTouren({ tage: w0() }, w, zeiten, {}), a = f(W((t) => { t[1].einheiten = []; t[3].einheiten = [EH("lauf_vo2_5x3", 50), EH("rad_vo2_4x5", 60)]; t[2].einheiten = [TOUR(120)]; })); assert.deepEqual(ids(a.tage[3].einheiten), ["lauf_locker50", "rad_vo2_4x560"]);
  const b = f(W((t) => { t[6].einheiten = [TOUR(300)]; })); assert.deepEqual(ids(b.tage[5].einheiten), ["rad_locker90"]); const c = f(W((t) => { t[5].einheiten = [TOUR(300)]; })); assert.deepEqual(ids(c.tage[6].einheiten), ["lauf_locker60"]);
  assert.equal(f(W((t) => { t[6].einheiten = [TOUR(240)]; })).touren, undefined, "4 h: die lange Ausfahrt davor bleibt");
  const fest = f(W((t) => { t[6].einheiten = [TOUR(300)]; t[5].fest = true; })); assert.equal(fest.touren, undefined); const eigen = f(W((t) => { t[6].einheiten = [TOUR(300)]; t[5].einheiten = [EH("rad_lang", 200, { quelle: "eigen" })]; })); assert.equal(eigen.touren, undefined);
  const z = f(W((t) => { t[5].einheiten = [TOUR(300)]; t[2].einheiten = [TOUR(300)]; t[4].einheiten = [EH("lauf_lang", 75), EH("lauf_locker", 45)]; t[6].einheiten = []; })); assert.ok(z.tage[4].einheiten.filter((e) => e.sport === "lauf").length === 1, JSON.stringify(ids(z.tage[4].einheiten)));
  assert.equal(f({ tage: b.tage, hinweise: [] }).touren, undefined);
});
test("Seite: 2 h Langlauf oder Skitour unter der Woche – beide harten Einheiten bleiben an getrennten, nicht benachbarten Tagen, die lange Ausfahrt bleibt", async () => {
  for (const [i, art] of [[2, "langlauf"], [2, "skitour"], [4, "wandern"], [1, "langlauf"]]) {
    const s = await S.seite(); assert.equal(await S.planen(s, [S.eintrag(s, T[i], art, 120)]), null); const L = T.map((d) => S.plan(s, d)), h = L.map((X) => X.filter((e) => V66.hart(e) && (e.sport === "rad" || e.sport === "lauf")).length), was = `${art} ${i}: ${S.text(s)}`;
    assert.equal(h.reduce((a, b) => a + b), 2, was); assert.ok(h.every((x, k) => x <= 1 && !(x && h[k + 1])), was); assert.ok(L.flat().some((e) => e.id === "rad_lang" && e.dauer >= 120), was);
  }
});
test("Seite: Skitour am freien Montag – die Woche behält einen freien Tag, gespeichert wie im Vorschlag", async () => {
  const s = await S.seite(); assert.equal(await S.planen(s, [S.eintrag(s, M, "skitour", 180)]), null); assert.ok(T.some((d) => !S.plan(s, d).length), S.text(s)); assert.match(R("js/v66.js"), /ctx\.nachTouren\(/); assert.match(R("js/v66-ui.js"), /nachTouren: K\.nachTouren/);
});
test("Zufall: 40 Wochen mit ein bis drei Touren und 25 Wochen mitten drin mit spontanen Touren und angenommenen Vorschlägen verletzen keine Regel (mehr: node tools/touren_szenarien.cjs)", async () => {
  const A = await S.geplant(40, 7), B = await S.mitten(25, 3); assert.ok(B.vorschlaege >= 10); delete B.vorschlaege;
  for (const X of [A, B]) for (const k of S.FEHLER) assert.equal((X[k] || []).length, 0, `${k}: ${(X[k] || [])[0]}`);
  assert.ok((A["kein freier Tag"] || []).length <= 4 && (A["zwei harte Tage hintereinander"] || []).length <= 8, JSON.stringify(Object.entries(A).map(([k, v]) => [k, v.length])));
});
test("Doku und Versionen", () => {
  for (const [v, x] of [[V66.VERSIONS.tourNachbarn, "tour-nachbarn-1.0"], [V77.VERSIONS.touren, "touren-woche-1.0"], [V77.VERSIONS.freierTag, "freier-tag-1.0"], [V83.VERSIONS.touren, "touren-bilanz-1.0"], [V83.VERSIONS.tourAus, "tour-ausgefallen-1.0"], [V83.VERSIONS.ungeplant, "ungeplant-lang-1.0"]]) {
    assert.equal(v, x); for (const f of ["CHANGELOG.md", "docs/anleitung/plan.md"]) assert.ok(R(f).includes(x), `${f}: ${x}`);
  }
  assert.match(R("js/wissen.js"), /touren-woche-1\.0/); assert.match(R("js/wissen.js"), /touren-bilanz-1\.0/);
});
