/* V9.99.51 bestleistungen-blatt-1.0 – Blatt «Bestleistungen» (Silas 13.12.2026: «die Sachen unter Analyse im enduco-Stil»; Aufbau nach den Blättern der Analyse, eigene Worte)
   Hauptblatt mit Schalter Laufen | Rad. Laufen: 10 km, Halbmarathon, Marathon als Kennzahlzeilen (Zeit gross, Datum und Lauf darunter, offizielle Zeit als eigene Zeile), Zeilen mit ›: Alle Distanzen,
   Offizielle Zeit eintragen, Quelle und Methode. Rad: Schalter Draussen | Rolle, Leistungskurve (Vorjahr, dieses Jahr, letzte 8 Wochen, eigenes SVG, ohne Chart.js), Zeile je Dauer mit dem Bestwert
   der letzten 12 Monate (antippen öffnet die Fahrt), «So wurde gerechnet ›». Rechnung und Speicher sind die der bisherigen Karte (tools/bestleistungen.py, a.pdc, V5UI.Inbox «pb»);
   die bisherige Karte bleibt über «Alle Details ansehen» erreichbar. Eigenes HTML, Farben nur über Variablen. */
(function () {
  "use strict";
  const U = (window.BLUI = window.BLUI || {});
  const UI = () => window.V5UI, BL = () => window.BL, AB = () => window.AB, V6 = () => window.V6, V59 = () => window.V59, KV = () => window.KV;
  let C = null;
  const bereit = () => { C = UI() && UI().C; return !!(C && C.D && BL() && AB() && V6() && V59() && KV() && KV().pfad); };
  const esc = (s) => AB().esc(s);
  const pfeil = () => V6().icon("zurueck", 16);
  const zeilen = (z) => AB().zeilen(z, pfeil());
  const heute = () => (C && C.iso && C.today ? C.iso(C.today) : new Date().toISOString().slice(0, 10));
  const SD = { o: {}, tab: "lauf", sys: "draussen", form: null, fehler: "", melde: "" };
  const bikeSys = (a) => (window.FK && window.FK.bikeSys ? window.FK.bikeSys(a) : a.indoor ? "indoor" : "rennrad");
  const offiziell = () => {
    const manuell = UI() && UI().merged ? UI().merged("pb_offiziell", "pb") : [];
    // V9.99.123 bestleistungen-rennen-1.0: offizielle Zeiten aus «Rennen» zählen mit (nicht nur die von Hand eingetragenen Bestzeiten)
    try {
      const RNm = window.RN, RNUm = window.RNUI;
      if (!RNm || !RNUm || !RNUm.liste || !BL().offiziellMitRennen) return manuell;
      return BL().offiziellMitRennen(manuell, RNm.alle(Object.assign({}, C.D, { rennen_ergebnisse: RNUm.liste() }), null).rennen);
    } catch (e) { console.error(e); return manuell; }
  };

  function unter(art, titel, inner, zurueckFn, fuss) {
    const ov = V59().blatt(art, `<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">${esc(titel)}</h2></div>
      <div class="td-wrap ab-wrap bl-wrap">${inner}</div>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${V6().icon("zurueck", 22)}</button>${fuss || ""}</div>`);
    if (ov && typeof zurueckFn === "function") { const z = ov.querySelector(".btn-zurueck"); if (z) z.onclick = zurueckFn; }
    return ov;
  }
  const pille = (attr, text) => `<button type="button" class="btn primary td-pille" ${attr}>${esc(text)}</button>`;
  const detailKnopf = () => (typeof SD.o.detail === "function" ? `<button type="button" class="btn td-detail" data-bl-detail>Alle Details ansehen</button>` : "");
  const detailBinden = (ov) => ov.querySelectorAll("[data-bl-detail]").forEach((b) => (b.onclick = () => { V59().schliessen(); SD.o.detail(); }));
  const haupt = () => U.blatt({ behalten: true });
  const datum = (iso) => BL().datum(iso);

  /** Kennzahlzeile (Name, Zusatz, grosse Zahl). Mit attr (z. B. data-ex) ein Knopf, sonst eine ruhige Zeile; extra = fertiges HTML unter der Zeile. */
  function kz(z) {
    const inner = `<b class="td-kn">${esc(z.name)}</b><small class="td-pw">${esc(z.sub || "")}</small><span class="td-kw"><b>${esc(z.gross)}</b>${z.einheit ? `<i>${esc(z.einheit)}</i>` : ""}</span>`;
    return `<li>${z.attr ? `<button type="button" class="td-kz ab-kz bl-z" ${z.attr}>${inner}</button>` : `<div class="td-kz ab-kz bl-z">${inner}</div>`}${z.extra || ""}</li>`;
  }
  
  /* ------------------------------------------------------------------ Laufen */
  function laufTeil() {
    const B = BL().lauf(C.D.bestleistungen, offiziell());
    if (!B) return `<p class="ra-satz">Noch keine Lauf-Bestzeiten berechnet. Sie entstehen beim Monatsexport aus den Sekundenwerten deiner Läufe.</p>`;
    const rows = B.top.map((r) => kz({ name: r.label, sub: `${datum(r.date)}${r.name ? " · " + r.name : ""}`, gross: r.text, attr: r.act ? `data-ex="${esc(r.act)}"` : "",
      extra: r.off ? `<p class="bl-off">offiziell <b>${esc(r.off.text)}</b>${r.off.anlass ? " · " + esc(r.off.anlass) : ""}${r.off.datum ? " · " + esc(datum(r.off.datum)) : ""} ${AB().chip("Resultat", "good")}</p>` : "" }));
    const mehr = [
      { titel: "Alle Distanzen", sub: `${B.alle.length} Distanzen mit den letzten 12 Monaten`, rechts: String(B.alle.length), attr: 'data-bl-u="alle"' },
      { titel: "Offizielle Zeit eintragen", sub: "Ein Wettkampfresultat steht getrennt von der Schätzung", attr: 'data-bl-u="eintragen"' },
      { titel: "Quelle und Methode", sub: "Woher die Zeiten kommen", attr: 'data-bl-u="quelle"' }];
    return `<ul class="td-kz-liste ab-kz-liste">${rows.join("")}</ul><p class="ab-chiprow">${AB().chip("aus den Aufzeichnungen geschätzt", "muted")}</p>${zeilen(mehr)}`;
  }

  /* ------------------------------------------------------------------ Rad */
  const W = 340, H = 196, X0 = 8, X1 = 296, Y0 = 12, Y1 = 164;
  function kurveSVG(R) {
    const reihen = [["vor", R.vor, "--muted", String(R.jahr - 1), ""], ["dieses", R.dieses, "--accent", String(R.jahr), ""], ["w8", R.w8, "--accent-2", "letzte 8 Wochen", "5 4"]]
      .map(([k, o, f, t, strich]) => ({ k, f, t, strich, p: BL().punkte(o) })).filter((r) => r.p.length);
    if (!reihen.length) return "";
    const max = Math.max(...reihen.flatMap((r) => r.p.map((p) => p.w))), S = BL().skala(max), px = (f) => X0 + f * (X1 - X0), py = (w) => Y1 - (w / S.max) * (Y1 - Y0), r1 = (v) => v.toFixed(1);
    const grid = S.schritte.map((v) => `<line class="ag-g" x1="${X0}" x2="${X1}" y1="${r1(py(v))}" y2="${r1(py(v))}"/><text class="ag-yl" x="${X1 + 6}" y="${r1(py(v) + 4)}">${esc(String(v))}</text>`).join("");
    const xl = BL().ACHSE.map((d, i, a) => `<text class="ag-xl" x="${r1(px(BL().lage(d)))}" y="${Y1 + 18}" text-anchor="${i === 0 ? "start" : i === a.length - 1 ? "end" : "middle"}">${esc(BL().text(d))}</text>`).join("");
    const linien = reihen.map((r) => {
      const pts = r.p.map((p) => ({ x: px(p.f), y: py(p.w) }));
      return `<g style="--ag-c:var(${r.f})"><path class="ag-l"${r.strich ? ` stroke-dasharray="${r.strich}"` : ""} d="${KV().pfad(pts, false)}"/>${pts.map((p) => `<circle class="ag-p" cx="${r1(p.x)}" cy="${r1(p.y)}" r="3"/>`).join("")}</g>`;
    }).join("");
    const legende = reihen.map((r) => `<span class="bl-leg" style="--ag-c:var(${r.f})"><i class="${r.strich ? "bl-strich" : ""}" aria-hidden="true"></i>${esc(r.t)}</span>`).join("");
    const aria = `Leistungskurve ${BL().SYSTEME[SD.sys].name}: beste Durchschnittsleistung in Watt je Dauer, ${reihen.map((r) => r.t).join(", ")}`;
    return `<svg class="ag-svg bl-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(aria)}">${grid}${linien}${xl}</svg><p class="bl-legende">${legende}</p>`;
  }
  function radTeil() {
    const sys = SD.sys, R = BL().rad(C.D.activities, heute(), sys, bikeSys);
    const schalter = AB().seg([["draussen", "Draussen"], ["indoor", "Rolle"]], sys, { attr: "data-bl-sys", label: "Wo gefahren wurde" });
    if (!R.zeilen.length) return `${schalter}<p class="ra-satz">Keine Leistungsdaten der letzten 12 Monate (${esc(BL().SYSTEME[sys].lang)}).</p>`;
    const rows = R.zeilen.map((z) => kz({ name: z.text, sub: z.w8 ? `letzte 8 Wochen\n${z.w8.w} W · ${z.pct} %` : "letzte 8 Wochen\nkeine Fahrt", gross: String(z.ref.w), einheit: "W", attr: z.ref.id ? `data-ex="${esc(z.ref.id)}"` : "" }));
    return `${schalter}${kurveSVG(R)}<h3 class="ra-h">Bestwert der letzten 12 Monate</h3><ul class="td-kz-liste ab-kz-liste">${rows.join("")}</ul>
      ${zeilen([{ titel: "So wurde gerechnet", sub: "Dauern, Systeme, Vergleich der letzten 8 Wochen", attr: 'data-bl-u="rechnung"' }])}`;
  }

  /* ------------------------------------------------------------------ Hauptblatt */
  U.blatt = function (o) {
    if (!bereit()) return;
    o = o || {};
    if (!o.behalten) {
      SD.o = o; SD.melde = "";
      const hatLauf = !!BL().lauf(C.D.bestleistungen, []);
      SD.tab = o.sport === "rad" ? "rad" : o.sport === "lauf" ? "lauf" : hatLauf ? "lauf" : "rad";
    }
    const schalter = AB().seg([["lauf", "Laufen"], ["rad", "Rad"]], SD.tab, { attr: "data-bl-tab", label: "Sportart" });
    const ov = unter("bl-haupt", "Bestleistungen", `${SD.melde ? `<p class="ra-satz" role="status">${esc(SD.melde)}</p>` : ""}${schalter}${SD.tab === "rad" ? radTeil() : laufTeil()}${detailKnopf()}`,
      typeof o.zurueck === "function" ? () => o.zurueck() : null);
    SD.melde = "";
    ov.querySelectorAll("[data-bl-tab]").forEach((b) => (b.onclick = () => { SD.tab = b.dataset.blTab; haupt(); }));
    ov.querySelectorAll("[data-bl-sys]").forEach((b) => (b.onclick = () => { SD.sys = b.dataset.blSys; haupt(); }));
    ov.querySelectorAll("[data-bl-u]").forEach((b) => (b.onclick = () => U[b.dataset.blU]()));
    detailBinden(ov);
  };

  /* ------------------------------------------------------------------ Unterblätter */
  U.alle = function () {
    if (!bereit()) return;
    const B = BL().lauf(C.D.bestleistungen, offiziell()); if (!B) return;
    const rows = B.alle.map((r) => kz({ name: r.label, sub: `${datum(r.date)}${r.name ? " · " + r.name : ""}`, gross: r.text, attr: r.act ? `data-ex="${esc(r.act)}"` : "",
      extra: `<p class="bl-off">letzte 12 Monate <b>${esc(r.y12 || "–")}</b>${r.off ? ` · offiziell <b>${esc(r.off.text)}</b>` : ""}</p>` }));
    unter("bl-alle", "Alle Distanzen", `<p class="td-hinweis">Schnellster Abschnitt innerhalb eines Laufs, aus den Sekundenwerten geschätzt.</p><ul class="td-kz-liste ab-kz-liste">${rows.join("")}</ul>`, haupt);
  };
  U.quelle = function () {
    if (!bereit()) return;
    const B = BL().lauf(C.D.bestleistungen, offiziell()); if (!B) return;
    unter("bl-quelle", "Quelle und Methode", `<p class="ra-satz">${esc(B.quelle || "Sekundenwerte der Aufzeichnungen")}${B.erstellt ? `, Stand ${esc(datum(B.erstellt))}` : ""}.</p>
      <p class="td-hinweis">GPS-Sprünge sind ausgeschlossen. Die Zeit aus der Aufzeichnung kann von der offiziellen Nettozeit um etwa eine Sekunde abweichen (Start- und Zielzeitpunkt, Aufzeichnung). Die offizielle Zeit steht getrennt und wird nie verrechnet.</p>`, haupt);
  };
  U.rechnung = function () {
    if (!bereit()) return;
    unter("bl-rechnung", "So wurde gerechnet", `<p class="ra-satz">Je Dauer zählt die beste Durchschnittsleistung einer einzelnen Fahrt. Verglichen werden das Vorjahr, dieses Jahr und die letzten 8 Wochen; die Zeilen zeigen den Bestwert der letzten 12 Monate.</p>
      <p class="td-hinweis">Draussen (Leistungsmesser am Rad) und Rolle (Zwift, Smarttrainer) werden nie gemischt. Ein Bestwert hängt davon ab, ob du die Dauer überhaupt voll gefahren bist, und sagt nichts über deine Schwellen aus. «keine Fahrt»: in den letzten 8 Wochen gab es keine so lange Leistungsaufzeichnung.</p>`, haupt);
  };

  /* ------------------------------------------------------------------ Offizielle Zeit eintragen */
  U.eintragen = function () {
    if (!bereit()) return;
    const B = BL().lauf(C.D.bestleistungen, offiziell()); if (!B) return;
    if (!SD.form) SD.form = { dist: B.distanzen.includes("Halbmarathon") ? "Halbmarathon" : B.distanzen[B.distanzen.length - 1], zeit: "", anlass: "", datum: "" };
    const e = SD.form;
    const inner = `<form class="sb-form bl-form" data-bl-form novalidate>
      <p class="td-hinweis">Die offizielle Zeit eines Wettkampfs, als Stunden:Minuten:Sekunden, zum Beispiel 1:26:54.</p>
      <h3 class="ra-h">Distanz</h3><div class="sb-chips" role="group" aria-label="Distanz">${B.distanzen.map((d) => `<button type="button" class="sb-chip" data-bl-dist="${esc(d)}" aria-pressed="${d === e.dist}">${esc(d)}</button>`).join("")}</div>
      <label class="sb-zeitfeld"><span>Offizielle Zeit</span><input name="zeit" inputmode="decimal" autocomplete="off" placeholder="1:26:54" value="${esc(e.zeit)}" required></label>
      <label class="bl-feld">Anlass<input name="anlass" autocomplete="off" value="${esc(e.anlass)}" placeholder="z. B. Halbmarathon Zürich"></label>
      <label class="bl-feld">Datum<input type="date" name="datum" max="${esc(heute())}" value="${esc(e.datum)}"></label>
      <p class="hint down" role="alert" data-bl-fehler${SD.fehler ? "" : " hidden"}>${esc(SD.fehler)}</p></form>`;
    const ov = unter("bl-eintragen", "Offizielle Zeit", inner, () => { SD.form = null; haupt(); }, pille("data-bl-speichern", "Speichern ✓"));
    const lies = () => { const f = ov.querySelector("[data-bl-form]").elements; SD.form = { dist: SD.form.dist, zeit: f.zeit.value, anlass: f.anlass.value, datum: f.datum.value }; };
    ov.querySelectorAll("[data-bl-dist]").forEach((b) => (b.onclick = () => { lies(); SD.form.dist = b.dataset.blDist; U.eintragen(); }));
    const fm = ov.querySelector("[data-bl-form]");
    fm.addEventListener("input", () => { const p = ov.querySelector("[data-bl-fehler]"); if (p) p.hidden = true; });
    fm.addEventListener("submit", (ev) => { ev.preventDefault(); U.speichern(ov); });
    ov.querySelector("[data-bl-speichern]").onclick = () => U.speichern(ov);
  };
  /** Speichern wie auf der bisherigen Karte: Zeit prüfen, Eintrag «pb» in den Eingang dieses Geräts. */
  U.speichern = async function (ov) {
    const f = ov.querySelector("[data-bl-form]").elements, dist = SD.form.dist, s = BL().parseZeit(f.zeit.value);
    SD.form = { dist, zeit: f.zeit.value, anlass: f.anlass.value, datum: f.datum.value };
    if (!s) { SD.fehler = "Bitte die Zeit als h:mm:ss oder mm:ss eintippen, zum Beispiel 1:26:54."; const p = ov.querySelector("[data-bl-fehler]"); if (p) { p.textContent = SD.fehler; p.hidden = false; } f.zeit.focus(); return; }
    await UI().Inbox.upsert("pb", BL().pbEintrag(dist, s, f.anlass.value, f.datum.value, new Date().toISOString()));
    SD.melde = `Offizielle Zeit für ${dist} gespeichert: ${BL().zeit(s)}.`; SD.form = null; SD.fehler = "";
    haupt();
  };
})();
