/* V9.99.42 ausdauer-blatt-1.0 – Blätter hinter «Ausdauer und Verpflegung» (Silas 12.12.2026: «weiter», Etappe 11; Entscheidung 19 aus `claude/entscheidungen-enduco-10-12-analyse.md`; Aufbau nach den enduco-Bildern, eigene Worte).
   Hauptblatt: fünf Zeilen mit Urteil-Chip und Kennzahl (Ermüdungsresistenz, Lange Ausfahrt, Koppelläufe, Train your Gut, Energie und Verpflegung); jede füllt sich, sobald ihre Rechnung fertig ist.
   Blätter dahinter: Ermüdungsresistenz (Kennzahlen und Fahrtenliste, antippen öffnet die Einheit), Lange Ausfahrt (Dauer und System wählen, Watt- und Pulsband, Begründung, Fahrten der Evidenz), Koppelläufe (Kennzahlen,
   Liste, Einzelblatt mit Abschnitten), Train your Gut (Sportart, Kennzahlen, Einträge, Einzelblatt), Energie und Verpflegung langer Einheiten (Liste, Einzelblatt, «So wurde gerechnet»).
   Nur Ansehen: Eintragen, Koppeln und Trennen, Plan speichern und die Grafiken bleiben auf der bisherigen Seite, erreichbar über «Alle Details ansehen» (nichts geht verloren). Rechnung unverändert (js/ausdauer.js reicht
   die Rechnung von FK und AN durch). Eigenes HTML, kein Chart.js. Farben nur über Variablen. */
(function () {
  "use strict";
  const U = (window.ADUI = window.ADUI || {});
  const UI = () => window.V5UI, AD = () => window.AD, AB = () => window.AB, V6 = () => window.V6, V59 = () => window.V59, FK = () => window.FK, EN = () => window.EN, ENUI = () => window.ENUI, V55 = () => window.V55;
  let C = null;
  const bereit = () => { C = UI() && UI().C; return !!(C && C.D && AD() && AB() && V6() && V59() && FK() && window.ZEIT && UI().merged); };
  const heute = () => C.iso(C.today);
  const esc = (s) => AB().esc(s);
  const zahl = (x, n) => AB().zahl(x, n);
  const pfeil = () => V6().icon("zurueck", 16);
  const zeilen = (z) => AB().zeilen(z, pfeil());
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const std = (h) => window.ZEIT.std(h);
  const hmm = (s) => C.hmm(s || 0);
  const SD = { h: 4, system: "rennrad", sport: "", o: {} };          // bleibt beim Wechsel zwischen den Blättern erhalten
  const SPNAME = { "": "Alle", rad: "Rad", lauf: "Laufen" };
  let ERG = {};                                                      // Zwischenspeicher je Öffnen des Hauptblatts

  function unter(art, titel, inner, zurueckFn) {
    const ov = V59().blatt(art, `<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">${esc(titel)}</h2></div>
      <div class="td-wrap ab-wrap ad-wrap">${inner}</div>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${V6().icon("zurueck", 22)}</button></div>`);
    if (ov && typeof zurueckFn === "function") { const z = ov.querySelector(".btn-zurueck"); if (z) z.onclick = zurueckFn; }
    return ov;
  }
  const statisch = (z) => `<ul class="um-stat ra-stat">${z.map((x) => `<li><span class="um-sn"><b>${esc(x.name)}</b>${x.sub ? `<small>${esc(x.sub)}</small>` : ""}</span><span class="um-sw"><b>${esc(x.wert)}</b>${x.einheit ? `<i>${esc(x.einheit)}</i>` : ""}</span></li>`).join("")}</ul>`;
  const absaetze = (liste) => `<div class="sv-erkl">${liste.map(([t, p]) => `<h3>${esc(t)}</h3>${(Array.isArray(p) ? p : [p]).map((x) => `<p>${esc(x)}</p>`).join("")}`).join("")}</div>`;
  const detailKnopf = (id) => (typeof SD.o.detail === "function" ? `<button type="button" class="btn td-detail" data-ad-detail="${id}">Alle Details ansehen</button>` : "");
  const detailBinden = (ov) => ov.querySelectorAll("[data-ad-detail]").forEach((b) => (b.onclick = () => { V59().schliessen(); SD.o.detail(b.dataset.adDetail); }));
  const rechnungZeile = (sub) => zeilen([{ titel: "So wurde gerechnet", sub, attr: 'data-ad="rechnung"' }]);
  const haupt = () => U.blatt({ behalten: true });
  const wieder = (f) => () => f();
  const schalter = (items, aktiv, attr, label) => AB().seg(items, aktiv, { attr, label });

  /* Eingaben der bisherigen Seite (nur gelesen) */
  const merged = (a, b, f) => UI().merged(a, b, f);
  const fuelAlle = () => merged("fueling", "fueling");
  const fuelProto = () => fuelAlle().filter((e) => e.status !== "nicht protokolliert");
  const ziel = () => (((UI().Inbox || {}).data || {}).notizen || {})["fu-ziel"] || null;
  const pace = (s) => FK().pace(s);

  /* ------------------------------------------------------------------ Rechnung je Thema */
  const RECH = {
    ermuedung() {
      const f = AD().ermuedungFahrten(C.D.activities, 10), mittel = AD().ermuedungMittel(f);
      let zeile = null, zr = "";
      try {
        const R = ENUI() && ENUI().ergebnisse ? ENUI().ergebnisse() : null, ST = V55().zustand, L = (R && R.ergebnisse) || [];
        const r = L.find((x) => x.metric === "dauer_rad" && x.sys === "draussen" && x.status !== "nicht beurteilbar") || L.find((x) => x.metric === "dauer_rad" && x.status !== "nicht beurteilbar") || L.find((x) => x.metric === "dauer_rad" && x.sys === "draussen") || L.find((x) => x.metric === "dauer_rad");
        if (r) { zeile = EN().zeile(FK(), r); zr = EN().zeitraumName(ST.w); }
      } catch (e) { console.error(e); }
      return { fahrten: f, mittel, vergleich: zeile, row: AD().zeileErmuedung(zeile, mittel, zr) };
    },
    langfahrt() {
      const lf = AD().langfahrt(C.D, { h: SD.h, system: SD.system, heute: heute(), fuelLogs: fuelProto() });
      return { lf, row: AD().zeileLangfahrt(lf, std) };
    },
    koppel() {
      const kp = AD().koppel(C.D.activities, C.ACT_BY_ID, merged("koppel", "koppel", (e) => e.bike + "|" + e.run), 45, 12);
      return { kp, row: AD().zeileKoppel(kp, pace) };
    },
    gut() {
      const { logs, verdeckt } = AD().fuelingListe(fuelAlle()), g = AD().gut(logs, C.ACT_BY_ID, "", ziel());
      return { g, logs, verdeckt, row: AD().zeileGut(g) };
    },
    energie() {
      const en = AD().energie(C.D.activities, fuelProto(), 8);
      return { en, row: AD().zeileEnergie(en) };
    },
  };
  function daten(k) {
    if (k === "langfahrt") return RECH.langfahrt();                                   // hängt von Dauer und System ab, kurz zu rechnen
    if (!(k in ERG)) { try { ERG[k] = RECH[k](); } catch (e) { console.error(e); ERG[k] = { row: { wort: "Nicht berechenbar", ton: "muted", sub: "", rechts: "" } }; } }
    return ERG[k];
  }

  /* ------------------------------------------------------------------ Hauptblatt */
  let lauf = 0;
  U.blatt = function (o) {
    if (!bereit()) return;
    o = o || {};
    if (!o.behalten) { SD.o = o; ERG = {}; }
    const nr = ++lauf, fertig = {};
    const ov = unter("ad-haupt", "Ausdauer und Verpflegung", `<p class="td-hinweis">Wie du lange Einheiten trägst und was du dabei zu dir nimmst – aus deinen eigenen Aufzeichnungen, mit Herkunft und Grenzen.</p>
      <div data-ad-liste></div>${detailKnopf("")}`, typeof o.zurueck === "function" ? () => o.zurueck() : null);
    const liste = ov.querySelector("[data-ad-liste]");
    const gehe = { ermuedung: () => U.ermuedung(), langfahrt: () => U.langfahrt(), koppel: () => U.koppel(), gut: () => U.gut(), energie: () => U.energie() };
    function zeichne() {
      const rows = AD().zeilen(fertig).map((z) => ({ titel: z.titel, chip: AB().chip(z.wort, z.ton), sub: z.sub, rechts: z.rechts, attr: `data-ad="${z.key}"` }));
      liste.innerHTML = zeilen(rows);
      liste.querySelectorAll("[data-ad]").forEach((b) => (b.onclick = () => gehe[b.dataset.ad]()));
    }
    zeichne();
    detailBinden(ov);
    const keys = AD().THEMEN.map((t) => t[0]);
    let i = 0;
    const weiter = () => {
      if (nr !== lauf || !document.body.contains(liste)) return;
      const k = keys[i++];
      fertig[k] = daten(k).row;
      zeichne();
      if (i < keys.length) setTimeout(weiter, 0);
    };
    setTimeout(weiter, 30);
  };

  /* ------------------------------------------------------------------ Ermüdungsresistenz */
  U.ermuedung = function () {
    if (!bereit()) return;
    const D = daten("ermuedung"), M = D.mittel, z = D.row;
    const liste = D.fahrten.map((f) => {
      const rel3 = f.rel && isNum(f.rel[3]) ? ` · nach 3 h ${Math.round(f.rel[3] * 100)} % der frischen 20 min` : "";
      return { titel: f.name, sub: `${AD().datum(f.date)} · ${hmm(f.dauer_s)} · ${f.ok ? `${f.frueh_w}→${f.spaet_w} W` : f.grund}${rel3}${f.indoor ? " · Rolle" : f.temp != null ? ` · ${f.temp} °C` : ""}`,
        rechts: f.ok ? `${AD().vz(f.dhr, 1)} bpm` : "–", attr: `data-ex="${esc(f.id)}"` };
    });
    const ov = unter("ad-ermuedung", "Ermüdungsresistenz", `<p class="ra-kopf">${AB().chip(z.wort, z.ton)}<span>${esc(z.sub)}</span></p>
      ${statisch([
        { name: "Puls früh → spät", sub: "bei gleicher Leistung, Median der Fahrten mit Ergebnis", wert: isNum(M.dhr) ? AD().vz(M.dhr, 1) : "–", einheit: isNum(M.dhr) ? "bpm" : "" },
        { name: "Beste 20 min nach 3 h", sub: "Anteil der frischen besten 20 Minuten, Median", wert: isNum(M.rel3) ? zahl(M.rel3 * 100, 0) : "–", einheit: isNum(M.rel3) ? "%" : "" },
        { name: "Fahrten mit Ergebnis", sub: "von den letzten Fahrten mit Sekundenwerten", wert: `${M.nOk} von ${M.n}` }])}
      <h3 class="ra-h">Letzte Fahrten</h3>${liste.length ? zeilen(liste) : `<p class="td-hinweis">Noch keine Radfahrt mit Sekundenwerten.</p>`}
      ${rechnungZeile("Was verglichen wird und was offen bleibt")}${detailKnopf("v56-ermuedung-card")}`, haupt);
    ov.querySelector('[data-ad="rechnung"]').onclick = () => unter("ad-ermuedung-rechnung", "So wurde gerechnet", absaetze([
      ["Vergleich innerhalb einer Fahrt", "Je Fahrt ab 2 Stunden werden gleichmässige 10-Minuten-Blöcke ab Minute 10 verglichen: der Puls früh (Start vor Minute 90) gegen spät (Start ab Minute 150) bei höchstens 10 W Unterschied der Leistung. Weil beide Blöcke aus derselben Fahrt stammen, fallen Tagesform und Leistungsmesser weitgehend heraus."],
      ["Was offen bleibt", "Hitze, Nahrung und Gelände sind nicht kontrolliert. «Beste 20 min nach X h» sagt nur etwas, wenn du spät in der Fahrt auch wirklich hart gefahren bist."],
      ["Urteil", "Das Urteil oben ist der Vergleich der letzten Wochen gegen die Referenz aus «Leistungsentwicklung» (gleiche Regeln, gleiche Auswahl von Zeitraum und Referenz). Weniger als die nötige Zahl Messungen heisst «nicht beurteilbar»."]]), () => U.ermuedung());
    detailBinden(ov);
  };

  /* ------------------------------------------------------------------ Lange Ausfahrt */
  U.langfahrt = function () {
    if (!bereit()) return;
    const { lf } = daten("langfahrt"), r = lf.r, sysT = (AD().SYSTEME.find((s) => s[0] === lf.system) || [])[1] || lf.system;
    const rows = [];
    rows.push(lf.watt ? { name: "Watt-Sollband", sub: lf.watt.sub, wert: `${lf.watt.lo}–${lf.watt.hi}`, einheit: "W" } : { name: "Watt-Sollband", sub: "nicht bestimmbar: " + (lf.gruende[0] || "zu wenige passende Fahrten"), wert: "–" });
    if (lf.puls) rows.push({ name: lf.zb && lf.zb.puls_max ? "Puls · Obergrenze" : "Puls", sub: lf.puls.sub, wert: lf.puls.text, einheit: lf.puls.einheit });
    if (lf.pulsBeob) rows.push({ name: "Puls beobachtet", sub: lf.pulsBeob.sub, wert: lf.pulsBeob.text, einheit: lf.pulsBeob.einheit });
    if (lf.zb && !r.watt && lf.gruende.length) rows.push({ name: "Deine Fahrten", sub: "nicht bestimmbar: " + lf.gruende[0], wert: "–" });
    if (lf.zb && r.watt) rows.push({ name: "Deine Fahrten", sub: `beobachtet · ${r.status} · ${r.evidenz.entkopplung_ok} Fahrten ${std(r.fenster_h[0])}–${std(r.fenster_h[1])}`, wert: `${r.watt.lo}–${r.watt.hi}`, einheit: "W" });
    if (lf.drift) rows.push({ name: "Erwartete Drift", sub: lf.drift.sub, wert: lf.drift.text, einheit: lf.drift.einheit });
    const ov = unter("ad-langfahrt", "Lange Ausfahrt", `${schalter(AD().DAUERN.map((h) => [String(h), std(h)]), String(SD.h), "data-ad-h", "Dauer")}
      ${schalter(AD().SYSTEME.map(([k, , t]) => [k, t]), SD.system, "data-ad-sys", "System")}
      <span class="td-zeit">${esc(r.zweck_name)} · ${esc(std(lf.h))} · ${esc(sysT)}<small>Ø Watt, nicht NP</small></span>
      ${statisch(rows)}
      ${lf.warnung ? `<p class="td-hinweis ra-warnung">${esc(lf.warnung)}</p>` : ""}
      ${zeilen([{ titel: "Begründung und Risiken", sub: "Woher das Band kommt, was nicht berücksichtigt ist", attr: 'data-ad="grund"' },
        { titel: "Fahrten der Evidenz", sub: `${lf.basis.length} ${lf.basis.length === 1 ? "Fahrt" : "Fahrten"} im Band`, attr: 'data-ad="fahrten"' }])}
      <p class="td-hinweis">Plan festlegen und Plan gegen Ist, die Grafik der Bänder und andere Zwecke (Grundlage, Ironman- und 70.3-Pacing) stehen unter «Alle Details ansehen».</p>${detailKnopf("lr-card")}`, haupt);
    ov.querySelectorAll("[data-ad-h]").forEach((b) => (b.onclick = () => { SD.h = +b.dataset.adH; U.langfahrt(); }));
    ov.querySelectorAll("[data-ad-sys]").forEach((b) => (b.onclick = () => { SD.system = b.dataset.adSys; U.langfahrt(); }));
    ov.querySelector('[data-ad="grund"]').onclick = () => unter("ad-langfahrt-grund", "Begründung und Risiken", absaetze([
      ["Begründung", lf.gruende.length ? lf.gruende : ["Keine Begründung verfügbar."]],
      ["Evidenz", `${r.evidenz.dauer} Fahrten ${std(r.fenster_h[0])}–${std(r.fenster_h[1])} · ${r.evidenz.mit_leistung} mit Leistung und Puls · ${r.evidenz.gleichmaessig} gleichmässig · ${r.evidenz.mit_drift} mit Drift · ${r.evidenz.entkopplung_ok} mit Entkopplung ≤ ${lf.maxDec} %.`],
      ["Risiken und Bedingungen", lf.risiken]]), () => U.langfahrt());
    ov.querySelector('[data-ad="fahrten"]').onclick = () => {
      const L = lf.basis.map((b) => ({ titel: b.name, sub: `${AD().datum(b.date)} · ${std(b.h)} · NP ${isNum(b.np) ? Math.round(b.np) : "–"} W · Puls ${Math.round(b.hr)} (${Math.round(b.h1)} / ${Math.round(b.h2)}) · Entkopplung ${zahl(b.dec, 1)} %`, rechts: `${Math.round(b.watt)} W`, attr: `data-ex="${esc(b.id)}"` }));
      unter("ad-langfahrt-fahrten", "Fahrten der Evidenz", `<p class="td-hinweis">${esc(r.zweck_name)}, ${esc(std(lf.h))}, ${esc(sysT)}: Fahrten ähnlicher Dauer, gleichmässig, mit Drift aus den Sekundenwerten, letzte 18 Monate.</p>${L.length ? zeilen(L) : `<p class="td-hinweis">Keine Fahrt erfüllt alle Bedingungen.</p>`}`, () => U.langfahrt());
    };
    detailBinden(ov);
  };

  /* ------------------------------------------------------------------ Koppelläufe */
  U.koppel = function () {
    if (!bereit()) return;
    const { kp } = daten("koppel");
    const rows = kp.zeilen.map((z) => ({ titel: `${AD().datum(z.date)} · Rad ${hmm(z.rad.dauer_s)}${z.rad.watt ? ` · ${z.rad.watt} W` : ""}`, chip: z.lang ? AB().chip("Lange Pause", "muted") : "",
      sub: `Wechsel ${window.ZEIT.min(z.wechsel_min)}${z.genau ? "" : " ±1"} · Lauf ${hmm(z.lauf.dauer_s)} · ${zahl(z.km, 1)} km`, rechts: isNum(z.pace05) ? `${pace(z.pace05)} /km` : "–", attr: `data-ad-k="${esc(z.key)}"` }));
    const ov = unter("ad-koppel", "Koppelläufe", `<p class="td-hinweis">Rad › Wechsel › Lauf: Läufe, die höchstens ${kp.maxMin} Minuten nach dem Ende einer Radeinheit beginnen. Über 35 Minuten Wechsel zählt erst nach deiner Bestätigung als direkter Koppellauf.</p>
      ${statisch([
        { name: "Koppelläufe", sub: `${kp.direkt} direkt (Wechsel bis 35 min oder bestätigt)`, wert: String(kp.live) },
        { name: "Wechsel", sub: "Median der gezeigten Läufe", wert: isNum(kp.wechsel) ? window.ZEIT.min(kp.wechsel) : "–" },
        { name: "Lauf 0–5 min", sub: "Median der Pace", wert: isNum(kp.pace05) ? pace(kp.pace05) : "–", einheit: isNum(kp.pace05) ? "/km" : "" },
        { name: "Pulsanstieg im Lauf", sub: "10–20 min gegenüber dem Beginn, Median", wert: isNum(kp.anstieg) ? AD().vz(kp.anstieg, 1) : "–", einheit: isNum(kp.anstieg) ? "bpm" : "" }])}
      <h3 class="ra-h">Letzte Koppelläufe</h3>${rows.length ? zeilen(rows) : `<p class="td-hinweis">Keine Rad-Lauf-Folge mit höchstens ${kp.maxMin} min Wechsel gefunden.</p>`}
      <p class="td-hinweis">Koppeln, Trennen und Von-Hand-Koppeln sowie die Grafiken stehen unter «Alle Details ansehen».</p>${detailKnopf("br-card")}`, haupt);
    ov.querySelectorAll("[data-ad-k]").forEach((b) => (b.onclick = () => U.koppelDetail(b.dataset.adK)));
    detailBinden(ov);
  };
  U.koppelDetail = function (key) {
    if (!bereit()) return;
    const { kp } = daten("koppel"), z = kp.zeilen.find((x) => x.key === key); if (!z) return;
    const F = FK(), m = z.m, sp = m.lauf.splits || [], labs = F.splitLabels ? F.splitLabels(sp) : sp.map((s, i) => String(i + 1));
    let solo = null;
    try { solo = F.soloCompare(C.D.activities, z.r, kp.laeufe); } catch (e) { console.error(e); }
    const abs = sp.map((s, i) => ({ name: labs[i], sub: `Puls ${isNum(s.hr) ? Math.round(s.hr) : "–"} bpm${isNum(s.cad) ? ` · ${s.cad} /min` : ""}`, wert: pace(s.pace), einheit: "/km" }));
    unter("ad-koppel-detail", `Koppellauf ${AD().datum(z.date)}`, `${z.lang ? `<p class="td-hinweis">Wechsel ${esc(window.ZEIT.min(m.wechsel_min))}: automatisch erkannter Kandidat mit langer Pause (über 35 min). Zählt erst als direkter Koppellauf, wenn du ihn unter «Alle Details» bestätigst.</p>` : ""}
      ${statisch([
        { name: "Rad", sub: `${m.rad.watt ? `Ø ${m.rad.watt} W` : "ohne Watt"}${m.rad.np ? ` · NP ${m.rad.np} W` : ""} · Puls ${isNum(m.rad.hr) ? Math.round(m.rad.hr) : "–"}`, wert: hmm(m.rad.dauer_s || 0) },
        { name: "Wechsel", sub: z.genau ? "aus Sekundenwerten" : "aus Startminute ±1 min", wert: window.ZEIT.min(m.wechsel_min) },
        { name: "Lauf 0–5 min", sub: `Puls ${isNum((sp[0] || {}).hr) ? Math.round(sp[0].hr) : "–"}`, wert: pace(m.lauf.pace_0_5), einheit: "/km" },
        { name: "Lauf 10–20 min", sub: `Pulsanstieg ${isNum(m.lauf.hr_anstieg) ? AD().vz(m.lauf.hr_anstieg, 1) + " bpm" : "–"}`, wert: pace(m.lauf.pace_10_20), einheit: "/km" },
        { name: "Drift im Lauf", sub: "Pulsanstieg bei gleichem Tempo", wert: isNum(m.lauf.drift) ? zahl(m.lauf.drift, 1) : "–", einheit: isNum(m.lauf.drift) ? "%" : "" },
        { name: "Solo-Vergleich", sub: solo && solo.status === "vergleichbar" ? `gegen ${solo.n} ähnliche Solo-Läufe, explorativ` : "nicht vergleichbar, explorativ", wert: solo && solo.status === "vergleichbar" ? `${solo.diff_s > 0 ? "+" : solo.diff_s < 0 ? "−" : "±"}${Math.abs(solo.diff_s)}` : "–", einheit: solo && solo.status === "vergleichbar" ? "s/km" : "" }])}
      ${(z.hinweise || []).map((h) => `<p class="td-hinweis">${esc(h)}</p>`).join("")}
      <h3 class="ra-h">Lauf nach dem Rad: Abschnitte</h3>${abs.length ? statisch(abs) : `<p class="td-hinweis">Lauf ohne Sekundenwerte: keine Abschnitte.</p>`}
      <p class="td-hinweis">Der Solo-Vergleich ist explorativ, kein Beweis: Wetter, Gelände, Verpflegung und Ermüdung bleiben offen.</p>`, () => U.koppel());
  };

  /* ------------------------------------------------------------------ Train your Gut */
  U.gut = function () {
    if (!bereit()) return;
    const D = daten("gut"), g = AD().gut(D.logs, C.ACT_BY_ID, SD.sport, ziel());
    const L = g.zeilen.slice(0, 15).map((z) => ({ titel: z.name, sub: `${AD().datum(z.date)}${z.proto ? ` · ${isNum(z.kh_g) ? zahl(z.kh_g, 0) + " g" : isNum(z.kh_min_g) ? "≥ " + zahl(z.kh_min_g, 0) + " g" : "ohne Menge"}` : ""}${z.gi != null ? ` · Magen ${z.gi}/5` : ""}`,
      rechts: z.proto && isNum(z.kh_g_h) ? `${zahl(z.kh_g_h, 0)} g/h` : "–", chip: z.proto ? "" : AB().chip("nicht protokolliert", "muted"), attr: `data-ad-g="${esc(z.id)}"` }));
    const ov = unter("ad-gut", "Train your Gut", `${schalter([["", "Alle"], ["rad", "Rad"], ["lauf", "Laufen"]], SD.sport, "data-ad-s", "Sportart")}
      ${statisch([
        { name: "Protokolliert", sub: g.nEinh ? "Alle Rad- und Laufeinheiten ab 60 Min.; fehlende Einträge zählen nie als 0 g" : "Fehlende Einträge zählen nie als 0 g", wert: g.nEinh ? `${g.nMit} von ${g.nEinh}` : `${g.nProto} von ${g.n}` },
        { name: "Ø Kohlenhydrate", sub: "Median der protokollierten Einheiten", wert: isNum(g.medianKH) ? zahl(g.medianKH, 0) : "–", einheit: isNum(g.medianKH) ? "g/h" : "" },
        ...(g.ziel ? [{ name: "Planungsbereich", sub: "von dir festgelegt", wert: g.ziel, einheit: "g/h" }] : []),
        { name: "Magen", sub: g.maxGI == null ? "keine Beschwerden erfasst" : `Beschwerden in ${g.nGI} von ${g.nProto} Einheiten`, wert: g.maxGI == null ? "–" : `bis ${g.maxGI}/5` }])}
      <h3 class="ra-h">Einträge</h3>${L.length ? zeilen(L) : `<p class="td-hinweis">Noch keine Einträge${SD.sport ? ` (${esc(SPNAME[SD.sport])})` : ""}. Einträge erfasst du unter «Alle Details».</p>`}
      ${D.verdeckt ? `<p class="td-hinweis">${D.verdeckt} Eintrag/Einträge aus Garmin ausgeblendet: für dieselbe Einheit gibt es deinen eigenen Eintrag.</p>` : ""}
      <p class="td-hinweis">Eintrag erfassen und bearbeiten, Planungsbereich festlegen, Produkte und die Grafiken stehen unter «Alle Details ansehen».</p>${detailKnopf("fu-card")}`, haupt);
    ov.querySelectorAll("[data-ad-s]").forEach((b) => (b.onclick = () => { SD.sport = b.dataset.adS; U.gut(); }));
    ov.querySelectorAll("[data-ad-g]").forEach((b) => (b.onclick = () => U.gutDetail(b.dataset.adG)));
    detailBinden(ov);
  };
  U.gutDetail = function (id) {
    if (!bereit()) return;
    const D = daten("gut"), z = AD().gut(D.logs, C.ACT_BY_ID, "", ziel()).zeilen.find((x) => String(x.id) === String(id)); if (!z) return;
    const e = z.e, t = z.t, F = FK(), titel = `${AD().datum(z.date)} · ${z.name}`;
    if (!z.proto) { unter("ad-gut-detail", titel, `<p class="td-hinweis">Nicht protokolliert: keine Rate und kein Verlauf (nicht 0 g).</p>`, () => U.gut()); return; }
    let gi = [];
    try { gi = F.giContext(e, 60) || []; } catch (err) { console.error(err); }
    const ev = (e.events || []).map((x) => `${x.uhrzeit || ""} (Minute ${x.t_min}): ${x.produkt || ""} · ${x.menge || ""} · ${isNum(x.kh_g) ? zahl(x.kh_g, 0) + " g KH" : "KH unbekannt"}`);
    unter("ad-gut-detail", titel, `${statisch([
      { name: "Kohlenhydrate", sub: t.status, wert: isNum(t.kh_g) ? zahl(t.kh_g, 0) : isNum(t.kh_min_g) ? "≥ " + zahl(t.kh_min_g, 0) : "–", einheit: "g" },
      { name: "Kohlenhydrate pro Stunde", sub: t.dauer_s ? `aktive Dauer ${hmm(t.dauer_s)}` : "Dauer unbekannt", wert: isNum(t.kh_g_h) ? zahl(t.kh_g_h, 0) : "–", einheit: "g/h" },
      { name: "Flüssigkeit", sub: "", wert: isNum(t.ml_h) ? zahl(t.ml_h, 0) : "–", einheit: "ml/h" },
      { name: "Natrium", sub: "", wert: isNum(t.na_mg_h) ? zahl(t.na_mg_h, 0) : "–", einheit: "mg/h" },
      { name: "Magen", sub: "stärkste Beschwerde 0–5", wert: z.gi == null ? "–" : `${z.gi}/5` }])}
      ${(t.unvollstaendig || []).length ? `<p class="td-hinweis">${esc(t.unvollstaendig.join("; "))}</p>` : ""}
      ${ev.length ? absaetze([["Einnahmen", ev]]) : ""}${gi.length ? absaetze([["Beschwerden und was davor war", gi.map((g) => `Minute ${g.t_min}: Beschwerde ${g.schwere}/5${g.notiz ? ` («${g.notiz}»)` : ""} · davor ${window.ZEIT.min(g.vorher_min)}: ${zahl(g.kh_g, 0)} g KH, ${zahl(g.wasser_ml, 0)} ml (${(g.produkte || []).join(", ") || "nichts"})`)]]) : ""}
      <p class="td-hinweis">Eintrag ändern: «Alle Details ansehen» auf dem vorigen Blatt.</p>`, () => U.gut());
  };

  /* ------------------------------------------------------------------ Energie und Verpflegung langer Einheiten */
  U.energie = function () {
    if (!bereit()) return;
    const { en } = daten("energie");
    const L = en.map((e) => ({ titel: e.name, sub: `${AD().datum(e.date)} · ${hmm(e.dauer_s)} · Verbrauch ${e.kcal ? `${zahl(e.kcal[0], 0)}–${zahl(e.kcal[1], 0)} kcal` : "unbekannt"}`, rechts: isNum(e.aufgenommen) ? `${zahl(e.aufgenommen, 0)} g/h` : "–",
      chip: e.protokolliert ? "" : AB().chip("nicht protokolliert", "muted"), attr: `data-ad-e="${esc(e.id)}"` }));
    const ov = unter("ad-energie", "Energie und Verpflegung", `<p class="td-hinweis">Lange Einheiten ab 90 Minuten (Rad und Laufen): was du aufgenommen hast, was geschätzt verbraucht wurde und der modellierte Kohlenhydrat-Verbrauch – klar getrennt, Unbekanntes bleibt unbekannt.</p>
      ${L.length ? zeilen(L) : `<p class="td-hinweis">Keine Einheit ab 90 Minuten.</p>`}
      ${rechnungZeile("Was gemessen, geschätzt und modelliert ist")}${detailKnopf("v56-energie-card")}`, haupt);
    ov.querySelectorAll("[data-ad-e]").forEach((b) => (b.onclick = () => U.energieDetail(b.dataset.adE)));
    ov.querySelector('[data-ad="rechnung"]').onclick = () => unter("ad-energie-rechnung", "So wurde gerechnet", absaetze([
      ["Aufgenommen", "Nur deine Einträge im Fueling-Protokoll. Fehlt der Eintrag, steht «nicht protokolliert», nie 0 g."],
      ["Verbrauch (geschätzt)", "Rad: Arbeit aus der Leistung (Ø Watt mal Bewegungszeit) mit einem angenommenen Wirkungsgrad von 22–25 %. Ohne Leistung (zum Beispiel Laufen) bleibt der Verbrauch unbekannt, weil Kalorien je Einheit nicht in den Daten stehen."],
      ["KH-Verbrauch (Modell)", "Verbrauch mal Kohlenhydrat-Anteil je Pulszone nach Garmin (Z1–2: 40–60 %, Z3: 60–80 %, Z4–5: 85–100 %). Das ist allgemeine Physiologie, nicht bei dir gemessen; persönlich ginge das nur mit einer Spiroergometrie."],
      ["Richtwert Zufuhr", "Allgemeine Empfehlung nach Dauer: 1–2 Stunden etwa 30 g/h, ab 2 Stunden bis 60 g/h, ab 2,5 Stunden bis 90 g/h. Kein Plan für dich, nur der Rahmen."]]), () => U.energie());
    detailBinden(ov);
  };
  U.energieDetail = function (id) {
    if (!bereit()) return;
    const { en } = daten("energie"), e = en.find((x) => String(x.id) === String(id)); if (!e) return;
    unter("ad-energie-detail", `${AD().datum(e.date)} · ${e.name}`, `${statisch([
      { name: "Aufgenommen", sub: e.protokolliert ? e.status : "nicht protokolliert, nie 0 g", wert: isNum(e.aufgenommen) ? zahl(e.aufgenommen, 0) : "–", einheit: isNum(e.aufgenommen) ? "g/h" : "" },
      { name: "Verbrauch (geschätzt)", sub: e.kcal_quelle, wert: e.kcal ? `${zahl(e.kcal[0], 0)}–${zahl(e.kcal[1], 0)}` : "unbekannt", einheit: e.kcal ? "kcal" : "" },
      { name: "KH-Verbrauch (Modell)", sub: "allgemeine Physiologie, nicht gemessen", wert: e.kh ? `${zahl(e.kh[0], 0)}–${zahl(e.kh[1], 0)}` : "–", einheit: e.kh ? "g/h" : "" },
      { name: "Richtwert Zufuhr", sub: `für ${hmm(e.dauer_s)} Dauer, allgemeine Empfehlung`, wert: e.richtwert }])}
      <p class="td-hinweis">Dauer ${esc(hmm(e.dauer_s))}. Die Einheit selbst öffnest du über die Aktivitäten.</p>`, () => U.energie());
  };
})();
