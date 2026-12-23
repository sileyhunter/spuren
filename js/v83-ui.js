/* V8.3 Oberfläche des Tagescoaches (tagescoach-1.0, Rechenteil js/v83.js): Karte «Coach» auf Heute und Vorschläge im Tagesblatt.
   Die Lage kommt aus dem Plan, wie er gilt (V64UI.kontextFuer: Mein Plan mit Verteilung, Kraft, Aktivitäten draussen und Ampel-Schicht), den Morgenwerten,
   den Einheiten von gestern und heute und der Verfügbarkeit; gerechnet wird bei jedem Zeichnen neu (nach Morgen-Update, Check-in, neuer Einheit,
   geänderter Verfügbarkeit). Annehmen ändert Mein Plan über V66UI.aendernFolge und speichert den Entscheid (Eingabe «tagescoach» → coach_entscheide);
   Ablehnen speichert nur den Entscheid; «Rückgängig» holt den Stand vor dem Annehmen zurück. Bis zum Enduco-Stichtag (config.enduco_bis) Probelauf. */
(function () {
  "use strict";
  const U = (window.V83UI = window.V83UI || {});
  const UI = () => window.V5UI, V83 = () => window.V83, V64 = () => window.V64, P = () => window.V64UI, V66 = () => window.V66, U66 = () => window.V66UI;
  const V6 = () => window.V6, EG = () => window.EG, FK = () => window.FK, V74UI = () => window.V74UI, V82 = () => window.V82;
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let C = null;
  const bereit = () => { C = UI() && UI().C; return !!(C && C.D && V83() && V64() && P() && P().kontextFuer); };
  const heute = () => C.iso(C.today);
  const lokal = () => ((UI() && UI().Inbox && UI().Inbox.data) || {}).tagescoach || [];
  const ANLASS_WORT = { morgen: "Morgenwerte", last: "Belastung", zeit: "Zeit", nachholen: "Ampel", ausgefallen: "Ausgefallen", schmerz: "Schmerzen", umfang: "Umfang", ueberschuss: "Überschuss", gang: "Tagesform" };
  const neuZeichnen = () => { try { document.dispatchEvent(new CustomEvent("meinplan")); } catch (e) { console.error(e); } };

  /** Entscheide (Daten, darüber das Gerät) → Map id → Eintrag. */
  U.entscheide = () => (bereit() ? V83().entscheide(C.D.coach_entscheide || [], lokal()) : new Map());
  /** Markierung einer Einheit, die ein angenommener Vorschlag geändert hat (gekennzeichnet gegenüber dem ursprünglichen Plan). */
  U.marke = (ds, uid) => (bereit() && ds && uid ? V83().marke(U.entscheide(), ds, uid) : null);

  /* ---------------- Lage ---------------- */
  /** Geplante Last (TL ≈) einer Einheit, wie sie die Seite anzeigt – oder null. */
  function tlVon(e, K) {
    let tl = null;
    try { const bz = V66().bezug(K.skalen, K.css ? K.css.s : null), q = U66() && U66().lastGeplant ? U66().lastGeplant(e, bz) : V66().schaetzung(e, bz); tl = isNum(q.tl) ? q.tl : null; } catch (err) { console.error(err); }
    return tl;
  }
  /** V9.89.0 abgebrochen-1.0: was an einem Tag gemacht wurde (Sportart, Minuten, Last je Aktivität) und die geplante Last der Einheiten – für «ausgefallen oder abgebrochen». */
  function tagDaten(ist, einheiten, K) {
    const tl = {}; for (const e of einheiten || []) if (e && e.uid && ["rad", "lauf", "schwimm"].includes(e.sport)) { const x = tlVon(e, K); if (x != null) tl[e.uid] = x; }
    return { erledigt: ist.map((a) => a.sport), erledigtDetail: ist.map((a) => ({ sport: a.sport, min: (isNum(a.mv) ? a.mv : a.dur || 0) / 60, tss: isNum(a.tss) ? a.tss : null })), tl };
  }
  function geplantVon(a, K, t) {
    const L = t ? (t.einheiten || []).filter((e) => e.sport === a.sport) : [];
    if (!L.length) return null;
    const mv = (isNum(a.mv) ? a.mv : a.dur || 0) / 60, e = L.slice().sort((x, y) => Math.abs((x.dauer || 0) - mv) - Math.abs((y.dauer || 0) - mv))[0];
    const tl = tlVon(e, K);
    return { uid: e.uid, titel: e.titel, tl, stufe: e.minuten ? (e.minuten.hart > 0 ? "hart" : e.minuten.mittel > 0 ? "mittel" : "locker") : V83().hart(e) ? "hart" : "locker" };
  }
  let REAKT = null;
  function reaktion() {
    if (!V82() || !V82().erholung) return null;
    const k = `${heute()}|${(C.D.activities || []).length}|${(C.D.days || []).length}`;
    if (REAKT && REAKT.k === k) return REAKT.r;
    let r = null; try { const E = V82().erholung(C.D, { heute: heute(), zonen: C.D.zonen, mitPuls: false }); r = E && isNum(E.erholtTag) ? { erholtTag: E.erholtTag } : null; } catch (e) { console.error(e); }
    REAKT = { k, r };
    return r;
  }
  /** wochenlast-1.0 (V9.99.145): Trainingslast der laufenden Woche für die Karte auf Home – dieselbe Rechnung wie der Coach (V83.bilanz), Touren zählen, Krafttraining nicht.
   *  → { ist (Montag bis heute), woche (Mein Plan, ganze Woche) | null, bis: { plan, ist } (Montag bis gestern) | null, tour (Name der grössten Tour dieser Woche) | null } oder null */
  U.wochenlast = function () {
    if (!bereit() || !V83().bilanz) return null;
    const h = heute(), mo = V64().montag(h), k = P().kontextFuer(mo), gilt = !window.V7UI || !window.V7UI.planGilt || window.V7UI.planGilt(mo); if (!k || !k.w) return null;
    const L = Array.from({ length: 7 }, (_, i) => { const d = V64().addDays(mo, i), t = (k.w.tage || []).find((x) => x.date === d);
      return { date: d, plan: (gilt && t && !t.rennen ? t.einheiten : []) || [], ist: (C.D.activities || []).filter((x) => x && x.date === d && d <= h && (!FK() || !FK().zaehltSport || FK().zaehltSport(x))).map((a) => ({ sport: a.sport, typ: a.typ, min: (isNum(a.mv) ? a.mv : a.dur || 0) / 60, tss: a.tss })) }; });
    const o = { tl: (e) => tlVon(e, k) }, G = V83().bilanz(L, o), B = h > mo ? V83().bilanz(L.filter((x) => x.date < h), o) : null;
    const T = L.flatMap((x) => x.ist).filter((a) => FK().istTour && FK().istTour(a)).sort((a, b) => b.min - a.min)[0];
    // zu-viel-1.0 (V9.99.147): ist schon klar, dass diese Woche weit über dem Üblichen liegt, steht dabei, was das für die nächste heisst
    let folge = null; try { const P75 = window.V75, U = P75 && P75.ueberlast ? P75.ueberlast(C.D.activities, V64().addDays(mo, 7), { soll: k.w.stunden }) : null; if (U && U.stufe) { const n = P().kontextFuer(V64().addDays(mo, 7)); if (n && n.w) folge = n.w.erholung || n.w.erholungNach ? "Nächste Woche: Erholung" : n.w.ueberlast ? "Nächste Woche: etwas leichter" : null; } } catch (e) { console.error(e); }
    return { folge, ist: G.tl.ist, woche: gilt && G.tl.plan > 0 ? G.tl.plan : null, bis: gilt && B ? { plan: B.tl.plan, ist: B.tl.ist } : null, tour: T ? { skitour: "Skitour", langlauf: "Langlauf", wandern: "Wanderung" }[FK().tourArt(T)] : null };
  };
  /** Lage für V83.pruefen: gestern bis sechs Tage voraus, wie es gilt. */
  /** V9.99.130 intensitaet-aendern-1.0: Tage um eine Woche herum (Sonntag davor bis Montag danach) mit dem, was in Mein Plan steht (ohne Ampel-Schicht), für V83.wechsel. */
  U.wechselLage = function (ds) {
    if (!bereit()) return null;
    const h = heute(), mo = V64().montag(ds), KW = new Map(), tage = [];
    const K = (m) => { if (!KW.has(m)) { let k = null; try { k = P().kontextFuer(m); } catch (e) { console.error(e); } KW.set(m, k); } return KW.get(m); };
    for (let i = -1; i <= 7; i++) {
      const d = V64().addDays(mo, i), m = V64().montag(d), k = K(m); if (!k || !k.w) continue;
      const w = k.wPlan || k.w, t = (w.tage || []).find((x) => x.date === d), tg = (k.w.tage || []).find((x) => x.date === d); if (!t) continue;
      const taper = !!(k.w.taper || (k.w.tage || []).some((x) => x.rennen));
      // die gespeicherte Form (Quelle, «statt», verschoben, gesperrt) dazu: daran erkennt V83.wechsel, was du selbst gesetzt hast und was aus einem früheren Tausch stammt
      const G = P().planEintrag ? P().planEintrag(m) : null, gt = G && G.tage && G.tage[d] && Array.isArray(G.tage[d].einheiten) ? G.tage[d].einheiten : [];
      const L = (t.einheiten || []).map((e) => { const sp = gt.find((x) => x && x.uid === e.uid) || e.spec; return sp ? Object.assign({}, e, { spec: sp }) : e; });
      tage.push({ date: d, mo: m, einheiten: L, plan: L, gesperrt: !!t.gesperrt, rennen: !!t.rennen, vorbei: d < h, verf: typeof k.verf === "function" ? k.verf(d) : null,
        ampel: (tg && tg.ampel) || null, ctx: k.ctxE || {}, erledigt: [], erholung: !!k.w.erholung, schonung: !!(k.w.erholung || taper), taper });
    }
    return tage;
  };
  U.lage = function () {
    if (!bereit()) return null;
    const h = heute(), KW = new Map();
    const K = (mo) => { if (!KW.has(mo)) { let k = null; try { k = P().kontextFuer(mo); } catch (e) { console.error(e); } KW.set(mo, k); } return KW.get(mo); };
    const zaehlt = (a) => !FK() || !FK().zaehltSport || FK().zaehltSport(a);   // kraft-last-1.0: Plan gegen Ist je Sporteinheit, ohne Kraft
    const tage = [], akt = [];
    const laeufe = V64().laeufe ? V64().laeufe(C.D.activities) : [];
    for (let i = -1; i <= 6; i++) {
      const d = V64().addDays(h, i), mo = V64().montag(d), k = K(mo);
      if (!k || !k.w || !k.wPlan) continue;
      const t = (k.w.tage || []).find((x) => x.date === d), tp = (k.wPlan.tage || []).find((x) => x.date === d);
      if (!t) continue;
      const ist = (C.D.activities || []).filter((a) => a && a.date === d && zaehlt(a));
      // tagescoach-1.1: Phase und Erholungswoche (längste Einheit, V64.LANG), Aufbau-Grenze fürs Laufen (aufbau-1.2); erledigt je Aktivität (für ausgefallen)
      let lg = null; try { lg = V64().laufGrenze ? V64().laufGrenze(laeufe, d, h) : null; } catch (e) { console.error(e); }
      const td = tagDaten(ist, i === -1 ? t.einheiten : [], k);                // nur für gestern: geplante Last der Einheiten (ausgefallen oder abgebrochen)
      tage.push({ date: d, mo, einheiten: t.einheiten || [], plan: (tp && tp.einheiten) || [], gesperrt: !!t.gesperrt, rennen: !!t.rennen, vorbei: d < h,
        verf: typeof k.verf === "function" ? k.verf(d) : null, ampel: t.ampel || null, ctx: k.ctxE || {}, erledigt: ist.map((a) => a.sport), erledigtDetail: td.erledigtDetail, tl: td.tl,
        phase: k.w.phase || null, rueckkehr: k.rueckkehr && (k.rueckkehr.erholung || k.rueckkehr.aktuell) ? k.rueckkehr.grund : null, erholung: !!k.w.erholung, schonung: !!(k.w.erholung || k.w.taper || (k.w.tage || []).some((x) => x.rennen)), taper: !!(k.w.taper || (k.w.tage || []).some((x) => x.rennen)), laufGrenze: lg });
      if (i <= 0) for (const a of ist) {
        const hart = V82() && V82().art && Array.isArray(a.hh) ? (() => { try { return V82().art(a, C.D.zonen, h) === "hart"; } catch (e) { return null; } })() : null;
        akt.push({ id: a.id, date: a.date, sport: a.sport, typ: a.typ || null, tss: a.tss, dur_s: isNum(a.mv) ? a.mv : a.dur, hart, plan: geplantVon(a, k, t) });
      }
    }
    // tagescoach-1.1: Woche bisher (Montag bis gestern) – Mein Plan, wie er galt, gegen absolviert, je Sportart in Minuten
    // touren-bilanz-1.0 (V9.99.144): Skitour, Wandern und Langlauf zählen mit, geplant wie gemacht (V83.bilanz)
    const mo0 = V64().montag(h), k0 = K(mo0), bisher = [];
    if (k0 && k0.w) for (let d = mo0; d < h; d = V64().addDays(d, 1)) {
      const t = (k0.w.tage || []).find((x) => x.date === d);
      bisher.push({ date: d, plan: (t && !t.rennen ? t.einheiten : []) || [], ist: (C.D.activities || []).filter((x) => x && x.date === d && zaehlt(x)).map((a) => ({ sport: a.sport, typ: a.typ, min: (isNum(a.mv) ? a.mv : a.dur || 0) / 60, tss: a.tss })) });
    }
    const woche = Object.assign({ mo: mo0 }, V83().bilanz(bisher, { tl: (e) => tlVon(e, k0) }));      // bilanz-last-1.0: Massstab ist die Trainingslast
    const sk = k0 ? k0.skalen : null;
    let rd = null; try { rd = FK().readiness(C.D.days, C.D.activities, UI().befinden ? UI().befinden() : [], h); } catch (e) { console.error(e); }      // V9.52.0: Tagesform aus der Bereitschaft von heute
    // V9.99.112 pause-kein-aufholen-1.0: geplante Trainingstage in Folge ab gestern, an denen keine einzige Aktivität steht (Tage ohne geplante Einheit, im Status, Urlaub und Lager zählen nicht und brechen die Reihe nicht)
    let pause = null;
    if (!(C.D.activities || []).some((a) => a && a.date === h)) {
      let n = 0, seit = null;
      for (let i = 1; i <= 7; i++) {
        const d = V64().addDays(h, -i), k = K(V64().montag(d)), t = k && k.w ? (k.w.tage || []).find((x) => x.date === d) : null;
        if ((C.D.activities || []).some((a) => a && a.date === d)) break;
        if (t && !t.rennen && !t.gesperrt && (t.einheiten || []).some((e) => ["schwimm", "rad", "lauf"].includes(e.sport))) { n++; seit = d; }
      }
      if (n) pause = { tage: n, seit };
    }
    const L = { heute: h, tage, days: C.D.days || [], readiness: rd, pause, skalen: sk, ampelHeute: V74UI() && V74UI().live ? V74UI().live() : null, aktivitaeten: akt,
      entscheide: [...U.entscheide().values()], enduco_bis: (C.D.config && C.D.config.enduco_bis) || null, reaktion: null, woche, gross: V74UI() && V74UI().grossLage ? V74UI().grossLage(h, 6) : null,              // gross-kein-aufholen-1.0
      befinden: UI().befinden ? UI().befinden().filter((b) => b && b.date >= V64().addDays(h, -6) && b.date <= h) : [],
      laufKm: (e) => { try { return V64().kmSchaetzung ? V64().kmSchaetzung(e, sk) : null; } catch (err) { return null; } } };
    if (akt.some((a) => V83().haerter(a).urteil === "haerter")) L.reaktion = reaktion();
    return L;
  };
  let MEMO = null;
  document.addEventListener("meinplan", () => { MEMO = null; });
  /** Ergebnis von V83.pruefen (einmal je Datenstand; neu bei «meinplan», neuen Daten, neuem Tag). */
  U.pruefen = function () {
    if (!bereit()) return null;
    const I = (UI() && UI().Inbox && UI().Inbox.data) || {}, n = (k) => (Array.isArray(I[k]) ? I[k].length : 0);
    const bef = UI().befinden ? UI().befinden().find((b) => b.date === heute()) : null;
    const key = JSON.stringify([heute(), C.D.updated || "", (C.D.activities || []).length, (C.D.days || []).length, n("planwoche"), n("verfuegbarkeit"), n("tagescoach"), n("ampel"), bef]);
    if (MEMO && MEMO.key === key) return MEMO.r;
    let r = null; try { r = V83().pruefen(U.lage()); } catch (e) { console.error(e); }
    MEMO = { key, r };
    return r;
  };

  /* ---------------- Annehmen, Ablehnen, Rückgängig ---------------- */
  async function sichern(e) {
    const I = UI().Inbox; if (!I || !I.data) return "Speicher auf diesem Gerät nicht verfügbar";
    if (!Array.isArray(I.data.tagescoach)) I.data.tagescoach = [];
    const f = V83().eintragPruefen(e); if (f) return f;
    await I.upsert("tagescoach", e);
    MEMO = null;
    return null;
  }
  /* ---------------- coach-auto-1.0 (V9.75.0): die Seite nimmt Vorschläge zum Nachholen selbst an ----------------
     Silas 6.12.2026: «ich brauche keine Mitteilung, wenn etwas angepasst wird … ich vertraue dir». Angenommen wird nacheinander (eine Woche nach der anderen) Option 0;
     geht es nicht (Fehler beim Speichern), bleibt der Vorschlag als Frage stehen. Ein Vorschlag, der inzwischen nicht mehr gilt, ist kein Fehler. */
  const AUTO_LAEUFT = new Set(), AUTO_FEHL = new Set();
  let AUTO_KETTE = Promise.resolve();
  const still = (p) => V83().AUTO.includes(p.anlass) && !AUTO_FEHL.has(p.id);
  /** V9.89.0 nachtrag-abgleich-1.0 (Silas 7.12.2026: Aktivitäten, die von Hand oder verspätet eingetragen werden): hat die Seite eine ausgefallene oder abgebrochene harte Einheit
   *  nachgeholt und taucht für diesen Tag danach doch eine passende Aktivität auf (Uhr nicht dabei, Garmin-Sync verspätet, von Hand nachgetragen), nimmt sie das Nachholen zurück –
   *  sonst stünde die Schlüsseleinheit zweimal im Plan. Nur, solange alle betroffenen Tage noch nicht vorbei sind; ein Rückweg, der nicht mehr geht, bleibt, wie er ist.
   *  → IDs der zurückgenommenen Entscheide */
  const ABGLEICH_FEHL = new Set();
  U.abgleich = async function () {
    if (!bereit()) return [];
    const h = heute(), zaehlt = (a) => !FK() || !FK().zaehltSport || FK().zaehltSport(a), weg = [];
    for (const e of U.entscheide().values()) {
      if (e.status !== "angenommen" || e.anlass !== "ausgefallen" || !(e.date < h) || ABGLEICH_FEHL.has(e.id)) continue;
      if (!(e.rueck || []).every((a) => a.date >= h && (!a.nach || a.nach >= h))) continue;
      const uid = e.id.slice(`co-${e.date}-ausgefallen-`.length);
      let k = null; try { k = P().kontextFuer(V64().montag(e.date)); } catch (err) { console.error(err); }
      const t = k && k.w ? (k.w.tage || []).find((x) => x.date === e.date) : null;
      if (!t || t.rennen || !(t.einheiten || []).some((x) => x.uid === uid)) continue;
      const ist = (C.D.activities || []).filter((a) => a && a.date === e.date && zaehlt(a));
      const g = Object.assign({ einheiten: t.einheiten || [], rennen: false }, tagDaten(ist, t.einheiten, k));
      if (V83().ausgefallen(g).some((x) => x.U.uid === uid)) continue;           // fehlt weiterhin
      weg.push(e.id);
    }
    const ok = [];
    for (const id of weg) { let f = null; try { f = await U.zurueck(id); } catch (err) { console.error(err); f = "Ging nicht"; } if (f) ABGLEICH_FEHL.add(id); else ok.push(id); }
    return ok;
  };
  /** Nimmt alle offenen, stillen Vorschläge an (vorher: Nachholen zurücknehmen, das durch nachgetragene Aktivitäten hinfällig wurde). → Promise mit den IDs, die angenommen wurden (für Tests und die Anzeige). */
  U.autoAnnehmen = function () {
    if (!bereit()) return Promise.resolve([]);
    const ok = [];
    AUTO_KETTE = AUTO_KETTE.then(async () => {
      await U.abgleich();
      const R = U.pruefen(); if (!R) return;
      for (const p of R.vorschlaege.filter((x) => still(x) && !AUTO_LAEUFT.has(x.id))) {
        AUTO_LAEUFT.add(p.id);
        let f = null; try { f = await U.annehmen(p.id, 0); } catch (e) { console.error(e); f = "Ging nicht"; }
        if (!f) ok.push(p.id); else if (f !== "Vorschlag nicht mehr aktuell") { AUTO_FEHL.add(p.id); AUTO_LAEUFT.delete(p.id); neuZeichnen(); }
      }
    });
    return AUTO_KETTE.then(() => ok);
  };
  const finde = (id) => { const R = U.pruefen(); return R ? R.vorschlaege.find((p) => p.id === id) || null : null; };
  /** tagescoach-1.1: Änderungen je Woche anwenden (Tauschen und Nachholen können die nächste Woche betreffen) – erst alle Wochen prüfen, dann speichern. */
  async function anwenden(aktionen) {
    const W = new Map();
    for (const a of aktionen || []) { const mo = V64().montag(a.date); if (!W.has(mo)) W.set(mo, []); W.get(mo).push(a); }
    for (const [mo, L] of W) { const f = await U66().aendernFolge(mo, L, { trocken: true }); if (f) return f; }
    for (const [mo, L] of W) { const f = await U66().aendernFolge(mo, L); if (f) return f; }
    return null;
  }
  /** Vorschlag annehmen (Option o): Mein Plan ändern, dann den Entscheid speichern. → Fehlertext oder null */
  /** coach-garmin-1.0 (Silas 11.12.2026: «dort sollte das Training auf Garmin gelöscht und durch das neue ersetzt werden – das passiert nicht ohne mein Ok, ich bestätige ja auf der Seite»):
   *  Betrifft eine angenommene (oder zurückgeholte) Änderung eine Einheit von heute, die schon auf der Uhr ist, legt die Seite einen Auftrag «heute» an; das Tag-Update (stündlich um :15)
   *  sendet die neue Fassung und trägt die alte aus und löscht sie (eigene Einheiten). Nie, wenn nichts auf der Uhr ist; Enduco-Workouts bleiben unberührt. Das Ergebnis steht in `U.garmin[id]`. */
  U.garmin = {};
  async function garminHeute(id, aktionen) {
    const h = heute();
    if (!U66() || !U66().heuteNachfuehren || !(aktionen || []).some((a) => a.date === h || a.nach === h)) return;
    let r = null; try { r = await U66().heuteNachfuehren(h); } catch (e) { console.error(e); r = { fehler: "Ging nicht" }; }
    U.garmin[id] = r ? (r.fehler ? `Garmin: Auftrag konnte nicht angelegt werden (${r.fehler}) – in der Einheit «An Garmin senden».` : "Garmin: wird mit dem nächsten Update ersetzt (:15).") : null;
  }
  const VOR = new Map();                                                      // angenommene Vorschläge dieser Sitzung: Woche davor (V66UI.berichtMerken)
  U.annehmen = async function (id, o) {
    if (!bereit()) return "Seite noch nicht bereit";
    const p = finde(id); if (!p) return "Vorschlag nicht mehr aktuell";
    const opt = p.optionen[o || 0]; if (!opt) return "Option nicht gefunden";
    // V9.99.146 coach-ganz-1.0: zuerst prüfen, ob sich der Entscheid speichern lässt – vorher änderte sich der Plan, und erst danach kam die Fehlermeldung
    const E = V83().eintrag(p, { status: "angenommen", option: o || 0, jetzt: new Date().toISOString() }), f0 = V83().eintragPruefen(E); if (f0) return f0;
    const wo = new Set((opt.aktionen || []).map((a) => V64().montag(a.date))), f = await anwenden(opt.aktionen); if (f) return f;
    if (wo.size === 1 && U66().berichtMerken) VOR.set(id, U66().berichtMerken([...wo][0]));             // für «Rückgängig»: die ganze Woche, wie sie vorher stand
    const g = await sichern(E);
    if (!g) await garminHeute(id, opt.aktionen);
    neuZeichnen();
    return g;
  };
  U.ablehnen = async function (id) {
    if (!bereit()) return "Seite noch nicht bereit";
    const p = finde(id); if (!p) return "Vorschlag nicht mehr aktuell";
    const g = await sichern(V83().eintrag(p, { status: "abgelehnt", jetzt: new Date().toISOString() }));
    neuZeichnen();
    return g;
  };
  /** Angenommenen Vorschlag zurückholen (Rückweg anwenden). Geht nur, solange die betroffenen Tage nicht vorbei sind. → Fehlertext oder null */
  U.zurueck = async function (id) {
    if (!bereit()) return "Seite noch nicht bereit";
    const e = U.entscheide().get(id); if (!e || e.status !== "angenommen") return "nichts zurückzuholen";
    if ((e.rueck || []).some((a) => a.date < heute() || (a.nach && a.nach < heute()))) return "Ein betroffener Tag ist schon vorbei – ändern im Tagesblatt.";
    // V9.99.146 coach-ganz-1.0: hat sich seither nichts geändert, kommt die ganze Woche zurück, wie sie vorher stand (vorher: nur die eine Einheit, und das Umplanen danach mischte die übrigen Tage neu)
    const m = VOR.get(id); let ganz = false;
    if (m) { try { ganz = !(await U66().rueckgaengig(m)); } catch (x) { console.error(x); } VOR.delete(id); }
    const f = ganz ? null : await anwenden(e.rueck); if (f) return `Zurückholen ging nicht (${f}) – seither geändert? Ändern im Tagesblatt.`;
    const g = await sichern(Object.assign({}, e, { status: "zurueck", am: new Date().toISOString() }));
    if (!g) await garminHeute(id, e.rueck);
    neuZeichnen();
    return g;
  };

  /* ---------------- Anzeige ---------------- */
  const wtLang = (iso) => ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"][(new Date(iso + "T12:00:00Z").getUTCDay() + 6) % 7];
  // V9.5.2 coach-einfach-1.0 (Silas 23.11.: «braucht es diese Infos? … möglichst einfach aussehen und einfach handhaben»): je Vorschlag Titel, ein Grund, was sich ändert, zwei Knöpfe;
  // die Karte erscheint nur, wenn es etwas zu entscheiden gibt (oder gerade etwas angenommen wurde – dann mit «Rückgängig»). Erklärungen nur noch hinter ⓘ.
  /** anpassung-bild-1.0 (Silas 11.12.2026, wie enduco «Überprüfen»): jede Änderung als Zeile mit Sportart-Symbol, Titel, Tag und Dauer und dem Profil-Bild der Einheit (wie in Mein Plan);
   *  Getauscht = alt durchgestrichen, Tauschzeichen, neu; Geändert = Tag oder Dauer in Grün; Hinzugefügt; Entfällt. Die Zahlen (Pace bzw. Watt und Puls) stehen als eine kleine Zeile unter dem Titel. */
  const SPK = (sp) => `var(--sp-${["rad", "lauf", "schwimm", "wandern", "ski"].includes(sp) ? sp : "andere"})`;
  const tagK = (d) => (window.V78 && window.V78.tagText ? window.V78.tagText(d).replace(/^([A-Za-zÄÖÜäöü]{2})[A-Za-zÄÖÜäöü]*,/, "$1.,") : d);   // «Mittwoch, 9. Dez.» → «Mi., 9. Dez.»
  const NB = "\u00a0";   // geschütztes Leerzeichen: «1 h 5 min» und «a →» brechen nicht mitten in der Angabe um (bild-umbruch-1.0)
  const dauerK = (m) => (V6() && V6().dauerText ? V6().dauerText(m * 60) : `${m} min`).replace(/ /g, NB);
  function profilBild(e, h, ds) {
    try {
      const sk = window.TR && window.TR.zonen && C && C.D ? window.TR.zonen(C.D.zonen).skalen : null;
      if (window.V66UI && window.V66UI.profilBild) return window.V66UI.profilBild(e, { ds, h, px: 110 });       // V9.99.127 schwimm-profil-1.0: dasselbe Bild wie überall
      return e && e.teile && e.teile.length && e.teile[0][0] !== "ohne" && P() && P().profil ? V6().profilSVG(P().profil(e, sk), { h }) : "";
    } catch (err) { return ""; }
  }
  function zeileHTML(b, info, alt) {
    const ziel = (b.ziele && b.ziele[0]) || "";
    return `<div class="co-z${alt ? " alt" : ""}"><span class="mo-sp" style="--sp:${SPK(b.sport)}">${V6().sportIcon(b.sport, 18)}</span>
      <div class="co-zt"><b>${alt ? `<s>${esc(b.name)}</s>` : esc(b.name)}</b><small>${info}</small>${ziel ? `<small class="co-ziel">${esc(ziel)}</small>` : ""}</div>
      <div class="co-zb" aria-hidden="true">${profilBild(b.e, 30, b.nach || b.date)}</div></div>`;
  }
  function bildHTML(p, o) {
    const D = (o && o.detail) || []; if (!D.length || !V6() || !V6().sportIcon) return "";
    const G = new Map(); D.forEach((b, i) => { const k = b.k != null ? b.k : `i${i}`; if (!G.has(k)) G.set(k, []); G.get(k).push(b); });
    const S = { neu: [], tausch: [], aendern: [], weg: [] };
    for (const L of G.values()) {
      const neu = L.find((b) => b.was === "Neu"), alt = L.find((b) => b.was === "Vorher"), weg = L.find((b) => b.was === "Entfällt"), vs = L.find((b) => b.was === "Verschoben");
      if (neu && alt) (neu.aktion === "dauer" ? S.aendern : S.tausch).push({ neu, alt });
      else if (neu) S.neu.push({ neu });
      else if (vs) S.aendern.push({ neu: vs, verschoben: true });
      else if (weg) S.weg.push({ alt: weg });
    }
    const W = V6(), EK = o && o.kopf === "enduco", KT = EK ? { Hinzugefügt: "Trainings hinzugefügt:", Getauscht: "Trainings getauscht:", Geändert: "Trainings geändert:", Entfällt: "Trainings entfallen:" } : null,   // V9.99.106: im Ergebnisblatt der Woche wie enduco («⇄ Trainings getauscht:»)
      kopf = (ic, t) => `<h4 class="co-h">${W.icon(ic, 16)} ${KT ? KT[t] : t}</h4>`;
    const html = [];
    if (S.neu.length) html.push(kopf("plus", "Hinzugefügt") + S.neu.map((x) => zeileHTML(x.neu, `${esc(tagK(x.neu.date))} · ${esc(dauerK(x.neu.min))}`, false)).join(""));
    if (S.tausch.length) html.push(kopf("tausch", "Getauscht") + S.tausch.map((x) => `${zeileHTML(x.alt, `${esc(tagK(x.alt.date))} · ${esc(dauerK(x.alt.min))}`, true)}<div class="co-tz" aria-hidden="true">${W.icon("tausch", 16)}</div>${zeileHTML(x.neu, `${esc(tagK(x.neu.date))} · ${esc(dauerK(x.neu.min))}`, false)}`).join(""));
    if (S.aendern.length) html.push(kopf("stift", "Geändert") + S.aendern.map((x) => {
      const n = x.neu, info = x.verschoben ? `<span class="co-gruen">${esc(n.date.slice(0, 7) === n.nach.slice(0, 7) ? tagK(n.date).replace(/ [^ ]+$/, "") : tagK(n.date))}${NB}→ ${esc(tagK(n.nach))}</span> · ${n.vorMin != null && n.vorMin !== n.min ? `<span class="co-gruen">${esc(dauerK(n.vorMin))}${NB}→ ${esc(dauerK(n.min))}</span>` : esc(dauerK(n.min))}` : `${esc(tagK(n.date))} · <span class="co-gruen">${esc(dauerK(x.alt.min))}${NB}→ ${esc(dauerK(n.min))}</span>`;
      return zeileHTML(n, info, false);
    }).join(""));
    if (S.weg.length) html.push(kopf("schliessen", "Entfällt") + S.weg.map((x) => zeileHTML(x.alt, `${esc(tagK(x.alt.date))} · ${esc(dauerK(x.alt.min))}`, true)).join(""));
    return `<div class="co-bild">${html.join("")}</div>`;
  }
  /** ergebnis-bild-1.0: dieselbe Bild-Darstellung für das Ergebnisblatt der Woche (js/v78-ui.js); detail = Einträge von V92.bild. */
  U.bildHTML = (detail, opt) => bildHTML(null, { detail, kopf: opt && opt.kopf });
  /** Garmin-Zeile: ändert die Option eine Einheit von heute, die schon auf der Uhr ist, sagt die Karte, dass die Seite sie ersetzen lässt (das Annehmen gilt als Ja). */
  function garminHTML(o) {
    if (!U66() || !U66().heuteAufUhr) return "";
    const h = heute(), w = (o.aktionen || []).filter((a) => a.date === h || a.nach === h).map((a) => U66().heuteAufUhr(h, a.uid)).filter(Boolean);
    if (!w.length) return "";
    return `<p class="co-garmin">${w.includes("ja") ? "Garmin: die gesendete Einheit wird beim nächsten Update (:15) ersetzt." : "Garmin: die gesendete Einheit bleibt auf der Uhr (heute zu spät); im Chat neu senden lassen."}</p>`;
  }
  const OPT_KNOPF = { locker: "Lieber locker", kuerzen: "Lieber kürzen", rad: "Rad statt Laufen" };
  function vorschlagHTML(p) {
    const o1 = p.optionen[0], o2 = p.optionen[1];
    return `<div class="co-v" data-co-id="${esc(p.id)}">
      <div class="co-kopf"><b>${esc(p.titel)}</b></div>
      ${p.grund && p.grund.length ? `<p class="co-grund" tabindex="0" role="button" aria-expanded="false" title="Antippen: ganzer Grund">${esc(p.grund[0])}</p>` : ""}
      ${bildHTML(p, o1) || `<p class="co-opt">${esc(o1.titel)}</p>`}${garminHTML(o1)}
      ${o2 ? `<details class="co-oder"><summary>Oder: ${esc(o2.titel)}</summary>${bildHTML(p, o2)}${garminHTML(o2)}
        <button type="button" class="btn" data-co="an" data-id="${esc(p.id)}" data-o="1" title="${esc(o2.titel)}">${OPT_KNOPF[o2.art] || "Lieber so"}</button></details>` : ""}
      <div class="row co-knoepfe"><button type="button" class="btn primary" data-co="an" data-id="${esc(p.id)}" data-o="0">Annehmen</button>
        <button type="button" class="btn" data-co="ab" data-id="${esc(p.id)}">Ablehnen</button></div>
      <p class="co-fehler warn-t" role="status" hidden></p></div>`;
  }
  /** Zuletzt angenommen (nur bis zum nächsten Laden): eine Zeile mit «Rückgängig». */
  U.zuletzt = null;
  function zuletztHTML() {
    const z = U.zuletzt, e = z ? U.entscheide().get(z) : null;
    if (!e || e.status !== "angenommen") { U.zuletzt = null; return ""; }
    const geht = (e.rueck || []).every((a) => a.date >= heute() && (!a.nach || a.nach >= heute()));
    return `<div class="co-ok1"><span>✓ ${esc(wtLang(e.date))}: ${esc(e.option || e.titel)}${U.garmin[e.id] ? `<br><small class="co-gm">${esc(U.garmin[e.id])}</small>` : ""}</span>${geht ? `<button type="button" class="btn co-zurueck" data-co="zurueck" data-id="${esc(e.id)}">Rückgängig</button>` : ""}</div>`;
  }
  /** leichter-1.0: Hinweis ohne Knöpfe (auf «Heute» mit «Gestern», im Tagesblatt des Tages ohne). */
  const leichterHTML = (x, gestern) => `<p class="co-hinweis">${esc(gestern ? x.text.replace(/^Leichter/, "Gestern leichter") : x.text)}</p>`;
  /** Karte «Coach» auf Heute – nur, wenn es etwas zu entscheiden gibt. */
  U.heute = function () {
    const box = document.getElementById("coach"), card = document.getElementById("coach-card"); if (!box || !bereit()) return;
    const R = U.pruefen();
    if (R) U.autoAnnehmen().catch((e) => console.error(e));
    const Z = R ? R.vorschlaege.filter((p) => !still(p)) : [];
    const kern = (R && R.pause ? `<p class="co-hinweis">${esc(R.pause.text)}</p>` : "") + (R ? (R.leichter || []).map((x) => leichterHTML(x, true)).join("") : "") + (Z.length ? Z.map(vorschlagHTML).join("") : ""), ok = zuletztHTML();
    if (!kern && !ok) { box.innerHTML = ""; if (card) card.hidden = true; return; }
    box.innerHTML = `${kern}${ok}<p id="co-status" class="warn-t" role="status" hidden></p>`;
    if (card) card.hidden = false;
  };
  /** Vorschläge eines Tages im Tagesblatt. */
  U.tag = function (ds) {
    if (!bereit()) return "";
    const R = U.pruefen(); if (!R) return "";
    const L = R.vorschlaege.filter((p) => !still(p) && (p.date === ds || p.optionen.some((o) => o.aktionen.some((a) => a.date === ds || a.nach === ds))));
    const H = (R.leichter || []).filter((x) => x.date === ds).map((x) => leichterHTML(x, false)).join("");
    return (H ? `<div class="co-tag">${H}</div>` : "") + (L.length ? `<div class="co-tag"><h3 class="abschnitt">${V6().icon("coach", 16)} Vorschlag des Coaches</h3>${L.map(vorschlagHTML).join("")}</div>` : "");
  };
  /** Der Grund ist auf zwei Zeilen gekürzt; antippen zeigt ihn ganz. */
  const grundUm = (ev) => { const g = ev.target && ev.target.closest ? ev.target.closest(".co-grund") : null; if (!g || (ev.type === "keydown" && ev.key !== "Enter" && ev.key !== " ")) return; ev.preventDefault(); const auf = g.classList.toggle("offen"); g.setAttribute("aria-expanded", auf ? "true" : "false"); };
  document.addEventListener("click", grundUm); document.addEventListener("keydown", grundUm);
  document.addEventListener("click", async (ev) => {
    const b = ev.target && ev.target.closest ? ev.target.closest("[data-co]") : null; if (!b) return;
    ev.preventDefault();
    const id = b.dataset.id, art = b.dataset.co, box = b.closest(".co-v"), fe = box ? box.querySelector(".co-fehler") : null;
    b.disabled = true;
    let f = null;
    try { f = art === "an" ? await U.annehmen(id, Number(b.dataset.o || 0)) : art === "ab" ? await U.ablehnen(id) : art === "zurueck" ? await U.zurueck(id) : null; }
    catch (e) { console.error(e); f = "Ging nicht – bitte nochmals versuchen."; }
    b.disabled = false;
    if (f) { const st = fe || document.getElementById("co-status"); if (st) { st.textContent = f; st.hidden = false; } else console.error(f); return; }
    U.zuletzt = art === "an" ? id : null;                                          // coach-einfach-1.0: nur das gerade Angenommene mit «Rückgängig»
    U.heute();
  });
  document.addEventListener("meinplan", () => { try { U.heute(); } catch (e) { console.error(e); } });
})();
