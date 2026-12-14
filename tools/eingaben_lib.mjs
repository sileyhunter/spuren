// Gemeinsame Zuordnung «Eingaben von der Seite» → Schlüssel für tools/merge_daily.py.
// Benutzt von tools/eingaben.mjs (Exportdatei aus dem Chat) und tools/eingang.mjs (V5.9.3, Dateien in eingang/).
// Die Listen heissen wie Inbox.data in js/v5-ui.js; die IDs wie in js/eingang.js (EG.LISTEN).

/** Kopie ohne lokale Kennzeichen («_lokal» u. ä.). */
export const clean = (l) => (l || []).map((e) => { if (!e || typeof e !== "object") return e; const c = { ...e }; for (const k of Object.keys(c)) if (k[0] === "_") delete c[k]; return c; });

/** Listen und ihre ID (gleiche ID → spätere Eingabe ersetzt die frühere). */
export const LISTEN = {
  fueling: (e) => e.id, befinden: (e) => e.date, test_entwuerfe: (e) => e.id, koppel: (e) => e.bike + "|" + e.run, langfahrt: (e) => e.id,
  coach: (e) => e.id, pb: (e) => e.id, css: (e) => e.id, fehler: (e) => e.id, rpe: (e) => e.id, intervalle: (e) => e.id,
  laktat_punkte: (e) => e.id, saison: (e) => e.id, trainingsrouten: (e) => e.id, routen: (e) => e.id, rennen: (e) => e.id,
  zonen: (e) => e.id,                                                                   // V6.2.2: auf der Seite bestätigte Zonenprofile
  modell: (e) => e.id,                                                                  // V6.4: gewähltes Trainingsmodell (modell-1.0)
  planwahl: (e) => e.id,                                                                // V6.5: Wahl je Tag Enduco / Vorschlag (planwahl-1.0)
  planwoche: (e) => e.id,                                                               // V6.6: Mein Plan je Woche (eigenplan-1.0)
  verfuegbarkeit: (e) => e.id,                                                          // V7.2: Verfügbarkeit je Tag oder Wochentag (verfuegbarkeit-1.0)
  garmin_senden: (e) => e.id,                                                           // V6.6: Auftrag «An Garmin senden» je Tag (garmin-senden-1.0)
  strecke_senden: (e) => e.id,                                                          // V9.14.0: Auftrag «Strecke an Garmin senden» (strecken-senden-1.0)
  ampel: (e) => e.id,                                                                   // V7.4: Entscheid der Ampel je Tag (ampel-plan-1.0)
  planeinstellung: (e) => e.id,                                                         // V7.5: Planeinstellungen je Gruppe (planeinstellungen-1.0)
  aktivitaet: (e) => e.id,                                                              // V7.7: Aktivität draussen je Tag (aktivitaet-plan-1.0)
  verpflegung: (e) => e.id,                                                             // V8.1.1: Verpflegung je Einheit angepasst (verpflegung-1.0)
  tagescoach: (e) => e.id,                                                              // V8.3: Entscheid zu einem Vorschlag des Tagescoaches (tagescoach-1.0)
  datei_aktivitaet: (e) => e.id,                                                        // V9.99.94: Aktivität aus .fit/.tcx (datei-import-1.0)
};

/** Entschlüsselte Eingaben (Struktur wie Inbox.data) → Eingabe für merge_daily.py. */
export function fuerMerge(d, quelle) {
  const out = {
    fueling_add: clean(d.fueling), befinden_add: clean(d.befinden), test_entwurf_add: clean(d.test_entwuerfe), koppel_set: clean(d.koppel),
    langfahrt_add: clean(d.langfahrt), laktat_bestaetigt: d.laktat_bestaetigt || [], coach_add: clean(d.coach), test_archiv: d.archiv || [],
    notizen_set: d.notizen || {}, quelle_eingaben: quelle,
    pb_add: clean(d.pb), css_add: clean(d.css), fehler_add: clean(d.fehler),
    rpe_add: clean(d.rpe), intervall_add: clean(d.intervalle), laktat_punkte_add: clean(d.laktat_punkte), saison_add: clean(d.saison),
    trainingsrouten_add: clean(d.trainingsrouten),
    routen_add: clean(d.routen), routen_entfernt: d.routen_entfernt || [], rennen_add: clean(d.rennen), rennen_entfernt: d.rennen_entfernt || [], laktat_punkte_bestaetigt: d.laktat_punkte_bestaetigt || [],   // V5.9.3
    zonen_add: clean(d.zonen),                                                          // V6.2.2 zonenvorschlag-1.0 (merge_daily prüft Freigabe und Test)
    modell_add: clean(d.modell),                                                        // V6.4 modell-1.0 (merge_daily prüft Modell und Datum)
    planwahl_add: clean(d.planwahl),                                                    // V6.5 planwahl-1.0 (merge_daily prüft Datum und Wahl)
    planwoche_add: clean(d.planwoche),                                                  // V6.6 eigenplan-1.0 (merge_daily prüft Woche, Tage, Sperren)
    verfuegbarkeit_add: clean(d.verfuegbarkeit),                                        // V7.2 verfuegbarkeit-1.0 (merge_daily prüft Tag, Zeit, Sportarten)
    garmin_senden_add: clean(d.garmin_senden),                                          // V6.6 garmin-senden-1.0 (garmin_senden.pruefen: Tag, Modus, Workouts)
    strecke_senden_add: clean(d.strecke_senden),                                        // V9.14.0 strecken-senden-1.0 (strecken_senden.pruefen: Typ, Name, Ja, GPX)
    ampel_add: clean(d.ampel),                                                          // V7.4 ampel-plan-1.0 (merge_daily.ampel_pruefen: Tag, Entscheid, «Trotzdem»)
    planeinstellung_add: clean(d.planeinstellung),                                      // V7.5 planeinstellungen-1.0 (merge_daily.planeinstellung_pruefen)
    aktivitaet_add: clean(d.aktivitaet),                                                // V7.7 aktivitaet-plan-1.0 (merge_daily.aktivitaet_pruefen)
    verpflegung_add: clean(d.verpflegung),                                              // V8.1.1 verpflegung-1.0 (verpflegung.pruefen)
    tagescoach_add: clean(d.tagescoach),                                                // V8.3 tagescoach-1.0 (tagescoach.pruefen)
    datei_aktivitaet_add: clean(d.datei_aktivitaet),                                    // V9.99.94 datei-import-1.0 (merge_daily.datei_aktivitaet_pruefen)
  };
  if (d.fueling_produkte) out.fueling_produkte = d.fueling_produkte;
  if (Array.isArray(d.startorte)) out.startorte = clean(d.startorte);     // V5.7: ganze Liste (Startorte bleiben verschlüsselt in data.enc.json)
  if (d.garmin_verlauf && typeof d.garmin_verlauf === "object") out.garmin_verlauf = d.garmin_verlauf;   // V6.2.3: Garmin-Datenexport, einer oder eine Liste (merge_daily prüft jeden)
  return out;
}

/** Mehrere Eingaben der Reihe nach zusammenführen (ältere zuerst): gleiche ID → spätere gewinnt; Mengen vereinigt;
 *  eine gelöschte Route verdrängt eine frühere Fassung derselben Route und umgekehrt. */
export function zusammen(liste) {
  const L = {}, mengen = { archiv: new Set(), laktat_bestaetigt: new Set(), laktat_punkte_bestaetigt: new Set() }, weg = new Set(), rweg = new Set(), gv = new Map();
  const out = { notizen: {} };
  for (const d of liste) {
    for (const [k, idf] of Object.entries(LISTEN)) for (const e of d[k] || []) {
      const m = (L[k] = L[k] || new Map());
      m.set(idf(e), e);
      if (k === "routen") weg.delete(e.id);
      if (k === "rennen") rweg.delete(e.id);
    }
    for (const id of d.routen_entfernt || []) { weg.add(id); if (L.routen) L.routen.delete(id); }
    for (const id of d.rennen_entfernt || []) { rweg.add(id); if (L.rennen) L.rennen.delete(id); }          // V9.99.6
    for (const k of Object.keys(mengen)) for (const x of d[k] || []) mengen[k].add(x);
    Object.assign(out.notizen, d.notizen || {});
    if (d.fueling_produkte) out.fueling_produkte = d.fueling_produkte;
    if (Array.isArray(d.startorte)) out.startorte = d.startorte;
    // V6.2.3: Garmin-Verläufe je ID sammeln (Audit V6.4 B9: bis dahin gewann der spätere, der frühere ging verloren, seine Datei wurde aufgeräumt)
    for (const g of [].concat(d.garmin_verlauf || [])) if (g && typeof g === "object") gv.set(typeof g.id === "string" && g.id ? g.id : `ohne-id-${gv.size}`, g);
  }
  if (gv.size) out.garmin_verlauf = [...gv.values()];
  for (const [k, m] of Object.entries(L)) out[k] = [...m.values()];
  for (const [k, s] of Object.entries(mengen)) out[k] = [...s];
  out.routen_entfernt = [...weg];
  out.rennen_entfernt = [...rweg];
  return out;
}
