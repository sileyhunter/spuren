/* V9.99.49 schwimmen-blatt-1.0 – Blatt «Schwimmen» (Silas 12.12.2026: «kannst du weiter machen?», Etappe 13; Entscheidung 10 aus `claude/entscheidungen-enduco-10-12-analyse.md`; Aufbau nach den enduco-Bildern, eigene Worte).
   Hauptblatt: CSS-Zeile mit Chip (geschätzt, Vorschau oder bestätigt), Schalter Tempo | Puls, Zonenbalken und Zonenzeilen, darunter Zeilen mit ›: CSS-Test eintragen, Test-Einheit, Technikübungen, Gespeicherte Tests.
   CSS-Test eintragen ist ein eigenes Blatt (grosse Zeitfelder für 400 m und 200 m, Datum, Becken als Chips, Pause, «Speichern ✓»). Rechnung und Speicher sind dieselben wie auf der bisherigen Seite
   (V55S.parseZeit, V55S.pruefe, V55S.itemAus, V55S.sichern); die bisherige Seite bleibt über «Alle Details ansehen» erreichbar. Eigenes HTML, Farben nur über Variablen. */
(function () {
  "use strict";
  const U = (window.SBUI = window.SBUI || {});
  const UI = () => window.V5UI, SB = () => window.SB, SW = () => window.SW, AB = () => window.AB, V6 = () => window.V6, V59 = () => window.V59, V55S = () => window.V55S;
  let C = null;
  const bereit = () => { C = UI() && UI().C; return !!(C && C.D && SB() && SW() && AB() && V6() && V59() && V55S() && V55S().itemAus && window.FK && window.FK.css); };
  const esc = (s) => AB().esc(s);
  const pfeil = () => V6().icon("zurueck", 16);
  const zeilen = (z) => AB().zeilen(z, pfeil());
  const heute = () => (C && C.iso && C.today ? C.iso(C.today) : new Date().toISOString().slice(0, 10));
  const store = { get(k) { try { return localStorage.getItem((window.SPUREN_DEMO ? "demo." : "") + k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem((window.SPUREN_DEMO ? "demo." : "") + k, v); } catch (e) { /* */ } } };
  const SD = { o: {}, modus: "tempo", eingabe: null, edit: null, fehler: "", melde: "", uebungen: null };

  function unter(art, titel, inner, zurueckFn, fuss) {
    const ov = V59().blatt(art, `<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">${esc(titel)}</h2></div>
      <div class="td-wrap ab-wrap sb-wrap">${inner}</div>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${V6().icon("zurueck", 22)}</button>${fuss || ""}</div>`);
    if (ov && typeof zurueckFn === "function") { const z = ov.querySelector(".btn-zurueck"); if (z) z.onclick = zurueckFn; }
    return ov;
  }
  const pille = (attr, text) => `<button type="button" class="btn primary td-pille" ${attr}>${esc(text)}</button>`;
  const detailKnopf = () => (typeof SD.o.detail === "function" ? `<button type="button" class="btn td-detail" data-sb-detail>Alle Details ansehen</button>` : "");
  const detailBinden = (ov) => ov.querySelectorAll("[data-sb-detail]").forEach((b) => (b.onclick = () => { V59().schliessen(); SD.o.detail(); }));
  const haupt = () => U.blatt({ behalten: true });
  const tests = () => V55S().tests();

  /** Zonenzeile im Stil der Laktat-Blätter: Name, Bereich, Farbpunkt. */
  const zonenZeile = (z, name, text, einheit) => `<li><div class="td-kz ab-kz la-zk" style="--kzc:var(${esc(z.farbe)})"><b class="td-kn"><i class="ab-punkt" aria-hidden="true"></i>${esc(name)}</b><small class="td-pw"></small>`
    + `<span class="td-kw"><b>${esc(text)}</b><i>${esc(einheit)}</i></span></div></li>`;

  /* ------------------------------------------------------------------ Hauptblatt */
  U.blatt = function (o) {
    if (!bereit()) return;
    o = o || {};
    if (!o.behalten) { SD.o = o; SD.melde = SD.melde || ""; }
    const L = tests(), css = V55S().cssAktuell(L), Z = SB().cssZeile(css), plan = window.V59L ? window.V59L.cssPlan(C.D.tests, L, heute()) : { liste: [], naechster: null };
    const T = SB().testInfo(plan, heute(), V55S().wtag), tz = css ? SB().tempoZonen(css.s) : null;
    const sp = SB().pulsZonen(C.D && C.D.schwimm_puls), modus = sp && (SD.modus === "puls" || !tz) ? "puls" : "tempo";
    const kopf = Z ? `<div class="sb-kopf"><span class="sb-lab">CSS</span><b class="sb-css">${esc(Z.wert)}</b><i>${esc(Z.einheit)}</i>${AB().chip(Z.chip.text, Z.chip.ton)}<small>${esc(Z.sub)}</small></div>`
      : `<div class="sb-kopf sb-leer"><span class="sb-lab">CSS</span><b class="sb-css">–</b><small>Noch kein CSS. Ohne CSS gibt es keine Tempo-Zonen im Wasser; trage einen Test oder eine Schätzung (400 m und 200 m) ein.</small></div>`;
    let zonen = "";
    if (modus === "tempo" && tz) zonen = `${AB().zonenbalken(SB().balken(tz), "Tempo-Zonen aus dem CSS, von locker bis schnell")}<ul class="td-kz-liste ab-kz-liste">${tz.map((z) => zonenZeile(z, `${z.z} · ${z.name}`, z.text, "/100 m")).join("")}</ul>
      <p class="td-hinweis">Eigene Festlegung, keine Studienvorgabe: Anteile der CSS-Zeit (Z1 über 115 %, Z2 105–115 %, Z3 100–105 %, Z4 96–100 %, Z5 schneller).${css && css.geschaetzt ? " Mit einer Schätzung gelten sie nur grob." : ""}</p>`;
    else if (modus === "puls") zonen = `${AB().zonenbalken(SB().balken(sp.zonen), "Pulszonen im Wasser")}<ul class="td-kz-liste ab-kz-liste">${sp.zonen.map((z) => zonenZeile(z, z.z, z.text, "bpm")).join("")}</ul><p class="td-hinweis">${esc(sp.hinweis)}</p>`;
    const schalter = tz && sp ? AB().seg([["tempo", "Tempo"], ["puls", "Puls"]], modus, { attr: "data-sb-modus", label: "Zonen nach Tempo oder nach Puls" }) : "";
    const puls0 = sp ? "" : `<p class="td-hinweis">Eigene Pulszonen fürs Schwimmen sind noch nicht festgelegt – bis dahin gilt der Standard der Uhr.</p>`;
    const mehr = [
      { titel: "CSS-Test eintragen", sub: "400 m und 200 m, gleichmässig und maximal", attr: 'data-sb-u="eingabe"' },
      { titel: "Test-Einheit", sub: T.sub, attr: 'data-sb-u="testeinheit"' },
      { titel: "Technikübungen", sub: `${SW().UEBUNGEN.length} Übungen mit Hilfsmitteln und Schwerpunkt`, attr: 'data-sb-u="uebungen"' },
      { titel: "Gespeicherte Tests", sub: L.length ? `${L.length} Test${L.length > 1 ? "s" : ""}, neuester zuerst` : "Noch kein Test gespeichert", rechts: L.length ? String(L.length) : "", attr: 'data-sb-u="tests"' }];
    const ov = unter("sb-haupt", "Schwimmen", `${SD.melde ? `<p class="ra-satz" role="status">${SD.melde}</p>` : ""}${kopf}${schalter}${zonen}${puls0}${zeilen(mehr)}${detailKnopf()}`,
      typeof o.zurueck === "function" ? () => o.zurueck() : null);
    SD.melde = "";
    ov.querySelectorAll("[data-sb-modus]").forEach((b) => (b.onclick = () => { SD.modus = b.dataset.sbModus; haupt(); }));
    ov.querySelectorAll("[data-sb-u]").forEach((b) => (b.onclick = () => { const k = b.dataset.sbU; if (k === "eingabe") { SD.eingabe = null; SD.edit = null; U.eingabe(null); } else U[k](); }));
    detailBinden(ov);
  };

  /* ------------------------------------------------------------------ CSS-Test eintragen */
  const stunde = (s) => V55S().parseZeit(s);
  function feld(name, label, wert, ph) {
    return `<label class="sb-zeitfeld"><span>${esc(label)}</span><input name="${name}" inputmode="decimal" autocomplete="off" placeholder="${esc(ph)}" value="${esc(wert)}" required></label>`;
  }
  function lies(ov) {
    const fm = ov.querySelector("[data-sb-form]"); if (!fm) return;
    const v = (n) => (fm.elements[n] ? fm.elements[n].value : ""), alt = SD.eingabe || {};
    SD.eingabe = { datum: v("datum"), t400: v("t400"), t200: v("t200"), becken: alt.becken, reihenfolge: alt.reihenfolge, pause: v("pause"), wtemp: v("wtemp"), einschwimmen: v("einschwimmen"),
      geschaetzt: fm.elements.geschaetzt ? fm.elements.geschaetzt.checked : false, quelle: alt.quelle, notiz: v("notiz") };
  }
  /** Live-Rückmeldung unter den Feldern: CSS oder was fehlt (gleiche Prüfung wie auf der bisherigen Seite). */
  function live(ov) {
    const p = ov.querySelector("[data-sb-live]"), fm = ov.querySelector("[data-sb-form]"); if (!p || !fm) return null;
    const a = fm.elements.t400.value.trim(), b = fm.elements.t200.value.trim();
    if (!a && !b) { p.textContent = ""; p.className = "td-hinweis sb-live"; return null; }
    const t4 = stunde(fm.elements.t400.value), t2 = stunde(fm.elements.t200.value), r = V55S().pruefe(t4, t2, V55S().letzteCss(SD.edit));
    if (r.fehler.length) { p.textContent = r.fehler[0]; p.className = "td-hinweis sb-live sb-bad"; return null; }
    p.textContent = `CSS ${SB().mmss(r.css)} /100 m${r.hinweise && r.hinweise.length ? " – " + r.hinweise[0] : ""}${r.frage ? " – " + r.frage : ""}`; p.className = "td-hinweis sb-live"; return r;
  }
  U.eingabe = function (id) {
    if (!bereit()) return;
    const L = tests(), t = id ? L.find((x) => x.id === id) : null;
    if (!SD.eingabe || SD.edit !== id) { SD.edit = t ? id : null; SD.fehler = ""; SD.eingabe = SB().eingabeStart(heute(), t, V55S().standardBecken ? V55S().standardBecken() : "25"); }
    const e = SD.eingabe, mehrOffen = !!t;
    const chips = (liste, aktiv, attr, label) => AB().seg(liste, aktiv, { attr, label });
    const inner = `<form class="sb-form" data-sb-form novalidate>
      <p class="td-hinweis">Ablauf: gut einschwimmen, 400 m maximal gleichmässig, locker erholen, dann 200 m maximal. Zeiten als Minuten:Sekunden, zum Beispiel 9:00.</p>
      <div class="sb-zeiten">${feld("t400", "400 m", e.t400, "9:00")}${feld("t200", "200 m", e.t200, "4:20")}</div>
      <p class="td-hinweis sb-live" data-sb-live aria-live="polite"></p>
      <div class="css-grid"><label class="span2">Datum<input type="date" name="datum" max="${esc(heute())}" value="${esc(e.datum)}" required></label></div>
      <h3 class="ra-h">Becken</h3>${chips(SB().BECKEN, e.becken, "data-sb-becken", "Becken")}
      <h3 class="ra-h">Reihenfolge</h3>${chips(SB().REIHENFOLGE, e.reihenfolge, "data-sb-rf", "Reihenfolge der Strecken")}
      <details class="more sb-mehr"${mehrOffen ? " open" : ""}><summary><span>Mehr Angaben<small>sonst: 10 min Pause, von Hand gestoppt</small></span></summary>
        <h3 class="ra-h">Zeit genommen</h3>${chips(SB().QUELLE, e.quelle, "data-sb-quelle", "Wie die Zeit genommen wurde")}
        <div class="css-grid">
          <label>Pause dazwischen (min)<input name="pause" type="number" min="0" max="60" step="1" value="${esc(e.pause)}"></label>
          <label>Wassertemperatur (°C)<input name="wtemp" type="number" min="10" max="35" step="0.5" value="${esc(e.wtemp)}" placeholder="optional"></label>
          <label class="span2">Einschwimmen / Ablauf<input name="einschwimmen" value="${esc(e.einschwimmen)}" placeholder="z. B. 10 min locker, 4 × 25 m steigernd"></label>
          <label class="span2 css-schaetz"><input type="checkbox" name="geschaetzt"${e.geschaetzt ? " checked" : ""}> Schätzung – noch nicht geschwommen (zählt für den Plan, nicht für «Meine Entwicklung»)</label>
          <label class="span2">Notiz (Bedingungen)<input name="notiz" value="${esc(e.notiz)}" placeholder="z. B. Bahn geteilt, Wende ohne Rolle"></label>
        </div></details>
      <p class="hint down" role="alert" data-sb-fehler${SD.fehler ? "" : " hidden"}>${esc(SD.fehler)}</p>
    </form>`;
    const ov = unter("sb-eingabe", t ? "CSS-Test ändern" : "CSS-Test eintragen", inner, () => { SD.eingabe = null; SD.edit = null; if (t) U.tests(); else haupt(); }, pille("data-sb-speichern", "Speichern ✓"));
    const fm = ov.querySelector("[data-sb-form]");
    const wahl = (attr, key) => ov.querySelectorAll(`[${attr}]`).forEach((b) => (b.onclick = () => { lies(ov); SD.eingabe[key] = b.dataset[attr.replace(/^data-/, "").replace(/-([a-z])/g, (m, c) => c.toUpperCase())]; ov.querySelectorAll(`[${attr}]`).forEach((x) => x.setAttribute("aria-pressed", String(x === b))); }));
    wahl("data-sb-becken", "becken"); wahl("data-sb-rf", "reihenfolge"); wahl("data-sb-quelle", "quelle");
    fm.addEventListener("input", () => { live(ov); const p = ov.querySelector("[data-sb-fehler]"); if (p) p.hidden = true; });
    fm.addEventListener("submit", (ev) => { ev.preventDefault(); U.speichern(ov); });
    ov.querySelector("[data-sb-speichern]").onclick = () => U.speichern(ov);
    live(ov);
  };
  /** Speichern wie auf der bisherigen Seite: prüfen, Eintrag bauen (V55S.itemAus), in den Eingang dieses Geräts, Entwicklung neu rechnen. */
  U.speichern = async function (ov) {
    lies(ov);
    const e = SD.eingabe, fm = ov.querySelector("[data-sb-form]"), t4 = stunde(e.t400), t2 = stunde(e.t200), r = V55S().pruefe(t4, t2, V55S().letzteCss(SD.edit));
    const zeigen = (m) => { SD.fehler = m; const p = ov.querySelector("[data-sb-fehler]"); if (p) { p.textContent = m; p.hidden = false; p.scrollIntoView({ block: "nearest" }); } };
    if (r.fehler.length) { zeigen(r.fehler[0]); if (fm.elements.t400 && stunde(e.t400) == null) fm.elements.t400.focus(); return; }
    if (!e.datum) { zeigen("Bitte ein Datum wählen."); return; }
    if (r.frage && SD.bestaetigt !== t4 + "|" + t2) { SD.bestaetigt = t4 + "|" + t2; zeigen(r.frage); return; }      // css-plausibel-1.0: bei mehr als 10 % Abweichung einmal nachfragen
    SD.bestaetigt = null;
    const alt = SD.edit ? tests().find((x) => x.id === SD.edit) : null;
    const item = V55S().itemAus({ datum: e.datum, becken: e.becken, reihenfolge: e.reihenfolge, pause: e.pause, wtemp: e.wtemp, einschwimmen: e.einschwimmen, geschaetzt: e.geschaetzt, quelle: e.quelle, notiz: e.notiz }, alt || {}, t4, t2, r.css);
    await V55S().sichern(item);
    SD.melde = V55S().meldung(C, item, r.css); SD.eingabe = null; SD.edit = null; SD.fehler = "";
    haupt();
  };

  /* ------------------------------------------------------------------ Test-Einheit */
  U.testeinheit = function () {
    if (!bereit()) return;
    const plan = window.V59L ? window.V59L.cssPlan(C.D.tests, tests(), heute()) : { liste: [], naechster: null }, T = SB().testInfo(plan, heute(), V55S().wtag);
    unter("sb-testeinheit", "Test-Einheit", `<p class="ra-satz">${esc(T.sub)}</p>${T.verpasst ? `<p class="td-hinweis">${esc(T.verpasst)}</p>` : ""}
      ${plan.liste.length ? `<h3 class="ra-h">Testkalender</h3><p class="td-hinweis">${plan.liste.map((x) => `${x.done ? "✓ " : ""}${esc(C.dateCH(x.date))}`).join(" · ")}</p>` : ""}
      <h3 class="ra-h">Ablauf</h3><ol class="css-ablauf">${SB().TEST_SCHRITTE.map((s) => `<li>${esc(s)}</li>`).join("")}</ol><p class="td-hinweis">${esc(SB().TEST_HINWEIS)}</p>`, haupt,
      pille("data-sb-eintragen", "CSS-Test eintragen")).querySelector("[data-sb-eintragen]").onclick = () => { SD.eingabe = null; SD.edit = null; U.eingabe(null); };
  };

  /* ------------------------------------------------------------------ Gespeicherte Tests */
  U.tests = function () {
    if (!bereit()) return;
    const Z = SB().testZeilen(tests(), (a, b) => window.FK.css(a, b));
    const ov = unter("sb-tests", "Gespeicherte Tests", Z.length ? `<p class="td-hinweis">Neuester zuerst. Tippe einen Test an, um die Zeiten zu korrigieren.</p>${zeilen(Z.map((z) => ({ titel: z.titel,
      chip: z.geschaetzt ? AB().chip("Geschätzt", "warn") : "", sub: z.sub + (z.diff ? " · " + z.diff : ""), rechts: z.rechts + " /100 m", attr: `data-sb-test="${esc(z.id)}"` })))}`
      : `<p class="td-hinweis">Noch kein CSS-Test gespeichert. Ablauf: gut einschwimmen, 400 m maximal gleichmässig, locker erholen, 200 m maximal.</p>`, haupt, pille("data-sb-neu", "+ CSS-Test"));
    ov.querySelectorAll("[data-sb-test]").forEach((b) => (b.onclick = () => { SD.eingabe = null; SD.edit = null; U.eingabe(b.dataset.sbTest); }));
    ov.querySelector("[data-sb-neu]").onclick = () => { SD.eingabe = null; SD.edit = null; U.eingabe(null); };
  };

  /* ------------------------------------------------------------------ Technikübungen */
  function uebFilter() {
    if (!SD.uebungen) SD.uebungen = { hilfsmittel: store.get("sf.sw.f.h") || "", schwerpunkt: store.get("sf.sw.f.s") || "" };
    return SD.uebungen;
  }
  U.uebungen = function () {
    if (!bereit()) return;
    const f = uebFilter(), L = SB().uebungen(f), S = SW();
    const hil = SB().HILFSMITTEL_FILTER.map(([k, t]) => [k, t]), sw = [["", "Alle"]].concat(Object.entries(S.SCHWERPUNKTE));
    const ov = unter("sb-uebungen", "Technikübungen", `<h3 class="ra-h">Hilfsmittel</h3>${AB().seg(hil, f.hilfsmittel || "", { attr: "data-sb-fh", label: "Nach Hilfsmittel filtern" })}
      <h3 class="ra-h">Schwerpunkt</h3><div class="sb-chips" role="group" aria-label="Nach Schwerpunkt filtern">${sw.map(([k, t]) => `<button type="button" class="sb-chip" data-sb-fs="${esc(k)}" aria-pressed="${k === (f.schwerpunkt || "")}">${esc(t)}</button>`).join("")}</div>
      <p class="td-hinweis">${L.length} von ${S.UEBUNGEN.length} Übungen. Antippen für die Beschreibung.</p>
      ${L.length ? zeilen(L.map((u) => { const z = SB().uebungZeile(u); return { titel: z.titel, sub: z.sub, attr: `data-sb-ueb="${esc(z.id)}"` }; })) : `<p class="td-hinweis">Keine Übung passt zu dieser Auswahl.</p>`}`, haupt);
    ov.querySelectorAll("[data-sb-fh]").forEach((b) => (b.onclick = () => { f.hilfsmittel = b.dataset.sbFh; store.set("sf.sw.f.h", f.hilfsmittel); U.uebungen(); }));
    ov.querySelectorAll("[data-sb-fs]").forEach((b) => (b.onclick = () => { f.schwerpunkt = b.dataset.sbFs; store.set("sf.sw.f.s", f.schwerpunkt); U.uebungen(); }));
    ov.querySelectorAll("[data-sb-ueb]").forEach((b) => (b.onclick = () => { if (window.SWUI && SWUI.uebungBlatt) SWUI.uebungBlatt(b.dataset.sbUeb, () => U.uebungen()); }));
  };
})();
