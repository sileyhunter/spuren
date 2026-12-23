/* Spuren & Formkurve – Rechenlogik V5 (ohne DOM). Läuft im Browser (window.FK) und in Node (require).
   Jede Funktion ist rein: gleiche Eingabe, gleiches Ergebnis. Versionen stehen in FK.VERSIONS.
   Grundsätze: keine erfundenen Werte; fehlend bleibt null («unbekannt»), nie 0; jede Aussage nennt ihren Grund. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.FK = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const ZEIT_ = typeof module === "object" && module.exports ? require("./zeit.js") : self.ZEIT;   // V9.29.0 zeitformat-1.0
  const FK = {};
  FK.VERSIONS = {
    tourenZaehlen: "touren-zaehlen-1.0",
    cockpit: "cockpit-1.0", readiness: "readiness-3.0", ampel_pruefung: "ampel-pruefung-1.1", langfahrt: "langfahrt-2.0", koppel: "koppel-1.1",
    fueling: "fueling-1.0", eta: "eta-1.0", cda: "cda-1.0", fit: "fit-js-1.0", wetter: "wetter-1.0",
    pmc: "pmc-2.2", zonen: "zonenverteilung-2.0", orientierung: "langfahrt-orientierung-1.0", entwicklung: "entwicklung-1.1", laufeffizienz: "laufeffizienz-1.2",
    laufvergleich: "laufvergleich-1.1", gesund: "analyse-gesund-1.1",
    ringe: "ringe-1.2", kraft: "kraft-last-1.0", laktat_drift: "laktat-drift-1.0",
    ringe_tage: "ringe-tage-1.0", ringe_farben: "ringe-whoop-1.0", ringe_graf: "ringe-graf-1.0", ringe_heute: "ringe-heute-1.0", alltag: "alltag-1.0", belastung_skala: "belastung-21-1.0", stand: "stand-1.0", akt_stand: "akt-stand-1.0", alltag_puls: "alltag-puls-1.0",
  };
  const DAY = 864e5;
  const isNum = (v) => typeof v === "number" && isFinite(v);
  const mean = (a) => { const v = a.filter(isNum); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
  const sd = (a) => { const v = a.filter(isNum); if (v.length < 2) return null; const m = mean(v); return Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1)); };
  const quant = (a, p) => { const v = a.filter(isNum).sort((x, y) => x - y); if (!v.length) return null; const k = (v.length - 1) * p, i = Math.floor(k), j = Math.min(i + 1, v.length - 1); return v[i] + (v[j] - v[i]) * (k - i); };
  const median = (a) => quant(a, 0.5);
  FK.util = { mean, sd, quant, median, isNum };

  /* ---------------- Zeit: Europe/Zurich, Sommerzeit ---------------- */
  /* rechenzeit-1.0 (Restaufgaben 14.12.2026): dayNum und isoOf sind reine Funktionen und werden zehntausendfach aufgerufen (Plan, Analyse, Kalender); ein Speicher je Wert spart das Zerlegen
     und das Date-Objekt. Gleiche Ergebnisse wie vorher; Fehler (ungültiges Datum) werden nicht gespeichert. Der Speicher wird bei 20 000 Einträgen geleert. */
  const _dn = new Map(), _io = new Map();
  const dayNum = (iso) => {
    const k = typeof iso === "string" ? iso : null, c = k !== null ? _dn.get(k) : undefined; if (c !== undefined) return c;
    const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number), v = Date.UTC(y, m - 1, d) / DAY;
    if (k !== null) { if (_dn.size > 20000) _dn.clear(); _dn.set(k, v); }
    return v;
  };
  const isoOf = (n) => {
    const k = typeof n === "number" && isFinite(n) ? n : null, c = k !== null ? _io.get(k) : undefined; if (c !== undefined) return c;
    const v = new Date(n * DAY).toISOString().slice(0, 10);
    if (k !== null) { if (_io.size > 20000) _io.clear(); _io.set(k, v); }
    return v;
  };
  FK.dayNum = dayNum; FK.isoOf = isoOf;
  FK.addDays = (iso, n) => isoOf(dayNum(iso) + n);
  let _fmt = null;
  function zurichParts(unix) {
    _fmt = _fmt || new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Zurich", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
    const p = {}; for (const x of _fmt.formatToParts(new Date(unix * 1000))) p[x.type] = x.value;
    return { date: `${p.year}-${p.month}-${p.day}`, hh: +p.hour, mm: +p.minute, ss: +p.second };
  }
  FK.zurichParts = zurichParts;
  FK.zurichLocal = (unix) => { const p = zurichParts(unix); return `${p.date} ${String(p.hh).padStart(2, "0")}:${String(p.mm).padStart(2, "0")}`; };
  /** Ortszeit Zürich (Datum, "HH:MM[:SS]") → Unix-Sekunden; berücksichtigt Sommer-/Winterzeit. */
  FK.zurichToUnix = function (dateISO, hhmm) {
    const [h, m, s] = String(hhmm || "00:00").split(":").map(Number);
    const [Y, M, Dd] = dateISO.split("-").map(Number);
    const want = Date.UTC(Y, M - 1, Dd, h, m, s || 0) / 1000;
    let guess = want - 3600;
    for (let i = 0; i < 3; i++) {
      const p = zurichParts(guess);
      const [y2, m2, d2] = p.date.split("-").map(Number);
      const got = Date.UTC(y2, m2 - 1, d2, p.hh, p.mm, p.ss) / 1000;
      guess += want - got;
    }
    return guess;
  };

  /* ---------------- Formate ---------------- */
  FK.pace = (sPerKm) => { if (!isNum(sPerKm) || sPerKm <= 0) return "–"; let m = Math.floor(sPerKm / 60), s = Math.round(sPerKm - m * 60); if (s === 60) { m += 1; s = 0; } return `${m}:${String(s).padStart(2, "0")}`; };
  FK.kmh2pace = (kmh) => (isNum(kmh) && kmh > 0 ? 3600 / kmh : null);

  /* ---------------- Zonenprofile und Cockpit (cockpit-1.0) ---------------- */
  FK.activeProfile = function (zonen, dateISO) {
    const L = (zonen || []).filter((p) => p.gueltig_ab && p.gueltig_ab <= dateISO && (!p.gueltig_bis || dateISO < p.gueltig_bis));
    return L.sort((a, b) => b.gueltig_ab.localeCompare(a.gueltig_ab))[0] || null;
  };
  /** Lage eines Werts auf einer Skala 0..1; Pace-Skalen laufen von langsam (links) nach schnell (rechts). */
  FK.scaleFrac = function (scale, v) {
    if (!isNum(v)) return null;
    const [a, b] = scale.umfang;
    return Math.max(0, Math.min(1, (v - a) / (b - a)));
  };
  FK.zoneOf = function (scale, v) {
    if (!isNum(v)) return null;
    const rev = scale.umfang[1] < scale.umfang[0];
    for (const z of scale.zonen) {
      const lo = z.von, hi = z.bis;
      const inLo = lo == null || (rev ? v <= lo : v >= lo);
      const inHi = hi == null || (rev ? v > hi : v < hi);
      if (inLo && inHi) return z.z;
    }
    return null;
  };
  /** Tests einer Skala (gleiche Disziplin und gleiches Protokoll), neuester zuerst. */
  FK.testsFor = function (schwellen, scale) {
    return ((schwellen && schwellen.tests) || []).filter((t) => t.sport === scale.disziplin && t.protokoll === scale.protokoll && t.methoden && Object.keys(t.methoden).length)
      .sort((a, b) => b.datum.localeCompare(a.datum));
  };
  /** LT1/LT2 eines Tests auf einer Skala. Puls aus den Stufen, Pace aus km/h. Nie aus Einzelmessungen. */
  FK.ltOnScale = function (test, scale, which) {
    if (!test) return null;
    const lt = test[which];
    const base = { which, test: test.test, datum: test.datum, datenstatus: test.datenstatus, protokoll: test.protokoll };
    if (!lt || lt.status === "nicht bestimmbar" || lt.lo == null) {
      return Object.assign(base, { status: "nicht bestimmbar", lo: null, hi: null, methoden: [], grund: (lt && lt.grund) || "keine gültige Methode" });
    }
    let lo, hi;
    if (scale.metrik === "puls") { lo = lt.hf_lo; hi = lt.hf_hi; }
    else if (scale.metrik === "pace") { lo = FK.kmh2pace(lt.lo); hi = FK.kmh2pace(lt.hi); }
    else { lo = lt.lo; hi = lt.hi; }
    if (!isNum(lo) || !isNum(hi)) return Object.assign(base, { status: "nicht bestimmbar", lo: null, hi: null, methoden: lt.methoden, grund: "kein Wert dieser Messgrösse an der Schwelle" });
    return Object.assign(base, { status: lt.status, lo: Math.min(lo, hi), hi: Math.max(lo, hi), methoden: lt.methoden, grund: lt.grund });
  };
  FK.cockpit = function (zonen, schwellen, dateISO) {
    const prof = FK.activeProfile(zonen, dateISO);
    if (!prof) return null;
    return {
      profil: prof,
      skalen: prof.skalen.map((s) => {
        const tests = FK.testsFor(schwellen, s);
        const cur = tests[0] || null, prev = tests[1] || null;
        return {
          skala: s, aktuell: cur && { lt1: FK.ltOnScale(cur, s, "lt1"), lt2: FK.ltOnScale(cur, s, "lt2") },
          vorher: prev && { lt1: FK.ltOnScale(prev, s, "lt1"), lt2: FK.ltOnScale(prev, s, "lt2") },
        };
      }),
    };
  };

  /** V9.99.123 protokoll-ableiten-1.0 (Plan-Prüfung 4.2): bestätigte Stufentests tragen oft kein Protokoll («Laktat bei 200 W (Protokoll null)», kein LT1-Deckel für die Rolle). Das Protokoll wird dann aus Sportart und
   *  Stufen abgeleitet (wie tools/schwellen.py `protokoll_von`): Laufen = «lauf-stufen»; Rad mit Stufen alle 20 W ab 120–160 W = «rad-stufen-120-20-5», alle 40 W = «labor-3min-40»; sonst «unbekannt». */
  FK.protokollAus = function (sport, xs, id) {
    if (sport === "lauf") return "lauf-stufen";
    if (/^labor/.test(String(id || ""))) return "labor-3min-40";
    const a = (xs || []).filter((x) => typeof x === "number" && isFinite(x)).sort((p, q) => p - q);
    if (sport !== "rad" || a.length < 3) return "unbekannt";
    const d = a.slice(1).map((x, i) => Math.round((x - a[i]) * 100) / 100);
    if (d.every((x) => x === 40)) return "labor-3min-40";
    if (d.every((x) => x === 20) && a[0] >= 120 && a[0] <= 160) return "rad-stufen-120-20-5";
    return "unbekannt";
  };
  FK.protokollVon = (t) => (t && t.protokoll) || FK.protokollAus(t && t.sport, ((t && t.stufen) || []).map((s) => s.x), t && (t.test || t.id));

  /* ---------------- Laktat: Stufenpunkte und Einzelmessungen ---------------- */
  /** Testkurven aus D.schwellen.tests, Einzelmessungen aus D.lactate (check) und der Vorschau (check). Nie verbunden. */
  FK.lactateData = function (D) {
    const tests = ((D.schwellen && D.schwellen.tests) || []).map((t) => ({
      id: t.test, datum: t.datum, sport: t.sport, protokoll: FK.protokollVon(t), datenstatus: t.datenstatus, ausbelastet: t.ausbelastet,
      ende: t.ende, aktivitaet: t.aktivitaet, unit: t.unit,
      punkte: (t.stufen || []).map((s, i) => ({ nr: s.stufe || i + 1, fit_nr: s.fit_nr ?? null, x: s.x, x_fit: s.x_fit, la: s.la, hf: s.hf, hf_tab: s.hf_tab, hf_quelle: s.hf_quelle, quelle: s.quelle })),
    }));
    const singles = [];
    const seen = new Set();
    for (const l of D.lactate || []) {
      if (l.kind !== "check") continue;
      seen.add(l.id || `${l.date}-${l.sport}`);
      singles.push({ id: l.id || `${l.date}-${l.sport}`, datum: l.date, sport: l.sport || "rad", x: l.w ?? (l.pace_s ? 3600 / l.pace_s : null), soll: l.w ?? null,
        la: l.lactate, hf: l.hr_avg ?? null, hf_max: l.hr_max ?? null, np: l.np ?? null, drift: l.drift ?? null, block: l.block ?? null,
        aktivitaet: l.activity || null, quelle: l.quelle || "Chat", status: "bestätigt", zuordnung: l.zuordnung || null, hinweise: l.note ? [l.note] : [],
        t_s: l.t_s ?? null, el_s: l.el_s ?? null, pause_s: l.pause_s ?? null, pause_timer_s: l.pause_timer_s ?? null, ende: l.uhr || null,
        fenster: l.fenster || null, kj_vor: l.kj_vor ?? null, dauer_s: l.win_s ?? null, hf30: l.hr30 ?? null });
    }
    for (const p of D.laktat_vorschau || []) {
      if (p.art !== "check" || p.status !== "vorschau" || seen.has(p.id)) continue;
      const z = (p.zeilen || [])[0] || {};
      const k = pickCandidate(p);
      singles.push({ id: p.id, datum: p.datum, sport: p.sport, x: k ? k.x : z.x, soll: z.x, la: z.la, hf: k ? k.hr : null, hf_chat: z.hf ?? null,
        hf_max: k ? k.hr_max : null, hf60: k ? k.hr60 : null, hf30: k ? k.hr30 : null, np: k ? k.np : null, drift: k ? k.drift : null,
        dauer_s: k ? k.win_s : null, ende: k ? k.uhr : null, fenster: p.fenster || null, kj_vor: k ? k.kj_vor : null, cad: k ? k.cad : null,
        block: p.block || (k && k.uhr) || null, kandidaten: (p.kandidaten || []).length, aktivitaet: p.aktivitaet, quelle: (z.quelle && z.quelle.stelle) || p.datei,
        status: "vorschau", zuordnung: p.zuordnung, regel: p.regel, hinweise: p.hinweise || [],
        t_s: k ? k.t_s ?? null : null, el_s: k ? k.el_s ?? null : null, pause_s: k ? k.pause_s ?? null : null, pause_timer_s: k ? k.pause_timer_s ?? null : null });
    }
    singles.sort((a, b) => a.datum.localeCompare(b.datum));
    return { tests, singles };
  };
  /* ---------------- laktat-drift-1.0: Einzelmessungen über die Zeit in der Einheit ---------------- */
  FK.LAKTAT_DRIFT = { gleich_rel: 0.05, sigma_min: 0.15, sigma_rel: 0.075, z: 2 };   // Messfehler wie schwellen-1.0
  const hmMin = (s) => { const m = /^(\d{1,2}):(\d{2})/.exec(s || ""); return m ? +m[1] * 60 + +m[2] : null; };
  /** Zeit in der Einheit am Blockende (min): Fahrzeit (Timer) aus der FIT-Datei, sonst Uhrzeit des Blockendes minus Start (ab Start, ±1 min). */
  FK.laktatZeit = function (s, act) {
    if (s.t_s != null) return { min: s.t_s / 60, art: "fahrzeit" };
    const e = hmMin(s.ende || (s.fenster && s.fenster[1])), a = hmMin(act && act.start);
    if (e != null && a != null) { let d = e - a; if (d < 0) d += 1440; return { min: d, art: "ab_start" }; }
    return { min: null, art: null };
  };
  /** Einzelmessungen je Einheit mit Zeitpunkt; je zwei aufeinanderfolgende Messungen bei gleicher Leistung (±5 %) ein Urteil:
   *  Unterschied grösser als 2·√(σ1² + σ2²) mit σ = max(0,15 mmol/l; 7,5 %) → «steigt»/«sinkt», sonst «gleich» (innerhalb der Messgenauigkeit). */
  FK.laktatVerlauf = function (singles, acts) {
    const P = FK.LAKTAT_DRIFT, byId = new Map((acts || []).map((a) => [a.id, a])), G = new Map();
    for (const s of singles || []) {
      const key = s.aktivitaet || `${s.datum}|${s.id}`, z = FK.laktatZeit(s, byId.get(s.aktivitaet));
      if (!G.has(key)) G.set(key, { aktivitaet: s.aktivitaet || null, datum: s.datum, sport: s.sport, name: (byId.get(s.aktivitaet) || {}).name || null, punkte: [] });
      G.get(key).punkte.push(Object.assign({}, s, { t_min: z.min, t_art: z.art }));
    }
    const sig = (la) => Math.max(P.sigma_min, P.sigma_rel * la);
    const out = [];
    for (const g of G.values()) {
      g.punkte.sort((a, b) => (a.t_min ?? 1e9) - (b.t_min ?? 1e9));
      g.paare = [];
      for (let i = 1; i < g.punkte.length; i++) {
        const a = g.punkte[i - 1], b = g.punkte[i];
        if (a.la == null || b.la == null) continue;
        const gleich = a.x != null && b.x != null && Math.abs(b.x - a.x) <= P.gleich_rel * Math.max(a.x, b.x);
        const grenze = P.z * Math.sqrt(sig(a.la) ** 2 + sig(b.la) ** 2), dla = b.la - a.la;
        g.paare.push({ von: a.id, bis: b.id, dt_min: a.t_min != null && b.t_min != null ? b.t_min - a.t_min : null, dla: Math.round(dla * 100) / 100,
          dhf: a.hf != null && b.hf != null ? Math.round((b.hf - a.hf) * 10) / 10 : null, dx: a.x != null && b.x != null ? Math.round((b.x - a.x) * 10) / 10 : null,
          grenze: Math.round(grenze * 100) / 100, gleiche_leistung: gleich,
          urteil: !gleich ? "nicht vergleichbar" : dla > grenze ? "steigt" : dla < -grenze ? "sinkt" : "gleich" });
      }
      out.push(g);
    }
    return out.sort((a, b) => a.datum.localeCompare(b.datum));
  };
  function pickCandidate(p) {
    const c = p.kandidaten || [];
    if (!c.length) return null;
    if (p.block) { const hit = c.find((k) => k.uhr === p.block || (k.uhr && p.block && Math.abs(hm(k.uhr) - hm(p.block)) <= 1)); if (hit) return hit; }
    if (/letzt/i.test((p.zuordnung || "") + " " + (p.regel || ""))) return c[c.length - 1];
    return c.length === 1 ? c[0] : null;
  }
  const hm = (s) => { const [h, m] = String(s).split(":").map(Number); return h * 60 + m; };
  FK.qualityFlags = function (s) {
    const f = [];
    if (s.status === "vorschau") f.push("Vorschau: noch nicht bestätigt");
    if (/Erinnerung/i.test(s.zuordnung || "")) f.push("Block nach Erinnerung zugeordnet");
    if (s.kandidaten > 1 && !s.block) f.push(`${s.kandidaten} mögliche Blöcke`);
    // V6.1 notizen-1.0: Messung aus der Garmin-Notiz kennzeichnen; wörtliche Notiz-Texte («Notiz: …») nicht als «Wert ungefähr» lesen
    const notiz = /^notizen-/.test(s.regel || "") || (s.hinweise || []).some((h) => /nicht aus FIT nachgerechnet/.test(h));
    if (notiz) f.push("Werte laut Garmin-Notiz, nicht aus FIT");
    for (const h of s.hinweise || []) {
      for (const t of notiz ? String(h).split(/;\s*/).filter((x) => !/^Notiz: /.test(x)) : [h]) {
        if (/ca\./.test(t)) f.push("Wert ungefähr (ca.)");
        if (/nach Blockende/.test(t)) f.push("Blut nach Blockende");
      }
    }
    if (s.hf_chat != null && s.hf != null && Math.abs(s.hf_chat - s.hf) > 3) f.push(`Puls im Chat ${s.hf_chat}, FIT ${Math.round(s.hf)}`);
    return f;
  };

  /* ---------------- Readiness (readiness-2.2 = 2.1 mit der Last ohne Krafttraining, seit V9.31.0 mit Kraft als Last (kraft-last-1.0); V6.3 readiness-2.0, bis V6.2 readiness-1.0) ---------------- */
  const HRV_OK = (v) => isNum(v) && v >= 10 && v <= 250;
  const RHR_OK = (v) => isNum(v) && v >= 25 && v <= 120;
  /** V7.6.1 (pmc-2.1, readiness-2.2, ringe-1.1; Silas' Wunsch vom 17.11.2026): Krafttraining aus Garmin (Typ «Krafttraining»/«Strength») ist ein Zusatz und
   *  zählt nicht in Fitness, Ermüdung, Form, Ampel-Last und Ringe; es bleibt in den Listen. */
  FK.KRAFT_TYP = /^(krafttraining|strength|strength_training|kraft)$/i;
  FK.istKraft = (a) => !!a && (a.sport === "kraft" || (a.sport === "andere" && (FK.KRAFT_TYP.test(String(a.typ || "").replace(/\u200b/g, ""))
    || /^kraft\s*training$/i.test(String(a.name || "").replace(/\u200b/g, "")))));
  /** V9.31.0 kraft-last-1.0 (Silas 2.12.: «Kraft soll auch als Last wirken, vor allem merke ich danach jeweils meine Muskeln ein paar Tage»; ersetzt den Entscheid vom 17.11.):
   *  Krafttraining zählt in Fitness, Ermüdung, Form, Ampel-Last und Ringe. Last = Dauer (h) × 10 × RPE – bei RPE 5 und 1:00 h also 50, etwa eine lockere Radeinheit
   *  derselben Dauer (Entscheid Claude: IF 0,7 → TL ≈ 49). RPE: Eintrag «Nach dem Training» von der Seite, sonst die Uhr (Garmin workout_rpe), sonst Standard 5.
   *  Die Wochenstunden zählen Kraft weiterhin nicht (eigene Zeile, V6.zaehltStunden). FK.zaehlt = «zählt als Last»; FK.zaehltSport = «ist eine Sporteinheit
   *  für Auswertungen je Sportart» (ohne Kraft: Anstieg, Verpflegung, Reaktionen). */
  /** touren-zaehlen-1.0 (V9.99.145, Silas 23.12.2026: «die Tour muss in der Wochenbilanz mitzählen … anhand des Trainingsscores muss beurteilt werden»): eine Stelle für alle Rechnungen.
   *  FK.tourArt(a) → «skitour» | «langlauf» | «wandern» | «piste» | null; Skifahren auf der Piste und «Gehen» sind kein Ausdauertraining, ein Traillauf ist ein Lauf (null). Gilt auch für geplante Einheiten draussen.
   *  FK.tourLast(a) = Trainingslast (TL aus dem Puls, wie jede Aktivität), ohne TL geschätzt über die Dauer. FK.tourStunden(a) = Stunden, die sie im Plan wert ist: TL ÷ 50, höchstens die echte Dauer –
   *  4 h Skitour mit TL 200 sind 4 h, 4 h ruhiges Wandern mit TL 120 sind 2,4 h. Eigene Festlegungen. */
  FK.TOUR = { tl_h: { skitour: 45, langlauf: 55, wandern: 30 }, rad_tl_h: 50 };
  FK.tourArt = function (a) {
    if (!a) return null;
    if (a.art === "draussen") { const x = a.draussen || a.id; return ["skitour", "langlauf", "wandern"].includes(x) ? x : null; }
    const t = String(a.typ || "");
    return a.sport === "ski" ? (/langl|cross|skat/i.test(t) ? "langlauf" : /skifahren|snowboard|resort|alpin/i.test(t) ? "piste" : "skitour") : a.sport === "wandern" ? (/^gehen$/i.test(t) ? null : "wandern") : null;
  };
  FK.istTour = (a) => { const x = FK.tourArt(a); return !!x && x !== "piste"; };
  const tourH = (a) => (isNum(a.mv) ? a.mv : isNum(a.dur) ? a.dur : 0) / 3600;
  FK.tourLast = (a) => (!FK.istTour(a) ? 0 : isNum(a.tss) && a.tss > 0 ? a.tss : tourH(a) * FK.TOUR.tl_h[FK.tourArt(a)]);
  FK.tourStunden = (a) => (FK.istTour(a) ? Math.min(tourH(a), FK.tourLast(a) / FK.TOUR.rad_tl_h) : 0);
  FK.zaehlt = (a) => !!a;
  FK.zaehltSport = (a) => !!a && !FK.istKraft(a);
  FK.KRAFT_RPE_STANDARD = 5;
  FK.KRAFT_TL_JE_RPE_STUNDE = 10;
  /** RPE einer Krafteinheit: { rpe, quelle: "seite" | "uhr" | "standard" }. D = Daten (D.rpe «Nach dem Training», D.garmin_selbst). */
  FK.kraftRpe = function (a, D) {
    const ok = (v) => isNum(v) && v >= 1 && v <= 10;
    const e = a && D && Array.isArray(D.rpe) ? D.rpe.find((r) => r && (String(r.id) === String(a.id) || String(r.act) === String(a.id))) : null;
    if (e && ok(e.rpe)) return { rpe: e.rpe, quelle: "seite" };
    const g = a && a.gid && D && D.garmin_selbst ? D.garmin_selbst[a.gid] : null;
    if (g && ok(g.rpe_g)) return { rpe: g.rpe_g, quelle: "uhr" };
    return { rpe: FK.KRAFT_RPE_STANDARD, quelle: "standard" };
  };
  /** Last (TL) einer Krafteinheit: ganze Zahl; Dauer = Timer-Dauer (wie bei tss), sonst Bewegungszeit. */
  FK.kraftLast = (a, rpe) => {
    const s = a && isNum(a.dur) ? a.dur : a && isNum(a.mv) ? a.mv : 0;
    return Math.round((s / 3600) * FK.KRAFT_TL_JE_RPE_STUNDE * (isNum(rpe) ? rpe : FK.KRAFT_RPE_STANDARD));
  };
  /** Setzt bei allen Krafteinheiten tss = tl2 = Last aus dem RPE (tss0 = dasselbe, damit der Last-Vergleich nicht von Garmins Wert abhängt); der gelieferte Wert
   *  bleibt in tssGarmin. Mehrfach aufrufbar (rechnet immer neu). → Anzahl der Krafteinheiten */
  FK.kraftAnwenden = function (D) {
    let n = 0;
    for (const a of (D && D.activities) || []) {
      if (!FK.istKraft(a)) continue;
      if (a.tssGarmin === undefined) a.tssGarmin = isNum(a.tss) ? a.tss : null;
      const r = FK.kraftRpe(a, D), tl = FK.kraftLast(a, r.rpe);
      a.tss = tl; a.tl2 = tl; a.tss0 = tl; a.kraftRpe = r.rpe; a.kraftRpeQuelle = r.quelle;
      n++;
    }
    return n;
  };
  /** Beine nach Kraft (Entscheid Claude): Standard 48 h («Beine belastet»); Oberkörper allein nur 24 h – erkannt am Namen (Oberkörper, Arme, Brust, Schulter,
   *  Rücken, Upper) ohne Bein/Ganzkörper/Lower/Squat; garantiert ist das nicht, darum der Standard 48 h (Frage an Silas, wie er seine Einheiten benennt). */
  FK.kraftStunden = (a) => {
    const n = String((a && (a.name || a.titel)) || "").replace(/\u200b/g, "");
    return /(oberk(ö|oe)rper|arme?\b|brust|schulter|r(ü|ue)cken|upper)/i.test(n) && !/(bein|ganzk(ö|oe)rper|lower|squat|kniebeuge|full)/i.test(n) ? 24 : 48;
  };
  /** Beine nach Kraft belastet bis (Uhrzeit in Ortszeit, Zeichenkette «YYYY-MM-DD HH:MM») – nur, wenn das Fenster zu jetzt (Datum + «HH:MM») noch läuft. */
  FK.beineBelastet = function (acts, datum, hhmm) {
    const T = (d, h) => Date.parse(`${d}T${h || "12:00"}:00Z`), jetzt = T(datum, hhmm || "12:00");
    let best = null;
    for (const a of acts || []) {
      if (!a || !a.date || !FK.istKraft(a)) continue;
      const start = T(a.date, a.start || "12:00"), ende = start + (isNum(a.dur) ? a.dur : 3600) * 1000, bis = ende + FK.kraftStunden(a) * 3600 * 1000;
      if (start <= jetzt && jetzt < bis && (!best || bis > best.bis)) best = { bis, a, stunden: FK.kraftStunden(a) };
    }
    if (!best) return null;
    const d = new Date(best.bis).toISOString();
    return { bis: `${d.slice(0, 10)} ${d.slice(11, 16)}`, datum: d.slice(0, 10), zeit: d.slice(11, 16), stunden: best.stunden, kraft: best.a.date };
  };
  /** Tageslast (TSS-Summe) je Datum, mit Krafttraining (pmc-2.2). */
  FK.dailyLoad = function (acts) { const m = new Map(); for (const a of acts || []) if (a.date && FK.zaehlt(a)) m.set(a.date, (m.get(a.date) || 0) + (a.tss || 0)); return m; };

  /* ---------------- Fitness, Ermüdung, Form (pmc-2.0) ----------------
     Exponentiell geglättete Tageslast (Kalendertage, Ortszeit): Fitness x_d = x_{d−1} + (Last_d − x_{d−1}) / 42,
     Ermüdung gleich mit 7. Tage ohne Training zählen mit Last 0.
     pmc-1.0 zeigte als «Form» den Vortageswert (Fitness_{d−1} − Ermüdung_{d−1}, Konvention TrainingPeaks), neben Fitness
     und Ermüdung von heute: daher 91 / 89 / −10. pmc-2.0: Form_d = Fitness_d − Ermüdung_d aus genau den angezeigten Werten;
     der Vortageswert bleibt als «Form zu Tagesbeginn» (vor den Einheiten des Tages) erhalten und ist so beschriftet. */
  /* fitness-kern-1.0 (Restaufgaben 14.12.2026, H5): ein Rechenkern für die Fitness-Rekursion. Vorher gab es sechs getrennte Fassungen derselben Zeile
     (FK.pmc, V66.formPrognose, die Plan-Prognose in v66-ui.js, V75.fitness, V78.prognose, V81.projektion); jede Änderung der Konvention (pmc-2.0:
     x += (Last − x) / τ, τ = 42 Tage Fitness, 7 Tage Ermüdung) hätte an sechs Stellen erfolgen müssen. Jetzt rufen alle FK.pmcSchritt und FK.PMC auf.
     Dieselbe Rechnung wie vorher, auf das letzte Bit (x + (Last − x) / τ). */
  FK.PMC = { tau_fitness: 42, tau_ermuedung: 7, version: "fitness-kern-1.0" };
  FK.pmcSchritt = (x, last, tau) => x + (last - x) / tau;
  FK.pmc = function (loads, vonISO, bisISO) {
    const get = loads instanceof Map ? (d) => loads.get(d) : (d) => (loads || {})[d];
    const out = []; let ctl = 0, atl = 0;
    if (!vonISO || !bisISO) return out;
    for (let n = dayNum(vonISO), e = dayNum(bisISO); n <= e; n++) {
      const date = isoOf(n), last = +get(date) || 0, start = ctl - atl;
      ctl = FK.pmcSchritt(ctl, last, FK.PMC.tau_fitness); atl = FK.pmcSchritt(atl, last, FK.PMC.tau_ermuedung);
      out.push({ date, last, ctl, atl, tsb: ctl - atl, tsbStart: start });
    }
    return out;
  };
  /* ---------------- Ringe auf «Heute» (ringe-1.0) ----------------
   * Drei Werte von 0 bis 100 %, alle in derselben Richtung (mehr = mehr Erholung, besserer Schlaf, mehr Belastung):
   * Erholung: Morgen-HRV (ln) und Ruhepuls dieses Tages gegen deine eigenen 60 Tage davor (je mindestens 14 Werte);
   *   z = (z_HRV − z_Ruhepuls) / 2, Erholung = Φ(z) · 100 % (50 % = für dich typischer Morgen, 84 % = eine Standardabweichung
   *   besser). Fehlt die HRV, zählt nur der Ruhepuls (so beschriftet); fehlen beide oder die Referenz: unbekannt.
   * Schlaf: Garmin-Schlafwert der Nacht, die an diesem Tag endet. Fehlt diese Nacht: unbekannt – nie die Nacht davor.
   * Belastung: Trainingslast des Tages (Summe TSS wie bei Fitness/Ermüdung) gegen deine Fitness (CTL) am Vortag:
   *   Belastung = (1 − 2^(−TSS/CTL)) · 100 % → 50 % = Tageslast so gross wie deine Fitness, 75 % = doppelt so gross. Ruhetag 0 %.
   *   Fitness unter 5 (zu wenig Daten): unbekannt. Kein medizinisches Mass und keine Trainingsvorgabe. */
  const phi = (z) => { const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2); return 0.5 * (1 + (z >= 0 ? y : -y)); };
  FK.RINGE = { ref_tage: 60, min_ref: 14, sd_ln_hrv: 0.03, sd_rhr: 1 };
  /** V6.4.4 (Audit D6): bis zu welchem Tag die Aktivitäten vollständig eingespielt sind. Das Nacht-Update spielt den Tag ein, an dem es läuft;
   *  nach einem Morgen-Update gilt der Vortag. Ohne Angabe null (keine Einschränkung). */
  FK.aktivitaetenBis = function (D) {
    const m = D && typeof D.updated === "string" ? /^(\d{2})\.(\d{2})\.(\d{4})/.exec(D.updated) : null;
    if (!m || !D.updated_lauf) return null;
    const tag = `${m[3]}-${m[2]}-${m[1]}`, basis = D.updated_lauf === "Nacht-Update" || D.updated_lauf === "Tag-Update" ? tag : FK.addDays(tag, -1);   // V9.7 tag-update-1.0: das Tag-Update bringt die Einheiten bis jetzt
    const a = FK.aktStand(D);
    return a && a.datum > basis ? a.datum : basis;   // V9.57.0 akt-stand-1.0: das Morgen-Update (11:00) bringt keine Einheiten, die vom Tag-Update davor sind aber schon da
  };
  /** akt-stand-1.0 (V9.57.0): wann zuletzt Einheiten eingespielt wurden (Tag- oder Nacht-Update, Feld `akt_stand` «JJJJ-MM-TT hh:mm»); das Morgen-Update ändert es nicht.
   *  Bis dahin stand die Belastung nach dem Morgen-Update von 11 Uhr bis zum Tag-Update von 12:15 auf «offen», obwohl die Einheiten bis 10:15 schon da waren. */
  FK.aktStand = function (D) {
    const m = D && typeof D.akt_stand === "string" ? /^(\d{4}-\d{2}-\d{2}) (\d{2}):(\d{2})/.exec(D.akt_stand) : null;
    return m ? { datum: m[1], uhr: `${m[2]}:${m[3]}` } : null;
  };
  /** Läuft der Tag noch, d. h. zählt die Belastung nur «bisher»? Nach einem Tag-Update, und nach dem Morgen-Update, wenn davor am selben Tag Einheiten eingespielt wurden. */
  FK.tagLaeuft = function (D) {
    if (!D) return false;
    if (D.updated_lauf === "Tag-Update") return true;
    const a = FK.aktStand(D), m = typeof D.updated === "string" ? /^(\d{2})\.(\d{2})\.(\d{4})/.exec(D.updated) : null;
    return !!(D.updated_lauf === "Morgen-Update" && a && m && a.datum === `${m[3]}-${m[2]}-${m[1]}`);
  };
  /** « (Einheiten bis 10:15)» nur dort, wo der Stand der Anzeige jünger ist als der der Einheiten (Morgen-Update nach einem Tag-Update), sonst leer. */
  FK.einheitenBisText = (D) => { const a = D && D.updated_lauf === "Morgen-Update" && FK.tagLaeuft(D) ? FK.aktStand(D) : null; return a ? ` (Einheiten bis ${a.uhr})` : ""; };
  /** Erholung der Nacht (ringe-1.1, seit readiness-3.0 auch in der Ampel): HRV (ln) und Ruhepuls dieser einen Nacht gegen die 60 Tage davor
   *  (mindestens 14 Werte), z = (z_HRV − z_Ruhepuls)/2, Erholung = Φ(z) in %. byDate = Map Datum → Tag. */
  FK.erholungNacht = function (byDate, date) {
    const d = byDate.get(date) || {};
    const ref = []; for (let k = 1; k <= FK.RINGE.ref_tage; k++) { const r = byDate.get(FK.addDays(date, -k)); if (r) ref.push(r); }
    const lh = ref.filter((r) => isNum(r.hrv) && r.hrv > 0).map((r) => Math.log(r.hrv)), rh = ref.filter((r) => isNum(r.rhr) && r.rhr > 0).map((r) => r.rhr);
    let zH = null, zR = null;
    if (isNum(d.hrv) && d.hrv > 0 && lh.length >= FK.RINGE.min_ref) zH = (Math.log(d.hrv) - mean(lh)) / Math.max(FK.RINGE.sd_ln_hrv, sd(lh));
    if (isNum(d.rhr) && d.rhr > 0 && rh.length >= FK.RINGE.min_ref) zR = (d.rhr - mean(rh)) / Math.max(FK.RINGE.sd_rhr, sd(rh));
    const z = zH != null && zR != null ? (zH - zR) / 2 : zH != null ? zH : zR != null ? -zR : null;
    return { erholung: z == null ? null : Math.round(100 * phi(z)), zH, zR, n_ref: Math.min(lh.length, rh.length),
      quelle: zH != null && zR != null ? "HRV und Ruhepuls" : zH != null ? "nur HRV (Ruhepuls fehlt)" : zR != null ? "nur Ruhepuls (HRV fehlt)" : null,
      hrv: isNum(d.hrv) ? d.hrv : null, rhr: isNum(d.rhr) ? d.rhr : null };
  };
  /** readiness-3.0: unter 34 % ist die Nacht ein Warnzeichen, «bereit» erst ab 50 % (an den eigenen Daten geprüft, ampel-pruefung-1.1). */
  FK.ERHOLUNG = { warn: 34, bereit: 50 };
  /** readiness-3.0: Nachtwerte als mögliche Krankheitszeichen (Garmin get_sleep_data, ab V8.4 jede Nacht): Atemfrequenz im Schlaf mindestens 1 /min über
   *  dem Median der 28 Nächte davor, Hauttemperatur mindestens 0,5 °C über Garmins Normalwert. Erst ab 14 Nächten mit Wert – vorher nur gezeigt. */
  FK.NACHT = { atem_diff: 1, haut_diff: 0.5, min_naechte: 14 };
  /** alltag-1.0 (Silas 4.12.2026: «auch wenn ich zur Arbeit mit dem Rad fahre oder herumlaufe, sollten Werte einfliessen»): Alltagsbewegung eines Tages aus Garmins
   *  Tageswerten kcalAktiv (aktive Kilokalorien) und schritte. Nur eine Anzeige, nichts davon geht in Last, Fitness, Form oder Ampel: Auf Trainingstagen lässt sich der
   *  Alltag nicht von den Einheiten trennen (über mehrere Monate erklärte das Training nur einen Teil der aktiven Kilokalorien, der Rest streute auf Trainingstagen stärker als der Alltag selbst),
   *  eine Umrechnung in Last-Punkte wäre bis zum Faktor 2 unsicher. Darum gilt der Alltag nur an Tagen OHNE Einheit (keine Einheit ab 10 Minuten oder mit Last).
   *  Eingeordnet wird er gegen die eigenen Tage ohne Einheit der 90 Tage davor (ab 8 Tagen): unter dem unteren Viertel «wenig», über dem oberen «viel», sonst «üblich». */
  FK.ALLTAG = { fenster: 90, min_tage: 8, min_dauer_s: 600 };
  FK.istEinheit = (a) => !!a && FK.zaehlt(a) && ((isNum(a.dur) ? a.dur >= FK.ALLTAG.min_dauer_s : false) || (!isNum(a.dur) && isNum(a.tss) && a.tss > 0));
  FK.alltagTag = function (days, acts, iso) {
    const mit = new Set(); for (const a of acts || []) if (a && a.date && FK.istEinheit(a)) mit.add(a.date);
    const tag = (days || []).find((d) => d && d.date === iso);
    if (!tag || !isNum(tag.kcalAktiv) || tag.kcalAktiv < 0) return null;
    const ohne = !mit.has(iso);
    const von = FK.addDays(iso, -FK.ALLTAG.fenster), ref = (days || []).filter((d) => d && isNum(d.kcalAktiv) && d.kcalAktiv >= 0 && d.date >= von && d.date < iso && !mit.has(d.date)).map((d) => d.kcalAktiv);
    const ok = ohne && ref.length >= FK.ALLTAG.min_tage;
    const stufe = !ok ? null : tag.kcalAktiv < quant(ref, 0.25) ? "wenig" : tag.kcalAktiv > quant(ref, 0.75) ? "viel" : "üblich";
    return { date: iso, kcal: Math.round(tag.kcalAktiv), schritte: isNum(tag.schritte) && tag.schritte >= 0 ? Math.round(tag.schritte) : null, ohneEinheit: ohne,
      ueblich: ok ? Math.round(median(ref)) : null, stufe, n_ref: ref.length, v: FK.VERSIONS.alltag };
  };
  /** Kurzer Text zum Alltag eines Tages («Alltag 340 kcal · 9 800 Schritte»); leer, wo er nicht gilt (Trainingstag, kein Wert). fmt = Zahlenformat der Seite. */
  FK.alltagText = function (al, fmt, kurz) {
    if (!al || !al.ohneEinheit) return "";
    return `Alltag ${fmt(al.kcal, 0)} kcal${al.schritte != null && !kurz ? ` · ${fmt(al.schritte, 0)} Schritte` : ""}`;
  };
  /** Einordnung des Alltags gegen die eigenen Tage ohne Einheit: «wenig» / «üblich» / «viel (üblich 180 kcal)»; leer ohne genug Vergleichstage. */
  FK.alltagStufe = (al, fmt) => (al && al.ohneEinheit && al.stufe ? `${al.stufe} (üblich ${fmt(al.ueblich, 0)} kcal)` : "");
  /** stand-1.0 (Silas 5.12.2026: «zeigen, seit wann das letzte Mal aktualisiert wurde», «die Seite scheint nicht aktualisiert zu haben»): wann die Daten zuletzt eingespielt wurden
   *  (D.updated «05.12.2026 07:04» und D.updated_lauf «Morgen-Update» / «Tag-Update» / «Nacht-Update»), wie alt das ist und wann das nächste Update ansteht.
   *  Die Uhrzeiten der Updates stehen in FK.UPDATE_ZEITEN (Morgen 07:00 und 11:00, Tag-Update zu jeder vollen Stunde um :15 von 08:15 bis 22:15, seit 5.12.2026 auch 11:15, Nacht 22:56); Läufe können sich um Minuten verspäten, darum «ca.».
   *  «alt»: tagsüber (8–22 Uhr) mehr als 2,5 Stunden – dann ist ein Lauf ausgefallen. Nachts ist das Alter normal.
   *  start-speicher-1.0 (V9.99.76): solange die Daten aus dem Speicher stammen und der Server noch nicht bestätigt hat, dass es keine neueren gibt (window.SPUREN_AUS_SPEICHER), steht nie «ausgefallen». */
  FK.UPDATE_ZEITEN = Object.freeze(["07:00", "08:15", "09:15", "10:15", "11:00", "11:15", "12:15", "13:15", "14:15", "15:15", "16:15", "17:15", "18:15", "19:15", "20:15", "21:15", "22:15", "22:56"]);
  FK.standAlter = function (D, jetzt) {
    const m = D && typeof D.updated === "string" ? /^(\d{2})\.(\d{2})\.(\d{4}) (\d{2}):(\d{2})$/.exec(D.updated.trim()) : null;
    if (!m) return null;
    const t = new Date(+m[3], +m[2] - 1, +m[1], +m[4], +m[5]), ok = jetzt instanceof Date && isFinite(jetzt);
    const min = ok ? Math.round((jetzt - t) / 60000) : null, stunde = ok ? jetzt.getHours() : null;
    /* offline-hinweis-1.0 (Restaufgaben 14.12.2026): ohne Netz kann die Seite nicht wissen, ob ein Update ausgefallen ist; dann steht «(offline)» statt der Ausfallmeldung. */
    const veraltet = min != null && min > 150 && stunde >= 8 && stunde < 22 && !(typeof window !== "undefined" && window.SPUREN_AUS_SPEICHER);
    const offline = typeof navigator !== "undefined" && navigator.onLine === false;
    return { art: typeof D.updated_lauf === "string" && D.updated_lauf ? D.updated_lauf : null, uhr: `${m[4]}:${m[5]}`, datum: `${m[1]}.${m[2]}.`, heute: ok && t.toDateString() === jetzt.toDateString(),
      min: min != null && min >= 0 ? min : null, alt: veraltet && !offline, offline: veraltet && offline, naechstes: ok ? FK.naechstesUpdate(jetzt) : null };
  };
  FK.naechstesUpdate = function (jetzt) {
    const hm = (d) => d.getHours() * 60 + d.getMinutes(), jetztMin = hm(jetzt);
    const z = FK.UPDATE_ZEITEN.find((s) => { const [h, m] = s.split(":"); return +h * 60 + +m > jetztMin; });
    return z || FK.UPDATE_ZEITEN[0];
  };
  FK.alterText = (min) => (min == null ? "" : min < 2 ? "gerade eben" : min < 60 ? `vor ${min} min` : min < 1440 ? `vor ${Math.floor(min / 60)} h${min % 60 ? " " + (min % 60) + " min" : ""}` : `vor ${Math.floor(min / 1440)} Tg`);
  FK.standText = function (s, mitNaechstem) {
    if (!s) return "";
    const wann = s.heute ? s.uhr : `${s.datum} ${s.uhr}`;
    return `Daten: ${s.art || "Update"} ${wann}${s.min != null ? " · " + FK.alterText(s.min) : ""}${s.alt ? " – ein Update ist ausgefallen" : s.offline ? " (offline)" : ""}${mitNaechstem && s.naechstes ? " · nächstes ca. " + s.naechstes : ""}`;
  };
  /** alltag-puls-1.0 (V9.59.0, Silas 5.12.2026: «immer der Puls von Cirqa, fortlaufend aktualisiert; kommt eine Einheit, überschreibt sie den Zeitabschnitt»; «Belastung ist immer noch 0.0»):
   *  Der Puls des Bands ausserhalb der Einheiten zählt zur Belastung des Tages. Das Tag-Update speichert je Tag die Minuten je 5-bpm-Stufe ab 70 bpm (pulsAlltag.h, 19 Stufen,
   *  die letzte «160 und mehr»); die Zeitfenster der Einheiten sind dabei schon herausgenommen (dort zählt nur die Einheit: das Band misst in Einheiten oft viel zu tief).
   *  Last je Minute = 100/60 · ((Puls − Ruhepuls) / (Schwellenpuls − Ruhepuls))², also dieselbe Art Rechnung wie bei den Einheiten, nur vom Ruhepuls aus gerechnet;
   *  unter 70 bpm (Sitzen, Schlaf) zählt nichts. Eigene Festlegung, an zwei Tagen von Hand geprüft (ein Bürotag mit Spaziergang liegt im unteren Bereich der Skala): Die Pulsverteilung bleibt gespeichert,
   *  damit sich die Gewichtung nachstellen lässt. Nur eine Anzeige in der Belastung: Fitness, Form, Ampel, Tagesform und Coach rechnen weiter nur mit den Einheiten. */
  FK.ALLTAG_PULS = { ab: 70, stufe: 5, stufen: 19 };
  FK.ruhepulsFuer = function (byDate, date) {
    const d = byDate.get(date); if (d && isNum(d.rhr) && d.rhr > 0) return d.rhr;
    const r = []; for (let i = 1; i <= 14; i++) { const x = byDate.get(FK.addDays(date, -i)); if (x && isNum(x.rhr) && x.rhr > 0) r.push(x.rhr); }
    return r.length >= 5 ? median(r) : null;
  };
  /** Schwellenpuls für den Alltag: config.lthr.default (sonst Rad); fehlt er, bleibt der Alltags-Puls aus. */
  FK.lthrAus = (D) => { const l = D && D.config && D.config.lthr; const v = l && (isNum(l.default) ? l.default : isNum(l.rad) ? l.rad : null); return v; };
  FK.alltagPuls = function (tag, rhr, lthr) {
    const p = tag && tag.pulsAlltag; if (!p || !Array.isArray(p.h) || p.h.length !== FK.ALLTAG_PULS.stufen || !isNum(rhr) || !isNum(lthr) || lthr <= rhr + 20) return null;
    const { ab, stufe, stufen } = FK.ALLTAG_PULS; let tss = 0, min = 0;
    p.h.forEach((m, i) => { if (!isNum(m) || m <= 0) return; const mitte = ab + i * stufe + (i === stufen - 1 ? 5 : stufe / 2), x = Math.max(0, (mitte - rhr) / (lthr - rhr)); tss += m * (100 / 60) * Math.min(1.3, x) ** 2; min += m; });
    return { tss: Math.round(tss * 10) / 10, minuten: Math.round(min), bis: typeof p.bis === "string" ? p.bis : null, gezaehlt: isNum(p.min) ? p.min : null, ausgenommen: isNum(p.ex) ? p.ex : null, v: FK.VERSIONS.alltag_puls };
  };
  /** Text zur Last des Alltags («davon Alltag 14 (Band-Puls bis 12:58)»); leer, wo es keinen Alltags-Puls gibt oder er nichts beiträgt. */
  FK.alltagPulsText = (r, fmt) => (r && r.alltagPuls && isNum(r.tssAlltag) && r.tssAlltag >= 0.5 ? `davon Alltag ${fmt(r.tssAlltag, 0)}${r.alltagPuls.bis ? ` (Band-Puls bis ${r.alltagPuls.bis})` : ""}` : "");
  /** belastung-21-1.0 (Silas 5.12.2026: «bei Belastung wie bei WHOOP 21 als Maximum statt Prozent»): die Belastung des Tages auf der Skala 0–21, 21 = 100 % der bisherigen Rechnung
   *  (ringe-1.2: 100·(1 − 2^(−Tageslast/Fitness))). Stufen wie bei WHOOP: leicht bis 9,9, mittel 10–13,9, hoch 14–17,9, maximal ab 18. Nur die Darstellung ändert sich, nicht die Rechnung. */
  FK.STRAIN_MAX = 21;
  FK.strainStufe = (s) => (!isNum(s) ? null : s < 10 ? "leicht" : s < 14 ? "mittel" : s < 18 ? "hoch" : "maximal");
  FK.ringeVerlauf = function (days, acts, bisISO, n, opt) {
    n = n || 7; const aktBis = opt && opt.aktBis ? opt.aktBis : null;
    const byDate = new Map((days || []).map((d) => [d.date, d]));
    const loads = new Map(); for (const a of acts || []) if (a && a.date && FK.zaehlt(a)) loads.set(a.date, (loads.get(a.date) || 0) + (isNum(a.tss) ? a.tss : 0));   // ringe-1.2: mit Krafttraining (kraft-last-1.0)
    const dates = [...loads.keys(), ...(days || []).map((d) => d.date)].sort();
    const von = FK.addDays(bisISO, -(n - 1));
    const P = dates.length ? FK.pmc(loads, dates[0] < von ? dates[0] : von, bisISO) : [];
    const ctlAm = new Map(P.map((p) => [p.date, p.ctl]));
    const out = [];
    for (let i = n - 1; i >= 0; i--) {
      const date = FK.addDays(bisISO, -i), d = byDate.get(date) || {};
      const EN = FK.erholungNacht(byDate, date), zH = EN.zH, zR = EN.zR, erholung = EN.erholung, quelleE = EN.quelle;
      const schlaf = isNum(d.sleepScore) ? Math.round(d.sleepScore) : null;
      const tssE = loads.get(date) || 0, ctl = ctlAm.get(FK.addDays(date, -1));
      const ap = FK.alltagPuls(d, FK.ruhepulsFuer(byDate, date), opt && opt.lthr), tss = tssE + (ap ? ap.tss : 0);   // alltag-puls-1.0: Einheiten + Alltag (Puls ausserhalb der Einheiten)
      // Tag noch nicht eingespielt (aktBis): Belastung offen statt 0 % «Ruhetag» – fehlend bleibt fehlend
      const offen = !!(aktBis && date > aktBis);
      const roh = !offen && isNum(ctl) && ctl >= 5 ? 100 * (1 - Math.pow(2, -tss / ctl)) : null, belastung = roh == null ? null : Math.round(roh);
      const strain = roh == null ? null : Math.round(roh * 0.21 * 10) / 10;   // belastung-21-1.0: dieselbe Rechnung auf der Skala 0–21 wie bei WHOOP (21 = 100 %), eine Nachkommastelle
      out.push({ date, erholung, quelleE, zH, zR, hrv: isNum(d.hrv) ? d.hrv : null, rhr: isNum(d.rhr) ? d.rhr : null, n_ref: EN.n_ref,
        schlaf, sleepH: isNum(d.sleepH) ? d.sleepH : null, bedarfH: isNum(d.schlafBedarf) && d.schlafBedarf > 0 ? d.schlafBedarf / 60 : null, belastung, strain, belastungOffen: offen, tss: offen ? null : tss, tssE: offen ? null : tssE, tssAlltag: offen || !ap ? null : ap.tss, alltagPuls: offen ? null : ap, ctl: isNum(ctl) ? ctl : null, alltag: FK.alltagTag(days, acts, date), v: FK.VERSIONS.ringe });
    }
    return out;
  };
  FK.ringe = (days, acts, dateISO) => FK.ringeVerlauf(days, acts, dateISO, 1)[0];
  /** V9.99.125 schlaf-ring-1.0 (Prüfung 21.12.2026): der Ring zeigt Garmins Schlafwert (0–100), nicht die Dauer. Zeile darunter: geschlafene Dauer, mit Bedarf (Garmin, Minuten
   *  in schlafBedarf) «7 h 07 von 8 h 30 Bedarf». std = Zeitformat der Seite. Ohne Dauer null. */
  FK.schlafDauerText = function (sleepH, bedarfH, std) {
    if (!isNum(sleepH)) return null;
    const f = std || ((h) => String(h));
    return isNum(bedarfH) && bedarfH > 0 ? `${f(sleepH)} von ${f(bedarfH)} Bedarf` : f(sleepH);
  };
  FK.ringFarbe = (v) => (v == null ? "unbekannt" : v >= 67 ? "gut" : v >= 34 ? "mittel" : "tief");
  /** ringe-whoop-1.0 (Silas 4.12.2026: «die Farben kannst du von Whoop kopieren, 1:1»): Farben der WHOOP Brand & Design Guidelines (developer.whoop.com,
   *  für Anwendungen gedacht, die WHOOP-Daten zeigen): Recovery hoch 100–67 % grün, mittel 66–34 % gelb, tief 33–0 % rot (Schwellen = ringFarbe),
   *  Sleep, Strain und der Hintergrundverlauf der App. Nur Farben – kein Logo, keine Schrift. */
  FK.WHOOP = Object.freeze({ gruen: "#16EC06", gelb: "#FFDE00", rot: "#FF0026", schlaf: "#7BA1BB", belastung: "#0093E7", hintergrund: Object.freeze(["#283339", "#101518"]) });
  FK.zonenFarbe = (v) => { const z = FK.ringFarbe(v); return z === "gut" ? FK.WHOOP.gruen : z === "mittel" ? FK.WHOOP.gelb : z === "tief" ? FK.WHOOP.rot : null; };
  const WOCHENTAGE = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
  /** Wochentag («Fr») eines Datums JJJJ-MM-TT – in UTC gerechnet, damit die Zeitzone nie einen Tag verschiebt. */
  FK.wochentag = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ""); return m ? WOCHENTAGE[new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay()] : ""; };
  /** «04.12.» aus JJJJ-MM-TT (zweistellig wie die Achse der Grafiken). */
  FK.datumKurz = (iso) => { const m = /^\d{4}-(\d{2})-(\d{2})/.exec(iso || ""); return m ? `${m[2]}.${m[1]}.` : ""; };
  /** ringe-tage-1.0: Zeilen der 7-Tage-Liste unter den Ringen, neuester Tag oben. T = Ergebnis von ringeVerlauf (alt → neu). Jeder Tag zeigt Wochentag und
   *  Datum, die drei Werte und die Rohwerte dahinter; Lücken bleiben null (nie ein anderer Tag eingesetzt). */
  FK.ringeZeilen = function (T, heuteISO) {
    return (T || []).slice().reverse().map((x) => ({
      date: x.date, wt: FK.wochentag(x.date), datum: FK.datumKurz(x.date),
      bezug: x.date === heuteISO ? "heute" : heuteISO && x.date === FK.addDays(heuteISO, -1) ? "gestern" : "",
      erholung: x.erholung, zone: FK.ringFarbe(x.erholung), schlaf: x.schlaf, belastung: x.belastung, strain: x.strain == null ? null : x.strain, offen: !!x.belastungOffen,
      hrv: x.hrv, rhr: x.rhr, sleepH: x.sleepH, tss: x.tss, tssE: x.tssE == null ? null : x.tssE, tssAlltag: x.tssAlltag == null ? null : x.tssAlltag, alltag: x.alltag || null,
    }));
  };
  /** ringe-graf-1.0: Beschriftung der Tage auf der Achse wie bei WHOOP: Wochentag und Tageszahl («Fr» / «04.»); der erste Tag und jeder Monatserste tragen den Monat dazu
   *  («28.11.»), damit der Monat nie fehlt und doch alle sieben Tage auf die schmale Achse passen. */
  FK.achsenLabel = (iso, i) => { const m = /^\d{4}-(\d{2})-(\d{2})/.exec(iso || ""); return m ? [FK.wochentag(iso), i === 0 || m[2] === "01" ? `${m[2]}.${m[1]}.` : `${m[2]}.`] : ["", ""]; };
  /** ringe-graf-1.0: auf welcher Seite des Punkts steht der Prozentwert («oben»/«unten»), damit sich Werte, Punkte und die Werte der anderen Linie nicht überdecken.
   *  yE, yB = Pixelhöhen der Punkte von Erholung und Belastung je Tag (null = fehlt). Vorzug: Erholung oben, Belastung unten; sonst die erste Lage ohne Überdeckung,
   *  zuletzt die mit den wenigsten. o: h Texthöhe, d Abstand Punktmitte–Textmitte, r Punktradius, oben/unten Grenzen der Zeichenfläche (Pixel). */
  FK.labelSeiten = function (yE, yB, o) {
    o = Object.assign({ h: 14, d: 16, r: 7, oben: 0, unten: 1e9 }, o || {});
    const box = (y, s) => { const c = s === "oben" ? y - o.d : y + o.d; return [c - o.h / 2, c + o.h / 2]; };
    const pkt = (y) => [y - o.r, y + o.r];
    const schnitt = (a, b) => a[0] < b[1] && b[0] < a[1];
    const draussen = (b) => b[0] < o.oben || b[1] > o.unten;
    const e = [], b = [];
    for (let i = 0; i < yE.length; i++) {
      const hatE = yE[i] != null, hatB = yB[i] != null;
      let best = null;
      for (const [se, sb] of [["oben", "unten"], ["oben", "oben"], ["unten", "unten"], ["unten", "oben"]]) {
        const bE = hatE ? box(yE[i], se) : null, bB = hatB ? box(yB[i], sb) : null;
        let k = 0;
        if (bE && draussen(bE)) k++;
        if (bB && draussen(bB)) k++;
        if (bE && hatB && schnitt(bE, pkt(yB[i]))) k++;
        if (bB && hatE && schnitt(bB, pkt(yE[i]))) k++;
        if (bE && bB && schnitt(bE, bB)) k++;
        if (best == null || k < best.k) best = { k, se, sb };
        if (k === 0) break;
      }
      e.push(hatE ? best.se : null); b.push(hatB ? best.sb : null);
    }
    return { e, b };
  };
  /** ringe-heute-1.0: ein Satz zur Erholung einer Nacht («Nicht erholt: HRV klar unter deinem Normal, Ruhepuls klar erhöht.»). r = Eintrag aus ringeVerlauf.
   *  Beschreibt nur die Messwerte gegen die eigenen 60 Tage – kein Rat zum Training. */
  FK.erholungSatz = function (r) {
    if (!r || r.erholung == null) return r && (r.hrv != null || r.rhr != null) ? "Zu wenige Vergleichstage – noch keine Erholung." : "Keine Morgenwerte – Erholung noch offen.";
    const z = FK.ringFarbe(r.erholung), kopf = z === "gut" ? "Gut erholt" : z === "mittel" ? "Mittel erholt" : "Nicht erholt", t = [];
    if (r.zH != null) t.push(r.zH <= -1 ? "HRV klar unter deinem Normal" : r.zH <= -0.5 ? "HRV unter deinem Normal" : r.zH >= 0.5 ? "HRV über deinem Normal" : "HRV im Normal");
    if (r.zR != null) t.push(r.zR >= 1 ? "Ruhepuls klar erhöht" : r.zR >= 0.5 ? "Ruhepuls leicht erhöht" : r.zR <= -0.5 ? "Ruhepuls tiefer als sonst" : "Ruhepuls im Normal");
    return `${kopf}: ${t.join(", ")}.`;
  };
  /** Anzeige: gerundete Fitness und Ermüdung; Form = Differenz dieser gerundeten Werte, damit sie sichtbar aufgeht. */
  FK.pmcAnzeige = function (p) {
    if (!p || !isNum(p.ctl) || !isNum(p.atl)) return null;
    const f = Math.round(p.ctl), e = Math.round(p.atl);
    return { datum: p.date, fitness: f, ermuedung: e, form: f - e, form_exakt: +(p.ctl - p.atl).toFixed(1),
      form_tagesbeginn: isNum(p.tsbStart) ? Math.round(p.tsbStart) : null, last: p.last, v: FK.VERSIONS.pmc };
  };

  /** status-1.1 (Prüfbericht vom 13.11.2026, Befund 3): Stand zu Tagesbeginn für «Heute» – Fitness und Ermüdung am Ende des Vortags; die
   *  Einheiten des Tages zählen noch nicht (wie die Ampel, readiness-2.1). Vorher rechnete «Heute» den laufenden Tag mit Last 0, bis das
   *  Nacht-Update die Einheit brachte: die Form lag morgens um etwa Ermüdung/7 − Fitness/42 zu hoch. Rechnung unverändert pmc-2.0. */
  FK.pmcMorgen = function (P, heuteISO) {
    if (!Array.isArray(P) || !P.length || !heuteISO) return null;
    let p = null;
    for (let i = P.length - 1; i >= 0; i--) if (P[i] && P[i].date < heuteISO) { p = P[i]; break; }
    const A = FK.pmcAnzeige(p); if (!A) return null;
    return Object.assign(A, { datum: heuteISO, bis: p.date, zu_tagesbeginn: true, form_tagesbeginn: A.form, last: 0 });
  };

  /* ---------------- Intensitätsverteilung (zonen-2.0) ----------------
     Drei Bereiche nur mit ausdrücklich gültigen Schwellen: Pulsgrenzen aus dem Zonenprofil, das am Tag der Einheit galt
     (Obergrenze Z2 = LT1, Obergrenze Z3 = LT2), je Sportart. Ohne gültiges Profil: Garmin-Pulszonen der Uhr (Z1–2 / Z3 / Z4–5)
     nur zur Information, ohne Schwellenbezug und ohne Beurteilung. Nie Sportarten mischen. */
  FK.pulsGrenzen = function (zonen, sport, dateISO) {
    const P = FK.activeProfile(zonen, dateISO);
    const sc = P && (P.skalen || []).find((x) => x.disziplin === sport && x.metrik === "puls");
    const z2 = sc && sc.zonen.find((z) => z.z === "Z2"), z3 = sc && sc.zonen.find((z) => z.z === "Z3");
    if (!(z2 && z3 && isNum(z2.bis) && isNum(z3.bis))) return null;
    return { lt1: z2.bis, lt2: z3.bis, profil: P.name || P.id, ab: P.gueltig_ab, freigabe: (P.freigabe && P.freigabe.datum) || null };
  };
  /** Puls-Histogramm (5-bpm-Klassen ab 60, Sekunden) an zwei Grenzen teilen; innerhalb einer Klasse linear verteilt. */
  FK.histSplit = function (hh, lt1, lt2) {
    const z = [0, 0, 0];
    (hh || []).forEach((sec, i) => {
      if (!sec) return;
      const lo = 60 + 5 * i, f1 = Math.min(1, Math.max(0, (lt1 - lo) / 5)), f2 = Math.min(1, Math.max(0, (lt2 - lo) / 5));
      z[0] += sec * f1; z[1] += sec * (f2 - f1); z[2] += sec * (1 - f2);
    });
    return z;
  };
  FK.zone3 = function (a, zonen) {
    const g = a && a.date ? FK.pulsGrenzen(zonen, a.sport, a.date) : null;
    if (g && Array.isArray(a.hh) && a.hh.some((x) => x > 0)) return { basis: "profil", z: FK.histSplit(a.hh, g.lt1, g.lt2), grenzen: g };
    if (a && Array.isArray(a.zones) && a.zones.length >= 5) return { basis: "garmin", z: [a.zones[0] + a.zones[1], a.zones[2], a.zones[3] + a.zones[4]] };
    return null;
  };
  /** Summen je Basis für eine Sportart und einen Zeitraum [von, bis] (inklusive). */
  FK.zoneSummary = function (acts, zonen, sport, vonISO, bisISO) {
    const leer = () => ({ z: [0, 0, 0], s: 0, n: 0, wochen: new Set(), grenzen: [] });
    const out = { v: FK.VERSIONS.zonen, sport, von: vonISO, bis: bisISO, profil: leer(), garmin: leer(), ohne: 0 };
    for (const a of acts || []) {
      if (a.sport !== sport || !a.date || a.date < vonISO || a.date > bisISO) continue;
      const q = FK.zone3(a, zonen);
      if (!q) { out.ohne++; continue; }
      const B = out[q.basis];
      q.z.forEach((v, j) => (B.z[j] += v)); B.s += q.z[0] + q.z[1] + q.z[2]; B.n++;
      B.wochen.add(Math.floor((dayNum(a.date) + 3) / 7));          // Kalenderwoche Mo–So
      if (q.grenzen && !B.grenzen.some((g) => g.profil === q.grenzen.profil)) B.grenzen.push(q.grenzen);
    }
    for (const k of ["profil", "garmin"]) out[k].wochen = out[k].wochen.size;
    return out;
  };
  /** Prozent je Bereich, einzeln gerundet (Summe darf 99–101 % sein; das ist Rundung, kein Fehler). */
  FK.anteile = function (z) {
    const t = (z || []).reduce((s, v) => s + (v || 0), 0);
    if (!t) return null;
    const p = z.map((v) => Math.round((100 * v) / t));
    return { pct: p, summe: p.reduce((s, v) => s + v, 0), total_s: t };
  };
  /**
   * Einordnung ohne Pauschalurteil. Ergebnis: {status: "unsicher"|"beschreibung", text, hypothese, gruende, kontext}.
   * kontext: {wettkampf: {name, tage}, stundenProWoche, einheitenProWoche, bereitschaft}. Nie «zu viel»/rot.
   */
  FK.zoneVerdict = function (sum, kontext, opt) {
    opt = Object.assign({ minWochen: 3, minEinheiten: 6, minStunden: 6 }, opt || {});
    const k = kontext || {}, P = sum.profil, G = sum.garmin, gruende = [];
    const A = FK.anteile(P.z);
    let status = "beschreibung";
    if (!P.n) { status = "unsicher"; gruende.push(sum.sport === "schwimm" ? "für Schwimmen sind keine Pulsschwellen hinterlegt (Puls im Wasser zudem oft ungenau)" : "im Zeitraum keine Einheit mit gültigen, freigegebenen Pulsschwellen"); }
    else {
      if (P.wochen < opt.minWochen) gruende.push(`erst ${P.wochen} ${P.wochen === 1 ? "Woche" : "Wochen"} mit gültigen Schwellen (mindestens ${opt.minWochen})`);
      if (P.n < opt.minEinheiten) gruende.push(`nur ${P.n} ${P.n === 1 ? "Einheit" : "Einheiten"} (mindestens ${opt.minEinheiten})`);
      if (P.s / 3600 < opt.minStunden) gruende.push(`nur ${ZEIT_.hms(P.s)} Pulszeit (mindestens ${ZEIT_.std(opt.minStunden)})`);
      if (gruende.length) status = "unsicher";
    }
    if (G.n) gruende.push(`${G.n} ${G.n === 1 ? "Einheit" : "Einheiten"} nur mit Garmin-Pulszonen der Uhr: angezeigt, aber nicht beurteilt`);
    const ctx = [];
    if (k.wettkampf && isNum(k.wettkampf.tage)) ctx.push(`Wettkampfnähe (${k.wettkampf.name}: ${k.wettkampf.tage < 14 ? k.wettkampf.tage + " Tage" : Math.floor(k.wettkampf.tage / 7) + " Wochen"})`);
    ctx.push("Blockziel");
    ctx.push(k.bereitschaft ? `Erholungsstand (heute: ${k.bereitschaft})` : "Erholungsstand");
    const sp = k.sportName ? k.sportName + "-" : "", r1 = (x) => String(Math.round(x * 10) / 10);
    ctx.push(isNum(k.einheitenProWoche) ? `Häufigkeit (Ø ${r1(k.einheitenProWoche)} ${sp}Einheiten pro Woche)` : "Häufigkeit");
    ctx.push(isNum(k.stundenProWoche) ? `Belastung (Ø ${ZEIT_.std(k.stundenProWoche)} ${k.sportName ? k.sportName + " " : ""}pro Woche)` : "Belastung");
    const hypothese = "Einordnung als Hypothese, keine Vorgabe: Für Grundlagenblöcke auf der Langdistanz wird häufig ein grosser Anteil locker und wenig im mittleren Bereich beschrieben. " +
      "Ob das jetzt für dich passt, hängt ab von " + ctx.join(", ") + ".";
    let text;
    if (status === "unsicher") text = "Beurteilung unsicher: " + gruende.filter((g) => !/nur mit Garmin/.test(g)).join("; ") + ".";
    else text = `${A.pct[0]} % locker, ${A.pct[1]} % mittel, ${A.pct[2]} % hart – von ${fmtH(P.s)} Pulszeit in ${P.n} Einheiten (${P.wochen} Wochen).`;
    return { v: FK.VERSIONS.zonen, status, text, hypothese, gruende, anteile: A, kontext: ctx };
  };
  const fmtH = (s) => ZEIT_.hms(s);   // V9.79.0 zeitformat-2.0 (wie enduco: «1 h 18 min»)
  FK.fmtH = fmtH;
  /**
   * Bereitschaft für einen Tag. days: [{date, hrv, rhr, sleepH, sleepScore}], befinden: [{date, muede, muskel, stress, krank:[…], nachtdienst}]
   * Ergebnis: {status: bereit|normal|vorsichtig|nicht beurteilbar, gruende:[…], indikatoren:{…}, vertrauen, empfehlung}
   */
  FK.readiness = function (days, acts, befinden, dateISO, opt) {
    opt = Object.assign({ hrvWin: 7, refLong: 60, refShort: 28, minRefLong: 20, minRefShort: 14 }, opt || {});
    const byDate = new Map((days || []).map((d) => [d.date, d]));
    const bef = new Map((befinden || []).map((b) => [b.date, b]));
    const get = (off) => byDate.get(FK.addDays(dateISO, off)) || {};
    const series = (key, from, to, ok) => { const out = []; for (let i = from; i <= to; i++) { const v = get(i)[key]; if (ok(v)) out.push(v); } return out; };
    const today = bef.get(dateISO) || null;
    const shift = [0, -1, -2, -3].some((o) => (bef.get(FK.addDays(dateISO, o)) || {}).nachtdienst);
    const ind = {};
    // HRV: ln-Mittel 7 Tage gegen eigene Referenz (Tage −60…−8, sonst −35…−8); kleinste relevante Änderung 0,5 SD
    const ln = (a) => a.map(Math.log);
    const h7raw = []; for (let i = -(opt.hrvWin - 1); i <= 0; i++) { const v = get(i).hrv; if (HRV_OK(v)) h7raw.push({ off: i, v }); }
    let refL = series("hrv", -opt.refLong, -opt.hrvWin - 1, HRV_OK);
    let refKind = "60 Tage";
    if (refL.length < opt.minRefLong) { refL = series("hrv", -(opt.refShort + opt.hrvWin), -opt.hrvWin - 1, HRV_OK); refKind = "28 Tage"; }
    const hrvToday = HRV_OK(get(0).hrv) ? get(0).hrv : null;
    if (h7raw.length < 4) ind.hrv = { status: "unbekannt", grund: h7raw.length ? `HRV nur an ${h7raw.length} von 7 Tagen` : "HRV fehlt", wert: hrvToday };
    else if (refL.length < (refKind === "60 Tage" ? opt.minRefLong : opt.minRefShort)) ind.hrv = { status: "unbekannt", grund: `Referenz ungenügend (${refL.length} Werte, mindestens ${opt.minRefShort})`, wert: hrvToday };
    else {
      const rm = mean(ln(refL)), rs = sd(ln(refL)) || 0.05;
      // einzelner Ausreisser (|z| > 3) zählt nicht in den 7-Tage-Schnitt. V6.4.4: nur ein einzelner – liegen mehrere Tage so weit weg,
      // ist das eine echte Veränderung und zählt (vorher fielen sie alle weg: Schnitt aus wenigen oder gar keinen Werten)
      const weit = h7raw.filter((x) => Math.abs((Math.log(x.v) - rm) / rs) > 3);
      const outl = weit.length === 1 ? weit : [];
      const use = h7raw.filter((x) => !outl.includes(x));
      const m7 = mean(use.map((x) => Math.log(x.v)));
      const z = (m7 - rm) / rs;
      const st = z < -1 ? "deutlich unter Referenz" : z < -0.5 ? "unter Referenz" : z > 0.5 ? "über Referenz" : "im Bereich";
      ind.hrv = { status: st, z: +z.toFixed(2), wert7: Math.round(Math.exp(m7)), ref: Math.round(Math.exp(rm)), refLo: Math.round(Math.exp(rm - 0.5 * rs)), refHi: Math.round(Math.exp(rm + 0.5 * rs)),
        referenz: refKind, n7: use.length, ausreisser: outl.map((x) => FK.addDays(dateISO, x.off)), wert: hrvToday };
      if (shift) ind.hrv.hinweis = "Nachtdienst: Nachtwerte eingeschränkt vergleichbar";
    }
    // Ruhepuls: Mittel der letzten 3 Tage gegen Referenz; 0 Messungen = unbekannt
    const r3 = series("rhr", -2, 0, RHR_OK);
    let rref = series("rhr", -opt.refLong, -8, RHR_OK); let rKind = "60 Tage";
    if (rref.length < opt.minRefLong) { rref = series("rhr", -35, -8, RHR_OK); rKind = "28 Tage"; }
    if (r3.length < 2) ind.rhr = { status: "unbekannt", grund: r3.length ? "Ruhepuls nur an 1 von 3 Tagen" : "keine Ruhepulsmessung" };
    else if (rref.length < opt.minRefShort) ind.rhr = { status: "unbekannt", grund: `Referenz ungenügend (${rref.length} Werte)` };
    else {
      const m3 = mean(r3), rm = mean(rref), rs = Math.max(1.5, sd(rref) || 1.5);
      const d = m3 - rm;
      ind.rhr = { status: d >= Math.max(7, 2 * rs) ? "deutlich erhöht" : d >= Math.max(3, rs) ? "erhöht" : "im Bereich", wert3: +m3.toFixed(1), ref: +rm.toFixed(1), diff: +d.toFixed(1), referenz: rKind };
    }
    // readiness-3.0 (V8.4, Silas' Wunsch vom 18.11.2026: «strenger, wie Whoop»): Erholung der Nacht – HRV und Ruhepuls dieser einen Nacht gegen deine
    // 60 Tage (wie der Ring «Erholung»). Das 7-Tage-Mittel oben glättet einzelne schlechte Nächte weg; an Tagen, die bis 2.3 «ok» waren, die Nacht aber
    // tief, lag der Puls bei gleicher Leistung messbar höher (an den eigenen Daten geprüft). Unter 34 % schwaches Zeichen, «bereit» erst ab 50 %.
    const EN = FK.erholungNacht(byDate, dateISO);
    if (EN.erholung == null) ind.erholung = { status: "unbekannt", grund: EN.hrv == null && EN.rhr == null ? "HRV und Ruhepuls dieser Nacht fehlen" : "zu wenig Referenz (unter 14 Tage)" };
    else if (shift) ind.erholung = { status: "nicht vergleichbar", wert: EN.erholung, grund: "Nachtdienst angegeben" };
    else ind.erholung = { status: EN.erholung < FK.ERHOLUNG.warn ? "tief" : EN.erholung < FK.ERHOLUNG.bereit ? "mittel" : "gut", wert: EN.erholung, quelle: EN.quelle,
      zH: EN.zH == null ? null : +EN.zH.toFixed(2), zR: EN.zR == null ? null : +EN.zR.toFixed(2) };
    // readiness-3.0: Atemfrequenz und Hauttemperatur der Nacht (wie Whoop; eigene Grenzen, Miller et al. 2020, Mason et al. 2022)
    const at0 = get(0).atem, atRef = series("atem", -28, -1, (v) => isNum(v) && v > 0);
    if (!isNum(at0) || at0 <= 0) ind.atem = { status: "unbekannt", grund: "Atemfrequenz der Nacht fehlt" };
    else if (atRef.length < FK.NACHT.min_naechte) ind.atem = { status: "unbekannt", wert: at0, grund: `erst ${atRef.length} Nächte mit Atemfrequenz (ab ${FK.NACHT.min_naechte} beurteilt)` };
    else { const med = median(atRef), d = at0 - med; ind.atem = { status: d >= FK.NACHT.atem_diff ? "erhöht" : "im Bereich", wert: at0, ref: +med.toFixed(1), diff: +d.toFixed(1) }; }
    const ht = get(0).haut, htN = series("haut", -60, -1, isNum).length;
    if (!isNum(ht)) ind.haut = { status: "unbekannt", grund: "Hauttemperatur der Nacht fehlt" };
    else if (htN < FK.NACHT.min_naechte) ind.haut = { status: "unbekannt", wert: ht, grund: `erst ${htN} Nächte mit Hauttemperatur (ab ${FK.NACHT.min_naechte} beurteilt)` };
    else ind.haut = { status: ht >= FK.NACHT.haut_diff ? "erhöht" : "im Bereich", wert: ht };
    // Schlaf
    const s0 = get(0).sleepH;
    const sref = series("sleepH", -28, -1, (v) => isNum(v) && v > 0);
    if (!isNum(s0) || s0 <= 0) ind.schlaf = { status: "unbekannt", grund: "Schlaf der letzten Nacht fehlt" };
    else if (shift) ind.schlaf = { status: "nicht vergleichbar", wert: s0, grund: "Nachtdienst angegeben: Schlaf ausserhalb der üblichen Zeit" };
    else {
      const sm = mean(sref);
      const st = s0 < 5 ? "sehr kurz" : (s0 < 6 || (isNum(sm) && s0 < sm - 1.5)) ? "kurz" : "ausreichend";
      ind.schlaf = { status: st, wert: +s0.toFixed(2), ref: isNum(sm) ? +sm.toFixed(1) : null, score: get(0).sleepScore ?? null, bedarf: isNum(get(0).schlafBedarf) && get(0).schlafBedarf > 0 ? +(get(0).schlafBedarf / 60).toFixed(2) : null };
    }
    // Belastung: 7 Tage gegen 28 Tage (je Woche), dazu 3 Tage gegen üblich. readiness-2.1 (Audit V6.4 B3): bis gestern – die Ampel ist der
    // Stand am Morgen; eine Einheit des Tages ändert sie nicht mehr (bis 2.0 zählte der Tag selbst mit, auch in ampel-pruefung-1.0)
    const L = FK.dailyLoad(acts);
    const sumL = (a, b) => { let s = 0; for (let i = a; i <= b; i++) s += L.get(FK.addDays(dateISO, i)) || 0; return s; };
    const anyHist = (acts || []).some((a) => a.date && a.date <= FK.addDays(dateISO, -21));
    if (!anyHist) ind.last = { status: "unbekannt", grund: "weniger als 3 Wochen Trainingsdaten" };
    else {
      const a7 = sumL(-7, -1), c28 = sumL(-28, -1) / 4, a3 = sumL(-3, -1), t3 = sumL(-28, -1) / 28 * 3;
      const acwr = c28 > 0 ? a7 / c28 : null;
      const st = (acwr != null && acwr > 1.5) || (t3 > 0 && a3 > 2.2 * t3) ? "hoch" : (acwr != null && acwr < 0.6) ? "tief" : "üblich";
      ind.last = { status: st, akut7: Math.round(a7), chronisch7: Math.round(c28), verhaeltnis: acwr != null ? +acwr.toFixed(2) : null, tage3: Math.round(a3) };
    }
    // Befinden (eigene Angabe) und Krankheitszeichen
    // readiness-2.0: Befinden auf der Skala des Eintrags (befinden-2.0: 1–7, ältere 1–5) als Anteil 0 (bestens) … 1 (schlechteste Stufe);
    // belastet ab 0,75 (5er: 4–5, 7er: 6–7), mittel ab 0,5 (5er: 3, 7er: 4–5) – für alte Einträge genau wie readiness-1.0
    const BEF = [["schlaf", "Schlaf"], ["muede", "Energie"], ["muskel", "Beine"], ["stress", "Kopf"]];
    const skB = today && (today.skala === 7 || today.v === "befinden-2.0") ? 7 : 5;
    const antB = (k) => (today && Number.isInteger(today[k]) && today[k] >= 1 && today[k] <= skB ? (today[k] - 1) / (skB - 1) : null);
    const teileB = BEF.map(([k, l]) => ({ k, l, v: today ? today[k] : null, a: antB(k) })).filter((x) => x.a != null);
    if (!today || !teileB.length) ind.befinden = { status: "nicht angegeben" };
    else {
      const worst = Math.max(...teileB.map((x) => x.a));
      ind.befinden = { status: worst >= 0.75 ? "belastet" : worst >= 0.5 ? "mittel" : "gut", skala: skB, schlaf: today.schlaf ?? null, muede: today.muede ?? null, muskel: today.muskel ?? null, stress: today.stress ?? null,
        belastet: teileB.filter((x) => x.a >= 0.75).map((x) => `${x.l} ${x.v}/${skB}`) };
    }
    const krank = today && Array.isArray(today.krank) && today.krank.length ? today.krank : null;
    if (krank) ind.krank = { status: "angegeben", zeichen: krank };
    // readiness-2.3 (V8.1, befinden-2.1): Motivation (Skala des Eintrags) und Schmerzen. Tiefe Motivation (6–7 von 7) ist ein schwaches Zeichen – allein
    // ändert sie nichts; deutliche Schmerzen ein starkes (Gesundheit vor Training), leichte ein schwaches.
    const motA = antB("motivation");
    if (motA != null) ind.motivation = { status: motA >= 0.75 ? "tief" : motA >= 0.5 ? "mittel" : "gut", wert: today.motivation, skala: skB };
    const sz = today && today.schmerz && ["leicht", "deutlich"].includes(today.schmerz.stufe) ? today.schmerz : null;
    if (sz) ind.schmerz = { status: sz.stufe, ort: Array.isArray(sz.ort) ? sz.ort.slice() : [] };

    // Entscheidung: transparent, ohne Prozentmodell
    const reasons = []; let strong = 0, weak = 0;
    const add = (w, txt, kind) => { reasons.push({ w, txt, kind }); };
    if (krank) { strong++; add(10, `Krankheitszeichen angegeben (${krank.join(", ")})`, "krank"); }
    if (ind.befinden.status === "belastet") { strong++; add(8, `Befinden: ${ind.befinden.belastet.join(", ")} (deine Angabe)`, "befinden"); }
    const ortText = (x) => (x.ort.length ? ": " + x.ort.join(", ") : "");
    if (ind.schmerz && ind.schmerz.status === "deutlich") { strong++; add(8, `Schmerzen deutlich${ortText(ind.schmerz)} (deine Angabe)`, "schmerz"); }
    else if (ind.schmerz) { weak++; add(3, `Schmerzen leicht${ortText(ind.schmerz)} (deine Angabe)`, "schmerz"); }
    if (ind.motivation && ind.motivation.status === "tief") { weak++; add(3, `Motivation tief (${ind.motivation.wert}/${skB}, deine Angabe)`, "motivation"); }
    if (ind.hrv.status === "deutlich unter Referenz") { strong++; add(7, `HRV 7 Tage Ø ${ind.hrv.wert7} ms deutlich unter deiner Referenz (${ind.hrv.refLo}–${ind.hrv.refHi} ms)`, "hrv"); }
    else if (ind.hrv.status === "unter Referenz") { weak++; add(5, `HRV 7 Tage Ø ${ind.hrv.wert7} ms unter deiner Referenz (${ind.hrv.refLo}–${ind.hrv.refHi} ms)`, "hrv"); }
    if (ind.rhr.status === "deutlich erhöht") { strong++; add(7, `Ruhepuls 3 Tage Ø ${fmt1(ind.rhr.wert3)} bpm, ${fmt1(ind.rhr.diff)} über Referenz ${fmt1(ind.rhr.ref)}`, "rhr"); }
    else if (ind.rhr.status === "erhöht") { weak++; add(5, `Ruhepuls 3 Tage Ø ${fmt1(ind.rhr.wert3)} bpm, ${fmt1(ind.rhr.diff)} über Referenz ${fmt1(ind.rhr.ref)}`, "rhr"); }
    if (ind.erholung.status === "tief") { weak++; add(5, `Erholung der Nacht ${ind.erholung.wert} %: HRV und Ruhepuls dieser Nacht unter deinem Schnitt der 60 Tage`, "erholung"); }
    else if (ind.erholung.status === "mittel") add(2, `Erholung der Nacht ${ind.erholung.wert} % – für «bereit» braucht es ${FK.ERHOLUNG.bereit} %`, "erholung-info");
    if (ind.atem.status === "erhöht") { weak++; add(5, `Atemfrequenz im Schlaf ${fmt1(ind.atem.wert)} /min, ${fmt1(ind.atem.diff)} über deinem Schnitt – mögliches Krankheitszeichen`, "atem"); }
    if (ind.haut.status === "erhöht") { weak++; add(5, `Hauttemperatur in der Nacht +${fmt1(ind.haut.wert)} °C über deinem Normalwert – mögliches Krankheitszeichen`, "haut"); }
    if (ind.schlaf.status === "sehr kurz") { strong++; add(6, `Schlaf ${ZEIT_.std(ind.schlaf.wert)}`, "schlaf"); }
    // readiness-2.0 (an deinen Daten geprüft, ampel-pruefung-1.0): 5–6 h Schlaf zeigten keinen höheren Puls bei gleicher Leistung → nur Hinweis
    else if (ind.schlaf.status === "kurz") add(1, `Schlaf ${ZEIT_.std(ind.schlaf.wert)}${ind.schlaf.ref ? ` (sonst Ø ${ZEIT_.std(ind.schlaf.ref)})` : ""} – nur Hinweis`, "schlaf-info");
    if (ind.last.status === "hoch") { weak++; add(4, `Belastung hoch: 7 Tage ${ind.last.akut7} gegen Ø ${ind.last.chronisch7} je Woche`, "last"); }
    if (ind.befinden.status === "mittel") add(2, "Befinden mittel (deine Angabe)", "befinden");
    const objKnown = ["hrv", "rhr", "schlaf"].filter((k) => ind[k] && !["unbekannt", "nicht vergleichbar"].includes(ind[k].status));
    let status;
    if (strong || weak >= 2) status = "vorsichtig";
    else if (objKnown.length < 2) status = "nicht beurteilbar";
    else if (weak === 1 || ind.befinden.status === "mittel") status = "normal";
    else if (objKnown.length >= 2 && (ind.hrv.status === "im Bereich" || ind.hrv.status === "über Referenz") && ind.schlaf.status === "ausreichend" && ind.erholung.status === "gut") status = "bereit";
    else status = "normal";
    if (status === "nicht beurteilbar") {
      for (const k of ["hrv", "rhr", "schlaf"]) if (ind[k] && ["unbekannt", "nicht vergleichbar"].includes(ind[k].status)) add(3, labelOf(k) + ": " + (ind[k].grund || ind[k].status), "fehlt");
    }
    if (status === "bereit" || (status === "normal" && reasons.length < 2)) {
      // V6.4.4 (D1): positive Gründe nur, wenn der Wert wirklich im Bereich liegt – nie «im Bereich» neben «unter Referenz»
      if (ind.hrv.wert7 && (ind.hrv.status === "im Bereich" || ind.hrv.status === "über Referenz")) add(1, `HRV 7 Tage Ø ${ind.hrv.wert7} ms ${ind.hrv.status === "über Referenz" ? "über" : "im Bereich"} deiner Referenz (${ind.hrv.refLo}–${ind.hrv.refHi} ms)`, "hrv+");
      if (ind.rhr.wert3 && ind.rhr.status === "im Bereich") add(1, `Ruhepuls Ø ${fmt1(ind.rhr.wert3)} bpm, Referenz ${fmt1(ind.rhr.ref)}`, "rhr+");
      if (ind.schlaf.wert && ind.schlaf.status === "ausreichend") add(1, `Schlaf ${ZEIT_.std(ind.schlaf.wert)}`, "schlaf+");
      if (ind.erholung.status === "gut") add(1, `Erholung der Nacht ${ind.erholung.wert} %`, "erholung+");
    }
    reasons.sort((a, b) => b.w - a.w);
    const vertrauen = objKnown.length === 3 ? "hoch" : objKnown.length === 2 ? "mittel" : "gering";
    const empf = {
      bereit: "Geplante Einheit wie vorgesehen.",
      normal: "Wie geplant; bei harten Einheiten auf das Gefühl achten.",
      vorsichtig: krank ? "Keine harte oder lange Einheit. Bei Fieber oder allgemeinen Symptomen pausieren und ärztlich abklären."
        : ind.schmerz && ind.schmerz.status === "deutlich" ? "Keine harte oder lange Einheit; was schmerzt, nicht belasten (bei Beinen und Füssen kein Laufen, bei der Schulter kein Schwimmen). Bleibt es, ärztlich abklären."
        : "Intensität reduzieren oder locker trainieren; harte Einheit verschieben.",
      "nicht beurteilbar": "Aus den Daten keine Empfehlung; nach Gefühl entscheiden.",
    }[status];
    return { v: FK.VERSIONS.readiness, datum: dateISO, status, gruende: reasons.slice(0, 4).map((r) => r.txt), alle_gruende: reasons, indikatoren: ind, vertrauen, empfehlung: empf,
      harte_einheit: status === "bereit" || status === "normal" ? "möglich" : "nicht empfohlen", nachtdienst: shift };
  };
  const fmt1 = (v) => (Math.round(v * 10) / 10).toLocaleString("de-CH").replace(/\./g, ",").replace(/^-/, "−");   // V9.99.50 zahlenformat-1.0
  /* ---------------- Ampel an den eigenen Daten prüfen (ampel-pruefung-1.1; V6.3 1.0) ----------------
   * Gleichmässige 10-min-Blöcke (eb-1.0: Rad um 200 W, Laufen um 5:30/km, je System) zeigen den Puls bei gleicher Leistung. Je Block der
   * Unterschied zum Mittel derselben Blockart in den 60 Tagen davor (mind. 4 Blöcke), gruppiert nach dem Ampel-Stand jenes Morgens
   * (Morgenwerte des Tages, Last bis zum Vortag – 1.1, Audit V6.4 B3: 1.0 zählte die Einheit des Tages mit) und nach Garmins Readiness. Höherer Puls bei gleicher Leistung = die Leistung kostete mehr.
   * Beobachtung, kein Beweis (Hitze, Höhe, Trinken, Gerät wirken mit); Gruppen unter 5 Blöcken ohne Mittelwert. */
  FK.ampelPruefung = function (days, acts, befinden, bisISO, opt) {
    opt = Object.assign({ tage: 60, minRef: 4, minGruppe: 5 }, opt || {});
    const tagOf = new Map((days || []).map((d) => [d.date, d]));
    const E = (acts || []).filter((a) => a.eb && isNum(a.eb.hr) && a.date && (!bisISO || a.date <= bisISO))
      .map((a) => ({ date: a.date, n: dayNum(a.date), art: `${a.eb.art}|${a.indoor ? "rolle" : a.typ || ""}`, hr: a.eb.hr })).sort((x, y) => x.n - y.n);
    const zeilen = [];
    for (const e of E) {
      const ref = E.filter((x) => x.art === e.art && e.n - x.n >= 1 && e.n - x.n <= opt.tage);
      if (ref.length < opt.minRef) continue;
      const r = FK.readiness(days, acts, befinden, e.date);
      zeilen.push({ date: e.date, d: e.hr - mean(ref.map((x) => x.hr)), status: r.status, garmin: (tagOf.get(e.date) || {}).readinessLevel || null, r });     // r: für die Prüfung der Tagesform (V9.56.0, tagesform-beleg-1.0)
    }
    const gruppen = (key, reihe) => reihe.map((k) => { const v = zeilen.filter((z) => z[key] === k).map((z) => z.d);
      return { k, n: v.length, mittel: v.length >= opt.minGruppe ? +mean(v).toFixed(1) : null }; });
    return { v: FK.VERSIONS.ampel_pruefung, n: zeilen.length, von: zeilen.length ? zeilen[0].date : null, bis: zeilen.length ? zeilen[zeilen.length - 1].date : null,
      ampel: gruppen("status", ["bereit", "normal", "vorsichtig", "nicht beurteilbar"]), garmin: gruppen("garmin", ["PRIME", "HIGH", "MODERATE", "LOW", "POOR"]), zeilen };
  };
  const labelOf = (k) => ({ hrv: "HRV", rhr: "Ruhepuls", schlaf: "Schlaf" }[k] || k);
  /** Verlauf für die Trendgrafik (21 oder 42 Tage): Tageswerte und Referenzband der HRV. */
  FK.readinessTrend = function (days, acts, befinden, endISO, n) {
    const out = [];
    for (let i = n - 1; i >= 0; i--) {
      const d = FK.addDays(endISO, -i);
      const r = FK.readiness(days, acts, befinden, d);
      const day = (days || []).find((x) => x.date === d) || {};
      out.push({ date: d, status: r.status, hrv: HRV_OK(day.hrv) ? day.hrv : null, rhr: RHR_OK(day.rhr) ? day.rhr : null, sleepH: isNum(day.sleepH) && day.sleepH > 0 ? day.sleepH : null,
        refLo: r.indikatoren.hrv.refLo ?? null, refHi: r.indikatoren.hrv.refHi ?? null, hrv7: r.indikatoren.hrv.wert7 ?? null, last: FK.dailyLoad(acts).get(d) || 0,
        befinden: ((befinden || []).find((b) => b.date === d) || {}).muede ?? null });
    }
    return out;
  };

  /* ---------------- Lange Ausfahrten 1–6 h (langfahrt-1.0) ---------------- */
  FK.bikeSys = function (a) {
    if (a.sport !== "rad") return null;
    if (a.indoor || /zwift|indoor|rolle/i.test(a.typ || "")) return "indoor";
    if (/mountain|mtb|gravel/i.test(a.typ || "")) return "mtb";
    return "rennrad";
  };
  const ZWECK = {
    grundlage: { name: "Grundlage", maxDec: 5, lo: 0.25, hi: 0.6, capLT1: true },
    longride: { name: "Long Ride", maxDec: 5, lo: 0.4, hi: 0.8, capLT1: true },
    im: { name: "Ironman-Pacing", maxDec: 5, lo: 0.5, hi: 0.85, minH: 4, capLT1: true },
    "703": { name: "70.3-Pacing", maxDec: 7, lo: 0.55, hi: 0.9, minH: 2, maxH: 3.5, capLT1: false },
  };
  FK.ZWECK = ZWECK;
  /**
   * Evidenz für ein Watt-/Pulsband: Fahrten ähnlicher Dauer (±45 min Bewegungszeit), gleiches System (Rolle, Rennrad, MTB),
   * gleichmässig (NP/Ø ≤ 1,12), mit Drift aus den Sekundenwerten, letzte 18 Monate. Mindestens 3 Fahrten, sonst «nicht bestimmbar».
   */
  FK.longRide = function (acts, opt) {
    opt = Object.assign({ stunden: 5, zweck: "longride", system: "rennrad", heute: null, lt1: null, monate: 18, minN: 3 }, opt || {});
    const Z = ZWECK[opt.zweck] || ZWECK.longride;
    const h = opt.stunden;
    const loH = Math.max(Z.minH || 0, h - 0.75), hiH = Math.min(Z.maxH || 99, h + 0.75);
    const from = opt.heute ? FK.addDays(opt.heute, -Math.round(opt.monate * 30.4)) : "0000";
    const reasons = [];
    const cand = (acts || []).filter((a) => a.sport === "rad" && FK.bikeSys(a) === opt.system && a.date >= from && (!opt.heute || a.date <= opt.heute));
    const durOk = cand.filter((a) => { const hh = (a.mv || a.dur || 0) / 3600; return hh >= loH && hh <= hiH; });
    const withP = durOk.filter((a) => isNum(a.watt) && a.watt > 0 && isNum(a.hr));
    const steady = withP.filter((a) => !isNum(a.np) || a.np / a.watt <= 1.12);
    const withDr = steady.filter((a) => a.dr && isNum(a.dr.dec));
    const good = withDr.filter((a) => a.dr.dec <= Z.maxDec);
    const ev = { dauer: durOk.length, mit_leistung: withP.length, gleichmaessig: steady.length, mit_drift: withDr.length, entkopplung_ok: good.length };
    const basis = good.map((a) => ({ id: a.id, date: a.date, name: a.name, h: +((a.mv || a.dur) / 3600).toFixed(2), watt: a.watt, np: a.np ?? null, hr: a.hr, dec: a.dr.dec, h1: a.dr.h1, h2: a.dr.h2, wx: a.wx || null }));
    const res = { v: FK.VERSIONS.langfahrt, zweck: opt.zweck, zweck_name: Z.name, stunden: h, system: opt.system, evidenz: ev, basis, fenster_h: [+loH.toFixed(2), +hiH.toFixed(2)] };
    if (good.length < opt.minN) {
      if (!durOk.length) reasons.push(`keine Fahrt mit ${ZEIT_.std(loH)}–${ZEIT_.std(hiH)} Bewegungszeit (${sysName(opt.system)}) in den letzten ${opt.monate} Monaten`);
      else if (!withP.length) reasons.push(`${durOk.length} Fahrten dieser Dauer, aber ohne Leistung und Puls`);
      else if (!withDr.length) reasons.push(`${steady.length} gleichmässige Fahrten, aber ohne Sekundenwerte für die Drift`);
      else reasons.push(`nur ${good.length} von ${withDr.length} Fahrten mit Entkopplung ≤ ${Z.maxDec} % (mindestens ${opt.minN} nötig)`);
      return Object.assign(res, { status: "nicht bestimmbar", watt: null, puls: null, gruende: reasons });
    }
    const W = good.map((a) => a.watt), HR = good.map((a) => a.hr), DEC = good.map((a) => a.dr.dec), DH = good.map((a) => a.dr.h2 - a.dr.h1);
    let lo = quant(W, Z.lo), hi = quant(W, Z.hi);
    if (Z.capLT1 && opt.lt1 && opt.system === "indoor" && isNum(opt.lt1)) {
      if (hi > opt.lt1) { hi = opt.lt1; reasons.push(`oben begrenzt auf LT1 ${Math.round(opt.lt1)} W (Zwift-Test)`); }
      if (lo > hi) lo = hi;
    }
    reasons.push(`${good.length} Fahrten ${ZEIT_.std(loH)}–${ZEIT_.std(hiH)}, gleichmässig, Entkopplung ≤ ${Z.maxDec} %`);
    if (opt.system !== "indoor") reasons.push("Watt draussen mit deinem Leistungsmesser; nicht mit Zwift-Watt gleichsetzen");
    return Object.assign(res, {
      status: good.length >= 6 ? "bestimmbar" : "vorläufig",
      watt: { lo: Math.round(lo), hi: Math.round(hi), median: Math.round(median(W)), quelle: "beobachtet" },
      puls: { lo: Math.round(quant(HR, Z.lo)), hi: Math.round(quant(HR, Z.hi)), drift_bpm: +median(DH).toFixed(1), entkopplung_median: +median(DEC).toFixed(1), quelle: "beobachtet" },
      gruende: reasons,
    });
  };
  const sysName = (s) => ({ indoor: "Rolle", rennrad: "Rennrad", mtb: "MTB/Gravel" }[s] || s);
  /**
   * Sollband aus den Trainingszonen (langfahrt-2.0, Wunsch Silas 8.11.2026): Z2-Watt des aktiven Zonenprofils nach Dauer –
   * bei 1 h das oberste Viertel von Z2, ab 5 h das unterste Viertel, dazwischen linear (Bandbreite ¼ von Z2). Gilt für «Grundlage»
   * und «Long Ride»; Renn-Pacing bleibt aus beobachteten Fahrten. Puls nur als Obergrenze (oberes Ende Z2 Puls). Ohne Profil: null.
   */
  FK.ZONENBAND = { h_kurz: 1, h_lang: 5, kurz: [0.75, 1], lang: [0, 0.25], zwecke: ["grundlage", "longride"] };
  FK.zonenBand = function (zonen, dateISO, stunden) {
    const P = FK.activeProfile(zonen, dateISO);
    const sw = P && (P.skalen || []).find((x) => x.disziplin === "rad" && x.metrik === "leistung");
    const z2 = sw && (sw.zonen || []).find((z) => z.z === "Z2");
    if (!(z2 && isNum(z2.von) && isNum(z2.bis) && z2.bis > z2.von && isNum(stunden))) return null;
    const B = FK.ZONENBAND, t = Math.min(1, Math.max(0, (stunden - B.h_kurz) / (B.h_lang - B.h_kurz)));
    const f0 = B.kurz[0] + (B.lang[0] - B.kurz[0]) * t, f1 = B.kurz[1] + (B.lang[1] - B.kurz[1]) * t, w = z2.bis - z2.von;
    const sh = (P.skalen || []).find((x) => x.disziplin === "rad" && x.metrik === "puls"), h2 = sh && (sh.zonen || []).find((z) => z.z === "Z2");
    return { lo: Math.round(z2.von + f0 * w), hi: Math.round(z2.von + f1 * w), z2: [z2.von, z2.bis], puls_max: h2 && isNum(h2.bis) ? h2.bis : null,
      profil: P.name || P.id, geraet: sw.geraet || null, hinweis: sw.hinweis || "", quelle: "Zonen", stunden, v: FK.VERSIONS.langfahrt };
  };
  /**
   * «Vorsichtige Orientierung» (langfahrt-orientierung-1.0): nicht validiert, getrennt vom Band aus FK.longRide und nur gedacht,
   * wenn dieses «nicht bestimmbar» ist. Basis: tatsächliche lange Fahrten desselben Systems (mindestens max(3 h, 0,75 × Zieldauer),
   * höchstens Zieldauer + 1 h, Leistung und Puls, gleichmässig NP/Ø ≤ 1,12), unabhängig von der Entkopplung.
   * Band = 25.–50. Perzentil der Ø Watt dieser Fahrten; Rolle zusätzlich oben auf LT1 (Test auf der Rolle) begrenzt.
   * Pulsgrenze für den Start = LT1-Puls − typische Drift (Median 2. − 1. Hälfte). Keine Umrechnung zwischen Systemen,
   * keine Hochrechnung aus kurzen Fahrten.
   */
  FK.longRideOrientierung = function (acts, opt) {
    opt = Object.assign({ stunden: 5, system: "rennrad", heute: null, monate: 18, lt1_w: null, lt1_hf: null, minN: 3 }, opt || {});
    const h = opt.stunden, minH = Math.max(3, 0.75 * h), maxH = h + 1;
    const from = opt.heute ? FK.addDays(opt.heute, -Math.round(opt.monate * 30.4)) : "0000";
    const L = (acts || []).filter((a) => a.sport === "rad" && FK.bikeSys(a) === opt.system && a.date >= from && (!opt.heute || a.date <= opt.heute)
      && ((a.mv || a.dur || 0) / 3600) >= minH && ((a.mv || a.dur || 0) / 3600) <= maxH && isNum(a.watt) && a.watt > 0 && isNum(a.hr) && (!isNum(a.np) || a.np / a.watt <= 1.12));
    const res = { v: FK.VERSIONS.orientierung, validiert: false, stunden: h, system: opt.system, n: L.length, fenster_h: [+minH.toFixed(2), +maxH.toFixed(2)],
      basis: L.map((a) => ({ id: a.id, date: a.date, h: +((a.mv || a.dur) / 3600).toFixed(2), watt: a.watt, hr: a.hr, dec: a.dr && isNum(a.dr.dec) ? a.dr.dec : null })) };
    if (L.length < opt.minN) return Object.assign(res, { status: "keine Orientierung", watt: null, puls_start_max: null,
      grund: `nur ${L.length} lange ${L.length === 1 ? "Fahrt" : "Fahrten"} mit ${ZEIT_.std(minH)}–${ZEIT_.std(maxH)}, Leistung und Puls (${sysName(opt.system)}, mindestens ${opt.minN}); aus kürzeren Fahrten wird nicht hochgerechnet` });
    const W = L.map((a) => a.watt);
    let lo = quant(W, 0.25), hi = quant(W, 0.5);
    const bed = [`${L.length} tatsächliche Fahrten ${ZEIT_.std(minH)}–${ZEIT_.std(maxH)} (${sysName(opt.system)}), Band = 25.–50. Perzentil ihrer Ø Watt`];
    if (opt.system === "indoor" && isNum(opt.lt1_w) && hi > opt.lt1_w) { hi = opt.lt1_w; lo = Math.min(lo, hi); bed.push(`oben auf LT1 ${Math.round(opt.lt1_w)} W begrenzt (Test auf der Rolle)`); }
    const dr = L.filter((a) => a.dr && isNum(a.dr.h1) && isNum(a.dr.h2));
    const drift = dr.length ? median(dr.map((a) => a.dr.h2 - a.dr.h1)) : null, dec = dr.length ? median(dr.filter((a) => isNum(a.dr.dec)).map((a) => a.dr.dec)) : null;
    const hfMax = isNum(opt.lt1_hf) && isNum(drift) ? Math.round(opt.lt1_hf - Math.max(0, drift)) : null;
    if (hfMax != null) bed.push(drift > 0 ? `Puls zu Beginn höchstens ${hfMax} bpm: LT1-Puls ${Math.round(opt.lt1_hf)} bpm minus deine typische Drift +${fmt1(drift)} bpm (Median aus ${dr.length} Fahrten)`
      : `Puls höchstens ${hfMax} bpm (LT1-Puls); deine typische Drift ist nicht positiv (Median ${drift < 0 && Math.round(Math.abs(drift) * 10) ? "−" : ""}${fmt1(Math.abs(drift))} bpm aus ${dr.length} Fahrten, oft wegen Abfahrten oder Pausen), daher keine Reserve abgezogen`);
    const fehlend = [`nur ${L.filter((a) => a.dr && isNum(a.dr.dec) && a.dr.dec <= 5).length} der ${L.length} Fahrten mit Entkopplung ≤ 5 % (für ein validiertes Band mindestens 3 vergleichbare)`,
      "Hitze, Höhe, Gelände und Verpflegung der Vergleichsfahrten nicht kontrolliert", opt.system !== "indoor" ? "LT1-Watt aus dem Test gilt nicht für den Leistungsmesser draussen (keine Umrechnung)" : null].filter(Boolean);
    return Object.assign(res, { status: "orientierung", watt: { lo: Math.round(lo), hi: Math.round(hi), quelle: "lange Fahrten, nicht validiert" }, puls_start_max: hfMax,
      drift_bpm: isNum(drift) ? +drift.toFixed(1) : null, entkopplung_median: isNum(dec) ? +dec.toFixed(1) : null, bedingungen: bed, fehlend });
  };
  /** Plan gegen Ist: Ø Watt, NP und Puls mit Drift getrennt (NP ist nicht Ø Watt). */
  FK.planIst = function (plan, a) {
    if (!a) return null;
    const w = a.watt ?? null, np = a.np ?? null;
    const lage = (v) => (!isNum(v) || !plan || !isNum(plan.lo) ? "unbekannt" : v < plan.lo ? "unter dem Band" : v > plan.hi ? "über dem Band" : "im Band");
    return { avg_w: w, np_w: np, vi: isNum(w) && isNum(np) && w > 0 ? +(np / w).toFixed(2) : null, hr: a.hr ?? null,
      h1: a.dr ? a.dr.h1 : null, h2: a.dr ? a.dr.h2 : null, entkopplung: a.dr ? a.dr.dec : null, lage_avg: lage(w), lage_np: lage(np),
      hinweis: isNum(np) && isNum(w) && np / w > 1.1 ? "ungleichmässig: NP deutlich über Ø Watt" : null };
  };

  /* ---------------- Koppelläufe (koppel-1.0) ---------------- */
  /** Start und Ende in Unix-Sekunden; genau aus t0, sonst aus Datum und Startminute (±1 min). */
  FK.timesOf = function (a) {
    const el = a.el || a.dur || 0;
    if (isNum(a.t0)) return { t0: a.t0, t1: a.t0 + el, genau: true };
    if (!a.date || !a.start) return null;
    const t0 = FK.zurichToUnix(a.date, a.start);
    return { t0, t1: t0 + el, genau: false };
  };
  /** ueberlappung-1.0 (Restaufgaben 14.12.2026, H4a): Einheiten derselben Sportart am selben Tag, deren Zeit sich zu mindestens der Hälfte der kürzeren überlappt und deren
   *  Start mehr als 3 min auseinanderliegt – so zeichnen etwa Garmin-Uhr und Zwift dieselbe Fahrt auf, und beim Einspielen gilt sie nur bei höchstens 3 min Versatz als schon vorhanden.
   *  Nur ein Hinweis: nichts wird gelöscht, zusammengeführt oder umgerechnet. → [{ date, sport, a: {id, name, start}, b: {…}, versatz_min, ueberlappung_min }] nach Datum. */
  FK.ueberlappungen = function (acts, opt) {
    const o = Object.assign({ versatz_s: 180, anteil: 0.5 }, opt || {}), je = new Map(), out = [];
    for (const a of acts || []) {
      if (!a || !a.date || !a.sport || !FK.zaehlt(a)) continue;
      const t = FK.timesOf(a); if (!t || !isNum(t.t0) || !isNum(t.t1) || !(t.t1 > t.t0)) continue;
      const k = a.date + "|" + a.sport; if (!je.has(k)) je.set(k, []); je.get(k).push({ a, t });
    }
    for (const L of je.values()) for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const x = L[i], y = L[j], versatz = Math.abs(x.t.t0 - y.t.t0), ueber = Math.min(x.t.t1, y.t.t1) - Math.max(x.t.t0, y.t.t0);
      if (versatz <= o.versatz_s || ueber <= 0) continue;
      if (ueber < o.anteil * Math.min(x.t.t1 - x.t.t0, y.t.t1 - y.t.t0)) continue;
      const kurz = (e) => ({ id: e.id != null ? e.id : null, name: e.name || "", start: e.start || "" });
      out.push({ date: x.a.date, sport: x.a.sport, a: kurz(x.a), b: kurz(y.a), versatz_min: Math.round(versatz / 60), ueberlappung_min: Math.round(ueber / 60) });
    }
    return out.sort((p, q) => (p.date < q.date ? -1 : p.date > q.date ? 1 : 0));
  };
  const baseId = (id) => String(id).replace(/-\d+$/, "");
  /**
   * Koppelläufe: Lauf beginnt 0–maxMin Minuten nach dem Ende einer Radeinheit (Standard 45, Grenze eingeschlossen) = automatischer Kandidat.
   * Mehrere Kandidaten → «auswählen» (keine stille Zuordnung). Entscheidungen [{bike, run, status: bestätigt|getrennt}] gehen vor.
   * koppel-1.1: Wechsel über direktMin (35 min) heisst «lange Pause» (fenster "lang"): bleibt Kandidat, zählt aber erst nach Bestätigung
   * als direkter Koppellauf (wie im Wettkampf); bis direktMin: fenster "direkt".
   */
  FK.findBricks = function (acts, opt) {
    opt = Object.assign({ maxMin: 45, direktMin: 35, entscheide: [] }, opt || {});
    const A = (acts || []).filter((a) => a.sport === "rad" || a.sport === "lauf").map((a) => ({ a, t: FK.timesOf(a) })).filter((x) => x.t);
    const bikes = A.filter((x) => x.a.sport === "rad"), runs = A.filter((x) => x.a.sport === "lauf");
    const dec = new Map((opt.entscheide || []).map((e) => [e.bike + "|" + e.run, e.status]));
    const pairs = [];
    for (const b of bikes) for (const r of runs) {
      const gap = r.t.t0 - b.t.t1;
      const manual = dec.get(b.a.id + "|" + r.a.id);
      const inWin = gap >= -60 && gap <= opt.maxMin * 60;
      if (!inWin && manual !== "bestätigt") continue;
      pairs.push({ bike: b.a.id, run: r.a.id, wechsel_s: Math.max(0, gap), wechsel_min: +(Math.max(0, gap) / 60).toFixed(1), genau: b.t.genau && r.t.genau,
        mehrsport: baseId(b.a.id) === baseId(r.a.id) && b.a.id !== r.a.id, manuell: manual || null, imFenster: inWin });
    }
    const nB = new Map(), nR = new Map();
    for (const p of pairs) { if (p.manuell === "getrennt") continue; nB.set(p.bike, (nB.get(p.bike) || 0) + 1); nR.set(p.run, (nR.get(p.run) || 0) + 1); }
    for (const p of pairs) {
      if (p.manuell === "bestätigt") p.status = "bestätigt";
      else if (p.manuell === "getrennt") p.status = "getrennt";
      else if ((nB.get(p.bike) || 0) > 1 || (nR.get(p.run) || 0) > 1) p.status = "auswählen";
      else p.status = "vorschlag";
      p.fenster = p.wechsel_s > opt.direktMin * 60 ? "lang" : "direkt";
      p.direkt = p.fenster === "direkt" || p.status === "bestätigt";      // zählt als direkter Koppellauf (Trend, Vergleiche)
      if (!p.genau && Math.abs(p.wechsel_s - opt.maxMin * 60) <= 90 && !p.manuell) p.hinweis = "Startzeit nur auf die Minute genau: Grenze prüfen";
      else if (p.fenster === "lang" && p.status !== "bestätigt" && p.status !== "getrennt") p.hinweis = `Wechsel über ${opt.direktMin} min: nur Kandidat, kein direkter Wettkampf-Wechsel ohne Bestätigung`;
    }
    const t0 = new Map(A.map((x) => [x.a.id, x.t.t0]));
    return pairs.sort((x, y) => (t0.get(y.bike) - t0.get(x.bike)) || (t0.get(x.run) - t0.get(y.run)));
  };
  /** Kennzahlen eines Koppellaufs; fehlende Werte bleiben null (z. B. kein NP ohne Leistungsmesser). */
  FK.brickMetrics = function (bike, run, pair) {
    const sp = (run.sp || []).map((s) => ({ von: s.von, bis: s.bis, s: s.s, m: s.m ?? null, pace: s.pace ?? null, hr: s.hr ?? null, cad: s.cad ?? null }));
    const first = sp.find((s) => s.von === 0), mid = sp.find((s) => s.von === 600);
    return {
      rad: { dauer_s: bike.mv || bike.dur || null, watt: isNum(bike.watt) && bike.watt > 0 ? bike.watt : null, np: isNum(bike.np) && bike.np > 0 ? bike.np : null, hr: bike.hr ?? null, tss: bike.tss ?? null },
      wechsel_min: pair ? pair.wechsel_min : null,
      lauf: { dauer_s: run.mv || run.dur || null, km: run.km ?? null, hr: run.hr ?? null, splits: sp, drift: run.dr ? run.dr.dec : null,
        pace_0_5: first ? first.pace : null, pace_10_20: mid ? mid.pace : null, hr_anstieg: first && mid && isNum(first.hr) && isNum(mid.hr) ? +(mid.hr - first.hr).toFixed(1) : null },
      hinweise: [!(isNum(bike.np) && bike.np > 0) ? "Rad ohne NP (kein Leistungsmesser oder keine Leistung)" : null, !sp.length ? "Lauf ohne Sekundenwerte: keine Abschnitte" : null].filter(Boolean),
    };
  };
  FK.splitLabels = (sp) => (sp || []).map((s) => (s.bis ? `${s.von / 60}–${s.bis / 60} min` : `ab ${s.von / 60} min`));
  /** Achsenbereich aus den Werten mit Rand (nie ab 0, damit keine scheinbare Null-Pace entsteht). */
  FK.splitRange = function (vals, pad) { const v = (vals || []).filter(isNum); if (!v.length) return null; return [Math.floor(Math.min(...v) - pad), Math.ceil(Math.max(...v) + pad)]; };
  /** Vergleich mit Solo-Läufen: ähnliche Dauer (±25 %) und Puls (±5 bpm), letzte 180 Tage, vergleichbar nach laufvergleich-1.0, mindestens 3; sonst «nicht vergleichbar». */
  FK.soloCompare = function (acts, run, brickRunIds, opt) {
    opt = Object.assign({ tage: 180, minN: 3 }, opt || {});
    const dur = run.mv || run.dur || 0;
    const sol = (acts || []).filter((a) => a.sport === "lauf" && a.id !== run.id && !brickRunIds.has(a.id) && a.sp && a.date <= run.date && a.date >= FK.addDays(run.date, -opt.tage)
      && Math.abs((a.mv || a.dur || 0) - dur) <= 0.25 * dur && isNum(a.hr) && isNum(run.hr) && Math.abs(a.hr - run.hr) <= 5
      && FK.laufVergleichbar(a, { acts }).ok);                         // V7.1 laufvergleich-1.0: nur flache, gleichmässige Solo-Läufe
    const p0 = (a) => { const s = (a.sp || []).find((x) => x.von === 0); return s ? s.pace : null; };
    const vals = sol.map(p0).filter(isNum);
    if (vals.length < opt.minN || !isNum(p0(run))) return { status: "nicht vergleichbar", n: vals.length, grund: `nur ${vals.length} ähnliche Solo-Läufe (mindestens ${opt.minN})` };
    const m = median(vals);
    return { status: "vergleichbar", n: vals.length, solo_pace_0_5: Math.round(m), diff_s: Math.round(p0(run) - m) };
  };

  /* ---------------- Meine Entwicklung (entwicklung-1.0) ----------------
     Belegkennzahlen nur aus vergleichbaren Messungen: Puls in gleichmässigen 10-min-Blöcken bei 200 W je Gerätesystem
     bzw. bei 5:30/km auf flacher Strasse (eb-1.0, aus FIT), Laktat bei fixer Leistung aus bestätigten Stufentests desselben
     Protokolls (nur Interpolation), CSS aus validierten 400/200-m-Tests. Guards vor jeder Aussage; Text deterministisch. */
  const EW = { minN: 3, hitze: 25, hoehe: 1500, dhrMax: 6, madK: 3, boot: 2000 };
  FK.EW = EW;
  FK.EW_METRIKEN = {
    rad200: { name: "Rad: Puls bei 200 W", unit: "bpm", besser: "tiefer", schwelle: 3, sport: "rad", dec: 1 },
    lauf330: { name: "Laufen: Puls bei 5:30/km", unit: "bpm", besser: "tiefer", schwelle: 3, sport: "lauf", dec: 1 },
    laktat: { name: "Laktat bei fixer Leistung", unit: "mmol/l", besser: "tiefer", schwelle: 0.3, sport: "rad", dec: 1 },
    // V9.99.124 puls240-1.0 (Plan-Prüfung 5.6): Puls bei 240 W aus den Stufentests (Ziel 145 bpm)
    hf240: { name: "Rad: Puls bei 240 W (Stufentest)", unit: "bpm", besser: "tiefer", schwelle: 3, sport: "rad", dec: 0 },
    css: { name: "Schwimmen: CSS", unit: "s/100 m", besser: "tiefer", schwelle: 2, sport: "schwimm", dec: 0 },
    // V5.6 (ermuedung-1.0): Ermüdungsresistenz – je Fahrt/Lauf derselbe Vergleich früh gegenüber spät, damit Tagesform und Gerät herausfallen
    dauer_rad: { name: "Rad: Pulsanstieg bei gleicher Leistung nach ≥ 2.5 h", unit: "bpm", besser: "tiefer", schwelle: 3, sport: "rad", dec: 1,
      deutung: "Das spricht bei vergleichbaren Bedingungen für eine bessere Ermüdungsresistenz" },
    p20_3h: { name: "Rad: beste 20 min ab Stunde 3 (Anteil der frischen)", unit: "%", besser: "höher", schwelle: 3, sport: "rad", dec: 0,
      deutung: "Du hältst nach drei Stunden mehr deiner frischen Leistung – aussagekräftig nur, wenn du spät auch hart gefahren bist" },
    dauer_lauf: { name: "Laufen: Pulsanstieg bei gleicher Pace nach ≥ 60 min", unit: "bpm", besser: "tiefer", schwelle: 3, sport: "lauf", dec: 1,
      deutung: "Das spricht für eine bessere Ermüdungsresistenz beim Laufen" },
    lauf_hf150: { name: "Laufen: Pace bei 145–155 bpm (flach, gleichmässig)", unit: "s/km", besser: "tiefer", schwelle: 5, sport: "lauf", dec: 0,
      deutung: "Bei gleichem Puls schneller – spricht bei vergleichbaren Bedingungen für eine verbesserte aerobe Effizienz" },
  };
  FK.EW_METRIKEN.hf240.deutung = "Das spricht bei vergleichbarem Test für eine verbesserte aerobe Effizienz";
  FK.EW_METRIKEN.rad200.deutung = "Das spricht bei vergleichbaren Bedingungen für eine verbesserte aerobe Effizienz";
  FK.EW_METRIKEN.lauf330.deutung = "Das spricht bei vergleichbaren Bedingungen für eine verbesserte aerobe Effizienz";
  FK.EW_METRIKEN.laktat.deutung = "Bei gleicher Leistung weniger Laktat";
  /** Zuverlässigkeit einer Aussage aus n und Intervall (für den Fortschrittsbericht). */
  FK.zuverlaessigkeit = (r) => (!r || r.status === "nicht beurteilbar" ? "nicht beurteilbar" : r.status === "unklar" ? "gering (Intervall schliesst 0 ein)"
    : r.vorlaeufig ? `vorläufig (nur ${Math.min(r.n.P, r.n.R)} Messungen in einem Zeitraum)` : `gut (je ≥ 6 Messungen, 90-%-Intervall ohne 0)`);
  const runSys = (a) => (a.indoor ? "band" : /trail/i.test(a.typ || "") ? "trail" : "strasse");
  /** Laktat bei fixer Leistung x: nur lineare Interpolation zwischen gemessenen Stufen, nie darüber hinaus. */
  FK.laInterp = function (punkte, x) {
    const P = (punkte || []).filter((p) => isNum(p.x) && isNum(p.la)).sort((a, b) => a.x - b.x);
    if (P.length < 2 || x < P[0].x || x > P[P.length - 1].x) return null;
    for (let i = 0; i < P.length - 1; i++) if (x >= P[i].x && x <= P[i + 1].x) {
      const f = P[i + 1].x === P[i].x ? 0 : (x - P[i].x) / (P[i + 1].x - P[i].x);
      return +(P[i].la + f * (P[i + 1].la - P[i].la)).toFixed(2);
    }
    return null;
  };
  /** V9.99.124 puls240-1.0: Puls bei fixer Leistung x aus den Stufen eines Tests, nur linear zwischen zwei gemessenen Stufen, nie darüber hinaus. */
  FK.hfInterp = function (punkte, x) {
    const P = (punkte || []).filter((p) => isNum(p.x) && isNum(p.hf) && p.hf > 0).sort((a, b) => a.x - b.x);
    if (P.length < 2 || x < P[0].x || x > P[P.length - 1].x) return null;
    for (let i = 0; i < P.length - 1; i++) if (x >= P[i].x && x <= P[i + 1].x) {
      const f = P[i + 1].x === P[i].x ? 0 : (x - P[i].x) / (P[i + 1].x - P[i].x);
      return +(P[i].hf + f * (P[i + 1].hf - P[i].hf)).toFixed(1);
    }
    return null;
  };
  /** Ziel «240 W bei Puls 145» (Silas): Leistung und Puls. */
  FK.EW_HF_ZIEL = { x: 240, hf: 145 };
  /** CSS in s/100 m aus 400-m- und 200-m-Zeit (s): (T400 − T200) / 2. */
  FK.css = (t400, t200) => (isNum(t400) && isNum(t200) && t400 > t200 && t200 > 0 ? (t400 - t200) / 2 : null);
  /**
   * Messpunkte einer Kennzahl aus den Daten. art: rad200 (opt.sys: indoor|rennrad|mtb), lauf330, laktat (opt.protokoll, opt.x), css.
   * Jeder Punkt: {date, v, id, name, x, q:{wx, alt, dhr, n, status}}.
   */
  FK.entwicklungPunkte = function (D, art, opt) {
    opt = opt || {};
    const A = (D && D.activities) || [];
    if (art === "rad200") return A.filter((a) => a.sport === "rad" && a.eb && a.eb.art === "rad200" && (!opt.sys || FK.bikeSys(a) === opt.sys))
      .map((a) => ({ date: a.date, v: a.eb.hr, id: a.id, name: a.name, x: a.eb.w, q: { wx: a.wx && isNum(a.wx.temperature) ? a.wx.temperature : null,
        alt: FK.bikeSys(a) === "indoor" ? null : a.eb.alt ?? null, dhr: a.eb.dhr ?? null, n: a.eb.n, nicht: FK.nichtRepraesentativGrund(a, opt) } }));     // Rolle: virtuelle Höhe zählt nicht
    if (art === "lauf330") return A.filter((a) => a.sport === "lauf" && a.eb && a.eb.art === "lauf330" && runSys(a) === "strasse")
      .map((a) => ({ date: a.date, v: a.eb.hr, id: a.id, name: a.name, x: a.eb.pace, q: { wx: a.wx && isNum(a.wx.temperature) ? a.wx.temperature : null, alt: a.eb.alt ?? null, dhr: a.eb.dhr ?? null, n: a.eb.n,
        nicht: FK.nichtRepraesentativGrund(a, opt) } }));
    if (art === "laktat") return FK.lactateData(D).tests.filter((t) => t.protokoll === opt.protokoll).map((t) => ({ date: t.datum, v: FK.laInterp(t.punkte, opt.x), id: t.id, name: t.id, x: opt.x,
      q: { status: t.datenstatus === "bestätigt" ? "bestätigt" : "vorschau" } })).filter((p) => isNum(p.v));
    if (art === "hf240") return FK.lactateData(D).tests.filter((t) => t.sport === "rad").map((t) => ({ date: t.datum, v: FK.hfInterp(t.punkte, opt.x || FK.EW_HF_ZIEL.x), id: t.id, name: t.id, x: opt.x || FK.EW_HF_ZIEL.x,
      q: { status: t.datenstatus === "bestätigt" ? "bestätigt" : "vorschau" } })).filter((p) => isNum(p.v));
    if (art === "css") return ((D && D.css_tests) || []).concat(opt.lokal || []).filter((t) => isNum(FK.css(t.t400, t.t200)))
      .map((t) => ({ date: t.datum, v: +FK.css(t.t400, t.t200).toFixed(1), id: t.id, name: t.becken ? `${t.becken} m Becken` : "CSS-Test", q: { status: t.validiert === false || t.geschaetzt ? "vorschau" : "bestätigt", becken: t.becken || null } }));
    return [];
  };
  /** Gemeinsamer Leistungswert zweier oder mehr Tests: 200 W, wenn alle ihn messen, sonst Mitte des gemeinsamen Bereichs (10-W-Raster). */
  FK.laktatFixX = function (tests) {
    const R = tests.map((t) => { const x = t.punkte.filter((p) => isNum(p.x) && isNum(p.la)).map((p) => p.x); return x.length >= 2 ? [Math.min(...x), Math.max(...x)] : null; });
    if (!R.length || R.some((r) => !r)) return null;
    const lo = Math.max(...R.map((r) => r[0])), hi = Math.min(...R.map((r) => r[1]));
    if (lo > hi) return null;
    return lo <= 200 && 200 <= hi ? 200 : Math.round((lo + hi) / 20) * 10;
  };
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  /**
   * Vergleich Zeitraum P gegen Referenz R mit Guards. Ergebnis: {status: verbessert|stabil|verschlechtert|unklar|nicht beurteilbar,
   * n, median, diff, ci90, streuung, ausgeschlossen, gruende, text, grenzen}. Deterministisch (fester Zufallsstartwert).
   */
  FK.entwicklung = function (metricId, punkte, P, R, opt) {
    opt = Object.assign({}, EW, opt || {});
    const M = FK.EW_METRIKEN[metricId] || { name: metricId, unit: "", besser: "tiefer", schwelle: 0, dec: 0 };
    const ex = { hitze: 0, hoehe: 0, drift: 0, vorschau: 0, ausreisser: 0, krank: 0 };
    const keep = (p) => {
      if (p.q && p.q.status === "vorschau") { ex.vorschau++; return false; }
      if (p.q && p.q.nicht) { ex.krank++; return false; }                       // V9.3.1 entwicklung-1.1: krank, kurz danach oder Ruhepuls erhöht
      if (p.q && isNum(p.q.wx) && p.q.wx >= opt.hitze) { ex.hitze++; return false; }
      if (p.q && isNum(p.q.alt) && p.q.alt >= opt.hoehe) { ex.hoehe++; return false; }
      if (p.q && isNum(p.q.dhr) && Math.abs(p.q.dhr) > opt.dhrMax) { ex.drift++; return false; }
      return isNum(p.v);
    };
    const robust = (L) => {                                     // Ausreisser: mehr als 3 MAD (×1,4826) vom Median, erst ab 5 Werten
      if (L.length < 5) return L;
      const m = median(L.map((p) => p.v)), mad = median(L.map((p) => Math.abs(p.v - m))) * 1.4826;
      if (!mad) return L;
      const out = L.filter((p) => Math.abs(p.v - m) <= opt.madK * mad);
      ex.ausreisser += L.length - out.length;
      return out;
    };
    const inR = (p, r) => p.date >= r.von && p.date <= r.bis;
    const Pp = robust((punkte || []).filter((p) => inR(p, P)).filter(keep)), Rp = robust((punkte || []).filter((p) => inR(p, R)).filter(keep));
    const res = { v: FK.VERSIONS.entwicklung, metric: metricId, name: M.name, unit: M.unit, zeitraum: P, referenz: R, n: { P: Pp.length, R: Rp.length },
      punkte: { P: Pp, R: Rp }, ausgeschlossen: ex, schwelle: M.schwelle, gruende: [] };
    const fx = (v) => (isNum(v) ? (Math.round(v * 10 ** M.dec) / 10 ** M.dec).toFixed(M.dec) : "–");
    if (Pp.length < opt.minN || Rp.length < opt.minN) {
      res.status = "nicht beurteilbar";
      res.gruende.push(`zu wenige vergleichbare Messungen: ${Pp.length} im Zeitraum, ${Rp.length} in der Referenz (mindestens ${opt.minN} je Zeitraum)`);
      if (ex.vorschau) res.gruende.push(`${ex.vorschau} ${ex.vorschau === 1 ? "Wert ist" : "Werte sind"} noch Vorschau (nicht bestätigt)`);
      res.text = `${M.name}: keine ausreichenden vergleichbaren Daten (${Pp.length} gegen ${Rp.length}).`;
      return res;
    }
    const vP = Pp.map((p) => p.v), vR = Rp.map((p) => p.v), mP = median(vP), mR = median(vR), d = mP - mR;
    const r = rng(opt.seed || 20261108), boot = [];
    const pick = (v) => { const s = []; for (let i = 0; i < v.length; i++) s.push(v[Math.floor(r() * v.length)]); return median(s); };
    for (let b = 0; b < opt.boot; b++) boot.push(pick(vP) - pick(vR));
    const lo = quant(boot, 0.05), hi = quant(boot, 0.95), nullIn = lo <= 0 && hi >= 0;
    const besser = M.besser === "tiefer" ? d < 0 : d > 0;
    res.median = { P: mP, R: mR }; res.diff = d; res.ci90 = [lo, hi];
    res.streuung = { P: [quant(vP, 0.25), quant(vP, 0.75)], R: [quant(vR, 0.25), quant(vR, 0.75)] };
    res.prozent = mR ? Math.round((100 * d) / mR) : null;
    res.vorlaeufig = Math.min(Pp.length, Rp.length) < 6;           // wenige Messungen: Modellwert, nur vorläufig
    if (Math.abs(d) < M.schwelle && nullIn) res.status = "stabil";
    else if (!nullIn && Math.abs(d) >= M.schwelle) res.status = besser ? "verbessert" : "verschlechtert";
    else res.status = "unklar";
    const sg = (v) => (v > 0 ? "+" : v < 0 ? "−" : "±") + fx(Math.abs(v));
    res.text = `${M.name}: Median ${fx(mP)} ${M.unit} (n = ${Pp.length}) gegenüber ${fx(mR)} ${M.unit} (n = ${Rp.length}), Unterschied ${sg(d)} ${M.unit} ` +
      `(90-%-Intervall ${sg(lo)} bis ${sg(hi)}).`;
    res.urteil = { verbessert: M.besser === "tiefer" ? `tiefer bei gleicher Belastung` : "höher", stabil: "keine klare Veränderung",
      verschlechtert: "höher bei gleicher Belastung – mögliche Gründe: Ermüdung, Hitze, Krankheit, Messung (keine Diagnose)",
      unklar: "Veränderung möglich, aber nicht gesichert" }[res.status];
    if (Math.abs(d) >= M.schwelle && nullIn) res.gruende.push("Intervall schliesst 0 ein");
    if (Math.abs(d) < M.schwelle) res.gruende.push(`Unterschied unter der Messschwelle ${fx(M.schwelle)} ${M.unit}`);
    return res;
  };
  /**
   * Vergleichbare Läufe (laufvergleich-1.0, Wunsch Silas 16.11.2026, eigene Festlegung): bevor Puls und Pace verschiedener Läufe verglichen
   * werden, entscheidet diese Regel, ob ein Lauf unter ähnlichen Bedingungen lief. Nicht vergleichbar: Laufband, Trail, unter 20 min oder 3 km,
   * mehr als 10 Höhenmeter je km, Intervalle oder Tempo laut Titel bzw. Workout auf der Uhr (mehr als 2 verschiedene Ziel-Abschnitte),
   * Tempo der 2. Hälfte mehr als 8 % anders als in der 1., sehr hart (TL über 95 je Stunde: Wettkampf, Test, Intervalle), Hitze ab 25 °C,
   * Koppellauf (Start bis 30 min nach dem Ende einer Radeinheit). → { ok, gruende: [Text], ungeprueft: [Text], v }.
   * ctx.acts: alle Aktivitäten (für den Koppellauf); ohne ctx wird der Koppellauf nicht geprüft (in ungeprueft genannt).
   */
  FK.LV = { minS: 1200, minKm: 3, hmKm: 10, gleich: 0.08, tlH: 95, hitze: 25, koppelMin: 30 };
  const LV_WORT = /intervall|vo\s*2|vo₂|schwelle|threshold|tempo|sprint|neuro|steiger|fartlek|pyramid|hügel|huegel|\bberg|hill|\btest|wettkampf|rennen|\brace\b|vorbelast|priming|sweet\s*spot|renntempo|über[- ]?unter|\b\d+\s*[x×]\s*\d/i;
  /* ---------- V9.3.1 analyse-gesund-1.0 (Silas 22.11.2026: «wenn ich krank bin oder der Puls ungewöhnlich hoch ist, die Einheiten nicht für die Analysen
     werten – sie sind nicht repräsentativ»). Eigene Festlegungen: krank = Check-in mit Krankheitszeichen, dazu die 3 Tage danach (der Puls bleibt nach einem
     Infekt einige Tage erhöht); Ruhepuls am Morgen mindestens 7 Schläge über dem Median der 28 Tage davor (mindestens 10 Morgenwerte); in der Einheit:
     Effizienz (Meter je Herzschlag) mehr als 10 % unter bzw. über dem Median der vergleichbaren Läufe der 8 Wochen davor (mindestens 4). ---------- */
  FK.GESUND = { nachKrank: 3, rhrPlus: 7, rhrTage: 28, rhrMin: 10, effAbw: 0.10, effTage: 56, effMin: 4 };
  /* V9.3.2 analyse-gesund-1.1 (Silas 22.11.: «ich habe einfach die Einheit bewertet»): deine eigene Markierung zählt – im Namen der Aktivität, in der Notiz
     auf der Uhr (Garmin) oder in «Nach dem Training». «nicht werten» (und ähnlich) lässt nur diese Einheit weg; Krankheitszeichen (krank, Fieber, Infekt,
     Magen-Darm, Erbrechen …) gelten wie «krank» im Check-in für den ganzen Tag und die 3 Tage danach; «abgebrochen» im Namen und starke Magenbeschwerden
     in «Nach dem Training» lassen die Einheit weg. */
  FK.MARKE = {
    nicht: /nicht\s+(?:werten|gewertet|zählen|zaehlen|gezählt|gezaehlt|repräsentativ|repraesentativ|vergleichbar)|ohne\s+wertung|zählt\s+nicht|zaehlt\s+nicht|nicht\s+für\s+(?:die\s+)?(?:analyse|auswertung)|\bignorieren\b/i,
    krank: /\bkrank|kränk|erkält|erkaelt|fieber|infekt|grippe|magen[\s-]*darm|erbroch|erbrech|übelkeit|uebelkeit|durchfall|covid|corona/i,
    abbruch: /abgebrochen|\babbruch\b/i,
  };
  /** Eigene Markierung einer Aktivität → { art: "nicht" | "krank" | "abbruch" | "magen", text } oder null. D für Notiz (Garmin) und «Nach dem Training» (rpe). */
  FK.markierung = function (a, D, rpe) {
    if (!a) return null;
    const M = FK.MARKE, name = String(a.name || ""), g = a.gid && D && D.garmin_notizen ? D.garmin_notizen[a.gid] : null, notiz = `${g && g.text ? g.text : ""}\n${rpe && rpe.notiz ? rpe.notiz : ""}`;
    if (M.krank.test(name) || M.krank.test(notiz)) return { art: "krank", text: "krank (von dir markiert)" };   // vor «nicht werten»: gilt dann für den ganzen Tag und 3 Tage danach
    if (M.nicht.test(name) || M.nicht.test(notiz)) return { art: "nicht", text: "von dir als «nicht werten» markiert" };
    if (M.abbruch.test(name)) return { art: "abbruch", text: "abgebrochen (laut Name)" };
    if (rpe && rpe.magen === "stark") return { art: "magen", text: "starke Magenbeschwerden (Nach dem Training)" };
    return null;
  };
  /** Tage, an denen Einheiten für Pace/Puls nicht zählen → { v, krank: Map(Datum → Text), rhr: Map(Datum → { wert, basis, plus }), markiert: Map(Aktivitäts-ID → Text) }.
   *  opt.rpe: Einträge «Nach dem Training» (sonst D.rpe). */
  FK.gesundheit = function (D, opt) {
    const G = FK.GESUND, krank = new Map(), rhr = new Map(), markiert = new Map();
    const RP = new Map(); for (const r of (opt && Array.isArray(opt.rpe) ? opt.rpe : (D && D.rpe) || [])) if (r && r.id != null) RP.set(String(r.id), r);
    const krankAkt = [];
    for (const a of (D && D.activities) || []) {
      if (!a || !a.date) continue;
      const m = FK.markierung(a, D, RP.get(String(a.id)) || null); if (!m) continue;
      if (m.art === "krank") krankAkt.push(a.date); else markiert.set(String(a.id), m.text);
    }
    const tage = [...new Set(((D && D.befinden) || []).filter((b) => b && b.date && Array.isArray(b.krank) && b.krank.length).map((b) => b.date))].sort();
    for (const d of tage) krank.set(d, "krank (Check-in)");
    for (const d of [...new Set(krankAkt)].sort()) if (!krank.has(d)) krank.set(d, "krank (von dir markiert)");
    for (const d of [...new Set(tage.concat(krankAkt))].sort()) for (let i = 1; i <= G.nachKrank; i++) {
      const n = FK.addDays(d, i); if (!krank.has(n)) krank.set(n, `${i} ${i === 1 ? "Tag" : "Tage"} nach «krank»${tage.includes(d) ? " im Check-in" : " (von dir markiert)"}`);
    }
    const days = ((D && D.days) || []).filter((x) => x && x.date && isNum(x.rhr) && x.rhr > 25).sort((a, b) => a.date.localeCompare(b.date));
    let j = 0;
    for (let i = 0; i < days.length; i++) {
      const von = FK.addDays(days[i].date, -G.rhrTage);
      while (j < i && days[j].date < von) j++;
      if (i - j < G.rhrMin) continue;
      const m = median(days.slice(j, i).map((x) => x.rhr));
      if (days[i].rhr - m >= G.rhrPlus) rhr.set(days[i].date, { wert: days[i].rhr, basis: Math.round(m), plus: Math.round(days[i].rhr - m) });
    }
    return { v: FK.VERSIONS.gesund, krank, rhr, markiert };
  };
  /** Grund, warum eine Einheit für Pace/Puls nicht zählt (krank, kurz danach, Ruhepuls erhöht), sonst null. */
  FK.nichtRepraesentativ = function (a, G) {
    if (!a || !G) return null;
    const mk = G.markiert && a.id != null ? G.markiert.get(String(a.id)) : null; if (mk) return mk;
    const k = G.krank.get(a.date); if (k) return k.startsWith("krank (") ? k : `kurz nach Krankheit (${k})`;
    const r = G.rhr.get(a.date); if (r) return `Ruhepuls am Morgen erhöht (+${r.plus} Schläge über dem Üblichen)`;
    return null;
  };
  /** Die Seite meldet ihre Daten einmal an (nach dem Laden); danach kennt jede Auswertung den Grund je Einheit – auch in Teillisten. */
  let GES = null;
  FK.gesundheitSetzen = function (D, opt) {
    const G = FK.gesundheit(D, opt), W = new WeakMap();
    for (const a of (D && D.activities) || []) { const r = FK.nichtRepraesentativ(a, G); if (r) W.set(a, r); }
    GES = { G, W };
    return G;
  };
  FK.nichtRepraesentativGrund = (a, ctx) => (ctx && ctx.gesund ? FK.nichtRepraesentativ(a, ctx.gesund) : GES && a && typeof a === "object" ? GES.W.get(a) || null : null);
  FK.laufVergleichbar = function (a, ctx) {
    const L = FK.LV, gr = [], ung = [];
    if (!a || a.sport !== "lauf") return { ok: false, gruende: ["kein Lauf"], ungeprueft: [], v: FK.VERSIONS.laufvergleich };
    const nr = FK.nichtRepraesentativGrund(a, ctx); if (nr) gr.push(nr);                 // V9.3.1 laufvergleich-1.1: krank oder Ruhepuls erhöht
    const typ = String(a.typ || "");
    if (a.indoor || /laufband|treadmill|indoor|virtu/i.test(typ)) gr.push("Laufband oder drinnen (Tempo nicht vergleichbar)");
    if (/trail|ultra|berg/i.test(typ)) gr.push("Trail (Gelände)");
    const s = isNum(a.mv) ? a.mv : a.dur || 0, km = isNum(a.km) ? a.km : 0;
    if (s < L.minS || km < L.minKm) gr.push(`zu kurz (unter ${L.minS / 60} min oder ${L.minKm} km)`);
    const hmKm = km > 0 && isNum(a.hm) ? a.hm / km : null;
    if (hmKm != null && hmKm > L.hmKm) gr.push(`hügelig (${Math.round(hmKm)} Hm je km, Grenze ${L.hmKm})`);
    const titel = `${a.name || ""} ${(a.wk && a.wk.name) || ""}`;
    if (LV_WORT.test(titel)) gr.push("Intervalle oder Tempo laut Titel bzw. Workout");
    else if (a.wk && Array.isArray(a.wk.schritte)) {
      const ziele = new Set(a.wk.schritte.filter((x) => x && x.typ === "aktiv" && (isNum(x.lo) || isNum(x.hi))).map((x) => `${x.ziel || ""}:${x.lo}-${x.hi}`));
      if (ziele.size > 2) gr.push(`Intervalle laut Workout auf der Uhr (${ziele.size} verschiedene Ziel-Abschnitte)`);
    }
    if (a.dr && isNum(a.dr.x1) && isNum(a.dr.x2) && a.dr.x1 > 0 && a.dr.x2 > 0) {
      const d = Math.abs(a.dr.x2 - a.dr.x1) / ((a.dr.x1 + a.dr.x2) / 2);
      if (d > L.gleich) gr.push(`Tempo ungleichmässig (2. Hälfte ${Math.round(d * 100)} % anders als die 1.)`);
    } else ung.push("Gleichmässigkeit (keine Sekundenwerte)");
    const tl = isNum(a.tl2) ? a.tl2 : a.tss;
    if (isNum(tl) && s > 0 && tl / (s / 3600) > L.tlH) gr.push(`sehr hart (TL ${Math.round(tl / (s / 3600))} je Stunde: Wettkampf, Test oder Intervalle)`);
    if (a.wx && isNum(a.wx.temperature)) { if (a.wx.temperature >= L.hitze) gr.push(`Hitze (${Math.round(a.wx.temperature)} °C)`); }
    else ung.push("Temperatur");
    if (ctx && Array.isArray(ctx.acts)) {
      const t0 = isNum(a.t0) ? a.t0 : null;
      const vorher = ctx.acts.find((b) => b && b !== a && b.sport === "rad" && b.date === a.date && (() => {
        if (t0 != null && isNum(b.t0)) { const ende = b.t0 + (isNum(b.el) ? b.el : b.dur || 0); return ende <= t0 + 60 && t0 - ende <= L.koppelMin * 60; }
        if (!a.start || !b.start) return false;
        const m = (x) => { const [h, mm] = String(x).split(":").map(Number); return h * 60 + mm; };
        const ende = m(b.start) + (isNum(b.el) ? b.el : b.dur || 0) / 60; return ende <= m(a.start) + 1 && m(a.start) - ende <= L.koppelMin; })());
      if (vorher) gr.push("Koppellauf (direkt nach dem Rad)");
    } else ung.push("Koppellauf");
    return { ok: gr.length === 0, gruende: gr, ungeprueft: ung, v: FK.VERSIONS.laufvergleich };
  };
  /** Läufe einer Liste nach laufvergleich-1.0 trennen → { ok: [a], aus: [{ a, gruende }], gruende: { Grund (kurz): Anzahl } }. */
  FK.laufVergleichListe = function (acts, alle) {
    const ok = [], aus = [], zahl = {};
    for (const a of acts || []) {
      const r = FK.laufVergleichbar(a, { acts: alle || acts });
      if (r.ok) ok.push(a); else { aus.push({ a, gruende: r.gruende }); for (const g of r.gruende) { const k = g.replace(/\s*\(.*$/, ""); zahl[k] = (zahl[k] || 0) + 1; } }
    }
    return { ok, aus, gruende: zahl };
  };
  /** Kurztext für Hinweise: «12 Läufe ausgeschlossen: hügelig 7, Intervalle 4 …». */
  FK.laufVergleichText = function (L) {
    const e = Object.entries((L && L.gruende) || {}).sort((x, y) => y[1] - x[1]);
    return L && L.aus.length ? `${L.aus.length} ${L.aus.length === 1 ? "Lauf" : "Läufe"} nicht vergleichbar (${FK.VERSIONS.laufvergleich}): ${e.map(([k, n]) => `${k} ${n}`).join(", ")}.` : `Alle Läufe vergleichbar (${FK.VERSIONS.laufvergleich}).`;
  };
  /**
   * Lauf-Effizienz (laufeffizienz-1.1): Meter pro Herzschlag = Tempo (m/min) / Puls (Schläge/min), mit Bewegungszeit.
   * 1.1: nur Läufe, die nach laufvergleich-1.0 vergleichbar sind (flach, gleichmässig, ohne Intervalle, kein Laufband/Trail/Koppellauf),
   * dazu wie bisher ab opt.minKm; GPS-/Pulsfehler und Ausreisser (> 3 MAD) werden entfernt und gezählt. Explorativ: kein Fortschrittsnachweis.
   */
  FK.laufEffizienz = function (acts, opt) {
    opt = Object.assign({ n: 60, minKm: 4 }, opt || {});
    const laeufe = (acts || []).filter((a) => a.sport === "lauf" && isNum(a.hr) && a.km > opt.minKm && (a.mv || a.dur));
    const LV = FK.laufVergleichListe(laeufe, acts), cand = LV.ok.slice(-opt.n);
    const ex = { tempo: 0, puls: 0, ausreisser: 0, nicht_vergleichbar: LV.aus.length }, pts = [];
    for (const a of cand) {
      const v = (a.km * 1000) / (a.mv || a.dur);
      if (v < 1.8 || v > 5.5) { ex.tempo++; continue; }            // GPS-Sprung oder lange Gehpausen
      if (a.hr < 90 || a.hr > 195) { ex.puls++; continue; }          // Pulsaussetzer, Kadenz statt Puls
      pts.push({ date: a.date, id: a.id, name: a.name, y: +((v * 60) / a.hr).toFixed(3), mpm: +(v * 60).toFixed(1), hr: a.hr });
    }
    // V9.3.1 laufeffizienz-1.2 (analyse-gesund-1.0): Puls in der Einheit ungewöhnlich – Effizienz mehr als 10 % unter (Puls hoch) bzw. über (Puls tief, oft der
    // Sensor) dem Median der vergleichbaren Läufe der 8 Wochen davor; gemessen an den Läufen, die selbst zählten
    const G = FK.GESUND, normal = [], liste = [];
    ex.puls_hoch = 0; ex.puls_tief = 0;
    for (const p of pts.slice().sort((x, y) => x.date.localeCompare(y.date))) {
      const von = FK.addDays(p.date, -G.effTage), ref = normal.filter((q) => q.date >= von && q.date < p.date).map((q) => q.y);
      if (ref.length >= G.effMin) {
        const m = median(ref);
        if (p.y < m * (1 - G.effAbw)) { ex.puls_hoch++; p.aus = "Puls ungewöhnlich hoch (mehr als 10 % über dem Üblichen bei diesem Tempo)"; liste.push(p); continue; }
        if (p.y > m * (1 + G.effAbw)) { ex.puls_tief++; p.aus = "Puls ungewöhnlich tief (Sensor?)"; liste.push(p); continue; }
      }
      normal.push(p);
    }
    let keep = normal;
    if (normal.length >= 5) {
      const m = median(normal.map((p) => p.y)), mad = median(normal.map((p) => Math.abs(p.y - m))) * 1.4826;
      if (mad) { keep = normal.filter((p) => Math.abs(p.y - m) <= 3 * mad); ex.ausreisser = normal.length - keep.length; }
    }
    keep.sort((x, y) => x.date.localeCompare(y.date));
    return { v: FK.VERSIONS.laufeffizienz, einheit: "m/Schlag", punkte: keep, ausgeschlossen: ex, ungewoehnlich: liste, n: cand.length, vergleich: LV, vergleichText: FK.laufVergleichText(LV) };
  };
  /** Antwortfelder aus den Ergebnissen: deterministisch, keine Diagnose, keine Trainingsanweisung. */
  FK.entwicklungAntworten = function (ergebnisse) {
    const a1 = [], a2 = [], a3 = [], nb = [];
    const fx = (r, v) => { const M = FK.EW_METRIKEN[r.metric] || { dec: 0 }; const k = 10 ** M.dec, x = Math.round(v * k) / k; return { s: x > 0 ? "+" : x < 0 ? "−" : "±", v: Math.abs(x).toFixed(M.dec).replace(".", ",") }; };   // V9.99.123 zahlenformat-komma-1.0: Komma, nie «−7.9 bpm»
    for (const r of ergebnisse) {
      const lab = r.label || r.name, vl = r.vorlaeufig ? ", vorläufig" : "", d = r.diff != null ? fx(r, r.diff) : null;
      const M = FK.EW_METRIKEN[r.metric] || {}, zv = ` Zuverlässigkeit: ${FK.zuverlaessigkeit(r)}.`;
      if (r.status === "verbessert") a1.push(`${lab}: ${d.s}${d.v} ${r.unit} (n ${r.n.P} gegen ${r.n.R}${vl}), ${r.urteil}.${M.deutung ? " " + M.deutung + "." : ""}${zv}`);
      else if (r.status === "stabil") a2.push(`${lab}: stabil (${d.s}${d.v} ${r.unit}, n ${r.n.P} gegen ${r.n.R}${vl}) – eine klare Veränderung ist derzeit nicht nachweisbar.`);
      else if (r.status === "unklar") a2.push(`${lab}: unklar (${d.s}${d.v} ${r.unit}, Intervall schliesst 0 ein; n ${r.n.P} gegen ${r.n.R}).`);
      else if (r.status === "verschlechtert") { a2.push(`${lab}: ${d.s}${d.v} ${r.unit} (n ${r.n.P} gegen ${r.n.R}${vl}), ${r.urteil}.`); a3.push(`${lab}: Kontext prüfen (Schlaf, Krankheit, Hitze, Belastung der letzten Wochen).`); }
      else { nb.push(`${r.kurz || lab} (${r.ausgeschlossen && r.ausgeschlossen.vorschau && !r.n.P && !r.n.R ? "Werte noch Vorschau" : r.n.P + r.n.R === 0 ? "keine Messung" : `${r.n.P} gegen ${r.n.R}`})`); if (r.naechstes) a3.push(r.naechstes); }
    }
    if (nb.length) a2.push(`Nicht beurteilbar: ${nb.join(", ")}.`);
    return { verbessert: a1, stabil: a2, pruefen: a3.slice(0, 3) };
  };

  /* ---------------- Fueling (fueling-1.0) ---------------- */
  /** Summen und Raten. Unbekannt bleibt unbekannt: fehlt eine Angabe, gibt es nur eine Untergrenze. */
  FK.fuelingTotals = function (entry, aktivSek) {
    if (!entry || entry.status === "nicht protokolliert") return { status: "nicht protokolliert", kh_g: null, wasser_ml: null, natrium_mg: null, koffein_mg: null, kh_g_h: null, ml_h: null, na_mg_h: null };
    const ev = entry.events || [];
    const sum = (k) => { let s = 0, unk = 0; for (const e of ev) { const v = e[k]; const f = isNum(e.anteil) ? e.anteil : 1; if (isNum(v)) s += v * f; else unk++; } return { s, unk }; };
    const kh = sum("kh_g"), wa = sum("wasser_ml"), na = sum("natrium_mg"), kf = sum("koffein_mg");
    const dur = isNum(entry.dauer_s) && entry.dauer_s > 0 ? entry.dauer_s : aktivSek;
    const h = isNum(dur) && dur > 0 ? dur / 3600 : null;
    const rate = (x) => (h ? +(x.s / h).toFixed(1) : null);
    const out = { status: ev.length ? "protokolliert" : "protokolliert: nichts eingenommen", dauer_s: dur ?? null, n_events: ev.length,
      kh_g: kh.unk ? null : +kh.s.toFixed(1), kh_min_g: +kh.s.toFixed(1), wasser_ml: wa.unk ? null : Math.round(wa.s), natrium_mg: na.unk ? null : Math.round(na.s), koffein_mg: kf.unk ? null : Math.round(kf.s),
      kh_g_h: kh.unk ? null : rate(kh), ml_h: wa.unk ? null : rate(wa), na_mg_h: na.unk ? null : rate(na),
      unvollstaendig: [kh.unk ? `KH bei ${kh.unk} Einträgen unbekannt` : null, wa.unk ? `Wasser bei ${wa.unk} Einträgen unbekannt` : null, na.unk ? `Natrium bei ${na.unk} Einträgen unbekannt` : null].filter(Boolean) };
    if (!h) out.unvollstaendig.push("aktive Dauer unbekannt: keine Raten");
    return out;
  };
  /** KH je 30-min-Block (Summe, nicht als Stundenrate zu lesen). */
  FK.fuelingBlocks = function (entry, dauer_s, block_min) {
    block_min = block_min || 30;
    const n = Math.max(1, Math.ceil((dauer_s || 0) / 60 / block_min));
    const out = Array.from({ length: n }, (_, i) => ({ von: i * block_min, bis: (i + 1) * block_min, kh_g: 0, wasser_ml: 0, unbekannt: 0 }));
    for (const e of (entry && entry.events) || []) {
      if (!isNum(e.t_min)) continue;
      const i = Math.min(n - 1, Math.floor(e.t_min / block_min));
      const f = isNum(e.anteil) ? e.anteil : 1;
      if (isNum(e.kh_g)) out[i].kh_g += e.kh_g * f; else out[i].unbekannt++;
      if (isNum(e.wasser_ml)) out[i].wasser_ml += e.wasser_ml * f;
    }
    return out.map((b) => ({ ...b, kh_g: +b.kh_g.toFixed(1), wasser_ml: Math.round(b.wasser_ml) }));
  };
  /** Was in den 60 min vor jeder Magen-Darm-Angabe eingenommen wurde (keine Kausalbehauptung). */
  FK.giContext = function (entry, fenster_min) {
    fenster_min = fenster_min || 60;
    return ((entry && entry.gi) || []).map((g) => {
      const ev = (entry.events || []).filter((e) => isNum(e.t_min) && e.t_min <= g.t_min && e.t_min > g.t_min - fenster_min);
      const kh = ev.reduce((s, e) => s + (isNum(e.kh_g) ? e.kh_g * (isNum(e.anteil) ? e.anteil : 1) : 0), 0);
      const ml = ev.reduce((s, e) => s + (isNum(e.wasser_ml) ? e.wasser_ml * (isNum(e.anteil) ? e.anteil : 1) : 0), 0);
      return { t_min: g.t_min, schwere: g.schwere, notiz: g.notiz || "", vorher_min: fenster_min, kh_g: +kh.toFixed(1), wasser_ml: Math.round(ml), produkte: ev.map((e) => e.produkt).filter(Boolean),
        hinweis: "zeitlicher Zusammenhang, keine Ursache" };
    });
  };
  /** Ein Ereignis aus einer Produktvorlage: die Werte werden kopiert (nur das Ereignis zählt, nie die Vorlage). */
  FK.eventFromProduct = function (p, t_min, anteil) {
    return { id: "e" + Math.round(t_min * 100) + "-" + (p.id || "x"), t_min, produkt: p.name, vorlage: p.id || null, art: p.art || "andere",
      kh_g: p.kh_g ?? null, wasser_ml: p.wasser_ml ?? null, natrium_mg: p.natrium_mg ?? null, koffein_mg: p.koffein_mg ?? null, anteil: isNum(anteil) ? anteil : 1 };
  };

  /* ---------------- Rad-Fahrzeit aus Physik (eta-1.0) ---------------- */
  const G = 9.80665;
  FK.rho = function (tempC, altM) { const p = 101325 * Math.pow(1 - 2.25577e-5 * (altM || 0), 5.25588); return p / (287.05 * ((isNum(tempC) ? tempC : 15) + 273.15)); };
  /** Leistung an der Kurbel für Tempo v (m/s). wind = Luftbewegung in Fahrtrichtung (m/s, Rückenwind positiv). */
  FK.powerAt = function (v, q) {
    const th = Math.atan(q.grade || 0), va = v - (q.wind || 0);
    return (q.m * G * (Math.sin(th) + q.crr * Math.cos(th)) * v + 0.5 * q.rho * q.cda * va * Math.abs(va) * v) / (q.eta || 0.976);
  };
  /** Tempo für Kurbelleistung P (Bisektion, monoton im Fahrbereich). 0 W auf Ebene → 0 (keine Fahrt). */
  FK.speedFromPower = function (P, q) {
    const vmax = q.vmax || 70 / 3.6;
    if (FK.powerAt(vmax, q) <= P) return vmax;           // so steil bergab, dass sogar vmax mit P erreicht wird
    if (FK.powerAt(0.05, q) >= P) return P <= 0 && FK.powerAt(0.05, q) >= 0 ? 0 : 0.05;
    let lo = 0.05, hi = vmax;
    for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (FK.powerAt(mid, q) < P) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  };
  /**
   * Fahrzeit über eine Strecke: pts [{d (m), ele (m)}], Abschnitte ≥ seg_m. q: {P, m, cda, crr, rho|temp, eta, wind (Gegenwind negativ), vmax (Abfahrt)}.
   * Ergebnis: Bewegungszeit; Pausen getrennt; Spanne aus Wind-Szenarien.
   */
  FK.routeTime = function (pts, q, opt) {
    opt = Object.assign({ seg_m: 200, pausen_min: 0, windSzen: [-2, 0, 2] }, opt || {});
    if (!pts || pts.length < 2) return null;
    const segs = [];
    let i0 = 0;
    for (let i = 1; i < pts.length; i++) {
      if (pts[i].d - pts[i0].d >= opt.seg_m || i === pts.length - 1) {
        const dd = pts[i].d - pts[i0].d;
        const dz = isNum(pts[i].ele) && isNum(pts[i0].ele) ? pts[i].ele - pts[i0].ele : null;
        segs.push({ d0: pts[i0].d, d: dd, grade: dz == null ? 0 : dz / dd, hoehe_fehlt: dz == null, ele: pts[i0].ele });
        i0 = i;
      }
    }
    const one = (wind) => {
      let t = 0; const out = [];
      for (const s of segs) {
        const rho = isNum(q.rho) ? q.rho : FK.rho(q.temp, s.ele || 0);
        const v = FK.speedFromPower(q.P, { ...q, grade: s.grade, rho, wind: (q.wind || 0) + wind });
        const dt = v > 0.3 ? s.d / v : Infinity;
        t += dt; out.push({ ...s, v, dt });
      }
      return { t, segs: out };
    };
    const runs = opt.windSzen.map((w) => ({ w, ...one(w) }));
    const base = runs.find((r) => r.w === 0) || runs[0];
    const ts = runs.map((r) => r.t).filter(isFinite);
    return { v: FK.VERSIONS.eta, bewegung_s: base.t, mit_pausen_s: base.t + opt.pausen_min * 60, spanne_s: ts.length ? [Math.min(...ts), Math.max(...ts)] : null,
      unmoeglich: !isFinite(base.t), abschnitte: base.segs, hoehe_fehlt: segs.some((s) => s.hoehe_fehlt), distanz_m: pts[pts.length - 1].d - pts[0].d };
  };

  /* ---------------- CdA aus Sekundenwerten: virtuelle Höhe nach Chung (cda-1.0) ---------------- */
  /** samples [{t, v (m/s), P (W), alt (m)}], q {m, crr, rho, eta}. Ergibt virtuelle Höhe je Sekunde. */
  FK.virtualElevation = function (samples, cda, q) {
    const ve = [samples[0].alt || 0];
    for (let i = 1; i < samples.length; i++) {
      const a = samples[i - 1], b = samples[i];
      const dt = b.t - a.t;
      if (!(dt > 0 && dt <= 5) || !(a.v > 0.5) || !(b.v > 0.5)) { ve.push(ve[i - 1]); continue; }
      const v = (a.v + b.v) / 2, acc = (b.v - a.v) / dt;
      const P = (q.eta || 0.976) * ((a.P || 0) + (b.P || 0)) / 2;
      const va = v - (q.wind || 0);
      const slope = P / (q.m * G * v) - q.crr - acc / G - (0.5 * q.rho * cda * va * Math.abs(va)) / (q.m * G);
      ve.push(ve[i - 1] + slope * v * dt);
    }
    return ve;
  };
  /** CdA mit kleinster Abweichung zwischen virtueller und gemessener Höhe (je Abschnitt auf den Start ausgerichtet). */
  FK.fitCdA = function (samples, q, opt) {
    opt = Object.assign({ lo: 0.15, hi: 0.6, step: 0.0005 }, opt || {});
    const alt = samples.map((s) => s.alt);
    if (alt.some((x) => !isNum(x))) return { status: "nicht bestimmbar", grund: "Höhe fehlt in den Sekundenwerten" };
    let best = null;
    for (let c = opt.lo; c <= opt.hi + 1e-9; c += opt.step) {
      const ve = FK.virtualElevation(samples, c, q);
      let s = 0; for (let i = 0; i < ve.length; i++) s += (ve[i] - alt[i]) ** 2;
      const rmse = Math.sqrt(s / ve.length);
      if (!best || rmse < best.rmse) best = { cda: +c.toFixed(4), rmse };
    }
    const edge = best.cda <= opt.lo + opt.step || best.cda >= opt.hi - opt.step;
    return { status: edge ? "unsicher" : "geschätzt", cda: best.cda, rmse_m: +best.rmse.toFixed(3), hinweis: edge ? "am Rand des Suchbereichs: Wind, Rollwiderstand oder Leistungsmesser prüfen" : null };
  };
  /** A-B-A: CdA je Abschnitt und Unterschied B gegen Mittel der A; Stabilität aus |A1 − A2|. */
  FK.abaTest = function (parts, q) {
    const r = parts.map((p) => ({ name: p.name, ...FK.fitCdA(p.samples, q) }));
    const A = r.filter((x) => /^A/.test(x.name) && isNum(x.cda)), B = r.filter((x) => /^B/.test(x.name) && isNum(x.cda));
    if (A.length < 2 || !B.length) return { abschnitte: r, status: "unvollständig", grund: "mindestens A, B, A nötig" };
    const mA = mean(A.map((x) => x.cda)), mB = mean(B.map((x) => x.cda));
    const drift = Math.abs(A[0].cda - A[A.length - 1].cda);
    return { abschnitte: r, cda_a: +mA.toFixed(4), cda_b: +mB.toFixed(4), diff: +(mB - mA).toFixed(4), drift_a: +drift.toFixed(4),
      status: drift > 0.01 ? "Bedingungen nicht stabil" : Math.abs(mB - mA) <= drift ? "kein Unterschied über der Streuung" : "Unterschied über der Streuung" };
  };

  /* ---------------- Wetter je Aktivität: Qualität der Station (wetter-1.0) ---------------- */
  /** Stationen, die Garmin für Aktivitäten meldet (Flugplätze; Koordinaten gerundet). */
  FK.WX_STATIONS = {
    LSZS: [46.534, 9.884, 1707, "Samedan"], LSZL: [46.164, 8.879, 198, "Locarno"], LSZA: [46.004, 8.911, 279, "Lugano"], LSZH: [47.458, 8.548, 432, "Zürich"],
    LSZR: [47.485, 9.561, 398, "St. Gallen-Altenrhein"], LSZB: [46.914, 7.497, 510, "Bern"], LSGS: [46.219, 7.327, 482, "Sion"], LSGG: [46.238, 6.109, 411, "Genf"],
    LSZG: [47.181, 7.417, 430, "Grenchen"], LSMD: [47.398, 8.648, 448, "Dübendorf"], LSZC: [46.974, 8.396, 450, "Buochs"], LSMM: [46.743, 8.110, 575, "Meiringen"],
    LOWI: [47.260, 11.344, 581, "Innsbruck"], LIMC: [45.630, 8.723, 234, "Mailand-Malpensa"],
  };
  /** Wie gut passt die Station zum Ort der Aktivität? lonlat = Start [lon, lat]. Ohne Ort: «unbekannt». */
  FK.wxQuality = function (wx, lonlat) {
    if (!wx) return null;
    const st = FK.WX_STATIONS[wx.station_id];
    if (!st || !lonlat) return { stufe: "unbekannt", text: `Station ${wx.station_name || wx.station_id || "?"}; Entfernung unbekannt` };
    const r = Math.PI / 180, dLa = (lonlat[1] - st[0]) * r, dLo = (lonlat[0] - st[1]) * r;
    const x = Math.sin(dLa / 2) ** 2 + Math.cos(st[0] * r) * Math.cos(lonlat[1] * r) * Math.sin(dLo / 2) ** 2;
    const km = 2 * 6371 * Math.asin(Math.sqrt(x));
    const stufe = km <= 10 ? "gut" : km <= 25 && st[2] < 1000 ? "mittel" : "gering";
    return { stufe, km: Math.round(km), hoehe: st[2], text: `Station ${st[3]} (${st[2]} m), ca. ${Math.round(km)} km entfernt: Qualität ${stufe}${st[2] >= 1000 && km > 10 ? ", Bergstation" : ""}` };
  };

  /* ---------------- FIT lesen (Browser-Upload, fit-js-1.0) ---------------- */
  const FIT_EPOCH = 631065600;
  /** Liest record, lap, session und event aus einer FIT-Datei (ArrayBuffer). Entwicklerfelder werden übersprungen. */
  FK.parseFit = function (buf) {
    const dv = new DataView(buf);
    const hdr = dv.getUint8(0);
    const dataSize = dv.getUint32(4, true);
    const sig = String.fromCharCode(dv.getUint8(8), dv.getUint8(9), dv.getUint8(10), dv.getUint8(11));
    if (sig !== ".FIT") throw new Error("keine FIT-Datei");
    let p = hdr;
    const end = hdr + dataSize;
    const defs = {};
    const out = { records: [], laps: [], sessions: [], events: [] };
    let lastTs = 0;
    const read = (bt, off, little, size) => {
      switch (bt & 0x1f) {
        case 0: case 2: case 10: case 13: return size === 1 ? dv.getUint8(off) : null;
        case 1: return dv.getInt8(off);
        case 3: return dv.getInt16(off, little);
        case 4: case 11: return dv.getUint16(off, little);
        case 5: return dv.getInt32(off, little);
        case 6: case 12: return dv.getUint32(off, little);
        case 8: return dv.getFloat32(off, little);
        case 9: return dv.getFloat64(off, little);
        default: return null;
      }
    };
    const INVALID = { 0: 0xff, 1: 0x7f, 2: 0xff, 3: 0x7fff, 4: 0xffff, 5: 0x7fffffff, 6: 0xffffffff, 10: 0x00, 11: 0x0000, 12: 0x00000000, 13: 0xff };
    while (p < end) {
      const h = dv.getUint8(p++);
      if (h & 0x80) {                                           // komprimierter Zeitstempel
        const lt = (h >> 5) & 3, off = h & 0x1f;
        const d = defs[lt];
        let ts = (lastTs & ~0x1f) + off; if (off < (lastTs & 0x1f)) ts += 0x20; lastTs = ts;
        const m = decode(d, p); p += d.size; m[253] = ts; emit(d.num, m);
        continue;
      }
      const lt = h & 0x0f;
      if (h & 0x40) {                                           // Definition
        p++; const arch = dv.getUint8(p++); const little = arch === 0;
        const num = dv.getUint16(p, little); p += 2;
        const nf = dv.getUint8(p++); const fields = []; let size = 0;
        for (let i = 0; i < nf; i++) { const f = { num: dv.getUint8(p), size: dv.getUint8(p + 1), bt: dv.getUint8(p + 2), off: size }; fields.push(f); size += f.size; p += 3; }
        if (h & 0x20) { const nd = dv.getUint8(p++); for (let i = 0; i < nd; i++) { size += dv.getUint8(p + 1); p += 3; } }
        defs[lt] = { num, little, fields, size };
      } else {
        const d = defs[lt];
        if (!d) throw new Error("FIT: Daten ohne Definition");
        const m = decode(d, p); p += d.size;
        if (m[253] != null) lastTs = m[253];
        emit(d.num, m);
      }
    }
    function decode(d, base) {
      const m = {};
      for (const f of d.fields) {
        const v = read(f.bt, base + f.off, d.little, f.size);
        const inv = INVALID[f.bt & 0x1f];
        if (v != null && v !== inv) m[f.num] = v;
      }
      return m;
    }
    function emit(num, m) {
      const t = m[253] != null ? m[253] + FIT_EPOCH : null;
      if (num === 20) {
        const spd = m[73] != null ? m[73] / 1000 : m[6] != null ? m[6] / 1000 : null;
        const alt = m[78] != null ? m[78] / 5 - 500 : m[2] != null ? m[2] / 5 - 500 : null;
        out.records.push({ t, power: m[7] ?? null, hr: m[3] || null, cad: m[4] ?? null, speed: spd, dist: m[5] != null ? m[5] / 100 : null, alt, temp: m[13] ?? null,
          lat: m[0] != null ? m[0] * (180 / 2 ** 31) : null, lon: m[1] != null ? m[1] * (180 / 2 ** 31) : null });
      } else if (num === 19) out.laps.push({ t_end: t, start: m[2] != null ? m[2] + FIT_EPOCH : null, elapsed: m[7] != null ? m[7] / 1000 : null, timer: m[8] != null ? m[8] / 1000 : null, intensity: m[23] ?? null });
      else if (num === 18) out.sessions.push({ start: m[2] != null ? m[2] + FIT_EPOCH : null, sport: m[5] ?? null, sub: m[6] ?? null, elapsed: m[7] != null ? m[7] / 1000 : null, timer: m[8] != null ? m[8] / 1000 : null });
      else if (num === 21) out.events.push({ t, event: m[0] ?? null, type: m[1] ?? null });
    }
    return out;
  };
  /** Stufenwerte in einem Zeitfenster [t0, t1] (Unix): Median-Leistung, Ø/max Puls, Puls letzte 60 s, Dauer, Abdeckung. */
  FK.windowStats = function (records, t0, t1, unit) {
    const r = records.filter((x) => x.t >= t0 && x.t <= t1);
    const dur = Math.max(0, t1 - t0);
    if (!r.length) return { n: 0, dauer_s: dur, abdeckung: 0 };
    const hr = r.map((x) => x.hr).filter((v) => isNum(v) && v > 0);
    const last60 = r.filter((x) => x.t > t1 - 60).map((x) => x.hr).filter((v) => isNum(v) && v > 0);
    const val = unit === "km/h" ? r.map((x) => (isNum(x.speed) ? x.speed * 3.6 : null)) : r.map((x) => x.power);
    return { n: r.length, dauer_s: dur, abdeckung: +(r.length / Math.max(1, dur + 1)).toFixed(2), x_median: median(val) != null ? +median(val).toFixed(unit === "km/h" ? 2 : 0) : null,
      x_mean: mean(val) != null ? +mean(val).toFixed(unit === "km/h" ? 2 : 1) : null, hr_mean: hr.length ? +mean(hr).toFixed(1) : null, hr_max: hr.length ? Math.max(...hr) : null,
      hr_60: last60.length ? +mean(last60).toFixed(1) : null, puls_abdeckung: +(hr.length / r.length).toFixed(2) };
  };
  /** Stufenfenster aus dem Protokoll: Teststart t0, je Stufe stufe_s; Verschiebungen je Stufe in s (von Hand korrigierbar). */
  FK.stageWindows = function (t0, n, stufe_s, shifts) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const s = (shifts && shifts[i]) || {};
      out.push({ nr: i + 1, t0: t0 + i * stufe_s + (s.start || 0), t1: t0 + (i + 1) * stufe_s + (s.ende || 0) });
    }
    return out;
  };
  /** Teststart aus der Leistung finden: erste Sekunde, ab der die erste Sollstufe 60 s gehalten wird (±8 %). */
  FK.findTestStart = function (records, firstTarget) {
    const ok = (p) => isNum(p) && Math.abs(p - firstTarget) <= Math.max(8, 0.08 * firstTarget);
    for (let i = 0; i < records.length; i++) {
      if (!ok(records[i].power)) continue;
      let good = 0, tot = 0;
      for (let j = i; j < records.length && records[j].t < records[i].t + 60; j++) { tot++; if (ok(records[j].power)) good++; }
      if (tot >= 50 && good / tot >= 0.85) return records[i].t;
    }
    return null;
  };

  return FK;
});
