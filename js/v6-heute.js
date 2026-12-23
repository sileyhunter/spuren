/* V6.0.1 Heute (design-1.0, profil-1.0, status-1.0): drei Kacheln (Bereitschaft, Status, Check-in), «Heutiges Training» als Karten mit
   Zonen-Chips und Balkenprofil, jede Einheit als Blatt (Ablauf, Schritte mit Zonen, «Passende Route finden»), «Optionen für heute» und die
   Wochenleiste Mo–So. Rechenteile in js/v6.js, Workout lesen in js/training-route.js (workout-1.1), Check-in und Blätter in js/v59.js.
   Die Seite schreibt nichts nach Garmin oder Enduco; fehlende Werte bleiben leer. */
(function () {
  "use strict";
  const H = (window.V6H = window.V6H || {});
  const $ = (id) => document.getElementById(id);
  const V6 = () => window.V6, TR = () => window.TR, UI = () => window.V5UI, V59 = () => window.V59, L = () => window.V59L;
  const isNum = (x) => typeof x === "number" && isFinite(x);
  let C = null;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const heuteISO = () => C.iso(C.today);
  const SPORT_WORT = { rad: "Rad", lauf: "Laufen", schwimm: "Schwimmen", wandern: "Wandern", ski: "Ski", kraft: "Kraft", andere: "Training" };
  const spFarbe = (sp) => `var(--sp-${["rad", "lauf", "schwimm", "wandern", "ski"].includes(sp) ? sp : "andere"})`;
  const tagText = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("de-CH", { weekday: "long", day: "numeric", month: "long" });
  const ROUTBAR = ["rad", "lauf", "wandern"];

  /* ---------- Einheiten: geplant heute (Garmin-Kalender) und neu von Enduco ohne Datum ---------- */
  function einheit(p, key) {
    const T = TR(), D = C.D;
    const sport = (T && T.GARMIN_SPORT[p.sport]) || p.sport || "andere";
    let wo = null;
    try { wo = T ? T.workout(Object.assign({}, p, { sport_plan: sport }), { zonen: T.zonen(D.zonen) }) : null; } catch (e) { console.error(e); }
    const pr = wo ? V6().profil(wo, T.zonen(D.zonen).skalen) : null;
    return { key, p, sport, wo, pr, dauer: wo && isNum(wo.dauer_s) ? wo.dauer_s : isNum(p.dur_s) ? p.dur_s : null };
  }
  H.heute = function () {
    const D = C.D, day = heuteISO(), out = [];
    (D.planned || []).forEach((p, i) => { if (p && p.date === day) out.push(einheit(p, "p:" + i)); });
    return out;
  };
  H.neu = function () { return (C.D.workouts_neu || []).slice(0, 5).map((w, i) => einheit(w, "n:" + i)); };
  function finde(key) {
    const [art, n] = String(key).split(":"), D = C.D;
    const p = art === "p" ? (D.planned || [])[+n] : art === "n" ? (D.workouts_neu || [])[+n] : null;
    return p ? einheit(p, key) : null;
  }
  H.planDauer = function (p) { C = C || (UI() && UI().C); if (!C) return p.dur_s || null; const e = einheit(p, null); return e.dauer; };
  /** V6.4: Einheit mit Balkenprofil (für die Intensitätsverteilung des Enduco-Plans in «Woche nach Modell»). */
  H.profilVon = function (p) { C = C || (UI() && UI().C); return C && V6() ? einheit(p, null) : null; };
  /** Fokus-Intensitäten einer geplanten Einheit (für die Punkte im Kalender). */
  H.fokus = function (p) { C = C || (UI() && UI().C); if (!C || !V6()) return []; const e = einheit(p, null); return e.pr ? e.pr.fokus.map((f) => f.key) : []; };
  /** Karte einer Einheit (Kalender-Tagesliste): key «p:<Stelle in planned>» oder «n:<Stelle in workouts_neu>». */
  H.karteHTML = function (key, klein) { C = C || (UI() && UI().C); if (!C || !V6()) return ""; const e = finde(key); return e ? karte(e, klein) : ""; };

  /* ---------- Zeichnen ---------- */
  H.zeichnen = function () {
    C = UI() && UI().C; if (!C || !V6()) return;
    V6().farbenLesen();
    try { kacheln(); } catch (e) { console.error(e); }
    try { plan(); } catch (e) { console.error(e); }
    try { woche(); } catch (e) { console.error(e); }
    try { if (window.V83UI && window.V83UI.heute) window.V83UI.heute(); } catch (e) { console.error(e); }   // V8.3 Tagescoach
  };

  /* ---------- Kacheln: Bereitschaft, Status, Check-in ---------- */
  const BEREIT = { bereit: ["Bereit", "--good"], normal: ["Normal", "--fg"], vorsichtig: ["Vorsicht", "--warn"], "nicht beurteilbar": ["offen", "--muted"] };
  const kurzDatum = (iso) => `${+String(iso).slice(8, 10)}.${+String(iso).slice(5, 7)}.`;       // «8.12.»: dateCH liefert «8.12.2026», mit slice(0, 6) blieb bei einstelligem Tag «8.12.2» stehen
  function befundHeute() { const u = UI(); return u ? u.befinden().find((b) => b.date === heuteISO()) || null : null; }
  function ciAus() { try { return localStorage.getItem((C.IS_DEMO ? "demo." : "") + "sf.ci.aus") === heuteISO(); } catch (e) { return false; } }
  function morgenTag() {
    const D = C.D, day = heuteISO();
    for (let i = 0; i < 8; i++) { const d = L().addDays(day, -i), x = (D.days || []).find((z) => z.date === d); if (x && (isNum(x.hrv) || isNum(x.rhr) || isNum(x.sleepScore))) return d; }
    return null;
  }
  function kacheln() {
    const box = $("heute-kacheln"); if (!box) return;
    const r = UI() && UI().lastReadiness, [bw, bf] = r ? BEREIT[r.status] || [r.status, "--fg"] : ["…", "--muted"];
    const tag = morgenTag(), pa = C.pmcHeute ? C.pmcHeute() : null, st = pa ? V6().status(pa.form) : null;
    const b = befundHeute(), aus = !b && ciAus();
    const sg = (v) => (v > 0 ? "+" + v : v < 0 ? "−" + Math.abs(v) : "0");
    const ciSub = b ? (b._lokal ? (C.IS_DEMO ? "nur hier (Demo)" : "auf dem Gerät") : "in den Daten") : aus ? "übersprungen" : "5 kurze Fragen";
    const cs = b && L().checkinSumme ? L().checkinSumme(b) : null;           // V9.99.5: Normal oder Erhöht und Summe (nur Einträge auf der 7er-Skala)
    const ciWort = b ? (cs ? (cs.klasse === "normal" ? "Normal" : "Erhöht") : "erledigt") : aus ? "später" : "offen", ciFarbe = b ? (cs && cs.klasse === "erhoeht" ? "--warn" : "--good") : aus ? "--muted" : "--fg";
    box.innerHTML = `
      <button type="button" class="kachel" data-v6="bereit" aria-label="Ampel, Bereitschaft heute: ${esc(bw)} – Einzelheiten">
        <span class="k-kopf">${V6().icon("ampel", 15)}Ampel</span><b class="k-wert k-farbe" style="--kc:var(${bf})">${esc(bw)}</b>
        <small>${!r ? "wird berechnet" : tag === heuteISO() ? (r.indikatoren && r.indikatoren.erholung && r.indikatoren.erholung.wert != null ? "Erholung " + r.indikatoren.erholung.wert + " %" : "Morgenwerte heute") : tag ? "Werte vom " + esc(kurzDatum(tag)) : "keine Morgenwerte"}</small></button>
      <button type="button" class="kachel" data-v6="optionen" aria-label="Trainingsstatus zu Tagesbeginn: ${esc(st ? st.name : "offen")} – Optionen für heute">
        <span class="k-kopf">${V6().icon("status", 15)}Status</span><b class="k-wert${st ? " st-farbe" : ""}" style="${st ? `--stc:${st.farbe}` : "color:var(--muted)"}">${esc(st ? st.name : "offen").replace("Formverlust", "Form&shy;verlust")}</b>
        <small>${pa ? "Form " + sg(pa.form) : "ohne Einheiten"}</small></button>
      <button type="button" class="kachel" data-v6="checkin" aria-label="Check-in: ${b ? (cs ? `${ciWort}, ${cs.summe} von ${cs.max}` : "erledigt") : aus ? "übersprungen" : "offen"} – Übersicht öffnen">
        <span class="k-kopf">${V6().icon("check", 15)}Check-in</span><b class="k-wert" style="color:var(${ciFarbe})">${ciWort}</b>
        <small>${esc(cs ? `${cs.summe} von ${cs.max}` : ciSub)}</small></button>`;
    binden(box);
  }

  /* ---------- Heutiges Training ---------- */
  function chips(e, max) { const F = e.pr ? e.pr.fokus.concat(e.pr.fokusOffen || []) : []; return F.length ? F.slice(0, max || 3).map((f) => V6().zchip(f.key)).join("") : ""; }
  function zahlen(e) {
    const z = [[geschaetzt(e) + V6().dauerText(e.dauer), "Dauer"]];
    const dist = e.wo && isNum(e.wo.distanz_m) ? e.wo.distanz_m : null;
    if (dist) z.push([V6().distanzText(dist), "Distanz"]);
    if (e.pr && e.pr.intensiv_s > 0) z.push([V6().dauerText(e.pr.intensiv_s), "ab Zone 3"]);
    return z.map(([w, l]) => `<div><b>${esc(w)}</b><span>${esc(l)}</span></div>`).join("");
  }
  const geschaetzt = (e) => (e.wo && /geschätzt/.test(e.wo.dauer_quelle || "") ? "≈ " : "");
  function karte(e, klein) {
    const titel = e.p.title || e.p.name || SPORT_WORT[e.sport] || "Training";
    const q = e.p.quelle || (e.key[0] === "n" ? "neu von Enduco, noch ohne Datum" : "Garmin-Kalender");
    return `<div class="card ek-karte${klein ? " klein" : ""}">
      <div class="ek-oben"><span class="ek-sport" style="--sp:${spFarbe(e.sport)}">${V6().sportIcon(e.sport, klein ? 18 : 22)}</span>
        <div class="ek-titel"><b>${esc(titel)}</b><span>${esc(SPORT_WORT[e.sport] || e.sport)}${klein && isNum(e.dauer) ? " · " + esc(geschaetzt(e) + V6().dauerText(e.dauer)) : ""} · ${esc(q)}</span></div>
        <div class="ek-chips">${chips(e, klein ? 2 : 3)}</div></div>
      ${klein ? "" : `<div class="ek-zahlen">${zahlen(e)}</div>`}
      ${e.pr && e.pr.balken.length ? V6().profilSVG(e.pr, { h: klein ? 28 : 44 }) : `<p class="ek-ohne">Keine Schritte im Kalender – Ziele siehe Garmin.</p>`}
      <button type="button" class="ek-auf" data-ek="${esc(e.key)}" aria-label="Einheit öffnen: ${esc(titel)}"></button></div>`;
  }
  /** V7 heute-7.0: Heutiges Training = erledigte Garmin-Aktivitäten von heute und die Einheiten aus Mein Plan (eigenplan-1.0).
      Enduco-Workouts (Garmin-Kalender, «neu von Enduco») erscheinen hier nicht mehr – sie bleiben gespeichert und zählen im Planvergleich. */
  function plan() {
    const box = $("heute-plan"); if (!box) return;
    const D = C.D, day = heuteISO(), st = L().standText(D.updated, day, D.updated_lauf), U = window.V7UI;
    const X = U ? U.meinTag(day) : null, rennen = X && X.t.rennen, E = X && !rennen ? X.t.einheiten : [];
    const A = (D.activities || []).filter((a) => a && a.date === day);
    // V9.1 zusammen-1.0: eine erfasste Aktivität derselben Sportart erledigt eine geplante Einheit (V7.6: Krafttraining) – die Einheit steht dann nicht mehr
    // daneben, die Aktivität zeigt «Passt zu: …»; nicht zugeordnete Einheiten bleiben sichtbar
    const Z = window.V91 ? window.V91.zuordnen(E, A, { sportVon: V6().sportVon }) : null;
    const karten = Z ? Z.offen.map((e) => ({ e, erledigt: false })) : E.map((e) => ({ e, erledigt: false }));
    const leer = !A.length && !E.length && !rennen;
    // V7.4 ampel-plan-1.0: Anpassung durch die Ampel (Gründe, ursprüngliche Einheit, «Trotzdem wie geplant») und «Woche anpassen?»
    let ampel = ""; try { ampel = window.V74UI && X ? window.V74UI.banner(day, X.t) + (window.V74UI.krankKarte ? window.V74UI.krankKarte(day) : "") + (window.V74UI.grossKarte ? window.V74UI.grossKarte(day, X.K) : "") + window.V74UI.erholungKarte(day, X.K) : ""; } catch (e) { console.error(e); }
    let nau = ""; try { nau = window.V66UI && window.V66UI.nichtAufUhr && X ? window.V66UI.nichtAufUhr(day, X.t) : ""; } catch (e) { console.error(e); }          // V9.99.120 senden-sichtbar-1.0: gescheitertes Senden gehört auf die Startseite
    let kurs = ""; try { kurs = window.V75UI && window.V75UI.kursFrage && day === heuteISO() ? window.V75UI.kursFrage() : ""; } catch (e) { console.error(e); }          // V9.99.124 kurs-bloecke-1.0: einmalige Frage nach dem letzten Kurstag
    let wetter = ""; try { wetter = window.WP && day === heuteISO() ? window.WP.karteHTML() : ""; } catch (e) { console.error(e); }          // V9.78.0 wetter-plan-1.0: einmalige Frage
    box.innerHTML = `<div class="ek-kopfzeile"><div><h2>Heutiges Training</h2>${st ? `<span class="ek-stand">${esc(st.text)}</span>` : ""}</div>
        <button type="button" class="btn" data-v6="optionen">Optionen ${V6().icon("plus", 18)}</button></div>
      ${ampel}${wetter}${kurs}${nau}
      ${rennen ? `<div class="card ek-test v7-rennen">${V6().icon("flagge", 18)}<b>${esc(rennen.name)}</b><small>Renntag</small></div>` : ""}
      ${U ? A.map((a) => U.aktKarte(a, Z ? Z.von.get(a.id) : null)).join("") : ""}
      ${U ? karten.map((k) => k.erledigt ? U.einheitKarte(k.e, day, true).replace('class="card ek-karte v7-ek klein"', 'class="card ek-karte v7-ek klein v7-erl"') : U.einheitKarte(k.e, day) + (window.VPUI ? window.VPUI.zeile(day, k.e) : "")).join("") : ""}
      ${leer ? `<div class="card ek-leer"><p>${X && X.t.gesperrt ? "Heute ist gesperrt – kein Training geplant." : X && X.t.ampel && X.t.ampel.status === "krank" && !X.t.ampel.trotzdem ? "Heute Ruhetag (Krankheitszeichen)." : "Für heute ist nichts geplant."}</p>
        ${X && !X.t.gesperrt ? `<button type="button" class="btn" data-v7add>${V6().icon("plus", 16)} Training planen</button>` : ""}</div>` : ""}
      ${beineHinweis(day)}
      ${testHinweis(day)}`;
    binden(box);
    if (U) U.binden(box);
    if (window.V74UI) { window.V74UI.binden(box); window.V74UI.pruefen(); }
    if (window.V66UI && window.V66UI.nauBinden) window.V66UI.nauBinden(box, () => H.zeichnen());
    if (window.V75UI && window.V75UI.kursBinden) window.V75UI.kursBinden(box, () => H.zeichnen());
    if (window.WP) window.WP.binden(box);     // V7.4: Entscheid von heute speichern, wenn er sich geändert hat
    const add = box.querySelector("[data-v7add]");
    if (add) add.onclick = () => { if (window.V66UI && window.V66UI.hinzufuegen) window.V66UI.hinzufuegen(day, () => V59().schliessen()); };
  }
  /** V9.31.0 kraft-last-1.0: nach einer Krafteinheit sind die Beine 48 h belastet (Oberkörper allein 24 h) – ein Satz, solange das Fenster läuft; der Planer und der Coach beachten es. */
  function beineHinweis(day) {
    try {
      const F = window.FK; if (!F || !F.beineBelastet) return "";
      const n = new Date(), hhmm = `${String(n.getHours()).padStart(2, "0")}:${String(n.getMinutes()).padStart(2, "0")}`;
      const b = F.beineBelastet(C.D.activities, day, hhmm); if (!b) return "";
      const wt = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"][new Date(`${b.datum}T12:00:00`).getDay()];
      return `<p class="hint ek-beine">Beine nach Kraft belastet bis ${wt} ${esc(b.zeit)} – keine harte Rad- oder Laufeinheit.</p>`;
    } catch (e) { console.error(e); return ""; }
  }
  /** V6.2 testplan-1.0: Test heute oder morgen (eingetragen oder Vorschlag nach Regel) – nur Hinweis, nichts wird nach Garmin geschrieben. */
  function testHinweis(day) {
    if (!C.tests) return "";
    const morgen = L().addDays ? L().addDays(day, 1) : null, NAME = { stufentest: "Stufentest", check: "Laktat-Kurzcheck", css: "CSS-Test" };
    // V9.99.25 krank-rueckkehr-1.0: in der Krankheits- und Rückkehr-Sperre kein «Test heute/morgen»
    let gesperrt = () => false;
    try { const E = window.V75UI && window.V75UI.einstellungen ? window.V75UI.einstellungen() : null, P = E && window.V75 && window.V75.krankPlan ? window.V75.krankPlan(E, day) : null; if (P && P.sperreBis) gesperrt = (d) => d >= P.sperreVon && d <= P.sperreBis; } catch (e) { console.error(e); }
    const T = C.tests().filter((t) => !t.done && (t.date === day || t.date === morgen) && !gesperrt(t.date));
    return T.map((t) => `<div class="card ek-test"><span class="abschnitt">${V6().icon("ampel", 15)}${t.date === day ? "Test heute" : "Test morgen"}${t.status === "vorschlag" ? " · Vorschlag" : ""}</span>
      <b>${esc(NAME[t.kind] || t.kind)}${t.kind === "stufentest" && t.sport ? ({ lauf: " Laufen", rad: " Rad", beide: " Rad und Laufen" }[t.sport] || "") : ""}</b><small>${esc(t.note || "")}</small></div>`).join("");
  }

  /* ---------- Einheit als Blatt ---------- */
  function schrittZeile(s, e) {
    const W = V6(), z = W.schrittZone(s, e.wo, TR().zonen(C.D.zonen).skalen), farbe = z ? W.ZONEN[z.key].farbe : W.ZONEN.offen.farbe;
    const dauer = isNum(s.dauer_s) ? W.blockText(s.dauer_s) : isNum(s.distanz_m) ? W.distanzText(s.distanz_m) : "offen";
    const zusatz = [];
    if (!isNum(s.dauer_s) && isNum(s.dauer_est)) zusatz.push("≈ " + W.blockText(s.dauer_est));
    if (s.cad && isNum(s.cad.lo) && isNum(s.cad.hi) && s.cad.hi > 0) zusatz.push(`Kadenz ${Math.round(s.cad.lo)}–${Math.round(s.cad.hi)}`);
    const name = e.sport === "schwimm" ? W.schrittName(s.text) : null;
    const ziel = W.zielText(s, e.wo);
    // V7.2: Übung erklären («i») und Hilfsmittel des Schritts (Garmin equipment_type)
    const SWm = window.SW, ueb = name && SWm ? SWm.finde(name) : null, ger = s.geraet && SWm ? SWm.HILFSMITTEL[SWm.GARMIN_GERAET[s.geraet]] || s.geraet : null;
    if (ger) zusatz.push(ger);
    return `<li class="ek-s" style="--zc:${farbe}"><div class="ek-s-d"><b>${esc(dauer)}</b><span>${esc(W.schrittTyp(s, e.wo))}</span></div>
      <div class="ek-s-m"><span>${ziel ? esc(ziel) : s.typ === "rest" ? "" : "ohne Zielbereich"}</span>${name ? `<small>${esc(name)}</small>` : ""}${zusatz.length ? `<small>${esc(zusatz.join(" · "))}</small>` : ""}</div>
      ${z && z.key !== "pause" ? W.zchip(z.key) : ""}${ueb ? `<button type="button" class="sw-i" data-swu="${esc(ueb.id)}" aria-label="Übung erklären: ${esc(ueb.name)}">i</button>` : ""}</li>`;
  }
  function schritteListe(e) {
    const W = V6(), sk = TR().zonen(C.D.zonen).skalen;
    return W.bloecke(e.wo).map((b) => {
      if (b.art === "einzel") return schrittZeile(b.schritte[0], e);
      const ks = b.schritte.map((s) => W.schrittZone(s, e.wo, sk)).filter((z) => z && z.key !== "pause");
      const top = ks.sort((x, y) => W.ZONEN[y.key].stufe - W.ZONEN[x.key].stufe)[0];
      return `<li class="ek-wdh"><div class="ek-wdh-k">${b.n} ×${top ? " " + esc(W.ZONEN[top.key].name) : ""}</div><ol>${b.schritte.map((s) => schrittZeile(s, e)).join("")}</ol></li>`;
    }).join("");
  }
  function zonenSkala(e) {
    const W = V6(), F = e.pr ? e.pr.fokus.concat(e.pr.fokusOffen || []) : [], fokus = new Map(F.map((f) => [f.key, f.anteil]));
    const an = (k) => fokus.has(k) || (k === "vo2" && fokus.has("z5"));
    return `<div class="zskala" role="img" aria-label="Zonenskala, hervorgehoben: ${esc(F.map((f) => W.ZONEN[f.key].name).join(", ") || "keine")}">
      ${W.SKALA_REIHE.map((k) => `<span class="${an(k) ? "an" : ""}" style="--zc:${W.ZONEN[k].farbe}"></span>`).join("")}</div>
      <div class="ek-fokus">${F.map((f) => `<span>${W.zchip(f.key)}<small>${isNum(f.anteil) ? Math.round(f.anteil * 100) + " %" : "Dauer offen"}</small></span>`).join("") || `<span class="muted">Ohne Zielbereiche keine Fokus-Intensität.</span>`}</div>`;
  }
  H.einheit = function (key, opt) {   // V6.6: opt wie bei einheitP (z. B. nachher: «Zurück» führt ins Tagesblatt)
    C = UI() && UI().C; if (!C) return;
    const e = finde(key); if (!e) return;
    blatt(e, key, opt || null);
  };
  /** V6.5: beliebige Einheit als Blatt (z. B. aus der Enduco-Bibliothek): p wie ein Kalendereintrag, opt.extra = HTML vor dem Fuss,
   *  opt.datumText statt des Datums (z. B. «exportiert am …»). Ohne «Passende Route finden». */
  H.einheitP = function (p, opt) {
    C = UI() && UI().C; if (!C || !V6()) return;
    // V7.3 einheit-2.0: Bibliotheks-Workouts als ganze Seite (nur lesen, js/v73-ui.js); ohne Schritte weiter als Blatt
    if (Array.isArray(p.steps) && p.steps.length && window.V73UI && window.V73UI.workout && window.V73UI.workout(p, opt || {})) return;
    blatt(einheit(p, null), "x", opt || {});
  };
  function blatt(e, key, opt) {
    opt = opt || {};
    const W = V6(), titel = e.p.title || e.p.name || SPORT_WORT[e.sport] || "Training";
    const q = e.p.quelle || (key[0] === "n" ? "Enduco über Garmin, noch ohne Datum" : "Garmin-Kalender");
    const total = e.pr ? e.pr.breite_s : 0, ca = e.pr && e.pr.ohneDauer ? "≈ " : "";
    const kv = [[geschaetzt(e) + W.dauerText(e.dauer), "Dauer"]];
    if (e.wo && isNum(e.wo.distanz_m)) kv.push([W.distanzText(e.wo.distanz_m), "Distanz"]);
    if (e.pr && e.pr.balken.length) kv.push([(e.pr.ohneDauer && e.pr.intensiv_s ? "≥ " : "") + W.dauerText(e.pr.intensiv_s || 0), "ab Zone 3"]);
    const route = ROUTBAR.includes(e.sport) && window.TRUI && !C.IS_DEMO;
    const rKey = key[0] === "p" ? `${e.p.date}|${key.slice(2)}` : null;
    const html = `<div class="ek-blatt-kopf"><span class="ek-sport gross" style="--sp:${spFarbe(e.sport)}">${W.sportIcon(e.sport, 28)}</span>
        <div><h2 id="v59-ov-h" tabindex="-1">${esc(titel)}</h2><p class="sub">${opt.datumText ? esc(opt.datumText) + " · " : e.p.date ? esc(tagText(e.p.date)) + " · " : ""}${esc(SPORT_WORT[e.sport] || e.sport)} · ${esc(q)}</p></div></div>
      <div class="kv ek-kv">${kv.map(([w, l]) => `<div><b>${esc(w)}</b><span>${esc(l)}</span></div>`).join("")}</div>
      ${e.wo && e.wo.schritte.length ? `
      <h3 class="abschnitt">${W.icon("fokus", 15)}Fokus-Intensitäten</h3>${zonenSkala(e)}
      <h3 class="abschnitt">${W.icon("ablauf", 15)}Ablauf</h3>
      ${W.profilSVG(e.pr, { gross: true, h: 120 })}
      <div class="ek-achse" aria-hidden="true"><span>0</span><span>${ca}${esc(W.dauerText(total / 2))}</span><span>${ca}${esc(W.dauerText(total))}</span></div>
      <ol class="ek-schritte">${schritteListe(e)}</ol>` : `<p class="ek-ohne">Keine Schritte im Kalender – Ziele siehe Garmin.</p>`}
      ${e.wo && e.wo.beschreibung ? `<h3 class="abschnitt">Beschreibung</h3><p class="ek-text">${esc(e.wo.beschreibung)}</p>` : ""}
      ${e.wo && e.wo.hinweise.length ? e.wo.hinweise.map((h) => `<p class="warn-t">${esc(h)}</p>`).join("") : ""}
      ${opt.extra || ""}
      <p class="ek-quelle">Dauer: ${esc((e.wo && e.wo.dauer_quelle) || "unbekannt")}. Zonen und Farben: ${esc((e.wo && e.wo.zonen) || "kein aktives Zonenprofil")}; Balkenhöhe = Lage in der Zone (${esc(W.VERSIONS.profil)}, ${esc(TR().VERSIONS.workout)}). Nur lesen – geändert wird in Enduco bzw. Garmin.</p>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${W.icon("zurueck", 22)}</button>
        ${key === "x" ? "" : route && rKey ? `<button type="button" class="btn primary gross" data-str="${esc(rKey)}">${W.icon("route", 20)} Passende Route finden</button>`
          : route && key[0] === "n" && e.p.wid ? `<button type="button" class="btn primary gross" data-v6str="n:${esc(e.p.wid)}">${W.icon("route", 20)} Passende Route finden</button>` : ""}</div>`;
    const ov = V59().blatt("einheit", html);
    const sb = ov.querySelector("[data-str]"); if (sb) sb.addEventListener("click", () => V59().schliessen());
    if (window.SWUI) window.SWUI.binden(ov, null, () => blatt(e, key, opt));   // V7.2: «i» erklärt die Übung, «Zurück» führt in die Einheit
    const nb = ov.querySelector("[data-v6str]");
    if (nb) nb.onclick = () => { V59().schliessen(); if (window.APP) { window.APP.showTab("karte"); window.APP.setPlanActive(true); } window.TRUI.show({ key: nb.dataset.v6str }); };
    if (opt.nachher) opt.nachher(ov);
  }

  /* ---------- Optionen für heute ---------- */
  function gehe(view, id) {
    V59().schliessen();
    if (window.APP && window.APP.showTab) window.APP.showTab(view); else location.hash = "#" + view;
    if (id) setTimeout(() => { const el = $(id); if (el) el.scrollIntoView(weich({ block: "start" })); }, 120);
  }
  H.optionen = function () {
    C = UI() && UI().C; if (!C) return;
    const W = V6(), pa = C.pmcHeute ? C.pmcHeute() : null, st = pa ? W.status(pa.form) : null;
    const sg = (v) => (v > 0 ? "+" + v : v < 0 ? "−" + Math.abs(v) : "0");
    const lage = pa ? W.statusLage(pa.form) : null;
    // V9.99.80 optionen-heute-3.0: erst die Zeilen wie bei enduco (Training planen = «Add Workout», Eigene Aktivität planen, Editier-Modus), dann die eigenen
    const akt = [
      ["check", "Check-in", befundHeute() ? "Befinden von heute ansehen oder ändern" : "Fünf kurze Fragen zum Befinden", "checkin"],
      ["plus", "Training planen", "Eigene Einheit für heute (Mein Plan)", "hinzu"],
      ["stift", "Editier-Modus", "Einheiten im Kalender hinzufügen, löschen, bearbeiten", "editieren"],
      ["kalender", "Eigene Aktivität planen", "Sportart, Dauer und Anstrengung", "eigen"],
    ];
    if (pa && window.SVUI) akt.push(["status", "Training Status", "Verlauf über Monate, Tage je Zustand", "statusverlauf"]);   // V9.99.7 status-verlauf-1.0
    akt.push(["energie", "Verpflegung erfassen", "Fueling einer Einheit (Ausdauer)", "fueling"], ["trend", "Laktat eintragen", "Kurzcheck oder Stufentest (Laktat)", "laktat"],
      ["schwimm", "CSS-Test eintragen", "400 m und 200 m (Schwimmen)", "css"]);
    if (window.AIMP) akt.splice(4, 0, ["plus", "Aktivität aus Datei importieren", "Eine .fit- oder .tcx-Datei von diesem Gerät", "datei"]);   // V9.99.94 datei-import-1.0: nach «Eigene Aktivität planen», die ersten vier Zeilen bleiben wie bei enduco
    if (!pa) akt.push(["info", "So wird gerechnet", "Planen und Garmin kurz erklärt", "rechnung"]);   // V9.99.47 optionen-heute-2.0: ohne Status steht die Zeile in der Liste, sonst im Statusblock
    const html = `<div class="blatt-titel">${W.icon("plus", 34)}<h2 id="v59-ov-h" tabindex="-1">Optionen für heute</h2></div>
      ${pa ? `<div class="kv ek-kv"><div><b>${pa.fitness}</b><span>Fitness</span></div><div><b>${pa.ermuedung}</b><span>Ermüdung</span></div><div><b>${sg(pa.form)}</b><span>Form</span></div></div>
      <div class="st-block"><div class="st-kopf"><span class="abschnitt">${W.icon("status", 15)}Trainingsstatus</span><b class="st-farbe" style="--stc:${st.farbe}">${esc(st.name)}</b></div>
        <div class="st-skala" role="img" aria-label="Form ${sg(pa.form)} auf der Skala von hoher Belastung bis Formverlust">${W.statusBaender().map((b) => `<i style="left:${(b.von * 100).toFixed(1)}%;width:${((b.bis - b.von) * 100).toFixed(1)}%;background:${b.farbe}"></i>`).join("")}<span class="st-marke" style="left:${(lage * 100).toFixed(1)}%"></span></div>
        <div class="st-enden"><span>hohe Belastung</span><span>Formverlust</span></div>
        <p class="st-text">${esc(st.text)}.</p>
        <button type="button" class="ek-mehr" data-akt="rechnung">So wird gerechnet ${W.icon("weiter", 16)}</button></div>`
        : `<p class="ek-ohne">Für den Trainingsstatus fehlen noch Einheiten.</p>`}
      <ul class="v6-aktionen">${akt.map(([ic, t, s, a]) => `<li><button type="button" data-akt="${a}">${W.icon(ic, 22)}<span><b>${esc(t)}</b><small>${esc(s)}</small></span>${W.icon("weiter", 18)}</button></li>`).join("")}</ul>
      ${schnellHTML()}
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${W.icon("zurueck", 22)}</button></div>`;
    const ov = V59().blatt("optionen", html);
    schnellBinden(ov);
    ov.querySelectorAll("[data-akt]").forEach((b) => (b.onclick = () => {
      const a = b.dataset.akt;
      if (a === "checkin") { V59().checkinUebersicht(); return; }
      if (a === "rechnung") { H.rechnung(); return; }
      if (a === "statusverlauf") { window.SVUI.blatt({ zurueck: () => H.optionen() }); return; }   // ‹ führt zurück zu «Optionen für heute»
      if (a === "fueling") gehe("ausdauer", "fu-card");
      if (a === "laktat") gehe("laktat");
      if (a === "css") gehe("schwimmen", "sw-css-card");
      if (a === "editieren") { gehe("kalender"); setTimeout(() => { const b = $("kal-bearb"); if (b) b.click(); }, 260); }   // Kalender öffnen, dann «Bearbeiten» wie dort angetippt
      if (a === "eigen" && window.V66UI && window.V66UI.eigeneAktivitaet) window.V66UI.eigeneAktivitaet(heuteISO(), () => H.optionen());   // ‹ führt zurück zu «Optionen für heute»
      if (a === "datei" && window.AIMP) { window.AIMP.waehlen({ zurueck: () => H.optionen() }); return; }   // V9.99.94 datei-import-1.0: Auswahl, Vorschau, «Importieren»; ‹ führt zurück zu den Optionen
      if (a === "hinzu" && window.V66UI && window.V66UI.hinzufuegen) window.V66UI.hinzufuegen(heuteISO(), () => V59().schliessen());
    }));
  };
  /* V9.99.80 optionen-heute-3.0 (Auftrag Chat 5, enduco 013): unten im Blatt Sportart und Dauer-Schieber – «Zu heute hinzufügen» legt eine eigene Aktivität auf heute (wie «Eigene Aktivität planen»,
     Anstrengung 3 = locker; Mein Plan, nichts geht nach Garmin). Mit TL ≈ nach der gleichen Rechnung wie die Karten (V66UI.lastGeplant, tl-plan-1.1); ohne Schätzung steht keine Zahl. Heute gesperrt
     oder Renntag: kein Schieber. Gespeichert wird nur mit dem Knopf, nie beim Ziehen. */
  const SCHNELL_SP = [["rad", "Rad"], ["lauf", "Laufen"], ["schwimm", "Schwimmen"]];
  const schnellMoeglich = () => { try { const X = window.V7UI ? window.V7UI.meinTag(heuteISO()) : null; return !!(X && !X.t.gesperrt && !X.t.rennen && window.V66UI && window.V66UI.aendern && window.V66 && window.V64); } catch (e) { return false; } };
  function schnellHTML() {
    if (!schnellMoeglich()) return "";
    const W = V6();
    return `<div class="oh-schnell" data-oh-schnell><h3 class="abschnitt">Zu heute hinzufügen</h3>
      <div class="row mp-vf-wahl" role="radiogroup" aria-label="Sportart">${SCHNELL_SP.map(([k, n], i) => `<button type="button" class="chip" role="radio" data-ohsp="${k}" aria-checked="${i === 0}" aria-pressed="${i === 0}"><span class="mo-sp" style="--sp:${spFarbe(k)}">${W.sportIcon(k, 14)}</span>${esc(n)}</button>`).join("")}</div>
      <label class="mp-dauer"><span>Dauer</span><input type="range" min="15" max="300" step="15" value="60" data-ohdauer aria-label="Dauer in Minuten"><output data-ohdout aria-live="polite"></output></label>
      <p class="warn-t" data-ohfehler hidden></p>
      <button type="button" class="btn primary gross" data-ohok>${W.icon("plus", 18)} Zu heute hinzufügen</button></div>`;
  }
  function schnellBinden(ov) {
    const box = ov.querySelector("[data-oh-schnell]"); if (!box) return;
    const W = V6(), $q = (x) => box.querySelector(x), du = $q("[data-ohdauer]"), fe = $q("[data-ohfehler]");
    const sport = () => ($q('[data-ohsp][aria-pressed="true"]') || {}).dataset.ohsp || "rad";
    const einheit = () => ({ vorlage: "eigen", titel: `${(SCHNELL_SP.find((x) => x[0] === sport()) || [0, "Aktivität"])[1]} nach Gefühl`, sport: sport(), dauer: +du.value, rpe: 3 });
    const zeige = () => {
      let tl = null;
      try {
        const X = window.V7UI.meinTag(heuteISO()), BZ = window.V66.bezug(window.TR ? window.TR.zonen(C.D.zonen).skalen : null, X && X.K && X.K.css ? X.K.css.s : null);
        const L = window.V66UI.lastGeplant ? window.V66UI.lastGeplant(einheit(), BZ) : null; tl = L && isNum(L.tl) && L.tl > 0 ? L.tl : null;
      } catch (e) { tl = null; }
      $q("[data-ohdout]").textContent = W.dauerText(+du.value * 60) + (tl != null ? ` · ≈ ${tl} TL` : "");
    };
    du.oninput = zeige; zeige();
    box.querySelectorAll("[data-ohsp]").forEach((b) => (b.onclick = () => { box.querySelectorAll("[data-ohsp]").forEach((x) => { x.setAttribute("aria-pressed", String(x === b)); x.setAttribute("aria-checked", String(x === b)); }); zeige(); }));
    $q("[data-ohok]").onclick = async () => {
      const ds = heuteISO(), mo = window.V64.montag(ds), ok = $q("[data-ohok]"); ok.disabled = true; fe.hidden = true;
      let f = null; try { f = await window.V66UI.aendern(mo, { art: "hinzufuegen", date: ds, einheit: einheit() }); } catch (e) { console.error(e); f = "Das Speichern hat nicht geklappt."; }
      if (f) { fe.textContent = f; fe.hidden = false; ok.disabled = false; return; }
      V59().schliessen();
    };
  }
  /** V9.99.47 optionen-heute-2.0: Erklärung zu «Optionen für heute» hinter «So wird gerechnet ›»; ohne interne Kürzel. ‹ führt zurück zu den Optionen. */
  H.rechnung = function () {
    C = UI() && UI().C; if (!C) return;
    const W = V6(), pa = C.pmcHeute ? C.pmcHeute() : null;
    const html = `<div class="blatt-titel">${W.icon("info", 34)}<h2 id="v59-ov-h" tabindex="-1">So wird gerechnet</h2></div>
      ${pa ? `<div class="ek-rechnung"><h3>Trainingsstatus</h3>
        <p>Form = Fitness − Ermüdung. Stand zu Tagesbeginn: Fitness und Ermüdung bis ${esc(pa.bis ? kurzDatum(pa.bis) : "gestern")}; die Einheiten von heute zählen ab morgen früh, wie bei der Ampel.</p>
        <p>Die Bänder folgen Coggan, die Wörter sind eigene. Kein medizinisches Mass.</p></div>` : ""}
      <div class="ek-rechnung"><h3>Eigene Einheiten und Garmin</h3>
        <p>Eigene Einheiten planst du in Mein Plan (Kalender, Tag antippen). Nach Garmin geht nur, was du mit «An Garmin senden» auslöst.</p></div>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-rz-zur aria-label="Zurück">${W.icon("zurueck", 22)}</button></div>`;
    const ov = V59().blatt("optionen", html);
    ov.querySelector("[data-rz-zur]").onclick = () => H.optionen();
  };

  /* ---------- Bereitschaft als Blatt ---------- */
  H.bereitschaft = function () {
    C = UI() && UI().C; if (!C) return;
    const W = V6(), r = UI().lastReadiness, F = window.FK, D = C.D;
    if (!r) return;
    const [bw, bf] = BEREIT[r.status] || [r.status, "--fg"], tag = morgenTag();
    const ring = tag && F && F.ringeVerlauf ? F.ringeVerlauf(D.days, D.activities, tag, 1, { aktBis: F.aktivitaetenBis ? F.aktivitaetenBis(D) : null, lthr: F.lthrAus ? F.lthrAus(D) : null })[0] : null;
    const pz = (v, offen) => (isNum(v) ? v + " %" : offen ? "offen" : "–");
    const ps = (v, offen) => (isNum(v) ? C.fmt(v, 1) + " / 21" : offen ? "offen" : "–");   // belastung-21-1.0
    const html = `<div class="blatt-titel">${W.icon("ampel", 34)}<h2 id="v59-ov-h" tabindex="-1">Bereitschaft</h2><b class="bk-wort k-farbe" style="--kc:var(${bf})">${esc(bw)}</b></div>
      <p class="verdict${r.status === "vorsichtig" ? " warn" : ""}">${esc(r.empfehlung)}</p>
      ${r.gruende && r.gruende.length ? `<ul class="bk-gruende">${r.gruende.map((g) => `<li>${esc(g)}</li>`).join("")}</ul>` : ""}
      ${ring ? `<div class="kv ek-kv"><div><b>${pz(ring.erholung)}</b><span>Erholung</span></div><div><b>${pz(ring.schlaf)}</b><span>Schlaf</span></div><div><b>${ps(ring.strain, ring.belastungOffen)}</b><span>Belastung</span></div></div>` : ""}
      ${garminZeile()}
      <p class="ek-quelle">${tag ? (tag === heuteISO() ? "Morgenwerte von heute" : "Morgenwerte vom " + esc(C.dateCH(tag))) : "Keine Morgenwerte"} · Vertrauen ${esc(r.vertrauen)} · ${esc(r.v)}. Kein medizinisches Mass; fehlende Werte werden nicht durch «normal» ersetzt.</p>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${W.icon("zurueck", 22)}</button>
        <button type="button" class="btn primary gross" data-akt="mehr">Einzelheiten</button></div>`;
    const ov = V59().blatt("bereit", html);
    ov.querySelector('[data-akt="mehr"]').onclick = () => gehe("erholung", "rd-wrap");
  };

  /** V6.1 wellness-1.0: Garmins eigene Werte (Readiness, Body Battery beim Aufwachen, Stress gestern) – nur von heute bzw. gestern. */
  function garminZeile() {
    const g = window.V61 ? window.V61.garminTag(C.D.days, heuteISO()) : null;
    if (!g || (g.readiness == null && g.bodyBattery == null && g.stressGestern == null)) return "";
    const w = (v) => (v == null ? "–" : v);
    return `<p class="abschnitt">Garmin</p>
      <div class="kv ek-kv"><div><b>${w(g.readiness)}</b><span>Readiness${g.wort ? " · " + esc(g.wort) : ""}</span></div><div><b>${w(g.bodyBattery)}</b><span>Body Battery beim Aufwachen</span></div>
        <div><b>${w(g.stressGestern)}</b><span>Stress gestern Ø</span></div></div>
      <p class="ek-quelle">Garmins eigene Werte (${esc(window.V61.VERSIONS.wellness)}): gezeigt, nicht in die Ampel eingerechnet.</p>`;
  }

  /* ---------- Wochenleiste Mo–So ---------- */
  function woche() {
    const box = $("wochen-leiste"); if (!box) return;
    const W = V6(), D = C.D, day = heuteISO();
    const mo = window.V64 ? window.V64.montag(day) : day;
    const MP0 = window.V7UI ? window.V7UI.meinPlanWoche(mo).map((x) => ({ date: x.date, sport: x.sport, dur_s: x.dur_s, e: x.e })) : [];   // V7: Mein Plan statt Garmin-Kalender
    // V7.6.1 (Silas' Wunsch vom 17.11.2026): Krafttraining ist ein Zusatz – nicht in Trainings und Dauer, eigene Zeile darunter; in der Tagesleiste bleibt es
    const istK = (a) => (W.sportVon ? W.sportVon(a) : a.sport) === "kraft", MP = MP0.filter((p) => p.sport !== "kraft");
    const w = W.woche(D.activities.filter((a) => !istK(a)), MP, day, (p) => p.dur_s, { zaehlt: W.zaehltStunden, sek: W.stundenSek }),   // V9.30.0: Dauer = Schwimmen + Rad + Laufen, seit V9.99.145 auch Touren, Bewegungszeit – wie Plan und Analyse
       wk = W.woche(D.activities.filter(istK), MP0.filter((p) => p.sport === "kraft"), day, (p) => p.dur_s);
    const wl = W.woche(D.activities, MP0, day, (p) => p.dur_s);
    // V9.99.41 heute-enduco-1.0: Aussehen wie bei enduco – nur der Buchstabe des Wochentags (heute im orangen Kreis), darunter eine Pille mit den Sport-Zeichen und kleinen
    // Punkten in der Farbe der Hauptzone der geplanten Einheit; Ruhetag = ein Punkt, gesperrter Tag = Kalenderzeichen; unten Trainings und Dauer mit Ring.
    let KK = null; try { KK = window.V64UI && window.V64UI.kontextFuer && window.V7UI && window.V7UI.planGilt(mo) ? window.V64UI.kontextFuer(mo) : null; } catch (e) { console.error(e); }
    const planTag = new Map(); if (KK && KK.w && KK.w.tage) for (const t of KK.w.tage) planTag.set(t.date, t);
    const hauptZone = (e) => { try { const k = window.V64UI && window.V64UI.hauptKey ? window.V64UI.hauptKey(e) : null; return k && W.ZONEN[k] ? k : null; } catch (x) { return null; } };
    const pille = (t) => {
      const pt = planTag.get(t.iso);
      if (!t.zeichen.length) {
        if (pt && pt.gesperrt) return `<span class="wl-pille gesperrt" aria-hidden="true">${W.icon("kalenderfrei", 16)}</span>`;
        if (pt && pt.rennen) return `<span class="wl-pille plan" aria-hidden="true">${W.icon("flagge", 16)}</span>`;
        return `<span class="wl-pille ruhe" aria-hidden="true"><i></i></span>`;
      }
      const art = t.zeichen.some((z) => z.art === "plan") ? "plan" : t.zeichen.some((z) => z.art === "verpasst") ? "verpasst" : "ist";
      const punkte = (pt && !pt.rennen ? pt.einheiten.filter((e) => e.sport !== "kraft") : []).map(hauptZone).filter(Boolean).slice(0, 3);
      return `<span class="wl-pille ${art}" aria-hidden="true"><span class="wl-ic">${t.zeichen.slice(0, 2).map((z) => `<i style="--sp:${spFarbe(z.sport)}">${W.sportIcon(z.sport, 15)}</i>`).join("")}${t.zeichen.length > 2 ? `<small>+${t.zeichen.length - 2}</small>` : ""}</span>${punkte.length ? `<span class="wl-pu">${punkte.map((k) => `<b style="--zc:${W.ZONEN[k].farbe}"></b>`).join("")}</span>` : ""}</span>`;
    };
    const WORT = { ist: "erledigt", plan: "geplant", verpasst: "geplant, keine Aktivität dieser Sportart erfasst" };
    const tage = wl.tage.map((t) => {
      const lab = `${tagText(t.iso)}: ${t.zeichen.length ? t.zeichen.map((z) => `${SPORT_WORT[z.sport] || z.sport} ${WORT[z.art]}`).join(", ") : planTag.get(t.iso) && planTag.get(t.iso).gesperrt ? "gesperrt" : "nichts"}`;
      return `<button type="button" class="wl-tag${t.heute ? " heute" : ""}" data-wltag="${esc(t.iso)}" aria-label="${esc(lab)}"><span class="wl-wt">${esc(String(t.wt).slice(0, 1))}</span>${pille(t)}</button>`;
    }).join("");
    const bar = (a, b) => (b > 0 ? Math.min(100, Math.round((a / b) * 100)) : 0);
    const ring = (p, ic) => `<svg class="wl-ring" viewBox="0 0 40 40" aria-hidden="true" focusable="false"><circle class="rg" cx="20" cy="20" r="16" pathLength="100"/><circle class="rv" cx="20" cy="20" r="16" pathLength="100" stroke-dasharray="${p} 100" transform="rotate(-90 20 20)"/></svg><span class="wl-ring-ic" aria-hidden="true">${ic}</span>`;
    box.classList.add("wl-e");
    // V9.99.121 gestrichen-sicht-1.0: was die Seite in dieser Woche streicht (Schlüssel-, lange, Test- und Krafteinheiten), eine Zeile unter den Trainings; Antippen öffnet das Blatt
    let gestr = ""; try { gestr = KK && window.V66UI && window.V66UI.gestrichenZeile ? window.V66UI.gestrichenZeile(mo, KK) : ""; } catch (e) { console.error(e); }
    // V9.99.145 wochenlast-1.0: die Trainingslast der Woche (TL) – Touren zählen mit; danach beurteilt der Coach, ob es mehr oder weniger ist als geplant (V83UI.wochenlast, dieselbe Rechnung)
    let WL = null; try { WL = window.V83UI && window.V83UI.wochenlast ? window.V83UI.wochenlast() : null; } catch (e) { console.error(e); }
    const lastText = () => {
      if (!WL.bis || !(WL.bis.plan > 0 || WL.bis.ist > 0)) return WL.tour ? `mit ${WL.tour}` : "";
      const d = WL.bis.ist - WL.bis.plan, eng = Math.abs(d) < Math.max(25, 0.1 * WL.bis.plan);
      return `Bis gestern ${eng ? "im Plan" : `${Math.abs(d)} ${d > 0 ? "über" : "unter"} Plan`}${WL.tour ? `, mit ${WL.tour}` : ""}`;
    };
    const kraftTl = Math.round(D.activities.filter((a) => istK(a) && a.date >= mo && a.date <= day).reduce((n, a) => n + (Number.isFinite(a.tss) ? a.tss : 0), 0));      // steht extra: der Kalender zählt sie mit (kraft-last-1.0)
    const last = WL && (WL.woche || WL.ist > 0) ? `<div class="wl-last"><span class="wl-ring-box">${ring(bar(WL.ist, WL.woche || 0), W.icon("energie", 16))}</span><div class="wl-fw"><span>Trainingslast</span><b>${WL.ist}<small>${WL.woche ? `/ ${WL.woche} TL` : "TL"}</small></b>${lastText() ? `<em>${esc(lastText())}</em>` : ""}${WL.folge ? `<em class="wl-folge">${esc(WL.folge)}</em>` : ""}</div></div>` : "";
    box.innerHTML = `<div class="wl" role="group" aria-label="Diese Woche, Tag antippen für die Einheiten">${tage}</div>
      <div class="wl-fort">
        <div><span class="wl-ring-box">${ring(bar(w.n_ist, w.n_woche), W.icon("kalender", 16))}</span><div class="wl-fw"><span>Trainings</span><b>${w.n_ist}<small>/${w.n_woche}</small></b></div></div>
        <div><span class="wl-ring-box">${ring(bar(w.s_ist, w.s_woche), W.icon("uhr", 16))}</span><div class="wl-fw"><span>Dauer</span><b>${esc(w.s_ist ? W.dauerText(w.s_ist) : W.dauerText(0))} <small>/ ${esc(W.dauerText(w.s_woche))}</small></b></div></div>${last}</div>
      ${wk.n_woche ? `<p class="wl-kraft">${W.icon("kraft", 14)}Krafttraining: ${wk.n_ist} von ${wk.n_woche}${wk.s_ist ? ` · ${esc(W.dauerText(wk.s_ist))}` : ""}${kraftTl > 0 ? ` · ${kraftTl} TL extra` : ""}</p>` : ""}${gestr}`;
    // V9.3.3 W2c (wie Enduco «Du bist in Woche …»): Phase der Woche unter dem Titel; die Erklärung der Zeichen steht im Wissen, nicht mehr hier
    const sub = document.querySelector("#woche-card .card-head [data-wl-sub]");
    if (sub) { let t = ""; try { const K = KK || (window.V64UI && window.V64UI.kontextFuer ? window.V64UI.kontextFuer(mo) : null); if (K && K.w && K.w.phase) t = K.w.phase + (K.w.erholung || K.w.erholung_ab ? " · Erholungswoche" : K.w.taper ? " · Taper" : ""); } catch (e) { console.error(e); } sub.textContent = t; sub.hidden = !t; }
    box.querySelectorAll("[data-wltag]").forEach((b) => (b.onclick = () => { if (window.APP && window.APP.tagBlatt) window.APP.tagBlatt(b.dataset.wltag); }));   // V6.6
    try { if (window.V66UI && window.V66UI.gestrichenBinden) window.V66UI.gestrichenBinden(box, mo); } catch (e) { console.error(e); }
    try { planZeile(box); } catch (e) { console.error(e); }
  }
  /* V9.99.80 heute-woche-1.0 (Auftrag Chat 5): «Du bist in Woche X von Y.» über der Wochenkarte und darin die Punktelinie als Fortschritt im Plan (wie bei enduco).
     Rechnung in js/heute-woche.js: Anfang = Eröffnung der Seite (V59.MITGLIED_SEIT), Ende = Woche des Hauptrennens aus der Saison (AN.saison, wie der Plan). Ohne Hauptrennen keine Zeile. */
  function planZeile(box) {
    const z = $("plan-woche"); if (!z) return;
    let p = null;
    try {
      const R = V6().rennenPrio(C.races ? C.races() : []), S = R.length && window.AN ? window.AN.saison(heuteISO(), R) : null;
      p = S && S.haupt && window.HW && window.V59 ? window.HW.planWoche(heuteISO(), window.V59.MITGLIED_SEIT, S.haupt.date) : null;
    } catch (e) { console.error(e); }
    z.hidden = !p; z.textContent = p ? window.HW.text(p) : "";
    const alt = box.querySelector(".hw-punkte"); if (alt) alt.remove();
    const leiste = box.querySelector(".wl"); if (p && leiste) leiste.insertAdjacentHTML("afterend", window.HW.punkte(p));
  }

  /* ---------- Klicks ---------- */
  function binden(box) {
    box.querySelectorAll("[data-v6]").forEach((b) => (b.onclick = () => {
      const a = b.dataset.v6;
      if (a === "bereit") H.bereitschaft();
      if (a === "optionen") H.optionen();
      if (a === "checkin") V59().checkinUebersicht();
    }));
    box.querySelectorAll("[data-ek]").forEach((b) => (b.onclick = () => H.einheit(b.dataset.ek)));
  }
})();
