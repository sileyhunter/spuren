/* Ironman Notebook V7.5 – Etappe 3 · Oberfläche «Planeinstellungen», Vorbild: die Planeinstellungen von enduco (Blätter nacheinander, Aufbau,
   Antipp-Verhalten; Texte, Symbole und Grafiken eigen). Rechenlogik in js/v75.js (planeinstellungen-1.0, basis-1.1, steigerung-1.0, indoor-phase-1.0, V7.6 kraft-plan-1.0 mit js/v76.js),
   Schwimm-Einheit in js/schwimmen.js (schwimmeinheit-1.2).
   V7.5.1: ein Blatt als Folge Laufen → Rad → Schwimmen → Trainingsumfang → «Fertig ✓» (unten «‹», auf dem letzten «Fertig ✓»), geöffnet über
   Plan → Plan verwalten (zuoberst), das Profil und die Wochenstunden (dort direkt beim Trainingsumfang). Je Sportart die Basis-Fitness (basis-1.1: Fitness
   der Sportart am Montag im Ring, antippen = eigener Wert mit Regler, «Zurück auf berechnet», Datum der Änderung); Rad und Laufen: Indoor-Phase; Schwimmen:
   Equipment, Standard-Bahnlänge, Anfänger-Modus (Schalter), Stile. Trainingsumfang: Start des Plans (Basis-Fitness oder «jetzt» mit 20/50/30), ein Regler
   für alle drei Sportarten mit Wort und Farbe je Bereich, Kurve bis zum Hauptrennen mit dem Bereich 50–150 %, live beim Ziehen.
   Gespeichert über «Direkt speichern» (Eingabe planeinstellung → plan_einstellungen): jede Auswahl beim Übernehmen, Start und Steigerung mit «Fertig ✓».
   Start, eigene Basis-Fitness und Steigerung gelten ab der nächsten Woche; die laufende Woche bleibt, wie sie ist.
   V7.6 (kraft-plan-1.0, js/v76.js): Seite «Krafttraining» zwischen Schwimmen und Trainingsumfang – fester Termin (Wochentag, Uhrzeit, Dauer, Notiz für die
   Übungen) ab der nächsten Woche, Ausnahmen kommender Wochen zurück zur Regel; auch aus dem Tagesblatt (V75UI.flow({ seite: "kraft" })).
   V7.6.1 (kraft-plan-1.1, verfuegbarkeit-1.1, Silas' Wünsche vom 17.11.2026, Vorbild «Allgemeine Planeinstellungen» von enduco): erste Seite «Allgemein» mit
   Trainingsverfügbarkeit (alle Wochentage, V66UI.verfuegbarkeitWoche), Tagen für lange Einheiten (pe-lang, ab der nächsten Woche) und dem Testkalender;
   Krafttraining mit Tag automatisch (mögliche Tage) oder fest.
   Danach rechnen Plan, Kalender und Heute neu (Ereignis «meinplan»), offene Garmin-Aufträge dieser und der nächsten Woche werden nachgeführt.
   Nichts davon geht an Enduco. */
(function () {
  "use strict";
  const M = (window.V75UI = window.V75UI || {});
  const V75 = () => window.V75, V64 = () => window.V64, V6 = () => window.V6, V59 = () => window.V59, UI = () => window.V5UI, SW = () => window.SW, V76 = () => window.V76;
  const P = () => window.V64UI, U66 = () => window.V66UI;
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ic = (n, s) => (V6() ? V6().icon(n, s || 20) : "");
  const komma = (x, d) => String(Math.round(x * Math.pow(10, d == null ? 1 : d)) / Math.pow(10, d == null ? 1 : d)).replace(".", ",");
  const hm = (h) => window.ZEIT.std(h);   // V9.79.0 zeitformat-2.0 (wie enduco: «1 h 18 min»)
  const SPORT_NAME = { schwimm: "Schwimmen", rad: "Rad", lauf: "Laufen" };
  const IM_SPORT = { schwimm: "im Schwimmen", rad: "auf dem Rad", lauf: "im Laufen" };
  const HM_NAME = { brett: "Brett (Kickboard)", pullbuoy: "Pullbuoy", flossen: "Flossen", paddles: "Paddles" };
  const HM_SATZ = { brett: "Kraulbeine und Übungen mit Brett", pullbuoy: "Pull-Serie in langen Einheiten", flossen: "Übungen mit Flossen; ohne Brett die Beine in Seitlage",
    paddles: "freiwillig im Pull" };
  let C = null;
  const bereit = () => { C = UI() && UI().C; return !!(C && V75() && V64() && V6() && V59() && window.AN); };
  const heute = () => C.iso(C.today);
  const tagKurz = (iso) => { const [, m, d] = iso.split("-"); return `${+d}.${+m}.`; };
  const tagLang = (iso) => { const [y, m, d] = iso.split("-"); return `${+d}.${+m}.${y}`; };
  /** V9.99.63: Datum für die Zeilen der Blätter, «13. Dez. 2026». */
  const datumKurz = (iso) => { if (!iso) return "wählen"; const [y, m, d] = iso.split("-"); return `${+d}. ${["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sept.", "Okt.", "Nov.", "Dez."][+m - 1]} ${y}`; };
  const wtVon = (iso) => ((new Date(iso + "T12:00:00Z").getUTCDay() + 6) % 7) + 1;

  /* ---------- Daten ---------- */
  /** Einstellungen aus den Daten, darüber die noch nicht eingespielten Eingaben dieses Geräts (V75.einstellungen; opt.bis wie dort). */
  M.einstellungen = function (opt) {
    C = C || (UI() && UI().C);
    if (!C || !V75()) return null;
    const I = UI() && UI().Inbox && UI().Inbox.data;
    const roh = (I && I.planeinstellung) || [];
    return V75().einstellungen(C.D.plan_einstellungen || [], entwurfSichtbar() ? roh.concat(Object.values(pend())) : roh, opt);
  };
  /** Für SW.einheit (schwimmeinheit-1.2): vorhandene Hilfsmittel, Stile, Anfänger-Modus. */
  M.schwimmOpt = function () {
    const E = M.einstellungen();
    return E ? { hilfsmittel: E.schwimm.hilfsmittel.slice(), stile: E.schwimm.stile.slice(), anfaenger: E.schwimm.anfaenger === true } : {};
  };
  /** Standard-Bahnlänge aus den Einstellungen (null = nicht gesetzt). */
  /** V9.99.17 lager-wochenart-1.0 (seit V9.99.28 auch nach einer Krankheit, V75.krankWochen): Wochen der Saison so, wie die Planung sie rechnet (V75.lagerWochen): Lagerwoche ohne Erholung, die Woche danach Erholung.
   *  Für die Beschriftung «Belastung 1–3 / Erholung» in Phasenliste, Kalender und Wochenblatt – sonst steht dort «Belastung 1», während der Plan eine Erholungswoche rechnet. */
  M.wochenMitLager = function (wochen) {
    try {
      const E = M.einstellungen(); let W = wochen, ausser = null;
      if (E && E.lager) { const LW = V75().lagerWochen(wochen, E.lager); W = LW.wochen; ausser = new Set([...LW.info].filter(([, I]) => I && (I.art === "lager" || I.art === "nach")).map(([mo]) => mo)); }
      const P = E && V75().krankPlan && V75().krankWochen ? V75().krankPlan(E, heute()) : null;                       // V9.99.28 krank-zyklus-1.0: Rückkehrwochen als Erholung, entfallene Erholungswoche nicht mehr
      return mitPlan(P ? V75().krankWochen(W, P, ausser) : W);
    } catch (e) { return wochen; }
  };
  /** V9.99.147 wochenart-plan-1.0: die laufende und die nächste Woche heissen so, wie der Plan sie rechnet – entfällt eine Erholungswoche (erholung-ist-1.0) oder kommt eine dazu (zu-viel-1.0), stand im Kalender sonst
   *  «Belastung 1» über einer Erholungswoche. Gerechnet einmal je Stand (Tag, Aktivitäten, gespeicherte Wochen, Einstellungen). */
  let MP = { k: "", m: null }, imMP = false;
  function mitPlan(W) {
    const PU = window.V64UI; if (imMP || !PU || !PU.kontextFuer || !C || !window.V64) return W;
    const mo = window.V64.montag(heute()), mos = [mo, window.V64.addDays(mo, 7)], A = C.D.activities || [], ge = (m) => { const e = PU.planEintrag ? PU.planEintrag(m) : null; return e ? e.geaendert || "x" : ""; };
    const k = [mo, A.length, A.reduce((n, a) => n + (a && a.date >= window.V64.addDays(mo, -7) && a.tss ? a.tss : 0), 0), mos.map(ge).join(), JSON.stringify(M.einstellungen() || 0).length, JSON.stringify(C.races ? C.races() : []).length].join("|");
    if (MP.k !== k) { imMP = true; try { const m = new Map(); for (const d of mos) { const K = PU.kontextFuer(d); if (K && K.w) m.set(d, !!K.w.erholung && !K.w.erholung_ab); } MP = { k, m }; } catch (e) { console.error(e); MP = { k, m: null }; } finally { imMP = false; } }
    return MP.m ? W.map((w) => (w && MP.m.has(w.woche) && MP.m.get(w.woche) !== !!w.erholung && !/taper/i.test(w.phase || "") ? Object.assign({}, w, { erholung: MP.m.get(w.woche) }) : w)) : W;
  }
  M.pool = function () { const E = M.einstellungen(); return E && E.schwimm.pool ? E.schwimm.pool : null; };
  M.indoorAm = (sport, datum) => { const E = M.einstellungen(); return !!(E && V75().indoorAm(E, sport, datum)); };
  /** Wert für das Feld drinnen (einheit-felder-1.1): nur ausdrücklich, wenn er von der Indoor-Phase abweicht. */
  M.drinnenFeld = (sport, datum, drinnen) => { const E = M.einstellungen(); return E ? V75().drinnenFeld(E, sport, datum, drinnen) : (drinnen ? true : null); };
  let BD = { k: "", m: new Map() };
  /** Grundlagen der Basis am Montag mo (V75.basisDaten: Fitness bis zum Sonntag davor, Last pro Stunde der 8 Wochen), einmal je Datenstand.
   *  Die Seite hat a.tss schon nach config.load_model gesetzt. */
  M.basisDaten = function (mo) {
    C = C || (UI() && UI().C); if (!C || !V75() || !mo) return null;
    const k = `${(C.D.activities || []).length}|${C.D.updated || ""}|${(C.D.config && C.D.config.load_model) || ""}`;
    if (BD.k !== k) BD = { k, m: new Map() };
    if (!BD.m.has(mo)) { let d = null; try { d = V75().basisDaten(C.D.activities, mo, null, { datenBis: V75().datenBis ? V75().datenBis(C.D) : null }); } catch (e) { console.error(e); } BD.m.set(mo, d); }
    return BD.m.get(mo);
  };
  /** Stand der laufenden Woche aus der Woche nach Modell: Saison, Vorgaben («jetzt», Spitze), Basis und Rampe. */
  function kontext() { try { return P() && P().kontextFuer ? P().kontextFuer(V64().montag(heute())) : null; } catch (e) { console.error(e); return null; } }
  /** Basis, wie sie ab der nächsten Woche gilt: Einstellungen von jetzt, Fitness vom Montag dieser Woche. sel = { start, steigerung, basis } (Vorschau). */
  function basisAb(K, sel) {
    const mo = V64().montag(heute()), ab = V64().addDays(mo, 7), E = M.einstellungen({ startBis: ab, montag: ab });
    if (sel) { if (sel.start) E.start = sel.start; if (isNum(sel.steigerung)) E.steigerung = sel.steigerung; if (sel.basis) Object.assign(E.basis, sel.basis); }
    const D = M.basisDaten(mo);
    return { E, ab, mo, D, ba: K && K.vg ? V75().basis(K.vg, E, V75().aufteilungFuer(E.sportart), D) : null };   // V8.4.1 sportart-1.0
  }
  /** Plan bis zum Hauptrennen, wie er gilt: die laufende Woche mit ihrem Start, ab der nächsten Woche mit den Einstellungen von jetzt (Start, eigene
   *  Basis-Fitness, Steigerung); sel wie bei basisAb. → { R (laufende Woche + neue Rampe), Rneu (nur neue Rampe), lo, hi, S, spitze, jetzt, ba0, ba, E, ab } */
  M.plan = function (sel) {
    if (!bereit()) return null;
    const K = kontext(); if (!K || !K.S || !K.vg || !K.basis75) return null;
    const { E, ab, ba } = basisAb(K, sel); if (!ba) return null;
    const A = V75().aufteilungFuer(E.sportart), R1 = (x) => V75().rampe(K.S.wochen, ba, K.vg.spitze, x, A, E.lager);
    const R0 = K.rampe && K.rampe.length ? K.rampe[0] : null, mix = (R) => R.map((r, i) => (i === 0 && R0 ? R0 : r));
    const Rneu = R1(E.steigerung);
    return { R: mix(Rneu), Rneu, lo: mix(R1(V75().STEIGERUNG.min)), hi: mix(R1(V75().STEIGERUNG.max)), S: K.S, spitze: K.vg.spitze, jetzt: K.vg.jetzt,
      ba0: K.basis75, ba, E, ab };
  };
  /* V9.97.0 planentwurf-1.0 (Silas 9.12.2026: Planeinstellungen wie enduco): Änderungen in der Folge der Planeinstellungen werden gesammelt (Marke «Geändert»),
     erst «Plan aktualisieren» übernimmt sie, «Änderungen rückgängig machen» verwirft sie. Rennen, Trainingslager und Blätter, die von aussen geöffnet werden
     (Tagesblatt, Plan), speichern wie bisher sofort. Der Entwurf liegt nur auf diesem Gerät (sf.planentwurf) und gilt in der Folge der Planeinstellungen. */
  const PEND_KEY = () => (C && C.IS_DEMO ? "demo." : "") + "sf.planentwurf";
  let PEND = null;
  const pend = () => {
    if (PEND) return PEND;
    try { const o = JSON.parse(localStorage.getItem(PEND_KEY()) || "{}"); PEND = o && typeof o === "object" && !Array.isArray(o) ? o : {}; } catch (e) { PEND = {}; }
    for (const id of Object.keys(PEND)) { try { if (!PEND[id] || V75().pruefen(PEND[id])) delete PEND[id]; } catch (e) { delete PEND[id]; } }
    return PEND;
  };
  function pendSpeichern() {
    try { if (Object.keys(pend()).length) localStorage.setItem(PEND_KEY(), JSON.stringify(pend())); else localStorage.removeItem(PEND_KEY()); } catch (e) { /* kein Speicher: Entwurf gilt bis zum Neuladen */ }
    try { document.dispatchEvent(new CustomEvent("planentwurf")); } catch (e) { console.error(e); }
  }
  const entwurfSichtbar = () => { const ov = document.getElementById("v59-ov"); return !!(ov && !ov.hidden && V59() && V59()._ovArt === "pe"); };
  M.entwurfAnzahl = () => { C = C || (UI() && UI().C); return C ? Object.keys(pend()).length : 0; };
  /** V9.99.63: gibt es ein Blatt für diese Seite («lauf», «rad», «schwimm», «kraft», «umfang») in den Planeinstellungen (Sportarten des Plans)? */
  M.hatSeite = (k) => { try { return seitenNeu().includes(k); } catch (e) { return false; } };
  /** V9.99.63: Zeile «Steigerungsrate des Trainingsumfangs» für Plan verwalten, z. B. «125 % · Hohe Belastung». */
  M.umfangText = () => { const E = M.einstellungen ? M.einstellungen() : null; return E && isNum(E.steigerung) ? `${E.steigerung} % · ${M.stufe(E.steigerung).wort}` : ""; };
  M.entwurfMarke = () => (M.entwurfAnzahl() ? '<span class="pe-geaendert">Geändert</span>' : "");
  M.entwurfVerwerfen = function () { PEND = {}; pendSpeichern(); };
  async function nachher() {
    try { document.dispatchEvent(new CustomEvent("meinplan")); } catch (e) { console.error(e); }
    // offene Garmin-Aufträge (morgen bis eine Woche voraus) mit dem neuen Stand abgleichen – nur geänderte werden neu gespeichert
    try { if (U66() && U66().auftraegeAbgleichen) { const mo = V64().montag(heute()); await U66().auftraegeAbgleichen(mo); await U66().auftraegeAbgleichen(V64().addDays(mo, 7)); } } catch (e) { console.error(e); }
    try { if (U66() && U66().alleTage) await U66().alleTage(); } catch (e) { console.error(e); }       // V9.6 garmin-auto-1.0
  }
  /** «Plan aktualisieren»: alle gesammelten Änderungen speichern, der Plan rechnet neu; → Fehlertext oder null. */
  M.planAktualisieren = async function () {
    if (!bereit()) return "Seite noch nicht bereit";
    const I = UI().Inbox; if (!I || !I.data) return "Speicher auf diesem Gerät nicht verfügbar";
    const L = Object.keys(pend()).map((id) => pend()[id]);
    if (!L.length) return null;
    if (!Array.isArray(I.data.planeinstellung)) I.data.planeinstellung = [];
    for (const x of L) await I.upsert("planeinstellung", x);
    PEND = {}; pendSpeichern();
    await nachher();
    return null;
  };
  /** sofort = sofort speichern und den Plan neu rechnen; sonst nur in den Entwurf. */
  async function sichern(id, felder, sofort) {
    const I = UI().Inbox; if (!I || !I.data) return "Speicher auf diesem Gerät nicht verfügbar";
    if (!Array.isArray(I.data.planeinstellung)) I.data.planeinstellung = [];
    // V7.6: Gruppen ab der nächsten Woche tragen die Fassung mit, die diese Woche noch gilt (V75.eintrag mit der bisher neuesten)
    const alt = V75().aktuell(C.D.plan_einstellungen || [], I.data.planeinstellung, id);
    const x = V75().eintrag(id, felder, undefined, alt), f = V75().pruefen(x); if (f) return f;
    if (!sofort) { pend()[id] = x; pendSpeichern(); return null; }
    if (pend()[id]) { delete pend()[id]; pendSpeichern(); }
    await I.upsert("planeinstellung", x);
    await nachher();
    return null;
  }
  /** V7.6: speichern von aussen (Einheit-Seite: Ausnahme einer Woche fürs Krafttraining); → Fehlertext oder null. */
  M.speichern = (id, felder) => (bereit() ? sichern(id, felder, true) : Promise.resolve("Seite noch nicht bereit"));
  /* V9.99.1 status-1.0 (Silas 9.12.2026: Status wie enduco): Profil → Chip «Aktiv ›» öffnet dieses Blatt. Krank, Verletzt, Trainingspause: ab heute plant die Seite kein Training
     (V66.mitStatus); «Aktiv» rechnet die Wochen wieder neu. Gilt sofort (eigene Wahl, kein Sammeln wie in der Folge der Planeinstellungen), liegt als «pe-status» in den
     Planeinstellungen (Direkt speichern). */
  const STATUS_SATZ = { aktiv: "Du trainierst nach Plan.", krank: "Kein Training, solange du krank bist.", verletzt: "Kein Training, solange du verletzt bist.",
    pause: "Geplante Pause – zum Beispiel Ferien ohne Sport." };
  /* V9.99.12 (Vergleich mit den enduco-Bildern): je Zeile ein farbiger Kreis mit Symbol links, rechts der Auswahlkreis (gewählt: grün mit Haken) */
  const STATUS_SYM = { aktiv: ["lauf", "--good"], krank: ["warm", "--warn"], verletzt: ["status", "--warn"], pause: ["mond", "--sleep"] };
  /** Aktueller Status: { art, ab } (art «aktiv» ohne ab). */
  M.statusJetzt = function () {
    const E = M.einstellungen();
    return E && E.status ? { art: E.status.art, ab: E.status.ab } : { art: "aktiv", ab: null };
  };
  M.statusText = (art) => (V75() && V75().STATUS_TXT[art]) || "Aktiv";
  /** V9.99.13: Symbolkreis eines Status (Chip in Plan und Profil, Sonderphase-Blatt): Farbe und Symbol wie im Blatt «Status ändern». */
  M.statusSym = (art, px) => { const s = STATUS_SYM[art] || STATUS_SYM.aktiv; return `<span class="pe-st-sym" style="--stc:var(${s[1]})" aria-hidden="true">${ic(s[0], px || 20)}</span>`; };
  const SP_NAME = { schwimm: "Schwimmen", rad: "Rad", lauf: "Laufen" };
  /** status-sport-1.0: Blatt «Was geht noch?» bei «Verletzt» → Liste der Sportarten (leer = kein Training) oder null (zurück). */
  const frageSport = () => new Promise((res) => {
    const gewaehlt = new Set();
    const ov = V59().blatt("pe-status-sport", `<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">Was geht noch?</h2>
        <p class="sub">Verletzt – welche Sportarten kannst du trotzdem machen? Ohne Auswahl: kein Training.</p></div>
      <ul class="mp-wahl" role="group" aria-label="Sportarten">${["schwimm", "rad", "lauf"].map((k) => `<li><button type="button" class="mp-zeile pe-status-z" data-pe-sp="${k}" role="checkbox" aria-checked="false">
        <span class="pe-st-sym" style="--stc:var(--warn)" aria-hidden="true">${ic(k, 20)}</span><span class="mp-vt"><b>${SP_NAME[k]}</b></span><span class="pe-st-kreis" aria-hidden="true"></span></button></li>`).join("")}</ul>
      <p class="hint">Nichts angekreuzt: kein Training. Sonst plant die Seite nur die gewählten Sportarten, nach deiner Verfügbarkeit, ohne Krafttraining und ohne die Wochenstunden aufzufüllen. Du kannst es jederzeit unter «Status» ändern.</p>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-pe-sz aria-label="Zurück">${ic("zurueck", 22)}</button><button type="button" class="btn primary" data-pe-so>Weiter</button></div>`);
    if (!ov) { res(null); return; }
    ov.querySelectorAll("[data-pe-sp]").forEach((b) => (b.onclick = () => {
      const k = b.dataset.peSp, an = !gewaehlt.has(k); an ? gewaehlt.add(k) : gewaehlt.delete(k);
      b.setAttribute("aria-checked", String(an)); b.querySelector(".pe-st-kreis").innerHTML = an ? ic("haken", 14) : "";
    }));
    ov.querySelector("[data-pe-sz]").onclick = () => res(null);
    ov.querySelector("[data-pe-so]").onclick = () => res(["schwimm", "rad", "lauf"].filter((k) => gewaehlt.has(k)));
  });
  /** status-absagen-1.0: Blatt «Gesperrte Einheiten» → true (absagen), false (behalten, die Sperre bleibt) oder null (zurück). */
  const frageGesperrt = (G) => new Promise((res) => {
    const zeilen = G.slice(0, 8).map((x) => `<li><span class="mp-vt"><b>${esc(x.titel || "Einheit")}</b><small>${esc(tagLang(x.date))}${isNum(x.dauer) ? ` · ${esc(window.ZEIT && window.ZEIT.min ? window.ZEIT.min(x.dauer) : x.dauer + " min")}` : ""}</small></span></li>`).join("")
      + (G.length > 8 ? `<li><span class="mp-vt"><small>… und ${G.length - 8} weitere</small></span></li>` : "");
    const ov = V59().blatt("pe-status-gesperrt", `<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">Gesperrte Einheiten</h2>
        <p class="sub">${G.length === 1 ? "Diese Einheit ist" : `Diese ${G.length} Einheiten sind`} gesperrt und bleib${G.length === 1 ? "t" : "en"} sonst trotz Status im Plan stehen. Absagen?</p></div>
      <ul class="mp-wahl" aria-label="Gesperrte Einheiten">${zeilen}</ul>
      <p class="hint">«Behalten» lässt sie mit ihrer Sperre stehen; du kannst sie jederzeit selbst löschen.</p>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-pe-gz aria-label="Zurück">${ic("zurueck", 22)}</button><button type="button" class="btn" data-pe-gb>Behalten</button><button type="button" class="btn primary" data-pe-ga>Absagen ✓</button></div>`);
    if (!ov) { res(null); return; }
    ov.querySelector("[data-pe-gz]").onclick = () => res(null);
    ov.querySelector("[data-pe-gb]").onclick = () => res(false);
    ov.querySelector("[data-pe-ga]").onclick = () => res(true);
  });
  /** Blatt «Status»; zur() läuft nach dem Speichern (Profil neu zeichnen). zurueck() (V9.99.13): was der Zurück-Knopf tut, wenn das Blatt aus einem anderen Blatt kam (Sonderphase), sonst schliessen. */
  M.status = function (zur, zurueck) {
    C = C || (UI() && UI().C);
    if (!bereit() || (U66() && U66().entwurfSperre && U66().entwurfSperre())) return;
    const jetzt = M.statusJetzt();
    const zeilen = V75().STATUS.map((art) => `<li><button type="button" class="mp-zeile pe-status-z" data-pe-st="${art}" role="radio" aria-checked="${art === jetzt.art}">
        <span class="pe-st-sym" style="--stc:var(${STATUS_SYM[art][1]})" aria-hidden="true">${ic(STATUS_SYM[art][0], 20)}</span>
        <span class="mp-vt"><b>${esc(V75().STATUS_TXT[art])}</b><small>${esc(STATUS_SATZ[art])}${art === jetzt.art && jetzt.ab ? ` Seit ${esc(tagLang(jetzt.ab))}.` : ""}</small></span>
        <span class="pe-st-kreis" aria-hidden="true">${art === jetzt.art ? ic("haken", 14) : ""}</span></button></li>`).join("");
    const ov = V59().blatt("pe-status", `<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">Status ändern</h2>
        <p class="sub">Wie geht es dir? Ausser bei «Aktiv» plant die Seite ab heute kein Training.</p></div>
      <ul class="mp-wahl" role="radiogroup" aria-label="Status">${zeilen}</ul>
      <p class="hint">Wählst du wieder «Aktiv», rechnet die Seite die laufende und die nächsten Wochen neu. Was in der laufenden Woche zwischendurch entfallen ist, kommt nicht zurück; die späteren Wochen sind wieder wie vorher. Absolvierte Tage ändern sich nicht. Der Check-in meldet Krankheitszeichen weiterhin selbst.</p>
      <p class="warn-t" data-pef hidden></p>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-pe-z aria-label="Zurück">${ic("zurueck", 22)}</button></div>`);
    if (!ov) return;
    ov.querySelector("[data-pe-z]").onclick = () => (typeof zurueck === "function" ? zurueck() : V59().schliessen());
    ov.querySelectorAll("[data-pe-st]").forEach((b) => (b.onclick = async () => {
      const art = b.dataset.peSt;
      if (art === jetzt.art) { V59().schliessen(); return; }
      ov.querySelectorAll("button").forEach((x) => (x.disabled = true));
      const f = await M.statusSetzen(art);
      if (f === false) { M.status(zur, zurueck); return; }                               // in einer Rückfrage «Zurück» getippt
      if (f) {
        if (!ov.querySelector("[data-pef]")) M.status(zur, zurueck);                      // status-sport-1.0: eine Rückfrage hat das Blatt ersetzt – das Status-Blatt wieder öffnen
        const o2 = V59().blatt ? document.getElementById("v59-ov") : ov; if (o2) o2.querySelectorAll("button").forEach((x) => (x.disabled = false));
        const p = o2 && o2.querySelector("[data-pef]"); if (p) { p.textContent = f; p.hidden = false; }
        return;
      }
      if (typeof zur === "function") zur();
    }));
  };
  /** V9.99.139 krank-voraus-1.0: Status wechseln (Blatt «Status ändern» und die Karte auf der Startseite, ein einziger Weg) mit den Rückfragen (Verletzt: Sportarten; gesperrte Einheiten absagen).
   *  → null (gespeichert, Bestätigung gezeigt), false (in einer Rückfrage abgebrochen, nichts geändert) oder ein Fehlertext. */
  M.statusSetzen = async function (art) {
    C = C || (UI() && UI().C);
    if (!bereit() || !V75().STATUS.includes(art)) return "Seite noch nicht bereit";
    if (U66() && U66().entwurfSperre && U66().entwurfSperre()) return false;
    const jetzt = M.statusJetzt();
    if (art === jetzt.art) return null;
    // V9.99.122 status-sport-1.0 / status-absagen-1.0 (Plan-Prüfung 21.12.2026, 3.3): beim Wechsel auf «Verletzt» zuerst fragen, welche Sportarten noch gehen; auf Krank, Verletzt oder Pause
    // danach fragen, ob die gesperrten Einheiten ab dann abgesagt werden (sonst bleiben sie mit ihrer Sperre stehen, sperre-hand-1.0). Der Coach fragt immer – nichts davon geschieht von selbst.
    let sport = null, absagen = [];
    if (art !== "aktiv") {
      const ab0 = jetzt.art !== "aktiv" && jetzt.ab ? jetzt.ab : heute();
      if (art === "verletzt") { sport = await frageSport(); if (sport === null) return false; }
      const G = (U66() && U66().gesperrteAb ? U66().gesperrteAb(ab0) : []).filter((x) => !(art === "verletzt" && sport && sport.includes(x.sport)));
      if (G.length) { const j = await frageGesperrt(G); if (j === null) return false; if (j) absagen = G; }
      const o1 = document.getElementById("v59-ov"); if (o1) o1.querySelectorAll("button").forEach((x) => (x.disabled = true));
    }
    // V9.99.25 krank-rueckkehr-1.0: von «Krank» zurück auf «Aktiv» hält die Seite die Krankheit fest (von = «Krank ab», bis = gestern); daraus folgen die lockere Rückkehrwoche und die Testsperre
    // V9.99.77 pause-rueckkehr-1.0: ebenso von «Verletzt» oder «Trainingspause» nach mindestens 7 Tagen (mit dem Grund; kürzere Pausen ändern den Plan nicht)
    const tageAb = jetzt.ab ? Math.round((Date.parse(heute() + "T12:00:00Z") - Date.parse(jetzt.ab + "T12:00:00Z")) / 864e5) : 0, K = V75().KRANK;
    const krankVon = art === "aktiv" && jetzt.ab && jetzt.ab < heute() && (jetzt.art === "krank" || ((jetzt.art === "verletzt" || jetzt.art === "pause") && tageAb >= K.pause_mittel_ab))
      ? { krank: Object.assign({ von: jetzt.ab, bis: V64().addDays(heute(), -1) }, jetzt.art === "krank" ? null : { grund: jetzt.art }) } : null;
    const felder = art === "aktiv" ? Object.assign({ art }, krankVon) : Object.assign({ art, ab: jetzt.art !== "aktiv" && jetzt.ab ? jetzt.ab : heute() }, art === "verletzt" && sport && sport.length ? { sport } : null);
    if (U66() && U66().wocheFesthalten) { const fh = await U66().wocheFesthalten(); if (fh) return fh; }      // status-festhalten-1.0: vergangene Tage bleiben, wie sie gezeigt wurden
    let f = await sichern("pe-status", felder, true);
    if (!f && U66() && U66().statusNeu) f = await U66().statusNeu();
    if (f) return f;
    let weg = 0;
    if (absagen.length && U66() && U66().absagen) { try { weg = await U66().absagen(absagen); } catch (e) { console.error(e); } }
    V59().schliessen();
    try { document.dispatchEvent(new CustomEvent("sf-status", { detail: { art } })); } catch (e) { /* Leiste bleibt */ }   // V9.99.80 leiste-profil-1.0: Punkt an der Leiste nachführen
    const rk = krankVon && V75().krankText ? V75().krankText(V75().krankPlan(M.einstellungen(), heute())) : "";
    toast(art === "aktiv" ? `Status: Aktiv. Der Plan wurde neu gerechnet.${rk ? " " + rk : ""}` : `Status: ${V75().STATUS_TXT[art]}. ${sport && sport.length ? `Ab heute plant die Seite nur ${sport.map((x) => SP_NAME[x]).join(", ")}.` : "Ab heute ist kein Training geplant."}${weg ? ` ${weg} gesperrte ${weg === 1 ? "Einheit" : "Einheiten"} abgesagt.` : ""}`, rk ? 11000 : undefined);
    return null;
  };
  /** Kurze Bestätigung unten am Bildschirm (nach «Fertig ✓», wenn das Blatt schon zu ist). */
  function toast(t, ms) {
    let el = document.getElementById("pe-toast");
    if (!el) { el = document.createElement("p"); el.id = "pe-toast"; el.className = "pe-toast"; el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite"); document.body.appendChild(el); }
    el.textContent = t; el.hidden = false; clearTimeout(el._t); el._t = setTimeout(() => { el.hidden = true; }, ms || 4500);
  }

  /* ---------- Steigerung: Bereiche, Kurve ---------- */
  /** Bereiche des Reglers (eigene Worte, Farben wie der Verlauf des Reglers): bis … % → Wort, Farbe. 100 % = Standard. */
  M.STUFEN = [{ bis: 70, wort: "sanft", farbe: "--ci1" }, { bis: 110, wort: "ausgewogen", farbe: "--ci2" }, { bis: 125, wort: "zügig", farbe: "--ci3" },
    { bis: 140, wort: "steil", farbe: "--ci4" }, { bis: 150, wort: "maximal", farbe: "--ci5" }];
  M.stufe = (v) => M.STUFEN.find((s) => v <= s.bis) || M.STUFEN[M.STUFEN.length - 1];
  const stufeText = (v) => `${M.stufe(v).wort}${v === V75().STEIGERUNG.standard ? " (Standard)" : ""}`;
  const startWort = (ba) => (ba && ba.quelle === "fitness" ? "aus deiner Basis-Fitness" : "mit «jetzt» und 20/50/30");
  function verlaufText(X, wert) {
    const v = V75().verlauf(X.Rneu, X.spitze); if (!v) return "";
    const kw = (mo) => `KW ${V6().isoWoche(mo)} (${tagKurz(mo)})`;
    const plus = v.plus_h > 0.01 ? `Ø +${hm(v.plus_h)} pro Woche${isNum(v.plus_pct) ? ` (≈ +${komma(v.plus_pct)} %)` : ""}` : "kaum Zuwachs";
    let t = v.spitzeAb ? `Spitzenwoche (${window.ZEIT.std(X.spitze)}) ab ${kw(v.spitzeAb)}, bis dahin ${plus}.`
      : `Bis zum Taper ≈ ${window.ZEIT.std(v.ende)} – die Spitzenwoche (${window.ZEIT.std(X.spitze)}) wird nicht erreicht; ${plus}.`;
    if (v.gedeckelt) t += ` In ${v.gedeckelt} ${v.gedeckelt === 1 ? "Woche" : "Wochen"} greift die Grenze: höchstens 10 % mehr als in der Woche davor.`;
    const neu = Math.round(X.ba.summe * 2) / 2, diese = X.ba0 ? Math.round(X.ba0.summe * 2) / 2 : null;
    t += diese != null && Math.abs(diese - neu) >= 0.25 ? ` Diese Woche bleibt bei ${window.ZEIT.std(diese)}; ab ${kw(X.ab)} beginnt der Plan bei ${window.ZEIT.std(neu)} ${startWort(X.ba)}.`
      : ` Start ${window.ZEIT.std(neu)} ${startWort(X.ba)}.`;
    return t + (wert === 100 ? " 100 % = gleichmässig bis zur Woche vor dem Taper." : "");
  }
  /** Kurve bis zum Hauptrennen: Linie = Trainingsumfang mit der gewählten Steigerung (Belastungswochen, ohne die Dellen der Erholungswochen; im Taper
   *  die Taper-Stunden), Fläche = Bereich von 50 bis 150 %, Punkt = Rennwoche. Achse ab 0 h, damit der Anstieg nicht grösser aussieht, als er ist. */
  function kurve(X) {
    const wert = (r) => (r.phase === "Taper" ? r.schwimm + r.rad + r.lauf : r.roh.summe);
    const a = X.R.map(wert), lo = X.lo.map(wert), hi = X.hi.map(wert), n = a.length; if (n < 2) return "";
    const w = 320, h = 178, x0 = 30, xr = w - 10, y0 = 10, yb = h - 20;
    const top = Math.max(...hi, ...a, X.spitze || 0, 1), max = top * 1.08;
    const X_ = (i) => x0 + (i / (n - 1)) * (xr - x0), Y = (v) => yb - (v / max) * (yb - y0);
    const pfad = (A) => A.map((v, i) => `${i ? "L" : "M"}${X_(i).toFixed(1)} ${Y(v).toFixed(1)}`).join(" ");
    const band = `${pfad(hi)} ${lo.map((_, i) => `L${X_(n - 1 - i).toFixed(1)} ${Y(lo[n - 1 - i]).toFixed(1)}`).join(" ")} Z`;
    const iT = X.R.findIndex((r) => r.phase === "Taper");
    const stufen = [0, top / 2, top].map((v) => `<line x1="${x0}" x2="${xr}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" class="pe-gitter"/>
      <text x="${x0 - 4}" y="${(Y(v) + 3.5).toFixed(1)}" text-anchor="end" class="pe-ax">${komma(v, 0)} h</text>`).join("");
    const taper = iT > 0 ? `<line x1="${X_(iT).toFixed(1)}" x2="${X_(iT).toFixed(1)}" y1="${y0}" y2="${yb}" class="pe-taper"/><text x="${(X_(iT) - 3).toFixed(1)}" y="${y0 + 8}" text-anchor="end" class="pe-ax">Taper</text>` : "";
    const haupt = X.S && X.S.haupt ? X.S.haupt : null;
    return `<svg class="pe-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Stunden pro Woche bis zum Hauptrennen: gewählte Steigerung als Linie, Bereich von 50 bis 150 % als Fläche">
      ${stufen}<path d="${band}" class="pe-band"/>${taper}<path d="${pfad(a)}" class="pe-linie"/>
      <circle cx="${X_(n - 1).toFixed(1)}" cy="${Y(a[n - 1]).toFixed(1)}" r="5" class="pe-punkt"/>
      <text x="${x0}" y="${h - 4}" class="pe-ax">jetzt</text><text x="${xr}" y="${h - 4}" text-anchor="end" class="pe-ax">${esc(haupt ? `${haupt.name || "Rennen"} ${haupt.date ? tagKurz(haupt.date) : ""}` : "Rennen")}</text></svg>`;
  }

  /* ---------- Blatt-Folge: Laufen → Rad → Schwimmen → Krafttraining → Trainingsumfang ---------- */
  const SEITEN_ALLE = ["allgemein", "lauf", "rad", "schwimm", "kraft", "umfang"];
  // V8.4.1 sportart-1.0: nur die Seiten der Sportarten im Plan (zuletzt gewählte Sportart, auch wenn sie erst ab der nächsten Woche gilt)
  let SEITEN = SEITEN_ALLE.slice();
  const seitenNeu = () => { const E = M.einstellungen ? M.einstellungen() : null, sp = V75().sportenVon(E && E.sportart);
    SEITEN = SEITEN_ALLE.filter((x) => !["lauf", "rad", "schwimm"].includes(x) || sp.includes(x)); return SEITEN; };
  const TITEL = { allgemein: "Allgemein", lauf: "Laufen", rad: "Rad", schwimm: "Schwimmen", kraft: "Krafttraining", umfang: "Trainingsumfang" };
  let FLOW = { zurueck: null, entwurf: null, entwurfStart: null, liste: false, assi: false };
  const pfeil = () => ic("weiter", 18);
  function zeile(attr, links, titel, satz, wert, marke) {
    return `<li><button type="button" ${attr}>${links}<span><b>${esc(titel)}</b>${satz ? `<small>${esc(satz)}</small>` : ""}</span><em>${marke || ""}${esc(wert || "")}</em>${pfeil()}</button></li>`;
  }
  /** V9.99.14 (Silas 10.12.2026, Vergleich mit den enduco-Bildern): grünes «Geändert» an der Zeile, deren Einstellung im Entwurf wartet (id oder id-…). */
  const markeFuer = (...ids) => {
    const P = Object.keys(pend());
    return P.some((k) => ids.some((id) => k === id || k.startsWith(id + "-"))) ? '<span class="pe-geaendert zeile">Geändert</span>' : "";
  };
  /** planliste-schlank-1.0: Namen der Blätter, die nur unter «Plan verwalten» stehen und im Entwurf eine Änderung warten haben (für den Fuss der Liste). */
  const wartetAusserhalb = () => {
    const P = Object.keys(pend());
    return [["Schwimmen", ["pe-schwimm", "pe-basis-schwimm"]], ["Radfahren", ["pe-basis-rad", "pe-indoor-rad"]], ["Laufen", ["pe-basis-lauf", "pe-indoor-lauf"]],
      ["Krafttraining", ["pe-kraft"]], ["Trainingsumfang", ["pe-start", "pe-steigerung"]]]
      .filter(([, ids]) => P.some((k) => ids.some((id) => k === id || k.startsWith(id + "-")))).map(([n]) => n);
  };
  /** planliste-schlank-1.0: «Geändert» für Zeilen ausserhalb der Liste (Plan verwalten: Sportarten, Steigerungsrate) – leer, wenn im Entwurf nichts dazu wartet. */
  M.marke = (...ids) => markeFuer(...ids);
  const ring = (sport, v, gross) => `<span class="pe-ring${gross ? " gross" : ""}" style="--sp:var(--sp-${sport})" aria-hidden="true">${isNum(v) ? Math.round(v) : "–"}</span>`;
  const kopf = (i) => FLOW.liste ? `<div class="pe-kopf pe-kopf-liste"><span>Planeinstellungen</span></div>` : `<div class="pe-kopf"><span>Planeinstellungen</span><ol class="pe-punkte" aria-label="Schritt ${i + 1} von ${SEITEN.length}">${SEITEN.map((x, k) =>
    `<li class="${k === i ? "an" : k < i ? "fertig" : ""}"${k === i ? ' aria-current="step"' : ""}><span class="sr-only">${esc(TITEL[x])}</span></li>`).join("")}</ol></div>`;
  const meldungHTML = (t) => `<p class="pe-meldung" role="status" aria-live="polite"${t ? "" : " hidden"}>${esc(t || "")}</p>`;
  /** Öffnet die Planeinstellungen. opt.seite = Index oder Name («umfang»), opt.zurueck = was «‹» auf dem ersten Blatt tut (sonst schliessen). */
  M.flow = function (opt) {
    opt = opt || {};
    if (!bereit() || (U66() && U66().entwurfSperre && U66().entwurfSperre())) return;   // V7.9: Planeinstellungen nicht im Bearbeiten-Modus
    // V9.99.14: ohne Seite (Plan verwalten, Profil, Link) öffnet die flache Liste wie bei enduco; mit Seite (z. B. «umfang») bleibt es die Folge
    // V9.99.63 plan-verwalten-2.0: opt.direkt = ein Blatt der Liste (z. B. «Rennen», Sportart) von aussen öffnen; «‹» und «Fertig» führen dann mit zurueck() dorthin zurück
    FLOW = { zurueck: typeof opt.zurueck === "function" ? opt.zurueck : null, entwurf: null, entwurfStart: null, liste: opt.seite == null && !opt.folge, assi: false, direkt: opt.direkt === true };
    if (FLOW.direkt && !opt.folge) FLOW.liste = true;
    seitenNeu();
    const i = typeof opt.seite === "string" ? Math.max(0, SEITEN.indexOf(opt.seite)) : opt.seite;
    seite(isNum(i) && i >= 0 && i < SEITEN.length ? i : 0);
  };
  M.oeffnen = M.flow;
  /* ---------- V9.90.2 rennen-1.0: Rennen mit Sportart, Strecke, Höhenmetern und Zielzeit ---------- */
  /** Alle Rennen: die aus den Daten (config.races) plus die dieses Geräts und der Daten aus «pe-rennen» (V75.rennenAlle). Ohne bereite Seite die Rennen aus den Daten unverändert. */
  M.rennenAlle = function (base) {
    try { const E = bereit() ? M.einstellungen() : null; return E && V75().rennenAlle ? V75().rennenAlle(base, E.rennen) : Array.isArray(base) ? base : []; } catch (e) { console.error(e); return Array.isArray(base) ? base : []; }
  };
  /** Die Rennen ohne die der Seite: wie in index.html (config.races, ohne sie die eingebauten Beispiele der Demo). */
  const basis = () => { try { return (C.rennenBasis ? C.rennenBasis() : (C.D.config && C.D.config.races)) || []; } catch (e) { return []; } };
  const rennenListe = () => { const E = M.einstellungen(); return (E && E.rennen) || []; };
  function rennenSatz() {
    const L = M.rennenAlle(basis()).filter((r) => r.date >= heute()).slice(0, 3);
    return L.length ? L.map((r) => `${r.short || r.name} ${tagKurz(r.date)}${r.prio ? " (" + r.prio + ")" : ""}`).join(" · ") : "keine kommenden Rennen – Rennen mit Sportart, Strecke und Zielzeit eintragen";
  }
  const RN_NAME = () => V75().RENNEN.namen;
  const RN_PRIO = { A: "Hauptrennen", B: "wichtiges Vorbereitungsrennen", C: "Test- oder Spassrennen" };
  const RN_PRIO_KURZ = { A: "Hauptrennen", B: "Vorbereitung", C: "Test oder Spass" };
  /** Eine Zeile je Rennen: Sportart, Strecke, Zielzeit. */
  function rennenKurz(r) {
    const K = V75().rennenKennzahlen(r), teile = [RN_NAME()[r.sport] || null].concat(K.etappen.map((e) => e.text)).filter(Boolean);
    if (K.zeit) teile.push("Ziel " + K.zeit);
    return teile.join(" · ") || "Sportart und Strecke fehlen noch";
  }
  M.rennenKurz = rennenKurz;
  /** Rennen mit der Priorität, die der Plan wirklich anwendet (V6.rennenPrio): gibt es kein A-Rennen, wird das letzte Rennen, das kein C ist, zum Hauptrennen. */
  function mitPrio(L) {
    try {
      const P = window.V6 && window.V6.rennenPrio ? window.V6.rennenPrio(L) : null;
      if (P) return L.map((r) => { const x = P.find((y) => y.rid === r.rid); return x && x.prio ? Object.assign({}, r, { prio: x.prio }) : r; });
    } catch (e) { /* ohne Plan-Regel: gespeicherte Priorität */ }
    return L;
  }
  /** V9.99.63 loeschen-dialog-1.0 (wie enduco «… löschen?»): niedriges Blatt am unteren Rand über dem offenen Blatt mit zwei Pillen «Abbrechen» und «Löschen»; Esc und Antippen daneben brechen ab.
   *  o = { titel, text, ja }. → Promise<boolean>. Kein Browser-Dialog (confirm). */
  function bestaetigen(ov, o) {
    return new Promise((fertig) => {
      const d = document.createElement("div"); d.className = "dlg-wrap";
      d.innerHTML = `<div class="dlg-hinten" data-dlg-nein></div><div class="dlg" role="alertdialog" aria-modal="true" aria-labelledby="dlg-t"><h3 id="dlg-t">${esc(o.titel)}</h3><p>${esc(o.text)}</p>
        <div class="dlg-knoepfe"><button type="button" class="btn dlg-nein" data-dlg-nein>Abbrechen ${ic("schliessen", 18)}</button><button type="button" class="btn dlg-ja" data-dlg-ja>${esc(o.ja)} ${ic("loeschen", 18)}</button></div></div>`;
      ov.appendChild(d);
      const zu = (w) => { d.remove(); fertig(w); };
      d.querySelectorAll("[data-dlg-nein]").forEach((b) => (b.onclick = () => zu(false)));
      d.querySelector("[data-dlg-ja]").onclick = () => zu(true);
      d.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); zu(false); } });
      const nein = d.querySelector(".dlg-nein"); if (nein) nein.focus();
    });
  }
  function rennenBlatt(i, zur) {
    const L = mitPrio(M.rennenAlle(basis())), liste = () => rennenBlatt(i, zur);
    /* V9.99.63 wettkampf-liste-1.0 (wie enduco «Wettkampf Plan»): Titel «Wettkampfplan», «Hinzufügen» als Pille oben, Zeilen mit Datum klein darüber, Name, Prioritätspille und Kategorie; ohne Fotos. */
    const zeilen = L.map((r) => `<li><button type="button" class="rn-zeile" data-rn="${esc(r.rid)}"><span class="rn-t"><small class="rn-dat">${esc(datumKurz(r.date))}</small><b>${esc(r.name)}</b>
        <span class="rn-pills"><i class="rn-prio rn-p${esc(r.prio || "B")}" aria-label="Priorität ${esc(r.prio || "B")}">${esc(r.prio || "B")}</i><i class="rn-kat">${r.sport ? esc(rennenKurz(r)) : "Strecke eintragen"}</i></span></span>${pfeil()}</button></li>`).join("");
    const ov = V59().blatt("pe", `<div class="blatt-titel">${ic("flagge", 34)}<h2 id="v59-ov-h" tabindex="-1">Wettkampfplan</h2>
        <p class="sub">Datum und Priorität steuern den Plan: Aufbau, Taper, Erholung.</p></div>
      <div class="rn-add"><button type="button" class="btn" data-rn-neu${L.length >= V75().RENNEN.max ? " disabled" : ""}>Hinzufügen ${ic("plus", 18)}</button></div>
      <ul class="v6-aktionen pe-liste pe-text rn-liste">${zeilen || `<li class="mp-leer">Noch kein Rennen eingetragen.</li>`}</ul>
      <p class="pe-meldung" data-pe-msg hidden></p>
      <p class="hint">${esc(V75().VERSIONS.rennen)}: Sportart, Strecke, Höhenmeter und Zielzeit zeigen dir, worauf du trainierst und mit welchem Tempo. Rennen, die schon in deinen Daten stehen, kannst du ergänzen, ändern oder ausblenden; neue gelten sofort im Plan. Höchstens ${V75().RENNEN.max} Rennen.
        Der Wochenplan bleibt auf Schwimmen, Rad und Laufen ausgelegt – andere Sportarten legen Datum, Priorität und Zielwerte fest, ersetzen aber nicht den Triathlon-Plan.</p>${fuss("")}`);
    ov.querySelectorAll("[data-rn]").forEach((b) => (b.onclick = () => rennenDetail(i, b.dataset.rn, liste)));
    ov.querySelector("[data-rn-neu]").onclick = () => rennenEdit(i, null, liste);
    if (zur) ov.querySelectorAll("[data-pe-z]").forEach((b) => (b.onclick = zur));
    return ov;
  }
  const zahlLesen = (v) => { const x = parseFloat(String(v == null ? "" : v).replace(",", ".")); return isFinite(x) ? x : null; };
  /** Zielzeit aus den drei Feldern (Std, Min, Sek) → Sekunden oder null (alle leer). */
  const zielLesen = (h, m, s) => { const a = [h, m, s].map((x) => zahlLesen(x)); if (a.every((x) => x == null)) return null; return Math.round((a[0] || 0) * 3600 + (a[1] || 0) * 60 + (a[2] || 0)); };
  function rennenFelder(sport, r) {
    const v = (k) => (r && r[k] != null ? esc(String(r[k]).replace(".", ",")) : ""), num = (k, titel, einheit, extra) => `<label>${esc(titel)}<span class="pe-einheit"><input type="text" inputmode="decimal" data-rf="${k}" value="${v(k)}" ${extra || ""}> ${esc(einheit)}</span></label>`;
    if (sport === "triathlon") {
      const K = V75().RENNEN.klassen, kl = (r && r.klasse) || "eigen";
      return `<label>Distanzklasse<select data-rf-klasse>${Object.keys(K).map((k) => `<option value="${k}"${kl === k ? " selected" : ""}>${esc(K[k].name)}</option>`).join("")}<option value="eigen"${kl === "eigen" ? " selected" : ""}>Eigene Strecken</option></select></label>
        <div class="pe-daten">${num("schwimm_m", "Schwimmen", "m")}${num("rad_km", "Rad", "km")}${num("rad_hm", "Rad aufwärts", "Hm")}</div><div class="pe-daten">${num("lauf_km", "Laufen", "km")}${num("lauf_hm", "Laufen aufwärts", "Hm")}</div>`;
    }
    if (sport === "schwimm") return `<div class="pe-daten">${num("schwimm_m", "Strecke", "m")}</div>`;
    if (sport === "ski") return `<div class="pe-daten">${num("hm", "Aufstieg", "Hm")}${num("km", "Strecke (freiwillig)", "km")}</div>`;
    return `<div class="pe-daten">${num("km", "Strecke", "km")}${num("hm", "Höhenmeter aufwärts", "Hm")}</div>`;
  }
  /** V9.99.46 rennen-blatt-1.0: Blatt eines eingetragenen Rennens mit Kacheln (Sportart, Distanz, Zielzeit, Priorität), den Strecken je Sportart und «Rennen ändern». Ohne Sportart (Rennen aus den Daten ohne Strecke) geht es gleich zum Eintragen.
   *  Löschen (bei Rennen aus den Daten: Ausblenden) mit zweitem Antippen zur Bestätigung; das Hauptrennen (A) lässt sich ändern, aber nicht löschen. */
  function rennenDetail(i, rid, zur) {
    const L = mitPrio(M.rennenAlle(basis())), r = rid ? L.find((x) => x.rid === rid) : null;
    if (!r || !r.sport) { rennenEdit(i, rid, zur); return null; }
    const ausDaten = /^c-\d{4}-\d{2}-\d{2}$/.test(r.rid), K = V75().rennenKennzahlen(r), N = V75().RENNEN.klassen;
    const tage = Math.round((new Date(r.date + "T12:00:00Z") - new Date(heute() + "T12:00:00Z")) / 86400000);
    const wann = tage === 0 ? "heute" : tage === 1 ? "morgen" : tage > 1 ? `in ${tage} Tagen` : tage === -1 ? "gestern" : `vor ${-tage} Tagen`;
    const distanz = r.sport === "triathlon" ? (r.klasse && N[r.klasse] ? N[r.klasse].name : "Eigene Strecken") : (K.etappen[0] ? K.etappen[0].text.split(" · ")[0] : "–");
    const ETN = { schwimm: "Schwimmen", rad: "Rad", lauf: "Laufen", ski: "Aufstieg" };
    const kachel = (t, w) => `<div class="rn-kachel"><small>${esc(t)}</small><b>${esc(w)}</b></div>`;
    const etappen = r.sport === "triathlon" ? K.etappen : [];
    /* V9.99.113 rennstrategie-1.0: Zeile «Rennstrategie» (Zielwerte je Teilstrecke und Verpflegung) bei Rennen, die noch kommen */
    let strategie = "";
    if (r.date >= heute() && window.RSUI && window.RSUI.kurz) { const k = window.RSUI.kurz(r); if (k) strategie = `<button type="button" class="vp-zeile" data-rn-strategie>${ic("flagge", 18)}<span><b>Rennstrategie</b><small>${esc(k)}</small></span>${ic("weiter", 16)}</button>`; }
    const ov = V59().blatt("pe", `<div class="blatt-titel">${ic("flagge", 56)}<h2 id="v59-ov-h" tabindex="-1">${esc(r.name)}</h2>
        <p class="sub">${esc(tagLang(r.date))} · ${esc(wann)}</p></div>
      <div class="rn-kacheln">${kachel("Sportart", RN_NAME()[r.sport] || "–")}${kachel("Distanz", distanz)}${kachel("Zielzeit", K.zeit || "–")}${kachel("Priorität", `${r.prio || "B"} · ${RN_PRIO_KURZ[r.prio || "B"] || ""}`)}</div>
      ${etappen.length ? `<ul class="rn-etappen">${etappen.map((e) => `<li>${ic(e.sport, 22)}<b>${esc(ETN[e.sport] || e.sport)}</b><span>${esc(e.text)}</span></li>`).join("")}</ul>` : ""}
      ${K.tempo.length ? `<p class="ek-text">${esc(K.tempo.join(" · "))}</p>` : ""}
      ${strategie}
      <p class="warn-t" data-pef hidden></p>
      <div class="row"><button type="button" class="btn primary" data-rn-aendern>Rennen ändern ${ic("weiter", 16)}</button></div>
      ${r.prio === "A" ? `<p class="hint">Das Hauptrennen kannst du ändern, aber nicht löschen. Soll es ein anderes sein, setze dort die Priorität neu.</p>` : ""}
      ${fuss(r.prio === "A" ? "" : `<button type="button" class="btn rn-weg" data-rn-loeschen>${ausDaten ? "Ausblenden" : "Löschen"}</button>`)}`);
    const zurueck = () => (zur ? zur() : rennenBlatt(i));
    ov.querySelectorAll("[data-pe-z]").forEach((b) => (b.onclick = zurueck));
    ov.querySelector("[data-rn-aendern]").onclick = () => rennenEdit(i, rid, zur, null, true);
    const st = ov.querySelector("[data-rn-strategie]");
    if (st) st.onclick = () => window.RSUI.blatt(r, () => rennenDetail(i, rid, zur));
    const weg = ov.querySelector("[data-rn-loeschen]");
    if (weg) {
      weg.onclick = async () => {
        if (!(await bestaetigen(ov, { titel: `${r.name} ${ausDaten ? "ausblenden" : "löschen"}?`, text: ausDaten ? "Der Plan rechnet danach ohne dieses Rennen. Du kannst es später in den Planeinstellungen wieder einblenden." : "Der Plan rechnet danach ohne dieses Rennen. Du kannst es später jederzeit wieder eintragen.", ja: ausDaten ? "Ausblenden" : "Löschen" }))) return;
        const fe = ov.querySelector("[data-pef]");
        ov.querySelectorAll("button").forEach((b) => (b.disabled = true));
        const liste = rennenListe().filter((x) => x.rid !== r.rid).concat(ausDaten ? [{ rid: r.rid, weg: true }] : []);
        const f = await sichern("pe-rennen", { liste }, true);
        if (f) { ov.querySelectorAll("button").forEach((b) => (b.disabled = false)); fe.textContent = f + "."; fe.hidden = false; return; }
        toast(ausDaten ? "Rennen ausgeblendet." : "Rennen gelöscht.");
        zurueck();
      };
    }
    return ov;
  }
  /** Blatt zum Eintragen oder Ändern: zuerst die Sportart, dann die passenden Felder. rid = null → neues Rennen. zur = was «‹» tut (sonst zurück zur Liste). */
  function rennenEdit(i, rid, zur, vor, ausDetail) {
    const L = mitPrio(M.rennenAlle(basis())), alt = rid ? L.find((r) => r.rid === rid) : null;
    const R0 = alt ? Object.assign({}, alt) : Object.assign({ sport: null, prio: "B", date: "", name: "", short: "" }, vor || {});
    const ausDaten = !!alt && /^c-\d{4}-\d{2}-\d{2}$/.test(alt.rid);        // Rennen aus den Daten (auch ergänzt): nicht löschen, sondern ausblenden – sonst käme es in der alten Fassung zurück
    const z0 = Number.isInteger(R0.ziel_s) ? R0.ziel_s : null, zh = z0 != null ? Math.floor(z0 / 3600) : "", zm = z0 != null ? Math.floor((z0 % 3600) / 60) : "", zs = z0 != null ? z0 % 60 : "";
    const sportChips = V75().RENNEN.sportarten.map((k) => `<label class="pe-chip"><input type="radio" name="rn-sport" value="${k}"${R0.sport === k ? " checked" : ""}><span>${esc(RN_NAME()[k])}</span></label>`).join("");
    /* V9.99.46 rennen-schritte-1.0 (Silas 12.12.2026, Vorschlag «Rennen eintragen in Schritten»): dieselben Felder, dieselbe Prüfung und Speicherung wie bisher, aber in fünf Schritten: Sportart (mit Strecke), Priorität, Name, Datum, Zielzeit. */
    const SCHRITTE = 5, PRIO_ZEILEN = { A: ["Hauptrennen", "Priorität A"], B: ["Wichtiges Vorbereitungsrennen", "Priorität B"], C: ["Test- oder Spassrennen", "Priorität C"] };
    const prioZeilen = ["A", "B", "C"].map((p) => `<li><button type="button" class="rn-pz" data-rn-p="${p}" aria-pressed="${(R0.prio || "B") === p}"><i class="rn-buchst" aria-hidden="true">${p}</i><span><b>${esc(PRIO_ZEILEN[p][0])}</b><small>${esc(PRIO_ZEILEN[p][1])}</small></span><i class="rn-kreis" aria-hidden="true"></i></button></li>`).join("");
    /* V9.99.108 wettkampf-assistent-1.0 (Befund 6, enduco «Schritt 1 von 7»): oben links die Art des Blatts (klein, grau), oben rechts der Fortschrittsring «Schritt n von 5»; die Frage des Schritts ist die grosse Überschrift. Keine Sprungleiste mehr: «Weiter» und «‹» führen durch die Schritte. */
    const ov = V59().blatt("pe", `<div class="rn-kopf"><h2 id="v59-ov-h" tabindex="-1" class="rn-kopf-t">${alt ? "Rennen ändern" : "Neues Rennen"}</h2><div class="rn-fort" data-rn-fort></div></div>
      ${ausDaten ? `<p class="hint rn-aus-daten">Dieses Rennen steht in deinen Daten. Was du hier einträgst, ergänzt es.</p>` : ""}
      <section class="rn-s" data-rn-s="1"><p class="rn-frage">Welche Sportart?</p><fieldset class="pe-chips"><legend>Sportart</legend>${sportChips}</fieldset>
        <div data-rn-felder>${R0.sport ? rennenFelder(R0.sport, R0) : `<p class="hint">Wähle oben die Sportart.</p>`}</div></section>
      <section class="rn-s" data-rn-s="2" hidden><p class="rn-frage">Wie wichtig ist das Rennen?</p><ul class="v6-aktionen rn-prio">${prioZeilen}</ul>
        <select data-rn-prio hidden aria-hidden="true">${["A", "B", "C"].map((p) => `<option value="${p}"${(R0.prio || "B") === p ? " selected" : ""}>${p} – ${esc(RN_PRIO[p])}</option>`).join("")}</select>
        <p class="hint">Datum und Priorität steuern den Plan: Aufbau, Taper und Erholung richten sich danach.</p></section>
      <section class="rn-s" data-rn-s="3" hidden><p class="rn-frage">Wie heisst das Rennen?</p>
        <label>Name<input type="text" data-rn-name maxlength="60" value="${esc(R0.name || "")}" placeholder="z. B. Ironman 70.3 Musterstadt"></label>
        <label>Kurzname<input type="text" data-rn-short maxlength="20" value="${esc(R0.short || "")}" placeholder="z. B. Musterstadt"></label></section>
      <section class="rn-s" data-rn-s="4" hidden><p class="rn-frage">Wann findet es statt?</p>
        <label>Datum<input type="date" data-rn-date value="${esc(R0.date || "")}"></label>
        <p class="hint">Je früher du das Rennen einträgst, desto mehr Zeit hat der Plan für Aufbau und Taper.</p></section>
      <section class="rn-s" data-rn-s="5" hidden><p class="rn-frage">Welche Zielzeit?</p>
        <fieldset class="pe-chips"><legend>Zielzeit (freiwillig)</legend><div class="pe-daten rn-zeit rn-kacheln"><label>Std<input type="text" inputmode="numeric" data-rz="h" value="${zh}"></label><label>Min<input type="text" inputmode="numeric" data-rz="m" value="${zm}"></label><label>Sek<input type="text" inputmode="numeric" data-rz="s" value="${zs}"></label></div></fieldset>
        <p class="ek-text" data-rn-tempo role="status" aria-live="polite"></p></section>
      <p class="warn-t" data-pef hidden></p>${fuss(`${alt && R0.prio !== "A" ? `<button type="button" class="btn rn-weg" data-rn-weg>${ausDaten ? "Ausblenden" : "Löschen"}</button>` : ""}<button type="button" class="btn primary" data-rn-weiter>Weiter ${ic("weiter", 16)}</button><button type="button" class="btn primary" data-peok hidden>Übernehmen ${ic("haken", 18)}</button>`)}`);
    const zurueck = () => (ausDetail ? rennenDetail(i, rid, zur) : zur ? zur() : rennenBlatt(i));      // V9.99.46: aus dem Rennen-Blatt zurück dorthin; vom Plan aus: «‹» schliesst und kehrt zum Plan zurück, aus den Planeinstellungen: zur Liste
    const wert = (k) => { const e = ov.querySelector(`[data-rf="${k}"]`); return e ? zahlLesen(e.value) : null; };
    const sportNun = () => { const c = ov.querySelector('input[name="rn-sport"]:checked'); return c ? c.value : null; };
    const lesen = () => {
      const sp = sportNun(), r = { sport: sp, name: ov.querySelector("[data-rn-name]").value.trim(), short: ov.querySelector("[data-rn-short]").value.trim(), date: ov.querySelector("[data-rn-date]").value,
        prio: ov.querySelector("[data-rn-prio]").value, ziel_s: zielLesen(ov.querySelector('[data-rz="h"]').value, ov.querySelector('[data-rz="m"]').value, ov.querySelector('[data-rz="s"]').value) };
      if (sp === "triathlon") { r.klasse = ov.querySelector("[data-rf-klasse]") ? ov.querySelector("[data-rf-klasse]").value : "eigen"; r.schwimm_m = wert("schwimm_m"); r.rad_km = wert("rad_km"); r.rad_hm = wert("rad_hm"); r.lauf_km = wert("lauf_km"); r.lauf_hm = wert("lauf_hm"); }
      else if (sp === "schwimm") r.schwimm_m = wert("schwimm_m");
      else if (sp === "ski") { r.hm = wert("hm"); r.km = wert("km"); }
      else if (sp) { r.km = wert("km"); r.hm = wert("hm"); }
      return r;
    };
    const tempo = () => {
      const el = ov.querySelector("[data-rn-tempo]"), r = lesen(), f = r.sport ? V75().rennenPruefen(Object.assign({ rid: "x" }, r)) : "Sportart wählen";
      if (!r.sport || !r.ziel_s) { el.textContent = r.ziel_s ? "" : "Mit einer Zielzeit rechnet die Seite dir das Tempo aus."; return; }
      if (f && /Strecke|Aufstieg|Radstrecke|Laufstrecke|Schwimmstrecke/.test(f)) { el.textContent = "Strecke eintragen, dann siehst du das Zieltempo."; return; }
      const K = V75().rennenKennzahlen(r); el.textContent = K.tempo.length ? "Ziel: " + K.tempo.join(" · ") + "." : "";
    };
    const felderNeu = () => {
      const sp = sportNun(), cur = lesen(); if (!sp) return;
      ov.querySelector("[data-rn-felder]").innerHTML = rennenFelder(sp, Object.assign({}, R0.sport === sp ? R0 : {}, cur, sp === "triathlon" && !cur.klasse ? { klasse: "halb" } : {}));
      if (sp === "triathlon" && ov.querySelector("[data-rf-klasse]")) klasseSetzen(ov.querySelector("[data-rf-klasse]").value, true);
      bindFelder(); tempo();
    };
    const klasseSetzen = (k, nurLeer) => {
      const K = V75().RENNEN.klassen[k]; if (!K) return;
      for (const f of ["schwimm_m", "rad_km", "lauf_km"]) { const e = ov.querySelector(`[data-rf="${f}"]`); if (e && (!nurLeer || e.value === "")) e.value = String(K[f]).replace(".", ","); }
    };
    function bindFelder() {
      ov.querySelectorAll("[data-rf]").forEach((e) => (e.oninput = () => { const sel = ov.querySelector("[data-rf-klasse]"); if (sel && /^(schwimm_m|rad_km|lauf_km)$/.test(e.dataset.rf)) sel.value = "eigen"; tempo(); }));
      const sel = ov.querySelector("[data-rf-klasse]"); if (sel) sel.onchange = () => { klasseSetzen(sel.value, false); tempo(); };
    }
    ov.querySelectorAll('input[name="rn-sport"]').forEach((x) => (x.onchange = felderNeu));
    ov.querySelectorAll("[data-rz]").forEach((x) => (x.oninput = tempo));
    bindFelder(); tempo();
    // ---- Schritte (rennen-schritte-1.0)
    let schritt = 1;
    const hinweis = (t) => { const fe = ov.querySelector("[data-pef]"); fe.textContent = t || ""; fe.hidden = !t; };
    const zeige = (n) => {
      schritt = n;
      ov.querySelectorAll("[data-rn-s]").forEach((e) => { e.hidden = +e.dataset.rnS !== n; });
      const U = 2 * Math.PI * 15;   // Umfang des Rings (Radius 15 im Feld 36 × 36)
      ov.querySelector("[data-rn-fort]").innerHTML = `<span class="rn-fort-t" role="status">Schritt ${n} von ${SCHRITTE}</span><svg class="rn-ring" viewBox="0 0 36 36" aria-hidden="true" focusable="false"><circle class="rn-ring-g" cx="18" cy="18" r="15"/><circle class="rn-ring-v" cx="18" cy="18" r="15" transform="rotate(-90 18 18)" stroke-dasharray="${(U * n / SCHRITTE).toFixed(2)} ${U.toFixed(2)}"/></svg>`;
      ov.querySelector("[data-rn-weiter]").hidden = n >= SCHRITTE; ov.querySelector("[data-peok]").hidden = n < SCHRITTE;
      hinweis(""); tempo();
    };
    /** Meldung zu einem Schritt oder "" (die endgültige Prüfung beim Übernehmen bleibt dieselbe wie bisher). */
    const pruefeSchritt = (n) => {
      const r = lesen();
      if (n === 1) {
        if (!r.sport) return "Sportart wählen.";
        const f = V75().rennenPruefen(Object.assign({}, r, { rid: "x", name: "x", short: "x", date: "2026-01-01", prio: "B", ziel_s: null }));
        return f ? f + "." : "";
      }
      if (n === 3) return !r.name ? "Name eintragen." : !r.short ? "Kurzname eintragen." : "";
      if (n === 4) return !r.date ? "Datum wählen." : "";
      return "";
    };
    const gehe = (n) => {
      if (n < 1 || n > SCHRITTE) return;
      for (let k = schritt; k < n; k++) { const m = pruefeSchritt(k); if (m) { zeige(k); hinweis(m); return; } }
      zeige(n);
    };
    ov.querySelector("[data-rn-weiter]").onclick = () => gehe(schritt + 1);
    ov.querySelectorAll("[data-pe-z]").forEach((b) => (b.onclick = () => (schritt > 1 ? zeige(schritt - 1) : zurueck())));
    ov.querySelectorAll("[data-rn-p]").forEach((b) => (b.onclick = () => {
      ov.querySelector("[data-rn-prio]").value = b.dataset.rnP;
      ov.querySelectorAll("[data-rn-p]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    }));
    zeige(1);
    const speichern = async (neueListe, ok) => {
      const fe = ov.querySelector("[data-pef]");
      if (neueListe.length > V75().RENNEN.max) { fe.textContent = "Höchstens 20 Rennen."; fe.hidden = false; return; }
      ov.querySelectorAll("button").forEach((b) => (b.disabled = true));
      const f = await sichern("pe-rennen", { liste: neueListe }, true);
      if (f) { ov.querySelectorAll("button").forEach((b) => (b.disabled = false)); fe.textContent = f + "."; fe.hidden = false; return; }
      toast(ok);
      if (zur) { zur(); } else rennenBlatt(i);
    };
    const ohneAlt = () => rennenListe().filter((x) => x.rid !== (alt ? alt.rid : null));
    const weg = ov.querySelector("[data-rn-weg]");
    if (weg) { weg.onclick = async () => { if (!(await bestaetigen(ov, { titel: `${alt.name} ${ausDaten ? "ausblenden" : "löschen"}?`, text: ausDaten ? "Der Plan rechnet danach ohne dieses Rennen. Du kannst es später in den Planeinstellungen wieder einblenden." : "Der Plan rechnet danach ohne dieses Rennen. Du kannst es später jederzeit wieder eintragen.", ja: ausDaten ? "Ausblenden" : "Löschen" }))) return; speichern(ohneAlt().concat(ausDaten ? [{ rid: alt.rid, weg: true }] : []), ausDaten ? "Rennen ausgeblendet." : "Rennen gelöscht."); }; }      // V9.99.63: Rückfrage als Blatt (bestaetigen)
    ov.querySelector("[data-peok]").onclick = () => {
      const r = lesen(), fe = ov.querySelector("[data-pef]");
      if (!r.sport) { fe.textContent = "Sportart wählen."; fe.hidden = false; return; }
      r.rid = alt ? alt.rid : "r" + Date.now().toString(36);
      for (const k of Object.keys(r)) if (r[k] == null || r[k] === "") delete r[k];
      if (r.ziel_s == null) delete r.ziel_s;
      const f = V75().rennenPruefen(r);
      if (f) { fe.textContent = f + "."; fe.hidden = false; return; }
      speichern(ohneAlt().concat([r]), alt ? "Rennen gespeichert." : "Rennen hinzugefügt.");
    };
    return ov;
  }
  /** Von aussen (Plan → Rennen): ein Rennen ändern oder ein neues eintragen; «‹» und Speichern schliessen das Blatt. */
  M.rennenEdit = function (rid, nachher, vor) {
    if (!bereit()) return;
    const zu = () => { V59().schliessen(); if (typeof nachher === "function") nachher(); };
    if (rid) rennenDetail(0, rid, zu); else rennenEdit(0, null, zu, vor);      // V9.99.46: ein eingetragenes Rennen zeigt zuerst sein Blatt, ein neues geht gleich in die Schritte
  };
  /** V9.99.63 (Plan → Plan verwalten → Wettkampfplan): die Rennenliste als Blatt; «‹» auf dem ersten Blatt führt mit zurueck() dorthin zurück. */
  M.rennenListe = function (zurueck) {
    if (!bereit() || (U66() && U66().entwurfSperre && U66().entwurfSperre())) return;
    rennenBlatt(0, zurueck);
  };
  /** Von aussen (Plan → Sonderphase): Trainingslager. «‹» auf dem ersten Blatt und Speichern führen mit zurueck() dorthin zurück. */
  M.lager = function (zurueck) {
    if (!bereit() || (U66() && U66().entwurfSperre && U66().entwurfSperre())) return;
    lagerBlatt(0, zurueck);
  };
  /** Von aussen (Plan → Sonderphase): Urlaub. «‹» auf dem ersten Blatt und Speichern führen mit zurueck() dorthin zurück. */
  M.urlaub = function (zurueck) {
    if (!bereit() || (U66() && U66().entwurfSperre && U66().entwurfSperre())) return;
    urlaubBlatt(0, zurueck);
  };
  /** V9.90.0 trainingslager-1.0: Satz zur Zeile «Trainingslager». */
  function lagerSatz(E) {
    const L = (E.lager || []).filter((l) => l.bis >= heute());
    if (!L.length) return "keines – Zeitraum mit mehr Umfang festlegen, die Wochen davor und danach passen sich an";
    const eins = (l) => `${tagLang(l.von)} bis ${tagLang(l.bis)} – ${l.umfang} % Umfang`;
    return L.length === 1 ? `${eins(L[0])}, danach Erholungswoche` : `${L.length} Lager: ${L.map(eins).join(" · ")}`;
  }
  /** V9.99.21 urlaub-1.0: Satz zur Zeile «Urlaub». */
  function urlaubSatz(E) {
    const L = (E.urlaub || []).filter((u) => u.bis >= heute());
    if (!L.length) return "keiner – Zeit ohne Training festlegen, davor und danach plant die Seite wie gewohnt";
    const eins = (u) => `${tagLang(u.von)} bis ${tagLang(u.bis)}`;
    return L.length === 1 ? eins(L[0]) : `${L.length} Urlaube: ${L.map(eins).join(" · ")}`;
  }
  function indoorSatz(E, sport) {
    const p = E.indoor[sport];
    return p ? `${tagLang(p.von)} bis ${tagLang(p.bis)} – ${sport === "rad" ? "Rad-Einheiten auf der Rolle" : "Läufe auf dem Laufband"}`
      : `keine – lege eine Zeit fest, in der ${sport === "rad" ? "deine Rad-Einheiten auf der Rolle" : "deine Läufe auf dem Laufband"} geplant werden`;
  }
  /** Zeile «Basis-Fitness»: Ring = Fitness, die ab der nächsten Woche zählt (eigene oder berechnete vom Montag), darunter der Start der Sportart. */
  function basisZeile(s, BA) {
    const b = BA && BA.ba ? BA.ba[s] : null, d = BA && BA.D ? BA.D[s] : null, fit = b ? b.fitness : d ? d.fitness : null;
    const satz = !b ? `Wie viel Training ${IM_SPORT[s]} dein Körper gewohnt ist`
      : BA.E.start !== "fitness" ? "zurzeit nicht verwendet – Start mit «jetzt» und 20/50/30"
      : b.quelle !== "fitness" ? "zu wenig Training für die Last pro Stunde – Start mit «jetzt» × Anteil"
      : `Start ≈ ${hm(b.h)} pro Woche${b.eigen != null ? " · eigener Wert" : ""}`;
    return zeile(`data-pe="basis" data-sport="${s}"`, ring(s, fit), "Basis-Fitness", satz, "", markeFuer("pe-basis-" + s));
  }
  function seite(i, meldung) {
    seitenNeu(); i = Math.min(i, SEITEN.length - 1);
    const s = SEITEN[i], E = M.einstellungen(), BA = basisAb(kontext());
    if (!E) return;
    let inhalt;
    if (s === "allgemein") {                                              // V7.6.1: wie «Allgemeine Planeinstellungen» bei enduco (Texte eigen)
      const vt = U66() && U66().verfuegbarkeitText ? U66().verfuegbarkeitText() : "";
      const Z = {
        sportart: zeile(`data-pe="sportart"`, ic("flagge", 22), "Sportart", sportartText(E), "", markeFuer("pe-sportart")),
        verf: zeile(`data-pe="verf"`, ic("kalender", 22), "Standardwoche", vt || "Zeit und Sportarten je Wochentag – gilt für jede Woche"),
        verfwoche: zeile(`data-pe="verfwoche"`, ic("kalender", 22), "Einzelne Woche", "Eine Woche von Hand ändern"),
        lang: zeile(`data-pe="lang"`, ic("uhr", 22), "Tage für lange Einheiten", langText(E.lang), "", markeFuer("pe-lang")),
        rennen: zeile(`data-pe="rennen"`, ic("flagge", 22), "Rennen", rennenSatz()),
        lager: zeile(`data-pe="lager"`, ic("zelt", 22), "Trainingslager", lagerSatz(E)),
        urlaub: zeile(`data-pe="urlaub"`, ic("sonne", 22), "Urlaub", urlaubSatz(E)),
        tests: zeile(`data-pe="tests"`, ic("tacho", 22), "Leistungstests", "Testkalender – die Seite schlägt die Termine vor"),
        garmin: zeile(`data-pe="garmin"`, ic("geraet", 22), "Garmin senden", garminText(E), "", markeFuer("pe-garmin")),
      };
      const zeilenAllg = ["sportart", "verf", "verfwoche", "lang", "rennen", "lager", "urlaub", "tests", "garmin"].map((k) => Z[k]).join("");
      /* planliste-schlank-1.0 (Chat 2, enduco «Allgemeine Planeinstellungen»): in der flachen Liste stehen nur die allgemeinen Einstellungen; Rennen, Trainingslager, Urlaub, die Sportarten, Krafttraining
         und Trainingsumfang stehen nur unter «Plan verwalten» (jedes nur an einem Ort). Die Folge «Schritt für Schritt» zeigt weiter alle Zeilen. */
      const zeilenListe = ["sportart", "verf", "verfwoche", "lang", "tests", "garmin"].map((k) => Z[k]).join("");
      if (FLOW.liste) {                                                    // V9.99.14: flache Liste – jede Zeile öffnet ihr Blatt, Änderungen sammeln sich bis «Plan aktualisieren»
        inhalt = `<div class="blatt-titel">${ic("regler", 34)}<h2 id="v59-ov-h" tabindex="-1">Planeinstellungen</h2>
            <p class="sub">Tippe eine Zeile an. Änderungen sammeln sich hier – der Plan rechnet erst mit «Plan aktualisieren» neu.</p></div>${meldungHTML(meldung)}
          <ul class="v6-aktionen pe-liste pv-liste">${zeilenListe}</ul>
          <p class="hint">Die Standardwoche gilt für jede Woche; unter «Einzelne Woche» änderst du eine Woche von Hand (einen Tag auch im Tagesblatt). Die Tage für lange Einheiten gelten ab der nächsten Woche.
            Beides sind Grenzen und Wünsche für den Vorschlag – was nicht passt, wird gemeldet, nie still verschoben. Die Wochen gelten sofort.</p>
          <p class="pe-assi"><button type="button" class="btn" data-pe-assi>Schritt für Schritt durchgehen</button></p>`;
      } else inhalt = `<div class="blatt-titel">${ic("regler", 34)}<h2 id="v59-ov-h" tabindex="-1">Allgemein</h2>
          <p class="sub">Wofür du trainierst und wann du trainieren kannst.</p></div>${meldungHTML(meldung)}
        <ul class="v6-aktionen pe-liste">
          ${zeilenAllg}</ul>
        <p class="hint">Die Standardwoche gilt für jede Woche; unter «Einzelne Woche» änderst du eine Woche von Hand (einen Tag auch im Tagesblatt). Die Tage für lange Einheiten gelten ab der nächsten Woche.
          Beides sind Grenzen und Wünsche für den Vorschlag – was nicht passt, wird gemeldet, nie still verschoben.</p>`;
    } else if (s === "lauf" || s === "rad") {
      inhalt = `<div class="blatt-titel"><span class="pe-sp gross" style="--sp:var(--sp-${s})">${V6().sportIcon(s, 34)}</span><h2 id="v59-ov-h" tabindex="-1">${esc(TITEL[s])}</h2>
          <p class="sub">Was dein Plan ${esc(IM_SPORT[s])} berücksichtigt.</p></div>${meldungHTML(meldung)}
        <ul class="v6-aktionen pe-liste pv-liste">
          ${basisZeile(s, BA)}
          ${zeile(`data-pe="indoor" data-sport="${s}"`, ic("drinnen", 22), "Indoor-Phase", indoorSatz(E, s), "", markeFuer("pe-indoor-" + s))}</ul>`;
    } else if (s === "schwimm") {
      const S = E.schwimm, pool = S.pool || (window.SWUI && window.SWUI.becken ? window.SWUI.becken() : 25);
      inhalt = `<div class="blatt-titel"><span class="pe-sp gross" style="--sp:var(--sp-schwimm)">${V6().sportIcon("schwimm", 34)}</span><h2 id="v59-ov-h" tabindex="-1">Schwimmen</h2>
          <p class="sub">Was dein Plan im Schwimmen berücksichtigt.</p></div>${meldungHTML(meldung)}
        <ul class="v6-aktionen pe-liste pv-liste">
          ${basisZeile("schwimm", BA)}
          ${zeile(`data-pe="equipment"`, ic("geraet", 22), "Schwimm-Equipment", S.hilfsmittel.length ? S.hilfsmittel.map((k) => HM_NAME[k].replace(" (Kickboard)", "")).join(", ") : "keine Hilfsmittel")}
          ${zeile(`data-pe="pool"`, ic("becken", 22), "Standard-Bahnlänge", S.pool ? "für deine Schwimm-Einheiten; je Einheit änderbar" : "noch nicht festgelegt – bisher wie dein Gerät bzw. deine Enduco-Workouts", `${pool} m`)}
          ${zeile(`data-pe="neo"`, ic("schwimm", 22), "Tempo im Neopren", S.neo_s ? "für die Schwimmzeit der Rennstrategie" : "noch nicht eingetragen – die Strategie rechnet mit der CSS ohne Neopren", S.neo_s ? neoText(S.neo_s) : "–")}
          <li class="pe-schalter-z"><label>${ic("technik", 22)}<span><b>Anfänger-Modus</b><small>Kürzere Wiederholungen, längere Pausen, nur einfache Übungen</small></span>
            <input type="checkbox" role="switch" data-pe-anf${S.anfaenger ? " checked" : ""}><i class="pe-schalter" aria-hidden="true"></i></label></li>
          ${zeile(`data-pe="stile"`, ic("schwimm", 22), "Stile", SW() ? SW().stileText(S.stile) : "Kraul")}
          ${zeile(`data-pe="kurs"`, ic("kalender", 22), "Schwimmkurs (Dienstag)", kursText(S))}</ul>`;
    } else if (s === "kraft") {
      const K = E.kraft, D = V76(), ab = V64().addDays(V64().montag(heute()), 7), AUS = D ? D.ausnahmen(E, ab) : [];
      const ausText = (a) => (a.aus ? "ausgelassen" : `am ${D.TAGE[wtVon(a.tag) - 1]}${a.uhrzeit ? " " + a.uhrzeit : ""}`);
      inhalt = `<div class="blatt-titel"><span class="pe-sp gross" style="--sp:var(--fg)">${ic("kraft", 34)}</span><h2 id="v59-ov-h" tabindex="-1">Krafttraining</h2>
          <p class="sub">Einmal pro Woche – zusätzlich zu Schwimmen, Rad und Laufen.</p></div>${meldungHTML(meldung)}
        <ul class="v6-aktionen pe-liste">
          ${zeile(`data-pe="kraft"`, ic("kalender", 22), "Termin", K.aktiv ? (D ? D.text(K) : "jede Woche") : "kein Krafttraining eingeplant", "")}
          ${K.aktiv ? zeile(`data-pe="kraft"`, ic("notiz", 22), "Übungen", K.notiz ? K.notiz : "noch keine Notiz – für dich, die Seite plant keine Übungen", "") : ""}
          ${AUS.map((a) => zeile(`data-pe="kraftwoche" data-mo="${a.mo}"`, ic("ausnahme", 22), `Woche vom ${tagLang(a.mo)}`, `nur diese Woche: ${ausText(a)}`, "")).join("")}</ul>
        <p class="hint">${esc(D ? D.VERSIONS.kraft : "kraft-plan")}: zählt nicht zu den Wochenstunden Schwimmen, Rad, Laufen, wirkt aber als Last in TL ≈, Fitness und Form und belegt seine Zeit am Tag; danach sind die Beine 48 Stunden belastet (keine harte Rad- oder Laufeinheit).
          Am Tag danach steht keine harte Rad- oder Laufeinheit; nicht am Tag eines Tests und nicht am Vortag, nicht in Rennwochen; in Erholungswochen und im Taper kürzer.
          Nach Garmin geht es nicht. Eine einzelne Woche verschiebst oder lässt du auf der Seite der Einheit aus.</p>`;
    } else {
      const st = FLOW.entwurf != null ? FLOW.entwurf : E.steigerung, start = FLOW.entwurfStart || BA.E.start;
      inhalt = `<div class="blatt-titel">${ic("trend", 34)}<h2 id="v59-ov-h" tabindex="-1">Trainingsumfang</h2>
          <p class="sub">Lege fest, womit dein Plan beginnt und wie schnell dein Umfang bis zur Spitzenwoche steigt – ${E.sportart === "rad" ? "nur Rad" : E.sportart === "lauf" ? "nur Laufen" : "für Schwimmen, Rad und Laufen"}.</p></div>${meldungHTML(meldung)}
        <div class="pe-start" role="radiogroup" aria-label="Start des Plans">${[["fitness", "Basis-Fitness", E.sportart === "triathlon" ? "je Sportart aus deinem Training" : "aus deinem Training"],
          ["aufteilung", E.sportart === "triathlon" ? "«jetzt» 20/50/30" : "«jetzt»", E.sportart === "triathlon" ? "wie bisher" : "Median deiner 8 Wochen"]].map(([k, t, u]) =>
          `<button type="button" role="radio" aria-checked="${k === start}" data-pes="${k}"><b>${t}</b><small>${u}</small></button>`).join("")}</div>
        <div class="pe-legende"><span><i class="l"></i>Trainingsumfang</span><span><i class="b"></i>Bereich 50–150 %</span></div>
        <div class="pe-kurve" data-pek></div>
        <div class="pe-wert" data-pewb><b data-pew></b><span><i aria-hidden="true"></i><em data-pel></em></span></div>
        <div class="pe-regler"><input type="range" min="${V75().STEIGERUNG.min}" max="${V75().STEIGERUNG.max}" step="${V75().STEIGERUNG.schritt}" value="${st}" data-per aria-label="Steigerung in Prozent"></div>
        <p class="pe-text" data-pet></p>
        <p class="hint">${esc(V75().VERSIONS.basis)}: Start mit der Basis-Fitness = je Sportart 7 × Fitness ÷ Trainingslast pro Stunde (deine 8 Wochen), der Umfang, bei
          dem die Fitness gleich bleibt; mit «jetzt» = Median deiner 8 Wochen, aufgeteilt 20/50/30. ${esc(V75().VERSIONS.steigerung)} (eigene Festlegung): Jede Sportart geht von ihrem Start zu ihrem Anteil an der Spitzenwoche (Schwimmen 20, Rad 50, Laufen 30 %).
          100 % = gleichmässig bis zur Woche vor dem Taper (der Vorschlag wie bisher), mehr = früher an der Spitze, weniger = darunter. Die Linie zeigt die Belastungswochen;
          Erholungswochen (65 %), Taper, B-Rennen, deine Verfügbarkeit und der Aufbau-Check Laufen gelten wie bisher. Bei enduco ist der höchste Wert etwa 10 % mehr Umfang pro
          Woche; hier ist das die feste Obergrenze. Die Spitzenwoche stellst du unter Plan → Wochenstunden ein.</p>
        <p class="warn-t" data-pef hidden></p>`;
    }
    const letzte = i === SEITEN.length - 1;
    const bn = M.entwurfAnzahl();
    const liste = FLOW.liste, ueber = liste && i === 0;
    if (ueber) { FLOW.entwurf = null; FLOW.entwurfStart = null; }                       // V9.99.14: flache Liste (ueber = die Liste selbst, sonst ein Blatt daraus)
    const entwurfHTML = bn && !liste ? `<div class="pe-entwurf" role="status">${M.entwurfMarke()}<span>${bn === 1 ? "1 Änderung wartet" : bn + " Änderungen warten"} auf den Plan.</span>
        <div class="pe-entwurf-k"><button type="button" class="btn" data-pe-rueck>Änderungen rückgängig machen</button><button type="button" class="btn primary" data-pe-akt>Plan aktualisieren</button></div></div>` : "";
    // Fuss: in der Liste mit Änderungen zuerst der Satz «Du hast n Änderungen vorgenommen …» und «Änderungen rückgängig machen», rechts «Plan aktualisieren»
    const fussText = ueber && bn ? `<div class="pe-fuss-text" role="status"><p>Du hast ${bn === 1 ? "1 Änderung" : bn + " Änderungen"} vorgenommen${wartetAusserhalb().length ? ", davon unter «Plan verwalten»: " + wartetAusserhalb().join(", ") : ""}. Du kannst weitere machen, bevor der Plan neu rechnet.</p>
        <button type="button" class="pe-fuss-link" data-pe-rueck>Änderungen rückgängig machen</button></div>` : "";
    const zurLabel = i === 0 ? (FLOW.zurueck ? "Zurück" : "Schliessen") : liste ? "Zurück zur Liste" : `Zurück zu ${esc(TITEL[SEITEN[i - 1]])}`;
    const hauptKnopf = ueber ? (bn ? `<button type="button" class="btn primary gross" data-pe-akt>Plan aktualisieren ${ic("haken", 18)}</button>` : "")
      : liste && !letzte ? `<button type="button" class="btn primary gross" data-pe-liste>Fertig ${ic("haken", 18)}</button>`
      : letzte ? `<button type="button" class="btn primary gross" data-pe-fertig>Fertig ${ic("haken", 18)}</button>` : `<button type="button" class="btn primary" data-pe-weiter>Weiter ${ic("weiter", 18)}</button>`;
    const ov = V59().blatt("pe", `${ueber ? "" : kopf(i)}${entwurfHTML}${inhalt}
      <div class="blatt-fuss${fussText ? " pe-fuss" : ""}">${fussText}<button type="button" class="btn-zurueck" data-pe-zur aria-label="${zurLabel}">${ic("zurueck", 22)}</button>${hauptKnopf}</div>`);
    ov.querySelector("[data-pe-zur]").onclick = () => {
      if (s === "umfang") { FLOW.entwurf = +ov.querySelector("[data-per]").value; const g = ov.querySelector('[data-pes][aria-checked="true"]'); if (g) FLOW.entwurfStart = g.dataset.pes; }
      if (i > 0 && FLOW.direkt && FLOW.zurueck) FLOW.zurueck(); else if (i > 0) seite(liste ? 0 : i - 1); else if (FLOW.assi) { FLOW.liste = true; FLOW.assi = false; seite(0); } else if (FLOW.zurueck) FLOW.zurueck(); else V59().schliessen();
    };
    const li = ov.querySelector("[data-pe-liste]"); if (li) li.onclick = () => (FLOW.direkt && FLOW.zurueck ? FLOW.zurueck() : seite(0));
    const assi = ov.querySelector("[data-pe-assi]"); if (assi) assi.onclick = () => { FLOW.liste = false; FLOW.assi = true; seite(0); };
    ov.querySelectorAll("[data-pe]").forEach((b) => (b.onclick = () => unterBlatt(b.dataset.pe, b.dataset.sport || b.dataset.mo, i)));
    const rueck = ov.querySelector("[data-pe-rueck]"), akt = ov.querySelector("[data-pe-akt]");
    if (rueck) rueck.onclick = () => { M.entwurfVerwerfen(); seite(i, "Änderungen rückgängig gemacht."); };
    if (akt) akt.onclick = async () => {
      akt.disabled = true; if (rueck) rueck.disabled = true;
      const n = M.entwurfAnzahl(), f = await M.planAktualisieren();
      if (f) { akt.disabled = false; if (rueck) rueck.disabled = false; const p = ov.querySelector(".pe-meldung"); if (p) { p.textContent = f; p.hidden = false; } return; }
      seite(i, n === 1 ? "Plan aktualisiert – 1 Änderung übernommen." : `Plan aktualisiert – ${n} Änderungen übernommen.`);
    };
    const anf = ov.querySelector("[data-pe-anf]");
    if (anf) anf.onchange = async () => {
      anf.disabled = true;
      const f = await schwimmSpeichern(E, { anfaenger: anf.checked });
      if (f) { anf.checked = !anf.checked; anf.disabled = false; const p = ov.querySelector(".pe-meldung"); if (p) { p.textContent = f; p.hidden = false; } return; }
      seite(i, (anf.checked ? "Anfänger-Modus an" : "Anfänger-Modus aus") + ". Vorgemerkt – «Plan aktualisieren» übernimmt es.");
    };
    if (letzte) umfangBinden(ov, BA.E); else { const w = ov.querySelector("[data-pe-weiter]"); if (w) w.onclick = () => seite(i + 1); }
  }
  /** Trainingsumfang: Start und Steigerung live in der Kurve; «Fertig ✓» speichert, was sich geändert hat (gilt ab der nächsten Woche). */
  function umfangBinden(ov, E) {
    const inp = ov.querySelector("[data-per]");
    const g0 = ov.querySelector('[data-pes][aria-checked="true"]');
    let start = g0 ? g0.dataset.pes : E.start;
    const zeig = () => {
      const v = +inp.value, X = M.plan({ start, steigerung: v }), st = M.stufe(v);
      ov.querySelector("[data-pew]").textContent = `${v} %`;
      ov.querySelector("[data-pel]").textContent = stufeText(v);
      const box = ov.querySelector(".te-box") || ov; box.style.setProperty("--stufe", `var(${st.farbe})`);   // Punkt und Griff in der Farbe des Bereichs
      inp.setAttribute("aria-valuetext", `${v} %, ${stufeText(v)}`);
      ov.querySelector("[data-pek]").innerHTML = X ? kurve(X) : `<p class="hint">Ohne Hauptrennen keine Saison – die Steigerung wirkt erst mit einem Rennen.</p>`;
      ov.querySelector("[data-pet]").textContent = X ? verlaufText(X, v) : "";
    };
    inp.oninput = zeig; zeig();
    ov.querySelectorAll("[data-pes]").forEach((b) => (b.onclick = () => {
      start = b.dataset.pes; FLOW.entwurfStart = start;
      ov.querySelectorAll("[data-pes]").forEach((x) => x.setAttribute("aria-checked", String(x.dataset.pes === start)));
      zeig();
    }));
    ov.querySelector("[data-pe-fertig]").onclick = async (ev) => {
      const v = +inp.value, b = ev.currentTarget, L = [];
      if (start !== E.start) L.push(["pe-start", { art: start }]);
      if (v !== E.steigerung) L.push(["pe-steigerung", { wert: v }]);
      if (!L.length && !M.entwurfAnzahl()) { if (FLOW.liste) { if (FLOW.direkt && FLOW.zurueck) FLOW.zurueck(); else seite(0); } else V59().schliessen(); return; }
      b.disabled = true;
      for (const [id, felder] of L) {
        const f = await sichern(id, felder);
        if (f) { b.disabled = false; const p = ov.querySelector("[data-pef]"); p.textContent = f; p.hidden = false; return; }
      }
      // V9.99.14: in der flachen Liste ist «Fertig» nur Zurück zur Liste – die Änderung wartet dort («Geändert»), erst «Plan aktualisieren» rechnet neu
      if (FLOW.liste) { FLOW.entwurf = null; FLOW.entwurfStart = null; if (FLOW.direkt && FLOW.zurueck) { FLOW.zurueck(); return; } seite(0, L.length ? "Trainingsumfang vorgemerkt – «Plan aktualisieren» übernimmt ihn." : ""); return; }
      // «Fertig» = Plan aktualisieren: alle gesammelten Änderungen der Folge werden übernommen
      const n = M.entwurfAnzahl(), f2 = await M.planAktualisieren();
      if (f2) { b.disabled = false; const p = ov.querySelector("[data-pef]"); p.textContent = f2; p.hidden = false; return; }
      V59().schliessen();
      toast(L.length ? `Plan aktualisiert (${n} ${n === 1 ? "Änderung" : "Änderungen"}). ${start === "fitness" ? "Start aus deiner Basis-Fitness" : "Start mit «jetzt» und 20/50/30"}, Steigerung ${v} % (${stufeText(v)}) – gilt ab der nächsten Woche.`
        : `Plan aktualisiert (${n} ${n === 1 ? "Änderung" : "Änderungen"}).`);
    };
  }

  /* ---------- Unterblätter (zurück = dieselbe Seite der Folge) ---------- */
  const fuss = (haupt) => `<div class="blatt-fuss"><button type="button" class="btn-zurueck" data-pe-z aria-label="Zurück ohne zu speichern">${ic("zurueck", 22)}</button>${haupt || ""}</div>`;
  const okKnopf = () => `<button type="button" class="btn primary" data-peok>Übernehmen ${ic("haken", 18)}</button>`;
  function unterBlatt(art, sport, i) {
    if (!bereit()) return;
    if (art === "verfwoche") { if (U66() && U66().verfuegbarkeitWoche) U66().verfuegbarkeitWoche(() => seite(i), window.V92UI && window.V92UI.startWoche ? window.V92UI.startWoche() : null); return; }   // V9.74.0 zwei-felder-1.0
    if (art === "verf") { if (U66() && U66().verfuegbarkeitWoche) U66().verfuegbarkeitWoche(() => seite(i), null, { standard: true }); return; }   // V7.6.1 verfuegbarkeit-1.1; V9.2 «Woche einstellen», jede Woche so
    if (art === "tests") { V59().schliessen(); if (window.APP && window.APP.showTab) window.APP.showTab("plan-tests"); else location.hash = "#plan-tests"; return; }
    const ov = art === "basis" ? basisBlatt(sport, i) : art === "indoor" ? indoorBlatt(sport, i) : art === "rennen" ? rennenBlatt(i) : art === "lager" ? lagerBlatt(i) : art === "urlaub" ? urlaubBlatt(i) : art === "equipment" ? equipmentBlatt(i) : art === "pool" ? poolBlatt(i) : art === "neo" ? neoBlatt(i) : art === "stile" ? stileBlatt(i)
      : art === "kraft" ? kraftBlatt(i) : art === "kraftwoche" ? kraftWocheBlatt(sport, i) : art === "lang" ? langBlatt(i) : art === "kurs" ? kursBlatt(i)
      : art === "sportart" ? sportartBlatt(i) : art === "garmin" ? garminBlatt(i) : null;
    if (!ov) return;
    ov.querySelectorAll("[data-pe-z]").forEach((b) => (b.onclick = () => seite(i)));
  }
  /** Speichern und zurück auf die Seite der Folge – oder, mit zur (Blatt direkt geöffnet, z. B. aus dem Tagesblatt), Meldung unten und zur(). */
  async function speichernUnd(ov, i, id, felder, ok, zur, sofort) {
    const gleich = sofort != null ? !!sofort : !!zur;
    ov.querySelectorAll("button").forEach((b) => (b.disabled = true));
    const f = await sichern(id, felder, gleich);
    if (!f && !gleich) ok = String(ok).replace(/\.$/, "") + ". Vorgemerkt – «Plan aktualisieren» übernimmt es.";
    if (f) { ov.querySelectorAll("button").forEach((b) => (b.disabled = false)); const p = ov.querySelector("[data-pef]"); if (p) { p.textContent = f; p.hidden = false; } return; }
    if (zur) { toast(ok); zur(); } else seite(i, ok);
  }
  /** Basis-Fitness einer Sportart: berechnet (Stand Montag) oder eigener Wert mit Regler; live der Start daraus (basis-1.1). */
  function basisBlatt(sport, i) {
    const K = kontext(), BA = basisAb(K), D = BA.D && BA.D[sport] ? BA.D[sport] : {}, Ejetzt = M.einstellungen();
    const eigen = isNum(Ejetzt.basis[sport]) ? Ejetzt.basis[sport] : null, ber = isNum(D.fitness) ? D.fitness : null, am = Ejetzt.stand["pe-basis-" + sport];
    const wert0 = eigen != null ? eigen : ber != null ? Math.round(ber) : 0;
    const max = Math.min(V75().FIT_MAX, Math.max(50, 10 * Math.ceil((2 * Math.max(ber || 0, eigen || 0, 1)) / 10)));
    const lastText = sport === "rad" && C.D.config && /^last-2/.test(C.D.config.load_model || "") ? "mit deiner LT2 bzw. nach Puls, last-2.1" : "wie von Garmin geliefert";
    const t1 = `Die Fitness ist das 42-Tage-Mittel deiner Trainingslast ${esc(IM_SPORT[sport])} (Last ${esc(lastText)}), wie ${esc(window.FK ? window.FK.VERSIONS.pmc : "pmc")}, nur mit dieser Sportart, Stand Montag ${tagKurz(BA.mo)} `
      + `(bis zum Sonntag davor) – so ändert sich eine Woche unter der Woche nicht. Bei enduco heisst das «Base Fitnesslevel»; dort wird die Last etwas anders gerechnet.`;
    const t2 = isNum(D.tl_h) ? `Last pro Stunde ${esc(IM_SPORT[sport])}: ${komma(D.tl_h)} (${window.ZEIT.std(D.h)} in den ${D.wochen} Wochen vor dem Montag).`
      : `Für die Last pro Stunde fehlt Training ${esc(IM_SPORT[sport])} (weniger als 1 h in 52 Wochen): diese Sportart beginnt mit «jetzt» × Anteil.`;
    const ov = V59().blatt("pe", `<div class="blatt-titel"><span data-pefring>${ring(sport, wert0, true)}</span><h2 id="v59-ov-h" tabindex="-1">Basis-Fitness ${esc(SPORT_NAME[sport])}</h2>
        <p class="sub">Wie viel Training ${esc(IM_SPORT[sport])} dein Körper gewohnt ist.</p></div>
      <div class="pe-fit"><button type="button" class="btn" data-pefm aria-label="1 weniger">−</button>
        <input type="range" min="0" max="${max}" step="1" value="${wert0}" data-pefr aria-label="Basis-Fitness ${esc(SPORT_NAME[sport])}">
        <button type="button" class="btn" data-pefp aria-label="1 mehr">+</button></div>
      <p class="pe-text" data-pefs role="status" aria-live="polite"></p>
      <p class="ek-text">${t1}</p>
      <p class="ek-text">${t2}</p>
      <p class="hint">${esc(V75().VERSIONS.basis)} (Variante A): Start der Sportart = 7 × Fitness ÷ Last pro Stunde = der Umfang, bei dem die Fitness gleich bleibt (höchstens 30 h).
        Ein eigener Wert gilt ab der nächsten Woche, bis du ihn zurücksetzt.${BA.E.start !== "fitness" ? " Zurzeit beginnt dein Plan mit «jetzt» und 20/50/30 (Trainingsumfang); dein Wert zählt, sobald dort «Basis-Fitness» gewählt ist." : ""}</p>
      <p class="warn-t" data-pef hidden></p>${fuss(`${eigen != null ? `<button type="button" class="btn" data-pe-ber>Zurück auf berechnet</button>` : ""}${okKnopf()}`)}`);
    const inp = ov.querySelector("[data-pefr]");
    const zeig = () => {
      // auf dem berechneten Wert mit der ungerundeten Fitness rechnen (wie der Plan), sonst mit dem gewählten Wert
      const v = +inp.value, fit = eigen == null && ber != null && v === Math.round(ber) ? ber : v;
      const h = isNum(D.tl_h) ? Math.min(V75().BASIS_MAX, (7 * fit) / D.tl_h) : null;
      ov.querySelector("[data-pefring]").innerHTML = ring(sport, v, true);
      inp.setAttribute("aria-valuetext", String(v));
      const her = eigen != null && v === eigen ? `Eigener Wert${am ? ` seit ${tagLang(String(am).slice(0, 10))}` : ""}${ber != null ? ` (berechnet: ${Math.round(ber)})` : ""}.`
        : ber != null && v === Math.round(ber) ? `Berechnet aus deinem Training (Stand Montag ${tagKurz(BA.mo)}).` : `Eigener Wert${ber != null ? ` (berechnet: ${Math.round(ber)})` : ""}.`;
      ov.querySelector("[data-pefs]").textContent = `${her} ${h != null ? `Start ≈ ${hm(h)} pro Woche (7 × ${komma(fit)} ÷ ${komma(D.tl_h)}).` : ""}`;
    };
    inp.oninput = zeig;
    ov.querySelector("[data-pefm]").onclick = () => { inp.value = Math.max(0, +inp.value - 1); zeig(); };
    ov.querySelector("[data-pefp]").onclick = () => { inp.value = Math.min(max, +inp.value + 1); zeig(); };
    zeig();
    const ab = tagLang(BA.ab);
    ov.querySelector("[data-peok]").onclick = () => {
      const v = +inp.value;
      if (eigen != null ? v === eigen : ber != null && v === Math.round(ber)) { seite(i); return; }
      speichernUnd(ov, i, "pe-basis-" + sport, { wert: v }, `Basis-Fitness ${SPORT_NAME[sport]} ${v} – gilt ab der Woche vom ${ab}.`);
    };
    const zur = ov.querySelector("[data-pe-ber]");
    if (zur) zur.onclick = () => speichernUnd(ov, i, "pe-basis-" + sport, { wert: null }, `Basis-Fitness ${SPORT_NAME[sport]} wieder berechnet – gilt ab der Woche vom ${ab}.`);
    return ov;
  }
  /** V9.92.0 trainingslager-1.1: Liste der Lager (wie bei den Rennen). Ohne Lager gleich das Eingabeblatt. */
  function lagerBlatt(i, aussen) {
    const L = M.einstellungen().lager || [];
    if (!L.length) return lagerEdit(i, null, aussen || (() => seite(i)), aussen);
    const liste = () => (aussen ? lagerBlatt(i, aussen) : unterBlatt("lager", null, i));
    const zeilen = L.map((l, k) => `<li><button type="button" data-lg="${k}"><span><b>${esc(tagLang(l.von))} bis ${esc(tagLang(l.bis))}</b><small>${l.umfang} % Umfang${l.bis < heute() ? " · vorbei" : ""}</small></span>${pfeil()}</button></li>`).join("");
    const ov = V59().blatt("pe", `<div class="blatt-titel">${ic("flagge", 34)}<h2 id="v59-ov-h" tabindex="-1">Trainingslager</h2>
        <p class="sub">Zeiten mit mehr Training: Der Plan hebt den Umfang an, gibt allen Sportarten Zeit und plant danach eine Erholungswoche.</p></div>
      <div class="rn-add"><button type="button" class="btn" data-lg-neu${L.length >= V75().LAGER.max ? " disabled" : ""}>Hinzufügen ${ic("plus", 18)}</button></div>
      <ul class="v6-aktionen pe-liste pe-text">${zeilen}</ul>
      <p class="hint">${esc(V75().VERSIONS.lager)}: höchstens ${V75().LAGER.max} Lager, ohne Überschneidung.</p>${fuss("")}`);
    ov.querySelectorAll("[data-lg]").forEach((b) => (b.onclick = () => lagerDetail(i, +b.dataset.lg, liste, aussen)));
    ov.querySelector("[data-lg-neu]").onclick = () => lagerEdit(i, null, liste, aussen);
    if (aussen) ov.querySelectorAll("[data-pe-z]").forEach((b) => (b.onclick = aussen));
    return ov;
  }
  /** V9.99.63 lager-detail-1.0 (wie enduco-Bild «Trainingslager»): ein Lager mit Start, Ende, Mini-Kalender (Wochen mit Lagertagen, Lagerwoche n, Erholungswoche danach) und der Hauptphase, in der es liegt.
   *  Die Wochenarten kommen aus V75.lagerWochen (so rechnet die Planung); «Bearbeiten» öffnet das Eingabeblatt. */
  function lagerDetail(i, k, zur, aussen) {
    const l = (M.einstellungen().lager || [])[k];
    if (!l) return lagerBlatt(i, aussen);
    const mo1 = V64().montag(l.von), mo2 = V64().montag(l.bis), K = kontext(), SW = K && K.S && Array.isArray(K.S.wochen) ? K.S.wochen : [];
    const nTage = Math.round((new Date(l.bis) - new Date(l.von)) / 864e5) + 1, letzte = nTage >= V75().LAGER.erholung_ab_tage ? V64().addDays(mo2, 7) : mo2;
    const phaseAm = (mo) => { const w = SW.find((x) => x.woche === mo); return w ? w.phase : ""; };
    const mos = []; for (let mo = mo1; mo <= letzte; mo = V64().addDays(mo, 7)) mos.push(mo);
    const LW = V75().lagerWochen(mos.map((mo) => ({ woche: mo, phase: phaseAm(mo), erholung: false })), [l]);
    const wochen = mos.map((mo) => {
      const I = LW.info.get(mo), tage = Array.from({ length: 7 }, (_, d) => V64().addDays(mo, d));
      const zahlen = tage.map((t) => `<span class="lg-t${t === heute() ? " heute" : ""}">${+t.slice(8)}</span>`).join("");
      let balken = "";
      if (I && I.art === "lager") balken = `<span class="lg-bar" style="grid-column:${tage.indexOf(I.von) + 1} / ${tage.indexOf(I.bis) + 2}">${ic("zelt", 14)}<span>${I.rennen ? "Rennwoche" : "Lagerwoche " + I.nr}</span></span>`;
      else if (I && I.art === "nach") balken = `<span class="lg-bar nach" style="grid-column:1 / 8"><span>Erholungswoche</span></span>`;
      return `<div class="lg-w" role="group" aria-label="Woche vom ${esc(tagLang(mo))}">${zahlen}${balken}</div>`;
    }).join("");
    const iL = SW.findIndex((x) => x.woche === mo1), ph = iL >= 0 ? SW[iL].phase : "";
    let hauptphase = "";
    if (ph) {
      let a = iL, e = iL; while (a > 0 && SW[a - 1].phase === ph) a--; while (e < SW.length - 1 && SW[e + 1].phase === ph) e++;
      hauptphase = `<div class="lg-phase"><small>HAUPTPHASE</small><b>${esc(ph)}</b><span>${e - a + 1} Wo. · ${esc(datumKurz(SW[a].woche))} – ${esc(datumKurz(V64().addDays(SW[e].woche, 6)))}</span>
        <p>Das Lager liegt in dieser Phase. In den Lagerwochen hebt der Plan den Umfang an; die Ziele der Phase bleiben dieselben.</p></div>`;
    }
    const ov = V59().blatt("pe", `<div class="blatt-titel">${ic("zelt", 34)}<h2 id="v59-ov-h" tabindex="-1">Trainingslager</h2>
        <p class="sub">${esc(datumKurz(l.von))} – ${esc(datumKurz(l.bis))}</p></div>
      <div class="pe-zeilen">
        <div class="pe-zl st">${ic("kalender", 20)}<span class="pe-zl-n">Start</span><span class="pe-zl-w">${esc(datumKurz(l.von))}</span></div>
        <div class="pe-zl st">${ic("kalender", 20)}<span class="pe-zl-n">Ende</span><span class="pe-zl-w">${esc(datumKurz(l.bis))}</span></div>
        <div class="pe-zl st">${ic("regler", 20)}<span class="pe-zl-n">Umfang</span><span class="pe-zl-w">${l.umfang} %</span></div>
      </div>
      <div class="lg-kal" data-lg-kal>${wochen}</div>${hauptphase}
      ${fuss(`<button type="button" class="btn primary" data-lg-bearb>Bearbeiten ${ic("stift", 18)}</button>`)}`);
    ov.querySelectorAll("[data-pe-z]").forEach((b) => (b.onclick = zur));
    ov.querySelector("[data-lg-bearb]").onclick = () => lagerEdit(i, k, () => lagerDetail(i, k, zur, aussen), aussen);
    return ov;
  }
  /** Ein Lager eintragen (k = null) oder ändern: Zeitraum, Umfang, Wirkung auf die Wochen (Vorschau aus V75.lagerWochen). zur = was «‹» tut. */
  function lagerEdit(i, k, zur, aussen) {
    const E = M.einstellungen(), alle = E.lager || [], p = k == null ? null : alle[k] || null, U = V75().LAGER.umfang, wahl = [];
    for (let u = U.min; u <= U.max; u += U.schritt) wahl.push(u);
    const ov = V59().blatt("pe", `<div class="blatt-titel">${ic("zelt", 34)}<h2 id="v59-ov-h" tabindex="-1">Trainingslager</h2>
        <p class="sub">Eine Zeit mit mehr Training: Der Plan hebt den Umfang an, gibt allen Sportarten Zeit und plant danach eine Erholungswoche.</p></div>
      <div class="pe-zeilen">
        <label class="pe-zl">${ic("kalender", 20)}<span class="pe-zl-n">Start</span><span class="pe-zl-w" data-zl-w></span>${pfeil()}<input type="date" data-pev aria-label="Start" value="${esc(p ? p.von : heute())}"></label>
        <label class="pe-zl">${ic("kalender", 20)}<span class="pe-zl-n">Ende</span><span class="pe-zl-w" data-zl-w></span>${pfeil()}<input type="date" data-peb aria-label="Ende" value="${esc(p ? p.bis : "")}"></label>
        <label class="pe-zl">${ic("regler", 20)}<span class="pe-zl-n">Umfang</span><span class="pe-zl-w" data-zl-w></span>${pfeil()}<select data-peu aria-label="Umfang">${wahl.map((u) => `<option value="${u}"${(p ? p.umfang : U.standard) === u ? " selected" : ""}>${u} %</option>`).join("")}</select></label>
      </div>
      <div class="pe-karte"><p data-pe-wirkung></p></div>
      <p class="hint">${esc(V75().VERSIONS.lager)} (eigene Festlegung, Training): mindestens 3, höchstens 28 Tage; die ersten 7 Lagertage voll, danach die Hälfte des Zuschlags; höchstens 20 Stunden je Woche;
        ab 5 Tagen folgt eine Erholungswoche, die Erholung im Lager entfällt; Tage mit «kein Training» bleiben frei; in Taper- und Rennwochen bleibt der Umfang. Die Einheiten verteilt der Plan wie sonst – du kannst sie wie gewohnt ändern.</p>
      <p class="warn-t" data-pef hidden></p>${fuss(`${p ? `<button type="button" class="btn-weg" data-pe-weg aria-label="Trainingslager löschen">${ic("loeschen", 22)}</button>` : ""}${okKnopf()}`)}`);
    const lesen = () => ({ von: ov.querySelector("[data-pev]").value, bis: ov.querySelector("[data-peb]").value, umfang: +ov.querySelector("[data-peu]").value });
    const andere = alle.filter((x, n) => n !== k);
    const pruefen = (L) => V75().pruefen({ id: "pe-lager", von: L.von, bis: L.bis, umfang: L.umfang }) || V75().pruefen({ id: "pe-lager", liste: andere.concat([L]) });
    const vorschau = () => {
      const L = lesen(), el = ov.querySelector("[data-pe-wirkung]"), K = kontext();
      if (!L.von || !L.bis) { el.textContent = "Wähle von und bis, dann siehst du hier, welche Wochen sich ändern."; return; }
      const f = pruefen(L);
      if (f) { el.textContent = f + "."; return; }
      const LW = V75().lagerWochen((K && K.S && K.S.wochen) || [], L), teile = [];
      for (const [mo, I] of LW.info) {
        if (I.art === "lager") teile.push(`Woche vom ${tagLang(mo)}: ${I.tage} Lagertag${I.tage === 1 ? "" : "e"}, ${I.faktor > 1.005 ? "+" + Math.round((I.faktor - 1) * 100) + " % Umfang" : "Umfang bleibt (Rennwoche)"}`);
        else teile.push(`Woche vom ${tagLang(mo)}: Erholungswoche`);
      }
      el.textContent = teile.join(" · ") + ".";
    };
    const wertAnz = () => ov.querySelectorAll(".pe-zl").forEach((z) => {
      const f = z.querySelector("input,select"), w = z.querySelector("[data-zl-w]");
      w.textContent = f.tagName === "SELECT" ? f.options[f.selectedIndex].text : datumKurz(f.value);
    });
    ov.querySelectorAll("[data-pev],[data-peb],[data-peu]").forEach((x) => (x.onchange = () => { vorschau(); wertAnz(); })); vorschau(); wertAnz();
    ov.querySelectorAll("[data-pe-z]").forEach((b) => (b.onclick = zur));
    const weg = ov.querySelector("[data-pe-weg]");
    if (weg) weg.onclick = () => speichernUnd(ov, i, "pe-lager", { liste: andere }, "Trainingslager entfernt.", aussen || (andere.length ? () => unterBlatt("lager", null, i) : null), true);
    ov.querySelector("[data-peok]").onclick = () => {
      const L = lesen(), fe = ov.querySelector("[data-pef]");
      if (!L.von || !L.bis) { fe.textContent = "Von und bis wählen."; fe.hidden = false; return; }
      const f = pruefen(L);
      if (f) { fe.textContent = f + "."; fe.hidden = false; return; }
      if (p && p.von === L.von && p.bis === L.bis && p.umfang === L.umfang) { zur(); return; }
      speichernUnd(ov, i, "pe-lager", { liste: V75().lagerListe(andere.concat([L])) }, `Trainingslager ${tagLang(L.von)} bis ${tagLang(L.bis)}, ${L.umfang} % Umfang.`, aussen, true);
    };
    return ov;
  }
  /** V9.99.21 urlaub-1.0 (Silas 10.12.2026, wie enduco «Urlaub planen»): Liste der Urlaube; in dieser Zeit plant die Seite kein Training. */
  function urlaubBlatt(i, aussen) {
    const E = M.einstellungen(), L = E.urlaub || [];
    const liste = () => (aussen ? urlaubBlatt(i, aussen) : unterBlatt("urlaub", null, i));
    const zeilen = L.map((u, k) => `<li><button type="button" data-ur="${k}"><span><b>${esc(tagLang(u.von))} bis ${esc(tagLang(u.bis))}</b><small>${u.notiz ? esc(u.notiz) : "ohne Notiz"}${u.bis < heute() ? " · vorbei" : ""}</small></span>${pfeil()}</button></li>`).join("");
    const ov = V59().blatt("pe", `<div class="blatt-titel">${ic("sonne", 34)}<h2 id="v59-ov-h" tabindex="-1">Urlaub</h2>
        <p class="sub">Zeit ohne Training: An diesen Tagen setzt der Plan keine Einheit an. Davor und danach plant die Seite wie gewohnt.</p></div>
      <div class="rn-add"><button type="button" class="btn" data-ur-neu${L.length >= V75().URLAUB.max ? " disabled" : ""}>Hinzufügen ${ic("plus", 18)}</button></div>
      <ul class="v6-aktionen pe-liste pe-text">${zeilen}</ul>
      <p class="hint">${esc(V75().VERSIONS.urlaub)}: höchstens ${V75().URLAUB.max} Urlaube, ohne Überschneidung, jeder bis zu ${V75().URLAUB.max_tage} Tage. Nach drei oder mehr freien Tagen am Stück beginnt das Training locker (wiedereinstieg-1.1). Einen Tag, den du von Hand auf eine Trainingszeit stellst, behält diese Zeit.</p>${fuss("")}`);
    ov.querySelectorAll("[data-ur]").forEach((b) => (b.onclick = () => urlaubEdit(i, +b.dataset.ur, liste, aussen)));
    ov.querySelector("[data-ur-neu]").onclick = () => urlaubEdit(i, null, liste, aussen);
    if (aussen) ov.querySelectorAll("[data-pe-z]").forEach((b) => (b.onclick = aussen));
    return ov;
  }
  /** Einen Urlaub eintragen (k = null) oder ändern: Start, Ende, Notiz; unten, wie viele Tage und welche Wochen betroffen sind. zur = was «‹» tut. */
  function urlaubEdit(i, k, zur, aussen) {
    const E = M.einstellungen(), alle = E.urlaub || [], p = k == null ? null : alle[k] || null, andere = alle.filter((x, n) => n !== k), W = V6();
    const ov = V59().blatt("pe", `<div class="blatt-titel">${ic("sonne", 34)}<h2 id="v59-ov-h" tabindex="-1">Urlaub planen</h2>
        <p class="sub">Wähle Start und Ende. In dieser Zeit plant die Seite kein Training; danach geht es locker weiter.</p></div>
      <div class="pe-zeilen">
        <label class="pe-zl">${ic("kalender", 20)}<span class="pe-zl-n">Start</span><span class="pe-zl-w" data-zl-w></span>${pfeil()}<input type="date" data-pev aria-label="Start" value="${esc(p ? p.von : heute())}"></label>
        <label class="pe-zl">${ic("kalender", 20)}<span class="pe-zl-n">Ende</span><span class="pe-zl-w" data-zl-w></span>${pfeil()}<input type="date" data-peb aria-label="Ende" value="${esc(p ? p.bis : "")}"></label>
      </div>
      <label class="pe-notizk">${ic("notiz", 20)}<span class="pe-nk-n">Notiz</span><input type="text" data-pen aria-label="Notiz" maxlength="${V75().URLAUB.notiz}" value="${esc(p && p.notiz ? p.notiz : "")}" placeholder="Füg eine Notiz hinzu, wenn du möchtest"></label>
      <div class="pe-karte"><p data-pe-wirkung></p></div>
      <p class="warn-t" data-pef hidden></p>${fuss(`${p ? `<button type="button" class="btn-weg" data-pe-weg aria-label="Urlaub löschen">${ic("loeschen", 22)}</button>` : ""}${okKnopf()}`)}`);
    const lesen = () => { const n = ov.querySelector("[data-pen]").value.trim(); return { von: ov.querySelector("[data-pev]").value, bis: ov.querySelector("[data-peb]").value, notiz: n || null }; };
    const pruefen = (U) => V75().pruefen({ id: "pe-urlaub", liste: andere.concat([U]) });
    const vorschau = () => {
      const U = lesen(), el = ov.querySelector("[data-pe-wirkung]"), fz = ov.querySelector("[data-pef]");
      if (fz) fz.hidden = true;
      if (!U.von || !U.bis) { el.textContent = "Wähle von und bis, dann siehst du hier, wie viele Tage ohne Training es sind."; return; }
      const f = pruefen(U);
      if (f) { el.textContent = f + "."; return; }
      const n = Math.round((Date.parse(U.bis) - Date.parse(U.von)) / 864e5) + 1, a = W.isoWoche(U.von), b = W.isoWoche(U.bis);
      el.textContent = `${n} ${n === 1 ? "Tag" : "Tage"} ohne Training, ${a === b ? "KW " + a : "KW " + a + " bis KW " + b}.${n >= 3 ? " Danach beginnt das Training locker." : ""}`;
    };
    const wertAnz = () => ov.querySelectorAll(".pe-zl").forEach((z) => { z.querySelector("[data-zl-w]").textContent = datumKurz(z.querySelector("input").value); });
    ov.querySelectorAll("[data-pev],[data-peb]").forEach((x) => (x.onchange = () => { vorschau(); wertAnz(); })); ov.querySelector("[data-pen]").oninput = () => { const fz = ov.querySelector("[data-pef]"); if (fz) fz.hidden = true; }; vorschau(); wertAnz();
    ov.querySelectorAll("[data-pe-z]").forEach((b) => (b.onclick = zur));
    const weg = ov.querySelector("[data-pe-weg]");
    if (weg) weg.onclick = () => speichernUnd(ov, i, "pe-urlaub", { liste: andere }, "Urlaub entfernt.", zur, true);
    ov.querySelector("[data-peok]").onclick = () => {
      const U = lesen(), fe = ov.querySelector("[data-pef]");
      if (!U.von || !U.bis) { fe.textContent = "Von und bis wählen."; fe.hidden = false; return; }
      const f = pruefen(U);
      if (f) { fe.textContent = f + "."; fe.hidden = false; return; }
      if (p && p.von === U.von && p.bis === U.bis && (p.notiz || null) === U.notiz) { zur(); return; }
      speichernUnd(ov, i, "pe-urlaub", { liste: V75().urlaubListe(andere.concat([U])) }, `Urlaub ${tagLang(U.von)} bis ${tagLang(U.bis)}.`, zur, true);
    };
    return ov;
  }
  function indoorBlatt(sport, i) {
    const E = M.einstellungen(), p = E.indoor[sport], rad = sport === "rad";
    const ov = V59().blatt("pe", `<div class="blatt-titel">${ic("drinnen", 34)}<h2 id="v59-ov-h" tabindex="-1">Indoor-Phase ${esc(SPORT_NAME[sport])}</h2>
        <p class="sub">Lege eine Zeit fest, in der ${rad ? "deine Rad-Einheiten auf der Rolle" : "deine Läufe auf dem Laufband"} geplant werden.</p></div>
      <div class="pe-zeilen">
        <label class="pe-zl">${ic("kalender", 20)}<span class="pe-zl-n">Start</span><span class="pe-zl-w" data-zl-w></span>${pfeil()}<input type="date" data-pev aria-label="Start" value="${esc(p ? p.von : heute())}"></label>
        <label class="pe-zl">${ic("kalender", 20)}<span class="pe-zl-n">Ende</span><span class="pe-zl-w" data-zl-w></span>${pfeil()}<input type="date" data-peb aria-label="Ende" value="${esc(p ? p.bis : "")}"></label>
      </div>
      <div class="pe-karte"><b class="pe-kt">Über die Indoor-Phase</b><p>${`In dieser Zeit stehen ${rad ? "Rad-Einheiten als «drinnen» (Rolle)" : "Läufe als «drinnen» (Laufband)"} in Mein Plan, im Kalender und beim Export, die Einheit zeigt «Indoor». `
        + "Dauer und Inhalt bleiben; lange Einheiten bleiben lang. Eine einzelne Einheit stellst du auf ihrer Seite um (Outdoor bzw. Indoor) – diese Wahl bleibt, auch wenn du die Phase änderst."}</p></div>
      <p class="hint">${esc(V75().VERSIONS.indoor)} (eigene Festlegung), höchstens ein Jahr. Einheiten aus der Enduco-Bibliothek bleiben wie dort.</p>
      <p class="warn-t" data-pef hidden></p>${fuss(`${p ? `<button type="button" class="btn" data-pe-weg>Keine Indoor-Phase</button>` : ""}${okKnopf()}`)}`);
    const wertAnz = () => ov.querySelectorAll(".pe-zl").forEach((z) => { z.querySelector("[data-zl-w]").textContent = datumKurz(z.querySelector("input").value); });
    ov.querySelectorAll("[data-pev],[data-peb]").forEach((x) => (x.onchange = wertAnz)); wertAnz();
    const weg = ov.querySelector("[data-pe-weg]");
    if (weg) weg.onclick = () => speichernUnd(ov, i, "pe-indoor-" + sport, { von: null, bis: null }, `Indoor-Phase ${SPORT_NAME[sport]} entfernt.`);
    ov.querySelector("[data-peok]").onclick = () => {
      const von = ov.querySelector("[data-pev]").value, bis = ov.querySelector("[data-peb]").value;
      if (!von || !bis) { const f = ov.querySelector("[data-pef]"); f.textContent = "Von und bis wählen."; f.hidden = false; return; }
      if (p && p.von === von && p.bis === bis) { seite(i); return; }
      speichernUnd(ov, i, "pe-indoor-" + sport, { von, bis }, `Indoor-Phase ${SPORT_NAME[sport]}: ${tagLang(von)} bis ${tagLang(bis)}.`);
    };
    return ov;
  }
  /** Gruppe «pe-schwimm» als Ganzes (Hilfsmittel, Bahnlänge, Stile, Anfänger-Modus, V7.6.2 Schwimmkurs); → Fehlertext oder null. */
  /** sofort (V9.99.153 kurs-sofort-1.0): direkt geöffnet (Frage auf der Startseite) wird gleich gespeichert. In der Folge der Planeinstellungen sammelt die Seite bis «Speichern»; von der Startseite aus gab es dieses
   *  «Speichern» nicht, «Neuer Block» und «Kurs ist zu Ende» blieben darum ohne Wirkung. */
  function schwimmSpeichern(E, aenderung, sofort) {
    const s = Object.assign({ hilfsmittel: E.schwimm.hilfsmittel, pool: E.schwimm.pool, stile: E.schwimm.stile, anfaenger: E.schwimm.anfaenger === true,
      kurs_bis: E.schwimm.kurs_bis || null, kurs_nur: E.schwimm.kurs_nur === true, kurs_von: E.schwimm.kurs_von || null, kurs_gefragt: E.schwimm.kurs_gefragt || null, kurs_aus: E.schwimm.kurs_aus || [], neo_s: E.schwimm.neo_s || null }, aenderung);
    return sichern("pe-schwimm", { hilfsmittel: s.hilfsmittel, pool: s.pool, stile: s.stile, anfaenger: s.anfaenger, kurs_bis: s.kurs_bis, kurs_nur: s.kurs_nur, kurs_von: s.kurs_von, kurs_gefragt: s.kurs_gefragt, kurs_aus: s.kurs_aus, neo_s: s.neo_s }, sofort);
  }
  /** V7.6.2 kurs-1.0: Schwimmkurs am Dienstag – bis wann, und ob an Kurstagen nur geschwommen wird (kein Rad, kein Laufen). */
  /** V9.99.124 kurs-bloecke-1.0: ein Kursblock hat Start und Ende («ab 12.1. bis 30.3.»); vor dem Start «beginnt …», nach dem letzten Kurstag «vorbei». */
  /** V9.99.153 kurs-ausfall-1.0: «kein Kurs am 12.1. und 2.3.» – nur kommende Tage */
  const ausTage = (S) => (S.kurs_aus || []).filter((d) => d >= heute() && (!S.kurs_bis || d <= S.kurs_bis) && (!S.kurs_von || d >= S.kurs_von)), kurzTag = (iso) => { const [, m, d] = iso.split("-"); return `${+d}.${+m}.`; };
  const ausText = (S) => { const L = ausTage(S).map(kurzTag); return L.length ? ` · kein Kurs am ${L.length > 1 ? L.slice(0, -1).join(", ") + " und " + L[L.length - 1] : L[0]}` : ""; };
  const kursText = (S) => (S.kurs_bis && S.kurs_bis < heute() ? `vorbei (letzter Kurstag ${tagLang(S.kurs_bis)})`
    : S.kurs_von && S.kurs_von > heute() ? `beginnt ${tagLang(S.kurs_von)}${S.kurs_bis ? ` bis ${tagLang(S.kurs_bis)}` : ""}${ausText(S)}${S.kurs_nur ? " · an Kurstagen nur Schwimmen" : ""}`
    : `${S.kurs_von ? `ab ${tagLang(S.kurs_von)} ` : ""}${S.kurs_bis ? `bis ${tagLang(S.kurs_bis)}` : "ohne Enddatum"}${ausText(S)}${S.kurs_nur ? " · an Kurstagen nur Schwimmen" : ""}`);
  function kursBlatt(i, zur) {
    const E = M.einstellungen(), S = E.schwimm, aus = (S.kurs_aus || []).slice();
    const ov = V59().blatt("pe", `<div class="blatt-titel">${ic("kalender", 34)}<h2 id="v59-ov-h" tabindex="-1">Schwimmkurs</h2>
        <p class="sub">Dein Kurs am Dienstag: im Plan als eigene Einheit, ausserhalb des Blocks wird daraus lockeres Schwimmen. Ein Block hat einen ersten und einen letzten Kurstag.</p></div>
      <label class="pe-notiz"><span>Erster Kurstag</span><input type="date" data-kvon value="${esc(S.kurs_von || "")}"></label>
      <label class="pe-notiz"><span>Letzter Kurstag</span><input type="date" data-kbis value="${esc(S.kurs_bis || "")}"></label>
      <p class="hint">Leer = ohne Anfang bzw. ohne Ende. Vor dem ersten und nach dem letzten Kurstag plant die Seite am Dienstag wieder normal; den nächsten Block trägst du hier ein.</p>
      <div class="kurs-aus"><label class="pe-notiz"><span>Kein Kurs am (Ferien, Ausfall)</span><input type="date" data-kaus></label><button type="button" class="btn" data-kausneu>Hinzufügen</button></div>
      <ul class="kurs-ausl" data-kausl aria-label="Dienstage ohne Kurs"></ul>
      <div class="pe-schalter-z einzeln"><label><span></span><span><b>An Kurstagen nur Schwimmen</b><small>Kein Rad und kein Laufen am Dienstag, solange der Kurs läuft</small></span>
        <input type="checkbox" role="switch" data-knur${S.kurs_nur ? " checked" : ""}><i class="pe-schalter" aria-hidden="true"></i></label></div>
      <p class="hint">kurs-1.0: Die Zeit des Tages kommt aus deiner Trainingsverfügbarkeit; «Kein Training» geht vor. Einheiten, die am Dienstag stünden, verteilt die Seite auf andere Tage
        (gemeldet). Gilt sofort – die laufende Woche, wenn sie schon festgehalten ist, erst mit «Anpassen».</p>
      <p class="warn-t" data-pef hidden></p>${fuss(okKnopf())}`);
    const meld = (t) => { const p = ov.querySelector("[data-pef]"); if (p) { p.textContent = t || ""; p.hidden = !t; } }, liste = ov.querySelector("[data-kausl]");
    const zeichneAus = () => {
      liste.innerHTML = aus.map((d) => `<li><button type="button" class="v73-chip" data-kausweg="${d}" aria-label="${esc(tagLang(d))} entfernen">${esc(tagLang(d))}<span aria-hidden="true"> ✕</span></button></li>`).join(""); liste.hidden = !aus.length;
      liste.querySelectorAll("[data-kausweg]").forEach((b) => (b.onclick = () => { aus.splice(aus.indexOf(b.dataset.kausweg), 1); zeichneAus(); }));
    };
    const ausDazu = () => {
      const f = ov.querySelector("[data-kaus]"), d = f.value; if (!d) return true;
      if (new Date(d + "T12:00:00Z").getUTCDay() !== 2) { meld(`Der Kurs ist am Dienstag, der ${tagLang(d)} ist kein Dienstag.`); return false; }
      if (!aus.includes(d)) { aus.push(d); aus.sort(); } f.value = ""; meld(""); zeichneAus(); return true;
    };
    ov.querySelector("[data-kausneu]").onclick = ausDazu; zeichneAus();
    ov.querySelector("[data-peok]").onclick = () => {
      if (!ausDazu()) return;                                          // ein gewähltes, noch nicht hinzugefügtes Datum zählt auch
      const von = ov.querySelector("[data-kvon]").value || null, bis = ov.querySelector("[data-kbis]").value || null, nur = ov.querySelector("[data-knur]").checked;
      if (von && bis && von > bis) { const p = ov.querySelector("[data-pef]"); if (p) { p.textContent = "Der erste Kurstag liegt nach dem letzten."; p.hidden = false; } return; }
      if (von === (S.kurs_von || null) && bis === (S.kurs_bis || null) && nur === (S.kurs_nur === true) && JSON.stringify(aus) === JSON.stringify(S.kurs_aus || [])) { if (zur) zur(); else seite(i); return; }
      // ein neues Ende ist die Antwort auf die Frage nach dem Kursende: nicht nochmals fragen, bis dieses Ende vorbei ist
      const aend = { kurs_von: von, kurs_bis: bis, kurs_nur: nur, kurs_aus: aus, kurs_gefragt: bis !== (S.kurs_bis || null) ? null : S.kurs_gefragt || null };
      if (zur) {                                                       // direkt geöffnet (Frage auf der Startseite): speichern und zurück
        ov.querySelectorAll("button").forEach((b) => (b.disabled = true));
        schwimmSpeichern(E, aend, true).then((f) => { if (f) { ov.querySelectorAll("button").forEach((b) => (b.disabled = false)); const p = ov.querySelector("[data-pef]"); if (p) { p.textContent = f; p.hidden = false; } return; } zur(); });
        return;
      }
      schwimmUnd(ov, i, E, aend, `Schwimmkurs: ${kursText({ kurs_von: von, kurs_bis: bis, kurs_nur: nur, kurs_aus: aus })}.`);
    };
    return ov;
  }
  /** Das Blatt «Schwimmkurs» direkt (Frage auf der Startseite); opt.zurueck = was «Zurück» und das Speichern danach tun. */
  M.kurs = function (opt) {
    if (!bereit() || (U66() && U66().entwurfSperre && U66().entwurfSperre())) return;
    const zur = (opt && opt.zurueck) || (() => V59().schliessen());
    const ov = kursBlatt(null, zur); if (!ov) return;
    ov.querySelectorAll("[data-pe-z]").forEach((b) => (b.onclick = () => zur()));
  };
  /** V9.99.124 kurs-bloecke-1.0: nach dem letzten Kurstag einmal fragen, ob es einen neuen Block gibt («Neuer Block» öffnet den Kurs, «Kurs ist zu Ende» merkt sich die Antwort für dieses Ende). Leer, solange der Kurs läuft oder die Frage beantwortet ist. */
  M.kursFrage = function () {
    if (!bereit()) return "";
    const E = M.einstellungen(), S = E && E.schwimm;
    if (!S || !S.kurs_bis || S.kurs_bis >= heute() || S.kurs_gefragt === S.kurs_bis) return "";
    if (E.sportart && V75().sportenVon && !V75().sportenVon(E.sportart).includes("schwimm")) return "";
    return `<div class="card kurs-frage" role="group" aria-label="Schwimmkurs"><p><b>Der Schwimmkurs ist seit ${esc(tagLang(S.kurs_bis))} vorbei.</b> Gibt es einen neuen Block?</p>
      <div class="row"><button type="button" class="btn primary" data-kurs-neu>Neuer Block</button><button type="button" class="btn" data-kurs-ende>Kurs ist zu Ende</button></div><p class="warn-t" data-kurs-f hidden></p></div>`;
  };
  M.kursBinden = function (root, danach) {
    if (!root) return;
    const neu = root.querySelector("[data-kurs-neu]"), ende = root.querySelector("[data-kurs-ende]");
    if (neu) neu.onclick = () => M.kurs({ zurueck: () => { V59().schliessen(); if (danach) danach(); } });
    if (ende) ende.onclick = async () => {
      const E = M.einstellungen(); if (!E) return;
      ende.disabled = true; if (neu) neu.disabled = true;
      const f = await schwimmSpeichern(E, { kurs_gefragt: E.schwimm.kurs_bis }, true);
      if (f) { ende.disabled = false; if (neu) neu.disabled = false; const p = root.querySelector("[data-kurs-f]"); if (p) { p.textContent = f; p.hidden = false; } return; }
      if (danach) danach();
    };
  };
  async function schwimmUnd(ov, i, E, aenderung, ok) {
    ov.querySelectorAll("button").forEach((b) => (b.disabled = true));
    const f = await schwimmSpeichern(E, aenderung);
    if (f) { ov.querySelectorAll("button").forEach((b) => (b.disabled = false)); const p = ov.querySelector("[data-pef]"); if (p) { p.textContent = f; p.hidden = false; } return; }
    seite(i, ok);
  }
  function equipmentBlatt(i) {
    const E = M.einstellungen(), H = E.schwimm.hilfsmittel;
    const ov = V59().blatt("pe", `<div class="blatt-titel">${ic("geraet", 34)}<h2 id="v59-ov-h" tabindex="-1">Schwimm-Equipment</h2><p class="sub">Was du ins Becken mitnimmst.</p></div>
      <div class="v73-wahl" role="group" aria-label="Hilfsmittel">${V75().HILFSMITTEL.map((k) => `<label class="v73-opt pe-check"><input type="checkbox" value="${k}"${H.includes(k) ? " checked" : ""}><span>${ic("haken", 20)}<b>${esc(HM_NAME[k])}</b><small>${esc(HM_SATZ[k])}</small></span></label>`).join("")}</div>
      <p class="hint">${esc(SW() ? SW().VERSIONS.einheit : "schwimmeinheit")}: Technikübungen nur mit vorhandenen Hilfsmitteln; ohne Brett die Beine in Seitlage mit Flossen, ohne beides kein Beine-Block; ohne Pullbuoy kein Pull – die Zeit geht in die Hauptserie.</p>
      <p class="warn-t" data-pef hidden></p>${fuss(okKnopf())}`);
    ov.querySelector("[data-peok]").onclick = () => {
      const neu = V75().HILFSMITTEL.filter((k) => ov.querySelector(`input[value="${k}"]`).checked);
      if (JSON.stringify(neu) === JSON.stringify(H)) { seite(i); return; }
      schwimmUnd(ov, i, E, { hilfsmittel: neu }, "Schwimm-Equipment gespeichert.");
    };
    return ov;
  }
  /** V9.99.124 neopren-tempo-1.0: Tempo je 100 m im Neopren («1:55») – nur für die Schwimmzeit der Rennstrategie (js/rennstrategie.js), nie für Zonen oder Plan. */
  const neoText = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}/100 m`;
  const neoLesen = (t) => {
    const m = String(t || "").trim().replace(",", ".").match(/^(\d{1,2})(?::|\.)(\d{2})$/);
    if (!m) return null;
    const x = +m[1] * 60 + +m[2];
    return +m[2] < 60 && x >= 50 && x <= 300 ? x : null;
  };
  function neoBlatt(i) {
    const E = M.einstellungen(), S = E.schwimm;
    const ov = V59().blatt("pe", `<div class="blatt-titel">${ic("schwimm", 34)}<h2 id="v59-ov-h" tabindex="-1">Tempo im Neopren</h2><p class="sub">Dein Tempo je 100 m mit Neoprenanzug, zum Beispiel aus einem Freiwasser-Schwimmen oder einem Test im Neopren.</p></div>
      <label class="pe-notiz"><span>Tempo je 100 m (m:ss)</span><input type="text" inputmode="numeric" autocomplete="off" placeholder="1:55" data-neo value="${esc(S.neo_s ? neoText(S.neo_s).replace("/100 m", "") : "")}"></label>
      <p class="hint">neopren-tempo-1.0: Die Rennstrategie rechnet die Schwimmzeit mit diesem Tempo statt mit der CSS aus dem Becken. Ohne Eintrag bleibt es bei der CSS ohne Neopren (das ist langsamer). Leer lassen und übernehmen entfernt den Wert. Zonen und Plan ändern sich dadurch nicht.</p>
      <p class="warn-t" data-pef hidden></p>${fuss(okKnopf())}`);
    ov.querySelector("[data-peok]").onclick = () => {
      const t = ov.querySelector("[data-neo]").value.trim(), neu = t ? neoLesen(t) : null;
      if (t && neu == null) { const p = ov.querySelector("[data-pef]"); p.textContent = "Bitte als m:ss eingeben, zum Beispiel 1:55 (zwischen 0:50 und 5:00)."; p.hidden = false; return; }
      if (neu === (S.neo_s || null)) { seite(i); return; }
      schwimmUnd(ov, i, E, { neo_s: neu }, neu ? `Tempo im Neopren: ${neoText(neu)}.` : "Tempo im Neopren entfernt.");
    };
    return ov;
  }
  function poolBlatt(i) {
    const E = M.einstellungen(), p = E.schwimm.pool || (window.SWUI ? window.SWUI.becken() : 25);
    const ov = V59().blatt("pe", `<div class="blatt-titel">${ic("becken", 34)}<h2 id="v59-ov-h" tabindex="-1">Standard-Bahnlänge</h2><p class="sub">Gilt für deine Schwimm-Einheiten; auf der Seite einer Einheit kannst du sie für diese Einheit ändern.</p></div>
      <div class="v73-wahl">${[25, 50].map((m) => `<button type="button" class="v73-opt knopf${m === p ? " an" : ""}" data-pep="${m}" aria-pressed="${m === p}"><span>${ic("becken", 20)}<b>${m} m</b><small>${m === 50 ? "Langbahn: Übungen über eine halbe Bahn, dann die Bahn locker beenden" : "Kurzbahn: Übungen über eine ganze Bahn"}</small></span></button>`).join("")}</div>
      ${E.schwimm.pool ? "" : `<p class="hint">Noch nicht festgelegt: bisher galt die Wahl auf diesem Gerät bzw. die häufigste Bahnlänge deiner Enduco-Workouts (${p} m).</p>`}
      <p class="warn-t" data-pef hidden></p>${fuss()}`);
    ov.querySelectorAll("[data-pep]").forEach((b) => (b.onclick = () => {
      const m = +b.dataset.pep; if (m === E.schwimm.pool) { seite(i); return; }
      schwimmUnd(ov, i, E, { pool: m }, `Standard-Bahnlänge ${m} m.`);
    }));
    return ov;
  }
  function stileBlatt(i) {
    const E = M.einstellungen(), L = E.schwimm.stile, S = SW();
    const ov = V59().blatt("pe", `<div class="blatt-titel">${ic("schwimm", 34)}<h2 id="v59-ov-h" tabindex="-1">Stile</h2><p class="sub">Welche Stile in deinen Schwimm-Einheiten vorkommen.</p></div>
      <div class="v73-wahl" role="group" aria-label="Stile">
        <label class="v73-opt pe-check"><input type="checkbox" checked disabled><span>${ic("haken", 20)}<b>Kraul</b><small>immer – dein Wettkampfstil: Technikübungen, Beine, Haupt- und Pull-Serien</small></span></label>
        ${V75().STILE.map((k) => `<label class="v73-opt pe-check"><input type="checkbox" value="${k}"${L.includes(k) ? " checked" : ""}><span>${ic("haken", 20)}<b>${esc(S ? S.STILE[k] : k)}</b><small>am Ende des Ein- und des Ausschwimmens</small></span></label>`).join("")}</div>
      <p class="hint">${esc(S ? S.VERSIONS.einheit : "schwimmeinheit")}: Je Woche ein gewählter Stil (abwechselnd) als eigener Teil am Ende des Ein- und des Ausschwimmens; alles andere Kraul.
        Auf der Uhr steht dieser Teil mit seinem Stil (garmin-senden-1.2). Andere Stile plant die Seite nicht.</p>
      <p class="warn-t" data-pef hidden></p>${fuss(okKnopf())}`);
    ov.querySelector("[data-peok]").onclick = () => {
      const neu = V75().STILE.filter((k) => ov.querySelector(`input[value="${k}"]`).checked);
      if (JSON.stringify(neu) === JSON.stringify(L)) { seite(i); return; }
      schwimmUnd(ov, i, E, { stile: neu }, `Stile: ${S ? S.stileText(neu) : neu.join(", ")}.`);
    };
    return ov;
  }
  /** V7.6: das Blatt «Krafttraining» direkt (Tagesblatt, Seite der Einheit); opt.zurueck = was «Zurück» und das Speichern danach tun. */
  M.kraft = function (opt) {
    if (!bereit() || (U66() && U66().entwurfSperre && U66().entwurfSperre())) return;
    const zur = (opt && opt.zurueck) || (() => V59().schliessen());
    const ov = kraftBlatt(null, zur); if (!ov) return;
    ov.querySelectorAll("[data-pe-z]").forEach((b) => (b.onclick = () => zur()));
  };
  /** V7.6 kraft-plan-1.1: an/aus, Tag automatisch (mögliche Tage, die Seite wählt jede Woche den besten) oder fest (Wochentag), Uhrzeit (Stunde und Minute
   *  in 5er-Schritten oder ohne), Dauer 15–180 min, Notiz. */
  function kraftBlatt(i, zur) {
    const E = M.einstellungen(), K = E.kraft, D = V76(); if (!D) return null;
    const ab = tagLang(V64().addDays(V64().montag(heute()), 7));
    let wt = K.wt || 3, an = !!K.aktiv, modus = K.modus === "fest" ? "fest" : "auto", tage = (K.tage && K.tage.length ? K.tage : [1, 2, 3, 4, 5, 6, 7]).slice();
    const [h0, m0] = K.uhrzeit ? K.uhrzeit.split(":") : ["", "00"];
    const opt = (n, w, f) => Array.from({ length: n }, (_, k) => { const v = String(k * f).padStart(2, "0"); return `<option value="${v}"${v === w ? " selected" : ""}>${v}</option>`; }).join("");
    const ov = V59().blatt("pe", `<div class="blatt-titel">${ic("kraft", 34)}<h2 id="v59-ov-h" tabindex="-1">Krafttraining</h2><p class="sub">Einmal pro Woche, zusätzlich zu Schwimmen, Rad und Laufen.</p></div>
      <div class="pe-schalter-z einzeln"><label><span></span><span><b>Jede Woche einplanen</b><small>als eigene Einheit in Mein Plan, im Kalender und auf Heute</small></span>
        <input type="checkbox" role="switch" data-pek-an${an ? " checked" : ""}><i class="pe-schalter" aria-hidden="true"></i></label></div>
      <div class="pe-kraft" data-pek-felder${an ? "" : " hidden"}>
        <p class="pe-feld-t" id="pek-modus">Tag</p>
        <div class="pe-start pe-modus" role="radiogroup" aria-labelledby="pek-modus">${[["auto", "Automatisch", "die Seite wählt jede Woche den besten Tag"], ["fest", "Fester Tag", "immer am selben Wochentag"]].map(([k, t, u]) =>
          `<button type="button" role="radio" aria-checked="${k === modus}" data-pekmo="${k}"><b>${t}</b><small>${u}</small></button>`).join("")}</div>
        <div data-pek-auto${modus === "auto" ? "" : " hidden"}><p class="pe-feld-t" id="pek-tage">Mögliche Tage</p>
          <div class="pe-tage" role="group" aria-labelledby="pek-tage">${D.TAGE_KURZ.map((t, k) => `<button type="button" aria-pressed="${tage.includes(k + 1)}" aria-label="${D.TAGE[k]}" data-pekat="${k + 1}">${t}</button>`).join("")}</div>
          <p class="hint">Nie am Tag vor einer harten Rad- oder Laufeinheit, lieber an einem Tag mit einer kurzen lockeren Einheit, mit Zeit laut deiner Verfügbarkeit; Tage mit «Kein Training» nie.</p></div>
        <div data-pek-fest${modus === "fest" ? "" : " hidden"}><p class="pe-feld-t" id="pek-wt">Wochentag</p>
          <div class="pe-tage" role="radiogroup" aria-labelledby="pek-wt">${D.TAGE_KURZ.map((t, k) => `<button type="button" role="radio" aria-checked="${k + 1 === wt}" aria-label="${D.TAGE[k]}" data-pekt="${k + 1}">${t}</button>`).join("")}</div></div>
        <p class="pe-feld-t" id="pek-zeit">Uhrzeit</p>
        <div class="pe-zeit" role="group" aria-labelledby="pek-zeit"><select data-pekh aria-label="Stunde"><option value=""${h0 ? "" : " selected"}>ohne</option>${opt(24, h0, 1)}</select>
          <span aria-hidden="true">:</span><select data-pekm aria-label="Minute"${h0 ? "" : " disabled"}>${opt(12, m0, 5)}</select></div>
        <p class="pe-feld-t" id="pek-d">Dauer</p>
        <div class="pe-fit"><button type="button" class="btn" data-pekdm aria-label="5 min weniger">−</button>
          <input type="range" min="${V75().KRAFT.min}" max="${V75().KRAFT.max}" step="5" value="${K.dauer || V75().KRAFT.dauer}" data-pekd aria-labelledby="pek-d">
          <button type="button" class="btn" data-pekdp aria-label="5 min mehr">+</button></div>
        <p class="pe-text" data-peks role="status" aria-live="polite"></p>
        <label class="pe-notiz"><span>Notiz für die Übungen</span><textarea data-pekn rows="3" maxlength="${V75().KRAFT.notiz}" placeholder="z. B. Kniebeugen, Kreuzheben, Rumpf">${esc(K.notiz || "")}</textarea></label></div>
      <p class="hint">${esc(D.VERSIONS.kraft)}: gilt ab der Woche vom ${ab}; die laufende Woche bleibt, wie sie ist (dort änderst du die Einheit auf ihrer Seite).
        Standard 1:30:00. Das Krafttraining zählt nicht zu den Wochenstunden, wirkt aber als Last in TL ≈, Fitness und Form; seine Zeit fehlt am Tag für Schwimmen, Rad und Laufen, und danach sind die Beine 48 Stunden belastet.
        Am Tag danach keine harte Rad- oder Laufeinheit, nicht am Tag eines Tests und am Vortag, nicht in Rennwochen; Erholungswoche und Taper zwei Drittel.</p>
      <p class="warn-t" data-pef hidden></p>${fuss(okKnopf())}`);
    const sw = ov.querySelector("[data-pek-an]"), felderEl = ov.querySelector("[data-pek-felder]"), dEl = ov.querySelector("[data-pekd]");
    const hEl = ov.querySelector("[data-pekh]"), mEl = ov.querySelector("[data-pekm]");
    const entwurf = () => ({ aktiv: true, modus, tage: modus === "auto" ? tage.slice().sort() : null, wt: modus === "fest" ? wt : null,
      uhrzeit: hEl.value ? `${hEl.value}:${mEl.value}` : null, dauer: +dEl.value });
    const zeig = () => {
      dEl.setAttribute("aria-valuetext", D.dauerText(+dEl.value));
      ov.querySelector("[data-peks]").textContent = modus === "auto" && !tage.length ? "Mindestens ein möglicher Tag" : D.text(entwurf());
      ov.querySelector("[data-pek-auto]").hidden = modus !== "auto"; ov.querySelector("[data-pek-fest]").hidden = modus !== "fest";
    };
    sw.onchange = () => { an = sw.checked; felderEl.hidden = !an; };
    ov.querySelectorAll("[data-pekmo]").forEach((b) => (b.onclick = () => {
      modus = b.dataset.pekmo; ov.querySelectorAll("[data-pekmo]").forEach((x) => x.setAttribute("aria-checked", String(x.dataset.pekmo === modus))); zeig();
    }));
    ov.querySelectorAll("[data-pekat]").forEach((b) => (b.onclick = () => {
      const n = +b.dataset.pekat; tage = tage.includes(n) ? tage.filter((x) => x !== n) : tage.concat([n]).sort(); b.setAttribute("aria-pressed", String(tage.includes(n))); zeig();
    }));
    ov.querySelectorAll("[data-pekt]").forEach((b) => (b.onclick = () => {
      wt = +b.dataset.pekt; ov.querySelectorAll("[data-pekt]").forEach((x) => x.setAttribute("aria-checked", String(+x.dataset.pekt === wt))); zeig();
    }));
    hEl.onchange = () => { mEl.disabled = !hEl.value; zeig(); };
    mEl.onchange = zeig; dEl.oninput = zeig;
    ov.querySelector("[data-pekdm]").onclick = () => { dEl.value = Math.max(V75().KRAFT.min, +dEl.value - 5); zeig(); };
    ov.querySelector("[data-pekdp]").onclick = () => { dEl.value = Math.min(V75().KRAFT.max, +dEl.value + 5); zeig(); };
    zeig();
    ov.querySelector("[data-peok]").onclick = () => {
      const notiz = ov.querySelector("[data-pekn]").value.trim() || null;
      const vorher = { aktiv: !!K.aktiv, modus: K.modus || "fest", tage: K.modus === "auto" ? K.tage.slice() : null, wt: K.modus === "auto" ? null : K.wt || null,
        uhrzeit: K.uhrzeit || null, dauer: K.dauer || V75().KRAFT.dauer, notiz: K.notiz || null };
      const neu = an ? Object.assign(entwurf(), { notiz }) : Object.assign({}, vorher, { aktiv: false });
      if (an && modus === "auto" && !tage.length) { const p = ov.querySelector("[data-pef]"); p.textContent = "Wähle mindestens einen möglichen Tag."; p.hidden = false; return; }
      if (neu.tage == null) delete neu.tage;
      if (vorher.tage == null) delete vorher.tage;
      if (JSON.stringify(neu) === JSON.stringify(vorher)) { if (zur) zur(); else seite(i); return; }
      speichernUnd(ov, i, "pe-kraft", neu, an ? `Krafttraining ${D.text(neu)} – gilt ab der Woche vom ${ab}.` : `Kein Krafttraining mehr – ab der Woche vom ${ab}.`, zur);
    };
    return ov;
  }
  /** V7.6.1 verfuegbarkeit-1.1 (Vorbild «Bevorzugte Tage für lange Einheiten» bei enduco, Texte eigen): Tage je Rad und Laufen, ab der nächsten Woche. */
  const langText = (L) => {
    const D = V76(), t = (x) => (x && x.length ? (D ? D.tageText(x) : x.join(", ")) : "egal");
    return L && ((L.rad && L.rad.length) || (L.lauf && L.lauf.length)) ? `Lange Ausfahrt ${t(L.rad)} · langer Lauf ${t(L.lauf)}` : "keine Vorliebe – die Seite plant Sa und So";
  };
  function langBlatt(i, zur) {
    const E = M.einstellungen(), D = V76(); if (!D) return null;
    const ab = tagLang(V64().addDays(V64().montag(heute()), 7)), W = { rad: (E.lang.rad || []).slice(), lauf: (E.lang.lauf || []).slice() };
    const gruppe = (sp) => `<p class="pe-feld-t" id="pel-${sp}"><span class="pe-sp" style="--sp:var(--sp-${sp})">${V6().sportIcon(sp, 18)}</span>${sp === "rad" ? "Lange Ausfahrt" : "Langer Lauf"}</p>
      <div class="pe-tage" role="group" aria-labelledby="pel-${sp}">${D.TAGE_KURZ.map((t, k) => `<button type="button" aria-pressed="${W[sp].includes(k + 1)}" aria-label="${D.TAGE[k]}" data-pel="${sp}" data-pelt="${k + 1}">${t}</button>`).join("")}</div>`;
    const ov = V59().blatt("pe", `<div class="blatt-titel">${ic("uhr", 34)}<h2 id="v59-ov-h" tabindex="-1">Tage für lange Einheiten</h2>
        <p class="sub">An welchen Tagen die lange Ausfahrt und der lange Lauf am liebsten stehen.</p></div>
      ${gruppe("rad")}${gruppe("lauf")}
      <p class="pe-info">${ic("info", 16)}<span>Eine Empfehlung, keine Pflicht: Die Seite legt die lange Einheit bevorzugt auf einen dieser Tage. Passt sie dort nicht (Zeit oder Sportart laut deiner
        Verfügbarkeit, eine harte Rad- oder Laufeinheit am selben Tag), bleibt sie an ihrem Tag – das steht dann in den Hinweisen der Woche. Ohne Wahl plant die Seite die lange Ausfahrt am
        Samstag und den langen Lauf am Sonntag.</span></p>
      <p class="hint">${esc(window.V66 ? window.V66.VERSIONS.verfuegbarkeit : "verfuegbarkeit")}: gilt ab der Woche vom ${ab}; die laufende Woche bleibt, wie sie ist.</p>
      <p class="warn-t" data-pef hidden></p>${fuss(okKnopf())}`);
    ov.querySelectorAll("[data-pel]").forEach((b) => (b.onclick = () => {
      const sp = b.dataset.pel, n = +b.dataset.pelt;
      W[sp] = W[sp].includes(n) ? W[sp].filter((x) => x !== n) : W[sp].concat([n]).sort();
      b.setAttribute("aria-pressed", String(W[sp].includes(n)));
    }));
    ov.querySelector("[data-peok]").onclick = () => {
      const neu = { rad: W.rad.slice().sort(), lauf: W.lauf.slice().sort() };
      if (JSON.stringify(neu) === JSON.stringify({ rad: (E.lang.rad || []).slice().sort(), lauf: (E.lang.lauf || []).slice().sort() })) { if (zur) zur(); else seite(i); return; }
      speichernUnd(ov, i, "pe-lang", neu, `Tage für lange Einheiten: ${langText(neu)} – gilt ab der Woche vom ${ab}.`, zur);
    };
    return ov;
  }
  /** V8.4.1 sportart-1.0: Triathlon, nur Rad oder nur Laufen. */
  /* ---------- V9.6 garmin-auto-1.0: Garmin senden (Auftrag W5; «Alle Tage» schaltet nur Silas ein) ---------- */
  const GARMIN_OPT = [["aus", "Aus", "Nichts automatisch – «An Garmin senden» von Hand bleibt"],
    ["haekchen", "Nur Tage mit Häkchen", "Wie bisher: du setzt im Tagesblatt das Häkchen «automatisch senden»"],
    ["alle", "Alle Tage", "Jeden Abend die Einheiten von morgen; einen Tag stellst du im Tagesblatt ab"]];
  function garminText(E) {
    const g = (E && E.garmin) || V75().GARMIN.standard;
    return g.modus === "aus" ? "Automatisch senden aus" : `${GARMIN_OPT.find((o) => o[0] === g.modus)[1]} · ab ${g.ab} Uhr am Vortag`;
  }
  M.garmin = function (opt) { return garminBlatt(0, (opt && opt.zurueck) || (() => V59().schliessen())); };
  function garminBlatt(i, zur) {
    const E = M.einstellungen(), g = E.garmin || V75().GARMIN.standard;
    let wahl = g.modus, ab = g.ab;
    const ov = V59().blatt("pe", `<div class="blatt-titel">${ic("geraet", 34)}<h2 id="v59-ov-h" tabindex="-1">Garmin senden</h2>
        <p class="sub">Wann deine Einheiten automatisch auf die Uhr gehen.</p></div>
      <div class="pe-start pe-modus" role="radiogroup" aria-label="Automatisch senden">${GARMIN_OPT.map(([k, t, u]) =>
        `<button type="button" role="radio" aria-checked="${k === wahl}" data-pega="${k}"><b>${t}</b><small>${u}</small></button>`).join("")}</div>
      <label class="pe-feld" data-pegab-z${wahl === "aus" ? " hidden" : ""}><span>Senden ab (am Vortag)</span>
        <select data-pegab>${V75().garminZeiten().map((z) => `<option value="${z}"${z === ab ? " selected" : ""}>${z} Uhr</option>`).join("")}</select></label>
      <p class="pe-info">${ic("info", 16)}<span>Gesendet wird im Nacht-Update. Es läuft kurz vor 23 Uhr: eine frühere Uhrzeit ändert nichts, eine spätere verlängert das Update um die
        Wartezeit. Die Zeit des Updates selbst änderst du im Chat.</span></p>
      <p class="hint" data-pega-alle${wahl === "alle" ? "" : " hidden"}>«Alle Tage»: Die Aufträge entstehen auf der Seite – öffnest du sie tagelang nicht, bleibt der zuletzt angelegte Stand.</p>
      <p class="hint">${esc(V75().VERSIONS.garmin)}; «Nur Tage mit Häkchen» ist der Standard.</p>
      <p class="warn-t" data-pef hidden></p>${fuss(okKnopf())}`);
    const sel = ov.querySelector("[data-pegab]");
    ov.querySelectorAll("[data-pega]").forEach((b) => (b.onclick = () => {
      wahl = b.dataset.pega; ov.querySelectorAll("[data-pega]").forEach((x) => x.setAttribute("aria-checked", String(x.dataset.pega === wahl)));
      ov.querySelector("[data-pegab-z]").hidden = wahl === "aus"; ov.querySelector("[data-pega-alle]").hidden = wahl !== "alle";
    }));
    sel.onchange = () => (ab = sel.value);
    if (zur) ov.querySelectorAll("[data-pe-z]").forEach((b) => (b.onclick = zur));
    ov.querySelector("[data-peok]").onclick = () => {
      if (wahl === g.modus && ab === g.ab) { if (zur) zur(); else seite(i); return; }
      const t = GARMIN_OPT.find((o) => o[0] === wahl)[1];
      speichernUnd(ov, i, "pe-garmin", { modus: wahl, ab }, wahl === "aus" ? "Automatisch senden ist aus." : `Garmin senden: ${t}, ab ${ab} Uhr am Vortag.`, zur);
    };
    return ov;
  }
  function sportartText(E) {
    const a = E && E.sportart ? E.sportart : "triathlon", B = { triathlon: "Triathlon – Schwimmen, Rad und Laufen", rad: "Nur Rad – Radrennen und das Training dafür", lauf: "Nur Laufen – Laufrennen und das Training dafür" };
    const jetzt = M.einstellungen({ startBis: V64().addDays(V64().montag(heute()), 1), montag: V64().montag(heute()) });
    return B[a] + (jetzt && jetzt.sportart !== a ? ` – ab der Woche vom ${tagLang(V64().addDays(V64().montag(heute()), 7))}` : "");
  }
  function sportartBlatt(i, zur) {
    const E = M.einstellungen(), ab = tagLang(V64().addDays(V64().montag(heute()), 7));
    let wahl = E.sportart || "triathlon";
    const OPT = [["triathlon", "Triathlon", "Schwimmen, Rad und Laufen wie bisher (Aufteilung 20/50/30 an der Spitze)"],
      ["rad", "Nur Rad", "für Radrennen: zwei Schlüsseleinheiten ab 6 h, lange Ausfahrt am Samstag, sonst locker"],
      ["lauf", "Nur Laufen", "für Laufrennen: zweite Schlüsseleinheit ab 4,5 h, langer Lauf am Sonntag, Aufbau-Check wie bisher"]];
    const ov = V59().blatt("pe", `<div class="blatt-titel">${ic("flagge", 34)}<h2 id="v59-ov-h" tabindex="-1">Sportart</h2>
        <p class="sub">Wofür der Plan gedacht ist.</p></div>
      <div class="pe-start pe-modus" role="radiogroup" aria-label="Sportart">${OPT.map(([k, t, u]) =>
        `<button type="button" role="radio" aria-checked="${k === wahl}" data-pesa="${k}"><b>${t}</b><small>${u}</small></button>`).join("")}</div>
      <p class="pe-info">${ic("info", 16)}<span>Mit «Nur Rad» bzw. «Nur Laufen» plant die Seite nur diese Sportart: die Wochenstunden kommen aus deinem Training in dieser Sportart,
        Tests nur für sie (ohne CSS-Test), der Schwimmkurs fällt weg. Deine Daten bleiben alle erhalten; zurück auf Triathlon geht jederzeit.</span></p>
      <p class="hint">${esc(V64().VERSIONS.sportart)}: gilt ab der Woche vom ${ab}; die laufende Woche bleibt, wie sie ist (eigene Festlegungen, Wissen Kapitel «planeinstellungen»).</p>
      <p class="warn-t" data-pef hidden></p>${fuss(okKnopf())}`);
    ov.querySelectorAll("[data-pesa]").forEach((b) => (b.onclick = () => {
      wahl = b.dataset.pesa; ov.querySelectorAll("[data-pesa]").forEach((x) => x.setAttribute("aria-checked", String(x.dataset.pesa === wahl)));
    }));
    ov.querySelector("[data-peok]").onclick = () => {
      if (wahl === (E.sportart || "triathlon")) { if (zur) zur(); else seite(i); return; }
      speichernUnd(ov, i, "pe-sportart", { art: wahl }, `Sportart: ${OPT.find((o) => o[0] === wahl)[1]} – gilt ab der Woche vom ${ab}.`, zur);
    };
    return ov;
  }
  /** Ausnahme einer kommenden Woche anzeigen und auf die Regel zurücksetzen (entfernt). */
  function kraftWocheBlatt(mo, i) {
    const E = M.einstellungen(), D = V76(), x = (E.kraftWochen || {})[mo]; if (!D || !x) return null;
    const ov = V59().blatt("pe", `<div class="blatt-titel">${ic("ausnahme", 34)}<h2 id="v59-ov-h" tabindex="-1">Woche vom ${tagLang(mo)}</h2>
        <p class="sub">${x.aus ? "Krafttraining in dieser Woche ausgelassen." : `Krafttraining in dieser Woche am ${esc(D.TAGE[wtVon(x.tag) - 1])}${x.uhrzeit ? " um " + esc(x.uhrzeit) : ""}.`}</p></div>
      <p class="ek-text">Regel: ${esc(D.text(E.kraft))}.</p>
      <p class="warn-t" data-pef hidden></p>${fuss(`<button type="button" class="btn primary" data-pekw>Wieder nach der Regel ${ic("haken", 18)}</button>`)}`);
    ov.querySelector("[data-pekw]").onclick = () => speichernUnd(ov, i, "pe-kraft-" + mo, { entfernt: true }, `Woche vom ${tagLang(mo)}: wieder nach der Regel.`);
    return ov;
  }
})();
