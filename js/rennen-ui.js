/* V9.99.11 rennen-1.0, rennen-erfassen-1.0, rennen-verlauf-1.0, rennen-ueberlagerung-1.0 Oberfläche zu js/rennen.js: Ansicht «Rennen» unter Analyse – vergangene Wettkämpfe aus den eigenen Aktivitäten, Serien (gleicher Wettkampf über die Jahre)
   im Vergleich, Einordnung der Läufe gegen die aktiven Zonen, Tempo und Puls je Abschnitt. Nur Darstellung: nichts davon ändert den Plan oder die Daten. */
(function () {
  "use strict";
  const U = (window.RNUI = window.RNUI || {});
  const UI = () => window.V5UI, RN = () => window.RN, V6 = () => window.V6, FK = () => window.FK;
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const komma = (x, n) => (isNum(x) ? x.toFixed(n == null ? 0 : n).replace(".", ",") : "–");
  const vz = (n) => (n > 0 ? "+" : n < 0 ? "−" : "±");
  const $ = (id) => document.getElementById(id);
  let C = null;
  const bereit = () => { C = UI() && UI().C; return !!(C && C.D && RN() && V6()); };
  const datum = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("de-CH", { day: "numeric", month: "long", year: "numeric" });
  const kurz = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("de-CH", { day: "numeric", month: "numeric", year: "2-digit" });
  const SP = { schwimm: "Schwimmen", rad: "Rad", lauf: "Laufen" };
  const spVar = (k) => `var(--sp-${["rad", "lauf", "schwimm"].includes(k) ? k : "andere"})`;
  const ZVAR = ["--zc-z1", "--zc-z2", "--zc-z3", "--zc-z4", "--zc-z5"];

  /** Tempo je Sportart: Laufen min/km, Rad km/h, Schwimmen min/100 m. */
  function tempoText(t) {
    if (t.sport === "lauf") return t.pace_s ? `${RN().pace(t.pace_s)} /km` : "–";
    if (t.sport === "schwimm") return t.km && t.bewegt_s ? `${RN().pace(t.bewegt_s / (t.km * 10))} /100 m` : "–";
    return t.kmh ? `${komma(t.kmh, 1)} km/h` : "–";
  }
  const zelle = (w, l) => `<div><b>${w}</b><span>${esc(l)}</span></div>`;

  function teilHTML(t, einordnung) {
    const z = [zelle(RN().hms(t.zeit_s), "Zeit"), zelle(t.km ? komma(t.km, t.sport === "schwimm" ? 2 : 1) + " km" : "–", "Distanz"), zelle(tempoText(t), t.sport === "rad" ? "Ø Geschw." : "Ø Tempo"),
      zelle(isNum(t.hr) ? komma(t.hr) : "–", "Ø Puls")];
    if (t.hm != null && t.sport !== "schwimm") z.push(zelle(komma(t.hm) + " m", "Höhenmeter"));
    if (t.sport === "rad") { if (t.watt) z.push(zelle(komma(t.watt) + " W", "Ø Leistung")); if (t.np) z.push(zelle(komma(t.np) + " W", "NP")); }
    const bewegt = t.bewegt_s && t.zeit_s && t.zeit_s - t.bewegt_s > Math.max(60, t.zeit_s * 0.01) ? `<p class="rn-fuss">In Bewegung ${RN().hms(t.bewegt_s)}, Rest Pausen und Stillstand.</p>` : "";
    const zonen = t.zonen_pct && t.sport !== "schwimm" ? `<div class="rn-zonen" role="img" aria-label="Zeit in den Pulszonen von Garmin: ${t.zonen_pct.map((p, i) => `Z${i + 1} ${p} %`).join(", ")}">${t.zonen_pct.map((p, i) => (p > 0 ? `<i style="flex:${p};background:var(${ZVAR[i]})"></i>` : "")).join("")}</div>
      <p class="rn-fuss">Zeit in den Pulszonen (Garmin-Zonen am Renntag): ${t.zonen_pct.map((p, i) => `Z${i + 1} ${p} %`).join(" · ")}</p>` : "";
    const h = t.haelften && t.sport === "rad" ? `<p class="rn-fuss">1. → 2. Hälfte: ${komma(t.haelften.x1)} → ${komma(t.haelften.x2)} W${isNum(t.haelften.h1) && isNum(t.haelften.h2) ? `, Puls ${komma(t.haelften.h1)} → ${komma(t.haelften.h2)}` : ""}</p>`
      : t.haelften && t.sport === "lauf" && isNum(t.haelften.h1) && isNum(t.haelften.h2) ? `<p class="rn-fuss">1. → 2. Hälfte: Puls ${komma(t.haelften.h1)} → ${komma(t.haelften.h2)} bei ${komma(t.haelften.x1, 1)} → ${komma(t.haelften.x2, 1)} km/h</p>` : "";
    return `<section class="rn-teil"><h3><i style="background:${spVar(t.sport)}"></i>${esc(SP[t.sport] || t.typ || t.sport)} <small>${esc(t.name)}</small></h3>
      <div class="rn-zahlen">${z.join("")}</div>${bewegt}${zonen}${h}${abschnitte(t)}${verlaufBlock(t, einordnung)}</section>`;
  }
  /** Verlauf aus den Sekundenreihen (V9.99.9 rennen-verlauf-1.0): Knopf, die Reihe wird erst beim Antippen geladen und entschlüsselt; fertige Blöcke bleiben beim Neuzeichnen stehen. */
  function verlaufBlock(t, o) {
    if (t.sport !== "lauf" && t.sport !== "rad") return "";
    const ref = t.sport === "lauf" && o ? { tempo: o.tempo ? [{ wert: o.tempo.lt1_s, name: "LT1" }, { wert: o.tempo.lt2_s, name: "LT2" }] : null, puls: o.puls ? [{ wert: o.puls.lt1, name: "LT1" }, { wert: o.puls.lt2, name: "LT2" }] : null } : null;
    st.refs = st.refs || {}; st.refs[t.id] = ref;
    return `<div class="rn-vl" data-rn-vl="${esc(t.id)}">${st.vl.has(t.id) ? st.vl.get(t.id) : `<button type="button" class="btn" data-rn-vl-knopf="${esc(t.id)}">Verlauf anzeigen</button>`}</div>`;
  }
  async function ladeVerlauf(box, id) {
    const feld = [...box.querySelectorAll("[data-rn-vl]")].find((x) => x.dataset.rnVl === id); if (!feld) return;
    const a = (C.D.activities || []).find((x) => String(x.id) === String(id));
    feld.innerHTML = `<p class="hint">Lade die Sekundenwerte …</p>`;
    try {
      if (!a || !window.EX || !EX.lade) throw new Error("Sekundenwerte nicht verfügbar.");
      const S = await EX.lade(a);
      const html = window.RV.html(window.RV.verlauf(S, a.sport), (st.refs || {})[id]);
      st.vl.set(id, html); feld.innerHTML = html;
    } catch (e) {
      feld.innerHTML = `<p class="hint">${esc(e && e.message ? e.message : "Sekundenwerte nicht geladen.")}</p><button type="button" class="btn" data-rn-vl-knopf="${esc(id)}">Nochmals versuchen</button>`;
      feld.querySelector("[data-rn-vl-knopf]").addEventListener("click", () => ladeVerlauf(box, id));
    }
  }
  /** Tempo und Puls in den gespeicherten Abschnitten der Aktivität (0–5, 5–10, 10–20 Minuten, danach der Rest; nur Laufen). Zeigt, wie der Puls bei gleichem Tempo steigt. */
  function abschnitte(t) {
    const S = (t.splits || []).filter((s) => isNum(s.pace) && isNum(s.hr));
    if (t.sport !== "lauf" || S.length < 3) return "";
    const min = (v) => Math.round(v / 60), name = (s) => (s.bis == null ? `ab Minute ${min(s.von)}` : `Minute ${min(s.von)}–${min(s.bis)}`);
    return `<div class="rn-tabelle rn-abschn"><table><thead><tr><th>Abschnitt</th><th scope="col">Tempo</th><th scope="col">Puls</th></tr></thead><tbody>
      ${S.map((s) => `<tr><th scope="row">${name(s)}</th><td>${RN().pace(s.pace)} /km</td><td>${komma(s.hr)}</td></tr>`).join("")}</tbody></table></div>
      <p class="rn-fuss">Der Puls steigt über das Rennen von ${komma(S[0].hr)} auf ${komma(S[S.length - 1].hr)}${Math.abs(S[S.length - 1].pace - S[0].pace) <= 10 ? " bei fast gleichem Tempo" : ""}.</p>`;
  }
  function einordnungHTML(o) {
    if (!o) return "";
    const Z = [];
    if (o.tempo) {
      const t = o.tempo, s = t.gegen_lt2_s;
      Z.push(`Tempo ${RN().pace(t.pace_s)} /km${t.zone ? ` (${t.zone})` : ""}: ${s === 0 ? "genau auf" : `${Math.abs(s)} s/km ${s < 0 ? "schneller" : "langsamer"} als`} LT2 (${RN().pace(t.lt2_s)}), ${Math.abs(t.gegen_lt1_s)} s/km ${t.gegen_lt1_s < 0 ? "schneller" : "langsamer"} als LT1 (${RN().pace(t.lt1_s)})`);
    }
    if (o.puls) {
      const p = o.puls;
      const rel = (d) => `${Math.abs(d)} ${d < 0 ? "unter" : "über"}`;
      Z.push(`Ø Puls ${komma(p.hr)}${p.zone ? ` (${p.zone})` : ""}: ${rel(p.gegen_lt2)} dem Puls an LT2 (${p.lt2}), ${rel(p.gegen_lt1)} dem an LT1 (${p.lt1})`);
    }
    return `<section class="rn-einordnung"><h3>Einordnung gegen deine Zonen</h3><ul>${Z.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
      <p class="rn-fuss">Gegen das aktive Zonenprofil${o.gueltig_ab ? ` (gültig ab ${esc(datum(o.gueltig_ab))})` : ""}, nicht gegen die Zonen am Renntag. Rennen und Test liegen unter verschiedenen Bedingungen (Aufregung, Ermüdung, Wetter, Strecke); der Puls im Rennen liegt bei gleichem Tempo meist höher als im Stufentest.</p></section>`;
  }
  /** V9.99.15 rennen-offiziell-1.0: offizielle Zeit mit Platz und Kategorie; die Aufzeichnung steht daneben (sie weicht um Sekunden bis Minuten ab). */
  function offiziellHTML(r) {
    const o = r.offiziell; if (!o) return "";
    const rang = (p, v) => `Rang ${komma(p)}${isNum(v) ? " von " + komma(v) : ""}`;
    const T = [];
    if (isNum(o.platz)) T.push(`${rang(o.platz, o.von)}${o.liste ? " (" + esc(o.liste) + ")" : ""}`);
    if (o.kat && isNum(o.kat.platz)) T.push(`${esc(o.kat.name)}: ${rang(o.kat.platz, o.kat.von)}`);
    const d = r.diff_s, auf = isNum(r.gesamt_s) ? `Aufzeichnung ${RN().hms(r.gesamt_s)}${isNum(d) && d ? ` (${d > 0 ? "+" : "−"}${RN().hms(Math.abs(d))})` : ""}` : "";
    const fuss = [auf, o.quelle ? "Quelle: " + esc(o.quelle) : ""].filter(Boolean).join(" · ");
    return `<section class="rn-off"><p class="rn-off-z"><b>Offizielle Zeit ${RN().hms(o.zeit_s)}</b>${T.length ? " · " + T.join(" · ") : ""}</p>${fuss ? `<p class="rn-fuss">${fuss}. Die Aufzeichnung kann um Sekunden bis Minuten abweichen.</p>` : ""}</section>`;
  }
  function rennenHTML(r, offen) {
    const tri = r.teile.length > 1;
    const kopf = `<span class="rn-name"><b>${esc(r.name)}</b><small>${esc(datum(r.datum))}</small></span><span class="rn-zeit"><b>${RN().hms(r.offiziell ? r.offiziell.zeit_s : r.gesamt_s)}</b><small>${[r.offiziell ? "offiziell" : "", tri ? "Gesamt" : r.km ? komma(r.km, 1) + " km" : ""].filter(Boolean).join(" · ")}</small></span>`;
    const uebergang = r.uebergaenge_s && r.uebergaenge_s.length ? `<p class="rn-fuss">Übergänge: ${r.uebergaenge_s.map((s, i) => `${i === 0 ? "T1" : "T2"} ${RN().hms(s)}`).join(" · ")}</p>` : "";
    return `<details class="card rn-karte" data-rn-id="${esc(r.id)}"${offen ? " open" : ""}><summary><span class="rn-logo" data-rn-logo="${esc(r.name)}" hidden></span>${kopf}<span class="rn-pf">${V6().icon("weiter", 18)}</span></summary>
      <div class="rn-bild" data-rn-bild="rennen-${esc(String(r.datum || "").replace(/-/g, ""))}" hidden></div>
      ${offiziellHTML(r)}${r.teile.map((t) => teilHTML(t, r.einordnung)).join("")}${uebergang}${einordnungHTML(r.einordnung)}
      ${r.hinweise.map((h) => `<p class="rn-fuss">${esc(h)}</p>`).join("")}${r.notiz ? `<p class="rn-notiz">${esc(r.notiz)}</p>` : ""}
      ${U._lokal && U._lokal.has(r.id) ? `<p class="rn-fuss">Auf diesem Gerät gespeichert, kommt mit dem nächsten Update in die Daten.</p>` : ""}
      <div class="rn-aktionen"><button type="button" class="btn" data-rn-aendern="${esc(r.id)}">Ändern</button>${st.loeschen === r.id
        ? `<button type="button" class="btn rn-weg" data-rn-loeschen="${esc(r.id)}">Wirklich löschen</button><button type="button" class="btn" data-rn-nicht>Behalten</button>`
        : `<button type="button" class="btn" data-rn-frage="${esc(r.id)}">Löschen</button>`}</div></details>`;
  }
  /* ---- Rennen derselben Reihe übereinander (V9.99.11 rennen-ueberlagerung-1.0): die Reihen werden erst beim Antippen geladen ---- */
  /** Knopf oder fertiger Vergleich unter der Serien-Tabelle (nur Lauf oder Rad, mindestens zwei Teilnahmen mit je einer Aktivität). */
  function ueberBlock(s) {
    const Z = s.zeilen.filter((z) => z.aid && (z.sport === "rad" || z.sport === "lauf"));
    if (Z.length < 2 || Z.some((z) => z.sport !== Z[0].sport)) return "";
    st.ueItems[s.serie] = Z.slice(-4).map((z) => ({ id: z.aid, sport: z.sport, name: z.name, label: kurz(z.datum) }));
    return `<div class="rn-ue" data-rn-ue="${esc(s.serie)}">${st.ue.has(s.serie) ? ueInnen(s.serie) : `<button type="button" class="btn" data-rn-ue-knopf="${esc(s.serie)}">Verlauf übereinanderlegen</button>`}</div>`;
  }
  /** Inhalt des Vergleichs: Wahl der Achse und die Grafik der gewählten Achse. */
  function ueInnen(serie) {
    const c = st.ue.get(serie); if (!c) return "";
    const kn = (m, t) => `<button type="button" class="btn${c.modus === m ? " primary" : ""}" data-rn-ue-modus="${m}" data-rn-ue-serie="${esc(serie)}" aria-pressed="${c.modus === m}">${t}</button>`;
    return `<div class="rn-ue-modus" role="group" aria-label="Achse des Vergleichs">${kn("zeit", "Nach Zeit")}${kn("dist", "Nach Distanz")}</div>${c.html[c.modus]}`;
  }
  function ueBinden(feld) {
    for (const b of feld.querySelectorAll("[data-rn-ue-modus]")) b.addEventListener("click", () => {
      const c = st.ue.get(b.dataset.rnUeSerie); if (!c) return;
      c.modus = b.dataset.rnUeModus; feld.innerHTML = ueInnen(b.dataset.rnUeSerie); ueBinden(feld);
    });
  }
  async function ladeUeber(box, serie) {
    const feld = [...box.querySelectorAll("[data-rn-ue]")].find((x) => x.dataset.rnUe === serie); if (!feld) return;
    const items = st.ueItems[serie] || [];
    feld.innerHTML = `<p class="hint">Lade die Sekundenwerte …</p>`;
    try {
      if (!window.EX || !EX.lade || !window.RV) throw new Error("Sekundenwerte nicht verfügbar.");
      const geladen = [];
      for (const it of items) {
        const a = (C.D.activities || []).find((x) => String(x.id) === String(it.id));
        if (!a) throw new Error(`${it.label}: Aktivität nicht gefunden.`);
        try { geladen.push({ name: it.name, label: it.label, sport: it.sport, S: await EX.lade(a) }); }
        catch (e) { throw new Error(`${it.label}: ${e && e.message ? e.message : "Sekundenwerte nicht geladen."}`); }
      }
      const modus = RV.empfehlung(geladen);
      st.ue.set(serie, { modus, html: { zeit: RV.ueberHTML(RV.ueber(geladen, "zeit")), dist: RV.ueberHTML(RV.ueber(geladen, "dist")) } });
      feld.innerHTML = ueInnen(serie); ueBinden(feld);
    } catch (e) {
      feld.innerHTML = `<p class="hint">${esc(e && e.message ? e.message : "Sekundenwerte nicht geladen.")}</p><button type="button" class="btn" data-rn-ue-knopf="${esc(serie)}">Nochmals versuchen</button>`;
      feld.querySelector("[data-rn-ue-knopf]").addEventListener("click", () => ladeUeber(box, serie));
    }
  }
  function serieHTML(s) {
    const Z = s.zeilen, zeile = (l, f) => `<tr><th scope="row">${esc(l)}</th>${Z.map(f).map((c) => `<td>${c}</td>`).join("")}</tr>`;
    const dl = (z, k, n, einheit) => (z.diff && isNum(z.diff[k]) ? `<small>${vz(z.diff[k])}${komma(Math.abs(z.diff[k]), n)}${einheit}</small>` : "");
    return `<section class="card rn-serie"><div class="card-head"><div><h2>${esc(s.name)} im Vergleich</h2><div class="sub">${Z.length} Teilnahmen · gleicher Wettkampf über die Jahre</div></div></div>
      <div class="rn-tabelle"><table><thead><tr><th></th>${Z.map((z) => `<th scope="col">${kurz(z.datum)}</th>`).join("")}</tr></thead><tbody>
        ${zeile("Zeit", (z) => (isNum(z.off_s) ? RN().hms(z.off_s) : RN().hms(z.gesamt_s) + (Z.some((x) => isNum(x.off_s)) ? "<small>Aufzeichnung</small>" : "")))}${Z.some((z) => isNum(z.platz)) ? zeile("Rang", (z) => (isNum(z.platz) ? komma(z.platz) + (isNum(z.von) ? " von " + komma(z.von) : "") : "–")) : ""}${zeile("Distanz", (z) => (isNum(z.km) ? komma(z.km, 1) + " km" : "–") + dl(z, "km", 1, " km"))}${zeile("Höhenmeter", (z) => (isNum(z.hm) ? komma(z.hm) + " m" : "–"))}
        ${zeile("Ø Geschwindigkeit", (z) => (isNum(z.kmh) ? komma(z.kmh, 1) + " km/h" : "–") + dl(z, "kmh", 1, ""))}${zeile("Ø Puls", (z) => (isNum(z.hr) ? komma(z.hr) : "–") + dl(z, "hr", 0, ""))}
        ${zeile("Ø Leistung", (z) => (isNum(z.np) ? "NP " + komma(z.np) + " W" : "–") + dl(z, "np", 0, " W"))}${zeile("Belastung (TSS)", (z) => (isNum(z.tss) ? komma(z.tss) : "–"))}
        ${zeile("Puls 1. → 2. Hälfte", (z) => (isNum(z.h1) && isNum(z.h2) ? `${komma(z.h1)} → ${komma(z.h2)}` : "–"))}</tbody></table></div>
      <p class="rn-fuss">${s.strecken_verschieden ? "Die Strecken sind verschieden lang: Zeit und Distanz sind nicht direkt vergleichbar. Aussagekräftig sind Puls und Leistung nur bei gleicher Strecke und ähnlichen Bedingungen. " : ""}Die kleinen Zahlen unter den Werten zeigen den Unterschied zum vorherigen Rennen der Reihe.</p>${ueberBlock(s)}</section>`;
  }
  /* ---- Rennen eintragen, ändern, löschen (V9.99.6 rennen-erfassen-1.0) ---- */
  const st = { offen: false, id: null, f: null, fehler: "", loeschen: null, auf: null, vl: new Map(), ue: new Map(), ueItems: {} };   // auf: Kennungen der aufgeklappten Karten (null = nur die neueste)
  const heute = () => (C && C.iso && C.today ? C.iso(C.today) : new Date().toISOString().slice(0, 10));
  const leer = () => ({ name: "", datum: heute(), sport: "", aktivitaeten: [], serie: "", serie_name: "", notiz: "", off_zeit: "", off_platz: "", off_von: "", off_alt: null, gewaehlt: false });
  const stunden = (s) => (isNum(s) ? RN().hms(s) : "–");
  /** Reihen, die es schon gibt (Kennung + Name), für die Auswahl. */
  function reihen(liste) {
    const m = new Map();
    for (const r of liste) if (r.serie && !m.has(r.serie)) m.set(r.serie, r.serie_name || r.name);
    return [...m.entries()];
  }
  function formHTML(D, liste) {
    const f = st.f, kand = f.datum && f.sport ? RN().kandidaten(D.activities, f.datum, f.sport) : [];
    const R = reihen(liste), neu = f.serie === "__neu";
    const aktHTML = !f.datum || !f.sport ? `<p class="hint">Wähle Datum und Sportart, dann erscheinen die Aktivitäten dieses Tages.</p>`
      : !kand.length ? `<p class="hint">An diesem Tag gibt es keine passende Aktivität.</p>`
      : kand.map((k) => `<label class="rn-akt"><input type="checkbox" name="akt" value="${esc(k.id)}"${f.aktivitaeten.includes(k.id) ? " checked" : ""}>
          <span><b>${esc(k.name || SP[k.sport] || k.sport)}</b><small>${esc(SP[k.sport] || k.sport)}${k.start ? " · " + esc(k.start) : ""}${k.km ? " · " + komma(k.km, 1) + " km" : ""} · ${stunden(k.dauer_s)}</small></span></label>`).join("");
    return `<form class="card rn-form" data-rn-form novalidate>
      <div class="card-head"><div><h2>${st.id ? "Rennen ändern" : "Rennen eintragen"}</h2><div class="sub">Zahlen kommen aus den gewählten Aktivitäten, nichts wird geschätzt.</div></div></div>
      <div class="css-grid">
        <label class="span2">Name<input type="text" name="name" maxlength="80" autocomplete="off" placeholder="z. B. Halbmarathon Tessin" value="${esc(f.name)}" required></label>
        <label>Datum<input type="date" name="datum" max="${esc(heute())}" value="${esc(f.datum)}" required></label>
        <label>Sportart<select name="sport"><option value="">Wählen</option>${[["lauf", "Laufen"], ["rad", "Rad (auch Mountainbike)"], ["triathlon", "Triathlon"]].map(([v, t]) => `<option value="${v}"${f.sport === v ? " selected" : ""}>${t}</option>`).join("")}</select></label>
      </div>
      <fieldset class="rn-aktwahl"><legend>Aktivitäten</legend>${aktHTML}</fieldset>
      <fieldset class="rn-offwahl"><legend>Offizielle Zeit (freiwillig)</legend><div class="css-grid">
        <label class="span2">Zeit laut Rangliste<input type="text" name="off_zeit" maxlength="12" autocomplete="off" placeholder="h:mm:ss, z. B. 1:27:13" value="${esc(f.off_zeit)}"></label>
        <label>Platz<input type="text" name="off_platz" inputmode="numeric" maxlength="5" autocomplete="off" placeholder="z. B. 83" value="${esc(f.off_platz)}"></label>
        <label>von<input type="text" name="off_von" inputmode="numeric" maxlength="5" autocomplete="off" placeholder="Teilnehmer" value="${esc(f.off_von)}"></label>
      </div></fieldset>
      <div class="css-grid">
        <label class="span2">Reihe (gleicher Wettkampf über die Jahre, sonst leer)<select name="serie"><option value="">Keine Reihe</option>${R.map(([id, n]) => `<option value="${esc(id)}"${f.serie === id ? " selected" : ""}>${esc(n)}</option>`).join("")}<option value="__neu"${neu ? " selected" : ""}>Neue Reihe …</option></select></label>
        ${neu ? `<label class="span2">Name der neuen Reihe<input type="text" name="serie_name" maxlength="80" autocomplete="off" placeholder="z. B. Bike-Marathon Ende August" value="${esc(f.serie_name)}"></label>` : ""}
        <label class="span2">Notiz (freiwillig)<textarea name="notiz" rows="2" maxlength="500">${esc(f.notiz)}</textarea></label>
      </div>
      ${st.fehler ? `<p class="hint down" role="alert">${esc(st.fehler)}</p>` : ""}
      <div class="rn-aktionen"><button type="submit" class="btn primary">Speichern</button><button type="button" class="btn" data-rn-abbruch>Abbrechen</button></div></form>`;
  }
  /** Felder aus dem Formular in den Zustand lesen (ohne neu zu zeichnen). */
  function lies(box) {
    const fm = box.querySelector("[data-rn-form]"); if (!fm) return;
    const v = (n) => (fm.elements[n] ? fm.elements[n].value : "");
    const alt = st.f;
    st.f = { name: v("name"), datum: v("datum"), sport: v("sport"), aktivitaeten: [...fm.querySelectorAll("input[name=akt]:checked")].map((x) => x.value),
      serie: v("serie"), serie_name: fm.elements.serie_name ? v("serie_name") : alt.serie_name, notiz: v("notiz"),
      off_zeit: v("off_zeit"), off_platz: v("off_platz"), off_von: v("off_von"), off_alt: alt.off_alt || null, gewaehlt: alt.gewaehlt };
    if (fm.querySelector("input[name=akt]")) st.f.gewaehlt = true;
  }
  /** Beim Wechsel von Datum oder Sportart die Aktivitäten dieses Tages vorwählen (Triathlon: alle in Startreihenfolge). */
  function vorwaehlen() {
    const f = st.f, k = f.datum && f.sport ? RN().kandidaten(C.D.activities, f.datum, f.sport) : [];
    f.aktivitaeten = f.sport === "triathlon" ? k.map((x) => x.id) : k.length === 1 ? [k[0].id] : [];
  }
  function oeffnen(r) {
    st.offen = true; st.fehler = ""; st.loeschen = null;
    if (r) { st.id = r.id; st.f = { name: r.name, datum: r.datum, sport: r.sport, aktivitaeten: (r.aktivitaeten || []).map(String), serie: r.serie || "", serie_name: r.serie_name || "", notiz: r.notiz || "", gewaehlt: true,
      off_zeit: r.offiziell && isNum(r.offiziell.zeit_s) ? RN().hms(r.offiziell.zeit_s) : "", off_platz: r.offiziell && isNum(r.offiziell.platz) ? String(r.offiziell.platz) : "", off_von: r.offiziell && isNum(r.offiziell.von) ? String(r.offiziell.von) : "", off_alt: r.offiziell || null }; }
    else { st.id = null; st.f = leer(); }
  }
  const inbox = () => { const I = UI() && UI().Inbox; return I && I.data ? I : null; };
  /** V9.99.49 rennen-blatt-1.0: Kern des Speicherns, gemeinsam für die Seite und das Blatt «Rennen eintragen» (f = Felder des Formulars, id = Kennung beim Ändern).
   *  → { fehler } oder { eintrag }; gespeichert ist erst, wenn { eintrag } zurückkommt. */
  U.sichern = async function (f, id) {
    if (!bereit()) return { fehler: "Seite nicht bereit." };
    const I = inbox(); if (!I) return { fehler: "Speicher auf diesem Gerät nicht bereit." };
    const liste = aktuelle();
    const aus = RN().aus({ id, name: f.name, datum: f.datum, sport: f.sport, aktivitaeten: reihenfolge(f), serie: f.serie && f.serie !== "__neu" ? f.serie : "",
      serie_name: f.serie === "__neu" ? f.serie_name : f.serie ? (reihen(liste).find(([k]) => k === f.serie) || [])[1] || "" : "", notiz: f.notiz,
      off_zeit: f.off_zeit, off_platz: f.off_platz, off_von: f.off_von, off_alt: f.off_alt }, C.D.activities, liste.map((r) => r.id));
    if (aus.fehler) return { fehler: aus.fehler };
    const e = aus.eintrag;
    if (f.serie && f.serie !== "__neu") e.serie = f.serie;
    await I.upsert("rennen", e);
    if ((I.data.rennen_entfernt || []).includes(e.id)) { I.data.rennen_entfernt = I.data.rennen_entfernt.filter((x) => x !== e.id); if (I.data.eg && I.data.eg.gesendet) delete I.data.eg.gesendet["rennen_entfernt|" + e.id]; await I.save(); }
    return { eintrag: e };
  };
  async function speichern(box) {
    lies(box);
    const r = await U.sichern(st.f, st.id);
    if (r.fehler) { st.fehler = r.fehler; return U.zeichnen(); }
    st.offen = false; st.id = null; st.f = null; st.fehler = ""; st.auf = new Set([r.eintrag.id]);
    U.zeichnen();
  }
  /** Die gewählten Aktivitäten in der Reihenfolge ihres Starts. */
  function reihenfolge(f) {
    const k = RN().kandidaten(C.D.activities, f.datum, f.sport).map((x) => x.id);
    return f.aktivitaeten.slice().sort((a, b) => (k.indexOf(a) < 0 ? 99 : k.indexOf(a)) - (k.indexOf(b) < 0 ? 99 : k.indexOf(b)));
  }
  /** V9.99.49: Rennen löschen (gemeinsam für die Seite und das Blatt). */
  U.entfernen = async function (id) {
    if (!bereit()) return;
    const I = inbox(); if (!I) return;
    I.data.rennen = (I.data.rennen || []).filter((r) => r.id !== id);
    const gesendet = ((I.data.eg || {}).gesendet || {})["rennen|" + id];
    if (((C.D.rennen_ergebnisse || []).some((r) => r.id === id) || gesendet) && !(I.data.rennen_entfernt || []).includes(id)) (I.data.rennen_entfernt = I.data.rennen_entfernt || []).push(id);
    await I.save();
  };
  async function loeschen(id) {
    await U.entfernen(id);
    st.loeschen = null; U.zeichnen();
  }
  /** Rennen aus den Daten mit den Eingaben auf diesem Gerät. */
  function aktuelle() {
    const I = inbox();
    return RN().zusammen(C.D.rennen_ergebnisse, I && I.data.rennen, I && I.data.rennen_entfernt);
  }
  /** V9.99.49: Rennen mit den Eingaben auf diesem Gerät, Reihen und Kennungen der lokalen Einträge (für das Blatt «Rennen»). */
  U.liste = function () { return bereit() ? aktuelle() : []; };
  U.reihen = (liste) => reihen(liste);
  U.lokaleIds = function () { const I = inbox(); return new Set(((I && I.data.rennen) || []).map((r) => r.id)); };
  function verdrahten(box) {
    box.querySelector("[data-rn-neu]")?.addEventListener("click", () => { oeffnen(null); U.zeichnen(); box.querySelector("[data-rn-form] input[name=name]")?.focus(); });
    const fm = box.querySelector("[data-rn-form]");
    if (fm) {
      fm.addEventListener("submit", (ev) => { ev.preventDefault(); speichern(box); });
      fm.addEventListener("change", (ev) => {
        const n = ev.target && ev.target.name;
        if (n === "datum" || n === "sport") { lies(box); st.fehler = ""; vorwaehlen(); U.zeichnen(); }
        else if (n === "serie") { lies(box); U.zeichnen(); }
      });
      fm.querySelector("[data-rn-abbruch]")?.addEventListener("click", () => { st.offen = false; st.id = null; st.f = null; st.fehler = ""; U.zeichnen(); });
    }
    // V9.99.105 rennen-bild-1.0: eigenes Foto zum Rennen (verschlüsselt in bilder/, Schlüssel «rennen-JJJJMMTT»); ohne Foto bleibt das Feld versteckt. Nie in der Demo.
    if (!window.SPUREN_DEMO && window.V73UI && window.V73UI.bildLaden) for (const f of box.querySelectorAll("[data-rn-bild]")) {
      window.V73UI.bildLaden(f.dataset.rnBild).then((o) => { if (!o || !f.isConnected) return; f.style.setProperty("--hero-bild", `url('${o.url}')`); f.style.setProperty("--hero-pos", o.pos); f.hidden = false; }).catch((err) => console.error(err));
    }
    if (!window.SPUREN_DEMO && window.V73UI && window.V73UI.logoKey) for (const f of box.querySelectorAll("[data-rn-logo]")) {
      const k = window.V73UI.logoKey(f.dataset.rnLogo); if (!k) continue;
      window.V73UI.bildLaden(k).then((o) => { if (!o || !f.isConnected) return; f.style.setProperty("--hero-bild", `url('${o.url}')`); f.hidden = false; }).catch((err) => console.error(err));
    }
    for (const d of box.querySelectorAll("details.rn-karte")) d.addEventListener("toggle", () => { st.auf = new Set([...box.querySelectorAll("details.rn-karte[open]")].map((x) => x.dataset.rnId)); });   // Aufklappen merken: Neuzeichnen klappt nichts zu
    for (const b of box.querySelectorAll("[data-rn-vl-knopf]")) b.addEventListener("click", () => ladeVerlauf(box, b.dataset.rnVlKnopf));
    for (const b of box.querySelectorAll("[data-rn-ue-knopf]")) b.addEventListener("click", () => ladeUeber(box, b.dataset.rnUeKnopf));
    for (const f of box.querySelectorAll("[data-rn-ue]")) ueBinden(f);
    for (const b of box.querySelectorAll("[data-rn-aendern]")) b.addEventListener("click", () => { const r = aktuelle().find((x) => x.id === b.dataset.rnAendern); if (r) { oeffnen(r); U.zeichnen(); box.querySelector("[data-rn-form]")?.scrollIntoView({ block: "start" }); } });
    for (const b of box.querySelectorAll("[data-rn-frage]")) b.addEventListener("click", (ev) => { ev.preventDefault(); st.loeschen = b.dataset.rnFrage; U.zeichnen(); });
    for (const b of box.querySelectorAll("[data-rn-loeschen]")) b.addEventListener("click", () => loeschen(b.dataset.rnLoeschen));
    box.querySelector("[data-rn-nicht]")?.addEventListener("click", () => { st.loeschen = null; U.zeichnen(); });
  }
  U.html = function (D, profil) {
    const R = RN().alle(D, profil), S = RN().serien(R.rennen);
    const kopf = `<div class="rn-kopf"><p class="rn-intro">Vergangene Rennen aus deinen Aktivitäten. Tippe ein Rennen an für Einzelheiten.</p>${st.offen ? "" : `<button type="button" class="btn primary" data-rn-neu>+ Rennen eintragen</button>`}</div>${st.offen && st.f ? formHTML(D, D.rennen_ergebnisse || []) : ""}`;
    if (!R.rennen.length) return `${kopf}<p class="hint">Noch keine Rennen gespeichert. Tippe «+ Rennen eintragen»: Name, Datum und Sportart wählen, dann die Aktivitäten dieses Tages.</p>`;
    return `${kopf}${S.map(serieHTML).join("")}
      <div class="rn-liste">${R.rennen.map((r, i) => rennenHTML(r, st.auf ? st.auf.has(r.id) : i === 0)).join("")}</div>
      ${R.uebersprungen.length ? `<p class="rn-fuss">${R.uebersprungen.length} Eintrag${R.uebersprungen.length > 1 ? "e" : ""} nicht angezeigt: ${esc(R.uebersprungen.map((u) => u.grund).join("; "))}</p>` : ""}`;
  };
  U.zeichnen = function () {
    const box = $("rn-box"); if (!box || !bereit()) return;
    let profil = null; try { profil = FK().activeProfile(C.D.zonen, C.iso(C.today)); } catch (e) { profil = null; }
    const I = inbox(); U._lokal = new Set(((I && I.data.rennen) || []).map((r) => r.id));
    const liste = aktuelle();
    box.innerHTML = U.html(Object.assign({}, C.D, { rennen_ergebnisse: liste }), profil);
    verdrahten(box);
  };
  U.gezeigt = function (name) {
    if (name !== "rennen") return;
    const los = () => { try { U.zeichnen(); } catch (e) { console.error(e); const b = $("rn-box"); if (b) b.innerHTML = `<p class="hint">Nicht berechenbar.</p>`; } };
    if (typeof V5_READY !== "undefined") V5_READY.then(los); else los();
  };
})();
