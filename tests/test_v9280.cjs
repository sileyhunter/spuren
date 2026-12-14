/* V9.28.0 jagd-wind-1.0 (Silas 01.12.2026): «Eine Ansicht wie bei Hunterra: beim Orten Kreise mit Distanzringen um mich und die Wetterdaten,
   damit ich sehe, in welche Richtung der Wind geht. Wenn ich die Richtung sehe, genügt das; welcher Posten Sinn macht, entscheide ich selbst.»
   Rein (js/jagd-wind.js) plus Verdrahtung in index.html und sw.js; die Bedienung prüft tools/durchklick_karte.py. Alles erfunden. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const JW = require("../js/jagd-wind.js");
const ROOT = path.join(__dirname, "..");
const lies = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");

const PKT = [9.0, 47.0];   // erfundener Punkt
const peil = (lon1, lat1, lon2, lat2) => {
  const R = Math.PI / 180, dl = (lon2 - lon1) * R;
  const y = Math.sin(dl) * Math.cos(lat2 * R), x = Math.cos(lat1 * R) * Math.sin(lat2 * R) - Math.sin(lat1 * R) * Math.cos(lat2 * R) * Math.cos(dl);
  return ((Math.atan2(y, x) / R) + 360) % 360;
};
const wink = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

test("Kennung und Richtungsnamen", () => {
  assert.equal(JW.VERSION, "jagd-wind-1.0");
  assert.equal(JW.RICHTUNGEN.length, 16);
  assert.equal(JW.name(0), "N"); assert.equal(JW.name(359), "N"); assert.equal(JW.name(90), "O"); assert.equal(JW.name(180), "S"); assert.equal(JW.name(270), "W");
  assert.equal(JW.name(292), "WNW"); assert.equal(JW.name(-90), "W"); assert.equal(JW.name(null), ""); assert.equal(JW.name(undefined), "");
});

test("Wind kommt AUS «von», Geruch und Pfeil gehen in die Gegenrichtung", () => {
  assert.equal(JW.nach(292), 112); assert.equal(JW.nach(200), 20); assert.equal(JW.nach(0), 180); assert.equal(JW.nach(180), 0); assert.equal(JW.nach(350), 170);
  assert.equal(JW.nach(null), null); assert.equal(JW.nach(NaN), null);
});

test("Zielpunkt, Abstand und Ring stimmen auf den Meter", () => {
  const n = JW.ziel(PKT[0], PKT[1], 0, 1000), o = JW.ziel(PKT[0], PKT[1], 90, 1000);
  assert.ok(n[1] > PKT[1] && Math.abs(n[0] - PKT[0]) < 1e-6);
  assert.ok(o[0] > PKT[0] && Math.abs(o[1] - PKT[1]) < 1e-3);
  assert.ok(Math.abs(JW.abstand(PKT[0], PKT[1], n[0], n[1]) - 1000) < 1);
  assert.ok(Math.abs(JW.abstand(PKT[0], PKT[1], o[0], o[1]) - 1000) < 1);
  const r = JW.ring(PKT[0], PKT[1], 300);
  assert.equal(r.length, 73); assert.deepEqual(r[0], r[72]);
  for (const p of r) assert.ok(Math.abs(JW.abstand(PKT[0], PKT[1], p[0], p[1]) - 300) < 1);
  const w = JW.ziel(179.999, 0, 90, 500);                       // über die Datumsgrenze
  assert.ok(w[0] < -179 && w[0] >= -180);
});

test("Geruchsfahne: Wind aus West → Keil nach Ost, zu beiden Seiten ±25°", () => {
  const f = JW.fahne(PKT[0], PKT[1], 270, 400);
  assert.deepEqual(f[0], PKT); assert.deepEqual(f[f.length - 1], PKT);
  const bogen = f.slice(1, -1);
  assert.ok(bogen.length >= 10);
  for (const p of bogen) {
    assert.ok(Math.abs(JW.abstand(PKT[0], PKT[1], p[0], p[1]) - 400) < 1);
    assert.ok(wink(peil(PKT[0], PKT[1], p[0], p[1]), 90) <= 25.2);
  }
  assert.ok(wink(peil(PKT[0], PKT[1], bogen[0][0], bogen[0][1]), 65) < 0.3);
  assert.ok(wink(peil(PKT[0], PKT[1], bogen[bogen.length - 1][0], bogen[bogen.length - 1][1]), 115) < 0.3);
  const s = JW.fahne(PKT[0], PKT[1], 180, 400);                 // aus Süd → nach Nord
  assert.ok(wink(peil(PKT[0], PKT[1], s[Math.floor(s.length / 2)][0], s[Math.floor(s.length / 2)][1]), 0) < 6);
  assert.equal(JW.fahne(PKT[0], PKT[1], null, 400), null); assert.equal(JW.fahne(PKT[0], PKT[1], 270, 0), null);
});

test("Ringe folgen dem Zoom: runde Werte, vier Ringe, weiter weg gröber", () => {
  let letzter = 0;
  for (let z = 18; z >= 6; z--) {
    const r = JW.ringAbstaende(z, 47);
    assert.ok(JW.NETT.includes(r.schritt), "runder Wert bei Zoom " + z);
    assert.deepEqual(r.radien, [1, 2, 3, 4].map((i) => i * r.schritt));
    assert.ok(r.schritt >= letzter, "nie feiner beim Herauszoomen"); letzter = r.schritt;
  }
  const nah = JW.ringAbstaende(17, 47), fern = JW.ringAbstaende(10, 47);
  assert.ok(nah.schritt <= 100 && fern.schritt >= 1000);
  // Bildschirmabstand der Ringe bleibt in der Nähe von 70 px (höchstens Faktor 1.6 daneben)
  for (let z = 17; z >= 8; z--) { const px = JW.ringAbstaende(z, 47).schritt / JW.mProPixel(z, 47); assert.ok(px > 70 / 1.6 && px < 70 * 1.6, `Zoom ${z}: ${px}`); }
});

test("Beschriftung der Ringe", () => {
  assert.equal(JW.beschriftung(50), "50 m"); assert.equal(JW.beschriftung(100), "100 m"); assert.equal(JW.beschriftung(900), "900 m");
  assert.equal(JW.beschriftung(1000), "1 km"); assert.equal(JW.beschriftung(1500), "1.5 km"); assert.equal(JW.beschriftung(2000), "2 km"); assert.equal(JW.beschriftung(2500), "2.5 km");
});

test("Karte: vier Ringe, vier Beschriftungen, Fahne nur mit gültiger Stunde, Fahne reicht bis zum dritten Ring", () => {
  const st = { ok: true, von: 270, v: 2, schwach: false };
  const k = JW.karte(PKT[0], PKT[1], 16, st);
  assert.equal(k.ringe.features.length, 4); assert.equal(k.beschriftungen.length, 4);
  assert.deepEqual(k.ringe.features.map((f) => f.properties.m), [1, 2, 3, 4].map((i) => i * k.schritt));
  assert.equal(k.fahne.features.length, 1);
  const bogen = k.fahne.features[0].geometry.coordinates[0].slice(1, -1);
  assert.ok(Math.abs(JW.abstand(PKT[0], PKT[1], bogen[0][0], bogen[0][1]) - 3 * k.schritt) < 1);
  for (const b of k.beschriftungen) assert.equal(b.text, JW.beschriftung(b.m));
  assert.equal(JW.karte(PKT[0], PKT[1], 16, null).fahne.features.length, 0);
  assert.equal(JW.karte(PKT[0], PKT[1], 16, { ok: false }).fahne.features.length, 0);
  assert.equal(JW.karte(PKT[0], PKT[1], 16, { ok: true, von: 270, v: 0.4, schwach: true }).fahne.features[0].properties.schwach, true);
});

test("Anfrage: nur Open-Meteo, auf zwei Dezimalstellen gerundet, Wind in m/s, kein Schlüssel, nichts Genaueres", () => {
  const u = JW.url(8.54321, 47.37654);   // leck-ok: erfundene Koordinaten
  assert.ok(u.startsWith("https://api.open-meteo.com/v1/forecast?"));
  assert.ok(u.includes("latitude=47.38&longitude=8.54"));
  assert.ok(!u.includes("8.54321") && !u.includes("47.37654") && !/\d\.\d{3,}/.test(u.split("?")[1].split("&hourly")[0]));
  for (const f of ["wind_speed_10m", "wind_direction_10m", "wind_gusts_10m", "temperature_2m", "precipitation_probability"]) assert.ok(u.includes(f), f);
  assert.ok(u.includes("wind_speed_unit=ms") && u.includes("timeformat=unixtime"));
  assert.ok(!/key|token|user|name/i.test(u.replace("temperature_2m", "").replace("precipitation_probability", "")));
});

const ANTWORT = (o) => ({ hourly: Object.assign({
  time: [1000000, 1003600, 1007200, 1010800, 1014400],
  temperature_2m: [-3.0, -3.5, -3.7, -3.6, -3.4], precipitation_probability: [0, 10, 20, 0, 5],
  wind_speed_10m: [1.9, 2.0, 0.4, 0, 3.1], wind_direction_10m: [292, 285, 250, 0, 40], wind_gusts_10m: [4, 5, 2, 0, 7],
}, o || {}) });

test("Antwort lesen: ab der laufenden Stunde, Werte und Gegenrichtung", () => {
  const s = JW.lesen(ANTWORT(), 1003600 + 600);
  assert.equal(s.length, 4); assert.equal(s[0].t, 1003600);
  assert.equal(s[0].v, 2.0); assert.equal(s[0].von, 285); assert.equal(s[0].nach, 105); assert.equal(s[0].temp, -3.5); assert.equal(s[0].regen, 10); assert.equal(s[0].boe, 5);
  assert.equal(s[0].ok, true); assert.equal(s[0].schwach, false);
  assert.equal(JW.lesen(ANTWORT(), 999999)[0].t, 1000000);       // vor der ersten Stunde: ab der ersten
  assert.equal(JW.lesen(ANTWORT(), 1014400 + 5000).length, 1);   // nach der letzten: nur die letzte
});

test("Flaute und Windstille sind keine Richtung; fehlende Werte bleiben unbekannt (nie 0)", () => {
  const s = JW.lesen(ANTWORT(), 1000000);
  assert.equal(s[2].v, 0.4); assert.equal(s[2].schwach, true); assert.equal(s[2].ok, true);
  assert.equal(s[3].v, 0); assert.equal(s[3].von, null); assert.equal(s[3].nach, null); assert.equal(s[3].ok, true);
  const l = JW.lesen(ANTWORT({ wind_speed_10m: [null, 2, 2, 2, 2], wind_direction_10m: [200, null, 200, 200, 200] }), 1000000);
  assert.equal(l[0].v, null); assert.equal(l[0].ok, false); assert.equal(JW.karte(PKT[0], PKT[1], 16, l[0]).fahne.features.length, 0, "ohne Stärke keine Fahne");
  assert.equal(l[1].von, null); assert.equal(l[1].nach, null); assert.equal(l[1].ok, false);
  assert.equal(JW.karte(PKT[0], PKT[1], 16, l[1]).fahne.features.length, 0, "ohne Richtung keine Fahne");
  const k = JW.lesen({ hourly: { time: [1, 2], wind_speed_10m: [1, 1] } }, 1);
  assert.equal(k[0].ok, false); assert.equal(k[0].temp, null);
  assert.throws(() => JW.lesen({}, 1)); assert.throws(() => JW.lesen(null, 1)); assert.throws(() => JW.lesen({ hourly: { time: [] } }, 1));
});

test("höchstens 24 Stundenkarten", () => {
  const t = Array.from({ length: 48 }, (_, i) => 1000000 + i * 3600);
  const r = { hourly: { time: t, wind_speed_10m: t.map(() => 2), wind_direction_10m: t.map(() => 100), temperature_2m: t.map(() => 5) } };
  assert.equal(JW.lesen(r, 1000000).length, 24); assert.equal(JW.lesen(r, 1000000 + 30 * 3600).length, 18);
});

test("Texte: Uhrzeit, Wind, Temperatur, Satz zur Stunde", () => {
  assert.equal(JW.uhr(new Date(2026, 11, 1, 22, 0, 0).getTime() / 1000), "22:00");
  assert.equal(JW.uhr(new Date(2026, 11, 2, 0, 30, 0).getTime() / 1000), "00:00");
  assert.equal(JW.wind(1.94), "1.9 m/s"); assert.equal(JW.wind(null), "–"); assert.equal(JW.temp(-3.04), "−3.0 °C"); assert.equal(JW.temp(12), "12.0 °C"); assert.equal(JW.temp(null), "–");
  const s = JW.lesen(ANTWORT(), 1000000);
  assert.equal(JW.satz(s[0]), "Wind aus WNW (292°), 1.9 m/s. Dein Geruch zieht nach OSO.");
  assert.ok(JW.satz(s[2]).includes("Richtung unsicher")); assert.equal(JW.satz(s[3]), "Windstille.");
  assert.ok(JW.satz({ ok: false }).includes("fehlt")); assert.ok(JW.satz(null).includes("fehlt"));
  assert.ok(JW.HINWEIS.includes("10 m") && JW.HINWEIS.includes("Hangwinde"));
});

test("Neu laden: nach 30 Minuten oder 5 km, sonst nicht", () => {
  const alt = { lon: PKT[0], lat: PKT[1], t: 10000 };
  assert.equal(JW.neuLaden(null, 10000, PKT[0], PKT[1]), true);
  assert.equal(JW.neuLaden(alt, 10000 + 600, PKT[0], PKT[1]), false);
  assert.equal(JW.neuLaden(alt, 10000 + 1801, PKT[0], PKT[1]), true);
  const nah = JW.ziel(PKT[0], PKT[1], 45, 3000), fern = JW.ziel(PKT[0], PKT[1], 45, 6000);
  assert.equal(JW.neuLaden(alt, 10100, nah[0], nah[1]), false); assert.equal(JW.neuLaden(alt, 10100, fern[0], fern[1]), true);
});

test("Datenschutz: Zustimmungstext nennt Dienst und Rundung; nichts Echtes im Modul", () => {
  assert.ok(JW.SATZ.includes("Open-Meteo") && JW.SATZ.includes("1 km") && JW.SATZ.includes("ohne Name"));
  assert.equal(JW.DIENST.wohin, "open-meteo.com");
  const q = lies("js/jagd-wind.js");
  assert.ok(!/SPUREN_PW|passwort|apikey|api_key/i.test(q));
});

test("Verdrahtung: Skript, Knopf, Blatt, Quellen, Zustimmung, Service Worker", () => {
  const h = lies("index.html");
  assert.ok(h.includes('<script src="js/jagd-wind.js"></script>'));
  assert.ok(h.indexOf('<script src="js/jagd-wind.js"></script>') < h.indexOf('<script src="js/karte-ebenen.js"></script>') + 2000, "vor der Hauptlogik geladen");
  assert.ok(/id="btn-wind"/.test(h) && /id="wind-blatt"/.test(h) && /id="wind-karten"/.test(h));
  assert.ok(h.includes('"wind-ringe"') && h.includes('"wind-fahne"'));
  assert.ok(h.includes("JW.url(") && h.includes("JW.lesen(") && h.includes("JW.karte("));
  assert.ok(h.includes("sf.jagdwind"), "eigene Zustimmung und Wahl im Speicher");
  assert.ok(h.includes("JW.SATZ"), "Zustimmungstext aus dem Modul");
  const sw = lies("sw.js");
  assert.ok(sw.includes('"js/jagd-wind.js"') && /const CACHE = "notebook-v9\d+-/.test(sw));   // V9.28.1: der Name wird bei jeder Änderung angehoben, hier nur das Muster
});

test("Verdrahtung: kein Aufruf an Open-Meteo ohne Zustimmung", () => {
  const h = lies("index.html");
  const i = h.indexOf("async function windLaden");
  assert.ok(i > 0, "windLaden vorhanden");
  const kopf = h.slice(i, i + 700);
  assert.ok(/windStand\(\)\.ok|windStand\(\)\.an|zugestimmt/.test(kopf), "prüft die Zustimmung zuerst");
  assert.ok(kopf.indexOf("fetch(") > kopf.search(/zugestimmt|windStand\(\)/), "fetch erst nach der Prüfung");
});
