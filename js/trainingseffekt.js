/* V9.45.0 trainingseffekt-1.0: Garmins Trainingseffekt je Aktivität anzeigen – aerob und anaerob (0–5) und der Hauptnutzen (Label).
   Nur Anzeige: die Werte kommen unverändert von Garmin (tools/notizen.py te_einlesen, je Garmin-ID in D.garmin_te) und werden nie gerechnet, nie mit etwas
   verglichen und von nichts anderem gelesen (Ampel, Tagescoach, Umplanen, Formkurve, Trainingslast bleiben davon unberührt).
   Fehlen die Werte, erscheint nichts. Ein unbekanntes Label steht roh da. Skala und Namen wie in Garmin Connect. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.TE = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const TE = { VERSION: "trainingseffekt-1.0" };
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /** Garmin-Label → Name und Gruppe (wie in Garmin Connect); art = zu welchem der beiden Werte der Hauptnutzen gehört. */
  TE.LABELS = {
    RECOVERY: { name: "Erholung", gruppe: "Leicht aerob", art: "aerob" },
    BASE: { name: "Basis", gruppe: "Leicht aerob", art: "aerob" },
    TEMPO: { name: "Tempo", gruppe: "Hoch aerob", art: "aerob" },
    LACTATE_THRESHOLD: { name: "Schwelle", gruppe: "Hoch aerob", art: "aerob" },
    VO2MAX: { name: "VO2max", gruppe: "Hoch aerob", art: "aerob" },
    ANAEROBIC_CAPACITY: { name: "Anaerober Bereich", gruppe: "Anaerob", art: "anaerob" },
    SPRINT: { name: "Sprint", gruppe: "Anaerob", art: "anaerob" }
  };
  /** Stufen der Skala 0–5 (Farbe = Variable --te-N, Wort wie Garmin). */
  TE.WORTE = ["Kein Nutzen", "Geringer Nutzen", "Erhaltend", "Verbessernd", "Stark verbessernd", "Überlastend"];
  TE.ERKLAERUNG = "Von Garmin berechnet. Zeigt, was die Einheit nach Garmins Modell gebracht hat – nicht, ob du sie wie geplant gemacht hast. "
    + "Skala 0 bis 5: unter 1 kein Nutzen, 1 bis 2 gering, 2 bis 3 erhaltend, 3 bis 4 verbessernd, 4 bis 5 stark verbessernd, 5 überlastend. "
    + "Aerob steht für die Ausdauer, anaerob für kurze, harte Belastungen. Garmin rechnet vor allem aus dem Puls: Ist das Limit die Beinmuskulatur (häufig auf dem Rad), fällt der Wert tiefer aus, als es sich anfühlt. "
    + "Die Werte ändern weder Ampel noch Plan.";

  const wert = (x) => (isNum(x) && x >= 0 && x <= 5 ? Math.round(x * 10) / 10 : null);
  /** Stufe 0–4 für die Farbe (unter 1, 1–2, 2–3, 3–4, ab 4); null ohne Wert. */
  TE.stufe = (x) => (isNum(x) ? Math.min(4, Math.floor(x)) : null);
  /** Wort zur Skala 0–5 (5,0 = überlastend); null ohne Wert. */
  TE.wort = (x) => (isNum(x) ? TE.WORTE[x >= 5 ? 5 : Math.floor(x)] : null);
  /** 3,4 – deutsches Komma, immer eine Stelle. */
  TE.zahl = (x) => (isNum(x) ? x.toFixed(1).replace(".", ",") : "–");

  /** Hauptnutzen aus dem Label: { name, gruppe, art, roh } – unbekannt: Label roh (name), ohne Gruppe; kein Label: null. */
  TE.hauptnutzen = function (label) {
    if (typeof label !== "string" || !label.trim()) return null;
    const k = label.trim().toUpperCase(), L = TE.LABELS[k];
    return L ? { name: L.name, gruppe: L.gruppe, art: L.art, roh: false } : { name: label.trim(), gruppe: null, art: null, roh: true };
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

  const zeile = (name, x) => {
    const st = TE.stufe(x);
    return `<div class="te-zeile"><span class="te-art">${name}</span>
      <span class="te-bahn" role="img" aria-label="${st === null ? name + ": kein Wert" : name + " " + TE.zahl(x) + " von 5, " + esc(TE.wort(x))}">${st === null ? "" : `<i style="width:${Math.round((x / 5) * 100)}%;background:var(--te-${st})"></i>`}</span>
      <b class="te-zahl">${TE.zahl(x)}</b><span class="te-wort">${st === null ? "" : esc(TE.wort(x))}</span></div>`;
  };
  /** Karte «Trainingseffekt» für die Einheit-Seite. Ohne Werte nichts. */
  TE.karte = function (a, D) {
    const t = TE.von(D || daten(), a);
    if (!t) return "";
    const h = TE.hauptnutzen(t.label), art = h && h.art ? h.art : null, st = art ? TE.stufe(t[art]) : null;
    const haupt = h ? `<p class="te-haupt"><i class="te-punkt" style="background:var(--te-${st === null ? 0 : st})"></i><b>${esc(h.name)}</b>${h.gruppe ? `<span>${esc(h.gruppe)}</span>` : ""}<small>Hauptnutzen</small></p>` : "";
    return `<section class="te-karte" aria-label="Trainingseffekt von Garmin">
      <div class="te-kopf"><h3 class="te-titel">Trainingseffekt</h3><span class="te-quelle">Garmin</span><button type="button" class="te-i" aria-expanded="false" aria-label="Erklärung zum Trainingseffekt">i</button></div>
      ${haupt}${zeile("Aerob", t.aerob)}${zeile("Anaerob", t.anaerob)}
      <p class="te-erkl" hidden>${esc(TE.ERKLAERUNG)}</p></section>`;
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
