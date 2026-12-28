/* Ironman Notebook V7.5 – Etappe 3 «Planeinstellungen» (Auftrag V7.3 «wie enduco», Vorbild: die Planeinstellungen von enduco), Rechenlogik ohne DOM.
   - planeinstellungen-1.0: Einstellungen des Plans je Gruppe (Eingabe «planeinstellung» → plan_einstellungen, «Direkt speichern», gleiche ID ersetzt
     mit Audit; gleiche Prüfung wie merge_daily.planeinstellung_pruefen): Start des Plans, eigene Basis-Fitness je Sportart, Steigerung, Indoor-Phase Rad
     und Laufen, Schwimmen (Hilfsmittel, Standard-Bahnlänge, Stile, Anfänger-Modus), V7.6 Krafttraining (kraft-plan-1.0: fester Termin je Woche und
     Ausnahmen je Woche, Plan-Logik in js/v76.js). Ohne Eintrag gilt der Standard.
   - basis-1.1 (Variante A, von Silas gewählt am 17.11.2026): Basis-Fitness je Sportart = Fitness der Sportart (42-Tage-Mittel ihrer Trainingslast wie
     pmc-2.0) am Montag der Woche, also bis zum Sonntag davor – so ändert sich eine Woche unter der Woche nicht. Start je Sportart = 7 × Fitness ÷
     Trainingslast pro Stunde dieser Sportart (Last ÷ Bewegungszeit der 8 abgeschlossenen Wochen, mit weniger als einer Stunde die 52 Wochen davor) =
     der Umfang, bei dem die Fitness gleich bleibt. Eigener Wert je Sportart (Fitness 0–200) ersetzt die berechnete; ohne Last pro Stunde «jetzt» × Anteil.
     Wahlweise wie bis V7.5.1: Start = «jetzt» (saison-1.2) × 20/50/30 (aufteilung-1.0). Start-Einstellungen gelten ab der Woche nach dem Speichern
     (die laufende Woche bleibt); Standard «Basis-Fitness» ab der Woche vom 23.11.2026, Wochen davor wie bisher.
   - steigerung-1.0: ein Regler für Schwimmen, Rad und Laufen (50–150 %, Standard 100 %). Jede Sportart geht von ihrer Basis zu ihrem Anteil an der
     Spitzenwoche (aufteilung-1.0); nach i Wochen ist der Anteil des Wegs min(1, Regler · i/(N − 1)), N = Wochen bis zum Taper. 100 % = gleichmässig
     bis zur Woche vor dem Taper (wie saison-1.2), mehr = früher an der Spitze und dort bis zum Taper, weniger = die Spitze wird nicht erreicht.
     Eine Woche höchstens 10 % (mindestens eine halbe Stunde) über der Woche davor (eigene Festlegung); Erholung 65 %, Woche mit B-Rennen 50 %,
     Taper 60 und 40 % der Spitze wie bisher. Die laufende Woche bleibt bei der Basis.
   - indoor-phase-1.0: Rad- bzw. Laufeinheiten von … bis … gelten als drinnen (Rolle, Laufband), ausser du hast eine Einheit ausdrücklich auf Outdoor
     oder Indoor gestellt. Dauer und Inhalt bleiben (eigene Festlegung); Einheiten aus der Bibliothek bleiben wie im Enduco-Workout.
   Nichts davon geht an Enduco oder Garmin; nach Garmin geht weiter nur, was du mit «Export» bzw. «An Garmin senden» auslöst. */
(function (root, factory) {
  const node = typeof module === "object" && module.exports;
  const V75 = factory(node ? require("./v64.js") : root && root.V64);
  if (node) module.exports = V75;
  if (root) root.V75 = V75;
})(typeof window !== "undefined" ? window : null, function (V64) {
  "use strict";
  const V75 = { VERSIONS: { einstellungen: "planeinstellungen-1.0", basis: "basis-1.2", nachGrosserWoche: "nach-grosser-woche-1.0", erholungNach: "erholung-nachholen-1.1", ueberlast: "zu-viel-1.1", steigerung: "steigerung-1.0", indoor: "indoor-phase-1.0", garmin: "garmin-auto-1.0", lager: "trainingslager-1.1", rennen: "rennen-1.0", urlaub: "urlaub-1.0", krank: "krank-rueckkehr-1.0", krankzyklus: "krank-zyklus-1.0", pause: "pause-rueckkehr-1.0" } };
  // basis-1.2 (V8.3, Datenstand): Tage nach den letzten Garmin-Daten zählen nicht als Ruhetage – die Fitness gilt dann vom letzten Tag mit Daten
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const FKK = () => (typeof module === "object" && module.exports ? require("./formkurve.js") : (typeof window !== "undefined" ? window : self).FK);   // fitness-kern-1.0: gemeinsamer Kern der Fitness-Rekursion
  const T = (iso) => Date.parse(iso + "T12:00:00Z");
  const add = (iso, n) => new Date(T(iso) + n * 864e5).toISOString().slice(0, 10);
  const istDatum = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(T(s)) && new Date(T(s)).toISOString().slice(0, 10) === s;
  const SPORT = (V75.SPORT = ["schwimm", "rad", "lauf"]);
  const aufteilung = () => (V64 && V64.AUFTEILUNG) || { schwimm: 0.2, rad: 0.5, lauf: 0.3 };

  /* ---------------- Einstellungen (planeinstellungen-1.0) ---------------- */
  V75.STEIGERUNG = { min: 50, max: 150, schritt: 5, standard: 100, plus: 0.1, plus_min_h: 0.5 };
  V75.INDOOR_MAX_TAGE = 366;
  /** V9.90.0 trainingslager-1.0 (Silas 7.12.2026: «du kannst das mit dem Trainingslager planen»): ein Zeitraum von … bis … mit mehr Umfang. Eigene Festlegungen (Training, nicht aus enduco):
   *  mindestens 3 Tage, höchstens 28; Umfang 110–160 % der Woche (Standard 130 %, Schritte 5), in einer zweiten Lagerwoche nur die Hälfte des Zuschlags; höchstens 20 Stunden je Woche
   *  (Silas: einzelne Wochen bis ca. 20 h); ab 5 Lagertagen folgt eine Erholungswoche (65 %), die Erholung im Lager selbst entfällt; in Taper-, B-Rennen- und Rennwochen kein Zuschlag. */
  /*  V9.92.0 trainingslager-1.1: mehrere Lager als Liste { liste: [{ von, bis, umfang }] } (höchstens 6, ohne Überschneidung); die alte Form mit einem Lager gilt weiter. */
  /** V9.99.21 urlaub-1.0 (Silas 10.12.2026: «Urlaub mit Von/Bis», wie enduco «Urlaub planen»): Zeiten ohne Training – Liste mit Von, Bis und Notiz. */
  V75.URLAUB = { max_tage: 60, max: 12, notiz: 200 };
  V75.LAGER = { min_tage: 3, max_tage: 28, umfang: { min: 110, max: 160, schritt: 5, standard: 130 }, max_h: 20, erholung_ab_tage: 5, zweite_woche: 0.5, max: 6 };
  /** V9.90.2 rennen-1.0 (Silas 7.12.2026: «ein Tool, mit dem man beim Eingeben der Wettkämpfe Distanz und Höhenmeter und die Zielzeit festlegen kann; am Anfang wird die Sportart gewählt»).
   *  Sportart des Rennens → Felder: Triathlon (Schwimmen m, Rad km und Hm, Laufen km und Hm; Klassen Sprint/Olympisch/Halb/Lang nur als Vorgabe der Eingabe), Lauf, Trail, Rad, MTB (km, Hm),
   *  Skitour (Aufstieg Hm, km optional), Schwimmen (m); überall Zielzeit optional. Rennen aus den Daten (config.races) bleiben, die Seite kann sie ergänzen, ändern und ausblenden. */
  V75.RENNEN = { sportarten: ["triathlon", "lauf", "trail", "rad", "mtb", "ski", "schwimm"], prios: ["A", "B", "C"], max: 20,
    namen: { triathlon: "Triathlon", lauf: "Lauf", trail: "Trailrun", rad: "Rad", mtb: "MTB", ski: "Skitour", schwimm: "Schwimmen" },
    klassen: { sprint: { name: "Sprint", schwimm_m: 750, rad_km: 20, lauf_km: 5 }, olympisch: { name: "Olympisch", schwimm_m: 1500, rad_km: 40, lauf_km: 10 },
      halb: { name: "Halbdistanz (70.3)", schwimm_m: 1900, rad_km: 90, lauf_km: 21.1 }, lang: { name: "Langdistanz", schwimm_m: 3800, rad_km: 180, lauf_km: 42.2 } },
    grenzen: { name: [1, 60], short: [1, 20], schwimm_m: [50, 100000], rad_km: [1, 1000], lauf_km: [0.5, 300], km: [0.5, 1000], ski_km: [0.5, 200], hm: [0, 20000], ski_hm: [50, 20000], ziel_s: [60, 604800] } };
  V75.HILFSMITTEL = ["brett", "pullbuoy", "flossen", "paddles"];
  V75.STILE = ["ruecken", "brust"];                                      // Kraul ist immer dabei; Delfin plant die Seite nicht
  V75.START = ["fitness", "aufteilung"];                                 // basis-1.1: Start aus der Basis-Fitness oder «jetzt» × 20/50/30
  V75.START_AB = "2026-11-23";                                           // Standard «fitness» ab dieser Woche; Wochen davor wie bis V7.5.1
  V75.FIT_MAX = 200; V75.BASIS_MAX = 30;                                 // eigene Fitness 0–200; Start höchstens 30 h je Sportart
  V75.KRAFT = { dauer: 90, min: 15, max: 180, notiz: 500 };             // V7.6 kraft-plan-1.0: Standard 1:30 h
  V75.KRAFT_MODUS = ["auto", "fest"];                                    // kraft-plan-1.1: Tag automatisch (aus den möglichen Tagen) oder fest
  const tageOk = (L) => Array.isArray(L) && L.every((x) => Number.isInteger(x) && x >= 1 && x <= 7) && new Set(L).size === L.length;
  V75.IDS = { start: "pe-start", basis_schwimm: "pe-basis-schwimm", basis_rad: "pe-basis-rad", basis_lauf: "pe-basis-lauf", steigerung: "pe-steigerung",
    indoor_rad: "pe-indoor-rad", indoor_lauf: "pe-indoor-lauf", lager: "pe-lager", urlaub: "pe-urlaub", rennen: "pe-rennen", schwimm: "pe-schwimm", kraft: "pe-kraft", lang: "pe-lang", sportart: "pe-sportart", garmin: "pe-garmin", status: "pe-status" };
  /** V9.99.1 status-1.0 (Silas 9.12.2026: Status wie enduco): Aktiv · Krank · Verletzt · Trainingspause. Ausser «Aktiv» plant die Seite ab dem Tag «ab» kein Training
   *  (js/v66.js: V66.mitStatus); wieder «Aktiv» setzen rechnet die Wochen neu. */
  V75.STATUS = ["aktiv", "krank", "verletzt", "pause"];
  V75.STATUS_TXT = { aktiv: "Aktiv", krank: "Krank", verletzt: "Verletzt", pause: "Trainingspause" };
  /** V9.6 garmin-auto-1.0 (Auftrag W5, Silas 22.11./23.11.2026: bauen, aber nicht einschalten): automatisch an Garmin senden – «aus» (nichts Automatisches),
   *  «haekchen» (Standard = Verhalten bis V9.5: nur Tage mit Häkchen), «alle» (jeder Abend; schaltet nur Silas ein). «Senden ab» am Vortag 20:00–23:30 in 15-min-Schritten. */
  V75.GARMIN = { modi: ["aus", "haekchen", "alle"], ab_min: "20:00", ab_max: "23:30", standard: { modus: "haekchen", ab: "23:00" } };
  V75.garminAbOk = (s) => typeof s === "string" && /^(2[0-3]):(00|15|30|45)$/.test(s) && s >= V75.GARMIN.ab_min && s <= V75.GARMIN.ab_max;
  /** Uhrzeiten für die Auswahl «Senden ab». */
  V75.garminZeiten = () => { const L = []; for (let h = 20; h <= 23; h++) for (const m of ["00", "15", "30", "45"]) { const s = `${h}:${m}`; if (V75.garminAbOk(s)) L.push(s); } return L; };
  /** V8.4.1 sportart-1.0 (Silas' Wunsch vom 18.11.2026): die Seite auch nur für Radrennen oder Laufrennen und das Training dafür. */
  V75.SPORTARTEN = ["triathlon", "rad", "lauf"];
  V75.SPORTART_NAME = { triathlon: "Triathlon", rad: "Rad", lauf: "Laufen" };
  /** Sportarten des Plans je Wahl. */
  V75.sportenVon = (art) => (art === "rad" ? ["rad"] : art === "lauf" ? ["lauf"] : ["schwimm", "rad", "lauf"]);
  /** Aufteilung je Wahl: Triathlon wie aufteilung-1.0 (20/50/30), sonst alles für die eine Sportart. */
  V75.aufteilungFuer = (art) => (art === "rad" ? { schwimm: 0, rad: 1, lauf: 0 } : art === "lauf" ? { schwimm: 0, rad: 0, lauf: 1 } : Object.assign({}, aufteilung()));
  // Gruppen, die den Aufbau des Plans ändern – sie gelten ab der Woche nach dem Speichern (opt.startBis), damit sich eine Woche nicht unter der Woche ändert.
  // V7.6: ein solcher Eintrag trägt die Fassung, die in der Woche des Speicherns noch gilt (vorher) – merge_daily behält je ID nur die neueste Fassung,
  // ohne vorher würde die laufende Woche nach dem nächsten Update auf den Standard fallen.
  const START_IDS = ["pe-start", "pe-basis-schwimm", "pe-basis-rad", "pe-basis-lauf", "pe-kraft", "pe-lang", "pe-sportart"];   // V7.6.1: auch die Tage für lange Einheiten; V8.4.1 Sportart
  V75.START_IDS = START_IDS;
  const KRAFT_WOCHE = /^pe-kraft-(\d{4}-\d{2}-\d{2})$/;                  // Ausnahme je Woche (Montag): auslassen oder verschieben
  const UHR = /^([01]\d|2[0-3]):[0-5][05]$/;
  const wtNr = (iso) => ((new Date(T(iso)).getUTCDay() + 6) % 7) + 1;
  const montagVon = (iso) => add(iso, 1 - wtNr(iso));
  /** Standard: Start aus der Basis-Fitness (ab START_AB), keine eigene Fitness, 100 %, keine Indoor-Phase, alle Hilfsmittel, Bahnlänge wie bisher (Gerät
   *  bzw. Enduco), Kraul und Rücken, kein Anfänger-Modus. */
  V75.standard = () => ({ start: "fitness", basis: { schwimm: null, rad: null, lauf: null }, steigerung: V75.STEIGERUNG.standard, indoor: { rad: null, lauf: null }, lager: null, urlaub: null, status: null, krank: null, rennen: [],
    schwimm: { hilfsmittel: V75.HILFSMITTEL.slice(), pool: null, stile: ["ruecken"], anfaenger: false, kurs_bis: null, kurs_nur: false, kurs_von: null, kurs_gefragt: null, kurs_aus: [], neo_s: null },   // V7.6.2 kurs-1.0; V9.99.124 kurs-bloecke-1.0
    kraft: { aktiv: false, modus: "auto", tage: [1, 2, 3, 4, 5, 6, 7], wt: null, uhrzeit: null, dauer: V75.KRAFT.dauer, notiz: null }, kraftWochen: {},
    lang: { rad: [], lauf: [] }, sportart: "triathlon", garmin: Object.assign({}, V75.GARMIN.standard), stand: {} });
  const teilmenge = (x, erlaubt) => Array.isArray(x) && x.every((k) => erlaubt.includes(k)) && new Set(x).size === x.length;
  /** Prüft einen Eintrag → Fehlertext oder null (gleiche Regeln wie merge_daily.planeinstellung_pruefen). */
  V75.pruefen = function (e) {
    if (!e || typeof e !== "object" || Array.isArray(e)) return "kein Eintrag";
    if (e.geaendert != null && (typeof e.geaendert !== "string" || isNaN(Date.parse(e.geaendert)))) return "Zeitpunkt der Änderung ungültig";
    if (e.vorher != null) {                                             // V7.6: Fassung, die in der Woche des Speicherns noch gilt (nur Gruppen ab nächster Woche)
      const v = e.vorher;
      if (!START_IDS.includes(e.id)) return "vorherige Fassung nur bei Start, Basis-Fitness, Krafttraining, langen Einheiten und Sportart";
      if (typeof v !== "object" || Array.isArray(v) || v.vorher != null || typeof v.geaendert !== "string" || isNaN(Date.parse(v.geaendert))) return "vorherige Fassung ungültig";
      const f = V75.pruefen(Object.assign({}, v, { id: e.id }));
      if (f) return "vorherige Fassung: " + f;
    }
    const kw = typeof e.id === "string" ? KRAFT_WOCHE.exec(e.id) : null;
    if (kw) {                                                           // V7.6 kraft-plan-1.0: diese Woche auslassen oder auf einen Tag verschieben
      const mo = kw[1];
      if (!istDatum(mo) || wtNr(mo) !== 1) return "Woche: Montag als Datum";
      if (e.entfernt === true) return null;
      if (e.aus != null && typeof e.aus !== "boolean") return "Auslassen ja oder nein";
      if (e.tag != null && !(istDatum(e.tag) && e.tag >= mo && e.tag <= add(mo, 6))) return "Tag in dieser Woche";
      if (e.uhrzeit != null && !UHR.test(String(e.uhrzeit))) return "Uhrzeit hh:mm in 5-min-Schritten";
      return e.aus === true || e.tag != null ? null : "auslassen oder einen Tag wählen";
    }
    switch (e.id) {
      case "pe-kraft":                                                     // kraft-plan-1.1: modus auto (mögliche Tage) oder fest (Wochentag); ohne modus = fest
        if (typeof e.aktiv !== "boolean") return "Krafttraining an oder aus";
        if (e.modus != null && !V75.KRAFT_MODUS.includes(e.modus)) return "Tag automatisch oder fest";
        if (e.wt != null && !(Number.isInteger(e.wt) && e.wt >= 1 && e.wt <= 7)) return "Wochentag 1–7";
        if (e.tage != null && !tageOk(e.tage)) return "mögliche Tage 1–7, jeder einmal";
        if (e.aktiv && e.modus === "auto" && !(Array.isArray(e.tage) && e.tage.length)) return "mögliche Tage fehlen";
        if (e.aktiv && e.modus !== "auto" && e.wt == null) return "Wochentag fehlt";
        if (e.uhrzeit != null && !UHR.test(String(e.uhrzeit))) return "Uhrzeit hh:mm in 5-min-Schritten";
        if (e.dauer != null && !(Number.isInteger(e.dauer) && e.dauer >= V75.KRAFT.min && e.dauer <= V75.KRAFT.max && e.dauer % 5 === 0)) return "Dauer 15–180 min in 5-min-Schritten";
        if (e.notiz != null && !(typeof e.notiz === "string" && e.notiz.length <= V75.KRAFT.notiz)) return "Notiz höchstens 500 Zeichen";
        return null;
      case "pe-start":
        return V75.START.includes(e.art) ? null : "Start: Basis-Fitness oder Aufteilung";
      case "pe-sportart":                                                  // sportart-1.0
        return V75.SPORTARTEN.includes(e.art) ? null : "Sportart: Triathlon, Rad oder Laufen";
      case "pe-status":                                                    // V9.99.1 status-1.0 (gleiche Regeln wie tools/merge_daily.py planeinstellung_pruefen)
        if (!V75.STATUS.includes(e.art)) return "Status: Aktiv, Krank, Verletzt oder Trainingspause";
        if (e.art !== "aktiv" && !istDatum(e.ab)) return "Status: «ab» als Datum";
        if (e.sport != null) {                                               // V9.99.122 status-sport-1.0: bei «Verletzt» die Sportarten, die noch gehen (Schwimmen, Rad, Laufen); ohne Angabe: kein Training
          if (e.art !== "verletzt") return "Status: Sportarten nur bei «Verletzt»";
          if (!Array.isArray(e.sport) || !e.sport.length || e.sport.length > 3 || new Set(e.sport).size !== e.sport.length || !e.sport.every((x) => ["schwimm", "rad", "lauf"].includes(x))) return "Status: Sportarten Schwimmen, Rad oder Laufen";
        }
        if (e.krank != null) {                                               // V9.99.25 krank-rueckkehr-1.0: die letzte Krankheit (von … bis), wird beim Wechsel Krank → Aktiv festgehalten
          if (e.art !== "aktiv" || typeof e.krank !== "object" || Array.isArray(e.krank)) return "Status: Krankheit nur bei «Aktiv» mit von und bis";
          if (!istDatum(e.krank.von) || !istDatum(e.krank.bis)) return "Status: Krankheit von und bis als Datum";
          if (e.krank.bis < e.krank.von || (T(e.krank.bis) - T(e.krank.von)) / 864e5 > 120) return "Status: Krankheit bis nicht vor von, höchstens 120 Tage";
          if (e.krank.grund != null && !["krank", "verletzt", "pause"].includes(e.krank.grund)) return "Status: Grund Krank, Verletzt oder Pause";   // V9.99.77 pause-rueckkehr-1.0
        }
        return null;
      case "pe-garmin":                                                    // V9.6 garmin-auto-1.0
        if (!V75.GARMIN.modi.includes(e.modus)) return "Automatisch senden: aus, nur Tage mit Häkchen oder alle Tage";
        if (e.ab != null && !V75.garminAbOk(e.ab)) return "Senden ab: 20:00–23:30 in 15-min-Schritten";
        return null;
      case "pe-lang":                                                      // verfuegbarkeit-1.1: bevorzugte Tage für lange Einheiten
        for (const k of ["rad", "lauf"]) if (e[k] != null && !tageOk(e[k])) return "Tage für lange Einheiten 1–7, jeder einmal";
        return null;
      case "pe-basis-schwimm": case "pe-basis-rad": case "pe-basis-lauf":
        return e.wert == null || (Number.isInteger(e.wert) && e.wert >= 0 && e.wert <= V75.FIT_MAX) ? null : "Basis-Fitness 0–200 als ganze Zahl";
      case "pe-steigerung":
        return Number.isInteger(e.wert) && e.wert >= V75.STEIGERUNG.min && e.wert <= V75.STEIGERUNG.max && e.wert % V75.STEIGERUNG.schritt === 0 ? null : "Steigerung 50–150 % in 5er-Schritten";
      case "pe-indoor-rad": case "pe-indoor-lauf":
        if (e.von == null && e.bis == null) return null;
        if (!istDatum(e.von) || !istDatum(e.bis)) return "Indoor-Phase: von und bis als Datum";
        if (e.bis < e.von) return "Indoor-Phase: «bis» liegt vor «von»";
        if ((T(e.bis) - T(e.von)) / 864e5 + 1 > V75.INDOOR_MAX_TAGE) return "Indoor-Phase höchstens ein Jahr";
        return null;
      case "pe-lager": {                                                   // V9.90.0 trainingslager-1.0 (gleiche Regeln wie tools/merge_daily.py planeinstellung_pruefen)
        if (e.liste !== undefined) {                                       // V9.92.0 trainingslager-1.1: Liste
          if (!Array.isArray(e.liste) || e.liste.length > V75.LAGER.max) return "Trainingslager: Liste mit höchstens 6 Einträgen";
          for (const l of e.liste) {
            if (!l || typeof l !== "object" || l.liste !== undefined || l.von == null || l.bis == null) return "Trainingslager: von und bis als Datum";
            const f = V75.pruefen({ id: "pe-lager", von: l.von, bis: l.bis, umfang: l.umfang }); if (f) return f;
          }
          const S = e.liste.slice().sort((a, b) => a.von.localeCompare(b.von));
          for (let i = 1; i < S.length; i++) if (S[i].von <= S[i - 1].bis) return "Trainingslager dürfen sich nicht überschneiden";
          return null;
        }
        if (e.von == null && e.bis == null) return null;
        if (!istDatum(e.von) || !istDatum(e.bis)) return "Trainingslager: von und bis als Datum";
        if (e.bis < e.von) return "Trainingslager: «bis» liegt vor «von»";
        const n = (T(e.bis) - T(e.von)) / 864e5 + 1;
        if (n < V75.LAGER.min_tage) return "Trainingslager mindestens 3 Tage";
        if (n > V75.LAGER.max_tage) return "Trainingslager höchstens 28 Tage";
        const u = V75.LAGER.umfang;
        if (e.umfang != null && !(Number.isInteger(e.umfang) && e.umfang >= u.min && e.umfang <= u.max && e.umfang % u.schritt === 0)) return "Umfang 110–160 % in 5er-Schritten";
        return null;
      }
      case "pe-urlaub": {                                                  // V9.99.21 urlaub-1.0 (gleiche Regeln wie tools/merge_daily.py planeinstellung_pruefen)
        if (!Array.isArray(e.liste) || e.liste.length > V75.URLAUB.max) return "Urlaub: Liste mit höchstens 12 Einträgen";
        for (const u of e.liste) {
          if (!u || typeof u !== "object" || !istDatum(u.von) || !istDatum(u.bis)) return "Urlaub: von und bis als Datum";
          if (u.bis < u.von) return "Urlaub: «bis» liegt vor «von»";
          if ((T(u.bis) - T(u.von)) / 864e5 + 1 > V75.URLAUB.max_tage) return "Urlaub höchstens 60 Tage";
          if (u.notiz != null && !(typeof u.notiz === "string" && u.notiz.length <= V75.URLAUB.notiz)) return "Notiz höchstens 200 Zeichen";
        }
        const S = e.liste.slice().sort((a, b) => a.von.localeCompare(b.von));
        for (let i = 1; i < S.length; i++) if (S[i].von <= S[i - 1].bis) return "Urlaub darf sich nicht überschneiden";
        return null;
      }
      case "pe-rennen": {                                                  // V9.90.2 rennen-1.0 (gleiche Regeln wie tools/merge_daily.py planeinstellung_pruefen)
        if (!Array.isArray(e.liste) || e.liste.length > V75.RENNEN.max) return "Rennen: Liste mit höchstens 20 Einträgen";
        const ids = new Set();
        for (const r of e.liste) { const f = V75.rennenPruefen(r); if (f) return f; if (ids.has(r.rid)) return "Rennen: jede Kennung nur einmal"; ids.add(r.rid); }
        return null;
      }
      case "pe-schwimm":
        if (!teilmenge(e.hilfsmittel, V75.HILFSMITTEL)) return "unbekanntes Hilfsmittel";
        if (e.pool != null && e.pool !== 25 && e.pool !== 50) return "Bahnlänge 25 oder 50 m";
        if (!teilmenge(e.stile, V75.STILE)) return "unbekannter Stil";
        if (e.anfaenger != null && typeof e.anfaenger !== "boolean") return "Anfänger-Modus ja oder nein";
        if (e.kurs_bis != null && !istDatum(e.kurs_bis)) return "Schwimmkurs: letzter Kurstag als Datum";       // V7.6.2 kurs-1.0
        if (e.kurs_nur != null && typeof e.kurs_nur !== "boolean") return "Schwimmkurs: nur Schwimmen ja oder nein";
        if (e.kurs_von != null && !istDatum(e.kurs_von)) return "Schwimmkurs: erster Kurstag als Datum";       // V9.99.124 kurs-bloecke-1.0
        if (e.kurs_aus != null && !(Array.isArray(e.kurs_aus) && e.kurs_aus.length <= 30 && e.kurs_aus.every(istDatum) && new Set(e.kurs_aus).size === e.kurs_aus.length)) return "Schwimmkurs: Tage ohne Kurs als Liste von Daten (höchstens 30)";       // V9.99.153 kurs-ausfall-1.0
        if (e.kurs_gefragt != null && !istDatum(e.kurs_gefragt)) return "Schwimmkurs: Datum der Rückfrage";
        if (e.kurs_von != null && e.kurs_bis != null && e.kurs_von > e.kurs_bis) return "Schwimmkurs: der erste Kurstag liegt nach dem letzten";
        if (e.neo_s != null && !(typeof e.neo_s === "number" && Number.isFinite(e.neo_s) && e.neo_s >= 50 && e.neo_s <= 300)) return "Tempo im Neopren: Sekunden pro 100 m zwischen 50 (0:50) und 300 (5:00)";       // V9.99.124 neopren-tempo-1.0
        return null;
      case "pe-verpflegung": {                                             // V8.1.1 verpflegung-1.0 (gleiche Regeln wie tools/verpflegung.py einstellung_pruefen)
        const ids = (L) => L == null || (Array.isArray(L) && L.length <= 60 && new Set(L).size === L.length && L.every((i) => typeof i === "string" && /^[A-Za-z0-9_.:-]{1,64}$/.test(i)));
        for (const k of ["unterwegs", "davor", "danach", "fruktose"]) if (!ids(e[k])) return "Produkte: Liste bekannter Einträge ohne Doppel";
        if (e.max_g_h != null && !(Number.isInteger(e.max_g_h) && e.max_g_h >= 30 && e.max_g_h <= 120 && e.max_g_h % 10 === 0)) return "höchstens 30–120 g pro Stunde in 10er-Schritten";
        return null;
      }
      default: return "unbekannte Einstellung";
    }
  };
  /** Neuer Eintrag (für «Direkt speichern»). felder je ID wie in V75.pruefen. alt = bisher neueste Fassung derselben ID (V75.aktuell): bei Gruppen, die ab der
   *  nächsten Woche gelten, kommt die Fassung mit, die in der Woche des Speicherns gilt – alt selbst, wenn es vor dem Montag dieser Woche gespeichert wurde,
   *  sonst das, was alt schon mittrug. */
  /* ---------------- Rennen (rennen-1.0) ---------------- */
  const zahlIn = (x, g) => typeof x === "number" && isFinite(x) && x >= g[0] && x <= g[1];
  const optIn = (x, g) => x == null || zahlIn(x, g);
  /** Ein Eintrag der Rennliste: { rid, name, short, date, prio, sport, … } oder { rid: «c-<Datum>», weg: true } (Rennen aus den Daten ausblenden). → Fehlertext oder null. */
  V75.rennenPruefen = function (r) {
    const G = V75.RENNEN.grenzen;
    if (!r || typeof r !== "object" || Array.isArray(r)) return "Rennen: kein Eintrag";
    if (typeof r.rid !== "string" || !/^[a-z0-9-]{1,40}$/.test(r.rid)) return "Rennen: Kennung fehlt";
    if (r.weg === true) return /^c-\d{4}-\d{2}-\d{2}$/.test(r.rid) ? null : "Rennen: ausblenden nur für Rennen aus den Daten";
    if (typeof r.name !== "string" || r.name.trim().length < G.name[0] || r.name.length > G.name[1]) return "Rennen: Name 1–60 Zeichen";
    if (typeof r.short !== "string" || r.short.trim().length < G.short[0] || r.short.length > G.short[1]) return "Rennen: Kurzname 1–20 Zeichen";
    if (!istDatum(r.date)) return "Rennen: Datum fehlt";
    if (!V75.RENNEN.prios.includes(r.prio)) return "Rennen: Priorität A, B oder C";
    if (!V75.RENNEN.sportarten.includes(r.sport)) return "Rennen: Sportart wählen";
    if (r.ziel_s != null && !(Number.isInteger(r.ziel_s) && zahlIn(r.ziel_s, G.ziel_s))) return "Rennen: Zielzeit zwischen 1 min und 7 Tagen";
    switch (r.sport) {
      case "triathlon":
        if (r.klasse != null && !(r.klasse === "eigen" || V75.RENNEN.klassen[r.klasse])) return "Rennen: Klasse unbekannt";
        if (!zahlIn(r.schwimm_m, G.schwimm_m)) return "Rennen: Schwimmstrecke in m (50–100000)";
        if (!zahlIn(r.rad_km, G.rad_km)) return "Rennen: Radstrecke in km (1–1000)";
        if (!zahlIn(r.lauf_km, G.lauf_km)) return "Rennen: Laufstrecke in km (0,5–300)";
        if (!optIn(r.rad_hm, G.hm) || !optIn(r.lauf_hm, G.hm)) return "Rennen: Höhenmeter 0–20000";
        return null;
      case "schwimm":
        return zahlIn(r.schwimm_m, G.schwimm_m) ? null : "Rennen: Schwimmstrecke in m (50–100000)";
      case "ski":
        if (!zahlIn(r.hm, G.ski_hm)) return "Rennen: Aufstieg in Hm (50–20000)";
        return optIn(r.km, G.ski_km) ? null : "Rennen: Strecke in km (0,5–200)";
      default:
        if (!zahlIn(r.km, G.km)) return "Rennen: Strecke in km (0,5–1000)";
        return optIn(r.hm, G.hm) ? null : "Rennen: Höhenmeter 0–20000";
    }
  };
  V75.rennenId = (r) => "c-" + String(r && r.date);
  /** Rennen aus den Daten (base: config.races) und die der Seite (liste: Einträge von pe-rennen) zusammen: gleiche Kennung ersetzt das Rennen aus den Daten, «weg» blendet es aus.
   *  → nach Datum sortiert; jedes Rennen hat mindestens { rid, name, short, date, prio }, die Herkunft steht in quelle («daten» oder «seite»). Ungültige Einträge zählen nicht. */
  V75.rennenAlle = function (base, liste) {
    const out = new Map();
    for (const r of Array.isArray(base) ? base : []) if (r && istDatum(r.date)) { const id = V75.rennenId(r); out.set(id, Object.assign({}, r, { rid: id, quelle: "daten" })); }
    for (const r of Array.isArray(liste) ? liste : []) {
      if (V75.rennenPruefen(r)) continue;
      if (r.weg === true) { out.delete(r.rid); continue; }
      const alt = out.get(r.rid), x = Object.assign({}, alt || {}, r, { quelle: "seite" });
      if (alt) delete x.weg;
      out.set(r.rid, x);
    }
    return [...out.values()].sort((a, b) => a.date.localeCompare(b.date) || a.rid.localeCompare(b.rid));
  };
  const zeitText = (s) => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = Math.round(s % 60); return `${h}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}`; };
  const minSek = (s) => { const m = Math.floor(s / 60), x = Math.round(s % 60); return x === 60 ? `${m + 1}:00` : `${m}:${String(x).padStart(2, "0")}`; };
  const komma = (x, n) => (Math.round(x * Math.pow(10, n)) / Math.pow(10, n)).toString().replace(".", ",");
  /** Strecken und Zielwerte eines Rennens für die Anzeige: { etappen: [{ sport, text }], zeit, tempo: [Text] }. Rechnet nur, was eingegeben ist (nie geraten); Triathlon: Gesamtzeit ohne
   *  Aufteilung, weil sie vom Rennen abhängt. */
  V75.rennenKennzahlen = function (r) {
    const o = { etappen: [], zeit: null, tempo: [] };
    if (!r || !r.sport) return o;
    const hm = (x) => (x != null && x > 0 ? ` · ↑ ${Math.round(x)} Hm` : "");
    const z = Number.isInteger(r.ziel_s) && r.ziel_s > 0 ? r.ziel_s : null;
    if (z) o.zeit = zeitText(z);
    if (r.sport === "triathlon") {
      o.etappen = [{ sport: "schwimm", text: `${komma(r.schwimm_m, 0)} m` }, { sport: "rad", text: `${komma(r.rad_km, 1)} km${hm(r.rad_hm)}` }, { sport: "lauf", text: `${komma(r.lauf_km, 1)} km${hm(r.lauf_hm)}` }];
      if (z) o.tempo.push("Ziel " + zeitText(z) + " gesamt");
    } else if (r.sport === "schwimm") {
      o.etappen = [{ sport: "schwimm", text: `${komma(r.schwimm_m, 0)} m` }];
      if (z) o.tempo.push(`${minSek(z / (r.schwimm_m / 100))} min/100 m`);
    } else if (r.sport === "ski") {
      o.etappen = [{ sport: "ski", text: `↑ ${Math.round(r.hm)} Hm${r.km != null ? ` · ${komma(r.km, 1)} km` : ""}` }];
      if (z) o.tempo.push(`${Math.round(r.hm / (z / 3600))} Hm/h Aufstieg`);
    } else {
      const sp = r.sport === "mtb" ? "rad" : r.sport === "trail" ? "lauf" : r.sport;
      o.etappen = [{ sport: sp, text: `${komma(r.km, 1)} km${hm(r.hm)}` }];
      if (z && (r.sport === "rad" || r.sport === "mtb")) o.tempo.push(`${komma(r.km / (z / 3600), 1)} km/h`);
      else if (z) { o.tempo.push(`${minSek(z / r.km)} min/km`); if (r.sport === "trail" && r.hm > 0) o.tempo.push(`${Math.round(r.hm / r.km)} Hm je km`); }
    }
    return o;
  };
  V75.eintrag = (id, felder, jetzt, alt) => {
    const x = Object.assign({ id, v: V75.VERSIONS.einstellungen }, felder || {}, { geaendert: jetzt || new Date().toISOString() });
    delete x.vorher;
    if (START_IDS.includes(id) && alt && alt.id === id && typeof alt.geaendert === "string") {
      const mo = montagVon(x.geaendert.slice(0, 10));
      const v = alt.geaendert.slice(0, 10) < mo ? Object.assign({}, alt) : alt.vorher ? Object.assign({}, alt.vorher) : null;
      if (v) { delete v.id; delete v.vorher; x.vorher = v; }
    }
    return x;
  };
  /** Neueste gültige Fassung einer ID aus den Daten und den Eingaben dieses Geräts (oder null). */
  V75.aktuell = function (daten, geraet, id) {
    let best = null;
    for (const L of [daten || [], geraet || []]) for (const x of L) {
      if (!x || x.id !== id || V75.pruefen(x)) continue;
      if (!best || String(x.geaendert || "") >= String(best.geaendert || "")) best = x;
    }
    return best;
  };
  /** Einstellungen aus den Daten (plan_einstellungen) und den noch nicht eingespielten Eingaben dieses Geräts; je ID gilt die neuere Fassung.
   *  opt.bis (Montag, für nachgerechnete vergangene Wochen wie V64.stand): nur Einträge, die vor diesem Tag gespeichert wurden.
   *  opt.startBis (Montag der geplanten Woche, basis-1.1): Start und eigene Basis-Fitness nur, wenn vor diesem Tag gespeichert – sie gelten ab der Woche
   *  nach dem Speichern. opt.montag: Montag der geplanten Woche für den Standard-Start (vor START_AB wie bisher «aufteilung»). */
  V75.einstellungen = function (daten, geraet, opt) {
    opt = opt || {};
    const E = V75.standard(), M = new Map(), vor = (x, tag) => !!(x.geaendert && String(x.geaendert).slice(0, 10) < tag);
    if (opt.montag && opt.montag < V75.START_AB) E.start = "aufteilung";
    // zu neu für die Woche → die Fassung, die der Eintrag als vorher mitträgt, wenn sie früh genug gespeichert war (V7.6), sonst nichts
    const frueher = (x, tag) => (vor(x, tag) ? x : x.vorher && vor(x.vorher, tag) ? Object.assign({}, x.vorher, { id: x.id }) : null);
    for (const L of [daten || [], geraet || []]) for (const x0 of L) {
      if (!x0 || V75.pruefen(x0)) continue;
      let x = x0;
      if (opt.bis) x = frueher(x, opt.bis);
      if (x && opt.startBis && START_IDS.includes(x.id)) x = frueher(x, opt.startBis);
      if (!x) continue;
      const alt = M.get(x.id); if (!alt || String(x.geaendert || "") >= String(alt.geaendert || "")) M.set(x.id, x);
    }
    for (const [id, x] of M) {
      if (id === "pe-start") E.start = x.art;
      else if (id === "pe-sportart") E.sportart = x.art;
      else if (id === "pe-status") { E.status = x.art !== "aktiv" ? Object.assign({ art: x.art, ab: x.ab }, x.art === "verletzt" && Array.isArray(x.sport) && x.sport.length ? { sport: x.sport.slice() } : null) : null; E.krank = x.art === "aktiv" && x.krank ? Object.assign({ von: x.krank.von, bis: x.krank.bis }, x.krank.grund === "verletzt" || x.krank.grund === "pause" ? { grund: x.krank.grund } : null) : null; }
      else if (id === "pe-garmin") E.garmin = { modus: x.modus, ab: x.ab || V75.GARMIN.standard.ab };
      else if (id.startsWith("pe-basis-")) E.basis[id.slice(9)] = isNum(x.wert) ? x.wert : null;
      else if (id === "pe-steigerung") E.steigerung = x.wert;
      else if (id === "pe-indoor-rad" || id === "pe-indoor-lauf") E.indoor[id === "pe-indoor-rad" ? "rad" : "lauf"] = x.von && x.bis ? { von: x.von, bis: x.bis } : null;
      else if (id === "pe-rennen") E.rennen = x.liste.map((r) => Object.assign({}, r));
      else if (id === "pe-lager") { const L = V75.lagerListe(x); E.lager = L.length ? L : null; }
      else if (id === "pe-urlaub") { const L = V75.urlaubListe(x); E.urlaub = L.length ? L : null; }
      else if (id === "pe-schwimm") E.schwimm = { hilfsmittel: x.hilfsmittel.slice(), pool: x.pool === 25 || x.pool === 50 ? x.pool : null, stile: x.stile.slice(), anfaenger: x.anfaenger === true,
        kurs_bis: istDatum(x.kurs_bis) ? x.kurs_bis : null, kurs_nur: x.kurs_nur === true, kurs_von: istDatum(x.kurs_von) ? x.kurs_von : null, kurs_gefragt: istDatum(x.kurs_gefragt) ? x.kurs_gefragt : null, kurs_aus: Array.isArray(x.kurs_aus) ? x.kurs_aus.filter(istDatum).sort() : [], neo_s: typeof x.neo_s === "number" && Number.isFinite(x.neo_s) && x.neo_s >= 50 && x.neo_s <= 300 ? Math.round(x.neo_s) : null };
      else if (id === "pe-kraft") E.kraft = { aktiv: x.aktiv, modus: x.modus || "fest", tage: tageOk(x.tage) && x.tage.length ? x.tage.slice().sort() : [1, 2, 3, 4, 5, 6, 7],
        wt: x.wt == null ? null : x.wt, uhrzeit: x.uhrzeit || null, dauer: x.dauer || V75.KRAFT.dauer, notiz: x.notiz || null };
      else if (id === "pe-lang") E.lang = { rad: tageOk(x.rad) ? x.rad.slice().sort() : [], lauf: tageOk(x.lauf) ? x.lauf.slice().sort() : [] };
      else if (KRAFT_WOCHE.test(id)) { const mo = KRAFT_WOCHE.exec(id)[1]; if (x.entfernt !== true) E.kraftWochen[mo] = { aus: x.aus === true, tag: x.tag || null, uhrzeit: x.uhrzeit || null }; }
      E.stand[id] = x.geaendert || null;
    }
    return E;
  };

  /* ---------------- Basis je Sportart (basis-1.1) ---------------- */
  /** Start des Plans je Sportart. vg = AN.saisonVorgaben(...) ({ jetzt }), E = V75.einstellungen(...), A = Aufteilung, D = V75.basisDaten(...) am Montag.
   *  Start «fitness»: je Sportart 7 × Fitness (eigene oder berechnete) ÷ Last pro Stunde, höchstens 30 h; ohne Fitness oder Last pro Stunde «jetzt» × Anteil.
   *  Start «aufteilung» (oder ohne D): «jetzt» × 20/50/30 wie bis V7.5.1.
   *  → { schwimm: { h, anteil, fitness, fitness_ber, eigen, tl_h, quelle }, rad, lauf, summe, jetzt, quelle, stand } */
  V75.basis = function (vg, E, A, D) {
    A = A || aufteilung(); E = E || V75.standard();
    const jetzt = vg && isNum(vg.jetzt) ? vg.jetzt : 8, modus = E.start === "fitness" && D ? "fitness" : "aufteilung";
    const out = { summe: 0, jetzt, quelle: modus, stand: D ? D.stand : null };
    for (const s of SPORT) {
      const d = D && D[s] ? D[s] : {}, ber = isNum(d.fitness) ? d.fitness : null, eigen = E.basis && isNum(E.basis[s]) ? E.basis[s] : null;
      const fit = eigen != null ? eigen : ber, tlh = isNum(d.tl_h) && d.tl_h > 0 ? d.tl_h : null;
      const mitFit = modus === "fitness" && fit != null && tlh != null;
      const h = !(A[s] > 0) ? 0 : mitFit ? Math.min(V75.BASIS_MAX, (7 * fit) / tlh) : jetzt * A[s];   // sportart-1.0: ohne Anteil nicht im Plan
      out[s] = { h, anteil: A[s], fitness: fit, fitness_ber: ber, eigen, tl_h: tlh, quelle: mitFit ? "fitness" : "aufteilung" };
      out.summe += h;
    }
    out.summe = Math.round(out.summe * 100) / 100;
    return out;
  };
  /** Grundlagen der Basis am Montag «montag»: Fitness je Sportart bis zum Sonntag davor (V75.fitness) und Last pro Stunde der 8 abgeschlossenen
   *  Wochen davor (Last ÷ Bewegungszeit mv bzw. dur wie saison-1.2); mit weniger als einer Stunde der Sportart die 52 Wochen davor.
   *  → { schwimm: { fitness, tl_h, h, wochen }, rad, lauf, stand: montag } */
  V75.basisDaten = function (acts, montag, last, opt) {
    last = last || ((a) => (isNum(a.tss) ? a.tss : 0));
    // basis-1.2: liegen die letzten Garmin-Daten vor dem Sonntag (Nacht-Update ausgefallen, Uhr nicht synchronisiert), gilt die Fitness vom letzten
    // Tag mit Daten – die Tage danach sind unbekannt, nicht trainingsfrei (sonst plante die nächste Woche weniger)
    const db = opt && typeof opt.datenBis === "string" ? opt.datenBis : null, luecke = !!db && db < add(montag, -1);
    const F = V75.fitness(acts, luecke ? add(db, 1) : montag, last), out = { stand: montag };
    if (luecke) out.luecke = { von: add(db, 1), bis: add(montag, -1), fitness_bis: db };
    const fenster = (tage) => {
      const von = add(montag, -tage), r = { schwimm: { tl: 0, h: 0 }, rad: { tl: 0, h: 0 }, lauf: { tl: 0, h: 0 } };
      for (const a of acts || []) {
        if (!a || !r[a.sport] || !a.date || a.date < von || a.date >= montag) continue;
        const h = (a.mv || a.dur || 0) / 3600; if (!(h > 0)) continue;
        r[a.sport].tl += last(a) || 0; r[a.sport].h += h;
      }
      return r;
    };
    const w8 = fenster(56); let w52 = null;
    for (const s of SPORT) {
      let q = w8[s], wochen = 8;
      if (q.h < 1) { w52 = w52 || fenster(364); q = w52[s]; wochen = 52; }
      out[s] = { fitness: F[s], tl_h: q.h >= 1 && q.tl > 0 ? Math.round((q.tl / q.h) * 10) / 10 : null, h: Math.round(q.h * 10) / 10, wochen };
    }
    return out;
  };
  /** basis-1.2: letzter Tag mit Garmin-Daten. Mit Protokoll der Nacht-Updates (fit_log) gilt der spätere von letzter Aktivität und letzter Nacht (das
   *  Nacht-Update holt die Einheiten des Tages); ohne Protokoll der spätere von letzter Aktivität und letzten Morgenwerten (HRV, Ruhepuls, Schlaf). */
  V75.datenBis = function (D) {
    const m = (a, b) => (!a ? b : !b ? a : a > b ? a : b);
    let akt = null, tag = null, nacht = null;
    for (const a of (D && D.activities) || []) if (a && a.date) akt = m(akt, a.date);
    for (const d of (D && D.days) || []) if (d && d.date && ((isNum(d.hrv) && d.hrv > 0) || (isNum(d.rhr) && d.rhr > 20) || (isNum(d.sleepH) && d.sleepH > 0))) tag = m(tag, d.date);
    for (const x of (D && D.fit_log) || []) if (x && typeof x.nacht === "string") nacht = m(nacht, x.nacht);
    return nacht ? m(akt, nacht) : m(akt, tag);
  };
  /** Fitness je Sportart (wie pmc-2.0: x += (Last − x)/42 je Kalendertag, Tage ohne Training mit 0) am Ende des Vortags von «heute».
   *  last(a) = Last einer Aktivität (Standard a.tss, so wie die Seite sie nach config.load_model rechnet). Ohne Einheit der Sportart: null. */
  V75.fitness = function (acts, heute, last) {
    last = last || ((a) => (isNum(a.tss) ? a.tss : 0));
    const L = { schwimm: new Map(), rad: new Map(), lauf: new Map() }; let erste = null;
    for (const a of acts || []) {
      if (!a || !a.date || a.date >= heute) continue;
      const tour = !L[a.sport] && FKK().istTour && FKK().istTour(a), sp = tour ? "rad" : a.sport; if (!L[sp]) continue;      // touren-zaehlen-1.0 (V9.99.145): ohne sie plante die Seite nach einem Skitour-Wochenende weniger
      L[sp].set(a.date, (L[sp].get(a.date) || 0) + (last(a) || (tour ? FKK().tourLast(a) : 0)));
      if (!erste || a.date < erste) erste = a.date;
    }
    const out = { schwimm: null, rad: null, lauf: null, bis: heute ? add(heute, -1) : null };
    if (!erste) return out;
    const tage = Math.round((T(heute) - T(erste)) / 864e5), x = { schwimm: 0, rad: 0, lauf: 0 };
    for (let i = 0, d = erste; i < tage; i++, d = add(d, 1)) for (const s of SPORT) x[s] = FKK().pmcSchritt(x[s], L[s].get(d) || 0, FKK().PMC.tau_fitness);         // fitness-kern-1.0
    for (const s of SPORT) if (L[s].size) out[s] = Math.round(x[s] * 10) / 10;
    return out;
  };

  /** nach-grosser-woche-1.0 (V9.99.145, Silas 23.12.2026: «hat es Einfluss auf die folgenden Wochen?»): war die Woche vor «montag» deutlich grösser als deine vier Wochen davor (ab 1,3 × Ø TL), hebt sie die Fitness und
   *  damit das Wochenziel – sinnvoll, aber nicht gleich in der Woche danach. → { tl, schnitt } oder null. Faktor und Mindestwert sind eigene Festlegungen. */
  V75.GROSSE_WOCHE = { faktor: 1.3, mind: 150 };
  V75.grosseVorwoche = function (acts, montag) {
    const F = FKK(), w = [0, 0, 0, 0, 0];
    for (const a of acts || []) { if (!a || !a.date || a.date >= montag || a.date < add(montag, -35) || (F.zaehltSport && !F.zaehltSport(a))) continue; w[Math.floor((T(montag) - 1 - T(a.date)) / 6048e5)] += isNum(a.tss) ? a.tss : 0; }
    const schnitt = (w[1] + w[2] + w[3] + w[4]) / 4;
    return schnitt >= V75.GROSSE_WOCHE.mind && w[0] >= V75.GROSSE_WOCHE.faktor * schnitt ? { tl: Math.round(w[0]), schnitt: Math.round(schnitt) } : null;
  };

  /** zu-viel-1.0 (V9.99.147, Silas 23.12.2026: «wenn ich in einer Woche übertreibe, wird dann die Woche darauf eine Ruhewoche?»): abgestufte Antwort auf eine Woche weit über dem Üblichen. Vorher plante die Seite nach der
   *  doppelten Last dasselbe wie nach 1,3-facher. Üblich = Ø TL der vier oder der acht Wochen davor, das Grössere (nach Ferien oder Krankheit drückt eine schwache Woche den Schnitt sonst zu tief).
   *  o.soll = geplante Stunden dieser Woche: war so viel vorgesehen (Last unter dem 1,2-Fachen des Plans), folgt nichts.
   *  → { tl, schnitt, faktor, zwei, stufe: "leichter" (ab 1,5-fach, oder zwei Wochen zusammen ab 1,4-fach) | "erholung" (ab 2-fach, oder zwei Wochen zusammen ab 1,8-fach) | null } oder null (zu wenig Daten).
   *  Alle Grenzen sind eigene Festlegungen; belegt ist nur, dass die Erholung nach deutlich zu viel Training Tage bis Wochen braucht (Meeusen 2013). */
  /** zu-viel-1.1 (V9.99.149, an den eigenen Wochen geprüft): Eine genaue Grenze lässt sich daraus nicht ablesen; die Zwei-Wochen-Regel griff schon in gewöhnlichen Aufbauwochen.
   *  Darum Erholungswoche erst ab dem Doppelten und zwei Wochen erst ab dem 1,4- bzw. 1,8-Fachen. Zeigt der Körper trotzdem Belastung, reagiert die Ampel. */
  V75.UEBERLAST = { leichter: 1.5, erholung: 2, zwei: 1.4, zwei_erholung: 1.8, zwei_je: 1.2, plan: 1.2, fehlend: 1, leicht: 0.85, anteil: 0.8, mind: 150 };
  V75.ueberlast = function (acts, montag, o) {
    const F = FKK(), U = V75.UEBERLAST, w = Array(9).fill(0), h = Array(9).fill(0);
    for (const a of acts || []) { if (!a || !a.date || a.date >= montag || a.date < add(montag, -63) || (F.zaehltSport && !F.zaehltSport(a))) continue; const k = Math.floor((T(montag) - 1 - T(a.date)) / 6048e5); w[k] += isNum(a.tss) ? a.tss : 0; h[k] += (isNum(a.mv) ? a.mv : isNum(a.dur) ? a.dur : 0) / 3600; }
    const mittel = (L, a, b) => L.slice(a, b + 1).reduce((n, x) => n + x, 0) / (b - a + 1), schnitt = Math.max(mittel(w, 1, 4), mittel(w, 1, 8)); if (!(schnitt >= U.mind)) return null;
    const davor = Math.max(mittel(w, 2, 5), mittel(w, 2, 8)), faktor = w[0] / schnitt, beide = davor >= U.mind && w[0] >= U.zwei_je * davor && w[1] >= U.zwei_je * davor ? (w[0] + w[1]) / 2 / davor : 0;
    const hs = mittel(h, 1, 8), soll = o && isNum(o.soll) && hs > 0 ? o.soll * (mittel(w, 1, 8) / hs) : null, geplant = soll != null && w[0] < U.plan * soll;
    const stufe = geplant ? null : faktor >= U.erholung || beide >= U.zwei_erholung ? "erholung" : faktor >= U.leichter || beide >= U.zwei ? "leichter" : null;
    return { tl: Math.round(w[0]), schnitt: Math.round(schnitt), faktor: Math.round(faktor * 100) / 100, zwei: !!stufe && !(faktor >= (stufe === "erholung" ? U.erholung : U.leichter)), stufe };
  };

  /* ---------------- Steigerung (steigerung-1.0) ---------------- */
  const summe = (o) => o.schwimm + o.rad + o.lauf;
  /** W = AN.saison(…).wochen (Woche 0 = laufende), basis = V75.basis(...), spitze = Stunden der Spitzenwoche (saison-1.2), st = Regler in %, A = Aufteilung.
   *  → je Woche { woche, phase, erholung, schwimm, rad, lauf (Stunden), summe (auf halbe Stunden), aufteilung (Anteile), roh: {schwimm, rad, lauf, summe}
   *  (vor Erholung und B-Rennen), gedeckelt (10 %-Grenze gegriffen) } */
  /** V9.92.0 trainingslager-1.1: die gültigen Lager nach Beginn sortiert – aus der Liste, aus der alten Einzelform { von, bis, umfang } oder aus einem Array. */
  V75.lagerListe = function (x) {
    const L = Array.isArray(x) ? x : x && Array.isArray(x.liste) ? x.liste : x ? [x] : [];
    return L.filter((l) => l && istDatum(l.von) && istDatum(l.bis) && !V75.pruefen({ id: "pe-lager", von: l.von, bis: l.bis, umfang: l.umfang }))
      .map((l) => ({ von: l.von, bis: l.bis, umfang: Number.isInteger(l.umfang) ? l.umfang : V75.LAGER.umfang.standard })).sort((a, b) => a.von.localeCompare(b.von));
  };
  /** V9.99.21 urlaub-1.0: die gültigen Urlaube nach Beginn sortiert { von, bis, notiz } – aus der Liste des Eintrags oder aus einem Array. */
  V75.urlaubListe = function (x) {
    const L = Array.isArray(x) ? x : x && Array.isArray(x.liste) ? x.liste : [];
    return L.filter((u) => u && istDatum(u.von) && istDatum(u.bis) && u.bis >= u.von)
      .map((u) => ({ von: u.von, bis: u.bis, notiz: typeof u.notiz === "string" && u.notiz.trim() ? u.notiz.trim().slice(0, V75.URLAUB.notiz) : null })).sort((a, b) => a.von.localeCompare(b.von));
  };
  /** V9.90.0 trainingslager-1.0: die Wochen der Saison (W = [{ woche (Montag), phase, erholung }]) mit den Trainingslagern L (ein Lager oder eine Liste, siehe lagerListe).
   *  → { wochen (neue Liste: Erholung im Lager entfällt, nach dem Lager Erholungswoche, keine zwei Erholungswochen hintereinander), info: Map Montag → { art: «lager»|«nach», faktor, tage, nr } }
   *  Ohne gültiges Lager: { wochen: W, info: leer }. Taper-, B-Rennen- und Rennwochen bekommen nie einen Zuschlag (Rennen gehen vor). */
  V75.lagerWochen = function (W, L) {
    const info = new Map(), liste = Array.isArray(W) ? W : [], camps = V75.lagerListe(L);
    if (!camps.length) return { wochen: liste, info };
    const montag = (iso) => add(iso, 1 - wtNr(iso)), nach = [];
    const rennwoche = (w) => w.phase === "Taper" || String(w.phase || "").startsWith("B-Rennen");
    for (const c of camps) {
      const nTage = Math.round((T(c.bis) - T(c.von)) / 864e5) + 1, F = c.umfang / 100, mo1 = montag(c.von), mo2 = montag(c.bis);
      let nr = 0;
      for (let mo = mo1; mo <= mo2; mo = add(mo, 7)) {
        const a = c.von > mo ? c.von : mo, e = add(mo, 6), b = c.bis < e ? c.bis : e, tage = Math.round((T(b) - T(a)) / 864e5) + 1;
        nr += 1;
        let gewicht = 0;                                                     // die ersten 7 Lagertage voll, ab dem 8. Tag nur die Hälfte des Zuschlags
        for (let k = Math.round((T(a) - T(c.von)) / 864e5), n = 0; n < tage; k++, n++) gewicht += k < 7 ? 1 : V75.LAGER.zweite_woche;
        const I = info.get(mo), plus = (F - 1) * gewicht / 7;                // zwei Lager in derselben Woche: Tage und Zuschlag zusammen
        info.set(mo, I ? Object.assign(I, { faktor: I.faktor + plus, tage: I.tage + tage, bis: b }) : { art: "lager", faktor: 1 + plus, tage, nr, von: a, bis: b });
      }
      if (nTage >= V75.LAGER.erholung_ab_tage) nach.push(add(mo2, 7));
    }
    const nachW = nach.filter((mo) => !info.has(mo));                         // folgt gleich das nächste Lager, gibt es dazwischen keine Erholungswoche
    for (const mo of nachW) info.set(mo, { art: "nach", faktor: 1, tage: 0, nr: 0 });
    const wochen = liste.map((w, i) => {
      if (!w || typeof w.woche !== "string") return w;
      const I = info.get(w.woche);
      if (I && I.art === "lager") { const x = Object.assign({}, w, { erholung: false }); if (rennwoche(w)) { I.faktor = 1; I.rennen = true; } return x; }
      if (I && I.art === "nach" && !rennwoche(w)) return Object.assign({}, w, { erholung: true });
      return w;
    });
    // nach der Erholungswoche des Lagers keine zweite Erholungswoche gleich dahinter
    for (const mo of nachW) {
      const iN = wochen.findIndex((w) => w && w.woche === mo);
      if (iN >= 0 && wochen[iN + 1] && wochen[iN + 1].erholung && !rennwoche(wochen[iN + 1])) wochen[iN + 1] = Object.assign({}, wochen[iN + 1], { erholung: false });
    }
    return { wochen, info };
  };
  V75.rampe = function (W, basis, spitze, st, A, lager) {
    const LW = lager ? V75.lagerWochen(W, lager) : null;                      // V9.90.0 trainingslager-1.0
    if (LW) W = LW.wochen;
    A = A || aufteilung();
    st = isNum(st) ? Math.max(V75.STEIGERUNG.min, Math.min(V75.STEIGERUNG.max, st)) : V75.STEIGERUNG.standard;
    const L = W || [], iT = L.findIndex((w) => w && w.phase === "Taper"), N = iT > 0 ? iT : L.length;
    const B = {}, Z = {};
    for (const s of SPORT) { B[s] = basis && basis[s] && isNum(basis[s].h) ? basis[s].h : 0; Z[s] = (isNum(spitze) ? spitze : 0) * A[s]; }
    let vor = null;
    return L.map((w, i) => {
      let roh = {}, gedeckelt = false, fak = 1;
      // V9.99.55 taper-von-ist-1.0 (Plan-Qualität 13.12.2026): der Taper senkt den Umfang der letzten Belastungswoche (Mujika: 40–60 % weniger über zwei Wochen), nicht den einer Spitze, die
      // der Plan nie erreicht hat – bei kurzer Vorlaufzeit (Rennen in 2 bis 8 Wochen, 10-%-Deckel) lag die Taper-Woche vorher bei 90 % der Belastungswoche davor. Wie bisher, wenn die Spitze erreicht ist.
      if (w.phase === "Taper") { const f = i === L.length - 1 ? 0.4 : 0.6; for (const s of SPORT) roh[s] = vor ? Math.min(Z[s], vor[s]) : Z[s]; fak = f; }
      else {
        const anteil = Math.min(1, (st / 100) * i / Math.max(1, N - 1));
        for (const s of SPORT) roh[s] = B[s] + (Z[s] - B[s]) * anteil;
        if (vor) {
          const sv = summe(vor), sz = summe(roh), grenze = sv + Math.max(sv * V75.STEIGERUNG.plus, V75.STEIGERUNG.plus_min_h);
          if (sz > grenze + 1e-9) { const f = (grenze - sv) / (sz - sv); for (const s of SPORT) roh[s] = vor[s] + (roh[s] - vor[s]) * f; gedeckelt = true; }
        }
        vor = roh;
        fak = w.erholung ? 0.65 : String(w.phase || "").startsWith("B-Rennen") ? 0.5 : 1;
      }
      const h = {}; for (const s of SPORT) h[s] = Math.max(0, roh[s] * fak);
      const LI = LW ? LW.info.get(w.woche) || null : null;
      let lagerFaktor = null;
      if (LI && LI.art === "lager" && LI.faktor > 1 && w.phase !== "Taper") {
        const t0 = summe(h), t1 = Math.min(V75.LAGER.max_h, t0 * LI.faktor);
        if (t1 > t0) { for (const s of SPORT) h[s] = t0 > 0 ? h[s] * t1 / t0 : h[s]; lagerFaktor = t0 > 0 ? t1 / t0 : null; }
      }
      const tot = summe(h), anteile = {}; for (const s of SPORT) anteile[s] = tot > 0 ? h[s] / tot : A[s];
      return { woche: w.woche, phase: w.phase, erholung: !!w.erholung, schwimm: h.schwimm, rad: h.rad, lauf: h.lauf, summe: Math.round(tot * 2) / 2, aufteilung: anteile,
        roh: Object.assign({ summe: summe(roh) }, roh), gedeckelt,
        lager: LI ? { art: LI.art, faktor: lagerFaktor || 1, tage: LI.tage, nr: LI.nr, rennen: !!LI.rennen } : null };
    });
  };
  /** Kurzfassung für die Anzeige: ab welcher Woche die Spitze erreicht ist, Ø Zuwachs je Woche bis dahin bzw. bis zum Taper, gegriffene Grenze. */
  V75.verlauf = function (R, spitze) {
    const L = (R || []).filter((r) => r.phase !== "Taper"); if (!L.length) return null;
    const i = L.findIndex((r) => isNum(spitze) && r.roh.summe >= spitze - 1e-6), bis = i >= 0 ? i : L.length - 1;
    const plus = bis > 0 ? (L[bis].roh.summe - L[0].roh.summe) / bis : 0;
    return { spitzeAb: i >= 0 ? L[i].woche : null, spitzeNr: i >= 0 ? i : null, ende: L[L.length - 1].roh.summe, plus_h: plus,
      plus_pct: L[0].roh.summe > 0 ? plus / L[0].roh.summe * 100 : null, gedeckelt: L.filter((r) => r.gedeckelt).length };
  };

  /* ---------------- Indoor-Phase (indoor-phase-1.0) ---------------- */
  V75.indoorAm = (E, sport, datum) => { const p = E && E.indoor && E.indoor[sport]; return !!(p && typeof datum === "string" && datum >= p.von && datum <= p.bis); };
  /** Woche (Mein Plan) mit der Indoor-Phase: Rad- und Laufeinheiten ohne eigene Wahl (drinnen_fest) im Zeitraum gelten als drinnen. Liefert eine neue
   *  Woche (w bleibt unverändert) oder w selbst, wenn nichts zu tun ist. */
  V75.indoorAnwenden = function (w, E) {
    if (!w || !Array.isArray(w.tage) || !E || !E.indoor || !(E.indoor.rad || E.indoor.lauf)) return w;
    let neu = false;
    const tage = w.tage.map((t) => {
      if (!Array.isArray(t.einheiten)) return t;
      let tn = false;
      const L = t.einheiten.map((e) => {
        if (!e || (e.sport !== "rad" && e.sport !== "lauf") || e.drinnen || e.drinnen_fest || e.art === "bibliothek" || !V75.indoorAm(E, e.sport, t.date)) return e;
        tn = true;
        return Object.assign({}, e, { drinnen: true, drinnen_phase: true, titel: /\(drinnen\)$/.test(e.titel || "") ? e.titel : `${e.titel} (drinnen)` });
      });
      if (!tn) return t;
      neu = true;
      return Object.assign({}, t, { einheiten: L });
    });
    return neu ? Object.assign({}, w, { tage, indoor: true }) : w;
  };
  /** Wert für das Feld drinnen beim Speichern (einheit-felder-1.1): nur ausdrücklich, wenn es von der Phase abweicht – sonst entfernt (null). */
  V75.drinnenFeld = (E, sport, datum, drinnen) => { const p = V75.indoorAm(E, sport, datum); return drinnen ? (p ? null : true) : (p ? false : null); };
  /* ---------- V9.99.25 krank-rueckkehr-1.0 (Silas 11.12.2026: «nach der Krankheit mit einer Erholungswoche starten, vielleicht eine zweite für den Test, erst dann wieder Belastung») ----------
   *  Krank testen bringt nichts: Puls, Laktat und Leistung sind nach einer Krankheit verschoben, der Test setzte die Zonen falsch. Je nach Dauer der Krankheit (Tage von «Krank ab»
   *  bis zum Tag vor dem Wechsel auf «Aktiv»):
   *  kurz (1–2 Tage): keine Erholungswoche, die ersten zwei Tage danach kein Test;
   *  mittel (3–6 Tage): eine Rückkehrwoche als Erholungswoche (kehrst du ab Freitag zurück, zählt der Rest der Woche locker dazu und die Woche danach ist die Rückkehrwoche),
   *    Test erst danach;
   *  lang (ab 7 Tagen): Rückkehrwoche, dann eine zweite leichte Woche, in der der Test möglich ist; die Woche danach mit etwas weniger Umfang (Aufbau).
   *  Solange du krank bist, gilt der Test bis in drei Tage als gesperrt (die Rückkehr ist offen). Verpasste Wochen werden nicht nachgeholt. */
  V75.KRANK = { kurz_bis: 2, mittel_bis: 6, test_kurz_tage: 2, vorlauf_tage: 3, aufbau_faktor: 0.85, folge_wochen: 2, folge_faktor: 0.92, pause_mittel_ab: 7, pause_lang_ab: 14,
    sanft: { mittel: [45, 45, 60], lang: [30, 45, 45, 60, 60] } };      // V9.99.139 rueckkehr-sanft-1.0: Minuten an den ersten Tagen nach der Krankheit
  /* V9.99.77 pause-rueckkehr-1.0 (Plan-Qualität, Befund 13.12.2026, Punkt 2): auch nach einer Verletzung oder einer Trainingspause ein sanfter Wiedereinstieg – vorher kam der Plan nach 10 Tagen
   *  Pause fast so lang zurück wie vorher. Gleiche Stufen und gleiche Mechanik wie nach einer Krankheit, nur später: unter 7 Tagen wie bisher (weiter nach Plan), 7–13 Tage = «mittel»
   *  (eine lockere Rückkehrwoche, Test erst danach), ab 14 Tagen = «lang» (zwei lockere Wochen, Test in der zweiten, danach etwas weniger Umfang). Grund: nach rund 1–2 Wochen ohne Training
   *  geht die Belastbarkeit der Sehnen und Muskeln langsamer zurück als die Ausdauer – wer sofort voll einsteigt, riskiert Überlastung (eigene Festlegung; Faustregel der Trainingspraxis). */
  /** E = Einstellungen (status, krank), heute = Datum → null | { aktuell, von, bis, tage, art «kurz»|«mittel»|«lang», rueckkehr, erholung [Montage], aufbau (Montag|null), sperreVon, sperreBis, testAb } */
  V75.krankPlan = function (E, heute) {
    if (!E || !istDatum(heute)) return null;
    const st = E.status && E.status.art === "krank" && istDatum(E.status.ab) ? E.status : null;
    if (st) {
      const tage = Math.max(1, Math.round((T(heute) - T(st.ab)) / 864e5) + 1);
      return { aktuell: true, von: st.ab, bis: null, tage, art: null, rueckkehr: null, erholung: [], aufbau: null, folge: [], sperreVon: st.ab, sperreBis: add(heute, V75.KRANK.vorlauf_tage), testAb: add(heute, V75.KRANK.vorlauf_tage + 1) };
    }
    const z = E.krank;
    if (!z || !istDatum(z.von) || !istDatum(z.bis) || z.bis < z.von) return null;
    const K = V75.KRANK, tage = Math.round((T(z.bis) - T(z.von)) / 864e5) + 1, r = add(z.bis, 1), wd = wtNr(r), grund = z.grund === "verletzt" || z.grund === "pause" ? z.grund : "krank";
    if (grund !== "krank" && tage < K.pause_mittel_ab) return null;           // kurze Pause oder Verletzung: wie bisher (nur der Status, danach weiter nach Plan)
    const mitteBis = grund === "krank" ? K.kurz_bis : K.pause_mittel_ab - 1, langAb = grund === "krank" ? K.mittel_bis : K.pause_lang_ab - 1;
    let art = "kurz", erholung = [], aufbau = null, folge = [], sperreBis = add(r, K.test_kurz_tage - 1);
    if (tage > mitteBis) {
      const w1 = wd <= 4 ? montagVon(r) : add(montagVon(r), 7);               // erste volle Rückkehrwoche (ab Freitag: die Woche danach, der Rest dieser Woche ist locker)
      erholung = wd <= 4 ? [w1] : [montagVon(r), w1];
      sperreBis = add(w1, 6);
      if (tage <= langAb) art = "mittel";
      else { art = "lang"; const w2 = add(w1, 7); erholung.push(w2); aufbau = add(w2, 7); }
      const letzte = erholung[erholung.length - 1];                            // krank-zyklus-1.0: in den zwei Wochen nach der letzten lockeren Woche entfällt eine ohnehin geplante Erholungswoche
      for (let k = 1; k <= K.folge_wochen; k++) folge.push(add(letzte, 7 * k));
    }
    return { aktuell: false, von: z.von, bis: z.bis, tage, art, grund, rueckkehr: r, erholung, aufbau, folge, sperreVon: z.von, sperreBis, testAb: add(sperreBis, 1) };
  };
  /** V9.99.139 rueckkehr-sanft-1.0: nach einer Krankheit von drei oder mehr Tagen steigen die ersten Tage sanft an (Minuten am Tag, eigene Festlegung nach «stufenweise zurück», IOC-Konsens 2022). Vorher
   *  standen am ersten Wochenende nach drei Fiebertagen zwei Einheiten am Tag (90 + 30 min). Nicht nach Verletzung oder Pause. → [{ date, max }] */
  V75.sanftTage = (P) => (P && !P.aktuell && (P.grund || "krank") === "krank" && P.rueckkehr && V75.KRANK.sanft[P.art] ? V75.KRANK.sanft[P.art].map((max, i) => ({ date: add(P.rueckkehr, i), max })) : []);
  /** Was für die Woche mit dem Montag mo gilt: { erholung, aufbau, art, tage, testSperreVon, testSperreBis, testAb, aktuell } oder null. */
  V75.krankWoche = function (P, mo) {
    if (!P) return null;
    const erholung = P.erholung.includes(mo), aufbau = P.aufbau === mo, folge = (P.folge || []).includes(mo), tests = P.sperreBis >= mo && P.sperreVon <= add(mo, 6);
    if (!erholung && !aufbau && !folge && !tests) return null;
    return { erholung, aufbau, folge, art: P.art, grund: P.grund || "krank", tage: P.tage, aktuell: P.aktuell, testSperreVon: P.sperreVon, testSperreBis: tests ? P.sperreBis : null, testAb: P.testAb };
  };
  /** V9.99.28 krank-zyklus-1.0 (Silas am 11.12.2026: «mache das, was trainingstechnisch mehr Sinn macht»): Die Saisonwochen so, wie die Planung sie nach einer Krankheit rechnet –
   *  wie V75.lagerWochen auf der Saisonliste. Rückkehrwochen sind Erholung; eine ohnehin geplante Erholungswoche in den zwei Wochen nach der letzten lockeren Woche entfällt
   *  (nach zwei lockeren Wochen ist nichts abzubauen, der 3:1-Zyklus beginnt mit der Aufbauwoche neu). Wochen mit Rennen, Taper, B-Rennen, Erholung nach einem Rennen und alle
   *  Wochen in `ausser` (Set mit Montagen, zum Beispiel Trainingslager) bleiben. → neue Liste; w.krank = «rueckkehr» | «aufbau» | «folge», w.entfaellt = true, wo eine Erholungswoche wegfiel. */
  V75.krankWochen = function (W, P, ausser) {
    const liste = Array.isArray(W) ? W : [];
    if (!P || P.aktuell || !P.art || P.art === "kurz") return liste;
    const fix = (w) => w.phase === "Taper" || String(w.phase || "").startsWith("B-Rennen") || (Array.isArray(w.rennen) && w.rennen.length > 0) || /^nach /.test(w.grund || "") || !!(ausser && ausser.has(w.woche));
    return liste.map((w) => {
      if (!w || typeof w.woche !== "string" || fix(w)) return w;
      if (P.erholung.includes(w.woche)) return Object.assign({}, w, { erholung: true, krank: "rueckkehr" });
      if ((P.folge || []).includes(w.woche)) return Object.assign({}, w, { krank: P.aufbau === w.woche ? "aufbau" : "folge" }, w.erholung ? { erholung: false, entfaellt: true } : null);
      return w;
    });
  };
  /** Wort für den Grund der Rückkehr (Krankheit, Verletzung, Pause). */
  V75.GRUND_WORT = { krank: "Krankheit", verletzt: "Verletzung", pause: "Pause" };
  /** Ein Satz für die Bestätigung nach dem Wechsel auf «Aktiv». */
  V75.krankText = function (P) {
    if (!P || P.aktuell || !P.art) return "";
    const tg = (iso) => `${+iso.slice(8)}.${+iso.slice(5, 7)}.`, n = P.tage === 1 ? "1 Tag" : `${P.tage} Tagen`, w = V75.GRUND_WORT[P.grund] || "Krankheit";
    if (P.art === "kurz") return `Nach ${n} ${w}: noch kein Test bis ${tg(add(P.testAb, -1))}, sonst weiter nach Plan.`;
    if (P.art === "mittel") return `Nach ${n} ${w}: eine lockere Rückkehrwoche, Test frühestens ab ${tg(P.testAb)}`;
    return `Nach ${n} ${w}: zwei lockere Wochen, der Test in der zweiten (ab ${tg(P.testAb)}), danach die Belastung langsam wieder aufbauen.`;
  };

  return V75;
});
