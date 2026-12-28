/* V8.3 «Täglicher Coach» (Masterprompt V8, Abschnitte 2, 9, 10; Etappe V8.3, von Silas am 18.11.2026 freigegeben) – Rechenlogik ohne DOM (tagescoach-1.0).
   Der Coach prüft heute und die nächsten Tage, sobald die Seite neue Daten hat (Morgenwerte, Check-in, neue Einheit, geänderte Verfügbarkeit), und
   schlägt Änderungen an Mein Plan vor – jede mit Grund, Annehmen und Ablehnen. Er ändert nie selbst etwas; angenommene Änderungen gehen über
   V66.aendern in Mein Plan und lassen sich zurückholen. Vier Prüfungen (eigene Festlegungen, Wissen Kapitel «coach»):
   - morgen: ein einzelner Morgen deutlich daneben (HRV und Ruhepuls gegen die 7 Tage davor, gemessen an deiner täglichen Schwankung), solange die
     Ampel noch nicht «vorsichtig» zeigt → harte Einheit heute oder morgen tauschen oder locker.
   - last: gestern (oder heute schon eingespielt) deutlich härter als geplant → die harte Einheit am Tag danach tauschen oder locker
     (zwei harte Tage an Land hintereinander vermeiden, wie verfuegbarkeit-1.2).
   - zeit: an einem Tag weniger Zeit als geplant → Kurzfassung derselben Sportart statt Verschieben (keine zwei langen Einheiten an einem Tag).
   - nachholen: eine von der Ampel gelockerte Schlüsseleinheit (V74, ampel-plan-1.2) nur als Vorschlag für einen passenden Tag derselben Woche.
   Nie: gesperrte Tage und Einheiten, Tests, Rennen, der Schwimmkurs, vergangene Tage; nie härter oder länger als Mein Plan an diesem Tag vorsah.
   tagescoach-1.1 (V8.4, Silas am 18.11.2026: «lange Einheiten, wenn die Verfügbarkeit reicht – mit der Laufentwicklung aufpassen», «eine Verletzung, die die
   Laufkilometer bremst», «Folgewochen dürfen angepasst werden»):
   - ausgefallen: eine Schlüsseleinheit von gestern ohne Aktivität derselben Sportart → an einem der nächsten Tage an Stelle einer lockeren nachholen
     (auch in der nächsten Woche).
   - umfang: fehlen in der laufenden Woche bisher mindestens 20 min einer Sportart gegenüber Mein Plan → eine kommende lockere oder lange Einheit derselben
     Sportart verlängern, höchstens um das Fehlende, die Hälfte ihrer Dauer, die Zeit laut Verfügbarkeit, die längste Einheit der Phase und beim Laufen die
     Aufbau-Grenze (10 % über dem längsten Lauf der 30 Tage) – die Woche wird nie länger als Mein Plan.
   - schmerz: Schmerzen an Beinen oder Füssen im Check-in von heute → Laufkilometer bremsen (leicht: Läufe der nächsten 3 Tage locker und 30 % kürzer;
     deutlich: Läufe heute und morgen weglassen oder locker Rad statt Laufen; an 3 der letzten 5 Tage: die ganze Woche, mit dem Rat zur Abklärung).
   - Tauschen geht seither auch in die nächste Woche (entfernen und hinzufügen statt verschieben).
   tagescoach-1.2 (V9.99.27, Silas am 11.12.2026: «was passiert, wenn ich überziehe oder an einem trainingsfreien Tag trainiere?»):
   - ueberschuss: hat eine Sportart in der laufenden Woche bisher mindestens 45 min (und 25 %) mehr als Mein Plan – auch durch Training an einem freien Tag –,
     schlägt der Coach vor, die längste kommende lockere oder lange Einheit derselben Sportart zu kürzen: um etwa die Hälfte des Mehr, höchstens 30 % der Einheit,
     nie unter 45 min. Harte Einheiten bleiben; angenommene Kürzungen zählen mit, damit nicht jeden Tag eine weitere kommt. */
(function (root, factory) {
  const node = typeof module === "object" && module.exports;
  const V83 = factory(node ? require("./v64.js") : root && root.V64, node ? require("./v66.js") : root && root.V66, node ? require("./v74.js") : root && root.V74, node ? require("./tagesform.js") : root && root.TF, node ? require("./formkurve.js") : root && root.FK);
  if (node) module.exports = V83;
  if (root) root.V83 = V83;
})(typeof window !== "undefined" ? window : null, function (V64, V66, V74, TF, FK) {
  "use strict";
  const ZEIT = typeof module === "object" && module.exports ? require("./zeit.js") : window.ZEIT;   // V9.29.0 zeitformat-1.0
  const V83 = { VERSIONS: { coach: "tagescoach-1.3", auto: "coach-auto-1.2", abbruch: "abbruch-1.0", krank: "kein-aufholen-krank-1.0", rueckkehr: "rueckkehr-coach-1.0", pause: "pause-kein-aufholen-1.0", andere: "andere-last-1.0", wechsel: "intensitaet-aendern-1.0", gross: "gross-kein-aufholen-1.0", touren: "touren-bilanz-1.0", tourAus: "tour-ausgefallen-1.0", ungeplant: "ungeplant-lang-1.0", nachBelastung: "nach-belastung-1.0", bilanzLast: "bilanz-last-1.0", nebenLang: "hart-nicht-neben-lang-1.0" } };   // V9.89.0: abbruch-1.0 (zu kurz gemachte harte Einheit gilt als ausgefallen), kein-aufholen-krank-1.0 (nach Krankheitszeichen kein Nachholen und keine Umfang-Erhöhung)   // coach-auto-1.0 (V9.75.0): ausgefallene Einheit nachholen, Zeit, Umfang und Nachholen nach der Ampel nimmt die Seite selbst an
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const ISO = /^\d{4}-\d{2}-\d{2}$/;
  const add = (iso, n) => new Date(Date.parse(iso + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
  const montag = (iso) => add(iso, -((new Date(iso + "T12:00:00Z").getUTCDay() + 6) % 7));
  const mittel = (L) => (L.length ? L.reduce((s, x) => s + x, 0) / L.length : null);
  const sd = (L) => { if (L.length < 2) return null; const m = mittel(L); return Math.sqrt(L.reduce((s, x) => s + (x - m) ** 2, 0) / (L.length - 1)); };
  const WT = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
  V83.wt = (iso) => WT[(new Date(iso + "T12:00:00Z").getUTCDay() + 6) % 7];
  const zahl = (x, n) => String(Math.round(x * 10 ** (n || 0)) / 10 ** (n || 0)).replace(".", ",");
  const vz = (x, n) => (x > 0 ? "+" : x < 0 ? "−" : "±") + zahl(Math.abs(x), n);
  const dauerT = (m) => ZEIT.min(Math.round(m));

  /* ---------------- Festlegungen (eigene, tagescoach-1.0) ---------------- */
  // Einzelner Morgen deutlich daneben: HRV mindestens 10 % bzw. zweimal die tägliche Schwankung tiefer UND Ruhepuls mindestens 5 Schläge bzw. zweimal
  // die Schwankung höher als im Schnitt der 7 Tage davor – oder eines davon allein stark (HRV 20 % bzw. dreimal, Ruhepuls 8 Schläge bzw. dreimal).
  V83.EINZEL = { hrv: 10, rhr: 5, faktor: 2, hrv_stark: 20, rhr_stark: 8, stark: 3 };
  // Deutlich härter als geplant: Last mindestens 1,3 × geplant und 15 mehr (wie last-abweichung-1.0) oder hart nach Puls, wo locker geplant war;
  // ohne Pulsverteilung zählt eine Last ab 75 pro Stunde (Intensität um 0,87 der Schwelle) als hart.
  V83.LAST = { faktor: 1.3, min: 15, hart_tl_h: 75, hart_min: 30 };
  V83.KURZ_MIN = 20;                                                     // kürzer als 20 min wird keine Kurzfassung vorgeschlagen
  // V9.2 grenzen-1.0: Vorschläge des Coaches halten die Zeit eines Tages hart ein (keine Toleranz mehr). Die 5 min gelten nur noch beim Bewerten
  // bestehender Pläne (Anlass «zeit»: ein Tag gilt erst ab 5 min über seiner Zeit als knapp) – so meldet der Coach keine Kleinigkeiten aus Rundungen
  // oder deinen eigenen Einheiten; was die Seite selbst setzt, liegt nie darüber (Entscheid in docs/anleitung/plan.md).
  V83.TOLERANZ = 5;
  const LOCKER = { rad: "rad_locker", lauf: "lauf_locker", schwimm: "schwimm_locker" };
  V83.LOCKER = LOCKER;
  /** V9.75.0 coach-auto-1.0: diese Vorschläge nahm die Seite selbst an (Option 0); alle anderen blieben eine Frage (Schmerzen, Tagesform).
   *  V9.99.18 coach-auto-1.2 (Silas 10.12.2026, «Coach-Vorschläge: immer fragen»): die Liste ist leer – jeder Vorschlag erscheint als Frage, nichts wird still angenommen.
   *  Das überholt seine Aussage vom 6.12. («ich brauche keine Mitteilung … ich vertraue dir»). Wieder still: Einträge in die Liste setzen (frühere Liste: ausgefallen, nachholen, zeit, umfang, morgen, last). */
  V83.AUTO = [];
  const ANLASS = ["schmerz", "morgen", "last", "gang", "ausgefallen", "zeit", "nachholen", "umfang", "ueberschuss"];
  V83.ANLASS = ANLASS;
  const ARTEN = ["tauschen", "locker", "kurz", "nachholen", "verlaengern", "weglassen", "rad", "z1", "kuerzen"];
  // tagescoach-1.1 (eigene Festlegungen): Umfang nachholen ab 20 fehlenden Minuten, mindestens 15 und höchstens die Hälfte der Einheit mehr;
  // Schmerzen an diesen Orten bremsen das Laufen (leicht: 70 % der Dauer, 3 Tage; deutlich: 2 Tage ohne Laufen; anhaltend = 3 der letzten 5 Check-ins)
  V83.UMFANG = { min_defizit: 20, min_plus: 15, max_anteil: 0.5 };
  /** V9.99.112 pause-kein-aufholen-1.0 (Silas am 17.12.2026: «was passiert, wenn ich heute nicht trainiere?»): an so vielen geplanten Trainingstagen in Folge ohne jede Aktivität (und ohne Status, Urlaub oder Lager)
   *  holt der Coach nichts nach und verlängert nichts – der Grund ist unbekannt (krank, verletzt, keine Zeit), und Aufholen nach einer Pause ist der häufigste Fehler. Er sagt es und nennt die zwei Wege. */
  V83.PAUSE = { min_tage: 2 };
  // V9.99.27 ueberschuss-1.0 (eigene Festlegung): ab 45 min und 25 % mehr als Mein Plan in der Woche bisher (ohne Plan der Sportart: ab 45 min) → die längste kommende
  // lockere oder lange Einheit derselben Sportart um etwa die Hälfte des Mehr kürzen, höchstens 30 % der Einheit (mindestens 15 min), nie unter 45 min.
  // Nur die Spitze kappen: bereits geleisteter lockerer Umfang bleibt Training, aber die Müdigkeit läuft mit; die harten Einheiten bleiben der Reiz.
  V83.UEBERSCHUSS = { min_plus: 45, faktor: 1.25, anteil: 0.5, max_anteil: 0.3, min_minus: 15, min_rest: 45 };
  // V9.89.0 abgebrochen-1.0 (Silas 7.12.2026: «wenn ein Training nicht richtig ausgeführt wird, muss der Plan intuitiv planen»): eine harte Einheit zählt auch dann als
  // ausgefallen, wenn nur ein Bruchteil gemacht wurde – weniger als 60 % der geplanten Dauer UND (bei bekannter geplanter Last) weniger als 40 % der Last,
  // ohne bekannte Last weniger als 50 % der Dauer. Bewusst streng: ein zu lockerer oder verkürzter, aber echter Versuch ist kein Ausfall (das Nachholen ersetzt eine
  // lockere Einheit durch eine harte, ein Fehlalarm würde die Woche härter machen); die Zonen allein (Pulsverteilung) reichen dafür nicht.
  V83.ABBRUCH = { dauer: 0.6, dauer_ohne_last: 0.5, last: 0.4, min_dauer: 20 };
  /** V9.92.0 leichter-1.0 (eigene Festlegung): harte Rad- oder Laufeinheit, ganz gemacht (Dauer mindestens 60 %), aber mit höchstens 65 % der geplanten Last und mindestens 15 weniger. */
  V83.LEICHT = { dauer: 0.6, last: 0.65, min: 15 };
  /** V9.99.122 andere-last-1.0 (Plan-Prüfung 21.12.2026, 3.6: eine ungeplante Skitour von 4–5 h änderte am Folgetag nichts): Skitour, Ski, Wandern und andere Sportarten ausser Schwimmen und Kraft zählen nach Last –
   *  ab Last 120 (etwa 90 min hartes Rad) oder ab 3 h Dauer mit Last ab 80. Mit geplanter Einheit derselben Sportart gilt wie an Land: 1,3 × geplant und mindestens 15 mehr. Der Coach bietet dann für den Tag danach
   *  «locker?» oder «verschieben» an (nie still). */
  V83.ANDERE = { sport: ["ski", "wandern", "andere"], last: 120, dauer_s: 10800, last_lang: 80 };
  V83.WORT_ANDERE = { ski: "Skitour", wandern: "Wanderung", andere: "Einheit" };
  /** touren-bilanz-1.0 (V9.99.144, Szenarien 23.12.2026: nach 4 h Skitour statt 45 min Rad wollte der Coach die lange Ausfahrt noch verlängern): Touren zählen in der Wochenbilanz des Coaches wie im Plan –
   *  Skitour und Wandern zum Rad, Langlauf zuerst zum fehlenden Laufen, der Rest zum Rad (langlauf-lauf-1.0); ein Traillauf ist ein Lauf. Skifahren auf der Piste und «Gehen» zählen nicht.
   *  Minuten über dem Geplanten zählen nach ihrer Last: ab TL 50 pro Stunde ganz, darunter anteilig, mindestens zur Hälfte. */
  V83.TOUR = { tl_h: 50, mind: 0.5, lang_anteil: { skitour: 0.75, wandern: 0.75, langlauf: 0.5, trail: 1, rad: 1, lauf: 1 }, genug: 0.9, locker: { rad: 90, lauf: 45 }, rad_ab: 60 };
  /** Art einer absolvierten Aktivität → «langlauf» | «skitour» | «wandern» | «piste» | null. */
  V83.tourArt = (a) => FK.tourArt(a);                                                // touren-zaehlen-1.0: eine Stelle (js/formkurve.js)
  /** bilanz-last-1.0 (V9.99.145, Silas 23.12.2026: «es muss irgendwo einen Trainingsscore geben und anhand dessen muss auch beurteilt werden»): Massstab der Wochenbilanz ist die Trainingslast (TL) – geplant wie im
   *  Kalender, gemacht aus Puls bzw. Leistung der Aktivität. TL_MIN = TL je Minute einer lockeren Einheit, damit aus fehlender oder zusätzlicher Last Minuten werden; TL_SPORT nur, wo eine Last fehlt. Eigene Festlegungen. */
  V83.TL_MIN = 0.8;
  V83.TL_SPORT = { rad: 0.8, lauf: 0.95, schwimm: 0.65 };
  const TOUR_NACH = { skitour: ["r", "Skitour"], wandern: ["r", "Wanderung"], langlauf: ["m", "Langlauf"], piste: ["m", "Skitag"] };
  /** tage = [{ date, plan: [Einheiten], ist: [{ sport, typ, min, tss }] }] (Montag bis gestern) → { plan, ist: { rad, lauf, schwimm }, lang: { rad, lauf } = { min, wort, date } der längsten Einheit über dem Plan,
   *  tl: { plan, ist (Summen), je: { plan, ist } je Sportart wie oben } }. opt.tl(e) = geplante TL einer Einheit (sonst geschätzt). Krafttraining zählt auf keiner Seite. */
  V83.bilanz = function (tage, opt) {
    const TP = {}, TI = {}, TLL = { plan: 0, ist: 0 }, tlE = (e, sp) => { let x = null; try { x = opt && opt.tl ? opt.tl(e) : null; } catch (err) { x = null; } return isNum(x) ? x : (e.dauer || 0) * (sp ? V83.TL_SPORT[sp] : (FK.TOUR.tl_h[FK.tourArt(e)] || FK.TOUR.rad_tl_h) / 60); };
    const plan = {}, ist = {}, lang = {}, LL = { plan: 0, ist: 0 }, dazu = (o, k, m) => { if (m > 0) o[k] = (o[k] || 0) + m; };
    const merke = (sp, art, min, a, date, geplant) => { const m = min * (V83.TOUR.lang_anteil[art] || 1); if (min > geplant + 30 && (!lang[sp] || m > lang[sp].min)) lang[sp] = { min: m, art, dauer: min, date }; };
    for (const t of tage || []) {
      const P = { rad: 0, lauf: 0, schwimm: 0, tour: 0, langlauf: 0 };
      for (const e of t.plan || []) if (e && isNum(e.dauer)) { if (e.art === "draussen" && e.sport !== "lauf") { const l = e.draussen === "langlauf" || e.id === "langlauf"; P[l ? "langlauf" : "tour"] += e.dauer; if (l) TLL.plan += tlE(e); else dazu(TP, "rad", tlE(e)); } else if (["rad", "lauf", "schwimm"].includes(e.sport)) { P[e.sport] += e.dauer; dazu(TP, e.sport, tlE(e, e.sport)); } }
      for (const k of ["rad", "lauf", "schwimm"]) dazu(plan, k, P[k]);
      dazu(plan, "rad", P.tour); LL.plan += P.langlauf;
      let offen = { tour: P.tour, langlauf: P.langlauf };
      for (const a of t.ist || []) {
        const art = V83.tourArt(a), min = isNum(a.min) ? a.min : 0;
        if (art === "piste") continue;
        if (!art) { if (["rad", "lauf", "schwimm"].includes(a.sport)) { dazu(ist, a.sport, min); dazu(TI, a.sport, isNum(a.tss) ? a.tss : min * V83.TL_SPORT[a.sport]); if (a.sport !== "schwimm") merke(a.sport, /trail/i.test(a.typ || "") ? "trail" : a.sport, min, a, t.date, P[a.sport]); } continue; }
        const k = art === "langlauf" ? "langlauf" : "tour", wie = Math.min(min, offen[k]), mehr = min - wie, tlh = isNum(a.tss) && min > 0 ? a.tss / (min / 60) : null;
        offen[k] -= wie; if (k === "langlauf") TLL.ist += FK.tourLast(Object.assign({}, a, { mv: min * 60 })); else dazu(TI, "rad", FK.tourLast(Object.assign({}, a, { mv: min * 60 })));
        const m = wie + mehr * (tlh == null ? 1 : Math.max(V83.TOUR.mind, Math.min(1, tlh / V83.TOUR.tl_h)));
        if (k === "langlauf") LL.ist += m; else dazu(ist, "rad", m);
        merke("rad", art, min, a, t.date, wie);
      }
    }
    const d = LL.ist - LL.plan;                                                   // Langlauf: mehr als geplant füllt zuerst fehlendes Laufen, der Rest zählt zum Rad; weniger fehlt beim Rad
    if (d > 0) { const l = Math.min(d, Math.max(0, (plan.lauf || 0) - (ist.lauf || 0))); dazu(ist, "lauf", l); dazu(ist, "rad", d - l); } else if (d < 0) dazu(plan, "rad", -d);
    const dT = TLL.ist - TLL.plan; dazu(TP, "rad", TLL.plan); dazu(TI, "rad", TLL.plan);          // dieselbe Regel für die Last
    if (dT > 0) { const l = Math.min(dT, Math.max(0, (TP.lauf || 0) - (TI.lauf || 0))); dazu(TI, "lauf", l); dazu(TI, "rad", dT - l); } else if (dT < 0) TI.rad = (TI.rad || 0) + dT;
    const s3 = (o) => Math.round((o.rad || 0) + (o.lauf || 0) + (o.schwimm || 0)), tl = { plan: s3(TP), ist: s3(TI), je: { plan: TP, ist: TI } };
    for (const o of [plan, ist, TP, TI]) for (const k of Object.keys(o)) o[k] = Math.round(o[k]);
    return { plan, ist, lang, tl };
  };
  V83.SCHMERZ = { orte: ["Fuss", "Achilles/Wade", "Schienbein", "Knie", "Hüfte/Leiste", "Oberschenkel"], leicht: 0.7, tage_leicht: 3, tage_deutlich: 2, anhaltend: 3, fenster: 5 };
  V83.ARTEN = ARTEN;
  const AKTIONEN = ["verschieben", "ersetzen", "dauer", "entfernen", "hinzufuegen"];

  /* ---------------- Einheiten ---------------- */
  const land = (e) => !!e && (e.sport === "rad" || e.sport === "lauf");
  const istTest = (e) => !!e && (e.art === "test" || !!e.test);
  const fest = (e) => !!e && (e.gesperrt || istTest(e) || e.art === "kurs" || e.id === "schwimm_kurs" || e.art === "draussen" || e.id === "aktivierung" || !!e.kraft_plan);
  /** Harte Einheit für den Coach: Schlüsseleinheit oder hartes Workout aus der Bibliothek (wie V74.nachholbar), eigene Einheit mit harten Minuten. */
  V83.hart = (e) => !!e && !istTest(e) && (V74.nachholbar(e) || (e.art === "eigen" && !!e.minuten && e.minuten.hart > 0));
  /** Gespeicherte Form einer Einheit (für V66.aendern «ersetzen» und das Zurückholen). */
  V83.spec = function (e) {
    if (!e) return null;
    if (e.spec) return Object.assign({}, e.spec, { uid: e.uid });
    if (e.quelle === "bibliothek") return { uid: e.uid, quelle: "bibliothek", wid: e.wid, sport: e.sport, titel: e.titel, dauer: e.dauer };
    const s = { uid: e.uid, vorlage: e.vorlage || e.id, dauer: e.dauer, quelle: e.quelle || "vorschlag" };
    // V9.99.146: der gezeigte Wert kann knapp unter der Mindestdauer der Vorlage liegen (Schwimmen: 29 min aus den Metern statt 30) – für den Rückweg zählt die gültige Dauer
    if (s.quelle === "eigen") { const B = V66.bereich(s.vorlage); if (B && isNum(s.dauer)) s.dauer = Math.min(B.max, Math.max(B.min, s.dauer)); }
    for (const k of ["uhrzeit", "metrik", "pool", "ein_min"]) if (e[k] != null && e[k] !== false) s[k] = e[k];
    if (e.pausen != null && e.pausen !== 50) s.pausen = e.pausen;
    if (e.drinnen_fest) s.drinnen = !!e.drinnen;
    if (e.fatmax === true) s.fatmax = true;                               // V9.52.0: Merkmale der Rad-Grundlage bleiben beim Zurückholen erhalten (FatMax, oberes Z1)
    if (e.z1 === true) s.z1 = true;
    return s;
  };
  /** Neue Einheit derselben Sportart an Stelle von e (gleiche Kennung, Uhrzeit, Metrik, drinnen, Bahnlänge) als gespeicherte Form. */
  function neueSpec(e, vorlage, dauer) {
    const s = { uid: e.uid, vorlage, dauer, quelle: "eigen" };
    for (const k of ["uhrzeit", "metrik", "pool"]) if (e[k] != null && e[k] !== false) s[k] = e[k];
    if (e.drinnen_fest) s.drinnen = !!e.drinnen;
    return s;
  }
  const t0ctx = (t) => ({ phase: t && t.phase, css_s: null });
  const r5 = (m) => Math.floor(m / 5) * 5;
  const summe = (L) => (L || []).reduce((s, e) => s + (isNum(e.dauer) ? e.dauer : 0), 0);
  const kurzE = (e) => ({ titel: e.titel, dauer: e.dauer, sport: e.sport });

  /* ---------------- Morgen: ein einzelner Morgen deutlich daneben ---------------- */
  /** HRV und Ruhepuls von heute gegen den Schnitt der 7 Tage davor (mindestens 4 Werte); tägliche Schwankung = halbe Standardabweichung derselben
   *  Abweichung in den 60 Tagen davor (mindestens 20; wie beim kleinsten bedeutsamen Unterschied der HRV). → { status «auffaellig»|«normal»|«fehlt»,
   *  hrv: { wert, schnitt, abw (%), swc }, rhr: { … abw (bpm) }, gruende: [] } */
  V83.morgen = function (days, heute) {
    const by = new Map();
    for (const d of days || []) if (d && d.date) by.set(d.date, d);
    const t = by.get(heute), out = { v: V83.VERSIONS.coach, status: "fehlt", hrv: null, rhr: null, gruende: [] };
    const ok = (x, k) => !!x && isNum(x[k]) && (k === "hrv" ? x[k] > 0 : x[k] > 20);
    if (!t || !(ok(t, "hrv") || ok(t, "rhr"))) return out;
    out.status = "normal";
    const schnitt = (k, d) => { const L = []; for (let i = 1; i <= 7; i++) { const x = by.get(add(d, -i)); if (ok(x, k)) L.push(x[k]); } return L.length >= 4 ? mittel(L) : null; };
    const mark = (k, rel) => {
      if (!ok(t, k)) return null;
      const b = schnitt(k, heute); if (b == null) return null;
      const dev = [];
      for (let i = 1; i <= 60; i++) { const d = add(heute, -i), x = by.get(d); if (!ok(x, k)) continue; const bb = schnitt(k, d); if (bb != null) dev.push(rel ? (x[k] / bb - 1) * 100 : x[k] - bb); }
      const s = dev.length >= 20 ? sd(dev) : null;
      return { wert: t[k], schnitt: Math.round(b * 10) / 10, abw: rel ? (t[k] / b - 1) * 100 : t[k] - b, swc: s != null ? 0.5 * s : null };
    };
    const H = (out.hrv = mark("hrv", true)), R = (out.rhr = mark("rhr", false)), E = V83.EINZEL;
    const grenze = (x, min, f) => Math.max(min, x && isNum(x.swc) ? f * x.swc : 0);
    const hAb = !!H && H.abw <= -grenze(H, E.hrv, E.faktor), rAuf = !!R && R.abw >= grenze(R, E.rhr, E.faktor);
    const hStark = !!H && H.abw <= -grenze(H, E.hrv_stark, E.stark), rStark = !!R && R.abw >= grenze(R, E.rhr_stark, E.stark);
    if ((hAb && rAuf) || hStark || rStark) {
      out.status = "auffaellig";
      const sw = (x, u, n) => (x && isNum(x.swc) ? `, deine tägliche Schwankung ±${zahl(x.swc, n)} ${u}` : "");
      if (hAb || hStark) out.gruende.push(`HRV heute ${vz(H.abw, 0)} % gegenüber den 7 Tagen davor${sw(H, "%", 0)}`);
      if (rAuf || rStark) out.gruende.push(`Ruhepuls heute ${vz(R.abw, 0)} bpm gegenüber den 7 Tagen davor${sw(R, "bpm", 1)}`);
    }
    return out;
  };

  /* ---------------- Ausgefallen oder abgebrochen ---------------- */
  /** Eine geplante harte Einheit U und die Aktivitäten ihrer Sportart am selben Tag: war es nur ein Bruchteil? a = { min, tss } (Summe der Aktivitäten dieser Sportart),
   *  tl = geplante Last der Einheit (oder null). */
  V83.abgebrochen = function (U, a, tl) {
    if (!U || !a || !isNum(U.dauer) || U.dauer < V83.ABBRUCH.min_dauer || !isNum(a.min)) return false;
    const L = V83.ABBRUCH;
    if (isNum(tl) && tl > 0 && isNum(a.tss)) return a.min < L.dauer * U.dauer && a.tss < L.last * tl;
    return a.min < L.dauer_ohne_last * U.dauer;
  };
  /** Welche harten Einheiten eines Tages gelten als ausgefallen? g = { einheiten, erledigt: [Sportart je Aktivität], erledigtDetail: [{ sport, min, tss }], tl: { uid: Last } }.
   *  Je Aktivität zählt eine Einheit derselben Sportart als gemacht (wie bisher, auch lockere); gemacht, aber nur ein Bruchteil (V83.abgebrochen) → trotzdem ausgefallen.
   *  → [{ U, abgebrochen, min, plan }] */
  V83.ausgefallen = function (g) {
    const out = [];
    if (!g || g.rennen) return out;
    const frei = (g.erledigt || []).map((sp, i) => ({ sp, a: ((g.erledigtDetail || [])[i]) || null }));
    const gleiche = (sp) => (g.einheiten || []).filter((e) => e.sport === sp && !fest(e) && ["rad", "lauf", "schwimm"].includes(e.sport)).length;
    const summe = (sp) => (g.erledigtDetail || []).filter((x) => x && x.sport === sp).reduce((s, x) => ({ min: s.min + (isNum(x.min) ? x.min : 0), tss: s.tss + (isNum(x.tss) ? x.tss : 0) }), { min: 0, tss: 0 });
    for (const U of g.einheiten || []) {
      if (!["rad", "lauf", "schwimm"].includes(U.sport) || fest(U)) continue;
      const k = frei.findIndex((x) => x.sp === U.sport);
      if (k >= 0) {
        const m = frei.splice(k, 1)[0];
        if (V83.hart(U) && m.a) {
          const a = gleiche(U.sport) === 1 ? summe(U.sport) : { min: m.a.min, tss: m.a.tss };     // eine Einheit dieser Sportart: alles, was an dem Tag dafür gemacht wurde (auch zwei Teile)
          if (V83.abgebrochen(U, a, g.tl ? g.tl[U.uid] : null)) out.push({ U, abgebrochen: true, min: Math.round(a.min), plan: U.dauer });
        }
        continue;
      }
      if (!V83.hart(U)) continue;
      out.push({ U, abgebrochen: false });
    }
    return out;
  };

  /** Welche harten Einheiten eines Tages waren deutlich leichter als geplant? Nach der Last, nicht nach Zonen. g wie bei V83.ausgefallen. → [{ U, tl, tss }] */
  V83.leichter = function (g) {
    const out = [];
    if (!g || g.rennen || !g.tl) return out;
    const L = V83.LEICHT, A = (g.erledigtDetail || []).filter(Boolean);
    for (const sp of ["rad", "lauf"]) {
      const U = (g.einheiten || []).filter((e) => e.sport === sp && !fest(e)), M = A.filter((x) => x.sport === sp);
      const H = U.filter((e) => V83.hart(e));
      if (H.length !== 1 || U.length !== 1 || !M.length || M.some((x) => !isNum(x.min) || !isNum(x.tss))) continue;   // nur eindeutig: eine Einheit dieser Sportart, Last bekannt
      const e = H[0], tl = g.tl[e.uid], min = M.reduce((x, y) => x + y.min, 0), tss = M.reduce((x, y) => x + y.tss, 0);
      if (!isNum(tl) || tl <= 0 || !isNum(e.dauer) || e.dauer < V83.ABBRUCH.min_dauer || min < L.dauer * e.dauer) continue;
      if (tss <= L.last * tl && tl - tss >= L.min) out.push({ U: e, tl: Math.round(tl), tss: Math.round(tss) });
    }
    return out;
  };

  /* ---------------- Aktivitäten: härter als geplant ---------------- */
  /** Eine absolvierte Rad- oder Laufeinheit gegen ihre geplante: a = { date, sport, tss, dur_s, hart (nach Puls, oder null), plan: { stufe, tl, titel } | null }.
   *  → { urteil «haerter»|«wie geplant», faktor, grund } */
  V83.haerter = function (a) {
    if (a && !land(a) && V83.ANDERE.sport.includes(a.sport)) return V83.andere(a);
    if (!a || !land(a)) return { urteil: "wie geplant" };
    const h = (isNum(a.dur_s) ? a.dur_s : 0) / 3600, tlh = h > 0 && isNum(a.tss) ? a.tss / h : null, L = V83.LAST;
    const hartPuls = a.hart === true || (a.hart == null && isNum(tlh) && tlh >= L.hart_tl_h && h * 60 >= L.hart_min);
    const p = a.plan || null, f = p && isNum(p.tl) && p.tl > 0 && isNum(a.tss) ? a.tss / p.tl : null;
    const mehr = f != null && f >= L.faktor && a.tss - p.tl >= L.min;
    const geplantHart = !!p && p.stufe === "hart";
    if (mehr) return { urteil: "haerter", faktor: Math.round(f * 10) / 10, grund: `«${p.titel || "Einheit"}» mit Last ≈ ${zahl(f, 1)} × geplant gefahren` };
    if (hartPuls && !geplantHart) return { urteil: "haerter", faktor: f != null ? Math.round(f * 10) / 10 : null,
      grund: p ? `«${p.titel || "Einheit"}» hart statt ${p.stufe === "mittel" ? "mittel" : "locker"} gefahren` : "eine harte Einheit ohne Plan" };
    // ungeplant-lang-1.0 (V9.99.144, Szenarien 23.12.2026: nach einem ungeplanten Traillauf von 3 h blieb VO2max am nächsten Tag ohne Frage stehen): Laufen ab 2 h, sonst ab denselben Grenzen wie andere-last-1.0
    const A = V83.ANDERE, s = isNum(a.dur_s) ? a.dur_s : 0, trail = /trail/i.test(a.typ || ""), wort = a.sport === "lauf" ? (trail ? "Traillauf" : "Lauf") : "Ausfahrt";
    if (!p && ((a.sport === "lauf" && s >= 7200) || (isNum(a.tss) && (a.tss >= A.last || (s >= A.dauer_s && a.tss >= A.last_lang)))))
      return { urteil: "haerter", faktor: null, lang: true, nach: a.sport === "lauf" ? `einem langen ${wort}` : "einer langen Ausfahrt", grund: `${wort} ${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")} h${isNum(a.tss) ? ` mit Last ≈ ${Math.round(a.tss)}` : ""} (nicht geplant)` };
    return { urteil: "wie geplant", faktor: f != null ? Math.round(f * 10) / 10 : null };
  };

  /** andere-last-1.0: eine Einheit ohne Rad, Laufen, Schwimmen und Kraft (Skitour, Wandern, Langlauf …) nach ihrer Last. → { urteil «haerter»|«wie geplant», faktor, grund, nach } */
  V83.andere = function (a) {
    const K = V83.ANDERE, TN = TOUR_NACH[V83.tourArt(a)], wort = TN ? TN[1] : V83.WORT_ANDERE[a && a.sport] || "Einheit", nach = `${TN && TN[0] === "m" ? "einem" : "einer"} ${a && isNum(a.dur_s) && a.dur_s >= 7200 ? "langen" : "harten"} ${wort}`;
    if (!a || !K.sport.includes(a.sport) || !isNum(a.tss)) return { urteil: "wie geplant" };
    const s = isNum(a.dur_s) ? a.dur_s : 0, p = a.plan || null, L = V83.LAST;
    const zeit = s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.round((s % 3600) / 60)).padStart(2, "0")} h` : `${Math.round(s / 60)} min`;
    if (p && isNum(p.tl) && p.tl > 0) {
      const f = a.tss / p.tl;
      if (f >= L.faktor && a.tss - p.tl >= L.min) return { urteil: "haerter", faktor: Math.round(f * 10) / 10, nach, grund: `«${p.titel || wort}» (${zeit}) mit Last ≈ ${Math.round(a.tss)} gemacht, geplant ≈ ${Math.round(p.tl)}` };
      return { urteil: "wie geplant", faktor: Math.round(f * 10) / 10 };
    }
    if (a.tss >= K.last || (s >= K.dauer_s && a.tss >= K.last_lang))
      return { urteil: "haerter", faktor: null, nach, grund: `${wort} ${zeit} mit Last ≈ ${Math.round(a.tss)}${p ? "" : " (nicht geplant)"}` };
    return { urteil: "wie geplant", faktor: null };
  };

  /* ---------------- Optionen ---------------- */
  /** Tausch der harten Einheit U (Tag i) mit der lockeren derselben Sportart an einem späteren Tag j der Woche: dort keine harte Einheit an Land
   *  daneben, kein Test, kein Rennen, kein Krafttraining am Vortag (Rad, Laufen), keine Aktivität draussen, genug Zeit an beiden Tagen. → Option oder null */
  /** Einheit U von Tag t auf Tag z: in derselben Woche verschieben, sonst entfernen und dort hinzufügen (gleiche Kennung, tagescoach-1.1). */
  function bewegen(t, z, U) {
    if (t.mo === z.mo) return { hin: [{ art: "verschieben", date: t.date, uid: U.uid, nach: z.date }], rueck: [{ art: "verschieben", date: z.date, uid: U.uid, nach: t.date }] };
    const sp = V83.spec(imPlan(t, U));
    return { hin: [{ art: "entfernen", date: t.date, uid: U.uid }, { art: "hinzufuegen", date: z.date, uid: U.uid, einheit: sp }],
      rueck: [{ art: "entfernen", date: z.date, uid: U.uid }, { art: "hinzufuegen", date: t.date, uid: U.uid, einheit: sp }] };
  }
  /** Gleiche Sportart hart innert zwei Tagen um Tag j (ohne die Einheit selbst) – über die Wochengrenze gezählt. */
  const hartNahe = (T, j, U, ohne) => [j - 2, j - 1, j + 1, j + 2].some((k) => { const y = T[k]; return !!y && y.einheiten.some((x) => x !== U && x !== ohne && x.sport === U.sport && V83.hart(x)); });
  /** Lockere Einheit derselben Sportart in einer Form der Grundlage (nie eine lange Einheit): mit ihr darf eine harte Einheit den Tag tauschen. Seit der Grundlage-Rotation (V9.99.118) steht im Plan oft
   *  eine andere Form als «Grundlage»; vorher fand der Coach dann keinen Tauschpartner (V9.99.130). */
  /** V9.99.146 hart-nicht-neben-lang-1.0: eine harte Einheit an Land kommt nie auf den Tag des langen Laufs oder der langen Ausfahrt (wie im Wochenplan, hartlang-nie-1.0) – der Coach schlug vorher «VO2max» am Samstag neben 3h 25m Rad vor */
  const nebenLang = (z, X, U) => land(U) && z.einheiten.some((x) => x !== X && x.art === "lang" && land(x));
  const leicht = (x, sport) => x.sport === sport && V66.grundForm(x.id);
  function tauschen(T, i, U, heute) {
    const t = T[i];
    for (let j = i + 1; j < T.length; j++) {
      const z = T[j]; if (!z || z.date <= heute) continue;
      if (z.mo !== t.mo && (z.schonung || hartNahe(T, j, U, null))) continue;                      // nächste Woche: nicht in eine Erholungs-, Taper- oder Rennwoche, keine harte derselben Sportart daneben
      if (z.gesperrt || z.rennen || z.vorbei || z.einheiten.some(istTest) || z.einheiten.some((x) => x.art === "draussen")) continue;
      const n = T[j + 1], v = T[j - 1];
      if (n && (n.rennen || n.einheiten.some(istTest))) continue;                                   // nicht am Tag vor einem Test oder Rennen
      // kraft-last-1.0: 48 h «Beine belastet» – Folgetag und übernächster Tag (ausser die Kraft lag vor 12:00; Oberkörper allein nur der Folgetag)
      const kraftBeine = (y, tage) => !!y && y.einheiten.some((x) => x.sport === "kraft" && (tage === 1 || ((typeof FK === "undefined" || !FK || !FK.kraftStunden || FK.kraftStunden(x) >= 48) && !(x.uhrzeit && x.uhrzeit < "12:00"))));
      if (land(U) && (kraftBeine(v, 1) || kraftBeine(T[j - 2], 2))) continue;                           // nicht in den 48 h nach dem Krafttraining
      const X = z.einheiten.find((x) => leicht(x, U.sport) && !x.gesperrt && x.quelle !== "bibliothek" && !x.ampel);
      if (!X) continue;
      if (z.einheiten.some((x) => x !== X && V83.hart(x) && (x.sport === U.sport || (land(x) && land(U))))) continue;
      if (nebenLang(z, X, U)) continue;                                                                 // hart-nicht-neben-lang-1.0
      // nach dem Tausch: an den Nachbartagen von j keine harte Einheit an Land (Tag i hat dann die lockere Einheit)
      const nachbarHart = [j - 1, j + 1].some((k) => { const y = T[k]; return !!y && y.einheiten.some((x) => x !== U && land(U) && ((V83.hart(x) && land(x)) || (k < j ? V66.draussenBindet(x) : V66.draussenVortag(x)))); });      // V9.99.129: auch neben einer langen oder harten Aktivität draussen nichts Hartes
      if (nachbarHart) continue;
      const vj = z.verf, vi = t.verf;
      if (vj && Array.isArray(vj.sport) && !vj.sport.includes(U.sport)) continue;
      if (vj && isNum(vj.min) && summe(z.einheiten) - X.dauer + U.dauer > vj.min) continue;                 // grenzen-1.0: hart, ohne Toleranz
      if (vi && isNum(vi.min) && summe(t.einheiten) - U.dauer + X.dauer > vi.min) continue;
      const a = bewegen(t, z, U), b = bewegen(z, t, X), naechste = z.mo !== t.mo ? " (nächste Woche)" : "";
      return { art: "tauschen", titel: `«${U.titel}» auf ${V83.wt(z.date)}${naechste} – dafür «${X.titel}» (${dauerT(X.dauer)}) ${t.date === heute ? "heute" : "am " + V83.wt(t.date)}`,
        aktionen: a.hin.concat(b.hin), rueck: a.rueck.concat(b.rueck),
        markiert: [{ date: z.date, uid: U.uid, vorher: `vom ${V83.wt(t.date)}` }, { date: t.date, uid: X.uid, vorher: `vom ${V83.wt(z.date)}` }] };
    }
    return null;
  }
  /**
   * V9.99.130 intensitaet-aendern-1.0 (Silas 20.12.2026: «Intensität einer heutigen Einheit ändern», die Woche soll reagieren): was sich in der Woche mitändert, wenn du der Einheit uid am Tag i die
   * Intensität von `neu` (gebaute Einheit) gibst. Eigene Festlegungen, Reihenfolge:
   *  1. locker → hart: die nächste harte Einheit derselben Sportart (ab heute, nur Vorschlag der Seite) tauscht die Intensität – die Zahl der harten Einheiten bleibt. Keine da: nur ein Hinweis.
   *     War die Einheit selbst aus einem solchen Tausch hart und wird wieder locker, geht der Tausch zurück.
   *  2. Neben einer harten Einheit an Land bleibt nichts Hartes an Land (selber Tag, Tag davor und danach): Tausch mit einem späteren Tag (wie der Coach), sonst locker.
   *  3. Was du gesetzt oder gesperrt hast, Tests, Kurs, Rennen und Vergangenes bleiben; dafür steht ein Hinweis.
   * Nachgeholt oder ergänzt wird nichts. T = Tage (einheiten = Mein Plan). → { aktionen (für V66.aendern, die erste ist dein Wechsel), zeilen, hinweise }
   */
  V83.wechsel = function (T, i, uid, neu, heute) {
    const out = { aktionen: [], zeilen: [], hinweise: [] }, S = T.map((z) => Object.assign({}, z, { einheiten: (z.einheiten || []).slice(), plan: (z.einheiten || []).slice() }));
    const t = S[i], U = t && t.einheiten.find((x) => x.uid === uid); if (!U || !neu) return out;
    const setz = (z, x, n) => { for (const L of [z.einheiten, z.plan]) { const k = L.indexOf(x); if (k >= 0) L[k] = n; } };
    const bau = (x, vorlage, dauer, z) => { const s = { uid: x.uid, vorlage, dauer, quelle: "eigen" }; if (V66.einheitPruefen(s)) return null; const e = V66.einheit(s, (z && z.ctx) || {}); return e ? Object.assign(e, { spec: s, uid: x.uid }) : null; };
    const gebunden = (x) => fest(x) || x.quelle === "eigen" || x.quelle === "bibliothek" || (x.spec && V66.istAnker(x.spec));
    const frei = (z) => z.mo === t.mo && z.date >= heute && !z.gesperrt && !z.rennen && !z.vorbei;
    const hartWoche = (L) => L.filter((z) => z.mo === t.mo).reduce((n, z) => n + z.einheiten.filter(V83.hart).length, 0);
    const Z = [], zeile = (z, n, x) => Z.push([z.date, `${V83.wt(z.date)}: «${n.titel}» statt «${x.titel}»`]);
    const wechseln = (z, x, n) => { out.aktionen.push({ art: "wechseln", hand: true, date: z.date, uid: x.uid, einheit: { vorlage: n.id, dauer: n.dauer } }); setz(z, x, n); };
    const vorher = hartWoche(S), warHart = V83.hart(U), wirdHart = V83.hart(neu);
    wechseln(t, U, Object.assign({}, neu, { uid: U.uid, quelle: "eigen" }));
    const N = t.einheiten.find((x) => x.uid === uid), nah = (a, b) => Math.abs(a - i) - Math.abs(b - i) || b - a;      // die nächste zuerst, bei gleichem Abstand die spätere
    if (wirdHart && !warHart) {
      const K = [];
      S.forEach((z, j) => { if (frei(z)) for (const x of z.einheiten) if (x !== N && x.sport === U.sport && V83.hart(x) && !gebunden(x)) K.push({ z, j, x }); });
      K.sort((a, b) => nah(a.j, b.j));
      if (K.length) {
        const { z, x } = K[0], B = V66.bereich(U.vorlage || U.id), geht = B && !B.fest && V66.grundForm(U.vorlage || U.id) && x.dauer >= B.min && x.dauer <= B.max;
        const L = V66.bereich(LOCKER[U.sport]), n = (geht ? bau(x, U.vorlage || U.id, x.dauer, z) : null) || bau(x, LOCKER[U.sport], Math.min(L.max, Math.max(L.min, x.dauer)), z);
        if (n) { zeile(z, n, x); wechseln(z, x, n); }
      }
    } else if (warHart && !wirdHart && U.spec && U.spec.statt && !V83.hart(bau(U, U.spec.statt, (V66.bereich(U.spec.statt) || {}).std, t))) {
      // dein früherer Tausch zurück: die Einheit, die dafür locker wurde, bekommt ihre harte Vorlage wieder – ausser daneben steht inzwischen etwas Hartes an Land
      const K = [];
      S.forEach((z, j) => { if (frei(z)) for (const x of z.einheiten) if (x !== N && x.sport === U.sport && !V83.hart(x) && !x.gesperrt && x.spec && x.spec.quelle === "eigen" && x.spec.statt) {
        const B = V66.bereich(x.spec.statt), n = B && !B.fest ? bau(x, x.spec.statt, Math.min(B.max, Math.max(B.min, x.dauer)), z) : null;
        const eng = land(x) && [j - 1, j, j + 1].some((k) => S[k] && S[k].einheiten.some((y) => y !== x && ((V83.hart(y) && land(y)) || (k > j ? V66.draussenVortag(y) : V66.draussenBindet(y)) || istTest(y))));
        if (n && V83.hart(n) && !eng) K.push({ z, j, x, n });
      } });
      K.sort((a, b) => nah(a.j, b.j));
      if (K.length) { zeile(K[0].z, K[0].n, K[0].x); wechseln(K[0].z, K[0].x, K[0].n); }
    }
    if (wirdHart && land(N)) {
      for (const j of [i, i + 1, i - 1]) {
        const z = S[j]; if (!z) continue;
        for (const x of z.einheiten.slice()) {
          if (x === N || !V83.hart(x) || !land(x)) continue;
          if (!frei(z) || gebunden(x)) {
            if (z.mo !== t.mo && z.date > t.date) continue;                                     // der Montag danach: die Folgewoche richtet sich selbst nach dem Sonntag
            if (!warHart) out.hinweise.push(z.date === t.date ? `«${x.titel}» am selben Tag ist auch hart` : `Zwei harte Tage hintereinander: am ${V83.wt(z.date)} «${x.titel}»`);
            continue;
          }
          const o = tauschen(S, j, x, heute), ziel = o && o.aktionen.length === 2 && o.aktionen.every((a) => a.art === "verschieben") ? S.find((y) => y.date === o.aktionen[0].nach) : null;
          const X = ziel ? ziel.einheiten.find((y) => y.uid === o.aktionen[1].uid) : null;
          if (X && !gebunden(X)) {
            Z.push([z.date, `${V83.wt(z.date)}: «${X.titel}», dafür «${x.titel}» am ${V83.wt(ziel.date)}`]);
            for (const a of o.aktionen) out.aktionen.push(Object.assign({ hand: true }, a));
            for (const [y, weg, dazu] of [[z, x, X], [ziel, X, x]]) for (const L of [y.einheiten, y.plan]) { const k = L.indexOf(weg); if (k >= 0) L[k] = dazu; }
          } else {
            const L = V66.bereich(LOCKER[x.sport]), n = bau(x, LOCKER[x.sport], Math.min(L.max, Math.max(L.min, x.dauer)), z);
            if (n) { zeile(z, n, x); wechseln(z, x, n); }
          }
        }
      }
      for (const j of [i - 1, i + 1]) if (S[j] && S[j].einheiten.some(j > i ? V66.draussenVortag : V66.draussenBindet)) out.hinweise.push(`Am ${V83.wt(S[j].date)} ist eine lange oder harte Aktivität draussen – daneben besser nichts Hartes`);
      if (S[i - 1] && S[i - 1].einheiten.some((x) => x.sport === "kraft")) out.hinweise.push("Am Tag davor ist Krafttraining – die Beine sind dann noch belastet");
    }
    if (wirdHart) {
      if (S[i + 1] && S[i + 1].rennen) out.hinweise.push("Am Tag danach ist ein Rennen – besser locker bleiben");
      if (land(N)) for (const j of [i, i + 1]) if (S[j] && S[j].einheiten.some((x) => x !== N && istTest(x) && land(x))) out.hinweise.push(`Am ${V83.wt(S[j].date)} steht ein Test – hart davor macht das Ergebnis ungenau`);
      if (t.schonung && !warHart) out.hinweise.push(t.erholung ? "Erholungswoche: hart ist hier eigentlich nicht vorgesehen" : "Erholungs- oder Rennwoche: hart ist hier eigentlich nicht vorgesehen");
      if (t.ampel && t.date === heute) out.hinweise.push("Die Ampel rät heute zu locker");
    }
    out.zeilen = Z.sort((a, b) => a[0].localeCompare(b[0])).map((x) => x[1]);
    const nachher = hartWoche(S);
    if (nachher > vorher) out.hinweise.push(vorher ? `Damit sind es ${nachher} harte Einheiten in dieser Woche, vorher ${vorher}` : "Damit ist es die erste harte Einheit dieser Woche");
    if (warHart && !wirdHart && nachher < vorher) out.hinweise.push("Die harte Einheit fehlt damit diese Woche; die Seite holt sie nicht nach");
    if (U.art === "lang" && N.art !== "lang") out.hinweise.push(`Die lange ${U.sport === "rad" ? "Ausfahrt" : "Einheit"} fehlt damit diese Woche`);
    return out;
  };
  /** Einheit so, wie Mein Plan sie vorsieht (ohne Ampel-Schicht; gleiche Kennung). */
  const imPlan = (t, e) => ((t && t.plan) || []).find((x) => x.uid === e.uid) || e;
  /** Lockere Fassung der Einheit U (V74.locker: gleiche Sportart, nie länger, keine harten und mittleren Abschnitte). → Option oder null */
  function locker(t, U0, ctx) {
    const U = imPlan(t, U0), n = V74.locker(U, ctx || {}); if (!n) return null;
    const s = neueSpec(U, n.id, n.dauer);
    if (V66.einheitPruefen(s)) return null;
    return { art: "locker", titel: `«${n.titel.replace(/ \(Ampel\)$/, "")}» ${dauerT(n.dauer)} statt «${U.titel}»`,
      aktionen: [{ art: "ersetzen", date: t.date, uid: U.uid, einheit: s }], rueck: [{ art: "ersetzen", date: t.date, uid: U.uid, einheit: V83.spec(U) }],
      markiert: [{ date: t.date, uid: U.uid, vorher: `statt «${U.titel}»` }] };
  }
  /** Kurzfassung eines Tages mit zu wenig Zeit: die längste bewegliche Einheit einer erlaubten Sportart bleibt (gekürzt bzw. locker derselben Sportart),
   *  die übrigen beweglichen fallen weg. Gesperrte Einheiten, Tests, Kurs, Kraft und Aktivitäten draussen bleiben und zählen zur Zeit. → Option oder null */
  function kurz(t) {
    const v = t.verf; if (!v || !isNum(v.min)) return null;
    const E = (t.plan && t.plan.length ? t.plan : t.einheiten), fix = E.filter(fest), frei = E.filter((e) => !fest(e) && isNum(e.dauer));
    if (!frei.length) return null;
    const T0 = v.min - summe(fix), ok = (e) => !Array.isArray(v.sport) || v.sport.includes(e.sport);
    if (T0 < V83.KURZ_MIN && fix.length) return null;                     // die festen Einheiten (Kraft, Test, Kurs, gesperrt) füllen die Zeit schon: nur Hinweis
    const M = frei.filter((e) => LOCKER[e.sport] && ok(e)).sort((a, b) => b.dauer - a.dauer)[0];
    const akt = [], rueck = [], mark = [];
    let neu = null, titel;
    if (M && T0 >= V83.KURZ_MIN) {
      const d = Math.min(M.dauer, r5(T0)), B = M.quelle === "bibliothek" ? null : V66.bereich(M.vorlage || M.id);
      if (d < M.dauer) {
        if (B && !B.fest && d >= B.min && !(V83.hart(M) && d < B.std * 0.6)) {
          akt.push({ art: "dauer", date: t.date, uid: M.uid, dauer: d }); neu = { titel: M.titel, dauer: d };
        } else {
          const BL = V66.bereich(LOCKER[M.sport]);
          if (!BL || d < BL.min) return null;
          const s = neueSpec(M, LOCKER[M.sport], d);
          if (V66.einheitPruefen(s)) return null;
          akt.push({ art: "ersetzen", date: t.date, uid: M.uid, einheit: s });
          neu = { titel: (V66.einheit(s, {}) || { titel: "locker" }).titel, dauer: d };
        }
        rueck.push({ art: "ersetzen", date: t.date, uid: M.uid, einheit: V83.spec(M) });
        mark.push({ date: t.date, uid: M.uid, vorher: `statt «${M.titel}» ${dauerT(M.dauer)}` });
      } else neu = { titel: M.titel, dauer: M.dauer };
    }
    for (const e of frei) {
      if (M && neu && e === M) continue;
      akt.push({ art: "entfernen", date: t.date, uid: e.uid });
      rueck.push({ art: "hinzufuegen", date: t.date, uid: e.uid, einheit: V83.spec(e) });
    }
    if (!akt.length) return null;
    const weg = frei.filter((e) => !(M && neu && e === M)).map((e) => `«${e.titel}»`);
    titel = neu ? `«${neu.titel}» ${dauerT(neu.dauer)}${M && neu.dauer < M.dauer ? ` statt «${M.titel}» ${dauerT(M.dauer)}` : ""}${weg.length ? `, ohne ${weg.join(", ")}` : ""}`
      : `${V83.wt(t.date)} frei statt ${weg.join(", ")}`;
    return { art: "kurz", titel, aktionen: akt, rueck, markiert: mark };
  }

  /* ---------------- tagescoach-1.1: nachholen, verlängern, Schmerzen ---------------- */
  /** Ausgefallene Schlüsseleinheit U (gestern) an einem der nächsten Tage an Stelle einer lockeren derselben Sportart (auch nächste Woche): wie beim Tauschen
   *  keine harte Einheit an Land daneben, nicht vor Test oder Rennen, nicht in den 48 h nach dem Krafttraining, keine harte derselben Sportart innert 2 Tagen, Zeit laut
   *  Verfügbarkeit. → Option oder null */
  function nachholen(T, U0, tU, heute) {
    const U = imPlan(tU, U0);
    for (let j = 0; j < T.length; j++) {
      const z = T[j]; if (!z || z.date < heute || z.gesperrt || z.rennen || z.vorbei) continue;
      if (z.mo !== tU.mo && z.schonung) continue;                                                     // nicht in eine Erholungs-, Taper- oder Rennwoche nachholen
      if (z.date === heute && (z.erledigt || []).includes(U.sport)) continue;
      if (z.einheiten.some(istTest) || z.einheiten.some((x) => x.art === "draussen")) continue;
      const n = T[j + 1], v = T[j - 1];
      if (n && (n.rennen || n.einheiten.some(istTest))) continue;
      if (land(U) && v && v.einheiten.some((x) => x.sport === "kraft")) continue;
      const X = z.einheiten.find((x) => leicht(x, U.sport) && !x.gesperrt && x.quelle !== "bibliothek" && !x.ampel);
      if (!X) continue;
      if (z.einheiten.some((x) => x !== X && V83.hart(x) && (x.sport === U.sport || (land(x) && land(U))))) continue;
      if (nebenLang(z, X, U)) continue;                                                                 // hart-nicht-neben-lang-1.0
      if (land(U) && [j - 1, j + 1].some((k) => { const y = T[k]; return !!y && y.einheiten.some((x) => (V83.hart(x) && land(x)) || (k < j ? V66.draussenBindet(x) : V66.draussenVortag(x))); })) continue;
      if (land(U) && v && (v.erledigtDetail || []).some((x) => x && !["schwimm", "kraft"].includes(x.sport) && isNum(x.min) && x.min >= 120)) continue;      // touren-bilanz-1.0: nicht am Tag nach einer Tour oder langen Einheit, auch wenn sie nicht geplant war
      if (hartNahe(T, j, U, X)) continue;
      const vz = z.verf;
      if (vz && Array.isArray(vz.sport) && !vz.sport.includes(U.sport)) continue;
      if (vz && isNum(vz.min) && summe(z.einheiten) - X.dauer + U.dauer > vz.min) continue;                 // grenzen-1.0: hart, ohne Toleranz
      const sp = Object.assign(V83.spec(U), { uid: X.uid });
      if (X.uhrzeit && !sp.uhrzeit) sp.uhrzeit = X.uhrzeit;
      if (V66.einheitPruefen(sp)) continue;
      return { z, X, o: { art: "nachholen", titel: `«${U.titel}» ${dauerT(U.dauer)} am ${V83.wt(z.date)}${z.mo !== tU.mo ? " (nächste Woche)" : ""} statt «${X.titel}»`,
        aktionen: [{ art: "ersetzen", date: z.date, uid: X.uid, einheit: sp }], rueck: [{ art: "ersetzen", date: z.date, uid: X.uid, einheit: V83.spec(imPlan(z, X)) }],
        markiert: [{ date: z.date, uid: X.uid, vorher: `nachgeholt vom ${V83.wt(tU.date)} statt «${X.titel}»` }] } };
    }
    return null;
  }
  /** tour-ausgefallen-1.0: Tag der laufenden Woche für eine lange Ausfahrt an Stelle einer lockeren Rad-Einheit, zusätzlich (höchstens 2 am Tag) oder zuletzt an Stelle einer harten Rad-Einheit. Ab 2:30 h als lange Ausfahrt, ab 1:30 h als Grundlage, höchstens das Fehlende
   *  und die längste Ausfahrt der Phase. Nie, wenn noch eine lange Rad-Einheit oder Tour kommt; nie am Tag oder Vortag eines Tests oder Rennens, nie neben dem langen Lauf am selben Tag. → { z, X, dauer, hart, o } oder null */
  function langeAusfahrt(T, h, fehlt) {
    const W = T.filter((t) => t.mo === montag(h) && t.date >= h && !t.vorbei);
    if (W.some((t) => t.schonung || t.einheiten.some((x) => (x.sport === "rad" && x.art === "lang") || x.art === "draussen"))) return null;
    let best = null;
    for (const t of W) {
      const n = T[T.indexOf(t) + 1], v = t.verf; if (t.gesperrt || t.rennen || t.einheiten.some(istTest) || (n && (n.rennen || n.einheiten.some(istTest)))) continue;
      if (!v || !isNum(v.min) || (Array.isArray(v.sport) && !v.sport.includes("rad")) || (t.date === h && (t.erledigt || []).length)) continue;
      if (t.einheiten.some((x) => x.art === "lang" || x.art === "koppel" || (land(x) && x.sport !== "rad" && V83.hart(x)))) continue;
      const R = t.einheiten.filter((x) => x.sport === "rad"), X = R.length === 1 && !fest(R[0]) && !R[0].ampel && R[0].quelle !== "bibliothek" ? R[0] : null; if (R.length && !X) continue;
      if (!X && t.einheiten.length >= V66.TAGESMAX) continue;
      const lg = langGrenze(t, "rad"), dauer = r5(Math.min(v.min - summe(t.einheiten) + (X ? X.dauer : 0), fehlt + (X ? X.dauer : 0), lg != null ? lg : Infinity)); if (dauer < 90 || (X && !V83.hart(X) && dauer < X.dauer + 30)) continue;
      const hart = !!X && V83.hart(X), k = { z: t, X, dauer, hart };
      if (!best || (best.hart && !hart) || (best.hart === hart && dauer > best.dauer)) best = k;
    }
    if (!best) return null;
    const { z, X, dauer } = best, vl = dauer >= 150 ? "rad_lang" : LOCKER.rad, uid = X ? X.uid : `co-lang-${z.date}`, sp = X ? neueSpec(X, vl, dauer) : { uid, vorlage: vl, dauer, quelle: "eigen" };
    if (V66.einheitPruefen(sp)) return null;
    best.name = (V66.einheit(sp, t0ctx(z)) || { titel: "Grundlage" }).titel;
    best.o = { art: "nachholen", titel: `«${best.name}» ${dauerT(dauer)} am ${V83.wt(z.date)}${X ? ` statt «${X.titel}» ${dauerT(X.dauer)}` : ""}`,
      aktionen: [X ? { art: "ersetzen", date: z.date, uid, einheit: sp } : { art: "hinzufuegen", date: z.date, uid, einheit: sp }],
      rueck: [X ? { art: "ersetzen", date: z.date, uid, einheit: V83.spec(imPlan(z, X)) } : { art: "entfernen", date: z.date, uid }], markiert: [{ date: z.date, uid, vorher: X ? `statt «${X.titel}»` : "statt der ausgefallenen Tour" }] };
    return best;
  }
  /** Längste Einheit der Phase (V64.LANG, Erholungswoche 70 %) für Rad und Laufen, sonst null. */
  const langGrenze = (t, sport) => {
    if (!V64 || !V64.LANG || (sport !== "rad" && sport !== "lauf")) return null;
    const L = V64.LANG[t.phase] || (String(t.phase || "").startsWith("B-Rennen") ? V64.LANG.Taper : V64.LANG.Grundlage);
    return t.erholung ? Math.round(L[sport] * 0.7) : L[sport];
  };
  /** Verlängern (umfang): kommende lockere oder lange Einheit derselben Sportart in der laufenden Woche um höchstens das Fehlende. → { t, U, plus, km } oder null */
  function verlaengern(T, h, sport, defizit, L) {
    let best = null;
    for (const t of T) {
      if (t.date < h || t.mo !== montag(h) || t.gesperrt || t.rennen || t.vorbei || t.taper) continue;   // V9.92.0: in der Taper- und Rennwoche wird nichts nachgefüllt
      if (t.date === h && (t.erledigt || []).includes(sport)) continue;
      const v = t.verf, frei = v && isNum(v.min) ? v.min - summe(t.einheiten) : null;
      if (frei != null && frei < V83.UMFANG.min_plus) continue;
      if (v && Array.isArray(v.sport) && !v.sport.includes(sport)) continue;
      for (const U0 of t.einheiten) {
        if (U0.sport !== sport || fest(U0) || V83.hart(U0) || U0.quelle === "bibliothek" || U0.gesperrt || U0.ampel || U0.kraft_plan) continue;
        const U = imPlan(t, U0), B = V66.bereich(U.vorlage || U.id); if (!B || B.fest || !isNum(U.dauer)) continue;
        const lg = langGrenze(t, sport);
        let plus = Math.min(defizit, frei == null ? defizit : frei, Math.floor(U.dauer * V83.UMFANG.max_anteil), B.max - U.dauer, lg != null ? lg - U.dauer : Infinity, sport === "schwimm" ? V66.ZIEL.schwimmMax - U.dauer : Infinity);      // schwimm-luecke-1.0: Schwimmen höchstens bis 60 min
        let km = null;
        if (sport === "lauf") {                                                    // Laufen nur mit Distanz ≈ und Aufbau-Grenze (aufbau-1.2)
          const k0 = L.laufKm ? L.laufKm(U) : null, g = t.laufGrenze;
          if (!isNum(k0) || k0 <= 0 || !g || !isNum(g.km)) continue;
          plus = Math.min(plus, Math.floor((U.dauer * g.km) / k0) - U.dauer);
          km = { vorher: k0, grenze: g.km };
        }
        plus = r5(plus);
        if (plus < V83.UMFANG.min_plus) continue;
        if (!best || plus > best.plus || (plus === best.plus && U.art === "lang")) best = { t, U, plus, km };
      }
    }
    return best;
  }
  /** Kürzen (ueberschuss): längste kommende lockere oder lange Einheit derselben Sportart in der laufenden Woche, um etwa die Hälfte des Mehr (höchstens 30 % der
   *  Einheit, nie unter 45 min und nie unter ihrer Mindestdauer); offen = noch zu kürzende Minuten. Nichts Hartes, Festes oder von der Ampel Geändertes. → { t, U, minus } oder null */
  function kuerzen(T, h, sport, offen) {
    const K = V83.UEBERSCHUSS; let best = null;
    for (const t of T) {
      if (t.date < h || t.mo !== montag(h) || t.gesperrt || t.rennen || t.vorbei) continue;
      if (t.date === h && (t.erledigt || []).includes(sport)) continue;
      for (const E of t.einheiten) {
        if (E.sport !== sport || fest(E) || V83.hart(E) || E.quelle === "bibliothek" || E.gesperrt || E.ampel || E.kraft_plan) continue;
        const U = imPlan(t, E), B = V66.bereich(U.vorlage || U.id); if (!B || B.fest || !isNum(U.dauer)) continue;
        const minus = r5(Math.min(offen, Math.floor(U.dauer * K.max_anteil), U.dauer - Math.max(K.min_rest, isNum(B.min) ? B.min : 0)));
        if (minus < K.min_minus) continue;
        if (!best || minus > best.minus || (minus === best.minus && U.art === "lang")) best = { t, U, minus };
      }
    }
    return best;
  }
  /** Schmerzen an Beinen oder Füssen im Check-in von heute → { stufe, orte, anhaltend } oder null. */
  V83.schmerz = function (befinden, h) {
    const S = V83.SCHMERZ, von = add(h, -(S.fenster - 1));
    const B = (befinden || []).filter((b) => b && typeof b.date === "string" && b.date >= von && b.date <= h);
    const lauf = (b) => !!b.schmerz && ["leicht", "deutlich"].includes(b.schmerz.stufe) && (b.schmerz.ort || []).some((o) => S.orte.includes(o));
    const heute = B.find((b) => b.date === h);
    if (!heute || !lauf(heute)) return null;
    return { stufe: heute.schmerz.stufe, orte: heute.schmerz.ort.filter((o) => S.orte.includes(o)), anhaltend: B.filter(lauf).length >= S.anhaltend };
  };

  /* ---------------- Prüfung ---------------- */
  /* ---------------- Genaue Beschreibung der Anpassung (anpassung-genau-1.0) ---------------- */
  /** Silas 11.12.2026: «dort fehlt mir die genaue Bezeichnung der Anpassung … ich will sehen: ah, Pace so und so». Je Option: was nachher gilt und was vorher galt,
   *  mit den Zielen in Zahlen (Pace bzw. Watt und Puls je Abschnittsart, aus dem aktiven Zonenprofil wie auf der Einheit-Seite). Ohne Zonenprofil keine Zahlen (nie geraten). */
  const ABSCHNITT = { z1: "Z1", z1b: "oberes Z1", z2: "Z2", fatmax: "FatMax", renntempo: "Renntempo", z3: "Z3", z3o: "Z3 oben", vo2: "VO2max", css: "CSS", abc: "Lauf-ABC" };
  /** Ziele einer Einheit als Zeilen «Abschnitt: Wert · Puls …» (höchstens 3; Einlaufen und Pausen nur, wenn es nichts anderes gibt). */
  V83.zieleZeilen = function (e, skalen) {
    if (!e || !Array.isArray(e.teile) || !skalen) return [];
    let L = []; try { L = V64.ziele(e, skalen, null); } catch (err) { return []; }
    const mit = L.filter((x) => x && x.text), haupt = mit.filter((x) => x.key !== "z1");
    return (haupt.length ? haupt : mit).slice(0, 3).map((x) => `${ABSCHNITT[x.key] || x.name}: ${x.text}`);
  };
  /** Beschreibung einer Option → [{ was: «Neu»|«Vorher»|«Entfällt»|«Verschoben», date, titel, ziele: [], k, aktion, sport, name, min, nach, e }].
   *  k = Nummer der Aktion (Neu und Vorher derselben Aktion gehören zusammen), name = Titel ohne Anführungszeichen, min = Dauer in Minuten, e = die Einheit (für das Profil-Bild). T = Tage der Lage, skalen = Zonenprofil. */
  V83.beschreibe = function (opt, T, skalen) {
    const out = [], tag = (d) => (T || []).find((t) => t.date === d);
    let k = -1;
    for (const a of (opt && opt.aktionen) || []) {
      k++;
      const t = tag(a.date), U0 = t ? (t.einheiten || []).find((e) => e.uid === a.uid) : null, U = U0 ? ((t.plan || []).find((x) => x.uid === a.uid) || U0) : null;
      const ctx = { phase: t && t.phase, css_s: null };
      const titelVon = (e, d) => `«${e.titel}» ${ZEIT.min(Math.round(d != null ? d : e.dauer))}`;
      const E = (was, e, titel, ziele, d) => ({ was, date: a.date, titel, ziele, k, aktion: a.art, sport: e.sport || null, name: e.titel, min: Math.round(d != null ? d : e.dauer), nach: a.nach || null, e });   // anpassung-bild-1.0
      let alt = null; try { alt = U ? V66.einheit(V83.spec(U), ctx) || U : null; } catch (err) { alt = U; }
      if (a.art === "ersetzen" || a.art === "hinzufuegen") {
        let neu = null; try { neu = V66.einheit(Object.assign({ uid: a.uid || "x" }, a.einheit), ctx); } catch (err) { neu = null; }
        if (!neu) continue;
        out.push(E("Neu", neu, titelVon(neu), V83.zieleZeilen(neu, skalen)));
        if (alt && a.art === "ersetzen") out.push(E("Vorher", alt, titelVon(alt), V83.zieleZeilen(alt, skalen)));
      } else if (a.art === "dauer" && alt) {
        let neu = null; try { neu = V66.einheit(Object.assign(V83.spec(U), { dauer: a.dauer }), ctx); } catch (err) { neu = null; }
        if (!neu) continue;
        out.push(E("Neu", neu, titelVon(neu, a.dauer), V83.zieleZeilen(neu, skalen), a.dauer));
        out.push(E("Vorher", alt, titelVon(alt), []));
      } else if (a.art === "entfernen" && alt) out.push(E("Entfällt", alt, titelVon(alt), []));
      else if (a.art === "verschieben" && alt) out.push(E("Verschoben", alt, `${titelVon(alt)} von ${V83.wt(a.date)} auf ${V83.wt(a.nach)}`, V83.zieleZeilen(alt, skalen)));
    }
    return out;
  };

  /**
   * Prüft heute und die nächsten Tage. lage = {
   *   heute, tage: [{ date, mo, einheiten (was gilt, mit Ampel-Schicht), gesperrt, rennen, vorbei, verf { min, sport } | null, ampel (V74), ctx, erledigt: [Sportarten] }]
   *     (gestern bis höchstens 6 Tage voraus), days (Morgenwerte), ampelHeute (V74-Entscheid von heute), aktivitaeten: [{ id, date, sport, tss, dur_s, hart,
   *     plan }] (gestern und heute), entscheide: [Einträge «tagescoach»], enduco_bis, reaktion: { erholtTag } | null }
   * → { v, heute, probelauf, morgen, vorschlaege: [{ id, anlass, date, uid, mo, titel, grund: [], optionen: [{ art, titel, aktionen, rueck, markiert }] }],
   *     geprueft: [], hinweise: [] }
   */
  V83.pruefen = function (lage) {
    const L = lage || {}, h = L.heute, T = (L.tage || []).slice().sort((a, b) => a.date.localeCompare(b.date));
    const out = { v: V83.VERSIONS.coach, heute: h, probelauf: !!(L.enduco_bis && h && h <= L.enduco_bis), morgen: null, vorschlaege: [], geprueft: [], hinweise: [], pause: null };
    if (!h || !ISO.test(h)) return out;
    const entschieden = new Set((L.entscheide || []).filter((e) => e && typeof e.id === "string").map((e) => e.id));
    const idx = new Map(T.map((t, i) => [t.date, i]));
    const vorschlag = (anlass, t, U, titel, grund, optionen) => {
      const id = `co-${t.date}-${anlass}-${U.uid}`;
      if (entschieden.has(id) || !optionen.filter(Boolean).length) return;
      const da = out.vorschlaege.find((p) => p.date === t.date && p.uid === U.uid);
      if (da) { for (const g of grund) if (!da.grund.includes(g)) da.grund.push(g); return; }
      out.vorschlaege.push({ id, anlass, date: t.date, uid: U.uid, mo: t.mo, titel, grund, optionen: optionen.filter(Boolean) });
    };
    const offen = (t, e) => t && !t.vorbei && t.date >= h && !t.gesperrt && !t.rennen && !e.gesperrt && !(t.date === h && (t.erledigt || []).includes(e.sport));
    const hartHeuteMorgen = (t) => (t ? t.einheiten.filter((e) => V83.hart(e) && land(e) && offen(t, e)) : []);

    // 0) Schmerzen an Beinen oder Füssen (tagescoach-1.1): Laufkilometer bremsen
    const SZ = V83.schmerz(L.befinden, h);
    if (SZ) {
      const S = V83.SCHMERZ, n = SZ.anhaltend ? 7 : SZ.stufe === "deutlich" ? S.tage_deutlich : S.tage_leicht;
      const gr0 = `Schmerzen ${SZ.stufe}: ${SZ.orte.join(", ")} (Check-in heute) – Laufkilometer bremsen, bis es weg ist.`;
      for (let k = 0; k < n; k++) {
        const t = T[idx.get(add(h, k))]; if (!t) continue;
        for (const U0 of t.einheiten.filter((e) => e.sport === "lauf" && !fest(e) && offen(t, e))) {
          const U = imPlan(t, U0), opts = [];
          if (SZ.stufe === "deutlich" || SZ.anhaltend) {
            opts.push({ art: "weglassen", titel: `«${U.titel}» weglassen`, aktionen: [{ art: "entfernen", date: t.date, uid: U.uid }],
              rueck: [{ art: "hinzufuegen", date: t.date, uid: U.uid, einheit: V83.spec(U) }], markiert: [] });
            const vr = t.verf, d = Math.max(20, r5(U.dauer)), sp = neueSpec(U, "rad_locker", d);
            const zeitOk = !(vr && isNum(vr.min) && summe(t.einheiten) - U.dauer + d > vr.min);                 // grenzen-1.0: nie über die Zeit des Tages
            if ((!vr || !Array.isArray(vr.sport) || vr.sport.includes("rad")) && zeitOk && !V66.einheitPruefen(sp) && V66.bereich("rad_locker") && d >= V66.bereich("rad_locker").min)
              opts.push({ art: "rad", titel: `Rad locker ${dauerT(d)} statt «${U.titel}»`, aktionen: [{ art: "ersetzen", date: t.date, uid: U.uid, einheit: sp }],
                rueck: [{ art: "ersetzen", date: t.date, uid: U.uid, einheit: V83.spec(U) }], markiert: [{ date: t.date, uid: U.uid, vorher: `statt «${U.titel}» (Schmerzen)` }] });
          } else {
            const d = Math.max(V83.KURZ_MIN, r5(U.dauer * S.leicht)), BL = V66.bereich(LOCKER.lauf), sp = neueSpec(U, LOCKER.lauf, Math.max(d, BL ? BL.min : d));
            if (!V66.einheitPruefen(sp) && (sp.dauer < U.dauer || V83.hart(U)))
              opts.push({ art: "kurz", titel: `Lauf locker ${dauerT(sp.dauer)} statt «${U.titel}» ${dauerT(U.dauer)}`, aktionen: [{ art: "ersetzen", date: t.date, uid: U.uid, einheit: sp }],
                rueck: [{ art: "ersetzen", date: t.date, uid: U.uid, einheit: V83.spec(U) }], markiert: [{ date: t.date, uid: U.uid, vorher: `statt «${U.titel}» (Schmerzen)` }] });
          }
          const gr = [gr0]; if (SZ.anhaltend) gr.push("Seit mehreren Tagen – bitte ärztlich abklären lassen.");
          vorschlag("schmerz", t, U, `${t.date === h ? "Heute" : V83.wt(t.date)}: «${U.titel}» bei Schmerzen`, gr, opts);
        }
      }
    }
    out.geprueft.push(SZ ? `Schmerzen ${SZ.stufe} (${SZ.orte.join(", ")}): Laufen gebremst` : "keine Schmerzen an Beinen oder Füssen angegeben");

    // 1) Morgen: ein einzelner Morgen deutlich daneben, die Ampel noch nicht «vorsichtig»
    const M = (out.morgen = V83.morgen(L.days, h));
    const A = L.ampelHeute || null, ampelAktiv = !!A && (A.status === "vorsichtig" || A.status === "krank");
    out.geprueft.push(M.status === "fehlt" ? "Morgenwerte von heute fehlen" : M.status === "auffaellig" ? "Morgenwerte: heute deutlich daneben" : "Morgenwerte im Rahmen");
    if (M.status === "auffaellig" && !ampelAktiv) {
      for (const k of [0, 1]) {
        const t = T[idx.get(add(h, k))]; if (!t) continue;
        for (const U of hartHeuteMorgen(t)) {
          const i = idx.get(t.date), wann = k === 0 ? "heute" : "morgen";
          vorschlag("morgen", t, U, `${k === 0 ? "Heute" : `Morgen (${V83.wt(t.date)})`}: «${U.titel}» nicht nach einem auffälligen Morgen`,
            M.gruende.concat([`Ein einzelner Morgen zählt in der Ampel noch kaum (7-Tage-Schnitt); hart ${wann} wäre der Tag danach – lieber verschieben oder locker.`]),
            [tauschen(T, i, U, h), locker(t, U, t.ctx)]);
        }
      }
    } else if (M.status === "auffaellig" && ampelAktiv) out.hinweise.push("Die Ampel zeigt heute schon «vorsichtig» – sie lockert den Tag, der Coach schlägt nichts zusätzlich vor.");

    // 1b) Tagesform (z1-gang-1.0, z1-lauf-1.0): müde – oder nicht frisch vor einer harten Einheit an Land – → die Grundlage heute im oberen Z1 statt Z2/FatMax.
    // Rad: etwas länger (Z1 ermüdet pro Minute weniger); Laufen: gleich lang (Sehnen und Muskeln tragen beim Laufen mehr Stoss, der Gewinn liegt im Tempo, nicht in Minuten).
    // Die harten Einheiten bleiben im Plan (sie sind der Reiz); nie, wenn die Ampel schon locker gemacht hat, nie über die Zeit laut Verfügbarkeit.
    const GANG = { rad_locker: { sport: "rad", art: "locker" }, rad_lang: { sport: "rad", art: "lang" }, lauf_locker: { sport: "lauf", art: "locker" },
      lauf_lang: { sport: "lauf", art: "lang" }, lauf_fatmax: { sport: "lauf", art: "locker" },
      lauf_fatmax_int: { sport: "lauf", art: "locker" }, rad_fatmax: { sport: "rad", art: "locker" }, rad_fatmax_int: { sport: "rad", art: "locker" }, rad_fatmax_pyr: { sport: "rad", art: "locker" } };   // V9.99.118 grundlage-rotation-1.0
    const TW = L.readiness ? TF.wert(L.readiness) : null;
    out.tagesform = TW;
    out.geprueft.push(TW ? `Tagesform heute: ${TW.wort}` : "Tagesform nicht berechenbar");
    const tH = T[idx.get(h)], tM = T[idx.get(add(h, 1))];
    if (TW && tH && !tH.gesperrt && !tH.rennen && !tH.vorbei) {
      const hartM = tM && !tM.gesperrt && !tM.rennen ? hartHeuteMorgen(tM) : [];
      for (const U0 of tH.einheiten) {
        const vorl = U0.vorlage || U0.id, G = GANG[vorl];
        if (!G || fest(U0) || U0.quelle === "bibliothek" || U0.ampel || U0.z1 === true || !isNum(U0.dauer) || !offen(tH, U0)) continue;
        const sport = G.sport, art = G.art, n = TF.gangNoetig(TW, { art, folgeHart: hartM.length > 0 }); if (!n) continue;
        const v = tH.verf; if (v && Array.isArray(v.sport) && !v.sport.includes(sport)) continue;
        const U = imPlan(tH, U0), B = V66.bereich(vorl); if (!B || B.fest || !isNum(U.dauer)) continue;
        const frei = v && isNum(v.min) ? v.min - summe(tH.einheiten) : null, lg = langGrenze(tH, sport);
        const grenze = Math.min(B.max, lg != null ? lg : Infinity, frei != null ? U.dauer + Math.max(0, frei) : Infinity);
        const plus = sport === "rad" && art === "locker" ? TF.plus(U.dauer, isFinite(grenze) ? grenze : null) : 0, d = U.dauer + plus;
        if (d < 30 || d < B.min) continue;
        const sp = neueSpec(U, vorl, d); sp.z1 = true;
        if (V66.einheitPruefen(sp)) continue;
        const ziel = L.skalen ? V64.ziel("z1b", sport, L.skalen) : null, bis = U.dauer + plus;
        const gr = [`Tagesform heute ${TW.wort}${TW.gruende.length ? ` (${TW.gruende.slice(0, 3).join("; ")})` : ""}: ${ziel ? `${sport === "rad" ? "die Grundlage" : "der Lauf"} im oberen Z1 (${ziel.split(" · ")[0]})` : `${sport === "rad" ? "die Grundlage" : "der Lauf"} im oberen Z1`} statt Z2${plus ? `, dafür ${plus} min länger` : ""}${hartM.length ? ` – morgen steht «${hartM[0].titel}» an` : ""}.`];
        gr.push(n.warum === "muede" ? (sport === "rad" ? "Müde Beine bringen in Z2 wenig und kosten Erholung; Zeit in Z1 baut die Grundlage mit weniger Ermüdung weiter auf."
            : "Müde Beine laufen in Z2 oft schon im oberen Z2-Puls und kosten Erholung; im oberen Z1 bleibt der Lauf locker und die Grundlage wächst trotzdem.")
          : (sport === "rad" ? "Eine ruhige Grundlage heute lässt dich für die harte Einheit morgen frischer." : "Ein ruhiger Lauf heute lässt dich für die harte Einheit morgen frischer."));
        if (sport === "lauf") gr.push("Beim Laufen zählt der Puls mehr als die Pace: steigt er über die Z1-Grenze, lieber langsamer werden oder kurz gehen. Die Dauer bleibt gleich (kein Zuschlag): Sehnen und Muskeln tragen beim Laufen mehr Stoss als auf dem Rad.");
        gr.push("Die harten Einheiten bleiben im Plan – sie sind der Reiz; die Grundlage soll dich dafür bereit machen, nicht noch müder.");
        if (plus) gr.push(`Z1 ermüdet pro Minute weniger als Z2 (Annahme, nicht gemessen): darum etwa 20 % länger, höchstens ${TF.PLUS.max} min – nie über deine Zeit laut Verfügbarkeit oder die längste Einheit der Phase.`);
        const neuE = V66.einheit(sp, t0ctx(tH)), fallbackTitel = sport === "rad" ? "Grundlage (Z1)" : "Lauf locker (Z1)";
        vorschlag("gang", tH, U0, `Heute: «${U.titel}» lieber ruhig im oberen Z1?`, gr,
          [{ art: "z1", titel: `«${neuE ? neuE.titel : fallbackTitel}» ${dauerT(bis)} statt «${U.titel}» ${dauerT(U.dauer)}`,
            aktionen: [{ art: "ersetzen", date: tH.date, uid: U.uid, einheit: sp }], rueck: [{ art: "ersetzen", date: tH.date, uid: U.uid, einheit: V83.spec(U) }],
            markiert: [{ date: tH.date, uid: U.uid, vorher: `statt «${U.titel}» ${dauerT(U.dauer)} (Tagesform ${TW.wort})` }] }]);
      }
    }

    // 2) Last: gestern (oder heute schon eingespielt) deutlich härter als geplant → harte Einheit an Land am Tag danach
    let akt = 0;
    for (const a of L.aktivitaeten || []) {
      if (!a || !a.date || a.date < add(h, -1) || a.date > h) continue;
      akt++;
      const r = V83.haerter(a); if (r.urteil !== "haerter") continue;
      if (L.gross && a.date === L.gross.tag) continue;                // V9.99.153: nach einem sehr grossen Tag fragt nur dessen Karte auf der Startseite (vorher standen dort zwei Fragen zum selben Tag)
      const t = T[idx.get(add(a.date, 1))]; if (!t) continue;
      for (const U of hartHeuteMorgen(t)) {
        const gr = [`${a.date === h ? "Heute" : "Gestern"}: ${r.grund} – ${r.lang ? "am Tag danach keine harte Einheit an Land, die Beine brauchen zuerst Erholung (ungeplant-lang-1.0)" : r.nach ? "am Tag danach keine harte Einheit an Land: die Beine tragen die Last mit, auch ohne Rad oder Lauf (andere-last-1.0)" : "zwei harte Tage an Land hintereinander vermeiden"} (wie beim Verteilen, ${V66.VERSIONS.verfuegbarkeit || "verfuegbarkeit"}).`];
        if (L.reaktion && isNum(L.reaktion.erholtTag)) gr.push(`In deinen Daten liegen HRV und Ruhepuls nach harten Einheiten meist ab Tag ${L.reaktion.erholtTag} wieder im Rahmen (Deine Reaktionen) – entscheide nach Gefühl.`);
        vorschlag("last", t, U, `${t.date === h ? "Heute" : V83.wt(t.date)}: «${U.titel}» nach ${r.nach || "einer härteren Einheit"}`, gr, [tauschen(T, idx.get(t.date), U, h), locker(t, U, t.ctx)]);
      }
    }
    // nach-belastung-1.0 (V9.99.150): alle Einheiten eines Tages ohne Schwimmen und Kraft zusammen ab V66.NACH_BELASTUNG.tl (200) → harte Einheit an Land am Tag danach locker oder tauschen, auch wenn die Last so geplant war (der Planer
    // hatte dann keinen anderen Tag). Nach einem sehr grossen Tag (L.gross) fragt schon die Karte auf der Startseite.
    for (const d of [add(h, -1), h]) {
      const tl = (L.aktivitaeten || []).reduce((n, a) => n + (a && a.date === d && V66.NACH_BELASTUNG.je_min[a.sport] !== 0 && isNum(a.tss) ? a.tss : 0), 0), t = T[idx.get(add(d, 1))];
      if (tl < V66.NACH_BELASTUNG.tl || !t || (L.gross && L.gross.tag <= d && d <= L.gross.bis)) continue;
      for (const U of hartHeuteMorgen(t)) {
        if (out.vorschlaege.some((v) => v.anlass === "last" && v.uid === U.uid && v.date === t.date)) continue;
        vorschlag("last", t, U, `${t.date === h ? "Heute" : V83.wt(t.date)}: «${U.titel}» nach einer grossen Belastung`, [`${d === h ? "Heute" : "Gestern"}: Trainingslast ${Math.round(tl)}. Ab ${V66.NACH_BELASTUNG.tl} sind die Beine am nächsten Tag oft noch müde, die harte Einheit bringt dann weniger (nach-belastung-1.0).`,
          "Fühlst du dich frisch und sind die Morgenwerte normal, lass sie stehen."], [tauschen(T, idx.get(t.date), U, h), locker(t, U, t.ctx)]);
      }
    }
    out.geprueft.push(akt ? `${akt} ${akt === 1 ? "Einheit" : "Einheiten"} von gestern und heute gegen den Plan` : "keine neue Einheit seit gestern");

    // V9.89.0 krank-kein-aufholen-1.0: Krankheitszeichen im Check-in (heute oder in den 3 Tagen davor) → nichts nachholen und keinen Umfang aufholen; was in den kranken Tagen
    // ausfiel, bleibt weg (die Ampel und der Wiedereinstieg bauen die Woche danach wieder auf). Vorher holte die Seite am Krankheitstag selbst Minuten nach.
    const krankNah = (L.befinden || []).some((b) => b && Array.isArray(b.krank) && b.krank.length && b.date >= add(h, -3) && b.date <= h)
      || ((L.ampelHeute && L.ampelHeute.status === "krank") || [-1, 0].some((i) => { const x = T[idx.get(add(h, i))]; return !!x && !!x.ampel && x.ampel.status === "krank"; }));
    // 2b) Ausgefallen (tagescoach-1.1): Schlüsseleinheit von gestern ohne Aktivität derselben Sportart → nachholen (auch in der nächsten Woche)
    // 2a) rueckkehr-coach-1.0: dasselbe in der Rückkehrwoche nach Krankheit, Verletzung oder Pause (auch wenn kein Check-in «krank» mehr steht): was dort ausfiel, bleibt weg, die Woche bleibt locker.
    //     Der Coach sagt es nur als Hinweis und schlägt weder ein Nachholen noch mehr Umfang vor.
    const rueck = krankNah ? null : [-1, 0].map((i) => T[idx.get(add(h, i))]).find((x) => !!x && !!x.rueckkehr) || null;
    const g0 = T[idx.get(add(h, -1))];
    if (rueck && g0 && !g0.rennen) for (const { U } of V83.ausgefallen(g0)) out.hinweise.push(`Gestern ausgefallen: «${U.titel}» – nach ${{ krank: "der Krankheit", verletzt: "der Verletzung", pause: "der Pause" }[rueck.rueckkehr] || "der Pause"} holt der Coach nichts nach, die Rückkehrwoche bleibt locker.`);
    // V9.99.112 pause-kein-aufholen-1.0: zwei geplante Trainingstage in Folge ohne Aktivität → nichts nachholen, nichts verlängern; nur sagen, was zu tun ist (Krank/Verletzt → Status, sonst «Woche anpassen»)
    const pauseN = !krankNah && !rueck && L.pause && isNum(L.pause.tage) && L.pause.tage >= V83.PAUSE.min_tage ? L.pause : null;
    if (pauseN) out.pause = { date: h, tage: pauseN.tage, seit: pauseN.seit || null,
      text: `Seit ${pauseN.tage} geplanten Trainingstagen keine Einheit. Der Coach holt nichts nach. Bist du krank oder verletzt? Dann setze unter Profil → Status den Zustand, die Seite plant den Wiedereinstieg locker. Fehlte nur die Zeit: «Woche anpassen» verteilt den Rest der Woche neu.` };
    // gross-kein-aufholen-1.0 (V9.99.143): nach einem sehr grossen Tag (L.gross, V66.grosserTag) in dieser Woche und solange die lockeren Tage dauern weder nachholen noch Umfang aufholen; vorher wollte der
    // Coach nach 10 h Rad am Montag den Lauf am Freitag verlängern. Ob die Tage locker werden, fragt die Karte auf der Startseite.
    const nachGross = !!L.gross && (h <= L.gross.bis || montag(L.gross.tag) === montag(h));
    if (nachGross) out.geprueft.push("nach einem sehr grossen Tag: nichts nachholen, nichts verlängern");
    const g = krankNah || rueck || pauseN || nachGross ? null : g0;
    let aus = 0;
    const nachgeholt = {};                                                    // Minuten, die als Schlüsseleinheit nachgeholt werden (zählen nicht nochmals ins Umfang-Defizit)
    if (g && !g.rennen) {
      for (const { U, abgebrochen, min } of V83.ausgefallen(g)) {                // V9.89.0: auch eine abgebrochene harte Einheit (nur ein Bruchteil gemacht)
        aus++;
        const was = abgebrochen ? `Gestern abgebrochen: «${U.titel}» (${dauerT(min)} von ${dauerT(U.dauer)})` : `Gestern ausgefallen: «${U.titel}»`;
        const r = nachholen(T, U, g, h); if (!r) { out.hinweise.push(`${was}. In den nächsten Tagen ist kein guter Platz dafür. Du musst nichts nachholen und nichts löschen, der Plan geht normal weiter.`); continue; }        // V9.99.152 verpasst-klar-1.0
        nachgeholt[U.sport] = (nachgeholt[U.sport] || 0) + (U.dauer || 0);
        vorschlag("ausgefallen", g, U, `${was} – am ${V83.wt(r.z.date)}${r.z.mo !== g.mo ? " (nächste Woche)" : ""} nachholen?`,
          [`Am ${V83.wt(r.z.date)} passt sie an die Stelle von «${r.X.titel}» (${dauerT(r.X.dauer)}): keine harte Einheit daneben, genug Zeit.`,
            "Nur wenn du dich frisch fühlst – an jenem Morgen entscheidet wieder die Ampel."], [r.o]);
        const p = out.vorschlaege.find((x) => x.anlass === "ausgefallen" && x.uid === U.uid && x.date === g.date); if (p) p.mo = r.z.mo;
      }
      // tour-ausgefallen-1.0 (V9.99.144, Szenarien 23.12.2026): eine geplante Skitour, Wanderung oder ein Langlauf ab 2 h fand nicht statt – sie hatte die lange Ausfahrt ersetzt; passt noch eine in die Woche, fragt der Coach
      const U = (g.einheiten || []).find((x) => x.art === "draussen" && x.sport !== "lauf" && (x.dauer || 0) >= 120), B0 = L.woche && L.woche.mo === montag(h) && g.mo === montag(h) ? L.woche : null;
      const fehlt = B0 ? Math.round(["rad", "lauf"].reduce((n, k) => n + (B0.plan[k] || 0) - (B0.ist[k] || 0), 0)) : 0;
      if (U && fehlt >= 90 && !(g.erledigt || []).includes(U.sport)) {
        const r = langeAusfahrt(T, h, fehlt), was = `Gestern ausgefallen: «${U.titel}» ${dauerT(U.dauer)}`;
        if (r) { aus++; nachgeholt.rad = (nachgeholt.rad || 0) + r.dauer - (r.X ? r.X.dauer : 0);
          vorschlag("ausgefallen", g, U, `${was} – dafür am ${V83.wt(r.z.date)} «${r.name}» ${dauerT(r.dauer)}?`, [`Die Tour hatte in dieser Woche Rad-Stunden ersetzt, es fehlen ≈ ${dauerT(fehlt)}. Am ${V83.wt(r.z.date)} hast du Zeit für ${dauerT(r.dauer)} ruhig auf dem Rad.`]
            .concat(r.hart ? [`Dafür fällt «${r.X.titel}» weg: eine harte und eine lange Einheit stehen nie am selben Tag. Ist dir die harte Einheit wichtiger, lass den Plan so.`] : []), [r.o]); }
        else out.hinweise.push(`${was}. An den übrigen Tagen passt keine längere Rad-Einheit mehr hinein, der Plan bleibt.`);
      }
    }

    // 2b') Leichter als geplant (leichter-1.0): nur ein Hinweis, der Plan ändert sich nicht
    out.leichter = g && !krankNah ? V83.leichter(g).map((x) => ({ date: g.date, uid: x.U.uid, titel: x.U.titel, tl: x.tl, tss: x.tss,
      text: `Leichter als geplant: «${x.U.titel}» mit Last ${x.tss} statt rund ${x.tl}. Wenn das Absicht war, ist nichts zu tun – am Plan ändert sich nichts.` })) : [];

    // 2c) Umfang (tagescoach-1.1): fehlen in der laufenden Woche bisher Minuten gegenüber Mein Plan → eine kommende lockere oder lange Einheit verlängern
    const WB = !krankNah && !rueck && !pauseN && !nachGross && L.woche && L.woche.mo === montag(h) && h !== L.woche.mo ? L.woche : null;
    // touren-bilanz-1.0: Rad und Laufen zusammen – was die eine Sportart über dem Plan liegt, muss die andere nicht aufholen (nach einem langen Traillauf wird die Ausfahrt nicht noch länger)
    // und für Rad und Schwimmen zählt die ganze Woche: bringt eine Tour die ausgefallenen Minuten einer anderen Sportart, wird nichts aufgeholt und die Ausfahrt nicht gekürzt. Laufen wird für sich gebremst (Aufprall)
    // bilanz-last-1.0: Massstab ist die Trainingslast der ganzen Woche (in Minuten einer lockeren Einheit umgerechnet); ohne Last zählen die Minuten wie bisher
    const TLB = WB && WB.tl && isNum(WB.tl.plan) && isNum(WB.tl.ist) ? WB.tl : null, tlMehr = TLB ? TLB.ist - TLB.plan : 0;
    const alleOffen = !WB ? 0 : TLB ? -tlMehr / V83.TL_MIN - ["rad", "lauf", "schwimm"].reduce((n, k) => n + (nachgeholt[k] || 0), 0) : ["rad", "lauf", "schwimm"].reduce((n, k) => n + (WB.plan[k] || 0) - (WB.ist[k] || 0) - (nachgeholt[k] || 0), 0);
    const landOffen = WB ? ["rad", "lauf"].reduce((n, k) => n + (WB.plan[k] || 0) - (WB.ist[k] || 0) - (nachgeholt[k] || 0), 0) : 0;
    if (WB) for (const sp of ["rad", "lauf", "schwimm"]) {
      const def = Math.round(Math.min((WB.plan[sp] || 0) - (WB.ist[sp] || 0) - (nachgeholt[sp] || 0), sp === "schwimm" ? alleOffen : Math.min(landOffen, alleOffen)));
      if (def < V83.UMFANG.min_defizit) continue;
      const b = verlaengern(T, h, sp, def, L); if (!b) continue;
      const neu = b.U.dauer + b.plus, wort = { rad: "Rad", lauf: "Laufen", schwimm: "Schwimmen" }[sp];
      const gr = [`Diese Woche bisher ${dauerT(WB.ist[sp] || 0)} ${wort} absolviert, ${dauerT(WB.plan[sp] || 0)} geplant – es fehlen ≈ ${dauerT(def)}${TLB ? ` (Trainingslast der Woche ${TLB.ist} statt ${TLB.plan} TL)` : ""}.`,
        `Am ${V83.wt(b.t.date)} reicht die Zeit für ${dauerT(neu)}${b.t.verf && isNum(b.t.verf.min) ? ` (Verfügbarkeit ${dauerT(b.t.verf.min)})` : ""}; die Woche bleibt bei Mein Plan.`];
      if (b.km) gr.push(`Laufen: ≈ ${zahl((b.km.vorher * neu) / b.U.dauer, 1)} km, unter deiner Aufbau-Grenze von ${zahl(b.km.grenze, 1)} km.`);
      vorschlag("umfang", b.t, b.U, `${b.t.date === h ? "Heute" : V83.wt(b.t.date)}: «${b.U.titel}» auf ${dauerT(neu)} verlängern?`, gr,
        [{ art: "verlaengern", titel: `«${b.U.titel}» ${dauerT(neu)} statt ${dauerT(b.U.dauer)}`, aktionen: [{ art: "dauer", date: b.t.date, uid: b.U.uid, dauer: neu }],
          rueck: [{ art: "dauer", date: b.t.date, uid: b.U.uid, dauer: b.U.dauer }], markiert: [{ date: b.t.date, uid: b.U.uid, vorher: `verlängert, statt ${dauerT(b.U.dauer)}` }] }]);
    }
    // 2d) Überschuss (ueberschuss-1.0): in der Woche bisher mehr als Mein Plan (auch durch Training an einem freien Tag) → längste kommende lockere Einheit derselben Sportart kürzen
    let ueberHin = 0;
    if (WB) {
      const K = V83.UEBERSCHUSS, gekuerzt = {};                                // schon angenommene Kürzungen dieser Woche zählen mit (sonst käme jeden Tag die nächste Einheit dran)
      for (const e of L.entscheide || []) {
        if (!e || e.anlass !== "ueberschuss" || e.status !== "angenommen" || e.woche !== montag(h)) continue;
        const r0 = (e.rueck || []).find((a) => a && (a.art === "dauer" || a.art === "ersetzen")), r = r0 && r0.art === "ersetzen" ? { uid: r0.uid, dauer: (r0.einheit || {}).dauer } : r0, t = T[idx.get(e.date)], x = t && r && !t.vorbei ? t.einheiten.find((y) => y.uid === r.uid) : null;
        if (x && isNum(x.dauer) && r.dauer > x.dauer) gekuerzt[x.sport] = (gekuerzt[x.sport] || 0) + (r.dauer - x.dauer);
      }
      for (const sp of ["rad", "lauf", "schwimm"]) {
        const ist = WB.ist[sp] || 0, plan = WB.plan[sp] || 0, tP = TLB ? TLB.je.plan[sp] || 0 : 0, tI = TLB ? TLB.je.ist[sp] || 0 : 0;
        // Rad: die Last entscheidet (auch der Touren); Laufen: die Minuten (Aufprall), aber nie mehr, als die Last der Woche über dem Plan liegt
        const ueber = Math.round(TLB ? Math.min(sp === "rad" ? (tI - tP) / V83.TL_MIN : ist - plan, tlMehr / V83.TL_MIN) : sp === "lauf" ? ist - plan : Math.min(ist - plan, -alleOffen)), offen = ueber * K.anteil - (gekuerzt[sp] || 0);   // insgesamt etwa die Hälfte des Mehr; Angenommenes zählt
        if (ueber < (sp === "rad" ? V83.TOUR.rad_ab : K.min_plus) || (TLB && sp === "rad" ? tP > 0 && tI < K.faktor * tP : plan > 0 && ist < K.faktor * plan) || offen < K.min_minus) continue;
        ueberHin++;
        const b = kuerzen(T, h, sp, offen); if (!b) continue;
        const neu = b.U.dauer - b.minus, wort = { rad: "Rad", lauf: "Laufen", schwimm: "Schwimmen" }[sp];
        const mitT = WB.lang && WB.lang[sp] && TOUR_NACH[WB.lang[sp].art] ? " mit der Tour" : "";
        const gr = [TLB ? `Deine Trainingslast liegt diese Woche${mitT} bei ${TLB.ist} TL statt ${TLB.plan}: ${tlMehr} mehr als geplant.` : `Diese Woche bisher ${dauerT(ist)} ${wort}${mitT} absolviert, ${plan > 0 ? `${dauerT(plan)} geplant` : "nichts geplant"} – ≈ ${dauerT(ueber)} mehr.`,
          `«${b.U.titel}» am ${V83.wt(b.t.date)} um ${dauerT(b.minus)} kürzer: etwa die Hälfte des Mehr, höchstens ${Math.round(K.max_anteil * 100)} % der Einheit. Die harten Einheiten bleiben; so wächst die Woche nicht noch weiter über Mein Plan.`];
        // touren-bilanz-1.0: war eine Tour oder Einheit dieser Woche schon so lang wie die lange Einheit, steht auch «locker statt lang» zur Wahl (beim Laufen zuerst: der Aufprall zählt)
        const lg = b.U.art === "lang" && WB.lang ? WB.lang[sp] : null, dl = Math.max(45, Math.min(V83.TOUR.locker[sp] || 0, r5(neu * 0.65))), gemacht = lg && lg.min >= V83.TOUR.genug * b.U.dauer && dl <= neu - 15 && b.t.einheiten.every((x) => x.art !== "koppel");
        const wl = gemacht ? { skitour: "der Skitour", wandern: "der Wanderung", langlauf: "dem Langlauf", trail: "dem Traillauf", rad: "der langen Ausfahrt", lauf: "dem langen Lauf" }[lg.art] : null, sl = gemacht ? neueSpec(b.U, LOCKER[sp], dl) : null, nl = sl && !V66.einheitPruefen(sl) ? V66.einheit(sl, t0ctx(b.t)) : null;
        const oL = nl ? { art: "locker", titel: `«${nl.titel}» ${dauerT(dl)} statt «${b.U.titel}» ${dauerT(b.U.dauer)}`, aktionen: [{ art: "ersetzen", date: b.t.date, uid: b.U.uid, einheit: sl }],
          rueck: [{ art: "ersetzen", date: b.t.date, uid: b.U.uid, einheit: V83.spec(b.U) }], markiert: [{ date: b.t.date, uid: b.U.uid, vorher: `locker, statt «${b.U.titel}» ${dauerT(b.U.dauer)}` }] } : null;
        if (oL) gr.push(`Die lange ${sp === "rad" ? "Einheit" : "Laufeinheit"} dieser Woche ist mit ${wl} vom ${V83.wt(lg.date)} (${dauerT(lg.dauer)}) eigentlich gemacht: «${nl.titel}» reicht auch.`);
        const mitL = (L) => (oL ? (sp === "lauf" ? [oL].concat(L) : L.concat(oL)) : L);
        vorschlag("ueberschuss", b.t, b.U, `${b.t.date === h ? "Heute" : V83.wt(b.t.date)}: «${b.U.titel}» ${oL ? "kürzen oder locker" : `auf ${dauerT(neu)} kürzen`}?`, gr, mitL(
          [{ art: "kuerzen", titel: `«${b.U.titel}» ${dauerT(neu)} statt ${dauerT(b.U.dauer)}`, aktionen: [{ art: "dauer", date: b.t.date, uid: b.U.uid, dauer: neu }],
            rueck: [{ art: "dauer", date: b.t.date, uid: b.U.uid, dauer: b.U.dauer }], markiert: [{ date: b.t.date, uid: b.U.uid, vorher: `gekürzt, statt ${dauerT(b.U.dauer)}` }] }]));
      }
    }
    if (aus || WB) out.geprueft.push(aus ? `gestern ${aus} Schlüsseleinheit${aus === 1 ? "" : "en"} ausgefallen` : ueberHin ? "Woche bisher über Mein Plan" : "Woche bisher wie geplant oder nichts zu verlängern");

    // 3) Zeit: an einem Tag weniger Zeit als geplant (gilt für festgehaltene Wochen; eine automatisch verteilte Woche passt sich selbst an)
    let knapp = 0;
    for (const t of T) {
      if (t.vorbei || t.date < h || t.gesperrt || t.rennen || !t.verf || !isNum(t.verf.min)) continue;
      const s = summe(t.einheiten); if (s <= t.verf.min + V83.TOLERANZ) continue;
      knapp++;
      if (t.date === h && (t.erledigt || []).length) continue;
      const o = kurz(t); if (!o) { out.hinweise.push(`${V83.wt(t.date)}: ${dauerT(s)} geplant, ${dauerT(t.verf.min)} Zeit – die festen Einheiten (gesperrt, Test, Kurs, Krafttraining) brauchen die Zeit schon; ändern im Tagesblatt.`); continue; }
      const U = (t.plan && t.plan.length ? t.plan : t.einheiten).filter((e) => !fest(e)).sort((a, b) => b.dauer - a.dauer)[0];
      vorschlag("zeit", t, U, `${t.date === h ? "Heute" : V83.wt(t.date)}: ${dauerT(t.verf.min)} Zeit, ${dauerT(s)} geplant`,
        [`Kurzfassung derselben Sportart statt Verschieben – so landen keine zwei langen Einheiten auf einem Tag.`], [o]);
    }
    out.geprueft.push(knapp ? `Verfügbarkeit: ${knapp} ${knapp === 1 ? "Tag" : "Tage"} knapp` : "Plan passt zur Verfügbarkeit");

    // 4) Nachholen: eine von der Ampel gelockerte Schlüsseleinheit (V74 ampel-plan-1.2) – nur als Vorschlag
    for (const t of T) {
      const NA = t.ampel && Array.isArray(t.ampel.nachholen) ? t.ampel.nachholen.filter((x) => x && x.vorschlag) : [];
      for (const x of NA) {
        const z = T[idx.get(x.nach)]; if (!z || z.date <= h || z.gesperrt || z.vorbei) continue;
        const X = z.einheiten.find((e) => e.uid === x.ziel.uid); if (!X || X.gesperrt) continue;
        const s = Object.assign({}, x.spec, { uid: X.uid });
        if (X.uhrzeit && !s.uhrzeit) s.uhrzeit = X.uhrzeit;
        if (V66.einheitPruefen(s)) continue;
        const id = `co-${t.date}-nachholen-${x.von_uid}`;
        if (entschieden.has(id)) continue;
        out.vorschlaege.push({ id, anlass: "nachholen", date: t.date, uid: x.von_uid, mo: z.mo, titel: `«${x.titel}» vom ${V83.wt(t.date)} am ${V83.wt(z.date)} nachholen?`,
          grund: [`Die Ampel hat sie am ${V83.wt(t.date)} gelockert. Am ${V83.wt(z.date)} passt sie an die Stelle von «${X.titel}» (${dauerT(X.dauer)}): keine harte Einheit daneben, genug Zeit.`,
            "Nur wenn du dich frisch fühlst – an jenem Morgen entscheidet wieder die Ampel."],
          optionen: [{ art: "nachholen", titel: `«${x.einheit.titel}» ${dauerT(x.einheit.dauer)} am ${V83.wt(z.date)} statt «${X.titel}»`,
            aktionen: [{ art: "ersetzen", date: z.date, uid: X.uid, einheit: s }], rueck: [{ art: "ersetzen", date: z.date, uid: X.uid, einheit: V83.spec(X) }],
            markiert: [{ date: z.date, uid: X.uid, vorher: `nachgeholt statt «${X.titel}»` }] }] });
      }
    }
    out.vorschlaege.sort((a, b) => a.date.localeCompare(b.date) || ANLASS.indexOf(a.anlass) - ANLASS.indexOf(b.anlass));
    for (const p of out.vorschlaege) for (const o of p.optionen) { try { o.detail = V83.beschreibe(o, T, L.skalen); } catch (err) { o.detail = []; } }   // anpassung-genau-1.0
    return out;
  };

  /* ---------------- Entscheid (Eingabe «tagescoach» → coach_entscheide) ---------------- */
  const UID = /^[A-Za-z0-9_.:-]{1,80}$/;
  const ID = /^co-(\d{4}-\d{2}-\d{2})-(morgen|last|zeit|nachholen|ausgefallen|schmerz|umfang|gang|ueberschuss)-([A-Za-z0-9_.:-]{1,80})$/;
  V83.STATUS = ["angenommen", "abgelehnt", "zurueck"];
  /** Entscheid zu einem Vorschlag. p = Vorschlag, o = { status, option (Index), jetzt } → Eintrag */
  V83.eintrag = function (p, o) {
    o = o || {};
    const opt = p.optionen[o.option || 0] || p.optionen[0], e = { id: p.id, v: V83.VERSIONS.coach, status: o.status || "abgelehnt", am: o.jetzt || new Date().toISOString(),
      date: p.date, anlass: p.anlass, titel: String(p.titel).slice(0, 200) };
    if (e.status === "angenommen") { e.art = opt.art; e.woche = p.mo; e.option = String(opt.titel).slice(0, 200); e.rueck = opt.rueck; e.markiert = opt.markiert || []; }
    return e;
  };
  const aktionPruefen = (a) => {
    if (!a || typeof a !== "object" || !AKTIONEN.includes(a.art)) return "unbekannte Änderung";
    if (!ISO.test(String(a.date || ""))) return "Änderung ohne Datum";
    if (a.art !== "hinzufuegen" && !UID.test(String(a.uid || ""))) return "Änderung ohne Einheit";
    if (a.art === "verschieben" && !ISO.test(String(a.nach || ""))) return "Verschieben ohne Ziel";
    if (a.art === "dauer" && !(Number.isInteger(a.dauer) && a.dauer >= 5 && a.dauer <= 600)) return "Dauer 5–600 min";
    if ((a.art === "ersetzen" || a.art === "hinzufuegen") && (!a.einheit || typeof a.einheit !== "object" || V66.einheitPruefen(Object.assign({ uid: "x" }, a.einheit)))) return "ungültige Einheit";
    return null;
  };
  /** Prüft einen Entscheid (gleiche Regeln wie tools/tagescoach.py) → Fehlertext oder null. */
  V83.eintragPruefen = function (e) {
    if (!e || typeof e !== "object") return "kein Eintrag";
    const m = ID.exec(String(e.id || "")); if (!m) return "ID «co-<Datum>-<Anlass>-<Einheit>»";
    if (e.date !== m[1] || e.anlass !== m[2]) return "Datum oder Anlass passt nicht zur ID";
    if (!V83.STATUS.includes(e.status)) return "unbekannter Status";
    if (typeof e.am !== "string" || isNaN(Date.parse(e.am))) return "ohne Zeitpunkt";
    if (typeof e.titel !== "string" || !e.titel || e.titel.length > 200) return "Titel 1–200 Zeichen";
    if (e.status === "angenommen") {
      if (!ARTEN.includes(e.art)) return "unbekannte Art";
      if (!ISO.test(String(e.woche || "")) || montag(e.woche) !== e.woche) return "Woche (Montag) fehlt";
      if (!Array.isArray(e.rueck) || !e.rueck.length || e.rueck.length > 8) return "Rückweg fehlt";
      for (const a of e.rueck) { const f = aktionPruefen(a); if (f) return "Rückweg: " + f; }
      if (!Array.isArray(e.markiert) || e.markiert.length > 8 || e.markiert.some((x) => !x || !ISO.test(String(x.date || "")) || !UID.test(String(x.uid || "")) || typeof x.vorher !== "string" || x.vorher.length > 200)) return "Markierung ungültig";
    }
    return null;
  };
  V83.aktionPruefen = aktionPruefen;
  /** Entscheide aus mehreren Listen (Daten, darüber das Gerät; der spätere Zeitpunkt gewinnt) → Map id → Eintrag. */
  V83.entscheide = function (...listen) {
    const m = new Map();
    for (const L of listen) for (const e of L || []) if (e && !V83.eintragPruefen(e)) { const a = m.get(e.id); if (!a || String(e.am) >= String(a.am)) m.set(e.id, e); }
    return m;
  };
  /** Markierung einer Einheit aus angenommenen Entscheiden (gekennzeichnet gegenüber dem ursprünglichen Plan) → Text oder null. */
  V83.marke = function (entscheide, date, uid) {
    for (const e of entscheide instanceof Map ? entscheide.values() : entscheide || []) {
      if (!e || e.status !== "angenommen") continue;
      const x = (e.markiert || []).find((y) => y.date === date && y.uid === uid);
      if (x) return x.vorher;
    }
    return null;
  };
  return V83;
});
