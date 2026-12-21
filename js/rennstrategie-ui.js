/* V9.99.113 rennstrategie-1.0 – Blatt «Rennstrategie» (Silas 17.12.2026: «wenn ich das Rennen anklicke, steht da eine Verpflegungs- und Pace-Strategie»).
   Öffnet sich aus dem Rennen-Blatt (js/v75-ui.js, Zeile «Rennstrategie»). Rechnet mit den Schwellen und der CSS des aktuellen Zonenprofils (V64UI.kontextFuer),
   dem letzten Gewicht und der Verpflegung der Seite (VPUI/VP); die Rechenlogik steht in js/rennstrategie.js (RST). Nichts davon wird gespeichert oder an Garmin gesendet. */
(function () {
  "use strict";
  const U = (window.RSUI = window.RSUI || {});
  const UI = () => window.V5UI, RST = () => window.RST, V6 = () => window.V6, V59 = () => window.V59, V64 = () => window.V64, P = () => window.V64UI, VP = () => window.VP, VPUI = () => window.VPUI;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const bereit = () => { const C = UI() && UI().C; return !!(C && C.D && RST() && V6() && V59() && V64() && P() && P().kontextFuer); };
  const ic = (k, w) => V6().icon(k, w || 16);
  const heute = () => { const C = UI().C; return C.iso(C.today); };
  const zone = (L, n) => (Array.isArray(L) ? L.find((z) => z && z.z === "Z" + n) || null : null);
  const kommaZahl = (x, n) => (Math.round(x * Math.pow(10, n)) / Math.pow(10, n)).toFixed(n).replace(".", ",");

  const neoS = () => { try { const E = window.V75UI && window.V75UI.einstellungen && window.V75UI.einstellungen(); return E && E.schwimm && isNum(E.schwimm.neo_s) ? E.schwimm.neo_s : null; } catch (e) { return null; } };
  /** Eingaben für RST.strategie aus dem aktuellen Zonenprofil der Seite (LT1 = Beginn von Z3, LT2 = Ende von Z3). */
  U.eingaben = function (r) {
    if (!bereit()) return null;
    try {
      const ds = heute(), dsPlan = r && r.date && r.date >= ds ? r.date : ds, K = P().kontextFuer(V64().montag(ds)) || {}, sk = K.skalen || {};
      const rw = zone(sk.rad_w, 3), lp = zone(sk.lauf_pace, 3), rh = zone(sk.rad_hf, 3), lh = zone(sk.lauf_hf, 3);
      const num = (z, k) => (z && isNum(z[k]) ? z[k] : null);
      const vp = VPUI(), c = {
        kg: vp && vp.gewicht ? vp.gewicht(ds) : null, lt1_w: num(rw, "von"), lt2_w: num(rw, "bis"), lt1_pace: num(lp, "von"), lt2_pace: num(lp, "bis"),
        lt1_hf_rad: num(rh, "von"), lt1_hf_lauf: num(lh, "von"), css_s: K.css && isNum(K.css.s) ? K.css.s : null,
        schweiss_ml_h: vp && vp.schweiss ? vp.schweiss() : null,
        neo_s: neoS()                                                        // neopren-tempo-1.0: Tempo im Neopren aus «Plan verwalten → Schwimmen»
      };
      c.verpflegung = function (e) {
        if (!vp || !VP()) return null;
        const R = vp.plan(dsPlan, e); if (!R) return null;
        return { R, K: VP().knapp(R, e, { naechsteStd: null }) };
      };
      return c;
    } catch (e) { console.error(e); return null; }
  };
  /** Strategie zu einem Rennen (oder null, wenn die Seite noch nicht bereit ist). */
  U.strategie = function (r) {
    if (!bereit() || !r) return null;
    const c = U.eingaben(r); if (!c) return null;
    try { return RST().strategie(r, c); } catch (e) { console.error(e); return null; }
  };
  /** Zeile für das Rennen-Blatt: «Rad 225 W · Lauf 4:50/km» oder ein Satz, was fehlt. */
  U.kurz = function (r) {
    const S = U.strategie(r); if (!S) return null;
    return RST().kurz(S) || (S.nur_verpflegung ? "Verpflegung nach der Zielzeit" : S.luecken[0] || "Zielwerte und Verpflegung");
  };

  const URTEIL = { passt: "gut", knapp: "bedingt", "zu ehrgeizig": "ungeeignet", "ohne Ziel": "offen", unvollständig: "offen" };
  const kachel = (t, w) => `<div class="rn-kachel"><small>${esc(t)}</small><b>${esc(w)}</b></div>`;
  const zeile = (t, x) => (x ? `<p class="vp-z"><b>${esc(t)}</b><span>${esc(x)}</span></p>` : "");
  const liste = (L) => (L && L.length ? `<ul class="vp-liste">${L.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "");
  function gross(w, sub) { return `<div class="vp-gross"><b>${esc(w)}</b><span>${esc(sub)}</span></div>`; }
  function vpBlock(titel, v) {
    if (!v) return "";
    if (v.g_h != null) return zeile(titel, `${v.g_h} g Kohlenhydrate pro Stunde · ≈ ${v.gramm} g gesamt`) + zeile("", v.wann) + zeile("", v.produkte.length ? `Produkte: ${v.produkte.join(", ")}` : "")
      + zeile("", v.hinweis);
    return zeile(titel, v.text || "nichts nötig – Wasser nach Durst");
  }

  U.html = function (r, S) {
    const R = RST(), T = r.sport === "triathlon", kl = S.klasseName ? ` · ${S.klasseName}` : "";
    const fehlt = S.luecken.length ? `<p class="warn-t">${esc(S.luecken.join(" "))}</p>` : "";
    let kopf = "";
    if (S.summe_s != null) {
      const res = S.reserve_s, resText = res == null ? "–" : res < 0 ? window.ZEIT.hms(-res) : window.ZEIT.diff(res);   // «Zu langsam um 11m» (der Titel sagt schon «zu langsam», kein zweites Minus)
      kopf = `<div class="rn-kacheln">${kachel("Prognose", R.zeit(S.summe_s))}${kachel("Zielzeit", S.ziel_s ? R.zeit(S.ziel_s) : "–")}
        ${kachel("Spanne", `${R.zeit(S.summe_von_s)}–${R.zeit(S.summe_bis_s)}`)}${kachel(res != null && res < 0 ? "Zu langsam um" : "Reserve", resText)}</div>`;
    } else if (S.ziel_s) kopf = `<div class="rn-kacheln">${kachel("Zielzeit", R.zeit(S.ziel_s))}${kachel("Strecke", S.rad ? `${kommaZahl(S.rad.strecke_km, 0)} km` : S.lauf ? `${kommaZahl(S.lauf.strecke_km, 1)} km` : S.schwimm ? `${S.schwimm.strecke_m} m` : "–")}</div>`;
    const urteil = S.urteil_text ? `<p class="rs-urteil" data-urteil="${esc(URTEIL[S.urteil] || "offen")}"><i aria-hidden="true"></i><span>${S.urteil ? `<b>${esc(S.urteil)}.</b> ` : ""}${esc(S.urteil_text)}</span></p>` : "";
    const teile = S.teile.length ? `<h3 class="abschnitt">${ic("tacho", 15)}Teilstrecken</h3><ul class="rn-etappen rs-teile">${S.teile.map((t) => `<li>${ic(t.sport || "uhr", 22)}<span class="rs-t"><b>${esc(t.titel)}</b>${t.strecke ? `<small>${esc(t.strecke)}</small>` : ""}${t.ziel ? `<small>${esc(t.ziel)}</small>` : ""}</span><span>${t.zeit_s != null ? esc(R.zeit(t.zeit_s)) : "–"}</span></li>`).join("")}</ul>` : "";
    let rad = "";
    if (S.rad) {
      const a = S.rad, G = [a.von && a.bis ? `${a.von}–${a.bis} W` : "", `≈ ${kommaZahl(a.kmh, 1)} km/h`, a.hf_deckel ? `Puls unter ${a.hf_deckel}` : ""].filter(Boolean).join(" · ");
      rad = `<h3 class="abschnitt">${ic("rad", 15)}Rad</h3>${gross(`${a.watt} W`, G)}${S.verlangt ? zeile("Zielzeit", `verlangt ${S.verlangt.rad_w} W (${Math.round(S.verlangt.anteil_lt1 * 100)} % von LT1)`) : ""}${liste(S.regeln.rad)}`;
    } else if (S.regeln.rad.length) rad = `<h3 class="abschnitt">${ic("rad", 15)}Rad</h3>${liste(S.regeln.rad)}`;
    let lauf = "";
    if (S.lauf) {
      const a = S.lauf, G = [a.von && a.bis ? `${a.von}–${a.bis}/km` : "", a.hf_deckel ? `Puls unter ${a.hf_deckel}` : ""].filter(Boolean).join(" · ");
      lauf = `<h3 class="abschnitt">${ic("lauf", 15)}Laufen</h3>${gross(`${a.pace}/km`, G || "Zielpace")}${liste(S.regeln.lauf)}`;
    }
    let sw = "";
    if (S.schwimm) sw = `<h3 class="abschnitt">${ic("schwimm", 15)}Schwimmen</h3>${gross(`${S.schwimm.pace100}/100 m`, S.schwimm.neopren ? `dein Tempo im Neopren${S.schwimm.ohne_neopren_s ? ` · ohne Neopren ${R.zeit(S.schwimm.ohne_neopren_s)} Schwimmzeit` : ""}` : S.schwimm.css_s ? `CSS ${R.zeit(S.schwimm.css_s)}/100 m` : "Zielpace")}${liste(S.regeln.schwimm)}`;
    else if (S.regeln.schwimm.length && T) sw = `<h3 class="abschnitt">${ic("schwimm", 15)}Schwimmen</h3>${liste(S.regeln.schwimm)}`;
    let vp = "";
    const V = S.verpflegung;
    if (V) vp = `<h3 class="abschnitt">${ic("flasche", 15)}Verpflegung</h3>${V.vorher.map((x, i) => zeile(i === 0 ? "Vorher" : "", x)).join("")}
      ${vpBlock("Rad", V.rad)}${vpBlock("Laufen", V.lauf)}${V.gesamt_g ? zeile("Total", `≈ ${V.gesamt_g} g Kohlenhydrate im Rennen`) : ""}${V.trinken.map((x, i) => zeile(i === 0 ? "Trinken" : "", x)).join("")}${liste(V.hinweise)}`;
    const ann = S.annahmen.length ? `<p class="hint"><b>So wird gerechnet:</b> ${esc(S.annahmen.join(" "))}</p>` : "";
    return `<div class="blatt-titel">${ic("flagge", 34)}<h2 id="v59-ov-h" tabindex="-1">Rennstrategie</h2><p class="sub">${esc(r.name)}${esc(kl)}</p></div>
      <div class="rs-blatt">${kopf}${urteil}${fehlt}${teile}${sw}${rad}${lauf}${S.nur_verpflegung ? `<p class="hint">${esc(S.urteil_text)}</p>` : ""}${vp}${ann}
      <p class="hint">Die Zahlen rechnen sich mit jedem neuen Test (Rad-Stufentest, Lauf-Stufentest, CSS) und jedem Gewicht von selbst neu. ${esc(R.VERSIONS.rennstrategie)}: Zielwerte sind Richtwerte aus deinen Schwellen, keine Garantie; Wind, Hitze und Tagesform ändern sie.</p></div>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-pe-z aria-label="Zurück">${ic("zurueck", 22)}</button></div>`;
  };

  /** Blatt zu einem Rennen r (Eintrag aus den Rennen); zurueck = was «‹» tut (sonst Blatt schliessen). */
  U.blatt = function (r, zurueck) {
    if (!bereit() || !r) return null;
    const S = U.strategie(r); if (!S) return null;
    const ov = V59().blatt("pe", U.html(r, S));
    if (ov) ov.querySelectorAll("[data-pe-z]").forEach((b) => (b.onclick = () => (typeof zurueck === "function" ? zurueck() : V59().schliessen())));
    return ov;
  };
})();
