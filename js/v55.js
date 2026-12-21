/* Ironman Notebook – V5.5: «Meine Entwicklung» (Startbildschirm im Fortschritt).
 * Nur geprüfte Vergleiche: Belegkennzahlen aus FK.entwicklungPunkte, Urteil aus FK.entwicklung (Guards, deterministisch),
 * Text aus FK.entwicklungAntworten. Keine Diagnose, keine Trainingsanweisung, keine freie Auslegung von Rohdaten. */
(function () {
  "use strict";
  const V = (window.V55 = window.V55 || {});
  const $ = (id) => document.getElementById(id);
  const DAY = 864e5;
  const SYS = [["indoor", "Rolle (Zwift)"], ["rennrad", "Rennrad draussen"], ["mtb", "MTB/Gravel draussen"]];
  const ST = { w: 12, ref: "vorjahr", sport: "", sys: null, von: null, bis: null, last: null };
  // V9.99.38: das Blatt «Leistungsentwicklung» (js/entwicklung-ui.js) liest und setzt dieselbe Auswahl (Zeitraum, Referenz, Sportart) und rechnet mit denselben Regeln wie diese Seite
  V.zustand = ST; V.rechne = (C) => rechne(C); V.perioden = (C) => perioden(C);
  const pill = (s) => (window.V5UI && V5UI.badge ? V5UI.badge(s) : `<span class="badge">${s}</span>`);   // gleiche Pillen wie überall

  function perioden(C) {
    const F = window.FK, bis = C.iso(C.today), von = F.addDays(bis, -7 * ST.w + 1);
    let R;
    if (ST.ref === "vorher") R = { von: F.addDays(von, -7 * ST.w), bis: F.addDays(von, -1) };
    else if (ST.ref === "frei" && ST.von && ST.bis && ST.von <= ST.bis) R = { von: ST.von, bis: ST.bis };
    else R = { von: String(+von.slice(0, 4) - 1) + von.slice(4), bis: String(+bis.slice(0, 4) - 1) + bis.slice(4) };
    return { P: { von, bis }, R };
  }
  const lab = (C, r) => `${C.dateCH(r.von)}–${C.dateCH(r.bis)}`;

  /** Alle Kennzahlen rechnen (für Antworten und Rechennachweis). */
  function rechne(C) {
    const F = window.FK, D = C.D, { P, R } = perioden(C), out = [];
    const sport = ST.sport;
    if (!sport || sport === "rad") {
      for (const [k, name] of SYS) {
        const pts = F.entwicklungPunkte(D, "rad200", { sys: k });
        if (!pts.length) continue;
        const r = F.entwicklung("rad200", pts, P, R);
        r.sys = k; r.label = `Rad ${name}: Puls bei 200 W`; r.kurz = `Rad ${name}`; r.alle = pts;
        r.naechstes = `${name}: mehr gleichmässige 10-min-Blöcke bei 190–210 W (ab Minute 10) – jetzt ${r.n.P} im Zeitraum, ${r.n.R} in der Referenz, nötig je ${F.EW.minN}.`;
        out.push(r);
      }
    }
    if (!sport || sport === "lauf") {
      const pts = F.entwicklungPunkte(D, "lauf330");
      const r = F.entwicklung("lauf330", pts, P, R);
      r.label = "Laufen: Puls bei 5:30/km (Strasse, flach)"; r.kurz = "Laufen 5:30/km"; r.alle = pts;
      r.naechstes = `Laufen: flache Strassenläufe mit 10 min gleichmässig bei 5:20–5:40/km – jetzt ${r.n.P} im Zeitraum, ${r.n.R} in der Referenz.`;
      out.push(r);
    }
    // V5.6 Ermüdungsresistenz (ermuedung-1.0): je Einheit früh gegenüber spät, dann Zeitraum gegen Referenz wie oben
    if (window.AN && (!sport || sport === "rad" || sport === "lauf")) {
      const A = D.activities || [], wx = (a) => (a.wx && typeof a.wx.temperature === "number" ? a.wx.temperature : null);
      const add = (id, pts, label, kurz, naechstes, extra) => { const r = F.entwicklung(id, pts, P, R); Object.assign(r, { label, kurz, alle: pts, naechstes }, extra || {}); out.push(r); };
      if (!sport || sport === "rad") {
        for (const [sys, name] of [["indoor", "Rolle"], ["draussen", "draussen"]]) {
          const pts = A.filter((a) => a.sport === "rad" && a.fr && (F.bikeSys(a) === "indoor") === (sys === "indoor")).map((a) => ({ a, e: AN.ermuedungRad(a.fr) }))
            .filter((x) => x.e && x.e.status === "ok").map(({ a, e }) => ({ date: a.date, v: e.dhr, id: a.id, name: a.name, x: e.spaet[1], q: { wx: wx(a), n: 1, alt: null, dhr: null } }));
          if (pts.length) add("dauer_rad", pts, `Rad ${name}: Pulsanstieg bei gleicher Leistung nach ≥ 2.5 h`, `Ermüdungsresistenz Rad ${name}`,
            `Rad ${name}: lange Fahrten (≥ 3 h) mit je einem gleichmässigen 10-min-Block früh und nach 2.5 h bei ähnlicher Leistung – jetzt ${pts.length} insgesamt.`, { sys });
        }
        const p3 = A.filter((a) => a.sport === "rad" && a.fr && a.fr.p20 && typeof a.fr.p20[2] === "number").map((a) => { const d = AN.dauerleistung(a.fr); return { date: a.date, v: Math.round(100 * d.rel[3]), id: a.id, name: a.name, x: d.nach[3], q: { wx: wx(a) } }; });
        if (p3.length) add("p20_3h", p3, "Rad: beste 20 min ab Stunde 3 (Anteil der frischen 20 min)", "Leistung nach 3 h", `Rad: Fahrten über 3 h 20 min mit einem harten Block nach Stunde 3 – jetzt ${p3.length}.`);
      }
      if (!sport || sport === "lauf") {
        const pl = A.filter((a) => a.sport === "lauf" && a.fr).map((a) => ({ a, e: AN.ermuedungLauf(a.fr) })).filter((x) => x.e && x.e.status === "ok")
          .map(({ a, e }) => ({ date: a.date, v: e.dhr, id: a.id, name: a.name, x: e.spaet[1], q: { wx: wx(a) } }));
        if (pl.length) add("dauer_lauf", pl, "Laufen: Pulsanstieg bei gleicher Pace nach ≥ 60 min", "Ermüdungsresistenz Laufen", `Laufen: lange flache Läufe mit gleichmässigem Tempo früh und nach 60 min – jetzt ${pl.length}.`);
        const ph = A.filter((a) => a.sport === "lauf" && a.fr && a.fr.bl).map((a) => { const b = a.fr.bl.filter((x) => x[2] >= 145 && x[2] <= 155).map((x) => x[1]); return b.length ? { date: a.date, v: AN.util.median(b), id: a.id, name: a.name, q: { wx: wx(a) } } : null; }).filter(Boolean);
        if (ph.length) add("lauf_hf150", ph, "Laufen: Pace bei 145–155 bpm (flach, gleichmässig, Läufe ≥ 60 min)", "Pace bei 150 bpm", `Laufen: lange flache Läufe im Bereich 145–155 bpm – jetzt ${ph.length}.`);
      }
    }
    if (!sport || sport === "rad") {
      const L = F.lactateData(D).tests.filter((t) => t.sport === "rad");
      const byP = {}; for (const t of L) (byP[t.protokoll] = byP[t.protokoll] || []).push(t);
      const prot = Object.keys(byP).sort((a, b) => byP[b].length - byP[a].length)[0];
      if (prot) {
        const x = F.laktatFixX(byP[prot]);
        const pts = x ? F.entwicklungPunkte(D, "laktat", { protokoll: prot, x }) : [];
        // Tests sind selten: letzter Test im Zeitraum gegen den letzten Test davor (gleiches Protokoll), nicht Mediane über Perioden
        const RT = { von: "1900-01-01", bis: F.addDays(P.von, -1) }, lastIn = (L) => L.slice().sort((a, b) => b.date.localeCompare(a.date))[0];
        const conf = pts.filter((p) => !(p.q && p.q.status === "vorschau")), pool = conf.length ? conf : pts;   // ohne bestätigte Tests: Vorschau zählt als ausgeschlossen
        const pick = [lastIn(pool.filter((p) => p.date >= P.von && p.date <= P.bis)), lastIn(pool.filter((p) => p.date <= RT.bis))].filter(Boolean);
        const r = F.entwicklung("laktat", pick, P, RT, { minN: 1 });
        r.label = `Laktat bei ${x || "–"} W (Protokoll ${prot})`; r.kurz = `Laktat bei ${x || "–"} W`; r.alle = pts; r.protokoll = prot; r.x = x; r.testvergleich = true;
        const unbest = byP[prot].filter((t) => t.datenstatus !== "bestätigt");
        r.naechstes = unbest.length ? `Laktat: Werte der Stufentests vom ${unbest.map((t) => C.dateCH(t.datum)).join(" und ")} bestätigen (Schritt B1 im Testzentrum); erst dann zählt der Vergleich bei ${x} W.`
          : `Laktat: Stufentest mit demselben Protokoll wiederholen (letzter am ${C.dateCH(byP[prot].at(-1).datum)}).`;
        if (r.status !== "nicht beurteilbar" && Math.min(r.n.P, r.n.R) < 2) {      // Einzeltests: nie «verbessert» ohne Wiederholung
          r.gruende.push("nur Einzeltests: Unterschied höchstens als Hinweis"); if (r.status === "verbessert" || r.status === "verschlechtert") r.status = "unklar";
        }
        out.push(r);
      }
    }
    if (!sport || sport === "rad") {                         // V9.99.124 puls240-1.0: Puls bei 240 W je Stufentest, Ziel 145 bpm
      const Z = F.EW_HF_ZIEL, ph = F.entwicklungPunkte(D, "hf240", { x: Z.x });
      if (ph.length) {
        const RT = { von: "1900-01-01", bis: F.addDays(P.von, -1) }, lastIn = (L) => L.slice().sort((a, b) => b.date.localeCompare(a.date))[0];
        const conf = ph.filter((p) => !(p.q && p.q.status === "vorschau")), pool = conf.length ? conf : ph;
        const pick = [lastIn(pool.filter((p) => p.date >= P.von && p.date <= P.bis)), lastIn(pool.filter((p) => p.date <= RT.bis))].filter(Boolean);
        const r = F.entwicklung("hf240", pick, P, RT, { minN: 1 });
        const letzter = lastIn(pool);
        r.label = `Rad: Puls bei ${Z.x} W (Stufentest, Ziel ${Z.hf} bpm)`; r.kurz = `Rad: Puls bei ${Z.x} W`; r.alle = ph; r.x = Z.x; r.testvergleich = true; r.ziel = Z.hf;
        r.letzter = letzter ? { date: letzter.date, v: letzter.v } : null;
        r.naechstes = letzter ? `Rad: Puls bei ${Z.x} W – letzter Stufentest ${C.dateCH(letzter.date)}: ${Math.round(letzter.v)} bpm, Ziel ${Z.hf} bpm; neuer Wert mit dem nächsten Stufentest.` : "";
        if (r.status !== "nicht beurteilbar" && Math.min(r.n.P, r.n.R) < 2 && (r.status === "verbessert" || r.status === "verschlechtert")) { r.gruende.push("nur Einzeltests"); r.status = "unklar"; }
        out.push(r);
      }
    }
    if (!sport || sport === "schwimm") {
      const lok = (window.V5UI && V5UI.Inbox && V5UI.Inbox.data && V5UI.Inbox.data.css) || [];
      const pts = F.entwicklungPunkte(D, "css", { lokal: lok });
      const RT = { von: "1900-01-01", bis: F.addDays(P.von, -1) }, lastIn = (L) => L.slice().sort((a, b) => b.date.localeCompare(a.date))[0];
      const conf = pts.filter((p) => !(p.q && p.q.status === "vorschau")), pool = conf.length ? conf : pts;
      const pick = [lastIn(pool.filter((p) => p.date >= P.von && p.date <= P.bis)), lastIn(pool.filter((p) => p.date <= RT.bis))].filter(Boolean);
      const r = F.entwicklung("css", pick, P, RT, { minN: 1 });
      r.label = "Schwimmen: CSS-Test (einziger Schwimm-Massstab)"; r.kurz = "CSS"; r.alle = pts; r.testvergleich = true;
      const nx = window.V59L ? window.V59L.cssPlan(D.tests, (window.V5UI && V5UI.merged ? V5UI.merged("css_tests", "css") : D.css_tests) || [], C.iso(C.today)).naechster : null;
      const wann = nx ? ` – nächster geplant am ${C.dateCH(nx.date)}${nx.note ? " (" + nx.note + ")" : ""}` : "";
      r.naechstes = pts.length ? `Schwimmen: CSS-Test im gleichen Becken und mit gleichem Protokoll wiederholen${wann}.` : `Schwimmen: CSS-Test (400 m und 200 m) machen und im Schwimmen-Tab eintragen${wann}; die Pace ganzer Einheiten aus Garmin zählt nicht.`;
      if (r.status !== "nicht beurteilbar" && Math.min(r.n.P, r.n.R) < 2 && (r.status === "verbessert" || r.status === "verschlechtert")) { r.gruende.push("nur Einzeltests"); r.status = "unklar"; }
      out.push(r);
    }
    return { P, R, ergebnisse: out };
  }

  V.entwicklung = function (C) {
    const box = $("dev-card"); if (!box || !window.FK) return;
    const F = window.FK;
    if (!box.dataset.init) {
      box.dataset.init = 1;
      box.querySelectorAll("[data-w]").forEach((b) => (b.onclick = () => { ST.w = +b.dataset.w; V.entwicklung(C); }));
      $("dev-ref").onchange = (e) => { ST.ref = e.target.value; $("dev-frei").hidden = ST.ref !== "frei"; V.entwicklung(C); };
      $("dev-von").onchange = (e) => { ST.von = e.target.value; V.entwicklung(C); };
      $("dev-bis").onchange = (e) => { ST.bis = e.target.value; V.entwicklung(C); };
      $("dev-sport").onchange = (e) => { ST.sport = e.target.value; V.entwicklung(C); };
    }
    box.querySelectorAll("[data-w]").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.w === ST.w)));
    const res = rechne(C), { P, R } = res;
    ST.last = res;
    $("dev-per").textContent = `Zeitraum ${lab(C, P)} gegenüber ${lab(C, R)}${ST.ref === "vorjahr" ? " (gleicher Zeitraum im Vorjahr)" : ST.ref === "vorher" ? " (direkt davor)" : ""}.`;
    const A = F.entwicklungAntworten(res.ergebnisse);
    const li = (L, leer) => (L.length ? L.map((t) => `<li>${C.esc(t)}</li>`).join("") : `<li class="muted">${leer}</li>`);
    $("dev-a1").innerHTML = li(A.verbessert, "Keine gesicherte Verbesserung in diesem Vergleich.");
    $("dev-a2").innerHTML = li(A.stabil, "–");
    $("dev-a3").innerHTML = li(A.pruefen, "Nichts Dringendes: die Belegkennzahlen haben genug vergleichbare Messungen.");
    // Kacheln: höchstens vier Belegkennzahlen (Rad mit Systemwahl)
    const rad = res.ergebnisse.filter((r) => r.metric === "rad200");
    if (!ST.sys || !rad.some((r) => r.sys === ST.sys)) {
      const best = rad.slice().sort((a, b) => (b.n.P + b.n.R) - (a.n.P + a.n.R))[0];
      ST.sys = best ? best.sys : null;
    }
    // V5.9.4: «Alle Sportarten» zeigt die vier Belegkennzahlen Rad, Laufen, Laktat und CSS (Schwimmen nur mit dem CSS-Test, E6);
    // Ermüdung und weitere Rad-/Laufwerte mit der Sportart-Wahl. Die Antworten oben nutzen immer alle Ergebnisse.
    const KERN = ["lauf330", "laktat", "css"], andere = res.ergebnisse.filter((r) => r.metric !== "rad200");
    const tiles = [rad.find((r) => r.sys === ST.sys), ...(ST.sport ? andere : KERN.map((k) => andere.find((r) => r.metric === k)))].filter(Boolean);
    $("dev-metrics").innerHTML = tiles.map((r, i) => tile(C, r, i, rad)).join("") || `<p class="hint">Für diese Auswahl gibt es keine Belegkennzahlen.</p>`;
    $("dev-metrics").querySelectorAll("[data-sys]").forEach((b) => (b.onclick = () => { ST.sys = b.dataset.sys; V.entwicklung(C); }));
    tiles.forEach((r, i) => miniChart(C, r, i, P, R));
    $("dev-how").innerHTML = how(C, res);
  };

  function tile(C, r, i, rad) {
    const F = window.FK, M = F.EW_METRIKEN[r.metric], dec = M.dec, f = (v) => (v == null ? "–" : C.fmt(v, dec));
    const sysSel = r.metric === "rad200" && rad.length > 1 ? `<div class="seg" role="group" aria-label="Gerätesystem">${rad.map((x) => `<button type="button" data-sys="${x.sys}" aria-pressed="${x.sys === r.sys}">${x.sys === "indoor" ? "Rolle" : x.sys === "rennrad" ? "Rennrad" : "MTB"}</button>`).join("")}</div>` : "";
    const ex = r.ausgeschlossen, exs = Object.entries(ex).filter(([, v]) => v).map(([k, v]) => `${v} ${{ hitze: "Hitze ≥ 25 °C", hoehe: "Höhe ≥ 1500 m", drift: "unruhiger Puls im Block", vorschau: "Vorschau (nicht bestätigt)", ausreisser: "Ausreisser", krank: "krank oder Ruhepuls erhöht" }[k] || k}`);   // V9.99.16: auch krank (entwicklung-1.1), unbekannter Schlüssel nie «undefined»
    const body = r.status === "nicht beurteilbar" ? `<p class="dev-num muted">keine ausreichenden vergleichbaren Daten</p><p class="hint">${C.esc(r.gruende.join("; "))}.</p>`
      : `<div class="dev-num"><b>${f(r.median.P)}</b> <small>${M.unit}</small> <span class="dev-vs">gegen ${f(r.median.R)}</span></div>
         <p class="hint">Unterschied <b>${r.diff > 0 ? "+" : r.diff < 0 ? "−" : "±"}${C.fmt(Math.abs(r.diff), dec)} ${M.unit}</b>, 90-%-Intervall ${C.fmt(r.ci90[0], dec)} bis ${C.fmt(r.ci90[1], dec)} · n ${r.n.P} gegen ${r.n.R}${r.vorlaeufig ? " · vorläufig" : ""} · Streuung (25.–75. Perzentil) ${f(r.streuung.P[0])}–${f(r.streuung.P[1])} gegen ${f(r.streuung.R[0])}–${f(r.streuung.R[1])}</p>`;
    return `<div class="dev-tile"><div class="dev-th"><h3>${C.esc(r.label)}</h3>${pill(r.status)}</div>${sysSel}${body}
      <div class="chart dev-chart"><canvas id="c-dev-${i}" aria-label="${C.esc(r.label)}: Messungen über die Zeit"></canvas></div>
      <p class="hint">${r.urteil && r.status !== "nicht beurteilbar" ? C.esc(r.urteil[0].toUpperCase() + r.urteil.slice(1)) + ". " : ""}Quelle: ${C.esc(quelle(r))}. Qualität: ${r.alle.length} Messungen insgesamt${exs.length ? "; ausgeschlossen im Vergleich: " + exs.join(", ") : ""}.</p></div>`;
  }
  function quelle(r) {
    if (r.metric === "rad200" || r.metric === "lauf330") return "FIT-Sekundenwerte, gleichmässige 10-min-Blöcke (eb-1.0), je Aktivität ein Wert";
    if (r.metric === "laktat") return `Stufentests ${r.protokoll || ""}, Laktat linear zwischen gemessenen Stufen`;
    if (r.metric === "css") return "eingetragene CSS-Tests (400 m und 200 m)";
    if (r.metric === "dauer_rad" || r.metric === "dauer_lauf") return "FIT-Sekundenwerte (ermuedung-1.0): je Einheit Puls früh gegen spät bei gleicher Leistung bzw. Pace, je Einheit ein Wert";
    if (r.metric === "p20_3h") return "FIT-Sekundenwerte (ermuedung-1.0): beste 20 min ab Stunde 3 gegen die besten frischen 20 min derselben Fahrt";
    if (r.metric === "lauf_hf150") return "FIT-Sekundenwerte (ermuedung-1.0): Pace in Abschnitten mit 145–155 bpm, flach und gleichmässig, je Lauf der Median";
    return "FIT-Sekundenwerte";
  }
  function miniChart(C, r, i, P, R) {
    const F = window.FK, M = F.EW_METRIKEN[r.metric], x = (d) => F.dayNum(d);
    const inP = new Set(r.punkte.P.map((p) => p.id + p.date)), inR = new Set(r.punkte.R.map((p) => p.id + p.date));
    const lo = Math.min(x(R.von), x(P.von)), hi = Math.max(x(R.bis), x(P.bis));
    const vis = r.alle.filter((p) => x(p.date) >= lo - 30 && x(p.date) <= hi);
    const pt = (p) => ({ x: x(p.date), y: p.v, p });
    const ds = [
      { label: "Referenz", data: vis.filter((p) => inR.has(p.id + p.date)).map(pt), backgroundColor: C.css("--muted"), borderColor: C.css("--muted"), pointRadius: 4 },
      { label: "Zeitraum", data: vis.filter((p) => inP.has(p.id + p.date)).map(pt), backgroundColor: C.css("--accent"), borderColor: C.css("--accent"), pointRadius: 4.5 },
      { label: "nicht im Vergleich", data: vis.filter((p) => !inP.has(p.id + p.date) && !inR.has(p.id + p.date)).map(pt), backgroundColor: "transparent", borderColor: C.css("--line-2") || "#c4ccd3", pointRadius: 3.5, pointBorderWidth: 1.25 },
    ];
    if (r.median) {
      ds.push({ type: "line", label: "Median Referenz", data: [{ x: x(R.von), y: r.median.R }, { x: x(R.bis), y: r.median.R }], borderColor: C.css("--muted"), borderWidth: 1.5, pointRadius: 0 });
      ds.push({ type: "line", label: "Median Zeitraum", data: [{ x: x(P.von), y: r.median.P }, { x: x(P.bis), y: r.median.P }], borderColor: C.css("--accent"), borderWidth: 2, pointRadius: 0 });
    }
    const mon = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
    C.chart("c-dev-" + i, { type: "scatter", data: { datasets: ds }, options: { animation: false, parsing: false,
      scales: { x: { type: "linear", min: lo - 3, max: hi + 3, ticks: { maxTicksLimit: innerWidth < 560 ? 4 : 6, callback: (v) => { const d = new Date(v * DAY); return `${mon[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}`; } }, grid: { display: false } },
        y: { ticks: { maxTicksLimit: 4 }, title: { display: true, text: M.unit, font: { size: 11 } } } },
      plugins: { legend: { display: false }, tooltip: { filter: (it) => it.raw && it.raw.p, callbacks: { label: (c) => { const p = c.raw.p, q = p.q || {};
        return `${C.dateCH(p.date)} · ${p.name || ""}: ${C.fmt(p.v, M.dec)} ${M.unit}${r.metric === "rad200" ? ` bei ${C.fmt(p.x)} W` : r.metric === "lauf330" ? ` bei ${F.pace(p.x)}/km` : ""}${q.n ? ` (${q.n} ${q.n === 1 ? "Block" : "Blöcke"})` : ""}${q.status === "vorschau" ? " · Vorschau" : ""}`; } } } } } });
  }
  function how(C, res) {
    const F = window.FK, E = F.EW, dv = (C.D.versions || {}).entwicklung;
    const rows = res.ergebnisse.map((r) => `<tr><td>${C.esc(r.label)}</td><td>${r.n.P} / ${r.n.R}</td><td>${r.median ? C.fmt(r.median.P, F.EW_METRIKEN[r.metric].dec) + " / " + C.fmt(r.median.R, F.EW_METRIKEN[r.metric].dec) : "–"}</td><td>${r.diff != null ? C.fmt(r.diff, 1) : "–"}</td><td>${r.ci90 ? C.fmt(r.ci90[0], 1) + " bis " + C.fmt(r.ci90[1], 1) : "–"}</td><td>${r.status}</td><td>${Object.values(r.ausgeschlossen).reduce((s, v) => s + v, 0)}</td></tr>`).join("");
    return `<p>Jede Aussage vergleicht den Median des Zeitraums mit dem Median der Referenz. Je Aktivität zählt ein Wert (Median ihrer Blöcke), damit eine lange Einheit nicht mehrfach zählt.</p>
      <ul class="flags"><li>Rad: gleichmässige 10-min-Blöcke ab Minute 10 mit Ø 190–210 W, 30-s-Mittel schwanken höchstens 10 %, nie unter 75 %, höchstens 3 % ohne Treten; je Gerätesystem getrennt (Rolle, Rennrad, MTB), nie gemischt.</li>
        <li>Laufen: 10-min-Blöcke ab Minute 10 mit Ø 5:20–5:40/km auf der Strasse, Steigung höchstens ±2 %, höchstens 15 m Anstieg; Laufband und Trail ausgeschlossen.</li>
        <li>Laktat: nur bestätigte Stufentests desselben Protokolls, Wert bei fixer Leistung linear zwischen zwei gemessenen Stufen, nie ausserhalb. CSS: nur eingetragene 400/200-m-Tests, CSS = (T400 − T200) / 2.</li>
        <li>Guards: mindestens ${E.minN} Messungen je Zeitraum (Laktat und CSS: je 1, dann höchstens «unklar»); ausgeschlossen werden Hitze ab ${E.hitze} °C (Wetterstation), Höhe ab ${E.hoehe} m (draussen), Puls im Block um mehr als ${E.dhrMax} bpm steigend oder fallend, Ausreisser mehr als ${E.madK} MAD vom Median (ab 5 Werten).</li>
        <li>Unsicherheit: 90-%-Intervall des Medianunterschieds aus ${E.boot} Bootstrap-Ziehungen mit festem Startwert (gleiche Daten = gleiches Ergebnis).</li>
        <li>Urteil: «verbessert» bzw. «verschlechtert» nur, wenn der Unterschied mindestens die Messschwelle erreicht (Puls 3 bpm, Laktat 0,3 mmol/l, CSS 2 s/100 m) und das Intervall 0 nicht einschliesst; unter der Schwelle mit 0 im Intervall «stabil», sonst «unklar». Unter 6 Messungen je Seite: «vorläufig».</li></ul>
      <div class="tablewrap"><table class="t"><tr><th>Kennzahl</th><th>n Zeitraum / Ref.</th><th>Median Zeitraum / Ref.</th><th>Unterschied</th><th>90-%-Intervall</th><th>Urteil</th><th>ausgeschl.</th></tr>${rows}</table></div>
      <p class="hint">Regeln ${F.VERSIONS.entwicklung}, Blöcke ${dv ? (typeof dv === "string" ? dv : dv.v) : "eb-1.0"}. Text aus festen Regeln erzeugt (kein Sprachmodell); er darf umformuliert, aber Zahlen und Unsicherheit dürfen nicht verändert werden. Keine medizinische Diagnose, keine Trainingsanweisung.</p>`;
  }
  /* ======================= Heute: Tagesurteil, Datenqualität, drei Kennzahlen (A12) ======================= */
  /** Datenqualität als Liste: was vorhanden ist und was fehlt – fehlende Werte werden nie als «normal» gezeigt. */
  V.datenqualitaet = function (r, g) {
    const I = r.indikatoren, L = [];
    L.push(I.hrv.status === "unbekannt" ? { ok: false, t: I.hrv.grund } : { ok: true, t: `HRV vorhanden (${I.hrv.n7} von 7 Nächten)` });
    L.push(I.rhr.status === "unbekannt" ? { ok: false, t: I.rhr.grund } : { ok: true, t: "Ruhepuls vorhanden" });
    L.push(I.schlaf.status === "unbekannt" ? { ok: false, t: "letzte Schlafnacht fehlt" } : { ok: true, t: "Schlaf der letzten Nacht vorhanden" });
    L.push(I.befinden.status === "nicht angegeben" ? { ok: false, t: "subjektives Befinden fehlt" } : { ok: true, t: "Befinden eingetragen" });
    if (g) {          // V6.1 wellness-1.0: Garmins eigene Werte – gezeigt, nicht in die Ampel eingerechnet
      L.push(g.readiness != null ? { ok: true, t: `Garmin-Readiness ${g.readiness}${g.wort ? ` (${g.wort})` : ""}` } : { ok: false, t: "Garmin-Readiness von heute fehlt" });
      L.push(g.bodyBattery != null ? { ok: true, t: `Body Battery beim Aufwachen ${g.bodyBattery}` } : { ok: false, t: "Body Battery beim Aufwachen fehlt" });
      L.push(g.stressGestern != null ? { ok: true, t: `Stress gestern Ø ${g.stressGestern}` } : { ok: false, t: "Stress von gestern fehlt" });
    }
    return L;
  };
  /** V6.1 datenlage-1.0: je Wert seit wann vorhanden und wie lückenlos (abgeschlossene Tage bis gestern). */
  V.datenlage = function (C) {
    if (!window.V61) return "";
    const day = C.iso(C.today), bef = window.V5UI && window.V5UI.befinden ? window.V5UI.befinden().map((b) => b.date) : null;
    const L = window.V61.datenlage(C.D.days, day, bef);
    return `<details class="td-lage"><summary>Datenlage je Wert – seit wann, wie lückenlos</summary>
      <div class="tablewrap"><table class="t td-lage-t" data-keine-liste><tr><th class="l">Wert</th><th>seit</th><th>30 T.</th><th>365 T.</th></tr>${L.map((r) => `<tr><td class="l">${C.esc(r.label)}</td>
        <td>${r.seit ? C.dateCH(r.seit) : "–"}</td><td>${r.n30}</td><td>${r.n365}</td></tr>`).join("")}</table></div>
      <p class="hint">Tage mit Wert in den letzten 30 bzw. 365 abgeschlossenen Tagen (bis gestern); fehlende Tage bleiben fehlend. Readiness und Stress holt das Nacht-Update rückwirkend nach (20 Tage je Nacht; Readiness liefert Garmin erst ab Spätsommer 2024); Body Battery gibt es ab jetzt.</p></details>`;
  };
  V.heute = function (C, r) {
    const box = $("today-main"); if (!box) return;
    const D = C.D, day = C.iso(C.today), I = r.indikatoren, F = window.FK;
    const lastSleep = D.days.filter((d) => d.date <= day && d.sleepH > 0).at(-1);
    const nacht = (iso) => { const p = F.addDays(iso, -1); return `Nacht ${C.dateCH(p).replace(/\.\d{4}$/, ".")}–${C.dateCH(iso).replace(/\.\d{4}$/, ".")}`; };
    const head = { bereit: "Bereit", normal: "Normal", vorsichtig: "Vorsicht bei Intensität", "nicht beurteilbar": "Nicht beurteilbar" }[r.status];
    const dq = V.datenqualitaet(r, window.V61 ? window.V61.garminTag(D.days, day) : null);
    const tile = (lab, val, sub, miss) => `<div class="${miss ? "miss" : ""}"><span>${lab}</span><b>${val}</b><small>${sub}</small></div>`;
    const hrvT = I.hrv.status === "unbekannt" ? tile("HRV, Ø 7 Nächte", "fehlt", C.esc(I.hrv.grund), true)
      : tile("HRV, Ø 7 Nächte", `${I.hrv.wert7} ms`, `Referenz ${I.hrv.refLo}–${I.hrv.refHi} ms (${I.hrv.referenz}) · ${C.esc(I.hrv.status)}`);
    const rhrT = I.rhr.status === "unbekannt" ? tile("Ruhepuls, Ø 3 Tage", "fehlt", C.esc(I.rhr.grund), true)
      : tile("Ruhepuls, Ø 3 Tage", `${C.fmt(I.rhr.wert3, 0)} bpm`, `Referenz ${C.fmt(I.rhr.ref, 0)} bpm (${I.rhr.referenz}) · ${C.esc(I.rhr.status)}`);
    const sT = I.schlaf.status === "unbekannt"
      ? tile(`Schlaf, ${nacht(day)}`, "fehlt", lastSleep ? `zuletzt erfasst: ${nacht(lastSleep.date)}, ${window.ZEIT.std(lastSleep.sleepH)} – zählt heute nicht` : "keine Schlafdaten", true)
      : tile(`Schlaf, ${nacht(day)}`, `${window.ZEIT.std(I.schlaf.wert)}`, `${I.schlaf.score != null ? `Garmin-Schlafwert ${I.schlaf.score} von 100 · ` : ""}${I.schlaf.bedarf != null ? `Bedarf ${window.ZEIT.std(I.schlaf.bedarf)} · ` : ""}${C.esc(I.schlaf.status)}${I.schlaf.ref != null ? ` (Ø 28 Tage ${window.ZEIT.std(I.schlaf.ref)})` : ""}`);
    // readiness-3.0: Erholung der Nacht (HRV und Ruhepuls dieser Nacht gegen die 60 Tage) als eigene Kachel
    const E = I.erholung, eT = !E ? "" : E.wert == null ? tile("Erholung der Nacht", "fehlt", C.esc(E.grund || "keine Werte"), true)
      : tile("Erholung der Nacht", `${E.wert} %`, `${C.esc(E.quelle || "")} gegen deine 60 Tage · ${C.esc(E.status)}${E.status === "tief" ? " (Warnzeichen)" : E.status === "mittel" ? " (für «bereit» ab 50 %)" : ""}`);
    box.innerHTML = `<div class="td-verdict rd-${r.status.replace(/ /g, "-")}"><b>${head}</b><span>${C.esc(r.empfehlung)}</span></div>
      <p class="td-dq${dq.some((x) => !x.ok) ? " keep" : ""}"><span>Datenqualität:</span> ${dq.map((x) => `<i class="${x.ok ? "ok" : "no"}">${x.ok ? "✓" : "–"} ${C.esc(x.t)}</i>`).join("")}</p>
      <div class="td-tiles">${eT}${hrvT}${rhrT}${sT}</div>${V.datenlage(C)}`;
  };
  /* V5.8 Ringe (ringe-1.0): Erholung, Schlaf, Belastung je 0–100 % mit Wochenverlauf. Angezeigt wird der letzte Tag mit
   * Morgenwerten (die Werte von heute kommen mit dem Garmin-Update in der Nacht) – immer mit Datum, nie eine andere Nacht. */
  const RG = { n: 7, sel: null, fokus: null };   // fokus (V9.57.0 ringe-tippen-1.0): null | "erholung" | "schlaf" | "belastung" – der angetippte Ring steht im Verlauf im Vordergrund
  /** stand-1.0: die Zeile «Daten: Morgen-Update 07:04 · vor 54 min · nächstes ca. 09:15»; wird beim Zurückkehren in die App neu gerechnet (V.standAktualisieren) */
  let STAND_C = null;
  const standZeile = (C, mitNaechstem) => { const F = window.FK, s = F.standAlter(C.D, new Date()); return s ? `<span class="rg-stand${s.alt ? " alt" : ""}" data-stand="${mitNaechstem ? "1" : "0"}">${C.esc(F.standText(s, mitNaechstem))}</span>` : ""; };
  V.standAktualisieren = function () {
    if (!STAND_C || !window.FK || typeof document.querySelectorAll !== "function") return;
    const C = STAND_C, F = window.FK, s = F.standAlter(C.D, new Date());
    document.querySelectorAll("[data-stand]").forEach((el) => { if (!s) return; el.textContent = F.standText(s, el.dataset.stand === "1"); el.classList.toggle("alt", !!s.alt); });
  };
  /** Gemeinsame Basis der Ringe-Karte und ihrer kleinen Fassung auf «Heute»: der jüngste Tag mit Morgenwerten (höchstens 8 Tage zurück), die Tage davor, bis dahin eingespielte Einheiten. */
  function ringeBasis(C, n) {
    const F = window.FK, D = C.D, heute = C.iso(C.today), isN = (v) => typeof v === "number" && isFinite(v);
    let tag = heute;
    for (let i = 0; i < 8; i++) { const d = F.addDays(heute, -i), r = (D.days || []).find((x) => x.date === d); if (r && (isN(r.hrv) || isN(r.rhr) || isN(r.sleepScore))) { tag = d; break; } }
    const aktBis = F.aktivitaetenBis ? F.aktivitaetenBis(D) : null;
    const T = F.ringeVerlauf(D.days, D.activities, tag, n, { aktBis, lthr: F.lthrAus(D) });
    return { F, D, heute, tag, aktBis, T, r: T[T.length - 1] };
  }
  /** o (nur Belastung, belastung-21-1.0): { max: 21, text: "12,4", unit: "von 21" } – der Ring füllt sich v/max, die Zahl steht ohne Prozentzeichen */
  const RING_KEY = { Erholung: "erholung", Schlaf: "schlaf", Belastung: "belastung" };   // V9.57.0 ringe-tippen-1.0: jeder Ring ist antippbar
  const ringStueck = (C, v, color, label, sub, leer, o) => `<div class="rg${v == null ? " miss" : ""}" data-ring="${RING_KEY[label] || ""}" role="button" tabindex="0" aria-label="${label}: Verlauf der letzten Tage">${C.ringSVG(v == null ? 0 : v / (o ? o.max : 100), v == null ? C.css("--muted") : color, v == null ? "–" : o ? o.text : v + " %", v == null ? leer || "fehlt" : o ? o.unit : "", label)}<b class="${v == null ? "" : "rg-l"}" style="${v == null ? "" : `--rc:${color}`}">${label}</b><small>${sub}</small></div>`;
  V.ringe = function (C) {
    const box = $("ringe"); if (!box || !window.FK) return;
    const { F, D, heute, tag, aktBis, T, r } = ringeBasis(C, RG.n);
    const WH = F.WHOOP, zf = (v) => F.zonenFarbe(v) || C.css("--muted");   // ringe-whoop-1.0: Farben der WHOOP-Richtlinien, Erholung nach Zone
    const ring = (v, color, label, sub, leer, o) => ringStueck(C, v, color, label, sub, leer, o);
    const rS = (x) => (x.strain == null ? null : { max: F.STRAIN_MAX, text: C.fmt(x.strain, 1), unit: "von 21" });
    const e = r.erholung, sE = e == null ? (r.hrv == null && r.rhr == null ? "keine Morgenwerte" : "zu wenig Referenz (unter 14 Tage)") : `${r.hrv != null ? `HRV ${C.fmt(r.hrv, 0)} ms` : "HRV fehlt"} · ${r.rhr != null ? `Ruhepuls ${C.fmt(r.rhr, 0)}` : "Ruhepuls fehlt"}<br>gegen deine 60 Tage${r.quelleE && /nur/.test(r.quelleE) ? ` (${C.esc(r.quelleE)})` : ""}`;
    const sS = r.schlaf == null ? "Nacht fehlt – keine andere Nacht eingesetzt" : `Garmin-Schlafwert (0–100)${r.sleepH != null ? `<br>geschlafen ${F.schlafDauerText(r.sleepH, r.bedarfH, window.ZEIT.std)}` : ""}`;
    // V6.4.4 (D6, D13): Tag noch nicht eingespielt → offen; «Fitness am Vortag», weil die Kennzahlen oben die Fitness von heute zeigen
    const teil = F.tagLaeuft(D) && r.date === heute;   // V9.7 tag-update-1.0: der Tag läuft noch, gezählt sind die Einheiten bis zum letzten Update
    const alT = F.alltagText(r.alltag, C.fmt), alS = F.alltagStufe(r.alltag, C.fmt);   // alltag-1.0: nur Anzeige, an Tagen ohne Einheit
    const sB = r.belastungOffen ? "noch offen – die Einheiten des Tages kommen mit dem nächsten Update" : r.belastung == null ? "zu wenig Daten für die Fitness"
      : `${teil ? `Bisher heute${F.einheitenBisText(D)}: ` : ""}${F.strainStufe(r.strain)} · Tageslast ${C.fmt(r.tss, 0)} bei Fitness ${C.fmt(r.ctl, 0)} (Vortag)<br>${r.tssAlltag != null && r.tssAlltag >= 0.5 ? C.esc(F.alltagPulsText(r, C.fmt)) + " · " : ""}${r.tssE ? "10,5 = so viel wie deine Fitness" : teil ? "noch keine Einheit" : "Ruhetag"}${alT ? `<br>${C.esc(alT)}${alS ? ` · ${C.esc(alS)}` : ""}` : ""}`;
    box.innerHTML = ring(e, zf(e), "Erholung", sE) + ring(r.schlaf, WH.schlaf, "Schlaf", sS) + ring(r.strain, WH.belastung, "Belastung", sB, r.belastungOffen ? "offen" : null, rS(r));
    STAND_C = C;
    if (typeof box.querySelectorAll === "function") box.querySelectorAll(".rg[data-ring]").forEach((el) => {
      const k = el.dataset.ring, wahl = () => { RG.fokus = RG.fokus === k ? null : k; V.ringe(C); };
      el.classList.toggle("fokus", RG.fokus === k); el.setAttribute("aria-pressed", String(RG.fokus === k)); el.onclick = wahl;
      el.onkeydown = (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); wahl(); } };
    });
    $("ringe-sub").innerHTML = `${tag === heute ? `Heute, ${C.dateCH(tag)}` : `Stand ${C.dateCH(tag)} – die Morgenwerte von heute fehlen noch (Band mit der Garmin-App synchronisieren, das nächste Update holt sie)`}<br>${standZeile(C, true)}`;
    // ringe-graf-1.0 (Silas 4.12.2026: «den Graf so wie bei Whoop»): Erholung als graue Linie mit Hohlpunkten in der Farbe der Zone und Prozentwert, Belastung blau,
    // links blaue, rechts nach Zone gefärbte Achse (0/33/66/100), der gewählte Tag hell hinterlegt; Schlaf bleibt als dünne Linie ohne Werte. Bei 28 Tagen ohne Werte an den Punkten.
    const kompakt = RG.n > 7, hell = document.documentElement.getAttribute("data-theme") === "light", n = T.length;
    let selI = T.findIndex((x) => x.date === RG.sel); if (selI < 0) selI = n - 1;
    const fg = C.css("--fg"), mu = C.css("--muted"), grau = hell ? "rgba(0,0,0,.4)" : "rgba(255,255,255,.42)", fuell = hell ? "#ffffff" : "#1b2428";
    const labs = T.map((x, i) => (kompakt ? [F.wochentag(x.date), F.datumKurz(x.date)] : F.achsenLabel(x.date, i)));
    const pr = kompakt ? 3 : 6, pw = kompakt ? 2 : 3, lw = kompakt ? 1.75 : 2.5;
    const hohl = (farben) => ({ pointRadius: pr, pointHoverRadius: pr, pointBorderWidth: pw, pointBackgroundColor: fuell, pointBorderColor: farben });
    // ringe-tippen-1.0: der angetippte Ring steht im Vordergrund (dicker, mit Werten), die anderen treten zurück (blass, ohne Werte)
    const fk = RG.fokus, dim = (k) => !!fk && fk !== k, al = (c, a) => (typeof c === "string" && /^#[0-9a-fA-F]{6}$/.test(c) ? c + a : c);
    // belastung-21-1.0: links die Belastung von 0 bis 21 (Marken 0/7/14/21, gleiche Höhe wie 0/33/66/100 rechts), rechts die Erholung in Prozent
    const achse = (pos, farbe) => { const l = pos === "left", mx = l ? F.STRAIN_MAX : 100, st = l ? [0, 7, 14, 21] : [0, 33, 66, 100];
      return { position: pos, min: 0, max: mx, border: { display: false }, grid: { display: l }, afterBuildTicks: (ax) => { ax.ticks = st.map((value) => ({ value })); },
        ticks: { color: farbe, font: { size: 12, weight: "700" }, callback: (v) => (l ? String(v) : v + "%"), padding: 4 } }; };
    const band = { id: "rgBand", beforeDatasetsDraw(ch) {
      const a = ch.chartArea, c = ch.ctx, px = ch.scales.x.getPixelForValue(selI), w = (a.width / n) * 0.86;
      c.save(); c.fillStyle = hell ? "rgba(0,0,0,.06)" : "rgba(255,255,255,.09)"; c.beginPath();
      if (c.roundRect) c.roundRect(px - w / 2, a.top - 14, w, ch.height - a.top + 10, 10); else c.rect(px - w / 2, a.top - 14, w, ch.height - a.top + 10);
      c.fill(); c.restore(); } };
    const werte = { id: "rgWerte", afterDatasetsDraw(ch) {
      if (kompakt) return;
      const a = ch.chartArea, c = ch.ctx, mB = ch.getDatasetMeta(1).data, mE = ch.getDatasetMeta(2).data;
      const yE = mE.map((p, i) => (T[i].erholung == null ? null : p.y)), yB = mB.map((p, i) => (T[i].strain == null ? null : p.y));
      const S = F.labelSeiten(yE, yB, { h: 14, d: 16, r: pr + pw / 2, oben: 2, unten: a.bottom + 8 });
      c.save(); c.font = `700 13px ${C.css("--f-display") || "system-ui"}, system-ui, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle";
      T.forEach((x, i) => {
        if (yE[i] != null && !dim("erholung")) { c.fillStyle = F.zonenFarbe(x.erholung); c.fillText(x.erholung + "%", mE[i].x, yE[i] + (S.e[i] === "oben" ? -16 : 16)); }
        if (yB[i] != null && !dim("belastung")) { c.fillStyle = WH.belastung; c.fillText(C.fmt(x.strain, 1), mB[i].x, yB[i] + (S.b[i] === "oben" ? -16 : 16)); }
        if (fk === "schlaf" && x.schlaf != null) { const p = ch.getDatasetMeta(0).data[i]; c.fillStyle = WH.schlaf; c.fillText(x.schlaf + "%", p.x, p.y - 14); }
      });
      c.restore(); } };
    C.chart("c-ringe", { type: "line", plugins: [band, werte], data: { labels: labs, datasets: [
      // Schlaf auf der rechten Achse 0–100 % (V9.57.0: sie hing seit der 0–21-Skala der Belastung an der linken Achse und lag ausserhalb der Grafik)
      { label: "Schlaf", data: T.map((x) => x.schlaf), yAxisID: "y2", borderColor: WH.schlaf + (fk === "schlaf" ? "FF" : dim("schlaf") ? "40" : "B3"), backgroundColor: al(WH.schlaf, dim("schlaf") ? "40" : "FF"), borderWidth: fk === "schlaf" ? lw : 1.5, pointRadius: fk === "schlaf" ? pr : kompakt ? 1.5 : 2.5, pointHoverRadius: 3, tension: 0, spanGaps: false },
      Object.assign({ label: "Belastung", data: T.map((x) => x.strain), yAxisID: "y", borderColor: WH.belastung + (fk === "belastung" ? "FF" : dim("belastung") ? "33" : "99"), borderWidth: dim("belastung") ? 1.5 : lw, tension: 0, spanGaps: false }, hohl(dim("belastung") ? al(WH.belastung, "40") : WH.belastung)),
      Object.assign({ label: "Erholung", data: T.map((x) => x.erholung), yAxisID: "y2", borderColor: dim("erholung") ? (hell ? "rgba(0,0,0,.14)" : "rgba(255,255,255,.14)") : fk === "erholung" ? (hell ? "rgba(0,0,0,.7)" : "rgba(255,255,255,.75)") : grau, borderWidth: dim("erholung") ? 1.5 : lw, tension: 0, spanGaps: false }, hohl(T.map((x) => (dim("erholung") ? al(zf(x.erholung), "40") : zf(x.erholung)))))] },
      options: { animation: false, layout: { padding: { top: 16, right: 2 } }, interaction: { mode: "index", intersect: false },
        onClick: (ev, _el, ch) => { const i = Math.round(ch.scales.x.getValueForPixel(ev.x)); if (i >= 0 && i < n && T[i].date !== T[selI].date) { RG.sel = T[i].date; V.ringe(C); } },
        scales: { x: { offset: true, grid: { display: false }, border: { display: false },
            ticks: { autoSkip: kompakt, maxTicksLimit: kompakt ? (innerWidth < 560 ? 5 : 8) : 7, maxRotation: 0, color: (cx) => (cx.index === selI ? fg : mu), font: (cx) => ({ size: 12, weight: cx.index === selI ? "700" : "400" }) } },
          y: achse("left", WH.belastung), y2: achse("right", (cx) => F.zonenFarbe(cx.tick ? cx.tick.value : 0) || mu) },
        plugins: { legend: { display: false }, tooltip: { enabled: kompakt, callbacks: { title: (it) => { const x = T[it[0].dataIndex]; return `${F.wochentag(x.date)}, ${C.dateCH(x.date)}`; },
          label: (c) => `${c.dataset.label}: ${c.raw == null ? "fehlt" : c.dataset.label === "Belastung" ? C.fmt(c.raw, 1) + " von 21" : c.raw + " %"}`,
          afterBody: (it) => { const x = T[it[0].dataIndex]; return [`HRV ${x.hrv ?? "–"} ms · Ruhepuls ${x.rhr ?? "–"}`, `Schlaf ${x.sleepH != null ? window.ZEIT.std(x.sleepH) : "–"} · Tageslast ${x.belastungOffen ? "noch offen" : C.fmt(x.tss, 0)}${F.alltagPulsText(x, C.fmt) ? ` (${F.alltagPulsText(x, C.fmt)})` : ""}`]; } } } } } });
    const fz = $("ringe-fokus");
    if (fz) {
      const x = T[selI], wt = `${F.wochentag(x.date)} ${C.dateCH(x.date)}`;
      const text = { erholung: `<b>Erholung</b> am ${wt}: ${x.erholung == null ? "fehlt" : x.erholung + " %"}${x.hrv != null || x.rhr != null ? ` (HRV ${x.hrv != null ? C.fmt(x.hrv, 0) + " ms" : "–"}, Ruhepuls ${x.rhr != null ? C.fmt(x.rhr, 0) : "–"})` : ""}. HRV und Ruhepuls dieses Morgens gegen deine eigenen 60 Tage; 50 % = ein für dich typischer Morgen.`,
        schlaf: `<b>Schlaf</b> am ${wt}: Garmin-Schlafwert ${x.schlaf == null ? "fehlt" : x.schlaf + " von 100"}${x.sleepH != null ? `, geschlafen ${F.schlafDauerText(x.sleepH, x.bedarfH, window.ZEIT.std)}` : ""}. Der Wert gehört zur Nacht davor.`,
        belastung: `<b>Belastung</b> am ${wt}: ${x.belastungOffen ? "noch offen" : x.strain == null ? "zu wenig Daten" : `${C.fmt(x.strain, 1)} von 21, Tageslast ${C.fmt(x.tss, 0)}${F.alltagPulsText(x, C.fmt) ? ` (${F.alltagPulsText(x, C.fmt)})` : ""} bei Fitness ${C.fmt(x.ctl, 0)} (Vortag)`}. 10,5 = so viel wie deine Fitness.` }[fk];
      fz.hidden = !text; fz.innerHTML = text ? `${text} <span class="rg-fokus-aus">Nochmals antippen zeigt alles.</span>` : "";
    }
    // ringe-tage-1.0: die letzten 7 Tage als Liste unter der Grafik, neuester oben, mit Wochentag und Datum; bei «28 Tage» bleibt es bei 7 Zeilen
    const Z = F.ringeZeilen(RG.n === 7 ? T : F.ringeVerlauf(D.days, D.activities, tag, 7, { aktBis, lthr: F.lthrAus(D) }), heute);
    const zelle = (v, farbe, klein, text) => `<td${v == null ? ' class="miss"' : ""}>${v == null ? "" : `<i class="pt" style="background:${farbe}"></i>`}<b>${v == null ? "–" : text || v + " %"}</b><small>${klein}</small></td>`;
    $("ringe-tage").innerHTML = `<table class="rg-tab"><thead><tr><th scope="col">Tag</th><th scope="col">Erholung</th><th scope="col">Schlaf</th><th scope="col">Belastung</th></tr></thead><tbody>${Z.map((z) =>
      `<tr data-date="${z.date}"${z.date === T[selI].date ? ' class="sel"' : ""}><th scope="row"><b>${z.wt}</b> ${z.datum}${z.bezug ? `<small>${z.bezug}</small>` : ""}</th>`
      + zelle(z.erholung, zf(z.erholung), z.hrv != null || z.rhr != null ? `HRV ${z.hrv != null ? C.fmt(z.hrv, 0) + " ms" : "–"}<br>Ruhepuls ${z.rhr != null ? C.fmt(z.rhr, 0) : "–"}` : "keine Werte")
      + zelle(z.schlaf, WH.schlaf, z.sleepH != null ? window.ZEIT.std(z.sleepH) : "fehlt")
      + zelle(z.strain, WH.belastung, z.offen ? "noch offen" : z.strain == null ? "zu wenig Daten" : `Last ${C.fmt(z.tss, 0)}${z.tssAlltag != null && z.tssAlltag >= 0.5 ? ` (Alltag ${C.fmt(z.tssAlltag, 0)})` : ""}${F.alltagText(z.alltag, C.fmt, true) ? `<br>${C.esc(F.alltagText(z.alltag, C.fmt, true))}` : ""}`, z.strain == null ? "" : C.fmt(z.strain, 1)) + "</tr>").join("")}</tbody></table>`;
    const tab = typeof $("ringe-tage").querySelector === "function" ? $("ringe-tage").querySelector("table") : null; if (tab && tab.dataset) tab.dataset.fokus = fk || "";
    $("ringe-tage").querySelectorAll("tr[data-date]").forEach((tr) => { tr.onclick = () => { RG.sel = tr.dataset.date; V.ringe(C); }; });
    const miss = T.filter((x) => x.erholung == null || x.schlaf == null).length;
    $("ringe-note").textContent = `Erholung und Schlaf von 0 bis 100 %, die Belastung wie bei WHOOP von 0 bis 21 (leicht bis 9,9, mittel 10–13,9, hoch 14–17,9, maximal ab 18), mehr = mehr. Erholung: HRV und Ruhepuls dieses Morgens gegen deine eigenen 60 Tage davor (50 % = für dich typischer Morgen, 84 % = eine Standardabweichung besser). Schlaf: Garmin-Schlafwert der Nacht davor. Belastung: Trainingslast des Tages (Einheiten plus der Puls deines Bands ausserhalb der Einheiten, ab 70 Schlägen und vom Ruhepuls aus gewichtet; in Einheiten zählt nur die Einheit, weil das Band dort oft zu tief misst) gegen deine Fitness am Vortag (10,5 von 21 = Tageslast so gross wie die Fitness, 15,8 = doppelt so gross; 21 = ein Vielfaches; die Skala ist die von WHOOP, die Rechnung ist deine eigene aus der Trainingslast); ein Tag, dessen Einheiten noch nicht eingespielt sind, bleibt offen. Alltag (alltag-1.0): aktive Kilokalorien und Schritte laut Garmin, nur an Tagen ohne Einheit gezeigt und gegen deine eigenen Tage ohne Einheit eingeordnet; nicht in Belastung, Fitness, Form oder Ampel eingerechnet, weil sich der Alltag an Trainingstagen nicht von den Einheiten trennen lässt. Lücken bleiben leer${miss ? ` (an ${miss} von ${T.length} Tagen fehlt mindestens ein Wert)` : ""}. Graf wie bei WHOOP: Erholung als graue Linie, die Punkte in der Farbe der Zone (grün ab 67 %, gelb 34–66 %, rot bis 33 %), Belastung blau, Schlaf dünn und hellblau; tippe einen Tag an, dann ist er hervorgehoben und in der Liste markiert. Kein medizinisches Mass. Regel ${F.VERSIONS.ringe}, Liste ${F.VERSIONS.ringe_tage}, Farben ${F.VERSIONS.ringe_farben}, Graf ${F.VERSIONS.ringe_graf}, Skala ${F.VERSIONS.belastung_skala}, Stand ${F.VERSIONS.stand}.`;
    $("ringe-range").querySelectorAll("button").forEach((b) => { b.setAttribute("aria-pressed", String(+b.dataset.n === RG.n)); b.onclick = () => { RG.n = +b.dataset.n; V.ringe(C); }; });
  };
  /** ringe-heute-1.0: kleine Fassung der Karte auf «Heute»: die drei Ringe des jüngsten Morgens, ein Satz zu den Messwerten und der Weg zum Verlauf (Analyse → Belastung und Erholung). */
  /** V9.52.0 tagesform-1.0: ein Tageswert (frisch / mittel / müde) aus Erholung der Nacht, Ampel, Check-in und Belastung, mit den Gründen – nur für heute. Was er mit der
   *  Grundlage macht, steht im Täglichen Coach (Anlass «Tagesform»). */
  function tagesformZeile(C, F, istHeute) {
    if (!istHeute || !window.TF || !F.readiness) return "";
    let tf = null;
    try { tf = window.TF.wert(F.readiness(C.D.days, C.D.activities, window.V5UI && window.V5UI.befinden ? window.V5UI.befinden() : [], C.iso(C.today))); } catch (e) { console.error(e); }
    if (!tf) return "";
    const farbe = { frisch: F.zonenFarbe(80), mittel: F.zonenFarbe(45), muede: F.zonenFarbe(20) }[tf.stufe] || C.css("--muted");
    const grund = tf.stufe === "unklar" ? "die Morgenwerte von heute fehlen noch" : tf.stufe === "krank" ? "Ruhetag" : tf.gruende.slice(0, 3).join(" · ");
    const hinweis = tf.stufe === "muede" ? " Die lockere Einheit (Rad oder Lauf) kann heute ruhiger sein – siehe Vorschlag im Coach." : "";
    return `<p class="rg-tagesform" data-tagesform="${C.esc(tf.stufe)}"><span class="rg-tf-punkt" style="background:${farbe}" aria-hidden="true"></span><b>Tagesform: ${C.esc(tf.wort)}</b>${grund ? ` – ${C.esc(grund)}.` : ""}${hinweis}</p>`;
  }
  /** V9.56.0 tagesform-beleg-1.0: Beleg als kleine Tabelle (Tagesform des Morgens → Puls bei gleicher Leistung gegenüber den 60 Tagen davor); auch im Bereitschaft-Blatt. */
  V.belegHTML = function (C, B) {
    if (!B) return "";
    const name = { frisch: "frisch", mittel: "mittel", muede: "müde" };
    const wert = (g) => (g.mittel == null ? (g.n ? "zu wenige" : "–") : `${g.mittel > 0 ? "+" : g.mittel < 0 ? "−" : "±"}${C.fmt(Math.abs(g.mittel), 1)} bpm`);
    const tab = `<div class="tablewrap"><table class="t rd-pruef-t" data-keine-liste><tr><th>Tagesform</th><th>Anzahl</th><th>Puls Δ</th></tr>${B.gruppen.map((g) => `<tr><td>${C.esc(name[g.k] || g.k)}</td><td>${g.n}</td><td>${wert(g)}</td></tr>`).join("")}</table></div>`;
    return `<p class="rg-beleg-satz"><b>Beleg an deinen Daten:</b> ${C.esc(B.text)}</p>${tab}<p class="hint">${B.n} gleichmässige Blöcke${B.von ? ` vom ${C.dateCH(B.von)} bis ${C.dateCH(B.bis)}` : ""}; Puls Δ = Puls bei gleicher Leistung gegenüber deinen 60 Tagen davor. Beobachtung, kein Beweis: Hitze, Höhe und Trinken wirken mit. Regel ${C.esc(B.v)}.</p>`;
  };
  let BELEG = null;
  /** V9.56.0 wochenurteil-1.0: «Woche: zu hart / passt / Luft nach oben» mit Gründen, Vorschlag und Beleg (die Prüfung rechnet erst beim Aufklappen). */
  function wochenZeile(C, F, istHeute) {
    if (!istHeute || !window.WU || !window.TF) return "";
    let u = null;
    try { u = window.WU.baue(F, window.TF, C.D.days, C.D.activities, window.V5UI && window.V5UI.befinden ? window.V5UI.befinden() : [], C.iso(C.today)); } catch (e) { console.error(e); }
    if (!u || u.urteil === "unklar") return "";
    const farbe = { zu_hart: F.zonenFarbe(20), passt: F.zonenFarbe(80), luft: C.css("--accent"), krank: C.css("--muted") }[u.urteil] || C.css("--muted");
    const t = u.tage, kurz = u.urteil === "krank" ? "erst gesund werden" : `${t.muede} von ${t.bekannt} Morgen müde, ${t.frisch} frisch`;
    const gruende = `<ul class="rg-woche-gr">${u.gruende.map((g) => `<li>${C.esc(g)}</li>`).join("")}</ul>`;
    const vor = u.vorschlag ? `<p class="rg-woche-vor"><b>Vorschlag:</b> ${C.esc(u.vorschlag.text)}</p>` : "";
    const link = u.urteil === "zu_hart" || u.urteil === "luft" ? `<p class="rg-woche-link"><a href="#plan-einstellungen">Planeinstellungen öffnen ›</a> (Steigerung)</p>` : "";
    return `<details class="rg-woche" data-urteil="${C.esc(u.urteil)}"><summary><span class="rg-tf-punkt" style="background:${farbe}" aria-hidden="true"></span><span class="rg-woche-t"><b>Woche: ${C.esc(u.wort)}</b> – ${C.esc(kurz)}. <span class="rg-woche-auf">Warum? ›</span></span></summary>
      <div class="rg-woche-mehr">${gruende}${vor}${link}<div class="rg-beleg" data-beleg><p class="hint">Beleg wird berechnet …</p></div><p class="rg-woche-hin">${C.esc(u.hinweis)} Regel ${C.esc(u.v)}.</p></div></details>`;
  }
  function wochenBeleg(C, box) {
    const ziel = box && box.querySelector("[data-beleg]"); if (!ziel) return;
    const F = window.FK;
    setTimeout(() => {
      try {
        if (!BELEG) { const ap = F.ampelPruefung(C.D.days, C.D.activities, window.V5UI && window.V5UI.befinden ? window.V5UI.befinden() : [], C.iso(C.today)); BELEG = window.WU.beleg(window.TF, ap.zeilen); }
        ziel.innerHTML = BELEG.n < 10 ? `<p class="hint">Noch zu wenige gleichmässige Blöcke für einen Beleg (${BELEG.n}).</p>` : V.belegHTML(C, BELEG);
      } catch (e) { console.error(e); ziel.innerHTML = `<p class="hint">Beleg nicht berechenbar.</p>`; }
    }, 30);
  }
  let RG_TEXT_OFFEN = false;   // erholung-kompakt-1.0: bleibt beim Neuzeichnen erhalten, beim Neuladen der Seite zu
  V.ringeHeute = function (C) {
    const box = $("heute-ringe"); if (!box || !window.FK) return;
    const { F, heute, tag, r } = ringeBasis(C, 1), WH = F.WHOOP, e = r.erholung, teil = F.tagLaeuft(C.D) && r.date === heute;
    const sE = r.hrv != null || r.rhr != null ? `HRV ${r.hrv != null ? C.fmt(r.hrv, 0) + " ms" : "–"}<br>Ruhepuls ${r.rhr != null ? C.fmt(r.rhr, 0) : "–"}` : "keine Morgenwerte";
    const sS = r.schlaf == null ? "Nacht fehlt" : r.sleepH != null ? `Schlafwert (Garmin)<br>${F.schlafDauerText(r.sleepH, r.bedarfH, window.ZEIT.std)}` : "Schlafwert (Garmin)";
    const sB = r.belastungOffen ? "noch offen" : r.belastung == null ? "zu wenig Daten" : `${teil ? "bisher " : ""}${F.strainStufe(r.strain)} · Last ${C.fmt(r.tss, 0)}${r.tssAlltag != null && r.tssAlltag >= 0.5 ? ` (Alltag ${C.fmt(r.tssAlltag, 0)})` : ""}${F.alltagText(r.alltag, C.fmt, true) ? `<br>${C.esc(F.alltagText(r.alltag, C.fmt, true))}` : ""}`;
    box.hidden = false; STAND_C = C;
    box.innerHTML = `<div class="card-head"><div><h2>Erholung, Schlaf, Belastung</h2><div class="sub">${tag === heute ? `Heute, ${C.dateCH(tag)}` : `Stand ${C.dateCH(tag)} – die Morgenwerte von heute fehlen noch (Band mit der Garmin-App synchronisieren, das nächste Update holt sie)`}</div><div class="rg-standzeile">${standZeile(C, false)}</div></div></div>
      <div class="ringe klein">${ringStueck(C, e, F.zonenFarbe(e) || C.css("--muted"), "Erholung", sE)}${ringStueck(C, r.schlaf, WH.schlaf, "Schlaf", sS)}${ringStueck(C, r.strain, WH.belastung, "Belastung", sB, r.belastungOffen ? "offen" : null, r.strain == null ? null : { max: F.STRAIN_MAX, text: C.fmt(r.strain, 1), unit: "von 21" })}</div>
      <div class="rg-text" id="rg-text"${RG_TEXT_OFFEN ? "" : " hidden"}><p class="rg-satz">${C.esc(F.erholungSatz(r))}</p>${tagesformZeile(C, F, tag === heute)}${wochenZeile(C, F, tag === heute)}</div>
      <div class="rg-fuss"><button type="button" class="btn rg-einordnung" data-rg="text" aria-expanded="${RG_TEXT_OFFEN}" aria-controls="rg-text">${RG_TEXT_OFFEN ? "Einordnung ▴" : "Einordnung ▾"}</button><button type="button" class="btn rg-mehr" data-rg="mehr" aria-label="Verlauf der letzten Tage öffnen">Verlauf ›</button></div>`;
    // erholung-kompakt-1.0 (Silas 7.12.2026): die drei Sätze (Einordnung, Tagesform, Woche) stehen hinter «Einordnung», damit Check-in und «Heutiges Training» im ersten Bildschirm liegen
    const tb = box.querySelector("[data-rg='text']"), tx = box.querySelector("#rg-text");
    if (tb && tx) tb.onclick = () => { RG_TEXT_OFFEN = !RG_TEXT_OFFEN; tx.hidden = !RG_TEXT_OFFEN; tb.setAttribute("aria-expanded", String(RG_TEXT_OFFEN)); tb.textContent = RG_TEXT_OFFEN ? "Einordnung ▴" : "Einordnung ▾"; };
    const wd = box.querySelector("details.rg-woche"); if (wd) wd.ontoggle = () => { if (wd.open && !wd.dataset.beleg) { wd.dataset.beleg = "1"; wochenBeleg(C, wd); } };
    const zeige = () => { if (window.APP && window.APP.showTab) window.APP.showTab("erholung"); else location.hash = "#erholung"; };
    box.querySelector("[data-rg='mehr']").onclick = () => { RG.fokus = null; V.ringe(C); zeige(); };   // der Verlauf wird mit dem gewählten Fokus neu gezeichnet, bevor er erscheint
    // ringe-tippen-1.0 (Silas 5.12.2026: «auf Heute die Kreise anklicken und in den Wochenverlauf kommen»): ein Ring öffnet den Verlauf mit diesem Ring im Vordergrund
    if (typeof box.querySelectorAll === "function") box.querySelectorAll(".rg[data-ring]").forEach((el) => {
      const k = el.dataset.ring, los = () => { RG.fokus = k; V.ringe(C); zeige(); };
      el.onclick = los; el.onkeydown = (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); los(); } };
    });
  };
  /** Bereitschaft im Verlauf: drei synchronisierte Mini-Grafiken mit gemeinsamer Zeitachse statt einer Grafik mit zwei Skalen. */
  V.verlauf = function (C, T) {
    const ids = ["c-rd-hrv", "c-rd-rhr", "c-rd-sleep"], labs = T.map((x) => C.dLabel(x.date));
    const sync = (idx) => { for (const id of ids) { const ch = C.charts[id]; if (!ch) continue; const el = idx == null ? [] : [{ datasetIndex: 0, index: idx }];
      const pt = idx == null ? null : ch.getDatasetMeta(0).data[idx]; ch.setActiveElements(el); ch.tooltip.setActiveElements(el, pt ? { x: pt.x, y: pt.y } : { x: 0, y: 0 }); ch.update("none"); } };
    const base = (last, unit) => ({ animation: false, interaction: { mode: "index", intersect: false }, layout: { padding: { right: 8 } },
      onHover: (e, els) => sync(els.length ? els[0].index : null), onClick: (e, els) => sync(els.length ? els[0].index : null),
      scales: { x: { offset: true, ticks: { display: last, maxTicksLimit: innerWidth < 560 ? 5 : 8, maxRotation: 0 }, grid: { display: false } },   // gleiche Lage wie die Schlafbalken
        y: { ticks: { maxTicksLimit: 3 }, title: { display: true, text: unit, font: { size: 11 } }, afterFit: (sc) => { sc.width = 58; } } },
      plugins: { legend: { display: false }, tooltip: { displayColors: false, callbacks: { title: (it) => it[0].label, label: () => null,
        afterBody: (it) => { const x = T[it[0].dataIndex]; return [`HRV ${x.hrv ?? "–"} ms${x.refLo ? ` (Referenz ${x.refLo}–${x.refHi})` : ""}`, `Ruhepuls ${x.rhr ?? "–"} bpm`, `Schlaf ${x.sleepH != null ? window.ZEIT.std(x.sleepH) : "fehlt"}`, `Bereitschaft: ${x.status}`]; } } } } });
    C.chart(ids[0], { type: "line", data: { labels: labs, datasets: [
      { label: "HRV", data: T.map((x) => x.hrv), borderColor: C.css("--accent"), backgroundColor: C.css("--accent"), borderWidth: 1.75, pointRadius: 2.5, tension: 0, spanGaps: false },
      { label: "Referenz unten", data: T.map((x) => x.refLo), borderColor: "transparent", pointRadius: 0, fill: false },
      { label: "Referenz", data: T.map((x) => x.refHi), borderColor: "transparent", backgroundColor: C.css("--accent") + "1f", pointRadius: 0, fill: "-1" }] }, options: base(false, "HRV ms") });
    C.chart(ids[1], { type: "line", data: { labels: labs, datasets: [{ label: "Ruhepuls", data: T.map((x) => x.rhr), borderColor: C.css("--strain"), backgroundColor: C.css("--strain"), borderWidth: 1.75, pointRadius: 2.5, tension: 0, spanGaps: false }] }, options: base(false, "Ruhepuls bpm") });
    C.chart(ids[2], { type: "bar", data: { labels: labs, datasets: [{ label: "Schlaf", data: T.map((x) => x.sleepH), backgroundColor: C.css("--sleep") + "99", borderRadius: 2, maxBarThickness: 14 }] }, options: (() => { const o = base(true, "Schlaf h"); o.scales.y.min = 0; o.scales.y.suggestedMax = 10; return o; })() });
    const miss = T.filter((x) => x.sleepH == null).length;
    $("rd-trend-note").textContent = `Band = deine HRV-Referenz (eigene 60 bzw. 28 Tage vor der Woche, ±0,5 SD). Lücken bleiben Lücken${miss ? ` (Schlaf fehlt an ${miss} von ${T.length} Tagen)` : ""}. Antippen zeigt alle Werte des Tages.`;
  };

  /** Leistung: primärer Ausdauertrend je Jahr und System (Median der Blöcke, n, Streuung). Kein Mischen der Systeme. */
  V.trend = function (C) {
    const box = $("trend-tab"); if (!box || !window.FK) return;
    const F = window.FK, D = C.D, Y = C.today.getFullYear(), years = [Y - 3, Y - 2, Y - 1, Y];
    const rows = [["rad200", "indoor", "Rad Rolle (Zwift) · Puls bei 200 W"], ["rad200", "rennrad", "Rennrad draussen · Puls bei 200 W"], ["rad200", "mtb", "MTB/Gravel · Puls bei 200 W"], ["lauf330", null, "Laufen Strasse · Puls bei 5:30/km"]];
    const q = (v, p) => F.util.quant(v, p);
    // gestapelt statt breiter Tabelle: je Kennzahl eine Zeile mit vier Jahreszellen (passt auf 375 px)
    box.innerHTML = rows.map(([art, sys, name]) => {
      const pts = F.entwicklungPunkte(D, art, sys ? { sys } : {});
      return `<div class="tr-row"><h3>${C.esc(name)}</h3><div class="tr-years">${years.map((y) => { const v = pts.filter((p) => p.date.startsWith(String(y))).map((p) => p.v);
        return `<div><span>${y}</span>${v.length ? `<b>${C.fmt(F.util.median(v), 0)}</b><small>n ${v.length}${v.length >= 4 ? `<br>${C.fmt(q(v, 0.25), 0)}–${C.fmt(q(v, 0.75), 0)}` : ""}</small>` : `<b class="muted">–</b><small>keine</small>`}</div>`; }).join("")}</div></div>`;
    }).join("");
    $("trend-note").textContent = `Median je Kalenderjahr aus gleichmässigen 10-min-Blöcken (eb-1.0), je Aktivität ein Wert; darunter n und die mittlere Hälfte der Werte (25.–75. Perzentil). Jahre sind nur innerhalb einer Zeile vergleichbar. Ob ein Unterschied gesichert ist, prüft «Meine Entwicklung» (Fortschritt) mit Guards und Unsicherheit.`;
  };
  /** Breite Tabellen auf dem Handy: Schatten am Rand und Hinweis «seitlich wischen», damit keine Spalte still verschwindet. */
  function markScroll() {
    document.querySelectorAll(".tablewrap").forEach((w) => {
      if (!w.offsetParent) return;
      const over = w.scrollWidth > w.clientWidth + 2;
      w.classList.toggle("scrollx", over);
      let h = w.previousElementSibling && w.previousElementSibling.classList.contains("scroll-hint") ? w.previousElementSibling : null;
      if (over && !h) { h = document.createElement("p"); h.className = "scroll-hint"; h.textContent = "↔ seitlich wischen: weitere Spalten"; w.parentNode.insertBefore(h, w); }
      if (h) h.hidden = !over;
    });
  }
  let mt = null;
  const kick = () => { clearTimeout(mt); mt = setTimeout(markScroll, 250); };
  if (typeof MutationObserver !== "undefined") new MutationObserver(kick).observe(document.documentElement, { childList: true, subtree: true });
  addEventListener("resize", kick);
  V.markScroll = markScroll;
  /** Für den Rechennachweis (Daten & Methode): nur Zahlen, keine Rohreihen. */
  window.DEV_PROOF = () => {
    const r = ST.last; if (!r) return null;
    return { regel: window.FK.VERSIONS.entwicklung, zeitraum: r.P, referenz: r.R, ergebnisse: r.ergebnisse.map((e) => ({ kennzahl: e.label, status: e.status, n: e.n,
      median: e.median || null, unterschied: e.diff ?? null, intervall90: e.ci90 || null, ausgeschlossen: e.ausgeschlossen, gruende: e.gruende,
      punkte_zeitraum: e.punkte.P.map((p) => ({ datum: p.date, wert: p.v, id: p.id })), punkte_referenz: e.punkte.R.map((p) => ({ datum: p.date, wert: p.v, id: p.id })) })) };
  };
})();
