/* Ironman Notebook V9.2 – Auftrag «Woche wie Enduco», Etappe W1 (docs/auftrag-enduco-woche.md): Rechenteile ohne DOM für «Umplanen».
   Der Kern selbst steht in js/v66.js (V66.aendern { art: "umplanen" }, umplanen-1.0, grenzen-1.0); hier nur, was Bericht, «Woche einstellen» und
   die Frage brauchen. Im Browser window.V92, in Node require("./v92.js").

   - bericht (umplanen-1.0): was sich durch eine Änderung an der Woche geändert hat – Einheiten über ihre Kennung, sonst über die Vorlage zugeordnet
     (gleicher Tag zuerst, sonst der nächste): verschoben, gekürzt, länger, entfallen, neu. Wochenlast vorher → nachher (TL ≈, Stunden).
   - fehlt-zeit-1.0 (Silas 22.11.2026, Punkt 6): passt Last nirgends in die Grenzen, fragt die Seite, ob an einem Tag mehr trainiert werden darf. Je Tag,
     der es aufnehmen könnte, das kleinste nötige Mehr in 5-min-Schritten (durchgerechnet mit dem echten Planer, nie grösser als das Fehlende); reicht
     kein Tag allein oder wäre das Mehr grösser als V92.GROSS, zusätzlich «verteilt» auf zwei Tage (je gleich viel). Eigene Festlegungen.
   - woche-einstellen-1.0: Zustand eines Tages (Standard · von Hand gesetzt · gesperrt) und die Einträge, die das Blatt «Woche einstellen» speichert. */
(function (root, factory) {
  const node = typeof module === "object" && module.exports;
  const V92 = factory();
  if (node) module.exports = V92;
  if (root) root.V92 = V92;
})(typeof window !== "undefined" ? window : null, function () {
  "use strict";
  const ZEIT = typeof module === "object" && module.exports ? require("./zeit.js") : window.ZEIT;   // V9.29.0 zeitformat-1.0
  const V92 = { VERSIONS: { umplanen: "umplanen-1.2", woche: "woche-einstellen-1.0", fehlt: "fehlt-zeit-1.0", echt: "frage-echt-1.0", wunsch: "wochenwunsch-1.0" } };
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const TAG = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
  const KURZ = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
  const wtNr = (iso) => ((new Date(Date.parse(iso + "T12:00:00Z")).getUTCDay() + 6) % 7) + 1;
  V92.tag = (iso) => TAG[wtNr(iso) - 1];
  V92.kurz = (iso) => KURZ[wtNr(iso) - 1];
  const abstand = (a, b) => Math.abs(Math.round((Date.parse(a + "T12:00:00Z") - Date.parse(b + "T12:00:00Z")) / 864e5));
  /** Dauer wie enduco: «40 min», «1 h», «5 h 40 min» (V9.79.0 zeitformat-2.0; dazwischen V9.29.0 h:mm:ss). */
  V92.dauer = function (min) { return ZEIT.min(Math.round(min || 0)); };   // V9.79.0 zeitformat-2.0 (wie enduco: «1 h 18 min») (vorher «40 min», «1 h», «5 h 40»)
  /** Mehr-Zeit-Grenze, ab der zusätzlich «verteilt» angeboten wird (eigene Festlegung). */
  V92.GROSS = 60;

  /* ---------------- Bericht ---------------- */
  /** Einheiten einer Woche für den Vergleich: tage = [{ date, einheiten }] → [{ uid, id, titel, dauer, sport, date }] (ohne Krafttraining-Zählung, alles). */
  V92.liste = function (tage) {
    const out = [];
    for (const t of tage || []) for (const e of t.einheiten || []) {
      const x = { uid: e.uid || null, id: e.id || e.vorlage || null, titel: e.titel || "Einheit", dauer: isNum(e.dauer) ? e.dauer : 0, sport: e.sport || null, date: t.date };
      if (e.dicht) x.dicht = true; if (e.zusatz) x.zusatz = true;                // V9.5 zeit-intensitaet-1.0: von der Seite verdichtet bzw. dazugefügt
      Object.defineProperty(x, "e", { value: e });                                 // ergebnis-bild-1.0: die Einheit für das Profil-Bild (nicht aufzählbar: Vergleiche und JSON bleiben gleich)
      out.push(x);
    }
    return out;
  };
  /**
   * V9.5 zeit-intensitaet-1.0: Zeilen mit Grund für Verlängerungen, zusätzliche Einheiten und Verdichtungen (ZL = V66.zielZeilen(E.verteilung.ziel)).
   * Nur, was mit dieser Änderung neu ist (vorher stand die Einheit nicht so da); die blosse Änderung derselben Einheit fällt aus D weg (kein Doppel).
   * vor, nach = V92.liste. → { D (ohne diese Einträge), zeilen }
   */
  V92.zielBericht = function (D, vor, nach, ZL) {
    const zeilen = [], weg = { laenger: [], gekuerzt: [], verschoben: [], neu: [] };
    for (const z of ZL || []) {
      const schon = (vor || []).some((a) => a.date === z.date && a.id === z.id && a.dauer === z.dauer && (z.art !== "dicht" || a.dicht) && (z.art !== "zusatz" || a.zusatz));
      if (schon) continue;
      // V9.92.0: «+ N min» zählt ab dem, was vorher dastand – seit dem Zeit-Deckel (zeit-intensitaet-1.1) ist eine Einheit oft schon zum Teil verlängert
      const a = z.art === "laenger" ? (vor || []).find((x) => x.date === z.date && x.id === z.id) : null;
      if (a && a.dauer >= z.dauer) continue;                                    // nicht länger geworden: die gewöhnliche Zeile («… statt …») sagt es
      zeilen.push(a && a.dauer !== z.von ? z.text.replace(/\+ .*?, die Zeit war da/, `+ ${V92.dauer(z.dauer - a.dauer)}, die Zeit war da`) : z.text);
      const passt = (x, d) => x.titel === z.titel && d === z.date;
      if (z.art === "laenger") weg.laenger.push(...D.laenger.filter((x) => passt(x, x.date) && x.nach === z.dauer));
      if (z.art === "dicht") { weg.gekuerzt.push(...D.gekuerzt.filter((x) => passt(x, x.date) && x.nach === z.dauer)); weg.verschoben.push(...D.verschoben.filter((x) => passt(x, x.nach) && x.dauer === z.dauer)); }
      if (z.art === "zusatz") weg.neu.push(...D.neu.filter((x) => passt(x, x.date)));
    }
    const D2 = Object.assign({}, D);
    for (const k of Object.keys(weg)) D2[k] = (D[k] || []).filter((x) => !weg[k].includes(x));
    return { D: D2, zeilen };
  };
  /** Was hat sich zwischen vor und nach (V92.liste) geändert? Zuordnung über die Kennung, sonst über die Vorlage (gleicher Tag zuerst, dann der nächste).
   *  → { verschoben [{titel, von, nach, dauer}], gekuerzt [{titel, date, von, nach}], laenger [...], weg [{titel, date, dauer}], neu [{titel, date, dauer}] } */
  /** Paare (vorher, nachher): über die Kennung, sonst gleiche Vorlage am selben Tag, sonst am nächsten Tag. → { A, B, paare } (frei = ohne Partner) */
  function paaren(vor, nach) {
    const kop = (x) => { const c = Object.assign({ frei: true }, x); if (x.e) Object.defineProperty(c, "e", { value: x.e }); return c; };
    const A = (vor || []).map(kop), B = (nach || []).map(kop), paare = [];
    for (const b of B) { if (!b.uid) continue; const a = A.find((x) => x.frei && x.uid === b.uid && x.id === b.id); if (a) { a.frei = b.frei = false; paare.push([a, b]); } }
    for (const b of B) { if (!b.frei) continue; const a = A.find((x) => x.frei && x.id === b.id && x.date === b.date); if (a) { a.frei = b.frei = false; paare.push([a, b]); } }
    for (const b of B) {
      if (!b.frei) continue;
      let best = null; for (const a of A) if (a.frei && a.id === b.id && (!best || abstand(a.date, b.date) < abstand(best.date, b.date))) best = a;
      if (best) { best.frei = b.frei = false; paare.push([best, b]); }
    }
    return { A, B, paare };
  }
  /** Kennung vorher → Kennung nachher (für die Auswahl in Garmin-Aufträgen: eine Einheit bleibt gewählt, auch wenn sie den Tag oder die Kennung wechselt). */
  V92.zuordnung = function (vor, nach) {
    const m = new Map(); for (const [a, b] of paaren(vor, nach).paare) if (a.uid && b.uid) m.set(a.uid, b.uid);
    return m;
  };
  V92.diff = function (vor, nach) {
    const { A, B, paare } = paaren(vor, nach);
    const D = { verschoben: [], gekuerzt: [], laenger: [], weg: [], neu: [] };
    const mit = (x, a, b) => { Object.defineProperty(x, "a", { value: a || null }); Object.defineProperty(x, "b", { value: b || null }); return x; };   // ergebnis-bild-1.0: Einträge vorher/nachher fürs Bild (nicht aufzählbar)
    for (const [a, b] of paare) {
      if (a.date !== b.date) D.verschoben.push(mit({ titel: b.titel, von: a.date, nach: b.date, dauer: b.dauer, vorher: a.dauer }, a, b));
      if (b.dauer < a.dauer) D.gekuerzt.push(mit({ titel: b.titel, date: b.date, von: a.dauer, nach: b.dauer }, a, b));
      else if (b.dauer > a.dauer) D.laenger.push(mit({ titel: b.titel, date: b.date, von: a.dauer, nach: b.dauer }, a, b));
    }
    for (const a of A) if (a.frei) D.weg.push(mit({ titel: a.titel, date: a.date, dauer: a.dauer }, a, null));
    for (const b of B) if (b.frei) D.neu.push(mit({ titel: b.titel, date: b.date, dauer: b.dauer }, null, b));
    const ord = (x, y) => String(x.date || x.von).localeCompare(String(y.date || y.von));
    for (const k of Object.keys(D)) D[k].sort(ord);
    D.leer = !paare.some(([a, b]) => a.date !== b.date || a.dauer !== b.dauer) && !D.weg.length && !D.neu.length;
    return D;
  };
  /** Zeilen in Worten (Bericht und Tagesblatt). grund(titel, nach) → Grund des Verschiebens (aus dem Protokoll des Planers) oder null. */
  V92.zeilen = function (D, grund, ersatz) {
    const out = [], neuGenutzt = new Set();
    // V9.73.0 testumfeld-1.0: eine harte oder lange Einheit, die wegen eines Tests locker wurde, steht als eine Zeile mit Grund (statt «entfällt» und «neu»)
    const ers = (x) => (ersatz || []).find((m) => m.titel === x.titel && m.tag === V92.kurz(x.date));
    for (const x of D.weg) { const m = ers(x); if (!m) continue; const n = D.neu.find((y) => y.titel === m.neu && y.date === x.date && !neuGenutzt.has(y)); if (n) { neuGenutzt.add(n); x.ersetztDurch = n; if (m.grund) x.ersatzGrund = m.grund; } }
    // V9.99.130 intensitaet-aendern-1.0: gleiche Kennung, gleicher Tag, gleiche Sportart, andere Vorlage = eine Einheit, deren Inhalt sich geändert hat (eine Zeile «alt → neu» statt «entfällt» und «neu»)
    for (const x of D.weg) { if (x.ersetztDurch || !x.a || !x.a.uid) continue; const n = D.neu.find((y) => !neuGenutzt.has(y) && y.b && y.b.uid === x.a.uid && y.date === x.date && y.b.sport === x.a.sport); if (n) { neuGenutzt.add(n); x.ersetztDurch = n; } }
    for (const x of D.verschoben) { const g = grund ? grund(x.titel, x.nach) : null; out.push(`«${x.titel}» ${V92.kurz(x.von)} → ${V92.kurz(x.nach)}${x.dauer < x.vorher ? `, ${V92.dauer(x.dauer)} statt ${V92.dauer(x.vorher)}` : ""}${g ? ` (${g})` : ""}`); }
    for (const x of D.gekuerzt) if (!D.verschoben.some((v) => v.titel === x.titel && v.nach === x.date)) out.push(`«${x.titel}» am ${V92.kurz(x.date)} ${V92.dauer(x.nach)} statt ${V92.dauer(x.von)}`);
    for (const x of D.laenger) if (!D.verschoben.some((v) => v.titel === x.titel && v.nach === x.date)) out.push(`«${x.titel}» am ${V92.kurz(x.date)} ${V92.dauer(x.nach)} statt ${V92.dauer(x.von)}`);
    for (const x of D.weg) {
      if (x.ersetztDurch) { const m = ers(x), n = x.ersetztDurch; out.push(`«${x.titel}» am ${V92.kurz(x.date)} → «${n.titel}» ${V92.dauer(n.dauer)}${m && m.grund ? ` (${m.grund})` : ""}`); continue; }
      out.push(`«${x.titel}» (${V92.kurz(x.date)}) entfällt`);
    }
    for (const x of D.neu) if (!neuGenutzt.has(x)) out.push(`«${x.titel}» neu am ${V92.kurz(x.date)}`);
    return out;
  };
  /**
   * ergebnis-bild-1.0 (Silas 11.12.2026, wie enduco «Überprüfen»): dieselben Änderungen wie V92.zeilen, aber als Einträge für das Bild
   * (V83UI.bildHTML): { k (Nummer der Änderung), was (Neu | Vorher | Entfällt | Verschoben), aktion, sport, name, date, min, nach, vorMin, e, ziele }.
   * Aufruf NACH V92.zeilen (das merkt sich bei «ersetzt durch» in x.ersetztDurch). grund(titel, nach) wie bei V92.zeilen; gruende = [{ date, titel, text }] (kurze Gründe aus zielBericht).
   */
  V92.bild = function (D, grund, gruende) {
    const out = []; let k = 0;
    const mk = (kk, was, aktion, titel, date, min, li, extra) => Object.assign({ k: kk, was, aktion, sport: (li && li.sport) || null, name: titel, date, min, e: (li && li.e) || null, ziele: [] }, extra || {});
    const gr = (date, titel) => { const g = (gruende || []).find((m) => m.date === date && m.titel === titel); return g ? [g.text] : []; };
    const verschoben = (x) => (D.verschoben || []).some((v) => v.titel === x.titel && v.nach === x.date);
    for (const x of D.verschoben || []) { k++; const g = grund ? grund(x.titel, x.nach) : null; out.push(mk(k, "Verschoben", "verschieben", x.titel, x.von, x.dauer, x.b, { nach: x.nach, vorMin: x.vorher, ziele: g ? [g.charAt(0).toUpperCase() + g.slice(1)] : gr(x.nach, x.titel) })); }
    for (const [L, kl] of [[D.gekuerzt, "gekuerzt"], [D.laenger, "laenger"]]) for (const x of L || []) {
      if (verschoben(x)) continue;
      k++; out.push(mk(k, "Vorher", "dauer", x.titel, x.date, x.von, x.a), mk(k, "Neu", "dauer", x.titel, x.date, x.nach, x.b, { ziele: gr(x.date, x.titel) }));
    }
    const genutzt = new Set((D.weg || []).map((x) => x.ersetztDurch).filter(Boolean));
    for (const x of D.weg || []) {
      k++;
      if (x.ersetztDurch) { const n = x.ersetztDurch; out.push(mk(k, "Vorher", "ersetzen", x.titel, x.date, x.dauer, x.a), mk(k, "Neu", "ersetzen", n.titel, n.date, n.dauer, n.b, { ziele: x.ersatzGrund ? [x.ersatzGrund.charAt(0).toUpperCase() + x.ersatzGrund.slice(1)] : [] })); }
      else out.push(mk(k, "Entfällt", "entfernen", x.titel, x.date, x.dauer, x.a));
    }
    for (const x of D.neu || []) if (!genutzt.has(x)) { k++; out.push(mk(k, "Neu", "hinzufuegen", x.titel, x.date, x.dauer, x.b, { ziele: gr(x.date, x.titel) })); }
    return out;
  };
  /** V9.73.0 testumfeld-1.0: Meldungen ««A» am Mi durch «B» ersetzt (Grund)» → [{ titel, tag, neu, grund }]. */
  V92.ersatzAus = function (meldungen) {
    return (meldungen || []).map((m) => /^«(.+?)» am (\S+) durch «(.+?)» ersetzt \((.+)\)$/.exec(String(m))).filter(Boolean).map((x) => ({ titel: x[1], tag: x[2], neu: x[3], grund: x[4] }));
  };
  /** Grund eines Verschiebens aus den Meldungen des Planers («… von Mi auf Do verschoben (Verfügbarkeit)»). */
  V92.grundAus = function (meldungen) {
    const L = (meldungen || []).map((m) => /^«(.+)» von (\S+) auf (\S+) verschoben \((.+)\)$/.exec(String(m))).filter(Boolean);
    return (titel, nach) => { const m = L.find((x) => x[1] === titel && x[3] === V92.kurz(nach)); return m ? m[4] : null; };
  };

  /* ---------------- fehlt-zeit-1.0: die Frage ---------------- */
  /** Fingerabdruck der Eingaben einer Woche: Grenzen je Tag, Sperren, Anker, Streichungen. Die Antwort «Nein» gilt, bis er sich ändert. */
  V92.fingerabdruck = function (E, verf, tage) {
    const T = (tage || []).map((d) => { const v = verf ? verf(d) : null, t = E && E.tage ? E.tage[d] : null;
      return [d, v ? [v.min == null ? null : v.min, v.sport || null].concat(v.draussen ? [v.draussen] : []) : null, !!(t && t.gesperrt), t && Array.isArray(t.einheiten) ? t.einheiten.filter((s) => s && (s.quelle !== "vorschlag" || s.gesperrt || s.anker)).map((s) => [s.uid, s.vorlage || s.wid || null, s.dauer]) : null]; });
    const s = JSON.stringify([T, (E && E.gestrichen) || []]);
    let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
    return "fp-" + h.toString(36);
  };
  /** Soll die Frage kommen? Nur mit fehlender Last, nicht nach «Nein» für dieselben Eingaben. */
  V92.fragen = function (E, fp) {
    const V = E && E.verteilung; if (!V || !V.fehlt || !(V.fehlt.min > 0)) return false;
    return !(V.frage && V.frage.antwort === "nein" && V.frage.fp === fp);
  };
  /** Tage, die mehr aufnehmen könnten: nicht vergangen, nicht gesperrt/fest, nicht auf «kein Training», mit einer Zeitgrenze. kand = [{ date, min, sport, fest }] */
  V92.kandidaten = function (kand, heute) {
    return (kand || []).filter((k) => k && k.date >= heute && !k.fest && isNum(k.min) && k.min > 0 && !(Array.isArray(k.sport) && !k.sport.length));
  };
  /**
   * Vorschläge für die Frage. kand = V92.kandidaten(...), fehltMin = fehlende Minuten, probe(mehr: { Datum → neue Minuten }) → fehlende Minuten danach
   * (der echte Planer; 0 = alles untergebracht). Je Tag das kleinste Mehr in 5-min-Schritten (höchstens fehltMin, höchstens 12 h am Tag); dazu
   * «verteilt» auf zwei Tage, wenn kein Tag allein reicht oder das kleinste Mehr über V92.GROSS liegt. → [{ art: "tag"|"verteilt", tage: [{ date, min, plus }], plus }]
   */
  V92.vorschlaege = function (kand, fehltMin, probe, opt) {
    opt = opt || {};
    const MAX = opt.max || 720, out = [], cap = Math.floor(Math.max(0, fehltMin) / 5) * 5;
    if (!cap || typeof probe !== "function") return out;
    const geht = (mehr) => { try { return probe(mehr) === 0; } catch (e) { return false; } };
    // kleinstes x in [5, oben] (5er-Schritte) mit ok(x) – binär, unter der Annahme «mehr Zeit hilft nie weniger»; danach x − 5 geprüft
    const kleinstes = (oben, ok) => {
      if (oben < 5 || !ok(oben)) return null;
      let lo = 1, hi = oben / 5;                                          // in 5er-Einheiten
      while (lo < hi) { const mid = Math.floor((lo + hi) / 2); if (ok(mid * 5)) hi = mid; else lo = mid + 1; }
      return lo * 5;
    };
    for (const k of kand) {
      const oben = Math.min(cap, MAX - k.min); if (oben < 5) continue;
      const x = kleinstes(oben, (m) => geht({ [k.date]: k.min + m }));
      if (x != null) out.push({ art: "tag", tage: [{ date: k.date, min: k.min + x, plus: x }], plus: x });
    }
    out.sort((a, b) => a.plus - b.plus || a.tage[0].date.localeCompare(b.tage[0].date));
    const bester = out.length ? out[0].plus : null;
    if ((bester == null || bester > V92.GROSS) && kand.length >= 2) {
      // zwei Tage mit der meisten Zeit zuerst (so landen lange Einheiten dort, wo schon lange Tage sind); je gleich viel, zusammen höchstens das Fehlende
      const K = kand.slice().sort((a, b) => b.min - a.min || a.date.localeCompare(b.date)).slice(0, 4), paare = [];
      for (let i = 0; i < K.length; i++) for (let j = i + 1; j < K.length; j++) paare.push([K[i], K[j]]);
      let gut = null;
      for (const [a, b] of paare) {
        const oben = Math.min(Math.floor(cap / 10) * 5, MAX - a.min, MAX - b.min); if (oben < 5) continue;
        const x = kleinstes(oben, (m) => geht({ [a.date]: a.min + m, [b.date]: b.min + m }));
        if (x != null && (!gut || 2 * x < gut.plus)) gut = { art: "verteilt", tage: [a, b].sort((p, q) => p.date.localeCompare(q.date)).map((k) => ({ date: k.date, min: k.min + x, plus: x })), plus: 2 * x };
      }
      if (gut && (bester == null || gut.plus <= cap)) out.push(gut);
    }
    return out.slice(0, 8);
  };
  /** V9.11 tagesregel-1.0: Minuten der Tage eines Vorschlags als { Datum → neue Minuten } (für den Planer zur Probe). */
  V92.mehrVon = (v) => { const o = {}; for (const t of (v && v.tage) || []) o[t.date] = t.min; return o; };
  /**
   * V9.11 tagesregel-1.0: was ein Vorschlag ausser dem Unterbringen auslöst, gegenüber dem Stand ohne Vorschlag (info und basis = Ergebnis von probe.info):
   * Tage mit mehr als 2 Einheiten (V9.99.117 tagesregel-2.0: an jedem Tag), zusammengelegtes Schwimmen. → [Texte]; leer = nichts Besonderes
   */
  V92.hinweise = function (info, basis) {
    if (!info) return [];
    const b = basis || { dritte: [], zusammen: [] }, out = [];
    for (const x of info.dritte || []) if (!(b.dritte || []).some((y) => y.date === x.date && y.n === x.n)) out.push(`${V92.tag(x.date)} hätte dann ${x.n} Einheiten`);
    for (const x of info.zusammen || []) if (!(b.zusammen || []).some((y) => y.date === x.date && y.titel === x.titel)) out.push(`«${x.titel}» wird am ${V92.tag(x.date)} mit dem Schwimmen zusammengelegt (${V92.dauer(x.nach)})`);
    return out;
  };
  /** Text eines Vorschlags: «Samstag auf 5 h 40 (+ 40 min)», «Samstag und Sonntag je + 1 h». */
  V92.vorschlagText = function (v) {
    if (!v || !v.tage || !v.tage.length) return "";
    if (v.art === "tag") { const t = v.tage[0]; return `${V92.tag(t.date)} auf ${V92.dauer(t.min)} (+ ${V92.dauer(t.plus)})`; }
    return `${v.tage.map((t) => V92.tag(t.date)).join(" und ")} je + ${V92.dauer(v.tage[0].plus)}`;
  };

  /* ---------------- woche-einstellen-1.0 ---------------- */
  /** Zustand eines Tages: «gesperrt» (Tag oder eine Einheit gesperrt), «hand» (eigener Eintrag vf-<Datum>), sonst «standard». */
  V92.zustand = function (verf, d, t) {
    if (t && (t.gesperrt || (Array.isArray(t.einheiten) && t.einheiten.some((s) => s && s.gesperrt)))) return "gesperrt";
    const e = verf && verf.eintrag ? verf.eintrag("vf-" + d) : null;
    return e && !e.entfernt ? "hand" : "standard";
  };
  V92.ZUSTAND = { standard: "Standard", hand: "von Hand", gesperrt: "gesperrt" };
  /* ---------- V9.99.131 wochenwunsch-1.0 (Silas 20.12.2026: «nur donnerstags schwimmen»): Wünsche je Sportart – an welchen Tagen. Dieselben Zeilen wie «Woche einstellen» (Sportarten je Tag), nur von
     der Sportart her gelesen; gespeichert wird die Verfügbarkeit, darum hält sich alles daran (Planer, Coach, Zeit als Ziel). zeilen = [{ date, vorbei, rennen, min, sport, geaendert, zurueck }] ---------- */
  const SPORT3 = ["schwimm", "rad", "lauf"], waehlbar = (z) => !z.vorbei && !z.rennen && z.min !== 0 && !(z.draussen && z.draussen.length);      // verfuegbarkeit-draussen-1.0: ein Tag «nur Langlauf» hat keine Sportart zu wählen
  /** Wunsch einer Sportart: null = jeden Tag möglich, [] = gar nicht, sonst die gewählten Tage. Tage ohne Zeit, vergangene und Renntage zählen nicht. */
  V92.wunschVon = function (zeilen, sp) {
    const L = zeilen.filter(waehlbar), D = L.filter((z) => z.sport.includes(sp)).map((z) => z.date);
    return D.length === L.length ? null : D;
  };
  const wunschSetzen = (zeilen, sp, an) => { for (const z of zeilen.filter(waehlbar)) { const soll = an(z); if (z.sport.includes(sp) === soll) continue; z.sport = SPORT3.filter((x) => (x === sp ? soll : z.sport.includes(x))); z.geaendert = true; z.zurueck = false; } };
  /** Tag antippen: ohne Wunsch wird es «nur dieser Tag», sonst kommt er dazu oder fällt weg; fällt der letzte weg, geht wieder jeder Tag. */
  V92.wunschTipp = function (zeilen, sp, date) {
    const z = zeilen.find((x) => x.date === date); if (!z || !waehlbar(z)) return;
    const W = V92.wunschVon(zeilen, sp), neu = W == null ? [date] : W.includes(date) ? W.filter((x) => x !== date) : W.concat([date]);
    wunschSetzen(zeilen, sp, (x) => !neu.length || neu.includes(x.date));
  };
  /** «Gar nicht» an oder aus (aus = wieder jeden Tag). */
  V92.wunschNie = function (zeilen, sp) { const W = V92.wunschVon(zeilen, sp), aus = !!W && !W.length; wunschSetzen(zeilen, sp, () => aus); };
  /** Tage, an denen nach den Wünschen keine Sportart mehr übrig ist (dort plant die Seite nichts; die Zeit bleibt eingestellt). */
  V92.wunschOhne = (zeilen) => zeilen.filter((z) => waehlbar(z) && !z.sport.length).map((z) => z.date);
  V92.wunschText = function (W, modus) {
    if (W == null) return "jeden Tag möglich";
    if (!W.length) return modus === "standard" ? "nie" : "diese Woche nicht";
    const T = W.slice().sort().map((d) => V92.kurz(d));
    return `nur ${T.length > 1 ? `${T.slice(0, -1).join(", ")} und ${T[T.length - 1]}` : T[0]}`;
  };
  /**
   * Einträge aus dem Blatt «Woche einstellen». zeilen = [{ date, min (null = offen, 0 = kein Training), sport (null = alle), zurueck: true }],
   * modus «woche» (nur diese Woche: vf-<Datum>) oder «standard» (jede Woche so: vf-wt-N, dazu die Tageseinträge dieser Woche weg).
   * alt(id) → bisheriger Eintrag oder null; std(wt) → Standard des Wochentags { min, sport } oder null. → [{ ziel, wert }] (wert null = Eintrag weg)
   */
  V92.eintraege = function (zeilen, modus, alt, std) {
    const out = [], gleich = (a, b) => (a == null ? null : a) === (b == null ? null : b);
    const sp = (x) => (Array.isArray(x) && x.length < 3 ? x.slice().sort().join(",") : null), dr = (x) => (Array.isArray(x) && x.length ? x.slice().sort().join(",") : "");
    for (const z of zeilen || []) {
      const tagE = alt ? alt("vf-" + z.date) : null, hatTag = !!(tagE && !tagE.entfernt);
      const wert = { min: z.min == null ? null : z.min, sport: Array.isArray(z.sport) && z.sport.length < 3 ? z.sport.slice() : z.min === 0 ? [] : null };
      if (z.min === 0) wert.sport = [];
      if (z.min !== 0 && dr(z.draussen)) { wert.sport = []; wert.draussen = z.draussen.slice(); }   // verfuegbarkeit-draussen-1.0
      if (modus === "standard") {
        const wt = wtNr(z.date), s0 = std ? std(wt) : null, offen = wert.min == null && wert.sport == null;
        const gleichStd = s0 ? gleich(s0.min, wert.min) && sp(s0.sport) === sp(wert.sport) && dr(s0.draussen) === dr(wert.draussen) : offen;
        if (!gleichStd) out.push({ ziel: { wt }, wert: offen ? null : wert });
        if (hatTag) out.push({ ziel: { date: z.date }, wert: null });
        continue;
      }
      if (z.zurueck) { if (hatTag) out.push({ ziel: { date: z.date }, wert: null }); continue; }
      const jetzt = hatTag ? { min: tagE.min, sport: tagE.sport, draussen: tagE.draussen } : std ? std(wtNr(z.date)) : null;
      const unv = jetzt ? gleich(jetzt.min, wert.min) && sp(jetzt.sport) === sp(wert.sport) && dr(jetzt.draussen) === dr(wert.draussen) : wert.min == null && wert.sport == null;
      if (!unv) out.push({ ziel: { date: z.date }, wert });
    }
    return out;
  };
  return V92;
});
