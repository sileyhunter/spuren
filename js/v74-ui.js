/* Ironman Notebook V7.4 – Etappe 6, Oberfläche «Ampel passt das Training an» (ampel-plan-1.0, Rechenteil js/v74.js).
   - Stand je Tag: vergangene Tage aus dem gespeicherten Entscheid (ampel_anpassung, darüber die noch nicht eingespielten Eingaben auf diesem Gerät),
     heute live aus der Ampel (Morgenwerte und Check-in); kommende Tage ohne Entscheid. Ändert sich der Entscheid von heute, speichert die Seite
     ihn über «Direkt speichern» (Eingabe «ampel» → ampel_anpassung) – ohne Knopfdruck. «Trotzdem wie geplant» gilt je Tag.
   - Angewendet wird die Schicht beim Zeichnen (js/v64-ui.js, kontext): Heute, Kalender, Tagesblatt, Einheit-Seite, TL ≈, Form und Plan-Übersicht
     rechnen mit dem, was galt bzw. gilt; Mein Plan bleibt, wie er gespeichert ist.
   - Ab dem dritten Tag «vorsichtig» in Folge: Vorschlag «Woche anpassen?» (Rest der Woche als Erholungswoche) – ändert erst auf Knopfdruck.
   Die Seite schreibt nichts nach Garmin; die lockere Fassung auf der Uhr setzt das Morgen-Update (Entscheid A7, tools/garmin_senden.py ampel). */
(function () {
  "use strict";
  const M = (window.V74UI = window.V74UI || {});
  const UI = () => window.V5UI, V74 = () => window.V74, FK = () => window.FK, V6 = () => window.V6, V59 = () => window.V59, V64 = () => window.V64;
  // checkin-anpassung-1.0 (V9.8): V59().blatt / schliessen für das Blatt «Überprüfen»
  const V66 = () => window.V66, U66 = () => window.V66UI, P = () => window.V64UI, TR = () => window.TR;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let C = null;
  const bereit = () => { C = UI() && UI().C; return !!(C && V74() && FK() && V6()); };
  const heute = () => C.iso(C.today);
  const lsGet = (k) => { try { return localStorage.getItem((C && C.IS_DEMO ? "demo." : "") + k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { if (v == null) localStorage.removeItem((C && C.IS_DEMO ? "demo." : "") + k); else localStorage.setItem((C && C.IS_DEMO ? "demo." : "") + k, v); } catch (e) { /* privat */ } };
  const lokal = () => ((UI() && UI().Inbox && UI().Inbox.data) || {}).ampel || [];
  const daten = () => (C && Array.isArray(C.D.ampel_anpassung) ? C.D.ampel_anpassung : []);
  const neuZeichnen = () => { try { document.dispatchEvent(new CustomEvent("meinplan")); } catch (e) { console.error(e); } };
  const wt = (iso) => V74().wochentag(iso);
  const AMPEL_WORT = { bereit: "Bereit", normal: "Normal", vorsichtig: "Vorsicht", "nicht beurteilbar": "nicht beurteilbar" };

  /* ---------- Stand je Tag ---------- */
  let MEMO = null;
  /** Entscheid von heute aus der Ampel (Morgenwerte, Check-in); einmal je Datenstand gerechnet. */
  function live() {
    const d = heute(), bef = UI().befinden(), b = bef.find((x) => x.date === d) || null, day = (C.D.days || []).find((x) => x.date === d) || null;
    // V9.89.0 nach-krank-1.0: Krankheitszeichen im Check-in von gestern machen den Tag heute «vorsichtig» (V74.entscheid, gesternKrank)
    const vortag = new Date(Date.parse(d + "T12:00:00Z") - 864e5).toISOString().slice(0, 10), bv = bef.find((x) => x.date === vortag) || null;
    const ks = V74().krankSeit ? V74().krankSeit(bef, d) : null;                // V9.99.119 krank-folgetage-1.0: Fieber/Magen-Darm → Pause, bis ein Check-in beschwerdefrei ist, dann 2–3 Tage locker ohne Kraft
    const key = JSON.stringify([d, b, bv, ks, day, (C.D.activities || []).length, (C.D.days || []).length]);
    if (MEMO && MEMO.key === key) return MEMO.e;
    let r = null; try { r = FK().readiness(C.D.days, C.D.activities, bef, d); } catch (e) { console.error(e); }
    const e = V74().entscheid(r, { morgenwerte: V74().morgenwerte(C.D.days, d), datum: d, gesternKrank: !!(bv && Array.isArray(bv.krank) && bv.krank.length), krankSeit: ks });
    MEMO = { key, e };
    return e;
  }
  M.live = () => (bereit() ? live() : null);
  /** Gespeicherter Entscheid eines Tages (Daten, darüber das Gerät). */
  M.gespeichert = (d) => (bereit() ? V74().gespeichert(d, daten(), lokal()) : null);
  /** Stand für die Schicht: vergangene Tage gespeichert, heute live (mit «Trotzdem»), kommende Tage nichts. */
  M.stand = function (d) {
    if (!bereit()) return null;
    const h = heute();
    if (d > h) return null;
    const g = M.gespeichert(d);
    if (d < h) return V74().ausEintrag(g);
    const e = live(), w = V74().wirkung(e.status, g);                          // ampel-plan-1.3: «vorsichtig» erst nach «Akzeptieren»
    return Object.assign({}, e, { trotzdem: w.aus, offen: w.offen });
  };
  /** Woche mit der Ampel-Schicht (aus js/v64-ui.js). opt = { ctx, verf }. */
  M.anwenden = function (w, opt) {
    if (!bereit() || !w) return w;
    try { return V74().woche(w, M.stand, opt); } catch (e) { console.error(e); return w; }
  };

  /* ---------- Speichern (Eingabe «ampel», «Direkt speichern») ---------- */
  let SPEICHERT = false;
  async function sichern(x) {
    const I = UI().Inbox; if (!I || !I.data) return "Speicher auf diesem Gerät nicht verfügbar";
    if (!Array.isArray(I.data.ampel)) I.data.ampel = [];
    await I.upsert("ampel", x);
    try { if (U66() && U66().auftraegeAbgleichen && V64()) await U66().auftraegeAbgleichen(V64().montag(heute())); } catch (e) { console.error(e); }
    try { if (U66() && U66().alleTage) await U66().alleTage(); } catch (e) { console.error(e); }          // V9.6 garmin-auto-1.0 («Alle Tage», nur wenn eingeschaltet)
    return null;
  }
  /** Ändert sich der Entscheid von heute (Morgenwerte da, Check-in), wird er gespeichert – ohne Knopfdruck. «Trotzdem» bleibt. */
  let ABGEGLICHEN = null;
  M.pruefen = async function () {
    if (!bereit() || SPEICHERT) return;
    const d = heute(), e = live(), g = M.gespeichert(d);
    if (g ? g.status === e.status : e.status === "wie_geplant") {
      // einmal je Tag: offene Aufträge der Woche mit dem abgleichen, was gilt (z. B. Entscheid vom Morgen-Update mit nachgeholter Einheit,
      // ältere Aufträge ohne lockere Fassung) – nur geänderte werden neu gespeichert
      if (ABGEGLICHEN !== d && U66() && U66().auftraegeAbgleichen && V64()) {
        ABGEGLICHEN = d;
        try { await U66().auftraegeAbgleichen(V64().montag(d)); if (U66().alleTage) await U66().alleTage(); } catch (err) { console.error(err); }   // V9.6: «Alle Tage» beim Laden
      }
      return;
    }
    SPEICHERT = true;
    try { await sichern(V74().eintrag(e, { quelle: "seite", trotzdem: g && g.trotzdem, angenommen: g && g.angenommen })); neuZeichnen(); }
    catch (err) { console.error(err); } finally { SPEICHERT = false; }
  };
  /** «Trotzdem wie geplant» / «Ignorieren» (an = true) oder «Doch anpassen» / «Akzeptieren» (an = false) – nur für heute. ampel-plan-1.3: speichert dazu die Antwort. */
  M.trotzdem = async function (an) {
    if (!bereit()) return "Seite noch nicht bereit";
    const jetzt = new Date().toISOString(), f = await sichern(V74().eintrag(live(), { quelle: "seite", jetzt, trotzdem: { an: !!an, am: jetzt }, angenommen: { an: !an, am: jetzt } }));
    neuZeichnen();
    return f;
  };
  /** checkin-anpassung-1.0: was «Akzeptieren» heute ändern würde (Woche mit angewendetem Entscheid) → Ampel-Info des Tages oder null. */
  M.vorschau = function (ds) {
    if (!bereit() || !P() || !P().kontextFuer) return null;
    const K = P().kontextFuer(V64().montag(ds)); if (!K || !K.wPlan) return null;
    const st = (d) => { const x = M.stand(d); return d === ds && x ? Object.assign({}, x, { trotzdem: false, offen: false }) : x; };
    let w = null; try { w = V74().woche(K.wPlan, st, { ctx: K.ctxE || {}, verf: K.verf }); } catch (e) { console.error(e); return null; }
    const t = w && w.tage.find((x) => x.date === ds);
    return t ? Object.assign({ einheiten: t.einheiten }, t.ampel || {}) : null;
  };
  /** Blatt «Überprüfen» (wie Enduco): Grund, gestrichen / geändert, «Ignorieren» und «Akzeptieren». */
  M.ueberpruefen = function (ds) {
    if (!bereit() || !V59() || !V59().blatt) return;
    const A = M.vorschau(ds), W = V6(); if (!A) return;
    const weg = A.geaendert.filter((g) => !g.nach).concat(A.status === "krank" ? [] : []), neu = A.geaendert.filter((g) => g.nach);
    const zeile = (e, alt) => `<li><span class="${alt ? "aa-alt" : ""}">${W.sportIcon ? W.sportIcon(e.sport, 14) : ""} ${esc(e.titel)}</span><small>${esc(dauer(e.dauer))}</small></li>`;
    const ov = V59().blatt("aa-pruefen", `<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">${W.icon("funken", 18)} Überprüfen</h2></div>
      <p class="aa-text">${esc(textVon(A))}</p>
      ${weg.length ? `<h3 class="abschnitt">Gestrichen</h3><ul class="aa-pl">${weg.map((g) => zeile(g.von, true)).join("")}</ul>` : ""}
      ${neu.length ? `<h3 class="abschnitt">Geändert</h3><ul class="aa-pl">${neu.map((g) => `${zeile(g.von, true)}${zeile(g.nach, false)}`).join("")}</ul>` : ""}
      ${!weg.length && !neu.length ? `<p class="hint">Heute ändert sich nichts an den Einheiten.</p>` : ""}
      <div class="blatt-fuss"><button type="button" class="btn" data-aaw="nein">Ignorieren</button><button type="button" class="btn primary" data-aaw="ja">Akzeptieren ✓</button></div>
      <p class="warn-t" data-aafehler hidden></p>`);
    ov.querySelectorAll("[data-aaw]").forEach((b) => (b.onclick = async () => {
      b.disabled = true; const f = await M.trotzdem(b.dataset.aaw === "nein"); b.disabled = false;
      if (f) { const p = ov.querySelector("[data-aafehler]"); if (p) { p.textContent = f; p.hidden = false; } return; }
      V59().schliessen();
    }));
  };
  /** Ein Satz Grund (aus den Gründen der Ampel). */
  function textVon(A) {
    const g = (A.gruende || []).slice(0, 2).map((x) => String(x).replace(/[.\s]+$/, "") + ".").join(" ");
    return (g ? g + " " : "") + (A.status === "krank" ? "Heute ist Ruhetag." : "Darum heute lieber locker – die harten Abschnitte fallen weg.");
  }

  /* ---------- Anzeige ---------- */
  const skalen = () => (TR() && C ? TR().zonen(C.D.zonen).skalen : null);
  /** Stand auf der Uhr für eine heute gelockerte Einheit: «hart» (noch die harte Fassung), «locker» (lockere Fassung vom Morgen-Update) oder null. */
  function uhr(ds, e) {
    const G = (Array.isArray(C.D.plan_garmin) ? C.D.plan_garmin : []).find((g) => g && g.uid === e.uid && g.date === ds && !g.entfernt);
    if (!G) return null;
    if (G.ampel) return "locker";
    let st = null; try { const A = U66() && U66().auftrag ? U66().auftrag(ds) : null; st = V66().garminStand(e, ds, skalen(), C.D.plan_garmin, A && A.a, U66() && U66().swOpt ? U66().swOpt(ds) : null); } catch (err) { console.error(err); }
    return st === "geaendert" ? "hart" : null;
  }
  const dauer = (m) => V6().dauerText(Math.max(0, Math.round(m || 0)) * 60);
  /** Banner eines Tages mit Entscheid (Heute, Tagesblatt): Gründe, was sich änderte, Nachholen, Gesperrtes, Uhr, «Trotzdem wie geplant». */
  M.banner = function (ds, t) {
    if (!bereit() || !t) return "";
    const A = t.ampel, h = heute(), W = V6(), nach = (t.einheiten || []).filter((e) => e.ampel && e.ampel.nachgeholt && !e.ampel.von);
    let html = "";
    const V = A && A.status === "vorsichtig" && A.offen && ds === h ? M.vorschau(ds) : null;
    const zuTun = !!(V && ((V.geaendert || []).length || (V.weg || []).length));
    if (A && A.status === "vorsichtig" && A.offen && ds === h && !zuTun) {
      // nichts zu ändern: keine Frage und keine Zeile (die Ampel-Kachel zeigt den Stand; V9.9 heute-einfach-1.0)
    } else if (A && A.status === "vorsichtig" && A.offen && ds === h) {
      // checkin-anpassung-1.0 (V9.8, wie Enduco): Vorschlag mit Grund – «Ignorieren» oder «Überprüfen» (dort «Akzeptieren»); Mein Plan bleibt, bis du akzeptierst
      html += `<div class="card aa-banner aa-vorschlag" role="status"><div class="aa-kopf">${W.icon("funken", 16)}<b>Heute lieber locker?</b></div>
        <p class="aa-text">${esc(textVon(A))}</p>
        <div class="row aa-knoepfe"><button type="button" class="btn" data-aa="ignorieren">Ignorieren</button><button type="button" class="btn primary" data-aa="pruefen">Überprüfen ${W.icon("funken", 14)}</button></div>
        <p class="warn-t" data-aafehler hidden></p></div>`;
    } else if (A && A.status === "vorsichtig" && ds === h && !A.offen) {
      // ampel-still-1.0 (V9.71.0, Silas 6.12.: «der Text der Ampel soll verschwinden, Rückgängig brauche ich nicht – wenn ich mal entschieden habe, bleibt es so»):
      // ist heute entschieden (angepasst oder «wie geplant»), steht auf Heute keine Karte und kein «Rückgängig» / «Doch anpassen» mehr; die Gründe zeigt die Kachel «Erholung».
      // Die Frage «Heute lieber locker?» (oben) und der Ruhetag bei Krankheitszeichen bleiben.
    } else if (A && (A.status === "vorsichtig" || A.status === "krank")) {
      const knopf = ds === h ? `<div class="row aa-knoepfe"><button type="button" class="btn" data-aa="trotzdem" aria-pressed="${A.trotzdem}">${A.trotzdem ? "Doch anpassen" : A.status === "vorsichtig" ? "Rückgängig" : "Trotzdem wie geplant"}</button></div>` : "";
      const gr = A.gruende.length ? `<ul class="aa-gruende">${A.gruende.map((g) => `<li>${esc(g)}</li>`).join("")}</ul>` : "";
      if (A.trotzdem) {
        html += `<div class="card aa-banner aa-trotzdem" role="status"><div class="aa-kopf">${W.icon("ampel", 16)}<b>${ds === h ? "Heute" : "Dieser Tag"} wie geplant – deine Wahl</b></div>
          <p class="aa-text">Ampel: ${esc(AMPEL_WORT[A.ampel] || "Vorsicht")}. ${A.status === "krank" ? "Mit Krankheitszeichen nicht trainieren, bei Fieber pausieren." : "Harte Abschnitte nur, wenn es sich gut anfühlt."}</p>${gr}
          ${(t.einheiten || []).some((e) => ds === h && uhr(ds, e) === "locker") ? `<p class="hint">Auf der Uhr steht die lockere Fassung vom Morgen-Update; die geplante Fassung steht hier.</p>` : ""}${knopf}</div>`;
      } else {
        const liste = A.geaendert.map((g) => `<li>${g.nach ? `«${esc(g.von.titel)}» ${esc(dauer(g.von.dauer))} → <b>«${esc(g.nach.titel)}» ${esc(dauer(g.nach.dauer))}</b>` : `«${esc(g.von.titel)}» entfällt`}${g.grund && g.grund.length ? `<small>${esc(g.grund.join("; "))}</small>` : ""}</li>`).join("");
        const holen = A.nachholen.map((x) => `<p class="aa-text">Nachholen möglich: «${esc(x.titel)}» am ${esc(wt(x.nach))}${x.dauer ? ` (${esc(dauer(x.dauer))})` : ""} – nur wenn du den Vorschlag des Coaches annimmst (ampel-plan-1.2).</p>`).join("");
        const weg = A.weg.map((x) => `<p class="warn-t">«${esc(x.titel)}» entfällt: ${esc(x.grund)}.</p>`).join("");
        const gesp = A.gesperrt.length ? `<p class="hint">Gesperrt, bleibt wie geplant: ${A.gesperrt.map((x) => `«${esc(x)}»`).join(", ")} – ${A.status === "krank" ? "mit Krankheitszeichen besser nicht trainieren" : "nach Gefühl locker"}.</p>` : "";
        const hart = ds === h ? (t.einheiten || []).filter((e) => e.ampel && e.ampel.von && uhr(ds, e) === "hart") : [];
        const uhrT = hart.length ? `<p class="warn-t">Auf der Uhr steht noch die harte Fassung – ${hart.some((e) => e.sport === "lauf") ? "locker laufen" : hart.some((e) => e.sport === "rad") ? "locker fahren" : "locker schwimmen"} (Ziele hier).</p>`
          : ds === h && (t.einheiten || []).some((e) => e.ampel && e.ampel.von && uhr(ds, e) === "locker") ? `<p class="hint">Auf der Uhr steht die lockere Fassung (Morgen-Update).</p>` : "";
        html += `<div class="card aa-banner aa-${A.status}" role="status"><div class="aa-kopf">${W.icon("ampel", 16)}<b>${esc(V74().titel(A))}</b><small>Ampel: ${esc(AMPEL_WORT[A.ampel] || "Vorsicht")}</small></div>
          ${gr}${liste ? `<ul class="aa-liste">${liste}</ul>` : ""}${A.status === "krank" ? `<p class="aa-text">Bei Fieber oder allgemeinen Symptomen pausieren und ärztlich abklären.</p>` : ""}
          ${holen}${weg}${gesp}${uhrT}${knopf}</div>`;
      }
    } else if (ds === h) {
      const e = live();
      if (e.hinweis && e.status === "wie_geplant" && !e.morgenwerte && (t.einheiten || []).some((x) => V74().istHart(x))) html += `<p class="hint aa-hinweis">${W.icon("ampel", 14)} ${esc(e.hinweis)}</p>`;
    }
    for (const e of nach) html += `<div class="card aa-banner aa-nach" role="status"><div class="aa-kopf">${W.icon("ampel", 16)}<b>Nachgeholt vom ${esc(wt(e.ampel.nachgeholt.von))}</b></div>
      <p class="aa-text">«${esc(e.titel)}» ${esc(dauer(e.dauer))} statt «${esc(e.ampel.ersetzt.titel)}» ${esc(dauer(e.ampel.ersetzt.dauer))}${ds >= h ? " – ob sie stattfindet, entscheidet die Ampel an diesem Morgen" : ""}.</p></div>`;
    return html;
  };
  /** Kurzzeile für den Kalender (Woche): «Ampel: angepasst», «Ruhetag (Ampel)», «nachgeholt». */
  M.kurz = function (t) {
    if (!t) return "";
    const A = t.ampel, n = (t.einheiten || []).some((e) => e.ampel && e.ampel.nachgeholt && !e.ampel.von);
    const x = A && !A.trotzdem && (A.status === "vorsichtig" || A.status === "krank") ? (A.status === "krank" ? "Ampel: Krankheitszeichen" : A.geaendert.length ? "Ampel: angepasst" : "Ampel: Vorsicht") : A && A.trotzdem ? "Ampel: trotzdem wie geplant" : "";
    const parts = [x, n ? "nachgeholt" : ""].filter(Boolean);
    return parts.length ? `<p class="kw-ampel">${V6().icon("ampel", 12)} ${esc(parts.join(" · "))}</p>` : "";
  };
  /** Banner auf der Einheit-Seite: gelockert (mit ursprünglicher Einheit) oder nachgeholt. */
  M.einheitBanner = function (ds, e, t) {
    if (!bereit() || !e || !e.ampel) return "";
    const W = V6(), h = heute(), A = t && t.ampel;
    if (e.ampel.nachgeholt && !e.ampel.von) return `<div class="aa-banner aa-nach v73-aa" role="status"><div class="aa-kopf">${W.icon("ampel", 16)}<b>Nachgeholt vom ${esc(wt(e.ampel.nachgeholt.von))}</b></div>
      <p class="aa-text">Statt «${esc(e.ampel.ersetzt.titel)}» ${esc(dauer(e.ampel.ersetzt.dauer))}. Ob sie stattfindet, entscheidet die Ampel an diesem Morgen; ändern im Tagesblatt des ${esc(wt(e.ampel.nachgeholt.von))}s («Trotzdem wie geplant»).</p></div>`;
    const v = e.ampel.von, hart = ds === h && uhr(ds, e) === "hart";
    return `<div class="aa-banner aa-vorsichtig v73-aa" role="status"><div class="aa-kopf">${W.icon("ampel", 16)}<b>Angepasst wegen Ampel</b><small>${esc(AMPEL_WORT[A && A.ampel] || "Vorsicht")}</small></div>
      <p class="aa-text">Geplant war «${esc(v.titel)}» ${esc(dauer(v.dauer))}${e.ampel.grund && e.ampel.grund.length ? ` – ${esc(e.ampel.grund.join("; "))}` : ""}.</p>
      ${A && A.gruende && A.gruende.length ? `<ul class="aa-gruende">${A.gruende.map((g) => `<li>${esc(g)}</li>`).join("")}</ul>` : ""}
      ${hart ? `<p class="warn-t">Auf der Uhr steht noch die harte Fassung – locker ${e.sport === "lauf" ? "laufen" : e.sport === "rad" ? "fahren" : "schwimmen"}, mit den Zielen hier.</p>` : ""}
      ${ds === h ? `<div class="row aa-knoepfe"><button type="button" class="btn" data-aa="trotzdem" aria-pressed="false">Trotzdem wie geplant</button></div>` : ""}</div>`;
  };

  /* ---------- «Woche anpassen?» ab dem dritten Tag «vorsichtig» in Folge ---------- */
  /** erholung-auto-1.0: Rest der Woche einmal je Woche selbst als Erholungswoche rechnen. → "laeuft" | "fertig" | "fehler" (Zustand dieser Woche) */
  const AUTO_ERH = new Map();
  M.autoErholung = function (mo) {
    if (!U66() || !U66().aendern) return "fehler";
    if (!AUTO_ERH.has(mo)) {
      AUTO_ERH.set(mo, "laeuft");
      Promise.resolve(U66().aendern(mo, { art: "erholung" })).then((f) => { AUTO_ERH.set(mo, f ? "fehler" : "fertig"); if (f) console.error(f); neuZeichnen(); }, (e) => { console.error(e); AUTO_ERH.set(mo, "fehler"); neuZeichnen(); });
    }
    return AUTO_ERH.get(mo);
  };
  M.autoErholungZustand = (mo) => AUTO_ERH.get(mo) || null;
  /** Karte mit dem Vorschlag (nur heute, nicht in Erholungs-, Taper- oder Rennwochen, nicht nach «Nicht jetzt» in dieser Woche). */
  M.erholungKarte = function (ds, K) {
    if (!bereit() || ds !== heute() || !K || !K.w) return "";
    if (K.w.erholung_ab) return zurueckKarte(ds, K);                          // erholung-zurueck-1.0
    const mo = V64().montag(ds), n = V74().serie(M.stand, ds);
    if (n < V74().SERIE || K.w.erholung || K.w.taper || K.w.erholung_aus || (K.w.gross && K.gross && ds <= K.gross.bis) || K.w.tage.some((t) => t.rennen) || lsGet("sf.aa.nein") === mo) return "";
    // V9.76.0 erholung-auto-1.0 (Silas 6.12.2026: «ich brauche keine Mitteilung … ich vertraue dir»): ab dem dritten Tag «vorsichtig» oder krank in Folge rechnet die Seite den Rest
    // der Woche selbst als Erholungswoche; nur wenn das Speichern scheitert, bleibt die Karte mit dem Knopf stehen
    if (M.autoErholung(mo) !== "fehler") return "";
    const W = V6();
    return `<div class="card aa-banner aa-erh" role="status"><div class="aa-kopf">${W.icon("ampel", 16)}<b>Seit ${n} Tagen Vorsicht</b></div>
      <p class="aa-text">Rest der Woche wie eine Erholungswoche rechnen? Weniger Stunden, nur eine kurze Schlüsseleinheit, Laufen und Schwimmen locker; gesperrte Tage bleiben. Es ändert sich erst, wenn du tippst.</p>
      <div class="row aa-knoepfe"><button type="button" class="btn primary" data-aa="erholung">Woche anpassen</button><button type="button" class="btn" data-aa="nein">Nicht jetzt</button></div>
      <p class="warn-t" data-aafehler hidden></p></div>`;
  };
  /* ---------- erholung-zurueck-1.0 (V9.99.141): warum diese Woche weniger geplant ist, und der Weg zurück ---------- */
  function lage(K, ds) {
    const da = UI().befinden().some((b) => b && b.date === ds) || (C.D.days || []).some((x) => x && x.date === ds && (x.hrv != null || x.rhr != null));   // ohne Morgenwerte und ohne Check-in keine Empfehlung
    return V74().erholungLage({ heute: ds, ab: K.w.erholung_ab, serie: V74().serie(M.stand, ds), bekannt: da });
  }
  const seitWort = (ds, ab) => (ab === ds ? "heute" : wt(ab));
  /** Karte auf der Startseite: fragt, sobald die Werte wieder normal sind (bis «So lassen» in dieser Woche). Vorher keine Karte (Silas 6.12.2026: «ich brauche keine Mitteilung»);
   *  dass Erholungswoche ist, steht im Wochentitel und in der Wochenkarte des Kalenders (dort mit dem Knopf). */
  function zurueckKarte(ds, K) {
    const mo = V64().montag(ds), L = lage(K, ds); if (!L || !L.wieder || lsGet("sf.aa.erhlassen") === mo) return "";
    return `<div class="card aa-banner aa-erh" role="status"><div class="aa-kopf">${V6().icon("ampel", 16)}<b>Erholungswoche seit ${esc(seitWort(ds, L.seit))}</b></div>
      <p class="aa-text">Deine Ampel stand mehrere Tage auf «vorsichtig», darum plant die Seite diese Woche weniger Stunden. Deine Werte sind heute wieder normal. Soll sie den Rest der Woche wieder normal planen?</p>
      <div class="row aa-knoepfe"><button type="button" class="btn" data-aa="erhlassen">So lassen</button><button type="button" class="btn primary" data-aa="erhweg">Wieder normal planen</button></div>
      <p class="warn-t" data-aafehler hidden></p></div>`;
  }
  /** Zeile in der Wochenkarte des Kalenders, mit dem Weg zurück (nur solange noch Tage kommen). */
  M.erholungZeile = function (mo, K) {
    if (!bereit() || !K || !K.w || !(K.w.erholung_ab || K.w.erholungNach || K.w.ueberlast)) return "";
    const offen = V64().addDays(mo, 6) >= heute();
    // erholung-nachholen-1.0 (V9.99.146): derselbe Weg zurück für die nachgeholte Erholungswoche
    if (!K.w.erholung_ab) {
      // zu-viel-1.0: hast du die Woche schon selbst angepasst, bleibt sie, wie du sie wolltest – der Knopf bietet die leichtere Fassung an
      const min = K.w.tage.reduce((n, t) => n + t.einheiten.reduce((m, e) => m + (["rad", "lauf", "schwimm"].includes(e.sport) ? e.dauer || 0 : 0), 0), 0), alt = !!K.w.festgehalten && min > K.w.stunden * 60 * 1.2;
      const warum = K.w.erholungNach === "geplant" ? "weil die Woche davor trotz Erholung gross war" : "weil die Woche davor zu viel war";
      if (alt) return `<div class="kw-erh"><span>${K.w.ueberlast ? "Eine leichtere Woche" : "Eine Erholungswoche"} täte dir gut, ${warum}. Dein eigener Plan bleibt.</span>${offen ? `<button type="button" class="btn klein" data-kwerh="leichter" data-mo="${mo}">Leichter planen</button>` : ""}</div>`;
      return `<div class="kw-erh"><span>${K.w.ueberlast ? "Etwas leichter" : "Erholungswoche"}, ${warum}</span>${offen ? `<button type="button" class="btn klein" data-kwerh="nach" data-mo="${mo}">Trotzdem normal planen</button>` : ""}</div>`;
    }
    return `<div class="kw-erh"><span>Erholungswoche seit ${esc(seitWort(heute(), K.w.erholung_ab))}, wegen deiner Ampel</span>${offen ? `<button type="button" class="btn klein" data-kwerh="ampel" data-mo="${mo}">Wieder normal planen</button>` : ""}</div>`;
  };
  /** Knöpfe der Zeile (Kalender-Liste und Wochenauswertung). */
  M.erholungBinden = function (box) {
    for (const b of box ? box.querySelectorAll("[data-kwerh]") : []) b.onclick = async () => { b.disabled = true; const mo = b.dataset.mo, art = b.dataset.kwerh, f = art === "leichter" ? await M.leichterPlanen(mo) : await M.erholungBeenden(mo, art === "nach"); if (f) { b.disabled = false; b.textContent = f; } };
  };
  /** Der einzige Weg zurück (Karte und Kalender): Rest der Woche neu planen, danach die Ergebnisliste mit «Verwerfen». → Fehlertext oder null */
  M.leichterPlanen = (mo) => (bereit() && U66() && U66().planen ? U66().planen(mo, { aktionen: [{ art: "umplanen" }], zeigen: true }) : Promise.resolve("Seite noch nicht bereit"));      // zu-viel-1.0
  M.erholungBeenden = (mo, nach) => (bereit() && U66() && U66().planen ? U66().planen(mo, { aktionen: [Object.assign({ art: "erholung_weg" }, nach ? { nach: true } : null)], zeigen: true }) : Promise.resolve("Seite noch nicht bereit"));

  /* ---------- grosser-tag-1.0 (V9.99.143): nach einem sehr grossen Tag fragen, ob die nächsten Tage locker werden sollen ---------- */
  /** Der letzte sehr grosse Tag, dessen lockere Tage noch laufen (V66.grosserTag); weit = so viele Tage zurück auch dann, wenn sie schon vorbei sind (für den Coach in derselben Woche). */
  M.grossLage = function (ds, weit) {
    if (!bereit() || !window.V66 || !window.V66.grosserTag) return null;
    const FK = window.FK, A = (C.D.activities || []).filter((a) => a && (!FK || !FK.zaehlt || FK.zaehlt(a))), rennen = window.V64UI && window.V64UI.rennen ? window.V64UI.rennen() : [];
    for (let i = 0; i <= (weit || 0); i++) { const g = window.V66.grosserTag({ heute: V64().addDays(ds, -i), aktivitaeten: A, rennen }); if (g) return g; }
    return null;
  };
  /** Was «Locker planen» ändern würde: Einheiten der lockeren Tage ab morgen (bzw. heute) in höchstens zwei Wochen. */
  function grossAenderung(ds, G) {
    const out = [], mo = V64().montag(ds);
    for (const m of [mo, V64().addDays(mo, 7)]) {
      if (m > window.V66.grossEnde(G) && m !== mo) continue;
      const K = window.V64UI.kontextFuer(m), w = K && (K.wPlan || K.w); if (!w) continue;
      out.push(...window.V66.nachGross(w.tage, G, { phase: w.phase }).geaendert.filter((x) => x.date >= ds && x.date > G.tag));
    }
    return out;
  }
  const stdWort = (h) => { const m = Math.round((h * 60) / 5) * 5; return m % 60 ? `${Math.floor(m / 60)} h ${m % 60}` : `${m / 60} h`; };
  /** Karte auf der Startseite (nur heute, bis «Plan lassen»); beim Zeichnen ändert sich nichts. */
  M.grossKarte = function (ds, K) {
    if (!bereit() || ds !== heute() || !K || !K.w) return "";
    const G = M.grossLage(ds); if (!G || (K.gross && K.gross.tag === G.tag) || lsGet("sf.aa.gross") === G.tag) return "";
    if (window.V75UI && window.V75UI.statusJetzt && window.V75UI.statusJetzt().art !== "aktiv") return "";
    const L = grossAenderung(ds, G); if (!L.length) return "";
    const wann = G.tag === ds ? "heute" : G.tag === V64().addDays(ds, -1) ? "gestern" : "am " + wt(G.tag), max = Math.max(...window.V66.GROSS[G.stufe].tage);
    const zeile = (x) => `<li>${x.date === ds ? "Heute" : x.date === V64().addDays(ds, 1) ? "Morgen" : esc(wt(x.date))}: «${esc(x.titel)}» ${esc(dauer(x.dauer))} → ${x.neu ? (x.neu.titel === x.titel ? "" : `«${esc(x.neu.titel)}» `) + esc(dauer(x.neu.dauer)) : "frei"}</li>`;
    return `<div class="card aa-banner aa-gross" role="status"><div class="aa-kopf">${V6().icon("ampel", 16)}<b>${G.zwei ? `Zwei grosse Tage: zusammen ${esc(stdWort(G.h))}` : `Grosser Tag ${esc(wann)}: ${esc(stdWort(G.h))}`}</b></div>
      <p class="aa-text">Dein Körper braucht jetzt Erholung. Soll die Seite bis ${esc(wt(G.bis))} nur Lockeres planen, höchstens ${max} min am Tag, und nichts nachholen?${window.V66.GROSS[G.stufe].ohneHart ? ` Bis ${esc(wt(window.V66.grossEnde(G)))} plant sie dann auch nichts Hartes auf dem Rad und beim Laufen.` : ""}</p>
      <ul class="aa-liste">${L.slice(0, 4).map(zeile).join("")}${L.length > 4 ? `<li>und ${L.length - 4} weitere</li>` : ""}</ul>
      <div class="row aa-knoepfe"><button type="button" class="btn" data-aa="grosslassen">Plan lassen</button><button type="button" class="btn primary" data-aa="grossja">Locker planen</button></div>
      <p class="warn-t" data-aagf hidden></p></div>`;
  };
  /** Der einzige Weg: im Eintrag dieser Woche merken, Rest der Woche (und die Folgewoche) neu rechnen, danach die Ergebnisliste mit «Verwerfen». → Fehlertext oder null */
  M.grossPlanen = function () {
    const G = M.grossLage(heute()); if (!G || !U66() || !U66().planen) return Promise.resolve("Kein grosser Tag mehr offen");
    return U66().planen(V64().montag(heute()), { aktionen: [{ art: "gross", gross: { tag: G.tag, stufe: G.stufe } }], zeigen: true });
  };

  /** krank-voraus-1.0: Karte auf der Startseite – «Auch morgen pausieren?» bei Fieber oder Magen-Darm, «Wieder gesund?» bei Status «Krank» und beschwerdefreiem Check-in. Beim Zeichnen ändert sich nichts. */
  M.krankKarte = function (ds) {
    if (!bereit() || ds !== heute() || !V74().krankFrage || !window.V75UI || !window.V75UI.statusSetzen) return "";
    const status = window.V75UI.statusJetzt(), naechste = [], bef = UI().befinden(), nein = lsGet("sf.aa.krank");
    if (!V74().krankFrage({ heute: ds, status, befinden: bef, naechste: [{}], nein })) return "";          // zuerst die billige Prüfung, dann erst die Wochen
    if (status.art === "aktiv") for (let i = 1; i <= 3; i++) {                 // was in den nächsten drei Tagen steht (ohne die Ampel-Schicht, die kennt nur heute)
      const d = V64().addDays(ds, i), K = window.V64UI && window.V64UI.kontextFuer ? window.V64UI.kontextFuer(V64().montag(d)) : null, t = K && (K.wPlan || K.w) ? (K.wPlan || K.w).tage.find((x) => x.date === d) : null;
      if (t && !t.rennen) for (const e of t.einheiten || []) naechste.push({ date: d, titel: e.titel, dauer: e.dauer });
    }
    const F = V74().krankFrage({ heute: ds, status, befinden: bef, naechste, nein });
    if (!F) return "";
    const W = V6(), morgen = V64().addDays(ds, 1), karte = (titel, text, liste, nein, ja, art) => `<div class="card aa-banner aa-krankfrage" role="status"><div class="aa-kopf">${W.icon(art === "krank" ? "warm" : "haken", 16)}<b>${titel}</b></div>
      ${liste}<p class="aa-text">${text}</p>
      <div class="row aa-knoepfe"><button type="button" class="btn" data-aa="krankwarten">${nein}</button><button type="button" class="btn primary" data-aa="krankja" data-aast="${art}">${ja}</button></div>
      <p class="warn-t" data-aakf hidden></p></div>`;
    if (F.art === "gesund") return karte("Wieder gesund?", "Dein Check-in ist ohne Krankheitszeichen. Mit «Wieder aktiv» rechnet die Seite deine Wochen neu und beginnt locker.", "", "Noch nicht", "Wieder aktiv", "aktiv");
    const L = F.liste.slice(0, 4).map((x) => `<li>${x.date === morgen ? "Morgen" : esc(wt(x.date))}: «${esc(x.titel)}» ${esc(dauer(x.dauer))}</li>`).join("") + (F.liste.length > 4 ? `<li>und ${F.liste.length - 4} weitere</li>` : "");
    return karte("Auch die nächsten Tage pausieren?", "Mit «Krank melden» plant die Seite kein Training, bis du wieder gesund bist. Sonst entscheidet jeden Tag dein Check-in.", `<ul class="aa-liste">${L}</ul>`, "Nur heute", "Krank melden", "krank");
  };
  /** Knöpfe im Banner und in der Karte binden. nachher() zeichnet die Ansicht neu (optional). */
  M.binden = function (box, nachher) {
    if (!box) return;
    const fehler = (f) => { const p = box.querySelector("[data-aafehler]"); if (p) { p.textContent = f || ""; p.hidden = !f; } };
    box.querySelectorAll('[data-aa="trotzdem"]').forEach((b) => (b.onclick = async () => {
      b.disabled = true; const f = await M.trotzdem(b.getAttribute("aria-pressed") !== "true"); b.disabled = false; if (f) fehler(f); if (nachher) nachher();
    }));
    box.querySelectorAll('[data-aa="ignorieren"]').forEach((b) => (b.onclick = async () => {
      b.disabled = true; const f = await M.trotzdem(true); b.disabled = false; if (f) fehler(f); if (nachher) nachher();
    }));
    box.querySelectorAll('[data-aa="pruefen"]').forEach((b) => (b.onclick = () => M.ueberpruefen(heute())));
    box.querySelectorAll('[data-aa="krankwarten"]').forEach((b) => (b.onclick = () => { lsSet("sf.aa.krank", heute()); neuZeichnen(); if (nachher) nachher(); }));
    box.querySelectorAll('[data-aa="krankja"]').forEach((b) => (b.onclick = async () => {
      b.disabled = true; const f = await window.V75UI.statusSetzen(b.dataset.aast); b.disabled = false;
      if (f !== null && V59() && V59().schliessen) V59().schliessen();            // Rückfrage «Gesperrte Einheiten» abgebrochen oder Speichern gescheitert: Blatt zu, die Karte bleibt
      if (typeof f === "string") { const p = box.querySelector("[data-aakf]"); if (p) { p.textContent = f; p.hidden = false; } return; }
      if (f === null) { neuZeichnen(); if (nachher) nachher(); }
    }));
    box.querySelectorAll('[data-aa="grosslassen"]').forEach((b) => (b.onclick = () => { const G = M.grossLage(heute()); if (G) lsSet("sf.aa.gross", G.tag); neuZeichnen(); if (nachher) nachher(); }));
    box.querySelectorAll('[data-aa="grossja"]').forEach((b) => (b.onclick = async () => { b.disabled = true; const f = await M.grossPlanen(); b.disabled = false; const p = box.querySelector("[data-aagf]"); if (f && p) { p.textContent = f; p.hidden = false; } else if (nachher) nachher(); }));
    box.querySelectorAll('[data-aa="erhlassen"]').forEach((b) => (b.onclick = () => { lsSet("sf.aa.erhlassen", V64().montag(heute())); neuZeichnen(); if (nachher) nachher(); }));
    box.querySelectorAll('[data-aa="erhweg"]').forEach((b) => (b.onclick = async () => { b.disabled = true; const f = await M.erholungBeenden(V64().montag(heute())); b.disabled = false; if (f) fehler(f); else if (nachher) nachher(); }));
    box.querySelectorAll('[data-aa="nein"]').forEach((b) => (b.onclick = () => { lsSet("sf.aa.nein", V64().montag(heute())); neuZeichnen(); if (nachher) nachher(); }));
    box.querySelectorAll('[data-aa="erholung"]').forEach((b) => (b.onclick = async () => {
      if (!U66() || !U66().aendern) return;
      b.disabled = true; const f = await U66().aendern(V64().montag(heute()), { art: "erholung" }); b.disabled = false;
      if (f) fehler(f); else if (nachher) nachher();
    }));
  };
})();
