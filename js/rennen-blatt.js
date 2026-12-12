/* V9.99.49 rennen-liste-1.0 – Anordnung für die Blätter «Rennen» (Silas 12.12.2026: «kannst du weiter machen?», Etappe 13; Entscheidung 9 aus `claude/entscheidungen-enduco-10-12-analyse.md`).
   Reine Anordnung ohne DOM und ohne neue Rechnung: RN (js/rennen.js) liefert Teile, Gesamtzeit, offizielle Zeit, Serien und die Einordnung gegen das aktive Zonenprofil wie bisher;
   dieses Modul macht daraus Zeilen für die Liste nach Jahr, die Kennzahlen eines Rennens oder Teils, die Abschnitte, die Einordnung, die Quelle und die Vergleichszeilen einer Reihe.
   Es wird nichts geschätzt: fehlt ein Wert, fehlt die Zeile. Keine Trainingsvorgabe. */
(function () {
  "use strict";
  const node = typeof module === "object" && module.exports;
  const RB = {
    VERSION: "rennen-liste-1.0",
    SPORT: { lauf: "Laufen", rad: "Rad", schwimm: "Schwimmen", triathlon: "Triathlon" },
    ZFARBEN: ["--zc-z1", "--zc-z2", "--zc-z3", "--zc-z4", "--zc-z5"],
  };
  const MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
  const MONATE_KURZ = ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sept.", "Okt.", "Nov.", "Dez."];
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const dep = () => ({ RN: node ? require("./rennen.js") : window.RN, AB: node ? require("./analyse-bausteine.js") : window.AB });
  const zahl = (x, n) => dep().AB.zahl(x, n);
  const vz = (x, n) => (!isNum(x) ? "–" : x > 0 ? "+" + zahl(x, n) : x < 0 ? zahl(x, n) : "±" + zahl(0, n));

  /** «12. Mai 2026» und «12. Mai». */
  RB.datumLang = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || "")); return m ? `${+m[3]}. ${MONATE[+m[2] - 1]} ${m[1]}` : ""; };
  RB.datumKurz = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || "")); return m ? `${+m[3]}. ${MONATE_KURZ[+m[2] - 1]}` : ""; };
  RB.sportText = (r) => RB.SPORT[r && r.sport] || (r && r.sport) || "";

  /** Liste nach Jahr: neueste zuerst, je Jahr die Rennen in der Reihenfolge der Eingabe (neueste zuerst). */
  RB.jahre = function (rennen) {
    const m = new Map();
    for (const r of rennen || []) { const j = String(r.datum).slice(0, 4); if (!m.has(j)) m.set(j, []); m.get(j).push(r); }
    return [...m.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([jahr, rennen]) => ({ jahr, rennen }));
  };

  /** Grosse Zeit eines Rennens: die offizielle, sonst die Aufzeichnung (die Art steht dabei, nie vermischt). */
  RB.zeit = function (r) {
    const { RN } = dep();
    if (r.offiziell && isNum(r.offiziell.zeit_s)) return { s: r.offiziell.zeit_s, text: RN.hms(r.offiziell.zeit_s), art: "offiziell", offiziell: true };
    return { s: r.gesamt_s, text: isNum(r.gesamt_s) ? RN.hms(r.gesamt_s) : "–", art: "Aufzeichnung", offiziell: false };
  };
  /** Rang in Worten: { rang: «Rang 83 von 412», kat: «M40: Rang 9 von 60» } (leer, wo nichts eingetragen ist). */
  RB.rang = function (r) {
    const o = r.offiziell || {}, rg = (p, v) => `Rang ${zahl(p)}${isNum(v) ? " von " + zahl(v) : ""}`;
    return { rang: isNum(o.platz) ? rg(o.platz, o.von) + (o.liste ? ` (${o.liste})` : "") : "", kat: o.kat && isNum(o.kat.platz) ? `${o.kat.name}: ${rg(o.kat.platz, o.kat.von)}` : "" };
  };
  /** Zeile der Liste. */
  RB.listenZeile = function (r) {
    const z = RB.zeit(r), teile = [RB.datumKurz(r.datum), RB.sportText(r)];
    if (isNum(r.km)) teile.push(`${zahl(r.km, r.km >= 100 ? 0 : 1)} km`);
    return { id: r.id, titel: r.name, sub: teile.filter(Boolean).join(" · "), rechts: z.text, offiziell: z.offiziell };
  };

  /** Tempo je Sportart: Laufen min/km, Rad km/h, Schwimmen min/100 m. → { name, wert, einheit } oder null */
  RB.tempo = function (t) {
    const { RN } = dep();
    if (t.sport === "lauf") return t.pace_s ? { name: "Ø Tempo", wert: RN.pace(t.pace_s), einheit: "/km" } : null;
    if (t.sport === "schwimm") return t.km && t.bewegt_s ? { name: "Ø Tempo", wert: RN.pace(t.bewegt_s / (t.km * 10)), einheit: "/100 m" } : null;
    return t.kmh ? { name: "Ø Geschwindigkeit", wert: zahl(t.kmh, 1), einheit: "km/h" } : null;
  };
  /** Kennzahlzeilen eines Teils (oder eines ganzen Rennens aus einem Teil): nur, was da ist. → [{ name, sub, wert, einheit }] */
  RB.kennzahlen = function (t) {
    const { RN } = dep(), z = [];
    z.push({ name: "Zeit", sub: isNum(t.bewegt_s) && isNum(t.zeit_s) && t.zeit_s - t.bewegt_s > Math.max(60, t.zeit_s * 0.01) ? `In Bewegung ${RN.hms(t.bewegt_s)}, Rest Pausen und Stillstand` : "", wert: RN.hms(t.zeit_s), einheit: "" });
    if (isNum(t.km)) z.push({ name: "Distanz", sub: "", wert: zahl(t.km, t.sport === "schwimm" ? 2 : 1), einheit: "km" });
    if (isNum(t.hm) && t.sport !== "schwimm") z.push({ name: "Höhenmeter", sub: "", wert: zahl(t.hm), einheit: "m" });
    const tp = RB.tempo(t); if (tp) z.push({ name: tp.name, sub: "", wert: tp.wert, einheit: tp.einheit });
    if (isNum(t.hr)) z.push({ name: "Ø Puls", sub: "", wert: zahl(t.hr), einheit: "bpm" });
    if (t.sport === "rad") {
      if (isNum(t.watt)) z.push({ name: "Ø Leistung", sub: "", wert: zahl(t.watt), einheit: "W" });
      if (isNum(t.np)) z.push({ name: "Normalisierte Leistung", sub: "NP", wert: zahl(t.np), einheit: "W" });
    }
    if (isNum(t.tss)) z.push({ name: "Belastung", sub: "TSS", wert: zahl(t.tss), einheit: "" });
    return z;
  };
  /** Zeit in den Pulszonen (Garmin-Zonen am Renntag), ohne Schwimmen. → { teile: [{ name, pct, farbe }], text } oder null */
  RB.zonen = function (t) {
    if (!t || t.sport === "schwimm" || !Array.isArray(t.zonen_pct)) return null;
    return { teile: t.zonen_pct.map((p, i) => ({ name: `Z${i + 1}`, pct: p, farbe: RB.ZFARBEN[i] })), text: t.zonen_pct.map((p, i) => `Z${i + 1} ${p} %`).join(" · ") };
  };
  /** Puls (und Leistung) in der ersten und zweiten Hälfte, in Worten; leer, wo nichts da ist. */
  RB.haelften = function (t) {
    const h = t && t.haelften; if (!h) return "";
    if (t.sport === "rad") return `1. → 2. Hälfte: ${zahl(h.x1)} → ${zahl(h.x2)} W${isNum(h.h1) && isNum(h.h2) ? `, Puls ${zahl(h.h1)} → ${zahl(h.h2)}` : ""}`;
    if (t.sport === "lauf" && isNum(h.h1) && isNum(h.h2)) return `1. → 2. Hälfte: Puls ${zahl(h.h1)} → ${zahl(h.h2)} bei ${zahl(h.x1, 1)} → ${zahl(h.x2, 1)} km/h`;
    return "";
  };
  /** Tempo und Puls in den gespeicherten Abschnitten (nur Laufen, ab drei): { zeilen: [{ name, tempo, puls }], text } oder null. */
  RB.abschnitte = function (t) {
    const { RN } = dep();
    const S = (t.splits || []).filter((s) => isNum(s.pace) && isNum(s.hr));
    if (t.sport !== "lauf" || S.length < 3) return null;
    const min = (v) => Math.round(v / 60), name = (s) => (s.bis == null ? `ab Minute ${min(s.von)}` : `Minute ${min(s.von)}–${min(s.bis)}`);
    return { zeilen: S.map((s) => ({ name: name(s), tempo: RN.pace(s.pace), puls: zahl(s.hr) })),
      text: `Der Puls steigt über das Rennen von ${zahl(S[0].hr)} auf ${zahl(S[S.length - 1].hr)}${Math.abs(S[S.length - 1].pace - S[0].pace) <= 10 ? " bei fast gleichem Tempo" : ""}.` };
  };
  /** Gibt es etwas hinter «Abschnitte und Verlauf»? (Abschnitte, Hälften oder Sekundenwerte bei Laufen und Rad) */
  RB.hatVerlauf = (t) => !!t && (t.sport === "lauf" || t.sport === "rad");

  /** Einordnung der Läufe gegen das aktive Zonenprofil: { zeilen: [Text], fuss } oder null. */
  RB.einordnung = function (o, datumLang) {
    const { RN } = dep();
    if (!o) return null;
    const Z = [];
    if (o.tempo) {
      const t = o.tempo, s = t.gegen_lt2_s;
      Z.push(`Tempo ${RN.pace(t.pace_s)} /km${t.zone ? ` (${t.zone})` : ""}: ${s === 0 ? "genau auf" : `${Math.abs(s)} s/km ${s < 0 ? "schneller" : "langsamer"} als`} LT2 (${RN.pace(t.lt2_s)}), ${Math.abs(t.gegen_lt1_s)} s/km ${t.gegen_lt1_s < 0 ? "schneller" : "langsamer"} als LT1 (${RN.pace(t.lt1_s)})`);
    }
    if (o.puls) {
      const p = o.puls, rel = (d) => `${Math.abs(d)} ${d < 0 ? "unter" : "über"}`;
      Z.push(`Ø Puls ${zahl(p.hr)}${p.zone ? ` (${p.zone})` : ""}: ${rel(p.gegen_lt2)} dem Puls an LT2 (${p.lt2}), ${rel(p.gegen_lt1)} dem an LT1 (${p.lt1})`);
    }
    return { zeilen: Z, fuss: `Gegen das aktive Zonenprofil${o.gueltig_ab ? ` (gültig ab ${(datumLang || RB.datumLang)(o.gueltig_ab)})` : ""}, nicht gegen die Zonen am Renntag. Rennen und Test liegen unter verschiedenen Bedingungen (Aufregung, Ermüdung, Wetter, Strecke); der Puls im Rennen liegt bei gleichem Tempo meist höher als im Stufentest.` };
  };

  /** Teile eines Rennens aus mehreren Teilen als Zeilen (Triathlon): Sportart, Name der Aktivität, Zeit und Distanz. */
  RB.teilZeilen = function (r) {
    const { RN } = dep();
    return (r.teile || []).map((t, i) => ({ i, titel: RB.SPORT[t.sport] || t.typ || t.sport, sub: [t.name && !/\d\s*km/i.test(t.name) ? t.name : "", isNum(t.km) ? `${zahl(t.km, t.sport === "schwimm" ? 2 : 1)} km` : ""].filter(Boolean).join(" · "), rechts: RN.hms(t.zeit_s) }));
  };
  /** Quelle und Aufzeichnung: Zeilen, Hinweise und Notiz. { zeilen: [{ name, sub, wert }], hinweise, notiz, lokal } */
  RB.quelle = function (r, lokal) {
    const { RN } = dep(), z = [], o = r.offiziell;
    if (o) {
      z.push({ name: "Offizielle Zeit", sub: [o.liste ? "Rangliste " + o.liste : "", o.quelle ? "Quelle: " + o.quelle : ""].filter(Boolean).join(" · "), wert: RN.hms(o.zeit_s) });
      const g = RB.rang(r); if (g.rang) z.push({ name: "Platz gesamt", sub: "", wert: g.rang.replace(/^Rang /, "") }); if (g.kat) z.push({ name: "Kategorie", sub: "", wert: g.kat });
    }
    if (isNum(r.gesamt_s)) z.push({ name: "Aufzeichnung", sub: isNum(r.diff_s) && r.diff_s ? `${r.diff_s > 0 ? "+" : "−"}${RN.hms(Math.abs(r.diff_s))} gegen die offizielle Zeit` : "", wert: RN.hms(r.gesamt_s) });
    (r.uebergaenge_s || []).forEach((s, i) => z.push({ name: i === 0 ? "Übergang T1" : "Übergang T2", sub: "", wert: RN.hms(s) }));
    z.push({ name: "Aktivitäten", sub: "Aus deinen Garmin-Aufzeichnungen", wert: String((r.teile || []).length) });
    const hinweise = (r.hinweise || []).slice();
    if (o && isNum(r.gesamt_s)) hinweise.push("Die Aufzeichnung kann um Sekunden bis Minuten von der offiziellen Zeit abweichen.");
    return { zeilen: z, hinweise, notiz: r.notiz || "", lokal: !!lokal };
  };

  /** Eine Reihe (gleicher Wettkampf über die Jahre) als Zeilen je Teilnahme, neueste zuerst; Unterschiede zum Rennen davor in Klammern. */
  RB.serieZeilen = function (s) {
    const { RN } = dep();
    return s.zeilen.slice().reverse().map((z) => {
      const d = z.diff || {}, t = [];
      if (isNum(z.km)) t.push(`${zahl(z.km, 1)} km${isNum(d.km) && d.km ? ` (${vz(d.km, 1)})` : ""}`);
      if (isNum(z.hr)) t.push(`Ø Puls ${zahl(z.hr)}${isNum(d.hr) && d.hr ? ` (${vz(d.hr, 0)})` : ""}`);
      if (isNum(z.np)) t.push(`NP ${zahl(z.np)} W${isNum(d.np) && d.np ? ` (${vz(d.np, 0)})` : ""}`);
      else if (isNum(z.kmh)) t.push(`${zahl(z.kmh, 1)} km/h${isNum(d.kmh) && d.kmh ? ` (${vz(d.kmh, 1)})` : ""}`);
      if (isNum(z.platz)) t.push(`Rang ${zahl(z.platz)}${isNum(z.von) ? " von " + zahl(z.von) : ""}`);
      const off = isNum(z.off_s);
      return { id: z.id, titel: `${RB.datumLang(z.datum)}`, sub: t.join(" · "), rechts: off ? RN.hms(z.off_s) : RN.hms(z.gesamt_s), art: off ? "offiziell" : "Aufzeichnung" };
    });
  };
  RB.serieInfo = (s) => `${s.zeilen.length} Teilnahmen · gleicher Wettkampf über die Jahre`;
  RB.serieHinweis = (s) => `${s.strecken_verschieden ? "Die Strecken sind verschieden lang: Zeit und Distanz sind nicht direkt vergleichbar. Aussagekräftig sind Puls und Leistung nur bei gleicher Strecke und ähnlichen Bedingungen. " : ""}Die Zahlen in Klammern zeigen den Unterschied zum vorherigen Rennen der Reihe.`;

  /** Formular: Anfangszustand für ein neues Rennen oder die Felder eines vorhandenen. */
  RB.formLeer = (heute) => ({ name: "", datum: heute, sport: "", aktivitaeten: [], serie: "", serie_name: "", notiz: "", off_zeit: "", off_platz: "", off_von: "", off_alt: null, gewaehlt: false });
  RB.formVon = function (r) {
    const { RN } = dep(), o = r.offiziell;
    return { name: r.name, datum: r.datum, sport: r.sport, aktivitaeten: (r.aktivitaeten || []).map(String), serie: r.serie || "", serie_name: r.serie_name || "", notiz: r.notiz || "", gewaehlt: true,
      off_zeit: o && isNum(o.zeit_s) ? RN.hms(o.zeit_s) : "", off_platz: o && isNum(o.platz) ? String(o.platz) : "", off_von: o && isNum(o.von) ? String(o.von) : "", off_alt: o || null };
  };

  if (node) module.exports = RB;
  if (typeof window !== "undefined") window.RB = RB;
})();
