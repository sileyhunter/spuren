/* V9.45.0 trainingseffekt-1.0: Garmins Trainingseffekt je Aktivität anzeigen – aerob und anaerob (0–5) und der Hauptnutzen (Label).
   Nur Anzeige: die Werte kommen unverändert von Garmin (tools/notizen.py te_einlesen, je Garmin-ID in D.garmin_te) und werden nie gerechnet, nie mit etwas
   verglichen und von nichts anderem gelesen (Ampel, Tagescoach, Umplanen, Formkurve, Trainingslast bleiben davon unberührt).
   Fehlen die Werte, erscheint nichts. Ein unbekanntes Label steht roh da. Skala und Namen wie in Garmin Connect.
   Texte: keine eigenen. Was als Text erscheint, steht wörtlich so in Garmin Connect (TE.TEXTE, Bildschirmfotos vom 4.12.2026); wo es zu einer
   Kombination aus Label und Wert keinen übernommenen Text gibt, erscheint keiner (auch kein ⓘ). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.TE = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const TE = { VERSION: "trainingseffekt-1.2" };
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /** Garmin-Label → Name und Gruppe (wie in Garmin Connect); art = zu welchem der beiden Werte der Hauptnutzen gehört;
      punkt = Farbe des Punkts wie in Garmin Connect (leicht aerob grün, hoch aerob orange, anaerob violett). */
  TE.LABELS = {
    RECOVERY: { name: "Erholung", gruppe: "Leicht aerob", art: "aerob", punkt: "--te-2" },
    BASE: { name: "Basis", gruppe: "Leicht aerob", art: "aerob", punkt: "--te-2" },
    TEMPO: { name: "Tempo", gruppe: "Hoch aerob", art: "aerob", punkt: "--te-3" },
    LACTATE_THRESHOLD: { name: "Schwelle", gruppe: "Hoch aerob", art: "aerob", punkt: "--te-3" },
    VO2MAX: { name: "VO2max", gruppe: "Hoch aerob", art: "aerob", punkt: "--te-3" },
    ANAEROBIC_CAPACITY: { name: "Anaerober Bereich", gruppe: "Anaerob", art: "anaerob", punkt: "--te-an" },
    SPRINT: { name: "Sprint", gruppe: "Anaerob", art: "anaerob", punkt: "--te-an" }
  };
  /** Texte aus Garmin Connect, wörtlich (Bildschirmfotos vom 4.12.2026) – nichts davon ist von uns.
      haupt: Beschreibung des Hauptnutzens (je Label). aerob/anaerob: Überschrift und Satz zum Wert, Schlüssel «LABEL|ganze Zahl des Werts»
      (so wie gesehen). Weitere Kombinationen kommen dazu, sobald Garmin-Seiten dazu vorliegen; bis dahin erscheint dort kein Text. */
  TE.TEXTE = {
    haupt: {
      BASE: "Diese Aktivität hatte die entsprechende Dauer und geringe Intensität, um deine Ausdauer zu verbessern. Hiermit wurde deine niedrige aerobe Trainingsbelastung gesteigert.",
      LACTATE_THRESHOLD: "Toll! Aktivitäten wie diese verbessern deine muskuläre Ausdauer und deine Ermüdungswiderstandsfähigkeit, sodass du eine harte Anstrengung längere Zeit beibehalten kannst. Hiermit wurde deine hohe aerobe Trainingsbelastung gesteigert.",
      RECOVERY: "Diese Aktivität hatte eine kurze Dauer oder eine geringe Intensität, sodass sich dein Körper erholen konnte. Hiermit wurde deine niedrige aerobe Trainingsbelastung gesteigert.",
      ANAEROBIC_CAPACITY: "Gute Intensität! Aktivitäten wie diese verbessern die Effizienz der Bewegung und die Laktattoleranz, sodass du Anstrengungen, die über deinen aeroben Grenzen liegen, besser beibehalten kannst. Hiermit wurde deine anaerobe Trainingsbelastung gesteigert."
    },
    aerob: {
      "BASE|3": { titel: "Auswirkung auf die aerobe Basis", satz: "Diese Aktivität hat deine aerobe Basis verbessert." },
      "LACTATE_THRESHOLD|3": { titel: "Auswirkung auf die Laktatschwelle", satz: "Diese Aktivität enthielt eine intensive aerobe Anstrengung bei oder an deiner Laktatschwelle. Dieses Training wird voraussichtlich deine Laktatschwelle verbessern." },
      "RECOVERY|2": { titel: "Geringer aerober Nutzen", satz: "Diese leichte aerobe Aktivität bot einen geringen Nutzen für die kardiorespiratorische Fitness." },
      "ANAEROBIC_CAPACITY|3": { titel: "Auswirkung auf die aerobe Fitness", satz: "Du hast deine kardiorespiratorische Fitness während dieser Aktivität verbessert. Ausgezeichnet!" }
    },
    anaerob: {
      "BASE|0": { titel: "Kein anaerober Nutzen", satz: "Diese Aktivität hatte keinen anaeroben Nutzen." },
      "RECOVERY|0": { titel: "Kein anaerober Nutzen", satz: "Diese Aktivität hatte keinen anaeroben Nutzen." },
      "LACTATE_THRESHOLD|1": { titel: "Geringer anaerober Nutzen", satz: "Diese Aktivität hatte einen geringfügigen anaeroben Nutzen." },
      "ANAEROBIC_CAPACITY|3": { titel: "Auswirkung auf anaeroben Bereich und Leistung", satz: "Während dieser Aktivität hast du mehrere Wiederholungen mit hoher Intensität durchgeführt und dadurch deinen anaeroben Bereich und dein Leistungsvermögen verbessert." }
    }
  };

  const wert = (x) => (isNum(x) && x >= 0 && x <= 5 ? Math.round(x * 10) / 10 : null);
  /** Stufe 0–4 für die Farbe, wie die Skala in Garmin Connect: unter 2 grau, 2–3 blau, 3–4 grün, 4–5 orange, 5 rot; null ohne Wert. */
  TE.stufe = (x) => (isNum(x) ? (x >= 5 ? 4 : x >= 4 ? 3 : x >= 3 ? 2 : x >= 2 ? 1 : 0) : null);
  /** 3,4 – deutsches Komma, immer eine Stelle. */
  TE.zahl = (x) => (isNum(x) ? x.toFixed(1).replace(".", ",") : "–");

  /** Garmin nennt dieselbe Kategorie je nach Gerät und Version anders: «AEROBIC_BASE» ist «BASE», «AEROBIC_TEMPO» ist «TEMPO» (V9.49.2, bei einem Lauf mit Rohnamen gesehen). */
  TE.ALIAS = Object.freeze({ AEROBIC_BASE: "BASE", AEROBIC_TEMPO: "TEMPO" });
  TE.schluessel = (label) => { const k = String(label).trim().toUpperCase(); return TE.ALIAS[k] || k; };
  /** Hauptnutzen aus dem Label: { name, gruppe, art, punkt, roh } – unbekannt: Label roh (name), ohne Gruppe; kein Label: null. */
  TE.hauptnutzen = function (label) {
    if (typeof label !== "string" || !label.trim()) return null;
    const k = TE.schluessel(label), L = TE.LABELS[k];
    const lesbar = label.trim().replace(/_/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase());   // unbekannte Namen wenigstens ohne Grossschrift und Unterstriche
    return L ? { name: L.name, gruppe: L.gruppe, art: L.art, punkt: L.punkt, roh: false } : { name: lesbar, gruppe: null, art: null, punkt: "--te-0", roh: true };
  };

  /** Übernommene Garmin-Texte zu einer Aktivität: { haupt, aerob: {titel, satz}, anaerob: {titel, satz} } (je null, wenn nichts übernommen) oder null, wenn gar nichts. */
  TE.texte = function (t) {
    if (!t || typeof t.label !== "string") return null;
    const k = TE.schluessel(t.label), T = TE.TEXTE;
    const e = (art) => (isNum(t[art]) ? T[art][k + "|" + Math.floor(t[art])] || null : null);
    const r = { haupt: T.haupt[k] || null, aerob: e("aerob"), anaerob: e("anaerob") };
    return r.haupt || r.aerob || r.anaerob ? r : null;
  };

  /** Was zu einer Aktivität gespeichert ist: { aerob, anaerob, label } oder null (nichts da, nichts gültig). D.garmin_te je Garmin-ID. */
  TE.von = function (D, a) {
    const T = D && D.garmin_te, x = a && a.gid && T ? T[a.gid] : null;
    if (!x || typeof x !== "object") return null;
    const aerob = wert(x.aerob), anaerob = wert(x.anaerob), label = typeof x.label === "string" && x.label.trim() ? x.label.trim() : null;
    return aerob === null && anaerob === null && !label ? null : { aerob, anaerob, label };
  };
  const daten = () => (typeof window !== "undefined" && window.V5UI && window.V5UI.C && window.V5UI.C.D) || null;

  /** Kleine Zahlen für Listen: «3,4 · 1,2» (aerob · anaerob), mit mitTE «TE 3,4 · 1,2» (mitten in einer Wertezeile). Ohne Werte nichts. D darf fehlen (dann die der Seite). */
  TE.klein = function (a, D, mitTE) {
    const t = TE.von(D || daten(), a);
    if (!t || (t.aerob === null && t.anaerob === null)) return "";
    return `<span class="te-klein" title="Trainingseffekt von Garmin: aerob · anaerob">${mitTE ? "TE " : ""}${TE.zahl(t.aerob)} · ${TE.zahl(t.anaerob)}</span>`;
  };

  /** trainingseffekt-1.1 (Silas 5.12.2026: «den Balken so darstellen wie bei Garmin, mit den gleichen Farben»): die Skala von Garmin Connect – fünf Abschnitte (0–1 grau, 1–2 grau,
      2–3 blau, 3–4 grün, 4–5 orange) und ein kurzes rotes Ende bei 5, darauf eine Marke in der Farbe ihres Abschnitts mit dem Wert darunter. Farben wie im Bildschirmfoto gemessen (v6.css, --tb-*).
      Nur Darstellung; die Werte bleiben die von Garmin. */
  TE.ABSCHNITTE = ["grau", "grau", "blau", "gruen", "orange", "rot"];
  /** Wo die Marke sitzt: Abschnitt 0–5 (5 = rotes Ende), Farbe des Abschnitts und die Lage darin in Prozent (3,8 → Abschnitt 3, 80 %); ohne Wert null. */
  TE.marke = function (x) {
    if (!isNum(x) || x < 0 || x > 5) return null;
    const seg = x >= 5 ? 5 : Math.min(4, Math.floor(x));
    return { seg, farbe: TE.ABSCHNITTE[seg], links: x >= 5 ? 50 : Math.round((x - seg) * 1000) / 10 };
  };
  const zeile = (name, x, titel) => {
    const m = TE.marke(x);
    const teile = TE.ABSCHNITTE.map((f, k) => `<i class="te-seg te-${f}">${m && m.seg === k ? `<em class="te-marke te-m-${m.farbe}" style="left:${m.links}%"><u></u><b class="te-zahl">${TE.zahl(x)}</b></em>` : ""}</i>`).join("");
    return `<div class="te-zeile"><span class="te-art">${name}</span>${titel ? `<span class="te-wort">${esc(titel)}</span>` : ""}
      <span class="te-skala" role="img" aria-label="${m ? name + " " + TE.zahl(x) + " von 5" : name + ": kein Wert"}">${teile}</span></div>`;
  };
  /** Karte «Trainingseffekt» für die Einheit-Seite. Ohne Werte nichts. */
  TE.karte = function (a, D) {
    const t = TE.von(D || daten(), a);
    if (!t) return "";
    const h = TE.hauptnutzen(t.label);
    const haupt = h ? `<p class="te-haupt"><i class="te-punkt" style="background:var(${h.punkt})"></i><b>${esc(h.name)}</b>${h.gruppe ? `<span>${esc(h.gruppe)}</span>` : ""}<small>Hauptnutzen</small></p>` : "";
    const x = TE.texte(t);
    const erkl = x ? `<div class="te-erkl" hidden>${x.haupt ? `<p>${esc(x.haupt)}</p>` : ""}${x.aerob ? `<p><b>Aerob</b> ${esc(x.aerob.satz)}</p>` : ""}${x.anaerob ? `<p><b>Anaerob</b> ${esc(x.anaerob.satz)}</p>` : ""}</div>` : "";
    return `<section class="te-karte" aria-label="Trainingseffekt von Garmin">
      <div class="te-kopf"><h3 class="te-titel">Trainingseffekt</h3><span class="te-quelle">Garmin</span>${x ? `<button type="button" class="te-i" aria-expanded="false" aria-label="Text von Garmin zum Trainingseffekt">i</button>` : ""}</div>
      ${haupt}${zeile("Aerob", t.aerob, x && x.aerob && x.aerob.titel)}${zeile("Anaerob", t.anaerob, x && x.anaerob && x.anaerob.titel)}
      ${erkl}</section>`;
  };

  if (typeof document !== "undefined") {
    document.addEventListener("click", (e) => {
      const b = e.target.closest && e.target.closest(".te-i");
      if (!b) return;
      const p = b.closest(".te-karte") && b.closest(".te-karte").querySelector(".te-erkl");
      if (!p) return;
      p.hidden = !p.hidden;
      b.setAttribute("aria-expanded", String(!p.hidden));
    });
  }
  return TE;
});
