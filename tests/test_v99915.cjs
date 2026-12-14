// V9.99.15 Rennen: offizielle Zeit und Platz aus der Rangliste (rennen-offiziell-1.0). Alle Werte erfunden.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), cp = require("node:child_process");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const RN = require("../js/rennen.js");

const akt = (id, sport, date, el, dur, t0) => ({ id, sport, date, km: 20, hm: 100, dur, el, hr: 150, t0 });
const lauf = akt("l1", "lauf", "2026-03-01", 5234, 5230, 1000);
const e0 = { id: "lauf-test", name: "Testlauf", datum: "2026-03-01", sport: "lauf", aktivitaeten: ["l1"] };

test("Zeit lesen: h:mm:ss, mit Zehnteln und ohne Stunde; Zehntel werden abgeschnitten", () => {
  assert.equal(RN.zeitLesen("1:27:13"), 5233);
  assert.equal(RN.zeitLesen("1:27:13,4"), 5233);
  assert.equal(RN.zeitLesen("2:51:08,9"), 10268, "abgeschnitten, nicht gerundet");
  assert.equal(RN.zeitLesen(" 27:13 "), 1633);
  assert.equal(RN.zeitLesen("10:00:00.0"), 36000);
  for (const t of ["", "abc", "1:61:00", "1:00:61", "0:30", "49:00:00", "1h27", null, undefined]) assert.equal(RN.zeitLesen(t), null, String(t));
});

test("Prüfung der offiziellen Angaben", () => {
  const ok = (o) => RN.pruefen(Object.assign({}, e0, { offiziell: o }));
  assert.equal(ok({ zeit_s: 5233 }), null);
  assert.equal(ok({ zeit_s: 5233, platz: 83, von: 1000, liste: "Männer", quelle: "Rangliste", kat: { name: "M30-34", platz: 7, von: 90 } }), null);
  assert.equal(RN.pruefen(e0), null, "ohne offizielle Zeit wie bisher");
  for (const o of [{}, { zeit_s: 30 }, { zeit_s: 5233.5 }, { zeit_s: "5233" }, { zeit_s: 5233, platz: 0 }, { zeit_s: 5233, platz: 1.5 }, { zeit_s: 5233, von: 10 },
    { zeit_s: 5233, platz: 10, von: 9 }, { zeit_s: 5233, platz: 1, liste: "" }, { zeit_s: 5233, quelle: "x".repeat(41) }, { zeit_s: 5233, kat: { name: "", platz: 1 } },
    { zeit_s: 5233, kat: { name: "M", platz: 5, von: 4 } }, [], "x"]) assert.ok(ok(o), JSON.stringify(o));
});

test("Rennen mit offizieller Zeit: Zeit, Unterschied zur Aufzeichnung, kein Hinweis auf Abweichung", () => {
  const r = RN.alle({ activities: [lauf], rennen_ergebnisse: [Object.assign({}, e0, { offiziell: { zeit_s: 5233, platz: 83, von: 1010 } })] }, null).rennen[0];
  assert.equal(r.offiziell.zeit_s, 5233);
  assert.equal(r.gesamt_s, 5234, "die Aufzeichnung bleibt erhalten");
  assert.equal(r.diff_s, 1);
  const o = RN.alle({ activities: [lauf], rennen_ergebnisse: [e0] }, null).rennen[0];
  assert.equal(o.offiziell, null); assert.equal(o.diff_s, null);
});

test("Triathlon: der Hinweis «offizielle Zeit kann abweichen» entfällt mit offizieller Zeit", () => {
  const A = [akt("s1", "schwimm", "2026-05-01", 2300, 2300, 1000), akt("r1", "rad", "2026-05-01", 9000, 9000, 3600), akt("l1", "lauf", "2026-05-01", 6000, 6000, 13000)];
  const t = { id: "tri-test", name: "Testtriathlon", datum: "2026-05-01", sport: "triathlon", aktivitaeten: ["s1", "r1", "l1"] };
  const ohne = RN.alle({ activities: A, rennen_ergebnisse: [t] }, null).rennen[0], mit = RN.alle({ activities: A, rennen_ergebnisse: [Object.assign({}, t, { offiziell: { zeit_s: 18300 } })] }, null).rennen[0];
  assert.ok(ohne.hinweise.some((h) => /offizielle Zeit kann/.test(h)));
  assert.ok(!mit.hinweise.some((h) => /offizielle Zeit kann/.test(h)));
  assert.equal(mit.gesamt_s, 18000, "Aufzeichnung: erster Start bis letztes Ende");
});

test("Serien-Zeilen tragen offizielle Zeit, Platz und Teilnehmer", () => {
  const a = akt("m1", "rad", "2024-08-31", 29540, 29000, 1), b = akt("m2", "rad", "2025-08-30", 23584, 22600, 2);
  const S = RN.serien(RN.alle({ activities: [a, b], rennen_ergebnisse: [
    { id: "x24", name: "X 2024", datum: "2024-08-31", sport: "rad", serie: "x", serie_name: "X", aktivitaeten: ["m1"], offiziell: { zeit_s: 29400, platz: 132, von: 347 } },
    { id: "x25", name: "X 2025", datum: "2025-08-30", sport: "rad", serie: "x", serie_name: "X", aktivitaeten: ["m2"] }] }, null).rennen);
  assert.deepEqual(S[0].zeilen.map((z) => [z.off_s, z.platz, z.von]), [[29400, 132, 347], [null, null, null]]);
});

test("Formular → Eintrag: Zeit, Platz, von; Liste, Quelle und Kategorie eines vorhandenen Eintrags bleiben", () => {
  const f = (x) => Object.assign({ name: "Testlauf", datum: "2026-03-01", sport: "lauf", aktivitaeten: ["l1"] }, x);
  const act = [lauf];
  const a = RN.aus(f({ off_zeit: "1:27:13,4", off_platz: "83", off_von: "1010" }), act, []);
  assert.deepEqual(a.eintrag.offiziell, { zeit_s: 5233, platz: 83, von: 1010 });
  const alt = { zeit_s: 5000, platz: 5, von: 50, liste: "Männer", quelle: "Rangliste", kat: { name: "M30-34", platz: 2, von: 9 } };
  const b = RN.aus(f({ id: "lauf-test", off_zeit: "1:27:13", off_platz: "83", off_von: "1010", off_alt: alt }), act, ["lauf-test"]);
  assert.deepEqual(b.eintrag.offiziell, { zeit_s: 5233, platz: 83, von: 1010, liste: "Männer", quelle: "Rangliste", kat: { name: "M30-34", platz: 2, von: 9 } });
  assert.deepEqual(alt, { zeit_s: 5000, platz: 5, von: 50, liste: "Männer", quelle: "Rangliste", kat: { name: "M30-34", platz: 2, von: 9 } }, "der alte Eintrag wird nicht verändert");
  const c = RN.aus(f({ off_zeit: "1:27:13", off_platz: "", off_von: "", off_alt: alt }), act, []);
  assert.deepEqual(c.eintrag.offiziell, { zeit_s: 5233, liste: "Männer", quelle: "Rangliste" }, "ohne Platz fallen von und Kategorie weg");
  const d = RN.aus(f({ off_zeit: "", off_platz: "", off_von: "", off_alt: alt }), act, []);
  assert.equal(d.eintrag.offiziell, undefined, "alles geleert: die offizielle Zeit wird entfernt");
  assert.ok(!("offiziell" in RN.aus(f({}), act, []).eintrag));
  for (const x of [{ off_platz: "83" }, { off_zeit: "abc" }, { off_zeit: "1:27:13", off_platz: "0" }, { off_zeit: "1:27:13", off_platz: "x" }, { off_zeit: "1:27:13", off_von: "50" },
    { off_zeit: "1:27:13", off_platz: "83", off_von: "50" }]) assert.ok(RN.aus(f(x), act, []).fehler, JSON.stringify(x));
});

test("Seite: Kopf, Block, Tabelle und Formular tragen die offizielle Zeit", () => {
  const ui = R("js/rennen-ui.js");
  assert.match(ui, /function offiziellHTML\(r\)/);
  assert.match(ui, /r\.offiziell \? r\.offiziell\.zeit_s : r\.gesamt_s/, "im Kopf steht die offizielle Zeit");
  assert.match(ui, /Offizielle Zeit \$\{RN\(\)\.hms\(o\.zeit_s\)\}/);
  assert.match(ui, /zeile\("Rang"/);
  for (const n of ["off_zeit", "off_platz", "off_von"]) assert.ok(new RegExp(`name="${n}"`).test(ui), n);
  assert.match(ui, /off_alt: r\.offiziell \|\| null/, "beim Ändern bleibt der vorhandene Eintrag erhalten");
  assert.match(ui, /off_zeit: f\.off_zeit, off_platz: f\.off_platz, off_von: f\.off_von, off_alt: f\.off_alt/);
});

test("Seite zeichnet die offizielle Zeit (kleine Attrappe ohne Browser)", () => {
  const html = (() => {
    const U = {}; const win = { RN, V6: { icon: () => "" }, UI: null };
    const src = R("js/rennen-ui.js");
    // Nur die reine Darstellung der Karte prüfen: offiziellHTML als Text aus der Quelle herausschneiden
    const a = src.indexOf("function offiziellHTML(r)"), b = src.indexOf("function rennenHTML(r, offen)");
    const code = src.slice(a, b);
    const esc = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const komma = (n, d) => (Math.round(n * 10 ** (d || 0)) / 10 ** (d || 0)).toString().replace(".", ",");
    const isNum = (x) => typeof x === "number" && isFinite(x);
    const fn = new Function("RN", "esc", "komma", "isNum", code + "; return offiziellHTML;")(() => RN, esc, komma, isNum);
    const r = RN.alle({ activities: [lauf], rennen_ergebnisse: [Object.assign({}, e0, { offiziell: { zeit_s: 5233, platz: 83, von: 1010, liste: "Männer", quelle: "Rangliste", kat: { name: "M30-34", platz: 7, von: 90 } } })] }, null).rennen[0];
    return fn(r);
  })();
  assert.match(html, /Offizielle Zeit 1:27:13/); assert.match(html, /Rang 83 von 1010 \(Männer\)/); assert.match(html, /M30-34: Rang 7 von 90/);
  assert.match(html, /Aufzeichnung 1:27:14 \(\+0:01\)/); assert.match(html, /Quelle: Rangliste/);
});

test("Python: gleiche Regeln beim Einspielen (merge_daily)", () => {
  const py = `
import sys; sys.path.insert(0, "tools")
import merge_daily as m
D = {"activities": [{"id": "l1"}]}
base = {"id": "lauf-test", "name": "Testlauf", "datum": "2026-03-01", "sport": "lauf", "aktivitaeten": ["l1"]}
gut = [None, {"zeit_s": 5233}, {"zeit_s": 5233, "platz": 83, "von": 1000, "liste": "Männer", "quelle": "Rangliste", "kat": {"name": "M30-34", "platz": 7, "von": 90}}]
schlecht = [{}, {"zeit_s": 30}, {"zeit_s": 5233.5}, {"zeit_s": 5233, "platz": 0}, {"zeit_s": 5233, "von": 10}, {"zeit_s": 5233, "platz": 10, "von": 9},
            {"zeit_s": 5233, "liste": ""}, {"zeit_s": 5233, "kat": {"name": "", "platz": 1}}, {"zeit_s": True}, []]
for o in gut:
    r = dict(base);
    if o is not None: r["offiziell"] = o
    assert m.rennen_pruefen(D, r) is None, o
for o in schlecht:
    r = dict(base, offiziell=o)
    assert m.rennen_pruefen(D, r), o
print("PY-OK")`;
  const out = cp.execFileSync("python3", ["-I", "-c", py], { cwd: path.join(__dirname, ".."), encoding: "utf8" });
  assert.match(out, /PY-OK/);
});

test("Demo, Stile nur mit Variablen, Version, CHANGELOG, offene Punkte", () => {
  const idx = R("index.html"), demo = R("demo.html");
  assert.match(idx, /offiziell: \{ zeit_s: Math\.round/); assert.match(demo, /offiziell: \{ zeit_s: Math\.round/);
  const css = R("css/v6.css"), i = css.indexOf("V9.99.15 rennen-offiziell-1.0");
  assert.ok(i > 0);
  const bl = css.slice(i).replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(bl.length > 200 && !/#[0-9a-fA-F]{3,8}\b/.test(bl), "nur Variablen");
  assert.match(R("sw.js"), /const CACHE = "notebook-v99(?:915-rennen-offiziell|917-wochenart-lager|918-coach-fragt|919-ergebnis-liste|920-kopf-klein|921-urlaub|922-einstellungen|923-profil-kopf|924-plan-ort|925-krank-rueckkehr|926-krank-hinweis|927-coach-ueberschuss|928-krank-zyklus|929-coach-genau|930-coach-bild|931-intensitaet|932-ergebnis-bild|933-laktat|934-zyklus-mind|935-umbruch|936-erholung|937-phasenblatt|938-entwicklung|939-planunter|940-umfang|941-heute-enduco|942-reaktionen-ausdauer|943-analyse-grafik|944-profil-liste|945-profil-blaetter|946-rennen-schritte|947-optionen-heute|948-historie|949-rennen-schwimmen|950-laktat-karte|951-bestleistungen|952-schrift-enduco|953-koerper|954-tagebuch|955-karte-einfach|956-plan-qualitaet|957-status-blatt|958-kalender-karten|959-planvergleich|960-einheit-planen|961-technik|962-trainingsdaten|963-plan|964-abschluss|965-karte-bedienung|966-checkin|967-zahlen|968-monitoring|969-planer-reiter|970-analyse|971-karte-skitour-text|972-effizienz|973-wissen-links|974-karte-zaehlung)-2026-12-1[01234]"/);
  assert.match(R("CHANGELOG.md"), /## V9\.99\.15 · 10\.12\.2026 · Rennen: offizielle Zeit und Platz/);
  assert.match(R("docs/offen-nach-v55.md"), /\n325\. \*\*V9\.99\.15 /);
  assert.match(R("docs/anleitung/dateien.md"), /V9\.99\.15 \(Rennen: offizielle Zeit/);
  assert.ok(fs.existsSync(path.join(__dirname, "..", "tools", "durchklick_rennen_ergebnisse.py")));
});
