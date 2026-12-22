/* V7.8 (Auftrag V7.3, Etappe 4, Teil 1): Kalender als durchlaufende Liste mit Zwei-Wochen-Raster (kalender-4.0) und Trainingsstatus je Tag
   (trainingsstatus-1.0). Ohne DOM; im Browser window.V78, in Node require("./v78.js").

   trainingsstatus-1.0 (wie die Vorlage enduco: Ermüdung ÷ Fitness): Verhältnis der kurzfristigen zur langfristigen Last (ATL ÷ CTL desselben Modells
   wie Fitness und Ermüdung, pmc-2.1). Stufen als Orientierung (eigene Festlegung, angelehnt an das Verhältnis akuter zu chronischer Last, das als
   Verletzungsmarker umstritten ist): unter 0,8 wenig Last, 0,8–1,3 üblich, 1,3–1,5 hoch, über 1,5 sehr hoch. Ohne Fitness ab 1 keine Zahl.

   zyklus-1.0 (V7.9, Etappe 4 Teil 2, Vorlage «Zyklus»): vier Karten je Woche aus Seitendaten. Bereich der Wochenlast = TL ≈ des Wochenvorschlags
   ± 7,5 % (eigene Festlegung; die Vorlage nennt einen «optimalen Bereich», ohne zu sagen, wie sie ihn rechnet). Verteilung locker/mittel/hart wie
   tid-1.0 (nur Rad und Laufen, nach den Zielen der Abschnitte). Fokus = Minuten je Zone aus den Abschnitten aller geplanten Einheiten (ohne Pausen).

   fitness-prognose-1.0: Fitness wie pmc-2.1 (x += (Last − x) ÷ 42 je Tag) ab dem Stand zu Beginn von heute, fortgeschrieben mit der geplanten Last je
   Tag – Mein Plan bis drei Wochen voraus wie das Tagesblatt (TL ≈; Einheiten ohne TL ≈, z. B. Tests oder Schwimmen ohne CSS-Test, mit Dauer × deiner
   Last pro Stunde der Sportart, basis-1.1), danach die Wochenstunden der Steigerung (steigerung-1.0) × deine Last pro Stunde je Sportart gleichmässig
   auf die Tage verteilt. Band = dieselbe Rechnung mit 7,5 % weniger bzw. mehr Last. Ein Modell, keine Vorhersage.

   bearbeiten-1.0 (V7.9, Vorlage «Bearbeiten»): Bearbeiten als Modus. Jede Änderung (V66.aendern) geht in einen Entwurf je Woche (V64UI.entwurf) mit
   Verlauf für ↶/↷; gespeichert wird erst mit ✓, ✕ verwirft. Einheiten am Griff auf einen anderen Tag derselben Woche ziehen (oder den Griff antippen
   und den Tag wählen); Schloss je Einheit und je Tag; ✨ «Woche anpassen?» verteilt um die gesperrten herum neu (V66 «anpassen»). Nie an Garmin,
   solange der Entwurf offen ist; Werkzeuge, die direkt speichern (Draussen planen, Planeinstellungen, Verfügbarkeit der Woche), warten bis danach.
   bearbeiten-1.1 (V9.3.2, Silas 22.11.: «bearbeiten lässt sich die Woche nicht»): folgt in der laufenden Woche kein Tag mehr (Sonntag), beginnt Bearbeiten
   mit der Woche danach (V78.bearbeitenAb) – wie die Vorlage am Sonntagabend; den heutigen Tag ändert das Tagesblatt; «Tag sperren» steht im Tagesblatt
   hinter «…» (kein Schloss mehr im Tageskopf); ✨ fragt «Anpassen oder neu berechnen?» – «Neu» = Stufe 2 von alles-neu-1.0 (nur Gesperrtes bleibt).

   kalender-4.3 (V9.5.1, Silas 23.11.: «nicht eine Stufe oben und unten, sondern fliessend»): das Raster folgt beim Ziehen dem Finger Pixel für Pixel – die Wochen
   des Monats klappen um die gewählte Woche auf (V78.ziehFenster); beim Loslassen rastet es weich auf der nächsten Stellung ein (1 Woche, 2 Wochen, Monat; ein schneller
   Wisch geht zur nächsten in seiner Richtung, V78.ziehZiel).
   kalender-4.2 (V9.3.2, Vorlage Aufnahme 22.11. 23:06): den Griff unter dem Raster ziehen – nach unten mehr Wochen (1 → 2 → Monat), nach oben weniger;
   antippen wechselt zwischen zwei Wochen und dem Monat; gilt für Liste und Zyklus. Die Monatsansicht als eigener Knopf entfällt (der Monat ist der Griff).

   tagesblatt-2.0 (V7.10, Vorlage «Tagesblatt», Oberfläche in js/v66-ui.js): Kopf mit Fitness, Ermüdung, Status und Form (Erklärung hinter «i»), die Einheiten wie im
   Kalender, Zeilen «Training hinzufügen ›» und «Eigene Aktivität planen ›» (eigene-aktivitaet-1.0 in js/v66.js), Verfügbarkeit des Tages direkt im Blatt (Sportarten
   und Regler 0–8 h, ganz rechts «offen», sofort gespeichert), Krafttraining, unten klein «Tag sperren» und Garmin. */
(function (root, factory) {
  const node = typeof module === "object" && module.exports;
  const V78 = factory();
  if (node) module.exports = V78;
  if (root) root.V78 = V78;
})(typeof window !== "undefined" ? window : null, function () {
  "use strict";
  const ZEIT = typeof module === "object" && module.exports ? require("./zeit.js") : window.ZEIT;   // V9.29.0 zeitformat-1.0
  const FKK = () => (typeof module === "object" && module.exports ? require("./formkurve.js") : (typeof window !== "undefined" ? window : self).FK);   // fitness-kern-1.0: gemeinsamer Kern der Fitness-Rekursion
  const V78 = { VERSIONS: { kalender: "kalender-4.3", status: "trainingsstatus-1.0", zyklus: "zyklus-1.0", prognose: "fitness-prognose-1.0", bearbeiten: "bearbeiten-1.1", tagesblatt: "tagesblatt-2.0" } };
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const pd = (s) => new Date(s + "T12:00:00Z");
  const iso = (d) => d.toISOString().slice(0, 10);
  const add = (s, n) => { const d = pd(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
  V78.montag = (s) => add(s, -((pd(s).getUTCDay() + 6) % 7));
  /** V9.35.0 (B7): Garmin-Aktivität «Jagd» unter 5 min (versehentlich gestartet): im Kalender nicht gezeigt; auf der Karte und in den Daten bleibt sie. */
  V78.JAGD_KURZ_S = 300;
  V78.versteckt = (a) => !!a && a.sport === "andere" && /hunting|jagd/i.test(String(a.typ || "") + " " + String(a.name || "")) && isNum(a.dur) && a.dur < V78.JAGD_KURZ_S;
  /** bearbeiten-1.1: Montag der Woche, mit der Bearbeiten beginnt – die gewünschte (frühestens die laufende); folgt in der laufenden nach heute kein Tag
   *  mehr (Sonntag: zu verschieben gibt es dort nichts, den heutigen Tag ändert das Tagesblatt), die Woche danach. wunsch = Tag oder Montag. */
  V78.bearbeitenAb = function (wunsch, heute) {
    const m0 = V78.montag(heute);
    let m = V78.montag(wunsch || heute); if (m < m0) m = m0;
    if (m === m0 && add(m0, 6) <= heute) m = add(m, 7);
    return m;
  };
  const TAG = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
  const MON = ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sept.", "Okt.", "Nov.", "Dez."];
  const MONAT = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];

  /* ---------------- Trainingsstatus (trainingsstatus-1.0) ---------------- */
  V78.STUFEN = [[0.8, "wenig", "wenig Last"], [1.3, "ueblich", "üblich"], [1.5, "hoch", "hoch"], [Infinity, "sehr", "sehr hoch"]];
  /** Ermüdung ÷ Fitness, auf zwei Stellen; ohne Fitness ab 1 null. */
  V78.status = (fitness, ermuedung) => (isNum(fitness) && fitness >= 1 && isNum(ermuedung) && ermuedung >= 0 ? Math.round((ermuedung / fitness) * 100) / 100 : null);
  /** Stufe eines Status: { k, text, anteil (0–1 auf der Skala bis 2) }. */
  V78.stufe = function (s) {
    if (!isNum(s)) return null;
    const x = V78.STUFEN.find(([g]) => s < g) || V78.STUFEN[V78.STUFEN.length - 1];
    return { k: x[1], text: x[2], anteil: Math.max(0, Math.min(1, s / 2)) };
  };
  /** Veränderung zum Vortag (gerundet) und Text mit Vorzeichen. */
  V78.delta = (heute, vortag, stellen) => {
    if (!isNum(heute) || !isNum(vortag)) return null;
    const f = Math.pow(10, stellen || 0), d = Math.round((heute - vortag) * f) / f;
    return { d, text: (d > 0 ? "+" : d < 0 ? "−" : "±") + String(Math.abs(d)).replace(".", ",") };
  };

  /* ---------------- Kalender (kalender-4.0) ---------------- */
  /** Wochen (Montage) für die durchlaufende Liste: vor Wochen zurück und nach Wochen voraus ab der Woche von heute. */
  V78.wochen = function (heute, vor, nach) {
    const mo = V78.montag(heute), out = [];
    for (let i = -(vor || 0); i <= (nach || 0); i++) out.push(add(mo, 7 * i));
    return out;
  };
  /** Raster: n Wochen ab der Woche von ds (2 = zusammengeklappt, 6 = Monat), je Woche Montag und Tage. */
  V78.raster = function (ds, n) {
    const mo = V78.montag(ds), out = [];
    for (let w = 0; w < (n || 2); w++) { const m = add(mo, 7 * w); out.push({ montag: m, tage: Array.from({ length: 7 }, (_, i) => add(m, i)) }); }
    return out;
  };
  /** kalender-4.3: Wochen, die beim Ziehen bereitstehen – der Monat von ds und dazu die Woche von ds und die nächste (für 1 und 2 Wochen). */
  V78.ziehRaster = function (ds) {
    const M = V78.monatsRaster(ds), mo = V78.montag(ds), von = M[0].montag < mo ? M[0].montag : mo, nx = add(mo, 7), bis = M[M.length - 1].montag > nx ? M[M.length - 1].montag : nx;
    return V78.raster(von, Math.round((pd(bis) - pd(von)) / 6048e5) + 1);
  };
  /**
   * kalender-4.3: sichtbares Fenster beim Ziehen. g = { t1, b1, b2, tM, bM } (Oberkante der gewählten Woche, Unterkante dieser und der nächsten Woche, Ober- und
   * Unterkante des Monats, je in px im Raster), h = gewünschte Höhe. Bis zwei Wochen wächst das Fenster nach unten; darüber klappen die übrigen Wochen des Monats
   * gleichmässig nach oben und unten auf, bis der ganze Monat steht. → { top, hoehe } (hoehe begrenzt auf eine Woche … Monat).
   */
  V78.ziehFenster = function (g, h) {
    const H1 = g.b1 - g.t1, H2 = g.b2 - g.t1, HM = Math.max(g.bM - g.tM, H2 + 1);
    const hoehe = Math.max(H1, Math.min(HM, h));
    if (hoehe <= H2) return { top: g.t1, hoehe };
    const f = (hoehe - H2) / (HM - H2);
    return { top: g.t1 + (g.tM - g.t1) * f, hoehe };
  };
  /** kalender-4.3: Stellung beim Loslassen – die nächste; ein schneller Wisch (|v| ≥ 0,5 px/ms) die nächste in seiner Richtung. → 1 | 2 | "monat" */
  V78.ziehZiel = function (g, h, v) {
    const S = [[1, g.b1 - g.t1], [2, g.b2 - g.t1], ["monat", Math.max(g.bM - g.tM, g.b2 - g.t1 + 1)]];
    if (Math.abs(v || 0) >= 0.5) {
      const L = v > 0 ? S.filter((s) => s[1] > h + 1) : S.filter((s) => s[1] < h - 1).reverse();
      if (L.length) return L[0][0];
    }
    return S.reduce((a, b) => (Math.abs(b[1] - h) < Math.abs(a[1] - h) ? b : a))[0];
  };
  /** Raster als Monat: die Wochen, die den Monat von ds berühren (vier bis sechs). */
  V78.monatsRaster = function (ds) {
    const d = pd(ds), erster = iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1))), letzter = iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)));
    const out = []; for (let m = V78.montag(erster); m <= letzter; m = add(m, 7)) out.push({ montag: m, tage: Array.from({ length: 7 }, (_, i) => add(m, i)) });
    return out;
  };
  V78.tagText = (ds) => { const d = pd(ds); return `${TAG[d.getUTCDay()]}, ${d.getUTCDate()}. ${MON[d.getUTCMonth()]}`; };
  V78.monatText = (ds) => { const d = pd(ds); return `${MONAT[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
  V78.bereichText = (mo) => { const a = pd(mo), b = pd(add(mo, 6)); return a.getUTCMonth() === b.getUTCMonth() ? `${a.getUTCDate()}.–${b.getUTCDate()}. ${MON[b.getUTCMonth()]}` : `${a.getUTCDate()}. ${MON[a.getUTCMonth()]} – ${b.getUTCDate()}. ${MON[b.getUTCMonth()]}`; };
  /** Kopf einer Woche: «Phase | Wochenart» (Vorlage «Build | Belastung 3»), ohne Angaben nur die Phase oder «Woche». */
  V78.wochenTitel = (phase, art) => [phase || null, art && art.text ? art.text : null].filter(Boolean).join(" | ") || "Woche";
  /** Zeile «1:52 h · ≈ 47,6 km · TL ≈ 101» einer Einheit aus Dauer (min) und Schätzung (V66.schaetzung). */
  V78.zeile = function (min, S) {
    const T = [];
    if (isNum(min)) T.push(ZEIT.min(Math.round(min)));
    if (S && isNum(S.km) && S.km > 0) T.push(`≈ ${String(Math.round(S.km * 10) / 10).replace(".", ",")} km`);
    if (S && isNum(S.tl)) T.push(`TL ≈ ${S.vollstaendig === false ? "mind. " : ""}${S.tl}`);
    return T.join(" · ");
  };
  /** Was ein leerer Tag ist: Kein Training laut Verfügbarkeit, sonst Ruhetag (vergangene Tage ohne Plan: frei). */
  V78.leer = function (v, vorbei) {
    if (vorbei) return { art: "frei", text: "frei" };
    if (v && (v.min === 0 || (Array.isArray(v.sport) && !v.sport.length && !(v.draussen && v.draussen.length)))) return { art: "kein", text: "Kein Training" };
    return { art: "ruhe", text: "Ruhetag" };
  };

  /* ---------------- Zyklus (zyklus-1.0) ---------------- */
  V78.SPANNE = 0.075;
  /** Bereich [tief, hoch] um eine Wochenlast (TL ≈ des Vorschlags ± 7,5 %); ohne Last null. */
  V78.bereich = (tl, spanne) => (isNum(tl) && tl > 0 ? [Math.round(tl * (1 - (isNum(spanne) ? spanne : V78.SPANNE))), Math.round(tl * (1 + (isNum(spanne) ? spanne : V78.SPANNE)))] : null);
  /** Wo eine Zahl zum Bereich liegt: "unter", "im", "ueber" (ohne Bereich null). zyklus-mind-1.0 (V9.99.34): ist x nur eine Untergrenze (offen = «mind.», Einheiten ohne TL ≈),
   *  ist sicher nur «ueber»; sonst "offen" (zu früh für «unter» oder «im»). */
  V78.lage = (x, b, offen) => (!b || !isNum(x) ? null : offen ? (x > b[1] ? "ueber" : "offen") : x < b[0] ? "unter" : x > b[1] ? "ueber" : "im");
  /** Minuten locker/mittel/hart der Einheiten (tid-1.0: nur Rad und Laufen). Einheiten ohne «minuten» aus ihren Abschnitten über DREI (Zone → Bereich). */
  V78.drei = function (einheiten, DREI) {
    const z = { locker: 0, mittel: 0, hart: 0 };
    for (const e of einheiten || []) {
      if (!e || (e.sport !== "rad" && e.sport !== "lauf") || e.art === "draussen") continue;
      if (e.minuten && ["locker", "mittel", "hart"].every((k) => isNum(e.minuten[k]))) { for (const k of ["locker", "mittel", "hart"]) z[k] += e.minuten[k]; continue; }
      for (const x of e.teile || []) { const b = Array.isArray(x) && DREI ? DREI[x[0]] : null; if (b && isNum(x[1])) z[b] += x[1]; }
    }
    const s = z.locker + z.mittel + z.hart;
    return Object.assign(z, { summe: s, anteil: s ? { locker: z.locker / s, mittel: z.mittel / s, hart: z.hart / s } : null });
  };
  /** Fokus: Minuten je Zone aus den Abschnitten aller Einheiten (ohne Pausen und Abschnitte ohne Ziel), absteigend → [[zone, min], …]. */
  V78.fokus = function (einheiten) {
    const m = new Map();
    for (const e of einheiten || []) for (const x of (e && e.teile) || []) {
      if (!Array.isArray(x) || !isNum(x[1]) || x[1] <= 0 || ["pause", "ohne", "offen", "test", "abc"].includes(x[0])) continue;   // Lauf-ABC ohne Zone
      m.set(x[0], (m.get(x[0]) || 0) + x[1]);
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
  };

  /* ---------------- Bearbeiten (bearbeiten-1.0): Entwurf je Woche mit Verlauf ---------------- */
  /** gespeichert(mo) → gespeicherter Eintrag der Woche (oder null); geaendert() wird nach jeder Änderung des Entwurfs gerufen (Zwischenspeicher leeren).
   *  Solange aktiv, gilt für jede Woche mit Entwurf dessen Stand (hat/eintrag); neu() verwirft Schritte nach einem ↶. */
  V78.entwurf = function (gespeichert, geaendert) {
    // V9.2 woche-einstellen-1.0: dazu eine Überlagerung der Verfügbarkeit (vf-…-Einträge), die nur im Entwurf gilt, mit ✓ gespeichert und mit ✕ verworfen
    // wird; jeder Schritt hält sie vorher und nachher fest (↶/↷ nehmen Woche und Verfügbarkeit zusammen zurück)
    const S = { aktiv: false, wochen: new Map(), verlauf: [], pos: 0, vf: new Map() }, fertig = () => { if (geaendert) geaendert(); };
    const leer = () => { S.wochen = new Map(); S.verlauf = []; S.pos = 0; S.vf = new Map(); fertig(); };
    const gleich = (a, b) => JSON.stringify(a == null ? null : a) === JSON.stringify(b == null ? null : b);
    return {
      aktiv: () => S.aktiv,
      starten() { leer(); S.aktiv = true; },
      beenden() { leer(); S.aktiv = false; },
      hat: (mo) => S.aktiv && S.wochen.has(mo),
      eintrag: (mo) => (S.wochen.has(mo) ? S.wochen.get(mo) : gespeichert(mo)),
      /** Schritt: Woche mo hat jetzt E (a = Aktion). vfVor (Map, von vfSetzen) = Verfügbarkeit vor diesem Schritt, sonst unverändert. */
      neu(mo, E, a, vfVor) {
        if (!S.aktiv) return false;
        const vor = S.wochen.has(mo) ? S.wochen.get(mo) : gespeichert(mo);
        S.verlauf.length = S.pos; S.verlauf.push({ mo, vor, nach: E, a: a || null, vfVor: new Map(vfVor || S.vf), vfNach: new Map(S.vf) }); S.pos = S.verlauf.length; S.wochen.set(mo, E); fertig();
        return true;
      },
      zurueck() { if (!S.aktiv || !S.pos) return null; const x = S.verlauf[--S.pos]; S.wochen.set(x.mo, x.vor); S.vf = new Map(x.vfVor || S.vf); fertig(); return x; },
      vor() { if (!S.aktiv || S.pos >= S.verlauf.length) return null; const x = S.verlauf[S.pos++]; S.wochen.set(x.mo, x.nach); S.vf = new Map(x.vfNach || S.vf); fertig(); return x; },
      kannZurueck: () => S.aktiv && S.pos > 0,
      kannVor: () => S.aktiv && S.pos < S.verlauf.length,
      /** Wochen, deren Entwurf vom Gespeicherten abweicht → [{ mo, E }], nach Montag */
      aenderungen: () => [...S.wochen.entries()].filter(([mo, E]) => !gleich(E, gespeichert(mo))).sort((x, y) => x[0].localeCompare(y[0])).map(([mo, E]) => ({ mo, E })),
      /** die gültigen Schritte bis zur Stelle von ↶/↷ */
      schritte: () => S.verlauf.slice(0, S.pos),
      /** V9.2: Verfügbarkeit im Entwurf – Einträge (wie V66.vfEintrag) setzen, ohne Schritt; → Stand davor (für neu(…, vfVor)) */
      vfSetzen(L) { const vor = new Map(S.vf); if (!S.aktiv) return vor; for (const e of L || []) if (e && e.id) S.vf.set(e.id, e); fertig(); return vor; },
      /** Stand zurück (z. B. wenn das Umplanen danach scheitert) */
      vfZurueck(vor) { S.vf = new Map(vor || []); fertig(); },
      /** Einträge der Überlagerung (gelten nur im Entwurf; die Seite legt sie über die gespeicherten) */
      vf: () => (S.aktiv ? [...S.vf.values()] : []),
    };
  };

  /* ---------------- Fitness-Prognose (fitness-prognose-1.0) ---------------- */
  /** Wochenlast einer Woche der Steigerung: Stunden je Sportart × Last pro Stunde (basis-1.1). → { tl, ohne: [Sportarten mit Stunden, aber ohne Last pro Stunde] } */
  V78.wochenLast = function (r, ba) {
    let tl = 0; const ohne = [];
    for (const s of ["schwimm", "rad", "lauf"]) {
      const h = r && isNum(r[s]) ? r[s] : 0; if (!(h > 0)) continue;
      const q = ba && ba[s] && isNum(ba[s].tl_h) && ba[s].tl_h > 0 ? ba[s].tl_h : null;
      if (q == null) ohne.push(s); else tl += h * q;
    }
    return { tl: Math.round(tl), ohne };
  };
  /** Fitness ab f0 (Stand zu Beginn von «von») Tag für Tag bis zum Beginn von «bis» mit lastAm(Datum) (Zahl; null zählt 0). → [{ date, f }]:
   *  je Tag die Fitness zu Beginn dieses Tages, erster Eintrag = von mit f0, letzter = bis. */
  V78.prognose = function (f0, von, bis, lastAm) {
    if (!isNum(f0) || !von || !bis || bis < von) return [];
    const out = [{ date: von, f: f0 }]; let x = f0;
    for (let d = von; d < bis; d = add(d, 1)) { const L = lastAm(d); x = FKK().pmcSchritt(x, isNum(L) ? L : 0, FKK().PMC.tau_fitness); out.push({ date: add(d, 1), f: x }); }
    return out;
  };
  return V78;
});
