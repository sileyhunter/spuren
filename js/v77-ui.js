/* V7.7 Oberfläche zu js/v77.js: «Draussen planen» (aktivitaet-plan-1.0) im Tagesblatt unter «Training hinzufügen», Abschnitt auf der Einheit-Seite
   (js/v73-ui.js) und Karte «Zonen nach Puls prüfen» (zonenpruefung-hf-1.0) unter Analyse → Laktat. Gespeichert wird je Tag ein Eintrag «ak-<Datum>»
   über «Direkt speichern» (Eingabe aktivitaet → plan_aktivitaeten); ist die Woche schon gespeichert (Mein Plan), wird sie gleich mit angepasst
   (V66.aendern «aktivitaet»), sonst rechnet der Wochenvorschlag die Aktivität von selbst ein. Nichts geht an Garmin oder Enduco. */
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
    return `Ersetzt bis ${V77().dauerText(m)} ${sp} dieser Woche${zone === "z1" ? " (Z1 zählt halb)" : ""}: ${min >= V77().LANG ? `zuerst die lange ${A.ersetzt === "rad" ? "Ausfahrt" : "Einheit"}, dann lockere` : "zuerst lockere, dann die lange Einheit"}.`;
  };
  /** V9.99.129 aktivitaet-intensitaet-1.0: die Intensitäten im Aufbau von «Training planen» (planen-layout-2.0) – Zeichen, Farbe (V6.ZONEN), Name, ein Satz. */
  const STUFEN = {
    z1: { name: "Z1 · Regeneration", kurz: "Z1", icon: "st_z1", farbe: "z1", text: "Ganz locker, reden geht mühelos." },
    z2: { name: "Grundlage", kurz: "Z2", icon: "st_grundlage", farbe: "z2", text: "Locker und lang, unter der ersten Schwelle." },
    z3: { name: "Tempo", kurz: "Z3", icon: "st_tempo", farbe: "z3", text: "Längere, zügige Blöcke." },
    z4: { name: "Schwelle", kurz: "Z4", icon: "st_sweet", farbe: "z4", text: "Harte Blöcke um die zweite Schwelle." },
    z5: { name: "VO2max", kurz: "Z5", icon: "st_vo2", farbe: "vo2", text: "Kurze, sehr harte Blöcke mit Pausen." },
  };
  const zf = (k) => (V6().ZONEN[k] || V6().ZONEN.offen).farbe;
  const blockText = (z, d) => { const F = V66().DRAUSSEN_HART[z]; if (!F) return ""; const n = V66().draussenTeile(z, d).filter((t) => t[0] === F.key).length; return `${n} × ${F.block} min`; };
  const spVarA = (A) => `--sp:var(--sp-${["ski", "wandern", "lauf"].includes(A.sport) ? A.sport : "andere"})`;

  /* ---------------- Blatt «Draussen planen» ---------------- */
  /** Blatt für Tag ds; art = vorgewählte Aktivität (ohne: die schon geplante oder Skitour); zurueck() führt zurück (z. B. «Training hinzufügen»). */
  /** nach (V9.1.1 kalender-direkt-1.0, optional): wird nach dem Speichern oder Entfernen statt zurueck aufgerufen (z. B. gleich in den Kalender). */
  N.stufen = function (ds, art, zurueck, nach, w) {
    const W = V6(), A = V77().ARTEN[art], d0 = Math.min(A.std, 90);
    const zeilen = V66().draussenZonen(art).map((z) => { const S = STUFEN[z], p = puls(z), bl = blockText(z, w && w.min ? w.min : d0);
      return `<li><button type="button" class="mp-zeile mp-stufe" data-akst="${z}"><span class="mp-st-kachel" style="--zc:${zf(S.farbe)}" aria-hidden="true">${W.icon(S.icon, 21)}</span>
        <span class="mp-vt"><span class="mp-kz"><b>${esc(S.name)}</b><span class="zmarke" style="--zc:${zf(S.farbe)}">${esc(p ? `Puls ${p}` : S.kurz)}</span></span><small>${esc(S.text)}${bl ? ` <span class="ak-bl">${esc(bl)}</span>` : ""}</small></span>${W.icon("weiter", 18)}</button></li>`; }).join("");
    const ov = V59().blatt("mp-neu", `${M().kopfKachel(W.sportIcon(A.sport, 23), A.titel, `${tagText(ds)} · Intensität wählen`, spVarA(A))}<ul class="mp-wahl mp-stufen">${zeilen}</ul>${M().fuss("data-mpz")}`);
    ov.querySelector("[data-mpz]").onclick = () => (w ? N.blatt(ds, art, zurueck, nach, w) : M().hinzufuegen(ds, zurueck));
    ov.querySelectorAll("[data-akst]").forEach((b) => (b.onclick = () => N.blatt(ds, art, zurueck, nach, Object.assign({}, w, { zone: b.dataset.akst }))));
  };
  N.blatt = function (ds, art, zurueck, nach, wahl) {
    if (!bereit() || (window.V66UI && window.V66UI.entwurfSperre && window.V66UI.entwurfSperre())) return;   // V7.9: speichert direkt – nicht im Bearbeiten-Modus
    const W = V6(), D = V77(), alt = N.am(ds), a0 = art || (alt && alt.art) || "skitour", gleich = !!alt && alt.art === a0;
    if (!wahl && !gleich) return N.stufen(ds, a0, zurueck, nach);              // V9.99.129: zuerst die Intensität, wie bei Rad, Laufen und Schwimmen
    const A = D.ARTEN[a0], w = Object.assign({ art: a0, min: gleich ? alt.min : null, zone: gleich ? alt.zone : "z2", uhrzeit: gleich && alt.uhrzeit ? alt.uhrzeit : "", notiz: gleich && alt.notiz ? alt.notiz : "" }, wahl || {});
    const harteZone = () => !!V66().DRAUSSEN_HART[w.zone];
    if (!isNum(w.min)) w.min = harteZone() ? 90 : A.std;                       // hart: 1 h 30 als Vorschlag, Grundlage wie bisher (Skitour 5 h)
    const S0 = STUFEN[w.zone];
    const html = `${M().kopfKachel(W.sportIcon(A.sport, 23), A.titel, `${tagText(ds)}${alt ? " · schon geplant" : ""}`, spVarA(A))}
      <button type="button" class="mp-zeile mp-stufe ak-stufe" data-akzonew><span class="mp-st-kachel" style="--zc:${zf(S0.farbe)}" aria-hidden="true">${W.icon(S0.icon, 21)}</span><span class="mp-vt"><b>${esc(S0.name)}</b><small data-akk="puls"></small></span>${W.icon("weiter", 18)}</button>
      <div class="mp-kacheln"><div><span>Training Load</span><b data-akk="tl"></b></div><div><span>Blöcke</span><b data-akk="bl"></b></div></div>
      <div class="mp-prof gross" data-akprof></div><div class="mp-achse" data-akachse aria-hidden="true"></div>
      <p class="mp-gross mp-gross-uhr">${W.icon("uhr", 22)}<span data-akk="dauer"></span></p>
      <label class="mp-dauer mp-regler v73-regler"><input type="range" min="${D.MIN}" max="${D.MAX}" step="${D.SCHRITT}" value="${w.min}" data-akdauer aria-label="Dauer in Minuten"></label>
      <ul class="mo-ablauf" data-akablauf></ul>
      <p class="ek-text" data-akersatz></p>
      <div class="css-grid"><label>Uhrzeit (optional)<input type="time" step="300" data-akzeit value="${esc(w.uhrzeit)}"></label>
        <label>Notiz<input type="text" maxlength="300" data-aknotiz value="${esc(w.notiz)}" placeholder="z. B. Route, mit wem"></label></div>
      <p class="hint">Der Tag gehört der Aktivität: andere Einheiten ziehen auf andere Tage. Puls aus deinen Lauf-Pulszonen. TL ≈ aus deinen eigenen Aktivitäten dieser Art; ohne mindestens drei ab einer Stunde steht keine Zahl. An Garmin geht nichts: als ${esc(A.titel)} aufzeichnen und die Blöcke mit der Runden-Taste trennen (${esc(D.VERSIONS.intensitaet)}).</p>
      <p class="warn-t" data-akfehler hidden></p>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-akz aria-label="Zurück">${W.icon("zurueck", 22)}</button>
        ${alt ? `<button type="button" class="btn" data-akweg>Entfernen</button>` : ""}<button type="button" class="btn primary gross" data-akok>${alt ? "Speichern" : "Planen"} ${W.icon("haken", 18)}</button></div>`;
    const ov = V59().blatt("mp-neu", html);
    const q = (s) => ov.querySelector(s), k = (n) => q(`[data-akk="${n}"]`), sl = q("[data-akdauer]");
    const fehler = (t) => { const p = q("[data-akfehler]"); p.textContent = t; p.hidden = !t; };
    const felder = () => { w.uhrzeit = q("[data-akzeit]").value || ""; w.notiz = q("[data-aknotiz]").value.trim(); };
    const zeig = () => {
      w.min = +sl.value;
      const e = D.einheit(D.eintrag(ds, w, "2000-01-01T00:00:00Z"), {}), S = e ? V66().schaetzung(e, {}) : {}, p = puls(w.zone);
      k("dauer").textContent = D.dauerText(w.min);
      k("tl").textContent = isNum(S.tl) ? `≈ ${S.tl}` : "–";
      k("bl").textContent = blockText(w.zone, w.min) || "am Stück";
      k("puls").textContent = `${S0.kurz}${p ? ` · Puls ${p}` : " · nach Puls"}`;
      q("[data-akprof]").innerHTML = e && M().profilBild ? M().profilBild(e, { ds, gross: true, h: 120, px: 350 }) : "";
      if (window.V94) q("[data-akachse]").innerHTML = window.V94.achse(w.min).map((t) => `<span style="left:${t.pct}%">${t.min}</span>`).join("");
      q("[data-akablauf]").innerHTML = harteZone() && e ? e.ablauf.concat(a0 === "skitour" ? ["Nur auf bekanntem, sicherem Gelände oder auf der Piste: Lawinenlage und Verhältnisse gehen vor Puls und Plan"] : []).map((x) => `<li>${esc(x)}</li>`).join("") : "";
      q("[data-akersatz]").textContent = ersatzText(a0, w.min, w.zone) + (isNum(S.tl) ? "" : ` TL ≈: ${S.grund || "offen"}.`);
    };
    sl.oninput = zeig;
    zeig();
    q("[data-akzonew]").onclick = () => { felder(); N.stufen(ds, a0, zurueck, nach, w); };
    q("[data-akz]").onclick = () => (gleich ? (zurueck ? zurueck() : V59().schliessen()) : N.stufen(ds, a0, zurueck, nach));
    q("[data-akok]").onclick = async () => {
      felder();
      if (ds < heute()) { fehler("Vergangene Tage nur lesen."); return; }
      const e = D.eintrag(ds, w), f = D.pruefen(e);
      if (f) { fehler(f); return; }
      const g = await N.speichern(e, alt);
      if (g) { fehler(g); return; }
      V59().schliessen();
      if (nach) nach(); else if (zurueck) zurueck();
    };
    const wb = q("[data-akweg]");
    if (wb) wb.onclick = async () => { const g = await N.entfernen(ds); if (g) { fehler(g); return; } V59().schliessen(); if (nach) nach(); else if (zurueck) zurueck(); };
  };
  /** V9.99.132: eine schon gespeicherte Woche mit dem neuen Eintrag e rechnen. Der Wochenvorschlag muss ihn dabei schon kennen – vorher rechnete er noch mit der alten Fassung: beim Ändern standen
   *  danach beide Aktivitäten am Tag, «Entfernen» nahm sie nicht weg und die ersetzten Rad- bzw. Laufstunden kamen zurück. Geht es nicht (z. B. gesperrter Tag), bleibt alles wie vorher. */
  async function inWoche(ds, e, aktion) {
    const mo = montag(ds), E = P() && P().planEintrag ? P().planEintrag(mo) : null, I = UI().Inbox;
    if (!(E && E.ganz && M() && M().aendern)) return null;
    const vorher = I.data.aktivitaet, akVor = vorher.find((x) => x && x.id === e.id) || (C.D.plan_aktivitaeten || []).find((x) => x && x.id === e.id) || null;
    I.data.aktivitaet = vorher.filter((x) => !x || x.id !== e.id).concat([e]);
    const f = await M().aendern(mo, aktion(akVor));
    if (f) I.data.aktivitaet = vorher;
    return f;
  }
  /** Speichern: Eintrag ins Gerät («Direkt speichern»); eine schon gespeicherte Woche gleich anpassen. → null oder Fehlertext. */
  N.speichern = async function (e, alt) {
    if (!bereit()) return "Seite noch nicht bereit";
    const I = UI().Inbox; if (!I || !I.data) return "Speicher auf diesem Gerät nicht verfügbar";
    if (!Array.isArray(I.data.aktivitaet)) I.data.aktivitaet = [];
    const f = await inWoche(e.date, e, (akVor) => ({ art: "aktivitaet", date: e.date, einheit: V77().einheit(e, {}).spec, akt: e, akVor })); if (f) return f;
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
    const f = await inWoche(ds, e, (akVor) => ({ art: "aktivitaet_weg", date: ds, akVor })); if (f) return f;
    await I.upsert("aktivitaet", e);
    neuZeichnen();
    return null;
  };
  /** Zeilen für «Training hinzufügen» (js/v66-ui.js): die vier Aktivitäten, antippen öffnet das Blatt. */
  N.wahlZeilen = function () {
    if (!V77() || !V6()) return "";
    const W = V6();
    return `<h3 class="abschnitt">Draussen – blockiert den Tag</h3><ul class="mp-wahl mp-sporte">${Object.entries(V77().ARTEN).map(([k, A]) => `<li><button type="button" class="mp-zeile" data-akneu="${k}">
      <span class="mp-sp-w" aria-hidden="true">${W.sportIcon(A.sport, 20)}</span><span class="mp-vt"><b>${esc(A.titel)}</b><small>${k === "wandern" ? "Regeneration, Grundlage oder Tempo" : "Grundlage bis VO2max"}, nach Puls</small></span>${W.icon("weiter", 18)}</button></li>`).join("")}</ul>`;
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
    const regeln = `<ul class="mo-ablauf"><li>Der Tag gehört der Aktivität – andere Einheiten ziehen auf andere Tage.</li>${e.dauer >= D.LANG || hartA ? "<li>Am Vortag und am Tag danach keine harte Rad- oder Laufeinheit.</li>" : ""}
      <li>Ampel «vorsichtig»: höchstens zwei Drittel der Dauer, nur Z1.</li><li>Laktat messen? Im Explorer «Puls aus den 10–20 min vor der Messung» wählen – die Karte «Zonen nach Puls prüfen» vergleicht mit deinem Stufentest.</li>
      <li>Nicht an Garmin: einfach als ${esc(A.titel)} aufzeichnen${hartA ? ", Blöcke mit der Runden-Taste trennen" : ""}.</li>${hartA && e.draussen === "skitour" ? "<li>Nur auf bekanntem, sicherem Gelände oder auf der Piste: Lawinenlage und Verhältnisse gehen vor Puls und Plan.</li>" : ""}</ul>`;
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
