/* V9.99.113 rennstrategie-1.0 (Wunsch von Silas am 17.12.2026: «wenn ich das Rennen anklicke, steht da eine Verpflegungs- und Pace-Strategie») –
   Rechenlogik ohne DOM, ohne Netz.
   - Triathlon: Zielwerte je Teilstrecke aus deinen Schwellen (LT1 Rad in Watt, LT1 Lauf als Pace, CSS im Schwimmen) mal einem Faktor je Distanzklasse
     (eigene Festlegung, siehe KLASSEN: Langdistanz Rad 0,93 × LT1, Lauf 1,06 × LT1-Pace; Halbdistanz Rad 1,00 × LT1, Lauf 1,02 × LT1-Pace; Olympisch und Sprint als Näherung).
   - Radzeit aus der Leistung nach dem physikalischen Modell (Luftwiderstand, Rollwiderstand, Steigung; CdA, Crr, Luftdichte, Gewicht als Annahmen unten),
     Laufzeit aus der Pace (+ 1 s je Höhenmeter), Schwimmzeit aus der CSS, Wechsel je Klasse. Summe gegen die Zielzeit: passt (mindestens 1 % Reserve),
     knapp (bis 2 % darüber), zu ehrgeizig (mehr als 2 % darüber). Umgekehrt: welche Radleistung die Zielzeit verlangt.
   - Pacing-Regeln je Teilstrecke und Verpflegung (Vortage, Frühstück, Rad, Lauf; die g/h kommen aus verpflegung.js über ctx.verpflegung).
   - Lauf, Rad und Schwimmen als Einzelrennen: Zielpace bzw. Zielleistung gegen die Schwellen; MTB, Trail und Skitour nur Verpflegung (Gelände entscheidet).
   Nichts wird geraten: fehlt ein Wert (Schwelle, CSS, Gewicht, Zielzeit), steht es unter «luecken», und die Teilstrecke bleibt leer. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./zeit.js"));
  else root.RST = factory(root.ZEIT);
})(typeof self !== "undefined" ? self : this, function (ZEIT) {
  "use strict";
  const RST = { VERSIONS: { rennstrategie: "rennstrategie-1.0" } };
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const pos = (x) => isNum(x) && x > 0;
  const r5 = (x) => Math.round(x / 5) * 5;
  const pad = (n) => String(n).padStart(2, "0");
  const komma = (x, n) => (Math.round(x * Math.pow(10, n || 0)) / Math.pow(10, n || 0)).toFixed(n || 0).replace(".", ",");
  /** 4:50 oder 1:16:00 (ab einer Stunde mit Stunden). */
  const zeit = (s) => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return h ? `${h}:${pad(m)}:${pad(x)}` : `${m}:${pad(x)}`; };
  /** Dauer in der Standard-Schreibweise der Seite (js/zeit.js: «1h 18m», «7m 30s»); unter einer Minute «unter 1 min». */
  const hmin = (s) => (Math.abs(s) < 60 ? "unter 1 min" : ZEIT.hms(Math.abs(s)));
  const mmss = (s) => { s = Math.round(s); return `${Math.floor(s / 60)}:${pad(s % 60)}`; };
  RST.zeit = zeit; RST.hmin = hmin;

  /* ---------------- Festlegungen (eigene, keine Messwerte) ---------------- */
  /** Faktoren je Distanzklasse: Rad × LT1-Leistung [tief, Mitte, hoch], Lauf × LT1-Pace [schnell, Mitte, langsam], Schwimmen × CSS, Wechsel in Sekunden.
   *  Lang und Halb folgen der Antwort an Silas vom 17.12.2026; Olympisch und Sprint sind Näherungen (nie am eigenen Rennen geprüft). */
  RST.KLASSEN = {
    lang: { name: "Langdistanz", rad: [0.90, 0.93, 0.95], rad_max_lt2: 0.80, lauf: [1.04, 1.06, 1.08], schwimm: 1.03, t1: 300, t2: 270, hf_rad: 0, hf_lauf: 0 },
    halb: { name: "Halbdistanz", rad: [0.98, 1.00, 1.03], lauf: [1.00, 1.02, 1.04], schwimm: 1.00, t1: 240, t2: 180, hf_rad: 5, hf_lauf: 5 },
    olympisch: { name: "Olympische Distanz", rad: [1.02, 1.05, 1.08], lauf: [0.94, 0.96, 0.98], schwimm: 0.97, t1: 120, t2: 90, hf_rad: 8, hf_lauf: 8, naeherung: true },
    sprint: { name: "Sprintdistanz", rad: [1.05, 1.08, 1.12], lauf: [0.90, 0.93, 0.96], schwimm: 0.95, t1: 90, t2: 60, hf_rad: 10, hf_lauf: 10, naeherung: true }
  };
  /** Physikalisches Modell fürs Rad (Annahmen, in der Anzeige genannt). */
  RST.MODELL = { cda: 0.32, crr: 0.0045, rho: 1.18, rad_kg: 9, ausruestung_kg: 2, eff: 0.977, berg: 0.6, g: 9.81 };
  RST.LAUF_S_JE_HM = 1.0;                       // Mehrzeit durch Höhenmeter beim Laufen (netto nach Abzug bergab)
  RST.VORSICHT = { passt: 0.01, knapp: -0.02 }; // Reserve zur Zielzeit in Anteilen der Zielzeit

  /** Klasse aus den Distanzen: Rad ab 140 km lang, ab 70 km halb, ab 35 km olympisch, sonst sprint; ohne Rad null. */
  RST.klasse = function (r) {
    if (!r) return null;
    if (r.klasse && RST.KLASSEN[r.klasse]) return r.klasse;
    if (!pos(r.rad_km)) return null;
    return r.rad_km >= 140 ? "lang" : r.rad_km >= 70 ? "halb" : r.rad_km >= 35 ? "olympisch" : "sprint";
  };

  /* ---------------- Radphysik ---------------- */
  const steigung = (km, hm) => (pos(km) && pos(hm) ? (RST.MODELL.berg * hm) / (km * 1000) : 0);
  const masse = (kg) => kg + RST.MODELL.rad_kg + RST.MODELL.ausruestung_kg;
  /** Leistung am Pedal (W), die bei Geschwindigkeit v (m/s) gebraucht wird. */
  RST.leistungFuer = function (v, kg, km, hm, o) {
    const M = Object.assign({}, RST.MODELL, o || {}), m = kg + M.rad_kg + M.ausruestung_kg, s = steigung(km, hm) / RST.MODELL.berg * M.berg;
    return (0.5 * M.rho * M.cda * v * v * v + (M.crr * m * M.g + m * M.g * s) * v) / M.eff;
  };
  /** Geschwindigkeit (m/s) bei Pedalleistung P (W): Bisektion, die Kurve ist streng steigend. */
  RST.geschwindigkeit = function (P, kg, km, hm, o) {
    let lo = 0.5, hi = 30;
    for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (RST.leistungFuer(mid, kg, km, hm, o) > P) hi = mid; else lo = mid; }
    return (lo + hi) / 2;
  };
  RST.radZeit = (P, kg, km, hm, o) => (km * 1000) / RST.geschwindigkeit(P, kg, km, hm, o);

  /* ---------------- Hilfen ---------------- */
  const urteilVon = (reserve, ziel) => {
    const a = reserve / ziel;
    return a >= RST.VORSICHT.passt ? "passt" : a >= RST.VORSICHT.knapp ? "knapp" : "zu ehrgeizig";
  };
  /** Verpflegung zu einer Teilstrecke: ctx.verpflegung(einheit) → { R, K } (VP.plan und VP.knapp) oder null. */
  function vpZeile(ctx, e) {
    if (typeof ctx.verpflegung !== "function") return null;
    let x = null; try { x = ctx.verpflegung(e); } catch (err) { x = null; }
    if (!x || !x.R || !x.K) return null;
    const Z = x.R.ziel || {}, K = x.K, zp = (x.R.waehrend && x.R.waehrend.zeitplan) || [];
    const produkte = []; zp.forEach((z) => { const n = String(z.text || "").split(":")[0].trim(); if (n && !produkte.includes(n)) produkte.push(n); });
    return { g_h: isNum(K.g_h) ? K.g_h : null, gramm: isNum(K.gramm) ? K.gramm : null, wann: K.wann ? String(K.wann).replace(/ – nicht in den harten Abschnitten$/, "") : null, text: K.waehrend || null, stufe: Z.stufe || null,
      produkte: produkte.slice(0, 4), zeitplan: zp.slice(0, 3).map((z) => `Minute ${z.min}: ${z.text}`), einnahmen: zp.length, hinweis: K.hinweis || null };
  }
  function trinken(ctx) {
    const t = ["Trinken nach Durst (Richtwert 400–800 ml pro Stunde, bei Hitze mehr), dazu ein Getränk mit Natrium."];
    if (pos(ctx.schweiss_ml_h)) t.push(`Dein Schweissverlust im Training liegt bei etwa ${Math.round(ctx.schweiss_ml_h / 50) * 50} ml pro Stunde (Garmin-Schätzung) – das ist nur ein Anhaltspunkt, kein Trinkplan.`);
    return t;
  }
  function vorher(ctx, klasse, lang) {
    const kg = ctx.kg, L = [], k = (a, b) => (pos(kg) ? ` (bei dir ≈ ${Math.round(a * kg)}–${Math.round(b * kg)} g)` : "");
    if (klasse === "lang" || klasse === "halb") L.push(`1–2 Tage vorher 8–12 g Kohlenhydrate pro kg und Tag${k(8, 12)}, wenig Ballaststoffe – nichts Neues essen.`);
    else L.push(`Am Vortag Kohlenhydrate betonen (6–8 g pro kg${k(6, 8).replace("bei dir ≈ ", "bei dir ≈ ")}), sonst normal essen.`);
    L.push(`Frühstück 2–3 h vor dem Start: 1–2 g Kohlenhydrate pro kg${k(1, 2)}, das gewohnte aus dem Training.`);
    if (lang) L.push("30–60 min vor dem Start ein Gel oder ein Getränk mit etwa 20–30 g Kohlenhydraten.");
    return L;
  }

  /* ---------------- Triathlon ---------------- */
  function triathlon(r, c, out) {
    const kl = RST.klasse(r), F = kl ? RST.KLASSEN[kl] : null;
    out.klasse = kl; out.klasseName = F ? F.name : null;
    if (!F) { out.luecken.push("Radstrecke fehlt: ohne sie kann ich die Distanzklasse nicht bestimmen."); return; }
    if (F.naeherung) out.annahmen.push(`${F.name}: Faktoren sind eine Näherung (an einem eigenen Rennen dieser Länge nie geprüft).`);
    const kg = pos(c.kg) ? c.kg : 75;
    if (!pos(c.kg)) out.luecken.push("Gewicht fehlt: für die Radzeit rechne ich mit 75 kg.");
    const lt1w = pos(c.lt1_w) ? c.lt1_w : null, lt1p = pos(c.lt1_pace) ? c.lt1_pace : null, css = pos(c.css_s) ? c.css_s : null;
    if (!lt1w) out.luecken.push("Rad: LT1 in Watt fehlt (Rad-Stufentest).");
    if (!lt1p) out.luecken.push("Laufen: LT1-Pace fehlt (Lauf-Stufentest).");
    if (!css && !pos(c.neo_s)) out.luecken.push("Schwimmen: CSS fehlt (CSS-Test).");
    const lauf_km = pos(r.lauf_km) ? r.lauf_km : null, schwimm_m = pos(r.schwimm_m) ? r.schwimm_m : null, rad_km = r.rad_km;
    const rad_hm = pos(r.rad_hm) ? r.rad_hm : 0, lauf_hm = pos(r.lauf_hm) ? r.lauf_hm : 0;
    const t = { schwimm: null, rad: null, lauf: null };

    /* Schwimmen */
    const neo = pos(c.neo_s) ? c.neo_s : null;                        // neopren-tempo-1.0: eingegebenes Tempo im Neopren gilt statt CSS × Faktor
    if (neo && schwimm_m) {
      t.schwimm = (schwimm_m / 100) * neo;
      out.schwimm = { pace100_s: neo, pace100: mmss(neo), css_s: css, neopren: true, zeit_s: t.schwimm, strecke_m: schwimm_m };
      if (css && schwimm_m) out.schwimm.ohne_neopren_s = (schwimm_m / 100) * css * F.schwimm;
    } else if (css && schwimm_m) {
      const p100 = css * F.schwimm; t.schwimm = (schwimm_m / 100) * p100;
      out.schwimm = { pace100_s: p100, pace100: mmss(p100), css_s: css, faktor: F.schwimm, zeit_s: t.schwimm, strecke_m: schwimm_m };
    }
    /* Rad */
    if (lt1w) {
      const lt2w = pos(c.lt2_w) ? c.lt2_w : null;
      const deckel = F.rad_max_lt2 && lt2w ? Math.floor((lt2w * F.rad_max_lt2) / 5) * 5 : null;       // rad-regel-1.0: Langdistanz höchstens ca. 80 % der Leistung an LT2 (dieselbe Regel im Training, js/v64.js)
      const kapp = (w) => (deckel != null ? Math.min(w, deckel) : w);
      const P = (f) => kapp(r5(lt1w * f)), mid = kapp(lt1w * F.rad[1]);
      t.rad = RST.radZeit(mid, kg, rad_km, rad_hm);
      const v = (rad_km * 1000) / t.rad * 3.6;
      out.rad = { watt: kapp(P(F.rad[1])), von: P(F.rad[0]) === P(F.rad[2]) && deckel != null ? Math.min(P(F.rad[0]), deckel - 10) : P(F.rad[0]), bis: P(F.rad[2]), lt1_w: lt1w, anteil_lt1: F.rad[1], deckel_w: deckel, deckel_wirkt: deckel != null && r5(lt1w * F.rad[1]) > deckel, kmh: v, zeit_s: t.rad, strecke_km: rad_km, hm: rad_hm,
        hf_deckel: pos(c.lt1_hf_rad) ? Math.round(c.lt1_hf_rad + F.hf_rad) : null,
        anstieg_max_w: P(F.rad[2]) + Math.round(lt1w * 0.05 / 5) * 5 };
      out.rad.zeit_von_s = RST.radZeit(kapp(lt1w * F.rad[2]), kg, rad_km, rad_hm); out.rad.zeit_bis_s = RST.radZeit(kapp(lt1w * F.rad[0]), kg, rad_km, rad_hm);
    }
    /* Laufen */
    if (lt1p && lauf_km) {
      const extra = lauf_hm * RST.LAUF_S_JE_HM, mid = lt1p * F.lauf[1], fast = lt1p * F.lauf[0], slow = lt1p * F.lauf[2];
      t.lauf = lauf_km * mid + extra;
      out.lauf = { pace_s: mid, pace: mmss(mid), von: mmss(fast), bis: mmss(slow), lt1_pace_s: lt1p, anteil_lt1: F.lauf[1], zeit_s: t.lauf, strecke_km: lauf_km, hm: lauf_hm,
        start_pace: mmss(mid + 8), hf_deckel: pos(c.lt1_hf_lauf) ? Math.round(c.lt1_hf_lauf + F.hf_lauf) : null,
        zeit_von_s: lauf_km * fast + extra, zeit_bis_s: lauf_km * slow + extra };
    }
    /* Teile und Summe */
    const T = (art, sport, titel, strecke, ziel, s) => ({ art, sport, titel, strecke, ziel, zeit_s: isNum(s) ? s : null });
    out.teile = [
      T("schwimm", "schwimm", "Schwimmen", schwimm_m ? `${schwimm_m} m` : "", out.schwimm ? `${out.schwimm.pace100}/100 m` : null, t.schwimm),
      T("t1", null, "Wechsel 1", "", "ruhig und sauber", F.t1),
      T("rad", "rad", "Rad", rad_km ? `${komma(rad_km, rad_km % 1 ? 1 : 0)} km${rad_hm ? ` · ↑ ${Math.round(rad_hm)} Hm` : ""}` : "", out.rad ? `${out.rad.watt} W · ${komma(out.rad.kmh, 1)} km/h` : null, t.rad),
      T("t2", null, "Wechsel 2", "", "Schuhe an, los", F.t2),
      T("lauf", "lauf", "Laufen", lauf_km ? `${komma(lauf_km, lauf_km % 1 ? 1 : 0)} km${lauf_hm ? ` · ↑ ${Math.round(lauf_hm)} Hm` : ""}` : "", out.lauf ? `${out.lauf.pace}/km` : null, t.lauf)
    ];
    const komplett = [t.schwimm, t.rad, t.lauf].every(isNum);
    if (!komplett) { out.urteil = "unvollständig"; out.urteil_text = "Es fehlen Werte (siehe unten) – darum gibt es noch keine Gesamtzeit."; }
    else {
      const sw = t.schwimm, wechsel = F.t1 + F.t2;
      out.summe_s = sw + t.rad + t.lauf + wechsel;
      out.summe_von_s = sw * 0.98 + out.rad.zeit_von_s + out.lauf.zeit_von_s + wechsel;
      out.summe_bis_s = sw * 1.02 + out.rad.zeit_bis_s + out.lauf.zeit_bis_s + wechsel;
    }
    const z = pos(r.ziel_s) ? r.ziel_s : null; out.ziel_s = z;
    if (komplett) {
      if (!z) { out.urteil = "ohne Ziel"; out.urteil_text = `Prognose ${zeit(out.summe_s)} (Spanne ${zeit(out.summe_von_s)}–${zeit(out.summe_bis_s)}). Trage eine Zielzeit ein, dann rechne ich dagegen.`; }
      else {
        out.reserve_s = z - out.summe_s; out.urteil = urteilVon(out.reserve_s, z);
        /* Was die Zielzeit auf dem Rad verlangt (Schwimmen, Wechsel und Laufen wie oben) */
        const radS = z - (t.schwimm + F.t1 + F.t2 + t.lauf);
        if (radS > 0) {
          const v = (rad_km * 1000) / radS, P = RST.leistungFuer(v, kg, rad_km, rad_hm);
          out.verlangt = { rad_w: r5(P), anteil_lt1: P / lt1w, rad_zeit_s: radS, kmh: v * 3.6 };
        }
        const knapp = Math.abs(out.reserve_s);
        if (out.urteil === "passt") out.urteil_text = `Mit diesen Zielwerten kommst du auf ${zeit(out.summe_s)} (Spanne ${zeit(out.summe_von_s)}–${zeit(out.summe_bis_s)}): ${hmin(knapp)} unter deiner Zielzeit.`;
        else if (out.urteil === "knapp") out.urteil_text = `Prognose ${zeit(out.summe_s)}: ${out.reserve_s >= 0 ? `nur ${hmin(knapp)} Reserve` : `${hmin(knapp)} über der Zielzeit`}. Machbar, wenn Wetter, Magen und Wind mitspielen.`;
        else if (out.verlangt && out.verlangt.anteil_lt1 <= 1.3) out.urteil_text = `Prognose ${zeit(out.summe_s)}: ${hmin(knapp)} über deiner Zielzeit. Dafür brauchst du etwa ${out.verlangt.rad_w} W auf dem Rad (${Math.round(out.verlangt.anteil_lt1 * 100)} % von LT1) – mehr, als ich für diese Distanz empfehle.`;
        else out.urteil_text = `Prognose ${zeit(out.summe_s)}: ${hmin(knapp)} über deiner Zielzeit. Mit diesen Teilzeiten ist sie nicht erreichbar – dafür müsstest du auf dem Rad weit über deiner Schwelle fahren.`;
        if (out.urteil === "passt" && out.reserve_s / z > 0.1) out.urteil_text += " Das Ziel hat viel Luft – du könntest es höher setzen.";
      }
    }
    /* Regeln */
    const lang = kl === "lang", hoch = F.rad[2];
    out.regeln.schwimm = ["Die ersten 200 m ruhig (5–8 s pro 100 m langsamer), dann gleichmässig.", "Alle 8–10 Züge kurz nach vorne schauen; im Pulk Abstand halten statt kämpfen."];
    out.regeln.rad = [
      out.rad ? `Zielleistung ${out.rad.watt} W (${out.rad.von}–${out.rad.bis} W). Die ersten 20 min am unteren Ende.` : "Zielleistung folgt, sobald LT1 vorliegt.",
      out.rad ? `Anstiege kurz bis ${out.rad.anstieg_max_w} W, dann wieder zurück; Bergab und im Windschatten nicht nachlegen.` : "Anstiege kurz etwas darüber, danach zurück zur Zielleistung.",
      out.rad && out.rad.hf_deckel ? `Puls im Schnitt unter ${out.rad.hf_deckel}; er steigt in der zweiten Hälfte von selbst – die Watt gelten, nicht der Puls.` : "Der Puls steigt in der zweiten Hälfte von selbst – die Watt gelten, nicht der Puls.",
      lang ? "Die letzten 20 min locker kurbeln und die Beine fürs Laufen sparen." : "Die letzten 10 min locker kurbeln, Verpflegung fertig nehmen.",
      "Bei Hitze über 25 °C Zielleistung und Pace um 3–5 % senken."
    ];
    out.regeln.lauf = [
      out.lauf ? `Zielpace ${out.lauf.pace}/km (${out.lauf.von}–${out.lauf.bis}). Die ersten 2–3 km bei ${out.lauf.start_pace}/km, auch wenn es sich leicht anfühlt.` : "Zielpace folgt, sobald LT1 vorliegt.",
      out.lauf && out.lauf.hf_deckel ? `Puls möglichst unter ${out.lauf.hf_deckel}; steigt er früher, nimm Tempo raus.` : "Steigt der Puls früh über die Schwelle, nimm Tempo raus.",
      lang ? "Ab der Hälfte nach Gefühl und Puls; erst auf den letzten 5 km darf es schneller werden." : "Ab der Hälfte nach Gefühl; auf den letzten 3 km darf es schneller werden.",
      "An jeder Verpflegungsstelle gehen und in Ruhe trinken ist schneller als ein Einbruch."
    ];
    /* Verpflegung */
    const bikeMin = t.rad ? Math.round(t.rad / 60) : null, runMin = t.lauf ? Math.round(t.lauf / 60) : null;
    const einheit = (sport, dauer, art) => ({ sport, dauer, art, rennen: kl, uid: "rennen-" + sport, titel: "Rennen · " + (sport === "rad" ? "Rad" : "Laufen"), teile: [["renntempo", dauer]], minuten: { hart: 0 } });
    const rv = bikeMin ? vpZeile(c, einheit("rad", bikeMin, "lang")) : null, lv = runMin ? vpZeile(c, einheit("lauf", runMin, runMin >= 120 ? "lang" : "schluessel")) : null;
    out.verpflegung = { vorher: vorher(c, kl, true), rad: rv, lauf: lv, trinken: trinken(c),
      gesamt_g: (rv && rv.gramm != null ? rv.gramm : 0) + (lv && lv.gramm != null ? lv.gramm : 0) || null,
      hinweise: ["Nichts Neues im Rennen: nur Produkte und Mengen, die du im Training erprobt hast.", "Im Lauf Gels in kleinen Portionen, der Magen ist nach dem Rad empfindlicher."] };
    out.annahmen.push(`Rad: Rennrad-Position (CdA ${komma(RST.MODELL.cda, 2)}), Rollwiderstand ${komma(RST.MODELL.crr, 4)}, Luftdichte ${komma(RST.MODELL.rho, 2)} kg/m³, ${Math.round(kg)} kg + ${RST.MODELL.rad_kg + RST.MODELL.ausruestung_kg} kg Rad und Ausrüstung, kein Wind; bergab bekommst du nur 40 % der Höhe zurück.`);
    if (out.rad && out.rad.deckel_w != null) out.annahmen.push(`Rad: Obergrenze ${Math.round(F.rad_max_lt2 * 100)} % der Leistung an LT2 = ${out.rad.deckel_w} W (eigene Festlegung, im Training dieselbe Regel).`);
    out.annahmen.push(`Laufen: ${komma(RST.LAUF_S_JE_HM, 0)} s mehr je Höhenmeter aufwärts. Schwimmen: ${out.schwimm && out.schwimm.neopren ? `dein eingegebenes Tempo im Neopren (${mmss(out.schwimm.pace100_s)}/100 m)` : "CSS aus dem Becken, ohne Neopren und Wellen"}. Wechsel: ${hmin(F.t1)} und ${hmin(F.t2)} (eigene Festlegung).`);
  }

  /* ---------------- Einzelrennen ---------------- */
  function laufRennen(r, c, out) {
    const km = pos(r.km) ? r.km : null, z = pos(r.ziel_s) ? r.ziel_s : null; out.ziel_s = z;
    const lt1 = pos(c.lt1_pace) ? c.lt1_pace : null, lt2 = pos(c.lt2_pace) ? c.lt2_pace : null;
    if (!km) { out.luecken.push("Strecke fehlt."); return; }
    if (!lt1 || !lt2) out.luecken.push("LT1 und LT2 der Lauf-Stufentests fehlen.");
    if (!z) { out.urteil = "ohne Ziel"; out.urteil_text = "Trage eine Zielzeit ein, dann rechne ich Pace und Einordnung."; return; }
    const pace = z / km;
    out.lauf = { pace_s: pace, pace: mmss(pace), zeit_s: z, strecke_km: km, start_pace: mmss(pace + 8), hf_deckel: pos(c.lt1_hf_lauf) ? Math.round(c.lt1_hf_lauf) : null };
    if (lt1 && lt2 && lt1 > lt2) {
      const a = (lt1 - pace) / (lt1 - lt2);      // 0 = LT1, 1 = LT2
      out.lauf.anteil = a;
      const g = km >= 30 ? [0.6, 0.85] : km >= 15 ? [0.85, 1.0] : [1.05, 1.15];
      out.urteil = a <= g[0] ? "passt" : a <= g[1] ? "knapp" : "zu ehrgeizig";
      const wo = a < 0 ? `langsamer als deine LT1 (${mmss(lt1)}/km)` : a <= 1 ? `${Math.round(a * 100)} % des Wegs von LT1 (${mmss(lt1)}/km) zu LT2 (${mmss(lt2)}/km)` : `schneller als deine LT2 (${mmss(lt2)}/km)`;
      out.urteil_text = `Zielpace ${mmss(pace)}/km: ${wo}. ${out.urteil === "passt" ? "Das ist für diese Strecke gut zu halten." : out.urteil === "knapp" ? "Das ist für diese Strecke anspruchsvoll, aber möglich, wenn alles aufgeht." : "Das ist für diese Strecke zu schnell, um es durchzuhalten."}`;
    } else { out.urteil = "unvollständig"; out.urteil_text = `Zielpace ${mmss(pace)}/km. Ohne LT1 und LT2 kann ich sie nicht einordnen.`; }
    out.regeln.lauf = [`Zielpace ${mmss(pace)}/km, die ersten 3 km bei ${mmss(pace + 8)}/km.`, out.lauf.hf_deckel ? `Puls möglichst unter ${out.lauf.hf_deckel} bis zur Hälfte.` : "Steigt der Puls früh über die Schwelle, nimm Tempo raus.", "Erst auf dem letzten Viertel schneller werden."];
    out.verpflegung = verpflegungEinzel(r, c, "lauf", z);
    out.annahmen.push("Einordnung nach dem Weg von LT1 zu LT2 (eigene Festlegung: Marathon und länger bis 60 % passt, bis 85 % knapp; Halbmarathon bis 85 % bzw. 100 %).");
  }
  function radRennen(r, c, out) {
    const km = pos(r.km) ? r.km : null, hm = pos(r.hm) ? r.hm : 0, z = pos(r.ziel_s) ? r.ziel_s : null; out.ziel_s = z;
    const lt1 = pos(c.lt1_w) ? c.lt1_w : null, lt2 = pos(c.lt2_w) ? c.lt2_w : null, kg = pos(c.kg) ? c.kg : 75;
    if (!km) { out.luecken.push("Strecke fehlt."); return; }
    if (!pos(c.kg)) out.luecken.push("Gewicht fehlt: ich rechne mit 75 kg.");
    if (!z) { out.urteil = "ohne Ziel"; out.urteil_text = "Trage eine Zielzeit ein, dann rechne ich die nötige Leistung."; out.verpflegung = verpflegungEinzel(r, c, "rad", null); return; }
    const v = (km * 1000) / z, P = RST.leistungFuer(v, kg, km, hm);
    out.rad = { watt: r5(P), kmh: v * 3.6, zeit_s: z, strecke_km: km, hm, lt1_w: lt1, hf_deckel: pos(c.lt1_hf_rad) ? Math.round(c.lt1_hf_rad) : null };
    if (lt1 && lt2) {
      const a = P / lt1; out.rad.anteil_lt1 = a;
      const lang = z >= 4 * 3600;
      out.urteil = a <= (lang ? 0.97 : 1.03) ? "passt" : a <= (lang ? 1.03 : 1.08) ? "knapp" : "zu ehrgeizig";
      out.urteil_text = `Die Zielzeit verlangt im Schnitt etwa ${r5(P)} W (${komma(v * 3.6, 1)} km/h), das sind ${Math.round(a * 100)} % deiner LT1 (${Math.round(lt1)} W). ${out.urteil === "passt" ? "Das ist gut zu halten." : out.urteil === "knapp" ? "Das ist anspruchsvoll, aber möglich." : "Das ist für diese Dauer zu viel."}`;
    } else { out.urteil = "unvollständig"; out.urteil_text = `Die Zielzeit verlangt etwa ${r5(P)} W. Ohne LT1 und LT2 kann ich sie nicht einordnen.`; out.luecken.push("Rad: LT1 und LT2 fehlen (Rad-Stufentest)."); }
    out.regeln.rad = [`Zielleistung im Schnitt ${r5(P)} W; in Anstiegen kurz bis +5 %, sonst zurück.`, out.rad.hf_deckel ? `Puls im Schnitt unter ${out.rad.hf_deckel + 5}.` : "Der Puls steigt in der zweiten Hälfte von selbst.", "Die erste halbe Stunde am unteren Ende."];
    out.verpflegung = verpflegungEinzel(r, c, "rad", z);
    out.annahmen.push(`Rennrad auf Asphalt (CdA ${komma(RST.MODELL.cda, 2)}), ${Math.round(kg)} kg + ${RST.MODELL.rad_kg + RST.MODELL.ausruestung_kg} kg Rad und Ausrüstung, kein Wind – bei Gruppenfahrten brauchst du weniger.`);
  }
  function schwimmRennen(r, c, out) {
    const m = pos(r.schwimm_m) ? r.schwimm_m : null, z = pos(r.ziel_s) ? r.ziel_s : null, css = pos(c.css_s) ? c.css_s : null; out.ziel_s = z;
    if (!m) { out.luecken.push("Strecke fehlt."); return; }
    if (!css) out.luecken.push("CSS fehlt (CSS-Test).");
    if (!z) { out.urteil = "ohne Ziel"; out.urteil_text = "Trage eine Zielzeit ein, dann rechne ich die Pace."; return; }
    const p = z / (m / 100); out.schwimm = { pace100_s: p, pace100: mmss(p), css_s: css, zeit_s: z, strecke_m: m };
    if (css) {
      const a = p / css, g = m >= 2000 ? [1.02, 0.99] : [1.0, 0.97];
      out.urteil = a >= g[0] ? "passt" : a >= g[1] ? "knapp" : "zu ehrgeizig";
      out.urteil_text = `Zielpace ${mmss(p)}/100 m gegen deine CSS ${mmss(css)}/100 m (${a >= 1 ? "langsamer" : "schneller"} um ${komma(Math.abs(a - 1) * 100, 1)} %). ${out.urteil === "passt" ? "Das ist gut zu halten." : out.urteil === "knapp" ? "Das ist anspruchsvoll, aber möglich." : "Das ist für diese Strecke zu schnell."}`;
    } else { out.urteil = "unvollständig"; out.urteil_text = `Zielpace ${mmss(p)}/100 m. Ohne CSS kann ich sie nicht einordnen.`; }
    out.regeln.schwimm = ["Die ersten 200 m ruhig, dann gleichmässig.", "Alle 8–10 Züge kurz nach vorne schauen."];
  }
  function verpflegungEinzel(r, c, sport, z) {
    const d = z ? Math.round(z / 60) : null;
    const v = d ? vpZeile(c, { sport, dauer: d, art: d >= 90 ? "lang" : "schluessel", uid: "rennen-" + sport, titel: "Rennen", teile: [["renntempo", d]], minuten: { hart: 0 } }) : null;
    return { vorher: vorher(c, d && d >= 150 ? "halb" : "olympisch", d && d >= 90), rad: sport === "rad" ? v : null, lauf: sport === "lauf" ? v : null, trinken: trinken(c),
      gesamt_g: v && v.gramm != null ? v.gramm : null, hinweise: ["Nichts Neues im Rennen: nur Produkte und Mengen, die du im Training erprobt hast."] };
  }

  /** Strategie zu einem Rennen. r = Eintrag aus den Rennen (sport, ziel_s, Strecken), ctx = { kg, lt1_w, lt2_w, lt1_pace, lt2_pace, lt1_hf_rad, lt1_hf_lauf, css_s,
   *  schweiss_ml_h, verpflegung(einheit) → { R, K } }. Gibt immer ein Objekt zurück; fehlt etwas, steht es unter «luecken». */
  RST.strategie = function (r, ctx) {
    const c = ctx || {}, out = { v: RST.VERSIONS.rennstrategie, sport: r ? r.sport : null, klasse: null, klasseName: null, teile: [], urteil: null, urteil_text: "", ziel_s: null,
      summe_s: null, summe_von_s: null, summe_bis_s: null, reserve_s: null, rad: null, lauf: null, schwimm: null, verlangt: null, regeln: { schwimm: [], rad: [], lauf: [] },
      verpflegung: null, annahmen: [], luecken: [], voll: false, nur_verpflegung: false };
    if (!r || !r.sport) { out.luecken.push("Sportart fehlt."); return out; }
    if (r.sport === "triathlon") { out.voll = true; triathlon(r, c, out); }
    else if (r.sport === "lauf") laufRennen(r, c, out);
    else if (r.sport === "rad") radRennen(r, c, out);
    else if (r.sport === "schwimm") schwimmRennen(r, c, out);
    else {                                                // MTB, Trail, Skitour: das Gelände entscheidet, nur Verpflegung nach der Zielzeit
      out.nur_verpflegung = true; out.ziel_s = pos(r.ziel_s) ? r.ziel_s : null;
      if (!out.ziel_s) out.luecken.push("Zielzeit fehlt: ohne sie kann ich die Verpflegung nicht rechnen.");
      else out.verpflegung = verpflegungEinzel(r, c, "rad", out.ziel_s);
      out.urteil = null; out.urteil_text = "Watt und Pace hängen bei dieser Sportart zu stark vom Gelände ab – hier rechne ich nur die Verpflegung.";
    }
    return out;
  };
  /** Kurzform für die Zeile im Rennen-Blatt: «Rad 225 W · Lauf 4:50/km» oder null. */
  RST.kurz = function (S) {
    if (!S) return null;
    const t = [];
    if (S.rad && S.rad.watt) t.push(`Rad ${S.rad.watt} W`);
    if (S.lauf && S.lauf.pace) t.push(`Lauf ${S.lauf.pace}/km`);
    if (S.schwimm && S.schwimm.pace100 && !S.rad) t.push(`${S.schwimm.pace100}/100 m`);
    return t.length ? t.join(" · ") : null;
  };
  RST._intern = { urteilVon, steigung };
  return RST;
});
