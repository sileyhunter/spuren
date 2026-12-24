/* V9.99.136 warum-1.0 (Silas 20.12.2026: bei jeder Einheit sehen, warum sie im Plan steht, mit Quelle).
   WARUM.gruende(e, { ds, w, verf, haupt, vorher, letzteHart (Datum der letzten harten Rad- oder Laufeinheit) }) → { nutzen, woche: [{ text, q }], tag: [{ text, q }], beleg: { stufe, name, text }, quellen: [id] }
   Reine Logik ohne DOM (auch in Node). Jeder Satz kommt aus der fertigen Woche (Tage, Einheiten, Phase, Verfügbarkeit, Protokoll der Verteilung); was sich daraus nicht ablesen lässt, steht nicht da.
   Die Stufe «Gut belegt / Teilweise belegt / Erfahrung» ist eine eigene Einordnung der Studien im Wissen (js/wissen.js), kein Prüfsiegel. */
(function (root, factory) {
  const dep = (g, f) => (root && root[g]) || (typeof require === "function" ? require(f) : null);
  const W = factory(dep("V64", "./v64.js"), dep("V66", "./v66.js"), dep("ZEIT", "./zeit.js"));
  if (typeof module === "object" && module.exports) module.exports = W;
  if (root) root.WARUM = W;
})(typeof window !== "undefined" ? window : null, function (V64, V66, ZEIT) {
  "use strict";
  const WARUM = { VERSIONS: { warum: "warum-1.0", pause: "intervall-pause-1.0" } };
  /** intervall-pause-1.0 (V9.99.145, Silas 23.12.2026: «was passiert, wenn ich eine Woche keine Intervalle mache? Muss ich dann die nächste doppelt so viele machen?»): ab so vielen Tagen seit der letzten harten Einheit
   *  an Land sagt das Blatt, dass nichts nachzuholen ist, ab «sanft», dass der Einstieg behutsam sein soll. Die Woche selbst bleibt, wie sie ist: nie mehr harte Einheiten als ihre Vorlage. Eigene Festlegungen. */
  WARUM.PAUSE = { ab: 10, sanft: 21 };
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const TAG = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
  const wt = (ds) => TAG[(new Date(ds + "T12:00:00Z").getUTCDay() + 6) % 7];
  const land = (e) => !!e && (e.sport === "rad" || e.sport === "lauf");
  /** Harte Einheit an Land (Rad, Laufen, harte Blöcke draussen) – ohne Tests, die ihren eigenen Grund haben. */
  WARUM.hartLand = (e) => !!e && (!!e.hart_draussen || (land(e) && e.art !== "test" && e.art !== "lang" && V66.hart(e)));
  WARUM.lang = (e) => !!e && e.art === "lang";

  /* ---------- Wie sicher ist das? ---------- */
  WARUM.STUFEN = { gut: "Gut belegt", teils: "Teilweise belegt", praxis: "Erfahrung" };
  const B = (stufe, text, quellen) => ({ stufe, name: WARUM.STUFEN[stufe], text, quellen: quellen || [] });
  const INT = "VO2max-Intervalle sind gut belegt. Genau diese Aufteilung ist eine übliche Variante ohne eigene Studie; sie bringt Abwechslung.";
  const MISCH = "Beide Teile für sich sind üblich. Für die Mischung in einer Einheit gibt es keine eigene Studie.";
  const TEMPO = "Einen mittleren Anteil haben auch erfolgreiche Pläne. Wie viel eine einzelne Tempo-Einheit bringt, ist kaum untersucht.";
  const SCHWELLE = "Schwellentraining gehört zu pyramidalen Plänen. Wie viel eine einzelne Einheit bringt, ist wenig belegt.";
  const FATMAX = "Viel lockeres Training ist gut belegt. Dass die obere Hälfte von Z2 mehr bringt als gleichmässiges Z2, ist es nicht; der Gewinn ist Abwechslung.";
  const LANG = "Leistung nach Stunden zu halten ist eine eigene Fähigkeit. Wie gut man sie gezielt trainieren kann, ist noch offen; auf die lange Einheit verzichtet trotzdem kaum ein Langdistanz-Plan.";
  const LANG_RT = "Im Ironman lag der Puls nahe der ersten Schwelle, daher das Tempo. Wie viel Renntempo im Training es braucht, ist nicht untersucht.";
  const CSS = "CSS ist ein einfacher Massstab für das Ausdauertempo. Welche Serien am meisten bringen, ist wenig untersucht.";
  const SCHWIMM = "Aufbau nach üblicher Praxis. Studien zu genau solchen Schwimm-Einheiten gibt es kaum.";
  const TEST = "Stufendauer und Auswertung verändern die Schwelle. Darum läuft der Test jedes Mal gleich ab.";
  const BELEG = {
    rad_locker: B("gut", "Übersichten und Vergleichsstudien sagen dasselbe: Wer ausdauernd werden will, trainiert grösstenteils locker.", ["stoeggl2014"]),
    rad_z1: B("teils", "Lockeres Training ist gut belegt. Dass Z1 besser erholt als Z2, ist Erfahrung."),
    rad_fatmax: B("teils", FATMAX), rad_lang: B("teils", LANG), rad_lang_rt: B("teils", LANG_RT),
    rad_vo2: B("gut", "In zwei Studien mit Radfahrern brachten 30/15-Intervalle mehr als lange Intervalle bei gleicher Anstrengung."),
    rad_vo2_4x5: B("gut", "VO2max-Intervalle sind gut belegt. Im Vergleich mit 30/15 war 4 × 5 min die etwas schwächere Form; hier sorgt sie für Abwechslung."),
    rad_vo2_4020: B("gut", INT), rad_schwelle: B("teils", SCHWELLE), rad_sweet: B("teils", SCHWELLE), rad_tempo: B("teils", TEMPO), rad_ueberunter: B("teils", MISCH),
    rad_laktat: B("teils", "So trainieren viele erfolgreiche Läufer. Es sind vor allem Beschreibungen, kaum Vergleiche mit anderen Plänen."),
    rad_tf_wechsel: B("praxis", "Dass hohe Trittfrequenz schneller macht, ist nicht belegt. Die Einheit zählt als normale Grundlage."),
    rad_berg: B("praxis", "Eine Übersicht fand keinen starken Beleg für tiefe Trittfrequenz. Sinnvoll ist sie, um steile Pässe zu üben."),
    lauf_vo2: B("gut", "In einer Studie stieg die VO2max mit genau dieser Einheit in acht Wochen um 7 %. Die Teilnehmer waren mässig trainiert; bei dir dürfte es weniger sein."),
    lauf_vo2_4x5: B("gut", "Läufer erreichten mit 4 und 6 min ähnlich hohe Spitzen wie mit kürzeren Stücken; als günstig gelten 3 bis 5 min."),
    lauf_vo2_tempo: B("teils", MISCH), lauf_tempo: B("teils", TEMPO),
    lauf_koppel: B("teils", "Nach dem Rad sind Puls und Atmung zuerst höher. Der Wechsel lässt sich üben; das stammt aus der Kurzdistanz."),
    schwimm_kurs: B("praxis", "Technik gilt beim Schwimmen als grösster Hebel. Das ist Erfahrung aus der Praxis."),
    schwimm_css: B("teils", CSS), schwimm_locker: B("praxis", SCHWIMM), test: B("gut", TEST), test_css: B("gut", "CSS aus zwei Zeiten ist einfach und genügt als Massstab. Wichtig ist, jedes Mal gleich zu testen."),
    aktivierung: B("praxis", "Übliche Praxis vor Rennen. Aufwärmprogramme sind vor allem aus Erfahrung entstanden.", ["mcgowan2015"]),
    skitour: B("teils", "Der Puls passt: Im Labor lagen Maximalpuls und zweite Schwelle auf Ski und beim Berglauf gleich (18 Personen).", ["menz2021"]),
    draussen: B("teils", "Lockere Ausdauer wirkt in jeder Sportart auf Herz und Kreislauf. Dass die Lauf-Pulszonen hier genau passen, ist eine Annahme.", ["seiler2010"]),
    trail: B("teils", "Grundlage und Intervalle sind gut belegt. Nach Puls bergauf zu steuern ist Praxis, weil er der Belastung nachhinkt.", ["buchheit2013a"]),
    kraft: B("gut", "Schweres Krafttraining verbessert Ökonomie und Leistung im Ausdauersport.", ["roennestad2014c", "doma2017"]),
  };
  /* Vorlage → Eintrag oben; hier steht nur, was nicht selbst einen Eintrag hat. Fehlt eine Vorlage ganz, meldet es tests/test_warum.cjs. */
  const WIE = { lauf_locker: "rad_locker", lauf_z1: "rad_z1", rad_fatmax_int: "rad_fatmax", rad_fatmax_pyr: "rad_fatmax", lauf_fatmax: "rad_fatmax", lauf_fatmax_int: "rad_fatmax", lauf_lang: "rad_lang", lauf_lang_rt: "rad_lang_rt",
    lauf_vo2_5x3: "rad_vo2_4020", lauf_vo2_3030: "rad_vo2_4020", rad_schwelle_4x10: "rad_schwelle", rad_schwelle_3x12: "rad_schwelle", rad_sweet_int: "rad_sweet", lauf_sweet: "rad_sweet", lauf_trio: "rad_sweet",
    lauf_laktat: "rad_laktat", rad_tempo_3x15: "rad_tempo", lauf_gleichmaessig: "lauf_tempo", lauf_tempo_2x: "lauf_tempo", lauf_tempo_3x: "lauf_tempo", lauf_tempo_2x15: "lauf_tempo", lauf_tempo_4x8: "lauf_tempo", lauf_sweet_vo2: "lauf_vo2_tempo",
    schwimm_css_200: "schwimm_css", schwimm_css_300: "schwimm_css", schwimm_tempo_atmung: "schwimm_css", schwimm_tempo_int: "schwimm_css", schwimm_armkraft: "schwimm_locker", schwimm_armpower: "schwimm_locker", schwimm_ausdauer: "schwimm_locker",
    schwimm_tempo_flossen: "schwimm_locker", schwimm_hit: "schwimm_locker", schwimm_hit_flossen: "schwimm_locker", schwimm_kraft_power: "schwimm_locker", schwimm_vo2_int: "schwimm_locker", test_rad: "test", test_lauf: "test", langlauf: "draussen", wandern: "draussen" };
  /** Einordnung zu einer Vorlage oder null (eigene Einheiten, Enduco-Workouts, Mobility: die Seite behauptet nichts). */
  WARUM.beleg = (id) => BELEG[WIE[id] || id] || null;

  /* ---------- Warum diese Woche ---------- */
  const PHASE = {
    "Grundlage": "viel locker, dazu wenige harte Reize", "Aufbau": "der Umfang steigt, die harten Einheiten bleiben gezählt", "Wettkampfspezifisch": "die Einheiten werden dem Rennen ähnlicher",
  };
  const wochenBis = (mo, d) => Math.round((Date.parse(V64.montag(d)) - Date.parse(mo)) / 6048e5);
  function wocheGruende(e, w, haupt) {
    const out = [], T = w.tage, alle = T.flatMap((t) => t.einheiten.filter(Boolean)), mo = T[0].date;
    const n = haupt && haupt.date >= mo ? wochenBis(mo, haupt.date) : null, name = haupt && (haupt.short || haupt.name), bis = n > 0 && name ? `, noch ${n} ${n === 1 ? "Woche" : "Wochen"} bis «${name}»` : n === 0 && name ? `, Rennwoche für «${name}»` : "";
    const ph = String(w.phase || "");
    if (w.taper || ph === "Taper") out.push({ text: `Taper${bis}: weniger Umfang, aber Häufigkeit und Intensität bleiben. So geht die Müdigkeit weg und die Form bleibt.`, q: ["bosquet2007"] });
    else if (w.erholung) out.push({ text: `Erholungswoche: weniger Stunden, damit der Körper die Wochen davor verarbeitet.`, q: [] });
    else if (ph) out.push({ text: `Phase «${ph}»${bis}${PHASE[ph] ? `: ${PHASE[ph]}` : ""}.`, q: [] });
    const gleich = (f) => alle.filter(f), nr = (L) => L.length;
    if (WARUM.hartLand(e)) { const k = nr(gleich(WARUM.hartLand)); out.push({ text: k <= 1 ? "Die einzige harte Einheit an Land in dieser Woche." : `Eine von ${k} harten Einheiten an Land in dieser Woche.`, q: [] }); }
    else if (WARUM.lang(e)) out.push({ text: nr(gleich((x) => WARUM.lang(x) && x.sport === e.sport)) > 1 ? e.sport === "rad" ? "Eine der langen Ausfahrten dieser Woche." : "Einer der langen Läufe dieser Woche." : e.sport === "rad" ? "Die lange Ausfahrt der Woche." : "Der lange Lauf der Woche.", q: [] });
    else if (e.sport === "schwimm" && e.art !== "test") { const k = nr(gleich((x) => x.sport === "schwimm")); if (k > 1) out.push({ text: `Eine von ${k} Schwimmeinheiten dieser Woche. Beim Schwimmen zählt, dass du regelmässig im Wasser bist.`, q: [] }); }
    else if (land(e) && e.art === "locker") {
      let l = 0, s = 0; for (const x of alle) if (land(x) && x.minuten) { l += x.minuten.locker || 0; s += (x.minuten.locker || 0) + (x.minuten.mittel || 0) + (x.minuten.hart || 0); }
      if (s > 0 && l === s) out.push({ text: "Rad und Laufen sind diese Woche ganz locker.", q: ["seiler2010"] });
      else if (s > 0) out.push({ text: `Locker, damit die harten Einheiten hart sein können: ${Math.round((100 * l) / s)} % deiner Rad- und Laufzeit sind diese Woche locker.`, q: ["seiler2010"] });
    }
    return out;
  }

  /* ---------- Warum an diesem Tag ---------- */
  const mitArtikel = (e) => `«${e.titel}»`;
  function tagGruende(e, o) {
    const out = [], w = o.w, T = w.tage, ds = o.ds, i = T.findIndex((t) => t.date === ds); if (i < 0) return out;
    const tag = (j) => (j < 0 ? (o.vorher || []) : j > 6 ? null : T[j].einheiten.filter(Boolean)), schwer = (x) => WARUM.hartLand(x) || WARUM.lang(x) || (x.art === "test" && land(x));
    const vor = tag(i - 1), nach = tag(i + 1), vH = (vor || []).find(schwer), nH = (nach || []).find(schwer), renn = i < 6 && !!T[i + 1].rennen;
    // 1. fester oder von Silas gewählter Platz, Umzug
    const V = (w.verteilung || {}), um = (V.verschoben || []).find((x) => x && x.nach === ds && x.titel === e.titel), eigenTag = e.quelle === "eigen" || e.anker === true;
    if (e.art === "kurs") out.push({ text: `Fester Termin: Der Kurs ist am ${wt(ds)}. Die Seite verschiebt, kürzt und streicht ihn nicht.`, q: [] });
    else if (e.art === "test") out.push({ text: "Steht im Testkalender: Danach stimmen deine Zonen wieder.", q: [] });
    else if (e.art === "aktivierung") out.push({ text: "Kurz vor dem Rennen: wach werden, ohne müde zu werden.", q: [] });
    else if (e.art === "draussen") out.push({ text: `Du hast für diesen Tag ${String(e.titel).split(" ")[0]} gewählt; die anderen Einheiten richten sich danach.`, q: [] });
    else if (e.quelle === "eigen") out.push({ text: "Du hast diese Einheit selbst geplant.", q: [] });
    else if (e.anker === true) out.push({ text: "Du hast sie selbst auf diesen Tag gelegt.", q: [] });
    else if (e.art === "koppel") out.push({ text: "Direkt nach der Ausfahrt, damit du das Laufen auf müden Beinen übst.", q: [] });
    else if (e.zusatz) out.push({ text: "Zusätzlich, weil diese Woche noch Zeit frei war.", q: [] });
    else if (um) out.push({ text: `Umgezogen von ${wt(um.von)} auf ${wt(ds)}: ${um.grund && um.grund !== "Verfügbarkeit" ? um.grund : "Dort passte es nicht zu deiner Zeit oder Sportart"}.`, q: [] });
    if (e.gesperrt) out.push({ text: "Gesperrt: Die Seite verschiebt sie nicht von selbst.", q: [] });
    // 2. Zeit
    if (WARUM.lang(e) && typeof o.verf === "function") {
      const Z = T.map((t) => { const v = o.verf(t.date); return v && isNum(v.min) ? v.min : null; }), z = Z[i];
      if (isNum(z) && z > 0 && Z.every((x) => !isNum(x) || x <= z)) out.push({ text: `An diesem Tag hast du am meisten Zeit eingetragen (${ZEIT.min(z)}).`, q: [] });
    }
    // 3. Abstand zu den schweren Tagen
    if (WARUM.hartLand(e)) {
      const seit = o.letzteHart && o.letzteHart < ds && !T.slice(0, i).some((t) => t.einheiten.some((x) => x && WARUM.hartLand(x) && t.date > o.letzteHart)) ? Math.round((Date.parse(ds) - Date.parse(o.letzteHart)) / 864e5) : 0;
      if (seit >= WARUM.PAUSE.ab) out.push({ text: `Deine letzte harte Einheit an Land liegt dann ${seit} Tage zurück. Nachholen musst du nichts: Es geht mit der normalen Menge weiter.${seit >= WARUM.PAUSE.sanft ? " Beginne am unteren Rand des Bereichs und hör auf, wenn die Beine schwer werden." : ""}`, q: ["spiering2021"] });
      if (vH) out.push({ text: `Enger als üblich: Am Tag davor steht schon ${mitArtikel(vH)}.${eigenTag ? "" : " Die Seite fand keinen besseren Tag."}`, q: ["stanley2013"] });
      else { let p = 0; for (let j = i - 1; j >= -1 && !p; j--) if ((tag(j) || []).some(schwer)) p = i - j;
        out.push({ text: p ? `${p} Tage nach der letzten schweren Einheit.${p <= 3 ? " Nach harten Intervallen dauert die Erholung bis etwa 48 Stunden." : ""}` : "Du startest erholt: Davor steht diese Woche nichts Schweres an Land.", q: p && p <= 3 ? ["stanley2013"] : [] }); }
      if (nach && !nH && !renn) out.push({ text: nach.length ? "Am Tag danach steht an Land höchstens Lockeres." : "Am Tag danach ist Ruhetag.", q: [] });
    } else if (land(e) && (e.art === "locker" || (e.art === "draussen" && !e.hart_draussen)) || e.art === "draussen" && !e.hart_draussen) {
      if (vH) out.push({ text: `Am Tag davor steht ${mitArtikel(vH)}: Hier erholst du dich und sammelst trotzdem Zeit.`, q: [] });
      if (nH) out.push({ text: `Am Tag danach steht ${mitArtikel(nH)}: Dafür bleibst du frisch.`, q: [] });
      if (!vH && !nH && !renn && !out.length) out.push({ text: T.slice(0, i).some((t) => t.einheiten.some(schwer)) && T.slice(i + 1).some((t) => t.einheiten.some(schwer)) ? "Liegt zwischen den schweren Tagen und bringt Umfang, ohne müde zu machen." : "Bringt Umfang, ohne müde zu machen.", q: [] });
    } else if (WARUM.lang(e)) {
      if (vH && WARUM.lang(vH)) out.push({ text: `Am Tag nach ${mitArtikel(vH)}: Du übst Ausdauer auf müden Beinen, wie auf der Langdistanz.`, q: [] });
      else if (nH && WARUM.lang(nH)) out.push({ text: `Am Tag danach folgt ${mitArtikel(nH)}: Zwei lange Tage nacheinander üben Ausdauer auf müden Beinen.`, q: [] });
      else if (nach && !nach.some(schwer)) out.push({ text: nach.length ? "Am Tag danach steht an Land nichts Schweres." : "Am Tag danach ist Ruhetag.", q: [] });
    } else if (e.sport === "schwimm") {
      const an = T[i].einheiten.find((x) => x && x !== e && x.uid !== e.uid && land(x));
      if (an) out.push({ text: `Am selben Tag wie ${mitArtikel(an)}: Schwimmen belastet die Beine wenig.`, q: [] });
      else if (e.art !== "kurs" && e.art !== "test" && !um && (vH || nH)) out.push({ text: "Schwimmen belastet die Beine wenig und passt darum neben die schweren Tage an Land.", q: [] });
    } else if (e.sport === "kraft") out.push({ text: nH ? `Am Tag danach steht ${mitArtikel(nH)}: Halte die Beinübungen kurz.` : "Am Tag danach steht an Land nichts Schweres, denn Kraft macht die Beine für Stunden bis Tage müde.", q: ["doma2017"] });
    if (renn) out.push({ text: "Am Tag danach ist Rennen: bewusst kurz und locker.", q: [] });
    if (!out.length) out.push({ text: `Der ${wt(ds)} ist in der Wochenvorlage ihr Platz.`, q: [] });
    return out;
  }

  /** Alle Gründe zu einer geplanten Einheit; null ohne Woche. */
  WARUM.gruende = function (e, o) {
    if (!e || !o || !o.w || !Array.isArray(o.w.tage) || !o.w.tage.length) return null;
    const id = e.art === "draussen" ? e.draussen : e.sport === "kraft" ? "kraft" : e.vorlage && V64.BAUSTEINE[e.vorlage] ? e.vorlage : e.id;
    const woche = wocheGruende(e, o.w, o.haupt || null), tag = tagGruende(e, o), beleg = WARUM.beleg(id), Q = [];
    for (const q of (e.quellen || []).concat(beleg ? beleg.quellen : [], ...woche.map((x) => x.q), ...tag.map((x) => x.q))) if (q && !Q.includes(q)) Q.push(q);
    return { nutzen: e.zweck || "", woche, tag, beleg, quellen: Q };
  };
  return WARUM;
});
