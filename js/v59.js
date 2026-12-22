/* Ironman Notebook – V5.9 Oberflächen: Morgen-Check-in (befinden-2.0 seit V6.3), Gefühl gegen Morgenwerte, Einstellungen («Direkt speichern»
 * mit GitHub-Schlüssel, ausgeblendete Karten), Laktat bestätigen (B1, 3c). Rechenlogik in js/v59-logik.js, Senden in js/eingang.js.
 * Grundsätze: fehlend bleibt fehlend; nichts wird geschätzt; Eingaben bleiben verschlüsselt (Gerät, eingang/, data.enc.json). */
(function () {
  "use strict";
  const V = (window.V59 = window.V59 || {});
  const $ = (id) => document.getElementById(id);
  const UI = () => window.V5UI, L = () => window.V59L, EG = () => window.EG;
  const isNum = (x) => typeof x === "number" && isFinite(x);
  let C = null;
  const esc = (s) => (C ? C.esc(s) : String(s ?? ""));
  const heuteISO = () => C.iso(C.today);
  const lsKey = (k) => (C && C.IS_DEMO ? "demo." : "") + k;
  const lsGet = (k) => { try { return localStorage.getItem(lsKey(k)); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { if (v == null) localStorage.removeItem(lsKey(k)); else localStorage.setItem(lsKey(k), v); } catch (e) {} };

  /* ======================= Profilbild (V9.90.1, profilbild-1.0) =======================
   * Silas am 7.12.2026: «kannst du freischalten, dass ich ein Profilbild wählen kann». Der Kreis im Profilblatt war nur ein Symbol. Jetzt: antippen → Foto aus der Fotomediathek oder Kamera
   * → mitten quadratisch zugeschnitten, auf 256 px verkleinert, als JPEG (ohne EXIF, ohne Ort) nur auf diesem Gerät gespeichert (localStorage «sf.profilbild»). Es gelangt nie ins Repository,
   * nie in die Demo-Daten und nie in eine Sicherung. Das Bild ersetzt auch das Symbol oben rechts. */
  const PB_KEY = "sf.profilbild", PB_PX = 256;
  /* V9.99.23 profil-kopf-1.0 (Silas am 11.12.2026: «Mitglied seit: Eröffnungsdatum der Webseite eingeben; mach es wie bei enduco»): der Kopf im Bereich Profil zeigt wie bei enduco Kreis, Name und
   * «Mitglied seit». Der Name steht nicht im Code, du gibst ihn im Profil ein; er bleibt wie das Foto nur auf diesem Gerät (localStorage «sf.profilname»). Ohne Foto zeigt der Kreis die Initiale.
   * «Mitglied seit» ist der Tag, an dem die Seite eröffnet wurde (Repository erstellt am 30.10.2026). */
  const PN_KEY = "sf.profilname", PN_MAX = 40, MITGLIED_SEIT = "2026-10-30";
  V.MITGLIED_SEIT = MITGLIED_SEIT;     // V9.99.80 heute-woche-1.0: Anfang des Plans für «Du bist in Woche X von Y» (js/heute-woche.js)
  const MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
  const datumLang = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ""); return m ? `${+m[3]}. ${MONATE[+m[2] - 1]} ${m[1]}` : ""; };
  const profilname = () => { const n = lsGet(PN_KEY); return n && typeof n === "string" ? n : ""; };
  const kreisHTML = (px) => { const b = lsGet(PB_KEY); if (b && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(b)) return profilbildHTML(px); const n = profilname(); return n ? `<span class="es-ini" aria-hidden="true">${esc(Array.from(n)[0].toLocaleUpperCase("de-CH"))}</span>` : profilbildHTML(px); };
  V.profilnameSetzen = function (t) { const n = String(t == null ? "" : t).replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, PN_MAX); lsSet(PN_KEY, n || null); try { V.profilbildAnwenden(); } catch (e) { /* noch nicht bereit */ } return n; };
  V.profilnameFormular = function (el) {
    if (!el || el.querySelector(".pf-name-form")) return;
    const reihe = el.querySelector(".es-av-k"); if (!reihe) return;
    reihe.insertAdjacentHTML("afterend", `<form class="pf-name-form" novalidate><input id="pf-name-in" type="text" maxlength="${PN_MAX}" autocomplete="off" autocapitalize="words" placeholder="Dein Name" aria-label="Dein Name" value="${esc(profilname())}"><button class="btn" type="submit" data-pn="ok">Speichern</button><button class="btn" type="button" data-pn="abbr">Abbrechen</button></form>`);
    const f = el.querySelector(".pf-name-form"), inp = f.querySelector("input");
    f.onsubmit = (ev) => { ev.preventDefault(); V.profilnameSetzen(inp.value); V.profilSeite(); if (V._ovArt === "profil") V.profilBlatt(); };
    f.querySelector('[data-pn="abbr"]').onclick = () => f.remove();
    inp.focus();
  };
  const profilbildHTML = (px) => { const b = lsGet(PB_KEY); return b && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(b) ? `<img src="${b}" alt="" width="${PB_PX}" height="${PB_PX}">` : ico("person", px || 34); };
  /** Datei → quadratisches JPEG (data-URL). Dreht nach EXIF, schneidet mittig zu. Wirft bei Nicht-Bildern. */
  V.profilbildVerkleinern = async function (datei) {
    if (!datei || !/^image\//.test(datei.type || "")) throw new Error("Das ist kein Bild.");
    let bmp;
    if (typeof createImageBitmap === "function") { try { bmp = await createImageBitmap(datei, { imageOrientation: "from-image" }); } catch (e) { bmp = null; } }
    if (!bmp) {
      bmp = await new Promise((ok, nein) => { const u = URL.createObjectURL(datei), im = new Image(); im.onload = () => { URL.revokeObjectURL(u); ok(im); }; im.onerror = () => { URL.revokeObjectURL(u); nein(new Error("Das Bild lässt sich nicht lesen (HEIC? Als JPEG oder PNG versuchen).")); }; im.src = u; });
    }
    const w = bmp.width || bmp.naturalWidth, h = bmp.height || bmp.naturalHeight, k = Math.min(w, h);
    if (!(k > 0)) throw new Error("Das Bild ist leer.");
    const cv = document.createElement("canvas"); cv.width = cv.height = PB_PX;
    const g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, PB_PX, PB_PX);
    g.imageSmoothingQuality = "high"; g.drawImage(bmp, (w - k) / 2, (h - k) / 2, k, k, 0, 0, PB_PX, PB_PX);
    if (bmp.close) bmp.close();
    return cv.toDataURL("image/jpeg", 0.85);
  };
  /** Symbol im Kreis der Leiste (Profil): Foto, sonst der Anfangsbuchstabe des Namens (V9.99.80 leiste-profil-1.0, Auftrag Chat 5), sonst das Personensymbol; dazu ein kleiner Punkt am Kreis für den
   *  Status (Aktiv grün, Krank und Verletzt gelb, Pause violett). Der Name steht nur auf diesem Gerät (localStorage), nie im Code. */
  V.profilbildAnwenden = function () {
    const b = document.getElementById("nav-profil-kreis"); if (!b) return;
    if (!b.dataset.sym) b.dataset.sym = b.innerHTML;
    const x = lsGet(PB_KEY), ok = x && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(x), n = profilname();
    let art = "aktiv"; try { const u = window.V75UI; if (u && u.statusJetzt) art = (u.statusJetzt() || {}).art || "aktiv"; } catch (e) { art = "aktiv"; }
    b.classList.toggle("mit-foto", !!ok); b.classList.toggle("mit-ini", !ok && !!n);
    b.innerHTML = (ok ? `<img class="kopf-foto" src="${x}" alt="" width="26" height="26">` : n ? `<span class="nav-ini" aria-hidden="true">${esc(Array.from(n)[0].toUpperCase())}</span>` : b.dataset.sym)
      + `<i class="nav-punkt" data-status="${esc(art)}" aria-hidden="true"></i>`;
    const k = document.getElementById("nav-profil"); if (k) k.setAttribute("aria-description", `Status: ${window.V75UI && window.V75UI.statusText ? window.V75UI.statusText(art) : "Aktiv"}`);   // der Name des Knopfs bleibt «Profil» (Roboter und Vorlesen suchen ihn so)
  };
  document.addEventListener("sf-status", () => { try { V.profilbildAnwenden(); } catch (e) { /* Leiste bleibt, wie sie ist */ } });
  V.profilbildBinden = function (ov) {
    const inp = ov.querySelector("#es-av-in"), msg = ov.querySelector("#es-av-msg"), kreis = ov.querySelector("#es-av"); if (!inp) return;
    const sagen = (t, fehler) => { if (msg) { msg.textContent = t; msg.classList.toggle("down", !!fehler); } };
    const knopf = ov.querySelector('[data-pb="wahl"]'); if (knopf) knopf.onclick = () => inp.click();
    const weg = ov.querySelector('[data-pb="weg"]');
    if (weg) weg.onclick = () => { lsSet(PB_KEY, null); V.profilbildAnwenden(); if (kreis) kreis.innerHTML = kreisHTML(34); weg.remove(); if (knopf) knopf.textContent = "Foto wählen"; sagen("Foto entfernt."); };
    inp.onchange = async () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      try {
        sagen("Foto wird verkleinert …");
        const url = await V.profilbildVerkleinern(f);
        try { localStorage.setItem(lsKey(PB_KEY), url); } catch (e) { throw new Error("Auf diesem Gerät ist kein Platz zum Speichern (Seitendaten im Browser voll)."); }
        V.profilbildAnwenden(); if (kreis) kreis.innerHTML = kreisHTML(34);
        if (knopf) knopf.textContent = "Foto ändern";
        if (!ov.querySelector('[data-pb="weg"]') && knopf) { const w2 = document.createElement("button"); w2.className = "btn"; w2.type = "button"; w2.dataset.pb = "weg"; w2.textContent = "Entfernen"; knopf.after(w2); V.profilbildBinden(ov); }
        sagen("Profilbild gespeichert (nur auf diesem Gerät).");
      } catch (e) { sagen(e && e.message ? e.message : "Das Foto liess sich nicht übernehmen.", true); }
      inp.value = "";
    };
  };

  V.init = function (ctx) {
    C = ctx;
    beobachten();
    V.profilbildAnwenden();
    window.addEventListener("hashchange", () => { try { V.profilbildAnwenden(); } catch (e) { /* Leiste bleibt */ } });   // Status kann sich nach dem Laden der Daten ändern
    if (EG()) EG().beiStatus(() => { if ($("checkin")) V.checkin(); if (!$("v59-ov").hidden && V._ovArt === "einst") V.einstellungen(V._ezAb || undefined, V._ezListe); });
    window.addEventListener("keydown", (e) => { const ex = document.getElementById("ex"); if (e.key === "Escape" && !$("v59-ov").hidden && !(ex && !ex.hidden)) V.schliessen(); });
  };

  /* ======================= Morgen-Check-in (befinden-2.0, seit V8.1 befinden-2.1 mit Motivation und Schmerzen) =======================
   * V6.0.1: Begrüssungskarte auf «Heute» (ein Satz zur Lage, «Check-in überspringen» – bis V9.99.120 «Heute nicht» – und «Check-in»). V6.3 (Etappe 3): Blatt mit vier Fragen
   * (Schlaf, Energie, Beine, Kopf) und sieben Stufen als Farbskala (1 = sehr gut … 4 = durchschnittlich … 7 = sehr schlecht, Türkis → Pink).
   * Gespeichert wird mit «Speichern» (als «befinden», verschlüsselt); ältere Einträge mit fünf Stufen bleiben, wie sie sind. */
  const CI = { wahl: {}, krank: false, krankListe: [], notiz: "", schmerz: null, schmerzOrte: [], geladen: null };
  const befHeute = () => (UI() ? UI().befinden().find((b) => b.date === heuteISO()) : null) || null;
  /** Steht der Eintrag schon in den Daten, ist er gesendet oder wartet er? */
  function syncText(b) {
    if (!b._lokal) return `<span class="ci-s ok">in den Daten</span>`;
    const I = UI().Inbox, E = EG();
    if (C.IS_DEMO) return `<span class="ci-s">Demo: nur auf diesem Gerät</span>`;
    if (!E || !E.aktiv() || !E.hatSchluessel()) return `<span class="ci-s">nur auf diesem Gerät – <button class="lnk" data-ci="einst">Direkt speichern einrichten</button></span>`;
    const offen = E.offen(I.data, (I.data.eg || {}).gesendet).normal.keys["befinden|" + b.date];
    const st = E.status();
    if (!offen) return `<span class="ci-s ok">gesendet ✓</span>`;
    return `<span class="ci-s${st.zustand === "fehler" ? " down" : ""}">${st.zustand === "sendet" ? "wird gesendet …" : st.zustand === "fehler" ? esc(st.text) : "wartet, geht von selbst raus"}</span>`;
  }
  const wort = (f, v) => L().wort(f, v);
  const gross1 = (t) => String(t).charAt(0).toUpperCase() + String(t).slice(1);
  const FRAGE_ICON = { schlaf: "schlaf", muskel: "beine", muede: "energie", stress: "kopf", motivation: "funken" };
  const ico = (k, w) => (window.V6 ? window.V6.icon(k, w) : "");
  /** Ein Satz zur Lage: geplante Einheit(en) und Bereitschaft (nur aus vorhandenen Werten). */
  function lageSatz() {
    // V7 heute-7.0: geplant = Mein Plan (eigene Einheiten), nicht mehr der Garmin-Kalender (Enduco)
    const r = UI() && UI().lastReadiness, X = window.V7UI ? window.V7UI.meinTag(heuteISO()) : null;
    if (X && X.t.rennen) return esc(`Heute ist Renntag: «${X.t.rennen.name}».`);
    // V9.1 zusammen-1.0: gezählt werden nur die noch nicht erledigten Einheiten («Heute ist alles erledigt» am Abend)
    const A = (C.D.activities || []).filter((a) => a && a.date === heuteISO());
    let plan = X ? X.t.einheiten : [], erl = 0, frei = A;
    if (window.V91 && X) {
      const Z = window.V91.zuordnen(plan, A, { sportVon: window.V6 ? window.V6.sportVon : null });
      plan = Z.offen; erl = Z.zu.size; frei = Z.frei || [];
    }
    // V9.9 heute-einfach-1.0: eine Antwort «Was mache ich heute?» (Einheit · Dauer); absolvierte Aktivitäten ohne Plan zählen als erledigt;
    // die Ampel steht in ihrer Kachel und im Vorschlag – hier nur, was die Sicherheit betrifft (Krankheitszeichen, deutliche Schmerzen).
    const sv = (a) => (window.V6 && window.V6.sportVon ? window.V6.sportVon(a) : a.sport);
    const bef = befHeute(), ind = r && r.indikatoren;
    const ant = window.V91 ? window.V91.heuteAntwort({
      offen: plan.map((e) => ({ titel: e.titel, sport: e.sport, dauer: e.dauer })), erledigt: erl,
      frei: frei.map((a) => ({ sport: sv(a), min: window.V91.minuten(a) })), wort: (s) => SPORT_WORT[s] || "Training",
      ampel: r && { status: r.status, empfehlung: r.empfehlung, krank: !!(bef && bef.krank), schmerz: !!(ind && ind.schmerz && ind.schmerz.status === "deutlich") },
    }) : { text: "", hinweis: "" };
    return esc(ant.text) + (ant.hinweis ? `<span class="gr-hinweis"> ${esc(ant.hinweis)}</span>` : "");
  }
  V.checkin = function () {
    const box = $("checkin"); if (!box || !C || !L()) return;
    const day = heuteISO(), b = befHeute(), F = L().FRAGEN;
    if (CI.geladen !== day) Object.assign(CI, { wahl: {}, krank: false, krankListe: [], notiz: "", schmerz: null, schmerzOrte: [], geladen: day });
    const h = new Date().getHours(), gruss = window.V6 ? window.V6.gruss(h) : "Guten Morgen";
    const karte = $("checkin-card"); if (karte) karte.classList.toggle("ci-fertig", !!b);
    let unten;
    // V9.9 heute-einfach-1.0: nach dem Check-in eine Zeile (die Werte stehen im Blatt «Ändern»); nur Schmerzen und Krankheitszeichen bleiben sichtbar
    if (b) unten = `<div class="ci-done ci-kurz" role="status"><span class="ci-ok" aria-hidden="true">✓</span><div><b>Check-in erledigt</b>${b.schmerz ? ` · <b class="${b.schmerz.stufe === "deutlich" ? "down" : "warn-t"}">Schmerzen ${esc(b.schmerz.stufe)}${b.schmerz.ort && b.schmerz.ort.length ? ": " + esc(b.schmerz.ort.join(", ")) : ""}</b>` : ""}${b.krank ? ` · <b class="down">${esc(b.krank.join(", "))}</b>` : ""}
        <div class="ci-meta">${syncText(b)}</div></div><button class="btn klein" type="button" data-ci="blatt">Ändern</button></div>`;
    else if (lsGet("sf.ci.aus") === day) unten = `<p class="gr-zeile">Check-in heute übersprungen.</p><div class="gr-knoepfe"><button class="btn" type="button" data-ci="neu">Doch eintragen</button></div>`;
    else unten = `<div class="gr-knoepfe"><button class="btn" type="button" data-ci="aus" aria-label="Check-in überspringen">Überspringen</button><button class="btn primary" type="button" data-ci="blatt">${ico("check", 18)} Check-in</button></div>`;
    box.innerHTML = `<div class="gruss"><h2>${esc(gruss)}</h2><p class="gr-lage">${lageSatz()}</p>${unten}${wartenHinweis()}</div>`;
    bindKarte(box);
    if (window.V59_CI_AUF) { window.V59_CI_AUF = false; if (!b) V.checkinBlatt(); }
  };
  /** V8.1: Eingaben, die nur auf diesem Gerät liegen (ohne «Direkt speichern»), sehen Morgen- und Nacht-Update nicht – einmal deutlich sagen. */
  function wartenHinweis() {
    const E = EG(), I = UI() && UI().Inbox;
    if (!E || !I || C.IS_DEMO || !E.aktiv() || E.hatSchluessel()) return "";
    let n = 0; try { n = E.offen(I.data, (I.data.eg || {}).gesendet).n; } catch (e) { n = 0; }
    if (!n) return "";
    return `<p class="warn-t ci-warten" role="status">${n === 1 ? "Eine Eingabe liegt" : n + " Eingaben liegen"} nur auf diesem Gerät (Check-ins, Mein Plan, Verfügbarkeit, Aufträge an Garmin).
      Die Updates am Morgen und in der Nacht sehen sie erst mit «Direkt speichern». <button class="lnk" type="button" data-ci="einst">Einrichten</button></p>`;
  }
  function bindKarte(box) {
    box.querySelectorAll("[data-ci]").forEach((btn) => (btn.onclick = () => {
      const a = btn.dataset.ci;
      if (a === "blatt") V.checkinBlatt();
      if (a === "aus") { lsSet("sf.ci.aus", heuteISO()); V.checkin(); V.heuteOben(); }
      if (a === "neu") { lsSet("sf.ci.aus", null); V.checkinBlatt(); }
      if (a === "einst") V.einstellungen("direkt");
    }));
  }
  async function speichern() {
    const alt = befHeute();
    const b = L().checkinEintrag(heuteISO(), CI.wahl, { krank: CI.krank ? (CI.krankListe.length ? CI.krankListe : true) : null, notiz: CI.notiz, nachtdienst: alt && alt.nachtdienst,
      schmerz: CI.schmerz ? { stufe: CI.schmerz, ort: CI.schmerzOrte } : null });
    if (!b) return false;
    await UI().Inbox.upsert("befinden", b, (x) => x.date);
    try { UI().heute(); } catch (e) { console.error(e); }
    V.gefuehlKarte();
    return true;
  }
    /** Check-in als Blatt (befinden-2.1, V9.99.2 checkin-regler-1.0 nach enduco): Seite 1 fünf Regler (Schlaf, Energie, Beine, Kopf, Motivation) mit Farbverlauf, Ausgangsstellung
   *  «durchschnittlich», «Weiter»; Seite 2 Schmerzen, krank oder verletzt, Notiz und «Speichern». Gespeichert wird wie bisher (befinden-2.1, Stufen 1–7). */
  V.checkinBlatt = function (seite) {
    if (!C || !L()) return;
    const day = heuteISO(), b = befHeute(), F = L().FRAGEN, N = L().SKALA, MITTE = Math.ceil(N / 2);
    if (CI.geladen !== day) CI.geladen = day;
    if (seite === undefined) CI.vonEintrag = false;                    // von aussen geöffnet: ein vorhandener Eintrag gilt neu; «Weiter» und «Zurück» behalten, was gewählt ist
    if (b && !CI.vonEintrag) { CI.vonEintrag = true; Object.assign(CI, { wahl: L().skalaVon(b) === N ? { schlaf: b.schlaf, muskel: b.muskel, muede: b.muede, stress: b.stress, motivation: b.motivation } : {},   // alte 5er-Einträge nicht umdeuten
      krank: !!(b.krank && b.krank.length), krankListe: (b.krank || []).filter((k) => L().KRANK.includes(k)), notiz: b.notiz || "",
      schmerz: b.schmerz ? b.schmerz.stufe : null, schmerzOrte: b.schmerz && Array.isArray(b.schmerz.ort) ? b.schmerz.ort.slice() : [] }); }
    for (const f of F) if (!Number.isInteger(CI.wahl[f.k]) || CI.wahl[f.k] < 1 || CI.wahl[f.k] > N) CI.wahl[f.k] = MITTE;      // Ausgangsstellung wie bei enduco: durchschnittlich
    if (seite === 2) { checkinSeite2(b); return; }
    const regler = (f) => {
      const v = CI.wahl[f.k], ic = FRAGE_ICON[f.k] || "check", text = f.text || f.label;
      return `<div class="ci-r-frage" data-f="${f.k}"><h3 class="abschnitt">${ico(ic, 15)}${esc(f.label)}</h3><p class="ci-text" id="ci-l-${f.k}">${esc(text)}</p>
        <b class="ci-wert" aria-live="polite">${esc(wort(f, v))}</b>
        <div class="ci-reg" style="--ci:var(--c7-${v});--p:${(v - 1) / (N - 1)}"><span class="ci-pt" aria-hidden="true">${"<i></i>".repeat(N)}</span>
          <input type="range" class="ci-range" min="1" max="${N}" step="1" value="${v}" data-q="${f.k}" aria-labelledby="ci-l-${f.k}" aria-valuetext="${esc(wort(f, v))}"><span class="ci-dau" aria-hidden="true"></span></div>
        <div class="ci-enden" aria-hidden="true"><span>${esc(f.lo)}</span><span>${esc(f.hi)}</span></div></div>`;
    };
    const html = `<div class="blatt-titel">${ico("check", 34)}<h2 id="v59-ov-h" tabindex="-1">Check-in</h2></div>
      ${F.map(regler).join("")}
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück ohne zu speichern">${ico("zurueck", 22)}</button>
        <button type="button" class="btn primary gross" data-ci="weiter">Weiter ${ico("weiter", 18)}</button></div>`;
    const ov = oeffne("checkin", html);
    bindRegler(ov);
  };
  /* ---------- V9.99.5 checkin-uebersicht-1.0 (Silas 9.12.2026: «du kannst fortfahren»; nach enduco): die Kachel «Check-in» öffnet eine Übersicht – Summe und Verlauf der
   *  letzten 14 Tage, darunter jeder Wert als n/7 mit «Normal» oder «Erhöht»; ein Wert antippen zeigt sein Blatt mit Verlauf und Erklärung; unten «Bearbeiten» (oder «Check-in»).
   *  «Normal»/«Erhöht» sind eigene Wörter (V59L.CI_ERHOEHT), nur gezeigt, nicht in die Ampel eingerechnet. */
  const MONAT = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
  const CI_UEBER = {
    schlaf: "Wie erholsam die letzte Nacht war – so, wie du sie empfunden hast, unabhängig vom Schlafwert der Uhr. Ein hoher Wert heisst: eher unruhig.",
    muede: "Wie viel Energie du heute hast. Ein hoher Wert heisst: wenig Energie. Sie schwankt mit Schlaf, Stress und der Belastung der letzten Tage.",
    muskel: "Wie frisch oder schwer sich die Beine anfühlen, auch mit Muskelkater. Ein hoher Wert heisst: schwere Beine.",
    stress: "Wie ruhig oder gestresst dein Kopf ist – Arbeit, Alltag, Anspannung. Ein hoher Wert heisst: gestresst.",
    motivation: "Wie viel Lust du aufs Training hast. Ein hoher Wert heisst: wenig Lust. Tiefe Motivation allein ist ein schwaches Zeichen; zusammen mit anderen erhöhten Werten ist sie ein Grund, vorsichtiger zu planen.",
  };
  const PLOT_H = 90;                                                  // V9.99.66 checkin-enduco-1.0: 90 statt 104 px (enduco-Bild 006: Karte 199 px hoch)
  const PLOT_ZEILEN = [[0, 9], [13, 43], [47, 77], [81, PLOT_H]];     // vier Bänder von oben nach unten: stark erhöht (dünn), erhöht, normal, sehr gut (dünn)
  /** Höhe eines Punktes im grossen Verlauf: dünne Bänder mittig, die beiden breiten stufenlos (5 px Rand). */
  function plotY(m) {
    const bd = L().checkinBand(m), [a, z] = PLOT_ZEILEN[bd];
    if (bd === 0 || bd === 3) return (a + z) / 2;
    const t = Math.min(1, Math.max(0, (m - (bd === 1 ? 4.5 : 2.5)) / 2));
    return z - 5 - (z - a - 10) * t;
  }
  /** V9.99.125 checkin-skala-1.0: höher ist schlechter – steht in Übersicht, Kopf, Einzelwerten und Wertblatt. */
  const CI_HOEHER = "Höher = schlechter";
  const ciChip = (kl) => (kl ? `<span class="cu-chip ${kl}"><i aria-hidden="true">${kl === "normal" ? "✓" : "!"}</i>${kl === "normal" ? "Normal" : "Erhöht"}</span>` : "");
  const kurzDatum = (iso) => `${+String(iso).slice(8, 10)}.${+String(iso).slice(5, 7)}.`;       // «8.12.» (dateCH liefert «8.12.2026», abgeschnitten wurde «8.12.2»)
  const ciWann = (t) => (t.date === heuteISO() ? "heute" : "vom " + kurzDatum(t.date));
  /** Verlauf der letzten Tage: Bänder, Punkte (Ring grün = normal, gelb = erhöht), dünne Linie über aufeinanderfolgende Tage, darunter die Tage. pkt(t) → { m, kl, text } oder null. */
  function ciVerlauf(tage, pkt, titel) {
    const n = tage.length, P = tage.map((t) => pkt(t)), lin = [];
    let lauf = [];
    P.forEach((p, i) => { if (p) lauf.push(`${i + 0.5},${plotY(p.m).toFixed(1)}`); else { if (lauf.length > 1) lin.push(lauf); lauf = []; } });
    if (lauf.length > 1) lin.push(lauf);
    const mit = P.filter(Boolean), letzt = mit.length ? mit[mit.length - 1] : null;
    const aria = `${titel}, letzte ${n} Tage: ${mit.length} Tage mit Eintrag${letzt ? ", zuletzt " + letzt.text : ""}`;
    const ax = tage.map((t, i) => `<span>${+t.date.slice(8)}${i === 0 || t.date.slice(8) === "01" ? `<small>${MONAT[+t.date.slice(5, 7) - 1]}</small>` : ""}</span>`).join("");
    return `<div class="cu-plot" role="img" aria-label="${esc(aria)}">${PLOT_ZEILEN.map(([a, z]) => `<i class="cu-band" style="top:${a}px;height:${z - a}px"></i>`).join("")}
      <svg class="cu-lin" viewBox="0 0 ${n} ${PLOT_H}" preserveAspectRatio="none" aria-hidden="true">${lin.map((l) => `<polyline points="${l.join(" ")}"/>`).join("")}</svg>
      ${P.map((p, i) => (p ? `<i class="cu-d ${p.kl}" style="left:${(((i + 0.5) / n) * 100).toFixed(2)}%;top:${plotY(p.m).toFixed(1)}px"></i>` : "")).join("")}</div>
      <div class="cu-ax" style="--n:${n}" aria-hidden="true">${ax}</div>`;
  }
  /** Kleiner Verlauf in der Karte eines Werts (30 px hoch, Höhe stufenlos nach Wert 1–7). */
  function ciMini(tage, k) {
    const n = tage.length;
    return `<span class="cu-mini" aria-hidden="true">${tage.map((t, i) => { const v = t.werte ? t.werte[k] : null; return v == null ? "" : `<i class="cu-d ${L().checkinKlasse(v)}" style="left:${(((i + 0.5) / n) * 100).toFixed(2)}%;top:${(24 - ((v - 1) / 6) * 18).toFixed(1)}px"></i>`; }).join("")}</span>`;
  }
  V.checkinUebersicht = function () {
    if (!C || !L()) return;
    const F = L().FRAGEN, tage = L().checkinTage(UI().befinden(), heuteISO()), la = L().checkinLetzter(tage), b = befHeute();
    const kopf = la ? `<b class="cu-gross">${la.summe.summe}/${la.summe.max}</b><div class="cu-zeile">${ciChip(la.summe.klasse)}<span class="cu-wann">${esc(ciWann(la))} · ${CI_HOEHER}</span></div>`
      : `<b class="cu-gross">Keine Daten</b><div class="cu-zeile"><span class="cu-wann">noch kein Check-in in den letzten ${tage.length} Tagen</span></div>`;
    const werte = F.map((f) => {
      const t = [...tage].reverse().find((x) => x.werte && x.werte[f.k] != null), v = t ? t.werte[f.k] : null;
      return `<button type="button" class="cu-wk" data-ciw="${f.k}" aria-label="${esc(f.label)}: ${v == null ? "keine Daten" : `${v} von 7, ${L().checkinKlasse(v) === "normal" ? "normal" : "erhöht"}, höher ist schlechter`} – Verlauf öffnen">
        <span class="cu-wk-kopf abschnitt">${ico(FRAGE_ICON[f.k] || "check", 15)}${esc(f.label)}</span><span class="cu-wk-pf" aria-hidden="true">${ico("weiter", 16)}</span>
        <b class="cu-wk-n">${v == null ? "Keine Daten" : v + "/7"}</b>${v == null ? `<span class="cu-wann">keine Daten</span>` : ciChip(L().checkinKlasse(v))}${ciMini(tage, f.k)}</button>`;
    }).join("");
    const html = `<div class="blatt-titel">${ico("check", 34)}<h2 id="v59-ov-h" tabindex="-1">Check-in</h2></div>
      <p class="cu-intro">Der Check-in hält fest, wie du dich fühlst, und stellt es neben deine Messwerte. Er fliesst in die Ampel und in den Vorschlag für heute ein. Dein Gefühl zählt – du kennst deinen Körper am besten.</p>
      <div class="cu-karte">${kopf}${ciVerlauf(tage, (t) => (t.summe ? { m: t.summe.mittel, kl: t.summe.klasse, text: `${t.summe.summe} von ${t.summe.max}, ${t.summe.klasse === "normal" ? "normal" : "erhöht"}` } : null), "Summe aller Werte")}</div>
      <p class="abschnitt cu-ueb">Individuelle Werte <span class="cu-skala-k">· ${CI_HOEHER}</span></p>
      <div class="cu-liste">${werte}</div>
      <p class="ek-quelle">«Normal» und «erhöht» sind eigene Wörter: erhöht ab ${L().CI_ERHOEHT} von 7, bei der Summe ab dem Durchschnitt 4,5. Sie zeigen den Verlauf; die Ampel rechnet mit ihren eigenen Schwellen. Kein medizinisches Mass. Einträge auf der älteren 5er-Skala fehlen hier.</p>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${ico("zurueck", 22)}</button>
        <button type="button" class="btn primary gross" data-ci="blatt">${b ? "Bearbeiten" : "Check-in"} ${ico(b ? "regler" : "check", 18)}</button></div>`;
    const ov = oeffne("checkin-ueb", html);
    ov.querySelectorAll("[data-ciw]").forEach((x) => (x.onclick = () => V.checkinWert(x.dataset.ciw)));
    const bt = ov.querySelector('[data-ci="blatt"]'); if (bt) bt.onclick = () => V.checkinBlatt();
  };
  /** Blatt eines einzelnen Werts: n/7, Normal/Erhöht, Wort, Verlauf der 14 Tage und «Über …». */
  V.checkinWert = function (k) {
    if (!C || !L()) return;
    const f = L().FRAGEN.find((x) => x.k === k); if (!f) { V.checkinUebersicht(); return; }
    const tage = L().checkinTage(UI().befinden(), heuteISO()), t = [...tage].reverse().find((x) => x.werte && x.werte[k] != null), v = t ? t.werte[k] : null;
    const html = `<div class="blatt-titel">${ico(FRAGE_ICON[k] || "check", 34)}<h2 id="v59-ov-h" tabindex="-1">${esc(f.label)}</h2></div>
      <div class="cu-karte">${v == null ? `<b class="cu-gross">Keine Daten</b>` : `<b class="cu-gross">${v}/7</b><div class="cu-zeile">${ciChip(L().checkinKlasse(v))}<span class="cu-wann">${esc(ciWann(t))} · ${esc(wort(f, v))}</span></div><span class="cu-skala">${CI_HOEHER}: 1 = ${esc(f.lo)}, 7 = ${esc(f.hi)}</span>`}
        ${ciVerlauf(tage, (x) => { const w = x.werte ? x.werte[k] : null; return w == null ? null : { m: w, kl: L().checkinKlasse(w), text: `${w} von 7, ${L().checkinKlasse(w) === "normal" ? "normal" : "erhöht"}` }; }, f.label)}</div>
      <div class="cu-karte cu-ueber"><h3 class="abschnitt">Über ${esc(f.label)}</h3><p>${esc(CI_UEBER[k] || "")}</p>
        <p class="ek-quelle">Skala 1 bis 7 (${esc(f.lo)} … ${esc(f.hi)}); erhöht ab ${L().CI_ERHOEHT} von 7 – eigene Einteilung, kein medizinisches Mass.</p></div>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-ci="uebersicht" aria-label="Zurück zur Übersicht">${ico("zurueck", 22)}</button></div>`;
    const ov = oeffne("checkin-wert", html);
    const zu = ov.querySelector('[data-ci="uebersicht"]'); if (zu) zu.onclick = () => V.checkinUebersicht();
  };
  function bindRegler(ov) {
    const F = L().FRAGEN;
    ov.querySelectorAll(".ci-range").forEach((r) => (r.oninput = () => {
      const q = r.dataset.q, v = +r.value, f = F.find((x) => x.k === q); if (!f) return;
      CI.wahl[q] = v;
      const blk = r.closest(".ci-r-frage");
      const reg = blk.querySelector(".ci-reg");
      reg.style.setProperty("--ci", `var(--c7-${v})`);
      reg.style.setProperty("--p", String((v - 1) / (L().SKALA - 1)));     // der sichtbare Griff (.ci-dau) gleitet in CSS zur neuen Stufe
      blk.querySelector(".ci-wert").textContent = wort(f, v);
      r.setAttribute("aria-valuetext", wort(f, v));
    }));
    const w = ov.querySelector('[data-ci="weiter"]'); if (w) w.onclick = () => V.checkinBlatt(2);
  }
  function checkinSeite2(b) {
    const html = `<div class="blatt-titel">${ico("check", 34)}<h2 id="v59-ov-h" tabindex="-1">Check-in</h2><p class="sub">Noch kurz: Schmerzen, Krankheit, Notiz – alles freiwillig.</p></div>
      <div class="ci-frage ci-schmerz"><h3 class="abschnitt">${ico("beine", 15)}Schmerzen</h3><p class="ci-text" id="ci-l-schmerz">Schmerzt etwas – mehr als Muskelkater?</p>
        <div class="chips" role="radiogroup" aria-labelledby="ci-l-schmerz">${[["", "keine"], ["leicht", "leicht"], ["deutlich", "deutlich"]].map(([v, t]) => `<button type="button" class="chip" role="radio" aria-checked="${(CI.schmerz || "") === v}" data-sz="${v}">${t}</button>`).join("")}</div>
        <div class="chips ci-so" role="group" aria-label="Wo? (mehrere möglich)" ${CI.schmerz ? "" : "hidden"}>${L().SCHMERZ_ORTE.map((o) => `<button type="button" class="chip" aria-pressed="${CI.schmerzOrte.includes(o)}" data-so="${esc(o)}">${esc(o)}</button>`).join("")}</div></div>
      <div class="ci-x"><label class="ci-k"><input type="checkbox" data-ci="krank" ${CI.krank ? "checked" : ""}> krank oder verletzt</label></div>
      <div class="chips ci-kl" role="group" aria-label="Was genau? (optional)" ${CI.krank ? "" : "hidden"}>${L().KRANK.map((k) => `<button type="button" class="chip" aria-pressed="${CI.krankListe.includes(k)}" data-kr="${esc(k)}">${esc(k)}</button>`).join("")}</div>
      <input class="ci-n" type="text" maxlength="280" placeholder="Notiz (optional), z. B. schlecht geschlafen" aria-label="Notiz zum Befinden" value="${esc(CI.notiz)}">
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-ci="zurueck" aria-label="Zurück zu den Reglern">${ico("zurueck", 22)}</button>
        <button type="button" class="btn primary gross" data-ci="speichern">Speichern</button></div>`;
    bindBlatt(oeffne("checkin", html));
  }
  function bindBlatt(ov) {
    const save = ov.querySelector('[data-ci="speichern"]');
    const zu = ov.querySelector('[data-ci="zurueck"]'); if (zu) zu.onclick = () => V.checkinBlatt(1);
    const kr = ov.querySelector('[data-ci="krank"]'), kl = ov.querySelector(".ci-kl");
    if (kr) kr.onchange = () => { CI.krank = kr.checked; if (!CI.krank) { CI.krankListe = []; kl.querySelectorAll("[data-kr]").forEach((x) => x.setAttribute("aria-pressed", "false")); } kl.hidden = !CI.krank; };
    ov.querySelectorAll("[data-kr]").forEach((btn) => (btn.onclick = () => {
      const k = btn.dataset.kr; CI.krankListe = CI.krankListe.includes(k) ? CI.krankListe.filter((x) => x !== k) : CI.krankListe.concat(k);
      btn.setAttribute("aria-pressed", String(CI.krankListe.includes(k)));
    }));
    const so = ov.querySelector(".ci-so");
    ov.querySelectorAll("[data-sz]").forEach((btn) => (btn.onclick = () => {
      CI.schmerz = btn.dataset.sz || null;
      ov.querySelectorAll("[data-sz]").forEach((x) => x.setAttribute("aria-checked", String(x === btn)));
      if (so) so.hidden = !CI.schmerz;
      if (!CI.schmerz) { CI.schmerzOrte = []; if (so) so.querySelectorAll("[data-so]").forEach((x) => x.setAttribute("aria-pressed", "false")); }
    }));
    ov.querySelectorAll("[data-so]").forEach((btn) => (btn.onclick = () => {
      const o = btn.dataset.so; CI.schmerzOrte = CI.schmerzOrte.includes(o) ? CI.schmerzOrte.filter((x) => x !== o) : CI.schmerzOrte.concat(o);
      btn.setAttribute("aria-pressed", String(CI.schmerzOrte.includes(o)));
    }));
    const n = ov.querySelector(".ci-n");
    if (n) n.oninput = () => { CI.notiz = n.value.trim(); };
    save.onclick = async () => {
      save.disabled = true; save.textContent = "Speichert …";
      try { await speichern(); CI.vonEintrag = false; lsSet("sf.ci.aus", null); V.schliessen(); V.checkin(); V.heuteOben(); }
      catch (e) { console.error(e); save.disabled = false; save.textContent = "Speichern"; }
    };
  }
  /** Gefühl gegen Morgenwerte (ab 20 Morgen mit Check-in; ersetzt die RPE-Kalibrierung der Einheiten). */
  V.gefuehlKarte = function () {
    const box = $("gefuehl"); if (!box || !C || !L()) return;
    const K = L().gefuehlKalibrierung(UI().befinden(), C.D.days, C.D.activities);
    if (K.n < K.noetig) {
      box.innerHTML = `<p class="ci-kal"><b>${K.n}</b> von ${K.noetig} Morgen mit Check-in. Ab ${K.noetig} zeigt diese Karte, welcher Wert – HRV, Ruhepuls, Schlaf oder Trainingslast – bei dir am besten zu deinem Gefühl passt.</p>
        <p class="hint">Rangkorrelation (Spearman) aus deinen eigenen Morgen; keine Prozente, keine Ursache. Regel ${esc(K.v)}.</p>`;
      return;
    }
    const best = K.werte.find((w) => w.k === K.bester);
    box.innerHTML = `<p class="ci-kal">${best ? `Am besten passt bei dir: <b>${esc(best.label)}</b> (ρ = ${best.rho.toFixed(2)}, n = ${best.n}).` : "Bisher passt kein Wert brauchbar zu deinem Gefühl (|ρ| unter 0.3)."}</p>
      <div class="tablewrap"><table class="t" data-liste><tr><th class="l">Wert</th><th>ρ</th><th>n</th><th class="l">Einordnung</th></tr>${K.werte.map((w) => `<tr><td class="l">${esc(w.label)}</td><td>${w.rho == null ? "–" : w.rho.toFixed(2)}</td><td>${w.n}</td><td class="l">${w.rho == null ? "zu wenige Paare" : !w.brauchbar ? "kein brauchbarer Zusammenhang" : w.erwartet ? "passt, in der erwarteten Richtung" : "passt, aber umgekehrt als erwartet"}</td></tr>`).join("")}</table></div>
      <p class="hint">Gefühl = Mittel aus Beine, Energie und Kopf. HRV und Ruhepuls gegen deine eigenen 60 Tage davor, Schlaf = Garmin-Schlafwert der Nacht, Last = Trainingslast am Vortag (alle Sportarten). |ρ| ab 0.3 = brauchbar. Nur Zusammenhang, keine Ursache. Regel ${esc(K.v)}.</p>`;
  };

  /* ======================= Heute oben (V6.0.1): Kacheln, Heutiges Training, Wochenleiste – in js/v6-heute.js =======================
   * Ersetzt «Heute geplant» und «Bereitschaft in einem Satz» (morgen-1.0): dieselben Daten, jetzt als Kacheln, Karten und Blätter. */
  const SPORT_WORT = { rad: "Rad", lauf: "Laufen", schwimm: "Schwimmen", wandern: "Wandern", ski: "Ski", andere: "Training", kraft: "Kraft" };
  V.heuteOben = function () {
    if (!C || !L()) return;
    if (window.V6H) { try { window.V6H.zeichnen(); } catch (e) { console.error(e); } }
  };

  /* ======================= Bedienung (bedienung-1.0): Info-Knopf und Tabellen als Liste ======================= */
  const ERKL = '.card-head .sub:not([id]), .card > .sub:not([id]), .card > h2 + .sub:not([id]), .card p.hint, .card div.hint, .card .td-dq';
  const BLEIBT = '[role="status"], [aria-live], .warn-t, .down, .verdict, .keep, .ci, .ci *, .ci-done, .ci-done *, .hp-leer, .syncbar, .syncbar *, .info-knopf';
  const WARN_IN = '[role="status"], [aria-live], .warn-t, .down, .verdict, .keep';
  const ERGEBNIS = 'canvas, svg.bib-svg, table, ul, ol, dl, .kv, .verdict, .rg, .dev-num, .ci, .ci-done, .race, .cal, .rd-status, .td-tiles, .td-verdict, input, textarea, .bk-satz, .hp-wo, .hp-leer, img, .dev-tile';
  const LISTEN_IN = ["#v56-plan", "#v56-saison", "#v56-ermuedung"];
  V.erklImmer = () => lsGet("sf.erkl.immer") === "1";
  function infoKarte(card) {
    if (card.closest("#view-karte") || card.hidden) return;
    if (V.erklImmer()) { card.querySelectorAll(".erkl").forEach((e) => e.classList.remove("erkl")); card.classList.remove("hat-info"); card.querySelector(":scope > .info-knopf")?.remove(); return; }
    // V6.4.4 (Audit D7): ein Erklärtext, der eine Warnung oder einen Status enthält, bleibt sichtbar
    const kand = [...card.querySelectorAll(ERKL)].filter((e) => !e.matches(BLEIBT) && !e.closest(BLEIBT.replace(/, \.[a-z-]+ \*/g, "")) && !e.querySelector(WARN_IN) && e.textContent.trim());
    const ergebnis = [...card.querySelectorAll(ERGEBNIS)].some((e) => !kand.some((k) => k.contains(e)) && !(e.tagName === "TABLE" && ![...e.rows].some((r) => [...r.cells].some((c) => c.tagName === "TD"))));   // leere Tabelle ist kein Ergebnis
    card.querySelectorAll(".erkl").forEach((e) => { if (!kand.includes(e) || !ergebnis) e.classList.remove("erkl"); });
    if (!ergebnis || !kand.length) { card.classList.remove("hat-info"); card.querySelector(":scope > .info-knopf")?.remove(); return; }
    kand.forEach((e) => e.classList.add("erkl"));
    card.classList.add("hat-info");
    let b = card.querySelector(":scope > .info-knopf");
    if (!b) {
      b = document.createElement("button"); b.type = "button"; b.className = "info-knopf"; b.textContent = "i";
      b.setAttribute("aria-label", "Erklärung, Regel und Quelle zeigen"); b.setAttribute("aria-expanded", "false");
      b.onclick = () => { const auf = card.classList.toggle("info-auf"); b.setAttribute("aria-expanded", String(auf)); };
      card.insertBefore(b, card.firstChild);
    }
  }
  function alsListe(t) {
    t.classList.add("als-liste");
    const rows = [...t.rows]; if (!rows.length) return;
    const kopf = rows.find((r) => r.cells.length && [...r.cells].every((c) => c.tagName === "TH"));
    if (!kopf) return;
    kopf.classList.add("kopf");
    const lab = []; for (const c of kopf.cells) for (let k = 0; k < (c.colSpan || 1); k++) lab.push(c.textContent.trim());
    for (const r of rows) { if (r === kopf) continue; let j = 0; for (const c of r.cells) { const l = lab[j]; if (l && j > 0 && !c.hasAttribute("data-l")) c.setAttribute("data-l", l); j += c.colSpan || 1; } }
  }
  const schmal = () => typeof matchMedia === "function" && matchMedia("(max-width: 640px)").matches;
  V.ansicht = function (name) {
    const sec = document.getElementById("view-" + name); if (!sec || name === "karte") return;
    sec.querySelectorAll("table.t[data-liste]").forEach(alsListe);
    sec.querySelectorAll("table.t.als-liste").forEach(alsListe);   // V7.1: neu gezeichnete Tabelle (innerHTML) behält die Klasse – Spaltennamen je Zelle wieder setzen
    for (const sel of LISTEN_IN) sec.querySelectorAll(sel + " table.t").forEach(alsListe);
    if (schmal()) sec.querySelectorAll(".tablewrap > table.t:not(.als-liste):not([data-keine-liste])").forEach((t) => { const w = t.parentElement; if (w.offsetParent && w.scrollWidth > w.clientWidth + 8) alsListe(t); });   // jede zu breite Tabelle: Liste statt Wischen
    sec.querySelectorAll(".card").forEach(infoKarte);
  };
  let beobachter = null, geplant = 0;
  function beobachten() {
    if (beobachter || typeof MutationObserver === "undefined") return;
    const main = document.querySelector("main"); if (!main) return;
    beobachter = new MutationObserver(() => { if (geplant) return; geplant = requestAnimationFrame(() => { geplant = 0; const v = document.querySelector("section.view:not([hidden])"); if (v) V.ansicht(v.id.slice(5)); }); });
    beobachter.observe(main, { childList: true, subtree: true });
  }

  /* ======================= Overlay (Einstellungen, Bestätigen) ======================= */
  // V6.4.4 (Audit D22): offene Blätter sind modal – alles daneben ist «inert» (kein Fokus, kein Antippen), nach dem Schliessen
  // kehrt der Fokus zum auslösenden Knopf zurück. Mehrere Blätter übereinander: nur das oberste ist bedienbar.
  const MODAL = [];
  function modalSetzen() {
    // V9.26.1 (blatt-stapel-1.0): das zuletzt geöffnete Blatt liegt oben. Vorher hatten #v59-ov und der Explorer beide z-index 70, der Explorer steht später im Dokument und deckte
    // «Laktat bestätigen» zu – das Blatt war da, aber unsichtbar, und der Explorer darunter war gesperrt (am iPhone «reagiert nicht»).
    MODAL.forEach((m, i) => { if (m.ov.classList && m.ov.classList.contains("v5-overlay")) m.ov.style.zIndex = String(70 + i); });
    const top = MODAL.length ? MODAL[MODAL.length - 1].ov : null;
    for (const el of document.body.children) {
      if (el.tagName === "SCRIPT" || el.tagName === "STYLE") continue;
      const soll = !!top && el !== top && !el.contains(top);
      if (soll && !el.hasAttribute("data-m-inert")) { el.setAttribute("data-m-inert", el.inert ? "war" : ""); el.inert = true; }
      else if (!soll && el.hasAttribute("data-m-inert")) { el.inert = el.getAttribute("data-m-inert") === "war"; el.removeAttribute("data-m-inert"); }
    }
  }
  V.modalAuf = function (ov) { if (!ov || MODAL.some((m) => m.ov === ov)) return; MODAL.push({ ov, vorher: document.activeElement }); modalSetzen(); };
  V.modalZu = function (ov) {
    const i = MODAL.findIndex((m) => m.ov === ov); if (i < 0) return;
    const m = MODAL.splice(i, 1)[0]; if (m.ov.style) m.ov.style.zIndex = ""; modalSetzen();
    if (m.vorher && m.vorher !== document.body && document.contains(m.vorher) && typeof m.vorher.focus === "function") { try { m.vorher.focus({ preventScroll: true }); } catch (e) {} }
  };
  /** texte-kurz-1.0 (V9.70.0): lange Erklärabsätze (p.hint ab 110 Zeichen) in Blättern liegen hinter dem «i» (gleiche Form wie im Planer, `details.rp-i`);
   *  Meldezeilen (mit id, role, aria-live oder data-…), Warnungen, Absätze mit Knöpfen/Links und kurze Hinweise bleiben sichtbar. Läuft beim Öffnen und bei jeder Änderung des Blatts. */
  const KURZ_AB = 110;
  V.kurz = function (root) {
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll("p.hint").forEach((p) => {
      // nur reine Erklärabsätze: genau class="hint", keine weiteren Merkmale (Meldezeilen tragen id, role, aria-live oder data-…), keine Knöpfe/Links darin
      if (p.closest("details") || p.hidden || p.className.trim() !== "hint" || p.attributes.length !== 1 || p.querySelector("a, button, input, select, textarea") || p.textContent.trim().length < KURZ_AB) return;
      const d = document.createElement("details"), sm = document.createElement("summary");
      d.className = "rp-i"; d.dataset.auto = "1"; sm.textContent = "i"; sm.setAttribute("aria-label", "Erklärung"); sm.title = "Erklärung";
      p.replaceWith(d); d.append(sm, p);
    });
  };
  /** V9.99.57 blatt-griff-1.0 (enduco: «Ziehen am Griff schliesst das Blatt»): Wer im obersten Streifen des Blatts (Griff und Titelrand) nach unten zieht, schiebt das Blatt mit;
   *  ab 90 Pixel (oder kurz und schnell ab 30) schliesst es, sonst federt es zurück. Nur bei ganz oben stehendem Inhalt; nach oben ziehen und Scrollen im Inhalt bleiben wie bisher.
   *  Finger: Touch-Ereignisse (waagrecht/senkrecht entscheidet die erste Bewegung, preventDefault nur beim Ziehen nach unten), Maus: Zeigerereignisse. */
  const GRIFF = { zone: 36, weit: 90, kurz: 30, zeit: 250 };
  V.griff = function (ov) {
    const box = ov && ov.querySelector && ov.querySelector(".te-box"); if (!box) return;
    let y0 = null, dy = 0, t0 = 0, aktiv = false;
    const imStreifen = (y) => { const r = box.getBoundingClientRect(); return y - r.top <= GRIFF.zone && box.scrollTop <= 0; };
    const los = (y, t) => { if (!imStreifen(y)) return false; y0 = y; dy = 0; t0 = t; aktiv = false; return true; };
    const bewegt = (y) => { if (y0 == null) return false; const d = y - y0; if (!aktiv) { if (d < -4) { y0 = null; return false; } if (d < 6) return false; aktiv = true; } dy = Math.max(0, d); box.style.transition = "none"; box.style.transform = `translateY(${dy}px)`; return true; };
    const fertig = (t) => {
      if (y0 == null) return; const war = aktiv; y0 = null; aktiv = false;
      if (!war) return;
      if (dy >= GRIFF.weit || (dy >= GRIFF.kurz && t - t0 < GRIFF.zeit)) { V.schliessen(); return; }
      box.style.transition = "transform .18s ease-out"; box.style.transform = "";
    };
    box.addEventListener("touchstart", (e) => { if (e.touches.length === 1) los(e.touches[0].clientY, e.timeStamp); else y0 = null; }, { passive: true });
    box.addEventListener("touchmove", (e) => { if (e.touches.length === 1 && bewegt(e.touches[0].clientY) && e.cancelable) e.preventDefault(); }, { passive: false });
    box.addEventListener("touchend", (e) => fertig(e.timeStamp), { passive: true });
    box.addEventListener("touchcancel", () => { if (aktiv) { box.style.transition = "transform .18s ease-out"; box.style.transform = ""; } y0 = null; aktiv = false; }, { passive: true });
    let maus = false;
    box.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse" || e.button !== 0 || !los(e.clientY, e.timeStamp)) return; maus = true; try { box.setPointerCapture(e.pointerId); } catch (x) { /* ohne Capture geht es auch */ } });
    box.addEventListener("pointermove", (e) => { if (maus) bewegt(e.clientY); });
    ["pointerup", "pointercancel"].forEach((n) => box.addEventListener(n, (e) => { if (maus) { maus = false; fertig(e.timeStamp); } }));
  };
  let kurzBeobachter = null;
  function oeffne(art, html) {
    const ov = $("v59-ov"); V._ovArt = art; ov.dataset.art = String(art || "");   // V9.3: Aussehen je Blatt (z. B. Tagesblatt)
    ov.innerHTML = `<div class="te-box" role="dialog" aria-modal="true" aria-labelledby="v59-ov-h">${html}</div>`;
    V.kurz(ov);
    if (typeof MutationObserver === "function" && !kurzBeobachter) { kurzBeobachter = new MutationObserver(() => V.kurz(ov)); kurzBeobachter.observe(ov, { childList: true, subtree: true }); }
    ov.hidden = false; document.body.classList.add("noscroll"); V.modalAuf(ov);
    ov.querySelectorAll("[data-x]").forEach((b) => (b.onclick = V.schliessen));
    ov.onclick = (e) => { if (e.target === ov) V.schliessen(); };
    const h = $("v59-ov-h"); if (h) h.focus();
    V.griff(ov);
    return ov;
  }
  V.blatt = oeffne;                  // V6.0.1: Blätter für Check-in, Einheit, Optionen, Bereitschaft (js/v6-heute.js)
  // V9.2 umplanen-1.0: einmal nach dem nächsten Schliessen (z. B. die Frage «Darf an einem Tag mehr trainiert werden?» beim Verlassen des Tagesblatts)
  const NACH_ZU = new Map();
  V.nachSchliessen = function (key, fn) { if (typeof fn === "function") NACH_ZU.set(String(key), fn); };
  /** V9.99.128 meldung-oben-1.0 (Silas 22.12.2026, wie enduco): kurze Meldung als Pille oben am Bildschirm, über Blättern und der Einheit-Seite. o = { fehler, ms }. Antippen schliesst sie. */
  V.meldung = function (text, o) {
    o = o || {};
    let el = document.getElementById("meldung-oben");
    if (!text) { if (el) el.classList.remove("da"); return; }
    if (!el) { el = document.createElement("div"); el.id = "meldung-oben"; el.className = "meldung-oben"; el.onclick = () => el.classList.remove("da"); document.body.appendChild(el); }
    el.setAttribute("role", o.fehler ? "alert" : "status"); el.classList.toggle("fehler", !!o.fehler);
    el.innerHTML = `<span class="mo-zeichen" aria-hidden="true">${o.fehler ? "!" : window.V6 ? window.V6.icon("haken", 15) : ""}</span><span></span>`;
    el.lastChild.textContent = text;
    void el.offsetWidth; el.classList.add("da");
    clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove("da"), o.ms || (o.fehler ? 7000 : 3800));
  };
  V.schliessen = function () {
    const ov = $("v59-ov"); if (ov) { ov.hidden = true; ov.innerHTML = ""; } V._ovArt = null; document.body.classList.remove("noscroll"); if (ov) V.modalZu(ov);
    if (NACH_ZU.size) { const L = [...NACH_ZU.values()]; NACH_ZU.clear(); setTimeout(() => { for (const f of L) { try { f(); } catch (e) { console.error(e); } } }, 0); }
  };

  /* ----- Einstellungen: Direkt speichern, ausgeblendete Karten ----- */
  const AUS_KEY = "sf.eingeblendet";
  V.eingeblendet = () => { try { return JSON.parse(lsGet(AUS_KEY) || "[]"); } catch (e) { return []; } };
  /** Beim Start: Karten mit data-ausgeblendet bleiben verborgen, ausser du hast sie wieder eingeblendet (Daten bleiben immer). */
  V.ausblenden = function () {
    const ein = new Set(V.eingeblendet());
    for (const el of document.querySelectorAll("[data-ausgeblendet]")) {
      el.dataset.ausblendbar = el.dataset.ausgeblendet;
      if (el.id && ein.has(el.id)) { delete el.dataset.ausgeblendet; el.hidden = false; } else el.hidden = true;
    }
  };
  /* ======================= Profil als Bereich (V9.96.0, register-enduco-1.0) =======================
   * Silas am 9.12.2026: das Register wie bei enduco (Home, Kalender, Plan, Analyse, Profil), die Karte als Zusatz. Profil ist jetzt ein Bereich der Leiste mit Kopf (Foto, Datenstand)
   * und Listen wie bei enduco: Ressourcen, Training, Allgemein (V9.99.24: Planeinstellungen, Trainingsmodell und Testkalender stehen nur noch unter Plan → Plan verwalten, wie bei enduco). Die Listen öffnen dieselben Ansichten und Blätter wie bisher; «Einstellungen» öffnet das bekannte Blatt (Daten, Darstellung). */
  /** V9.99.44 profil-kopf-2.0: Blatt «Profil» mit Kreis (Foto wählen), Name ändern und dem Hinweis, wo Foto und Name bleiben. */
  V.profilBlatt = function () {
    const ov = oeffne("profil", `<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">Profil</h2></div>
      <div class="es-profil pf-blatt"><label class="es-avatar-w" title="Profilbild wählen"><span class="es-avatar" id="es-av">${kreisHTML(34)}</span><span class="es-av-plus" aria-hidden="true">+</span><input type="file" id="es-av-in" accept="image/*" aria-label="Profilbild wählen" hidden></label>
        <div class="pf-titel"><b>${esc(profilname() || "Dein Profil")}</b></div>
        <div class="es-av-k"><button class="btn" type="button" data-pb="wahl">${lsGet(PB_KEY) ? "Foto ändern" : "Foto wählen"}</button>${lsGet(PB_KEY) ? `<button class="btn" type="button" data-pb="weg">Entfernen</button>` : ""}<button class="btn" type="button" data-pn="aendern">${profilname() ? "Name ändern" : "Name festlegen"}</button></div>
        <p class="hint es-av-hint" id="es-av-msg" aria-live="polite">Foto und Name bleiben auf diesem Gerät, sie werden nirgends gespeichert oder gesendet.</p></div>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${ico("zurueck", 22)}</button></div>`);
    V.profilbildBinden(ov);
    const pnB = ov.querySelector('[data-pn="aendern"]'); if (pnB) pnB.onclick = () => V.profilnameFormular(ov.querySelector(".pf-blatt"));
    V.nachSchliessen("profil-blatt", () => { if ($("profil-seite")) V.profilSeite(); });   // Kreis und Name auf der Seite nachführen
    return ov;
  };
  V.profilSeite = function () {
    const el = $("profil-seite"); if (!el || !C) return;
    const zeile = (z, ic, t, u) => `<li><button type="button" data-esz="${z}">${ico(ic, 22)}<span><b>${esc(t)}</b><small>${esc(u)}</small></span>${ico("weiter", 18)}</button></li>`;
    const A0 = (C.D.activities || []).reduce((m, a) => (a && a.date && (!m || a.date < m) ? a.date : m), null);
    /* V9.99.44 profil-kopf-2.0 (Silas 12.12.2026, Vorschlag «Profil-Kopf»): Kreis und Name sind ein Knopf; er öffnet das Blatt «Profil» mit Foto wählen, Name ändern und dem Hinweis. Auf der Seite stehen keine Knöpfe und kein Hinweistext mehr. */
    el.innerHTML = `<div class="es-profil pf-kopf"><button type="button" class="es-avatar-w pf-av-b" data-pf-profil aria-label="Profil: Foto und Name"><span class="es-avatar">${kreisHTML(34)}</span></button>
        <div class="pf-titel"><button type="button" class="pf-name-b" data-pf-profil aria-label="Name und Foto ändern"><b>${esc(profilname() || "Dein Profil")}</b>${ico("stift", 15)}</button>
        <small>Mitglied seit ${esc(datumLang(MITGLIED_SEIT))}</small>
        <span class="pf-daten">${A0 ? `Trainingsdaten seit ${esc(A0.slice(0, 4))} · ${(C.D.activities || []).length} Aktivitäten` : "Noch keine Trainingsdaten"}</span>${(() => { const u = window.V75UI, j = u && u.statusJetzt ? u.statusJetzt() : { art: "aktiv" }; return u && u.status ? `<button type="button" class="pf-status${j.art === "aktiv" ? "" : " an"}" data-pf-status aria-label="Status ändern: ${esc(u.statusText(j.art))}">${u.statusSym(j.art, 16)}<span>${esc(u.statusText(j.art))}</span>${ico("weiter", 14)}</button>` : ""; })()}</div></div>
      <section class="es" id="pf-res"><h3>Ressourcen</h3><ul class="v6-aktionen">
        ${zeile("wissen", "ablauf", "Wissen", "Alle Regeln und Modelle der Seite mit Quellen")}
        ${zeile("hilfe", "info", "Hilfe", "Fragen stellen und Erklärungen suchen – zum Beispiel: Wie rechnest du die Trainingslast?")}</ul></section>
      <section class="es" id="pf-train"><h3>Training</h3><ul class="v6-aktionen">
        ${zeile("laktat#zc-card", "fokus", "Intensitätszonen", "Zonen je Sportart aus deinen Schwellen, Freigabe und Verlauf")}
        ${zeile("laktat", "ampel", "Trainingsmetriken", "Laktat-Stufentests, Einzelmessungen, LT1 und LT2")}</ul></section>
      <section class="es" id="pf-allg"><h3>Allgemein</h3><ul class="v6-aktionen">
        ${zeile("einstellungen", "regler", "Einstellungen", "Darstellung, Erklärtexte, ausgeblendete Karten")}
        ${zeile("einstellungen#direkt", "geraet", "Verbundene Geräte und Daten", "Direkt speichern (GitHub), Garmin-Verlauf einlesen")}
        ${zeile("labor", "trend", "Labor", "Rechennachweise, Modellversionen, Datenqualität, Enduco im Einzelnen")}
        ${zeile("bibliothek", "notiz", "Enduco-Datenbestand", "Workouts aus Garmin, nur zur Auswertung")}</ul></section>`;
    el.querySelectorAll("[data-pf-profil]").forEach((b) => (b.onclick = () => V.profilBlatt()));
    const stB = el.querySelector("[data-pf-status]"); if (stB) stB.onclick = () => window.V75UI.status(() => V.profilSeite());      // V9.99.1 status-1.0
    const gehe = (v, id) => {
      if (window.APP && window.APP.showTab) window.APP.showTab(v); else location.hash = "#" + v;
      if (id) setTimeout(() => { const t = $(id); if (t) t.scrollIntoView(weich({ block: "start" })); }, 160);
    };
    el.querySelectorAll("[data-esz]").forEach((b) => (b.onclick = () => {
      const [v, id] = b.dataset.esz.split("#");
      if (v === "einstellungen") { V.einstellungen(id || undefined); return; }
      if (v === "hilfe" && window.HILFE) { window.HILFE.blatt(); return; }   // V9.99.85 hilfe-1.0: Suchfeld mit Erklärungen (js/hilfe.js)
      // V9.99.45 profil-blaetter-1.0: «Intensitätszonen» und «Trainingsmetriken» öffnen zuerst ein Blatt; die bisherige Seite bleibt hinter «Anpassen» bzw. «Alle Details ansehen»
      const L = window.LAUI;
      if (v === "laktat" && id === "zc-card" && L && L.profilZonen && L.profilZonen({ detail: () => gehe("laktat", "zc-card") })) return;
      if (v === "laktat" && !id && L && L.metriken && L.metriken({ detail: () => gehe("laktat") })) return;
      gehe(v, id);
    }));
  };
  V.einstellungen = function (abschnitt, ausListe) {
    V._ezListe = ausListe === true;   // Zurück im Unterblatt: aus der Liste geöffnet → zur Liste, sonst schliessen
    if (!C) return;
    const E = EG(), st = E ? E.status() : null, aktiv = E && E.aktiv(), hat = E && E.hatSchluessel();
    const eg = (UI().Inbox.data && UI().Inbox.data.eg) || { dateien: [] };
    const ein = new Set(V.eingeblendet());
    const karten = [...document.querySelectorAll("[data-ausblendbar]")].filter((el) => el.id);
    const titel = (el) => (el.querySelector("h2") || {}).textContent || el.id;
    // V9.99.22 einstellungen-ordnung-1.0: Training und Labor stehen nur noch im Profil (Bereich «Profil»); dieses Blatt führt Daten, Darstellung und ausgeblendete Karten
    /* V9.99.44 einstellungen-liste-1.0 (Silas 12.12.2026, Vorschlag «Einstellungen als Liste», Vorbild die Einstellungen-Liste von enduco; Gestaltung und Texte eigen): ohne Angabe zeigt das Blatt eine Liste mit Symbol, Titel, Untertitel und aktuellem Wert; jede Zeile öffnet ein kleines Unterblatt mit
       genau diesem Abschnitt. Die Abschnitte selbst (Direkt speichern, Garmin-Verlauf, Darstellung, Erklärtexte, ausgeblendete Karten) sind unverändert; «Alle Einstellungen untereinander» zeigt sie wie bisher in einem Blatt. */
    const tKopf = `<div class="te-head"><h2 id="v59-ov-h" tabindex="-1">Einstellungen</h2><button class="btn" data-x>Schliessen</button></div>
      `;
    const tDirekt = `<section class="es" id="es-direkt"><h3>Direkt speichern (GitHub)</h3>
        ${C.IS_DEMO ? `<p class="hint">In der Demo wird nichts gesendet.</p>` : !aktiv ? `<p class="hint">Erst mit deinem Seitenpasswort entsperren.</p>` : `
        <p class="es-st${st && st.zustand === "fehler" ? " down" : ""}" role="status">${hat ? "Schlüssel gespeichert (verschlüsselt auf diesem Gerät)." : "Noch kein Schlüssel: Eingaben bleiben auf diesem Gerät, Rückweg «Exportieren»."} ${st ? esc(st.text) : ""}${st && st.offen ? ` <b>${st.offen}</b> Eingabe${st.offen === 1 ? "" : "n"} noch nicht gesendet.` : ""}</p>
        <form class="es-f" id="es-gh" autocomplete="off"><label>GitHub-Schlüssel${hat ? " ersetzen" : ""}<input type="password" name="t" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="github_pat_…"></label>
          <div class="row"><button class="btn primary" type="submit">Speichern</button>${hat ? `<button class="btn" type="button" data-es="test">Verbindung testen</button><button class="btn" type="button" data-es="senden">Jetzt senden</button><button class="btn" type="button" data-es="weg">Schlüssel entfernen</button>` : ""}</div>
          <p class="hint" id="es-msg" aria-live="polite"></p></form>
        <details class="es-hilfe"${hat ? "" : " open"}><summary>So legst du den Schlüssel an (einmal, etwa 2 Minuten)</summary><ol>
          <li>Auf github.com anmelden und <b>github.com/settings/personal-access-tokens/new</b> öffnen (Einstellungen → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token).</li>
          <li><b>Token name</b> frei wählbar, z. B. «Notebook iPhone» (gibt es den Namen schon, einen anderen nehmen). <b>Expiration</b>: «Custom» und ein Datum in
            einem Jahr – geht das Datumsfeld auf dem iPhone nicht, einfach <b>90 days</b> (dann in drei Monaten neu anlegen). «1 Jahr» gibt es als Auswahl nicht.</li>
          <li>Repository access: <b>Only select repositories</b> → <b>sileyhunter/spuren</b>.</li>
          <li>Permissions → Repository permissions → <b>Contents: Read and write</b> (sonst nichts).</li>
          <li>«Generate token», den Schlüssel kopieren (beginnt mit github_pat_) und oben einfügen.</li></ol>
          <p class="hint">Der Schlüssel liegt mit deinem Seitenschlüssel verschlüsselt auf diesem Gerät, nie im Repository. Risiko: Wer dein Gerät und dein Seitenpasswort hat, kann in dieses eine Repository schreiben, aber nirgends sonst. Widerrufen kannst du ihn jederzeit auf GitHub. Pro Gerät einmal einrichten.</p></details>
        ${(eg.dateien || []).length ? `<details><summary>Zuletzt gesendet</summary><ul class="es-l">${eg.dateien.slice(-8).reverse().map((d) => `<li>${new Date(d.zeit).toLocaleString("de-CH", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })} · ${d.n} ${d.art === "bestaetigung" ? "Bestätigung" : "Eingabe"}${d.n === 1 ? "" : "n"}</li>`).join("")}</ul></details>` : ""}`}
      </section>
      `;
    const tVerlauf = `<section class="es" id="es-verlauf"><h3>Garmin-Verlauf einlesen</h3>${verlaufHtml()}</section>
      `;
    const tThema = `<div class="es-thema" role="radiogroup" aria-label="Darstellung"><span>Darstellung</span>
          <label class="row"><input type="radio" name="es-thema" value="auto" ${["hell", "dunkel"].includes(lsGet("sf.theme")) ? "" : "checked"}> Automatisch (wie iPhone)</label>
          <label class="row"><input type="radio" name="es-thema" value="hell" ${lsGet("sf.theme") === "hell" ? "checked" : ""}> Hell</label>
          <label class="row"><input type="radio" name="es-thema" value="dunkel" ${lsGet("sf.theme") === "dunkel" ? "checked" : ""}> Dunkel</label></div>`;
    const tErkl = `<label class="row"><input type="checkbox" data-erkl ${V.erklImmer() ? "checked" : ""}> <span>Erklärtexte, Regeln und Quellen immer zeigen (sonst hinter dem Knopf <b>i</b> je Karte)</span></label>`;
    const tAus = `<section class="es" id="es-aus"><h3>Ausgeblendete Karten</h3><p class="hint">Ausgeblendet heisst nicht gelöscht: Die Daten bleiben. Einblenden gilt für dieses Gerät.</p>
        <ul class="es-l">${karten.map((el) => `<li><label class="row"><input type="checkbox" data-ein="${esc(el.id)}" ${ein.has(el.id) ? "checked" : ""}> <span><b>${esc(titel(el))}</b><br><small>${esc(el.dataset.ausblendbar)}</small></span></label></li>`).join("") || "<li>Keine.</li>"}</ul></section>`;
    const tBed = `<section class="es" id="es-bed"><h3>Design und Erklärtexte</h3>
        ${tThema}
        ${tErkl}</section>`;
    const ANAME = { verlauf: "direkt", bed: "darstellung", aus: "ausgeblendet", liste: "" };
    const ab = ANAME[abschnitt] != null ? ANAME[abschnitt] : abschnitt;   // alte Namen: «verlauf», «bed», «aus»
    V._ezAb = ab;
    const themaWort = lsGet("sf.theme") === "hell" ? "Hell" : lsGet("sf.theme") === "dunkel" ? "Dunkel" : "Automatisch";
    const zl = (z, ic, t, u, r) => `<li><button type="button" class="es-zl" data-ez="${z}">${ico(ic, 22)}<span><b>${esc(t)}</b><small>${esc(u)}</small></span><span class="es-wert">${esc(r || "")}</span>${ico("weiter", 18)}</button></li>`;
    const UNTER = {   // Unterblätter: Titel und Inhalt
      direkt: ["Verbundene Geräte und Daten", `${tDirekt}${tVerlauf}`],
      darstellung: ["Darstellung", `<section class="es" id="es-bed">${tThema}</section>`],
      erklaert: ["Erklärtexte", `<section class="es" id="es-erkl"><p class="hint">Regeln, Rechenwege und Quellen stehen bei jeder Karte hinter dem Knopf <b>i</b>. Hier kannst du sie immer zeigen.</p>${tErkl}</section>`],
      ausgeblendet: ["Ausgeblendete Karten", tAus],
    };
    let html;
    if (ab === "alle") html = `${tKopf}\n      <h3 class="es-gruppe">Daten</h3>\n      ${tDirekt}${tVerlauf}<h3 class="es-gruppe">Darstellung</h3>\n      ${tBed}${tAus}`;
    else if (UNTER[ab]) html = `<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">${esc(UNTER[ab][0])}</h2></div>
      <div class="es-unter">${UNTER[ab][1]}</div>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" ${V._ezListe ? "data-ez-zurueck" : "data-x"} aria-label="Zurück">${ico("zurueck", 22)}</button></div>`;
    else html = `<div class="blatt-titel">${ico("regler", 56)}<h2 id="v59-ov-h" tabindex="-1">Einstellungen</h2></div>
      <ul class="v6-aktionen es-liste">
        <!-- V9.99.80 einstellungen-einmal-1.0 (Auftrag Chat 5): «Verbundene Geräte und Daten» steht in der Hauptliste des Profils (Allgemein), nicht noch einmal hier – jedes nur an einem Ort -->
        ${zl("darstellung", "sonne", "Darstellung", "Hell, dunkel oder automatisch", themaWort)}
        ${zl("erklaert", "ablauf", "Erklärtexte", "Regeln und Quellen bei den Karten", V.erklImmer() ? "immer" : "hinter ⓘ")}
        ${zl("ausgeblendet", "mehr", "Ausgeblendete Karten", "Karten wieder einblenden, Daten bleiben", String(karten.filter((el) => !ein.has(el.id) && el.hasAttribute("data-ausgeblendet")).length))}</ul>
      <button type="button" class="btn td-detail" data-ez="alle">Alle Einstellungen untereinander</button>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${ico("zurueck", 22)}</button></div>`;
    const ov = oeffne("einst", html);
    ov.querySelectorAll("[data-ez]").forEach((b) => (b.onclick = () => V.einstellungen(b.dataset.ez, b.dataset.ez !== "alle")));
    const zz = ov.querySelector("[data-ez-zurueck]"); if (zz) zz.onclick = () => V.einstellungen();
    V.profilbildBinden(ov);
    const f = ov.querySelector("#es-gh"), msg = ov.querySelector("#es-msg");
    if (f) f.onsubmit = async (e) => { e.preventDefault(); try { await E.schluesselSetzen(f.t.value); f.t.value = ""; msg.textContent = "Gespeichert. Ich sende jetzt, was offen ist."; await E.senden(); V.einstellungen("direkt", V._ezListe); } catch (err) { msg.textContent = err.message; } };
    ov.querySelectorAll("[data-es]").forEach((b) => (b.onclick = async () => {
      const a = b.dataset.es; b.disabled = true;
      if (a === "test") { msg.textContent = "Teste …"; await E.testen(); msg.textContent = E.status().text; }
      if (a === "senden") { await E.senden(); msg.textContent = E.status().text; }
      if (a === "weg") { E.schluesselEntfernen(); V.einstellungen("direkt", V._ezListe); return; }
      b.disabled = false;
    }));
    ov.querySelectorAll('input[name="es-thema"]').forEach((r) => (r.onchange = () => { lsSet("sf.theme", r.value === "auto" ? null : r.value); location.reload(); }));
    const ek = ov.querySelector("[data-erkl]");
    if (ek) ek.onchange = () => { lsSet("sf.erkl.immer", ek.checked ? "1" : null); const v = document.querySelector("section.view:not([hidden])"); if (v) V.ansicht(v.id.slice(5)); };
    ov.querySelectorAll("[data-ein]").forEach((cb) => (cb.onchange = () => {
      const s = new Set(V.eingeblendet()); if (cb.checked) s.add(cb.dataset.ein); else s.delete(cb.dataset.ein);
      lsSet(AUS_KEY, JSON.stringify([...s])); location.reload();
    }));
    verlaufBinden(ov);
    if (abschnitt) { const el = ov.querySelector("#es-" + abschnitt); if (el) el.scrollIntoView({ block: "start" }); }
  };
  /* ----- V6.2.3 Garmin-Verlauf aus dem Datenexport (Datei aus dem Chat, garmin-export-1.0): verschlüsselt über «Direkt speichern» ins Update ----- */
  const fNamen = (anz) => Object.entries(anz || {}).filter(([k]) => k !== "readinessLevel").map(([k, n]) => `${esc((window.V61 && V61.VERLAUF.namen[k]) || k)} ${n}`).join(" · ");
  function verlaufHtml() {
    const I = UI().Inbox, gv = I.data && I.data.garmin_verlauf, imp = (C.D.garmin_export || []).slice(-1)[0];
    const z = (a) => (a && a.length === 2 ? `${C.dateCH(a[0])}–${C.dateCH(a[1])}` : "–");
    const gesendet = gv && ((I.data.eg && I.data.eg.gesendet) || {})["garmin_verlauf|" + gv.id] === "1";
    return `${imp ? `<p class="es-st" role="status">Eingespielt am ${C.dateCH(String(imp.eingespielt || "").slice(0, 10))}: ${z(imp.zeitraum)}, ${imp.neue_tage} neue Tage; ergänzt: ${fNamen(imp.gefuellt) || "nichts (alles schon da)"}.</p>` : ""}
      ${gv ? `<p class="es-st" role="status">Bereit: Verlauf ${z(gv.zeitraum)} (${(gv.tage || []).length} Tage). ${gesendet ? "Gesendet – das nächste Update spielt ihn ein." : C.IS_DEMO ? "In der Demo wird nichts gesendet." : "Geht mit «Direkt speichern» ins nächste Update."}</p>
        ${gesendet ? "" : `<div class="row"><button class="btn" type="button" data-gv-weg>Entfernen</button></div>`}` : ""}
      <p class="hint">Datei «garmin-verlauf-….json» aus dem Chat wählen (aus deinem Garmin-Datenexport: Schlafdauer, Schlafwert, Stress im Schlaf, Readiness).
        Das Update füllt damit nur Tage und Werte, die noch fehlen; was über die Garmin-Verbindung kommt, bleibt massgebend. Die Datei geht verschlüsselt weg.</p>
      <label class="btn es-datei">Datei wählen<input type="file" accept=".json,application/json" data-gv hidden></label>
      <div data-gv-info aria-live="polite"></div>`;
  }
  function verlaufBinden(ov) {
    const I = UI().Inbox, inp = ov.querySelector("[data-gv]"), info = ov.querySelector("[data-gv-info]"), weg = ov.querySelector("[data-gv-weg]");
    if (weg) weg.onclick = async () => { I.data.garmin_verlauf = null; await I.save(); V.einstellungen("verlauf", V._ezListe); };
    if (!inp || !info) return;
    inp.onchange = async () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      let G = null, p = null;
      try {
        if (f.size > 5e6) throw new Error("Datei zu gross.");
        G = JSON.parse(await f.text());
        p = window.V61 ? V61.verlaufPruefen(G, C.iso(C.today)) : { ok: false, grund: "Prüfung nicht verfügbar." };
      } catch (e) { p = { ok: false, grund: e.message && /JSON/.test(e.message) ? "Datei ist kein lesbares JSON." : e.message || "Datei nicht lesbar." }; }
      if (!p.ok) { info.innerHTML = `<p class="verdict warn">${esc(p.grund)}</p>`; return; }
      const schon = (C.D.garmin_export || []).some((x) => x.id === p.id);
      info.innerHTML = `<dl class="dl"><dt>Zeitraum</dt><dd>${C.dateCH(p.zeitraum[0])}–${C.dateCH(p.zeitraum[1])}</dd><dt>Tage</dt><dd>${p.tage}</dd>
          <dt>Werte</dt><dd>${fNamen(p.anzahl)}</dd>${p.verworfen ? `<dt>Verworfen</dt><dd>${p.verworfen} Tage mit ungültigen Werten</dd>` : ""}</dl>
        ${schon ? `<p class="hint keep">Diese Datei ist schon eingespielt.</p>` : `<div class="row"><button class="btn primary" type="button" data-gv-ok>Einlesen</button></div>`}`;
      const ok = info.querySelector("[data-gv-ok]");
      if (ok) ok.onclick = async () => { I.data.garmin_verlauf = G; await I.save(); V.einstellungen("verlauf", V._ezListe); };
    };
  }

  /* ----- 3c Laktat bestätigen: ganzer Test auf einmal, Abweichungen sichtbar ----- */
  V.testBestaetigen = function (id) {
    const p = (C.D.laktat_vorschau || []).find((x) => x.id === id);
    const I = UI().Inbox;
    if (!p) return false;
    const rad = p.sport !== "lauf", u = rad ? "W" : "km/h", grenze = rad ? 5 : 0.3, d0 = (v) => (isNum(v) ? C.fmt(v, rad ? 0 : 1) : "–");
    const Z = p.zeilen || [];
    const flags = (z) => { const f = []; if (z.la == null) f.push("kein Laktatwert"); if (p.art === "stufentest" && z.status && z.status !== "eindeutig") f.push(z.status); if (z.fit && isNum(z.fit.dx) && Math.abs(z.fit.dx) > grenze) f.push(`Leistung ${C.fmt(z.fit.dx, rad ? 0 : 1)} ${u} neben der Tabelle`); if (z.hinweis) f.push(z.hinweis); return f; };
    const mitLa = Z.filter((z) => z.la != null).length, auff = Z.filter((z) => flags(z).length).length;
    const ausNotiz = p.quelle_art === "notiz";      // V6.1 notizen-1.0: Werte laut Garmin-Notiz, nicht aus FIT nachgerechnet
    // V7.6.2 laktat-hf-1.0: Messung aus der Notiz mit dem Puls der Aufzeichnung (10–20 min davor) im Explorer erfassen – für Einheiten nach Puls
    const hfAkt = ausNotiz && p.art === "check" && window.EX ? (C.D.activities || []).find((x) => String(x.gid) === String(p.aktivitaet) || String(x.id) === String(p.aktivitaet)) : null;
    const rows = Z.map((z, i) => { const f = flags(z); return `<tr class="${f.length ? "flag" : ""}"><td>${ausNotiz && p.block ? esc(p.block) : z.stufe ?? i + 1}</td><td>${d0(z.x)}</td><td>${z.fit ? d0(z.fit.x) : "–"}</td><td>${z.la != null ? C.fmt(z.la, 1) : "–"}</td><td>${isNum(z.hf) ? z.hf : "–"}${z.fit && isNum(z.fit.hr_vor) ? ` / ${Math.round(z.fit.hr_vor)}` : ""}</td><td class="l">${f.length ? `<small class="warn-t">${esc(f.join("; "))}</small>` : "ok"}</td></tr>`; }).join("");
    const ov = oeffne("best", `<div class="te-head"><h2 id="v59-ov-h" tabindex="-1">${p.art === "check" ? "Messung" : "Test"} bestätigen · ${esc(C.dateCH(p.datum))} · ${rad ? "Rad" : "Lauf"}</h2><button class="btn" data-x>Abbrechen</button></div>
      <p class="hint">Quelle: ${esc(p.datei || "–")}${p.zuordnung ? ` · Zuordnung zur Aktivität: ${esc(p.zuordnung)}` : ""}${p.regel ? ` (${esc(p.regel)})` : ""}. Bestätigst du, übernimmt das nächste Update ${p.art === "check" ? "die Messung" : `alle ${mitLa} Stufen mit Laktatwert`} als Laktatmessung und rechnet die Schwellen neu; deine Zonen ändern sich dadurch nicht.</p>
      <div class="tablewrap"><table class="t v59-bt" data-liste><tr><th>${p.art === "check" ? "Block" : "Stufe"}</th><th>${ausNotiz ? "Notiz" : "Tabelle"} ${u}</th><th>FIT ${u}</th><th>Laktat</th><th>Puls ${ausNotiz ? "Notiz" : "Tab."} / FIT</th><th class="l">Prüfen</th></tr>${rows}</table></div>
      ${(p.hinweise || []).length ? `<ul class="es-l">${p.hinweise.map((h) => `<li><small>${esc(h)}</small></li>`).join("")}</ul>` : ""}
      ${auff ? `<p class="verdict warn">${auff} von ${Z.length} Zeilen mit Hinweis – bitte ansehen. Falsche Werte korrigiere ich im Chat, bevor du bestätigst.</p>` : ""}
      ${hfAkt ? `<p class="hint">Puls lieber aus der Aufzeichnung? Der Explorer nimmt den Ø Puls der 10, 15 oder 20 min vor der Messung (wählbar) und übernimmt Zeit und Laktat aus der Notiz; danach bestätigst du dort.</p>
      <div class="row"><button class="btn" type="button" data-hf>Puls aus der Aufzeichnung</button></div>` : ""}
      <div class="row"><button class="btn primary" type="button" data-ok>${p.art === "check" ? "Messung bestätigen" : `Test bestätigen – alle ${mitLa} Stufen`}</button><button class="btn" type="button" data-x>Abbrechen</button></div>`);
    const hfB = ov.querySelector("[data-hf]");
    if (hfB) hfB.onclick = () => {
      const k = (p.kandidaten || [])[0] || {}, z = Z[0] || {};
      V.schliessen();
      window.EX.open(hfAkt.id, { laktat: { t: k.t_s, la: z.la, fenster: 10, notiz: p.block ? `Notiz: ${p.block}` : null, quelle: "aus der Garmin-Notiz, Puls aus der Aufzeichnung", vorschau: p.id } });
    };
    ov.querySelector("[data-ok]").onclick = async () => {
      if (!I.data.laktat_bestaetigt.includes(id)) I.data.laktat_bestaetigt.push(id);
      await I.save(); V.schliessen(); try { UI().library(); } catch (e) { console.error(e); }
    };
    return true;
  };
  /** «Laktat hier» aus dem Explorer: als Kurzcheck bestätigen. */
  V.punktBestaetigen = function (p, fertig) {
    const I = UI().Inbox, a = (C.ACT_BY_ID && C.ACT_BY_ID.get(p.act)) || {};
    const hms = (s) => { s = Math.round(s || 0); return Math.floor(s / 3600) + ":" + String(Math.floor((s % 3600) / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0"); };   // V9.26.1: immer h:mm:ss (1:15 hiess 1 min 15 s)
    const ab = p.abschnitt || {}, lauf = p.sport === "lauf";
    const kurz = isNum(ab.fenster_s) && isNum(ab.von) && isNum(ab.bis) && ab.bis - ab.von < ab.fenster_s * 0.9 && ab.von < 5 && isNum(p.t) && p.t - ab.fenster_s < 0;
    const ov = oeffne("best", `<div class="te-head"><h2 id="v59-ov-h" tabindex="-1">Laktat bestätigen · ${esc(C.dateCH(p.datum))}</h2><button class="btn" data-x>Abbrechen</button></div>
      <p>${esc(a.name || "Einheit")}: <b>${C.fmt(p.la, 1)} mmol/l</b> bei ${hms(p.t)} · Abschnitt ${hms(ab.von)}–${hms(ab.bis)} · ${lauf ? (isNum(ab.pace) ? "Pace " + Math.floor(ab.pace / 60) + ":" + String(Math.round(ab.pace % 60)).padStart(2, "0") + " /km" : "Pace –") : !isNum(ab.w) && !["rad", "lauf"].includes(p.sport) ? "nach Puls" : `Ø ${isNum(ab.w) ? ab.w + " W" : "–"}${isNum(ab.np) ? ` · NP ${ab.np} W` : ""}`} · Puls Ø ${isNum(ab.hr) ? ab.hr : "–"}${isNum(ab.hr_max) ? ` · max ${ab.hr_max}` : ""}${isNum(ab.hr_anstieg) ? ` · Anstieg ${C.fmt(ab.hr_anstieg, 1)} %` : ""}</p>
      ${kurz ? `<p class="verdict warn">Nur ${hms(ab.bis - ab.von)} vor der Messung aufgezeichnet, gewählt waren ${hms(ab.fenster_s)}. Stimmt die Zeit (${hms(p.t)})?</p>` : ""}
      <p class="hint">Zuordnung: ${esc(ab.grund || "–")}. Bestätigst du, übernimmt das nächste Update den Wert als Kurzcheck (Quelle «aus Explorer»). Zonen ändern sich dadurch nicht.</p>
      <div class="row"><button class="btn primary" type="button" data-ok>Als Kurzcheck bestätigen</button><button class="btn" type="button" data-x>Abbrechen</button></div>`);
    ov.querySelector("[data-ok]").onclick = async () => {
      I.data.laktat_punkte_bestaetigt = I.data.laktat_punkte_bestaetigt || [];
      if (!I.data.laktat_punkte_bestaetigt.includes(p.id)) I.data.laktat_punkte_bestaetigt.push(p.id);
      await I.save(); V.schliessen(); if (fertig) fertig();
    };
  };
})();
