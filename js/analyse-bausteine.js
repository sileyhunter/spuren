/* V9.99.31 analyse-bausteine-1.0 – gemeinsame Bausteine für die neuen Analyse-Blätter (Silas 11.12.2026: «du kannst bauen»; Etappe 7 aus
   `claude/entscheidungen-enduco-10-12-analyse.md`). Nur Text (HTML-Zeichenketten), keine DOM-Zugriffe: darum ohne Browser testbar.
   Bausteine: Zeitraum-Schalter (seg), Kennzahlzeile (kz), Chip-Urteil (chip), Zeile mit › (zeilen), Zonenbalken, gestapelte Wochensäulen mit Skala rechts.
   Aussehen: css/v6.css, Abschnitt «ab-» (nur Variablen). Die Blätter Trainingsdaten, Training Status und Check-in nutzen weiterhin ihre eigenen Klassen (td-, sv-, ci-);
   die neuen Blätter (ab Intensitätsverteilung) bauen auf diesen Bausteinen auf. Nichts hier ändert Plan oder Daten. */
(function () {
  "use strict";
  const node = typeof module !== "undefined" && module.exports;
  const AB = { VERSION: "analyse-bausteine-1.0" };
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  AB.esc = esc;

  /** Zahl mit Komma als Dezimalzeichen, ’ als Tausendertrennung und typografischem Minus (wie überall auf der Seite, unabhängig vom Gerät); n = höchstens so viele Nachkommastellen. */
  AB.zahl = function (x, n) {
    if (!isNum(x)) return "–";
    const f = Math.pow(10, n || 0), r = Math.round(Math.abs(x) * f) / f, [g, d] = String(r.toFixed(n || 0)).split(".");
    return `${x < 0 && r ? "−" : ""}${g.replace(/\B(?=(\d{3})+(?!\d))/g, "’")}${d && +d ? "," + d.replace(/0+$/, "") : ""}`;
  };

  /** Schalter über die ganze Breite (Zeitraum, Sportsystem …). items = [[schluessel, text], …]; o = { attr: "data-x-zr", label: "Zeitraum" }. */
  AB.seg = function (items, aktiv, o) {
    o = o || {};
    const attr = o.attr || "data-ab-seg";
    return `<div class="seg td-zr ab-seg" role="group" aria-label="${esc(o.label || "Auswahl")}" style="grid-template-columns:repeat(${Math.max(1, items.length)},minmax(0,1fr))">`
      + items.map(([k, t]) => `<button type="button" ${attr}="${esc(k)}" aria-pressed="${k === aktiv}">${esc(t)}</button>`).join("") + `</div>`;
  };

  /** Chip mit Urteil. ton: good | warn | bad | muted (Farbe nur über Variablen); das Wort trägt die Aussage, nicht nur die Farbe. */
  AB.chip = function (text, ton) {
    return `<span class="ab-chip ab-chip-${["good", "warn", "bad", "muted"].includes(ton) ? ton : "muted"}">${esc(text)}</span>`;
  };

  /** Kennzahlzeilen im Stil «Name | Zusatz | grosse Zahl und kleine Einheit». Antippen tönt die Zeile und wählt die Reihe.
   *  zeilen = [{ name, sub, gross, einheit, aktiv, farbe (CSS-Variable), attr: 'data-x="1"' }]. */
  AB.kz = function (zeilen) {
    return `<ul class="td-kz-liste ab-kz-liste">` + (zeilen || []).map((z) => `<li><button type="button" class="td-kz ab-kz" ${z.attr || ""} aria-pressed="${!!z.aktiv}"${z.farbe ? ` style="--kzc:var(${esc(z.farbe)})"` : ""}>`
      + `<b class="td-kn">${z.farbe ? `<i class="ab-punkt" aria-hidden="true"></i>` : ""}${esc(z.name)}</b>`
      + `<small class="td-pw">${esc(z.sub || "")}</small>`
      + `<span class="td-kw"><b>${esc(z.gross)}</b>${z.einheit ? `<i>${esc(z.einheit)}</i>` : ""}</span></button></li>`).join("") + `</ul>`;
  };

  /** Zeilen mit › (alles Erklärende steht dahinter, nicht auf der Hauptansicht). zeilen = [{ titel, sub, chip (fertiges HTML), rechts, attr }]. */
  AB.zeilen = function (zeilen, pfeilHTML) {
    return `<ul class="ab-zeilen">` + (zeilen || []).map((z) => `<li><button type="button" class="ab-z" ${z.attr || ""}><span class="ab-z-t"><b>${esc(z.titel)}</b>`
      + `${z.chip ? `<span class="ab-z-c">${z.chip}</span>` : ""}${z.sub ? `<small>${esc(z.sub)}</small>` : ""}</span>`
      + `<span class="ab-z-r">${z.rechts ? `<b>${esc(z.rechts)}</b>` : ""}<span class="ab-pfeil" aria-hidden="true">${pfeilHTML || "›"}</span></span></button></li>`).join("") + `</ul>`;
  };

  /** Zonenbalken: teile = [{ pct, farbe (CSS-Variable), name }]. Breite folgt dem Anteil; Teile unter 1 % bleiben unsichtbar (die Zeilen darunter nennen sie). */
  AB.zonenbalken = function (teile, label) {
    const t = (teile || []).filter((x) => isNum(x.pct) && x.pct > 0);
    return `<div class="ab-zb" role="img" aria-label="${esc(label || (teile || []).map((x) => `${x.name} ${x.pct} %`).join(", "))}">`
      + t.map((x) => `<i style="flex:${x.pct} 1 0;background:var(${esc(x.farbe)})"></i>`).join("") + `</div>`;
  };

  /** Skala nach oben runden: ein «schöner» Höchstwert und 2–3 Teilstriche. */
  AB.skala = function (max) {
    if (!isNum(max) || max <= 0) return { max: 1, schritte: [0, 1] };
    const p = Math.pow(10, Math.floor(Math.log10(max))), f = max / p, n = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10, hoch = n * p;
    const s = [0, hoch / 2, hoch].map((v) => Math.round(v * 1000) / 1000);
    return { max: hoch, schritte: s };
  };

  /** Gestapelte Wochensäulen (z. B. locker/mittel/hart). o = { spalten: [{ teile: [v0, v1, …] }], farben: [css-Variable …], max, schritte, achse: [Index …], achseText(i), sel, fokus (Teil-Index oder null),
   *  fmt(v) für die Skala, aria }. Die unterste Schicht ist Teil 0. Die Auswahl läuft über die Fläche (Zeiger/Pfeiltasten), nicht über 52 winzige Knöpfe. */
  AB.saeulen = function (o) {
    const sp = o.spalten || [], n = sp.length, max = o.max > 0 ? o.max : 1, fmt = o.fmt || ((v) => AB.zahl(v, 1));
    const cols = sp.map((c, i) => {
      const teile = (c.teile || []).map((v, j) => {
        const h = Math.max(0, (v || 0) / max * 100);
        return h > 0 ? `<i class="ab-t${o.fokus != null && o.fokus !== j ? " ab-dim" : ""}" style="height:${h.toFixed(2)}%;background:var(${esc(o.farben[j])})"></i>` : "";
      }).join("");
      return `<span class="ab-col${o.sel === i ? " ab-sel" : ""}">${teile}</span>`;
    }).join("");
    const gitter = (o.schritte || []).map((v) => `<i class="ab-g" style="bottom:${(v / max * 100).toFixed(2)}%"></i><span class="ab-yl" style="bottom:${(v / max * 100).toFixed(2)}%">${esc(fmt(v))}</span>`).join("");
    const achse = (o.achse || []).map((i) => { const x = (i + 0.5) / n * 100; return `<span${x < 7 ? ' class="ab-l"' : x > 93 ? ' class="ab-r"' : ""} style="left:${x.toFixed(3)}%">${esc(o.achseText ? o.achseText(i) : String(i))}</span>`; }).join("");
    return `<div class="ab-saeulen"><div class="ab-plot" tabindex="0" role="img" aria-label="${esc(o.aria || "Säulen je Woche")}">${gitter}<div class="ab-cols">${cols}</div></div><div class="ab-ax" aria-hidden="true">${achse}</div></div>`;
  };

  /** Index der Säule unter einem Anteil der Breite 0…1 (für Zeiger); null ohne Säulen. */
  AB.naechste = (n, anteil) => (n > 0 && isNum(anteil) ? Math.max(0, Math.min(n - 1, Math.floor(anteil * n))) : null);

  /** Zeitangabe «1. Dez. – 28. Dez. 2026» aus zwei ISO-Daten (UTC, damit die Zeitzone des Geräts nichts verschiebt). */
  AB.zeitraumText = function (vonISO, bisISO) {
    const d = (iso, mitJahr) => new Date(iso + "T12:00:00Z").toLocaleDateString("de-CH", { day: "numeric", month: "short", year: mitJahr ? "numeric" : undefined, timeZone: "UTC" });
    return `${d(vonISO, vonISO.slice(0, 4) !== bisISO.slice(0, 4))} – ${d(bisISO, true)}`;
  };

  if (node) module.exports = AB;
  if (typeof window !== "undefined") window.AB = AB;
})();
