/* Ironman Notebook V9.2 – Auftrag «Woche wie Enduco», Etappe W1 (docs/auftrag-enduco-woche.md), Oberfläche:
   - woche-einstellen-1.0: EIN Blatt für Zeiten, Sportarten und Sperren der Woche (statt «Trainingsverfügbarkeit der ganzen Woche»): je Tag Wochentag und Datum,
     Zeitregler (0 = kein Training bis 5 h in 15-min-Schritten, ganz rechts «offen»), Sportarten Schwimmen · Rad · Laufen, Schloss; Zustand des Tages
     (Standard · von Hand · gesperrt) und «Zurück auf Standard»; «nur diese Woche» oder «jede Woche so». Speichern → einmal umplanen → Bericht.
     Im Bearbeiten-Modus gehört alles zum Entwurf (✓ speichert, ✕ verwirft, ↶/↷ Schritt für Schritt).
   - fehlt-zeit-1.0: die Frage als Blatt («Die Woche geht nicht auf …») mit je einem Knopf je Tag (kleinstes nötiges Mehr) und «verteilt», dazu «Nein, so lassen».
   - umplanen-1.0: Bericht nach dem Umplanen oben im Kalender (bleibt bis zum Wegwischen): was sich geändert hat, Wochenlast vorher → nachher, was fehlt,
     ↶ Rückgängig (Woche und Verfügbarkeit), Details, «Ausgleichen» bei gestrichenen Einheiten unter dem Wochenbereich.
   Texte eigen, Symbole der Seite. Rechnet nichts selbst: Kern in js/v66.js (V66 «umplanen»), Hilfen in js/v92.js, Speichern über V66UI.planen. */
(function () {
  "use strict";
  const N = (window.V92UI = window.V92UI || {});
  const UI = () => window.V5UI, V6 = () => window.V6, V66 = () => window.V66, V92 = () => window.V92, P = () => window.V64UI, M = () => window.V66UI, V59 = () => window.V59;
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const spFarbe = (sp) => `var(--sp-${["rad", "lauf", "schwimm"].includes(sp) ? sp : "andere"})`;
  let C = null;
  const bereit = () => { C = UI() && UI().C; return !!(C && V66() && V92() && V6() && P() && P().kontextFuer && M() && M().planen); };
  const heute = () => C.iso(C.today);
  const add = (s, n) => { const d = new Date(s + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const montag = (s) => add(s, -((new Date(s + "T12:00:00Z").getUTCDay() + 6) % 7));
  const dkurz = (s) => { const [, m, d] = s.split("-"); return `${+d}.${+m}.`; };
  const SP = ["schwimm", "rad", "lauf"], SPW = { schwimm: "Schwimmen", rad: "Rad", lauf: "Laufen" };
  const STD_MAX = 20;                                                       // 20 × 15 min = 5 h (woche-einstellen-1.0)
  const imEnt = () => !!(M() && M().imEntwurf && M().imEntwurf());

  /* ---------------- woche-einstellen-1.0 ---------------- */
  /** Woche, mit der «Einzelne Woche» beginnt: die laufende, solange noch mindestens drei Tage (inkl. heute) offen sind, sonst die nächste. */
  N.startWoche = function () {
    if (!bereit()) return null;                                             // woche-start-1.0: direkt aus «Plan verwalten» ist C noch nicht gesetzt (Roboter, 7.12.2026)
    const h = heute(), mo = montag(h), offen = 7 - Math.round((Date.parse(h + "T12:00:00Z") - Date.parse(mo + "T12:00:00Z")) / 864e5);
    return offen >= 3 ? mo : add(mo, 7);
  };
  /** Blatt «Woche einstellen» für die Woche mo. opt = { zurueck, standard: true (aus den Planeinstellungen: eigener Editor «Standard je Wochentag», V9.74.0
   *  standard-editor-1.0 – ohne Woche, ohne vergangene Tage, ohne Sperre; gespeichert wird über die nächste Woche) } */
  N.wocheEinstellen = function (mo, opt) {
    if (!bereit()) return;
    opt = opt || {};
    const stdM = !!opt.standard;
    mo = montag(mo || heute());
    if (stdM) { const nae = add(montag(heute()), 7); if (P().kontextFuer(nae)) mo = nae; }       // Bezugswoche: die nächste, damit kein Tag «vergangen» ist
    const W = V6(), K = P().kontextFuer(mo); if (!K) return;
    const verf = K.verf || (P().verfuegbarkeit ? P().verfuegbarkeit() : null), E = P().planEintrag(mo), h = heute();
    const std = (wt) => { const e = verf && verf.eintrag ? verf.eintrag("vf-wt-" + wt) : null; return e && !e.entfernt ? { min: e.min == null ? null : e.min, sport: Array.isArray(e.sport) ? e.sport.slice() : null, draussen: V66().vfDraussen(e) } : null; };
    // V9.99.132 verfuegbarkeit-draussen-1.0 (Silas 22.12.2026): statt der drei Sportarten nur Skitour, Langlauf, Traillauf oder Wandern an einem Tag – die Seite plant das Training dazu
    const X77 = window.V77 && window.V77.verfHinweis ? window.V77 : null, DR = X77 ? V66().VF_DRAUSSEN : [], drT = (x) => X77.ARTEN[x].titel;
    const zeilen = Array.from({ length: 7 }, (_, i) => {
      const d = add(mo, i);
      if (stdM) {                                                            // Standard des Wochentags (vf-wt-N), nie ein Tageseintrag
        const s0 = std(V66().wtNr(d)), kein0 = V66().vfKein(s0), dr0 = s0 && s0.draussen ? s0.draussen.slice() : [];
        return { date: d, vorbei: false, rennen: false, zustand: "standard", hand: false, gesperrt: false, gesperrt0: false, einheitGesperrt: false,
          min: kein0 ? 0 : s0 && isNum(s0.min) ? s0.min : null, sport: dr0.length ? [] : !kein0 && s0 && Array.isArray(s0.sport) && s0.sport.length ? SP.filter((x) => s0.sport.includes(x)) : SP.slice(), draussen: dr0, geaendert: false, zurueck: false };
      }
      const v = M().vfNachHand ? M().vfNachHand(d, verf ? verf(d) : null) : verf ? verf(d) : null, t = E && E.tage ? E.tage[d] : null, kw = (K.w.tage.find((x) => x.date === d) || {});
      const kein = V66().vfKein(v), dr = (V66().vfDraussen(v) || []).slice();
      const te = verf && verf.eintrag ? verf.eintrag("vf-" + d) : null;
      return { date: d, vorbei: d < h, rennen: !!kw.rennen, zustand: V92().zustand(verf, d, t), hand: !!(te && !te.entfernt), gesperrt: !!(t && t.gesperrt), gesperrt0: !!(t && t.gesperrt), einheitGesperrt: !!(t && Array.isArray(t.einheiten) && t.einheiten.some((s) => s && s.gesperrt)),
        min: kein ? 0 : v && isNum(v.min) ? v.min : null, sport: dr.length ? [] : !kein && v && Array.isArray(v.sport) && v.sport.length ? SP.filter((x) => v.sport.includes(x)) : SP.slice(), draussen: dr, geaendert: false, zurueck: false };
    });
    const S = { modus: stdM ? "standard" : "woche", ansicht: opt.ansicht === "sport" ? "sport" : "tag" };
    const nVorbei = zeilen.filter((z) => z.vorbei).length;
    const maxI = (z) => Math.max(STD_MAX, z.min != null ? Math.ceil(z.min / 15) : 0), idx = (z) => (z.min == null ? maxI(z) + 1 : Math.round(z.min / 15));
    // verfuegbarkeit-draussen-2.0 (Silas 22.12.2026): bei Skitour, Langlauf, Traillauf, Wandern ist der Regler deine Dauer (1 bis 8 h, ohne «offen»); ganz links weiter «Kein Training»
    const DR_MAX = 32, maxR = (z) => (z.draussen.length ? Math.max(DR_MAX, z.min ? Math.ceil(z.min / 15) : 0) : maxI(z) + 1);
    for (const z of zeilen) if (z.draussen.length && X77) { const a = X77.verfArt(z.draussen, z.min); z.draussen = a ? [a] : []; if (z.min !== 0) z.min = X77.verfDauer(a, z.min); }
    const leerT = (z) => z.min === 0 || (!z.sport.length && !z.draussen.length);
    const wert = (z) => (leerT(z) ? "Kein Training" : z.min == null ? "offen" : V92().dauer(z.min));
    // Zustand des Tages (Silas 22.11.: «gleiche dort ab, wie es dargestellt ist»): gesperrt · von Hand · Standard – so, wie er nach dem Speichern gilt
    const zustandText = (z) => (z.gesperrt || z.einheitGesperrt ? "gesperrt" : z.zurueck || S.modus === "standard" ? "Standard" : z.geaendert || z.hand ? "von Hand" : "Standard");
    const drHinweis = (z) => (z.draussen.length ? X77.verfHinweis(z.draussen, z.min) : "Wähle, was du an diesem Tag machst, und stell die Dauer ein. Alles andere rückt auf andere Tage.");
    const zeile = (z, i) => {
      const aus = z.vorbei || z.rennen;
      return `<li class="we-tag${z.min === 0 ? " aus" : ""}${aus ? " vorbei" : ""}" data-we="${i}">
        <div class="we-kopf${stdM ? " we-kopf-std" : ""}"><b id="we-t${i}">${esc(V92().tag(z.date))}${stdM ? "" : ` <small>${esc(dkurz(z.date))}</small>`}</b>
          ${stdM ? "" : `<span class="we-zst" data-wezst>${esc(zustandText(z))}</span>`}<em data-wewert>${esc(wert(z))}</em>
          ${stdM ? "" : `<button type="button" class="we-lock" data-welock aria-pressed="${z.gesperrt}" aria-label="${esc(V92().tag(z.date))} sperren" ${aus || z.einheitGesperrt ? "disabled" : ""}>${W.icon("schloss", 16)}</button>`}</div>
        ${aus ? (z.rennen ? `<p class="hint we-hint">Renntag – bleibt, wie er ist.</p>` : "") : `<div class="we-zeile">
          <span class="we-sp" role="group" aria-labelledby="we-t${i}">${SP.map((x) => `<button type="button" class="vw-chip" data-wesp="${x}" aria-pressed="${z.sport.includes(x)}" aria-label="${SPW[x]}" style="--sp:${spFarbe(x)}" ${z.min === 0 ? "disabled" : ""}>${W.sportIcon(x, 17)}<i aria-hidden="true">${W.icon("haken", 11)}</i></button>`).join("")}${DR.length ? `<button type="button" class="vw-chip we-dr-auf" data-wedr aria-expanded="${z.draussen.length > 0}" aria-label="Nur draussen: Skitour, Langlauf, Traillauf, Wandern" style="--sp:var(--sp-ski)" ${z.min === 0 ? "disabled" : ""}>${W.sportIcon("ski", 17)}</button>` : ""}</span>
          <input type="range" class="we-r" min="0" max="${maxR(z)}" step="1" value="${idx(z)}" data-wer aria-label="${esc(V92().tag(z.date))}: ${z.draussen.length ? "Dauer, ganz links kein Training" : "Trainingszeit, ganz links kein Training, ganz rechts offen"}" aria-valuetext="${esc(wert(z))}"></div>
          ${DR.length ? `<div class="we-dr" data-wedrz ${z.draussen.length ? "" : "hidden"}><span class="we-dr-c" role="group" aria-label="${esc(V92().tag(z.date))}: nur draussen">${DR.map((x) => `<button type="button" class="chip" data-wedrx="${x}" aria-pressed="${z.draussen.includes(x)}">${esc(drT(x))}</button>`).join("")}</span>
            <p class="hint we-hint" data-wedrh aria-live="polite">${esc(drHinweis(z))}</p></div>` : ""}
          <button type="button" class="btn klein we-std" data-westd ${z.hand && S.modus === "woche" && !z.zurueck ? "" : "hidden"}>Zurück auf Standard</button>`}</li>`;
    };
    // V9.74.0 zwei-felder-1.0 (Silas 6.12.2026): zwei Reiter in einem Blatt – «Standardwoche» (gilt für jede Woche) und «Einzelne Woche» (eine Kalenderwoche wählen und von Hand ändern;
    // was nicht von Hand gesetzt ist, folgt der Standardwoche)
    const TAB_TXT = { standard: "Gilt für jede Woche. Einzelne Wochen änderst du unter «Einzelne Woche»; sie folgen dieser Standardwoche, solange du dort nichts von Hand setzt.",
      woche: "Ohne eigene Einstellung gilt deine Standardwoche («Standard»). Was du hier änderst, gilt nur in dieser Woche («Von Hand»)." };
    const tabsHTML = `<div class="row we-modus" role="tablist" aria-label="Verfügbarkeit">
        <button type="button" class="chip" role="tab" data-wetab="standard" aria-selected="${stdM}" aria-pressed="${stdM}">Standardwoche</button>
        <button type="button" class="chip" role="tab" data-wetab="woche" aria-selected="${!stdM}" aria-pressed="${!stdM}">Einzelne Woche</button></div>
      <p class="hint we-modustxt" ${S.ansicht === "sport" ? "hidden" : ""}>${esc(TAB_TXT[stdM ? "standard" : "woche"])}</p>`;
    const kopfHTML = stdM
      ? `<div class="blatt-titel">${W.icon("kalender", 30)}<h2 id="v59-ov-h" tabindex="-1">Trainingsverfügbarkeit</h2>
        <p class="sub">Standard je Wochentag – gilt ab der nächsten Woche.</p></div>`
      : `<div class="blatt-titel">${W.icon("kalender", 30)}<h2 id="v59-ov-h" tabindex="-1">Woche einstellen</h2>
        <div class="we-nav"><button type="button" class="we-nb" data-wenav="-1" aria-label="Vorherige Woche">${W.icon("zurueck", 18)}</button>
          <p class="sub">KW ${W.isoWoche(mo)} · ${esc(dkurz(mo))}–${esc(dkurz(add(mo, 6)))}${imEnt() ? " · im Entwurf (✓ speichert)" : ""}</p>
          <button type="button" class="we-nb" data-wenav="1" aria-label="Nächste Woche">${W.icon("weiter", 18)}</button></div></div>`;
    const html = `${kopfHTML}
      ${tabsHTML}${!stdM && nVorbei && nVorbei < 7 ? `<p class="hint we-hint">Vergangene Tage sind ausgeblendet.</p>` : !stdM && nVorbei ? `<p class="hint we-hint">Diese Woche ist vorbei – nur lesbar. Mit › stellst du die nächste ein.</p>` : ""}
      <div class="row we-ansicht" role="group" aria-label="Ansicht"><button type="button" class="chip" data-weans="tag" aria-pressed="${S.ansicht === "tag"}">Nach Tag</button><button type="button" class="chip" data-weans="sport" aria-pressed="${S.ansicht === "sport"}">Nach Sportart</button></div>
      ${stdM ? "" : `<div class="we-bal" ${S.ansicht === "sport" ? "hidden " : ""}data-webal role="group" aria-label="Workout-Dauer gegen Trainingsverfügbarkeit"></div>`}
      <div class="we-wunsch" data-wewunsch ${S.ansicht === "sport" ? "" : "hidden"}></div>
      <ul class="we-liste" ${S.ansicht === "sport" ? "hidden" : ""}>${zeilen.map((z, i) => ({ z, i })).filter(({ z }) => stdM || !(z.vorbei && !z.rennen) || zeilen.every((x) => x.vorbei && !x.rennen)).map(({ z, i }) => zeile(z, i)).join("")}</ul>
      ${stdM ? "" : `<button type="button" class="btn klein we-alle" data-wealle hidden>Alle Tage zurücksetzen</button>`}
      <details class="we-info"><summary>ⓘ So gilt es</summary><p class="hint">${esc(V92().VERSIONS.woche)}: Zeit = höchstens so viel trainiert die Seite an diesem Tag (harte Grenze), Sportarten = nur diese plant sie dort. Mit dem Skifahrer wählst du statt der Sportarten Skitour, Langlauf, Traillauf oder Wandern; der Regler ist dann deine Dauer, geplant wird Grundlage. Die Seite zieht die Stunden bei Rad oder Laufen ab und verteilt den Rest auf die anderen Tage.
        ${stdM ? `«Standard» ist deine Zeit für diesen Wochentag; ein Tag, den du von Hand gesetzt hast, geht vor. Gespeichert wird einmal über die nächste Woche (${esc(V66().VERSIONS.umplanen)}), alle späteren Wochen folgen von selbst.`
        : `«Von Hand» gilt nur an diesem Tag und bleibt, bis du ihn «Zurück auf Standard» stellst; «Standard» ist deine Zeit für diesen Wochentag. Das Schloss hält einen Tag fest: dort ändert sich beim Umplanen nichts.
        Beim Speichern rechnet die Seite die ganze Woche einmal neu (${esc(V66().VERSIONS.umplanen)}); was nicht mehr passt, kommt an einen anderen Tag – fehlt Zeit, fragt sie.`}</p></details>
      <p class="warn-t" data-wefehler hidden></p>
      <div class="blatt-fuss"><button type="button" class="btn" data-wez>${W.icon("zurueck", 16)} Abbrechen</button><button type="button" class="btn primary gross" data-weok>${W.icon("haken", 18)} ${imEnt() ? "Übernehmen" : "Speichern"}</button></div>`;
    const ov = V59().blatt("we-blatt", html);
    // V9.98.0 verfuegbarkeit-balken-1.0 (Silas 9.12.2026, wie enduco): oben zwei Balken – Workout-Dauer der Woche gegen Trainingsverfügbarkeit, rechnet beim Verschieben der Regler mit
    const geplantMin = K.w.tage.reduce((a, t) => a + (t.rennen || t.date < h ? 0 : (t.einheiten || []).reduce((x, e) => x + (typeof e.dauer === "number" && isFinite(e.dauer) ? e.dauer : 0), 0)), 0);
    const summen = () => {
      const box = ov.querySelector("[data-webal]"); if (!box) return;
      let verf2 = 0, offen2 = false;
      for (const z of zeilen) { if (z.rennen || z.vorbei) continue; if (z.min == null) offen2 = true; else verf2 += z.min; }
      const max = Math.max(1, geplantMin, verf2), p = (x) => Math.min(100, (100 * x) / max).toFixed(1), zu = geplantMin > verf2 && !offen2;
      box.innerHTML = `<div class="we-bal-z"><span>Workout-Dauer</span><b>${esc(V92().dauer(Math.round(geplantMin)))}</b></div><span class="we-bal-b"><i style="width:${p(geplantMin)}%"></i></span>
        <div class="we-bal-z"><span>Trainingsverfügbarkeit</span><b>${offen2 ? "mind. " : ""}${esc(V92().dauer(Math.round(verf2)))}</b></div><span class="we-bal-b v"><i style="width:${p(verf2)}%"></i></span>
        ${zu ? `<p class="hint we-bal-h">Mehr Training geplant als verfügbar – «Anpassen» verteilt es neu.</p>` : ""}`;
    };
    summen();
    /* V9.99.131 wochenwunsch-1.0: «Nach Sportart» – je Sportart die Tage zum Antippen («nur Do»), «gar nicht»; dieselben Zeilen wie «Nach Tag» */
    const wunschZeichnen = () => {
      const box = ov.querySelector("[data-wewunsch]"); if (!box) return;
      const TK = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"], geht = (z) => !z.vorbei && !z.rennen && z.min !== 0 && !z.draussen.length;
      const teil = (sp) => {
        const Wu = V92().wunschVon(zeilen, sp), nie = !!Wu && !Wu.length, anker = [];
        if (Wu && !stdM) for (const z of zeilen) if (geht(z) && !Wu.includes(z.date)) for (const x of (E && E.tage && E.tage[z.date] && E.tage[z.date].einheiten) || []) if (V66().istAnker(x)) { const e = V66().einheit(x, K.ctxE || {}); if (e && e.sport === sp) anker.push(`«${e.titel}» am ${V92().kurz(z.date)}`); }
        const n = stdM ? 0 : K.w.tage.reduce((a, t) => a + (t.date >= h && !t.rennen ? (t.einheiten || []).filter((e) => e.sport === sp && e.art !== "koppel").length : 0), 0);
        const hin = [];
        if (anker.length) hin.push(`Von dir gesetzt und bleibt: ${anker.join(", ")}.`);
        if (Wu && Wu.length && n > Wu.length && sp === "schwimm") hin.push(`Im Plan stehen ${n} Schwimmeinheiten; an einem Tag hat nur eine Platz.`);
        return `<section class="we-w"><div class="we-w-k"><span class="we-w-i" style="--sp:${spFarbe(sp)}" aria-hidden="true">${W.sportIcon(sp, 19)}</span><b id="we-w-${sp}">${SPW[sp]}</b><em aria-live="polite">${esc(V92().wunschText(Wu, S.modus))}</em></div>
          <div class="we-w-t" role="group" aria-labelledby="we-w-${sp}">${zeilen.map((z, i) => `<button type="button" data-wew="${sp}" data-wewd="${z.date}" aria-pressed="${!!Wu && Wu.includes(z.date)}" aria-label="${esc(V92().tag(z.date))}" ${geht(z) ? "" : "disabled"}>${TK[i]}</button>`).join("")}</div>
          <button type="button" class="we-w-nie" data-wewnie="${sp}" aria-pressed="${nie}">${nie ? W.icon("haken", 14) + " " : ""}${stdM ? "Gar nicht" : "Diese Woche nicht"}</button>
          ${hin.length ? `<p class="hint we-hint">${esc(hin.join(" "))}</p>` : ""}</section>`;
      };
      const ohne = V92().wunschOhne(zeilen);
      box.innerHTML = `<p class="hint we-hint">Tippe den Tag an, an dem du die Sportart machen willst; weitere Tage kommen dazu. Ohne Auswahl wählt die Seite den Tag selbst.</p>${SP.map(teil).join("")}
        ${zeilen.some((z) => z.draussen.length && !z.vorbei) ? `<p class="hint we-hint">${esc(zeilen.filter((z) => z.draussen.length && !z.vorbei).map((z) => `${V92().kurz(z.date)}: nur ${z.draussen.map(drT).join(", ")}`).join(" · "))} (ändern unter «Nach Tag»)</p>` : ""}
        ${ohne.length ? `<p class="warn-t">${esc(ohne.map((d) => V92().kurz(d)).join(", "))}: keine Sportart mehr übrig – dort plant die Seite nichts.</p>` : ""}`;
      const danach = () => { ov.querySelectorAll("[data-we]").forEach((li) => { const z = zeilen[+li.dataset.we]; if (!z.vorbei && !z.rennen) zeig(li, z); }); };
      const fokus = (sel) => { const b = box.querySelector(sel); if (b) b.focus({ preventScroll: true }); };
      box.querySelectorAll("[data-wew]").forEach((b) => (b.onclick = () => { const q = `[data-wew="${b.dataset.wew}"][data-wewd="${b.dataset.wewd}"]`; V92().wunschTipp(zeilen, b.dataset.wew, b.dataset.wewd); fehler(""); danach(); wunschZeichnen(); fokus(q); }));
      box.querySelectorAll("[data-wewnie]").forEach((b) => (b.onclick = () => { const q = `[data-wewnie="${b.dataset.wewnie}"]`; V92().wunschNie(zeilen, b.dataset.wewnie); fehler(""); danach(); wunschZeichnen(); fokus(q); }));
    };
    ov.querySelectorAll("[data-weans]").forEach((b) => (b.onclick = () => {
      S.ansicht = b.dataset.weans;
      ov.querySelectorAll("[data-weans]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.weans === S.ansicht)));
      ov.querySelector(".we-liste").hidden = S.ansicht === "sport"; ov.querySelector("[data-wewunsch]").hidden = S.ansicht !== "sport";
      ov.querySelectorAll(".we-modustxt, .we-bal").forEach((x) => { x.hidden = S.ansicht === "sport"; });
      if (S.ansicht === "sport") wunschZeichnen();
    }));
    const zeig = (li, z) => {
      li.querySelector("[data-wewert]").textContent = wert(z);
      li.classList.toggle("aus", z.min === 0);
      const zs = li.querySelector("[data-wezst]"); if (zs) zs.textContent = zustandText(z);
      li.querySelectorAll("[data-wesp]").forEach((b) => { b.disabled = z.min === 0; b.setAttribute("aria-pressed", String(z.sport.includes(b.dataset.wesp))); });
      li.classList.toggle("aus", leerT(z));
      const da = li.querySelector("[data-wedr]"), dz = li.querySelector("[data-wedrz]");
      if (da && dz) {                                                       // verfuegbarkeit-draussen-1.0: gewählt = immer offen; sonst zu, bis man es aufklappt
        da.disabled = z.min === 0; if (z.min === 0) dz.hidden = true; else if (z.draussen.length) dz.hidden = false;
        da.setAttribute("aria-expanded", String(!dz.hidden)); da.classList.toggle("an", z.draussen.length > 0 && z.min !== 0);
        dz.querySelectorAll("[data-wedrx]").forEach((b) => b.setAttribute("aria-pressed", String(z.draussen.includes(b.dataset.wedrx))));
        dz.querySelector("[data-wedrh]").textContent = drHinweis(z);
      }
      const r = li.querySelector("[data-wer]");
      if (r) { const m = String(maxR(z)); if (r.max !== m) { r.max = m; r.setAttribute("aria-label", `${V92().tag(z.date)}: ${z.draussen.length ? "Dauer, ganz links kein Training" : "Trainingszeit, ganz links kein Training, ganz rechts offen"}`); } r.value = String(idx(z)); r.setAttribute("aria-valuetext", wert(z)); }
      const st = li.querySelector("[data-westd]"); if (st) st.hidden = !(z.hand && S.modus === "woche" && !z.zurueck);
      const lk = li.querySelector("[data-welock]"); if (lk) lk.setAttribute("aria-pressed", String(z.gesperrt));
      summen();
      const al = ov.querySelector("[data-wealle]"); if (al) al.hidden = !ov.querySelector("[data-westd]:not([hidden])");
    };
    { const al = ov.querySelector("[data-wealle]"); if (al) { al.hidden = !ov.querySelector("[data-westd]:not([hidden])"); al.onclick = () => { ov.querySelectorAll("[data-westd]:not([hidden])").forEach((b) => b.click()); if (S.ansicht === "sport") wunschZeichnen(); }; } }
    ov.querySelectorAll("[data-we]").forEach((li) => {
      const z = zeilen[+li.dataset.we]; if (z.vorbei || z.rennen) return;
      const r = li.querySelector("[data-wer]");
      r.oninput = () => { const i = +r.value, m = maxI(z); if (z.draussen.length) { z.min = i === 0 ? 0 : Math.max(V66().VF_DRAUSSEN_MIN, i * 15); if (i > 0 && i < 4) r.value = "4"; } else z.min = i > m ? null : i * 15; z.geaendert = true; z.zurueck = false; zeig(li, z); };
      li.querySelectorAll("[data-wesp]").forEach((b) => (b.onclick = () => {
        const x = b.dataset.wesp, drin = z.sport.includes(x);
        if (z.draussen.length) { z.draussen = []; if (z.minVor !== undefined) z.min = z.minVor; }      // eine Sportart gewählt: nicht mehr «nur draussen», die Zeit von vorher gilt wieder
        if (drin && z.sport.length === 1) { fehler("Mindestens eine Sportart – für keinen Sport den Regler ganz nach links."); return; }
        z.sport = drin ? z.sport.filter((y) => y !== x) : SP.filter((y) => y === x || z.sport.includes(y)); z.geaendert = true; z.zurueck = false; fehler(""); zeig(li, z);
      }));
      const da = li.querySelector("[data-wedr]"); if (da) da.onclick = () => { const dz = li.querySelector("[data-wedrz]"); if (z.draussen.length) return; dz.hidden = !dz.hidden; da.setAttribute("aria-expanded", String(!dz.hidden)); };
      li.querySelectorAll("[data-wedrx]").forEach((b) => (b.onclick = () => {
        const x = b.dataset.wedrx, neu = z.draussen.includes(x) ? [] : [x], s0 = std(V66().wtNr(z.date));
        if (!z.draussen.length) { z.sportVor = z.sport.slice(); z.minVor = z.min; }          // beim Abwählen kommen Sportarten und Zeit von vorher zurück
        const zeit = z.minVor !== undefined ? z.minVor : s0 && !s0.draussen ? s0.min : null;
        if (neu.length) z.min = X77.dauerStart(x, zeit); else z.min = zeit;
        z.draussen = neu; z.sport = neu.length ? [] : z.sportVor && z.sportVor.length ? z.sportVor.slice() : SP.slice(); z.geaendert = true; z.zurueck = false; fehler(""); zeig(li, z);
      }));
      const lk = li.querySelector("[data-welock]"); if (lk) lk.onclick = () => { z.gesperrt = !z.gesperrt; zeig(li, z); };
      const st = li.querySelector("[data-westd]"); if (st) st.onclick = () => {
        const s0 = std(V66().wtNr(z.date)); z.zurueck = true; z.geaendert = false;
        z.min = s0 ? (V66().vfKein(s0) ? 0 : s0.min) : null; z.draussen = s0 && s0.draussen ? s0.draussen.slice() : []; z.sport = z.draussen.length ? [] : s0 && Array.isArray(s0.sport) && s0.sport.length ? SP.filter((x) => s0.sport.includes(x)) : SP.slice();
        const r2 = li.querySelector("[data-wer]"), m = maxI(z); if (r2) { r2.max = String(z.draussen.length ? maxR(z) : m + 1); r2.value = String(idx(z)); }
        zeig(li, z);
      };
    });
    const fehler = (t) => { const p = ov.querySelector("[data-wefehler]"); p.textContent = t || ""; p.hidden = !t; };
    if (S.ansicht === "sport") wunschZeichnen();
    const weiter = () => (opt.zurueck ? opt.zurueck() : V59().schliessen());
    // Wochenwechsel ‹ › und Reiter: nur ohne ungespeicherte Änderungen (das Blatt wird neu aufgebaut)
    const ungespeichert = () => zeilen.some((z) => z.geaendert || z.zurueck || z.gesperrt !== z.gesperrt0);
    ov.querySelectorAll("[data-wenav]").forEach((b) => (b.onclick = () => {
      if (ungespeichert()) { fehler("Erst speichern oder abbrechen, dann die Woche wechseln."); return; }
      N.wocheEinstellen(add(mo, 7 * +b.dataset.wenav), { zurueck: opt.zurueck, ansicht: S.ansicht });
    }));
    ov.querySelectorAll("[data-wetab]").forEach((b) => (b.onclick = () => {
      const std = b.dataset.wetab === "standard"; if (std === stdM) return;
      if (ungespeichert()) { fehler("Erst speichern oder abbrechen, dann wechseln."); return; }
      N.wocheEinstellen(std ? mo : N.startWoche(), { zurueck: opt.zurueck, standard: std, ansicht: S.ansicht });
    }));
    ov.querySelector("[data-wez]").onclick = weiter;
    ov.querySelector("[data-weok]").onclick = async (ev) => {
      const offen = zeilen.filter((z) => stdM || (!z.vorbei && !z.rennen));
      // im Modus «jede Woche so» gelten alle Zeilen der Woche als Standard (auch unveränderte), sonst nur die geänderten
      const L = S.modus === "standard" ? offen : offen.filter((z) => z.geaendert || z.zurueck);
      const alt = (id) => (verf && verf.eintrag ? verf.eintrag(id) : null), jetzt = new Date().toISOString();
      const eintr = V92().eintraege(L.map((z) => ({ date: z.date, min: z.min, sport: z.min === 0 ? [] : z.sport.length === 3 ? null : z.sport.slice(), draussen: z.draussen, zurueck: z.zurueck })), S.modus, alt, std);
      const vf = [], doppelt = new Set(), zeigen = !stdM && (S.ansicht === "sport" || L.some((z) => z.draussen.length));
      for (const x of eintr) { const e = V66().vfEintrag(x.ziel, x.wert, jetzt); if (doppelt.has(e.id)) continue; doppelt.add(e.id); vf.push(e); }
      const aktionen = stdM ? [] : offen.filter((z) => z.gesperrt !== z.gesperrt0).map((z) => ({ art: z.gesperrt ? "sperren" : "entsperren", date: z.date }));
      if (!vf.length && !aktionen.length) { weiter(); return; }
      ev.currentTarget.disabled = true;
      const knopf = ev.currentTarget, f = await M().planen(mo, { vf, aktionen, grund: "woche", zeigen });      // wochenwunsch-1.0, verfuegbarkeit-draussen-1.0: danach die Ergebnisliste mit «Verwerfen»
      if (f) { knopf.disabled = false; fehler(f); return; }
      V59().schliessen();
      if (zeigen) { const B = M().bericht ? M().bericht() : null; if (B && (B.leer || !B.zeilen.length) && V59().meldung) V59().meldung("Gespeichert – an der Woche ändert sich nichts"); }
      if (!imEnt()) M().frageWennNoetig(mo);
    };
  };

  /* ---------------- fehlt-zeit-1.0: die Frage ---------------- */
  /** Frage als Blatt: was fehlt, Vorschläge (durchgerechnet), «Nein, so lassen». D = V66UI.frageDaten(mo). */
  N.frage = function (mo, D) {
    if (!bereit() || !D) return;
    const W = V6(), F = D.fehlt;
    const was = F.einheiten.slice(0, 4).map((x) => `«${x.titel}»`).join(", ") + (F.einheiten.length > 4 ? ` und ${F.einheiten.length - 4} weitere` : "");
    const html = `<div class="blatt-titel">${W.icon("funken", 30)}<h2 id="v59-ov-h" tabindex="-1">Die Woche geht nicht auf</h2>
        <p class="sub">Es fehlen ${esc(V92().dauer(F.min))}${isNum(F.tl) ? ` (${F.tl} TL)` : ""}: ${esc(was)}. Darf an einem Tag mehr trainiert werden als die eingestellte Zeit?</p></div>
      <ul class="mp-wahl fz-wahl" data-fzwahl><li><p class="hint">Rechne die Vorschläge durch …</p></li></ul>
      <ul class="mp-wahl"><li><button type="button" class="mp-zeile" data-fznein><span class="mp-vt"><b>Nein, so lassen</b><small>Nichts ändert sich; der Bericht nennt, was fehlt. Die Frage kommt erst nach deiner nächsten Änderung wieder.</small></span></button></li></ul>
      <p class="hint">${esc(V92().VERSIONS.fehlt)}: Die Seite überzieht deine Zeit nie von selbst. «Ja» setzt die Zeit dieses Tages so, wie wenn du sie am Regler gestellt hättest (von Hand),
        und plant die Woche neu; ↶ im Bericht nimmt Woche und Zeit zurück. Jeder Vorschlag ist mit dem Planer durchgerechnet und nie grösser als das Fehlende.</p>
      <p class="warn-t" data-fzfehler hidden></p>`;
    const ov = V59().blatt("fz-blatt", html);
    const fehler = (t) => { const p = ov.querySelector("[data-fzfehler]"); p.textContent = t || ""; p.hidden = !t; };
    ov.querySelector("[data-fznein]").onclick = async () => { const f = await M().frageNein(mo, D.fp); if (f) { fehler(f); return; } V59().schliessen(); };
    setTimeout(() => {
      let L = [];
      try {
        const pr = M().probe(mo); L = V92().vorschlaege(D.kand, F.min, pr);
        // V9.99.146 frage-echt-1.0: jeder Vorschlag mit der ganzen Rechnung nachgeprüft – was danach noch fehlt, steht dabei; was nichts bringt, fällt weg
        if (M().probeEcht) L = L.map((v) => Object.assign(v, { rest: M().probeEcht(mo, V92().mehrVon(v)) })).filter((v) => v.rest == null || v.rest < F.min).sort((a, b) => (a.rest || 0) - (b.rest || 0));
        // V9.11 tagesregel-1.0: was ein Vorschlag sonst auslöst (3. Einheit an einem Tag, zusammengelegtes Schwimmen) – Vorschläge ohne so etwas zuerst
        if (pr.info) { const basis = pr.info({}); L.forEach((v) => { try { v.hinweise = V92().hinweise(pr.info(V92().mehrVon(v)), basis); } catch (e) { v.hinweise = []; } });
          L.sort((a, b) => (a.hinweise.length ? 1 : 0) - (b.hinweise.length ? 1 : 0)); }
      } catch (e) { console.error(e); L = []; }
      const box = ov.querySelector("[data-fzwahl]"); if (!box || !box.isConnected) return;
      box.innerHTML = L.length ? L.map((v, i) => `<li><button type="button" class="mp-zeile" data-fzja="${i}"><span class="mp-vt"><b>Ja: ${esc(V92().vorschlagText(v))}</b><small>${v.rest > 0 ? `${v.art === "tag" ? "Hilft" : "Auf zwei Tage verteilt"} – danach fehlen noch ${esc(window.ZEIT.min(v.rest))} statt ${esc(window.ZEIT.min(F.min))}.` : `${v.art === "tag" ? "Dieser Tag allein reicht" : "Auf zwei Tage verteilt"} – danach fehlt nichts mehr.`}${v.hinweise && v.hinweise.length ? ` <b>Achtung:</b> ${esc(v.hinweise.join("; "))}.` : ""}</small></span>${W.icon("weiter", 18)}</button></li>`).join("")
        : `<li><p class="hint">Kein Tag kann das allein oder zu zweit aufnehmen (Zeit, Sportart oder gesperrt). Stell die Zeiten in «Woche einstellen» ein.</p>
           <button type="button" class="btn" data-fzwoche>${W.icon("kalender", 16)} Woche einstellen</button></li>`;
      box.querySelectorAll("[data-fzja]").forEach((b) => (b.onclick = async () => {
        b.disabled = true;
        const f = await M().frageJa(mo, L[+b.dataset.fzja]);
        if (f) { b.disabled = false; fehler(f); return; }
        V59().schliessen();
      }));
      const wb = box.querySelector("[data-fzwoche]"); if (wb) wb.onclick = () => N.wocheEinstellen(mo, {});
    }, 30);
  };

  /* ---------------- umplanen-1.0: Bericht oben im Kalender ---------------- */
  /** HTML des Berichts (leer ohne Bericht oder im Bearbeiten-Modus). */
  N.berichtHTML = function () {
    if (!bereit() || imEnt()) return "";
    const B = M().bericht(); if (!B || B.entwurf) return "";
    // V9.75.0 anpassung-leise-1.0 (Silas 6.12.2026: «ich brauche keine Mitteilung, wenn etwas angepasst wird – ich vertraue dir»): die Karte erscheint nur noch, wenn Silas etwas
    // entscheiden oder wissen muss (es fehlt Zeit, ein Hinweis wie «Testumfeld: …») oder wenn er selbst «Anpassen» gedrückt hat (Vorschlag n von m)
    if (!B.fehlt && !(B.hinweise && B.hinweise.length) && !(B.wahl && B.wahl.von > 0)) return "";
    const W = V6(), lst = B.zeilen.slice(0, 3), mehr = B.zeilen.length - lst.length;
    const tl = isNum(B.vorher.tl) && isNum(B.nachher.tl) ? `${B.vorher.tl} → ${B.nachher.offen ? "mind. " : ""}${B.nachher.tl} TL` : "", hm = (m) => window.ZEIT.min(Math.round(m));
    const st = isNum(B.vorher.min) && isNum(B.nachher.min) ? `${hm(B.vorher.min)} → ${hm(B.nachher.min)}` : "";
    // V9.27 anpassen-grenzen-1.0: «Anpassen» nennt den Vorschlag (n von m); gibt es nur einen zulässigen Plan, sagt die Seite das statt «nichts verschoben»
    const wahl = B.wahl && B.wahl.von > 0 ? B.wahl : null;
    const titel = B.rueck ? "Zurückgenommen" : wahl ? `Vorschlag ${wahl.n} von ${wahl.von}` : B.leer ? "Nichts zu verschieben" : "Woche neu geplant";
    const text = B.rueck ? "" : wahl && wahl.einzig ? "Für diese Woche gibt es nur diesen einen zulässigen Plan – deine Zeiten, Sportarten und Sperren lassen keinen anderen zu." : B.leer ? "Es musste nichts verschoben werden – alle Einheiten passen zu deiner Verfügbarkeit." : "";
    const F = B.fehlt;
    let aus = false; try { aus = !!B.gestrichen && unterBereich(B.mo); } catch (e) { aus = false; }
    return `<div class="k4-bericht" role="status" data-k4ber>
      <div class="k4-b-kopf"><b>${esc(titel)}</b><small>KW ${W.isoWoche(B.mo)}${tl ? " · " + esc(tl) : ""}${st ? " · " + esc(st) : ""}</small>
        <button type="button" class="btn rp-ib k4-b-x" data-k4bx aria-label="Bericht wegwischen">${W.icon("schliessen", 16)}</button></div>
      ${text ? `<p class="k4-b-t">${esc(text)}</p>` : ""}${lst.length ? `<ul class="k4-b-l">${lst.map((x) => `<li>${esc(x)}</li>`).join("")}${mehr > 0 ? `<li class="hint">… und ${mehr} weitere</li>` : ""}</ul>` : ""}
      ${F ? `<p class="k4-b-f">Fehlt: ${esc(V92().dauer(F.min))}${isNum(F.tl) ? ` (${F.tl} TL)` : ""} – ${esc(F.einheiten.map((x) => x.titel).join(", "))}</p>` : ""}
      ${B.hinweise && B.hinweise.length ? `<p class="hint k4-b-h">${esc(B.hinweise[0])}</p>` : ""}
      <div class="k4-b-k">${B.undo ? `<button type="button" class="btn klein" data-k4bundo>${W.icon("rueckgaengig", 14)} Rückgängig</button>` : ""}
        ${F ? `<button type="button" class="btn klein" data-k4bfrage>${W.icon("funken", 14)} Mehr Zeit erlauben …</button>` : ""}
        ${aus ? `<button type="button" class="btn klein" data-k4baus>Ausgleichen</button>` : ""}
        <button type="button" class="btn klein" data-k4bdet>Details</button></div></div>`;
  };
  /** Liegt die geplante Wochenlast unter dem Bereich (TL ≈ des Vorschlags − 7,5 %, wie zyklus-1.0)? */
  function unterBereich(mo) {
    const K = P().kontextFuer(mo); if (!K) return false;
    const BZ = V66().bezug(window.TR ? window.TR().zonen(C.D.zonen).skalen : null, K.css ? K.css.s : null);
    const tl = (tage) => tage.reduce((s, t) => s + t.einheiten.reduce((x, e) => { const v = V66().schaetzung(e, BZ).tl; return x + (isNum(v) ? v : 0); }, 0), 0);
    const plan = tl((K.wPlan || K.w).tage), vor = tl(((K.w0roh && K.w0roh.tage) || (K.w0 && K.w0.tage) || []));
    return vor > 0 && plan < vor * 0.925;
  }
  /** Knöpfe des Berichts binden (box = Element, das N.berichtHTML() enthält). */
  N.berichtBinden = function (box) {
    if (!box) return;
    const B = M().bericht(); if (!B) return;
    const q = (s) => box.querySelector(s), meld = (t) => { const p = q(".k4-b-t") || q(".k4-b-k"); if (p && t) p.insertAdjacentHTML("beforebegin", `<p class="warn-t">${esc(t)}</p>`); };
    const x = q("[data-k4bx]"); if (x) x.onclick = () => M().berichtWeg();
    const u = q("[data-k4bundo]"); if (u) u.onclick = async () => { u.disabled = true; const f = await M().rueckgaengig(); if (f) { u.disabled = false; meld(f); } };
    const fr = q("[data-k4bfrage]"); if (fr) fr.onclick = () => { const D = M().frageDaten(B.mo, { immer: true }); if (D) N.frage(B.mo, D); else meld("Für diese Woche gibt es nichts zu fragen."); };
    const a = q("[data-k4baus]"); if (a) a.onclick = async () => { a.disabled = true; const f = await M().ausgleichen(B.mo); if (f) { a.disabled = false; meld(f); } else M().frageWennNoetig(B.mo); };
    const d = q("[data-k4bdet]"); if (d) d.onclick = () => N.berichtDetails();
  };
  /** Details als Blatt: alle Änderungen, Meldungen des Planers, was fehlt. */
  N.berichtDetails = function () {
    if (!bereit()) return;
    const B = M().bericht(); if (!B) return;
    const W = V6(), F = B.fehlt;
    V59().blatt("k4-ber", `<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">${B.wahl && B.wahl.von > 0 ? `Vorschlag ${B.wahl.n} von ${B.wahl.von}` : "Woche neu geplant"}</h2><p class="sub">KW ${W.isoWoche(B.mo)} · Wochenlast ${isNum(B.vorher.tl) ? B.vorher.tl : "–"} → ${isNum(B.nachher.tl) ? B.nachher.tl : "–"} TL${B.nachher.offen ? " (mind.)" : ""}</p></div>
      <h3 class="abschnitt">Was sich geändert hat</h3>${B.zeilen.length ? `<ul class="mo-ablauf">${B.zeilen.map((z) => `<li>${esc(z)}</li>`).join("")}</ul>` : `<p>${B.wahl && B.wahl.einzig ? "Für diese Woche gibt es nur diesen einen zulässigen Plan." : "Es musste nichts verschoben werden – alle Einheiten passen zu deiner Verfügbarkeit."}</p>`}
      ${F ? `<h3 class="abschnitt">Fehlt</h3><ul class="mo-ablauf">${F.einheiten.map((x) => `<li>${esc(x.titel)} · ${esc(V92().dauer(x.dauer))}${isNum(x.tl) ? ` · ${x.tl} TL` : ""}</li>`).join("")}</ul>` : ""}
      ${B.meldungen.length ? `<h3 class="abschnitt">So verteilt der Planer die Woche</h3><ul class="mo-ablauf">${B.meldungen.map((z) => `<li>${esc(z)}</li>`).join("")}</ul>` : ""}
      <p class="hint">${esc(V66().VERSIONS.umplanen)}, ${esc(V66().VERSIONS.grenzen)}: Die ganze Woche wird aus Vorschlag, deinen Zeiten und Sportarten und allem Festen neu gerechnet. Gesperrte Tage, deine eigenen
        Einheiten und vergangene Tage bleiben; Gestrichenes bleibt gestrichen. Die Zeit eines Tages überschreitet die Seite nie von selbst.</p>
      <div class="blatt-fuss"><span></span><button type="button" class="btn primary" data-x>OK</button></div>`);
  };
})();
