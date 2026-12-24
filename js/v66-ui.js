/* Ironman Notebook V6.6 – Etappe 6, Oberfläche «Mein Plan» (Auftrag docs/auftrag-etappen-6-8.md; eigenplan-1.0, vorlagen-1.0, tl-plan-1.0,
   wochenblatt-1.0, kalender-2.0): Abschnitt «Mein Plan» im Tagesblatt mit «Training hinzufügen» und «Tag sperren», Einheit ändern, verschieben
   oder entfernen, Wochenaktionen, Kalender-Wochenansicht und Wochenblatt im Plan. Gespeichert wird verschlüsselt über «Direkt speichern»
   (Eingabe planwoche → plan_woche). Aufbau und Bedienung nach dem Vorbild enduco, Texte eigen.
   garmin-senden-1.0 (6.7, Entscheid E3): «An Garmin senden» je Tag oder Woche (bis eine Woche voraus) und «am Vortag um 23 Uhr automatisch» legen
   einen Auftrag mit Momentaufnahme an (Eingabe garmin_senden → garmin_auftraege); gesendet wird im Nacht-Update (tools/garmin_senden.py).
   Die Seite selbst schreibt nie nach Garmin; Enduco wird nie geändert.
   V7.2 (verfuegbarkeit-1.0, eigenplan-1.1, Vorbild enduco): im Tagesblatt Form zu Tagesbeginn (bis heute gemessen, danach ≈ mit der geplanten
   Last), Verfügbarkeit (Zeit und Sportarten je Tag oder je Wochentag, Eingabe verfuegbarkeit → plan_verfuegbarkeit), danach «Anpassen» oder
   «Neu berechnen»; dieselben Aktionen unter «Woche bearbeiten». */
(function () {
  "use strict";
  const M = (window.V66UI = window.V66UI || {});
  const UI = () => window.V5UI, V6 = () => window.V6, V64 = () => window.V64, V66 = () => window.V66, V59 = () => window.V59;
  const P = () => window.V64UI, H = () => window.V6H, TR = () => window.TR, V65 = () => window.V65, AN = () => window.AN;
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let C = null;
  const heute = () => C.iso(C.today);
  const montag = (iso) => V64().montag(iso);
  const add = (iso, n) => V64().addDays(iso, n);
  const tagText = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("de-CH", { weekday: "long", day: "numeric", month: "long" });
  const wt = (iso) => ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"][new Date(iso + "T12:00:00").getDay()];
  const dkurz = (iso) => { const [, m, d] = iso.split("-"); return `${+d}.${+m}.`; };
  const hm = (min) => window.ZEIT.min(min);   // V9.79.0 zeitformat-2.0 (wie enduco: «1 h 18 min»)
  const komma = (x) => String(x).replace(".", ",");
  const spFarbe = (sp) => `var(--sp-${["rad", "lauf", "schwimm", "wandern", "ski"].includes(sp) ? sp : "andere"})`;
  const bereit = () => { C = UI() && UI().C; return !!(C && V64() && V66() && V6() && P() && P().kontextFuer); };
  const kontext = (mo) => { try { return P().kontextFuer(mo); } catch (e) { console.error(e); return null; } };
  /** V9.1.1 kalender-direkt-1.0 (Vorbild Enduco, Silas 22.11.2026): nach einer Änderung an Einheiten (hinzufügen, ändern, entfernen) gleich in den Kalender –
   *  Blatt zu, Liste am Tag der Änderung – statt erst zurück ins Tagesblatt. Steht die Seite nicht im Kalender (z. B. unter «Heute»), bleibt es beim Schliessen des Blatts. */
  function nachAenderung(ds) {
    V59().schliessen();
    try {
      const sec = document.getElementById("view-kalender"), L = window.V78UI;
      if (sec && !sec.hidden && L && L.zu) requestAnimationFrame(() => { try { L.zu(ds, true); } catch (e) { console.error(e); } });
    } catch (e) { console.error(e); }
  }
  M.nachAenderung = nachAenderung;
  function tagVon(ds) { const K = kontext(montag(ds)); const t = K ? K.w.tage.find((x) => x.date === ds) : null; return t ? { K, t } : null; }
  const bezug = (K) => V66().bezug(TR() ? TR().zonen(C.D.zonen).skalen : null, K && K.css ? K.css.s : null);
  // V8.1 tl-plan-1.1: TL ≈ geplant mit den Bezugsgrössen der absolvierten Last (config.last_ref, config.lthr) – für jeden Aufruf von V66.bezug auf der Seite
  if (window.V66 && !window.V66.lastBezug) window.V66.lastBezug = () => {
    const c = UI() && UI().C, k = c && c.D && c.D.config; if (!k) return null;
    let bd = null; try { bd = window.V75UI && window.V75UI.basisDaten ? window.V75UI.basisDaten(V64().montag(c.iso(c.today))) : null; } catch (e) { bd = null; }
    return { ref: k.last_ref || null, lthr: k.lthr && window.V59L && window.V59L.schwellenpuls ? Object.assign({}, k.lthr, { lauf: window.V59L.schwellenpuls(k, "lauf", c.iso(c.today)) }) : k.lthr || null, ruhe: k.last_puls && k.last_puls.modus === "reserve" && isNum(k.last_puls.ruhe) && k.last_puls.ruhe >= 30 && k.last_puls.ruhe <= 80 ? k.last_puls.ruhe : null, tlh: { schwimm: bd && bd.schwimm && isNum(bd.schwimm.tl_h) ? bd.schwimm.tl_h : null } };
  };
  const istAenderbar = (ds) => ds >= heute();                              // V9.99.116 sperre-hand-1.0: die Sperre hält die Seite zurück, nicht dich
  const neuZeichnen = () => { try { document.dispatchEvent(new CustomEvent("meinplan")); } catch (e) { console.error(e); } };
  /** aufbau-1.1: Hinweis zu einem Lauf an einem Tag (V66.aufbauHinweis) – gemeldet, nicht verhindert. */
  const aufbauText = (e, ds, km) => { try { return ds >= heute() ? V66().aufbauHinweis(e, ds, km, V64().laeufe(C.D.activities), heute()) : null; } catch (err) { console.error(err); return null; } };
  const aufbauZeigen = (p, text) => { if (p) { p.textContent = text ? "Aufbau: " + text : ""; p.hidden = !text; } };

  /* ---------- An Garmin senden (garmin-senden-1.0; 1.1: Schwimmen, Puls, RPE) ---------- */
  const skalen = () => (TR() && C ? TR().zonen(C.D.zonen).skalen : null);
  const gesendet = () => (C && Array.isArray(C.D.plan_garmin) ? C.D.plan_garmin : []);
  /** garmin-senden-1.1: Schwimm-Einheit aus Mein Plan wie auf der Einheit-Seite (schwimmeinheit-1.0: Bahnlänge des Geräts, CSS aus dem Test,
   *  Tempo aus Becken-Einheiten, Übungen der Woche). Gleiche Werte → gleiche Fassung beim Senden und beim Stand. */
  function schwimmEinheit(e, ds, K) {
    if (!e || e.sport !== "schwimm" || !window.SW || !window.SWUI || !(C || bereit())) return null;
    const k = K || kontext(montag(ds));
    try {
      // V7.5: Bahnlänge der Einheit (einheit-felder-1.1), sonst der Standard; Hilfsmittel und Stile aus den Planeinstellungen (schwimmeinheit-1.2)
      return window.SW.einheit(window.SW.artVon(e.id), Object.assign({ css_m: window.SW.cssStrecke ? window.SW.cssStrecke(e.id) : null, min: e.dauer, css_s: k && k.css ? k.css.s : null, pool: e.pool || window.SWUI.becken(), ref_s: window.SW.refTempo(C.D.activities),
        woche: window.SWUI.woche(ds), tag: window.SWUI.tag ? window.SWUI.tag(ds) : null }, window.V75UI ? window.V75UI.schwimmOpt() : {}));
    } catch (err) { console.error(err); return null; }
  }
  /** V9.26.0 zwift-nacht-1.0: Zwift-Eintrag für Intervals.icu zu einer Rad-Einheit (nur mit eingerichtetem Zugang und eingeschaltetem Haken «automatisch senden»). */
  const zwiftFuer = (e, ds) => {
    const cfg = zwiftCfg();
    if (cfg.auto === false || !(cfg.key && +cfg.ftp > 0) || !zwiftTauglich(e)) return null;
    const r = V66().zwiftEintrag(e, ds, skalen(), { ftp: +cfg.ftp, ext: zwiftExt(e, ds) });
    return r && r.eintrag ? { eintrag: r.eintrag, fassung: r.fassung } : null;
  };
  let BIB_C = null, BIB_L = null;                                    // V9.39.0 enduco-vorlagen-1.0: Einträge der Bibliothek, einmal je Stand
  const bibListe = () => { const B = C.D.enduco_bib; if (!B || !V65()) return []; if (BIB_C !== B) { BIB_C = B; BIB_L = V65().eintraege(B, []); } return BIB_L; };
  const bibEintrag = (wid) => bibListe().find((x) => String(x.wid) === String(wid)) || null;
  const swOpt = (ds, K) => ({ schwimm: (e) => schwimmEinheit(e, ds, K), zwift: (e) => zwiftFuer(e, ds), bibliothek: (e) => bibEintrag(e.wid) });
  /** V7.4 ampel-plan-1.0: lockere Fassung je Einheit (V74.locker) – der Auftrag trägt sie mit, damit das Morgen-Update bei «vorsichtig» ersetzen kann. */
  const ampelOpt = (ds, K) => ({ ampel: (e) => (window.V74 ? window.V74.locker(e, (K || kontext(montag(ds)) || {}).ctxE || {}) : null) });
  M.schwimmEinheit = (e, ds, K) => (bereit() ? schwimmEinheit(e, ds, K) : null);
  /** V9.99.127 schwimm-profil-1.0 (Silas 22.12.2026, wie enduco): das Balkenprofil einer Einheit als SVG, für alle Orte gleich (Training planen, Tagesblatt, Kalender, Heute, Coach, Regler).
   *  Rad, Laufen: aus den Abschnitten (V64UI.profil). Schwimmen: aus den echten Serien des Tages (SW.einheit → V73.balken), damit jede Wiederholung ein Balken ist; der Kurs hat keinen Inhalt und bleibt ein Block.
   *  o = { ds, K, h, px (Breite des Bilds in Bildpunkten), gross, label }. */
  const PB = new Map();
  M.profilBild = function (e, o) {
    o = o || {};
    if (!e || !(C || bereit()) || !e.teile || !e.teile.length || e.teile[0][0] === "ohne") return "";
    let p = null;
    if (e.sport === "schwimm" && e.id !== "schwimm_kurs" && e.art !== "bibliothek" && window.V73 && window.V73.balken) try {
      const ds = o.ds || heute(), css = o.K && o.K.css ? o.K.css : P().cssAktuell ? P().cssAktuell(ds < heute() ? ds : null) : null, px = o.px || 330;
      const k = [e.id, e.dauer, e.pool || "", ds, css ? css.s : "", px].join("|");
      if (!PB.has(k)) { const S = schwimmEinheit(e, ds, { css }), b = S ? window.V73.balken(window.V73.ausSchwimm(S), { px }) : null; if (PB.size > 400) PB.clear(); PB.set(k, b && b.balken.length ? b : null); }
      p = PB.get(k);
    } catch (err) { console.error(err); p = null; }
    if (!p) p = P().profil ? P().profil(e, skalen()) : null;
    return p ? V6().profilSVG(p, { h: o.h, px: o.px, gross: o.gross, label: o.label }) : "";
  };
  document.addEventListener("meinplan", () => PB.clear());                   // Becken, Hilfsmittel oder CSS geändert
  // V9.99.119 schwimm-meter-1.0: Distanz einer Schwimm-Einheit in Karte, Woche, Kalender und Tagesblatt = Meter des Ablaufs (dieselbe Einheit wie auf der Einheit-Seite und im Export)
  if (window.V66 && !window.V66.schwimmMeter) window.V66.schwimmMeter = (e, ds) => { const S = bereit() ? schwimmEinheit(e, ds, null) : null; return S && isNum(S.meter) ? S.meter : null; };
  M.swOpt = (ds, K) => swOpt(ds, K);
  /** Auftrag eines Tages: noch nicht eingespielt (auf dem Gerät) vor dem Stand in den Daten. → { a, lokal } oder null */
  function auftrag(ds) {
    const id = "gs-" + ds, lok = ((UI() && UI().Inbox && UI().Inbox.data && UI().Inbox.data.garmin_senden) || []).find((x) => x && x.id === id);
    if (lok) return { a: lok, lokal: true };
    const d = (C.D.garmin_auftraege || []).find((x) => x && x.id === id);
    return d ? { a: d, lokal: false } : null;
  }
  const garminFenster = (ds) => ds > heute() && ds <= add(heute(), 7);          // von Hand und automatisch: morgen bis eine Woche voraus
  /** V9.24.4 heute-senden-1.0: «Heute senden» (Auftrag «heute») – das nächste Update sendet ihn: Tag-Update stündlich um :15 (08:15 bis 22:15), Nacht-Update 23 Uhr.
   *  Danach (ab 22:30) kommt kein Update mehr rechtzeitig: nur noch im Chat. */
  const HEUTE_WANN = "mit dem nächsten Update (stündlich um :15 von 08:15 bis 22:15, danach um 23 Uhr)";
  const garminHeute = (ds) => { const d = new Date(); return ds === heute() && d.getHours() * 60 + d.getMinutes() < 22 * 60 + 30; };
  /** V9.6 garmin-auto-1.0: Planeinstellung «Automatisch senden» ({ modus: aus | haekchen | alle, ab: "23:00" }); ohne Eintrag wie bis V9.5. */
  const garminAuto = () => { try { const E = window.V75UI && window.V75UI.einstellungen(); if (E && E.garmin) return E.garmin; } catch (e) { console.error(e); } return { modus: "haekchen", ab: "23:00" }; };
  M.garminAuto = () => garminAuto();
  /** Lief das Nacht-Update heute schon? Dann geht ein neuer Auftrag für morgen erst in der nächsten Nacht – zu spät (nur noch im Chat). */
  const nachtGelaufen = () => { const m = /^(\d{2})\.(\d{2})\.(\d{4})/.exec(String(C.D.updated || "")); return !!m && C.D.updated_lauf === "Nacht-Update" && `${m[3]}-${m[2]}-${m[1]}` === heute(); };
  const istAktiv = (A) => A && (A.lokal || A.a.status === "offen") && A.a.modus !== "aus";
  /** Auftrag für einen Tag neu anlegen (Momentaufnahme der Einheiten von Mein Plan). uids (V7.3, «Export» einer Einheit): nur diese Einheiten
   *  (Auftrag mit «teil»); ohne uids alle Einheiten des Tages. */
  async function garminAuftragSpeichern(ds, modus, uids) {
    if (P().entwurf && P().entwurf.aktiv()) return IM_ENTWURF;              // V7.9: nie einen Entwurf an Garmin
    const x = tagVon(ds); if (!x) return "Tag nicht berechenbar";
    const I = UI().Inbox; if (!I || !I.data) return "Speicher auf diesem Gerät nicht verfügbar";
    if (!Array.isArray(I.data.garmin_senden)) I.data.garmin_senden = [];
    const U = x.t.rennen ? [] : uids ? x.t.einheiten.filter((e) => uids.has(e.uid)) : x.t.einheiten;
    await I.upsert("garmin_senden", V66().garminAuftrag(ds, U, skalen(), modus, new Date().toISOString(), Object.assign(swOpt(ds, x.K), ampelOpt(ds, x.K), uids ? { teil: true } : {})));
    try { await zwiftNach(ds); } catch (e) { console.warn(e); }               // zwift-ersetzt-1.0: Garmin und Zwift bekommen dieselbe Fassung
    neuZeichnen();
    return null;
  }
  /** Auswahl eines Auftrags mit «teil»: seine Einheiten (auch die nicht sendbaren). */
  const auswahl = (a) => new Set([...(a.einheiten || []), ...(a.ohne || [])].map((u) => u && u.uid).filter(Boolean));
  /** Nach einer Änderung: offene Aufträge der betroffenen Tage mit der neuen Fassung erneuern (gleicher Modus, gleiche Auswahl). Eine verschobene
   *  Einheit bleibt ausgewählt, wenn sie es am alten Tag war (V7.3). */
  async function auftraegeNachfuehren(tage, a) {
    // Verschoben: war die Einheit am alten Tag zum Senden gewählt, kommt sie am neuen Tag mit (dort ohne offenen Auftrag: neuer Auftrag mit Auswahl)
    const B = a && a.art === "verschieben" ? auftrag(a.date) : null, mit = !!(B && istAktiv(B) && (!B.a.teil || auswahl(B.a).has(a.uid)));
    for (const d of tage) {
      const A = auftrag(d);
      if (!(istAktiv(A) && garminFenster(d))) {
        if (mit && d === a.nach && garminFenster(d)) await garminAuftragSpeichern(d, B.a.modus, new Set([a.uid, ...gesendet().filter((g) => g && g.date === d && !g.entfernt).map((g) => g.uid)]));
        continue;
      }
      let uids = A.a.teil ? auswahl(A.a) : null;
      if (uids && mit && a.nach === d) uids.add(a.uid);
      await garminAuftragSpeichern(d, A.a.modus, uids);
    }
  }
  M.auftrag = (ds) => (bereit() ? auftrag(ds) : null);
  /** V9.6 garmin-auto-1.0, «Alle Tage» (nur wenn Silas es in den Planeinstellungen einschaltet): für jeden Tag von morgen bis eine Woche voraus mit
   *  sendbaren Einheiten einen Auftrag «auto» anlegen bzw. erneuern – nur, wenn sich die Fassung ändert. Ein Tag mit «aus» bleibt aus, ein Auftrag
   *  «senden» (von Hand) bleibt, wie er ist. Grenze: Aufträge entstehen im Browser – ohne geöffnete Seite bleibt der zuletzt angelegte Stand. */
  M.alleTage = async function () {
    try { await M.zwiftAuto(); } catch (e) { console.warn(e); }                          // V9.25.0 zwift-auto-1.0
    if (!bereit() || garminAuto().modus !== "alle" || (P().entwurf && P().entwurf.aktiv())) return 0;
    const fp = (L) => (L || []).map((u) => `${u.uid}:${u.fassung}:${(u.ampel && u.ampel.fassung) || ""}:${(u.zwift && u.zwift.fassung) || ""}`).sort().join("|");
    let n = 0;
    for (let i = 1; i <= 7; i++) {
      const d = add(heute(), i), A = auftrag(d);
      if (i === 1 && nachtGelaufen()) continue;                                   // für morgen ist es heute zu spät (nur noch im Chat)
      if (A && (A.lokal || A.a.status === "offen") && A.a.modus !== "auto") continue;   // «aus» bleibt aus, «senden» bleibt
      const x = tagVon(d); if (!x || x.t.rennen) continue;
      const uids = A && A.a.modus === "auto" && A.a.teil && (A.lokal || A.a.status === "offen") ? auswahl(A.a) : null;
      const U = uids ? x.t.einheiten.filter((e) => uids.has(e.uid)) : x.t.einheiten;
      const neu = V66().garminAuftrag(d, U, skalen(), "auto", "", Object.assign(swOpt(d, x.K), ampelOpt(d, x.K)));
      if (!(neu.einheiten || []).length) continue;
      if (A && A.a.modus === "auto" && (A.lokal || A.a.status === "offen") && fp(neu.einheiten) === fp(A.a.einheiten)) continue;
      if (A && !A.lokal && A.a.status === "erledigt" && fp(neu.einheiten) === fp(A.a.einheiten)) continue;   // schon so gesendet
      if (!(await garminAuftragSpeichern(d, "auto", uids))) n++;
    }
    return n;
  };
  /** V7.4 ampel-plan-1.0: offene Aufträge einer Woche erneuern, wenn sich die Einheiten durch die Ampel geändert haben (nachgeholte Einheit an einem
   *  kommenden Tag, «Trotzdem wie geplant»). Gleicher Modus, gleiche Auswahl; unveränderte Aufträge bleiben, wie sie sind. */
  M.auftraegeAbgleichen = async function (mo) {
    if (!bereit()) return;
    const fp = (L) => (L || []).map((u) => `${u.uid}:${u.fassung}:${(u.ampel && u.ampel.fassung) || ""}:${(u.zwift && u.zwift.fassung) || ""}`).sort().join("|");
    for (let i = 0; i < 7; i++) {
      const d = add(mo, i), A = auftrag(d);
      if (!(istAktiv(A) && garminFenster(d))) continue;
      const x = tagVon(d); if (!x) continue;
      const uids = A.a.teil ? auswahl(A.a) : null, U = x.t.rennen ? [] : uids ? x.t.einheiten.filter((e) => uids.has(e.uid)) : x.t.einheiten;
      const neu = V66().garminAuftrag(d, U, skalen(), A.a.modus, "", Object.assign(swOpt(d, x.K), ampelOpt(d, x.K)));
      if (fp(neu.einheiten) !== fp(A.a.einheiten)) await garminAuftragSpeichern(d, A.a.modus, uids);
    }
  };
  /** V7.3 «Export» einer Einheit: Auftrag des Tages mit dieser Einheit (weg = austragen) und allen, die schon in Garmin oder im offenen Auftrag sind. */
  M.einheitSenden = async function (ds, uid, modus, weg) {
    if (!bereit()) return "Seite noch nicht bereit";
    if (P().entwurf && P().entwurf.aktiv()) return IM_ENTWURF;
    const A = auftrag(ds), uids = new Set(gesendet().filter((g) => g && g.date === ds && !g.entfernt).map((g) => g.uid));
    if (!weg && istAktiv(A) && !A.a.teil) return garminAuftragSpeichern(ds, modus);       // ganzer Tag schon im Auftrag: bleibt ganz (neuer Modus)
    if (istAktiv(A)) for (const u of A.a.teil ? auswahl(A.a) : (tagVon(ds) || { t: { einheiten: [] } }).t.einheiten.map((e) => e.uid)) uids.add(u);
    if (weg) uids.delete(uid); else uids.add(uid);
    return garminAuftragSpeichern(ds, modus, uids);
  };
  M.garminFenster = (ds) => bereit() && garminFenster(ds);
  M.garminHeute = (ds) => bereit() && garminHeute(ds);
  M.heuteWann = HEUTE_WANN;
  M.nachtGelaufen = () => bereit() && nachtGelaufen();
  M.gesendet = () => (bereit() ? gesendet() : []);
  /** coach-garmin-1.0 (Silas 11.12.2026: Der Coach ändert am Morgen eine Einheit, die abends schon an Garmin ging; die Bestätigung auf der Seite gilt als sein Ja): Hat sich eine heute
   *  schon gesendete Einheit geändert (andere Fassung) oder steht sie nicht mehr im Plan, legt die Seite einen Auftrag «heute» an (mit allen heute schon gesendeten Einheiten, wie «Heute senden»).
   *  Das Tag-Update sendet die neue Fassung, trägt die alte aus und löscht sie (nur eigene Vermerke; Enduco-Workouts nie). Nichts auf der Uhr → nichts senden; nur heute, nur bis 22:30,
   *  nie im Bearbeiten-Modus. → null (nichts zu tun) | { geaendert, weg } | { fehler } */
  M.heuteNachfuehren = async function (ds, opt) {
    if (!bereit() || !garminHeute(ds)) return null;
    if (P().entwurf && P().entwurf.aktiv()) return null;
    const G = gesendet().filter((g) => g && g.date === ds && !g.entfernt);
    if (!G.length) return null;                                                      // nichts auf der Uhr: nichts senden
    const x = tagVon(ds); if (!x) return null;
    const A = auftrag(ds), Aa = A && (A.lokal ? Object.assign({ status: "offen" }, A.a) : A.a);
    const E = x.t.rennen ? [] : x.t.einheiten, hier = new Set(E.map((e) => e.uid));
    const geaendert = E.filter((e) => { try { return V66().garminStand(e, ds, skalen(), G, Aa, swOpt(ds, x.K)) === "geaendert"; } catch (err) { console.error(err); return false; } }).map((e) => e.uid);
    const weg = G.filter((g) => !hier.has(g.uid)).map((g) => g.uid);
    if (!geaendert.length && !weg.length) return null;
    if (opt && opt.trocken) return { geaendert, weg };                                 // V9.99.130: nur wissen, ob etwas zu ersetzen wäre
    const uids = new Set(G.map((g) => g.uid).filter((u) => hier.has(u)));
    const f = await garminAuftragSpeichern(ds, "heute", uids);
    return f ? { fehler: f } : { geaendert: geaendert.length, weg: weg.length };
  };
  /** Ist die Einheit schon auf der Uhr (gesendet, nicht ausgetragen)? «ja» = das Tag-Update kann sie heute noch ersetzen, «spaet» = nach 22:30, sonst null. */
  M.heuteAufUhr = (ds, uid) => (bereit() && ds === heute() && gesendet().some((g) => g && g.date === ds && g.uid === uid && !g.entfernt) ? (garminHeute(ds) ? "ja" : "spaet") : null);

  /** V9.99.120 senden-sichtbar-1.0 (Prüfung 21.12.2026): Ist das Senden für heute oder morgen gescheitert (Auftrag mit Fehler oder abgelehnt) und steht eine sendbare Einheit nicht auf der Uhr?
   *  → { ds, uids, titel, grund } oder null. Nur dieser Stand: ein neuer Auftrag auf dem Gerät (Heute senden) ersetzt ihn sofort. */
  function nichtAufUhrStand(ds, t, uid) {
    if (!bereit() || !t || t.rennen || ds < heute() || ds > add(heute(), 1)) return null;
    if (P().entwurf && P().entwurf.aktiv()) return null;
    const A = auftrag(ds), a = A && A.a;
    if (A && A.lokal) return null;                                              // neu beauftragt: wartet auf das nächste Update
    const abg = (C.D.garmin_abgelehnt || []).filter((x) => x && x.id === "gs-" + ds && (!a || String(x.erstellt || "") >= String(a.erstellt || ""))).pop();
    const fehler = a && a.status === "fehler" ? (a.fehler || []).filter(Boolean) : [];
    if (!fehler.length && !(a && a.status === "fehler") && !abg) return null;
    const da = new Set(gesendet().filter((g) => g && g.date === ds && !g.entfernt).map((g) => g.uid));
    const imAuftrag = a && a.teil ? auswahl(a) : null;
    const L = (t.einheiten || []).filter((e) => !V66().garminGrund(e) && !da.has(e.uid) && (!uid || e.uid === uid) && (!imAuftrag || imAuftrag.has(e.uid)));
    if (!L.length) return null;
    const roh = fehler.length ? fehler.join("; ") : abg ? String(abg.grund || "") : "";
    const grund = roh.length > 150 ? roh.slice(0, 147).trimEnd() + " …" : roh;
    return { ds, uids: L.map((e) => e.uid), titel: L.map((e) => e.titel), grund, heute: ds === heute(), da: [...da] };
  }
  /** senden-haengt-1.0 (V9.99.150, Fall vom 23.12.2026: ein Update übernahm «Heute senden», sendete aber nicht, die Seite zeigte weiter «Wird gesendet»): Einheiten eines Auftrags, der schon hätte ausgeführt sein müssen und die
   *  nicht (oder in alter Fassung) auf der Uhr sind; gemachte zählen nicht mehr. → { art, um, L: [{ uid, titel }], alt, uids } oder null */
  function haengtStand(ds, t, uid) {
    if (!t || t.rennen || ds < heute() || ds > add(heute(), 1) || (P().entwurf && P().entwurf.aktiv())) return null;
    const A = auftrag(ds); if (!A) return null;
    const h = V66().auftragHaengt({ auftrag: A.lokal ? Object.assign({}, A.a, { status: "offen" }) : A.a, lokal: A.lokal, updated: C.D.updated, lauf: C.D.updated_lauf, heute: heute() }); if (!h) return null;
    const G = gesendet(), im = auswahl(A.a), K = (tagVon(ds) || {}).K, gemacht = new Set((C.D.activities || []).filter((x) => x && x.date === ds).map((x) => x.sport));
    const st = (e) => { try { return V66().garminStand(e, ds, skalen(), G, null, swOpt(ds, K)); } catch (err) { console.error(err); return "gesendet"; } };
    const L = (t.einheiten || []).filter((e) => im.has(e.uid) && (!uid || e.uid === uid) && !V66().garminGrund(e) && !gemacht.has(e.sport)).map((e) => ({ uid: e.uid, titel: e.titel, stand: st(e) })).filter((x) => x.stand !== "gesendet");
    return L.length ? Object.assign(h, { L, alt: L.some((x) => x.stand === "geaendert"), uids: [...im] }) : null;
  }
  const haengtZeile = (ds, h) => {
    const morgen = ds !== heute(), offen = garminHeute(ds), CHAT = morgen ? "«schick die Einheiten von morgen an Garmin»" : "«schick die Einheiten von heute an Garmin»";
    const was = h.art === "liegen" ? `das Update um ${esc(h.um)} hat den Auftrag übernommen, aber nicht gesendet` : h.art === "nicht_da" ? `das Update um ${esc(h.um)} hat den Auftrag nicht bekommen` : "das Nacht-Update hat nicht gesendet";
    const knopf = !morgen && offen && h.art !== "liegen" ? `<button type="button" class="btn nau-knopf" data-nau="${esc(ds)}" data-nau-modus="heute" data-nau-uids="${esc(h.uids.join(","))}">Heute senden</button>` : "";
    const dann = morgen ? `Morgen früh hier auf «Heute senden» tippen oder jetzt im Chat ${CHAT}.` : !offen ? `Heute geht es nur noch im Chat: ${CHAT}.` : h.art === "liegen" ? `Das nächste Update (${V66().naechstesUpdate(new Date())} Uhr) versucht es nochmals. Eilt es: im Chat ${CHAT}.` : `Eilt es: im Chat ${CHAT}.`;
    return `<div class="nau" role="alert"><p class="warn-t"><b>Noch nicht auf der Uhr:</b> ${h.L.map((x) => `«${esc(x.titel)}»`).join(", ")} – ${was}.${h.alt ? " Auf der Uhr steht noch die alte Fassung." : ""}</p>${knopf}<p class="hint">${dann}</p><p class="warn-t" data-nauf hidden></p></div>`;
  };
  /** Zeile «Nicht auf der Uhr» (Start, Einheit, Tagesblatt) mit «Heute senden» bzw. «Nochmals senden»; ohne gescheitertes Senden leer. Wartet ein Auftrag «heute», eine ruhige Zeile. */
  M.nichtAufUhr = (ds, t, uid) => {
    if (!bereit()) return "";
    const x = nichtAufUhrStand(ds, t, uid);
    if (!x) {
      const hg = haengtStand(ds, t, uid); if (hg) return haengtZeile(ds, hg);                // senden-haengt-1.0
      const A = ds === heute() ? auftrag(ds) : null;
      return A && A.a && A.a.modus === "heute" && istAktiv(A) && !(uid && A.a.teil && !auswahl(A.a).has(uid)) ? `<p class="hint nau-wartet" role="status">${V6().icon("uhr", 14)} Wird gesendet ${HEUTE_WANN}.</p>` : "";
    }
    const zuSpaet = ds === heute() || (ds === add(heute(), 1) && nachtGelaufen());
    const modus = x.heute ? "heute" : "senden";
    const knopf = x.heute ? (garminHeute(ds)
      ? `<button type="button" class="btn nau-knopf" data-nau="${esc(ds)}" data-nau-modus="heute" data-nau-uids="${esc(x.uids.concat(x.da).join(","))}">Heute senden</button><p class="hint">Gesendet wird ${HEUTE_WANN}; auf die Uhr kommt es beim nächsten Synchronisieren.</p>`
      : `<p class="hint">Für heute geht es jetzt nur noch im Chat («schick die Einheiten von heute an Garmin»).</p>`)
      : (garminFenster(ds) && !zuSpaet
        ? `<button type="button" class="btn nau-knopf" data-nau="${esc(ds)}" data-nau-modus="${modus}" data-nau-uids="${esc(x.uids.concat(x.da).join(","))}">Nochmals senden</button>`
        : `<p class="hint">Das Nacht-Update ist heute schon gelaufen – für morgen geht es nur noch im Chat.</p>`);
    return `<div class="nau" role="alert"><p class="warn-t"><b>Nicht auf der Uhr:</b> ${x.titel.map((y) => `«${esc(y)}»`).join(", ")} – das Senden ist gescheitert${x.grund ? ` (${esc(x.grund)})` : ""}.</p>${knopf}<p class="warn-t" data-nauf hidden></p></div>`;
  };
  /** Knöpfe «Heute senden» / «Nochmals senden» in einem Bereich binden; danach zeichnet sich die Seite neu (Ereignis «meinplan»). */
  M.nauBinden = (root, danach) => {
    if (!root) return;
    root.querySelectorAll("[data-uhrweg]").forEach((b) => (b.onclick = async () => {
      b.disabled = true; let r = null; try { r = await M.heuteNachfuehren(b.dataset.uhrweg); } catch (e) { console.error(e); r = { fehler: "Ging nicht" }; }
      if (r && r.fehler) { b.disabled = false; const p = (b.closest(".nau") || root).querySelector("[data-nauf]"); if (p) { p.textContent = r.fehler; p.hidden = false; } return; }
      if (danach) danach();
    }));
    root.querySelectorAll("[data-nau]").forEach((b) => (b.onclick = async () => {
      const ds = b.dataset.nau, uids = new Set(String(b.dataset.nauUids || "").split(",").filter(Boolean));
      b.disabled = true;
      const f = await garminAuftragSpeichern(ds, b.dataset.nauModus || "senden", uids);
      if (f) { b.disabled = false; const p = (b.closest(".nau") || root).querySelector("[data-nauf]"); if (p) { p.textContent = f; p.hidden = false; } return; }
      if (danach) danach();
    }));
  };

  /** Kontext für V66.aendern aus der Woche, wie sie gilt (Vorschlag, Verfügbarkeit, Verteilung, Erholungswoche, Aktivitäten draussen). */
  function aendernCtx(K, mo, a) {
    const vorschlag = (d) => ((K.w0 || K.w).tage.find((t) => t.date === d) || { einheiten: [] }).einheiten;
    const roh = (d) => ((K.w0roh || K.w0 || K.w).tage.find((t) => t.date === d) || { einheiten: [] }).einheiten;
    // V9.2 umplanen-1.0: heute ist fest, sobald heute schon trainiert wurde (eine Aktivität von heute); Regel 2 des Krafttrainings nach dem Verteilen; TL ≈ für «fehlt»
    const BZ = bezug(K), h = heute(), heuteFest = (C.D.activities || []).some((x) => x && x.date === h && (!window.FK || !window.FK.zaehltSport || window.FK.zaehltSport(x)));   // kraft-last-1.0: Kraft allein macht den Tag nicht fest
    const abstimmen = window.V76 && window.V76.abstimmen && K.w0roh && K.w0roh.kraft ? (tage) => { const w = window.V76.abstimmen({ kraft: K.w0roh.kraft, tage, hinweise: [] }, { ctxE: K.ctxE }); return w && w.tage ? w.tage : tage; } : null;
    const rennen = (d) => ((K.w0 || K.w).tage.find((t) => t.date === d) || {}).rennen || undefined;
    const vorRennen = (d) => ((K.w0 || K.w).tage.find((t) => t.date === d) || {}).vorRennen || undefined;
    const heuteSport = heuteFest ? (C.D.activities || []).filter((x) => x && x.date === h).map((x) => (V6() && V6().sportVon ? V6().sportVon(x) : x.sport)) : [];          // krank-voraus-1.0
    // touren-bilanz-1.0: wie viel die laufende Woche bis gestern über Mein Plan liegt (alle Sportarten, Touren wie im Coach gezählt) – «Zeit als Ziel» füllt dann entsprechend weniger
    let mehrMin = 0;
    if (mo === montag(h) && h > mo && window.V83 && window.V83.bilanz) try {
      const L = []; for (let d = mo; d < h; d = add(d, 1)) { const t = (K.w.tage || []).find((x) => x.date === d); L.push({ date: d, plan: (t && !t.rennen ? t.einheiten : []) || [], ist: (C.D.activities || []).filter((x) => x && x.date === d && x.sport !== "kraft").map((x) => ({ sport: x.sport, typ: x.typ, min: (isNum(x.mv) ? x.mv : x.dur || 0) / 60, tss: x.tss })) }); }
      const BZ = bezug(K), B = window.V83.bilanz(L, { tl: (e) => lastGeplant(e, BZ).tl }); mehrMin = Math.max(0, (B.tl.ist - B.tl.plan) / window.V83.TL_MIN);      // bilanz-last-1.0: nach Trainingslast
    } catch (e) { console.error(e); }
    return { heute: h, heuteSport, mehrMin, montag: mo, vorschlag, roh, rennen, vorRennen, verf: K.verf || null, verteilt: !!K.verteilt, ctxE: K.ctxE, lang: K.lang || null, heuteFest, abstimmen,
      vorher: K.vorher || null, vorherDatum: K.vorherDatum || null,                     // V9.2.1 umplanen-1.1: Sonntag davor bindet den Montag
      ziel: K.ziel || null,                                                              // V9.5 zeit-intensitaet-1.0: Verdichten und Zeit als Ziel wie im Vorschlag
      wetter: window.WP ? window.WP.karte() : null,                                      // V9.78.0 wetter-plan-1.0
      tl: (e) => { try { return V66().schaetzung(e, BZ).tl; } catch (err) { return null; } },
      o: { phase: K.w.phase, css_s: K.css ? K.css.s : null, kurz: !!(K.w.taper || K.w.erholung) }, jetzt: new Date().toISOString(),
      krankTag: K.E75 && K.E75.krank && K.E75.krank.von && K.E75.krank.bis ? (d) => d >= K.E75.krank.von && d <= K.E75.krank.bis : null,      // krank-nicht-nachholen-1.0
      nachTouren: K.nachTouren || null,                                                  // touren-woche-1.0, freier-tag-1.0
      gross: K.gross || null,                                                            // grosser-tag-1.0
      erholung: K.erh || null, grund: a && a.art === "erholung" ? "Ampel: mehrere Tage «vorsichtig» (ampel-plan-1.0)" : null,
      ersetzen: window.V77 ? (E, x) => window.V77.ersetzenGespeichert(E, x.akt, heute(), K.ctxE, x.schon, x.schonHart) : null };   // V7.7 aktivitaet-plan-1.0
  }
  /** V9.99.19 ergebnis-liste-1.0 (Silas 10.12.2026, wie enduco «Trainings getauscht»): nach jeder Änderung, die du an einer Einheit machst (verschieben, kürzen oder
   *  verlängern, entfernen, hinzufügen, ersetzen), zeigt die Seite die Ergebnisliste mit «Akzeptieren» und «Verwerfen» (V78UI). Hier nur die Anfrage: kurz verzögert, damit das
   *  Blatt, aus dem die Änderung kam, zuerst zugeht; ein neuer Bericht ersetzt die Anfrage. «stumm» (Serien über mehrere Wochen) fragt nicht. */
  const ERG_ARTEN = new Set(["verschieben", "dauer", "entfernen", "hinzufuegen", "ersetzen", "einheit", "wechseln"]);
  let ERG_T = 0;
  function ergebnisAnfrage(mo, art) {
    const B = BERICHT; if (!B || B.mo !== mo || B.leer || !B.zeilen || !B.zeilen.length) return;
    clearTimeout(ERG_T);
    ERG_T = setTimeout(() => { try { document.dispatchEvent(new CustomEvent("plan-ergebnis", { detail: { mo, art, B } })); } catch (e) { console.error(e); } }, 150);
  }
  /** Eine Änderung anwenden (V66.aendern) und über «Direkt speichern» sichern; → Fehlertext oder null.
   *  V9.2 umplanen-1.0: jede Änderung an Einheiten oder Sperren rechnet danach die ganze Woche neu (planen); «umplanen»/«anpassen» nur das. */
  // V9.99.116 sperre-hand-1.0 (Silas 20.12.2026: «ich kann selber Trainings nicht löschen, wenn sie gesperrt sind – nur die Webseite darf das nicht»): was du in der Seite selbst
  // änderst (hinzufügen, entfernen, Dauer, verschieben, Einheit), geht auch an gesperrten Tagen und mit gesperrten Einheiten; die Sperre bleibt stehen. Coach, Aktivität, Ampel und
  // Umplanen laufen nicht über hier und lassen Gesperrtes weiter in Ruhe.
  const HAND_ARTEN = new Set(["hinzufuegen", "entfernen", "dauer", "verschieben", "einheit", "wechseln"]);
  async function aendern(mo, a) {
    if (!bereit()) return "Seite noch nicht bereit";
    if (a && HAND_ARTEN.has(a.art) && a.hand !== true) a = Object.assign({}, a, { hand: true });
    if (a && (UMPLANEN_NACH.has(a.art) || a.art === "umplanen" || a.art === "anpassen") && !(add(mo, 6) < heute())) {
      const nur = a.art === "umplanen" || a.art === "anpassen";
      const f = await planen(mo, { aktionen: nur ? [] : [a], ausgleichen: !!a.ausgleichen, weiter: !!a.weiter, grund: nur ? "anpassen" : a.art });   // V9.27: weiter = der nächste Wochenplan
      if (!f && !nur && !a.stumm && ERG_ARTEN.has(a.art)) ergebnisAnfrage(mo, a.art);      // V9.99.19 ergebnis-liste-1.0
      return f;
    }
    const K = kontext(mo); if (!K) return "Plan dieser Woche nicht berechenbar";
    const r = V66().aendern(P().planEintrag(mo), a, aendernCtx(K, mo, a));
    if (r.fehler) return r.fehler;
    const EN = P().entwurf;
    if (EN && EN.aktiv()) { EN.neu(mo, r.eintrag, a); neuZeichnen(); return null; }   // V7.9 bearbeiten-1.0: im Bearbeiten-Modus erst mit ✓ gespeichert
    const I = UI().Inbox; if (!I || !I.data) return "Speicher auf diesem Gerät nicht verfügbar";
    if (!Array.isArray(I.data.planwoche)) I.data.planwoche = [];
    await I.upsert("planwoche", r.eintrag);
    const tage = a.date ? [a.date].concat(a.nach ? [a.nach] : []) : Array.from({ length: 7 }, (_, i) => add(mo, i));
    try { await auftraegeNachfuehren(tage.filter((d) => d >= heute()), a); } catch (e) { console.error(e); }
    try { await M.alleTage(); } catch (e) { console.error(e); }                           // V9.6 garmin-auto-1.0
    neuZeichnen();
    return null;
  }
  M.aendern = aendern;
  /** V9.99.130 intensitaet-aendern-1.0: Lässt sich die Intensität dieser Einheit ändern? Rad, Laufen, Schwimmen ab heute; nicht Tests, Kurs, Koppellauf (gehört zur Ausfahrt), Aktivierung, eigene Aktivitäten und Rennen. */
  M.wechselbar = (e, ds) => !!e && ds >= heute() && ["rad", "lauf", "schwimm"].includes(e.sport) && !e.test && !["test", "koppel", "aktivierung", "draussen", "eigen"].includes(e.art) && !["schwimm_kurs", "aktivierung", "eigen"].includes(e.vorlage || e.id);
  /** Was sich in der Woche mitändert (V83.wechsel): neue Vorlage und Dauer für die Einheit uid am Tag ds. → { aktionen, zeilen, hinweise } oder null */
  M.wechselFolge = function (ds, uid, vorlage, dauer, tage) {
    if (!bereit() || !window.V83 || !window.V83UI || !window.V83UI.wechselLage) return null;
    const T = tage || window.V83UI.wechselLage(ds), i = T ? T.findIndex((t) => t.date === ds) : -1; if (i < 0) return null;
    const alt = T[i].einheiten.find((x) => x.uid === uid), n = alt ? V66().einheit({ uid, vorlage, dauer, quelle: "eigen", drinnen: !!alt.drinnen }, T[i].ctx) : null;
    return n ? window.V83.wechsel(T, i, uid, n, heute()) : null;
  };
  /** Den Wechsel mit allem, was dazugehört, in einem Schritt anwenden (ein Bericht, ein «Verwerfen»). → Fehlertext oder null */
  M.wechseln = async function (ds, folge) {
    if (!bereit()) return "Seite noch nicht bereit";
    if (!folge || !folge.aktionen || !folge.aktionen.length) return "Nichts zu ändern";
    const mo = montag(ds), f = await planen(mo, { aktionen: folge.aktionen, grund: "wechseln" });
    if (!f) ergebnisAnfrage(mo, "wechseln");
    return f;
  };

  /* ---------- V9.2 umplanen-1.0 (Auftrag «Woche wie Enduco», Etappe W1): jede Einstellung rechnet die ganze Woche neu ---------- */
  const V92 = () => window.V92;
  /** Diese Änderungen rechnen danach die Woche neu (Auslöser; «leeren», «festhalten», «neuberechnen», «verwerfen», «erholung» haben ihre eigene Regel). */
  const UMPLANEN_NACH = new Set(["hinzufuegen", "entfernen", "dauer", "verschieben", "einheit", "ersetzen", "wechseln", "aktivitaet", "aktivitaet_weg", "sperren", "entsperren"]);
  let BERICHT = null;                                                       // letzter Bericht – bleibt bis zum Wegwischen
  const ENT_LISTE = new Map();                                              // Bearbeiten-Modus: Einheiten jeder Woche vor dem ersten Schritt (für die Garmin-Auswahl beim ✓)
  const wochenTage = (mo) => Array.from({ length: 7 }, (_, i) => add(mo, i));
  /** Garmin: Einheiten, die in einem offenen Auftrag der Woche zum Senden gewählt sind → Map uid → Modus (ganzer Tag: alle Einheiten des Tages). */
  function auswahlWoche(mo) {
    const out = new Map();
    for (const d of wochenTage(mo)) {
      const A = auftrag(d); if (!(istAktiv(A) && garminFenster(d))) continue;
      for (const u of auswahl(A.a)) if (u) out.set(u, A.a.modus);             // Momentaufnahme des Auftrags: was gesendet werden soll
    }
    return out;
  }
  /** Stand einer Woche vor bzw. nach einer Änderung: gespeicherter Eintrag (für ↶), Einheiten von Mein Plan (für den Bericht), Wochenlast, Garmin-Auswahl. */
  function stand(mo) {
    const K = kontext(mo); if (!K) return null;
    const w = K.wPlan || K.w, E = P().planEintrag(mo), kopf = wochenKopf(mo, Object.assign({}, K, { w }));
    return { mo, E: E ? JSON.parse(JSON.stringify(E)) : null, liste: V92() ? V92().liste(w.tage) : [], tl: kopf.planTl, min: Math.round(kopf.planMin), tlOffen: kopf.tlOffen, auswahl: auswahlWoche(mo) };
  }
  M.stand = (mo) => (bereit() ? stand(mo) : null);
  /** Garmin-Aufträge aller sieben Tage nachführen (umplanen-1.0): Tage mit offenem Auftrag bekommen die neue Fassung (gleicher Modus); gewählte Einheiten bleiben
   *  gewählt, auch an ihrem neuen Tag (dort ohne Auftrag: neuer Auftrag mit ihrem Modus); was nicht mehr am Tag steht, fällt aus dem Auftrag. Heute nie. */
  async function auftraegeWoche(mo, vorAuswahl, vorListe) {
    const K = kontext(mo); if (!K) return;
    // Kennungen können beim Umplanen wechseln (Wochen, die von selbst folgen, zählen am Tag durch): gewählte Einheiten über die Zuordnung vorher → nachher
    if (vorAuswahl && vorAuswahl.size && Array.isArray(vorListe) && V92()) {
      const Z = V92().zuordnung(vorListe, V92().liste((K.wPlan || K.w).tage)), neu = new Map();
      for (const [u, modus] of vorAuswahl) neu.set(Z.get(u) || u, modus);
      vorAuswahl = neu;
    }
    const fp = (L) => (L || []).map((u) => `${u.uid}:${u.fassung}:${(u.ampel && u.ampel.fassung) || ""}:${(u.zwift && u.zwift.fassung) || ""}`).sort().join("|");
    for (const d of wochenTage(mo)) {
      if (!garminFenster(d)) continue;
      const t = K.w.tage.find((x) => x.date === d), hier = t ? t.einheiten.map((e) => e.uid) : [], A = auftrag(d);
      const gewaehlt = hier.filter((u) => vorAuswahl && vorAuswahl.has(u));
      if (istAktiv(A)) {
        const uids = A.a.teil ? new Set(gewaehlt.concat([...auswahl(A.a)].filter((u) => hier.includes(u)))) : null;
        const x = tagVon(d); if (!x) continue;
        const U = x.t.rennen ? [] : uids ? x.t.einheiten.filter((e) => uids.has(e.uid)) : x.t.einheiten;
        const neu = V66().garminAuftrag(d, U, skalen(), A.a.modus, "", Object.assign(swOpt(d, x.K), ampelOpt(d, x.K), uids ? { teil: true } : {}));
        const gleich = fp(neu.einheiten) === fp(A.a.einheiten) && JSON.stringify([...(uids || [])].sort()) === JSON.stringify(A.a.teil ? [...auswahl(A.a)].sort() : []);
        if (!gleich) await garminAuftragSpeichern(d, A.a.modus, uids);
      } else if (gewaehlt.length && !(d === add(heute(), 1) && nachtGelaufen())) {
        await garminAuftragSpeichern(d, vorAuswahl.get(gewaehlt[0]), new Set(gewaehlt.concat(gesendet().filter((g) => g && g.date === d && !g.entfernt).map((g) => g.uid))));
      }
    }
  }
  const leerE = (E) => !E || (!Object.keys(E.tage || {}).length && !(E.gestrichen && E.gestrichen.length) && !E.erholung && !E.erholung_aus && !E.gross && !E.zielAus);   // V9.5: «Neu» ohne Stellschrauben
  /** V9.2.1 umplanen-1.1 (Folgewoche, Silas 22.11.2026: «die Woche darauf auch, wenn es einen Einfluss hat»): nach einer gespeicherten Änderung an Woche mo
   *  auch die Woche danach neu planen – ihr Montag hängt am neuen Sonntag (harte Einheit an Land, Krafttraining, lange Aktivität draussen), die Läufe im
   *  Aufbau-Fenster zählen mit (aufbau-1.2). Gespeicherte Wochen über umplanen (Eigenes, Sperren, Streichungen bleiben), Wochen ohne Eigenes folgen von selbst;
   *  die Garmin-Aufträge ihrer Tage werden nachgeführt. Last wird nicht in die Folgewoche nachgeholt (eigene Festlegung, plan.md). → Zeilen für den Bericht */
  async function folgeWoche(mo, vorFolge) {
    const m1 = add(mo, 7);
    if (P().projLeeren) P().projLeeren();                                     // der Sonntag dieser Woche ist neu
    const E1 = P().planEintrag(m1), gespeichert = !!(E1 && (Object.keys(E1.tage || {}).length || (E1.gestrichen && E1.gestrichen.length)));
    if (!gespeichert && !wochenTage(m1).some((d) => garminFenster(d))) return folgeZeilen(m1, vorFolge);
    const f = await planen(m1, { still: true, vor: vorFolge, ohneFolge: true });
    if (f) { console.error(f); return []; }
    return folgeZeilen(m1, vorFolge);
  }
  function folgeZeilen(m1, vorFolge) {
    if (!V92() || !vorFolge) return [];
    const nach = stand(m1); if (!nach) return [];
    const K1 = kontext(m1), E1 = P().planEintrag(m1);
    const mel = (E1 && E1.verteilung && E1.verteilung.meldungen) || (K1 && K1.w && K1.w.verteilung ? V66().verteilText(K1.w.verteilung) : []);
    const D = V92().diff(vorFolge.liste, nach.liste), g = V92().grundAus(mel), VOR = (K1 && K1.vorher) || [];
    // vom Montag weg, weil der Sonntag davor ihn bindet: dieser Grund zuerst
    const sonntag = V66().vortagBindet(VOR) ? (VOR.some((x) => x.sport === "kraft") ? "Krafttraining am Sonntag davor" : VOR.some((x) => x.art === "draussen") ? "lange Aktivität am Sonntag davor"
      : VOR.some((x) => V66().istTest(x) && x.sport !== "schwimm") ? "Stufentest am Sonntag davor" : "harte Einheit am Sonntag davor") : null;
    const grund = (titel, nachD) => (sonntag && D.verschoben.some((x) => x.titel === titel && x.nach === nachD && x.von === m1) ? sonntag : g(titel, nachD));
    return V92().zeilen(D, grund, V92().ersatzAus ? V92().ersatzAus(mel) : null).map((z) => "Nächste Woche: " + z);
  }
  /**
   * Zentral für alle Auslöser (umplanen-1.0): Verfügbarkeit (opt.vf, Einträge wie V66.vfEintrag) und Änderungen (opt.aktionen) anwenden, danach EINMAL die
   * ganze Woche neu (V66 «umplanen»), speichern – im Bearbeiten-Modus in den Entwurf (nichts an Garmin, keine Frage) –, Garmin-Aufträge der sieben Tage
   * nachführen und den Bericht merken. opt = { aktionen, vf, vor (Stand vor der ersten Änderung), ausgleichen, grund, bestaetigt: [{ date, min }],
   * ohneUmplanen, still (kein Bericht) }. Ändert ein Wochentag-Standard (vf-wt-…), rechnen auch die späteren gespeicherten Wochen neu. → Fehlertext oder null
   */
  async function planen(mo, opt) {
    if (!bereit()) return "Seite noch nicht bereit";
    opt = opt || {};
    const EN = P().entwurf, imEnt = !!(EN && EN.aktiv()), I = UI().Inbox;
    const vor = opt.vor || stand(mo);
    if (imEnt) {
      if (!EN.schritte().length) ENT_LISTE.clear();
      if (vor && !ENT_LISTE.has(mo)) ENT_LISTE.set(mo, vor.liste);
      const m1 = add(mo, 7);                                                   // V9.2.1: die Folgewoche, wie sie vor dem Entwurf war (Garmin-Zuordnung mit ✓)
      if (!ENT_LISTE.has(m1)) { const f = stand(m1); if (f) ENT_LISTE.set(m1, f.liste); }
    }
    // V9.2.1 umplanen-1.1 (Folgewoche): Stand der Woche danach vor der Änderung (Bericht, Garmin-Zuordnung, ↶)
    const vorFolge = !imEnt && !opt.ohneFolge && !(add(mo, 13) < heute()) ? opt.vorFolge || stand(add(mo, 7)) : null;
    const verf0 = (kontext(mo) || {}).verf || (P().verfuegbarkeit ? P().verfuegbarkeit() : null);
    const vf = (opt.vf || []).filter(Boolean);
    for (const e of vf) { const f = V66().vfPruefen(e); if (f) return f; }
    // V9.99.133: stellst du für einen Tag eine Aktivität draussen ein, an dem schon eine von Hand geplante steht, gilt die neue Einstellung (sonst bliebe die alte Dauer stehen); nicht an gesperrten Tagen
    const akWeg = [];
    if (!imEnt && window.V77 && I && I.data) {
      const AL = vf.some((e) => e.date && e.draussen) ? window.V77.liste(C.D.plan_aktivitaeten || [], I.data.aktivitaet || []) : new Map(), Em = P().planEintrag(mo);
      for (const e of vf) if (e.date && e.draussen && AL.has(e.date) && !(Em && Em.tage && Em.tage[e.date] && Em.tage[e.date].gesperrt)) akWeg.push({ date: e.date, alt: AL.get(e.date), am: new Date(Date.parse(e.geaendert) - 1).toISOString() });
      if (akWeg.length) {
        if (!Array.isArray(I.data.aktivitaet)) I.data.aktivitaet = [];
        for (const x of akWeg) await I.upsert("aktivitaet", { id: "ak-" + x.date, date: x.date, entfernt: true, v: window.V77.VERSIONS.aktivitaet, geaendert: x.am });
        opt = Object.assign({}, opt, { ak: (opt.ak || []).concat(akWeg.map((x) => ({ date: x.date, alt: x.alt }))), aktionen: (Em && Em.ganz ? akWeg.map((x) => ({ art: "aktivitaet_weg", date: x.date })) : []).concat(opt.aktionen || []) });
      }
    }
    const vfAlt = vf.map((e) => ({ id: e.id, alt: verf0 && verf0.eintrag ? verf0.eintrag(e.id) : null }));
    let vfVor = null;
    if (vf.length) {
      if (!imEnt && (!I || !I.data)) return "Speicher auf diesem Gerät nicht verfügbar";
      // vergangene Tage der laufenden Woche bleiben, wie sie gezeigt wurden (V7.2): vor der neuen Verfügbarkeit festhalten (im Bearbeiten-Modus im Entwurf)
      const moH = montag(heute()), EH = P().planEintrag(moH);
      if (heute() > moH && (!EH || !EH.ganz) && vf.some((e) => e.art === "wochentag" || (e.date && montag(e.date) === moH))) {
        const KH = kontext(moH), r = KH ? V66().aendern(EH, { art: "festhalten" }, aendernCtx(KH, moH, null)) : { fehler: "Plan dieser Woche nicht berechenbar" };
        if (r.fehler) return r.fehler;
        if (imEnt) EN.neu(moH, r.eintrag, { art: "festhalten" });
        else { if (!Array.isArray(I.data.planwoche)) I.data.planwoche = []; await I.upsert("planwoche", r.eintrag); }
      }
      if (imEnt) vfVor = EN.vfSetzen(vf);
      else { if (!Array.isArray(I.data.verfuegbarkeit)) I.data.verfuegbarkeit = []; for (const e of vf) await I.upsert("verfuegbarkeit", e); }
    }
    const zurueck = (f) => { if (vfVor) EN.vfZurueck(vfVor); return f; };
    const K = kontext(mo); if (!K) return zurueck("Plan dieser Woche nicht berechenbar");
    const ctx = aendernCtx(K, mo, opt.aktionen && opt.aktionen[0]);
    const vorE = P().planEintrag(mo);
    let E = vorE;
    for (const a of opt.aktionen || []) { const r = V66().aendern(E, a, ctx); if (r.fehler) return zurueck(r.fehler); E = r.eintrag; }
    // V9.99.120 hand-minimal-1.0: eine Handänderung (nur diese Arten, nie mit neuer Zeit, «Ausgleichen» oder «Weiter») lässt alle Tage, die sie nicht berührt, wie sie sind
    const FREI = { entfernen: (a) => [a.date], einheit: () => [], dauer: (a) => [a.date], verschieben: (a) => [a.date, a.nach], wechseln: (a) => [a.date] };
    const ak = opt.aktionen || [], frei = ak.length && !vf.length && !opt.weiter && !opt.ausgleichen && ak.every((a) => a && a.hand === true && FREI[a.art]) ? [...new Set(ak.flatMap((a) => FREI[a.art](a)))] : null;
    const keinNeu = frei ? ak.filter((a) => a.art === "entfernen").map((a) => a.date) : null;
    if (!opt.ohneUmplanen && !(add(mo, 6) < heute())) { const r = V66().aendern(E, { art: "umplanen", ausgleichen: !!opt.ausgleichen, weiter: !!opt.weiter, frei, keinNeu }, ctx); if (r.fehler) return zurueck(r.fehler); E = r.eintrag; }
    if (imEnt) EN.neu(mo, E, (opt.aktionen && opt.aktionen[0]) || { art: vf.length ? "verfuegbarkeit" : "umplanen" }, vfVor || undefined);
    else if (!(leerE(E) && !vorE)) {
      if (!I || !I.data) return "Speicher auf diesem Gerät nicht verfügbar";
      if (!Array.isArray(I.data.planwoche)) I.data.planwoche = [];
      await I.upsert("planwoche", E);
    }
    if (!imEnt) { try { await auftraegeWoche(mo, vor ? vor.auswahl : null, vor ? vor.liste : null); } catch (e) { console.error(e); } }
    // jede Woche so (Wochentag-Standard): auch spätere gespeicherte Wochen folgen der neuen Grenze
    const wt = !imEnt && vf.some((e) => e.art === "wochentag");
    if (wt) {
      const ids = new Set([...(C.D.plan_woche || []), ...((I.data || {}).planwoche || [])].filter((w) => w && w.montag > mo && w.ganz).map((w) => w.montag));
      for (const m of [...ids].sort()) { try { await planen(m, { still: true, ohneFolge: true }); } catch (e) { console.error(e); } }
    }
    let folge = [];
    if (vorFolge && !wt) { try { folge = await folgeWoche(mo, vorFolge); } catch (e) { console.error(e); } }
    if (!opt.still) BERICHT = berichtBauen(mo, vor, stand(mo), P().planEintrag(mo) || E, {   // V9.5: ohne Eigenes nicht gespeichert – das Protokoll des Umplanens zählt
       vfAlt, akAlt: opt.ak || [], grund: opt.grund, bestaetigt: opt.bestaetigt, entwurf: imEnt, folge, vorFolge });
    neuZeichnen();
    return null;
  }
  M.planen = async (mo, opt) => { const f = await planen(mo, opt); if (!f && opt && opt.zeigen) ergebnisAnfrage(mo, "woche"); return f; };      // zeigen: danach die Ergebnisliste mit «Verwerfen» (wochenwunsch-1.0)
  /** V9.99.1 status-1.0: nach einem Wechsel des Status (Krank, Verletzt, Trainingspause, wieder Aktiv) die laufende und die späteren gespeicherten Wochen neu rechnen.
   *  Vergangene Tage der laufenden Woche bleiben, wie sie gezeigt wurden (wie bei einer neuen Verfügbarkeit, V7.2); später nicht gespeicherte Wochen folgen von selbst.
   *  → Fehlertext oder null. */
  /** V9.99.146 status-festhalten-1.0: die laufende Woche festhalten, wie sie gezeigt wird – VOR dem Speichern des neuen Status (danach rechnet der Kontext schon mit ihm, und vergangene Tage bekamen
   *  nachträglich andere Einheiten: am Montag war frei, nach «Krank» am Dienstag stand dort eine Ausfahrt). → Fehlertext oder null */
  M.wocheFesthalten = async function () {
    if (!bereit()) return "Seite noch nicht bereit";
    if (M.imEntwurf()) return null;
    const moH = montag(heute()), EH = P().planEintrag(moH); if (!(heute() > moH) || (EH && EH.ganz)) return null;
    return aendern(moH, { art: "festhalten" });
  };
  M.statusNeu = async function () {
    if (!bereit()) return "Seite noch nicht bereit";
    if (M.imEntwurf()) return null;
    const I = UI().Inbox; if (!I || !I.data) return "Speicher auf diesem Gerät nicht verfügbar";
    const moH = montag(heute()), EH = P().planEintrag(moH);
    if (!Array.isArray(I.data.planwoche)) I.data.planwoche = [];
    if (heute() > moH && (!EH || !EH.ganz)) {
      const KH = kontext(moH), r = KH ? V66().aendern(EH, { art: "festhalten" }, aendernCtx(KH, moH, null)) : { fehler: "Plan dieser Woche nicht berechenbar" };
      if (r.fehler) return r.fehler;
      await I.upsert("planwoche", r.eintrag);
    }
    const ids = new Set([moH, ...[...(C.D.plan_woche || []), ...(I.data.planwoche || [])].filter((w) => w && w.montag > moH && w.ganz).map((w) => w.montag)]);
    for (const m of [...ids].sort()) { try { const f = await planen(m, { still: true, ohneFolge: true, grund: "status" }); if (f && m === moH) return f; } catch (e) { console.error(e); } }
    neuZeichnen();
    return null;
  };
  /** V9.99.122 status-absagen-1.0 (Plan-Prüfung 21.12.2026, 3.3): gesperrte Einheiten ab einem Tag in den nächsten Wochen (einzeln gesperrt oder an einem gesperrten Tag) – damit die Seite beim Wechsel
   *  auf Krank, Verletzt oder Trainingspause fragen kann, ob sie abgesagt werden. → [{ mo, date, uid, titel, sport, dauer }] */
  M.gesperrteAb = function (ab, wochen) {
    const out = [];
    if (!bereit() || !/^\d{4}-\d{2}-\d{2}$/.test(String(ab || ""))) return out;
    for (let i = 0; i < (wochen || 6); i++) {
      const mo = add(montag(ab), 7 * i); let K = null; try { K = kontext(mo); } catch (e) { K = null; }
      if (!K || !K.w || !Array.isArray(K.w.tage)) continue;
      for (const t of K.w.tage) if (t.date >= ab) for (const e of t.einheiten || []) if (e && e.uid && (e.gesperrt || t.gesperrt)) out.push({ mo, date: t.date, uid: e.uid, titel: e.titel, sport: e.sport, dauer: e.dauer });
    }
    return out;
  };
  /** status-absagen-1.0: die genannten gesperrten Einheiten von Hand entfernen (sperre-hand-1.0, ohne Ergebnisblatt). → Anzahl entfernt */
  M.absagen = async function (liste) {
    let n = 0;
    for (const x of liste || []) { const f = await aendern(x.mo, { art: "entfernen", date: x.date, uid: x.uid, stumm: true }); if (!f) n++; }
    return n;
  };
  M.uhrNoch = (ds) => { const x = tagVon(ds); return x ? uhrNochListe(ds, x.t) : []; };   // V9.2: gesendet, aber heute nicht mehr im Plan
  /** Kurzer Grund einer Zeile aus dem Zielprotokoll für das Bild (ergebnis-bild-1.0). */
  const kurzGrund = (z) => (z.art === "laenger" ? "Die Zeit war da" : z.art === "zusatz" ? "Zusätzlich, die Zeit war da" : z.art === "dicht" ? "Kürzer, dafür mit Tempo-Anteilen: gleiche Last" : "");
  /** Bericht nach dem Umplanen: was sich geändert hat (mit Grund), Wochenlast vorher → nachher, was fehlt, ↶ (Woche und Verfügbarkeit davor). */
  function berichtBauen(mo, vor, nach, E, o) {
    if (!V92() || !vor || !nach) return null;
    const D0 = V92().diff(vor.liste, nach.liste), V = E && E.verteilung ? E.verteilung : null;
    // V9.5 zeit-intensitaet-1.0: Verlängerung, zusätzliche Einheit und Verdichtung mit Grund (zuerst), statt der blossen Änderung
    const ZB = V92().zielBericht ? V92().zielBericht(D0, vor.liste, nach.liste, V && V.ziel && V66().zielZeilen ? V66().zielZeilen(V.ziel) : []) : { D: D0, zeilen: [] }, D = ZB.D;
    // V9.27 anpassen-grenzen-1.0: das Trainingsrelevanteste zuerst – Tests, dann Schlüsseleinheiten und lange Einheiten, dann der Rest (stabil; eigene Festlegung)
    const rang = (z) => (/test/i.test(z) ? 0 : /VO2|Schwelle|Tempo|Intervall|Laktat|Lang|Schlüssel/i.test(z) ? 1 : 2);
    const zeilen = ZB.zeilen.concat(V92().zeilen(D, V92().grundAus(V ? V.meldungen : []), V92().ersatzAus ? V92().ersatzAus(V ? V.meldungen : []) : null)).map((z, i) => ({ z, i })).sort((a, b) => rang(a.z) - rang(b.z) || a.i - b.i).map((x) => x.z);
    // ergebnis-bild-1.0: dieselben Änderungen als Bild-Einträge (Ergebnisblatt); was nicht Einheit-Änderung ist (Bestätigung, Woche danach) bleibt als Text in rest
    let detail = []; try { detail = V92().bild ? V92().bild(D0, V92().grundAus(V ? V.meldungen : []), (V && V.ziel && V66().zielZeilen ? V66().zielZeilen(V.ziel) : []).map((z) => ({ date: z.date, titel: z.titel, text: kurzGrund(z) }))) : []; } catch (e) { console.error(e); }
    const rest = []; for (const b of (o && o.bestaetigt) || []) rest.push(`${V92().tag(b.date)}: ${V92().dauer(b.min)} – auf deine Bestätigung`);
    for (const b of (o && o.bestaetigt) || []) zeilen.unshift(`${V92().tag(b.date)}: ${V92().dauer(b.min)} – auf deine Bestätigung`);
    for (const z of (o && o.folge) || []) { zeilen.push(z); rest.push(z); }       // V9.2.1: was sich in der Woche danach geändert hat
    const stW = statusWoche(mo);     // V9.99.1 status-1.0: bei Krank, Verletzt, Trainingspause kein Hinweis «mehr geplant als verfügbar»
    const hinweise = (V && V.meldungen ? V.meldungen : []).filter((m) => (stW ? /Rennwoche|^Testumfeld:|hart und lang an Land nie am selben Tag|^Krafttraining in dieser Woche ausgelassen/ : / mehr geplant als verfügbar | passt nicht zu deiner Verfügbarkeit|Rennwoche|^Testumfeld:|hart und lang an Land nie am selben Tag|^Krafttraining in dieser Woche ausgelassen/).test(m));   // V9.73.0: Testumfeld; V9.99.115: «hart und lang an Land nie am selben Tag» und «Krafttraining … ausgelassen» zeigen, was die Seite anders gemacht hat
    try { const h = heute(); if (h >= mo && h <= add(mo, 6)) { const x = tagVon(h), L = x ? uhrNochListe(h, x.t) : []; if (L.length) hinweise.unshift(`Auf der Uhr steht noch ${L.map((y) => `«${y}»`).join(", ")} – heute nicht mehr im Plan (${garminHeute(h) ? "«Akzeptieren» nimmt sie mit dem nächsten Update von der Uhr" : "nach 22:30 Uhr geht das nur noch im Chat"}).`); } } catch (e) { console.error(e); }
    return { mo, am: Date.now(), zeilen, detail, rest, hinweise, leer: D.leer && !zeilen.length, vorher: { tl: vor.tl, min: vor.min }, nachher: { tl: nach.tl, min: nach.min, offen: nach.tlOffen },
      fehlt: V && V.fehlt && !statusWoche(mo) ? V.fehlt : null, wahl: V && V.wahl ? Object.assign({}, V.wahl) : null, meldungen: V && V.meldungen ? V.meldungen.slice() : [], grund: (o && o.grund) || null, entwurf: !!(o && o.entwurf),
      gestrichen: !!(E && E.gestrichen && E.gestrichen.length), undo: { E: vor.E, vf: (o && o.vfAlt) || [], ak: (o && o.akAlt) || [], daten: C.D, folge: !!(o && o.vorFolge) } };
  }
  /** V9.99.1 status-1.0: hat die Woche Tage unter dem Status Krank, Verletzt oder Trainingspause? */
  function statusWoche(mo) { try { const K = kontext(mo); return !!(K && K.verf && K.verf.statusTag && K.w.tage.some((t) => K.verf.statusTag(t.date))); } catch (e) { return false; } }
  /** Letzter Bericht (für die Liste im Kalender und das Tagesblatt) bzw. null; weg() wischt ihn weg. */
  M.bericht = () => BERICHT;
  M.berichtWeg = () => { BERICHT = null; neuZeichnen(); };
  /** ↶ Rückgängig aus dem Bericht: Woche UND Verfügbarkeit wie vor der Änderung (die Seite trägt dabei nichts Neues ein). */
  /** V9.99.146 coach-ganz-1.0: den letzten Bericht samt Stand der Woche danach merken – M.rueckgaengig(gemerkt) nimmt ihn später zurück, solange die Woche seither gleich geblieben ist. */
  const eText = (mo) => JSON.stringify(P().planEintrag(mo) || null);
  M.berichtMerken = (mo) => (BERICHT && BERICHT.undo && BERICHT.mo === mo ? { B: BERICHT, nach: eText(mo) } : null);
  M.rueckgaengig = async function (gemerkt) {
    if (gemerkt && (!gemerkt.B || eText(gemerkt.B.mo) !== gemerkt.nach)) return "Die Woche wurde seither geändert";
    const B = gemerkt ? gemerkt.B : BERICHT; if (!B || !B.undo || !bereit() || M.imEntwurf()) return "Nichts zum Zurücknehmen";
    // nur, solange die Daten seither nicht eingespielt wurden (sonst wären vergangene Tage schon fest – die Prüfung im Nacht-Update lehnte es ab)
    if (C.D !== B.undo.daten) return "Zurücknehmen geht nicht mehr – die Daten wurden inzwischen neu geladen.";
    const I = UI().Inbox; if (!I || !I.data) return "Speicher auf diesem Gerät nicht verfügbar";
    const vor = stand(B.mo), vorF = B.undo.folge ? stand(add(B.mo, 7)) : null, jetzt = new Date().toISOString();
    if (!Array.isArray(I.data.verfuegbarkeit)) I.data.verfuegbarkeit = [];
    for (const x of B.undo.vf || []) {
      const ziel = /^vf-wt-(\d)$/.exec(x.id) ? { wt: +x.id.slice(6) } : { date: x.id.slice(3) };
      await I.upsert("verfuegbarkeit", x.alt ? Object.assign({}, x.alt, { geaendert: jetzt }) : V66().vfEintrag(ziel, null, jetzt));
    }
    // V9.99.132: auch die Aktivität draussen, die mit dieser Änderung kam oder ging (sonst setzte die nächste Rechnung sie wieder ein)
    for (const x of B.undo.ak || []) { if (!Array.isArray(I.data.aktivitaet)) I.data.aktivitaet = []; await I.upsert("aktivitaet", x.alt ? Object.assign({}, x.alt, { geaendert: jetzt }) : { id: "ak-" + x.date, date: x.date, entfernt: true, v: window.V77 ? window.V77.VERSIONS.aktivitaet : "", geaendert: jetzt }); }
    if (!Array.isArray(I.data.planwoche)) I.data.planwoche = [];
    await I.upsert("planwoche", B.undo.E ? Object.assign({}, B.undo.E, { geaendert: jetzt }) : Object.assign(V66().leer(B.mo), { geaendert: jetzt }));
    try { await auftraegeWoche(B.mo, vor ? vor.auswahl : null, vor ? vor.liste : null); } catch (e) { console.error(e); }
    if (B.undo.folge) { try { await folgeWoche(B.mo, vorF); } catch (e) { console.error(e); } }   // V9.2.1: die Woche danach folgt wieder
    BERICHT = { mo: B.mo, am: Date.now(), zeilen: ["Zurückgenommen: Woche und Verfügbarkeit wie vorher."], hinweise: [], leer: false, vorher: B.nachher, nachher: B.vorher, fehlt: null, meldungen: [], undo: null, rueck: true };
    neuZeichnen();
    return null;
  };
  /** «Ausgleichen» (umplanen mit ausgleichen: true): gestrichene Einheiten kommen auf den besten freien Tag zurück, die Grenzen gelten weiter. */
  M.ausgleichen = (mo) => planen(mo, { ausgleichen: true, grund: "ausgleichen" });
  /** V9.27 anpassen-grenzen-1.0 «Neu» (Silas 29.11.2026): diese Woche ganz zurücksetzen – Sperren (ab heute) und deine von Hand gesetzten Tageseinstellungen der Woche fallen weg,
   *  eigene und verschobene Einheiten, Streichungen und Wunsch-Tests auch; die Woche geht auf die Grundeinstellung (Standard je Wochentag der Planeinstellungen) und zeigt den
   *  besten Plan (immer derselbe). Vergangene Tage bleiben. ↶ (Bericht) stellt Woche, Sperren und Tageseinstellungen wieder her; im Entwurf zählt ↶ als ein Schritt. → Fehlertext oder null */
  M.neuWoche = async function (mo) {
    if (!bereit()) return "Seite noch nicht bereit";
    const h = heute(), jetzt = new Date().toISOString(), VF = P().verfuegbarkeit ? P().verfuegbarkeit() : null;
    const vf = Array.from({ length: 7 }, (_, i) => add(mo, i)).filter((d) => d >= h && VF && VF.eintrag && VF.eintrag("vf-" + d)).map((d) => V66().vfEintrag({ date: d }, null, jetzt));
    return planen(mo, { vf, aktionen: [{ art: "neuberechnen", alles: true, optimal: true }], ohneUmplanen: true, ohneFolge: false, grund: "neu" });
  };

  /* ---------- V9.2 fehlt-zeit-1.0: Geht es nicht auf, kann die Seite fragen – seit V9.99.116 (woche-akzeptieren-1.0) nur noch auf deinen Wunsch ---------- */
  /** Daten für die Frage einer Woche: fehlende Last, Kandidaten, Fingerabdruck; null = keine Frage (vergangen, Rennwoche, Entwurf, nichts fehlt, «Nein» gilt). */
  M.frageDaten = function (mo, opt) {
    if (!bereit() || M.imEntwurf() || add(mo, 6) < heute()) return null;
    const K = kontext(mo), E = P().planEintrag(mo); if (!K || !E || !E.verteilung || !E.verteilung.fehlt || !V92()) return null;
    if (K.w.tage.some((t) => t.rennen)) return null;
    if (K.verf && K.verf.statusTag && K.w.tage.some((t) => K.verf.statusTag(t.date))) return null;      // V9.99.1 status-1.0: bei Krank, Verletzt, Trainingspause entfällt, was nicht passt – ohne Frage
    const tage = wochenTage(mo), fp = V92().fingerabdruck(E, K.verf, tage);
    if (!(opt && opt.immer) && !V92().fragen(E, fp)) return null;
    const ctx = aendernCtx(K, mo, null);
    const kand = V92().kandidaten(tage.map((d) => { const v = K.verf ? K.verf(d) : null, t = E.tage[d];
      return { date: d, min: v ? v.min : null, sport: v ? v.sport : null, fest: d < heute() || (ctx.heuteFest && d === heute()) || !!(t && (t.gesperrt || (t.einheiten || []).some((s) => s && s.gesperrt))) }; }), heute());
    return { mo, fp, fehlt: E.verteilung.fehlt, kand, K, E };
  };
  /** Planer zur Probe (fehlt-zeit-1.0): mehr = { Datum → neue Minuten } → fehlende Minuten danach (0 = alles passt). Gleicher Kern, nichts gespeichert. */
  M.probe = function (mo) {
    const K = kontext(mo); if (!K) { const f0 = () => Infinity; f0.info = () => null; return f0; }
    const ctx = aendernCtx(K, mo, null), E0 = P().planEintrag(mo);
    const lauf = (mehr) => {
      const verf = (d) => { const v = K.verf ? K.verf(d) : null; return mehr && mehr[d] != null ? Object.assign({ quelle: "tag", id: "vf-" + d }, v || { sport: null }, { min: mehr[d] }) : v; };
      return V66().aendern(E0, { art: "umplanen" }, Object.assign({}, ctx, { verf }));
    };
    const f = (mehr) => { const r = lauf(mehr); return r.fehler ? Infinity : r.eintrag.verteilung && r.eintrag.verteilung.fehlt ? r.eintrag.verteilung.fehlt.min : 0; };
    // V9.11 tagesregel-1.0: was ein Vorschlag sonst noch auslöst – Tage mit mehr als 2 Einheiten (V9.99.117: an jedem Tag), zusammengelegtes Schwimmen
    f.info = (mehr) => { const r = lauf(mehr); if (r.fehler) return null; const v = r.eintrag.verteilung || {};
      return { fehlt: v.fehlt ? v.fehlt.min : 0, dritte: (v.dritte || []).slice(), zusammen: (v.zusammen || []).slice() }; };
    return f;
  };
  /** V9.99.146 frage-echt-1.0: dieselbe Probe mit der ganzen Rechnung der Seite (auch der Vorschlag der Woche ändert sich mit der Zeit, z. B. welcher Tag die lange Ausfahrt trägt) → fehlende Minuten danach. Gespeichert wird nichts. */
  M.probeEcht = function (mo, mehr) {
    const I = UI().Inbox; if (!bereit() || !I || !I.data) return null;
    const alt = I.data.verfuegbarkeit, K0 = kontext(mo), jetzt = new Date().toISOString();
    const neu = Object.keys(mehr || {}).map((d) => { const v = K0 && K0.verf ? K0.verf(d) : null; return V66().vfEintrag({ date: d }, { min: mehr[d], sport: v && Array.isArray(v.sport) ? v.sport : null }, jetzt); }), ids = new Set(neu.map((e) => e.id));
    try {
      I.data.verfuegbarkeit = (Array.isArray(alt) ? alt : []).filter((e) => e && !ids.has(e.id)).concat(neu);
      const K = kontext(mo); if (!K) return null;
      const r = V66().aendern(P().planEintrag(mo), { art: "umplanen" }, aendernCtx(K, mo, null));
      return r.fehler ? null : r.eintrag.verteilung && r.eintrag.verteilung.fehlt ? r.eintrag.verteilung.fehlt.min : 0;
    } catch (e) { console.error(e); return null; } finally { if (alt === undefined) delete I.data.verfuegbarkeit; else I.data.verfuegbarkeit = alt; }
  };
  /** «Ja»: die Zeit der gewählten Tage wie am Regler gesetzt (von Hand), umplanen, Bericht «… – auf deine Bestätigung»; ↶ nimmt beides zurück. */
  M.frageJa = async function (mo, vorschlag) {
    if (!bereit() || !vorschlag || !vorschlag.tage) return "kein Vorschlag";
    const K = kontext(mo), jetzt = new Date().toISOString();
    const vf = vorschlag.tage.map((t) => { const v = K && K.verf ? K.verf(t.date) : null; return V66().vfEintrag({ date: t.date }, { min: t.min, sport: v && Array.isArray(v.sport) ? v.sport : null }, jetzt); });
    return planen(mo, { vf, grund: "frage", bestaetigt: vorschlag.tage.map((t) => ({ date: t.date, min: t.min })) });
  };
  /** «Nein»: nichts ändert sich; die Antwort gilt, bis sich die Eingaben der Woche ändern (Fingerabdruck in E.verteilung.frage). */
  M.frageNein = async function (mo, fp) {
    if (!bereit()) return "Seite noch nicht bereit";
    const E = P().planEintrag(mo); if (!E || !E.verteilung) return null;
    const N = JSON.parse(JSON.stringify(E)); N.verteilung.frage = { fp, antwort: "nein", am: new Date().toISOString() };
    const I = UI().Inbox; if (!I || !I.data) return "Speicher auf diesem Gerät nicht verfügbar";
    if (!Array.isArray(I.data.planwoche)) I.data.planwoche = [];
    await I.upsert("planwoche", N);
    neuZeichnen();
    return null;
  };
  /** V9.99.116 woche-akzeptieren-1.0 (Silas 20.12.2026: «wenn es nicht aufgeht, soll die Webseite das akzeptieren»): nach einer eigenen Änderung (Tagesblatt zu, «Woche einstellen»,
   *  ✓, ✨) kommt keine Frage mehr von selbst – die Woche bleibt, wie du sie gesetzt hast; der Bericht nennt, was fehlt. Wer mehr Zeit an einem Tag erlauben will, tippt im Bericht auf
   *  «Mehr Zeit erlauben …» (M.frageDaten mit immer: true). → immer false (die Frage kam nicht). */
  M.frageWennNoetig = function () { return false; };
  /** V8.3 tagescoach-1.0: mehrere Änderungen einer Woche nacheinander (V66.aendern) und einmal speichern – für angenommene Vorschläge des Coaches
   *  und ihr Zurückholen. Schlägt eine fehl, wird nichts gespeichert. Nicht im Bearbeiten-Modus. → Fehlertext oder null */
  M.aendernFolge = async function (mo, aktionen, opt) {
    if (!bereit()) return "Seite noch nicht bereit";
    if (P().entwurf && P().entwurf.aktiv()) return IM_ENTWURF;
    const K = kontext(mo); if (!K) return "Plan dieser Woche nicht berechenbar";
    let E = P().planEintrag(mo);
    for (const a of aktionen || []) {
      const r = V66().aendern(E, a, aendernCtx(K, mo, a));
      if (r.fehler) return r.fehler;
      E = r.eintrag;
    }
    if (opt && opt.trocken) return null;                                  // V8.4 tagescoach-1.1: nur prüfen (mehrere Wochen erst speichern, wenn alle gehen)
    // V9.2 umplanen-1.0: vom Coach angenommene Änderung = Anker; danach die ganze Woche einmal neu (Grenzen gelten)
    return planen(mo, { aktionen, grund: "coach" });
  };
  /** V7.9 bearbeiten-1.0: Entwurf speichern (✓) – jede geänderte Woche über «Direkt speichern», danach die offenen Garmin-Aufträge der betroffenen Tage
   *  wie nach jeder einzelnen Änderung (verschobene Einheiten behalten ihre Auswahl). → Fehlertext oder null */
  M.entwurfSpeichern = async function () {
    if (!bereit()) return "Seite noch nicht bereit";
    const EN = P().entwurf; if (!EN || !EN.aktiv()) return null;
    const L = EN.aenderungen(), VF = EN.vf(), I = UI().Inbox;
    if ((L.length || VF.length) && (!I || !I.data)) return "Speicher auf diesem Gerät nicht verfügbar";
    const vor = new Map(L.map((x) => [x.mo, auswahlWoche(x.mo)])), vorL = new Map(L.map((x) => [x.mo, ENT_LISTE.get(x.mo) || null]));
    // V9.2.1 umplanen-1.1: Folgewochen, die nicht selbst im Entwurf stehen – ihr Stand vor dem Entwurf (Liste, Auswahl, Eintrag)
    const geaendert = new Set(L.map((x) => x.mo)), folgen = [];
    for (const x of L) {
      const m1 = add(x.mo, 7);
      if (geaendert.has(m1) || add(m1, 6) < heute() || folgen.some((f) => f.mo === x.mo)) continue;
      const lst = ENT_LISTE.get(m1); if (!lst) continue;
      const E1 = P().planEintrag(m1);                                       // nicht im Entwurf: der gespeicherte Stand
      folgen.push({ mo: x.mo, vorFolge: { mo: m1, E: E1 ? JSON.parse(JSON.stringify(E1)) : null, liste: lst, auswahl: auswahlWoche(m1) } });
    }
    ENT_LISTE.clear();
    // V9.2 woche-einstellen-1.0: die Verfügbarkeit des Entwurfs mit der Woche zusammen speichern
    if (VF.length) { if (!Array.isArray(I.data.verfuegbarkeit)) I.data.verfuegbarkeit = []; for (const e of VF) await I.upsert("verfuegbarkeit", e); }
    if (L.length && !Array.isArray(I.data.planwoche)) I.data.planwoche = [];
    for (const x of L) if (x.E) await I.upsert("planwoche", x.E);
    EN.beenden();
    // umplanen-1.0: Garmin-Aufträge aller sieben Tage jeder geänderten Woche (gewählte Einheiten behalten ihren Modus, auch am neuen Tag)
    for (const x of L) { try { await auftraegeWoche(x.mo, vor.get(x.mo), vorL.get(x.mo)); } catch (e) { console.error(e); } }
    if (VF.some((e) => e.art === "wochentag")) {                       // jede Woche so: spätere gespeicherte Wochen folgen
      const fertig = new Set(L.map((x) => x.mo)), ids = new Set([...(C.D.plan_woche || []), ...(I.data.planwoche || [])].filter((w) => w && w.ganz && w.montag >= montag(heute()) && !fertig.has(w.montag)).map((w) => w.montag));
      for (const m of [...ids].sort()) { try { await planen(m, { still: true }); } catch (e) { console.error(e); } }
    }
    for (const f of folgen) { try { await folgeWoche(f.mo, f.vorFolge); } catch (e) { console.error(e); } }   // V9.2.1: die Woche danach
    neuZeichnen();
    for (const x of L) if (!(add(x.mo, 6) < heute()) && M.frageWennNoetig(x.mo)) break;   // fehlt-zeit-1.0: die Frage kommt mit ✓
    return null;
  };
  const IM_ENTWURF = "Im Bearbeiten-Modus nicht möglich – zuerst mit ✓ speichern oder mit ✕ verwerfen.";
  M.imEntwurf = () => !!(bereit() && P().entwurf && P().entwurf.aktiv());
  /** Im Bearbeiten-Modus: Hinweis als Blatt und true (für Werkzeuge, die direkt speichern: Draussen planen, Planeinstellungen). V9.2: die Verfügbarkeit
   *  der Woche gehört zum Entwurf («Woche einstellen», Tagesblatt) und braucht die Sperre nicht mehr. */
  M.entwurfSperre = function () {
    if (!M.imEntwurf()) return false;
    V59().blatt("k4-ent", `<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">Bearbeiten läuft</h2><p class="sub">${esc(IM_ENTWURF)}</p></div>
      <div class="blatt-fuss"><span></span><button type="button" class="btn primary" data-x>OK</button></div>`);
    return true;
  };

  /* ---------- Zonenmarke (V9.61.0 intensitaet-marke-1.0): Zone des Hauptteils einer Einheit, aus ihren Abschnitten (e.teile) abgeleitet ---------- */
  const zFarbeKey = (k) => (V6().ZONEN[k] || V6().ZONEN.offen).farbe;
  function markeHtml(e) {
    // aktivitaet-intensitaet-1.0: bei einer harten Aktivität draussen gilt die Zone der Blöcke, auch wenn der Rest der Tour (Z2) viel länger dauert
    const T = e && e.hart_draussen ? e.teile.filter((t) => ["z3", "z4", "vo2"].includes(t[0])) : e && e.teile, Z = window.V94 && Array.isArray(T) ? window.V94.zoneVon(T) : null;
    return Z ? `<span class="zmarke" style="--zc:${zFarbeKey(Z.farbe)}" title="Zone des Hauptteils">${esc(Z.text)}</span>` : "";
  }
  M.marke = markeHtml; M.kopfKachel = (...a) => kopfKachel(...a); M.fuss = (...a) => fuss(...a);

  /* ---------- Karten ---------- */
  const STAND_WORT = { gesendet: "in Garmin", geaendert: "in Garmin, geändert", wartet: "wird gesendet" };
  function karte(e, K, ds) {
    const W = V6(), S = V66().schaetzung(e, bezug(K), ds), hk = e.teile && e.teile.length && P().hauptKey ? P().hauptKey(e) : null;
    let st = null; try { const A = ds ? auftrag(ds) : null; st = ds ? V66().garminStand(e, ds, skalen(), gesendet(), A && (A.lokal ? Object.assign({ status: "offen" }, A.a) : A.a), swOpt(ds, K)) : null; } catch (err) { console.error(err); }
    const teile = [W.dauerText(e.dauer * 60), isNum(S.tl) ? `TL ≈ ${S.vollstaendig ? "" : "mind. "}${S.tl}` : "", isNum(S.km) && S.km > 0 ? `≈ ${komma(S.km)} km` : "", st ? STAND_WORT[st] : ""].filter(Boolean);
    const cm = ds && window.V83UI && window.V83UI.marke ? window.V83UI.marke(ds, e.uid) : null;   // V8.3: vom Coach geändert
    const q = (e.kraft_plan ? (e.kraft_auto ? "Tag automatisch" : "fester Termin") : e.art === "draussen" ? "draussen" : cm ? "Coach" : e.quelle === "eigen" ? "eigen" : e.quelle === "bibliothek" ? "Bibliothek" : "Vorschlag") + (e.ampel ? (e.ampel.von ? " · Ampel" : " · nachgeholt") : "");   // V7.6
    if (e.uhrzeit) teile.unshift(e.uhrzeit);                               // V7.3: Uhrzeit aus «Festlegen»
    return `<button type="button" class="mo-e mp-e${e.quelle === "eigen" ? " eigen" : ""}" data-mpe="${esc(e.uid)}">
      <span class="mo-sp" style="--sp:${spFarbe(e.sport)}">${W.sportIcon(e.sport, 16)}</span>
      <span class="mo-et"><b>${e.gesperrt ? `<span class="mp-schloss" title="Einheit gesperrt">${W.icon("schloss", 13)}</span>` : ""}${esc(e.titel)}</b><small>${esc(teile.join(" · "))} · ${q}</small></span>${markeHtml(e) || (hk ? P().chip(hk) : "")}</button>`;
  }
  /** V7.10 tagesblatt-2.0: Einheit wie im Kalender (Symbol, Titel, «Dauer · ≈ km · TL ≈», Quelle, Mini-Profil); antippen öffnet die Einheit-Seite. */
  function zeileEinheit(e, K, ds) {
    const W = V6(), S = V66().schaetzung(e, bezug(K), ds);
    let st = null; try { const A = ds ? auftrag(ds) : null; st = ds ? V66().garminStand(e, ds, skalen(), gesendet(), A && (A.lokal ? Object.assign({ status: "offen" }, A.a) : A.a), swOpt(ds, K)) : null; } catch (err) { console.error(err); }
    const cm = ds && window.V83UI && window.V83UI.marke ? window.V83UI.marke(ds, e.uid) : null;   // V8.3: vom Coach geändert
    const q = e.kraft_plan ? (e.kraft_auto ? "Tag automatisch" : "fester Termin") : e.art === "draussen" ? "draussen" : e.art === "eigen" ? `eigen · RPE ${e.rpe}` : cm ? `Coach · ${cm}` : e.quelle === "eigen" ? "eigen" : e.quelle === "bibliothek" ? "Bibliothek" : "Vorschlag";
    let prof = ""; try { prof = M.profilBild(e, { ds, K, h: 30, px: 108 }); } catch (err) { prof = ""; }
    const z = [e.uhrzeit, window.V78 ? window.V78.zeile(e.dauer, S) : W.dauerText(e.dauer * 60), st ? STAND_WORT[st] : null].filter(Boolean).join(" · ");
    return `<button type="button" class="k4-e tb-e${e.quelle === "eigen" ? " eigen" : ""}" data-mpe="${esc(e.uid)}">
      <span class="mo-sp" style="--sp:${spFarbe(e.sport)}">${W.sportIcon(e.sport, 16)}</span>
      <span class="k4-et"><b>${e.gesperrt ? `<span class="mp-schloss" title="Einheit gesperrt">${W.icon("schloss", 12)}</span>` : ""}${esc(e.titel)}</b><small>${markeHtml(e)}${esc(z)} · <span class="k4-q">${esc(q)}</span></small></span>
      <span class="k4-prof">${prof}</span></button>`;
  }
  /** V7.10 tagesblatt-2.0 (Vorlage): Verfügbarkeit des Tages direkt im Blatt – Sportarten als Symbol (antippen: je Sportart ein Chip) und Regler 0–8 h in
   *  15-min-Schritten, ganz rechts «offen». Sofort gespeichert als Eintrag des Tages (gleich wie der Wochentag = Tageseintrag weg); die Woche passt sich
   *  an wie bisher (verfuegbarkeit-1.0). */
  let TB_RE = null, TB_CHIPS = false;
  /** V9.1.1 anpassen-automatisch-1.0 (Vorbild Enduco, Silas 22.11.2026): nach dem Speichern der Verfügbarkeit eines Tages passt sich eine bearbeitete
   *  Woche gleich an – wie «Woche anpassen», ohne zweiten Knopf: nur was nicht mehr passt, wird verschoben oder gekürzt (gemeldet); gesperrte Tage,
   *  Tests, eigene Einheiten und vergangene Tage bleiben. «Bearbeitet» heisst: ganz festgehalten (E.ganz) oder nur teilweise gespeichert (eigene
   *  Einheiten, aber noch nicht nach der Verfügbarkeit verteilt – so entsteht sie, wenn man ohne Verfügbarkeit eine Einheit hinzufügt; sie bliebe
   *  sonst beim unverteilten Vorschlag, V64UI.kontextFuer «teilweise»). Wochen, die der Verfügbarkeit von selbst folgen, brauchen nichts.
   *  → { f: Fehlertext oder null, angepasst: ja/nein, meldungen: [...] } */
  M.vfFolgen = async function (ds) {
    if (!bereit() || ds < heute()) return { f: null, angepasst: false, meldungen: [] };
    // V9.2 umplanen-1.0: statt «anpassen» die ganze Woche aus ihren Eingaben neu; meldungen = was sich dadurch geändert hat (Bericht)
    const mo = montag(ds), E0 = P().planEintrag(mo);
    const f = await planen(mo, { grund: "verfuegbarkeit" });
    const E = P().planEintrag(mo), B = BERICHT && BERICHT.mo === mo ? BERICHT : null;
    return { f, angepasst: !f && !!((E && E.ganz) || (E0 && !leerE(E0))), meldungen: !f && B ? B.zeilen.slice() : [] };
  };
  /** Tag «nur draussen», an dem du die Aktivität danach von Hand geändert hast: angezeigt wird, was gilt (Art und Dauer deiner Fassung). */
  const nachHand = (ds, v) => { const a = v && V66().vfDraussen(v) && window.V77UI && window.V77UI.am ? window.V77UI.am(ds) : null; return a && !a.auto ? Object.assign({}, v, { draussen: [a.art], min: a.min }) : v; };
  M.vfNachHand = (ds, v) => (bereit() ? nachHand(ds, v) : v);
  function vfInline(ds, K) {
    const verf = K.verf || (P().verfuegbarkeit ? P().verfuegbarkeit() : null), v = nachHand(ds, verf ? verf(ds) : null), W = V6(), SP = V66().VF_SPORT;
    // V9.2 woche-einstellen-1.0: auch im Bearbeiten-Modus – die Änderung gehört zum Entwurf (✓ speichert sie mit der Woche, ✕ verwirft sie)
    const imEnt = !!(P().entwurf && P().entwurf.aktiv());
    const kein = V66().vfKein(v), dr = V66().vfDraussen(v);                             // verfuegbarkeit-draussen-1.0
    const sp = dr ? [] : v && Array.isArray(v.sport) && v.sport.length ? SP.filter((x) => v.sport.includes(x)) : SP.slice();
    const offenI = Math.max(32, v && isNum(v.min) ? Math.ceil(v.min / 15) : 0) + 1, idx = dr ? Math.round(window.V77.verfDauer(window.V77.verfArt(dr, v.min), v.min) / 15) : !v || v.min == null ? offenI : kein ? 0 : Math.round(v.min / 15);
    const quelle = (!v ? "nicht festgelegt – der Vorschlag plant frei" : v.quelle === "tag" ? "von Hand gesetzt (nur an diesem Tag)" : v.quelle === "urlaub" ? "Urlaub – kein Training geplant" : v.quelle === "rueckkehr" ? "sanfter Einstieg nach der Krankheit" : v.quelle === "status" ? (Array.isArray(v.statusSport) && v.statusSport.length ? `Verletzt – geplant nur ${v.statusSport.map((x) => ({ schwimm: "Schwimmen", rad: "Rad", lauf: "Laufen" }[x])).join(", ")}` : "Status – kein Training geplant") : `Standard (wie jeden ${WT_LANG[V66().wtNr(ds) - 1]})`) + (imEnt ? " · im Entwurf" : "");
    const text = idx >= offenI ? "offen" : idx === 0 ? "Kein Training" : W.dauerText(idx * 15 * 60);
    let re = "";
    if (TB_RE && TB_RE.ds === ds) {
      const R = TB_RE; TB_RE = null;
      // Zeit, die der Tag über das Geplante hinaus hat: die Wochenlast bleibt, mehr Training nur von Hand (kein stilles Aufstocken)
      const geplantMin = (K.w.tage.find((x) => x.date === ds) || { einheiten: [] }).einheiten.reduce((a, e) => a + (e.dauer || 0), 0);
      const mehr = v && isNum(v.min) && v.min > 0 && v.min - geplantMin >= 30 ? v.min - geplantMin : 0;
      const ml = (L) => `<ul class="tb-vf-ml">${L.slice(0, 4).map((m) => `<li>${esc(m)}</li>`).join("")}${L.length > 4 ? `<li>… und ${L.length - 4} weitere</li>` : ""}</ul>`;
      // V9.2 umplanen-1.0: was sich durch diese Einstellung an der Woche geändert hat (Bericht), was fehlt, was über der Zeit steht
      const B = R.bericht && R.bericht.mo === montag(ds) ? R.bericht : null, wort = imEnt ? "Im Entwurf." : "Gespeichert.";
      const kopf = ds < heute() ? wort : B && B.zeilen.length ? `${wort} Die Woche ist angepasst.` : wort;   // V9.75.0 anpassung-leise-1.0: keine Liste der Änderungen mehr
      const F = B && B.fehlt ? B.fehlt : null;
      const fehlt = F ? `<span class="hint">Es fehlen ${esc(V92() ? V92().dauer(F.min) : window.ZEIT.min(F.min))}${isNum(F.tl) ? ` (${F.tl} TL)` : ""}: ${esc(F.einheiten.map((x) => x.titel).join(", "))}. Die Woche bleibt so.</span>` : "";
      const hinw = B && B.hinweise && B.hinweise.length ? `<span class="hint">${B.hinweise.slice(0, 2).map(esc).join(" · ")}</span>` : "";
      const zusatz = mehr ? `<span class="hint">Du hast ${esc(W.dauerText(mehr * 60))} mehr Zeit als geplant. Die Wochenlast bleibt, wie sie im Plan steht – mehr Training legst du mit «Training hinzufügen» dazu.</span>` : "";
      re = `<div class="tb-vf-re" role="status"><span>${kopf}</span>${fehlt}${hinw}${zusatz}<button type="button" class="btn klein" data-tbvfmehr>${W.icon("funken", 14)} Neu verteilen …</button></div>`;
    }
    return `<div class="tb-vf" data-tbvf data-offen="${offenI}">
      <div class="tb-vf-k"><span class="abschnitt">${W.icon("kalender", 14)}Verfügbarkeit</span><small>${esc(quelle)}</small></div>
      <div class="tb-vf-z"><button type="button" class="tb-vf-sp" data-tbvfsp aria-expanded="${TB_CHIPS}" aria-label="${dr ? "Nur draussen" : "Sportarten"}: ${esc((dr ? dr.map((x) => window.V77.ARTEN[x].titel) : sp.map((x) => VW_SPW[x])).join(", "))} – ändern">${dr ? [...new Set(dr.map((x) => window.V77.ARTEN[x].sport))].map((x) => `<i style="--sp:var(--sp-${x})">${W.sportIcon(x, 15)}</i>`).join("") : sp.map((x) => `<i style="--sp:${spFarbe(x)}">${W.sportIcon(x, 15)}</i>`).join("")}</button>
        <input type="range" min="0" max="${dr ? offenI - 1 : offenI}" step="1" value="${idx}" data-tbvfmin aria-label="${dr ? "Dauer an diesem Tag" : "Trainingszeit an diesem Tag, ganz rechts offen"}" aria-valuetext="${esc(text)}">
        <output data-tbvfout>${esc(text)}</output></div>
      <div class="tb-vf-chips" data-tbvfchips${TB_CHIPS ? "" : " hidden"}>${SP.map((x) => `<button type="button" class="chip" data-tbvfc="${x}" aria-pressed="${sp.includes(x)}"><span class="mo-sp" style="--sp:${spFarbe(x)}">${W.sportIcon(x, 14)}</span>${esc(VW_SPW[x])}</button>`).join("")}
        ${window.V77 && window.V77.verfHinweis ? `<div class="tb-vf-dr"><span class="tb-vf-drt" id="tb-vf-drt">oder nur draussen</span><span class="tb-vf-drc" role="group" aria-labelledby="tb-vf-drt">${V66().VF_DRAUSSEN.map((x) => `<button type="button" class="chip dr" data-tbvfd="${x}" aria-pressed="${!!dr && window.V77.verfArt(dr, v.min) === x}">${esc(window.V77.ARTEN[x].titel)}</button>`).join("")}</span></div>` : ""}</div>
      ${dr ? `<p class="hint tb-vf-drh">${esc(window.V77.verfHinweis(dr, v.min))}</p>` : ""}${re}<button type="button" class="mp-vf-woche" data-mpvfw>${W.icon("kalender", 14)}Woche einstellen – Zeiten, Sportarten, Sperren ${W.icon("weiter", 14)}</button></div>`;
  }
  /** Abschnitt «Mein Plan» im Tagesblatt (Einheiten, Sperre, Aktionen). */
  M.tagSektion = function (ds) {
    if (!bereit()) return "";
    if (window.V7UI && !window.V7UI.planGilt(montag(ds))) return "";      // V7: frühere Wochen ohne gespeicherten Plan zeigen keinen nachgerechneten Vorschlag
    const x = tagVon(ds); if (!x) return "";
    const { K, t } = x, W = V6();
    // V9.1 zusammen-1.0: eine passende absolvierte Aktivität (steht unten unter «Absolviert») ersetzt die geplante Einheit; nicht zugeordnete bleiben sichtbar
    const Z = window.V91 && !(P().entwurf && P().entwurf.aktiv()) ? window.V91.zuordnen(t.einheiten, (C.D.activities || []).filter((a) => a && a.date === ds), { sportVon: W.sportVon }) : null;
    const offen = Z ? Z.offen : t.einheiten, erledigt = Z ? Z.zu.size : 0;
    const karten = t.rennen ? `<p class="mp-leer">${W.icon("flagge", 16)} ${esc(t.rennen.name)}</p>`
      : offen.length ? offen.map((e) => zeileEinheit(e, K, ds)).join("")
      : erledigt ? `<p class="mp-leer">${W.icon("check", 15)} ${erledigt === 1 ? "Die geplante Einheit ist erledigt" : "Alle geplanten Einheiten sind erledigt"} (unten bei «Absolviert»).</p>`
      : `<p class="mp-leer">${esc(t.notiz || "frei")}</p>`;
    const status = t.gesperrt ? `<span class="mp-tag">${W.icon("schloss", 13)}gesperrt</span>` : t.bearbeitet ? `<span class="mp-tag">bearbeitet</span>` : "";
    const mo = montag(ds), art = M.wochenart(mo);
    const woche = `<p class="sub mp-wo">KW ${W.isoWoche(mo)}${K.w.phase ? " · " + esc(K.w.phase) : ""}${art ? " · " + esc(art.text) : ""}</p>`;
    const aufbau = t.einheiten.filter((e) => e.sport === "lauf").map((e) => aufbauText(e, ds, V66().schaetzung(e, bezug(K)).km)).filter(Boolean)
      .map((a) => `<p class="warn-t">Aufbau: ${esc(a)}</p>`).join("");
    // V7.10 tagesblatt-2.0 (Vorlage): Zeilen «Training hinzufügen ›» und «Eigene Aktivität planen ›»; «Tag sperren» klein und weiter unten
    const vorbei = ds < heute();
    const zeilen = vorbei || t.rennen ? "" : `<div class="tb-zeilen">
        <button type="button" class="mp-zeile" data-mpadd><span>${W.icon("plus", 18)} Training planen</span>${W.icon("weiter", 16)}</button>
        <button type="button" class="mp-zeile" data-mpeigen><span>${W.icon("stift", 18)} Eigene Aktivität planen</span>${W.icon("weiter", 16)}</button></div>`;
    const akt = vorbei ? `<p class="hint">Vergangene Tage nur lesen.</p>`
      : `<div class="tb-sperre"><button type="button" class="btn klein" data-mplock aria-pressed="${t.gesperrt}">${W.icon("schloss", 14)} ${t.gesperrt ? "Entsperren" : "Tag sperren"}</button>
         <small>${t.gesperrt ? "Gesperrt: «Woche leeren», «Anpassen» und «Neu berechnen» lassen ihn stehen – die Seite ändert ihn nie. Von Hand änderst du hier alles." : "Einheiten und Tage sperrst du auch im Kalender unter «Bearbeiten»."}</small></div>`;
    // V7.4 ampel-plan-1.0: Anpassung durch die Ampel (Gründe, ursprüngliche Einheit, «Trotzdem wie geplant») und «Woche anpassen?»
    let ampel = ""; try { ampel = window.V74UI ? window.V74UI.banner(ds, t) + window.V74UI.erholungKarte(ds, K) : ""; } catch (err) { console.error(err); }
    try { if (window.V83UI && window.V83UI.tag) ampel += window.V83UI.tag(ds); } catch (err) { console.error(err); }   // V8.3 Vorschläge des Coaches für diesen Tag
    return `${woche}${formHTML(ds)}${ampel}<h3 class="abschnitt mp-kopf">Mein Plan ${status}</h3><div class="mp-liste tb-liste4">${karten}</div>${aufbau}${zeilen}
      ${vorbei ? "" : vfInline(ds, K)}${kraftHTML(ds, K)}<div class="tb-unten">${akt}${garminHTML(ds, t)}${zwiftHTML(ds, t)}</div><p class="warn-t" data-mpfehler hidden></p>`;
  };

  /* ---------- V7.2: Form zu Tagesbeginn und Verfügbarkeit im Tagesblatt ---------- */
  /** Form zu Tagesbeginn (status-1.1): bis heute aus deinen Daten, für kommende Tage ≈ mit der geplanten Last von Mein Plan (TL ≈, Modell). */
  /** V7.9 fitness-prognose-1.0: geplante Last einer Einheit für Fitness, Ermüdung und Form ≈ – TL ≈ (tl-plan-1.0), sonst Dauer × deine Last pro Stunde
   *  der Sportart (basis-1.1: 8 abgeschlossene Wochen bis zum Montag dieser Woche). Nur Schwimmen, Rad, Laufen und Aktivitäten draussen (pmc-2.1: kein
   *  Krafttraining). → { tl (null = keine Schätzung), aus: "tl" | "stunde" | null } */
  function lastGeplant(e, BZ) {
    if (e && e.sport === "kraft" && window.FK && window.FK.kraftLast) return { tl: window.FK.kraftLast({ dur: (e.dauer || 0) * 60 }, window.FK.KRAFT_RPE_STANDARD), aus: "kraft" };   // kraft-last-1.0: Dauer × 10 × RPE 5
    if (!e || (!["rad", "lauf", "schwimm"].includes(e.sport) && e.art !== "draussen")) return { tl: 0, aus: null };
    const S = V66().schaetzung(e, BZ); if (isNum(S.tl)) return { tl: S.tl, aus: "tl" };
    let D = null; try { D = window.V75UI && window.V75UI.basisDaten ? window.V75UI.basisDaten(montag(heute())) : null; } catch (err) { D = null; }
    const q = D && D[e.sport] && isNum(D[e.sport].tl_h) && D[e.sport].tl_h > 0 ? D[e.sport].tl_h : null;
    return q != null && isNum(e.dauer) && e.dauer > 0 ? { tl: Math.round((e.dauer / 60) * q), aus: "stunde" } : { tl: null, aus: null };
  }
  M.lastGeplant = (e, BZ) => (bereit() ? lastGeplant(e, BZ) : { tl: null, aus: null });
  function formTag(ds) {
    const PM = C.pmc ? C.pmc() : null, FK = window.FK; if (!PM || !PM.length || !FK) return null;
    const h = heute();
    if (ds <= h) { const A = FK.pmcMorgen(PM, ds); return A ? { fitness: A.fitness, ermuedung: A.ermuedung, form: A.form, prognose: false } : null; }
    if (ds > add(h, 21)) return null;                                   // weiter voraus: zu unsicher, nichts zeigen
    let st = null; for (let i = PM.length - 1; i >= 0; i--) if (PM[i] && PM[i].date < h) { st = PM[i]; break; }
    if (!st) return null;
    const KM = new Map(), K = (d) => { const mo = montag(d); if (!KM.has(mo)) KM.set(mo, kontext(mo)); return KM.get(mo); };
    const ohne = new Set(), stunde = new Set();                         // ohne Schätzung: nicht gezählt; V7.9: ohne TL ≈ mit der Last pro Stunde der Sportart
    const lastAm = (d) => {
      const ist = (C.D.activities || []).filter((a) => a && a.date === d && (!window.FK || window.FK.zaehlt(a)));   // pmc-2.2: Krafttraining zählt als Last
      if (ist.length) return ist.reduce((s2, a) => s2 + (isNum(a.tss) ? a.tss : 0), 0);
      const k = K(d), t = k && k.w.tage.find((x) => x.date === d); if (!t) return 0; if (t.rennen) return null;
      let sum = 0;
      for (const e of t.einheiten) { if (!["rad", "lauf", "schwimm", "kraft"].includes(e.sport) && e.art !== "draussen") continue; const x = lastGeplant(e, bezug(k)); if (isNum(x.tl)) { sum += x.tl; if (x.aus === "stunde") stunde.add(e.titel); } else ohne.add(e.titel); }   // V7.7: Aktivitäten draussen zählen
      return sum;
    };
    const r = V66().formPrognose({ ctl: st.ctl, atl: st.atl }, h, ds, lastAm);
    return r ? { fitness: Math.round(r.ctl), ermuedung: Math.round(r.atl), form: r.form, prognose: true, offen: r.offen, ohne: [...ohne], stunde: [...stunde] } : null;
  }
  /** V7.9 bearbeiten-1.0: Fitness, Ermüdung und Form zu Tagesbeginn für alle Tage von «von» bis «bis» in einem Durchgang (gleiche Regeln wie formTag;
   *  kommende Tage höchstens drei Wochen voraus). → Map Datum → { fitness, ermuedung, form, prognose } */
  M.formReihe = function (von, bis) {
    const out = new Map(); if (!bereit()) return out;
    const PM = C.pmc ? C.pmc() : null, FK = window.FK; if (!PM || !PM.length || !FK) return out;
    const h = heute(), ende = bis > add(h, 21) ? add(h, 21) : bis;
    for (let d = von; d <= ende && d <= h; d = add(d, 1)) { const A = FK.pmcMorgen(PM, d); if (A) out.set(d, { fitness: A.fitness, ermuedung: A.ermuedung, form: A.form, prognose: false }); }
    if (ende <= h) return out;
    let st = null; for (let i = PM.length - 1; i >= 0; i--) if (PM[i] && PM[i].date < h) { st = PM[i]; break; }
    if (!st) return out;
    const KM = new Map(), K = (d) => { const mo = montag(d); if (!KM.has(mo)) KM.set(mo, kontext(mo)); return KM.get(mo); };
    let ctl = st.ctl, atl = st.atl;
    for (let d = h; d < ende; d = add(d, 1)) {
      const ist = (C.D.activities || []).filter((a) => a && a.date === d && FK.zaehlt(a));
      let l = 0;
      if (ist.length) l = ist.reduce((s2, a) => s2 + (isNum(a.tss) ? a.tss : 0), 0);
      else { const k = K(d), t = k && k.w.tage.find((x) => x.date === d); if (t && !t.rennen) for (const e of t.einheiten) { const x = lastGeplant(e, bezug(k)); if (isNum(x.tl)) l += x.tl; } }
      ctl = FK.pmcSchritt(ctl, l, FK.PMC.tau_fitness); atl = FK.pmcSchritt(atl, l, FK.PMC.tau_ermuedung);      // fitness-kern-1.0
      const n = add(d, 1); if (n >= von) out.set(n, { fitness: Math.round(ctl), ermuedung: Math.round(atl), form: Math.round(ctl) - Math.round(atl), prognose: true });
    }
    return out;
  };
  function formHTML(ds) {
    let f = null; try { f = formTag(ds); } catch (e) { console.error(e); }
    if (!f) return "";
    const st = V6().status(f.form), pre = f.prognose ? "≈ " : "";
    // V7.8 trainingsstatus-1.0 (Vorlage enduco): Ermüdung ÷ Fitness, dazu die Veränderung zum Vortag
    let v = null; try { v = formTag(add(ds, -1)); } catch (e) { v = null; }
    const D8 = window.V78, ts = D8 ? D8.status(f.fitness, f.ermuedung) : null, tv = D8 && v ? D8.status(v.fitness, v.ermuedung) : null, stu = D8 ? D8.stufe(ts) : null;
    const dl = (a, b2, n) => { const x = D8 && v ? D8.delta(a, b2, n) : null; return x ? ` <small class="mp-dl">(${x.text})</small>` : ""; };
    return `<div class="tb-kopf"><button type="button" class="tb-i" data-tbi aria-expanded="false" aria-label="Erklärung zu Fitness, Ermüdung, Status und Form">i</button><div class="kv ek-kv mp-form mp-form4"><div><b>${pre}${f.fitness}${dl(f.fitness, v && v.fitness)}</b><span>Fitness</span></div><div><b>${pre}${f.ermuedung}${dl(f.ermuedung, v && v.ermuedung)}</b><span>Ermüdung</span></div>
      ${ts != null ? `<div><b>${pre}${String(ts).replace(".", ",")}${dl(ts, tv, 2)}</b><span>Status · ${esc(stu.text)}</span><i class="mp-skala" aria-hidden="true"><i style="left:${(stu.anteil * 100).toFixed(0)}%"></i></i></div>` : ""}
      <div><b>${pre}${f.form > 0 ? "+" : ""}${f.form}</b><span>Form${st ? ` · <i class="st-farbe" style="--stc:${st.farbe}">${esc(st.name)}</i>` : ""}</span></div></div>
      <div class="tb-erkl" data-tberkl hidden>${ts != null ? `<p class="hint">Status = Ermüdung ÷ Fitness (${esc(D8.VERSIONS.status)}): unter 0,8 wenig Last, bis 1,3 üblich, darüber hoch – eine Orientierung, kein Grenzwert; in Klammern die Veränderung zum Vortag.</p>` : ""}
      ${f.prognose ? `<p class="hint">Zu Tagesbeginn, fortgeschrieben mit der geplanten Last von Mein Plan (TL ≈ aus deinem Zonenprofil)${f.stunde && f.stunde.length ? `; ohne TL ≈ mit deiner Last pro Stunde der Sportart: ${esc(f.stunde.slice(0, 3).join(", "))}${f.stunde.length > 3 ? " …" : ""}` : ""}${f.ohne && f.ohne.length ? `; ohne Schätzung nicht gezählt: ${esc(f.ohne.slice(0, 3).join(", "))}` : ""}${f.offen ? `; ${f.offen} Renntag${f.offen === 1 ? "" : "e"} als 0` : ""}; Krafttraining zählt nicht – ein Modell, keine Messung (${window.FK ? window.FK.VERSIONS.pmc : "pmc"}).</p>` : ""}</div></div>`;
  }
  const WT_LANG = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
  /** V7.6 kraft-plan-1.1: Krafttraining aus den Planeinstellungen (Tag automatisch oder fest) und was daraus in dieser Woche wurde; änderbar aus dem Tagesblatt. */
  function kraftHTML(ds, KW) {
    if (!window.V76 || !window.V75UI || !window.V75UI.kraft) return "";
    const E = window.V75UI.einstellungen(); if (!E) return "";
    const W = V6(), K = E.kraft, x = KW && KW.w ? KW.w.kraft : null, D = window.V76;
    const woche = !x ? "" : x.status === "geplant" ? `diese Woche: ${x.date === ds ? "an diesem Tag" : D.TAGE[V66().wtNr(x.date) - 1]}${x.kurz ? ` · ${D.dauerText(x.dauer)} (${x.kurz})` : ""}`
      : x.status === "aus" ? "diese Woche ausgelassen" : `diese Woche keins: ${x.grund === "kein Tag" ? "kein möglicher Tag" : x.grund}`;
    const satz = K.aktiv ? `${K.modus === "auto" ? "den Tag wählt die Seite" : "fester Tag"} · Planeinstellungen${woche ? " · " + woche : ""}` : "kein Krafttraining – in den Planeinstellungen festlegen";
    return `<div class="mp-vf mp-kraft"><div class="mp-vf-t"><span class="abschnitt">${W.icon("kraft", 14)}Krafttraining</span><b>${esc(D.text(K))}</b>
        <small>${esc(satz)}</small></div>
      ${ds >= heute() ? `<button type="button" class="btn" data-mpkraft>${K.aktiv ? "Ändern" : "Festlegen"}</button>` : ""}</div>`;
  }
  /** Verfügbarkeit eines Tages oder Wochentags ändern (Zeit, Sportarten); danach «Anpassen» oder «Neu berechnen». */
  M.verfuegbarkeitBlatt = function (ds, zurueck) {
    if (!bereit()) return;
    const W = V6(), K = kontext(montag(ds)), verf = K && K.verf, v = verf ? verf(ds) : null, wtn = V66().wtNr(ds);
    const startMin = v && v.min != null ? v.min : 90, offenZ = !!(v && v.min == null), sp0 = v && v.sport ? v.sport : V66().VF_SPORT.slice();
    const html = `<h2 id="v59-ov-h" tabindex="-1">Verfügbarkeit</h2><p class="sub">${esc(tagText(ds))}</p>
      <label class="mp-dauer"><span>Zeit</span><input type="range" min="0" max="480" step="15" value="${Math.min(480, startMin)}" data-vfmin aria-label="Trainingszeit in Minuten" ${offenZ ? "disabled" : ""}><output data-vfout></output></label>
      <label class="mp-auto"><input type="checkbox" data-vfoffen ${offenZ ? "checked" : ""}> Zeit offen (keine Grenze)</label>
      <h3 class="abschnitt">Sportarten</h3>
      <div class="row mp-vf-wahl" role="group" aria-label="Erlaubte Sportarten">${V66().VF_SPORT.map((x) => `<button type="button" class="chip" data-vfsp="${x}" aria-pressed="${sp0.includes(x)}"><span class="mo-sp" style="--sp:${spFarbe(x)}">${W.sportIcon(x, 15)}</span>${x === "schwimm" ? "Schwimmen" : x === "rad" ? "Rad" : "Laufen"}</button>`).join("")}</div>
      <h3 class="abschnitt">Gilt für</h3>
      <div class="row mp-vf-wahl" role="radiogroup" aria-label="Gilt für"><button type="button" class="chip" data-vfziel="tag" aria-pressed="${!v || v.quelle === "tag"}">nur ${esc(dkurz(ds))}</button><button type="button" class="chip" data-vfziel="wt" aria-pressed="${!!(v && v.quelle === "wochentag")}">jeden ${esc(WT_LANG[wtn - 1])}</button></div>
      <p class="hint">${esc(V66().VERSIONS.verfuegbarkeit)}: Der Vorschlag verteilt sich danach – Einheiten bleiben an ihrem Tag, wenn sie passen, sonst kommen sie auf einen anderen erlaubten Tag oder werden gekürzt (immer gemeldet). Wochen, die du bearbeitet hast, bleiben, bis du «Anpassen» wählst. Nichts geht an Garmin oder Enduco.</p>
      <p class="warn-t" data-mpfehler hidden></p>
      ${fuss("data-mpz", `<button type="button" class="btn" data-vfweg ${v ? "" : "disabled"}>Zurücksetzen</button><button type="button" class="btn primary gross" data-vfok>${W.icon("check", 18)} Speichern</button>`)}`;
    const ov = V59().blatt("mp-vf", html);
    const sl = ov.querySelector("[data-vfmin]"), out = ov.querySelector("[data-vfout]"), of = ov.querySelector("[data-vfoffen]");
    const zeig = () => { out.textContent = of.checked ? "offen" : +sl.value === 0 ? "kein Training" : hm(+sl.value); sl.disabled = of.checked; };
    sl.oninput = zeig; of.onchange = zeig; zeig();
    ov.querySelectorAll("[data-vfsp]").forEach((b) => (b.onclick = () => b.setAttribute("aria-pressed", String(b.getAttribute("aria-pressed") !== "true"))));
    ov.querySelectorAll("[data-vfziel]").forEach((b) => (b.onclick = () => ov.querySelectorAll("[data-vfziel]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)))));
    ov.querySelector("[data-mpz]").onclick = () => (zurueck ? zurueck() : V59().schliessen());
    const fehler = (f) => { const p = ov.querySelector("[data-mpfehler]"); p.textContent = f; p.hidden = !f; };
    const ziel = () => (ov.querySelector('[data-vfziel="wt"]').getAttribute("aria-pressed") === "true" ? { wt: wtn } : { date: ds });
    const speichern = async (wert) => {
      const z = ziel(), id = z.date ? "vf-" + z.date : "vf-wt-" + z.wt;
      const f = await vfSpeichern(ds, z, wert && wert.zuruecksetzen ? (verf && verf.eintrag(id) ? null : undefined) : wert);
      if (f) return fehler(f);
      if (zurueck) zurueck(); else V59().schliessen();                   // V9.2: die Woche ist schon neu geplant (Bericht in der Liste)
      if (!M.imEntwurf()) M.frageWennNoetig(montag(ds));
    };
    ov.querySelector("[data-vfok]").onclick = () => {
      const sport = [...ov.querySelectorAll("[data-vfsp]")].filter((b) => b.getAttribute("aria-pressed") === "true").map((b) => b.dataset.vfsp);
      speichern({ min: of.checked ? null : +sl.value, sport: sport.length === 3 ? null : sport });
    };
    ov.querySelector("[data-vfweg]").onclick = () => speichern({ zuruecksetzen: true });
  };
  /** Speichert einen Eintrag; die laufende Woche wird vorher so festgehalten, wie sie gezeigt wird (vergangene Tage bleiben).
   *  V9.2 umplanen-1.0: danach rechnet die Woche gleich neu (planen) – im Bearbeiten-Modus im Entwurf. */
  async function vfSpeichern(ds, ziel, wert) {
    if (wert === undefined) return "Für diese Auswahl ist nichts eingetragen.";
    const e = V66().vfEintrag(ziel, wert, new Date().toISOString()), f = V66().vfPruefen(e); if (f) return f;
    return planen(montag(ds), { vf: [e], grund: "verfuegbarkeit" });
  }
  M.vfSpeichern = (ds, ziel, wert) => (bereit() ? vfSpeichern(ds, ziel, wert) : Promise.resolve("Seite noch nicht bereit"));
  /** V7.6.1 verfuegbarkeit-1.1 (Vorbild enduco «Trainingsverfügbarkeit», Silas' Wunsch vom 17.11.2026): alle sieben Wochentage in einem Blatt – kein Training
   *  oder Sportarten und höchstens so viel Zeit (15-min-Schritte bis 10 h, ganz rechts «offen»). «Fertig» speichert je geänderten Wochentag einen Eintrag
   *  vf-wt-N (offen mit allen Sportarten = Eintrag entfernt); die laufende Woche wird vorher einmal festgehalten. Danach «Anpassen», «Neu berechnen» oder «Nur speichern». */
  const VW_MAX = 600, VW_OFFEN = VW_MAX + 15, VW_SPW = { schwimm: "Schwimmen", rad: "Rad", lauf: "Laufen" };
  M.verfuegbarkeitWoche = function (zurueck, mo, opt) {
    if (!bereit()) return;
    // V9.2 woche-einstellen-1.0: ein Blatt für Zeiten, Sportarten und Sperren der Woche (js/v92-ui.js); das alte Blatt nur als Rückfall.
    // Aus den Planeinstellungen (opt.standard): «jede Woche so» vorgewählt
    if (window.V92UI && window.V92UI.wocheEinstellen) { window.V92UI.wocheEinstellen(mo || montag(heute()), { zurueck, standard: !!(opt && opt.standard) }); return; }
    if (M.entwurfSperre()) return;
    const W = V6(), SP = V66().VF_SPORT, moH = montag(heute()), K = kontext(moH), verf = (K && K.verf) || (P().verfuegbarkeit ? P().verfuegbarkeit() : null);
    const alt = (n) => { const e = verf && verf.eintrag ? verf.eintrag("vf-wt-" + n) : null; return e && !e.entfernt ? e : null; };
    const aus = (v) => !!v && (v.min === 0 || (Array.isArray(v.sport) && !v.sport.length));
    const S = WT_LANG.map((_, k) => { const e = alt(k + 1); return { an: !aus(e), sport: e && Array.isArray(e.sport) && e.sport.length ? SP.filter((x) => e.sport.includes(x)) : SP.slice(), min: e && e.min ? e.min : null }; });
    const wert = (s) => (!s.an ? "Kein Training" : s.min == null ? "offen" : W.dauerText(s.min * 60));
    const zeile = (s, k) => `<li class="vw-tag" data-vw="${k}"><div class="vw-kopf"><b id="vw-t${k}">${WT_LANG[k]}</b><em data-vwwert>${esc(wert(s))}</em></div>
        <div class="vw-zeile"><button type="button" class="vw-an" role="switch" aria-checked="${s.an}" aria-label="${WT_LANG[k]}: trainieren" data-vwan><i>${W.icon(s.an ? "haken" : "schlaf", 16)}</i></button>
          <span class="vw-sp" role="group" aria-labelledby="vw-t${k}" data-vwsps${s.an ? "" : " hidden"}>${SP.map((x) => `<button type="button" class="vw-chip" data-vwsp="${x}" aria-pressed="${s.sport.includes(x)}" aria-label="${VW_SPW[x]}" style="--sp:${spFarbe(x)}">${W.sportIcon(x, 17)}<i aria-hidden="true">${W.icon("haken", 11)}</i></button>`).join("")}</span></div>
        <div class="vw-regler pe-fit" data-vwreg${s.an ? "" : " hidden"}><button type="button" class="btn" data-vwm aria-label="${WT_LANG[k]}: 15 min weniger">−</button>
          <input type="range" min="15" max="${VW_OFFEN}" step="15" value="${s.min == null ? VW_OFFEN : Math.min(VW_MAX, Math.max(15, s.min))}" data-vwr aria-label="${WT_LANG[k]}: höchstens">
          <button type="button" class="btn" data-vwp aria-label="${WT_LANG[k]}: 15 min mehr">+</button></div></li>`;
    const html = `<div class="blatt-titel">${W.icon("kalender", 34)}<h2 id="v59-ov-h" tabindex="-1">Trainingsverfügbarkeit</h2>
        <p class="sub">Wie viel Zeit du an jedem Wochentag höchstens hast und welche Sportarten gehen.</p></div>
      <ul class="vw-liste">${S.map(zeile).join("")}</ul>
      <p class="hint">${esc(V66().VERSIONS.verfuegbarkeit)}: gilt jede Woche; einen einzelnen Tag änderst du im Tagesblatt (geht vor). Der Vorschlag verteilt sich danach – Einheiten bleiben an
        ihrem Tag, wenn sie passen, sonst kommen sie auf einen anderen erlaubten Tag oder werden gekürzt (immer gemeldet). Ganz rechts = offen (keine Grenze). Krafttraining belegt seine Zeit am Tag.
        Die laufende Woche bleibt, wie sie gezeigt wird («Anpassen» verteilt sie neu). Nichts geht an Garmin oder Enduco.</p>
      <p class="warn-t" data-mpfehler hidden></p>
      ${fuss("data-mpz", `<button type="button" class="btn primary gross" data-vwok>Fertig ${W.icon("haken", 18)}</button>`)}`;
    const ov = V59().blatt("mp-vf", html);
    const aria = (r, s) => r.setAttribute("aria-valuetext", s.min == null ? "offen" : W.dauerText(s.min * 60));
    ov.querySelectorAll("[data-vw]").forEach((li) => {
      const k = +li.dataset.vw, s = S[k], r = li.querySelector("[data-vwr]");
      const zeig = () => {
        li.querySelector("[data-vwwert]").textContent = wert(s);
        const an = li.querySelector("[data-vwan]"); an.setAttribute("aria-checked", String(s.an)); an.querySelector("i").innerHTML = W.icon(s.an ? "haken" : "schlaf", 16);
        li.querySelector("[data-vwsps]").hidden = !s.an; li.querySelector("[data-vwreg]").hidden = !s.an; li.classList.toggle("aus", !s.an); aria(r, s);
      };
      const setz = (v) => { v = Math.max(15, Math.min(VW_OFFEN, v)); r.value = v; s.min = v >= VW_OFFEN ? null : v; zeig(); };
      li.querySelector("[data-vwan]").onclick = () => { s.an = !s.an; if (s.an && !s.sport.length) s.sport = SP.slice(); zeig(); };
      li.querySelectorAll("[data-vwsp]").forEach((b) => (b.onclick = () => {
        const x = b.dataset.vwsp, drin = s.sport.includes(x);
        if (drin && s.sport.length === 1) return;                                          // mindestens eine Sportart – sonst «Kein Training»
        s.sport = drin ? s.sport.filter((y) => y !== x) : SP.filter((y) => y === x || s.sport.includes(y));
        b.setAttribute("aria-pressed", String(!drin));
      }));
      r.oninput = () => setz(+r.value);
      li.querySelector("[data-vwm]").onclick = () => setz((s.min == null ? VW_OFFEN : s.min) - 15);
      li.querySelector("[data-vwp]").onclick = () => setz((s.min == null ? VW_OFFEN : s.min) + 15);
      zeig();
    });
    ov.querySelector("[data-mpz]").onclick = () => (zurueck ? zurueck() : V59().schliessen());
    const norm = (v) => (!v ? "frei" : aus(v) ? "aus" : JSON.stringify([v.min == null ? null : v.min, Array.isArray(v.sport) && v.sport.length < SP.length ? SP.filter((x) => v.sport.includes(x)) : null]));
    ov.querySelector("[data-vwok]").onclick = async (ev) => {
      const L = [];
      S.forEach((s, k) => {
        const neu = !s.an ? { min: 0, sport: [] } : { min: s.min, sport: s.sport.length === SP.length ? null : s.sport.slice() };
        const offen = s.an && neu.min == null && neu.sport == null, e = alt(k + 1);
        if (offen ? !e : e && norm(e) === norm(neu)) return;                                 // unverändert
        L.push({ wt: k + 1, wert: offen ? null : neu });
      });
      if (!L.length) { if (zurueck) zurueck(); else V59().schliessen(); return; }
      ev.currentTarget.disabled = true;
      const f = await vfWocheSpeichern(L);
      if (f) { ev.currentTarget.disabled = false; const p = ov.querySelector("[data-mpfehler]"); p.textContent = f; p.hidden = false; return; }
      M.reaktionBlatt(heute(), zurueck, `Trainingsverfügbarkeit: ${L.length === 1 ? WT_LANG[L[0].wt - 1] : `${L.length} Wochentage`} geändert – gilt jede Woche.`);
    };
  };
  /** Mehrere Wochentage auf einmal speichern; die laufende Woche vorher einmal festhalten (vergangene Tage bleiben, wie sie gezeigt wurden). */
  async function vfWocheSpeichern(L) {
    const I = UI().Inbox; if (!I || !I.data) return "Speicher auf diesem Gerät nicht verfügbar";
    const jetzt = new Date().toISOString(), E = L.map((x) => V66().vfEintrag({ wt: x.wt }, x.wert, jetzt));
    for (const e of E) { const f = V66().vfPruefen(e); if (f) return `${WT_LANG[e.wt - 1]}: ${f}`; }
    const moH = montag(heute());
    if (heute() > moH) { const r = await aendern(moH, { art: "festhalten" }); if (r) return r; }
    if (!Array.isArray(I.data.verfuegbarkeit)) I.data.verfuegbarkeit = [];
    for (const e of E) await I.upsert("verfuegbarkeit", e);
    neuZeichnen();
    return null;
  }
  /** Kurztext der Wochenvorlage für die Planeinstellungen: «Mo kein Training · Di–Fr 2:45 h · Sa, So 5:00 h» (gleiche Tage zusammen). */
  M.verfuegbarkeitText = function () {
    if (!bereit() || !P().verfuegbarkeit) return "";
    const verf = P().verfuegbarkeit(), W = V6(), K = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
    const t = (n) => { const e = verf.eintrag ? verf.eintrag("vf-wt-" + n) : null; if (!e || e.entfernt) return "frei";
      if (V66().vfKein(e)) return "kein Training";
      const drE = V66().vfDraussen(e), sp = drE ? ` (nur ${drE.map((x) => window.V77.ARTEN[x].titel).join(", ")})` : Array.isArray(e.sport) && e.sport.length < 3 ? ` (${e.sport.map((x) => VW_SPW[x]).join(", ")})` : "";
      return (e.min == null ? "offen" : W.dauerText(e.min * 60)) + sp; };
    const T = [1, 2, 3, 4, 5, 6, 7].map(t);
    if (T.every((x) => x === "frei")) return "nicht festgelegt – der Vorschlag plant frei";
    const out = []; let a = 0;
    while (a < 7) { let b = a; while (b + 1 < 7 && T[b + 1] === T[a]) b++; out.push(`${b - a >= 2 ? `${K[a]}–${K[b]}` : K.slice(a, b + 1).join(", ")} ${T[a]}`); a = b + 1; }
    return out.join(" · ");
  };
  /** Nach einer Änderung der Verfügbarkeit: wie soll der Plan reagieren? */
  M.reaktionBlatt = function (ds, zurueck, sub) {
    const W = V6(), mo = montag(ds), K = kontext(mo);
    // V9.2 umplanen-1.0: Stufe 1 läuft bei jeder Einstellung von selbst; hier nur, wer mehr will (Stufe 2 und 3) – «Nur speichern» entfällt
    const html = `<h2 id="v59-ov-h" tabindex="-1">Neu verteilen</h2><p class="sub">${esc(sub || `Verfügbarkeit ${tagText(ds)}: ${K && K.verf ? V66().vfText(K.verf(ds)) : ""}`)}</p>
      <ul class="mp-wahl">
        <li><button type="button" class="mp-zeile" data-mpre="anpassen"><span class="mp-vt"><b>Anpassen</b><small>KW ${V6().isoWoche(mo)}: der nächste zulässige Wochenplan, der trainingsrelevanteste zuerst; deine Zeiten und Sportarten je Tag, gesperrte Tage, deine eigenen und von Hand verschobenen Einheiten und Streichungen bleiben.</small></span>${W.icon("weiter", 18)}</button></li>
        <li><button type="button" class="mp-zeile" data-mpre="neu"><span class="mp-vt"><b>Neu</b><small>Diese Woche ganz zurück: Sperren und deine Tageseinstellungen dieser Woche fallen weg, die Woche geht auf die Grundeinstellung und zeigt den besten Plan. ↶ stellt alles wieder her.</small></span>${W.icon("weiter", 18)}</button></li>
        <li><button type="button" class="mp-zeile" data-mpre="alles"><span class="mp-vt"><b>Alle folgenden Wochen neu verteilen</b><small>Diese und alle folgenden Wochen wieder nach dem Vorschlag; auch gesperrte Tage und Einheiten werden freigegeben. Deine eingestellten Zeiten bleiben.</small></span>${W.icon("weiter", 18)}</button></li>
        ${window.V92UI ? `<li><button type="button" class="mp-zeile" data-mpre="woche"><span class="mp-vt"><b>Woche einstellen</b><small>Zeiten, Sportarten und Sperren aller Tage in einem Blatt.</small></span>${W.icon("weiter", 18)}</button></li>` : ""}</ul>
      <p class="warn-t" data-mpfehler hidden></p>${fuss("data-mpz")}`;
    const ov = V59().blatt("mp-vf", html);
    const weiter = () => (zurueck ? zurueck() : V59().schliessen());
    ov.querySelector("[data-mpz]").onclick = weiter;
    ov.querySelectorAll("[data-mpre]").forEach((b) => (b.onclick = async () => {
      const art = b.dataset.mpre; let f = null;
      if (art === "woche") { window.V92UI.wocheEinstellen(mo, { zurueck }); return; }
      if (art === "anpassen") f = await aendern(mo, { art: "umplanen", weiter: true });
      if (art === "neu") f = await M.neuWoche(mo);
      if (art === "alles") {
        if (b.dataset.sicher !== "1") { b.dataset.sicher = "1"; b.querySelector("small").textContent = "Tippe nochmals: auch gesperrte Tage und Einheiten fallen weg."; return; }
        f = await neuAlle(mo, true);
      }
      if (f) { const p = ov.querySelector("[data-mpfehler]"); p.textContent = f; p.hidden = false; return; }
      weiter();
      if (!M.imEntwurf()) M.frageWennNoetig(mo);
    }));
  };
  /** «Neu berechnen»: diese Woche (ab heute) und alle späteren Wochen mit eigenem Plan wieder nach dem Vorschlag; gesperrte Tage bleiben. */
  async function neuAlle(mo, alles) {
    const ab = mo < montag(heute()) ? montag(heute()) : mo;
    const ids = new Set([...(C.D.plan_woche || []), ...((UI().Inbox.data || {}).planwoche || [])].filter((w) => w && w.montag >= ab).map((w) => w.montag));
    ids.add(ab);
    for (const m of [...ids].sort()) { if (m === ab || P().planEintrag(m)) { const f = await aendern(m, alles ? { art: "neuberechnen", alles: true } : { art: "neuberechnen" }); if (f && m === ab) return f; } }
    return null;
  }
  /** V9.2: gesendete Einheiten von heute, die nicht mehr im Plan stehen → Hinweis «Auf der Uhr steht noch …» (die Seite ändert die Uhr für heute nie ohne dein Ja). */
  function uhrNochListe(ds, t) {
    const U = (t && !t.rennen && t.einheiten) || [], da = new Set(U.map((e) => e.uid));
    const gleich = (g) => U.some((e) => g.titel && e.titel === g.titel && (!g.sport || e.sport === g.sport));   // gleiche Einheit mit neuer Kennung zählt als «noch im Plan»
    return gesendet().filter((g) => g && g.date === ds && !g.entfernt && !da.has(g.uid) && !gleich(g)).map((g) => g.titel || "Einheit");
  }
  function uhrNochText(ds, t) {
    const L = uhrNochListe(ds, t); if (!L.length) return "";
// V9.99.130 uhr-akzeptieren-1.0 (Silas 20.12.2026: «Löschen muss sofort wirken»): gelöscht oder geändert heute → mit deinem Ja nimmt das nächste Update sie von der Uhr
    const N = L.map((x) => `«${esc(x)}»`).join(", "), A = auftrag(ds), da = new Set(gesendet().filter((g) => g && g.date === ds && !g.entfernt).map((g) => g.uid)), hier = new Set(((t && t.einheiten) || []).map((e) => e.uid));
    const unterwegs = A && A.a && A.a.modus === "heute" && istAktiv(A) && ![...auswahl(A.a)].some((u) => da.has(u) && !hier.has(u));
    if (unterwegs) return `<p class="hint nau-wartet" role="status">${V6().icon("uhr", 14)} ${N} geht mit dem nächsten Update von der Uhr${V66().naechstesUpdate ? ` (um ${V66().naechstesUpdate(new Date())} Uhr)` : ""}.</p>`;
    return garminHeute(ds) ? `<div class="nau"><p class="warn-t">Auf der Uhr steht noch ${N} – heute nicht mehr im Plan.</p><button type="button" class="btn nau-knopf" data-uhrweg="${esc(ds)}">Von der Uhr nehmen</button><p class="warn-t" data-nauf hidden></p></div>`
      : `<p class="warn-t">Auf der Uhr steht noch ${N} – heute nicht mehr im Plan. Nach 22:30 Uhr geht das Entfernen nur noch im Chat.</p>`;
  }
  /* ---------- An Zwift senden (zwift-export-1.0, 2.0): Rad-Einheit von Hand über Intervals.icu nach Zwift ---------- */
  const ZW_KEY = "in-zwift", ZW_SENT = "in-zwift-gesendet";
  /** Zugang nur auf diesem Gerät (localStorage), nie im Repository und nie in den Daten: { key, id, ftp }. */
  const zwiftCfg = () => { try { return JSON.parse(localStorage.getItem(ZW_KEY) || "{}") || {}; } catch (e) { return {}; } };
  const zwiftSpeichern = (c) => { try { localStorage.setItem(ZW_KEY, JSON.stringify(c)); return true; } catch (e) { return false; } };
  /** zwift-export-2.0: Was zuletzt gesendet wurde, nur auf diesem Gerät – je external_id Tag, Fassung und Zeit (für «gesendet» und «seither geändert»). */
  const zwiftGesendet = () => { try { return JSON.parse(localStorage.getItem(ZW_SENT) || "{}") || {}; } catch (e) { return {}; } };
  const zwiftMerken = (L) => {
    try {
      const g = zwiftGesendet(), jetzt = new Date().toISOString();
      L.forEach((x) => { g[x.r.eintrag.external_id] = { ds: x.ds, fassung: x.r.fassung, t: jetzt, uid: x.e.uid }; });
      const neu = {}; Object.keys(g).sort((a, b) => String(g[b].t).localeCompare(String(g[a].t))).slice(0, 60).forEach((k) => (neu[k] = g[k]));
      localStorage.setItem(ZW_SENT, JSON.stringify(neu));
    } catch (e) { /* nur eine Erinnerung; fehlt sie, steht nichts als «gesendet» */ }
  };
  /* V9.99.148 zwift-ersetzt-1.0 (Silas 23.12.2026: in Garmin standen 3 Serien, in Zwift fuhr er 2): Bekommt ein Tag eine andere Rad-Einheit mit neuer Kennung, blieb die alte bei Intervals.icu liegen und stand in Zwift
     unter fast gleichem Namen daneben. Neu übernimmt die neue Einheit den Eintrag der alten (gleiche external_id = ersetzt), gelöscht wird dort nie etwas. */
  /** Was bei Intervals.icu liegt: Vermerke dieses Geräts und des Nacht-Updates (plan_zwift), je external_id der jüngste → { ds, uid, fassung, t }. */
  const zwiftNotizen = () => {
    const out = {}, zeit = (x) => Date.parse((x && x.t) || "") || 0, g = zwiftGesendet();
    for (const x of (C && C.D && C.D.plan_zwift) || []) if (x && x.external_id) out[x.external_id] = { ds: x.date, fassung: x.fassung, t: x.gesendet };
    for (const k of Object.keys(g)) if (g[k] && (!out[k] || zeit(g[k]) >= zeit(out[k]))) out[k] = g[k]; else if (g[k] && g[k].uid) out[k].uid = g[k].uid;
    return out;
  };
  /** external_id für eine Einheit: ihre eigene; ist sie neu und liegt für denselben Tag noch der Eintrag einer Einheit dort, die es im Plan nicht mehr gibt, dann dessen. */
  function zwiftExt(e, ds) {
    const eigen = "in-" + (e.uid || ds);
    try {
      const N = zwiftNotizen(), K = Object.keys(N), hat = (u) => K.find((k) => N[k].uid === u) || (N["in-" + u] && !N["in-" + u].uid ? "in-" + u : null);
      const mein = hat(e.uid); if (mein) return mein;
      const da = K.filter((k) => N[k].ds === ds); if (!da.length) return eigen;
      const lebt = new Set(); for (const n of [-7, 0, 7]) { const k = kontext(add(montag(ds), n)); if (k) for (const t of k.w.tage) for (const y of t.einheiten) lebt.add(y.uid); }
      const frei = da.filter((k) => !lebt.has(N[k].uid || k.slice(3))).sort(), x = tagVon(ds), neu = (x ? zwiftListe(x.t) : []).map((y) => y.uid).filter((u) => !hat(u));
      return frei[neu.indexOf(e.uid)] || (N[eigen] ? eigen + "-" + ds : eigen);
    } catch (err) { console.warn(err); return eigen; }
  }
  /** Geht diese Einheit nach Zwift? Rad, nicht aus der Bibliothek (Enduco), nicht ohne Garmin-Grundlage. */
  const zwiftTauglich = (e) => !!(e && e.sport === "rad" && e.art !== "bibliothek" && e.quelle !== "bibliothek" && !V66().garminGrund(e));
  const zwiftListe = (t) => (t && !t.rennen ? t.einheiten.filter(zwiftTauglich) : []);
  const zwiftEintraege = (ds, liste) => {
    const cfg = zwiftCfg();
    return liste.map((e) => ({ e, ds, r: V66().zwiftEintrag(e, ds, skalen(), { ftp: +cfg.ftp, ext: zwiftExt(e, ds) }) }));
  };
  const zwiftStand = (x) => {
    if (!x.r.eintrag) return null;
    const g = zwiftGesendet()[x.r.eintrag.external_id]; if (!g) return null;
    return g.ds === x.ds && g.fassung === x.r.fassung ? { art: "gesendet", t: g.t } : { art: "geaendert", t: g.t };
  };
  const zwiftZeit = (iso) => { try { return new Date(iso).toLocaleString("de-CH", { weekday: "short", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }); } catch (e) { return ""; } };
  const zwiftZeile = (x) => {
    const s = zwiftStand(x);
    return `<p class="mp-zwz" data-zwz="${esc(x.r.eintrag ? x.r.eintrag.external_id : "")}">${esc(x.e.titel)}${x.r.eintrag
      ? ` · ${window.ZEIT.hms(x.r.dauer_s)}${s && s.art === "gesendet" ? ` · ✓ Gesendet ${esc(zwiftZeit(s.t))}` : s ? " · seit dem Senden geändert – nochmals senden" : ""}`
      : ` · nicht möglich (${esc(x.r.fehler)})`}</p>`;
  };
  /** zwift-export-2.1: ohne Einrichtung nur das Einrichten (kein grauer Knopf); danach Zeile, zwei Knöpfe, Meldung; das Einrichten klappt zu. */
  function zwiftInnen(ds, liste, meldung, o) {
    const cfg = zwiftCfg(), W = V6(), L = zwiftEintraege(ds, liste), ok = L.filter((x) => x.r.eintrag), bereit = !!(cfg.key && +cfg.ftp > 0);
    const alle = ok.length && ok.every((x) => { const s = zwiftStand(x); return s && s.art === "gesendet"; });
    const feld = (txt, attr, wert, extra) => `<label class="mp-zwf"><span>${txt}</span><input ${attr} value="${esc(wert)}" autocomplete="off" ${extra || ""}></label>`;
    return `${o && o.ohneKopf ? "" : `<h3 class="abschnitt">Zwift (Rolle)</h3>`}
      ${bereit ? L.map(zwiftZeile).join("") : `<p class="hint">Einmal einrichten, dann geht «An Zwift senden».</p>`}
      ${bereit && ds > add(heute(), 7) ? `<p class="hint">Zwift holt von Intervals.icu nur die nächsten rund 7 Tage; das Workout erscheint dort erst kurz davor.</p>` : ""}
      ${bereit ? `<div class="row mp-akt"><button type="button" class="btn primary gross" data-zwsend ${ok.length ? "" : "disabled"}>${alle ? "Nochmals an Zwift senden" : "An Zwift senden"} ${W.icon("weiter", 18)}</button>
        <button type="button" class="btn" data-zwcopy ${ok.length ? "" : "disabled"}>Text kopieren</button></div>` : ""}
      <p class="hint" data-zwstatus role="status" ${meldung ? "" : "hidden"}>${esc(meldung || "")}</p>
      <details class="mp-zw" ${bereit ? "" : "open"}><summary>Einrichten (nur auf diesem Gerät)</summary>
        ${feld("API-Schlüssel von Intervals.icu", "type=\"password\" data-zwkey", cfg.key || "")}
        ${feld("FTP in Zwift (Watt)", "type=\"number\" data-zwftp", cfg.ftp || "", "inputmode=\"numeric\" min=\"50\" max=\"600\"")}
        ${feld("Athleten-ID (leer = dein Konto)", "type=\"text\" data-zwid", cfg.id || "", "inputmode=\"text\"")}
        <label class="mp-zwf mp-zwa"><input type="checkbox" data-zwauto ${cfg.auto === false ? "" : "checked"}><span>Heute und morgen automatisch senden (wenn die Seite offen ist)</span></label>
        <button type="button" class="btn" data-zwsave>Speichern</button>
        <p class="hint">Einmalig: auf intervals.icu ein Konto anlegen, unter Settings → Zwift «Connect» tippen, unter Settings → Developer Settings den API-Schlüssel erzeugen. Die FTP in Zwift muss auch dort stimmen. Das Workout erscheint in Zwift unter «Custom → Intervals.icu» (nächste rund 7 Tage).</p></details>`;
  }
  /** Abschnitt «Zwift (Rolle)» für eine Liste von Rad-Einheiten eines Tages (Tagesblatt und Export-Blatt der Einheit-Seite). Leer ausserhalb von heute bis 14 Tage voraus. */
  function zwiftAbschnitt(ds, liste, o) {
    if (!liste || !liste.length || ds < heute() || ds > add(heute(), 14)) return "";
    return `<div data-zwabschnitt>${zwiftInnen(ds, liste, "", o)}</div>`;
  }
  function zwiftHTML(ds, t) {
    if (P().entwurf && P().entwurf.aktiv()) return "";
    return zwiftAbschnitt(ds, zwiftListe(t));
  }
  /** Knöpfe des Abschnitts verdrahten; jede Änderung zeichnet nur den Abschnitt neu (kein Blatt schliessen). */
  function zwiftBinden(root, ds, liste, o) {
    root.querySelectorAll("[data-zwabschnitt]").forEach((box) => {
      const neu = (meldung) => { box.innerHTML = zwiftInnen(ds, liste, meldung, o); binden(); };
      const st = (x) => { const p = box.querySelector("[data-zwstatus]"); if (p) { p.textContent = x; p.hidden = !x; } };
      function binden() {
        const b1 = box.querySelector("[data-zwsave]"), b2 = box.querySelector("[data-zwsend]"), b3 = box.querySelector("[data-zwcopy]");
        if (b1) b1.onclick = () => {
          const q = (a) => { const i = box.querySelector(a); return i ? i.value.trim() : ""; };
          const ftp = Math.round(+q("[data-zwftp]"));
          if (!(ftp >= 50 && ftp <= 600)) return st("FTP in Zwift: Zahl zwischen 50 und 600.");
          if (!q("[data-zwkey]")) return st("API-Schlüssel von Intervals.icu fehlt.");
          neu(zwiftSpeichern({ key: q("[data-zwkey]"), id: q("[data-zwid]"), ftp, auto: !(box.querySelector("[data-zwauto]") && !box.querySelector("[data-zwauto]").checked) }) ? "Gespeichert." : "Speichern auf diesem Gerät nicht möglich.");
        };
        if (b2) b2.onclick = () => zwiftSenden(ds, liste, st, neu);
        if (b3) b3.onclick = async () => {
          const L = zwiftEintraege(ds, liste).filter((x) => x.r.eintrag);
          try { await navigator.clipboard.writeText(L.map((x) => x.r.text).join("\n\n")); st("Text kopiert – in Intervals.icu am " + ds + " ein Workout anlegen und einfügen."); }
          catch (e) { st("Kopieren nicht möglich."); }
        };
      }
      binden();
    });
  }
  /** Eine Anfrage an Intervals.icu (Upsert über die feste external_id); Intervals.icu kennt das Feld «indoor» nicht → ohne es noch einmal. */
  async function zwiftPost(L, cfg) {
    const senden = (mitIndoor) => fetch(`https://intervals.icu/api/v1/athlete/${encodeURIComponent(cfg.id || "0")}/events/bulk?upsert=true`, { method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Basic " + btoa("API_KEY:" + String(cfg.key).trim()) },
      body: JSON.stringify(L.map((x) => { const e = Object.assign({}, x.r.eintrag); if (!mitIndoor) delete e.indoor; return e; })) });
    let rsp = await senden(true), ohneIndoor = false;
    if (rsp.status === 400 || rsp.status === 422) { rsp = await senden(false); ohneIndoor = rsp.ok; }   // zwift-export-2.0
    return { rsp, ohneIndoor };
  }
  /** V9.25.0 zwift-auto-1.0: Rad-Einheiten von heute und morgen gehen von selbst an Intervals.icu (und damit nach Zwift), sobald die Seite offen ist und sich etwas
   *  geändert hat (Upsert, nie doppelt). Aus Claudes Umgebung ist Intervals.icu gesperrt: es geht nur im Browser. Abstellen: «Einrichten» → Haken. */
  M.zwiftAuto = async function () {
    const cfg = zwiftCfg();
    if (!bereit() || cfg.auto === false || !(cfg.key && +cfg.ftp > 0) || (P().entwurf && P().entwurf.aktiv())) return 0;
    let n = 0;
    for (const ds of [heute(), add(heute(), 1)]) {
      const x = tagVon(ds); if (!x || x.t.rennen) continue;
      const L = zwiftEintraege(ds, zwiftListe(x.t)).filter((y) => y.r.eintrag && (!zwiftStand(y) || zwiftStand(y).art !== "gesendet"));
      if (!L.length) continue;
      try {
        const { rsp } = await zwiftPost(L, cfg);
        if (!rsp.ok) { console.warn("zwift-auto: Intervals.icu antwortet mit " + rsp.status); continue; }
        zwiftMerken(L); n += L.length;
      } catch (e) { console.warn("zwift-auto: kein Netz zu Intervals.icu"); }
    }
    return n;
  };
  /** zwift-ersetzt-1.0: Nach jeder Änderung am Plan bekommt Zwift die neue Fassung. Vorher ging sie erst beim nächsten Laden der Seite hinaus: Dauer geändert, «Heute senden» getippt – Garmin hatte 3 Serien, Zwift noch 2. */
  let ZW_BALD = 0;
  document.addEventListener("meinplan", () => { if (!zwiftCfg().key) return; clearTimeout(ZW_BALD); ZW_BALD = setTimeout(() => { Promise.resolve(M.zwiftAuto()).catch((e) => console.warn(e)); }, M.ZWIFT_WARTEN_MS); });
  M.ZWIFT_WARTEN_MS = 1500;
  /** Geht ein Tag neu an Garmin und liegt in Zwift schon eine ältere Fassung, bekommt Zwift die neue gleich mit – auch wenn «automatisch senden» aus ist (dann nur, was du schon einmal gesendet hast). */
  async function zwiftNach(ds) {
    const cfg = zwiftCfg(); if (!(cfg.key && +cfg.ftp > 0) || ds < heute() || (P().entwurf && P().entwurf.aktiv())) return 0;
    const x = tagVon(ds); if (!x || x.t.rennen) return 0;
    const L = zwiftEintraege(ds, zwiftListe(x.t)).filter((y) => { const s = y.r.eintrag ? zwiftStand(y) : null; return !!s && s.art === "geaendert"; });
    if (!L.length) return 0;
    const { rsp } = await zwiftPost(L, cfg); if (!rsp.ok) return 0;
    zwiftMerken(L); return L.length;
  }
  async function zwiftSenden(ds, liste, status, neu) {
    const cfg = zwiftCfg(), L = zwiftEintraege(ds, liste).filter((x) => x.r.eintrag);
    if (!L.length) return status("Keine Rad-Einheit mit Watt-Zielen.");
    if (!(cfg.key && +cfg.ftp > 0)) return status("Erst einrichten: Schlüssel von Intervals.icu und FTP in Zwift.");
    status("Sende …");
    try {
      const { rsp, ohneIndoor } = await zwiftPost(L, cfg);
      if (rsp.status === 401 || rsp.status === 403) return status("Intervals.icu lehnt den Schlüssel ab – Schlüssel und Athleten-ID prüfen.");
      if (!rsp.ok) return status(`Intervals.icu antwortet mit Fehler ${rsp.status}.`);
      zwiftMerken(L);
      neu(`Gesendet (${L.length}). In Intervals.icu am ${ds} prüfen; Zwift holt es von dort (Workouts → Custom → Intervals.icu).${ohneIndoor ? " Ohne Indoor-Markierung gesendet: in Intervals.icu das Workout auf «Indoor» stellen, sonst nimmt Zwift es vielleicht nicht." : ""}`);
    } catch (err) {
      console.error(err);
      status("Der Browser kommt nicht an Intervals.icu heran (Netz oder Sperre). Ersatz: «Text kopieren» und in Intervals.icu am " + ds + " als Workout einfügen.");
    }
  }
  /** V9.99.128 export-blatt-2.0: ist Zwift auf diesem Gerät eingerichtet, und wie steht diese Einheit? → { bereit, stand } */
  M.zwiftBereit = (e, ds) => { const c = zwiftCfg(), x = zwiftEintraege(ds, [e])[0]; return { bereit: !!(c.key && +c.ftp > 0 && x && x.r.eintrag), stand: x ? zwiftStand(x) : null }; };
  /** Eine Rad-Einheit mit einem Tippen an Zwift (Intervals.icu). → { ok, text } */
  M.zwiftSchnell = async function (e, ds) {
    let r = null;
    await zwiftSenden(ds, [e], (t) => { if (t !== "Sende …") r = { ok: false, text: t }; }, (t) => { r = { ok: true, text: /Ohne Indoor/.test(t) ? "Zwift: gesendet, aber ohne Indoor-Markierung – in Intervals.icu auf «Indoor» stellen" : "Liegt in Zwift bereit (Custom → Intervals.icu)" }; });
    return r || { ok: false, text: "Zwift: nicht gesendet." };
  };
  /** Abschnitt «Garmin» im Tagesblatt: Stand des Auftrags, «An Garmin senden», «am Vortag um 23 Uhr automatisch». */
  function garminHTML(ds, t) {
    if (ds < heute()) return "";
    if (P().entwurf && P().entwurf.aktiv()) return `<p class="hint mp-garmin-ent">${V6().icon("geraet", 14)} An Garmin senden geht erst nach dem Speichern (✓).</p>`;   // V7.9 bearbeiten-1.0
    const W = V6(), A = auftrag(ds), a = A && A.a, G = gesendet().filter((g) => g && g.date === ds && !g.entfernt), GA = garminAuto();
    const U = t.rennen ? [] : t.einheiten, sendbar = U.filter((e) => !V66().garminGrund(e));
    const ohne = U.filter((e) => V66().garminGrund(e)).map((e) => `${esc(e.titel)} (${esc(V66().garminGrund(e))})`);
    const zeit = (iso) => { try { return new Date(iso).toLocaleString("de-CH", { weekday: "short", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }); } catch (e) { return iso; } };
    let stand = "";
    if (a && A.lokal) stand = a.modus === "aus" ? "Automatisch senden abgestellt (wird mit dem nächsten Update übernommen)."
      : a.modus === "auto" ? `Wird am Vortag ab ${GA.ab} Uhr automatisch gesendet (die Fassung von jetzt; Änderungen hier werden mitgenommen).` : a.modus === "heute" ? `Wird ${HEUTE_WANN} gesendet.` : "Wird mit dem nächsten Nacht-Update gesendet (gegen 23 Uhr).";
    else if (a && a.status === "offen") stand = a.modus === "auto" ? `Wird am Vortag ab ${GA.ab} Uhr automatisch gesendet.` : a.modus === "heute" ? `Wird ${HEUTE_WANN} gesendet.` : "Wird mit dem nächsten Nacht-Update gesendet (gegen 23 Uhr).";
    if (GA.modus === "aus" && a && a.modus === "auto" && (A.lokal || a.status === "offen")) stand = "Automatisch senden ist abgestellt (Planeinstellungen) – dieser Tag geht nicht automatisch.";
    else if (a && a.status === "erledigt") stand = `Gesendet ${esc(zeit(a.erledigt))}.`;
    else if (a && a.status === "verpasst") stand = "Nicht gesendet: der Tag war schon da.";
    const fehl = a && !A.lokal && a.status === "fehler" ? `<p class="warn-t">Nicht gesendet: ${esc((a.fehler || []).join("; "))}</p>` : "";
    const abgelehnt = (C.D.garmin_abgelehnt || []).filter((x) => x && x.id === "gs-" + ds && (!a || String(x.erstellt || "") >= String(a.erstellt || ""))).pop();
    const zuSpaet = ds === heute() || (ds === add(heute(), 1) && nachtGelaufen() && !(a && !A.lokal && a.status === "erledigt"));
    // V9.2 umplanen-1.0: heute wird die Uhr nie automatisch geändert – steht eine gesendete Einheit nicht mehr im Plan, sagt es die Seite (Muster der Ampel, V7.4)
    const uhrNoch = ds === heute() ? uhrNochText(ds, t) : "";
    if (!garminFenster(ds) || zuSpaet) return `<h3 class="abschnitt">Garmin</h3>${uhrNoch}${M.nichtAufUhr(ds, t)}${stand && !A.lokal ? `<p class="mp-g keep" role="status">${stand}</p>` : G.length ? `<p class="mp-g">${G.length} ${G.length === 1 ? "Einheit" : "Einheiten"} in Garmin.</p>` : ""}${fehl}
      ${ds === heute() && garminHeute(ds) && sendbar.length && !nichtAufUhrStand(ds, t) ? `<div class="row mp-akt"><button type="button" class="btn nau-knopf" data-nau="${esc(ds)}" data-nau-modus="heute" data-nau-uids="${esc(sendbar.map((e) => e.uid).concat(G.map((g) => g.uid)).join(","))}">${G.length >= sendbar.length ? "Nochmals heute senden" : "Heute senden"}</button></div><p class="warn-t" data-nauf hidden></p>` : ""}
      <p class="hint">${ds === heute() ? (garminHeute(ds) ? `Heute geht es mit «Heute senden» (bei einer einzelnen Einheit unter «Export»): gesendet wird ${HEUTE_WANN}.` : "Für heute geht es jetzt nur noch im Chat («schick die Einheiten von heute an Garmin»).")
        : zuSpaet ? "Das Nacht-Update ist heute schon gelaufen – für morgen geht es nur noch im Chat." : "Senden geht ab einer Woche vorher."}</p>`;
    const auto = !!(a && a.modus === "auto" && (A.lokal || a.status === "offen"));
    return `<h3 class="abschnitt">Garmin</h3>
      ${stand ? `<p class="mp-g keep" role="status">${stand}</p>` : G.length ? `<p class="mp-g">${G.length} ${G.length === 1 ? "Einheit" : "Einheiten"} in Garmin.</p>` : ""}${fehl}
      ${abgelehnt ? `<p class="warn-t">Abgelehnt: ${esc(abgelehnt.grund)}</p>` : ""}
      ${ohne.length ? `<p class="hint">Nicht gesendet: ${ohne.join(", ")}.</p>` : ""}
      <div class="row mp-akt"><button type="button" class="btn" data-mpgs ${sendbar.length || G.length ? "" : "disabled"}>${W.icon("weiter", 15)} ${sendbar.length || !G.length ? "An Garmin senden" : "Aus Garmin austragen"}</button></div>
      ${GA.modus === "aus" ? `<p class="hint mp-auto">Automatisch senden abgestellt (Planeinstellungen → Allgemein → Garmin senden).</p>`
        : GA.modus === "alle" ? `<label class="mp-auto"><input type="checkbox" data-mpgsauto ${a && a.modus === "aus" && (A.lokal || a.status === "offen") ? "" : "checked"} ${sendbar.length ? "" : "disabled"}> Automatisch (alle Tage) – am Vortag ab ${esc(GA.ab)} Uhr</label>`
        : `<label class="mp-auto"><input type="checkbox" data-mpgsauto ${auto ? "checked" : ""} ${sendbar.length || auto ? "" : "disabled"}> Am Vortag um ${esc(GA.ab)} Uhr automatisch senden</label>`}
      <p class="hint">${esc(V66().VERSIONS.garmin)}: Rad, Laufen und Schwimmen als Workout (Name = Inhalt, z. B. «Locker» oder «VO2max 30/15»; erkennbar an der Kennung «[IN …]» am Ende der Beschreibung) mit Zielen in der Metrik der Einheit – Leistung bzw. Tempo, Puls oder RPE; Schwimmen mit Bahnen, Übungen und Pausen am Beckenrand. Bibliotheks-Workouts nur eingeplant; aufs Gerät kommen sie beim Synchronisieren (Fenix, Edge nur Rad). Gesendet wird im Nacht-Update; geänderte Einheiten werden ersetzt, Enduco bleibt unberührt.</p>`;
  }
  /** Knöpfe des Abschnitts binden; zurueck() öffnet das Tagesblatt wieder (nach einer Änderung oder aus einem Unterblatt). */
  M.binden = function (ov, ds, zurueck) {
    const fehler = (f) => { const p = ov.querySelector("[data-mpfehler]"); if (p) { p.textContent = f; p.hidden = !f; } };
    ov.querySelectorAll("[data-mpe]").forEach((b) => (b.onclick = () => M.einheit(ds, b.dataset.mpe, { zurueck })));
    ov.querySelectorAll("[data-mpadd]").forEach((b) => (b.onclick = () => M.hinzufuegen(ds, zurueck)));
    ov.querySelectorAll("[data-mpeigen]").forEach((b) => (b.onclick = () => M.eigeneAktivitaet(ds, zurueck)));      // V7.10 tagesblatt-2.0
    ov.querySelectorAll("[data-tbi]").forEach((b) => (b.onclick = () => {                                          // Erklärung hinter «i»
      const x = b.closest(".tb-kopf") && b.closest(".tb-kopf").querySelector("[data-tberkl]"); if (!x) return;
      x.hidden = !x.hidden; b.setAttribute("aria-expanded", String(!x.hidden));
    }));
    vfBinden(ov, ds, zurueck, fehler);
    ov.querySelectorAll("[data-mpvf]").forEach((b) => (b.onclick = () => M.verfuegbarkeitBlatt(ds, zurueck)));
    ov.querySelectorAll("[data-mpvfw]").forEach((b) => (b.onclick = () => M.verfuegbarkeitWoche(zurueck, montag(ds))));   // V7.6.1 verfuegbarkeit-1.1; V9.2 «Woche einstellen»
    ov.querySelectorAll("[data-mpkraft]").forEach((b) => (b.onclick = () => window.V75UI.kraft({ zurueck: zurueck || (() => V59().schliessen()) })));   // V7.6
    if (window.V74UI) window.V74UI.binden(ov, zurueck);                    // V7.4: «Trotzdem wie geplant», «Woche anpassen?»
    ov.querySelectorAll("[data-mplock]").forEach((b) => (b.onclick = async () => {
      const x = tagVon(ds); if (!x) return;
      const f = await aendern(montag(ds), { art: x.t.gesperrt ? "entsperren" : "sperren", date: ds });
      if (f) fehler(f); else if (zurueck) zurueck();
    }));
    { const tg = tagVon(ds); zwiftBinden(ov, ds, zwiftListe(tg && tg.t)); }                  // zwift-export-2.0: Abschnitt «Zwift (Rolle)» zeichnet sich selbst neu
    M.nauBinden(ov, zurueck);                                                               // senden-sichtbar-1.0: «Heute senden» / «Nochmals senden»
    ov.querySelectorAll("[data-mpgs]").forEach((b) => (b.onclick = async () => {        // garmin-senden-1.1: von Hand (nächstes Nacht-Update)
      const f = await garminAuftragSpeichern(ds, "senden");
      if (f) fehler(f); else if (zurueck) zurueck();
    }));
    ov.querySelectorAll("[data-mpgsauto]").forEach((c) => (c.onchange = async () => {   // garmin-senden-1.0: automatisch am Vortag ab 23 Uhr
      const f = await garminAuftragSpeichern(ds, c.checked ? "auto" : "aus");
      if (f) fehler(f); else if (zurueck) zurueck();
    }));
  };

  /** V7.10 tagesblatt-2.0: Verfügbarkeit im Blatt – Regler und Sportarten speichern sofort (nach kurzer Pause); danach das Tagesblatt an derselben Stelle neu. */
  function vfBinden(ov, ds, zurueck, fehler) {
    const vf = ov.querySelector("[data-tbvf]"); if (!vf) return;
    const W = V6(), sl = vf.querySelector("[data-tbvfmin]"), out = vf.querySelector("[data-tbvfout]"), offenI = +vf.dataset.offen;
    const text = (i) => (i >= offenI ? "offen" : i === 0 ? "Kein Training" : W.dauerText(i * 15 * 60));
    const sports = () => [...vf.querySelectorAll("[data-tbvfc]")].filter((b) => b.getAttribute("aria-pressed") === "true").map((b) => b.dataset.tbvfc), draus = () => [...vf.querySelectorAll("[data-tbvfd]")].filter((b) => b.getAttribute("aria-pressed") === "true").map((b) => b.dataset.tbvfd);
    const neuHalten = () => {
      const b = ov.querySelector(".te-box"), y = b ? b.scrollTop : 0;
      if (zurueck) zurueck(); else V59().schliessen();
      const b2 = document.querySelector("#v59-ov .te-box"); if (b2) b2.scrollTop = y;
    };
    let t = null;
    const speichern = () => {
      clearTimeout(t);
      t = setTimeout(async () => {
        const i = +sl.value, s = sports(), dr = i === 0 ? [] : draus(), wert = Object.assign({ min: i >= offenI ? null : i * 15, sport: s.length === V66().VF_SPORT.length ? null : s }, dr.length ? { sport: [], draussen: dr } : null);
        const K = kontext(montag(ds)), verf = K && K.verf, wt = verf && verf.eintrag ? verf.eintrag("vf-wt-" + V66().wtNr(ds)) : null, tg = verf && verf.eintrag ? verf.eintrag("vf-" + ds) : null;
        const wtW = wt && !wt.entfernt ? { min: wt.min == null ? null : wt.min, sport: wt.sport == null ? null : wt.sport, draussen: wt.draussen } : { min: null, sport: null };
        const gleich = wtW.min === wert.min && JSON.stringify(wtW.sport) === JSON.stringify(wert.sport) && JSON.stringify(wtW.draussen || null) === JSON.stringify(wert.draussen || null);
        let f = null;
        if (gleich) { if (!(tg && !tg.entfernt)) return; f = await vfSpeichern(ds, { date: ds }, null); }   // wie der Wochentag: Eintrag des Tages weg
        else f = await vfSpeichern(ds, { date: ds }, wert);
        if (f) { fehler(f); return; }
        // V9.2 umplanen-1.0: vfSpeichern hat die ganze Woche schon neu gerechnet; fehlt Last, kommt die Frage beim Schliessen des Tagesblatts
        TB_RE = { ds, bericht: BERICHT };
        if (!M.imEntwurf() && V59().nachSchliessen) { const mo = montag(ds); V59().nachSchliessen("frage-" + mo, () => M.frageWennNoetig(mo)); }
        TB_CHIPS = !vf.querySelector("[data-tbvfchips]").hidden;         // geöffnete Sportarten-Auswahl bleibt offen (wie bei Enduco)
        neuHalten();
      }, 450);
    };
    // verfuegbarkeit-draussen-2.0: bei Skitour, Langlauf, Traillauf, Wandern ist der Regler die Dauer (mindestens 1 h, ganz links weiter «Kein Training»)
    sl.oninput = () => { if (draus().length && +sl.value > 0 && +sl.value < 4) sl.value = "4"; out.textContent = text(+sl.value); sl.setAttribute("aria-valuetext", out.textContent); };
    sl.onchange = speichern;
    vf.querySelector("[data-tbvfsp]").onclick = (e) => { const c = vf.querySelector("[data-tbvfchips]"); c.hidden = !c.hidden; e.currentTarget.setAttribute("aria-expanded", String(!c.hidden)); };
    vf.querySelectorAll("[data-tbvfc]").forEach((b) => (b.onclick = () => {
      const an = b.getAttribute("aria-pressed") !== "true";
      if (!an && sports().length <= 1) { fehler("Mindestens eine Sportart – für keinen Sport den Regler ganz nach links."); return; }
      b.setAttribute("aria-pressed", String(an)); vf.querySelectorAll("[data-tbvfd]").forEach((x) => x.setAttribute("aria-pressed", "false")); fehler(""); speichern();
    }));
    vf.querySelectorAll("[data-tbvfd]").forEach((b) => (b.onclick = async () => {            // eine Aktivität statt der Sportarten, dazu gleich ihre übliche Dauer; nochmals antippen = wieder Standard dieses Wochentags
      const an = b.getAttribute("aria-pressed") !== "true", vorher = draus().length > 0, i = +sl.value;
      vf.querySelectorAll("[data-tbvfd]").forEach((x) => x.setAttribute("aria-pressed", String(an && x === b))); fehler("");
      if (an) { sl.value = String(window.V77.dauerStart(b.dataset.tbvfd, vorher || i >= offenI || i === 0 ? null : i * 15) / 15); out.textContent = text(+sl.value); vf.querySelectorAll("[data-tbvfc]").forEach((x) => x.setAttribute("aria-pressed", "false")); speichern(); return; }
      const K = kontext(montag(ds)), VE = K && K.verf && K.verf.eintrag ? K.verf.eintrag : null, wt = VE ? VE("vf-wt-" + V66().wtNr(ds)) : null, wtDr = !!(wt && !wt.entfernt && V66().vfDraussen(wt));
      const f = await vfSpeichern(ds, { date: ds }, wtDr ? { min: null, sport: null } : null); if (f) { fehler(f); return; }
      TB_RE = { ds, bericht: BERICHT }; TB_CHIPS = true; neuHalten();
    }));
    const mehr = vf.querySelector("[data-tbvfmehr]");
    if (mehr) mehr.onclick = () => M.reaktionBlatt(ds, zurueck, `Verfügbarkeit ${tagText(ds)}: Wie soll sich der Plan neu verteilen?`);
    TB_CHIPS = false;
  }

  /* ---------- V7.10 tagesblatt-2.0 / eigene-aktivitaet-1.0: «Eigene Aktivität planen» ---------- */
  const EIGEN_SP = [["rad", "Rad"], ["lauf", "Laufen"], ["schwimm", "Schwimmen"], ["andere", "Andere"]];       // V8.4.1: ohne Mobility
  const DRAUSSEN_SP = [["skitour", "Skitour", "ski"], ["wandern", "Wandern", "wandern"], ["langlauf", "Langlauf", "ski"], ["trail", "Traillauf", "lauf"]];
  const RPE_WORT = ["", "sehr leicht", "leicht", "moderat", "etwas hart", "hart", "hart", "sehr hart", "sehr hart", "sehr hart", "maximal"];
  M.eigeneAktivitaet = function (ds, zurueck) {
    if (!bereit()) return;
    const W = V6(), h = heute(), d0 = ds < h ? h : ds;
    const html = `<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">Eigene Aktivität planen</h2><p class="sub">${esc(tagText(d0))}</p></div>
      <label class="tb-feld"><span>Titel</span><input type="text" maxlength="60" data-eatitel placeholder="z. B. Velo zur Arbeit" autocomplete="off"></label>
      <h3 class="abschnitt">Sportart</h3>
      <div class="row mp-vf-wahl" role="radiogroup" aria-label="Sportart">${EIGEN_SP.map(([k, n], i) => `<button type="button" class="chip" role="radio" data-easp="${k}" aria-checked="${i === 0}" aria-pressed="${i === 0}"><span class="mo-sp" style="--sp:${spFarbe(k)}">${W.sportIcon(k, 14)}</span>${esc(n)}</button>`).join("")}</div>
      <div class="row mp-vf-wahl" aria-label="Draussen">${DRAUSSEN_SP.map(([k, n, s]) => `<button type="button" class="chip" data-eadr="${k}"><span class="mo-sp" style="--sp:${spFarbe(s)}">${W.sportIcon(s, 14)}</span>${esc(n)} ${W.icon("weiter", 12)}</button>`).join("")}</div>
      <p class="hint">Skitour, Wandern, Langlauf und Traillauf haben ein eigenes Blatt: du bestimmst die Dauer, geplant wird Grundlage (auf Wunsch Intervalle), der Tag gehört der Aktivität (aktivitaet-plan-1.0).</p>
      <div class="tb-2"><label class="tb-feld"><span>Datum</span><input type="date" data-eadatum min="${h}" value="${d0}"></label>
        <label class="tb-feld"><span>Uhrzeit</span><input type="time" step="300" data-eazeit></label></div>
      <h3 class="abschnitt">Wiederholen</h3>
      <div class="row mp-vf-wahl" role="radiogroup" aria-label="Wiederholen"><button type="button" class="chip" role="radio" data-eaw="nie" aria-checked="true" aria-pressed="true">Nie</button><button type="button" class="chip" role="radio" data-eaw="woche" aria-checked="false" aria-pressed="false">Jede Woche</button></div>
      <label class="tb-feld" data-eabis hidden><span>bis (höchstens 16 Wochen)</span><input type="date" data-eabisd></label>
      <label class="mp-dauer"><span>Dauer</span><input type="range" min="10" max="360" step="5" value="60" data-eadauer aria-label="Dauer in Minuten"><output data-eadout>1:00:00</output></label>
      <label class="mp-dauer"><span>RPE</span><input type="range" min="1" max="10" step="1" value="3" data-earpe aria-label="Anstrengung RPE 1 bis 10"><output data-earout>3 · moderat</output></label>
      <p class="hint">Anstrengung auf der Skala 1–10 (CR-10 nach Foster). Daraus die Zone für TL ≈ (${esc(V66().VERSIONS.eigen)}, eigene Festlegung): RPE 1–2 Z1, 3–4 Z2, 5–6 Z3, 7 knapp unter LT2, 8–10 VO2max; Schwimmen ab 7 CSS-Tempo. Andere ohne TL ≈.</p>
      <p class="warn-t" data-mpfehler hidden></p>
      ${fuss("data-mpz", `<button type="button" class="btn primary gross" data-eaok>${W.icon("plus", 18)} Planen</button>`)}`;
    const ov = V59().blatt("mp-eigen", html);
    const $q = (s) => ov.querySelector(s), fehler = (f) => { const p = $q("[data-mpfehler]"); p.textContent = f || ""; p.hidden = !f; };
    $q("[data-mpz]").onclick = () => (zurueck ? zurueck() : V59().schliessen());
    const wahl = (sel, b) => ov.querySelectorAll(sel).forEach((x) => { x.setAttribute("aria-pressed", String(x === b)); x.setAttribute("aria-checked", String(x === b)); });
    ov.querySelectorAll("[data-easp]").forEach((b) => (b.onclick = () => wahl("[data-easp]", b)));
    ov.querySelectorAll("[data-eadr]").forEach((b) => (b.onclick = () => { if (window.V77UI && window.V77UI.blatt) { const dd = $q("[data-eadatum]").value || d0; window.V77UI.blatt(dd, b.dataset.eadr, zurueck, () => nachAenderung(dd)); } }));
    const bisL = $q("[data-eabis]"), bis = $q("[data-eabisd]");
    const bisGrenzen = () => { const d = $q("[data-eadatum]").value || d0; bis.min = add(d, 7); bis.max = add(d, 7 * 16); if (!bis.value || bis.value < bis.min || bis.value > bis.max) bis.value = add(d, 7 * 4); };
    ov.querySelectorAll("[data-eaw]").forEach((b) => (b.onclick = () => { wahl("[data-eaw]", b); bisL.hidden = b.dataset.eaw !== "woche"; bisGrenzen(); }));
    $q("[data-eadatum]").onchange = bisGrenzen;
    const du = $q("[data-eadauer]"), rp = $q("[data-earpe]");
    du.oninput = () => { $q("[data-eadout]").textContent = W.dauerText(+du.value * 60); };
    rp.oninput = () => { $q("[data-earout]").textContent = `${rp.value} · ${RPE_WORT[+rp.value]}`; };
    $q("[data-eaok]").onclick = async () => {
      const sport = (ov.querySelector('[data-easp][aria-pressed="true"]') || {}).dataset.easp || "rad";
      const name = (EIGEN_SP.find((x) => x[0] === sport) || [0, "Aktivität"])[1];
      const titel = ($q("[data-eatitel]").value || "").trim() || `${name} nach Gefühl`;
      const datum = $q("[data-eadatum]").value || d0;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(datum) || datum < h) return fehler("Datum ab heute wählen.");
      let uhr = $q("[data-eazeit]").value || null;
      if (uhr) { const [hh, mm] = uhr.split(":").map(Number); const m5 = Math.min(55, Math.round(mm / 5) * 5); uhr = `${String(hh).padStart(2, "0")}:${String(m5).padStart(2, "0")}`; }
      const tage = [datum];
      if (ov.querySelector('[data-eaw="woche"]').getAttribute("aria-pressed") === "true") {
        const b = bis.value; if (!b || b < add(datum, 7)) return fehler("Bis-Datum mindestens eine Woche nach dem ersten Tag.");
        for (let d = add(datum, 7); d <= b && tage.length < 17; d = add(d, 7)) tage.push(d);
      }
      const einheit = Object.assign({ vorlage: "eigen", titel, sport, dauer: +du.value, rpe: +rp.value }, uhr ? { uhrzeit: uhr } : {});
      const nicht = [];
      for (const d of tage) { const f = await aendern(montag(d), { art: "hinzufuegen", date: d, einheit, stumm: tage.length > 1 }); if (f) nicht.push(`${dkurz(d)}: ${f}`); }
      if (nicht.length === tage.length) return fehler(nicht.slice(0, 3).join(" · "));
      if (nicht.length) { fehler(`${tage.length - nicht.length} von ${tage.length} geplant – nicht: ${nicht.slice(0, 3).join(" · ")}${nicht.length > 3 ? " …" : ""}`); $q("[data-eaok]").disabled = true; return; }
      nachAenderung(datum);                                           // V9.1.1 kalender-direkt-1.0
    };
  };

  /* ---------- Einheit: Blatt mit Ändern, Verschieben, Entfernen ---------- */
  function tageOptionen(mo, ds) {
    const h = heute(), K = kontext(mo), out = [`<option value="">nicht verschieben</option>`];
    for (let i = 0; i < 7; i++) {
      const d = add(mo, i); if (d === ds || d < h) continue;
      out.push(`<option value="${d}">${esc(tagText(d))}</option>`);
    }
    return out.join("");
  }
  function einfachBlatt(e, ds, extra, nachher) {
    const W = V6();
    const html = `<div class="ek-blatt-kopf"><span class="ek-sport gross" style="--sp:${spFarbe(e.sport)}">${W.sportIcon(e.sport, 28)}</span>
        <div><h2 id="v59-ov-h" tabindex="-1">${esc(e.titel)}</h2><p class="sub">${esc(tagText(ds))} · ${e.quelle === "bibliothek" ? "aus der Enduco-Bibliothek" : "eigene Einheit (Mein Plan)"}</p></div></div>
      <div class="kv ek-kv"><div><b>${esc(W.dauerText(e.dauer * 60))}</b><span>Dauer</span></div></div>
      <p class="ek-text">${esc(e.zweck || "")}</p>
      ${e.quelle === "bibliothek" && window.V65UI && window.V65UI.einheitWid ? `<div class="row"><button type="button" class="btn" data-mpbib="${esc(e.wid)}">Workout ansehen</button></div>` : ""}
      ${extra}
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${W.icon("zurueck", 22)}</button></div>`;
    const ov = V59().blatt("mp-einheit", html);
    const bb = ov.querySelector("[data-mpbib]"); if (bb) bb.onclick = () => window.V65UI.einheitWid(+bb.dataset.mpbib);
    nachher(ov);
  }
  M.einheit = function (ds, uid, opt) {
    opt = opt || {};
    if (!bereit()) return;
    // V7.3 einheit-2.0: die Einheit öffnet als ganze Seite (js/v73-ui.js); «Zurück» führt dorthin, woher sie kam
    if (window.V73UI && window.V73UI.plan && window.V73UI.plan(ds, uid, { zurueck: opt.zurueck || null, bearbeiten: !!opt.bearbeiten })) return;
    const x = tagVon(ds); const e = x && x.t.einheiten.find((y) => y.uid === uid); if (!e) return;
    const mo = montag(ds), zurueck = opt.zurueck || null, darf = istAenderbar(ds);
    const B = e.quelle === "bibliothek" ? null : V66().bereich(e.vorlage || e.id);
    const extra = `<h3 class="abschnitt">Ändern</h3>` + (darf ? `
      ${B && !B.fest ? `<label class="mp-dauer"><span>Dauer</span><input type="range" min="${B.min}" max="${B.max}" step="5" value="${e.dauer}" data-mpdauer aria-label="Dauer in Minuten"><output data-mpdout>${esc(V6().dauerText(e.dauer * 60))}</output></label>
        <p class="mp-schaetz" data-mptl></p>` : `<p class="hint">${e.quelle === "bibliothek" ? "Dauer wie im Enduco-Workout." : "Feste Dauer."}</p>`}
      <p class="warn-t" data-mpaufbau hidden></p>
      <label class="mp-nach"><span>Verschieben auf</span><select data-mpnach>${tageOptionen(mo, ds)}</select></label>
      <div class="row mp-akt"><button type="button" class="btn primary" data-mpok>Speichern</button><button type="button" class="btn" data-mpweg>Entfernen</button></div>
      <p class="warn-t" data-mpfehler hidden></p>`
      : `<p class="hint">Vergangene Tage nur lesen.</p>`);
    const nachher = (ov) => {
      if (zurueck) ov.querySelectorAll("[data-x]").forEach((b) => (b.onclick = zurueck));
      if (!darf) return;
      const fehler = (f) => { const p = ov.querySelector("[data-mpfehler]"); if (p) { p.textContent = f; p.hidden = !f; } };
      const sl = ov.querySelector("[data-mpdauer]"), out = ov.querySelector("[data-mpdout]"), tl = ov.querySelector("[data-mptl]");
      const sel = ov.querySelector("[data-mpnach]");
      const zeig = () => {
        let neu = e;
        if (sl) {
          const d = +sl.value; if (out) out.textContent = V6().dauerText(d * 60);
          neu = V66().einheit({ uid: "x", vorlage: e.vorlage || e.id, dauer: d, quelle: "eigen", drinnen: e.drinnen }, x.K.ctxE);
        }
        const S = V66().schaetzung(neu, bezug(x.K), (sel && sel.value) || ds);
        if (sl && tl) tl.textContent = [isNum(S.tl) ? `TL ≈ ${S.vollstaendig ? "" : "mind. "}${S.tl}` : `TL ≈ – (${S.grund || "offen"})`, isNum(S.km) && S.km > 0 ? `Distanz ≈ ${komma(S.km)} km` : ""].filter(Boolean).join(" · ");
        aufbauZeigen(ov.querySelector("[data-mpaufbau]"), aufbauText(neu, (sel && sel.value) || ds, S.km));
      };
      if (sl) sl.oninput = zeig;
      if (sel) sel.onchange = zeig;
      zeig();
      ov.querySelector("[data-mpok]").onclick = async () => {
        let f = null;
        if (sl && +sl.value !== e.dauer) f = await aendern(mo, { art: "dauer", date: ds, uid, dauer: +sl.value });
        const nach = ov.querySelector("[data-mpnach]").value;
        if (!f && nach) f = await aendern(mo, { art: "verschieben", date: ds, uid, nach });
        if (f) fehler(f); else nachAenderung(nach || ds);             // V9.1.1 kalender-direkt-1.0
      };
      ov.querySelector("[data-mpweg]").onclick = async () => {
        const f = await aendern(mo, { art: "entfernen", date: ds, uid });
        if (f) fehler(f); else nachAenderung(ds);                     // V9.1.1 kalender-direkt-1.0
      };
    };
    if (e.quelle === "bibliothek" || !e.teile || !e.teile.length || e.teile[0][0] === "ohne") einfachBlatt(e, ds, extra, nachher);
    else P().einheitE(e, ds, { K: x.K, extra, nachher });
  };

  /* ---------- Training planen (V9.4 planen-fluss-1.0, wie Enduco): Sportart → Intensität → Workout → Dauer ---------- */
  function fuss(zurueckAttr, haupt) {
    return `<div class="blatt-fuss"><button type="button" class="btn-zurueck" ${zurueckAttr} aria-label="Zurück">${V6().icon("zurueck", 22)}</button>${haupt || ""}</div>`;
  }
  M.hinzufuegen = function (ds, zurueck) {
    if (!bereit()) return;
    const W = V6();
    // V7.5 indoor-phase-1.0: liegt der Tag in einer Indoor-Phase, heisst die Wahl ohne «drinnen» ausdrücklich «draussen»
    const phase = (sp) => !!(window.V75UI && window.V75UI.indoorAm(sp, ds));
    const name = (k, n) => ((k === "rad" || k === "lauf") && phase(k) ? `${n} draussen` : n);
    const html = `<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">Training planen</h2><p class="sub">${esc(tagText(ds))}</p></div>
      <ul class="mp-wahl mp-sporte">${V66().SPORTARTEN.map(([k, n]) => [k, name(k, n)]).map(([k, name]) => `<li><button type="button" class="mp-zeile" data-mpsp="${k}">
        <span class="mp-sp-w" aria-hidden="true">${W.sportIcon(k.replace("_drinnen", ""), 20)}</span><b>${esc(name)}</b>${W.icon("weiter", 18)}</button></li>`).join("")}</ul>
      ${window.V77UI ? window.V77UI.wahlZeilen() : ""}
      ${fuss("data-mpz")}`;
    const ov = V59().blatt("mp-neu", html);
    ov.querySelector("[data-mpz]").onclick = () => (zurueck ? zurueck() : V59().schliessen());
    ov.querySelectorAll("[data-mpsp]").forEach((b) => (b.onclick = () => stufenBlatt(ds, b.dataset.mpsp, zurueck)));
    // V7.7 aktivitaet-plan-1.0: Skitour, Wandern, Langlauf, Traillauf – eigenes Blatt (js/v77-ui.js), zurück hierher
    ov.querySelectorAll("[data-akneu]").forEach((b) => (b.onclick = () => window.V77UI.blatt(ds, b.dataset.akneu, () => (zurueck ? zurueck() : V59().schliessen()), () => nachAenderung(ds))));
  };
  const V94 = () => window.V94;
  const spName = (sp) => (V66().SPORTARTEN.find((s) => s[0] === sp) || [, sp])[1];
  /** V9.61.0 intensitaet-symbole-1.0: Symbol einer Stufe in der Kachel (weiss auf der Zonenfarbe). */
  const STUFEN_SYMBOL = { z1: "st_z1", grundlage: "st_grundlage", fatmax: "st_fatmax", tempo: "st_tempo", sweet: "st_sweet", vo2max: "st_vo2", test: "st_test" };
  /** V9.61.0: Abschnittsart, deren Ziel im «Über»-Teil mit den eigenen Grenzen steht (nur wo das Profil sie kennt; V64.ziel gibt sonst null). */
  const STUFEN_ZIEL = { z1: "z1b", grundlage: "z2", fatmax: "fatmax", tempo: "z3", sweet: "z3o", vo2max: "vo2" };
  /** V9.99.127 planen-layout-2.0: Zonenmarke als ruhiger Text («Z3 oben» statt «Z3 oben (Sweet Spot)», der ganze Name bleibt im title); leer, wenn der Titel schon dasselbe sagt («Test»). */
  function markeKurz(html, titel) {
    const m = String(html || "").match(/>([^<]*)<\/span>$/); if (!m) return "";
    if (m[1] === "Test" || m[1] === titel) return "";
    return html.replace(/>([^<]*)<\/span>$/, (_, t) => `>${t.replace(/ \([^)]*\)/g, "")}</span>`).replace(/title="[^"]*"/, `title="Zone des Hauptteils: ${m[1]}"`);
  }
  /** Kopf der Blätter wie in Enduco: zentriert, mit Kachel (Symbol der Seite). */
  function kopfKachel(symbolHtml, titel, unter, stil) {
    return `<div class="blatt-titel mp-kopf"><span class="mp-kopf-kachel" style="${stil || ""}" aria-hidden="true">${symbolHtml}</span><h2 id="v59-ov-h" tabindex="-1">${esc(titel)}</h2><p class="sub">${esc(unter)}</p></div>`;
  }
  /** V9.99.130 intensitaet-aendern-1.0: Vorlagen für einen Wechsel – ohne Tests, Schwimmkurs, Koppellauf und Aktivierung (die haben ihren eigenen Platz). */
  const wechselVorlagen = (sp) => V66().vorlagen(sp).filter((v) => !["test", "koppel", "aktivierung"].includes(v.art) && v.id !== "schwimm_kurs");
  /** Intensität einer geplanten Einheit ändern (Silas 20.12.2026): dieselben Blätter wie «Training planen» (Stufe → Workout → Dauer), am Schluss ersetzt sie die Einheit; die Woche reagiert (V83.wechsel). */
  M.wechselBlatt = function (ds, uid, zurueck) {
    if (!bereit()) return "Seite noch nicht bereit";
    const K = kontext(montag(ds)), t = K ? (K.wPlan || K.w).tage.find((x) => x.date === ds) : null, e = t ? t.einheiten.find((x) => x.uid === uid) : null;
    if (!e || !M.wechselbar(e, ds)) return "Bei dieser Einheit lässt sich die Intensität nicht ändern.";
    const sp = e.drinnen && (e.sport === "rad" || e.sport === "lauf") && V66().SPORTARTEN.some((x) => x[0] === e.sport + "_drinnen") ? e.sport + "_drinnen" : e.sport;
    const v = V66().vorlagen(e.sport).find((x) => x.id === (e.vorlage || e.id));
    stufenBlatt(ds, sp, zurueck || (() => V59().schliessen()), { uid, e, stufe: v && V94() ? V94().stufeVon(v.art) : null, vorlage: v ? v.id : null });
    return null;
  };
  /** Name der jetzigen Stufe einer Einheit («Grundlage», «Tempo · Schwelle» …), leer, wenn die Seite sie nicht kennt (Bibliothek). */
  M.stufeName = function (e) {
    const v = e && V94() ? V66().vorlagen(e.sport).find((x) => x.id === (e.vorlage || e.id)) : null, st = v ? V94().STUFEN.find((x) => x.k === V94().stufeVon(v.art)) : null;
    return st ? st.name : "";
  };
  /** Schritt 2: Intensität (nur Stufen mit Vorlagen; gibt es nur eine, direkt die Workouts). */
  function stufenBlatt(ds, sp, zurueck, w) {
    const W = V6(), L = w ? wechselVorlagen(sp) : V66().vorlagen(sp), S = V94() ? V94().stufen(L) : [], basis = sp.replace("_drinnen", ""), x = tagVon(ds);
    if (!w && S.length <= 1) return vorlagenBlatt(ds, sp, zurueck, S[0] && basis !== "kraft" ? S[0].k : null, true);      // V9.99.127: Krafttraining ist keine «Grundlage» (Titel und «Über» waren die der Ausdauer)
    const bib = !w && ["rad", "lauf", "schwimm"].includes(basis) && C.D.enduco_bib && C.D.enduco_bib.workouts && Object.keys(C.D.enduco_bib.workouts).length;
    const zf = (z) => (W.ZONEN[z] || W.ZONEN.offen).farbe;
    // V9.61.0 intensitaet-marke-1.0: Zone der Stufe aus den Abschnitten ihrer Vorlagen (bei Standarddauer), nie geraten
    const markeStufe = (st) => {
      if (!x || !V94().zoneVon) return "";
      const Zs = st.vorlagen.map((v) => { try { const e = V66().einheit({ uid: "x", vorlage: v.id, dauer: v.std, quelle: "eigen" }, x.K.ctxE); return e && e.teile ? V94().zoneVon(e.teile) : null; } catch (err) { return null; } });
      const m = V94().zoneStufe(Zs);
      return m ? markeKurz(`<span class="zmarke" style="--zc:${zf(m.farbe)}" title="Zone des Hauptteils">${esc(m.text)}</span>`, st.name) : "";
    };
    const zeilen = S.map((st) => `${st.k === "test" ? '<li class="mp-trenner" role="separator" aria-hidden="true"></li>' : ""}<li${st.unter ? ' class="mp-unter"' : ""}><button type="button" class="mp-zeile mp-stufe" data-mpst="${st.k}">
        <span class="mp-st-kachel" style="--zc:${zf(st.zone)}" aria-hidden="true">${W.icon(STUFEN_SYMBOL[st.k] || "st_grundlage", 21)}</span><span class="mp-vt"><span class="mp-kz"><b>${esc(st.name)}</b>${markeStufe(st)}</span><small>${w && w.stufe === st.k ? `<b class="mp-jetzt">Jetzt geplant.</b> ` : ""}${esc(st.text)}</small></span>${W.icon("weiter", 18)}</button></li>`).join("");
    const html = `${kopfKachel(W.sportIcon(basis, 23), w ? "Intensität ändern" : spName(sp), w ? `${w.e.titel} · ${tagText(ds)}` : `${tagText(ds)} · Intensität wählen`, `--sp:${spFarbe(basis)}`)}
      <ul class="mp-wahl mp-stufen">${zeilen}
        ${bib ? `<li class="mp-trenner" role="separator" aria-hidden="true"></li><li><button type="button" class="mp-zeile" data-mpbibl><span class="mp-st-kachel bib" aria-hidden="true">${W.icon("ablauf", 18)}</span><span class="mp-vt"><b>Vorlagen aus Enduco</b><small>Aufbau, Zonen und Übungen deiner gespeicherten Workouts.</small></span>${W.icon("weiter", 18)}</button></li>` : ""}</ul>
      ${fuss("data-mpz")}`;
    const ov = V59().blatt("mp-neu", html);
    ov.querySelector("[data-mpz]").onclick = () => (w ? zurueck() : M.hinzufuegen(ds, zurueck));
    ov.querySelectorAll("[data-mpst]").forEach((b) => (b.onclick = () => vorlagenBlatt(ds, sp, zurueck, b.dataset.mpst, false, w)));
    const bb = ov.querySelector("[data-mpbibl]"); if (bb) bb.onclick = () => bibBlatt(ds, sp, zurueck);
  }
  /** Schritt 3: Workouts der Stufe (Sport-Symbol, Name, Zone des Hauptteils, Dauerbereich, Profil); unten «Über» als Karte mit dem Beschrieb der Stufe und, wo das Profil sie kennt, deinen Grenzen. */
  function vorlagenBlatt(ds, sp, zurueck, stufe, direkt, w) {
    const W = V6(), x = tagVon(ds); if (!x) return;
    const alle = w ? wechselVorlagen(sp) : V66().vorlagen(sp), St = V94() && stufe ? V94().STUFEN.find((s) => s.k === stufe) : null;
    const L = St ? alle.filter((v) => V94().stufeVon(v.art) === stufe) : alle, basis = sp.replace("_drinnen", "");
    const einheitVon = (v) => V66().einheit({ uid: "x", vorlage: v.id, dauer: v.std, quelle: "eigen" }, x.K.ctxE);
    const profil = (v) => {
      const e = einheitVon(v);
      return { prof: M.profilBild(e, { ds, K: x.K, h: 24, px: 110 }), marke: markeKurz(markeHtml(e), v.titel) };
    };
    const zurueckHin = () => (direkt ? M.hinzufuegen(ds, zurueck) : stufenBlatt(ds, sp, zurueck, w));
    // «Über»: deine Grenzen der Zone dieser Stufe (V64.ziel; ohne passende Skala null – dann steht nur der Beschrieb)
    let grenzen = ""; try { const k = St ? STUFEN_ZIEL[St.k] : null, z = k ? V64().ziel(k, basis, skalen(), x.K && x.K.css ? x.K.css.s : null) : null; if (z) grenzen = `<p class="mp-grenzen"><span>Deine Grenzen</span><b>${esc(z)}</b></p>`; } catch (err) { console.error(err); }
    const kopf = St ? kopfKachel(W.icon(STUFEN_SYMBOL[St.k] || "st_grundlage", 23), St.name, `${spName(sp)} · ${tagText(ds)}`, `--zc:${(W.ZONEN[St.zone] || W.ZONEN.offen).farbe}`).replace('class="mp-kopf-kachel"', 'class="mp-kopf-kachel zone"')
      : kopfKachel(W.sportIcon(basis, 23), spName(sp), `${spName(sp)} · ${tagText(ds)}`, `--sp:${spFarbe(basis)}`);
    const html = `${kopf}
      <ul class="mp-wahl">${L.map((v) => { const p = profil(v); return `<li><button type="button" class="mp-zeile mp-vorlage" data-mpv="${v.id}">
        <span class="mp-vt"><span class="mp-kz"><span class="mp-sp-i" aria-hidden="true">${W.sportIcon(basis, 16)}</span><b>${esc(v.titel)}</b></span><small>${w && w.vorlage === v.id ? `<b class="mp-jetzt">Jetzt geplant</b> · ` : ""}${v.fest ? esc(W.dauerText(v.std * 60)) : `${esc(W.dauerText(v.min * 60))} – ${esc(W.dauerText(v.max * 60))}`}${p.marke ? ` · ${p.marke}` : ""}</small></span>
        <span class="mp-vp">${p.prof}</span></button></li>`; }).join("")}</ul>
      ${St ? `<section class="mp-ueber-karte"><h3 class="abschnitt">Über</h3><p class="ek-text mp-ueber">${esc(St.text)}</p>${grenzen}</section>` : ""}
      ${fuss("data-mpz")}`;
    const ov = V59().blatt("mp-neu", html);
    ov.querySelector("[data-mpz]").onclick = zurueckHin;
    ov.querySelectorAll("[data-mpv]").forEach((b) => (b.onclick = () => dauerBlatt(ds, sp, b.dataset.mpv, zurueck, () => vorlagenBlatt(ds, sp, zurueck, stufe, direkt, w), w)));
  }
  /** Schritt 4: Trainingsdauer – Kacheln TL und Distanz, grosses Profil mit Minutenachse, grosse Dauer, Regler; alles live (V9.4 planen-fluss-1.0). */
  function dauerBlatt(ds, sp, id, zurueck, vorher, w) {
    const W = V6(), x = tagVon(ds); if (!x) return;
    const B0 = V66().bereich(id), drinnen = sp.endsWith("_drinnen"), B = w && !B0.fest ? Object.assign({}, B0, { std: Math.min(B0.max, Math.max(B0.min, Math.round(w.e.dauer / 5) * 5)) }) : B0;      // Wechsel: die bisherige Dauer, soweit die neue Vorlage sie zulässt
    const html = `<div class="blatt-titel mp-dauer-titel mp-kopf"><span class="mp-kopf-kachel" style="--sp:${spFarbe(sp.replace("_drinnen", ""))}" aria-hidden="true">${W.icon("uhr", 30)}</span><h2 id="v59-ov-h" tabindex="-1">${esc((V66().vorlagen(sp).find((v) => v.id === id) || {}).titel || "Training")}</h2><p class="sub">${esc(tagText(ds))}${drinnen ? " · drinnen" : ""}</p><p class="mp-marke-zeile" data-mpmarke></p></div>
      <div class="mp-kacheln"><div><span>Training Load</span><b data-mpk="tl"></b></div><div><span>Distanz</span><b data-mpk="km"></b></div></div>
      <p class="warn-t" data-mpaufbau hidden></p>
      <div class="mp-prof gross" data-mpprof></div><div class="mp-achse" data-mpachse aria-hidden="true"></div>
      <p class="mp-gross mp-gross-uhr">${W.icon("uhr", 22)}<span data-mpk="dauer"></span></p>
      ${B.fest ? `<p class="hint">Feste Dauer.</p>` : `<label class="mp-dauer mp-regler v73-regler"><input type="range" min="${B.min}" max="${B.max}" step="5" value="${B.std}" data-mpdauer aria-label="Dauer in Minuten"></label>`}
      ${w ? `<section class="mp-folge" aria-live="polite" data-mpfolge></section>` : ""}
      <details class="mp-mehr"><summary>Ablauf</summary><ul class="mo-ablauf" data-mpablauf></ul><p class="hint">TL und Distanz sind Schätzungen aus deinem Zonenprofil (${esc(V66().VERSIONS.tl)}), keine Messung.</p></details>
      <p class="warn-t" data-mpfehler hidden></p>
      ${fuss("data-mpz", `<button type="button" class="btn gross${B.fest || w ? " primary" : ""}" data-mpok>Speichern ${W.icon("haken", 18)}</button>`)}`;
    const ov = V59().blatt("mp-neu", html);
    const sl = ov.querySelector("[data-mpdauer]"), k = (n) => ov.querySelector(`[data-mpk="${n}"]`);
    let folge = null, TW = null;                                       // die Woche einmal lesen, der Regler rechnet nur den Wechsel
    const folgeZeigen = (d) => {
      const el = ov.querySelector("[data-mpfolge]"); if (!el) return;
      try { folge = M.wechselFolge(ds, w.uid, id, d, TW || (TW = window.V83UI.wechselLage(ds))); } catch (err) { console.error(err); folge = null; }
      const Z = folge ? folge.zeilen : [], H = folge ? folge.hinweise.slice() : [], uhr = M.heuteAufUhr(ds, w.uid);
      if (uhr) H.push(uhr === "ja" ? `Auf der Uhr steht noch «${w.e.titel}»: sie wird ersetzt, sobald du die Änderung akzeptierst` : `Auf der Uhr bleibt für heute «${w.e.titel}» (nach 22:30 Uhr geht das Ersetzen nur noch im Chat)`);
      el.innerHTML = `${Z.length ? `<h3 class="abschnitt">Das ändert sich mit</h3><ul class="mp-folge-l">${Z.map((z) => `<li>${W.icon("trend", 16)}<span>${esc(z)}</span></li>`).join("")}</ul>` : ""}${H.length ? `<h3 class="abschnitt">Gut zu wissen</h3><ul class="mp-folge-l ruhig">${H.map((z) => `<li>${W.icon("info", 16)}<span>${esc(z)}.</span></li>`).join("")}</ul>` : ""}`;
    };
    const zeig = () => {
      const d = sl ? +sl.value : B.std;
      if (w) folgeZeigen(d);
      const e = V66().einheit({ uid: "x", vorlage: id, dauer: d, quelle: "eigen", drinnen }, x.K.ctxE), S = V66().schaetzung(e, bezug(x.K), ds);
      k("dauer").textContent = W.dauerText(e.dauer * 60);
      const mz = ov.querySelector("[data-mpmarke]"); if (mz) mz.innerHTML = markeHtml(e);
      const ax = ov.querySelector("[data-mpachse]");
      if (ax && V94()) ax.innerHTML = V94().achse(e.dauer).map((t) => `<span style="left:${t.pct}%">${t.min}</span>`).join("");
      k("tl").textContent = isNum(S.tl) ? `${S.vollstaendig ? "" : "mind. "}${S.tl}` : "–";
      k("km").textContent = isNum(S.km) && S.km > 0 ? `${komma(S.km)} km` : "–";
      aufbauZeigen(ov.querySelector("[data-mpaufbau]"), aufbauText(e, ds, S.km));
      ov.querySelector("[data-mpprof]").innerHTML = M.profilBild(e, { ds, K: x.K, gross: true, h: 120, px: 350 });
      ov.querySelector("[data-mpablauf]").innerHTML = (e.ablauf || []).map((a) => `<li>${esc(a)}</li>`).join("");
    };
    const ok = ov.querySelector("[data-mpok]");
    if (sl) sl.oninput = () => { ok.classList.add("primary"); zeig(); }; zeig();      // wie Enduco: «Speichern» wird weiss, sobald der Regler bewegt wurde
    ov.querySelector("[data-mpz]").onclick = () => (vorher ? vorher() : stufenBlatt(ds, sp, zurueck));
    ov.querySelector("[data-mpok]").onclick = async () => {
      if (w) {                                                          // V9.99.130 intensitaet-aendern-1.0: ersetzt die Einheit (gleiche Kennung), Ergebnisliste mit «Akzeptieren» und «Verwerfen»
        const p = ov.querySelector("[data-mpfehler]");
        if (w.vorlage === id && (sl ? +sl.value : B.std) === w.e.dauer) { V59().schliessen(); return; }
        const f = folge ? await M.wechseln(ds, folge) : "Plan dieser Woche nicht berechenbar";
        if (f) { p.textContent = f; p.hidden = false; return; }
        V59().schliessen(); if (w.fertig) w.fertig();
        return;
      }
      // V7.5 einheit-felder-1.1: «drinnen» nur gespeichert, wenn es von der Indoor-Phase abweicht (draussen in der Phase = false)
      const sport = sp.replace("_drinnen", ""), dw = (sport === "rad" || sport === "lauf") && window.V75UI ? window.V75UI.drinnenFeld(sport, ds, drinnen) : (drinnen || null);
      const f = await aendern(montag(ds), { art: "hinzufuegen", date: ds, einheit: Object.assign({ vorlage: id, dauer: sl ? +sl.value : B.std }, dw != null ? { drinnen: dw } : {}) });
      if (f) { const p = ov.querySelector("[data-mpfehler]"); p.textContent = f; p.hidden = false; return; }
      nachAenderung(ds);                                              // V9.1.1 kalender-direkt-1.0
    };
  }
  /** V9.39.0 enduco-vorlagen-1.0: Vorlagen aus den gespeicherten Enduco-Workouts (gleiche Workouts nur einmal), mit lesbarem Aufbau; Einplanen wie bisher. */
  function bibBlatt(ds, sp, zurueck) {
    const W = V6(), basis = sp.replace("_drinnen", "");
    const E = (V65() ? V65().vorlagen(bibListe().filter((e) => e.sport === basis && isNum(e.dauer_s) && e.dauer_s >= 300)) : []).map((e) => Object.assign({}, e, { _q: `${e.titel} ${e.text || ""} ${V65().aufbau(e).zeilen.map((z) => z.text).join(" ")}`.toLowerCase() }));
    const html = `<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">Vorlagen aus Enduco</h2><p class="sub">${esc(tagText(ds))} · ${E.length} Vorlagen mit Aufbau</p></div>
      <input type="search" class="mp-suche" data-mpq placeholder="Titel oder Übung suchen" aria-label="Vorlagen durchsuchen">
      <ul class="mp-wahl" data-mpbl></ul>
      <p class="hint">Eingeplant wird nur in «Mein Plan»; das Workout in Enduco und Garmin bleibt unverändert. Ist es in Garmin nicht mehr da, lädt das Nacht-Update eine Kopie aus den gespeicherten Schritten hoch.</p>
      ${fuss("data-mpz")}`;
    const ov = V59().blatt("mp-neu", html);
    const liste = (q) => {
      const n = String(q || "").toLowerCase();
      const L = E.filter((e) => !n || e._q.includes(n)).slice(0, 60);
      ov.querySelector("[data-mpbl]").innerHTML = L.map((e) => `<li><button type="button" class="mp-zeile" data-mpw="${esc(e.wid)}"><span class="mp-vt"><b>${esc(e.titel)}</b><small>${esc(W.dauerText(e.dauer_s))}${e.anzahl > 1 ? ` · ${e.anzahl}× gespeichert` : ""}</small></span>${W.icon("weiter", 18)}</button></li>`).join("")
        || `<li class="mp-leer">Nichts gefunden.</li>`;
      ov.querySelectorAll("[data-mpw]").forEach((b) => (b.onclick = () => vorlageDetail(ds, sp, zurueck, E.find((x) => String(x.wid) === b.dataset.mpw))));
    };
    ov.querySelector("[data-mpq]").oninput = (ev) => liste(ev.target.value); liste("");
    ov.querySelector("[data-mpz]").onclick = () => stufenBlatt(ds, sp, zurueck);
  }
  /** Eine Vorlage: Aufbau (Dauer, Zone und Ziel je Schritt, Übungen, Hilfsmittel) und «Einplanen». */
  function vorlageDetail(ds, sp, zurueck, e) {
    if (!e) return;
    const W = V6(), basis = sp.replace("_drinnen", ""), sk = skalen();
    const A = V65().aufbau(e, { zone: (art, lo, hi) => V66().zoneVon(basis, art, lo, hi, sk) });
    const sum = [W.dauerText(e.dauer_s), A.meter ? `${A.meter} m` : null, e.pool_m ? `${e.pool_m}-m-Becken` : null].filter(Boolean).join(" · ");
    const html = `<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">${esc(e.titel)}</h2><p class="sub">${esc(spName(sp))} · ${esc(sum)}</p></div>
      <ul class="mp-aufbau">${A.zeilen.map((z) => `<li class="${z.wdh ? "w" : ""}${z.ebene ? " e1" : ""}${z.pause ? " p" : ""}">${esc(z.text)}</li>`).join("")}</ul>
      ${A.uebungen.length ? `<h3 class="abschnitt">Übungen</h3><p class="ek-text">${esc(A.uebungen.join(", "))}</p>` : ""}
      ${A.hilfsmittel.length ? `<p class="hint">Hilfsmittel: ${esc(A.hilfsmittel.join(", "))}</p>` : ""}
      ${e.geloescht ? `<p class="hint">Das Enduco-Workout ist in Garmin nicht mehr da. Beim Senden lädt das Nacht-Update eine Kopie aus diesen Schritten hoch.</p>` : ""}
      <p class="warn-t" data-mpfehler hidden></p>
      <div class="row"><button type="button" class="btn primary" data-mpok>Einplanen</button></div>
      ${fuss("data-mpz")}`;
    const ov = V59().blatt("mp-neu", html);
    ov.querySelector("[data-mpz]").onclick = () => bibBlatt(ds, sp, zurueck);
    ov.querySelector("[data-mpok]").onclick = async () => {
      const f = await aendern(montag(ds), { art: "hinzufuegen", date: ds, einheit: { quelle: "bibliothek", wid: +e.wid, sport: basis, titel: e.titel, dauer: Math.max(5, Math.round(e.dauer_s / 60)) } });
      if (f) { const p = ov.querySelector("[data-mpfehler]"); p.textContent = f; p.hidden = false; return; }
      nachAenderung(ds);                                              // V9.1.1 kalender-direkt-1.0
    };
  }

  /* ---------- Wochenaktionen ---------- */
  M.wocheAktionen = function (mo, zurueck) {
    if (!bereit()) return;
    const W = V6(), K = kontext(mo); if (!K) return;
    const ganzVorbei = add(mo, 6) < heute();
    const html = `<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">Woche bearbeiten</h2><p class="sub">KW ${V6().isoWoche(mo)} · ${esc(dkurz(mo))}–${esc(dkurz(add(mo, 6)))}</p></div>
      ${ganzVorbei ? `<p class="hint">Vergangene Wochen nur lesen.</p>` : `<ul class="mp-wahl">
        ${window.V92UI ? `<li><button type="button" class="mp-zeile" data-mpwunsch><span class="mp-vt"><b>Wünsche für diese Woche</b><small>Welche Sportart an welchem Tag, zum Beispiel nur am Donnerstag schwimmen.</small></span>${W.icon("weiter", 18)}</button></li>` : ""}
        ${window.V92UI ? `<li><button type="button" class="mp-zeile" data-mpwe><span class="mp-vt"><b>Woche einstellen</b><small>Zeiten, Sportarten und Sperren aller Tage in einem Blatt (${esc(window.V92 ? window.V92.VERSIONS.woche : "")}).</small></span>${W.icon("weiter", 18)}</button></li>` : ""}
        <li><button type="button" class="mp-zeile" data-mpwa="anpassen"><span class="mp-vt"><b>Anpassen</b><small>Der nächste zulässige Wochenplan, der trainingsrelevanteste zuerst; deine Zeiten und Sportarten je Tag, gesperrte Tage, eigene Einheiten und Streichungen bleiben.</small></span></button></li>
        <li><button type="button" class="mp-zeile" data-mpwa="neu"><span class="mp-vt"><b>Neu</b><small>Diese Woche ganz zurück: Sperren und deine Tageseinstellungen dieser Woche fallen weg, die Woche geht auf die Grundeinstellung und zeigt den besten Plan. ↶ stellt alles wieder her.</small></span></button></li>
        <li><button type="button" class="mp-zeile" data-mpwa="alles"><span class="mp-vt"><b>Alle folgenden Wochen neu verteilen</b><small>Diese und alle folgenden Wochen wieder nach dem Vorschlag; auch gesperrte Tage und Einheiten werden freigegeben. Deine eingestellten Zeiten bleiben.</small></span>${W.icon("weiter", 18)}</button></li>
        <li><button type="button" class="mp-zeile" data-mpwa="verwerfen" ${K.w.bearbeitet ? "" : "disabled"}><span class="mp-vt"><b>Änderungen verwerfen</b><small>Nur diese Woche: ab heute wieder der Vorschlag; gesperrte Tage bleiben.</small></span></button></li>
        <li><button type="button" class="mp-zeile" data-mpwa="leeren"><span class="mp-vt"><b>Woche leeren</b><small>Ab heute alle Tage frei, zum selbst Planen; gesperrte Tage bleiben.</small></span></button></li>
        <li><button type="button" class="mp-zeile" data-mpwgs ${wocheGarminTage(mo, K).length ? "" : "disabled"}><span class="mp-vt"><b>Woche an Garmin senden</b><small>Rad und Laufen ab morgen bis eine Woche voraus, mit dem nächsten Nacht-Update (${esc(V66().VERSIONS.garmin)}).</small></span></button></li></ul>
        <p class="mp-frage" data-mpfrage hidden></p>`}
      ${verteilHTML(mo, K)}
      <p class="hint">Verfügbarkeit je Tag im Tagesblatt (${esc(V66().VERSIONS.verfuegbarkeit)}). Enduco und Garmin bleiben unverändert.</p>
      <p class="warn-t" data-mpfehler hidden></p>
      ${fuss("data-x")}`;
    const ov = V59().blatt("mp-woche", html);
    if (zurueck) ov.querySelectorAll("[data-x]").forEach((b) => (b.onclick = zurueck));
    const wu = ov.querySelector("[data-mpwunsch]"); if (wu) wu.onclick = () => window.V92UI.wocheEinstellen(mo, { zurueck, ansicht: "sport" });      // wochenwunsch-1.0
    const we = ov.querySelector("[data-mpwe]"); if (we) we.onclick = () => window.V92UI.wocheEinstellen(mo, { zurueck });
    const wg = ov.querySelector("[data-mpwgs]");
    if (wg) wg.onclick = async () => {
      const T = wocheGarminTage(mo, K); let f = null;
      for (const d of T) { f = await garminAuftragSpeichern(d, "senden"); if (f) break; }
      const p = ov.querySelector("[data-mpfrage]");
      if (f) { const q = ov.querySelector("[data-mpfehler]"); q.textContent = f; q.hidden = false; }
      else if (p) { p.textContent = `${T.length} ${T.length === 1 ? "Tag wird" : "Tage werden"} mit dem nächsten Nacht-Update an Garmin gesendet.`; p.hidden = false; }
    };
    let offen = null;
    ov.querySelectorAll("[data-mpwa]").forEach((b) => (b.onclick = async () => {
      const art = b.dataset.mpwa, frage = ov.querySelector("[data-mpfrage]");
      const FRAGE = { leeren: "Alle künftigen Tage der Woche leeren?", verwerfen: "Alle Änderungen dieser Woche ab heute verwerfen?", anpassen: "Den nächsten zulässigen Wochenplan zeigen?",
        neu: "Diese Woche ganz zurücksetzen? Sperren und deine Tageseinstellungen dieser Woche fallen weg (↶ stellt alles wieder her).",
        alles: "Alle folgenden Wochen neu verteilen? Diese und alle folgenden Wochen, auch gesperrte Tage und gesperrte Einheiten fallen weg." };
      if (offen !== art) { offen = art; frage.innerHTML = `${FRAGE[art]} <button type="button" class="btn primary" data-mpja>Ja</button>`; frage.hidden = false;
        frage.querySelector("[data-mpja]").onclick = async () => { const f = art === "neu" ? await M.neuWoche(mo) : art === "alles" ? await neuAlle(mo, true) : await aendern(mo, art === "anpassen" ? { art: "umplanen", weiter: true } : { art }); if (f) { const p = ov.querySelector("[data-mpfehler]"); p.textContent = f; p.hidden = false; } else { if (zurueck) zurueck(); else V59().schliessen(); if (art === "anpassen" && !M.imEntwurf()) M.frageWennNoetig(mo); } }; return; }
    }));
  };

  /** V7.2: was die Verfügbarkeit in dieser Woche bewirkt hat (automatisch verteilt oder zuletzt angepasst/neu berechnet). */
  function verteilHTML(mo, K, offen) {
    const E = P().planEintrag ? P().planEintrag(mo) : null;
    const L = E && E.ganz ? (E.verteilung && E.verteilung.meldungen) || [] : K.w.verteilung ? V66().verteilText(K.w.verteilung) : [];
    if (!L.length) return E && E.ganz && E.verteilung && (E.verteilung.art === "anpassen" || E.verteilung.art === "umplanen")
      ? `<p class="hint kw-vt">Zuletzt angepasst: Es musste nichts verschoben werden, alle Einheiten passen schon zu deiner Verfügbarkeit. Für eine ganz neue Verteilung: «Neu berechnen» oder «Alles neu verteilen».</p>` : "";
    const titel = E && E.ganz ? (E.verteilung && E.verteilung.art === "neu" ? "Zuletzt neu berechnet" : E.verteilung && E.verteilung.art === "umplanen" ? "Zuletzt neu geplant" : "Zuletzt angepasst") : "Nach deiner Verfügbarkeit verteilt";
    return `<details class="kw-vt"${offen ? " open" : ""}><summary class="hint">${esc(titel)}: ${L.length} ${L.length === 1 ? "Meldung" : "Meldungen"}</summary><ul class="mo-ablauf">${L.slice(0, 12).map((x) => `<li>${esc(x)}</li>`).join("")}</ul></details>`;
  }
  /**
   * V9.99.121 gestrichen-sicht-1.0 (Prüfung 21.12.2026, 2.2): was die Seite in dieser Woche streicht (Schlüssel-, lange, Test- und Krafteinheiten) steht als Zeile auf der
   * Startseite und im Wochenkopf; Antippen öffnet das Blatt mit Grund je Einheit und den Meldungen. Ist die gespeicherte Woche nach älteren Regeln gerechnet und fehlt etwas,
   * bietet das Blatt «Neu verteilen» an (↶ nimmt es zurück) – die Seite rechnet nie still neu.
   */
  function gestrichenVon(mo, K) {
    try {
      if (!K || !K.w || mo < montag(heute())) return { liste: [], alt: false };
      const E = P().planEintrag ? P().planEintrag(mo) : null;
      return V66().gestrichen(K.w, E, ((K.w0roh || K.w0 || K.w || {}).kraft) || null);
    } catch (e) { console.error(e); return { liste: [], alt: false }; }
  }
  M.gestrichenZeile = function (mo, K) {
    const g = gestrichenVon(mo, K); if (!g.liste.length) return "";
    const W = V6(), t = V66().gestrichenText(g, wt);
    return `<button type="button" class="kw-gestr" data-kwgestr="${esc(mo)}" aria-label="${esc(t)}. Antippen: Gründe und Meldungen">${W.icon("ausnahme", 16)}<span>${esc(t)}</span>${W.icon("weiter", 16)}</button>`;
  };
  M.gestrichenBinden = function (box, mo) {
    if (!box) return;
    box.querySelectorAll("[data-kwgestr]").forEach((b) => (b.onclick = () => M.gestrichenBlatt(b.dataset.kwgestr || mo, null)));
  };
  M.gestrichenBlatt = function (mo, zurueck) {
    if (!bereit()) return;
    const W = V6(), K = kontext(mo); if (!K) return;
    const g = gestrichenVon(mo, K);
    const wt = (d) => (d ? `${tagText(d)}` : "");
    const li = g.liste.map((x) => `<li><b>${esc(x.titel)}</b>${x.date ? ` · ${esc(wt(x.date))}` : ""}${isNum(x.dauer) && x.dauer > 0 ? ` · ${esc(V6().dauerText(x.dauer * 60))}` : ""}<br><small>${esc(x.grund || (x.art === "kraft" ? "in dieser Woche kein möglicher Tag" : "kein Platz in dieser Woche"))}</small></li>`).join("");
    const html = `<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">Entfällt diese Woche</h2><p class="sub">KW ${V6().isoWoche(mo)} · ${esc(dkurz(mo))}–${esc(dkurz(add(mo, 6)))}</p></div>
      ${g.liste.length ? `<ul class="mo-ablauf kw-gestr-liste">${li}</ul>` : `<p class="hint">In dieser Woche entfällt nichts Wichtiges.</p>`}
      ${g.alt ? `<p class="hint">Diese Woche wurde nach älteren Plan-Regeln gerechnet. «Neu verteilen» rechnet sie mit den heutigen Regeln; deine Sperren, eigenen Einheiten und Streichungen bleiben, und ↶ nimmt es zurück.</p>
        <button type="button" class="btn primary" data-gneu>Neu verteilen</button><p class="warn-t" data-gfehler hidden></p>` : ""}
      ${verteilHTML(mo, K, true)}
      ${fuss("data-x")}`;
    const ov = V59().blatt("mp-gestrichen", html);
    ov.querySelectorAll("[data-x]").forEach((b) => (b.onclick = () => { V59().schliessen(); if (zurueck) zurueck(); }));
    const n = ov.querySelector("[data-gneu]");
    if (n) n.onclick = async () => {
      n.disabled = true;
      const f = await M.aendern(mo, { art: "umplanen" });
      if (f) { n.disabled = false; const q = ov.querySelector("[data-gfehler]"); if (q) { q.textContent = f; q.hidden = false; } return; }
      V59().schliessen(); neuZeichnen();
    };
  };
  /** Tage einer Woche, die sich senden lassen (morgen bis eine Woche voraus, mit sendbaren Einheiten oder schon gesendeten). */
  function wocheGarminTage(mo, K) {
    return K.w.tage.filter((t) => garminFenster(t.date) && !(t.date === add(heute(), 1) && nachtGelaufen()) && (!t.rennen && t.einheiten.some((e) => !V66().garminGrund(e))
      || gesendet().some((g) => g && g.date === t.date && !g.entfernt))).map((t) => t.date);
  }

  /* ---------- Kalender: Wochenansicht (kalender-2.0) ---------- */
  function istWoche(mo) { const bis = add(mo, 6); return (C.D.activities || []).filter((a) => a && a.date >= mo && a.date <= bis); }
  M.istWoche = (mo) => (bereit() ? istWoche(mo) : []);                                  // V7.8 kalender-4.0 (js/v78-ui.js)
  function wochenKopf(mo, K) {
    const art = M.wochenart(mo), alle = istWoche(mo), ist = alle.filter((a) => V6().zaehltStunden(a));
    // touren-zaehlen-1.0 (V9.99.145): Stunden = Schwimmen, Rad, Laufen und Touren (Skitour, Langlauf, Wandern), geplant wie gemacht; TL absolviert wie Fitness und Ermüdung, mit Krafttraining (kraft-last-1.0).
    // V8.0: Bewegungszeit wie die Wochenauswertung darunter, die Plan-Übersicht und der Planvergleich (zeit-1.1; bis V7.10 hier die Timer-Zeit)
    const istMin = ist.reduce((s, a) => s + (isNum(a.mv) ? a.mv : a.dur || a.dauer_s || 0) / 60, 0), istTl = alle.filter((a) => !window.FK || !window.FK.zaehlt || window.FK.zaehlt(a)).reduce((s, a) => s + (isNum(a.tss) ? a.tss : 0), 0);
    let planMin = 0, planTl = 0, tlOffen = false; const BZ = bezug(K);
    for (const t of K.w.tage) for (const e of t.einheiten) if (["rad", "lauf", "schwimm"].includes(e.sport) || e.art === "draussen") { planMin += e.dauer; const S = V66().schaetzung(e, BZ); if (isNum(S.tl)) planTl += S.tl; else tlOffen = true; }
    return { art, istMin, istTl, planMin, planTl: Math.round(planTl), tlOffen };
  }
  M.zwiftTauglich = zwiftTauglich; M.zwiftAbschnitt = zwiftAbschnitt; M.zwiftBinden = zwiftBinden;      // zwift-export-2.0: auch im Export-Blatt der Einheit-Seite (js/v73-ui.js)
  M.wochenKopf = (mo, K) => (bereit() ? wochenKopf(mo, K) : null);                                       // V7.8 kalender-4.0
  M.wochenart = function (mo) {
    try { const S = AN().saison(heute(), V6().rennenPrio(C.races ? C.races() : [])); if (!S) return null; const W75 = window.V75UI && window.V75UI.wochenMitLager ? window.V75UI.wochenMitLager(S.alle || S.wochen) : (S.alle || S.wochen); return V66().wochenart(W75).get(mo) || null; }
    catch (e) { return null; }
  };
  /** V7 kalender-3.0 (Vorlage enduco): Woche = Tagesleiste, Wochenauswertung (Mein Plan gegenüber absolviert, je Sportart, Zeit in Zonen,
      Trainingslast) und die Tage als Liste mit erledigten Garmin-Aktivitäten und den Einheiten von Mein Plan. Enduco erscheint hier nicht
      (es bleibt gespeichert und zählt unter Analyse → Planvergleich). */
  M.wocheHTML = function (mo, opt) {
    if (!bereit()) return "";
    const K = kontext(mo); if (!K) return `<p class="warn-t">Plan dieser Woche nicht berechenbar.</p>`;
    const W = V6(), X = window.V7, h = heute(), ist = istWoche(mo);
    const gilt = !window.V7UI || window.V7UI.planGilt(mo);          // frühere Wochen ohne gespeicherten Plan: nur Absolviertes
    if (!gilt) K.w = Object.assign({}, K.w, { tage: K.w.tage.map((t) => Object.assign({}, t, { einheiten: [], gesperrt: false })) });
    const k = wochenKopf(mo, K);
    const MP = []; for (const t of K.w.tage) if (!t.rennen) for (const e of t.einheiten) MP.push({ date: t.date, sport: e.sport, dur_s: e.dauer * 60, tour: e.art === "draussen" && e.sport !== "lauf" });
    const tageZ = X ? X.wocheTage(ist, MP, mo, h) : [];
    const leiste = tageZ.map((t) => `<button type="button" class="wl-tag${t.heute ? " heute" : ""}" data-kwtag="${t.iso}" aria-label="${esc(tagText(t.iso))}: Tagesblatt öffnen">
        <span class="wl-wt">${t.wt}</span><span class="wl-d">${+t.iso.slice(8)}</span>
        <span class="wl-sp">${t.zeichen.slice(0, 3).map((z) => `<i class="${z.art}" style="--sp:${spFarbe(z.sport)}">${W.sportIcon(z.sport, 14)}</i>`).join("")}${t.zeichen.length > 3 ? `<small>+${t.zeichen.length - 3}</small>` : ""}</span></button>`).join("");
    // Wochenauswertung
    const SP3 = W.SP3, sek = (x) => W.stundenSek(x);   // V9.30.0: eine Zählweise (V6.stundenSek)
    const planSp = { schwimm: 0, rad: 0, lauf: 0, ski: 0 }, istSp = { schwimm: 0, rad: 0, lauf: 0, ski: 0 };      // touren-zaehlen-1.0: «ski» = Touren (Skitour, Langlauf, Wandern)
    for (const p of MP) if (p.tour) planSp.ski += p.dur_s; else if (SP3.includes(p.sport)) planSp[p.sport] += p.dur_s;
    for (const a of ist) if (SP3.includes(a.sport)) istSp[a.sport] += sek(a); else if (W.zaehltStunden(a)) istSp.ski += sek(a);
    const SP4 = SP3.concat(planSp.ski || istSp.ski ? ["ski"] : []);
    const planS = SP4.reduce((s2, x) => s2 + planSp[x], 0), istS = SP4.reduce((s2, x) => s2 + istSp[x], 0), maxS = Math.max(planS, istS, 1);
    // V7.6.1 (Silas' Wunsch vom 17.11.2026): Krafttraining als eigene Zeile – geplant aus Mein Plan, erledigt = Garmin-Krafttraining (V6.sportVon)
    const kraftIst = ist.filter((a) => (W.sportVon ? W.sportVon(a) : a.sport) === "kraft");
    const kraftZ = { plan: MP.filter((p) => p.sport === "kraft").length, ist: kraftIst.length, s: kraftIst.reduce((s2, a) => s2 + sek(a), 0) };
    const z5 = [0, 0, 0, 0, 0]; let zOhne = 0;
    for (const a of ist) {
      if (a.sport !== "rad" && a.sport !== "lauf") continue;
      const g = X && window.FK ? X.pulsGrenzen(window.FK.activeProfile(C.D.zonen, a.date), a.sport) : null, z = g && Array.isArray(a.hh) ? X.histZonen(a.hh, g) : null;
      if (z) z.forEach((v, i) => (z5[i] += v)); else zOhne += sek(a);
    }
    const z3 = X ? X.drei(z5) : [0, 0, 0], p3 = X ? X.prozent(z3) : null;
    const stapel = (obj, max, rand) => `<span class="kw-stapel${rand ? " rand" : ""}" style="width:${Math.max(2, (100 * SP4.reduce((s2, x) => s2 + obj[x], 0)) / max).toFixed(1)}%">${SP4.map((x) => (obj[x] > 0 ? `<i style="flex:${obj[x]};--sp:${spFarbe(x)}"></i>` : "")).join("")}</span>`;
    const tl = `${k.planTl || "–"} / ${Math.round(k.istTl) || "–"}`;
    const ausw = `<div class="card kw-ausw">
        <div class="kw-ausw-k"><div>${k.art ? `<span class="pl-tag${k.art.art === "erholung" ? " erh" : ""}">${esc(k.art.text)}</span>` : ""}<b>${esc(K.w.phase || "Woche")}</b>${K.w.bearbeitet ? `<small> · bearbeitet</small>` : ""}</div>
          <button type="button" class="btn rp-ib" data-kwakt aria-label="Woche bearbeiten">${W.icon("mehr", 20)}</button></div>
        ${window.V74UI && window.V74UI.erholungZeile ? window.V74UI.erholungZeile(mo, K) : ""}
        ${gilt ? "" : `<p class="hint">Für diese Woche war kein eigener Plan gespeichert – gezeigt wird, was du absolviert hast.</p>`}
        <div class="v7-k-zahlen"><div><b>${gilt ? hm(planS / 60) : "–"}</b><span>Mein Plan</span></div><div><b>${hm(istS / 60)}</b><span>absolviert</span></div><div><b>${esc(tl)}</b><span>TL ${k.tlOffen ? "mind. " : "≈ "}Plan / Ist</span></div></div>
        <div class="kw-st"><span>geplant</span>${stapel(planSp, maxS, true)}</div>
        <div class="kw-st"><span>absolviert</span>${stapel(istSp, maxS, false)}</div>
        <p class="kw-leg">${SP4.map((x) => `<i style="background:${spFarbe(x)}"></i>${x === "schwimm" ? "Schwimmen" : x === "rad" ? "Rad" : x === "ski" ? "Touren" : "Laufen"} ${hm(istSp[x] / 60)}<small>/${hm(planSp[x] / 60)}</small>`).join(" ")}</p>
        ${kraftZ.plan || kraftZ.ist ? `<p class="kw-leg kw-kraft">${W.icon("kraft", 14)}Krafttraining ${kraftZ.ist}${gilt ? `<small>/${kraftZ.plan}</small>` : ""}${kraftZ.s ? ` · ${esc(W.dauerText(kraftZ.s))}` : ""} <small>– Zusatz, nicht in Stunden, TL und Form</small></p>` : ""}
        ${p3 ? `<div class="kw-st"><span>Zonen</span><span class="v7-stapel">${z5.map((v, i) => (v > 0 ? `<i style="flex:${v};background:var(--zc-z${i + 1})"></i>` : "")).join("")}</span></div>
          <p class="kw-leg">Rad und Laufen nach Puls: ${p3[0]} % unter LT1 · ${p3[1]} % LT1–LT2 · ${p3[2]} % über LT2${zOhne > 0 ? ` · ${esc(W.dauerText(zOhne))} ohne Puls` : ""}</p>` : ""}
      </div>`;
    const tests = (C.tests ? C.tests() : []).filter((t) => t && t.date >= mo && t.date <= add(mo, 6));
    const NAME = { stufentest: "Stufentest", check: "Laktat-Kurzcheck", css: "CSS-Test" };
    const vfZeile = (d) => { if (d < h || !K.verf) return ""; const v = K.verf(d); return v ? `<p class="kw-vf">verfügbar: ${esc(V66().vfText(v))}</p>` : ""; };
    const tage = K.w.tage.map((t) => {
      const ia = ist.filter((a) => a.date === t.date), tt = tests.filter((x) => x.date === t.date);
      const done = ia.map((a) => `<button type="button" class="kw-akt" data-ex="${esc(a.id)}" aria-label="${esc(a.name || "Aktivität")} analysieren"><span class="mo-sp voll" style="--sp:${spFarbe(a.sport)}">${W.sportIcon(a.sport, 15)}</span>
          <span class="mo-et"><b>${esc(a.name || "Aktivität")}</b><small>${esc(W.dauerText(sek(a)))}${isNum(a.km) && a.km > 0 ? ` · ${komma(Math.round(a.km * 10) / 10)} km` : ""}${isNum(a.tss) && a.tss > 0 ? ` · TL ${Math.round(a.tss)}` : ""}</small></span><span class="kw-ok">${W.icon("check", 14)}</span></button>`).join("");
      // V9.1 zusammen-1.0 (erledigt, V7.6: Garmin-Krafttraining = kraft): eine Aktivität derselben Sportart am selben Tag ersetzt die geplante Einheit (die Aktivität steht oben mit Haken)
      const Z = window.V91 ? window.V91.zuordnen(t.einheiten, ia, { sportVon: V6().sportVon }) : null;
      const meins = t.rennen ? `<p class="mp-leer">${W.icon("flagge", 15)} ${esc(t.rennen.name)}</p>` : (Z ? Z.offen : t.einheiten).map((e) => karte(e, K, t.date)).join("");
      const tx = tt.map((x) => `<p class="kw-test"><i class="c-test"></i>${esc(NAME[x.kind] || x.kind)}${x.done ? " ✓" : x.status === "vorschlag" ? " (Vorschlag)" : ""}</p>`).join("");
      return `<li class="kw-tag${t.date === h ? " heute" : ""}${t.gesperrt ? " gesperrt" : ""}${t.date < h ? " vorbei" : ""}">
        <button type="button" class="kw-tk" data-kwtag="${t.date}" aria-label="${esc(tagText(t.date))}${t.gesperrt ? ", gesperrt" : ""}: Tagesblatt öffnen"><b>${wt(t.date)}</b><small>${esc(dkurz(t.date))}</small>${t.gesperrt ? W.icon("schloss", 13) : ""}</button>
        <div class="kw-inh">${window.V74UI && gilt ? window.V74UI.kurz(t) : ""}${done}${meins}${tx}${!done && !meins && !tx ? `<p class="mp-leer">${t.gesperrt ? "gesperrt" : esc(t.notiz || "frei")}</p>` : ""}${vfZeile(t.date)}</div></li>`;
    }).join("");
    const gestr = gilt && mo >= montag(h) ? M.gestrichenZeile(mo, K) : "";                    // V9.99.121 gestrichen-sicht-1.0
    if (opt && opt.nurAuswertung) return `${ausw}${gestr}${gilt && mo >= montag(h) ? verteilHTML(mo, K) : ""}`;      // V7.9 zyklus-1.0: Auswertung unter den vier Karten
    return `<div class="wl kw-leiste" role="group" aria-label="Tage der Woche">${leiste}</div>${ausw}${gestr}${gilt && mo >= montag(h) ? verteilHTML(mo, K) : ""}
      <ol class="kw-tage">${tage}</ol>
      <p class="hint">Mein Plan = Wochenvorschlag mit deinen Änderungen (${esc(V66().VERSIONS.eigenplan)}); Tag antippen für Training hinzufügen, sperren oder ändern. Absolviert = Bewegungszeit laut Garmin, TL ≈ aus deinem Zonenprofil (${esc(window.V7 ? window.V7.VERSIONS.kalender : "")}).</p>`;
  };
  M.wocheBinden = function (box, mo, neu) {
    M.gestrichenBinden(box, mo);                                                          // V9.99.121 gestrichen-sicht-1.0
    box.querySelectorAll("[data-kwtag]").forEach((b) => (b.onclick = () => window.APP && window.APP.tagBlatt && window.APP.tagBlatt(b.dataset.kwtag)));
    box.querySelectorAll("[data-mpe]").forEach((b) => { const ds = b.closest(".kw-tag").querySelector("[data-kwtag]").dataset.kwtag; b.onclick = () => M.einheit(ds, b.dataset.mpe, { zurueck: () => { V59().schliessen(); if (neu) neu(); } }); });
    const a = box.querySelector("[data-kwakt]"); if (a) a.onclick = () => M.wocheAktionen(mo, null);
    if (window.V74UI && window.V74UI.erholungBinden) window.V74UI.erholungBinden(box);                    // erholung-zurueck-1.0, zu-viel-1.0
  };

  /* ---------- Plan: Wochenblatt (wochenblatt-1.0) ---------- */
  M.wochenblatt = function (mo) {
    if (!bereit()) return;
    const K = kontext(mo); if (!K) return;
    const W = V6(), k = wochenKopf(mo, K);
    const schl = []; for (const t of K.w.tage) for (const e of t.einheiten) if (e.schluessel || e.art === "test") schl.push(`${wt(t.date)} ${esc(e.titel)}`);
    const sp = { schwimm: 0, rad: 0, lauf: 0 }; for (const t of K.w.tage) for (const e of t.einheiten) if (sp[e.sport] != null) sp[e.sport] += e.dauer;
    const html = `<h2 id="v59-ov-h" tabindex="-1">KW ${W.isoWoche(mo)} · ${esc(dkurz(mo))}–${esc(dkurz(add(mo, 6)))}</h2>
      <p class="sub">${esc(K.w.phase || "")}${k.art ? " · " + esc(k.art.text) : ""} · Modell «${esc(K.w.modellName || "")}»${K.w.bearbeitet ? " · bearbeitet" : ""}</p>
      <div class="kv ek-kv"><div><b>${hm(k.planMin)}</b><span>Mein Plan</span></div><div><b>${hm(k.istMin)}</b><span>absolviert</span></div>
        <div><b>${k.planTl ? (k.tlOffen ? "mind. " : "") + k.planTl : "–"}</b><span>TL ≈ geplant</span></div><div><b>${Math.round(k.istTl) || "–"}</b><span>TL absolviert</span></div></div>
      <p class="mp-sp">Schwimmen ${hm(sp.schwimm)} · Rad ${hm(sp.rad)} · Laufen ${hm(sp.lauf)}</p>
      ${schl.length ? `<h3 class="abschnitt">Schlüsseleinheiten und Tests</h3><ul class="mo-ablauf">${schl.map((x) => `<li>${x}</li>`).join("")}</ul>` : ""}
      <p class="hint">Wochenart aus der Saisonplanung (3:1-Rhythmus, ${esc(V66().VERSIONS.wochenblatt)}); TL ≈ aus deinem Zonenprofil (${esc(V66().VERSIONS.tl)}), absolviert = Trainingslast laut Garmin.</p>
      ${fuss("data-x", `<button type="button" class="btn primary gross" data-mpkal>${W.icon("kalender", 18)} Im Kalender öffnen</button>`)}`;
    const ov = V59().blatt("mp-wochenblatt", html);
    ov.querySelector("[data-mpkal]").onclick = () => { V59().schliessen(); if (window.APP && window.APP.kalenderListe) window.APP.kalenderListe(mo); else if (window.APP && window.APP.kalenderWoche) window.APP.kalenderWoche(mo); };   // V7.9: Tage in der Liste
  };
})();
