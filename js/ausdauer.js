/* V9.99.42 ausdauer-blatt-1.0 – Anordnung für das Blatt «Ausdauer und Verpflegung» (Silas 12.12.2026: «weiter», Etappe 11; Entscheidung 19 aus `claude/entscheidungen-enduco-10-12-analyse.md`).
   Reine Anordnung ohne DOM und ohne neue Rechnung: Ermüdungsresistenz (AN.ermuedungRad, AN.dauerleistung), Lange Ausfahrt (FK.longRide, FK.zonenBand), Koppelläufe (FK.findBricks, FK.brickMetrics),
   Train your Gut (FK.fuelingTotals) und Energie langer Einheiten (AN.energie, FK.fuelingTotals) rechnen genau wie die bisherige Seite (js/v5-ausdauer.js, js/v56.js). Dieses Modul macht daraus je Thema eine Zeile
   mit Urteil (Chip) und Kennzahl und ordnet die Werte für die Blätter dahinter. Aufgenommenes steht nur da, wo du es protokolliert hast («nicht protokolliert» ist nie 0 g); Verbrauch und KH-Verbrauch sind
   Schätzungen mit Herkunft. Keine Trainingsvorgabe. Wetter, Höhe, Gelände und Verpflegung der Vergleichsfahrten bleiben unkontrolliert, wie auf der bisherigen Seite. */
(function () {
  "use strict";
  const node = typeof module === "object" && module.exports;
  const AD = {
    VERSION: "ausdauer-blatt-1.0",
    /** Die fünf Themen der Hauptliste: [Schlüssel, Titel, Zusatz solange noch nichts da ist]. */
    THEMEN: [
      ["ermuedung", "Ermüdungsresistenz", "Puls bei gleicher Leistung früh und spät in derselben Fahrt"],
      ["langfahrt", "Lange Ausfahrt", "Watt- und Pulsband für 1–6 Stunden"],
      ["koppel", "Koppelläufe", "Rad, Wechsel, Lauf"],
      ["gut", "Train your Gut", "Kohlenhydrate und Verträglichkeit"],
      ["energie", "Energie und Verpflegung", "Lange Einheiten: aufgenommen und geschätzter Verbrauch"],
    ],
    /** Dauern im Blatt «Lange Ausfahrt» (Stunden) und Systeme [Schlüssel, Text, Kurztext]. */
    DAUERN: [2, 3, 4, 5, 6],
    SYSTEME: [["rennrad", "Rennrad", "Rennrad"], ["mtb", "MTB/Gravel", "MTB"], ["indoor", "Rolle (Zwift)", "Rolle"]],
    ZWECK: "longride",
    /** Anteil der Kohlenhydrate am Verbrauch je Pulszone (Modell, nicht gemessen; wie js/v56.js). */
    KH_ANTEIL: { z1: [0.4, 0.6], z2: [0.6, 0.8], z3: [0.85, 1.0] },
  };
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const dep = () => ({
    FK: node ? require("./formkurve.js") : window.FK,
    AN: node ? require("./analyse.js") : window.AN,
    AB: node ? require("./analyse-bausteine.js") : window.AB,
  });
  const median = (L) => { const v = (L || []).filter(isNum).sort((a, b) => a - b); if (!v.length) return null; const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
  const zahl = (x, n) => dep().AB.zahl(x, n);
  const vz = (x, n) => (!isNum(x) ? "–" : x > 0 ? "+" + zahl(x, n) : x < 0 ? zahl(x, n) : "±" + zahl(0, n));
  const kurz = (iso) => `${+String(iso).slice(8, 10)}.${+String(iso).slice(5, 7)}.`;
  AD.datum = kurz;
  AD.vz = vz;

  /* ------------------------------------------------------------ Ermüdungsresistenz */
  /** Die letzten n Radfahrten mit Sekundenwerten: Puls früh gegenüber spät bei gleicher Leistung und beste 20 Minuten nach 2–5 Stunden (wie die Tabelle der bisherigen Seite). */
  AD.ermuedungFahrten = function (acts, n) {
    const { AN } = dep();
    return (acts || []).filter((a) => a && a.sport === "rad" && a.fr).sort((x, y) => y.date.localeCompare(x.date)).slice(0, n || 10).map((a) => {
      const e = AN.ermuedungRad(a.fr), d = AN.dauerleistung(a.fr), ok = !!(e && e.status === "ok");
      return { id: a.id, date: a.date, name: a.name || "Fahrt", dauer_s: a.mv || a.dur || 0, ok, dhr: ok ? e.dhr : null, frueh_w: ok ? e.frueh[1] : null, spaet_w: ok ? e.spaet[1] : null,
        grund: ok ? "" : (e && e.grund) || "nicht vergleichbar", rel: d ? d.rel : null, temp: a.wx && isNum(a.wx.temperature) ? Math.round(a.wx.temperature) : null, indoor: !!a.indoor };
    });
  };
  /** Zusammenfassung der Fahrten: Zahl, Zahl mit Ergebnis, Median des Pulsanstiegs und Median «beste 20 min nach 3 h» (Anteil der frischen 20 min). */
  AD.ermuedungMittel = function (fahrten) {
    const ok = (fahrten || []).filter((f) => f.ok);
    return { n: (fahrten || []).length, nOk: ok.length, dhr: median(ok.map((f) => f.dhr)), rel3: median((fahrten || []).map((f) => (f.rel ? f.rel[3] : null))) };
  };
  /** Zeile der Hauptliste. ergebnis = Zeile aus EN.zeile (Vergleich Zeitraum gegen Referenz, wie «Leistungsentwicklung») oder null; mittel = AD.ermuedungMittel. */
  AD.zeileErmuedung = function (ergebnis, mittel, zeitraumText) {
    if (!mittel || !mittel.n) return { wort: "Keine Fahrten", ton: "muted", sub: "Fahrten ab 2 Stunden mit Sekundenwerten nötig", rechts: "" };
    const rechts = isNum(mittel.dhr) ? `${vz(mittel.dhr, 1)} bpm` : "";
    const zr = zeitraumText || "Zeitraum";
    if (ergebnis && ergebnis.status && ergebnis.status !== "nicht beurteilbar") return { wort: ergebnis.wort, ton: ergebnis.ton, sub: `${zr}${ergebnis.sys ? " · " + ergebnis.sys : ""}: ${ergebnis.sub}`, rechts };
    if (!mittel.nOk) return { wort: "Noch nicht vergleichbar", ton: "muted", sub: "Keine Fahrt mit gleichmässigen Blöcken früh und spät", rechts };
    // ohne Urteil: die Zahl der Messungen im Vergleich (Zeitraum gegen Referenz) nennen, nicht raten, woran es liegt
    return { wort: "Nicht beurteilbar", ton: "muted", sub: `${mittel.nOk} von ${mittel.n} Fahrten mit Ergebnis${ergebnis && ergebnis.sub ? ` · ${zr} gegen Referenz: ${ergebnis.sub}` : ""}`, rechts };
  };

  /* ------------------------------------------------------------ Lange Ausfahrt */
  /** LT1 auf der Rolle (Watt) aus dem jüngsten Stufentest auf Zwift, sonst null (wie js/v5-ausdauer.js). */
  AD.lt1Indoor = function (D) {
    const t = ((D && D.schwellen || {}).tests || []).filter((x) => x.sport === "rad" && dep().FK.protokollVon(x) === "rad-stufen-120-20-5" && x.lt1 && x.lt1.lo != null).sort((a, b) => b.datum.localeCompare(a.datum))[0];
    return t ? t.lt1.lo : null;
  };
  /** Band für eine Dauer und ein System. opt = { h, system, zweck, heute, fuelLogs (protokollierte Einträge, für den Satz zur Verpflegung) }.
   *  → { h, system, zweck, r (FK.longRide), zb (FK.zonenBand oder null), watt: {lo, hi, quelle, sub}|null, puls: {text, einheit, sub}|null, drift, gruende[], risiken[], basis[] } */
  AD.langfahrt = function (D, opt) {
    const { FK } = dep(), zweck = opt.zweck || AD.ZWECK, h = opt.h, system = opt.system;
    const lt1 = system === "indoor" ? AD.lt1Indoor(D) : null;
    const r = FK.longRide((D && D.activities) || [], { stunden: h, zweck, system, heute: opt.heute, lt1 });
    const zb = FK.ZONENBAND.zwecke.includes(zweck) && FK.zonenBand ? FK.zonenBand((D && D.zonen) || [], opt.heute, h) : null;
    let watt = null;
    if (zb) watt = { lo: zb.lo, hi: zb.hi, quelle: "zonen", sub: `aus deinem Zonenprofil · Z2 ${zb.z2[0]}–${zb.z2[1]} W, bei 1 h oben, ab 5 h unten in Z2` };
    else if (r.watt) watt = { lo: r.watt.lo, hi: r.watt.hi, quelle: "beobachtet", sub: `aus deinen Fahrten abgeleitet · ${r.status}` };
    // Laut Zonenprofil gelten die Watt für die Rolle: draussen bleibt der Puls die Grenze, keine Umrechnung (wie js/v5-ausdauer.js)
    const warnung = zb && system !== "indoor" && /zwift|rolle/i.test(zb.geraet || "")
      ? `Laut Zonenprofil gelten die Watt für die ${zb.geraet}. Draussen bleibt der Puls die Grenze${zb.puls_max ? ` (höchstens ${zb.puls_max} bpm)` : ""}, bis eine Vergleichsfahrt zeigt, wie dein Leistungsmesser draussen und die Rolle zueinander stehen – keine Umrechnung.` : null;
    let puls = null, pulsBeob = null;
    if (zb && zb.puls_max) puls = { text: `≤ ${zb.puls_max}`, einheit: "bpm", sub: `Oberes Ende von Z2 (${zb.profil}); am Rad nach Watt steuern, der Puls ist nur die Obergrenze` };
    if (r.puls) { const b = { text: `${r.puls.lo}–${r.puls.hi}`, einheit: "bpm", sub: "beobachtet in deinen Fahrten" }; if (puls) pulsBeob = b; else puls = b; }
    const drift = r.puls ? { text: vz(r.puls.drift_bpm, 1), einheit: "bpm", sub: `Pulsanstieg in der 2. Hälfte · Entkopplung im Median ${zahl(r.puls.entkopplung_median, 1)} %` } : null;
    const basis = r.basis || [], fu = opt.fuelLogs || [];
    const noFuel = basis.filter((b) => !fu.some((e) => e.activity_id === b.id && e.status !== "nicht protokolliert")).length, hot = basis.filter((b) => b.wx && isNum(b.wx.temperature) && b.wx.temperature >= 25).length;
    const risiken = [
      system !== "indoor" ? "Draussen: Leistung mit deinem Leistungsmesser; nie mit Zwift-Watt mischen (keine Umrechnung)." : "Rolle: Raumtemperatur und Ventilator verändern den Puls stark.",
      basis.length ? `Wetter bekannt bei ${basis.filter((b) => b.wx).length} von ${basis.length} Fahrten${hot ? `, davon ${hot} ab 25 °C` : ""}. Hitze hebt den Puls bei gleicher Leistung.` : null,
      "Höhe und Gelände sind nicht berücksichtigt (keine verlässlichen Daten je Abschnitt).",
      basis.length ? `Fueling protokolliert bei ${basis.length - noFuel} von ${basis.length} Fahrten.` : null,
    ].filter(Boolean);
    return { h, system, zweck, r, zb, watt, puls, pulsBeob, drift, warnung, maxDec: (FK.ZWECK[zweck] || {}).maxDec, gruende: r.gruende || [], risiken, basis };
  };
  AD.zeileLangfahrt = function (lf, std) {
    const t = `${std ? std(lf.h) : lf.h + " h"}`, sys = (AD.SYSTEME.find((s) => s[0] === lf.system) || [])[2] || lf.system;
    if (!lf.watt) return { wort: "Nicht bestimmbar", ton: "warn", sub: `${t} · ${sys}: ${(lf.gruende[0] || "zu wenige passende Fahrten")}`, rechts: "" };
    if (lf.warnung) return { wort: "Zonen gelten für die Rolle", ton: "warn", sub: `${t} · ${sys} · draussen ist der Puls die Grenze${lf.puls ? ` (${lf.puls.text} bpm)` : ""}`, rechts: `${lf.watt.lo}–${lf.watt.hi} W` };
    return { wort: lf.watt.quelle === "zonen" ? "Aus deinen Zonen" : lf.r.status === "bestimmbar" ? "Aus deinen Fahrten" : "Vorläufig", ton: lf.watt.quelle === "zonen" ? "good" : lf.r.status === "bestimmbar" ? "good" : "warn",
      sub: `${t} · ${sys}${lf.puls ? ` · Puls ${lf.puls.text} bpm` : ""}`, rechts: `${lf.watt.lo}–${lf.watt.hi} W` };
  };

  /* ------------------------------------------------------------ Koppelläufe */
  /** Rad-Lauf-Folgen mit höchstens maxMin Wechsel (ohne die getrennten), die neuesten n mit Kennzahlen. A = Map Aktivitäts-ID → Aktivität; entscheide = deine Koppel-Entscheidungen. */
  AD.koppel = function (acts, A, entscheide, maxMin, n) {
    const { FK } = dep(), pairs = FK.findBricks(acts || [], { maxMin: maxMin || 45, entscheide: entscheide || [] });
    const live = pairs.filter((p) => p.status !== "getrennt");
    const zeilen = live.slice(0, n || 12).map((p) => {
      const b = A.get(p.bike), r = A.get(p.run); if (!b || !r) return null;
      const m = FK.brickMetrics(b, r, p);
      return { key: `${p.bike}|${p.run}`, date: b.date, wechsel_min: m.wechsel_min, direkt: !!p.direkt, status: p.status, lang: p.fenster === "lang" && !p.direkt, genau: !!p.genau, mehrsport: !!p.mehrsport,
        rad: m.rad, lauf: m.lauf, km: r.km, hinweise: m.hinweise || [], pace05: m.lauf.pace_0_5, anstieg: m.lauf.hr_anstieg, p, b, r, m };
    }).filter(Boolean);
    return { alle: pairs.length, live: live.length, direkt: live.filter((p) => p.direkt).length, zeilen, maxMin: maxMin || 45, laeufe: new Set(live.map((p) => p.run)),
      wechsel: median(zeilen.map((z) => z.wechsel_min)), pace05: median(zeilen.map((z) => z.pace05)), anstieg: median(zeilen.map((z) => z.anstieg)) };
  };
  AD.zeileKoppel = function (kp, pace) {
    if (!kp || !kp.live) return { wort: "Keine Koppelläufe", ton: "muted", sub: `Kein Lauf höchstens ${kp ? kp.maxMin : 45} min nach einer Radeinheit gefunden`, rechts: "" };
    const l = kp.zeilen[0], rest = l ? `Letzter ${kurz(l.date)} · Wechsel ${zahl(l.wechsel_min, 0)} min${isNum(l.pace05) ? ` · Lauf 0–5 min ${pace(l.pace05)} /km` : ""}` : "";
    return { wort: kp.direkt ? `${kp.direkt} direkt` : "Nur Kandidaten", ton: kp.direkt ? "good" : "muted", sub: rest, rechts: String(kp.live) };
  };

  /* ------------------------------------------------------------ Train your Gut */
  /** Einträge der Verpflegung: Einträge aus Garmin («fg-…») treten zurück, wenn du für dieselbe Einheit selbst etwas erfasst hast; neueste zuerst. */
  AD.fuelingListe = function (alle) {
    const istG = (e) => String(e.id || "").startsWith("fg-"), eigene = new Set((alle || []).filter((e) => e.activity_id && !istG(e)).map((e) => e.activity_id));
    const verdeckt = (alle || []).filter((e) => istG(e) && eigene.has(e.activity_id));
    return { logs: (alle || []).filter((e) => !verdeckt.includes(e)).sort((a, b) => (b.date || "").localeCompare(a.date || "")), verdeckt: verdeckt.length };
  };
  AD.zielBereich = function (txt) { const m = /^(\d+)\s*[–-]\s*(\d+)$/.exec(String(txt || "").trim()); return m ? [+m[1], +m[2]] : null; };
  /** Zeilen und Zusammenfassung für Train your Gut. logs = AD.fuelingListe(...).logs; A = Map ID → Aktivität; sport = "" | "rad" | "lauf"; ziel = Text «60–90» oder null. */
  AD.gut = function (logs, A, sport, ziel) {
    const { FK } = dep(), dauer = (e) => { const a = A.get(e.activity_id); return e.dauer_s || (a ? a.mv || a.dur : null); };
    const L = (logs || []).filter((e) => !sport || e.sport === sport);
    const zeilen = L.map((e) => {
      const t = FK.fuelingTotals(e, dauer(e)), a = A.get(e.activity_id), g = (e.gi || []).map((x) => x.schwere).filter(isNum);
      return { id: e.id, date: e.date, name: a ? a.name : e.titel || "ohne Aktivität", sport: e.sport, proto: e.status !== "nicht protokolliert", kh_g: t.kh_g, kh_min_g: t.kh_min_g, kh_g_h: t.kh_g_h, ml_h: t.ml_h, na_mg_h: t.na_mg_h,
        gi: g.length ? Math.max(...g) : null, status: t.status, e, t, a };
    });
    const proto = zeilen.filter((z) => z.proto), mitRate = proto.filter((z) => isNum(z.kh_g_h)), gis = proto.map((z) => z.gi).filter(isNum), bereich = AD.zielBereich(ziel);
    // V9.99.123 (Plan-Prüfung 4.4, anteil-alle-60-1.0): «protokolliert» zählt gegen ALLE Rad- und Laufeinheiten ab 60 Minuten, nicht nur gegen die mit Eintrag («11 von 11»).
    const einh = Array.from(A && A.values ? A.values() : []).filter((a) => a && ["rad", "lauf"].includes(a.sport) && (a.mv || a.dur || 0) >= 3600 && (!sport || a.sport === sport));
    const mit = new Set(proto.map((z) => String(z.e.activity_id)));
    const nEinh = einh.length, nMit = einh.filter((a) => mit.has(String(a.id))).length;
    return { zeilen, n: zeilen.length, nProto: proto.length, nEinh, nMit, nRate: mitRate.length, medianKH: median(mitRate.map((z) => z.kh_g_h)), maxGI: gis.length ? Math.max(...gis) : null, nGI: gis.filter((x) => x > 0).length, bereich, ziel: ziel || null };
  };
  AD.zeileGut = function (g) {
    if (!g || !g.n) return { wort: "Noch nichts", ton: "muted", sub: "Noch keine Einträge zur Verpflegung. Fehlende Einträge zählen nie als 0 g", rechts: "" };
    if (!g.nProto) return { wort: "Nicht protokolliert", ton: "muted", sub: `${g.n} Einheiten ohne Eintrag zu Kohlenhydraten`, rechts: "" };
    const m = g.medianKH, gi = g.maxGI == null ? "" : g.nGI ? ` · Magen: Beschwerden in ${g.nGI} von ${g.nProto}` : " · keine Magenbeschwerden";
    const sub = `${g.nEinh ? `${g.nMit} von ${g.nEinh} Einheiten ab 60 Min.` : `${g.nProto} von ${g.n} Einheiten`} protokolliert${gi}`, b = g.bereich;
    if (!isNum(m)) return { wort: "Ohne Rate", ton: "muted", sub, rechts: "" };
    const wort = b ? (m < b[0] ? "Unter deinem Bereich" : m > b[1] ? "Über deinem Bereich" : "Im Bereich") : "Protokolliert", ton = b ? (m < b[0] || m > b[1] ? "warn" : "good") : "good";
    return { wort, ton, sub, rechts: `Ø ${zahl(m, 0)} g/h` };
  };

  /* ------------------------------------------------------------ Energie und Verpflegung langer Einheiten */
  /** Richtwert für die Zufuhr nach Dauer (allgemeine Empfehlung, wie auf der bisherigen Seite). */
  AD.richtwert = function (h) { return h >= 2.5 ? { text: "bis 90 g/h", max: 90 } : h >= 2 ? { text: "bis 60 g/h", max: 60 } : h >= 1 ? { text: "ca. 30 g/h", max: 30 } : { text: "–", max: null }; };
  /** Die letzten n Einheiten ab 90 Minuten (Rad, Laufen). logs = Einträge ohne «nicht protokolliert». */
  AD.energie = function (acts, logs, n) {
    const { FK, AN } = dep(), K = AD.KH_ANTEIL;
    const lang = (acts || []).filter((a) => a && (a.mv || a.dur || 0) >= 5400 && ["rad", "lauf"].includes(a.sport)).slice(-(n || 8)).reverse();
    const zon = (a) => { const z = a.zones || [], s = z.reduce((x, y) => x + (y || 0), 0); return s ? { z1: ((z[0] || 0) + (z[1] || 0)) / s, z2: (z[2] || 0) / s, z3: ((z[3] || 0) + (z[4] || 0)) / s } : null; };
    return lang.map((a) => {
      const E = AN.energie(a, null), log = (logs || []).find((l) => l.activity_id === a.id && !String(l.id || "").startsWith("fg-")) || (logs || []).find((l) => l.activity_id === a.id);
      const t = log ? FK.fuelingTotals(log, a.mv || a.dur) : null, z = zon(a), dauer = a.mv || a.dur, h = dauer / 3600;
      let kh = null;
      if (E.kcal && z) {
        const f = (i) => (z.z1 * K.z1[i] + z.z2 * K.z2[i] + z.z3 * K.z3[i]);
        kh = [Math.round(f(0) * E.kcal[0] / 4.1 / h), Math.round(f(1) * E.kcal[1] / 4.1 / h)];
      }
      const rw = AD.richtwert(h), rate = t && isNum(t.kh_g_h) ? t.kh_g_h : null;
      return { id: a.id, date: a.date, name: a.name || "Einheit", sport: a.sport, dauer_s: dauer, aufgenommen: rate, protokolliert: !!t, status: t ? t.status : "nicht protokolliert", kcal: E.kcal, kcal_quelle: E.quelle, kh, richtwert: rw.text, richtwert_max: rw.max };
    });
  };
  AD.zeileEnergie = function (liste) {
    if (!liste || !liste.length) return { wort: "Keine langen Einheiten", ton: "muted", sub: "Rad oder Laufen ab 90 Minuten", rechts: "" };
    const p = liste.filter((e) => e.protokolliert), l = liste[0];
    const wort = !p.length ? "Nicht protokolliert" : p.length === liste.length ? "Alle protokolliert" : `${p.length} von ${liste.length} protokolliert`, ton = !p.length ? "muted" : p.length === liste.length ? "good" : "warn";
    return { wort, ton, sub: `Letzte lange Einheit ${kurz(l.date)}: ${isNum(l.aufgenommen) ? `aufgenommen ${zahl(l.aufgenommen, 0)} g/h` : "nicht protokolliert"} · Richtwert ${l.richtwert}`, rechts: String(liste.length) };
  };

  /** Alle fünf Zeilen für die Hauptliste. erg = { ermuedung, langfahrt, koppel, gut, energie } (fertige Zeilen oder fehlend = noch nicht gerechnet). */
  AD.zeilen = function (erg) {
    erg = erg || {};
    return AD.THEMEN.map(([k, titel, ersatz]) => (k in erg && erg[k]) ? Object.assign({ key: k, titel, offen: false }, erg[k]) : { key: k, titel, wort: "Wird berechnet …", ton: "muted", sub: ersatz, rechts: "", offen: true });
  };

  if (node) module.exports = AD;
  if (typeof window !== "undefined") window.AD = AD;
})();
