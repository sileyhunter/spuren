/* V7.7 (Auftrag V7.3, Etappe 4, erster Teil): Aktivitäten draussen im Voraus planen (aktivitaet-plan-1.0) und Zonen nach Puls prüfen
   (zonenpruefung-hf-1.0). Ohne DOM; im Browser window.V77, in Node require("./v77.js").

   aktivitaet-plan-1.0 – Regeln (eigene Festlegungen; Vorschlag vom 17.11.2026, von Silas am 18.11.2026 bestätigt, den Ersatz hat er Claude überlassen):
   - Skitour, Wandern, Langlauf und Traillauf an einem Tag planen, auch Wochen im Voraus: Dauer 1–10 h in 15-min-Schritten, Intensität nach Puls Z1
     oder Z2 (Standard Z2), Pulszonen vom Laufen (wie beim Wandern in V6.SKALA). Eintrag «ak-JJJJ-MM-TT» (einer je Tag), über «Direkt speichern».
   - Der Tag gehört der Aktivität: andere Einheiten des Vorschlags ziehen auf andere Tage (V66.verteilen). Ab 2 h am Vortag und am Tag danach keine
     harte Rad- oder Laufeinheit (wie nach dem Krafttraining; passt sie nirgends, wird sie an ihrem Tag locker – gemeldet).
   - Ersatz: Skitour und Wandern ersetzen Rad-Stunden, Traillauf Lauf-Stunden, Langlauf seit V9.99.142 zuerst einen lockeren Lauf, dann lockere Rad-Stunden (langlauf-lauf-1.0). Laufen bleibt sonst unberührt: es ist für das Hauptrennen am
     spezifischsten und sein Aufbau am heikelsten (Aufbau-Check); Skitour ersetzt wie die Rolle Ausdauer an Land ohne Schläge. Z2-Stunden zählen
     ganz, Z1-Stunden halb. Ab 2 h zuerst die lange Einheit der Sportart, dann lockere Einheiten (die nächste zuerst); unter 2 h umgekehrt.
     Schlüsseleinheiten, Tests, eigene und gesperrte Einheiten nie. Was übrig bleibt, kommt dazu (gemeldet) – Skitouren sind auch Freude, kein Abzug.
   - TL ≈ aus den eigenen Aktivitäten derselben Art (Median Last pro Stunde der letzten zwei Jahre, mindestens drei ab 1 h; Z1 × 0,8); ohne sie
     keine Zahl. Zählt in Fitness, Form und Ampel wie absolvierte Skitouren und Wanderungen (Entscheid vom 9.11.2026). An Garmin gehen alle vier als Workout nach Puls (draussen-uhr-1.0).
   - Ampel «vorsichtig»: höchstens zwei Drittel der Dauer und nur Z1 (V74.locker); Krankheitszeichen: Ruhetag (wie jede Einheit).

   zonenpruefung-hf-1.0 – jede bestätigte Messung mit Puls-Fenster ab 10 min (laktat-hf-1.0) und Pulsanstieg bis 5 % gegen das Laktat an der LT1 des
   letzten bestätigten Stufentests derselben Sportart davor (Basis + 0,5 mmol/l; Basis = Mittel der ersten drei Stufen; Rad mit Rad, alles andere
   mit Laufen): Puls in Z1–Z2 und Laktat deutlich darunter = «passt», deutlich darüber = «Z2 zu hoch», sonst «unklar» (deutlich = mehr als das
   Doppelte des gemeinsamen Messfehlers, σ = max(0,15; 7,5 %) wie laktat-drift-1.0). Erst nach drei gleichen Urteilen in acht Wochen ein Hinweis;
   Zonen ändern sich nie von selbst. */
(function (root, factory) {
  const node = typeof module === "object" && module.exports;
  const V64 = node ? require("./v64.js") : root.V64, V66 = node ? require("./v66.js") : root.V66;
  const V77 = factory(V64, V66);
  if (node) module.exports = V77;
  if (root) root.V77 = V77;
})(typeof window !== "undefined" ? window : null, function (V64, V66) {
  "use strict";
  const ZEIT = typeof module === "object" && module.exports ? require("./zeit.js") : window.ZEIT;   // V9.29.0 zeitformat-1.0
  const V77 = { VERSIONS: { aktivitaet: "aktivitaet-plan-1.0", intensitaet: "aktivitaet-grundlage-1.0", zonenpruefung: "zonenpruefung-hf-1.0", verfuegbar: "verfuegbarkeit-draussen-2.0" } };
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const add = (iso, n) => V64.addDays(iso, n);
  const TAGE = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
  const wtK = (ds) => TAGE[(new Date(ds + "T12:00:00Z").getUTCDay() + 6) % 7];

  /** Arten: Titel, Sportart der Einheit (Symbol, Farbe), welche Stunden sie ersetzt, Standarddauer, Kopfbild, Erkennung absolvierter Aktivitäten. */
  V77.ARTEN = {
    skitour: { titel: "Skitour", sport: "ski", ersetzt: "rad", std: 180, bild: "skitour", akt: (a) => a.sport === "ski" && /skitour/i.test(a.typ || "") },
    wandern: { titel: "Wandern", sport: "wandern", ersetzt: "rad", std: 180, bild: "wandern", akt: (a) => a.sport === "wandern" && !/^gehen$/i.test(a.typ || "") },
    langlauf: { titel: "Langlauf", sport: "ski", ersetzt: "lauf", dann: "rad", std: 90, bild: "skitour", akt: (a) => a.sport === "ski" && /langl|cross/i.test(a.typ || "") },
    trail: { titel: "Traillauf", sport: "lauf", ersetzt: "lauf", std: 60, bild: "wandern", akt: (a) => a.sport === "lauf" && /trail/i.test(a.typ || "") },
  };
  V77.MIN = 60; V77.MAX = 600; V77.SCHRITT = 15;
  V77.LANG = 120;              // ab 2 h: lange Einheit ersetzen, Vortag und Tag danach ohne harte Einheit an Land
  V77.Z1_ANTEIL = 0.5;         // Z1-Stunden ersetzen halb so viel wie Z2-Stunden
  V77.TL_Z1 = 0.8;             // TL ≈ in Z1 (eigene Festlegung, ohne genaue Grundlage)
  V77.ANSTIEG_MAX = 5;         // zonenpruefung-hf-1.0: Pulsanstieg im Fenster höchstens 5 %
  V77.WOCHEN = 8;              // Hinweis erst nach drei gleichen Urteilen in acht Wochen
  V77.VERSIONS.trail = "traillauf-uhr-1.0";
  /* V9.99.140 draussen-uhr-1.0 (Silas 22.12.2026, auf der Uhr nachgeschaut): Langlauf Freistil, Wandern und Traillauf können Trainings starten, Skitour nicht – dafür legst du auf der Uhr eine eigene Aktivität an.
     Ohne Wahl bleibt es Grundlage in deiner Dauer (aktivitaet-grundlage-1.0). */
  V77.VERSIONS.uhr = "draussen-uhr-1.0";
  V77.VERSIONS.langTag = "lang-am-tag-1.0";
  /* V9.99.142 langlauf-lauf-1.0 (Silas 22.12.2026: «Langlauf und Trailrun würde ich zu Laufen zählen, Skitouren und Wandern eher Radfahren»): Langlauf ersetzt lockere Läufe, was länger dauert, lockere Rad-Zeit, zuletzt die
     lange Ausfahrt. Der lange Lauf bleibt, ebenso mindestens zwei echte Läufe: auf der Loipe fehlt der Aufprall, an den sich Sehnen und Knochen nur beim Laufen gewöhnen (eigene Festlegung). */
  V77.VERSIONS.langlauf = "langlauf-lauf-1.0";
  V77.VERSIONS.touren = "touren-woche-1.0"; V77.VERSIONS.freierTag = "freier-tag-1.0";
  V77.LAEUFE_MIN = 2;
  V77.sendbar = (art) => !!(V77.ARTEN[art] && V66.DRAUSSEN_UHR && V66.DRAUSSEN_UHR[art]);
  const WEG = { trail: "Auf der Uhr Traillauf öffnen und das Training starten.", langlauf: "Auf der Uhr Langlauf Freistil öffnen und das Training starten.", wandern: "Auf der Uhr Wandern öffnen und das Training starten.",
    skitour: "Auf der Uhr deine eigene Aktivität «Skitour» öffnen und das Training starten; die eingebaute Skitour kann keine Trainings." };
  V77.uhrWeg = (art) => WEG[art] || "";
  /** Eigene Aktivität auf der Uhr anlegen (Menünamen aus der deutschen Garmin-Anleitung der fēnix 8). */
  V77.uhrAnlegen = "Einmal anlegen: Taste oben rechts → Aktivitäten → Bearbeiten → Hinzufügen → Sonstiges → Sonstiges, Name «Skitour», Fertig. Die Seite erkennt die Aufzeichnung am Namen «Skitour».";
  /** Wählbare Intensitäten → [{ zone, name }]; leer = immer Grundlage. */
  V77.stufen = (art) => (V77.sendbar(art) ? [{ zone: "z2", name: "Grundlage" }].concat(["z3", "z4", "z5"].filter((z) => V66.draussenZonen(art).includes(z)).map((z) => ({ zone: z, name: V66.DRAUSSEN_HART[z].name }))) : []);
  V77.dauerText = (min) => ZEIT.min(min);   // V9.79.0 zeitformat-2.0 (wie enduco: «1 h 18 min»)
  const istDatum = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + "T00:00:00Z")) && new Date(s + "T00:00:00Z").toISOString().slice(0, 10) === s;

  /* ---------------- Eintrag prüfen und zusammenführen ---------------- */
  /** Eintrag «ak-JJJJ-MM-TT» prüfen (gleiche Regeln in tools/merge_daily.py aktivitaet_pruefen). → null oder Grund. */
  V77.pruefen = function (a) {
    if (!a || typeof a !== "object" || Array.isArray(a)) return "kein Eintrag";
    if (!istDatum(a.date)) return "Datum fehlt";
    if (a.id !== "ak-" + a.date) return "Kennung passt nicht zum Datum";
    if (typeof a.geaendert !== "string" || isNaN(Date.parse(a.geaendert))) return "ohne Zeitpunkt der Änderung";
    if (a.entfernt !== undefined && a.entfernt !== true) return "entfernt nur ja";
    if (a.entfernt === true) return null;
    if (!V77.ARTEN[a.art]) return "unbekannte Aktivität";
    if (!Number.isInteger(a.min) || a.min < V77.MIN || a.min > V77.MAX || a.min % V77.SCHRITT) return "Dauer 1–10 h in 15-min-Schritten";
    if (typeof a.zone !== "string" || !V66.draussenZonen(a.art).includes(a.zone)) return a.art === "wandern" ? "Wandern: Intensität Z1 bis Z3" : "Intensität Z1 bis Z5";      // V9.99.129 aktivitaet-intensitaet-1.0
    if (a.uhrzeit != null && (typeof a.uhrzeit !== "string" || !/^([01]\d|2[0-3]):[0-5][05]$/.test(a.uhrzeit))) return "Uhrzeit hh:mm in 5-min-Schritten";
    if (a.notiz != null && (typeof a.notiz !== "string" || a.notiz.length > 300)) return "Notiz höchstens 300 Zeichen";
    return null;
  };
  /** Neuer Eintrag aus der Wahl auf der Seite. */
  V77.eintrag = function (ds, w, jetzt) {
    const e = { id: "ak-" + ds, date: ds, art: w.art, min: w.min, zone: w.zone || "z2", v: V77.VERSIONS.aktivitaet, geaendert: jetzt || new Date().toISOString() };
    if (w.uhrzeit) e.uhrzeit = w.uhrzeit;
    if (w.notiz) e.notiz = String(w.notiz).slice(0, 300);
    return e;
  };
  /** Gespeicherte Einträge (D.plan_aktivitaeten) und die noch nicht eingespielten auf diesem Gerät → Map Datum → Eintrag (neueste Fassung; entfernt = weg). */
  V77.liste = function (gespeichert, inbox) {
    const M = new Map();
    for (const e of [].concat(gespeichert || [], inbox || [])) {
      if (V77.pruefen(e)) continue;
      const alt = M.get(e.id);
      if (!alt || String(e.geaendert) >= String(alt.geaendert)) M.set(e.id, e);
    }
    const out = new Map();
    for (const e of M.values()) if (!e.entfernt) out.set(e.date, e);
    return out;
  };

  /* ---------------- Einheit und Woche ---------------- */
  /** Eintrag → Einheit wie in Mein Plan (V66.einheit mit der Vorlage der Aktivität), uid «akt-<Datum>». */
  V77.einheit = function (a, ctxE) {
    if (!a || V77.pruefen(a) || a.entfernt) return null;
    const spec = { uid: "akt-" + a.date, vorlage: a.art, dauer: a.min, zone: a.zone, quelle: a.auto ? "vorschlag" : "eigen" };      // verfuegbarkeit-draussen-1.0: aus der Verfügbarkeit = Vorschlag (kein Anker, folgt der Einstellung)
    if (a.uhrzeit) spec.uhrzeit = a.uhrzeit;
    const e = V66.einheit(spec, ctxE || {});
    if (!e) return null;
    return Object.assign(e, { aktivitaet: true, notiz: a.notiz || null, spec });
  };
  const hart = (e) => !!e && (!!e.schluessel || e.art === "schluessel_s");
  const LOCKER_ID = { rad: "rad_locker", lauf: "lauf_locker" };
  const r5 = (x) => Math.floor(x / 5) * 5;
  /** Wie viele Minuten der ersetzten Sportart eine Aktivität ersetzt (Z2 ganz, Z1 halb). */
  V77.ersatzMin = (a) => Math.round(a.min * (a.zone === "z1" ? V77.Z1_ANTEIL : 1));
  /** Ersatz in einer (unverteilten) Woche: Rad- bzw. Lauf-Einheiten des Vorschlags kürzen oder streichen. tage wird verändert. */
  function ersetzen(tage, ds, a, ctxE, schon, schonHart) {
    const A = V77.ARTEN[a.art], sp = A.ersetzt, R0 = Math.max(0, V77.ersatzMin(a) - (isNum(schon) ? schon : 0)), di = tage.findIndex((t) => t.date === ds);
    let R = R0;
    const weg = [], kurz = [];
    let hartWeg = null;
    /* aktivitaet-intensitaet-1.0: eine harte Aktivität steht für eine harte Einheit der ersetzten Sportart (die am selben Tag, sonst die nächste) – so steigt die Zahl der harten Einheiten der Woche nicht.
       Nie Tests, eigene, gesperrte und Bibliothek; schonHart: die bisherige Fassung hat in dieser gespeicherten Woche schon eine ersetzt. */
    if (V66.DRAUSSEN_HART[a.zone] && !schonHart) {
      const H = [];
      tage.forEach((t, ti) => (t.einheiten || []).forEach((e) => { if (e.sport === sp && hart(e) && !e.test && e.art !== "test" && !e.gesperrt && !["eigen", "bibliothek"].includes(e.quelle)) H.push({ t, ti, e }); }));
      H.sort((x, y) => Math.abs(x.ti - di) - Math.abs(y.ti - di) || y.ti - x.ti);
      if (H.length) { const k = H[0]; k.t.einheiten.splice(k.t.einheiten.indexOf(k.e), 1); if (!k.t.einheiten.length) k.t.ruhetag = true; hartWeg = { titel: k.e.titel, date: k.t.date, dauer: k.e.dauer || 0 }; R = Math.max(0, R - hartWeg.dauer); }
    }
    const K = [], nL = tage.reduce((n, t) => n + (t.einheiten || []).filter((e) => e.sport === "lauf" && e.art !== "koppel").length, 0);
    tage.forEach((t, ti) => (t.einheiten || []).forEach((e) => {
      if ((e.sport !== sp && e.sport !== A.dann) || e.aktivitaet || e.art === "draussen" || hart(e) || e.test || e.art === "test" || e.gesperrt || e.quelle === "eigen" || e.quelle === "bibliothek") return;
      if (e.art === "lang" || e.art === "locker") K.push({ t, ti, e });
    }));
    const naehe = (k) => Math.abs(k.ti - di) * 10 + (k.ti < di ? 1 : 0);          // die nächste zuerst, bei gleichem Abstand der Tag danach
    const lange = K.filter((k) => k.e.art === "lang" && (!A.dann || k.e.sport === A.dann)).sort((x, y) => y.e.dauer - x.e.dauer || naehe(x) - naehe(y));
    let lockere = K.filter((k) => k.e.art === "locker").sort((x, y) => naehe(x) - naehe(y));
    if (A.dann) lockere = lockere.filter((k) => k.e.sport === sp).slice(0, Math.max(0, nL - V77.LAEUFE_MIN)).concat(lockere.filter((k) => k.e.sport === A.dann));      // langlauf-lauf-1.0
    const folge = a.statt === "lang" || (a.statt !== "locker" && !A.dann && a.min >= V77.LANG) ? lange.concat(lockere) : lockere.concat(lange);
    for (const k of folge) {
      if (R <= 0) break;
      const e = k.e, d = e.dauer || 0, rest = d - R, i = k.t.einheiten.indexOf(e);
      if (i < 0 || d <= 0) continue;
      const B = V66.bereich(e.id) || { min: d };
      let neu = null;
      if (rest >= B.min) neu = V66.einheit({ vorlage: e.id, dauer: Math.max(B.min, r5(rest)), quelle: "vorschlag" }, ctxE || {});
      else if (e.art === "lang" && rest >= (V66.bereich(LOCKER_ID[e.sport]) || { min: Infinity }).min) neu = V66.einheit({ vorlage: LOCKER_ID[e.sport], dauer: r5(rest), quelle: "vorschlag" }, ctxE || {});
      if (neu) {
        if (e.drinnen && !neu.drinnen) neu.drinnen = e.drinnen;
        delete neu.uid;
        k.t.einheiten[i] = neu; kurz.push({ titel: e.titel, date: k.t.date, von: d, nach: neu.dauer, zu: neu.titel !== e.titel ? neu.titel : null }); R -= d - neu.dauer;
      } else {
        k.t.einheiten.splice(i, 1); weg.push({ titel: e.titel, date: k.t.date, dauer: d }); R -= d;
        if (e.art === "lang" && e.sport === "rad") {                                           // der Koppellauf gehört zur langen Ausfahrt
          const j = k.t.einheiten.findIndex((x) => x.art === "koppel");
          if (j >= 0) { const [x] = k.t.einheiten.splice(j, 1); weg.push({ titel: x.titel, date: k.t.date, dauer: x.dauer, grund: "gehört zur langen Ausfahrt" }); }
        }
      }
      if (!k.t.einheiten.length) k.t.ruhetag = true;
    }
    return Object.assign({ ersatz: R0, ersetzt: Math.max(0, R0 - Math.max(0, R)), zusatz: Math.max(0, R), weg, kurz }, hartWeg ? { hartWeg } : {});
  }
  /** Text zum Ersatz (Hinweis in der Woche und auf der Einheit-Seite). */
  V77.ersatzText = function (a, r) {
    const A = V77.ARTEN[a.art], sp = A.dann ? "Laufen und Rad" : A.ersetzt === "rad" ? "Rad" : "Laufen", T = [];
    for (const w of r.weg || []) T.push(`«${w.titel}» ${wtK(w.date)} entfällt`);
    for (const k of r.kurz || []) T.push(`«${k.titel}» ${wtK(k.date)} ${V77.dauerText(k.von)} → ${V77.dauerText(k.nach)}${k.zu ? ` (${k.zu})` : ""}`);
    const kopf = `${A.titel} am ${wtK(a.date)} (${V77.dauerText(a.min)}, ${a.zone.toUpperCase()})`;
    const teil = r.ersetzt > 0 ? `ersetzt ${V77.dauerText(r.ersetzt)} ${sp}${T.length ? ": " + T.join(", ") : ""}` : `ersetzt kein ${sp} (keine lockere oder lange Einheit übrig)`;
    if (r.hartWeg) return `${kopf} steht statt der harten Einheit «${r.hartWeg.titel}» ${wtK(r.hartWeg.date)}${T.length ? `, dazu: ${T.join(", ")}` : ""}${r.zusatz > 0 ? `; ${V77.dauerText(r.zusatz)} kommen dazu` : ""} (${V77.VERSIONS.trail})`;
    if (V66.DRAUSSEN_HART[a.zone]) return `${kopf} zählt als harte Einheit; keine harte ${A.ersetzt === "rad" ? "Rad" : "Lauf"}-Einheit zum Ersetzen, ${teil}${r.zusatz > 0 ? `; ${V77.dauerText(r.zusatz)} kommen dazu` : ""} (${V77.VERSIONS.trail})`;
    return `${kopf} ${teil}${r.zusatz > 0 ? `; ${V77.dauerText(r.zusatz)} kommen dazu` : ""} (${V77.VERSIONS.aktivitaet})`;
  };
  /**
   * Aktivitäten einer Woche in den (unverteilten) Wochenvorschlag w: Einheit an ihren Tag (bleibt dort, eigene Quelle), dann der Ersatz.
   * akts = V77.liste(...) (Map Datum → Eintrag); opt = { ctxE }. In Rennwochen nur eintragen, nichts ersetzen (gemeldet).
   * → Woche mit tage, draussen (je Aktivität: Datum, Art, Ersatz) und hinweise.
   */
  V77.einplanen = function (w, akts, opt) {
    opt = opt || {};
    if (!w || !Array.isArray(w.tage) || !akts || !akts.size) return w;
    const tage = w.tage.map((t) => Object.assign({}, t, { einheiten: (t.einheiten || []).slice() }));
    const hinweise = (w.hinweise || []).slice(), info = [], rennT = tage.some((t) => t.rennen), rennAB = tage.some((t) => t.rennen && t.rennen.prio !== "C");
    for (const t of tage) {
      const a = akts.get(t.date); if (!a) continue;
      const u = V77.einheit(a, opt.ctxE); if (!u) continue;
      if (a.auto) {                                                                 // der Schwimmkurs an diesem Tag fällt aus (nur draussen eingestellt): dafür eine gewöhnliche Schwimmeinheit an einem anderen Tag
        const ki = t.einheiten.findIndex((e) => e.id === "schwimm_kurs"), kurs = ki >= 0 ? t.einheiten[ki] : null, s = kurs ? V66.einheit({ vorlage: V64.schwimmGrund(t.date, 0, kurs.dauer, { aktiv: !w.erholung && !w.taper }), dauer: kurs.dauer, quelle: "vorschlag" }, opt.ctxE || {}) : null;
        if (s) { delete s.uid; t.einheiten[ki] = s; hinweise.push(`Schwimmkurs am ${wtK(t.date)} fällt aus (nur ${V77.ARTEN[a.art].titel} eingestellt), dafür «${s.titel}» an einem anderen Tag (${V77.VERSIONS.verfuegbar})`); }
      }
      const renn = a.auto ? rennAB : rennT;                                         // aus der Verfügbarkeit: eine Woche mit nur C-Rennen ist sonst eine normale Woche
      t.einheiten.unshift(u); t.ruhetag = false;
      if (renn) { hinweise.push(`${V77.ARTEN[a.art].titel} am ${wtK(t.date)} in einer Rennwoche: eingetragen, sonst nichts geändert – bitte selbst prüfen (${V77.VERSIONS.aktivitaet})`); info.push({ date: t.date, art: a.art, min: a.min, zone: a.zone, renn: true }); continue; }
      const r = ersetzen(tage, t.date, a, opt.ctxE);
      const txt = `${a.auto ? "Aus deiner Verfügbarkeit: " : ""}${V77.ersatzText(a, r)}`;
      hinweise.push(txt);
      // Tests werden nie verschoben: am selben Tag oder am Tag danach nur melden (wie beim Krafttraining)
      const i = tage.indexOf(t), test = (x) => x && (x.einheiten || []).filter((e) => e.art === "test" || e.test).map((e) => e.titel);
      const T0 = test(t), T1 = test(tage[i + 1]);
      if (T0 && T0.length) hinweise.push(`${V77.ARTEN[a.art].titel} am ${wtK(t.date)}: am selben Tag ${T0.join(", ")} – Test im Testkalender verschieben oder die Aktivität an einen anderen Tag (${V77.VERSIONS.aktivitaet})`);
      else if (T1 && T1.length && (a.min >= V77.LANG || V66.DRAUSSEN_HART[a.zone])) hinweise.push(`${V77.ARTEN[a.art].titel} am ${wtK(t.date)}: am Tag danach ${T1.join(", ")} – müde gemessen gibt falsche Werte, Test verschieben (${V77.VERSIONS.aktivitaet})`);
      if (V66.DRAUSSEN_HART[a.zone] && (w.erholung || w.taper)) hinweise.push(`${V77.ARTEN[a.art].titel} am ${wtK(t.date)}: hart in einer ${w.erholung ? "Erholungswoche" : "Taperwoche"} – besser Z1 oder Z2 (${V77.VERSIONS.trail})`);
      info.push(Object.assign({ date: t.date, art: a.art, min: a.min, zone: a.zone, text: txt }, a.auto ? { auto: true } : {}, r));
    }
    return Object.assign({}, w, { tage, draussen: info, hinweise });
  };
  /* ---------------- Training aus der Verfügbarkeit (verfuegbarkeit-draussen-2.0, Silas 22.12.2026) ----------------
     Deine Zeit ist die Dauer («wenn ich eine Skitour auswähle, die 3 h geht, dann ist es automatisch 3 h Grundlage»), immer Grundlage nach Puls. Tempo, Schwelle und VO2max
     (V77.stufen, V66.DRAUSSEN_HART) wählst du von Hand in der Einheit. */
  const r15 = (x) => Math.floor(x / 15) * 15;
  /** Dauer beim Antippen: die übliche (ARTEN.std), höchstens die Zeit des Tages, mindestens 1 h; danach stellst du sie am Regler ein. */
  V77.dauerStart = (art, zeit) => Math.max(V77.MIN, zeit == null ? V77.ARTEN[art].std : Math.min(V77.ARTEN[art].std, r15(zeit)));
  /** Satz unter der Auswahl: Aktivität, Dauer, Grundlage. arten = Auswahl, min = Zeit des Tages (null = offen). */
  V77.verfHinweis = function (arten, min) {
    const art = V77.verfArt(arten, min); if (!art) return "";
    return `${V77.ARTEN[art].titel}, ${V77.dauerText(V77.verfDauer(art, min))} Grundlage. Der Regler ist deine Dauer, der Rest der Woche passt sich an.${V77.sendbar(art) ? " Intervalle wählst du danach in der Einheit mit «Ändern»." : ""}`;
  };
  V77.verfDauer = (art, min) => (min == null ? V77.ARTEN[art].std : Math.max(V77.MIN, Math.min(V77.MAX, r15(min))));
  /** Welche Aktivität gilt? Eine Auswahl; ältere Einträge mit mehreren: ab 2 h 30 die Skitour, sonst die erste andere. */
  V77.verfArt = function (arten, min) {
    const L = (arten || []).filter((x) => V77.ARTEN[x]); if (L.length < 2) return L[0] || null;
    return L.includes("skitour") && (min == null || min >= 150) ? "skitour" : L.find((x) => x !== "skitour") || L[0];
  };
  /** «Entfernen» je Tag: Datum → Zeitpunkt (neueste Fassung ist «entfernt»). Eine Aktivität aus der Verfügbarkeit kommt danach erst mit einer neueren Einstellung wieder. */
  V77.entfernte = function (gespeichert, inbox) {
    const M = new Map(), out = new Map();
    for (const e of [].concat(gespeichert || [], inbox || [])) { if (V77.pruefen(e)) continue; const alt = M.get(e.id); if (!alt || String(e.geaendert) >= String(alt.geaendert)) M.set(e.id, e); }
    for (const e of M.values()) if (e.entfernt) out.set(e.date, String(e.geaendert));
    return out;
  };
  /**
   * Aktivitäten für Tage, an denen laut Verfügbarkeit nur draussen trainiert wird (v.draussen). w = unverteilte Woche (V64.woche), verf(Datum), akts = V77.liste (von dir geplant – geht vor),
   * opt = { weg: V77.entfernte(…), statt: Set der Tage, deren Aktivität die lange Einheit ihrer Sportart übernimmt (aus V77.varianten) }. → { akts (Map mit allen), auto [Einträge], hinweise }
   * Von Hand gesetzte Tage gelten genau so, auch in Erholungs- und Rennwochen (mit Hinweis); aus der Standardwoche in Erholung und Taper höchstens 2 h, in der Rennwoche und direkt neben einem Rennen nichts.
   */
  V77.ERHOLUNG_MAX = 120;
  V77.ausVerfuegbarkeit = function (w, verf, akts, opt) {
    opt = opt || {};
    const alle = new Map(akts || []), auto = [], hinweise = [], v0 = V77.VERSIONS.verfuegbar;
    if (!w || !Array.isArray(w.tage)) return { akts: alle, auto, hinweise };
    const T = w.tage, rennAB = T.some((t) => t.rennen && t.rennen.prio !== "C");
    if (typeof verf === "function") T.forEach((t, i) => {
      const v = verf(t.date), L = V66.vfDraussen(v); if (!L || alle.has(t.date) || t.rennen) return;
      const weg = opt.weg && opt.weg.get(t.date); if (weg && weg >= String(v.am || "")) return;
      const art = V77.verfArt(L, v.min), hand = v.quelle === "tag", was = `${V77.ARTEN[art].titel} am ${wtK(t.date)}`, nah = !!t.vorRennen || [i - 1, i + 1].some((j) => T[j] && T[j].rennen);
      let min = V77.verfDauer(art, v.min);
      if (rennAB || nah) {
        const wo = rennAB ? "in der Rennwoche" : "direkt neben dem Rennen";
        if (!hand) { hinweise.push(`${was}: ${wo} plant die Seite nichts draussen (${v0})`); return; }
        hinweise.push(`${was} steht ${wo}: von dir gesetzt, bitte selbst prüfen (${v0})`);
      } else if (w.erholung || w.taper) {
        const wo = w.erholung ? "Erholungswoche" : "Taperwoche";
        if (!hand && min > V77.ERHOLUNG_MAX) { min = V77.ERHOLUNG_MAX; hinweise.push(`${was}: in der ${wo} ${V77.dauerText(min)} statt ${V77.dauerText(V77.verfDauer(art, v.min))} (${v0})`); }
        else if (min > V77.ERHOLUNG_MAX) hinweise.push(`${was} (${V77.dauerText(min)}) ist lang für eine ${wo}: ganz locker bleiben (${v0})`);
      }
      const e = Object.assign(V77.eintrag(t.date, { art, min, zone: "z2" }, v.am || "2000-01-01T00:00:00.000Z"), { auto: true });
      if (V77.pruefen(e)) return;
      alle.set(t.date, e); auto.push(e);
    });
    if (opt.locker) for (const d of opt.locker) if (alle.has(d)) alle.set(d, Object.assign({}, alle.get(d), { statt: "locker" }));
    if (opt.statt) for (const d of opt.statt) if (alle.has(d)) alle.set(d, Object.assign({}, alle.get(d), { statt: "lang" }));
    return { akts: alle, auto, hinweise };
  };
  /** lang-am-tag-1.0: der lange Lauf der (unverteilten) Woche höchstens min Minuten, damit er an einen kürzeren Tag passt und der Tag mit viel Zeit der langen Ausfahrt gehört.
   *  Nur wenn mindestens 55 % und 45 min bleiben (eigene Festlegung); sonst unverändert. */
  V77.LAUF_KURZ = { anteil: 0.55, min: 45 };
  const kurzOk = (d, min) => isNum(min) && min < d && min >= V77.LAUF_KURZ.min && min >= V77.LAUF_KURZ.anteil * d, langerLauf = (e) => e.sport === "lauf" && e.art === "lang" && !e.test && !e.gesperrt && e.quelle !== "eigen" && e.quelle !== "bibliothek";
  V77.laufKuerzen = function (w, min, ctxE) {
    const m = isNum(min) ? r5(min) : null, H = [];
    const tage = w.tage.map((t) => Object.assign({}, t, { einheiten: (t.einheiten || []).map((e) => {
      const neu = langerLauf(e) && kurzOk(e.dauer, m) ? V66.einheit({ vorlage: e.id, dauer: m, quelle: "vorschlag" }, ctxE || {}) : null; if (!neu) return e;
      if (e.drinnen && !neu.drinnen) neu.drinnen = e.drinnen; delete neu.uid;
      H.push(`${e.titel}: ${V77.dauerText(neu.dauer)} statt ${V77.dauerText(e.dauer)}, so passt er an einen kürzeren Tag und die lange Ausfahrt bekommt den Tag mit viel Zeit (${V77.VERSIONS.langTag})`);
      return neu; }) }));
    return H.length ? Object.assign({}, w, { tage, hinweise: (w.hinweise || []).concat(H) }) : w;
  };
  const istHart = (e) => hart(e) || !!e.hart_draussen, land = (e) => e.sport === "rad" || e.sport === "lauf" || e.art === "draussen", alleE = (w) => (w && w.tage ? w.tage : []).flatMap((t) => t.einheiten || []);
  /* lang-am-tag-1.0: als lange Rad-Einheit zählen Skitour und Wandern drei Viertel ihrer Dauer, Langlauf die Hälfte (Ausdauer ja, aber nicht auf dem Rad; eigene Festlegung); als langer Lauf nur ein Traillauf */
  V77.LANG_ANTEIL = { skitour: 0.75, wandern: 0.75, langlauf: 0.5 };
  const langMin = (w, sp) => Math.max(0, ...alleE(w).map((e) => (e.sport === sp && (e.art === "lang" || e.art === "locker") ? e.dauer || 0
    : e.art === "draussen" && !e.hart_draussen && V77.ARTEN[e.draussen] ? (e.dauer || 0) * (sp === "lauf" ? (e.draussen === "trail" ? 1 : 0) : V77.LANG_ANTEIL[e.draussen] || 0) : 0)));
  const summe = (w) => alleE(w).reduce((a, e) => a + (land(e) || e.sport === "schwimm" ? e.dauer || 0 : 0), 0);
  /** Wie viel verliert die verteilte Woche wv gegenüber dem Vorschlag w0? Harte Einheit an Land 100, im Wasser 40, die lange Einheit je Stunde 20, fehlende Stunde 12, zwei harte Tage hintereinander 50, lange Ausfahrt und langer Lauf am selben Tag 20, Tag mit viel Zeit halb leer bis 15. */
  /** lange-tage-1.0: der Tag mit der meisten Zeit (ab 3 h, Rad möglich) steht halb leer – ab 90 min freier Zeit, höchstens 15 Punkte. zeiten wie bei V77.varianten. */
  V77.ungenutzt = function (wv, zeiten) {
    const z = (zeiten || []).filter((x) => x && isNum(x.min) && x.rad && x.min >= 180).sort((x, y) => y.min - x.min)[0], t = z && wv && wv.tage ? wv.tage.find((x) => x.date === z.date) : null;
    const ganzLeer = !!t && !(t.einheiten || []).length && wv.tage.filter((x) => !(x.einheiten || []).length).length >= 2 ? 30 : 0;      // touren-woche-1.0: der Tag mit der meisten Zeit ganz leer, obwohl die Woche schon einen freien Tag hat
    return t ? ganzLeer + Math.max(0, Math.min(240, z.min - (t.einheiten || []).reduce((n, e) => n + (e.dauer || 0), 0)) - 90) / 10 : 0;
  };
  V77.verlust = function (w0, wv, zeiten) {
    if (!w0 || !wv) return 0;
    const n = (w, f) => alleE(w).filter((e) => istHart(e) && f(e)).length, v = wv.verteilung || {};
    return 100 * Math.max(0, n(w0, land) - n(wv, land)) + 40 * Math.max(0, n(w0, (e) => !land(e)) - n(wv, (e) => !land(e))) + ["rad", "lauf"].reduce((a, sp) => a + Math.max(0, langMin(w0, sp) - langMin(wv, sp)) / 3, 0)
      + Math.max(0, summe(w0) - summe(wv)) / 5 + 50 * ((v.zweiHart || []).length) + V77.ungenutzt(wv, zeiten)
      + 20 * (wv.tage || []).filter((t) => (t.einheiten || []).filter((e) => e.art === "lang" && (e.sport === "rad" || e.sport === "lauf")).length >= 2).length + V77.tourUmfeld(wv) + V77.langTagFehlt(w0, wv, zeiten);
  };
  /** touren-woche-1.0: hat ein Tag klar am meisten Zeit (ab 3 h und mindestens 1 h mehr als jeder andere, Rad möglich), gehört ihm eine lange Einheit (Ausfahrt ab 2 h oder langer Lauf); steht dort nur Kurzes, 25. Nur in Wochen mit einer Tour. */
  V77.langTagFehlt = function (w0, wv, zeiten) {
    const Z = (zeiten || []).filter((x) => x && isNum(x.min) && x.rad).sort((x, y) => y.min - x.min), z = Z[0];
    if (!alleE(wv).some((e) => e.art === "draussen")) return 0;
    if (!z || z.min < 180 || (Z[1] && z.min - Z[1].min < 60) || !alleE(w0).some((e) => e.sport === "rad" && e.art === "lang")) return 0;
    const W = (wv && wv.tage) || [], i = W.findIndex((x) => x.date === z.date), t = W[i];
    if ([i - 1, i + 1].some((k) => W[k] && (W[k].einheiten || []).some((e) => e.art === "draussen" && e.dauer >= V77.TOUR_GROSS))) return 0;      // neben einer grossen Tour lieber locker
    return t && (t.einheiten || []).some((e) => e.sport === "rad" && (e.art === "lang" || e.dauer >= 120) || (e.sport === "lauf" && e.art === "lang")) ? 0 : 25;
  };
  /** touren-woche-1.0 (V9.99.144, Szenarien 23.12.2026): zwei harte Einheiten an Land am selben Tag 60; eine lange Einheit (Rad ab 2:30, Laufen ab 75 min) direkt vor oder nach einer Tour ab 5 h 25 – nach so einer Tour
   *  sollen die Beine Pause haben, davor sollen sie frisch sein; eine lange Einheit zwischen zwei harten Tagen 15, der lange Lauf direkt neben einem harten Lauf 10. */
  V77.TOUR_GROSS = 300;
  V77.tourUmfeld = function (wv) {
    const T = (wv && wv.tage) || [], E = (i) => (T[i] && T[i].einheiten) || [], lang = (i) => E(i).some((e) => (e.sport === "rad" && e.art !== "draussen" && e.dauer >= 150) || (e.sport === "lauf" && e.art === "lang" && e.dauer >= 75));
    const hartT = (i) => E(i).some((e) => istHart(e) && land(e));
    let n = 0;
    T.forEach((t, i) => {
      if (E(i).filter((e) => istHart(e) && land(e)).length >= 2) n += 60;
      if (lang(i) && hartT(i - 1) && hartT(i + 1)) n += 15;
      if (E(i).some((e) => e.sport === "lauf" && e.art === "lang") && [i - 1, i + 1].some((k) => E(k).some((e) => e.sport === "lauf" && e.art !== "draussen" && istHart(e)))) n += 10;
      if (E(i).some((e) => e.art === "draussen" && e.dauer >= V77.TOUR_GROSS)) n += 25 * [i - 1, i + 1].filter(lang).length;
    });
    return n;
  };
  /**
   * touren-woche-1.0, freier-tag-1.0: letzter Schritt einer Woche mit Touren, nach dem Verteilen und vor «Zeit als Ziel» – im Vorschlag (js/v64-ui.js) und beim Umplanen einer gespeicherten Woche (ctx.nachTouren) derselbe Code.
   * w0 = Vorschlag vor den Touren, wv = verteilte Woche { tage, hinweise }, zeiten = [{ date, min }]. Nur Einheiten des Vorschlags an offenen Tagen; Eigenes, Gesperrtes, Tests, Kurs, Kraft und feste Tage bleiben. In dieser Folge:
   *  1. zwei harte Einheiten an Land am selben Tag (das Verteilen fand keinen anderen): der Lauf wird locker, sonst die zweite;
   *  2. zwei Läufe am Tag, von denen einer lang ist, und die Touren bringen die Woche ohnehin über den Vorschlag: der lockere entfällt;
   *  3. eine lange Einheit direkt neben einer Tour ab 5 h wird zur Grundlage (Rad 90, Laufen 60 min) – die Tour ist die lange Einheit der Woche;
   *  4. gehört dein freier Tag einer Tour, wird ein anderer frei: der mit einer einzigen lockeren Einheit, am liebsten direkt nach der Tour. Schwimmen zieht auf einen Tag mit Platz um, Lockeres an Land entfällt (die Tour ersetzt es).
   * → Woche (neu) oder wv
   */
  V77.TOUR_NEBEN = { rad: 90, lauf: 60 };
  V77.nachTouren = function (w0, wv, zeiten, ctxE) {
    if (!w0 || !Array.isArray(w0.tage) || !wv || !Array.isArray(wv.tage) || wv.tage.some((t) => t.rennen)) return wv;
    const H = [], zeit = new Map((zeiten || []).map((z) => [z.date, z.min])), dauer = (t) => t.einheiten.reduce((n, x) => n + (x.dauer || 0), 0);
    const beweglich = (e) => !e.gesperrt && !e.test && e.art !== "test" && e.art !== "kurs" && e.id !== "schwimm_kurs" && e.art !== "draussen" && !(e.spec && e.spec.quelle && e.spec.quelle !== "vorschlag") && e.quelle !== "eigen" && e.quelle !== "bibliothek" && !e.kraft_plan && !e.aktivitaet && e.art !== "koppel";
    const offen = (t) => !t.fest && !t.gesperrt, T = wv.tage.map((t) => Object.assign({}, t, { einheiten: (t.einheiten || []).slice() })), mitKoppel = (t) => t.einheiten.some((x) => x.art === "koppel");
    const locker = (e, m) => { const B = V66.bereich(LOCKER_ID[e.sport]), n = B ? V66.einheit({ vorlage: LOCKER_ID[e.sport], dauer: Math.max(B.min, r5(m)), quelle: "vorschlag" }, ctxE || {}) : null; if (n) { if (e.drinnen && !n.drinnen) n.drinnen = e.drinnen; delete n.uid; delete n.spec; delete n.quelle; } return n; };
    const ersetze = (t, e, n) => { const i = t.einheiten.indexOf(e); if (n) t.einheiten.splice(i, 1, n); else t.einheiten.splice(i, 1); };
    // 1. nie zwei harte an Land am selben Tag
    for (const t of T) {
      const L = t.einheiten.filter((e) => istHart(e) && land(e)); if (!offen(t) || L.length < 2) continue;
      const e = L.find((x) => x.sport === "lauf" && beweglich(x)) || L.filter(beweglich).pop(), n = e ? locker(e, e.dauer) : null; if (!n) continue;
      ersetze(t, e, n); H.push(`${wtK(t.date)}: «${n.titel}» statt «${e.titel}» – neben den Touren blieb kein Tag für beide harten Einheiten (${V77.VERSIONS.touren})`);
    }
    // 2. nicht zwei Läufe am Tag, wenn die Touren schon genug Stunden bringen
    if (summe({ tage: T }) > summe(w0) + 30) for (const t of T) {
      const R = t.einheiten.filter((e) => e.sport === "lauf" && e.art !== "draussen" && beweglich(e)), x = offen(t) && R.length >= 2 ? R.find((e) => e.art === "locker") : null; if (!x) continue;
      ersetze(t, x, null); H.push(`${wtK(t.date)}: «${x.titel}» entfällt neben dem anderen Lauf – die Touren bringen schon genug Stunden (${V77.VERSIONS.touren})`);
    }
    // 3. neben einer grossen Tour nichts Langes
    const gross = (i) => !!T[i] && T[i].einheiten.some((e) => e.art === "draussen" && e.dauer >= V77.TOUR_GROSS);
    T.forEach((t, i) => {
      if (!offen(t) || !(gross(i - 1) || gross(i + 1)) || mitKoppel(t)) return;
      for (const e of t.einheiten.slice()) {
        const m = V77.TOUR_NEBEN[e.sport]; if (!m || e.art !== "lang" || e.dauer <= m || !beweglich(e)) continue;
        const n = locker(e, m); if (!n) continue;
        ersetze(t, e, n); for (const x of t.einheiten.filter((y) => y !== n && y.sport === e.sport && y.art === "locker" && beweglich(y))) ersetze(t, x, null);
        H.push(`${wtK(t.date)}: «${n.titel}» ${V77.dauerText(n.dauer)} statt «${e.titel}» ${V77.dauerText(e.dauer)} – direkt neben der grossen Tour, sie ist die lange Einheit der Woche (${V77.VERSIONS.touren})`);
      }
    });
    // 4. der freie Tag
    const leer = (t) => !(t.einheiten || []).some((e) => e.art !== "mobility"), tour = T.length === 7 ? T.findIndex((t) => { const v = w0.tage.find((x) => x.date === t.date); return !!v && leer(v) && t.einheiten.some((e) => e.art === "draussen"); }) : -1;
    if (tour >= 0 && !T.some(leer)) {
      const schwimmt = (i) => !!T[i] && T[i].einheiten.some((x) => x.sport === "schwimm");
      const K = T.map((t, i) => ({ t, i, e: t.einheiten[0] })).filter((x) => x.i !== tour && offen(x.t) && x.t.einheiten.length === 1 && beweglich(x.e) && x.e.art !== "lang" && (x.e.sport === "schwimm" || (["rad", "lauf"].includes(x.e.sport) && !istHart(x.e))))
        .sort((a, b) => (b.i === tour + 1) - (a.i === tour + 1) || a.e.dauer - b.e.dauer);
      for (const { t: von, i: vi, e } of K) {
        let platz = null;
        if (e.sport === "schwimm") {
          platz = T.find((t, i) => { if (t === von || !offen(t) || t.einheiten.length !== 1 || schwimmt(i) || t.einheiten[0].art === "draussen" || t.einheiten[0].test || !zeit.has(t.date) || zeit.get(t.date) - dauer(t) < e.dauer) return false;
            const S = (k) => k === i || (k !== vi && schwimmt(k)); let n = 1; for (let k = i - 1; S(k); k--) n++; for (let k = i + 1; S(k); k++) n++; return n < 3; }) || null;      // schwimmkette-1.0
          if (!platz && istHart(e)) continue;
        }
        ersetze(von, e, null); von.ruhetag = true; if (platz) platz.einheiten.push(e);
        H.push(`${wtK(von.date)} frei: dein freier Tag gehört der Tour am ${wtK(T[tour].date)}. «${e.titel}» ${platz ? `ist am ${wtK(platz.date)}` : "entfällt"} (${V77.VERSIONS.freierTag})`);
        break;
      }
    }
    return H.length ? Object.assign({}, wv, { tage: T, hinweise: (wv.hinweise || []).concat(H), touren: H }) : wv;
  };
  /** Lohnt sich die Suche nach Auswegen auch ohne Aktivität draussen? Wenn die lange Ausfahrt beim Verteilen kürzer wurde oder wegfiel oder der Tag mit der meisten Zeit halb leer steht. */
  V77.langFehlt = (w0, wv, zeiten) => langMin(wv, "rad") < langMin(w0, "rad") - 15 || V77.ungenutzt(wv, zeiten) > 0;
  /** Einheiten an Land zweier Tage tauschen (nur vor dem Verteilen): { a, b } = Daten. */
  V77.tauschen = function (w, x) {
    const fest = (e) => !(e.sport === "rad" || e.sport === "lauf") || e.test || e.art === "test" || e.aktivitaet, A = w.tage.find((t) => t.date === x.a), B = w.tage.find((t) => t.date === x.b); if (!A || !B) return w;
    const neu = (t, von) => { const L = t.einheiten.filter(fest).concat(von.einheiten.filter((e) => !fest(e))); return Object.assign({}, t, { einheiten: L, ruhetag: !L.length }); };
    return Object.assign({}, w, { tage: w.tage.map((t) => (t === A ? neu(A, B) : t === B ? neu(B, A) : t)) });
  };
  /**
   * «Die Woche soll trotzdem aufgehen» (Silas 22.12.2026): Wege, wie die Tage draussen weniger kosten – zum Durchrechnen mit dem echten Planer, der beste gilt (js/v64-ui.js). Deine Dauer bleibt immer.
   * statt: Langlauf oder Traillauf übernimmt die lange Einheit seiner Sportart (statt der lockeren), so wird deren Tag frei; tausch: zwei Tage an Land tauschen vorher ihre Einheiten, damit die harte weit
   * genug von einer langen Aktivität weg liegt. akts = Aktivitäten dieser Woche (aus der Verfügbarkeit und von Hand). → [opt]
   */
  V77.varianten = function (w0, wv, akts, opt, zeiten) {
    const out = [], o = opt || {}, T = w0.tage, Zt = (zeiten || []).filter((z) => z && isNum(z.min)), L = (akts || []).filter((a) => a && T.some((t) => t.date === a.date));
    const harte = (w) => alleE(w).filter((e) => (e.sport === "rad" || e.sport === "lauf") && istHart(e)).length;
    const kuerzer = (lauf) => [...new Set(Zt.filter((z) => z.lauf).map((z) => r5(z.min)))].filter((x) => kurzOk(lauf, x)).sort((x, y) => y - x).slice(0, 2);
    for (const a of L) {
      if (V66.DRAUSSEN_HART[a.zone]) continue;                                        // ein harter Traillauf steht für die harte, nie für die lange Einheit
      const A = V77.ARTEN[a.art], lang = Math.max(0, ...alleE(w0).filter((e) => e.sport === (A.dann || A.ersetzt) && e.art === "lang").map((e) => e.dauer || 0));
      if ((a.min < V77.LANG || A.dann) && !(o.statt && o.statt.has(a.date)) && lang && a.min >= 0.6 * lang) out.push(Object.assign({}, o, { statt: new Set([...(o.statt || []), a.date]) }));
    }
    // lang-am-tag-1.0 (Silas 22.12.2026: «warum haut mir die Seite am Donnerstag, wenn ich schon Zeit habe, keine lange Einheit rein?»): eine Aktivität ab 2 h kann statt der langen Ausfahrt die lockeren
    // Rad-Stunden ersetzen; dazu der lange Lauf so kurz, dass er an einen Tag mit weniger Zeit passt, und die lange Ausfahrt vorab auf den Tag mit der meisten Zeit (langAuf). zeiten = [{ date, min, lauf, rad }]: Tage ohne Aktivität mit deiner Zeit
    // und ob Laufen bzw. Rad dort geht. Ob es sich lohnt, entscheidet der Verlust.
    for (const a of L) {
      const anteil = V77.LANG_ANTEIL[a.art], schon = !!V77.ARTEN[a.art].dann || !!(o.locker && o.locker.has(a.date));      // Langlauf nimmt ohnehin zuerst lockere Einheiten
      if (V66.DRAUSSEN_HART[a.zone] || a.min < V77.LANG || !anteil || (o.statt && o.statt.has(a.date))) continue;
      if (!alleE(w0).some((e) => e.sport === "rad" && e.art === "lang" && e.dauer > a.min * anteil)) continue;
      const v = schon ? o : Object.assign({}, o, { locker: new Set([...(o.locker || []), a.date]) }), lauf = Math.max(0, ...alleE(w0).filter(langerLauf).map((e) => e.dauer || 0));
      if (!schon) out.push(v);
      if (!o.laufKurz) for (const m of kuerzer(lauf)) out.push(Object.assign({}, v, { laufKurz: m }));
    }
    if (!L.length && !o.laufKurz) for (const m of kuerzer(Math.max(0, ...alleE(w0).filter(langerLauf).map((e) => e.dauer || 0)))) out.push(Object.assign({}, o, { laufKurz: m }));      // lange-tage-1.0: auch ohne Aktivität
    if (!o.langAuf) {
      const von = T.find((t) => !t.rennen && (t.einheiten || []).some((e) => e.sport === "rad" && e.art === "lang" && !e.test)), z = Zt.filter((x) => x.rad).sort((x, y) => y.min - x.min)[0], hier = von && Zt.find((x) => x.date === von.date);
      if (von && z && z.date !== von.date && z.min >= 120 && (!hier || !hier.rad || hier.min < z.min)) {
        const la = { langAuf: { a: von.date, b: z.date } }; out.push(Object.assign({}, o, la));
        if (!o.laufKurz && L.length) for (const m of kuerzer(Math.max(0, ...alleE(w0).filter(langerLauf).map((e) => e.dauer || 0)))) out.push(Object.assign({}, o, la, { laufKurz: m }));      // touren-woche-1.0: beides zusammen, einzeln hilft es oft nicht
      }
    }
    // langer Lauf vorab auf den Tag mit der zweitmeisten Zeit, wenn er sonst mit der langen Ausfahrt am selben Tag landet
    // touren-woche-1.0: oder wenn neben Touren zwei harte Tage aufeinander folgen, zwei harte am selben Tag stehen, die lange Ausfahrt fehlt oder eine lange Einheit direkt neben einer grossen Tour steht
    const eng = L.length > 0 && !!wv && (((wv.verteilung || {}).zweiHart || []).length > 0 || V77.tourUmfeld(wv) > 0 || V77.langFehlt(w0, wv, Zt));
    const hartAm = (ds) => (T.some((t) => t.date === ds && (t.einheiten || []).some((e) => (e.sport === "rad" || e.sport === "lauf") && istHart(e))) ? 1 : 0);      // zuerst Tage ohne harte Einheit
    if (!o.laufAuf && wv && (eng || (wv.tage || []).some((t) => (t.einheiten || []).filter((e) => e.art === "lang" && (e.sport === "rad" || e.sport === "lauf")).length >= 2))) {
      const von = T.find((t) => !t.rennen && (t.einheiten || []).some(langerLauf)), d = von ? Math.max(...von.einheiten.filter(langerLauf).map((e) => e.dauer || 0)) : 0;
      for (const z of Zt.filter((x) => von && x.lauf && x.date !== von.date && x.min >= d).sort((x, y) => (eng ? hartAm(x.date) - hartAm(y.date) : 0) || y.min - x.min).slice(0, 3)) out.push(Object.assign({}, o, { laufAuf: { a: von.date, b: z.date } }));
    }
    if (!o.tausch && harte(wv) < harte(w0)) {
      const da = L.map((a) => T.findIndex((t) => t.date === a.date)), nah = (i) => da.some((k) => Math.abs(k - i) <= 1), hL = (i) => T[i] && (T[i].einheiten || []).some((e) => (e.sport === "rad" || e.sport === "lauf") && istHart(e));
      T.forEach((t, i) => { if (!hL(i) || !nah(i)) return; T.forEach((u, j) => { if (j === i || nah(j) || hL(j) || t.rennen || u.rennen) return; if ([j - 1, j + 1].some((k) => k !== i && hL(k))) return; out.push(Object.assign({}, o, { tausch: { a: t.date, b: u.date } })); }); });
    }
    return out.slice(0, 12);
  };
  /** Ersatz für eine gespeicherte Woche (Mein Plan, Listen mit Specs): gleiche Regeln auf die Einheiten des Vorschlags ab heute.
   *  E = Eintrag aus V66 (montag, tage{datum: {einheiten: [spec]}}), heute, ctxE. Verändert E. → Ergebnis wie ersetzen, plus Text. */
  V77.ersetzenGespeichert = function (E, a, heute, ctxE, schon, schonHart) {
    const tage = Object.keys(E.tage || {}).sort().filter((d) => d >= heute && E.tage[d] && !E.tage[d].gesperrt && Array.isArray(E.tage[d].einheiten)).map((d) => ({
      date: d, einheiten: E.tage[d].einheiten.map((s) => { if (s.quelle !== "vorschlag" || s.gesperrt) return { spec: s, fest: true }; const e = V66.einheit(s, ctxE || {}); return e ? Object.assign(e, { spec: s }) : { spec: s, fest: true }; }) }));
    // feste Specs als Platzhalter (nie geändert): Sportart leer
    for (const t of tage) t.einheiten = t.einheiten.map((x) => (x.fest ? Object.assign({ sport: null, art: "fest", dauer: x.spec.dauer }, x) : x));
    const r = ersetzen(tage, a.date, a, ctxE, schon, schonHart);                     // schon = Minuten, die die bisherige Fassung in dieser Woche schon ersetzt hat
    for (const t of tage) E.tage[t.date].einheiten = t.einheiten.map((x, i) => (x.fest ? x.spec : x.spec && x.dauer === x.spec.dauer && x.id === x.spec.vorlage ? x.spec
      : Object.assign({ uid: (x.spec && x.spec.uid) || `v-${t.date}-a${i}`, vorlage: x.id, dauer: x.dauer, quelle: "vorschlag" }, x.drinnen ? { drinnen: true } : {})));
    return Object.assign(r, { text: V77.ersatzText(a, r) });
  };

  /* ---------------- TL ≈ aus den eigenen Aktivitäten ---------------- */
  /** Last pro Stunde je Art: Median der eigenen Aktivitäten (ab 1 h, letzte zwei Jahre bis heute, mindestens drei). model = config.load_model. */
  V77.tlProStunde = function (acts, model, heute) {
    const bis = heute || new Date().toISOString().slice(0, 10), von = add(bis, -730), out = {};
    const tl = (a) => (model && /^last-2/.test(model) && isNum(a.tl2) ? a.tl2 : isNum(a.tss) ? a.tss : null);
    for (const [k, A] of Object.entries(V77.ARTEN)) {
      const W = (acts || []).filter((a) => a && a.date >= von && a.date <= bis && A.akt(a) && isNum(a.dur) && a.dur >= 3600 && isNum(tl(a)) && tl(a) > 0).map((a) => tl(a) / (a.dur / 3600)).sort((x, y) => x - y);
      if (W.length >= 3) out[k] = Math.round((W.length % 2 ? W[(W.length - 1) / 2] : (W[W.length / 2 - 1] + W[W.length / 2]) / 2) * 10) / 10;
    }
    return out;
  };

  /* ---------------- Zonen nach Puls prüfen (zonenpruefung-hf-1.0) ---------------- */
  const sigma = (la) => Math.max(0.15, 0.075 * la);
  const zoneVon = (L, hr) => {
    if (!Array.isArray(L) || !isNum(hr)) return null;
    for (const z of L) if (z && isNum(z.von) && isNum(z.bis) && hr >= z.von && hr < z.bis) return z.z;
    const o = L.filter((z) => z && isNum(z.von)).sort((x, y) => y.von - x.von)[0];
    return o && hr >= o.von ? o.z : null;
  };
  /** Messungen (D.lactate, Kurzchecks mit fenster_s) mit Urteil und Fazit der letzten acht Wochen. skalen = TR.zonen(D.zonen).skalen. */
  V77.zonenPruefung = function (lactate, skalen, heute) {
    const S = skalen || {}, L = lactate || [], bis = heute || new Date().toISOString().slice(0, 10);
    const tests = L.filter((x) => x && x.kind === "stufentest" && Array.isArray(x.stages) && x.stages.filter((s) => s && isNum(s.la)).length >= 3)
      .map((x) => { const la = x.stages.filter((s) => s && isNum(s.la)).slice(0, 3).map((s) => s.la); const basis = la.reduce((s, v) => s + v, 0) / la.length;
        return { date: x.date, sport: x.sport === "rad" ? "rad" : "lauf", lt1: Math.round((basis + 0.5) * 100) / 100 }; })
      .sort((a, b) => (a.date < b.date ? -1 : 1));
    const M = L.filter((x) => x && x.kind === "check" && isNum(x.fenster_s) && x.fenster_s >= 600 && isNum(x.hr_avg) && isNum(x.lactate)).map((x) => {
      const sp = x.sport === "rad" ? "rad" : "lauf", zone = zoneVon(sp === "rad" ? S.rad_hf : S.lauf_hf, x.hr_avg);
      const t = tests.filter((y) => y.sport === sp && y.date <= x.date).pop() || null;
      const m = { id: x.id || null, date: x.date, sport: x.sport || sp, hr: x.hr_avg, zone, la: x.lactate, fenster_min: Math.round(x.fenster_s / 60), anstieg: isNum(x.drift) ? x.drift : null,
        lt1: t ? t.lt1 : null, test: t ? t.date : null, urteil: "unklar", grund: null };
      if (isNum(m.anstieg) && m.anstieg > V77.ANSTIEG_MAX) m.grund = `Puls stieg im Fenster um ${m.anstieg} % – noch nicht gleichmässig`;
      else if (!zone) m.grund = "ohne Pulszonen im aktiven Zonenprofil";
      else if (!t) m.grund = "ohne bestätigten Stufentest davor";
      else if (!["Z1", "Z2"].includes(zone)) { m.urteil = "über Z2"; m.grund = "Puls über Z2 – nicht beurteilt"; }
      else {
        const d = m.la - t.lt1, s2 = 2 * Math.sqrt(sigma(m.la) ** 2 + sigma(t.lt1) ** 2);
        if (d < -s2) m.urteil = "passt";
        else if (d > s2) m.urteil = "Z2 zu hoch";
        else m.grund = "Laktat nahe am LT1-Wert – innerhalb des Messfehlers";
      }
      return m;
    }).sort((a, b) => (a.date < b.date ? 1 : -1));
    const ab = add(bis, -7 * V77.WOCHEN), neu = M.filter((m) => m.date >= ab && m.date <= bis);
    const n = (u) => neu.filter((m) => m.urteil === u).length;
    let fazit = null;
    if (n("Z2 zu hoch") >= 3) fazit = { art: "zu hoch", text: `In ${V77.WOCHEN} Wochen ${n("Z2 zu hoch")} Messungen mit Puls in Z1–Z2 und Laktat über dem LT1-Wert: die Puls-Obergrenze von Z2 ist für diese Aktivitäten wohl zu hoch. Mit dem nächsten Stufentest prüfen – die Seite ändert keine Zonen.` };
    else if (n("passt") >= 3 && !n("Z2 zu hoch")) fazit = { art: "bestätigt", text: `In ${V77.WOCHEN} Wochen ${n("passt")} Messungen mit Puls in Z1–Z2 und Laktat unter dem LT1-Wert: Z2 nach Puls passt.` };
    return { v: V77.VERSIONS.zonenpruefung, messungen: M, fazit, zaehler: { passt: n("passt"), zuHoch: n("Z2 zu hoch"), unklar: n("unklar"), ueber: n("über Z2") } };
  };

  return V77;
});
