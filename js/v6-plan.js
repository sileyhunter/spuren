/* V6.0.2 Plan (design-1.0): Rennen als Kacheln (Fahne, A/B, Countdown, Streckenlängen), Saisonphasen als senkrechter Zeitstrahl
   (aktive Phase hervorgehoben, Antippen öffnet die Wochen) und Wochenstunden je Sportart (absolviert und geplant, Phasen auf der Zeitachse).
   Phasen aus AN.saison (saison-1.2, nur Vorschlag); geplant = Garmin-Kalender. Die Seite schreibt nichts nach Garmin oder Enduco (V6.6: Senden nur als Auftrag im Kalender, garmin-senden-1.0). */
(function () {
  "use strict";
  const P = (window.V6P = window.V6P || {});
  const $ = (id) => document.getElementById(id);
  const V6 = () => window.V6, AN = () => window.AN, FK = () => window.FK, UI = () => window.V5UI;
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let C = null;
  const heuteISO = () => C.iso(C.today);
  const dch = (iso) => { const [y, m, d] = iso.split("-"); return `${+d}.${+m}.${y}`; };
  const dkurz = (iso) => { const [, m, d] = iso.split("-"); return `${+d}.${+m}.`; };
  P.PHASE = { "Grundlage": ["Grundlage", "--zc-z2"], "Aufbau": ["Aufbau", "--zc-z3"], "Wettkampfspezifisch": ["Wettkampfspezifisch", "--zc-z4"],
    "Taper": ["Taper", "--zc-z5"], "B-Rennen (Mini-Taper)": ["Mini-Taper", "--race"] };
  const SP = ["schwimm", "rad", "lauf", "andere"], SP_WORT = { schwimm: "Schwimmen", rad: "Rad", lauf: "Laufen", andere: "Andere" };

  function rennen() { return V6().rennenPrio(C.races ? C.races() : []); }
  function saison() {
    const R = rennen(); if (!R.length || !AN()) return null;
    try { return AN().saison(heuteISO(), R); } catch (e) { console.error(e); return null; }
  }
  P.zeichnen = function () {
    C = UI() && UI().C; if (!C || !V6()) return;
    V6().farbenLesen();
    const S = saison();
    try { rennenZeichnen(); } catch (e) { console.error(e); }
    try { phasenZeichnen(S); } catch (e) { console.error(e); }
    try { wochenZeichnen(S); } catch (e) { console.error(e); }
  };

  /* ---------- Rennen ---------- */
  function rennenZeichnen() {
    const box = $("pl-rennen"); if (!box) return;
    const W = V6(), h = heuteISO(), tage = (iso) => Math.round((Date.parse(iso + "T12:00:00Z") - Date.parse(h + "T12:00:00Z")) / 86400000);
    const R = rennen().filter((r) => r.date >= h);
    box.innerHTML = R.length ? R.map((r) => {
      // V9.90.2 rennen-1.0: Sportart, Strecke, Höhenmeter und Zielzeit, wenn eingetragen (Planeinstellungen → Rennen); sonst wie bisher aus dem Namen (70.3, Ironman, Marathon)
      const t = tage(r.date), K = r.sport && window.V75 && window.V75.rennenKennzahlen ? window.V75.rennenKennzahlen(r) : null, d = K ? null : W.distanzen(r.name);
      const et = K ? K.etappen : d ? d.map((x) => ({ sport: x.sport, text: `${String(x.km).replace(".", ",")} km` })) : null;
      const ziel = K && K.zeit ? `<p class="pl-rk-ziel"><b>Ziel ${esc(K.zeit)}</b>${K.tempo.filter((x) => !/gesamt/.test(x)).map((x) => ` · ${esc(x)}`).join("")}</p>` : "";
      return `<div class="pl-rk${r.prio === "A" ? " a" : ""}"><div class="pl-rk-kopf"><span class="pl-flagge">${W.icon("flagge", 20)}</span><b>${esc(r.name)}</b><span class="pl-prio" title="${r.prio === "A" ? "Hauptrennen" : "Vorbereitungsrennen"}">${esc(r.prio)}</span></div>
        <div class="kv pl-rk-kv"><div><b>${Math.floor(t / 7)}</b><span>Wochen</span></div><div><b>${t}</b><span>Tage</span></div><div><b>${esc(dch(r.date))}</b><span>${esc(new Date(r.date + "T12:00:00").toLocaleDateString("de-CH", { weekday: "long" }))}</span></div></div>
        ${et ? `<div class="pl-etappen">${et.map((x) => `<span><i style="--sp:var(--sp-${x.sport})">${W.sportIcon(x.sport, 15)}</i>${esc(x.text)}</span>`).join("")}</div>` : ""}${ziel}
        ${window.V75UI && window.V75UI.rennenEdit && r.rid ? `<div class="row"><button type="button" class="btn" data-rn-edit="${esc(r.rid)}">${r.sport ? "Rennen ändern" : "Strecke und Zielzeit eintragen"}</button></div>` : ""}</div>`;
    }).join("") : `<p class="ek-ohne">Keine kommenden Rennen in den Daten.</p>`;
    if (window.V75UI && window.V75UI.rennenEdit) {
      box.insertAdjacentHTML("beforeend", `<div class="row"><button type="button" class="btn primary" data-rn-neu>+ Rennen eintragen</button></div>`);
      box.querySelectorAll("[data-rn-edit]").forEach((b) => (b.onclick = () => window.V75UI.rennenEdit(b.dataset.rnEdit, () => P.zeichnen())));
      const n = box.querySelector("[data-rn-neu]"); if (n) n.onclick = () => window.V75UI.rennenEdit(null, () => P.zeichnen());
    }
  }

  /* ---------- Phasen als Zeitstrahl ---------- */
  /* V9.99.37 phase-blatt-1.0 (Silas 11.12.2026: «sieht dies aus wie auf enduco?»): wie bei enduco öffnet eine Phase ein Blatt (Name, Zeitraum, ‹ ›, je Woche die Tage und eine Pille
   *  «Phase | Wochenart · Dauer · TL»); «Alle anzeigen» öffnet die ganze Saison als Liste mit Lager, Urlaub, Krank und Rennen als eigenen Einträgen. */
  const MON = ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sept.", "Okt.", "Nov.", "Dez."];
  const dlang = (iso) => { const [y, m, d] = iso.split("-"); return `${+d}. ${MON[+m - 1]} ${y}`; };
  const dtage = (a, b) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 864e5) + 1;
  const dauerT = (von, bis) => { const t = dtage(von, bis), w = Math.floor(t / 7), r = t % 7; return w ? `${w} ${w === 1 ? "Woche" : "Wochen"}${r ? ` ${r} T.` : ""}` : `${t} ${t === 1 ? "Tag" : "Tage"}`; };
  let ST = null;                                   // Zustand für die Blätter: { ph: [Phasen], ART, h }
  function wochenZahlenPille(ul) {
    const V = window.V78UI; if (!V || !V.wochenZahlenFuer) return;
    const felder = [...ul.querySelectorAll("[data-kwz]")]; if (!felder.length) return;
    const Z = V.wochenZahlenFuer(felder.map((f) => f.dataset.kwz)), W = V6();
    felder.forEach((f) => {
      const z = Z.get(f.dataset.kwz); if (!z) { f.textContent = "–"; return; }
      f.innerHTML = `<b>${esc(z.h)}</b>${W.icon("uhr", 14)}<b>${esc(String(z.tl).replace(/^mind\. /, "≥ "))} TL</b><span class="sr-only"> ${esc(z.was)}</span>`;
      f.title = `${z.was}: ${z.h}, TL ${z.tl}`;
    });
  }
  P.phasenBlatt = function (i) {
    const V59 = window.V59; if (!ST || !V59 || !ST.ph[i]) return;
    const W = V6(), e = ST.ph[i], h = ST.h, ART = ST.ART;
    const woche = (w) => {
      const jetzt = h >= w.woche && h <= FK().addDays(w.woche, 6), art = ART.get(w.woche), mo = w.woche;
      const tage = [0, 1, 2, 3, 4, 5, 6].map((k) => { const d = FK().addDays(mo, k); return `<i${d === h ? ' class="heute"' : ""}>${+d.slice(8)}</i>`; }).join("");
      const wa = art ? art.text : w.erholung ? "Erholung" : "";
      const flagge = (w.rennen || []).length ? `<span class="pb-fl" title="${esc((w.rennen || []).join(", "))}">${W.icon("flagge", 13)}</span>` : "";
      return `<li class="pb-w${jetzt ? " jetzt" : ""}${mo < h && !jetzt ? " war" : ""}"><button type="button" data-kwblatt="${esc(mo)}" aria-label="KW ${W.isoWoche(mo)}: Wochenblatt öffnen">
        <span class="pb-tage" aria-hidden="true">${tage}</span>
        <span class="pb-pille"><b class="pb-art">${esc(e.name)}${wa ? ` | ${esc(wa)}` : ""}</b>${flagge}<span class="pb-z" data-kwz="${esc(mo)}"></span></span></button></li>`;
    };
    const pf = (d, ic, txt) => `<button type="button" class="pb-pf" data-pb="${d}" aria-label="${txt}"${ST.ph[i + d] ? "" : " disabled"}>${W.icon(ic, 20)}</button>`;
    const ov = V59.blatt("phase", `<div class="pb-kopf">${pf(-1, "zurueck", "Vorherige Phase")}<div class="pb-t"><h2 id="v59-ov-h" tabindex="-1">${esc(e.name)}</h2><p class="sub">${esc(dlang(e.von))} – ${esc(dlang(e.bis))}</p></div>${pf(1, "weiter", "Nächste Phase")}</div>
      <ol class="pb-wochen">${e.wochen.map(woche).join("")}</ol>
      ${window.PUUI && window.PUUI.zieleHTML ? window.PUUI.zieleHTML(e.wochen.map((w) => w.woche)) : ""}
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Schliessen">${W.icon("zurueck", 22)}</button></div>`);
    ov.querySelectorAll("[data-pb]").forEach((b) => (b.onclick = () => P.phasenBlatt(i + Number(b.dataset.pb))));
    ov.querySelectorAll("[data-kwblatt]").forEach((b) => (b.onclick = () => window.V66UI && window.V66UI.wochenblatt(b.dataset.kwblatt)));
    wochenZahlenPille(ov.querySelector(".pb-wochen"));
    const jetzt = ov.querySelector(".pb-w.jetzt"); if (jetzt && jetzt.scrollIntoView) jetzt.scrollIntoView({ block: "center" });
  };
  P.alleBlatt = function () {
    const V59 = window.V59; if (!ST || !V59) return;
    const W = V6(), ov = V59.blatt("phasen-alle", `<h2 id="v59-ov-h" class="pb-titel" tabindex="-1">Trainingsphasen</h2>
      <ol class="pl-zeit pl-voll">${ST.alle.join("")}</ol>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Schliessen">${W.icon("zurueck", 22)}</button></div>`);
    ov.querySelectorAll("[data-plph]").forEach((b) => (b.onclick = () => P.phasenBlatt(Number(b.dataset.plph))));
    ov.querySelectorAll("[data-plrennen]").forEach((b) => (b.onclick = () => { V59.schliessen(); if (window.APP) window.APP.showTab("plan-rennen"); }));
    ov.querySelectorAll("[data-plso]").forEach((b) => (b.onclick = () => { const U = window.V75UI, f = b.dataset.plso === "lager" ? U && U.lager : U && U.urlaub; if (f) f.call(U, () => P.zeichnen()); }));
    const aktiv = ov.querySelector(".pl-st.aktiv"); if (aktiv && aktiv.scrollIntoView) aktiv.scrollIntoView({ block: "center" });
  };
  function phasenZeichnen(S) {
    const box = $("pl-phasen"); if (!box) return;
    const W = V6(), h = heuteISO();
    if (!S) { box.innerHTML = `<p class="ek-ohne">Ohne Hauptrennen keine Phasen.</p>`; return; }
    // saison-1.2: die laufende Phase ganz (ab ihrem Beginn), damit «Woche x von y» stimmt; Grundlage hat keinen festen Beginn
    const L = S.alle && S.ab ? S.alle.filter((w) => w.woche >= S.ab) : S.wochen;
    const seg = W.phasenSegmente(L, h), R = rennen();
    const ART = window.V66 ? window.V66.wochenart(window.V75UI && window.V75UI.wochenMitLager ? window.V75UI.wochenMitLager(S.alle || S.wochen) : (S.alle || S.wochen)) : new Map();   // V9.99.17: wie geplant (Lager)   // V6.6 wochenblatt-1.0: Belastung 1–3, Erholung, Taper, Rennwoche
    // plan-enduco-1.0: senkrechter Balken – erledigt grün, ▶ = jetzt, Flagge = Rennen. Sichtbar sind das letzte Rennen, die laufende Phase und das Nächste.
    const rennZeile = (r, war) => `<li class="pl-st pl-ziel${r.prio === "A" ? " a" : ""}${war ? " war" : ""}" data-von="${esc(r.date)}"><button type="button" class="pl-zk" data-plrennen><span class="pl-marke flagge" aria-hidden="true">${W.icon("flagge", 14)}</span>
        <span class="pl-ph-t"><b>${esc(r.short || r.name)}</b><small>1 Tag · ${esc(dch(r.date))} · ${esc(r.prio)}-Rennen</small></span>${W.icon("weiter", 18)}</button></li>`;
    // Sonderphasen aus den Planeinstellungen (Lager, Urlaub, Krank): nur in der vollen Liste
    const sonder = (typ, von, bis, titel, icon, klick) => `<li class="pl-st pl-so${bis < h ? " war" : ""}${h >= von && h <= bis ? " jetzt" : ""}" data-von="${esc(von)}"><${klick ? `button type="button" data-plso="${typ}"` : `div`} class="pl-zk${klick ? "" : " pl-ro"}"><span class="pl-marke pl-so-${typ}" aria-hidden="true">${W.icon(icon, 14)}</span>
        <span class="pl-ph-t"><b>${esc(titel)}</b><small>${esc(dauerT(von, bis))} · ${esc(dkurz(von))} – ${esc(dch(bis))}</small></span>${klick ? W.icon("weiter", 18) : "<span></span>"}</${klick ? "button" : "div"}></li>`;
    const E = window.V75UI && window.V75UI.einstellungen ? (window.V75UI.einstellungen() || {}) : {};
    const sond = [];
    for (const l of E.lager || []) sond.push(sonder("lager", l.von, l.bis, "Trainingslager", "zelt", true));
    for (const u of E.urlaub || []) sond.push(sonder("urlaub", u.von, u.bis, u.notiz ? `Urlaub · ${u.notiz}` : "Urlaub", "sonne", true));
    if (E.krank && E.krank.von && E.krank.bis) sond.push(sonder("krank", E.krank.von, E.krank.bis, E.krank.grund === "verletzt" ? "Verletzt" : E.krank.grund === "pause" ? "Trainingspause" : "Krank", "warm", false));
    if (E.status && E.status.art === "krank" && E.status.ab) sond.push(sonder("krank", E.status.ab, h > E.status.ab ? h : E.status.ab, "Krank", "warm", false));
    const items = [], ph = [], alle = [];
    const letztes = R.filter((r) => r.date < h && r.date < (seg[0] ? seg[0].von : h)).pop();
    if (letztes) items.push(rennZeile(letztes, true));
    seg.forEach((s) => {
      const [name, farbe] = P.PHASE[s.phase] || [s.phase, "--muted"], n = s.wochen.length;
      const wa = s.aktiv ? s.wochen.find((w) => h >= w.woche && h <= FK().addDays(w.woche, 6)) : null;
      const wiText = wa && isNum(wa.phaseNr) && (wa.basis || wa.phase) === s.phase ? ` · Woche ${wa.phaseNr} von ${wa.phaseN}` : "";
      const idx = ph.length; ph.push({ name, farbe, von: s.von, bis: s.bis, wochen: s.wochen });
      items.push(`<li class="pl-st pl-ph${s.aktiv ? " aktiv" : ""}${s.bis < h ? " war" : ""}" style="--ph:var(${farbe})" data-von="${esc(s.von)}">
        <button type="button" class="pl-ph-k" data-plph="${idx}" aria-haspopup="dialog"><span class="pl-marke" aria-hidden="true"></span>
          <span class="pl-ph-t"><b>${esc(name)}${s.aktiv ? `<span class="sr-only"> (jetzt)</span>` : ""}</b><small>${s.aktiv && !wiText ? "noch " : ""}${n} ${n === 1 ? "Woche" : "Wochen"}${wiText} · ${esc(dkurz(s.von))} – ${esc(dch(s.bis))}</small></span>
          ${W.icon("weiter", 18)}</button></li>`);
      for (const r of R) if (r.date >= s.von && r.date <= s.bis) items.push(rennZeile(r, r.date < h));
    });
    // volle Liste: Phasen, Rennen und Sonderphasen nach Beginn sortiert (vergangene Rennen, Urlaube und Krankheiten vor der laufenden Phase eingeschlossen)
    const vorher = R.filter((r) => r.date < (seg[0] ? seg[0].von : h) && r !== letztes).map((r) => rennZeile(r, true));
    for (const x of vorher.concat(items, sond)) alle.push(x);
    alle.sort((a, b) => ((a.match(/data-von="([^"]+)"/) || [])[1] || "").localeCompare((b.match(/data-von="([^"]+)"/) || [])[1] || ""));   // stabil: gleiche Tage behalten die Reihenfolge
    ST = { ph, ART, h, alle };
    const iA = items.findIndex((x) => x.startsWith(`<li class="pl-st pl-ph aktiv`)), bis = (iA < 0 ? 0 : iA) + 1;     // bis und mit dem Nächsten
    const mehr = items.length > bis + 1 || sond.length > 0 || vorher.length > 0;
    const sicht = items.map((x, i) => (i > bis ? x.replace('<li class="pl-st ', '<li class="pl-st pl-mehr ') : x));
    box.innerHTML = `<ol class="pl-zeit${items.length > bis + 1 ? " kurz" : ""}">${sicht.join("")}</ol>
      ${mehr ? `<button type="button" class="pl-alle" aria-haspopup="dialog"><b>Alle anzeigen</b>${W.icon("weiter", 18)}</button>` : ""}
      <p class="hint">Phasen rückwärts ab ${esc(S.haupt.name)} (${esc(S.regel)}): ${esc(S.annahmen)}. Vorschlag zur Orientierung – Mein Plan führt, Enduco steht als Referenz daneben. Wochenstunden überall gleich gezählt: Schwimmen, Rad, Laufen und Touren (Skitour, Langlauf, Wandern); «absolviert» = Bewegungszeit, «geplant» = Mein Plan (Krafttraining und andere Sportarten stehen in eigenen Zeilen).</p>`;
    const alleB = box.querySelector(".pl-alle"); if (alleB) alleB.onclick = () => P.alleBlatt();
    box.querySelectorAll("[data-plrennen]").forEach((b) => (b.onclick = () => window.APP && window.APP.showTab("plan-rennen")));
    box.querySelectorAll("[data-plph]").forEach((b) => (b.onclick = () => P.phasenBlatt(Number(b.dataset.plph))));
  }

  /* ---------- Wochenstunden je Sportart: absolviert (gefüllt) und geplant (Rand), Phasen darunter ---------- */
  P.wochenDaten = function (acts, planned, heute, wochenZurueck, wochenVor, planDauer, saisonWochen) {
    const W = V6(), m0 = W.montag(heute), out = [];
    const add = (iso, n) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
    const phase = new Map((saisonWochen || []).map((w) => [w.woche, w.phase]));
    for (let k = -wochenZurueck; k <= wochenVor; k++) {
      const mo = add(m0, 7 * k), so = add(mo, 6), r = { woche: mo, kw: W.isoWoche(mo), jetzt: k === 0, ist: {}, plan: {}, phase: phase.get(mo) || null };
      for (const s of SP) { r.ist[s] = 0; r.plan[s] = 0; }
      for (const a of acts || []) if (a.date >= mo && a.date <= so) { const s = SP.includes(a.sport) ? a.sport : "andere"; r.ist[s] += (a.mv || a.dur || 0) / 3600; }
      for (const p of planned || []) if (p.date >= mo && p.date <= so && p.date >= heute) {
        const s = SP.includes(p.sport) ? p.sport : "andere", d = (planDauer ? planDauer(p) : p.dur_s) || 0;
        if (p.date === heute && (acts || []).some((a) => a.date === heute && a.sport === p.sport)) continue;    // heute schon erledigt
        r.plan[s] += d / 3600;
      }
      r.summe = SP.reduce((x, s) => x + r.ist[s] + r.plan[s], 0);
      out.push(r);
    }
    return out;
  };
  function wochenZeichnen(S) {
    const box = $("pl-wochen"); if (!box) return;
    const W = V6(), h = heuteISO();
    // V7 (Saisonübersicht wie enduco): 8 Wochen zurück bis zum Hauptrennen (höchstens 40 Wochen voraus); geplant = Mein Plan, nicht Enduco
    const U = window.V7UI, mo0 = window.V64 ? window.V64.montag(h) : h, letzte = S && S.wochen && S.wochen.length ? S.wochen[S.wochen.length - 1].woche : null;
    const vor = letzte ? Math.max(4, Math.min(40, Math.round((Date.parse(letzte + "T12:00:00Z") - Date.parse(mo0 + "T12:00:00Z")) / 6048e5))) : 4;
    const MP = []; if (U && window.V64) for (let k = 0; k <= vor; k++) MP.push(...U.meinPlanWoche(window.V64.addDays(mo0, 7 * k)));
    const D = P.wochenDaten(C.D.activities, MP, h, 8, vor, (p) => p.dur_s, S ? S.wochen : []);
    const jede = D.length > 28 ? 6 : D.length > 16 ? 4 : 2;     // V9.74.0 saison-achse-1.0: bei ~40 Säulen ist alle 6 Wochen ein Label lesbar
    const max = Math.max(5, Math.ceil(Math.max(...D.map((r) => r.summe)) / 5) * 5);
    const w = 360, hgt = 196, x0 = 30, y0 = 8, yb = 160, bw = (w - x0) / D.length, Y = (v) => yb - (v / max) * (yb - y0);
    const farbe = (s) => `var(--sp-${s === "andere" ? "andere" : s})`;
    const jetztI = D.findIndex((r) => r.jetzt);
    const bars = D.map((r, i) => {
      let y = yb; const x = x0 + i * bw + 3, bwi = bw - 6, out = [];
      for (const s of SP) { const v = r.ist[s]; if (v > 0.01) { const hh = (v / max) * (yb - y0); y -= hh; out.push(`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bwi.toFixed(1)}" height="${Math.max(1, hh - 1).toFixed(1)}" rx="2" style="fill:${farbe(s)}"><title>KW ${r.kw}: ${SP_WORT[s]} ${window.ZEIT.std(v)} absolviert</title></rect>`); } }
      for (const s of SP) { const v = r.plan[s]; if (v > 0.01) { const hh = (v / max) * (yb - y0); y -= hh; out.push(`<rect x="${(x + 0.8).toFixed(1)}" y="${(y + 0.8).toFixed(1)}" width="${(bwi - 1.6).toFixed(1)}" height="${Math.max(1, hh - 2.6).toFixed(1)}" rx="2" style="fill:none;stroke:${farbe(s)};stroke-width:1.6"><title>KW ${r.kw}: ${SP_WORT[s]} ${window.ZEIT.std(v)} geplant</title></rect>`); } }
      const ph = r.phase ? `<rect x="${(x0 + i * bw + 1).toFixed(1)}" y="${yb + 6}" width="${(bw - 2).toFixed(1)}" height="5" rx="2" style="fill:var(${(P.PHASE[r.phase] || [0, "--muted"])[1]})"><title>${esc(r.phase)}</title></rect>` : "";
      // V9.74.0 saison-achse-1.0: Beschriftung alle `jede` Wochen vom heutigen Stand aus (kein «jetzt»-Text neben einem KW-Label), letztes Label am Rand rechtsbündig statt abgeschnitten
      const cx = x0 + i * bw + bw / 2, rand = cx > w - 16, zeige = jetztI >= 0 ? (i - jetztI) % jede === 0 : (D.length - 1 - i) % jede === 0;
      const lab = zeige ? `<text x="${(rand ? w : cx).toFixed(1)}" y="${yb + 26}" text-anchor="${rand ? "end" : "middle"}" class="pl-ax${r.jetzt ? " jetzt" : ""}">KW ${r.kw}</text>` : "";
      return out.join("") + ph + lab;
    }).join("");
    const grid = [0, max / 2, max].map((v) => `<line x1="${x0}" x2="${w}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" class="pl-grid"/><text x="${x0 - 5}" y="${(Y(v) + 3.5).toFixed(1)}" text-anchor="end" class="pl-ax">${v} h</text>`).join("");
    const jetzt = D.findIndex((r) => r.jetzt);
    const mark = jetzt >= 0 ? `<rect x="${(x0 + jetzt * bw).toFixed(1)}" y="${y0 - 4}" width="${bw.toFixed(1)}" height="${yb - y0 + 4}" rx="6" class="pl-jetzt-bg"/>` : "";
    const phasen = [...new Set(D.map((r) => r.phase).filter(Boolean))];
    box.innerHTML = `<svg class="pl-chart" viewBox="0 0 ${w} ${hgt}" role="img" aria-label="Wochenstunden je Sportart, 8 Wochen zurück bis ${vor} Wochen voraus">${mark}${grid}${bars}</svg>
      <div class="pl-legende">${SP.filter((s) => D.some((r) => r.ist[s] + r.plan[s] > 0.01)).map((s) => `<span><i style="background:${farbe(s)}"></i>${SP_WORT[s]}</span>`).join("")}<span><i class="rand"></i>geplant</span>
        ${phasen.map((p) => `<span><i class="ph" style="background:var(${(P.PHASE[p] || [0, "--muted"])[1]})"></i>${esc((P.PHASE[p] || [p])[0])}</span>`).join("")}</div>
      <details class="we-info pl-info"><summary>ⓘ So liest du das Diagramm</summary><p class="hint">Gefüllt = absolviert (Bewegungszeit aus den Aktivitäten), Rand = noch geplant in Mein Plan (Vorschlag mit deinen Änderungen). Farbstreifen = Phase. Die farbig hinterlegte Säule ist die laufende Woche.</p></details>`;
  }
})();
