// Abnahmetests V9.62.0 (Auftrag «Training planen: Z1, Intensität anschreiben, Tests als Vorlage», Teil B): stufentest-vorlage-1.0, fenster-ab-1.0.
// Alle Zonen und Werte der Prüfungen sind erfunden (keine persönlichen Werte im öffentlichen Repository). Aufruf: node --test tests/test_v9620.cjs
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const V64 = require("../js/v64.js");
const V66 = require("../js/v66.js");
const V73 = require("../js/v73.js");
const V94 = require("../js/v94.js");
const V6 = require("../js/v6.js");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const SK = {   // erfundenes Zonenprofil
  rad_w: [{ z: "Z1", von: null, bis: 150 }, { z: "Z2", von: 150, bis: 200 }, { z: "Z3", von: 200, bis: 240 }, { z: "Z4", von: 240, bis: 260 }, { z: "Z5", von: 260, bis: null }],
  lauf_pace: [{ z: "Z1", von: 420, bis: 380 }, { z: "Z2", von: 380, bis: 340 }, { z: "Z3", von: 340, bis: 310 }, { z: "Z4", von: 310, bis: 290 }, { z: "Z5", von: 290, bis: 250 }],
};

/* ---------- B1: eine Quelle für die Stufen ---------- */
test("Protokoll in JS und in tools/workouts.py ist dasselbe (Art, Dauer, Wert je Schritt)", () => {
  const r = spawnSync("python3", ["-I", path.join(__dirname, "..", "tools", "workouts.py"), "--protokolle"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const P = JSON.parse(r.stdout), ART = { ein: "warmup", stufe: "interval", pause: "rest", aus: "cooldown" };
  for (const sp of ["rad", "lauf"]) {
    const js = V64.testSchritte(sp), py = P[sp];
    assert.equal(js.length, py.length, `${sp}: gleich viele Schritte`);
    js.forEach((s, i) => {
      const [k, d, wert] = py[i];
      assert.equal(ART[s.typ], k, `${sp} Schritt ${i + 1}: Art`);
      if (s.typ === "pause") { assert.equal(d, null, "Pause mit Taste"); assert.equal(s.min * 60, V64.TEST_PROTOKOLL.lauf.pause_min * 60); }
      else assert.equal(Math.round(s.min * 60), d, `${sp} Schritt ${i + 1}: Dauer`);
      const w = sp === "rad" ? s.w : s.kmh;
      assert.equal(w === undefined ? null : w, wert === undefined ? null : wert, `${sp} Schritt ${i + 1}: Wert`);
    });
  }
});

test("Rad-Stufentest: 10 min 120 W und 5 min 140 W ohne Laktat, Stufen 160–400 W à 5 min mit Laktat, 10 min Ausfahren; Dauer = Summe bis zur Obergrenze", () => {
  const S = V64.testSchritte("rad");
  assert.deepEqual(S.slice(0, 2).map((x) => [x.typ, x.min, x.w, x.lak]), [["ein", 10, 120, false], ["ein", 5, 140, false]]);
  const stufen = S.filter((x) => x.typ === "stufe");
  assert.deepEqual(stufen.map((x) => x.w), [160, 180, 200, 220, 240, 260, 280, 300, 320, 340, 360, 380, 400]);
  assert.ok(stufen.every((x) => x.min === 5 && x.lak === true));
  assert.deepEqual([S[S.length - 1].typ, S[S.length - 1].min, S[S.length - 1].lak], ["aus", 10, false]);
  assert.equal(V64.testDauer("rad"), 90); assert.equal(V64.einheit("test_rad", {}).dauer, 90);
});

test("Lauf-Stufentest: 8 Stufen von 10,3 bis 17,3 km/h à 4:30 min, nach jeder Stufe eine Pause (Taste), einlaufen und auslaufen je 10 min", () => {
  const S = V64.testSchritte("lauf"), stufen = S.filter((x) => x.typ === "stufe");
  assert.deepEqual(stufen.map((x) => x.kmh), [10.3, 11.3, 12.3, 13.3, 14.3, 15.3, 16.3, 17.3]);
  assert.ok(stufen.every((x) => x.min === 4.5 && x.lak));
  assert.equal(S.filter((x) => x.typ === "pause").length, 7, "keine Pause nach der letzten Stufe");
  assert.deepEqual([S[0].typ, S[0].min, S[S.length - 1].typ, S[S.length - 1].min], ["ein", 10, "aus", 10]);
  assert.equal(V64.testDauer("lauf"), 70); assert.equal(V64.einheit("test_lauf", {}).dauer, 70);
});

test("Test-Vorlagen bleiben Tests: Art «test», keine Last, keine Minuten in den drei Bereichen, Abschnittsart «test», Marke «Test»", () => {
  for (const id of ["test_rad", "test_lauf"]) {
    const e = V64.einheit(id, {});
    assert.equal(e.art, "test"); assert.deepEqual(e.minuten, { locker: 0, mittel: 0, hart: 0 });
    assert.ok(e.teile.every(([k]) => k === "test"), id);
    assert.equal(e.teile.reduce((a, t) => a + t[1], 0), e.dauer);
    assert.equal(e.stufen.length, e.teile.length, "ein Schritt je Abschnitt");
    assert.equal(V94.zoneVon(e.teile).text, "Test", `${id}: Marke bleibt «Test»`);
  }
  assert.equal(V64.einheit("test_css", {}).stufen, undefined, "CSS-Test unverändert");
});

test("Stufen der Einheit: Zielwert, Laktat-Marke und Text je Schritt; Stufen nummeriert", () => {
  const r = V64.einheit("test_rad", {}).stufen, l = V64.einheit("test_lauf", {}).stufen;
  assert.equal(r[0].ziel, "120 W"); assert.equal(r[0].lak, false); assert.match(r[0].text, /kein Laktat/);
  assert.equal(r[2].ziel, "160 W"); assert.equal(r[2].nr, 1); assert.equal(r[2].lak, true); assert.match(r[2].text, /Stufe 1.*30 s/);
  assert.equal(r[r.length - 2].ziel, "400 W"); assert.equal(r[r.length - 2].nr, 13);
  assert.equal(l[1].ziel, "10,3 km/h · 5:50 /km"); assert.equal(l[1].nr, 1); assert.equal(l[2].typ, "pause"); assert.match(l[2].text, /Taste/);
  assert.equal(l[l.length - 2].ziel, "17,3 km/h · 3:28 /km");
  assert.deepEqual(r.filter((x) => x.lak).length, 13); assert.deepEqual(l.filter((x) => x.lak).length, 8);
});

test("Ablauf-Text: Stufen, Obergrenze, «endet früher», Laktat-Zeitpunkt; keine Zahlen aus echten Werten", () => {
  const r = V64.einheit("test_rad", {}), l = V64.einheit("test_lauf", {});
  assert.match(r.ablauf.join(" "), /120 W.*140 W.*kein Laktat/); assert.match(r.ablauf.join(" "), /ab 160 W.*5 min.*\+20 W.*400 W/); assert.match(r.ablauf.join(" "), /endet meist früher/);
  assert.match(l.ablauf.join(" "), /8 Stufen à 4:30 min.*10,3 km\/h.*17,3 km\/h/); assert.match(l.ablauf.join(" "), /höchstens 2 min/); assert.match(l.ablauf.join(" "), /1 % Steigung/);
  assert.match(r.zweck, /ab 160 W/); assert.match(l.zweck, /10,3 km\/h/);
});

test("Einheit-Seite: Stufentest als einzelne Schritte (Einfahren, Stufen mit Zielwert, Pausen, Ausfahren), Zonenfarbe nur mit Profil", () => {
  const e = V64.einheit("test_rad", {}), baum = V73.ausTeilen(e);
  assert.equal(baum.length, 16); assert.deepEqual(baum.map((n) => n.art).slice(0, 3), ["ein", "ein", "test"]); assert.equal(baum[baum.length - 1].art, "aus");
  assert.deepEqual(baum.filter((n) => n.test).map((n) => n.ziel).slice(0, 2), ["160 W", "180 W"]);
  assert.ok(baum.filter((n) => n.test).every((n) => n.lak === true) && baum.filter((n) => !n.test).every((n) => n.lak === false));
  assert.ok(baum.filter((n) => n.test).every((n) => n.zone === null), "ohne Zonenprofil keine Zonenfarbe (nie geraten)");
  const zv = (wert, art) => { const sk = art === "watt" ? SK.rad_w : SK.lauf_pace; const k = V6.zoneVon(wert, sk, art); return k ? k.key : null; };
  const mit = V73.ausTeilen(e, zv).filter((n) => n.test).map((n) => n.zone);
  assert.deepEqual([mit[0], mit[mit.length - 1]], ["z2", "z5"], "Zone aus dem Zielwert: 160 W = Z2, 400 W = Z5 (erfundenes Profil)");
  const l = V73.ausTeilen(V64.einheit("test_lauf", {}), zv), st = l.filter((n) => n.test);
  assert.equal(st.length, 8); assert.equal(l.filter((n) => n.art === "erholung").length, 7);
  assert.equal(st[0].zone, "z2", "10,3 km/h = 5:50/km liegt im erfundenen Profil in Z2"); assert.equal(st[st.length - 1].zone, "z5");
  const o = V73.ausTeilen(V64.einheit("rad_locker", {}));
  assert.ok(o.length && o.every((n) => n.lak === undefined), "andere Vorlagen unverändert");
});

test("Profil: Stufen steigen, Einfahren und Ausfahren niedrig, rote Striche am Ende jeder Stufe (Laktat) – im SVG als eigene Linien", () => {
  const ui = R("js/v64-ui.js"), v73ui = R("js/v73-ui.js");
  assert.match(ui, /function stufenProfil\(e, sk\)/); assert.match(ui, /if \(Array\.isArray\(e\.stufen\) && e\.stufen\.length\) return stufenProfil\(e, sk\)/);
  assert.match(ui, /0\.3 \+ 0\.7 \* \(st\.nr \/ n\)/, "Höhe steigt mit der Stufe");
  assert.match(ui, /e\.art !== "test" \|\| e\.stufen \? W\.profilSVG/, "Einheit-Blatt zeigt das Profil auch beim Test");
  assert.match(v73ui, /marken\.push\(\{ x_s: t \+ w - Math\.min\(15, w \/ 4\) \}\)/); assert.match(v73ui, /marken \}, zeit \}/);
  const p = { balken: [{ x0: 0, w: 600, d: 600, key: "z1", h: 0.2 }, { x0: 600, w: 300, d: 300, key: "z2", h: 0.5 }], marken: [{ x_s: 885 }], breite_s: 900, dauer_s: 900 };
  const svg = V6.profilSVG(p, { h: 40 });
  assert.equal((svg.match(/<line class="profil-lak"/g) || []).length, 1); assert.match(svg, /mit-lak/); assert.match(svg, /Rote Striche: Laktat messen/);
  assert.ok(!/<line/.test(V6.profilSVG({ balken: p.balken, breite_s: 900 }, { h: 40 })), "ohne Marken keine Striche");
  assert.match(R("css/v6.css"), /\.profil \.profil-lak \{ stroke: var\(--bad\)/);
  const mit = (e) => { const out = []; for (let t = 0, i = 0; i < e.stufen.length; i++) { const s = e.stufen[i].min * 60; if (e.stufen[i].lak) out.push(t + s - Math.min(15, s / 4)); t += s; } return out; };
  const m = mit(V64.einheit("test_rad", {})); assert.equal(m.length, 13); assert.ok(m.every((x, i) => i === 0 || x > m[i - 1]));
});

test("Planen-Blatt: Profil der Test-Vorlagen mit dem Zonenprofil der Seite (Liste, Dauerblatt, Vorlagenblatt)", () => {
  const ui = R("js/v66-ui.js");
  assert.equal((ui.match(/P\(\)\.profil\(e, skalen\(\)\)/g) || []).length, 3, "alle drei Stellen reichen das Zonenprofil durch");
  assert.ok(!/P\(\)\.profil\(e\)/.test(ui), "keine Stelle ohne Zonenprofil");
});

test("Test-Vorlagen: im Planen-Ablauf gewählbar, Dauer fest (90 bzw. 70 min), Export bleibt über die Test-Workouts", () => {
  for (const sp of ["rad", "lauf"]) {
    const L = V66.vorlagen(sp), t = L.find((v) => v.id === `test_${sp}`);
    assert.ok(t, sp); assert.equal(V94.stufeVon(`test_${sp}`) === "test" || V94.stufen(L).some((s) => s.k === "test" && s.vorlagen.some((v) => v.id === `test_${sp}`)), true);
  }
  assert.equal(V66.bereich("test_rad").std, 90); assert.equal(V66.bereich("test_lauf").std, 70); assert.equal(V66.bereich("test_rad").fest, true);
  const src = R("js/v66.js");
  assert.equal((src.match(/Tests über die Test-Workouts \(Testkalender\)/g) || []).length, 2, "Die Sperre «Test-Workouts» gilt nur noch für Tests ohne Stufen (V9.64.0: Rad- und Lauf-Stufentest werden gesendet)");
});

/* ---------- B2: Werkzeuge ---------- */
test("tools/workouts.py: Rad ab 160 W bis 400 W, Lauf 8 Stufen; schwellen.py mit Fenster «ab» (Prüfung in tests/test_tools.py)", () => {
  const w = R("tools/workouts.py"), s = R("tools/schwellen.py");
  assert.match(w, /RAD_TEST = \{"einfahren": \(\(600, 120\), \(300, 140\)\), "ab": 160/); assert.match(w, /"bis": 400/); assert.match(w, /"stufen": 8/);
  assert.match(s, /FENSTER_AB = \{"rad": 160\}/); assert.match(s, /def fenster_ab\(t, xs=None\)/); assert.match(s, /startswith\("rad-stufen"\)/);
  assert.match(R("tests/test_tools.py"), /V9\.62\.0 Fenster ab 160 W/);
});

/* ---------- Doku, Version, Stil ---------- */
test("Version und Abnahme nachgeführt: Cache, CHANGELOG, offen Nr. 262, Anleitung, Testliste", () => {
  assert.match(R("sw.js"), /const CACHE = "notebook-v9(?:620-stufentest|630-text-diaet|640-tests-automatisch|650-planer-ruhig|660-start-schneller|670-lange-strecken|680-teilen-netz|690-lauftest-wende|700-werte-im-graf|710-nachher-in-aktivitaet|720-abstecher-weg|730-testumfeld|740-plan-layout|750-anpassung-leise|760-wiedereinstieg|770-coach-auto|780-wetter-plan|790-zeitformat-enduco|800-roboter|810-woche-start|820-quellen-schrift|830-bib-flaeche|850-einheit-roboter|860-plan-einheit|880-heute-schalter|883-brouter-bremse|884-bremse-watchdog|890-plan-anpassung|891-saison-danach|892-skitour-anschluss|900-trainingslager|901-profilbild|902-rennen|903-mtb-anstieg|904-stufentest-plausibel|910-karte-feinschliff|911-szenarien|920-entscheide|930-pause|940-selbst-gefahren|950-plan-enduco|960-register-enduco|970-plan-entwurf|980-kalender-enduco|990-analyse-filter|991-status|992-checkin|993-regler|994-rennen|995-checkin-uebersicht|996-rennen-erfassen|997-status-verlauf|998-trainingsdaten|999-rennen-verlauf|9910-vergleich-enduco|9911-rennen-ueberlagerung|9912-status-aendern|9913-krank-optik|9914-planliste|9915-rennen-offiziell|9917-wochenart-lager|9918-coach-fragt|9919-ergebnis-liste|9920-kopf-klein|9921-urlaub|9922-einstellungen|9923-profil-kopf|9924-plan-ort|9925-krank-rueckkehr|9926-krank-hinweis|9927-coach-ueberschuss|9928-krank-zyklus|9929-coach-genau|9930-coach-bild|9931-intensitaet|9932-ergebnis-bild|9933-laktat|9934-zyklus-mind|9935-umbruch|9936-erholung|9937-phasenblatt|9938-entwicklung|9939-planunter|9940-umfang|9941-heute-enduco|9942-reaktionen-ausdauer|9943-analyse-grafik|9944-profil-liste|9945-profil-blaetter|9946-rennen-schritte|9947-optionen-heute|9948-historie|9949-rennen-schwimmen|9950-laktat-karte|9951-bestleistungen|9952-schrift-enduco|9953-koerper|9954-tagebuch|9955-karte-einfach|9956-plan-qualitaet|9957-status-blatt|9958-kalender-karten|9959-planvergleich|9960-einheit-planen|9961-technik|9962-trainingsdaten|9963-plan|9964-abschluss|9965-karte-bedienung|9966-checkin|9967-zahlen|9968-monitoring|9969-planer-reiter|9970-analyse|9971-karte-skitour-text|9972-effizienz|9973-wissen-links|9974-karte-zaehlung)-/);
  assert.match(R("CHANGELOG.md"), /## V9\.62\.0 · /); assert.match(R("docs/offen-nach-v55.md"), /\b262\. \*\*V9\.62\.0/);
  assert.match(R("CLAUDE.md"), /test_v9620\.cjs/); assert.match(R("docs/anleitung/dateien.md"), /V9\.62\.0/); assert.match(R("docs/anleitung/laktat.md"), /160 W/); assert.match(R("docs/anleitung/technik.md"), /V9\.62\.0/);
});

test("Keine echten Werte in den neuen Teilen (Testdaten erfunden, kein Name, kein Ort)", () => {
  for (const f of ["js/v64.js", "js/v73.js", "js/v64-ui.js", "tools/schwellen.py", "tools/workouts.py"]) assert.ok(!/Deplazes|Chur\b|giacometti/i.test(R(f)), f);
  const neu = R("css/v6.css").split("V9.62.0 stufentest-vorlage-1.0")[1];
  assert.ok(neu && !/#[0-9a-fA-F]{3,8}\b/.test(neu) && !/rgba?\(/.test(neu), "CSS nur mit Variablen");
});
