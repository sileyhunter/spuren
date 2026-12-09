/* V9.99.4 rennen-1.0 Oberfläche zu js/rennen.js: Ansicht «Rennen» unter Analyse – vergangene Wettkämpfe aus den eigenen Aktivitäten, Serien (gleicher Wettkampf über die Jahre)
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

  function teilHTML(t) {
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
      <div class="rn-zahlen">${z.join("")}</div>${bewegt}${zonen}${h}${abschnitte(t)}</section>`;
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
  function rennenHTML(r, offen) {
    const tri = r.teile.length > 1;
    const kopf = `<span class="rn-name"><b>${esc(r.name)}</b><small>${esc(datum(r.datum))}</small></span><span class="rn-zeit"><b>${RN().hms(r.gesamt_s)}</b><small>${tri ? "Gesamt" : r.km ? komma(r.km, 1) + " km" : ""}</small></span>`;
    const uebergang = r.uebergaenge_s && r.uebergaenge_s.length ? `<p class="rn-fuss">Übergänge: ${r.uebergaenge_s.map((s, i) => `${i === 0 ? "T1" : "T2"} ${RN().hms(s)}`).join(" · ")}</p>` : "";
    return `<details class="card rn-karte"${offen ? " open" : ""}><summary>${kopf}<span class="rn-pf">${V6().icon("weiter", 18)}</span></summary>
      ${r.teile.map(teilHTML).join("")}${uebergang}${einordnungHTML(r.einordnung)}
      ${r.hinweise.map((h) => `<p class="rn-fuss">${esc(h)}</p>`).join("")}${r.notiz ? `<p class="rn-notiz">${esc(r.notiz)}</p>` : ""}</details>`;
  }
  function serieHTML(s) {
    const Z = s.zeilen, zeile = (l, f) => `<tr><th scope="row">${esc(l)}</th>${Z.map(f).map((c) => `<td>${c}</td>`).join("")}</tr>`;
    const dl = (z, k, n, einheit) => (z.diff && isNum(z.diff[k]) ? `<small>${vz(z.diff[k])}${komma(Math.abs(z.diff[k]), n)}${einheit}</small>` : "");
    return `<section class="card rn-serie"><div class="card-head"><div><h2>${esc(s.name)} im Vergleich</h2><div class="sub">${Z.length} Teilnahmen · gleicher Wettkampf über die Jahre</div></div></div>
      <div class="rn-tabelle"><table><thead><tr><th></th>${Z.map((z) => `<th scope="col">${kurz(z.datum)}</th>`).join("")}</tr></thead><tbody>
        ${zeile("Zeit", (z) => RN().hms(z.gesamt_s))}${zeile("Distanz", (z) => (isNum(z.km) ? komma(z.km, 1) + " km" : "–") + dl(z, "km", 1, " km"))}${zeile("Höhenmeter", (z) => (isNum(z.hm) ? komma(z.hm) + " m" : "–"))}
        ${zeile("Ø Geschwindigkeit", (z) => (isNum(z.kmh) ? komma(z.kmh, 1) + " km/h" : "–") + dl(z, "kmh", 1, ""))}${zeile("Ø Puls", (z) => (isNum(z.hr) ? komma(z.hr) : "–") + dl(z, "hr", 0, ""))}
        ${zeile("Ø Leistung", (z) => (isNum(z.np) ? "NP " + komma(z.np) + " W" : "–") + dl(z, "np", 0, " W"))}${zeile("Belastung (TSS)", (z) => (isNum(z.tss) ? komma(z.tss) : "–"))}
        ${zeile("Puls 1. → 2. Hälfte", (z) => (isNum(z.h1) && isNum(z.h2) ? `${komma(z.h1)} → ${komma(z.h2)}` : "–"))}</tbody></table></div>
      <p class="rn-fuss">${s.strecken_verschieden ? "Die Strecken sind verschieden lang: Zeit und Distanz sind nicht direkt vergleichbar. Aussagekräftig sind Puls und Leistung nur bei gleicher Strecke und ähnlichen Bedingungen. " : ""}Die kleinen Zahlen unter den Werten zeigen den Unterschied zum vorherigen Rennen der Reihe.</p></section>`;
  }
  U.html = function (D, profil) {
    const R = RN().alle(D, profil), S = RN().serien(R.rennen);
    if (!R.rennen.length) return `<p class="hint">Noch keine Rennen gespeichert. Claude trägt vergangene Rennen mit ihren Aktivitäten ein: sag einfach, welche Rennen es waren.</p>`;
    return `<p class="rn-intro">Vergangene Rennen aus deinen Aktivitäten. Tippe ein Rennen an für Einzelheiten.</p>${S.map(serieHTML).join("")}
      <div class="rn-liste">${R.rennen.map((r, i) => rennenHTML(r, i === 0)).join("")}</div>
      ${R.uebersprungen.length ? `<p class="rn-fuss">${R.uebersprungen.length} Eintrag${R.uebersprungen.length > 1 ? "e" : ""} nicht angezeigt: ${esc(R.uebersprungen.map((u) => u.grund).join("; "))}</p>` : ""}`;
  };
  U.zeichnen = function () {
    const box = $("rn-box"); if (!box || !bereit()) return;
    let profil = null; try { profil = FK().activeProfile(C.D.zonen, C.iso(C.today)); } catch (e) { profil = null; }
    box.innerHTML = U.html(C.D, profil);
  };
  U.gezeigt = function (name) {
    if (name !== "rennen") return;
    const los = () => { try { U.zeichnen(); } catch (e) { console.error(e); const b = $("rn-box"); if (b) b.innerHTML = `<p class="hint">Nicht berechenbar.</p>`; } };
    if (typeof V5_READY !== "undefined") V5_READY.then(los); else los();
  };
})();
