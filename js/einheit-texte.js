/* Ironman Notebook einheit-texte-1.0 (Auftrag Chat 4, 13.12.2026): Texte für das Briefing einer Einheit – rein, ohne DOM, in eigenen Worten.
   - ETX.schrittText(s, sport, zonenText): Erklärung zum Antippen eines Schritts im Trainingsablauf (Einlaufen, Auslaufen, Erholung, Zone, Test, Bahn).
   - ETX.ueber(key): Text «Über …» zum Fokus (Zonenfarbe) im Blatt «Fokus Intensität»; ETX.anpassungen(key): erwartete Anpassungen mit Punkteskala 1–4.
   Die Punkte sind eine eigene Einordnung nach gängiger Trainingslehre (Gewichtung des Reizes), keine Messwerte und keine Zahlen aus Studien.
   Schlüssel der Zonen wie V6.ZONEN: z1, z2, fatmax, z3, sweet, z4, vo2 (z5), anaerob, neuro, sprint. */
(function (root, factory) {
  const E = factory();
  if (typeof module === "object" && module.exports) module.exports = E;
  if (root) root.ETX = E;
})(typeof window !== "undefined" ? window : (typeof self !== "undefined" ? self : null), function () {
  "use strict";
  const E = { VERSION: "einheit-texte-1.0" };

  /* ---------- Schritte ---------- */
  const WORT = {
    rad: { gehen: "treten", einheit: "Fahrt", locker: "Locker treten" },
    lauf: { gehen: "laufen", einheit: "Lauf", locker: "Locker laufen" },
    schwimm: { gehen: "schwimmen", einheit: "Einheit", locker: "Locker schwimmen" },
  };
  const wort = (sport) => WORT[sport] || WORT.rad;
  /** Art eines Schritts: ein, aus, erholung, bahn, test, technik oder zone (Belastung nach Zone). */
  E.artVon = function (s) {
    if (!s) return "zone";
    if (s.ramp === "ein") return "ein";
    if (s.ramp === "aus") return "aus";
    if (s.art === "ein") return "ein";
    if (s.art === "aus") return "aus";
    if (s.art === "bahn") return "bahn";
    if (s.art === "pause" || s.key === "pause") return "pause";
    if (s.art === "erholung") return "erholung";
    if (s.art === "test" || s.key === "test") return "test";
    if (s.art === "technik") return "technik";
    return "zone";
  };
  E.ART_TEXT = function (art, sport) {
    const w = wort(sport);
    switch (art) {
      case "ein": return `Beginne ruhig und werde Schritt für Schritt etwas schneller: Puls und Atmung steigen langsam, die Muskeln werden warm. ${w.locker} heisst hier wirklich locker – je härter der Hauptteil, desto wichtiger ist dieser Teil.`;
      case "aus": return `Nimm das Tempo zurück und bleib noch einige Minuten in Bewegung, bis sich Puls und Atmung beruhigt haben. Hier gibt es nichts mehr zu leisten; der Körper stellt sich auf die Erholung ein.`;
      case "erholung": return `Zwischen zwei harten Abschnitten: ${w.locker.toLowerCase()} und ruhig atmen. Wer hier zu viel tut, startet den nächsten Abschnitt müde und kann ihn nicht mehr gleich gut ausführen.`;
      case "pause": return "Pause oder ganz lockere Bewegung. Die Zeit dient dazu, dass der nächste Abschnitt wieder gleich gut gelingt.";
      case "bahn": return "Die Bahn zu Ende schwimmen, aber ganz locker. So kommst du ohne Anstrengung an den Beckenrand und die nächste Übung beginnt sauber.";
      case "test": return "Ein Test nach Protokoll: Stufen und Pausen genau so einhalten, wie sie vorgegeben sind, damit die Messwerte vergleichbar bleiben.";
      case "technik": return "Technik vor Tempo: langsam, sauber und mit Pausen am Beckenrand. Lieber etwas weniger Strecke als unsauber schwimmen.";
      default: return "";
    }
  };
  /** Erklärung eines Schritts: bei Einlaufen/Auslaufen/Erholung/Test/Technik der Text der Art, bei Belastung der Text der Zone (zonenText, aus dem Briefing). */
  E.schrittText = function (s, sport, zonenText) {
    const art = E.artVon(s);
    if (art !== "zone") return E.ART_TEXT(art, sport);
    return String(zonenText || "").trim();
  };

  /* ---------- Fokus Intensität: «Über …» ---------- */
  const UEBER = {
    z1: ["Sehr lockeres Tempo weit unter der ersten Schwelle. Das Training ist hier fast unmerklich: Du bleibst in Bewegung, die Muskeln werden durchblutet, aber es entsteht kaum neue Ermüdung.",
      "Z1 dient der Erholung zwischen harten Tagen, dem Einlaufen und Auslaufen und den Pausen zwischen Intervallen. Wer hier schneller wird, nimmt der Erholung ihren Zweck."],
    z2: ["Das typische Tempo für die Grundlage: Du kannst dich in ganzen Sätzen unterhalten, die Atmung bleibt ruhig, die Beine sind kaum belastet. Die Intensität liegt unter der ersten Schwelle (LT1).",
      "Der grösste Teil des Trainings gehört hierher. Lange Einheiten in Z2 bauen die aerobe Basis auf, ohne den Körper stark zu ermüden – sie lassen sich darum oft wiederholen."],
    fatmax: ["Der obere Teil der Grundlage, knapp unter LT1. Das Tempo ist gleichmässig und noch gut erholbar, der Anteil der Fettverbrennung an der Energie ist hoch.",
      "FatMax-Einheiten sind lang und ruhig. Wer die Zone verlässt und zu hart wird, verliert den Zweck; lieber einen Hauch langsamer bleiben als darüber gehen."],
    z3: ["Zwischen LT1 und LT2: zügig und gleichmässig, die Atmung ist tiefer und Sprechen geht nur noch in kurzen Sätzen. Dieses Tempo liegt nahe an dem, was bei längeren Rennen gehalten wird.",
      "Tempo-Blöcke trainieren, über längere Zeit zügig zu bleiben. Sie ermüden mehr als die Grundlage; darum gehören sie in kleinen Mengen und mit genügend Erholung in den Plan."],
    sweet: ["Der obere Teil von Z3, knapp unter der Schwelle (LT2). Anstrengend, aber über viele Minuten haltbar – viel Schwellenreiz bei überschaubarer Ermüdung.",
      "Wichtig ist, nicht über LT2 zu gehen: Sonst steigt das Laktat weiter und die Erholung dauert länger. Die Blöcke sollen am Ende gleich stark sein wie am Anfang."],
    z4: ["Um die Schwelle (LT2), im Schwimmen das CSS-Tempo: die höchste Intensität, die sich noch über längere Zeit halten lässt. Das Atmen ist deutlich zu spüren, Sprechen geht kaum.",
      "Training in diesem Bereich hebt die Leistung an der Schwelle. Die Abschnitte sind kürzer als in Z3 und haben Pausen, damit jede Wiederholung gleich bleibt."],
    vo2: ["Über der Schwelle, nahe an der maximalen Sauerstoffaufnahme. Die Beine leisten viel, die Atmung ist stark, Gespräche sind nicht mehr möglich.",
      "Intervalle von ein paar Minuten mit Pausen setzen den stärksten Reiz auf Herz, Kreislauf und Sauerstoffaufnahme. Alle Wiederholungen sollen gleich stark sein – die letzte nicht langsamer als die erste."],
    anaerob: ["Deutlich härter als das VO2max-Tempo: sehr kurze, sehr harte Abschnitte mit langen Pausen. Die Energie kommt grossteils ohne Sauerstoff.",
      "Dieser Reiz trainiert, kurze Spitzen zu fahren oder zu laufen und das dabei entstehende Laktat zu verkraften. Er ist sehr ermüdend und braucht Erholung."],
    neuro: ["Kurze Antritte mit voller Kraft und langen Pausen. Es geht nicht darum, müde zu werden, sondern schnell zu bewegen.",
      "Das Nervensystem lernt, mehr Muskelfasern gleichzeitig und schneller anzusteuern. Die Pausen sind lang genug, dass jeder Antritt wieder voll gelingt."],
    sprint: ["Maximale Sprints von wenigen Sekunden, danach ganz locker bis zur vollen Erholung.",
      "Sprints verbessern die Spitzenleistung und die Technik bei hohem Tempo. Sie bleiben kurz; sobald die Qualität nachlässt, ist Schluss."],
  };
  E.ueber = (key) => (UEBER[key === "z5" ? "vo2" : key] || []).slice();

  /* ---------- Erwartete Anpassungen (Gewichtung 1–4 Punkte, eigene Einordnung) ---------- */
  const ANP = {
    z1: [["Erholung zwischen harten Tagen", 4], ["Durchblutung der Beine", 3], ["Bewegungsgefühl und Technik", 2], ["Aufbau der Ausdauer", 1]],
    z2: [["Aerobe Ausdauer", 4], ["Dichte und Aktivität der Mitochondrien", 3], ["Fettstoffwechsel", 3], ["Kapillarisierung der Muskulatur", 3], ["Ermüdungsresistenz", 2]],
    fatmax: [["Fettstoffwechsel", 4], ["Aerobe Ausdauer", 3], ["Dichte und Aktivität der Mitochondrien", 3], ["Ermüdungsresistenz", 3]],
    z3: [["Ausdauer bei zügigem Tempo", 3], ["Laktatverwertung", 3], ["Gefühl für Renntempo", 3], ["Verbrauch und Speicher von Glykogen", 2]],
    sweet: [["Leistung knapp unter der Schwelle", 4], ["Laktatverwertung", 3], ["Dichte und Aktivität der Mitochondrien", 2], ["Verbrauch und Speicher von Glykogen", 2]],
    z4: [["Laktatschwelle", 4], ["Laktatabbau", 3], ["Tempostabilität", 3], ["Aerobe Ausdauer", 2]],
    vo2: [["Maximale Sauerstoffaufnahme", 4], ["Herz-Kreislauf-System (Schlagvolumen)", 3], ["Laktatschwelle", 2], ["Dichte und Aktivität der Mitochondrien", 2], ["Kapillarisierung der Muskulatur", 2]],
    anaerob: [["Anaerobe Kapazität", 4], ["Verkraften von Laktat", 3], ["Ausdauer bei kurzen Spitzen", 2], ["Maximale Sauerstoffaufnahme", 1]],
    neuro: [["Antrittsschnelligkeit", 4], ["Ansteuerung schneller Muskelfasern", 3], ["Koordination bei hohem Tempo", 3], ["Maximalkraft", 2]],
    sprint: [["Spitzenleistung", 4], ["Ansteuerung schneller Muskelfasern", 3], ["Technik bei Höchsttempo", 2], ["Schnelle Energiebereitstellung", 2]],
  };
  E.anpassungen = (key) => (ANP[key === "z5" ? "vo2" : key] || []).map(([text, n]) => ({ text, n }));
  E.ANP_HINWEIS = "Eigene Einordnung nach gängiger Trainingslehre: je mehr Punkte, desto stärker der Reiz. Keine Messwerte.";
  /** «●●●○» – n von 4 Punkten. */
  E.punkte = (n) => { const k = Math.max(0, Math.min(4, Math.round(+n || 0))); return "●".repeat(k) + "○".repeat(4 - k); };
  E.ZONEN_MIT_TEXT = Object.keys(UEBER);
  return E;
});
