/* Ironman Notebook V6.6 – Etappe 6 «Kalender und Woche bearbeiten», Rechenlogik ohne DOM (Auftrag docs/auftrag-etappen-6-8.md).
   - eigenplan-1.0: «Mein Plan» = Wochenvorschlag (wochenplan-1.2) mit deinen Änderungen je Tag (plan_woche): Training hinzufügen, Dauer ändern,
     verschieben, entfernen, Tag sperren; Wochenaktionen «Änderungen verwerfen» und «Woche leeren». Vergangene Tage ändern sich nie; gesperrte nur von Hand (sperre-hand-1.0).
   - vorlagen-1.0: Vorlagen für «Training hinzufügen» = die Bausteine der Modelle (V64.BAUSTEINE, eigene Texte) plus Kraft/Athletik und Mobility.
     Dauer in 5-min-Schritten; Schlüsseleinheiten ab ihrer kurzen Fassung, längere Wünsche werden mit lockerem Fahren bzw. Laufen (Z2) ergänzt.
   - tl-plan-1.1 (V8.1): wie 1.0, aber mit den Bezugsgrössen der absolvierten Last (last-2.1: LT2 der Rolle drinnen, sonst Puls ÷ Schwellenpuls), V66.lastBezug.
   - tl-plan-1.0: TL ≈ geplanter Einheiten aus dem aktiven Zonenprofil (eigene Festlegung, Modell): Rad (Leistung ÷ LT2)², Laufen (Tempo ÷
     Tempo an der LT2)², Schwimmen (Tempo ÷ CSS)³, je × Stunden × 100 (wie last-2.0). Distanz ≈ für Laufen und Schwimmen aus Dauer und Ziel-Pace.
     Ohne Bezugswert keine Zahl; Tests und Kraft ohne TL.
   - V7.2 verfuegbarkeit-1.0 (Wunsch vom 16.11.2026, Vorbild enduco): Zeit und erlaubte Sportarten je Tag oder je Wochentag; der Vorschlag wird
     danach verteilt (V66.verteilen). eigenplan-1.1: Wochen ohne eigene Änderungen folgen der Verfügbarkeit von selbst; wird eine verteilte Woche
     bearbeitet, wird sie als Ganzes festgehalten (vergangene Tage «eingefroren»), damit nichts zurückspringt. «Anpassen» verteilt den Rest der
     Woche neu (Gesperrtes und Eigenes bleibt), «Neu berechnen» setzt Wochen auf den Vorschlag zurück (gesperrte Tage bleiben).
   - V7.4 eigenplan-1.2 (ampel-plan-1.0, js/v74.js): «Woche anpassen?» rechnet auf deinen Knopfdruck den Rest der Woche wie eine Erholungswoche
     (Aktion «erholung»); die Ampel-Schicht selbst ändert Mein Plan nie. Zu jeder Einheit trägt der Garmin-Auftrag die lockere Fassung mit.
   - V7.5 einheit-felder-1.1 (Planeinstellungen, js/v75.js): Bahnlänge je Schwimm-Einheit (pool 25/50, sonst der Standard); drinnen = false bleibt
     gespeichert (ausdrücklich draussen in einer Indoor-Phase), true = ausdrücklich drinnen; ohne Feld gilt die Indoor-Phase.
   - V9.2 umplanen-1.0 (Auftrag «Woche wie Enduco», Etappe W1, docs/auftrag-enduco-woche.md): die Woche ist eine Funktion ihrer Eingaben –
     Woche = Planer(Vorschlag, Grenzen je Tag, Festes). Jede Einstellung rechnet die ganze Woche aus dem unverteilten Vorschlag (ctx.roh) neu, nicht aus
     dem gespeicherten Stand: vergangene und gesperrte Tage bleiben, Anker (von Hand gesetzt, verschoben, geändert, ersetzt) bleiben an ihrem Tag,
     Streichungen (E.gestrichen) bleiben gestrichen. eigenplan-1.3: neue optionale Felder gestrichen, anker, statt, verteilung.fehlt/frage.
     grenzen-1.0: die Zeit eines Tages (Standard des Wochentags oder von Hand gesetzt) ist für alles, was die Seite selbst setzt, eine harte Obergrenze;
     an von Hand gesetzten Tagen auch die Sportarten. verfuegbarkeit-1.3: V66.verteilen nimmt auch Einheiten, deren Tag fest ist (opt.extra).
   - V9.26.3 loeschen-endgueltig-1.0 (Silas 28.11.2026): «Löschen» wirkt sofort und endgültig. Eine umbenannte Einheit (lange → «Grundlage», harte Kraft → locker)
     trägt in `statt` die Einheit des Vorschlags, für die sie steht (Streichung gilt dieser; ältere Wochen: `ursprungVon` per Probelauf). Eine gelöschte zusätzliche
     Einheit (Zeit als Ziel) steht als Streichung mit `zusatz: true`; `zeitZiel` setzt sie an diesem Tag in dieser Sportart nicht wieder ein («Ausgleichen» und «Neu berechnen» vergessen es).
   - V9.5 zeit-intensitaet-1.0 (Auftrag «Woche wie Enduco», Etappe W4; Silas' Entscheide vom 22.11.2026, Zahlen eigene Festlegungen in plan.md):
     Verdichten (in V66.verteilen, opt.ziel): bleibt nach Verschieben und Kürzen Last übrig, dieselbe Last (± 10 % TL) in weniger Zeit mit Anteilen Tempo
     (Z3, unter LT2), höchstens zwei je Woche. Zeit als Ziel (V66.zeitZiel, nach dem Verteilen): hat ein Tag mehr Zeit, als der Plan braucht, wird die
     längste lockere Einheit (Rad, Schwimmen) länger – höchstens bis zur Zeit des Tages und bis zur Obergrenze des Korridors (TL ≈ des Wochenvorschlags
     + 7,5 %); stösst sie an ihren Bereich und bleiben am Tag 45 min, eine zusätzliche lockere Einheit der Sportart mit dem grössten Rückstand.
     V9.92.0 zeit-intensitaet-1.1: beides höchstens bis zum Wochenziel in Stunden (Z.zielMin) + 15 min – vorher lag fast jede Woche rund 1 h darüber.
     Optionale Felder: Einheit dicht { z3 }, zusatz; Woche zielAus { fp } («Neu berechnen» nimmt beides zurück, bis sich die Eingaben ändern). */
(function (root, factory) {
  const node = typeof module === "object" && module.exports;
  const V66 = factory(node ? require("./v64.js") : root && root.V64);
  if (node) module.exports = V66;
  if (root) root.V66 = V66;
})(typeof window !== "undefined" ? window : null, function (V64) {
  "use strict";
  const ZEIT = typeof module === "object" && module.exports ? require("./zeit.js") : window.ZEIT;   // V9.29.0 zeitformat-1.0
  const FKK = () => (typeof module === "object" && module.exports ? require("./formkurve.js") : (typeof window !== "undefined" ? window : self).FK);   // fitness-kern-1.0: gemeinsamer Kern der Fitness-Rekursion
  const V66 = { VERSIONS: { eigenplan: "eigenplan-1.3", zweiGrosse: "zwei-grosse-1.0", vorlagen: "vorlagen-1.0", tl: "tl-plan-1.1", wochenblatt: "wochenblatt-1.0", kalender: "kalender-2.0",
    verfuegbarkeit: "verfuegbarkeit-1.3", doppelLand: "doppel-land-1.0", zweiLange: "zwei-lange-1.1", rennzeit: "rennwoche-zeit-1.0", krankNicht: "krank-nicht-nachholen-1.0", testGross: "test-nach-gross-1.0", nachBelastung: "nach-belastung-1.0", haengt: "senden-haengt-1.0", zeitNutzen: "zeit-nutzen-1.0", gross: "grosser-tag-1.0", tourNachbarn: "tour-nachbarn-1.0", langeTage: "lange-tage-1.0", regeln: "plan-regeln-9.99.138", platz: "tausch-vor-streichen-1.0", rueckkehr: "rueckkehr-sanft-1.0", gestrichen: "gestrichen-sicht-1.0", felder: "einheit-felder-1.2", anpassen: "einheit-anpassen-1.0", eigen: "eigene-aktivitaet-1.0",
    umplanen: "umplanen-1.2", grenzen: "grenzen-1.1", anpassenGrenzen: "anpassen-grenzen-1.0", ziel: "zeit-intensitaet-1.1", tagesregel: "tagesregel-2.0", tausch: "tausch-1.0", testumfeld: "testumfeld-1.0", leise: "anpassung-leise-1.0", wiedereinstieg: "wiedereinstieg-1.1", wetter: "wetter-plan-1.0", hartlang: "hartlang-nie-1.0", sperrehand: "sperre-hand-1.0", draussen: "verfuegbarkeit-draussen-2.0" } };
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const add = (iso, n) => V64.addDays(iso, n);

  /* ---------------- Vorlagen (vorlagen-1.0) ---------------- */
  // V8.4.1 (Silas am 18.11.2026: «lösche bei Trainings Mobility, ergänze dafür die Lauf-ABC»): Mobility wird nicht mehr angeboten – die Lauf-ABC
  // gehört zu den harten Läufen (lauf-abc-1.0, js/v64.js). Vorlage «mobility» bleibt nur, damit ältere Einträge lesbar bleiben.
  V66.SPORTARTEN = [["schwimm", "Schwimmen"], ["rad", "Rad"], ["rad_drinnen", "Rad drinnen"], ["lauf", "Laufen"], ["lauf_drinnen", "Laufen drinnen"],
    ["kraft", "Kraft und Athletik"]];
  V66.ARTEN = { z1: "Z1", grundlage: "Grundlage", fatmax: "FatMax", lang: "Lang", tempo: "Tempo", schwelle: "Schwelle", sweet: "Sweet Spot", vo2max: "VO2max", renntempo: "Renntempo",
    koppel: "Koppellauf", technik: "Technik und Kurs", aktivierung: "Aktivierung", test: "Test", kraft: "Kraft und Athletik", mobility: "Mobility", draussen: "Draussen" };
  const EXTRA = {
    kraft: { sport: "kraft", titel: "Krafttraining", art: "kraft", zweck: "Kraft- und Stabilisationsübungen nach deinem Programm; die Seite plant keine Übungen und keine Ziele." },
    mobility: { sport: "mobility", titel: "Mobility", art: "mobility", zweck: "Beweglichkeit und Lockerung, ohne Ziele." },   // nur noch für ältere Einträge (V8.4.1)
    // V7.7 aktivitaet-plan-1.0 (js/v77.js): Aktivitäten draussen, nach Puls (Pulszonen vom Laufen), blockieren ihren Tag; nur über «Draussen planen»
    skitour: { sport: "ski", titel: "Skitour", art: "draussen", draussen: true, zweck: "Skitour nach Puls im Grundlagenbereich. Ersetzt Rad-Stunden der Woche; ab 2 h am Tag danach, ab 3 h auch am Vortag keine harte Einheit an Land." },
    wandern: { sport: "wandern", titel: "Wandern", art: "draussen", draussen: true, zweck: "Wanderung nach Puls im Grundlagenbereich. Ersetzt Rad-Stunden der Woche; ab 2 h am Tag danach, ab 3 h auch am Vortag keine harte Einheit an Land." },
    langlauf: { sport: "ski", titel: "Langlauf", art: "draussen", draussen: true, zweck: "Langlauf nach Puls im Grundlagenbereich. Zählt zum Laufen: ersetzt einen lockeren Lauf, was länger dauert, lockere Rad-Zeit; ab 2 h am Tag danach, ab 3 h auch am Vortag keine harte Einheit an Land." },
    trail: { sport: "lauf", titel: "Traillauf", art: "draussen", draussen: true, zweck: "Traillauf nach Puls im Grundlagenbereich. Ersetzt Lauf-Stunden der Woche und zählt im Aufbau-Check als Lauf; ab 2 h am Tag danach, ab 3 h auch am Vortag keine harte Einheit an Land." },
    // V7.10 eigene-aktivitaet-1.0 (Tagesblatt «Eigene Aktivität planen»): Titel und Sportart von dir, Anstrengung als RPE; nur über dieses Blatt
    eigen: { sport: null, titel: "Eigene Aktivität", art: "eigen", eigen: true, zweck: "Deine eigene Aktivität nach Gefühl (RPE)." },
  };
  /* V9.99.129 aktivitaet-intensitaet-1.0 (Silas 22.12.2026): harte Aktivitäten draussen nach Puls. Blöcke ab 4 min, weil der Puls 1–2 min nachhinkt (Buchheit & Laursen 2013: für kurze Intervalle taugt er nicht);
     n = Zahl der Blöcke bei Dauer unter 90 min, unter 150 min, ab 150 min. Mengen sind eigene Festlegungen, im Rahmen der Rad- und Laufvorlagen. */
  const DRAUSSEN_HART = {
    z3: { name: "Tempo", key: "z3", block: 12, pause: 4, n: [2, 3, 4], gefuehl: "zügig, kurze Sätze möglich", tl: 1.3 },
    z4: { name: "Schwelle", key: "z4", block: 8, pause: 4, n: [3, 4, 5], gefuehl: "hart, nur noch einzelne Wörter", tl: 1.6 },
    z5: { name: "VO2max", key: "vo2", block: 4, pause: 4, n: [4, 5, 5], gefuehl: "sehr hart, kein Reden", tl: 1.8 },
  };
  V66.DRAUSSEN_HART = DRAUSSEN_HART;
  /** Mögliche Intensitäten je Aktivität: Wandern höchstens Tempo bergauf (für Z4 und Z5 reicht Gehen meist nicht), sonst Z1 bis Z5. */
  V66.draussenZonen = (art) => (art === "wandern" ? ["z1", "z2", "z3"] : ["z1", "z2", "z3", "z4", "z5"]);
  /** Abschnitte einer harten Aktivität: 5 min Z1, dann Z2 (zusammen 15 min, ab 90 min 20 min), Blöcke mit Pausen in Z1, danach Z2 und zum Schluss 5–10 min Z1. Summe = Dauer. */
  V66.draussenTeile = function (zone, dauer) {
    const F = DRAUSSEN_HART[zone], n = F.n[dauer < 90 ? 0 : dauer < 150 ? 1 : 2], ein = dauer < 90 ? 15 : 20, T = [["z1", 5], ["z2", ein - 5]];
    for (let i = 0; i < n; i++) { if (i) T.push(["pause", F.pause]); T.push([F.key, F.block]); }
    const rest = dauer - ein - n * F.block - (n - 1) * F.pause, aus = Math.min(10, rest);
    if (rest - aus > 0) T.push(["z2", rest - aus]);
    T.push(["z1", aus]);
    return T;
  };
  /** Bindet eine Aktivität draussen ihre Nachbartage (dort keine harte Einheit an Land)? Ab 2 h (aktivitaet-plan-1.0) oder wenn sie hart ist. */
  V66.draussenBindet = (x) => !!x && x.art === "draussen" && ((x.dauer || 0) >= 120 || !!x.hart_draussen);
  /** tour-nachbarn-1.0 (V9.99.144, Szenarien 23.12.2026): der Vortag ist erst ab 3 h gebunden. Eine lockere Tour von 2 bis 3 h darf wie jede ruhige Ausfahrt auf einen harten Tag folgen; vorher schob sie die harten
   *  Einheiten zusammen (zwei harte am selben Tag oder an zwei Tagen hintereinander). Der Tag danach bleibt ab 2 h geschützt. */
  V66.TOUR_VORTAG = 180;
  V66.draussenVortag = (x) => !!x && x.art === "draussen" && ((x.dauer || 0) >= V66.TOUR_VORTAG || !!x.hart_draussen);
  /** nach-belastung-1.0 (V9.99.150, Silas 24.12.2026: «okee» zu «am Tag nach einer Belastung ab TL 200 nichts Hartes»): geschätzte Last eines geplanten Tages aus Minuten je Sportart (ohne Kraft und Schwimmen, das die Beine kaum belastet; dieselbe Schätzung in jedem
   *  Weg, darum ohne Zonenprofil). 200 entspricht rund 3 h 40 Rad oder 3 h Rad mit Koppellauf. Eigene Festlegung. */
  V66.NACH_BELASTUNG = { tl: 200, je_min: { rad: 0.92, lauf: 1.04, schwimm: 0, kraft: 0, andere: 0.75 }, abzug: 70 };
  V66.tagLast = (L) => (L || []).reduce((n, x) => { const J = V66.NACH_BELASTUNG.je_min; return n + (!x || !isNum(x.dauer) ? 0 : x.dauer * (J[x.sport] != null ? J[x.sport] : J.andere)); }, 0);
  /** eigene-aktivitaet-1.0: Sportarten und RPE (CR-10 nach Foster) → Zone, umgekehrt zu rpe-zonen-1.0 (js/v73.js; eigene Festlegung). Für Rad und Laufen:
   *  1–2 Z1, 3–4 Z2, 5–6 Z3, 7 knapp unter LT2, 8–10 VO2max; Schwimmen: 1–2 Z1, 3–4 Z2, 5–6 Z3, 7–10 CSS-Tempo; andere ohne Zone (zählt nicht in TL ≈). */
  V66.EIGEN_SPORT = ["rad", "lauf", "schwimm", "andere"];                      // V8.4.1: ohne Mobility
  V66.rpeZone = function (rpe, sport) {
    if (!Number.isInteger(rpe) || rpe < 1 || rpe > 10) return null;
    if (sport === "rad" || sport === "lauf") return rpe <= 2 ? "z1" : rpe <= 4 ? "z2" : rpe <= 6 ? "z3" : rpe === 7 ? "z3o" : "vo2";
    if (sport === "schwimm") return rpe <= 2 ? "z1" : rpe <= 4 ? "z2" : rpe <= 6 ? "z3" : "css";
    return null;
  };
  // Vorlage → [Art, min, max, Standard] in Minuten; ohne Zahlen: Schlüsseleinheit (min = kurze Fassung, Standard = volle, max = volle + 60)
  const ZU = {
    rad_fatmax: ["fatmax", 30, 300, 90], rad_fatmax_int: ["fatmax", 60, 300, 120], rad_fatmax_pyr: ["fatmax", 60, 240, 120],     // V9.18.0 intensitaet-stufen-1.0 (V9.19.0 vorlagen-enduco-1.0)
    rad_sweet: ["sweet", 45, 150, 60], rad_sweet_int: ["sweet", 65, 150, 75], lauf_fatmax: ["fatmax", 30, 150, 60], lauf_fatmax_int: ["fatmax", 45, 150, 75], lauf_sweet: ["sweet", 50, 100, 60],
    lauf_gleichmaessig: ["tempo", 40, 120, 60], lauf_tempo_2x: ["tempo", 50, 100, 55], lauf_tempo_3x: ["tempo", 60, 110, 65], lauf_trio: ["tempo", 50, 90, 60], rad_ueberunter: ["tempo", 60, 180, 105],   // V9.22.0 vorlagen-enduco-2.0
    lauf_vo2_tempo: ["vo2max", 76, 110, 88], lauf_sweet_vo2: ["vo2max", 65, 120, 85],
    rad_berg: ["sweet", 50, 120, 75],                                                                      // V9.99.135 trittfrequenz-1.0
    rad_z1: ["z1", 30, 120, 60], lauf_z1: ["z1", 30, 60, 45],                                              // V9.61.0 z1-stufe-1.0
    rad_locker: ["grundlage", 30, 300, 60], rad_lang: ["lang", 90, 360, 180], rad_lang_rt: ["renntempo", 120, 360, 180], rad_tf_wechsel: ["grundlage", 45, 180, 75],
    rad_tempo: ["tempo"], rad_schwelle: ["schwelle"], rad_laktat: ["schwelle"], rad_vo2: ["vo2max"], aktivierung: ["aktivierung"], test_rad: ["test"],
    lauf_locker: ["grundlage", 20, 120, 45], lauf_lang: ["lang", 60, 210, 90], lauf_lang_rt: ["renntempo", 75, 210, 100], lauf_tempo: ["tempo"],
    lauf_laktat: ["schwelle"], lauf_vo2: ["vo2max"], lauf_koppel: ["koppel", 10, 60, 20], test_lauf: ["test"],
    schwimm_locker: ["grundlage", 20, 90, 45], schwimm_css: ["schwelle"], schwimm_kurs: ["technik", 30, 90, 60], test_css: ["test"],
    // V9.99.126 schwimmeinheit-1.5: zehn neue Schwimm-Einheiten (Art und Dauerbereich in Minuten wie bei den enduco-Listen: Grundlage 35–85, Tempo 35–90, hart 30–75)
    schwimm_armkraft: ["grundlage", 30, 90, 50], schwimm_armpower: ["grundlage", 30, 90, 50], schwimm_ausdauer: ["grundlage", 30, 90, 55],
    schwimm_tempo_atmung: ["tempo", 40, 90, 55], schwimm_tempo_flossen: ["tempo", 40, 90, 55], schwimm_tempo_int: ["tempo", 40, 90, 55],
    schwimm_hit: ["vo2max", 35, 75, 50], schwimm_hit_flossen: ["vo2max", 35, 75, 50], schwimm_kraft_power: ["vo2max", 35, 75, 50], schwimm_vo2_int: ["vo2max", 40, 75, 55],
    kraft: ["kraft", 15, 180, 90], mobility: ["mobility", 10, 60, 20],             // V7.6 kraft-plan-1.0: Standard 1:30 h, bis 3 h
    skitour: ["draussen", 60, 600, 300], wandern: ["draussen", 60, 600, 240], langlauf: ["draussen", 60, 600, 120], trail: ["draussen", 60, 600, 120],   // V7.7 aktivitaet-plan-1.0
    eigen: ["eigen", 10, 600, 60],                                                  // V7.10 eigene-aktivitaet-1.0
    // V8.4 abwechslung-1.0: gleicher Reiz in anderer Form (V64.FAMILIEN)
    rad_vo2_4x5: ["vo2max"], rad_vo2_4020: ["vo2max"], rad_schwelle_4x10: ["schwelle"], rad_schwelle_3x12: ["schwelle"], rad_tempo_3x15: ["tempo"],
    lauf_vo2_5x3: ["vo2max"], lauf_vo2_3030: ["vo2max"], lauf_vo2_4x5: ["vo2max"], lauf_tempo_2x15: ["tempo"], lauf_tempo_4x8: ["tempo"], schwimm_css_200: ["schwelle"], schwimm_css_300: ["schwelle"],
  };
  const DYN = new Set(["locker", "lang", "kurs", "koppel"]);    // Bausteine, deren Dauer frei ist (V64: o.d)
  const r5 = (x) => Math.round(x / 5) * 5;
  /** Dauerbereich einer Vorlage: {min, max, std, fest} in Minuten; null = unbekannt. */
  V66.bereich = function (id) {
    const z = ZU[id]; if (!z) return null;
    if (EXTRA[id]) return { min: z[1], max: z[2], std: z[3], fest: false };
    const b = V64.BAUSTEINE[id]; if (!b) return null;
    if (b.fix) { const d = V64.einheit(id, {}).dauer; return { min: d, max: d, std: d, fest: true }; }
    if (z.length > 1) return { min: z[1], max: z[2], std: z[3], fest: false };
    const voll = V64.einheit(id, {}).dauer, kurz = V64.einheit(id, { kurz: true }).dauer;
    return { min: r5(kurz), max: r5(voll) + 60, std: r5(voll), fest: false };
  };
  /** Vorlagen einer Sportart (Schlüssel aus SPORTARTEN), gruppiert nach Art in der Reihenfolge von ARTEN. */
  V66.vorlagen = function (sportKey) {
    const basis = String(sportKey || "").replace("_drinnen", "");
    const out = [];
    for (const id of Object.keys(ZU)) {
      const b = EXTRA[id] || V64.BAUSTEINE[id]; if (!b || b.sport !== basis || b.draussen || b.eigen) continue;     // V7.7: Draussen nur über «Draussen planen»; V7.10: eigene nur über ihr Blatt
      if (sportKey.endsWith("_drinnen") && ["lang", "renntempo", "koppel"].includes(ZU[id][0])) continue;   // drinnen keine langen Einheiten und kein Koppellauf
      out.push(Object.assign({ id, sport: b.sport, art: ZU[id][0], titel: b.titel }, V66.bereich(id)));
    }
    const ord = Object.keys(V66.ARTEN);
    return out.sort((a, b) => ord.indexOf(a.art) - ord.indexOf(b.art));
  };

  /** Gespeicherte Einheit (uid, vorlage, dauer, quelle, drinnen, bei Bibliothek wid/sport/titel) → Einheit wie V64.einheit, mit uid und quelle.
   *  ctx = { phase, css_s } wie im Wochenvorschlag. */
  V66.einheit = function (s, ctx) {
    ctx = ctx || {};
    if (!s) return null;
    const mehr = { uid: s.uid, quelle: s.quelle || "eigen", vorlage: s.vorlage || null, drinnen: !!s.drinnen };
    if (typeof s.drinnen === "boolean") mehr.drinnen_fest = true;      // V7.5: ausdrücklich gewählt – die Indoor-Phase (indoor-phase-1.0) ändert nichts
    if (s.anker === true) mehr.anker = true;                             // V9.2 umplanen-1.0: von Hand verschoben – bleibt an diesem Tag
    // V7.3 einheit-felder-1.0: Uhrzeit, Sperre und Metrik je Einheit (nur übernommen, wenn gültig); 1.1: Bahnlänge je Schwimm-Einheit
    for (const k of ["uhrzeit", "gesperrt", "metrik", "pool"]) if (s[k] != null && s[k] !== false && !V66.feldPruefen(k, s[k])) mehr[k] = s[k];
    if (s.quelle === "bibliothek") {
      // Stufe aus den Zielen der Schritte (ctx.bibStufe, js/v65-ui.js), sonst laut Titel (V64.planStufe), sonst offen – nie geraten
      const st = (ctx.bibStufe && ctx.bibStufe(s.wid)) || ((V64.planStufe(null, s.titel) || {}).stufe) || "offen";
      return Object.assign({ id: "bibliothek", sport: s.sport, titel: s.titel || "Enduco-Workout", art: "bibliothek", dauer: s.dauer, teile: [], minuten: { locker: 0, mittel: 0, hart: 0 },
        stufe: st, ablauf: ["Ablauf wie im Enduco-Workout (Bibliothek)"], zweck: "Aus deiner Enduco-Bibliothek eingeplant.", quellen: [], wissen: "vergleich", wid: s.wid }, mehr);
    }
    const X = EXTRA[s.vorlage];
    if (X && X.draussen && DRAUSSEN_HART[s.zone]) {                    // V9.99.129 aktivitaet-intensitaet-1.0: Tempo, Schwelle, VO2max nach Puls
      const F = DRAUSSEN_HART[s.zone], T = V66.draussenTeile(s.zone, s.dauer), n = T.filter((t) => t[0] === F.key).length, minuten = { locker: 0, mittel: 0, hart: 0 };
      for (const [k, m] of T) minuten[V64.DREI[k]] += m;
      const i0 = T.findIndex((t) => t[0] === F.key), ein = T.slice(0, i0).reduce((x, t) => x + t[1], 0), i1 = T.length - 1 - T.slice().reverse().findIndex((t) => t[0] === F.key), aus = T.slice(i1 + 1).reduce((x, t) => x + t[1], 0);
      return Object.assign({ id: s.vorlage, sport: X.sport, titel: `${X.titel} ${F.name}`, art: "draussen", draussen: s.vorlage, zone: s.zone, hart_draussen: true, dauer: s.dauer, teile: T, minuten,
        ablauf: [`${ein} min locker beginnen, bis Z2`, `${n} × ${F.block} min in ${s.zone.toUpperCase()} (${F.gefuehl})${s.vorlage === "langlauf" ? "" : ", am besten bergauf"}, dazwischen ${F.pause} min ganz locker`, `${aus} min locker in Z1 bis Z2`],
        zweck: `${X.titel} mit ${n} Blöcken nach Puls. Zählt als harte Einheit: ersetzt eine harte ${s.vorlage === "trail" ? "Laufeinheit" : "Radeinheit"} der Woche; ab 2 h am Tag danach, ab 3 h auch am Vortag keine harte Einheit an Land.`,
        quellen: ["menz2021", "buchheit2013a"], wissen: "draussen", metrik: "puls", spec: Object.assign({}, s) }, mehr, { metrik: "puls" });
    }
    if (X && X.draussen) {                                             // V7.7 aktivitaet-plan-1.0: ein Abschnitt in Z1 oder Z2 nach Puls
      const z = s.zone === "z1" ? "z1" : "z2";
      return Object.assign({ id: s.vorlage, sport: X.sport, titel: `${X.titel} ${z.toUpperCase()}`, art: "draussen", draussen: s.vorlage, zone: z, dauer: s.dauer, teile: [[z, s.dauer]],
        minuten: { locker: s.dauer, mittel: 0, hart: 0 }, ablauf: [`${s.dauer} min in ${z.toUpperCase()} nach Puls`], zweck: X.zweck, quellen: [], wissen: "draussen", metrik: "puls",
        spec: Object.assign({}, s) }, mehr, { metrik: "puls" });
    }
    if (X && X.eigen) {                                                // V7.10 eigene-aktivitaet-1.0: ein Abschnitt in der Zone zur RPE, Metrik RPE
      const sp = V66.EIGEN_SPORT.includes(s.sport) ? s.sport : "andere", z = V66.rpeZone(s.rpe, sp), dauer = s.dauer;
      const minuten = { locker: 0, mittel: 0, hart: 0 }, b3 = z && (sp === "rad" || sp === "lauf") ? V64.DREI[z] : null; if (b3) minuten[b3] = dauer;
      return Object.assign({ id: "eigen", sport: sp, titel: String(s.titel || X.titel).slice(0, 60), art: "eigen", eigen: true, rpe: s.rpe, dauer, teile: [[z || "ohne", dauer]], minuten,
        ablauf: [`${dauer} min nach Gefühl, RPE ${s.rpe} von 10`], zweck: X.zweck, quellen: [], wissen: "modelle", spec: Object.assign({}, s) }, mehr, z ? { metrik: "rpe" } : {});
    }
    if (X) return Object.assign({ id: s.vorlage, sport: X.sport, titel: X.titel, art: X.art, dauer: s.dauer, teile: [["ohne", s.dauer]], minuten: { locker: 0, mittel: 0, hart: 0 },
      ablauf: [`${s.dauer} min`], zweck: X.zweck, quellen: [], wissen: null }, mehr);
    const b = V64.BAUSTEINE[s.vorlage]; if (!b) return null;
    const o = { phase: ctx.phase, css_s: ctx.css_s, klasse: ctx.klasse || null };
    let e;
    if (b.fix) e = V64.einheit(s.vorlage, o);
    else if (DYN.has(b.art) || b.dyn) e = V64.einheit(s.vorlage, Object.assign({ d: s.dauer, fatmax: s.fatmax === true, z1: s.z1 === true }, o));   // dyn: Sweet Spot (V9.18.0) – Dauer frei, Art bleibt Schlüsseleinheit
    else {
      const voll = V64.einheit(s.vorlage, o), kurz = V64.einheit(s.vorlage, Object.assign({ kurz: true }, o));
      e = isNum(s.dauer) && s.dauer >= voll.dauer ? voll : kurz;
      const rest = isNum(s.dauer) ? Math.round(s.dauer - e.dauer) : 0;
      // V9.99.146 schwimm-dauer-1.0: fehlen nur 1 bis 4 min, gilt dieselbe Fassung wie im Vorschlag der Woche – sonst wurden beim Festhalten der Woche aus 35 min Schwimmen 32, auch an vergangenen Tagen
      const genau = b.sport === "schwimm" && rest > 0 && rest < 5 ? V64.einheit(s.vorlage, Object.assign({ d: s.dauer }, o)) : null;
      if (genau && genau.dauer === s.dauer) e = genau;
      else if (rest >= 5) {
        e.teile = e.teile.concat([["z2", rest]]); e.dauer += rest;
        if (e.sport === "rad" || e.sport === "lauf") e.minuten.locker += rest;
        e.ablauf = e.ablauf.concat([`dann ${rest} min locker (Z2)`]);
      }
    }
    // V7.3 einheit-anpassen-1.0: Einfahren und Intervall-Intensität (Pausen zwischen den Belastungen) je Einheit, eigene Festlegung
    const einOk = s.ein_min != null && !V66.feldPruefen("ein_min", s.ein_min), pOk = s.pausen != null && s.pausen !== 50 && !V66.feldPruefen("pausen", s.pausen);
    if ((einOk || pOk) && e.teile.some(([k]) => ARBEIT_K.has(k))) {
      e.teile = V66.teileAnpassen(e.teile, { ein_min: einOk ? s.ein_min : null, pausen: pOk ? s.pausen : null });
      e.dauer = Math.round(e.teile.reduce((x, t) => x + t[1], 0));
      if (e.sport === "rad" || e.sport === "lauf") { const m = { locker: 0, mittel: 0, hart: 0 }; for (const [k, v] of e.teile) { const z = V64.DREI[k]; if (z) m[z] += v; } e.minuten = m; }
      e.ablauf = e.ablauf.concat([[einOk ? `Einfahren angepasst: ${s.ein_min} min` : "", pOk ? `Pausen ${s.pausen < 50 ? "länger" : "kürzer"} (Intervall-Intensität ${s.pausen} %)` : ""].filter(Boolean).join(", ")]);
      mehr.ein_min = einOk ? s.ein_min : null; mehr.pausen = pOk ? s.pausen : 50;
    }
    // V9.5 zeit-intensitaet-1.0: verdichtete Einheit (Anteile Tempo) und zusätzliche lockere Einheit (Zeit als Ziel) – beides von der Seite gesetzt
    if (s.dicht && DYN.has(b.art) && !e.fatmax && !e.z1) dichtAnwenden(e, s.dicht.z3);         // ungültig: bleibt die gewöhnliche Fassung
    if (s.zusatz === true) mehr.zusatz = true;
    if (s.drinnen) e.titel += " (drinnen)";
    return Object.assign(e, mehr);
  };
  /* V7.3 einheit-felder-1.0: Felder je Einheit in Mein Plan (Uhrzeit, Sperre, Metrik, drinnen, Einfahren, Intervall-Intensität); 1.1 (V7.5): Bahnlänge. */
  V66.FELDER = { uhrzeit: 1, gesperrt: 1, metrik: 1, drinnen: 1, ein_min: 1, pausen: 1, pool: 1 };
  V66.METRIKEN = ["leistung", "pace", "puls", "rpe"];
  /** Prüft ein Feld einer Einheit → Fehlertext oder null (null-Wert = Feld entfernen, immer erlaubt). Gleiche Regeln wie merge_daily.einheit_feld_pruefen. */
  V66.feldPruefen = function (k, v) {
    if (v == null) return null;
    switch (k) {
      case "uhrzeit": return /^([01]\d|2[0-3]):[0-5][05]$/.test(String(v)) ? null : "Uhrzeit hh:mm in 5-min-Schritten";
      case "gesperrt": case "drinnen": return typeof v === "boolean" ? null : "ja oder nein";
      case "metrik": return V66.METRIKEN.includes(v) ? null : "unbekannte Metrik";
      case "ein_min": return Number.isInteger(v) && v >= 5 && v <= 40 && v % 5 === 0 ? null : "Einfahren 5–40 min";
      case "pausen": return Number.isInteger(v) && v >= 0 && v <= 100 && v % 10 === 0 ? null : "Intervall-Intensität 0–100 % in 10er-Schritten";
      case "pool": return v === 25 || v === 50 ? null : "Bahnlänge 25 oder 50 m";
      default: return "unbekanntes Feld";
    }
  };
  const ARBEIT_K = new Set(["z3", "z3o", "vo2", "css", "renntempo"]);
  const GESPERRT_E = "Einheit gesperrt – zuerst entsperren";
  /** Sportart einer gespeicherten Einheit (Vorlage bzw. Bibliothek). */
  const sportVon = (s) => (s && (s.quelle === "bibliothek" || s.vorlage === "eigen") ? s.sport : ((EXTRA[s && s.vorlage] || V64.BAUSTEINE[s && s.vorlage] || {}).sport || null));
  /** einheit-anpassen-1.0 (eigene Festlegung): Abschnitte [key, min] anpassen. ein_min = Dauer vor dem ersten Belastungsabschnitt (zuerst Z1 wie
   *  bisher, höchstens ein_min, Rest Z2); pausen = Intervall-Intensität 0–100 % (50 = wie die Vorlage): Erholungen zwischen dem ersten und dem
   *  letzten Belastungsabschnitt und jede kurze Pause nach dem ersten (auch die der letzten Wiederholung) × (1,5 − pausen/100), unter 1 min
   *  auf 5 s, sonst auf 15 s gerundet; das Ausfahren bleibt. Einheiten ohne Belastungsabschnitt bleiben. */
  V66.teileAnpassen = function (teile, a) {
    if (!Array.isArray(teile) || !teile.length || !a) return teile;
    let T = teile.map((t) => (t[2] ? [t[0], t[1], t[2]] : [t[0], t[1]]));      // trittfrequenz-1.0: die Trittfrequenz bleibt am Abschnitt
    const erste = T.findIndex((t) => ARBEIT_K.has(t[0]));
    if (erste < 0) return T;
    let letzte = -1; for (let i = T.length - 1; i >= 0; i--) if (ARBEIT_K.has(T[i][0])) { letzte = i; break; }
    if (isNum(a.pausen) && a.pausen !== 50) {
      const f = 1.5 - a.pausen / 100;
      // Pausen nach dem ersten Belastungsabschnitt (auch die Pause der letzten Wiederholung, sonst bricht die Serie) und lockere Abschnitte
      // zwischen den Belastungen; das Ausfahren bleibt
      for (let i = erste + 1; i < T.length; i++) if (T[i][0] === "pause" || (T[i][0] === "z1" && i < letzte)) {
        const s = T[i][1] * 60 * f, r = s < 60 ? Math.max(5, Math.round(s / 5) * 5) : Math.max(15, Math.round(s / 15) * 15);
        T[i][1] = r / 60;
      }
    }
    if (isNum(a.ein_min)) {
      const z1 = T.slice(0, erste).filter((t) => t[0] === "z1").reduce((s, t) => s + t[1], 0);
      const z1n = Math.min(z1 > 0 ? z1 : 5, a.ein_min), z2n = Math.max(0, a.ein_min - z1n), vor = [];
      if (z1n > 0) vor.push(["z1", z1n]); if (z2n > 0) vor.push(["z2", z2n]);
      T = vor.concat(T.slice(0, erste).filter((t) => t[0] === "abc"), T.slice(erste));        // lauf-abc-1.0: die Lauf-ABC bleibt nach dem Einlaufen
    }
    return T;
  };

  /* ---------------- Mein Plan (eigenplan-1.0) ---------------- */
  V66.leer = (montag) => ({ id: "wo-" + montag, v: V66.VERSIONS.eigenplan, montag, tage: {} });
  // V9.99.132: eine Aktivität draussen behält ihre Intensität (vorher wurde aus «Skitour VO2max» beim Festhalten der Woche «Skitour Z2»)
  const vorschlagGespeichert = (d, L) => (L || []).map((e, i) => Object.assign({ uid: `v-${d}-${i}`, vorlage: e.id, dauer: e.dauer, quelle: "vorschlag" }, e.art === "draussen" && e.zone && e.zone !== "z2" ? { zone: e.zone } : null, e.fatmax === true ? { fatmax: true } : null, e.z1 === true ? { z1: true } : null));      // V9.99.146: «Grundlage (FatMax)» hiess nach dem Sperren oder Festhalten nur noch «Grundlage»
  const kern = (s) => `${s.quelle}:${s.vorlage || s.wid}:${s.dauer}${s.zone && s.zone !== "z2" ? ":" + s.zone : ""}`;
  /** Gespeicherte Einheit, die eine Aktivität draussen ist (eine je Tag). */
  const aktSpec = (s) => !!s && !!(EXTRA[s.vorlage] && EXTRA[s.vorlage].draussen);
  /** Mein Plan einer Woche: w = V64.woche(...), eintrag = plan_woche-Eintrag dieser Woche (oder null). Tage mit eigener Liste ersetzen den
   *  Vorschlag; gesperrte Tage tragen «gesperrt». Liefert eine neue Woche (w bleibt unverändert); jede Einheit hat uid und quelle. */
  V66.meinPlan = function (w, eintrag, ctx) {
    if (!w || !Array.isArray(w.tage)) return w;
    const ganz = !!(eintrag && eintrag.ganz);
    const tage = w.tage.map((t) => {
      const o = eintrag && eintrag.tage ? eintrag.tage[t.date] : null, liste = !!(o && Array.isArray(o.einheiten));
      // eigenplan-1.1: in einer ganz festgehaltenen Woche gilt ein Tag nur als bearbeitet, wenn er vom Vorschlag abweicht
      const bearbeitet = liste && !(ganz && JSON.stringify(o.einheiten.map(kern)) === JSON.stringify(vorschlagGespeichert(t.date, t.einheiten).map(kern)));
      const neu = Object.assign({}, t, { vorschlag: t.einheiten, gesperrt: !!(o && o.gesperrt), bearbeitet, eingefroren: !!(o && o.eingefroren) });
      neu.einheiten = liste ? o.einheiten.map((s) => V66.einheit(s, ctx)).filter(Boolean)
        : (t.einheiten || []).map((e, i) => Object.assign({}, e, { uid: `v-${t.date}-${i}`, quelle: "vorschlag" }));
      return neu;
    });
    const out = Object.assign({}, w, { tage, bearbeitet: tage.some((t) => t.bearbeitet), gesperrt: tage.filter((t) => t.gesperrt).map((t) => t.date), eigenplan: V66.VERSIONS.eigenplan,
      festgehalten: ganz, erholung_ab: eintrag && eintrag.erholung && eintrag.erholung.ab ? eintrag.erholung.ab : null, erholung_aus: !!(eintrag && eintrag.erholung_aus), gross: eintrag && eintrag.gross && eintrag.gross.tag ? eintrag.gross.tag : null });
    if (!out.bearbeitet) return out;
    // Bearbeitete Woche: Stunden und Verteilung aus deinen Einheiten neu (wie V64.woche); Bibliothek ohne bekannte Ziele = offen, nicht gezählt
    const minuten = { schwimm: 0, rad: 0, lauf: 0 }, z = { locker: 0, mittel: 0, hart: 0, offen: 0 };
    for (const t of tage) for (const e of t.einheiten) {
      if (minuten[e.sport] != null) minuten[e.sport] += e.dauer;
      if (e.sport !== "rad" && e.sport !== "lauf") continue;
      if (e.art === "bibliothek") { z.offen += e.dauer; continue; }
      for (const k of ["locker", "mittel", "hart"]) z[k] += (e.minuten && e.minuten[k]) || 0;
    }
    minuten.total = minuten.schwimm + minuten.rad + minuten.lauf;
    const tid = V64.tid(z), pruefung = Object.assign({}, V64.pruefen(w.modell, tid, { erholung: w.erholung, taper: w.taper,
      rennwoche: tage.some((t) => t.rennen), gekappt: !!(w.gekappt && w.gekappt.length) }));
    if (z.offen) pruefung.text = `${pruefung.text ? pruefung.text + " " : ""}${ZEIT.min(Math.round(z.offen))} aus der Bibliothek ohne bekannte Ziele nicht gezählt.`;
    return Object.assign(out, { minuten, zonen: z, tid, pruefung, vorschlag_minuten: w.minuten });
  };
  let zaehler = 0;
  const neuId = () => "e-" + Date.now().toString(36) + "-" + (zaehler++).toString(36) + Math.random().toString(36).slice(2, 6);
  /** Aufbau-Check (aufbau-1.2) für einen Lauf in Mein Plan: gemeldet, nie verhindert. e = Einheit, km = Distanz ≈ (V66.schaetzung),
   *  laeufe = V64.laeufe(Aktivitäten), heute = ISO. Grenze wie im Wochenvorschlag: 10 % über dem längsten Lauf der 30 Tage davor;
   *  ohne Lauf in diesen 30 Tagen (Pause) höchstens V64.PAUSE_MIN min locker. Ohne Läufe in den Daten nichts. → Text oder null. */
  V66.aufbauHinweis = function (e, datum, km, laeufe, heute) {
    if (!e || e.sport !== "lauf" || e.art === "test" || !Array.isArray(laeufe) || !laeufe.length) return null;
    const g = V64.laufGrenze(laeufe, datum, heute);
    const kmT = (x) => String(Math.round(x * 10) / 10).replace(".", ",");
    if (!g) {
      const hart = e.minuten && (e.minuten.mittel > 0 || e.minuten.hart > 0);
      if (e.dauer > V64.PAUSE_MIN || hart) return `Kein Lauf in den 30 Tagen davor: zum Wiedereinstieg höchstens ${V64.PAUSE_MIN} min locker (eigene Festlegung, ${V64.VERSIONS.aufbau}). Gemeldet, nicht verhindert.`;
      return null;
    }
    if (isNum(km) && km > g.km) return `≈ ${kmT(km)} km, über deiner Aufbau-Grenze von ${kmT(g.km)} km (10 % über dem längsten Lauf der 30 Tage davor, ${V64.VERSIONS.aufbau}). Gemeldet, nicht verhindert.`;
    return null;
  };
  /** V9.99.128 naechstes-update-1.0: wann das nächste Update einen Auftrag für heute sendet – stündlich um :15 von 08:15 bis 22:15, danach um 23:00. Ab zwei Minuten vorher gilt der nächste Lauf. */
  V66.naechstesUpdate = function (jetzt) {
    const m = jetzt.getHours() * 60 + jetzt.getMinutes();
    for (let h = 8; h <= 22; h++) if (h * 60 + 15 - m >= 2) return `${String(h).padStart(2, "0")}:15`;
    return "23:00";
  };
  /** senden-haengt-1.0 (V9.99.150): Lief schon ein Update, das diesen Auftrag hätte ausführen müssen, und er ist trotzdem nicht erledigt? o = { auftrag, lokal (nur auf dem Gerät, noch in keinem Update), updated
   *  («TT.MM.JJJJ hh:mm», letzter Datenstand), lauf («Tag-Update» | «Nacht-Update» | «Morgen-Update»), heute }.
   *  → { art, um } oder null: «liegen» = übernommen, aber nicht gesendet; «nicht_da» = das Update kannte ihn nicht; «nacht» = das Nacht-Update hat ihn nicht gesendet. Gescheiterte Aufträge («fehler») zeigt senden-sichtbar-1.0. */
  V66.auftragHaengt = function (o) {
    const a = o && o.auftrag, m = /^(\d{2})\.(\d{2})\.(\d{4}) (\d{2}):(\d{2})/.exec(String((o && o.updated) || ""));
    if (!a || !m || a.modus === "aus" || !["offen", "verpasst"].includes(a.status || "offen")) return null;
    const stand = new Date(+m[3], m[2] - 1, +m[1], +m[4], +m[5]).getTime(), min = (stand - Date.parse(a.erstellt)) / 60000, um = `${m[4]}:${m[5]}`, sendet = o.lauf === "Tag-Update" || o.lauf === "Nacht-Update", tag = `${m[3]}-${m[2]}-${m[1]}`;
    if (!isNum(min)) return null;
    if (a.date === o.heute) {
      if (a.modus !== "heute") return { art: "nacht", um: null };
      if (o.lokal) return sendet && min >= 5 ? { art: "nicht_da", um } : null;
      return sendet || min >= 75 ? { art: "liegen", um } : null;
    }
    // für morgen: das Nacht-Update von heute lief schon; «auto» kann eine spätere Sendezeit haben und wartet dann zu Recht
    return a.date === add(o.heute, 1) && a.modus === "senden" && o.lauf === "Nacht-Update" && tag === o.heute && min >= 5 ? { art: "nacht", um } : null;
  };
  /** V9.99.130: Ist die Vorlage eine Form der Grundlage (locker, FatMax, Z1; Rad, Laufen, Schwimmen; nie eine lange Einheit)? */
  let GRUNDFORMEN = null;
  V66.grundForm = function (id) {
    if (!GRUNDFORMEN) GRUNDFORMEN = new Set(["rad", "lauf", "schwimm"].flatMap((sp) => V66.vorlagen(sp)).filter((v) => ["grundlage", "fatmax", "z1"].includes(v.art)).map((v) => v.id));
    return GRUNDFORMEN.has(id);
  };
  /** Prüft eine gespeicherte Einheit; Fehlertext oder null. */
  V66.einheitPruefen = function (s) {
    if (!s || typeof s !== "object") return "keine Einheit";
    if (!s.uid || typeof s.uid !== "string") return "ohne Kennung";
    if (!["vorschlag", "eigen", "bibliothek"].includes(s.quelle)) return "unbekannte Quelle";
    if (!isNum(s.dauer) || s.dauer < 5 || s.dauer > 600) return "Dauer ausserhalb 5–600 min";
    for (const k of Object.keys(V66.FELDER)) if (s[k] != null) { const f = V66.feldPruefen(k, s[k]); if (f) return f; }   // V7.3
    if (s.quelle === "bibliothek") return isNum(s.wid) && ["rad", "lauf", "schwimm"].includes(s.sport) ? null : "Bibliothek ohne Workout oder Sportart";
    const B = V66.bereich(s.vorlage); if (!B) return "unbekannte Vorlage";
    if (s.vorlage === "eigen") {                                       // V7.10 eigene-aktivitaet-1.0 (gleiche Regeln wie merge_daily.planwoche_pruefen)
      if (typeof s.titel !== "string" || !s.titel.trim() || s.titel.length > 60) return "Titel mit 1–60 Zeichen";
      if (!V66.EIGEN_SPORT.includes(s.sport)) return "unbekannte Sportart";
      if (!Number.isInteger(s.rpe) || s.rpe < 1 || s.rpe > 10) return "RPE 1–10";
    }
    if (EXTRA[s.vorlage] && EXTRA[s.vorlage].draussen && s.zone != null && !V66.draussenZonen(s.vorlage).includes(s.zone)) return "Intensität passt nicht zur Aktivität";   // V7.7, seit V9.99.129 Z1 bis Z5
    if (s.quelle === "eigen" && (s.dauer < B.min || s.dauer > B.max)) return `Dauer ${ZEIT.min(B.min)}–${ZEIT.min(B.max)}`;
    return null;
  };
  /** Eine Änderung anwenden (rein, ohne Speichern). a.art: hinzufuegen {date, einheit}, entfernen {date, uid}, dauer {date, uid, dauer},
   *  verschieben {date, uid, nach}, sperren {date}, entsperren {date}, verwerfen, leeren; V7.3: einheit {date, uid, felder} (Uhrzeit, Sperre,
   *  Metrik, drinnen, Einfahren, Pausen); V8.3: ersetzen {date, uid, einheit}
   *  (Vorschlag des Tagescoaches, gleiche Kennung). ctx = { heute, montag, vorschlag(date) → Einheiten
   *  des Vorschlags an diesem Tag, jetzt, neuId }. Vergangene Tage nur lesen. V9.99.116 sperre-hand-1.0 (Silas 20.12.2026): die Sperre hält die Seite zurück, nicht Silas –
   *  mit a.hand === true (nur Änderungen, die er selbst in der Seite macht: hinzufuegen, entfernen, dauer, verschieben, einheit) geht das auch an gesperrten Tagen
   *  und mit gesperrten Einheiten; ohne a.hand (Coach, Aktivität, Ampel, Umplanen) bleiben gesperrte Tage und Einheiten unveränderlich. → { eintrag } oder { fehler, eintrag }. */
  V66.aendern = function (eintrag, a, ctx) {
    ctx = ctx || {};
    const mo = (eintrag && eintrag.montag) || ctx.montag || V64.montag(a.date || ctx.heute);
    const E = JSON.parse(JSON.stringify(eintrag || V66.leer(mo)));
    E.tage = E.tage || {};
    const inWoche = (d) => typeof d === "string" && d >= E.montag && d <= add(E.montag, 6);
    const tag = (d) => (E.tage[d] = E.tage[d] || { gesperrt: false, einheiten: null });
    const liste = (d) => { const t = tag(d); if (!Array.isArray(t.einheiten)) t.einheiten = vorschlagGespeichert(d, ctx.vorschlag ? ctx.vorschlag(d) : []); return t.einheiten; };
    const hand = a.hand === true;                                      // sperre-hand-1.0: von Hand darf auch Gesperrtes geändert werden
    const darf = (d) => (!inWoche(d) ? "nicht in dieser Woche" : d < ctx.heute ? "vergangen – nur lesen" : !hand && E.tage[d] && E.tage[d].gesperrt ? "gesperrt – zuerst entsperren" : null);
    const darfAuto = (d) => (!inWoche(d) ? "nicht in dieser Woche" : d < ctx.heute ? "vergangen – nur lesen" : E.tage[d] && E.tage[d].gesperrt ? "gesperrt – zuerst entsperren" : null);   // Coach, Aktivität: nie gesperrt
    const finde = (d, uid) => liste(d).findIndex((x) => x.uid === uid);
    const wochenTage = () => Array.from({ length: 7 }, (_, i) => add(E.montag, i));
    // eigenplan-1.1: eine nach der Verfügbarkeit verteilte Woche (ctx.verteilt) wird beim ersten Ändern als Ganzes festgehalten, so wie sie
    // gezeigt wurde; vergangene Tage «eingefroren» (die Prüfung in merge_daily.py lässt nur das an vergangenen Tagen zu). Sonst sprängen Tage
    // ohne eigene Liste auf den unverteilten Vorschlag zurück.
    const festhalten = () => {
      if (E.ganz) return;
      for (const d of wochenTage()) { const t = tag(d); if (!Array.isArray(t.einheiten)) { liste(d); if (d < ctx.heute) t.eingefroren = true; } }
      E.ganz = true;
    };
    if (ctx.verteilt && !E.ganz && !Object.values(E.tage).some((t) => Array.isArray(t.einheiten)) && !["verwerfen", "neuberechnen"].includes(a.art)) festhalten();
    let f = null;
    switch (a.art) {
      case "hinzufuegen": {
        f = darf(a.date); if (f) break;
        // V8.3: beim Zurückholen eines Vorschlags des Coaches dieselbe Kennung wie vorher (sofern frei in der Woche), sonst eine neue
        const vorhanden = (d) => (Array.isArray((E.tage[d] || {}).einheiten) ? E.tage[d].einheiten : vorschlagGespeichert(d, ctx.vorschlag ? ctx.vorschlag(d) : []));
        const frei = typeof a.uid === "string" && a.uid && !wochenTage().some((d) => vorhanden(d).some((x) => x.uid === a.uid));
        const s = Object.assign({ quelle: "eigen" }, a.einheit, { uid: frei ? a.uid : (ctx.neuId || neuId)() });
        f = V66.einheitPruefen(s); if (f) break;
        liste(a.date).push(s);
        if (frei) streichungWeg(E, s, a.date);                         // V9.2: zurückgeholte Einheit (gleiche Kennung) ist nicht mehr gestrichen
        break;
      }
      case "entfernen": {
        f = darf(a.date); if (f) break;
        const i = finde(a.date, a.uid); if (i < 0) { f = "Einheit nicht gefunden"; break; }
        if (liste(a.date)[i].gesperrt && !hand) { f = GESPERRT_E; break; }
        const herkunft = liste(a.date)[i].zusatz === true ? null : ursprungVon(E, ctx, a.date, liste(a.date)[i]);   // V9.26.3: vor dem Entfernen bestimmen
        const [x] = liste(a.date).splice(i, 1);
        const id = herkunft || stehtFuer(x);                               // V9.2 umplanen-1.0: bewusst gelöscht – bleibt gestrichen (kein heimlicher Ersatz)
        if (!Array.isArray(E.gestrichen)) E.gestrichen = [];
        if (x.zusatz === true && typeof x.vorlage === "string") { if (E.gestrichen.length < 40) E.gestrichen.push({ vorlage: x.vorlage, date: a.date, zusatz: true }); }   // V9.26.3: Zeit als Ziel setzt sie nicht wieder ein
        else if (id) { if (E.gestrichen.length < 40) E.gestrichen.push({ vorlage: id, date: a.date }); }
        if (!E.gestrichen.length) delete E.gestrichen;
        break;
      }
      case "dauer": {
        f = darf(a.date); if (f) break;
        const L = liste(a.date), i = finde(a.date, a.uid); if (i < 0) { f = "Einheit nicht gefunden"; break; }
        if (L[i].gesperrt && !hand) { f = GESPERRT_E; break; }
        if (L[i].quelle === "bibliothek") { f = "Dauer wie im Enduco-Workout"; break; }
        let vor = L[i].vorlage, B = V66.bereich(vor); if (!B || B.fest) { f = "feste Dauer"; break; }
        // V9.99.118 grundlage-rotation-1.0: eine Form der Grundlage, die du unter ihre Mindestdauer kürzt (FatMax-Intervalle unter 1 h …), wird die einfache lockere Einheit derselben Sportart – kein Fehler
        if (isNum(a.dauer) && a.dauer < B.min && GRUND_BASIS[vor]) { const B2 = V66.bereich(GRUND_BASIS[vor]); if (B2 && a.dauer >= B2.min && a.dauer <= B2.max) { vor = GRUND_BASIS[vor]; B = B2; } }
        // V9.99.146 dauer-kurz-1.0: hat die Seite eine Einheit unter ihre Mindestdauer gekürzt (lange Ausfahrt 1h 30m an einem knappen Tag), lässt sie sich von dort aus verlängern, auch wenn sie noch darunter bleibt
        // (vorher: der Vorschlag des Coaches «1h 50m statt 1h 30m» endete mit «Dauer 2h–6h»); der Rückweg des Coaches darf auch wieder auf die kurze Dauer
        const unten = hand ? Math.min(B.min, L[i].dauer) : Math.min(B.min, 20);
        if (!isNum(a.dauer) || a.dauer < unten || a.dauer > B.max) { f = `Dauer ${ZEIT.min(unten)}–${ZEIT.min(B.max)}`; break; }
        // V9.99.146: wechselt dabei die Vorlage (FatMax → Grundlage), steht die Einheit weiter für die des Vorschlags – sonst stellte das Umplanen diese daneben (zwei Rad-Einheiten am Tag)
        const war = vor !== L[i].vorlage ? stehtFuer(L[i]) : null;
        L[i] = Object.assign({}, L[i], { vorlage: vor, dauer: a.dauer }, a.dauer < B.min ? { quelle: "vorschlag", anker: true } : { quelle: L[i].quelle === "vorschlag" ? "eigen" : L[i].quelle }, war && war !== vor ? { statt: war } : null);
        break;
      }
      case "verschieben": {
        f = darf(a.date) || darf(a.nach) || (a.date === a.nach ? "gleicher Tag" : null); if (f) break;
        const i = finde(a.date, a.uid); if (i < 0) { f = "Einheit nicht gefunden"; break; }
        if (liste(a.date)[i].gesperrt && !hand) { f = GESPERRT_E; break; }
        const [x] = liste(a.date).splice(i, 1); liste(a.nach).push(Object.assign({}, x, { anker: true }));   // V9.2: von Hand verschoben = Anker am neuen Tag
        // V9.99.146 koppel-mit-rad-1.0: der Koppellauf zieht mit seiner Ausfahrt um
        if (/^rad_/.test(x.vorlage || "") && !liste(a.date).some((y) => /^rad_/.test(y.vorlage || ""))) { const k = liste(a.date).findIndex((y) => y.vorlage === "lauf_koppel" && !y.gesperrt); if (k >= 0) { const [kl] = liste(a.date).splice(k, 1); liste(a.nach).push(Object.assign({}, kl, { anker: true })); } }
        break;
      }
      case "einheit": {                                                // V7.3 einheit-felder-1.0: Uhrzeit, Sperre, Metrik, drinnen, Einfahren, Pausen
        f = darf(a.date); if (f) break;
        const L = liste(a.date), i = finde(a.date, a.uid); if (i < 0) { f = "Einheit nicht gefunden"; break; }
        const F = a.felder || {}, alt = L[i], neu = Object.assign({}, alt);
        if (alt.gesperrt && F.gesperrt !== false && !hand) { f = GESPERRT_E; break; }
        for (const [k, v] of Object.entries(F)) {
          if (!V66.FELDER[k]) { f = "unbekanntes Feld"; break; }
          const g = V66.feldPruefen(k, v); if (g) { f = g; break; }
          // drinnen = false bleibt (einheit-felder-1.1: ausdrücklich draussen, auch in einer Indoor-Phase); sonst entfernt false/null das Feld
          if (v == null || (v === false && k !== "drinnen") || (k === "pausen" && v === 50)) delete neu[k]; else neu[k] = v;
        }
        if (f) break;
        if ((neu.ein_min != null || neu.pausen != null || neu.drinnen || neu.pool != null) && neu.quelle === "bibliothek") { f = "Bibliothek: Ablauf wie im Enduco-Workout"; break; }
        if (neu.pool != null && sportVon(neu) !== "schwimm") { f = "Bahnlänge nur beim Schwimmen"; break; }
        // Inhalt geändert (Einfahren, Pausen, drinnen) = eigene Einheit wie beim Ändern der Dauer; Uhrzeit, Sperre und Metrik lassen die Quelle
        if (neu.quelle === "vorschlag" && ["ein_min", "pausen", "drinnen"].some((k) => neu[k] !== alt[k])) neu.quelle = "eigen";
        L[i] = neu;
        break;
      }
      case "ersetzen": {                                               // V8.3 tagescoach-1.0: Einheit durch eine andere ersetzen (gleiche Kennung) – angenommener Vorschlag
        f = darfAuto(a.date); if (f) break;
        const L = liste(a.date), i = finde(a.date, a.uid); if (i < 0) { f = "Einheit nicht gefunden"; break; }
        if (L[i].gesperrt) { f = GESPERRT_E; break; }
        const s = Object.assign({ quelle: "eigen" }, a.einheit || {}, { uid: a.uid });
        delete s.gesperrt; delete s.statt;
        f = V66.einheitPruefen(s); if (f) break;
        // V9.2 umplanen-1.0: die neue Einheit steht weiter für die ersetzte Vorschlags-Einheit (sonst käme diese beim Umplanen zurück)
        const war = stehtFuer(L[i]); if (war && war !== s.vorlage) s.statt = war;
        // V9.89.0 nachholen-eigen-1.0: Ersetzt eine Einheit einer anderen Vorlage die bisherige (angenommenes Nachholen einer ausgefallenen Schlüsseleinheit), ist sie
        // eigen – als «Vorschlag» wäre sie kein Anker, und das Umplanen davor verwarf sie gleich wieder (der Vorschlag galt als angenommen, im Plan änderte sich nichts).
        // Das Zurückholen (die ersetzte Einheit selbst, gleiche Vorlage wie `statt`) bleibt ein Vorschlag.
        if (s.quelle === "vorschlag" && !(war && war === s.vorlage)) s.quelle = "eigen";
        L[i] = s;
        break;
      }
      case "wechseln": {                                               // V9.99.130 intensitaet-aendern-1.0 (Silas 20.12.2026): du änderst die Intensität einer Einheit (andere Vorlage derselben Sportart, gleiche Kennung)
        f = darf(a.date); if (f) break;
        const L = liste(a.date), i = finde(a.date, a.uid); if (i < 0) { f = "Einheit nicht gefunden"; break; }
        const alt = L[i]; if (alt.gesperrt && !hand) { f = GESPERRT_E; break; }
        const s = Object.assign({ quelle: "eigen" }, a.einheit || {}, { uid: a.uid });
        for (const k of ["uhrzeit", "metrik", "drinnen", "pool", "gesperrt"]) if (alt[k] != null && s[k] == null) s[k] = alt[k];      // Termin, Metrik, drinnen, Bahnlänge und deine Sperre bleiben
        f = V66.einheitPruefen(s); if (f) break;
        if (sportVon(s) !== sportVon(alt)) { f = "andere Sportart – dafür löschen und neu planen"; break; }
        const war = stehtFuer(alt); if (war && war !== s.vorlage) s.statt = war;      // steht weiter für die Einheit des Vorschlags (wie «ersetzen»)
        L[i] = s;
        break;
      }
      case "aktivitaet": {                                             // V7.7 aktivitaet-plan-1.0: Aktivität draussen in eine gespeicherte Woche
        f = darfAuto(a.date); if (f) break;
        const s = Object.assign({}, a.einheit, { quelle: "eigen" });
        f = V66.einheitPruefen(s); if (f) break;
        if (!(EXTRA[s.vorlage] && EXTRA[s.vorlage].draussen)) { f = "keine Aktivität draussen"; break; }
        festhalten();
        for (const d of wochenTage()) if (E.tage[d] && Array.isArray(E.tage[d].einheiten)) E.tage[d].einheiten = E.tage[d].einheiten.filter((x) => x.uid !== s.uid && !(d === a.date && aktSpec(x)));   // bisherige Fassung
        liste(a.date).unshift(s);
        // V9.99.132: mit dem unverteilten Vorschlag (ctx.roh) ersetzt schon dieser die Rad- bzw. Lauf-Stunden (V77.einplanen); hier nochmals zu ersetzen hätte die Woche doppelt gekürzt bzw. wieder aufgefüllt
        if (typeof ctx.ersetzen === "function" && typeof ctx.roh !== "function") ctx.ersetzen(E, a);   // Ersatz von Rad- bzw. Lauf-Einheiten ab heute (V77.ersetzenGespeichert)
        // der Tag gehört der Aktivität, Vortag und Tag danach ohne harte Einheit an Land; V9.2: umplanen statt anpassen (mit Vorschlag), sonst wie bisher
        if (ctx.verf) f = typeof ctx.roh === "function" ? umplanen(E, ctx) : anpassen(E, ctx);
        break;
      }
      case "aktivitaet_weg": {                                         // V7.7: Aktivität aus der gespeicherten Woche nehmen (Ersetztes kommt mit «Neu berechnen» zurück)
        f = darfAuto(a.date); if (f) break;
        const uid = "akt-" + a.date;
        for (const d of wochenTage()) if (E.tage[d] && Array.isArray(E.tage[d].einheiten)) E.tage[d].einheiten = E.tage[d].einheiten.filter((x) => x.uid !== uid && !(d === a.date && aktSpec(x)));
        break;
      }
      case "sperren": f = !inWoche(a.date) ? "nicht in dieser Woche" : a.date < ctx.heute ? "vergangen – nur lesen" : null; if (!f) tag(a.date).gesperrt = true; break;
      case "entsperren": f = !inWoche(a.date) ? "nicht in dieser Woche" : null; if (!f) tag(a.date).gesperrt = false; break;
      case "verwerfen": case "neuberechnen":
        // V9.99.146 vergangenes-bleibt-1.0: mitten in der Woche zuerst festhalten, was schon war – sonst rechnete «Neu» auch die vergangenen Tage neu (am Mittwoch standen danach 1h 10m statt der gemachten 45m)
        if (ctx.verteilt && !E.ganz && ctx.heute > E.montag) festhalten();
        // V9.1 alles-neu-1.0 (Silas 20.11.2026): «Alles neu» gibt ab heute auch gesperrte Tage und gesperrte Einheiten frei, danach wie «Neu berechnen»
        if (a.art === "neuberechnen" && a.alles) for (const d of Object.keys(E.tage)) if (d >= ctx.heute && E.tage[d]) {
          E.tage[d].gesperrt = false;
          if (Array.isArray(E.tage[d].einheiten)) E.tage[d].einheiten = E.tage[d].einheiten.map((x) => (x && x.gesperrt ? Object.assign({}, x, { gesperrt: false }) : x));
        }
        f = neuBerechnen(E, ctx, tag);
        // V9.27 anpassen-grenzen-1.0 «Neu»: der beste Wochenplan (Vorschlag 1) – ist das nicht schon der Planer ohne Abweichung, wird er übernommen
        if (!f && a.optimal && typeof ctx.roh === "function") { const R = V66.vorschlaege(E, ctx); if (!R.fehler && R.liste.length && R.liste[0].k !== 0) { const B1 = R.liste[0]; for (const k of Object.keys(E)) delete E[k]; Object.assign(E, B1.E); E.verteilung = Object.assign({}, E.verteilung); delete E.verteilung.wahl; } }
        break;
      case "leeren":
        // V9.2: was aus dem Vorschlag kam, gilt als gestrichen – sonst füllte das nächste Umplanen die Tage wieder (zurück mit «Neu berechnen» oder «Ausgleichen»)
        for (let i = 0; i < 7; i++) {
          const d = add(E.montag, i); if (d < ctx.heute || (E.tage[d] && E.tage[d].gesperrt)) continue;
          for (const s of liste(d)) {
            if (!Array.isArray(E.gestrichen)) E.gestrichen = [];
            if (s.zusatz === true && typeof s.vorlage === "string") { if (E.gestrichen.length < 40) E.gestrichen.push({ vorlage: s.vorlage, date: d, zusatz: true }); continue; }   // V9.26.3: Zeit als Ziel setzt sie nicht wieder ein
            const id = ursprungVon(E, ctx, d, s);                                                          // V9.26.3: umbenannte Einheit → Streichung gilt der Einheit des Vorschlags
            if (id && E.gestrichen.length < 40) E.gestrichen.push({ vorlage: id, date: d });
          }
          if (E.gestrichen && !E.gestrichen.length) delete E.gestrichen;
          tag(d).einheiten = [];
        }
        break;
      case "festhalten": festhalten(); break;
      // V9.2 umplanen-1.0: «anpassen» (V9.1.1) entfällt – beide rechnen die ganze Woche aus ihren Eingaben neu; ohne Vorschlag (ctx.roh) wie bisher
      case "umplanen": case "anpassen":
        festhalten();
        f = typeof ctx.roh === "function" ? (a.weiter ? weiterVorschlag(E, ctx) : umplanen(E, ctx, { ausgleichen: !!a.ausgleichen, frei: Array.isArray(a.frei) ? new Set(a.frei) : null, keinNeu: Array.isArray(a.keinNeu) ? new Set(a.keinNeu) : null })) : anpassen(E, ctx);   // V9.27: weiter = nächster Wochenplan; V9.99.120: frei = Tage der Handänderung
        break;
      case "erholung": festhalten(); f = erholungRest(E, ctx, tag); break;   // V7.4 eigenplan-1.2: «Woche anpassen?» nach mehreren Tagen «vorsichtig»
      case "gross":                                                           // V9.99.143 grosser-tag-1.0: nach einem sehr grossen Tag die nächsten Tage locker (danach rechnet «umplanen», das V66.nachGross anwendet)
        if (!a.gross || !ISO_RE.test(String(a.gross.tag || "")) || !V66.GROSS[a.gross.stufe]) { f = "Kein grosser Tag angegeben"; break; }
        festhalten(); E.gross = { tag: a.gross.tag, stufe: a.gross.stufe, bis: add(a.gross.tag, V66.GROSS[a.gross.stufe].tage.length), am: ctx.jetzt || new Date().toISOString() };
        break;
      case "erholung_weg":                                                    // V9.99.141 erholung-zurueck-1.0: wieder normal planen (danach rechnet «umplanen» den Rest neu); gemerkt, damit die Seite diese Woche nicht nochmals umstellt
        if (!E.erholung && !a.nach) { f = "Diese Woche ist keine Erholungswoche der Ampel"; break; }                 // nach: die nachgeholte Erholungswoche (erholung-nachholen-1.0)
        festhalten(); delete E.erholung; E.erholung_aus = { am: ctx.jetzt || new Date().toISOString() };
        break;
      default: f = "unbekannte Aktion";
    }
    if (f) return { fehler: f, eintrag: eintrag || null };
    if (!E.ganz) for (const d of Object.keys(E.tage)) {           // Tage, die wieder genau dem Vorschlag entsprechen, folgen ihm wieder; Tage ohne Änderung weglassen
      const t = E.tage[d];
      if (Array.isArray(t.einheiten) && ctx.vorschlag && JSON.stringify(t.einheiten) === JSON.stringify(vorschlagGespeichert(d, ctx.vorschlag(d)))) t.einheiten = null;
      if (!t.gesperrt && t.einheiten == null) delete E.tage[d];
    }
    E.v = V66.VERSIONS.eigenplan; E.geaendert = ctx.jetzt || new Date().toISOString();
    return { eintrag: E };
  };

  /* ---------------- Verfügbarkeit (verfuegbarkeit-1.0) ---------------- */
  V66.VF_SPORT = ["schwimm", "rad", "lauf"];
  /* V9.99.132 verfuegbarkeit-draussen-1.0 (Silas 22.12.2026: «am Dienstag nur Langlauf, Skitour … und danach machst du ein Training»): ein Tag kann statt der drei Sportarten nur Aktivitäten draussen
     erlauben – draussen: [Arten], sport: [] –, die Seite plant das Training dazu (V77.ausVerfuegbarkeit) und legt den Rest der Woche auf die anderen Tage. */
  V66.VF_DRAUSSEN = ["skitour", "langlauf", "trail", "wandern"];
  V66.VF_DRAUSSEN_MIN = 60;
  /** Aktivitäten draussen, die an einem Tag allein gehen (Liste) oder null. */
  V66.vfDraussen = (v) => (v && Array.isArray(v.draussen) && v.draussen.length && v.min !== 0 ? v.draussen : null);
  /** «Kein Training» laut Verfügbarkeit: keine Zeit oder keine Sportart – und auch nichts draussen. */
  V66.vfKein = (v) => !!v && (v.min === 0 || (Array.isArray(v.sport) && !v.sport.length && !V66.vfDraussen(v)));
  V66.VF_MAX = 720;                                                     // höchstens 12 h an einem Tag
  const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
  /** Wochentag 1 = Montag … 7 = Sonntag. */
  V66.wtNr = (iso) => ((new Date(Date.parse(iso + "T12:00:00Z")).getUTCDay() + 6) % 7) + 1;
  /** Prüft einen Verfügbarkeits-Eintrag (gleiche Regeln wie merge_daily.verfuegbarkeit_pruefen) → Fehlertext oder null.
   *  Je Tag { id «vf-JJJJ-MM-TT», art «tag», date } oder je Wochentag { id «vf-wt-1» … «vf-wt-7», art «wochentag», wt }; dazu min (null = Zeit
   *  offen, sonst 0–720 in 5-min-Schritten) und sport (null = alle, sonst Liste aus schwimm/rad/lauf, leer = kein Training) oder entfernt: true. */
  V66.vfPruefen = function (e) {
    if (!e || typeof e !== "object") return "kein Eintrag";
    if (e.art === "wochentag") {
      if (!(Number.isInteger(e.wt) && e.wt >= 1 && e.wt <= 7)) return "Wochentag 1–7";
      if (e.id !== "vf-wt-" + e.wt) return "ID passt nicht zum Wochentag";
    } else if (e.art === "tag") {
      if (!ISO_RE.test(String(e.date || "")) || isNaN(Date.parse(e.date + "T12:00:00Z"))) return "kein Datum";
      if (e.id !== "vf-" + e.date) return "ID passt nicht zum Datum";
    } else return "unbekannte Art";
    if (e.entfernt === true) return null;
    if (e.min != null && !(Number.isInteger(e.min) && e.min >= 0 && e.min <= V66.VF_MAX && e.min % 5 === 0)) return "Zeit 0–12 h in 5-min-Schritten";
    if (e.sport != null && !(Array.isArray(e.sport) && e.sport.every((x) => V66.VF_SPORT.includes(x)) && new Set(e.sport).size === e.sport.length)) return "unbekannte Sportart";
    if (e.draussen !== undefined) {                                      // verfuegbarkeit-draussen-1.0
      if (!(Array.isArray(e.draussen) && e.draussen.length && e.draussen.every((x) => V66.VF_DRAUSSEN.includes(x)) && new Set(e.draussen).size === e.draussen.length)) return "unbekannte Aktivität draussen";
      if (!(Array.isArray(e.sport) && !e.sport.length)) return "entweder Sportarten oder Aktivitäten draussen";
      if (e.min != null && e.min < V66.VF_DRAUSSEN_MIN) return "Draussen braucht mindestens 1 h";
    }
    return null;
  };
  /** Verfügbarkeit je Datum aus den Einträgen (mehrere Listen: Daten, darüber die noch nicht eingespielten auf dem Gerät; spätere gewinnen).
   *  Ein Tag geht vor seinem Wochentag. → f(date) = { min, sport, quelle «tag»|«wochentag», id } oder null; f.leer = nichts festgelegt. */
  V66.verfuegbarkeit = function (...listen) {
    const m = new Map();
    for (const L of listen) for (const e of L || []) if (e && typeof e.id === "string" && !V66.vfPruefen(e)) m.set(e.id, e);
    const f = (date) => {
      if (!ISO_RE.test(String(date || ""))) return null;
      const t = m.get("vf-" + date), w = m.get("vf-wt-" + V66.wtNr(date)), e = t && !t.entfernt ? t : w && !w.entfernt ? w : null;
      return e ? Object.assign({ min: e.min == null ? null : e.min, sport: Array.isArray(e.sport) ? e.sport.slice() : null, quelle: e.art, id: e.id }, e && e.draussen ? { draussen: e.draussen.slice(), am: e.geaendert || null } : null) : null;
    };
    f.leer = ![...m.values()].some((e) => !e.entfernt);
    f.eintrag = (id) => m.get(id) || null;
    return f;
  };
  /** Eintrag bauen: ziel = { date } oder { wt }; wert = { min, sport } oder null (= zurücksetzen). */
  V66.vfEintrag = function (ziel, wert, jetzt) {
    const base = ziel && ziel.date ? { id: "vf-" + ziel.date, art: "tag", date: ziel.date } : { id: "vf-wt-" + ziel.wt, art: "wochentag", wt: ziel.wt };
    return Object.assign(base, wert ? { min: wert.min == null ? null : wert.min, sport: wert.sport == null ? null : wert.sport.slice() } : { entfernt: true }, wert && Array.isArray(wert.draussen) && wert.draussen.length ? { sport: [], draussen: wert.draussen.slice() } : null,
      { v: V66.VERSIONS.verfuegbarkeit, geaendert: jetzt || new Date().toISOString() });
  };
  /** V7.6.2 kurs-1.0: an Kurstagen (Dienstag, bis zum letzten Kurstag; ohne Datum jeder Dienstag) nur Schwimmen, wenn so eingestellt. Die Zeit bleibt
   *  die des Tages; «Kein Training» und eine Verfügbarkeit ohne Schwimmen gehen vor (so, wie du sie gesetzt hast). kurs = { nur, bis, von }. */
  V66.mitKurs = function (verf, kurs) {
    if (!kurs || !kurs.nur) return verf;
    const kursTag = (d) => ISO_RE.test(String(d || "")) && V66.wtNr(d) === 2 && (!kurs.bis || d <= kurs.bis) && (!kurs.von || d >= kurs.von) && !(kurs.aus || []).includes(d);      // V9.99.124 kurs-bloecke-1.0: auch der erste Kurstag; V9.99.153 kurs-ausfall-1.0
    const f = (d) => {
      const v = verf ? verf(d) : null;
      if (!kursTag(d) || (v && (v.min === 0 || (Array.isArray(v.sport) && !v.sport.includes("schwimm"))))) return v;
      return Object.assign({ min: null, quelle: null, id: null }, v || {}, { sport: ["schwimm"], kurs: true });
    };
    f.leer = false; f.eintrag = verf && verf.eintrag ? verf.eintrag : () => null; f.kursTag = kursTag;
    return f;
  };
  /** V9.90.0 trainingslager-1.0: an Lagertagen (von … bis) hat der Tag Zeit für alle drei Sportarten – die Standardwoche (Alltag, Arbeit) gilt dort nicht. «Kein Training» und ein von dir
   *  ausdrücklich gesetzter Tag mit Zeit und Sportarten (Eintrag für genau dieses Datum) gehen vor. lager = { von, bis } oder eine Liste davon (V9.92.0). */
  V66.mitLager = function (verf, lager) {
    const L = [].concat(lager || []).filter((l) => l && ISO_RE.test(String(l.von || "")) && ISO_RE.test(String(l.bis || "")));
    if (!L.length) return verf;
    const lagerTag = (d) => ISO_RE.test(String(d || "")) && L.some((l) => d >= l.von && d <= l.bis);
    const f = (d) => {
      const v = verf ? verf(d) : null;
      if (!lagerTag(d) || (v && (V66.vfKein(v) || v.art === "tag" || v.quelle === "tag"))) return v;
      return Object.assign({ quelle: null, id: null }, v || {}, { min: null, sport: null, lager: true, draussen: undefined });
    };
    f.leer = false; f.eintrag = verf && verf.eintrag ? verf.eintrag : () => null; f.kursTag = verf && verf.kursTag ? verf.kursTag : undefined; f.lagerTag = lagerTag;
    return f;
  };
  /** V9.99.1 status-1.0 (Silas 9.12.2026: Status wie enduco): ab dem Tag «ab» ist kein Training möglich (Krank, Verletzt, Trainingspause) – das gilt vor allem, auch vor einem von dir
   *  gesetzten Tag. Was nicht mehr passt, entfällt ohne Frage «Woche geht nicht auf» (M.frageDaten). st = { art, ab }. */
  V66.mitStatus = function (verf, st) {
    if (!st || st.art === "aktiv" || !ISO_RE.test(String(st.ab || ""))) return verf;
    const tag = (d) => ISO_RE.test(String(d || "")) && d >= st.ab;
    // V9.99.122 status-sport-1.0 (Plan-Prüfung 21.12.2026, 3.3: «Verletzt streicht auch das Schwimmen»): bei «Verletzt» kannst du die Sportarten wählen, die noch gehen – an diesen Tagen gilt die
    // Verfügbarkeit des Tages nur für sie (Zeit wie sonst; war dort kein Training, bleibt es so). Ohne Auswahl: kein Training, wie bisher.
    const geht = st.art === "verletzt" && Array.isArray(st.sport) ? st.sport.filter((x) => x === "schwimm" || x === "rad" || x === "lauf") : [];
    const kein = { min: 0, sport: [], quelle: "status", id: null, status: st.art };
    const f = (d) => {
      if (!tag(d)) return verf ? verf(d) : null;
      if (!geht.length) return Object.assign({}, kein);
      const v = verf ? verf(d) : null;
      if (v && (v.min === 0 || (Array.isArray(v.sport) && !v.sport.length))) return Object.assign({}, kein);
      const sp = Array.isArray(v && v.sport) ? v.sport.filter((x) => geht.includes(x)) : geht.slice();
      return sp.length ? Object.assign({}, v || {}, { sport: sp, quelle: "status", id: null, status: st.art, statusSport: geht.slice() }) : Object.assign({}, kein);
    };
    f.leer = false; f.eintrag = verf && verf.eintrag ? verf.eintrag : () => null; f.kursTag = verf && verf.kursTag ? verf.kursTag : undefined;
    f.lagerTag = verf && verf.lagerTag ? verf.lagerTag : undefined; f.statusTag = tag; f.status = Object.assign({ art: st.art, ab: st.ab }, geht.length ? { sport: geht.slice() } : null);
    return f;
  };
  /** V9.99.139 rueckkehr-sanft-1.0: an den ersten Tagen nach einer Krankheit (V75.sanftTage) höchstens so viele Minuten; ein von dir gesetzter Tag gilt weiter, weniger Zeit bleibt weniger. */
  V66.mitRueckkehr = function (verf, L) {
    if (!Array.isArray(L) || !L.length) return verf;
    const M = new Map(L.map((x) => [x.date, x.max])), hand = (v) => !!v && (v.art === "tag" || v.quelle === "tag");
    const f = (d) => { const v = verf ? verf(d) : null; if (!M.has(d) || hand(v) || V66.vfKein(v) || (v && isNum(v.min) && v.min <= M.get(d))) return v; return Object.assign({ sport: null, id: null }, v || {}, { min: M.get(d), quelle: "rueckkehr" }); };
    const st = verf && verf.statusTag ? verf.statusTag : null;
    f.leer = false; f.eintrag = verf && verf.eintrag ? verf.eintrag : () => null; f.kursTag = verf && verf.kursTag ? verf.kursTag : undefined; f.lagerTag = verf && verf.lagerTag ? verf.lagerTag : undefined;
    f.statusTag = (d) => M.has(d) || (st ? st(d) : false); if (verf && verf.status) f.status = verf.status;
    return f;
  };
  /* ---------------- grosser-tag-1.0 (V9.99.143, Silas 23.12.2026: «ich schaue spontan, ob ich den Everesting mache») ----------------
     Nach einem sehr grossen Tag (alle Ausdauer-Einheiten des Tages zusammen) sollen die nächsten Tage locker sein, ohne dass er vorher eingetragen war. Die Seite fragt (Karte in js/v74-ui.js), sie ändert nichts von
     selbst. Stufen und Minuten sind eigene Festlegungen. gross: ab 6 h oder TL 300 → zwei Tage; riesig: ab 9 h oder TL 450 → vier Tage, an den ersten zwei kein Laufen, der lange Lauf der Woche höchstens 75 min.
     In der Woche des grossen Tages ist die lange Ausfahrt damit gemacht. */
  V66.GROSS = { gross: { h: 6, tl: 300, tage: [45, 60], ohneLauf: 1 }, riesig: { h: 9, tl: 450, tage: [40, 45, 60, 60], ohneLauf: 2, langLauf: 75, ohneHart: 6 }, langRad: 75, zwei: { h: 9, tl: 450, je_h: 2 } };      // zwei-grosse-1.0 (V9.99.145): zwei Tage hintereinander, je ab 2 h, zusammen ab 9 h oder TL 450 = Stufe «gross», vom zweiten Tag an
  const montagVon = (d) => add(d, -((new Date(Date.parse(d + "T12:00:00Z")).getUTCDay() + 6) % 7));
  /** o = { heute, aktivitaeten (mit dur/mv in s, tss, sport), rennen [{ date, prio }] } → { tag, stufe, bis, h, tl, zwei? (h und tl beider Tage) } oder null. Nach A- und B-Rennen gilt nach-rennen-1.0. */
  V66.grosserTag = function (o) {
    if (!o || !ISO_RE.test(String(o.heute || ""))) return null;
    let best = null; const Z = V66.GROSS.zwei, renntag = (d) => (o.rennen || []).some((r) => r && r.date === d && r.prio !== "C");
    const wert = (d) => { const A = (o.aktivitaeten || []).filter((a) => a && a.date === d && !["kraft", "mobility"].includes(a.sport)); return { h: A.reduce((n, a) => n + (isNum(a.mv) ? a.mv : isNum(a.dur) ? a.dur : 0), 0) / 3600, tl: A.reduce((n, a) => n + (isNum(a.tss) ? a.tss : 0), 0) }; };
    for (let k = 0; k <= V66.GROSS.riesig.tage.length; k++) {
      const d = add(o.heute, -k); if (renntag(d)) continue;
      let { h, tl } = wert(d), stufe = ["riesig", "gross"].find((s) => h >= V66.GROSS[s].h || tl >= V66.GROSS[s].tl), zwei = false;
      if (!stufe && h >= Z.je_h && !renntag(add(d, -1))) { const v = wert(add(d, -1)); if (v.h >= Z.je_h && (h + v.h >= Z.h || tl + v.tl >= Z.tl)) { stufe = "gross"; zwei = true; h += v.h; tl += v.tl; } }
      if (!stufe) continue;
      const bis = add(d, V66.GROSS[stufe].tage.length); if (o.heute > bis || (best && best.bis >= bis)) continue;
      best = Object.assign({ tag: d, stufe, bis, h, tl: Math.round(tl) }, zwei ? { zwei: true } : null);
    }
    return best;
  };
  /** test-nach-gross-1.0 (V9.99.146): riesige Tage (ab 9 h oder TL 450, z. B. Everesting) von … bis für den Testplan: wie nach einem Rennen in den 7 Tagen danach kein Stufentest – die Beine sind noch müde, die
   *  Werte kämen zu tief heraus. Vorher blieb der Stufentest am Samstag, fünf Tage nach 11 h Rad. → [{ date, name, short, prio: "C", gross: true }] */
  V66.riesigeTage = function (acts, von, bis) {
    const M = new Map(), R = V66.GROSS.riesig;
    for (const a of acts || []) { if (!a || !a.date || a.date < von || a.date > bis || ["kraft", "mobility"].includes(a.sport)) continue; const m = M.get(a.date) || { h: 0, tl: 0 }; m.h += (isNum(a.mv) ? a.mv : isNum(a.dur) ? a.dur : 0) / 3600; m.tl += isNum(a.tss) ? a.tss : 0; M.set(a.date, m); }
    return [...M].filter(([, m]) => m.h >= R.h || m.tl >= R.tl).map(([d]) => ({ date: d, name: "sehr grosser Tag", short: "sehr grosser Tag", prio: "C", gross: true }));
  };
  /** Letzter Tag, an dem ein grosser Tag den Plan noch ändert (lockere Tage bzw. Tage ohne harte Einheit an Land). */
  V66.grossEnde = (G) => { const S = G && V66.GROSS[G.stufe], b = G && (G.bis || (S ? add(G.tag, S.tage.length) : null)), h = S && S.ohneHart ? add(G.tag, S.ohneHart) : null; return h && (!b || h > b) ? h : b; };
  V66.grossText = (G, selbe) => `Nach dem grossen Tag vom ${TAG_LANG[V66.wtNr(G.tag) - 1]}: bis ${TAG_LANG[V66.wtNr(G.bis || add(G.tag, V66.GROSS[G.stufe].tage.length)) - 1]} nur Lockeres, höchstens ${Math.max(...V66.GROSS[G.stufe].tage)} min am Tag${V66.GROSS[G.stufe].ohneHart ? `, bis ${TAG_LANG[V66.wtNr(add(G.tag, V66.GROSS[G.stufe].ohneHart)) - 1]} nichts Hartes auf dem Rad und beim Laufen` : ""}${selbe ? "; die lange Ausfahrt ist damit gemacht" : ""}`;
  /** Wendet G = { tag, stufe } auf die Tage an. Eigenes, Gesperrtes, Tests, Schwimmkurs, Aktivitäten draussen, feste Tage und Renntage bleiben. Mehrfaches Anwenden ändert nichts mehr. → { tage, geaendert: [{ date, titel, dauer, neu }] } */
  V66.nachGross = function (tage, G, o) {
    const S = G && G.tag ? V66.GROSS[G.stufe] : null, geaendert = [];
    if (!S || !Array.isArray(tage)) return { tage, geaendert };
    const bau = (id, dauer) => { const B = V66.bereich(id); return B && dauer >= B.min ? V66.einheit({ vorlage: id, dauer: Math.min(B.max, r5(dauer)), quelle: "vorschlag" }, o || {}) : null; };
    const bleibt = (e) => istEigen(e) || e.id === "schwimm_kurs" || e.art === "test" || !!e.test || e.art === "draussen";
    const out = tage.map((t) => {
      const k = Math.round((Date.parse(t.date) - Date.parse(G.tag)) / 864e5), L = t.einheiten || [];
      if (k < 1 || t.fest || t.gesperrt || t.rennen || !L.length) return t;
      const max = S.tage[k - 1], selbeWoche = montagVon(t.date) === montagVon(G.tag), notiz = (e, n) => { if (!n || n.id !== e.id || n.dauer !== e.dauer) geaendert.push({ date: t.date, titel: e.titel, dauer: e.dauer, neu: n || null }); return n; };
      let neu;
      // gross-ohne-hart-1.0 (V9.99.153, Everesting am 28.12.2026): nach einem riesigen Tag auch am 5. und 6. Tag nichts Hartes an Land; vorher blieb ein verschobenes VO2max am Samstag stehen
      const ruhig = !!S.ohneHart && k <= S.ohneHart;
      if (max == null) neu = !selbeWoche && !ruhig ? L : L.map((e) => (bleibt(e) ? e : ruhig && hart(e) && ["rad", "lauf"].includes(e.sport) ? notiz(e, bau(e.sport === "rad" ? "rad_locker" : "lauf_locker", Math.min(e.dauer, 60))) : !selbeWoche ? e : e.sport === "rad" && e.art === "lang" ? notiz(e, bau("rad_locker", Math.min(e.dauer, V66.GROSS.langRad)))
        : S.langLauf && e.sport === "lauf" && e.art === "lang" && e.dauer > S.langLauf ? notiz(e, bau(e.id, S.langLauf) || bau("lauf_locker", S.langLauf)) : e)).filter(Boolean);
      else {
        let frei = max - L.filter((e) => bleibt(e) && e.id !== "schwimm_kurs").reduce((n, e) => n + (e.dauer || 0), 0), hatRad = false;
        const rang = (e) => (bleibt(e) ? 0 : e.sport === "schwimm" ? 1 : e.sport === "rad" ? 2 : 3), kurs = L.some((e) => e.id === "schwimm_kurs"), M = new Map();
        for (const e of L.slice().sort((x, y) => rang(x) - rang(y))) {
          if (bleibt(e)) { M.set(e, e); continue; }
          let n = null;
          if (kurs || e.art === "kraft" || e.sport === "kraft") n = null;                                             // neben dem Kurs nichts mehr, keine Kraft
          else if (e.sport === "schwimm") n = !hart(e) && e.dauer <= Math.min(45, frei) ? e : bau("schwimm_locker", Math.min(e.dauer, 45, frei));
          else { const lauf = e.sport === "lauf" && k > S.ohneLauf, id = lauf ? "lauf_locker" : "rad_locker"; if (lauf || !hatRad) n = (e.id === id || (e.art === "locker" && e.sport === (lauf ? "lauf" : "rad") && !hart(e))) && e.dauer <= frei ? e : frei >= 30 ? bau(id, Math.min(e.dauer, frei)) : null; }
          if (n) { frei -= n.dauer; if (n.sport === "rad") hatRad = true; }
          M.set(e, notiz(e, n));
        }
        neu = L.map((e) => M.get(e)).filter(Boolean);
      }
      return Object.assign({}, t, { einheiten: neu, ruhetag: neu.length ? t.ruhetag : true });
    });
    return { tage: out, geaendert };
  };
  /** V9.99.21 urlaub-1.0 (Silas 10.12.2026: «Urlaub mit Von/Bis»): an Urlaubstagen { von, bis } ist kein Training möglich (Zeit 0, keine Sportart). Ein Tag, den Silas von Hand
   *  auf eine Zeit gesetzt hat (quelle «tag»), gilt weiter. Wie beim Status entfällt, was nicht mehr passt, ohne Frage «Woche geht nicht auf» (statusTag); nach drei oder mehr freien
   *  Tagen greift der Wiedereinstieg (wiedereinstieg-1.1), auch über die Wochengrenze (quelle «urlaub» zählt wie «tag»). Aussen um mitStatus legen. */
  V66.mitUrlaub = function (verf, U) {
    const L = (Array.isArray(U) ? U : []).filter((u) => u && ISO_RE.test(String(u.von || "")) && ISO_RE.test(String(u.bis || "")));
    if (!L.length) return verf;
    const hand = (v) => !!v && (v.art === "tag" || v.quelle === "tag");
    const frei = (d) => ISO_RE.test(String(d || "")) && L.some((u) => d >= u.von && d <= u.bis) && !hand(verf ? verf(d) : null);
    const f = (d) => (frei(d) ? { min: 0, sport: [], quelle: "urlaub", id: null } : verf ? verf(d) : null);
    const st = verf && verf.statusTag ? verf.statusTag : null;
    f.leer = false; f.eintrag = verf && verf.eintrag ? verf.eintrag : () => null; f.kursTag = verf && verf.kursTag ? verf.kursTag : undefined;
    f.lagerTag = verf && verf.lagerTag ? verf.lagerTag : undefined; f.urlaubTag = frei; f.statusTag = (d) => frei(d) || (st ? st(d) : false);
    if (verf && verf.status) f.status = verf.status;
    return f;
  };
  /** Kurztext: «1:30 h · Rad, Laufen», «kein Training», «Zeit offen · Schwimmen». */
  const SPW = { schwimm: "Schwimmen", rad: "Rad", lauf: "Laufen" };
  V66.vfText = function (v) {
    if (!v) return "nicht festgelegt";
    if (V66.vfKein(v)) return "kein Training";
    const dr = V66.vfDraussen(v);
    if (dr) return `${v.min == null ? "Zeit offen" : ZEIT.min(v.min)} · nur ${dr.map((x) => EXTRA[x].titel).join(", ")}`;
    const z = v.min == null ? "Zeit offen" : ZEIT.min(v.min);
    return `${z} · ${v.sport ? v.sport.map((x) => SPW[x]).join(", ") : "alle Sportarten"}${v.kurs ? " (Schwimmkurs)" : ""}`;
  };

  /* ---------------- Verteilen nach der Verfügbarkeit (verfuegbarkeit-1.0) ---------------- */
  const ORTSFEST = new Set(["schwimm_kurs", "aktivierung", "test_rad", "test_lauf", "test_css"]);
  const istOrtsfest = (e) => !!e && (ORTSFEST.has(e.id) || e.art === "test" || !!e.test || e.art === "kraft" || e.art === "draussen");   // V7.6 Kraft, V7.7 Aktivität draussen bleiben am Tag
  const istEigen = (e) => !!e && (e.quelle === "eigen" || e.quelle === "bibliothek" || !!e.gesperrt || !!e.anker);   // V7.3: gesperrte Einheit bleibt am Tag; V9.2: Anker auch
  const hart = (e) => !!e && (!!e.schluessel || e.art === "schluessel_s");
  V66.hart = hart;
  /** V9.78.0 wetter-plan-1.0: Schwelle (Notenpunkte × Gewicht), höchstens so viele Änderungen je Woche, so viel Wochenwert darf eine Änderung kosten, höchstens so viele Tage weit. */
  V66.WETTER = { schwelle: 30, max: 2, verlust: 30, tage: 3 };
  /** Wie stark eine Einheit vom Wetter abhängt (0–1). Im Winter (November bis März) fährt Silas das Rad auf der Rolle: dann zählt das Wetter beim Laufen (lang 1, sonst 0,7);
   *  im Sommer bei der langen Ausfahrt (1, andere Rad-Einheiten 0,3) und etwas beim Laufen (lang 0,5, sonst 0,3). Alles andere (Schwimmen, Kraft, Rolle) 0. */
  V66.wetterGewicht = function (e, datum) {
    if (!e || !datum) return 0;
    const m = +String(datum).slice(5, 7), winter = m >= 11 || m <= 3;
    if (e.sport === "lauf") return winter ? (e.art === "lang" ? 1 : 0.7) : (e.art === "lang" ? 0.5 : 0.3);
    if (e.sport === "rad") return winter ? 0 : e.art === "lang" ? 1 : e.art === "koppel" ? 0 : 0.3;
    return 0;
  };
  /** V9.27 anpassen-grenzen-1.0 (Silas 29.11.2026): Tests (Stufentest, CSS-Test) sind keine festen Anker mehr – ein Test des Vorschlags geht auf einen Tag der Woche, an dem
   *  seine Sportart erlaubt und genug Zeit ist; fest bleibt nur, was Silas selbst gesetzt oder gesperrt hat (istEigen). */
  const istTest = (e) => !!e && (e.art === "test" || !!e.test);
  const testBeweglich = (e) => istTest(e) && !istEigen(e);
  const landTest = (e) => istTest(e) && e.sport !== "schwimm";                 // Rad-/Lauf-Stufentest: Regeln neben harten Einheiten an Land; der CSS-Test (Schwimmen) stört sie nicht
  V66.istTest = istTest;
  /** V9.2.1 umplanen-1.1: bindet der letzte Tag der Woche davor den Montag (harte Einheit an Land, Krafttraining, Aktivität draussen ab 2 h)? */
  V66.vortagBindet = (L) => Array.isArray(L) && L.some((x) => x && ((hart(x) && (x.sport === "rad" || x.sport === "lauf")) || x.sport === "kraft" || V66.draussenBindet(x) || landTest(x)));   // V9.73.0 testumfeld-1.0: auch ein Rad-/Lauf-Test am Sonntag davor (Erholung am Montag)
  /** V7.6 verfuegbarkeit-1.1: bevorzugte Tage für lange Einheiten (Planeinstellungen «pe-lang») → Liste der Wochentage oder null (keine Wahl). */
  const langTage = (opt, sport) => { const L = opt && opt.lang && opt.lang[sport]; return Array.isArray(L) && L.length ? L : null; };
  const PRIO = (e) => (istTest(e) ? -1 : hart(e) ? 0 : e.art === "lang" ? 1 : e.art === "koppel" ? 3 : 2);   // V9.27: Tests zuerst (sie brauchen den ruhigsten Tag)
  V66.LANG_UMBENENNEN = 0.5;                                           // V9.11: darunter wird eine lange Einheit nicht still zu «Grundlage», dann fragt die Seite
  V66.LANG_ANTEIL = 0.75;                                              // V9.11: eine lange Einheit wird höchstens um ein Viertel gekürzt
  V66.TAGESMAX = 2;                                                    // V9.11 tagesregel-1.0, V9.99.117 tagesregel-2.0: an jedem Tag höchstens 2 Einheiten (Koppellauf zählt zur Ausfahrt)
  const TAGW = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
  const TAG_LANG = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
  const wtK = (iso) => TAGW[V66.wtNr(iso) - 1];
  /** Kürzeste sinnvolle Dauer: lockere und lange Einheiten bis zur kürzesten Vorlage, Schlüsseleinheiten in der kurzen Fassung. */
  // V9.99.118 grundlage-rotation-1.0: eine Form der Grundlage (FatMax-Intervalle, FatMax beim Laufen, Z1), die unter ihre Mindestdauer gekürzt werden müsste, wird zur einfachen lockeren Einheit derselben
  // Sportart (Mindestdauer 30 bzw. 20 min) – sie entfällt nicht, nur weil die Form mehr Zeit braucht. Gilt nur für Vorschläge, nie für Einheiten, die du selbst gewählt hast.
  const GRUND_BASIS = { rad_fatmax_int: "rad_locker", rad_z1: "rad_locker", rad_tf_wechsel: "rad_locker", lauf_fatmax_int: "lauf_locker", lauf_fatmax: "lauf_locker", lauf_z1: "lauf_locker" };
  function minDauer(e) {
    const id0 = e.vorlage || e.id, B = V66.bereich(GRUND_BASIS[id0] && !istEigen(e) ? GRUND_BASIS[id0] : id0);
    if (!B || B.fest || istEigen(e)) return e.dauer;
    if (e.art === "schluessel") return Math.min(e.dauer, V64.einheit(e.id, { kurz: true }).dauer);
    // V9.11 tagesregel-1.0: eine lange Einheit bleibt lang – nicht unter drei Viertel ihrer Dauer (Aufnahme 22:36: «Lange Ausfahrt» von 3:40 auf 1:30 gekürzt)
    if (e.art === "lang") return Math.min(e.dauer, Math.max(B.min, Math.ceil((V66.LANG_ANTEIL * e.dauer) / 5) * 5));
    return Math.min(e.dauer, B.min);
  }
  /** Einheit kürzer neu bauen (gleiche Vorlage, Merkmale bleiben); null, wenn das nicht geht. */
  function kuerzer(e, d, o) {
    const Bf = V66.bereich(e.vorlage || e.id), id = GRUND_BASIS[e.id] && !istEigen(e) && Bf && d < Bf.min ? GRUND_BASIS[e.id] : e.id;      // grundlage-rotation-1.0: unter der Mindestdauer der Form → einfache lockere Einheit
    const b = V64.BAUSTEINE[id]; if (!b || b.fix || istEigen(e)) return null;
    let n;
    if (b.art === "schluessel") { n = V64.einheit(id, Object.assign({}, o, { kurz: true })); if (!n || n.dauer > d) return null; }
    else n = V64.einheit(id, Object.assign({}, o, { d: Math.max(5, Math.floor(d / 5) * 5) }));
    if (!n) return null;
    for (const k of ["check", "gekappt", "uid", "quelle", "vorlage", "drinnen", "vorTest", "spec", "statt"]) if (e[k] != null) n[k] = e[k];
    if (id !== e.id && e.vorlage != null) n.vorlage = id;
    if (e.check) n.ablauf = n.ablauf.concat((e.ablauf || []).filter((x) => /Kurzcheck/.test(x)));
    if (e.drinnen && !/drinnen/.test(n.titel)) n.titel += " (drinnen)";
    return n;
  }
  /**
   * Verteilt die Einheiten einer Woche nach deiner Verfügbarkeit (Zeit je Tag, erlaubte Sportarten). tage = [{ date, wt, ruhetag, rennen, notiz,
   * einheiten, fest }]; feste Tage (vergangen, gesperrt) bleiben, wie sie sind. Am Tag bleiben ausserdem Tests, der Schwimmkurs (fällt weg, wenn
   * Schwimmen an dem Tag nicht geht), die Aktivierung und eigene Einheiten. Die übrigen Einheiten (Vorschlag) kommen der Reihe nach – Schlüssel,
   * lang (mit Koppellauf), locker – auf einen erlaubten Tag mit genug Zeit: am eigenen Tag, wenn er passt, sonst der beste andere (nahe am
   * ursprünglichen Tag, harte Einheiten nicht an zwei Tagen hintereinander, nicht zweimal dieselbe Sportart, Ruhetag nur, wenn du dort Zeit
   * eingetragen hast). Passt eine Einheit nirgends ganz, wird sie gekürzt (bis zur kürzesten Vorlage bzw. kurzen Fassung), sonst entfällt sie –
   * beides gemeldet, nie still. In Rennwochen wird nichts verschoben. opt = { o (Bausteine: phase, css_s, kurz), verbraucht: [Vorlagen, die schon
   * an festen Tagen stehen], lang: { rad, lauf } (bevorzugte Wochentage für lange Einheiten), ctxE }. → { tage, protokoll: { verschoben, gekuerzt, weg, hinweise }, geaendert }
   * verfuegbarkeit-1.1 (V7.6): lange Einheiten bevorzugt an den gewählten Tagen (+80, sonst −20; eine Empfehlung, keine Pflicht); am Tag nach einem
   * Krafttraining keine harte Rad- oder Laufeinheit (kraft-plan-1.1) – passt sie an keinen anderen Tag, wird sie an ihrem Tag locker (gemeldet).
   * verfuegbarkeit-1.2 (V8.1, Silas' Frage vom 18.11.2026): harte Einheiten an Land (Rad, Laufen) nicht an zwei Tagen hintereinander – Abzug −100 je Seite
   * (bis 1.1 −20) und danach eine Runde, die eine der beiden auf einen Tag ohne harte Einheit an Land daneben verschiebt (auch eine, die an ihrem
   * eigenen Tag stand); geht das nicht, bleibt es und die Woche meldet es.
   */
  V66.verteilen = function (tage, verf, opt) {
    // V9.99.138 tausch-vor-streichen-1.0: zuerst ohne Platztausch (so entscheidet sich, ob eine Sportart ganz fehlt), dann mit, wenn etwas entfällt
    const r0 = verteilenKern(tage, verf, Object.assign({}, opt, { ohnePlatz: true })), r = !(opt && opt.ohnePlatz) && r0.protokoll.weg.length ? verteilenKern(tage, verf, opt) : r0;
    /* V9.99.131 wochenwunsch-1.0 (Silas 20.12.2026: «nur donnerstags schwimmen»): Darf eine Sportart nur an bestimmten Tagen stehen und hat sie dort keinen Platz bekommen, weil andere Einheiten schon da waren
       (z. B. «Rad nur am Di», dort steht ein harter Lauf), rechnet die Seite nochmals und setzt zuerst eine Einheit dieser Sportart auf einen ihrer Tage; die anderen weichen nach den üblichen Regeln aus.
       Nur, wenn die Sportart sonst in der ganzen Woche fehlte. */
    if (!verf || (opt && opt.zuerst) || !r || !Array.isArray(r.tage)) return r;
    const heute = (opt && opt.heute) || "", fehlt = V66.VF_SPORT.filter((sp) => {
      const da = (L) => (L || []).some((e) => e && e.sport === sp && !istEigen(e) && !istOrtsfest(e) && e.art !== "koppel");
      if (!tage.some((t) => !t.fest && da(t.einheiten)) && !da(((opt && opt.extra) || []).map((x) => x.e))) return false;      // nichts vorgesehen
      if (r0.tage.some((t) => (t.einheiten || []).some((e) => e.sport === sp))) return false;                                  // steht schon
      const V = tage.map((t) => ({ t, v: verf(t.date) }));
      return V.some(({ v }) => v && Array.isArray(v.sport) && !v.sport.includes(sp)) && V.some(({ t, v }) => !t.fest && !t.rennen && t.date >= heute && !(v && (v.min === 0 || (Array.isArray(v.sport) && !v.sport.includes(sp)))));
    });
    if (!fehlt.length) return r;
    const r2 = verteilenKern(tage, verf, Object.assign({}, opt, { zuerst: fehlt }));
    const hat = (x) => fehlt.some((sp) => x.tage.some((t) => (t.einheiten || []).some((e) => e.sport === sp)));
    return !hat(r2) ? r : hat(r) && r.protokoll.weg.length < r2.protokoll.weg.length ? r : r2;
  };
  function verteilenKern(tage, verf, opt) {
    opt = opt || {};
    const P = { verschoben: [], gekuerzt: [], weg: [], hinweise: [], zweiHart: [], zusammen: [], dritte: [], tausch: [], umfeld: [] };
    const T = (tage || []).map((t) => Object.assign({}, t, { einheiten: (t.einheiten || []).slice() }));
    if (!verf) return { tage: T, protokoll: P, geaendert: false };
    const V = T.map((t) => verf(t.date));
    // V9.99.122 rennwoche-haeufigkeit-1.0: das zusätzliche Schwimmen vor und in der Rennwoche (Häufigkeit halten, kurz am Vortag) entfällt an Tagen, an denen laut Verfügbarkeit nicht geschwommen werden kann
    // (Plan «nur Rad und Laufen»); Kurs, Eigenes und feste Einheiten bleiben. Feste Tage (Vortag zu Beginn der nächsten Woche) und die Rennwoche werden sonst nicht nach der Verfügbarkeit gefiltert.
    const ohneSchwimmen = (tg, prot, nurVor) => tg.forEach((t, i) => {
      const v = V[i]; if ((nurVor && !t.vorRennen) || !v || !Array.isArray(v.sport) || !v.sport.length || v.sport.includes("schwimm")) return;
      const weg = t.einheiten.filter((e) => e.sport === "schwimm" && !istEigen(e) && !istOrtsfest(e));
      if (!weg.length) return;
      for (const e of weg) prot.weg.push({ titel: e.titel, date: t.date, grund: "Schwimmen nicht verfügbar", id: e.id, dauer: e.dauer, sport: e.sport });
      t.einheiten = t.einheiten.filter((e) => !weg.includes(e)); if (!t.einheiten.length) t.ruhetag = true;
    });
    // V9.91.1 rennwoche-2.0: die zwei Tage vor einem Rennen zu Beginn der nächsten Woche (vorRennen) bleiben, wie sie sind. Mit nur C-Rennen ist es sonst eine normale
    // Woche nach Verfügbarkeit: am Renntag ist nichts zu verteilen, direkt davor und danach kommt nichts Hartes, Langes oder Verdichtetes hin (schutz)
    const nurC = T.some((t) => t.rennen) && T.every((t) => !t.rennen || t.rennen.prio === "C");
    if (nurC || (T.some((t) => t.vorRennen) && !T.some((t) => t.rennen))) {
      const renn = new Set(nurC ? T.filter((t) => t.rennen).map((t) => t.date) : []);
      const nah = (i) => nurC && !!((T[i - 1] && T[i - 1].rennen) || (T[i + 1] && T[i + 1].rennen));
      const verfR = renn.size ? (d) => (renn.has(d) ? { min: 0, sport: null, quelle: "rennen" } : verf ? verf(d) : null) : verf;
      const R = V66.verteilen(T.map((t, i) => Object.assign({}, t, { rennen: undefined, vorRennen: undefined, schutz: nah(i) || undefined }, t.vorRennen || (nurC && t.rennen) ? { fest: true } : {})), verfR, opt);
      R.tage = R.tage.map((t, i) => Object.assign({}, t, { rennen: T[i].rennen, vorRennen: T[i].vorRennen, schutz: undefined, fest: T[i].fest }));
      ohneSchwimmen(R.tage, R.protokoll, true);
      return R;
    }
    if (T.some((t) => t.rennen)) {                                    // Rennwoche: fester Ablauf, nichts verschieben – nur melden
      ohneSchwimmen(T, P);
      // V9.92.0 rennwoche-3.0: an einem Tag ohne Zeit entfallen die vorgeschlagenen Einheiten (auch Aktivierung und Kurs); Eigenes, Kraft, Tests und Aktivitäten bleiben
      let leer = 0;
      T.forEach((t, i) => {
        const v = V[i];
        if (t.fest || t.rennen || !v || !t.einheiten.length || !(v.min === 0 || (Array.isArray(v.sport) && !v.sport.length))) return;
        const bleiben = t.einheiten.filter((e) => istEigen(e) || (istOrtsfest(e) && e.id !== "aktivierung" && e.id !== "schwimm_kurs"));
        for (const e of t.einheiten) if (!bleiben.includes(e)) { P.weg.push({ titel: e.titel, date: t.date, grund: "keine Zeit", id: e.id, dauer: e.dauer, sport: e.sport, ortsfest: true }); leer++; }
        t.einheiten = bleiben; if (!bleiben.length) { t.ruhetag = true; t.notiz = "keine Zeit"; }
      });
      // V9.99.147 rennwoche-zeit-1.0 (Szenarien 23.12.2026: 75 und 80 min geplant bei 60 min Zeit): auch die Rennwoche hält deine Zeit ein. Wie im Taper zählt die kurze Intensität mehr als der Umfang: zuerst werden
      // lockere und harte Einheiten so kurz wie sinnvoll, dann zieht das Schwimmen auf einen Tag um, der noch frei ist (nicht in die zwei Tage vor dem Rennen), sonst entfällt es; passt auch die harte Einheit
      // allein nicht, wird sie locker. Eigenes, Tests, Kraft, Gesperrtes und die Tage direkt vor dem Rennen bleiben. Eigene Festlegung.
      const iR = T.findIndex((t) => t.rennen), sum = (t) => t.einheiten.reduce((x, e) => x + (e.sport === "kraft" ? 0 : e.dauer || 0), 0), kurzT = (e, d) => { const B = V66.bereich(e.vorlage || e.id); if (!B || B.fest || d < B.min || d >= e.dauer) return null; const n = V66.einheit({ uid: e.uid || `rw-${e.id}`, vorlage: e.id, dauer: Math.floor(d / 5) * 5, quelle: "vorschlag" }, opt.ctxE || {}); return n && n.dauer >= B.min - 2 && n.dauer <= d ? n : null; };
      T.forEach((t, i) => {
        const v = V[i]; if (t.fest || t.gesperrt || t.rennen || !v || !isNum(v.min) || v.min <= 0 || sum(t) <= v.min || (opt.heute && t.date < opt.heute)) return;
        const frei = (e) => !istEigen(e) && !e.gesperrt && e.art !== "test" && !e.test && e.sport !== "kraft" && e.art !== "draussen", rang = (e) => (e.sport === "schwimm" ? 0 : hart(e) ? 2 : 1);
        const ersetzen = (e, n, um) => { t.einheiten[t.einheiten.indexOf(e)] = n; P.gekuerzt.push(Object.assign({ titel: e.titel, date: t.date, von: e.dauer, nach: n.dauer }, um ? { umbenannt: n.titel, rennzeit: true } : null)); };
        const kuerzen = () => { for (const e of t.einheiten.slice().sort((a, b) => rang(a) - rang(b))) { const zu = sum(t) - v.min; if (zu <= 0) return; if (!frei(e) || e.id === "schwimm_kurs") continue; const B = V66.bereich(e.id), n = B ? kurzT(e, Math.max(B.min, e.dauer - zu)) : null; if (n) ersetzen(e, n); } };
        // passt alles mit gekürzten Einheiten? Sonst zuerst das Schwimmen umziehen, damit die harte Einheit ihre Länge behält
        const minS = t.einheiten.reduce((x, e) => { const B = frei(e) && e.id !== "schwimm_kurs" ? V66.bereich(e.id) : null; return x + (e.sport === "kraft" ? 0 : B && !B.fest ? Math.min(B.min, e.dauer) : e.dauer || 0); }, 0);
        if (minS > v.min) for (const e of t.einheiten.filter((x) => x.sport === "schwimm" && frei(x))) {
          if (sum(t) <= v.min || t.einheiten.length < 2) break;
          const j = e.id === "schwimm_kurs" ? -1 : T.findIndex((z, k) => k !== i && !z.fest && !z.gesperrt && !z.rennen && iR >= 0 && k < iR - 2 && (!opt.heute || z.date > opt.heute) && !z.einheiten.length && V[k] && isNum(V[k].min) && V[k].min >= e.dauer && (!Array.isArray(V[k].sport) || V[k].sport.includes("schwimm")) && T.filter((y, q) => q !== k && q < iR && !y.einheiten.length).length >= 1);
          t.einheiten.splice(t.einheiten.indexOf(e), 1);
          if (j >= 0) { T[j].einheiten.push(e); T[j].ruhetag = false; P.verschoben.push({ titel: e.titel, von: t.date, nach: T[j].date, grund: "Rennwoche: Zeit am Tag" }); }
          else P.weg.push({ titel: e.titel, date: t.date, grund: "Rennwoche: zu wenig Zeit am Tag", id: e.id, dauer: e.dauer, sport: e.sport, ortsfest: true });
        }
        kuerzen();
        for (const e of t.einheiten.slice()) { if (sum(t) <= v.min || !frei(e) || (e.sport !== "rad" && e.sport !== "lauf") || istOrtsfest(e)) continue; const id = e.sport === "rad" ? "rad_locker" : "lauf_locker", B = V66.bereich(id), d = Math.floor((v.min - (sum(t) - e.dauer)) / 5) * 5, n = B && d >= B.min ? V66.einheit({ uid: e.uid || `rw-${id}`, vorlage: id, dauer: d, quelle: "vorschlag" }, opt.ctxE || {}) : null;
          if (n) ersetzen(e, n, true); else { t.einheiten.splice(t.einheiten.indexOf(e), 1); P.weg.push({ titel: e.titel, date: t.date, grund: "Rennwoche: zu wenig Zeit am Tag", id: e.id, dauer: e.dauer, sport: e.sport, ortsfest: true }); } }
        if (!t.einheiten.length) t.ruhetag = true;
      });
      T.forEach((t, i) => { const v = V[i], d = t.einheiten.reduce((x, e) => x + (e.dauer || 0), 0);
        if (!t.fest && v && t.einheiten.length && ((v.min != null && d > v.min) || t.einheiten.some((e) => v.sport && V66.VF_SPORT.includes(e.sport) && !v.sport.includes(e.sport))))
          P.hinweise.push(`Rennwoche: am ${wtK(t.date)} passt der Plan nicht zu deiner Verfügbarkeit – in der Rennwoche wird nichts verschoben, bitte selbst anpassen`); });
      for (const x of opt.extra || []) P.weg.push({ titel: x.e.titel, date: T[x.von] ? T[x.von].date : null, grund: "Rennwoche: es wird nichts verschoben", id: x.e.id, dauer: x.e.dauer, sport: x.e.sport, ortsfest: true });
      return { tage: T, protokoll: P, geaendert: P.hinweise.length > 0 || leer > 0 || P.gekuerzt.length > 0 || P.verschoben.length > 0 || P.weg.length > 0 };
    }
    const tlVon = (e) => { if (typeof opt.tl !== "function") return null; try { const x = opt.tl(e); return isNum(x) ? x : null; } catch (err) { return null; } };
    const erlaubt = (i, sport) => !V[i] || !V[i].sport || !V66.VF_SPORT.includes(sport) || V[i].sport.includes(sport);
    const kap = (i) => (V[i] && V[i].min != null ? V[i].min : Infinity);
    const belegt = T.map(() => []), pool = [], verbraucht = (opt.verbraucht || []).slice(), ORD = new Map(), testTag = new Set();
    // V9.2.1 umplanen-1.1 (Folgewoche): der letzte Tag der Woche davor zählt als fester Nachbar des Montags (harte Einheit an Land, Krafttraining,
    // lange Aktivität draussen) – so plant eine Woche nie gegen den Sonntag davor; B(-1) = dieser Tag, sonst belegt[i]
    const VOR = Array.isArray(opt.vorher) ? opt.vorher.filter(Boolean) : [];
    const B = (i) => (i === -1 ? VOR : i >= 0 && i < T.length ? belegt[i] : null);
    const datum = (i) => (i === -1 ? opt.vorherDatum || add(T[0].date, -1) : T[i].date);
    T.forEach((t, i) => t.einheiten.forEach((e, j) => ORD.set(e, i * 100 + j)));    // Reihenfolge am Tag: wie vorher, Dazugekommenes danach
    const summe = (i) => belegt[i].reduce((s, x) => s + (x.dauer || 0), 0), rest = (i) => kap(i) - summe(i);
    T.forEach((t, i) => {
      if (t.fest) { belegt[i] = t.einheiten.slice(); return; }
      for (const e of t.einheiten) {
        if (istEigen(e) || (istOrtsfest(e) && !testBeweglich(e))) {            // V9.27: ein Test des Vorschlags ist beweglich (er kommt in den Pool)
          if (e.id === "schwimm_kurs" && (!erlaubt(i, "schwimm") || kap(i) < Math.min(30, e.dauer))) {
            P.weg.push({ titel: e.titel, date: t.date, grund: erlaubt(i, "schwimm") ? "keine Zeit" : "Schwimmen an diesem Tag nicht möglich", id: e.id, dauer: e.dauer, sport: "schwimm", ortsfest: true }); continue;
          }
          if (e.art === "test" && (!erlaubt(i, e.sport) || kap(i) < e.dauer)) { testTag.add(i); P.hinweise.push(`${e.titel} am ${wtK(t.date)} passt nicht zu deiner Verfügbarkeit – den Termin im Testkalender verschieben`); }
          else if (istEigen(e) && !erlaubt(i, e.sport)) P.hinweise.push(`«${e.titel}» am ${wtK(t.date)}: eigene Einheit an einem Tag ohne diese Sportart (bleibt stehen)`);
          belegt[i].push(e); continue;
        }
        const j = verbraucht.indexOf(e.vorlage || e.id);
        if (j >= 0) { verbraucht.splice(j, 1); continue; }            // steht schon an einem festen Tag
        pool.push({ e, von: i });
      }
    });
    for (const x of opt.extra || []) if (x && x.e && T[x.von]) { ORD.set(x.e, x.von * 100 + 50); pool.push({ e: x.e, von: x.von }); }   // V9.2: Tag fest – kommt woanders hin
    for (const p of pool) if (p.e.art === "lang" && p.e.sport === "rad") {                // Koppellauf gehört zur langen Ausfahrt
      const k = pool.find((q) => q.e.art === "koppel" && q.von === p.von && !q.dran);
      if (k) { p.koppel = k.e; k.dran = true; }
    }
    const L = pool.filter((p) => !p.dran).sort((a, b) => PRIO(a.e) - PRIO(b.e) || b.e.dauer - a.e.dauer || a.von - b.von);
    const HEIM = new Map(); for (const p of pool) { HEIM.set(p.e, p.von); if (p.koppel) HEIM.set(p.koppel, p.von); }      // hand-minimal-1.0: Heimattag jeder Einheit (vor dem Setzen; VON wird erst beim Setzen gefüllt)
    const erbe = (neu, alt) => { if (neu && alt && HEIM.has(alt)) HEIM.set(neu, HEIM.get(alt)); return neu; };      // eine Ersatz-Einheit (locker statt hart) gehört zum Heimtag der Einheit, die sie ersetzt
    // Harte Einheiten stören sich, wenn es dieselbe Sportart ist oder beide an Land (Rad, Laufen); CSS im Wasser neben dem Rad-Schlüssel ist
    // die übliche Woche (Do). Lange Einheiten an Land vertragen keine harte am selben Tag.
    const land = (x) => x.sport === "rad" || x.sport === "lauf";
    const stoert = (a, b) => hart(a) && hart(b) && (a.sport === b.sport || (land(a) && land(b)));
    const hartAm = (i, e) => !!B(i) && B(i).some((x) => stoert(x, e));
    const ruheOk = (i) => !T[i].ruhetag || !!(V[i] && V[i].min !== 0 && (!V[i].sport || V[i].sport.length));
    // V7.6 kraft-plan-1.1: am Tag nach einem Krafttraining keine harte Einheit an Land; V7.7 aktivitaet-plan-1.0: ebenso am Vortag und am Tag nach
    // einer Aktivität draussen ab 2 h, und am Tag der Aktivität selbst keine andere Einheit des Vorschlags (der Tag gehört ihr)
    const aktLang = (j) => !!B(j) && B(j).some(V66.draussenBindet), aktVor = (j) => !!B(j) && B(j).some(V66.draussenVortag);      // tour-nachbarn-1.0: nach der Tour ab 2 h, davor ab 3 h
    const aktTag = (j) => j >= 0 && j < T.length && belegt[j].some((x) => x.art === "draussen");
    const kraftAm = (j) => !!B(j) && B(j).some((x) => x.sport === "kraft");
    // V9.31.0 kraft-last-1.0 (Silas 2.12.: nach Kraft sind die Muskeln mehrere Tage spürbar): nach einer Krafteinheit gelten 48 h «Beine belastet» – der Folgetag und der
    // übernächste Tag, ausser die Kraft lag vor 12:00 (dann endet das Fenster am übernächsten Vormittag und der Tag ist frei); Oberkörper allein (FK.kraftStunden) nur der Folgetag
    const kStd = (x) => (typeof FK !== "undefined" && FK && FK.kraftStunden ? FK.kraftStunden(x) : 48);
    const kraftBeine = (j, i) => { const L = B(j); return !!L && L.some((x) => x.sport === "kraft" && (i - j === 1 || (i - j === 2 && kStd(x) >= 48 && !(x.uhrzeit && x.uhrzeit < "12:00")))); };
    const kraftNah = (i) => kraftBeine(i - 1, i) || kraftBeine(i - 2, i);
    const KRAFT_GRUND = "Beine nach dem Krafttraining belastet (48 h)";
    const nachKraft = (e, i) => hart(e) && land(e) && (kraftNah(i) || aktLang(i - 1) || aktVor(i + 1));
    const schonGrund = (i) => (kraftNah(i) ? KRAFT_GRUND : "neben einer langen oder harten Aktivität draussen");
    const wt = (i) => V66.wtNr(T[i].date), langOk = (e, i) => { const L = e.art === "lang" ? langTage(opt, e.sport) : null; return !L || L.includes(wt(i)); };
    // verfuegbarkeit-1.1: eine lange Einheit verlässt ihren Tag für einen gewählten nur, wenn dort die Sportart geht und Zeit ist – sonst bleibt sie
    const langFrei = (p) => T.some((t, j) => !t.fest && j !== p.von && langOk(p.e, j) && erlaubt(j, p.e.sport) && rest(j) >= p.e.dauer
      && !(land(p.e) && belegt[j].some((x) => hart(x) && land(x))));
    // V9.11 tagesregel-1.0 (Silas 23.11.2026, Aufnahmen 22:18–22:36) und V9.99.117 tagesregel-2.0 (Silas 20.12.2026: «mehr als 2 Einheiten am Tag machen fast keinen Sinn, auch am
    // Wochenende – Umziehen, Zeit»): an jedem Tag höchstens 2 Einheiten, auch Sa/So und auch an Tagen, deren Zeit du von Hand gesetzt hast (der Koppellauf zählt zur Ausfahrt),
    // nie zweimal Schwimmen am Tag, nie zwei harte am Tag. Was nicht mehr passt, kommt an einen anderen Tag oder wird mit einer lockeren Einheit derselben Sportart zusammengelegt.
    // Gilt für alles, was der Planer setzt (alle Runden, Verdichten, Reparatur harter Tage); Festes (Kurs, Kraft, Eigenes, Tests) und was du selbst setzt, bleibt, wie es ist.
    const zaehl = (i) => belegt[i].filter((x) => x.art !== "koppel").length;
    const schwimmTag = (j) => j >= 0 && j < T.length && !!B(j) && B(j).some((x) => x.sport === "schwimm");
    const schwimmKette = (i, e) => { let n = 1; for (let j = i - 1; schwimmTag(j) && !(B(j).length === 1 && B(j)[0] === e); j--) n++; for (let j = i + 1; schwimmTag(j) && !(B(j).length === 1 && B(j)[0] === e); j++) n++; return n; };
    const regelGrund = (i, e, hartOk, testOk, ohneHartLang) => {
      if (!e || e.art === "koppel") return null;
      // V9.99.120 hand-minimal-1.0: an einem Tag, an dem du etwas gelöscht hast, setzt die Seite nichts Neues ein (nur was dort zu Hause ist, darf zurück)
      if (opt.keinNeu && T[i] && opt.keinNeu.has(T[i].date)) { let o = e; for (let g = 0; g < 6 && KURZ.has(o); g++) o = KURZ.get(o); if (HEIM.has(o) && HEIM.get(o) !== i) return "an diesem Tag hast du etwas gelöscht"; }   // auch gekürzte Fassungen (KURZ) gehören zu ihrem Heimtag
      if (landTest(e) && belegt[i].some((x) => landTest(x) && x !== e)) return "nie zwei Tests am Tag";                 // V9.27: Rad- und Lauf-Stufentest nie am selben Tag
      if (!testOk) { const g = testGrund(i, e); if (g) return g; }                                                       // V9.73.0 testumfeld-1.0: ruhiges Umfeld um einen Rad-/Lauf-Test
      if (T[i].schutz && (hart(e) || e.art === "lang")) return "direkt um das Rennen nichts Hartes oder Langes";          // V9.91.1 rennwoche-2.0
      if (e.sport === "schwimm" && belegt[i].some((x) => x.sport === "schwimm")) return "nie zweimal Schwimmen am Tag";
      // V9.99.110 schwimmkette-1.0 (Silas 16.12.2026: «drei Tage nacheinander Schwimmen macht keinen Sinn»): eine vorgeschlagene Schwimmeinheit setzt die Seite nie so, dass
      // an drei Tagen hintereinander geschwommen wird (zählt auch eigene und von Hand verschobene Einheiten daneben); was von Hand gesetzt ist, bleibt, wie es ist
      if (e.sport === "schwimm" && !istEigen(e) && schwimmKette(i, e) >= 3) return "nie an drei Tagen hintereinander Schwimmen";
      // V9.99.115 hartlang-nie-1.0 (Plan-Fehler 19.12.2026): eine harte und eine lange Einheit an Land nie am selben Tag – eine Regel, kein Abzug (früher nur −120 in der Wertung,
      // und als Notlösung kam sie doch vor); was von Hand gesetzt oder fest ist, bleibt, die andere Einheit weicht aus
      if (!ohneHartLang && land(e) && !istEigen(e) && ((hart(e) && belegt[i].some(langLand)) || (e.art === "lang" && belegt[i].some(hartLand)))) return HARTLANG_GRUND;
      // V9.99.115 hartlang-nie-1.0 (Streutest 19.12.2026): nie drei Läufe an einem Tag (Koppellauf zählt mit); eigene Einheiten bleiben, wo du sie hingesetzt hast
      if (e.sport === "lauf" && !istEigen(e) && belegt[i].filter((x) => x.sport === "lauf").length >= 2) return "nie drei Läufe an einem Tag";
      // V9.99.146 doppel-land-1.0: zweimal dieselbe Sportart an Land am selben Tag nur, wenn es kurz bleibt (Laufen zusammen bis 90 min, Rad bis 150 min) und keine der beiden lang ist – eine zweite
      // Ausfahrt nach der langen Ausfahrt oder ein lockerer Lauf neben dem langen bringt nur Müdigkeit. Eigenes bleibt. Eigene Festlegung.
      if (land(e) && !istEigen(e)) { const g = belegt[i].filter((x) => x.sport === e.sport && x.art !== "koppel" && !istTest(x)); const wort = e.sport === "lauf" ? "Läufe" : "Radfahrten";
        if (g.length && (e.art === "lang" || g.some(langLand))) return `nie zwei ${wort} am Tag, wenn eine lang ist`; if (g.length && g.reduce((n, x) => n + (x.dauer || 0), e.dauer || 0) > (e.sport === "lauf" ? 90 : 150)) return `zwei ${wort} am Tag wären zusammen zu lang`; }
      if (!hartOk && hart(e) && belegt[i].some((x) => stoert(x, e))) return "nicht zwei harte Einheiten am Tag";       // wie bisher: gleiche Sportart oder beide an Land; CSS neben hartem Rad ist die übliche Woche
      if (zaehl(i) >= V66.TAGESMAX) return "höchstens 2 Einheiten am Tag";                                              // V9.99.117 tagesregel-2.0: an jedem Tag, auch Sa/So und auch bei von dir gesetzter Zeit
      return null;
    };
    // Gewichte (eigene Festlegung): je Tag Abstand −5, je Einheit am Tag −10 (ab der dritten −25 mehr), gleiche Sportart am Tag −45, zwei harte
    // am Tag −60, hart neben hart −20 je Seite (an Land −100 seit verfuegbarkeit-1.2), hart und lang an Land am selben Tag −120 (bis verfuegbarkeit-1.0
    // −40; seit 1.1 stärker als der Vorteil eines gewählten Tags für lange Einheiten +80), zwei lange am Tag −50, Ruhetag ohne eingetragene Zeit −30.
    const hartLand = (x) => hart(x) && land(x);
    const neben = (i, e) => (land(e) && !!B(i) && B(i).some((x) => x !== e && hartLand(x)) ? 100 : hartAm(i, e) ? 20 : 0);
    // V9.73.0 testumfeld-1.0 (Silas 6.12.2026: «am Abend vor dem Stufentest Intervalle ballern macht keinen Sinn … die Seite soll mitdenken»): ein Rad- oder Lauf-Stufentest
    // (bis zur Ausbelastung, Laktat) braucht ein ruhiges Umfeld – das ist eine Regel, kein Abzug. Eigene Festlegung nach den üblichen Vorgaben der Leistungsdiagnostik
    // (keine intensive Belastung 24 bis 48 h vorher, volle Kohlenhydratspeicher, Erholung des Herz-Kreislauf-Systems 24 bis 48 h nach hoher Intensität):
    //   Tag vor dem Test: nichts Hartes und nichts Langes an Land; Testtag: nichts anderes Hartes oder Langes an Land; Tag danach: nichts Hartes an Land (erholen);
    //   zwei Tage vor dem Test: keine harte Einheit derselben Sportart; zwei Tests nie an Tagen hintereinander. Schwimmen stört nicht (CSS neben dem Rad bleibt die übliche Woche).
    // umfeld(i, e) → alle Verstösse, wenn e am Tag i stünde: [{ x (die andere Einheit), j (ihr Tag), grund }]
    const SPN = { rad: "Rad", lauf: "Lauf" };
    const langLand = (x) => !!x && x.art === "lang" && land(x);
    const HARTLANG_GRUND = "hart und lang an Land nie am selben Tag";
    const umfeld = (i, e) => {
      const out = [], gibt = (j, f) => { const L = B(j); return L ? L.filter((x) => x !== e && f(x)) : []; }, tg = (j) => wtK(datum(j));
      if (!e || e.art === "koppel") return out;
      // V9.99.124 test-ohne-hart-1.0 (Plan-Prüfung 21.12.2026, 5.3: CSS-Tests am selben Tag wie harte Einheiten; «Tests ohne zweite harte Einheit am Tag»): auch der CSS-Test (Schwimmen, 400 m + 200 m auf Zeit)
      // teilt den Tag mit keiner harten Einheit an Land – nur der Testtag selbst; der Tag davor und danach bleibt beim CSS-Test, wie er war (Schwimmen belastet die Beine kaum, das Rad und der Lauf daneben
      // bleiben die übliche Woche). Der Test selbst bleibt, wo er ist; die harte Einheit zieht um (oder wird locker, wenn kein Tag frei ist).
      const cssT = (y) => istTest(y) && !landTest(y);
      if (cssT(e)) { for (const x of gibt(i, hartLand)) out.push({ x, j: i, grund: `neben «${x.titel}» (hart, ${tg(i)})` }); return out; }
      if (landTest(e)) {                                               // e ist selbst ein Test: das Umfeld muss ruhig sein
        for (const j of [i - 1, i, i + 1]) for (const x of gibt(j, hartLand)) out.push({ x, j, grund: `neben «${x.titel}» (hart, ${tg(j)})` });
        for (const x of gibt(i - 2, (y) => hartLand(y) && y.sport === e.sport)) out.push({ x, j: i - 2, grund: `«${x.titel}» (hart, ${tg(i - 2)}) zwei Tage davor` });
        for (const j of [i - 1, i]) for (const x of gibt(j, langLand)) out.push({ x, j, grund: `neben «${x.titel}» (lang, ${tg(j)})` });
        for (const j of [i - 1, i + 1]) for (const x of gibt(j, landTest)) out.push({ x, j, weich: true, grund: `${x.titel} (${tg(j)}) an Tagen hintereinander` });   // zwei Tests hintereinander: nur ein Abzug, keine Pflicht
        return out;
      }
      const h = hartLand(e), l = langLand(e);
      if (!h && !l) return out;
      const w = h ? "Hartes" : "Langes";
      for (const x of gibt(i, landTest)) out.push({ x, j: i, grund: `${x.titel} am ${tg(i)}: am Testtag nichts anderes ${w}` });
      if (h) for (const x of gibt(i, cssT)) out.push({ x, j: i, grund: `${x.titel} am ${tg(i)}: am Testtag nichts anderes Hartes` });      // test-ohne-hart-1.0: auch der CSS-Test
      for (const x of gibt(i + 1, landTest)) out.push({ x, j: i + 1, grund: `${x.titel} am ${tg(i + 1)}: am Tag davor nichts ${w}` });
      if (h) {
        for (const x of gibt(i - 1, landTest)) out.push({ x, j: i - 1, grund: `${x.titel} am ${tg(i - 1)}: am Tag danach erholen` });
        for (const x of gibt(i + 2, (y) => landTest(y) && y.sport === e.sport)) out.push({ x, j: i + 2, grund: `${x.titel} am ${tg(i + 2)}: zwei Tage davor keine harte ${SPN[e.sport] || ""}-Einheit` });
      }
      return out;
    };
    // V9.76.0 wiedereinstieg-1.0 (Silas 6.12.2026: «die Seite soll mitdenken»): nach einer Pause von drei oder mehr Tagen am Stück (Tage ohne Zeit oder ohne Sportart, in dieser Woche)
    // sollen die ersten zwei Trainingstage nichts Hartes an Land sein – erst locker wieder hineinfinden. Nur eine weiche Regel (Abzug im Tageswert, nie ein Verbot): wer unter der Woche
    // ohnehin nie Zeit hat, behält seine Schlüsseleinheiten am Wochenende; gibt es einen anderen Tag, geht die harte Einheit dorthin.
    // 1.1 (V9.93.0): die Pause darf über den Montag reichen (Ferien übers Wochenende). Tage der Woche davor zählen nur, wenn Silas sie selbst auf «keine Zeit» gesetzt hat
    // (quelle «tag») – freie Tage der Standardwoche sind keine Pause, sonst begänne jede Woche locker
    const ohneZeit = (v) => V66.vfKein(v);                                // verfuegbarkeit-draussen-1.0: ein Tag «nur Langlauf» ist keine Pause
    const keinTraining = (j) => {
      if (j >= 0) return j < T.length && ohneZeit(V[j]);
      if (j === -1 && VOR.length) return false;
      const v = verf(add(T[0].date, j));
      return ohneZeit(v) && (v.quelle === "tag" || v.quelle === "urlaub");
    };
    const pauseVor = (j) => { let n = 0; for (let k = j - 1; k >= -7 && keinTraining(k); k--) n++; return n; };
    // V9.99.124 wiedereinstieg-1.2: die lange Einheit wird nur nach einer Pause gekürzt, die du ausdrücklich gesetzt hast (Urlaub oder «Kein Training» von Hand, mindestens drei Tage am Stück);
    // Tage ohne Zeit in deiner Standardwoche (unter der Woche nie Zeit) sind keine Pause – dort bleibt die lange Einheit am Wochenende, wie sie ist
    const pauseEigen = (j) => { let n = 0; for (let k = j - 1; k >= -7; k--) { const v = k >= 0 ? V[k] : (k === -1 && VOR.length ? null : verf(add(T[0].date, k))); if (!(ohneZeit(v) && (v.quelle === "tag" || v.quelle === "urlaub"))) break; n++; } return n; };
    const pauseGrund = (i, e) => {
      if (!e || e.art === "koppel" || !hartLand(e) || keinTraining(i)) return null;
      const n0 = pauseVor(i), n1 = !keinTraining(i - 1) ? pauseVor(i - 1) : 0, n = Math.max(n0, n1);
      return n >= 3 ? `Wiedereinstieg nach ${n} Tagen ohne Training: die ersten zwei Tage locker` : null;
    };
    const testGrund = (i, e) => { const u = umfeld(i, e).filter((x) => !x.weich); return u.length ? u[0].grund : null; };
    // V9.27 anpassen-grenzen-1.0: «Anpassen» zeigt bei jedem Druck einen anderen zulässigen Wochenplan. opt.variante = 0: der beste (unverändert); > 0: eine
    // Alternative – lockere Einheiten werden zum Teil freigegeben und der Tageswert bekommt eine feste, reproduzierbare Abweichung (± 30, kleiner als jede
    // Regelstrafe ab 45); alle Grenzen (Zeit, Sportart, Tagesregeln, harte Einheiten) gelten in jeder Variante gleich.
    const vari = isNum(opt.variante) && opt.variante > 0 ? Math.floor(opt.variante) : 0;
    const hash = (str) => { let h = 2166136261; for (let k = 0; k < str.length; k++) { h ^= str.charCodeAt(k); h = Math.imul(h, 16777619); } return h >>> 0; };
    const jit = (p, i) => (vari ? (hash(`${vari}|${p.e.id}|${p.von}|${T[i].date}`) % 61) - 30 : 0);
    const frei1 = (p) => !!vari && PRIO(p.e) === 2 && !istEigen(p.e) && hash(`f|${vari}|${p.e.id}|${p.von}`) % 100 < 40;
    const nb = (j) => B(j) || [];
    const nachSchwer = (i) => V66.tagLast(B(i - 1)) >= V66.NACH_BELASTUNG.tl;      // nach-belastung-1.0: der Tag davor (auch der Sonntag der Woche davor) trägt eine grosse Last
    const scoreBasis = (p, i) => {
      const B = belegt[i], e = p.e; let s = -5 * Math.abs(i - p.von) - 10 * B.length - (B.length >= 2 ? 25 : 0);
      // V9.27: ein Test nicht neben einer harten Einheit an Land (Tag davor, selber Tag, Tag danach) und am liebsten nach einem freien Tag; umgekehrt dasselbe für harte Einheiten
      if (istTest(e)) { if (landTest(e)) { for (const j of [i - 1, i, i + 1]) if (nb(j).some((x) => x !== e && hartLand(x))) s -= 100; for (const j of [i - 1, i + 1]) if (nb(j).some((x) => x !== e && landTest(x))) s -= 60; } if (!nb(i - 1).length) s += 10; }   // V9.73.0: zwei Tests an Tagen hintereinander −60 (weich)
      else if (hartLand(e)) for (const j of [i - 1, i, i + 1]) if (nb(j).some((x) => x !== e && landTest(x))) s -= 100;
      if (B.some((x) => x.sport === e.sport)) s -= 45;
      // V9.99.119 knappe-tage-zuerst-1.0 (Prüfung 21.12.2026: Woche 11.1., der Freitag mit 150 min nur für Schwimmen blieb leer, am Donnerstag fehlte dann der Platz für den Lauf): ein Tag, an dem nur
      // diese eine Sportart (von Schwimmen, Rad, Laufen) erlaubt ist, nimmt anderen Sportarten nichts weg – er wird zuerst belegt; bei zwei erlaubten Sportarten ein kleiner Vorzug.
      { const v = V[i]; if (v && Array.isArray(v.sport) && v.sport.includes(e.sport) && V66.VF_SPORT.includes(e.sport)) { const n = v.sport.filter((q) => V66.VF_SPORT.includes(q)).length; if (n === 1) s += 60; else if (n === 2) s += 20; } }
      if (pauseGrund(i, e)) s -= 40;                                                // V9.76.0 wiedereinstieg-1.0 (weich)
      if (hartLand(e) ? nachSchwer(i) : i + 1 < T.length && nb(i + 1).some(hartLand) && V66.tagLast(B.concat(e)) >= V66.NACH_BELASTUNG.tl) s -= V66.NACH_BELASTUNG.abzug;      // nach-belastung-1.0 (weich)
      if (hart(e)) { if (hartAm(i, e)) s -= 60; s -= neben(i - 1, e) + neben(i + 1, e); }
      if (land(e) && ((hart(e) && B.some((x) => x.art === "lang" && land(x))) || (e.art === "lang" && B.some((x) => hart(x) && land(x))))) s -= 120;
      if (e.art === "lang" && B.some((x) => x.art === "lang")) s -= 50;
      if (!ruheOk(i)) s -= 30;
      if (e.art === "lang" && langTage(opt, e.sport)) s += langOk(e, i) ? 80 : -20;      // verfuegbarkeit-1.1: bevorzugte Tage für lange Einheiten
      return s;
    };
    const score = (p, i) => scoreBasis(p, i) + jit(p, i);
    const waehle = (p, bed, mitEigenem) => { let best = null, bs = -Infinity; T.forEach((t, i) => { if (t.fest || (i === p.von && !mitEigenem) || !bed(i)) return; const s = score(p, i); if (s > bs) { bs = s; best = i; } }); return best; };
    const VON = new Map(), WEG = new Map(), KURZ = new Map(), WEGE = new Map();   // V9.5: gekürzt → ursprüngliche Einheit, entfallen → { e, von }
    const setzen = (p, i, e, mitK) => {
      if (e !== p.e) { P.gekuerzt.push({ titel: p.e.titel, date: T[i].date, von: p.e.dauer, nach: e.dauer }); KURZ.set(e, p.e); }
      VON.set(e, p.von);
      if (i !== p.von) { const r = { titel: e.titel, von: T[p.von].date, nach: T[i].date, grund: p.grund || "Verfügbarkeit" }; P.verschoben.push(r); WEG.set(e, r); }
      belegt[i].push(e);
      if (p.koppel) {
        if (mitK) belegt[i].push(p.koppel);
        else P.weg.push({ titel: p.koppel.titel, date: T[i].date, grund: erlaubt(i, "lauf") ? "keine Zeit nach der Ausfahrt" : "Laufen an diesem Tag nicht möglich", id: p.koppel.id, dauer: p.koppel.dauer, sport: p.koppel.sport, tl: tlVon(p.koppel) });
      }
    };
    const kurz = (p, i, grenze) => { const lim = isNum(grenze) ? grenze : rest(i), n = kuerzer(p.e, Math.min(p.e.dauer, lim), opt.o || {}); if (n && ORD.has(p.e)) ORD.set(n, ORD.get(p.e)); return n && n.dauer < p.e.dauer && n.dauer <= lim ? n : null; };
    // wochenwunsch-1.0: eine Einheit einer Sportart mit wenigen erlaubten Tagen zuerst (nur im zweiten Durchgang, siehe V66.verteilen): die wichtigste, die auf einen dieser Tage passt
    for (const sp of opt.zuerst || []) {
      let best = null;
      for (const p of L) {
        if (p.e.sport !== sp || istEigen(p.e) || istTest(p.e)) continue;
        T.forEach((t, i) => {
          if (t.fest || !erlaubt(i, sp) || aktTag(i) || nachKraft(p.e, i) || regelGrund(i, p.e) || kap(i) === 0) return;
          if (hart(p.e) && land(p.e) && [i - 1, i + 1].some((j) => !!B(j) && B(j).some((x) => hart(x) && land(x)))) return;      // nie hart neben hart (auch nicht am Montag nach einem harten Sonntag): dann eine lange oder lockere
          const n = rest(i) >= p.e.dauer ? p.e : rest(i) >= minDauer(p.e) ? kurz(p, i) : null; if (!n) return;
          const sc = -1000 * PRIO(p.e) + score(p, i) - (p.e.dauer - n.dauer) / 5;
          if (!best || sc > best.sc) best = { p, i, n, sc };
        });
      }
      if (best) { best.p.grund = "nur an diesem Tag möglich"; setzen(best.p, best.i, best.n, !!best.p.koppel && erlaubt(best.i, "lauf") && rest(best.i) >= best.n.dauer + best.p.koppel.dauer); L.splice(L.indexOf(best.p), 1); }
    }
    // tausch-vor-streichen-1.0: eine gekürzte Einheit, die später auf einen Tag mit mehr Platz kommt, bekommt dort wieder ihre volle Länge (die Meldung «gekürzt» fällt weg); sonst zieht die Meldung mit auf
    // den neuen Tag (vorher stand dort noch der alte). Nicht für lange Einheiten nach einer Pause (die sind mit Absicht kurz). → die Einheit, die an Tag j zu liegen kommt
    const wiederGanz = (e, alt, j) => {
      const o = KURZ.get(e); if (!o) return e;
      const g = P.gekuerzt.find((x) => x.titel === o.titel && x.nach === e.dauer && (alt === j || x.date === T[alt].date) && !x.dicht && !x.umbenannt), w = WEG.get(e);
      if (o.art === "lang" || rest(j) < o.dauer || regelGrund(j, o)) { if (g) g.date = T[j].date; return e; }
      if (g) P.gekuerzt.splice(P.gekuerzt.indexOf(g), 1);
      if (w && w.titel === e.titel) w.titel = o.titel;                          // V9.99.146: die Meldung «verschoben» nennt wieder den vollen Namen («VO2max 5 × 3 min» statt «VO2max 2 × 3 min»)
      VON.set(o, VON.get(e)); if (WEG.has(e)) { WEG.set(o, WEG.get(e)); WEG.delete(e); } VON.delete(e); KURZ.delete(e);
      return o;
    };
    // eine schon gesetzte Einheit weicht ganz: ihre Meldungen «verschoben» und «gekürzt» fallen weg (sonst stünde sie als verschoben und als entfallen da); entfallen ist die ursprüngliche Einheit
    const zuruecknehmen = (x) => {
      const w = WEG.get(x), o = KURZ.get(x) || x; if (w) { P.verschoben.splice(P.verschoben.indexOf(w), 1); WEG.delete(x); }
      if (o !== x) { const g = P.gekuerzt.findIndex((y) => y.titel === o.titel && y.nach === x.dauer && !y.umbenannt); if (g >= 0) P.gekuerzt.splice(g, 1); KURZ.delete(x); }
      return o;
    };
    // 1. Runde: jede Einheit bleibt an ihrem Tag, wenn die Sportart dort geht und Zeit da ist (wenn nötig gekürzt)
    const offen = [];
    for (const p of L) {
      const i = p.von, sp = p.e.sport, k = p.koppel;
      // V9.76.0 wiedereinstieg-1.0: eine harte Einheit direkt nach einer Pause geht auf einen sauberen späteren oder früheren Tag derselben Woche (kein harter Nachbar, keine lange Einheit
      // dazu, höchstens ein paar Tage verschoben); gibt es keinen, bleibt sie, wo sie ist – die Pause allein ist nie ein Grund, eine Schlüsseleinheit fallen zu lassen
      // V9.99.124 wiedereinstieg-1.2 (Plan-Prüfung 21.12.2026, Szenario «Urlaub 2 Wochen»: Samstag Test, Sonntag langer Lauf 75' direkt nach dem Urlaub): gibt es keinen anderen Tag, wird eine lange Einheit
      // in den ersten zwei Tagen nach der Pause so kurz, wie eine lange Einheit sein darf (drei Viertel), statt in voller Länge zu bleiben – sie bleibt, wo sie ist, und wird gemeldet (gekürzt)
      if (!k && !T[i].fest && erlaubt(i, sp) && !aktTag(i) && !istEigen(p.e) && langLand(p.e) && !hart(p.e) && Math.max(pauseEigen(i), !keinTraining(i - 1) ? pauseEigen(i - 1) : 0) >= 3) {
        const m = minDauer(p.e);
        if (m < p.e.dauer && rest(i) >= m) { const nk = kurz(p, i, m); if (nk) { p.grund = "Wiedereinstieg nach der Pause"; setzen(p, i, nk, false); continue; } }
      }
      // V9.99.124 test-ohne-hart-1.0: eine harte Einheit an Land am Tag eines CSS-Tests zieht auf einen sauberen Tag (kein harter Nachbar); gibt es keinen, bleibt sie an ihrem Tag, aber locker (wie vor einem Stufentest)
      const cssTag = (j, e) => hartLand(e) && !!B(j) && B(j).some((x) => x !== e && istTest(x) && !landTest(x));
      if (!k && !T[i].fest && erlaubt(i, sp) && !aktTag(i) && !istEigen(p.e) && (pauseGrund(i, p.e) || cssTag(i, p.e))) {
        // «sauber» sieht auch voraus: was an einem Tag oder seinen Nachbartagen noch auf seinen Platz wartet (hart an Land, lange Einheit an Land), zählt als belegt
        const wartet = (j, f) => L.some((q) => q !== p && q.von === j && f(q.e));
        const sauber = (j) => !wartet(j, (x) => land(x) && (hart(x) || x.art === "lang")) && !wartet(j - 1, hartLand) && !wartet(j + 1, hartLand);
        const alt = waehle(p, (j) => erlaubt(j, sp) && !aktTag(j) && !nachKraft(p.e, j) && !regelGrund(j, p.e) && rest(j) >= p.e.dauer && !pauseGrund(j, p.e) && !cssTag(j, p.e) && sauber(j) && scoreBasis(p, j) >= -45, false);
        if (alt != null) { p.grund = cssTag(i, p.e) ? "CSS-Test am selben Tag" : "Wiedereinstieg nach der Pause"; setzen(p, alt, p.e, false); continue; }
        if (cssTag(i, p.e)) {
          const lk = sp === "rad" ? "rad_locker" : "lauf_locker", dd = Math.min(p.e.dauer, rest(i), sp === "rad" ? 60 : 40);
          const l = dd >= 30 ? erbe(V66.einheit({ uid: p.e.uid || "test-locker-" + T[i].date, vorlage: lk, dauer: Math.floor(dd / 5) * 5, quelle: "vorschlag" }, opt.ctxE || {}), p.e) : null;
          if (l && l.dauer <= rest(i)) {
            if (ORD.has(p.e)) ORD.set(l, ORD.get(p.e));
            l.statt = p.e.statt || p.e.id;
            VON.set(l, i); belegt[i].push(l);
            const ts = B(i).find((x) => istTest(x) && !landTest(x));
            // fehlt der saubere Tag nur wegen des Krafttrainings (48 h Beine belastet), gilt dieselbe Meldung wie sonst (kraft-last-1.0)
            const ohneKraft = waehle(p, (j) => erlaubt(j, sp) && !aktTag(j) && !regelGrund(j, p.e) && rest(j) >= p.e.dauer && !pauseGrund(j, p.e) && !cssTag(j, p.e) && sauber(j) && scoreBasis(p, j) >= -45, false);
            if (ohneKraft != null && nachKraft(p.e, ohneKraft)) P.hinweise.push(`«${p.e.titel}» am ${wtK(T[i].date)}: Beine nach dem Krafttraining 48 h belastet – locker statt hart (kraft-last-1.0)`);
            P.umfeld.push({ titel: p.e.titel, neu: l.titel, date: T[i].date, grund: `${ts ? ts.titel : "CSS-Test"} am ${wtK(T[i].date)}: am Testtag nichts anderes Hartes`, von: p.e.dauer, nach: l.dauer });
            continue;
          }
        }
      }
      if (T[i].fest || !erlaubt(i, sp) || aktTag(i) || nachKraft(p.e, i) || regelGrund(i, p.e) || (!langOk(p.e, i) && langFrei(p)) || frei1(p)) {
        if (frei1(p) && !T[i].fest && erlaubt(i, sp) && !aktTag(i) && !nachKraft(p.e, i) && !regelGrund(i, p.e)) { p.freigabe = true; p.grund = "andere Verteilung"; offen.push(p); continue; }   // V9.27: Alternative
        p.grund = T[i].fest ? (T[i].date < (opt.heute || "") ? "Tag vorbei" : "Tag fest") : !erlaubt(i, sp) ? "Verfügbarkeit" : aktTag(i) ? "Tag der Aktivität draussen" : nachKraft(p.e, i) ? schonGrund(i) : regelGrund(i, p.e) || "Tag für lange Einheiten";   // V7.6.1: Grund in der Meldung
        offen.push(p); continue;
      }
      if (k && erlaubt(i, "lauf") && rest(i) >= p.e.dauer + k.dauer) { setzen(p, i, p.e, true); continue; }
      // V9.99.55 koppel-vor-ausfahrt-1.0 (Plan-Qualität 13.12.2026): passt die Ausfahrt, aber der Koppellauf danach nicht mehr in den Tag, wird die Ausfahrt gekürzt (nicht unter drei Viertel, wie jede lange
      // Einheit) – der Koppellauf ist in der wettkampfspezifischen Phase die wichtigere Einheit als die letzten Minuten der Ausfahrt. Vorher fiel er weg («keine Zeit nach der Ausfahrt»).
      if (k && erlaubt(i, "lauf") && rest(i) - k.dauer >= minDauer(p.e) && rest(i) - k.dauer < p.e.dauer) { const nk = kurz(p, i, rest(i) - k.dauer); if (nk) { setzen(p, i, nk, true); continue; } }
      if (rest(i) >= p.e.dauer) { setzen(p, i, p.e, false); continue; }
      // am eigenen Tag nur wenig kürzen (höchstens ein Viertel, mindestens 15 min erlaubt); sonst lieber ganz an einem anderen Tag
      const n = rest(i) >= minDauer(p.e) && p.e.dauer - rest(i) <= Math.max(15, 0.25 * p.e.dauer) ? kurz(p, i) : null;
      if (n) setzen(p, i, n, false); else offen.push(p);
    }
    // 2. Runde: die übrigen auf den besten anderen erlaubten Tag mit genug Zeit; sonst gekürzt; sonst entfällt sie
    for (const p of offen) {
      const sp = p.e.sport, k = p.koppel, frei = (j) => erlaubt(j, sp) && !aktTag(j) && !nachKraft(p.e, j) && !regelGrund(j, p.e);
      const eigen = (p.freigabe || !langOk(p.e, p.von)) && erlaubt(p.von, sp) && !aktTag(p.von) && !nachKraft(p.e, p.von) && !regelGrund(p.von, p.e);   // wegen eines gewählten Tags unterwegs (oder freigegeben, V9.27): der eigene Tag bleibt möglich
      let i = k ? waehle(p, (j) => frei(j) && erlaubt(j, "lauf") && rest(j) >= p.e.dauer + k.dauer, eigen) : null;
      if (i != null) { setzen(p, i, p.e, true); continue; }
      i = waehle(p, (j) => frei(j) && rest(j) >= p.e.dauer, eigen);
      if (i != null) { setzen(p, i, p.e, false); continue; }
      // V9.11: eine Schlüsseleinheit geht vor «nicht zwei harte am Tag» – lieber zwei harte an einem Tag (gemeldet) als gar keine; die übrigen Regeln gelten weiter
      if (hart(p.e)) {
        // V9.91.1: aber nie zu zwei harten bzw. einer harten dazu, wenn der Tag schon eine lange Einheit an Land trägt (sonst langer Lauf + VO2max Lauf + VO2max Rad am selben Sonntag)
        const frei2 = (j) => erlaubt(j, sp) && !aktTag(j) && !nachKraft(p.e, j) && !regelGrund(j, p.e, true) && !(land(p.e) && belegt[j].some((x) => x.art === "lang" && land(x)));
        const i2 = waehle(p, (j) => frei2(j) && rest(j) >= p.e.dauer, eigen);
        if (i2 != null) {
          setzen(p, i2, p.e, false);
          P.hinweise.push(`«${p.e.titel}» am ${wtK(T[i2].date)}: zwei harte Einheiten an einem Tag – sonst hätte sie keinen Platz (Zeit, Sportart oder Tagesregel)`);
          continue;
        }
      }
      const m = minDauer(p.e);
      i = m < p.e.dauer ? waehle(p, (j) => frei(j) && rest(j) >= m, true) : null;
      const n = i != null ? kurz(p, i) : null;
      if (n) { setzen(p, i, n, false); continue; }
      // V9.11 tagesregel-1.0 «zusammenlegen»: nie zweimal Schwimmen am Tag – eine lockere Schwimmeinheit, die nur dort Platz hätte, wo schon Schwimmen steht,
      // wird mit der lockeren Schwimmeinheit des Tages zu einer längeren (höchstens bis zum Bereich der Vorlage, nur mit der Zeit des Tages)
      // (V9.99.117 tagesregel-2.0: Rad und Lauf werden nicht zusammengelegt – in einer Rückkehr- oder Erholungswoche wären die Einheiten sonst länger als ihre Obergrenze; was dort
      // wegen der Tagesregel keinen Platz hat, entfällt mit Meldung)
      if (sp === "schwimm" && p.e.id === "schwimm_locker" && !istEigen(p.e)) {
        const Bs = V66.bereich("schwimm_locker"); let wz = null;
        T.forEach((t, j) => {
          if (t.fest || !erlaubt(j, sp) || aktTag(j)) return;
          const h = belegt[j].find((x) => x.id === "schwimm_locker" && !istEigen(x) && !istOrtsfest(x));
          if (!h || !Bs || h.dauer + p.e.dauer > Bs.max || p.e.dauer > rest(j)) return;
          const sc = score(p, j); if (!wz || sc > wz.sc) wz = { j, h, sc };
        });
        if (wz) {
          const l = erbe(V66.einheit({ uid: wz.h.uid || "schwimm-" + T[wz.j].date, vorlage: "schwimm_locker", dauer: wz.h.dauer + p.e.dauer, quelle: "vorschlag" }, opt.ctxE || {}), p.e);
          if (l) {
            for (const k2 of ["uid", "quelle", "vorlage", "spec"]) if (wz.h[k2] != null) l[k2] = wz.h[k2];
            belegt[wz.j][belegt[wz.j].indexOf(wz.h)] = l;
            if (ORD.has(wz.h)) ORD.set(l, ORD.get(wz.h)); VON.set(l, VON.has(wz.h) ? VON.get(wz.h) : wz.j);
            P.zusammen.push({ titel: p.e.titel, date: T[wz.j].date, von: wz.h.dauer, nach: l.dauer, vonDatum: T[p.von].date });
            continue;
          }
        }
      }
      // V9.99.115 hartlang-nie-1.0: eine lange Einheit, die nur wegen einer harten Einheit am Tag nirgends Platz hat, bleibt lang und geht auf den besten Tag (gekürzt, nicht unter die
      // Mindestdauer) – die harte Einheit weicht dann im Nachlauf unten (verlegen, locker stellen, zuletzt weglassen). Eine lange Einheit entfällt nie wegen dieser Regel.
      if (p.e.art === "lang" && land(p.e) && !istEigen(p.e)) {
        const fh = (j) => erlaubt(j, sp) && !aktTag(j) && !nachKraft(p.e, j) && !regelGrund(j, p.e, false, false, true);
        let jx = k ? waehle(p, (j) => fh(j) && erlaubt(j, "lauf") && rest(j) >= p.e.dauer + k.dauer, true) : null;
        if (jx != null) { setzen(p, jx, p.e, true); continue; }
        const mm = minDauer(p.e);
        jx = waehle(p, (j) => fh(j) && rest(j) >= mm, true);
        const nl = jx == null ? null : rest(jx) >= p.e.dauer ? p.e : kurz(p, jx);
        if (nl) { setzen(p, jx, nl, false); continue; }
      }
      // V9.99.119 lang-vor-fatmax-1.0 (Prüfung 21.12.2026: Mittwoch «Grundlage (FatMax)» 85' und «Grundlage» 95' – zwei Radfahrten am Tag, die zweite die lange Ausfahrt, der Tag war dafür «zu kurz»):
      // die lange Ausfahrt (bzw. der lange Lauf) geht vor. Hat ein Tag mit der Zeit für sie nur wegen der lockeren Einheit derselben Sportart (FatMax, Grundlage des Vorschlags) zu wenig
      // Platz, ersetzt sie diese lockere Einheit – nie zwei Radfahrten (Läufe) am Tag. Länger als geplant wird sie nie (Erholungs- und Rückkehrwochen halten ihre Obergrenze);
      // eigene und ortsfeste Einheiten bleiben.
      if (p.e.art === "lang" && !istEigen(p.e) && (sp === "rad" || sp === "lauf")) {
        const lockId = sp === "rad" ? "rad_locker" : "lauf_locker", mm1 = minDauer(p.e);
        const hat = (j) => belegt[j].find((x) => x.sport === sp && (x.id === lockId || GRUND_BASIS[x.id] === lockId) && !istEigen(x) && !istOrtsfest(x) && !x.gesperrt);
        // doppel-land-1.0: geprüft wird ohne die lockere Einheit, denn sie weicht ja
        const fz = (j) => { const h = hat(j); if (!h || !erlaubt(j, sp) || aktTag(j) || nachKraft(p.e, j)) return false; const ix = belegt[j].indexOf(h); belegt[j].splice(ix, 1); const ok = rest(j) >= mm1 && !regelGrund(j, p.e, false, false, true); belegt[j].splice(ix, 0, h); return ok; };
        // V9.99.146 eigener-tag-zuerst-1.0: hat ein Tag ohne andere Radfahrt (Lauf) fast so viel Zeit (mindestens 70 %), bleibt die lange Ausfahrt dort als «Grundlage» in der Länge des Tages und die FatMax-Einheit behält
        // ihren Tag – sonst stünde am Samstag mit 2 h nichts, dafür am Mittwoch die lange Ausfahrt zwischen zwei harten Tagen
        const jm0 = waehle(p, fz, true), mm2 = jm0 == null ? 0 : Math.min(p.e.dauer, rest(jm0) + hat(jm0).dauer), Bg = V66.bereich(lockId);
        const allein = (j) => !belegt[j].some((x) => x.sport === sp) && erlaubt(j, sp) && !aktTag(j) && !nachKraft(p.e, j) && !regelGrund(j, p.e, false, true, true) && rest(j) >= Math.max(Bg ? Bg.min : 30, 0.7 * mm2, V66.LANG_UMBENENNEN * p.e.dauer);
        const jm = jm0 != null && T.some((t, j) => !t.fest && allein(j)) ? null : jm0;
        if (jm != null) {
          const h = hat(jm), ix = belegt[jm].indexOf(h);
          belegt[jm].splice(ix, 1);
          const nl = rest(jm) >= p.e.dauer ? p.e : kurz(p, jm);
          if (nl) {
            setzen(p, jm, nl, false);
            P.zusammen.push({ titel: p.e.titel, date: T[jm].date, von: h.dauer, nach: nl.dauer, vonDatum: T[p.von].date, sport: sp, eingebaut: h.titel });
            continue;
          }
          belegt[jm].splice(ix, 0, h);                                           // ging doch nicht: die lockere Einheit bleibt, weiter wie bisher
        }
      }
      // V9.11 tagesregel-1.0 «umbenennen»: eine lange Einheit, die nirgends zu drei Vierteln Platz hat, wird nicht kürzer «lang» genannt – sie heisst dann
      // «Grundlage» (lockere Einheit derselben Sportart) in der Länge, die der beste Tag hergibt; die Frage kommt erst, wenn auch dafür kein Platz ist
      if (p.e.art === "lang" && !istEigen(p.e) && (sp === "rad" || sp === "lauf")) {
        const lk = sp === "rad" ? "rad_locker" : "lauf_locker", Bk = V66.bereich(lk);
        const freiL = (j) => erlaubt(j, sp) && !aktTag(j) && !nachKraft(p.e, j) && !regelGrund(j, p.e, false, true, true);      // V9.73.0: als «Grundlage» ist sie nicht mehr lang – das Umfeld eines Tests gilt dann nicht
        const jj = Bk ? waehle(p, (j) => freiL(j) && rest(j) >= Bk.min, true) : null;
        if (jj != null) {
          const d = Math.min(p.e.dauer, Math.floor(rest(jj) / 5) * 5);
          const l = d >= V66.LANG_UMBENENNEN * p.e.dauer ? erbe(V66.einheit({ uid: p.e.uid || "lang-locker-" + T[p.von].date, vorlage: lk, dauer: d, quelle: "vorschlag" }, opt.ctxE || {}), p.e) : null;       // darunter fragt die Seite lieber (grosse Lücke)
          if (l && l.dauer <= rest(jj)) {
            if (ORD.has(p.e)) ORD.set(l, ORD.get(p.e));
            l.statt = p.e.statt || p.e.id;                                      // V9.26.3 loeschen-endgueltig-1.0: steht für die lange Einheit des Vorschlags (Löschen merkt sich diese)
            setzen(p, jj, l, false); KURZ.delete(l);
            P.gekuerzt[P.gekuerzt.length - 1].umbenannt = l.titel;
            continue;
          }
        }
      }
      // V9.73.0 testumfeld-1.0: eine harte oder lange Einheit, die nur wegen eines Rad-/Lauf-Tests im Umfeld nirgends Platz hat, wird an ihrem Tag locker (kürzer, wie vor dem Test);
      // sie «steht» weiter für die Einheit des Vorschlags (statt) – verschiebt Silas den Test, kommt die harte Einheit beim nächsten Umplanen zurück
      if (!T[p.von].fest && !istEigen(p.e) && land(p.e) && (hart(p.e) || p.e.art === "lang") && !aktTag(p.von) && erlaubt(p.von, sp)) {
        const g = testGrund(p.von, p.e);
        if (g) {
          const lk = sp === "rad" ? "rad_locker" : "lauf_locker", dd = Math.min(p.e.dauer, rest(p.von), sp === "rad" ? 60 : 40);
          const l = dd >= 30 ? erbe(V66.einheit({ uid: p.e.uid || "test-locker-" + T[p.von].date, vorlage: lk, dauer: Math.floor(dd / 5) * 5, quelle: "vorschlag" }, opt.ctxE || {}), p.e) : null;
          if (l && l.dauer <= rest(p.von)) {
            if (ORD.has(p.e)) ORD.set(l, ORD.get(p.e));
            l.statt = p.e.statt || p.e.id;
            VON.set(l, p.von); belegt[p.von].push(l);
            P.umfeld.push({ titel: p.e.titel, neu: l.titel, date: T[p.von].date, grund: g, von: p.e.dauer, nach: l.dauer });
            if (k) P.weg.push({ titel: k.titel, date: T[p.von].date, grund: "gehört zur langen Ausfahrt", id: k.id, dauer: k.dauer, sport: k.sport, tl: tlVon(k) });
            continue;
          }
        }
      }
      // kraft-plan-1.1: eine harte Einheit, die nur wegen des Krafttrainings am Vortag nirgends Platz hat, wird an ihrem Tag locker
      if (!T[p.von].fest && nachKraft(p.e, p.von) && !aktTag(p.von) && erlaubt(p.von, sp) && rest(p.von) >= p.e.dauer && !regelGrund(p.von, p.e)) {
        const l = erbe(V66.einheit({ uid: p.e.uid || "kraft-locker-" + T[p.von].date, vorlage: sp === "rad" ? "rad_locker" : "lauf_locker", dauer: p.e.dauer, quelle: "vorschlag" }, opt.ctxE || {}), p.e);
        if (l) {
          if (ORD.has(p.e)) ORD.set(l, ORD.get(p.e));
          l.statt = p.e.statt || p.e.id;                                        // V9.26.3: steht für die harte Einheit des Vorschlags
          VON.set(l, p.von); belegt[p.von].push(l);
          const g = schonGrund(p.von);
          P.hinweise.push(g === KRAFT_GRUND ? `«${p.e.titel}» am ${wtK(T[p.von].date)}: Beine nach dem Krafttraining 48 h belastet – locker statt hart (kraft-last-1.0)`
            : `«${p.e.titel}» am ${wtK(T[p.von].date)}: neben einer langen oder harten Aktivität draussen locker statt hart (aktivitaet-plan-1.0)`);
          if (k) { if (erlaubt(p.von, "lauf") && rest(p.von) >= k.dauer) belegt[p.von].push(k); else P.weg.push({ titel: k.titel, date: T[p.von].date, grund: "gehört zur langen Ausfahrt", id: k.id, dauer: k.dauer, sport: k.sport, tl: tlVon(k) }); }
          continue;
        }
      }
      // V9.99.117 tagesregel-2.0 «verdrängen»: eine Schlüsseleinheit (hart oder lang) hat nirgends Platz, weil jeder Tag mit Platz schon 2 Einheiten trägt – sie wird nie als dritte dazugelegt
      // und entfällt nicht; stattdessen weicht eine lockere Einheit des Vorschlags (nicht eigene, feste, Tests, keine lange) auf dem besten Tag. Die Seite meldet es (nie still).
      if ((hart(p.e) || p.e.art === "lang") && !istEigen(p.e) && !istTest(p.e)) {
        // zuerst weicht eine lockere Einheit; eine lange Einheit darf zuletzt auch eine harte Einheit des Vorschlags verdrängen (sie verträgt sich mit ihr nie am selben Tag – hartlang-nie-1.0)
        const weichbar = (x) => VON.has(x) && !istEigen(x) && !istOrtsfest(x) && x.art !== "lang" && x.art !== "koppel" && !istTest(x) && x.sport !== "kraft" && (!hart(x) || p.e.art === "lang");
        let best = null;
        T.forEach((t, j) => {
          if (t.fest || !erlaubt(j, sp) || aktTag(j) || nachKraft(p.e, j) || zaehl(j) < V66.TAGESMAX) return;
          for (const x of belegt[j].filter(weichbar)) {
            const ix = belegt[j].indexOf(x); belegt[j].splice(ix, 1);
            const ok = !regelGrund(j, p.e) && rest(j) >= p.e.dauer, sc = ok ? score(p, j) - x.dauer / 10 - (hart(x) ? 300 : 0) : -Infinity;
            belegt[j].splice(ix, 0, x);
            if (ok && (!best || sc > best.sc)) best = { j, x, sc };
          }
        });
        if (best) {
          const { j } = best, von = VON.get(best.x);
          belegt[j].splice(belegt[j].indexOf(best.x), 1);
          const x = zuruecknehmen(best.x);
          const wx = { titel: x.titel, date: T[von].date, grund: `«${p.e.titel}» hatte sonst keinen Platz – höchstens ${V66.TAGESMAX} Einheiten am Tag (tagesregel-2.0)`, id: x.id, dauer: x.dauer, sport: x.sport, tl: tlVon(x) };
          P.weg.push(wx); WEGE.set(wx, { e: x, von });
          setzen(p, j, p.e, !!k && erlaubt(j, "lauf") && rest(j) >= p.e.dauer + k.dauer);
          continue;
        }
      }
      // V9.99.115 hartlang-nie-1.0: eine harte Einheit, die nur wegen einer langen Einheit am Tag nirgends Platz hat (nie hart und lang an Land am selben Tag), entfällt nicht, sondern steht
      // locker (gleiche Dauer, «statt» merkt sie sich) auf dem besten Tag mit Zeit – mit Hinweis; erst wenn auch dafür kein Tag da ist, entfällt sie
      if (hart(p.e) && land(p.e) && !istEigen(p.e) && !istTest(p.e) && !k) {
        const lk = erbe(V66.einheit({ uid: p.e.uid || "hartlang-locker-" + T[p.von].date, vorlage: sp === "rad" ? "rad_locker" : "lauf_locker", dauer: p.e.dauer, quelle: "vorschlag" }, opt.ctxE || {}), p.e);
        const jx = lk && lk.dauer <= p.e.dauer ? waehle({ e: lk, von: p.von }, (j) => erlaubt(j, sp) && !aktTag(j) && !regelGrund(j, lk) && rest(j) >= lk.dauer, true) : null;
        if (jx != null) {
          if (ORD.has(p.e)) ORD.set(lk, ORD.get(p.e));
          lk.statt = p.e.statt || p.e.id;
          setzen({ e: lk, von: p.von, grund: HARTLANG_GRUND }, jx, lk, false);
          P.hinweise.push(`«${p.e.titel}» am ${wtK(T[jx].date)}: ${HARTLANG_GRUND} – locker statt hart («${lk.titel}», hartlang-nie-1.0)`);
          continue;
        }
      }
      // V9.99.117 tagesregel-2.0: hätte ein Tag Zeit und Sportart, verwehren ihm aber nur Planregeln (z. B. höchstens 2 Einheiten am Tag) den Platz, nennt der Grund diese Regel statt «keine Zeit»
      const regeln = new Set();
      T.forEach((t, j) => { if (t.fest || !erlaubt(j, sp) || aktTag(j) || rest(j) < p.e.dauer) return; const g = regelGrund(j, p.e); regeln.add(g || ""); });
      const nurRegel = regeln.size > 0 && !regeln.has("");
      const wx = { titel: p.e.titel, date: T[p.von].date, grund: V66.VF_SPORT.includes(sp) && !T.some((t, j) => !t.fest && erlaubt(j, sp)) ? "diese Sportart ist an keinem freien Tag erlaubt" : nurRegel ? `an keinem Tag Platz (${[...regeln].join("; ")})` : "an keinem freien Tag genug Zeit",
        id: p.e.id, dauer: p.e.dauer, sport: sp, tl: tlVon(p.e) };
      // V9.27 anpassen-grenzen-1.0: ein Test, der in dieser Woche nirgends passt, wird nie auf einem unpassenden Tag stehen gelassen und löst nicht die Frage «Die Woche geht nicht auf»
      // aus: er entfällt in dieser Woche mit Meldung; den Termin legt Silas im Testkalender in eine passende Woche (nichts wird dort von selbst geändert)
      if (istTest(p.e)) { wx.test = true; wx.ortsfest = true; wx.grund = V66.VF_SPORT.includes(sp) && !T.some((t, j) => !t.fest && erlaubt(j, sp)) ? "diese Sportart ist an keinem Tag dieser Woche erlaubt" : "kein Tag dieser Woche passt (Zeit, Erholung oder Tagesregel)"; }
      P.weg.push(wx); WEGE.set(wx, { e: p.e, von: p.von });
      if (k) P.weg.push({ titel: k.titel, date: T[p.von].date, grund: "gehört zur langen Ausfahrt", id: k.id, dauer: k.dauer, sport: k.sport, tl: tlVon(k) });
    }
    // V9.99.138 tausch-vor-streichen-1.0 (Plan-Prüfung 21.12.2026, 1.4: FatMax, lockerer Lauf und ein Schwimmen entfielen, während ein Tag nur für Schwimmen leer blieb): bevor etwas entfällt, sucht die Seite
    // eine bis zwei Einheiten des Vorschlags, die auf einen anderen Tag passen und so Platz machen. Jeder Zieltag gilt wie beim Verschieben (Sportart, Zeit, Tagesregel, Kraft, Aktivität draussen, Tests).
    // Nie: heute und früher (Garmin ist schon gesendet), Eigenes, Festes, Tests, Ausfahrt mit Koppellauf; nie mehr harte Tage hintereinander als vorher, mindestens ein ganz freier Tag bleibt.
    // Für eine lockere Einheit weichen nur Lockeres und Schwimmen, für eine harte oder lange alles (die Schlüsseltage sollen wegen einer Nebeneinheit nicht wandern).
    // Zuerst die wichtigste Einheit in voller Länge, sonst gekürzt (bis zur kürzesten Fassung); genommen wird die Woche mit dem besten Wochenwert, je Umzug ein Abzug.
    P.platz = [];
    const PLATZ = { zug: 15, minute: 0.4, tiefe: 2 };
    const platzSchaffen = () => {
      const offenT = (j) => !T[j].fest && (!opt.heute || T[j].date > opt.heute);
      const weicht = (x, j) => offenT(j) && VON.has(x) && !(hart(x) && P.zweiHart.length) && !istEigen(x) && !istOrtsfest(x) && !istTest(x) && !x.dicht && x.art !== "koppel" && !(x.art === "lang" && belegt[j].some((y) => y.art === "koppel"));
      // eine verdichtete Einheit (Tempo-Anteile) steht nie neben einer harten: das darf auch ein Umzug nicht ändern
      const dichtNah = () => belegt.reduce((n, L, i) => n + (L.some((x) => x.dicht) && [i - 1, i, i + 1].some((m) => nb(m).some(hartLand)) ? 1 : 0), 0);
      const freie = () => belegt.reduce((n, L) => n + (L.length ? 0 : 1), 0);
      const fertig = new Set();
      for (let runde = 0; runde < 8; runde++) {
        const K = P.weg.filter((x) => WEGE.has(x) && !fertig.has(x)).map((x) => ({ x, e: WEGE.get(x).e, von: WEGE.get(x).von })).filter((k) => !istTest(k.e) && !istEigen(k.e) && k.e.sport !== "kraft")
          .sort((a, b) => PRIO(a.e) - PRIO(b.e) || b.e.dauer - a.e.dauer || a.von - b.von);
        if (!K.length) return;
        const k = K[0], h0 = harteNachbarn(), d0 = dichtNah(), f0 = Math.min(1, freie()); let best = null;
        const legen = (e, tiefe, zuege) => {
          const anfang = !zuege.length;
          for (let j = 0; j < T.length; j++) {
            const Lj = belegt[j]; if (!offenT(j) || !erlaubt(j, e.sport) || aktTag(j) || nachKraft(e, j) || (!anfang && e.art === "lang" && !langOk(e, j))) continue;
            if (!anfang && langLand(e) && Lj.some((x) => x.sport !== e.sport && langLand(x) && x.dauer + e.dauer > 180)) continue;      // V9.99.147 zwei-lange-1.1: auch beim Platzmachen zieht der lange Lauf nicht zur langen Ausfahrt um
            const probe = () => {                                        // e am Tag j: ganz, sonst (nur die Einheit, die sonst entfällt) gekürzt
              if (regelGrund(j, e)) return null;
              if (rest(j) >= e.dauer) return e;
              const m = minDauer(e); if (!anfang || rest(j) < m || m >= e.dauer) return null;
              const n = kuerzer(e, Math.min(e.dauer, rest(j)), opt.o || {}); return n && n.dauer >= m && n.dauer < e.dauer && n.dauer <= rest(j) ? n : null;
            };
            const n0 = probe();
            if (n0) {
              Lj.push(n0); if (anfang) VON.set(n0, k.von);
              const Z = zuege.concat([{ e, n: n0, j }]);
              if (harteNachbarn() <= h0 && freie() >= f0 && dichtNah() <= d0) { const w = wochenWert() - PLATZ.zug * zuege.length - PLATZ.minute * (Z[0].e.dauer - Z[0].n.dauer); if (!best || w > best.w) best = { w, Z }; }
              if (anfang) VON.delete(n0); Lj.splice(Lj.indexOf(n0), 1);
              if (n0 === e) continue;                                     // ganz untergebracht: niemand muss weichen
            }
            if (!tiefe) continue;
            for (const x of Lj.slice()) {
              if (!weicht(x, j) || zuege.some((z) => z.n === x) || (PRIO(k.e) === 2 && (hartLand(x) || x.art === "lang"))) continue;
              const ix = Lj.indexOf(x); Lj.splice(ix, 1);
              const n = probe();
              if (n) { Lj.push(n); if (anfang) VON.set(n, k.von); legen(x, tiefe - 1, zuege.concat([{ e, n, j }])); if (anfang) VON.delete(n); Lj.splice(Lj.indexOf(n), 1); }
              Lj.splice(ix, 0, x);
            }
          }
        };
        legen(k.e, PLATZ.tiefe, []);
        if (!best) { fertig.add(k.x); continue; }
        const Z = best.Z, wo = new Map(Z.slice(1).map((z) => [z.e, belegt.findIndex((L) => L.includes(z.e))]));
        for (const [e, i] of wo) belegt[i].splice(belegt[i].indexOf(e), 1);
        P.weg.splice(P.weg.indexOf(k.x), 1); WEGE.delete(k.x);
        const G = `Platz für «${k.e.titel}»`;
        if (Z[0].n !== k.e && ORD.has(k.e)) ORD.set(Z[0].n, ORD.get(k.e));
        setzen({ e: k.e, von: k.von, grund: Z.length > 1 ? "dort ist jetzt Platz" : "Verfügbarkeit" }, Z[0].j, Z[0].n, false);
        for (const z of Z.slice(1)) {
          const x = wiederGanz(z.e, wo.get(z.e), z.j); belegt[z.j].push(x);
          const r = WEG.get(x), von = VON.get(x);
          if (r) { if (z.j === von) { P.verschoben.splice(P.verschoben.indexOf(r), 1); WEG.delete(x); } else { r.nach = T[z.j].date; r.grund = G; } }
          else if (z.j !== von) { const m = { titel: x.titel, von: T[von].date, nach: T[z.j].date, grund: G }; P.verschoben.push(m); WEG.set(x, m); }
        }
        P.platz.push({ titel: k.e.titel, date: T[Z[0].j].date, weicht: Z.slice(1).map((z) => ({ titel: z.e.titel, von: T[wo.get(z.e)].date, nach: T[z.j].date })) });
      }
    };
    // verfuegbarkeit-1.2: zwei harte Einheiten an Land an Tagen hintereinander – eine davon (zuerst die, die schon verschoben wurde) auf den besten Tag ohne
    // harte Einheit an Land daneben und ohne lange Einheit an Land am selben Tag; geht das für keine der beiden, bleibt es und wird gemeldet
    const hartNebenan = (j, ohne) => [j - 1, j + 1].some((k) => !!B(k) && B(k).some((x) => x !== ohne && hartLand(x)));
    // V9.40.0 tausch-1.0 (Silas am 3.12.2026: «plane dies so, dass es Sinn macht»): findet das Verschieben einer einzelnen Einheit keinen Tag, tauschen zwei Einheiten
    // derselben Sportart an Land ihre Tage – auch zwei Tausche zugleich (Rad-Schlüssel gegen lockeres Rad, Lauf-Schlüssel gegen lockeren Lauf). Nur Einheiten des Vorschlags
    // (nicht eigene, feste, Tests, lange mit Koppel); jeder Tag danach gilt wie beim Verschieben (Sportart, Zeit, Tagesregel, Kraft, Aktivität draussen, Tests, lange Einheit am
    // selben Tag). Genommen wird der Tausch mit den wenigsten harten Tagen hintereinander, dann mit dem besten Wochenwert, dann mit weniger Tauschen; wird es nicht besser, bleibt es.
    const harteNachbarn = () => { let n = 0; for (let i = VOR.length ? -1 : 0; i + 1 < T.length; i++) if (B(i).some(hartLand) && B(i + 1).some(hartLand)) n++; return n; };
    const wochenWert = () => { let g = 0; T.forEach((t, i) => { if (t.fest) return; for (const e of belegt[i].slice()) { if (!VON.has(e)) continue; belegt[i].splice(belegt[i].indexOf(e), 1); g += scoreBasis({ e, von: VON.get(e) }, i); belegt[i].push(e); } }); return g; };
    // Nur Tage nach heute (opt.heute): was heute oder früher in der laufenden Woche steht, ist gemacht oder schon an die Uhr gesendet – der Tausch ändert es nie rückwirkend
    const tauschbar = (e, i) => !T[i].fest && (!opt.heute || T[i].date > opt.heute) && VON.has(e) && land(e) && e.art !== "lang" && e.art !== "koppel" && !istTest(e) && !istEigen(e) && !istOrtsfest(e);
    const passtNach = (e, j) => {                                       // gilt der Tag j für e, wenn e schon dort liegt (e wird für die Prüfung kurz herausgenommen)
      const Lj = belegt[j], k = Lj.indexOf(e); Lj.splice(k, 1);
      const ok = !T[j].fest && erlaubt(j, e.sport) && !aktTag(j) && !nachKraft(e, j) && !regelGrund(j, e)
        && !(hart(e) && (hartNebenan(j, e) || Lj.some((x) => hartLand(x) || (x.art === "lang" && land(x))) || [j - 1, j, j + 1].some((m) => nb(m).some((x) => x !== e && landTest(x)))));
      Lj.splice(k, 0, e); return ok;
    };
    const tauschen = () => {
      const K = []; T.forEach((t, i) => belegt[i].forEach((e) => { if (tauschbar(e, i)) K.push({ e, i }); }));
      const S = []; for (let m = 0; m < K.length; m++) for (let n = m + 1; n < K.length; n++) if (K[m].i !== K[n].i && K[m].e.sport === K[n].e.sport) S.push([K[m], K[n]]);
      const vorher = harteNachbarn(), restV = T.map((t, i) => rest(i));
      const lege = (L) => {
        for (const [x, y] of L) { belegt[x.i].splice(belegt[x.i].indexOf(x.e), 1); belegt[y.i].splice(belegt[y.i].indexOf(y.e), 1); }
        for (const [x, y] of L) { belegt[y.i].push(x.e); belegt[x.i].push(y.e); }
      };
      const zurueck = (L) => {
        for (const [x, y] of L) { belegt[y.i].splice(belegt[y.i].indexOf(x.e), 1); belegt[x.i].splice(belegt[x.i].indexOf(y.e), 1); }
        for (const [x, y] of L) { belegt[x.i].push(x.e); belegt[y.i].push(y.e); }
      };
      const gueltig = (L) => {
        const tage = new Set(); L.forEach(([x, y]) => { tage.add(x.i); tage.add(y.i); });
        if ([...tage].some((j) => rest(j) < Math.min(0, restV[j]))) return false;
        return L.every(([x, y]) => passtNach(x.e, y.i) && passtNach(y.e, x.i));
      };
      let best = null;
      const pruefe = (L) => {
        lege(L);
        try {
          if (!gueltig(L)) return;
          const n = harteNachbarn(); if (n >= vorher) return;
          const w = wochenWert();
          if (!best || n < best.n || (n === best.n && (w > best.w || (w === best.w && L.length < best.L.length)))) best = { L, n, w };
        } finally { zurueck(L); }
      };
      for (const s of S) pruefe([s]);
      for (let m = 0; m < S.length; m++) for (let n = m + 1; n < S.length; n++) {
        const a = S[m], b = S[n];
        if (a[0].e === b[0].e || a[0].e === b[1].e || a[1].e === b[0].e || a[1].e === b[1].e || a[0].i === b[0].i && a[1].i === b[1].i) continue;
        pruefe([a, b]);
      }
      if (!best) return false;
      lege(best.L);
      const grund = "getauscht – nicht zwei harte Tage hintereinander";
      const verlegen = (e, j) => {
        const r = WEG.get(e);
        if (r) { if (j === VON.get(e)) { P.verschoben.splice(P.verschoben.indexOf(r), 1); WEG.delete(e); } else { r.nach = T[j].date; r.grund = grund; } }
        else if (j !== VON.get(e)) { const n = { titel: e.titel, von: T[VON.get(e)].date, nach: T[j].date, grund }; P.verschoben.push(n); WEG.set(e, n); }
      };
      for (const [x, y] of best.L) { verlegen(x.e, y.i); verlegen(y.e, x.i); P.tausch.push({ a: x.e.titel, b: y.e.titel, tage: [T[x.i].date, T[y.i].date] }); }
      return true;
    };
    for (let runde = 0; runde < 4; runde++) {
      let paar = null;
      for (let i = VOR.length ? -1 : 0; i + 1 < T.length && !paar; i++) {
        const a = B(i).find(hartLand), b = B(i + 1).find(hartLand);
        if (a && b) paar = [[i, a], [i + 1, b]];
      }
      if (!paar) break;
      let best = null;
      for (const [i, e] of paar) {
        if (!VON.has(e) || T[i].fest) continue;                           // feste, eigene und gesperrte Einheiten bleiben
        belegt[i].splice(belegt[i].indexOf(e), 1);
        const p = { e, von: VON.get(e) };
        T.forEach((t, j) => {
          if (t.fest || j === i || !erlaubt(j, e.sport) || aktTag(j) || nachKraft(e, j) || rest(j) < e.dauer || hartNebenan(j, e) || regelGrund(j, e)
            || belegt[j].some((x) => hartLand(x) || (x.art === "lang" && land(x)))) return;
          const s = score(p, j) + (VON.get(e) !== i ? 1 : 0);              // bei Gleichstand die schon verschobene
          if (!best || s > best.s) best = { e, i, j, s, von: p.von };
        });
        belegt[i].push(e);
      }
      if (!best) {
        if (tauschen()) continue;                                         // V9.40.0 tausch-1.0: zwei Einheiten derselben Sportart tauschen den Tag
        const [[i, a], [, b]] = paar;
        P.hinweise.push(`Harte Einheiten an zwei Tagen hintereinander: «${a.titel}» (${wtK(datum(i))}${i === -1 ? ", Woche davor" : ""}) und «${b.titel}» (${wtK(datum(i + 1))}) – kein anderer Tag passte (Zeit, Sportart oder lange Einheit)`);
        P.zweiHart.push({ von: datum(i), bis: datum(i + 1), a: a.titel, b: b.titel });
        break;
      }
      belegt[best.i].splice(belegt[best.i].indexOf(best.e), 1);
      best.e = wiederGanz(best.e, best.i, best.j); belegt[best.j].push(best.e);
      const grund = "nicht zwei harte Tage hintereinander", r = WEG.get(best.e);
      if (r) { if (best.j === best.von) { P.verschoben.splice(P.verschoben.indexOf(r), 1); WEG.delete(best.e); } else { r.nach = T[best.j].date; r.grund = grund; } }
      else if (best.j !== best.von) { const n = { titel: best.e.titel, von: T[best.von].date, nach: T[best.j].date, grund }; P.verschoben.push(n); WEG.set(best.e, n); }
    }
    // 3. Runde: lockere Einheiten von vollen Tagen auf einen deutlich besseren Tag (mehr als 20 Punkte), z. B. neben eine verschobene lange Ausfahrt
    for (let i = 0; i < T.length; i++) for (const e of belegt[i].slice()) {
      if (T[i].fest || PRIO(e) !== 2 || !VON.has(e)) continue;
      const p = { e, von: VON.get(e) };
      belegt[i].splice(belegt[i].indexOf(e), 1);
      const jetzt = score(p, i), j = waehle(p, (k) => erlaubt(k, e.sport) && !aktTag(k) && rest(k) >= e.dauer && !regelGrund(k, e), true);
      if (j != null && j !== i && score(p, j) > jetzt + 20) {
        const x = wiederGanz(e, i, j); belegt[j].push(x);
        const r = WEG.get(x);
        if (r) { if (j === p.von) { P.verschoben.splice(P.verschoben.indexOf(r), 1); WEG.delete(x); } else r.nach = T[j].date; }
        else if (j !== p.von) { const n = { titel: x.titel, von: T[p.von].date, nach: T[j].date }; P.verschoben.push(n); WEG.set(x, n); }
      } else belegt[i].push(e);
    }
    // V9.99.146 zwei-lange-1.0: langer Lauf und lange Ausfahrt am selben Tag (zusammen über 3 h), z. B. weil der Sonntag wenig Zeit hat. Hat ein anderer Tag Platz für den langen Lauf, wenn der lockere Lauf dort
    // weicht, tauschen sie: der lange Lauf auf den Wochentag, der lockere auf den kurzen Tag (sonst entfällt er). Nie neben Hartem am selben Tag, nie an festen Tagen; Eigenes und deine langen Tage gelten.
    for (let i = 0; i < T.length; i++) {
      if (T[i].fest) continue;
      const l = belegt[i].find((x) => x.sport === "lauf" && x.art === "lang" && VON.has(x) && !istEigen(x)), ra = belegt[i].find((x) => x.sport === "rad" && x.art === "lang"); if (!l || !ra || l.dauer + ra.dauer <= 180) continue;
      const il = belegt[i].indexOf(l); belegt[i].splice(il, 1); let best = null;
      T.forEach((t, j) => {
        if (j === i || t.fest || (opt.heute && t.date <= opt.heute) || !erlaubt(j, "lauf") || aktTag(j) || !langOk(l, j) || belegt[j].some((x) => hartLand(x) || langLand(x))) return;
        const x = belegt[j].find((y) => y.sport === "lauf" && y.art !== "koppel" && !hart(y) && VON.has(y) && !istEigen(y) && !istOrtsfest(y)) || null, ix = x ? belegt[j].indexOf(x) : -1;
        if (x) belegt[j].splice(ix, 1);
        if (rest(j) >= l.dauer && !regelGrund(j, l)) {
          belegt[j].push(l);
          const m = x ? waehle({ e: x, von: VON.get(x) }, (n) => n !== j && erlaubt(n, "lauf") && !aktTag(n) && rest(n) >= x.dauer && !regelGrund(n, x) && !belegt[n].some((y) => y.sport === "lauf"), true) : null;
          const s = scoreBasis({ e: l, von: VON.get(l) }, j) - (x && m == null ? x.dauer : 0);
          if (!best || s > best.s) best = { j, x, m, s };
          belegt[j].splice(belegt[j].indexOf(l), 1);
        }
        if (x) belegt[j].splice(ix, 0, x);
      });
      if (!best) {
        // kein anderer Tag frei (der Rest der Woche ist vorbei, gesperrt oder zu kurz): kam eine der beiden erst durchs Verschieben auf diesen Tag, läufst du neben der langen Ausfahrt nur kurz und locker
        // (höchstens 45 min) statt des langen Laufs; stehen beide an ihrem gewählten Tag, bleibt es dabei
        const ch = langTage(opt, "lauf"), kl = (VON.get(l) !== i || VON.get(ra) !== i) && !(ch && ch.length === 1 && ch[0] === wt(i)) ? erbe(V66.einheit({ uid: l.uid || "lang-kurz-" + T[i].date, vorlage: "lauf_locker", dauer: Math.min(45, r5(l.dauer)), quelle: "vorschlag" }, opt.ctxE || {}), l) : null;
        if (kl) {
          const o = KURZ.get(l) || l, g = P.gekuerzt.findIndex((y) => y.titel === o.titel && y.nach === l.dauer && !y.umbenannt), r = WEG.get(l); if (g >= 0) P.gekuerzt.splice(g, 1); if (r) { P.verschoben.splice(P.verschoben.indexOf(r), 1); WEG.delete(l); }
          kl.statt = l.statt || l.id; VON.set(kl, VON.get(l)); if (ORD.has(l)) ORD.set(kl, ORD.get(l)); P.gekuerzt.push({ titel: o.titel, date: T[i].date, von: o.dauer, nach: kl.dauer, umbenannt: kl.titel, nebenLang: true });
        }
        belegt[i].splice(il, 0, kl || l); continue;
      }
      const grund = "nicht am Tag der langen Ausfahrt", ziehe = (e, n) => { const v = VON.get(e), r = WEG.get(e); belegt[n].push(e);
        if (r) { if (n === v) { P.verschoben.splice(P.verschoben.indexOf(r), 1); WEG.delete(e); } else { r.nach = T[n].date; r.grund = grund; } } else if (n !== v) { const z = { titel: e.titel, von: T[v].date, nach: T[n].date, grund }; P.verschoben.push(z); WEG.set(e, z); } };
      if (best.x) { belegt[best.j].splice(belegt[best.j].indexOf(best.x), 1); if (best.m != null) ziehe(best.x, best.m); else { const x = zuruecknehmen(best.x), wx = { titel: x.titel, date: T[VON.get(best.x)].date, grund: "der lange Lauf brauchte den Tag", id: x.id, dauer: x.dauer, sport: x.sport, tl: tlVon(x) }; P.weg.push(wx); WEGE.set(wx, { e: x, von: VON.get(best.x) }); } }
      ziehe(l, best.j);
    }
    // V9.78.0 wetter-plan-1.0 (Silas 6.12.2026: «das mit dem Wetter kann ja auch fürs Laufen gut sein – wenn ich im Winter ohnehin Rolle fahre, bevorzuge ich schönes Wetter beim Laufen»):
    // opt.wetter = { "JJJJ-MM-TT": { n: 0–100 } } (Note des Tages, 100 = schön). Eine Einheit, die vom Wetter abhängt (V66.wetterGewicht: im Sommer die lange Ausfahrt, im Winter das Laufen),
    // geht auf einen deutlich schöneren Tag der Woche (Note um mindestens V66.WETTER.schwelle besser), allein oder im Tausch mit einer anderen Einheit; höchstens V66.WETTER.max Änderungen.
    // Nie: heute und morgen (Garmin ist schon gesendet), eigene, feste und ortsfeste Einheiten, Tests, lange Ausfahrt mit Koppellauf, Tage ohne Vorhersage; jeder Zieltag gilt wie beim Verschieben
    // (Sportart, Zeit, Tagesregeln, Kraft, Aktivität draussen); nie mehr harte Tage hintereinander als vorher, und der Wochenwert sinkt nie um mehr als V66.WETTER.verlust.
    P.wetter = [];
    const WT = opt.wetter && typeof opt.wetter === "object" && opt.heute ? opt.wetter : null;
    if (WT) {
      const ab = add(opt.heute, 2), Wz = V66.WETTER;
      const note = (i) => { const x = T[i] && WT[T[i].date]; return x && isNum(x.n) ? x.n : null; };
      const beweglich = (e, i) => !T[i].fest && T[i].date >= ab && VON.has(e) && !istEigen(e) && !istOrtsfest(e) && !istTest(e) && e.art !== "koppel" && !belegt[i].some((x) => x.art === "koppel");
      const wert = (e, i) => { const n = note(i); return n == null ? 0 : V66.wetterGewicht(e, T[i].date) * (n - 50); };
      const gueltig = (e, j) => {                                        // e liegt schon auf Tag j
        if (!passtNach(e, j) || (e.art === "lang" && !langOk(e, j))) return false;                  // bevorzugte Tage für lange Einheiten gelten weiter
        const Lj = belegt[j];
        return !(e.art === "lang" && land(e) && Lj.some((x) => x !== e && (hartLand(x) || (x.art === "lang" && land(x)))));
      };
      const umlegen = (e, j) => {
        const r = WEG.get(e), grund = "schöneres Wetter";
        if (r) { if (j === VON.get(e)) { P.verschoben.splice(P.verschoben.indexOf(r), 1); WEG.delete(e); } else { r.nach = T[j].date; r.grund = grund; } }
        else if (j !== VON.get(e)) { const n = { titel: e.titel, von: T[VON.get(e)].date, nach: T[j].date, grund }; P.verschoben.push(n); WEG.set(e, n); }
      };
      for (let runde = 0; runde < Wz.max; runde++) {
        const w0 = wochenWert(), h0 = harteNachbarn(), r0 = T.map((t, i) => rest(i));
        let best = null;
        const pruefe = (e, i, j, f) => {                                   // e von i nach j, f (oder nichts) von j nach i
          belegt[i].splice(belegt[i].indexOf(e), 1);
          if (f) belegt[j].splice(belegt[j].indexOf(f), 1);
          belegt[j].push(e); if (f) belegt[i].push(f);
          try {
            if (rest(i) < Math.min(0, r0[i]) || rest(j) < Math.min(0, r0[j])) return;
            if (!gueltig(e, j) || (f && !gueltig(f, i))) return;
            const g = wert(e, j) - wert(e, i) + (f ? wert(f, i) - wert(f, j) : 0);
            if (g < Wz.schwelle || (best && g <= best.g)) return;
            if (harteNachbarn() > h0 || wochenWert() < w0 - Wz.verlust) return;
            best = { e, i, j, f, g };
          } finally {
            belegt[j].splice(belegt[j].indexOf(e), 1); if (f) belegt[i].splice(belegt[i].indexOf(f), 1);
            belegt[i].push(e); if (f) belegt[j].push(f);
          }
        };
        T.forEach((t, i) => belegt[i].slice().forEach((e) => {
          if (!beweglich(e, i) || !V66.wetterGewicht(e, t.date) || note(i) == null) return;
          T.forEach((u, j) => {
            if (j === i || Math.abs(j - i) > Wz.tage || note(j) == null || u.fest || u.date < ab) return;
            if (rest(j) >= e.dauer || kap(j) === Infinity) pruefe(e, i, j, null);
            for (const f of belegt[j].slice()) if (beweglich(f, j)) pruefe(e, i, j, f);
          });
        }));
        if (!best) break;
        belegt[best.i].splice(belegt[best.i].indexOf(best.e), 1); belegt[best.j].push(best.e);
        if (best.f) { belegt[best.j].splice(belegt[best.j].indexOf(best.f), 1); belegt[best.i].push(best.f); }
        umlegen(best.e, best.j); if (best.f) umlegen(best.f, best.i);
        P.wetter.push({ titel: best.e.titel, von: T[best.i].date, nach: T[best.j].date, getauscht: best.f ? best.f.titel : null, note: [note(best.i), note(best.j)] });
      }
    }
    // V9.5 zeit-intensitaet-1.0 (Verdichten, Silas' Punkt 3): bleibt nach Verschieben und Kürzen Last übrig, dieselbe Last (TL ± 10 %) in weniger Zeit
    // mit Anteilen Tempo (Z3, unter LT2) – nur lockere und lange Rad- und Laufeinheiten des Vorschlags, höchstens V66.ZIEL.maxDicht je Woche (mit denen an
    // festen Tagen), nie am Tag einer harten Einheit an Land oder daneben, nicht in den 48 h nach dem Krafttraining (Beine belastet, kraft-last-1.0) oder neben einer langen Aktivität draussen.
    // Nicht mit opt.ziel.aus (Erholungs-, Taper-, Rennwoche, «Neu berechnen») und nicht bei Ampel «vorsichtig» (opt.ziel.vorsichtig). Zuerst die grösste Lücke.
    P.dicht = [];
    const Zd = opt.ziel;
    if (Zd && !Zd.aus && !Zd.vorsichtig && typeof Zd.tl === "function") {
      const Z = V66.ZIEL, tlZ = (e) => { try { const x = Zd.tl(e); return isNum(x) ? x : null; } catch (err) { return null; } };
      const dichtbar = (e) => !!e && !!DICHT_TITEL[e.id] && !istEigen(e) && !istOrtsfest(e) && !e.dicht && !e.fatmax && !e.z1 && land(e);
      const ruhig = (j) => !T[j].fest && !T[j].schutz && !testTag.has(j) && !belegt[j].some(istTest) && !(!!B(j + 1) && B(j + 1).some(landTest)) && !aktTag(j) && ![j - 1, j, j + 1].some((k) => !!B(k) && B(k).some(hartLand))
        && !kraftNah(j) && !aktLang(j - 1) && !aktVor(j + 1);
      // die kleinste Menge Tempo (in Blöcken), mit der die Last wieder bei tl0 ± 10 % liegt
      const finden = (e, d, tl0) => {
        for (let z3 = Z.block; z3 <= V66.dichtMax(e.sport, d); z3 += Z.block) {
          const n = dichtFassung(e, d, z3, opt.o || {}); if (!n) return null;
          const x = tlZ(n); if (x == null) return null;
          if (x >= (1 - Z.toleranz) * tl0) return x <= (1 + Z.toleranz) * tl0 ? { n, x } : null;
        }
        return null;
      };
      let zahl = T.reduce((s, t) => s + (t.fest ? t.einheiten.filter((e) => e && e.dicht).length : 0), 0);
      const kand = [];
      T.forEach((t, i) => { if (t.fest) return; for (const e of belegt[i]) { const o0 = KURZ.get(e); if (!o0 || !dichtbar(o0)) continue;
        const t0 = tlZ(o0), t1 = tlZ(e); if (t0 != null && t1 != null && t1 < (1 - Z.toleranz) * t0) kand.push({ art: "kurz", i, e, o0, t0, von: VON.has(e) ? VON.get(e) : i, verlust: t0 - t1 }); } });
      for (const x of P.weg) { const w = WEGE.get(x); if (!w || !dichtbar(w.e)) continue; const t0 = tlZ(w.e); if (t0 != null) kand.push({ art: "weg", x, o0: w.e, von: w.von, t0, verlust: t0 }); }
      kand.sort((a, b) => b.verlust - a.verlust || a.von - b.von);
      for (const k of kand) {
        if (zahl >= Z.maxDicht) break;
        let wahl = null;
        if (k.art === "kurz") { if (ruhig(k.i)) { const f = finden(k.o0, k.e.dauer, k.t0); if (f) wahl = { j: k.i, f }; } }
        else T.forEach((t, j) => {
          if (!ruhig(j) || !erlaubt(j, k.o0.sport) || regelGrund(j, k.o0)) return;
          const top = Math.min(Math.floor(rest(j) / 5) * 5, k.o0.dauer - 5), unten = minDauer(k.o0);
          for (let d = top; d >= unten; d -= 5) {
            const f = finden(k.o0, d, k.t0); if (!f) continue;
            const s = score({ e: k.o0, von: k.von }, j);
            if (!wahl || d > wahl.f.n.dauer || (d === wahl.f.n.dauer && s > wahl.s)) wahl = { j, f, s };
            break;
          }
        });
        if (!wahl) continue;
        const n = wahl.f.n, j = wahl.j;
        if (k.art === "kurz") {
          belegt[j].splice(belegt[j].indexOf(k.e), 1, n); if (ORD.has(k.e)) ORD.set(n, ORD.get(k.e));
          const g = P.gekuerzt.find((x) => x.titel === k.o0.titel && x.date === T[j].date && x.nach === k.e.dauer && !x.dicht); if (g) g.dicht = true;
          const r = WEG.get(k.e); if (r) WEG.set(n, r);
        } else {
          belegt[j].push(n); ORD.set(n, k.von * 100 + 60); P.weg.splice(P.weg.indexOf(k.x), 1);
          if (j !== k.von) { const r = { titel: n.titel, von: T[k.von].date, nach: T[j].date, grund: "verdichtet" }; P.verschoben.push(r); WEG.set(n, r); }
        }
        VON.set(n, k.von);
        P.dicht.push({ titel: k.o0.titel, neu: n.titel, id: k.o0.id, sport: k.o0.sport, date: T[j].date, vonDatum: T[k.von].date, von: k.o0.dauer, nach: n.dauer,
          z3: n.dicht.z3, tlVor: Math.round(k.t0), tlNach: Math.round(wahl.f.x) });
        zahl++;
      }
    }
    // V9.99.115 hartlang-nie-1.0 (Plan-Fehler 19.12.2026: «Krafttraining verdrängt den langen Lauf» – danach stand ein harter Lauf mit dem langen Lauf am selben Tag, und der Notweg nahm es
    // in Kauf): was nach allen Runden noch als harte und lange Einheit an Land am selben Tag steht, wird getrennt – in dieser Reihenfolge: 1. die lange Einheit auf einen anderen Tag, wenn nötig
    // gekürzt (nicht unter ihre Mindestdauer, drei Viertel), 2. die harte Einheit auf einen anderen Tag (ohne harten Nachbarn, ohne lange Einheit), 3. die harte Einheit am Tag locker (gleiche
    // Dauer, «statt» merkt sie sich), 4. die harte Einheit weglassen. Jedes Mal steht der Schritt in den Hinweisen der Woche (alt → neu). Eigene, feste und ortsfeste Einheiten bleiben – sind
    // beide so, bleibt nur der Hinweis.
    const HL_BEWEGBAR = (e) => VON.has(e) && !istEigen(e) && !istOrtsfest(e) && !istTest(e);
    const hlVerlegen = (e, i, j, n) => {                                  // e (Tag i) kommt als n an den Tag j; die Meldung bleibt «von dem Tag, an dem die Seite es zuerst hatte → neuer Tag»
      belegt[i].splice(belegt[i].indexOf(e), 1);
      const von = VON.get(e), r = WEG.get(e), g0 = P.gekuerzt.find((x) => x.titel === e.titel && x.date === T[i].date && x.nach === e.dauer && !x.dicht && !x.umbenannt);
      if (n !== e) { VON.set(n, von); if (ORD.has(e)) ORD.set(n, ORD.get(e)); KURZ.set(n, KURZ.get(e) || e); if (r) { WEG.set(n, r); WEG.delete(e); } }
      if (g0) { g0.date = T[j].date; g0.nach = n.dauer; } else if (n !== e) P.gekuerzt.push({ titel: e.titel, date: T[j].date, von: e.dauer, nach: n.dauer });
      belegt[j].push(n);
      const r2 = WEG.get(n);
      if (r2) { if (j === von) { P.verschoben.splice(P.verschoben.indexOf(r2), 1); WEG.delete(n); } else { r2.nach = T[j].date; r2.grund = HARTLANG_GRUND; } }
      else if (j !== von) { const x = { titel: n.titel, von: T[von].date, nach: T[j].date, grund: HARTLANG_GRUND }; P.verschoben.push(x); WEG.set(n, x); }
    };
    for (let i = 0; i < T.length; i++) {
      if (T[i].fest) continue;
      for (let guard = 0; guard < 4; guard++) {
        const l = belegt[i].find(langLand), h = belegt[i].find((x) => x !== l && hartLand(x));
        if (!l || !h) break;
        const kp = l.sport === "rad" ? belegt[i].find((x) => x.art === "koppel") : null;
        // 1. die lange Einheit (mit ihrem Koppellauf) auf einen anderen Tag, wenn nötig gekürzt
        if (HL_BEWEGBAR(l)) {
          const mm = minDauer(l), brauch = (kp ? kp.dauer : 0);
          const jl = waehle({ e: l, von: VON.get(l) }, (j) => j !== i && erlaubt(j, l.sport) && (!kp || erlaubt(j, "lauf")) && !aktTag(j) && !nachKraft(l, j) && !regelGrund(j, l)
            && !belegt[j].some((x) => hartLand(x) || langLand(x)) && rest(j) >= mm + brauch, false);
          if (jl != null) {
            belegt[i].splice(belegt[i].indexOf(l), 1); const rj = rest(jl) - brauch; belegt[i].push(l);
            const n = rj >= l.dauer ? l : kuerzer(l, Math.min(l.dauer, rj), opt.o || {});
            if (n && n.dauer >= mm && n.dauer <= rj) {
              hlVerlegen(l, i, jl, n);
              if (kp) { belegt[i].splice(belegt[i].indexOf(kp), 1); belegt[jl].push(kp); }
              continue;
            }
          }
        }
        // 2. die harte Einheit auf einen anderen Tag
        if (HL_BEWEGBAR(h)) {
          belegt[i].splice(belegt[i].indexOf(h), 1);
          const jh = waehle({ e: h, von: VON.get(h) }, (j) => j !== i && erlaubt(j, h.sport) && !aktTag(j) && !nachKraft(h, j) && rest(j) >= h.dauer && !hartNebenan(j, h) && !regelGrund(j, h)
            && !belegt[j].some((x) => hartLand(x) || langLand(x)), false);
          belegt[i].push(h);
          if (jh != null) { hlVerlegen(h, i, jh, h); continue; }
          // 3. die harte Einheit am Tag locker (gleiche Dauer)
          const lk = erbe(V66.einheit({ uid: h.uid || "hartlang-locker-" + T[i].date, vorlage: h.sport === "rad" ? "rad_locker" : "lauf_locker", dauer: h.dauer, quelle: "vorschlag" }, opt.ctxE || {}), h);
          if (lk && lk.dauer <= h.dauer) {
            if (ORD.has(h)) ORD.set(lk, ORD.get(h));
            lk.statt = h.statt || h.id;                                    // steht weiter für die harte Einheit des Vorschlags (Löschen merkt sie sich)
            VON.set(lk, VON.get(h)); belegt[i][belegt[i].indexOf(h)] = lk;
            P.hinweise.push(`«${h.titel}» am ${wtK(T[i].date)}: ${HARTLANG_GRUND} – locker statt hart («${lk.titel}», hartlang-nie-1.0)`);
            continue;
          }
          // 4. zuletzt weglassen
          belegt[i].splice(belegt[i].indexOf(h), 1);
          const vonH = VON.get(h), h0 = zuruecknehmen(h);
          const wx = { titel: h0.titel, date: T[i].date, grund: `${HARTLANG_GRUND} – für «${l.titel}» kein anderer Tag (hartlang-nie-1.0)`, id: h0.id, dauer: h0.dauer, sport: h0.sport, tl: tlVon(h0) };
          P.weg.push(wx); WEGE.set(wx, { e: h0, von: vonH });
          continue;
        }
        P.hinweise.push(`${TAG_LANG[V66.wtNr(T[i].date) - 1]}: «${h.titel}» und «${l.titel}» – ${HARTLANG_GRUND}; beide stehen fest oder sind von dir gesetzt, die Seite ändert sie nicht`);
        break;
      }
    }
    // nach-belastung-1.0 (V9.99.150): steht eine harte Einheit an Land am Tag nach einer grossen Belastung (V66.NACH_BELASTUNG), geht sie auf einen anderen passenden Tag oder tauscht mit einer lockeren Einheit oder dem
    // Schwimmen. Nie auf Kosten anderer Regeln (Zeit, Sportart, Tagesregel, Kraft, Tests, zwei harte Tage hintereinander, freier Tag). Passt nichts, bleibt sie stehen: eine Schlüsseleinheit der Woche ist mehr wert als ein
    // vielleicht müder Tag – die Woche sagt es, und der Coach fragt am Tag selbst, wenn die Last wirklich so hoch war.
    { const G = "nicht am Tag nach einer grossen Belastung", offenT = (j) => !T[j].fest && (!opt.heute || T[j].date > opt.heute), freie = () => belegt.reduce((n, L) => n + (L.length ? 0 : 1), 0);
      const ziehe = (e, i, j) => { const x = wiederGanz(e, i, j); belegt[j].push(x); const v = VON.get(x), r = WEG.get(x);
        if (r) { if (j === v) { P.verschoben.splice(P.verschoben.indexOf(r), 1); WEG.delete(x); } else { r.nach = T[j].date; r.grund = G; } } else if (j !== v) { const z = { titel: x.titel, von: T[v].date, nach: T[j].date, grund: G }; P.verschoben.push(z); WEG.set(x, z); } };
      const raus = (e, i) => belegt[i].splice(belegt[i].indexOf(e), 1), weich = (x) => HL_BEWEGBAR(x) && !hart(x) && x.art !== "lang" && x.art !== "koppel" && !x.dicht;
      const schwere = () => T.reduce((n, t, i) => n + (nachSchwer(i) && belegt[i].some(hartLand) ? 1 : 0), 0);
      for (let i = 0; i < T.length; i++) {
        const h = belegt[i].find((x) => hartLand(x) && HL_BEWEGBAR(x)); if (!h || !nachSchwer(i) || !offenT(i)) continue;
        const h0 = harteNachbarn(), s0 = schwere(), f0 = Math.min(1, freie()), r0 = T.map((t, k) => rest(k)); let best = null;
        const pruefe = (j, x) => {                                        // h von i nach j, x (oder nichts) von j nach i
          raus(h, i); if (x) raus(x, j); belegt[j].push(h); if (x) belegt[i].push(x);
          if (rest(j) >= Math.min(0, r0[j]) && rest(i) >= Math.min(0, r0[i]) && passtNach(h, j) && (!x || passtNach(x, i)) && harteNachbarn() <= h0 && schwere() < s0 && freie() >= f0) { const w = wochenWert() - (x ? 15 : 0); if (!best || w > best.w) best = { j, x, w }; }
          raus(h, j); if (x) raus(x, i); belegt[i].push(h); if (x) belegt[j].push(x);
        };
        for (let j = 0; j < T.length; j++) { if (j === i || !offenT(j) || !erlaubt(j, h.sport)) continue; pruefe(j, null); for (const x of belegt[j].slice()) if (weich(x)) pruefe(j, x); }
        if (!best) { P.hinweise.push(`«${h.titel}» am ${wtK(T[i].date)}: am Tag nach einer grossen Belastung, kein anderer Tag passte – bist du müde, bietet der Coach dann «locker» an (nach-belastung-1.0)`); continue; }
        raus(h, i); if (best.x) raus(best.x, best.j); ziehe(h, i, best.j); if (best.x) ziehe(best.x, best.j, i);
      } }
    // tausch-vor-streichen-1.0: ganz am Schluss (nach dem Trennen harter Tage und von hart und lang) – sonst nähme eine lockere Einheit den Platz, den eine harte oder lange noch braucht
    if (!opt.ohnePlatz) platzSchaffen();
    // V9.73.0 testumfeld-1.0 – der Check: was um einen Rad-/Lauf-Test nicht ruhig ist und nicht geändert werden konnte (eigene oder feste Einheit, vergangener Tag, Woche davor oder
    // kein anderer Tag), wird gemeldet – nie still. Jede Meldung beginnt mit «Testumfeld:» (der Bericht zeigt sie).
    T.forEach((t, k) => belegt[k].filter(landTest).forEach((test) => {
      for (const u of umfeld(k, test)) {
        if (landTest(u.x) && u.j < k) continue;                                  // zwei Tests: nur einmal melden (vom früheren aus)
        const fest = u.j < 0 ? "Woche davor" : T[u.j].fest ? (T[u.j].date < (opt.heute || "") ? "schon gemacht" : "Tag fest") : istEigen(u.x) ? "von dir gesetzt" : "kein anderer Tag passte";
        const rel = u.j < k ? (k - u.j === 1 ? "am Tag davor" : "zwei Tage davor") : u.j > k ? "am Tag danach" : "am gleichen Tag";
        P.hinweise.push(landTest(u.x) ? `Testumfeld: ${test.titel} (${wtK(t.date)}) und ${u.x.titel} (${wtK(datum(u.j))}) an Tagen hintereinander – der zweite misst müde, besser zwei Tage Abstand (${fest})`
          : `Testumfeld: ${test.titel} am ${wtK(t.date)} – «${u.x.titel}» ${rel} (${wtK(datum(u.j))}, ${langLand(u.x) ? "lang" : "hart"}): ${fest} – die Messung wird dadurch unsicherer`);
      }
    }));
    // V9.99.146 wieder-ganz-1.0: ist eine Einheit gekürzt, weil am Tag eine andere stand, die danach entfiel oder umzog, bekommt sie ihre volle Länge zurück (vorher blieb VO2max bei 36 statt 50 min, obwohl der Tag Platz hatte)
    T.forEach((t, i) => { if (t.fest) return; for (const e of belegt[i].slice()) { if (!KURZ.has(e) || e.dicht || e.statt !== KURZ.get(e).statt) continue; const ix = belegt[i].indexOf(e); belegt[i].splice(ix, 1); const x = wiederGanz(e, i, i); belegt[i].splice(ix, 0, x); } });
    // V9.99.146 koppel-mit-rad-1.0: ein Koppellauf ohne Rad-Einheit am selben Tag ergibt keinen Sinn (die Ausfahrt ist umgezogen, entfallen oder von dir gelöscht) – er entfällt mit; eigene und gesperrte bleiben
    T.forEach((t, i) => { if (t.fest || belegt[i].some((x) => x.sport === "rad")) return;
      for (const k of belegt[i].filter((x) => x.art === "koppel" && !istEigen(x) && !x.gesperrt)) { belegt[i].splice(belegt[i].indexOf(k), 1); P.weg.push({ titel: k.titel, date: t.date, grund: "gehört zur Ausfahrt", id: k.id, dauer: k.dauer, sport: k.sport, tl: tlVon(k), ortsfest: true }); } });
    // V9.99.117 tagesregel-2.0: mehr als 2 Einheiten an einem Tag setzt die Seite nie von sich aus; kommt es trotzdem vor (Festes, Eigenes oder von dir Gesetztes liegt schon dort,
    // oder eine Einheit hatte sonst keinen Tag), sagt sie es – nie still
    T.forEach((t, i) => { if (t.fest || zaehl(i) <= V66.TAGESMAX || !belegt[i].some((x) => VON.has(x))) return;
      P.dritte.push({ date: t.date, n: zaehl(i) });
      const fremd = belegt[i].some((x) => !VON.has(x) && x.art !== "koppel");
      P.hinweise.push(`${TAG_LANG[V66.wtNr(t.date) - 1]}: ${zaehl(i)} Einheiten an einem Tag – mehr als ${V66.TAGESMAX} sind unpraktisch${fremd ? " (Festes oder von dir Gesetztes steht schon dort)" : " (kein anderer Tag hatte Platz)"}`); });
    // grenzen-1.0: über der Zeit steht nur, was fest ist (eigene Einheit, gesperrt, Test, Kurs, Kraft, Aktivität draussen) – mit Meldung, nie still
    T.forEach((t, i) => {
      if (t.fest || testTag.has(i) || !isFinite(kap(i)) || rest(i) >= 0) return;
      const eig = belegt[i].filter((e) => istEigen(e)), art = eig.length && eig.length === belegt[i].length ? (eig.length === 1 ? "deine eigene Einheit" : "deine eigenen Einheiten")
        : eig.length ? "deine eigenen und feste Einheiten" : "feste Einheiten";
      P.hinweise.push(`${TAG_LANG[V66.wtNr(t.date) - 1]}: ${ZEIT.min(-rest(i))} mehr geplant als verfügbar (${art})`);
    });
    // verfuegbarkeit-1.1: eine lange Einheit, die an keinem deiner Tage für lange Einheiten Platz hatte, wird gemeldet (Empfehlung, nie still)
    for (let i = 0; i < T.length; i++) for (const e of belegt[i]) {
      const LT = e.art === "lang" && !T[i].fest ? langTage(opt, e.sport) : null;
      if (LT && !LT.includes(wt(i))) P.hinweise.push(`«${e.titel}» am ${wtK(T[i].date)} statt an deinem Tag für lange Einheiten (${LT.map((n) => TAGW[n - 1]).join(", ")}): dort ist kein Platz (Zeit oder Sportart laut Verfügbarkeit, andere Einheiten am Tag)`);
    }
    // tausch-vor-streichen-1.0: «gekürzt» nennt immer den Tag, an dem die Einheit am Schluss steht (auch nach einem Tausch oder Wetter-Umzug)
    T.forEach((t, i) => { if (t.fest) return; for (const e of belegt[i]) { const o = KURZ.get(e); if (!o) continue;
      const g = P.gekuerzt.filter((x) => x.titel === o.titel && x.nach === e.dauer && !x.umbenannt); if (g.length === 1) g[0].date = t.date; } });
    // V9.27 anpassen-grenzen-1.0: Güte dieses Wochenplans (Summe der Tageswerte aller verteilten Einheiten ohne Abweichung; Einheiten, die entfallen, und harte Tage
    // hintereinander zählen stark ab) – die Reihenfolge der Vorschläge bei «Anpassen» (der beste zuerst)
    { let bew = 0;
      T.forEach((t, i) => { if (t.fest) return; for (const e of belegt[i].slice()) { if (!VON.has(e)) continue; belegt[i].splice(belegt[i].indexOf(e), 1); bew += scoreBasis({ e, von: VON.get(e) }, i); belegt[i].push(e); } });
      P.bewertung = Math.round(bew - 150 * P.weg.length - 100 * P.zweiHart.length - 20 * P.hinweise.length); }
    let geaendert = false;
    const out = T.map((t, i) => {
      if (t.fest) return t;
      const ord = (e) => { const o = ORD.has(e) ? ORD.get(e) : null; return o != null && Math.floor(o / 100) === i ? o % 100 : 1000 + (o == null ? 99 : o); };
      belegt[i].sort((a, b) => ord(a) - ord(b) || (a.art === "koppel") - (b.art === "koppel"));
      // V7.6: erst ordnen, dann vergleichen – nur die Reihenfolge des Einfügens ist keine Änderung
      const alt = t.einheiten.map((e) => `${e.id}:${e.dauer}`).join("|"), neu = belegt[i].map((e) => `${e.id}:${e.dauer}`).join("|");
      if (alt === neu) return t;
      geaendert = true;
      const leer = !belegt[i].length, keinT = V66.vfKein(V[i]);
      return Object.assign({}, t, { einheiten: belegt[i], ruhetag: leer, notiz: leer ? (keinT ? "kein Training (Verfügbarkeit)" : t.notiz || null) : null });
    });
    return { tage: out, protokoll: P, geaendert: geaendert || P.hinweise.length > 0 };
  }
  /** Meldungen in Worten (für die Hinweise der Woche). */
  /**
   * V9.99.121 gestrichen-sicht-1.0 (Prüfung 21.12.2026, 2.2: «was die Seite streicht, muss man sehen»): was in dieser Woche ENTFÄLLT, nur Schlüssel-, lange, Test- und
   * Krafteinheiten (Lockeres und Aktivierung zählen nicht; was du selbst gelöscht hast, steht in E.gestrichen und zählt nicht).
   * Quellen: E.verteilung.fehlt.einheiten (gespeicherte Woche) bzw. verteilung.weg (Vorschlag), Kraft aus w.kraft (Status «weg»; Rennwoche, Taper und «abgelöst» sind
   * gewollt und stehen nicht hier). alt = die gespeicherte Woche ist nach älteren Plan-Regeln gerechnet (E.verteilung.regeln fehlt oder ist älter) UND es fehlt etwas –
   * dann bietet die Seite «Neu verteilen» an (nie still). → { liste: [{ art: «einheit»|«kraft», titel, date, dauer, grund }], alt }
   */
  V66.gestrichen = function (w, E, kraft) {
    const V = E && E.verteilung ? E.verteilung : null, SCH = new Set(["schluessel", "schluessel_s", "lang", "test", "koppel"]);
    const roh = V && V.fehlt && Array.isArray(V.fehlt.einheiten) ? V.fehlt.einheiten
      : w && w.verteilung && Array.isArray(w.verteilung.weg) ? w.verteilung.weg.filter((x) => x && !x.ortsfest && isNum(x.dauer)).map((x) => ({ titel: x.titel, vorlage: x.id || null, dauer: x.dauer, date: x.date || null, grund: x.grund || null })) : [];
    const liste = [];
    for (const x of roh) { const b = x && x.vorlage ? (EXTRA[x.vorlage] || V64.BAUSTEINE[x.vorlage]) : null; if (b && SCH.has(b.art)) liste.push({ art: "einheit", titel: x.titel, date: x.date || null, dauer: x.dauer, grund: x.grund || null }); }
    const k = kraft || (w && w.kraft) || null;
    if (k && k.status === "weg" && !/^(Rennwoche|Taper|abgelöst)/.test(String(k.grund || ""))) liste.push({ art: "kraft", titel: "Krafttraining", date: null, dauer: isNum(k.dauer) ? k.dauer : null, grund: k.grund || null });
    liste.sort((a, b) => (a.art === "kraft") - (b.art === "kraft") || String(a.date || "9").localeCompare(String(b.date || "9")));   // nach Tag, Krafttraining zuletzt
    const alt = !!(E && E.ganz && V && V.regeln !== V66.VERSIONS.regeln && liste.length);
    return { liste, alt };
  };
  /** «Entfällt: lange Ausfahrt (Sa), Krafttraining» für die Zeile auf der Startseite und im Wochenkopf. dtag(date) → Kurzname des Tages. */
  V66.gestrichenText = function (g, dtag) {
    if (!g || !g.liste || !g.liste.length) return "";
    const n = (x) => x.titel + (x.date && dtag ? ` (${dtag(x.date)})` : "");
    return `Entfällt: ${g.liste.slice(0, 3).map(n).join(", ")}${g.liste.length > 3 ? ` und ${g.liste.length - 3} weitere` : ""}`;
  };
  V66.verteilText = function (P) {
    if (!P) return [];
    const out = [];
    for (const x of P.verschoben) out.push(`«${x.titel}» von ${wtK(x.von)} auf ${wtK(x.nach)} verschoben (${x.grund || "Verfügbarkeit"})`);
    for (const x of P.gekuerzt) if (!x.dicht) out.push(x.umbenannt ? `«${x.titel}» am ${wtK(x.date)} als «${x.umbenannt}» ${ZEIT.min(x.nach)} statt ${ZEIT.min(x.von)} (${x.rennzeit ? "Rennwoche: zu wenig Zeit am Tag" : x.nebenLang ? "nicht lang neben der langen Ausfahrt – zwei-lange-1.0" : "für eine lange Einheit zu kurz – tagesregel-1.0"})`
      : `«${x.titel}» am ${wtK(x.date)} ${ZEIT.min(x.nach)} statt ${ZEIT.min(x.von)} (Verfügbarkeit)`);
    for (const x of P.zusammen || []) out.push(x.eingebaut ? `«${x.eingebaut}» (${ZEIT.min(x.von)}) am ${wtK(x.date)} in «${x.titel}» eingebaut: ${ZEIT.min(x.nach)} (nie zwei ${x.sport === "rad" ? "Radfahrten" : "Läufe"} am Tag, die lange Einheit geht vor)`
      : `«${x.titel}» (${wtK(x.vonDatum)}) mit dem Schwimmen am ${wtK(x.date)} zusammengelegt: ${ZEIT.min(x.nach)} statt ${ZEIT.min(x.von)} (nie zweimal Schwimmen am Tag)`);
    for (const x of P.weg) out.push(x.test ? `«${x.titel}» (${wtK(x.date)}) entfällt in dieser Woche: ${x.grund} – den Termin im Testkalender in eine passende Woche legen`
      : `«${x.titel}» (${wtK(x.date)}) entfällt: ${x.grund}`);
    for (const x of P.umfeld || []) out.push(`«${x.titel}» am ${wtK(x.date)} durch «${x.neu}» ersetzt (${x.grund}${x.nach !== x.von ? `; ${ZEIT.min(x.nach)} statt ${ZEIT.min(x.von)}` : ""})`);   // V9.73.0 testumfeld-1.0
    for (const x of P.dicht || []) out.push(V66.zielText("dicht", x));          // V9.5 zeit-intensitaet-1.0
    return out.concat(P.hinweise);
  };
  /** Summen einer Woche neu (wie V64.woche): Minuten je Sportart, Verteilung, Prüfung. */
  function summenNeu(out, w) {
    const minuten = { schwimm: 0, rad: 0, lauf: 0 }, z = { locker: 0, mittel: 0, hart: 0 };
    for (const t of out.tage) for (const e of t.einheiten || []) {
      if (minuten[e.sport] != null) minuten[e.sport] += e.dauer;
      if (e.minuten) for (const k of ["locker", "mittel", "hart"]) z[k] += e.minuten[k] || 0;
    }
    minuten.total = minuten.schwimm + minuten.rad + minuten.lauf;
    const tid = V64.tid(z);
    return Object.assign(out, { minuten, zonen: z, tid, pruefung: V64.pruefen(w.modell, tid, { erholung: w.erholung, taper: w.taper, rennwoche: out.tage.some((t) => t.rennen),
      gekappt: !!(w.gekappt && w.gekappt.length) }) });
  }
  V66.summen = summenNeu;                                               // V7.4: auch für die Ampel-Schicht (js/v74.js); V7.6.1 V76.abstimmen
  const bausteinO = (w, ctx) => ({ phase: w && w.phase, css_s: ctx && ctx.css_s, kurz: !!(w && (w.taper || w.erholung)) });
  /** Vorschlag einer ganzen Woche (V64.woche) nach deiner Verfügbarkeit – unabhängig vom heutigen Tag, damit vergangene Tage stehen bleiben.
   *  ctx = { css_s }. → neue Woche (w bleibt unverändert) mit `verteilung` und den Meldungen in `hinweise`; ohne Wirkung dieselbe Woche. */
  V66.wocheVerteilt = function (w, verf, ctx) {
    if (!w || !Array.isArray(w.tage)) return w;
    // V7.6: auch ohne eingetragene Verfügbarkeit, wenn lange Tage gewählt sind oder ein Krafttraining in der Woche steht (dann ohne Zeitgrenzen)
    const mitVerf = !!(verf && !verf.leer && w.tage.some((t) => verf(t.date)));
    // V7.7: ebenso mit einer Aktivität draussen (ihr Tag und die Nachbartage)
    const zwingt = !!((ctx && ctx.lang && (langTage(ctx, "rad") || langTage(ctx, "lauf"))) || w.tage.some((t) => (t.einheiten || []).some((e) => e.sport === "kraft" || e.art === "draussen"))
      || V66.vortagBindet(ctx && ctx.vorher) || !!(ctx && ctx.wetter && ctx.heute && Object.keys(ctx.wetter).some((d) => w.tage.some((t) => t.date === d))));
    if (!mitVerf && !zwingt) return w;
    const r = V66.verteilen(w.tage.map((t) => Object.assign({}, t, { fest: false })), mitVerf ? verf : () => null, { o: bausteinO(w, ctx), lang: ctx && ctx.lang, ctxE: ctx && ctx.ctxE,
      vorher: ctx && ctx.vorher, vorherDatum: ctx && ctx.vorherDatum, heute: ctx && ctx.heute, ziel: ctx && ctx.ziel && mitVerf ? ctx.ziel : null, wetter: ctx && ctx.wetter });          // V9.5: Verdichten; V9.40.0: heute für den Tausch
    if (!r.geaendert) return w;
    const out = Object.assign({}, w, { tage: r.tage.map((t) => { const c = Object.assign({}, t); delete c.fest; return c; }),
      verteilung: Object.assign({ v: V66.VERSIONS.verfuegbarkeit }, r.protokoll), hinweise: (w.hinweise || []).concat(V66.verteilText(r.protokoll)) });
    return summenNeu(out, w);
  };
  /** Gespeicherte Einheit (Spezifikation) aus einer Einheit: Vorlage und Dauer, Quelle bleibt. */
  const spezVon = (e, uid) => (e.spec ? Object.assign({}, e.spec, { dauer: e.dauer }) : { uid, vorlage: e.id, dauer: e.dauer, quelle: "vorschlag" });
  /** «Anpassen»: Rest der Woche (ab heute, ohne gesperrte Tage) nach der Verfügbarkeit neu verteilen; eigene Einheiten und Gesperrtes bleiben. */
  function anpassen(E, ctx) {
    if (!ctx.verf) return "Verfügbarkeit nicht bekannt";
    const tage = Array.from({ length: 7 }, (_, i) => add(E.montag, i)).map((d) => {
      const t = E.tage[d] || {}, fest = d < ctx.heute || !!t.gesperrt;
      const einheiten = (t.einheiten || []).map((s) => { const e = V66.einheit(s, ctx.ctxE || {}); return e ? Object.assign(e, { spec: s }) : null; }).filter(Boolean);
      return { date: d, wt: wtK(d), ruhetag: !einheiten.length, einheiten, fest, rennen: ctx.rennen ? ctx.rennen(d) : undefined, vorRennen: ctx.vorRennen ? ctx.vorRennen(d) : undefined };
    });
    const r = V66.verteilen(tage, ctx.verf, { o: ctx.o || {}, lang: ctx.lang, ctxE: ctx.ctxE });
    for (const t of r.tage) if (!t.fest) {
      const used = new Set();
      E.tage[t.date].einheiten = t.einheiten.map((e, i) => { const s = spezVon(e, `v-${t.date}-${i}`); if (used.has(s.uid)) s.uid = `v-${t.date}-${i}-${used.size}`; used.add(s.uid); return s; });
    }
    E.verteilung = { v: V66.VERSIONS.verfuegbarkeit, regeln: V66.VERSIONS.regeln, art: "anpassen", am: ctx.jetzt || new Date().toISOString(), meldungen: V66.verteilText(r.protokoll).slice(0, 20) };
    return null;
  }
  /** «Neu berechnen» (auch «Änderungen verwerfen»): ab heute wieder der Vorschlag, gesperrte Tage bleiben. Ganz festgehaltene Wochen werden mit
   *  dem unverteilten Vorschlag (ctx.roh) neu verteilt; künftige Wochen ohne Sperren folgen wieder von selbst dem Vorschlag. */
  /** V7.3: Tag mit Sperre oder mit einer gesperrten Einheit – bleibt bei «Neu berechnen» so, wie er ist. */
  const festTag = (t) => !!t && (!!t.gesperrt || (Array.isArray(t.einheiten) && t.einheiten.some((s) => s && s.gesperrt)));
  function neuBerechnen(E, ctx, tag) {
    const tageW = Array.from({ length: 7 }, (_, i) => add(E.montag, i));
    delete E.gestrichen;                                                  // V9.2: Stufe 2 vergisst Streichungen (und Anker, siehe unten)
    // V9.5 zeit-intensitaet-1.0 (Silas 22.11.: «↶ und Neu nehmen beides zurück»): ohne Zeit als Ziel und Verdichten, bis sich die Eingaben ändern
    delete E.zielAus;
    const zielAus = () => { if (ctx.ziel) E.zielAus = { fp: V66.zielFp(E, ctx.verf, tageW), am: ctx.jetzt || new Date().toISOString() }; };
    const gesperrt = tageW.filter((d) => festTag(E.tage[d])), vorbei = tageW.filter((d) => d < ctx.heute && E.tage[d] && Array.isArray(E.tage[d].einheiten));
    if (!E.ganz) { for (const d of Object.keys(E.tage)) if (d >= ctx.heute && !festTag(E.tage[d])) E.tage[d].einheiten = null; zielAus(); return null; }
    if (!gesperrt.length && !vorbei.length) { E.tage = {}; delete E.ganz; delete E.verteilung; zielAus(); return null; }        // ganz neu: wieder automatisch
    if (!ctx.roh) return "Vorschlag nicht bekannt";
    // V9.2 umplanen-1.0: ohne Anker an den freien Tagen, dann derselbe Kern wie jedes Umplanen (vergangene und gesperrte Tage bleiben)
    if (ctx.verf || ctx.vorschlag) {
      for (const d of tageW) if (!(d < ctx.heute || festTag(E.tage[d]))) tag(d).einheiten = [];
      zielAus();
      const f = umplanen(E, ctx, {});
      if (!f && E.verteilung) E.verteilung.art = "neu";
      return f;
    }
    // Was an festen Tagen (vergangen, gesperrt) über deren eigenen Vorschlag hinaus steht, wurde dorthin verschoben: nicht nochmals verteilen
    const verbraucht = [];
    for (const d of tageW) {
      const t = E.tage[d]; if (!(d < ctx.heute || festTag(t)) || !t || !Array.isArray(t.einheiten)) continue;
      const roh = (ctx.roh(d) || []).map((e) => e.id);
      for (const s of t.einheiten) { if (s.quelle !== "vorschlag") continue; const j = roh.indexOf(s.vorlage); if (j >= 0) roh.splice(j, 1); else verbraucht.push(s.vorlage); }
    }
    const tage = tageW.map((d) => {
      const t = E.tage[d] || {}, fest = d < ctx.heute || festTag(t);
      const einheiten = fest ? (t.einheiten || []).map((s) => V66.einheit(s, ctx.ctxE || {})).filter(Boolean) : (ctx.roh(d) || []).map((e) => Object.assign({}, e));
      return { date: d, wt: wtK(d), ruhetag: !einheiten.length, einheiten, fest, rennen: ctx.rennen ? ctx.rennen(d) : undefined, vorRennen: ctx.vorRennen ? ctx.vorRennen(d) : undefined };
    });
    const r = { tage, protokoll: null };
    for (const t of r.tage) if (!t.fest) tag(t.date).einheiten = t.einheiten.map((e, i) => spezVon(e, `v-${t.date}-${i}`));
    E.verteilung = undefined;
    return null;
  }

  /* ---------------- V9.2 umplanen-1.0 (Auftrag «Woche wie Enduco», Etappe W1) ---------------- */
  /** Vorlagen, die an ihrem Tag bleiben und darum auch als gespeicherte Einheit für ihre Einheit im Vorschlag stehen. */
  const ORTSFEST_V = new Set(["schwimm_kurs", "aktivierung", "test_rad", "test_lauf", "test_css", "kraft"]);
  /** Für welche Einheit des Vorschlags steht eine gespeicherte Einheit (Vorlagen-Kennung) – oder für keine (eigene, dazugefügte)?
   *  Vorschlags-Einheiten, von Hand geänderte oder verschobene (Kennung «v-…»), ersetzte (statt) und alles Ortsfeste (Kraft, Tests, Kurs, Aktivierung,
   *  Aktivitäten draussen). Was dafür steht, verbraucht beim Umplanen die passende Einheit des Vorschlags – so steht nichts doppelt. */
  function stehtFuer(s) {
    if (!s || s.zusatz === true) return null;                           // V9.5: zusätzliche Einheit (Zeit als Ziel) steht für keine des Vorschlags
    if (typeof s.statt === "string" && s.statt) return s.statt;
    if (s.quelle === "bibliothek" || !s.vorlage) return null;
    if (s.quelle === "vorschlag" || /^v-/.test(String(s.uid || "")) || ORTSFEST_V.has(s.vorlage) || (EXTRA[s.vorlage] && EXTRA[s.vorlage].draussen)) return s.vorlage;
    return null;
  }
  V66.stehtFuer = stehtFuer;
  /** V9.26.3 loeschen-endgueltig-1.0: für welche Einheit des Vorschlags steht eine Vorschlags-Einheit (Name der Vorlage)? Eine umbenannte Einheit
   *  («Grundlage» statt der zu kurzen langen Ausfahrt) kennt ihre Herkunft in `statt`; ältere gespeicherte Wochen kennen sie noch nicht – dort zeigt ein
   *  Probelauf des Umplanens (auf einer Kopie), wofür sie steht. Ohne Ergebnis: die eigene Vorlage wie bisher. */
  function ursprungVon(E, ctx, d, x) {
    const id = stehtFuer(x);
    if (!x || x.quelle !== "vorschlag" || x.statt || x.zusatz === true) return id;
    try {
      const m = /^v-(\d{4}-\d{2}-\d{2})-(\d+)$/.exec(String(x.uid || ""));
      if (m && typeof ctx.vorschlag === "function") { const q = (ctx.vorschlag(m[1]) || [])[+m[2]]; if (q && q.id === x.vorlage && typeof q.statt === "string" && q.statt) return q.statt; }
      if (typeof ctx.roh !== "function") return id;
      const K = JSON.parse(JSON.stringify(E));
      if (umplanen(K, ctx, { behalten: true })) return id;
      const hit = (((K.tage || {})[d] || {}).einheiten || []).find((s) => s && s.statt && s.vorlage === x.vorlage && s.dauer === x.dauer);
      return hit ? hit.statt : id;
    } catch (err) { return id; }
  }
  /** Anker: was Silas selbst gesetzt hat (eigene oder Bibliothek, Dauer oder Inhalt geändert, ersetzt, Coach angenommen, verschoben) oder gesperrt ist. */
  const istAnkerSpec = (s) => !!s && (s.quelle === "eigen" || s.quelle === "bibliothek" || !!s.gesperrt || s.anker === true);
  V66.istAnker = istAnkerSpec;
  /** Zurückgeholte Einheit: die passende Streichung (gleiche Vorlage, am nächsten Tag) fällt weg. */
  function streichungWeg(E, s, d) {
    const id = stehtFuer(s); if (!id || !Array.isArray(E.gestrichen) || !E.gestrichen.length) return;
    let best = -1;
    E.gestrichen.forEach((x, i) => { if (x && x.vorlage === id && (best < 0 || Math.abs(tageAbstand(x.date, d)) < Math.abs(tageAbstand(E.gestrichen[best].date, d)))) best = i; });
    if (best >= 0) E.gestrichen.splice(best, 1);
    if (!E.gestrichen.length) delete E.gestrichen;
  }
  const tageAbstand = (a, b) => (typeof a === "string" && typeof b === "string" ? Math.round((Date.parse(a + "T12:00:00Z") - Date.parse(b + "T12:00:00Z")) / 864e5) : 99);
  const FELD_MIT = ["uhrzeit", "metrik", "pool"];                         // Festlegungen, die eine Vorschlags-Einheit beim Umplanen behält (gleiche Kennung)
  const hatFestlegung = (s) => !!s && FELD_MIT.some((k) => s[k] != null);
  /**
   * Die ganze Woche aus ihren Eingaben neu (umplanen-1.0, grenzen-1.0): Vorschlag ctx.roh(d) (unverteilt, mit Kraft, Tests, Kurs, Aktivitäten draussen),
   * Grenzen ctx.verf (Zeit = harte Obergrenze, Sportarten), Festes: vergangene Tage, gesperrte Tage und Tage mit gesperrter Einheit (ganz), heute, wenn
   * schon trainiert (ctx.heuteFest), Anker an den übrigen Tagen, Streichungen E.gestrichen. Was bleibt, verbraucht seine Einheit im Vorschlag; der Rest
   * des Vorschlags (auch was an festen Tagen nicht steht) wird mit V66.verteilen verteilt: ganz verschieben → kürzen (nie unter die Mindestdauer) → bleibt
   * etwas übrig, steht es in E.verteilung.fehlt (die Seite fragt, sie überzieht nie selbst). Gleiche Eingaben ergeben dieselbe Woche (der gespeicherte Stand
   * zählt nur an festen Tagen und für die Kennungen). Ohne Eigenes (kein Anker, keine Sperre, keine Streichung) und mit vergangenen Tagen wie im
   * automatischen Vorschlag (ctx.vorschlag) folgt die Woche wieder von selbst (E.tage = {}). opt.ausgleichen: Streichungen vergessen («Ausgleichen»).
   * ctx = { heute, roh, vorschlag, verf, o, lang, ctxE, erholung, heuteFest, abstimmen(tage) → tage, tl(e) → TL ≈ oder null, jetzt }. → Fehlertext oder null
   */
  function umplanen(E, ctx, opt) {
    opt = opt || {};
    if (typeof ctx.roh !== "function") return "Vorschlag nicht bekannt";
    const tageW = Array.from({ length: 7 }, (_, i) => add(E.montag, i));
    const verf = ctx.verf || (() => null);
    if (opt.ausgleichen) delete E.gestrichen;
    // V9.5 zeit-intensitaet-1.0: «Neu berechnen» nimmt Zeit als Ziel und Verdichten zurück – nur, bis sich die Eingaben ändern (Fingerabdruck)
    if (E.zielAus && !V66.zielAusGilt(E, ctx.verf)) delete E.zielAus;
    // V9.99.120 hand-minimal-1.0 (Prüfung 21.12.2026, Punkt 2.1): eine Änderung von Hand (Löschen, Dauer, Verschieben, Einheit) ändert nur, was sie berührt. opt.frei = die Tage, die die Änderung
    // berühren (Löschen und Einheit: keiner, Dauer: der Tag, Verschieben: von und nach); alle anderen Tage mit gespeicherter Liste bleiben, wie sie gezeigt wurden (gelten für dieses Umplanen als fest,
    // danach wieder frei – «Neu berechnen», Check-in und neue Zeiten rechnen weiter die ganze Woche). Was nirgends mehr Platz hat, steht in E.verteilung.fehlt (die Seite fragt), nichts rückt still auf.
    const halten = opt.frei instanceof Set ? opt.frei : null;
    // Tage mit Einheiten, die die Seite selbst gebaut hat (Ersatz «statt», Zusatz, Verdichtetes), rechnet sie weiter selbst: dort kommt zurück, was sie vorher wegen der Änderung ersetzt hat
    const gehalten = (d) => !!halten && !halten.has(d) && !!E.tage[d] && Array.isArray(E.tage[d].einheiten) && E.tage[d].einheiten.every((x) => x && !x.statt && x.zusatz !== true && !x.dicht);
    const fest = (d) => d < ctx.heute || (!!ctx.heuteFest && d === ctx.heute) || festTag(E.tage[d]) || gehalten(d);
    // Feste Tage ohne eigene Liste: so, wie sie gezeigt werden (automatischer Vorschlag), vergangene «eingefroren»
    for (const d of tageW) {
      const t = (E.tage[d] = E.tage[d] || { gesperrt: false, einheiten: null });
      if (!Array.isArray(t.einheiten)) { t.einheiten = fest(d) ? vorschlagGespeichert(d, ctx.vorschlag ? ctx.vorschlag(d) : []) : []; if (d < ctx.heute) t.eingefroren = true; }
    }
    const bau = (s) => { const e = V66.einheit(s, ctx.ctxE || {}); return e ? Object.assign(e, { spec: s }) : null; };
    // V9.99.139 krank-voraus-1.0: ab heute krank gemeldet und heute schon etwas gemacht – der Tag ist fest, aber was heute noch offen wäre (z. B. der Schwimmkurs am Abend), entfällt trotzdem.
    // Es bleiben Eigenes und Gesperrtes und die Sportarten, die heute schon gemacht sind (die Aktivität gehört zu ihrer Einheit).
    const offenWeg = (d) => { if (d !== ctx.heute || !ctx.heuteFest || festTag(E.tage[d])) return false; const v = verf(d); return !!v && v.quelle === "status" && (V66.vfKein(v) || Array.isArray(v.statusSport)); };      // V9.99.146: auch «Verletzt, nur Schwimmen» – das offene Rad von heute fällt weg
    const statusOk = (d, s) => { const v = verf(d); return !!v && Array.isArray(v.statusSport) && !V66.vfKein(v) && v.statusSport.includes(sportSpec(s)); };
    const gemacht = new Set(Array.isArray(ctx.heuteSport) ? ctx.heuteSport : []), sportSpec = (s) => { const x = bau(s); return x ? x.sport : null; };
    const bleibt = tageW.map((d) => (offenWeg(d) ? E.tage[d].einheiten.filter((s) => istAnkerSpec(s) || gemacht.has(sportSpec(s)) || statusOk(d, s)) : fest(d) ? E.tage[d].einheiten.slice() : E.tage[d].einheiten.filter(istAnkerSpec)));
    tageW.forEach((d, i) => { if (offenWeg(d)) E.tage[d].einheiten = bleibt[i].slice(); });
    // Vorschlag der Woche (ab dem Start einer Erholungswoche nach der Ampel deren Einheiten, eigenplan-1.2)
    const erh = E.erholung && E.erholung.ab && typeof ctx.erholung === "function" ? E.erholung.ab : null;
    const rohAm = (d) => (erh && d >= erh ? ctx.erholung(d) : ctx.roh(d)) || [];
    const pool = [];
    tageW.forEach((d, i) => rohAm(d).forEach((e) => pool.push({ e, i, weg: false })));
    const naechste = (id, i) => { let best = null; for (const p of pool) if (!p.weg && p.e.id === id && (!best || Math.abs(p.i - i) < Math.abs(best.i - i))) best = p; return best; };
    bleibt.forEach((L, i) => L.forEach((s) => { const id = stehtFuer(s), p = id ? naechste(id, i) : null; if (p) p.weg = true; }));
    // V9.99.146 krank-nicht-nachholen-1.0: was an kranken (verletzten, pausierten) Tagen dieser Woche stand, rückt nach «Wieder aktiv» nicht auf die restlichen Tage nach (vorher standen am ersten Wochenende nach
    // vier kranken Tagen die lange Ausfahrt und noch eine zweite Ausfahrt). Die übrigen Tage bleiben, wie sie der Vorschlag vorsah.
    if (typeof ctx.krankTag === "function") for (const p of pool) if (!p.weg && tageW[p.i] < ctx.heute && ctx.krankTag(tageW[p.i])) p.weg = true;
    // lange-tage-1.0: setzt du selbst eine lange Ausfahrt oder einen langen Lauf, gilt deine statt der des Vorschlags, wenn die am selben Tag steht oder an ihrem Tag keinen Platz hat (vorher standen zwei lange
    // Ausfahrten am selben Tag)
    const hatPlatz = (y) => { const v = verf(tageW[y.i]); return !v || ((v.min == null || v.min >= 0.75 * (y.e.dauer || 0)) && (!v.sport || v.sport.includes(y.e.sport))); };
    bleibt.forEach((L, i) => L.forEach((s) => { if (stehtFuer(s)) return; const x = bau(s); if (!x || x.art !== "lang" || (x.sport !== "rad" && x.sport !== "lauf")) return; const p = pool.find((y) => !y.weg && y.e.art === "lang" && y.e.sport === x.sport && (y.i === i || !hatPlatz(y))); if (p) p.weg = true; }));
    // V9.99.146 eigene-harte-1.0: ebenso eine harte Einheit, die du selbst dazusetzt (Rad oder Laufen): sie gilt statt der harten des Vorschlags in dieser Sportart – sonst standen drei harte in der Woche, zwei Läufe an einem Tag
    bleibt.forEach((L) => L.forEach((s) => { if (stehtFuer(s) || !istAnkerSpec(s)) return; const x = bau(s); if (!x || !hart(x) || istTest(x) || (x.sport !== "rad" && x.sport !== "lauf")) return; const p = pool.find((y) => !y.weg && hart(y.e) && !istTest(y.e) && y.e.sport === x.sport); if (p) p.weg = true; }));
    for (const x of Array.isArray(E.gestrichen) ? E.gestrichen : []) { const p = x && x.zusatz !== true && naechste(x.vorlage, Math.max(0, tageW.indexOf(x.date))); if (p) { p.weg = true; p.gestrichen = true; } }
    // V9.5 zeit-intensitaet-1.0: Verdichten und Zeit als Ziel (ctx.ziel aus dem Kontext der Woche); nicht in der Erholungswoche der Ampel, nicht nach «Neu berechnen».
    // Gestrichenes bleibt gestrichen: die Obergrenze sinkt um seine Last, Zeit als Ziel füllt sie nicht heimlich wieder auf.
    const Zc = ctx.ziel || null, grossTag = (E.gross && E.gross.tag ? E.gross : null) || ctx.gross || null;      // grosser-tag-1.0: auch aus der Vorwoche (ctx.gross)
    // V9.26.3 loeschen-endgueltig-1.0: eine gelöschte zusätzliche Einheit (Streichung mit zusatz) setzt Zeit als Ziel an diesem Tag in dieser Sportart nicht wieder ein
    const keinZusatz = (Array.isArray(E.gestrichen) ? E.gestrichen : []).filter((x) => x && x.zusatz === true && typeof x.date === "string")
      .map((x) => ({ date: x.date, sport: Object.keys(ZUSATZ).find((k) => ZUSATZ[k] === x.vorlage) || null })).filter((x) => x.sport);
    const ZZ = Zc ? Object.assign({}, Zc, { aus: Zc.aus || (E.zielAus ? "neu" : null) || (erh ? "Erholungswoche" : E.erholung_aus ? "Rückkehr aus der Erholung" : grossTag ? "Nach einem grossen Tag" : null), keinZusatz }) : null;
    let tlGestr = 0, minGestr = 0;
    for (const p of pool) if (p.gestrichen && (["rad", "lauf", "schwimm"].includes(p.e.sport) || p.e.art === "draussen")) minGestr += p.e.dauer || 0;   // V9.92.0: auch die Minuten
    if (ZZ && typeof ZZ.tl === "function") for (const p of pool) if (p.gestrichen && (["rad", "lauf", "schwimm"].includes(p.e.sport) || p.e.art === "draussen")) { try { const x = ZZ.tl(p.e); if (isNum(x)) tlGestr += x; } catch (err) { /* ohne Last */ } }
    // Eingänge für den Rechenkern: feste Tage ganz, sonst Anker und der Vorschlag des Tages; was vom Vorschlag an festen Tagen übrig ist, kommt dazu
    // V9.91.1: der Renntag gehört dazu – sonst schob das Umplanen Einheiten (auch harte) auf den Renntag und an den Vortag
    const T = tageW.map((d, i) => ({ date: d, wt: wtK(d), ruhetag: !rohAm(d).length, fest: fest(d), rennen: ctx.rennen ? ctx.rennen(d) : undefined, vorRennen: ctx.vorRennen ? ctx.vorRennen(d) : undefined,
      einheiten: bleibt[i].map(bau).filter(Boolean).concat(fest(d) ? [] : pool.filter((p) => !p.weg && p.i === i).map((p) => Object.assign({}, p.e))) }));
    const extra = pool.filter((p) => !p.weg && fest(tageW[p.i]) && !istOrtsfest(p.e)).map((p) => ({ e: Object.assign({}, p.e), von: p.i }));
    const r = V66.verteilen(T, verf, { o: ctx.o || {}, lang: ctx.lang, ctxE: ctx.ctxE, extra, tl: ctx.tl, heute: ctx.heute, vorher: ctx.vorher, vorherDatum: ctx.vorherDatum, ziel: ZZ, variante: opt.variante, wetter: ctx.wetter, keinNeu: opt.keinNeu });
    let tageR = r.tage;
    if (typeof ctx.abstimmen === "function") { try { tageR = ctx.abstimmen(tageR) || tageR; } catch (err) { tageR = r.tage; } }   // kraft-plan-1.1 Regel 2
    let tourText = [];
    if (typeof ctx.nachTouren === "function" && !opt.frei) { const x = ctx.nachTouren({ tage: tageR, hinweise: [] }); if (x && x.touren) { tageR = x.tage; tourText = x.touren; } }      // touren-woche-1.0: wie im Vorschlag; nicht bei einer kleinen Handänderung
    const mehrMin = isNum(ctx.mehrMin) && ctx.mehrMin >= 30 ? Math.round(ctx.mehrMin) : 0;              // touren-bilanz-1.0: was die Woche bisher schon über dem Plan liegt (z. B. eine spontane Tour), füllt «Zeit als Ziel» nicht noch zusätzlich auf
    let zz = null;                                                                                  // V9.5: Zeit als Ziel nach dem Verteilen
    if (ZZ) { zz = V66.zeitZiel(tageR, verf, Object.assign({}, ZZ, { entfaellt: minGestr > 0 || (r.protokoll && r.protokoll.weg && r.protokoll.weg.length > 0), tlMax: isNum(ZZ.tlMax) ? ZZ.tlMax - tlGestr : null, zielMin: isNum(ZZ.zielMin) ? ZZ.zielMin - minGestr - mehrMin : null, o: ctx.o || {} })); tageR = zz.tage; }
    let gText = [];
    if (grossTag) { const x = V66.nachGross(tageR, grossTag, ctx.o || {}); tageR = x.tage; if (x.geaendert.length) gText = [V66.grossText(grossTag, montagVon(grossTag.tag) === E.montag)]; }      // grosser-tag-1.0: zuletzt, damit weder Verteilen noch Zeit als Ziel wieder Hartes an diese Tage legt
    // Kennungen: eine Vorschlags-Einheit behält die Kennung (und Uhrzeit, Metrik, Bahnlänge) ihrer Vorgängerin derselben Vorlage – am selben Tag zuerst
    const vergeben = new Set(), alt = [];
    tageW.forEach((d, i) => { bleibt[i].forEach((s) => vergeben.add(s.uid)); if (!fest(d)) E.tage[d].einheiten.forEach((s) => { if (!istAnkerSpec(s) && s.uid) alt.push({ s, i, frei: true }); }); });
    const altFuer = (id, i) => { let best = null; for (const x of alt) if (x.frei && !vergeben.has(x.s.uid) && (x.s.vorlage || "") === id && (!best || Math.abs(x.i - i) < Math.abs(best.i - i))) best = x; return best; };
    const neuUid = (d, k) => { let u = `v-${d}-${k}`, n = 1; while (vergeben.has(u)) u = `v-${d}-${k}-${n++}`; return u; };
    tageR.forEach((t, i) => {
      if (t.fest) return;
      E.tage[t.date].einheiten = t.einheiten.map((e, k) => {
        if (e.spec && bleibt[i].includes(e.spec)) return e.spec;                                    // Anker bleibt, wie er ist
        const s = Object.assign({}, e.spec || {}, { vorlage: e.id, dauer: e.dauer, quelle: e.spec && e.spec.quelle ? e.spec.quelle : "vorschlag" });
        delete s.uid; delete s.dicht; delete s.zusatz; delete s.fatmax; delete s.z1; delete s.statt;
        if (typeof e.statt === "string" && e.statt && e.statt !== e.id) s.statt = e.statt;                // V9.26.3: umbenannte Einheit merkt sich ihre Herkunft
        if (e.fatmax === true) s.fatmax = true;                                                   // V9.21.0: Rad-Ausfahrt mit FatMax bleibt es auch nach dem Verschieben
        if (e.z1 === true) s.z1 = true;                                                           // V9.52.0 z1-gang-1.0: ebenso die Fassung im oberen Z1
        if (e.dicht && isNum(e.dicht.z3)) s.dicht = { z3: e.dicht.z3 };                          // V9.5: verdichtet bzw. zusätzlich (von der Seite gesetzt)
        if (e.zusatz === true) s.zusatz = true;
        const akt = /^akt-/.test(String((e.spec && e.spec.uid) || ""));                            // Aktivität draussen: Kennung nach ihrem Datum, nie von einem anderen Tag
        const v = akt ? null : altFuer(e.id, i);
        if (v) { v.frei = false; s.uid = v.s.uid; for (const k2 of FELD_MIT) if (v.s[k2] != null && s[k2] == null) s[k2] = v.s[k2]; }
        else s.uid = e.spec && e.spec.uid && !vergeben.has(e.spec.uid) ? e.spec.uid : neuUid(t.date, k);
        vergeben.add(s.uid);
        return s;
      });
    });
    // Was nirgends in die Grenzen passt (ohne Ortsfestes wie den Schwimmkurs): fehlt – die Seite fragt, statt zu überziehen
    const fehltL = r.protokoll.weg.filter((x) => !x.ortsfest && isNum(x.dauer));
    const fehlt = fehltL.length ? { min: fehltL.reduce((s, x) => s + x.dauer, 0), tl: null, einheiten: fehltL.map((x) => ({ titel: x.titel, vorlage: x.id || null, sport: x.sport || null, dauer: x.dauer, date: x.date, tl: x.tl == null ? null : x.tl, grund: x.grund || null })) } : null;
    if (fehlt && fehltL.every((x) => isNum(x.tl))) fehlt.tl = Math.round(fehltL.reduce((s, x) => s + x.tl, 0));
    const frage = E.verteilung && E.verteilung.frage ? E.verteilung.frage : null;
    const zp = { laenger: zz ? zz.protokoll.laenger : [], zusatz: zz ? zz.protokoll.zusatz : [], dicht: r.protokoll.dicht || [] };
    if (zz && zz.protokoll.entlastet) zp.entlastet = zz.protokoll.entlastet;                              // lange-tage-1.0
    const zText = zp.laenger.map((x) => V66.zielText("laenger", x)).concat(zp.zusatz.map((x) => V66.zielText("zusatz", x)), (zp.entlastet || []).map((x) => V66.zielText("entlastet", x)));
    E.verteilung = { v: V66.VERSIONS.verfuegbarkeit, regeln: V66.VERSIONS.regeln, art: "umplanen", am: ctx.jetzt || new Date().toISOString(), meldungen: gText.concat(tourText, zText, V66.verteilText(r.protokoll)).slice(0, 20) };   // V9.99.121 gestrichen-sicht-1.0: Regelstand mit speichern
    if (opt.variante) E.verteilung.variante = opt.variante;                                           // V9.27 anpassen-grenzen-1.0: Alternative Nr. (0 = der beste)
    if (isNum(r.protokoll.bewertung)) E.verteilung.bewertung = r.protokoll.bewertung;
    if (zp.laenger.length || zp.zusatz.length || zp.dicht.length || zp.entlastet) E.verteilung.ziel = Object.assign({ v: V66.VERSIONS.ziel }, zp);
    if (fehlt) E.verteilung.fehlt = fehlt;
    if (r.protokoll.dritte && r.protokoll.dritte.length) E.verteilung.dritte = r.protokoll.dritte;          // V9.11 tagesregel-1.0
    if (r.protokoll.zusammen && r.protokoll.zusammen.length) E.verteilung.zusammen = r.protokoll.zusammen;
    if (frage) E.verteilung.frage = frage;
    if (!E.gestrichen || !E.gestrichen.length) delete E.gestrichen;
    E.ganz = true;
    // Ohne Eigenes folgt die Woche wieder von selbst (dieselben Regeln, derselbe Kern) – nur wenn die festen Tage genau so stehen wie im automatischen Vorschlag
    // V9.24.2 einheit-felder-1.2: auch eine Festlegung auf einer Vorschlags-Einheit (Metrik, Uhrzeit, Bahnlänge) ist Eigenes – sonst fiele die Woche auf den
    // automatischen Vorschlag zurück und die Wahl ginge verloren (Silas 25.11.: «Pace, HF, RPE auswählen, angezeigt bleibt Pace»)
    const eigenes = !!E.gestrichen || !!E.erholung || !!E.gross || !!E.zielAus || tageW.some((d) => { const t = E.tage[d]; return !!t.gesperrt || t.einheiten.some((x) => istAnkerSpec(x) || hatFestlegung(x)); });
    const wieAuto = !!ctx.vorschlag && tageW.filter(fest).every((d) => JSON.stringify(E.tage[d].einheiten.map(kern)) === JSON.stringify(vorschlagGespeichert(d, ctx.vorschlag(d)).map(kern)));
    if (!eigenes && !fehlt && wieAuto && ctx.vorschlag && !opt.behalten) {
      const zuvor = E.verteilung; E.tage = {}; delete E.ganz; E.verteilung = Object.assign({}, zuvor, { auto: true });
    }
    return null;
  }
  V66.umplanenRein = umplanen;                                            // für Tests und die Frage (V92): ändert E

  /* ---------------- V9.27 anpassen-grenzen-1.0 (Silas 29.11.2026): «Anpassen» zeigt bei jedem Druck einen anderen zulässigen Wochenplan ---------------- */
  /** Die Woche, wie sie steht, als Text (je Tag Vorlage:Dauer, sortiert): gespeicherte Tage, sonst der automatische Vorschlag. Für den Vergleich von Wochenplänen. */
  function wochenSig(E, ctx) {
    return Array.from({ length: 7 }, (_, i) => add(E.montag, i)).map((d) => {
      const t = E.tage && E.tage[d];
      const L = t && Array.isArray(t.einheiten) ? t.einheiten.map((s) => `${s.vorlage || s.wid || "?"}:${s.dauer}`)
        : ((typeof ctx.vorschlag === "function" ? ctx.vorschlag(d) : []) || []).map((e) => `${e.id}:${e.dauer}`);
      return L.slice().sort().join(",");
    }).join("|");
  }
  V66.wochenSig = wochenSig;
  /**
   * Alle zulässigen, voneinander verschiedenen Wochenpläne, der trainingsrelevanteste zuerst (Variante 0 = der Planer ohne Abweichung, danach nach Güte).
   * Jede Variante hält dieselben Grenzen ein (Zeit je Tag = Maximum, nur die gewählten Sportarten, gesperrte und vergangene Tage, Tagesregeln); sie unterscheiden sich in der
   * Verteilung der lockeren Einheiten und der Tage der Tests. Nur eine Funktion der Eingaben: derselbe E ergibt dieselbe Liste. → { liste: [{ k, sig, E, bewertung }] } oder { fehler }
   */
  V66.vorschlaege = function (E0, ctx, opt) {
    opt = opt || {};
    const MAX = opt.max || 6, VERSUCHE = opt.versuche || 16, gesehen = new Set(), L = [];
    for (let k = 0; k < VERSUCHE && L.length < MAX; k++) {
      const K = JSON.parse(JSON.stringify(E0));
      const f = umplanen(K, ctx, { variante: k, behalten: true });
      if (f) { if (k === 0) return { fehler: f }; continue; }
      const sig = wochenSig(K, ctx);
      if (gesehen.has(sig)) continue;
      gesehen.add(sig);
      L.push({ k, sig, E: K, bewertung: K.verteilung && isNum(K.verteilung.bewertung) ? K.verteilung.bewertung : 0 });
    }
    L.sort((a, b) => b.bewertung - a.bewertung || a.k - b.k);                // Vorschlag 1 = die beste Güte (bei Gleichstand der Planer ohne Abweichung)
    return { liste: L };
  };
  /** Steht die Woche ohne eigene Tage da (folgt von selbst dem Vorschlag), gilt als aktueller Plan der Planer ohne Abweichung (Variante 0). */
  const wocheAuto = (E) => !E.ganz && !Object.values(E.tage || {}).some((t) => t && Array.isArray(t.einheiten));
  /** «Anpassen»: der nächste Wochenplan der Liste – steht die Woche schon in der Liste, der danach, sonst der beste (E wird verändert; E.verteilung.wahl = { n, von, einzig }). */
  function weiterVorschlag(E, ctx) {
    if (typeof ctx.roh !== "function") return "Vorschlag nicht bekannt";
    const R = V66.vorschlaege(E, ctx); if (R.fehler) return R.fehler;
    const L = R.liste; if (!L.length) return "kein zulässiger Wochenplan";
    // Eine Woche, die von selbst dem Vorschlag folgt, steht auf dem Planer ohne Abweichung: der erste Druck zeigt Vorschlag 1 (ist sie das schon, Vorschlag 2); danach der Reihe nach
    const auto = wocheAuto(E), jetzt = wochenSig(E, ctx), idx = auto ? L.findIndex((x) => x.k === 0) : L.findIndex((x) => x.sig === jetzt);
    // Läuft die Folge schon (die Woche steht auf dem Vorschlag, den der letzte Druck gezeigt hat), kommt der nächste; sonst – nach jeder anderen Änderung – zuerst Vorschlag 1
    const inFolge = !auto && !!E.verteilung && !!E.verteilung.wahl && E.verteilung.wahl.sig === jetzt;
    const next = inFolge && idx >= 0 ? (idx + 1) % L.length : idx === 0 ? 1 % L.length : 0, P = L[next];
    for (const k of Object.keys(E)) delete E[k];
    Object.assign(E, P.E);
    E.verteilung = Object.assign({}, E.verteilung, { wahl: { n: next + 1, von: L.length, einzig: L.length === 1, sig: P.sig } });
    return null;
  }
  V66.weiterVorschlag = weiterVorschlag;

  /* ---------------- V9.5 zeit-intensitaet-1.0 (Auftrag «Woche wie Enduco», Etappe W4: Zeit und Intensität als Stellschrauben) ---------------- */
  /** Festlegungen (eigene, trainingstechnisch begründet in docs/anleitung/plan.md, Abschnitt «Zeit und Intensität»): Korridor ± 7,5 % (wie zyklus-1.0),
   *  Verdichten mit TL ± 10 %, höchstens 2 je Woche, Tempo in 10-min-Blöcken mit 5 min Z2 dazwischen, höchstens ein Drittel der Einheit (Rad 4, Laufen 3 Blöcke);
   *  Zeit als Ziel in 5-min-Schritten, zusätzliche Einheit ab 45 min übriger Zeit, höchstens so lang wie die Vorlage im Standard. */
  V66.ZIEL = { spanne: 0.075, toleranz: 0.1, maxDicht: 2, block: 10, pause: 5, anteil: 1 / 3, bloecke: { rad: 4, lauf: 3 }, zusatzAb: 45, schritt: 5, ueber: 15, schwimmMax: 60, abweichung: 0.1, laufPlus: 1.1 };      // zeit-nutzen-1.0: abweichung, laufPlus
  const DICHT_TITEL = { rad_locker: "Grundlage mit Tempo", rad_lang: "Lange Ausfahrt mit Tempo", lauf_locker: "Lauf locker mit Tempo", lauf_lang: "Langer Lauf mit Tempo" };
  /** Zeit als Ziel verlängert nur diese Vorlagen (lockeres Rad und Schwimmen; Laufen nicht – siehe plan.md; Renntempo-Varianten nicht, ihre Blöcke wüchsen mit). */
  /* V9.99.120 schwimm-luecke-1.0 (Prüfung 21.12.2026, Punkt 2.3): lockeres Schwimmen ist kein Lückenfüller – Zeit als Ziel verlängert es höchstens bis 60 min (V66.ZIEL.schwimmMax), nie neben einem Schwimmtag
   * (nie an zwei Tagen hintereinander) und gar nicht, solange in der Woche etwas entfällt (Z.entfaellt). */
  const LAENGER = new Set(["rad_locker", "rad_lang", "schwimm_locker", "schwimm_armkraft", "schwimm_armpower", "schwimm_ausdauer", "rad_fatmax_int", "rad_z1"]);      // V9.99.118: auch die Formen der Grundlage-Rotation am Mittwoch
  const ZUSATZ = { rad: "rad_locker", schwimm: "schwimm_locker", lauf: "lauf_locker" };
  const SPW_Z = { schwimm: "Schwimmen", rad: "Rad", lauf: "Laufen" };
  const zaehltZ = (e) => !!e && (["rad", "lauf", "schwimm"].includes(e.sport) || e.art === "draussen");
  const dauerT = (m) => ZEIT.min(Math.round(m || 0));
  /** Abschnitte einer lockeren Einheit mit Anteilen Tempo: Einfahren (Z1) wie die Vorlage, 15 min (Laufen 10 min) Z2, z3/10 Blöcke à 10 min Z3 mit
   *  5 min Z2 dazwischen, Rest Z2 (mindestens 10 min). → neue Abschnitte oder null (passt nicht). */
  V66.dichtTeile = function (teile, z3, sport) {
    const Z = V66.ZIEL, n = Math.round((z3 || 0) / Z.block);
    if (!Array.isArray(teile) || !teile.length || !(n >= 1) || n * Z.block !== z3) return null;
    const d = teile.reduce((x, t) => x + t[1], 0), ein = teile[0][0] === "z1" ? teile[0][1] : 0, vor = sport === "lauf" ? 10 : 15;
    const aus = d - ein - vor - n * Z.block - (n - 1) * Z.pause;
    if (aus < 10) return null;
    const T = ein > 0 ? [["z1", ein]] : [];
    T.push(["z2", vor]);
    for (let k = 0; k < n; k++) { T.push(["z3", Z.block]); if (k < n - 1) T.push(["z2", Z.pause]); }
    T.push(["z2", aus]);
    return T;
  };
  /** Höchstens so viel Tempo (min) in einer verdichteten Einheit dieser Dauer: ein Drittel, in ganzen Blöcken, Rad höchstens 4, Laufen 3 Blöcke. */
  V66.dichtMax = (sport, d) => Math.min((V66.ZIEL.bloecke[sport] || 0) * V66.ZIEL.block, Math.floor((d * V66.ZIEL.anteil) / V66.ZIEL.block) * V66.ZIEL.block);
  /** Einheit (V64.einheit bzw. V66.einheit) zur verdichteten Fassung machen; false, wenn es nicht geht (sie bleibt dann, wie sie ist). */
  function dichtAnwenden(e, z3) {
    const id = e && (DICHT_TITEL[e.id] ? e.id : e.vorlage);
    if (!DICHT_TITEL[id] || !isNum(z3) || z3 > V66.dichtMax(e.sport, e.dauer)) return false;
    const T = V66.dichtTeile(e.teile, z3, e.sport); if (!T) return false;
    const m = { locker: 0, mittel: 0, hart: 0 }; for (const [k, v] of T) { const z = V64.DREI[k]; if (z) m[z] += v; }
    const ein = T[0][0] === "z1" ? T[0][1] : 0, n = z3 / V66.ZIEL.block, aus = T[T.length - 1][1], rad = e.sport === "rad";
    Object.assign(e, { teile: T, minuten: m, titel: DICHT_TITEL[id], dicht: { z3 },
      ablauf: [`${ein ? `${ein} min ${rad ? "einrollen" : "sehr ruhig"}, dann ` : ""}${rad ? 15 : 10} min Z2`,
        `${n} × ${V66.ZIEL.block} min Z3 (Tempo, unter LT2)${n > 1 ? `, ${V66.ZIEL.pause} min Z2 dazwischen` : ""}`, `${aus} min Z2`,
        "Verdichtet: weniger Zeit als geplant, darum Anteile Tempo – etwa gleiche Last (zeit-intensitaet-1.0)"],
      zweck: "Weniger Zeit als geplant: etwa dieselbe Last in kürzerer Zeit, mit Abschnitten im Tempo-Bereich (zwischen LT1 und LT2) statt nur Grundlage. Die Ausnahme, wenn die Woche sonst nicht aufgeht." });
    return true;
  }
  V66.dichtAnwenden = dichtAnwenden;
  /** Einheit derselben Vorlage mit Dauer d neu bauen (Merkmale bleiben wie bei kuerzer); null, wenn es nicht geht (feste Dauer, Schlüssel, eigene). */
  function neuBauen(e, d, o) {
    const b = V64.BAUSTEINE[e.id]; if (!b || b.fix || !DYN.has(b.art) || istEigen(e)) return null;
    const n = V64.einheit(e.id, Object.assign({}, o, { d: Math.max(5, Math.round(d / 5) * 5), fatmax: e.fatmax === true, z1: e.z1 === true })); if (!n) return null;
    for (const k of ["check", "gekappt", "uid", "quelle", "vorlage", "drinnen", "drinnen_fest", "vorTest", "spec", "zusatz", "uhrzeit", "metrik", "pool", "statt"]) if (e[k] != null) n[k] = e[k];
    if (e.drinnen && !/drinnen/.test(n.titel)) n.titel += " (drinnen)";
    return n;
  }
  /** Verdichtete Fassung einer Einheit mit Dauer d und z3 min Tempo – oder null. */
  function dichtFassung(e, d, z3, o) {
    const n = neuBauen(Object.assign({}, e, { fatmax: false, z1: false }), d, o); if (!n || !dichtAnwenden(n, z3)) return null;
    if (n.drinnen && !/drinnen/.test(n.titel)) n.titel += " (drinnen)";
    return n;
  }
  /** Bericht: eine Zeile je Verlängerung, zusätzlicher Einheit und Verdichtung, mit Grund (Silas' Wortlaut aus dem Auftrag). */
  V66.zielText = function (art, x) {
    const tag = TAG_LANG[V66.wtNr(x.date) - 1], sp = SPW_Z[x.sport] || x.titel;
    if (art === "laenger") return `${tag}: ${sp} + ${dauerT(x.nach - x.von)}, die Zeit war da`;
    if (art === "zusatz") return `${tag}: zusätzlich ${sp} locker ${dauerT(x.dauer)}, die Zeit war da`;
    if (art === "entlastet") return `${TAG_LANG[V66.wtNr(x.nach) - 1]}: «${x.lang}» ${dauerT(x.dauer)}, weil der Tag viel Zeit hat; dafür ${TAG_LANG[V66.wtNr(x.von) - 1]} «${x.titel}» ${x.rest ? `nur ${dauerT(x.rest)}` : "gestrichen"}`;
    if (art === "dicht") return `${tag} ${sp}: ${dauerT(x.nach)} statt ${dauerT(x.von)}, dafür mit Anteilen Tempo – gleiche Last${x.vonDatum && x.vonDatum !== x.date ? ` (vom ${TAG_LANG[V66.wtNr(x.vonDatum) - 1]})` : ""}`;
    return "";
  };
  /** Alle Zeilen eines Protokolls { laenger, zusatz, dicht } → [{ art, date, id, titel, dauer, text }] (für den Bericht, V92.zielBericht). */
  V66.zielZeilen = function (Z) {
    if (!Z) return [];
    const out = [];
    for (const x of Z.dicht || []) out.push({ art: "dicht", date: x.date, id: x.id, titel: x.neu || x.titel, dauer: x.nach, text: V66.zielText("dicht", x) });
    for (const x of Z.laenger || []) out.push({ art: "laenger", date: x.date, id: x.id, titel: x.titel, dauer: x.nach, von: x.von, text: V66.zielText("laenger", x) });
    for (const x of Z.zusatz || []) out.push({ art: "zusatz", date: x.date, id: x.id, titel: x.titel, dauer: x.dauer, text: V66.zielText("zusatz", x) });
    return out.sort((a, b) => a.date.localeCompare(b.date));
  };
  /** Fingerabdruck der Eingaben einer Woche für «Neu berechnen» (zielAus): Grenzen je Tag, Sperren, Anker, Streichungen – wie V92.fingerabdruck, aber ein Tag
   *  ohne eigene Liste zählt wie einer mit nur Vorschlags-Einheiten (sonst änderte das Umplanen selbst den Abdruck). */
  V66.zielFp = function (E, verf, tage) {
    const T = (tage || []).map((d) => { const v = verf ? verf(d) : null, t = E && E.tage ? E.tage[d] : null;
      return [d, v ? [v.min == null ? null : v.min, v.sport || null].concat(v.draussen ? [v.draussen] : []) : null, !!(t && t.gesperrt),
        (t && Array.isArray(t.einheiten) ? t.einheiten : []).filter((x) => x && istAnkerSpec(x)).map((x) => [x.uid, x.vorlage || x.wid || null, x.dauer])]; });
    const str = JSON.stringify([T, (E && E.gestrichen) || []]);
    let h = 5381; for (let i = 0; i < str.length; i++) h = ((h * 33) ^ str.charCodeAt(i)) >>> 0;
    return "zf-" + h.toString(36);
  };
  /** Gilt für diese Woche (noch) «Neu berechnen» ohne Zeit als Ziel und Verdichten? Nur, solange sich die Eingaben nicht geändert haben. */
  V66.zielAusGilt = (E, verf) => !!(E && E.zielAus && E.montag && E.zielAus.fp === V66.zielFp(E, verf, Array.from({ length: 7 }, (_, i) => add(E.montag, i))));
  /**
   * Zeit als Ziel (Silas' Punkt 4, Entscheid vom 22.11.2026): nach dem Verteilen. Hat ein Tag mit einer Zeitgrenze mehr Zeit, als seine Einheiten brauchen, wird
   * dort die längste lockere Einheit (Rad, Schwimmen; nur Einheiten der Seite) in 5-min-Schritten länger – innerhalb ihres Bereichs (V66.bereich), höchstens bis
   * zur Zeit des Tages und nur, solange die Wochenlast (TL ≈ aller Tage) ≤ Z.tlMax (Obergrenze des Korridors) bleibt; die Tage mit der meisten freien Zeit
   * zuerst. Stösst die längste an ihren Bereich (oder hat der Tag keine verlängerbare) und bleiben am Tag ≥ 45 min, kommt eine lockere Einheit der Sportart
   * mit dem grössten Rückstand zur Wochenverteilung dazu (Anteile aus Z.minuten = Minuten je Sportart im Vorschlag; Laufen nie über die Minuten des Vorschlags),
   * nie dieselbe Sportart zweimal am Tag, nie an einem leeren Tag (Ruhetag bleibt), nie hart. Feste Tage (fest), Rennwochen und Z.aus: nichts.
   * tage = [{ date, einheiten, fest, rennen }], Z = { tl(e), tlMax, minuten { schwimm, rad, lauf }, o, aus }. → { tage, protokoll { laenger, zusatz, tlVor, tlNach, tlMax }, geaendert }
   */
  function zeitZielKern(tage, verf, Z) {
    const P = { laenger: [], zusatz: [], tlVor: null, tlNach: null, tlMax: Z && isNum(Z.tlMax) ? Z.tlMax : null };
    const T = (tage || []).map((t) => Object.assign({}, t, { einheiten: (t.einheiten || []).slice() }));
    const fertig = (g) => ({ tage: g ? T : tage, protokoll: P, geaendert: !!g });
    if (!Z || Z.aus || typeof Z.tl !== "function" || !isNum(Z.tlMax) || typeof verf !== "function" || T.some((t) => t.rennen)) return fertig(false);
    // Wochenlast wie der Zyklus (zyklus-1.0): Einheiten ohne TL ≈ (Tests, Schwimmen ohne CSS) zählen nicht mit – so passt sie zum Korridor, gegen den sie
    // gemessen wird; verlängert oder dazugefügt wird nur, was ein TL ≈ hat (sonst wäre die Wirkung auf die Wochenlast unbekannt)
    const tlE = (e) => { if (!zaehltZ(e) || e.art === "test") return 0; try { const x = Z.tl(e); return isNum(x) ? x : null; } catch (err) { return null; } };
    let tl = 0;
    for (const t of T) for (const e of t.einheiten) tl += tlE(e) || 0;
    P.tlVor = P.tlNach = Math.round(tl);
    let raum = Z.tlMax - tl;
    if (raum <= 0) return fertig(false);
    // V9.92.0 zeit-intensitaet-1.1: Minuten bis zum Wochenziel (+ 15 min Spielraum); darüber hinaus wird nichts verlängert oder dazugefügt
    let frei = isNum(Z.zielMin) ? Z.zielMin + V66.ZIEL.ueber - T.reduce((x, t) => x + t.einheiten.filter(zaehltZ).reduce((y, e) => y + (e.dauer || 0), 0), 0) : Infinity;
    const V = T.map((t) => verf(t.date)), o = Z.o || {};
    const kap = (i) => (V[i] && isNum(V[i].min) ? V[i].min : null);
    const erlaubt = (i, sp) => !V[i] || !V[i].sport || V[i].sport.includes(sp);
    const rest = (i) => kap(i) - T[i].einheiten.reduce((x, e) => x + (e.dauer || 0), 0);
    const offen = (i) => !T[i].fest && !T[i].vorRennen && kap(i) > 0 && T[i].einheiten.some(zaehltZ);
    const testNah = (i) => [i, i + 1].some((j) => !!T[j] && T[j].einheiten.some(landTest));         // V9.73.0 testumfeld-1.0: am Testtag und am Tag davor nichts verlängern oder dazufügen
    const schwimmNachbar = (i) => [i - 1, i + 1].some((j) => !!T[j] && T[j].einheiten.some((e) => e.sport === "schwimm"));
    const schwimmFrei = (i) => !Z.entfaellt && !schwimmNachbar(i);      // schwimm-luecke-1.0
    const maxFuer = (e, B) => (e.sport === "schwimm" ? Math.min(B.max, V66.ZIEL.schwimmMax) : B.max);
    const laengerbar = (e, i) => !!e && LAENGER.has(e.id) && !istEigen(e) && !e.dicht && !e.zusatz && !testNah(i) && erlaubt(i, e.sport) && !!V66.bereich(e.id) && tlE(e) != null && (e.sport !== "schwimm" || schwimmFrei(i));
    const Zs = T.map((t, i) => {
      if (!offen(i)) return null;
      const L = t.einheiten.filter((e) => laengerbar(e, i)).sort((a, b) => b.dauer - a.dauer || (a.sport === b.sport ? 0 : a.sport === "rad" ? -1 : 1));
      return { i, e: L[0] || null, e0: L[0] || null, rand: !L.length, zu: false };
    });
    for (;;) {
      let best = null;
      if (frei < V66.ZIEL.schritt) break;
      for (const z of Zs) {
        if (!z || !z.e || z.zu) continue;
        const r = rest(z.i), B = V66.bereich(z.e.id);
        if (r < V66.ZIEL.schritt) { z.zu = true; continue; }
        // V9.99.146 lang-hoechstens-1.0: die lange Einheit wächst durch freie Zeit höchstens um ein Viertel (wie lange-tage-1.0) – vorher wurden an einem Sonntag aus 3h 15m 4h 10m
        if (z.e.dauer + V66.ZIEL.schritt > (z.e.art === "lang" ? Math.min(maxFuer(z.e, B), Math.max(B.min, r5(z.e0.dauer * 1.25))) : maxFuer(z.e, B))) { z.zu = true; z.rand = true; continue; }
        if (!best || r > best.r) best = { z, r };
      }
      if (!best) break;
      const z = best.z, n = neuBauen(z.e, z.e.dauer + V66.ZIEL.schritt, o), a = tlE(z.e), b = n ? tlE(n) : null;
      if (!n || b == null || b - a > raum + 1e-9 || n.dauer - z.e.dauer > frei) { z.zu = true; continue; }
      const L = T[z.i].einheiten; L.splice(L.indexOf(z.e), 1, n);
      raum -= b - a; tl += b - a; frei -= n.dauer - z.e.dauer; z.e = n;
    }
    for (const z of Zs) if (z && z.e0 && z.e !== z.e0)
      P.laenger.push({ date: T[z.i].date, id: z.e.id, titel: z.e.titel, sport: z.e.sport, uid: z.e.uid || null, von: z.e0.dauer, nach: z.e.dauer });
    // eine zusätzliche lockere Einheit (wie Enduco den Lauf zur Ausfahrt): die längste stösst an ihren Bereich, ≥ 45 min übrig
    const M = Z.minuten || {}, mSum = ["schwimm", "rad", "lauf"].reduce((x, k) => x + (isNum(M[k]) ? M[k] : 0), 0);
    const reihe = Zs.filter((z) => z && z.rand && !testNah(z.i) && rest(z.i) >= V66.ZIEL.zusatzAb && T[z.i].einheiten.filter((e) => e.art !== "koppel").length < V66.TAGESMAX)      // V9.99.131: auch die zusätzliche Einheit ist nie die dritte am Tag (tagesregel-2.0)
     .sort((a, b) => rest(b.i) - rest(a.i) || a.i - b.i);
    /* zeit-nutzen-1.0 (V9.99.142, Silas 22.12.2026: «die Wochenplanung soll sich nicht zu sehr an die Verteilung richten … wenn an einem Tag Zeit vorhanden ist, soll sie die auch nutzen»): die Verteilung ist die Reihenfolge,
       kein Verbot – eine Sportart darf bis V66.ZIEL.abweichung der Wochenzeit über ihrem Anteil liegen, Laufen höchstens 10 % über dem Vorschlag (Verletzungen). Fehlt danach noch mindestens 1 h, kommt eine lockere
       Einheit an einen leeren Tag mit Zeit, solange ein ganz freier Tag bleibt. Lastgrenze, Zeit je Tag und höchstens 2 Einheiten gelten unverändert. */
    const laufMax = (M.lauf || 0) * V66.ZIEL.laufPlus, dazu = (z, leer) => {
      if (raum <= 0 || !mSum || frei < V66.ZIEL.schritt) return false;
      const plan = { schwimm: 0, rad: 0, lauf: 0 };
      for (const t of T) for (const e of t.einheiten) if (plan[e.sport] != null) plan[e.sport] += e.dauer || 0;
      const total = plan.schwimm + plan.rad + plan.lauf;
      const rueck = (sp) => ((isNum(M[sp]) ? M[sp] : 0) / mSum) * total - plan[sp];
      const L = ["rad", "schwimm", "lauf"].filter((sp) => erlaubt(z.i, sp) && !T[z.i].einheiten.some((e) => e.sport === sp) && rueck(sp) > -V66.ZIEL.abweichung * total && (sp !== "schwimm" || schwimmFrei(z.i))
        && !(Z.keinZusatz || []).some((k) => k.date === T[z.i].date && k.sport === sp)
        && (sp !== "lauf" || plan.lauf < laufMax)).sort((a, b) => rueck(b) - rueck(a));
      for (const sp of L) {
        const id = ZUSATZ[sp], B = V66.bereich(id);
        let d = Math.floor(Math.min(rest(z.i), sp === "rad" ? Math.max(B.std, leer ? 180 : 120) : B.std, frei, sp === "lauf" ? laufMax - plan.lauf : Infinity, sp === "schwimm" ? V66.ZIEL.schwimmMax : Infinity) / 5) * 5, n = null, x = null;
        for (; d >= B.min; d -= 5) { n = V64.einheit(id, Object.assign({}, o, { d })); x = n ? tlE(n) : null; if (n && x != null && x <= raum + 1e-9) break; n = null; }
        if (!n) continue;
        n.zusatz = true;
        T[z.i].einheiten.push(n); if (leer) T[z.i].ruhetag = false; raum -= x; tl += x; frei -= n.dauer;
        P.zusatz.push({ date: T[z.i].date, id, titel: n.titel, sport: sp, dauer: n.dauer });
        return true;
      }
      return false;
    };
    for (const z of reihe) dazu(z);
    {
      const leer = () => T.map((t, i) => i).filter((i) => !T[i].einheiten.length), aus = new Set();
      while (isNum(Z.zielMin) && frei - V66.ZIEL.ueber >= 60 && leer().length >= 2) {
        const i = leer().filter((k) => !aus.has(k) && !T[k].fest && !T[k].vorRennen && !testNah(k) && kap(k) >= V66.ZIEL.zusatzAb && !V66.vfDraussen(V[k])).sort((a, b) => kap(b) - kap(a) || a - b)[0];
        if (i == null) break;
        aus.add(i); dazu({ i }, true);
      }
    }
    P.tlNach = Math.round(tl);
    return fertig(P.laenger.length > 0 || P.zusatz.length > 0);
  }
  /**
   * lange-tage-1.0 (Silas 22.12.2026: «an Tagen mit viel Zeit müssen längere Sachen drin, damit die restlichen Tage ein wenig entlastet werden»): nach dem Füllen wandern lockere Rad-Minuten von knapperen Tagen in
   * die Ausfahrt des Tages mit viel Zeit (ab 3 h verfügbar, mindestens 30 min frei). Gleiche Wochenzeit, gleiche Zone. Die Ausfahrt wird höchstens ein Viertel länger und nie länger als Z.langMax (Phase); wer
   * abgibt, behält 45 min (eine zusätzliche Einheit der Seite darf ganz weg), zuerst Tage mit zwei Einheiten. Schwimmen, Laufen, Hartes, Eigenes, Tests und feste Tage bleiben. Eigene Festlegungen.
   */
  V66.LANGE_TAGE = { ab: 180, frei: 30, faktor: 1.25, bleibt: 45, mindestens: 15 };
  function langeTage(tage, verf, Z, P) {
    const G = V66.LANGE_TAGE, T = tage.map((t) => Object.assign({}, t, { einheiten: (t.einheiten || []).slice() })), o = Z.o || {}, V = T.map((t) => verf(t.date)), kap = (i) => (V[i] && isNum(V[i].min) ? V[i].min : null);
    const rest = (i) => kap(i) - T[i].einheiten.reduce((x, e) => x + (e.dauer || 0), 0), test = (i) => [i, i + 1].some((j) => !!T[j] && T[j].einheiten.some(landTest));
    const radOk = (e) => !!e && e.sport === "rad" && LAENGER.has(e.id) && !istEigen(e) && !e.dicht && !e.gesperrt, um = [];
    const Zl = T.map((t, i) => i).filter((i) => !T[i].fest && !T[i].gesperrt && kap(i) >= G.ab && rest(i) >= G.frei && !test(i) && (!V[i].sport || V[i].sport.includes("rad"))).sort((a, b) => kap(b) - kap(a) || a - b);
    for (const i of Zl) {
      const e0 = T[i].einheiten.filter(radOk).sort((a, b) => b.dauer - a.dauer)[0], B = e0 && V66.bereich(e0.id); if (!e0 || !B) continue;
      const grenze = Math.min(B.max, isNum(Z.langMax) ? Z.langMax : 270, Math.floor((e0.dauer * G.faktor) / 5) * 5); let platz = Math.min(rest(i), grenze - e0.dauer), geholt = 0;
      const geber = [];
      T.forEach((t, j) => { if (j === i || t.fest || t.gesperrt || test(j) || kap(j) == null || !(kap(j) < kap(i))) return; for (const e of t.einheiten) if (radOk(e) && e.art === "locker") geber.push({ j, e, gibt: e.zusatz ? e.dauer : e.dauer - G.bleibt }); });
      geber.sort((a, b) => T[b.j].einheiten.length - T[a.j].einheiten.length || kap(a.j) - kap(b.j));
      const plan = [];
      for (const g of geber) { const x = Math.floor(Math.min(g.gibt, platz) / 5) * 5; if (x < G.mindestens) continue; if (g.e.zusatz && x < g.e.dauer && g.e.dauer - x < G.bleibt) continue; plan.push({ g, x }); platz -= x; geholt += x; }
      if (geholt < G.mindestens) continue;
      const neu = neuBauen(e0, e0.dauer + geholt, o); if (!neu || neu.dauer !== e0.dauer + geholt) continue;
      const kurz = plan.map(({ g, x }) => ({ g, x, n: g.e.dauer - x > 0 ? neuBauen(g.e, g.e.dauer - x, o) : null })); if (kurz.some((k) => k.g.e.dauer - k.x > 0 && !k.n)) continue;
      const Li = T[i].einheiten; Li.splice(Li.indexOf(e0), 1, neu);
      for (const { g, x, n } of kurz) { const L = T[g.j].einheiten; if (n) L.splice(L.indexOf(g.e), 1, n); else { L.splice(L.indexOf(g.e), 1); if (!L.length) T[g.j].ruhetag = true; } um.push({ von: T[g.j].date, nach: T[i].date, min: x, titel: g.e.titel, rest: n ? n.dauer : 0, lang: neu.titel, dauer: neu.dauer, vorher: e0.dauer }); }
      break;                                                                     // ein Tag je Woche – sonst wandert alles aufs Wochenende
    }
    if (um.length) P.entlastet = um;
    return um.length ? T : null;
  }
  V66.zeitZiel = function (tage, verf, Z) {
    const r = zeitZielKern(tage, verf, Z);
    if (!Z || Z.aus || typeof verf !== "function" || r.tage.some((t) => t.rennen)) return r;
    const T = langeTage(r.tage, verf, Z, r.protokoll);
    return T ? { tage: T, protokoll: r.protokoll, geaendert: true } : r;
  };
  /** Zeit als Ziel für eine ganze Woche (V64.woche-Form, nach dem Verteilen): → neue Woche mit `ziel` (Protokoll) und Meldungen, sonst w. */
  V66.zielWoche = function (w, verf, Z) {
    if (!w || !Array.isArray(w.tage)) return w;
    const weg = w.verteilung && Array.isArray(w.verteilung.weg) ? w.verteilung.weg.length : 0;      // schwimm-luecke-1.0: entfällt etwas, füllt kein lockeres Schwimmen die Lücke
    const r = V66.zeitZiel(w.tage, verf, weg > 0 && !(Z && Z.entfaellt) ? Object.assign({}, Z, { entfaellt: true }) : Z);
    if (!r.geaendert) return w;
    const out = Object.assign({}, w, { tage: r.tage, ziel: r.protokoll,
      hinweise: (w.hinweise || []).concat(r.protokoll.laenger.map((x) => V66.zielText("laenger", x)), r.protokoll.zusatz.map((x) => V66.zielText("zusatz", x)), (r.protokoll.entlastet || []).map((x) => V66.zielText("entlastet", x))) });
    return summenNeu(out, w);
  };

  /** grosser-tag-1.0 für eine automatische Woche (die Woche nach dem grossen Tag, wenn die lockeren Tage über den Sonntag reichen) */
  V66.grossWoche = function (w, G, o) {
    if (!w || !G || !Array.isArray(w.tage)) return w;
    const x = V66.nachGross(w.tage, G, o); if (!x.geaendert.length) return w;
    return summenNeu(Object.assign({}, w, { tage: x.tage, hinweise: (w.hinweise || []).concat(V66.grossText(G, montagVon(G.tag) === w.woche)) }), w);
  };

  /** V7.4 eigenplan-1.2 («Woche anpassen?», ampel-plan-1.0): Rest der Woche ab heute wie eine Erholungswoche – die Tage bekommen die Einheiten
   *  des Vorschlags mit Erholung (ctx.erholung(date), nach der Verfügbarkeit verteilt); gesperrte Tage und Tage mit gesperrter Einheit bleiben,
   *  vergangene Tage auch. Nur auf deinen Knopfdruck, nie von selbst. */
  function erholungRest(E, ctx, tag) {
    if (typeof ctx.erholung !== "function") return "Erholungswoche nicht berechenbar";
    let n = 0;
    for (let i = 0; i < 7; i++) {
      const d = add(E.montag, i);
      if (d < ctx.heute || festTag(E.tage[d])) continue;
      const used = new Set();
      tag(d).einheiten = (ctx.erholung(d) || []).map((e, j) => { const s = spezVon(e, `v-${d}-e${j}`); if (used.has(s.uid)) s.uid += "-" + used.size; used.add(s.uid); return s; });
      n++;
    }
    if (!n) return "keine änderbaren Tage mehr in dieser Woche";
    E.erholung = { ab: ctx.heute, am: ctx.jetzt || new Date().toISOString(), grund: ctx.grund || "Ampel: mehrere Tage «vorsichtig»" };
    return null;
  }
  /** Form zu Beginn eines Tages, aus dem Stand am Ende von gestern fortgeschrieben mit der Last je Tag (lastAm(date) → Zahl oder null):
   *  Fitness += (Last − Fitness)/42, Ermüdung += (Last − Ermüdung)/7 (pmc-2.0). start = { ctl, atl } am Ende des Vortags von vonISO.
   *  → { ctl, atl, form, offen } (offen = Tage ohne Schätzung, als 0 gezählt). Ein Modell, keine Messung. */
  V66.formPrognose = function (start, vonISO, bisISO, lastAm) {
    if (!start || !isNum(start.ctl) || !isNum(start.atl) || !vonISO || !bisISO || bisISO < vonISO) return null;
    let ctl = start.ctl, atl = start.atl, offen = 0;
    for (let d = vonISO; d < bisISO; d = add(d, 1)) {
      const x = lastAm ? lastAm(d) : 0; if (!isNum(x)) offen++;
      const l = isNum(x) ? x : 0;
      ctl = FKK().pmcSchritt(ctl, l, FKK().PMC.tau_fitness); atl = FKK().pmcSchritt(atl, l, FKK().PMC.tau_ermuedung);      // fitness-kern-1.0 (FK.pmcSchritt)
    }
    return { ctl, atl, form: Math.round(ctl) - Math.round(atl), offen };
  };

  /* ---------------- Wochenart (wochenblatt-1.0) ---------------- */
  /** Wochen der Saison (AN.saison: woche, phase, erholung, rennen) → Map Montag → { art, n, text }: Belastungswoche n = Stelle seit der letzten
   *  Erholungs-, Taper- oder Rennwoche (3:1-Rhythmus von saison-1.2), sonst Erholung, Taper oder Rennwoche. */
  V66.wochenart = function (wochen) {
    const out = new Map(); let n = 0;
    for (const w of (wochen || []).slice().sort((a, b) => (a.woche < b.woche ? -1 : 1))) {
      let art;
      if (w.erholung) art = { art: "erholung", n: null, text: "Erholung" };
      else if (/taper/i.test(w.phase || "")) art = { art: "taper", n: null, text: "Taper" };
      else if ((w.rennen || []).length) art = { art: "rennwoche", n: null, text: "Rennwoche" };
      else { n += 1; out.set(w.woche, { art: "belastung", n, text: `Belastung ${n}` }); continue; }
      n = 0; out.set(w.woche, art);
    }
    return out;
  };

  /* ---------------- TL ≈ und Distanz ≈ (tl-plan-1.0, seit V8.1 tl-plan-1.1: Bezugsgrössen wie die absolvierte Last) ---------------- */
  const zone = (L, nr) => (Array.isArray(L) ? L.find((z) => z && z.z === "Z" + nr) || null : null);
  const mitte = (z) => (z && isNum(z.von) && isNum(z.bis) ? (z.von + z.bis) / 2 : null);
  /** Bezugswerte aus dem aktiven Zonenprofil: skalen = TR.zonen(D.zonen).skalen; css_s = CSS in s/100 m.
   *  tl-plan-1.1 (V8.1, Befunde 1–2 der Prüfung V8.0): last = { ref: config.last_ref, lthr: config.lthr } (auf der Seite über V66.lastBezug) – geplant
   *  rechnet dann wie die absolvierte Last (last-2.1): Rad drinnen mit der LT2 der Rolle, Rad draussen mit der LT2 für draussen, sonst wie Laufen nach Puls
   *  (Puls der Zone ÷ Schwellenpuls der Sportart, höchstens 1,15; Pulszonen des aktiven Profils). Ohne diese Angaben wie tl-plan-1.0. */
  /** kurze-intervalle-1.0: um wie viel die Mitte der kurzen Intervalle über der Mitte der langen liegt (Leistung bzw. Geschwindigkeit), oder null. */
  const KURZ_F = (sport, z5) => {
    const K = V64.kurzBereich(sport, z5); if (!K) return null;
    const oben = isNum(z5.bis) && z5.bis > 0 ? z5.bis : V64.z5Oben(sport, z5.von);
    return sport === "rad" ? (K[0] + K[1]) / (z5.von + oben) : (1 / K[0] + 1 / K[1]) / (1 / z5.von + 1 / oben);
  };
  V66.bezug = function (skalen, css_s, last) {
    if (last === undefined && typeof V66.lastBezug === "function") { try { last = V66.lastBezug(); } catch (e) { last = null; } }
    const S = skalen || {}, R = { rad: null, lauf: null, schwimm: isNum(css_s) ? { css: css_s } : null };
    const w = S.rad_w, p = S.lauf_pace;
    const z2w = zone(w, 2), z3w = zone(w, 3), z4w = zone(w, 4), z5w = zone(w, 5);
    if (z4w && isNum(z4w.von)) {
      const lt2 = z4w.von, lt1 = z3w && isNum(z3w.von) ? z3w.von : null;
      const z1w = zone(w, 1), z1top = z1w && isNum(z1w.bis) ? z1w.bis : z2w && isNum(z2w.von) ? z2w.von : null;     // V9.52.0 z1-gang-1.0: Ziel = Mitte des Z1-Bands (Z1 bis 150 W → 135 W)
      R.rad = { lt2, wert: { z1: z2w && isNum(z2w.von) ? 0.85 * z2w.von : null, z1b: z1top ? (V64.Z1_BAND + 1) / 2 * z1top : null, z2: mitte(z2w), z3: mitte(z3w), z3o: 0.97 * lt2,
        fatmax: z2w && isNum(z2w.von) && isNum(z2w.bis) ? z2w.von + 0.75 * (z2w.bis - z2w.von) : null,
        vo2: z5w && isNum(z5w.von) ? 1.05 * z5w.von : null, renntempo: lt1 ? 0.975 * lt1 : null, pause: z2w && isNum(z2w.von) ? 0.85 * z2w.von : null },
        kurz: { vo2: KURZ_F("rad", z5w) ? 1.05 * z5w.von * KURZ_F("rad", z5w) : null, pause: V64.kurzPause(z1top) } };      // kurze-intervalle-1.0: gleiche Lage im Bereich wie bei den langen
    }
    const z1p = zone(p, 1), z2p = zone(p, 2), z3p = zone(p, 3), z4p = zone(p, 4), z5p = zone(p, 5);
    if (z4p && isNum(z4p.von)) {
      const lt2 = z4p.von, lt1 = z3p && isNum(z3p.von) ? z3p.von : null;
      const langsam = z1p && isNum(z1p.bis) ? 1.05 * z1p.bis : null;     // Pace in s/km, grösser = langsamer
      R.lauf = { lt2, pace: { z1: langsam, z1b: z1p && isNum(z1p.bis) ? z1p.bis + V64.Z1_LAUF_PLUS / 2 : null, z2: mitte(z2p), fatmax: z2p && isNum(z2p.von) && isNum(z2p.bis) ? z2p.von + 0.75 * (z2p.bis - z2p.von) : null, z3: mitte(z3p), z3o: 1.03 * lt2, vo2: z5p && isNum(z5p.von) ? 0.97 * z5p.von : null,
        renntempo: lt1 ? 1.015 * lt1 : null, pause: langsam }, kurz: { vo2: KURZ_F("lauf", z5p) ? (0.97 * z5p.von) / KURZ_F("lauf", z5p) : null } };
    }
    if (last) {                                                       // tl-plan-1.1: wie die absolvierte Last
      const lthr = last.lthr || {}, puls = (L, schwelle) => {
        const z2 = zone(L, 2), z3 = zone(L, 3), z4 = zone(L, 4), z5 = zone(L, 5);
        if (!isNum(schwelle) || !z2 || !isNum(z2.von) || !isNum(z2.bis)) return null;
        const locker = 0.95 * z2.von;
        return { lthr: schwelle, ruhe: isNum(last.ruhe) ? last.ruhe : null, wert: { z1: locker, pause: locker, z2: mitte(z2), fatmax: z2 && isNum(z2.von) && isNum(z2.bis) ? z2.von + 0.75 * (z2.bis - z2.von) : null, renntempo: z2.von + (2 / 3) * (z2.bis - z2.von), z3: mitte(z3),
          z3o: z4 && isNum(z4.von) ? 0.98 * z4.von : null, vo2: z5 && isNum(z5.von) ? z5.von : null } };
      };
      const refs = (((last.ref || {}).rad) || []).filter((x) => x && isNum(x.lt2_w)).sort((a, b) => String(a.ab || "").localeCompare(String(b.ab || "")));
      const rolle = refs.filter((x) => (x.system || "rolle") === "rolle").pop(), draussen = refs.filter((x) => x.system === "draussen").pop();
      if (R.rad) Object.assign(R.rad, { lt2Rolle: rolle ? rolle.lt2_w : null, lt2Draussen: draussen ? draussen.lt2_w : null, puls: puls(S.rad_hf, lthr.rad), v11: true });
      if (R.lauf) Object.assign(R.lauf, { puls: puls(S.lauf_hf, lthr.lauf), v11: true });
      // Schwimmen: die absolvierte Last kommt aus dem Puls (ohne Pulszonen fürs Schwimmen) – geplant darum mit deiner Last pro Bewegungsstunde
      // der Schwimmeinheiten (basis-1.1, 8 abgeschlossene Wochen) statt aus der CSS; Distanz ≈ weiter aus der CSS
      if (last.tlh && isNum(last.tlh.schwimm) && last.tlh.schwimm > 0) R.schwimmStunde = last.tlh.schwimm;
    }
    return R;
  };
  /** last-2.2 (V9.99.97): Pulsanteil der Planlast wie tools/last.py puls_anteil – mit Ruhepuls (config.last_puls) (Puls − Ruhe) ÷ (Schwelle − Ruhe), sonst Puls ÷ Schwelle; höchstens 1,15, nie unter 0. */
  V66.pulsAnteil = (wert, lthr, ruhe) => Math.min(1.15, Math.max(0, isNum(ruhe) && lthr > ruhe + 20 ? (wert - ruhe) / (lthr - ruhe) : wert / lthr));
  /** TL ≈ und Distanz ≈ einer Einheit (Ergebnis von V66.einheit oder V64.einheit). → { tl, km, vollstaendig, grund } */
  V66.schaetzung = function (e, bezug, ds) {
    const out = { tl: null, km: null, vollstaendig: false, grund: null, v: V66.VERSIONS.tl };
    if (!e || !Array.isArray(e.teile) || !e.teile.length) { out.grund = "ohne Ablauf"; return out; }
    if (["test", "kraft", "mobility", "bibliothek"].includes(e.art)) { out.grund = e.art === "test" ? "Test – Belastung hängt vom Verlauf ab" : "ohne Ziele"; return out; }
    const B = bezug || {};
    // V9.99.119 schwimm-meter-1.0 (Prüfung 21.12.2026: Karte 14–38 % über dem Ablauf): die Meter einer Schwimm-Einheit sind die des Ablaufs (SW.einheit), nicht Zonenminuten mal Tempo.
    // Die Seite hängt V66.schwimmMeter(e, ds) ein; ohne Tag oder ohne Ablauf gibt es keine Distanz (lieber keine als eine falsche).
    if (e.sport === "schwimm") {
      let m = null; try { m = typeof V66.schwimmMeter === "function" && ds ? V66.schwimmMeter(e, ds) : null; } catch (err) { m = null; }
      if (isNum(m) && m > 0) { out.km = Math.round(m / 100) / 10; out.meter = m; }
    }
    if (e.art === "draussen") {                                         // V7.7 aktivitaet-plan-1.0: Last pro Stunde aus den eigenen Aktivitäten derselben Art
      const M = B.draussen || (typeof V66.draussenTL === "function" ? V66.draussenTL() : V66.draussenTL) || {}, tlh = M[e.draussen];
      if (!isNum(tlh)) { out.grund = "ohne eigene Vergleichswerte (mind. drei Aktivitäten dieser Art ab 1 h)"; return out; }
      const FH = DRAUSSEN_HART[e.zone], fak = (k) => (FH && k === FH.key ? FH.tl : k === "z1" || k === "pause" ? 0.8 : 1);      // aktivitaet-intensitaet-1.0: harte Minuten zählen mehr (eigene Festlegung)
      out.tl = Math.round((FH ? e.teile.reduce((x, [k, m]) => x + (m / 60) * fak(k), 0) : (e.dauer / 60) * (e.zone === "z1" ? 0.8 : 1)) * tlh); out.vollstaendig = true; out.grund = "aus deinen eigenen Aktivitäten dieser Art";
      return out;
    }
    let tl = 0, km = 0, offen = 0, nr = -1; const KM = V64.kurzMarken(e.teile);                       // kurze-intervalle-1.0
    for (const [k, m] of e.teile) {
      const h = m / 60, kz = KM[++nr];
      if (e.sport === "rad") {
        const R = B.rad, P = R ? (kz && R.kurz && R.kurz[k] ? R.kurz[k] : R.wert[k]) : null;
        if (!isNum(P)) { offen += m; continue; }
        // tl-plan-1.1: drinnen mit der LT2 der Rolle, draussen mit der LT2 für draussen, sonst nach Puls – wie last-2.1; ohne Angaben wie 1.0
        const hf = R.puls && isNum(R.puls.wert[k]) ? V66.pulsAnteil(R.puls.wert[k], R.puls.lthr, R.puls.ruhe) : null;
        const f = e.drinnen === true ? (isNum(R.lt2Rolle) ? P / R.lt2Rolle : P / R.lt2)
          : isNum(R.lt2Draussen) ? P / R.lt2Draussen : hf != null ? hf : P / R.lt2;
        tl += h * f * f * 100;
      } else if (e.sport === "lauf") {
        const kk = k === "abc" ? "z1" : k, R = B.lauf, pace = R ? (kz && R.kurz && R.kurz[k] ? R.kurz[k] : R.pace[kk]) : null;    // lauf-abc-1.0: Last wie Z1, kaum Strecke
        if (!isNum(pace)) { offen += m; continue; }
        const hf = R.puls && isNum(R.puls.wert[kk]) ? V66.pulsAnteil(R.puls.wert[kk], R.puls.lthr, R.puls.ruhe) : null;   // tl-plan-1.1: nach Puls wie die absolvierte Last
        tl += h * (hf != null ? hf * hf : Math.pow(R.lt2 / pace, 2)) * 100; if (k !== "abc") km += (m * 60) / pace;
      } else if (e.sport === "schwimm") {
        const R = B.schwimm, q = isNum(B.schwimmStunde) ? B.schwimmStunde : null;
        if (!R && q == null) { offen += m; continue; }
        if (k === "pause") continue;
        const pace = R ? (k === "css" ? R.css : k === "z2" || k === "z1" ? R.css + 10 : k === "z3" ? R.css * 1.025 : k === "vo2" ? R.css * 0.94 : null) : null;    // Grundlage = CSS + 8–12 s (wie V64.ziel); V9.99.126: Z3 = 102,5 %, Z5 = 94 % der CSS-Zeit (Mitte der Bänder)
        if (q != null) { tl += h * q; continue; }                         // tl-plan-1.1: Last pro Bewegungsstunde deiner Schwimmeinheiten
        if (!isNum(pace)) { offen += m; continue; }
        tl += h * Math.pow(R.css / pace, 3) * 100;
      } else { offen += m; }
    }
    const total = e.teile.reduce((s, t) => s + t[1], 0);
    if (offen >= total) { out.grund = e.sport === "schwimm" ? "ohne CSS-Test" : "ohne Zonenprofil"; return out; }
    out.tl = Math.round(tl); out.vollstaendig = offen === 0;
    if (e.sport === "lauf") out.km = Math.round(km * 10) / 10;                    // Schwimmen: Meter des Ablaufs (oben)
    if (!out.vollstaendig) out.grund = `${ZEIT.min(Math.round(offen))} ohne Bezugswert (mind.)`;
    return out;
  };

  /* ---------------- An Garmin senden (garmin-senden-1.2) ----------------
     Einheiten aus Mein Plan als Garmin-Workout (Format von upload_workout), Name mit «IN · ». Wiederholungen als Gruppe (eine Ebene).
     Rad und Laufen nach der Trainingsmetrik der Einheit (einheit-felder-1.0): Leistung (power.between, Watt) bzw. Tempo (pace.zone, m/s,
     langsam → schnell) aus dem aktiven Zonenprofil, Puls (heart.rate.zone mit eigenem Bereich in bpm aus den Pulszonen, 1.1) oder RPE (ohne
     Ziel, RPE im Text, 1.1); Z1 und Pausen ohne Ziel. Offene Grenze (Z5 nach oben): Leistung und Tempo 15 %, Puls 10 % über der bekannten
     Grenze, nur damit die Uhr einen Bereich zeigt (eigene Festlegung).
     1.1 (V7.3 Etappe 2): Schwimmen wie Enduco (Format aus get_workout_by_id raw gelesen): Bahnlänge, Strecken in ganzen Bahnen, Pausen am
     Beckenrand (fixed.rest), Übungen als Schritt «other» über die ganze Bahn («½ L … Bahn locker beenden»), nötige Hilfsmittel als equipmentType,
     freiwillige im Text, Stil Kraul; mit CSS-Test Nebenziel swim.css.offset (CSS-Geschwindigkeit − Zielgeschwindigkeit, m/s; die Uhr rechnet mit
     ihrer eigenen CSS) und Tempo im Text, ohne Test RPE im Text.
     1.2 (V7.5.1, Planeinstellungen): Stil je Schritt wie in der Schwimm-Einheit (schwimmeinheit-1.2): Kraul «free», Rücken «backstroke», Brust
     «breaststroke» (wie Enduco für Brust: strokeTypeId 3 aus einem Enduco-Workout gelesen); das ganze Einschwimmen ist «warmup».
     Nicht gesendet (mit Grund): Schwimmkurs, Tests, Kraft, Mobility. Bibliothek = Enduco-Workout, wird nur eingeplant. */
  V66.VERSIONS.garmin = "garmin-senden-1.3";
  V66.GARMIN_PREFIX = V64.EIGEN_PREFIX;   // Altlast: neue Workouts tragen ihn nicht mehr (Garmin seit garmin-senden-1.3, Zwift seit zwift-ersetzt-1.0)
  /** garmin-senden-1.3 (V9.38.0, Namen alt → neu, Silas 3.12.2026): Name in Garmin = nur der Inhalt, ohne «IN · » und ohne Sportart (die zeigt das Symbol).
   *  Erkannt wird die Einheit an der Kennung in der Beschreibung und an der gespeicherten Workout-ID (V64.KENNUNG, V66.eigenGarmin). */
  V66.GARMIN_NAMEN = {
    "Lauf locker": "Locker", "Schwimmen locker": "Locker", "Langer Lauf": "Lang", "Langer Lauf, Schluss im Renntempo": "Lang, Schluss im Renntempo",
    "Lange Ausfahrt": "Lang", "Lange Ausfahrt mit Renntempo": "Lang mit Renntempo", "Koppellauf": "Koppel", "Traillauf": "Trail",
    "Traillauf Z1": "Traillauf locker", "Traillauf Z2": "Traillauf Grundlage",      // traillauf-uhr-1.0 (V9.99.134)
    "Skitour Z1": "Skitour locker", "Skitour Z2": "Skitour Grundlage", "Langlauf Z1": "Langlauf locker", "Langlauf Z2": "Langlauf Grundlage", "Wandern Z1": "Wandern locker", "Wandern Z2": "Wandern Grundlage",      // draussen-uhr-1.0
    "Lauf-Stufentest": "Stufentest", "Rad-Stufentest": "Stufentest", "Schwimmkurs": "Kurs", "Krafttraining": "Kraft",
  };
  V66.garminName = function (e) {
    const t = String((e && e.titel) || "Training").trim() || "Training", N = V66.GARMIN_NAMEN;
    const k = Object.keys(N).filter((x) => t === x || t.startsWith(x + " (")).sort((a, b) => b.length - a.length)[0];   // «Lauf locker (Ampel)» → «Locker (Ampel)»
    return (k ? N[k] + t.slice(k.length) : t).slice(0, 60);
  };
  V66.GARMIN_OFFEN = V64.Z5_OBEN;      // 1,15, seit V9.24.0 gemeinsam mit der Einheit-Seite (js/v64.js)
  V66.GARMIN_OFFEN_PULS = 1.1;
  V66.GARMIN_MAX_SCHRITTE = 50;
  const gz = (L, nr) => (Array.isArray(L) ? L.find((z) => z && z.z === "Z" + nr) || null : null);
  const voll = (z) => z && isNum(z.von) && isNum(z.bis);
  const r3 = (x) => Math.round(x * 1000) / 1000;
  const r4 = (x) => Math.round(x * 10000) / 10000;
  const mmssG = (s) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, "0")}`;
  /** Trainingsmetrik je Sportart (gleich wie V73.METRIKEN, einheit-felder-1.0); Standard = erste. */
  V66.METRIK_JE = { rad: ["leistung", "puls", "rpe"], lauf: ["pace", "puls", "rpe"], schwimm: ["pace", "rpe"] };
  V66.metrikVon = (e) => { const L = V66.METRIK_JE[e && e.sport] || ["rpe"]; return e && L.includes(e.metrik) ? e.metrik : L[0]; };
  /** RPE je Abschnitt (rpe-zonen-1.0, gleich wie V73.RPE). */
  V66.RPE = { pause: "RPE 1–2", z1: "RPE 1–2", z1b: "RPE 2–3", z2: "RPE 3–4", fatmax: "RPE 4", renntempo: "RPE 4–5", z3: "RPE 5–6", z3o: "RPE 6–7", z4: "RPE 7", css: "RPE 7", vo2: "RPE 8–9" };
  /** Zielbereich eines Abschnitts für Garmin → { art: "watt"|"tempo", lo, hi, offen } oder null (ohne Ziel). Tempo in m/s, lo < hi. */
  V66.garminZiel = function (key, sport, skalen, klasse, kurz) {
    const S = skalen || {}, W5 = (x) => Math.round(x / 5) * 5;
    if (kurz && key === "vo2" && (sport === "rad" || sport === "lauf")) {                             // kurze-intervalle-1.0: derselbe Bereich wie auf der Einheit-Seite
      const K = V64.kurzBereich(sport, gz(sport === "rad" ? S.rad_w : S.lauf_pace, 5));
      return !K ? null : sport === "rad" ? { art: "watt", lo: K[0], hi: K[1], offen: false } : { art: "tempo", lo: r3(1000 / K[0]), hi: r3(1000 / K[1]), offen: false };
    }
    if (sport === "rad") {
      const z2 = gz(S.rad_w, 2), z3 = gz(S.rad_w, 3), z5 = gz(S.rad_w, 5), w = (lo, hi, offen) => ({ art: "watt", lo: Math.round(Math.min(lo, hi)), hi: Math.round(Math.max(lo, hi)), offen: !!offen });
      switch (key) {
        case "z1b": { const z1 = gz(S.rad_w, 1), top = z1 && isNum(z1.bis) ? z1.bis : z2 && isNum(z2.von) ? z2.von : null; return top ? w(W5(V64.Z1_BAND * top), top) : null; }     // V9.52.0 z1-gang-1.0: oberer Teil von Z1 (z. B. 120–150 W)
        case "z2": return voll(z2) ? w(z2.von, z2.bis) : null;
        case "fatmax": return voll(z2) ? w(W5(z2.von + (z2.bis - z2.von) / 2), z2.bis) : null;            // V9.18.0: obere Hälfte von Z2
        case "z3": return voll(z3) ? w(z3.von, z3.bis) : null;
        case "z3o": return voll(z3) ? w(W5(z3.von + (2 / 3) * (z3.bis - z3.von)), z3.bis) : null;
        case "renntempo": { const B = V64.renntempoBereich("rad", z3 && z3.von, klasse, z3 && z3.bis); return B ? w(B.lo, B.hi) : null; }       // renntempo-klasse-1.0
        case "vo2": return z5 && isNum(z5.von) ? w(z5.von, isNum(z5.bis) ? z5.bis : V64.z5Oben("rad", z5.von), !isNum(z5.bis)) : null;     // V9.24.0: auf 5 W gerundet wie die Anzeige (315–360 W)
        default: return null;
      }
    }
    if (sport === "lauf") {
      const z2 = gz(S.lauf_pace, 2), z3 = gz(S.lauf_pace, 3), z5 = gz(S.lauf_pace, 5);
      const v = (p) => 1000 / p, t = (pa, pb, offen) => { const a = v(pa), b = v(pb); return { art: "tempo", lo: r3(Math.min(a, b)), hi: r3(Math.max(a, b)), offen: !!offen }; };
      const okP = (z) => voll(z) && z.von > 0 && z.bis > 0;
      switch (key) {
        case "z1b": { const z1 = gz(S.lauf_pace, 1), top = z1 && isNum(z1.bis) && z1.bis > 0 ? z1.bis : z2 && isNum(z2.von) && z2.von > 0 ? z2.von : null; return top ? t(top, top + V64.Z1_LAUF_PLUS) : null; }     // V9.54.0 z1-lauf-1.0: vom Beginn von Z2 bis 30 s/km langsamer (z. B. 6:00–6:30/km)
        case "z2": return okP(z2) ? t(z2.von, z2.bis) : null;
        case "fatmax": return okP(z2) ? t(z2.von + (z2.bis - z2.von) / 2, z2.bis) : null;
        case "z3": return okP(z3) ? t(z3.von, z3.bis) : null;
        case "z3o": return okP(z3) ? t(z3.von + (2 / 3) * (z3.bis - z3.von), z3.bis) : null;
        case "renntempo": { const B = V64.renntempoBereich("lauf", z3 && z3.von, klasse); return B ? t(B.hi, B.lo) : null; }       // renntempo-klasse-1.0
        case "vo2": return z5 && isNum(z5.von) && z5.von > 0 ? t(z5.von, isNum(z5.bis) && z5.bis > 0 ? z5.bis : z5.von / V66.GARMIN_OFFEN, !(isNum(z5.bis) && z5.bis > 0)) : null;
        default: return null;
      }
    }
    return null;
  };
  /** Pulsbereich eines Abschnitts für Garmin (bpm) aus rad_hf bzw. lauf_hf → { art: "puls", lo, hi, offen } oder null (Z1, Pause: ohne Ziel).
   *  Gleiche Lage wie die Pulsziele der Einheit-Seite (V73.ziel); Renntempo = oberes Drittel von Z2 bis zum Beginn von Z3 (eigene Festlegung:
   *  die Uhr braucht eine Untergrenze). */
  V66.garminPuls = function (key, sport, skalen) {
    const L = (skalen || {})[sport === "rad" ? "rad_hf" : sport === "lauf" ? "lauf_hf" : ""], z2 = gz(L, 2), z3 = gz(L, 3), z5 = gz(L, 5);
    const p = (lo, hi, offen) => (isNum(lo) && isNum(hi) && lo > 0 && hi >= lo ? { art: "puls", lo: Math.round(lo), hi: Math.round(hi), offen: !!offen } : null);
    switch (key) {
      case "z2": return voll(z2) ? p(z2.von, z2.bis) : null;
      case "fatmax": return voll(z2) ? p(z2.von + (z2.bis - z2.von) / 2, z2.bis) : null;
      case "z3": return voll(z3) ? p(z3.von, z3.bis) : null;
      case "z3o": return voll(z3) ? p(z3.von + (2 / 3) * (z3.bis - z3.von), z3.bis) : null;
      case "z4": { const z4 = gz(L, 4); return voll(z4) ? p(z4.von, z4.bis) : null; }                       // V9.99.134: Schwellen-Blöcke draussen
      case "renntempo": return voll(z2) && z3 && isNum(z3.von) ? p(z2.von + (2 / 3) * (z2.bis - z2.von), z3.von) : null;
      case "vo2": {
        if (!(z5 && isNum(z5.von))) return null;
        const mx = !isNum(z5.bis) && isNum(L.hfmax) && L.hfmax > z5.von ? L.hfmax : null;                  // V9.9.2: Z5 «bis Max» (Maximalpuls des Profils)
        return mx ? p(z5.von, mx, false) : p(z5.von, isNum(z5.bis) ? z5.bis : z5.von * V66.GARMIN_OFFEN_PULS, !isNum(z5.bis));
      }
      default: return null;
    }
  };
  /** Abschnitte [key, min] → Folge mit Wiederholungen: gleiche Nachbarn zusammengelegt, dann je Stelle das längste Muster (1–4 Abschnitte,
   *  mindestens zweimal hintereinander) als Gruppe. → [{ key, s } | { wdh, teile: [{ key, s }] }] */
  V66.garminFolge = function (teile) {
    const flach = [], tfK = (x) => (x.tf ? x.tf.join("–") : "");          // trittfrequenz-1.0: Abschnitte mit anderer Trittfrequenz sind eigene Schritte, auch in derselben Zone
    for (const [k, m, w] of teile || []) {
      if (!isNum(m) || m <= 0) continue;
      const s = Math.round(m * 60), l = flach[flach.length - 1], tf = w && Array.isArray(w.tf) ? w.tf : null, x = tf ? { key: k, s, tf } : { key: k, s };
      if (l && l.key === k && tfK(l) === tfK(x)) l.s += s; else flach.push(x);
    }
    V64.kurzMarken(flach).forEach((an, i) => { if (an) flach[i].kurz = true; });                       // kurze-intervalle-1.0: kurze Intervalle und ihre Pausen tragen das Merkmal bis in den Export
    const gleich = (a, b) => a.key === b.key && a.s === b.s && tfK(a) === tfK(b) && !!a.kurz === !!b.kurz, out = [];
    for (let i = 0; i < flach.length;) {
      let best = null;
      for (let p = 1; p <= 4; p++) {
        let k = 1;
        while (i + (k + 1) * p <= flach.length && flach.slice(i + k * p, i + (k + 1) * p).every((x, j) => gleich(x, flach[i + j]))) k++;
        if (k >= 2 && (!best || p * k > best.p * best.k)) best = { p, k };
      }
      if (best) { out.push({ wdh: best.k, teile: flach.slice(i, i + best.p).map((x) => Object.assign({}, x)) }); i += best.p * best.k; }
      else { out.push(flach[i]); i++; }
    }
    return out;
  };
  /** FNV-1a (32 Bit, zweimal mit anderem Start) über einen Text → 16 Hex-Zeichen; nur um Fassungen zu unterscheiden. */
  V66.fassung = function (text) {
    const h = (seed) => { let x = seed >>> 0; for (let i = 0; i < text.length; i++) { x ^= text.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; } return x.toString(16).padStart(8, "0"); };
    return h(2166136261) + h(0x811c9dc5 ^ 0x5bd1e995);
  };
  const GSPORT = { rad: { sportTypeId: 2, sportTypeKey: "cycling" }, lauf: { sportTypeId: 1, sportTypeKey: "running" }, schwimm: { sportTypeId: 4, sportTypeKey: "swimming" } };
  const GTYP = { warmup: 1, cooldown: 2, interval: 3, recovery: 4, rest: 5, other: 7 };
  const KEIN_ZIEL = { workoutTargetTypeId: 1, workoutTargetTypeKey: "no.target" };
  const METER = { unitId: 1, unitKey: "meter", factor: 100.0 };
  /** Grund, warum eine Einheit nicht als Workout gesendet wird, oder null. */
  V66.garminGrund = function (e) {
    if (!e) return "keine Einheit";
    if (e.art === "bibliothek") return null;
    if (e.art === "test" && !(Array.isArray(e.stufen) && e.stufen.length && (e.sport === "rad" || e.sport === "lauf"))) return "Tests über die Test-Workouts (Testkalender)";   // V9.64.0 tests-automatisch-1.0: Rad- und Lauf-Stufentest gehen wie jede Einheit
    if (e.art === "draussen") return V66.DRAUSSEN_UHR[e.draussen] && Array.isArray(e.teile) && e.teile.length ? null : "Aktivität draussen: nach Puls, ohne Workout (aktivitaet-plan-1.0)";      // draussen-uhr-1.0
    if (e.sport === "schwimm") return e.art === "kurs" || e.id === "schwimm_kurs" ? "Schwimmkurs: Inhalt laut Kurs" : null;
    if (!GSPORT[e.sport]) return "nur Rad, Laufen und Schwimmen";
    if (!Array.isArray(e.teile) || !e.teile.length || e.teile[0][0] === "ohne") return "ohne Ablauf";
    return null;
  };
  /* V9.99.134 traillauf-uhr-1.0 (Silas 22.12.2026: «bei Trailläufen geht es auf der Uhr»): Traillauf als Lauf-Workout nach Puls, nie nach Tempo (im Gelände sagt es nichts).
     Grundlage: Obergrenze wie Z2, Untergrenze 15 % unter Z2 (eigene Festlegung) – bergab fällt der Puls, die Uhr soll dann nicht dauernd melden. Blöcke: bergauf und nach Gefühl beginnen, weil der Puls nachhinkt. */
  V66.VERSIONS.trail = "traillauf-uhr-1.0";
  /* V9.99.140 draussen-uhr-1.0 (Silas 22.12.2026, auf der Uhr nachgeschaut: Langlauf Freistil, Wandern und Traillauf können Trainings starten, Skitour nicht): Langlauf, Wandern und Skitour gehen als Workout vom Typ
     «other» (in Garmin «Sonstiges», sportTypeId 3); solche Trainings zeigt die Uhr laut Garmin-Forum bei Wandern, Langlauf und eigenen Aktivitäten vom Typ «Sonstiges». Nur Pulsziele. unten = Untergrenze der Grundlage
     als Anteil von Z2 (eigene Festlegung): je länger die Abfahrten, desto tiefer. */
  V66.VERSIONS.uhr = "draussen-uhr-1.0";
  const G_OTHER = { sportTypeId: 3, sportTypeKey: "other" };
  V66.DRAUSSEN_UHR = {
    trail: { sport: GSPORT.lauf, unten: 0.85, block: " · bergauf, nach Gefühl beginnen", ab: ", bergab darf er sinken", ruhig: "Locker im Gelände: steil bergauf gehen, damit der Puls nicht über Z2 steigt.", hart: "Blöcke am besten bergauf: nach Gefühl beginnen, ab der dritten Minute nach Puls. Pausen ganz locker." },
    langlauf: { sport: G_OTHER, unten: 0.85, block: " · nach Gefühl beginnen", ab: ", bergab darf er sinken", ruhig: "Locker gleiten: in Anstiegen kürzer treten, damit der Puls nicht über Z2 steigt.", hart: "Blöcke am besten auf einer Runde ohne lange Abfahrt: nach Gefühl beginnen, ab der dritten Minute nach Puls. Pausen ganz locker." },
    wandern: { sport: G_OTHER, unten: 0.75, block: " · bergauf, nach Gefühl beginnen", ab: ", bergab darf er sinken", ruhig: "Locker gehen: bergauf das Tempo so wählen, dass der Puls nicht über Z2 steigt.", hart: "Blöcke bergauf: nach Gefühl beginnen, ab der dritten Minute nach Puls. Pausen ganz locker." },
    skitour: { sport: G_OTHER, unten: 0.6, block: " · im Aufstieg, nach Gefühl beginnen", ab: ", in der Abfahrt darf er sinken", ruhig: "Ruhiger Aufstieg: das Tempo so wählen, dass der Puls nicht über Z2 steigt. Lawinenlage und Verhältnisse gehen vor.", hart: "Blöcke im Aufstieg auf sicherem Gelände: nach Gefühl beginnen, ab der dritten Minute nach Puls. Lawinenlage und Verhältnisse gehen vor." },
  };
  V66.uhrVon = (e) => (e && e.art === "draussen" ? V66.DRAUSSEN_UHR[e.draussen] || null : null);
  /** Aktivität draussen: Ziel und Text eines Schritts anpassen → { z, text }. U = V66.DRAUSSEN_UHR[Art]. */
  const trailSchritt = (key, z, text, U) => {
    if (!z || z.art !== "puls") return { z, text };
    if (key === "z2") return { z: Object.assign({}, z, { lo: Math.round(z.lo * U.unten) }), text: `${V64.ZNAME.z2}: Puls bis ${z.hi}${U.ab}` };
    return ["z3", "z4", "vo2"].includes(key) ? { z, text: text + U.block } : { z, text };
  };
  /** Text eines Rad- oder Lauf-Schritts für die Uhr: Zone und Ziel in der gewählten Metrik (höchstens 100 Zeichen). */
  function garminText(key, sport, skalen, metrik, klasse, kurz) {
    const name = V64.ZNAME[key];
    if (!name) return String(key).slice(0, 100);
    let z;
    if (metrik === "rpe") z = V66.RPE[key] || "";
    else if (metrik === "puls") {
      const z2 = gz((skalen || {})[sport === "rad" ? "rad_hf" : "lauf_hf"], 2), p = V66.garminPuls(key, sport, skalen);
      z = key === "z1" || key === "pause" ? (z2 && isNum(z2.von) ? `Puls unter ${Math.round(z2.von)}` : "") : p ? (p.offen ? `Puls über ${p.lo}` : `Puls ${p.lo}–${p.hi}`) : "";
    } else z = V64.ziel(key, sport, skalen, undefined, klasse, kurz) || "";
    return (name + (z ? ": " + z : "")).slice(0, 100);
  }

  /* ----- Schwimmen (1.1) ----- */
  /** Hilfsmittel → Garmin equipmentType. IDs wie in Enduco-Workouts gelesen (fins 1, kickboard 2, paddles 3); pull_buoy 4 am 17.11.2026 mit einem
   *  Test-Upload bestätigt (hochladen, zurücklesen, gelöscht). Schnorchel geht nur in den Text. */
  V66.GARMIN_GERAET = { flossen: { id: 1, key: "fins", name: "Flossen" }, brett: { id: 2, key: "kickboard", name: "Brett" }, paddles: { id: 3, key: "paddles", name: "Paddles" },
    pullbuoy: { id: 4, key: "pull_buoy", name: "Pullbuoy" }, schnorchel: { id: null, key: null, name: "Schnorchel" } };
  const SW_WORT = { z1: "locker", z2: "Grundlage", z3: "zügig", css: "CSS", z5: "schnell", tech: "Technik", max: "maximal" };
  const FREE = { strokeTypeId: 6, strokeTypeKey: "free" };
  /** garmin-senden-1.2: Stil der Schwimm-Einheit → Garmin-Stil (Übungen und Pausen bleiben wie bisher). */
  V66.STIL_GARMIN = { kraul: FREE, ruecken: { strokeTypeId: 2, strokeTypeKey: "backstroke" }, brust: { strokeTypeId: 3, strokeTypeKey: "breaststroke" } };
  const STIL_WORT = { ruecken: "Rücken", brust: "Brust" };
  /** Bahnen als Text: 0,5 → «½ L», 1,5 → «1½ L», 6 → «6 L». */
  V66.bahnenText = function (x) {
    if (!isNum(x) || x <= 0) return null;
    const g = Math.floor(x + 1e-9), r = Math.round((x - g) * 100) / 100, B = { 0.25: "¼", 0.5: "½", 0.75: "¾" };
    if (!r) return `${g} L`;
    return B[r] ? `${g || ""}${B[r]} L` : `${String(Math.round(x * 10) / 10).replace(".", ",")} L`;
  };
  /** Schwimm-Einheit (SW.einheit, schwimmeinheit-1.0) → Garmin-Schritte. metrik «pace»: mit CSS-Test Nebenziel swim.css.offset und Tempo im
   *  Text; «rpe» oder ohne Test: RPE im Text. → { steps, schritte, meter, pool, css, aufbau } oder { fehler }. */
  /* ----- Stufentests nach Garmin und Zwift (V9.64.0, tests-automatisch-1.0) ----- */
  V66.VERSIONS.tests = "tests-automatisch-1.0";
  V66.VERSIONS.lauftest = "lauftest-wende-1.0";   // V9.69.0: Lauf-Stufe in zwei Hälften, Piepton zum Wenden
  V66.GARMIN_TEST = { tol_w: 2, tol_ms: 0.06 };      // Zielbereich wie in tools/workouts.py: ±2 W bzw. ±0,06 m/s (≈ ±0,2 km/h)
  /** Stufentest (e.stufen aus V64.testStufen) → Garmin-Schritte. Je Stufe ein Schritt mit Zeit und Zielbereich (Rad: Watt, Lauf: Tempo in m/s);
   *  Einfahren des Rades mit Watt-Ziel, Einlaufen und Ausfahren ohne Ziel; die Pause beim Laufen endet per Taste (Laktat, kein Zeitlimit).
   *  → { steps, schritte } */
  V66.garminTest = function (e) {
    const T = V66.GARMIN_TEST, rad = e.sport === "rad"; let nr = 0;
    const steps = [];
    e.stufen.forEach((x) => {
      const typ = x.typ === "ein" ? "warmup" : x.typ === "aus" ? "cooldown" : x.typ === "pause" ? "recovery" : "interval";
      // V9.69.0 (lauftest-wende-1.0): eine Lauf-Stufe mit Wendepunkt besteht aus zwei gleichen Hälften; der Schrittwechsel in der Mitte piept
      const teile = !rad && x.typ === "stufe" && x.wende ? [[x.min * 30, `Stufe ${x.nr}, erste Hälfte, dann wenden`], [x.min * 30, `Stufe ${x.nr}, zweite Hälfte, zurück`]] : [[x.min * 60, null]];
      teile.forEach(([sek, zusatz]) => {
        const text = (zusatz ? `${x.ziel} · ${zusatz}` : x.typ === "stufe" && x.ziel ? `${x.ziel} · ${x.text}` : String(x.text || "")).slice(0, 100);
        const st = { type: "ExecutableStepDTO", stepOrder: ++nr, stepType: { stepTypeId: GTYP[typ], stepTypeKey: typ }, description: text };
        if (x.typ === "pause") st.endCondition = { conditionTypeId: 1, conditionTypeKey: "lap.button" };
        else Object.assign(st, { endCondition: { conditionTypeId: 2, conditionTypeKey: "time" }, endConditionValue: Math.round(sek) });
        if (rad && isNum(x.w)) Object.assign(st, { targetType: { workoutTargetTypeId: 6, workoutTargetTypeKey: "power.between" }, targetValueOne: x.w - T.tol_w, targetValueTwo: x.w + T.tol_w });
        else if (!rad && isNum(x.kmh)) { const v = x.kmh / 3.6; Object.assign(st, { targetType: { workoutTargetTypeId: 6, workoutTargetTypeKey: "pace.zone" }, targetValueOne: r3(v - T.tol_ms), targetValueTwo: r3(v + T.tol_ms) }); }
        else st.targetType = KEIN_ZIEL;
        steps.push(st);
      });
    });
    return { steps, schritte: steps.length };
  };
  V66.garminSchwimm = function (S, metrik) {
    if (!S || !Array.isArray(S.bloecke) || S.art === "kurs") return { fehler: "Schwimmkurs: Inhalt laut Kurs" };
    if (S.art === "test") return { fehler: "Tests über die Test-Workouts (Testkalender)" };
    const pool = S.pool === 50 ? 50 : 25, css = metrik !== "rpe" && isNum(S.css_s) && S.css_s > 0 ? S.css_s : null;
    let nr = 0, n = 0, meter = 0;
    const steps = [], aufbau = [];
    const pause = (s) => { n++; return { type: "ExecutableStepDTO", stepOrder: ++nr, stepType: { stepTypeId: GTYP.rest, stepTypeKey: "rest" }, description: `Pause ${Math.round(s)} s`,
      endCondition: { conditionTypeId: 8, conditionTypeKey: "fixed.rest" }, endConditionValue: Math.round(s), targetType: KEIN_ZIEL }; };
    const schwimm = (b, t, i) => {
      const m = t.m || 0, d = m + (t.zuende_m || 0), L = Math.max(1, Math.ceil(d / pool - 1e-9)), dist = L * pool;
      const typ = b.id === "ein" && t.zone === "z1" ? "warmup" : b.id === "aus" ? "cooldown" : t.zone === "tech" ? "other" : t.zone === "z1" ? "recovery" : "interval";
      const noetig = (t.hilfsmittel || []).filter((h) => V66.GARMIN_GERAET[h]), haupt = noetig.find((h) => V66.GARMIN_GERAET[h].id) || null;
      const rpe = /RPE\s*([\d–-]+)/.exec(String(t.rpe || ""));
      const mix = (b.id === "technik2" || (b.id === "haupt" && t.uebung)) && (t.zuende_m || 0) >= pool - 1e-9;     // schwimmeinheit-1.4: Übung, dann Kraul im selben Schritt
      const name = b.id === "technik" || b.id === "technik2" || b.id === "beine" || mix ? t.text : STIL_WORT[t.stil] ? `${b.titel} ${STIL_WORT[t.stil]}` : b.titel;
      const teile = [mix ? `${String(m).replace(".", ",")} m` : V66.bahnenText(m / pool), name, SW_WORT[t.zone] || null, css && t.tempo ? t.tempo : rpe ? `RPE ${rpe[1]}` : null,
        /gemischt/i.test(t.text || "") ? "gemischt" : null,
        ...noetig.filter((h) => h !== haupt).map((h) => "mit " + V66.GARMIN_GERAET[h].name),
        ...(t.frei || []).filter((h) => V66.GARMIN_GERAET[h] && !noetig.includes(h)).map((h) => V66.GARMIN_GERAET[h].name + " freiwillig"),
        mix ? `dann ${t.zuende_m} m Kraul` : dist > m ? "Bahn locker beenden" : null].filter(Boolean);
      const st = { type: "ExecutableStepDTO", stepOrder: ++nr, stepType: { stepTypeId: GTYP[typ], stepTypeKey: typ }, description: teile.join(" | ").slice(0, 100),
        endCondition: { conditionTypeId: 3, conditionTypeKey: "distance" }, endConditionValue: dist, preferredEndConditionUnit: METER, targetType: KEIN_ZIEL };
      if (css && Array.isArray(t.tempo_s) && isNum(t.tempo_s[0]) && isNum(t.tempo_s[1])) {
        const mitte = (t.tempo_s[0] + t.tempo_s[1]) / 2;
        Object.assign(st, { secondaryTargetType: { workoutTargetTypeId: 17, workoutTargetTypeKey: "swim.css.offset" }, secondaryTargetValueOne: r4(100 / css - 100 / mitte) });
      }
      st.strokeType = V66.STIL_GARMIN[t.stil] || FREE;                                   // 1.2: Stil des Teils (Übungen Kraul)
      if (haupt) st.equipmentType = { equipmentTypeId: V66.GARMIN_GERAET[haupt].id, equipmentTypeKey: V66.GARMIN_GERAET[haupt].key };
      n++;
      return { st, dist };
    };
    for (const b of S.bloecke) {
      const namen = [];
      (b.teile || []).forEach((t, i) => {
        if (!((t.m || 0) > 0)) return;
        const wdh = Math.max(1, t.wdh || 1), p = isNum(t.pause_s) && t.pause_s >= 5 ? t.pause_s : 0;
        if (wdh > 1) {
          const g = { type: "RepeatGroupDTO", stepOrder: ++nr, stepType: { stepTypeId: 6, stepTypeKey: "repeat" }, numberOfIterations: wdh,
            endCondition: { conditionTypeId: 7, conditionTypeKey: "iterations" }, endConditionValue: wdh, smartRepeat: false, skipLastRestStep: false, workoutSteps: [] };
          n++;
          const x = schwimm(b, t, i);
          g.workoutSteps.push(x.st);
          if (p) g.workoutSteps.push(pause(p));
          steps.push(g);
          meter += wdh * x.dist;
        } else {
          const x = schwimm(b, t, i);
          steps.push(x.st);
          if (p) steps.push(pause(p));
          meter += x.dist;
        }
        namen.push(b.id === "technik" ? t.text : `${wdh > 1 ? wdh + " × " : ""}${t.m} m`);
      });
      if (namen.length) aufbau.push(b.id === "technik" ? `Technik (${namen.join(", ")})` : `${b.titel} ${namen.join(" + ")}`);
    }
    if (!steps.length) return { fehler: "ohne Strecken" };
    return { steps, schritte: n, meter, pool, css, aufbau: aufbau.join(", ") };
  };

  /* ----- Einfahren und Ausfahren als Rampe (rampen-1.0, Auftrag Silas 24.11.2026) ----- */
  /** Einfahren/Ausfahren wie enduco: Rad von 35,5 % bis 100 % der Obergrenze von Z1 (Ausfahren zurück; Beispiel Obergrenze 190 W: 65→190 W und 190→65 W), Puls von 76 % bis 100 % des
   *  Beginns von Z2, Pace von 1,52× langsamer als der langsame Rand von Z2 bis zu diesem. Ausfahren/Auslaufen durchläuft denselben Bereich rückwärts. Garmin kennt keine Rampen: Der Schritt
   *  bekommt den ganzen Bereich als Ziel, der Text nennt die Richtung. */
  V66.RAMPE = V64.RAMPE;   // Zahlen stehen seit V9.24.0 in js/v64.js (Anzeige und Export rechnen mit denselben): Verhältnisse wie enduco «Langsam aufwärmen / Locker ausrollen»
  V66.garminRampe = function (art, sport, metrik, skalen) {
    const ein = art === "ein";
    const wort = sport === "lauf" ? (ein ? "Einlaufen" : "Auslaufen") : ein ? "Einfahren" : "Ausfahren";
    if (metrik === "rpe") return { ziel: null, text: `${wort} langsam ${ein ? "steigern" : "ausklingen lassen"}: RPE 1–2` };
    const B = V64.rampeBereich(sport, metrik, skalen);
    if (!B) return { ziel: null, text: wort };
    const lr = (a, b) => (ein ? a + "→" + b : b + "→" + a);
    if (metrik === "puls") return { ziel: { art: "puls", lo: B.lo, hi: B.hi, offen: false }, text: `${wort} Puls ${lr(B.lo, B.hi)}` };
    if (sport === "rad") return { ziel: { art: "watt", lo: B.lo, hi: B.hi, offen: false }, text: `${wort} ${lr(B.lo, B.hi)} W` };
    return { ziel: { art: "tempo", lo: r3(1000 / B.lo), hi: r3(1000 / B.hi), offen: false }, text: `${wort} ${lr(mmssG(B.lo), mmssG(B.hi))} /km` };
  };
  /** Folge (V66.garminFolge) → Folge, in der der erste und der letzte einfache Schritt als Rampe «ein» bzw. «aus» markiert sind, wenn er locker ist (Z1 oder Z2).
   *  Ein langer lockerer Schritt wird geteilt: Einfahren und Ausfahren je 7,5 % der Einheit (5–10 min; bei 90 min 6:45, wie bei enduco). Besteht die Einheit nur aus einem lockeren Abschnitt,
   *  bekommt sie vorn und hinten ebenso viel; sehr kurze Einheiten bleiben unverändert. Die Gesamtdauer bleibt gleich. */
  V66.rampenFolge = function (folge) {
    const locker = (x) => x && !x.wdh && (x.key === "z1" || x.key === "z2");
    const out = (folge || []).map((x) => (x.wdh ? x : Object.assign({}, x)));
    if (!out.length) return out;
    const ges = out.reduce((a, x) => a + (x.wdh ? x.wdh * x.teile.reduce((b, y) => b + y.s, 0) : x.s), 0);
    const D = V64.rampeDauern(ges), capE = D.ein, capA = D.aus;
    if (out.length === 1) {
      const x = out[0];
      if (!locker(x)) return out;
      const ein = capE, aus = capA;
      if (ein + aus > 0.6 * x.s) return out;
      return [Object.assign({}, x, { s: ein, ramp: "ein" }), Object.assign({}, x, { s: x.s - ein - aus }), Object.assign({}, x, { s: aus, ramp: "aus" })];
    }
    if (locker(out[0])) {
      const a = out[0];
      if (a.s > capE) out.splice(0, 1, Object.assign({}, a, { s: capE, ramp: "ein" }), Object.assign({}, a, { s: a.s - capE }));
      else a.ramp = "ein";
    }
    const z = out[out.length - 1];
    if (locker(z) && !z.ramp) {
      if (z.s > capA) out.splice(out.length - 1, 1, Object.assign({}, z, { s: z.s - capA }), Object.assign({}, z, { s: capA, ramp: "aus" }));
      else z.ramp = "aus";
    }
    return out;
  };
  /* ----- Zwift über Intervals.icu (zwift-export-1.0, Auftrag Silas 24.11.2026) ----- */
  /** Dauer im Text von Intervals.icu: 600 → «10m», 4200 → «1h10m», 90 → «1m30s». */
  const dauerI = (sek) => { const x = Math.max(1, Math.round(sek)), h = Math.floor(x / 3600), m = Math.floor((x % 3600) / 60), r = x % 60; return (h ? h + "h" : "") + (m ? m + "m" : "") + (r ? r + "s" : ""); };
  /** Rad-Einheit → Workout-Text für Intervals.icu (Workout Builder), das Zwift über die Training-API erhält. Zwift rechnet in Prozent der FTP *in Zwift*: opt.ftp = diese
   *  FTP (Pflicht, kein Standardwert); die Watt der Seite werden als Prozent davon geschrieben, auf der Rolle ergeben sie wieder dieselben Watt. Gleich wie der Garmin-Export:
   *  Einfahren und Ausfahren als Rampe (rampen-1.0); ein Abschnitt ist ein fester Wert in der Mitte seines Bereichs (Rolle, ERG; wie Zwift selbst bei «200–240» 220 nimmt), Z5 nach oben offen: Obergrenze 115 % des Beginns;
   *  lockere Z1-Abschnitte und Pausen die Mitte von 35,5–100 % der Obergrenze von Z1 (enduco: «71–200 W»). Immer nach Leistung (Zwift kennt keine Pulsziele), auch wenn die Einheit nach Puls oder RPE läuft.
   *  → { text, schritte, dauer_s } oder { fehler }. Ohne passende Zone: Fehler, nichts geraten. */
  /** Trittfrequenz wie bei enduco: VO2max 90–120, Erholung 80–100, Tempo 90–110 U/min (nur im Zwift-Text; in Garmin-Workouts nur bei Einheiten mit eigener Trittfrequenz, trittfrequenz-1.0). */
  V66.ZWIFT_RPM = { vo2: "90-120rpm", pause: "80-100rpm", z3: "90-110rpm", z3o: "90-110rpm" };
  V66.zwiftText = function (e, skalen, opt) {
    const o = opt || {}, ftp = isNum(o.ftp) && o.ftp > 0 ? o.ftp : null;
    if (!e || e.sport !== "rad") return { fehler: "Zwift: nur Rad" };
    if (e.art === "bibliothek") return { fehler: "Bibliothek: nur einplanen" };
    const grund = V66.garminGrund(e); if (grund) return { fehler: grund };
    if (!ftp) return { fehler: "FTP in Zwift fehlt" };
    const S = skalen || {}, z1 = gz(S.rad_w, 1), z2 = gz(S.rad_w, 2), top = z1 && isNum(z1.bis) ? z1.bis : z2 && isNum(z2.von) ? z2.von : null;
    const pct = (w) => Math.max(1, Math.round((w / ftp) * 100));
    const ziel = (x) => {
      if (x.ramp) { const r = V66.garminRampe(x.ramp, "rad", "leistung", S).ziel; return r ? (x.ramp === "ein" ? { von: r.lo, bis: r.hi } : { von: r.hi, bis: r.lo }) : null; }
      if (x.key === "pause" && x.kurz) { const p = V64.kurzPause(top); return p ? { w: p } : null; }      // kurze-intervalle-1.0
      if (x.key === "pause" || x.key === "z1") return top ? { w: ((V66.RAMPE.watt_von + V66.RAMPE.watt_aus) / 2) * top } : null;
      const g = V66.garminZiel(x.key, "rad", S, e.klasse, x.kurz);
      return g ? { w: (g.lo + g.hi) / 2 } : null;      // Zwift nimmt bei einem Bereich die Mitte; Z5 ohne Obergrenze: Obergrenze = 115 % (V66.GARMIN_OFFEN)
    };
    if (e.art === "test" && Array.isArray(e.stufen)) {                   // tests-automatisch-1.0: Rad-Stufentest, jede Stufe eine Zeile in Prozent der Zwift-FTP (= Watt)
      const z = []; let cur = null, sek = 0;
      for (const x of e.stufen) {
        const w = isNum(x.w) ? x.w : top ? ((V66.RAMPE.watt_von + V66.RAMPE.watt_aus) / 2) * top : null;
        if (!w) return { fehler: `Abschnitt «${x.text || x.typ}» ohne Watt-Ziel (Zonenprofil) – nichts geraten` };
        const sektion = x.typ === "ein" ? "Warmup" : x.typ === "aus" ? "Cooldown" : "Hauptteil";
        if (sektion !== cur) { if (z.length) z.push(""); z.push(sektion); cur = sektion; }
        const s = Math.round(x.min * 60); sek += s;
        z.push(`- ${dauerI(s)} ${pct(w)}%`);
      }
      return { text: z.join("\n"), schritte: e.stufen.length, dauer_s: sek };
    }
    const zeilen = []; let n = 0, sek = 0, cur = null;
    const kopf = (name) => { if (zeilen.length) zeilen.push(""); zeilen.push(name); };
    const zeile = (x, k) => {
      const z = ziel(x); if (!z) return false;
      n++; sek += x.s * (k || 1);
      const rk = k && x.key === "z1" ? "pause" : x.key, rpm = x.tf ? ` ${x.tf[0]}-${x.tf[1]}rpm` : V66.ZWIFT_RPM[rk] ? " " + V66.ZWIFT_RPM[rk] : "";   // Z1 zwischen Intervallen = Erholung
      zeilen.push(z.w != null ? `- ${dauerI(x.s)} ${pct(z.w)}%${rpm}` : `- ${dauerI(x.s)} ramp ${pct(z.von)}-${pct(z.bis)}%`);
      return true;
    };
    for (const x of V66.rampenFolge(V66.garminFolge(e.teile))) {
      if (x.wdh) {
        kopf(`Intervalle ${x.wdh}x`); cur = null;
        for (const y of x.teile) if (!zeile(y, x.wdh)) return { fehler: `Abschnitt «${y.key}» ohne Watt-Ziel (Zonenprofil) – nichts geraten` };
        continue;
      }
      const sektion = x.ramp === "ein" ? "Warmup" : x.ramp === "aus" ? "Cooldown" : "Hauptteil";
      if (sektion !== cur) { kopf(sektion); cur = sektion; }
      if (!zeile(x)) return { fehler: `Abschnitt «${x.key}» ohne Watt-Ziel (Zonenprofil) – nichts geraten` };
    }
    if (!n) return { fehler: "ohne Ablauf" };
    return { text: zeilen.join("\n"), schritte: n, dauer_s: sek };
  };
  /** Einträge für den Kalender von Intervals.icu (POST /api/v1/athlete/0/events/bulk?upsert=true): ein Workout je Einheit, gleiche Einheit = gleicher external_id (ersetzt statt doppelt);
   *  opt.ext = Kennung einer früheren Fassung desselben Tages, die diese ersetzt (zwift-ersetzt-1.0). Name wie in Garmin, ohne «IN · » (Silas 23.12.2026: es stand so im Titel der Fahrt auf Strava).
   *  zwift-export-2.0: `indoor: true` – Intervals.icu reicht nur Rolleneinheiten an Zwift weiter (Hinweis aus dem Intervals.icu-Forum, Feldname nicht aus der Dokumentation belegt; lehnt der Dienst das Feld ab, sendet die Seite ohne und sagt es). */
  V66.zwiftEintrag = function (e, ds, skalen, opt) {
    const t = V66.zwiftText(e, skalen, opt);
    if (t.fehler) return { fehler: t.fehler };
    return { eintrag: { category: "WORKOUT", start_date_local: ds + "T00:00:00", type: "Ride", indoor: true, name: V66.garminName(e),
      external_id: (opt && opt.ext) || "in-" + (e.uid || ds), description: t.text }, text: t.text, dauer_s: t.dauer_s, schritte: t.schritte, fassung: V66.fassung(V66.garminName(e) + "\n" + t.text) };
  };
  /** Einheit (V66.einheit/V64.einheit) → { workout (upload_workout), fassung, schritte, ohneZiel, offen } oder { fehler }.
   *  opt = { date, uid, schwimm(e) → SW.einheit(...) (nur Schwimmen; dieselbe Einheit wie auf der Einheit-Seite) }. */
  V66.garminWorkout = function (e, skalen, opt) {
    const o = opt || {}, grund = V66.garminGrund(e);
    if (grund) return { fehler: grund };
    if (e.art === "bibliothek") return { fehler: "Bibliothek: nur einplanen" };
    const uhr = V66.uhrVon(e), metrik = uhr ? "puls" : V66.metrikVon(e), sport = uhr ? uhr.sport : GSPORT[e.sport], SK = uhr ? "lauf" : e.sport, name = V66.garminName(e);      // SK: Pulszonen und Texte draussen wie beim Laufen
    const tag = (f) => ` [IN ${o.uid || e.uid || "-"} ${f}]`;
    if (e.sport === "schwimm") {
      let S = null; try { S = typeof o.schwimm === "function" ? o.schwimm(e) : null; } catch (err) { S = null; }
      if (!S) return { fehler: "Schwimm-Einheit nicht berechenbar" };
      const r = V66.garminSchwimm(S, metrik);
      if (r.fehler) return { fehler: r.fehler };
      if (r.schritte > V66.GARMIN_MAX_SCHRITTE) return { fehler: `zu viele Schritte (${r.schritte}, Garmin höchstens ${V66.GARMIN_MAX_SCHRITTE})` };
      const kern = { workoutName: name, sportType: sport, poolLength: r.pool, poolLengthUnit: METER, workoutSegments: [{ segmentOrder: 1, sportType: sport, workoutSteps: r.steps }] };
      const fassung = V66.fassung(JSON.stringify(kern));
      const ziel = r.css ? `Tempo-Ziele aus dem CSS-Test (${mmssG(r.css)}/100 m); die Uhr rechnet sie mit ihrer eigenen CSS.`
        : isNum(S.css_s) && metrik === "rpe" ? "Nach Anstrengung (RPE), wie gewählt." : "Noch ohne CSS-Test: nach Anstrengung (RPE).";
      const besch = [`Ironman Notebook · Mein Plan${o.date ? " · " + o.date : ""}.`, `${r.meter} m im ${r.pool}-m-Becken: ${r.aufbau}.`, ziel].join(" ").slice(0, 440) + tag(fassung);
      return { workout: Object.assign({ workoutName: name, description: besch }, kern), fassung, schritte: r.schritte, ohneZiel: 0, offen: false, css: !!r.css, meter: r.meter };
    }
    if (e.art === "test" && Array.isArray(e.stufen)) {                   // tests-automatisch-1.0: Stufentest mit seinen echten Stufen
      const t = V66.garminTest(e);
      if (t.schritte > V66.GARMIN_MAX_SCHRITTE) return { fehler: `zu viele Schritte (${t.schritte}, Garmin höchstens ${V66.GARMIN_MAX_SCHRITTE})` };
      const kern = { workoutName: name, sportType: sport, workoutSegments: [{ segmentOrder: 1, sportType: sport, workoutSteps: t.steps }] };
      const fassung = V66.fassung(JSON.stringify(kern));
      let notiz = [e.zweck || "", (e.ablauf || []).join("; ")].filter(Boolean).join(" ").slice(0, 400);
      if (!notiz) notiz = "Stufentest";
      return { workout: Object.assign({ workoutName: name, description: notiz.slice(0, 440) + tag(fassung) }, { sportType: sport, workoutSegments: kern.workoutSegments }), fassung, schritte: t.schritte, ohneZiel: 0, offen: false };
    }
    const folge = V66.rampenFolge(V66.garminFolge(e.teile));            // rampen-1.0: Einfahren und Ausfahren als Rampe
    let nr = 0, ohneZiel = 0, offen = false, n = 0;
    const flachN = folge.reduce((s, x) => s + (x.wdh ? x.teile.length : 1), 0);
    let pos = 0;
    const schritt = (x, typ) => {
      const ramp = x.ramp ? V66.garminRampe(x.ramp, SK, metrik, skalen) : null;                    // rampen-1.0: Bereich und Richtung im Text
      const ohne = x.key === "z1" || x.key === "pause" || x.key === "test" || x.key === "abc" || metrik === "rpe";
      let z = ramp ? ramp.ziel : ohne ? null : metrik === "puls" ? V66.garminPuls(x.key, SK, skalen) : V66.garminZiel(x.key, e.sport, skalen, e.klasse, x.kurz);
      if (!ramp && !z && x.key !== "z1" && x.key !== "pause" && x.key !== "abc" && metrik !== "rpe") ohneZiel++;
      if (z && z.offen) offen = true;
      let text = ramp ? ramp.text.slice(0, 100) : x.abcU ? V64.abcSchrittText(x.abcU) : x.key === "abc" ? V64.abcText(e.abc) : garminText(x.key, SK, skalen, metrik, e.klasse, x.kurz);   // lauf-abc-1.0: Übungen im Text, ohne Ziel; lauf-abc-uhr-1.0: ein Schritt je Übung
      const tf = x.tf && e.sport === "rad" && !ramp ? x.tf : null;                                       // trittfrequenz-1.0
      if (tf) text = `${text} · Trittfrequenz ${tf[0]}–${tf[1]}`.slice(0, 100);
      if (uhr && !ramp) { const q = trailSchritt(x.key, z, text, uhr); z = q.z; text = q.text.slice(0, 100); }
      const st = { type: "ExecutableStepDTO", stepOrder: ++nr, stepType: { stepTypeId: GTYP[typ], stepTypeKey: typ }, description: text,
        endCondition: { conditionTypeId: 2, conditionTypeKey: "time" }, endConditionValue: x.s };
      if (!z) st.targetType = KEIN_ZIEL;
      else if (z.art === "watt") Object.assign(st, { targetType: { workoutTargetTypeId: 6, workoutTargetTypeKey: "power.between" }, targetValueOne: z.lo, targetValueTwo: z.hi },
        tf ? { secondaryTargetType: { workoutTargetTypeId: 3, workoutTargetTypeKey: "cadence" }, secondaryTargetValueOne: tf[0], secondaryTargetValueTwo: tf[1] } : null);      // Nebenziel neben Watt wie in den enduco-Workouts; neben Puls nicht erprobt, dort nur im Text
      else if (z.art === "puls") Object.assign(st, { targetType: { workoutTargetTypeId: 4, workoutTargetTypeKey: "heart.rate.zone" }, targetValueOne: z.lo, targetValueTwo: z.hi });
      else Object.assign(st, { targetType: { workoutTargetTypeId: 6, workoutTargetTypeKey: "pace.zone" }, targetValueOne: z.lo, targetValueTwo: z.hi });
      n++;
      return st;
    };
    const typVon = (x, erste, letzte) => x.key === "pause" ? "recovery" : x.key === "abc" ? "warmup" : (x.key === "z1" || x.key === "z2") && erste && flachN > 1 ? "warmup"
      : x.key === "z1" && letzte && flachN > 1 ? "cooldown" : x.key === "z1" ? "recovery" : "interval";
    const abcSchritte = new Set();                                       // lauf-abc-uhr-1.0 (V9.32.0): das Lauf-ABC als ein Schritt je Übung (Name, Dosierung, Merksatz), die Zeit gleichmässig verteilt
    const steps = folge.flatMap((x) => {
      const A = !x.wdh && x.key === "abc" && isNum(x.s) && V64.LAUF_ABC ? V64.LAUF_ABC[e.abc] : null;
      if (A && A.uebungen.length) {
        const k = A.uebungen.length, je = Math.floor(x.s / k); pos++;
        return A.uebungen.map((u, i) => { const st = schritt(Object.assign({}, x, { s: i === k - 1 ? x.s - je * (k - 1) : je, abcU: u }), "warmup"); abcSchritte.add(st); return st; });
      }
      return [((x) => {
      if (!x.wdh) { const st = schritt(x, x.ramp === "ein" ? "warmup" : x.ramp === "aus" ? "cooldown" : typVon(x, pos === 0, pos === flachN - 1)); pos++; return st; }
      const g = { type: "RepeatGroupDTO", stepOrder: ++nr, stepType: { stepTypeId: 6, stepTypeKey: "repeat" }, numberOfIterations: x.wdh,
        endCondition: { conditionTypeId: 7, conditionTypeKey: "iterations" }, endConditionValue: x.wdh, smartRepeat: false, workoutSteps: [] };
      n++;
      g.workoutSteps = x.teile.map((y) => schritt(y, y.key === "pause" || y.key === "z1" ? "recovery" : "interval"));
      pos += x.teile.length;
      return g;
      })(x)];
    });
    if (n > V66.GARMIN_MAX_SCHRITTE) return { fehler: `zu viele Schritte (${n}, Garmin höchstens ${V66.GARMIN_MAX_SCHRITTE})` };
    const kern = { workoutName: name, sportType: sport, workoutSegments: [{ segmentOrder: 1, sportType: sport, workoutSteps: steps }] };
    const fassung = V66.fassung(JSON.stringify(kern));
    const ablauf = (e.ablauf || []).join("; ");
    const mt = metrik === "puls" ? "Ziele nach Puls." : metrik === "rpe" ? "Nach Anstrengung (RPE), ohne Ziele auf der Uhr." : "";
    // notiz-1.0 (V9.24.5): Notiz wie bei Enduco – zuerst der Zweck der Einheit, dann der Ablauf mit den Zielen (Watt, Puls oder Pace) je Schritt in einer Zeile;
    // zu lang: ganze Zeilen weglassen («…»). Die Fassung (Prüfsumme der Schritte) bleibt gleich, schon gesendete Einheiten gelten nicht als geändert.
    const dau = (s) => (s >= 120 ? `${Math.round(s / 60)} min` : `${s} s`);
    const zusatz = uhr ? [uhr.block, uhr.ab] : [];                                            // traillauf-uhr-1.0: in der Notiz steht der Rat einmal im Zweck, nicht in jeder Zeile
    const zeile = (st) => `${dau(st.endConditionValue)} ${zusatz.reduce((t, x) => t.replace(x, ""), st.description || "")}`.trim();
    const zeilen = [];
    let abcZeile = false;
    for (const st of steps) {
      if (abcSchritte.has(st)) {                                         // das Lauf-ABC steht in der Notiz als eine Zeile
        if (!abcZeile) { abcZeile = true; zeilen.push(`${dau(steps.filter((q) => abcSchritte.has(q)).reduce((u, q) => u + q.endConditionValue, 0))} ${V64.abcText(e.abc)}`); }
        continue;
      }
      if (st.workoutSteps) { zeilen.push(`${st.numberOfIterations}×`); for (const y of st.workoutSteps) zeilen.push(`  ${zeile(y)}`); } else zeilen.push(zeile(st));
    }
    let notiz = [mt, uhr ? (e.hart_draussen ? uhr.hart : uhr.ruhig) : e.zweck || ""].filter(Boolean).join(" ").slice(0, 300), abgeschnitten = false;
    if (!zeilen.length) notiz = [notiz, ablauf ? ablauf + "." : ""].filter(Boolean).join(" ");
    else {
      notiz += (notiz ? "\n" : "") + "Ablauf:";
      for (const l of zeilen) { if ((notiz + "\n" + l).length > 430) { abgeschnitten = true; break; } notiz += "\n" + l; }
      if (abgeschnitten) notiz += "\n…";
    }
    const besch = notiz.slice(0, 440) + tag(fassung);
    return { workout: Object.assign({ workoutName: name, description: besch }, { sportType: sport, workoutSegments: kern.workoutSegments }), fassung, schritte: n, ohneZiel, offen };
  };
  /* ----- Enduco-Vorlagen (V9.39.0, enduco-vorlagen-1.0) ----- */
  V66.VERSIONS.vorlagen = "enduco-vorlagen-1.0";
  V66.VERSIONS.nachholen = "nachholen-eigen-1.0";   // V9.89.0: ein Ersatz, den der Coach einsetzt (z. B. ausgefallene Einheit nachholen), überlebt das Neuberechnen
  const BIB_TYP = { warmup: 1, cooldown: 2, interval: 3, recovery: 4, rest: 5, other: 7 };
  const BIB_ENDE = { time: 2, distance: 3, "fixed.rest": 8 };
  const BIB_STIL = { free: FREE, backstroke: { strokeTypeId: 2, strokeTypeKey: "backstroke" }, breaststroke: { strokeTypeId: 3, strokeTypeKey: "breaststroke" } };
  const BIB_PUNKT = (x) => (isNum(x) ? Math.round(x * 10000) / 10000 : null);
  /** Zone aus der Skala der Seite zu einem Zielbereich: der ganze Bereich liegt in der Zone (3 % Spielraum), sonst null (kein Raten).
   *  sport rad: Watt; lauf: Tempo in m/s (die Skala steht in s/km, «von» = langsamer Rand); art «puls»: bpm. skalen = Skalen der Seite (rad_w, lauf_pace, rad_hf, lauf_hf). */
  V66.zoneVon = function (sport, art, lo, hi, skalen) {
    if (!isNum(lo) || !isNum(hi) || !skalen) return null;
    const puls = art === "puls", pace = !puls && sport === "lauf";
    const L = puls ? skalen[sport === "rad" ? "rad_hf" : "lauf_hf"] : sport === "rad" ? skalen.rad_w : skalen.lauf_pace;
    if (!Array.isArray(L) || (pace && !(lo > 0 && hi > 0))) return null;
    const tol = 0.03 * Math.abs((lo + hi) / 2);
    const z = L.filter((x) => x && /^Z\d$/.test(x.z)).find((x) => {
      let a, b;
      if (pace) { a = isNum(x.von) && x.von > 0 ? 1000 / x.von : 0; b = isNum(x.bis) && x.bis > 0 ? 1000 / x.bis : Infinity; }
      else { a = isNum(x.von) ? x.von : -Infinity; b = isNum(x.bis) ? x.bis : Infinity; }
      return Math.min(lo, hi) >= Math.min(a, b) - tol && Math.max(lo, hi) <= Math.max(a, b) + tol;
    });
    return z ? z.z : null;
  };
  /** Gespeicherte Schritte eines Enduco-Workouts (bib-1.1, vereinfachte Form von get_workout_by_id) → Garmin-Workout zum Hochladen.
   *  e: { titel, sport, steps, pool_m } (Eintrag von V65.eintraege). Ziele werden zu den Zielen, die die Seite selbst sendet (Watt = power.between,
   *  Tempo = pace.zone in m/s, Puls in bpm); Kadenz (Rad) und CSS-Abstand, Stil, Hilfsmittel, Pausen und Texte der Schritte wie in Enduco.
   *  Der Text des Workouts ist eigen. → { workout, fassung, schritte } oder { fehler }. opt: { date, uid }. */
  V66.garminAusBibliothek = function (e, opt) {
    const o = opt || {}, sport = e && e.sport;
    if (!e || !GSPORT[sport]) return { fehler: "nur Rad, Laufen und Schwimmen" };
    if (!Array.isArray(e.steps) || !e.steps.length) return { fehler: "ohne gespeicherte Schritte" };
    const schwimm = sport === "schwimm";
    if (schwimm && e.pool_m !== 25 && e.pool_m !== 50) return { fehler: "Schwimmen ohne bekannte Bahnlänge" };
    let nr = 0, n = 0, fehler = null;
    const fehl = (t) => { if (!fehler) fehler = t; return null; };
    const ziel = (s) => {
      if (!s.target_type) return null;
      const a = BIB_PUNKT(s.target_value_low), b = BIB_PUNKT(s.target_value_high);
      if (!isNum(a) || !isNum(b)) return fehl("Ziel ohne Werte");
      const lo = Math.min(a, b), hi = Math.max(a, b);
      if (s.target_type === "heart.rate.zone") return lo >= 40 && hi <= 230 ? { t: { workoutTargetTypeId: 4, workoutTargetTypeKey: "heart.rate.zone" }, lo: Math.round(lo), hi: Math.round(hi) } : fehl("Puls-Ziel ohne bpm");
      if (s.target_type === "power.zone" && sport === "rad") return { t: { workoutTargetTypeId: 6, workoutTargetTypeKey: "power.between" }, lo: Math.round(lo), hi: Math.round(hi) };
      if (s.target_type === "speed.zone" && sport === "lauf") return { t: { workoutTargetTypeId: 6, workoutTargetTypeKey: "pace.zone" }, lo: r4(lo), hi: r4(hi) };
      return fehl(`Ziel «${s.target_type}» nicht unterstützt`);
    };
    const schritt = (s, inGruppe) => {
      if (!s || typeof s !== "object") return fehl("Schritt ungültig");
      n++;
      if (s.type === "repeat") {
        const k = isNum(s.repeat_count) ? s.repeat_count : s.end_condition_value;
        if (k === 1 && Array.isArray(s.steps)) { n--; return s.steps.map((y) => schritt(y, inGruppe)).flat(); }       // Enduco schickt manchmal «1×»: das ist nur der Inhalt, ohne Gruppe
        if (inGruppe) return fehl("Wiederholung in einer Wiederholung");
        const g = { type: "RepeatGroupDTO", stepOrder: ++nr, stepType: { stepTypeId: 6, stepTypeKey: "repeat" }, numberOfIterations: k,
          endCondition: { conditionTypeId: 7, conditionTypeKey: "iterations" }, endConditionValue: k, smartRepeat: false, workoutSteps: [] };
        if (schwimm) g.skipLastRestStep = false;
        if (!Number.isInteger(k) || k < 2 || k > 50 || !Array.isArray(s.steps) || !s.steps.length || s.steps.length > 8) return fehl("Wiederholung ungültig");
        g.workoutSteps = s.steps.map((y) => schritt(y, true)).flat();
        return g;
      }
      const typ = BIB_TYP[s.type], ende = BIB_ENDE[s.end_condition];
      if (!typ) return fehl(`Schrittart «${s.type}» nicht unterstützt`);
      if (!ende) return fehl(`Abschluss «${s.end_condition}» nicht unterstützt`);
      if (!isNum(s.end_condition_value) || s.end_condition_value <= 0) return fehl("Schritt ohne Dauer oder Strecke");
      const st = { type: "ExecutableStepDTO", stepOrder: ++nr, stepType: { stepTypeId: typ, stepTypeKey: s.type }, description: String(s.description || "").slice(0, 100),
        endCondition: { conditionTypeId: ende, conditionTypeKey: s.end_condition }, endConditionValue: s.end_condition_value };
      if (s.end_condition === "distance") st.preferredEndConditionUnit = METER;
      const z = ziel(s);
      if (z) Object.assign(st, { targetType: z.t, targetValueOne: z.lo, targetValueTwo: z.hi }); else st.targetType = KEIN_ZIEL;
      if (s.secondary_target_type === "cadence" && sport === "rad") {
        const a = BIB_PUNKT(s.secondary_target_value_low), b = BIB_PUNKT(s.secondary_target_value_high);
        if (isNum(a) && isNum(b)) Object.assign(st, { secondaryTargetType: { workoutTargetTypeId: 3, workoutTargetTypeKey: "cadence" }, secondaryTargetValueOne: Math.min(a, b), secondaryTargetValueTwo: Math.max(a, b) });
      } else if (s.secondary_target_type === "swim.css.offset" && schwimm) {
        const a = BIB_PUNKT(s.secondary_target_value_low);
        if (isNum(a)) Object.assign(st, { secondaryTargetType: { workoutTargetTypeId: 17, workoutTargetTypeKey: "swim.css.offset" }, secondaryTargetValueOne: a });
      } else if (s.secondary_target_type) fehl(`Nebenziel «${s.secondary_target_type}» nicht unterstützt`);
      if (schwimm && s.end_condition !== "fixed.rest") {
        st.strokeType = BIB_STIL[s.stroke_type || "free"] || fehl(`Stil «${s.stroke_type}» nicht unterstützt`);
        const g = s.equipment_type && s.equipment_type !== "none" ? Object.values(V66.GARMIN_GERAET).find((x) => x.key === s.equipment_type) : null;
        if (s.equipment_type && s.equipment_type !== "none" && !g) fehl(`Hilfsmittel «${s.equipment_type}» nicht unterstützt`);
        if (g) st.equipmentType = { equipmentTypeId: g.id, equipmentTypeKey: g.key };
      }
      return st;
    };
    const steps = e.steps.map((s) => schritt(s, false)).flat();
    if (fehler) return { fehler };
    if (n > V66.GARMIN_MAX_SCHRITTE) return { fehler: `zu viele Schritte (${n}, Garmin höchstens ${V66.GARMIN_MAX_SCHRITTE})` };
    const name = V66.garminName({ titel: e.titel });
    const kern = Object.assign({ workoutName: name, sportType: GSPORT[sport] }, schwimm ? { poolLength: e.pool_m, poolLengthUnit: METER } : {},
      { workoutSegments: [{ segmentOrder: 1, sportType: GSPORT[sport], workoutSteps: steps }] });
    const fassung = V66.fassung(JSON.stringify(kern));
    const besch = `Ironman Notebook · Mein Plan${o.date ? " · " + o.date : ""}. Vorlage aus der Enduco-Bibliothek: Aufbau und Ziele wie dort.`.slice(0, 300) + ` [IN ${o.uid || "-"} ${fassung}]`;
    return { workout: Object.assign({ workoutName: name, description: besch }, kern), fassung, schritte: n };
  };
  /** Auftrag «An Garmin senden» für einen Tag (Eingabe garmin_senden): modus «senden» (nächstes Nacht-Update), «auto» (am Vortag ab 23 Uhr)
   *  oder «aus». einheiten = Einheiten von Mein Plan an diesem Tag (mit uid). → Eintrag mit Momentaufnahme je Einheit.
   *  opt.teil (V7.3): nur eine Auswahl der Einheiten des Tages; was danach in Garmin ist, sind genau die Einheiten des Auftrags.
   *  opt.schwimm(e) (1.1): Schwimm-Einheit wie auf der Einheit-Seite. */
  V66.garminAuftrag = function (date, einheiten, skalen, modus, jetzt, opt) {
    const E = [], ohne = [], sw = opt && opt.schwimm, lo = opt && typeof opt.ampel === "function" ? opt.ampel : null;
    const zwiftFuer = opt && typeof opt.zwift === "function" ? opt.zwift : null;
    // V7.4 ampel-plan-1.0 (Entscheid A7): zu jeder Einheit mit harten, mittleren oder langen Abschnitten auch die lockere Fassung (V74.locker);
    // damit ersetzt das Morgen-Update bei «vorsichtig» das harte Workout des Tages (tools/garmin_senden.py ampel)
    const locker = (e) => {
      let a = null; try { a = lo ? lo(e) : null; } catch (err) { a = null; }
      if (!a) return {};
      const g = V66.garminWorkout(a, skalen, { date, uid: e.uid, schwimm: sw });
      return g.fehler ? {} : { ampel: { titel: a.titel, fassung: g.fassung, workout: g.workout } };
    };
    // V9.39.0 enduco-vorlagen-1.0: ist das Enduco-Workout in Garmin nicht mehr da, lädt das Nacht-Update stattdessen diese Kopie aus den gespeicherten Schritten hoch
    const bibFuer = opt && typeof opt.bibliothek === "function" ? opt.bibliothek : null;
    const ersatz = (e) => {
      let b = null; try { b = bibFuer ? bibFuer(e) : null; } catch (err) { b = null; }
      const g = b ? V66.garminAusBibliothek(b, { date, uid: e.uid }) : null;
      return g && !g.fehler ? { ersatz: { fassung: g.fassung, workout: g.workout } } : {};
    };
    for (const e of einheiten || []) {
      if (e.art === "bibliothek") { if (isNum(e.wid)) E.push(Object.assign({ uid: e.uid, quelle: "bibliothek", titel: e.titel, sport: e.sport, wid: e.wid, fassung: "bib-" + e.wid }, ersatz(e), locker(e))); else ohne.push({ uid: e.uid, titel: e.titel, grund: "Workout fehlt" }); continue; }
      const g = V66.garminWorkout(e, skalen, { date, uid: e.uid, schwimm: sw });
      if (g.fehler) { ohne.push({ uid: e.uid, titel: e.titel, grund: g.fehler }); continue; }
      // V9.26.0 zwift-nacht-1.0: Rad-Einheiten tragen den fertigen Eintrag für Intervals.icu (und damit Zwift) mit; das Nacht-Update sendet ihn (tools/zwift_senden.py)
      let zw = null; try { zw = zwiftFuer ? zwiftFuer(e) : null; } catch (err) { zw = null; }
      E.push(Object.assign({ uid: e.uid, quelle: e.quelle || "vorschlag", titel: e.titel, sport: e.sport, fassung: g.fassung, workout: g.workout, ohneZiel: g.ohneZiel || 0, offen: !!g.offen }, zw && zw.eintrag ? { zwift: { eintrag: zw.eintrag, fassung: zw.fassung } } : {}, locker(e)));
    }
    const out = { id: "gs-" + date, date, modus, erstellt: jetzt, v: V66.VERSIONS.garmin, einheiten: modus === "aus" ? [] : E, ohne: modus === "aus" ? [] : ohne };
    // V7.3: «Export» einer einzelnen Einheit – der Auftrag enthält nur die gewählten Einheiten (diese und die schon in Garmin); beim Nachführen
    // nach einer Änderung bleibt die Auswahl (ohne «teil»: alle Einheiten des Tages wie bisher)
    if (opt && opt.teil) out.teil = true;
    return out;
  };
  /** Eintrag im Garmin-Kalender (planned), den Silas selbst gesendet hat: Kennung «[IN uid Fassung]» in der Beschreibung, gespeicherte Workout-ID, Altlast Name «IN · » oder eine eingeplante Bibliotheks-Einheit mit Vermerk
   *  (nicht schon vorher von Enduco eingeplant). Solche Einträge sind nie Enduco (vergleich-1.4, bib-1.1). */
  V66.eigenGarmin = function (p, gesendet) {
    if (!p) return false;
    if (V64.istEigen(p.title || p.titel)) return true;                                             // Altlast «IN · »
    if (V64.istEigenText(p.desc_voll) || V64.istEigenText(p.desc)) return true;                    // V9.38.0: Kennung in der Beschreibung
    if ([p.desc_voll, p.desc].some((x) => /^(Warmup|Hauptteil|Intervalle \d+x)\s+- \d/.test(String(x || "")))) return true;      // zwift-ersetzt-1.0: Zwift-Text der Seite, von Intervals.icu nach Garmin weitergegeben
    if (isNum(+p.wid) && (gesendet || []).some((g) => g && !g.entfernt && (g.quelle !== "bibliothek" || g.ersatz) && +g.workout_id === +p.wid)) return true;   // gespeicherte Workout-ID
    return (gesendet || []).some((g) => g && g.quelle === "bibliothek" && !g.vorhanden && !g.entfernt && g.date === p.date && isNum(+p.wid) && +g.wid === +p.wid);
  };
  /** Stand einer Einheit in Garmin: «gesendet» (gleiche Fassung), «geaendert» (andere Fassung gesendet), «wartet» (Auftrag offen), null.
   *  opt.schwimm(e) wie bei garminAuftrag (gleiche Fassung nur mit derselben Schwimm-Einheit). */
  V66.garminStand = function (e, date, skalen, gesendet, auftrag, opt) {
    const g = (gesendet || []).find((x) => x && x.uid === e.uid && x.date === date && !x.entfernt);
    const f = e.art === "bibliothek" ? "bib-" + e.wid : (V66.garminWorkout(e, skalen, { date, uid: e.uid, schwimm: opt && opt.schwimm }).fassung || null);
    if (g) return g.fassung === f ? "gesendet" : "geaendert";
    if (auftrag && auftrag.status === "offen" && auftrag.modus !== "aus" && (auftrag.einheiten || []).some((x) => x.uid === e.uid)) return "wartet";
    return null;
  };
  return V66;
});
