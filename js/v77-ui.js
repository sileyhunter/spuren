/* V7.7 Oberfläche zu js/v77.js: «Draussen planen» (aktivitaet-plan-1.0) im Tagesblatt unter «Training hinzufügen», Abschnitt auf der Einheit-Seite
   (js/v73-ui.js) und Karte «Zonen nach Puls prüfen» (zonenpruefung-hf-1.0) unter Analyse → Laktat. Gespeichert wird je Tag ein Eintrag «ak-<Datum>»
   über «Direkt speichern» (Eingabe aktivitaet → plan_aktivitaeten); ist die Woche schon gespeichert (Mein Plan), wird sie gleich mit angepasst
   (V66.aendern «aktivitaet»), sonst rechnet der Wochenvorschlag die Aktivität von selbst ein. An Garmin gehen alle vier als Workout nach Puls
   (traillauf-uhr-1.0 V9.99.134, draussen-uhr-1.0 V9.99.140); ohne Wahl ist es Grundlage in deiner Dauer. */
(function () {
  "use strict";
  const N = (window.V77UI = window.V77UI || {});
  const UI = () => window.V5UI, V6 = () => window.V6, V64 = () => window.V64, V66 = () => window.V66, V77 = () => window.V77, V59 = () => window.V59;
  const P = () => window.V64UI, M = () => window.V66UI, TR = () => window.TR;
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let C = null;
  const heute = () => C.iso(C.today);
  const montag = (iso) => V64().montag(iso);
  const tagText = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("de-CH", { weekday: "long", day: "numeric", month: "long" });
  const dkurz = (iso) => { const [, m, d] = iso.split("-"); return `${+d}.${+m}.`; };
  const komma = (x) => String(x).replace(".", ",");
  const bereit = () => { C = UI() && UI().C; return !!(C && C.D && V77() && V66() && V64() && V59() && V6()); };
  const neuZeichnen = () => { try { document.dispatchEvent(new CustomEvent("meinplan")); } catch (e) { console.error(e); } };

  /* TL ≈ einer geplanten Aktivität aus den eigenen Aktivitäten derselben Art (V66.schaetzung liest V66.draussenTL) */
  let TLC = null;
  function tlMap() {
    const c = UI() && UI().C; if (!c || !c.D || !V77()) return {};
    const t = c.iso(c.today);
    if (!TLC || TLC.d !== c.D || TLC.t !== t) TLC = { d: c.D, t, m: V77().tlProStunde(c.D.activities || [], (c.D.config || {}).load_model, t) };
    return TLC.m;
  }
  if (window.V66 && !window.V66.draussenTL) window.V66.draussenTL = tlMap;

  /** Geplante Aktivitäten (Daten und noch nicht eingespielte auf diesem Gerät): Map Datum → Eintrag. */
  N.liste = function () {
    C = UI() && UI().C;
    if (!C || !C.D || !V77()) return new Map();
    return V77().liste(C.D.plan_aktivitaeten || [], ((UI().Inbox && UI().Inbox.data) || {}).aktivitaet || []);
  };
  N.am = (ds) => N.liste().get(ds) || N.ausVerf(ds);
  /** V9.99.132 verfuegbarkeit-draussen-1.0: Aktivität, die die Seite an einem Tag «nur draussen» selbst geplant hat (auto: true) – so, wie sie im Plan steht – oder null. */
  N.ausVerf = function (ds) {
    try { if (!C || !P() || !P().kontextFuer) return null; const K = P().kontextFuer(montag(ds)); return ((K && K.akAuto) || []).find((a) => a.date === ds) || null; } catch (e) { return null; }
  };
  /** Pulsbereich einer Zone aus den Lauf-Pulszonen des aktiven Profils (wie beim Wandern in V6.SKALA). */
  function puls(z) {
    try {
      const L = TR() ? TR().zonen(C.D.zonen).skalen.lauf_hf : null, Z = Array.isArray(L) ? L.find((x) => x && x.z === String(z).toUpperCase()) : null;
      if (!Z) return null;
      if (isNum(Z.von) && isNum(Z.bis)) return `${Math.round(Z.von)}–${Math.round(Z.bis)}`;
      if (isNum(Z.von)) return `über ${Math.round(Z.von)}`;
      return isNum(Z.bis) ? `< ${Math.round(Z.bis)}` : null;
    } catch (e) { return null; }
  }
  const ersatzText = (art, min, zone) => {
    const A = V77().ARTEN[art], m = V77().ersatzMin({ art, min, zone }), sp = A.ersetzt === "rad" ? "Rad" : "Laufen";
    if (V66().DRAUSSEN_HART[zone]) return `Zählt als harte Einheit und steht für eine harte ${A.ersetzt === "rad" ? "Radeinheit" : "Laufeinheit"} dieser Woche. Am Tag davor und danach kommt nichts Hartes an Land.`;
    if (A.dann) return `Zählt zum Laufen und ersetzt bis ${V77().dauerText(m)} dieser Woche${zone === "z1" ? " (Z1 zählt halb)" : ""}: zuerst einen lockeren Lauf, dann lockere Rad-Zeit. Der lange Lauf bleibt.`;
    return `Ersetzt bis ${V77().dauerText(m)} ${sp} dieser Woche${zone === "z1" ? " (Z1 zählt halb)" : ""}: ${min >= V77().LANG ? `zuerst die lange ${A.ersetzt === "rad" ? "Ausfahrt" : "Einheit"}, dann lockere` : "zuerst lockere, dann die lange Einheit"}.`;
  };
  const spVarA = (A) => `--sp:var(--sp-${["ski", "wandern", "lauf"].includes(A.sport) ? A.sport : "andere"})`;

  /* ---------------- Blatt «Draussen planen» ---------------- */
  /** Blatt für Tag ds; art = vorgewählte Aktivität (ohne: die schon geplante oder Skitour); zurueck() führt zurück (z. B. «Training hinzufügen»). */
  /** nach (V9.1.1 kalender-direkt-1.0, optional): wird nach dem Speichern oder Entfernen statt zurueck aufgerufen (z. B. gleich in den Kalender). */
  /* V9.99.133 aktivitaet-grundlage-1.0 (Silas 22.12.2026): keine Intensitätswahl mehr – Sportart, Dauer, fertig; immer Grundlage nach Puls.
     V9.99.134 traillauf-uhr-1.0, V9.99.140 draussen-uhr-1.0: die Stufen stehen auf demselben Blatt, weil die Uhr durch die Blöcke führt; ohne Wahl bleibt es Grundlage. */
  N.blatt = function (ds, art, zurueck, nach) {
    if (!bereit() || (window.V66UI && window.V66UI.entwurfSperre && window.V66UI.entwurfSperre())) return;   // V7.9: speichert direkt – nicht im Bearbeiten-Modus
    const W = V6(), D = V77(), alt = N.am(ds), a0 = art || (alt && alt.art) || "skitour", gleich = !!alt && alt.art === a0;
    const ST = D.stufen(a0), zoneAlt = gleich && ST.some((x) => x.zone === alt.zone) ? alt.zone : "z2";
    const A = D.ARTEN[a0], w = { art: a0, min: gleich ? alt.min : A.std, zone: zoneAlt, uhrzeit: gleich && alt.uhrzeit ? alt.uhrzeit : "", notiz: gleich && alt.notiz ? alt.notiz : "" };
    const html = `${M().kopfKachel(W.sportIcon(A.sport, 23), A.titel, `${tagText(ds)}${alt ? " · schon geplant" : ""}`, spVarA(A))}
      ${ST.length ? `<div class="seg ak-seg${ST.length === 2 ? " zwei" : ""}" role="group" aria-label="Intensität">${ST.map((x) => `<button type="button" data-akzone="${x.zone}" aria-pressed="${x.zone === w.zone}">${esc(x.name)}</button>`).join("")}</div>` : ""}
      <p class="mp-gross mp-gross-uhr">${W.icon("uhr", 22)}<span data-akk="dauer"></span></p>
      <label class="mp-dauer mp-regler v73-regler"><input type="range" min="${D.MIN}" max="${D.MAX}" step="${D.SCHRITT}" value="${w.min}" data-akdauer aria-label="Dauer in Minuten"></label>
      ${ST.length ? `<div class="mp-prof gross" data-akprof hidden></div><p class="ek-text" data-akbl hidden></p>` : ""}
      <div class="mp-kacheln"><div><span data-akk="pulsname">Grundlage, Puls</span><b data-akk="puls"></b></div><div><span>Training Load</span><b data-akk="tl"></b></div></div>
      <p class="ek-text" data-akersatz></p>
      <div class="css-grid"><label>Uhrzeit (optional)<input type="time" step="300" data-akzeit value="${esc(w.uhrzeit)}"></label>
        <label>Notiz<input type="text" maxlength="300" data-aknotiz value="${esc(w.notiz)}" placeholder="z. B. Route, mit wem"></label></div>
      <p class="hint">Der Tag gehört der Aktivität, die Woche passt sich nach dem Speichern an. Puls aus deinen Lauf-Pulszonen. Auf die Uhr kommt das Training mit «Export» in der Einheit. ${esc(D.uhrWeg(a0))}${a0 === "skitour" ? " Ohne Training zeichnest du sie einfach als Skitour auf." : ""} (${esc(D.VERSIONS.uhr)})</p>
      <p class="warn-t" data-akfehler hidden></p>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-akz aria-label="Zurück">${W.icon("zurueck", 22)}</button>
        ${alt ? `<button type="button" class="btn" data-akweg>Entfernen</button>` : ""}<button type="button" class="btn primary gross" data-akok>${alt ? "Speichern" : "Planen"} ${W.icon("haken", 18)}</button></div>`;
    const ov = V59().blatt("mp-neu", html);
    const q = (s) => ov.querySelector(s), k = (n) => q(`[data-akk="${n}"]`), sl = q("[data-akdauer]");
    const fehler = (t) => { const p = q("[data-akfehler]"); p.textContent = t; p.hidden = !t; };
    const zeig = () => {
      w.min = +sl.value;
      const e = D.einheit(D.eintrag(ds, w, "2000-01-01T00:00:00Z"), {}), S = e ? V66().schaetzung(e, {}) : {};
      k("dauer").textContent = D.dauerText(w.min); sl.setAttribute("aria-valuetext", D.dauerText(w.min));
      k("tl").textContent = isNum(S.tl) ? `≈ ${S.tl}` : "–";
      k("puls").textContent = puls(w.zone) || w.zone.toUpperCase();
      k("pulsname").textContent = `${(ST.find((x) => x.zone === w.zone) || { name: "Grundlage" }).name}, Puls`;
      if (ST.length) {                                                             // traillauf-uhr-1.0: Blöcke zeigen, sobald es welche gibt
        const F = V66().DRAUSSEN_HART[w.zone], bl = q("[data-akbl]"), pr = q("[data-akprof]"), n = F && e ? e.teile.filter((t) => t[0] === F.key).length : 0;
        bl.hidden = pr.hidden = !n; bl.textContent = n ? `${n} × ${F.block} min${a0 === "langlauf" ? "" : " am besten bergauf"}, dazwischen ${F.pause} min ganz locker` : "";
        pr.innerHTML = n && M().profilBild ? M().profilBild(e, { ds, gross: true, h: 90, px: 350 }) : "";
      }
      q("[data-akersatz]").textContent = ersatzText(a0, w.min, w.zone) + (isNum(S.tl) ? "" : ` TL ≈: ${S.grund || "offen"}.`);
    };
    sl.oninput = zeig;
    ov.querySelectorAll("[data-akzone]").forEach((b) => (b.onclick = () => { w.zone = b.dataset.akzone; ov.querySelectorAll("[data-akzone]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); zeig(); }));
    zeig();
    q("[data-akz]").onclick = () => (zurueck ? zurueck() : V59().schliessen());
    q("[data-akok]").onclick = async () => {
      w.uhrzeit = q("[data-akzeit]").value || ""; w.notiz = q("[data-aknotiz]").value.trim();
      if (ds < heute()) { fehler("Vergangene Tage nur lesen."); return; }
      const e = D.eintrag(ds, w), f = D.pruefen(e);
      if (f) { fehler(f); return; }
      const g = await N.speichern(e);
      if (g) { fehler(g); return; }
      V59().schliessen();
      if (nach) nach(); else if (zurueck) zurueck();
    };
    const wb = q("[data-akweg]");
    if (wb) wb.onclick = async () => { const g = await N.entfernen(ds); if (g) { fehler(g); return; } V59().schliessen(); if (nach) nach(); else if (zurueck) zurueck(); };
  };
  /** V9.99.132/133: die Woche mit dem neuen Eintrag e rechnen – sie passt sich gleich an und zeigt die Ergebnisliste mit «Verwerfen», egal ob sie schon gespeichert ist oder dem Vorschlag folgt.
   *  Der Wochenvorschlag muss den Eintrag dabei schon kennen: vorher rechnete er noch mit der alten Fassung, beim Ändern standen danach beide Aktivitäten am Tag und «Entfernen» nahm sie nicht weg.
   *  Geht es nicht (z. B. gesperrter Tag), bleibt alles wie vorher. aktion = Änderung für eine gespeicherte Woche (V66.aendern). */
  async function inWoche(ds, e, aktion) {
    const mo = montag(ds), ganz = !!((P() && P().planEintrag ? P().planEintrag(mo) : null) || {}).ganz, I = UI().Inbox;
    if (!(M() && M().planen && M().stand)) return null;
    const vor = M().stand(mo), vorFolge = M().stand(V64().addDays(mo, 7)), vorher = I.data.aktivitaet, alt = vorher.find((x) => x && x.id === e.id) || (C.D.plan_aktivitaeten || []).find((x) => x && x.id === e.id) || null;
    I.data.aktivitaet = vorher.filter((x) => !x || x.id !== e.id).concat([e]);
    const f = await M().planen(mo, { vor, vorFolge, aktionen: ganz ? [aktion] : [], ak: [{ date: ds, alt }], grund: "aktivitaet", zeigen: true });
    if (f && ganz) { I.data.aktivitaet = vorher; return f; }                          // ohne gespeicherte Woche rechnet der Vorschlag den Eintrag von selbst ein
    return null;
  }
  /** Speichern: Eintrag ins Gerät («Direkt speichern»), die Woche passt sich an. → null oder Fehlertext. */
  N.speichern = async function (e) {
    if (!bereit()) return "Seite noch nicht bereit";
    const I = UI().Inbox; if (!I || !I.data) return "Speicher auf diesem Gerät nicht verfügbar";
    if (!Array.isArray(I.data.aktivitaet)) I.data.aktivitaet = [];
    const f = await inWoche(e.date, e, { art: "aktivitaet", date: e.date, einheit: V77().einheit(e, {}).spec, akt: e }); if (f) return f;
    await I.upsert("aktivitaet", e);
    neuZeichnen();
    return null;
  };
  N.entfernen = async function (ds) {
    if (!bereit()) return "Seite noch nicht bereit";
    if (ds < heute()) return "Vergangene Tage nur lesen.";
    const I = UI().Inbox; if (!I || !I.data) return "Speicher auf diesem Gerät nicht verfügbar";
    if (!Array.isArray(I.data.aktivitaet)) I.data.aktivitaet = [];
    const e = { id: "ak-" + ds, date: ds, entfernt: true, v: V77().VERSIONS.aktivitaet, geaendert: new Date().toISOString() };
    const f = await inWoche(ds, e, { art: "aktivitaet_weg", date: ds }); if (f) return f;
    await I.upsert("aktivitaet", e);
    neuZeichnen();
    return null;
  };
  /** Zeilen für «Training hinzufügen» (js/v66-ui.js): die vier Aktivitäten, antippen öffnet das Blatt. */
  N.wahlZeilen = function () {
    if (!V77() || !V6()) return "";
    const W = V6();
    return `<h3 class="abschnitt">Draussen – blockiert den Tag</h3><ul class="mp-wahl mp-sporte">${Object.entries(V77().ARTEN).map(([k, A]) => `<li><button type="button" class="mp-zeile" data-akneu="${k}">
      <span class="mp-sp-w" aria-hidden="true">${W.sportIcon(A.sport, 20)}</span><span class="mp-vt"><b>${esc(A.titel)}</b><small>Grundlage oder Intervalle, du bestimmst die Dauer</small></span>${W.icon("weiter", 18)}</button></li>`).join("")}</ul>`;
  };

  /* ---------------- Einheit-Seite (js/v73-ui.js) ---------------- */
  /** Abschnitt für eine Aktivität draussen: Kennzahlen, Puls, Ersatz in der Woche, Regeln, Ändern und Entfernen. X = Modell der Einheit-Seite. */
  N.abschnitt = function (X) {
    if (!bereit() || !X || !X.e) return "";
    const D = V77(), e = X.e, A = D.ARTEN[e.draussen] || { titel: e.titel }, S = V66().schaetzung(e, {});
    let info = null;
    try { const K = P().kontextFuer(montag(X.ds)); info = ((K && (K.w0roh || K.w0 || K.w).draussen) || []).find((x) => x.date === X.ds) || null; } catch (err) { info = null; }
    const plan = N.am(X.ds), z = e.zone || "z2";
    const kv = `<div class="kv ek-kv ak-kv"><div><b>${esc(D.dauerText(e.dauer))}</b><span>Dauer</span></div><div><b>${esc(puls(z) || z.toUpperCase())}</b><span>${puls(z) ? `Puls ${esc(z.toUpperCase())} (bpm)` : "nach Puls"}</span></div><div><b>${isNum(S.tl) ? S.tl : "–"}</b><span>TL ≈</span></div></div>`;
    const ersatz = info && info.text ? `<p>${esc(info.text)}</p>` : `<p class="hint">${esc(ersatzText(e.draussen, e.dauer, z))}</p>`;
    const hartA = !!e.hart_draussen, bild = hartA && M() && M().profilBild ? M().profilBild(e, { ds: X.ds, gross: true, h: 120, px: 350 }) : "";      // aktivitaet-intensitaet-1.0
    const ablauf = hartA ? `<h3 class="abschnitt">Ablauf</h3>${bild}<ul class="mo-ablauf ak-liste">${e.ablauf.map((x) => `<li>${esc(x)}</li>`).join("")}${puls("z1") ? `<li>Pausen: Puls ${esc(puls("z1"))} oder so weit er sinkt</li>` : ""}<li>Der Puls hinkt ein bis zwei Minuten nach: den Block nach Gefühl beginnen, ab der dritten Minute nach Puls.</li></ul>` : "";
    const regeln = `<ul class="mo-ablauf"><li>Der Tag gehört der Aktivität – andere Einheiten ziehen auf andere Tage.</li>${e.dauer >= V66().TOUR_VORTAG || hartA ? "<li>Am Vortag und am Tag danach keine harte Rad- oder Laufeinheit.</li>" : e.dauer >= D.LANG ? "<li>Am Tag danach keine harte Rad- oder Laufeinheit.</li>" : ""}${e.dauer >= D.TOUR_GROSS ? "<li>An den Tagen daneben auch nichts Langes: die Tour ist die lange Einheit der Woche.</li>" : ""}
      <li>Ampel «vorsichtig»: höchstens zwei Drittel der Dauer, nur Z1.</li><li>Laktat messen? Im Explorer «Puls aus den 10–20 min vor der Messung» wählen – die Karte «Zonen nach Puls prüfen» vergleicht mit deinem Stufentest.</li>
      <li>Auf die Uhr: «Export» unten. ${esc(D.uhrWeg(e.draussen))} Die Ziele sind Pulsbereiche.</li>${e.draussen === "skitour" ? `<li>${esc(D.uhrAnlegen)}</li>` : ""}${hartA && e.draussen === "skitour" ? "<li>Nur auf bekanntem, sicherem Gelände oder auf der Piste: Lawinenlage und Verhältnisse gehen vor Puls und Plan.</li>" : ""}</ul>`;
    const knopf = X.vorbei ? "" : `<div class="row"><button type="button" class="btn" data-akaendern>Ändern</button><button type="button" class="btn" data-akentf>Entfernen</button></div>`;
    return `<section class="v73-abschnitt"><h2 class="abschnitt">${esc(A.titel)} · nach Puls</h2>${kv}${plan && plan.notiz ? `<p>${esc(plan.notiz)}</p>` : ""}${ablauf}
      <h3 class="abschnitt">Was sich in der Woche ändert</h3>${ersatz}<h3 class="abschnitt">Regeln</h3>${regeln}${knopf}
      <p class="ek-quelle">${esc(D.VERSIONS.aktivitaet)}: eigene Festlegungen (Wissen, Kapitel «Draussen»); TL ≈ ${esc(S.grund || "")}.</p></section>`;
  };
  N.binden = function (sc, X, neu) {
    const a = sc.querySelector("[data-akaendern]"), b = sc.querySelector("[data-akentf]");
    if (a) a.onclick = () => N.blatt(X.ds, X.e.draussen, () => { V59().schliessen(); if (neu) neu(); });
    if (b) b.onclick = async () => { const f = await N.entfernen(X.ds); if (f) { V59().blatt("ak-f", `<h2 id="v59-ov-h" tabindex="-1">Nicht entfernt</h2><p class="warn-t">${esc(f)}</p>`); return; } if (neu) neu(); };
  };

  /* ---------------- Karte «Zonen nach Puls prüfen» (zonenpruefung-hf-1.0) ---------------- */
  N.zonenPruefung = function () {
    const box = document.getElementById("zp-box"); if (!box) return;
    if (!bereit() || !TR()) { box.innerHTML = `<p class="hint">Nicht verfügbar.</p>`; return; }
    let R = null;
    try { R = V77().zonenPruefung(C.D.lactate || [], TR().zonen(C.D.zonen).skalen, heute()); } catch (e) { console.error(e); }
    if (!R) { box.innerHTML = `<p class="hint">Nicht berechenbar.</p>`; return; }
    if (!R.messungen.length) {
      box.innerHTML = `<p class="hint">Noch keine bestätigte Messung mit Puls-Fenster. So geht es: nach der Messung die Aktivität im Explorer öffnen, «Laktat hier» und «Puls aus den 10 (15, 20) min vor der Messung» wählen, dann bestätigen. Für Skitour, Wandern, Langlauf und Grundlage nach Puls.</p>`;
      return;
    }
    const farbe = { passt: "ok", "Z2 zu hoch": "warn", "über Z2": "", unklar: "" };
    const zeilen = R.messungen.slice(0, 12).map((m) => `<tr><td>${esc(dkurz(m.date))}</td><td>${esc(m.sport)}</td><td>${Math.round(m.hr)}${m.zone ? ` (${esc(m.zone)})` : ""}</td>
      <td>${esc(komma(m.la))}</td><td>${isNum(m.lt1) ? esc(komma(m.lt1)) : "–"}</td><td><span class="st-farbe ${farbe[m.urteil] || ""}">${esc(m.urteil)}</span>${m.grund ? `<br><small>${esc(m.grund)}</small>` : ""}</td></tr>`).join("");
    box.innerHTML = `${R.fazit ? `<p class="${R.fazit.art === "zu hoch" ? "warn-t" : "verdict"}">${esc(R.fazit.text)}</p>` : `<p class="hint">Ein Hinweis kommt erst nach drei gleichen Urteilen in ${V77().WOCHEN} Wochen (bisher: ${R.zaehler.passt}× passt, ${R.zaehler.zuHoch}× Z2 zu hoch).</p>`}
      <table data-liste><thead><tr><th>Datum</th><th>Sport</th><th>Ø Puls</th><th>Laktat</th><th>LT1 ≈</th><th>Urteil</th></tr></thead><tbody>${zeilen}</tbody></table>
      <p class="hint">LT1 ≈ = Basis + 0,5 mmol/l aus dem letzten bestätigten Stufentest davor (Rad mit Rad, alles andere mit Laufen); «deutlich» = mehr als das Doppelte des Messfehlers. Nur Messungen mit Fenster ab 10 min und Pulsanstieg bis ${V77().ANSTIEG_MAX} %. Die Seite ändert keine Zonen (${esc(R.v)}).</p>`;
  };
})();
