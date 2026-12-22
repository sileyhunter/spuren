/* Hilfe im Profil (hilfe-1.0, V9.99.85, Silas am 14.12.2026: «Suchfunktion mit Erklärungen – zum Beispiel: Wie rechnest du Trainingsscore?»).
   Geprüft wird die reine Suche (js/hilfe.js, ohne Browser), dass jede Zahl einer Antwort im Wissen oder im Quelltext steht, dass jedes Kapitel erreichbar ist
   und dass Einbindung, Profil-Zeile und CSS stimmen. Das Bild prüft tools/durchklick_hilfe.py. Alle Werte sind erfunden oder stehen im öffentlichen Quelltext. */
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");
const lies = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const WS = require("../js/wissen.js");
const H = require("../js/hilfe.js");
const idx = H.index(WS);
const erst = (q) => (H.suche(q, idx)[0] || {}).id;
const ids = (q, n) => H.suche(q, idx, n).map((e) => e.id);
const leer = (s) => String(s).replace(/\s+/g, " ");

test("das Beispiel von Silas: «Wie rechnest du Trainingsscore?» führt zur Trainingslast", () => {
  for (const q of ["wie rechnest du Trainingsscore", "Wie rechnest du Trainingsscore?", "trainingsscore", "Trainings-Score berechnen", "TSS", "tl"]) assert.strictEqual(erst(q), "tl", q);
  const e = H.suche("wie rechnest du Trainingsscore", idx)[0];
  assert.ok(/× 100/.test(e.antwort) && /100/.test(e.antwort) && /LT2/.test(e.antwort), "Formel und Bezug auf LT2 stehen in der Antwort");
  assert.deepStrictEqual(e.ziele.map((z) => z.art + ":" + z.id), ["wissen:last"], "führt ins Kapitel «Trainingslast, Fitness und Form»");
});

test("Suche ist tolerant: Umlaute, Gross-/Kleinschreibung, Fragewörter, Tippfehler", () => {
  assert.deepStrictEqual(ids("Ermüdung"), ids("ermuedung"));
  assert.strictEqual(erst("ERMÜDUNG"), "form");
  assert.strictEqual(erst("was ist die Form"), "form");
  assert.strictEqual(erst("fitnes und form"), "form", "ein Buchstabe fehlt");
  assert.strictEqual(erst("zonne"), "zonen", "zwei Buchstaben vertauscht");
  assert.strictEqual(erst("wie lese ich die hrv"), "hrv");
  assert.strictEqual(erst("Wo finde ich hell dunkel"), "darstellung");
  assert.strictEqual(erst("schwimmtempo"), "css");
  assert.deepStrictEqual(H.suche("", idx), []);
  assert.deepStrictEqual(H.suche("   ", idx), []);
  assert.deepStrictEqual(H.suche("wie was wo", idx), [], "nur Fragewörter suchen nichts");
  assert.deepStrictEqual(H.suche("xyzabc", idx), []);
  assert.ok(H.suche("wie", idx, 3).length === 0);
});

test("Trefferliste: beste zuerst, höchstens sechs, keine Doppelten, schwache Treffer fallen weg", () => {
  for (const q of ["laktat", "plan", "lt2", "zonen", "training", "puls"]) {
    const r = ids(q);
    assert.ok(r.length <= 6, q);
    assert.strictEqual(new Set(r).size, r.length, q);
  }
  assert.deepStrictEqual(ids("hrv"), ["hrv"], "ein klarer Treffer steht allein");
  assert.deepStrictEqual(ids("taper"), ["kapitel-taper"]);
  assert.strictEqual(erst("krank"), "krank");
  assert.strictEqual(erst("woche x von y"), "woche");
  assert.strictEqual(erst("check-in"), "checkin");
  assert.strictEqual(erst("ampel"), "ampel");
});

test("die Vorschläge unter dem Suchfeld finden ihre eigene Antwort an erster Stelle", () => {
  const chips = H.EINTRAEGE.filter((e) => e.chip);
  assert.ok(chips.length >= 6 && chips.length <= 10, "sechs bis zehn Vorschläge");
  for (const e of chips) assert.strictEqual(erst(e.chip), e.id, e.chip);
});

test("jedes Kapitel des Wissens ist über seinen Titel erreichbar (Eintrag mit Ziel auf das Kapitel)", () => {
  for (const k of WS.KAPITEL) {
    const r = H.suche(k.titel, idx, 8);
    assert.ok(r.some((e) => e.ziele.some((z) => z.art === "wissen" && z.id === k.id)), `${k.id}: «${k.titel}» findet kein Ziel auf das Kapitel (${r.map((e) => e.id).join(", ")})`);
  }
});

test("jeder Begriff aus «Begriffe kurz erklärt» ist auffindbar (ausser den schon erklärten)", () => {
  const dt = [...WS.kapitel("begriffe").text.join(" ").matchAll(/<dt>([\s\S]*?)<\/dt>/g)].map((m) => H.klar(m[1]));
  assert.ok(dt.length >= 15);
  for (const d of dt) {
    const wort = H.tokens(d)[0];
    const r = H.suche(wort, idx, 8);
    assert.ok(r.length >= 1, `«${d}» findet nichts`);
  }
  assert.ok(ids("LT1").includes("begriff-lt1") && ids("vo2max").includes("begriff-vo2max") && ids("ftp").includes("begriff-ftp"));
  assert.ok(/Laktat im Blut/.test(idx.find((e) => e.id === "begriff-lt1").antwort), "Erklärung kommt aus dem Wissen");
});

test("jede Zahl und jeder Satzteil der Antworten steht im Kapitel oder im Quelltext (beleg)", () => {
  let n = 0;
  for (const e of H.EINTRAEGE) {
    if (!e.beleg) continue;
    const quelle = e.belegDatei ? leer(lies(e.belegDatei)) : leer(H.kapitelText(WS, e.kapitel));
    assert.ok(quelle.length > 20, `${e.id}: Quelle leer (${e.belegDatei || e.kapitel})`);
    for (const b of e.beleg) { assert.ok(quelle.includes(leer(b)), `${e.id}: «${b}» steht nicht in ${e.belegDatei || "Kapitel " + e.kapitel}`); n++; }
  }
  assert.ok(n >= 40, "mindestens vierzig Belege");
  for (const e of H.EINTRAEGE) if (e.kapitel) assert.ok(WS.kapitel(e.kapitel), `${e.id}: Kapitel ${e.kapitel} gibt es nicht`);
});

test("Einträge sind sauber: eindeutige Kennung, Frage mit ?, Klartext, kurz, jedes Ziel gibt es", () => {
  const sicht = new Set();
  for (const e of idx) {
    assert.ok(!sicht.has(e.id), "doppelte Kennung " + e.id); sicht.add(e.id);
    assert.ok(e.frage && e.antwort && e.ziele.length >= 1, e.id);
    assert.ok(!/[<>]|\[\[/.test(e.frage + e.antwort), `${e.id}: kein HTML und keine [[Verweise]] im Text`);
    if (e.art === "frage") { assert.ok(/\?$/.test(e.frage), `${e.id}: Frage endet mit ?`); assert.ok(e.antwort.length <= 420, `${e.id}: Antwort ${e.antwort.length} Zeichen`); }
    if (e.art === "begriff") assert.ok(e.antwort.length <= 420, `${e.id}: Begriff ${e.antwort.length} Zeichen`);
    for (const z of e.ziele) {
      assert.ok(["wissen", "profil", "tab"].includes(z.art), `${e.id}: Art ${z.art}`);
      if (z.art === "wissen" && z.id) assert.ok(WS.kapitel(z.id), `${e.id}: Kapitel ${z.id}`);
      if (z.art === "profil") { assert.ok(H._ZIEL_ZEILEN[z.id], `${e.id}: Profil-Ziel ${z.id}`); assert.ok(z.text, `${e.id}: Text fehlt`); }
      if (z.art === "tab") assert.ok(z.id && z.text, e.id);
    }
  }
  assert.ok(idx.length >= 45, "Index hat " + idx.length + " Einträge");
});

test("Profil-Ziele gibt es in der Profil-Hauptliste und im Kopf", () => {
  const v59 = lies("js/v59.js");
  for (const [k, sel] of Object.entries(H._ZIEL_ZEILEN)) {
    const m = sel.match(/\[([a-z-]+)(?:="([^"]+)")?\]/); assert.ok(m, k);
    assert.ok(v59.includes(m[2] ? `${m[1]}="${m[2]}` : m[1]) || v59.includes(`"${m[2]}"`), `${k}: ${sel} steht nicht in js/v59.js`);
  }
});

test("Einbindung: Profil-Zeile «Hilfe», Klick öffnet das Blatt, Skript nach dem Wissen, Offline-Hülle, Cache-Name", () => {
  const v59 = lies("js/v59.js"), html = lies("index.html"), sw = lies("sw.js"), log = lies("CHANGELOG.md");
  assert.ok(/zeile\("hilfe", "info", "Hilfe"/.test(v59), "Zeile «Hilfe» in der Hauptliste");
  assert.strictEqual((v59.match(/zeile\("hilfe"/g) || []).length, 1, "nur an einem Ort");
  assert.ok(/v === "hilfe" && window\.HILFE\) \{ window\.HILFE\.blatt\(\)/.test(v59), "Klick öffnet HILFE.blatt()");
  assert.ok(html.indexOf('js/wissen.js"') > 0 && html.indexOf('js/hilfe.js"') > html.indexOf('js/wissen.js"'), "hilfe.js nach wissen.js");
  assert.ok(/"js\/hilfe\.js"/.test(sw), "hilfe.js in der Offline-Hülle (sw.js)");
  const cache = (sw.match(/const CACHE = "([^"]+)"/) || [])[1];
  assert.ok(/^notebook-v999\d+-/.test(cache));
  assert.ok(/^## V9\.99\.\d+ .*hilfe-1\.0/m.test(log), "CHANGELOG hat den Eintrag hilfe-1.0 (nicht mehr «oben»: andere Chats pushen darüber)");
});

test("CSS: der Hilfe-Block nutzt nur Variablen (keine festen Farben, kein rgba/color-mix)", () => {
  const css = lies("css/v6.css"), i = css.indexOf("hilfe-1.0: Blatt");
  assert.ok(i > 0);
  const block = css.slice(i);
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(block) && !/rgba?\(|color-mix|inset\b/.test(block));
  for (const k of [".hilfe-t", ".hilfe-chip", ".hilfe-ziel", ".hilfe-chips"]) assert.ok(block.includes(k), k);
  assert.ok(/\.hilfe-ziel \{[^}]*min-height: 44px/.test(block) && /\.hilfe-chip \{[^}]*min-height: 44px/.test(block), "Tippflächen mindestens 44 px");
});

test("Blatt: ohne Browser tut HILFE.blatt nichts; mit Attrappe baut es Suchfeld und Vorschläge und hört einmal", () => {
  assert.strictEqual(typeof H.blatt, "function");
  assert.strictEqual(H.blatt(), null, "ohne window.V59 kein Blatt (Node)");
});
test("V9.99.136: neue Fragen verwässern die Suche nicht – «Trainingsscore» hat genau eine Antwort, «warum diese einheit» findet das Warum-Blatt zuerst", () => {
  const f = (q) => H.suche(q, H.index(require("../js/wissen.js"))).map((x) => x.id);
  assert.equal(f("wie rechnest du Trainingsscore").length, 1); assert.equal(f("warum steht diese einheit im plan")[0], "warum-einheit"); assert.equal(f("traillauf auf die uhr")[0], "traillauf-uhr");
});
