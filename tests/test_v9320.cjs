/* V9.32.0 (Etappe B4): Lauf-Übungsbibliothek (lauf-uebungen-1.0), Lauf-ABC auf der Uhr als ein Schritt je Übung (lauf-abc-uhr-1.0), «Was mache ich?» (lauf-was-mache-ich-1.0). Nur erfundene Daten. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const LU = require("../js/lauf-uebungen.js");
const V64 = require("../js/v64.js");
const V66 = require("../js/v66.js");
const V73 = require("../js/v73.js");

const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const alleUebungen = () => ["A", "B"].flatMap((g) => V64.LAUF_ABC[g].uebungen);

test("lauf-uebungen-1.0: jede Übung der Lauf-ABC (A und B) hat Zweck, vier Schritte, Hinweise, Fehler und Dosierung", () => {
  assert.equal(LU.VERSIONS.uebungen, "lauf-uebungen-1.0");
  assert.equal(LU.UEBUNGEN.length, 10);
  for (const u of alleUebungen()) {
    const b = LU.uebung(u.id);
    assert.ok(b, `Bibliothek kennt ${u.id}`); assert.equal(b.name, u.name, "Name wie in V64.LAUF_ABC");
    assert.ok(b.zweck.length > 40, u.id + ": Zweck"); assert.equal(b.ablauf.length, 4, u.id + ": vier Schritte");
    assert.ok(b.achten.length >= 3 && b.fehler.length >= 3, u.id + ": Hinweise und Fehler"); assert.match(b.dos, /\d/, u.id + ": Dosierung");
    assert.ok(typeof u.merk === "string" && u.merk.length > 3, u.id + ": Merksatz für die Uhr");
  }
  assert.equal(new Set(LU.UEBUNGEN.map((u) => u.id)).size, 10, "Schlüssel eindeutig");
  assert.ok(LU.GRUPPE.A && LU.GRUPPE.B && LU.ALLGEMEIN);
  assert.equal(LU.finde("Wachschütteln").id, "wachschuetteln"); assert.equal(LU.finde("a skip").id, "a_skip"); assert.equal(LU.finde("Anfersen").id, "glut_kicks"); assert.equal(LU.finde("Planke"), null);
  assert.equal(LU.uebung("gibt_es_nicht"), null);
});

test("lauf-abc-uhr-1.0: Text je Übung für die Uhr – Name zuerst, Dosierung, Merksatz, höchstens 100 Zeichen", () => {
  for (const u of alleUebungen()) {
    const t = V64.abcSchrittText(u);
    assert.ok(t.length <= 100, u.id + ": Länge " + t.length); assert.ok(t.startsWith(u.uhr || u.name), "Name zuerst");
    assert.ok(t.includes(`${u.saetze}×`), u.id + ": Dosierung"); assert.ok(t.includes(u.merk), u.id + ": Merksatz");
  }
  const lang = V64.abcSchrittText({ name: "Sehr langer Übungsname ", saetze: 2, wert: "30 s (15 s je Seite) mit einem sehr langen Zusatz", merk: "und ein Merksatz, der ebenfalls viel zu lang geraten ist und nichts mehr dort verloren hat" });
  assert.ok(lang.length <= 100 && !/\s$/.test(lang), "gekürzt, nie mitten im Wort");
  assert.equal(V64.abcSchrittText(null), "Lauf-ABC");
});

test("lauf-abc-uhr-1.0: im Garmin-Workout ein Schritt je Übung, zusammen so lang wie das Lauf-ABC, Einlauf-Schritte ohne Ziel", () => {
  for (const [vorlage, gruppe, dauer] of [["lauf_vo2", "B", 450], ["lauf_tempo", "A", 360]]) {
    const g = V66.garminWorkout(V66.einheit({ uid: "q", vorlage, dauer: 60, quelle: "eigen" }), {}, { uid: "q" });
    assert.ok(!g.fehler, g.fehler);
    const alle = g.workout.workoutSegments[0].workoutSteps, A = V64.LAUF_ABC[gruppe];
    const st = alle.filter((x) => A.uebungen.some((u) => (x.description || "").startsWith(u.uhr || u.name) && x.stepType.stepTypeKey === "warmup" && /×/.test(x.description)));
    assert.equal(st.length, A.uebungen.length, vorlage + ": ein Schritt je Übung");
    assert.equal(st.reduce((s, x) => s + x.endConditionValue, 0), dauer, vorlage + ": zusammen so lang wie das Lauf-ABC");
    for (const x of st) { assert.equal(x.targetType.workoutTargetTypeKey, "no.target"); assert.ok(x.description.length <= 100); assert.equal(x.endCondition.conditionTypeKey, "time"); }
    assert.ok(g.schritte <= V66.GARMIN_MAX_SCHRITTE, "Zahl der Schritte im Rahmen");
    const nr = alle.map((x) => x.stepOrder); assert.deepEqual(nr, nr.slice().sort((a, b) => a - b), "Reihenfolge der Schritte fortlaufend");
    // die Notiz nennt das Lauf-ABC in einer Zeile (nicht je Übung)
    assert.equal((g.workout.description.match(/Lauf-ABC/g) || []).length, 1, vorlage + ": eine Zeile in der Notiz");
  }
  // lockerer Lauf: unverändert, kein Lauf-ABC
  const l = V66.garminWorkout(V66.einheit({ uid: "q", vorlage: "lauf_locker", dauer: 45, quelle: "eigen" }), {}, { uid: "q" });
  assert.ok(!l.fehler && !JSON.stringify(l.workout).includes("Lauf-ABC"));
});

const zi = (s) => ({ z1: "7:00/km", z2: "6:20/km", vo2: "4:30/km", z3o: "5:05/km", z3: "5:25/km" })[s.key] || null;
const hms = (e) => V73.wasMache(V73.ausTeilen(e), "lauf", zi);

test("lauf-was-mache-ich-1.0: harter Lauf – einlaufen, Lauf-ABC, Serie mit Zielwert, auslaufen (3–5 Zeilen)", () => {
  assert.equal(V73.VERSIONS.wasmache, "lauf-was-mache-ich-1.0");
  const z = hms(V64.einheit("lauf_vo2", {}));
  assert.ok(z.length >= 3 && z.length <= 5, String(z.length));
  assert.match(z[0], /^0:10:00 einlaufen/); assert.match(z[1], /^Lauf-ABC · Koordination · 0:07:30 · 6 Übungen$/);
  assert.match(z[2], /^4 × 0:04:00 hart \(4:30\/km\) \/ 0:03:00 locker traben$/); assert.match(z[z.length - 1], /auslaufen/);
  const t = hms(V64.einheit("lauf_tempo", {}));
  assert.match(t[1], /Beweglichkeit · 0:06:00 · 5 Übungen/); assert.match(t[2], /zügig \(5:25\/km\)/);
});

test("lauf-was-mache-ich-1.0: lockerer Lauf ohne Lauf-ABC; ohne Zielwert steht «locker»; Radfahren sagt einfahren", () => {
  const z = hms(V64.einheit("lauf_locker", { d: 45 }));
  assert.ok(z.length >= 1 && z.length <= 5); assert.ok(!z.some((x) => /Lauf-ABC/.test(x)), "kein Lauf-ABC"); assert.match(z.join(" "), /Grundlage · 6:20\/km/);
  const ohne = V73.wasMache(V73.ausTeilen(V64.einheit("lauf_locker", { d: 45 })), "lauf", null);
  assert.match(ohne[0], /einlaufen · locker/);
  const rad = V73.wasMache([{ typ: "s", art: "ein", key: "z1", s: 600 }, { typ: "s", art: "belastung", key: "z3", s: 1800 }, { typ: "s", art: "aus", key: "z1", s: 300 }], "rad", null);
  assert.match(rad[0], /einfahren/); assert.match(rad[2], /ausfahren/);
  assert.deepEqual(V73.wasMache([], "lauf", null), []);
});

test("lauf-was-mache-ich-1.0: nie mehr als fünf Zeilen, auch bei vielen Abschnitten", () => {
  const baum = [{ typ: "s", art: "ein", key: "z1", s: 300 }]; for (let i = 0; i < 8; i++) baum.push({ typ: "s", art: "belastung", key: i % 2 ? "z3" : "z2", s: 300 + i });
  baum.push({ typ: "s", art: "aus", key: "z1", s: 300 });
  const z = V73.wasMache(baum, "lauf", zi);
  assert.equal(z.length, 5); assert.match(z[0], /einlaufen/); assert.match(z[4], /auslaufen/);
});

test("lauf-uebungen-1.0: Lauf-ABC auf der Einheit-Seite mit Gruppe und Übungsschlüsseln", () => {
  const abc = V73.ausTeilen(V64.einheit("lauf_vo2", {})).find((n) => n.art === "abc");
  assert.equal(abc.gruppe, "B"); assert.deepEqual(abc.uebungen.map((u) => u.id), V64.LAUF_ABC.B.uebungen.map((u) => u.id));
  assert.ok(abc.uebungen.every((u) => LU.uebung(u.id)));
});

test("lauf-uebungen-1.0: Verdrahtung (Skripte, Service Worker, Seite, Blatt)", () => {
  assert.match(R("index.html"), /<script src="js\/lauf-uebungen\.js"><\/script>\s*<script src="js\/lauf-uebungen-ui\.js"><\/script>/);
  assert.match(R("sw.js"), /"js\/lauf-uebungen\.js", "js\/lauf-uebungen-ui\.js"/);
  const ui = R("js/v73-ui.js");
  for (const m of [/data-v73abc/, /data-v73lu/, /function wasMache\(\)/, /wasMache\(\) \+ fokus\(\)/, /window\.LUUI\.uebungBlatt/]) assert.match(ui, m);
  assert.match(R("js/lauf-uebungen-ui.js"), /V59\(\)\.blatt\("lu-uebung"/);
  assert.ok(fs.existsSync(path.join(__dirname, "..", "tools", "durchklick_lauf.py")));
  assert.ok(!/im Zweifel wie im Enduco-Video/.test(ui), "kein Verweis mehr auf das Enduco-Video");
});
