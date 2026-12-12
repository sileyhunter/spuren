/* V9.99.49 rennen-liste-1.0 – Blätter «Rennen» (Silas 12.12.2026: «kannst du weiter machen?», Etappe 13; Entscheidung 9 aus `claude/entscheidungen-enduco-10-12-analyse.md`; Aufbau nach den enduco-Bildern, eigene Worte).
   Hauptblatt: Vergleiche (Reihen über die Jahre) als Zeilen oben, darunter die Rennen nach Jahr (Datum, Name, Zeit, Chip «offiziell»); unten die Pille «+ Rennen eintragen».
   Einzelblatt: grosse Zeit mit Chip und Rang, Kennzahlen, Zeit in den Pulszonen, Zeilen «Abschnitte und Verlauf», «Einordnung gegen deine Zonen», «Aufzeichnung und Quelle», Pille «Ändern».
   Rennen aus mehreren Teilen (Triathlon) zeigen die Teile als Zeilen. Eintragen, Ändern und Löschen bleiben dieselben Funktionen wie auf der bisherigen Seite (RNUI.sichern, RNUI.entfernen, gleicher Speicher);
   die bisherige Seite bleibt über «Alle Details ansehen» erreichbar. Eigenes HTML, kein Chart.js, Farben nur über Variablen. */
(function () {
  "use strict";
  const U = (window.RBUI = window.RBUI || {});
  const UI = () => window.V5UI, RN = () => window.RN, RB = () => window.RB, AB = () => window.AB, V6 = () => window.V6, V59 = () => window.V59, FK = () => window.FK, RNUI = () => window.RNUI;
  let C = null;
  const bereit = () => { C = UI() && UI().C; return !!(C && C.D && RN() && RB() && AB() && V6() && V59() && RNUI() && RNUI().liste); };
  const esc = (s) => AB().esc(s);
  const zahl = (x, n) => AB().zahl(x, n);
  const pfeil = () => V6().icon("zurueck", 16);
  const zeilen = (z) => AB().zeilen(z, pfeil());
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const heute = () => (C && C.iso && C.today ? C.iso(C.today) : new Date().toISOString().slice(0, 10));
  const SD = { o: {}, vl: new Map(), ue: new Map(), f: null, id: null, fehler: "", loeschen: false };   // bleibt beim Wechsel zwischen den Blättern erhalten

  function unter(art, titel, inner, zurueckFn, fuss) {
    const ov = V59().blatt(art, `<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">${esc(titel)}</h2></div>
      <div class="td-wrap ab-wrap rb-wrap">${inner}</div>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${V6().icon("zurueck", 22)}</button>${fuss || ""}</div>`);
    if (ov && typeof zurueckFn === "function") { const z = ov.querySelector(".btn-zurueck"); if (z) z.onclick = zurueckFn; }
    return ov;
  }
  const statisch = (z) => `<ul class="um-stat ra-stat">${z.map((x) => `<li><span class="um-sn"><b>${esc(x.name)}</b>${x.sub ? `<small>${esc(x.sub)}</small>` : ""}</span><span class="um-sw"><b>${esc(x.wert)}</b>${x.einheit ? `<i>${esc(x.einheit)}</i>` : ""}</span></li>`).join("")}</ul>`;
  const pille = (attr, text) => `<button type="button" class="btn primary td-pille" ${attr}>${esc(text)}</button>`;
  const detailKnopf = () => (typeof SD.o.detail === "function" ? `<button type="button" class="btn td-detail" data-rb-detail>Alle Details ansehen</button>` : "");
  const detailBinden = (ov) => ov.querySelectorAll("[data-rb-detail]").forEach((b) => (b.onclick = () => { V59().schliessen(); SD.o.detail(); }));
  const haupt = () => U.blatt({ behalten: true });

  /** Alle Rennen mit den Eingaben auf diesem Gerät, berechnet wie die bisherige Seite (RN.alle mit dem aktiven Zonenprofil). */
  function daten() {
    let profil = null; try { profil = FK().activeProfile(C.D.zonen, C.iso(C.today)); } catch (e) { profil = null; }
    const liste = RNUI().liste(), R = RN().alle(Object.assign({}, C.D, { rennen_ergebnisse: liste }), profil);
    return { liste, R, serien: RN().serien(R.rennen), lokal: RNUI().lokaleIds ? RNUI().lokaleIds() : new Set() };
  }
  const rennenVon = (id) => daten().R.rennen.find((r) => r.id === id) || null;

  /* ------------------------------------------------------------------ Hauptblatt */
  U.blatt = function (o) {
    if (!bereit()) return;
    o = o || {};
    if (!o.behalten) SD.o = o;
    const D = daten(), R = D.R;
    let inner;
    if (!R.rennen.length) inner = `<p class="td-hinweis">Noch keine Rennen gespeichert. Tippe «+ Rennen eintragen»: Name, Datum und Sportart wählen, dann die Aktivitäten dieses Tages.</p>`;
    else {
      const vergleich = D.serien.length ? `<h3 class="ra-h">Vergleich</h3>${zeilen(D.serien.map((s) => ({ titel: s.name, sub: RB().serieInfo(s), attr: `data-rb-serie="${esc(s.serie)}"` })))}` : "";
      const jahre = RB().jahre(R.rennen).map((j) => `<h3 class="ra-h">${esc(j.jahr)}</h3>${zeilen(j.rennen.map((r) => { const z = RB().listenZeile(r);
        return { titel: z.titel, sub: z.sub, chip: z.offiziell ? AB().chip("offiziell", "good") : "", rechts: z.rechts, attr: `data-rb-r="${esc(r.id)}"` }; }))}`).join("");
      inner = `<p class="td-hinweis">Vergangene Rennen aus deinen Aktivitäten. Tippe ein Rennen an für Einzelheiten.</p>${vergleich}${jahre}
        ${R.uebersprungen.length ? `<p class="td-hinweis">${R.uebersprungen.length} Eintrag${R.uebersprungen.length > 1 ? "e" : ""} nicht angezeigt: ${esc(R.uebersprungen.map((u) => u.grund).join("; "))}</p>` : ""}`;
    }
    const ov = unter("rb-haupt", "Rennen", `${inner}${detailKnopf()}`, typeof o.zurueck === "function" ? () => o.zurueck() : null, pille("data-rb-neu", "+ Rennen eintragen"));
    ov.querySelectorAll("[data-rb-r]").forEach((b) => (b.onclick = () => U.rennen(b.dataset.rbR)));
    ov.querySelectorAll("[data-rb-serie]").forEach((b) => (b.onclick = () => U.serie(b.dataset.rbSerie)));
    ov.querySelector("[data-rb-neu]").onclick = () => { SD.f = null; U.form(null); };
    detailBinden(ov);
    if (o.rennenId) U.rennen(o.rennenId);
  };

  /* ------------------------------------------------------------------ Einzelblatt */
  function kopf(r) {
    const z = RB().zeit(r), g = RB().rang(r);
    return `<div class="rb-kopf"><b class="rb-zeit">${esc(z.text)}</b>
      <span class="rb-chips">${AB().chip(z.offiziell ? "Offiziell" : "Aufzeichnung", z.offiziell ? "good" : "muted")}${g.rang ? AB().chip(g.rang, "muted") : ""}${g.kat ? AB().chip(g.kat, "muted") : ""}</span>
      <small>${esc(RB().datumLang(r.datum))} · ${esc(RB().sportText(r))}${isNum(r.km) ? ` · ${zahl(r.km, r.km >= 100 ? 0 : 1)} km` : ""}</small></div>`;
  }
  function zonenTeil(t) {
    const Z = RB().zonen(t); if (!Z) return "";
    return `<h3 class="ra-h">Zeit in den Pulszonen<small>Garmin-Zonen am Renntag</small></h3>${AB().zonenbalken(Z.teile, `Zeit in den Pulszonen von Garmin: ${Z.text}`)}<p class="td-hinweis">${esc(Z.text)}</p>`;
  }
  U.rennen = function (id) {
    if (!bereit()) return;
    const r = rennenVon(id); if (!r) return haupt();
    const teile = r.teile || [], tri = teile.length > 1, t = teile[0];
    const koerper = tri
      ? `<h3 class="ra-h">Teile</h3>${zeilen(RB().teilZeilen(r).map((z) => ({ titel: z.titel, sub: z.sub, rechts: z.rechts, attr: `data-rb-teil="${z.i}"` })))}`
      : t ? `${statisch(RB().kennzahlen(t))}${zonenTeil(t)}${RB().haelften(t) ? `<p class="td-hinweis">${esc(RB().haelften(t))}</p>` : ""}` : `<p class="td-hinweis">Keine Aktivität in den Daten gefunden.</p>`;
    const mehr = [];
    if (teile.some(RB().hatVerlauf)) mehr.push({ titel: "Abschnitte und Verlauf", sub: "Tempo und Puls je Abschnitt, Verlauf aus den Sekundenwerten", attr: 'data-rb-u="verlauf"' });
    if (r.einordnung) mehr.push({ titel: "Einordnung gegen deine Zonen", sub: "Tempo und Puls gegen das aktive Zonenprofil", attr: 'data-rb-u="einordnung"' });
    mehr.push({ titel: "Aufzeichnung und Quelle", sub: "Offizielle Zeit, Aufzeichnung, Hinweise", attr: 'data-rb-u="quelle"' });
    const ov = unter("rb-rennen", r.name, `${kopf(r)}${koerper}${zeilen(mehr)}`, haupt, pille("data-rb-aendern", "Ändern"));
    ov.querySelectorAll("[data-rb-teil]").forEach((b) => (b.onclick = () => U.teil(id, +b.dataset.rbTeil)));
    ov.querySelectorAll("[data-rb-u]").forEach((b) => (b.onclick = () => U[b.dataset.rbU](id)));
    ov.querySelector("[data-rb-aendern]").onclick = () => { SD.f = null; U.form(id); };
  };
  U.teil = function (id, i) {
    if (!bereit()) return;
    const r = rennenVon(id), t = r && r.teile[i]; if (!t) return haupt();
    const mehr = RB().hatVerlauf(t) ? zeilen([{ titel: "Abschnitte und Verlauf", sub: "Tempo und Puls je Abschnitt, Verlauf aus den Sekundenwerten", attr: 'data-rb-u="verlauf"' }]) : "";
    const ov = unter("rb-teil", `${RB().SPORT[t.sport] || t.sport} · ${r.name}`, `${statisch(RB().kennzahlen(t))}${zonenTeil(t)}${RB().haelften(t) ? `<p class="td-hinweis">${esc(RB().haelften(t))}</p>` : ""}${mehr}
      ${t.id != null ? `<h3 class="ra-h">Aufzeichnung</h3>${zeilen([{ titel: t.name || "Aktivität öffnen", sub: "Die Einheit mit allen Zahlen und Grafiken", attr: `data-ex="${esc(t.id)}"` }])}` : ""}`, () => U.rennen(id));
    const v = ov.querySelector('[data-rb-u="verlauf"]'); if (v) v.onclick = () => U.verlauf(id, i);
  };

  /* ------------------------------------------------------------------ Abschnitte und Verlauf */
  function refVon(t, o) {
    return t.sport === "lauf" && o ? { tempo: o.tempo ? [{ wert: o.tempo.lt1_s, name: "LT1" }, { wert: o.tempo.lt2_s, name: "LT2" }] : null, puls: o.puls ? [{ wert: o.puls.lt1, name: "LT1" }, { wert: o.puls.lt2, name: "LT2" }] : null } : null;
  }
  async function ladeVerlauf(feld, t, o) {
    const id = String(t.id), a = (C.D.activities || []).find((x) => String(x.id) === id);
    feld.innerHTML = `<p class="td-hinweis">Lade die Sekundenwerte …</p>`;
    try {
      if (!a || !window.EX || !EX.lade || !window.RV) throw new Error("Sekundenwerte nicht verfügbar.");
      const S = await EX.lade(a), html = window.RV.html(window.RV.verlauf(S, a.sport), refVon(t, o));
      SD.vl.set(id, html); if (document.body.contains(feld)) feld.innerHTML = html;
    } catch (e) {
      if (!document.body.contains(feld)) return;
      feld.innerHTML = `<p class="td-hinweis">${esc(e && e.message ? e.message : "Sekundenwerte nicht geladen.")}</p><button type="button" class="btn" data-rb-nochmal>Nochmals versuchen</button>`;
      feld.querySelector("[data-rb-nochmal]").onclick = () => ladeVerlauf(feld, t, o);
    }
  }
  U.verlauf = function (id, nur) {
    if (!bereit()) return;
    const r = rennenVon(id); if (!r) return haupt();
    const L = r.teile.map((t, i) => [t, i]).filter(([t, i]) => RB().hatVerlauf(t) && (nur == null || i === nur));
    const inner = L.map(([t]) => { const A = RB().abschnitte(t);
      return `${r.teile.length > 1 ? `<h3 class="ra-h">${esc(RB().SPORT[t.sport] || t.sport)}<small>${esc(t.name)}</small></h3>` : ""}
        ${A ? `<h3 class="ra-h">Abschnitte</h3><ul class="ra-tab"><li class="ra-kopfz"><span>Abschnitt</span><span class="ra-w">Tempo</span><span class="ra-w">Puls</span><span></span></li>${A.zeilen.map((z) => `<li><span class="ra-g"><b>${esc(z.name)}</b></span><span class="ra-w">${esc(z.tempo)} /km</span><span class="ra-w">${esc(z.puls)}</span><span></span></li>`).join("")}</ul><p class="td-hinweis">${esc(A.text)}</p>` : ""}
        ${RB().haelften(t) ? `<p class="td-hinweis">${esc(RB().haelften(t))}</p>` : ""}
        <h3 class="ra-h">Verlauf<small>aus den Sekundenwerten der Aufzeichnung</small></h3><div data-rb-vl="${esc(t.id)}">${SD.vl.has(String(t.id)) ? SD.vl.get(String(t.id)) : `<button type="button" class="btn" data-rb-vl-knopf="${esc(t.id)}">Verlauf anzeigen</button>`}</div>`; }).join("");
    const ov = unter("rb-verlauf", "Abschnitte und Verlauf", inner || `<p class="td-hinweis">Für dieses Rennen gibt es keine Abschnitte.</p>`, () => (nur != null && r.teile.length > 1 ? U.teil(id, nur) : U.rennen(id)));
    ov.querySelectorAll("[data-rb-vl-knopf]").forEach((b) => (b.onclick = () => { const t = r.teile.find((x) => String(x.id) === b.dataset.rbVlKnopf); if (t) ladeVerlauf(b.parentNode, t, r.einordnung); }));
  };

  /* ------------------------------------------------------------------ Einordnung, Quelle */
  U.einordnung = function (id) {
    if (!bereit()) return;
    const r = rennenVon(id), E = r && RB().einordnung(r.einordnung); if (!E) return U.rennen(id);
    unter("rb-einordnung", "Einordnung gegen deine Zonen", `<ul class="ra-zus">${E.zeilen.map((t) => `<li><b>${esc(t)}</b></li>`).join("")}</ul><p class="td-hinweis">${esc(E.fuss)}</p>`, () => U.rennen(id));
  };
  U.quelle = function (id) {
    if (!bereit()) return;
    const r = rennenVon(id); if (!r) return haupt();
    const Q = RB().quelle(r, daten().lokal.has(id));
    const akt = (r.teile || []).filter((t) => t.id != null).map((t) => ({ titel: t.name || RB().SPORT[t.sport] || "Aktivität", sub: `${RB().SPORT[t.sport] || t.sport} · Einheit mit allen Zahlen und Grafiken öffnen`, attr: `data-ex="${esc(t.id)}"` }));
    unter("rb-quelle", "Aufzeichnung und Quelle", `${statisch(Q.zeilen.map((z) => ({ name: z.name, sub: z.sub, wert: z.wert })))}
      ${Q.hinweise.map((h) => `<p class="td-hinweis">${esc(h)}</p>`).join("")}${Q.notiz ? `<h3 class="ra-h">Notiz</h3><p class="ra-satz">${esc(Q.notiz)}</p>` : ""}
      ${Q.lokal ? `<p class="td-hinweis">Auf diesem Gerät gespeichert, kommt mit dem nächsten Update in die Daten.</p>` : ""}
      ${akt.length ? `<h3 class="ra-h">Aktivitäten</h3>${zeilen(akt)}` : ""}`, () => U.rennen(id));
  };

  /* ------------------------------------------------------------------ Vergleich einer Reihe */
  U.serie = function (serieId) {
    if (!bereit()) return;
    const s = daten().serien.find((x) => x.serie === serieId); if (!s) return haupt();
    const Z = RB().serieZeilen(s), ue = ueberItems(s);
    const ov = unter("rb-serie", s.name, `<p class="td-hinweis">${esc(RB().serieInfo(s))}</p>
      ${zeilen(Z.map((z) => ({ titel: z.titel, chip: AB().chip(z.art, z.art === "offiziell" ? "good" : "muted"), sub: z.sub, rechts: z.rechts, attr: `data-rb-r="${esc(z.id)}"` })))}
      <p class="td-hinweis">${esc(RB().serieHinweis(s))}</p>
      ${ue.length >= 2 ? zeilen([{ titel: "Verlauf übereinanderlegen", sub: "Die letzten Rennen der Reihe in einer Grafik, nach Zeit oder nach Distanz", attr: 'data-rb-ue="1"' }]) : ""}`, haupt);
    ov.querySelectorAll("[data-rb-r]").forEach((b) => (b.onclick = () => U.rennen(b.dataset.rbR)));
    const u = ov.querySelector("[data-rb-ue]"); if (u) u.onclick = () => U.ueber(serieId);
  };
  /** Nur Laufen oder Rad mit mindestens zwei Teilnahmen mit je einer Aktivität (wie auf der bisherigen Seite); die letzten vier. */
  function ueberItems(s) {
    const Z = s.zeilen.filter((z) => z.aid && (z.sport === "rad" || z.sport === "lauf"));
    if (Z.length < 2 || Z.some((z) => z.sport !== Z[0].sport)) return [];
    return Z.slice(-4).map((z) => ({ id: z.aid, sport: z.sport, name: z.name, label: RB().datumKurz(z.datum) + " " + z.datum.slice(0, 4) }));
  }
  async function ladeUeber(feld, serie, items) {
    feld.innerHTML = `<p class="td-hinweis">Lade die Sekundenwerte …</p>`;
    try {
      if (!window.EX || !EX.lade || !window.RV) throw new Error("Sekundenwerte nicht verfügbar.");
      const geladen = [];
      for (const it of items) {
        const a = (C.D.activities || []).find((x) => String(x.id) === String(it.id));
        if (!a) throw new Error(`${it.label}: Aktivität nicht gefunden.`);
        try { geladen.push({ name: it.name, label: it.label, sport: it.sport, S: await EX.lade(a) }); }
        catch (e) { throw new Error(`${it.label}: ${e && e.message ? e.message : "Sekundenwerte nicht geladen."}`); }
      }
      SD.ue.set(serie, { modus: RV.empfehlung(geladen), html: { zeit: RV.ueberHTML(RV.ueber(geladen, "zeit")), dist: RV.ueberHTML(RV.ueber(geladen, "dist")) } });
      if (document.body.contains(feld)) ueZeigen(feld, serie, items);
    } catch (e) {
      if (!document.body.contains(feld)) return;
      feld.innerHTML = `<p class="td-hinweis">${esc(e && e.message ? e.message : "Sekundenwerte nicht geladen.")}</p><button type="button" class="btn" data-rb-nochmal>Nochmals versuchen</button>`;
      feld.querySelector("[data-rb-nochmal]").onclick = () => ladeUeber(feld, serie, items);
    }
  }
  function ueZeigen(feld, serie, items) {
    const c = SD.ue.get(serie); if (!c) return ladeUeber(feld, serie, items);
    feld.innerHTML = `${AB().seg([["zeit", "Nach Zeit"], ["dist", "Nach Distanz"]], c.modus, { attr: "data-rb-modus", label: "Achse des Vergleichs" })}<div class="rb-ue">${c.html[c.modus]}</div>`;
    feld.querySelectorAll("[data-rb-modus]").forEach((b) => (b.onclick = () => { c.modus = b.dataset.rbModus; ueZeigen(feld, serie, items); }));
  }
  U.ueber = function (serieId) {
    if (!bereit()) return;
    const s = daten().serien.find((x) => x.serie === serieId); if (!s) return haupt();
    const items = ueberItems(s);
    const ov = unter("rb-ueber", "Verlauf übereinander", `<p class="td-hinweis">${esc(s.name)}: ${items.map((i) => esc(i.label)).join(" · ")}</p><div data-rb-ue-feld></div>`, () => U.serie(serieId));
    const feld = ov.querySelector("[data-rb-ue-feld]");
    if (SD.ue.has(serieId)) ueZeigen(feld, serieId, items); else ladeUeber(feld, serieId, items);
  };

  /* ------------------------------------------------------------------ Eintragen und Ändern */
  const SPORTEN = [["lauf", "Laufen"], ["rad", "Rad"], ["triathlon", "Triathlon"]];
  /** Felder aus dem Formular in den Zustand lesen. */
  function lies(ov) {
    const fm = ov.querySelector("[data-rb-form]"); if (!fm) return;
    const v = (n) => (fm.elements[n] ? fm.elements[n].value : ""), alt = SD.f;
    SD.f = { name: v("name"), datum: v("datum"), sport: alt.sport, aktivitaeten: [...fm.querySelectorAll("input[name=akt]:checked")].map((x) => x.value),
      serie: v("serie"), serie_name: fm.elements.serie_name ? v("serie_name") : alt.serie_name, notiz: v("notiz"), off_zeit: v("off_zeit"), off_platz: v("off_platz"), off_von: v("off_von"), off_alt: alt.off_alt || null, gewaehlt: alt.gewaehlt };
    if (fm.querySelector("input[name=akt]")) SD.f.gewaehlt = true;
  }
  function vorwaehlen() {
    const f = SD.f, k = f.datum && f.sport ? RN().kandidaten(C.D.activities, f.datum, f.sport) : [];
    f.aktivitaeten = f.sport === "triathlon" ? k.map((x) => x.id) : k.length === 1 ? [k[0].id] : [];
  }
  const stunden = (s) => (isNum(s) ? RN().hms(s) : "–");
  function aktHTML() {
    const f = SD.f, kand = f.datum && f.sport ? RN().kandidaten(C.D.activities, f.datum, f.sport) : [];
    return !f.datum || !f.sport ? `<p class="td-hinweis">Wähle Datum und Sportart, dann erscheinen die Aktivitäten dieses Tages.</p>`
      : !kand.length ? `<p class="td-hinweis">An diesem Tag gibt es keine passende Aktivität.</p>`
      : kand.map((k) => `<label class="rn-akt"><input type="checkbox" name="akt" value="${esc(k.id)}"${f.aktivitaeten.includes(k.id) ? " checked" : ""}>
          <span><b>${esc(k.name || RB().SPORT[k.sport] || k.sport)}</b><small>${esc(RB().SPORT[k.sport] || k.sport)}${k.start ? " · " + esc(k.start) : ""}${k.km ? " · " + zahl(k.km, 1) + " km" : ""} · ${stunden(k.dauer_s)}</small></span></label>`).join("");
  }
  U.form = function (id) {
    if (!bereit()) return;
    const liste = RNUI().liste();
    if (!SD.f || SD.id !== id) {
      const r = id ? liste.find((x) => x.id === id) : null;
      SD.id = r ? id : null; SD.fehler = ""; SD.loeschen = false;
      SD.f = r ? RB().formVon(r) : RB().formLeer(heute());
    }
    const f = SD.f, R = RNUI().reihen(liste), neu = f.serie === "__neu";
    const inner = `<form class="rb-form" data-rb-form novalidate>
      <div class="css-grid">
        <label class="span2">Name<input type="text" name="name" maxlength="80" autocomplete="off" placeholder="z. B. Halbmarathon Tessin" value="${esc(f.name)}" required></label>
        <label class="span2">Datum<input type="date" name="datum" max="${esc(heute())}" value="${esc(f.datum)}" required></label>
      </div>
      <h3 class="ra-h">Sportart</h3>${AB().seg(SPORTEN, f.sport, { attr: "data-rb-sport", label: "Sportart" })}
      <h3 class="ra-h">Aktivitäten<small>Zahlen kommen aus den gewählten Aktivitäten, nichts wird geschätzt</small></h3><div class="rn-aktwahl" data-rb-akt>${aktHTML()}</div>
      <h3 class="ra-h">Offizielle Zeit<small>freiwillig</small></h3>
      <div class="css-grid">
        <label class="span2">Zeit laut Rangliste<input type="text" name="off_zeit" maxlength="12" autocomplete="off" placeholder="h:mm:ss, z. B. 1:27:13" value="${esc(f.off_zeit)}"></label>
        <label>Platz<input type="text" name="off_platz" inputmode="numeric" maxlength="5" autocomplete="off" placeholder="z. B. 83" value="${esc(f.off_platz)}"></label>
        <label>von<input type="text" name="off_von" inputmode="numeric" maxlength="5" autocomplete="off" placeholder="Teilnehmer" value="${esc(f.off_von)}"></label>
      </div>
      <h3 class="ra-h">Reihe<small>gleicher Wettkampf über die Jahre, sonst leer</small></h3>
      <div class="css-grid">
        <label class="span2">Reihe<select name="serie"><option value="">Keine Reihe</option>${R.map(([k, n]) => `<option value="${esc(k)}"${f.serie === k ? " selected" : ""}>${esc(n)}</option>`).join("")}<option value="__neu"${neu ? " selected" : ""}>Neue Reihe …</option></select></label>
        <label class="span2" data-rb-neu-reihe${neu ? "" : " hidden"}>Name der neuen Reihe<input type="text" name="serie_name" maxlength="80" autocomplete="off" placeholder="z. B. Bike-Marathon Ende August" value="${esc(f.serie_name)}"></label>
        <label class="span2">Notiz (freiwillig)<textarea name="notiz" rows="2" maxlength="500">${esc(f.notiz)}</textarea></label>
      </div>
      <p class="hint down" role="alert" data-rb-fehler${SD.fehler ? "" : " hidden"}>${esc(SD.fehler)}</p>
      ${SD.id ? `<div class="rb-loeschen" data-rb-loeschen>${SD.loeschen ? `<button type="button" class="btn rn-weg" data-rb-weg>Wirklich löschen</button><button type="button" class="btn" data-rb-nicht>Behalten</button>` : `<button type="button" class="btn" data-rb-frage>Rennen löschen</button>`}</div>` : ""}
    </form>`;
    const ov = unter("rb-form", SD.id ? "Rennen ändern" : "Rennen eintragen", inner, () => { SD.f = null; SD.id = null; SD.loeschen = false; if (id) U.rennen(id); else haupt(); }, pille("data-rb-speichern", "Speichern ✓"));
    const fm = ov.querySelector("[data-rb-form]");
    const sportZeichnen = () => ov.querySelectorAll("[data-rb-sport]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.rbSport === SD.f.sport)));
    const aktNeu = () => { ov.querySelector("[data-rb-akt]").innerHTML = aktHTML(); };
    ov.querySelectorAll("[data-rb-sport]").forEach((b) => (b.onclick = () => { lies(ov); SD.f.sport = b.dataset.rbSport; SD.fehler = ""; vorwaehlen(); sportZeichnen(); aktNeu(); }));
    fm.addEventListener("change", (ev) => {
      const n = ev.target && ev.target.name;
      if (n === "datum") { lies(ov); SD.fehler = ""; vorwaehlen(); aktNeu(); }
      else if (n === "serie") { lies(ov); ov.querySelector("[data-rb-neu-reihe]").hidden = SD.f.serie !== "__neu"; }
    });
    fm.addEventListener("submit", (ev) => { ev.preventDefault(); speichern(ov); });
    ov.querySelector("[data-rb-speichern]").onclick = () => speichern(ov);
    const fr = ov.querySelector("[data-rb-frage]"); if (fr) fr.onclick = () => { lies(ov); SD.loeschen = true; U.form(SD.id); };
    const ni = ov.querySelector("[data-rb-nicht]"); if (ni) ni.onclick = () => { lies(ov); SD.loeschen = false; U.form(SD.id); };
    const we = ov.querySelector("[data-rb-weg]"); if (we) we.onclick = async () => { const i = SD.id; await RNUI().entfernen(i); SD.f = null; SD.id = null; SD.loeschen = false; haupt(); };
  };
  async function speichern(ov) {
    lies(ov);
    const r = await RNUI().sichern(SD.f, SD.id);
    if (r.fehler) { SD.fehler = r.fehler; const p = ov.querySelector("[data-rb-fehler]"); if (p) { p.textContent = r.fehler; p.hidden = false; p.scrollIntoView({ block: "nearest" }); } return; }
    const neuId = r.eintrag.id; SD.f = null; SD.id = null; SD.fehler = ""; SD.loeschen = false;
    U.rennen(neuId);
  }
})();
