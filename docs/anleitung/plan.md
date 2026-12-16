## Plan-Qualität: Regeln und Szenarien (V9.99.56, koppel-vor-ausfahrt-1.0, krank-rueckkehr-2.0, taper-von-ist-1.0, erholung-kapazitaet-1.0; V9.99.77 halbdistanz-lang-1.0, pause-rueckkehr-1.0; V9.99.86 halbdistanz-lang-1.1, erholung-test-1.0; Auftrag Chat 8 vom 13.12.2026)
- **Prüfen:** `node tools/plan_szenarien.cjs [--md] [Kennungen]` rechnet 30 erfundene Szenarien (Rennen in 4 bis 40 Wochen, B-/C-Rennen, Krank 3 Tage / 14 Tage / 2 Tage, verletzt, Pause, Urlaub, Lager, verpasste Einheit, weniger Zeit, Check-in hohe Werte, nur Rad und Lauf, zweimal neu berechnen, Rennen gelöscht, Rennen in 0 und 2 Wochen) und prüft sie mit den Regeln aus `tests/sim/plan-regeln.cjs`. Regelcodes: A Aufbau (Rhythmus 3:1, Erholung höchstens 80 %, Steigerung höchstens rund 10 %, Spitze höchstens Ziel), V Verteilung (keine zwei harten Radeinheiten hintereinander, Abstände langer Einheiten), T Tests (nicht im Taper, nicht in der Spitze, nach Krankheit erst nach Rückkehr), Q Taper und Rennen (Taper-Woche höchstens 75 % der Spitze), E Ereignisse, S Stabilität. «Fehler» ist nur, was belegbar falsch ist; Geschmack bleibt «Hinweis». Bei knapper Verfügbarkeit (`knapp`) sind V1/V2/V3/V9 nur Hinweise.
- **Koppel (koppel-vor-ausfahrt-1.0):** `js/v66.js` kürzt in der Verteilung zuerst die Renntempo-Ausfahrt (nie unter ¾), bevor der Koppellauf entfällt.
- **Rückkehrwoche nach Krankheit (krank-rueckkehr-2.0):** `js/v64.js` macht in der Rückkehrwoche (`c.krank.erholung`, nicht die aktuelle Krankheitswoche) aus jeder Schlüsseleinheit eine lockere (Rad höchstens 60, Lauf 40 Minuten, Schwimmen wie geplant) und aus langen Einheiten kurze lockere (Rad höchstens 90, Lauf 45 Minuten). Tests und Schwimmkurs bleiben. Gilt zusätzlich zu den Stufen von `V75.KRANK` (kurz, mittel, lang).
- **Taper (taper-von-ist-1.0):** `V75.rampe` setzt die Taper-Woche auf 0,6 beziehungsweise 0,4 der letzten tatsächlich erreichten Belastungswoche (`min(Spitze, Vorwoche)`); bei langem Vorlauf ist das die Spitze wie bisher.
- **Erholung bei knapper Zeit (erholung-kapazitaet-1.0):** `js/v64-ui.js` `kontext()` begrenzt Erholungs-, B-Rennen- und Taper-Wochen auf höchstens 95 % der Wochenzeit aus der Verfügbarkeit, wenn diese unter dem Wochenziel liegt (Belastungswochen und Lager sind davon nicht berührt).
- **Halbdistanz (V9.99.77, halbdistanz-lang-1.0):** `V64.LANG_KLASSE = { halb: { Wettkampfspezifisch: { rad: 270, lauf: 120 } } }`; `V64.rennKlasse(r)` = eingetragene Klasse (ausser «eigen»), sonst «halb» nur bei 70.3 / Halbdistanz im Namen (Halbmarathon nicht), sonst `null` (nie geraten). `langFuer(phase, erh, klasse)` nimmt das Minimum aus `V64.LANG` und der Klassen-Obergrenze; in `V64.woche` zählt die Klasse des nächsten A-Rennens ab der Woche. Andere Phasen und andere Klassen unverändert. **Renntempo-Ausfahrt (V9.99.86, halbdistanz-lang-1.1):** `V64.LANG_RT_KLASSE = { halb: { Wettkampfspezifisch: 240 } }`; in `V64.woche` (Dreikampf und Einzelsport Rad) `rtDeckel` = Deckel der Klasse, nur mit Modell mit Renntempo, nicht in Erholung und Lager; `radLang = r15(min(radLang, LANG.rad, rtDeckel))`, der Rest meldet die Zeile «Rad: … nicht verteilt (längste Ausfahrt in dieser Phase höchstens 4 h, mit Renntempo)». Grund: das Rennen dauert auf dem Rad rund 2 h 30, die Blöcke bleiben bei höchstens 3 × 30 min, darüber käme nur lockere Zeit dazu (eigene Festlegung, Silas: trainingstechnisch entscheidet Claude).
- **Test in der Erholungswoche (V9.99.86, erholung-test-1.0):** In `V64.woche` (Testschleife, nach dem Einsetzen des Tests): Ist die Woche eine Erholungswoche und der Test ein Rad- oder Lauf-Stufentest (`kind === "stufentest"`), entfällt die lange Einheit (`art === "lang"`) derselben Sportart am Tag danach in derselben Woche (nicht der Kurzcheck, nicht der CSS-Test); `testPlus` wird um ihre Dauer gekürzt, am Test steht `ersetztLang {titel, dauer, tag}`, der Hinweis lautet «Langer Lauf am So entfällt: Lauf-Stufentest am Sa ersetzt sie in der Erholungswoche …». Die lange Einheit der anderen Sportart bleibt. Vorher stand am Tag nach dem Lauf-Test der Lange Lauf, und die vom Testtag verdrängte Lange Ausfahrt lag am selben Tag (bis 4 h 10). Test in der Belastungswoche: wie vorher (nur Hinweis V3 im Regelwerk). Regeln im Simulator: `V10` (Erholungswoche: nie zwei lange Einheiten an Land an einem Tag) und `V11` (keine lange Einheit derselben Sportart direkt nach dem Stufentest), beide Fehler.
- **Pause und Verletzung (V9.99.77, pause-rueckkehr-1.0):** `krank:{von,bis,grund}` mit `grund` = «verletzt» oder «pause» (ohne `grund` = Krankheit). `V75.krankPlan`: Krankheit wie bisher (≥ 3 Tage mittel, ≥ 7 lang), Verletzung/Pause erst ab `KRANK.pause_mittel_ab` = 7 Tagen (7–13 mittel, ab `pause_lang_ab` = 14 lang); darunter `null`. `V75UI` (Blatt «Status ändern») hält den Datensatz beim Wechsel auf «Aktiv» fest; `V75.krankText`/Hinweise in `V64.woche` nennen «Krankheit», «Verletzung» oder «Pause» (`V75.GRUND_WORT`). `tools/merge_daily.py` prüft den Grund. In `js/v64-ui.js` rechnet zusätzlich die eine Woche nach der Aufbauwoche (nur `lang`) mit `KRANK.folge_faktor` 0,92, damit der Umfang nach langer Pause nicht von 85 % auf 100 % springt.
- **Bekannt, nicht geändert (Befund in `claude/befund-plan-qualitaet-13-12.md` im Project):** Erholungswoche mit Stufentest hat Langen Lauf und Lange Ausfahrt am Tag danach.

## Training planen und bearbeiten wie Enduco (V9.4, planen-fluss-1.0, Etappe W3)
- «Training planen» (vorher «Training hinzufügen»; Tagesblatt, Heute) als Blätter mit ‹: **Sportart** (weisse Symbole) → **Intensität** (`V94.STUFEN`: Grundlage = grundlage, lang,
  technik, aktivierung, kraft, mobility · Tempo/Schwelle = tempo, schwelle, renntempo, koppel · VO2max · Test; nur Stufen mit Vorlagen; eine anaerobe Stufe gibt es nicht, weil keine
  Vorlage anaerob ist; hat eine Sportart nur eine Stufe, z. B. Kraft, fällt der Schritt weg; die Enduco-Bibliothek ist eine Zeile hier, seit V9.39.0 «Vorlagen aus Enduco» mit Aufbau, siehe `garmin.md`) → **Workout** (Name, Dauerbereich, Profil;
  «Über» mit dem Satz der Stufe) → **Trainingsdauer** (Uhr, Titel, Kacheln Training Load und Distanz, grosses Profil mit Minutenachse `V94.achse`, grosse Dauer, Regler; «Speichern»
  grau, bis der Regler bewegt wurde, dann weiss – speichern geht auch ohne Bewegen; Ablauf eingeklappt). Gespeichert wird wie bisher (`V66.aendern` «hinzufuegen», W1 plant um).
- «Training bearbeiten» (vorher «Workout bearbeiten», Einheit-Seite → Optionen): «Zu Indoor ändern» bzw. «Zu Draussen ändern» (Rad und Laufen, nicht Tests und Bibliothek; Blatt wie
  die Kachel, einheit-felder-1.1), Trainingsdauer, Warm-up-Dauer, Intervall-Intensität, Löschen. Im Bearbeiten-Modus des Kalenders öffnet Tippen auf eine Einheit die Seite und
  gleich dieses Blatt (`V73UI.plan(…, { bearbeiten: true })`). Felder und Grenzen unverändert (einheit-felder-1.1, einheit-anpassen-1.0).

## Einheit als Seite (V7.3, einheit-2.0, schritte-1.0)
- Jede Einheit aus Mein Plan (Kalender, Tagesblatt, Heute, Woche nach Modell) und jedes Bibliotheks-Workout öffnet als ganze Seite (`V73UI.plan(ds, uid,
  { zurueck })`, `V73UI.workout(p, opt)`); `V66UI.einheit` und `V6H.einheitP` leiten dorthin, das alte Blatt bleibt nur als Rückfall. Die Seite liegt unter den
  Blättern (`#v59-ov`): Auswahl, Bestätigung und Erklärung kommen als Blatt von unten (`V59.blatt`); «Zurück» schliesst die Seite und ruft `zurueck()`
  (z. B. Tagesblatt wieder auf). Wissen-Links schliessen die Seite (`V64UI.oeffneWissen`).
- Schritte nur aus den Abschnitten der Einheit ableiten (`V73.ausTeilen`, `V73.ausSchwimm`, `V73.ausWorkout`) – nie eigene Zeiten oder Zonen erfinden; neue
  Vorlagen brauchen nur `teile`, Blockname und Anweisung kommen aus `js/v73.js` (Texte eigen, keine Zahlen). Regel ändern = Version in `V73.VERSIONS` und
  `tests/test_v73.cjs` nachführen.
- Änderungen nur über `V66UI.aendern` (Mein Plan) bzw. `V66UI.einheitSenden` (Export); vergangene Tage nur lesen, gesperrte Tage und Einheiten wie oben.
- Farben nur über Variablen bzw. `V6.ZONEN`; neue Symbole in `V6.ICON`.

## Planeinstellungen (V7.5, planeinstellungen-1.0, Etappe 3 des Auftrags V7.3, freigegeben am 17.11.2026; V7.5.1 nach dem Auftrag nachgebaut)
- **planeinstellungen-liste-1.0 (V9.99.14, Silas 10.12.2026, wie enduco):** `V75UI.flow()` ohne `seite` öffnet eine **flache Liste** (`FLOW.liste`; in `seite(0)`): acht allgemeine Zeilen, dann Laufen, Rad, Schwimmen, Krafttraining, Trainingsumfang; jede Zeile öffnet ihr Blatt, auf den Sportart-Blättern bringt «Fertig ✓» (`data-pe-liste`) und «‹» zurück zur Liste. Grünes «Geändert» (`markeFuer(id, …)`, Treffer auf Entwurf-Kennungen `id` und `id-…`) an der Zeile; Fuss mit «Du hast n Änderungen vorgenommen …», «Änderungen rückgängig machen», «Plan aktualisieren ✓» (nur mit Änderungen). Trainingsumfang merkt in der Liste nur vor. «Schritt für Schritt durchgehen» (`FLOW.assi`) öffnet die Folge mit «Weiter»; mit `flow({ seite })` (Wochenstunden) bleibt die Folge. Test `tests/test_v99914.cjs`, `tools/durchklick_planliste.py`.
- **planentwurf-1.0 (V9.97.0, Silas 9.12.2026, wie enduco):** Änderungen in der Folge der Planeinstellungen werden in `sf.planentwurf` gesammelt (`sichern(id, felder, sofort)` in `js/v75-ui.js`); Leiste «Geändert», «Änderungen rückgängig machen», «Plan aktualisieren» (`M.planAktualisieren`, `M.entwurfVerwerfen`). Sofort speichern weiter: Rennen, Trainingslager, von aussen geöffnete Blätter (`zur`), `M.speichern`. Der Entwurf gilt nur bei offenem Blatt (`_ovArt === "pe"`). Test `tests/test_v9970.cjs`, `tools/durchklick_planentwurf.py`.
- Ein Blatt als Folge wie die Vorlage: Laufen → Rad → Schwimmen → Trainingsumfang (unten «‹», «Weiter», auf dem letzten «Fertig ✓»; `V75UI.flow`), geöffnet über
  Plan → «Plan verwalten» (zuoberst), das Profil (Training; «‹» auf dem ersten Blatt zurück ins Profil), die Wochenstunden («Trainingsumfang ändern», direkt beim
  letzten Blatt) und den Link `#plan-einstellungen` (Plan mit dem Blatt). Vorbild die Planeinstellungen von enduco (Aufbau und Antippen; Texte, Symbole und Grafiken
  eigen). Jede Auswahl wird beim «Übernehmen» gespeichert, der Anfänger-Modus beim Umschalten, die Steigerung mit «Fertig ✓» (über «Direkt speichern», Eingabe
  `planeinstellung`); ohne Eintrag gilt der Standard = Verhalten bis V7.4.
- **Basis-Fitness (basis-1.1, Variante A, von Silas gewählt am 17.11.2026, «20/50/30 soll wählbar bleiben»):** im Ring die Fitness je Sportart (42-Tage-Mittel ihrer
  Last mit `config.load_model`) am Montag der Woche, also bis zum Sonntag davor (`V75.basisDaten`) – damit sich eine Woche unter der Woche nicht ändert. Start je
  Sportart = 7 × Fitness ÷ Last pro Stunde der Sportart (Last ÷ Bewegungszeit der 8 abgeschlossenen Wochen, unter 1 h die 52 Wochen davor), höchstens 30 h; ohne
  Last pro Stunde «jetzt» × Anteil. Eigener Wert je Sportart (Regler 0–200, «Zurück auf berechnet», Datum der Änderung). Wahl im Trainingsumfang: «Basis-Fitness»
  (Standard ab der Woche vom 23.11.2026, `V75.START_AB`) oder «jetzt» × 20/50/30 wie bis V7.5.1. Start und eigene Fitness gelten ab der Woche nach dem Speichern
  (`V75.einstellungen` opt.startBis): die laufende Woche bleibt, ab der nächsten rechnet die Rampe vom neuen Start (`V75UI.plan` für Kurve und Wochenstunden).
  «jetzt» steht in den Wochenstunden nur, solange ein Start mit 20/50/30 gilt. **basis-1.2 (V8.3, Datenstand):** liegen die letzten Garmin-Daten (`V75.datenBis`: mit
  `fit_log` die letzte Nacht bzw. Aktivität, sonst die letzte Aktivität oder Morgenwerte) vor dem Sonntag, gilt die Fitness vom letzten Tag mit Daten (`basisDaten(…, { datenBis })`,
  `luecke`) – fehlende Daten zählen nicht als Ruhetage.
- **Steigerung (steigerung-1.0):** ein Regler für alle drei Sportarten (Silas' Wunsch), 50–150 % in 5er-Schritten. Jede Sportart von der Basis zu Spitze ×
  aufteilung-1.0; Anteil des Wegs nach i Wochen min(1, Regler · i/(N − 1)), N = Wochen bis zum Taper; 100 % = genau saison-1.2. Höchstens 10 % (mindestens 0,5 h)
  über der Woche davor (eigene Festlegung, wie das Maximum bei enduco). Woche 0 bleibt die Basis; Erholung 65 %, B-Rennen 50 %, Taper 60/40 % unverändert.
  Vergangene Wochen (vergleich-1.4) mit den Einstellungen, die vor ihrem Montag gespeichert waren (`V75.einstellungen` opt.bis). Je Bereich ein Wort und eine Farbe
  (`V75UI.STUFEN`, eigene Worte): sanft 50–70, ausgewogen 75–110 (100 = Standard), zügig 115–125, steil 130–140, maximal 145–150 %; Kurve bis zum Hauptrennen
  (Belastungswochen ohne Erholungs-Dellen, Taper, Achse ab 0 h) mit dem Bereich 50–150 %, live beim Ziehen; Sperrzonen an beiden Enden des Reglers.
- **Indoor-Phase (indoor-phase-1.0):** je Rad und Laufen ein Zeitraum (höchstens ein Jahr). Einheiten ohne eigene Wahl (`drinnen_fest`) gelten dort als drinnen –
  angewendet in `js/v64-ui.js` nach Mein Plan und vor der Ampel (lockere Fassung und Garmin-Auftrag bleiben drinnen). Dauer und Inhalt bleiben; Bibliothek bleibt.
- **Schwimmkurs (V7.6.2, kurs-1.0):** Zeile «Schwimmkurs (Dienstag)» auf der Seite Schwimmen: letzter Kurstag (Datum, leer = läuft weiter) und «An Kurstagen nur Schwimmen».
  `V64.woche` setzt nach dem letzten Kurstag lockeres Schwimmen statt des Kurses; `V66.mitKurs` macht Kurs-Dienstage zu reinen Schwimmtagen (Zeit des Tages bleibt;
  «Kein Training» oder eine Verfügbarkeit ohne Schwimmen gehen vor). Gilt sofort (kein `vorher`), wie die übrigen Schwimm-Einstellungen.
- **Schwimmen:** Equipment (Brett, Pullbuoy, Flossen, Paddles), Standard-Bahnlänge (25/50; vorher je Gerät `sf.sw.becken`, das als Rückfall bleibt), Anfänger-Modus
  (Schalter), Stile neben Kraul (Rücken, Brust; Kraul immer; Standard Rücken wie bisher; Delfin plant die Seite nicht) → schwimmeinheit-1.2: je Woche ein gewählter Stil
  (abwechselnd) als eigener Teil am Ende des Ein- und Ausschwimmens, ganze Bahnen, auf der Uhr mit diesem Stil (garmin-senden-1.2). Je Einheit die Bahnlänge auf
  der Einheit-Seite (einheit-felder-1.1 `pool`). Vorbelegt am 17.11.2026 aus Silas' Enduco-Einstellungen (Bildschirmfoto): 50 m, Kraul und Brust, alle vier Hilfsmittel.
- Nach dem Speichern rechnen Plan, Kalender und Heute neu (Ereignis «meinplan»); offene Garmin-Aufträge dieser und der nächsten Woche werden abgeglichen
  (`V66UI.auftraegeAbgleichen`). Nichts davon geht an Enduco. Regel ändern = Version in `V75.VERSIONS`, Wissen (Kapitel «planeinstellungen») und `tests/test_v75.cjs`.
- **Sportart (V8.4.1, sportart-1.0):** «Allgemein → Sportart»: Triathlon (Standard, wie bisher), «Nur Rad» oder «Nur Laufen» – ab der nächsten Woche. Nur Rad/Laufen: Stunden aus dem Training
  dieser Sportart («jetzt», Spitze, Basis-Fitness), Woche mit 3–6 Einheiten (Rad 3/4/5/6 unter 4/7/10 h bzw. ab 10 h, Laufen unter 3,5/5/7 h bzw. ab 7 h): Mo frei, Di Schlüssel des Modells, Do zweite
  Schlüsseleinheit ab 6 h Rad bzw. 4,5 h Laufen (`V64.SCHLUESSEL2`: polarisiert eine andere VO2max-Form, pyramidal Tempo, mit Laktat Schwelle bzw. Tempo, rennspezifisch VO2max), lange Einheit
  Sa (Rad) bzw. So (Laufen) mit 1,6- bzw. 1,4-mal dem Anteil einer lockeren (höchstens `V64.LANG`), lockere Rad 45–150 min, Laufen 30–75 min, nie länger als die lange; Erholungswoche Rad eine
  Schlüsseleinheit, Laufen alles locker; Aufbau-Grenze wie bisher; Rest gemeldet. Tests nur der Sportart (kein CSS-Test, kein Rad-Kurzcheck beim Laufen), kein Schwimmkurs, keine Koppelläufe. Alles
  eigene Festlegungen (Wissen, Kapitel «planeinstellungen»). Regel ändern = Version in `V64.VERSIONS`, Wissen und `tests/test_v64.cjs`, `tests/test_v75.cjs`, `tests/test_v62.cjs`.
- **Allgemein (V7.6.1, verfuegbarkeit-1.1, Vorbild «Allgemeine Planeinstellungen» von enduco, Texte eigen):** erste Seite der Folge (sechs Blätter: Allgemein → Laufen →
  Rad → Schwimmen → Krafttraining → Trainingsumfang). «Trainingsverfügbarkeit»: alle sieben Wochentage in einem Blatt (`V66UI.verfuegbarkeitWoche`, auch aus dem Tagesblatt
  «Trainingsverfügbarkeit der ganzen Woche»): Schalter Kein Training, Sportarten (mindestens eine), Zeit in 15-min-Schritten bis 10 h, ganz rechts «offen»; «Fertig» speichert
  je geänderten Wochentag «vf-wt-N» (offen mit allen Sportarten = entfernt), die laufende Woche wird vorher einmal festgehalten, danach wie im Tagesblatt «Anpassen»,
  «Neu berechnen» oder «Nur speichern» (**seit V9.2** ersetzt durch «Woche einstellen», aus den Planeinstellungen mit «jede Woche so» vorgewählt – siehe «Umplanen» unten). «Tage für lange Einheiten» (`pe-lang`, ab der nächsten Woche): Empfehlung beim Verteilen (+80 am gewählten Tag, −20 an anderen);
  eine lange Einheit verlässt ihren Tag nur, wenn ein gewählter Tag Sportart, Zeit und keine harte Einheit an Land hat, sonst bleibt sie und die Woche meldet es; hart und
  lang an Land am selben Tag −120 (bis 1.0 −40). Verschieben trägt einen Grund (Verfügbarkeit, Tag für lange Einheiten, Tag nach dem Krafttraining).
  **verfuegbarkeit-1.2 (V8.1, Silas am 18.11.2026: «entscheide, was trainingstechnisch mehr Sinn macht»):** harte Einheiten an Land (Rad, Laufen) nie an zwei Tagen
  hintereinander – beim Verteilen −100 je Seite (Wasser derselben Sportart −20), danach wird eine von zwei benachbarten harten Einheiten auf einen Tag ohne harte oder lange
  Einheit an Land daneben verschoben (Grund «nicht zwei harte Tage hintereinander»); geht das nicht, meldet es die Woche. kraft-plan-1.2: braucht der automatische Krafttag
  ein Neuverteilen, das zwei harte Tage hintereinander ergäbe, nimmt die Seite einen Tag, an dem das Krafttraining ohne Verschieben passt.
  **tausch-1.0 (V9.40.0, Silas am 3.12.2026: «plane dies so, dass es Sinn macht»):** findet das Verschieben einer einzelnen harten Einheit keinen Tag (Kurstag, Tag nur für eine Sportart,
  lange Einheiten am Wochenende), tauschen zwei Einheiten derselben Sportart an Land ihre Tage – Schlüsseleinheit gegen eine lockere, auch zwei Tausche zugleich (Rad und Laufen); jeder neue Tag
  gilt wie beim Verschieben (`passtNach`), gewählt wird der Tausch mit den wenigsten harten Tagen nebeneinander, dann dem besten Wochenwert, dann weniger Tauschen; wird es nicht besser, bleibt es
  und die Woche meldet es wie bisher. Nur Vorschlags-Einheiten (nie eigene, Tests, lange, feste oder gesperrte Tage) und nur Tage nach `opt.heute` (heute und früher bleibt, wie es war – Training
  und Garmin-Auftrag stehen dort schon). Meldung je Verschiebung «getauscht – nicht zwei harte Tage hintereinander», `protokoll.tausch`. Regel ändern = `V66.VERSIONS.tausch`, Wissen (Kapitel «modelle»), `tests/test_v9400.cjs`.
  **Übernommen am 17.11.2026 aus Silas' Enduco-Einstellungen (Bildschirmfotos) und seiner Nachricht:** Mo kein Training, Di nur Schwimmen (Schwimmkurs bis Dezember), Mi–Fr 2:45 h,
  Sa und So 5:00 h; lange Ausfahrt Sa/So, langer Lauf Do (wie Enduco); Krafttraining automatisch ohne Do. **Seit 17.11.2026 (V7.6.2, Silas: «offene Punkte bereinigen»):** Di 2:45 h
  mit allen Sportarten und «An Kurstagen nur Schwimmen» (kurs-1.0; letzter Kurstag am 18.11.2026 von Silas genannt und eingetragen, nur verschlüsselt; danach gilt der
  Dienstag ohne weiteres Zutun wieder für alle Sportarten); langer Lauf So (am Do war neben Rad-Schlüssel und CSS kein Platz, die Woche meldete es jede Woche).
- **Krafttraining (V7.6, kraft-plan-1.1, Etappe 7; Regeln von Silas am 17.11.2026 freigegeben):** Seite zwischen Schwimmen und Trainingsumfang, Blatt `V75UI.kraft` (auch aus
  dem Tagesblatt und der Einheit-Seite): an/aus, Tag «Automatisch» (mögliche Tage; Silas: alle ausser Do, dort schliesst der Kraftraum früh) oder «Fester Tag» (Wochentag),
  Uhrzeit (oder ohne), Dauer 15–180 min (Standard 1:30 h), Notiz für die Übungen (die Seite plant keine Übungen). Gilt ab der Woche nach dem Speichern (`vorher` hält die
  laufende Woche fest). Einheit «Krafttraining» (`kraft_plan`, `kraft_auto`) im Wochenvorschlag: nicht in den Wochenstunden, nicht in TL ≈, Fitness, Form und Ampel-Last
  (pmc-2.1), nicht an Garmin; belegt beim Verteilen seine Zeit. **Regeln:** (1) am Tag danach keine harte Rad- oder Laufeinheit (umziehen, sonst locker, gemeldet); (2) am
  Krafttag darf eine harte Einheit bleiben (Kraft danach, Hinweis unter 6 h Abstand), eine lockere Einheit an Land aus dem Vorschlag höchstens 60 min (`V76.abstimmen`, nach
  dem Verteilen), lange Einheit nur Hinweis; (3) belegt Zeit, zählt nicht; (4) nicht am Test- und am Vortag (fest: einen Tag früher, sonst fällt es aus); (5) keine Kraft in
  Rennwochen, im Taper des A-Rennens nur 7–10 Tage davor mit zwei Dritteln; (6) Erholungswoche zwei Drittel; (7) «vorsichtig»: bleibt (die Ampel holt am Tag danach keine
  harte Rad- oder Laufeinheit nach); (8) sRPE = RPE × Minuten als eigene Zahl; (9) nicht an Garmin. **Automatisch:** jeder mögliche Tag (nicht «Kein Training», nicht gesperrt,
  nicht test-nah, im Taper nur im Fenster) wird an der schon verteilten Woche bewertet (`V76.bewerten`, eigene Gewichte: Tag danach hart an Land −100, lang −10; am Tag lang
  −50, hart −5, locker bis 60 min +10, länger −20; Zeit reicht nicht −30 und −5 je 15 min, höchstens −80); passt es dort (`V76.passt`), bleibt die Woche, sonst neu verteilt.
  Aufgezeichnete Garmin-Krafteinheiten (Typ «Krafttraining»/«Strength») zählen seit pmc-2.1 nicht mehr in Fitness und Form; sie stehen in «Diese Woche» und in der
  Wochenauswertung als eigene Zeile. «Nur diese Woche» auf der Einheit-Seite: in kommenden Wochen, deren Tage dem Vorschlag folgen, als Ausnahme «pe-kraft-<Montag>»; in der
  laufenden Woche und an gespeicherten Tagen über Mein Plan (verschieben, entfernen). Regel ändern = Version in `V76.VERSIONS`, Wissen (Kapitel «kraft») und `tests/test_v76.cjs`.

## Täglicher Coach (V8.3, tagescoach-1.0, Masterprompt V8 Abschnitte 2, 9, 10; von Silas am 18.11.2026 freigegeben)
- Der Coach rechnet bei jedem Zeichnen neu (nach Morgen-Update, Check-in, neuer Einheit, geänderter Verfügbarkeit) über gestern bis sechs Tage voraus, wie es gilt
  (`V64UI.kontextFuer`: Mein Plan mit Verteilung, Kraft, Aktivitäten draussen und Ampel-Schicht). Vier Prüfungen (eigene Festlegungen, Wissen Kapitel «coach»):
  **morgen** (einzelner Morgen: HRV ≥ 10 % bzw. 2 × tägliche Schwankung tiefer UND Ruhepuls ≥ 5 bzw. 2 × höher als die 7 Tage davor, oder einer allein stark 20 %/8 bzw. 3 ×;
  nur solange die Ampel nicht «vorsichtig» zeigt) → harte Einheit an Land heute oder morgen; **last** (gestern oder heute ≥ 1,3 × und +15 über TL ≈ oder hart nach Puls, wo locker
  geplant; ohne Pulsverteilung Last ≥ 75 je Stunde) → harte Einheit an Land am Tag danach; **zeit** (festgehaltener Tag über der Verfügbarkeit + 5 min) → Kurzfassung derselben
  Sportart (längste bewegliche Einheit gekürzt, sonst locker; übrige bewegliche weg; feste – gesperrt, Test, Kurs, Kraft, draussen – bleiben, füllen sie die Zeit: nur Hinweis);
  **nachholen** (ampel-plan-1.2) → Schlüsseleinheit an Stelle der lockeren am vorgeschlagenen Tag. Optionen: tauschen (mit der lockeren derselben Sportart an einem späteren Tag
  der Woche, Regeln wie das Nachholen der Ampel), locker (`V74.locker`), kurz, nachholen.
- Nie: gesperrte Tage oder Einheiten, Tests, Rennen, Schwimmkurs, vergangene Tage, heute schon absolvierte Sportart; nie härter oder länger als Mein Plan. Abgelehnte und
  zurückgeholte Vorschläge (gleiche ID) kommen nicht wieder. Annehmen = `V66UI.aendernFolge` (Mein Plan, offene Garmin-Aufträge nachgeführt) + Entscheid; Rückgängig = Rückweg,
  solange kein betroffener Tag vorbei ist. Geänderte Einheiten tragen «Coach» (Tagesblatt, Heute, Kalender).
- **coach-einfach-1.0 (V9.5.2, Silas 23.11.: «möglichst einfach aussehen und einfach handhaben»):** Die Karte auf Heute erscheint nur, wenn es etwas zu entscheiden gibt; je Vorschlag Titel,
  der erste Grund, was sich ändert, Knöpfe. Keine Liste «Angenommen», kein «Geprüft», kein Erklärtext, kein Probelauf-Hinweis; nach «Annehmen» eine Zeile mit «Rückgängig» (`V83UI.zuletzt`,
  bis zum nächsten Laden). Das Tagesblatt zeigt die Vorschläge des Tages wie bisher.
- Probelauf bis `config.enduco_bis` (2026-11-30, Silas trainiert bis Ende November mit Enduco): Hinweis auf der Karte; danach gilt nur noch Mein Plan. Selbst handelt der Coach
  nicht – Automatik erst nach Silas' Okay und nur in Grenzen, die er setzt. Regel ändern = Version in `V83.VERSIONS`, Wissen (Kapitel «coach») und `tests/test_v83.cjs`.
- **tagescoach-1.1 (V8.4, Silas am 18.11.2026: «lange Einheiten, wenn die Verfügbarkeit reicht – mit der Laufentwicklung aufpassen», «eine Verletzung, die die Laufkilometer
  bremst», «Folgewochen dürfen angepasst werden»):** drei neue Anlässe (`V83.ANLASS`): **ausgefallen** (Schlüsseleinheit von gestern ohne Aktivität derselben Sportart →
  an Stelle einer lockeren an einem der nächsten Tage, auch nächste Woche, nie in Erholungs-, Taper- oder Rennwoche, keine harte derselben Sportart innert 2 Tagen);
  **umfang** (`V83.UMFANG`: ab 20 fehlenden Minuten einer Sportart in der laufenden Woche eine kommende lockere oder lange Einheit verlängern, höchstens um das Fehlende, die
  Hälfte ihrer Dauer, die Verfügbarkeit, `V64.LANG` der Phase und beim Laufen die Aufbau-Grenze mit Distanz ≈ aus `V64.kmSchaetzung`; ohne Distanz kein längerer Lauf;
  Nachgeholtes zählt nicht doppelt) – damit ist «nie länger als Mein Plan» je Einheit aufgehoben, die Woche bleibt bei Mein Plan; **schmerz** (`V83.SCHMERZ`: Schmerzen an
  Beinen oder Füssen im Check-in von heute → leicht: Läufe der nächsten 3 Tage locker und 70 %; deutlich: heute und morgen weglassen oder Rad locker statt Laufen; an 3 der
  letzten 5 Tage die ganze Woche mit Rat zur Abklärung). Tauschen und Nachholen auch in die nächste Woche (`entfernen` + `hinzufuegen` statt `verschieben`); die Seite prüft
  erst alle betroffenen Wochen (`V66UI.aendernFolge(mo, aktionen, { trocken: true })`) und speichert dann je Woche (`V83UI` `anwenden`), Rückgängig ebenso.

- **tagescoach-1.2 (V9.99.27, Silas am 11.12.2026: «was passiert, wenn ich überziehe oder an einem trainingsfreien Tag trainiere?»):** Der Coach hatte nur eine Frage für *härter* als geplant (**last**, nächster harter Tag; gilt auch an einem freien Tag, wenn die Einheit nach Puls hart war) und eine für *zu wenig* Umfang (**umfang**). Mehr Umfang als geplant, auch an einem freien Tag, blieb ohne Reaktion; eine überzogene Woche liess das Wochenende unverändert. Neu **ueberschuss** (`V83.UEBERSCHUSS = { min_plus: 45, faktor: 1.25, anteil: 0.5, max_anteil: 0.3, min_minus: 15, min_rest: 45 }`, Art `kuerzen`, Aktion `dauer`): Hat eine Sportart in der laufenden Woche bisher (Montag bis gestern, `L.woche`) ≥ 45 min und ≥ 25 % mehr als Mein Plan (ohne Plan der Sportart: ≥ 45 min), fragt der Coach, die längste kommende lockere oder lange Einheit derselben Sportart zu kürzen – um etwa die Hälfte des Mehr, höchstens 30 % der Einheit (mindestens 15 min), nie unter 45 min oder der Mindestdauer ihrer Vorlage (lange Ausfahrt: 90 min). Nie hart, fest (Test, Kurs, Kraft, draussen, gesperrt), nie von der Ampel geändert, nie die heute schon gemachte Sportart; am Montag und bei Krankheitszeichen keine Frage (`WB` ist dann leer). Angenommene Kürzungen dieser Woche (`e.anlass === "ueberschuss"`, `e.woche`) zählen mit (Ziel = Hälfte des Mehr insgesamt), damit nicht jeden Tag die nächste Einheit drankommt. Immer als Frage (`V83.AUTO` ist leer). Die nächste Woche bleibt, wie sie ist: Sie rechnet von der Basis am Wochenstart (`V75.basisDaten`), nicht von der einen Woche. Prüfung: `tests/test_v83.cjs` (Test «ueberschuss»), `tools/tagescoach.py` (ID und Art), `tests/test_v99927.cjs`.
- **tagescoach-1.3 (V9.99.29, anpassung-genau-1.0, coach-garmin-1.0; Silas am 11.12.2026):** Jede Option trägt abgeleitet `detail` = [{ was «Neu»/«Vorher»/«Entfällt»/«Verschoben», date, titel, ziele: [«Z2: 5:10–5:37/km · Puls 142–152»] }] (`V83.beschreibe`, Ziele über `V64.ziele` aus dem aktiven Zonenprofil, höchstens 3 Abschnitte; ohne Zonenprofil leer; nicht im Entscheid gespeichert). Die Karte zeigt es unter dem Titel; die zweite Option steht sichtbar unter «Oder:». Garmin: Betrifft die angenommene (oder zurückgeholte) Änderung eine Einheit von heute, ruft `V83UI` danach `V66UI.heuteNachfuehren(heute)`: ist eine heute gesendete Einheit «geändert» (`V66.garminStand`) oder nicht mehr im Plan, entsteht ein Auftrag «heute» (`garminAuftragSpeichern`, wie «Heute senden»); das Tag-Update (stündlich um :15) sendet neu, trägt die alte Fassung aus und löscht sie (`garmin_senden.py plan --heute`). Nichts auf der Uhr → kein Auftrag. Nur bis 22:30, nie im Bearbeiten-Modus. Das Annehmen auf der Seite ist das Ja.
- **anpassung-bild-1.0 (V9.99.30; Silas am 11.12.2026, wie enduco «Überprüfen»):** Die Karte zeigt jede Änderung als Zeile (Symbol, Titel, Tag und Dauer, Profil-Bild `V6.profilSVG(V64UI.profil(e, skalen))`), gruppiert in «Hinzugefügt», «Getauscht» (alt durchgestrichen, Tauschzeichen, neu), «Geändert» (Tag oder Dauer in Grün), «Entfällt»; dazu eine kleine Zeile mit dem ersten Ziel in Zahlen. Option 2 hinter «Oder: …» (`<details class="co-oder">`). `V83.beschreibe` trägt dafür `k`, `aktion`, `sport`, `name`, `min`, `nach`, `e` (abgeleitet, nie gespeichert).
- **ergebnis-bild-1.0 (V9.99.32; Silas am 11.12.2026: «weniger Text, grafisch»):** Das Ergebnisblatt nach einer Änderung an der Woche (✨ Anpassen, Verschieben, Kürzen, Ersetzen …) zeigt dieselbe Bild-Darstellung wie die Coach-Karte (`V83UI.bildHTML`): Zeilen mit Symbol, Titel, Tag, Dauer und Profil-Bild, gruppiert in «Hinzugefügt», «Getauscht», «Geändert» (Tag oder Dauer in Grün), «Entfällt»; ein kurzer Grund steht als kleine Zeile (Verfügbarkeit, Test, «Die Zeit war da»). Die Einträge liefert `V92.bild` aus demselben Vergleich wie die Textzeilen (`V92.diff`), `berichtBauen` legt sie als `B.detail` ab; Bestätigungen und Änderungen der Woche danach bleiben als Text (`B.rest`). Ohne Einträge zeigt das Blatt wie bisher die Textliste. Kalender-Bericht und Tagesblatt bleiben Text.

## Modell «Automatisch» (V8.5, automatisch-1.0, Masterprompt V8 Abschnitt 6; von Silas am 18.11.2026 freigegeben)
- Sechstes Modell unter Plan → Trainingsmodell; der Standard bleibt «kombiniert» (Silas' Wahl), «Automatisch» gilt erst, wenn er es übernimmt. Startet wie «kombiniert» (polarisiert bis
  zum Wechsel, danach rennspezifisch; der Wechsel ist wählbar wie dort) und entscheidet je Woche, jede Wahl mit Grund (Box `#mo-auto`, auch als Vorschau bei anderem Modell):
  **Verteilung** (nur in polarisierten Wochen): pyramidal (Rad Schwelle statt VO2max, Laufen bleibt), wenn «Verteilung und Entwicklung» klar zeigt, dass mehr Anteil hart mit schlechterer
  oder mehr Anteil mittel mit besserer Rad-Effizienz im Block danach einherging (verteilung-1.1: mindestens 3 der 4 Einteilungen der Blöcke); gewechselt wird nur zu Beginn eines Blocks
  (Daten bis zum Sonntag davor, `V85.stichtag`). **Harte Einheiten an Land:** höchstens die Vorlage (Triathlon zwei, Erholungswoche eine, Rennwoche keine; nur Rad/Laufen wie
  sportart-1.0); eine weniger, wenn an mindestens 3 der 7 Tage vor dem Montag die Ampel «vorsichtig» oder krank zeigte, der Trainingsstatus am Montag ab 1,5 liegt, Wochen mit so vielen
  harten Einheiten bei ihm mit schlechterer Erholung einhergingen («Was du bisher verträgst», `dim.harte.ab`) oder die Woche (Triathlon) unter 5 h hat. Dann wird der harte Lauf locker
  (gleiche Dauer), das Rad bleibt; nur Rad/Laufen: keine zweite Schlüsseleinheit. Erholungswoche, Taper und Rennwoche wie die Vorlage. Kommende Wochen: Ermüdung «zeigt sich am Montag».
- Nie mehr als die Vorlage, nie mehr Stunden: gute Erholung macht nichts härter (Test C3). Intensität je Sportart und Mein Plan gelten weiter; gespeicherte Wochen behalten ihre Einheiten.
  Vergangene Wochen (Vergleich) mit ihrem eigenen Stichtag. Grenzen und Reihenfolge sind eigene Festlegungen (Wissen, Kapitel «modelle»). Nichts davon geht an Garmin oder Enduco,
  ausser über die gewohnten Aufträge. Am 19.11.2026 mit echten Daten geprüft (Ergebnis nur im Chat). Regel ändern = Version in `V85.VERSIONS`, Wissen und
  `tests/test_v85.cjs`, `tests/test_v80.cjs`.

## Verpflegung je Einheit (V8.1.1, verpflegung-1.0, Silas' Wunsch vom 18.11.2026; 1.1 = V8.1.2 nur seine Produktgruppen; 2.0 = V8.4 kurz und bündig)
- **verpflegung-2.0 (Silas am 18.11.2026: «zu kompliziert, so füll ich das nie aus – Vorschlag g/h, ich entscheide, wie ich sie aufnehme; kurz und bündig»):** auf der Einheit-Seite
  nur noch g/h gross, Menge für die Einheit, «ab Minute 20, dann alle 20–30 min», je eine Zeile «Vorher» (lange oder harte Einheit) und «Nachher» (nur rasch auffüllen vor der
  nächsten harten oder langen Einheit in weniger als 8 h); keine Produkte, kein Zeitplan, keine Packliste in der Oberfläche (`VP.knapp`; die Produktlogik bleibt im Modul für
  den Vergleich, wird aber nicht gezeigt). Über 60 g/h kein Deckel mehr, nur der Hinweis «Glukose und Fruktose zusammen». «Anpassen»: g/h dieser Einheit, «Diesmal ohne» und die
  Stufe ab 2,5 h (`pe-verpflegung` `max_g_h`). Die Absätze unten zu Produkten gelten nur noch für die Rechnung im Hintergrund.
- Je Einheit aus Mein Plan eine Empfehlung vorher · während · nachher (`VP.plan`), nur mit Silas' eigenen Produkten: eigene Lebensmittel aus Garmin Connect
  (`garmin_lebensmittel`, Nacht-Update) und die Fueling-Vorlagen. Nährwerte nur wie dort eingetragen, nie geschätzt oder ergänzt; ohne passende Produkte nur Gramm
  Kohlenhydrate. Welche Produkte wofür (unterwegs, vorher, nachher) und welche aus Glukose und Fruktose sind, wählt Silas auf der Seite («Produkte für die Verpflegung»);
  **verpflegung-1.1 (Silas am 18.11.2026: «nicht zu viele Lebensmittel»):** ohne Wahl nur seine Gruppen (`VP.GRUPPEN`, `VP.imSet`): unterwegs Gels, Fruchtgummi
  (Art «gummi», z. B. Haribo), Kohlenhydrat-Getränke und Bananen; vorher Banane, Hafer-Riegel und Hafer-Getränk (Art «hafer», z. B. Instant Oats, als Beispiel für die
  Mahlzeit); nachher Whey und Hafer (Beispiel zum Auffüllen); andere eigene Lebensmittel (Apfel, Honig …) nur mit eigener Auswahl; was im Fueling-Protokoll vorkommt zuerst.
  Während höchstens zwei Produktarten je Einheit, Frucht nach Gewicht höchstens 200 g; Wanderung, Skitour, Langlauf (Sport «wandern»/«ski», nicht Traillauf) zuerst
  Riegel, dann Fruchtgummi bzw. Gel, und höchstens 30 g/h in Z1 bzw. 45 g/h in Z2 (eigene Festlegungen, niedrige Intensität).
- **Was er genommen hat:** Silas trägt es nach der Einheit über Claude ins Garmin-Ernährungsprotokoll ein – im Chat mit `log_custom_food` (food_id und serving_id
  aus `get_custom_foods`, `meal_time` = Uhrzeit der Einnahme während der Aktivität); das Nacht-Update ordnet es zu (fueling-garmin-1.0, «fg-…»). Oder als Notiz an der
  Garmin-Aktivität (notizen-1.0, Vorschau «fn-…», auf der Seite einmal bestätigen). Ein neues Produkt (z. B. Haribo) nur mit den Werten vom Etikett als eigenes
  Lebensmittel anlegen und nur mit seinem Okay; nie Nährwerte schätzen.
- Während (Richtwerte Jeukendrup 2014, Thomas et al. 2016): unter 75 min nichts (hart ab 45 min: eine kleine Portion in der ersten Pause ab Minute 20, «oder nichts»),
  75 bis unter 120 min 30 g/h (hart 45 g/h), 120 bis unter 150 min 60 g/h, ab 150 min seine Stufe (Standard 60, 30–120 einstellbar; über 60 nur mit Produkten aus Glukose und Fruktose);
  Schwimmen, Krafttraining, Mobility nichts; Tests «wie beim letzten Test». Zeitpunkte ab Minute 20 gleichmässig bis 10 min vor Schluss, nie in harten Abschnitten.
  Vorher Mahlzeit 1–4 h (≈ 1 g/kg je Stunde Abstand) und Snack 30–60 min; nachher Protein 0,25 g/kg (20–40 g, Jäger et al. 2017), rasch Kohlenhydrate (1–1,2 g/kg)
  nur, wenn die nächste harte oder lange Einheit in weniger als 8 h kommt. Alles Weitere sind eigene Festlegungen (Wissen, Kapitel «verpflegung»).
- Anpassen je Einheit («Verpflegung anpassen»: g/h, Produktart, ohne Verpflegung) gilt nur für diese Einheit. «Nach dem Training» fragt ab 60 min Magen und Energie
  (nachher-1.1); daraus und aus dem Fueling-Protokoll der Abgleich geplant gegen genommen und der Vorschlag fürs Darmtraining (+10 g/h nach dreimal ohne Beschwerden,
  −10 nach zweimal starken; nur Vorschlag, die Stufe ändert nur Silas).
- Nichts davon geht an Garmin oder Enduco; Lebensmittel in Garmin werden nur gelesen. Regel ändern = Version in `VP.VERSIONS`, Wissen (Kapitel «verpflegung») und
  `tests/test_verpflegung.cjs` nachführen.

## Aktivitäten draussen (V7.7, aktivitaet-plan-1.0, Etappe 4 Teil 1; Vorschlag vom 17.11.2026, von Silas am 18.11.2026 bestätigt, Ersatz «nur Rad» von Claude entschieden)
- Skitour, Wandern, Langlauf und Traillauf im Voraus planen (Tagesblatt → «Training planen» → «Draussen – blockiert den Tag», Blatt `V77UI.blatt`): Dauer 1–10 h in
  15-min-Schritten, Z1 oder Z2 nach Puls (Pulszonen vom Laufen, wie Wandern in `V6.SKALA`), Uhrzeit und Notiz optional; ein Eintrag je Tag. Der Rest von Etappe 4 (Kalender,
  Zyklus, Bearbeiten, Tagesblatt wie enduco) erst nach Silas' Okay.
- Wirkung (eigene Festlegungen, Wissen Kapitel «draussen»): der Tag gehört der Aktivität (`V66.verteilen` `aktTag`: keine andere Einheit des Vorschlags), ab 2 h am Vortag
  und am Tag danach keine harte Rad- oder Laufeinheit (wie nach dem Krafttraining, sonst locker, gemeldet). Ersatz: Skitour, Langlauf, Wandern ersetzen Rad-Stunden, Traillauf
  Lauf-Stunden (Laufen sonst unberührt – für das Hauptrennen am spezifischsten, Aufbau am heikelsten); Z2 ganz, Z1 halb; ab 2 h zuerst die lange Einheit, dann lockere (die nächste
  zuerst), unter 2 h umgekehrt; Schlüssel, Tests, eigene und gesperrte Einheiten nie; Rest kommt dazu (gemeldet). Tests am selben Tag oder am Tag danach nur gemeldet, nie
  verschoben. Krafttraining nicht am Tag der Aktivität (`V76.einplanen`), Nachholen der Ampel nicht dort und (Rad, Laufen) nicht daneben (`V74.woche`).
- Ungespeicherte Wochen rechnen die Aktivität von selbst ein (`V64UI` kontext `mitAkt`, vor dem Krafttraining und dem Verteilen; vergangene Wochen nicht). Gespeicherte Wochen
  (`ganz`): beim Speichern `V66.aendern` «aktivitaet» (Einheit «akt-<Datum>» rein, Ersatz ab heute mit `schon` = was die bisherige Fassung schon ersetzt hat, dann «Anpassen»);
  entfernen = «aktivitaet_weg» (Ersetztes kommt mit «Neu berechnen» zurück).
- TL ≈ aus den eigenen Aktivitäten derselben Art (`V77.tlProStunde`: Median Last pro Stunde, zwei Jahre, mind. drei ab 1 h; Z1 × 0,8), sonst keine Zahl. Zählt in Fitness,
  Form und Ampel wie absolvierte Skitouren. Ampel «vorsichtig»: zwei Drittel (ab 90 min) und Z1 (`V74.locker`). Nie an Garmin (`V66.garminGrund`). Traillauf erhöht die
  Aufbau-Grenze im Voraus nicht (Distanz unbekannt), absolvierte Trailläufe zählen wie jeder Lauf. Kopfbilder: Skitour, Wandern; Langlauf mit dem Skitour-, Traillauf mit dem
  Wanderbild.
- **Zonen nach Puls prüfen (zonenpruefung-hf-1.0, Karte `#zp-card` unter Laktat):** bestätigte Kurzchecks mit Puls-Fenster ab 10 min (laktat-hf-1.0) und Pulsanstieg bis 5 %
  gegen LT1 ≈ = Basis + 0,5 mmol/l des letzten bestätigten Stufentests davor (Rad mit Rad, sonst Laufen): Puls in Z1–Z2 und Laktat deutlich darunter «passt», deutlich darüber
  «Z2 zu hoch», sonst «unklar» (deutlich = 2·√(σ₁² + σ₂²), σ = max(0,15; 7,5 %)); Puls über Z2 nicht beurteilt. Hinweis erst nach drei gleichen Urteilen in acht Wochen;
  Zonen ändern sich nie von selbst. Regel ändern = Version in `V77.VERSIONS`, Wissen (Kapitel «draussen») und `tests/test_v77.cjs`.

## Ampel passt das Training an (V7.4, ampel-plan-1.0, Etappe 6 des Auftrags V7.3, freigegeben am 17.11.2026)
- Entscheid je Tag aus der Ampel (readiness-2.2, `V74.entscheid`): «bereit», «normal», «nicht beurteilbar» = wie geplant; «vorsichtig» = keine harten und
  keine mittleren Abschnitte (Rad, Laufen, Schwimmen: lockere Einheit derselben Sportart, `V74.locker`; Renntempo fällt weg; Einheiten über 90 min oder
  der Art «lang» höchstens zwei Drittel; Tests werden locker und im Testkalender verschoben); Krankheitszeichen im Check-in = Ruhetag. Solange für heute
  weder Schlaf noch HRV der Nacht da sind, zählt nur der Check-in (Befinden «belastet» = vorsichtig). Gesperrte Einheiten und Tage bleiben unverändert
  (Hinweis), Schwimmkurs, Kraft und Mobility auch. Nie härter, nie länger, nie eine andere Sportart.
- Nachholen (`V74.woche`; **seit ampel-plan-1.2 (V8.3) nur als Vorschlag des Tagescoaches**, nie von selbst – angenommen über `V66.aendern` «ersetzen»): eine
  Schlüsseleinheit (Rad, Laufen, CSS; harte Bibliothek), die locker wurde, kommt am nächsten passenden kommenden Tag derselben Woche (Tage ohne Entscheid)
  an die Stelle einer lockeren Einheit derselben Sportart (Platz und Kennung der ersetzten Einheit, höchstens so lang, sonst die kurze Fassung): nicht
  neben einer harten Einheit an Land bzw. derselben Sportart, nicht an Test- oder Renntagen und deren Vortag, nicht an gesperrten Tagen, nur mit Zeit
  laut Verfügbarkeit, als Rad- oder Laufeinheit nicht am Tag nach einem Krafttraining (ampel-plan-1.1, V7.6.1), nie in Rennwochen und nie nach Krankheitszeichen.
  Ist der Nachhol-Tag selbst «vorsichtig», gilt dort wieder die lockere Einheit.
  Passt kein Tag, entfällt sie – gemeldet, nie still.
- Gespeichert wird nur der Entscheid je Tag (`ampel_anpassung`, von der Seite ohne Knopfdruck, wenn er sich ändert, und vom Morgen-Update); vergangene
  Tage gelten so, wie entschieden, heute live, kommende Tage ohne Entscheid. Die Schicht wird beim Zeichnen angewendet (`V64UI` kontext → `V74UI.anwenden`):
  Heute, Kalender, Tagesblatt, Einheit-Seite, TL ≈, Form und Plan-Übersicht rechnen mit dem, was galt; Mein Plan (`plan_woche`) bleibt unverändert,
  Änderungen gehen weiter über `V66.aendern`. Nachgeholte Einheiten sind auf der Einheit-Seite nur zu lesen.
- **checkin-anpassung-1.0 / ampel-plan-1.3 (V9.8, Silas 23.11.2026: «wie Enduco, mit Ausnahme»):** «vorsichtig» passt heute nicht mehr von selbst an, sondern
  schlägt vor: Karte «Heute lieber locker?» mit Grund (höchstens zwei Gründe der Ampel), «Ignorieren» / «Überprüfen» → Blatt «Geändert» (alte Einheit durchgestrichen, darunter die
  lockere) bzw. «Gestrichen» → «Akzeptieren». Bis zur Antwort bleibt Mein Plan, wie er ist (`V74.wirkung`: `offen`); «Akzeptieren» speichert `angenommen {an, am}` (und
  `trotzdem.an = false`), «Ignorieren» `trotzdem.an = true` – die Karte kommt an diesem Tag nicht wieder, eine Zeile «Doch anpassen» bleibt. Angewendet: kurzer Hinweis mit
  «Rückgängig». Ändert sich heute nichts (keine harte Einheit), gibt es keine Frage, nur eine Zeile. **Ausnahme:** Krankheitszeichen im Check-in machen den Tag wie bisher von
  selbst zum Ruhetag. Einträge vor ampel-plan-1.3 gelten, wie sie galten (Vergangenes bleibt). Das Morgen-Update ersetzt auf der Uhr bei «vorsichtig» erst nach «Akzeptieren»;
  wird später am Morgen akzeptiert, steht auf der Uhr noch die harte Fassung (Hinweis wie bei W1). Der Coach (tagescoach) bleibt eine eigene Karte; das Zusammenlegen beider
  Karten (Auftrag Punkt 6) ist zurückgestellt, die Coach-Karte ist seit V9.5.2 schlicht.
- «Trotzdem wie geplant» gilt je Tag (nur heute antippbar). Ab dem dritten Tag «vorsichtig» bzw. krank in Folge zeigt die Seite «Woche anpassen?»: Rest
  der Woche als Erholungswoche (V64-Vorschlag mit Erholung, 65 % der Stunden, nach der Verfügbarkeit verteilt; Aktion «erholung», eigenplan-1.2) – nur
  auf Knopfdruck, gesperrte Tage bleiben, nicht in Erholungs-, Taper- oder Rennwochen.
- Garmin: siehe «An Garmin senden» (lockere Fassung im Auftrag, Morgen-Update Schritt «Ampel»). Regel ändern = Version in `V74.VERSIONS`, Wissen (Kapitel
  «erholung») und `tests/test_v74.cjs` nachführen.


## Trainingsmodell, Woche nach Modell und Wissen (V6.4, Etappe 4)
- **Modelle `modell-1.0` (`V64.MODELLE`):** polarisiert (Schlüssel Rad 30/15, Laufen 4 × 4 min), pyramidal (Rad 3 × 15 min unter LT2, Laufen 4 × 4),
  Schwelle mit Laktat/norwegisch (Rad 5 × 8, Laufen 6 × 5 min unter LT2, Laktat nach der 2. und 4. Wiederholung; über dem eigenen LT2-Wert die
  nächste leichter – eigene Regel), rennspezifisch (Tempo Rad 2 × 20, Laufen 3 × 10 min, Renntempo in den langen Einheiten, Koppellauf Sa) und
  **kombiniert = Standard** (von Silas gewählt am 13.11.2026): polarisiert bis zum Wechsel (vorgegeben 1. Februar im Jahr des Hauptrennens,
  auf der Seite änderbar), ab der Woche des Wechsels rennspezifisch. Die Wahl kommt nur über «Direkt speichern» (`modell` → `plan_modell`).
- **Woche `wochenplan-1.2` (`V64.woche`, 1.1 = mit Aufbau-Grenze und Intensität je Sportart; 1.2 = Prüfung V6.4, siehe unten):** Mo frei · Di Laufen (Schlüssel) und Schwimmkurs · Mi Rad locker · Do Rad (Schlüssel) und CSS-Schwimmen ·
  Fr Laufen locker · Sa lange Ausfahrt (+ Koppel) · So langer Lauf (+ Schwimmen). Stunden aus saison-1.2 (`AN.saisonStunden`/`AN.saisonVorgaben`),
  seit V7.5 je Sportart aus basis-1.1 und steigerung-1.0 (`V75.rampe`, Planeinstellungen; `V64.woche` mit `aufteilung` je Woche),
  `aufteilung-1.0` Schwimmen 20 %, Rad 50 %, Laufen 30 % (eigene Festlegung, seit V7.5 das Ziel an der Spitze); Anzahl je Sportart nach Stunden (unter 7 h je 2 Rad/Lauf, 1 Schwimmen);
  längste Einheit je Phase begrenzt (`V64.LANG`), Rest wird gemeldet, nie still verteilt; mehr als geplant (Mindestdauern bei wenigen Stunden)
  ebenso. Erholungswoche: nur Rad-Schlüssel gekürzt, Laufen und Schwimmen locker. Taper: Schlüssel mit einem Drittel bis der Hälfte weniger
  Wiederholungen, Intensität bleibt. Rennwoche: 2 Tage vorher frei, Vortag Aktivierung, danach frei. Tests der Woche (Testkalender und
  Vorschläge, nicht erledigt) ersetzen die Einheit derselben Sportart, Kurzcheck in einer lockeren Ausfahrt (±2 Tage); vor einem Stufentest wird
  die Schlüsseleinheit derselben Sportart in den 3 Tagen davor locker. Sportart eines Tests über `V62.testSport` (fehlt `sport`: aus der Notiz).
  Ziele aus dem aktiven Zonenprofil (`V64.ziel`; Laufen Z1 «langsamer als»), ohne Profil bzw. CSS-Test
  nichts geraten. Renntempo = Rad 95–100 % der Leistung an LT1, Laufen bis 3 % langsamer als an LT1 (eigene Festlegung), zählt als locker.
- **Abwechslung `abwechslung-1.0` (V8.4, Masterprompt V8):** gleicher Reiz in anderer Form (`V64.FAMILIEN`): Rad VO2max 30/15 · 4 × 5 · 40/20, Laufen 4 × 4 · 5 × 3 · 30/30, Schwelle 3 × 15 ·
  4 × 10 · 3 × 12 min, Tempo Rad 2 × 20 · 3 × 15, Laufen 3 × 10 · 2 × 15 · 4 × 8 min, Schwimmen CSS 100/200/300 m (Pause 15/20/30 s, CSS-Strecke höchstens ≈ 1600 m, Anfänger-Modus bleibt bei 50 m).
  Die erste Form ist die Vergleichseinheit: jede dritte Woche ab der Woche vom 5.1.2026 (`V64.FORM_START`), sonst die anderen der Reihe nach; Schwelle mit Laktat bleibt immer gleich.
  Ähnliche Zeit im Bereich wie die Vergleichseinheit (Test in `tests/test_v64.cjs`); Varianten erben `V64.STUFE_BAUSTEIN` und `V64.ERSATZ`. Gilt nur für den Vorschlag; gespeicherte
  Wochen und Mein Plan behalten ihre Einheiten. Formen ausser 30/15, 4 × 5 und 4 × 4 und die Reihenfolge sind eigene Festlegungen (Wissen, Kapitel «intervalle»). Regel ändern = Version
  in `V64.VERSIONS`, Wissen und Tests nachführen.
- **Lauf-ABC `lauf-abc-1.0` (V8.4.1):** jeder harte Lauf (Schlüssel: VO2max, Tempo, Schwelle mit Laktat) mit Lauf-ABC nach 10 min Einlaufen – vor VO2max die Koordination (B), sonst
  die Beweglichkeit (A); Einheit gleich lang (Auslaufen kürzer, mind. 5 min, sonst höchstens 1 min länger). Nicht in Tests, lockeren, langen und Koppelläufen, nie beim Rad. Regel ändern =
  Version in `V64.VERSIONS`, Wissen (Kapitel «intervalle») und `tests/test_v64.cjs`.
- **Intensität je Sportart `intensitaet-1.1` (V6.4.2; 1.1 = Titel-Regel mit Neuro und locker, V6.4.3, Version nachgeführt in V6.4.4; `V64.kappen`, `V64.planStufe`):** je Sportart «nur locker», «bis Schwelle» (Tempo, knapp unter
  LT2, CSS; keine VO2max-Intervalle) oder «alles» (Standard). Gespeichert im Eintrag «modell» (`intensitaet` = {schwimm, rad, lauf}, `vi`;
  `merge_daily.modell_pruefen` lehnt unbekannte Sportarten oder Stufen ab). Der Vorschlag ersetzt eine Schlüsseleinheit über der Wahl durch die nächst
  leichtere derselben Sportart (`V64.ERSATZ`; locker mit gleicher Dauer) und verschiebt nichts auf eine andere Sportart; die Prüfung der Verteilung
  ist dann «nicht beurteilt» mit Grund. Enduco-Plan nur geprüft: Stufe aus den Zielen der Schritte, ohne Ziele aus dem Titel («laut Titel»).
- **Aufbau-Check `aufbau-1.1` (V6.4.2; 1.1 V6.4.4: Laufpause und Nachprüfung, siehe Ende; `V64.aufbau`, Karte `#ab-card` unter Plan):** jeder Lauf (0,5–100 km) gegen den längsten Lauf der 30 Tage
  davor (frühere am selben Tag zählen), Klassen nach Frandsen et al. 2025 (bis 10 %, 10–30, 30–100, über 100 %; Raten 1,64/1,52/2,28 nur als
  Beobachtung), Grenze für den nächsten Lauf = 10 % über dem längsten der 30 Tage (auf 0,1 km abgerundet, nur absolvierte Läufe), wann der
  Referenzlauf wegfällt, geplante Enduco-Läufe (Distanz aus Pace-Zielen geschätzt, offene Schritte = «mind.»), Wochen-km Laufen, Schwimm-Meter,
  Rad-Stunden (12 Wochen). Schwimmen und Rad ohne Grenze (keine geprüfte). Der Wochenvorschlag kürzt den langen und den lockeren Lauf unter die
  Grenze (Distanz aus dem Zonenprofil, Z1 mit dem langsamen Rand von Z2; nach dem Kürzen nachgeprüft, liegt auch die Untergrenze von 20 min darüber,
  ausdrücklich gemeldet), übrige Läufe nur als Hinweis; ohne Lauf-Pace-Zonen keine Begrenzung. aufbau-1.1: kein Lauf in den 30 Tagen davor (Pause) →
  langer und lockerer Lauf höchstens 30 min locker (`V64.PAUSE_MIN`, eigene Festlegung), harte Läufe gemeldet; ohne Läufe in den Daten nichts begrenzt. **aufbau-1.2 (V7.6.2):**
  für Wochen weiter voraus zählen die geplanten Läufe der Wochen dazwischen (Mein Plan bzw. Vorschlag, Distanz ≈ aus dem Zonenprofil, `r.geplant`, bis zum Vortag) – sonst
  sah eine Woche ab etwa vier Wochen voraus wie nach einer Laufpause aus (offener Punkt 96).
- **Vergleich mit Enduco `vergleich-1.4` (V6.4.3; 1.1 V6.4.4; 1.2 V6.5 Wahl je Tag, siehe Ende; 1.3 V6.6: bearbeitete Woche aus Mein Plan; 1.4 V6.6:
  selbst gesendete Workouts «IN · …» und eingeplante Bibliothek sind nie Enduco; `V64.vergleich`, `V64.enducoAusUhr`, `V64.stand`, `V64.wahlAuswerten`):** Woche nach Modell wählbar «Letzte · Diese Woche · Nächste»,
  ältere über die Karte `#vg-card` (letzte 8 Wochen). Vergangene Wochen nachgerechnet, wie die Seite am Montag geplant hätte (`V64.stand`: Saison ab
  jener Woche, Stunden aus den 8 abgeschlossenen Wochen davor – von Hand gesetzte nur, wenn sie vor dem Montag gespeichert wurden –, CSS, Läufe und
  Aufbau-Grenze bis zum Sonntag davor, Tests der Woche auch wenn inzwischen erledigt; Modell, Intensität je Sportart und Zonenprofil von heute,
  gekennzeichnet). Enduco = Garmin-Kalender, dazu Workouts auf der Uhr (`wk`), wo am selben Tag für dieselbe Sportart nichts im Kalender stand (ohne
  Tests; ein verschobenes Workout – gleicher Titel ±2 Tage im Kalender, dort nicht gelaufen – zählt nur einmal; Dauer = Plandauer `wk.plan_s`, ohne sie
  «ohne Dauer», nie die gelaufene Zeit); Zwift ohne Uhr-Workout und ausgelassene Einheiten fehlen. Fenster: vergangene Wochen ganz, sonst Pläne bis zum letzten Enduco-Tag, Absolviertes bis gestern.
  Vergleich je Sportart (Stunden, Anzahl), Stufen (hart, Tempo/Schwelle), längste Einheiten, freie Tage, Unterschiede in Worten; «näher an» =
  kleinere Summe der Stunden-Abweichungen je Sportart (±15 min = «ähnlich»), nur bei Abdeckung ≥ 60 % (absolvierte Einheiten mit Enduco-Eintrag
  derselben Sportart am selben Tag), sonst kein Urteil; Sportarten mit Enduco-Einheiten ohne Dauer zählen dafür auf keiner Seite (sind sie mehr als
  die Hälfte des Absolvierten: kein Urteil). Titel-Regel: VO2max/anaerob/Sprint/Neuro = hart, Schwelle/Tempo/Sweet Spot/CSS/Über-Unter =
  Schwelle, Fatmax/Grundlage/locker = locker, sonst offen. Welcher Plan besser ist, sagt der Vergleich nicht (Kapitel «vergleich»).
  **Wahl je Tag `planwahl-1.0` (V6.5):** «Ich folge» Enduco · Vorschlag · frei je Tag (nicht an Renntagen, nur an Tagen mit Einheiten in einem der
  Pläne), gespeichert über «Direkt speichern» (`planwahl` → `plan_wahl`); für abgeschlossene Tage mit Enduco oder Vorschlag die Abweichung des
  Absolvierten vom gewählten Plan (Minuten je Sportart als Betrag), ohne Tage mit Enduco-Einheiten ohne Dauer; «frei» wird gezählt, nie mit einem
  leeren Plan verglichen. Die Wahl ändert nichts in Enduco oder Garmin.
- **Saison `saison-1.2` (V6.4.3/V6.4.4):** «jetzt» = Median der 8 abgeschlossenen Wochen vor der laufenden (die laufende zählt nicht mit; 1.2: jede
  Woche zählt, auch ohne Schwimmen/Rad/Laufen mit 0 h – nach einer Pause beginnt der Vorschlag tiefer; Wochen vor der ersten Aktivität nicht),
  «Spitze» aus den 52 Wochen davor. 1.2: auch der 3:1-Rhythmus ist fest am Hauptrennen verankert (rückwärts ab der Woche vor dem Taper jede 4. Woche
  Erholung; B-Rennen: Mini-Taper, Woche danach Erholung, Rhythmus-Erholung direkt davor oder 1–2 Wochen nach dieser entfällt) – unabhängig vom
  Rechentag. `AN.saison(...).wochen` ab der laufenden Woche, `alle`/`ab` mit der laufenden Phase ab ihrem Beginn (`phaseNr`/`phaseN` = Woche x von y;
  Grundlage ohne festen Beginn). Nur kommende Rennen können Hauptrennen sein.
- **Verteilung `tid-1.0`:** locker (Z1–Z2, Renntempo) · mittel (Z3) · hart (Z4–Z5); Muster nach Treff et al. 2019 (PI > 2,00 = polarisiert, ohne
  Mitte nicht berechenbar), Abgleich mit dem Modell (`V64.pruefen`; Erholung/Taper «nur locker» ok, Rennwoche nicht beurteilt). Vorschlag und
  Enduco-Plan (Workout-Schritte, profil-1.0) nach den Zielen der Abschnitte, Absolviertes nach Puls (letzte 4 Wochen, `FK.zoneSummary`).
- **Wissen `wissen-1.33` (`js/wissen.js`; 1.33 = V8.5 Modell «Automatisch» im Kapitel «modelle», verteilung-1.1 im Kapitel «reaktionen»; 1.32 = V8.4.1 nur Rad oder nur Laufen im Kapitel «planeinstellungen»; 1.31 = V8.4.1 Lauf-ABC im Kapitel «intervalle»; 1.30 = V8.4 Abwechslung im Kapitel «intervalle»; 1.29 = V8.4 Ampel readiness-3.0, Verpflegung kurz, Coach 1.1; 1.28 = V8.3 Kapitel «coach», ampel-plan-1.2 und basis-1.2; 1.27 = V8.2 Kapitel «reaktionen»; 1.26 = V8.1.1 Kapitel «verpflegung»; 1.25 = V8.1 TL ≈ mit den Bezugsgrössen, Abweichung, Anstieg,
  Nach dem Training, Puls zur Leistung; 1.24 = V8.1 harte Einheiten an Land nie an zwei Tagen hintereinander; 1.23 = V7.10 Tagesblatt und eigene Aktivität nach RPE im Kapitel «modelle»; 1.22 = V7.9 Fitness voraus im Kapitel «last», Zyklus und Bearbeiten im Kapitel «modelle»; 1.21 = V7.8 Trainingsstatus im Kapitel «last»; 1.20 = V7.7 Kapitel «draussen»; 1.19 = V7.6.2 Schwimmkurs, aufbau-1.2, Kurzcheck nach Puls; 1.18 = V7.6.1 Abstimmung ums Krafttraining, Tag automatisch, Tage für lange Einheiten, Form ohne Krafttraining; 1.17 = V7.6 Kapitel «kraft» (Rønnestad & Mujika 2014, Rønnestad et al. 2010, Doma et al. 2017, Lauersen et al. 2014, Foster et al. 2001); 1.16 = V7.5.2 Basis-Fitness Variante A; 1.15 = V7.5.1 Planeinstellungen als Blatt-Folge, Basis-Regel offen, Anfänger-Modus, Stile auf der Uhr; 1.14 = V7.5 Kapitel «planeinstellungen», 1.8 = V7.1 Kapitel «vergleichbar», 1.9 = V7.2 Schwimm-Einheit, Übungen und Verfügbarkeit, 1.13 = V7.4 Ampel passt das Training an (Kapitel «erholung», Düking 2021, Manresa-Rocamora 2021), 1.12 = V7.3.2 Übungen aus der Enduco-Liste, 1.11 = V7.3 Etappe 2 Schwimmen,
  Puls und RPE an Garmin im Kapitel «modelle», 1.10 = V7.3 Einheit als
  Schritte, Einfahren und Intervall-Intensität, RPE je Abschnitt im Kapitel «intervalle»; 1.1: Kapitel «Sportarten verteilen und Umfang aufbauen», 1.2: Intensität je Sportart und Aufbau-Check,
  1.3: Kapitel «Vorschlag und Enduco vergleichen», 1.4: Prüfung der Quellen – Formulierungen nicht stärker als die Studien, eigene Festlegungen
  gekennzeichnet, Versionen wie im Code, 1.5: Wahl je Tag und Bibliothek im Kapitel «vergleich», 1.6: Mein Plan, TL ≈ geplanter Einheiten,
  bearbeitete Woche im Vergleich, 1.7: Form zu Tagesbeginn und Rad-Last je System im Kapitel «last»):** alle Modelle und Regeln der Seite in eigenen Worten (nie Text aus Studien oder Webseiten übernehmen),
  jede Aussage mit Quelle `[[id]]` aus `WS.QUELLEN` (Autoren, Jahr, Titel, Zeitschrift, DOI; ohne DOI begründet), Kapitel-Verweise `[[#id]]`.
  Neue oder geänderte Regel: Kapitel und `WS.REGELN` nachführen; `tests/test_v64.cjs` prüft Verweise, DOI-Form, jede Quelle verwendet,
  Schweizer Schreibweise (kein ß) und keine Wattwerte in den Texten. Nie persönliche Zahlen in die Wissenstexte.
- Der Vorschlag steht neben dem Enduco-Plan, solange Enduco läuft; Enduco wird nie geändert. Nach Garmin geht nur, was Silas mit «An Garmin senden»
  auslöst (Abschnitt «An Garmin senden»), und seit V7.4 die lockere Fassung einer solchen Einheit am Morgen bei «vorsichtig» (Entscheid A7).

## Enduco nur als Vergleichsdatenbank (V7, planvergleich-1.0)
- Enduco-Workouts (`planned`, `workouts_neu`, `enduco_bib`, `wk`) bleiben vollständig gespeichert, erscheinen aber nicht in Heute, Kalender oder Plan.
  Sichtbar nur zusammengefasst unter Analyse → Planvergleich; Einzelheiten (Bibliothek, «Woche nach Modell» mit «Ich folge», Vorschlag und Enduco
  über die Wochen, Workouts auf der Uhr) im Labor.
- Planvergleich je Woche Mo–So (Datum wie in den Daten): Soll = Garmin-Kalender ohne eigene «IN · …» (`V66.eigenGarmin`), wo dort nichts stand die
  Plandauer der Uhr-Workouts (`V64.enducoAusUhr`); Ist = Netto (mv, sonst dur), Brutto (el), Pausen. Zonen nur Rad/Laufen: Soll aus den Zielen der
  Schritte im aktiven Zonenprofil (profil-1.0), Ist aus dem Puls-Histogramm `hh` in den Pulszonen des Profils am Tag (`V7.histZonen`, nicht
  hochgerechnet); 5 Zonen oder 3 Bereiche (LT1/LT2). Ohne Dauer, ohne Ziel, ohne Puls = «Nicht zuordenbar», nie verteilt.
- Urteil (Abweichung, Verlauf) nur für Wochen mit vollständigem Soll (`status` «ok»): Kalender vorhanden, kein Uhr-Workout, das im Kalender fehlte,
  und ab `config.planvergleich_ab` (falls gesetzt; sonst erste ganze Woche nach dem ersten Kalendereintrag). Sonst «teil» bzw. «nur-uhr», sichtbar.
  Regel ändern = Version in `V7.VERSIONS` erhöhen und `tests/test_v7.cjs` nachführen.

- **Schwimmkette (V9.99.110, schwimmkette-1.0):** `regelGrund` in `js/v66.js` – eine vorgeschlagene Schwimmeinheit steht nie so, dass an drei Tagen hintereinander geschwommen wird (eigene, gesperrte und von Hand verschobene Einheiten zählen mit, bleiben aber). Szenarien G1–G4 in `tests/sim/plan-szenarien.cjs`.

## Umplanen (V9.2, Auftrag «Woche wie Enduco» Etappe W1: umplanen-1.0, grenzen-1.0, woche-einstellen-1.0, fehlt-zeit-1.0; Silas' Antworten vom 22.11.2026)
- **Grundsatz:** Woche = Planer(Vorschlag, Grenzen je Tag, Festes). `V66.aendern { art: "umplanen" }` (intern `umplanen` in `js/v66.js`; «anpassen» ist ein Alias) rechnet die ganze
  Woche aus dem unverteilten Vorschlag (`ctx.roh`; ab dem Start einer Erholungswoche nach der Ampel deren Einheiten) neu, nie aus dem gespeicherten Stand. **Fest** bleiben:
  vergangene Tage, gesperrte Tage und Tage mit gesperrter Einheit (ganz), heute, sobald heute schon eine Aktivität gezählt ist (`ctx.heuteFest`, eigene Festlegung: was schon
  trainiert ist, verschiebt die Seite nicht), und an den übrigen Tagen die **Anker** (`V66.istAnker`: Quelle «eigen» oder «bibliothek», gesperrt, `anker: true` = von Hand
  verschoben; Dauer oder Felder von Hand geändert, ersetzt und vom Coach angenommen machen die Einheit zur eigenen). Was bleibt und für eine Einheit des Vorschlags steht
  (`V66.stehtFuer`: Vorschlags-Einheit mit Kennung «v-…», `statt` nach «ersetzen», Kraft, Tests, Kurs, Aktivierung, Aktivitäten draussen), verbraucht diese im Pool (gleicher Tag
  zuerst, sonst der nächste) – nichts steht doppelt. **Streichungen** `E.gestrichen` [{ vorlage, date }] (aus «entfernen» und «Woche leeren», höchstens 40) nehmen je Eintrag die
  nächste passende Einheit aus dem Pool; dieselbe Einheit wieder hinzufügen hebt die Streichung auf. **Löschen wirkt endgültig (V9.26.3, `loeschen-endgueltig-1.0`):** Eine umbenannte Einheit (zu kurze lange Einheit → «Grundlage», harte Kraft → locker; `tagesregel-1.0`) trägt `statt` = die Einheit des Vorschlags, für die sie steht; die Streichung gilt dieser, nicht dem neuen Namen (vorher: falsche Grundlage gestrichen, die lange Einheit kam zurück, «Nichts zu verschieben»). Für ältere gespeicherte Wochen ohne `statt` ermittelt `ursprungVon` die Herkunft mit einem Probelauf auf einer Kopie. Eine gelöschte **zusätzliche** Einheit (Zeit als Ziel, `zusatz: true`) steht als Streichung `{ vorlage, date, zusatz: true }`; `zeitZiel` setzt in dieser Sportart an diesem Tag nichts mehr zusätzlich ein. Gilt auch für «Woche leeren». «Ausgleichen» und «Neu berechnen» vergessen die Streichungen wie bisher. Der Rest des Pools geht an `V66.verteilen` (der Kern bleibt; neu nur
  `opt.extra` für Einheiten, deren Tag fest ist, und `P.weg` mit Vorlage, Dauer, Sportart, TL ≈). Danach Regel 2 des Krafttrainings (`ctx.abstimmen` = `V76.abstimmen`).
- **Kennungen:** Eine Vorschlags-Einheit behält Kennung, Uhrzeit, Metrik und Bahnlänge ihrer Vorgängerin derselben Vorlage (gleicher Tag zuerst) – so bleiben Garmin-Auswahl und
  Bericht stabil. **Ohne Eigenes** (kein Anker, keine Sperre, keine Streichung, keine Erholungswoche, nichts fehlt) und mit festen Tagen genau wie im automatischen Vorschlag wird
  die Woche nicht gespeichert (`E.tage = {}`): Sie folgt wieder von selbst (`wocheVerteilt`). Darum gibt «Zeit zurück» exakt die Ausgangswoche (Pfadunabhängigkeit).
- **Harte Grenzen (grenzen-1.0, Silas 22.11.2026 «nicht überziehen»):** Die Zeit eines Tages (Standard `vf-wt-N` oder von Hand `vf-<Datum>`) ist für alles, was die Seite setzt, eine
  harte Obergrenze; an von Hand gesetzten Tagen auch die Sportarten. Geprüft und geschlossen: Planer (`V66.verteilen` setzt Einheiten nur in den Rest des Tages; über der Zeit steht
  nur Festes, gemeldet «<Tag>: n min mehr geplant als verfügbar (deine eigene Einheit)»), automatischer Krafttrainings-Tag (`V76.einplanen`: Kraft und das Feste des Tages müssen in
  die Zeit passen; nie an einem von Hand gesetzten Tag mit gewählten Sportarten, ausser dem Kurs; ein fester Tag aus den Planeinstellungen bleibt Silas' Wahl und wird über der Zeit
  gemeldet), Coach (`js/v83.js`: Tauschen und Nachholen ohne Toleranz, Kurzfassung und Verlängern in 5-min-Schritten abgerundet, «Rad statt Laufen» nur, wenn es in die Zeit passt),
  Ampel-Ersatz (`V74.locker`: gleiche Sportart und nie länger; das Nachholen der Ampel prüfte Zeit und Sportart schon hart – unverändert), «Ausgleichen» (= umplanen).
  **Entscheid `V83.TOLERANZ` (5 min):** gilt nur noch beim Bewerten bestehender Pläne (Anlass «zeit»: ein Tag gilt erst ab 5 min über seiner Zeit als knapp), damit der Coach nicht
  wegen Rundungen oder Silas' eigener Einheiten meldet; für Vorschläge gilt sie nirgends mehr.
- **Auslöser** (alle über `V66UI.planen`: Änderungen, dann einmal umplanen, speichern bzw. in den Entwurf, Garmin, Bericht): Verfügbarkeit eines Tages oder Wochentags, Sperren,
  Hinzufügen, Löschen, Dauer, Verschieben, Felder einer Einheit, Ersetzen, Aktivität draussen, vom Coach angenommene Änderung, ✨. Im Tagesblatt nach 450 ms Pause wie bisher; die
  Frage kommt beim Schliessen des Blatts (`V59.nachSchliessen`). Eigene Regeln behalten: «Woche leeren», «Neu berechnen», «Alles neu», «Woche anpassen?» der Ampel.
  **Stufen:** 1 = «Woche anpassen» (umplanen, läuft bei jeder Einstellung von selbst), 2 = «Neu berechnen» (vergisst Anker und Streichungen; jetzt derselbe Kern, darum geht eine
  Einheit, deren Tag schon vorbei war, nicht mehr verloren), 3 = «Alles neu» (dazu Sperren); Silas' Zeiten bleiben immer. «Jede Woche so» (Wochentag-Standard) plant auch alle
  späteren gespeicherten Wochen neu. Ein Planerlauf legt nie einen `vf-…`-Eintrag an und ändert nie einen.
  **✨ im Bearbeiten (V9.3.2, bearbeiten-1.1):** fragt (seit V9.99.106 «Adaptieren oder Neuberechnen?», Knopf «Adaptieren») – «Adaptieren» (früher «Anpassen») = Stufe 1, «Neu» (orange) = Stufe 2 über `V66UI.planen` (aktionen
  `neuberechnen`, ohne zusätzliches Umplanen: Bericht und Folgewoche wie jede Änderung). **Welche Woche Bearbeiten zeigt (`V78.bearbeitenAb`):** die gewählte, frühestens die laufende;
  folgt in der laufenden nach heute kein Tag mehr (Sonntag), die nächste – den heutigen Tag ändert das Tagesblatt.
- **Frage (fehlt-zeit-1.0, Silas' Punkt 6):** Fehlt Last (`E.verteilung.fehlt`, ohne Ortsfestes wie den Kurs), fragt die Seite nach einer eigenen Änderung. Kandidaten: Tage ab heute,
  nicht fest, nicht «kein Training», mit Zeitgrenze. Je Tag das kleinste Mehr in 5-min-Schritten (binäre Suche mit dem echten Planer, `V66UI.probe`; höchstens das Fehlende, höchstens
  12 h am Tag); liegt das beste Mehr über `V92.GROSS` = 60 min (eigene Festlegung) oder reicht kein Tag allein, dazu «verteilt»: gleich viel auf zwei der Tage mit der meisten Zeit,
  zusammen höchstens das Fehlende. «Ja» = `vf-<Datum>` mit der neuen Zeit (Sportarten wie bisher; Zustand «von Hand»), «Nein» = `E.verteilung.frage` { fp, antwort } – gilt, bis
  sich der Fingerabdruck der Eingaben ändert (`V92.fingerabdruck`: Grenzen, Sperren, Anker, Streichungen). Keine Frage in Rennwochen (dort wird nichts verschoben, nur gemeldet), für
  vergangene Wochen, im Bearbeiten-Modus (erst mit ✓). Trainingstechnisch ist ein sehr voller Tag die Ausnahme («im Normalfall ist die Zeit da»); vor der Frage verdichtet die Seite seit V9.5 (siehe «Zeit und Intensität»).
- **Bericht:** `V92.diff` über Kennung, sonst Vorlage (gleicher Tag, dann nächster): verschoben (mit Grund aus dem Planer), gekürzt, länger, entfällt, neu; Wochenlast vorher → nachher
  (TL ≈, Stunden wie im Wochenkopf). ↶ stellt Woche und Verfügbarkeit von vorher her (nur bis die Seite neu geladen wird). «Ausgleichen» erscheint, wenn gestrichen ist und die
  geplante Last unter 92,5 % des Vorschlags liegt (Bereich wie zyklus-1.0); es vergisst die Streichungen und plant innerhalb der Grenzen neu.
- **Folgewoche (V9.2.1, umplanen-1.1, Silas 22.11.2026 «die Woche darauf auch, wenn es einen Einfluss hat»):** Der letzte Tag der Woche davor ist fester
  Nachbar des Montags (`V66.verteilen` opt.`vorher`, `V66.vortagBindet`): harte Einheit an Land, Krafttraining oder Aktivität draussen ab 2 h am Sonntag → am
  Montag keine harte Einheit an Land (Paar über die Wochengrenze wie zwei harte Tage in der Woche; geht kein anderer Tag, bleibt sie und die Woche meldet es).
  `V64UI.kontextFuer` gibt den Sonntag davor als `K.vorher` (zwischengespeichert je Durchgang, neu bei «meinplan»; `V64UI.projLeeren`). Nach jeder gespeicherten
  Änderung an einer Woche (`V66UI.planen`, ↶, ✓) plant `folgeWoche` die Woche danach: gespeichert → umplanen, sonst folgt sie von selbst; Garmin-Aufträge ihrer
  Tage im Fenster werden nachgeführt; Bericht «Nächste Woche: …». Nicht bei «jede Woche so» (dort planen alle späteren gespeicherten Wochen ohnehin neu).
  **Eigene Festlegung:** Was in einer Woche fehlt, holt die Folgewoche nicht nach (verpasste Last nachzujagen erhöht das Risiko; die Wochenlast folgt dem Aufbau,
  die Ermüdung fliesst über Ampel und «Automatisch» ein). Auch die Läufe im Aufbau-Fenster (aufbau-1.2) wirken so in die Folgewochen.
- Regel ändern = Version in `V66.VERSIONS` (umplanen, grenzen) bzw. `V92.VERSIONS` (woche-einstellen, fehlt-zeit), Wissen (Kapitel «modelle») und `tests/test_v92.cjs` nachführen.

## Zeit und Intensität als Stellschrauben (V9.5, Auftrag «Woche wie Enduco» Etappe W4: zeit-intensitaet-1.0; Silas' Entscheide vom 22.11.2026, Zahlen und Begründungen von Claude)
- **Grundsatz:** Die Zeit eines Tages wirkt in beide Richtungen, immer **innerhalb der Maximalzeit** des Tages (grenzen-1.0 bleibt hart). Nichts davon trägt etwas «von Hand» ein (kein
  `vf-…`-Eintrag); beides ist Teil derselben Funktion der Eingaben wie das Umplanen: gleiche Eingaben, gleiche Woche (Vorschlag ohne Eigenes: `V64UI.kontextFuer` → `V66.wocheVerteilt`
  + `V66.zielWoche`; gespeicherte Woche: `V66.aendern { art: "umplanen" }` mit `ctx.ziel` → `V66.verteilen` opt.`ziel` + `V66.zeitZiel`). Kontext `K.ziel` = { tl (TL ≈ wie der
  Wochenkopf, `V66.schaetzung`), tlMax, minuten (je Sportart im Vorschlag), aus, vorsichtig }. Version `V66.VERSIONS.ziel`, Festlegungen `V66.ZIEL`.
- **Wann nicht (`ziel.aus`):** vergangene Wochen, Rennwochen, Erholungswochen (auch die Erholungswoche der Ampel, `E.erholung`), Taper (Phase «Taper» oder «B-Rennen …») und nach
  «Neu berechnen» (siehe unten). Verdichten zusätzlich nicht, wenn die Ampel heute auf «vorsichtig» oder Krankheitszeichen steht (nur die laufende Woche; die nächsten Wochen werden
  ohnehin neu gerechnet, wenn sie kommen). Nie an gesperrten oder vergangenen Tagen, nie an Silas' eigenen, gesperrten, verschobenen oder geänderten Einheiten (Anker).
- **Zeit als Ziel (Silas' Punkt 4):** nach dem Verteilen (`V66.zeitZiel`). Ein Tag mit Zeitgrenze, der mehr Zeit hat, als seine Einheiten brauchen: dort wird die längste lockere
  Einheit in 5-min-Schritten länger – innerhalb ihres Bereichs (`V66.bereich`), höchstens bis zur Zeit des Tages und nur, solange die Wochenlast ≤ Obergrenze des Korridors bleibt.
  Die Tage mit der meisten freien Zeit zuerst. **Korridor** = Bereich des Zyklus (zyklus-1.0, `V78.bereich`): TL ≈ des verteilten Vorschlags ± 7,5 %; die Obergrenze ist
  `K.ziel.tlMax`. Der Zyklus misst den Bereich weiter am Vorschlag **ohne** Verlängerungen (`K.w0vorZiel`), sonst wanderte er mit. Einheiten ohne TL ≈ (Tests, Schwimmen ohne CSS)
  zählen wie im Zyklus nicht mit und werden nicht verlängert. Gestrichenes bleibt gestrichen: die Obergrenze sinkt um seine Last (kein heimlicher Ersatz).
  **Zusätzliche Einheit:** stösst die längste lockere Einheit an ihren Bereich (oder hat der Tag keine verlängerbare) und bleiben am Tag ≥ 45 min (`V66.ZIEL.zusatzAb`), kommt eine
  lockere Einheit der Sportart mit dem grössten Rückstand zur Wochenverteilung dazu (Anteil der Sportart an den Minuten des Vorschlags × geplante Minuten − ihre Minuten), höchstens so
  lang wie die Vorlage im Standard (Rad 60, Schwimmen 45, Laufen 45 min), nicht unter ihrem Minimum, nur so lang, wie die Obergrenze erlaubt. Nie dieselbe Sportart zweimal am Tag,
  nie an einem leeren Tag (ein Ruhetag des Plans bleibt Ruhetag), nie hart. Gespeichert mit `zusatz: true`; sie steht für keine Einheit des Vorschlags (`V66.stehtFuer`).
  **Entscheide (Claude, Begründung):** (1) Verlängert werden nur lockeres Rad und lockeres Schwimmen (`rad_locker`, `rad_lang`, `schwimm_locker`): mehr Umfang im lockeren Bereich ist für
  die Langdistanz der wirksamste und am wenigsten riskante Reiz (Seiler 2010); **Laufen nicht** – Laufen belastet Sehnen und Knochen am meisten, sein Umfang folgt der Aufbau-Grenze
  (aufbau-1.2, 10-%-Regel); eine zusätzliche lockere Laufeinheit nur bis zu den Laufminuten des Vorschlags (also nur, um Ausgefallenes aufzufüllen). Renntempo-Varianten nicht: ihre
  Blöcke wüchsen mit der Dauer (mehr Zeit würde zu mehr Intensität). (2) Die Obergrenze des Korridors (+ 7,5 %) hält die Woche in der Periodisierung (keine Lastsprünge);
  Erholungs-, Taper- und Rennwochen bleiben, was sie sind. (3) Leerer Tag bleibt leer: Ruhetage sind Teil der Erholung.
- **Verdichten (Silas' Punkt 3):** in `V66.verteilen` (opt.`ziel`), nach den drei Runden und der Regel «zwei harte Tage». Bleibt nach Verschieben und Kürzen Last übrig – eine
  Einheit fällt weg (`P.weg`) oder wurde so gekürzt, dass ihr TL ≈ unter 90 % liegt –, bringt die Seite dieselbe Last in weniger Zeit unter: kürzer und **eine Stufe höher**
  (Grundlage → Anteile Tempo). **Zahlen (Claude, nach `laktat.md`):** Tempo = Z3 (zwischen LT1 und LT2, nie darüber – Stufe «bis Schwelle» ohne z3o), in Blöcken von 10 min mit 5 min Z2
  dazwischen, nach dem Einfahren und 15 min (Laufen 10 min) Z2, am Schluss mindestens 10 min Z2 (`V66.dichtTeile`); höchstens ein Drittel der Einheit, Rad höchstens 4, Laufen 3 Blöcke
  (`V66.dichtMax`). Die kleinste Menge Tempo, mit der das TL ≈ wieder bei ± 10 % (`V66.ZIEL.toleranz`) des ursprünglichen liegt; bei einer weggefallenen Einheit der Tag und die
  längste Dauer, bei der das gelingt. Nur lockere und lange Rad- und Laufeinheiten des Vorschlags (`rad_locker`, `rad_lang`, `lauf_locker`, `lauf_lang`); nie Eigenes, Gesperrtes, Tests,
  Rennen, Schwimmkurs, Schlüsseleinheiten, Koppellauf, Schwimmen (sein TL ≈ hängt nicht von der Intensität ab, wenn es aus der Last pro Stunde kommt). Höchstens **zwei** je Woche
  (`V66.ZIEL.maxDicht`, mit denen an festen Tagen), zuerst die grösste Lücke. Gespeichert als Einheit der Seite mit `dicht: { z3 }` (Titel «Grundlage mit Tempo», «Lange Ausfahrt mit
  Tempo», «Lauf locker mit Tempo», «Langer Lauf mit Tempo»); kein Anker, die nächste Änderung rechnet sie neu. Reicht es nicht, bleibt die Last in `E.verteilung.fehlt` und die Frage
  (fehlt-zeit-1.0) kommt.
  **Entscheide (Claude, Begründung):** (1) Die verdichtete Einheit ist «mittel» (Z3 unter LT2), keine Schlüsseleinheit – im Drei-Bereiche-Modell ist «hart» über LT2; die Zahl harter
  Einheiten der Phase wird darum nicht überschritten (sie zählt nicht dazu). (2) Weil Tempo aber mehr ermüdet als Grundlage: nie am Tag einer harten Einheit an Land oder am Tag davor
  oder danach (auch über die Wochengrenze), nicht am Tag nach dem Krafttraining und nicht neben einer langen Aktivität draussen, nicht am Tag eines Tests – im üblichen Wochenmuster
  (Di und Do hart) also vor allem am Wochenende. (3) Tempo bringt etwa 1,5-mal so viel Last pro Minute wie Grundlage; mit höchstens einem Drittel Tempo und 10 % Spielraum spart das
  höchstens etwa ein Viertel der Zeit – mehr wäre keine Grundlage mit Anteilen Tempo mehr, sondern eine Tempoeinheit. (4) Schwimmen nicht verdichtet (siehe oben); Renntempo-Varianten und Schlüssel nicht
  (eine Stufe höher wäre dort über LT2).
- **Bericht:** `E.verteilung.ziel` = { laenger, zusatz, dicht } (auch in einer Woche, die danach wieder von selbst folgt; der Bericht nimmt das Ergebnis des Umplanens). Zeilen mit
  Grund zuerst (`V66.zielText`, `V92.zielBericht`): «Donnerstag: Rad + 25 min, die Zeit war da», «Mittwoch: zusätzlich Schwimmen locker 45 min, die Zeit war da (Schwimmen lag
  hinter der Wochenverteilung)», «Samstag Rad: 2 h 15 statt 2 h 45, dafür mit Anteilen Tempo – gleiche Last». Nur, was mit dieser Änderung neu ist; die blosse Änderung derselben
  Einheit fällt aus der Liste (keine Doppelzeile). Details nennen alles (`meldungen`).
- **Rückgängig und «Neu»:** ↶ stellt Woche und Verfügbarkeit von vorher her – damit auch ohne Verlängerung bzw. Verdichtung. «Neu berechnen» (Stufe 2, auch ✨ «Neu» und «Alles
  neu») speichert `E.zielAus` { fp } = Fingerabdruck der Eingaben (`V66.zielFp`: Grenzen je Tag, Sperren, Anker, Streichungen): solange er gilt (`V66.zielAusGilt`), plant die Woche
  ohne Zeit als Ziel und ohne Verdichten; die nächste eigene Änderung (andere Eingaben) bringt beides zurück. Folgewoche und Entwurf im Bearbeiten wie bisher.
- **Datenformat:** nur optionale Felder (eigenplan-1.3 bleibt): Einheit `dicht` { z3: 10–40 in 10er-Schritten }, `zusatz: true`; Woche `zielAus` { fp «zf-…», am }. Geprüft in
  `merge_daily.planwoche_pruefen`. Ändert Silas die Dauer einer verdichteten Einheit, bleibt das Tempo, solange es in die neue Dauer passt (sonst die gewöhnliche Fassung).
- Regel ändern = `V66.VERSIONS.ziel`, `V66.ZIEL`, Wissen (Kapitel «modelle»), `tests/test_v95.cjs` nachführen.

## Tagesregel (tagesregel-1.0, V9.11.0, 23.11.2026)
Anlass: Silas' Aufnahmen 22:18–22:36 (Mittwoch 25.11.: Rad Grundlage + CSS 200er + Schwimmen locker = 3 Einheiten und 2× Schwimmen, der Dialog «Die Woche geht nicht auf» sagte es
nicht; «Lange Ausfahrt» von 3:40 auf 1:30 h gekürzt). Gilt in `V66.verteilen` für **alles, was der Planer setzt** (Runde 1–3, Verdichten, Reparatur harter Tage); Festes (Kurs, Kraft,
Tests, Eigenes, Gesperrtes) bleibt, wie es ist. Entschieden von Claude nach «ja du kannst das alles machen» (Silas 23.11.).
- **Mo–Fr höchstens 2 Einheiten am Tag** (`V66.TAGESMAX`; der Koppellauf zählt zur Ausfahrt, Krafttraining und Schwimmkurs zählen mit). Sa und So sind ausgenommen. Ausnahme: ein Werktag, dessen Zeit
  Silas **von Hand gesetzt** hat (`verf.quelle === "tag"`, auch durch «Ja» im Dialog): dort darf der Planer mehr unterbringen – die Seite sagt es (Meldung «Mittwoch: 3 Einheiten an einem
  Tag …», `E.verteilung.dritte`). Ohne diese Ausnahme fehlt die dritte Einheit, und die Seite fragt (Frage «Die Woche geht nicht auf»).
- **Nie zweimal Schwimmen am Tag** (auch auf von Hand gesetzten Tagen). «Zusammenlegen»: geht eine **lockere** Schwimmeinheit nur dort unter, wo schon geschwommen wird, wird sie mit der lockeren
  Schwimmeinheit des Tages zu einer längeren (höchstens bis zum Bereich der Vorlage, 90 min; `E.verteilung.zusammen`, Meldung). Eine CSS-Einheit wird nicht zusammengelegt (sie wandert oder fehlt).
- **Nicht zwei harte am Tag** wie bisher definiert (`stoert`: gleiche Sportart oder beide an Land; CSS im Wasser neben hartem Rad ist die übliche Woche und bleibt erlaubt). Eine
  **Schlüsseleinheit geht vor** dieser Regel: findet sie sonst nirgends Platz, kommt sie als letzte Möglichkeit zu einer anderen harten (Meldung «zwei harte Einheiten an einem Tag»), statt zu fehlen. **Ausnahme (V9.91.1, 8.12.2026):** trägt der Tag schon eine **lange Einheit an Land**,
  kommt keine zweite harte Landeinheit dazu – dann entfällt sie (gemeldet). Anlass: Mo–Sa ohne Zeit stapelte am Sonntag langen Lauf, VO2max Lauf und VO2max Rad.
- **«Lange Ausfahrt» bleibt lang** (`V66.LANG_ANTEIL` = 0,75): eine lange Einheit wird höchstens um ein Viertel gekürzt (`minDauer`), nie auf das Minimum der Vorlage (Rad 90 min). Hat sie nirgends
  zu drei Vierteln Platz, heisst sie **«Grundlage»** (lockere Einheit derselben Sportart) in der Länge, die der beste Tag hergibt – aber nur ab der Hälfte ihrer Dauer (`V66.LANG_UMBENENNEN` = 0,5);
  darunter fragt die Seite, statt still viel Umfang zu verlieren. Meldung ««Lange Ausfahrt» am Sa als «Grundlage» 120 statt 220 min». Der Koppellauf entfällt dann mit Meldung.
- **Dialog:** `M.probe(mo).info(mehr)` rechnet einen Vorschlag mit dem echten Planer und liefert, was er auslöst (`dritte`, `zusammen`); `V92.hinweise` stellt das gegen den Stand ohne Vorschlag.
  Der Dialog zeigt «Achtung: Mittwoch hätte dann 3 Einheiten» und nennt Vorschläge ohne so etwas zuerst.
- Regel ändern = `V66.VERSIONS.tagesregel`, `V66.TAGESMAX`/`LANG_ANTEIL`/`LANG_UMBENENNEN`, `tests/test_v9110.cjs` nachführen.

## Unterstufen FatMax und Sweet Spot (V9.18.0, intensitaet-stufen-1.0; V9.19.0, vorlagen-enduco-1.0; Auftrag FatMax · Zonen · enduco B und C, 24.11.2026)
- **Regeln (eigene Festlegung, keine festen Zahlen):** FatMax = obere Hälfte von Z2 (`fatmax`: Watt, Puls, Pace aus dem aktiven Profil); Sweet Spot = oberes Drittel von Z3 (Abschnitt `z3o`). Ohne passende Skala wird nichts geraten (kein Ziel).
- **Stufen im Planen-Blatt:** `V94.STUFEN` kennt `fatmax` (unter Grundlage) und `sweet` (unter Tempo · Schwelle); sie gibt es nur für Sportarten mit solchen Vorlagen (Rad, Lauf). Art `fatmax` und `sweet` in `V66.ARTEN`.
- **Einstufung:** FatMax ist locker (Baustein-Art `locker`, nicht in `HART_K`, nicht `schluessel`); Sweet Spot ist Schlüsseleinheit (Art `schluessel`) mit freier Dauer (`dyn`), wird aber von der Wochenplanung nie verkürzt (`neuBauen` kennt nur `locker`, `lang`, `kurs`, `koppel`).
- **Wochenplanung unverändert:** die neuen Vorlagen sind nur von Hand wählbar; keine Familie (`V64.FAMILIEN`) und kein `V64.woche`-Pfad nennt sie. Die Tagesregel V9.11.0 gilt wie bei jeder anderen Einheit.
- **Aufbau (nur Struktur und Anteile aus enduco, Namen wie dort, Beschriebe eigen):** FatMax Intervalle = Einfahren, Z2, n × FatMax mit Z2-Erholung (kürzer als der Block), Ausfahren; FatMax Pyramide = zweimal FatMax – Tempo (Z3) – FatMax mit Z2 dazwischen; Sweet Spot gleichmässig = ein langer Block (höchstens 40 min); Sweet Spot Intervalle und Lauf = 2–4 Blöcke mit kurzer Erholung. Jede Vorlage baut sich für jede gewählte Dauer auf (Summe stimmt). Der Lauf-Sweet-Spot trägt das Lauf-ABC vom Auslaufen.
- **Nicht übernommen:** Pace- und Watt-Zielwerte aus enduco; die enduco-Schwimmeinheiten (nur Strecken). Weitere enduco-Namen sind offen (`docs/offen-nach-v55.md`, Nr. 197).

### FatMax im Wochenplan (V9.21.0, fatmax-woche-1.0)
Die lockere Rad-Ausfahrt am Mittwoch (≥ 60 min, nicht in Erholungs- und Taperwochen) hat ihre Hauptstrecke in FatMax (obere Hälfte von Z2); gleiche Dauer, zählt als locker. Id bleibt `rad_locker`, Merkmal `fatmax` (V64.einheit, Spec in v66). Lange Ausfahrt, langer Lauf, Freitags-Lauf bleiben breites Z2. Zahlen kommen nur aus dem aktiven Zonenprofil. Tests `tests/test_v9210.cjs`.

### Weitere Vorlagen und Kalorien-Schätzung (V9.22.0, vorlagen-enduco-2.0, kalorien-schaetzung-1.0)
Lauf: Gleichmässiges Tempo, 2×/3× Tempo Blöcke, Progressives Trio (Stufe Tempo), Kurze VO2max & Tempo, Sweet Spot & VO2max (Stufe VO2max); Rad: Tempo Über-Unter (Stufe Tempo). Aufbau nach enduco, Ziele nur aus dem Profil, Dauer frei, Lauf-ABC bei harten Läufen. Die Wochenplanung wählt sie nicht. «Kalorien» in den Intensitätszonen ist eine Schätzung mit offenen Annahmen (`ZA.ANNAHMEN`), keine Messung. Tests `tests/test_v9220.cjs`.

## Tagesform steuert die Einheit (V9.52.0, tagesform-1.0, z1-gang-1.0; Silas am 5.12.2026 10:43/10:51: bei Müdigkeit statt langer Grundlage Zone 1, «nicht 0 bis zur Obergrenze, sondern ein Band darunter, Zwift dann in der Mitte» – «Intervalle sollen nicht verschwinden»)
Ein Tageswert statt zweier, die sich teils widersprachen (Ampel «normal» bei Erholung 81 %, «bereit» bei 60 %): die Ampel prüft Grenzen (Krankheit, Schmerz, Schlaf, Last) und entscheidet über harte Einheiten, die Erholung ist ein Messwert der Nacht. Die **Tagesform** (`js/tagesform.js`, `TF.wert`) fasst beides zu **frisch / mittel / müde** zusammen, mit den Gründen daneben (Heute, unter den Ringen: «Tagesform: müde – Erholung der Nacht 28 % (tief) · Beine 5/7 im Check-in (mittel)»). Eigene Festlegungen (Annahmen, nicht gemessen):
- **Punkte:** Erholung der Nacht tief (unter 34 %) 2, mittel (34–66 %, gelbe Zone des Rings) 1; HRV 7 Tage deutlich unter Referenz 2, unter Referenz 1; Ruhepuls deutlich erhöht 2, erhöht 1; Check-in Beine, Energie oder Schlaf: der schlechteste, belastet (ab 75 % der Skala) 2, mittel (ab 50 %) 1; Belastung hoch 1; Schlaf sehr kurz 2; Atemfrequenz und Hauttemperatur erhöht je 1. **Stufen:** 0 Punkte frisch, 1–2 mittel, ab 3 müde; Ampel «vorsichtig» gilt mindestens als müde; Krankheitszeichen = «krank» (Ruhetag, das entscheidet die Ampel); ohne Morgenwerte und unter 3 Punkten «unklar».
- **Z1 gleichmässig (`z1b`, `z1-gang-1.0`):** neue Abschnittsart für die Rad-Grundlage im **oberen Z1** – 80–100 % der Obergrenze von Z1 (`V64.Z1_BAND` = 0.8; z. B. bei Z1 bis 150 W: **120–150 W**, Puls bis zum Beginn von Z2, RPE 2–3). Garmin bekommt das Wattband (`V66.garminZiel`), Zwift und die Lastschätzung die Mitte des Bands (z. B. **135 W**, `V66.bezug`), die Einheit-Seite das Band. Das gewöhnliche Z1 (Einrollen, Pausen) bleibt «unter 200 W». Die Einheit bleibt die Vorlage `rad_locker` bzw. `rad_lang` (Spec-Merkmal `z1: true`, wie `fatmax: true`), damit Verlängern, Coach, Ersatz und Verschieben sie weiter kennen; Titel «Grundlage (Z1)» bzw. «Lange Ausfahrt (Z1)»; keine Tempo-Anteile (Verdichten greift nicht).
- **Wann der Coach sie vorschlägt (Anlass «gang», Anzeige «Tagesform», Art «z1»):** nur **heute**, **Rad** (`rad_locker` inkl. FatMax-Fassung, `rad_lang`) und seit V9.53.0 **Laufen** (`lauf_locker`, `lauf_lang`, `lauf_fatmax`), nur wenn die Einheit nicht gesperrt, nicht schon gefahren, nicht von der Ampel gelockert und nicht schon Z1 ist. **Müde:** immer. **Mittel:** nur die lockere Grundlage und nur, wenn **morgen eine harte Einheit an Land** steht (dann ist die Grundlage heute die Vorbereitung darauf). **Frisch, krank, unklar:** nie. Die lange Ausfahrt nur bei «müde». Laufen bleibt, wie es ist (ein längerer Lauf wäre das grössere Risiko).
- **Etwas länger (nur Rad):** Z1 ermüdet pro Minute weniger als Z2 → die Rad-Grundlage wird um **etwa 20 % länger** (auf 5 min abgerundet, mindestens 15, höchstens 30 min; sonst gleich lang), **nie über die Zeit laut Verfügbarkeit**, nie über die längste Einheit der Phase (`V64.LANG`) und nie über die Grenze des Bausteins; die lange Ausfahrt wird nicht länger.
- **Laufen (V9.54.0, `z1-lauf-1.0`; Silas am 5.12.2026 11:31: «das gleiche auch für Laufeinheiten … da denke ich eher so 5:30 bis 6, aber das darfst du entscheiden»):** gleiche Regeln wie beim Rad, andere Zahlen. **Band:** vom Beginn von Z2 bis **30 s/km langsamer** (`V64.Z1_LAUF_PLUS` = 30; z. B. Z2 ab 6:00/km → **6:00–6:30/km**), Puls bis zum Beginn von Z2 (RPE 2–3); Garmin bekommt das Tempoband (`V66.garminZiel`, Tempo in m/s), die Lastschätzung die Mitte (`V66.bezug`), die Einheit-Seite Band und Puls. **Warum nicht 5:30–6:00:** in den gleichmässigen Läufen seit Mitte August (Abschnitte ab 8 min, keine Ganz-Lauf-Schnitte) lag der Puls bei Pace 5:30 im oberen Z2 (um 150), im Z1 (unter 140) erst deutlich langsamer; ein Z1-Lauf mit dem Puls eines gewöhnlichen lockeren Laufs würde nichts erholen. Beim Laufen führt der **Puls**, die Pace ist die Richtung (Text im Grund und in der Einheit). **Gleich lang, kein Zuschlag:** Sehnen und Muskeln tragen beim Laufen mehr Stoss als auf dem Rad; der Gewinn liegt im Tempo, nicht in Minuten. Titel «Lauf locker (Z1)» bzw. «Langer Lauf (Z1)»; Einlaufen 5 bzw. 10 min. Sonst gelten Anlass, Bedingungen (müde: immer; mittel: nur die lockere Einheit vor einer harten), Annehmen/Ablehnen/Rückgängig und alle Ausschlüsse wie beim Rad.
- **Die harten Einheiten bleiben im Plan** – sie sind der Reiz. Der Vorschlag fasst nur die Grundlage an, sagt das im Grund, und wie alle Coach-Vorschläge gilt er erst nach «Annehmen», «Ablehnen» lässt ihn für den Tag verschwinden, «Rückgängig» bringt die ursprüngliche Einheit (auch die FatMax-Fassung) zurück. Spec-Merkmale `fatmax` und `z1` bleiben beim Zurückholen erhalten (`V83.spec`).
- **Technik:** `tools/tagescoach.py` kennt den Anlass `gang` und die Art `z1` (gleiche Regeln wie `V83.eintragPruefen`); `index.html` lädt `js/tagesform.js` vor dem Coach; `sw.js` legt es ab; `tests/sim/umgebung.cjs` lädt es.
- **Offen (V9.56.0):** Wochenurteil «zu hart / passt / Luft nach oben» und der Beleg an Silas' eigenen Wochen (Puls bei gleicher Leistung nach tiefer Erholung); Laktat-Stufentests (v. a. Lauf) einplanen.

## Wochenurteil und Beleg (V9.56.0, wochenurteil-1.0, tagesform-beleg-1.0; Silas am 5.12.2026: «die Seite soll wochenweise analysieren … ‹zu hart / passt / Luft nach oben› mit konkretem Vorschlag, der Plan ändert sich nur mit meiner Zustimmung» und «belege es an meinen Wochen»)
`js/wochenurteil.js` (`WU`, nur Rechnung, keine Oberfläche). **Heute** zeigt unter der Tagesform eine Zeile «Woche: zu hart / passt / Luft nach oben – N von 7 Morgen müde, M frisch»; aufklappbar («Warum? ›»): Gründe, Vorschlag, Link «Planeinstellungen öffnen ›» (nur bei «zu hart» und «Luft nach oben») und der Beleg.
- **Fenster:** die letzten 7 Tage bis heute (Tagesform jedes Morgens aus `TF.wert`), dazu die 7 Tage davor nur für Regel D. Mindestens 4 Tage mit Morgenwerten, sonst «noch unklar» (Zeile bleibt weg). Krankheitszeichen in den letzten 3 Tagen: «krank» («erst gesund werden», kein Vorschlag).
- **Last L** = Summe der Tageslast der 7 Tage ÷ Ø der 4 Wochen davor; nur wenn mindestens 3 dieser Wochen Last haben, sonst bleibt L unbekannt und zählt nirgends.
- **zu hart**, wenn eines gilt: (A) mindestens 3 müde Morgen; (B) mindestens 2 müde und L ≥ 1,3; (C) mindestens 1 müder und L ≥ 1,5; (D) mindestens 2 müde, kein frischer Morgen und auch die Woche davor ohne frischen Morgen. **Luft nach oben:** kein müder Morgen, mindestens 60 % der bekannten Morgen frisch, L ≤ 1,1 (oder keine Vergleichslast). Sonst **passt**. Grenzen in `WU.GRENZE`.
- **Vorschlag (nur Text, ändert nichts):** zu hart → etwa 15 % weniger Umfang (bezogen auf die Bewegungszeit der letzten 7 Tage, mit Stunden) und eine harte Einheit weniger, die Intervalle bleiben im Plan; Luft nach oben → etwa 10 % mehr, vorzugsweise locker; passt → weiter wie geplant. Der Plan ändert sich nur, wenn Silas selbst etwas übernimmt (Planeinstellungen oder Coach «Annehmen»).
- **Ehrlich:** diese Wochenregel ist eine **Einschätzung nach Trainingspraxis**, an Silas' Wochen nicht belegbar (es gibt keine Gegenprobe, wie die Woche «richtig» gewesen wäre). Die Zeile sagt das im Hinweis. Belegt ist nur der Baustein darunter, die Tagesform.
- **Beleg (`WU.beleg`, `tagesform-beleg-1.0`):** dieselben gleichmässigen Blöcke wie die Ampel-Prüfung (`FK.ampelPruefung`, liefert dafür `zeilen` mit der Bereitschaft jenes Morgens), gruppiert nach der Tagesform: Puls bei gleicher Leistung gegenüber den 60 Tagen davor, je Gruppe Mittel und Fehler. **«belegt»**, wenn müde minus frisch mindestens 2 bpm und mehr als das Doppelte des Fehlers ist, mit mindestens 5 Blöcken je Gruppe; sonst «offen» bzw. «zu wenig». Die Zahlen stehen im Aufklappteil der Heute-Zeile und im Bereitschaft-Blatt (Ampel-Prüfung, dritte Tabelle «Tagesform»); sie rechnen erst beim Aufklappen. Beobachtung, kein Beweis (Hitze, Höhe, Trinken wirken mit). Echte Werte stehen nie in Doku oder Tests.
- Tests: `tests/test_v9560.cjs` (erfundene Werte: Regeln A–D, Luft, passt, unklar, krank, Vorschlagstexte, Beleg belegt/offen/zu wenig, `WU.baue` mit Formkurve und Tagesform, Seite, Doku).

## Belastung nach dem Morgen-Update und antippbare Ringe (V9.57.0, akt-stand-1.0, ringe-tippen-1.0; Silas am 5.12.2026: «warum ist Belastung so?», «die Kreise anklicken können»)
- **`akt_stand`** (`tools/merge_daily.py`): «JJJJ-MM-TT hh:mm» des letzten Tag- oder Nacht-Updates, also des letzten Einspielens der Einheiten. Das Morgen-Update ändert es nicht. **Seit V9.99.103 (akt-stand-2.0, H4b)** setzt `merge_daily.py` es nur, wenn `new.json` das Feld `activities` enthält (auch als leere Liste `[]`, also Abruf ok, keine Einheiten); fehlt das Feld (Abruf der Aktivitäten fehlgeschlagen und weggelassen), bleibt der bisherige Stand und das Werkzeug meldet «AKT-STAND: Abruf der Aktivitäten fehlt …». So zeigt die Seite nie «Einheiten bis jetzt», wenn die Einheiten gar nicht geholt wurden. `FK.aktivitaetenBis` nimmt das spätere von «Stand der Anzeige» und `akt_stand`; `FK.tagLaeuft` (Tag-Update, oder Morgen-Update nach einem Tag-Update desselben Tages) steuert «Bisher heute», `FK.einheitenBisText` ergänzt « (Einheiten bis 10:15)». Ohne das Feld (Daten vor dieser Version) bleibt alles wie bisher.
- **Ringe:** `data-ring="erholung|schlaf|belastung"` an jedem `.rg` (Heute und Verlauf), `RG.fokus` in `js/v55.js`. Heute: Ring → `showTab("erholung")` mit Fokus, «Verlauf ›» ohne. Verlauf: Ring antippen schaltet den Fokus um; die Grafik zeichnet die anderen Linien blass und ohne Werte, die Fokus-Zeile (`#ringe-fokus`) nennt die Zahlen des gewählten Tages, die Spalte in der 7-Tage-Liste ist markiert (`data-fokus`).
- Schlaf (0–100 %) liegt auf der rechten Achse (`y2`).
- Der Alltags-Puls in der Belastung kam mit V9.59.0 (siehe unten).

## Alltags-Puls in der Belastung (V9.59.0, alltag-puls-1.0; Silas am 5.12.2026: «immer der Puls von Cirqa, fortlaufend aktualisiert; kommt eine Einheit, überschreibt sie den Zeitabschnitt», «Belastung ist immer noch 0.0»)
- **Daten:** `python3 -I tools/wellness.py puls data.json <get_heart_rates>` (im Tag- und Nacht-Update, Schritt 3c in `updates.md`) schreibt am Tag `pulsAlltag` = `{h, min, ex, bis, v}`: `h` 19 Werte (Minuten je 5-bpm-Stufe von 70 bpm an, die letzte «160 und mehr»), `min` gezählte, `ex` in Einheiten ausgenommene Minuten, `bis` der letzte Messpunkt. Die Reihe selbst wird nicht gespeichert. Jedes Update ersetzt die Fassung des Tages; Zeitfenster der Einheiten: `t0` + verstrichene Zeit (`el`), sonst Startzeit + Dauer (nur ab 5 Minuten).
- **Rechnung (`FK.alltagPuls`):** Last je Minute `100/60 · ((Puls − Ruhepuls) / (Schwellenpuls − Ruhepuls))²` mit der Mitte der Stufe; Ruhepuls des Tages (sonst Median der 14 Tage davor, mindestens 5 Werte), Schwellenpuls `config.lthr.default` (`FK.lthrAus`). Fehlt einer, wird nichts geschätzt. `FK.ringeVerlauf` addiert die Alltags-Last zur Last der Einheiten (`tss` gesamt, `tssE` Einheiten, `tssAlltag`, `alltagPuls`); die Belastung (0–21) rechnet mit dem Gesamtwert gegen die Fitness des Vortags.
- **Nur Anzeige:** Fitness (CTL), Form, Ampel, Tagesform, Wochenurteil und Coach nehmen weiter nur die Einheiten.
- **Warum eine eigene Rechnung:** das Band liegt ausserhalb von Einheiten fast immer unter der Garmin-Z1-Grenze; mit ihr bliebe die Belastung bei 0,0. Das Band misst in Einheiten deutlich tiefer als die Einheit selbst, darum zählt dort nur die Einheit. Die Schwelle 70 trennt Sitzen und Schlaf von Bewegung. Die Gewichtung ist eine Festlegung nach Trainingspraxis, an zwei Tagen von Hand geprüft; weil die Verteilung gespeichert bleibt, lässt sie sich nachstellen (Idee: nach vier Wochen gegen `kcalAktiv` an Tagen ohne Einheit vergleichen).
- **Grenzen:** 2-Minuten-Takt (kurze Spitzen fehlen), Tage vor dem Start ohne Alltags-Puls (dort wie bisher), Lücken (Band nicht getragen) bleiben Lücken.

## Z1 als Stufe, Zonenmarke und Layout «Training planen» (V9.61.0; z1-stufe-1.0, intensitaet-marke-1.0, planen-layout-1.0; Silas am 5.12.2026)
- **Z1-Stufe:** `V94.STUFEN[0]` = «Z1 · Regeneration» (Zone z1, Art `z1`). Vorlagen `rad_z1` (30–120 min, Standard 60) und `lauf_z1` (30–60, Standard 45) in `V64.BAUSTEINE`/`ZU`; Aufbau und Titel wie die Z1-Fassung der Tagesform (`z1: true` an der Einheit, `V64.Z1_BAND`, `V64.Z1_LAUF_PLUS` unverändert). Schwimmen und Kraft haben keine Z1-Vorlage und damit keine Stufe. **Die Wochenplanung wählt Z1 nie von selbst**; der Coach-Anlass «Tagesform» setzt weiter `z1` an `rad_locker`/`lauf_locker` (GANG-Tabelle in `js/v83.js`).
- **Zonenmarke:** `V94.zoneVon(e.teile)` leitet die Zone des Hauptteils aus den Abschnitten ab (`V94.ZONE_VON_ART`: z1/z1b → Z1, z2/renntempo → Z2, fatmax → «Z2 oben (FatMax)», z3 → Z3, z3o → «Z3 oben (Sweet Spot)», css → Z4, vo2 → Z5, test → «Test»). Nicht gezählt: Abschnittsart z1 (Einrollen, Auslaufen, Trabpause; z1b zählt), Pausen und Lauf-ABC, und Z2 vor/nach/zwischen harten Blöcken (≥ Z3), wenn es zusammen höchstens `V94.ZONE_WARM_MAX` = 20 min sind und der harte Teil mindestens so lang ist. Zonen ab `V94.ZONE_ANTEIL_MIN` = 20 % der zählenden Zeit gehören zum Hauptteil: eine → «Z2»; mehrere → «tiefste + höchste» (tiefere kurz, höhere mit Namen: «Z2 + Z3 oben (Sweet Spot)»); gleiche Familie (Z2 und FatMax) gibt kein «+». Farbe = höchste Zone (V6.ZONEN). `V94.zoneStufe` nimmt für eine Stufe die Zonenfamilie, die die meisten Vorlagen haben. Anzeige: `V66UI.marke(e)` (Klasse `zmarke`, Stufenzeile, Vorlagenzeile, Dauerblatt, Einheit-Seite, Wochenliste, Heute-Karte).
- **«Über» mit Grenzen:** `STUFEN_ZIEL` (z1 → z1b, grundlage → z2, fatmax, tempo → z3, sweet → z3o, vo2max → vo2) → `V64.ziel(...)` mit deinen Skalen; ohne passende Skala nur der Satz der Stufe (nie geraten). Test hat keine Zeile.
- **Layout (nur Aussehen):** `kopfKachel()` (zentriert, Kachel 56 px), Symbole `st_z1`, `st_grundlage`, `st_fatmax`, `st_tempo`, `st_sweet`, `st_vo2`, `st_test` in `V6.ICON`, Trennlinie `li.mp-trenner` vor «Test» und «Vorlagen aus Enduco», Sport-Symbol `mp-sp-w` vor dem Vorlagennamen, `section.mp-ueber-karte`. CSS-Block «V9.61.0» am Ende von `css/v6.css`, nur Variablen (`--wk-weiss`, `--wk-schwarz`, `color-mix`).

## Stufentests als Vorlage (V9.62.0, stufentest-vorlage-1.0)
In «Training planen» (Stufe «Test») stehen der Rad- und der Lauf-Stufentest mit echten Abschnitten: `e.stufen` (je Schritt Art, Dauer, Zielwert, Laktat-Marke), `e.teile` alle «test» (keine Last, Marke «Test»). Profil: `V64UI.profil(e, skalen)` bzw. `stufenProfil`, rote Striche über `p.marken`. Einheit-Seite: `V73.ausTeilen(e, zoneVon)` baut die Stufen als Schritte (Zonenfarbe nur mit Zonenprofil). Protokoll und Dauer: `V64.TEST_PROTOKOLL`; Export von Tests bleibt gesperrt (Datei aus `tools/workouts.py`, Entscheid zum Automatisieren steht aus).

## Das Umfeld eines Stufentests (V9.73.0, testumfeld-1.0; Silas am 6.12.2026: «am Abend vor dem Stufentest Intervalle ballern macht keinen Sinn … die Seite soll mitdenken»)
Anlass: Silas setzte von Hand einen Stufentest auf den Donnerstag; die Einheiten am Mittwoch und Freitag blieben, wie sie waren. Das Umplanen nach jeder Änderung lief schon (`V66UI.aendern` → `planen`, `UMPLANEN_NACH`); es fehlte die Regel.
- **Regeln (`V66.verteilen`, `umfeld(i, e)`, `testGrund`, `regelGrund`; nur Rad- und Lauf-Stufentest, `landTest`):** *Tag davor* nichts Hartes (an Land) und nichts Langes (an Land); *Testtag* nichts anderes Hartes oder Langes; *Tag danach* nichts Hartes; *zwei Tage davor* keine harte Einheit derselben Sportart; zwei Tests an Tagen hintereinander nur weich (−60 in `scoreBasis`, Meldung). Schwimmen ist ausgenommen. Es sind eigene Festlegungen nach den Vorgaben der Diagnostikzentren (24 bis 48 h ohne intensive Belastung vorher, volle Kohlenhydratspeicher, Erholung des Herz-Kreislauf-Systems 24 bis 48 h danach), keine Studienwerte; Quellen auf der Wissensseite (`maassen1989`, `stanley2013`).
- **Ablauf:** 1. verschieben (die Regel sperrt den Tag in allen Runden); 2. findet sich kein Tag, wird eine **harte oder lange, nicht eigene** Einheit an ihrem Tag zu `rad_locker`/`lauf_locker` (≥ 30 min, höchstens 60 min Rad / 40 min Lauf), `statt` hält die ursprüngliche Einheit, `P.umfeld` und die Meldung ««X» am Mi durch «Grundlage» ersetzt (Grund)»; 3. Eigenes, Festes, Vergangenes und die Woche davor bleiben, der Check am Ende meldet «Testumfeld: … (von dir gesetzt / Tag fest / schon gemacht / Woche davor / kein anderer Tag passte)».
- **Weitere Stellen:** `V66.vortagBindet` zählt einen Test am Sonntag (bindet den Montag der nächsten Woche); `zeitZiel` verlängert und füllt am Testtag und am Tag davor nichts (`testNah`); Verdichten legt dort nichts hin (`ruhig`); die Umbenennung «Lange Ausfahrt → Grundlage» prüft das Umfeld mit `testOk` (als Grundlage ist sie nicht mehr lang).
- **Bericht:** `V92.ersatzAus(meldungen)` liest die «ersetzt»-Meldungen, `V92.zeilen(D, grund, ersatz)` macht daraus eine Zeile ««A» am Mi → «B» 1:00:00 (Grund)»; «Testumfeld:» steht in den Hinweisen (`berichtBauen`, `folgeZeilen`).
- **Grenzen:** nur eigene Änderungen lösen das Umplanen aus; ein Test am Montag baut den Sonntag der Vorwoche nicht um (nur Meldung); ein hartes Rad weicht auch vor einem Lauf-Test (bewusst konservativ, offener Punkt 272 e).
- Regel ändern = `V66.VERSIONS.testumfeld`, `umfeld()` in `js/v66.js`, `tests/test_v9730.cjs`, Wissensseite nachführen.

## Anpassungen leise, Ausgefallenes selbst nachholen (V9.75.0, anpassung-leise-1.0, coach-auto-1.0; Silas am 6.12.2026: «ich brauche keine Mitteilung, wenn etwas angepasst wird, ich vertraue dir»)
Leitlinie ab jetzt: Silas legt Zeit und Sportart fest, die Seite macht daraus den besten Plan und ändert ihn von selbst nach; er wird nur gefragt oder informiert, wenn er etwas entscheiden muss.
- **Bericht leise:** `V92UI.berichtHTML()` zeigt die Karte «Woche neu geplant» nur bei `B.fehlt`, bei `B.hinweise` oder bei «Anpassen» (`B.wahl`); das Blatt der Verfügbarkeit (`tb-vf-re`) sagt «Gespeichert. Die Woche ist angepasst.» Der Planer und `V66UI.bericht()` bleiben, wie sie sind.
- **Coach automatisch:** `V83UI.autoAnnehmen()` nimmt Vorschläge der Anlässe `V83.AUTO` (ausgefallen, nachholen, zeit, umfang) mit Option 0 an, eine Woche nach der anderen, und zeichnet nach jeder Annahme neu (Folgevorschläge). Fehler beim Speichern: der Vorschlag bleibt als Karte. Alle anderen Anlässe (schmerz, morgen, last, gang) bleiben Fragen, bis Lieferung 3 sie behandelt.
- Die Ampel-Karte «Heute lieber locker?» und der Ruhetag bei Krankheitszeichen sind unverändert (V9.71.0 ampel-still-1.0).
- Regel ändern = `V83.AUTO`, `V66.VERSIONS.leise`, `tests/test_v9750.cjs`.

## Wiedereinstieg nach einer Pause und Erholungswoche von selbst (V9.76.0, wiedereinstieg-1.0, erholung-auto-1.0; Silas am 6.12.2026: «ich vertraue dir»)
- **Wiedereinstieg:** `pauseGrund(i, e)` in `V66.verteilen`. Ein Tag zählt als «ohne Training», wenn die Verfügbarkeit 0 min oder keine Sportart erlaubt. Nach drei oder mehr solchen Tagen am Stück (Woche davor: siehe wiedereinstieg-1.1 unten) wird eine harte Einheit an Land an den ersten zwei Tagen danach auf einen sauberen Tag verschoben (Runde 1 von `verteilen`: kein harter Nachbar, keine lange Einheit an Land, `scoreBasis` ≥ −45, auch Einheiten, die noch auf ihren Platz warten, zählen); gibt es keinen, bleibt sie – eine Schlüsseleinheit fällt wegen einer Pause nie weg. Eigene und feste Einheiten ändert der Planer nie; Schwimmen, Kraft und Einheiten mit Koppellauf sind ausgenommen. Zusätzlich −40 im Tageswert (`scoreBasis`) für Pausentage.
- **Erholungswoche:** `V74UI.autoErholung(montag)` ruft `V66UI.aendern(montag, { art: "erholung" })` einmal je Woche selbst auf, sobald `V74.serie` drei erreicht (vorsichtig oder krank). Aus: Erholungs-, Taper-, Rennwochen, «Nicht jetzt». Bei einem Speicherfehler bleibt die Karte «Woche anpassen?».
- **Rennen als Anker:** Taper, Rennwoche und B-Rennen mit Mini-Taper und Erholungswoche danach bestehen seit V6.4 (`V64.woche`, `AN.saison`); unverändert.
- Regel ändern = `pauseGrund` und `keinTraining` in `js/v66.js`, `V74UI.autoErholung`, `tests/test_v9760.cjs`.

## Nach der Krankheit: Rückkehrwoche und Test erst später (V9.99.25, krank-rueckkehr-1.0; Silas am 11.12.2026)
Krank testen bringt nichts: Puls, Laktat und Leistung sind verschoben. Die Regel richtet sich nach der Dauer (`V75.krankPlan`; Tage von «Krank ab» bis zum Tag vor dem Wechsel auf «Aktiv»):
- **1–2 Tage (kurz):** keine Erholungswoche, die ersten zwei Tage danach kein Test, sonst weiter nach Plan.
- **3–6 Tage (mittel):** eine Rückkehrwoche als Erholungswoche (`V64UI.kontextFuer`: Erholung, Stunden ×0,65); bei Rückkehr ab Freitag zählt der Rest der Woche locker dazu und die Woche danach ist die Rückkehrwoche. Test erst danach.
- **ab 7 Tagen (lang):** Rückkehrwoche, zweite leichte Woche mit dem Test, danach eine Aufbauwoche mit 15 % weniger Umfang (`V75.KRANK.aufbau_faktor`).
- **Solange du krank bist:** Test gesperrt bis in drei Tage. Nur der Plan-Status «Krank» löst es aus (nicht das Krankheitszeichen im Check-in).
- **Nichts still verschoben:** `V64.woche` plant gesperrte Tests nicht ein und schreibt «nicht eingeplant – im Testkalender verschieben»; `V62.abgleich` zeigt die automatische Sperre (`auto: true`) als Kollision mit Vorschlag, der nie selbst in der Sperre liegt. Die Sperre wird nicht als Abwesenheit gespeichert (`tpKrankSperre` in `index.html`, getrennt von `tpSperren`).
- **Gespeicherte Woche (V9.99.26, krank-hinweis-1.0):** Eine festgehaltene Woche ändert die Regel nie still. Steht der Test dort noch, sagt der Hinweis «steht noch in deiner gespeicherten Woche …» (`krankFest` in `V64UI.kontextFuer`); verschoben wird im Testkalender.
- **Zyklus nach langer Krankheit (V9.99.28, krank-zyklus-1.0; Silas: «mache das, was trainingstechnisch mehr Sinn macht»):** In den zwei Wochen nach der letzten lockeren Woche (`P.folge`, `V75.KRANK.folge_wochen`) entfällt eine ohnehin geplante Erholungswoche – nach zwei lockeren Wochen ist nichts abzubauen, der 3:1-Rhythmus beginnt mit der Aufbauwoche neu. `V64UI.kontextFuer`: Aufbauwoche (auch wenn als Erholung geplant) = Rampe ohne Erholungsfaktor (`R[i].roh.summe`) × 0,85, die zweite Folgewoche × 0,92 (`folge_faktor`), Hinweis «… die ohnehin geplante Erholungswoche entfällt …» (`krankW.entfaellt`). Gilt auch nach «mittel» (eine lockere Woche). Nicht angefasst: Rennen, Taper, B-Rennen, Erholung nach einem Rennen (`nachR`), Trainingslager (`lagerW`). Beschriftung der Wochen (Phasenliste, Kalender, Wochenblatt) über `V75UI.wochenMitLager` → `V75.krankWochen` (wie `V75.lagerWochen`): Rückkehrwochen «Erholung», Aufbauwoche «Belastung 1».
- **zyklus-mind-1.0 (V9.99.34; Silas am 11.12.2026: «ja beheben»):** Das Blatt «Gesamtumfang» im Zyklus vergleicht Mein Plan nur dann mit dem Bereich des Vorschlags (unter, im, über), wenn die TL ≈ vollständig sind. Bei «mind.» (Einheiten ohne TL ≈) ist die Zahl eine Untergrenze: `V78.lage(x, bereich, offen)` liefert dann «ueber», wenn schon die Untergrenze über dem Bereich liegt («schon jetzt über»), sonst «offen» («TL ≈ ist noch unvollständig …»). Ohne «mind.» unverändert.
- **bild-umbruch-1.0 (V9.99.35):** In den Bild-Zeilen des Ergebnisblatts und der Coach-Karte bleiben Dauer («1 h 5 min») und Pfeil («2 h → 1 h 30 min», «Di., 8. → Sa., 12. Dez.») zusammen; bei wenig Platz bricht die Zeile nur zwischen den Angaben um.
- **phase-blatt-1.0 (V9.99.37; Silas am 11.12.2026: «sieht dies aus wie auf enduco?»):** Eine Phase auf der Plan-Seite antippen öffnet ein Blatt: Name, Zeitraum, ‹ › zur vorherigen/nächsten Phase, je Woche die Tageszahlen und eine Pille «Phase | Wochenart · Dauer · TL» (Wochenblatt per Antippen der Woche). «Alle anzeigen» öffnet die ganze Saison als Liste mit Balken; Trainingslager, Urlaub und Krank (aus den Planeinstellungen) stehen darin als eigene Einträge. Die Karte auf der Seite zeigt weiter nur letztes Rennen, laufende und nächste Phase.
- **plan-unter-1.0 (V9.99.39; Silas am 11.12.2026: «du kannst weiter machen», Bilder zu den Plan-Unterseiten als «wie gezeigt» angenommen):** Testkalender, Trainingsmodell und Aufbau-Check sind Zeilen mit Chip und Pfeil, die Erklärungen stehen im Blatt dahinter (`js/plan-unter.js`). Testkalender: je Test eine Zeile (Status-Chip erledigt / als Nächstes / verpasst / geplant / Vorschlag, bei Widerspruch zusätzlich «Tag passt nicht»); das Blatt nennt «Warum», Regel, Termin im Wochenplan und Ersatzvorschlag; Regelverstösse und die Krankheitssperre bleiben als Hinweis auf der Seite (nichts wird still verschoben); Abwesenheiten und Regeln hinter je einer Zeile. Trainingsmodell: Auswahl erst im Blatt, gespeichert wird weiter nur mit «Übernehmen» (`Inbox.upsert("modell")`, unverändert), «Zurücksetzen» stellt den gespeicherten Stand her. Aufbau-Check: Rechnung aufbau-1.2 unverändert; Verlauf als Kurve mit Umschalter Laufen / Schwimmen / Rad; Einheit nur einmal (die Rad-Zeit trägt ihr «h» aus `hm()`). Noch offen aus Entscheidung 14: «Wissen», Planvergleich.
- **Festgehalten** wird beim Wechsel Krank → Aktiv (`pe-status` `krank { von, bis }`, Prüfung in `V75.pruefen` und `tools/merge_daily.py`, 120 Tage höchstens); Regel ändern = `V75.KRANK`, `tests/test_v99925.cjs`.

## Profil-Kopf: Name und Mitglied seit (V9.99.23, profil-kopf-1.0; Silas am 11.12.2026)
Kopf des Bereichs Profil wie bei enduco: Kreis (Foto, sonst Initiale, sonst Symbol), Name, «Mitglied seit 30. Oktober 2026» (Eröffnungsdatum der Seite, `MITGLIED_SEIT` in `js/v59.js`), darunter die Datenzeile. Der Name wird im Profil eingegeben (`V59.profilnameFormular`, `profilnameSetzen`: höchstens 40 Zeichen, ohne `<` und `>`) und liegt nur auf dem Gerät (localStorage «sf.profilname»); er gelangt nie ins Repository, in die Demo-Daten oder eine Sicherung.

## Planeinstellungen nur unter «Plan verwalten» (V9.99.24, plan-ort-1.0; Silas am 11.12.2026)
Wie bei enduco gibt es für Planeinstellungen, Trainingsmodell und Testkalender einen einzigen Ort: Plan → «Plan verwalten» (`M.planVerwalten` in `js/v7-ui.js`, dort auch die «Geändert»-Marke). Das Profil (Bereich der Leiste) führt unter Training nur «Intensitätszonen» und «Trainingsmetriken». Wer die Planeinstellungen von aussen öffnen will, geht über Plan → «Plan verwalten». Dieselbe Regel gilt für neue Zeilen: erst prüfen, ob es sie schon an einem Ort gibt (`tests/test_v99924.cjs`).

## Einstellungen aufgeräumt (V9.99.22, einstellungen-ordnung-1.0; Silas am 10.12.2026)
Jede Einstellung hat einen Ort. Profil (Bereich): Ressourcen (Wissen), Training (Intensitätszonen, Trainingsmetriken, Trainingsmodell, Planeinstellungen, Testkalender), Allgemein (Einstellungen, Verbundene Geräte und Daten, Labor, Enduco-Datenbestand). Das Blatt «Einstellungen» (`V59.einstellungen`) führt nur noch Daten (`es-direkt`, `es-verlauf`), Darstellung (`es-bed`) und ausgeblendete Karten (`es-aus`). Plan verwalten (Plan-Seite) bleibt der Weg zu den Planeinstellungen aus dem Plan heraus.

## Urlaub mit Von und Bis (V9.99.21, urlaub-1.0; Silas am 10.12.2026)
Planeinstellung `pe-urlaub` `{ liste: [{ von, bis, notiz }] }` (höchstens 12, je bis zu 60 Tage, ohne Überschneidung; Prüfung in `V75.pruefen` und `tools/merge_daily.py`). `V64UI.kontextFuer` legt `V66.mitUrlaub` aussen um `mitStatus`: an Urlaubstagen Zeit 0 und keine Sportart (`quelle «urlaub»`); ein von Hand auf eine Zeit gestellter Tag (`quelle «tag»`) bleibt. `statusTag` gilt auch für Urlaubstage: was nicht mehr passt, entfällt ohne Frage und ohne Hinweis «mehr geplant als verfügbar». Wiedereinstieg (wiedereinstieg-1.1) zählt Urlaubstage als Pause, auch in der Woche davor. Es gibt keine eigene Erholungswoche und keine Lastübernahme: nach einem langen Urlaub baut die Seite wie nach einer Pause wieder auf (Planeinstellungen → Steigerung). Blätter: Sonderphase → Urlaub, Planeinstellungen → Urlaub (`V75UI.urlaub`).

## Kopfleiste nur auf Home, kleine Titel (V9.99.20, kopf-klein-1.0; Silas am 10.12.2026)
Die Kopfleiste «Ironman Notebook» mit Bild, Countdowns und Stand steht nur noch auf Home (`body[data-ansicht="heute"]`, gesetzt in `showTab`); auf allen anderen Tabs bleibt nur der Statusleisten-Abstand. Seitentitel (`.v7-h1.gross`, Kalender-Monat `#cal-title`) sind 20 px wie bei enduco. CSS: `css/v6.css`, Block V9.99.20. Das Blatt «Anpassen oder neu?» (`anpassenBlatt` in `js/v78-ui.js`) hat nur noch drei kurze Absätze.

## Ergebnisliste nach jeder Änderung an einer Einheit (V9.99.19, ergebnis-liste-1.0; Silas am 10.12.2026)
Silas am 10.12.2026 («immer Ergebnisliste wie enduco»): Nach Verschieben, Kürzen oder Verlängern, Entfernen, Hinzufügen und Ersetzen einer Einheit zeigt die Seite das Blatt «Training verschoben» (bzw. «angepasst», «entfernt», «hinzugefügt», «ersetzt») mit den Änderungen als alt → neu und den Knöpfen «Verwerfen» und «Akzeptieren». `V66UI.aendern` fragt das per Ereignis `plan-ergebnis` an (Arten in `ERG_ARTEN`), `V78UI` zeigt es. Im Bearbeiten-Modus gilt die Änderung erst mit ✓ (Verwerfen = `entwurf.zurueck()`); sonst ist sie gespeichert, und «Verwerfen» ruft `V66UI.rueckgaengig` (Woche, Verfügbarkeit, Folgewoche wie vorher). Kein Blatt ohne Änderung am Plan (Sperren), bei `stumm` (Serien) und bei den Verfügbarkeitsreglern (anpassung-leise-1.0). Coach-Vorschläge und Ampel haben ihre eigene Frage davor.

## Coach-Vorschläge immer als Frage (V9.99.18, coach-auto-1.2; Silas am 10.12.2026)
Silas am 10.12.2026 («Coach-Vorschläge: immer fragen»): `V83.AUTO` ist leer, die Seite nimmt **keinen** Vorschlag des Coaches mehr still an (frühere Liste: ausgefallen, nachholen, zeit, umfang, morgen, last). Jeder Vorschlag erscheint als Karte auf Home und im Tagesblatt und wirkt erst mit Tipp (Option 0 = Vorschlag des Coaches). Das überholt die Aussage vom 6.12. («ich brauche keine Mitteilung … ich vertraue dir»). Der Mechanismus (`still()`, `autoAnnehmen`, Rücknahme eines Nachholens, wenn die Aktivität nachgetragen wird) bleibt im Code; wieder still: Anlässe in `V83.AUTO` eintragen. Die beiden Abschnitte unten (coach-auto-1.0/1.1) beschreiben diesen Mechanismus.

## Auffälliger Morgen und härtere Einheit gestern: von selbst (V9.77.0, coach-auto-1.1; Silas am 6.12.2026)
- `V83.AUTO` enthält jetzt auch «morgen» und «last». `V83UI.autoAnnehmen()` nimmt Option 0 an: die harte Einheit mit der lockeren derselben Sportart an einem späteren Tag tauschen (`tauschen()` in `js/v83.js`), sonst die harte Einheit locker (`locker()`). Schmerzen («schmerz») und Tagesform («gang») bleiben eine Frage.
- **Neue Zonen nach dem Laktattest:** nichts zu tun. Alle Ziele und der Versand rechnen live mit dem aktiven Zonenprofil (`TR().zonen(D.zonen).skalen`); die Bestätigung des Tests (B1) und die Freigabe des Profils bleiben von Hand (Datenqualität). Schon gesendete Einheiten behalten ihre alten Ziele bis zum erneuten Senden.
- Regel ändern = `V83.AUTO`, `tests/test_v9770.cjs`.

## Wetter in der Wochenplanung (V9.78.0, wetter-plan-1.0; Silas am 6.12.2026: «im Winter fahre ich ohnehin Rolle, dann lieber schönes Wetter beim Laufen»)
- **Daten:** `js/wetter-plan.js` (`WP`): `WP.url` (ein auf 1 km gerundeter Punkt, Tageswerte, 10 Tage), `WP.note` (0–100, 100 = schön; fehlt Regenmenge, Wind oder Höchsttemperatur: keine Note), `WP.lesen`, `WP.karte()` (Noten für den Planer; nur mit Zustimmung, nie in der Demo, holt höchstens alle 3 h nach, merkt sich die Antwort unter `sf.wp.vorhersage`, zeichnet bei geänderten Noten neu). Zustimmung unter `sf.wp.consent` (einmal, Karte auf «Heute»). Ort: erster Startort mit Koordinaten.
- **Planer:** `V66.verteilen` Option `wetter` `{ "JJJJ-MM-TT": { n } }` (zusammen mit `heute`): Runde nach der «3. Runde», `V66.WETTER` (Schwelle 30, höchstens 2 Änderungen, höchstens 3 Tage weit, höchstens 30 Punkte Wochenwert Verlust), `V66.wetterGewicht` (Sommer: lange Ausfahrt 1; Winter November–März: Rad 0 wegen Rolle, Laufen 0,7–1). Ausgenommen: heute und morgen, eigene, feste, ortsfeste Einheiten, Tests, Koppellauf, Rennwoche; bevorzugte Tage für lange Einheiten, Verfügbarkeit und Tagesregeln gelten.
- **Noch nicht:** eine Rolle als Ersatz für die Ausfahrt (die Seite kennt keine Einheit «auf der Rolle»).
- Regel ändern = `V66.WETTER`, `V66.wetterGewicht`, `WP.note`, `tests/test_v9780.cjs`.

## Plan passt sich an: ausgelassen, abgebrochen, nachgetragen, krank (V9.89.0, plan-anpassung-1.0; Silas am 7.12.2026: «der Plan muss intuitiv planen»)
- **Nachholen bleibt stehen (nachholen-eigen-1.0):** `V66.umplanen`, Fall «ersetzen»: Ein vom Coach eingesetzter Ersatz bekommt `quelle: "eigen"` (nur die Rückstellung der gleichen Vorlage bleibt «vorschlag»), sonst rechnet der Planer ihn bei der nächsten Neuberechnung weg.
- **Nachtrag (Abgleich):** `V83UI.abgleich()` läuft vor jedem `autoAnnehmen`. Ist die ursprüngliche Einheit eines angenommenen «ausgefallen»-Entscheids inzwischen erledigt (Aktivität für den Tag vorhanden), geht der Entscheid über `zurueck` zurück, aber nur, wenn alle `rueck`-Schritte heute oder später liegen. Fehler merkt sich `ABGLEICH_FEHL`.
- **Abbruch (abbruch-1.0):** `V83.abgebrochen(U, a, tl)`: Plan mindestens 20 min; mit bekannter Last Dauer unter 60 % **und** Last unter 40 %, sonst Dauer unter 50 %. `V83.ausgefallen(g)` ordnet jede Aktivität einer Einheit derselben Sportart zu; nur harte Einheiten (Intervall, Schwelle …) können ausfallen oder abgebrochen sein. Text: «Gestern abgebrochen: «Titel» (25 von 60 min) – am Fr nachholen?» (Anlass bleibt «ausgefallen»).
- **Krank:** `krankNah` in `V83.pruefen` (Check-in mit Krankheitszeichen in den letzten drei Tagen oder Ampel «krank» heute/gestern): kein «ausgefallen», kein «umfang». `V74.entscheid(…, { gesternKrank })`: der Tag nach Krankheitszeichen ist «vorsichtig» (Grund `V74.NACH_KRANK`), bleibt ein Vorschlag; in `V74.serie` zählt er allein nicht mit.
- **Bekannte Grenzen (nicht automatisch):** eine zu leicht gemachte Einheit (Intervall nur locker gefahren) ändert den Plan nicht (seit V9.92 nur ein Hinweis, `V83.leichter`); ein gesperrter Tag schlägt eine spätere Verfügbarkeit 0 oder «krank» (die Sperre gewinnt).
- Regel ändern = `V83.ABBRUCH`, `V83.VERSIONS.krank`, `V74.NACH_KRANK`, `tests/test_v9890.cjs`.

## Rennen, Ferien, Krankheit im Plan (V9.89.1, saison-danach-1.0; Silas am 7.12.2026)
- **Rennen ändern:** Rennen stehen in `config.races` der Daten (Änderung über den Chat). Die Saison (`AN.saison`) richtet sich nach dem nächsten A-Rennen; B-Rennen davor bekommen Mini-Taper und Erholung danach, C-Rennen nur eine leichte Rennwoche. Ein neues oder gelöschtes Rennen rechnet alle noch nicht festgehaltenen Wochen neu; Löschen stellt den alten Plan wieder her.
- **Vorschau nach dem ersten A-Rennen (`V64UI.kontext`):** Für Wochen hinter der letzten Woche der Saison rechnet `AN.saison(mo, …)` mit dem Stand vom Montag der Woche. Gibt es ein späteres A-Rennen, steht dort die Erholung «nach <Rennen>» und danach der Rhythmus; sonst bleibt «Grundlage».
- **Ferien:** Tage mit Verfügbarkeit 0 min sind leer; eine Woche Pause ergibt die Woche danach mit weniger Stunden (Basis-Fitness sinkt), nichts wird nachgeholt (kein «ausgefallen» an Tagen ohne Verfügbarkeit). Das Wiedereinstiegsverfahren (V9.76) wirkt nur innerhalb einer Woche; reicht die Pause über die Wochengrenze, bleibt die harte Einheit am ersten Tag stehen, wenn kein sauberer Tag frei ist (ein Zählen über die Wochengrenze würde Wochenende-frei-Wochen ständig verschieben; bewusst nicht geändert).
- **Rennen (seit V9.90.2, rennen-1.0; Silas am 7.12.2026):** Plan → Rennen («+ Rennen eintragen», «Rennen ändern») und Planeinstellungen → Allgemein → Rennen. Zuerst die Sportart (`V75.RENNEN.sportarten`: triathlon, lauf, trail, rad, mtb, ski, schwimm), dann die Felder dazu; Zielzeit freiwillig. `V75.rennenPruefen` (Regeln wie `merge_daily._rennen_pruefen`), `V75.rennenAlle(base, liste)` (Rennen aus den Daten plus eigene; Kennung `c-<Datum>`; «weg» blendet aus), `V75.rennenKennzahlen` (Strecken und Zieltempo, nie geratene Teilzeiten), Planeinstellung `pe-rennen` (Liste, höchstens 20). In `index.html` liefert `alleRennen()` überall dieselbe Liste (Kopfzeile, Zonen-Urteil, Heute, Saison, Testkalender, Plan); `C.rennenBasis()` = `config.races` oder die eingebauten Demo-Beispiele. Der Wochenplan bleibt auf Schwimmen/Rad/Lauf ausgelegt.
- **Trainingslager (seit V9.90.0, trainingslager-1.0):** Planeinstellungen → Allgemein → Trainingslager (von, bis, 3–28 Tage; Umfang 110–160 %, Standard 130 %). Zuschlag je Lagertag (erste 7 Tage voll, danach halb), Woche höchstens 20 h; im Lager keine Erholungswoche, nach 5 und mehr Lagertagen eine Erholungswoche danach (nie zwei hintereinander); Taper-, B-Rennen- und Rennwochen ohne Zuschlag. Seit V9.92 (trainingslager-1.1) bis zu 6 Lager, siehe unten. In der Lagerwoche: lange Ausfahrt bis +25 %, langer Lauf +10 % (Aufbau-Grenze bleibt), lockere Rad-Ausfahrt bis 2 h 30 min, Rad am Montag, alle Sportarten haben an Lagertagen Zeit (`V66.mitLager`). Regel ändern = `V75.LAGER`, `V75.lagerWochen`, `V64.woche` (`lager`), `tests/test_v9900.cjs`.
- **Grenzen:** ohne kommendes Rennen keine Erholungswochen im Rhythmus (`AN.saison` gibt null); wird ein Rennen mitten in der Woche geändert, rechnet auch der schon gelaufene Teil der Woche neu (es gibt keinen Schnappschuss der Tage davor).
- Regel ändern = `js/v64-ui.js` (`kontext`), `AN.saison`, `tests/test_v9891.cjs`.

## Rennen im Wochenplan (nach-rennen-1.0, rennwoche-2.0, V9.91.1, 8.12.2026)
Regeln von Claude (Silas: «trainingstechnisch entscheidest du»); Test `tests/test_v9911.cjs`.
- **Nach dem Rennen** (`V64.nachRennen`, C zählt nicht): Woche 1 nach A = «frei» (nichts Hartes, nichts Langes, kein Stufentest, höchstens 55 % der Basisstunden); Woche 2 nach A bzw. Woche 1 nach B = «leicht» (höchstens 65 %).
- **Rennwoche:** jedes Rennen der Woche steht als Renntag. Zwischen zwei Rennen und am Tag vor einem C locker; Vortag eines A/B Aktivierung; zwei Tage vor dem ersten A/B frei.
- **Nur C-Rennen:** normale Woche nach Verfügbarkeit; direkt davor und danach nichts Hartes, Langes oder Verdichtetes (`schutz` in `V66.verteilen`). Ein als C eingetragenes Rennen wird nie zum A-Rennen.
- **Rennen am Montag/Dienstag:** Ruhetag und Aktivierung liegen in der Vorwoche (`vorRennen`).
- **Umplanen** bekommt Renntag und `vorRennen` mit (`ctx.rennen`, `ctx.vorRennen` in `V66UI.aendernCtx`) – ohne das rutschten Einheiten auf den Renntag.

## Sechs Entscheide aus dem Szenarien-Test (V9.92.0, 8.12.2026; Silas: «du kannst weitermachen», offen 302)
Die Trainingsregeln hat Claude festgelegt; Test `tests/test_v9920.cjs`.
- **Rennwoche und Verfügbarkeit:** Tage ohne Zeit (0 min oder keine Sportart) werden auch in der Rennwoche geleert, auch Aktivierung und Schwimmkurs; verschoben wird nichts. Eigene Einheiten bleiben (`V66.verteilen`).
- **Nach dem Rennen unter der Woche (rennwoche-3.0, `V64.woche`):** nach einem B-Rennen 1 Tag frei, nach einem A-Rennen 2; danach nur locker (Rad höchstens 60 min nach A, 90 nach B; Lauf 30 bzw. 40; Schwimmen 45), nach A kein Lauf vor dem 4. Tag; keine Tests, kein Koppellauf.
- **Wochenziel-Deckel (zeit-intensitaet-1.1, `V66.ZIEL.ueber` = 15 min):** «Mehr Zeit» verlängert oder ergänzt nur, bis die Woche das Stundenziel um höchstens eine Viertelstunde übertrifft (vorher fast jede Woche rund 1 h darüber). Ein zusätzlicher Test darf die Woche darüber heben (Hinweis nennt es). Der Bericht zählt «+ N min» ab dem Stand, der vorher dastand (`V92.zielBericht`).
- **Leichter als geplant (`V83.leichter`, `V83.LEICHT`):** nur Rad und Lauf, genau eine harte Einheit der Sportart, Dauer mindestens 60 %, Last höchstens 65 % und mindestens 15 TL tiefer → Hinweis auf «Heute» und im Tagesblatt. Am Plan ändert sich nichts.
- **Kein Nachholen von Umfang** in Taper- und Rennwochen (`V83.pruefen`, `taper`).
- **Mehrere Trainingslager (trainingslager-1.1):** `pe-lager` speichert `{ liste: [{von, bis, umfang}] }` (höchstens `V75.LAGER.max` = 6, ohne Überschneidung; die alte Einzelform wird weiter gelesen, `V75.lagerListe`); `merge_daily.planeinstellung_pruefen` prüft gleich. Zwei Lager in derselben Woche zählen zusammen.
- **Zonen zurückholen (zonen-zurueck-1.0):** siehe `laktat.md`.

## Pause über den Montag und Rhythmus ohne Rennen (V9.93.0, 8.12.2026; offen 293 b und c)
Regeln von Claude; Test `tests/test_v9930.cjs`.
- **wiedereinstieg-1.1:** die Pause (drei Tage ohne Training) darf in der Woche davor beginnen. Dort zählen nur Tage, die Silas selbst auf «keine Zeit» gesetzt hat (`quelle` «tag»), nie freie Tage der Standardwoche; ein Training am Sonntag ist schon der erste Tag nach der Pause.
- **rhythmus-ohne-rennen-1.0 (`V64.ohneRennenErholung`, `kontext` in `js/v64-ui.js`):** ohne Saisonplan (kein A-/B-Rennen in oder nach der Woche) ist jede vierte Woche Erholung (65 % der Stunden), gezählt ab der Woche des letzten Rennens (5, 9, 13 …), ohne jedes Rennen ab einem festen Montag. Nicht in oder direkt nach einem Trainingslager.

