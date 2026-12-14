/* V9.99.41 – Home wie enduco, nur das Aussehen (heute-enduco-1.0): Karten von «Heutiges Training» und Wochenleiste.
   Alle Werte in diesem Test sind erfunden. Die Karten werden in nachgebauter Umgebung ausgeführt (js/v7-ui.js mit Stellvertretern für Seite, Zonen und Plan),
   die Wochenleiste und das CSS werden am Quelltext geprüft; das Bild selbst prüft tools/durchklick_heute_enduco.py (Chrome, Demo). */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { execFileSync } = require("node:child_process");
const R = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

// Polyline (Genauigkeit 1e5) einer kleinen Schleife – erfundene Koordinaten
function polyEncode(pts) {
  const enc = (v) => { v = v < 0 ? ~(v << 1) : v << 1; let s = ""; while (v >= 0x20) { s += String.fromCharCode((0x20 | (v & 0x1f)) + 63); v >>>= 5; } return s + String.fromCharCode(v + 63); };
  let out = "", py = 0, px = 0;
  for (const [x, y] of pts) { const iy = Math.round(y * 1e5), ix = Math.round(x * 1e5); out += enc(iy - py) + enc(ix - px); py = iy; px = ix; }
  return out;
}
function polyDecode(str, prec) {
  const f = Math.pow(10, prec || 5), out = []; let i = 0, lat = 0, lon = 0;
  while (i < str.length) {
    for (let pass = 0; pass < 2; pass++) { let b, sh = 0, r = 0; do { b = str.charCodeAt(i++) - 63; r |= (b & 31) << sh; sh += 5; } while (b >= 32 && i < str.length); const v = r & 1 ? ~(r >> 1) : r >> 1; if (pass === 0) lat += v; else lon += v; }
    out.push([lon / f, lat / f]);
  }
  return out;
}
const SCHLEIFE = Array.from({ length: 41 }, (_, i) => { const t = (i / 40) * 2 * Math.PI; return [8.0 + 0.010 * Math.cos(t), 47.0 + 0.006 * Math.sin(t)]; });

function umgebung(extra) {
  const W = {
    dauerText: (s) => `${Math.round(s / 60)} min`,
    icon: (k) => `<svg data-icon="${k}"></svg>`,
    sportIcon: (k) => `<svg data-sport="${k}"></svg>`,
    zchip: (k) => `<span class="zchip">${k}</span>`,
    profilSVG: (p, o) => `<svg class="profil" data-h="${o && o.h}"></svg>`,
    ZONEN: { z2: { farbe: "#000" } },
  };
  const window = Object.assign({
    V6: W, V7: { profilAusTeile: (t) => ({ balken: t && t.length ? [{}] : [], fokus: [] }) },
    V78: { tagText: (d) => (d === "2026-12-11" ? "Freitag, 11. Dez." : d) },
    TR: { polyDecode, polyEncode },
    V5UI: { C: { iso: () => "2026-12-11", today: 0, D: {} } }, addEventListener() {},
  }, extra || {});
  const sandbox = { window, document: { getElementById: () => null, querySelector: () => null, documentElement: { style: { setProperty() {} } } }, console, setTimeout: () => 0 };
  vm.createContext(sandbox);
  vm.runInContext(R("js/v7-ui.js"), sandbox, { filename: "v7-ui.js" });
  return window.V7UI;
}
const akt = (o) => Object.assign({ id: "a1", sport: "lauf", name: "Lockerer Lauf", date: "2026-12-11", start: "12:05", km: 8.2, mv: 2580, tss: 53 }, o || {});

test("Version, Cache und Dateien: sw.js V9.99.41, Syntax", () => {
  assert.match(R("sw.js"), /const CACHE = "notebook-v99(?:941-heute-enduco|942-reaktionen-ausdauer)-2026-12-11"|const CACHE = "notebook-v99943-analyse-grafik-2026-12-12"|const CACHE = "notebook-v99944-profil-liste-2026-12-12"|const CACHE = "notebook-v99945-profil-blaetter-2026-12-12"|const CACHE = "notebook-v99946-rennen-schritte-2026-12-12"|const CACHE = "notebook-v99947-optionen-heute-2026-12-12"|const CACHE = "notebook-v99948-historie-2026-12-12"|const CACHE = "notebook-v99949-rennen-schwimmen-2026-12-12"|const CACHE = "notebook-v99950-laktat-karte-2026-12-12"|const CACHE = "notebook-v99951-bestleistungen-2026-12-12"|const CACHE = "notebook-v99952-schrift-enduco-2026-12-13"|const CACHE = "notebook-v99953-koerper-2026-12-13"|const CACHE = "notebook-v99954-tagebuch-2026-12-13"|const CACHE = "notebook-v99955-karte-einfach-2026-12-13"|const CACHE = "notebook-v99956-plan-qualitaet-2026-12-13"|const CACHE = "notebook-v99957-status-blatt-2026-12-13"|const CACHE = "notebook-v99958-kalender-karten-2026-12-13"|const CACHE = "notebook-v99959-planvergleich-2026-12-13"|const CACHE = "notebook-v99960-einheit-planen-2026-12-13"|const CACHE = "notebook-v99961-technik-2026-12-14"|const CACHE = "notebook-v99962-trainingsdaten-2026-12-14"|const CACHE = "notebook-v999(?:63-plan|64-abschluss|65-karte-bedienung|66-checkin|67-zahlen|68-monitoring|69-planer-reiter|70-analyse|71-karte-skitour-text|72-effizienz|73-wissen-links|74-karte-zaehlung)-2026-12-14"/);
  for (const f of ["js/v7-ui.js", "js/v6-heute.js", "sw.js"]) execFileSync(process.execPath, ["--check", path.join(__dirname, "..", f)]);
});

test("Kartenspur: Linie aus a.poly als eigenes SVG, ohne Spur leer, kaputte Spur leer", () => {
  const U = umgebung();
  const s = U.spurSVG(akt({ poly: polyEncode(SCHLEIFE) }));
  assert.match(s, /^<svg viewBox="0 0 56 56"[^>]*><path d="M[\d. ]+L/);
  assert.ok(/aria-hidden="true"/.test(s), "reine Zierde, kein Vorlesetext");
  const zahlen = [...s.matchAll(/[ML]([\d.]+) ([\d.]+)/g)].map((m) => [+m[1], +m[2]]);
  assert.ok(zahlen.length >= 2 && zahlen.every(([x, y]) => x >= 0 && x <= 56 && y >= 0 && y <= 56), "alle Punkte liegen im Feld");
  assert.equal(U.spurSVG(akt()), "", "ohne a.poly keine Spur");
  assert.equal(U.spurSVG(akt({ poly: "" })), "");
  assert.equal(U.spurSVG(akt({ poly: polyEncode([[8, 47], [8, 47]]) })), "", "zwei gleiche Punkte = keine Fläche, keine Spur");
  assert.equal(U.spurSVG(null), "");
});

test("Aktivität: Spur links, Datum mit Uhrzeit, leise Zeile, Chip nur mit echter Zahl", () => {
  const U = umgebung();
  const mit = U.aktKarte(akt({ poly: polyEncode(SCHLEIFE), wk: { im_ziel: 60 } }), null);
  assert.ok(/class="card ek-karte v7-akt ek-e"/.test(mit));
  assert.ok(/class="ek-spur" style="--sp:var\(--sp-lauf\)"><svg viewBox/.test(mit), "Spur als Kartenvorschau");
  assert.ok(/<span class="ek-wann">Fr\., 11\. Dez\. 12:05<\/span>/.test(mit), "kurzer Wochentag, Datum, Uhrzeit");
  assert.ok(/<span class="ek-met"><span>8,2 km<\/span><span>43 min<\/span><span>53 TL<\/span><span class="ek-via">Garmin<\/span><\/span>/.test(mit), "km, Dauer, TL, Quelle");
  assert.ok(/class="v7-erledigt ek-ziel"[^>]*>60 % <svg data-icon="haken">/.test(mit), "«60 % ✓» aus a.wk.im_ziel");
  assert.ok(/aria-label="erledigt, 60 Prozent der Workout-Zeit im Zielbereich"/.test(mit));
  assert.ok(/data-ex="a1"/.test(mit) && /aria-label="Aktivität analysieren: Lockerer Lauf"/.test(mit), "Antippen öffnet die Aktivität wie bisher");
  const ohne = U.aktKarte(akt(), null);
  assert.ok(/class="ek-spur ohne"[^>]*><svg data-sport="lauf">/.test(ohne), "ohne Spur: Zeichen der Sportart");
  assert.ok(/class="v7-erledigt">erledigt <svg data-icon="haken">/.test(ohne), "ohne Workout-Auswertung nur «erledigt» – nie eine erfundene Zahl");
  assert.ok(!/ek-ziel/.test(ohne) && !/ %/.test(ohne.replace(/<[^>]+>/g, "")));
  const nan = U.aktKarte(akt({ wk: { im_ziel: null } }), null);
  assert.ok(!/ek-ziel/.test(nan), "null ist keine Zahl");
});

test("Aktivität mit passender Einheit: Zeile mit Titel, «Passt zu deinem Plan» und Balkenprofil", () => {
  const U = umgebung();
  const h = U.aktKarte(akt(), { titel: "Lauf locker", teile: [{ x: 1 }] });
  assert.ok(/<div class="ek-passt"><div><b>Lauf locker<\/b><small>Passt zu deinem Plan · Mein Plan<\/small><\/div><svg class="profil" data-h="22">/.test(h));
  const ohneProfil = U.aktKarte(akt(), { titel: "Lauf locker", teile: [] });
  assert.ok(/ek-passt/.test(ohneProfil) && !/<svg class="profil"/.test(ohneProfil), "ohne Teile nur der Titel");
  assert.ok(!/ek-passt/.test(U.aktKarte(akt(), null)), "ohne Zuordnung keine Zeile");
});

test("Aktivität: Name und Texte werden maskiert", () => {
  const U = umgebung();
  const h = U.aktKarte(akt({ name: '<b onclick="x">Lauf</b>' }), { titel: "<i>Plan</i>", teile: [] });
  assert.ok(!/<b onclick/.test(h) && !/<i>Plan/.test(h) && /&lt;b onclick/.test(h));
});

test("Einheit aus Mein Plan: Titel, leise Zeile, Balken, Quelle klein; Coach-/Ampelmarken und Antippen bleiben", () => {
  const U = umgebung({
    V64UI: { hauptKey: () => null, chip: () => "" },
    V66: { schaetzung: () => ({ km: 5.9, tl: 39, vollstaendig: false }), bezug: () => ({}) },
    V83UI: { marke: () => "gestern 18:00" },
    V64: { montag: () => "2026-12-07" },
  });
  // meinTag braucht den Plan; die Karte fällt ohne Schätzung auf die Dauer zurück – beides ist erlaubt
  const e = { uid: "u1", sport: "lauf", titel: "Lauf locker", dauer: 35, teile: [{ x: 1 }], quelle: "eigen", ampel: { von: "x" } };
  const h = U.einheitKarte(e, "2026-12-11");
  assert.ok(/class="card ek-karte v7-ek ek-e"/.test(h));
  assert.ok(/<div class="ek-titel"><b>Lauf locker<\/b><span class="ek-met"><span>35 min<\/span>/.test(h), "Titel und eine leise Zeile");
  assert.ok(!/ek-zahlen/.test(h), "keine grossen Zahlen mehr");
  assert.ok(/<svg class="profil" data-h="36">/.test(h) && /<p class="ek-quelle">Laufen · Mein Plan · Coach · gestern 18:00 · Ampel<\/p>/.test(h), "Balken, darunter die Quelle mit Coach- und Ampel-Marke");
  assert.ok(/data-v7ek="2026-12-11\|u1"/.test(h));
  const k = U.einheitKarte(e, "2026-12-11", true);
  assert.ok(/class="card ek-karte v7-ek klein"/.test(k) && !/ek-e/.test(k), "die kleine Karte bleibt unverändert (V6-heute ersetzt ihre Klasse für erledigte Einheiten)");
});

test("TL steht mit Einheit in der leisen Zeile (nicht nur die Zahl)", () => {
  const s = R("js/v7-ui.js");
  assert.ok(/zahlen\.map\(\(\[w, l\]\) => `<span>\$\{esc\(w\)\}\$\{l === "TL" \? " TL" : ""\}<\/span>`\)/.test(s));
});

test("Wochenleiste: Buchstabe, Pille, Punkte in Zonenfarbe, Ruhetag, gesperrter Tag, Ring – Daten und Antippen unverändert", () => {
  const s = R("js/v6-heute.js");
  assert.ok(/<span class="wl-wt">\$\{esc\(String\(t\.wt\)\.slice\(0, 1\)\)\}<\/span>\$\{pille\(t\)\}<\/button>/.test(s), "nur der erste Buchstabe des Tages");
  assert.ok(/data-wltag="\$\{esc\(t\.iso\)\}"/.test(s) && /aria-label="\$\{esc\(lab\)\}"/.test(s), "Tag antippen und Vorlesetext bleiben");
  assert.ok(/wl-pille gesperrt[\s\S]*kalenderfrei/.test(s) && /wl-pille ruhe/.test(s) && /wl-pille \$\{art\}/.test(s));
  assert.ok(/V64UI\.hauptKey/.test(s) && /\.slice\(0, 3\)/.test(s) && /class="wl-pu"/.test(s), "Punkte = Hauptzone der geplanten Einheiten (bis 3)");
  assert.ok(/e\.sport !== "kraft"/.test(s), "Krafttraining zählt nicht als Zonenpunkt");
  assert.ok(/ring\(bar\(w\.n_ist, w\.n_woche\)/.test(s) && /ring\(bar\(w\.s_ist, w\.s_woche\)/.test(s), "Ringe für Trainings und Dauer aus denselben Zahlen wie bisher");
  assert.ok(/pathLength="100"/.test(s) && /stroke-dasharray="\$\{p\} 100"/.test(s));
  assert.ok(/wl-kraft/.test(s) && /data-wl-sub/.test(s), "Krafttraining-Zeile und Phase bleiben");
  assert.ok(/W\.woche\(D\.activities, MP0, day/.test(s), "gleiche Woche-Rechnung (V6.woche) wie bisher");
});

test("CSS-Block heute-enduco-1.0: nur Variablen, keine festen Farben (der orange Kreis steht als Variable im ersten :root-Block)", () => {
  const c = R("css/v6.css"), i = c.indexOf("/* ---------- V9.99.41 heute-enduco-1.0"), t = c.slice(i);
  assert.ok(i > 0);
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(t) && !/rgba?\(/.test(t) && !/[;{]\s*inset:/.test(t) && !/color-mix/.test(t), "keine festen Farben, kein inset, kein color-mix");
  assert.ok(/:root \{\n  --wl-heute: #c9430a; --wl-heute-fg: #fff;/.test(c), "der orange Kreis wie bisher, als Variable im ersten :root-Block");
  for (const k of [".ek-e", ".ek-akt", ".ek-spur", ".ek-passt", ".wl-pille", ".wl-pu", ".wl-ring", ".wl-fw"]) assert.ok(t.includes(k), k);
  assert.ok(/:root\[data-theme="light"\] \.ek-spur:not\(\.ohne\) svg/.test(t), "helles Design: Zeichen etwas dunkler");
});

test("Doku: CHANGELOG, offen-nach-v55, dateien.md nennen heute-enduco-1.0", () => {
  assert.ok(/V9\.99\.39/.test(R("CHANGELOG.md")) && /heute-enduco-1\.0/.test(R("CHANGELOG.md")));
  assert.ok(/heute-enduco-1\.0/.test(R("docs/offen-nach-v55.md")));
  assert.ok(/V9\.99\.39/.test(R("docs/anleitung/dateien.md")) && /heute-enduco-1\.0/.test(R("docs/anleitung/dateien.md")));
});
