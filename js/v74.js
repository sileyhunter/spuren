/* Ironman Notebook V7.4 – Etappe 6 «Ampel passt das Training an» (ampel-plan-1.0), Rechenlogik ohne DOM.
   Auftrag V7.3 «wie enduco» (16.11.2026), Etappe 6, freigegeben am 17.11.2026; die Regeln sind eigene Festlegungen (Wissen, Kapitel «erholung»).
   - Entscheid je Tag aus der Ampel (readiness-2.1): «bereit», «normal» und «nicht beurteilbar» = wie geplant; «vorsichtig» = keine harten und
     keine mittleren Abschnitte (lockere Einheit derselben Sportart; lange Einheiten höchstens zwei Drittel); Krankheitszeichen = Ruhetag.
     Ohne Morgenwerte von heute (Schlaf oder HRV der Nacht) zählt nur der Check-in.
   - Nachholen (seit ampel-plan-1.2 nur als Vorschlag): für eine Schlüsseleinheit, die locker wurde, sucht die Schicht den nächsten passenden kommenden
     Tag derselben Woche (an Stelle einer lockeren Einheit derselben Sportart, keine harte Einheit daneben bzw. am selben Tag, nicht am Tag vor einem
     Test oder Rennen, nicht an gesperrten Tagen, nur mit genug Zeit) und meldet ihn; eingeplant wird erst, wenn du den Vorschlag des Tagescoaches
     annimmst (js/v83.js). In Rennwochen und nach Krankheitszeichen kein Vorschlag; passt kein Tag, entfällt sie – gemeldet, nie still.
   - Gesperrte Einheiten und Tage bleiben unverändert (nur Hinweis). «Trotzdem wie geplant» gilt je Tag.
   - Gespeichert wird je Tag nur der Entscheid (Eingabe «ampel» → ampel_anpassung); die Schicht wird beim Zeichnen angewendet, Mein Plan bleibt.
   Die Schicht macht eine Einheit nur leichter oder kürzer, nie härter oder länger, und nie zu einer anderen Sportart. */
(function (root, factory) {
  const node = typeof module === "object" && module.exports;
  const V74 = factory(node ? require("./v64.js") : root && root.V64, node ? require("./v66.js") : root && root.V66);
  if (node) module.exports = V74;
  if (root) root.V74 = V74;
})(typeof window !== "undefined" ? window : null, function (V64, V66) {
  "use strict";
  const ZEIT = typeof module === "object" && module.exports ? require("./zeit.js") : window.ZEIT;   // V9.29.0 zeitformat-1.0
  const V74 = { VERSIONS: { ampelplan: "ampel-plan-1.3", erholungAuto: "erholung-auto-1.0", erholungZurueck: "erholung-zurueck-1.0", nachKrank: "nach-krank-1.0", krankVoraus: "krank-voraus-1.0", kraftAmpel: "kraft-ampel-1.0" } };            // 1.3 (V9.8, checkin-anpassung-1.0): «vorsichtig» ist ein Vorschlag – wirkt erst nach «Akzeptieren»            // 1.1 (V7.6.1): kein Nachholen von Rad oder Laufen am Tag nach einem Krafttraining
                                                                        // 1.2 (V8.3): Nachholen nur noch als Vorschlag (Tagescoach, js/v83.js), nie von selbst
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
  const add = (iso, n) => { const d = new Date(Date.parse(iso + "T12:00:00Z") + n * 864e5); return d.toISOString().slice(0, 10); };

  /* ---------------- Festlegungen (eigene, ampel-plan-1.0) ---------------- */
  V74.LANG_AB = 90;            // Einheiten über 90 min (oder der Art «lang») gelten als lang
  V74.ANTEIL = 2 / 3;          // lange Einheiten bei «vorsichtig» höchstens zwei Drittel der Dauer
  V74.SERIE = 3;               // ab dem dritten Tag «vorsichtig» in Folge: «Woche anpassen?»
  V74.STATUS = ["wie_geplant", "vorsichtig", "krank"];
  V74.AMPEL = ["bereit", "normal", "vorsichtig", "nicht beurteilbar"];
  const LOCKER = { rad: "rad_locker", lauf: "lauf_locker", schwimm: "schwimm_locker" };
  const OHNE_RT = { rad_lang_rt: "rad_lang", lauf_lang_rt: "lauf_lang" };
  const TEST_MIN = { rad: 60, lauf: 40, schwimm: 45 };          // statt eines Tests: locker, höchstens so lang (wie vor einem Stufentest)
  const HART_K = new Set(["z3", "z3o", "vo2", "css", "renntempo", "test"]);   // Abschnitte, die bei «vorsichtig» wegfallen (mittel und hart)
  const WT = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
  V74.wochentag = (iso) => WT[(new Date(Date.parse(iso + "T12:00:00Z")).getUTCDay() + 6) % 7];

  /* ---------------- Entscheid je Tag ---------------- */
  /** Liegen die Morgenwerte von heute vor (Schlaf oder HRV der letzten Nacht)? Vorher zählt nur der Check-in. */
  V74.morgenwerte = (days, datum) => (days || []).some((d) => d && d.date === datum && ((isNum(d.sleepH) && d.sleepH > 0) || (isNum(d.hrv) && d.hrv > 0)));
  /** Entscheid aus der Ampel (FK.readiness) → { v, date, status «wie_geplant»|«vorsichtig»|«krank», ampel, gruende, morgenwerte, hinweis }.
   *  opt = { morgenwerte (bool), datum }. Ohne Morgenwerte zählt nur der Check-in: Krankheitszeichen = «krank», Befinden «belastet» = «vorsichtig». */
  V74.NACH_KRANK = "Gestern Krankheitszeichen angegeben – heute locker wieder einsteigen";
  // V9.99.119 krank-folgetage-1.0 (Prüfung 21.12.2026; IOC-Konsens zu Atemwegsinfekten, Schwellnus u. a., BJSM 2022: mit Fieber oder Zeichen unterhalb des Halses pausieren, Rückkehr erst nach dem Abklingen und
  // stufenweise): Fieber und Magen-Darm sind schwer – die Pause gilt auch an den Folgetagen, bis ein Check-in beschwerdefrei ist, danach 2–3 Tage nur locker und ohne Kraft. Nur Erkältung oder
  // Halsweh: heute locker statt hart (ein Vorschlag wie bei «vorsichtig», kein Ruhetag). Verletzung bleibt wie bisher («Status» im Profil, Etappe 3 der Prüfung).
  V74.SCHWER = ["Fieber", "Magen-Darm"];
  V74.LEICHT = ["Erkältung", "Halsweh"];
  V74.NACH_SCHWER = "Nach Fieber oder Magen-Darm – noch 2–3 Tage nur locker und ohne Kraft";
  V74.KRANK_FENSTER = 5;                                                 // so viele Tage zurück zählt der letzte Check-in mit Krankheitszeichen
  V74.FREI_TAGE = 2;                                                     // ab dem ersten beschwerdefreien Check-in: dieser Tag und zwei weitere nur locker
  const tageZw = (a, b) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 864e5);
  /** Letzter Check-in mit Krankheitszeichen in den Tagen vor d → { date, tage (seit dann), schwer (Fieber/Magen-Darm im Fenster), frei (seither ein Check-in ohne Zeichen, bis d eingeschlossen), freiAb, zeichen } oder null. */
  V74.krankSeit = function (befinden, d, max) {
    const B = (befinden || []).filter((x) => x && ISO_RE.test(String(x.date))), von = add(d, -(max || V74.KRANK_FENSTER));
    const zeichen = (x) => (Array.isArray(x.krank) ? x.krank : []);
    const sym = B.filter((x) => x.date < d && x.date >= von && zeichen(x).length).sort((a, b) => (a.date < b.date ? 1 : -1));
    if (!sym.length) return null;
    const L = sym[0], freiAb = B.filter((x) => x.date > L.date && x.date <= d && !zeichen(x).length).map((x) => x.date).sort()[0] || null;
    return { date: L.date, tage: tageZw(L.date, d), schwer: sym.some((x) => zeichen(x).some((z) => V74.SCHWER.includes(z))), frei: !!freiAb, freiAb, zeichen: zeichen(L).slice() };
  };
  /** V9.99.139 krank-voraus-1.0 (Rest aus der Plan-Prüfung 21.12.2026, 1.1): bis dahin galt die Pause nur von Tag zu Tag, der Kalender zeigte für morgen weiter die harte Einheit.
   *  → { art: "melden", seit, liste } – Fieber oder Magen-Darm, noch kein beschwerdefreier Check-in, Status «Aktiv» und in den nächsten Tagen ist etwas geplant: die Seite bietet den Status «Krank» an;
   *  → { art: "gesund", seit } – Status «Krank» und der Check-in von heute ist ohne Krankheitszeichen: die Seite bietet «Aktiv» an; sonst null. Nur eine Frage, sie ändert nichts.
   *  o = { heute, status: { art, ab }, befinden, naechste: [{ date, titel, dauer }], nein (Tag, an dem mit Nein geantwortet wurde) } */
  V74.krankFrage = function (o) {
    if (!o || !ISO_RE.test(String(o.heute)) || o.nein === o.heute) return null;
    const art = (o.status && o.status.art) || "aktiv", b = (o.befinden || []).find((x) => x && x.date === o.heute) || null, Z = b && Array.isArray(b.krank) ? b.krank : [];
    if (art === "krank") return b && !Z.length ? { art: "gesund", seit: o.status.ab || null } : null;
    if (art !== "aktiv" || !Array.isArray(o.naechste) || !o.naechste.length) return null;
    if (Z.some((z) => V74.SCHWER.includes(z))) return { art: "melden", seit: o.heute, liste: o.naechste };
    const ks = V74.krankSeit(o.befinden, o.heute);
    return ks && ks.schwer && !ks.frei ? { art: "melden", seit: ks.date, liste: o.naechste } : null;
  };
  V74.entscheid = function (r, opt) {
    const o = opt || {}, mw = !!o.morgenwerte;
    const out = { v: V74.VERSIONS.ampelplan, date: (r && r.datum) || o.datum || null, status: "wie_geplant", ampel: r ? r.status : "nicht beurteilbar",
      gruende: [], morgenwerte: mw, hinweis: null };
    if (!r) { out.hinweis = "Ampel nicht berechenbar – wie geplant"; return out; }
    const ind = r.indikatoren || {}, krank = ind.krank && Array.isArray(ind.krank.zeichen) ? ind.krank.zeichen : null, A = r.alle_gruende || [];
    if (krank && krank.length) {
      out.zeichen = krank.slice();
      if (krank.every((z) => V74.LEICHT.includes(z))) {                    // nur Erkältung oder Halsweh: locker statt hart (Vorschlag), kein Ruhetag
        out.status = "vorsichtig"; out.leicht = true; out.gruende = [`Krankheitszeichen angegeben (${krank.join(", ")}) – heute locker statt hart`];
        out.hinweis = "Nur locker und kurz. Bei Fieber, Husten, Brustschmerz oder Gliederschmerzen pausieren und den Check-in mit diesen Zeichen ergänzen.";
        return out;
      }
      out.status = "krank"; out.gruende = [`Krankheitszeichen angegeben (${krank.join(", ")})`];
      out.schwer = krank.some((z) => V74.SCHWER.includes(z));
      out.hinweis = out.schwer ? "Ruhetag. Die Pause gilt auch an den nächsten Tagen, bis ein Check-in beschwerdefrei ist; danach 2–3 Tage nur locker und ohne Kraft. Bei Fieber ärztlich abklären."
        : "Ruhetag. Bei Fieber oder allgemeinen Symptomen pausieren und ärztlich abklären.";
      return out;
    }
    // V9.99.119 krank-folgetage-1.0: nach Fieber oder Magen-Darm bleibt die Pause, bis ein Check-in beschwerdefrei ist; danach 2–3 Tage nur locker und ohne Kraft
    const ks = o.krankSeit || null;
    if (ks && ks.schwer) {
      if (!ks.frei) {
        out.status = "krank"; out.schwer = true; out.pauseFolge = true;
        out.gruende = [`Fieber oder Magen-Darm (vor ${ks.tage} Tag${ks.tage === 1 ? "" : "en"}) – Pause, bis ein Check-in beschwerdefrei ist`];
        out.hinweis = "Ruhetag. Sobald du im Check-in keine Krankheitszeichen mehr angibst, geht es mit 2–3 lockeren Tagen ohne Kraft weiter («Trotzdem wie geplant» gilt nur für heute).";
        return out;
      }
      if (o.datum && ks.freiAb && tageZw(ks.freiAb, o.datum) <= V74.FREI_TAGE) {
        out.status = "vorsichtig"; out.ohneKraft = true; out.gruende = [V74.NACH_SCHWER];
        if (!mw) out.hinweis = "Morgenwerte von heute fehlen noch – bis dahin zählt nur der Check-in.";
        return out;
      }
    }
    // V9.89.0 nach-krank-1.0: der Tag nach Krankheitszeichen ist «vorsichtig» (ein Vorschlag: Akzeptieren oder Ignorieren wie sonst bei «vorsichtig») – nach Fieber oder Infekt
    // nicht gleich wieder hart; zählt nicht zur Serie für «Woche anpassen?» (V74.serie), die nur echte Signale zählt
    if (o.gesternKrank || (ks && !ks.schwer && ks.tage === 1)) {
      out.status = "vorsichtig"; out.gruende = [V74.NACH_KRANK];
      if (mw && r.status === "vorsichtig") out.gruende = out.gruende.concat(A.filter((x) => x.w >= 4).map((x) => x.txt).slice(0, 2));
      if (!mw) out.hinweis = "Morgenwerte von heute fehlen noch – bis dahin zählt nur der Check-in.";
      return out;
    }
    if (!mw) {
      if (ind.befinden && ind.befinden.status === "belastet") { out.status = "vorsichtig"; out.gruende = A.filter((x) => x.kind === "befinden" && x.w >= 4).map((x) => x.txt).slice(0, 2); }
      out.hinweis = "Morgenwerte von heute fehlen noch – bis dahin zählt nur der Check-in.";
      return out;
    }
    if (r.status === "vorsichtig") { out.status = "vorsichtig"; out.gruende = A.filter((x) => x.w >= 4).map((x) => x.txt).slice(0, 4); }
    else if (r.status === "normal") out.hinweis = "Wie geplant; bei harten Einheiten auf das Gefühl achten.";
    else if (r.status === "nicht beurteilbar") out.hinweis = "Zu wenig Morgenwerte für ein Urteil – der Check-in entscheidet.";
    return out;
  };

  /* ---------------- Einheiten ---------------- */
  const teilKeys = (e) => (e && Array.isArray(e.teile) ? e.teile.map((t) => t[0]) : []);
  /** Hat die Einheit mittlere oder harte Abschnitte (oder ist sie ein Test)? Bibliothek: Stufe aus den Zielen bzw. dem Titel, unbekannt = ja. */
  V74.istHart = (e) => !!e && (e.art === "test" || !!e.test || (e.art === "bibliothek" ? e.stufe !== "locker" : teilKeys(e).some((k) => HART_K.has(k))));
  /** Wird eine ausgefallene Einheit nachgeholt? Nur Schlüsseleinheiten (Rad, Laufen, CSS) und harte Workouts aus der Bibliothek – keine Tests
   *  (die stehen im Testkalender), keine Aktivierung, keine langen Einheiten (die werden nur kürzer). */
  V74.nachholbar = (e) => !!e && !e.test && e.art !== "test" && e.id !== "aktivierung"
    && (e.art === "bibliothek" ? ["alles", "schwelle"].includes(e.stufe) : !!e.schluessel || e.art === "schluessel_s");
  const kurz = (e) => (e ? { id: e.id || null, titel: e.titel, dauer: e.dauer, sport: e.sport } : null);
  /** Lockere Fassung einer Einheit bei «vorsichtig» → neue Einheit mit `ampel` { von, grund } oder null (bleibt, wie sie ist).
   *  Gleiche Sportart, gleiche Uhrzeit und Metrik; Intensität nur locker; lange Einheiten höchstens zwei Drittel. ctx = { phase, css_s }. */
  V74.locker = function (e, ctx) {
    // V7.7 aktivitaet-plan-1.0: Aktivität draussen bei «vorsichtig» höchstens zwei Drittel der Dauer (ab 90 min) und nur Z1
    if (e && !e.gesperrt && e.art === "draussen" && e.spec) {
      const gr = []; let d = e.dauer;
      if (d > V74.LANG_AB) { const k = Math.max(60, Math.floor((d * V74.ANTEIL) / 15) * 15); if (k < d) { d = k; gr.push(`auf zwei Drittel gekürzt (${ZEIT.min(d)})`); } }
      if (e.zone !== "z1") gr.push("nur Z1");
      if (!gr.length) return null;
      const n = V66.einheit(Object.assign({}, e.spec, { dauer: d, zone: "z1" }), ctx || {});
      if (!n) return null;
      n.titel += " (Ampel)"; n.ablauf = [`Ampel: statt «${e.titel}» (${ZEIT.min(e.dauer)})`].concat(n.ablauf || []); n.ampel = { von: kurz(e), grund: gr };
      return n;
    }
    if (!e || e.gesperrt || !LOCKER[e.sport] || e.id === "schwimm_kurs") return null;      // Kraft, Mobility und der Schwimmkurs bleiben
    let id = null, d = isNum(e.dauer) ? e.dauer : null; const gr = [];
    if (!isNum(d)) return null;
    if (e.art === "test" || e.test) {
      id = LOCKER[e.sport]; d = Math.min(d, TEST_MIN[e.sport]);
      gr.push("kein Test heute: müde gemessen gibt falsche Werte – den Termin im Testkalender verschieben");
    } else if (V74.istHart(e)) {
      id = OHNE_RT[e.id] || LOCKER[e.sport];
      gr.push(e.art === "bibliothek" ? (e.stufe === "offen" ? "Enduco-Workout mit unbekannter Intensität: locker" : "Enduco-Workout: locker")
        : OHNE_RT[e.id] ? "ohne Renntempo-Abschnitte" : "ohne harte und mittlere Abschnitte");
    }
    if (e.art === "lang" || d > V74.LANG_AB) {
      const k = Math.max(5, Math.floor((d * V74.ANTEIL) / 5) * 5);
      if (k < d) { d = k; gr.push(`auf zwei Drittel gekürzt (${ZEIT.min(d)})`); if (!id) id = e.art === "bibliothek" ? LOCKER[e.sport] : e.id; }
    }
    if (!id) return null;
    const B = V66.bereich(id);
    if (B && !B.fest && d < B.min) id = LOCKER[e.sport];                // lange Vorlage unter ihrer kürzesten Dauer: lockere Einheit
    const spec = { uid: e.uid, vorlage: id, dauer: d, quelle: e.quelle === "bibliothek" ? "eigen" : e.quelle || "vorschlag" };
    for (const k of ["uhrzeit", "metrik", "drinnen", "pool"]) if (e[k] != null && e[k] !== false) spec[k] = e[k];   // V7.5: auch die Bahnlänge der Einheit
    const n = V66.einheit(spec, ctx || {});
    if (!n) return null;
    n.titel += " (Ampel)";                                              // auch auf der Uhr sichtbar: «IN · Rad locker (Ampel)»
    n.ablauf = [`Ampel: statt «${e.titel}» (${ZEIT.min(e.dauer)})`].concat(n.ablauf || []);
    n.ampel = { von: kurz(e), grund: gr };
    return n;
  };

  /** V9.99.122 kraft-ampel-1.0 (Plan-Prüfung 21.12.2026, 3.2): bei «vorsichtig» blieben die 90 min Kraft stehen, obwohl Rad und Lauf locker wurden. Jetzt gehört die Kraft zum Vorschlag:
   *  leichter = halbe Dauer (auf 15 min abgerundet, mindestens 30 min). Gleicher Tag, gleiche Uhrzeit; wie jede Ampel-Änderung wirkt es erst nach «Akzeptieren» (der Coach fragt immer). → neue Einheit oder null. */
  V74.KRAFT_ANTEIL = 0.5; V74.KRAFT_MIN = 30;
  V74.kraftLeichter = function (e, ctx) {
    if (!e || e.gesperrt || e.sport !== "kraft" || e.ampel || !isNum(e.dauer)) return null;
    const d = Math.max(V74.KRAFT_MIN, Math.floor((e.dauer * V74.KRAFT_ANTEIL) / 15) * 15);
    if (d >= e.dauer) return null;
    const spec = Object.assign({}, e.spec || { vorlage: "kraft" }, { uid: e.uid, vorlage: "kraft", dauer: d, quelle: e.quelle || "vorschlag" });
    if (e.uhrzeit) spec.uhrzeit = e.uhrzeit;
    const n = V66.einheit(spec, ctx || {});
    if (!n) return null;
    for (const k of ["kraft_plan", "kraft_auto", "notiz", "wissen", "zweck"]) if (e[k] !== undefined) n[k] = e[k];
    n.spec = spec;
    n.titel += " (Ampel)";
    n.ablauf = [`Ampel: statt «${e.titel}» (${ZEIT.min(e.dauer)}) leichter – ${ZEIT.min(d)} (kraft-ampel-1.0)`].concat(n.ablauf || []);
    n.ampel = { von: kurz(e), grund: [`leichter: halbe Dauer (${ZEIT.min(d)})`] };
    return n;
  };

  /* ---------------- Woche ---------------- */
  const land = (x) => x.sport === "rad" || x.sport === "lauf";
  const stoert = (a, b) => a.sport === b.sport || (land(a) && land(b));          // wie verfuegbarkeit-1.0: harte Einheiten an Land stören sich
  const hartAmTag = (x) => V74.nachholbar(x);                                   // eine wieder gelockerte Einheit ist keine harte mehr
  const istTest = (x) => x.art === "test" || !!x.test;
  /**
   * Mein Plan einer Woche mit der Ampel-Schicht (was galt bzw. gilt). w = Woche aus V66.meinPlan; stand(date) → { status, gruende, hinweis,
   * trotzdem } oder null (kein Entscheid: wie geplant); opt = { ctx: { phase, css_s } (Einheiten), verf: Verfügbarkeit (V66.verfuegbarkeit) }.
   * → neue Woche; Tage mit Entscheid tragen `ampel` = { status, gruende, hinweis, trotzdem, geaendert [{uid, von, nach, grund}],
   *   nachholen [{titel, nach, dauer, vorschlag: true, von_uid, ziel {uid, titel, dauer}, einheit {titel, dauer, sport}, spec}], weg [{titel, grund}],
   *   gesperrt [Titel] }. ampel-plan-1.2: nachgeholt wird nie von selbst – nachholen nennt nur den passenden Tag (Vorschlag). Ohne Wirkung: w.
   */
  V74.woche = function (w, stand, opt) {
    if (!w || !Array.isArray(w.tage) || typeof stand !== "function") return w;
    const o = opt || {}, ctx = o.ctx || {};
    const S = w.tage.map((t) => { try { return stand(t.date) || null; } catch (e) { return null; } });
    if (!S.some((s) => s && (s.status === "vorsichtig" || s.status === "krank"))) return w;
    const rennwoche = w.tage.some((t) => t.rennen);
    const tage = w.tage.map((t) => Object.assign({}, t, { einheiten: (t.einheiten || []).slice() }));
    const info = (i) => {
      const s = S[i] || {};
      if (!tage[i].ampel) tage[i].ampel = { v: V74.VERSIONS.ampelplan, status: s.status || "wie_geplant", ampel: s.ampel || null, gruende: (s.gruende || []).slice(),
        hinweis: s.hinweis || null, trotzdem: !!s.trotzdem, offen: !!s.offen, geaendert: [], nachholen: [], weg: [], gesperrt: [] };
      return tage[i].ampel;
    };
    // Platz für eine nachgeholte Einheit H an Tag i: Index der lockeren Einheit derselben Sportart, die sie ersetzt, oder −1
    const reserviert = new Map();                                           // Tag → vorgeschlagene Einheit (zählt für die Nachbartage als hart)
    const mitRes = (k) => (tage[k] ? tage[k].einheiten.concat(reserviert.has(k) ? [reserviert.get(k)] : []) : []);
    const platz = (i, H) => {
      const t = tage[i], nach = tage[i + 1];
      if (S[i] || reserviert.has(i)) return -1;                             // nur kommende Tage (ohne Entscheid), je Tag ein Vorschlag
      if (t.rennen || t.gesperrt || t.einheiten.some(istTest)) return -1;
      if (nach && (nach.rennen || nach.einheiten.some(istTest))) return -1;                       // nicht am Tag vor einem Test oder Rennen
      const vor = tage[i - 1];                                                                    // V7.6 kraft-plan-1.1: nicht am Tag nach einem Krafttraining (Rad, Laufen)
      if (vor && (H.sport === "rad" || H.sport === "lauf") && vor.einheiten.some((x) => x.sport === "kraft")) return -1;
      // V7.7 aktivitaet-plan-1.0: nicht am Tag einer Aktivität draussen, als Rad- oder Laufeinheit nicht neben einer ab 2 h
      if (t.einheiten.some((x) => x.art === "draussen")) return -1;
      if ((H.sport === "rad" || H.sport === "lauf") && ((vor && vor.einheiten.some(V66.draussenBindet)) || (nach && nach.einheiten.some(V66.draussenVortag)))) return -1;
      for (const k of [i - 1, i, i + 1]) { if (mitRes(k).some((x) => hartAmTag(x) && stoert(x, H))) return -1; }
      const j = t.einheiten.findIndex((x) => x.sport === H.sport && (x.id === LOCKER[x.sport] || (V66.grundForm && V66.grundForm(x.id))) && !x.gesperrt && x.quelle !== "bibliothek" && !x.ampel);
      if (j < 0) return -1;
      if (land(H) && t.einheiten.some((x) => x.art === "lang" && land(x))) return -1;                 // V9.99.146 hart-nicht-neben-lang-1.0: nie auf den Tag des langen Laufs oder der langen Ausfahrt
      const v = o.verf ? o.verf(t.date) : null;
      if (v) {
        if (Array.isArray(v.sport) && !v.sport.includes(H.sport)) return -1;
        const sum = t.einheiten.reduce((s, x) => s + (x.dauer || 0), 0) - (t.einheiten[j].dauer || 0) + (H.dauer || 0);
        if (isNum(v.min) && sum > v.min) return -1;
      }
      return j;
    };
    // Die nachgeholte Einheit passt in die Dauer der ersetzten (nie länger): sonst ihre kurze Fassung, sonst nicht an diesem Tag
    const passend = (H, X) => {
      if (!isNum(H.dauer) || !isNum(X.dauer)) return null;
      if (H.dauer <= X.dauer) return H;
      if (H.art === "bibliothek" || !V64.BAUSTEINE[H.id]) return null;
      const spec = { uid: H.uid, vorlage: H.id, dauer: X.dauer, quelle: H.quelle || "vorschlag" };
      for (const k of ["metrik", "drinnen"]) if (H[k] != null && H[k] !== false) spec[k] = H[k];
      const k = V66.einheit(spec, ctx);
      return k && k.dauer <= X.dauer && V74.nachholbar(k) ? k : null;
    };
    const specVon = (P) => {                                                // gespeicherte Form der vorgeschlagenen Einheit (für V66.aendern «ersetzen»)
      if (P.art === "bibliothek") return { quelle: "bibliothek", wid: P.wid, sport: P.sport, titel: P.titel, dauer: P.dauer };
      const s = { vorlage: P.id, dauer: P.dauer, quelle: "eigen" };
      for (const k of ["metrik"]) if (P[k] != null && P[k] !== false) s[k] = P[k];
      if (P.drinnen_fest) s.drinnen = !!P.drinnen;
      return s;
    };
    const offen = [];                                                       // ausgefallene Schlüsseleinheiten { e, von, i }
    for (let i = 0; i < tage.length; i++) {
      const t = tage[i];
      for (const q of offen.slice()) {                                      // a) passender kommender Tag zum Nachholen – nur als Vorschlag (ampel-plan-1.2)
        const j = platz(i, q.e); if (j < 0) continue;
        const X = t.einheiten[j], P = passend(q.e, X); if (!P) continue;
        reserviert.set(i, P);
        offen.splice(offen.indexOf(q), 1);
        info(q.i).nachholen.push({ titel: q.e.titel, nach: t.date, dauer: P.dauer, vorschlag: true, von_uid: q.e.uid,
          ziel: { uid: X.uid, titel: X.titel, dauer: X.dauer }, einheit: { titel: P.titel, dauer: P.dauer, sport: P.sport }, spec: specVon(P) });
      }
      const s = S[i];                                                       // b) Entscheid dieses Tages
      if (!s || (s.status !== "vorsichtig" && s.status !== "krank")) continue;
      const A = info(i);
      if (s.trotzdem) continue;                                             // «Trotzdem wie geplant»: dieser Tag bleibt
      if (t.gesperrt) { A.gesperrt = t.einheiten.map((e) => e.titel); continue; }
      if (s.status === "krank") {
        const bleibt = t.einheiten.filter((e) => e.gesperrt);
        for (const e of t.einheiten) if (!e.gesperrt) A.geaendert.push({ uid: e.uid, von: kurz(e), nach: null, grund: ["Ruhetag (Krankheitszeichen)"] });
        A.gesperrt = bleibt.map((e) => e.titel);
        t.einheiten = bleibt;
        if (!bleibt.length) { t.ruhetag = true; t.notiz = "Ruhetag (Krankheitszeichen)"; }
        continue;                                                           // nach Krankheitszeichen wird nichts nachgeholt
      }
      if (s.ohneKraft) {                                                    // V9.99.119 krank-folgetage-1.0: nach Fieber oder Magen-Darm 2–3 Tage ohne Kraft
        for (const e of t.einheiten) if (!e.gesperrt && e.sport === "kraft") A.geaendert.push({ uid: e.uid, von: kurz(e), nach: null, grund: ["nach Fieber oder Magen-Darm: ohne Kraft"] });
        t.einheiten = t.einheiten.filter((e) => e.gesperrt || e.sport !== "kraft");
      }
      t.einheiten = t.einheiten.map((e) => {
        if (e.gesperrt) { A.gesperrt.push(e.titel); return e; }
        const n = e.sport === "kraft" ? V74.kraftLeichter(e, ctx) : V74.locker(e, ctx);        // kraft-ampel-1.0: Kraft in halber Dauer anbieten
        if (!n) return e;
        A.geaendert.push({ uid: e.uid, von: kurz(e), nach: kurz(n), grund: n.ampel.grund });
        if (V74.nachholbar(e)) {
          if (rennwoche) A.weg.push({ titel: e.titel, grund: "Rennwoche: nichts wird verschoben" });
          else offen.push({ e, von: t.date, i });
        }
        return n;
      });
    }
    for (const q of offen) info(q.i).weg.push({ titel: q.e.titel, grund: "kein passender Tag mehr in dieser Woche" });
    const out = Object.assign({}, w, { tage, ampel: { v: V74.VERSIONS.ampelplan, tage: tage.filter((t) => t.ampel).map((t) => t.date) } });
    const hinweise = [];
    for (const t of tage) {
      const A = t.ampel; if (!A || A.trotzdem) continue;
      const wt = V74.wochentag(t.date).slice(0, 2);
      for (const g of A.geaendert) hinweise.push(g.nach ? `Ampel ${wt}: «${g.nach.titel}» ${ZEIT.min(g.nach.dauer)} statt «${g.von.titel}» ${ZEIT.min(g.von.dauer)}` : `Ampel ${wt}: «${g.von.titel}» entfällt (Ruhetag)`);
      for (const x of A.nachholen) hinweise.push(`Ampel: «${x.titel}» – nachholen am ${V74.wochentag(x.nach)} möglich (Vorschlag des Coaches)`);
      for (const x of A.weg) hinweise.push(`Ampel: «${x.titel}» entfällt – ${x.grund}`);
    }
    out.hinweise = (w.hinweise || []).concat(hinweise);
    return V66.summen ? V66.summen(out, w) : out;
  };

  /** Tage «vorsichtig» bzw. mit Krankheitszeichen in Folge bis heute (heute eingeschlossen; «Trotzdem» zählt mit – es geht um den Körper). */
  V74.serie = function (stand, heute, max) {
    let n = 0;
    for (let i = 0; i < (max || 21); i++) {
      let s = null; try { s = stand(add(heute, -i)); } catch (e) { s = null; }
      if (s && (s.status === "vorsichtig" || s.status === "krank")) { if (!(s.gruende || []).includes(V74.NACH_KRANK) || (s.gruende || []).includes(V74.NACH_SCHWER) || (s.gruende || []).length > 1) n++; } else break;   // V9.89.0: der Tag nach Krankheitszeichen zählt nicht allein, hält die Serie aber nicht an
    }
    return n;
  };

  /** erholung-zurueck-1.0 (Silas 22.12.2026: «macht es Sinn, dass ich diese Woche nur so wenige Stunden trainiere?»): Lage einer Woche, die wegen der Ampel als Erholungswoche läuft.
   *  o = { heute, ab (Start der Erholung), serie (Tage «vorsichtig» in Folge bis heute), bekannt (heute gibt es Morgenwerte oder einen Check-in) }
   *  → { seit, wieder } oder null; wieder = heute normal, also lohnt sich die Frage «wieder normal planen?». Die Seite fragt nur, sie stellt nie von selbst zurück. */
  V74.erholungLage = function (o) {
    if (!o || !o.ab || !o.heute || o.heute < o.ab) return null;
    const bis = add(o.ab, 6 - ((new Date(Date.parse(o.ab + "T12:00:00Z")).getUTCDay() + 6) % 7));
    if (o.heute > bis) return null;
    return { seit: o.ab, wieder: o.heute > o.ab && !o.serie && !!o.bekannt };
  };

  /* ---------------- Gespeicherter Entscheid (Eingabe «ampel» → ampel_anpassung) ---------------- */
  /** Eintrag für einen Tag: { id «aa-JJJJ-MM-TT», date, v, status, ampel, gruende, morgenwerte, quelle, geaendert[, trotzdem { an, am }] }. */
  V74.eintrag = function (e, o) {
    o = o || {};
    const x = { id: "aa-" + e.date, date: e.date, v: V74.VERSIONS.ampelplan, status: e.status, ampel: V74.AMPEL.includes(e.ampel) ? e.ampel : "nicht beurteilbar",
      gruende: (e.gruende || []).slice(0, 6).map((g) => String(g).slice(0, 300)), morgenwerte: !!e.morgenwerte, quelle: o.quelle === "morgen-update" ? "morgen-update" : "seite",
      geaendert: o.jetzt || new Date().toISOString() };
    if (o.trotzdem && typeof o.trotzdem === "object") x.trotzdem = { an: !!o.trotzdem.an, am: String(o.trotzdem.am || x.geaendert) };
    if (o.angenommen && typeof o.angenommen === "object") x.angenommen = { an: !!o.angenommen.an, am: String(o.angenommen.am || x.geaendert) };   // ampel-plan-1.3
    return x;
  };
  /**
   * ampel-plan-1.3 (V9.8, checkin-anpassung-1.0; Silas 23.11.2026: «wie Enduco, mit Ausnahme»): wirkt der Entscheid eines Tages? x = gespeicherter Eintrag (oder null).
   * «krank»: wirkt von selbst, ausser «Trotzdem wie geplant». «vorsichtig»: ein Vorschlag – wirkt erst nach «Akzeptieren» (angenommen.an) und nicht nach «Ignorieren»
   * (trotzdem.an); Einträge vor 1.3 wie bisher (wirkt, ausser «Trotzdem»). → { aus: wirkt nicht, offen: noch keine Antwort }
   */
  V74.wirkung = function (status, x) {
    const tz = !!(x && x.trotzdem && x.trotzdem.an), an = !!(x && x.angenommen && x.angenommen.an);
    if (status !== "vorsichtig") return { aus: tz, offen: false };
    const m = x && /ampel-plan-(\d+)\.(\d+)/.exec(String(x.v || "")), alt = !!(m && (+m[1] < 1 || (+m[1] === 1 && +m[2] < 3)));
    if (alt) return { aus: tz, offen: false };
    return { aus: tz || !an, offen: !(x && (x.angenommen || x.trotzdem)) };
  };
  const zeitOk = (s) => typeof s === "string" && !isNaN(Date.parse(s));
  /** Prüft einen Eintrag (gleiche Regeln wie merge_daily.ampel_pruefen) → Fehlertext oder null. */
  V74.pruefen = function (x) {
    if (!x || typeof x !== "object") return "kein Eintrag";
    if (!ISO_RE.test(String(x.date || "")) || isNaN(Date.parse(x.date + "T12:00:00Z"))) return "kein Datum";
    if (x.id !== "aa-" + x.date) return "ID passt nicht zum Datum";
    if (!V74.STATUS.includes(x.status)) return "unbekannter Entscheid";
    if (!V74.AMPEL.includes(x.ampel)) return "unbekannter Ampel-Stand";
    if (!Array.isArray(x.gruende) || x.gruende.length > 6 || x.gruende.some((g) => typeof g !== "string" || g.length > 300)) return "Gründe ungültig";
    if (typeof x.morgenwerte !== "boolean") return "Morgenwerte ja oder nein";
    if (!["seite", "morgen-update"].includes(x.quelle)) return "unbekannte Quelle";
    if (!zeitOk(x.geaendert)) return "ohne Zeitpunkt";
    if (Math.abs(Date.parse(x.date + "T12:00:00Z") - Date.parse(x.geaendert)) > 1.5 * 864e5) return "Entscheid nicht am selben Tag";
    if (x.trotzdem != null && !(typeof x.trotzdem === "object" && typeof x.trotzdem.an === "boolean" && zeitOk(x.trotzdem.am))) return "«Trotzdem» ungültig";
    if (x.angenommen != null && !(typeof x.angenommen === "object" && typeof x.angenommen.an === "boolean" && zeitOk(x.angenommen.am))) return "«Akzeptieren» ungültig";
    return null;
  };
  /** Zwei Fassungen desselben Tages zusammenführen (Daten und Gerät): Entscheid aus der neueren, «Trotzdem» aus der zuletzt gedrückten. */
  V74.zusammen = function (a, b) {
    const L = [a, b].filter((x) => x && !V74.pruefen(x));
    if (!L.length) return null;
    L.sort((x, y) => String(x.geaendert).localeCompare(String(y.geaendert)));
    const out = Object.assign({}, L[L.length - 1]);
    const T = L.map((x) => x.trotzdem).filter((t) => t && typeof t === "object").sort((x, y) => String(x.am).localeCompare(String(y.am)));
    if (T.length) out.trotzdem = T[T.length - 1]; else delete out.trotzdem;
    const A = L.map((x) => x.angenommen).filter((t) => t && typeof t === "object").sort((x, y) => String(x.am).localeCompare(String(y.am)));   // ampel-plan-1.3
    if (A.length) out.angenommen = A[A.length - 1]; else delete out.angenommen;
    return out;
  };
  /** Gespeicherter Eintrag eines Tages aus einer oder mehreren Listen. */
  V74.gespeichert = function (datum, ...listen) {
    let x = null;
    for (const L of listen) for (const e of L || []) if (e && e.date === datum) x = V74.zusammen(x, e);
    return x;
  };
  /** Stand für die Schicht: gespeicherter Eintrag → { status, ampel, gruende, hinweis, trotzdem } */
  V74.ausEintrag = (x) => (x ? { status: x.status, ampel: x.ampel, gruende: x.gruende || [], hinweis: null, trotzdem: V74.wirkung(x.status, x).aus, morgenwerte: !!x.morgenwerte } : null);   // 1.3: «vorsichtig» ohne Akzeptieren wirkt nicht
  /** Kurztext eines Entscheids für Banner und Kalender. */
  V74.titel = (s) => (!s ? "" : s.status === "krank" ? "Ruhetag wegen Krankheitszeichen" : s.status === "vorsichtig" ? "Angepasst wegen Ampel" : "Wie geplant");
  return V74;
});
