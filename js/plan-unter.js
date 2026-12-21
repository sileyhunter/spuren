/* V9.99.39 plan-unter-1.0 – Plan-Unterseiten wie bei enduco: Testkalender, Trainingsmodell, Aufbau-Check als Zeilen mit Chip, Kennzahlzeilen und Kurve;
   alles Erklärende steht in einem Blatt dahinter (Silas 11.12.2026: «du kannst weiter machen»; Entscheidung 14 aus `claude/entscheidungen-enduco-10-12-analyse.md`,
   Bilder am 11.12. als «wie gezeigt» angenommen). Nur Text (HTML-Zeichenketten), keine DOM-Zugriffe: darum ohne Browser testbar.
   Gerechnet wird hier nichts: Status, Texte und Zahlen kommen fertig aus index.html (Testkalender) und js/v64-ui.js (Modell, Aufbau); nichts geht verloren, Texte wandern
   nur hinter eine Zeile. Aussehen: css/v6.css, Abschnitt «pu-» (nur Variablen); Bausteine aus js/analyse-bausteine.js (AB) und js/kurve.js (KV). */
(function () {
  "use strict";
  const node = typeof module === "object" && module.exports;
  const AB = node ? require("./analyse-bausteine.js") : window.AB;
  const KV = node ? require("./kurve.js") : window.KV;
  const PU = { VERSION: "plan-unter-1.0" };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const TONE = ["good", "warn", "bad", "muted", "info"];

  /** Chip mit Wort (das Wort trägt die Aussage, die Farbe unterstützt nur); ton: good | warn | bad | muted | info. */
  PU.chip = (text, ton) => `<span class="ab-chip ab-chip-${TONE.includes(ton) ? ton : "muted"}">${esc(text)}</span>`;

  /** Zeilen mit › (Antippen öffnet ein Blatt). z = { titel, sub, chips: [HTML …], rechts, vorn (HTML links), attr }. */
  PU.zeilen = function (zeilen, pfeil) {
    return `<ul class="ab-zeilen pu-zeilen">` + (zeilen || []).map((z) => `<li><button type="button" class="ab-z pu-z" ${z.attr || ""}>`
      + `${z.vorn ? `<span class="pu-v" aria-hidden="true">${z.vorn}</span>` : ""}`
      + `<span class="ab-z-t"><b>${esc(z.titel)}</b>${z.sub ? `<small>${esc(z.sub)}</small>` : ""}${z.chips && z.chips.length ? `<span class="ab-z-c pu-chips">${z.chips.join("")}</span>` : ""}</span>`
      + `<span class="ab-z-r">${z.rechts ? `<b>${esc(z.rechts)}</b>` : ""}<span class="ab-pfeil" aria-hidden="true">${pfeil || "›"}</span></span></button></li>`).join("") + `</ul>`;
  };

  /** Zeilen ohne Antippen (alles Nötige steht in der Zeile): z = { titel, sub, chip (HTML), rechts }. */
  PU.infoZeilen = function (zeilen) {
    return `<ul class="ab-zeilen pu-zeilen pu-info">` + (zeilen || []).map((z) => `<li class="ab-z pu-r"><span class="ab-z-t"><b>${esc(z.titel)}</b>${z.sub ? `<small>${esc(z.sub)}</small>` : ""}</span>`
      + `<span class="ab-z-r">${z.chip || ""}${z.rechts ? `<b>${esc(z.rechts)}</b>` : ""}</span></li>`).join("") + `</ul>`;
  };

  /** Kennzahlzeilen «Name | Zusatz | grosse Zahl» zum Antippen (öffnet ein Blatt). z = { name, sub, gross, einheit, attr }. */
  PU.kz = function (zeilen) {
    return `<ul class="td-kz-liste ab-kz-liste pu-kz">` + (zeilen || []).map((z) => `<li><button type="button" class="td-kz ab-kz" ${z.attr || ""}>`
      + `<b class="td-kn">${esc(z.name)}</b><small class="td-pw">${esc(z.sub || "")}</small>`
      + `<span class="td-kw"><b>${esc(z.gross)}</b>${z.einheit ? `<i>${esc(z.einheit)}</i>` : ""}</span></button></li>`).join("") + `</ul>`;
  };

  /** Fuss eines Blatts: Zurück (data-x schliesst), optional Hauptknopf. */
  PU.fuss = (zurueckHTML, haupt) => `<div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${zurueckHTML || "‹"}</button>${haupt || ""}</div>`;
  PU.titel = (titel, sub) => `<div class="blatt-titel"><h2 id="v59-ov-h" tabindex="-1">${esc(titel)}</h2>${sub ? `<p class="sub">${esc(sub)}</p>` : ""}</div>`;
  const abschnitt = (t) => `<h3 class="abschnitt">${esc(t)}</h3>`;
  const absatz = (t) => `<p class="ek-text">${esc(t)}</p>`;

  /* ---------------- Testkalender ---------------- */

  /** Status eines Tests: erledigt | als Nächstes | verpasst | geplant | Vorschlag. t = { done, status, date }; o = { naechster (Test ist der nächste offene), vorbei (Datum liegt vor heute) }. */
  PU.testStatus = function (t, o) {
    o = o || {};
    if (t && t.done) return { art: "erledigt", text: "erledigt", ton: "good" };
    if (o.naechster) return { art: "naechster", text: "als Nächstes", ton: "warn" };
    if (t && (o.vorbei || (o.heute && t.date < o.heute))) return { art: "verpasst", text: "verpasst", ton: "muted" };
    if (t && t.status === "geplant") return { art: "geplant", text: "geplant", ton: "info" };
    return { art: "vorschlag", text: "Vorschlag", ton: "muted" };
  };

  /** Liste der Tests. rows = [{ name, datum, status: { text, ton }, kollision }]; Antippen öffnet das Blatt (data-tk = Index). */
  PU.testListe = function (rows, pfeil) {
    if (!rows || !rows.length) return `<p class="pu-leer">Noch keine Tests vorgeschlagen.</p>`;
    return PU.zeilen(rows.map((r, i) => ({ titel: r.name, sub: r.datum, attr: `data-tk="${i}"`,
      chips: [PU.chip(r.status.text, r.status.ton)].concat(r.kollision ? [PU.chip("Tag passt nicht", "warn")] : []).concat(r.regelbruch ? [PU.chip("Regel verletzt", "warn")] : []) })), pfeil);
  };

  /** Blatt eines Tests: Warum, Regel, Widerspruch zu den Tageseinstellungen, Termin im Wochenplan, Ersatz (nichts wird ohne dein Ja geändert).
   *  r = { name, datum, status, grund, regel, kollision, plan (Text), ersatz (Text), verpasst, regelbruch (Text, testkalender-regelbruch-1.0), regelVorschlag (Text), zurueck (HTML) }. */
  PU.testBlatt = function (r) {
    const wo = [];
    if (r.kollision) wo.push(`Tag passt nicht: ${r.kollision}.${r.plan ? ` Im Wochenplan: ${r.plan}.` : ""}${r.ersatz && r.ersatz !== r.plan ? ` Vorschlag: ${r.ersatz}.` : ""}`);
    else if (r.plan) wo.push(`Im Wochenplan: ${r.plan}.`);
    else if (r.verpasst && r.ersatz) wo.push(`Ersatztermin-Vorschlag: ${r.ersatz} – eingeplant wird nur mit deinem Ja.`);
    return PU.titel(r.name, r.datum)
      + `<div class="ab-chiprow">${PU.chip(r.status.text, r.status.ton)}${r.kollision ? PU.chip("Tag passt nicht", "warn") : ""}${r.regelbruch ? PU.chip("Regel verletzt", "warn") : ""}</div>`
      + abschnitt("Warum") + absatz(`${r.grund || "–"}${r.regel ? ` (${r.regel})` : ""}`)
      + (wo.length ? abschnitt(r.kollision ? "Der Tag" : "Im Plan") + `<p class="ek-text${r.kollision ? " warn-t" : ""}">${esc(wo[0])}</p>` : "")
      + (r.regelbruch ? abschnitt("Regel") + `<p class="ek-text warn-t">${esc(r.regelbruch)}.${r.regelVorschlag ? ` Vorschlag nach Regel: ${esc(r.regelVorschlag)}.` : ""} Nichts wird ohne dein Ja geändert.</p>` : "")
      + PU.fuss(r.zurueck);
  };

  /* ---------------- Trainingsmodell ---------------- */

  /** Radiomarke links in der Zeile (an = gewählt). */
  const marke = (an) => `<i class="pu-rad${an ? " an" : ""}"></i>`;

  /** Liste der Modelle: Name, eine Zeile, Marke für das gewählte. modelle = [{ id, name, kurz, standard }]; gewaehlt = id. */
  PU.modellListe = function (modelle, gewaehlt, pfeil) {
    return PU.zeilen((modelle || []).map((m) => ({ titel: m.name, sub: m.kurz, vorn: marke(m.id === gewaehlt), attr: `data-mm="${esc(m.id)}"`,
      chips: [m.id === gewaehlt ? PU.chip("gewählt", "good") : "", m.standard ? PU.chip("Standard", "muted") : ""].filter(Boolean) })), pfeil);
  };

  /** Blatt eines Modells: Beschreibung, Bestandteile, Wechseldatum, Wahl. m = { id, name, kurz, standard, teile: [{ name, kurz }], quellen (Zahl) };
   *  o = { gewaehlt, mitWechsel, wechsel (ISO), zurueck (HTML) }. Der Knopf «Dieses Modell wählen» (data-mm-wahl) übernimmt erst in die Auswahl; gespeichert wird mit «Übernehmen». */
  PU.modellBlatt = function (m, o) {
    o = o || {};
    return PU.titel(m.name)
      + `<div class="ab-chiprow">${o.gewaehlt ? PU.chip("gewählt", "good") : ""}${m.standard ? PU.chip("Standard", "muted") : ""}</div>`
      + absatz(m.kurz)
      + (m.teile && m.teile.length ? abschnitt("Besteht aus") + PU.infoZeilen(m.teile.map((t) => ({ titel: t.name, sub: t.kurz }))) : "")
      + (o.mitWechsel ? `<label class="mo-wechsel pu-wechsel">Rennspezifisch ab<input type="date" name="w" value="${esc(o.wechsel || "")}" required></label>` : "")
      + (m.quellen ? `<p class="pu-hinweis">${m.quellen} ${m.quellen === 1 ? "Studie" : "Studien"} dahinter, nachzulesen unter «Modelle erklärt».</p>` : "")
      + PU.fuss(o.zurueck, `<button type="button" class="btn primary gross" data-mm-wahl="${esc(m.id)}"${o.gewaehlt && !o.mitWechsel ? " disabled" : ""}>${o.gewaehlt ? (o.mitWechsel ? "Datum übernehmen" : "Gewählt") : "Dieses Modell wählen"}</button>`);
  };

  /** Zeilen «Intensität je Sportart»: z = [{ sp, name, text }] (text = «bis Schwelle»); Antippen öffnet die Auswahl (data-mi = Sportart). */
  PU.intensitaetListe = (z, pfeil) => PU.zeilen((z || []).map((x) => ({ titel: x.name, rechts: x.text, attr: `data-mi="${esc(x.sp)}"` })), pfeil);

  /** Blatt der Intensität einer Sportart: drei Stufen zur Wahl (wählt sofort, schliesst). stufen = [{ id, text, hilfe }]; aktiv = id. */
  PU.intensitaetBlatt = function (name, stufen, aktiv, hinweis, zurueck) {
    return PU.titel(`Intensität ${name}`, "Höchste Stufe im Vorschlag")
      + `<ul class="ab-zeilen pu-zeilen">${(stufen || []).map((s) => `<li><button type="button" class="ab-z pu-z" data-mi-w="${esc(s.id)}" aria-pressed="${s.id === aktiv}">`
        + `<span class="pu-v" aria-hidden="true">${marke(s.id === aktiv)}</span><span class="ab-z-t"><b>${esc(s.text)}</b>${s.hilfe ? `<small>${esc(s.hilfe)}</small>` : ""}</span></button></li>`).join("")}</ul>`
      + (hinweis ? `<p class="pu-hinweis">${esc(hinweis)}</p>` : "") + PU.fuss(zurueck);
  };

  /* ---------------- Aufbau-Check ---------------- */

  /** Kennzahlzeilen: o = { naechster, laengster, woche (Text ohne Einheit oder null), fuer ("ab morgen") }; Antippen öffnet «So wurde gerechnet». */
  PU.aufbauKz = function (o) {
    const z = (x) => (x == null ? { gross: "–", einheit: "" } : { gross: x, einheit: "km" });
    return PU.kz([
      Object.assign({ name: "Nächster Lauf", sub: `höchstens, ${o.fuer || "ab morgen"}`, attr: 'data-abk="grenze"' }, z(o.naechster)),
      Object.assign({ name: "Längster Lauf", sub: "letzte 30 Tage", attr: 'data-abk="grenze"' }, z(o.laengster)),
      Object.assign({ name: "Laufen", sub: "diese Woche", attr: 'data-abk="grenze"' }, z(o.woche))]);
  };

  /** Kurve eines Verlaufs über die Wochen. reihe = [{ iso (Montag), v }] alt → neu; fmt(v) für die Skala, fmtMarke(v) für den letzten Wert (sonst fmt); aria. → SVG-Text. */
  PU.aufbauKurve = function (reihe, fmt, aria, fmtMarke) {
    const r = (reihe || []).filter((p) => p && /^\d{4}-\d{2}-\d{2}$/.test(p.iso || "") && isNum(p.v));
    if (r.length < 2) return `<p class="pu-leer">Noch zu wenig Wochen für eine Kurve.</p>`;
    const max = Math.max(0, ...r.map((p) => p.v)), sk = KV.ticks(0, max > 0 ? max : 1, 3), last = r[r.length - 1], f = fmt || ((v) => String(v));
    return KV.svg({ von: r[0].iso, bis: last.iso, skala: sk, fmt: f, linie: r, flaeche: true, punkte: r.map((p) => ({ iso: p.iso, v: p.v, art: "an" })),
      marke: { iso: last.iso, v: last.v, text: (fmtMarke || f)(last.v) }, achse: KV.achse(r[0].iso, last.iso, 4), aria });
  };

  /** Läufe, die ein Chip beurteilt: geplant (Enduco) mit «passt» / «über x km» / offen. l = [{ titel, sub, chip: { text, ton } }]. */
  PU.laeufeListe = (l) => PU.infoZeilen((l || []).map((x) => ({ titel: x.titel, sub: x.sub, chip: PU.chip(x.chip.text, x.chip.ton) })));

  if (node) module.exports = PU;
  if (typeof window !== "undefined") window.PU = PU;
})();
