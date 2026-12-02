/* Ironman Notebook V9.32.0 – Lauf-Übungen (lauf-uebungen-1.0, Rechenlogik ohne DOM, Etappe B4 «Bereinigung»):
   Übungsbibliothek für das Lauf-ABC (Gruppe A Beweglichkeit, Gruppe B Koordination) wie js/schwimmen.js beim Schwimmen: je Übung Zweck, Ablauf in vier Schritten,
   worauf achten, typische Fehler und Dosierung. Namen und Sätze stehen in V64.LAUF_ABC (js/v64.js, lauf-abc-1.0); die Texte hier sind eigene Beschreibungen
   (aus eigenem Wissen, nichts aus Apps oder Webseiten übernommen) und gelten als Richtwerte – wer eine Übung noch nicht kennt, schaut sie vor dem ersten Mal an.
   Dosierung = Sätze × Zeit oder Wiederholungen; die Pause zwischen den Sätzen ist locker gehen oder traben, sie steckt in der Dauer des Lauf-ABC. */
(function (root, factory) {
  const LU = factory();
  if (typeof module === "object" && module.exports) module.exports = LU;
  if (root) root.LU = LU;
})(typeof window !== "undefined" ? window : null, function () {
  "use strict";
  const LU = { VERSIONS: { uebungen: "lauf-uebungen-1.0" } };
  /** Wofür die beiden Gruppen gut sind (steht oben im aufklappbaren Abschnitt). */
  LU.GRUPPE = {
    A: "Beweglichkeit: löst Hüfte, Rücken und Fussgelenke, bevor das Tempo kommt – vor Tempo- und Schwellenläufen.",
    B: "Koordination: schnelle, dynamische Übungen für Rhythmus, Fussaufsatz und Armarbeit – vor den schnellen Intervallen (VO2max).",
  };
  /** Gemeinsame Hinweise für alle Übungen. */
  LU.ALLGEMEIN = "Nach dem Einlaufen auf ebenem, festem Grund, 15–20 m Platz. Zwischen den Übungen locker gehen oder traben. Nie bis zum Schmerz dehnen – ein Ziehen ist in Ordnung, Stechen nicht.";

  /** id: Schlüssel · name wie in V64.LAUF_ABC · zweck · ablauf (vier Schritte) · achten · fehler · dos: übliche Dosierung. */
  LU.UEBUNGEN = [
    { id: "wachschuetteln", name: "Wachschütteln", syn: ["wachschuetteln", "wach schuetteln", "ausschuetteln"],
      zweck: "Der Körper wird wach: Muskeln und Gelenke lockern sich, der Puls steigt leicht und die Anspannung vom Weg zum Training fällt ab.",
      ablauf: ["Hüftbreit stehen, die Knie leicht gebeugt.", "Auf der Stelle weich federn, die Fersen lösen sich kaum vom Boden.", "Arme, Schultern und Hände locker mitschwingen lassen.", "Zum Schluss die Beine abwechselnd ausschütteln, ruhig weiteratmen."],
      achten: ["Kiefer, Nacken und Hände bleiben locker", "Kleine, weiche Bewegungen statt grosser Sprünge", "Gleichmässig atmen, nicht die Luft anhalten"],
      fehler: ["Schultern hochgezogen", "Zu hektisch und zu hoch gefedert", "Steife Knie"],
      dos: "2 × 15 s, dazwischen kurz gehen" },
    { id: "unterer_ruecken", name: "Unterer Rücken", syn: ["unterer ruecken", "ruecken"],
      zweck: "Löst den unteren Rücken und die Rückseite der Beine. Ein beweglicher Rücken lässt das Becken beim Laufen locker mitschwingen.",
      ablauf: ["Hüftbreit stehen, die Knie leicht gebeugt.", "Den Oberkörper Wirbel für Wirbel nach vorne abrollen, Kopf und Arme hängen lassen.", "20 Sekunden so hängen, ruhig und tief atmen.", "Mit weichen Knien Wirbel für Wirbel wieder aufrichten, der Kopf kommt zuletzt."],
      achten: ["Das Gewicht liegt auf dem ganzen Fuss", "Der Oberkörper hängt schwer, nichts wird gezogen", "Mit jeder Ausatmung ein Stück weiter lösen"],
      fehler: ["Knie durchgedrückt oder Wippen", "Hastig hochreissen", "Tiefer gehen, als es sich angenehm anfühlt"],
      dos: "2 × 20 s halten" },
    { id: "fussgelenke", name: "Fussgelenksarbeit", syn: ["fussgelenksarbeit", "fussgelenke", "fussgelenk", "fussgelenkslauf"],
      zweck: "Weckt Fuss, Wade und Achillessehne für kurze, federnde Bodenkontakte – die Grundlage für einen sparsamen Schritt.",
      ablauf: ["Aufrecht stehen, Blick nach vorne.", "Kleine schnelle Schritte vorwärts, nur über den Vorfuss, die Ferse berührt den Boden kaum.", "Die Knie bleiben fast gestreckt, die Bewegung kommt aus dem Fussgelenk.", "Den Fuss nach jedem Kontakt sofort wieder hochziehen, als wäre der Boden heiss."],
      achten: ["Leise landen, der Fuss federt", "Das Becken bleibt oben, der Körper gross", "Sehr kurze Schritte, schnelle Frequenz"],
      fehler: ["Auf der Ferse landen", "Zu grosse Schritte", "Knie stark beugen"],
      dos: "2 × 15 s, dazwischen kurz gehen" },
    { id: "huehnerscheuchen", name: "Hühnerscheuchen", syn: ["huehnerscheuchen", "huehner scheuchen"],
      zweck: "Löst Schultergürtel und oberen Rücken. Locker pendelnde Arme sparen beim Laufen Kraft im Nacken und im Oberkörper.",
      ablauf: ["Hüftbreit stehen, die Knie leicht gebeugt, der Oberkörper leicht vornübergeneigt.", "Beide Arme locker seitlich schwingen lassen, als würdest du Hühner scheuchen.", "Die Schulterblätter bewegen sich mit, die Hände bleiben entspannt.", "Zehn Wiederholungen, dann aufrichten und kurz ausschütteln."],
      achten: ["Die Arme pendeln, sie werden nicht geworfen", "Der Nacken bleibt lang und frei", "Gleichmässig weiteratmen"],
      fehler: ["Schultern hochgezogen", "Zu hastig und zu kräftig", "Ganz gestreckter Rücken ohne Vorneigung"],
      dos: "2 × 10 Wiederholungen" },
    { id: "huefte_rotation", name: "Hüftgelenksrotation", syn: ["hueftgelenksrotation", "hueftrotation", "huefte kreisen", "hueftkreisen"],
      zweck: "Macht die Hüfte in alle Richtungen beweglich. Das braucht es für Schrittlänge und für ein stabiles Standbein.",
      ablauf: ["Auf einem Bein stehen, bei Bedarf mit einer Hand an einem Zaun oder Baum abstützen.", "Das andere Knie bis etwa Hüfthöhe anheben.", "Das Knie im Hüftgelenk langsam nach aussen öffnen und den Fuss dabei locker mitnehmen.", "Das Bein in einem grossen Bogen zurückführen; nach den Wiederholungen die Seite wechseln."],
      achten: ["Der Oberkörper bleibt aufrecht und ruhig", "Die Bewegung kommt aus der Hüfte, nicht aus dem Rücken", "Standbein leicht gebeugt, Blick nach vorne"],
      fehler: ["Der Oberkörper kippt zur Seite", "Mit Schwung statt kontrolliert", "Das Standbein durchgedrückt"],
      dos: "2 × 10 Wiederholungen, beide Seiten gleich oft" },
    { id: "wechselschritte", name: "Wechselschritte zur Seite", syn: ["wechselschritte zur seite", "wechselschritte", "kreuzschritte", "kreuzschritt"],
      zweck: "Schult die Koordination und die Drehung zwischen Hüfte und Schultern. Das Hüftgelenk arbeitet auch seitlich und nach innen.",
      ablauf: ["Seitlich zur Laufrichtung stehen, die Knie leicht gebeugt.", "Seitwärts laufen: das hintere Bein kreuzt abwechselnd vor und hinter das vordere.", "Hüfte und Schultern drehen sich gegeneinander, der Blick bleibt in Bewegungsrichtung.", "Nach 15 Sekunden die Seite wechseln."],
      achten: ["Aufrecht bleiben, der Oberkörper ruhig", "Kurze, schnelle Schritte, leise Landung", "Die Arme pendeln locker auf Hüfthöhe"],
      fehler: ["Die Füsse schlagen aneinander", "Zu grosse Schritte", "Der Oberkörper kippt zur Seite"],
      dos: "2 × 30 s (15 s je Seite)" },
    { id: "seitgalopp", name: "Seitgalopp", syn: ["seitgalopp", "side gallop", "seitgaloppieren"],
      zweck: "Trainiert die seitliche Beinmuskulatur, das Gleichgewicht und den Rhythmus – und die Armarbeit zum Beinrhythmus.",
      ablauf: ["Seitlich zur Bewegungsrichtung stehen, die Knie leicht gebeugt.", "Das Führungsbein zur Seite setzen, das andere Bein springt heran, die Füsse treffen sich kurz.", "Die Arme schwingen locker über dem Kopf mit.", "Nach 15 Sekunden die Seite wechseln."],
      achten: ["Weich und leise federn", "Der Blick geht in die Bewegungsrichtung", "Gleichmässiger Rhythmus, nicht hetzen"],
      fehler: ["Die Füsse kreuzen sich", "Schwer landen", "Die Arme bleiben hängen"],
      dos: "2 × 30 s (15 s je Seite)" },
    { id: "hohe_knie", name: "Hohe Knie", syn: ["hohe knie", "kniehebelauf", "kniehebe"],
      zweck: "Stärkt die Hüftbeuger, schult schnelle Beinarbeit und eine aufrechte Haltung. Der Fuss lernt, rasch unter dem Körper zu landen.",
      ablauf: ["Aufrecht stehen, Blick nach vorne, die Arme im Ellbogenwinkel von etwa 90 Grad.", "Die Knie abwechselnd bis etwa Hüfthöhe anheben.", "Der Fuss landet über den Vorfuss direkt unter dem Körper, der Kontakt ist kurz.", "Die Arme schwingen im Gegentakt, der Körper kommt kaum vorwärts."],
      achten: ["Das Becken bleibt aufgerichtet", "Hohe Frequenz statt grosser Schritte", "Aktiv und federnd, nicht stampfen"],
      fehler: ["Der Oberkörper lehnt zurück", "Auf den Fersen landen", "Zu viel Vorwärtstempo statt Höhe"],
      dos: "2 × 20 s" },
    { id: "a_skip", name: "A-Skip", syn: ["a skip", "askip", "a-skip", "skipping"],
      zweck: "Die Laufbewegung in Zeitlupe: Knie hoch, Fuss unter den Körper, aktiv aufsetzen. Verbessert das Timing von Armen und Beinen.",
      ablauf: ["Ein Knie nach oben ziehen und mit dem Standbein einen kleinen Hüpfer machen.", "Den Fuss des angehobenen Beins locker hochziehen, die Zehen zeigen zum Schienbein.", "Den Fuss aktiv direkt unter dem Körper nach unten setzen, dann wechselt das Bein.", "Die Arme schwingen im Gegentakt; so hüpfend vorwärts kommen."],
      achten: ["Der Rhythmus ist ein «Schritt-Hüpfer», gleichmässig und locker", "Aufrechte Haltung, ruhiger Blick", "Der Fuss landet unter der Hüfte, nicht davor"],
      fehler: ["Der Fuss landet weit vor dem Körper", "Zu hohe oder schwere Hüpfer", "Die Arme hängen ohne Takt"],
      dos: "2 × 20 s" },
    { id: "glut_kicks", name: "Glut Kicks", syn: ["glut kicks", "anfersen", "po kicks", "butt kicks"],
      zweck: "Aktiviert die Oberschenkelrückseite und übt das schnelle Zurückholen des Fusses nach dem Abstoss – die Schwungphase beim Laufen.",
      ablauf: ["Aufrecht stehen, der Oberkörper bleibt ruhig.", "Abwechselnd die Ferse locker Richtung Gesäss ziehen, die Oberschenkel bleiben fast senkrecht.", "Der Bodenkontakt über den Vorfuss ist kurz und leicht.", "Langsam vorwärts hüpfen, die Arme schwingen locker im Gegentakt."],
      achten: ["Die Knie zeigen zum Boden", "Das Becken bleibt aufgerichtet", "Schnelle, leichte Bewegung"],
      fehler: ["Hohlkreuz", "Die Knie schwingen nach vorne", "Die Ferse erreicht das Gesäss gar nicht"],
      dos: "2 × 20 s" },
  ];
  const BY = new Map(LU.UEBUNGEN.map((u) => [u.id, u]));
  LU.uebung = (id) => BY.get(id) || null;
  /** Name normalisieren wie SW.norm: Kleinbuchstaben, ß → ss, Umlaute → ae/oe/ue, alles ausser Buchstaben und Ziffern → Leerzeichen. */
  LU.norm = (t) => String(t || "").toLowerCase().replace(/ß/g, "ss").replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/[^a-z0-9]+/g, " ").trim();
  /** Übung zu einem Namen (V64.LAUF_ABC, Garmin-Schritt, Bibliothek): exakter Name oder Synonym; sonst null. */
  LU.finde = function (name) {
    const n = LU.norm(name); if (!n) return null;
    for (const u of LU.UEBUNGEN) if (LU.norm(u.name) === n || u.syn.some((x) => LU.norm(x) === n)) return u;
    return null;
  };
  return LU;
});
