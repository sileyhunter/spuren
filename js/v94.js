/* V9.4 (Auftrag V9 Woche wie Enduco, Etappe W3) planen-fluss-1.0: «Training planen» in Schritten wie Enduco – Sportart → Intensität → Workout → Dauer (ohne DOM).
   Die Intensität fasst die Arten der Vorlagen (V66.ARTEN, vorlagen-1.0) zusammen; angezeigt werden nur Stufen, für die die Sportart Vorlagen hat («was die Seite kennt»).
   Eine anaerobe Stufe gibt es nicht, weil keine Vorlage der Seite anaerob ist. Texte eigen. */
(function () {
  "use strict";
  const V94 = { VERSIONS: { fluss: "planen-fluss-1.0", stufen: "intensitaet-stufen-1.0" } };

  V94.STUFEN = [
    /* V9.61.0 z1-stufe-1.0: Z1 ganz oben (Silas: «eine Z1-Einheit gibt es nicht»). Nur Rad und Lauf haben Vorlagen dafür (rad_z1, lauf_z1); beim Schwimmen bleibt die Stufe weg.
       Seit V9.99.118 setzt die Wochenplanung Z1 und FatMax in der Grundlage-Rotation (V64.GRUND_REIHE), sonst nicht von selbst; die Tagesform (Coach) setzt Z1 weiter über das Flag z1 an der Einheit. */
    { k: "z1", name: "Z1 · Regeneration", zone: "z1", arten: ["z1"],
      text: "Sehr locker, die Beine spüren kaum etwas. Hilft zwischen harten Tagen." },
    { k: "grundlage", name: "Grundlage", zone: "z2", arten: ["grundlage", "lang", "technik", "aktivierung", "kraft", "mobility"],
      text: "Locker und lang, unter der ersten Schwelle. Baut die Ausdauer auf." },
    /* V9.18.0 intensitaet-stufen-1.0: Unterstufen wie in enduco; «unter» = Oberstufe (im Blatt eingerückt). Die Wochenplanung wählt sie nur in der Grundlage-Rotation (V64.GRUND_REIHE). */
    { k: "fatmax", name: "FatMax", zone: "fatmax", unter: "grundlage", arten: ["fatmax"],
      text: "Oberer Teil von Z2, nahe an LT1: viel Zeit im Fettstoffwechsel-Bereich und gut erholbar." },
    { k: "tempo", name: "Tempo · Schwelle", zone: "z3", arten: ["tempo", "schwelle", "renntempo", "koppel"],
      text: "Längere Blöcke bis knapp unter LT2 und im Renntempo." },
    { k: "sweet", name: "Sweet Spot", zone: "sweet", unter: "tempo", arten: ["sweet"],
      text: "Oberes Drittel von Z3, knapp unter LT2: viel Schwellenzeit bei überschaubarer Ermüdung." },
    { k: "vo2max", name: "VO2max", zone: "vo2", arten: ["vo2max"],
      text: "Kurze, harte Intervalle über der Schwelle." },
    { k: "test", name: "Test", zone: "z4", arten: ["test"],
      text: "Stufentest oder CSS-Test für deine Zonen." },
  ];
  /* V9.61.0 intensitaet-marke-1.0: Zone des Hauptteils einer Vorlage, abgeleitet aus ihren Abschnitten (teile = [[art, min], …]), nie geraten.
     Nicht zum Hauptteil zählen: Lauf-ABC und Pausen (keine Zone), die Abschnittsart z1 (Einrollen, Auslaufen, Trabpause) und, sobald die Vorlage einen Abschnitt ab Z3 hat,
     das Z2 davor, danach und dazwischen (Einrollen, Auslaufen, Erholung) – aber nur, wenn es höchstens 20 min sind und die harten Abschnitte mindestens so lang dauern
     (ein langes Z2 nach dem Sweet Spot bleibt Teil der Einheit). z1b (gleichmässig oberes Z1, die Z1-Vorlagen) ist ein Hauptteil.
     Regel: Zonen mit mindestens 20 % der zählenden Zeit; eine → «Z2»; mehrere → «tiefste + höchste» («Z2 + Z4»). Die Farbe ist die der höchsten Zone. */
  V94.ZONE_VON_ART = {
    z1:   { rang: 1,   kurz: "Z1",                  farbe: "z1" },
    z1b:  { rang: 1,   kurz: "Z1",                  farbe: "z1" },
    z2:   { rang: 2,   kurz: "Z2",                  farbe: "z2" },
    fatmax: { rang: 2.5, kurz: "Z2 oben (FatMax)",   farbe: "fatmax" },
    renntempo: { rang: 2, kurz: "Z2",                farbe: "z2" },        // «knapp unter LT1» (V64.ZNAME) = oberes Z2
    z3:   { rang: 3,   kurz: "Z3",                  farbe: "z3" },
    z3o:  { rang: 3.5, kurz: "Z3 oben (Sweet Spot)", farbe: "sweet" },
    css:  { rang: 4,   kurz: "Z4",                  farbe: "z4" },
    z4:   { rang: 4,   kurz: "Z4",                  farbe: "z4" },        // Aktivitäten draussen nach Puls (aktivitaet-intensitaet-1.0)
    vo2:  { rang: 5,   kurz: "Z5",                  farbe: "vo2" },
    test: { rang: 9,   kurz: "Test",                farbe: "neuro" },
  };
  V94.ZONE_ANTEIL_MIN = 0.2;           // eine Zone gehört zum Hauptteil ab 20 % der zählenden Zeit
  V94.ZONE_WARM_MAX = 20;              // Z2 vor/nach/zwischen harten Abschnitten gilt bis 20 min als Einrollen, Auslaufen oder Erholung
  /** → { text, kurz, farbe, plus, zonen: [{ art, kurz, rang, anteil }] } oder null (keine Abschnitte mit Zone, z. B. Kraft). */
  V94.zoneVon = function (teile) {
    if (!Array.isArray(teile)) return null;
    // Pausen zählen nie, gehören aber zur Länge des harten Teils (30/30: 30 s locker dazwischen)
    const L = teile.filter((t) => t && (V94.ZONE_VON_ART[t[0]] || t[0] === "pause") && +t[1] > 0).map((t) => ({ art: t[0], min: +t[1], rang: t[0] === "pause" ? 0 : V94.ZONE_VON_ART[t[0]].rang, zaehlt: t[0] !== "pause" }));
    if (!L.some((x) => x.zaehlt)) return null;
    if (L.some((x) => x.art !== "z1")) for (const x of L) if (x.art === "z1") x.zaehlt = false;
    const hart = (x) => x.rang >= 3, iA = L.findIndex(hart);
    if (iA >= 0) {
      let iZ = L.length - 1; while (!hart(L[iZ])) iZ--;
      const intens = L.slice(iA, iZ + 1).reduce((s, x) => s + x.min, 0), z2 = (a, b) => L.filter((x, i) => x.art === "z2" && i >= a && i <= b);
      const vor = z2(0, iA - 1), nach = z2(iZ + 1, L.length - 1), zw = z2(iA + 1, iZ - 1), sum = (A) => A.reduce((s, x) => s + x.min, 0);
      for (const [A, immer] of [[vor, false], [nach, false], [zw, true]]) if (immer || (sum(A) <= V94.ZONE_WARM_MAX && intens >= sum(A))) for (const x of A) x.zaehlt = false;
    }
    const je = new Map(); let summe = 0;
    for (const x of L) {
      if (!x.zaehlt) continue;
      const Z = V94.ZONE_VON_ART[x.art]; summe += x.min;
      const alt = je.get(Z.kurz) || { art: x.art, kurz: Z.kurz, rang: Z.rang, farbe: Z.farbe, min: 0 };
      alt.min += x.min; je.set(Z.kurz, alt);
    }
    if (!(summe > 0)) return null;
    const alle = [...je.values()].map((z) => Object.assign(z, { anteil: z.min / summe })).sort((a, b) => a.rang - b.rang);
    // 20 %-Schwelle mit kleiner Toleranz (19,99 % durch Rundung der Minuten zählt noch)
    let haupt = alle.filter((z) => z.anteil >= V94.ZONE_ANTEIL_MIN - 1e-9);
    if (!haupt.length) haupt = [alle.reduce((m, z) => (z.anteil > m.anteil ? z : m), alle[0])];
    // gleiche Zonenfamilie (Z2 und «Z2 oben (FatMax)», Z3 und «Z3 oben (Sweet Spot)») ergibt kein «+»; die tiefere Zone steht kurz («Z2 + Z3 oben (Sweet Spot)»)
    const fam = (z) => z.kurz.slice(0, 2), hoch = haupt[haupt.length - 1], tief = haupt.find((z) => fam(z) !== fam(hoch)) || hoch, plus = tief !== hoch;
    return { text: plus ? `${fam(tief)} + ${hoch.kurz}` : hoch.kurz, kurz: hoch.kurz, tiefKurz: fam(tief), rang: hoch.rang, rangTief: tief.rang, farbe: hoch.farbe, plus,
      zonen: alle.map((z) => ({ art: z.art, kurz: z.kurz, rang: z.rang, anteil: Math.round(z.anteil * 1000) / 1000 })) };
  };
  /** Marke einer ganzen Stufe aus den Marken ihrer Vorlagen (V94.zoneVon je Vorlage bei Standarddauer): die Zonenfamilie, die die meisten Vorlagen als Hauptteil haben (bei Gleichstand die höhere);
   *  haben alle Vorlagen dieser Familie dieselbe Zone, steht sie ganz («Z2 oben (FatMax)»), sonst nur die Familie («Z3»). Einzelne Ausreisser (eine Vorlage mit Z3-Steigerungen in der Grundlage) ändern die Marke der Stufe nicht. */
  V94.zoneStufe = function (liste) {
    const L = (liste || []).filter(Boolean); if (!L.length) return null;
    const fam = (z) => (z.kurz === "Test" ? "Test" : z.kurz.slice(0, 2)), je = new Map();
    for (const z of L) { const k = fam(z), a = je.get(k) || { k, n: 0, rang: 0, L: [] }; a.n++; a.rang = Math.max(a.rang, z.rang); a.L.push(z); je.set(k, a); }
    const F = [...je.values()].sort((a, b) => b.n - a.n || b.rang - a.rang)[0];
    const tief = F.L.reduce((m, z) => (z.rang < m.rang ? z : m), F.L[0]), gleich = F.L.every((z) => z.kurz === F.L[0].kurz);
    return { text: gleich ? F.L[0].kurz : F.k, farbe: gleich ? F.L[0].farbe : tief.farbe };
  };
  /** Stufe einer Vorlagen-Art (unbekannte Arten zählen zur Grundlage). */
  V94.stufeVon = (art) => (V94.STUFEN.find((s) => s.arten.includes(art)) || V94.STUFEN.find((s) => s.k === "grundlage")).k;     // V9.61.0: Z1 steht jetzt vorn, der Rückfall bleibt die Grundlage
  /** Stufen für eine Liste von Vorlagen (V66.vorlagen): nur die mit Vorlagen, in der Reihenfolge oben; je Stufe { ...stufe, vorlagen, min, max }. */
  V94.stufen = function (vorlagen) {
    const out = [];
    for (const s of V94.STUFEN) {
      const L = (vorlagen || []).filter((v) => V94.stufeVon(v.art) === s.k);
      if (!L.length) continue;
      out.push(Object.assign({}, s, { vorlagen: L, min: Math.min(...L.map((v) => v.min)), max: Math.max(...L.map((v) => v.max)) }));
    }
    return out;
  };
  /** Minutenachse unter dem Profil: Striche alle 15 min (bis 90 min), 30 min (bis 3 h), sonst 60 min; → [{ min, pct }] mit 0 und ohne das Ende. */
  V94.achse = function (dauer) {
    if (!(dauer > 0)) return [];
    const schritt = dauer <= 90 ? 15 : dauer <= 180 ? 30 : 60, out = [];
    for (let m = 0; m < dauer - schritt * 0.4; m += schritt) out.push({ min: m, pct: Math.round((m / dauer) * 1000) / 10 });
    return out;
  };

  if (typeof module !== "undefined" && module.exports) module.exports = V94;
  if (typeof window !== "undefined") window.V94 = V94;
})();
