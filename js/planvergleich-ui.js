/* V9.99.59 planvergleich-blatt-1.0 – Bausteine für die Seite «Planvergleich» im Stil von enduco (Silas 11.12.2026, Entscheidung 19, «Planvergleich»):
   Wochenpfeile, Kennzahlzeilen Geplant / Absolviert / Unterschied, Zeilen je Sportart, zwei Zonenbalken (geplant und absolviert); Zeit, Verlauf und «So wird gerechnet»
   stehen hinter Zeilen mit › in Blättern. Dieses Modul liefert nur HTML aus schon gerechneten Wochen (V7.planvergleich, js/v7.js) – gerechnet wird hier nichts.
   Zeiten als h:mm (wie im Tagebuch), Unterschiede mit Vorzeichen und typografischem Minus. Farben nur über Variablen (css/v6.css). */
(function (root) {
  "use strict";
  const PV = {};
  PV.VERSION = "planvergleich-blatt-1.0";
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /** Sekunden als «h:mm» (auf Minuten gerundet; nie negativ). */
  PV.hm = (s) => { const m = Math.round(Math.max(0, isNum(s) ? s : 0) / 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`; };
  /** Zeitunterschied mit Vorzeichen: «+0:32», «−1:11», «±0:00» (ab einer halben Minute Abstand gibt es ein Vorzeichen). */
  PV.vzHm = (s) => { const m = Math.round(Math.abs(isNum(s) ? s : 0) / 60); return `${m === 0 ? "±" : s > 0 ? "+" : "−"}${PV.hm(Math.abs(s))}`; };
  /** Prozent mit Vorzeichen: «+8 %», «−28 %», «±0 %». */
  PV.vzProzent = (p) => (isNum(p) ? `${p > 0 ? "+" : p < 0 ? "−" : "±"}${Math.abs(p)} %` : "");

  /** Kennzahlzeilen im Stil «Name | Zusatz | grosse Zahl und kleine Einheit» – hier nicht antippbar (kein Knopf).
   *  rows = [{ name, sub, gross, einheit, farbe (CSS-Variable) }] */
  PV.kz = function (rows) {
    return `<ul class="td-kz-liste pv-kz-liste">` + (rows || []).map((z) => `<li><div class="td-kz pv-kz"${z.farbe ? ` style="--kzc:var(${esc(z.farbe)})"` : ""}>`
      + `<b class="td-kn">${z.farbe ? `<i class="ab-punkt" aria-hidden="true"></i>` : ""}${esc(z.name)}</b>`
      + `<small class="td-pw">${esc(z.sub || "")}</small>`
      + `<span class="td-kw"><b>${esc(z.gross)}</b>${z.einheit ? `<i>${esc(z.einheit)}</i>` : ""}</span></div></li>`).join("") + `</ul>`;
  };

  /** Drei Kennzahlzeilen oben: Geplant (Mein Plan oder Enduco), Absolviert (Garmin), Unterschied (nur wo vergleichbar, sonst «n. v.»). */
  PV.kopfZeilen = function (w) {
    const pct = w.diff_pct != null;
    return [
      { name: "Geplant", sub: w.soll.quelle === "mein" ? "Mein Plan" : "Enduco geplant", gross: PV.hm(w.soll.stunden), einheit: "h" },
      { name: "Absolviert", sub: "Garmin", gross: PV.hm(w.ist.stunden), einheit: "h" },
      { name: "Unterschied", sub: pct ? PV.vzProzent(w.diff_pct) : "Abweichung", gross: pct ? PV.vzHm(w.diff_s) : "n. v.", einheit: pct ? "h" : "" },
    ];
  };

  /** Eine Zeile je Sportart (Schwimmen, Rad, Laufen, dazu «Touren», wenn es welche gab; touren-zaehlen-1.0): geplant und absolviert im Zusatz, der Unterschied gross. */
  PV.sportZeilen = function (w, namen, farben) {
    const T = w.je.touren, mitT = w.mitTouren && T && (T.soll > 0 || T.ist > 0);
    if (mitT) { namen = Object.assign({ touren: "Touren" }, namen); farben = Object.assign({ touren: "--sp-ski" }, farben); }
    return ["schwimm", "rad", "lauf"].concat(mitT ? ["touren"] : []).map((k) => {
      const j = w.je[k], pct = j.diff_pct != null;
      const zusatz = `geplant ${PV.hm(j.soll)} · absolviert ${PV.hm(j.ist)}`;
      return { name: namen[k], sub: pct ? `${zusatz} · ${PV.vzProzent(j.diff_pct)}` : j.ist > 0 && !(j.soll > 0) ? `${zusatz} · nicht geplant` : zusatz,
        gross: pct ? PV.vzHm(j.diff_s) : "–", einheit: pct ? "h" : "", farbe: farben[k] };
    });
  };

  /** Anteile je Zone in Prozent aus den Sekunden (Summe 100); leer, wenn keine Zeit. */
  PV.prozente = (z) => { const t = (z || []).reduce((s, v) => s + (isNum(v) ? v : 0), 0); return t > 0 ? z.map((v) => Math.round((100 * (isNum(v) ? v : 0)) / t)) : null; };
  /** Teile für den Zonenbalken (AB.zonenbalken): [{ pct, farbe, name }]. */
  PV.zonenTeile = function (z, vars, namen) {
    const p = PV.prozente(z);
    return p ? p.map((x, i) => ({ pct: x, farbe: vars[i], name: namen[i] })) : [];
  };
  /** Legende der Zonen (Punkt und Name). */
  PV.legende = (vars, namen) => `<p class="pv-leg">${namen.map((n, i) => `<span><i class="v7-dot" style="background:var(${esc(vars[i])})"></i>${esc(n)}</span>`).join("")}</p>`;

  /** Blatt «Intensität im Einzelnen»: je Zone geplante und absolvierte Anteile mit Zeit. */
  PV.zonenListe = function (zS, zI, vars, namen) {
    const pS = PV.prozente(zS), pI = PV.prozente(zI);
    const zelle = (p, s) => `<span class="pv-zv"><b>${p != null ? p + " %" : "–"}</b><small>${s > 0 ? PV.hm(s) : ""}</small></span>`;
    return `<div class="pv-zk" aria-hidden="true"><span></span><span>geplant</span><span>absolviert</span></div><ul class="pv-zl">`
      + namen.map((n, i) => `<li class="pv-zr"><span class="pv-zn"><i class="v7-dot" style="background:var(${esc(vars[i])})"></i><b>${esc(n)}</b></span>${zelle(pS ? pS[i] : null, zS[i])}${zelle(pI ? pI[i] : null, zI[i])}</li>`).join("") + `</ul>`;
  };

  /** Zusatz der Zeile «Zeit» (Netto, Brutto, Pausen). */
  PV.zeitSub = (w) => `Netto ${PV.hm(w.ist.netto)} · Brutto ${PV.hm(w.ist.brutto)} · Pausen ${PV.hm(w.ist.pausen)}`;

  /** Blatt «Zeit»: Netto, Brutto, Pausen als Kennzahlzeilen. */
  PV.zeitZeilen = (w) => [
    { name: "Netto", sub: "alle Sportarten", gross: PV.hm(w.ist.netto), einheit: "h" },
    { name: "Brutto", sub: "gesamt", gross: PV.hm(w.ist.brutto), einheit: "h" },
    { name: "Pausen", sub: "Brutto minus Netto", gross: PV.hm(w.ist.pausen), einheit: "h" },
  ];

  /** Zusatz der Zeile «Verlauf». */
  PV.verlaufSub = (vl) => (vl && vl.n ? `Stunden in ${vl.n} abgeschlossenen ${vl.n === 1 ? "Woche" : "Wochen"}: geplant ${PV.hm(vl.soll_s)}, absolviert ${PV.hm(vl.ist_s)}` : "Noch keine abgeschlossene Woche mit Plan");

  if (typeof module !== "undefined" && module.exports) module.exports = PV; else root.PVUI = PV;
})(typeof window !== "undefined" ? window : globalThis);
