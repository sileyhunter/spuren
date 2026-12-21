/* V9.99.49 schwimmen-blatt-1.0 – Anordnung für das Blatt «Schwimmen» (Silas 12.12.2026: «kannst du weiter machen?», Etappe 13; Entscheidung 10 aus `claude/entscheidungen-enduco-10-12-analyse.md`).
   Reine Anordnung ohne DOM und ohne neue Rechnung: V55S (js/v55-schwimmen.js) liefert den gültigen CSS und die Tests, SW (js/schwimmen.js) die Tempo-Zonen aus dem CSS und die Übungen;
   dieses Modul macht daraus die CSS-Zeile mit Chip, die Zonenzeilen (Tempo oder Puls), die Zeilen mit ›, die Liste der gespeicherten Tests und die Schritte der Test-Einheit.
   Der CSS-Test bleibt der einzige Massstab im Wasser; der Puls am Handgelenk ist nur Orientierung. Keine Trainingsvorgabe. */
(function () {
  "use strict";
  const node = typeof module === "object" && module.exports;
  const SB = { VERSION: "schwimmen-blatt-1.0", ZFARBEN: ["--zc-z1", "--zc-z2", "--zc-z3", "--zc-z4", "--zc-z5"] };
  const MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const dep = () => ({ SW: node ? require("./schwimmen.js") : window.SW, AB: node ? require("./analyse-bausteine.js") : window.AB });
  const mmss = (s) => { if (!isNum(s)) return "–"; const r = Math.round(s * 10) / 10, m = Math.floor(r / 60), x = r - m * 60; return `${m}:${(x < 10 ? "0" : "") + (Number.isInteger(x) ? x : x.toFixed(1))}`; };
  SB.mmss = mmss;
  SB.datumLang = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || "")); return m ? `${+m[3]}. ${MONATE[+m[2] - 1]} ${m[1]}` : ""; };

  /** CSS-Zeile: css = V55S.cssAktuell(Tests) → { wert, einheit, chip: { text, ton }, sub } oder null. */
  SB.cssZeile = function (css) {
    if (!css) return null;
    return { wert: `${css.geschaetzt ? "≈ " : ""}${mmss(css.s)}`, einheit: "/100 m", chip: css.geschaetzt ? { text: "Geschätzt", ton: "warn" } : css.vorschau ? { text: "Vorschau", ton: "muted" } : { text: "Bestätigt", ton: "good" },
      sub: `Vom ${SB.datumLang(css.datum)}${css.geschaetzt ? " · noch nicht geschwommen" : ""}` };
  };
  /** Tempo-Zonen aus dem CSS (Anteile der CSS-Zeit): [{ z, name, text, farbe }] oder null ohne gültigen CSS. */
  SB.tempoZonen = function (css_s) {
    const { SW } = dep(), Z = SW.cssZonen(css_s);
    return Z ? Z.map((z, i) => ({ z: z.z, name: z.name, text: SW.zoneText(z), farbe: SB.ZFARBEN[i % SB.ZFARBEN.length] })) : null;
  };
  /** Text einer Pulszone: «unter 129», «129–142», «ab 159». */
  SB.pulsText = function (z, hfmax) {
    if (!z) return "";
    if (z.von == null) return `unter ${z.bis}`;
    if (z.bis == null) return `ab ${z.von}${isNum(hfmax) && hfmax > z.von ? ` (bis ${hfmax})` : ""}`;
    return `${z.von}–${z.bis}`;
  };
  /** Pulszonen im Wasser (eigener Datenschlüssel schwimm_puls): { zonen: [{ z, text, farbe }], hinweis, stand } oder null. */
  SB.pulsZonen = function (sp) {
    const L = sp && Array.isArray(sp.zonen) && sp.zonen.length ? sp.zonen : null;
    if (!L) return null;
    return { zonen: L.map((z, i) => ({ z: z.z, text: SB.pulsText(z, null), farbe: SB.ZFARBEN[i % SB.ZFARBEN.length] })), hinweis: sp.hinweis || "Der Puls am Handgelenk ist im Wasser ungenau und verzögert; das Tempo (CSS) bleibt der Massstab.", stand: sp.stand || null };
  };
  /** Zonenbalken: gleich breite Felder (die Zonen sind Anteile der CSS-Zeit, keine Zeitanteile). */
  SB.balken = (zonen) => (zonen || []).map((z) => ({ name: z.z, pct: 100 / (zonen.length || 1), farbe: z.farbe }));

  /** Zeile «Test-Einheit»: nächster Test im Testkalender und offener Test aus der Vergangenheit. plan = V59L.cssPlan(…), heute = ISO. */
  SB.testInfo = function (plan, heute, wtag) {
    const nx = plan && plan.naechster, vp = ((plan && plan.liste) || []).filter((t) => !t.done && t.date < heute).pop() || null;
    return { sub: nx ? `Nächster CSS-Test: ${wtag ? wtag(nx.date) : nx.date}${nx.note ? " – " + nx.note : ""}` : "Kein CSS-Test im Testkalender offen",
      verpasst: vp ? `Offen aus der Vergangenheit: ${wtag ? wtag(vp.date) : vp.date}${vp.note ? " (" + vp.note + ")" : ""} – der CSS gilt bis dahin als Schätzung.` : "" };
  };
  SB.TEST_SCHRITTE = ["400 m einschwimmen, dann 4 × 50 m steigernd mit 15 s Pause", "2 min Pause", "400 m maximal, gleichmässig – Zeit merken", "Erholung 5–10 min locker, Taste drücken, wenn bereit", "200 m maximal – Zeit merken", "200 m ausschwimmen"];
  SB.TEST_HINWEIS = "Bahn 50 m (wie in den Planeinstellungen; ein anderes Becken beim Eintragen angeben). Zeiten nach der Einheit bei «CSS-Test eintragen» eintragen. Als Workout für die Uhr gibt es «IN · CSS-Test 400/200» (1400 m, Bahn 50 m, Erholung per Taste); es kommt nach Garmin Connect, wenn du es willst – die Seite lädt nichts selbst hoch.";

  /** Gespeicherte Tests, neueste zuerst: { id, titel, sub, rechts, status, diff } – der Unterschied gilt gegenüber dem vorigen Test im gleichen Becken. css(t400, t200) rechnet den CSS (FK.css). */
  SB.testZeilen = function (L, css) {
    const S = (L || []).filter((t) => t && isNum(t.t400) && isNum(t.t200));
    const bk = (t) => (t.becken ? t.becken + " m Becken" : "Freiwasser");
    return S.map((t, i) => {
      const c = css(t.t400, t.t200); let pv = null;
      for (let k = i - 1; k >= 0; k--) if ((S[k].becken || "frei") === (t.becken || "frei") && isNum(css(S[k].t400, S[k].t200))) { pv = S[k]; break; }
      const d = pv && isNum(c) ? c - css(pv.t400, pv.t200) : null;
      const teile = [`400 m ${mmss(t.t400)}`, `200 m ${mmss(t.t200)}`, bk(t)];
      if (t.wasser && isNum(t.wasser.temp_c)) teile.push(`${String(t.wasser.temp_c).replace(".", ",")} °C`);
      if (t.quelle) teile.push(t.quelle);
      return { id: t.id, datum: t.datum, titel: SB.datumLang(t.datum), sub: teile.join(" · "), rechts: `${t.geschaetzt ? "≈ " : ""}${mmss(c)}`, geschaetzt: !!t.geschaetzt, korrigiert: !!t.korrigiert,
        diff: d == null ? "" : d === 0 ? "gleich gegenüber dem vorigen Test im gleichen Becken" : `${d < 0 ? "−" : "+"}${mmss(Math.abs(d))} /100 m gegenüber dem vorigen Test im gleichen Becken` };
    }).reverse();
  };

  /** Technikübungen: Zahl und Filter. f = { hilfsmittel: ""|"ohne"|Schlüssel, schwerpunkt: ""|Schlüssel }. */
  SB.uebungen = function (f) {
    const { SW } = dep();
    return SW.filtern({ hilfsmittel: (f && f.hilfsmittel) || null, schwerpunkt: (f && f.schwerpunkt) || null });
  };
  SB.uebungZeile = function (u) {
    const { SW } = dep();
    return { id: u.id, titel: u.name, sub: `${u.h.noetig.length ? u.h.noetig.map((h) => SW.HILFSMITTEL[h]).join(", ") : "ohne Hilfsmittel"} · ${u.s.slice(0, 2).map((k) => SW.SCHWERPUNKTE[k]).join(", ")}` };
  };
  SB.HILFSMITTEL_FILTER = [["", "Alle"], ["ohne", "Ohne"], ["brett", "Brett"], ["pullbuoy", "Pullbuoy"], ["flossen", "Flossen"], ["paddles", "Paddles"]];

  /** Auswahlfelder der Eingabe als Chips: [Schlüssel, Text]. */
  SB.BECKEN = [["25", "25 m"], ["50", "50 m"], ["frei", "Freiwasser"]];
  SB.REIHENFOLGE = [["400 zuerst, dann 200", "400 → 200"], ["200 zuerst, dann 400", "200 → 400"]];
  SB.QUELLE = [["von Hand gestoppt", "Von Hand"], ["Uhr: manuelle Runde", "Uhr (Runde)"], ["Trainer/Begleitung", "Begleitung"]];
  /** Anfangswerte der Eingabe: leer oder aus einem vorhandenen Test. */
  SB.eingabeStart = function (heute, t, standardBecken) {
    if (!t) return { datum: heute, t400: "", t200: "", becken: standardBecken === "50" ? "50" : "25", reihenfolge: SB.REIHENFOLGE[0][0], pause: "10", wtemp: "", einschwimmen: "", geschaetzt: false, quelle: SB.QUELLE[0][0], notiz: "" };
    const pr = t.protokoll || {};
    return { datum: t.datum, t400: mmss(t.t400), t200: mmss(t.t200), becken: t.becken ? String(t.becken) : "frei", reihenfolge: pr.reihenfolge || SB.REIHENFOLGE[0][0], pause: pr.pause_min != null ? String(pr.pause_min) : "10",
      wtemp: t.wasser && t.wasser.temp_c != null ? String(t.wasser.temp_c) : "", einschwimmen: pr.einschwimmen || "", geschaetzt: !!t.geschaetzt, quelle: t.quelle && t.quelle !== "Schätzung" ? t.quelle : SB.QUELLE[0][0], notiz: t.notiz || "" };
  };

  if (node) module.exports = SB;
  if (typeof window !== "undefined") window.SB = SB;
})();
