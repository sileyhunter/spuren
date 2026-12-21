/* V9.99.38 entwicklung-blatt-1.0 – Rechnung für das Blatt «Leistungsentwicklung» (Silas 11.12.2026: «du kannst weiter machen», Etappe 10; Entscheidungen 3, 4 und 22 aus
   `claude/entscheidungen-enduco-10-12-analyse.md`). Reine Rechnung ohne DOM; Aussehen und Bedienung stehen in js/entwicklung-ui.js, die Kurve zeichnet js/kurve.js.
   Nichts hier rechnet neu: Urteil, Median, Unterschied, Intervall und n kommen aus FK.entwicklung (entwicklung-1.0) mit denselben Guards wie die bisherige Seite «Meine Entwicklung»;
   dieses Modul ordnet sie für das Blatt an: Zeilen mit Chip und Unterschied, Messpunkte für die Kurve (welche zählen, welche nicht und warum), Werte je Jahr, Texte hinter «So wurde gerechnet».
   Kein medizinisches Mass und keine Trainingsvorgabe. */
(function () {
  "use strict";
  const node = typeof module === "object" && module.exports;
  const EN = {
    VERSION: "entwicklung-blatt-1.0",
    /** Vergleichszeitraum in Wochen: [Schlüssel, Wochen, Text]. */
    ZEITRAEUME: [["4W", 4, "4 Wochen"], ["12W", 12, "12 Wochen"], ["52W", 52, "52 Wochen"]],
    /** Fenster der Kurve im Detailblatt: [Schlüssel, Tage] (null = alle Messungen). */
    KURVEN: [["3M", 91], ["6M", 182], ["1J", 365], ["Alle", null]],
    REFERENZEN: { vorjahr: "Gleicher Zeitraum im Vorjahr", vorher: "Zeitraum direkt davor", frei: "Frei gewählter Zeitraum" },
    STATUS: {
      verbessert: { wort: "Verbessert", ton: "good" }, stabil: { wort: "Stabil", ton: "muted" }, unklar: { wort: "Unklar", ton: "warn" },
      verschlechtert: { wort: "Verschlechtert", ton: "bad" }, "nicht beurteilbar": { wort: "Nicht beurteilbar", ton: "muted" },
    },
  };
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const dep = () => ({
    ER: node ? require("./erholung.js") : window.ER,
    KV: node ? require("./kurve.js") : window.KV,
    AB: node ? require("./analyse-bausteine.js") : window.AB,
  });
  const zahl = (x, n) => dep().AB.zahl(x, n);
  const metrik = (FK, r) => (FK.EW_METRIKEN && FK.EW_METRIKEN[r.metric]) || { unit: r.unit || "", dec: 0, schwelle: 0 };
  const PACE = { "s/km": "/km", "s/100 m": "/100 m" };
  const mmss = (v) => { let m = Math.floor(v / 60), s = Math.round(v - m * 60); if (s === 60) { m += 1; s = 0; } return `${m}:${String(s).padStart(2, "0")}`; };

  /** Wert in der Anzeigeform der Kennzahl: { text, einheit } (Pace als «5:48» mit «/km», sonst Zahl mit Komma). */
  EN.wert = function (FK, r, v) {
    const m = metrik(FK, r);
    if (!isNum(v)) return { text: "–", einheit: PACE[m.unit] || m.unit };
    if (PACE[m.unit]) return { text: mmss(v), einheit: PACE[m.unit] };
    return { text: zahl(v, m.dec), einheit: m.unit };
  };
  /** Unterschied mit Vorzeichen: { text: «−4», einheit, vz: -1|0|1 }; bei Pace in Sekunden. */
  EN.diff = function (FK, r, d) {
    const m = metrik(FK, r);
    if (!isNum(d)) return { text: "–", einheit: m.unit, vz: 0 };
    const k = Math.pow(10, m.dec || 0), x = Math.round(d * k) / k, a = zahl(Math.abs(x), m.dec || 0);
    return { text: x > 0 ? "+" + a : x < 0 ? "−" + a : "±" + a, einheit: m.unit, vz: x > 0 ? 1 : x < 0 ? -1 : 0 };
  };
  /** Zeitraum und Referenz als Text: «Letzte 12 Wochen» / «Gleicher Zeitraum im Vorjahr». */
  EN.zeitraumName = (w) => `Letzte ${w} Wochen`;
  EN.referenzName = (ref) => EN.REFERENZEN[ref] || EN.REFERENZEN.vorjahr;

  /** Eindeutiger Schlüssel eines Ergebnisses (Kennzahl und Gerätesystem). */
  EN.schluessel = (r) => `${r.metric}${r.sys ? ":" + r.sys : ""}`;
  EN.name = (r) => r.kurz || r.label || r.name || r.metric;
  /** Teilt in bewertbar (verbessert, stabil, unklar, verschlechtert) und offen (nicht beurteilbar); die Reihenfolge der Ergebnisse bleibt. */
  EN.liste = function (ergebnisse) {
    const bewertet = [], offen = [];
    for (const r of ergebnisse || []) (r && r.status && r.status !== "nicht beurteilbar" ? bewertet : offen).push(r);
    return { bewertet, offen };
  };
  /** Zählung der Urteile für die Chips über der Liste, in fester Reihenfolge, nur Zahlen über 0. */
  EN.zaehlung = function (bewertet) {
    return ["verbessert", "stabil", "unklar", "verschlechtert"].map((s) => [s, (bewertet || []).filter((r) => r.status === s).length]).filter((x) => x[1] > 0)
      .map(([s, n]) => ({ status: s, n, wort: EN.STATUS[s].wort, ton: EN.STATUS[s].ton }));
  };
  /** Warum nicht beurteilbar, kurz: «Werte noch Vorschau», «keine Messung», «3 gegen 1 Messungen». */
  EN.offenText = function (r) {
    const n = r.n || { P: 0, R: 0 }, ex = r.ausgeschlossen || {};
    if (ex.vorschau && !n.P && !n.R) return "Werte noch Vorschau";
    if (n.P + n.R === 0) return "keine Messung";
    return `${n.P} gegen ${n.R} Messungen`;
  };
  /** Zeile für die Liste: Name, Chip, Zusatz (Median gegen Median, n), grosse Angabe rechts (Unterschied). */
  EN.zeile = function (FK, r) {
    const S = EN.STATUS[r.status] || EN.STATUS["nicht beurteilbar"], sys = r.sys ? EN.sysText(r.sys) : "";
    const z = { key: EN.schluessel(r), name: EN.name(r), status: r.status, wort: S.wort, ton: S.ton, vorlaeufig: !!r.vorlaeufig };
    if (r.status === "nicht beurteilbar" || !r.median) { z.sub = EN.offenText(r); z.rechts = ""; z.einheit = ""; return z; }
    const p = EN.wert(FK, r, r.median.P), q = EN.wert(FK, r, r.median.R), d = EN.diff(FK, r, r.diff);
    z.sub = `${p.text} gegen ${q.text}${p.einheit ? " " + p.einheit : ""} · n ${r.n.P} gegen ${r.n.R}${r.vorlaeufig ? " · vorläufig" : ""}${isNum(r.ziel) ? ` · Ziel ${zahl(r.ziel, 0)} ${metrik(FK, r).unit}${r.letzter && isNum(r.letzter.v) ? `, zuletzt ${zahl(r.letzter.v, 0)}` : ""}` : ""}`;
    z.rechts = d.text; z.einheit = d.einheit; z.sys = sys;
    return z;
  };
  EN.SYS = { indoor: "Rolle (Zwift)", rennrad: "Rennrad draussen", mtb: "MTB/Gravel draussen", draussen: "draussen" };
  EN.sysText = (s) => EN.SYS[s] || String(s || "");

  /** Grund, warum ein Messpunkt im Vergleich nicht zählt (dieselben Guards wie FK.entwicklung, ohne die Ausreisser-Regel, die nur je Zeitraum rechnet); null = zählt. */
  EN.grund = function (FK, p, opt) {
    const E = Object.assign({}, FK.EW, opt || {}), q = p.q || {};
    if (!isNum(p.v)) return "kein Wert";
    if (q.status === "vorschau") return "noch Vorschau (nicht bestätigt)";
    if (q.nicht) return typeof q.nicht === "string" ? q.nicht : "krank, kurz danach oder Ruhepuls erhöht";
    if (isNum(q.wx) && q.wx >= E.hitze) return `Hitze ab ${E.hitze} °C`;
    if (isNum(q.alt) && q.alt >= E.hoehe) return `Höhe ab ${E.hoehe} m`;
    if (isNum(q.dhr) && Math.abs(q.dhr) > E.dhrMax) return "unruhiger Puls im Block";
    return null;
  };

  /** Fenster der Kurve: { von, bis } (ISO). «Alle»: ab der ersten Messung, mindestens 8 Wochen. */
  EN.fenster = function (FK, heute, key, punkte) {
    const k = EN.KURVEN.find((x) => x[0] === key) || EN.KURVEN[2];
    if (k[1] != null) return { key: k[0], von: FK.addDays(heute, -k[1]), bis: heute };
    const d = (punkte || []).map((p) => p.date).filter(Boolean).sort();
    const von = d.length && d[0] < FK.addDays(heute, -55) ? d[0] : FK.addDays(heute, -56);
    return { key: k[0], von, bis: heute };
  };

  /** Messpunkte im Fenster, alt → neu. art: an (zählt im Zeitraum), ref (zählt in der Referenz), frei (gültig, aber ausserhalb beider Zeiträume),
   *  hohl (zählt nicht, mit grund). linie: die gültigen Punkte für die Kurve. */
  EN.reihe = function (FK, r, fenster) {
    const key = (p) => `${p.id}|${p.date}`, inP = new Set(((r.punkte && r.punkte.P) || []).map(key)), inR = new Set(((r.punkte && r.punkte.R) || []).map(key));
    const alle = (r.alle || []).filter((p) => p && p.date && p.date >= fenster.von && p.date <= fenster.bis).slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const punkte = alle.map((p) => {
      const grund = EN.grund(FK, p), art = grund ? "hohl" : inP.has(key(p)) ? "an" : inR.has(key(p)) ? "ref" : "frei";
      return { iso: p.date, v: p.v, id: p.id, name: p.name, x: p.x, q: p.q || {}, grund, art };
    });
    return { punkte, linie: punkte.filter((p) => !p.grund).map((p) => ({ iso: p.iso, v: p.v })) };
  };
  /** Waagrechte Mediane für die Kurve: Zeitraum und Referenz (nur mit Urteil). */
  EN.mediane = function (r) {
    if (!r.median || !r.zeitraum || !r.referenz) return [];
    return [{ von: r.zeitraum.von, bis: r.zeitraum.bis, v: r.median.P, klasse: "kv-h-an" }, { von: r.referenz.von, bis: r.referenz.bis, v: r.median.R, klasse: "kv-h-ref" }];
  };
  /** Nur die Mediane, deren Zeitraum das Fenster berührt (sonst läge die Skala an einem Wert, den die Kurve gar nicht zeigt). */
  EN.sichtbar = (mediane, fenster) => (mediane || []).filter((m) => m.bis >= fenster.von && m.von <= fenster.bis);
  EN.REF_KURZ = { vorjahr: "Vorjahr", vorher: "Davor", frei: "Referenz" };
  /** Skala für die Kurve aus den sichtbaren Werten und Medianen: KV.ticks mit etwas Luft; Pace und kleine Zahlen bekommen passende Teilstriche. */
  EN.skala = function (reihe, mediane) {
    const KV = dep().KV, zaehlt = reihe.punkte.filter((p) => p.art !== "hohl"), basis = zaehlt.length ? zaehlt : reihe.punkte;   // ausgeschlossene Werte (Hitze, Vorschau …) dehnen die Skala nicht; ausserhalb sitzen sie am Rand
    const v = basis.map((p) => p.v).concat((mediane || []).map((m) => m.v)).filter(isNum);
    if (!v.length) return KV.ticks(0, 1, 3);
    const lo = Math.min(...v), hi = Math.max(...v), pad = (hi - lo) * 0.12 || Math.max(1, Math.abs(hi) * 0.05);
    return KV.ticks(lo - pad, hi + pad, 3);
  };
  /** Beschriftung der Skala: Pace als m:ss, sonst Zahl mit so vielen Nachkommastellen, wie der Teilstrich braucht. */
  EN.achsText = function (FK, r, skala) {
    const m = metrik(FK, r), st = skala.schritt || 1;
    if (PACE[m.unit]) return (v) => mmss(v);
    const dez = st >= 1 && Math.abs(st - Math.round(st)) < 1e-9 ? 0 : st * 10 >= 1 && Math.abs(st * 10 - Math.round(st * 10)) < 1e-9 ? 1 : 2;
    return (v) => zahl(v, Math.max(dez, 0));
  };
  /** Beschriftung am letzten Wert («142» bzw. «5:48»). */
  EN.letzter = function (FK, r, reihe) {
    const l = reihe.linie[reihe.linie.length - 1];
    return l ? { iso: l.iso, v: l.v, text: EN.wert(FK, r, l.v).text } : null;
  };

  /** Werte je Kalenderjahr (wie der bisherige Ausdauertrend): Median, n und mittlere Hälfte aller Messungen der Kennzahl, jüngstes Jahr zuerst. */
  EN.jahre = function (FK, r) {
    const U = FK.util, by = {};
    for (const p of r.alle || []) if (p && p.date && isNum(p.v)) (by[p.date.slice(0, 4)] = by[p.date.slice(0, 4)] || []).push(p.v);
    return Object.keys(by).sort().reverse().map((j) => { const v = by[j]; return { jahr: j, n: v.length, median: U.median(v), q25: v.length >= 4 ? U.quant(v, 0.25) : null, q75: v.length >= 4 ? U.quant(v, 0.75) : null }; });
  };

  /** Kurzer Text zur gewählten Messung: { titel, wert:{text,einheit}, bei, zaehlt }. */
  EN.auswahl = function (FK, r, p) {
    const ER = dep().ER, w = EN.wert(FK, r, p.v);
    let bei = "";
    if (r.metric === "rad200" && isNum(p.x)) bei = `bei ${Math.round(p.x)} W`;
    else if (r.metric === "lauf330" && isNum(p.x)) bei = `bei ${FK.pace(p.x)}/km`;
    else if ((r.metric === "laktat" || r.metric === "hf240") && isNum(p.x)) bei = `bei ${Math.round(p.x)} W`;
    else if ((r.metric === "dauer_rad" || r.metric === "p20_3h") && isNum(p.x)) bei = `bei ${Math.round(p.x)} W`;
    const zaehlt = p.art === "an" ? "Zählt im Vergleich (Zeitraum)" : p.art === "ref" ? "Zählt im Vergleich (Referenz)" : p.art === "frei" ? "Liegt ausserhalb der beiden Vergleichszeiträume" : `Zählt nicht: ${p.grund}`;
    const q = p.q || {}, teile = [isNum(q.n) ? `${q.n} ${q.n === 1 ? "Block" : "Blöcke"}` : "", isNum(q.wx) ? `${zahl(q.wx, 0)} °C` : ""].filter(Boolean);
    return { titel: `${ER.datumLang(p.iso)}${p.name ? " · " + p.name : ""}`, wert: w, bei, zaehlt, teile: teile.join(" · ") };
  };

  const QUELLE = {
    rad200: "FIT-Sekundenwerte, gleichmässige 10-min-Blöcke (eb-1.0), je Aktivität ein Wert; je Gerätesystem getrennt.",
    lauf330: "FIT-Sekundenwerte, gleichmässige 10-min-Blöcke (eb-1.0) auf flacher Strasse, je Aktivität ein Wert; Laufband und Trail zählen nicht.",
    hf240: "Stufentests auf dem Rad: der Puls bei 240 W liegt linear zwischen zwei gemessenen Stufen, nie ausserhalb; je Test ein Wert. Ziel: 145 bpm bei 240 W.",
    laktat: "Bestätigte Stufentests mit demselben Protokoll; der Wert bei fixer Leistung liegt linear zwischen zwei gemessenen Stufen, nie ausserhalb.",
    css: "Eingetragene CSS-Tests (400 m und 200 m); CSS = (T400 − T200) / 2. Die Pace ganzer Einheiten zählt nicht.",
    dauer_rad: "FIT-Sekundenwerte (ermuedung-1.0): je Einheit Puls früh gegen spät bei gleicher Leistung, je Einheit ein Wert.",
    dauer_lauf: "FIT-Sekundenwerte (ermuedung-1.0): je Lauf Puls früh gegen spät bei gleicher Pace, je Lauf ein Wert.",
    p20_3h: "FIT-Sekundenwerte (ermuedung-1.0): beste 20 min ab Stunde 3 gegen die besten frischen 20 min derselben Fahrt.",
    lauf_hf150: "FIT-Sekundenwerte (ermuedung-1.0): Pace in Abschnitten mit 145–155 bpm, flach und gleichmässig, je Lauf der Median.",
  };
  /** Texte hinter «So wurde gerechnet» für eine Kennzahl: [[Titel, Text], …]. */
  EN.rechnung = function (FK, r) {
    const E = FK.EW, m = metrik(FK, r), ex = r.ausgeschlossen || {};
    const NAMEN = { hitze: `Hitze ab ${E.hitze} °C`, hoehe: `Höhe ab ${E.hoehe} m`, drift: "unruhiger Puls im Block", vorschau: "Vorschau (nicht bestätigt)", ausreisser: `Ausreisser (mehr als ${E.madK} MAD vom Median)`, krank: "krank, kurz danach oder Ruhepuls erhöht" };
    const aus = Object.keys(ex).filter((k) => ex[k]).map((k) => `${ex[k]} ${NAMEN[k] || k}`);
    const zr = r.zeitraum && r.referenz ? `${r.zeitraum.von} bis ${r.zeitraum.bis} gegen ${r.referenz.von} bis ${r.referenz.bis}` : "";
    return [
      ["Quelle", QUELLE[r.metric] || "FIT-Sekundenwerte."],
      ["Vergleich", `Median des Zeitraums gegen Median der Referenz${zr ? " (" + zr + ")" : ""}. Je Aktivität zählt ein Wert, damit eine lange Einheit nicht mehrfach zählt. Mindestens ${E.minN} Messungen je Zeitraum${r.testvergleich ? " (bei Tests: je 1, dann höchstens «unklar»)" : ""}.`],
      ["Was nicht zählt", `Hitze ab ${E.hitze} °C, Höhe ab ${E.hoehe} m (draussen), Puls im Block um mehr als ${E.dhrMax} bpm steigend oder fallend, noch nicht bestätigte Werte, kranke Tage und die Tage danach, Ausreisser ab 5 Werten.${aus.length ? " In diesem Vergleich ausgeschlossen: " + aus.join(", ") + "." : ""}`],
      ["Unsicherheit", `90-%-Intervall des Medianunterschieds aus ${E.boot} Bootstrap-Ziehungen mit festem Startwert: gleiche Daten ergeben dasselbe Ergebnis.`],
      ["Urteil", `«Verbessert» oder «Verschlechtert» nur, wenn der Unterschied mindestens die Messschwelle (${zahl(m.schwelle, m.dec || 0)} ${m.unit}) erreicht und das Intervall 0 nicht einschliesst. Unter der Schwelle mit 0 im Intervall: «Stabil», sonst «Unklar». Unter 6 Messungen je Seite: «vorläufig».`],
    ];
  };
  /** Allgemeine Regeln für die Hauptseite hinter «So wurde gerechnet». */
  EN.regeln = function (FK) {
    const E = FK.EW;
    return [
      ["Vergleich", "Jede Aussage vergleicht den Median des Zeitraums mit dem Median der Referenz. Je Aktivität zählt ein Wert (Median ihrer Blöcke), damit eine lange Einheit nicht mehrfach zählt."],
      ["Rad", "Gleichmässige 10-min-Blöcke ab Minute 10 mit Ø 190–210 W; die 30-s-Mittel schwanken höchstens 10 %, fallen nie unter 75 % und enthalten höchstens 3 % ohne Treten. Je Gerätesystem getrennt (Rolle, Rennrad, MTB), nie gemischt."],
      ["Laufen", "10-min-Blöcke ab Minute 10 mit Ø 5:20–5:40/km auf der Strasse, Steigung höchstens ±2 %, höchstens 15 m Anstieg; Laufband und Trail zählen nicht."],
      ["Laktat und CSS", "Laktat: nur bestätigte Stufentests desselben Protokolls, Wert bei fixer Leistung linear zwischen zwei gemessenen Stufen, nie ausserhalb. CSS: nur eingetragene 400/200-m-Tests, CSS = (T400 − T200) / 2. Puls bei 240 W: aus den Stufentests auf dem Rad, linear zwischen zwei gemessenen Stufen (Ziel 145 bpm)."],
      ["Was nicht zählt", `Mindestens ${E.minN} Messungen je Zeitraum (Laktat und CSS: je 1, dann höchstens «unklar»). Ausgeschlossen werden Hitze ab ${E.hitze} °C, Höhe ab ${E.hoehe} m (draussen), Puls im Block um mehr als ${E.dhrMax} bpm steigend oder fallend, kranke Tage und die Tage danach, Ausreisser mehr als ${E.madK} MAD vom Median (ab 5 Werten).`],
      ["Unsicherheit", `90-%-Intervall des Medianunterschieds aus ${E.boot} Bootstrap-Ziehungen mit festem Startwert (gleiche Daten = gleiches Ergebnis).`],
      ["Urteil", "«Verbessert» oder «Verschlechtert» nur, wenn der Unterschied mindestens die Messschwelle erreicht (Puls 3 bpm, Laktat 0,3 mmol/l, CSS 2 s/100 m) und das Intervall 0 nicht einschliesst; unter der Schwelle mit 0 im Intervall «Stabil», sonst «Unklar». Unter 6 Messungen je Seite: «vorläufig»."],
    ];
  };

  if (node) module.exports = EN;
  if (typeof window !== "undefined") window.EN = EN;
})();
