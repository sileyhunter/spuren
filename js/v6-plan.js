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
  /** V9.74.0 phasen-wochen-1.0: Dauer und Training Score je Woche beim Aufklappen – dieselbe Rechnung wie das Wochenband im Kalender (V78UI.wochenZahlenFuer:
   *  Mein Plan, sonst absolviert; «≥» wenn die Last offen ist). Erst beim Aufklappen gerechnet, nicht für alle Wochen der Saison auf einmal. */
  function wochenZahlenFuellen(ul) {
    const V = window.V78UI; if (!V || !V.wochenZahlenFuer) return;
    const felder = [...ul.querySelectorAll("[data-kwz]")]; if (!felder.length) return;
    const Z = V.wochenZahlenFuer(felder.map((f) => f.dataset.kwz));
    felder.forEach((f) => {
      const z = Z.get(f.dataset.kwz); if (!z) { f.textContent = "–"; return; }
      f.innerHTML = `<b>${esc(z.h)}</b><span aria-hidden="true"> · </span><b>${esc(String(z.tl).replace(/^mind\. /, "≥ "))} TL</b> <small>${esc(z.was)}</small>`;
      f.title = `${z.was}: ${z.h}, TL ${z.tl}`;
    });
  }
  function phasenZeichnen(S) {
    const box = $("pl-phasen"); if (!box) return;
    const W = V6(), h = heuteISO();
    if (!S) { box.innerHTML = `<p class="ek-ohne">Ohne Hauptrennen keine Phasen.</p>`; return; }
    // saison-1.2: die laufende Phase ganz (ab ihrem Beginn), damit «Woche x von y» stimmt; Grundlage hat keinen festen Beginn
    const L = S.alle && S.ab ? S.alle.filter((w) => w.woche >= S.ab) : S.wochen;
    const seg = W.phasenSegmente(L, h), R = rennen();
    const ART = window.V66 ? window.V66.wochenart(window.V75UI && window.V75UI.wochenMitLager ? window.V75UI.wochenMitLager(S.alle || S.wochen) : (S.alle || S.wochen)) : new Map();   // V9.99.17: wie geplant (Lager)   // V6.6 wochenblatt-1.0: Belastung 1–3, Erholung, Taper, Rennwoche
    const items = [];
    // plan-enduco-1.0: senkrechter Balken – erledigt grün, ▶ = jetzt, Flagge = Rennen. Sichtbar sind das letzte Rennen, die laufende Phase und das Nächste.
    const rennZeile = (r, war) => `<li class="pl-st pl-ziel${r.prio === "A" ? " a" : ""}${war ? " war" : ""}"><button type="button" class="pl-zk" data-plrennen><span class="pl-marke flagge" aria-hidden="true">${W.icon("flagge", 14)}</span>
        <span class="pl-ph-t"><b>${esc(r.short || r.name)}</b><small>1 Tag · ${esc(dch(r.date))} · ${esc(r.prio)}-Rennen</small></span>${W.icon("weiter", 18)}</button></li>`;
    const letztes = R.filter((r) => r.date < h && r.date < (seg[0] ? seg[0].von : h)).pop();
    if (letztes) items.push(rennZeile(letztes, true));
    seg.forEach((s) => {
      const [name, farbe] = P.PHASE[s.phase] || [s.phase, "--muted"], n = s.wochen.length;
      const wa = s.aktiv ? s.wochen.find((w) => h >= w.woche && h <= FK().addDays(w.woche, 6)) : null;
      const wiText = wa && isNum(wa.phaseNr) && (wa.basis || wa.phase) === s.phase ? ` · Woche ${wa.phaseNr} von ${wa.phaseN}` : "";
      const wochen = s.wochen.map((w) => {
        const jetzt = h >= w.woche && h <= FK().addDays(w.woche, 6);
        const art = ART.get(w.woche);
        return `<li class="${jetzt ? "jetzt" : ""}${window.V66UI ? " pl-w-klick" : ""}" ${window.V66UI ? `data-kwblatt="${esc(w.woche)}" role="button" tabindex="0" aria-label="KW ${W.isoWoche(w.woche)}: Wochenblatt öffnen"` : ""}><span>KW ${W.isoWoche(w.woche)} · ${esc(dkurz(w.woche))}–${esc(dkurz(FK().addDays(w.woche, 6)))}</span>
          <span class="pl-w-tags">${art ? `<em class="pl-tag${art.art === "erholung" ? " erh" : ""}">${esc(art.text)}</em>` : w.erholung ? `<em class="pl-tag erh">Erholung</em>` : ""}${(w.rennen || []).map((x) => `<em class="pl-tag rennen">${esc(x)}</em>`).join("")}</span>
          <span class="pl-w-h" data-kwz="${esc(w.woche)}"></span></li>`;
      }).join("");
      items.push(`<li class="pl-st pl-ph${s.aktiv ? " aktiv" : ""}${s.bis < h ? " war" : ""}" style="--ph:var(${farbe})">
        <button type="button" class="pl-ph-k" aria-expanded="false"><span class="pl-marke" aria-hidden="true"></span>
          <span class="pl-ph-t"><b>${esc(name)}${s.aktiv ? `<span class="sr-only"> (jetzt)</span>` : ""}</b><small>${s.aktiv && !wiText ? "noch " : ""}${n} ${n === 1 ? "Woche" : "Wochen"}${wiText} · ${esc(dkurz(s.von))} – ${esc(dch(s.bis))}</small></span>
          ${W.icon("weiter", 18)}</button>
        <ul class="pl-wochen" hidden>${wochen}</ul></li>`);
      for (const r of R) if (r.date >= s.von && r.date <= s.bis) items.push(rennZeile(r, r.date < h));
    });
    const iA = items.findIndex((x) => x.startsWith(`<li class="pl-st pl-ph aktiv`)), bis = (iA < 0 ? 0 : iA) + 1;     // bis und mit dem Nächsten
    const sicht = items.map((x, i) => (i > bis ? x.replace('<li class="pl-st ', '<li class="pl-st pl-mehr ') : x)), mehr = items.length > bis + 1;
    box.innerHTML = `<ol class="pl-zeit${mehr ? " kurz" : ""}">${sicht.join("")}</ol>
      ${mehr ? `<button type="button" class="pl-alle" aria-expanded="false"><b>Alle anzeigen</b>${W.icon("weiter", 18)}</button>` : ""}
      <p class="hint">Phasen rückwärts ab ${esc(S.haupt.name)} (${esc(S.regel)}): ${esc(S.annahmen)}. Vorschlag zur Orientierung – Mein Plan führt, Enduco steht als Referenz daneben. Wochenstunden überall gleich gezählt: nur Schwimmen, Rad und Laufen; «absolviert» = Bewegungszeit, «geplant» = Mein Plan (Krafttraining und andere Sportarten stehen in eigenen Zeilen).</p>`;
    const alle = box.querySelector(".pl-alle");
    if (alle) alle.onclick = () => { const kurz = box.querySelector(".pl-zeit").classList.toggle("kurz"); alle.setAttribute("aria-expanded", String(!kurz)); alle.querySelector("b").textContent = kurz ? "Alle anzeigen" : "Weniger anzeigen"; };
    box.querySelectorAll("[data-plrennen]").forEach((b) => (b.onclick = () => window.APP && window.APP.showTab("plan-rennen")));
    // V6.6 wochenblatt-1.0: jede KW antippen → Wochenblatt (Wochenart, Stunden, TL ≈, Schlüsseleinheiten)
    box.querySelectorAll("[data-kwblatt]").forEach((li) => { li.onclick = () => window.V66UI.wochenblatt(li.dataset.kwblatt);
      li.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); window.V66UI.wochenblatt(li.dataset.kwblatt); } }; });
    box.querySelectorAll(".pl-ph-k").forEach((b) => (b.onclick = () => {
      const ul = b.parentElement.querySelector(".pl-wochen"), auf = ul.hidden;
      ul.hidden = !auf; b.setAttribute("aria-expanded", String(auf)); b.parentElement.classList.toggle("offen", auf);
      if (auf) wochenZahlenFuellen(ul);
    }));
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
