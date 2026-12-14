/* Ironman Notebook – V9.15.0 planer-schlank-1.0 (Outdoor O2, übernimmt Routen 7.3 «Planer übersichtlicher»).
 * Der Planer öffnet schlank: Sportleiste (Skitour · Wandern · Laufen ▾ · Rad ▾), Tippen setzt Punkte, unten eine Leiste mit km · ↑ · ↓ · Zeit und
 * ↶ · Details ▾ · ⋯ · Fertig. Alles Bisherige steht unverändert unter «Details»; «⋯» enthält Punkt, Umkehren, Rundtour, Training → Route,
 * Rückgängig, Alle Punkte löschen, Neu. Die Zustimmung zu BRouter, swisstopo und Open-Meteo wird einmal gebündelt gefragt.
 * Dieser Teil ist rein (läuft auch in Node, tests/test_v9150.cjs): Sportgruppen, zuletzt benutzte Sportart, Zustimmungs-Bündel, Magnet, Leiste, Name.
 * Die Verdrahtung steht in js/routen-ui.js, die Oberfläche prüft tools/durchklick_planer.py. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.PS = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const ZEIT = typeof module === "object" && module.exports ? require("./zeit.js") : (typeof window !== "undefined" ? window : globalThis).ZEIT;   // V9.29.0 zeitformat-1.0
  const PS = { VERSION: "planer-schlank-1.0", VERSIONEN: { planer: "planer-schlank-1.0", sportleiste: "sportleiste-1.0", zustimmung: "zustimmung-buendel-1.0", magnet: "magnet-1.0", folgen: "wegen-folgen-1.0", leiste: "planer-leiste-1.0", fertig: "fertig-1.0", blatt: "blatt-hoehe-1.0" } };
  const isNum = (v) => typeof v === "number" && isFinite(v);

  /* Sportleiste: vier Knöpfe, Laufen und Rad klappen auf */
  PS.GRUPPEN = [
    { id: "skitour", label: "Skitour", sportarten: ["skitour"], standard: "skitour" },
    { id: "wandern", label: "Wandern", sportarten: ["wandern"], standard: "wandern" },
    { id: "laufen", label: "Laufen", sportarten: ["laufen", "trail"], standard: "laufen" },
    { id: "rad", label: "Rad", sportarten: ["rennrad", "gravel", "mtb"], standard: "rennrad" },
  ];
  PS.gruppe = (id) => PS.GRUPPEN.find((g) => g.id === id) || null;
  PS.gruppeVon = (sport) => PS.GRUPPEN.find((g) => g.sportarten.includes(sport)) || null;
  PS.klappt = (g) => !!g && g.sportarten.length > 1;
  PS.alleSportarten = () => PS.GRUPPEN.reduce((a, g) => a.concat(g.sportarten), []);
  /** Zuletzt benutzte Sportart; beim ersten Mal (Restaufgaben 14.12.2026, start-sport-1.0) die Sportart des Plans von heute, sonst Rennrad (vorher Skitour).
   *  `gueltig` = Liste der Sportarten, die RT.SPORTS kennt; `planSport` = Ergebnis von PS.planSport. */
  PS.startSport = function (gemerkt, gueltig, planSport) {
    const ok = (s) => typeof s === "string" && PS.alleSportarten().includes(s) && (!gueltig || gueltig.includes(s));
    return ok(gemerkt) ? gemerkt : ok(planSport) ? planSport : ok("rennrad") ? "rennrad" : "skitour";
  };
  /** Sportart des ersten Plan-Eintrags von heute, der eine Strecke braucht: rad → rennrad, lauf → laufen, wandern → wandern, ski → skitour; Schwimmen, Kraft und Sonstiges haben keine Strecke (null). */
  PS.PLAN_ZU_PLANER = { rad: "rennrad", lauf: "laufen", wandern: "wandern", ski: "skitour" };
  PS.planSport = function (planned, heuteISO) {
    const e = (Array.isArray(planned) ? planned : []).find((p) => p && p.date === heuteISO && PS.PLAN_ZU_PLANER[p.sport]);
    return e ? PS.PLAN_ZU_PLANER[e.sport] : null;
  };
  /** Welche Sportart gilt nach einem Tipp auf den Gruppenknopf `gid`? Ist die aktuelle schon in der Gruppe, bleibt sie; sonst die gemerkte der Gruppe, sonst der Standard. */
  PS.nachGruppenTipp = function (gid, aktuell, gemerktJeGruppe) {
    const g = PS.gruppe(gid); if (!g) return aktuell;
    if (g.sportarten.includes(aktuell)) return aktuell;
    const m = gemerktJeGruppe && gemerktJeGruppe[gid];
    return g.sportarten.includes(m) ? m : g.standard;
  };

  /* Zustimmung: einmal gebündelt (BRouter = Wegnetz, swisstopo = Skitourenrouten, Open-Meteo = Wetter) */
  PS.DIENSTE = ["routing", "skirouten", "wetter"];
  PS.SATZ = "Zum Planen gehen Koordinaten an BRouter, swisstopo und Open-Meteo.";
  /** «Nur von Hand» ist gewählt: einmal entschieden und seither kein Dienst erlaubt. Das ist der einzige bleibende Zustand des Magneten. */
  PS.istNurHand = (consent) => { const c = consent || {}; return !!c.buendel_am && !PS.DIENSTE.some((k) => c[k]); };
  /** Muss das Bündel noch gefragt werden? Nein, sobald Silas etwas entschieden hat (auch früher einzeln erteilt) oder «Nur von Hand» gewählt ist. */
  PS.buendelOffen = (consent) => { const c = consent || {}; return !c.buendel_am && !PS.DIENSTE.some((k) => c[k]); };
  PS.erlauben = (consent, jetzt) => {
    const c = Object.assign({}, consent || {}), t = jetzt || new Date().toISOString();
    for (const k of PS.DIENSTE) { c[k] = true; c[k + "_am"] = t; }
    c.buendel_am = t;
    return c;
  };
  /** «Nur von Hand»: alle drei Dienste aus (Widerruf), Magnet aus. */
  PS.nurVonHand = (consent, jetzt) => {
    const c = Object.assign({}, consent || {});
    for (const k of PS.DIENSTE) c[k] = false;
    c.buendel_am = jetzt || new Date().toISOString();
    return c;
  };
  PS.einzeln = (consent, dienst, an, jetzt) => {
    if (!PS.DIENSTE.includes(dienst)) return Object.assign({}, consent || {});
    const c = Object.assign({}, consent || {});
    c[dienst] = !!an; if (an) c[dienst + "_am"] = jetzt || new Date().toISOString();
    return c;
  };
  PS.DIENST_TEXT = {
    routing: { name: "Wegnetz (BRouter)", wohin: "brouter.de", was: "gesetzte Punkte (nur Koordinaten)" },
    skirouten: { name: "Skitourenrouten (swisstopo)", wohin: "api3.geo.admin.ch", was: "ein Rechteck um deine Punkte (Schweizer Koordinaten)" },
    wetter: { name: "Wetter (Open-Meteo)", wohin: "open-meteo.com", was: "Stützpunkte der Route und die geplanten Zeiten" },
  };
  PS.anzahlErlaubt = (consent) => PS.DIENSTE.filter((k) => consent && consent[k]).length;

  /* Magnet: an = Linie rastet auf Wege bzw. Skitourenrouten ein (mit Zustimmung); aus = gerade Linie von Hand (hand-1.0, gekennzeichnet).
     Gilt je Sitzung; bleibend ist nur «Nur von Hand». Beim Start: an, ausser «Nur von Hand» ist gewählt. */
  PS.magnetStart = (nurHand) => !nurHand;
  /** Beschriftung des Schalters (V9.41.0 wegen-folgen-1.0, Silas 25.11.2026): sagt je Sportart, was er tut. Die Kennung `magnet-1.0` und die Logik bleiben. */
  PS.FOLGEN = { skitour: "Skirouten folgen", wandern: "Wanderwegen folgen", laufen: "Wegen folgen", trail: "Wegen folgen", rennrad: "Strassen folgen", gravel: "Wegen folgen", mtb: "Trails folgen" };
  PS.folgenText = (sport) => PS.FOLGEN[sport] || "Wegen folgen";
  /** Braucht der Magnet für diese Sportart eine Zustimmung, die fehlt? (Skitour: Skitourenrouten; sonst Wegnetz) */
  PS.magnetBrauchtZustimmung = (sport, consent) => { const c = consent || {}; return sport === "skitour" ? !c.skirouten : !c.routing; };

  /* Untere Leiste: km · ↑ · ↓ · Zeit */
  const dez = (n, d) => Number(n).toLocaleString("de-CH", { minimumFractionDigits: d, maximumFractionDigits: d }).replace(/\./g, ",").replace(/^-/, "−");   // V9.99.50 zahlenformat-1.0
  PS.zeit = (s) => (!isNum(s) || s < 0 ? null : ZEIT.hms(s));   // V9.79.0 zeitformat-2.0 (wie enduco: «1 h 18 min»)
  PS.leiste = function (r) {
    if (!r || !isNum(r.laenge_m)) return null;
    const km = r.laenge_m / 1000;
    return { km: dez(km, km < 10 ? 2 : 1), auf: isNum(r.auf_m) ? dez(Math.round(r.auf_m), 0) : "–", ab: isNum(r.ab_m) ? dez(Math.round(r.ab_m), 0) : "–", zeit: PS.zeit(r.zeit_s) || "–" };
  };
  PS.leisteText = (l) => (l ? `${l.km} km · ↑ ${l.auf} m · ↓ ${l.ab} m · ${l.zeit}` : "");

  /* Fertig: speichert sofort unter «Sportart Datum» (kein Namensdialog); ein eigener Name bleibt */
  PS.name = (eingabe, sportLabel, datumCH) => { const n = String(eingabe || "").trim(); return n || `${sportLabel} ${datumCH}`; };
  /** Was zeigt der Planer nach «Fertig»? */
  PS.fertigText = (name, route, fehler) => (route ? `«${name}» ist unter «Meine Routen» gespeichert (mit Linie, auch offline).` : `«${name}» als Entwurf gespeichert (nur Wegpunkte, ${fehler ? "Routing fehlgeschlagen" : "noch nicht geroutet"}).`);

  /* ⋯-Menü: feste Reihenfolge der Einträge (die Knöpfe behalten ihre Kennungen) */
  PS.MENUE = [
    { id: "rp-add", text: "Punkte setzen" }, { id: "rp-rev", text: "Route umkehren" }, { id: "rp-loop", text: "Hin und zurück" },
    { id: "rp-tr", text: "Training → Route" }, { id: "rp-undo", text: "Rückgängig" }, { id: "rp-clear", text: "Alle Punkte löschen" }, { id: "rp-new", text: "Neu" },
    { id: "rp-del", text: "Gespeicherte Route löschen" },   // V9.44.4 route-loeschen-1.0: nur sichtbar, wenn die Route gespeichert ist
  ];
  PS.LOESCHEN = "route-loeschen-1.0";

  /* Höhe: Ohne «Details» passt sich der Planer dem Inhalt an, mit «Details» gelten die drei Blatthöhen wie bisher */
  PS.SHEET_KOMPAKT = "kompakt";

  /* V9.28.1 blatt-hoehe-1.0 (K1 im Prüfbericht vom 1.12.2026): Das kleine Blatt war fest 200 px hoch – Hinweiszeile und «Magnet» wurden abgeschnitten
   * (mit Home-Balken blieben 49 von 140 px sichtbar). Jetzt ist es so hoch wie sein Inhalt: Griff + Sportleiste + Hinweiszeile (und was gerade
   * Wichtiges darunter steht: Wegwahl-Frage, Statusmeldung) + Fuss samt Home-Balken. Gemessen wird in js/routen-ui.js (messeMin), gerechnet hier. */
  PS.BLATT = { halb: 0.54, ganz: 6, kleinsteMin: 120, ersatzMin: 200 };
  /** Die drei Blatthöhen in px bei Kartenhöhe H. `inhalt` = gemessene Höhe von Griff + Wichtigem + Fuss (fehlt sie, gilt der Ersatzwert 200 px).
   *  Das kleine Blatt wird nie höher als das halbe und nie niedriger als 120 px; das ganze lässt oben 6 px frei (wie bisher). */
  PS.blattHoehen = function (H, inhalt) {
    if (!isNum(H) || H <= 0) return null;
    const half = Math.round(H * PS.BLATT.halb), full = Math.round(H - PS.BLATT.ganz);
    const roh = isNum(inhalt) && inhalt > 0 ? Math.ceil(inhalt) : PS.BLATT.ersatzMin;
    return { min: Math.max(PS.BLATT.kleinsteMin, Math.min(roh, half)), half, full };
  };
  /** Beim Loslassen rastet das Blatt auf die nächstgelegene der drei Höhen ein (bei Gleichstand die kleinere). */
  PS.naechsteStufe = function (hgt, z) {
    if (!z || !isNum(hgt)) return "half";
    let best = "min";
    for (const s of ["half", "full"]) if (Math.abs(z[s] - hgt) < Math.abs(z[best] - hgt)) best = s;
    return best;
  };
  return PS;
});
