/* Ironman Notebook V7 – Oberfläche (navigation-7.0, analyse-start-1.0, planvergleich-1.0; Auftrag V7 vom 14.11.2026, Vorlage enduco):
   - Analyse-Start: wenige Karten mit den wichtigsten Zahlen; jede öffnet ihre Ansicht (Einzelheiten erst dort).
   - Planvergleich: Enduco geplant gegenüber Garmin absolviert, nur je Woche zusammengefasst (Rechenteil js/v7.js).
   - Plan: Übersicht oben (Hauptrennen, Phase, diese Woche), Werkzeuge als Unteransichten.
   - Labor: Expertenbereich (Wissen, Enduco-Datenbestand, Rechennachweise, Einzelvergleiche) – über das Profil oben rechts.
   - Mein Plan für Heute und Kalender (eigene Einheiten mit Balkenprofil aus ihren Teilen, profil-teile-1.0).
   Aufbau und Bedienlogik nach dem Vorbild enduco, Texte, Symbole und Grafiken eigen. Die Seite schreibt nichts nach Garmin oder Enduco. */
(function () {
  "use strict";
  const M = (window.V7UI = window.V7UI || {});
  const UI = () => window.V5UI, V6 = () => window.V6, V7 = () => window.V7, FK = () => window.FK, P = () => window.V64UI;
  const V66 = () => window.V66, H = () => window.V6H, V59 = () => window.V59, AN = () => window.AN, V64 = () => window.V64;
  const $ = (id) => document.getElementById(id);
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let C = null;
  const bereit = () => { C = UI() && UI().C; return !!(C && V6() && V7()); };
  const heute = () => C.iso(C.today);
  const dt = (s) => V6().dauerText(Math.max(0, Math.round(s || 0)));
  const std = (s) => window.ZEIT.hms(s || 0);   // V9.79.0 zeitformat-2.0 (wie enduco: «1 h 18 min»)
  const vz = (n) => (n > 0 ? "+" : n < 0 ? "−" : "±");
  const dkurz = (iso) => { const [, m, d] = iso.split("-"); return `${+d}.${+m}.`; };
  const SPW = { schwimm: "Schwimmen", rad: "Rad", lauf: "Laufen", kraft: "Kraft", mobility: "Mobility", andere: "Andere" };
  const spVar = (k) => `var(--sp-${["rad", "lauf", "schwimm", "wandern", "ski"].includes(k) ? k : "andere"})`;
  const ZW = ["Z1", "Z2", "Z3", "Z4", "Z5"], ZVAR = ["--zc-z1", "--zc-z2", "--zc-z3", "--zc-z4", "--zc-z5"];
  const DREI = [["unter LT1", "--zc-z2"], ["LT1–LT2", "--zc-z3"], ["über LT2", "--zc-z5"]];
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* privat */ } };
  function geh(view, id) {
    if (window.APP && window.APP.showTab) window.APP.showTab(view); else location.hash = "#" + view;
    if (id) setTimeout(() => { const el = $(id); if (el) el.scrollIntoView(weich({ block: "start" })); }, 160);
  }
  const pfeil = () => V6().icon("weiter", 18);

  /* ---------------- Mein Plan (für Heute und Kalender) ---------------- */
  /** Gilt Mein Plan für diese Woche? Ab der laufenden Woche immer (Vorschlag mit Änderungen); frühere Wochen nur, wenn du sie selbst
      gespeichert hattest – sonst wäre es ein nachträglich gerechneter Vorschlag, dem du nie gefolgt bist (kalender-3.0). */
  M.planGilt = function (mo) {
    if (!bereit() || !V64()) return false;
    if (mo >= V64().montag(heute())) return true;
    try { return !!(P() && P().planEintrag && P().planEintrag(mo)); } catch (e) { return false; }
  };
  /** Tag aus Mein Plan (eigenplan-1.0): { t, K } oder null. */
  M.meinTag = function (ds) {
    if (!bereit() || !P() || !P().kontextFuer || !V64() || !M.planGilt(V64().montag(ds))) return null;
    try { const K = P().kontextFuer(V64().montag(ds)); const t = K ? K.w.tage.find((x) => x.date === ds) : null; return t ? { t, K } : null; } catch (e) { console.error(e); return null; }
  };
  /** Einheiten von Mein Plan einer Woche als Liste { date, sport, dur_s, titel, uid, e } (ohne Renntage). */
  M.meinPlanWoche = function (mo) {
    const out = [];
    if (!bereit() || !P() || !P().kontextFuer || !M.planGilt(mo)) return out;
    let K = null; try { K = P().kontextFuer(mo); } catch (e) { console.error(e); }
    if (!K) return out;
    for (const t of K.w.tage) { if (t.rennen) continue; for (const e of t.einheiten) out.push({ date: t.date, sport: e.sport, dur_s: (e.dauer || 0) * 60, titel: e.titel, uid: e.uid, e }); }
    return out;
  };
  /** Balkenprofil einer eigenen Einheit (profil-teile-1.0). */
  M.profil = function (e) { return V7().profilAusTeile(e && e.teile, V6().ZONEN); };
  /** V9.99.127 schwimm-profil-1.0: dasselbe Bild wie im Kalender und in «Training planen» (V66UI.profilBild), sonst wie bisher aus den Abschnitten. */
  const bild = (e, ds, pr, o) => { let b = ""; try { b = window.V66UI && window.V66UI.profilBild ? window.V66UI.profilBild(e, Object.assign({ ds }, o)) : ""; } catch (err) { console.error(err); } return b || V6().profilSVG(pr, o); };
  /** Karte einer eigenen Einheit (Heute und Kalender, Aufbau wie «Heutiges Training»). */
  M.einheitKarte = function (e, ds, klein) {
    const W = V6(), pr = M.profil(e), hk = e.teile && e.teile.length && P() && P().hauptKey ? P().hauptKey(e) : null;
    let S = null; try { const x = M.meinTag(ds); S = x ? V66().schaetzung(e, V66().bezug(window.TR ? window.TR.zonen(C.D.zonen).skalen : null, x.K && x.K.css ? x.K.css.s : null), ds) : null; } catch (err) { console.error(err); }
    const cm = ds && window.V83UI && window.V83UI.marke ? window.V83UI.marke(ds, e.uid) : null;   // V8.3: vom Coach geändert
    const q = (e.kraft_plan ? (e.kraft_auto ? "Tag automatisch" : "fester Termin") : e.art === "draussen" ? "draussen" : cm ? `Coach · ${cm}` : e.quelle === "eigen" ? "eigen" : e.quelle === "bibliothek" ? "Bibliothek" : "Vorschlag") + (e.ampel ? (e.ampel.von ? " · Ampel" : " · nachgeholt") : "");   // V7.4 ampel-plan-1.0; V7.6 Krafttraining aus den Planeinstellungen
    const zahlen = [[dt((e.dauer || 0) * 60), "Dauer"]];
    if (S && isNum(S.km) && S.km > 0) zahlen.push([`≈ ${String(S.km).replace(".", ",")} km`, "Distanz"]);
    if (S && isNum(S.tl)) zahlen.push([`${S.vollstaendig ? "≈ " : "mind. "}${S.tl}`, "TL"]);
    const marke = window.V66UI && window.V66UI.marke ? window.V66UI.marke(e) : "";                     // V9.61.0 intensitaet-marke-1.0: Zone des Hauptteils aus den Abschnitten, an erster Stelle
    const chips = marke + (pr.fokus.length ? pr.fokus.map((f) => W.zchip(f.key)).join("") : hk && !marke ? (P().chip ? P().chip(hk) : "") : "");
    const quelle = `${e.uhrzeit ? esc(e.uhrzeit) + " · " : ""}${esc(SPW[e.sport] || "Training")} · Mein Plan · ${q}`;
    // V9.99.41 heute-enduco-1.0: Aussehen wie bei enduco – Titel und darunter eine leise Zeile «54 min  ≈ 1,9 km  ≈ 45 TL», Balken unten; die Quelle (Coach, Ampel, nachgeholt …) bleibt, aber klein
    const titel = `<b>${e.gesperrt ? `<span class="mp-schloss" title="Einheit gesperrt">${W.icon("schloss", 14)}</span>` : ""}${esc(e.titel)}</b>`;
    // V9.99.80 heute-karte-ruhig-1.0 (Auftrag Chat 5): wie bei enduco eine ruhige Zeile – ein kleines Zeichen der Sportart vor dem Titel statt der Kachel mit grossem Zeichen
    const ik = `<span class="ek-ik" style="--sp:${spVar(e.sport)}" aria-hidden="true">${W.sportIcon(e.sport, 16)}</span>`;
    if (!klein) return `<div class="card ek-karte v7-ek ek-e ek-ruhig">
      <div class="ek-oben"><div class="ek-titel"><b>${e.gesperrt ? `<span class="mp-schloss" title="Einheit gesperrt">${W.icon("schloss", 14)}</span>` : ""}${ik}${esc(e.titel)}</b><span class="ek-met">${zahlen.map(([w, l]) => `<span>${esc(w)}${l === "TL" ? " TL" : ""}</span>`).join("")}</span></div>
        <div class="ek-chips">${chips}</div></div>
      ${pr.balken.length ? bild(e, ds, pr, { h: 36, label: "Ablauf: Breite = Dauer, Höhe und Farbe = Zone" }) : `<p class="ek-ohne">Ohne Zielzonen.</p>`}
      <p class="ek-quelle">${quelle}</p>
      <button type="button" class="ek-auf" data-v7ek="${esc(ds)}|${esc(e.uid)}" aria-label="Einheit öffnen: ${esc(e.titel)}"></button></div>`;
    return `<div class="card ek-karte v7-ek klein">
      <div class="ek-oben"><span class="ek-sport" style="--sp:${spVar(e.sport)}">${W.sportIcon(e.sport, 18)}</span>
        <div class="ek-titel">${titel}<span>${quelle}</span></div>
        <div class="ek-chips">${chips}</div></div>
      ${pr.balken.length ? bild(e, ds, pr, { h: 26, label: "Ablauf: Breite = Dauer, Höhe und Farbe = Zone" }) : `<p class="ek-ohne">Ohne Zielzonen.</p>`}
      <button type="button" class="ek-auf" data-v7ek="${esc(ds)}|${esc(e.uid)}" aria-label="Einheit öffnen: ${esc(e.titel)}"></button></div>`;
  };
  /** V9.99.41 heute-enduco-1.0: die Spur einer Aktivität als kleine Vorschau (nur die Linie aus a.poly, ohne Karte und ohne Netz); ohne Spur leer. */
  M.spurSVG = function (a) {
    try {
      const T = window.TR; if (!a || !a.poly || !T || !T.polyDecode) return "";
      const pts = T.polyDecode(a.poly, 5).filter((p) => isNum(p[0]) && isNum(p[1])); if (pts.length < 2) return "";
      let la0 = Infinity, la1 = -Infinity, lo0 = Infinity, lo1 = -Infinity;
      for (const [lo, la] of pts) { if (la < la0) la0 = la; if (la > la1) la1 = la; if (lo < lo0) lo0 = lo; if (lo > lo1) lo1 = lo; }
      const k = Math.cos(((la0 + la1) / 2) * Math.PI / 180), w = (lo1 - lo0) * k, h = la1 - la0, gr = Math.max(w, h);
      if (!(gr > 0)) return "";
      const S = 56, pad = 7, f = (S - 2 * pad) / gr, ox = pad + ((S - 2 * pad) - w * f) / 2, oy = pad + ((S - 2 * pad) - h * f) / 2, st = Math.max(1, Math.ceil(pts.length / 140));
      const d = pts.filter((_, i) => i % st === 0 || i === pts.length - 1).map(([lo, la], i) => `${i ? "L" : "M"}${(ox + (lo - lo0) * k * f).toFixed(1)} ${(oy + (la1 - la) * f).toFixed(1)}`).join("");
      return `<svg viewBox="0 0 ${S} ${S}" aria-hidden="true" focusable="false"><path d="${d}"/></svg>`;
    } catch (e) { return ""; }
  };
  /** Karte einer absolvierten Garmin-Aktivität (erledigt). V9.99.41 heute-enduco-1.0: Aufbau wie bei enduco – Spur links, Name, Datum und Uhrzeit, eine leise Zeile
      «8,2 km  42 min  53 TL  Garmin», rechts ein grüner Chip («60 % ✓» = Zeit im Ziel der Workout-Schritte, sonst «erledigt ✓»), darunter die Zeile der passenden
      Einheit aus Mein Plan mit ihrem Balkenprofil. Die Zahl im Chip ist der Score AN.wkScore (Zeit im Ziel je Schritt ÷ geplante Dauer, aus der Workout-Auswertung der Uhr) und wird nie erfunden; ohne bekannte Plandauer steht «erledigt». */
  M.aktKarte = function (a, plan) {
    // V9.1 zusammen-1.0: passt die Aktivität zu einer geplanten Einheit (V91.zuordnen), steht die Einheit nicht mehr daneben – nur noch «Passt zu: …»
    const W = V6(), sp = ["rad", "lauf", "schwimm", "wandern", "ski"].includes(a.sport) ? a.sport : "andere";
    const z = [];
    if (isNum(a.km) && a.km > 0) z.push(`${String(Math.round(a.km * 10) / 10).replace(".", ",")} km`);
    z.push(dt(isNum(a.mv) ? a.mv : a.dur));
    if (isNum(a.tss) && a.tss > 0) z.push(`${Math.round(a.tss)} TL`);
    const tag = a.date && window.V78 && window.V78.tagText ? window.V78.tagText(a.date).replace(/^(\p{L}{2})\p{L}*,/u, "$1.,") : "", wann = [tag, /^\d{1,2}:\d{2}$/.test(a.start || "") ? a.start : ""].filter(Boolean).join(" ");
    const sc = a.wk && AN() && AN().wkScore ? AN().wkScore(a.wk) : null, pct = sc ? sc.score : null;               // score-ziel-1.0: Anteil der GEPLANTEN Zeit im Ziel, nicht nur des gemachten Teils
    const chip = pct != null ? `<span class="v7-erledigt ek-ziel" data-score="${AN().scoreStufe(pct)}" title="Anteil der geplanten Zeit, die im Zielbereich lag" aria-label="erledigt, ${pct} Prozent der geplanten Zeit im Zielbereich">${pct} % ${W.icon("haken", 14)}</span>`
      : `<span class="v7-erledigt">erledigt ${W.icon("haken", 14)}</span>`;
    let passt = "";
    if (plan) { const pr = M.profil(plan); passt = `<div class="ek-passt"><div><b>${esc(plan.titel)}</b><small>Passt zu deinem Plan · Mein Plan</small></div>${pr.balken.length ? bild(plan, a.date, pr, { h: 22, label: "Ablauf der geplanten Einheit" }) : ""}</div>`; }
    return `<div class="card ek-karte v7-akt ek-e ek-ruhig">
      <div class="ek-akt"><div class="ek-titel"><b><span class="ek-ik" style="--sp:${spVar(sp)}" aria-hidden="true">${W.sportIcon(a.sport, 16)}</span>${esc(a.name || SPW[sp])}</b>${wann ? `<span class="ek-wann">${esc(wann)}</span>` : ""}<span class="ek-met">${z.map((w) => `<span>${esc(w)}</span>`).join("")}<span class="ek-via">Garmin</span></span></div>
        <div class="ek-rechts">${chip}${window.TE ? window.TE.klein(a) : ""}</div></div>
      ${passt}
      ${window.V81UI && window.V81UI.notizKurz ? window.V81UI.notizKurz(a) : ""}
      <button type="button" class="ek-auf" data-ex="${esc(a.id)}" aria-label="Aktivität analysieren: ${esc(a.name || "")}"></button></div>`;
  };
  /** Klicks auf Karten von Mein Plan binden (öffnet die Einheit im Blatt von V66UI). */
  M.binden = function (box) {
    box.querySelectorAll("[data-v7ek]").forEach((b) => (b.onclick = () => {
      const [ds, uid] = b.dataset.v7ek.split("|");
      if (window.V66UI && window.V66UI.einheit) window.V66UI.einheit(ds, uid, { zurueck: () => V59().schliessen() });
    }));
  };

  /* ---------------- Analyse-Start (analyse-start-1.0) ---------------- */
  function miniBalken(U) {
    const max = Math.max(1, ...U.map((w) => w.s)), Wd = 160, Hd = 44, bw = Wd / U.length;
    const r = U.map((w, i) => {
      let y = Hd; const x = i * bw + 2, b = bw - 4;
      return ["schwimm", "rad", "lauf", "andere"].map((k) => { const h = (w[k] / max) * (Hd - 2); if (h <= 0) return ""; y -= h; return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${b.toFixed(1)}" height="${h.toFixed(1)}" rx="1.5" style="fill:${spVar(k)}"/>`; }).join("");
    }).join("");
    return `<svg class="v7-mini" viewBox="0 0 ${Wd} ${Hd}" preserveAspectRatio="none" role="img" aria-label="Stunden der letzten ${U.length} Wochen je Sportart">${r}</svg>`;
  }
  function segBalken(teile, label) {
    const t = teile.reduce((s, [v]) => s + (v || 0), 0);
    if (!t) return "";
    return `<div class="v7-seg" role="img" aria-label="${esc(label)}">${teile.map(([v, farbe]) => (v > 0 ? `<i style="flex:${v};background:var(${farbe})"></i>` : "")).join("")}</div>`;
  }
  /* V9.99.0 analyse-filter-1.0 (Silas 9.12.2026, Vorbild enduco: Filter Sportart oben in der Analyse): Alle · Rad · Laufen · Schwimmen für Trainingsumfang und Intensitätsverteilung;
     Auswahl nur auf diesem Gerät (sf.analyse.sport). Belastung/Erholung, Laktat und die übrigen Karten zeigen weiter alles. */
  const FILTER_KEY = () => (C && C.IS_DEMO ? "demo." : "") + "sf.analyse.sport";
  const filterSport = () => { try { const v = localStorage.getItem(FILTER_KEY()); return ["rad", "lauf", "schwimm"].includes(v) ? v : ""; } catch (e) { return ""; } };
  const filterSetzen = (v) => { try { if (v) localStorage.setItem(FILTER_KEY(), v); else localStorage.removeItem(FILTER_KEY()); } catch (e) { /* ohne Speicher gilt die Auswahl bis zum Neuladen nicht */ } };
  const FILTER_TXT = { "": "Alle", rad: "Rad", lauf: "Laufen", schwimm: "Schwimmen" };
  function intensitaet28(nur) {
    const D = C.D, bis = heute(), von = V7().addDays(bis, -27), z = [0, 0, 0]; let basis = null;
    for (const sp of nur ? ["rad", "lauf"].filter((x) => x === nur) : ["rad", "lauf"]) {
      const S = FK().zoneSummary(D.activities, D.zonen, sp, von, bis);
      const B = S.profil.s > 0 ? S.profil : S.garmin;
      if (B.s > 0) { B.z.forEach((v, i) => (z[i] += v)); basis = basis === "profil" || S.profil.s > 0 ? "profil" : "garmin"; }
    }
    return { z, pct: V7().prozent(z), basis };
  }
  function laktatWerte() {
    const P0 = FK().activeProfile(C.D.zonen, heute());
    if (!P0) return null;
    const grenze = (sc, a) => { const z = (sc.zonen || []).find((x) => x.z === a); return z && isNum(z.bis) ? z.bis : null; };
    const fmt = (sc, v) => (!isNum(v) ? "–" : /s\/km/.test(sc.unit || "") ? `${Math.floor(v / 60)}:${String(Math.round(v % 60)).padStart(2, "0")}` : `${Math.round(v)}`);
    const out = [];
    for (const [d, m, lab] of [["rad", "leistung", "Rad"], ["lauf", "pace", "Laufen"]]) {
      const sc = (P0.skalen || []).find((x) => x.disziplin === d && x.metrik === m); if (!sc) continue;
      out.push({ sp: d, lab, lt1: fmt(sc, grenze(sc, "Z2")), lt2: fmt(sc, grenze(sc, "Z3")), unit: /s\/km/.test(sc.unit || "") ? "/km" : sc.unit || "" });
    }
    return { P: P0, out };
  }
  /** V9.99.43: Zeilen der Karte «Leistungsentwicklung» wie bei enduco (Name, Wert von bis, Urteil als Chip, kleine Kurve der letzten drei Monate). Die Rechnung (V55.rechne mit Bootstrap) liefert ENUI.ergebnisse(),
      je Auswahl nur einmal; darum erst kurz nach dem Zeichnen der Seite. Ohne geprüfte Kennzahl bleibt der Satz stehen. Nur Darstellung der bestehenden Ergebnisse, nichts wird neu bewertet. */
  function leistungFuellen() {
    const el = document.querySelector("[data-ag-leistung]"), AGm = window.AG, EN = window.EN;
    if (!el || !AGm || !EN || !window.ENUI || !bereit()) return;
    try {
      const R = ENUI.ergebnisse(); if (!R || !R.ergebnisse) return;
      const F = FK(), t = heute(), TON = { good: "--good", warn: "--warn", bad: "--bad", muted: "--muted" }, AB2 = window.AB;
      const rows = EN.liste(R.ergebnisse).bewertet.filter((r) => r.median).slice(0, 3).map((r) => {
        const z = EN.zeile(F, r), p = EN.wert(F, r, r.median.P), q = EN.wert(F, r, r.median.R), d = EN.diff(F, r, r.diff);
        const werte = EN.reihe(F, r, EN.fenster(F, t, "3M", r.alle)).linie.map((x) => x.v);
        return `<div class="ag-lz"><div><b>${esc(z.name)}</b><small>${esc(q.text)} → ${esc(p.text)}${p.einheit ? " " + esc(p.einheit) : ""} · ${esc(d.text)}</small></div>${AGm.spark(werte, TON[z.ton] || "--muted") || "<span></span>"}${AB2 ? AB2.chip(z.wort, z.ton) : ""}</div>`;
      });
      if (rows.length) el.innerHTML = rows.join("");
    } catch (e) { console.error(e); }
  }
  const BEREIT = { bereit: ["Bereit", "--good"], normal: ["Normal", "--fg"], vorsichtig: ["Vorsicht", "--warn"], "nicht beurteilbar": ["offen", "--muted"] };
  function analyseZeichnen() {
    const box = $("v7-analyse"); if (!box || !bereit()) return;
    const D = C.D, W = V6(), t = heute();
    const FS = filterSport();
    const U = V7().wochenUmfang(FS ? (D.activities || []).filter((a) => a && a.sport === FS) : D.activities, t, 8), u = U[U.length - 1];
    const I = intensitaet28(FS);
    const pa = C.pmcHeute ? C.pmcHeute() : null, st = pa ? W.status(pa.form) : null, r = UI().lastReadiness, [bw, bf] = r ? BEREIT[r.status] || [r.status, "--fg"] : ["–", "--muted"];
    const L = laktatWerte();
    const lOut = L ? L.out.filter((x) => FS !== "rad" && FS !== "lauf" || x.sp === FS) : [];   // V9.99.50: mit Sportfilter Rad oder Laufen nur diese Zeile
    const AB = window.AB, eh = window.ER && AB ? ER.stand(FK(), D, t) : null, er = eh ? eh.r : null, ez = er ? ER.zone(FK(), er.erholung) : null;   // V9.99.36: jüngster Tag mit Morgenwerten für die Karte «Erholung»
    const pv = M.planvergleichDaten(12), lw = pv ? pv.wochen.filter((w) => w.status === "ok" && w.abgeschlossen).pop() : null;
    const sg = (v) => (v > 0 ? "+" + v : v < 0 ? "−" + Math.abs(v) : "0");
    const karte = (ziel, ic, titel, inhalt, extra) => `<button type="button" class="card v7-karte${extra ? " " + extra : ""}" data-ziel="${ziel}">
        <span class="v7-k-kopf">${W.icon(ic, 15)}<span>${esc(titel)}</span>${pfeil()}</span>${inhalt}</button>`;
    /* V9.99.13 (Vergleich mit den enduco-Bildern): «Training Status» und «Check-in» als schmale Karten nebeneinander unter dem Trainingsumfang (ohne Status-Modul bleibt die Zeile weg) */
    const ciL = window.V59L, ciTage = ciL && UI().befinden ? ciL.checkinTage(UI().befinden(), t) : null, ciLetzt = ciTage ? ciL.checkinLetzter(ciTage) : null;
    const ciKurz = (d) => `${+d.slice(8, 10)}.${+d.slice(5, 7)}.`;
    /* V9.99.43 analyse-grafik-1.0 (Silas 12.12.2026, Vorschläge «Jetzt | Vorschlag | enduco»): Grafik in den Karten – Kurven, Ampelpunkte, Zonenbalken aus js/analyse-grafik.js. Jede Grafik ist für sich gesichert:
       fehlt der Baustein oder die Rechnung, bleibt die Karte so, wie sie vorher war. Nichts hier rechnet neue Kennzahlen, die Reihen kommen aus den bestehenden Modulen. */
    const AGm = window.AG, gr = { umfang: "", ci: "", mon: "", er: "", la: "", pv: "" }, pk = (n) => (AGm ? AGm.pkt(n) : "");
    const sicher = (fn) => { try { return (AGm && fn()) || ""; } catch (e) { console.error(e); return ""; } };
    gr.umfang = sicher(() => {
      if (!window.UM) return "";
      const wl = UM.wochenlast(D.activities, t, 12, FS);
      if (!(wl.summe > 0)) return "";
      // umfang-laufende-woche-1.0 (Plan-Prüfung 21.12.2026, Etappe 6): die laufende Woche ist unvollständig und liess die Kurve montags auf null fallen – sie bleibt aus der Kurve, ihre Zahl steht darunter
      const fertig = wl.wochen.filter((w) => !w.laufend), kw = fertig.length >= 2 ? fertig : wl.wochen, laufend = wl.wochen.find((w) => w.laufend);
      const k = AGm.kurve([{ werte: kw.map((w) => Math.round(w.summe)), farbe: FS ? spVar(FS) : "--sp-lauf", flaeche: true, punkte: true }],
        { h: 86, min: 0, aria: `Training Load je Woche, letzte ${kw.length} abgeschlossene Wochen${FS ? ", " + FILTER_TXT[FS] : ""}`, achse: AGm.monatsAchse(kw.map((w) => w.von)) });
      const dieseW = laufend || wl.wochen[wl.wochen.length - 1];
      return k ? `${k}<span class="v7-k-fuss">Training Load je Woche · ${Math.round(dieseW.summe)} TL diese Woche${laufend && kw !== wl.wochen ? " (läuft noch)" : ""}</span>` : "";
    });
    gr.ci = sicher(() => {
      if (!ciL || !ciTage) return "";
      const T7 = ciL.checkinTage(UI().befinden(), t, 7);
      return AGm.punkte(T7.map((x) => { const b = x.summe ? ciL.checkinBand(x.summe.mittel) : null; return { ton: b == null ? "leer" : b === 0 ? "schlecht" : b === 1 ? "mittel" : "gut", text: `${ciKurz(x.date)}: ${x.summe ? x.summe.summe + " von " + x.summe.max : "kein Eintrag"}` }; }), "Check-in der letzten 7 Tage, älteste links");
    });
    gr.mon = sicher(() => {
      if (!window.ER || !pa || !C.pmc) return "";
      const T = ER.monReihe(FK(), C.pmc(), t, 84, 0), R = [];   // je Woche ein Wert (der jüngste Tag zählt, dann alle 7 Tage zurück): ruhige Kurve, die Tageswerte stehen im Blatt
      for (let i = T.length - 1; i >= 0; i -= 7) R.unshift(T[i]);
      return AGm.kurve([{ werte: R.map((r) => r.fitness), farbe: "--mon-fit", flaeche: true }, { werte: R.map((r) => r.ermuedung), farbe: "--mon-erm" }],
        { h: 88, aria: "Fitness und Ermüdung der letzten 12 Wochen, ein Wert je Woche", achse: AGm.monatsAchse(R.map((r) => r.date)) });
    });
    gr.er = sicher(() => {
      if (!window.ER || !eh) return "";
      const k = AGm.erholung(ER.reihe(FK(), D, t, 14).T, { aria: "Erholung (Punkte, Farbe der Zone) und Belastung (Balken) der letzten 14 Tage" });
      return k ? `${k}<span class="v7-k-fuss">${AGm.erholungLegende()}</span>` : "";
    });
    gr.la = sicher(() => (window.LAUI && LAUI.karteKurve ? LAUI.karteKurve(FS) : ""));   // V9.99.50: Sportfilter wirkt, ohne Filter Rad und Laufen
    gr.pv = sicher(() => (lw && lw.zonen ? AGm.zonenPaar(lw.zonen.soll, lw.zonen.ist, ZVAR, { namen: ZW }) : ""));
    const ciInhalt = !ciTage ? "" : ciLetzt
      ? `<span class="v7-k-wort ${ciLetzt.summe.klasse === "normal" ? "gut" : "erhoeht"}">${ciLetzt.summe.klasse === "normal" ? "Normal" : "Erhöht"}</span><span class="v7-k-gross">${ciLetzt.summe.summe}<small>/${ciLetzt.summe.max}</small></span>${gr.ci}<span class="v7-k-unter">${ciLetzt.date === t ? "heute" : "vom " + ciKurz(ciLetzt.date)}</span>`
      : `<span class="v7-k-wort leer">keine Daten</span><span class="v7-k-unter">noch kein Check-in in den letzten ${ciTage.length} Tagen</span>`;
    const paar = window.SVUI && SVUI.kartenKompakt ? `<div class="v7-kartenpaar">${karte("statusverlauf", "status", "Training Status", SVUI.kartenKompakt(FS), "v7-halb")}${ciInhalt ? karte("checkin", "check", "Check-in", ciInhalt, "v7-halb") : ""}</div>` : "";
    const html = [
      karte("umfang", "kalender", "Trainingsumfang", `<span class="v7-k-unter">Diese Woche${FS ? " · " + FILTER_TXT[FS] : ""}</span>
        <div class="v7-k-zahlen"><div><b>${std(u.s)}</b><span>Dauer</span></div><div><b>${Math.round(u.km)} km</b><span>Distanz</span></div><div><b>${Math.round(u.hm)} m</b><span>Höhenmeter</span></div></div>
        ${gr.umfang || `${miniBalken(U)}<span class="v7-k-fuss">${["schwimm", "rad", "lauf"].filter((k) => !FS || k === FS).map((k) => `<span class="v7-k-eintrag"><i style="background:${spVar(k)}"></i>${SPW[k]} ${std(u[k])}</span>`).join(" ")}</span>`}`),
      paar,
      karte("monitoring", "status", "Monitoring", pa ? `<span class="v7-k-unter">Stand zu Tagesbeginn</span>
        <div class="v7-k-zahlen"><div><b>${pa.fitness}</b><span>${pk("--mon-fit")}Fitness</span></div><div><b>${pa.ermuedung}</b><span>${pk("--mon-erm")}Ermüdung</span></div><div><b>${sg(pa.form)}</b><span>${pk("--mon-form")}Form</span></div></div>
        ${gr.mon}<span class="v7-k-fuss"><b class="st-farbe" style="--stc:${st.farbe}">${esc(st.name)}</b> · Trendmodell, keine Messung</span>`
        : `<p class="v7-k-leer">Noch zu wenige Einheiten für Fitness und Form.</p>`),
      /* V9.99.44 analyse-reihenfolge-1.0: Reihenfolge wie bei enduco: Umfang, Status und Check-in, Monitoring, Erholung, Intensität, Leistung, Laktat, Planvergleich */
      /* V9.99.36: «Belastung und Erholung» ist in zwei Karten mit je einem Blatt aufgeteilt (Entscheidung 2): «Erholung» (Morgenwerte, Schlaf, Belastung) und «Monitoring» (Fitness, Ermüdung, Form) */
      eh ? karte("erholung", "herz", "Erholung", er && (er.erholung != null || er.schlaf != null || er.strain != null) ? `<span class="v7-k-unter">${eh.istHeute ? "Heute" : "Stand " + ER.datumKurz(eh.tag)}</span>
        <div class="v7-k-zahlen"><div><b>${er.erholung != null ? er.erholung + " %" : "–"}</b><span>Erholung</span></div><div><b>${er.schlaf != null ? er.schlaf + " %" : "–"}</b><span>Schlaf</span></div><div><b>${er.strain != null ? AB.zahl(er.strain, 1) : "–"}</b><span>Belastung</span></div></div>
        ${gr.er}<span class="v7-k-fuss"><b class="st-farbe" style="--stc:${ez ? FK().zonenFarbe(er.erholung) : "var(--muted)"}">${esc(ez ? ER.WORT[ez] : "Erholung offen")}</b>${r ? ` · Ampel <b class="k-farbe" style="--kc:var(${bf})">${esc(bw)}</b>` : ""}</span>`
        : `<p class="v7-k-leer">Noch keine Morgenwerte von Garmin.</p>`) : "",
      karte("intensitaet", "fokus", "Intensitätsverteilung", I.pct ? `<span class="v7-k-unter">${FS ? FILTER_TXT[FS] : "Rad und Laufen"} · letzte 4 Wochen</span>
        <div class="v7-k-zahlen"><div><b>${I.pct[0]} %</b><span>${pk("--zc-z2")}locker</span></div><div><b>${I.pct[1]} %</b><span>${pk("--zc-z3")}mittel</span></div><div><b>${I.pct[2]} %</b><span>${pk("--zc-z5")}hart</span></div></div>
        ${segBalken([[I.z[0], "--zc-z2"], [I.z[1], "--zc-z3"], [I.z[2], "--zc-z5"]], `Verteilung locker ${I.pct[0]} %, mittel ${I.pct[1]} %, hart ${I.pct[2]} %`)}
        <span class="v7-k-fuss">${I.basis === "profil" ? "nach Puls in deinen Zonen (Grenzen LT1 und LT2)" : "nach Garmin-Pulszonen (noch ohne eigenes Profil)"}</span>`
        : `<p class="v7-k-leer">${FS === "schwimm" ? "Beim Schwimmen gibt es keine Pulszonen – die Verteilung zeigt Rad und Laufen." : "Keine Einheiten mit Puls in den letzten 4 Wochen."}</p>`),
      karte("leistung", "trend", "Leistungsentwicklung", `<span class="v7-k-unter">Rad · Laufen · Schwimmen</span>
        <div class="ag-lz-box" data-ag-leistung><p class="v7-k-text">Puls bei gleicher Leistung, Leistungskurve, Effizienz, Bestleistungen – nur geprüfte Vergleiche.</p></div>`),
      karte("laktat", "ampel", "Laktat und Schwellen", L && lOut.length ? `<span class="v7-k-unter">${esc(L.P.name || "Aktives Zonenprofil")}${L.P.freigabe && L.P.freigabe.datum ? " · bestätigt" : ""}</span>
        <div class="v7-lt"><span></span><small>LT1</small><small>LT2</small>${lOut.map((x) => `<span>${esc(x.lab)}</span><b>${esc(x.lt1)}<small> ${esc(x.unit)}</small></b><b>${esc(x.lt2)}<small> ${esc(x.unit)}</small></b>`).join("")}</div>
        ${gr.la}<span class="v7-k-fuss">Stufentests, Einzelmessungen, Kurven und Zonen</span>` : `<p class="v7-k-leer">Noch kein bestätigtes Zonenprofil – Tests und Kurven ansehen.</p>`),
      karte("planvergleich", "plan", "Planvergleich", lw ? `<span class="v7-k-unter">KW ${W.isoWoche(lw.mo)} · ${lw.soll.quelle === "mein" ? "Mein Plan" : "Enduco geplant"} gegenüber absolviert</span>
        <div class="v7-k-zahlen"><div><b>${std(lw.soll.stunden)}</b><span>geplant</span></div><div><b>${std(lw.ist.stunden)}</b><span>absolviert</span></div><div><b>${lw.diff_pct != null ? vz(lw.diff_pct) + Math.abs(lw.diff_pct) + " %" : "n. v."}</b><span>Abweichung</span></div></div>${gr.pv}`
        : `<span class="v7-k-unter">Enduco geplant gegenüber absolviert</span><p class="v7-k-text">${pv && pv.wochen.some((w) => w.soll.n) ? "Noch keine abgeschlossene Woche mit vollständigem Enduco-Plan im Garmin-Kalender – die bisherigen Wochen sind als unvollständig sichtbar." : "Noch keine Woche mit Enduco-Plan im Garmin-Kalender."}</p>`),,
      window.HIUI && window.HI ? (() => { let h = ""; try { h = HIUI.karte(FS); } catch (e) { console.error(e); } return h ? karte("historie", "ablauf", "Workout-Historie", h) : ""; })() : "",   // V9.99.48 workout-historie-1.0
    ].join("");
    const weitere = [["reaktionen", "status", "Deine Reaktionen", "Erholung nach harten Einheiten, was du bisher verträgst, Blockbilanz"],
      ["ausdauer", "energie", "Ausdauer und Verpflegung", "Ermüdungsresistenz, lange Ausfahrt, Koppelläufe, Train your Gut"],
      ["tagebuch", "ablauf", "Aktivitäten", "Trainingstagebuch – jede Einheit im Explorer"],
      ["rennen", "flagge", "Rennen", "Vergangene Wettkämpfe, Serien im Vergleich, Einordnung gegen deine Zonen"],
      ["leistung#bests-card", "flagge", "Bestleistungen", "Bestzeiten Laufen, Leistungskurve Rad"],
      ["umfang#year-card", "kalender", "Jahresstatistik", "Jahre im Vergleich"],
      ["schwimmen", "schwimm", "Schwimmen", "CSS-Tests und Technikübungen"],
      ["koerper", "beine", "Körper und Energie", "Gewicht, Energiebilanz, Makros"]];
    /* V9.99.13: Sportart wie bei enduco als Knopf rechts neben dem Titel «Analyse» (öffnet das Auswahlblatt, dasselbe wie in «Trainingsdaten»); ohne das Modul bleiben die Chips */
    const kopf = document.querySelector("#view-analyse .v7-kopf.top"), knopf = window.SVUI && SVUI.sportWahl && SVUI.sportKnopf && kopf;
    if (kopf) kopf.querySelectorAll(".v7-an-sport").forEach((x) => x.remove());
    if (knopf) { const b = document.createElement("button"); b.type = "button"; b.className = "v7-an-sport"; b.dataset.anSport = "1"; b.setAttribute("aria-label", `Sportart wählen: ${SVUI.sportText(FS)}`);
      b.innerHTML = SVUI.sportKnopf(FS); kopf.appendChild(b);
      b.onclick = () => SVUI.sportWahl({ aktuell: FS, zurueck: (k) => { V59().schliessen(); filterSetzen(k); analyseZeichnen(); } }); }
    const filterHTML = knopf ? "" : `<div class="v7-filter" role="group" aria-label="Sportart">${Object.keys(FILTER_TXT).map((k) => `<button type="button" class="chip" data-v7sp="${k}" aria-pressed="${k === FS}">${FILTER_TXT[k]}</button>`).join("")}</div>`;
    box.innerHTML = `${filterHTML}<div class="v7-gitter">${html}</div>
      <h2 class="v7-abschnitt">Weitere Analysen</h2>
      <ul class="v6-aktionen v7-liste">${weitere.map(([z, ic, t2, s2]) => `<li><button type="button" data-ziel="${z}">${W.icon(ic, 22)}<span><b>${esc(t2)}</b><small>${esc(s2)}</small></span>${pfeil()}</button></li>`).join("")}</ul>`;
    box.querySelectorAll("[data-v7sp]").forEach((b) => (b.onclick = () => { filterSetzen(b.dataset.v7sp); analyseZeichnen(); }));
    if (AGm && window.ENUI && ENUI.ergebnisse) setTimeout(leistungFuellen, 60);   // V9.99.43: Zeilen der Karte «Leistungsentwicklung» – erst nach dem Zeichnen, die Rechnung dauert einen Moment
    box.querySelectorAll("[data-ziel]").forEach((b) => (b.onclick = () => {
      if (b.dataset.ziel === "statusverlauf") { if (window.SVUI) SVUI.blatt({ sport: FS }); return; }
      if (b.dataset.ziel === "historie" && window.HIUI) { HIUI.blatt({ sport: FS, detail: () => geh("tagebuch") }); return; }   // V9.99.48: Blatt «Workout-Verlauf»; «Alle Aktivitäten» führt in die bisherige Ansicht   // V9.99.7: Blatt statt Ansicht
      if (b.dataset.ziel === "checkin") { V59().checkinUebersicht(); return; }   // V9.99.13: Kachel «Check-in» öffnet die Übersicht (wie auf «Heute»)
      if (b.dataset.ziel === "intensitaet" && window.INUI) {   // V9.99.30: Blatt «Intensitätsverteilung»; die bisherige Ansicht (Garmin-Zonen, Diagramm) bleibt über «Alle Details ansehen»
        INUI.blatt({ sport: FS, detail: (sp, wochen) => { geh("intensitaet"); const s1 = $("z-sport"), r1 = $("z-range"); const f = (el, v, opt) => { if (el && [...el.options].some((x) => x.value === String(v))) { el.value = String(v); el.dispatchEvent(new Event("change")); } }; f(s1, sp || "rad"); f(r1, wochen); } }); return;
      }
      if (b.dataset.ziel === "erholung" && window.ERUI) { ERUI.blatt({ detail: () => geh("erholung", "ringe-card"), detailMon: () => geh("erholung", "pmc-card") }); return; }   // V9.99.36: Blatt «Erholung»; die bisherige Seite bleibt über «Alle Details ansehen»
      if (b.dataset.ziel === "leistung" && window.ENUI) { ENUI.blatt({ sport: FS, detail: () => geh("leistung") }); return; }   // V9.99.38: Blatt «Leistungsentwicklung»; die bisherige Seite «Meine Entwicklung» bleibt über «Alle Details ansehen»
      if (b.dataset.ziel === "monitoring") { if (window.ERUI) ERUI.monitoring({ detail: () => geh("erholung", "pmc-card") }); else geh("erholung", "pmc-card"); return; }   // V9.99.36: Blatt «Monitoring»
      if (b.dataset.ziel === "laktat" && window.LAUI) {   // V9.99.33: Blatt «Laktat und Schwellen»; die bisherige Seite (Prüftabelle, Zonen-Vorschlag, Testbibliothek, Testzentrum) bleibt über «Alle Details ansehen»
        LAUI.blatt({ sport: FS, detail: (sp) => { geh("laktat"); const w = sp === "lauf" ? "lauf" : "rad"; let n = 0; const t = setInterval(() => { const k = document.querySelector(`#lz-head [data-sp="${w}"]`); if (k || ++n > 30) { clearInterval(t); if (k && k.getAttribute("aria-pressed") !== "true") k.click(); } }, 100); } }); return;
      }
      if (b.dataset.ziel === "umfang" && window.UMUI) { UMUI.menue({ sport: FS, detail: (id) => geh("umfang", id || undefined) }); return; }   // V9.99.40: Menü mit Blättern (Trainingsdaten, Wochenlast, Jahresziele, Jahresstatistik, Jahre im Vergleich, Erholung und Körper); die bisherige Seite bleibt über «Alle Details ansehen»
      if (b.dataset.ziel === "ausdauer" && window.ADUI) { ADUI.blatt({ detail: (id) => geh("ausdauer", id || undefined) }); return; }   // V9.99.42: Blatt «Ausdauer und Verpflegung» mit fünf Zeilen; die bisherige Seite bleibt über «Alle Details ansehen»
      if (b.dataset.ziel === "rennen" && window.RBUI) { RBUI.blatt({ detail: () => geh("rennen") }); return; }   // V9.99.49: Blatt «Rennen» (Liste nach Jahr, Einzelblatt, Vergleich); die bisherige Seite bleibt über «Alle Details ansehen»
      if (b.dataset.ziel === "leistung#bests-card" && window.BLUI) { BLUI.blatt({ sport: FS, detail: () => geh("leistung", "bests-card") }); return; }   // V9.99.51: Blatt «Bestleistungen» (Laufen: Bestzeiten, Rad: Leistungskurve); die bisherige Karte bleibt über «Alle Details ansehen»
      if (b.dataset.ziel === "schwimmen" && window.SBUI) { SBUI.blatt({ detail: () => geh("schwimmen") }); return; }   // V9.99.49: Blatt «Schwimmen» (CSS, Zonen, Test eintragen, Übungen); die bisherige Seite bleibt über «Alle Details ansehen»
      if (b.dataset.ziel === "koerper" && window.KOUI) { KOUI.blatt({ detail: () => geh("koerper") }); return; }   // V9.99.53: Blatt «Körper und Energie» (Gewicht, Energiebilanz, Makros, Protein und Kohlenhydrate pro kg); die bisherige Seite bleibt über «Alle Details ansehen»
      if (b.dataset.ziel === "reaktionen" && window.RAUI) { RAUI.blatt({ detail: (id) => geh("reaktionen", id || undefined) }); return; }   // V9.99.42: Blatt «Deine Reaktionen» mit vier Zeilen; die bisherige Seite bleibt über «Alle Details ansehen»
      if (b.dataset.ziel === "umfang#year-card" && window.UMUI) { UMUI.statistik({ detail: (id) => geh("umfang", id || "year-card") }); return; }   // V9.99.40: «Jahresstatistik» in «Weitere Analysen» als Blatt
      if (b.dataset.ziel === "umfang" && window.TDUI) { TDUI.blatt({ sport: FS, detail: () => geh("umfang") }); return; }   // V9.99.8: Blatt «Trainingsdaten»; die alte Ansicht bleibt über «Alle Wochen und Jahre» und «Jahresstatistik»
      const [v, id] = b.dataset.ziel.split("#"); geh(v, id);
    }));
  }

  /* ---------------- Planvergleich (planvergleich-1.0) ---------------- */
  const eigenGarmin = (p) => (V66() && V66().eigenGarmin ? V66().eigenGarmin(p, C.D.plan_garmin) : false);
  function sollWoche(mo) {
    const D = C.D, bis = V7().addDays(mo, 6), out = [];
    const PL = (D.planned || []).filter((p) => p && p.date >= mo && p.date <= bis && !eigenGarmin(p));
    // V9.30.0 planvergleich-2.0 (Silas 2.12.: Mein Plan führt): gilt für die Woche ein eigener Plan, ist das Soll Mein Plan; Enduco steht nur als Referenz daneben
    const mein = M.planGilt(mo) ? M.meinPlanWoche(mo) : [];
    if (mein.some((x) => V6().zaehltStunden(x))) {
      for (const x of mein) {
        let pr = null; try { pr = x.e ? M.profil(x.e) : null; } catch (err) { console.error(err); }
        const z = pr && pr.balken.length && (x.sport === "rad" || x.sport === "lauf") ? V7().balkenZonen(pr.balken) : null;
        out.push({ date: x.date, sport: x.sport, dauer_s: isNum(x.dur_s) && x.dur_s > 0 ? x.dur_s : null, zonen: z, herkunft: "mein", titel: x.titel, tour: V6().istTour(x) });
      }
      for (const p of PL) {
        let e = null; try { e = H() && H().profilVon ? H().profilVon(p) : null; } catch (err) { console.error(err); }
        out.push({ date: p.date, sport: p.sport, dauer_s: e && isNum(e.dauer) ? e.dauer : isNum(p.dur_s) ? p.dur_s : null, zonen: null, herkunft: "kalender", ref: true, titel: p.title });
      }
      return out;
    }
    for (const p of PL) {
      let e = null; try { e = H() && H().profilVon ? H().profilVon(p) : null; } catch (err) { console.error(err); }
      const d = e && isNum(e.dauer) ? e.dauer : isNum(p.dur_s) ? p.dur_s : null;
      const z = e && e.pr && e.pr.balken.length && (p.sport === "rad" || p.sport === "lauf") ? V7().balkenZonen(e.pr.balken) : null;
      out.push({ date: p.date, sport: p.sport, dauer_s: d, zonen: z, herkunft: "kalender", titel: p.title });
    }
    try {
      for (const u of V64().enducoAusUhr((D.activities || []).filter((a) => a && a.date >= mo && a.date <= bis), PL, D.plan_garmin))
        out.push({ date: u.date, sport: u.sport, dauer_s: u.dauer_s, zonen: null, herkunft: "uhr", titel: u.titel });
    } catch (err) { console.error(err); }
    return out;
  }
  function istWoche(mo) {
    const D = C.D, bis = V7().addDays(mo, 6), out = [];
    for (const a of D.activities || []) {
      if (!a || !a.date || a.date < mo || a.date > bis) continue;
      let zonen = null;
      if ((a.sport === "rad" || a.sport === "lauf") && Array.isArray(a.hh)) {
        const g = V7().pulsGrenzen(FK().activeProfile(D.zonen, a.date), a.sport);
        if (g) zonen = V7().histZonen(a.hh, g);
      }
      out.push({ date: a.date, sport: a.sport, netto_s: isNum(a.mv) ? a.mv : a.dur, brutto_s: isNum(a.el) ? a.el : null, zonen, tour: V6().istTour(a) });
    }
    return out;
  }
  /** Wochen von der ersten mit Enduco-Spur (Kalender oder Uhr-Workout) bis zur laufenden, höchstens n (älteste zuerst). */
  M.planvergleichDaten = function (n) {
    if (!bereit() || !V64()) return null;
    const t = heute(), m0 = V7().montag(t), wochen = [];
    // vollständig ab: config.planvergleich_ab (Datum, ab dem alle Enduco-Einheiten in den Garmin-Kalender kommen), sonst die erste ganze Woche
    // nach dem ersten Enduco-Eintrag im Kalender
    const ersterK = (C.D.planned || []).filter((p) => p && p.date && !eigenGarmin(p)).map((p) => p.date).sort()[0] || null;
    const cfg = C.D.config && /^\d{4}-\d{2}-\d{2}$/.test(C.D.config.planvergleich_ab || "") ? C.D.config.planvergleich_ab : null;
    const vollAb = cfg ? (V7().montag(cfg) === cfg ? cfg : V7().addDays(V7().montag(cfg), 7)) : ersterK ? (V7().montag(ersterK) === ersterK ? ersterK : V7().addDays(V7().montag(ersterK), 7)) : null;
    for (let i = (n || 12) - 1; i >= 0; i--) {
      const mo = V7().addDays(m0, -7 * i);
      wochen.push(V7().woche(sollWoche(mo), istWoche(mo), { mo, heute: t, vollAb }));
    }
    const erste = wochen.findIndex((w) => w.soll.n > 0);
    return { wochen: erste < 0 ? wochen.slice(-1) : wochen.slice(erste), verlauf: V7().verlauf(wochen), vollAb };
  };
  let pvWoche = null;
  function planvergleichZeichnen() {
    const box = $("v7-pv"); if (!box || !bereit()) return;
    const W = V6(), R = M.planvergleichDaten(12);
    if (!R) { box.innerHTML = `<p class="hint">Wird berechnet …</p>`; return; }
    const L = R.wochen;
    if (!L.some((w) => w.soll.n > 0)) {
      box.innerHTML = `<div class="card v7-pv-leer"><h2>Noch kein Enduco-Plan erfasst</h2><p>Sobald Enduco-Einheiten im Garmin-Kalender stehen, vergleicht diese Ansicht je Woche: geplante Stunden, Sportarten und Intensität gegenüber dem, was du absolviert hast. Einzelne Workouts erscheinen hier nicht.</p></div>`;
      return;
    }
    const abg = L.filter((w) => w.abgeschlossen && w.soll.n > 0);
    if (!pvWoche || !L.some((w) => w.mo === pvWoche)) pvWoche = (abg.length ? abg[abg.length - 1] : L[L.length - 1]).mo;
    const w = L.find((x) => x.mo === pvWoche), i = L.indexOf(w), modus = lsGet("sf.pv.zonen", "5");
    const STAT = { ok: "abgeschlossen", laufend: "laufende Woche", "nur-uhr": "unvollständig · nur Uhr-Workouts", teil: "unvollständig · Kalender lückenhaft", "ohne-plan": "kein Plan" };
    const zS = modus === "3" ? w.zonen.soll3 : w.zonen.soll, zI = modus === "3" ? w.zonen.ist3 : w.zonen.ist;
    const vars = modus === "3" ? DREI.map((x) => x[1]) : ZVAR, namen = modus === "3" ? DREI.map((x) => x[0]) : ZW;
    const nz = [];
    if (w.soll.ohneDauer) nz.push(`${w.soll.ohneDauer} geplante ${w.soll.ohneDauer === 1 ? "Einheit" : "Einheiten"} ohne Dauer (nicht mitgezählt)`);
    if (w.zonen.sollOffen > 0) nz.push(`${dt(w.zonen.sollOffen)} geplant ohne Zielbereich`);
    if (w.zonen.sollOhneZonen > 0) nz.push(`${dt(w.zonen.sollOhneZonen)} geplant ohne Schritte (nur Plandauer von der Uhr)`);
    if (w.zonen.istOhneZonen > 0) nz.push(`${dt(w.zonen.istOhneZonen)} absolviert ohne Puls oder ohne Zonenprofil`);
    const vl = R.verlauf, maxV = Math.max(1, ...L.map((x) => Math.max(x.soll.stunden, x.ist.stunden)));
    const verlauf = L.map((x) => `<button type="button" class="v7-vl-w${x.mo === w.mo ? " akt" : ""}${x.status !== "ok" ? " blass" : ""}" data-pvw="${x.mo}" aria-label="KW ${W.isoWoche(x.mo)}: geplant ${std(x.soll.stunden)}, absolviert ${std(x.ist.stunden)}">
        <span class="v7-vl-s"><i class="soll" style="height:${((100 * x.soll.stunden) / maxV).toFixed(1)}%"></i><i style="height:${((100 * x.ist.stunden) / maxV).toFixed(1)}%"></i></span><small>${W.isoWoche(x.mo)}</small></button>`).join("");
    /* V9.99.59 (planvergleich-blatt-1.0, Entscheidung 19): Kennzahlzeilen, Zeilen je Sportart, zwei Zonenbalken; Zeit, Verlauf und «So wird gerechnet» hinter Zeilen mit › (Bausteine: js/planvergleich-ui.js) */
    const PV = window.PVUI, B = window.AB, pf = W.icon("zurueck", 16);   // «ab-pfeil» dreht das Symbol um 180°
    const zbalken = (z, label) => { const t = PV.zonenTeile(z, vars, namen); return t.length ? B.zonenbalken(t, label) : `<div class="pv-zb-leer">keine Zeit</div>`; };
    const hinweis = (t) => `<p class="td-hinweis">${t}</p>`;
    const zeitBlatt = PV.kz(PV.zeitZeilen(w))
      + (nz.length ? `<h3 class="abschnitt">Nicht zuordenbar</h3><ul class="v7-nz">${nz.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : hinweis("Alle Zeit zugeordnet."))
      + (w.ist.bruttoFehlt ? hinweis(`${w.ist.bruttoFehlt} Aktivität${w.ist.bruttoFehlt === 1 ? "" : "en"} ohne Gesamtzeit: Brutto = Netto.`) : "");
    const verlaufBlatt = `<div class="v7-vl" role="group" aria-label="Wochen: geplant (Rand) und absolviert (gefüllt)">${verlauf}</div>
        <p class="v7-vl-leg"><i class="soll"></i>geplant <i></i>absolviert</p>
        ${vl.n ? `<p>${vl.n} abgeschlossene ${vl.n === 1 ? "Woche" : "Wochen"} mit Plan (Stunden): geplant ${PV.hm(vl.soll_s)}, absolviert ${PV.hm(vl.ist_s)} (${vz(vl.diff_pct)}${Math.abs(vl.diff_pct)} %); ${vl.treffer} davon innerhalb ±10 %.</p>` : hinweis("Noch keine abgeschlossene Woche mit vollständigem Plan.")}`;
    const methodeBlatt = `<p>Wochenstunden = Schwimmen, Rad, Laufen und Touren (Skitour, Langlauf, Wandern), Bewegungszeit; Krafttraining und andere Sportarten stehen für sich. Ist das Soll der Enduco-Plan, zählen Touren nicht mit, weil er keine kennt.</p>
        <p>Woche = Montag bis Sonntag (Datum der Aktivität in Schweizer Zeit). Geplant = Enduco-Einheiten aus dem Garmin-Kalender, ohne die selbst gesendeten «IN · …»; stand an einem Tag nichts im Kalender, zählt die Plandauer eines Enduco-Workouts, das auf der Uhr lief. Vergangene Kalendertage ändern sich nach dem Tag nicht mehr – ein später geänderter Plan schreibt alte Wochen nicht um.</p>
        <p>Ein Urteil (Abweichung, Verlauf) gibt es nur für Wochen mit vollständigem Soll: ab ${R.vollAb ? esc(C.dateCH(R.vollAb)) : "dem ersten Kalendereintrag"} und ohne Enduco-Workouts auf der Uhr, die im Kalender fehlten. Frühere Wochen bleiben sichtbar, aber «unvollständig».</p>
        <p>Absolviert = Netto-Zeit (Bewegungszeit, sonst Timer-Dauer) der erfassten Aktivitäten; Brutto = Gesamtzeit; Pausen = Brutto − Netto. Zonen nur Rad und Laufen; Schwimmen ohne Zonenvergleich (Puls im Wasser unsicher).</p>
        <p>Was fehlt, bleibt fehlend: Einheiten ohne Dauer, Schritte ohne Ziel und Zeit ohne Puls stehen unter «Nicht zuordenbar» und werden nie verteilt. ${esc(V7().VERSIONS.planvergleich)}.</p>`;
    const blaetter = {
      zonen: ["Intensität im Einzelnen", PV.zonenListe(zS, zI, vars, namen) + hinweis("Geplant: Zielbereiche der Workout-Schritte in deinem Zonenprofil (Leistung bzw. Tempo). Absolviert: Zeit nach Puls in deinen Pulszonen. Unterschiedliche Messgrössen – vergleiche vor allem die Anteile.")],
      zeit: ["Zeit", zeitBlatt], verlauf: ["Verlauf", verlaufBlatt], methode: ["So wird gerechnet", methodeBlatt],
    };
    box.innerHTML = `
      <div class="card v7-pv-kopf">
        <div class="v7-pv-nav"><button type="button" class="btn rp-ib" data-pvn="-1" ${i > 0 ? "" : "disabled"} aria-label="Woche davor">${W.icon("zurueck", 18)}</button>
          <div><h2>KW ${W.isoWoche(w.mo)} · ${dkurz(w.mo)}–${dkurz(w.so)}</h2><span class="v7-pill${w.status === "ok" ? "" : " warn"}">${esc(STAT[w.status])}</span></div>
          <button type="button" class="btn rp-ib" data-pvn="1" ${i < L.length - 1 ? "" : "disabled"} aria-label="Woche danach">${W.icon("weiter", 18)}</button></div>
        ${PV.kz(PV.kopfZeilen(w))}
        ${w.diff_pct == null && w.soll.n ? `<p class="hint warn-t">Kein Prozent: ${w.status === "laufend" ? "die Woche läuft noch" : w.abdeckung && w.abdeckung.anteil < 0.6 ? `der Plan deckt nur ${w.abdeckung.mit} von ${w.abdeckung.n} absolvierten Einheiten ab – Soll und Ist stammen nicht aus gleichem Umfang` : "der Plan der Woche ist unvollständig"}.</p>` : ""}
        ${w.soll.quelle === "mein" && w.ref.n ? `<p class="hint">Enduco zur Referenz: ${std(w.ref.s)} in ${w.ref.n} ${w.ref.n === 1 ? "Eintrag" : "Einträgen"} – zählt nicht ins Soll.</p>` : ""}
      </div>
      <div class="card"><h2 class="v7-h2">Je Sportart</h2>
        ${PV.kz(PV.sportZeilen(w, SPW, { schwimm: "--sp-schwimm", rad: "--sp-rad", lauf: "--sp-lauf" }))}
        ${!w.mitTouren && w.je.touren.ist > 0 ? `<p class="hint">Touren (Skitour, Langlauf, Wandern): absolviert ${std(w.je.touren.ist)}, nicht im Enduco-Plan.</p>` : ""}
        ${w.je.andere.ist > 0 || w.je.andere.soll > 0 ? `<p class="hint">Andere Sportarten: geplant ${std(w.je.andere.soll)}, absolviert ${std(w.je.andere.ist)}.</p>` : ""}
      </div>
      <div class="card"><div class="card-head"><h2 class="v7-h2">Intensität Rad und Laufen</h2></div>
        ${B.seg([["5", "5 Zonen"], ["3", "LT1 / LT2"]], modus === "3" ? "3" : "5", { attr: "data-pvz", label: "Einteilung" })}
        <div class="pv-zb"><span>geplant</span>${zbalken(zS, "Intensität geplant")}</div>
        <div class="pv-zb"><span>absolviert</span>${zbalken(zI, "Intensität absolviert")}</div>
        ${PV.legende(vars, namen)}
        ${B.zeilen([{ titel: "Intensität im Einzelnen", sub: "Anteile und Zeiten je Zone", attr: 'data-pvb="zonen"' }], pf)}
      </div>
      <div class="card">
        ${B.zeilen([{ titel: "Zeit", sub: PV.zeitSub(w) + (nz.length ? ` · ${nz.length} nicht zuordenbar` : ""), attr: 'data-pvb="zeit"' },
          { titel: "Verlauf", sub: PV.verlaufSub(vl), attr: 'data-pvb="verlauf"' },
          { titel: "So wird gerechnet", sub: "Woche, Plan, Zeit und Zonen", attr: 'data-pvb="methode"' }], pf)}
      </div>`;
    box.querySelectorAll("[data-pvn]").forEach((b) => (b.onclick = () => { const j = i + +b.dataset.pvn; if (L[j]) { pvWoche = L[j].mo; planvergleichZeichnen(); } }));
    box.querySelectorAll("[data-pvz]").forEach((b) => (b.onclick = () => { lsSet("sf.pv.zonen", b.dataset.pvz); planvergleichZeichnen(); }));
    box.querySelectorAll("[data-pvb]").forEach((b) => (b.onclick = () => {
      const d = blaetter[b.dataset.pvb]; if (!d || !V59() || !V59().blatt) return;
      const ov = V59().blatt("pv-" + b.dataset.pvb, `<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">${esc(d[0])}</h2></div><div class="td-wrap ab-wrap pv-wrap">${d[1]}</div>
        <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${W.icon("zurueck", 22)}</button></div>`);
      if (ov) ov.querySelectorAll("[data-pvw]").forEach((x) => (x.onclick = () => { pvWoche = x.dataset.pvw; V59().schliessen(); planvergleichZeichnen(); }));
    }));
  }

  /* ---------------- Plan (plan-enduco-1.0, Auftrag «Plan im Layout wie enduco», Etappe 1, 8.12.2026) ----------------
     Bildkarte mit Wochenpunkten und Rennen, Chips «Plan verwalten» und «Sonderphase», Karten «Fortschritt» und «Training».
     Aufbau nach Silas' Bildern, Texte, Symbole und Grafiken eigen. Gerechnet wird nichts Neues: Fortschritt aus dem Planvergleich, Training aus Mein Plan. */
  const tageBis = (d, t) => Math.round((Date.parse(d + "T12:00:00Z") - Date.parse(t + "T12:00:00Z")) / 864e5);
  const alleRennen = () => { try { return V6().rennenPrio(C.races ? C.races() : []); } catch (e) { console.error(e); return []; } };
  /** Gesamtstrecke in km und Wort für die Kapsel – nur aus eingetragenen Werten oder einem festen Format im Namen, nie geraten. */
  M.rennenStrecke = function (r) {
    if (!r) return null;
    let sport = r.sport || null, km = null;
    if (sport === "triathlon") km = (r.schwimm_m || 0) / 1000 + (r.rad_km || 0) + (r.lauf_km || 0);
    else if (sport === "schwimm") km = (r.schwimm_m || 0) / 1000;
    else if (sport) km = r.km || null;
    else {
      const d = V6().distanzen(r.name);
      if (d) { km = d.reduce((x, e) => x + e.km, 0); sport = d.length > 1 ? "triathlon" : d[0].sport; }
    }
    if (!sport) return null;
    km = km > 0 ? Math.round(km * 10) / 10 : null;
    const nah = (x) => km != null && Math.abs(km - x) < x * 0.03;
    let wort = null;
    if (sport === "triathlon") wort = nah(226) ? "LANG" : nah(113) ? "MITTEL" : nah(51.5) ? "OLYMP." : nah(25.75) ? "SPRINT" : null;
    else if (sport === "lauf") wort = nah(42.2) ? "MARATHON" : null;
    if (!wort && km != null) wort = `${String(Math.round(km)).replace(".", ",")} KM`;
    return { sport, km, wort };
  };
  const kmText = (km) => (km == null ? null : `${String(km >= 100 ? Math.round(km) : km).replace(".", ",")} km`);
  /** Fortschritt: absolvierte ÷ geplante Stunden der letzten vier abgeschlossenen Wochen mit vollständigem Plan (Planvergleich). */
  M.fortschritt = function () {
    const R = M.planvergleichDaten(12); if (!R) return null;
    const alle = R.wochen.filter((w) => w.abgeschlossen && w.soll.n > 0 && w.diff_pct != null), L = alle.slice(-4);
    const soll = L.reduce((x, w) => x + w.soll.stunden, 0), ist = L.reduce((x, w) => x + w.ist.stunden, 0);
    return { pct: soll > 0 ? Math.round((100 * ist) / soll) : null, L, alle, soll, ist };
  };
  /** Zwei geglättete Linien: geplant (grau) und absolviert (Rennfarbe, Punkt am Ende). */
  function linien(L, w, h) {
    if (!L || L.length < 2) return `<svg class="pk-linien" viewBox="0 0 ${w} ${h}" aria-hidden="true"><line x1="2" x2="${w - 2}" y1="${h - 8}" y2="${h - 8}" class="pk-leer"/></svg>`;
    const max = Math.max(...L.map((x) => Math.max(x.soll.stunden, x.ist.stunden)), 1), min = Math.min(...L.map((x) => Math.min(x.soll.stunden, x.ist.stunden))) * 0.8;
    const X = (i) => 4 + (i * (w - 10)) / (L.length - 1), Y = (v) => h - 5 - ((v - min) / Math.max(1, max - min)) * (h - 12);
    const pfad = (vals) => vals.map((v, i) => { if (!i) return `M${X(0).toFixed(1)} ${Y(v).toFixed(1)}`; const m = ((X(i - 1) + X(i)) / 2).toFixed(1);
      return `C${m} ${Y(vals[i - 1]).toFixed(1)} ${m} ${Y(v).toFixed(1)} ${X(i).toFixed(1)} ${Y(v).toFixed(1)}`; }).join("");
    const I = L.map((x) => x.ist.stunden);
    return `<svg class="pk-linien" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="${pfad(L.map((x) => x.soll.stunden))}" class="pk-soll"/><path d="${pfad(I)}" class="pk-ist"/>
      <circle cx="${X(I.length - 1).toFixed(1)}" cy="${Y(I[I.length - 1]).toFixed(1)}" r="4" class="pk-punkt"/></svg>`;
  }
  /** 17 Säulen: acht Wochen zurück (absolviert), diese und acht kommende (Mein Plan). */
  function saeulen(t) {
    if (!window.V6P || !V64()) return "";
    const m0 = V64().montag(t), MP = []; for (let k = 0; k <= 8; k++) MP.push(...M.meinPlanWoche(V64().addDays(m0, 7 * k)));
    const D = window.V6P.wochenDaten(C.D.activities, MP, t, 8, 8, (p) => p.dur_s, []);
    const wert = (r, i) => ["schwimm", "rad", "lauf"].reduce((x, s) => x + r.ist[s] + (i < 8 ? 0 : r.plan[s]), 0);
    const max = Math.max(1, ...D.map(wert));
    return `<span class="pk-saeulen" aria-hidden="true">${D.map((r, i) => `<i class="${i < 8 ? "war" : "kommt"}" style="height:${Math.max(4, Math.round((100 * wert(r, i)) / max))}%"></i>`).join("")}</span>`;
  }
  /** Wochenpunkte vom Beginn des Aufbaus bis zur Rennwoche: ab der Woche nach dem letzten Rennen, spätestens ab Beginn der Saisonrechnung. */
  function punkte(t, A) {
    let S = null; try { S = AN() ? AN().saison(t, alleRennen()) : null; } catch (e) { console.error(e); }
    const mo = V7().montag(t), ziel = V7().montag(A.date), vor = alleRennen().filter((r) => r.date < t).pop();
    const kand = [mo];
    if (S && S.alle && S.alle.length) kand.push(S.alle[0].woche);
    if (vor && tageBis(t, vor.date) <= 366) kand.push(V7().addDays(V7().montag(vor.date), 7));
    const start = kand.sort()[0], n = Math.round(tageBis(ziel, start) / 7) + 1, fertig = Math.max(0, Math.round(tageBis(mo, start) / 7));
    if (n < 2 || n > 110) return "";
    return `<span class="ph-punkte" role="img" aria-label="Woche ${Math.min(n, fertig + 1)} von ${n}">${Array.from({ length: n }, (_, i) => `<i${i < fertig ? ' class="war"' : ""}></i>`).join("")}</span>`;
  }
  /** V9.99.13 (Vergleich mit den enduco-Bildern): dritter Chip der Kopfzeile = Status (Symbolkreis und Wort), öffnet «Status ändern». Ohne Status-Blatt kein Chip. */
  function statusChip() {
    const u = window.V75UI; if (!u || !u.status || !u.statusJetzt) return "";
    const j = u.statusJetzt();
    return `<button type="button" class="ph-chip ph-status${j.art === "aktiv" ? "" : " an"}" data-pstatus aria-label="Status ändern: ${esc(u.statusText(j.art))}">${u.statusSym(j.art, 16)}<span>${esc(u.statusText(j.art))}</span></button>`;
  }
  function planKopfZeichnen() {
    const box = $("v7-plan-kopf"); if (!box || !bereit()) return;
    const W = V6(), t = heute(), mo = V7().montag(t);
    const R = alleRennen().filter((r) => r.date >= t), A = R.find((r) => r.prio === "A") || R[0] || null;
    const mp = M.meinPlanWoche(mo).filter((x) => ["schwimm", "rad", "lauf"].includes(x.sport));
    const planS = mp.reduce((s, x) => s + x.dur_s, 0), istS = V7().wochenUmfang(C.D.activities, t, 1)[0], istSum = istS.schwimm + istS.rad + istS.lauf;
    const E = A ? M.rennenStrecke(A) : null, tage = A ? tageBis(A.date, t) : null;
    const wann = tage === 0 ? "Heute" : tage === 1 ? "Morgen" : `In ${tage} Tagen`;
    const kapsel = E && E.wort ? `<span class="ph-kapsel" aria-hidden="true"><span>${(E.sport === "triathlon" ? ["schwimm", "rad", "lauf"] : [E.sport]).map((k) => W.sportIcon(k, 12)).join("")}</span><b>${esc(E.wort)}</b></span>` : "";
    let F = null; try { F = M.fortschritt(); } catch (e) { console.error(e); }
    box.innerHTML = `<button type="button" class="v7-plan-held" data-held>${kapsel}<span class="ph-logo" data-logo-name="${esc(A ? [A.name, A.short].filter(Boolean).join(" ") : "")}" hidden></span>
        <span class="ph-ober">Dein Trainingsplan</span>
        <span class="ph-name">${esc(A ? A.name || A.short || "Rennen" : "Noch kein Rennen")}</span>
        ${A ? punkte(t, A) : ""}
        <span class="ph-ziel"><span class="ph-flagge">${W.icon("flagge", 14)}</span><span>${A ? esc([A.short || A.name, E ? kmText(E.km) : null, wann].filter(Boolean).join(" · ")) : "Rennen eintragen, dann entsteht der Plan"}</span></span></button>
      <div class="ph-chips"><button type="button" class="ph-chip" data-planv>${W.icon("regler", 18)}<span>Plan verwalten</span></button>
        <button type="button" class="ph-chip" data-sonder><span class="ph-plus" aria-hidden="true">+</span><span>Sonderphase</span></button>${statusChip()}</div>
      <div class="pk-paar">
        <button type="button" class="card pk" data-fort><span class="pk-t">${W.icon("trend", 16)}<b>Fortschritt</b>${W.icon("weiter", 18)}</span>
          <span class="pk-wert">${F && F.pct != null ? `${F.pct} <small>%</small>` : "–"}</span>
          <span class="pk-sub">${F && F.pct != null ? "Ist vs. Plan" : "noch keine Woche mit Plan"}</span>${linien(F && F.alle, 160, 40)}</button>
        <button type="button" class="card pk" data-train><span class="pk-t">${W.icon("status", 16)}<b>Training</b>${W.icon("weiter", 18)}</span>
          <span class="pk-wert">${std(istSum)} <small>/ ${std(planS)}</small></span>
          <span class="pk-sub">Diese Woche</span>${saeulen(t)}</button></div>`;
    box.querySelector("[data-held]").onclick = () => (A ? geh("plan-rennen") : window.V75UI && window.V75UI.rennenEdit(null, () => M.neu()));
    box.querySelector("[data-planv]").onclick = () => M.planVerwalten();
    box.querySelector("[data-sonder]").onclick = () => M.sonderphase();
    const stC = box.querySelector("[data-pstatus]"); if (stC) stC.onclick = () => window.V75UI.status(() => M.neu());
    box.querySelector("[data-fort]").onclick = () => fortschrittBlatt();
    box.querySelector("[data-train]").onclick = () => (window.PUUI && window.PUUI.blatt ? window.PUUI.blatt({ detail: () => geh("plan-saison") }) : geh("plan-saison"));   // V9.99.63 plan-uebersicht-1.0: «Wöchentliche Übersicht» als Blatt, die Saisonübersicht dahinter
    // eigenes Foto (verschlüsselt in bilder/): erst das Foto zu diesem Rennen («rennen-JJJJMMTT»), sonst «plan»; ohne Foto bleibt der dunkle Verlauf. Nie in der Demo.
    if (!window.SPUREN_DEMO && window.V73UI && window.V73UI.bildLaden) (async () => {
      for (const k of [A && A.date ? "rennen-" + A.date.replace(/-/g, "") : null, "plan"]) {
        const o = k && await window.V73UI.bildLaden(k), h = o && box.querySelector(".v7-plan-held"); if (!h) continue;
        h.style.setProperty("--hero-bild", `url('${o.url}')`); h.style.setProperty("--hero-pos", o.pos); h.classList.add("bild"); return;
      }
    })().catch((err) => console.error(err));
    // Logo des Rennens (config.bilder mit «logo: [Wörter]», verschlüsselt wie die Fotos); ohne Logo bleibt das Feld versteckt. Nie in der Demo.
    const lg = box.querySelector("[data-logo-name]"), lk = lg && !window.SPUREN_DEMO && window.V73UI && window.V73UI.logoKey ? window.V73UI.logoKey(lg.dataset.logoName) : null;
    if (lk) window.V73UI.bildLaden(lk).then((o) => { if (!o || !lg.isConnected) return; lg.style.setProperty("--hero-bild", `url('${o.url}')`); lg.hidden = false; }).catch((err) => console.error(err));
  }
  const blattFuss = (zeichen, label) => `<div class="blatt-fuss"><button type="button" class="btn-zurueck" data-zu aria-label="${label}">${V6().icon(zeichen, 22)}</button></div>`;
  /** Blatt «Plan verwalten»: alles, was früher unten auf der Plan-Seite stand. */
  M.planVerwalten = function () {
    if (!bereit() || !V59()) return;
    const W = V6(), U75 = window.V75UI, hatSeite = (k) => !U75 || !U75.hatSeite || U75.hatSeite(k);
    const zurueck = () => { M.neu(); M.planVerwalten(); };
    /* V9.99.63 plan-verwalten-2.0 (Auftrag Chat 2, enduco 065): flache Zeilen; Steigerungsrate, Urlaube, Trainingslager, Wettkampfplan und die Sportarten stehen wie bei enduco direkt im Blatt,
       dahinter unsere eigenen Einträge (Trainingsmodell, Wochenstunden, Aufbau-Check, Testkalender). Urlaube/Trainingslager/Sportarten öffnen ihr Blatt und kehren mit «‹» hierher zurück. */
    const E = U75 && U75.einstellungen ? U75.einstellungen() : null;
    const A = [["plan-umfang", "trend", "Steigerungsrate des Trainingsumfangs", U75 && U75.umfangText ? U75.umfangText() : "Wie schnell der Umfang wächst"],
      ["plan-einstellungen", "regler", "Planeinstellungen", "Sportart, Verfügbarkeit, Tage für lange Einheiten, Leistungstests"],
      ["plan-urlaub", "sonne", "Urlaube", "Zeiten ohne Training – davor und danach plant die Seite wie gewohnt"],
      ["plan-lager", "zelt", "Trainingslager", "Zeiten mit mehr Umfang, danach eine Erholungswoche"],
      ["plan-rennen", "flagge", "Wettkampfplan", "Haupt- und Vorbereitungsrennen mit Strecken"],
      ["plan-modell", "intervall", "Trainingsmodell", "Polarisiert, pyramidal, rennspezifisch – Intensität je Sportart"],
      ["plan-stunden", "status", "Wochenstunden", "Vorschlag je Woche aus deinen Wochen, Erholung und Taper"],
      ["plan-aufbau", "lauf", "Aufbau-Check", "Laufumfang ohne Sprünge steigern"],
      ["plan-tests", "ampel", "Testkalender", "Stufentests, Laktat-Kurzchecks und CSS-Tests"]];
    const SPORT = [["schwimm", "Schwimmen"], ["rad", "Radfahren"], ["lauf", "Laufen"]].filter(([k]) => hatSeite(k));
    const zeile = ([z, ic, t2, s2]) => `<li><button type="button" data-ziel="${z}">${W.icon(ic, 22)}<span><b>${esc(t2)}${z === "plan-einstellungen" && U75 && U75.entwurfMarke ? " " + U75.entwurfMarke() : ""}${z === "plan-umfang" && U75 && U75.marke ? U75.marke("pe-start", "pe-steigerung") : ""}</b>${s2 ? `<small>${esc(s2)}</small>` : ""}</span>${pfeil()}</button></li>`;
    const MARKEN = { schwimm: ["pe-schwimm", "pe-basis-schwimm"], rad: ["pe-basis-rad", "pe-indoor-rad"], lauf: ["pe-basis-lauf", "pe-indoor-lauf"], kraft: ["pe-kraft"] };
    const sportZeile = ([k, n]) => `<li><button type="button" data-ziel="plan-sport-${k}" class="pv-sport"><span class="pv-sp" style="--sp:var(--sp-${k})">${W.sportIcon(k, 22)}</span><span><b>${esc(n)}${U75 && U75.marke ? U75.marke(...(MARKEN[k] || [])) : ""}</b></span>${pfeil()}</button></li>`;
    const ov = V59().blatt("planv", `<div class="blatt-titel">${W.icon("regler", 34)}<h2 id="v59-ov-h" tabindex="-1">Plan verwalten</h2></div>
      <ul class="v6-aktionen v7-liste pv-liste">${A.map(zeile).join("")}</ul>
      ${SPORT.length ? `<ul class="v6-aktionen v7-liste pv-liste pv-sport-liste" aria-label="Sportarten">${SPORT.map(sportZeile).join("")}</ul>` : ""}
      <h3 class="pv-weitere">Weitere Sportarten</h3>
      <ul class="v6-aktionen v7-liste pv-liste"><li><button type="button" data-ziel="plan-sport-kraft">${W.icon("kraft", 22)}<span><b>Krafttraining${U75 && U75.marke ? U75.marke("pe-kraft") : ""}</b><small>${esc(E && E.kraft && E.kraft.aktiv ? "eingeplant" : "kein Krafttraining eingeplant")}</small></span>${pfeil()}</button></li></ul>
      ${blattFuss("schliessen", "Schliessen")}`);
    ov.querySelector("[data-zu]").onclick = () => V59().schliessen();
    ov.querySelectorAll("[data-ziel]").forEach((b) => (b.onclick = () => {
      const z = b.dataset.ziel;
      // V7.5.1: die Planeinstellungen sind ein Blatt (Folge Laufen → Rad → Schwimmen → Trainingsumfang), keine eigene Ansicht
      if (z === "plan-einstellungen") { if (window.V75UI) window.V75UI.flow({ zurueck: () => M.planVerwalten() }); return; }
      if (z === "plan-umfang") { if (U75) U75.flow({ seite: "umfang", direkt: true, zurueck: () => M.planVerwalten() }); return; }
      if (z.startsWith("plan-sport-")) { if (U75) U75.flow({ seite: z.slice(11), direkt: true, zurueck: () => M.planVerwalten() }); return; }
      if (z === "plan-urlaub") { if (U75) U75.urlaub(zurueck); return; }
      if (z === "plan-lager") { if (U75) U75.lager(zurueck); return; }
      if (z === "plan-rennen" && U75 && U75.rennenListe) { U75.rennenListe(zurueck); return; }        // V9.99.63: wie enduco «Wettkampf Plan» als Blatt
      V59().schliessen(); geh(z);
    }));
  };
  /** Blatt «Sonderphase»: Zeiten und Rennen, auf die sich der Plan einstellen soll, und (V9.99.13) «Krank». */
  M.sonderphase = function () {
    if (!bereit() || !V59()) return;
    const W = V6();
    const ov = V59().blatt("sonder", `<h2 id="v59-ov-h" class="sr-only" tabindex="-1">Sonderphase</h2>
      <ul class="sp-liste"><li><button type="button" data-sp="lager"><span class="sp-k lager">${W.icon("zelt", 20)}</span><b>Trainingslager</b>${pfeil()}</button></li>
        <li><button type="button" data-sp="urlaub"><span class="sp-k urlaub">${W.icon("sonne", 20)}</span><b>Urlaub</b>${pfeil()}</button></li>
        <li><button type="button" data-sp="rennen"><span class="sp-k rennen">${W.icon("flagge", 20)}</span><b>Spass-/Trainingsrennen</b>${pfeil()}</button></li>
        <li><button type="button" data-sp="krank"><span class="sp-k krank">${W.icon("warm", 20)}</span><b>Krank</b>${pfeil()}</button></li></ul>
      <div class="card sp-info"><h3>Plane voraus</h3><p>Trag Lager, Urlaub und Rennen früh ein. Im Lager plant die Seite mehr Umfang und danach eine Erholungswoche, im Urlaub kein Training. Ein C-Rennen bekommt keinen Taper.</p></div>
      ${blattFuss("schliessen", "Schliessen")}`);
    ov.querySelector("[data-zu]").onclick = () => V59().schliessen();
    ov.querySelector('[data-sp="lager"]').onclick = () => window.V75UI && window.V75UI.lager(() => { M.neu(); M.sonderphase(); });
    ov.querySelector('[data-sp="urlaub"]').onclick = () => window.V75UI && window.V75UI.urlaub(() => { M.neu(); M.sonderphase(); });   // V9.99.21 urlaub-1.0
    ov.querySelector('[data-sp="rennen"]').onclick = () => window.V75UI && window.V75UI.rennenEdit(null, () => M.neu(), { prio: "C" });
    /* V9.99.13 (Silas 10.12.2026: «krank fehlt noch»): «Krank» öffnet das Blatt «Status ändern» (ab heute kein Training); Zurück führt hierher zurück */
    ov.querySelector('[data-sp="krank"]').onclick = () => window.V75UI && window.V75UI.status(() => M.neu(), () => M.sonderphase());
  };
  function fortschrittBlatt() {
    if (!bereit() || !V59()) return;
    const W = V6(), F = M.fortschritt();
    const zeilen = F && F.L.length ? F.L.map((w) => `<tr><td>KW ${W.isoWoche(w.mo)}</td><td>${std(w.soll.stunden)}</td><td>${std(w.ist.stunden)}</td></tr>`).join("") : "";
    const ov = V59().blatt("fort", `<div class="blatt-titel">${W.icon("trend", 34)}<h2 id="v59-ov-h" tabindex="-1">Fortschritt</h2>
        <p class="sub">${F && F.pct != null ? `${F.pct} % vom Plan absolviert` : "Noch keine abgeschlossene Woche mit vollständigem Plan."}</p></div>
      ${F && F.alle.length > 1 ? `${linien(F.alle, 320, 110)}<p class="v7-vl-leg pk-leg"><i class="s"></i>geplant <i class="i"></i>absolviert</p>` : ""}
      ${zeilen ? `<table class="t" data-keine-liste><tr><th>Woche</th><th>geplant</th><th>absolviert</th></tr>${zeilen}</table>` : ""}
      <p class="ek-text">Absolvierte Stunden geteilt durch geplante Stunden der letzten abgeschlossenen Wochen mit vollständigem Plan, höchstens vier (Schwimmen, Rad, Laufen, Touren). Geplant ist Mein Plan, wenn du die Woche gespeichert hattest, sonst der Enduco-Plan aus dem Garmin-Kalender.</p>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-zu aria-label="Schliessen">${W.icon("schliessen", 22)}</button><button type="button" class="btn primary" data-pv>Planvergleich</button></div>`);
    ov.querySelector("[data-zu]").onclick = () => V59().schliessen();
    ov.querySelector("[data-pv]").onclick = () => { V59().schliessen(); geh("planvergleich"); };
  }

  /* ---------------- Labor (Expertenbereich) ---------------- */
  function laborZeichnen() {
    const box = $("v7-labor"); if (!box || !bereit()) return;
    const W = V6(), L = [["wissen", null, "ablauf", "Methodische Grundlagen", "Alle Modelle und Regeln der Seite mit Quellen"],
      ["bibliothek", null, "plan", "Enduco-Datenbestand", "Alle Enduco-Workouts aus Garmin mit Fassungen und Terminen"],
      ["labor", "mo-woche-card", "intervall", "Woche nach Modell und Enduco", "Vorschlag je Tag neben dem Enduco-Plan, «Ich folge»"],
      ["labor", "vg-card", "trend", "Vorschlag und Enduco über die Wochen", "Wochenweise nachgerechnet"],
      ["labor", "v56-plan-card", "check", "Enduco-Workouts auf der Uhr", "Einzelne Workouts: Dauer, Zielbereich, Hauptteil"],
      ["labor", "db-card", "status", "Datenbasis und Prüfung", "Datenqualität, Referenzsatz"],
      ["labor", "method-card", "fokus", "Modellversionen und Rechennachweis", "Trainingslast-Methoden und Versionen"]];
    box.innerHTML = `<div class="card v7-labor-intro"><p>Hier liegt alles, was du nicht täglich brauchst: Rechennachweise, Modellversionen, Methoden und die Enduco-Daten im Einzelnen. Die normale Bedienung kommt ohne diesen Bereich aus.</p></div>
      <ul class="v6-aktionen v7-liste">${L.map(([v, id, ic, t2, s2]) => `<li><button type="button" data-ziel="${v}${id ? "#" + id : ""}">${W.icon(ic, 22)}<span><b>${esc(t2)}</b><small>${esc(s2)}</small></span>${pfeil()}</button></li>`).join("")}</ul>`;
    box.querySelectorAll("[data-ziel]").forEach((b) => (b.onclick = () => { const [v, id] = b.dataset.ziel.split("#"); if (v === "labor") { if (window.LAUI && LAUI.bereit()) LAUI.karte(id); else { const el = $(id); if (el) el.scrollIntoView(weich({ block: "start" })); } } else geh(v, id); }));
  }

  /* ---------------- Seitenleiste ab 1024 px: Abstand oben ---------------- */
  function kopfHoehe() {
    const m = document.querySelector("main"); if (!m) return;
    document.documentElement.style.setProperty("--v7-oben", Math.round(m.getBoundingClientRect().top) + "px");
  }
  window.addEventListener("resize", kopfHoehe); setTimeout(kopfHoehe, 50);

  /* ---------------- Ansicht gezeigt / neu zeichnen ---------------- */
  const ZEICHNER = { analyse: analyseZeichnen, planvergleich: planvergleichZeichnen, plan: planKopfZeichnen, labor: laborZeichnen };
  M.gezeigt = function (name) {
    kopfHoehe();
    const f = ZEICHNER[name]; if (!f) return;
    const los = () => { try { f(); } catch (e) { console.error(e); } };
    if (typeof V5_READY !== "undefined") V5_READY.then(los); else los();
  };
  M.neu = function () { const v = document.querySelector("section.view:not([hidden])"); if (v) M.gezeigt(v.id.slice(5)); };
})();
