/* V9.99.33 laktat-blatt-1.0 – Blätter «Laktat und Schwellen» (Silas 11.12.2026: «du kannst weitermachen», Etappe 8; Entscheidungen 1 und 4 aus `claude/entscheidungen-enduco-10-12-analyse.md`; Aufbau nach den enduco-Bildern, eigene Worte).
   Geöffnet aus der Analyse-Karte «Laktat und Schwellen». Hauptblatt: Rad/Laufen, LT1 und LT2 als Zeilen (Zonengrenzen des gültigen Profils, dieselben Zahlen wie die Karte), Kurve mit den Stufentests, den Schwellenbändern und den
   Einzelmessungen (eigenes SVG, kein Chart.js), darunter Zeilen zu Zonen, Tests, Einzelmessungen und Einordnung. Zonenblatt: Puls/Leistung bzw. Pace, Balken und fünf Zonen. Messblatt: grosse Zahl, drei Werte, «In dieser Einheit»,
   «Alle Angaben und Quelle». Listenblätter für Tests und Einzelmessungen. «Alle Details ansehen» führt zur bisherigen Seite (Prüftabelle «Zonen nach Puls», Zonen-Vorschlag, Testbibliothek mit «Test bestätigen», Testzentrum, Kurzchecks),
   damit nichts verloren geht. Rechnung: js/laktat.js. Nur Darstellung: nichts davon ändert Zonen, Tests oder Pläne. */
(function () {
  "use strict";
  const U = (window.LAUI = window.LAUI || {});
  const UI = () => window.V5UI, LA = () => window.LA, AB = () => window.AB, V6 = () => window.V6, V59 = () => window.V59, FK = () => window.FK;
  const isNum = (x) => typeof x === "number" && isFinite(x);
  let C = null;
  const bereit = () => { C = UI() && UI().C; return !!(C && C.D && LA() && AB() && FK() && V6() && V59() && window.ZEIT); };
  const heute = () => C.iso(C.today);
  const esc = (s) => AB().esc(s);
  const NAMEN = { rad: "Rad", lauf: "Laufen" };
  const TFARBEN = ["--sleep", "--c7-6", "--fg", "--tb-grau", "--c7-4"];   // Linienfarben der Tests, je Test in der Reihenfolge; bewusst nicht die Farben der Bänder (--lt1, --lt2)
  const ZFARBEN = ["--zc-z1", "--zc-z2", "--zc-z3", "--zc-z4", "--zc-z5"];
  const ST = { sp: "rad", sel: null, shown: null, zm: "puls", o: {} };   // bleibt beim Wechsel zwischen den Blättern erhalten

  const fmtL = (x) => LA().zahl(x, 1);
  const pfeil = () => V6().icon("zurueck", 16);
  const zeilen = (z) => AB().zeilen(z, pfeil());
  const L = () => FK().lactateData(C.D);

  /** Blatt mit Titel, Inhalt und Zurück-Knopf (zurueckFn). */
  /** V9.99.107 (Befund 9 und 11, enduco 098/106): die Blätter aus dem Profil tragen ein Symbol über dem Titel (nur wenn aus dem Profil geöffnet, ST.profil). */
  const PROFIL_SYMBOL = { "laktat-zonen": "tacho", "laktat-metriken": "analyse", "laktat-hf": "herz" };
  function unter(art, titel, inner, zurueckFn, fuss) {
    const sym = ST.profil && PROFIL_SYMBOL[art] ? V6().icon(PROFIL_SYMBOL[art], 32) : "";
    const ov = V59().blatt(art, `<div class="blatt-titel">${sym}<h2 id="v59-ov-h" tabindex="-1">${esc(titel)}</h2></div>
      <div class="td-wrap ab-wrap la-wrap">${inner}</div>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${V6().icon("zurueck", 22)}</button>${fuss || ""}</div>`);
    const z = ov.querySelector(".btn-zurueck"); if (z) z.onclick = zurueckFn;
    return ov;
  }
  const haupt = () => U.blatt(Object.assign({}, ST.o, { behalten: true }));
  /** Feste Zeile (nicht antippbar): Name, Zusatz, Wert. */
  const zk = (name, sub, gross, einheit, farbe, vor) => `<li><div class="td-kz ab-kz la-zk"${farbe ? ` style="--kzc:var(${esc(farbe)})"` : ""}><b class="td-kn">${farbe ? `<i class="ab-punkt" aria-hidden="true"></i>` : ""}${esc(name)}</b>`
    + `<small class="td-pw">${esc(sub || "")}</small><span class="td-kw">${vor ? `<i class="la-vor">${esc(vor)}</i>` : ""}<b>${esc(gross)}</b>${einheit ? `<i>${esc(einheit)}</i>` : ""}</span></div></li>`;
  const zkListe = (inner) => `<ul class="td-kz-liste ab-kz-liste">${inner}</ul>`;
  const statusChip = (s) => AB().chip(s === "vorschau" ? "Vorschau" : s || "offen", LA().statusTon(s));
  const wertText = (x, sport) => { const w = LA().wert(x, sport); return { gross: w.text, einheit: w.einheit }; };
  const attrRef = (r) => (r.k === "einzel" ? `data-la-k="einzel" data-la-id="${esc(r.id)}"` : `data-la-k="stufe" data-la-t="${esc(r.t)}" data-la-nr="${r.nr}"`);
  const refAus = (el) => (el.dataset.laK === "einzel" ? { k: "einzel", id: el.dataset.laId } : { k: "stufe", t: el.dataset.laT, nr: +el.dataset.laNr });

  /* ------------------------------------------------------------------ Kurve (eigenes SVG) */
  const VB = { w: 340, h: 196, x0: 8, x1: 298, y0: 10, y1: 166 };
  function kurveSVG(K, sel, name) {
    if (!K) return "";
    const px = (f) => VB.x0 + f * (VB.x1 - VB.x0), py = (f) => VB.y1 - f * (VB.y1 - VB.y0), r1 = (v) => v.toFixed(1);
    const grid = K.yt.map((t) => `<line class="la-g" x1="${VB.x0}" x2="${VB.x1}" y1="${r1(py(t.f))}" y2="${r1(py(t.f))}"/><text class="la-yl" x="${VB.x1 + 6}" y="${r1(py(t.f) + 4)}">${esc(t.text)}</text>`).join("");
    const xl = K.xt.map((t, i) => `<text class="la-xl" x="${r1(px(t.f))}" y="${VB.y1 + 18}" text-anchor="${i === 0 ? "start" : i === K.xt.length - 1 ? "end" : "middle"}">${esc(t.text)}</text>`).join("");
    const baender = K.baender.map((b, i) => {
      const x0 = px(b.f0), x1 = px(b.f1), w = Math.max(3, x1 - x0), an = sel === b.which;
      const nahe = i > 0 && Math.abs(x0 - px(K.baender[i - 1].f0)) < 34;
      return `<g><rect class="la-band la-band-${b.which}${an ? " la-an" : ""}" x="${r1(x0)}" y="${VB.y0}" width="${r1(w)}" height="${VB.y1 - VB.y0}"/>`
        + `<line class="la-edge la-edge-${b.which}" x1="${r1(x0)}" x2="${r1(x0)}" y1="${VB.y0}" y2="${VB.y1}"/><line class="la-edge la-edge-${b.which}" x1="${r1(x0 + w)}" x2="${r1(x0 + w)}" y1="${VB.y0}" y2="${VB.y1}"/>`
        + `<text class="la-bl la-bl-${b.which}" x="${r1(Math.min(x0 + 4, VB.x1 - 24))}" y="${VB.y0 + 12 + (nahe ? 13 : 0)}">${b.which === "lt1" ? "LT1" : "LT2"}</text></g>`;
    }).join("");
    const linien = K.reihen.map((r, i) => {
      const f = TFARBEN[(r.idx != null ? r.idx : i) % TFARBEN.length], pts = r.punkte.map((p) => `${r1(px(p.fx))},${r1(py(p.fy))}`).join(" ");
      return `<g style="--tc:var(${f})"><polyline class="la-line" points="${pts}"/>${r.punkte.map((p) => `<circle class="la-dot" cx="${r1(px(p.fx))}" cy="${r1(py(p.fy))}" r="4"/>`).join("")}</g>`;
    }).join("");
    const raute = (p) => { const x = px(p.fx), y = py(p.fy); return `<path class="la-raute" d="M${r1(x)} ${r1(y - 6.5)}L${r1(x + 6.5)} ${r1(y)}L${r1(x)} ${r1(y + 6.5)}L${r1(x - 6.5)} ${r1(y)}Z"/>`; };
    const hit = (p, txt) => `<circle class="la-hit" cx="${r1(px(p.fx))}" cy="${r1(py(p.fy))}" r="13" tabindex="0" role="button" aria-label="${esc(txt)}" ${attrRef(p.ref)}/>`;
    const sport = K.sport;
    const hits = K.reihen.map((r) => r.punkte.map((p) => hit(p, `Stufe ${p.ref.nr}: ${fmtL(p.la)} mmol/l bei ${LA().wert(p.x, sport).text} ${LA().wert(p.x, sport).einheit}`)).join("")).join("")
      + K.einzel.map((p) => hit(p, `Einzelmessung: ${fmtL(p.la)} mmol/l bei ${LA().wert(p.x, sport).text} ${LA().wert(p.x, sport).einheit}`)).join("");
    return `<svg class="la-svg" viewBox="0 0 ${VB.w} ${VB.h}" role="group" aria-label="${esc(name)}">${grid}${baender}${linien}${K.einzel.map(raute).join("")}${xl}${hits}</svg>
      <p class="la-achse"><span>${sport === "lauf" ? "Tempo in min/km" : "Leistung in W"}</span><span>Blutlaktat in mmol/l</span></p>`;
  }

  /** V9.99.43 (analyse-grafik-1.0), V9.99.50 (karte-laktat-sport-1.0): kleine Laktatkurven für die Karte «Laktat und Schwellen» in der Analyse (Vorbild enduco): die Stufenkurve des jüngsten Tests je Sportart mit den Bändern von LT1 und LT2.
   *  Sportfilter der Analyse: "rad" oder "lauf" zeigt nur diese Sportart, sonst (Alle, Schwimmen) Rad und Laufen untereinander, jede mit ihrer Zeile «Sport · Stufentest vom …». Vorher stand nur die erste Sportart mit Test (Rad) da.
   *  Gleiche Rechnung wie das Hauptblatt (LA.referenz, LA.schwellen, LA.baender, LA.kurve), nur kleiner gezeichnet. Ohne Test mit mindestens zwei Laktatwerten: "". */
  U.karteKurve = function (fs) {
    if (!bereit() || !window.AG) return "";
    const D = C.D, LD = L(), teile = [];
    for (const sp of fs === "rad" || fs === "lauf" ? [fs] : ["rad", "lauf"]) {
      const tests = LA().tests(LD, sp); if (!tests.length) continue;
      const ref = LA().referenz(tests, LA().auswahl(tests, null)); if (!ref) continue;
      const r = LA().schwellen(D, ref.id), reihen = [{ id: ref.id, idx: 0, punkte: LA().punkte(ref).map((p) => ({ x: p.x, la: p.la, ref: p.ref })) }].filter((x) => x.punkte.length >= 2);
      const K = reihen.length ? LA().kurve({ sport: sp, reihen, einzel: [], baender: LA().baender(r, sp) }) : null;
      const svg = K ? window.AG.laktat(K, { achse: "mmol/l", aria: `Laktatkurve ${NAMEN[sp]} mit den Schwellen LT1 und LT2` }) : "";
      if (svg) teile.push(`<span class="v7-k-unter v7-k-la">${esc(NAMEN[sp])} · Stufentest vom ${esc(LA().datumKurz(ref.datum))}</span>${svg}`);
    }
    return teile.join("");
  };

  /* ------------------------------------------------------------------ Hauptblatt */
  U.blatt = function (o) {
    if (!bereit()) return;
    o = o || {};
    if (!o.behalten) { ST.profil = false; ST.o = { zurueck: o.zurueck, detail: o.detail }; ST.sel = null; ST.shown = null; if (o.sport !== undefined) ST.sp = LA().sport(o.sport); }
    const sp = ST.sp, D = C.D, LD = L(), tests = LA().tests(LD, sp), singles = LA().einzel(LD, sp);
    ST.shown = LA().auswahl(tests, ST.shown);
    const kn = LA().kennzahlen(FK(), D, heute(), sp);
    const ck = FK().cockpit(D.zonen, D.schwellen, heute()), cs = LA().cockpitSkala(ck, sp, sp === "lauf" ? "pace" : "leistung");
    const pv = (D.laktat_vorschau || []).filter((p) => p.status === "vorschau").length;
    const html = `<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">Laktat und Schwellen</h2></div>
      <div class="td-wrap ab-wrap la-wrap" id="la-wrap"></div>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${V6().icon("zurueck", 22)}</button></div>`;
    const ov = V59().blatt("laktat", html);
    if (typeof ST.o.zurueck === "function") { const z = ov.querySelector(".btn-zurueck"); if (z) z.onclick = () => ST.o.zurueck(); }
    const wrap = ov.querySelector("#la-wrap");

    function kennzahlen() {
      if (!kn) return `<p class="td-hinweis">Noch kein Zonenprofil für ${esc(NAMEN[sp])}. Zonen entstehen nie automatisch aus LT1 und LT2; sie werden mit deiner Freigabe gesetzt.</p>`;
      const zeile = (w, name, farbe) => ({ name, sub: `Zonen ab ${LA().datumKurz(kn.profil.gueltig_ab)}`, gross: kn[w].text, einheit: kn[w].einheit, aktiv: ST.sel === w, farbe, attr: `data-la-lt="${w}"` });
      const s1 = cs && cs.aktuell && cs.aktuell.lt1, s2 = cs && cs.aktuell && cs.aktuell.lt2;
      const ct = (t) => `Test ${LA().datumKurz(t.datum)} · ${t.status}`, tn = (t) => LA().statusTon(t.status);
      const chips = (s1 && s2 && s1.test === s2.test && s1.status === s2.status) ? AB().chip(ct(s1), tn(s1))
        : [s1 ? AB().chip(`LT1 ${ct(s1)}`, tn(s1)) : "", s2 ? AB().chip(`LT2 ${ct(s2)}`, tn(s2)) : ""].join("");
      return `${AB().kz([zeile("lt1", "LT1", "--lt1"), zeile("lt2", "LT2", "--lt2")])}${chips ? `<p class="ab-chiprow">${chips}</p>` : ""}`;
    }
    function kurve() {
      const ref = LA().referenz(tests, ST.shown), r = ref && LA().schwellen(D, ref.id);
      const reihen = tests.filter((t) => ST.shown.includes(t.id)).map((t) => ({ id: t.id, idx: tests.indexOf(t), punkte: LA().punkte(t).map((p) => ({ x: p.x, la: p.la, ref: p.ref })) })).filter((x) => x.punkte.length);
      const einz = singles.filter((s) => isNum(s.x)).map((s) => ({ x: s.x, la: s.la, ref: { k: "einzel", id: s.id } }));
      const K = LA().kurve({ sport: sp, reihen, einzel: einz, baender: LA().baender(r, sp) });
      if (!K) return `<p class="td-hinweis">Für ${esc(NAMEN[sp])} gibt es noch keine Laktatwerte mit Leistung.</p>`;
      const prots = [...new Set(tests.filter((t) => ST.shown.includes(t.id)).map((t) => t.protokoll))];
      const chips = tests.map((t, i) => `<button type="button" class="la-tchip" style="--tc:var(${TFARBEN[i % TFARBEN.length]})" data-la-t="${esc(t.id)}" aria-pressed="${ST.shown.includes(t.id)}"><i aria-hidden="true"></i>${esc(LA().datum(t.datum))}${t.datenstatus === "vorschau" ? " · Vorschau" : ""}</button>`).join("");
      return `<p class="ab-zeitzeile"><span class="td-zeit">${esc(NAMEN[sp])}<small>${tests.length} ${tests.length === 1 ? "Stufentest" : "Stufentests"} · ${singles.length} ${singles.length === 1 ? "Einzelmessung" : "Einzelmessungen"}</small></span></p>
        <div data-la-kurve>${kurveSVG(K, ST.sel, `Laktat gegen ${sp === "lauf" ? "Tempo" : "Leistung"}, ${esc(NAMEN[sp])}; Punkte antippen öffnet die Messung`)}</div>
        ${chips ? `<div class="la-tchips" role="group" aria-label="Tests in der Kurve">${chips}</div>` : ""}
        ${prots.length > 1 ? `<p class="ab-chiprow">${AB().chip("verschiedene Protokolle – Kurven nicht direkt vergleichbar", "warn")}</p>` : ""}`;
    }
    function zeichnen() {
      const prof = kn ? kn.profil : null;
      wrap.innerHTML = `${AB().seg([["rad", "Rad"], ["lauf", "Laufen"]], sp, { attr: "data-la-sp", label: "Sportart" })}
        ${pv ? `<p class="ab-chiprow">${AB().chip(`${pv} ${pv === 1 ? "Datei" : "Dateien"} noch Vorschau`, "warn")}</p>` : ""}
        <div data-la-kz>${kennzahlen()}</div>
        ${kurve()}
        ${zeilen([
          { titel: "Zonen", sub: prof ? `gültig ab ${LA().datum(prof.gueltig_ab)}` : "noch kein Profil", attr: 'data-la="zonen"' },
          { titel: "Tests", sub: "Stufentests mit LT1 und LT2", rechts: String(tests.length), attr: 'data-la="tests"' },
          { titel: "Einzelmessungen", sub: "Werte aus dem Training", rechts: String(singles.length), attr: 'data-la="einzel"' },
          { titel: "Einordnung und Grundlage", sub: "Wie die Werte entstehen und was sie heissen", attr: 'data-la="info"' },
        ])}
        ${typeof ST.o.detail === "function" ? `<button type="button" class="btn td-detail" data-la="detail">Alle Details ansehen</button>` : ""}
        <p class="td-fuss">LT1 und LT2 entstehen nur aus gültigen Stufentests.</p>`;
      bind();
    }
    function bind() {
      wrap.querySelectorAll("[data-la-sp]").forEach((b) => (b.onclick = () => { ST.sp = b.dataset.laSp; ST.sel = null; ST.shown = null; haupt(); }));
      bindKz();
      wrap.querySelectorAll("[data-la-t]").forEach((b) => { if (b.classList.contains("la-tchip")) b.onclick = () => { const id = b.dataset.laT; ST.shown = ST.shown.includes(id) ? ST.shown.filter((x) => x !== id) : ST.shown.concat(id); if (!ST.shown.length) ST.shown = [id]; haupt(); }; });
      bindKurve();
      const a = (k, f) => { const e = wrap.querySelector(`[data-la="${k}"]`); if (e) e.onclick = f; };
      a("zonen", () => U.zonen());
      a("tests", () => U.tests());
      a("einzel", () => U.einzel());
      a("info", () => U.info());
      a("detail", () => { V59().schliessen(); ST.o.detail(sp); });
    }
    function bindKz() { wrap.querySelectorAll("[data-la-lt]").forEach((b) => (b.onclick = () => { ST.sel = ST.sel === b.dataset.laLt ? null : b.dataset.laLt; zeichnen(); })); }
    function bindKurve() { wrap.querySelectorAll(".la-hit").forEach((h) => { const f = () => U.messung(refAus(h), () => haupt()); h.onclick = f; h.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); f(); } }; }); }
    zeichnen();
  };

  /* ------------------------------------------------------------------ Zonen */
  /** V9.99.80 profil-zonen-namen-1.0 (Auftrag Chat 5, enduco 098): im Blatt «Intensitätszonen» des Profils steht hinter jeder Zone ihr Name und ein Satz, was sie bedeutet – nur bei fünf Zonen und nur, wenn
   *  das Profil keinen eigenen Text mitbringt (z.text). Eigene Worte; die Grenzen kommen weiter aus dem Zonenprofil, hier steht keine Zahl. */
  const ZONEN_TEXT = [["Erholung", "Sehr locker: Erholung und Aufwärmen."], ["Grundlage", "Locker und gleichmässig: Ausdauergrundlage."], ["Tempo", "Zügig, spürbar anstrengend, aber kontrolliert."],
    ["Schwelle", "Hart: im Bereich der Laktatschwelle, nur begrenzt haltbar."], ["Intensiv", "Sehr hart: kurze Intervalle und Spitzen."]];
  const zoneName = (Z, i) => (Z.length === 5 && ZONEN_TEXT[i] ? { name: ZONEN_TEXT[i][0], text: ZONEN_TEXT[i][1] } : null);
  U.zonen = function () {
    if (!bereit()) return;
    const sp = ST.sp, ck = FK().cockpit(C.D.zonen, C.D.schwellen, heute()), ms = LA().metriken(sp);
    if (!ms.some((m) => m[0] === ST.zm)) ST.zm = "puls";
    const pr = !!ST.profil;   // V9.99.45: aus dem Profil geöffnet (Blatt «Intensitätszonen»): Titel ohne Sportart, Sportart wählbar, Zurück schliesst, «Anpassen» führt zur bisherigen Seite
    const back = pr ? () => V59().schliessen() : () => haupt();
    if (!ck) { unter("laktat-zonen", pr ? "Intensitätszonen" : "Zonen", `<p class="td-hinweis">Noch kein Zonenprofil. Zonen entstehen nie automatisch aus LT1 und LT2; sie werden mit deiner Freigabe gesetzt.</p>`, back); return; }
    const k = LA().cockpitSkala(ck, sp, ST.zm);
    const P = ck.profil;
    let koerper;
    if (!k) koerper = `<p class="td-hinweis">Für ${esc(NAMEN[sp])} gibt es keine Zonen nach ${esc(ms.find((m) => m[0] === ST.zm)[1])}.</p>`;
    else {
      const s = k.skala, Z = LA().zonenZeilen(s), fr = (v) => FK().scaleFrac(s, v);
      const teile = s.zonen.map((z, i) => { const a = fr(z.von == null ? s.umfang[0] : z.von), b = fr(z.bis == null ? s.umfang[1] : z.bis); return { name: z.z, pct: Math.round(Math.abs(b - a) * 1000) / 10, farbe: ZFARBEN[i % ZFARBEN.length] }; });
      const hatVorher = !!(k.vorher && (k.vorher.lt1 || k.vorher.lt2));
      // V9.99.45: unter dem Balken die Eckwerte (Ruhepuls, LT1, LT2) in Worten – nur beim Puls und nur, was es gibt
      const eck = [];
      if (pr && s.metrik === "puls") {
        const ruhe = window.ZA && window.ZA.ruhepuls ? window.ZA.ruhepuls(C.D.days || [], heute(), 14) : null;
        if (isNum(ruhe)) eck.push(`Ruhepuls ${ruhe} bpm`);
        for (const w of ["lt1", "lt2"]) { const t = k.aktuell && k.aktuell[w]; if (t && isNum(t.lo)) { const g = LA().schwelleGrenze(w, s), sp = LA().schwelleText(t, s); eck.push(g != null ? `${w.toUpperCase()} ${Math.round(g)} ${s.unit || "bpm"} (Streuung ${sp.replace(/ (\/km|W|bpm)$/, "")})` : `${w.toUpperCase()} ${sp}`); } }
      }
      koerper = `${AB().zonenbalken(teile, `Zonen nach ${ST.zm}: ${Z.map((z) => `${z.z} ${z.bereich}`).join(", ")}`)}
        ${eck.length ? `<p class="ab-zeitzeile la-eck"><span class="td-zeit"><small>${esc(eck.join(" · "))}</small></span></p>` : ""}
        ${zkListe(Z.map((z, i) => { const n = pr ? zoneName(Z, i) : null; return zk(n ? `${z.z} · ${n.name}` : z.z, z.text || (n ? n.text : ""), z.wert, z.einheit, ZFARBEN[i % ZFARBEN.length], z.vor); }).join(""))}
        ${zeilen([{ titel: `Zonen vom ${LA().datum(P.gueltig_ab)}`, sub: "Freigabe und Rechenweg", attr: 'data-la="profil"' }].concat(hatVorher ? [{ titel: "Vergleich mit vorher", sub: "LT1 und LT2 jetzt und im Test davor", attr: 'data-la="vergleich"' }] : []))}
        ${pr ? `<p class="ab-text">Zonen entstehen nie automatisch aus LT1 und LT2, sondern nur mit deiner Freigabe.</p>` : ""}`;
    }
    const sportSeg = pr ? AB().seg(Object.keys(NAMEN).map((x) => [x, NAMEN[x]]), sp, { attr: "data-la-sp", label: "Sportart" }) : "";
    const kannDetail = typeof ST.o.detail === "function";
    const ov = unter("laktat-zonen", pr ? "Intensitätszonen" : `Zonen ${NAMEN[sp]}`, `${sportSeg}${AB().seg(ms, ST.zm, { attr: "data-la-zm", label: "Messgrösse" })}
      <p class="ab-zeitzeile"><span class="td-zeit">${esc(P.name)}<small>gültig ab ${esc(LA().datum(P.gueltig_ab))}${P.gueltig_bis ? ` bis ${esc(LA().datum(P.gueltig_bis))}` : ""}</small></span></p>
      ${koerper}
      ${kannDetail && !pr ? `<button type="button" class="btn td-detail" data-la="detail">Prüftabelle, Zonen-Vorschlag und Freigabe</button>` : ""}`, back,
    pr && kannDetail ? `<button type="button" class="btn primary" data-la="detail">Anpassen</button>` : "");
    ov.querySelectorAll("[data-la-sp]").forEach((b) => (b.onclick = () => { ST.sp = LA().sport(b.dataset.laSp); U.zonen(); }));
    ov.querySelectorAll("[data-la-zm]").forEach((b) => (b.onclick = () => { ST.zm = b.dataset.laZm; U.zonen(); }));
    const a = (n, f) => { const e = ov.querySelector(`[data-la="${n}"]`); if (e) e.onclick = f; };
    a("profil", () => U.profil(ck));
    a("vergleich", () => U.vergleich(k));
    a("detail", () => { V59().schliessen(); ST.o.detail(sp); });
  };
  /** V9.99.45 profil-blaetter-1.0: Blatt «Intensitätszonen» aus dem Profil (o = { detail }). Gleiche Zonen und Rechnung wie das Zonenblatt der Analyse; nichts davon ändert Zonen. */
  U.profilZonen = function (o) {
    if (!bereit()) return false;
    ST.profil = true; ST.o = { detail: o && o.detail }; ST.sel = null; ST.shown = null;
    if (!NAMEN[ST.sp]) ST.sp = "rad";
    U.zonen();
    return true;
  };
  /** V9.99.45 profil-blaetter-1.0: Blatt «Trainingsmetriken» aus dem Profil: Körpergewicht, Herzfrequenz (Unterblatt), Laktat und Schwellen; «Alle Details ansehen» führt zur bisherigen Seite. */
  U.metriken = function (o) {
    if (!bereit()) return false;
    ST.profil = true; ST.o = { detail: o && o.detail };
    const ruhe = window.ZA && window.ZA.ruhepuls ? window.ZA.ruhepuls(C.D.days || [], heute(), 14) : null;
    const W = (C.D.weights || []).filter((x) => x && isNum(x.kg)).sort((x, y) => String(y.date).localeCompare(String(x.date)))[0];
    const ck = FK().cockpit(C.D.zonen, C.D.schwellen, heute());
    const lt = (sp) => { const k = ck ? LA().kennzahlen(FK(), C.D, heute(), sp) : null; return k && k.lt1 && k.lt2 ? `${k.lt1.text} / ${k.lt2.text} ${k.lt1.einheit}` : ""; };
    const ltT = ["rad", "lauf"].map((sp) => ({ sp, t: lt(sp) })).filter((x) => x.t).map((x) => `${NAMEN[x.sp]} ${x.t}`).join(" · ");
    const kz = W ? zkListe(zk("Körpergewicht", `letzte Wägung ${LA().datum(W.date)}`, LA().zahl(W.kg, 1), "kg")) : "";
    const ov = unter("laktat-metriken", "Trainingsmetriken", `${kz}
      ${zeilen([{ titel: "Herzfrequenz", sub: "Ruhepuls und Schwellenpuls je Sportart", rechts: isNum(ruhe) ? `${ruhe} bpm` : "", attr: 'data-la="hf"' },
        { titel: "Laktat und Schwellen", sub: ltT ? `LT1 / LT2: ${ltT}` : "Stufentests, Einzelmessungen, LT1 und LT2", attr: 'data-la="laktat"' }])}
      <p class="ab-text">Die Zonen selbst stehen unter «Intensitätszonen». Metriken werden hier nur angezeigt; sie ändern keine Zonen.</p>`, () => V59().schliessen(),
    typeof ST.o.detail === "function" ? `<button type="button" class="btn primary" data-la="detail">Alle Details ansehen</button>` : "");
    const a = (n, f) => { const e = ov.querySelector(`[data-la="${n}"]`); if (e) e.onclick = f; };
    a("hf", () => U.herzfrequenz());
    a("laktat", () => U.blatt({ sport: ST.sp, detail: ST.o.detail, zurueck: () => U.metriken({ detail: ST.o.detail }) }));
    a("detail", () => { V59().schliessen(); ST.o.detail(ST.sp); });
    return true;
  };
  /** Unterblatt «Herzfrequenz»: Ruhepuls (Median der letzten 14 Tage) und je Sportart Schwellenpuls LT1 und LT2 aus dem gültigen Zonenprofil; Maximalpuls nur, wenn ihn das Profil nennt. */
  U.herzfrequenz = function () {
    if (!bereit()) return;
    const ck = FK().cockpit(C.D.zonen, C.D.schwellen, heute());
    const ruhe = window.ZA && window.ZA.ruhepuls ? window.ZA.ruhepuls(C.D.days || [], heute(), 14) : null;
    const teile = [];
    for (const sp of Object.keys(NAMEN)) {
      const k = ck ? LA().cockpitSkala(ck, sp, "puls") : null; if (!k) continue;
      const s = k.skala, z = [];
      if (isNum(s.hfmax) && s.hfmax > 0) z.push(zk("Max. Puls", "laut Zonenprofil", LA().zahl(s.hfmax, 0), "bpm"));
      for (const w of ["lt1", "lt2"]) {
        const t = k.aktuell && k.aktuell[w], x = t && isNum(t.lo) ? LA().schwelleText(t, s) : null, g = t && isNum(t.lo) ? LA().schwelleGrenze(w, s) : null;
        const spanne = x ? x.replace(/ (\/km|W|bpm)$/, "") : "";
        z.push(zk(`Schwellenpuls ${w.toUpperCase()}`, t ? `Test ${LA().datum(t.datum)}${g != null && spanne && spanne !== String(Math.round(g)) ? ` · Streuung der Methoden ${spanne}` : ""}` : "kein Test",
          g != null ? String(Math.round(g)) : x ? spanne : "–", x ? (x.match(/(\/km|W|bpm)$/) || [""])[0] || s.unit || "" : "", w === "lt1" ? "--lt1" : "--lt2"));
      }
      teile.push(`<h3 class="abschnitt">${esc(NAMEN[sp])}</h3>${zkListe(z.join(""))}`);
    }
    unter("laktat-hf", "Herzfrequenz", `${isNum(ruhe) ? zkListe(zk("Ruhepuls", "Median der letzten 14 Tage", LA().zahl(ruhe, 0), "bpm")) : `<p class="td-hinweis">Noch kein Ruhepuls aus den letzten Tagen.</p>`}
      ${teile.join("") || `<p class="td-hinweis">Noch kein Zonenprofil mit Puls.</p>`}
      <p class="ab-text">Schwellenpuls ist der Puls an LT1 und LT2 im jeweiligen Stufentest. Die Pulszonen stehen unter «Intensitätszonen».</p>`, () => U.metriken({ detail: ST.o.detail }));
  };
  U.profil = function (ck) {
    const P = ck.profil, esc2 = esc;
    const dl = [["Name", P.name], ["Status", P.status], ["Gültig ab", LA().datum(P.gueltig_ab)], ["Gültig bis", P.gueltig_bis ? LA().datum(P.gueltig_bis) : "offen"], ["Herkunft", P.provenienz],
      ["Freigabe", P.freigabe && P.freigabe.text], ["Rechenweg", P.methodik && P.methodik.text]].filter((r) => r[1]);
    unter("laktat-profil", `Zonen vom ${LA().datum(P.gueltig_ab)}`, `<dl class="dl la-dl">${dl.map(([k, v]) => `<dt>${esc2(k)}</dt><dd>${esc2(v)}</dd>`).join("")}</dl>
      <p class="ab-text">Zonen werden nie automatisch aus LT1 und LT2 gesetzt: Sie gelten erst mit deiner Freigabe.</p>`, () => U.zonen());
  };
  U.vergleich = function (k) {
    const s = k.skala, V = LA().vergleich(k), nm = { lt1: "LT1", lt2: "LT2" }, fb = { lt1: "--lt1", lt2: "--lt2" };
    const teil = (w) => { const v = V.find((x) => x.which === w); if (!v || (!v.jetzt && !v.vorher)) return "";
      const z = (t, lab) => { if (!t) return zk(lab, "kein Test", "–", "", fb[w]); const x = LA().schwelleText(t, s), ok = isNum(t.lo); return zk(lab, `Test ${LA().datum(t.datum)} · ${t.status}`, ok ? x.replace(/ (\/km|W|bpm)$/, "") : "–", ok ? (x.match(/(\/km|W|bpm)$/) || [""])[0] : "", fb[w]); };
      return `<h3 class="abschnitt">${nm[w]}</h3>${zkListe(z(v.jetzt, "Jetzt") + z(v.vorher, "Vorher"))}`; };
    unter("laktat-vergleich", "Vergleich mit vorher", `${teil("lt1")}${teil("lt2")}<p class="ab-text">Bereich aus dem jeweiligen Stufentest in ${esc(s.metrik === "pace" ? "Pace" : s.metrik === "puls" ? "Puls" : "Leistung")}. Tests mit verschiedenen Protokollen sind nicht direkt vergleichbar.</p>`, () => U.zonen());
  };

  /* ------------------------------------------------------------------ Listen */
  U.tests = function () {
    if (!bereit()) return;
    const sp = ST.sp, LD = L(), tests = LA().tests(LD, sp).slice().reverse();
    const rows = tests.map((t) => {
      const r = LA().schwellen(C.D, t.id), b1 = r && r.lt1 && isNum(r.lt1.lo) ? LA().bereich(r.lt1.lo, r.lt1.hi, sp) : "nicht bestimmbar", b2 = r && r.lt2 && isNum(r.lt2.lo) ? LA().bereich(r.lt2.lo, r.lt2.hi, sp) : "nicht bestimmbar";
      return { titel: LA().datum(t.datum), sub: `${LA().protName(t.protokoll)} · LT1 ${b1} · LT2 ${b2}`, chip: statusChip(t.datenstatus) + (t.ausbelastet === false ? AB().chip("nicht ausbelastet", "muted") : ""), rechts: String((t.punkte || []).length), attr: `data-la-test="${esc(t.id)}"` };
    });
    const ov = unter("laktat-tests", `Tests ${NAMEN[sp]}`, rows.length ? zeilen(rows) : `<p class="td-hinweis">Für ${esc(NAMEN[sp])} gibt es noch keinen Stufentest.</p>`, () => haupt());
    ov.querySelectorAll("[data-la-test]").forEach((b) => (b.onclick = () => U.test(b.dataset.laTest)));
  };
  U.test = function (id) {
    const LD = L(), t = (LD.tests || []).find((x) => x.id === id); if (!t) return U.tests();
    const sp = t.sport, r = LA().schwellen(C.D, id), mn = (k) => ((C.D.schwellen || {}).methoden || {})[k] && C.D.schwellen.methoden[k].name || k;
    const sw = (w, name, farbe) => { const x = r && r[w]; return zk(name, x && isNum(x.lo) ? (x.methoden || []).map(mn).join(", ") || x.status : (x && x.grund) || "nicht bestimmbar", x && isNum(x.lo) ? LA().bereich(x.lo, x.hi, sp).replace(/ (\/km|W)$/, "") : "–", x && isNum(x.lo) ? (sp === "lauf" ? "/km" : "W") : "", farbe); };
    const pts = LA().punkte(t);
    const ov = unter("laktat-test", `Test vom ${LA().datum(t.datum)}`, `<p class="ab-zeitzeile"><span class="td-zeit">${esc(LA().protName(t.protokoll))}<small>${esc(NAMEN[sp])} · ${pts.length} Stufen</small></span></p>
      <p class="ab-chiprow">${statusChip(t.datenstatus)}${t.ausbelastet === false ? AB().chip("nicht ausbelastet", "muted") : t.ausbelastet ? AB().chip("ausbelastet", "good") : ""}</p>
      ${zkListe(sw("lt1", "LT1", "--lt1") + sw("lt2", "LT2", "--lt2"))}
      <h3 class="abschnitt">Stufen</h3>
      ${zeilen(pts.map((p) => { const w = LA().wert(p.x, sp); return { titel: `Stufe ${p.nr}`, sub: `${w.text} ${w.einheit}${isNum(p.hf) ? ` · Puls ${LA().zahl(p.hf, 0)}` : ""}`, rechts: `${fmtL(p.la)} mmol/l`, attr: attrRef(p.ref) }; }))}`, () => U.tests());
    ov.querySelectorAll("[data-la-k]").forEach((b) => (b.onclick = () => U.messung(refAus(b), () => U.test(id))));
  };
  const zeitKurz = (p) => (p.t_min == null ? "Zeit offen" : p.t_art === "fahrzeit" ? `Min ${C.mmss(Math.round(p.t_min * 60))}` : `Min ~${LA().zahl(p.t_min, 0)}`);
  U.einzel = function () {
    if (!bereit()) return;
    const sp = ST.sp, LD = L(), G = FK().laktatVerlauf(LA().einzel(LD, sp), C.D.activities).slice().reverse();
    const teile = G.map((g) => `<h3 class="abschnitt">${esc(LA().datum(g.datum))}${g.name ? ` · ${esc(g.name)}` : ""}</h3>${zeilen(g.punkte.map((p) => { const w = LA().wert(p.x, sp); return { titel: zeitKurz(p), sub: `${isNum(p.x) ? `${w.text} ${w.einheit}` : "Leistung offen"}${isNum(p.hf) ? ` · Puls ${LA().zahl(p.hf, 0)}` : ""}`, chip: p.status === "vorschau" ? statusChip("vorschau") : "", rechts: `${fmtL(p.la)} mmol/l`, attr: attrRef({ k: "einzel", id: p.id }) }; }))}`).join("");
    const ov = unter("laktat-einzel", `Einzelmessungen ${NAMEN[sp]}`, teile || `<p class="td-hinweis">Für ${esc(NAMEN[sp])} gibt es noch keine Einzelmessung.</p>`, () => haupt());
    ov.querySelectorAll("[data-la-k]").forEach((b) => (b.onclick = () => U.messung(refAus(b), () => U.einzel())));
  };

  /* ------------------------------------------------------------------ Messung */
  function stageMeta(t, nr) {
    const st = (C.D.stufen || []).find((s) => s.id === t.aktivitaet), p = (t.punkte || []).find((x) => x.nr === nr);
    if (!st || !p || p.fit_nr == null) return null;
    return (st.stufen || []).find((s) => s.nr === p.fit_nr) || null;
  }
  U.messung = function (ref, zurueck) {
    if (!bereit()) return;
    const LD = L(), m = LA().messung(LD, ref), back = typeof zurueck === "function" ? zurueck : () => haupt();
    if (!m) { unter("laktat-messung", "Messung", `<p class="td-hinweis">Diese Messung gibt es nicht mehr.</p>`, back); return; }
    const sp = m.sport, name = sp === "lauf" ? "Tempo" : "Leistung", w = LA().wert(m.x, sp), act = m.k === "einzel" ? C.ACT_BY_ID && C.ACT_BY_ID.get(m.s.aktivitaet) : null;
    let rows, kopf, einheitBlock = "";
    if (m.k === "einzel") {
      const s = m.s, z = FK().laktatZeit(s, act);
      kopf = `${LA().datum(s.datum)} · ${act ? act.name : "Einzelmessung im Training"}`;
      rows = [zk(name, "Median im Block", w.text, w.einheit), zk("Puls", isNum(s.hf_max) ? `Ø im Block · max ${LA().zahl(s.hf_max, 0)}` : "Ø im Block", isNum(s.hf) ? LA().zahl(s.hf, 0) : "–", isNum(s.hf) ? "bpm" : ""),
        zk("Zeit in der Einheit", z.min == null ? "nicht erfasst" : z.art === "fahrzeit" ? "Fahrzeit bis Blockende" : "ab Start, aus der Uhrzeit", z.min == null ? "–" : z.art === "fahrzeit" && isNum(s.t_s) ? window.ZEIT.hms(s.t_s) : `~${window.ZEIT.min(z.min)}`, "")];
      const g = FK().laktatVerlauf(LA().einzel(LD, sp), C.D.activities).find((x) => x.punkte.some((p) => p.id === s.id));
      if (g && g.punkte.length > 1) {
        const byId = new Map(g.punkte.map((p) => [p.id, p])), sg = (v, d) => (v > 0 ? "+" : v < 0 ? "−" : "±") + LA().zahl(Math.abs(v), d);
        einheitBlock = `<h3 class="abschnitt">In dieser Einheit</h3>${zeilen(g.punkte.map((p) => { const q = LA().wert(p.x, sp); return { titel: zeitKurz(p), sub: `${isNum(p.x) ? `${q.text} ${q.einheit}` : "Leistung offen"}${isNum(p.hf) ? ` · Puls ${LA().zahl(p.hf, 0)}` : ""}`, rechts: `${fmtL(p.la)} mmol/l`, attr: `data-la-sel="${esc(p.id)}"${p.id === s.id ? ' aria-current="true"' : ""}` }; }))}
          ${g.paare.length ? `<ul class="la-paare">${g.paare.map((q) => { const a = byId.get(q.von), b = byId.get(q.bis);
            return `<li><span>${esc(zeitKurz(a))} → ${esc(zeitKurz(b))}: Laktat ${sg(q.dla, 1)} mmol/l${q.dhf != null ? `, Puls ${sg(q.dhf, 1)}` : ""}</span>${AB().chip(q.urteil, LA().urteilTon(q.urteil))}<small>${q.urteil === "nicht vergleichbar" ? "Die Leistung unterscheidet sich um mehr als 5 %." : `Grenze ±${LA().zahl(q.grenze, 2)} mmol/l (Messgenauigkeit beider Werte).`}</small></li>`; }).join("")}</ul>` : ""}`;
      }
    } else {
      const t = m.t, p = m.p;
      kopf = `${LA().protName(t.protokoll)} · ${LA().datum(t.datum)}`;
      rows = [zk(name, p.x_fit != null ? "Median der Stufe" : "Sollwert", w.text, w.einheit), zk("Puls", p.hf_quelle || "", isNum(p.hf) ? LA().zahl(p.hf, 0) : "–", isNum(p.hf) ? "bpm" : ""), zk("Stufe", LA().protName(t.protokoll), String(p.nr), `von ${(t.punkte || []).length}`)];
    }
    const ov = unter("laktat-messung", m.k === "einzel" ? "Einzelmessung" : `Stufe ${m.p.nr}`, `<p class="la-gross"><b>${esc(fmtL(m.la))}</b><small>mmol/l</small></p>
      <p class="ab-zeitzeile"><span class="td-zeit">${esc(kopf)}<small>${esc(NAMEN[sp] || sp)}</small></span></p>
      <p class="ab-chiprow">${statusChip(m.status)}${m.k === "einzel" ? AB().chip("Einzelwert, keine Schwelle", "muted") : ""}</p>
      ${zkListe(rows.join(""))}${einheitBlock}
      ${zeilen([{ titel: "Alle Angaben und Quelle", sub: "Gerät, Block, Abnahme, Hinweise", attr: 'data-la="angaben"' }])}`, back);
    ov.querySelectorAll("[data-la-sel]").forEach((b) => (b.onclick = () => U.messung({ k: "einzel", id: b.dataset.laSel }, back)));
    const a = ov.querySelector('[data-la="angaben"]'); if (a) a.onclick = () => U.angaben(m, () => U.messung(ref, back));
  };
  U.angaben = function (m, zurueck) {
    const sp = m.sport, u = LA().einheit(sp), n = (x, d) => LA().zahl(x, d == null ? 0 : d), val = (x, d) => (x == null ? null : sp === "lauf" ? `${LA().pace(3600 / x)} /km (${n(x, 1)} km/h)` : `${n(x, d)} W`);
    let rows, flags = [], hinweise = [];
    if (m.k === "einzel") {
      const s = m.s, a = C.ACT_BY_ID && C.ACT_BY_ID.get(s.aktivitaet), z = FK().laktatZeit(s, a);
      flags = FK().qualityFlags(s); hinweise = s.hinweise || [];
      rows = [["Art", "Einzelmessung im Training"], ["Sportart", sp === "lauf" ? "Laufen" : "Rad"],
        ["Gerät", a ? `${a.typ || ""}${a.indoor || /zwift|rolle|indoor/i.test(a.typ || "") ? " (Rolle, Leistung vom Trainer)" : " (draussen, eigener Leistungsmesser)"}` : null],
        ["Ziel", s.soll != null ? val(s.soll) : null], ["Ist (Median im Block)", val(s.x)], ["NP im Block", s.np != null ? `${n(s.np)} W` : null],
        ["Puls Ø / max", s.hf != null ? `${n(s.hf)} / ${n(s.hf_max)} bpm` : null], ["Puls letzte 30 s", s.hf30 != null ? `${n(s.hf30)} bpm` : null],
        ["Block", s.fenster ? `${s.fenster[0].slice(0, 5)}–${s.fenster[1].slice(0, 5)}` : s.ende ? `endet ${s.ende}` : null], ["Dauer", s.dauer_s ? window.ZEIT.hms(s.dauer_s) : null],
        ["Zeitpunkt in der Einheit", z.min == null ? null : z.art === "fahrzeit" ? `${window.ZEIT.hms(s.t_s)} Fahrzeit bis zum Blockende${s.ende ? ` (${s.ende} Uhr)` : ""}` : `~${window.ZEIT.min(z.min)} ab Start (aus der Uhrzeit)`],
        ["Pause für die Messung", s.pause_s != null ? (s.pause_s ? `${window.ZEIT.hms(s.pause_s)} bis zum Weiterfahren${s.pause_timer_s ? `, davon ${window.ZEIT.hms(s.pause_timer_s)} Timer gestoppt` : ""}` : "keine (weitergefahren)") : null],
        ["Vorbelastung (Arbeit vor dem Block)", s.kj_vor != null ? `${n(s.kj_vor)} kJ` : null],
        ["Abnahme", (s.regel && /Blut|Ende/i.test(s.regel) ? s.regel : (s.hinweise || []).find((h) => /Blut|Ende/i.test(h))) || "Zeitpunkt nicht erfasst"], ["Ruhezeit vor der Abnahme", "nicht erfasst"],
        ["Zuordnung", s.zuordnung || "offen"], ["Quelle", s.quelle]];
    } else {
      const t = m.t, p = m.p, sm = stageMeta(t, p.nr), d2 = sp === "lauf" ? 2 : 0;
      flags = [t.datenstatus === "vorschau" ? "Vorschau: noch nicht bestätigt" : null, p.hf_tab != null && p.hf != null && Math.abs(p.hf_tab - p.hf) > 3 ? `Puls Tabelle ${p.hf_tab}, FIT ${n(p.hf, 1)} bpm` : null,
        p.x_fit != null && Math.abs(p.x_fit - p.x) > 5 ? `Ist weicht ${n(p.x_fit - p.x)} ${u} vom Soll ab` : null, sm && sm.entnahme ? `Blutentnahme: ${sm.entnahme.art} (${sm.entnahme.vor_ende_s} s vor Ende)` : null].filter(Boolean);
      rows = [["Soll", val(p.x, d2)], ["Ist (Median der Stufe)", p.x_fit != null ? val(p.x_fit, d2) : "keine Sekundenwerte"], ["Puls", p.hf != null ? `${n(p.hf, 1)} bpm (${p.hf_quelle || ""})` : null], ["Puls in der Tabelle", p.hf_tab != null ? `${p.hf_tab} bpm` : null],
        ["Puls Ø / max der Stufe", sm && sm.hr != null ? `${n(sm.hr, 1)} / ${n(sm.hr_max)} bpm` : null], ["Stufenende", sm && sm.uhr ? sm.uhr : null], ["Dauer gewertet", sm && sm.win_s ? window.ZEIT.hms(sm.win_s) : null],
        ["Test endet", m.t.ende || null], ["Quelle", p.quelle ? Object.entries(p.quelle).map(([k, v]) => `${k} ${v}`).join(", ") : null]];
    }
    unter("laktat-angaben", "Alle Angaben", `<dl class="dl la-dl">${rows.filter((r) => r[1] != null && r[1] !== "").map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
      ${flags.length ? `<ul class="la-flags">${flags.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>` : ""}${hinweise.length ? `<p class="ab-text">${hinweise.map(esc).join(" · ")}</p>` : ""}
      <p class="ab-text">${m.k === "einzel" ? "Kein Stufentest und kein standardisierter Test: vergleichbar nur mit Messungen gleicher Blockdauer, Leistung und Abnahme. Einzelwerte zeigen den Verlauf bei fixer Leistung; LT1 und LT2 entstehen nur aus Stufentests." : "Messwerte aus dem Stufentest; LT1 und LT2 werden aus allen Stufen des Tests gerechnet."}</p>`, zurueck);
  };

  /* ------------------------------------------------------------------ Einordnung */
  U.info = function () {
    if (!bereit()) return;
    const sp = ST.sp, LD = L(), tests = LA().tests(LD, sp), shown = LA().auswahl(tests, ST.shown), ref = LA().referenz(tests, shown), r = ref && LA().schwellen(C.D, ref.id);
    const P0 = FK().activeProfile(C.D.zonen, heute()), ausLt = !!(P0 && P0.methodik && /^zonenvorschlag-/.test(P0.methodik.herkunft || P0.methodik.art || ""));
    const P = FK().LAKTAT_DRIFT || {}, mn = (k) => ((C.D.schwellen || {}).methoden || {})[k] && C.D.schwellen.methoden[k].name || k;
    const teil = (w, nm) => { const x = r && r[w]; if (!x) return ""; return isNum(x.lo) ? `${nm} ${LA().bereich(x.lo, x.hi, sp)} (${(x.methoden || []).map(mn).join(", ")})${x.grund ? ` – ${x.grund}` : ""}.` : `${nm} nicht bestimmbar${x.grund ? ` – ${x.grund}` : ""}.`; };
    unter("laktat-info", "Einordnung", `<h3 class="abschnitt">Woher die Zahlen kommen</h3>
      <p class="ab-text">LT1 und LT2 oben sind die Grenzen deiner Zonen (Z2/Z3 und Z3/Z4) im gültigen Profil, wie in der Analyse.${ausLt ? " Sie wurden aus einem Stufentest abgeleitet und mit deiner Freigabe übernommen." : " Das Profil wurde von Hand gesetzt; die Schwellen der Tests stehen darunter als Bänder in der Kurve."}</p>
      ${ref ? `<p class="ab-text">Bänder in der Kurve: Test vom ${esc(LA().datum(ref.datum))}. ${esc(teil("lt1", "LT1"))} ${esc(teil("lt2", "LT2"))}</p>` : ""}
      <h3 class="abschnitt">Was die Kurve zeigt</h3>
      <p class="ab-text">Linien verbinden nur Stufen desselben Tests. Einzelmessungen bleiben einzelne Punkte; aus ihnen wird keine Schwelle abgeleitet. Tests mit verschiedenen Protokollen sind nicht direkt vergleichbar.</p>
      ${isNum(P.sigma_min) && isNum(P.sigma_rel) ? `<p class="ab-text">Ein Unterschied zwischen zwei Messungen zählt erst, wenn er grösser ist als die Messgenauigkeit (je Wert ±${esc(LA().zahl(P.sigma_min, 2))} mmol/l bzw. ${esc(LA().zahl(P.sigma_rel * 100, 1))} %).</p>` : ""}
      <p class="ab-text">Vorläufig heisst: Der Wert stammt aus einem Test, der noch nicht alle Bedingungen erfüllt (zum Beispiel nicht ausbelastet oder nur eine gültige Methode).</p>
      <p class="ab-text">Blatt: ${esc(LA().VERSION)}.</p>`, () => haupt());
  };
})();
