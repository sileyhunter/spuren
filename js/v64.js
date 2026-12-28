/* V6.4 Etappe 4 · Trainingsmodell und Woche nach Modell (ohne DOM, auch unter Node testbar).
   - modell-1.0: wählbare Modelle der Intensitätsverteilung (polarisiert, pyramidal, Schwelle mit Laktat, rennspezifisch) und «kombiniert»
     (Standard, von Silas gewählt am 13.11.2026: Winter polarisiert, ab Februar rennspezifisch). Erklärung und Quellen: js/wissen.js.
   - wochenplan-1.2: Wochenvorschlag aus Phase und Stunden (saison-1.2), Modell, Tests (testplan-1.0) und Rennen – neben dem Enduco-Plan,
     nie nach Garmin oder Enduco geschrieben. Feste Wochenstruktur (Mo frei, Schlüsseleinheiten Di Laufen und Do Rad, lang Sa Rad und So Laufen).
   - aufteilung-1.0: Stunden Schwimmen 20 %, Rad 50 %, Laufen 30 % (eigene Festlegung, keine Studie).
   - tid-1.0: Zeit in drei Bereichen (locker < LT1 ≤ mittel < LT2 ≤ hart), Muster nach Treff et al. 2019 (Polarisierungsindex), Abgleich mit dem Modell.
   - intensitaet-1.1 (V6.4.2; 1.1 = Titel-Regel mit «Neuro» und «locker»): höchste Intensität je Sportart (nur locker / bis Schwelle / alles). Der Vorschlag ersetzt Schlüsseleinheiten darüber
     durch die nächst leichtere derselben Sportart und verschiebt nichts auf eine andere Sportart; der Enduco-Plan wird nur dagegen geprüft.
   - aufbau-1.1 (V6.4.2, 1.1 Audit V6.4): jeder Lauf gegen den längsten Lauf der 30 Tage davor (Frandsen et al. 2025: Sprung ab mehr als 10 %), Grenze für den
     nächsten Lauf, Wochen-km Laufen, Schwimm-Meter und Rad-Stunden. Im Wochenvorschlag kein Lauf über dieser Grenze (Distanz aus dem
     Zonenprofil geschätzt; ohne Zonenprofil keine Begrenzung, nie geraten); ohne Lauf in den 30 Tagen davor höchstens 30 min locker.
   - vergleich-1.4 (V6.4.3, 1.1 Audit V6.4, 1.2 V6.5, 1.3 und 1.4 V6.6): Vorschlag gegen Enduco (Garmin-Kalender) und Absolviertes je Woche: Stunden und Einheiten je Sportart, Stufen,
     längste Einheiten, Unterschiede in Worten, welchem Plan das Absolvierte näher war; 1.2: deine Wahl je Tag (planwahl-1.0) und wie nah das
     Absolvierte am gewählten Plan lag; 1.3: hast du die Woche in Mein Plan bearbeitet (eigenplan-1.0, js/v66.js), ist «Vorschlag» diese
     bearbeitete Woche (gekennzeichnet); 1.4: eigene Workouts aus Mein Plan in Garmin (Name «IN · », garmin-senden-1.0) zählen nie als Enduco.
     Enduco ist nur bekannt, soweit exportiert.
   Unbekannt bleibt unbekannt: ohne Zonenprofil keine Watt- oder Pace-Ziele, ohne CSS-Test kein Schwimmtempo. */
(function (root, factory) {
  const node = typeof module === "object" && module.exports;
  const V64 = factory(node ? require("./v62.js") : root && root.V62);   // V62.testSport: Sportart eines Tests (Audit V6.4 B6)
  if (node) module.exports = V64;
  if (root) root.V64 = V64;
})(typeof window !== "undefined" ? window : null, function (V62) {
  "use strict";
  const ZEIT = typeof module === "object" && module.exports ? require("./zeit.js") : window.ZEIT;   // V9.29.0 zeitformat-1.0
  const V64 = { VERSIONS: { kurz: "kurze-intervalle-1.0", laufHalten: "lauf-halten-1.0", trittfrequenz: "trittfrequenz-1.0", vo2lang: "vo2max-lang-1.0", schwimmrotation: "schwimm-rotation-1.0", grundlage: "grundlage-rotation-1.0", aktivierungSportart: "aktivierung-sportart-1.0", halbdistanz: "halbdistanz-lang-1.1", erholungtest: "erholung-test-1.0", rhythmusohne: "rhythmus-ohne-rennen-1.0", vorlagen2: "vorlagen-enduco-2.0", kalorien: "kalorien-schaetzung-1.0", fatmaxwoche: "fatmax-woche-1.0", z1gang: "z1-gang-1.0", z1lauf: "z1-lauf-1.0", vorlagen: "vorlagen-enduco-1.0", modell: "modell-1.0", woche: "wochenplan-1.2", tid: "tid-1.0", aufteilung: "aufteilung-1.0", intensitaet: "intensitaet-1.1", aufbau: "aufbau-1.2", vergleich: "vergleich-1.4", abwechslung: "abwechslung-1.0", abc: "lauf-abc-1.0", sportart: "sportart-1.0", automatisch: "automatisch-1.0" } };
  const isNum = (x) => typeof x === "number" && isFinite(x);
  /** V9.99.123 schwimmzonen-quelle-1.0: Tempo-Band der Zone i (0 = Z1 … 4 = Z5) aus der einen Quelle SW.cssZonen, «m:ss–m:ss»; null ohne gültigen CSS. */
  const swBand = (css_s, i) => { try { const S = typeof module === "object" && module.exports ? require("./schwimmen.js") : (typeof window !== "undefined" ? window.SW : null), Z = S && isNum(css_s) ? S.cssZonen(css_s) : null; return Z ? `${mmss(Z[i].bis)}–${mmss(Z[i].von)}` : null; } catch (e) { return null; } };
  const T = (iso) => Date.parse(iso + "T12:00:00Z");
  const add = (iso, n) => new Date(T(iso) + n * 864e5).toISOString().slice(0, 10);
  const montag = (iso) => add(iso, -((new Date(T(iso)).getUTCDay() + 6) % 7));
  const r5 = (x) => Math.max(0, Math.round(x / 5) * 5), r15 = (x) => Math.max(0, Math.round(x / 15) * 15);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const mmss = (s) => { s = Math.round(s); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
  V64.montag = montag; V64.addDays = add;

  /* ---------------- Drei Bereiche (tid-1.0) ---------------- */
  /** Zone (Schlüssel aus js/v6.js oder eigener Baustein-Schlüssel) → Bereich. Renntempo legt die Seite knapp unter LT1 fest (eigene Festlegung) und zählt es darum als locker. */
  V64.DREI = { z1: "locker", z1b: "locker", z2: "locker", fatmax: "locker", pause: "locker", renntempo: "locker", abc: "locker",
    z3: "mittel", sweet: "mittel", z3o: "mittel",
    z4: "hart", z5: "hart", vo2: "hart", anaerob: "hart", neuro: "hart", sprint: "hart" };
  /** Eigene Baustein-Schlüssel → Farbe aus V6.ZONEN (nur zum Zeichnen). */
  V64.FARBE = { z1: "z1", z1b: "z1", z2: "z2", fatmax: "fatmax", renntempo: "fatmax", z3: "z3", z3o: "sweet", vo2: "vo2", pause: "pause", css: "z4", z4: "z4", test: "offen", abc: "z1" };
  V64.ZNAME = { z1: "Z1 locker", z1b: "Z1 gleichmässig (Tagesform)", z2: "Z2 Grundlage", fatmax: "FatMax (obere Hälfte von Z2)", renntempo: "Renntempo (knapp unter LT1)", z3: "Z3 Tempo", z3o: "knapp unter LT2", z4: "Z4 Schwelle", vo2: "Z5 VO2max",
    css: "CSS-Tempo", test: "Test", pause: "locker", abc: "Lauf-ABC" };
  V64.AUFTEILUNG = { schwimm: 0.2, rad: 0.5, lauf: 0.3 };

  /* ---------------- Modelle (modell-1.0) ---------------- */
  /** erwartet: Muster nach tid-1.0 und Grenzen für den Abgleich. schluessel: Bausteine der beiden Schlüsseleinheiten (Rad Do, Laufen Di).
   *  Quellen-IDs aus js/wissen.js (WS.QUELLEN), Kapitel «modelle». */
  V64.MODELLE = {
    polarisiert: { name: "Polarisiert", kurz: "Fast alles locker, zwei harte Intervall-Einheiten pro Woche, kaum Zeit zwischen den Schwellen.",
      schluessel: { rad: "rad_vo2", lauf: "lauf_vo2" }, erwartet: { muster: ["polarisiert"], locker_min: 75, hart_max: null },
      quellen: ["seiler2010", "stoeggl2015", "stoeggl2014", "oliveira2024", "rosenblat2025", "treff2019"] },
    pyramidal: { name: "Pyramidal", kurz: "Fast alles locker, eine Schwellen-Einheit (Rad) und eine VO2max-Einheit (Laufen): mehr Mitte als hart.",
      schluessel: { rad: "rad_schwelle", lauf: "lauf_vo2" }, erwartet: { muster: ["pyramidal"], locker_min: 70, hart_max: null },
      quellen: ["stoeggl2015", "rosenblat2025", "filipas2022", "neal2011"] },
    schwelle: { name: "Schwelle mit Laktat (norwegisch)", kurz: "Viel locker und zwei Einheiten knapp unter LT2, mit Laktat gesteuert; fast nichts darüber.",
      schluessel: { rad: "rad_laktat", lauf: "lauf_laktat" }, erwartet: { muster: ["pyramidal"], locker_min: 70, hart_max: 5 },
      quellen: ["casado2023", "toennessen2024", "haugen2022"] },
    rennspezifisch: { name: "Rennspezifisch (Langdistanz)", kurz: "Locker bleibt die Basis; Tempo-Einheiten, Renntempo in den langen Einheiten und Koppelläufe.",
      schluessel: { rad: "rad_tempo", lauf: "lauf_tempo" }, renntempo: true, koppel: true, vo2erhalt: true, erwartet: { muster: ["pyramidal", "polarisiert"], locker_min: 75, hart_max: 10 },
      quellen: ["laursen2005", "munoz2014a", "neal2011", "millet2000", "maunder2021"] },
    kombiniert: { name: "Winter polarisiert, ab Februar rennspezifisch", kurz: "Bis zum Wechsel polarisiert (Grundlage und VO2max), danach rennspezifisch.",
      standard: true, teile: ["polarisiert", "rennspezifisch"], quellen: ["oliveira2024", "filipas2022", "laursen2005", "munoz2014a"] },
    // V8.5 automatisch-1.0 (js/v85.js): startet wie «kombiniert»; je Woche Verteilung und Zahl harter Einheiten an Land aus Phase, Zeit, Verträglichkeit und Ermüdung
    automatisch: { name: "Automatisch (individuell)", kurz: "Startet wie «kombiniert». Je Woche Verteilung und Zahl harter Einheiten aus Phase, Zeit, deiner Verträglichkeit und Ermüdung – jede Wahl mit Grund, nie mehr als die Vorlage.",
      auto: true, teile: ["polarisiert", "pyramidal", "rennspezifisch"], quellen: ["rosenblat2025", "oliveira2024", "hecksteden2015", "kiviniemi2007", "dueking2021", "seiler2006", "andersen2013"] },
  };
  V64.REIHE = ["kombiniert", "automatisch", "polarisiert", "pyramidal", "schwelle", "rennspezifisch"];
  /** Wechseldatum «kombiniert»: 1. Februar im Jahr des Hauptrennens (Rennen im Januar oder Februar, auch am 29.2.: im Jahr davor).
   *  Ohne Hauptrennen (Audit V6.4 B15): der nächste 1. Februar nach dem Bezugsdatum (Montag der Woche) – ohne Rennen also polarisiert,
   *  nie abhängig von der Uhr des Geräts. */
  V64.wechselStandard = function (hauptDatum, bezug) {
    if (hauptDatum) return `${+hauptDatum.slice(0, 4) - (hauptDatum.slice(5, 7) <= "02" ? 1 : 0)}-02-01`;
    const b = /^\d{4}-\d{2}-\d{2}$/.test(String(bezug || "")) ? bezug : new Date().toISOString().slice(0, 10);
    return `${+b.slice(0, 4) + (b.slice(5) >= "02-01" ? 1 : 0)}-02-01`;
  };
  /** Gewähltes Modell (Eintrag «modell» von der Seite oder aus den Daten) → { modell, wechsel }; unbekannt → Standard. */
  V64.wahl = function (eintrag, hauptDatum, bezug) {
    const e = eintrag || {}, m = V64.MODELLE[e.modell] ? e.modell : "kombiniert";
    const w = /^\d{4}-\d{2}-\d{2}$/.test(String(e.wechsel || "")) ? e.wechsel : V64.wechselStandard(hauptDatum, bezug);
    return { modell: m, wechsel: w };
  };
  /** Modell, das in der Woche ab montagISO gilt: «kombiniert» ab der Woche, in der der Wechsel liegt, rennspezifisch. «Automatisch» (V8.5) startet
   *  ebenso – was es je Woche daraus macht, entscheidet js/v85.js im Plan-Kontext. */
  V64.modellFuer = function (wahl, montagISO) {
    const w = wahl || {};
    if (w.modell && V64.MODELLE[w.modell] && !V64.MODELLE[w.modell].teile) return w.modell;
    return montagISO >= montag(w.wechsel || V64.wechselStandard(null, montagISO)) ? "rennspezifisch" : "polarisiert";
  };

  /* ---------------- Bausteine ---------------- */
  // teile(o) → ausgefaltete Abschnitte [[Schlüssel, Minuten], …]; ablauf(o) → Zeilen; o = { d (Minuten), kurz, phase, css_s }.
  const wdh = (n, teil, zwischen) => { const out = []; for (let i = 0; i < n; i++) { out.push(...teil); if (zwischen && i < n - 1) out.push(...zwischen); } return out; };
  const mitAus = (seq, ziel) => { const s = seq.reduce((a, x) => a + x[1], 0); return seq.concat([["z1", Math.max(5, ziel - s)]]); };
  /** schwimmeinheit-1.5: Zeitgerüst der neuen Schwimm-Formen: einschwimmen (z2), Arbeit (Zone), Pausen und Technik dazwischen («pause»), ausschwimmen (z1); Summe = gewählte Dauer. */
  const swForm = (o, zone, anteil) => { const d = o.d, ein = d >= 40 ? 12 : 8, aus = 5, haupt = Math.max(5, d - ein - aus), a = Math.round(haupt * anteil); return [["z2", ein], [zone, a], ["pause", Math.max(0, haupt - a)], ["z1", aus]]; };
  /* ---------------- Stufentests als Vorlage (stufentest-vorlage-1.0, V9.62.0) ---------------- */
  /** Protokolle der beiden Stufentests: EINE Quelle für die Vorlage (Ablauf, Profil, Dauer) und für tools/workouts.py (tests/test_v9620.cjs vergleicht beide).
   *  Rad (Zwift, ERG): 10 min 120 W und 5 min 140 W ohne Laktat, ab 160 W 5-min-Stufen mit Laktat, +20 W bis zur Ausbelastung (Obergrenze 400 W), 10 min ausfahren.
   *  Lauf: 10 min einlaufen, 8 Stufen à 4:30 min von 10,3 km/h in +1-km/h-Schritten (Start bleibt, damit die flachen ersten Stufen die Basis liefern), nach jeder Stufe Pause mit Laktat (Taste, höchstens 2 min), 10 min auslaufen.
   *  V9.69.0 lauftest-wende-1.0: jede Lauf-Stufe in zwei Hälften zu 2:15 (Piepton der Uhr zum Wenden, hin und zurück zum selben Punkt, z. B. zur Haustür, wo das Laktat gemessen wird); Dauer und Stufen bleiben. */
  V64.TEST_PROTOKOLL = {
    rad: { einfahren: [[10, 120], [5, 140]], ab: 160, schritt: 20, bis: 400, stufe_min: 5, aus_min: 10 },
    lauf: { ein_min: 10, start: 10.3, schritt: 1, stufen: 8, stufe_min: 4.5, wende: true, pause_min: 2, aus_min: 10 },
  };
  /** Schritte des Stufentests: [{ typ: "ein"|"stufe"|"pause"|"aus", min, w (Rad) | kmh (Laufen), lak (Laktat nach bzw. in der Stufe) }]. Dauer = Summe bis zur Obergrenze. */
  V64.testSchritte = function (sport) {
    const P = V64.TEST_PROTOKOLL[sport], out = [];
    if (!P) return out;
    if (sport === "rad") {
      for (const [min, w] of P.einfahren) out.push({ typ: "ein", min, w, lak: false });
      for (let w = P.ab; w <= P.bis; w += P.schritt) out.push({ typ: "stufe", min: P.stufe_min, w, lak: true });
      out.push({ typ: "aus", min: P.aus_min, lak: false });
    } else {
      out.push({ typ: "ein", min: P.ein_min, lak: false });
      for (let n = 0; n < P.stufen; n++) {
        out.push({ typ: "stufe", min: P.stufe_min, kmh: Math.round((P.start + n * P.schritt) * 10) / 10, lak: true, wende: P.wende === true });
        if (n < P.stufen - 1) out.push({ typ: "pause", min: P.pause_min, lak: false });
      }
      out.push({ typ: "aus", min: P.aus_min, lak: false });
    }
    return out;
  };
  /** V9.99.124 test-starten-quelle-1.0 (Plan-Prüfung 5.7): Vorlage für «Test starten» (Handy, Entwurf) aus DERSELBEN Quelle wie der geplante Test (TEST_PROTOKOLL):
   *  { start, schritt, stufe_s, n, ende } der Stufen mit Laktat (Rad ab 160 W, +20 W bis 400 W; Lauf ab 10,3 km/h, +1 km/h, 8 Stufen à 4:30 min). Mit lt2 (Watt bzw. km/h)
   *  verlängert sich die Reihe, bis die letzte Stufe mindestens zwei Schritte über LT2 liegt – der Test endet nie unter der Schwelle. */
  V64.testVorlage = function (sport, lt2) {
    const S = V64.testSchritte(sport).filter((x) => x.typ === "stufe");
    if (!S.length) return null;
    const w = (x) => (sport === "rad" ? x.w : x.kmh), start = w(S[0]), schritt = S.length > 1 ? Math.round((w(S[1]) - w(S[0])) * 10) / 10 : 0;
    let n = S.length;
    if (isNum(lt2) && schritt > 0) while (start + (n - 1) * schritt < lt2 + 2 * schritt && n < 40) n++;
    return { start, schritt, stufe_s: Math.round(S[0].min * 60), n, ende: Math.round((start + (n - 1) * schritt) * 10) / 10 };
  };
  V64.testDauer = (sport) => Math.round(V64.testSchritte(sport).reduce((a, x) => a + x.min, 0));
  /** Zielwert-Text eines Testschritts: «160 W» bzw. «11,3 km/h · 5:19 /km»; Ausfahren/Pause ohne Wert → null. */
  V64.testZiel = function (st) {
    if (isNum(st.w)) return `${st.w} W`;
    if (isNum(st.kmh)) return `${String(st.kmh.toFixed(1)).replace(".", ",")} km/h · ${mmss(3600 / st.kmh)} /km`;
    return null;
  };
  /** Stufen der Einheit für Liste, Profil und Einheit-Seite: Text je Schritt, Zielwert, Laktat-Marke. Der Test endet früher, wenn die Stufe nicht mehr zu halten ist. */
  V64.testStufen = function (sport) {
    const rad = sport === "rad"; let n = 0;
    return V64.testSchritte(sport).map((st) => {
      const o = { typ: st.typ, min: st.min, lak: st.lak, w: st.w, kmh: st.kmh, ziel: V64.testZiel(st), wende: st.wende === true };
      if (st.typ === "stufe") { n++; o.nr = n; o.text = rad ? `Stufe ${n}: Laktat in den letzten 30 s, weiterfahren` : (st.wende ? `Stufe ${n}: nach ${ZEIT.block(st.min * 30)} wenden (Piepton), danach Laktat messen` : `Stufe ${n}: danach Laktat messen`); }
      else if (st.typ === "ein") o.text = rad ? (st.w === 120 ? "Einfahren, kein Laktat" : "Einfahren, kein Laktat – ab der nächsten Stufe wird gemessen") : "Locker einlaufen";
      else if (st.typ === "pause") o.text = "Laktat messen, Taste drücken, wenn bereit (höchstens 2 min)";
      else o.text = rad ? "Locker ausfahren" : "Locker auslaufen";
      return o;
    });
  };
  const B = (V64.BAUSTEINE = {
    rad_locker: { sport: "rad", titel: "Grundlage", art: "locker", wissen: "zonen", quellen: ["seiler2010"],
      zweck: "Viel Zeit bei tiefer Belastung baut die aerobe Grundlage auf und ist gut erholbar – die Basis jedes Modells.",
      teile: (o) => [["z1", 10], ["z2", o.d - 10]], ablauf: (o) => [`10 min einrollen, dann ${o.d - 10} min gleichmässig Z2`] },
    rad_lang: { sport: "rad", titel: "Lange Ausfahrt", art: "lang", wissen: "langdistanz", quellen: ["maunder2021", "jeukendrup2017"],
      zweck: "Ausdauer und Ermüdungsresistenz: Leistung auch nach Stunden halten. Verpflegung üben: ab der ersten Stunde regelmässig Kohlenhydrate (übliche Praxis; der Darm gewöhnt sich vermutlich daran).",
      teile: (o) => [["z1", 10], ["z2", o.d - 10]], ablauf: (o) => [`10 min einrollen, dann ${o.d - 10} min Z2`, "Puls im Auge behalten: steigt er bei gleicher Leistung stark, ist das Drift (Hitze, Trinken)"] },
    rad_lang_rt: { sport: "rad", titel: "Lange Ausfahrt mit Renntempo", art: "lang", wissen: "langdistanz", quellen: ["laursen2005", "maunder2021", "jeukendrup2017"],
      zweck: "Renntempo über lange Zeit halten und die Rennverpflegung bei diesem Tempo üben.",
      bloecke: (o) => { const L = o.phase === "Wettkampfspezifisch" ? 30 : 20; let n = o.d >= 240 ? 3 : o.d >= 150 ? 2 : 1;
        while (n > 1 && o.d - 25 - n * L - (n - 1) * 10 < 20) n--; return { n, L, vorne: Math.max(10, o.d - 25 - n * L - (n - 1) * 10) }; },
      teile(o) { const b = this.bloecke(o); return [["z1", 10], ["z2", b.vorne]].concat(wdh(b.n, [["renntempo", b.L]], [["z2", 10]]), [["z2", 15]]); },
      ablauf(o) { const b = this.bloecke(o); return [`10 min einrollen, ${b.vorne} min Z2`, `${b.n} × ${b.L} min Renntempo, ${b.n > 1 ? "10 min Z2 dazwischen" : "gleichmässig"}`, "15 min locker zum Schluss; Verpflegung wie im Rennen"]; } },
    rad_vo2: { sport: "rad", titel: "VO2max 30/15", art: "schluessel", wissen: "intervalle", quellen: ["roennestad2015", "roennestad2020", "buchheit2013a"],
      zweck: "Viel Zeit nahe der maximalen Sauerstoffaufnahme mit kurzen Pausen. Bei gut trainierten Radfahrern wirkten solche kurzen Intervalle stärker als lange Intervalle gleicher Anstrengung.",
      serien: (o) => (o.kurz ? 2 : 3),
      teile(o) { const n = this.serien(o); return mitAus([["z1", 5], ["z2", 10]].concat(wdh(n, wdh(13, [["vo2", 0.5], ["pause", 0.25]]), [["z1", 3]])), n === 3 ? 60 : 50); },
      ablauf(o) { return ["15 min einfahren (Z1–Z2)", `${this.serien(o)} Serien à 13 × 30 s hart / 15 s locker, 3 min locker zwischen den Serien`, "hart = so stark, dass alle Wiederholungen gleich bleiben", "rund 10 min ausfahren"]; } },
    rad_schwelle: { sport: "rad", titel: "Schwelle 3 × 15 min", art: "schluessel", wissen: "modelle", quellen: ["stoeggl2015", "seiler2010", "stoeggl2014"],
      zweck: "Lange Zeit knapp unter LT2; Kern der pyramidalen Verteilung. Wie viel einzelne Schwellen-Einheiten bringen, ist wenig belegt – in einer neunwöchigen Studie verbesserte reines Schwellentraining die Leistung an der Schwelle nicht.",
      wdh: (o) => (o.kurz ? 2 : 3),
      teile(o) { const n = this.wdh(o); return mitAus([["z1", 5], ["z2", 10]].concat(wdh(n, [["z3o", 15]], [["z1", 5]])), n === 3 ? 80 : 60); },
      ablauf(o) { return ["15 min einfahren", `${this.wdh(o)} × 15 min knapp unter LT2, 5 min locker dazwischen`, "gleichmässig fahren, die letzte Wiederholung nicht schneller", "ausfahren"]; } },
    rad_laktat: { sport: "rad", titel: "Schwelle 5 × 8 min mit Laktat", art: "schluessel", wissen: "norwegisch", quellen: ["casado2023", "toennessen2024", "crotty2021"],
      zweck: "Viel Arbeit knapp unter der Schwelle bei überschaubarer Ermüdung, gesteuert mit Laktat statt nach Gefühl (norwegisches Modell).",
      wdh: (o) => (o.kurz ? 3 : 5),
      teile(o) { const n = this.wdh(o); return mitAus([["z1", 5], ["z2", 10]].concat(wdh(n, [["z3o", 8]], [["z1", 2]])), n === 5 ? 75 : 55); },
      ablauf(o) { return ["15 min einfahren", `${this.wdh(o)} × 8 min knapp unter LT2, 2 min locker dazwischen`,
        "Laktat nach der 2. und 4. Wiederholung: liegt der Wert über deinem Wert an der LT2 aus dem Stufentest, die nächste Wiederholung 5 W leichter (eigene Regel)", "ausfahren"]; } },
    rad_tempo: { sport: "rad", titel: "Tempo 2 × 20 min", art: "schluessel", wissen: "modelle", quellen: ["stoeggl2015", "seiler2010"],
      zweck: "Gleichmässig zwischen LT1 und LT2, nahe am Tempo langer Rennen; belastet die Erholung der Woche weniger als harte Intervalle (Begründung, keine Studie).",
      wdh: (o) => (o.kurz ? 1 : 2),
      teile(o) { const n = this.wdh(o); return mitAus([["z1", 5], ["z2", 10]].concat(wdh(n, [["z3", 20]], [["z1", 5]])), n === 2 ? 75 : 50); },
      ablauf(o) { return ["15 min einfahren", `${this.wdh(o)} × 20 min Z3 (Tempo)${this.wdh(o) > 1 ? ", 5 min locker dazwischen" : ""}`, "Aero-Position üben, wenn möglich", "ausfahren"]; } },
    lauf_locker: { sport: "lauf", titel: "Lauf locker", art: "locker", wissen: "zonen", quellen: ["seiler2010"],
      zweck: "Grundlage bei tiefer Belastung, gut erholbar; hier zählt die Regelmässigkeit, nicht das Tempo.",
      teile: (o) => [["z1", 5], ["z2", o.d - 5]], ablauf: (o) => [`${o.d} min locker, erste 5 min sehr ruhig`] },
    lauf_lang: { sport: "lauf", titel: "Langer Lauf", art: "lang", wissen: "langdistanz", quellen: ["maunder2021"],
      zweck: "Ausdauer und Ermüdungsresistenz für den Marathon am Schluss des Rennens.",
      teile: (o) => [["z1", 5], ["z2", o.d - 5]], ablauf: (o) => [`${o.d} min gleichmässig Z2`, "ab 75 min trinken und etwas essen (üben)"] },
    lauf_lang_rt: { sport: "lauf", titel: "Langer Lauf, Schluss im Renntempo", art: "lang", wissen: "langdistanz", quellen: ["laursen2005", "maunder2021"],
      zweck: "Renntempo im ermüdeten Zustand laufen – so wie im Rennen nach dem Rad.",
      L: (o) => (o.phase === "Wettkampfspezifisch" ? 20 : 15),
      teile(o) { const L = Math.min(this.L(o), Math.max(0, o.d - 25)); return [["z1", 5], ["z2", o.d - 5 - L], ["renntempo", L]]; },
      ablauf(o) { const L = Math.min(this.L(o), Math.max(0, o.d - 25)); return [`${o.d - L} min Z2`, `letzte ${L} min Renntempo`]; } },
    lauf_vo2: { sport: "lauf", titel: "VO2max 4 × 4 min", art: "schluessel", wissen: "intervalle", quellen: ["helgerud2007", "buchheit2013a"],
      zweck: "Hebt die maximale Sauerstoffaufnahme: 4 × 4 min bei 90–95 % der maximalen Herzfrequenz mit 3 min Trab steigerten sie in einer Studie mit mässig trainierten jungen Männern um 7,2 %.",
      wdh: (o) => (o.kurz ? 2 : 4),
      teile(o) { const n = this.wdh(o); return mitAus([["z1", 5], ["z2", 10]].concat(wdh(n, [["vo2", 4]], [["z1", 3]])), n === 4 ? 50 : 35); },
      ablauf(o) { return ["15 min einlaufen", `${this.wdh(o)} × 4 min hart, 3 min Trab dazwischen`, "hart = kontrolliert, die letzte Wiederholung gleich schnell wie die erste", "auslaufen"]; } },
    lauf_tempo: { sport: "lauf", titel: "Tempo 3 × 10 min", art: "schluessel", wissen: "modelle", quellen: ["stoeggl2015", "seiler2010"],
      zweck: "Gleichmässig zwischen LT1 und LT2: zügiges Laufen üben, ohne tief in die Ermüdung zu gehen (Begründung, keine Studie).",
      wdh: (o) => (o.kurz ? 2 : 3),
      teile(o) { const n = this.wdh(o); return mitAus([["z1", 5], ["z2", 10]].concat(wdh(n, [["z3", 10]], [["z1", 2]])), n === 3 ? 60 : 45); },
      ablauf(o) { return ["15 min einlaufen", `${this.wdh(o)} × 10 min Z3, 2 min Trab dazwischen`, "auslaufen"]; } },
    lauf_laktat: { sport: "lauf", titel: "Schwelle 6 × 5 min mit Laktat", art: "schluessel", wissen: "norwegisch", quellen: ["casado2023", "toennessen2024", "crotty2021"],
      zweck: "Viele kurze Abschnitte knapp unter LT2, mit Laktat kontrolliert: viel Schwellenzeit bei wenig Ermüdung.",
      wdh: (o) => (o.kurz ? 4 : 6),
      teile(o) { const n = this.wdh(o); return mitAus([["z1", 5], ["z2", 10]].concat(wdh(n, [["z3o", 5]], [["z1", 1]])), n === 6 ? 60 : 50); },
      ablauf(o) { return ["15 min einlaufen", `${this.wdh(o)} × 5 min knapp unter LT2, 1 min Pause`,
        "Laktat nach der 2. und 4. Wiederholung: liegt der Wert über deinem Wert an der LT2, die nächste etwas langsamer (eigene Regel)", "auslaufen"]; } },
    lauf_koppel: { sport: "lauf", titel: "Koppellauf", art: "koppel", wissen: "langdistanz", quellen: ["millet2000"],
      zweck: "Direkt nach dem Rad laufen: das Tempo finden, solange Atmung und Puls vom Rad noch erhöht sind.",
      teile: (o) => [["renntempo", Math.min(10, o.d)], ["z2", Math.max(0, o.d - 10)]], ablauf: (o) => [`direkt nach dem Rad ${o.d} min`, "erste 10 min Renntempo, dann locker"] },
    schwimm_kurs: { sport: "schwimm", titel: "Schwimmkurs", art: "kurs", wissen: "schwimmen", quellen: [],
      zweck: "Technik – im Schwimmen für viele der grösste Hebel (übliche Erfahrung, keine Studie). Inhalt bestimmt der Kurs.", teile: (o) => [["z2", o.d]], ablauf: () => ["Inhalt laut Kurs"] },
    schwimm_css: { sport: "schwimm", titel: "CSS-Wiederholungen", art: "schluessel_s", wissen: "schwimmen", quellen: ["wakayoshi1992", "dekerle2005"],
      zweck: "Wiederholungen im CSS-Tempo: knapp über der Dauerleistungsgrenze, mit kurzen Pausen.",
      n: (o) => (isNum(o.css_s) ? clamp(Math.round((o.d - 20) / ((o.css_s + 15) / 60)), o.d >= 45 ? 12 : 6, 20) : null),
      teile(o) { const n = this.n(o) || 10, w = isNum(o.css_s) ? (o.css_s + 15) / 60 : 2; return mitAus([["z2", 10]].concat(wdh(n, [["css", w]])), o.d); },
      ablauf(o) { const n = this.n(o); return ["10 min einschwimmen", n ? `${n} × 100 m in ${mmss(o.css_s)} (dein CSS), 15 s Pause` : "8–12 × 100 m zügig, 15 s Pause (noch kein CSS-Test: Tempo nach Gefühl)", "Rest locker, 200 m ausschwimmen"]; } },
    schwimm_locker: { sport: "schwimm", titel: "Schwimmen locker", art: "locker", wissen: "schwimmen", quellen: ["dekerle2005"],
      zweck: "Lange Wiederholungen ruhig und sauber: Grundlage und Technik unter leichter Ermüdung.",
      teile: (o) => [["z2", o.d]], ablauf: (o) => ["lange Wiederholungen (300–400 m), 20–30 s Pause", swBand(o.css_s, 1) ? `Tempo deutlich langsamer als CSS, etwa ${swBand(o.css_s, 1)}/100 m (Zone 2: 105–115 % der CSS-Zeit)` : "Tempo locker, nach Gefühl"] },
    /* V9.18.0 intensitaet-stufen-1.0: FatMax (obere Hälfte von Z2) und Sweet Spot (oberes Drittel von Z3, Abschnittsart z3o) als eigene Stufen in «Training planen».
       Namen wie in den enduco-Einheiten, Aufbau und Texte eigen; die Zeiten richten sich nach der gewählten Dauer. Seit V9.99.118 wechselt die Wochenplanung unter der Woche zwischen FatMax gleichmässig, FatMax Intervalle und Z1 (grundlage-rotation-1.0, V64.GRUND_REIHE); die Pyramide wählt sie nicht von selbst. */
    rad_fatmax: { sport: "rad", titel: "FatMax", art: "locker", wissen: "zonen", quellen: ["seiler2010"],
      zweck: "Lange gleichmässige Fahrt im oberen Teil von Z2, nahe an LT1: viel Zeit dort, wo der Körper viel Fett verbrennt, und trotzdem gut erholbar.",
      teile: (o) => [["z1", 5], ["z2", 5], ["fatmax", Math.max(10, o.d - 15)], ["z1", 5]],
      ablauf: (o) => ["5 min einrollen, 5 min Z2", `${Math.max(10, o.d - 15)} min gleichmässig im oberen Z2 (FatMax)`, "5 min locker ausfahren"] },
    rad_fatmax_int: { sport: "rad", titel: "FatMax Intervalle", art: "locker", wissen: "zonen", quellen: ["seiler2010"],
      zweck: "FatMax-Blöcke im Wechsel mit lockerer Fahrt in Z2: mehr Zeit nahe LT1, als am Stück gut zu halten wäre, mit kleinen Erholungen dazwischen.",
      bloecke: (o) => { const U = o.d - 15, L = U < 80 ? 20 : U < 130 ? 25 : 30, R = L <= 20 ? 5 : 10; let n = Math.max(2, Math.floor((U + R) / (L + R)));
        while (n > 1 && o.d - 10 - n * L - (n - 1) * R < 5) n--; return { n, L, R, vorne: Math.max(5, o.d - 10 - n * L - (n - 1) * R) }; },
      teile(o) { const b = this.bloecke(o); return [["z1", 5], ["z2", b.vorne]].concat(wdh(b.n, [["fatmax", b.L]], [["z2", b.R]]), [["z1", 5]]); },
      ablauf(o) { const b = this.bloecke(o); return [`5 min einrollen, ${b.vorne} min Z2`, `${b.n} × ${b.L} min FatMax, ${b.R} min Z2 dazwischen`, "5 min locker ausfahren"]; } },
    rad_fatmax_pyr: { sport: "rad", titel: "FatMax Pyramide", art: "locker", wissen: "zonen", quellen: ["seiler2010"],
      zweck: "Zwei Durchgänge FatMax – Tempo – FatMax: die Tempo-Mitte hebt den Stoffwechsel kurz an, danach geht es zurück in den ruhigen Bereich.",
      form: (o) => { const U = o.d - 30, A = Math.max(5, Math.floor(U / 5.8)), B_ = Math.floor(A * 0.9); return { A, B: B_, rest: Math.max(0, U - 2 * (2 * A + B_)) }; },
      teile(o) { const f = this.form(o); return [["z1", 5], ["z2", 5]].concat(wdh(2, [["fatmax", f.A], ["z3", f.B], ["fatmax", f.A]], [["z2", 10]]), [["z2", 5 + f.rest], ["z1", 5]]); },
      ablauf(o) { const f = this.form(o); return ["5 min einrollen, 5 min Z2", `2 × (${f.A} min FatMax, ${f.B} min Tempo (Z3), ${f.A} min FatMax), 10 min Z2 dazwischen`, "locker ausfahren"]; } },
    /* V9.61.0 z1-stufe-1.0 (Silas 5.12.2026: «eine Z1-Einheit gibt es nicht»): Z1 als eigene Stufe in «Training planen». Gleicher Aufbau wie die Fassung, die die Tagesform setzt
       (Abschnittsart z1b: Rad 80–100 % der Z1-Obergrenze, Laufen Beginn Z2 bis 30 s/km langsamer; Titel wie dort). Seit V9.99.118 setzt die Wochenplanung sie in der Grundlage-Rotation (Rad Mittwoch, Lauf Freitag), sonst nicht von selbst. */
    rad_z1: { sport: "rad", titel: "Grundlage (Z1)", art: "locker", wissen: "zonen", quellen: ["seiler2010"],
      zweck: "Sehr locker und gleichmässig im oberen Z1: die Beine spüren kaum etwas, der Körper erholt sich dabei weiter. Für müde Tage, nach harten Einheiten und vor einem Intervalltag.",
      teile: (o) => [["z1", 5], ["z1b", Math.max(5, o.d - 5)]],
      ablauf: (o) => [`5 min einrollen, dann ${Math.max(5, o.d - 5)} min gleichmässig im oberen Z1`, "Ruhig und rund treten: die Leistung ist heute nebensächlich, der Puls bleibt tief"] },
    lauf_z1: { sport: "lauf", titel: "Lauf locker (Z1)", art: "locker", wissen: "zonen", quellen: ["seiler2010"],
      zweck: "Sehr locker und gleichmässig im oberen Z1: wenig Stoss, wenig Ermüdung, der Körper erholt sich dabei weiter. Für müde Tage, nach harten Einheiten und vor einem Intervalltag.",
      teile: (o) => [["z1", 5], ["z1b", Math.max(5, o.d - 5)]],
      ablauf: (o) => [`5 min locker einlaufen, dann ${Math.max(5, o.d - 5)} min gleichmässig im oberen Z1`, "Ruhig und locker laufen; bei müden Beinen geht der Puls vor der Pace (lieber langsamer, damit der Puls im Z1 bleibt)"] },
    rad_sweet: { sport: "rad", titel: "Sweet Spot gleichmässig", art: "schluessel", dyn: true, wissen: "modelle", quellen: ["stoeggl2015", "seiler2010"],
      zweck: "Ein langer gleichmässiger Block im oberen Z3, knapp unter LT2: viel Zeit nahe der Schwelle ohne die Ermüdung harter Intervalle.",
      L: (o) => Math.min(40, Math.max(15, Math.round(((o.d || 60) - 30) * 0.6 / 5) * 5)),
      teile(o) { const d = Math.max(40, o.d || 60), L = this.L(o); return [["z1", 5], ["z2", 10], ["z3o", L], ["z2", d - 20 - L], ["z1", 5]]; },
      ablauf(o) { const d = Math.max(40, o.d || 60), L = this.L(o); return ["15 min einfahren", `${L} min gleichmässig im Sweet Spot (oberes Z3)`, `${d - 20 - L} min Z2, 5 min locker ausfahren`]; } },
    rad_sweet_int: { sport: "rad", titel: "Sweet Spot Intervalle", art: "schluessel", dyn: true, wissen: "modelle", quellen: ["stoeggl2015", "seiler2010"],
      zweck: "Mehrere Blöcke im Sweet Spot mit kurzer Erholung: gleiche Zone wie der gleichmässige Block, in Stücken leichter zu halten.",
      form: (o) => { const d = Math.max(65, o.d || 75), L = 20, R = 5, n = Math.min(4, Math.max(2, Math.floor((d - 20 + R) / (L + R)))); return { n, L, R, rest: d - 15 - n * L - (n - 1) * R - 5 }; },
      teile(o) { const f = this.form(o); return [["z1", 5], ["z2", 10]].concat(wdh(f.n, [["z3o", f.L]], [["z1", f.R]]), [["z2", f.rest], ["z1", 5]]); },
      ablauf(o) { const f = this.form(o); return ["15 min einfahren", `${f.n} × ${f.L} min Sweet Spot, ${f.R} min locker dazwischen`, "gleichmässig fahren, nicht über die Schwelle", `${f.rest} min Z2, 5 min ausfahren`]; } },
    lauf_fatmax: { sport: "lauf", titel: "FatMax", art: "locker", wissen: "zonen", quellen: ["seiler2010"],
      zweck: "Gleichmässig laufen im oberen Teil von Z2, nahe an LT1: viel Zeit im Fettstoffwechsel-Bereich, gut erholbar.",
      teile: (o) => [["z1", 5], ["z2", 5], ["fatmax", Math.max(10, o.d - 15)], ["z1", 5]],
      ablauf: (o) => ["5 min einlaufen, 5 min Z2", `${Math.max(10, o.d - 15)} min gleichmässig im oberen Z2 (FatMax)`, "5 min locker auslaufen"] },
    lauf_fatmax_int: { sport: "lauf", titel: "FatMax Intervalle", art: "locker", wissen: "zonen", quellen: ["seiler2010"],
      zweck: "FatMax-Blöcke im Wechsel mit lockerem Laufen in Z2: mehr Zeit nahe LT1, mit kleinen Erholungen dazwischen.",
      bloecke: (o) => { const U = o.d - 15, L = U < 50 ? 15 : U < 75 ? 20 : 25, R = 5; let n = Math.max(2, Math.floor((U + R) / (L + R)));
        while (n > 1 && o.d - 10 - n * L - (n - 1) * R < 5) n--; return { n, L, R, vorne: Math.max(5, o.d - 10 - n * L - (n - 1) * R) }; },
      teile(o) { const b = this.bloecke(o); return [["z1", 5], ["z2", b.vorne]].concat(wdh(b.n, [["fatmax", b.L]], [["z2", b.R]]), [["z1", 5]]); },
      ablauf(o) { const b = this.bloecke(o); return [`5 min einlaufen, ${b.vorne} min Z2`, `${b.n} × ${b.L} min FatMax, ${b.R} min Z2 dazwischen`, "5 min locker auslaufen"]; } },
    lauf_sweet: { sport: "lauf", titel: "Sweet Spot", art: "schluessel", dyn: true, wissen: "modelle", quellen: ["stoeggl2015", "seiler2010"],
      zweck: "Mehrere Blöcke im oberen Z3, knapp unter LT2: Schwellenzeit mit überschaubarer Ermüdung.",
      abcMin: (o) => { const A = o.abc === false ? null : V64.LAUF_ABC && V64.LAUF_ABC[V64.abcVon("lauf_sweet")]; return A ? A.dauer : 0; },   // das Lauf-ABC steckt in der gewählten Dauer (V64.mitAbc nimmt es vom Auslaufen)
      form(o) { const d = Math.max(50, o.d || 60), L = 12, R = 3, a = this.abcMin(o), amax = this.abcMin({}), n = Math.min(4, Math.max(2, Math.floor((d - 15 - amax + R) / (L + R)))); return { n, L, R, a, rest: Math.max(0, d - 15 - n * L - (n - 1) * R - a) }; },
      teile(o) { const f = this.form(o); return [["z1", 5], ["z2", 5]].concat(wdh(f.n, [["z3o", f.L]], [["z1", f.R]]), [["z2", f.rest], ["z1", 5 + f.a]]); },
      ablauf(o) { const f = this.form(o); return ["10 min einlaufen", `${f.n} × ${f.L} min Sweet Spot, ${f.R} min Trab dazwischen`, "gleichmässig laufen, nicht über die Schwelle", `${f.rest > 0 ? f.rest + " min Z2, " : ""}5 min auslaufen`]; } },
    /* V9.22.0 vorlagen-enduco-2.0: weitere Vorlagen nach den enduco-Einheiten in Garmin Connect (nur Aufbau und Anteile; alle Ziele aus dem aktiven Zonenprofil).
       Gleichmässiges Tempo, 2×/3× Tempo Blöcke, Progressives Trio, Kurze VO2max & Tempo, Sweet Spot & VO2max (Lauf), Tempo Über-Unter (Rad). Dauer frei (Summe stimmt immer). */
    lauf_gleichmaessig: { sport: "lauf", titel: "Gleichmässiges Tempo", art: "schluessel", dyn: true, wissen: "modelle", quellen: ["stoeggl2015", "seiler2010"],
      zweck: "Ein langer gleichmässiger Block im Tempo-Bereich (Z3), nach enduco: Tempo halten lernen, ohne Pausen. Anfangs gerne kürzer.",
      teile: (o) => [["z1", 5], ["z2", 10], ["z3", Math.max(10, o.d - 25)], ["z1", 10]],
      ablauf: (o) => ["15 min einlaufen", `${Math.max(10, o.d - 25)} min gleichmässig im Tempo-Bereich (Z3)`, "10 min auslaufen"] },
    lauf_tempo_2x: { sport: "lauf", titel: "2 × Tempo Blöcke", art: "schluessel", dyn: true, wissen: "modelle", quellen: ["stoeggl2015", "seiler2010"],
      zweck: "Zwei Tempo-Blöcke (Z3) mit lockerer Pause: Tempozeit in zwei Stücken, besser zu halten als ein langer Block.",
      form(o) { const R = Math.max(25, (o.d || 50) - 21), P = 10, L = Math.floor((R - P) / 2); return { L, P, vorne: R - P - 2 * L }; },
      teile(o) { const f = this.form(o); return [["z1", 5], ["z2", 10 + f.vorne], ["z3", f.L], ["z2", f.P], ["z3", f.L], ["z1", 6]]; },
      ablauf(o) { const f = this.form(o); return ["15 min einlaufen" + (f.vorne ? `, dazu ${f.vorne} min Z2` : ""), `2 × ${f.L} min Tempo (Z3), ${f.P} min Z2 dazwischen`, "6 min auslaufen"]; } },
    lauf_tempo_3x: { sport: "lauf", titel: "3 × Tempo Blöcke", art: "schluessel", dyn: true, wissen: "modelle", quellen: ["stoeggl2015", "seiler2010"],
      zweck: "Drei Tempo-Blöcke (Z3) mit kurzer lockerer Pause: mehr Tempozeit, in Stücken, die gut zu halten sind.",
      form(o) { const R = Math.max(35, (o.d || 60) - 21), P = 5, L = Math.floor((R - 2 * P) / 3); return { L, P, vorne: R - 2 * P - 3 * L }; },
      teile(o) { const f = this.form(o); return [["z1", 5], ["z2", 10 + f.vorne]].concat(wdh(3, [["z3", f.L]], [["z2", f.P]]), [["z1", 6]]); },
      ablauf(o) { const f = this.form(o); return ["15 min einlaufen" + (f.vorne ? `, dazu ${f.vorne} min Z2` : ""), `3 × ${f.L} min Tempo (Z3), ${f.P} min Z2 dazwischen`, "6 min auslaufen"]; } },
    lauf_trio: { sport: "lauf", titel: "Progressives Trio", art: "schluessel", dyn: true, wissen: "modelle", quellen: ["stoeggl2015", "seiler2010"],
      zweck: "Drei Blöcke ohne Pause, jeder etwas schneller: Tempo (Z3), dann knapp unter LT2, zuletzt am oberen Rand davon. Die Schwelle nie überschreiten.",
      form(o) { const R = Math.max(25, (o.d || 60) - 21), a = Math.round((R * 0.38) / 5) * 5, b = Math.round((R * 0.31) / 5) * 5; return { a, b, c: R - a - b }; },
      teile(o) { const f = this.form(o); return [["z1", 5], ["z2", 10], ["z3", f.a], ["z3o", f.b], ["z3o", f.c], ["z1", 6]]; },
      ablauf(o) { const f = this.form(o); return ["15 min einlaufen", `${f.a} min Tempo (Z3), dann ${f.b} min knapp unter LT2, zuletzt ${f.c} min am oberen Rand davon`, "keine Pausen; jeder Block etwas schneller als der vorige", "6 min auslaufen"]; } },
    lauf_vo2_tempo: { sport: "lauf", titel: "Kurze VO2max & Tempo", art: "schluessel", dyn: true, wissen: "intervalle", quellen: ["buchheit2013a", "stoeggl2015"],
      zweck: "Drei kurze VO2max-Intervalle zwischen zwei Tempo-Abschnitten, danach ein langer Block knapp unter LT2: VO2max und Schwellenausdauer in einer Einheit. Hart – nur in einer Woche ohne andere Schlüsseleinheit.",
      teile: (o) => [["z1", 5], ["z2", 10], ["z3", 8]].concat(wdh(3, [["vo2", 5]], [["z1", 4]]), [["z1", 4], ["z3", 6], ["z3o", Math.max(8, o.d - 68)], ["z3", 6], ["z1", 6]]),
      ablauf: (o) => ["15 min einlaufen, 8 min Tempo (Z3)", "3 × 5 min VO2max, 4 min Trab dazwischen", `6 min Tempo, ${Math.max(8, o.d - 68)} min knapp unter LT2, 6 min Tempo`, "6 min auslaufen"] },
    lauf_sweet_vo2: { sport: "lauf", titel: "Sweet Spot & VO2max", art: "schluessel", dyn: true, wissen: "intervalle", quellen: ["buchheit2013a", "stoeggl2015"],
      zweck: "Sweet-Spot-Blöcke (knapp unter LT2), am Ende jedes Blocks 30 s VO2max: den Übergang von der Schwelle zum harten Einsatz trainieren. Pausen (3 min Trab) sind eine Annahme: in der enduco-Einheit sind sie offen (Lap-Taste).",
      form(o) { const d = Math.max(65, o.d || 80), n = Math.max(2, Math.min(5, Math.floor((d - 38 + 3) / 13.5))); return { n, rest: Math.max(0, d - 38 - n * 10.5 - (n - 1) * 3) }; },
      teile(o) { const f = this.form(o); return [["z1", 15], ["z3", 8]].concat(f.rest > 0 ? [["z2", f.rest]] : [], wdh(f.n, [["z3o", 10], ["vo2", 0.5]], [["z1", 3]]), [["z1", 15]]); },
      ablauf(o) { const f = this.form(o); return ["15 min einlaufen, 8 min Tempo (Z3)" + (f.rest > 0 ? `, ${Math.round(f.rest)} min Z2` : ""), `${f.n} × (10 min knapp unter LT2, danach 30 s VO2max), 3 min Trab dazwischen`, "VO2max = kurzer, kontrollierter Antritt, nicht ein Sprint", "15 min auslaufen"]; } },
    rad_ueberunter: { sport: "rad", titel: "Tempo Über-Unter", art: "schluessel", dyn: true, wissen: "modelle", quellen: ["stoeggl2015", "seiler2010"],
      zweck: "Pyramide aus FatMax, Tempo (Z3) und Sweet Spot, dazwischen locker: wechselnder Druck um die Schwelle herum, ohne sie zu überschreiten. Verbessert den Fettstoffwechsel und die nachhaltige Leistung.",
      form(o) { const d = Math.max(60, o.d || 105), n = Math.max(1, Math.min(3, Math.floor((d - 15 + 10) / 42))); return { n, rest: Math.max(0, d - 15 - n * 32 - (n - 1) * 10) }; },
      teile(o) { const f = this.form(o); return [["z1", 5], ["fatmax", 5]].concat(f.rest > 0 ? [["z2", f.rest]] : [], wdh(f.n, [["fatmax", 12], ["z3", 10], ["z3o", 10]], [["z2", 10]]), [["z1", 5]]); },
      ablauf(o) { const f = this.form(o); return ["5 min einrollen, 5 min FatMax" + (f.rest > 0 ? `, ${f.rest} min Z2` : ""), `${f.n} × (12 min FatMax, 10 min Tempo, 10 min Sweet Spot)${f.n > 1 ? ", 10 min Z2 dazwischen" : ""}`, "Trittfrequenz 90–110", "5 min ausrollen"]; } },
    /* V9.99.135 trittfrequenz-1.0 (Silas 20.12.2026: Trittfrequenz-Einheiten wie bei enduco): ein Abschnitt trägt die Trittfrequenz als drittes Feld [Art, Minuten, { tf: [von, bis] }]; alles andere (Zone, Last,
       Profil) rechnet wie bisher. Die Wochenplanung wählt beide nicht von selbst: Die Übersicht von Hansen & Rønnestad (2017) findet keinen klaren Vorteil. Trittfrequenzen, Blocklängen und Mengen sind eigene Festlegungen. */
    rad_tf_wechsel: { sport: "rad", titel: "Trittfrequenz-Wechsel", art: "locker", wissen: "intervalle", quellen: ["mater2021", "hansen2017"],
      zweck: "Grundlage mit Abwechslung: rund treten bei hoher Trittfrequenz, ohne dass die Einheit härter wird. Dass das schneller macht, ist nicht belegt; der Gewinn ist das Gefühl für den Tritt.",
      form: (o) => { const U = o.d - 15, n = Math.max(3, Math.min(8, Math.floor((U + 5) / 10))); return { n, vorne: 5 + Math.max(0, U - n * 5 - (n - 1) * 5) }; },
      teile(o) { const f = this.form(o); return [["z1", 5], ["z2", f.vorne]].concat(wdh(f.n, [["z2", 5, { tf: [100, 110] }]], [["z2", 5]]), [["z1", 5]]); },
      ablauf(o) { const f = this.form(o); return [`5 min einrollen, ${f.vorne} min Z2`, `${f.n} × 5 min Trittfrequenz 100–110, dazwischen 5 min wie gewohnt`, "gleiche Leistung in beiden Teilen, leichter Gang; hüpfst du im Sattel, etwas langsamer treten", "5 min locker ausfahren"]; } },
    rad_berg: { sport: "rad", titel: "Berg-Intervalle", art: "schluessel", dyn: true, wissen: "intervalle", quellen: ["hansen2017", "kristoffersen2014"],
      zweck: "Sweet Spot mit tiefer Trittfrequenz, wie an einem steilen Pass: den Druck auf dem Pedal üben. Ein klarer Vorteil gegenüber der gewohnten Trittfrequenz ist nicht belegt.",
      form: (o) => { const d = Math.max(50, o.d || 75), n = Math.max(2, Math.min(6, Math.floor((d - 25 + 4) / 12))); return { n, rest: Math.max(0, d - 20 - n * 8 - (n - 1) * 4) }; },
      teile(o) { const f = this.form(o); return [["z1", 5], ["z2", 10]].concat(wdh(f.n, [["z3o", 8, { tf: [55, 65] }]], [["z1", 4]]), f.rest > 0 ? [["z2", f.rest]] : [], [["z1", 5]]); },
      ablauf(o) { const f = this.form(o); return ["15 min einfahren (Z1–Z2)", `${f.n} × 8 min knapp unter LT2, Trittfrequenz 55–65, 4 min locker dazwischen`, "schwerer Gang, sitzen bleiben, Oberkörper ruhig; am besten bergauf", "zwickt das Knie: Trittfrequenz erhöhen oder abbrechen", f.rest > 0 ? `${f.rest} min Z2, 5 min ausfahren` : "5 min ausfahren"]; } },
    /* V8.4 abwechslung-1.0: gleicher Reiz in anderer Form (Familien in V64.FAMILIEN; die erste Form ist die Vergleichseinheit) */
    rad_vo2_4x5: { sport: "rad", titel: "VO2max 4 × 5 min", art: "schluessel", wissen: "intervalle", quellen: ["roennestad2015", "buchheit2013a"],
      zweck: "Gleicher Reiz wie 30/15 in langen Stücken: Zeit nahe der maximalen Sauerstoffaufnahme. Diese Form war in der Studie zu 30/15 die Vergleichsgruppe.",
      wdh: (o) => (o.kurz ? 3 : 4),
      teile(o) { const n = this.wdh(o); return mitAus([["z1", 5], ["z2", 10]].concat(wdh(n, [["vo2", 5]], [["z1", 2.5]])), n === 4 ? 60 : 50); },
      ablauf(o) { return ["15 min einfahren (Z1–Z2)", `${this.wdh(o)} × 5 min hart, 2:30 min locker dazwischen`, "hart = gleichmässig, die letzte Wiederholung gleich stark wie die erste", "ausfahren"]; } },
    rad_vo2_4020: { sport: "rad", titel: "VO2max 40/20", art: "schluessel", wissen: "intervalle", quellen: ["buchheit2013a", "roennestad2015"],
      zweck: "Gleicher Reiz wie 30/15 in etwas längeren Stücken: viel Zeit nahe der maximalen Sauerstoffaufnahme mit kurzen Pausen (übliche Variante, keine eigene Studie).",
      serien: (o) => (o.kurz ? 2 : 3),
      teile(o) { const n = this.serien(o); return mitAus([["z1", 5], ["z2", 10]].concat(wdh(n, wdh(10, [["vo2", 40 / 60], ["pause", 20 / 60]]), [["z1", 3]])), n === 3 ? 60 : 50); },
      ablauf(o) { return ["15 min einfahren (Z1–Z2)", `${this.serien(o)} Serien à 10 × 40 s hart / 20 s locker, 3 min locker zwischen den Serien`, "hart = so stark, dass alle Wiederholungen gleich bleiben", "rund 10 min ausfahren"]; } },
    rad_schwelle_4x10: { sport: "rad", titel: "Schwelle 4 × 10 min", art: "schluessel", wissen: "modelle", quellen: ["stoeggl2015", "seiler2010"],
      zweck: "Gleicher Reiz wie 3 × 15 min in kürzeren Stücken: lange Zeit knapp unter LT2, etwas leichter zu halten.",
      wdh: (o) => (o.kurz ? 3 : 4),
      teile(o) { const n = this.wdh(o); return mitAus([["z1", 5], ["z2", 10]].concat(wdh(n, [["z3o", 10]], [["z1", 3]])), n === 4 ? 80 : 60); },
      ablauf(o) { return ["15 min einfahren", `${this.wdh(o)} × 10 min knapp unter LT2, 3 min locker dazwischen`, "gleichmässig fahren, die letzte Wiederholung nicht schneller", "ausfahren"]; } },
    rad_schwelle_3x12: { sport: "rad", titel: "Schwelle 3 × 12 min", art: "schluessel", wissen: "modelle", quellen: ["stoeggl2015", "seiler2010"],
      zweck: "Gleicher Reiz wie 3 × 15 min, etwas kürzer: Zeit knapp unter LT2 bei überschaubarer Ermüdung.",
      wdh: (o) => (o.kurz ? 2 : 3),
      teile(o) { const n = this.wdh(o); return mitAus([["z1", 5], ["z2", 10]].concat(wdh(n, [["z3o", 12]], [["z1", 4]])), n === 3 ? 75 : 55); },
      ablauf(o) { return ["15 min einfahren", `${this.wdh(o)} × 12 min knapp unter LT2, 4 min locker dazwischen`, "gleichmässig fahren", "ausfahren"]; } },
    rad_tempo_3x15: { sport: "rad", titel: "Tempo 3 × 15 min", art: "schluessel", wissen: "modelle", quellen: ["stoeggl2015", "seiler2010"],
      zweck: "Gleicher Reiz wie 2 × 20 min: gleichmässig zwischen LT1 und LT2, nahe am Tempo langer Rennen (Begründung, keine Studie).",
      wdh: (o) => (o.kurz ? 2 : 3),
      teile(o) { const n = this.wdh(o); return mitAus([["z1", 5], ["z2", 10]].concat(wdh(n, [["z3", 15]], [["z1", 5]])), n === 3 ? 80 : 55); },
      ablauf(o) { return ["15 min einfahren", `${this.wdh(o)} × 15 min Z3 (Tempo), 5 min locker dazwischen`, "Aero-Position üben, wenn möglich", "ausfahren"]; } },
    lauf_vo2_5x3: { sport: "lauf", titel: "VO2max 5 × 3 min", art: "schluessel", wissen: "intervalle", quellen: ["buchheit2013a", "helgerud2007"],
      zweck: "Gleicher Reiz wie 4 × 4 min in kürzeren Stücken: Zeit nahe der maximalen Sauerstoffaufnahme, etwas leichter zu dosieren.",
      wdh: (o) => (o.kurz ? 3 : 5),
      teile(o) { const n = this.wdh(o); return mitAus([["z1", 5], ["z2", 10]].concat(wdh(n, [["vo2", 3]], [["z1", 2]])), n === 5 ? 50 : 35); },
      ablauf(o) { return ["15 min einlaufen", `${this.wdh(o)} × 3 min hart, 2 min Trab dazwischen`, "hart = kontrolliert, die letzte Wiederholung gleich schnell wie die erste", "auslaufen"]; } },
    lauf_vo2_3030: { sport: "lauf", titel: "VO2max 30/30", art: "schluessel", wissen: "intervalle", quellen: ["buchheit2013a"],
      zweck: "Kurze schnelle Stücke mit gleich langen Trabpausen: viel Zeit nahe der maximalen Sauerstoffaufnahme bei kleinerer Belastung je Stück.",
      serien: (o) => (o.kurz ? 1 : 2),
      teile(o) { const n = this.serien(o); return mitAus([["z1", 5], ["z2", 10]].concat(wdh(n, wdh(12, [["vo2", 0.5], ["pause", 0.5]]), [["z1", 4]])), n === 2 ? 55 : 35); },      // V9.99.148: 55 statt 51 min – die Standarddauer 50 ergab nur eine Serie
      ablauf(o) { return ["15 min einlaufen", `${this.serien(o)} Serie${this.serien(o) > 1 ? "n" : ""} à 12 × 30 s schnell / 30 s Trab${this.serien(o) > 1 ? ", 4 min Trab zwischen den Serien" : ""}`, "schnell = etwa das Tempo, das du 6 min halten könntest", "auslaufen"]; } },
    /* V9.99.135 vo2max-lang-1.0: lange Intervalle; bei 2, 4 und 6 min erreichten Läufer ähnlich hohe Spitzen, als günstig gelten 3 bis 5 min (Seiler & Sjursen 2004) – darum 5 min, nicht länger */
    lauf_vo2_4x5: { sport: "lauf", titel: "VO2max 4 × 5 min", art: "schluessel", wissen: "intervalle", quellen: ["seiler2004", "buchheit2013a"],
      zweck: "Lange VO2max-Intervalle: weniger Starts, dafür länger am Stück nahe der maximalen Sauerstoffaufnahme. 5 min sind das obere Ende der Dauer, die sich bei gut trainierten Läufern bewährt hat.",
      wdh: (o) => (o.kurz ? 2 : 4),
      teile(o) { const n = this.wdh(o); return mitAus([["z1", 5], ["z2", 10]].concat(wdh(n, [["vo2", 5]], [["z1", 3]])), n === 4 ? 55 : 35); },
      ablauf(o) { return ["15 min einlaufen", `${this.wdh(o)} × 5 min hart, 3 min Trab dazwischen`, "etwas ruhiger beginnen als bei 4 × 4 min: Das Tempo muss 5 min halten, die letzte Wiederholung gleich schnell wie die erste", "auslaufen"]; } },
    lauf_tempo_2x15: { sport: "lauf", titel: "Tempo 2 × 15 min", art: "schluessel", wissen: "modelle", quellen: ["stoeggl2015", "seiler2010"],
      zweck: "Gleicher Reiz wie 3 × 10 min in längeren Stücken: zügiges Laufen gleichmässig halten (Begründung, keine Studie).",
      wdh: (o) => (o.kurz ? 1 : 2),
      teile(o) { const n = this.wdh(o); return mitAus([["z1", 5], ["z2", 10]].concat(wdh(n, [["z3", 15]], [["z1", 3]])), n === 2 ? 60 : 40); },
      ablauf(o) { return ["15 min einlaufen", `${this.wdh(o)} × 15 min Z3${this.wdh(o) > 1 ? ", 3 min Trab dazwischen" : ""}`, "auslaufen"]; } },
    lauf_tempo_4x8: { sport: "lauf", titel: "Tempo 4 × 8 min", art: "schluessel", wissen: "modelle", quellen: ["stoeggl2015", "seiler2010"],
      zweck: "Gleicher Reiz wie 3 × 10 min in kürzeren Stücken: zügig laufen, ohne tief in die Ermüdung zu gehen (Begründung, keine Studie).",
      wdh: (o) => (o.kurz ? 3 : 4),
      teile(o) { const n = this.wdh(o); return mitAus([["z1", 5], ["z2", 10]].concat(wdh(n, [["z3", 8]], [["z1", 2]])), n === 4 ? 60 : 45); },
      ablauf(o) { return ["15 min einlaufen", `${this.wdh(o)} × 8 min Z3, 2 min Trab dazwischen`, "auslaufen"]; } },
    schwimm_css_200: { sport: "schwimm", titel: "CSS 200er", art: "schluessel_s", wissen: "schwimmen", quellen: ["wakayoshi1992", "dekerle2005"],
      zweck: "Gleicher Reiz wie die CSS-Wiederholungen in längeren Stücken: 200 m im CSS-Tempo mit kurzen Pausen.",
      n: (o) => (isNum(o.css_s) ? clamp(Math.round((o.d - 20) / ((2 * o.css_s + 20) / 60)), o.d >= 45 ? 6 : 3, 10) : null),
      teile(o) { const n = this.n(o) || 5, w = isNum(o.css_s) ? (2 * o.css_s + 20) / 60 : 4; return mitAus([["z2", 10]].concat(wdh(n, [["css", w]])), o.d); },
      ablauf(o) { const n = this.n(o); return ["10 min einschwimmen", n ? `${n} × 200 m in ${mmss(2 * o.css_s)} (dein CSS), 20 s Pause` : "4–6 × 200 m zügig, 20 s Pause (noch kein CSS-Test: Tempo nach Gefühl)", "Rest locker, 200 m ausschwimmen"]; } },
    schwimm_css_300: { sport: "schwimm", titel: "CSS 300er", art: "schluessel_s", wissen: "schwimmen", quellen: ["wakayoshi1992", "dekerle2005"],
      zweck: "Gleicher Reiz wie die CSS-Wiederholungen in langen Stücken: 300 m im CSS-Tempo, das Tempo gleichmässig halten.",
      n: (o) => (isNum(o.css_s) ? clamp(Math.round((o.d - 20) / ((3 * o.css_s + 30) / 60)), o.d >= 45 ? 4 : 2, 6) : null),
      teile(o) { const n = this.n(o) || 4, w = isNum(o.css_s) ? (3 * o.css_s + 30) / 60 : 6; return mitAus([["z2", 10]].concat(wdh(n, [["css", w]])), o.d); },
      ablauf(o) { const n = this.n(o); return ["10 min einschwimmen", n ? `${n} × 300 m in ${mmss(3 * o.css_s)} (dein CSS), 30 s Pause` : "3–4 × 300 m zügig, 30 s Pause (noch kein CSS-Test: Tempo nach Gefühl)", "Rest locker, 200 m ausschwimmen"]; } },
    /* V9.99.126 schwimmeinheit-1.5 (Silas am 21.12.2026: «Schwimmen ausbauen»): zehn neue Schwimm-Einheiten in Anlehnung an die enduco-Listen (Grundlage, Tempo, VO2max), alles Kraul.
       Die Zeit (teile) ist eine Näherung für Wochenplan, TL und Balken; die Strecken, Pausen und Tempi stehen in SW.einheit (js/schwimmen.js) und gelten auf der Einheit-Seite und im Garmin-Workout. */
    schwimm_armkraft: { sport: "schwimm", titel: "Armkraft", art: "locker", wissen: "schwimmen", quellen: ["dekerle2005"],
      zweck: "Pull mit Pullbuoy und Paddles in der Grundlage: der Zug bekommt mehr Widerstand, das Tempo bleibt ruhig. Gute Armkraft hilft, die Zugphase lang und sauber zu halten (Begründung, keine Studie).",
      teile: (o) => [["z2", o.d]], ablauf: () => ["Einschwimmen und zwei Technikübungen", "Pull mit Pullbuoy und Paddles in 200-m-Stücken, 20 s Pause", "4 × 50 m Kraul ohne Hilfsmittel, dann locker ausschwimmen"] },
    schwimm_armpower: { sport: "schwimm", titel: "Arm Power", art: "locker", wissen: "schwimmen", quellen: ["dekerle2005"],
      zweck: "Grundlage mit kurzen Kraftsprints: ruhiger Pull, dazwischen wenige kräftige Züge mit Paddles, dann wieder locker. Bleibt locker, weil die harten Stücke nur 25 m lang sind (Begründung, keine Studie).",
      teile: (o) => [["z2", o.d]], ablauf: () => ["Einschwimmen und zwei Technikübungen", "Pull ruhig, dann 6 × 25 m Power mit Paddles (30 s Pause)", "Kraul ohne Hilfsmittel in 100-m-Stücken, locker ausschwimmen"] },
    schwimm_ausdauer: { sport: "schwimm", titel: "Ausdauer lang", art: "locker", wissen: "schwimmen", quellen: ["dekerle2005"],
      zweck: "Wenige lange Wiederholungen (400–800 m) mit gleichmässiger Atmung: Ausdauer und Rhythmus fürs Freiwasser; am Ende die letzten Meter etwas zügiger.",
      teile: (o) => [["z2", o.d]], ablauf: () => ["Einschwimmen und zwei Technikübungen", "Lange Wiederholungen (400–800 m), Atmung alle 3 Züge, 20 s Pause", "Schluss: 200 m etwas zügiger, locker ausschwimmen"] },
    schwimm_tempo_atmung: { sport: "schwimm", titel: "Tempo und Atmung", art: "schluessel_s", dyn: true, wissen: "schwimmen", quellen: ["wakayoshi1992", "dekerle2005"],
      zweck: "Zügige 100er knapp über dem CSS-Tempo mit ruhigem Atemrhythmus: Tempo halten, ohne die Atmung zu verlieren (Zone 3 der CSS-Zonen).",
      teile(o) { return swForm(o, "z3", 0.75); }, ablauf: () => ["Einschwimmen und Atemübungen", "100er zügig (Z3), Atmung alle 3 Züge, 15 s Pause; dann 4 × 50 m mit Atmung alle 2 Züge", "Rest locker, 200 m ausschwimmen"] },
    schwimm_tempo_flossen: { sport: "schwimm", titel: "Tempo mit Flossen", art: "schluessel_s", dyn: true, wissen: "schwimmen", quellen: ["wakayoshi1992", "dekerle2005"],
      zweck: "Zügige 100er mit Flossen: Beinschlag und Wasserlage tragen das Tempo; danach ohne Flossen das Gefühl behalten (Zone 3, mit Flossen etwas schneller).",
      teile(o) { return swForm(o, "z3", 0.75); }, ablauf: () => ["Einschwimmen und Steigerungen", "100er mit Flossen zügig (Z3), 20 s Pause; dann 4 × 50 m ohne Flossen", "Rest locker, 200 m ausschwimmen"] },
    schwimm_tempo_int: { sport: "schwimm", titel: "Tempo Intervalle", art: "schluessel_s", dyn: true, wissen: "schwimmen", quellen: ["wakayoshi1992", "dekerle2005"],
      zweck: "Drei Serien knapp über dem CSS-Tempo (100er, 50er, 100er) mit kurzen Pausen: viel Zeit im zügigen Bereich, Tempo über die ganze Einheit halten.",
      teile(o) { return swForm(o, "z3", 0.8); }, ablauf: () => ["Einschwimmen und Steigerungen", "100er zügig, dann 50er zügig, dann wieder 100er (Z3), je 10–15 s Pause", "Rest locker, 200 m ausschwimmen"] },
    schwimm_hit: { sport: "schwimm", titel: "HIT Intervalle", art: "schluessel_s", dyn: true, wissen: "schwimmen", quellen: ["buchheit2013a", "wakayoshi1992"],
      zweck: "Kurze, schnelle Wiederholungen (50 m und 100 m) deutlich über dem CSS-Tempo mit längerer Pause: trainiert Tempo und Zugfrequenz. Nur wenn du ausgeruht bist; die Seite plant sie nicht von selbst.",
      teile(o) { return swForm(o, "vo2", 0.4); }, ablauf: () => ["Einschwimmen und Steigerungen", "10 × 50 m schnell (20 s Pause), 200 m locker, dann 4 × 100 m schnell (30 s Pause)", "Rest locker Kraul, 200 m ausschwimmen"] },
    schwimm_hit_flossen: { sport: "schwimm", titel: "HIT Intervalle mit Flossen", art: "schluessel_s", dyn: true, wissen: "schwimmen", quellen: ["buchheit2013a", "wakayoshi1992"],
      zweck: "Schnelle 50er mit Flossen (hohe Zugfrequenz, die Beine tragen), danach 100er ohne Flossen. Flossen nehmen etwas Last von den Schultern. Nur von Hand gewählt.",
      teile(o) { return swForm(o, "vo2", 0.4); }, ablauf: () => ["Einschwimmen und Steigerungen", "8–14 × 50 m schnell mit Flossen (25 s Pause), 200 m locker", "100er schnell ohne Flossen (30 s Pause), locker ausschwimmen"] },
    schwimm_kraft_power: { sport: "schwimm", titel: "Kraft und Power", art: "schluessel_s", dyn: true, wissen: "schwimmen", quellen: ["buchheit2013a"],
      zweck: "Kurze Sprints (25 m) mit Paddles und ohne, dazwischen Pull mit kräftigem Zug: Kraft in der Zugphase und Frequenz. Lange Pausen, damit jeder Sprint schnell bleibt. Nur von Hand gewählt.",
      teile(o) { return swForm(o, "vo2", 0.3); }, ablauf: () => ["Einschwimmen und Steigerungen", "8–16 × 25 m Sprint mit Paddles (40 s Pause)", "Pull kräftig (100er, Z3), dann 25-m-Sprints ohne Hilfsmittel, locker ausschwimmen"] },
    schwimm_vo2_int: { sport: "schwimm", titel: "VO2max Intervalle", art: "schluessel_s", dyn: true, wissen: "schwimmen", quellen: ["buchheit2013a", "wakayoshi1992"],
      zweck: "200er schnell (etwa 3 min je Wiederholung) mit 40 s Pause, danach kurze 50er: viel Zeit nahe der maximalen Sauerstoffaufnahme. Hart: nur wenn du frisch bist. Nur von Hand gewählt.",
      teile(o) { return swForm(o, "vo2", 0.65); }, ablauf: () => ["Einschwimmen und Steigerungen", "3–7 × 200 m schnell (40 s Pause), 200 m locker", "50er schnell (20 s Pause), locker ausschwimmen"] },
    test_rad: { sport: "rad", titel: "Rad-Stufentest", art: "test", fix: V64.testDauer("rad"), wissen: "laktat-messen", quellen: ["jamnick2018", "bentley2007"],
      zweck: "LT1 und LT2 neu bestimmen und die Zonen nachführen. Laktat erst ab 160 W (darunter Einfahren), damit alle Tests vergleichbar bleiben.",
      stufen: () => V64.testStufen("rad"), teile: () => V64.testSchritte("rad").map((x) => ["test", x.min]),
      ablauf: () => ["10 min einfahren bei 120 W, dann 5 min bei 140 W (kein Laktat)", "ab 160 W Stufen à 5 min, je +20 W bis zur Ausbelastung (höchstens 400 W); Laktat in den letzten 30 s jeder Stufe, weiterfahren",
        "Ende, sobald du die Stufe nicht mehr halten kannst: die Dauer oben gilt bis 400 W, der Test endet meist früher", "10 min locker ausfahren", "am Vortag locker, gleiche Mahlzeit wie beim letzten Test"] },
    test_lauf: { sport: "lauf", titel: "Lauf-Stufentest", art: "test", fix: V64.testDauer("lauf"), wissen: "laktat-messen", quellen: ["jamnick2018", "bentley2007"],
      zweck: "LT1 und LT2 im Laufen neu bestimmen. Start bleibt bei 10,3 km/h: die flachen ersten Stufen liefern die Basis der Laktatkurve.",
      stufen: () => V64.testStufen("lauf"), teile: () => V64.testSchritte("lauf").map((x) => ["test", x.min]),
      ablauf: () => ["10 min locker einlaufen", "8 Stufen à 4:30 min von 10,3 km/h, je +1 km/h bis 17,3 km/h; nach jeder Stufe Pause für das Laktat, Taste drücken, wenn bereit (höchstens 2 min)",
        "Jede Stufe in zwei Hälften zu 2:15: nach der ersten Hälfte piept die Uhr, dann wenden und zurücklaufen – so bist du am Ende jeder Stufe wieder am Ausgangspunkt (z. B. an der Haustür beim Laktat messen)",
        "Draussen auf trockener, flacher Strecke, ohne Querungen; auf dem Laufband mit 1 % Steigung; Ende, sobald du die Stufe nicht mehr halten kannst (die Dauer oben gilt bis zur letzten Stufe)", "10 min locker auslaufen", "am Vortag locker"] },
    test_css: { sport: "schwimm", titel: "CSS-Test", art: "test", fix: 45, wissen: "schwimmen", quellen: ["wakayoshi1992", "dekerle2005"],
      zweck: "Schwimm-Massstab nachführen: CSS = (Zeit 400 m − Zeit 200 m) ÷ 2 pro 100 m.", teile: (o) => [["test", o.d]],
      ablauf: () => ["15 min einschwimmen", "400 m maximal, danach 10 min locker", "200 m maximal", "ausschwimmen; beide Zeiten auf der Seite eintragen"] },
    aktivierung: { sport: "rad", titel: "Aktivierung", art: "aktivierung", fix: 30, wissen: "taper", quellen: [],
      zweck: "Am Vortag kurz wach machen, nicht ermüden (übliche Praxis, keine Studie).", teile: () => [["z1", 10], ["z2", 8], ["z3", 1], ["z1", 2], ["z3", 1], ["z1", 2], ["z3", 1], ["z1", 5]],
      ablauf: () => ["30 min locker mit 3 × 1 min zügig", "Material und Verpflegung bereitlegen"] },
  });

  /* ---------------- Intensität je Sportart (intensitaet-1.1) ---------------- */
  /** Stufen: «locker» (nur unter LT1, Renntempo zählt als locker), «schwelle» (bis knapp unter LT2, CSS), «alles» (auch VO2max).
   *  Standard: überall «alles» = Vorschlag wie im Modell. Tests (Messung) und die Aktivierung vor dem Rennen gelten nicht als Training. */
  V64.STUFEN = ["locker", "schwelle", "alles"];
  V64.STUFE_TEXT = { locker: "nur locker", schwelle: "bis Schwelle", alles: "alles" };
  const RANG = (V64.RANG = { locker: 0, schwelle: 1, alles: 2 });
  V64.INTENSITAET_STANDARD = { schwimm: "alles", rad: "alles", lauf: "alles" };
  V64.STUFE_BAUSTEIN = { rad_vo2: "alles", lauf_vo2: "alles", rad_schwelle: "schwelle", rad_laktat: "schwelle", rad_tempo: "schwelle",
    lauf_tempo: "schwelle", lauf_laktat: "schwelle", schwimm_css: "schwelle", rad_sweet: "schwelle", rad_sweet_int: "schwelle", lauf_sweet: "schwelle",
    lauf_gleichmaessig: "schwelle", lauf_tempo_2x: "schwelle", lauf_tempo_3x: "schwelle", lauf_trio: "schwelle", rad_ueberunter: "schwelle", rad_berg: "schwelle", lauf_vo2_tempo: "alles", lauf_sweet_vo2: "alles",
    schwimm_tempo_atmung: "schwelle", schwimm_tempo_flossen: "schwelle", schwimm_tempo_int: "schwelle",                                                      // V9.99.126 schwimmeinheit-1.5
    schwimm_hit: "alles", schwimm_hit_flossen: "alles", schwimm_kraft_power: "alles", schwimm_vo2_int: "alles" };
  /** Ersatz derselben Sportart, wenn ein Baustein über der gewählten Stufe liegt. */
  V64.ERSATZ = { rad_vo2: { schwelle: "rad_schwelle", locker: "rad_locker" }, lauf_vo2: { schwelle: "lauf_tempo", locker: "lauf_locker" },
    rad_schwelle: { locker: "rad_locker" }, rad_laktat: { locker: "rad_locker" }, rad_tempo: { locker: "rad_locker" },
    lauf_tempo: { locker: "lauf_locker" }, lauf_laktat: { locker: "lauf_locker" }, schwimm_css: { locker: "schwimm_locker" },
    rad_sweet: { locker: "rad_locker" }, rad_sweet_int: { locker: "rad_locker" }, lauf_sweet: { locker: "lauf_locker" },
    lauf_gleichmaessig: { locker: "lauf_locker" }, lauf_tempo_2x: { locker: "lauf_locker" }, lauf_tempo_3x: { locker: "lauf_locker" }, lauf_trio: { locker: "lauf_locker" }, rad_ueberunter: { locker: "rad_locker" }, rad_berg: { locker: "rad_locker" },
    lauf_vo2_tempo: { schwelle: "lauf_trio", locker: "lauf_locker" }, lauf_sweet_vo2: { schwelle: "lauf_sweet", locker: "lauf_locker" },
    schwimm_tempo_atmung: { locker: "schwimm_locker" }, schwimm_tempo_flossen: { locker: "schwimm_locker" }, schwimm_tempo_int: { locker: "schwimm_locker" },    // V9.99.126
    schwimm_hit: { schwelle: "schwimm_tempo_int", locker: "schwimm_locker" }, schwimm_hit_flossen: { schwelle: "schwimm_tempo_flossen", locker: "schwimm_locker" },
    schwimm_kraft_power: { schwelle: "schwimm_tempo_atmung", locker: "schwimm_locker" }, schwimm_vo2_int: { schwelle: "schwimm_tempo_int", locker: "schwimm_locker" } };
  /* ---------------- Abwechslung (abwechslung-1.0, V8.4) ---------------- */
  /** Familien desselben Reizes: die erste Form ist die Vergleichseinheit, die anderen sind Varianten mit ähnlicher Zeit im selben Bereich. */
  V64.FAMILIEN = { rad_vo2: ["rad_vo2", "rad_vo2_4x5", "rad_vo2_4020"], lauf_vo2: ["lauf_vo2", "lauf_vo2_5x3", "lauf_vo2_3030", "lauf_vo2_4x5"],
    rad_schwelle: ["rad_schwelle", "rad_schwelle_4x10", "rad_schwelle_3x12"], rad_tempo: ["rad_tempo", "rad_tempo_3x15"],
    lauf_tempo: ["lauf_tempo", "lauf_tempo_2x15", "lauf_tempo_4x8"], schwimm_css: ["schwimm_css", "schwimm_css_200", "schwimm_css_300"] };
  /** Schwelle mit Laktat (norwegisch) bleibt bewusst gleich: dieselbe Einheit mit Laktat ist selbst ein Vergleich. */
  V64.FORM_START = "2026-01-05";
  V64.FORM_VIERTE_AB = "2027-01-04";                                 // V9.99.135: erste Woche, in der die vierte Form einer Familie mitläuft – schon geplante und gesendete Wochen davor bleiben, wie sie sind
  V64.familieVon = (id) => Object.keys(V64.FAMILIEN).find((f) => V64.FAMILIEN[f].includes(id)) || null;
  /** Form einer Schlüsseleinheit in der Woche ab montag: Woche 0, 3, 6 … (ab V64.FORM_START) die Vergleichseinheit, dazwischen die Varianten
   *  der Reihe nach (eigene Festlegung); mit vier Formen (V9.99.135) laufen die drei Varianten über die Wochen weiter. → { id, nr, n, vergleich, familie } */
  V64.formFuer = function (id, woche) {
    const f = V64.familieVon(id), F0 = f ? V64.FAMILIEN[f] : null, F = F0 && montag(woche) < V64.FORM_VIERTE_AB ? F0.slice(0, 3) : F0;
    if (!F || F.length < 2) return { id, nr: 0, n: 1, vergleich: false, familie: f };
    const k = Math.round((T(montag(woche)) - T(V64.FORM_START)) / 6048e5), slot = ((k % 3) + 3) % 3, lauf = F.length > 3 ? 2 * Math.floor(k / 3) : 0;      // bis drei Formen wie bisher
    const nr = slot === 0 ? 0 : 1 + ((lauf + slot - 1) % (F.length - 1));
    return { id: F[nr], nr, n: F.length, vergleich: nr === 0, familie: f };
  };
  /* ---------------- Rotation der Grundlage (grundlage-rotation-1.0, V9.99.118) ----------------
   Silas 21.12.2026: «bei der Webseite gibt es fast einfach nur Grundlagen locker … Fettmax-Pyramiden, Fettmax-Blöcke, Z1 lockere Läufe». Die Vorlagen gab es seit V9.18/V9.19/V9.61, die Wochenplanung
   wählte sie aber nie (nur die FatMax-Fahrt am Mittwoch). Jetzt wechselt die Form der beiden lockeren Einheiten unter der Woche (Rad Mittwoch, Lauf Freitag) in einer Fünfwochen-Reihe ab
   V64.GRUND_START (fünf, weil die Erholungswoche alle vier Wochen kommt – so fällt keine Form dauernd in sie): Rad FatMax gleichmässig + Lauf Z1 · Rad FatMax-Intervalle + Lauf FatMax gleichmässig ·
   Rad FatMax gleichmässig + Lauf FatMax-Intervalle · Rad Z1 + Lauf locker (breites Z2) · Rad FatMax-Intervalle + Lauf locker. Höchstens eine strukturierte Grundlage je Woche, nie in Erholungs-, Taper-, Lager- und Rückkehrwochen, nie nach einer Laufpause; alles bleibt «locker» (Art locker,
   keine Schlüsseleinheit). Der Mittwoch liegt zwischen der Schlüsseleinheit am Dienstag (Lauf) und am Donnerstag (Rad), der Freitag danach: dort passt Z1 am besten, darum steht Z1 in der Reihe.
   Die FatMax-Pyramide kommt bewusst NICHT von selbst: ihre Tempo-Mitte (Z3) gehört nicht zwischen zwei harte Tage (Hart-leicht-Regel); sie bleibt im Blatt «Training planen» wählbar.
   Die lange Ausfahrt und der lange Lauf bleiben breites Z2. Eigene Festlegung, nicht aus einer Studie. Nur im Triathlon-Plan (nicht in den Plänen «nur Rad» oder «nur Lauf»). */
  V64.GRUND_START = "2026-01-05";                                    // Montag, ab dem die Reihe zählt (wie V64.FORM_START; eigene Konstante, damit sich die beiden Reihen unabhängig verschieben lassen)
  V64.GRUND_REIHE = [{ rad: "fatmax", lauf: "z1" }, { rad: "int", lauf: "fatmax" }, { rad: "fatmax", lauf: "int" }, { rad: "z1", lauf: "locker" }, { rad: "int", lauf: "locker" }];
  V64.GRUND_GRENZE = { rad_fatmax_int: [60, 300], rad_z1: [30, 120], lauf_fatmax_int: [60, 150], lauf_fatmax: [30, 150], lauf_z1: [30, 60] };   // Minuten, wie die Vorlagen-Bereiche in js/v66.js
  /** Form der lockeren Einheit unter der Woche → null (wie bisher: Rad FatMax gleichmässig am Mittwoch, Lauf locker) oder { form, id }. opt = { aktiv }. */
  V64.grundFuer = function (sport, woche, d, opt) {
    if (!(opt && opt.aktiv) || !isNum(d) || (sport !== "rad" && sport !== "lauf")) return null;
    const k = Math.round((T(montag(woche)) - T(V64.GRUND_START)) / 6048e5), slot = ((k % V64.GRUND_REIHE.length) + V64.GRUND_REIHE.length) % V64.GRUND_REIHE.length, G = V64.GRUND_GRENZE;
    const passt = (id) => d >= G[id][0] && d <= G[id][1];
    const w = V64.GRUND_REIHE[slot][sport];
    if (sport === "rad") return w === "int" && passt("rad_fatmax_int") ? { form: "int", id: "rad_fatmax_int" } : w === "z1" && passt("rad_z1") ? { form: "z1", id: "rad_z1" } : null;
    if (w === "int") return passt("lauf_fatmax_int") ? { form: "int", id: "lauf_fatmax_int" } : passt("lauf_fatmax") ? { form: "fatmax", id: "lauf_fatmax" } : null;
    return w === "fatmax" && passt("lauf_fatmax") ? { form: "fatmax", id: "lauf_fatmax" } : w === "z1" && passt("lauf_z1") ? { form: "z1", id: "lauf_z1" } : null;
  };
  /* V9.99.126 schwimm-rotation-1.0 (Etappe 7, «Schwimmen ausbauen»): Abwechslung beim Schwimmen unter der Woche.
     Dienstag (ohne Kurs) und Sonntag nehmen die lockeren Formen im Wechsel (locker, Armkraft, Arm Power, Ausdauer lang; der Sonntag liegt zwei Formen weiter als der Dienstag, nie dieselbe an beiden Tagen).
     Jede fünfte Woche steht am Donnerstag eine Tempo-Form (Tempo und Atmung, mit Flossen, Intervalle) statt der CSS-Serie (fünf, weil die Erholungswoche alle vier Wochen kommt). Nie in Erholungs-, Taper-,
     Lager- und Krankheitswochen (dort ist `aktiv` falsch). Die harten Formen (HIT, Kraft und Power, VO2max) plant die Seite nie von selbst, wie die Pyramide beim Rad: nur von Hand. */
  V64.SCHWIMM_GRUND = ["schwimm_locker", "schwimm_armkraft", "schwimm_armpower", "schwimm_ausdauer"];
  V64.SCHWIMM_TEMPO = ["schwimm_tempo_atmung", "schwimm_tempo_flossen", "schwimm_tempo_int"];
  V64.SCHWIMM_AB = "2026-12-28";                                  // erste Woche mit der Schwimm-Rotation: bereits geplante und gesendete Wochen davor ändern sich nicht
  const wocheNr = (woche) => Math.round((T(montag(woche)) - T(V64.GRUND_START)) / 6048e5);
  /** Grundlage-Form für Dienstag (tagIdx 0) oder Sonntag (tagIdx 1); d = Dauer in Minuten; ohne `aktiv` oder unter 30 min immer «schwimm_locker». */
  /** V9.99.153 kurs-ausfall-1.0: Ist der Dienstag ds ein Kurstag? k = { kurs_von, kurs_bis, kurs_aus: ["JJJJ-MM-TT"] }; leere Grenzen = offen. */
  V64.kursTag = (ds, k) => (!k || ((!k.kurs_bis || ds <= k.kurs_bis) && (!k.kurs_von || ds >= k.kurs_von) && !(Array.isArray(k.kurs_aus) && k.kurs_aus.includes(ds))));
  V64.schwimmGrund = function (woche, tagIdx, d, opt) {
    if (!(opt && opt.aktiv) || !isNum(d) || d < 30 || montag(woche) < V64.SCHWIMM_AB) return "schwimm_locker";
    const G = V64.SCHWIMM_GRUND, n = G.length;
    return G[(((wocheNr(woche) + 2 * tagIdx) % n) + n) % n];
  };
  /** Tempo-Form für den Donnerstag oder null (dann die CSS-Serie wie bisher); d = Dauer in Minuten. */
  V64.schwimmTempo = function (woche, d, opt) {
    if (!(opt && opt.aktiv) || !isNum(d) || d < 40 || montag(woche) < V64.SCHWIMM_AB) return null;
    const k = wocheNr(woche), n = ((k % 5) + 5) % 5;
    return n === 4 ? V64.SCHWIMM_TEMPO[(((Math.floor(k / 5)) % 3) + 3) % 3] : null;
  };
  for (const F of Object.values(V64.FAMILIEN)) for (const id of F.slice(1)) {                // Varianten erben Stufe und Ersatz der Vergleichseinheit
    if (V64.STUFE_BAUSTEIN[F[0]]) V64.STUFE_BAUSTEIN[id] = V64.STUFE_BAUSTEIN[F[0]];
    if (V64.ERSATZ[F[0]]) V64.ERSATZ[id] = V64.ERSATZ[F[0]];
  }
  /** Gespeicherte Wahl (Eintrag «modell») → { schwimm, rad, lauf }; fehlend oder unbekannt = «alles». */
  V64.intensitaet = function (eintrag) {
    const x = (eintrag && eintrag.intensitaet) || {}, out = {};
    for (const sp of ["schwimm", "rad", "lauf"]) out[sp] = V64.STUFEN.includes(x[sp]) ? x[sp] : "alles";
    return out;
  };
  /** Baustein-ID unter der Grenze «stufe» (unverändert, wenn erlaubt). */
  V64.kappen = function (id, stufe) {
    const s = V64.STUFE_BAUSTEIN[id] || "locker", g = RANG[stufe] != null ? RANG[stufe] : 2;
    if (RANG[s] <= g) return id;
    const E = V64.ERSATZ[id] || {};
    return E[stufe] || E.locker || id;
  };
  /** Höchste Intensität einer geplanten Einheit (Enduco): aus den Zielen der Schritte (Balkenprofil); ohne Ziele aus dem Titel
   *  (VO2max, anaerob, Sprint, Neuro → «alles»; Schwelle, Tempo, Sweet Spot, CSS, Über-Unter → «schwelle»; Fatmax, Grundlage, locker,
   *  Regeneration → «locker»; das stärkste Wort zählt). → { stufe, quelle } oder null (nicht beurteilbar). */
  V64.planStufe = function (balken, text) {
    let best = null;
    for (const b of balken || []) {
      const k = V64.DREI[b && b.key], st = k === "hart" ? "alles" : k === "mittel" ? "schwelle" : k === "locker" ? "locker" : null;
      if (st && (best == null || RANG[st] > RANG[best])) best = st;
    }
    if (best) return { stufe: best, quelle: "ziele" };
    const t = String(text || "");
    if (/vo\s*2|vo₂|anaerob|sprint|neuro/i.test(t)) return { stufe: "alles", quelle: "titel" };
    if (/schwelle|threshold|sweet\s*spot|tempo|\bcss\b|über[- ]?unter/i.test(t)) return { stufe: "schwelle", quelle: "titel" };
    if (/fat\s*max|grundlage|locker|regeneration|erholung|recovery|\beasy\b/i.test(t)) return { stufe: "locker", quelle: "titel" };
    return null;
  };

  /* ---------------- Nur Rad oder nur Laufen (sportart-1.0, V8.4.1) ----------------
     Zweite Schlüsseleinheit der Woche je Modell (eigene Festlegung): polarisiert eine zweite VO2max-Form (zwei harte Einheiten wie in polarisierten
     Programmen üblich), pyramidal Tempo; Schwelle mit Laktat Rad Schwelle, Laufen Tempo; rennspezifisch VO2max als Gegenstück zum Renntempo. */
  V64.SCHLUESSEL2 = { polarisiert: { rad: "rad_vo2", lauf: "lauf_vo2" }, pyramidal: { rad: "rad_tempo", lauf: "lauf_tempo" },
    schwelle: { rad: "rad_schwelle", lauf: "lauf_tempo" }, rennspezifisch: { rad: "rad_vo2", lauf: "lauf_vo2" } };
  /** Wie viele Einheiten je Woche (eigene Festlegung): Rad 3 bis 6 Ausfahrten, Laufen 3 bis 6 Läufe; ab 6 h Rad bzw. 4,5 h Laufen eine zweite Schlüsseleinheit. */
  // lang_f: die lange Einheit bekommt lang_f-mal den Anteil einer lockeren an der Zeit ohne Schlüsseleinheiten (höchstens V64.LANG der Phase); lockere höchstens so lang wie die lange
  V64.EINZEL = { rad: { n: (H) => (H < 4 ? 3 : H < 7 ? 4 : H < 10 ? 5 : 6), zweiter_h: 6, lang_f: 1.6, lang_min: 60, locker: [45, 150], tage: ["Mi", "So", "Fr", "Do"], lang_tag: "Sa" },
    lauf: { n: (H) => (H < 3.5 ? 3 : H < 5 ? 4 : H < 7 ? 5 : 6), zweiter_h: 4.5, lang_f: 1.4, lang_min: 40, locker: [30, 75], tage: ["Mi", "Sa", "Fr", "Do"], lang_tag: "So" } };

  /* ---------------- Lauf-ABC (lauf-abc-1.0, V8.4.1) ----------------
     Silas' Wunsch vom 18.11.2026: die Lauf-ABC aus Enduco auch bei den harten Läufen. Namen, Sätze und Zeiten wie in seinen Enduco-Einheiten
     (Bildschirmfotos, nie im Repository), die Ausführung in eigenen Worten. Vor VO2max-Läufen die Koordination (schnelle, dynamische Übungen),
     vor Tempo- und Schwellenläufen die Beweglichkeit (eigene Festlegung). Ablauf: 10 min einlaufen, Lauf-ABC, Hauptteil; das Auslaufen wird
     um den Rest kürzer (mindestens 5 min), damit die Einheit so lang bleibt wie geplant. */
  V64.LAUF_ABC = {
    A: { titel: "Lauf-ABC · Beweglichkeit", kurz: "Beweglichkeit", dauer: 6, uebungen: [
      { id: "wachschuetteln", merk: "locker federn", name: "Wachschütteln", saetze: 2, wert: "15 s", text: "Locker auf der Stelle federn, Arme und Beine ausschütteln." },
      { id: "unterer_ruecken", merk: "Knie weich, hängen lassen", name: "Unterer Rücken", uhr: "Rücken", saetze: 2, wert: "20 s halten", text: "Knie leicht gebeugt, den Oberkörper nach vorne hängen lassen; Rücken und Nacken locker." },
      { id: "fussgelenke", merk: "Vorfuss, Boden heiss", name: "Fussgelenksarbeit", uhr: "Fussgelenke", saetze: 2, wert: "15 s", text: "Kleine schnelle Schritte über den Vorfuss abrollen, die Ferse kommt kaum vom Boden." },
      { id: "huehnerscheuchen", merk: "Arme pendeln", name: "Hühnerscheuchen", saetze: 2, wert: "10 Wdh.", text: "Vorgebeugt die Arme locker hin und her schwingen – Schultern und oberen Rücken lösen." },
      { id: "huefte_rotation", merk: "Knie auf, Bogen zurück", name: "Hüftgelenksrotation", uhr: "Hüftrotation", saetze: 2, wert: "10 Wdh.", text: "Auf einem Bein stehen, das Knie anheben, im Hüftgelenk nach aussen öffnen und zurückführen; Seite wechseln." }] },
    B: { titel: "Lauf-ABC · Koordination", kurz: "Koordination", dauer: 7.5, uebungen: [
      { id: "wachschuetteln", merk: "locker federn", name: "Wachschütteln", saetze: 2, wert: "15 s", text: "Locker auf der Stelle federn, Arme und Beine ausschütteln." },
      { id: "wechselschritte", merk: "kreuzen, Hüfte dreht", name: "Wechselschritte zur Seite", uhr: "Wechselschritte", saetze: 2, wert: "30 s (15 s je Seite)", text: "Seitwärts laufen, das hintere Bein kreuzt abwechselnd vor und hinter dem vorderen, die Hüfte dreht mit." },
      { id: "seitgalopp", merk: "Füsse treffen sich", name: "Seitgalopp", saetze: 2, wert: "30 s (15 s je Seite)", text: "Seitwärts galoppieren, die Füsse kommen kurz zusammen, die Arme schwingen über den Kopf mit." },
      { id: "hohe_knie", merk: "Knie hoch, aufrecht", name: "Hohe Knie", saetze: 2, wert: "20 s", text: "Kurze schnelle Schritte, die Knie bis etwa Hüfthöhe, aufrecht bleiben." },
      { id: "a_skip", merk: "Fuss unter den Körper", name: "A-Skip", saetze: 2, wert: "20 s", text: "Hüpfend vorwärts, abwechselnd ein Knie hoch, der Fuss setzt unter dem Körper auf, die Arme gegengleich." },
      { id: "glut_kicks", merk: "Ferse zum Po, Knie unten", name: "Glut Kicks", saetze: 2, wert: "20 s", text: "Anfersen: die Ferse kommt locker Richtung Gesäss, kurze schnelle Bodenkontakte." }] },
  };
  /** Welche Lauf-ABC zu einem Baustein gehört: harte Läufe (Schlüssel) ja, VO2max mit Koordination (B), sonst Beweglichkeit (A); Tests und lockere Läufe nie. */
  V64.abcVon = function (id) {
    const b = B[id]; if (!b || b.sport !== "lauf" || b.art !== "schluessel") return null;
    return V64.familieVon && V64.familieVon(id) === "lauf_vo2" ? "B" : "A";
  };
  /** Teile mit Lauf-ABC: Einlaufen auf 10 min, dann die ABC, dann der Hauptteil; das Auslaufen trägt den Rest (mindestens 5 min). */
  V64.mitAbc = function (teile, v) {
    const A = V64.LAUF_ABC[v], i = Array.isArray(teile) ? teile.findIndex((t) => t[0] !== "z1" && t[0] !== "z2") : -1;
    if (!A || i < 1) return teile;
    const ein = teile.slice(0, i).map((t) => t.slice()), rest = teile.slice(i).map((t) => t.slice());
    let summe = ein.reduce((x, t) => x + t[1], 0), weg = 0;
    for (let k = ein.length - 1; k >= 0 && summe > 10; k--) { const w = Math.min(ein[k][1], summe - 10); ein[k][1] -= w; summe -= w; weg += w; }
    const L = rest[rest.length - 1], zusatz = A.dauer - weg;
    if (zusatz > 0 && L && L[0] === "z1" && rest.length > 1) L[1] -= Math.min(zusatz, Math.max(0, L[1] - 5));
    return ein.filter((t) => t[1] > 0).concat([["abc", A.dauer]], rest.filter((t) => t[1] > 0));
  };
  /** Schritttext einer Übung für die Uhr (lauf-abc-uhr-1.0, V9.32.0): Name (Kurzname), Dosierung, Merksatz – höchstens 100 Zeichen, nie mitten im Wort abgeschnitten. */
  V64.abcSchrittText = function (u) {
    if (!u) return "Lauf-ABC";
    const t = `${u.uhr || u.name} ${u.saetze}×${u.wert}${u.merk ? ` · ${u.merk}` : ""}`;
    if (t.length <= 100) return t;
    const k = t.slice(0, 100), i = k.lastIndexOf(" "); return i > 20 ? k.slice(0, i) : k;
  };
  /** Kurztext für die Uhr (höchstens 100 Zeichen, nie mitten im Wort abgeschnitten). */
  V64.abcText = function (v) {
    const A = V64.LAUF_ABC[v]; if (!A) return "Lauf-ABC";
    const t = `Lauf-ABC: ${A.uebungen.map((u) => u.uhr || u.name).join(", ")} (je ${A.uebungen[0].saetze}×)`;
    return t.length <= 100 ? t : `Lauf-ABC ${A.kurz}: ${A.uebungen.length} Übungen, je ${A.uebungen[0].saetze}×`;
  };

  /** Einheit aus einem Baustein. o: { d, kurz, phase, css_s, abc }. → { id, sport, titel, dauer, teile, minuten {locker, mittel, hart}, … }
   *  lauf-abc-1.0: harte Läufe mit Lauf-ABC nach dem Einlaufen (o.abc === false: ohne). */
  V64.einheit = function (id, o) {
    const b = B[id]; if (!b) return null;
    const oo = Object.assign({}, o || {}); if (b.fix && !isNum(oo.d)) oo.d = b.fix;
    let teile = b.teile.call(b, oo).filter((t) => t[1] > 0);
    let ablauf = b.ablauf.call(b, oo);
    const abc = oo.abc === false ? null : V64.abcVon(id);
    if (abc) {
      const vorher = teile.reduce((s, t) => s + t[1], 0);
      teile = V64.mitAbc(teile, abc);
      // V9.22.0: Dauer frei – das Lauf-ABC steckt in der gewählten Dauer; den Unterschied trägt der grösste Abschnitt Z2/Tempo/knapp unter LT2 (mindestens 5 min bleiben)
      if (b.dyn && !b.abcMin && isNum(oo.d) && Math.abs(vorher - oo.d) < 0.6) {
        const diff = teile.reduce((s, t) => s + t[1], 0) - oo.d, ia = teile.findIndex((t) => t[0] === "abc");
        if (Math.abs(diff) > 1e-9 && ia >= 0) {
          if (diff < 0) teile[teile.length - 1][1] -= diff;     // zu kurz: das Auslaufen trägt den Rest
          else {                                                // zu lang: zuerst Z2 nach dem Lauf-ABC, sonst der grösste Tempo-Abschnitt
            const aus = (L) => teile.map((t, i) => [t, i]).filter(([t, i]) => i > ia && L.includes(t[0])).sort((a, c) => c[0][1] - a[0][1])[0];
            const k = aus(["z2"]) || aus(["z3", "z3o"]);
            if (k) teile[k[1]][1] = Math.max(5, teile[k[1]][1] - diff);
          }
        }
      }
      const A = V64.LAUF_ABC[abc], j = ablauf.findIndex((x) => /^15 min einlaufen/.test(x));
      const zeile = `${A.titel} (${ZEIT.min(A.dauer)}, ${A.uebungen.length} Übungen, je ${A.uebungen[0].saetze} Sätze)`;
      if (j >= 0) ablauf = ablauf.slice(0, j).concat([ablauf[j].replace(/^15 min/, "10 min"), zeile], ablauf.slice(j + 1));
      else ablauf = [zeile].concat(ablauf);
    }
    const dauer = teile.reduce((s, t) => s + t[1], 0);
    const minuten = { locker: 0, mittel: 0, hart: 0 };
    if (b.sport === "rad" || b.sport === "lauf") for (const [k, m] of teile) { const z = V64.DREI[k]; if (z) minuten[z] += m; }
    const e = { id, sport: b.sport, titel: b.titel, art: b.art, dauer: Math.round(dauer), teile, minuten, ablauf, zweck: b.zweck,
      quellen: b.quellen.slice(), wissen: b.wissen, kurz: !!oo.kurz, schluessel: b.art === "schluessel" };
    if (abc) { e.abc = abc; if (!e.quellen.includes("mcgowan2015")) e.quellen.push("mcgowan2015"); }
    if (oo.klasse && teile.some((t) => t[0] === "renntempo")) e.klasse = oo.klasse;      // renntempo-klasse-1.0: Rennklasse des nächsten A-Rennens bestimmt das Renntempo dieser Einheit
    // V9.99.112 titel-wdh-1.0 (Prüfung der geplanten Einheiten am 17.12.2026): die gekürzte Fassung («kurz», Erholungs-, Taper- und kurze Tage) hat weniger Wiederholungen – der Titel sagt es jetzt auch
    // («Tempo 3 × 15 min» wurde zu 2 × 15 min, hiess aber weiter 3 ×; bei einer Wiederholung: «Tempo 15 min»). Nur Bausteine mit `wdh` und «N × M min» im Titel.
    if (typeof b.wdh === "function") {
      const n = b.wdh.call(b, oo), m = /^(.*?)(\d+) × (\d+) min(.*)$/.exec(b.titel || "");
      if (m && isNum(n) && n >= 1 && n !== +m[2]) e.titel = n === 1 ? `${m[1]}${m[3]} min${m[4]}` : `${m[1]}${n} × ${m[3]} min${m[4]}`;
    }
    if (typeof b.stufen === "function") e.stufen = b.stufen.call(b, oo);          // V9.62.0 stufentest-vorlage-1.0: Stufen mit Zielwert und Laktat-Marke (Profil, Einheit-Seite, Export)
    // V9.21.0 fatmax-woche-1.0: die lockere Rad-Ausfahrt (Vorlage bleibt «rad_locker», damit Verlängern, Coach und Ersatz sie weiter kennen) mit der Hauptstrecke in FatMax statt breitem Z2
    if (oo.fatmax === true && id === "rad_locker" && isNum(oo.d) && oo.d >= 60) {
      const f = V64.einheit("rad_fatmax", { d: oo.d });
      Object.assign(e, { teile: f.teile, minuten: f.minuten, ablauf: f.ablauf, zweck: f.zweck, titel: "Grundlage (FatMax)", dauer: f.dauer, fatmax: true });
    }
    // V9.52.0 z1-gang-1.0: Grundlage bzw. lange Ausfahrt gleichmässig im oberen Z1 (Abschnittsart z1b, z. B. Z1 bis 150 W → 120–150 W) statt Z2/FatMax – von der Seite gesetzt, wenn die
    // Tagesform es verlangt (Coach-Anlass «gang»); die Vorlage bleibt «rad_locker» bzw. «rad_lang», damit Verlängern, Coach und Ersatz sie weiter kennen
    // V9.54.0 z1-lauf-1.0: dasselbe beim Laufen (lauf_locker, lauf_lang, lauf_fatmax): oberes Z1-Band, Puls bis zum Beginn von Z2, gleich lang (kein Zuschlag, siehe V64.Z1_LAUF_PLUS)
    const Z1_ID = { rad_locker: "rad", rad_lang: "rad", lauf_locker: "lauf", lauf_lang: "lauf", lauf_fatmax: "lauf", lauf_fatmax_int: "lauf", rad_fatmax: "rad", rad_fatmax_int: "rad", rad_fatmax_pyr: "rad" };   // V9.99.118: auch die Formen der Grundlage-Rotation
    if (oo.z1 === true && Z1_ID[id] && isNum(oo.d) && oo.d >= 30) {
      const rad = Z1_ID[id] === "rad", lang = id === "rad_lang" || id === "lauf_lang", ein = lang ? 10 : 5, d = Math.round(oo.d);
      delete e.fatmax;
      Object.assign(e, { teile: [["z1", ein], ["z1b", d - ein]], minuten: { locker: d, mittel: 0, hart: 0 }, dauer: d, z1: true,
        titel: rad ? (lang ? "Lange Ausfahrt (Z1)" : "Grundlage (Z1)") : (lang ? "Langer Lauf (Z1)" : "Lauf locker (Z1)"),
        ablauf: rad ? [`${ein} min einrollen, dann ${d - ein} min gleichmässig im oberen Z1`, "Ruhig und rund treten: heute zählt die Erholung für die nächste harte Einheit, nicht die Leistung (Puls bleibt tief)"]
          : [`${ein} min locker einlaufen, dann ${d - ein} min gleichmässig im oberen Z1`, "Ruhig und locker laufen: heute zählt die Erholung für die nächste harte Einheit; bei müden Beinen geht der Puls vor der Pace (lieber langsamer, damit der Puls im Z1 bleibt)"],
        zweck: `Locker und gleichmässig im oberen Z1: baut die Grundlage mit wenig Ermüdung weiter auf und lässt dich für die nächste harte Einheit frisch. Die Seite setzt sie, wenn die Tagesform es verlangt (${rad ? "z1-gang-1.0" : "z1-lauf-1.0"}).` });
    }
    if (id === "rad_z1" || id === "lauf_z1") e.z1 = true;                 // V9.61.0 z1-stufe-1.0: die gewählte Z1-Vorlage gilt wie die von der Tagesform gesetzte Fassung (kein Verdichten)
    return e;
  };

  /* ---------------- Ziele aus dem aktiven Zonenprofil ---------------- */
  const zone = (L, nr) => (Array.isArray(L) ? L.find((z) => z && z.z === "Z" + nr) || null : null);
  const W5 = (x) => Math.round(x / 5) * 5;
  /** Z5 (VO2max) hat im Profil keine Obergrenze. Für Anzeige und Export (Garmin, Zwift) gilt dieselbe: Rad 115 % der Leistung, Laufen 115 % der Geschwindigkeit
   *  (am 25.11.2026 an den eigenen 4–5-min-Intervallen geprüft: die Mitte des Bereichs liegt dort, wo die Wiederholungen tatsächlich gelingen; gefahren/gelaufen wird die Mitte). */
  V64.Z5_OBEN = 1.15;
  /** Obergrenze von Z5 aus dem Beginn: Rad Watt (auf 5 W), Laufen Pace in s/km (schneller); sonst null. */
  V64.z5Oben = function (sport, von) {
    if (!isNum(von) || von <= 0) return null;
    return sport === "rad" ? W5(von * V64.Z5_OBEN) : sport === "lauf" ? Math.round(von / V64.Z5_OBEN) : null;
  };
  /* ---------------- Kurze VO2max-Intervalle (kurze-intervalle-1.0, V9.99.148) ----------------
     Silas 23.12.2026: «kurze Intervalle müssen höher angesetzt werden als lange». Alle VO2max-Abschnitte hatten dasselbe Ziel (Z5-Beginn bis 115 %); für 40 s mit 20 s Pause war das zu tief, der Puls kam nicht ins Z5.
     Kurz = höchstens max_s Sekunden am Stück; die Grenze liegt zwischen den Vorlagen (höchstens 40 s) und den langen Formen (ab 3 min). Bereich als Anteil am Beginn von Z5 (Laufen: der Geschwindigkeit), Mitte 114,5 %
     bzw. 112 %; lang bleibt 100–115 %, Mitte 107,5 %. pause_rad = Anteil an der Obergrenze von Z1 zwischen kurzen Intervallen (Serienpausen und Pausen langer Intervalle bleiben). Alle Zahlen sind eigene Festlegungen
     aus Silas' Fahrten und Läufen, keine Studienvorgabe. Das Ziel hängt an der Dauer des Abschnitts, nicht an der Vorlage: wird ein Intervall länger, wechselt es von selbst. */
  V64.KURZ = { max_s: 90, rad: [1.11, 1.18], lauf: [1.08, 1.16], pause_rad: 0.8, seit: "2026-12-24", serien_ab: 0.95 };
  const AN_BLOCK = new Set(["z3", "z3o", "z4", "css", "renntempo"]);
  /** Abschnitte [[Art, Minuten, …]] oder [{ key, s }] → je Abschnitt true, wenn er ein kurzes VO2max-Intervall ist oder die Pause direkt danach (Art «pause»). Ein kurzer Antritt, der ohne Pause an einen
   *  Block anschliesst («Sweet Spot & VO2max»: 30 s nach 10 min knapp unter LT2), zählt nicht: Die Beine sind schon müde, und es kommt keine Zeit nahe der VO2max zusammen – er behält das Ziel der langen. */
  V64.kurzMarken = function (teile) {
    const L = (teile || []).map((t) => (Array.isArray(t) ? { k: t[0], s: isNum(t[1]) ? t[1] * 60 : 0 } : { k: t && t.key, s: t && isNum(t.s) ? t.s : 0 })), out = L.map(() => false);
    for (let i = 0; i < L.length; i++) {
      if (L[i].k !== "vo2") continue;
      let j = i, s = 0; while (j < L.length && L[j].k === "vo2") s += L[j++].s;
      if (s > 0 && s <= V64.KURZ.max_s + 0.5 && !(i && AN_BLOCK.has(L[i - 1].k))) { for (let q = i; q < j; q++) out[q] = true; if (j < L.length && L[j].k === "pause") out[j] = true; }
      i = j - 1;
    }
    return out;
  };
  /** Zielbereich kurzer Intervalle → [unten, oben] (Rad Watt auf 5 W; Laufen Pace in s/km, langsam zuerst) oder null. z5 = Zone 5 des Profils; reicht sie so weit hinauf, dass ihre Mitte schon höher liegt, gilt ihre obere Hälfte. */
  V64.kurzBereich = function (sport, z5) {
    const F = V64.KURZ[sport]; if (!F || !z5 || !isNum(z5.von) || !(z5.von > 0)) return null;
    const rad = sport === "rad", zu = isNum(z5.bis) && z5.bis > 0 ? (rad ? z5.bis / z5.von : z5.von / z5.bis) : 0;
    const [a, b] = (1 + zu) / 2 >= (F[0] + F[1]) / 2 ? [(1 + zu) / 2, zu] : F;
    return rad ? [W5(z5.von * a), W5(z5.von * b)] : [Math.round(z5.von / a), Math.round(z5.von / b)];
  };
  /** Watt in der Pause zwischen kurzen Rad-Intervallen (Ziel für Zwift, Text auf der Uhr) oder null. top = Obergrenze von Z1. */
  V64.kurzPause = (top) => (isNum(top) && top > 0 ? V64.KURZ.pause_rad * top : null);
  /** Plant die Woche kurze Rad-Intervalle noch mit 2 Serien? Ja, bis eine solche Einheit mit den höheren Werten gemacht ist (ab V64.KURZ.seit, mindestens 35 min) und der letzte Satz mindestens 95 % der Leistung des
   *  ersten hatte (eigene Festlegung) – aus den Schritten der Uhr oder, ohne sie (Zwift), aus den Sekundenwerten (a.kurz_saetze, kurz-saetze-1.0; dort auch mindestens 80 % der Wiederholungen). → «erst» | «abfall» | null. Danach 3 Serien. mo = Montag der Woche: Es zählt nur, was davor war – sonst änderte sich die Einheit, sobald sie gefahren ist; Wochen vor der Umstellung bleiben. */
  V64.kurzErst = (acts, mo) => !!V64.kurzStand(acts, mo);
  /** Kurze Rad-Einheiten mit den höheren Werten vor dem Montag mo, die älteste zuerst. */
  V64.kurzFahrten = (acts, mo) => (acts || []).filter((a) => a && a.sport === "rad" && String(a.date) >= V64.KURZ.seit && (!mo || String(a.date) < mo) && /(^|\D)(30\/15|40\/20)(\D|$)/.test(String(a.name || "")) && (a.mv || a.dur || 0) >= 2100).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  V64.kurzStand = function (acts, mo) {
    if (mo && mo < V64.KURZ.seit) return null;
    const L = V64.kurzFahrten(acts, mo), a = L[L.length - 1];
    if (!a) return "erst";
    const S = [[]]; let zuletzt = false;
    for (const r of ((a.wk || {}).schritte) || []) {                                   // Sätze: getrennt durch eine Pause ab 2 min
      if (r.typ === "intervall" && isNum(r.w) && (r.ist_s || 0) <= V64.KURZ.max_s) { S[S.length - 1].push(r.w); zuletzt = true; }
      else if (zuletzt && (r.ist_s || 0) >= 120) { S.push([]); zuletzt = false; }
    }
    const M = S.filter((x) => x.length >= 5).map((x) => x.reduce((p, q) => p + q, 0) / x.length);
    if (M.length) return M.length >= 2 && M[M.length - 1] < V64.KURZ.serien_ab * M[0] ? "abfall" : null;
    const K = Array.isArray(a.kurz_saetze) ? a.kurz_saetze : [], e = K[0], l = K[K.length - 1];
    return e && (K.length < 2 || l.w < V64.KURZ.serien_ab * e.w || l.n < 0.8 * e.n) ? "abfall" : null;
  };
  /* Einfahren und Ausfahren als Rampe (rampen-1.0, V9.23.0; auf der Einheit-Seite seit V9.24.0): gemeinsame Zahlen für Export und Anzeige. */
  V64.RAMPE = { watt_von: 0.355, watt_aus: 1, puls_von: 0.76, pace_langsamer: 1.52, anteil: 0.075, ein_max_s: 600, aus_max_s: 600, min_s: 300 };
  /** Dauer von Einfahren und Ausfahren (Sekunden) für eine Einheit von ges Sekunden: je 7,5 % (auf 15 s), mindestens 5, höchstens 10 min. */
  V64.rampeDauern = function (ges) {
    const R = V64.RAMPE, roh = Math.round((R.anteil * ges) / 15) * 15;
    return { ein: Math.min(R.ein_max_s, Math.max(R.min_s, roh)), aus: Math.min(R.aus_max_s, Math.max(R.min_s, roh)) };
  };
  /** Bereich der Rampe → { lo, hi, einheit: "W"|"bpm"|"/km", text } oder null (Metrik RPE und fehlende Skala: kein Bereich). Rad: 35,5 %–100 % der Obergrenze von Z1;
   *  Puls: 76 %–100 % des Beginns von Z2; Pace: 1,52× langsamer als der langsame Rand von Z2 bis zu diesem (lo = langsam, hi = schnell). Ein- und Ausfahren gleicher Bereich. */
  V64.rampeBereich = function (sport, metrik, skalen) {
    const R = V64.RAMPE, S = skalen || {};
    if (metrik === "rpe") return null;
    if (metrik === "puls") {
      const z2 = zone(S[sport === "rad" ? "rad_hf" : sport === "lauf" ? "lauf_hf" : ""], 2), top = z2 && isNum(z2.von) ? z2.von : null;
      if (!top) return null;
      const lo = Math.round(R.puls_von * top), hi = Math.round(top);
      return hi > lo ? { lo, hi, einheit: "bpm", text: `Puls ${lo}–${hi}` } : null;
    }
    if (sport === "rad") {
      const z1 = zone(S.rad_w, 1), z2 = zone(S.rad_w, 2), top = z1 && isNum(z1.bis) ? z1.bis : z2 && isNum(z2.von) ? z2.von : null;
      if (!top) return null;
      const lo = W5(R.watt_von * top), hi = W5(R.watt_aus * top);
      return hi > lo ? { lo, hi, einheit: "W", text: `${lo}–${hi} W` } : null;
    }
    if (sport === "lauf") {
      const z2 = zone(S.lauf_pace, 2), rand = z2 && isNum(z2.von) && z2.von > 0 ? z2.von : null;
      if (!rand) return null;
      const lo = rand * R.pace_langsamer, hi = rand;
      return { lo, hi, einheit: "/km", text: `${mmss(lo)}–${mmss(hi)}/km` };
    }
    return null;
  };
  /** Zieltext für einen Abschnitt; skalen = TR.zonen(D.zonen).skalen. Ohne passende Skala: null (nie geraten). */
  /** V9.99.120 renntempo-klasse-1.0 (Prüfung 21.12.2026, Punkt 5.0): Renntempo je Rennklasse. Die Langdistanz fährt und läuft im Rennen deutlich unter LT1 (Rad 90–95 % der Leistung an LT1, Laufen 4–8 % langsamer
   *  als das Tempo an LT1 – dieselben Faktoren wie die Rennstrategie, `RST.KLASSEN.lang`; ein Test sorgt dafür, dass sie gleich bleiben). Ohne Klasse und für die Halbdistanz wie bisher: Rad 95–100 %, Laufen bis 3 % langsamer. */
  V64.RENNTEMPO = { lang: { rad: [0.90, 0.95], rad_max_lt2: 0.80, lauf: [1.04, 1.08] } };       // V9.99.124 rad-regel-1.0: Langdistanz Rad zusätzlich höchstens ca. 80 % der Leistung an LT2 (wie RST.KLASSEN.lang.rad_max_lt2)
  V64.RENNTEMPO_STD = { rad: [0.95, 1.00], lauf: [1.00, 1.03] };
  /** Bereich des Renntempos aus LT1 (Watt bzw. Pace in s/km) → { lo, hi, anteil: [a, b] } mit lo < hi (Pace: lo = schneller); sonst null. */
  V64.renntempoBereich = function (sport, lt1, klasse, lt2) {
    if ((sport !== "rad" && sport !== "lauf") || !isNum(lt1) || !(lt1 > 0)) return null;
    const K = klasse && V64.RENNTEMPO[klasse] ? V64.RENNTEMPO[klasse] : V64.RENNTEMPO_STD, F = K[sport];
    const rund = (x) => (sport === "rad" ? Math.round(x / 5) * 5 : x);
    let lo = rund(lt1 * F[0]), hi = F[1] === 1 ? lt1 : rund(lt1 * F[1]), kapp = false;
    if (sport === "rad" && K.rad_max_lt2 && isNum(lt2) && lt2 > 0) {                 // rad-regel-1.0: nie über ca. 80 % der Leistung an LT2 (Langdistanz)
      const dk = Math.floor((lt2 * K.rad_max_lt2) / 5) * 5;
      if (hi > dk) { hi = dk; kapp = true; if (lo > dk - 10) lo = dk - 10; }
    }
    return { lo, hi, anteil: F.slice(), kapp };
  };
  V64.Z1_BAND = 0.8;                                                // V9.52.0 z1-gang-1.0 (eigene Festlegung): unterer Rand des Z1-Bands = 80 % der Obergrenze von Z1 (Z1 bis 150 W → 120–150 W)
  V64.Z1_LAUF_PLUS = 30;                                            // V9.54.0 z1-lauf-1.0 (eigene Festlegung): Z1-Band beim Laufen = vom Beginn von Z2 bis 30 s/km langsamer (Z2 ab 6:00 → 6:00–6:30/km); der Puls (bis Z2-Beginn) entscheidet, die Pace ist nur die Richtung
  /** kurz (kurze-intervalle-1.0): der Abschnitt ist ein kurzes VO2max-Intervall bzw. die Pause danach (V64.kurzMarken). */
  V64.ziel = function (key, sport, skalen, css_s, klasse, kurz) {
    const S = skalen || {};
    if (sport === "schwimm") {
      if (key === "css") return isNum(css_s) ? `${mmss(css_s)}/100 m (CSS)` : null;
      if (key === "z2") return swBand(css_s, 1) ? `${swBand(css_s, 1)}/100 m (Zone 2: 105–115 % der CSS-Zeit)` : null;
      return null;
    }
    const sk = sport === "rad" ? S.rad_w : sport === "lauf" ? S.lauf_pace : null, hf = sport === "rad" ? S.rad_hf : sport === "lauf" ? S.lauf_hf : null;
    const z2 = zone(sk, 2), z3 = zone(sk, 3), z5 = zone(sk, 5), h2 = zone(hf, 2), h3 = zone(hf, 3), h5 = zone(hf, 5);
    const ok = (z) => z && isNum(z.von) && isNum(z.bis);
    const wert = (x) => (sport === "rad" ? `${Math.round(x)} W` : `${mmss(x)}/km`);
    const band = (a, b) => (sport === "rad" ? `${Math.round(a)}–${Math.round(b)} W` : `${mmss(a)}–${mmss(b)}/km`);
    const puls = (t) => (t ? ` · Puls ${t}` : "");
    switch (key) {
      case "z1": return z2 && isNum(z2.von) ? `${sport === "rad" ? "unter" : "langsamer als"} ${wert(z2.von)}${puls(h2 && isNum(h2.von) ? `unter ${h2.von}` : null)}` : null;   // B23: Pace «langsamer als»
      case "z1b": {                                                 // V9.52.0 z1-gang-1.0: gleichmässig im oberen Teil von Z1 (Rad 80–100 % der Obergrenze, nicht «0 bis zur Obergrenze»); V9.54.0 z1-lauf-1.0: Laufen Z2-Beginn bis 30 s/km langsamer
        const z1 = zone(sk, 1), top = z1 && isNum(z1.bis) ? z1.bis : z2 && isNum(z2.von) ? z2.von : null, hp = puls(h2 && isNum(h2.von) ? `bis ${h2.von}` : null);
        if (!top) return null;
        return sport === "rad" ? `${W5(V64.Z1_BAND * top)}–${Math.round(top)} W${hp}` : `${mmss(top)}–${mmss(top + V64.Z1_LAUF_PLUS)}/km${hp}`;
      }
      case "z2": return ok(z2) ? band(z2.von, z2.bis) + puls(ok(h2) ? `${h2.von}–${h2.bis}` : null) : null;
      case "renntempo": {
        if (!z3 || !isNum(z3.von)) return null;
        const lt1 = z3.von, B = V64.renntempoBereich(sport, lt1, klasse, z3.bis);      // renntempo-klasse-1.0: Langdistanz 90–95 % (Rad) bzw. 4–8 % langsamer (Laufen), sonst Rad 95–100 %, Laufen bis 3 % langsamer
        return `${sport === "rad" ? band(B.lo, B.hi) : band(B.hi, B.lo)} (LT1 ${wert(lt1)})${puls(h3 && isNum(h3.von) ? `bis ${h3.von}` : null)}`;
      }
      case "fatmax": {                                              // V9.18.0 intensitaet-stufen-1.0: obere Hälfte von Z2 (eigene Festlegung; bei Rad und Puls gleiche Lage wie die FatMax-Unterstufe in enduco)
        if (!ok(z2)) return null;
        const a = z2.von + (z2.bis - z2.von) / 2;
        return band(sport === "rad" ? W5(a) : a, z2.bis) + puls(ok(h2) ? `${Math.round(h2.von + (h2.bis - h2.von) / 2)}–${h2.bis}` : null);
      }
      case "z3": return ok(z3) ? band(z3.von, z3.bis) + puls(ok(h3) ? `${h3.von}–${h3.bis}` : null) : null;
      case "z3o": {
        if (!ok(z3)) return null;
        const a = z3.von + (2 / 3) * (z3.bis - z3.von);
        return `${band(sport === "rad" ? W5(a) : a, z3.bis)}, nicht über LT2 (${wert(z3.bis)})`;
      }
      case "vo2": {
        if (!(z5 && isNum(z5.von))) return null;
        const mx = hf && isNum(hf.hfmax) && h5 && isNum(h5.von) && hf.hfmax > h5.von ? hf.hfmax : null;      // V9.9.2: Z5 «bis Max»
        const oben = isNum(z5.bis) && z5.bis > 0 ? z5.bis : V64.z5Oben(sport, z5.von);                         // V9.24.0: Obergrenze wie im Export, gefahren wird die Mitte
        const K = kurz ? V64.kurzBereich(sport, z5) : null, w = K ? band(K[0], K[1]) : oben ? band(z5.von, oben) : `${sport === "rad" ? "über" : "schneller als"} ${wert(z5.von)}`;
        return `${w}${puls(h5 && isNum(h5.von) ? (mx ? `${h5.von}–${mx} (bis Max, steigt verzögert)` : `über ${h5.von} (steigt verzögert)`) : null)}`;
      }
      case "pause": {                                               // kurze-intervalle-1.0: nur zwischen kurzen Rad-Intervallen gibt es einen Wert
        const z1 = zone(sk, 1), p = kurz && sport === "rad" ? V64.kurzPause(z1 && isNum(z1.bis) ? z1.bis : z2 && isNum(z2.von) ? z2.von : null) : null;
        return p ? `rund ${W5(p)} W` : null;
      }
      default: return null;
    }
  };
  /** Ziele einer Einheit: je Abschnittsart einmal (ohne Pausen und Tests); kurze und lange VO2max-Intervalle getrennt. */
  V64.ziele = function (e, skalen, css_s) {
    const seen = [], out = [], M = V64.kurzMarken(e.teile);
    e.teile.forEach(([k], i) => { const id = k + (M[i] ? "-kurz" : ""); if (!seen.includes(id) && k !== "pause" && k !== "test") { seen.push(id); out.push({ key: k, name: V64.ZNAME[k] || k, text: V64.ziel(k, e.sport, skalen, css_s, e.klasse, M[i]) }); } });
    return out;
  };

  /* ---------------- Wochenvorschlag (wochenplan-1.2) ---------------- */
  /** Längste Einheit je Phase (Minuten). Erholungswoche: 70 %. Taper und Woche mit B-Rennen wie Taper. */
  V64.LANG = { Grundlage: { rad: 210, lauf: 90 }, Aufbau: { rad: 270, lauf: 110 }, Wettkampfspezifisch: { rad: 330, lauf: 135 }, Taper: { rad: 150, lauf: 70 } };
  /** V9.99.77 halbdistanz-lang-1.0 (Plan-Qualität, Befund 13.12.2026, Punkt 1): die Obergrenzen oben sind für die Langdistanz (180 km Rad, Marathon) gebaut. Für ein 70.3 (90 km Rad, Halbmarathon) sind
   *  Rad 330 und Lauf 135 min in der wettkampfspezifischen Phase zu viel Umfang an Land, der dem Schwimmen und der Erholung fehlt; ein langer Lauf über 2 h bringt bei einem Halbmarathon-Teil keinen
   *  Nutzen mehr (eigene Festlegung nach gängiger Praxis für die Halbdistanz: längste Ausfahrt 4–4,5 h, längster Lauf 1,5–2 h). Gilt nur in dieser Phase und nur für ein A-Rennen der Klasse Halbdistanz. */
  V64.LANG_KLASSE = { halb: { Wettkampfspezifisch: { rad: 270, lauf: 120 } } };
  /** V9.99.86 halbdistanz-lang-1.1: die Renntempo-Ausfahrt (3 × 30 min Renntempo, dazwischen und davor Z2) der Halbdistanz höchstens 4 h. Das Rennen dauert auf dem Rad etwa 2 h 30; die Blöcke bleiben
   *  gleich (höchstens drei), darüber hinaus käme nur noch lockere Zeit dazu, die am Sonntag mit dem Langen Lauf im Renntempo zusammenfällt (eigene Festlegung). Die lockere Lange Ausfahrt bleibt bei 4 h 30. */
  V64.LANG_RT_KLASSE = { halb: { Wettkampfspezifisch: 240 } };
  /** Distanzklasse eines Rennens: die eingetragene Klasse, sonst «halb» nur bei eindeutigem Namen (70.3, Halbdistanz); sonst null – nie geraten. */
  V64.rennKlasse = (r) => (r && r.klasse && r.klasse !== "eigen" ? r.klasse : r && /70\.3|halbdistanz|half(?![- ]?marathon)/i.test(String(r.name || r.short || "")) ? "halb"
    : r && /ironman|langdistanz|140\.6/i.test(String(r.name || r.short || "")) ? "lang" : null);        // V9.99.111 langdistanz-1.0: «Ironman …» ohne 70.3 ist die Langdistanz
  /** V9.99.111 langdistanz-1.0 (Silas am 17.12.2026: «alles anpassen»; eigene Festlegung nach gängiger Praxis für die Langdistanz, 180 km Rad): in den drei Belastungswochen vor der
   *  Taper-Woche des A-Rennens wird die Lange Ausfahrt länger als die 4 h 30 min der übrigen Wochen – 5 h in der vierten und zweiten, 5 h 30 min in der dritten Woche vor der Rennwoche.
   *  Die Zeit kommt zuerst von der lockeren Ausfahrt unter der Woche (nicht unter 45 min), höchstens 30 min zusätzlich. Nur Klasse «lang», nur Wettkampfspezifisch, nie in Erholung,
   *  Taper und Lagerwoche. Schlüssel: Wochen bis zur Rennwoche (Montag der Rennwoche = 0). */
  V64.LANG_ZIEL = { lang: { Wettkampfspezifisch: { 4: 300, 3: 330, 2: 300 } } };
  V64.langZiel = (klasse, phase, wBis) => (klasse && V64.LANG_ZIEL[klasse] && V64.LANG_ZIEL[klasse][phase] && V64.LANG_ZIEL[klasse][phase][wBis]) || null;
  /** V9.99.111 vo2-erhalt-1.0 (Modell «rennspezifisch», Silas am 17.12.2026: «alles anpassen»): ohne VO2max-Reiz fällt die obere Leistungsgrenze im Frühjahr; ein kurzer Reiz alle 7–14 Tage hält sie
   *  (eigene Festlegung nach gängiger Praxis, nicht bewiesen: nur auf dem Rad, weil der Reiz dort die Gelenke nicht belastet und der Lauf seine Aufbau-Grenze in Kilometern hat; ob es dir
   *  nützt, zeigt der nächste Stufentest). Aufbau: jede Belastungswoche; Wettkampfspezifisch: jede zweite; das Renntempo steckt dann weiter in den langen Einheiten.
   *  → "rad" | null (Wochenzähler ab festem Montag, damit nichts mit den Erholungswochen wandert). */
  V64.vo2Erhalt = function (woche, phase) {
    const n = Math.round((T(woche) - T("2024-01-01")) / 6048e5);
    if (phase === "Aufbau") return "rad";
    if (phase === "Wettkampfspezifisch") return n % 2 === 0 ? "rad" : null;
    return null;
  };
  const langFuer = (phase, erh, klasse) => {
    const L0 = V64.LANG[phase] || (String(phase).startsWith("B-Rennen") ? V64.LANG.Taper : V64.LANG.Grundlage), K = klasse && V64.LANG_KLASSE[klasse] && V64.LANG_KLASSE[klasse][phase];
    const L = K ? { rad: Math.min(L0.rad, K.rad), lauf: Math.min(L0.lauf, K.lauf) } : L0;
    return erh ? { rad: r15(L.rad * 0.7), lauf: r5(L.lauf * 0.7) } : L;
  };
  /** Anzahl Einheiten je Sportart nach Wochenstunden. */
  /** V9.99.122 rennwoche-haeufigkeit-1.0 (Plan-Prüfung 21.12.2026, 3.5): im Taper und in der Rennwoche sinkt der Umfang (um 41–60 %, Bosquet u. a. 2007), Häufigkeit und Intensität bleiben – das
   *  Schwimmen darum 2 Mal (ab 5 h 3 Mal) statt einmal (rennnah = Taper oder Rennwoche); Rad und Lauf wie bisher. */
  V64.anzahl = (H, rennnah) => ({ schwimm: rennnah ? (H >= 5 ? 3 : 2) : H < 7 ? 1 : H < 10 ? 2 : 3, rad: H < 7 ? 2 : 3, lauf: H < 7 ? 2 : 3 });
  const TAG = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

  /** V9.91.1 nach-rennen-1.0 (eigene Festlegung): Erholung nach Rennen, auch wenn kein weiteres Rennen mehr folgt oder das nächste schon in zwei Wochen ist.
   *  → null | { stufe: "frei" (Woche 1 nach A: nichts Hartes, nichts Langes) | "leicht" (Woche 2 nach A, Woche 1 nach B: wie eine Erholungswoche), a (nach A-Rennen),
   *  rennwoche (in dieser Woche steht schon das nächste A- oder B-Rennen), name }. C-Rennen zählen nicht. */
  V64.nachRennen = function (rennen, woche) {
    const R = (rennen || []).filter((r) => r && r.date && r.prio !== "C").sort((a, b) => b.date.localeCompare(a.date));
    const in_ = (r, von, bis) => r.date >= add(woche, von) && r.date <= add(woche, bis);
    const rennwoche = R.some((r) => in_(r, 0, 6));
    const a1 = R.find((r) => r.prio === "A" && in_(r, -7, -1)), a2 = R.find((r) => r.prio === "A" && in_(r, -14, -8)), b1 = R.find((r) => r.prio === "B" && in_(r, -7, -1));
    const x = a1 || a2 || b1;
    return x ? { stufe: a1 ? "frei" : "leicht", a: !!(a1 || a2), rennwoche, name: x.short || x.name, klasse: V64.rennKlasse(x), datum: x.date } : null;      // nach-ironman-1.0: Klasse und Tag des Rennens
  };
  /** V9.93.0 rhythmus-ohne-rennen-1.0 (eigene Festlegung): ohne kommendes A- oder B-Rennen (also ohne Saisonplan) bleibt der Rhythmus 3:1. Gezählt ab der Woche des
   *  letzten Rennens (Woche 1 danach ist die Erholung nach dem Rennen, dann jede vierte: 5, 9, …), ohne jedes Rennen ab einem festen Montag – so wandert die
   *  Erholungswoche nie mit. → true, wenn die Woche ab montagISO eine Erholungswoche ist. */
  V64.ohneRennenErholung = function (rennen, woche) {
    const R = (rennen || []).filter((r) => r && r.date && r.prio !== "C").map((r) => r.date).sort();
    if (R.some((d) => d >= woche)) return false;
    const letzte = R[R.length - 1], n = Math.round((Date.parse(woche + "T12:00:00Z") - Date.parse((letzte ? montag(letzte) : "2024-01-01") + "T12:00:00Z")) / 6048e5);
    return letzte ? n > 1 && n % 4 === 1 : ((n % 4) + 4) % 4 === 3;
  };
  /** ctx: { woche (Montag), phase, erholung, stunden, modell (schon aufgelöst), tests [{date, kind, sport}], rennen [{date, name, short, prio}],
   *  css_s, aufteilung, intensitaet {schwimm, rad, lauf}, laeufe (V64.laeufe der absolvierten Läufe), heute, skalen (für aufbau-1.1) }. → { v, woche, modell, phase, erholung, stunden, tage [{date, wt, ruhetag, notiz, einheiten}], minuten, tid, pruefung, hinweise } */
  V64.woche = function (ctx) {
    const c = ctx || {}, woche = montag(c.woche), M = V64.MODELLE[c.modell] && !V64.MODELLE[c.modell].teile ? V64.MODELLE[c.modell] : V64.MODELLE.polarisiert;
    const modell = Object.keys(V64.MODELLE).find((k) => V64.MODELLE[k] === M);
    const H = isNum(c.stunden) && c.stunden > 0 ? c.stunden : 8, phase = c.phase || "Grundlage", erh = !!c.erholung;
    const taper = phase === "Taper" || String(phase).startsWith("B-Rennen");
    // V9.90.0 trainingslager-1.0: in einer Lagerwoche (c.lager = Faktor > 1) längere lange Ausfahrt (+25 %) und längerer langer Lauf (+10 %, die Aufbau-Grenze bleibt), lockere Rad-Ausfahrt bis 2 h 30 min
    // und – bleibt Rad-Zeit übrig – eine lockere Rad-Einheit am Montag (Doppeltag statt freiem Tag)
    const lagerW = isNum(c.lager) && c.lager > 1 && !erh && !taper;
    const klasseA = V64.rennKlasse((c.rennen || []).filter((r) => r && r.prio === "A" && r.date >= woche).sort((x, y) => x.date.localeCompare(y.date))[0]);
    const LANG0 = langFuer(phase, erh, klasseA), LANG = lagerW ? { rad: r15(LANG0.rad * 1.25), lauf: r5(LANG0.lauf * 1.1) } : LANG0;
    const rennNah = taper || (c.rennen || []).some((r) => r && r.prio !== "C" && r.date >= woche && r.date <= add(woche, 6));            // rennwoche-haeufigkeit-1.0
    const A = c.aufteilung || V64.AUFTEILUNG, N = V64.anzahl(H, rennNah), hinweise = [];
    const min = { schwimm: H * 60 * A.schwimm, rad: H * 60 * A.rad, lauf: H * 60 * A.lauf };
    const o = (d, extra) => Object.assign({ d, phase, css_s: c.css_s, kurz: taper || erh, klasse: klasseA || null }, extra || {});
    const tage = TAG.map((wt, i) => ({ date: add(woche, i), wt, ruhetag: false, notiz: null, einheiten: [] }));
    const R = (c.rennen || []).filter((r) => r && r.date >= woche && r.date <= add(woche, 6)).sort((a, b) => a.date.localeCompare(b.date));
    const wenig = (t) => { if (!R.length) hinweise.push(t); };
    const tag = (wt) => tage[TAG.indexOf(wt)];
    // intensitaet-1.1: Schlüsseleinheit über der gewählten Stufe → nächst leichtere derselben Sportart (gleiche Dauer, wenn locker)
    const I = Object.assign({}, V64.INTENSITAET_STANDARD, c.intensitaet || {}), gekappt = [];
    // abwechslung-1.0 (V8.4): mit c.abwechslung gleicher Reiz in anderer Form je Woche (V64.formFuer); die Vergleichseinheit kommt jede dritte Woche wieder
    // kurze-intervalle-1.0: solange noch keine kurze Rad-Einheit mit den höheren Werten gemacht ist (c.kurzErst), 2 statt 3 Serien
    const erst = (e) => {
      if (!e || !c.kurzErst || e.kurz || (e.id !== "rad_vo2" && e.id !== "rad_vo2_4020")) return e;
      const n = Object.assign(V64.einheit(e.id, o(null, { kurz: true })), e.gekappt ? { gekappt: e.gekappt } : {}, e.form ? { form: e.form } : {});
      n.ablauf = n.ablauf.concat([c.kurzErst === "abfall" ? "beim letzten Mal hielt der letzte Satz nicht ganz, darum nochmals 2 Serien; hältst du ihn diesmal, sind es danach 3" : "zum ersten Mal mit den höheren Werten, darum 2 Serien; hält die Leistung im letzten Satz, sind es danach 3"]);
      return n;
    };
    const form = (e) => erst(formRoh(e));
    const formRoh = (e) => {
      if (!c.abwechslung || !e) return e;
      const F = V64.formFuer(e.id, woche); if (F.n < 2 || F.id === e.id && !F.vergleich) return e;
      const n = F.id === e.id ? e : Object.assign(V64.einheit(F.id, o(e.dauer)), e.gekappt ? { gekappt: e.gekappt } : {});
      n.form = { nr: F.nr, n: F.n, vergleich: F.vergleich, familie: F.familie };
      return n;
    };
    const gewaehlt = (sport, id, d) => {
      const neu = V64.kappen(id, I[sport]);
      if (neu === id) return form(V64.einheit(id, o(d)));
      const alt = V64.einheit(id, o(d)), e = V64.einheit(neu, o(B[neu].art === "locker" ? alt.dauer : d));
      e.gekappt = alt.titel; gekappt.push({ sport, alt: alt.titel, neu: e.titel, stufe: I[sport] });
      return form(e);
    };
    // aufbau-1.1: kein Lauf über der Grenze (10 % über dem längsten Lauf der 30 Tage davor); Distanz aus dem Zonenprofil geschätzt.
    // 1.1 (Audit V6.4 B8/B12): ohne Lauf in den 30 Tagen davor (Pause) langer und lockerer Lauf höchstens V64.PAUSE_MIN min locker
    // (eigene Festlegung); nach dem Kürzen mit der Schätzung nachgeprüft (feste schnellere Teile), sonst ausdrücklich gemeldet.
    let aufbauGekappt = false;
    const kmT = (x) => x.toFixed(1).replace(".", ","), wtag = (datum) => TAG[(new Date(T(datum)).getUTCDay() + 6) % 7];
    const pauseVor = (datum) => !!(c.laeufe && c.laeufe.length && !V64.laufGrenze(c.laeufe, datum, c.heute));
    const laufMax = (datum, id, d) => {
      if (!(d > 0) || !c.laeufe || !c.laeufe.length) return d;
      const g = V64.laufGrenze(c.laeufe, datum, c.heute);
      if (!g) {
        if (d <= V64.PAUSE_MIN) return d;
        aufbauGekappt = true;
        hinweise.push(`${B[id].titel} am ${wtag(datum)}: ${ZEIT.min(V64.PAUSE_MIN)} statt ${ZEIT.min(d)} locker – kein Lauf in den 30 Tagen davor, darum kurz und locker wieder beginnen (eigene Festlegung)`);
        return V64.PAUSE_MIN;
      }
      const kmVon = (m) => V64.kmSchaetzung(V64.einheit(id, o(m)), c.skalen), km = kmVon(d);
      if (!isNum(km) || km <= g.km) return d;
      let m = Math.max(20, Math.floor((d * g.km) / km / 5) * 5);
      while (m > 20 && kmVon(m) > g.km) m -= 5;
      const kmM = kmVon(m);
      aufbauGekappt = true;
      hinweise.push(kmM > g.km
        ? `${B[id].titel} am ${wtag(datum)}: auch mit ${ZEIT.min(m)} (≈ ${kmT(kmM)} km) über deiner Aufbau-Grenze von ${kmT(g.km)} km – kürzer laufen oder auslassen`
        : `${B[id].titel} am ${wtag(datum)}: ${ZEIT.min(m)} statt ${ZEIT.min(d)} (≈ ${kmT(km)} km wären über deiner Aufbau-Grenze von ${kmT(g.km)} km)`);
      return m;
    };

    // sportart-1.0 (V8.4.1): nur Rad oder nur Laufen – eigene Wochenvorlage; sonst Triathlon (wochenplan-1.2)
    const SA = c.sportart === "rad" || c.sportart === "lauf" ? c.sportart : null, SPs = SA ? [SA] : ["schwimm", "rad", "lauf"];
    // aktivierung-sportart-1.0: die kurze Aktivierung am Vortag eines Rennens ist im reinen Lauf-Plan ein kurzer Lauf (der Baustein steht als Rad-Einheit), sonst bleibt es das Rad
    const aktivierung = () => { const e = V64.einheit("aktivierung", o(null)); if (e && SA === "lauf") e.sport = "lauf"; return e; };
    let gemeldet = 0;
    if (SA) {
      const EZ = V64.EINZEL[SA], total = H * 60, lockerId = SA + "_locker", n = EZ.n(H);
      const K1 = SA === "lauf" && erh ? V64.einheit(lockerId, o(Math.min(45, Math.max(30, r5(0.15 * total))))) : gewaehlt(SA, M.schluessel[SA], null);
      let zweiter = null;
      const autoEine = !erh && isNum(c.harte) && c.harte < 2;                  // V8.5 automatisch-1.0: diese Woche eine harte Einheit
      if (autoEine && H >= EZ.zweiter_h) hinweise.push(`Automatisch: keine zweite Schlüsseleinheit – diese Woche eine harte Einheit${c.autoGrund ? ` (${c.autoGrund})` : ""}`);
      if (!erh && H >= EZ.zweiter_h && !autoEine) {
        let id = (V64.SCHLUESSEL2[modell] || V64.SCHLUESSEL2.polarisiert)[SA];
        const f1 = V64.familieVon(K1.id), f2 = V64.familieVon(id);
        if (f1 && f1 === f2) { const F = V64.FAMILIEN[f1]; id = F[(F.indexOf(K1.id) + 1) % F.length]; }       // andere Form desselben Reizes als am Dienstag
        const neu = V64.kappen(id, I[SA]);
        zweiter = V64.einheit(neu, o(B[neu].art === "locker" ? 45 : null));
        if (neu !== id) { const alt = V64.einheit(id, o(null)); zweiter.gekappt = alt.titel; gekappt.push({ sport: SA, alt: alt.titel, neu: zweiter.titel, stufe: I[SA] }); }
      }
      const langId = M.renntempo && !erh ? SA + "_lang_rt" : SA + "_lang";
      const nL = Math.max(0, n - 2 - (zweiter ? 1 : 0)), lt = EZ.tage.filter((t) => !(t === "Do" && zweiter)).slice(0, nL);
      const pool = total - K1.dauer - (zweiter ? zweiter.dauer : 0), roh = Math.min(LANG[SA], SA === "rad" && M.renntempo && !erh && !lagerW && klasseA && V64.LANG_RT_KLASSE[klasseA] && V64.LANG_RT_KLASSE[klasseA][phase] || Infinity, Math.max(EZ.lang_min, (pool * EZ.lang_f) / (nL + 1)));
      let langD = SA === "rad" ? r15(roh) : r5(roh);
      if (nL && pool - langD < nL * EZ.locker[0]) langD = Math.max(EZ.lang_min, (SA === "rad" ? r15 : r5)(pool - nL * EZ.locker[0]));   // wenig Zeit: die lockeren nicht unter ihr Minimum
      if (SA === "lauf") langD = laufMax(add(woche, 6), langId, langD);
      const rest = total - K1.dauer - (zweiter ? zweiter.dauer : 0) - langD, je = lt.length ? rest / lt.length : 0;
      tag("Mo").ruhetag = true;
      tag("Di").einheiten.push(K1);
      if (zweiter) tag("Do").einheiten.push(zweiter);
      tag(EZ.lang_tag).einheiten.push(V64.einheit(SA === "lauf" && pauseVor(add(woche, 6)) ? lockerId : langId, o(langD)));
      let verteilt = 0;
      for (const t of lt) {
        let d = clamp(r5(je), EZ.locker[0], Math.max(EZ.locker[0], Math.min(EZ.locker[1], langD)));
        if (SA === "lauf") d = laufMax(add(woche, TAG.indexOf(t)), lockerId, d);
        tag(t).einheiten.push(V64.einheit(lockerId, o(d))); verteilt += d;
      }
      const uebrig = rest - verteilt;
      if (uebrig >= 15) { gemeldet += r5(uebrig); wenig(`${SA === "rad" ? "Rad" : "Laufen"}: ${ZEIT.min(r5(uebrig))} nicht verteilt (lockere Einheiten höchstens ${ZEIT.min(EZ.locker[1])}, längste Einheit in dieser Phase höchstens ${ZEIT.min(LANG[SA])}${aufbauGekappt ? "; Aufbau-Grenze" : ""})`); }
      if (erh) hinweise.push(SA === "rad" ? "Erholungswoche: eine Schlüsseleinheit (gekürzt), sonst locker" : "Erholungswoche: alle Läufe locker");
    } else {
    // lauf-halten-1.0 (V9.99.142): die Verteilung 20/50/30 ist ein Richtwert – reichen die Lauf-Minuten nicht für die Kilometer, die du üblicherweise läufst (c.laufKm, V64.laufHalten), bekommt das Laufen
    // so viel Zeit vom Rad, wie dafür nötig ist (höchstens 40 % der Woche). Vorab gerechnet mit denselben Grenzen wie unten (Dauer je Lauf, Aufbau-Grenze); nicht in Erholung, Taper, Renn- und Krankheitswochen.
    if (isNum(c.laufKm) && c.laufKm > 0 && !erh && !taper && !rennNah && !c.krank && N.lauf === 3) {
      const n0 = hinweise.length, g0 = aufbauGekappt, kmE = (id, m) => V64.kmSchaetzung(V64.einheit(id, o(m)), c.skalen), idK = V64.kappen(M.schluessel.lauf, I.lauf), langId0 = M.renntempo ? "lauf_lang_rt" : "lauf_lang", dK = V64.einheit(idK, o(null)).dauer, kp = M.koppel ? (phase === "Wettkampfspezifisch" ? 30 : 20) : 0;
      const probe = (m) => { let l = clamp(r5(0.25 * m), 30, 60); const L = laufMax(add(woche, 6), langId0, r5(Math.min(Math.max(30, m - dK - l - kp), LANG.lauf))); l = laufMax(add(woche, 4), "lauf_locker", r5(l + clamp(m - dK - l - kp - L, 0, 75 - l)));
        const k = [kmE(idK, null), kmE(langId0, L), kmE("lauf_locker", l), kp ? kmE("lauf_locker", kp) : 0]; return { min: dK + kp + L + l, km: k.every(isNum) ? k.reduce((x, y) => x + y, 0) : null }; };
      const p0 = probe(min.lauf); let best = null;
      if (isNum(p0.km) && p0.km < c.laufKm - 0.5) for (let m = min.lauf + 5; m <= V64.LAUF_HALTEN.max_anteil * H * 60; m += 5) { const p = probe(m); if (p.km > (best ? best.p.km : p0.km) + 0.2) best = { m, p }; if (p.km >= c.laufKm) break; }
      hinweise.length = n0; aufbauGekappt = g0;
      if (best && best.p.min - p0.min >= 5) {
        const plus = r5(best.p.min - p0.min); min.lauf = best.m; min.rad -= plus;
        hinweise.push(`Laufen ${ZEIT.min(plus)} mehr und Rad so viel weniger: so kommst du auf etwa ${Math.round(best.p.km)} km, nah an deinen üblichen Laufwochen (lauf-halten-1.0)`);
      }
    }
    // Rad: Schlüssel (Do), lang (Sa), locker (Mi bei 3 Einheiten)
    const vo2E = M.vo2erhalt && !erh && !taper && !lagerW && !c.krank && !c.ohneVo2 ? V64.vo2Erhalt(woche, phase) : null;       // vo2-erhalt-1.0
    if (vo2E) hinweise.push(`VO2max-Erhalt: diese Woche auf dem Rad ein kurzer VO2max-Reiz statt Tempo – hält die obere Leistungsgrenze, ohne den Umfang zu erhöhen`);
    const radK = gewaehlt("rad", vo2E === "rad" ? "rad_vo2" : M.schluessel.rad, null);
    let radL = N.rad === 3 ? clamp(r5(0.25 * min.rad), 45, 90) : 0;
    let radLang = min.rad - radK.dauer - radL;
    if (radLang < 60) { radLang = Math.max(45, r5(min.rad - radK.dauer)); if (radL) wenig("Wenig Rad-Stunden: keine lockere Ausfahrt unter der Woche"); radL = 0; }
    const rtDeckel = M.renntempo && !erh && !lagerW && klasseA && V64.LANG_RT_KLASSE[klasseA] ? V64.LANG_RT_KLASSE[klasseA][phase] || null : null;        // halbdistanz-lang-1.1: Renntempo-Ausfahrt der Klasse
    // langdistanz-1.0: längere Lange Ausfahrt in den letzten Belastungswochen vor dem Taper
    const aRennen = (c.rennen || []).filter((r) => r && r.prio === "A" && r.date >= woche).sort((x, y) => x.date.localeCompare(y.date))[0];
    const wBis = aRennen ? Math.round((T(montag(aRennen.date)) - T(woche)) / 6048e5) : null;
    const zielL = !erh && !taper && !lagerW && wBis != null ? V64.langZiel(klasseA, phase, wBis) : null;
    if (zielL && radLang < zielL) {
      const holen = Math.min(Math.max(0, radL - 45), zielL - radLang); radL -= holen; radLang += holen;
      radLang += Math.min(30, zielL - radLang);
      hinweise.push(`Lange Ausfahrt ${ZEIT.min(r15(radLang))}: Vorbereitung auf die Langdistanz (Rennwoche in ${wBis} Wochen) – die lockere Ausfahrt unter der Woche ist entsprechend kürzer`);
    }
    radLang = r15(Math.min(radLang, Math.max(LANG.rad, zielL || 0), rtDeckel || Infinity));
    let rest = min.rad - radK.dauer - radL - radLang;
    if (rest >= 15 && radL) { const plus = Math.min(rest, (lagerW ? 150 : 120) - radL); radL = r5(radL + plus); rest -= plus; }
    let radMo = 0;
    if (lagerW && rest >= 45) { radMo = Math.min(90, r5(rest)); rest -= radMo; }
    if (rest >= 15) { gemeldet += r5(rest); wenig(`Rad: ${ZEIT.min(r5(rest))} nicht verteilt (längste Ausfahrt in dieser Phase höchstens ${ZEIT.min(rtDeckel ? Math.min(LANG.rad, rtDeckel) : LANG.rad)}${rtDeckel && rtDeckel < LANG.rad ? ", mit Renntempo" : ""})`); }
    // Laufen: Schlüssel (Di; Erholungswoche: locker), lang (So), locker (Fr), Koppel (Sa, rennspezifisch, nicht in Erholungswochen)
    let laufK = erh ? V64.einheit("lauf_locker", o(Math.min(45, Math.max(30, r5(0.3 * min.lauf))))) : gewaehlt("lauf", M.schluessel.lauf, null);
    // V8.5 automatisch-1.0: eine harte Einheit an Land – der harte Lauf wird locker (gleiche Dauer), das Rad bleibt
    if (!erh && isNum(c.harte) && c.harte < 2 && laufK.schluessel) {
      const alt = laufK; laufK = V64.einheit("lauf_locker", o(alt.dauer)); laufK.auto = { statt: alt.titel, grund: c.autoGrund || null };
      hinweise.push(`Automatisch: Laufen locker statt «${alt.titel}» – diese Woche eine harte Einheit an Land${c.autoGrund ? ` (${c.autoGrund})` : ""}`);
    }
    const koppel = M.koppel && !erh ? (taper ? 15 : phase === "Wettkampfspezifisch" ? 30 : 20) : 0;
    let laufL = N.lauf === 3 ? clamp(r5(0.25 * min.lauf), 30, 60) : 0;
    let laufLang = min.lauf - laufK.dauer - laufL - koppel;
    if (laufLang < 40) { laufLang = Math.max(30, r5(min.lauf - laufK.dauer - koppel)); if (laufL) wenig("Wenig Lauf-Stunden: kein lockerer Lauf unter der Woche"); laufL = 0; }
    laufLang = r5(Math.min(laufLang, LANG.lauf));
    const langId = M.renntempo && !erh ? "lauf_lang_rt" : "lauf_lang";
    laufLang = laufMax(add(woche, 6), langId, laufLang);
    let restL = min.lauf - laufK.dauer - laufL - koppel - laufLang;
    if (restL >= 10 && laufL) { const plus = Math.min(restL, 75 - laufL); laufL = r5(laufL + plus); }
    // grundlage-rotation-1.0 (V9.99.118): Form des Freitags-Laufs; die Aufbau-Grenze wird mit der Form gerechnet, die dann läuft (FatMax ist etwas schneller als lockeres Z2)
    const rotAktiv = !!c.abwechslung && !erh && !taper && !lagerW && !c.krank;
    const grundL = () => (laufL && !pauseVor(add(woche, 4)) ? V64.grundFuer("lauf", woche, laufL, { aktiv: rotAktiv }) : null);
    if (laufL) laufL = laufMax(add(woche, 4), (grundL() || { id: "lauf_locker" }).id, laufL);
    const GL = grundL();
    restL = min.lauf - laufK.dauer - laufL - koppel - laufLang;
    if (restL >= 10) { gemeldet += r5(restL); wenig(`Laufen: ${ZEIT.min(r5(restL))} nicht verteilt (längster Lauf in dieser Phase höchstens ${ZEIT.min(LANG.lauf)}${aufbauGekappt ? "; Aufbau-Grenze" : ""})`); }
    // Schwimmen: Kurs (Di), CSS (Do), locker (So)
    const sw = clamp(r5(min.schwimm / N.schwimm), 30, 75);

    tag("Mo").ruhetag = true;
    if (radMo) { tag("Mo").einheiten.push(V64.einheit("rad_locker", o(radMo))); tag("Mo").ruhetag = false; }
    // V7.6.2 kurs-1.0: der Schwimmkurs nur bis zum letzten Kurstag (Planeinstellungen); danach am Dienstag lockeres Schwimmen
    const kursDi = V64.kursTag(add(woche, 1), c);       // V9.99.124 kurs-bloecke-1.0: Start und Ende je Block; V9.99.153 kurs-ausfall-1.0: ohne die Dienstage, an denen kein Kurs ist
    tag("Di").einheiten.push(laufK, V64.einheit(kursDi ? "schwimm_kurs" : V64.schwimmGrund(woche, 0, sw, { aktiv: rotAktiv }), o(sw)));      // V9.99.126 schwimm-rotation-1.0
    // V9.21.0 fatmax-woche-1.0: die lockere Rad-Ausfahrt unter der Woche (mindestens 60 min) hat ihre Hauptstrecke in FatMax (obere Hälfte von Z2, nahe LT1); nicht in Erholungs- und Taperwochen. Gleiche Dauer, zählt weiter als locker.
    const mittwochFatmax = !!radL && radL >= 60 && !erh && !taper;
    // grundlage-rotation-1.0 (V9.99.118): FatMax gleichmässig (wie bisher), FatMax-Intervalle oder Z1 im Wechsel (die Pyramide bleibt bewusst von Hand)
    const GR = radL ? V64.grundFuer("rad", woche, radL, { aktiv: rotAktiv }) : null;
    if (radL) tag("Mi").einheiten.push(GR ? V64.einheit(GR.id, o(radL)) : V64.einheit("rad_locker", o(radL, mittwochFatmax ? { fatmax: true } : null)));
    tag("Do").einheiten.push(radK);
    if (N.schwimm >= 2) tag("Do").einheiten.push(erh ? V64.einheit("schwimm_locker", o(sw)) : gewaehlt("schwimm", V64.schwimmTempo(woche, sw, { aktiv: rotAktiv }) || "schwimm_css", sw));   // B14: Erholung = eine Schlüsseleinheit
    if (laufL) tag("Fr").einheiten.push(V64.einheit(GL ? GL.id : "lauf_locker", o(laufL)));
    tag("Sa").einheiten.push(V64.einheit(M.renntempo && !erh ? "rad_lang_rt" : "rad_lang", o(radLang)));
    if (koppel) tag("Sa").einheiten.push(V64.einheit("lauf_koppel", o(koppel)));
    tag("So").einheiten.push(V64.einheit(pauseVor(add(woche, 6)) ? "lauf_locker" : langId, o(laufLang)));
    // V9.99.124 tempo-reize-1.0 (Plan-Prüfung 5.1): in Aufbau und wettkampfspezifischer Phase zwei Tempo-Reize je Woche im Schwimmen; das Dienstagstraining (Kurs) zählt als einer, die CSS-Einheit am Donnerstag als einer.
    // Fehlt der Kurs und gibt es drei Schwimmtage, ist der Sonntag der zweite Reiz (eine andere CSS-Form als am Donnerstag; unter einer gewählten Intensität unter «Schwelle» bleibt er locker). Nie in Erholungs-, Taper-, Lager- und Krankheitswochen.
    if (N.schwimm >= 3) {
      const reize = (kursDi ? 1 : 0) + 1, zweiter = reize < 2 && !erh && !taper && !lagerW && !c.krank && (phase === "Aufbau" || phase === "Wettkampfspezifisch");
      let soE = null;
      if (zweiter) {
        const FORMEN = ["schwimm_css", "schwimm_css_200", "schwimm_css_300"], doE = tag("Do").einheiten.filter((e) => e && e.sport === "schwimm").pop(), i = doE ? FORMEN.indexOf(doE.id) : -1, id2 = FORMEN[(i + 1) % FORMEN.length];
        if (V64.kappen(id2, I.schwimm) === id2) { soE = V64.einheit(id2, o(sw)); hinweise.push("Sonntag: zweiter Schwimm-Tempo-Reiz (CSS-Serie in anderer Form als am Donnerstag) – ohne Dienstags-Kurs zwei Reize je Woche"); }
      }
      tag("So").einheiten.push(soE || V64.einheit(V64.schwimmGrund(woche, 1, sw, { aktiv: rotAktiv }), o(sw)));
    }
    if (GR) hinweise.push(GR.form === "int" ? "Mittwoch: Rad mit FatMax-Intervallen (Blöcke im oberen Z2, dazwischen Z2) – Abwechslung in der Grundlage, zählt als locker"
      : "Mittwoch: Rad locker im oberen Z1 – Abwechslung in der Grundlage; der Tag liegt zwischen zwei Schlüsseleinheiten, darum ruhig");
    else if (mittwochFatmax) hinweise.push("Mittwoch: Rad mit FatMax (oberes Z2, nahe LT1) statt breitem Z2 – gleiche Dauer, zählt weiter als locker");
    if (GL) hinweise.push(GL.form === "int" ? "Freitag: Lauf mit FatMax-Intervallen (Blöcke im oberen Z2 mit kurzen Z2-Pausen) – Abwechslung in der Grundlage, zählt als locker"
      : GL.form === "fatmax" ? "Freitag: Lauf gleichmässig im FatMax (oberes Z2, nahe LT1) – Abwechslung in der Grundlage, zählt als locker"
      : "Freitag: Lauf locker im oberen Z1 (Tag nach der Rad-Schlüsseleinheit) – Abwechslung in der Grundlage");
    if (erh) hinweise.push("Erholungswoche: nur eine Schlüsseleinheit (Rad, gekürzt); Laufen und Schwimmen locker");
    }
    const SPW = { schwimm: "Schwimmen", rad: "Rad", lauf: "Laufen" };
    for (const g of gekappt) hinweise.push(`${SPW[g.sport]}: «${g.neu}» statt «${g.alt}» (Intensität je Sportart: ${V64.STUFE_TEXT[g.stufe]})`);
    if (gekappt.some((g) => g.sport !== "schwimm")) hinweise.push("Was du begrenzt, wird nicht auf eine andere Sportart verschoben.");
    if (taper && !erh) hinweise.push("Taper: Intensität bleibt, Schlüsseleinheiten mit einem Drittel bis der Hälfte weniger Wiederholungen");

    // V9.99.122 rennwoche-haeufigkeit-1.0: am Vortag eines A-Rennens zur Aktivierung ein kurzes lockeres Schwimmen (15 min, mit der Aktivierung zusammen höchstens 45 min wie Q1) – das letzte Schwimmen 1 Tag vorher, die Häufigkeit bleibt (Plan-Prüfung 21.12.2026, 3.5)
    const vortagEinheiten = (r) => { const L = [aktivierung()]; if (r && r.prio === "A" && SPs.includes("schwimm") && N.schwimm >= 2) L.push(V64.einheit("schwimm_locker", o(15))); return L; };
    // Rennen dieser Woche: Rennwoche (2 Tage vorher frei, Vortag Aktivierung, Renntag, danach frei). V9.91.1 rennwoche-2.0: jedes Rennen der Woche steht an seinem Tag
    // (vorher galt nur das erste – ein C-Rennen am Mittwoch leerte die ganze Woche samt A-Rennen am Sonntag); mit nur C-Rennen wird «aus dem Training heraus» gestartet.
    if (R.length) {
      const wichtig = R.filter((r) => r.prio !== "C");
      const leicht = (e) => (e.schluessel || e.art === "schluessel_s" || e.art === "lang"
        ? V64.einheit(e.sport + "_locker", o(e.sport === "schwimm" ? e.dauer : Math.min(e.dauer, e.sport === "rad" ? 90 : 45))) : e);
      const eintragen = (t, r) => { t.einheiten = []; t.ruhetag = false; t.rennen = { name: r.name, short: r.short || r.name, prio: r.prio || null }; };
      if (wichtig.length) {
        const erst = wichtig[0].date, letzt = wichtig[wichtig.length - 1].date;
        // V9.92.0 rennwoche-3.0 (eigene Festlegung): nach dem letzten A- oder B-Rennen der Woche zuerst frei (B: ein Tag, A: zwei Tage), dann nur locker und kurz;
        // kein Koppellauf, nach einem A-Rennen Laufen erst ab dem vierten Tag. Der Schwimmkurs bleibt, wie er ist.
        const warA = wichtig.some((x) => x.prio === "A");
        const nachher = (e, ab) => {
          if (!["rad", "lauf", "schwimm"].includes(e.sport) || e.id === "schwimm_kurs") return e;
          if (e.art === "koppel" || e.art === "test" || (warA && e.sport === "lauf" && ab < 4)) return null;
          const max = e.sport === "rad" ? (warA ? 60 : 90) : e.sport === "lauf" ? (warA ? 30 : 40) : 45;
          return V64.einheit(e.sport + "_locker", o(Math.min(e.dauer, max)));
        };
        for (const t of tage) {
          const r = wichtig.find((x) => x.date === t.date) || R.find((x) => x.date === t.date);
          if (r) eintragen(t, r);
          else if (t.date > letzt) {
            const ab = Math.round((T(t.date) - T(letzt)) / 864e5);
            t.einheiten = ab >= (warA ? 3 : 2) ? t.einheiten.map((e) => nachher(e, ab)).filter(Boolean) : [];
            t.ruhetag = !t.einheiten.length;
            t.notiz = t.einheiten.length ? "nach dem Rennen: nur locker, weglassen ist in Ordnung" : "nach dem Rennen: frei oder ganz locker nach Gefühl";
          }
          else if (wichtig.some((x) => x.date === add(t.date, 1))) { t.einheiten = vortagEinheiten(wichtig.find((x) => x.date === add(t.date, 1))); t.ruhetag = false; }
          else if (t.date === add(erst, -2)) { t.einheiten = []; t.ruhetag = true; t.notiz = "Ruhetag vor dem Rennen"; }
          else if (t.date > erst) t.einheiten = t.einheiten.map(leicht);
          else t.einheiten = R.some((x) => x.date === add(t.date, 1)) ? t.einheiten.map(leicht) : t.einheiten.map((e) => (e.art === "lang" ? leicht(e) : e));
        }
        const danach = tage.some((t) => t.date > letzt && !t.rennen && t.einheiten.length);
        hinweise.push(`Rennwoche (${wichtig.map((r) => r.short || r.name).join(", ")}): zwei Tage vorher frei, am Vortag kurze Aktivierung, lange Einheiten entfallen${
          danach ? `; nach dem Rennen ${warA ? "zwei Tage" : "ein Tag"} frei, dann nur locker` : ""}`);
      } else {
        for (const t of tage) {
          const r = R.find((x) => x.date === t.date);
          if (r) eintragen(t, r);
          else if (R.some((x) => Math.abs((T(x.date) - T(t.date)) / 864e5) === 1)) t.einheiten = t.einheiten.map(leicht);
        }
        hinweise.push(`C-Rennen (${R.map((r) => r.short || r.name).join(", ")}): aus dem Training heraus – am Tag davor und danach nichts Hartes oder Langes`);
      }
    }

    // V9.91.1 rennwoche-2.0: Rennen am Montag oder Dienstag der nächsten Woche – die zwei Tage davor liegen noch in dieser Woche (vorher dort volles Training bis zum Vortag)
    for (const r of (c.rennen || []).filter((x) => x && x.prio !== "C" && x.date > add(woche, 6) && x.date <= add(woche, 8))) {
      for (const t of tage) {
        if (t.rennen) continue;
        if (t.date === add(r.date, -1)) { t.einheiten = vortagEinheiten(r); t.ruhetag = false; t.vorRennen = true; }
        else if (t.date === add(r.date, -2)) { t.einheiten = []; t.ruhetag = true; t.notiz = "Ruhetag vor dem Rennen"; t.vorRennen = true; }
      }
      hinweise.push(`${r.short || r.name} gleich nach dieser Woche: zwei Tage vorher frei bzw. nur kurze Aktivierung`);
    }

    // V9.91.1 nach-rennen-1.0: Woche 1 nach einem A-Rennen ohne harte und lange Einheiten; folgt das nächste Rennen schon, bleibt die Rennwoche, aber ohne harten Lauf (nach A in der Vorwoche auch ohne hartes Rad)
    const NR = c.nachRennen || null;
    if (NR && (NR.stufe === "frei" || (NR.rennwoche && NR.a))) {
      const frei = NR.stufe === "frei";
      for (const t of tage) t.einheiten = t.einheiten.map((e) => {
        const hartE = e.schluessel || e.art === "schluessel_s";
        if (hartE && (frei || e.sport === "lauf")) return V64.einheit(e.sport + "_locker", o(e.sport === "schwimm" ? e.dauer : Math.max(30, Math.min(e.dauer, e.sport === "rad" ? 60 : 40))));
        if (frei && !NR.rennwoche && e.art === "lang") return V64.einheit(e.sport + "_locker", o(Math.min(e.dauer, e.sport === "rad" ? 90 : 45)));
        return e;
      });
    }
    // V9.99.122 nach-ironman-1.0 (Plan-Prüfung 21.12.2026, 3.4: «2 Tage danach Lauf 30' + Schwimmen 70', Sa Rad 90', So Lauf 45' + Kraft 60'; in Woche 2 schon Tempo, lange Ausfahrt und langer
    // Lauf»; Muskelschaden- und Entzündungswerte sind nach einem Ironman mindestens 5 Tage erhöht, Neubauer u. a. 2008, Eur J Appl Physiol): nach einer Langdistanz (A-Rennen) in Woche 1 die ersten zwei
    // Tage ganz frei, kein Laufen und kein Krafttraining, ab dem dritten Tag nur locker Schwimmen (höchstens 45 min) und Rad (höchstens 60 min); Woche 2 alles locker (kein Tempo, keine lange Einheit
    // über 2 h Rad bzw. 45 min Lauf, kein Koppellauf, kein Test). Der Schwimmkurs bleibt, wie er ist. Nach einem 70.3 gilt die lockere Woche von nach-rennen-1.0.
    const nachLang = !!(NR && NR.a && NR.klasse === "lang" && !NR.rennwoche && NR.datum);
    if (nachLang) {
      const w1 = NR.stufe === "frei", loc = (e, max) => V64.einheit(e.sport + "_locker", o(Math.max(e.sport === "schwimm" ? 20 : 30, Math.min(e.dauer, max))));
      for (const t of tage) {
        const n = Math.round((T(t.date) - T(NR.datum)) / 864e5);                  // Tage seit dem Rennen
        t.einheiten = t.einheiten.map((e) => {
          if (!["rad", "lauf", "schwimm"].includes(e.sport) || e.id === "schwimm_kurs") return e;
          if (w1) {
            if (n <= 2 || e.sport === "lauf") return null;
            const max = e.sport === "rad" ? 60 : 45;
            return e.id === e.sport + "_locker" && e.dauer <= max ? e : loc(e, max);
          }
          if (e.art === "koppel" || e.art === "test") return null;
          if (e.schluessel || e.art === "schluessel_s") return loc(e, e.sport === "rad" ? 60 : e.sport === "lauf" ? 40 : 45);
          const max = e.sport === "rad" ? 120 : e.sport === "lauf" ? 45 : 75;                // auch ein «lockerer» Sonntagslauf von 75 min ist nach einer Langdistanz noch zu lang
          return e.art === "lang" || e.dauer > max ? loc(e, max) : e;
        }).filter(Boolean);
        if (!t.einheiten.length && !t.rennen) { t.ruhetag = true; if (w1 && n <= 2) t.notiz = "nach dem Ironman: ganz frei"; }
      }
      hinweise.push(w1 ? `Woche nach ${NR.name} (Langdistanz): die ersten zwei Tage ganz frei, kein Laufen und kein Krafttraining, ab dem dritten Tag nur locker Schwimmen und Rad; der Schwimmkurs bleibt, wie er ist (nach-ironman-1.0)`
        : `Zweite Woche nach ${NR.name} (Langdistanz): alles locker – kein Tempo, keine lange Einheit, kein Koppellauf (nach-ironman-1.0)`);
    }
    if (NR && !NR.rennwoche && !(NR.a && NR.klasse === "lang" && NR.datum)) hinweise.push(NR.stufe === "frei" ? `Woche nach ${NR.name}: Erholung – nichts Hartes, nichts Langes; ganz weglassen ist in Ordnung` : `Nach ${NR.name}: leichte Woche, Belastung erst wieder aufbauen`);
    // V9.99.55 krank-rueckkehr-2.0 (Plan-Qualität 13.12.2026): die Rückkehrwoche nach einer Krankheit ist so locker, wie ihr Hinweis sagt – «nichts Hartes, nichts Langes». Vorher stand der
    // Hinweis über einer normalen Erholungswoche mit Schlüsseleinheit und langer Ausfahrt. Wie die Woche nach einem A-Rennen: Schlüsseleinheit → locker (Rad 60, Lauf 40 min), lange Einheit → locker
    // (Rad 90, Lauf 45 min); Tests (die zweite leichte Woche nach langer Krankheit) und der Schwimmkurs bleiben.
    if (c.krank && c.krank.erholung && !c.krank.aktuell) {
      for (const t of tage) t.einheiten = t.einheiten.map((e) => {
        if (!["rad", "lauf", "schwimm"].includes(e.sport) || e.id === "schwimm_kurs" || e.art === "test") return e;
        if (e.schluessel || e.art === "schluessel_s") return V64.einheit(e.sport + "_locker", o(e.sport === "schwimm" ? e.dauer : Math.max(30, Math.min(e.dauer, e.sport === "rad" ? 60 : 40))));
        if (e.art === "lang") return V64.einheit(e.sport + "_locker", o(Math.min(e.dauer, e.sport === "rad" ? 90 : 45)));
        // V9.99.146: «nichts Langes» gilt auch für lockere Einheiten (bei viel Wochenzeit stand am zweiten Tag nach zehn Tagen Pause eine Grundlage von 2 h)
        if (e.sport !== "schwimm" && e.dauer > (e.sport === "rad" ? 90 : 45)) return V64.einheit(e.sport + "_locker", o(e.sport === "rad" ? 90 : 45));
        return e;
      });
    }
    // V9.99.25 krank-rueckkehr-1.0: Rückkehr nach Krankheit (c.krank = V75.krankWoche): lockere Woche, Aufbau, Test erst später
    const KR = c.krank || null, GW = KR && KR.grund === "verletzt" ? "Verletzung" : KR && KR.grund === "pause" ? "Pause" : "Krankheit";   // pause-rueckkehr-1.0: dieselben Wochen nach einer Verletzung oder Pause
    if (KR && KR.aktuell) hinweise.push("Du bist krank: Tests nicht eingeplant, bis die Rückkehr klar ist – nach der Krankheit gilt eine lockere Rückkehr");
    else if (KR && KR.erholung) hinweise.push(KR.art === "lang" ? `Rückkehr nach längerer ${GW}: lockere Woche, nichts Hartes, nichts Langes – der Test kommt in der zweiten leichten Woche`
      : `Rückkehr nach ${GW}: lockere Woche, nichts Hartes, nichts Langes – Belastung erst danach wieder aufbauen`);
    else if (KR && KR.entfaellt && !c.erholung) hinweise.push(KR.aufbau ? `Nach der ${GW}: die ohnehin geplante Erholungswoche entfällt – du hattest schon zwei lockere Wochen. Etwas weniger Umfang, Belastung Schritt für Schritt wieder aufbauen; der Zyklus beginnt hier neu`
      : `Nach der ${GW}: die ohnehin geplante Erholungswoche entfällt – du hattest schon lockere Wochen. Etwas weniger Umfang, dann wieder nach Plan`);
    else if (KR && KR.aufbau && !c.erholung) hinweise.push(`Nach der ${GW}: etwas weniger Umfang als sonst, Belastung Schritt für Schritt wieder aufbauen`);
    // erholung-ist-1.0: die Vorwoche war tatsächlich schon leicht – die geplante Erholungswoche entfällt
    if (c.leicht && c.leicht.schon && !c.erholung) hinweise.push("Die geplante Erholungswoche entfällt: die Woche davor ist schon eine");
    else if (c.leicht && !c.erholung) hinweise.push(`Die geplante Erholungswoche entfällt: die Vorwoche hatte mit ${ZEIT.std(c.leicht.ist)} statt ${ZEIT.std(c.leicht.soll)} schon leichten Umfang. Diese Woche mit etwas weniger Umfang wieder aufbauen`);
    // nach-grosser-woche-1.0 (V9.99.145): eine sehr grosse Vorwoche hebt die Fitness – der Umfang steigt deswegen erst in der Woche danach
    // erholung-nachholen-1.0 (V9.99.146): die geplante Erholungswoche war keine – die Erholung kommt eine Woche später
    const zuVielText = (u) => (u.zwei ? "Die zwei Wochen davor lagen zusammen weit über deinem üblichen Mass" : `Die Woche davor hatte ${u.tl} TL statt üblich ${u.schnitt}`);
    if (c.erholungNach) hinweise.push(c.erholungNach.art === "zuviel" ? `${zuVielText(c.erholungNach)}: diese Woche ist darum eine Erholungswoche (zu-viel-1.1)` : `Die Woche davor war als Erholung geplant, hatte aber ${c.erholungNach.tl} TL (üblich ${c.erholungNach.schnitt}): die Erholung kommt darum in dieser Woche nach`);
    if (c.ueberlast) hinweise.push(`${zuVielText(c.ueberlast)}: diese Woche ist darum etwas leichter, rund vier Fünftel mit einer harten Einheit an Land (zu-viel-1.1)`);
    if (c.nachGrosserWoche) hinweise.push(`Letzte Woche war mit ${c.nachGrosserWoche.tl} TL deutlich grösser als sonst (Ø ${c.nachGrosserWoche.schnitt}): der Umfang steigt diese Woche noch nicht, zuerst verarbeiten`);

    // Tests dieser Woche (eingetragen oder vorgeschlagen, noch nicht erledigt): ersetzen die Einheit derselben Sportart; Kurzcheck in einer Rad-Einheit
    const tests = (c.tests || []).filter((t) => t && t.date >= woche && t.date <= add(woche, 6) && !t.done).sort((a, b) => a.date.localeCompare(b.date));
    let testPlus = 0;                                                          // V9.92.0: um so viele Minuten machen die Tests die Woche länger (für den Hinweis unten)
    for (const t of tests) {
      if (KR && KR.testSperreBis && t.date >= KR.testSperreVon && t.date <= KR.testSperreBis && !t.erledigt) {       // krank-rueckkehr-1.0: nach der Krankheit noch kein Test – nichts wird still verschoben, der Testkalender zeigt Widerspruch und Vorschlag
        hinweise.push(`${t.kind === "css" ? "CSS-Test" : t.kind === "check" ? "Laktat-Kurzcheck" : "Stufentest"} am ${t.date.slice(8)}.${t.date.slice(5, 7)}. nicht eingeplant (${KR.aktuell ? "du bist krank" : "Rückkehr nach " + GW + ", Test frühestens ab " + (+KR.testAb.slice(8)) + "." + (+KR.testAb.slice(5, 7)) + "."}) – im Testkalender verschieben`);
        continue;
      }
      if (NR && (NR.stufe === "frei" || nachLang) && t.kind === "stufentest" && !t.erledigt) { hinweise.push(`Stufentest am ${t.date.slice(8)}.${t.date.slice(5, 7)}. nicht eingeplant (${NR.stufe === "frei" ? "Woche" : "zweite Woche"} nach ${NR.name}) – im Testkalender verschieben`); continue; }
      let tg = tage.find((x) => x.date === t.date); if (!tg || tg.rennen) continue;
      // V9.99.154 kurs-fest-1.1: ein vorgeschlagener CSS-Test verdrängt den Schwimmkurs nicht, er geht in die nächste andere Schwimmeinheit der Woche (Do vor So); ein von dir eingetragener Test bleibt an seinem Tag.
      // Nur mit eingetragenem Block (erster oder letzter Kurstag): am Donnerstag teilt sich der Test den Tag mit dem harten Rad, das kostet in engen Wochen eine harte Einheit
      if ((c.kurs_von || c.kurs_bis) && t.kind === "css" && t.status === "vorschlag" && !t.erledigt && tg.einheiten.some((e) => e.id === "schwimm_kurs")) {
        const z = tage.filter((x) => x.date > t.date && !x.rennen && x.einheiten.some((e) => e.sport === "schwimm" && e.id !== "schwimm_kurs"))[0];
        if (z) { hinweise.push(`CSS-Test am ${z.wt} statt am ${tg.wt}: dort ist der Schwimmkurs (kurs-fest-1.1)`); tg = z; }
      }
      if (t.kind === "check") {
        if (!SPs.includes("rad")) continue;                                     // sportart-1.0: Kurzcheck auf dem Rad
        const nah = tage.filter((x) => Math.abs((T(x.date) - T(t.date)) / 864e5) <= 2).sort((a, b) => Math.abs(T(a.date) - T(t.date)) - Math.abs(T(b.date) - T(t.date)));
        const e = nah.map((x) => x.einheiten.find((y) => y.sport === "rad" && !y.schluessel && y.art !== "test" && y.art !== "aktivierung")).find(Boolean);
        if (e) { e.check = t.date; e.ablauf = e.ablauf.concat(["Laktat-Kurzcheck: 10 min gleichmässig bei deiner Check-Leistung, Laktat am Ende des Blocks"]); }
        else hinweise.push(`Laktat-Kurzcheck am ${t.date.slice(8)}.${t.date.slice(5, 7)}.: keine lockere Rad-Einheit in der Nähe – selbst einplanen`);
        continue;
      }
      // B6: Sportart auch ohne Feld sport (V62.testSporten); ein gemeinsamer Rad- und Lauf-Stufentest setzt beide Tests ein
      const sporten0 = t.kind === "css" ? ["schwimm"] : V62 ? V62.testSporten(t).filter((x) => x === "rad" || x === "lauf") : [t.sport === "lauf" ? "lauf" : "rad"];
      const sporten = (sporten0.length ? sporten0 : ["rad"]).filter((x) => SPs.includes(x));    // sportart-1.0: nur Tests der Sportarten des Plans
      for (const sport of sporten) {
        const neu = V64.einheit(t.kind === "css" ? "test_css" : sport === "lauf" ? "test_lauf" : "test_rad", o(null));
        neu.test = t.kind; neu.testStatus = t.status || null; if (t.erledigt) neu.erledigt = true;
        const i = tg.einheiten.findIndex((e) => e.sport === sport);
        testPlus += neu.dauer - (i >= 0 ? tg.einheiten[i].dauer : 0);
        if (i >= 0) { neu.ersetzt = tg.einheiten[i].titel; if (tg.einheiten[i].schluessel) hinweise.push(`${neu.titel}: ersetzt die Schlüsseleinheit «${tg.einheiten[i].titel}»`); tg.einheiten[i] = neu; }
        else { tg.einheiten.push(neu); tg.ruhetag = false; }
        // V9.99.86 erholung-test-1.0 (Plan-Qualität, Befund 13.12.2026, Punkt 3; Silas: «trainingstechnisch gebe ich mich in deine Hände»): ein Rad- oder Lauf-Stufentest geht bis zur Ausbelastung. In einer
        // Erholungswoche ersetzt er darum auch die lange Einheit seiner Sportart am Tag danach (der Test ist der grosse Reiz dieser Sportart in der Woche); sonst stand am Tag nach dem Lauf-Test der Lange
        // Lauf und – vom Testtag verdrängt – die Lange Ausfahrt am selben Sonntag (bis 4 h 10 an einem Tag in einer Erholungswoche). Die lange Einheit der anderen Sportart bleibt (eigene Festlegung).
        // V9.99.146 test-nach-leichter-woche-1.0: dasselbe, wenn die Erholungswoche nur entfällt, weil die Vorwoche schon leicht war (Umfang höchstens 10 % mehr als dort; mit Test und langem Lauf waren es 20 %)
        if ((erh || c.leicht) && t.kind === "stufentest" && (sport === "rad" || sport === "lauf")) {
          const nach = tage[tage.indexOf(tg) + 1], li = nach ? nach.einheiten.findIndex((e) => e.sport === sport && e.art === "lang") : -1;
          if (li >= 0) {
            const l = nach.einheiten[li]; nach.einheiten.splice(li, 1); if (!nach.einheiten.length) nach.ruhetag = true;
            testPlus -= l.dauer; neu.ersetztLang = { titel: l.titel, dauer: l.dauer, tag: nach.wt };
            hinweise.push(`${l.titel} am ${nach.wt} entfällt: ${neu.titel} am ${tg.wt} ersetzt sie ${erh ? "in der Erholungswoche" : "in dieser Woche, der Umfang steigt nur langsam wieder"} (am Tag nach einem Test bis zur Ausbelastung nicht noch lang ${sport === "lauf" ? "laufen" : "fahren"})`);
          }
        }
        if (t.kind === "stufentest") for (const x of tage) {                     // ausgeruht zum Stufentest: Schlüsseleinheit derselben Sportart in den 3 Tagen davor locker
          if (x.date >= t.date || x.date < add(t.date, -3)) continue;
          x.einheiten = x.einheiten.map((e) => { if (e.sport !== sport || !e.schluessel) return e;
            hinweise.push(`${e.titel} locker statt hart: ${neu.titel} folgt am ${TAG[(new Date(T(t.date)).getUTCDay() + 6) % 7]}`);
            const l = V64.einheit(sport === "rad" ? "rad_locker" : "lauf_locker", o(Math.max(30, Math.min(e.dauer, sport === "rad" ? 60 : 40)))); l.vorTest = true; return l; });
        }
      }
    }

    if (c.laeufe) for (const t of tage) for (const e of t.einheiten) {         // aufbau-1.1: übrige Läufe nur melden (Aufbau ist nicht änderbar)
      if (e.sport !== "lauf" || e.art === "test" || e.art === "lang" || (e.art === "locker" && (t.wt === "Fr" || t.wt === "So"))) continue;
      if (pauseVor(t.date) && e.art === "schluessel") { hinweise.push(`${e.titel} am ${t.wt}: kein Lauf in den 30 Tagen davor – harte Läufe erst nach ein paar lockeren`); continue; }
      const g = V64.laufGrenze(c.laeufe, t.date, c.heute), km = g ? V64.kmSchaetzung(e, c.skalen) : null;
      if (g && isNum(km) && km > g.km) hinweise.push(`${e.titel} am ${t.wt}: ≈ ${kmT(km)} km, über deiner Aufbau-Grenze von ${kmT(g.km)} km – kürzer laufen`);
    }
    const minuten = { schwimm: 0, rad: 0, lauf: 0 }, z = { locker: 0, mittel: 0, hart: 0 };
    for (const t of tage) for (const e of t.einheiten) {
      if (minuten[e.sport] != null) minuten[e.sport] += e.dauer;
      for (const k of ["locker", "mittel", "hart"]) z[k] += e.minuten[k];
    }
    minuten.total = minuten.schwimm + minuten.rad + minuten.lauf;
    if (minuten.total > H * 60 + 15 && testPlus >= minuten.total - H * 60 - 15) wenig(`Vorschlag ${hmin(minuten.total)} statt ${hmin(H * 60)}: der Test kommt dazu – wenn es zu viel wird, eine lockere Einheit weglassen`);
    else if (minuten.total > H * 60 + 15) wenig(`Vorschlag ${hmin(minuten.total)} statt ${hmin(H * 60)}: die kürzesten sinnvollen Einheiten (Schlüssel, Rad 45 min, Laufen und Schwimmen 30 min) passen nicht in so wenig Zeit – eine lockere Einheit weglassen`);
    // V6.4.4 (Audit D5): Rest wird gemeldet, nie still verteilt – auch was durch die Rundung je Einheit übrig bleibt
    else if (H * 60 - minuten.total - gemeldet > 5) wenig(`Vorschlag ${hmin(minuten.total)} statt ${hmin(H * 60)}: ${ZEIT.min(Math.round(H * 60 - minuten.total - gemeldet))}${gemeldet ? " mehr" : ""} nicht verteilt (jede Einheit auf 5 bzw. 15 min gerundet)`);
    const tid = V64.tid(z), pruefung = V64.pruefen(modell, tid, { erholung: erh, taper, rennwoche: !!R.length, gekappt: gekappt.length > 0 });
    return { v: V64.VERSIONS.woche, woche, modell, modellName: M.name, phase, erholung: erh, taper, stunden: H, tage, minuten, zonen: z, tid, pruefung, hinweise,
      intensitaet: I, gekappt, aufteilung: { schwimm: A.schwimm, rad: A.rad, lauf: A.lauf },
      sportart: SA || "triathlon", harte: isNum(c.harte) ? c.harte : null,
      erholungNach: c.erholungNach ? c.erholungNach.art || "geplant" : false, ueberlast: !!c.ueberlast, regel: SA ? `${V64.VERSIONS.sportart}: nur ${SA === "rad" ? "Rad" : "Laufen"} – Mo frei · Di Schlüssel · Do zweite Schlüsseleinheit ab ${String(V64.EINZEL[SA].zweiter_h).replace(".", ",")} h · ${V64.EINZEL[SA].lang_tag} lang · übrige Tage locker (${V64.EINZEL[SA].n(H)} Einheiten bei ${String(H).replace(".", ",")} h)` : `${V64.VERSIONS.woche}: Mo frei · Di Laufen (Schlüssel) und Kurs · Mi Rad locker · Do Rad (Schlüssel) und Schwimmen · Fr Laufen locker · Sa lang Rad · So lang Laufen; ${c.aufteilung ? `Stunden je Sportart von deiner Basis zur Spitze (basis-1.1, steigerung-1.0, Planeinstellungen), diese Woche Schwimmen ${Math.round(A.schwimm * 100)} %, Rad ${Math.round(A.rad * 100)} %, Laufen ${Math.round(A.lauf * 100)} %; Ziel ` : ""}${V64.VERSIONS.aufteilung}: Schwimmen 20 %, Rad 50 %, Laufen 30 % (eigene Festlegung)` };
  };

  /* ---------------- Intensitätsverteilung (tid-1.0) ---------------- */
  /** z = { locker, mittel, hart } (Sekunden oder Minuten). Muster: «nur locker» (Mitte + hart < 2 %), «polarisiert» (locker > hart > mittel und
   *  Polarisierungsindex > 2,00 nach Treff 2019; ohne Mitte nicht berechenbar, gilt als polarisiert), «pyramidal» (locker ≥ mittel ≥ hart),
   *  «schwellenbetont» (Mitte am grössten), «hochintensiv» (hart am grössten), sonst «gemischt». */
  V64.tid = function (z) {
    const l = (z && z.locker) || 0, m = (z && z.mittel) || 0, h = (z && z.hart) || 0, s = l + m + h;
    if (!(s > 0)) return null;
    const p = [l / s, m / s, h / s];
    const pi = l > 0 && m > 0 && h > 0 ? Math.log10((p[0] / p[1]) * p[2] * 100) : null;
    let muster;
    if ((m + h) / s < 0.02) muster = "nur locker";
    else if (l >= m && l >= h) muster = h > m && (pi == null || pi > 2) ? "polarisiert" : m >= h ? "pyramidal" : "gemischt";
    else if (m >= h) muster = "schwellenbetont";
    else muster = "hochintensiv";
    return { v: V64.VERSIONS.tid, pct: p.map((x) => Math.round(x * 100)), anteil: p, pi: pi == null ? null : Math.round(pi * 100) / 100, muster, total: s };
  };
  /** Abgleich mit dem Modell. kontext: { erholung, taper } – dort ist «nur locker» in Ordnung; { rennwoche } – nicht beurteilt. */
  V64.pruefen = function (modellId, t, kontext) {
    const M = V64.MODELLE[modellId];
    if (!t) return { ok: null, probleme: [], text: "Keine Zeiten mit Zielbereichen – nicht beurteilbar." };
    if (!M || !M.erwartet) return { ok: null, probleme: [], text: "" };
    const E = M.erwartet, k = kontext || {}, pr = [];
    if (k.rennwoche) return { ok: null, probleme: [], text: "Rennwoche: wenige, kurze Einheiten – die Verteilung wird nicht beurteilt." };
    if (t.muster === "nur locker") {
      if (k.erholung || k.taper) return { ok: true, probleme: [], text: "Fast nur locker – passt zu einer Erholungs-, Taper- oder Rennwoche." };
      pr.push("fast nur locker: die Schlüsseleinheiten fehlen");
    } else if (!E.muster.includes(t.muster)) pr.push(`Muster ${t.muster} statt ${E.muster.join(" oder ")}`);
    if (t.pct[0] < E.locker_min) pr.push(`locker ${t.pct[0]} % (Modell: mindestens ${E.locker_min} %)`);
    if (isNum(E.hart_max) && t.pct[2] > E.hart_max) pr.push(`hart ${t.pct[2]} % (Modell: höchstens ${E.hart_max} %)`);
    if (pr.length && k.gekappt) return { ok: null, probleme: pr, text: `Anders als im Modell «${M.name}», weil du die Intensität je Sportart begrenzt hast: ${pr.join("; ")}.` };
    return { ok: !pr.length, probleme: pr, text: pr.length ? `Weicht vom Modell «${M.name}» ab: ${pr.join("; ")}.` : `Passt zum Modell «${M.name}» (${t.muster}).` };
  };
  /** Bereiche aus dem Balkenprofil einer geplanten Einheit (V6.profil: balken [{key, d (s)}]); ohne Ziel = offen. */
  V64.tidAusBalken = function (balken) {
    const z = { locker: 0, mittel: 0, hart: 0, offen: 0 };
    for (const b of balken || []) { if (!isNum(b.d)) continue; const k = V64.DREI[b.key]; if (k) z[k] += b.d; else z.offen += b.d; }
    return z;
  };

  /* ---------------- Aufbau-Check (aufbau-1.1) ---------------- */
  /** Frandsen et al. 2025: Lauf gegen den längsten Lauf der 30 Tage davor; bis 10 % = Referenz, darüber Sprung. Rate an Überlastungsverletzungen
   *  in der Studie (adjustierte Hazard-Rate-Ratio) je Klasse – Beobachtung, keine Vorhersage für einzelne Läufe. */
  V64.HRR = { klein: 1.64, mittel: 1.52, gross: 2.28 };
  V64.PAUSE_MIN = 30;                                                      // aufbau-1.1: nach einer Laufpause (kein Lauf in 30 Tagen) höchstens 30 min locker
  V64.KLASSE_TEXT = { ok: "bis 10 %", klein: "kleiner Sprung (10–30 %)", mittel: "mittlerer Sprung (30–100 %)", gross: "grosser Sprung (über 100 %)", ohne: "kein Lauf in den 30 Tagen davor" };
  V64.sprungKlasse = (r) => (r == null ? "ohne" : r <= 0.1 ? "ok" : r <= 0.3 ? "klein" : r <= 1 ? "mittel" : "gross");
  const km1 = (x) => Math.floor(x * 10 + 1e-9) / 10;                       // Grenze abgerundet auf 0,1 km
  /** Absolvierte Läufe (0,5–100 km wie in der Studie), nach Datum und Startzeit. */
  V64.laeufe = (acts) => (acts || []).filter((a) => a && a.sport === "lauf" && isNum(a.km) && a.km >= 0.5 && a.km <= 100 && /^\d{4}-\d{2}-\d{2}$/.test(a.date || ""))
    .map((a) => ({ date: a.date, start: a.start || "", km: a.km, min: (a.mv || a.dur || 0) / 60, name: a.name || "", id: a.id || null }))
    .sort((x, y) => (x.date + x.start).localeCompare(y.date + y.start));
  /** Grenze für einen Lauf am «datum»: 10 % über dem längsten Lauf im Fenster [datum − 30, datum − 1] – absolvierte Läufe bis «heute»,
   *  aufbau-1.2 (V7.6.2) dazu geplante Läufe (r.geplant, aus Mein Plan der Wochen dazwischen) bis zum Vortag; sonst gälte ab etwa vier Wochen
   *  voraus «kein Lauf in den 30 Tagen davor». */
  V64.laufGrenze = function (laeufe, datum, heute) {
    const von = add(datum, -30), bis = heute && heute < datum ? heute : add(datum, -1), bisPlan = add(datum, -1);
    let ref = null;
    for (const r of laeufe || []) if (r.date >= von && r.date <= (r.geplant ? bisPlan : bis) && (!ref || r.km >= ref.km)) ref = r;
    return ref ? { km: km1(ref.km * 1.1), ref } : null;
  };
  /**
   * lauf-halten-1.0 (Silas 22.12.2026: «die letzten Wochen bin ich ca. 35–45 km gelaufen und das würde ich gerne weiter beibehalten»): Laufkilometer, die eine normale Woche mindestens haben soll.
   * Üblich = Mittel der stärkeren Hälfte der letzten zehn vollen Wochen vor der Woche von «heute» (Krankheit, Reisen und Erholungswochen drücken es nicht), Ziel = 95 % davon. Nach schwachen Wochen steigt es
   * sanft: höchstens 30 % über dem Mittel der letzten vier Wochen, je Woche voraus 10 % mehr. Je Lauf gilt weiter die Aufbau-Grenze. Eigene Festlegungen. laeufe = V64.laeufe(...) (geplante zählen nicht).
   * → { km, ueblich, vier, wochen [km] } oder null (weniger als sechs Wochen mit Läufen oder üblich unter 15 km).
   */
  V64.LAUF_HALTEN = { wochen: 10, min_wochen: 6, min_km: 15, anteil: 0.95, sprung: 1.3, je_woche: 1.1, max_anteil: 0.4 };
  V64.laufHalten = function (laeufe, woche, heute) {
    const H = V64.LAUF_HALTEN, mo0 = montag(heute || woche), W = [];
    for (let k = H.wochen; k >= 1; k--) { const von = add(mo0, -7 * k), bis = add(von, 6); W.push((laeufe || []).filter((r) => !r.geplant && r.date >= von && r.date <= bis).reduce((n, r) => n + r.km, 0)); }
    if (W.filter((x) => x > 0).length < H.min_wochen) return null;
    const S = W.slice().sort((a, b) => b - a).slice(0, Math.ceil(W.length / 2)), ueblich = S.reduce((n, x) => n + x, 0) / S.length, vier = W.slice(-4).reduce((n, x) => n + x, 0) / 4;
    if (ueblich < H.min_km) return null;
    const voraus = Math.max(0, Math.round((T(montag(woche)) - T(mo0)) / 6048e5));
    return { km: Math.round(Math.min(ueblich * H.anteil, vier * H.sprung * Math.pow(H.je_woche, voraus)) * 10) / 10, ueblich, vier, wochen: W };
  };
  /** Geschätzte Distanz einer vorgeschlagenen Laufeinheit aus dem Zonenprofil (Pace je Abschnitt; Z1 und Trab mit dem langsamen Rand von Z2,
   *  also eher zu viel). Ohne Lauf-Pace-Zonen: null. */
  V64.kmSchaetzung = function (e, skalen) {
    if (!e || e.sport !== "lauf") return null;
    const sk = skalen && skalen.lauf_pace, z2 = zone(sk, 2), z3 = zone(sk, 3), z5 = zone(sk, 5);
    if (!z2 || !isNum(z2.von) || !isNum(z2.bis)) return null;
    const p2 = (z2.von + z2.bis) / 2, z3ok = z3 && isNum(z3.von) && isNum(z3.bis);
    const P = { z1: z2.von, pause: z2.von, z2: p2, fatmax: z2.von + 0.75 * (z2.bis - z2.von), renntempo: z3ok ? z3.von * 1.015 : null, z3: z3ok ? (z3.von + z3.bis) / 2 : null, z3o: z3ok ? z3.bis : null,
      vo2: z5 && isNum(z5.von) ? z5.von : null };
    let km = 0;
    for (const [k, m] of e.teile) { if (k === "abc") continue; const p = P[k]; if (!isNum(p) || p <= 0) return null; km += (m * 60) / p; }   // Lauf-ABC: kaum Strecke
    return km;
  };
  /** Distanz eines geplanten Laufs (TR.workout): Distanzschritte plus Zeitschritte mit Pace-Ziel (Mitte). Offene Schritte → vollst false. */
  V64.planKm = function (wo) {
    if (!wo || !Array.isArray(wo.schritte) || !wo.schritte.length) return null;
    let m = 0, vollst = true, geschaetzt = false;
    for (const s of wo.schritte) {
      if (isNum(s.distanz_m)) { m += s.distanz_m; continue; }
      const z = s.ziel, p = isNum(s.mitte) ? s.mitte : z && z.art === "pace" && isNum(z.lo) && isNum(z.hi) ? (z.lo + z.hi) / 2 : null;
      if (isNum(s.dauer_s) && z && z.art === "pace" && isNum(p) && p > 0) { m += (s.dauer_s / p) * 1000; geschaetzt = true; } else vollst = false;
    }
    return { km: m / 1000, vollst, geschaetzt };
  };
  /** acts: alle Aktivitäten; heute: ISO. → { v, naechster, grenze {km, ref, bis}, danach {ab, km, ref}, laeufe30, spruenge, wochen } */
  V64.aufbau = function (acts, heute, opt) {
    const o = Object.assign({ wochen: 12 }, opt || {}), L = V64.laeufe(acts);
    for (let i = 0; i < L.length; i++) {                                     // jeder Lauf gegen den längsten der 30 Tage davor (frühere am selben Tag zählen)
      const r = L[i], von = add(r.date, -30); let ref = null;
      for (let j = i - 1; j >= 0 && L[j].date >= von; j--) if (!ref || L[j].km > ref.km) ref = L[j];
      r.ref = ref ? { date: ref.date, km: ref.km } : null; r.anteil = ref ? r.km / ref.km - 1 : null; r.klasse = V64.sprungKlasse(r.anteil);
    }
    const naechster = L.some((r) => r.date === heute) ? add(heute, 1) : heute;
    const g = V64.laufGrenze(L, naechster, heute);
    let danach = null;
    if (g) {
      let m = null; for (const r of L) if (r.date > g.ref.date && r.date <= heute && (!m || r.km >= m.km)) m = r;
      danach = { ab: add(g.ref.date, 31), km: m ? km1(m.km * 1.1) : null, ref: m };
    }
    const mo = montag(heute), von0 = add(mo, -7 * (o.wochen - 1)), wochen = [];
    for (let k = o.wochen - 1; k >= 0; k--) {
      const w = add(mo, -7 * k), e = add(w, 6), A = (acts || []).filter((a) => a && a.date >= w && a.date <= e);
      const la = A.filter((a) => a.sport === "lauf" && isNum(a.km)), sw = A.filter((a) => a.sport === "schwimm" && isNum(a.km)), ra = A.filter((a) => a.sport === "rad");
      const h = (a) => (a.mv || a.dur || 0) / 3600, sum = (X, f) => X.reduce((s, a) => s + f(a), 0), mx = (X, f) => X.reduce((s, a) => Math.max(s, f(a)), 0);
      wochen.push({ woche: w, laufend: w === mo, lauf_km: sum(la, (a) => a.km), lauf_n: la.length, lauf_max: mx(la, (a) => a.km),
        schwimm_m: Math.round(sum(sw, (a) => a.km) * 1000), schwimm_n: sw.length, schwimm_max_m: Math.round(mx(sw, (a) => a.km) * 1000),
        rad_h: sum(ra, h), rad_n: ra.length, rad_max_h: mx(ra, h) });
    }
    const spruenge = L.filter((r) => r.date >= von0 && r.date <= heute && ["klein", "mittel", "gross"].includes(r.klasse)).reverse()
      .map((r) => ({ date: r.date, km: r.km, ref: r.ref, anteil: r.anteil, klasse: r.klasse, name: r.name }));
    return { v: V64.VERSIONS.aufbau, heute, naechster, grenze: g ? { km: g.km, ref: g.ref, bis: add(g.ref.date, 30) } : null, danach,
      laeufe30: L.filter((r) => r.date >= add(naechster, -30) && r.date <= heute).length, spruenge, wochen, laeufe: L };
  };

  /** Stand, mit dem die Woche ab «mo» gerechnet wird (Audit V6.4 B7): vergangene Wochen wie am Montag – Läufe und Aufbau-Grenze bis zum Sonntag
   *  davor (heute = Sonntag), Tests der Woche auch wenn inzwischen erledigt (erledigt nur vermerkt), von Hand gesetzte Stunden nur, wenn sie vor
   *  dem Montag gespeichert wurden. Laufende und kommende Wochen: unverändert. */
  V64.stand = function (mo, heute, tests, lokal) {
    const vorbei = mo < montag(heute), bis = add(mo, 6);
    return { vorbei, heute: vorbei ? add(mo, -1) : heute,
      tests: (tests || []).filter((t) => t && t.date >= mo && t.date <= bis).map((t) => (t.done && (vorbei || t.date <= heute) ? Object.assign({}, t, { done: false, erledigt: true }) : t)),      // test-bleibt-1.0 (V9.99.146): auch in der laufenden Woche steht ein gemachter Test weiter an seinem Tag
      lokal: vorbei && !(lokal && lokal.geaendert && String(lokal.geaendert).slice(0, 10) < mo) ? {} : lokal || {} };
  };

  /* ---------------- Vergleich mit Enduco (vergleich-1.1) ---------------- */
  V64.SPORTARTEN = ["schwimm", "rad", "lauf"];
  const SPN = { schwimm: "Schwimmen", rad: "Rad", lauf: "Laufen" };
  const hmin = (m) => ZEIT.min(Math.round(m));
  /** Stufe einer vorgeschlagenen Einheit (intensitaet-1.1): VO2max = «alles», Tempo/Schwelle/CSS = «schwelle», Test = «test», sonst «locker». */
  //  vergleich-1.3: Einheiten aus der Bibliothek (Mein Plan) tragen ihre Stufe selbst (aus den Schritten bzw. laut Titel), sonst «offen».
  V64.stufeVon = (e) => (e && e.art === "test" ? "test" : e && e.art === "bibliothek" ? e.stufe || "offen" : (e && V64.STUFE_BAUSTEIN[e.id]) || "locker");
  /** Enduco-Einheiten aus den Workouts, die auf der Uhr liefen (FIT «workout», Feld wk der Aktivität) – nur dort, wo am selben Tag für dieselbe
   *  Sportart nichts im Garmin-Kalender stand. Dauer = geplante Zeit des Workouts (Strecken-Schritte mit der gelaufenen Zeit), Stufe aus dem
   *  Titel. Tests (Stufentest, Kurzcheck, Laktat) zählen nicht als Enduco. Nur ausgeführte Einheiten: ausgelassene fehlen. */
  /** vergleich-1.1 (Audit V6.4 B10/B11): ein Workout, das im Kalender an einem anderen Tag (±2) unter gleichem Titel stand und dort nicht lief,
   *  wurde nur verschoben – es zählt nicht doppelt. Dauer = geplante Zeit des Workouts; geht ein Schritt nach Strecke oder «bis Taste», ist sie
   *  unbekannt (null, «ohne Dauer») – nie die gelaufene Zeit als Plan. */
  /** vergleich-1.4: eigene Workouts aus Mein Plan (garmin-senden-1.0, Name beginnt mit «IN · ») sind nie Enduco. */
  V64.EIGEN_PREFIX = "IN · ";                       // Altlast: bis V9.37 trugen alle Workouts der Seite diesen Namensanfang (Zwift/Intervals.icu bis V9.99.147)
  V64.istEigen = (name) => String(name || "").startsWith(V64.EIGEN_PREFIX);
  /** erkennung-eigen-1.0 (V9.38.0, Namen alt → neu D6): Seit V9.38.0 heissen Garmin-Workouts der Seite nur noch wie ihr Inhalt («Locker», «Lang»).
   *  Eigen erkennt die Seite an der Kennung am Ende der Beschreibung «[IN uid Fassung]», an der gespeicherten Workout-ID (plan_garmin) und,
   *  für ausgeführte Einheiten (nur der Name bekannt), an Tag, Sportart und Name einer gesendeten Einheit; «IN · » bleibt als Altlast erkannt. */
  V64.KENNUNG = /\[IN \S+ [0-9a-f]+\]\s*$/;
  V64.istEigenText = (text) => V64.KENNUNG.test(String(text || ""));
  V64.enducoAusUhr = function (acts, kalender, gesendet) {
    const norm = (x) => String(x || "").toLowerCase().replace(/\s+/g, " ").trim();
    const K = new Set((kalender || []).map((p) => `${p.date}|${p.sport}`)), out = [];
    const eigenN = new Set((gesendet || []).filter((g) => g && !g.entfernt && g.name).map((g) => `${g.date}|${g.sport}|${norm(g.name)}`));
    const gelaufen = (d, sp, n) => (acts || []).some((b) => b && b.date === d && b.sport === sp && b.wk && norm(b.wk.name) === n);
    for (const a of acts || []) {
      const wk = a && a.wk; if (!wk || !SPN[a.sport] || !wk.name || V64.istEigen(wk.name) || eigenN.has(`${a.date}|${a.sport}|${norm(wk.name)}`) || K.has(`${a.date}|${a.sport}`) || /stufentest|kurzcheck|laktat|\btest\b/i.test(wk.name)) continue;
      const n = norm(wk.name);
      if ((kalender || []).some((p) => p && p.sport === a.sport && norm(p.title || p.titel) === n && p.date !== a.date
        && Math.abs(T(p.date) - T(a.date)) <= 2 * 864e5 && !gelaufen(p.date, p.sport, n))) continue;   // verschoben, steht schon im Kalender
      const st = V64.planStufe(null, wk.name), d = isNum(wk.plan_s) && wk.plan_s > 0 ? wk.plan_s : null;
      out.push({ date: a.date, sport: a.sport, titel: String(wk.name).trim(), dauer_s: d, stufe: st ? st.stufe : null, quelle: st ? st.quelle : null, km: null, kmVollst: false,
        herkunft: "uhr", ...(d == null ? { dauerOffen: "Plandauer unbekannt (Schritt nach Strecke oder bis Taste)" } : {}) });
    }
    return out;
  };
  /** ctx: { w (Ergebnis von V64.woche), enduco [{date, sport, titel, dauer_s, stufe, quelle, km, kmVollst, herkunft}], ist [{date, sport, dauer_s, km}], heute }.
   *  Fenster: Pläne vergangener Wochen ganz; in der laufenden und nächsten Woche nur bis zum letzten Tag, für den Enduco schon im Kalender steht
   *  (Export meist am Vortag). Absolviertes bis gestern (heutige Einheiten kommen erst mit dem Nacht-Update). Ohne Enduco-Einträge: leer. */
  V64.vergleich = function (ctx) {
    const c = ctx || {}, w = c.w, mo = w.woche, so = add(mo, 6), heute = c.heute || add(so, 1);
    const inW = (x) => x && x.date >= mo && x.date <= so && SPN[x.sport];
    const E = (c.enduco || []).filter(inW).map((x) => ({ date: x.date, sport: x.sport, titel: String(x.titel || SPN[x.sport]).trim(), min: isNum(x.dauer_s) ? x.dauer_s / 60 : null,
      stufe: x.stufe || "offen", quelle: x.quelle || null, km: isNum(x.km) ? x.km : null, kmVollst: !!x.kmVollst, herkunft: x.herkunft || "kalender" }));
    const V = [];
    for (const t of w.tage) for (const e of t.einheiten) if (SPN[e.sport]) V.push({ date: t.date, sport: e.sport, titel: e.titel, min: e.dauer, stufe: V64.stufeVon(e), id: e.id });
    const I = (c.ist || []).filter(inW).map((x) => ({ date: x.date, sport: x.sport, min: (x.dauer_s || 0) / 60, km: isNum(x.km) ? x.km : null }));
    const vorbei = so < heute, eBis = E.length ? E.reduce((m, x) => (x.date > m ? x.date : m), mo) : null;
    const gewaehlt = V64.wahlAuswerten(c.wahl, mo, heute, E, V, I);
    const leer = { v: V64.VERSIONS.vergleich, woche: mo, leer: true, vorbei, E, V, I, unterschiede: [], gewaehlt };
    if (!E.length) return leer;
    const planBis = vorbei ? so : eBis, gestern = add(heute, -1), istBis = vorbei ? so : planBis < gestern ? planBis : gestern;
    const bis = (L, b) => L.filter((x) => x.date <= b);
    const summe = (L) => { const o = { total: { min: 0, n: 0, offen: 0 } }; for (const sp of V64.SPORTARTEN) o[sp] = { min: 0, n: 0, offen: 0 };
      for (const x of L) { o[x.sport].n++; o.total.n++; if (isNum(x.min)) { o[x.sport].min += x.min; o.total.min += x.min; } else { o[x.sport].offen++; o.total.offen++; } } return o; };
    const sE = summe(bis(E, planBis)), sV = summe(bis(V, planBis));
    const mitIst = istBis >= mo, sI = mitIst ? summe(bis(I, istBis)) : null, sEi = mitIst ? summe(bis(E, istBis)) : null, sVi = mitIst ? summe(bis(V, istBis)) : null;
    // Abdeckung: Anteil der absolvierten Einheiten mit einem Enduco-Eintrag derselben Sportart am selben Tag; unter 60 % keine Summen-Urteile
    const istF = mitIst ? bis(I, istBis) : [], mitPlan = istF.filter((x) => E.some((e) => e.date === x.date && e.sport === x.sport)).length;
    const abdeckung = istF.length ? { n: istF.length, mitPlan, anteil: mitPlan / istF.length } : null, sicher = !abdeckung || abdeckung.anteil >= 0.6;
    // vergleich-1.1 (B11): Sportarten mit Enduco-Einheiten ohne bekannte Dauer zählen für «näher an» auf keiner Seite
    const ohne = mitIst ? V64.SPORTARTEN.filter((sp) => sEi[sp].offen > 0) : [], spV = V64.SPORTARTEN.filter((sp) => !ohne.includes(sp));
    const abw = (A) => spV.reduce((s0, sp) => s0 + Math.abs(sI[sp].min - A[sp].min), 0);
    let naeher = null;
    const istOhne = mitIst ? ohne.reduce((s0, sp) => s0 + sI[sp].min, 0) : 0, zuViel = mitIst && sI.total.min > 0 && istOhne / sI.total.min > 0.5;
    if (mitIst && sicher && spV.length && !zuViel) { const aE = abw(sEi), aV = abw(sVi); naeher = { bis: istBis, E: aE, V: aV, ohne, urteil: aE + 15 < aV ? "Enduco" : aV + 15 < aE ? "Vorschlag" : "ähnlich" }; }
    const stufen = (L) => { const o = { alles: [], schwelle: [], locker: [], test: [], offen: [] }; for (const x of L) (o[x.stufe] || o.offen).push(x); return o; };
    const stE = stufen(bis(E, planBis)), stV = stufen(bis(V, planBis));
    const lang = (L, sp) => L.filter((x) => x.sport === sp && isNum(x.min)).sort((a, b) => b.min - a.min)[0] || null;
    const laengste = {}; for (const sp of ["rad", "lauf"]) laengste[sp] = { E: lang(bis(E, planBis), sp), V: lang(bis(V, planBis), sp), I: mitIst ? lang(bis(I, istBis), sp) : null };
    const wt = (iso) => TAG[(new Date(T(iso)).getUTCDay() + 6) % 7];
    const nennen = (L) => L.map((x) => `${wt(x.date)} ${SPN[x.sport]} «${x.titel}»`).join(", ");
    // V6.4.4 (Audit D12): jeder Unterschied nennt sein Fenster, solange die Woche läuft (Enduco steht oft nur bis Samstag im Kalender)
    const U = [], bisText = vorbei ? "" : ` (bis ${wt(planBis)} ${+planBis.slice(8)}.${+planBis.slice(5, 7)}.)`;
    if (!sicher) U.push({ art: "abdeckung", text: `Enduco-Plan nur teilweise bekannt: ${abdeckung.mitPlan} von ${abdeckung.n} absolvierten Einheiten hatten einen Eintrag (Kalender oder Workout auf der Uhr). Summen, harte Einheiten und freie Tage werden darum nicht verglichen.` });
    const dT = sE.total.min - sV.total.min;
    if (sicher && Math.abs(dT) >= 30) U.push({ art: "stunden", text: `Stunden${bisText}: Enduco ${hmin(sE.total.min)}, Vorschlag ${hmin(sV.total.min)} – ${dT > 0 ? "Enduco" : "der Vorschlag"} ${hmin(Math.abs(dT))} mehr. Der Vorschlag nimmt die Stunden aus dem Wochenstunden-Vorschlag (deine 8 Wochen davor und die Phase), Enduco die in Enduco eingestellten Stunden.` });
    for (const sp of V64.SPORTARTEN) { const d = sE[sp].min - sV[sp].min; if (sicher && Math.abs(d) >= 30) U.push({ art: "sportart", text: `${SPN[sp]}${bisText}: Enduco ${hmin(sE[sp].min)} (${sE[sp].n}×), Vorschlag ${hmin(sV[sp].min)} (${sV[sp].n}×).` }); }
    if (sicher && stE.alles.length !== stV.alles.length) U.push({ art: "hart", text: `Harte Einheiten (über LT2, VO2max)${bisText}: Enduco ${stE.alles.length}${stE.alles.length ? ` – ${nennen(stE.alles)}` : ""}; Vorschlag ${stV.alles.length}${stV.alles.length ? ` – ${nennen(stV.alles)}` : ""}.` });
    if (sicher && stE.schwelle.length !== stV.schwelle.length) U.push({ art: "schwelle", text: `Tempo und Schwelle${bisText}: Enduco ${stE.schwelle.length}${stE.schwelle.length ? ` – ${nennen(stE.schwelle)}` : ""}; Vorschlag ${stV.schwelle.length}${stV.schwelle.length ? ` – ${nennen(stV.schwelle)}` : ""}.` });
    const swE = stE.alles.filter((x) => x.sport === "schwimm");
    if (swE.length && !stV.alles.some((x) => x.sport === "schwimm")) U.push({ art: "schwimmen", text: `Schwimmen: Enduco plant harte Serien (${nennen(swE)}), der Vorschlag höchstens CSS-Tempo.` });
    for (const sp of ["rad", "lauf"]) { const L = laengste[sp], g = sp === "rad" ? 30 : 10;
      if (sicher && L.E && L.V && Math.abs(L.E.min - L.V.min) >= g) U.push({ art: "lang", text: `Längste ${sp === "rad" ? "Ausfahrt" : "Laufeinheit"}${bisText}: Enduco ${hmin(L.E.min)}${sp === "lauf" && isNum(L.E.km) ? ` (${L.E.kmVollst ? "≈" : "mind. ≈"} ${L.E.km.toFixed(1).replace(".", ",")} km)` : ""}, Vorschlag ${hmin(L.V.min)}.` }); }
    const frei = (L) => { const n = []; for (let i = 0; i < 7; i++) { const d = add(mo, i); if (d <= planBis && !L.some((x) => x.date === d)) n.push(TAG[i]); } return n; };
    const fE = frei(E), fV = frei(V);
    if (sicher && fE.join() !== fV.join()) U.push({ art: "frei", text: `Freie Tage${bisText}: Enduco ${fE.length ? fE.join(", ") : "keiner"}; Vorschlag ${fV.length ? fV.join(", ") : "keiner"}.` });
    if (sicher && zuViel) U.push({ art: "dauer", text: `Kein Urteil «näher an»: Bei ${ohne.map((sp) => SPN[sp]).join(" und ")} ist die Enduco-Dauer nicht bekannt (Workout auf der Uhr mit Schritten nach Strecke oder bis Taste), und das ist mehr als die Hälfte deines Trainings.` });
    if (stE.offen.length) U.push({ art: "offen", text: `${stE.offen.length} Enduco-Einheit${stE.offen.length > 1 ? "en" : ""} ohne Ziele und ohne Hinweis im Titel – Intensität offen: ${nennen(stE.offen)}.` });
    const tage = TAG.map((t, i) => { const d = add(mo, i); return { date: d, wt: t, E: E.filter((x) => x.date === d), V: V.filter((x) => x.date === d), I: I.filter((x) => x.date === d) }; });
    return { v: V64.VERSIONS.vergleich, woche: mo, leer: false, vorbei, eBis, planBis, istBis: mitIst ? istBis : null, abdeckung, sicher, E, V, I, summen: { E: sE, V: sV, I: sI, Ei: sEi, Vi: sVi },
      stufen: { E: stE, V: stV }, laengste, naeher, unterschiede: U, tage, gewaehlt };
  };
  /** vergleich-1.2 (V6.5, planwahl-1.0): deine Wahl je Tag (Enduco, Vorschlag oder frei). Für abgeschlossene Tage (vor heute) mit Enduco oder
   *  Vorschlag: Abweichung des Absolvierten vom gewählten Plan, je Sportart (Minuten, Betrag), ohne Tage mit Einheiten ohne bekannte Dauer.
   *  «frei» = keinem Plan gefolgt: wird gezählt, aber nicht mit einem leeren Plan verglichen. Wahl = Map oder Objekt Datum → Wahl. */
  V64.WAHLEN = ["enduco", "vorschlag", "frei"];
  V64.wahlAuswerten = function (wahl, mo, heute, E, V, I) {
    const W = wahl instanceof Map ? wahl : new Map(Object.entries(wahl || {}));
    const tage = [], n = { enduco: 0, vorschlag: 0, frei: 0 };
    for (let i = 0; i < 7; i++) {
      const d = add(mo, i), wa = W.get(d);
      if (!V64.WAHLEN.includes(wa)) continue;
      n[wa]++;
      const plan = wa === "enduco" ? E.filter((x) => x.date === d) : wa === "vorschlag" ? V.filter((x) => x.date === d) : [];
      const ist = I.filter((x) => x.date === d), fertig = d < heute, offen = plan.some((x) => !isNum(x.min));
      const je = (L) => { const o = {}; for (const sp of V64.SPORTARTEN) o[sp] = L.filter((x) => x.sport === sp).reduce((s0, x) => s0 + (isNum(x.min) ? x.min : 0), 0); return o; };
      const pS = je(plan), iS = je(ist);
      tage.push({ date: d, wahl: wa, plan_min: V64.SPORTARTEN.reduce((s0, sp) => s0 + pS[sp], 0), plan_n: plan.length, plan_offen: offen,
        ist_min: fertig ? V64.SPORTARTEN.reduce((s0, sp) => s0 + iS[sp], 0) : null, abw_min: fertig && !offen && wa !== "frei" ? V64.SPORTARTEN.reduce((s0, sp) => s0 + Math.abs(iS[sp] - pS[sp]), 0) : null });
    }
    const f = tage.filter((t) => t.abw_min != null);
    return { tage, n, fertig: f.length, abw_min: f.reduce((s0, t) => s0 + t.abw_min, 0), plan_min: f.reduce((s0, t) => s0 + t.plan_min, 0), ist_min: f.reduce((s0, t) => s0 + t.ist_min, 0),
      ohneDauer: tage.filter((t) => t.wahl !== "frei" && t.ist_min != null && t.abw_min == null).length };
  };
  return V64;
});
