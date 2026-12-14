/* V9.99.31 intensitaet-blatt-1.0 – Blatt «Intensitätsverteilung» (Silas 11.12.2026: «du kannst bauen», Entscheidung 19 aus `claude/entscheidungen-enduco-10-12-analyse.md`; Aufbau nach den enduco-Blättern,
   eigene Worte). Geöffnet aus der Analyse-Karte «Intensitätsverteilung». Oben der Zeitraum (4 W / 12 W / 26 W / 1 J), darunter Zonenbalken und die drei Kennzahlzeilen locker / mittel / hart
   (antippen hebt die Zone in den Säulen hervor), darunter gestapelte Säulen je Woche (antippen oder ziehen wählt eine Woche), danach die Zeile «Einordnung und Grundlage ›» (alle Erklärtexte dahinter)
   und «Alle Details ansehen» (die bisherige Ansicht mit Garmin-Zonen und Diagramm bleibt). Unten rechts die Sportart (Auswahlblatt wie bei Training Status und Trainingsdaten).
   Rechnung: js/intensitaet.js (dieselben Zahlen wie die Karte). Eigenes HTML, kein Chart.js. Nur Darstellung: nichts davon ändert den Plan oder die Daten. */
(function () {
  "use strict";
  const U = (window.INUI = window.INUI || {});
  const UI = () => window.V5UI, IN = () => window.IN, AB = () => window.AB, V6 = () => window.V6, V59 = () => window.V59, FK = () => window.FK;
  const isNum = (x) => typeof x === "number" && isFinite(x);
  let C = null;
  const bereit = () => { C = UI() && UI().C; return !!(C && C.D && IN() && AB() && FK() && V6() && V59() && window.ZEIT && window.SVUI); };
  const heute = () => C.iso(C.today);
  const FTXT = { "": "Rad und Laufen", rad: "Radfahren", lauf: "Laufen", schwimm: "Schwimmen" };
  const NAMEN = ["locker", "mittel", "hart"], FARBEN = ["--zc-z2", "--zc-z3", "--zc-z5"];
  const kurz = (iso) => `${+iso.slice(8, 10)}.${+iso.slice(5, 7)}.`;
  const dCH = (iso) => `${+iso.slice(8, 10)}.${+iso.slice(5, 7)}.${iso.slice(0, 4)}`;
  const std = (s) => window.ZEIT.hms(s);

  /** Einordnung für die Sportart im Zeitraum (FK.zoneVerdict) mit Wettkampfnähe, Erholungsstand, Häufigkeit und Belastung als Zusammenhang. */
  function urteil(E, sport, n) {
    const FKm = FK(), D = C.D, bis = E.bis, name = FTXT[sport || ""];
    let nx = null; try { nx = (C.races ? C.races() : []).filter((r) => r.date >= bis).sort((x, y) => x.date.localeCompare(y.date))[0] || null; } catch (e) { nx = null; }
    let bereitschaft = null; try { if (UI().befinden) bereitschaft = FKm.readiness(D.days, D.activities, UI().befinden(), bis).status; } catch (e) { bereitschaft = null; }
    const sp = IN().sporten(sport), acts = (D.activities || []).filter((a) => sp.includes(a.sport) && a.date >= E.von && a.date <= bis);
    const S = IN().verdictSumme(E.je, sport);
    return FKm.zoneVerdict(S, { wettkampf: nx ? { name: nx.short, tage: Math.round((Date.parse(nx.date + "T12:00:00Z") - Date.parse(bis + "T12:00:00Z")) / 86400000) } : null, bereitschaft,
      einheitenProWoche: acts.length / n, stundenProWoche: acts.reduce((s, a) => s + (C.hrsOf ? C.hrsOf(a) : 0), 0) / n, sportName: name });
  }

  /** Blatt «Intensitätsverteilung». o = { sport, zrKey, zurueck, detail } – zurueck: Funktion für ‹; detail(sport, wochen): öffnet die bisherige Ansicht (sonst fehlt der Knopf). */
  U.blatt = function (o) {
    if (!bereit()) return;
    o = o || {};
    const W = V6(), S = { zr: IN().zeitraum(o.zrKey || "4 W")[0], sp: FTXT[o.sport || ""] != null ? o.sport || "" : "", sel: null, zone: null };
    const html = `<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">Intensitätsverteilung</h2></div>
      <div class="td-wrap ab-wrap" id="in-wrap"></div>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${W.icon("zurueck", 22)}</button><span class="td-fuss-slot" data-in-slot></span></div>`;
    const ov = V59().blatt("intensitaet", html);
    if (typeof o.zurueck === "function") { const z = ov.querySelector(".btn-zurueck"); if (z) z.onclick = () => o.zurueck(); }
    const wrap = ov.querySelector("#in-wrap"), slot = ov.querySelector("[data-in-slot]");
    const wieder = (extra) => U.blatt(Object.assign({ sport: S.sp, zrKey: S.zr, zurueck: o.zurueck, detail: o.detail }, extra || {}));
    let E = null, drag = false;

    function fussSetzen() {
      const SU = window.SVUI;
      slot.innerHTML = S.sel != null ? `<button type="button" class="btn primary td-pille" data-in="reset">Auswahl zurücksetzen</button>`
        : `<button type="button" class="btn primary td-pille" data-in="sport" aria-label="Sportart wählen: ${AB().esc(FTXT[S.sp])}">${SU.sportKnopf(S.sp)}</button>`;
      const r = slot.querySelector('[data-in="reset"]'); if (r) r.onclick = () => auswahl(null);
      const s = slot.querySelector('[data-in="sport"]');
      if (s) s.onclick = () => SU.sportWahl({ aktuell: S.sp, zurueck: (k) => wieder({ sport: k }) });
    }
    /** Zeilen locker / mittel / hart: Anteil gross, Pulszeit klein. */
    function kennzahlen() {
      const w = S.sel != null ? E.abschnitte[S.sel] : E, p = S.sel != null ? IN().prozent(w.z) : E.pct;
      return AB().kz(NAMEN.map((name, j) => ({ name, sub: p ? window.ZEIT.hmm(w.z[j]) : "", gross: p ? String(p[j]) : "–", einheit: p ? "%" : "", aktiv: S.zone === j, farbe: FARBEN[j], attr: `data-in-z="${j}"` })));
    }
    function auswahl(i) {
      S.sel = i;
      wrap.querySelector("[data-in-kz]").innerHTML = kennzahlen();
      wrap.querySelector("[data-in-zeit]").innerHTML = zeitHTML();
      wrap.querySelectorAll(".ab-col").forEach((c, j) => c.classList.toggle("ab-sel", j === S.sel));
      bindKz(); fussSetzen();
    }
    function bindKz() { wrap.querySelectorAll("[data-in-z]").forEach((b) => (b.onclick = () => { S.zone = S.zone === +b.dataset.inZ ? null : +b.dataset.inZ; zeichnen(S.sel); })); }
    function zeitHTML() {
      const a = S.sel != null ? E.abschnitte[S.sel] : null, z = IN().zeitraum(S.zr);
      return `<span class="td-zeit" aria-live="polite">${AB().esc(a ? `Woche ${kurz(a.von)} – ${kurz(a.bis)}` : AB().zeitraumText(E.von, E.bis))}<small>${AB().esc(a ? FTXT[S.sp] : `${z[2]} · ${FTXT[S.sp]}`)}</small></span>`;
    }
    function info() {
      const V = urteil(E, S.sp, IN().zeitraum(S.zr)[1]), bis = E.bis, esc = AB().esc;
      const grenzen = E.je.map((e) => { const g = FK().pulsGrenzen(C.D.zonen || [], e.sport, bis), nm = FTXT[e.sport];
        return g ? `${nm}: ab ${dCH(g.ab)} gilt «${g.profil}» – locker bis ${g.lt1} bpm (LT1), mittel bis ${g.lt2} bpm (LT2), darüber hart${g.freigabe ? `, freigegeben am ${dCH(g.freigabe)}` : ""}.` : `${nm}: kein Zonenprofil mit Pulsschwellen hinterlegt.`; });
      const zahlen = [E.basis === "profil" ? `${std(E.s)} Pulszeit mit gültigen Schwellen in ${E.n} ${E.n === 1 ? "Einheit" : "Einheiten"}.` : E.basis === "garmin" ? `${std(E.s)} Pulszeit nur mit Garmin-Pulszonen der Uhr (nicht an deinen Schwellen gemessen) in ${E.n} ${E.n === 1 ? "Einheit" : "Einheiten"}.` : "",
        E.garminNur > 0 ? `Dazu ${std(E.garminNur)} nur mit Garmin-Pulszonen; diese Zeit zählt hier nicht mit.` : "", E.ohne ? `${E.ohne} ${E.ohne === 1 ? "Einheit" : "Einheiten"} ohne Pulsdaten.` : ""].filter(Boolean);
      const summe = E.pct ? E.pct.reduce((s, v) => s + v, 0) : 100;
      const inhalt = `<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">Einordnung</h2></div>
        <div class="td-wrap ab-wrap ab-info">
          <h3 class="abschnitt">Was die Zahlen sagen</h3><p class="ab-text">${esc(V.text)}</p>${V.status === "unsicher" || !E.pct ? "" : `<p class="ab-text">${esc(V.hypothese)}</p>`}
          <h3 class="abschnitt">Worauf sie beruhen</h3>${grenzen.map((t) => `<p class="ab-text">${esc(t)}</p>`).join("")}${zahlen.map((t) => `<p class="ab-text">${esc(t)}</p>`).join("")}
          <p class="ab-text">Ältere Einheiten haben nur die Garmin-Pulszonen, die damals auf der Uhr eingestellt waren (Z1–2, Z3, Z4–5). Sie zählen nur, wenn im Zeitraum keine Einheit mit gültigen Schwellen vorkommt. Grenzen gelten je Datum und Sportart der Einheit; bei «Rad und Laufen» wird die Zeit addiert.${summe !== 100 ? ` Anteile einzeln gerundet (Summe ${summe} %).` : ""} Regel ${esc(FK().VERSIONS.zonen)}.</p>
          <p class="ab-text">Blatt: ${esc(IN().VERSION)}.</p>
        </div>
        <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${W.icon("zurueck", 22)}</button></div>`;
      const o2 = V59().blatt("intensitaet-info", inhalt), z = o2.querySelector(".btn-zurueck");
      if (z) z.onclick = () => wieder();
    }
    function zeichnen(behalten) {
      const Z = IN().zeitraum(S.zr), n = Z[1];
      E = IN().berechne(FK(), C.D.activities, C.D.zonen || [], S.sp, heute(), n);
      S.sel = isNum(behalten) && behalten >= 0 && behalten < E.abschnitte.length ? behalten : null;
      const esc = AB().esc;
      let koerper;
      if (!E.pct) {
        koerper = `<p class="td-hinweis">${S.sp === "schwimm" ? "Für Schwimmen sind keine Pulsschwellen hinterlegt; der Puls im Wasser ist zudem oft ungenau." : "In diesem Zeitraum gibt es keine Einheit mit Pulszonen."}${E.ohne ? ` ${E.ohne} ${E.ohne === 1 ? "Einheit" : "Einheiten"} ohne Pulsdaten.` : ""}</p>`;
      } else {
        const sk = AB().skala(IN().maxStunden(E.abschnitte)), m = E.abschnitte.length, schritt = Math.max(1, Math.ceil(m / 5)), achse = [];
        for (let i = 0; i < m; i += schritt) achse.push(i);
        const chips = [E.basis === "garmin" ? AB().chip("nur Garmin-Zonen", "warn") : E.garminNur > 0 ? AB().chip("ohne ältere Einheiten ohne Schwellen", "muted") : ""].filter(Boolean).join("");
        koerper = `${AB().zonenbalken(NAMEN.map((name, j) => ({ name, pct: E.pct[j], farbe: FARBEN[j] })), `Anteile: ${NAMEN.map((name, j) => `${name} ${E.pct[j]} %`).join(", ")}`)}
          ${chips ? `<p class="ab-chiprow">${chips}</p>` : ""}
          <div data-in-kz>${kennzahlen()}</div>
          ${AB().saeulen({ spalten: E.abschnitte.map((a) => ({ teile: a.z.map((v) => v / 3600) })), farben: FARBEN, max: sk.max, schritte: sk.schritte, achse, achseText: (i) => kurz(E.abschnitte[i].von), sel: S.sel, fokus: S.zone,
            fmt: (v) => `${AB().zahl(v, 1)} h`, aria: `Pulszeit je Woche in Stunden, ${NAMEN.join(", ")}; ziehen oder Pfeiltasten wählt eine Woche` })}
          ${AB().zeilen([{ titel: "Einordnung und Grundlage", sub: "Was die Zahlen heissen und worauf sie beruhen", attr: 'data-in="info"' }], W.icon("zurueck", 16))}`;
      }
      wrap.innerHTML = `${AB().seg(IN().ZEITRAEUME.map((z) => [z[0], z[0]]), S.zr, { attr: "data-in-zr", label: "Zeitraum" })}
        <div class="ab-zeitzeile" data-in-zeit>${zeitHTML()}</div>
        ${koerper}
        ${typeof o.detail === "function" ? `<button type="button" class="btn td-detail" data-in="detail">Alle Details ansehen</button>` : ""}
        <p class="td-fuss">${E.basis === "garmin" ? "Zeit nach den Garmin-Pulszonen." : "Zeit nach Puls in deinen Zonen (LT1, LT2)."}</p>`;
      wrap.querySelectorAll("[data-in-zr]").forEach((b) => (b.onclick = () => { S.zr = b.dataset.inZr; S.sel = null; zeichnen(); }));
      const i = wrap.querySelector('[data-in="info"]'); if (i) i.onclick = info;
      const d = wrap.querySelector('[data-in="detail"]'); if (d) d.onclick = () => { V59().schliessen(); o.detail(S.sp, n); };
      const plot = wrap.querySelector(".ab-plot");
      if (plot) {
        const m = E.abschnitte.length, setze = (x) => { const r = plot.getBoundingClientRect(); if (r.width > 0) { const j = AB().naechste(m, (x - r.left) / r.width); if (j != null && j !== S.sel) auswahl(j); } };
        plot.addEventListener("pointerdown", (e) => { drag = true; try { plot.setPointerCapture(e.pointerId); } catch (err) { /* ohne Capture geht es auch */ } setze(e.clientX); });
        plot.addEventListener("pointermove", (e) => { if (drag) setze(e.clientX); });
        ["pointerup", "pointercancel"].forEach((ev) => plot.addEventListener(ev, () => { drag = false; }));
        plot.addEventListener("keydown", (e) => {
          if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && !(e.key === "Escape" && S.sel != null)) return;   // Esc ohne Auswahl schliesst wie überall das Blatt
          e.preventDefault();
          if (e.key === "Escape") { e.stopPropagation(); auswahl(null); return; }
          const von = S.sel != null ? S.sel : e.key === "ArrowLeft" ? m : -1;
          auswahl(Math.max(0, Math.min(m - 1, von + (e.key === "ArrowLeft" ? -1 : 1))));
        });
      }
      bindKz(); fussSetzen();
    }
    zeichnen();
  };
})();
