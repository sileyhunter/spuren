/* V9.99.53 koerper-blatt-1.0 – Blätter «Körper und Energie» (Silas 13.12.2026: «kannst du eieter machen?», Etappe 14a; Entscheidung 11 aus `claude/entscheidungen-enduco-10-12-analyse.md`; Aufbau nach den enduco-Bildern, eigene Worte).
   Hauptblatt: vier Zeilen mit › (Gewicht, Energiebilanz, Makros, Protein und Kohlenhydrate pro kg). Gewicht: Zeitraum 1 M / 3 M / 6 M / 1 J als Schalter (statt Auswahlfeld), Kennzahlzeilen, Kurve
   mit 7-Tage-Schnitt und Messpunkten (js/kurve.js), Auswahl per Zeiger, Finger oder Pfeiltasten. Energiebilanz: 7 / 28 / 90 Tage, die Kennzahlzeilen (Bilanz, Gegessen, Verbraucht) wählen die Kurve.
   Makros: Schnitt der letzten 7 oder 28 Tage mit Balken der Energieanteile. Protein und Kohlenhydrate pro kg: je Tag mit Urteil gegen die Richtwerte.
   Dieselben Zahlen wie die bisherige Seite «Körper»; «Alle Details ansehen» führt dorthin, damit nichts verloren geht. Rechnung: js/koerper.js. Eigenes SVG, kein Chart.js; Farben nur über Variablen. */
(function () {
  "use strict";
  const U = (window.KOUI = window.KOUI || {});
  const UI = () => window.V5UI, KO = () => window.KO, KV = () => window.KV, AB = () => window.AB, V6 = () => window.V6, V59 = () => window.V59;
  const isNum = (x) => typeof x === "number" && isFinite(x);
  let C = null;
  const bereit = () => { C = UI() && UI().C; return !!(C && C.D && typeof C.weights === "function" && KO() && KV() && AB() && V6() && V59()); };
  const heute = () => C.iso(C.today);
  const esc = (s) => AB().esc(s);
  const zahl = (x, n) => AB().zahl(x, n);
  /** Feste Dezimalstellen («4,0» statt «4»), damit Werte in einer Liste gleich lang aussehen; AB.zahl lässt nachlaufende Nullen weg. */
  const fix = (x, n) => { const t = AB().zahl(x, n); return isNum(x) && n > 0 && !t.includes(",") ? `${t},${"0".repeat(n)}` : t; };
  const vz = (x, n) => (isNum(x) ? `${x > 0 && Math.round(Math.abs(x) * Math.pow(10, n || 0)) ? "+" : ""}${fix(x, n)}` : "–");
  const pfeil = () => V6().icon("zurueck", 16);
  const zeilen = (z) => AB().zeilen(z, pfeil());
  const SD = { gz: "3M", ez: "28T", mz: "7T", reihe: "bilanz", gsel: null, esel: null, o: {} };   // bleibt beim Wechsel zwischen den Blättern erhalten

  function daten() { return { days: C.D.days || [], ws: C.weights(), acts: C.D.activities || [] }; }

  function unter(art, titel, inner, zurueckFn) {
    const ov = V59().blatt(art, `<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">${esc(titel)}</h2></div>
      <div class="td-wrap ab-wrap ko-wrap">${inner}</div>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${V6().icon("zurueck", 22)}</button></div>`);
    if (ov && typeof zurueckFn === "function") { const z = ov.querySelector(".btn-zurueck"); if (z) z.onclick = zurueckFn; }
    return ov;
  }
  const statisch = (z) => `<ul class="um-stat ra-stat">${z.map((x) => `<li${x.farbe ? ` style="--kzc:var(${esc(x.farbe)})"` : ""}><span class="um-sn"><b>${x.farbe ? `<i class="ab-punkt" aria-hidden="true"></i>` : ""}${esc(x.name)}</b>${x.sub ? `<small>${esc(x.sub)}</small>` : ""}</span>`
    + `<span class="um-sw"><b>${esc(x.wert)}</b>${x.einheit ? `<i>${esc(x.einheit)}</i>` : ""}</span></li>`).join("")}</ul>`;
  const detailKnopf = () => (typeof SD.o.detail === "function" ? `<button type="button" class="btn td-detail" data-ko-detail>Alle Details ansehen</button>` : "");
  const detailBinden = (ov) => ov.querySelectorAll("[data-ko-detail]").forEach((b) => (b.onclick = () => { V59().schliessen(); SD.o.detail(); }));
  const haupt = () => U.blatt({ behalten: true });
  const datum = (iso, wie) => KO().datum(iso, wie);

  /** Zeiger auf der Kurve: Maus wählt beim Drücken; Finger erst nach waagrechtem Ziehen (> 5 px) oder beim Tippen – ein senkrechtes Wischen scrollt das Blatt und wählt nichts. */
  function zeiger(box, h) {
    let drag = false, start = null;
    box.addEventListener("pointerdown", (e) => {
      drag = true; start = { x: e.clientX, touch: e.pointerType === "touch", bewegt: false };
      try { box.setPointerCapture(e.pointerId); } catch (err) { /* ohne Capture geht es auch */ }
      if (!start.touch) h.pick(e.clientX);
    });
    box.addEventListener("pointermove", (e) => {
      if (!drag) return;
      if (start && start.touch && !start.bewegt) { if (Math.abs(e.clientX - start.x) < 5) return; start.bewegt = true; }
      h.pick(e.clientX);
    });
    box.addEventListener("pointerup", (e) => { if (drag && start && start.touch && !start.bewegt) h.pick(e.clientX); drag = false; start = null; });
    box.addEventListener("pointercancel", () => { drag = false; start = null; });
    box.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && !(e.key === "Escape" && h.hatAuswahl())) return;   // Esc ohne Auswahl schliesst wie überall das Blatt
      e.preventDefault();
      if (e.key === "Escape") { e.stopPropagation(); h.esc(); return; }
      h.step(e.key === "ArrowLeft" ? -1 : 1);
    });
  }

  /** Kurve mit Auswahl in ein Feld zeichnen und bedienbar machen. o = { box, info, von, bis, skala, fmt, linie, punkte, art, hlinien, marke, aria, karte(punkt) → HTML, leer, hilfe, get, set } */
  function kurve(o) {
    const K = KV(), lage = K.lage({ von: o.von, bis: o.bis, skala: o.skala, punkte: o.punkte }), pts = lage.pts;
    const malen = () => {
      if (!pts.length) { o.box.innerHTML = `<p class="td-hinweis">${esc(o.leer)}</p>`; o.box.removeAttribute("tabindex"); o.info.innerHTML = ""; return; }
      const i = o.get(), sel = i != null && pts[i] ? pts[i] : null;
      o.box.innerHTML = K.svg({ von: o.von, bis: o.bis, skala: o.skala, fmt: o.fmt, linie: o.linie, punkte: o.punkte.map((p) => Object.assign({}, p, { art: o.art })), hlinien: o.hlinien || [], marke: sel ? Object.assign({}, o.marke, { text: "" }) : o.marke,
        sel: sel ? { iso: sel.iso, v: sel.v } : null, aria: o.aria });
      o.info.innerHTML = sel ? o.karte(sel) : `<p class="td-hinweis">${esc(o.hilfe)}</p>`;
    };
    const wahl = (i) => { o.set(i); malen(); };
    malen();
    if (pts.length) zeiger(o.box, {
      pick: (x) => { const rect = o.box.querySelector("svg").getBoundingClientRect(), f = K.anteilAusX(rect, lage.M, x), i = K.naechster(pts, f); if (i != null && i !== o.get()) wahl(i); },
      step: (d) => { const g = o.get(); wahl(Math.max(0, Math.min(pts.length - 1, (g != null ? g : d < 0 ? pts.length : -1) + d))); },
      esc: () => wahl(null), hatAuswahl: () => o.get() != null,
    });
    return { pts, malen };
  }

  /* ------------------------------------------------------------------ Hauptblatt */
  U.blatt = function (o) {
    if (!bereit()) return;
    o = o || {};
    if (!o.behalten) SD.o = o;
    const d = daten(), t = heute(), k = KO();
    const z = k.zeilen({ gewicht: k.gewicht(d.ws, t, "3M"), energie: k.energie(d.days, t, "28T"), makros: k.makros(d.days, d.ws, t, "7T"), prokg: k.proKg(d.days, d.ws, d.acts, t) });
    const rows = [
      { titel: "Gewicht", sub: z.gewicht ? `Letzte Messung ${datum(z.gewicht.am)}${isNum(z.gewicht.a7) ? ` · Schnitt 7 Tage ${fix(z.gewicht.a7, 1)} kg` : ""}` : "Noch keine Messung", rechts: z.gewicht ? `${fix(z.gewicht.letzt, 1)} kg` : "", attr: 'data-ko="gewicht"' },
      { titel: "Energiebilanz", sub: z.energie ? `Gegessen gegen verbraucht · Schnitt von ${z.energie.n} Tagen` : "Kein Tag mit Ernährungsprotokoll in den letzten 28 Tagen", rechts: z.energie ? `${vz(z.energie.bilanz, 0)} kcal` : "", attr: 'data-ko="energie"' },
      { titel: "Makros", sub: z.makros ? "Protein, Kohlenhydrate und Fett, Schnitt der letzten 7 Tage" : "Kein Tag mit Ernährungsprotokoll in den letzten 7 Tagen", rechts: z.makros && isNum(z.makros.proteinProKg) ? `${fix(z.makros.proteinProKg, 1)} g/kg` : "", attr: 'data-ko="makros"' },
      { titel: "Protein und Kohlenhydrate pro kg", sub: z.prokg ? `Protein ab 1,4 g/kg an ${z.prokg.proteinImBereich} von ${z.prokg.n} Tagen` : "Kein Tag mit Ernährungsprotokoll in den letzten 6 Wochen", rechts: z.prokg ? `${zahl(100 * z.prokg.proteinImBereich / z.prokg.n, 0)} %` : "", attr: 'data-ko="prokg"' }];
    const ov = unter("koerper-haupt", "Körper und Energie", `<p class="td-hinweis">Gewicht und Ernährung aus deinen Garmin-Daten. Tippe eine Zeile an.</p>${zeilen(rows)}${detailKnopf()}`, null);
    const a = (key, f) => { const e = ov.querySelector(`[data-ko="${key}"]`); if (e) e.onclick = f; };
    a("gewicht", () => U.gewicht()); a("energie", () => U.energie()); a("makros", () => U.makros()); a("prokg", () => U.proKg());
    detailBinden(ov);
  };

  /* ------------------------------------------------------------------ Gewicht */
  U.gewicht = function () {
    if (!bereit()) return;
    const k = KO(), d = daten(), G = k.gewicht(d.ws, heute(), SD.gz);
    const kz = [
      { name: "Letzte Messung", sub: G.letzte ? datum(G.letzte.iso, "jahr") : "", wert: G.letzte ? fix(G.letzte.kg, 1) : "–", einheit: G.letzte ? "kg" : "" },
      { name: "Schnitt 7 Tage", sub: "Morgenmessungen der letzten Woche", wert: isNum(G.a7) ? fix(G.a7, 1) : "–", einheit: isNum(G.a7) ? "kg" : "" },
      { name: "Gegenüber vor 30 Tagen", sub: isNum(G.a7p) ? `Schnitt damals ${fix(G.a7p, 1)} kg` : "Zu wenig Messungen damals", wert: vz(G.d30, 1), einheit: isNum(G.d30) ? "kg" : "" }];
    const ov = unter("koerper-gewicht", "Gewicht", `<p class="td-hinweis">Morgens nüchtern. Linie = Schnitt der letzten 7 Tage, Punkte = Einzelmessungen.</p>
      ${AB().seg(k.ZR_GEWICHT, SD.gz, { attr: "data-ko-gz", label: "Zeitraum" })}
      ${statisch(kz)}
      <div class="en-plot ko-plot" data-ko-plot tabindex="0"></div>
      <div class="en-leg" aria-hidden="true"><span><i class="kv-leg kv-leg-an"></i>Schnitt 7 Tage</span><span><i class="kv-leg kv-leg-ref"></i>Messung</span></div>
      <div class="en-auswahl" data-ko-auswahl aria-live="polite"></div>
      <p class="td-fuss">Trag dein Morgengewicht wie gewohnt in Garmin ein. Die Seite übernimmt es jede Nacht. Gibt es zwei Messungen am gleichen Tag, zählt die vom Morgen.</p>${detailKnopf()}`, haupt);
    const letzter = G.punkte.length ? G.punkte[G.punkte.length - 1] : null;
    kurve({ box: ov.querySelector("[data-ko-plot]"), info: ov.querySelector("[data-ko-auswahl]"), von: G.von, bis: G.bis, skala: G.skala, fmt: (v) => fix(v, 1), linie: G.linie, punkte: G.punkte, art: "ref",
      marke: letzter ? { iso: letzter.iso, v: letzter.v, text: fix(letzter.v, 1) } : null, aria: `Gewicht über die Zeit, ${G.punkte.length} Messungen; ziehen oder Pfeiltasten wählt eine Messung`,
      leer: "In diesem Zeitraum gibt es keine Messung.", hilfe: "Tippe auf die Kurve oder zieh darüber: Datum, Gewicht und Schnitt der Woche.",
      karte: (p) => { const s = G.schnittAm(p.iso); return `<div class="en-karte"><b>${esc(datum(p.iso, "wt"))}</b><span class="en-wert">${esc(fix(p.v, 1))}<i>kg</i></span><small>${isNum(s) ? `Schnitt 7 Tage ${esc(fix(s, 1))} kg` : ""}</small></div>`; },
      get: () => SD.gsel, set: (i) => { SD.gsel = i; } });
    ov.querySelectorAll("[data-ko-gz]").forEach((b) => (b.onclick = () => { SD.gz = b.dataset.koGz; SD.gsel = null; U.gewicht(); }));
    detailBinden(ov);
  };

  /* ------------------------------------------------------------------ Energiebilanz */
  U.energie = function () {
    if (!bereit()) return;
    const k = KO(), d = daten(), E = k.energie(d.days, heute(), SD.ez), R = E.reihen[SD.reihe] || E.reihen.bilanz, key = E.reihen[SD.reihe] ? SD.reihe : "bilanz";
    const kzr = k.REIHEN.map(([r, name, farbe]) => { const s = E.reihen[r]; return { name, sub: s.punkte.length ? `Schnitt von ${s.punkte.length} Tagen` : "Keine Werte", gross: isNum(s.schnitt) ? (r === "bilanz" ? vz(s.schnitt, 0) : zahl(s.schnitt, 0)) : "–", einheit: isNum(s.schnitt) ? "kcal" : "", aktiv: key === r, farbe, attr: `data-ko-reihe="${r}"` }; });
    const ov = unter("koerper-energie", "Energiebilanz", `<p class="td-hinweis">Gegessen gegen verbraucht, je Tag mit Ernährungsprotokoll. Die Zeilen wählen die Kurve.</p>
      ${AB().seg(k.ZR_ENERGIE, SD.ez, { attr: "data-ko-ez", label: "Zeitraum" })}
      ${AB().kz(kzr)}
      <div class="en-plot ko-plot" data-ko-plot tabindex="0"></div>
      <div class="en-auswahl" data-ko-auswahl aria-live="polite"></div>
      <p class="td-fuss">Gegessen und verbraucht kommen aus Garmin. Der heutige Tag ist erst am Abend vollständig; eine negative Bilanz heisst: weniger gegessen als verbraucht.</p>${detailKnopf()}`, haupt);
    const tag = (iso) => E.tage.find((x) => x.iso === iso), letzter = R.punkte.length ? R.punkte[R.punkte.length - 1] : null;
    kurve({ box: ov.querySelector("[data-ko-plot]"), info: ov.querySelector("[data-ko-auswahl]"), von: E.von, bis: E.bis, skala: R.skala, fmt: (v) => zahl(v, 0), linie: R.punkte, punkte: R.punkte, art: "an",
      hlinien: key === "bilanz" ? [{ von: E.von, bis: E.bis, v: 0, klasse: "kv-h-ref" }] : [], marke: letzter ? { iso: letzter.iso, v: letzter.v, text: key === "bilanz" ? vz(letzter.v, 0) : zahl(letzter.v, 0) } : null,
      aria: `${key === "bilanz" ? "Energiebilanz" : key === "gegessen" ? "Gegessene Energie" : "Verbrauchte Energie"} über die Zeit, ${R.punkte.length} Tage; ziehen oder Pfeiltasten wählt einen Tag`,
      leer: "In diesem Zeitraum gibt es keinen Tag mit Ernährungsprotokoll.", hilfe: "Tippe auf die Kurve oder zieh darüber: Datum, gegessen, verbraucht und Bilanz.",
      karte: (p) => { const x = tag(p.iso) || {}; return `<div class="en-karte"><b>${esc(datum(p.iso, "wt"))}</b><span class="en-wert">${esc(key === "bilanz" ? vz(p.v, 0) : zahl(p.v, 0))}<i>kcal</i></span><small>Gegessen ${esc(zahl(x.gegessen, 0))} · Verbraucht ${esc(zahl(x.verbraucht, 0))} · Bilanz ${esc(vz(x.bilanz, 0))} kcal</small></div>`; },
      get: () => SD.esel, set: (i) => { SD.esel = i; } });
    ov.querySelectorAll("[data-ko-ez]").forEach((b) => (b.onclick = () => { SD.ez = b.dataset.koEz; SD.esel = null; U.energie(); }));
    ov.querySelectorAll("[data-ko-reihe]").forEach((b) => (b.onclick = () => { SD.reihe = b.dataset.koReihe; SD.esel = null; U.energie(); }));
    detailBinden(ov);
  };

  /* ------------------------------------------------------------------ Makros */
  U.makros = function () {
    if (!bereit()) return;
    const k = KO(), d = daten(), M = k.makros(d.days, d.ws, heute(), SD.mz);
    let inner;
    if (!M.n) inner = `<p class="td-hinweis">In diesem Zeitraum gibt es keinen Tag mit Ernährungsprotokoll.</p>`;
    else {
      const sub = (key) => { const a = M.anteil[key]; return `${key === "protein" && isNum(M.proteinProKg) ? `${fix(M.proteinProKg, 1)} g pro kg · ` : ""}${a != null ? `${a} % der Energie` : ""}`; };
      inner = `<p class="td-hinweis">Schnitt je Tag über ${M.n} ${M.n === 1 ? "Tag" : "Tage"} mit Ernährungsprotokoll.</p>
        ${AB().zonenbalken(M.teile.map((t) => ({ pct: t.pct, farbe: t.farbe, name: t.name })), `Energieanteile: ${M.teile.map((t) => `${t.name} ${M.anteil[t.key]} %`).join(", ")}`)}
        ${statisch(M.teile.map((t) => ({ name: t.name, sub: sub(t.key), wert: zahl(t.g, 0), einheit: "g", farbe: t.farbe })))}
        <p class="td-fuss">Energieanteile gerechnet mit 4 kcal je g Protein und Kohlenhydrate und 9 kcal je g Fett. Protein pro kg mit dem letzten Gewicht.</p>`;
    }
    const ov = unter("koerper-makros", "Makros", `${AB().seg(k.ZR_MAKROS, SD.mz, { attr: "data-ko-mz", label: "Zeitraum" })}${inner}${detailKnopf()}`, haupt);
    ov.querySelectorAll("[data-ko-mz]").forEach((b) => (b.onclick = () => { SD.mz = b.dataset.koMz; U.makros(); }));
    detailBinden(ov);
  };

  /* ------------------------------------------------------------------ Protein und Kohlenhydrate pro kg */
  U.proKg = function () {
    if (!bereit()) return;
    const k = KO(), d = daten(), P = k.proKg(d.days, d.ws, d.acts, heute()), Z = window.ZEIT;
    const std = (h) => (h > 0 && Z && Z.std ? Z.std(h) : "kein Training");
    const chip = (u) => (u ? AB().chip(u, k.ton(u)) : "");
    const chipP = (u) => (u ? AB().chip(u === "im Bereich" ? "erreicht" : u, k.ton(u)) : "");   // protein-ab-1-4-1.0: Protein ist ab 1,4 g/kg erreicht, mehr ist nicht daneben
    const kopf = P.n ? `<p class="td-hinweis">${P.n} Tage mit Protokoll in den letzten 6 Wochen. Protein ab ${fix(k.PROTEIN_MIN, 1)} g/kg (mehr gilt auch als erreicht) an ${P.proteinImBereich} von ${P.n} Tagen, Kohlenhydrate im Richtbereich für den Trainingsumfang an ${P.khImBereich} von ${P.mitKh} Tagen.</p>` : `<p class="td-hinweis">Kein Tag mit Ernährungsprotokoll in den letzten 6 Wochen.</p>`;
    const rows = P.tage.map((x) => `<li class="ko-tag"><span class="ko-d"><b>${esc(datum(x.iso, "wt"))}</b><small>${esc(std(x.stunden))} · Richtwert Kohlenhydrate ${x.band[0]}–${x.band[1]} g/kg</small></span>
      <span class="ko-v"><span>Kohlenhydrate <b>${esc(fix(x.kh, 1))}</b> ${chip(x.khUrteil)}</span><span>Protein <b>${esc(fix(x.p, 1))}</b> ${chipP(x.pUrteil)}</span></span></li>`).join("");
    const ov = unter("koerper-prokg", "Protein und Kohlenhydrate pro kg", `${kopf}${rows ? `<ul class="ko-tage">${rows}</ul>` : ""}
      <p class="td-fuss">Werte in g pro kg Körpergewicht, nur Tage mit vollständigem Garmin-Ernährungsprotokoll. Richtwerte: Thomas et al. 2016 (IOC/ACSM) für Kohlenhydrate je Trainingsumfang, Jäger et al. 2017 (ISSN) für Protein – Orientierung, keine Diätvorgabe.</p>${detailKnopf()}`, haupt);
    detailBinden(ov);
  };
})();
