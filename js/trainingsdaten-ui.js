/* V9.99.8 trainingsdaten-1.0 Oberfläche zu js/trainingsdaten.js: Blatt «Trainingsdaten» (Vorlage enduco, eigene Worte) – Kurve je Tag (1 Monat) oder je Woche (3 Monate bis 1 Jahr),
   Zeitraum und Pfeile zum Verschieben, Kennzahlen Distanz / Zeit / Höhenmeter / Last mit Durchschnitt je Woche (antippen wählt, was die Kurve zeigt), Punkt antippen oder ziehen zeigt die
   Einheiten dazu. Geöffnet aus der Analyse-Karte «Trainingsumfang». Eigenes SVG, damit es auch ohne Chart.js funktioniert. Nur Darstellung: nichts davon ändert den Plan oder die Daten.
   V9.99.10 (Vergleich mit den enduco-Bildern): statt gestapelter Balken eine weiche Kurve mit Fläche, Punkten und senkrechtem Fadenkreuz; Kennzahlen über der Kurve, schlicht, die
   gewählte getönt; kein Symbol und keine Einleitung oben; unten die Sportart (Auswahlblatt) beziehungsweise «Auswahl zurücksetzen».
   Farben nur über Variablen (css/v6.css, V9.99.8). */
(function () {
  "use strict";
  const U = (window.TDUI = window.TDUI || {});
  const UI = () => window.V5UI, TD = () => window.TD, V6 = () => window.V6, V59 = () => window.V59;
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let C = null;
  const bereit = () => { C = UI() && UI().C; return !!(C && C.D && TD() && V6() && V59() && window.ZEIT); };
  const heute = () => C.iso(C.today);
  const FTXT = { "": "Alle Sportarten", rad: "Radfahren", lauf: "Laufen", schwimm: "Schwimmen" };
  const SPW = { schwimm: "Schwimmen", rad: "Rad", lauf: "Laufen", andere: "Andere" };
  /** Zahl mit Komma als Dezimalzeichen und ’ als Tausendertrennung (wie überall auf der Seite, unabhängig vom Gerät); n = höchstens so viele Nachkommastellen. */
  const zahl = (x, n) => {
    if (!isNum(x)) return "–";
    const f = Math.pow(10, n || 0), r = Math.round(Math.abs(x) * f) / f, [g, d] = String(r.toFixed(n || 0)).split(".");
    return `${x < 0 && r ? "−" : ""}${g.replace(/\B(?=(\d{3})+(?!\d))/g, "’")}${d && +d ? "," + d.replace(/0+$/, "") : ""}`;
  };
  /** Wert in der Anzeigeform der Kennzahl. Zeit wie bei enduco «01:40 h» (V9.99.99 zeitformat-3.0: ZEIT.hhmm; die Einheitenliste darunter bleibt in der Standard-Schreibweise «1h 40m»). */
  const fmt = (m, v) => (m === "s" ? window.ZEIT.hhmm(v) : m === "km" ? `${zahl(v, v >= 100 ? 0 : 1)} km` : m === "hm" ? `${zahl(v)} m` : `${zahl(v)} TL`);
  /** Grosse Anzeige der Kennzahl: [Zahl, Einheit] (Zeit als «01:40» mit der Einheit h, wie bei enduco). */
  const gross = (m, v) => (m === "s" ? (isNum(v) ? [window.ZEIT.hhmm(v).replace(/ h$/, ""), "h"] : ["–", ""]) : m === "km" ? [zahl(v, v >= 100 ? 0 : 1), "km"] : m === "hm" ? [zahl(v), "m"] : [zahl(v), "TL"]);
  const achsFmt = (m, v) => (m === "s" ? `${zahl(v / 3600, 1)} h` : zahl(v));
  const dKurz = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString("de-CH", { day: "numeric", month: "short", timeZone: "UTC" });
  const dLang = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString("de-CH", { weekday: "short", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const kurz = (iso) => `${+iso.slice(8, 10)}.${+iso.slice(5, 7)}.`;
  const ZR = (k) => TD().ZEITRAEUME.find((z) => z[0] === k) || TD().ZEITRAEUME[1];
  const SPFARBE = { schwimm: "--sp-schwimm", rad: "--sp-rad", lauf: "--sp-lauf", andere: "--sp-andere" };

  U.format = { fmt, gross, zahl };   // für den Test (Zahl- und Zeitformat der Kennzahlen)

  /** Blatt «Trainingsdaten». o = { sport, zrKey, metrik, versatz, zurueck, detail } – zurueck: Funktion für ‹; detail: Funktion für «Alle Wochen und Jahre» (sonst fehlt der Knopf). */
  U.blatt = function (o) {
    if (!bereit()) return;
    o = o || {};
    const S = { zr: ZR(o.zrKey || "3M")[0], versatz: Math.max(0, o.versatz | 0), m: ["s", "km", "hm", "tl"].includes(o.metrik) ? o.metrik : "s", sp: FTXT[o.sport || ""] != null ? o.sport || "" : "", sel: null };
    const W = V6();
    const html = `<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">Trainingsdaten</h2></div>
      <div class="td-wrap" id="td-wrap"></div>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${W.icon("zurueck", 22)}</button><span class="td-fuss-slot" data-td-slot></span></div>`;
    const ov = V59().blatt("trainingsdaten", html);
    if (typeof o.zurueck === "function") { const z = ov.querySelector(".btn-zurueck"); if (z) z.onclick = () => o.zurueck(); }
    const wrap = ov.querySelector("#td-wrap"), slot = ov.querySelector("[data-td-slot]");
    let F = null, B = [], T = null, drag = false;

    const fensterText = () => {
      const bis = F.bis < heute() ? F.bis : heute();
      const j = (iso) => iso.slice(0, 4);
      return `${dKurz(F.von)}${j(F.von) !== j(bis) ? " " + j(F.von) : ""} – ${dKurz(bis)} ${j(bis)}`;
    };
    /** Mittlere Zeile der Datumsleiste: der gewählte Tag beziehungsweise die gewählte Woche, sonst der Zeitraum (wie bei enduco «Do., 3 Dez. 2026»). */
    const zeitText = () => {
      if (S.sel == null || !B[S.sel]) return fensterText();
      const b = B[S.sel];
      return F.art === "tag" ? dLang(b.von) : `Woche ${dKurz(b.von)} – ${dKurz(b.bis)}`;
    };
    /** V9.99.62 trainingsdaten-enduco-1.0: der dunkle Kopfstreifen reicht bis unter die Datumsleiste (Höhe am Blatt als --sv-kopfh, wie beim Training Status). */
    function kopfStreifen() {
      const box = ov.querySelector(".te-box"), nav = ov.querySelector(".td-nav");
      if (!box || !nav) return;
      const b = box.getBoundingClientRect(), n = nav.getBoundingClientRect();
      if (b.height > 0) box.style.setProperty("--sv-kopfh", `${Math.round(n.bottom - b.top + box.scrollTop + 10)}px`);
    }
    /** Unten rechts: «Auswahl zurücksetzen» solange etwas gewählt ist, sonst die Sportart (Auswahlblatt wie beim Training Status). */
    function fussSetzen() {
      const SU = window.SVUI;
      slot.innerHTML = S.sel != null ? `<button type="button" class="btn primary td-pille" data-td="reset">Auswahl zurücksetzen</button>`
        : SU && SU.sportKnopf ? `<button type="button" class="btn primary td-pille" data-td="sport" aria-label="Sportart wählen: ${esc(FTXT[S.sp])}">${SU.sportKnopf(S.sp)}</button>` : "";
      const r = slot.querySelector('[data-td="reset"]'); if (r) r.onclick = () => auswahl(null);
      const sp = slot.querySelector('[data-td="sport"]');
      if (sp) sp.onclick = () => SU.sportWahl({ aktuell: S.sp, zurueck: (k) => U.blatt({ sport: k, zrKey: S.zr, metrik: S.m, versatz: S.versatz, zurueck: o.zurueck, detail: o.detail }) });
    }
    function auswahlHTML() {
      if (S.sel == null) return `<p class="td-hinweis">Tippe auf die Kurve oder zieh darüber, dann siehst du die Einheiten des Tages beziehungsweise der Woche.</p>`;
      const b = B[S.sel], tag = F.art === "tag", E = TD().einheiten(C.D.activities, b.von, b.bis, S.sp);
      const titel = tag ? dLang(b.von) : `Woche ${dKurz(b.von)} – ${dKurz(b.bis)}`;
      const zeilen = E.map((a) => {
        const sp = SPFARBE[["schwimm", "rad", "lauf"].includes(a.sport) ? a.sport : "andere"], s = isNum(a.mv) ? a.mv : a.dur;
        const teile = [tag ? "" : kurz(a.date), a.start || "", isNum(s) ? window.ZEIT.hms(s) : "", isNum(a.km) && a.km > 0 ? fmt("km", a.km) : "", isNum(a.hm) && a.hm >= 10 ? fmt("hm", a.hm) : "", isNum(a.tss) && a.tss > 0 ? `${Math.round(a.tss)} TL` : ""].filter(Boolean);
        return `<li><button type="button" class="td-a" data-ex="${esc(a.id)}" aria-label="${esc(a.name || SPW.andere)} analysieren"><span class="td-an"><span class="td-ai" style="color:var(${sp})">${W.sportIcon(a.sport, 16)}</span><b>${esc(a.name || SPW[a.sport] || "Training")}</b></span>
          <span class="td-ad">${esc(teile.join(" · "))}</span></button></li>`;
      }).join("");
      return `<div class="td-auswahl"><h3 class="abschnitt">${esc(titel)}</h3>
        ${E.length ? `<ul class="td-liste">${zeilen}</ul>` : `<p class="td-leer-text">${S.sp ? `Keine Einheit in dieser Sportart ${tag ? "an diesem Tag" : "in dieser Woche"}.` : `Keine Einheit ${tag ? "an diesem Tag" : "in dieser Woche"}.`}</p>`}</div>`;
    }
    function kennzahlenHTML() {
      const tage = TD().tage(F, heute(), TD().erstes(C.D.activities, S.sp));
      return TD().METRIKEN.map(([m, name]) => {
        const sel = S.sel != null, v = sel ? B[S.sel].summe[m] : T[m], pw = TD().proWoche(T[m], tage), g = gross(m, v);
        return `<li><button type="button" class="td-kz${g[0].length > 10 ? " td-lang" : ""}" data-td-m="${m}" aria-pressed="${m === S.m}"><b class="td-kn">${esc(name)}</b>
          <small class="td-pw">${pw != null ? `Ø ${esc(fmt(m, pw))} je Woche` : ""}</small><span class="td-kw"><b>${esc(g[0])}</b>${g[1] ? `<i>${esc(g[1])}</i>` : ""}</span></button></li>`;
      }).join("");
    }
    function markeSetzen() {
      const m = wrap.querySelector(".td-mark"); if (!m) return;
      wrap.querySelectorAll(".td-pkt").forEach((p, i) => p.classList.toggle("td-sel", i === S.sel));
      m.hidden = S.sel == null;
      if (S.sel != null) m.style.left = `${(TD().mitte(S.sel, B.length) * 100).toFixed(3)}%`;
    }
    function auswahl(i) {
      S.sel = i;
      wrap.querySelector(".td-kz-liste").innerHTML = kennzahlenHTML();
      wrap.querySelector(".td-auswahl-box").innerHTML = auswahlHTML();
      const zt = wrap.querySelector(".td-zt"); if (zt) zt.textContent = zeitText();
      bindKz(); fussSetzen(); markeSetzen();
    }
    function bindKz() {
      wrap.querySelectorAll("[data-td-m]").forEach((b) => (b.onclick = () => { S.m = b.dataset.tdM; zeichnen(S.sel); }));
    }
    function zeichnen(behalten) {
      const z = ZR(S.zr), acts = C.D.activities, erstes = TD().erstes(acts, S.sp);
      F = TD().fenster(heute(), S.zr, S.versatz); B = TD().balken(acts, F, S.sp); T = TD().summe(B);
      S.sel = isNum(behalten) && behalten >= 0 && behalten < B.length ? behalten : null;
      const n = B.length, sk = TD().skala(B, S.m), ax = TD().achse(n, 6);
      const xy = B.map((b, i) => [TD().mitte(i, n) * 100, 100 - (TD().wert(b, S.m) / sk.max) * 100]);
      const linie = TD().glatt(xy), flaeche = n ? `${linie} L${xy[n - 1][0].toFixed(2)},100 L${xy[0][0].toFixed(2)},100 Z` : "";
      const punkte = B.map((b, i) => `<i class="td-pkt" style="left:${xy[i][0].toFixed(3)}%;bottom:${(100 - xy[i][1]).toFixed(3)}%"></i>`).join("");
      const ylab = sk.schritte.map((v) => `<span class="td-yl" style="bottom:${((v / sk.max) * 100).toFixed(2)}%">${esc(achsFmt(S.m, v))}</span>`).join("");
      const gitter = sk.schritte.map((v) => `<i class="td-g" style="bottom:${((v / sk.max) * 100).toFixed(2)}%"></i>`).join("") + ax.map((i) => `<i class="td-gv" style="left:${xy[i][0].toFixed(3)}%"></i>`).join("");
      const achse = ax.map((i) => `<span style="left:${xy[i][0].toFixed(3)}%">${esc(kurz(B[i].von))}</span>`).join("");
      const kein = T.n === 0;
      wrap.innerHTML = `<div class="seg td-zr" role="group" aria-label="Zeitraum">${TD().ZEITRAEUME.map(([k]) => `<button type="button" data-td-zr="${k}" aria-pressed="${k === S.zr}">${k}</button>`).join("")}</div>
        <div class="td-nav"><button type="button" class="td-pfeil" data-td-nav="1" aria-label="Früherer Zeitraum"${TD().fruehere(F, erstes) ? "" : " disabled"}>${W.icon("zurueck", 18)}</button>
          <span class="td-zeit" aria-live="polite"><span class="td-zt">${esc(zeitText())}</span><small>${esc(z[2])}${F.art === "tag" ? " · je Tag" : " · je Woche"}${S.sp ? " · " + esc(FTXT[S.sp]) : ""}</small></span>
          <button type="button" class="td-pfeil td-pfeil-vor" data-td-nav="-1" aria-label="Späterer Zeitraum"${S.versatz > 0 ? "" : " disabled"}>${W.icon("zurueck", 18)}</button></div>
        <ul class="td-kz-liste">${kennzahlenHTML()}</ul>
        <div class="td-plot${n > 31 ? " td-dicht" : ""}" tabindex="0" role="img" aria-label="${esc(TD().METRIKEN.find((x) => x[0] === S.m)[1])} der letzten ${esc(z[2])}${S.versatz ? " (früherer Zeitraum)" : ""}: ${esc(fmt(S.m, T[S.m]))}; ziehen oder Pfeiltasten wählt einen Punkt">
          <div class="td-gitter">${gitter}</div><svg class="td-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="td-flaeche" d="${flaeche}"/><path class="td-linie" d="${linie}"/></svg>
          <div class="td-punkte" aria-hidden="true">${punkte}</div>${ylab}<i class="td-mark" hidden></i>
          ${kein ? `<p class="td-leer">Keine Einheiten in diesem Zeitraum.</p>` : ""}</div>
        <div class="td-ax" aria-hidden="true">${achse}</div>
        <div class="td-auswahl-box" aria-live="polite">${auswahlHTML()}</div>
        ${typeof o.detail === "function" ? `<button type="button" class="btn td-detail" data-td="detail">Alle Wochen und Jahre ansehen</button>` : ""}
        <p class="td-fuss">Zeit ohne Pausen, Last als TL je Einheit. Der Durchschnitt zählt die Tage bis heute und ab deiner ersten Einheit der Sportart (${esc(TD().VERSION)}).</p>`;
      wrap.querySelectorAll("[data-td-zr]").forEach((b) => (b.onclick = () => { S.zr = b.dataset.tdZr; S.versatz = 0; zeichnen(); }));
      wrap.querySelectorAll("[data-td-nav]").forEach((b) => (b.onclick = () => { if (b.disabled) return; S.versatz = Math.max(0, S.versatz + (+b.dataset.tdNav)); zeichnen(); }));
      const d = wrap.querySelector('[data-td="detail"]'); if (d) d.onclick = () => { V59().schliessen(); o.detail(); };
      const plot = wrap.querySelector(".td-plot");
      const setze = (x) => { const r = plot.getBoundingClientRect(); if (r.width > 0) { const i = TD().naechster(n, (x - r.left) / r.width); if (i != null && i !== S.sel) auswahl(i); } };
      plot.addEventListener("pointerdown", (e) => { drag = true; try { plot.setPointerCapture(e.pointerId); } catch (err) { /* ohne Capture geht es auch */ } setze(e.clientX); });
      plot.addEventListener("pointermove", (e) => { if (drag) setze(e.clientX); });
      ["pointerup", "pointercancel"].forEach((ev) => plot.addEventListener(ev, () => { drag = false; }));
      plot.addEventListener("keydown", (e) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && !(e.key === "Escape" && S.sel != null)) return;   // Esc ohne Auswahl schliesst wie überall das Blatt
        e.preventDefault();
        if (e.key === "Escape") { e.stopPropagation(); auswahl(null); return; }
        const von = S.sel != null ? S.sel : e.key === "ArrowLeft" ? n : -1, j = Math.max(0, Math.min(n - 1, von + (e.key === "ArrowLeft" ? -1 : 1)));
        auswahl(j);
      });
      bindKz(); fussSetzen(); markeSetzen(); kopfStreifen();
    }
    zeichnen();
  };
})();
