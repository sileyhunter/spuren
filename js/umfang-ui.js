/* V9.99.40 umfang-blatt-1.0 – Blätter hinter der Karte «Trainingsumfang» (Silas 11.12.2026: «fahre fort», Etappe 10b; Entscheidungen 20 und 21 aus `claude/entscheidungen-enduco-10-12-analyse.md`; Aufbau nach den enduco-Bildern, eigene Worte).
   Die Karte öffnet ein Menü aus Zeilen: Trainingsdaten (das bisherige Blatt, js/trainingsdaten-ui.js), Wochenlast, Jahresziele, Jahresstatistik, Jahre im Vergleich, Erholung und Körper.
   – Wochenlast: Zeitraum 12 W / 26 W / 52 W, Kennzahlzeilen je Sportart (antippen hebt die Sportart in den Säulen hervor), gestapelte Säulen je Woche (antippen oder ziehen wählt eine Woche),
     «So wurde gerechnet ›» (Erklärung und Vergleich der Rad-Last), Sportart unten rechts.
   – Jahresziele OHNE Vorgabe-Soll: ohne eigenes Ziel nur der Stand seit 1. Januar und der Vergleich mit dem gleichen Datum des Vorjahrs; mit eigenem Ziel Balken, Prozent und «Soll heute» nur dafür;
     darunter der Verlauf seit 1. Januar für drei Jahre (eigenes SVG, js/kurve.js), «Ziele festlegen ›».
   – Jahresstatistik: Jahr mit Pfeilen, Kennzahlen, eine Zeile je Sportart (Rad mit Systemen), «Erholung und Körper ›», «So wurde gerechnet ›».
   – Jahre im Vergleich: gestapelte Säulen je Jahr (Zeit, Distanz, Höhenmeter; ganzes Jahr oder bis zum gleichen Datum). – Erholung und Körper: Jahresmittel von Ruhepuls, HRV, Schlaf und Gewicht.
   «Alle Details ansehen» führt in die bisherige Seite, damit nichts verloren geht. Rechnung: js/umfang.js. Eigenes HTML, kein Chart.js. Nur Darstellung: nichts davon ändert Plan oder Daten.
   Fitness, Ermüdung und Form kommen hier nicht vor; sie stehen im Blatt «Monitoring» und auf der bisherigen Seite jetzt aus derselben Standardreihe. Farben nur über Variablen (css/v6.css, V9.99.40). */
(function () {
  "use strict";
  const U = (window.UMUI = window.UMUI || {});
  const UI = () => window.V5UI, UM = () => window.UM, AB = () => window.AB, KV = () => window.KV, V6 = () => window.V6, V59 = () => window.V59, TDUI = () => window.TDUI;
  const isNum = (x) => typeof x === "number" && isFinite(x);
  let C = null;
  const bereit = () => { C = UI() && UI().C; return !!(C && C.D && UM() && AB() && KV() && V6() && V59() && window.ZEIT && window.SVUI); };
  const heute = () => C.iso(C.today);
  const esc = (s) => AB().esc(s);
  const zahl = (x, n) => AB().zahl(x, n);
  const pfeil = () => V6().icon("zurueck", 16);
  const zeilen = (z) => AB().zeilen(z, pfeil());
  const FTXT = { "": "Alle Sportarten", rad: "Radfahren", lauf: "Laufen", schwimm: "Schwimmen" };
  const SPNAME = { schwimm: "Schwimmen", rad: "Rad", lauf: "Laufen", wandern: "Wandern", ski: "Ski & Skitour", andere: "Andere" };
  const spFarbe = (k) => `--sp-${["schwimm", "rad", "lauf", "wandern", "ski"].includes(k) ? k : "andere"}`;
  const SD = { lz: "12W", sport: "", zm: "h", kd: null, jahr: null, jvM: "h", jvBis: false, jvSel: null, o: {} };   // bleibt beim Wechsel zwischen den Blättern erhalten
  const kurz = (iso) => `${+iso.slice(8, 10)}.${+iso.slice(5, 7)}.`;
  const dCH = (iso) => `${+iso.slice(8, 10)}.${+iso.slice(5, 7)}.${iso.slice(0, 4)}`;
  const dTag = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString("de-CH", { day: "numeric", month: "short", timeZone: "UTC" });
  const dLang = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString("de-CH", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const std = (h) => window.ZEIT.std(h);
  const pctText = (p) => (isNum(p) ? `${window.ZEIT.vz(p, 0)}${zahl(Math.abs(p))} %` : "");   // V9.99.56 zahlen-vorzeichen-1.0: Vorzeichen nach dem Runden, nie «−0»
  const mmss = (s) => { s = Math.round(s); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
  /** Wert einer Kennzahl in Anzeigeform. */
  const fmt = (k, v) => (!isNum(v) ? "–" : k === "h" ? std(v) : k === "km" ? `${zahl(v, v >= 100 ? 0 : 1)} km` : k === "hm" ? `${zahl(v)} m` : `${zahl(v)} TL`);

  /** Blatt mit Titel, Inhalt und Zurück-Knopf; zurueckFn nur, wenn das Blatt nicht einfach schliessen soll. */
  function unter(art, titel, inner, zurueckFn, fuss) {
    const ov = V59().blatt(art, `<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">${esc(titel)}</h2></div>
      <div class="td-wrap ab-wrap um-wrap">${inner}</div>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${V6().icon("zurueck", 22)}</button>${fuss || ""}</div>`);
    if (ov && typeof zurueckFn === "function") { const z = ov.querySelector(".btn-zurueck"); if (z) z.onclick = zurueckFn; }
    return ov;
  }
  /** Statische Kennzahlzeilen (kein Knopf): [[Name, Zusatz, Wert, Einheit], …]. */
  const statisch = (z) => `<ul class="um-stat">${z.map(([n, s, w, e]) => `<li><span class="um-sn"><b>${esc(n)}</b>${s ? `<small>${esc(s)}</small>` : ""}</span><span class="um-sw"><b>${esc(w)}</b>${e ? `<i>${esc(e)}</i>` : ""}</span></li>`).join("")}</ul>`;
  const slot = (a) => `<span class="td-fuss-slot" data-um-slot>${a || ""}</span>`;
  const absaetze = (liste) => `<div class="sv-erkl">${liste.map(([t, p]) => `<h3>${esc(t)}</h3><p>${esc(p)}</p>`).join("")}</div>`;
  const sportPille = () => { const SU = window.SVUI; return SU && SU.sportKnopf ? `<button type="button" class="btn primary td-pille" data-um-sport aria-label="Sportart wählen: ${esc(FTXT[SD.sport] || "")}">${SU.sportKnopf(SD.sport)}</button>` : ""; };
  const sportBinden = (ov, wieder) => { const b = ov.querySelector("[data-um-sport]"); if (b) b.onclick = () => window.SVUI.sportWahl({ aktuell: SD.sport, zurueck: (k) => { SD.sport = FTXT[k] != null ? k : ""; wieder(); } }); };
  const detailKnopf = (id) => (typeof SD.o.detail === "function" ? `<button type="button" class="btn td-detail" data-um-detail="${id}">Alle Details ansehen</button>` : "");
  const detailBinden = (ov) => ov.querySelectorAll("[data-um-detail]").forEach((b) => (b.onclick = () => { V59().schliessen(); SD.o.detail(b.dataset.umDetail); }));
  const menue = () => U.menue({ behalten: true });
  /** Zeiger und Pfeiltasten auf einer Fläche: wählt einen von n Abschnitten. get/set = aktuelle Auswahl lesen und setzen; Esc hebt nur eine vorhandene Auswahl auf. */
  function zeiger(el, n, get, set, anteil) {
    if (!el) return;
    let drag = false;
    const setze = (x) => { const r = el.getBoundingClientRect(); if (r.width > 0) { const j = anteil ? anteil(r, x) : AB().naechste(n, (x - r.left) / r.width); if (j != null && j !== get()) set(j); } };
    el.addEventListener("pointerdown", (e) => { drag = true; try { el.setPointerCapture(e.pointerId); } catch (err) { /* ohne Capture geht es auch */ } setze(e.clientX); });
    el.addEventListener("pointermove", (e) => { if (drag) setze(e.clientX); });
    ["pointerup", "pointercancel"].forEach((ev) => el.addEventListener(ev, () => { drag = false; }));
    el.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && !(e.key === "Escape" && get() != null)) return;   // Esc ohne Auswahl schliesst wie überall das Blatt
      e.preventDefault();
      if (e.key === "Escape") { e.stopPropagation(); set(null); return; }
      const von = get() != null ? get() : e.key === "ArrowLeft" ? n : -1;
      set(Math.max(0, Math.min(n - 1, von + (e.key === "ArrowLeft" ? -1 : 1))));
    });
  }

  /* ------------------------------------------------------------------ Menü */
  U.menue = function (o) {
    if (!bereit()) return;
    o = o || {};
    if (!o.behalten) { SD.o = o; if (o.sport != null && FTXT[o.sport] != null) SD.sport = o.sport; SD.kd = null; SD.jvSel = null; }
    const W = UM().wochenlast(C.D.activities, heute(), 1, SD.sport);
    const z = [
      { titel: "Trainingsdaten", sub: "Zeit, Distanz, Höhenmeter und Last je Tag und Woche", attr: 'data-um="daten"' },
      { titel: "Wochenlast", sub: "Last je Woche und Sportart", rechts: W.n ? `${zahl(W.summe)} TL` : "", attr: 'data-um="last"' },
      { titel: "Jahresziele", sub: `Stand seit 1. Januar ${heute().slice(0, 4)} und Vergleich mit dem Vorjahr`, attr: 'data-um="ziele"' },
      { titel: "Jahresstatistik", sub: "Alle Sportarten, Jahr für Jahr", attr: 'data-um="statistik"' },
      { titel: "Jahre im Vergleich", sub: "Umfang pro Jahr nach Sportart", attr: 'data-um="jahre"' },
      { titel: "Erholung und Körper", sub: "Ruhepuls, HRV, Schlaf und Gewicht im Jahresmittel", attr: 'data-um="koerper"' },
    ];
    const ov = unter("um-menue", "Trainingsumfang", `${zeilen(z)}${W.n ? `<p class="td-hinweis">Die Zahl bei «Wochenlast» ist die Last dieser Woche${SD.sport ? " (" + esc(FTXT[SD.sport]) + ")" : ""}.</p>` : ""}`, typeof o.zurueck === "function" ? () => o.zurueck() : null);
    const a = (k, f) => { const e = ov.querySelector(`[data-um="${k}"]`); if (e) e.onclick = f; };
    a("daten", () => { if (TDUI()) TDUI().blatt({ sport: SD.sport, zurueck: menue, detail: typeof SD.o.detail === "function" ? () => SD.o.detail() : undefined }); });
    a("last", () => U.wochenlast());
    a("ziele", () => U.ziele());
    a("statistik", () => U.statistik({ zurueck: menue, behalten: true }));
    a("jahre", () => U.jahre());
    a("koerper", () => U.koerper({ zurueck: menue }));
  };

  /* ------------------------------------------------------------------ Wochenlast */
  U.wochenlast = function (o) {
    if (!bereit()) return;
    o = o || {};
    if (!o.behalten) SD.lSel = null;
    const Z = UM().LAST_ZEITRAEUME.find((x) => x[0] === SD.lz) || UM().LAST_ZEITRAEUME[0], n = Z[1];
    const W = UM().wochenlast(C.D.activities, heute(), n, SD.sport), SP = UM().LAST_SPORTEN, FARBEN = SP.map(spFarbe);
    let sel = o.behalten && isNum(SD.lSel) && SD.lSel < W.wochen.length ? SD.lSel : null, fokus = o.behalten ? SD.lFokus : null;
    const wieder = () => U.wochenlast({ behalten: true });
    const ov = unter("um-last", "Wochenlast", `<div data-um-k></div>`, menue, slot(sportPille()));
    const wrap = ov.querySelector("[data-um-k]");
    function kennzahlen() {
      const w = sel != null ? W.wochen[sel] : null, je = w ? w.je : W.je, tot = w ? w.summe : W.summe, pw = w ? null : W.proWoche;
      const sub = (k) => (pw && isNum(k === "gesamt" ? pw.gesamt : pw[k]) ? `Ø ${zahl(k === "gesamt" ? pw.gesamt : pw[k])} TL je Woche` : "");
      const rows = [];
      if (!SD.sport) rows.push({ name: "Gesamt", sub: sub("gesamt"), gross: zahl(tot), einheit: "TL", aktiv: fokus == null, attr: 'data-um-s=""' });
      SP.forEach((k, j) => { if (SD.sport && k !== SD.sport) return; if (k === "andere" && !W.je.andere) return; rows.push({ name: SPNAME[k], sub: sub(k), gross: zahl(je[k]), einheit: "TL", aktiv: fokus === j && !SD.sport, farbe: spFarbe(k), attr: `data-um-s="${j}"` }); });
      return AB().kz(rows);
    }
    function zeitHTML() {
      const w = sel != null ? W.wochen[sel] : null;
      return `<span class="td-zeit" aria-live="polite">${esc(w ? `Woche ${kurz(w.von)} – ${kurz(w.bis)}${w.laufend ? " (laufend)" : ""}` : AB().zeitraumText(W.von, W.bis))}<small>${esc(w ? FTXT[SD.sport] : `${Z[2]} · ${FTXT[SD.sport]}`)}</small></span>`;
    }
    function auswahl(i) {
      sel = i; SD.lSel = i;
      wrap.querySelector("[data-um-kz]").innerHTML = kennzahlen();
      wrap.querySelector("[data-um-zeit]").innerHTML = zeitHTML();
      wrap.querySelectorAll(".ab-col").forEach((c, j) => c.classList.toggle("ab-sel", j === sel));
      kzBinden();
    }
    function kzBinden() { wrap.querySelectorAll("[data-um-s]").forEach((b) => (b.onclick = () => { fokus = b.dataset.umS === "" || SD.sport ? null : +b.dataset.umS; SD.lFokus = fokus; zeichnen(); })); }
    function zeichnen() {
      const sk = AB().skala(W.max), m = W.wochen.length, schritt = Math.max(1, Math.ceil(m / 5)), achse = [];
      for (let i = 0; i < m; i += schritt) achse.push(i);
      wrap.innerHTML = `${AB().seg(UM().LAST_ZEITRAEUME.map((z) => [z[0], z[0]]), SD.lz, { attr: "data-um-zr", label: "Zeitraum" })}
        <div class="ab-zeitzeile" data-um-zeit>${zeitHTML()}</div>
        ${W.n ? `<div data-um-kz>${kennzahlen()}</div>
          ${AB().saeulen({ spalten: W.wochen.map((w) => ({ teile: SP.map((k) => w.je[k]) })), farben: FARBEN, max: sk.max, schritte: sk.schritte, achse, achseText: (i) => kurz(W.wochen[i].von), sel, fokus: SD.sport ? null : fokus,
            fmt: (v) => zahl(v), aria: `Trainingslast je Woche in TL; ziehen oder Pfeiltasten wählt eine Woche` })}`
          : `<div data-um-kz></div><p class="td-hinweis">In diesem Zeitraum gibt es keine Einheit${SD.sport ? " in dieser Sportart" : ""}.</p>`}
        ${zeilen([{ titel: "So wurde gerechnet", sub: "Was die Last ist und wie die Rad-Last gerechnet wird", attr: 'data-um="rechnung"' }])}
        ${detailKnopf("last-card")}
        <p class="td-fuss">Last in TL je Einheit, wie sie in Fitness und Ermüdung eingeht; Krafttraining zählt mit (${esc(UM().VERSION)}).</p>`;
      wrap.querySelectorAll("[data-um-zr]").forEach((b) => (b.onclick = () => { SD.lz = b.dataset.umZr; SD.lSel = null; SD.lFokus = null; U.wochenlast(); }));
      const r = wrap.querySelector('[data-um="rechnung"]'); if (r) r.onclick = () => lastRechnung();
      zeiger(wrap.querySelector(".ab-plot"), m, () => sel, auswahl);
      kzBinden(); detailBinden(ov); sportBinden(ov, () => U.wochenlast());
    }
    zeichnen();
  };

  /** «So wurde gerechnet» der Wochenlast: Erklärung und Vergleich der Rad-Last (bisher → neu) für die letzten 12 Wochen. */
  function lastRechnung() {
    const cfg = C.D.config || {}, mode = cfg.load_model || "garmin", angenommen = mode === "last-2.0" || mode === "last-2.1", L = window.V59L;
    const hatRef = !!(L && (((cfg.last_ref || {}).rad || []).some((r) => (r.system || "rolle") === "rolle"))), ver = ((C.D.versions || {}).last || {}).v || "last-2.0";
    const refText = typeof window.lastRefText === "function" ? window.lastRefText() : "", drText = typeof window.lastDraussenText === "function" ? window.lastDraussenText() : "";
    const tx = [["Trainingslast", "Die Last (TL) ist die Belastung einer Einheit, so wie sie in Fitness und Ermüdung eingeht. Alle Sportarten zählen mit, auch Krafttraining. Die Säulen zeigen die Last je Woche von Montag bis Sonntag; die laufende Woche zählt bis heute, der Durchschnitt je Woche rechnet nur mit den Tagen bis heute."],
      ["Fitness, Ermüdung und Form", "Diese drei Werte stehen im Blatt «Monitoring». Sie rechnen mit genau derselben Last wie die Säulen hier; es gibt dafür nur noch eine Reihe."]];
    if (!hatRef) tx.push(["Rad", "Es ist noch keine LT2-Referenz hinterlegt; die Rad-Last kommt wie von Garmin geliefert."]);
    else tx.push(["Rad", angenommen ? `Die Rad-Last auf der Rolle rechnet mit deiner LT2 (${refText}), ${drText}. Rad = NP gegen LT2 über die Timer-Zeit, nie FTP; keine Umrechnung zwischen Leistungsmessern. Lauf, Schwimmen, Wandern und Übrige bleiben gleich.${(cfg.last_ref || {}).folgt_zonen ? ` Nach einem neuen Stufentest folgt die Last deinen bestätigten Zonen, auf der Rolle und beim Laufen (Schwellenpuls ${L.schwellenpuls(cfg, "lauf", heute())}); ältere Einheiten bleiben.` : ""}`
      : `Bisher rechnet die Seite die Rad-Last mit der in Garmin eingestellten Schwelle. Der Vergleich unten zeigt, was deine LT2 (${refText}) ändern würde; umgeschaltet wird erst nach deinem Ja.`]);
    let vergleich = "";
    if (hatRef) {
      const m0 = UM().montag(heute()), tw = Array.from({ length: 12 }, (_, i) => UM().add(m0, -7 * (12 - i)));
      const Z = UM().lastZeilen(L.lastVergleich(C.D.activities, tw), tw);
      const pf = (p) => (Math.round(p[0]) === Math.round(p[1]) ? zahl(p[0]) : `${zahl(p[0])} → ${zahl(p[1])}`);
      vergleich = `<h3 class="abschnitt">${angenommen ? "Bisherige Rechnung → mit LT2" : "Bisher → mit LT2 (Vorschlag)"}, 12 Wochen</h3>
        ${statisch([["Rad-Last", "12 Wochen", isNum(Z.radPct) ? pctText(Z.radPct) : "–", ""], ["Alle Sportarten", "12 Wochen", isNum(Z.totalPct) ? pctText(Z.totalPct) : "–", ""]])}
        <ul class="um-vg">${Z.zeilen.map((z) => `<li><span>Woche ab ${esc(kurz(z.von))}</span><span>Rad <b>${esc(pf(z.rad))}</b></span><span>Total <b>${esc(pf(z.total))}</b></span></li>`).join("")}</ul>`;
    }
    unter("um-last-rechnung", "So wurde gerechnet", `${absaetze(tx)}${vergleich}<p class="td-fuss">Regel ${esc(ver)}, Blatt ${esc(UM().VERSION)}.</p>`, () => U.wochenlast({ behalten: true }));
  }

  /* ------------------------------------------------------------------ Jahresziele */
  const zielKey = () => (window.SPUREN_DEMO ? "demo." : "") + "sf.ziele";
  const zieleLesen = () => { try { const v = localStorage.getItem(zielKey()); return v ? JSON.parse(v) || {} : {}; } catch (e) { return {}; } };
  const zieleSchreiben = (a) => { try { localStorage.setItem(zielKey(), JSON.stringify(a)); } catch (e) { /* Speicher gesperrt: nichts zu tun */ } };
  const eigene = () => zieleLesen()[SD.sport || "alle"] || {};
  const MON0 = [[0, "Jan"], [91, "Apr"], [182, "Jul"], [274, "Okt"]];

  /** SVG des kumulierten Verlaufs (drei Jahre); tag = gewählter Tag im Jahr. */
  function verlaufSVG(K, metrik, tag) {
    const M = KV().MASSE, hoch = K.max > 0 ? K.max * 1.06 : 1, t = KV().ticks(0, hoch, 3), px = (d) => M.x0 + (d / 365) * (M.x1 - M.x0), py = (v) => M.yb - ((v - t.min) / (t.max - t.min || 1)) * (M.yb - M.ya);
    const fm = (v) => (metrik === "h" ? `${zahl(v)} h` : zahl(v));
    const gitter = t.schritte.map((v) => `<line class="kv-g" x1="${M.x0}" x2="${M.x1}" y1="${py(v).toFixed(1)}" y2="${py(v).toFixed(1)}"/><text class="kv-yr" x="${M.x1 + 8}" y="${(py(v) + 4).toFixed(1)}">${esc(fm(v))}</text>`).join("");
    const linien = K.reihen.map((r, j) => `<path class="um-k um-k-${K.reihen.length - 1 - j}" d="${KV().pfad(r.werte.map((v, d) => ({ x: px(d), y: py(v) })), false)}"/>`).join("");
    const ax = MON0.map(([d, nme], k) => `<text class="kv-xl" x="${px(d).toFixed(1)}" y="${M.yb + 20}" text-anchor="${k === 0 ? "start" : "middle"}">${nme}</text>`).join("");
    const sel = `<line class="kv-sel" x1="${px(tag).toFixed(1)}" x2="${px(tag).toFixed(1)}" y1="${M.ya - 4}" y2="${M.yb}"/>` + K.reihen.map((r) => { const v = r.werte[Math.min(tag, r.werte.length - 1)] || 0; return `<circle class="um-kp um-kp-${K.reihen.length - 1 - K.reihen.indexOf(r)}" cx="${px(tag).toFixed(1)}" cy="${py(v).toFixed(1)}" r="4.2"/>`; }).join("");
    return `<svg class="kv-svg" viewBox="0 0 ${M.w} ${M.h}" role="img" aria-label="Kumulierter Verlauf seit 1. Januar für ${K.jahre.join(", ")}; ziehen oder Pfeiltasten wählt einen Tag">${gitter}${linien}${sel}${ax}</svg>`;
  }

  U.ziele = function (o) {
    if (!bereit()) return;
    o = o || {};
    const wieder = () => U.ziele({ behalten: true });
    const Zl = UM().ziele(C.D.activities, C.hrsOf, heute(), SD.sport, eigene()), Y = Zl.jahr;
    const K = UM().kumuliert(C.D.activities, C.hrsOf, heute(), SD.sport, SD.zm), heuteTag = K.heute;
    const tag = isNum(SD.kd) ? Math.min(SD.kd, heuteTag) : heuteTag, tagIso = (d) => { const dt = new Date(Date.UTC(2024, 0, 1 + d)); return `${dt.getUTCDate()}. ${["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sept.", "Okt.", "Nov.", "Dez."][dt.getUTCMonth()]}`; };
    const hatEigene = Zl.zeilen.some((r) => r.ziel);
    const zeile = (r) => {
      const vgl = r.vorher > 0 ? `Vorjahr bis ${dTag(Zl.vorBis)}: ${fmt(r.key, r.vorher)} (${pctText(r.pct)})` : `Vorjahr bis ${dTag(Zl.vorBis)}: keine Einheiten`;
      let ziel = "";
      if (r.ziel) {
        const unter0 = r.abstand < 0, abs = Math.abs(r.abstand), einheit = r.key === "h" ? "h" : r.key === "km" ? "km" : "m";
        ziel = `<span class="um-bar" role="img" aria-label="${esc(`${r.name}: ${r.zielPct} % von ${fmt(r.key, r.ziel)}, Soll bis heute ${fmt(r.key, r.soll)}`)}"><i style="width:${(r.anteil * 100).toFixed(1)}%"></i><em style="left:${(r.sollAnteil * 100).toFixed(1)}%"></em></span>
          <small class="um-zs">${esc(`${r.zielPct} % von ${fmt(r.key, r.ziel)} · Soll heute ${fmt(r.key, r.soll)} · ${r.key === "h" ? std(abs) : zahl(abs) + " " + einheit} ${unter0 ? "darunter" : "darüber"}`)}</small>`;
      }
      return `<li><button type="button" class="um-ziel" data-um-zm="${r.key}" aria-pressed="${SD.zm === r.key}"><span class="um-zk"><b>${esc(r.name)}</b><small class="um-zv">${esc(vgl)}</small></span>
        <span class="um-zw"><b>${esc(r.key === "h" ? std(r.wert) : zahl(r.wert))}</b>${r.key === "h" ? "" : `<i>${r.key === "km" ? "km" : "m"}</i>`}</span>${ziel}</button></li>`;
    };
    const tagText = (t) => `${tagIso(t)}${t === heuteTag ? " (heute)" : ""}`;
    const legende = (t) => K.reihen.map((r, j) => [r, j]).reverse().map(([r, j]) => `<li><span class="um-kl um-kl-${K.reihen.length - 1 - j}" aria-hidden="true"></span><span>${r.jahr}</span><b>${esc(fmt(SD.zm, r.werte[Math.min(t, r.werte.length - 1)] || 0))}</b></li>`).join("");
    const ov = unter("um-ziele", "Jahresziele", `<div class="ab-zeitzeile"><span class="td-zeit">${esc(`Jahr ${Y} · 1. Januar bis heute`)}<small>${esc(`gegen das gleiche Datum ${Y - 1}`)} · ${esc(FTXT[SD.sport])}</small></span></div>
      <ul class="um-ziele">${Zl.zeilen.map(zeile).join("")}</ul>
      ${hatEigene ? "" : `<p class="td-hinweis">Ohne eigenes Ziel zeigt das Blatt nur den Stand und den Vergleich mit dem Vorjahr.</p>`}
      <h3 class="abschnitt">Verlauf seit 1. Januar · ${esc(UM().METRIKEN.find((m) => m[0] === SD.zm)[1])}</h3>
      <div class="um-plot" tabindex="0" data-um-plot>${verlaufSVG(K, SD.zm, tag)}</div>
      <p class="um-tag" data-um-tag>${esc(tagText(tag))}</p>
      <ul class="um-leg" data-um-leg>${legende(tag)}</ul>
      ${zeilen([{ titel: "Ziele festlegen", sub: hatEigene ? "Eigene Ziele ändern oder entfernen" : "Zeit, Distanz oder Höhenmeter für dieses Jahr", attr: 'data-um="zieledit"' }])}
      ${detailKnopf("year-card")}
      <p class="td-fuss">Zeit = ${C.D.config && C.D.config.zeitbasis === "bewegung" ? "Bewegungszeit" : "Timer-Zeit"}${Zl.ohneMv && C.D.config && C.D.config.zeitbasis === "bewegung" ? `; ${Zl.ohneMv} ${Zl.ohneMv === 1 ? "Einheit" : "Einheiten"} ohne Sekundenwerte zählen mit der Timer-Zeit` : ""}. Ziele liegen nur auf diesem Gerät.</p>`, menue, slot(sportPille()));
    ov.querySelectorAll("[data-um-zm]").forEach((b) => (b.onclick = () => { SD.zm = b.dataset.umZm; wieder(); }));
    const e = ov.querySelector('[data-um="zieledit"]'); if (e) e.onclick = () => zielEdit();
    const plot = ov.querySelector("[data-um-plot]");
    const setzeTag = (j) => {   // an Ort und Stelle (die Fläche bleibt stehen, sonst bräche das Ziehen ab)
      SD.kd = j; const t = j == null ? heuteTag : j;
      plot.innerHTML = verlaufSVG(K, SD.zm, t); ov.querySelector("[data-um-tag]").textContent = tagText(t); ov.querySelector("[data-um-leg]").innerHTML = legende(t);
    };
    zeiger(plot, heuteTag + 1, () => (isNum(SD.kd) ? SD.kd : null), setzeTag, (r, x) => { const f = KV().anteilAusX(r, KV().MASSE, x); return f == null ? null : Math.max(0, Math.min(heuteTag, Math.round(f * 365))); });
    detailBinden(ov); sportBinden(ov, wieder);
  };

  /** Eigene Ziele eintragen (leer = kein Ziel); gespeichert wie auf der bisherigen Seite (sf.ziele), nur auf diesem Gerät. */
  function zielEdit() {
    const mine = eigene(), feld = (k, name, ein, wert) => `<label class="um-feld"><span>${esc(name)}</span><span class="um-eing"><input name="${k}" type="number" inputmode="decimal" min="0" step="any" value="${wert ? esc(wert) : ""}" placeholder="kein Ziel" aria-label="${esc(name + " in " + ein)}"><i>${esc(ein)}</i></span></label>`;
    const ov = unter("um-ziele-edit", "Ziele festlegen", `<p class="td-hinweis">Ziele für ${esc(FTXT[SD.sport].toLowerCase())} im Jahr ${esc(heute().slice(0, 4))}. Leer lassen heisst: kein Ziel.</p>
      <form class="um-form" data-um-form>${feld("h", "Zeit", "h", mine.h)}${feld("km", "Distanz", "km", mine.km)}${feld("hm", "Höhenmeter", "m", mine.hm)}
      <button type="submit" class="btn primary um-speichern">Speichern</button></form>
      <p class="td-fuss">Nur auf diesem Gerät gespeichert, nicht in den Trainingsdaten.</p>`, () => U.ziele({ behalten: true }));
    const f = ov.querySelector("[data-um-form]");
    f.onsubmit = (e) => {
      e.preventDefault();
      const all = zieleLesen(), num = (n) => { const v = +f.elements[n].value; return isNum(v) && v > 0 ? v : undefined; };
      const neu = { h: num("h"), km: num("km"), hm: num("hm") };
      if (neu.h || neu.km || neu.hm) all[SD.sport || "alle"] = neu; else delete all[SD.sport || "alle"];
      zieleSchreiben(all); U.ziele({ behalten: true });
    };
  }

  /* ------------------------------------------------------------------ Jahresstatistik und Erholung/Körper */
  const jahrWahl = (J, Y, bis) => `<div class="td-nav"><button type="button" class="td-pfeil" data-um-j="-1" aria-label="Früheres Jahr"${Y > J[0] ? "" : " disabled"}>${V6().icon("zurueck", 18)}</button>
    <span class="td-zeit" aria-live="polite">${Y}<small>${esc(bis)}</small></span>
    <button type="button" class="td-pfeil td-pfeil-vor" data-um-j="1" aria-label="Späteres Jahr"${Y < J[J.length - 1] ? "" : " disabled"}>${V6().icon("zurueck", 18)}</button></div>`;
  const jahrBinden = (ov, J, Y, wieder) => ov.querySelectorAll("[data-um-j]").forEach((b) => (b.onclick = () => { if (b.disabled) return; const i = J.indexOf(Y) + (+b.dataset.umJ); if (J[i] != null) { SD.jahr = J[i]; wieder(); } }));
  const bikeFn = () => (typeof window.bikeSys === "function" ? window.bikeSys : window.FK && window.FK.bikeSys);
  const SYSTEME = [{ k: "rennrad", label: "Rennrad" }, { k: "mtb", label: "MTB" }, { k: "indoor", label: "Indoor" }];

  /** Beschriftung unter der Sportart: Ø Puls und Leistung beziehungsweise Pace beziehungsweise CSS. */
  function extraText(z, Y, S) {
    const t = [];
    if (z.hr) t.push(`Ø ${zahl(z.hr)} bpm`);
    if (z.k === "rad" && z.watt) t.push(`Ø ${zahl(z.watt)} W`);
    else if (z.k === "lauf" && z.pace) t.push(`${mmss(z.pace)} /km`);
    else if (z.k === "schwimm" && !z.sub) {
      try {
        const FKm = window.FK, L = (UI().merged ? UI().merged("css_tests", "css") : C.D.css_tests || []).filter((c) => c && c.datum && c.datum >= S.von && c.datum <= S.bis && isNum(FKm.css(c.t400, c.t200))).sort((a, b) => a.datum.localeCompare(b.datum)).pop();
        if (L) t.push(`CSS ${L.geschaetzt ? "≈ " : ""}${mmss(FKm.css(L.t400, L.t200))} /100 m`);
      } catch (e) { /* ohne CSS-Test keine Zusatzzeile */ }
    }
    return t.join(" · ");
  }

  U.statistik = function (o) {
    if (!bereit()) return;
    o = o || {};
    if (!o.behalten) SD.o = Object.assign({}, SD.o, o.detail ? { detail: o.detail } : {});
    const J = UM().jahre(C.D.activities, heute()), Y = SD.jahr != null && J.includes(SD.jahr) ? SD.jahr : J[J.length - 1];
    SD.jahr = Y;
    const S = UM().statistik(C.D.activities, { jahr: Y, heuteISO: heute(), hrsOf: C.hrsOf, bikeSys: bikeFn(), systeme: SYSTEME });
    const wieder = () => U.statistik({ behalten: true, zurueck: o.zurueck });
    const g = S.gesamt, v = S.vor, vp = (a, b) => { const p = UM().prozent(a, b); return isNum(p) ? `${pctText(p)} gegen ${Y - 1}` : (b > 0 ? "" : `${Y - 1}: keine`); };
    const kz = [["Einheiten", String(g.n), "", vp(g.n, v.n)], ["Zeit", std(g.h), "", vp(g.h, v.h)], ["Distanz", zahl(g.km, g.km >= 100 ? 0 : 1), "km", vp(g.km, v.km)], ["Höhenmeter", zahl(g.hm), "m", vp(g.hm, v.hm)],
      ["Trainingslast", zahl(g.tl), "TL", vp(g.tl, v.tl)], ["Ø Puls", g.hr ? zahl(g.hr) : "–", g.hr ? "bpm" : "", ""]];
    const kennz = statisch(kz.map(([n, w, e, sb]) => [n, sb, w, e]));
    const vgl = (z) => (!z.vgl ? "" : z.vgl.art === "neu" ? "neu" : isNum(z.vgl.pct) ? pctText(z.vgl.pct) : "");
    const vglTitel = (z) => (!z.vgl || z.vgl.art === "neu" ? "" : `gegenüber ${Y - 1}, nach ${z.vgl.art === "km" ? "Kilometern" : "Stunden"}`);
    const sp = S.zeilen.map((z) => {
      const teile = [z.n === 1 ? "1 Einheit" : `${z.n} Einheiten`, z.km >= 0.5 ? `${zahl(z.km, z.km >= 100 ? 0 : 1)} km` : "", z.hm >= 1 ? `${zahl(z.hm)} m` : ""].filter(Boolean).join(" · "), ex = extraText(z, Y, S);
      const name = z.sub ? z.label : SPNAME[z.k];
      return `<li class="um-sz${z.sub ? " um-sub" : ""}"><span class="um-si" style="--tdc:var(${spFarbe(z.k)})" aria-hidden="true">${z.sub ? "" : V6().sportIcon(z.k, 20)}</span>
        <span class="um-sn"><b>${esc(name)}</b><small>${esc(teile)}</small>${ex ? `<small>${esc(ex)}</small>` : ""}</span>
        <span class="um-sw"><b>${esc(std(z.h))}</b>${vgl(z) ? `<small title="${esc(vglTitel(z))}">${esc(vgl(z))}</small>` : ""}</span></li>`;
    }).join("");
    const bisText = S.laufend ? `1. Januar bis ${dTag(heute())}, gegen das gleiche Datum ${Y - 1}` : `Ganzes Jahr, gegen ${Y - 1}`;
    const ov = unter("um-statistik", "Jahresstatistik", `${jahrWahl(J, Y, bisText)}${kennz}<h3 class="abschnitt">Nach Sportart</h3>${S.zeilen.length ? `<ul class="um-stat um-sport">${sp}</ul>` : `<p class="td-hinweis">In diesem Jahr gibt es keine Einheit.</p>`}
      ${zeilen([{ titel: "Erholung und Körper", sub: `Ruhepuls, HRV, Schlaf und Gewicht ${Y}`, attr: 'data-um="koerper"' }, { titel: "So wurde gerechnet", sub: "Zeit, Vergleich und Last", attr: 'data-um="rechnung"' }])}
      ${detailKnopf("t-year")}`, typeof o.zurueck === "function" ? o.zurueck : null);
    jahrBinden(ov, J, Y, wieder); detailBinden(ov);
    const k = ov.querySelector('[data-um="koerper"]'); if (k) k.onclick = () => U.koerper({ zurueck: wieder });
    const r = ov.querySelector('[data-um="rechnung"]'); if (r) r.onclick = () => statistikRechnung(S, Y, wieder);
  };

  function statistikRechnung(S, Y, zurueck) {
    const cfg = C.D.config || {}, bew = cfg.zeitbasis === "bewegung", ver = ((C.D.versions || {}).zeit || {}).v || (C.D.versions || {}).zeit || "zeit-1.0";
    const zeit = bew ? `Zeit ist die Bewegungszeit (Regel ${ver}): die Timer-Zeit ohne Halte. Beim Rad zählen ab 2 min unter 2 km/h nicht mit, auf der Rolle jede Sekunde ohne Treten, beim Laufen ab 1 min unter 1 m/s; Wandern, Skitouren und andere Aktivitäten draussen mit GPS ab 3 min ohne Strecke und Höhe (Warten am selben Ort zählt nicht). Geplante Pausen bleiben drin.${S.diffs.length ? ` Grösster Unterschied zur Timer-Zeit: ${S.diffs.slice(0, 2).map(([k, d]) => `${SPNAME[k]} ${std(d)}`).join(", ")}.` : ""}${S.ohneMv ? ` ${S.ohneMv} ${S.ohneMv === 1 ? "Einheit" : "Einheiten"} ohne Sekundenwerte ${S.ohneMv === 1 ? "zählt" : "zählen"} mit der Timer-Zeit.` : ""} Umfang, Wochenstunden und Jahresvergleich zählen seit 3.11.2026 die Bewegungszeit; die Trainingslast bleibt unverändert.`
      : "Die Seite rechnet Umfang und Last mit der Timer-Zeit, bis du die Umstellung auf die Bewegungszeit freigibst.";
    unter("um-statistik-rechnung", "So wurde gerechnet", absaetze([["Zeit", zeit],
      ["Vergleich mit dem Vorjahr", `Das Jahr zählt ${S.laufend ? "bis heute und wird mit dem gleichen Datum des Vorjahrs verglichen" : "ganz und wird mit dem Jahr davor verglichen"}. Verglichen wird nach Kilometern, wenn beide Jahre mindestens 20 km in der Sportart haben, sonst nach Stunden (ab 3 h im Vorjahr); «neu» heisst: dieses Jahr mindestens 3 h, im Vorjahr zu wenig. Die Zeile «Zeit» oben vergleicht immer nach Stunden.`],
      ["Rad, Puls, Leistung", "Das Rad ist nach Rennrad, MTB und Indoor aufgeteilt. Ø Puls und Ø Leistung sind nach Dauer gewichtet und zählen nur Einheiten mit Wert. Beim Laufen steht das Tempo aus Dauer und Strecke, beim Schwimmen der jüngste CSS-Test des Jahres."],
      ["Trainingslast", "Last in TL je Einheit, wie in Fitness und Ermüdung; Krafttraining zählt mit."]]) + `<p class="td-fuss">Blatt ${esc(UM().VERSION)}.</p>`, zurueck);
  }

  U.koerper = function (o) {
    if (!bereit()) return;
    o = o || {};
    const J = UM().jahre(C.D.activities, heute()), Y = SD.jahr != null && J.includes(SD.jahr) ? SD.jahr : J[J.length - 1];
    SD.jahr = Y;
    const K = UM().koerper(C.D.days, C.weights ? C.weights() : [], Y, heute()), wieder = () => U.koerper({ zurueck: o.zurueck });
    const zl = [["Ruhepuls", K.rhr ? zahl(K.rhr.v) : "–", K.rhr ? "bpm" : "", K.rhr ? `Ø aus ${K.rhr.n} Tagen` : ""], ["HRV", K.hrv ? zahl(K.hrv.v) : "–", K.hrv ? "ms" : "", K.hrv ? `Ø aus ${K.hrv.n} Tagen` : ""],
      ["Schlaf", K.schlaf ? std(K.schlaf.v) : "–", "", K.schlaf ? `Ø aus ${K.schlaf.n} Tagen` : ""], ["Gewicht", K.gewicht ? zahl(K.gewicht.v, 1) : "–", K.gewicht ? "kg" : "", K.gewicht ? `Ø aus ${K.gewicht.n} Messungen` : ""]];
    const spaet = K.erster && K.erster > K.von;
    const ov = unter("um-koerper", "Erholung und Körper", `${jahrWahl(J, Y, Y === +heute().slice(0, 4) ? `1. Januar bis ${dTag(heute())}` : "Ganzes Jahr")}
      ${statisch(zl.map(([n, w, e, sb]) => [n, sb, w, e]))}
      ${spaet ? `<p class="td-hinweis">Ruhepuls, HRV und Schlaf liegen bisher ab ${esc(dCH(K.erster))} vor. Die älteren Werte holt das nächtliche Update nach und nach von Garmin.</p>` : ""}
      ${detailKnopf("y-kv2")}`, typeof o.zurueck === "function" ? o.zurueck : null);
    jahrBinden(ov, J, Y, wieder); detailBinden(ov);
  };

  /* ------------------------------------------------------------------ Jahre im Vergleich */
  U.jahre = function (o) {
    if (!bereit()) return;
    o = o || {};
    const JV = UM().jahreVergleich(C.D.activities, C.hrsOf, heute(), SD.jvM, SD.jvBis), n = JV.jahre.length, SP = UM().JAHR_SPORTEN;
    const sel = isNum(SD.jvSel) && SD.jvSel < n ? SD.jvSel : n - 1;
    const wieder = () => U.jahre({ behalten: true });
    const sk = AB().skala(JV.max), fm = (v) => (SD.jvM === "h" ? `${zahl(v)} h` : zahl(v)), sporten = SP.filter((k) => JV.jahre.some((j) => j.je[k] > 0));
    const kz = JV.jahre.slice().reverse().map((j, r) => ({ name: String(j.jahr), sub: j.teilweise ? `bis ${dTag(heute())}` : "ganzes Jahr", gross: SD.jvM === "h" ? std(j.summe) : zahl(j.summe), einheit: SD.jvM === "h" ? "" : SD.jvM === "km" ? "km" : "m", aktiv: n - 1 - r === sel, attr: `data-um-y="${n - 1 - r}"` }));
    const ov = unter("um-jahre", "Jahre im Vergleich", `${AB().seg(UM().METRIKEN.map((m) => [m[0], m[1]]), SD.jvM, { attr: "data-um-jm", label: "Messgrösse" })}
      ${AB().seg([["ganz", "Ganzes Jahr"], ["bis", `Bis ${dTag(heute())}`]], SD.jvBis ? "bis" : "ganz", { attr: "data-um-jb", label: "Zeitraum" })}
      ${JV.max > 0 ? `<div class="um-breit">${AB().saeulen({ spalten: JV.jahre.map((j) => ({ teile: SP.map((k) => j.je[k]) })), farben: SP.map(spFarbe), max: sk.max, schritte: sk.schritte, achse: JV.jahre.map((_, i) => i), achseText: (i) => String(JV.jahre[i].jahr), sel, fmt: fm,
        aria: `Umfang je Jahr nach Sportart; ziehen oder Pfeiltasten wählt ein Jahr` })}</div>
        <ul class="um-leg um-leg-sp">${sporten.map((k) => `<li><span class="um-kl" style="background:var(${spFarbe(k)})" aria-hidden="true"></span><span>${esc(SPNAME[k])}</span></li>`).join("")}</ul>
        ${AB().kz(kz)}` : `<p class="td-hinweis">Noch keine Einheiten.</p>`}
      ${detailKnopf("c-years")}
      <p class="td-fuss">${SD.jvM === "h" ? (C.D.config && C.D.config.zeitbasis === "bewegung" ? "Zeit = Bewegungszeit" : "Zeit = Timer-Zeit") : "Summe der Einheiten"}; das laufende Jahr zählt bis heute.</p>`, menue);
    ov.querySelectorAll("[data-um-jm]").forEach((b) => (b.onclick = () => { SD.jvM = b.dataset.umJm; wieder(); }));
    ov.querySelectorAll("[data-um-jb]").forEach((b) => (b.onclick = () => { SD.jvBis = b.dataset.umJb === "bis"; wieder(); }));
    const waehle = (j) => {   // an Ort und Stelle (die Fläche bleibt stehen, sonst bräche das Ziehen ab)
      SD.jvSel = j; const s = j == null ? n - 1 : j;
      ov.querySelectorAll(".ab-col").forEach((c, i) => c.classList.toggle("ab-sel", i === s));
      ov.querySelectorAll("[data-um-y]").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.umY === s)));
    };
    ov.querySelectorAll("[data-um-y]").forEach((b) => (b.onclick = () => waehle(+b.dataset.umY)));
    zeiger(ov.querySelector(".ab-plot"), n, () => (isNum(SD.jvSel) ? SD.jvSel : null), waehle);
    detailBinden(ov);
  };
})();
