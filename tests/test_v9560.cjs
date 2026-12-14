// Abnahmetests V9.56.0 (wochenurteil-1.0, tagesform-beleg-1.0): das Urteil über die letzten 7 Tage («zu hart / passt / Luft nach oben») mit Vorschlag und der Beleg, dass die Tagesform
// den Puls bei gleicher Leistung erklärt. Alle Werte erfunden. Aufruf: node --test tests/test_v9560.cjs
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const WU = require("../js/wochenurteil.js");
const TF = require("../js/tagesform.js");
const FK = require("../js/formkurve.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const ST = { m: "muede", i: "mittel", f: "frisch", u: "unklar", k: "krank" };
/** Folge von Tagesformen (älteste zuerst), z. B. "iiiiiiifffiimi" – höchstens 14 Zeichen. */
const tage = (s) => s.split("").map((c, i) => ({ date: `2026-11-${String(i + 1).padStart(2, "0")}`, stufe: ST[c] }));
const LAST = (akut, chron, wochen, min7) => ({ akut, chronisch: chron, wochen: wochen == null ? 4 : wochen, min7: min7 == null ? 600 : min7 });
const U = (s, last) => WU.urteil({ heute: "2026-11-14", tage: tage(s), last: last || LAST(500, 500) });

test("Versionen und Grenzen", () => {
  assert.deepEqual(WU.VERSIONS, { urteil: "wochenurteil-1.0", beleg: "tagesform-beleg-1.0" });
  assert.equal(WU.GRENZE.muedeHart, 3); assert.equal(WU.GRENZE.lastHoch, 1.3); assert.equal(WU.GRENZE.lastSehrHoch, 1.5); assert.equal(WU.GRENZE.weniger, 0.15); assert.equal(WU.GRENZE.mehr, 0.1);
});

test("zu hart: drei müde Morgen (A), zwei müde bei hoher Last (B), ein müder bei sehr hoher Last (C), zwei Wochen ohne frischen Morgen (D)", () => {
  const A = U("iiiiiiiimmmiii"); assert.equal(A.urteil, "zu_hart"); assert.match(A.gruende[0], /^3 müde Morgen in 7 Tagen/);
  const B = U("iiiiiiifiimiim", LAST(700, 500)); assert.equal(B.urteil, "zu_hart"); assert.match(B.gruende[0], /2 müde Morgen bei einer Last von 140 %/);
  const B2 = U("iiiiiiifiimiii", LAST(700, 500)); assert.equal(B2.urteil, "passt", "ein müder Morgen und L = 1,4 genügt nicht");
  const C = U("iiiiiiifiimiii", LAST(800, 500)); assert.equal(C.urteil, "zu_hart"); assert.match(C.gruende[0], /^Müder Morgen bei einer Last von 160 %/);
  const D = U("iiiiiiiiimiiim"); assert.equal(D.urteil, "zu_hart"); assert.match(D.gruende[0], /^Zwei Wochen ohne einen frischen Morgen/); assert.equal(D.gruende.filter((g) => /^Auch die Woche davor/.test(g)).length, 0, "kein doppelter Satz");
  // D braucht auch die Woche davor ohne frischen Morgen
  assert.equal(U("fiiiiiiiimiiim").urteil, "passt");
  assert.equal(U("iiiiiiiiiiiimi").urteil, "passt", "ein müder Morgen, keine Last-Warnung");
});

test("Luft nach oben: kein müder Morgen, mindestens 60 % frisch, Last im Rahmen; sonst passt", () => {
  const L = U("iiiiiiffffffff", LAST(450, 500)); assert.equal(L.urteil, "luft"); assert.equal(L.wort, "Luft nach oben"); assert.match(L.gruende[0], /7 von 7 Morgen frisch, keiner müde, Last im Rahmen deines Schnitts/);
  assert.equal(U("iiiiiifffffiff", LAST(450, 500)).urteil, "luft", "5 von 7 frisch (71 %)");
  assert.equal(U("iiiiiiiiffffii", LAST(450, 500)).urteil, "passt", "nur 4 von 7 frisch (57 %)");
  assert.equal(U("iiiiiiifffffff", LAST(600, 500)).urteil, "passt", "Last 120 %: nicht Luft");
  assert.equal(U("iiiiiiifffffff", LAST(500, 0, 0)).urteil, "luft", "ohne Vergleichslast: nur die Morgen zählen");
  assert.equal(U("iiiiiiifffffmf", LAST(450, 500)).urteil, "passt", "ein müder Morgen: nie Luft");
});

test("noch unklar (zu wenige Morgenwerte) und krank (Zeichen in den letzten 3 Tagen)", () => {
  const u = U("iiiiiiuuuufiuu"); assert.equal(u.urteil, "unklar"); assert.equal(u.vorschlag, null); assert.match(u.gruende[0], /Nur 2 von 7 Tagen mit Morgenwerten/);
  const k = U("iiiiiiiiiiiiik"); assert.equal(k.urteil, "krank"); assert.match(k.gruende[0], /erst gesund werden/); assert.equal(k.vorschlag, null);
  assert.equal(U("iiiiiiikffffff").urteil, "luft", "Krankheit vor mehr als 3 Tagen: das Urteil kommt zurück; der kranke Tag zählt nicht als Morgen");
  assert.equal(WU.urteil(null).urteil, "unklar"); assert.equal(WU.urteil({}).urteil, "unklar");
});

test("Fenster: nur die letzten 7 Tage zählen für die Morgen; die Woche davor nur für die Regel D", () => {
  const u = U("mmmmmmmfffffff"); assert.equal(u.urteil, "luft", "müde Morgen vor mehr als 7 Tagen zählen nicht");
  assert.equal(u.tage.muede, 0); assert.equal(u.vorwoche.muede, 7);
});

test("Vorschlag: konkret mit Minuten, nur aus der Bewegungszeit der 7 Tage; Plan bleibt Sache von Silas", () => {
  const h = U("iiiiiiiimmmiii", LAST(500, 500, 4, 660)); assert.equal(h.vorschlag.art, "weniger"); assert.equal(h.vorschlag.prozent, 15);
  assert.match(h.vorschlag.text, /etwa 15 % weniger Umfang \(≈ 9:20 h statt 11:00 h der letzten 7 Tage\) und eine harte Einheit weniger/); assert.match(h.vorschlag.text, /Die Intervalle bleiben im Plan/);
  assert.equal(h.vorschlag.min, 99);
  const l = U("iiiiiiifffffff", LAST(450, 500, 4, 600)); assert.equal(l.vorschlag.art, "mehr"); assert.match(l.vorschlag.text, /etwa 10 % mehr Umfang \(≈ \+1:00 h\), vorzugsweise locker/);
  const p = U("iiiiiiiiiiimii"); assert.equal(p.vorschlag.art, "gleich"); assert.match(p.vorschlag.text, /^Weiter wie geplant\. An müden Morgen schlägt der Coach/);
  assert.match(h.hinweis, /Einschätzung nach Trainingspraxis/); assert.match(h.hinweis, /Der Plan ändert sich nur, wenn du etwas übernimmst/);
  assert.equal(U("iiiiiiiimmmiii", { akut: 500, chronisch: 500, wochen: 4 }).vorschlag.min, null, "ohne Bewegungszeit keine Minuten");
  assert.ok(!/statt/.test(U("iiiiiiiimmmiii", { akut: 500, chronisch: 500, wochen: 4 }).vorschlag.text));
});

test("Vertrauen und Last: ohne mindestens 3 Vergleichswochen keine Last-Regel", () => {
  assert.equal(U("iiiiiiiiiiiimi", LAST(900, 500, 2)).urteil, "passt", "nur 2 Vergleichswochen: L bleibt unbekannt");
  assert.equal(U("iiiiiiiiiiiimi", LAST(900, 500, 2)).last.verhaeltnis, null);
  assert.equal(U("iiiiiiiiiiiimi", LAST(900, 500, 4)).last.verhaeltnis, 1.8);
  assert.equal(U("iiiiiiiimimiii", LAST(500, 500)).vertrauen, "hoch"); assert.equal(U("iiiiiiiiuuiiii", LAST(500, 500, 2)).vertrauen !== "hoch", true);
});

/* ---------- Verbindung zu den Daten (Formkurve, Tagesform) ---------- */
const mk = (start, n, fn) => Array.from({ length: n }, (_, i) => Object.assign({ date: FK.addDays(start, i) }, fn(i)));
// 120 Tage: bis Tag 69 und ab Tag 100 normale Morgenwerte, dazwischen 30 Tage mit erhöhtem Ruhepuls (müde Morgen); jeden Tag ein Block, an müden Morgen 7 bpm höher
const DD = mk("2026-01-01", 120, (i) => ({ hrv: 80 + ((i * 7) % 5) - 2, rhr: i >= 70 && i < 100 ? 56 : 46 + (i % 3) - 1, sleepH: 7.5 }));
const AC = DD.map((d, i) => ({ id: "a" + i, date: d.date, sport: "rad", tss: 40, mv: 3600, indoor: true, eb: { v: "eb-1.0", art: "rad200", n: 1, w: 200, hr: 140 + ((i * 5) % 3) - 1 + (i >= 70 && i < 100 ? 7 : 0) } }));

test("FK.ampelPruefung liefert die Zeilen mit der Bereitschaft jenes Morgens (für den Beleg)", () => {
  const P = FK.ampelPruefung(DD, AC, [], DD[119].date);
  assert.ok(Array.isArray(P.zeilen) && P.zeilen.length === P.n && P.n > 60);
  assert.ok(P.zeilen.every((z) => z.r && z.r.indikatoren && typeof z.d === "number" && z.date));
  assert.equal(P.v, "ampel-pruefung-1.1");
});

test("Beleg: an müden Morgen höherer Puls bei gleicher Leistung → «belegt»; sonst «offen»; zu kleine Gruppen → «zu_wenig»", () => {
  const P = FK.ampelPruefung(DD, AC, [], DD[119].date), B = WU.beleg(TF, P.zeilen);
  assert.equal(B.v, "tagesform-beleg-1.0"); assert.equal(B.aussage, "belegt"); assert.ok(B.unterschied.bpm > 5 && B.unterschied.bpm > 2 * B.unterschied.se);
  const g = (k) => B.gruppen.find((x) => x.k === k); assert.ok(g("muede").mittel > g("mittel").mittel && g("mittel").mittel > g("frisch").mittel - 0.01 || g("muede").mittel > g("frisch").mittel);
  assert.match(B.text, /An müden Morgen lag dein Puls bei gleicher Leistung im Mittel .* bpm höher als an frischen/);
  assert.equal(B.n, P.n); assert.ok(B.von <= B.bis);
  // ohne Unterschied: «offen»
  const flach = P.zeilen.map((z) => Object.assign({}, z, { d: 0.2 * ((Date.parse(z.date) / 864e5) % 3) }));
  const O = WU.beleg(TF, flach); assert.equal(O.aussage, "offen"); assert.match(O.text, /kein klarer Unterschied/);
  // zu wenige müde Blöcke
  const wenig = P.zeilen.filter((z) => TF.wert(z.r).stufe !== "muede").concat(P.zeilen.filter((z) => TF.wert(z.r).stufe === "muede").slice(0, 3));
  const W = WU.beleg(TF, wenig); assert.equal(W.aussage, "zu_wenig"); assert.equal(W.unterschied, null); assert.match(W.text, /mindestens 5/);
  assert.equal(WU.beleg(TF, []).aussage, "zu_wenig");
});

test("WU.baue: 14 Tage Tagesform, Last der 7 Tage gegen den Schnitt der 4 Wochen davor, Bewegungszeit; mitten in den müden Wochen «zu hart», danach nicht mehr", () => {
  const mitten = WU.baue(FK, TF, DD, AC, [], DD[85].date);
  assert.equal(mitten.urteil, "zu_hart"); assert.equal(mitten.tage.bekannt, 7); assert.ok(mitten.tage.muede >= 3);
  assert.equal(mitten.last.akut, 280); assert.equal(mitten.last.chronisch, 280); assert.equal(mitten.last.verhaeltnis, 1); assert.equal(mitten.last.min7, 420);
  assert.match(mitten.vorschlag.text, /\(≈ 5:55 h statt 7:00 h der letzten 7 Tage\)/);
  const vorher = WU.baue(FK, TF, DD, AC, [], DD[65].date); assert.notEqual(vorher.urteil, "zu_hart");
  assert.equal(WU.baue(FK, TF, [], [], [], "2026-11-14").urteil, "unklar", "ohne Daten: unklar");
});

/* ---------- Seite und Doku ---------- */
test("Seite: Modul vor der Oberfläche geladen, im Service Worker, Heute zeigt die Woche, das Bereitschaft-Blatt den Beleg", () => {
  const html = R("index.html");
  assert.ok(html.indexOf('<script src="js/wochenurteil.js"></script>') > html.indexOf('<script src="js/tagesform.js"></script>'));
  assert.ok(/"js\/wochenurteil\.js"/.test(R("sw.js")));
  const v55 = R("js/v55.js"); assert.ok(/function wochenZeile\(/.test(v55) && /V\.belegHTML = /.test(v55) && /\$\{wochenZeile\(C, F, tag === heute\)\}/.test(v55));
  assert.ok(/class="rg-woche"/.test(v55) && /#plan-einstellungen/.test(v55));
  assert.ok(/class="rg-woche-hin">\$\{C\.esc\(u\.hinweis\)\}/.test(v55), "der ehrliche Hinweis steht sichtbar (nicht als .hint, die man ausblenden kann)");
  assert.ok(/function tagesformBeleg\(/.test(R("js/v5-ui.js")) && /\$\{tagesformBeleg\(\)\}/.test(R("js/v5-ui.js")));
  assert.ok(/\.rg-woche \{/.test(html));
});

test("Doku: Anleitung, Änderungsliste, offene Punkte, Service-Worker-Name", () => {
  assert.match(R("docs/anleitung/plan.md"), /wochenurteil-1\.0/); assert.match(R("docs/anleitung/plan.md"), /tagesform-beleg-1\.0/);
  assert.match(R("CHANGELOG.md"), /V9\.56\.0/); assert.match(R("docs/offen-nach-v55.md"), /255\. \*\*V9\.56\.0/);
  assert.match(R("sw.js"), /const CACHE = "notebook-v9(?:560-wochenurteil|570-ringe-tippen|580-eigene-spuren|590-alltags-puls|591-ro-warnung|600-wetter-wind|610-zone-stufe|620-stufentest|630-text-diaet|640-tests-automatisch|650-planer-ruhig|660-start-schneller|670-lange-strecken|680-teilen-netz|690-lauftest-wende|700-werte-im-graf|710-nachher-in-aktivitaet|720-abstecher-weg|730-testumfeld|740-plan-layout|750-anpassung-leise|760-wiedereinstieg|770-coach-auto|780-wetter-plan|790-zeitformat-enduco|800-roboter|810-woche-start|820-quellen-schrift|830-bib-flaeche|850-einheit-roboter|860-plan-einheit|880-heute-schalter|883-brouter-bremse|884-bremse-watchdog|890-plan-anpassung|891-saison-danach|892-skitour-anschluss|900-trainingslager|901-profilbild|902-rennen|903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-/);
});
