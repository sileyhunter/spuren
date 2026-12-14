// datei-import-1.0 (Chat 4, 14.12.2026): Aktivität aus .fit/.tcx importieren («Optionen für heute»).
// Geprüft: FIT und TCX lesen (mit selbst gebauten Dateien, erfundene Werte), Kennung, Eintrag, Prüfregeln, Doppelte, Einbindung (index.html, sw.js,
// Eingang, eingaben_lib, Optionen-Zeile), CSS nur mit Variablen und die Regel «Zeilentitel 14 px / 600» (zeilentitel-1.0).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const AIMP = require("../js/datei-import.js");
const FK = require("../js/formkurve.js");

/* ---- kleine FIT-Datei bauen: Definition + Daten für record (20) und session (18), Little Endian ---- */
const FIT_EPOCH = 631065600;
function fitBauen({ t0, n, sport, sub, mitGps }) {
  const teile = [];
  const def = (lt, num, felder) => { const b = [0x40 | lt, 0, 0, num & 255, num >> 8, felder.length]; for (const [f, s, bt] of felder) b.push(f, s, bt); teile.push(Uint8Array.from(b)); };
  const u = (v, s) => { const b = []; for (let i = 0; i < s; i++) b.push((v >>> (8 * i)) & 255); return b; };
  const si = (v) => u(v | 0, 4);
  def(0, 20, [[253, 4, 0x86], [3, 1, 2], [7, 2, 0x84], [5, 4, 0x86], [78, 4, 0x86], [0, 4, 0x85], [1, 4, 0x85]]);
  for (let i = 0; i < n; i++) {
    const alt = 600 + 30 * Math.sin(i / 120) + (i % 2 ? 0.4 : 0);         // grosse Wellen zählen, das Rauschen von 0,4 m nicht
    const lat = mitGps ? Math.round(47 * (2 ** 31) / 180) : 0x7fffffff, lon = mitGps ? Math.round(9 * (2 ** 31) / 180) : 0x7fffffff;
    teile.push(Uint8Array.from([0, ...u(t0 + i - FIT_EPOCH, 4), 140, ...u(200, 2), ...u(i * 500, 4), ...u(Math.round((alt + 500) * 5), 4), ...si(lat), ...si(lon)]));
  }
  def(1, 18, [[253, 4, 0x86], [2, 4, 0x86], [5, 1, 0], [6, 1, 0], [7, 4, 0x86], [8, 4, 0x86]]);
  teile.push(Uint8Array.from([1, ...u(t0 + n - FIT_EPOCH, 4), ...u(t0 - FIT_EPOCH, 4), sport, sub, ...u((n + 30) * 1000, 4), ...u(n * 1000, 4)]));
  const daten = Buffer.concat(teile.map((x) => Buffer.from(x)));
  const kopf = Buffer.alloc(12); kopf[0] = 12; kopf[1] = 0x10; kopf.writeUInt32LE(daten.length, 4); kopf.write(".FIT", 8, "latin1");
  const alles = Buffer.concat([kopf, daten, Buffer.alloc(2)]);
  return alles.buffer.slice(alles.byteOffset, alles.byteOffset + alles.length);
}
const T0 = Date.UTC(2026, 11, 10, 6, 30) / 1000;     // 10.12.2026 06:30 UTC

test("FIT: Rad mit GPS – Zusammenfassung stimmt mit den Werten der selbst gebauten Datei", () => {
  const z = AIMP.ausFit(FK.parseFit(fitBauen({ t0: T0, n: 1500, sport: 2, sub: 7, mitGps: true })));
  const o = AIMP.ortszeit(T0);
  assert.equal(z.format, "fit"); assert.equal(z.sport, "rad"); assert.equal(z.indoor, false);
  assert.equal(z.date, o.date); assert.equal(z.start, o.start);
  assert.equal(z.dur, 1500);                       // Timerzeit der Sitzung (nicht die längere abgelaufene Zeit)
  assert.equal(z.km, 7.5);                         // letzter Wert 1499 s × 5 m/s = 7495 m
  assert.equal(z.hr, 140); assert.equal(z.watt, 200); assert.equal(z.np, 200);
  assert.ok(z.hm >= 100 && z.hm <= 200, "Höhenmeter aus den grossen Wellen, nicht aus dem Rauschen: " + z.hm);
});

test("FIT: ohne GPS und Unterart «Indoor-Rad» → drinnen; Laufen, Schwimmen, Wandern, Ski und «andere» richtig eingeordnet", () => {
  const z = AIMP.ausFit(FK.parseFit(fitBauen({ t0: T0, n: 1300, sport: 2, sub: 6, mitGps: false })));
  assert.equal(z.sport, "rad"); assert.equal(z.indoor, true);
  const L = AIMP.ausFit(FK.parseFit(fitBauen({ t0: T0, n: 1300, sport: 1, sub: 1, mitGps: false })));
  assert.equal(L.sport, "lauf"); assert.equal(L.indoor, true); assert.equal(L.np, null, "NP nur beim Rad");
  const exp = { 5: "schwimm", 11: "wandern", 17: "wandern", 12: "ski", 13: "ski", 4: "andere", 10: "andere", 21: "rad" };
  for (const [fit, soll] of Object.entries(exp)) assert.equal(AIMP.sportAusFit(+fit, 0), soll, "FIT-Sportart " + fit);
});

test("FIT: keine FIT-Datei oder ohne Startzeit → klare Fehlermeldung", () => {
  assert.throws(() => FK.parseFit(new ArrayBuffer(16)), /FIT/);
  assert.throws(() => AIMP.ausFit({ records: [], sessions: [], laps: [] }), /Startzeitpunkt/);
});

function tcx({ sport = "Biking", mitPos = true, n = 40 } = {}) {
  const pt = (i) => `<Trackpoint><Time>${new Date((T0 + i) * 1000).toISOString()}</Time>${mitPos ? "<Position><LatitudeDegrees>47.1</LatitudeDegrees><LongitudeDegrees>9.5</LongitudeDegrees></Position>" : ""}
    <AltitudeMeters>${600 + (i < 20 ? i : 20 - (i - 20))}</AltitudeMeters><DistanceMeters>${i * 6}</DistanceMeters><HeartRateBpm><Value>${130 + (i % 3)}</Value></HeartRateBpm>
    <Extensions><TPX xmlns="http://www.garmin.com/xmlschemas/ActivityExtension/v2"><Watts>${180 + (i % 2) * 20}</Watts></TPX></Extensions></Trackpoint>`;
  const punkte = Array.from({ length: n }, (_, i) => pt(i)).join("");
  return `<?xml version="1.0"?><TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2"><Activities><Activity Sport="${sport}">
    <Id>${new Date(T0 * 1000).toISOString()}</Id><Lap StartTime="${new Date(T0 * 1000).toISOString()}"><TotalTimeSeconds>${n}</TotalTimeSeconds><DistanceMeters>${(n - 1) * 6}</DistanceMeters>
    <AverageHeartRateBpm><Value>131</Value></AverageHeartRateBpm><Track>${punkte}</Track></Lap></Activity></Activities></TrainingCenterDatabase>`;
}

test("TCX: Rad mit Position, Leistung und Puls; Lauf ohne Position → drinnen; fremde Datei wird abgelehnt", () => {
  const z = AIMP.ausTcx(tcx({ n: 40 }));
  const o = AIMP.ortszeit(T0);
  assert.equal(z.format, "tcx"); assert.equal(z.sport, "rad"); assert.equal(z.indoor, false);
  assert.equal(z.date, o.date); assert.equal(z.start, o.start);
  assert.equal(z.dur, 40); assert.equal(z.km, 0.23);   // 39 × 6 m = 234 m
  assert.equal(z.hr, 131); assert.equal(z.watt, 190); assert.equal(z.hm, 20);
  const l = AIMP.ausTcx(tcx({ sport: "Running", mitPos: false, n: 40 }));
  assert.equal(l.sport, "lauf"); assert.equal(l.indoor, true);
  assert.equal(AIMP.ausTcx(tcx({ sport: "Other", n: 40 })).sport, "andere");
  assert.throws(() => AIMP.ausTcx("<html></html>"), /keine TCX-Datei/);
  assert.throws(() => AIMP.ausTcx("<TrainingCenterDatabase><Activities></Activities></TrainingCenterDatabase>"), /Startzeitpunkt/);
});

test("Höhenmeter und NP: Rauschen unter 2 m zählt nicht; NP braucht fast lückenlose Sekundenwerte", () => {
  assert.equal(AIMP.hoehenmeter([100, 100.5, 101, 100.2, 99.9, 101.5]), 0);
  assert.equal(AIMP.hoehenmeter([100, 103, 101, 105]), 7);       // +3, −2 (Marke 101), +4
  const t = Array.from({ length: 1500 }, (_, i) => i), p = t.map((i) => (i % 120 < 60 ? 300 : 100));
  const np = AIMP.np(t, p);
  assert.ok(np > 200 && np < 260, "NP über dem Mittel (200 W) bei wechselnder Leistung: " + np);
  assert.equal(AIMP.np(t.slice(0, 600), p.slice(0, 600)), null, "unter 20 min: keine NP");
  assert.equal(AIMP.np(t.map((x) => x * 5), p), null, "Lücken: keine NP");
});

const BASIS = { format: "fit", sport: "lauf", indoor: false, date: "2026-12-10", start: "07:30", dur: 3000, km: 8.5, hm: 40, hr: 140, watt: null, np: null };

test("Kennung und Eintrag: gleiche Einheit → gleiche Kennung; Wahl von Sportart und Name; Pflichtfelder", () => {
  assert.match(AIMP.kennung(BASIS), /^f[0-9a-f]{8}$/);
  assert.equal(AIMP.kennung(BASIS), AIMP.kennung({ ...BASIS }));
  assert.notEqual(AIMP.kennung(BASIS), AIMP.kennung({ ...BASIS, start: "07:31" }));
  const jetzt = new Date("2026-12-14T10:00:00Z");
  const e = AIMP.eintrag(BASIS, {}, jetzt);
  assert.deepEqual(e, { id: AIMP.kennung(BASIS), date: "2026-12-10", start: "07:30", sport: "lauf", typ: "Laufen", name: "Import · Laufen", dur: 3000, km: 8.5, hm: 40,
    quelle: "datei", format: "fit", geaendert: "2026-12-14T10:00:00.000Z", hr: 140 });
  const w = AIMP.eintrag({ ...BASIS, indoor: true, watt: 150 }, { sport: "rad", name: "  Rolle  " }, jetzt);
  assert.equal(w.sport, "rad"); assert.equal(w.typ, "Rad drinnen"); assert.equal(w.name, "Rolle"); assert.equal(w.indoor, true); assert.equal(w.watt, 150);
  assert.equal(AIMP.eintrag(BASIS, { sport: "kanu" }, jetzt).sport, "lauf", "unbekannte Wahl fällt auf die erkannte Sportart zurück");
  assert.equal(AIMP.pruefen(e, new Date("2026-12-14T10:00:00Z")), null);
});

test("Prüfregeln: jede Verletzung wird abgelehnt (gleiche Regeln wie in tools/merge_daily.py)", () => {
  const heute = new Date(2026, 11, 14);
  const ok = AIMP.eintrag(BASIS, {}, new Date("2026-12-14T10:00:00Z"));
  const F = [
    [{ id: "x1" }, "Kennung ungültig"], [{ date: "2026-02-30" }, "Datum fehlt"], [{ date: "2099-01-01" }, "Datum nicht plausibel"], [{ date: "1999-12-31" }, "Datum nicht plausibel"],
    [{ start: "7:30" }, "Start hh:mm"], [{ sport: "kanu" }, "Sportart unbekannt"], [{ dur: 59 }, "Dauer 1 min bis 48 h"], [{ dur: 172801 }, "Dauer 1 min bis 48 h"],
    [{ km: -1 }, "Distanz 0–2000 km"], [{ km: 2001 }, "Distanz 0–2000 km"], [{ hm: 10001 }, "Höhenmeter 0–10000"], [{ quelle: "garmin" }, "Quelle muss «datei» sein"],
    [{ format: "gpx" }, "Format fit oder tcx"], [{ geaendert: "gestern" }, "ohne Zeitpunkt der Änderung"], [{ indoor: false }, "indoor nur ja"], [{ hr: 20 }, "Puls 30–230"],
    [{ watt: 3000 }, "Leistung 0–2500 W"], [{ np: -5 }, "NP 0–2500 W"], [{ fremd: 1 }, "unbekannte Felder"], [{ name: "" }, "Name fehlt"], [{ typ: "x".repeat(41) }, "Bezeichnung fehlt"],
  ];
  for (const [aend, grund] of F) assert.equal(AIMP.pruefen({ ...ok, ...aend }, heute), grund, JSON.stringify(aend));
  assert.equal(AIMP.pruefen(null), "kein Eintrag"); assert.equal(AIMP.pruefen([]), "kein Eintrag");
});

test("Doppelte: gleiche Kennung oder gleicher Tag, gleiche Sportart und Start ±3 min – andere Sportart oder 4 min Abstand nicht", () => {
  const L = [{ id: "g1", date: "2026-12-10", sport: "lauf", start: "07:33" }];
  assert.ok(AIMP.vorhanden(L, { id: "f00000000", date: "2026-12-10", sport: "lauf", start: "07:30" }), "3 min Abstand");
  assert.equal(AIMP.vorhanden(L, { id: "f00000000", date: "2026-12-10", sport: "lauf", start: "07:29" }), null, "4 min Abstand");
  assert.equal(AIMP.vorhanden(L, { id: "f00000000", date: "2026-12-10", sport: "rad", start: "07:33" }), null);
  assert.equal(AIMP.vorhanden(L, { id: "f00000000", date: "2026-12-11", sport: "lauf", start: "07:33" }), null);
  assert.ok(AIMP.vorhanden([{ id: "f00000000" }], { id: "f00000000", date: "2026-12-11", sport: "lauf", start: "20:00" }), "gleiche Kennung");
  assert.equal(AIMP.vorhanden(undefined, BASIS), null);
});

test("Texte: Dauer und Datum", () => {
  assert.equal(AIMP.dauerText(3725), "1:02:05"); assert.equal(AIMP.dauerText(125), "2:05"); assert.equal(AIMP.datumText("2026-12-10"), "10.12.2026");
});

test("Einbindung: index.html (vor v6-heute.js), sw.js (SHELL), Eingang (EG.LISTEN, eingaben_lib), Inbox, Optionen-Zeile, ‹ zurück zu den Optionen", () => {
  const html = R("index.html"), sw = R("sw.js"), eg = R("js/eingang.js"), lib = R("tools/eingaben_lib.mjs"), ui = R("js/v5-ui.js"), heute = R("js/v6-heute.js");
  assert.ok(html.indexOf('js/datei-import.js') > 0 && html.indexOf('js/datei-import.js') < html.indexOf('js/v6-heute.js'));
  assert.match(sw, /"js\/datei-import\.js"/);
  assert.match(eg, /datei_aktivitaet: id/); assert.match(lib, /datei_aktivitaet: \(e\) => e\.id/); assert.match(lib, /datei_aktivitaet_add: clean\(d\.datei_aktivitaet\)/);
  assert.match(ui, /datei_aktivitaet: \[\]/);
  assert.equal((ui.match(/"tagescoach", "datei_aktivitaet"\]/g) || []).length, 2, "Zählung und Zusammenführen kennen die Liste");
  assert.match(ui, /AIMP\.vorhanden\(D\.activities, e\)/, "importierte Dateien fallen weg, sobald die Einheit in den Daten steht");
  assert.match(heute, /Aktivität aus Datei importieren/); assert.match(heute, /AIMP\.waehlen\(\{ zurueck: \(\) => H\.optionen\(\) \}\)/);
  assert.match(R("js/datei-import.js"), /accept = "\.fit,\.tcx,/);
});

test("Eingang: Liste in js/eingang.js und tools/eingaben_lib.mjs gleich; fuerMerge gibt datei_aktivitaet_add weiter", async () => {
  const EG = require("../js/eingang.js");
  const lib = await import("../tools/eingaben_lib.mjs");
  assert.ok(Object.keys(EG.LISTEN).includes("datei_aktivitaet")); assert.ok(Object.keys(lib.LISTEN).includes("datei_aktivitaet"));
  assert.deepEqual(Object.keys(EG.LISTEN).sort(), Object.keys(lib.LISTEN).sort());
  const e = AIMP.eintrag(BASIS, {}, new Date("2026-12-14T10:00:00Z"));
  const out = lib.fuerMerge({ datei_aktivitaet: [{ ...e, _lokal: 1 }] }, "test");
  assert.deepEqual(out.datei_aktivitaet_add, [e]);
  const z = lib.zusammen([{ datei_aktivitaet: [e] }, { datei_aktivitaet: [{ ...e, name: "neu" }] }]);
  assert.equal(z.datei_aktivitaet.length, 1); assert.equal(z.datei_aktivitaet[0].name, "neu");
  const offen = EG.offen({ datei_aktivitaet: [e] }, {});
  assert.ok(offen.n >= 1, "die Eingabe wartet auf das Senden");
});

test("CSS: nur Variablen im neuen Abschnitt (keine Hex-Farben, kein rgba/color-mix/inset, kein .sub); Zeilentitel 14 px / 600", () => {
  const css = R("css/v6.css");
  const i = css.indexOf("/* ---------- V9.99."); const ab = css.slice(css.lastIndexOf("zeilentitel-1.0") - 40);
  assert.ok(i > 0 && ab.includes("datei-import-1.0"));
  const nur = ab.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(nur, /#[0-9a-fA-F]{3,8}\b(?![-\w])(?=[;\s,)])|rgba?\(|color-mix|inset|\.sub\b/);
  assert.match(nur, /\.v6-aktionen b \{ font-size: 0.875rem; font-weight: 600; \}/);
  assert.match(nur, /\.v6-aktionen\.v73-zeilen button\.v73-zeile em \{ font-size: 0.875rem; font-weight: 600; \}/);
});
