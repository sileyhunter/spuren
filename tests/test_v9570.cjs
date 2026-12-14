/* V9.57.0 (akt-stand-1.0, ringe-tippen-1.0): (1) die Belastung steht nach dem Morgen-Update nicht mehr auf «offen», wenn davor am selben Tag Einheiten eingespielt wurden;
 * (2) die Ringe sind antippbar: auf «Heute» öffnet ein Ring den Verlauf, dort stellt ein Ring seine Linie in den Vordergrund; (3) die Schlaf-Linie liegt wieder in der Grafik.
 * Ohne Browser, alle Werte erfunden. Aufruf: node --test tests/test_v9570.cjs */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const FK = require("../js/formkurve.js");
const V55 = R("js/v55.js");

/* ---------- (1) Stand der Einheiten ---------- */
test("aktStand: liest «JJJJ-MM-TT hh:mm», sonst nichts", () => {
  assert.deepEqual(FK.aktStand({ akt_stand: "2026-12-05 10:15" }), { datum: "2026-12-05", uhr: "10:15" });
  assert.equal(FK.aktStand({}), null); assert.equal(FK.aktStand({ akt_stand: "gestern" }), null); assert.equal(FK.aktStand(null), null);
  assert.equal(FK.VERSIONS.akt_stand, "akt-stand-1.0");
});
test("aktivitaetenBis: Morgen-Update nach einem Tag-Update desselben Tages kennt die Einheiten von heute; am nächsten Morgen wieder erst bis gestern", () => {
  const morgen = { updated: "05.12.2026 11:04", updated_lauf: "Morgen-Update" };
  assert.equal(FK.aktivitaetenBis(morgen), "2026-12-04", "ohne Stand der Einheiten wie bisher");
  assert.equal(FK.aktivitaetenBis(Object.assign({ akt_stand: "2026-12-05 10:15" }, morgen)), "2026-12-05");
  assert.equal(FK.aktivitaetenBis({ updated: "06.12.2026 07:04", updated_lauf: "Morgen-Update", akt_stand: "2026-12-05 22:56" }), "2026-12-05", "am Morgen danach: bis gestern, heute noch offen");
  assert.equal(FK.aktivitaetenBis({ updated: "05.12.2026 12:16", updated_lauf: "Tag-Update", akt_stand: "2026-12-05 12:16" }), "2026-12-05");
  assert.equal(FK.aktivitaetenBis({ updated: "05.12.2026 22:56", updated_lauf: "Nacht-Update", akt_stand: "2026-12-05 22:56" }), "2026-12-05");
  assert.equal(FK.aktivitaetenBis({ updated_lauf: "Morgen-Update" }), null, "ohne Datum unverändert");
});
test("tagLaeuft und «Einheiten bis»: nur nach Tag-Update oder Morgen-Update mit Einheiten von heute", () => {
  const m = (extra) => Object.assign({ updated: "05.12.2026 11:04", updated_lauf: "Morgen-Update" }, extra);
  assert.equal(FK.tagLaeuft({ updated_lauf: "Tag-Update" }), true);
  assert.equal(FK.tagLaeuft(m({ akt_stand: "2026-12-05 10:15" })), true); assert.equal(FK.einheitenBisText(m({ akt_stand: "2026-12-05 10:15" })), " (Einheiten bis 10:15)");
  assert.equal(FK.tagLaeuft(m({})), false); assert.equal(FK.tagLaeuft(m({ akt_stand: "2026-12-04 22:56" })), false, "Stand von gestern: der Tag läuft nicht");
  assert.equal(FK.einheitenBisText({ updated_lauf: "Tag-Update", akt_stand: "2026-12-05 12:16" }), "", "nach dem Tag-Update sind es die Einheiten bis jetzt: kein Zusatz");
  assert.equal(FK.tagLaeuft({ updated_lauf: "Nacht-Update", akt_stand: "2026-12-05 22:56" }), false); assert.equal(FK.tagLaeuft(null), false);
});
test("Belastung nach dem Morgen-Update mit Einheiten von heute: keine «offen»-Anzeige, sondern der Wert bis dahin", () => {
  const dd = Array.from({ length: 40 }, (_, i) => ({ date: FK.addDays("2026-10-27", i), hrv: 80, rhr: 46, sleepScore: 80, sleepH: 7.5 }));
  const acts = Array.from({ length: 20 }, (_, i) => ({ date: FK.addDays("2026-10-27", 2 * i), sport: "rennrad", tss: 60, hrs: 1 }));
  const heute = "2026-12-05"; acts.push({ date: heute, sport: "rennrad", tss: 120, hrs: 2 });
  dd.push({ date: heute, hrv: 80, rhr: 46, sleepScore: 80, sleepH: 7.5 });
  const D = { updated: "05.12.2026 11:04", updated_lauf: "Morgen-Update", akt_stand: "2026-12-05 10:15" };
  const mit = FK.ringeVerlauf(dd, acts, heute, 1, { aktBis: FK.aktivitaetenBis(D) })[0];
  assert.equal(mit.belastungOffen, false); assert.ok(mit.strain > 0);
  const ohne = FK.ringeVerlauf(dd, acts, heute, 1, { aktBis: FK.aktivitaetenBis({ updated: D.updated, updated_lauf: D.updated_lauf }) })[0];
  assert.equal(ohne.belastungOffen, true, "ohne den Stand der Einheiten wie bisher «offen»");
});

/* ---------- (2) Ringe antippbar ---------- */
const LETZTER = "2026-12-04", START = FK.addDays(LETZTER, -69);
const days = Array.from({ length: 70 }, (_, i) => ({ date: FK.addDays(START, i), hrv: 88 + (i % 5), rhr: 44 + (i % 3), sleepScore: 78 + (i % 6), sleepH: 7 + (i % 4) / 10 }));
const activities = Array.from({ length: 35 }, (_, i) => ({ date: FK.addDays(START, 2 * i), sport: i % 2 ? "laufen" : "rennrad", tss: 40 + (i % 5) * 10, hrs: 1 }));
function fakeRing(key) { return { dataset: { ring: key }, classes: new Set(), attrs: {}, onclick: null, onkeydown: null, classList: { toggle(c, an) { an ? this.s.add(c) : this.s.delete(c); }, s: null }, setAttribute(k, v) { this.attrs[k] = v; } }; }
function umgebung() {
  const els = {}, geklickt = [], ringe = { heute: [], verlauf: [] };
  const el = (id) => (els[id] = els[id] || { id, innerHTML: "", textContent: "", hidden: true, onclick: null, _btn: { onclick: null }, dataset: {},
    querySelectorAll(sel) { return sel === ".rg[data-ring]" ? (id === "heute-ringe" ? ringe.heute : id === "ringe" ? ringe.verlauf : []) : []; }, querySelector() { return this._btn; }, setAttribute() {} });
  for (const k of ["erholung", "schlaf", "belastung"]) for (const l of ["heute", "verlauf"]) { const r = fakeRing(k); r.classList.s = r.classes; ringe[l].push(r); }
  const win = { FK, ZEIT: { std: (h) => `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, "0")} h` }, APP: { showTab: (n) => geklickt.push(n) } };
  let graf = null;
  const C = { D: { days, activities, updated_lauf: "Nacht-Update" }, today: new Date(LETZTER + "T12:00:00Z"), iso: (d) => d.toISOString().slice(0, 10),
    css: (n) => ({ "--fg": "#eee", "--muted": "#999", "--f-display": "Barlow" }[n] || "#000"), fmt: (v, d) => Number(v).toFixed(d || 0), esc: (s) => String(s),
    dateCH: (iso) => iso.split("-").reverse().join("."), ringSVG: (f, c, big) => `<svg data-c="${c}">${big}</svg>`, chart: (id, cfg) => { graf = { id, cfg }; return {}; } };
  const sandbox = { window: win, document: { getElementById: el, documentElement: { getAttribute: () => "dark" } }, console, innerWidth: 390, addEventListener() {}, setTimeout, Math, Date, Number, String, JSON, Array, Object, Set, Map, location: {} };
  vm.createContext(sandbox); vm.runInContext(V55, sandbox, { filename: "v55.js" });
  return { V: win.V55, C, els, ringe, geklickt, graf: () => graf };
}
const stil = (ds) => ds.map((d) => String(d.borderColor));

test("Markup: jeder Ring trägt seinen Schlüssel und ist ein Knopf (Heute und Verlauf)", () => {
  const u = umgebung(); u.V.ringeHeute(u.C); u.V.ringe(u.C);
  for (const id of ["heute-ringe", "ringe"]) {
    const h = u.els[id].innerHTML;
    for (const k of ["erholung", "schlaf", "belastung"]) assert.match(h, new RegExp(`class="rg[^"]*" data-ring="${k}" role="button" tabindex="0" aria-label="[^"]+: Verlauf der letzten Tage"`), `${id}: ${k}`);
  }
});
test("Heute: ein Ring öffnet den Verlauf mit diesem Ring im Vordergrund; «Verlauf ›» öffnet ohne Fokus", () => {
  const u = umgebung(); u.V.ringeHeute(u.C);
  const schlaf = u.ringe.heute.find((r) => r.dataset.ring === "schlaf"); schlaf.onclick();
  assert.deepEqual(u.geklickt, ["erholung"], "der Verlauf wird geöffnet");
  let ds = u.graf().cfg.data.datasets;   // schon gezeichnet, bevor der Verlauf erscheint (die Seite zeichnet ihn beim Öffnen nicht von selbst neu)
  assert.match(ds[0].borderColor, /FF$/, "Schlaf steht im Vordergrund"); assert.match(ds[1].borderColor, /33$/, "Belastung tritt zurück");
  assert.equal(u.els["ringe-fokus"].hidden, false); assert.match(u.els["ringe-fokus"].innerHTML, /<b>Schlaf<\/b> am Fr 04\.12\.2026/);
  u.V.ringeHeute(u.C); u.els["heute-ringe"]._btn.onclick();
  ds = u.graf().cfg.data.datasets;
  assert.deepEqual(Array.from(stil(ds)).map((x) => x.length), [9, 9, 21], "«Verlauf ›» ohne Fokus: alle drei in normaler Stärke"); assert.match(ds[0].borderColor, /B3$/); assert.match(ds[1].borderColor, /99$/); assert.equal(u.els["ringe-fokus"].hidden, true);
  // Tastatur: Enter am Ring
  let verhindert = false; u.ringe.heute[2].onkeydown({ key: "Enter", preventDefault() { verhindert = true; } }); assert.ok(verhindert && u.geklickt.length === 3);
  u.ringe.heute[0].onkeydown({ key: "a", preventDefault() { assert.fail("andere Tasten bleiben unberührt"); } });
});
test("Verlauf: ein Ring antippen stellt seine Linie nach vorne, nochmals antippen löst es; ein anderer Ring wechselt den Fokus", () => {
  const u = umgebung(); u.V.ringe(u.C);
  const ring = (k) => u.ringe.verlauf.find((r) => r.dataset.ring === k);
  assert.equal(ring("belastung").attrs["aria-pressed"], "false");
  ring("belastung").onclick(); let ds = u.graf().cfg.data.datasets;
  assert.equal(u.ringe.verlauf.find((r) => r.dataset.ring === "belastung").classes.has("fokus"), true); assert.equal(ring("belastung").attrs["aria-pressed"], "true");
  assert.match(ds[1].borderColor, /FF$/, "Belastung kräftig"); assert.ok(ds[1].borderWidth >= 2.5);
  assert.match(ds[0].borderColor, /40$/, "Schlaf blass"); assert.match(ds[2].borderColor, /^rgba\(255,255,255,\.14\)$/, "Erholung blass");
  assert.ok(ds[2].pointBorderColor.every((c) => /40$/.test(c)), "blasse Zonenpunkte"); assert.equal(ds[2].borderWidth, 1.5);
  assert.match(u.els["ringe-fokus"].innerHTML, /<b>Belastung<\/b> am Fr 04\.12\.2026: [\d.]+ von 21, Tageslast \d+ bei Fitness \d+ \(Vortag\)/);
  ring("erholung").onclick(); ds = u.graf().cfg.data.datasets;
  assert.match(ds[2].borderColor, /^rgba\(255,255,255,\.75\)$/, "Erholung nach vorne"); assert.match(ds[1].borderColor, /33$/);
  assert.match(u.els["ringe-fokus"].innerHTML, /<b>Erholung<\/b> am Fr 04\.12\.2026: \d+ % \(HRV \d+ ms, Ruhepuls \d+\)/);
  ring("erholung").onclick(); ds = u.graf().cfg.data.datasets;
  assert.equal(u.els["ringe-fokus"].hidden, true, "nochmals antippen: wieder alles"); assert.match(ds[1].borderColor, /99$/); assert.match(ds[0].borderColor, /B3$/);
});
test("Grafik: Werte nur für den Ring im Vordergrund; beim Schlaf kommen die Prozentwerte dazu", () => {
  const u = umgebung(); u.V.ringe(u.C);
  const zeichne = () => { const cfg = u.graf().cfg, p = cfg.plugins.find((x) => x.id === "rgWerte"), n = 7, calls = [];
    const ctx = { save() {}, restore() {}, fillText(t) { calls.push(t); } };
    const meta = (i) => ({ data: Array.from({ length: n }, (_, k) => ({ x: 40 + k * 50, y: i === 1 ? 190 - k * 4 : 80 + k * 10 })) });
    p.afterDatasetsDraw({ chartArea: { top: 10, bottom: 200, left: 30, right: 380, width: 350 }, height: 230, ctx, scales: { x: {}, y: {}, y2: {} }, getDatasetMeta: meta }); return calls; };
  const alle = zeichne().length; assert.ok(alle >= 10);
  u.ringe.verlauf.find((r) => r.dataset.ring === "belastung").onclick(); const nurB = zeichne(); assert.ok(nurB.length > 0 && nurB.length < alle && nurB.every((t) => !t.endsWith("%")), "nur Belastungswerte");
  u.ringe.verlauf.find((r) => r.dataset.ring === "schlaf").onclick(); const nurS = zeichne(); assert.ok(nurS.length > 0 && nurS.every((t) => t.endsWith("%")), "nur Schlafwerte in Prozent");
  assert.ok(nurS.length === days.slice(-7).filter((d) => d.sleepScore != null).length, "ein Wert je Tag mit Schlafwert");
});
test("Tabelle: die Spalte des Rings im Vordergrund ist markiert", () => {
  const u = umgebung(); u.els["ringe-tage"] = { innerHTML: "", querySelectorAll: () => [], querySelector: () => (u.tab = { dataset: {} }) };
  u.V.ringe(u.C); assert.equal(u.tab.dataset.fokus, "");
  u.ringe.verlauf.find((r) => r.dataset.ring === "schlaf").onclick(); assert.equal(u.tab.dataset.fokus, "schlaf");
});

/* ---------- Seite, Werkzeug, Doku ---------- */
test("Seite: Markup, Stil und Werkzeug", () => {
  const html = R("index.html");
  assert.match(html, /<p class="rg-fokus" id="ringe-fokus" hidden><\/p>/); assert.match(html, /\.ringe \.rg\[data-ring\] \{ cursor: pointer;/); assert.match(html, /\.rg-tab\[data-fokus="belastung"\]/);
  assert.match(R("tools/merge_daily.py"), /D\["akt_stand"\] = dt\.datetime\.now\(ZRH\)\.strftime\("%Y-%m-%d %H:%M"\)/);
  const v55 = R("js/v55.js"); assert.ok(/F\.tagLaeuft\(D\) && r\.date === heute/.test(v55) && /F\.tagLaeuft\(C\.D\) && r\.date === heute/.test(v55) && /F\.einheitenBisText\(D\)/.test(v55));
});
test("Doku: Anleitung, Änderungsliste, offene Punkte, Service-Worker-Name", () => {
  assert.match(R("docs/anleitung/plan.md"), /akt-stand-1\.0/); assert.match(R("docs/anleitung/plan.md"), /ringe-tippen-1\.0/);
  assert.match(R("CHANGELOG.md"), /V9\.57\.0/); assert.match(R("docs/offen-nach-v55.md"), /256\. \*\*V9\.57\.0/);
  assert.match(R("sw.js"), /const CACHE = "notebook-v9(?:570-ringe-tippen|580-eigene-spuren|590-alltags-puls|591-ro-warnung|600-wetter-wind|610-zone-stufe|620-stufentest|630-text-diaet|640-tests-automatisch|650-planer-ruhig|660-start-schneller|670-lange-strecken|680-teilen-netz|690-lauftest-wende|700-werte-im-graf|710-nachher-in-aktivitaet|720-abstecher-weg|730-testumfeld|740-plan-layout|750-anpassung-leise|760-wiedereinstieg|770-coach-auto|780-wetter-plan|790-zeitformat-enduco|800-roboter|810-woche-start|820-quellen-schrift|830-bib-flaeche|850-einheit-roboter|860-plan-einheit|880-heute-schalter|883-brouter-bremse|884-bremse-watchdog|890-plan-anpassung|891-saison-danach|892-skitour-anschluss|900-trainingslager|901-profilbild|902-rennen|903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-/);
});
