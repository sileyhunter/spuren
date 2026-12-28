/* V9.99.85 hilfe-1.0 (Silas am 14.12.2026: «gibt es die Möglichkeit auch Hilfe zu erhalten? Suchfunktion mit Erklärungen – zum Beispiel: Wie rechnest du Trainingsscore?»).
   Profil → Hilfe: ein Suchfeld, das Fragen in eigenen Worten versteht und die Erklärung der Seite zeigt – kurz, mit Sprung ins Wissen (js/wissen.js) oder an die Stelle der Seite.
   Der Inhalt kommt aus dem vorhandenen Wissen: jedes Kapitel und jeder Begriff aus «Begriffe kurz erklärt» ist ein Eintrag; dazu kommen EINTRAEGE mit einer kurzen Antwort auf die
   häufigen Fragen und mit Stichwörtern (Trainingsscore → Trainingslast). Jede Zahl in einer Antwort steht auch im Kapitel; tests/test_hilfe.cjs liest `beleg` im Kapitel nach.
   Die Suche (HILFE.suche) ist rein (ohne DOM, auch in Node): Umlaute und ss/ß egal, Fragewörter («wie», «rechnest», «du») zählen nicht, Wortanfänge und Tippfehler (ein Buchstabe)
   werden gefunden. Das Blatt (HILFE.blatt) zeichnet nur und öffnet die Ziele; Texte bleiben Klartext (kein HTML). */
(function (root, factory) {
  const H = factory(root);
  if (typeof module === "object" && module.exports) module.exports = H;
  if (root) root.HILFE = H;
})(typeof window !== "undefined" ? window : null, function (root) {
  "use strict";
  const HILFE = { VERSION: "hilfe-1.0" };

  /* Schreibweise vereinheitlichen: klein, Umlaute als ae/oe/ue, ß als ss, Akzente weg – beim Suchtext und bei den Einträgen gleich. */
  const norm = (s) => String(s == null ? "" : s).toLowerCase().replace(/ß/g, "ss").replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue")
    .normalize("NFD").replace(/[̀-ͯ]/g, "");
  const tokens = (s) => norm(s).split(/[^a-z0-9]+/).filter(Boolean);
  HILFE.norm = norm; HILFE.tokens = tokens;

  /* Wörter, die eine Frage rahmen, aber nichts suchen («Wie rechnest du …?», «Wo finde ich …?») */
  const STOP = new Set(("wie was wo wann warum wieso weshalb welche welcher welches wer ist sind wird werden wurde hat haben hast bin bist kann kannst koennen muss musst soll sollte gibt es du ich mir mich dich dir man " +
    "die der das den dem des ein eine einen einem einer mein meine meinen meinem meiner im in am an auf zu zum zur von vom mit fuer und oder bei nach aus so auch noch nur mal bitte eigentlich genau denn doch nicht kein keine " +
    "rechne rechnest rechnet rechnen berechne berechnest berechnet berechnen gerechnet berechnung rechnung erklaer erklaere erklaerst erklaert erklaerung erklaeren heisst heissen bedeutet bedeuten bedeutung " +
    "finde finden zeig zeige zeigt zeigen machen mache macht uns wir pro etwa ca viel viele").split(" "));

  /** Abstand höchstens 1: ein Buchstabe falsch, fehlt, zu viel oder zwei Nachbarn vertauscht. */
  function nah(a, b) {
    if (a === b) return true;
    const la = a.length, lb = b.length;
    if (Math.abs(la - lb) > 1) return false;
    let i = 0; while (i < la && i < lb && a[i] === b[i]) i++;
    if (la === lb) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
    return la < lb ? a.slice(i) === b.slice(i + 1) : a.slice(i + 1) === b.slice(i);
  }

  const kapStich = {
    ueberblick: "plan trainingsplan wochenplan phasen zielwerte enduco entsteht",
    begriffe: "abkuerzung abkuerzungen begriffe glossar lexikon",
    laktat: "laktat milchsaeure abfallprodukt brennstoff",
    "laktat-messen": "laktat messen messung blutstropfen messgeraet protokoll stufentest fehler",
    tid: "tid intensitaetsverteilung verteilung polarisiert pyramidal polarisierung locker mittel hart seiler",
    modelle: "modell modelle trainingsmodell auswahl schluesseleinheiten",
    norwegisch: "norwegisch norwegische methode schwellentraining",
    periodisierung: "periodisierung phase phasen erholungswoche erholungswochen block bloecke grundlage saison",
    aufbau: "umfang sportarten verteilen steigerung verletzung laufumfang",
    planeinstellungen: "planeinstellungen steigerung steigerungsrate indoor spitzenwoche basis",
    kraft: "kraft krafttraining kraftraum gym",
    draussen: "draussen skitour wandern langlauf traillauf ski",
    taper: "taper tapering rennvorbereitung",
    langdistanz: "langdistanz ironman ermuedungsresistenz wechsel koppeln",
    intervalle: "intervall intervalle vo2max",
    verpflegung: "verpflegung kohlenhydrate essen trinken gel gels ernaehrung gramm glukose fruktose",
    coach: "coach taeglich vorschlag vorschlaege anpassen",
    reaktionen: "reaktionen reaktion individuell persoenlich",
    vergleich: "vergleich enduco vorschlag",
    vergleichbar: "vergleichbar laeufe pace puls effektive bewegung",
  };
  /* Kapitel, zu denen es oben schon eine eigene Frage mit Antwort gibt: kein zweiter Eintrag «Kapitel» */
  const KAP_OHNE = new Set(["last", "erholung", "schwimmen", "zonen", "schwellen"]);
  /* Begriffe, die schon ein Kapitel oder eine eigene Frage erklärt */
  const BEGRIFF_AUS = new Set(["tid", "taper", "trainingslast", "fitness", "css", "hrv", "rpe"]);

  /** Ziele: { art: "wissen", id } öffnet ein Kapitel im Wissen; { art: "profil", id, text } öffnet eine Zeile oder den Chip im Profil; { art: "tab", id, text } wechselt die Ansicht. */
  const W = (id) => ({ art: "wissen", id });
  const P = (id, text) => ({ art: "profil", id, text });

  /** Eigene Fragen mit kurzer Antwort. beleg = Wortlaut, der im Kapitel (bei Ziel «wissen») bzw. in belegDatei steht; der Test prüft ihn. chip = kurzer Vorschlag unter dem Suchfeld. */
  HILFE.EINTRAEGE = [
    { id: "tl", chip: "Trainingslast", frage: "Wie rechnest du die Trainingslast (Trainingsscore, TL)?",
      antwort: "Dauer in Stunden × Intensität im Quadrat × 100. Eine Stunde genau an der Schwelle ergibt 100. Die Intensität misst die Seite an deiner LT2 aus dem Laktattest – bei Fahrten draussen und Einheiten ohne Leistungsmesser am Puls. Garmin rechnet dagegen mit der eingestellten FTP.",
      stich: "trainingsscore score tss tl tl2 trainingslast last load einheitenlast belastungsscore punkte", ziele: [W("last")], kapitel: "last", deckt: ["trainingslast"],
      beleg: ["Dauer in Stunden × (Intensität)² × 100", "eine Stunde genau an der Schwelle ergibt 100", "Garmin rechnet mit der eingestellten FTP"] },
    { id: "form", chip: "Fitness und Form", frage: "Was sind Fitness, Ermüdung und Form?",
      antwort: "Fitness ist das gleitende Mittel deiner täglichen Last über 42 Tage, Ermüdung über 7 Tage, Form = Fitness minus Ermüdung desselben Tages. Die Zeitkonstanten sind übliche Werte, nicht an dich angepasst. Auf «Heute» steht die Form zu Tagesbeginn: Einheiten des Tages zählen ab dem nächsten Morgen.",
      stich: "fitness ermuedung form ctl atl tsb pmc formkurve impuls", ziele: [W("last")], kapitel: "last", deckt: ["fitness"],
      beleg: ["Fitness als gleitendes Mittel über 42 Tage, Ermüdung über 7 Tage", "Form = Fitness minus Ermüdung desselben Tages", "Die Zeitkonstanten sind übliche Werte, nicht an dich angepasst"] },
    { id: "trainingsstatus", frage: "Was bedeutet der Trainingsstatus (Ermüdung ÷ Fitness)?",
      antwort: "Über 1 lag die letzte Zeit mehr Last als im langen Mittel. Die Stufen: unter 0,8 wenig Last, bis 1,3 üblich, bis 1,5 hoch, darüber sehr hoch. Das ist eine eigene Festlegung zur Orientierung; der Status ersetzt weder die Ampel noch die Form.",
      stich: "trainingsstatus status verhaeltnis acwr belastungsverhaeltnis", ziele: [W("last")], kapitel: "last",
      beleg: ["über 1 lag die letzte Zeit mehr Last als im langen Mittel", "unter 0,8 wenig Last, bis 1,3 üblich, bis 1,5 hoch, darüber sehr hoch", "Der Status ersetzt weder die Ampel noch die Form"] },
    { id: "tl-plan", frage: "Was heisst «TL ≈» bei geplanten Einheiten?",
      antwort: "Für Einheiten in «Mein Plan» schätzt die Seite die Last vor dem Training aus den Zielen, mit denselben Bezugsgrössen wie danach. Nach dem Training steht die gemessene Last daneben: ab 1,3-mal so viel und mindestens 15 mehr heisst es «mehr als geplant», ab 0,7-mal und mindestens 15 weniger «weniger als geplant».",
      stich: "tl geplant geplante schaetzung abweichung mehr weniger plan", ziele: [W("last")], kapitel: "last",
      beleg: ["Für Einheiten in «Mein Plan» schätzt die Seite die Last vor dem Training aus den Zielen", "Ab 1,3-mal so viel und mindestens 15 mehr heisst es «mehr als geplant»", "ab 0,7-mal und mindestens 15 weniger «weniger als geplant»"] },
    { id: "srpe", frage: "Was ist die empfundene Anstrengung (RPE, sRPE)?",
      antwort: "Anstrengung von 0 bis 10 mal Minuten ergibt die Einheitenlast sRPE – einfach und auch ohne Messgerät brauchbar, etwa beim Schwimmen oder im Kraftraum.",
      stich: "srpe rpe anstrengung borg cr10 einheitenlast", ziele: [W("last")], kapitel: "last", deckt: ["rpe"],
      beleg: ["mal Minuten ergibt die Einheitenlast sRPE", "etwa beim Schwimmen oder im Kraftraum"] },
    { id: "ampel", chip: "Ampel", frage: "Wie funktioniert die Ampel?",
      antwort: "Sie vergleicht deine Morgenwerte mit deinem eigenen Normalbereich: HRV, Ruhepuls, Schlaf, Trainingslast und dein Befinden. Sie ist eine Entscheidungshilfe, keine Diagnose.",
      stich: "ampel bereitschaft readiness erholung gruen gelb rot morgenwerte", ziele: [W("erholung")], kapitel: "erholung",
      beleg: ["deine Morgenwerte mit deinem eigenen Normalbereich: HRV, Ruhepuls, Schlaf, Trainingslast und dein Befinden", "Entscheidungshilfe, keine Diagnose"] },
    { id: "hrv", chip: "HRV", frage: "Wie lese ich die HRV?",
      antwort: "Einzelwerte schwanken stark. Aussagekräftig ist das gleitende Mittel über eine Woche im Vergleich mit deinem eigenen Normalbereich; für ein verlässliches Wochenmittel braucht es mindestens drei Messungen pro Woche. Die Seite verwendet Garmins Wert aus der Nacht.",
      stich: "hrv rmssd herzratenvariabilitaet variabilitaet ruhepuls erholung", ziele: [W("erholung")], kapitel: "erholung", deckt: ["hrv"],
      beleg: ["Einzelwerte schwanken stark", "gleitende Mittel über eine Woche im Vergleich mit dem eigenen Normalbereich", "mindestens drei Messungen pro Woche", "Garmins Wert aus der Nacht"] },
    { id: "checkin", frage: "Was fragt der Check-in?",
      antwort: "Schlaf, Energie, Beine, Kopf und Motivation auf einer Skala von 1 bis 7 (höher = schlechter), dazu Krankheitszeichen und Schmerzen. Muskelkater gehört zu «Beine». Du findest ihn unter «Optionen für heute».",
      stich: "checkin befinden gefuehl fragebogen motivation schmerzen krankheitszeichen muskelkater beine", ziele: [W("erholung")], kapitel: "erholung",
      beleg: ["Schlaf, Energie, Beine, Kopf", "auf einer Skala von 1 bis 7 (höher = schlechter)", "Muskelkater gehört zu «Beine»"] },
    { id: "css", chip: "CSS", frage: "Wie rechnest du die CSS (Schwimmtempo)?",
      antwort: "CSS = (Zeit 400 m − Zeit 200 m) ÷ 2 pro 100 m. Sie liegt etwas über dem Tempo, das sich sehr lange halten lässt: gut für Wiederholungen mit kurzen Pausen, nicht als Dauertempo über 3,8 km.",
      stich: "css schwimmtempo kritische schwimmgeschwindigkeit schwimmen wasser 400 200 bahn", ziele: [W("schwimmen")], kapitel: "schwimmen", deckt: ["css"],
      beleg: ["CSS = (Zeit 400 m − Zeit 200 m) ÷ 2 pro 100 m", "nicht als Dauertempo über 3,8 km"] },
    { id: "zonen", chip: "Zonen", frage: "Wie sind die Intensitätszonen aufgebaut?",
      antwort: "Zwei Schwellen teilen die Intensität in drei Bereiche: unter LT1 locker, zwischen LT1 und LT2 mittel, über LT2 hart. Die fünf Zonen deiner Uhr haben ihre Grenzen Z2/Z3 und Z3/Z4 genau auf LT1 und LT2.",
      stich: "zone zonen z1 z2 z3 z4 z5 intensitaetszonen pulszonen herzfrequenzzonen leistungszonen bereiche", ziele: [W("zonen"), P("zonen", "Deine Zonen ansehen")], kapitel: "zonen",
      beleg: ["unter LT1 locker, zwischen LT1 und LT2 mittel, über LT2 hart", "Grenzen Z2/Z3 und Z3/Z4 liegen genau auf LT1 und LT2"] },
    { id: "schwellen", frage: "Wie bestimmst du LT1 und LT2?",
      antwort: "Aus der Laktatkurve deines Stufentests: je Schwelle drei anerkannte Methoden. Die Seite nimmt die Mitte der gültigen und zeigt die Streuung dazu. Die Methoden liefern verschiedene Werte, austauschbar sind sie nicht.",
      stich: "lt1 lt2 schwelle schwellen laktatschwelle aerob anaerob mlss vt1 vt2 laktat stufentest methoden", ziele: [W("schwellen"), P("metriken", "Laktat und Schwellen ansehen")], kapitel: "schwellen",
      beleg: ["rechnet je Schwelle drei anerkannte Methoden, nimmt die Mitte der gültigen und zeigt die Streuung", "austauschbar sind sie nicht"] },
    { id: "woche", chip: "Woche X von Y", frage: "Was heisst «Woche X von Y» auf «Heute»?",
      antwort: "Die Seite zählt, in welcher Woche deines Plans du bist. Der Anfang ist der Montag der Woche, in der die Seite eröffnet wurde, das Ende die Woche des Hauptrennens. Eine Woche im Lager, im Urlaub oder bei Krankheit bleibt eine Woche des Plans. Ohne Hauptrennen oder nach dem Rennen steht die Zeile nicht da.",
      stich: "woche wochen wochennummer plan hauptrennen punktelinie", ziele: [{ art: "tab", id: "heute", text: "«Heute» öffnen" }], kapitel: "",
      belegDatei: "js/heute-woche.js", beleg: ["Anfang des Plans = Montag der Woche, in der die Seite eröffnet wurde", "Ende = Woche des Hauptrennens", "Sonderphasen (Lager, Urlaub, Krank) schneiden die Phasen, nicht die Wochenzählung"] },
    { id: "wunsch", frage: "Wie sage ich, dass ich nur an bestimmten Tagen schwimmen (Rad fahren, laufen) will?",
      antwort: "Kalender → «…» bei der Woche → «Wünsche für diese Woche»: Tippe je Sportart die Tage an, zum Beispiel Schwimmen nur am Do. Mit «Diese Woche nicht» fällt sie ganz weg. Unter «Standardwoche» gilt der Wunsch für jede Woche. Danach zeigt die Seite, was sich ändert, und du kannst es verwerfen.",
      stich: "wunsch wuensche woche tag tage sportart nur donnerstag schwimmen rad laufen verfuegbarkeit einstellen", ziele: [{ art: "tab", id: "plan", text: "Plan öffnen" }], kapitel: "",
      belegDatei: "js/v66-ui.js", beleg: ["Wünsche für diese Woche", "Welche Sportart an welchem Tag"] },
    { id: "nur-draussen", frage: "Wie trage ich eine Skitour oder Langlauf ein?",
      antwort: "Kalender → «…» bei der Woche → «Woche einstellen» → beim Tag auf den Skifahrer tippen, Skitour, Langlauf, Traillauf oder Wandern wählen und mit dem Regler die Dauer einstellen. Geplant wird Grundlage in genau dieser Dauer, der Rest der Woche passt sich an. Unter «Standardwoche» gilt es für jede Woche. Genauso geht es über «Training hinzufügen».",
      stich: "skitour langlauf trail traillauf wandern draussen ski verfuegbarkeit nur tag dienstag woche einstellen winter dauer grundlage eintragen", ziele: [{ art: "tab", id: "plan", text: "Plan öffnen" }], kapitel: "draussen",
      belegDatei: "js/v92-ui.js", beleg: ["Nur draussen: Skitour, Langlauf, Traillauf, Wandern", "der Regler ist dann deine Dauer, geplant wird Grundlage"] },
    { id: "warum-einheit", frage: "Warum steht diese Einheit im Plan?",
      antwort: "Einheit öffnen, in der Karte «Coach» auf «Warum diese Einheit?» tippen. Dort steht, was sie bringt, warum sie in diese Woche und an diesen Tag gehört und wie gut das belegt ist, mit Studien.",
      stich: "warum wieso grund begruendung einheit plan studie quelle beleg belegt sinn zweck coach", ziele: [{ art: "tab", id: "plan", text: "Plan öffnen" }], kapitel: "modelle",
      belegDatei: "js/v73-ui.js", beleg: ["Warum diese Einheit?"] },
    { id: "traillauf-uhr", frage: "Wie bekomme ich Traillauf, Langlauf, Wandern oder Skitour auf die Uhr?",
      antwort: "Tag → «Training hinzufügen» → Aktivität, Intensität und Dauer wählen. In der Einheit «Export» → Garmin Connect tippen. Auf der Uhr Traillauf, Langlauf Freistil oder Wandern öffnen und das Training starten. Die eingebaute Skitour kann keine Trainings: Lege einmal eine eigene Aktivität «Skitour» an (Aktivitäten → Bearbeiten → Hinzufügen → Sonstiges → Sonstiges).",
      stich: "traillauf trail langlauf wandern skitour eigene benutzerdefinierte aktivitaet uhr garmin export senden workout intervalle bergauf berg huegel intensitaet puls schwelle vo2max tempo", ziele: [{ art: "tab", id: "plan", text: "Plan öffnen" }], kapitel: "draussen",
      belegDatei: "js/v77-ui.js", beleg: ["Auf die Uhr: «Export» unten.", "Die Ziele sind Pulsbereiche"] },
    { id: "intensitaet-aendern", frage: "Wie ändere ich die Intensität einer Einheit?",
      antwort: "Einheit öffnen → Optionen → «Intensität»: Stufe, Workout und Dauer wählen, auch heute. Vor dem Speichern steht dort, was sich in der Woche mitändert. Ist die Einheit schon auf der Uhr, ersetzt sie das nächste Update, sobald du «Akzeptieren» tippst.",
      stich: "intensitaet aendern einheit haerter lockerer grundlage tempo vo2max heute tauschen optionen", ziele: [{ art: "tab", id: "plan", text: "Plan öffnen" }], kapitel: "coach",
      belegDatei: "js/v73-ui.js", beleg: ["zum Beispiel Grundlage, Tempo oder VO2max"] },
    { id: "wenig-stunden", chip: "Wenig Stunden", frage: "Warum plant die Seite diese Woche so wenig?",
      antwort: "Meistens ist es eine Erholungswoche (rund zwei Drittel): im Rhythmus, nach drei Tagen Ampel «vorsichtig» oder weil die letzte Erholungswoche keine war, zum Beispiel wegen eines Everestings. Das steht im Kalender. Zurück geht es dort mit «Wieder normal planen» oder «Trotzdem normal planen». Sind deine Werte nach der Ampel wieder normal, fragt die Startseite von selbst.",
      stich: "wenig wenige weniger kuerzer erholungswoche entlastungswoche", ziele: [{ art: "tab", id: "kalender", text: "Kalender öffnen" }], kapitel: "",
      belegDatei: "js/v74-ui.js", beleg: ["Soll sie den Rest der Woche wieder normal planen?", "Wieder normal planen", "Trotzdem normal planen"] },
    { id: "kurze-intervalle", frage: "Warum ist das Ziel bei 40/20 höher als bei 4 × 5 min?",
      antwort: "Kurze Intervalle hältst du härter durch, weil die Pause kommt, bevor du nachlässt. Bis 90 s gilt darum ein höherer Bereich, auf dem Rad und beim Laufen, und die Pausen dazwischen haben auf dem Rad auch einen Zielwert. Deine Zonen bleiben gleich. Zwift nimmt die Mitte des Bereichs.",
      stich: "kurze intervalle 40/20 30/15 30/30 watt ziel hoeher haerter vo2max zwift bereich pause", ziele: [{ art: "tab", id: "plan", text: "Plan öffnen" }], kapitel: "intervalle",
      belegDatei: "js/v73.js", beleg: ["Das Ziel liegt höher als bei Intervallen von mehreren Minuten"] },
    { id: "zwift-fassung", frage: "In Zwift steht eine andere Fassung als in Garmin – was tun?",
      antwort: "Die Seite schickt jede Änderung an einer Rad-Einheit von heute oder morgen gleich an Zwift, solange sie offen ist. Siehst du dort noch die alte, schliess Zwift ganz und öffne es neu. Von Hand geht es in der Einheit unter «Export» → Zwift.",
      stich: "zwift garmin andere fassung alt alte serien intervals export senden doppelt geaendert", ziele: [{ art: "tab", id: "plan", text: "Plan öffnen" }], kapitel: "intervalle",
      belegDatei: "js/v66-ui.js", beleg: ["An Zwift senden"] },
    { id: "uhr-fehlt", frage: "Warum ist meine Einheit nicht auf der Uhr?",
      antwort: "Gesendet wird mit dem nächsten Update, tagsüber stündlich um Viertel nach. Hat ein Update nicht gesendet, steht auf der Startseite «Noch nicht auf der Uhr» mit dem Grund und dem, was du tun kannst. Danach die Uhr mit Garmin Connect synchronisieren.",
      stich: "uhr garmin fehlt nicht gesendet senden haengt update synchronisieren fenix edge heute", ziele: [{ art: "tab", id: "heute", text: "Startseite öffnen" }], kapitel: "",
      belegDatei: "js/v66-ui.js", beleg: ["Noch nicht auf der Uhr"] },
    { id: "uebertrieben", frage: "Ich habe in einer Woche zu viel trainiert – was passiert danach?",
      antwort: "Die Seite schaut auf die Trainingslast (TL). Ab dem 1,3-Fachen deiner üblichen Woche steigt der Umfang noch nicht, ab dem 1,5-Fachen wird die nächste Woche leichter mit einer harten Einheit, ab dem Doppelten eine Erholungswoche. Auf der Startseite steht es schon vorher bei «Diese Woche». Im Kalender geht es mit «Trotzdem normal planen» zurück.",
      stich: "uebertrieben uebertreiben zu viel ruhewoche erholungswoche naechste woche trainingslast grosse", ziele: [{ art: "tab", id: "kalender", text: "Kalender öffnen" }], kapitel: "aufbau",
      belegDatei: "js/v74-ui.js", beleg: ["Trotzdem normal planen", "weil die Woche davor zu viel war"] },
    { id: "spontan-tour", frage: "Ich war spontan auf Skitour, Langlauf oder Wandern – was macht die Seite?",
      antwort: "Einfach aufzeichnen. Eingespielt zählt die Tour zur Woche, mit Stunden und Trainingslast (TL): Skitour und Wandern zum Rad, Langlauf zuerst zum Laufen. Steht am nächsten Tag etwas Hartes, fragt der Coach, ob es locker sein soll. Liegt die TL deutlich über dem Plan, bietet er an, die lange Einheit zu kürzen oder locker zu nehmen. Planst du voraus, trag sie ein: Dann passt sich die Woche vorher an.",
      stich: "spontan ungeplant skitour langlauf wandern traillauf tour ohne eintragen ersetzt zaehlt", ziele: [{ art: "tab", id: "heute", text: "Startseite öffnen" }], kapitel: "draussen",
      belegDatei: "js/v83.js", beleg: ["kürzen oder locker", "am Tag danach keine harte Einheit an Land"] },
    { id: "keine-intervalle", frage: "Eine Woche ohne Intervalle – muss ich sie nachholen?",
      antwort: "Nein. Die nächste Woche hat gleich viele harte Einheiten wie sonst, Rad und Laufen zusammen höchstens zwei. Eine Woche Pause kostet kaum Form; doppelt so viel danach macht vor allem müde. Fiel gestern eine wichtige Einheit aus, bietet der Coach einen passenden Tag an. Erst nach mehreren Wochen ohne Intervalle sinkt die Form, dann steigst du sanft wieder ein.",
      stich: "intervalle hart verpasst ausgelassen nachholen doppelt pause vo2max woche ohne", ziele: [{ art: "tab", id: "heute", text: "Startseite öffnen" }], kapitel: "periodisierung",
      belegDatei: "js/warum.js", beleg: ["Nachholen musst du nichts", "mit der normalen Menge weiter"] },
    { id: "nicht-gemacht", frage: "Ich schaffe eine Einheit nicht – muss ich sie löschen?",
      antwort: "Nein. Bis Mitternacht bleibt sie offen. Danach steht sie blass im Kalender mit «nicht erfasst», und die Woche hat entsprechend weniger Stunden und Trainingslast. War es eine wichtige Einheit, fragt der Coach am nächsten Tag, ob du sie nachholen willst; ohne guten Platz sagt er, dass nichts zu tun ist. Die nächste Woche wird deshalb nicht voller.",
      stich: "nicht geschafft gemacht ausgelassen verpasst loeschen stehen lassen keine zeit heute einheit ausfallen erfasst", ziele: [{ art: "tab", id: "kalender", text: "Kalender öffnen" }], kapitel: "",
      belegDatei: "js/v83.js", beleg: ["Gestern ausgefallen", "Du musst nichts nachholen und nichts löschen"] },
    { id: "trainingslast-woche", frage: "Was bedeutet die Trainingslast auf der Startseite?",
      antwort: "Trainingslast (TL) ist ein Wert aus Dauer und Intensität: Eine Stunde an der Schwelle gibt rund 100, eine lockere rund 45 bis 60. Unter dem Wochenbild steht, wie viel du hast und wie viel geplant ist, darunter, ob du bis gestern im Plan liegst. Skitour, Langlauf und Wandern zählen mit, Krafttraining nicht. Danach beurteilt der Coach, ob er etwas kürzen oder verlängern will.",
      stich: "tl score punkte tss last wochenlast bilanz ueber unter plan", ziele: [{ art: "tab", id: "heute", text: "Startseite öffnen" }], kapitel: "last",
      belegDatei: "js/v6-heute.js", beleg: ["Trainingslast</span>", "Bis gestern"] },
    { id: "schwimmkurs", frage: "Wie trage ich den Schwimmkurs ein, auch mit Ferien dazwischen?",
      antwort: "Unter Plan verwalten → Schwimmen → «Schwimmkurs (Dienstag)»: erster und letzter Kurstag, dazu bei «Kein Kurs am» jeden Dienstag, der ausfällt. Der Kurs ist im Plan gesperrt, die Seite verschiebt und kürzt ihn nicht. An einem Dienstag ohne Kurs plant sie normal.",
      stich: "schwimmkurs kurs dienstag block ferien ausfall eintragen sperren termine schwimmtraining", ziele: [{ art: "tab", id: "plan", text: "Plan öffnen" }], kapitel: "schwimmen",
      belegDatei: "js/v75-ui.js", beleg: ["Schwimmkurs (Dienstag)", "Kein Kurs am"] },
    { id: "grosser-tag", frage: "Was passiert nach einem Everesting oder einer sehr langen Tour?",
      antwort: "Fahr oder lauf einfach. Sobald die Einheit eingespielt ist, erkennt die Seite einen sehr grossen Tag (ab 6 h oder TL 300) und fragt auf der Startseite: «Plan lassen» oder «Locker planen». Beim zweiten folgen zwei oder vier lockere Tage, nach mehr als 9 h zudem sechs Tage ohne harte Einheit an Land, und nichts wird nachgeholt. Danach kannst du die Änderung mit «Verwerfen» zurücknehmen.",
      stich: "everesting spontan sehr grosse tour marathon ultra riesig rapha 500 erholen danach", ziele: [{ art: "tab", id: "heute", text: "Startseite öffnen" }], kapitel: "",
      belegDatei: "js/v74-ui.js", beleg: ["Plan lassen", "Locker planen"] },
    { id: "krank", chip: "Krank melden", frage: "Ich bin krank oder verletzt – wie sage ich es der Seite?",
      antwort: "Tippe im Profil auf den Chip «Aktiv ›» und wähle Krank, Verletzt oder Trainingspause. Ab heute plant die Seite dann kein Training; mit «Aktiv» rechnet sie die laufende und die nächsten Wochen neu. Bei Fieber oder Magen-Darm im Check-in bietet sie es auf der Startseite selbst an, ebenso «Wieder aktiv», wenn ein Check-in ohne Krankheitszeichen ist.",
      stich: "krank verletzt pause trainingspause status aktiv melden ferien urlaub", ziele: [P("status", "Status ändern")], kapitel: "",
      belegDatei: "js/v75-ui.js", beleg: ["Krank, Verletzt, Trainingspause: ab heute plant die Seite kein Training", "Wählst du wieder «Aktiv», rechnet die Seite die laufende und die nächsten Wochen neu"] },
    { id: "darstellung", frage: "Wie stelle ich hell oder dunkel ein?",
      antwort: "Profil → Einstellungen → Darstellung: hell, dunkel oder automatisch.",
      stich: "darstellung hell dunkel dark light theme modus automatisch farbe", ziele: [P("einstellungen", "Einstellungen öffnen")], kapitel: "",
      belegDatei: "js/v59.js", beleg: ["Hell, dunkel oder automatisch"] },
    { id: "erklaertexte", frage: "Wie zeige ich die Erklärtexte der Karten immer an?",
      antwort: "Profil → Einstellungen → Erklärtexte: «immer» zeigt Regeln und Quellen bei den Karten, sonst stehen sie hinter dem Knopf ⓘ.",
      stich: "erklaertexte erklaerung info regeln quellen karten knopf", ziele: [P("einstellungen", "Einstellungen öffnen")], kapitel: "",
      belegDatei: "js/v59.js", beleg: ["Erklärtexte", "Regeln und Quellen bei den Karten", "hinter ⓘ"] },
    { id: "karten", frage: "Wie blende ich ausgeblendete Karten wieder ein?",
      antwort: "Profil → Einstellungen → Ausgeblendete Karten: Karten wieder einblenden, die Daten bleiben.",
      stich: "karte karten ausgeblendet ausgeblendete einblenden ausblenden verschwunden", ziele: [P("einstellungen", "Einstellungen öffnen")], kapitel: "",
      belegDatei: "js/v59.js", beleg: ["Ausgeblendete Karten", "Karten wieder einblenden, Daten bleiben"] },
    { id: "direkt", frage: "Wo speichere ich direkt auf GitHub und lese den Garmin-Verlauf ein?",
      antwort: "Profil → Verbundene Geräte und Daten: dort stehen «Direkt speichern» (GitHub) und das Einlesen des Garmin-Verlaufs.",
      stich: "github direkt speichern garmin verlauf einlesen import daten geraete verbunden", ziele: [P("direkt", "Verbundene Geräte öffnen")], kapitel: "",
      belegDatei: "js/v59.js", beleg: ["Verbundene Geräte und Daten", "Direkt speichern (GitHub), Garmin-Verlauf einlesen"] },
    { id: "name", frage: "Wie ändere ich meinen Namen oder mein Foto?",
      antwort: "Tippe im Profil oben auf den Kreis oder auf deinen Namen. Dort stellst du Foto und Namen ein; im Kreis der unteren Leiste erscheint dann dein Bild oder der Anfangsbuchstabe.",
      stich: "name foto bild profilbild kreis anfangsbuchstabe initial avatar", ziele: [P("name", "Foto und Namen ändern")], kapitel: "",
      belegDatei: "js/v59.js", beleg: ["Name und Foto ändern", "Profil: Foto und Name"] },
    { id: "naechster-test", frage: "Wann ist mein nächster Test?",
      antwort: "Der Testkalender steht unter Plan → Plan verwalten: jeder geplante Test mit Datum und Status, auch die CSS-Tests im Wasser. Ob ein Test schon erledigt ist, siehst du dort am Haken.",
      stich: "test tests testkalender naechster naechste naechsten termin wann stufentest laktattest css testtermin faellig", ziele: [{ art: "tab", id: "plan", text: "Plan öffnen" }], kapitel: "",
      belegDatei: "js/v59.js", beleg: ["Testkalender stehen nur noch unter Plan → Plan verwalten"] },
    { id: "hilfe", frage: "Was kann ich hier fragen?",
      antwort: "Frag in eigenen Worten oder suche ein Stichwort, zum Beispiel «Wie rechnest du die Trainingslast?», «HRV», «Zonen», «CSS» oder «krank». Die Antworten stammen aus dem Wissen der Seite; jede führt mit einem Knopf ins Kapitel.",
      stich: "hilfe fragen frage suche suchen beispiele anleitung support", ziele: [W("")], kapitel: "",
      belegDatei: "js/hilfe.js", beleg: ["Hilfe durchsuchen"] },
    { id: "wissen", frage: "Wo finde ich alle Regeln, Modelle und Quellen?",
      antwort: "Im Wissen (Profil → Wissen): jedes Kapitel erklärt ein Modell der Seite in eigenen Worten und nennt die Studien dazu. Das Suchfeld dort durchsucht die Kapitel.",
      stich: "wissen regeln modelle quellen studien literatur nachlesen belege", ziele: [W("")], kapitel: "",
      belegDatei: "js/v64-ui.js", beleg: ["Im Wissen suchen", "Alle Quellen"] },
  ];

  const kapitelText = (WS, id) => {
    const k = WS && WS.kapitel ? WS.kapitel(id) : null;
    return k ? [k.kurz].concat(k.text || []).join(" ") : "";
  };
  /** Text ohne Auszeichnung und Verweise, Leerraum einfach – so vergleicht der Test den Wortlaut. */
  const klar = (s) => String(s || "").replace(/\[\[#?[a-z0-9-]+\]\]/g, "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").replace(/\s+([.,;:)])/g, "$1").trim();
  HILFE.klar = klar; HILFE.kapitelText = (WS, id) => klar(kapitelText(WS, id));

  /** Der Suchindex: eigene Fragen, dann die Begriffe, dann ein Eintrag je Kapitel. Mit WS (Wissen) einmal bauen. */
  HILFE.index = function (WS) {
    const liste = [], deckt = new Set(HILFE.EINTRAEGE.flatMap((e) => e.deckt || []));
    const dazu = (e) => {
      const stich = tokens(e.stich || "");
      liste.push({ id: e.id, art: e.art || "frage", chip: e.chip || "", frage: e.frage, antwort: e.antwort, ziele: e.ziele || [], kapitel: e.kapitel || "",
        stich, titelT: tokens(e.frage), textT: new Set(tokens(e.antwort)), reihe: liste.length });
    };
    HILFE.EINTRAEGE.forEach(dazu);
    if (WS && WS.kapitel) {
      const begr = WS.kapitel("begriffe");
      if (begr) {
        const html = (begr.text || []).join(" ");
        const re = /<dt>([\s\S]*?)<\/dt>\s*<dd>([\s\S]*?)<\/dd>/g; let m;
        while ((m = re.exec(html))) {
          const dt = klar(m[1]), dd = m[2], key = tokens(dt)[0] || "";
          if (!key || deckt.has(key) || BEGRIFF_AUS.has(key)) continue;
          const kap = (dd.match(/\[\[#([a-z0-9-]+)\]\]/) || [])[1];
          dazu({ id: "begriff-" + key, art: "begriff", frage: "Was ist " + dt.split(" – ")[0].trim() + "?", antwort: klar(dd).replace(/^\s+/, ""),
            stich: dt.replace(/[–,()]/g, " "), ziele: [W(kap || "begriffe")], kapitel: kap || "begriffe" });
        }
      }
      (WS.KAPITEL || []).forEach((k) => {
        if (KAP_OHNE.has(k.id) || k.id === "begriffe") return;
        dazu({ id: "kapitel-" + k.id, art: "kapitel", frage: k.titel, antwort: klar(k.kurz), stich: kapStich[k.id] || "", ziele: [W(k.id)], kapitel: k.id });
      });
      const b = WS.kapitel("begriffe");
      if (b) dazu({ id: "kapitel-begriffe", art: "kapitel", frage: b.titel, antwort: klar(b.kurz), stich: kapStich.begriffe, ziele: [W("begriffe")], kapitel: "begriffe" });
    }
    return liste;
  };

  /** Punkte eines Suchworts für einen Eintrag (0 = nichts gefunden). */
  function punkte(q, e) {
    let s = 0;
    const an = (x) => { if (x > s) s = x; };
    for (const k of e.stich) {
      if (k === q) an(12);
      else if (q.length >= 4 && k.startsWith(q)) an(8);
      else if (q.length >= 5 && k.length >= 4 && q.startsWith(k)) an(7);
      else if (q.length >= 7 && k.length >= 5 && (q.includes(k) || k.includes(q))) an(5);
      else if (q.length >= 5 && k.length >= 5 && nah(q, k)) an(5);
    }
    for (const t of e.titelT) {
      if (t === q) an(8);
      else if (q.length >= 4 && t.startsWith(q)) an(6);
      else if (q.length >= 5 && t.length >= 5 && nah(q, t)) an(4);
    }
    if (e.textT.has(q)) an(3);
    else if (q.length >= 4) for (const t of e.textT) if (t.startsWith(q)) { an(2); break; }
    return s;
  }

  /** Suche: liefert höchstens `max` Einträge, beste zuerst. Ein leerer Text oder nur Fragewörter ergeben []. */
  HILFE.suche = function (frage, idx, max) {
    const alle = tokens(frage);
    if (!alle.length) return [];
    const q = [...new Set(alle.filter((t) => !STOP.has(t)))];
    if (!q.length) return [];
    const erg = [];
    for (const e of idx || []) {
      let sum = 0, treffer = 0;
      for (const t of q) { const p = punkte(t, e); if (p > 0) { sum += p; treffer++; } }
      if (!treffer) continue;
      erg.push({ e, punkte: sum + (treffer === q.length && sum >= 6 ? 4 : 0), alle: treffer === q.length });
    }
    erg.sort((a, b) => b.punkte - a.punkte || a.e.reihe - b.e.reihe);
    if (!erg.length) return [];
    const bestes = erg[0].punkte;
    return erg.filter((r) => r.punkte >= Math.max(3, bestes * 0.35)).slice(0, max || 6).map((r) => r.e);
  };

  /* ---------- Anzeige (nur im Browser) ---------- */
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let IDX = null;
  const index = () => (IDX = IDX || HILFE.index(root && root.WS));
  const PROFIL_ZEILE = { einstellungen: '[data-esz="einstellungen"]', direkt: '[data-esz="einstellungen#direkt"]', zonen: '[data-esz="laktat#zc-card"]', metriken: '[data-esz="laktat"]',
    status: "[data-pf-status]", name: "[data-pf-profil]" };

  function zielHTML(z) {
    if (z.art === "wissen") return `<a href="#wissen" class="hilfe-ziel" data-wissen="${esc(z.id)}">${z.id ? "Im Wissen lesen" : "Wissen öffnen"} ${root.V6 ? root.V6.icon("weiter", 16) : "›"}</a>`;
    return `<button type="button" class="hilfe-ziel" data-hilfe-ziel="${esc(z.art)}:${esc(z.id)}">${esc(z.text || "Öffnen")} ${root.V6 ? root.V6.icon("weiter", 16) : "›"}</button>`;
  }
  function karteHTML(e) {
    return `<article class="hilfe-t" data-hilfe-id="${esc(e.id)}"><h3>${esc(e.frage)}</h3><p>${esc(e.antwort)}</p>
      <div class="hilfe-ziele">${e.ziele.map(zielHTML).join("")}</div></article>`;
  }
  const chipsHTML = () => HILFE.EINTRAEGE.filter((e) => e.chip).map((e) => `<button type="button" class="hilfe-chip" data-hilfe-frage="${esc(e.chip)}">${esc(e.chip)}</button>`).join("");

  /** Ziel öffnen: Wissen läuft über data-wissen (js/v64-ui.js); Profil-Zeilen und Chips klickt die Seite so, wie du es tust. */
  function zielOeffnen(art, id) {
    const V = root.V59, APP = root.APP;
    if (V && V._ovArt && V.schliessen) V.schliessen();
    if (art === "tab") { if (APP && APP.showTab) APP.showTab(id); else root.location.hash = "#" + id; return; }
    const sel = PROFIL_ZEILE[id]; if (!sel) return;
    const klick = () => { const b = root.document.querySelector("#profil-seite " + sel); if (b) b.click(); };
    if (APP && APP.showTab) APP.showTab("profil"); else root.location.hash = "#profil";
    root.setTimeout(klick, 160);
  }

  /** Das Blatt «Hilfe»: Suchfeld, Vorschläge, Antworten. */
  HILFE.blatt = function () {
    const V = root && root.V59; if (!V || !V.blatt) return null;
    const icon = (k, w) => (root.V6 ? root.V6.icon(k, w) : "");
    const ov = V.blatt("hilfe", `<div class="blatt-titel">${icon("info", 34)}<h2 id="v59-ov-h" tabindex="-1">Hilfe</h2></div>
      <div class="td-wrap ab-wrap hilfe-wrap">
        <label class="ws-such"><span class="mini-h">Frage oder Stichwort</span><input type="search" id="hilfe-suche" placeholder="z. B. Wie rechnest du Trainingsscore?" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" aria-label="Hilfe durchsuchen"></label>
        <p class="ws-treffer" id="hilfe-status" role="status" aria-live="polite"></p>
        <div id="hilfe-liste" class="hilfe-liste"></div>
      </div>
      <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${icon("zurueck", 22)}</button></div>`);
    if (!ov) return null;
    const feld = ov.querySelector("#hilfe-suche"), status = ov.querySelector("#hilfe-status"), liste = ov.querySelector("#hilfe-liste");
    const start = () => {
      status.textContent = "";
      liste.innerHTML = `<p class="td-hinweis">Schreib eine Frage in eigenen Worten oder ein Stichwort. Die Antworten stammen aus dem Wissen der Seite.</p>
        <h4 class="mini-h">Häufige Fragen</h4><div class="hilfe-chips">${chipsHTML()}</div>`;
    };
    const zeige = () => {
      const q = feld.value.trim();
      if (!q) { start(); return; }
      const t = HILFE.suche(q, index());
      if (!t.length) {
        status.textContent = `Nichts gefunden für «${q}».`;
        liste.innerHTML = `<p class="td-hinweis">Versuche ein Stichwort wie Trainingslast, HRV, Zonen, CSS oder Taper – oder lies im Wissen nach.</p>
          <div class="hilfe-ziele"><a href="#wissen" class="hilfe-ziel" data-wissen="">Wissen öffnen ${icon("weiter", 16)}</a></div>`;
        return;
      }
      status.textContent = `${t.length} ${t.length === 1 ? "Antwort" : "Antworten"} für «${q}».`;
      liste.innerHTML = t.map(karteHTML).join("");
    };
    feld.oninput = zeige;
    const box = ov.querySelector(".te-box") || ov;   // der Kasten entsteht bei jedem Öffnen neu; am Blatt selbst würden sich die Zuhörer häufen
    box.addEventListener("click", (ev) => {
      const c = ev.target.closest && ev.target.closest("[data-hilfe-frage]");
      if (c) { feld.value = c.dataset.hilfeFrage; zeige(); feld.focus(); return; }
      const z = ev.target.closest && ev.target.closest("[data-hilfe-ziel]");
      if (z) { const [art, id] = z.dataset.hilfeZiel.split(":"); zielOeffnen(art, id); }
    });
    start();
    return ov;
  };
  HILFE._ZIEL_ZEILEN = PROFIL_ZEILE;
  return HILFE;
});
