/* V9.99.148 zwift-ersetzt-1.0 (Silas 23.12.2026: Garmin hatte 3 Serien, in Zwift fuhr er 2; auf Strava stand «IN · » im Titel). Intervals.icu ist hier eine Attrappe, alles erfunden.
   Aufruf: node --test tests/test_zwift_ersetzt.cjs */
"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), vm = require("node:vm"), fs = require("node:fs"), path = require("node:path");
const { simulator } = require("./sim/lauf.cjs"), { addDays } = require("./sim/athlet.cjs");
const V66 = require("../js/v66.js"), R = (p) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const START = "2026-11-16", W3 = addDays(START, 14), warte = (ms) => new Promise((r) => setTimeout(r, ms));
/** Seite mit eingerichtetem Zwift-Zugang; EV = Kalender der Attrappe (external_id → Eintrag, Upsert wie Intervals.icu). */
async function seite(auto) {
  const sim = simulator({ start: START }); await sim.tage(START, 14); const h = addDays(W3, 2); sim.S.tag(h, "07:00");
  const EV = new Map(), P = []; sim.win.setTimeout = setTimeout; sim.win.clearTimeout = clearTimeout; sim.win.fetch = async (url, o) => { assert.match(url, /events\/bulk\?upsert=true$/); const L = JSON.parse(o.body); P.push(L); for (const x of L) EV.set(x.external_id, x); return { ok: true, status: 200 }; };
  sim.win.btoa = (s) => Buffer.from(s).toString("base64"); sim.win.localStorage.setItem("in-zwift", JSON.stringify({ key: "attrappe", ftp: 250, auto }));
  const U = sim.win.V66UI; U.ZWIFT_WARTEN_MS = 5;
  const rad = (d) => sim.plan(d).plan.filter((e) => e.sport === "rad"), am = (d) => [...EV.values()].filter((x) => x.start_date_local === d + "T00:00:00");
  return { sim, U, h, EV, P, rad, am };
}
const anders = (e) => Math.round((e.dauer + 30) / 5) * 5;
const minuten = (x) => x.description.split("\n").reduce((s, z, i, L) => { const m = /^- (?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?/.exec(z); if (!m || !/^- \d/.test(z)) return s; let k = 1; for (let j = i; j >= 0; j--) { const q = /^Intervalle (\d+)x/.exec(L[j]); if (q) { k = +q[1]; break; } if (!L[j]) break; } return s + k * ((+m[1] || 0) * 60 + (+m[2] || 0) + (+m[3] || 0) / 60); }, 0);

test("Dauer heute geändert: Zwift bekommt die neue Fassung sofort, nicht erst beim nächsten Laden; ein Eintrag, nichts doppelt", async () => {
  const { sim, U, h, rad, am } = await seite(true); const e = rad(h)[0]; assert.ok(e, "Rad am Mittwoch"); await U.zwiftAuto(); assert.equal(am(h).length, 1); const vorher = am(h)[0]; assert.ok(Math.abs(minuten(vorher) - e.dauer) < 1);
  assert.equal(await U.aendern(W3, { art: "dauer", date: h, uid: e.uid, dauer: anders(e) }), null); await warte(400);
  const n = rad(h)[0]; assert.equal(n.dauer, anders(e)); assert.equal(am(h).length, 1, JSON.stringify(am(h).map((x) => x.external_id))); assert.ok(Math.abs(minuten(am(h)[0]) - n.dauer) < 1, `${minuten(am(h)[0])} statt ${n.dauer}`);
});
test("andere Einheit am selben Tag: sie übernimmt den Eintrag der alten; verschobene Einheiten behalten ihren; gelöscht wird nie", async () => {
  const { sim, U, h, rad, am, EV, P } = await seite(true); await U.zwiftAuto(); const e = rad(h)[0], k = am(h)[0].external_id;
  assert.equal(await U.aendern(W3, { art: "entfernen", date: h, uid: e.uid }), null); assert.equal(await U.aendern(W3, { art: "hinzufuegen", date: h, einheit: { vorlage: "rad_tempo", dauer: 75, quelle: "eigen" } }), null); await warte(400);
  const n = rad(h); assert.ok(n.some((x) => x.id === "rad_tempo"), JSON.stringify(n.map((x) => x.id))); assert.notEqual(n.find((x) => x.id === "rad_tempo").uid, e.uid);
  const L = am(h); assert.equal(L.length, n.length, JSON.stringify(L.map((x) => [x.external_id, x.name]))); assert.ok(L.some((x) => x.external_id === k && /Tempo/.test(x.name)), "gleiche Kennung, neue Einheit");
  const vor = P.length; await U.zwiftAuto(); assert.equal(P.length, vor, "unverändert: nichts noch einmal");
  assert.ok(!/DELETE|bulk-delete/.test(R("js/v66-ui.js")), "bei Intervals.icu wird nichts gelöscht");
});
test("«automatisch senden» aus: geht der Tag neu an Garmin, bekommt Zwift eine schon gesendete Einheit in derselben Fassung; nie gesendete bleiben weg", async () => {
  const { sim, U, h, rad, am, P } = await seite(false); await U.zwiftAuto(); assert.equal(P.length, 0); const e = rad(h)[0];
  assert.equal(await U.einheitSenden(h, e.uid, "heute"), null); assert.equal(P.length, 0, "nie von Hand gesendet");
  const r = await U.zwiftSchnell(e, h); assert.equal(r.ok, true, r.text); assert.equal(am(h).length, 1);
  assert.equal(await U.aendern(W3, { art: "dauer", date: h, uid: e.uid, dauer: anders(e) }), null); await warte(100); assert.equal(P.length, 1, "ohne Automatik nichts von selbst");
  const n = rad(h)[0]; assert.equal(await U.einheitSenden(h, n.uid, "heute"), null); assert.equal(P.length, 2); assert.equal(am(h).length, 1); assert.ok(Math.abs(minuten(am(h)[0]) - n.dauer) < 1);
  const A = sim.win.V5UI.Inbox.data.garmin_senden.find((x) => x.id === "gs-" + h), g = A.einheiten.find((x) => x.uid === n.uid).workout.workoutSegments[0].workoutSteps, s = (L) => L.reduce((x, y) => x + (y.workoutSteps ? y.numberOfIterations * s(y.workoutSteps) : y.endConditionValue), 0);
  assert.ok(Math.abs(s(g) / 60 - minuten(am(h)[0])) < 1, "Garmin und Zwift gleich lang");
});
test("Nacht-Update: der Eintrag im Garmin-Auftrag trägt dieselbe Kennung; Vermerke aus plan_zwift zählen auch auf einem neuen Gerät", async () => {
  const { sim, U, h, rad } = await seite(true); const m = addDays(h, 1), e = rad(m)[0]; assert.ok(e, "Rad am Donnerstag");
  sim.D.plan_zwift = [{ external_id: "in-weg-1", date: m, fassung: "alt", gesendet: h + "T06:00:00+01:00" }];
  assert.equal(await U.einheitSenden(m, e.uid, "senden"), null); const A = sim.win.V5UI.Inbox.data.garmin_senden.find((x) => x.id === "gs-" + m); assert.equal(A.einheiten.find((x) => x.uid === e.uid).zwift.eintrag.external_id, "in-weg-1");
});
test("Name in Zwift wie in Garmin, ohne «IN · »; von Intervals.icu weitergegebene Kalendereinträge gelten weiter als eigene", () => {
  const SK = { rad_w: [150, 190, 240, 260].concat([null]).map((b, i, L) => ({ z: "Z" + (i + 1), von: i ? L[i - 1] : null, bis: b })) }, e = V66.einheit({ uid: "u", vorlage: "rad_vo2_4020", dauer: 50, quelle: "eigen" }, {});
  const x = V66.zwiftEintrag(e, "2026-12-29", SK, { ftp: 250 }); assert.equal(x.eintrag.name, "VO2max 40/20"); assert.equal(x.eintrag.external_id, "in-u"); assert.equal(V66.zwiftEintrag(e, "2026-12-29", SK, { ftp: 250, ext: "in-alt" }).eintrag.external_id, "in-alt");
  assert.equal(V66.eigenGarmin({ title: "VO2max 40/20", desc: x.text.slice(0, 80), date: "2026-12-29" }, []), true); assert.equal(V66.eigenGarmin({ title: "VO2max 40/20", desc: "Fahre dich locker ein", date: "2026-12-29" }, []), false);
});
