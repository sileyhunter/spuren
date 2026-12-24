/* V9.99.150 senden-haengt-1.0 (Silas 24.12.2026: «okee» zu «Meldung, wenn etwas Gesendetes nach dem nächsten Update nicht auf der Uhr ist»): Am 23.12. übernahm ein Update den Auftrag «Heute senden», führte ihn aber nicht aus;
   die Seite zeigte weiter «Wird gesendet». Alles erfunden. */
"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const V66 = require("../js/v66.js"), R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const H = "2027-03-10", MO = "2027-03-11", iso = (d, t) => new Date(`${d}T${t}:00`).toISOString();
const f = (a, o) => V66.auftragHaengt(Object.assign({ auftrag: Object.assign({ id: "gs-" + H, date: H, modus: "heute", status: "offen", erstellt: iso(H, "16:50") }, a), lokal: false, updated: "10.03.2027 17:17", lauf: "Tag-Update", heute: H }, o));

test("Heute senden: das Update hat den Auftrag übernommen, aber nicht gesendet → «liegen» mit Uhrzeit; erledigt, gescheitert oder abgestellt → nichts", () => {
  assert.deepEqual(f(), { art: "liegen", um: "17:17" }); for (const s of ["erledigt", "gesendet", "fehler", "aus"]) assert.equal(f({ status: s }), null, s); assert.equal(f({ modus: "aus" }), null); assert.equal(V66.auftragHaengt(null), null); assert.equal(V66.auftragHaengt({}), null);
});
test("Morgen-Update sendet nichts nach: erst nach über einer Stunde ist es ein Hänger", () => {
  assert.equal(f({ erstellt: iso(H, "10:40") }, { updated: "10.03.2027 11:02", lauf: "Morgen-Update" }), null); assert.deepEqual(f({ erstellt: iso(H, "09:40") }, { updated: "10.03.2027 11:02", lauf: "Morgen-Update" }), { art: "liegen", um: "11:02" });
});
test("Auftrag nur auf dem Gerät: wartet bis zum nächsten Update; lief danach eines ohne ihn, hat es ihn nicht bekommen; knapp vor dem Lauf zählt nicht", () => {
  assert.equal(f({}, { lokal: true, updated: "10.03.2027 16:17" }), null); assert.deepEqual(f({}, { lokal: true }), { art: "nicht_da", um: "17:17" }); assert.equal(f({ erstellt: iso(H, "17:14") }, { lokal: true }), null); assert.equal(f({}, { lokal: true, lauf: "Morgen-Update" }), null);
});
test("In der Nacht senden: am Tag selbst nicht erledigt → «nacht»; am Abend davor erst, wenn das Nacht-Update schon lief; mit späterer Sendezeit («auto») abends noch nichts", () => {
  const n = { modus: "senden", erstellt: iso("2027-03-09", "20:00") }, o = { updated: "10.03.2027 07:02", lauf: "Morgen-Update" };
  assert.deepEqual(f(n, o), { art: "nacht", um: null }); assert.deepEqual(f(Object.assign({}, n, { status: "verpasst" }), o), { art: "nacht", um: null }); assert.deepEqual(f(Object.assign({}, n, { modus: "auto" }), o), { art: "nacht", um: null }); assert.equal(f(Object.assign({}, n, { status: "erledigt" }), o), null);
  const m = { id: "gs-" + MO, date: MO, modus: "senden", erstellt: iso(H, "20:00") }; assert.equal(f(m, { updated: "10.03.2027 22:17" }), null); assert.deepEqual(f(m, { updated: "10.03.2027 23:04", lauf: "Nacht-Update" }), { art: "nacht", um: "23:04" });
  assert.equal(f(Object.assign({}, m, { modus: "auto" }), { updated: "10.03.2027 23:04", lauf: "Nacht-Update" }), null); assert.equal(f(Object.assign({}, m, { erstellt: iso(H, "23:10") }), { updated: "10.03.2027 23:04", lauf: "Nacht-Update" }), null, "danach beauftragt");
  assert.equal(f({ date: "2027-03-14", modus: "senden" }, { updated: "10.03.2027 23:04", lauf: "Nacht-Update" }), null, "übermorgen und später: noch Zeit");
});
test("Seite: Startseite, Einheit und Tagesblatt nutzen dieselbe Zeile; erledigte Einheiten und solche, die schon richtig auf der Uhr sind, zählen nicht", () => {
  const u = R("js/v66-ui.js"); assert.match(u, /auftragHaengt\(/); assert.match(u, /übernommen, aber nicht gesendet/); assert.match(u, /alte Fassung/); assert.match(u, /schick die Einheiten von heute an Garmin/);
});
