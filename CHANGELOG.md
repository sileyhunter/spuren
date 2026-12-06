# Änderungen

## V9.73.0 · 06.12.2026 · Die Woche denkt um einen Stufentest mit (testumfeld-1.0)
Silas am 6.12.2026: «Der Trainingsplan arbeitet immer noch nicht intuitiv genug. Ich habe einen Stufentest am Donnerstag, es macht keinen Sinn, am Abend vorher Intervalle zu ballern. Wenn ich einen Stufentest von Hand setze, soll die Seite das checken … die Seite sollte mitdenken, bei jeder Anpassung überlegen, was das für einen Einfluss hat, und den weiteren Plan anpassen.»
- **Warum es so war:** Die Seite plant die Woche nach jeder Änderung neu (`V66UI.aendern` → `planen`, das gab es schon). Aber die Regeln kannten kein ruhiges Umfeld um einen Test: Es gab nur einen Abzug in der Bewertung, der nur für Einheiten galt, die ohnehin verschoben wurden, und das «locker vor dem Test» (`js/v64.js`, `vorTest`) gab es nur für Tests aus dem Testkalender, nicht für einen von Hand gesetzten. Eine harte Einheit auf ihrem eigenen Tag blieb darum stehen.
- **Neue Regeln (`js/v66.js`, `umfeld`, `testGrund`, `regelGrund`):** um einen Rad- oder Lauf-Stufentest gilt: *Tag davor* nichts Hartes und nichts Langes an Land; *Testtag* nichts anderes Hartes oder Langes; *Tag danach* nichts Hartes; *zwei Tage davor* keine harte Einheit derselben Sportart; zwei Tests an Tagen hintereinander nur ein Abzug (−60) mit Meldung. Schwimmen stört nicht. Eigene Festlegung nach den üblichen Vorgaben der Leistungsdiagnostik (24 bis 48 h ohne intensive Belastung vorher, volle Kohlenhydratspeicher, Erholung des Herz-Kreislauf-Systems 24 bis 48 h nach hoher Intensität), nicht Studienwerte.
- **Was die Seite tut:** (1) die Einheit geht auf den besten anderen Tag (wie bisher, aber mit den neuen Regeln); (2) geht kein Tag, wird eine harte oder lange Einheit an ihrem Tag locker («Grundlage», höchstens 60 min Rad oder 40 min Lauf), steht weiter für die ursprüngliche Einheit (`statt`) und kommt beim nächsten Umplanen zurück, wenn du den Test wieder verschiebst oder entfernst; (3) Eigenes, Festes, Vergangenes und die Woche davor ändert sie nie, sie meldet «Testumfeld: … (von dir gesetzt / Tag fest / Woche davor / kein anderer Tag passte)». «Zeit als Ziel» füllt am Tag davor und am Testtag nichts auf, «Verdichten» legt dort nichts hin. Ein Test am Sonntag bindet den Montag der nächsten Woche (`vortagBindet`).
- **Bericht (`js/v66-ui.js`, `js/v92.js`):** «Was sich geändert hat» zeigt zusätzlich ««VO2max» Do → So (Rad-Stufentest am Do: am Testtag nichts anderes Hartes)» und ««VO2max» am Mi → «Grundlage» (…)» je als eine Zeile mit Grund (`V92.ersatzAus`, `V92.zeilen` mit dritter Angabe); Meldungen «Testumfeld: …» erscheinen als Hinweis. Die Wissensseite (Verfügbarkeit) erklärt es mit Quellen.
- Tests: neu `tests/test_v9720.cjs` (14 Tests: Silas' Fall, zwei Tage davor, lange Einheit, anderer Sport, nichts passt, Eigenes und Festes, Woche davor, Test an Test, Zeit als Ziel, V92, zwei Abnahmen mit dem Simulator); angepasst `tests/test_v9700.cjs` (Cache-Name). Service-Worker-Cache neu benannt.
- **Ehrlich:** Die Fenster (1 Tag davor, 1 Tag danach, 2 Tage davor) sind meine Festlegung aus den Vorgaben der Diagnostikzentren, nicht aus einer einzelnen Studie. Nur eigene Änderungen (Test setzen, verschieben, Einheit ändern) lösen das Umplanen aus; ein Test, der im Kalender von selbst nachrückt, nicht. Ein Test am Montag schaut auf den Sonntag der Vorwoche nur mit einer Meldung zurück (die Vorwoche wird nicht umgebaut). Leck-Prüfung nicht gelaufen (`SPUREN_PW` fehlt in dieser Sitzung), iPhone nicht geprüft.

## V9.72.0 · 06.12.2026 · Zwischenpunkte ohne Abstecher, Strassen folgen als Normalfall (abstecher-weg-1.0, kein-weg-1.0, teilen-4.0)
Silas am 6.12.2026 nach dem zweiten Bildschirmvideo: «die Zwischenpunkte machen keinen Sinn» und «kann man das so einstellen, dass es eigentlich immer den Strassen folgt? das andere brauche ich nie, ausser in den Bergen, wo es keine Wege hat, und keine Skitouren».
- **Kein Abstecher zum Zwischenpunkt (`abstecher-weg-1.0`, `js/route.js` `RT.abstecherKuerzen`, `RT.legVerbinden`):** Der automatische Zwischenpunkt («Mitte der Luftlinie») lag oft abseits der Strasse; die Route fuhr hin und wieder zurück (Spitze im Verlauf). Beim Zusammensetzen der beiden Hälften wird der Hin-und-zurück-Teil jetzt entfernt: die Punkte am Ende der ersten und am Anfang der zweiten Hälfte, die genau rückwärts übereinander liegen (BRouter liefert gleiche OSM-Punkte), werden gekürzt, samt den Wegstücken (Kanten, Längen neu). Unter 20 m Länge wird nichts gekürzt. Der Zwischenpunkt gilt dann als `abseits` (liegt nicht mehr auf der Route).
- **Keine Ringe, kurzer Hinweis (`teilen-4.0`):** Die kleinen Ringe für automatische Zwischenpunkte auf der Karte entfallen; der Hinweis heisst nur noch «Lange Strecke in Teilen gerechnet.» (statt der langen Beschreibung mit «Mitte der Luftlinie», «Zwischenziel» und Punkt auf der Spur). Gemerkte Zwischenpunkte (14 Tage) und die Teilung selbst bleiben.
- **Strassen folgen ist der Normalfall (`kein-weg-1.0`, `js/routen-ui.js` `legsFor`, `RT.keinWegFehler`):** «Neu» schaltet «Strassen folgen» wieder ein (wie der Sportwechsel); die gerade Linie gibt es nur noch von Hand (Schalter «Gerade Linie») oder automatisch für einen einzelnen Abschnitt, wenn der Server sagt, dort gebe es kein Wegnetz (`position not mapped`, `no track found`, `target island`): Berge ohne Wege. Der Abschnitt ist als Ersatz gekennzeichnet (`legInfo.ersatz`) und steht in den Hinweisen: «Abschnitt X → Y: kein Weg gefunden, gerade Linie (nicht geprüft)». Nur die Hauptberechnung bekommt die Ersatzlinie, nicht die Alternativen; Zeitüberschreitung, Dienst gestört und «zu lang» bleiben Fehler wie bisher. Skitouren laufen weiter über die Skirouten-Logik.
- Tests: neu `tests/test_v9720.cjs` (8 Tests); angepasst `tests/test_v9670.cjs`, `test_v9680.cjs`, `test_v9700.cjs` (neue Texte, `teilen-3`/`4`) und die Cache-Namen-Prüfungen älterer Tests; `tools/durchklick_teilen.py` (kurzer Hinweis, keine Ringe).
- **Ehrlich:** nicht gegen einen echten BRouter-Server geprüft (aus der Entwicklungsumgebung nicht erreichbar); das Kürzen ist mit der echten Antwort-Fixture und erfundenen Abstechern getestet. Ob die Ersatzlinie in den Bergen so ausgelöst wird, zeigt erst der Versuch auf dem iPhone.

## V9.71.0 · 06.12.2026 · «Nach dem Training» in der Aktivität, Aktivität und Kalender nach enduco, Ampel still (nachher-in-aktivitaet-1.0)
Silas am 6.12.2026 (Bildschirmaufnahmen): «der Text der Ampel verschwindet, Rückgängig brauche ich nicht – wenn ich mal entschieden habe, bleibt es so»; «bei den einzelnen Aktivitäten die Notizmöglichkeit in die Aktivität verpacken, so dass ich beim Draufklicken eine Notiz setzen kann»; «das Layout mehr nach enduco machen, wenn man die Aktivität anklickt»; «den Kalender auch mehr nach enduco».
- **Ampel still (`M.banner` in `js/v74-ui.js`, ampel-still-1.0):** ist heute entschieden (angepasst oder «wie geplant»), steht auf Heute keine Karte mehr: kein langer Text, kein «Rückgängig», kein «Doch anpassen». Die Gründe zeigt weiter die Kachel «Erholung». Die Frage «Heute lieber locker?» (solange sie offen ist) und der Ruhetag bei Krankheitszeichen bleiben. Plan, Daten und Logik (`V74UI.trotzdem` usw.) unverändert.
- **«Nach dem Training» in der Aktivität (`V81UI.karte` in `js/v81-ui.js`, nachher-in-aktivitaet-1.0):** die blaue Leiste unter jeder Aktivität auf Heute und im Tagesblatt entfällt (`V81UI.zeile` entfernt). Dafür steht in der Aktivität (Explorer) die Karte «Nach dem Training»: oben, was erfasst ist (RPE, Gefühl, Erwartung, Notiz), Antippen klappt dieselben Felder wie bisher im Blatt auf (RPE, Gefühl, Erwartung, Intervalle, Magen/Energie ab 60 min, **Notiz**, Puls zur Leistung), «Speichern» schreibt in dieselbe Liste «rpe» wie bisher. Blatt und Karte teilen sich den Aufbau (`kontext`, `felderHtml`, `binden`). Das Datenformat ist unverändert: ein Eintrag braucht weiter eine RPE (nur Notiz ohne RPE speichert nicht).
- **Notiz sichtbar (`V81UI.notizKurz`, `js/v7-ui.js` `M.aktKarte`):** hat eine Aktivität eine Notiz, steht sie als eine Zeile in der Karte der Aktivität auf Heute; ohne Notiz kein Platz dafür.
- **Aktivität nach enduco (`kopfHtml` in `js/explorer.js`, `V81UI.passtZu`, `css/v6.css`):** Etikett «Aktivität · Sportart», grosser Titel, Chips (Datum, Indoor/Garmin, Eignung für Puls-/Pace-Vergleiche), Kennzahlen-Karte (Dauer, Distanz, TL) und eine Karte «Mein Plan» mit zwei Zeilen geplant → absolviert (Dauer, TL) statt eines Textblocks. Die Versionskennung «(laufvergleich-1.1)» steht nicht mehr im Text (nur noch im `title`). Wortlaut der Aussagen unverändert.
- **Kalender (`css/v6.css`, kalender-enduco-1.1):** die Wochenleiste zeigt den Titel «Grundlage | Belastung 1» ganz (Zeitraum darunter) statt «Belastu…»; Wochen-Pillen mit zwei Sportarten werden nicht mehr am Rand abgeschnitten (kleinere Zeichen, höchstens zwei Punkte); Titel erledigter Tage etwas kräftiger. Aufbau und Daten unverändert.
- Tests: neu `tests/test_v9710.cjs` und `tools/durchklick_aktivitaet.py` (Chrome, Demo, iPhone-Format: Leiste weg, Kopf, Karte aufklappen, ohne RPE gesperrt, speichern, Notiz auf der Karte); `tests/test_v98.cjs` auf «keine Karte, kein Rückgängig» angepasst; bei älteren Tests nur das erlaubte Muster des Cache-Namens erweitert. Service-Worker-Cache neu benannt, Demo neu erzeugt. Aufgesetzt auf V9.70.0 (Werte im Diagramm), das eine parallele Sitzung veröffentlicht hatte.
- **Ehrlich:** auf dem iPhone nicht geprüft, nur in Chrome mit der Demo (390 × 844 dunkel). Die Zeitangaben stehen weiter als h:mm:ss (das ist ein eigener, noch offener Auftrag), «41.6 km» mit Punkt wie bisher. «Rückgängig» gibt es für heute nicht mehr: wer es sich anders überlegt, ändert den Plan im Kalender.

## V9.70.0 · 06.12.2026 · Werte im Diagramm, Anstiege im Profil, lichtere Windpfeile, weniger Text (werte-im-graf-1.0, anstiege-im-graf-1.0, teilen-3.0, texte-kurz-1.0)
Silas am 6.12.2026 nach dem Ausprobieren des Planers (mit Bildschirmvideo): «es konnte keine Strecke gerechnet werden, es wurden lediglich Punkte miteinander verbunden», «eine ganze Kiste mit Anstiegen … im Graf die Anstiege sehen, die einzelnen aufklappen», «beim Wind fast zu viele Pfeile», «beim Wetter steht der Text immer noch unten in einer Box … alle Infos im Graf, auch km und Höhe beim Längsprofil», «es sind immer noch zu viele Texte».
- **Werte im Diagramm (`js/routen-ui.js`: `streifenWert`, `drawCursor`, `overlayStreifen`, `wetterAus`):** An der Cursor-Stelle steht der Wert in jedem Streifen selbst (Temperatur in °C, Regen «trocken» oder mm/h, Wind «Gegenwind/Rückenwind/seitlich» in km/h, UV-Stufe, im Tempo-Reiter das Tempo). Die Fahne am Cursor nennt km, Höhe, Steigung (↗/↘ in %), Uhrzeit und je nach Reiter Belag, Wegart oder Zugang. An den Streifen stehen Ø-Temperatur, Regensumme und die Windanteile («Rückenwind ▲ N %», «Gegenwind ▼ N %»). Der Textkasten unter dem Diagramm ist weg: keine Kopfzeile «Dauer · Ø °C · Σ mm» mehr, keine Windanteile als Satz, der Info-Kasten ohne Cursor leer und ohne grauen Hintergrund; es bleiben Warnungen zum Zugang, der Knopf «Zwischenziel hier», «Zum Mitnehmen» und das «i».
- **Anstiege im Profil (`kletterMarken`, `klettererMarken`, `renderKletterKarte`):** Im Reiter Anstiege stehen die bis zu neun grössten Anstiege als nummerierte Marken im Höhenprofil (in Streckenreihenfolge, mindestens 24 Bildpunkte auseinander). Antippen einer Marke zeigt eine Karte mit km von–bis, Länge, Höhenmeter, Ø und maximaler Steigung, Höhe von → bis und «Auf der Karte zeigen». Die Tabellen aller Anstiege und Abfahrten liegen zugeklappt hinter einer Zeile «Alle Anstiege und Abfahrten (N)».
- **Windpfeile lichter (`RT.windPositionsZoom`):** Abstand 52 statt 40 Bildpunkte, höchstens 160 statt 220 je Ausschnitt; das Grundraster (3 bis 20) bleibt.
- **Warum «nur Punkte verbunden» (aus dem Video):** (1) Der Schalter hiess im Zustand «an» wie die Handlung («Strassen folgen»); Silas tippte darauf und schaltete das Folgen damit aus, die Seite zeichnete dann wie angekündigt eine gerade Linie. Jetzt steht im Zustand «an» «✓ Strassen folgen», im Zustand «aus» «Gerade Linie» (der Tooltip nennt die Handlung). (2) Sehr lange Rad-Abschnitte (über 300 km Luftlinie) kommen vom öffentlichen BRouter-Server nur mit Abbruch oder gar nicht zurück (`teilen-3.0`): Rad-Abschnitte über 120 km Luftlinie rechnet die Seite jetzt gleich geteilt (`legsFor`: `VORAB_M`, `RT.teileStrecke(…, { vorabLuft })`), statt zuerst den Abbruch abzuwarten.
- **Weniger Text (`texte-kurz-1.0`, `js/v59.js` `V.kurz`):** In allen Blättern kommen lange Erklärabsätze (reine `<p class="hint">` ab 110 Zeichen, ohne id, role, aria-live, data-… und ohne Knöpfe/Links darin) hinter ein «i» (`details.rp-i`), auch beim späteren Neuzeichnen eines Blatts. Meldezeilen, Warnungen, die Dosierung der Lauf-/Schwimmübungen (`hint voll`) und kurze Hinweise bleiben sichtbar. «Woche einstellen»: der Text «Vergangen – nur lesen.» ist weg, vergangene Tage stehen nicht mehr in der Liste (ausser ganze Woche vergangen; ein Renntag bleibt).
- Tests: neu `tests/test_v9700.cjs` (11 Tests); angepasst `tests/test_v9410.cjs` (Schalter), `test_v9510.cjs` (Fahne), `test_v9600.cjs` und `test_v9650.cjs` (Windpfeile, Streifenbeschriftung), `test_v9680.cjs` (Teilen) und die Cache-Namen-Prüfungen älterer Tests; `tools/durchklick_planer.py` (498 Schritte: Wert im Streifen, Fahne, kein Textkasten, Anstiege-Marken und -Karte mit hügeliger Attrappe), `tools/durchklick_heute.py` (Hinweis liegt hinter dem «i»). Service-Worker-Cache neu benannt, Demo neu erzeugt.
- **Ehrlich:** nicht gegen einen echten BRouter-Server geprüft (aus der Entwicklungsumgebung nicht erreichbar); ob die gleich geteilten langen Rad-Strecken auf dem iPhone durchlaufen, zeigt erst der Versuch. Das Aussehen der Marken und Werte ist im Chrome-Durchklick (iPhone-Format, dunkel/hell) gesehen, nicht auf dem Gerät.

## V9.69.0 · 06.12.2026 · Lauf-Stufentest mit Piepton zum Wenden (lauftest-wende-1.0)
Silas am 6.12.2026: Den Lauf-Stufentest will er von zu Hause aus laufen (hin und zurück zur Haustür, dort Laktat messen), «Piepton bei der Mitte der Stufe, mit den gleichen Stufen jeweils»; als Vorlage, beliebig wiederholbar; Rad ohne Piepton (Rolle), beide von der Seite aus planbar.
- **Protokoll (`V64.TEST_PROTOKOLL.lauf.wende`, `tools/workouts.py` `LAUF_TEST["wende"]`):** jede der 8 Lauf-Stufen (10,3 bis 17,3 km/h, +1 km/h) besteht aus zwei gleichen Hälften zu 2:15; der Schrittwechsel der Uhr piept = wenden. Stufen, Tempo, Pausen mit Taste und Dauer (70 min) bleiben. Das Rad bleibt unverändert (16 Schritte, kein Wendepunkt).
- **Vorlage und Einheit (`js/v64.js`):** Stufentext «nach 2:15 wenden (Piepton), danach Laktat messen», Ablauf mit einer Zeile zu den zwei Hälften (am Ende jeder Stufe wieder am Ausgangspunkt, z. B. an der Haustür beim Laktat messen), draussen auf trockener, flacher Strecke, Laufband mit 1 % Steigung.
- **Export (`V66.garminTest` in `js/v66.js`, `tools/workouts.py`):** der Lauf-Test geht mit 25 statt 17 Schritten nach Garmin (zwei Intervall-Schritte je Stufe, Tempobereich ±0,06 m/s in beiden); `garmin_senden.py` prüft und liest die Schritte wie bisher. `V66.VERSIONS.lauftest`.
- **Auswertung:** die Laktat-Zuordnung nimmt die Stufe als Ganzes (270 s); `tools/workouts.py --protokolle` fasst die Hälften zu einer Stufe zusammen, damit JS und Python dasselbe Protokoll vergleichen.
- Tests: neu `tests/test_v9690.cjs` (6 Tests); `tests/test_v9640.cjs` und `tests/test_tools.py` auf 25 Schritte und Hälften angepasst. Service-Worker-Cache neu benannt.
- **Ehrlich:** nicht auf der Uhr gelaufen; ob der Schrittwechsel hörbar piept, hängt von den Ton-Einstellungen der Uhr ab (vor dem Test kurz prüfen).

## V9.68.0 · 06.12.2026 · Zwischenpunkte klüger wählen, gelungene Teilungen merken (teilen-2.0)
Silas am 6.12.2026 auf die Frage, was als Nächstes kommt: «Teilen mit Wegnetz-Analyse».
- **Dein Wegnetz als Hinweis (`RSP.netzPunkte` in `js/route-spuren.js`):** Beim Teilen sucht die Seite Stellen auf DEINEN eigenen Spuren der passenden Sportart in einem Streifen um die Luftlinie (Breite 12 % der Länge, mindestens 5 km; nur das mittlere Stück, t 0,2–0,8; Zellen von 2 km). Ein echter Punkt einer deiner Fahrten liegt auf einem Weg, den der Server kennt und für diese Sportart zulässt; ein Punkt auf der Luftlinie kann dagegen im See oder Fels liegen («Punkt zu weit vom Wegnetz» und verschwendete Anfragen). Je Zelle der Punkt, der der Luftlinie am nächsten liegt, und die Zahl der verschiedenen Spuren. Es rechnet im Gerät, es wird nichts gesendet; es gilt der Schalter «Eigene Spuren» (Mehr).
- **Bewertung (`RPASS.teilPunktzahl`, `RPASS.teilKandidaten`):** alle Kandidaten (Stellen auf eigenen Spuren, Pässe, Luftlinie 50/42/58 %) bekommen eine Punktzahl (kleiner ist besser): 4 × Umweg der Luftlinie über den Punkt + 0,3 × Abstand von der Mitte (der Server schafft beide Hälften nur, wenn keine zu lang bleibt) − 0,12 für einen Pass (echter Übergang) − bis 0,08 für eine Spur-Stelle (je mehr Spuren, desto besser) + 0,4 für die Mitte der Luftlinie (nicht geprüft). Kandidaten, die weniger als 5 km auseinanderliegen, zählen einmal. Vorher: Pässe nach kleinstem Umweg, dann Luftlinie. Beispiel Chur → Realp im Sommer: Stelle auf eigener Spur, dann Oberalp (auf dem Weg), Lukmanier, erst danach Klausen (Umweg) und die Luftlinie. **Die Gewichte sind Annahmen und nicht am echten Server abgestimmt.**
- **Merken (`RT.merkerSchluessel/-Lesen/-Schreiben`, Speicher `teilmerker` im Gerät):** Gelang ein Abschnitt nur geteilt, merkt die Seite den Zwischenpunkt je Abschnitt (Start und Ziel auf rund 1 km, getrennt nach Rad und zu Fuss), 14 Tage, höchstens 20 Abschnitte, je 3 Punkte. Beim nächsten Mal (andere Variante, nächster Start, anderer Tag) kommt der gemerkte Punkt zuerst und der aussichtslose Versuch am Stück entfällt (der kostete bis zur Zeitgrenze von 30 s). Gemerkt wird nur, was in der fertigen Strecke steckt. Geht der gemerkte Punkt nicht mehr, probiert die Seite die übrigen Kandidaten (und danach wie bisher den Abschnitt am Stück). Der Hinweis sagt «(vom letzten Mal gemerkt)»; ein eigener Zwischenpunkt von dir ändert den Abschnitt und damit den Schlüssel.
- **Hinweistext:** nennt den Pass, «einen Punkt auf deiner Spur vom <Datum>» oder «einen Zwischenpunkt (Mitte der Luftlinie)». Die Ortssuche der Pässe läuft gleichzeitig statt nacheinander.
- **Ehrlich:** weiter nicht gegen einen echten BRouter-Server geprüft; die Wirkung zeigt erst dein iPhone. Eine «Analyse des Wegnetzes» im Sinn von «Karte der Strassen abfragen» ist es nicht: dafür gibt es hier weder geprüfte Schnittstelle noch Einwilligung. Dein Wegnetz kennt nur, wo du gefahren bist; in neuem Gelände bleiben Pass und Luftlinie.
- Tests: neu `tests/test_v9680.cjs` (16 Tests: Spur-Stellen, Bewertung, Merker, Meldung gelungener Teilungen, Einbau, Datenschutz, Doku); `tools/durchklick_teilen.py` erweitert (43 Schritte: eigene Spuren als Zwischenpunkt, zweiter Anlauf ohne Versuch am Stück, unbrauchbarer gemerkter Punkt, nichts klappt trotz gemerktem Punkt: nur ein Versuch geteilt und einer am Stück); Test von V9.67.0 und Cache-Namen in älteren Tests nachgeführt.

## V9.67.0 · 06.12.2026 · Lange Strecken teilt die Seite selbst (teilen-1.0)
Silas am 6.12.2026: bei einem langen Abschnitt ging es «nicht ohne Zwischenziel» (Server bricht ab); auf die Frage, was als Nächstes kommt: «Lange Strecken automatisch teilen».
- **Teilen im Fehlerfall:** Bricht der Server einen Abschnitt ab oder braucht er zu lange («operation killed by timeout», Zeitüberschreitung nach 30 s), sucht die Seite einen Zwischenpunkt, rechnet beide Hälften einzeln und setzt sie zu EINEM Abschnitt zusammen (`RT.teileStrecke`, `RT.legVerbinden`, `RT.zuLangFehler` in `js/route.js`). Für alles danach (Wegpunkte, Gravel, Ankunftszeiten, Wetter) sieht das wie ein ganz normaler Abschnitt aus: es bleibt ein Abschnitt je Wegpunktpaar. Was am Stück klappt, wird nicht angefasst (kein Mehraufwand im Normalfall).
- **Welche Zwischenpunkte (`RPASS.teilKandidaten` in `js/paesse.js`):** auf dem Rad zuerst Pässe ungefähr zwischen den Punkten (kleinster Umweg zuerst, im geplanten Monat nicht üblicherweise gesperrte), die genaue Lage kommt wie beim Tipp «Zwischenziel» aus der swisstopo-Ortssuche (einmal je Pass gemerkt); dann Punkte auf der Luftlinie bei 50 %, 42 % und 58 %. Zu Fuss und beim Laufen (auch Trail) nur die Luftlinie; die Skitour rechnet über einen eigenen Weg und teilt nicht. Geht ein Punkt nicht (kein Wegnetz in der Nähe, wieder zu lang), kommt der nächste; höchstens vier Punkte je Stufe.
- **Grenzen, damit der öffentliche Server geschont wird:** höchstens zwei Stufen (bis zu vier Teile), höchstens 12 Anfragen für einen Abschnitt (je Variante), nichts unter 25 km Luftlinie (zweite Stufe 15 km). Fehler wie «Punkt zu weit vom Wegnetz» oder «keine Verbindung» führen nie zum Teilen. Klappt nichts, bleibt der ursprüngliche Fehler mit dem Tipp «Zwischenziele setzen» stehen. Alternativen und Sperrflächen (`alt`, `nogos`) teilen nicht. «Zu lang» löst kein Neuhinterlegen des Rennradprofils mehr aus.
- **Sichtbar:** unter «Hinweise» steht «Automatisch geteilt: … Die Route führt darum durch <Pass oder Mitte der Luftlinie>. Eine andere Strecke: selbst ein Zwischenziel setzen.» (Warnfarbe); auf der Karte ein kleiner Punkt (Klasse `rp-pin teil`, nicht verschiebbar) am Übergang; während der Berechnung «eine lange Strecke wird geteilt, weil der Server sie nicht am Stück schafft».
- **Ehrlich:** gegen einen echten BRouter-Server nicht geprüft; Tests und Durchklick simulieren «Abbruch ab N km Luftlinie». Die Route über einen Zwischenpunkt kann eine andere sein als die beste am Stück (und über einen Pass, den man nicht wollte); das Zwischenziel dann selbst setzen. Pass-Koordinaten der Tabelle sind rund 1 km genau, die Ortssuche korrigiert das, wenn sie erreichbar ist.
- Tests: neu `tests/test_v9670.cjs` (14 Tests: Fehlerarten, Zusammensetzen mit echtem Fixture, Teilen/Rekursion/Grenzen mit Attrappen, Kandidaten aus der Pass-Tabelle, Einbau, Doku); neu `tools/durchklick_teilen.py` (Chrome, Demo, iPhone-Format, Attrappen-BRouter bricht ab N km ab: Rennrad einmal und zweimal geteilt, Wandern nur Luftlinie, nichts klappt, alles am Stück); Cache-Namen in älteren Tests.

## V9.66.0 · 06.12.2026 · Ladezeit weiter gesenkt, Berichtigung der Messung (start-schneller-2.0)
Silas am 6.12.2026 auf die Frage, was als Nächstes kommt: «Ladezeit weiter senken».
- **Berichtigung zu V9.65.0:** Die dort genannten Messwerte des zweiten Starts waren falsch gemessen (siehe oben). `tools/messen_start.py` (jetzt start-messen-2.0) sperrt Fremddienste über `--host-resolver-rules` statt Anfragen abzufangen und zählt serverseitig, wie oft `data.enc.json` ganz (200) oder unverändert (304) ausgeliefert wurde; ausgewiesen werden erster und zweiter Start. Dass der zweite Start nur noch nachfragt (304, auch mit aktivem Service Worker), ist so bestätigt.
- **Base64 schneller (b64d):** `Uint8Array.from(atob(s), fn)` rief für jedes der rund 7 Millionen Zeichen der Daten eine Funktion auf (rund 650 ms auf einem 3-fach gebremsten Gerät, grösster einzelner Posten im Profil); jetzt eine Schleife in ein fertig angelegtes Feld (Node: 380 → 18 ms für 4 MB, im Profil 47 ms). In `index.html` und im Tresor `js/v5-ui.js`.
- **Service Worker (sw.js, Cache `notebook-v9660-start-schneller-2026-12-06`):** (1) Es wird nur noch in den Speicher geschrieben, was neu ist (ETag oder Last-Modified anders); vorher wurden bei jedem Start rund 80 Dateien und die 5 MB Daten neu geschrieben. (2) Kommt vom Netz innerhalb von 4 s keine Antwort (schwache Verbindung), antwortet die gespeicherte Kopie; die Anfrage läuft weiter und füllt den Speicher für den nächsten Start (vorher wartete die Seite, bis der Browser aufgab). Ohne gespeicherte Kopie wird weiter auf das Netz gewartet. Netz-zuerst bleibt: neue Fassungen erscheinen wie bisher gleich beim nächsten Öffnen.
- **Gemessen** (gebremstes Gerät: CPU 3-fach, 9 Mbit/s, 170 ms; echte Daten, nur Zahlen; die Bremse gilt nicht für Anfragen des Service Workers, deshalb zeigt «bereit nach» den Gewinn an Übertragung nicht): Passwort bis die Abfrage weg ist (erster Start) V9.64.0 8,3 s → V9.65.0 6,2 s → V9.66.0 5,5 s; zweiter Start bereit 2,2 s → 2,3 s → 1,6 s; Server liefert `data.enc.json` im ersten Start in V9.64.0 zweimal ganz (Seite und Installation des Service Workers), danach einmal; im zweiten Start in V9.64.0 ganz, seit V9.65.0 nur «unverändert». Die Streuung der Messungen liegt bei etwa ±0,3 s.
- **Was bleibt (Hauptthread beim Start, 3-fach gebremst rund 1,8 s):** Skripte lesen und übersetzen (3,2 MB, rund 80 Dateien), `JSON.parse` und Entschlüsseln der Daten, Datumsfunktionen in `formkurve.js` (`isoOf`, `dayNum`). Das Bündeln der Skripte bringt über HTTP/2 wenig und braucht einen Bauschritt, den eine Parallelsitzung leicht vergisst (Seite liefe mit altem Code); darum nicht gebaut. Das erste Anmelden auf einem Gerät braucht wegen der Schlüsselableitung (PBKDF2) einmalig etwa 3 s Rechenzeit, danach ist der Schlüssel gespeichert.
- Tests: neu `tests/test_v9660.cjs` (Base64, Service Worker simuliert, Messwerkzeug, Doku); Cache-Namen in älteren Tests.

## V9.65.0 · 06.12.2026 · Planer ruhiger und schneller: Pins sofort, Gravel eine Warnung, Wetter in der Grafik, Pässe (planer-ruhig-1.0)
Silas am 6.12.2026 nach Video und Bildern zum Routenplaner: «berechnung geht mega lang», Punkt B nicht sichtbar beim Tippen, zu viele Gravel-Texte und Knöpfe, die Rennrad-Route fuhr trotz Heatmap über Kies, Wetter-Unterreiter unnötig und Wind blau/rot unklar, Ladezeit der Seite, Pässe, MTB gegen Gravel. Auf seine Antwort «du kannst alle auf einmal bauen» alles in einer Etappe.
- **Pins sofort:** `setVias` ruft `renderMarkers()` vor der Berechnung auf; der neue Punkt bekommt die Klasse `neu` (Ring wächst 0,7 s und verblasst, reiner CSS-Ring als `::after`, weil MapLibre den Pin per `transform` verschiebt) und löst `haptik()` aus (iPhone hat keine Vibration; ab iOS 18 ein Tipp-Feedback über ein verstecktes Schalter-Feld in der Tipp-Geste, sonst bleibt der Ring). Bei `prefers-reduced-motion` ruht der Ring.
- **Route kräftiger, Windpfeile:** Steigungsfarben `--rp-steig-*` gesättigter (Blau/Orange/Rot), Linie breiter; Windpfeile grösser und dichter (`px` 40, `minStep` 300 m, `maxN` 220; Tests von V9.60.0 angepasst).
- **Gravel (gravel-ruhig-1.0):** EINE aufklappbare Warnung «Achtung: Gravel-Abschnitte · Anzahl · km» (`details#rp-g-det`), darin je Abschnitt eine Zeile (km von–bis, Meter, Art, Weg). Antippen einer Zeile markiert den GANZEN Abschnitt auf der Karte (Quelle `rt-grv`, Ebenen `rt-grv-dash`/`-case`/`-sel`), zoomt hin und stellt den Cursor; ebenso das Antippen der Route an einer Gravel-Stelle (`gravelBei`). Weg sind «Rest-Gravel…», «Ein Wegpunkt liegt selbst auf Gravel» und die langen Umfahrungstexte; geblieben ist «Umfahrung suchen» mit «Übernehmen»/«Auf der Karte zeigen» im aufgeklappten Feld. Das Feld erscheint nur beim Rennrad.
- **Rennrad-Profil gravel-rt-1.2** (`brouter/rennrad-asphalt.brf`): Ursache gefunden – `smoothness=good/excellent` machte auch Kies zu «befestigt»; jetzt zählt die Glätte nur, wenn gar kein `surface` da ist. Kosten für unbefestigte Radwege 25 (vorher 15), Wohnstrassen, Nebenstrassen und Feldwege höher. **Grenze:** an echten BRouter-Antworten nicht prüfbar (kein Zugang); ob die Route der Heatmap folgt, zeigt sich erst am iPhone. Der Server holt das Profil beim ersten Mal neu (`RT.VERSIONS.gravel`).
- **Wetter (wetter-grafik-1.1):** keine Unterreiter und keine Symbolzeile mehr; die vier Streifen (Temperatur °C, Regen mm/h, Wind km/h, UV-Index) tragen ihre Beschriftung, Höchst-/Tiefstwerte stehen als Zahl in der Kurve (`ovv`), im Wind steht «Rückenwind ▲» (blau) und «Gegenwind ▼» (rot) mit der Schwelle, der UV-Streifen heisst «UV-Index (Stärke der UV-Strahlung)». Keine Legendentabelle mehr; «Zum Mitnehmen» (Empfehlungen) und die Erklärung von Blau/Rot und UV stehen hinter aufklappbaren Feldern. Der Wetter-Reiter färbt die Karte nach Temperatur.
- **Schneller (schnell-1.0):** `RT.gate().leere()` wirft noch nicht gestartete Anfragen weg, sobald eine neue Berechnung beginnt (vorher liefen veraltete Teilstrecken weiter und blockierten die neue); die ruhigste Variante wird erst nach den beiden ersten nachgerechnet (`ruhigNachrechnen`); die untere Leiste zeigt den Fortschritt («Teilstrecke 2 von 4»); schon während der Berechnung steht die gestrichelte Entwurfslinie. Lange Strecken, die der Server abbricht, führen jetzt zu einem Tipp «Zwischenziel setzen» (`RPASS.zuLang`).
- **MTB = Singletrails (mtb-trail-1.0):** MTB nimmt standardmässig das MTB-Profil (reine Fusswege gesperrt, Trails bevorzugt); der Haken «Singletrails bevorzugen» (an) schaltet auf Forst- und Kieswege wie bei Gravel um. Der Hilfetext sagt: für lange Touren Gravel nehmen.
- **Pässe (paesse-1.0, neu `js/paesse.js`):** liegt ein Pass auf der Rad-Route, steht über der Route (zum geplanten Startmonat) «üblicherweise gesperrt (Dez–Mai)», «Sperre üblich …, Schnee und kurzfristige Sperren möglich» oder «ganzjährig offen, Schnee und Eis möglich», mit Link zum TCS. **Das sind übliche Sperrmonate (TCS-Übersicht, 6.12.2026), nicht der heutige Zustand.** Eine Live-Abfrage ist bewusst nicht gebaut (das TCS nennt weder Schnittstelle noch Regeln für automatische Abfragen). Dazu «Auch möglich: über Oberalppass / Lukmanierpass …» (bis drei Pässe, die ungefähr zwischen Start und Ziel liegen, Umweg höchstens 35 %, mindestens 8 km von Start und Ziel): Antippen setzt ein Zwischenziel (genaue Lage über die swisstopo-Ortssuche, sonst die Tabellenkoordinate).
- **Start (start-schneller-1.0):** `data.enc.json` wurde bei jedem Start mit Zeitstempel und `no-store` ganz neu geladen (rund 5 MB). Jetzt beginnt der Abruf schon im `<head>` (läuft parallel zu den rund 80 Skripten) mit `cache: "no-cache"`: der Server wird nur gefragt, und ist nichts neu, kommt keine Kopie (304). Die Prüfung «Neue Daten – antippen» bleibt ein Kopfabruf. `tools/messen_start.py` misst die Ladezeit (Chrome headless, CPU 3-fach, Netz 9 Mbit/s und 170 ms; druckt nur Zeiten). **Messung (nur Zahlen):** berichtigt in V9.66.0 – die hier zuerst genannten Werte (zweiter Start «0 kB» und «rund 0,6 s») stammten aus einer fehlerhaften Messung (das Abfangen der Anfragen schaltete den Zwischenspeicher des Browsers ab, und bei Antworten des Service Workers meldet der Browser keine Übertragungsgrösse). Richtig ist: der zweite Start fragt `data.enc.json` nur noch nach (der Server liefert «unverändert», 304), siehe V9.66.0.
- Nicht verändert: Wandern, Laufen, Skitour (noch nicht ausprobiert); keine Datenänderung.
- Tests: neu `tests/test_v9650.cjs`; angepasst `tests/test_route.cjs`, `tests/test_v9510.cjs`, `tests/test_v9600.cjs`, `tests/test_v9630.cjs` und die Cache-Namen in den älteren Tests; `tools/durchklick_planer.py` (474 Schritte, neue Wetter-Oberfläche, `rp-ideen`).

## V9.64.0 · 06.12.2026 · Tests gehen automatisch weiter, Hinweis auf der Heute-Karte (tests-automatisch-1.0)
Silas am 6.12.2026 auf die Frage aus V9.62.0: «die tests dürfen automatisch weiter gehen». Dazu sein Hinweis, die Seite zeige noch den Stand von gestern: Garmin hatte für die Nacht noch keine Schlaf- und HRV-Werte geliefert (Band um 07:51 synchronisiert, Puls aufgezeichnet, aber keine Schlafauswertung); die Updates waren in Ordnung, die Heute-Karte sagte es nur nicht.
- **Rad-Stufentest nach Garmin und Zwift, Lauf-Stufentest nach Garmin:** `V66.garminGrund` sperrt nur noch Tests ohne Stufen (CSS-Test beim Schwimmen bleibt bei den Test-Workouts). `V66.garminTest(e)` baut die Schritte aus den Stufen der Einheit: Rad je Stufe Zeit und Leistungsbereich ±2 W (Einfahren 120 und 140 W mit Ziel, Ausfahren ohne), Lauf je Stufe Zeit und Tempobereich ±0,06 m/s, Einlaufen und Auslaufen ohne Ziel, die Pause dazwischen als «recovery» mit Tastenende (Lap-Taste, Laktat messen, kein Zeitlimit). `V66.zwiftText` schreibt den Rad-Test als Warmup/Hauptteil/Cooldown in Prozent der Zwift-FTP (Watt = Prozent × FTP, auf ganze Prozent gerundet; ohne Zonenprofil für das Ausfahren wird nichts geraten).
- **`tools/garmin_senden.py`:** die Prüfung vor dem Hochladen nimmt beim Laufen eine «recovery»-Pause mit `lap.button` an (ohne Dauer, ohne Ziel, nicht in einer Wiederholung); die Rücklese vergleicht sie nach Art und Ende (Garmin gibt dafür keinen oder einen leeren Wert zurück).
- **Heute-Karte:** fehlen die Morgenwerte von heute, steht «Stand 5.12.2026 – die Morgenwerte von heute fehlen noch (Band mit der Garmin-App synchronisieren, das nächste Update holt sie)», wie in der Analyse. Vorher stand nur «Stand, 5.12.2026».
- **Nicht geändert:** die Zeitpunkte (Rad-Test von Hand bis eine Woche voraus, automatisch am Vortag ab 23 Uhr wie jede Einheit); der Schlüssel für Intervals.icu im Nacht-Update steht weiter auf «HIER-EINTRAGEN», solange nach Zwift nichts geht (gilt für alle Rad-Einheiten); ob der Lauf-Test für Sa 9.1.2027 im Plan steht, entscheidet Silas (er geht dann wie jede Einheit).
- Tests: neu `tests/test_v9640.cjs` (8), `tests/test_v9461.cjs` (Hinweis), `tests/test_v66.cjs` (Sperre). Cache `notebook-v9640-tests-automatisch-2026-12-06`.

## V9.63.0 · 06.12.2026 · Planer: Text-Diät, Erklärungen hinter einem «i» (planer-text-diaet-1.0)
Silas am 5.12.2026 nach den Videos vom Planer: «Es hat einfach zu viele Texte auf der Seite, das macht sie unübersichtlich.» Befund im Projekt (`claude/befund-planer-text-wetter-05-12.md`, Punkt C); Wind und Wetter-Grafik waren V9.60.0.
- **Erklärungen hinter «i»:** 22 reine Erklärabsätze im Planer (Beschreibung der Sportart, Quelle, Methode, Grenzwerte, «Glättung», Hangneigung nach SLF, Rennrad-Varianten, Skitouren-Quelle, Prognose, Wind-Karte, Pausen …) tragen die Klasse `hint erkl`; `erklaerungen()` legt sie nach jedem Neuzeichnen hinter ein kleines rundes «i» (26 px, Tippfläche 44 px). Antippen zeigt den Text, nochmals antippen schliesst ihn; Absätze direkt nacheinander teilen sich ein «i». Der Text bleibt im Dokument, ist nur zugeklappt.
- **Bleibt sichtbar:** Zustimmungstexte (Wetter, BRouter, swisstopo, Datenschutz-Satz), Warnungen, Fehler, «Wegende wird gesucht …», Rest-Gravel am Wegpunkt, Empfehlung der Variante.
- **Gruppen:** «Ankunft an den Wegpunkten» und «Wetter, Dienste, Eigene Spuren» sind zugeklappte Gruppen (Kopfzeile 44 px); die Behälter behalten ihre Kennungen, leere Gruppen verschwinden. «Herkunft, Methode, Annahmen» war schon zu.
- **Doppeltes:** «Route wird berechnet …» steht nur noch im Statuskasten; im Fuss dreht nur noch der Spinner.
- **Bewusst nicht geändert:** Legendentabelle und Symbolzeile im Wetter (Daten, nicht Erklärung), Intensität (Bedienelement), Fuss (Summenzeile, Start/Wetter, Knöpfe), Meldungen zu Gravel und Schieben, Rechenzeit der drei Varianten.
- **Prüfung:** neu `tests/test_v9630.cjs` (7 Tests); `tools/durchklick_planer.py` 474 Schritte (Gruppe zu, kein Erklärabsatz offen, «i» auf und zu, Gruppe auf).

## V9.62.0 · 06.12.2026 · Stufentests als Vorlage: Rad ab 160 W, Lauf 8 Stufen, rote Laktat-Striche im Profil (stufentest-vorlage-1.0, fenster-ab-1.0)
Silas am 5.12.2026: «Den Lauf-Stufentest kannst du auch vorbereiten. Gibt es die auch als Trainingsvorlage?» und «macht es Sinn, die unteren Stufen zu fahren? … damit die Tests vergleichbar bleiben». Teil B des Auftrags «Training planen: Z1, Intensität anschreiben, Tests als Vorlage».
- **Eine Quelle (`V64.TEST_PROTOKOLL`, `V64.testSchritte`):** Rad: 10 min 120 W und 5 min 140 W Einfahren ohne Laktat, ab 160 W 5-min-Stufen mit Laktat (+20 W) bis zur Ausbelastung, Obergrenze 400 W, 10 min ausfahren (90 min bis zur Obergrenze). Lauf: 10 min einlaufen, 8 Stufen à 4:30 min von 10,3 bis 17,3 km/h (+1 km/h), nach jeder Stufe Pause mit Laktat (Taste, höchstens 2 min), 10 min auslaufen (70 min); die vorige Vorlage mit 9 Stufen bis 18,3 km/h war nicht zu erreichen. Die Dauer ist die Summe bis zur Obergrenze; der Test endet früher, wenn die Stufe nicht mehr zu halten ist (steht im Ablauf).
- **Vorlagen `test_rad` und `test_lauf`:** statt «Ablauf laut Protokoll im Testzentrum» jetzt mit echten Abschnitten und Stufen (`e.stufen`: Zielwert, Laktat-Marke, Text je Schritt). Art, Marke «Test», Last und Export bleiben wie bisher (Test = keine Trainingslast, Export nur über die Test-Workouts).
- **Profil wie bei Enduco:** Stufen steigen, Einfahren und Ausfahren niedrig, Farbe der Stufe aus dem Zonenprofil des Zielwerts (ohne Profil grau, nie geraten), **rote senkrechte Striche** am Ende jeder Stufe (Laktat; `V6.profilSVG` mit `p.marken`, Klasse `profil-lak`, Farbe `--bad`). In der Liste der Vorlagen, im Dauerblatt und auf der Einheit-Seite.
- **Einheit-Seite:** der Stufentest steht als einzelne Schritte (`V73.ausTeilen` mit `e.stufen`), je Stufe der Zielwert (Watt bzw. km/h und Pace); «Was mache ich?» fasst ihn in vier Zeilen zusammen (Einfahren, Stufen von … bis …, Ende, Ausfahren).
- **`tools/workouts.py`:** `RAD_TEST` und `LAUF_TEST` sind dieselben Zahlen wie in JS (`tests/test_v9620.cjs` vergleicht beide über `python3 -I tools/workouts.py --protokolle`); Rad ab 160 W mit zwei Einfahr-Schritten, `bis=400`; Lauf `stufen=8`. Die alte Datei «Stufentest Rad 120–300 W» bleibt unverändert.
- **`tools/schwellen.py` Fenster «ab» (fenster-ab-1.0):** bei Rad-Stufentests in 5-min-Stufen (Protokoll «rad-stufen…», bestätigte Tests ohne Protokollangabe an Stufen von 20 W erkannt) rechnen die **Vergleiche** zwischen Tests nur mit Stufen ab 160 W (`fenster_ab` in der Vergleichszeile), auch für die älteren Tests; Labor-Protokoll, Stufen von 40 W und Laufen ohne Fenster. LT1/LT2 und Methoden im Eintrag jedes Tests sowie der Referenzsatz bleiben unverändert (alle Stufen); das Fenster steht daneben als `fenster = {ab, einheit, n_stufen, unter_fenster, methoden}`. Die gespeicherten Rohdaten (`lactate`) bleiben unverändert. Fix: log-log stürzte bei fast gleichen Steigungen mit «math range error» ab. Die Protokoll-Erkennung der Vorschau nimmt auch Start 140/160 W.
- **Bewusst nicht gebaut:** automatischer Export von Tests nach Zwift/Garmin (heute gesperrt, `js/v66.js`; Frage an Silas offen); Hochladen des Lauf-Workouts in Garmin Connect (nur auf sein Ja).
- **Prüfung:** neu `tests/test_v9620.cjs` (13); `tests/test_tools.py` (neun neue Prüfungen, Lauf jetzt 8 Stufen); `tools/durchklick_stufen.py` 196 Schritte (Stufentest als Vorlage, 13 bzw. 8 rote Striche, Einheit-Seite mit Schritten, kein Überlauf, dunkel und hell).
- **Offen:** am iPhone prüfen (`docs/offen-nach-v55.md` Nr. 262).

## V9.61.0 · 05.12.2026 · Training planen: Z1 als Stufe, Zone bei jeder Einheit, Layout wie Enduco (z1-stufe-1.0, intensitaet-marke-1.0, planen-layout-1.0)
Silas am 5.12.2026 (zwei Bildschirmfotos von Enduco): «schreibe bei den trainings die intensität an. ich habe gesehen eine z1 einheit gibt es nicht. kannst du das layout beim erstellen der trainings von enduco kopieren?» Teil A des Auftrags `claude/auftrag-training-planen-z1-tests.md` (Teil B, die Stufentests, folgt später).
- **Z1 als Stufe:** «Z1 · Regeneration» steht ganz oben in «Training planen» (Rad und Lauf, auch drinnen; Schwimmen und Kraft haben keine). Eine Vorlage je Sportart: **Rad «Grundlage (Z1)»** (30 min bis 2 h, Standard 60) und **Lauf «Lauf locker (Z1)»** (30 bis 60 min, Standard 45). Aufbau und Titel sind die der Z1-Fassung, die die Tagesform setzt (5 min einrollen, dann gleichmässig im oberen Z1, `V64.Z1_BAND` und `V64.Z1_LAUF_PLUS` unverändert), Ziele aus deinem Zonenprofil. Sie sind eigene Vorlagen (`rad_z1`, `lauf_z1`), gelten wie die Tagesform-Fassung als Z1 (Flag `z1`: Verlängern und Ersetzen bleiben Z1, kein Verdichten) und werden **von der Wochenplanung nie von selbst gewählt**. Der Coach-Anlass «Tagesform» ändert sich nicht.
- **Zone bei jeder Einheit:** eine kleine Marke in der Zonenfarbe (Z1, Z2, Z2 oben (FatMax), Z3, Z3 oben (Sweet Spot), Z4, Z5, Test) in jeder **Stufenzeile**, jeder **Vorlagenzeile**, im **Dauerblatt**, auf der **Einheit-Seite** (neben «Trainingsbriefing»), in der **Wochenliste** (Tagesblatt) und auf der **Heute-Karte**. Quelle sind die Abschnitte der Vorlage (`V94.zoneVon(e.teile)`), nie geraten: Einrollen, Auslaufen und Trabpausen (Abschnittsart z1) zählen nicht, ebenso Z2 vor, nach und zwischen harten Blöcken (bis 20 min, wenn der harte Teil mindestens so lang ist); Zonen mit mindestens 20 % der Zeit gehören zum Hauptteil, bei mehreren steht «tiefste + höchste» («Z2 + Z4»), Farbe = höchste. Die Marke einer Stufe ist die Zone, die die meisten ihrer Vorlagen haben (Ausreisser ändern sie nicht).
- **Im Blatt «Über»** (Vorlagenliste) steht unter dem Satz der Stufe «Deine Grenzen» mit deinen Werten (`V64.ziel`), nur wo das Profil sie kennt; sonst bleibt es beim Satz.
- **Layout wie Enduco (nur Aussehen, Ablauf unverändert):** Kopf der Blätter zentriert mit Kachel (Sport-Symbol; im Vorlagenblatt das Symbol der Stufe in ihrer Farbe), eigene weisse Symbole in den Kacheln der Intensitätsliste (sieben neue Symbole `st_*`), Trennlinie vor «Test» und vor «Vorlagen aus Enduco», Sport-Symbol vor jedem Vorlagennamen, «Über» als abgerundete Karte. Dunkel und hell, 360 pt, nichts läuft über.
- Nebenbei: `V94.stufeVon` fällt bei unbekannten Arten weiter auf die Grundlage zurück (nicht auf die erste Stufe).
- Tests: `tests/test_v9610.cjs` (16); `tests/test_v66.cjs`, `test_v94.cjs`, `test_v9180.cjs` an die neue Reihenfolge angepasst; Cache-Muster der älteren Tests erweitert; `tools/durchklick_stufen.py` +84 Schritte (136, 0 Fehler: Z1 ganz oben, Marke in jeder Zeile, Symbole, Trennlinie, Kopf zentriert, «Über»-Karte, Z1-Vorlage bis Speichern, Marke im Tagesblatt).
- **Offen:** am iPhone prüfen (`docs/offen-nach-v55.md` Nr. 261). **Nicht gebaut (Teil B):** Stufentests mit echten Abschnitten, Zwift/Garmin-Vorlagen «ab 160 W», Fenster «ab» in `tools/schwellen.py`.

## V9.60.0 · 05.12.2026 · Mehr Windpfeile je nach Zoom, Wetter in einer Grafik mit vier Streifen (windpfeile-1.2, wetter-grafik-1.0)
Silas am 5.12.2026 nach zwei Videos vom Planer: «Es hat nur zu viele Texte auf der Seite … die Windpfeile sind nicht zahlreich genug auf der Karte … bei den Wetterdaten könnte man alle in ein Paket: Niederschlag, Wind, UV, Temperatur, eine Grafik mit vier Kurven». Der Befund steht im Projekt (`claude/befund-planer-text-wetter-05-12.md`); diese Etappe baut Wind und Wetter-Grafik, die Text-Diät folgt als eigene Etappe.
- **Windpfeile (windpfeile-1.2):** Bisher gab es höchstens 20 Pfeile je Route, bei 330–400 km also alle 17–20 km, unabhängig vom Zoom. Neu setzt `RT.windPositionsZoom` die Pfeile nach Bildschirmabstand (rund 60 Bildpunkte, kleinster Abstand 400 m, höchstens 150 im Ausschnitt) und nur im sichtbaren Ausschnitt der Karte; `RT.meterJeBildpunkt` rechnet den Zoom in Meter um. Weit herausgezoomt bleibt das bisherige Raster (3–20), **nie weniger als vorher**. Der Planer zeichnet die Pfeile bei jedem `moveend` neu (`renderWind`, nur die Pfeile). Keine zusätzlichen Wetterabfragen: der Wind zwischen den Stützpunkten (alle ≥ 5 km, höchstens 25) wird vektoriell interpoliert, ist dort also eine Rechnung und kein eigener Messwert.
- **Wetter in einer Grafik (wetter-grafik-1.0):** Im Reiter «Wetter» zeigt das Profil jetzt alle vier Kurven gleichzeitig als Streifen unter dem Höhenprofil (gleiche km-Achse, ein gemeinsamer Cursor): Temperatur (Linie), Regen (Balken, «trocken» bei 0), Wind längs (Balken, + Rückenwind, − Gegenwind), UV-Index (Fläche). Die vier kleinen Reiter darunter bleiben als Wahl, **wonach die Karte und die Legende eingefärbt werden**; der gewählte Streifen ist umrandet und fett beschriftet. Tempo bleibt ein einzelner Streifen. Neue Farben `--wx-temp` und `--wx-uv` (hell und dunkel).
- **Bewusst nicht gebaut:** vier Linien in einem Rahmen (Temperatur, Regen, Wind und UV haben verschiedene Einheiten und würden sich überdecken); Legendentabelle, Symbolzeile und Erklärtexte bleiben, bis die Text-Diät sie hinter ein ⓘ legt.
- **Prüfung:** neu `tests/test_v9600.cjs` (7 Tests); `tools/durchklick_planer.py` 459 Schritte (vier Streifen, Hervorhebung, Tempo einzeln, Pfeile hinein- und herauszoomen).

## V9.59.1 · 05.12.2026 · Rote Meldung «ResizeObserver loop …» im Planer behoben (ro-warnung-1.0)
Silas am 5.12.2026 (Bildschirmfoto, Safari 27.2, Planer, Rennrad, «Route wird berechnet …»): rote Meldung «Beim Laden ist ein Fehler aufgetreten: ResizeObserver loop completed with undelivered notifications.»
- **Ursache:** Der Planer misst sein Blatt neu, sobald sich Inhalt oder Fusszeile ändern (`beobachteInhalt()` in `js/routen-ui.js`). Das Neumessen passte die Blatthöhe an, **noch während** der Beobachter meldete; Safari antwortet darauf mit dieser Warnung. Gerechnet wurde nichts falsch: die Warnung heisst nur, dass die zweite Messung einen Bildschirmtakt später kommt. Der Fehlerfänger von `js/kompat.js` zeigte sie trotzdem als Fehler an. Die Warnung kam, als der Planer gerade «Route wird berechnet …» (5 Abschnitte, drei Varianten) schrieb: der Text ändert die Fusszeile und löst die Messung aus.
- **Behoben (zweifach):** (1) `beobachteInhalt()` misst im nächsten Bildschirmtakt (`requestAnimationFrame`), höchstens einmal je Takt. (2) `KOMPAT.harmlos()` kennt die beiden Formen der Warnung («loop completed with undelivered notifications», «loop limit exceeded»); der Fehlerfänger ignoriert sie. Echte Fehler (auch solche mit dem Wort «ResizeObserver», z. B. «is not a constructor») zeigt er weiter an.
- **Nicht geändert:** Berechnung, Routenwahl, eigene Spuren (V9.58.0) und Layout; die Beobachter der Eckenelemente und des Windblatts melden nichts und bleiben.
- **Prüfung:** neu `tests/test_v9591.cjs` (6 Tests); `tools/durchklick_planer.py` zählt Fensterfehler mit (432 Schritte). Der Fehler zeigt sich nur in Safari, im Test-Chrome nicht; am iPhone prüfen (offen Nr. 259).

## V9.59.0 · 05.12.2026 · Alltags-Puls in der Belastung, Tag-Update auch um 11:15 (alltag-puls-1.0)
Silas am 5.12.2026: «Am besten wäre, wenn immer der Puls von Cirqa genommen wird und fortlaufend aktualisiert wird; kommt eine Einheit, kann sie die Daten von Cirqa für diesen Zeitabschnitt überschreiben» und «Belastung ist übrigens immer noch 0.0».
- **Belastung mit Alltag:** `tools/wellness.py puls data.json <get_heart_rates>` speichert je Tag die Pulsverteilung des Bands (Minuten je 5-bpm-Stufe ab 70 bpm, `pulsAlltag`), **ohne die Zeitfenster der Einheiten**. Dort zählt nur die Einheit: das Band misst in Einheiten oft deutlich zu tief. Die Seite rechnet daraus die Last je Minute wie bei den Einheiten, aber vom Ruhepuls aus (`100/60 · ((Puls − Ruhepuls) / (Schwellenpuls − Ruhepuls))²`); unter 70 bpm (Sitzen, Schlaf) zählt nichts. Die Last des Tages ist Einheiten plus Alltag; angezeigt als «davon Alltag … (Band-Puls bis hh:mm)» auf Heute, in der Tabelle und im Verlauf.
- **Nur Anzeige:** Fitness, Form, Ampel, Tagesform, Wochenurteil und Coach rechnen weiter nur mit den Einheiten. Die Pulsverteilung bleibt gespeichert, damit sich die Gewichtung (Schwelle 70, Ruhepuls, Exponent 2) an echten Wochen nachstellen lässt.
- **Grenzen (ehrlich):** das Band misst alle 2 Minuten und verpasst kurze Spitzen; die Rechnung ist eine eigene Festlegung, an zwei Tagen von Hand geprüft. Tage vor dem 5.12.2026 haben keinen Alltags-Puls (die Belastung dort wie bisher nur aus den Einheiten). Das Tag-Update holt den Tag, das Nacht-Update den ganzen Tag.
- **Tag-Update um 11:15:** läuft jetzt stündlich von 08:15 bis 22:15 ohne Lücke (vorher fehlte 11:15); `FK.UPDATE_ZEITEN` kennt es.
- Tests: `tests/test_v9590.cjs` (10), `tests/test_tools.py` (Pulsverteilung, Fenster, Werkzeug), `tests/test_v9490.cjs` (11:15).
- **Offen:** am iPhone prüfen (`docs/offen-nach-v55.md` Nr. 258); nach vier Wochen Daten die Gewichtung gegen die aktiven Kilokalorien an Tagen ohne Einheit prüfen.

## V9.58.0 · 05.12.2026 · Karte O3: Eigenen Spuren folgen (eigene-spuren-1.0)
Silas am 5.12.2026 (per Tippen): nach V9.55.0 als Nächstes «Eigenen Spuren folgen (O3)». Vorlage: Projekt `claude/auftrag-outdoor-einfach.md` (§4.4) und `claude/zusatz-klick-routing-nutzerdaten.md` (Abstand 30 m, Kennzeichnung «aus eigener Spur»).
- **Was neu ist:** Wo der Planer sonst eine **gerade Linie von Hand** zeichnen würde, sucht er zuerst eine **eigene frühere Spur** der passenden Sportart, die bei **beiden Punkten höchstens 30 m daneben** liegt, und folgt ihr vom einen zum andern Punkt. Das gilt (a) bei der **Skitour dort, wo keine Skitourenroute trägt** (keine im Ausschnitt, nicht erreichbar, kein Weg im Netz), und (b) bei jedem **Abschnitt «von Hand»** der anderen Sportarten (z. B. nach «Abschnitt von Hand zeichnen» bei «Routing nicht möglich», «Lücke von Hand schliessen» oder Antippen des Abschnitts-Knopfes). **Das Wegnetz geht immer vor**; mit «Gerade Linie» (Magnet/«… folgen» aus) bleibt es eine gerade Linie.
- **Eng gefasst:** Skitour nimmt nur Aktivitäten vom Typ «Skitouren» (nicht Pistenskifahren, nicht Langlauf); Wandern/Laufen/Trail nehmen Wandern und Laufen, nie Bergsteigen oder Klettern; Rennrad nur Rennrad-/Radfahren-Spuren (kein Mountainbike), MTB nur Mountainbike, Gravel Rennrad und Gravel; Indoor, Schwimmen und «andere» nie.
- **Auswahl:** je Spur die Stelle neben dem Punkt (bei Runden mehrere Stellen); gewählt wird die **kürzeste Verbindung** (Laufstrecke plus die beiden Abstände), bei Gleichstand die **neuere** Spur. Ist sie länger als 1,8 × Luftlinie + 800 m, gilt sie als Umweg und wird **nicht** genommen (gleiche Grenzen wie bei den Skitourenrouten). Anschlüsse vom Punkt zur Spur (über 5 m) bleiben «von Hand».
- **Kennzeichnung (nie als geprüft):** neue Herkunft **`spur`** neben `osm`, `ski`, `hand` (`route.quellen.spur`). Wie «von Hand»: Zugang «nicht geprüft», Belag/Wegart «von Hand», kein Wegnetz-Reiter, gestrichelt auf der Karte. Sichtbar: Abschnitts-Knopf («eigene Spur vom 14.2.2026 ✎»), Fuss-Leiste («· eigene Spur»), Hinweis («n km aus eigener Spur (nicht geprüft: Zugang, Gelände und Verhältnisse)»; bei der Skitour zusätzlich «eine alte Spur sagt nichts über … Lawinen oder Verhältnisse von heute»), Zeile «Eigene Spur» unter «Herkunft, Methode, Annahmen», Skitour-Liste je Abschnitt, GPX-Beschreibung («eigene Spuren n km (nicht geprüft)»). `RT.trailKennzahlen` zählt `spur_m` und rechnet sie zu `hand_m`.
- **Schalter unter «Mehr»:** Karte «Eigenen Spuren folgen: an/aus» (Standard **an**, gemerkt auf dem Gerät, `sf.rt.spuren`) mit der Zahl passender eigener Spuren für die gewählte Sportart. Aus = wie bisher gerade Linie.
- **Datenschutz:** rein im Gerät gerechnet, **nichts wird gesendet** (kein Dienst, keine Zustimmung nötig); gespeichert wird nur Datum, Name und Kennung der benutzten Spur im gespeicherten Abschnitt (Gerät). Die Spuren sind **vereinfacht** (rund 50 m zwischen zwei Punkten): die Linie ist etwas glatter als die Aufzeichnung; Höhe aus dem Höhenmodell wie bei «von Hand».
- **Nebenbei behoben:** die Abschnitts-Knöpfe («Skitourenroute», «von Hand – Grund») wurden nach dem Berechnen nicht nachgeführt und zeigten den alten Text; `renderLegChips` führt sie jetzt nach, ohne die Liste neu zu bauen (Fokus im Namensfeld bleibt).
- **Technik:** `js/route-spuren.js` (neu, `RSP`: `REGELN`, `passt`, `kandidaten`, `treffer`, `folge`, `leg`, `datum`, `text`; rein, UMD), `js/route.js` (`RT.VERSIONS.spur`, Herkunft `spur` in `buildRoute`/`legAusStuecken`/`trailKennzahlen`/GPX), `js/routen-ui.js` (`spurFolgen`, `handLegE`, `buildSkitour`, `renderSpuren`, `renderLegChips`, `spurLeg`, Hinweise, Info, Mini-Leiste), `index.html` (Skript, CSS `.rp-spuren`), `sw.js` (`notebook-v9580-eigene-spuren-…`, Skript im SHELL).
- Tests: `tests/test_v9580.cjs` (15, erfundene Spuren); Speichername-Muster der älteren Tests erweitert; `tools/durchklick_planer.py` +66 Schritte (426, 0 Fehler: erfundene Skitour- und Wanderspur in die Demo-Daten gelegt, Piste/Langlauf/Bergsteigen nicht genommen, Schalter aus/an, Speichern behält die Herkunft).
- **Nicht gebaut:** Zeile «n % auf bekannten Wegen» bei den Vorschlägen (Machbarkeit offen, siehe Projekt `claude/zusatz-klick-routing-nutzerdaten.md`); eigene Spuren als Wegnetz (Graph über mehrere Spuren): bewusst nicht, die gespeicherten Spuren sind dafür zu grob.
- **Werkzeug:** `tools/durchklick_planer.py`: Der Schritt «Startzeit ändern» setzt den Start jetzt auf **übermorgen 08:00** (vorher «jetzt + 40 h», dessen Uhrzeit je nach Tageszeit des Laufs in die Dunkelzeit der Wetter-Attrappe fiel und «Warnung Ankunft nach Sonnenuntergang» fehlschlagen liess – auch auf dem Stand vor V9.58.0). Demo-Daten werden dort über `D_ABGREIFEN`/`SPUR_EINFUEGEN` (nur im Speicher der Seite) um erfundene Spuren ergänzt.
- **Offen:** am iPhone prüfen (`docs/offen-nach-v55.md` Nr. 257).

## V9.57.0 · 05.12.2026 · Belastung nach dem Morgen-Update nicht mehr «offen», Ringe antippbar, Schlaf-Linie zurück (akt-stand-1.0, ringe-tippen-1.0)
Silas am 5.12.2026: «warum ist Belastung so [offen]?» und «ich will die einzelnen Kreise anklicken können; auf Heute will ich die Kreise anklicken und in den Wochenverlauf kommen».
- **Belastung «offen» (Ursache):** das Morgen-Update (11:00) bringt keine Einheiten und setzte den Stand auf «Einheiten bis gestern»; ein Tag-Update um 11:15 gibt es nicht. So stand die Belastung von 11 Uhr bis zum Tag-Update um 12:15 auf «offen», obwohl die Einheiten bis 10:15 schon da waren. Neu: `tools/merge_daily.py` führt beim Tag- und Nacht-Update das Feld `akt_stand` («JJJJ-MM-TT hh:mm»), das Morgen-Update lässt es stehen. `FK.aktivitaetenBis` nimmt es auf, `FK.tagLaeuft` und `FK.einheitenBisText` zeigen dann «Bisher heute (Einheiten bis 10:15)» statt «offen». Am nächsten Morgen gilt wieder «offen» bis zum ersten Tag-Update.
- **Ringe antippbar:** auf **Heute** öffnet ein Ring den Verlauf («Belastung und Erholung») mit diesem Ring im Vordergrund, «Verlauf ›» öffnet ohne Fokus. Im **Verlauf** stellt ein Ring seine Linie nach vorne (kräftig, mit Werten, dazu eine Zeile mit den Zahlen des gewählten Tages), die anderen werden blass; nochmals antippen zeigt wieder alles. Die Spalte des Rings in der 7-Tage-Liste ist markiert. Tastatur (Enter/Leertaste) geht auch.
- **Schlaf-Linie im Verlauf:** hing seit der 0–21-Skala der Belastung (belastung-21-1.0) an der linken Achse und lag ausserhalb der Grafik. Jetzt rechte Achse 0–100 %.
- Tests: `tests/test_v9570.cjs` (11), `tests/test_v9461.cjs` (Achse), `tests/test_tools.py` (akt_stand); Durchklick Ringe tippt die Ringe an.
- **Offen:** am iPhone prüfen (`docs/offen-nach-v55.md` Nr. 256). Nächste Etappe: Alltags-Puls in der Belastung (die Belastung steht bei einem Tag ohne Einheit auf 0.0).

## V9.56.0 · 05.12.2026 · Wochenurteil «zu hart / passt / Luft nach oben» und Beleg der Tagesform (wochenurteil-1.0, tagesform-beleg-1.0)
Silas am 5.12.2026: «Die Seite soll wochenweise analysieren … ein Wochenurteil mit konkretem Vorschlag, der Plan ändert sich nur mit meiner Zustimmung» und «belege es an meinen Wochen».
- **Heute:** unter der Tagesform eine Zeile «Woche: zu hart / passt / Luft nach oben – N von 7 Morgen müde, M frisch», aufklappbar mit Gründen, einem konkreten Vorschlag (z. B. etwa 15 % weniger Umfang und eine harte Einheit weniger, Intervalle bleiben; oder etwa 10 % mehr, vorzugsweise locker), Link zu den Planeinstellungen und dem Beleg. Der Plan ändert sich nur, wenn du etwas übernimmst.
- **Regeln (`js/wochenurteil.js`):** letzte 7 Tage; zu hart bei 3 müden Morgen, 2 müden bei Last ≥ 130 % des 4-Wochen-Schnitts, 1 müdem bei Last ≥ 150 % oder zwei Wochen ohne frischen Morgen; Luft nach oben ohne müden Morgen, mit mindestens 60 % frischen und Last ≤ 110 %. Unter 4 Tagen mit Morgenwerten «noch unklar», bei Krankheitszeichen «krank». **Ehrlich als Einschätzung nach Trainingspraxis gekennzeichnet**, an den eigenen Wochen nicht belegbar.
- **Beleg:** Puls bei gleicher Leistung (gleichmässige Blöcke) nach Tagesform des Morgens, gegen die 60 Tage davor – im Aufklappteil der Heute-Zeile und im Bereitschaft-Blatt (Ampel-Prüfung, Tabelle «Tagesform»). «Belegt», wenn müde minus frisch mindestens 2 bpm und mehr als das Doppelte des Fehlers ist. Rechnet erst beim Aufklappen. `FK.ampelPruefung` liefert dafür zusätzlich `zeilen`.
- Tests: `tests/test_v9560.cjs` (12, alle Werte erfunden); Speichername-Muster der älteren Tests erweitert; Durchklick Ringe prüft die Wochenzeile.
- **Offen:** am iPhone prüfen (`docs/offen-nach-v55.md` Nr. 255).

## V9.55.0 · 05.12.2026 · Karte K4-Rest: Heatmap-Kacheln nach Zeitraum, Chip «4 Wochen» (spuren-kacheln-1.0)
Silas am 5.12.2026 (per Tippen): nach V9.53.0 als Nächstes «K4-Rest Karte». Vorlage: Projekt `claude/auftrag-karte-komoot-strava.md` (K4) und `claude/stand-k4-karte.md` («Offen»).
- **Ebenen-Blatt → «Meine Spuren»:** vier Kacheln **Alle · Dieses Jahr · Letzte 4 Wochen · Nach Sport** (vorher: Heatmap · Nach Sport). Die drei Zeitraum-Kacheln schalten die Heatmap ein **und** setzen den Zeitraum (derselbe wie im Filter); die leuchtende Kachel noch einmal tippen schaltet die Spuren aus. «Nach Sport» lässt den Zeitraum stehen. Heatmap ein/aus und Zeitraumwechsel: je ein Tipp.
- **Filter → Zeitraum:** neuer Chip **«4 Wochen»** (28 Tage); der Chip «Zeitraum» unten nennt ihn «Letzte 4 Wochen». Chips und Kacheln rechnen mit derselben Funktion (`KF.zeitBereich`) und erkennen sich gegenseitig.
- **Zeile unter den Kacheln** (`#heat-info`): erscheint nur bei Einschränkung, z. B. «nur Rad» (Sportart aus dem Blatt «Sport ▾», K2) oder «Zeitraum 12 Monate», wenn der Filter einen Zeitraum setzt, den keine Kachel kennt. Sonst leer.
- **Nicht gebaut (bewusst):** Betonung «Bewährt / Selten» (nicht beauftragt, optional). **Heatmap im Planer** war schon möglich (Ebenen-Knopf bleibt im Planen-Modus); keine Änderung.
- **Technik:** `js/karte-filter.js` (`KF.zeit` kennt `4w`, `KF.zeitBereich`, `KF.HEAT_KACHELN`, `KF.heatKachel`, `KF.heatTipp`, `KF.heatInfo`, `KF.VERSIONEN.spuren`), `index.html` (Kacheln, `zeitSetzen`, `heatKachelnStand`, `heatKachelTipp`, Vorschau `.kp-heat-jahr`/`.kp-heat-4w`), `sw.js` (`notebook-v9550-spuren-kacheln-…`). Ids `mode-heat` («Alle») und `mode-sport` bleiben.
- Tests: `tests/test_v9550.cjs` (9); Speichername-Muster der älteren Tests erweitert; `tools/durchklick_karte.py` +33 Schritte (512, 0 Fehler).
- **Werkzeug:** `tools/durchklick_planer.py`, Schritt «Startzeit ändern lädt das Wetter neu», hing an der Tageszeit (fiel ab etwa Mittag durch, weil der Start auf 08:00 des Folgetags gesetzt wurde); setzt jetzt die Stunde von «jetzt + 26 h».
- **Offen:** am iPhone prüfen (`docs/offen-nach-v55.md` Nr. 254).

## V9.54.0 · 05.12.2026 · Tagesform steuert auch den Lauf: lockerer Lauf im oberen Z1 (z1-lauf-1.0)
Silas am 5.12.2026 (11:31): «Das gleiche solltest du auch für Laufeinheiten machen. Dass es da eine Z1 gibt. Da denke ich eher so 5:30 bis 6. Aber das darfst du entscheiden.»
- **Lauf-Z1 (`z1b` für Laufen):** vom Beginn von Z2 bis 30 s/km langsamer (`V64.Z1_LAUF_PLUS` = 30; z. B. Z2 ab 6:00 → 6:00–6:30/km), Puls bis zum Beginn von Z2, RPE 2–3. Garmin bekommt das Tempoband, die Lastschätzung die Mitte, die Einheit-Seite Band und Puls.
- **Warum nicht 5:30–6:00:** in Silas' gleichmässigen Läufen (Abschnitte, keine Ganz-Lauf-Schnitte) lag der Puls bei Pace 5:30 im oberen Z2; Z1 (unter der Pulsgrenze) liegt deutlich langsamer. Beim Laufen führt der Puls, die Pace ist die Richtung. Ändert sich das mit dem nächsten Stufentest, ändert sich das Band mit den Zonen mit.
- **Coach:** der Anlass «Tagesform» gilt jetzt auch für `lauf_locker`, `lauf_lang` und `lauf_fatmax` (gleiche Regeln wie beim Rad: müde immer, mittel nur vor einer harten Einheit am Folgetag, nur heute, nur nach «Annehmen», Rückgängig bringt die alte Einheit). **Gleich lang, kein Zuschlag** (Stoss auf Sehnen und Muskeln).
- Heute-Karte: Hinweis bei «müde» nennt jetzt «Rad oder Lauf».
- Tests: `tests/test_v9540.cjs` (9, Zonen erfunden); `test_v9520.cjs` angepasst (Laufen bleibt nicht mehr aus); Speichername-Muster der älteren Tests erweitert.
- **Offen:** am iPhone prüfen (`docs/offen-nach-v55.md` Nr. 253). Nächster Schritt V9.55.0: Wochenurteil «zu hart / passt / Luft nach oben» und der Beleg an den eigenen Wochen.

## V9.53.0 · 05.12.2026 · Planer-Fuss kürzen: ✕ nur bei ganz offenem Blatt, Kälte-Hinweis ab 8 °C (planer-fuss-1.0)
Silas am 5.12.2026 (per Tippen): nach V9.51.0 als Nächstes «Planer-Fuss weiter kürzen»; von den Vorschlägen gewählt: «✕ weglassen». Kälte-Schwelle: «Kälte schon bis 8 °C».
- **✕ nur bei ganz offenem Blatt (Handy):** im kleinen und im halben Blatt fehlt ✕ (CSS im Handy-Block, `index.html`); dort schliesst der Planen-Knopf auf der Karte. Ganz offen ist die Karte samt Planen-Knopf verdeckt, darum steht dort ✕ weiter. Am Desktop bleibt ✕ immer.
- **Zählung ehrlicher (nur Werkzeug, `tools/durchklick_planer.py`, `ZAEHLER_BILD`):** gezählt wird, was im Blatt wirklich im Bild ist (nicht vom Scrollbereich abgeschnitten); Sportleiste und Reiter zählen je als eine Wahl. Erste Ansicht nach dem Zeichnen am Handy: **8** Bedienelemente (Sportleiste, Skirouten folgen, Start, Wetter, ↶, Mehr, ⋯, Weiter), mit dem Profil davor **7**. Nach der alten Zählweise (alles im Fenster, auch Abgeschnittenes) wären es 11 bzw. 10, vor dieser Etappe 12; die frühere Zahl 17 zählte zusätzlich Verdecktes mit. Ziel «höchstens 8 im Bild» ist damit erreicht; Scrolllänge (2,9 Bildschirme) und Zeichen (rund 610) unverändert.
- **Kälte-Hinweis ab 8 °C** (`RW.SCHWELLEN.kalt_c`, vorher 3 °C): «Kalt (bis N °C hinunter): Handschuhe und warme Kleidung mitnehmen.»
- Durchklicks: `durchklick_planer.py` (360 Schritte: ✕ nur ganz offen, Planen-Knopf schliesst, Zählung im Bild), `durchklick_karte.py` schliesst den Planer mit dem Planen-Knopf.
- Tests: `tests/test_v9530.cjs` (6); Speichername-Muster der älteren Tests erweitert; `test_v9510.cjs` (kalt 8).
- **Offen:** am iPhone prüfen (`docs/offen-nach-v55.md` Nr. 252).

## V9.52.0 · 05.12.2026 · Tagesform steuert die Grundlage: ein Tageswert, Z1 gleichmässig bei Müdigkeit (tagesform-1.0, z1-gang-1.0)
Silas am 5.12.2026 (10:43 und 10:51): «bin ich müde und es steht Grundlage 2 Stunden, soll Zone 1 kommen, dass es mich für die Intervalle am nächsten Tag vorbereitet … nicht 0 bis zur Obergrenze, sondern ein Band darunter und Zwift in der Mitte – ich steuere mit Plus und Minus»; «Intervalle sollen nicht verschwinden, ab und zu das Ego wegstecken»; «wochenweise analysieren, ich messe Fitness am Puls bei gleicher Leistung»; Ampel und Erholung widersprachen sich teils.
- **Tagesform (`js/tagesform.js`, `tagesform-1.0`):** ein Wert (frisch / mittel / müde) aus Erholung der Nacht, HRV, Ruhepuls, Check-in (Beine, Energie, Schlaf), Belastung und Ampel, mit den Gründen. Heute zeigt ihn unter den Ringen («Tagesform: müde – Erholung der Nacht 28 % …»). Punkte und Stufen: `docs/anleitung/plan.md`.
- **Z1 gleichmässig (`z1b`, `z1-gang-1.0`):** neue Abschnittsart im oberen Z1 (80–100 % der Obergrenze von Z1, Puls bis Z2, RPE 2–3); Garmin bekommt das Wattband, Zwift und die Lastschätzung die Mitte des Bands. Vorlage bleibt `rad_locker`/`rad_lang` mit Merkmal `z1: true`, Titel «Grundlage (Z1)».
- **Coach, Anlass «gang» («Tagesform»):** nur heute und nur Rad. Müde: die Grundlage (auch FatMax, auch die lange Ausfahrt) als Vorschlag im oberen Z1, die Grundlage etwa 20 % länger (mindestens 15, höchstens 30 min, nie über die Verfügbarkeit oder die längste Einheit der Phase). Mittel: nur, wenn morgen eine harte Einheit an Land steht. Frisch: nie. **Die harten Einheiten bleiben im Plan.** Annehmen, Ablehnen, Rückgängig wie bei jedem Vorschlag; Rückgängig bringt auch die FatMax-Fassung zurück (`V83.spec` nimmt `fatmax`/`z1` mit).
- **Technik:** `tools/tagescoach.py` (Anlass `gang`, Art `z1`), `index.html`/`sw.js` (neues Modul, Speichername `notebook-v9520-tagesform-…`), `tests/sim/umgebung.cjs`; `V64`, `V66`, `V73`, `V73-ui`, `V64-ui`, `V7` kennen `z1b`.
- Tests: `tests/test_v9520.cjs` (14); Speichername-Muster der älteren Tests erweitert; `test_v83.cjs` (Anlass-Liste).
- **Offen:** am iPhone prüfen (`docs/offen-nach-v55.md` Nr. 251). Nächster Schritt V9.52.1: Wochenurteil «zu hart / passt / Luft nach oben» und der Beleg an den eigenen Wochen.

## V9.51.0 · 05.12.2026 · Wetter als Datenreihe: Sonne/UV, Kopfzeile, Windanteile, Empfehlungen (wetter-reihe-1.0; Karte K6)
Silas am 5.12.2026 (per Tippen): nach V9.50.1 als Nächstes «K6 Wetter als Datenreihe». Spezifikation: Projekt `claude/auftrag-karte-komoot-strava.md` (K6), soweit nicht schon in V9.50.0 gebaut (Start-Chip, UV und Sonne im Wetterfeld).
- **Reiter «Sonne/UV»** in der Gruppe Wetter (neben Temperatur, Regen, Wind): UV-Index zur Durchfahrtszeit als Verlauf, Route auf der Karte nach WHO-Stufen gefärbt (niedrig 0–2, mässig 3–5, hoch 6–7, sehr hoch 8–10, extrem ab 11); Legende mit Anteilen. Farben `--rp-uv-0…-11` (gleich in dunkel und hell).
- **Kopfzeile** über dem Wetter: «0:22:09 · Ø 6 °C · Σ 0 mm · Ø 4 km/h» – Dauer samt Pausen, Ø Temperatur zeitgewichtet, Σ Niederschlag über die Fahrzeit, Ø Tempo. Weniger als die Hälfte der Zeit bekannt = Wert unbekannt; fehlende Stücke beim Regen = «Σ mind. …».
- **Wettersymbole** entlang der Zeit (bis zu sechs Abschnitte, je Uhrzeit · Symbol · Temperatur): Mond ausserhalb von Sonnenauf- bis -untergang, Regen ab 0,1 mm/h, sonst nach dem Sonnenanteil der Stunde (☀ ab 60 %, ⛅ ab 25 %, sonst ☁). Fehlt der Sonnenwert, steht «–», nichts geraten.
- **Wind auf der Strecke** (im Reiter Wind): Anteil Gegenwind / seitlich / Rückenwind in % der Länge, Grenzen wie die Legende (unter −5, ab +5 km/h).
- **Empfehlungen** («Zum Mitnehmen», regelbasiert, höchstens drei kurze Sätze, in dieser Reihenfolge): Dunkelheit (Licht), Regen (ab 0,5 mm/h «erwartet», sonst ab 40 % Wahrscheinlichkeit «möglich»: wasserdichte Jacke), Gegenwind ab 40 % der Strecke, Böen ab 50 km/h, Hitze ab 28 °C (Wasser), Kälte bis 3 °C (Handschuhe, warme Kleidung), UV ab 6. **Schwellen = Konstanten `RW.SCHWELLEN`** (Entscheid hier); bei Skitour der Hinweis, dass Wind für 10 m über Boden gilt, keine Lawinen- oder Schneeaussagen.
- **Uhrzeit an der senkrechten Profil-Linie:** die Flagge zeigt «km · m · hh:mm».
- **Rechnung rein** in neuer Datei `js/route-wetter.js` (`RW`, kein Netz, kein DOM; im Offline-Speicher). Keine neue Einwilligung: gleicher Open-Meteo-Aufruf wie V9.50.0.
- **Nicht gebaut (bewusst):** Wettersymbole direkt im Diagramm (stehen als Reihe darüber), Empfehlungen im Planer-Fuss (nur im Reiter Wetter).
- Tests: `tests/test_v9510.cjs` (neu, 10: UV-Stufen, Windklassen, Anteile, Kopfzeile mit Lücken, Symbole, jede Empfehlungsregel, Reihenfolge und Obergrenze, Seite im Quelltext); `tools/durchklick_planer.py` 350 Schritte (Kopfzeile, Symbole, Empfehlungen, Windanteile, Reiter Sonne/UV, Uhrzeit an der Linie); Speichername-Muster der älteren Tests erweitert (`notebook-v9510-wetter-reihe-…`).

## V9.50.1 · 05.12.2026 · Höhenmeter zählen jede Welle ab 1 m (hoehe-1.1)
Silas am 5.12.2026: «bei Distanz und Höhenmeter muss alles aufgelistet werden, sonst verfälscht es die Route»; nach dem Vergleich mit Garmin wählte er per Tippen «lockern (3 → 1 m)».
- **Was sich ändert:** die Hysterese der Gesamt-Höhenmeter (`RT.profile`, `RT.hm`) ist jetzt die Konstante `RT.HM_SCHWELLE = 1` (vorher fest 3 m). Glättung (20 m, Mittel über 100 m) und die 25-m-Regel der Anstiegsliste bleiben.
- **Warum:** gegen 124 Garmin-Fahrten (barometrisch) lag die Rechnung insgesamt bei 94 %, bei flachen Touren bei etwa 76 %; mit 1 m Hysterese und 100-m-Mittel bei 98 %.
- **Was ich nicht prüfen konnte, ehrlich:** die Planer-Höhen kommen aus dem Höhenmodell (SRTM), nicht vom Barometer. Auf den sechs Testrouten (flach, Höhenmodell, Frankfurter Gegend) bringt 1 m statt 3 m rund **ein Fünftel mehr** (Summe 97 → 119 Hm; mit 2 m nur ein Zwanzigstel mehr). Ein Teil davon ist echtes Gelände, ein Teil Rauschen des Höhenmodells. Darum **am iPhone eine bekannte Route gegen Garmin vergleichen**; ist es zu viel, ist `RT.HM_SCHWELLE` der eine Regler (2 wäre die Mitte).
- Tests: `tests/test_v9501.cjs` (neu, 7: Schwelle, kleine Wellen zählen, Anstiegsliste bleibt, `RT.hm` = Summe, glatte Strecke bleibt 0); Speichername-Muster der älteren Tests erweitert (`notebook-v9501-hoehe-…`).

## V9.50.0 · 05.12.2026 · Planer: Start und Wetter im Fuss, Sonne, UV und Sonnenuntergang, Profil in Gruppen, Name vom Startdatum (stufen-1.0, sonne-1.0)
Silas am 5.12.2026 (Video-Test von V9.48.0, siehe Projekt `claude/befund-video-05-12.md`): «wetter laden und uhrzeit ist zu weit auseinander, ich muss extra runter scrollen», «auf Komoot kann man Sonnenstunden und UV-Index einblenden». Seine Wahl per Tippen: Planer in drei Stufen, Start neben Wetter, Sonne/UV/Sonnenuntergang, Name vom Startdatum. Nicht dabei (bewusst): Start/Ziel einrasten, Hauptstrassen sperren.
- **Stufe 1 (immer sichtbar, im Fuss):** Start-Chip (Wochentag, Datum und Uhrzeit, ein Tipp ändert sie; ein unsichtbares `datetime-local`-Feld liegt über dem Chip, Schrift gegen den Safari-Zoom gross genug) und daneben die Wetterzeile (Temperatur, Regen, Wind, UV, Sonne). Ein Tipp auf die Zeile lädt das Wetter (Einwilligung wie bisher), ein Wechsel des Starts lädt es neu. Darunter bei Dunkelheit eine Warnzeile: «Start vor Sonnenaufgang (hh:mm)» und/oder «Ankunft hh:mm nach Sonnenuntergang (hh:mm)».
- **Stufe 2 (Profil):** die Reiter sind in fünf Gruppen geordnet (Höhe · Steigung mit Anstiegen und Hang · Weg mit Wegart, Belag und Zugang · Wetter mit Temperatur, Regen und Wind · Tempo); die Unterreiter erscheinen nur bei Gruppen mit mehreren Ansichten, und jede Gruppe merkt sich ihre zuletzt gewählte Ansicht. «Mehr ▾» (früher «Details») öffnet Stufe 3: Optionen, Ortssuche, Wegpunkte, Kennzahlen, Startzeit und Varianten.
- **Sonne und UV (sonne-1.0):** Open-Meteo wird zusätzlich nach `uv_index`, `sunshine_duration` und `daily=sunrise,sunset` gefragt (keine neue Einwilligung, gleicher Dienst). Je Punkt: UV-Index und Sonnenanteil der Stunde; je Tag: Aufgang, Untergang, Sonnenstunden. Fehlt etwas, ist es **unbekannt** (`null`), nie 0 – die Zeile lässt es dann weg. UV unter 3 mit einer, ab 3 ohne Nachkommastelle.
- **Gespeichert und im GPX:** der Eintrag `wetter` der Route trägt je Punkt `uv`, `sonne` und `sonne {auf, unter, stunden}`; das GPX schreibt UV, Sonnenstunden und «Sonne 07:52–16:44» in die Beschreibung (weiterhin **nie** `<time>` an Trackpunkten). Alte Routen bleiben lesbar.
- **Name und Datei vom Startdatum:** Platzhalter, Standardname und Dateiname nehmen das **Startdatum** (Zürcher Zeit) statt «heute»: «Rennrad 2026-12-08».
- **Zähler (durchklick_planer):** Stufe 1 hat 17 Bedienelemente, 2,9 Bildschirme auf dem Handy, 624 Zeichen; die Ziele waren ≤8 / ≤3 / ≤1000. Bildschirme und Zeichen sind erreicht, die Zahl der Elemente nicht – weiter kürzen gehört in eine eigene Etappe.
- **Höhenmeter (nur geprüft, nichts geändert):** gegen 124 Garmin-Fahrten verglichen (barometrisch, Reihe `alt` in Dezimetern). Die Rechnung des Planers (100-m-Mittel, 3 m Hysterese) liegt insgesamt bei 94 % der Garmin-Summe, bei flachen Touren bei etwa 76 %; mit 1 m Hysterese ohne Glättung 100 %. Die 25-m-Regel gilt nur für die Anstiegsliste, nie für die Gesamt-Höhenmeter. Offen: Glättung lockern (3 → 1 m)? Der SRTM-Anteil ist offline nicht prüfbar.
- Tests: `tests/test_v9500.cjs` (neu, 12), `tests/test_v9480.cjs`/`test_v9150.cjs` angepasst, Speichername-Muster der älteren Tests erweitert (`notebook-v9500-stufen-…`); `tools/durchklick_planer.py` 329 Schritte (Attrappe mit UV, Sonne und Sonnenzeiten; Stufe 1/2/3, Chip, Warnzeile, Gruppen).
## V9.49.2 · 05.12.2026 · Zwei Fehler behoben: «Daten: …» auf Heute war versteckt, Trainingseffekt zeigte «AEROBIC_BASE» (trainingseffekt-1.2)
Silas am 5.12.2026 (10:29, mit Bildschirmfotos von Heute und einer Lauf-Einheit):
- **Stand-Zeile auf Heute:** stand in der Unterzeile der Karte, und die verbirgt der Knopf ⓘ (jede Unterzeile einer Karte ohne `id` ist ein Erklärtext). Jetzt eigene Zeile `rg-standzeile` unter dem Kartentitel, immer sichtbar. In der Ringe-Karte unter «Analyse» war sie nie betroffen (`id="ringe-sub"`). Test prüft, dass die Zeile nicht im `.sub` steht.
- **Trainingseffekt, Rohname:** Garmin liefert für einen Lauf «AEROBIC_BASE» (und «AEROBIC_TEMPO»); beides zählt jetzt wie «BASE» und «TEMPO» (Name «Basis»/«Tempo», Gruppe, Garmin-Texte). Unbekannte Namen stehen lesbar da («Eine neue art», ohne Unterstriche und Grossschrift).
- **Trainingseffekt, Rand:** die Skala hat links und rechts etwas Rand, damit die Marke bei 0,0 nicht über die Karte hinausragt.
- Tests: `tests/test_v9450.cjs` (2 neu, 2 angepasst), `tests/test_v9490.cjs`; Speichername-Muster der älteren Tests erweitert.

## V9.49.1 · 05.12.2026 · Daten stündlich aktualisieren (Tag-Update 08:15–22:15 stündlich; stand-1.0)
Silas am 5.12.2026 (09:38): «geht das, die Daten alle 1 h zu aktualisieren?» Das 09:15-Update war problemlos durchgelaufen (Lauf etwa eine Minute), also geht es.
- **Tag-Update neu stündlich um :15 von 08:15 bis 22:15, ausser 11:15** (um 11:00 läuft das Morgen-Update); nachts nur das Nacht-Update um 22:56, 23:00–06:59 sonst nichts. Eine geplante Aufgabe, Prompt unverändert.
- **Seite:** `FK.UPDATE_ZEITEN` entsprechend, «nächstes ca.» zeigt die nächste volle Stunde; «ein Update ist ausgefallen» schon nach mehr als 2,5 Stunden tagsüber (vorher 4).
- **Grenze bleibt:** neue Werte erscheinen erst, wenn das Band mit der Garmin-App synchronisiert hat; ein stündlicher Lauf holt sie dann spätestens eine Stunde später. Wird der Takt wieder lockerer gewünscht: in `trig_…Tag-Update` (Zeitplan) und `FK.UPDATE_ZEITEN` gleich ändern.
- Tests: `tests/test_v9490.cjs` angepasst, Speichername-Muster der älteren Tests erweitert (`notebook-v9491-stundentakt-…`).

## V9.49.0 · 05.12.2026 · Stand der Daten sichtbar, «Neue Daten»-Hinweis, Belastung 0–21, Trainingseffekt-Balken wie Garmin (stand-1.0, belastung-21-1.0, trainingseffekt-1.1)
Silas am 5.12.2026 (07:58, mit Bildschirmfotos): «bei Erholung usw. zeigen, seit wann das letzte Mal aktualisiert wurde», Belastung «wie bei WHOOP 21 als max statt Prozent», «die Seite scheint nicht aktualisiert zu haben … alle 1–2 h aktualisieren? In der Nacht 0–6 muss sie nicht», Trainingseffekt-Balken «wie bei Garmin, mit den gleichen Farben».
- **Ursache «nicht aktualisiert»:** die Seite lädt die Daten nur beim Start der App, und die Kopfzeile «Stand …» ist auf dem iPhone ausgeblendet. Die Daten auf dem Server waren aktuell (Morgen-Update 07:04).
- **Stand (`stand-1.0`):** unter dem Datum der Ringe-Karten (Analyse und Heute) steht «Daten: Morgen-Update 07:04 · vor 54 min · nächstes ca. 09:15»; tagsüber länger als 4 h ohne Update: Warnfarbe «ein Update ist ausgefallen». Beim Zurückkehren in die App wird das Alter neu gerechnet und höchstens alle 3 Minuten per Kopfabruf geprüft, ob `data.enc.json` neuer ist: dann erscheint «Neue Daten vom Update – antippen zum Aktualisieren» (kein automatisches Neuladen, nicht in der Demo). Fehlen die Morgenwerte von heute, sagt der Text, dass das Band mit der Garmin-App synchronisiert werden muss.
- **Update-Takt:** neu auch 09:15 (Tag-Update), damit zwischen 07:00 und 11:00 kein Loch bleibt; damit tagsüber höchstens etwa 2 Stunden Abstand, nachts nur das Nacht-Update um 22:56. Stündlich wäre doppelt so viele Läufe ohne Gewinn, weil neue Werte erst beim Sync des Bands bei Garmin ankommen.
- **Belastung 0–21 (`belastung-21-1.0`):** Ringe, Graf (linke Achse 0/7/14/21), Liste und Bereitschaft-Blatt zeigen «7,7 von 21» statt Prozent; Stufen leicht (<10), mittel (<14), hoch (<18), maximal. Die Rechnung (`ringe-1.2`) ist unverändert, nur die Darstellung (Skala × 0,21).
- **Trainingseffekt (`trainingseffekt-1.1`):** Skala wie in Garmin Connect: fünf Abschnitte grau, grau, blau, grün, orange und ein kurzes rotes Ende, eine runde Marke mit dem Wert darunter; die Farben sind aus dem Bildschirmfoto gemessen (`--tb-*`) und in dunkel und hell gleich. Die Werte selbst bleiben unverändert die von Garmin.
- Tests: `tests/test_v9490.cjs` (13), Anpassungen an `test_v9446.cjs`, `test_v9450.cjs`, `test_v9461.cjs`, `tools/durchklick_trainingseffekt.py`; Speichername-Muster der älteren Tests erweitert.
- **Offen:** am iPhone prüfen (`docs/offen-nach-v55.md` Nr. 245); Werte der Einheit vom 26.11. gegen Garmin Connect vergleichen, falls Seite und Garmin für dieselbe Einheit verschieden anzeigen.

## V9.48.0 · 04.12.2026 · Karte K5 Teil 1: «Weiter» öffnet das Blatt «Route speichern» mit Start und Wetter (route-speichern-1.0)
Silas am 4.12.2026 (21:53): «K5». Plan aus dem Befund vom 3.12. (§5–6): «Fertig» speicherte sofort; die Meldung war im halben Blatt abgeschnitten, Startzeit und Wetter wurden nicht mitgespeichert und standen nicht im GPX. Teil 2 (der Planer in drei Stufen) folgt als eigene Version.
- **«Fertig» heisst «Weiter».** Es öffnet das Blatt **«Route speichern»** (nur mit mindestens zwei Punkten): Name (Platzhalter «Sportart Datum»), **Start** (Datum und Uhrzeit, Standard wie bisher), **Wetterzeile**, grosser Knopf **«Speichern»**. Gespeichert wird erst mit «Speichern» (vorher sofort bei «Fertig»). «‹ Zurück» schliesst das Blatt ohne Speichern. Name und «Speichern» sind aus «Details» ins Blatt gezogen (gleiche Kennungen `pl-name`, `pl-save`).
- **Wetterzeile:** «4 °C · 0 mm · Wind 1 km/h O · Stand 12:47» (Temperatur als Bereich ab 3 Grad Unterschied, Niederschlag = höchster Stundenwert, Wind = Mittel, Richtung am Start; fehlende Werte heissen «unbekannt», nie 0), «Aktualisieren» lädt neu. Ohne Zustimmung steht «Wetter laden (zustimmen)» (derselbe Schritt wie unter Details → Wetter); ohne Dienst «Wetterdienst nicht erreichbar» samt dem gespeicherten Stand; bei einem Start mehr als 15 Tage voraus der Satz, dass es nur 15 Tage Prognose gibt. Die Startzeit im Blatt ändern lädt das Wetter neu; das Feld unter Details bleibt, beide sind dieselbe Zeit.
- **Nach «Speichern»:** Meldung im Blatt, darunter **«Teilen»** und **«GPX herunterladen»** (vorher «GPX teilen», «GPX in Dateien») und, wenn möglich, «An Garmin senden» samt Anleitung – alles im Blatt statt im Scrollbereich darunter.
- **Datensatz** (`route-1.2`, alte Routen bleiben lesbar): zusätzlich `start` (Unix), `pause` und `wetter` = {stand, quelle, punkte (etwa zehn: km, Zeit, Temperatur, Niederschlag, Wind, Böen, Richtung)}. Eine geladene Route nimmt den gespeicherten Start nur, wenn er noch nicht vorbei ist (sonst die Standardzeit); ihr gespeicherter Wetterstand wird nur wieder mitgespeichert, wenn Route und Start unverändert sind.
- **Gespeichert › Routen:** hinter km und Hm steht Start und Temperatur («Fr 4.12. 13:00 · 4 °C»).
- **GPX:** Start und Wetterzusammenfassung in `<metadata><desc>`, je Wegpunkt (Start, Zwischenziele, Ziel) eine `<desc>` wie «km 4,5 · 13:06 · 4 °C · 0 mm · Wind 3 km/h NW». **Keine Zeit an den Trackpunkten**, damit Garmin die Datei weiter als Strecke liest (am iPhone prüfen). Dieselbe Datei geht bei «An Garmin senden» mit.
- Neues Modul `js/route-speichern.js` (`RS`, rein: Zürcher Zeit, Wetterpunkte, Wetterzeile, Listenzusatz, GPX-Texte, Startprüfung). Das Modul ruft nie ein Netz auf; das Wetter holt weiter nur `maybeWeather` nach der Zustimmung. Einwilligungen, Routing und Koordinaten-Rundung unverändert.
- Tests: `tests/test_v9480.cjs` (13); Anpassungen an `test_v9150.cjs` (Name und GPX-Knöpfe im neuen Blatt), `test_v9151.cjs` (ein gemeinsamer GPX-Text), Cache-Muster in `test_v9410.cjs`, `test_v9440.cjs`, `test_v9470.cjs`, `test_v9444.cjs`, `test_v9445.cjs`, `test_v9446.cjs`, `test_v9450.cjs`, `test_v9460.cjs`, `test_v9461.cjs`; `tools/durchklick_planer.py` (293 Schritte, 0 Fehler; neu: Blatt öffnet ohne zu speichern, Tippflächen, Wetter-Attrappe von Open-Meteo, Startzeit ändern, Datensatz, GPX-Datei ohne `<time>`, Routenliste). Speichername `notebook-v9480-route-speichern-…`.

## V9.47.0 · 04.12.2026 · Alltag als Anzeige: aktive Kilokalorien und Schritte an Tagen ohne Einheit (alltag-1.0)
Silas am 4.12.2026: «Warum ist Belastung «–»? Auch wenn ich aufstehe und mit dem Rad zur Arbeit fahre oder herumlaufe, sollten dort Werte einfliessen, nicht nur wenn ich Sport aktiv mache.» Vorher geprüft (Auftragsregel «ernüchternd → ehrlich melden»): Rückrechnung über 139 Tage aus `get_stats_range` (aktive Kilokalorien, Schritte) gegen die Einheiten der Seite.
- **Befund:** das Training erklärt über die 139 Tage deutlich weniger der aktiven Kilokalorien als über die letzten 28 Tage; auf Trainingstagen streut der Rest stärker als der Alltag selbst. Sauber sichtbar ist der Alltag nur an Tagen ohne Einheit (ein knappes Fünftel der Tage). Eine Umrechnung in Last-Punkte wäre bis zum Faktor 2 unsicher, der Puls im Tagesverlauf lässt sich nicht automatisch holen (nur von Hand im Chat). **Entscheid: reine Anzeige, keine Last.**
- **Anzeige (`alltag-1.0`):** an Tagen ohne Einheit (keine Aufzeichnung ab 10 Minuten) steht neu «Alltag 340 kcal · 9 800 Schritte» unter dem Ring «Belastung» (mit Einordnung «wenig / üblich / viel (üblich 180 kcal)» gegen die eigenen Tage ohne Einheit der 90 Tage davor, ab 8 Vergleichstagen), in der 7-Tage-Liste («Last 0 / Alltag 340 kcal») und in der kleinen Karte auf «Heute». An Trainingstagen nichts. Der Hinweistext unter der Karte nennt es.
- **Nicht angefasst:** Last, Fitness, Ermüdung, Form (`FK.pmc`), Belastungs-Ring, Ampel, Coach, Umplanen, Check-in, Garmin-Senden. Ein Test mit zwei Werten (mit und ohne Alltag-Werte) beweist, dass alle anderen Felder gleich bleiben.
- **Daten:** neue optionale Tagesfelder `kcalAktiv` (= `active_calories`) und `schritte` (= `steps`) aus derselben Abfrage `get_stats_range` wie `kcalOut`, nur abgeschlossene Tage (`tools/wellness.py`: `aus_stats`, `aus_stats_antwort`, Befehl `alltag`); die Tage ab 18.7.2026 sind nachgeholt, ab der nächsten Nacht kommen sie mit dem Update. Version `alltag` in `versions`.
- Tests: `tests/test_v9470.cjs` (12), `tests/test_tools.py` (4 neue Prüfungen: Felder, ganze Antwort, Befehl, Zusammenführen); Speichername-Muster der älteren Tests erweitert; Demo mit erfundenen Alltag-Werten.
- **Offen:** nach 4–6 Wochen prüfen, ob die Einordnung stimmt und ob eine Umrechnung in Last an Tagen ohne Einheit trägt (Intensitätsminuten als zweiter Anhaltspunkt), `docs/offen-nach-v55.md` Nr. 239 und 243.

## V9.46.1 · 04.12.2026 · Erholung, Schlaf, Belastung: Graf wie bei WHOOP, dieselbe Karte klein auf «Heute» (ringe-graf-1.0, ringe-heute-1.0)
Silas am 4.12.2026 (21:34, mit Screenshot der Seite und des WHOOP-Wochengrafen): «kannst du den Graf so wie in der Abbildung 2 machen, bei Abbildung 1 ist so wie auf der Seite», dazu auf die Frage nach «Heute»: «ja, ich glaube das ist wichtig». Das Band trägt er seit rund vier Monaten Tag und Nacht; beim Training zeichnet die Einheit den Puls vom Brustgurt auf (fenix oder Edge). Rechnung der Ringe (`ringe-1.2`) und Farben (`ringe-whoop-1.0`) bleiben unverändert.
- **Graf (`ringe-graf-1.0`, `js/v55.js`):** zwei Achsen mit den Marken 0 / 33 / 66 / 100 % – links blau (Belastung), rechts je nach Zone rot / gelb / grün (Erholung). Erholung als graue, gerade Linie mit Hohlpunkten in der Farbe der Zone und dem Prozentwert in derselben Farbe; Belastung als blaue Linie mit Hohlpunkten und blauem Wert; Schlaf bleibt als dünne hellblaue Linie ohne Werte. Jeder der sieben Tage steht auf der Achse als Wochentag und Tageszahl («Fr» / «04.»), der erste Tag und jeder Monatserste mit Monat. Der gewählte Tag (Standard: der jüngste) ist hell hinterlegt, fett beschriftet und in der Liste darunter markiert; ein Tipp auf den Graf oder auf eine Zeile der Liste wählt einen anderen Tag. Die Werte stehen so, dass sie weder den Punkt noch den Wert der anderen Linie überdecken (`FK.labelSeiten`, rein rechnerisch geprüft). 28 Tage: schmaler, ohne Werte an den Punkten, Tippen zeigt wie bisher die Einzelheiten.
- **Karte auf «Heute» (`ringe-heute-1.0`, `V55.ringeHeute`):** unter den Kacheln (Ampel, Status, Check-in) die drei Ringe des jüngsten Morgens, ein Satz zu den Messwerten gegen die eigenen 60 Tage (`FK.erholungSatz`: «Nicht erholt: HRV klar unter deinem Normal, Ruhepuls klar erhöht.», kein Rat zum Training) und «Verlauf ›» zu Analyse → «Belastung und Erholung». Ampel, Tagesbereitschaft, Coach und Check-in bleiben unverändert; ob die Tagesbereitschaft später entfällt, ist noch nicht entschieden.
- Tests: `tests/test_v9461.cjs` (19; Seite mit nachgebauter Umgebung ausgeführt, Graf abgefangen und Achsen, Punkte, Linien, Auswahl, Werte-Plugin, 28 Tage, hell/dunkel, Heute-Karte geprüft), Graf-Prüfungen in `tests/test_v9446.cjs` angepasst, Speichername-Muster in den älteren Tests; `tools/durchklick_ringe.py` um Auswahl in der Liste und die Heute-Karte erweitert (35 Schritte). `demo.html` neu.
- **Nur am iPhone prüfbar:** das Aussehen des Grafen (Chart.js lädt im Testlauf nicht): Lage der Prozentwerte, Breite der Achsenbeschriftung, Tippen auf einen Tag.

## V9.46.0 · 04.12.2026 · Karte: Thunderforest Outdoors als zweite Auslandskarte (thunderforest-1.0)
Silas am 4.12.2026 (12:25 und 21:07): Schlüssel von Thunderforest geschickt, damit Italien eine bessere Topokarte bekommt als OpenTopoMap. Gebaut wie Mapy (V9.20.0): der Schlüssel steht nur verschlüsselt in der Konfiguration, ohne Schlüssel gibt es die Karte nicht.
- **Neue Kachel «Thunderforest Outdoors»** (Länderkürzel EU) im Block «Ausland» (jetzt «· 7 Karten», nach Mapy Winter). Kachel-Adresse `https://api.thunderforest.com/outdoors/{z}/{x}/{y}.png?apikey=…`, Zoom bis 22, Quellenangabe «Maps © Thunderforest, Data © OpenStreetMap contributors» steht in der Karte (Pflicht des Anbieters), Eintrag in «Quellen und Lizenzen» (`KE.QUELLEN`, Nr. `thunderforest`).
- **Schlüssel nur verschlüsselt:** `config.thunderforest_key` in `data.enc.json`; `KE.tfSchluessel(D.config)` prüft Zeichen und Länge wie bei Mapy. Ohne Schlüssel entstehen weder Quelle noch Schicht noch Anfrage, ein Tipp auf die Kachel zeigt nur «Thunderforest braucht einen eigenen Schlüssel (thunderforest.com). Er ist noch nicht eingetragen.». Der Service Worker kennt Thunderforest nicht und legt nie Kacheln davon ab; in Quellcode, Tests, Doku und Demo steht kein echter Schlüssel (Tests und Durchklick nehmen einen erfundenen).
- **Vorlagen im Ausland:** Mapy zuerst, sonst Thunderforest Outdoors (nur mit Schlüssel), sonst OpenTopoMap; Skitour bleibt bei Mapy Winter oder OpenTopoMap (Outdoors zeigt keine Winterspuren). Eine selbst gewählte Auslandskarte bleibt, solange ihr Schlüssel da ist.
- **Grenzen, offen gesagt:** die Kachel-Adresse stammt aus der Dokumentation von Thunderforest und wurde von der Entwicklungsumgebung aus nicht live geprüft (kein Zugriff auf `api.thunderforest.com`). Der kostenlose Plan «Hobby Project» ist für nicht kommerzielle Nutzung gedacht und auf rund 150 000 Kacheln im Monat begrenzt (Stand der Dokumentation, kann sich ändern). Bleibt die Karte leer, zeigt die Seite nach ein paar Sekunden den Text «… lädt nicht (…)» (`kartenFehler`).
- Tests: `tests/test_v9460.cjs` (10); Anpassungen an `test_v9200.cjs`, `test_v9410.cjs`, `test_v9440.cjs`, `test_v9444.cjs`, `test_v9445.cjs`, `test_v9446.cjs`, `test_v9450.cjs` (Kartenliste, Speichername-Muster, «sieben Auslandskarten»); `tools/durchklick_karte.py` (479 Schritte, 0 Fehler; neu: ohne Schlüssel nur Meldung und keine Quelle, mit erfundenem Schlüssel Kachel-Adresse, Schicht sichtbar, Quellenangabe, Schlüssel nur in Anfragen an `api.thunderforest.com`, andere Grundkarte blendet sie aus). Speichername `notebook-v9460-thunderforest-…`.
## V9.45.0 · 04.12.2026 · Trainingseffekt von Garmin: Karte auf der Einheit-Seite und kleine Zahlen in den Listen (trainingseffekt-1.0)
Silas am 4.12.2026: «kannst du bei der Einheit die ich absolviere auch so eine Bewertung schreiben? … einen Trainings Effect … damit ich sehe was diese Einheit gebracht hat», danach «du kannst die Scores auf der Webseite importieren», Skizze bestätigt, «wenn ich auf i drücke kommt dann der Text? wenn ja dann kannst du bauen» (Auftrag `auftrag-trainingseffekt`, Skizze `skizze-trainingseffekt`).
- **Quelle und Speicher:** Garmins `training_effect` (aerob 0–5), `anaerobic_training_effect` (0–5) und `training_effect_label` aus `get_activity`, unverändert und ohne eigene Rechnung. Je Garmin-ID in `garmin_te` (`aerob`, `anaerob` auf eine Stelle gerundet, `label` in Grossbuchstaben, `abgerufen`) – wie `garmin_selbst`, weil der Monatsexport die Aktivitäten neu aufbaut und nur die Garmin-ID erhält. Das Datenformat wächst nur um diesen optionalen Schlüssel; Aktivitäten bekommen keine neuen Felder. Garmins `training_load` wird nicht gespeichert.
- **Einlesen:** Tag- und Nacht-Update nehmen die drei Werte aus demselben `get_activity` wie Notiz und Selbsteinschätzung mit (`tools/merge_daily.py`, `tools/notizen.py` `te_von`/`te_einlesen`). Fehlt der Wert noch (Garmin liefert manchmal erst nach der Synchronisation), fragt die Nacht die Aktivität bis 7 Tage danach erneut ab; ein vorhandener Wert wird nie durch «leer» ersetzt, ein geänderter Wert gilt neu. **Einmaliges Nachholen:** `python3 -I tools/notizen.py te data.json --alle --max 30` nennt jede Nacht die 30 neuesten Aktivitäten ohne Eintrag (nur lesend), bis `noch_offen` 0 ist (`docs/anleitung/updates.md`, Nacht-Update, Schritt d).
- **Anzeige (nur Anzeige):** Karte «Trainingseffekt · Garmin» oben auf der Einheit-Seite (Explorer): Hauptnutzen mit Punkt in der Farbe wie in Garmin Connect (leicht aerob grün, hoch aerob orange, anaerob violett; Erholung, Basis, Tempo, Schwelle, VO2max, Anaerober Bereich, Sprint; ein unbekanntes Label steht roh da, grauer Punkt), zwei Balken Aerob und Anaerob (0–5, Zahl mit Komma; Farben wie die Skala in Garmin Connect: grau unter 2, blau 2–3, grün 3–4, orange 4–5, rot bei 5; dunkel und hell). **Keine eigenen Texte (Silas 4.12.2026: «übernimm das einfach so»):** Überschriften und Sätze stehen wörtlich so da, wie Garmin Connect sie zeigt (`TE.TEXTE`, aus vier Bildschirmfotos der App: Basis, Schwelle, Erholung, Anaerober Bereich; Schlüssel «Label|ganze Zahl des Werts», wie gesehen). Neben dem Balken steht Garmins Überschrift (z. B. «Auswirkung auf die Laktatschwelle», «Geringer anaerober Nutzen»); **ⓘ** (44 × 44 px) öffnet Garmins Beschreibung des Hauptnutzens und die Sätze zu Aerob und Anaerob. Zu einer Kombination aus Label und Wert, die noch nicht aus Garmin Connect übernommen ist (z. B. Tempo, VO2max, Sprint), erscheint **kein Text und kein ⓘ** – es wird nichts ergänzt; weitere Texte kommen dazu, sobald Bildschirmfotos der Garmin-Seite vorliegen (Garmin liefert die Texte nicht über die Schnittstelle, nur Zahlen und Label). Mein früherer eigener ⓘ-Text samt Skalenwörtern («Erhaltend», «Verbessernd» …) ist entfernt. Kleine Zahlen «3,4 · 1,2» (aerob · anaerob) neben «erledigt» auf der Karte der Aktivität (Heute, Plan-Liste), «TE 3,4 · 1,2» in der Aktivitätenliste und im Tagesblatt. Ohne Werte erscheint nichts.
- **Nichts ändert sich:** Ampel, Tagescoach, Umplanen, Formkurve und Trainingslast lesen `garmin_te` nicht (Test liest alle Module). Der Score (Ausführung des Plans) ist eine eigene Etappe.
- Demo: `makeDemo` legt erfundene Werte für die letzten Aktivitäten an (jede fünfte ohne), `demo.html` neu erzeugt.
- Tests: `tests/test_v9450.cjs` (11, davon einer für die wörtlichen Garmin-Texte und «ohne Text kein ⓘ»), `tests/test_tools.py` um acht Prüfungen ergänzt (Werte, Liste «offen», Nacht-Update, Wiederholung, Änderung), neu `tools/durchklick_trainingseffekt.py` (53 Schritte, 0 Fehler: iPhone dunkel und hell, Desktop; Karte, ⓘ, Karte ohne Garmin-Text ohne ⓘ, Listen, Tagesblatt); `test_v9410`/`test_v9440`/`test_v9444`/`test_v9445`/`test_v9446` erkennen den Speichernamen `notebook-v9450-trainingseffekt-…`. Alle bisherigen Tests unverändert bestanden.
- **Nur am iPhone und nach dem ersten Update prüfbar:** dass die letzten drei Aktivitäten dieselben Zahlen und denselben Hauptnutzen zeigen wie Garmin Connect (die Werte kommen erst mit dem nächsten Tag- oder Nacht-Update ins Gerät).

## V9.44.6 · 04.12.2026 · Erholung, Schlaf, Belastung: die letzten 7 Tage als Liste mit Wochentag und Datum, Farben wie bei WHOOP (ringe-tage-1.0, ringe-whoop-1.0)
Silas am 4.12.2026 (12:33): «diese anzeige finde ich mega gut – kannst du unten jeweils 7 tage zeigen? und die auch sauber anschreiben, datum und tag … kritischer als alles ist immer gut», danach: «die farben der anzeige kannst du von whoop kopieren, 1:1».
- **Liste «Die letzten 7 Tage»** unter der Grafik (Analyse → Belastung und Erholung): neuester Tag oben, links **Wochentag und Datum** («Fr 04.12.», darunter «heute»/«gestern»), dann Erholung (mit HRV und Ruhepuls), Schlaf (mit Schlafdauer) und Belastung (mit Tageslast oder «noch offen»). Lücken bleiben Lücken («–», «keine Werte»), nie ein anderer Tag eingesetzt. Bei «28 Tage» bleibt die Liste bei sieben Zeilen. Rechnung der Ringe unverändert (`ringe-1.2`); `FK.ringeZeilen`, `FK.wochentag`, `FK.datumKurz` (UTC, kein Tagesversatz).
- **Grafik:** jeder Tag der Achse mit Wochentag und Datum in zwei Zeilen; bei 7 Tagen sind alle sieben beschriftet; der Tooltip beginnt mit «Fr, 04.12.2026».
- **Farben wie WHOOP (Brand-Richtlinien):** Erholung grün `#16EC06` ab 67 %, gelb `#FFDE00` 34–66 %, rot `#FF0026` bis 33 % (Ring, Punkte und Linie wechseln mit der Zone), Schlaf `#7BA1BB`, Belastung `#0093E7`, Karte im Dunkeln mit dem Verlauf `#283339` → `#101518`. Die Legende steht als Zeile mit den Zonen unter der Grafik (statt der Chart.js-Legende). Nur Farben, kein Logo, keine Schrift.
- **Belastung «–»/«offen»:** hat nichts mit fehlendem Sport zu tun – der Tag gilt als offen, bis die Einheiten bis dahin eingespielt sind. **Alltag zählt noch nicht** (Rad zur Arbeit, Gehen): die Belastung kommt aus der Trainingslast aufgezeichneter Einheiten. Eine Alltagslast (Tagespuls ausserhalb der Einheiten) braucht neue Felder im Garmin-Update und kommt als eigener Auftrag (offen-nach-v55 Nr. 239).
- Tests: `tests/test_v9446.cjs` (10), Speichername-Muster in `tests/test_v9410.cjs`, `test_v9440.cjs`, `test_v9444.cjs`, `test_v9445.cjs`; Durchklick `tools/durchklick_ringe.py` (21 Schritte, 0 Fehler; ohne Chart.js aus dem Netz, die Grafik selbst ist darin nicht gezeichnet). Speichername `notebook-v9446-ringe-whoop-…`.

## V9.44.5 · 04.12.2026 · Karte: Wind-Blatt klein und ganz unten (wind-unten-1.0)
Silas am 4.12.2026 (12:31, mit Bildschirmfoto): «Es stört mich, dass beim Wind das Fenster in der Mitte ist. Es müsste kleiner sein und unten im Bildschirm stehen, sodass man die Karte oben gut sieht – dann macht das mit den Ringen auch Sinn.» Auf dem Foto war das Blatt rund 340 pt hoch (vier Zeilen Hinweistext, zwei Knopfzeilen) und stand über dem unteren Blatt (Sport, Suche) und der Quellenangabe; die Ringe hatten nur das obere Drittel der Karte.
- **Kompakt:** eine Kopfzeile (Mittelpunkt «Mein Standort | Kartenmitte», Symbolknöpfe «Neu laden» und «Hinweis», «×», alle 44 px), darunter der Satz, darunter die Stundenkarten (60 statt 66 px breit, Symbol 20 statt 24 px, kleinere Abstände). Der Titel «Wind & Wetter» bleibt nur für Vorlesegeräte (`sr-only`). Auf dem Handy rund 185 statt 340 pt hoch.
- **Hinweis hinter «i»:** der Text zur Genauigkeit (10 m über Boden, grobes Raster, Hangwinde, Quelle Open-Meteo) und «Zustimmung widerrufen» liegen in einem Kasten, den «i» auf- und zuklappt; beim Schliessen des Blatts ist er wieder zu. Ohne Zustimmung gibt es weder «i» noch «Neu laden» (die Zustimmungsfrage bleibt wie bisher).
- **Ganz unten:** Solange das Wind-Blatt offen ist, weichen das untere Blatt (Sport, Suche) und die Legende (Klasse `wind-offen` an der Karte); das Wind-Blatt steht direkt über Massstab und Quellenangabe (ohne den früheren Zusatzabstand für die Home-Leiste). Beim Öffnen geht auch das Gespeichert-Blatt zu. Beim Schliessen kommt das untere Blatt zurück.
- **Kartenmitte** bleibt die Mitte des freien Bereichs über dem Blatt (V9.44.2); weil das Blatt tiefer steht, liegt sie jetzt tiefer, die Ringe haben den ganzen oberen Teil der Karte.
- Tests: `tests/test_v9445.cjs` (10); Anpassungen an `test_v9440.cjs`, `test_v9410.cjs`, `test_v9444.cjs` (Speichername-Muster); `tools/durchklick_karte.py` (465 Schritte, 0 Fehler; neu: Blatt unten und höchstens 30 % der Kartenhöhe, unteres Blatt und Legende weichen, «i» auf und zu, Tippflächen mit offenem Hinweis). Speichername `notebook-v9445-wind-unten-…`.

## V9.44.4 · 04.12.2026 · Planer und Karte: gespeicherte Route wirklich löschen (route-loeschen-1.0); Hinweis auf Mapy Outdoor
Silas am 4.12.2026 (07:07): «ich habe probiert eine Route zu erstellen, diese habe ich mehrmals gelöscht, leider geht das nicht, sie wird immer wieder angezeigt.» Dazu: «OpenTopoMap und IGN Topo sehe ich nicht – sollten diese auch in der Schweiz funktionieren? Gibt es noch Topokarten für Italien?»
- **Ursache (im Demo nachgestellt):** «Fertig» speichert die Route sofort (`fertig-1.0`). Im Planer gab es aber nur «Alle Punkte löschen» und «Neu»; beide leeren nur den Planer. Die gespeicherte Route blieb als gestrichelte blaue Linie auf der Karte und in «Gespeichert → Routen» – egal wie oft man im Planer «löschte». Löschen ging nur über Gespeichert → Routen → «Löschen» → «Wirklich löschen?». Wurde dort gelöscht, während der Planer dieselbe Route noch hielt, legte ein späteres «Fertig» sie unter derselben Kennung neu an.
- **⋯-Menü im Planer:** neuer Eintrag **«Gespeicherte Route löschen»** (nur sichtbar, wenn die Route gespeichert ist). Zwei Tipps: erster fragt «Wirklich löschen?» (Menü bleibt offen), zweiter löscht auf diesem Gerät, in den Eingaben und auf der Karte und leert den Planer. «Alle Punkte löschen» sagt jetzt dazu, dass die gespeicherte Route bleibt und wie man sie löscht.
- **Liste (Gespeichert → Routen):** gleicher Löschweg (`routeLoeschen`); die Hervorhebung der Route verschwindet mit, und hält der Planer genau diese Route, wird er geleert (`RTUI.routeGeloescht`).
- **Wieder gespeichert (gleiche Kennung):** die Route gilt nicht mehr als «entfernt» (`routen_entfernt`), der Sendestand dafür wird zurückgesetzt, damit ein erneutes Löschen wieder ankommt.
- **Karten:** **IGN Topo (und IGN Plan) decken nur Frankreich ab**, in der Schweiz sind sie absichtlich leer (Hinweis seit V9.44.3). **OpenTopoMap:** der Server sendet für Web-Apps nach Berichten keine Freigabe (CORS); MapLibre braucht sie, die Kacheln werden deshalb wahrscheinlich blockiert (nicht von hier prüfbar). Lädt eine Auslandskarte nicht, nennt der Hinweis jetzt **Mapy Outdoor** als Ausweichkarte (Topokarte für ganz Europa, auch Italien; läuft nachweislich).
- Tests: `tests/test_v9444.cjs` (9); `tests/test_v9150.cjs` (acht Menüeinträge); Durchklick `tools/durchklick_planer.py` (254 Schritte, 0 Fehler; neu: Menüeintrag, Rückfrage, Löschen aus Menü und Liste, Planer leer). Speichername `notebook-v9444-route-loeschen-…`.

## V9.44.3 · 04.12.2026 · Karte: leere Kartentypen – Grundkarte nie unsichtbar, Hinweis für Länderkarten, Fehlertext bei fehlenden Kacheln (grundkarten-leer-1.0)
Silas am 4.12.2026 (Video 06:42): «schau dir an, wie viele Kartentypen einfach leer sind!» – Landeskarte (Farbe), OpenTopoMap, IGN Plan, IGN Topo, basemap.at und Mapy Winter zeigten nur eine graue Fläche; Landeskarte s/w, Nacht, Winterkarte und Mapy Outdoor liefen.
- **Grundkarte nie unsichtbar:** Der Deckkraft-Regler einer Grundkarte (Kartentyp) beginnt bei **30 %** statt 0 %; ein früher gespeicherter Wert unter 30 % gilt als Standard (100 %). Grund: Seit V9.44.0 liegt keine Hintergrundfläche mehr hinter den Karten (CARTO entfernt); eine auf 0 % gestellte oder gespeicherte Grundkarte ist deshalb einfach leer. Überlagerungen (Veloland, Heatmap …) dürfen weiter bis 0 %.
- **Länderkarten sagen es selbst:** IGN Plan und IGN Topo decken nur Frankreich, basemap.at nur Österreich ab. Schaut die Karte woanders hin (z. B. Chur), steht unter «Kartentyp» ein Satz: «IGN Plan deckt nur Frankreich ab – an diesem Ort ist sie leer. Für die Schweiz: Landeskarte, Luftbild oder OpenTopoMap.» (`KE.abdeckung`, Gebiete als Rechtecke, Korsika und Vorarlberg eingeschlossen).
- **Fehlende Kacheln melden sich:** Liefert eine gewählte Karte nach 4 Sekunden mindestens zwei Fehler (`map.on("error")`, gezählt je Quelle), steht unter «Kartentyp»: «Name lädt nicht (Fehlertext). Eine andere Karte wählen oder später noch einmal versuchen.» So sehen wir, ob es an der Adresse, am Netz oder an der Quelle liegt.
- Nichts entfernt, alle Kennungen, Knöpfe und Quellen gleich.
- Tests: `tests/test_v9440.cjs` (19: Untergrenze, Abdeckung, Hinweiszeile); `test_v9130`/`test_v9200`/`test_v9410` um die neue Versionskennung und den Speichernamen ergänzt; Durchklick `tools/durchklick_karte.py` (444 Schritte, 0 Fehler; neu: IGN/basemap.at-Hinweis über Chur, OpenTopoMap ohne Hinweis, Deckkraft jeder Grundkarte ≥ 30 %). Speichername `notebook-v9443-grundkarten-leer-…`.
- **Nicht von hier prüfbar** (kein Zugang zu den Kartenservern): ob «Landeskarte (Farbe)», OpenTopoMap und Mapy Winter nach dieser Änderung Kacheln zeigen. Zeigt eine noch leer, steht jetzt der Fehlertext da – bitte melden.

## V9.44.2 · 03.12.2026 · Karte: Wind-Fenster verdeckt die Kartenmitte nicht mehr (wind-mitte-frei-1.0); Kartentypen-Blatt (Nachtrag)
Silas am 3.12.2026 (23:33): «wenn der Wind angezeigt wird für die Jagdkarte finde ich alles gut. Nur das Fenster darf nicht in Kartenmitte sein, wenn dort gewählt werden kann Kartenmitte. Sonst verdeckt es die Ansicht. Beim Standort geht es, da die Kreise beim Standort angezeigt werden und die Karte verschoben werden kann.»
- **Wind & Wetter, «Kartenmitte»:** der Mittelpunkt der Ringe liegt jetzt in der Mitte des **freien** Kartenbereichs über dem Fenster (waagrecht Mitte, senkrecht halbe Höhe bis zur Oberkante des Fensters), nicht mehr in der Mitte der ganzen Karte, die das Fenster verdeckt hat. Der orange Punkt, die Ringe, die Beschriftungen und der Ort, für den das Wetter geladen wird, folgen diesem Punkt; wird das Fenster höher oder niedriger (Wetter geladen, Text länger), wandert er mit (`ResizeObserver`). «Mein Standort» ist unverändert (Ringe um den Standort, Karte frei verschiebbar); ohne offenes Fenster bleibt es die Mitte der Karte.
- **Kartentypen:** alle Kachel-Reihen im Ebenen-Blatt sind jetzt Gitter (nichts steht mehr hinter dem rechten Rand, auch «Jagd» in den Sport-Karten nicht). «Ausland» (sechs Karten) ist ein aufklappbarer Block unter den Schweizer Karten (**▸ Ausland · 6 Karten**, Tippfläche ≥ 44 px); er klappt von selbst auf, wenn die Karte ins Ausland schaut oder eine Auslandskarte gewählt wird. Grund: höchstens 10 Bedienelemente ohne Blättern.
- Tests: `tests/test_v9440.cjs` (17: Gitter, Ausland-Block, Wind-Mitte); Durchklick `tools/durchklick_karte.py` (432 Schritte, 0 Fehler; neu: «Kartenmitte liegt über dem Wind-Fenster», Attrappe merkt sich `unproject`). Speichername `notebook-v9442-wind-mitte-…`.
- **Offen:** «Landeskarte» (Farbe) zeigt am iPhone nur die graue Fläche mit den Ebenen darüber (Videos von Silas, 23:20): die Schichten sind wie bei «Landeskarte s/w» gebaut (gleiche Kachelquelle, nur anderer Name); Ursache im Code nicht gefunden, bis jetzt von hier nicht prüfbar (kein Zugang zu swisstopo). Prüfschritt für Silas: die Kachel-Adresse im Safari öffnen.

## V9.44.1 · 03.12.2026 · Karte: Kartentypen auf einen Blick (ebenen-kacheln-1.0, Nachtrag)
Silas am 3.12.2026 nach V9.44.0: «wo sind die Auslandkarten?» – sie standen in der Kartentyp-Reihe rechts hinter «Luftbild» und waren nur durch Wischen erreichbar; seit der Umstellung auf Kacheln fehlte der Umschalter «Schweiz | Ausland».
- **Kartentyp als Gitter statt wischbare Reihe:** unter «Kartentyp» stehen jetzt die Überschriften **Schweiz** (Landeskarte s/w, Landeskarte, Nacht, Winterkarte, Luftbild) und **Ausland** (OpenTopoMap, IGN Plan, IGN Topo, basemap.at, Mapy Outdoor, Mapy Winter), alle Kacheln sichtbar, nichts hinter dem Rand. Die Überschrift der Region, in die die Karte gerade schaut, ist hell hervorgehoben (`regionZeigen` scrollt nichts mehr, sondern setzt `data-region`).
- **Nur im Gitter geändert:** `#lay-base` bekommt `ebk-gitter` (`grid`, mindestens 62 px je Kachel); alle anderen Reihen bleiben wischbar. Nichts entfernt, alle Kennungen und Knöpfe gleich.
- Tests: `tests/test_v9440.cjs` um einen Test erweitert (16); `tools/durchklick_karte.py`: «Blatt hebt Ausland hervor, alle Auslandskarten sichtbar ohne Wischen». Speichername `notebook-v9441-ebenen-gitter-…`.
- **Offen:** «Landeskarte» in Farbe werde nicht richtig angezeigt (Silas, Video folgt) – Ursache noch nicht gefunden; die Winterkarte funktioniert.

## V9.44.0 · 03.12.2026 · Karte, Etappe K3: Ebenen-Blatt aus Kacheln (ebenen-kacheln-1.0) und Grundkarten (grundkarten-sw-1.0)
Silas am 3.12.2026: Nacht-Karte zeigte «API KEY REQUIRED» → «kannst du die Landeskarte in Schwarz-Weiss darstellen», Startkarte «Landeskarte in Schwarz-Weiss (swisstopo)», nächste Etappe «K3 Ebenen-Blatt», keine Versionszeile im Blatt (Plan `auftrag-karte-komoot-strava`, Etappe K3).
- **Grundkarten:** die Startkarte ist jetzt die **Landeskarte s/w** (swisstopo «Pixelkarte grau», vorher «Grau», `base = "grau"`). Die CARTO-Weltkarten unter der Schweiz sind weg (sie verlangten einen Schlüssel und zeigten «API KEY REQUIRED»): darunter liegt nur noch eine glatte Fläche (`weltDunkel` #0d1012 bei Nacht, `weltHell` #e4e6e8 sonst). **Nacht** bleibt erreichbar und ist die abgedunkelte Landeskarte s/w; ausserhalb der Schweiz ist sie eine dunkle Fläche, dort helfen die Auslandskarten. CARTO-Quelle aus «Quellen und Lizenzen» entfernt.
- **Ebenen-Blatt aus Kacheln:** jede Karte, Sport-Karte, Spur-Darstellung und Ebene ist eine Kachel mit eigenem kleinen Vorschaubild (nur CSS, keine Fremdanfragen, keine Bilddateien; 74 × 76 px, ≥ 44 px Tippfläche). Reihenfolge: **Kartentyp** (elf Karten in einer Reihe, seitlich wischbar, die Reihe springt zur Region der Karte) · **Sport-Karten** (Keine · Skitour · Wandern · Rad · Jagd) · **Meine Spuren** (Heatmap · Nach Sport) · **Farben der Heatmap** (Klar · Feuer) · **Ebenen** (Wind · Jagdposten) · «Weitere Ebenen» (aufklappbar: Sommer, Winter, Wild & Jagd, Ausland) · **Gelände** (Hangneigung ab 30° · 3D) · Deckkraft (je aktive Ebene) · Quellen und Lizenzen. Der Umschalter «Schweiz | Ausland» entfällt, es gibt nichts weniger als vorher.
- **«Keine»:** schaltet alle Zusatzebenen und die Jagdposten aus; Kartentyp und Spuren bleiben. Die Zahl am Ebenen-Knopf zählt die eingeschalteten Ebenen (ohne Kartentyp und Spuren; Jagdposten zählt mit).
- **Namen:** lange Namen tragen weiche Trennstriche (Landes-karte, Wander-wege), kein Umbruch mitten im Wort mehr. In der Fehlermeldung und in der Liste «Aktive Ebenen» fehlen sie.
- **Klassenname `ebk`/`ebk-reihe`** statt `kachel`: `.kachel` gehört den Heute-Kacheln in `css/v6.css` und hatte die Vorschaubilder auf eine Linie zusammengedrückt.
- **Abweichungen vom Plan K3 (bewusst):** Deckkraft bleibt eine Liste unter «Deckkraft» statt eines Reglers in jeder Kachel; keine ⓘ-Farblegenden je Ebene; die Heatmap-Kacheln «Alle · Dieses Jahr · Letzte 4 Wochen · Nach Sport» (Rest von K4) sind nicht gebaut; keine Versionszeile im Blatt (Silas: Nein).
- Tests: `tests/test_v9440.cjs` (15); `test_v9130`, `test_v9264`, `test_v9430` an die Kacheln angepasst (kein Test gelöscht), `test_v9410`/`test_v9420`/`test_v9430` erkennen den neuen Speichernamen; `tools/durchklick_karte.py` angepasst (429 Schritte, Kacheln ≥ 44 px).
- **Nur am iPhone prüfbar:** wie die Vorschaubilder und die Landeskarte s/w auf dem echten Bildschirm wirken, und dass «Nacht» keine Fehlermeldung mehr zeigt.

## V9.43.0 · 03.12.2026 · Karte, Etappe K4: Heatmap-Look «Klar» (heatmap-look-1.0)
Silas am 3.12.2026: «die heat map sieht immer noch nicht wie Strava aus» und «kannst du die seite anpassen? du kannst beginnen» (Plan `auftrag-karte-komoot-strava`, Etappe K4; Vorbild der Look einer fremden Heatmap, gemessen an seinem Bildschirmfoto: nur Farben, Linienbreiten und Leuchten, nichts davon als Datei, Name oder Zeichen in der Seite).
- **Neuer Standard «Klar»:** dünne, scharfe Linien (Kern 0,6 / 1,1 / 2 / 2,6 px bei Zoom 6 / 10 / 14 / 17 statt 0,6 / 1,2 / 2,4 / 4), kaum Leuchten (nur ein schmaler, dunkler Rand von höchstens 5,6 px und 32 % Deckkraft statt 22 px bunt leuchtend), Deckkraft 70 % → 100 %. Die Rampe läuft **Magenta → Rosa → Lachs → Creme** (7 Stützstellen, `#B64494` … `#F6D8A0`) statt Dunkelrot → Orange → Gelb → Weiss.
- **Helle Grundkarten (Landeskarte, Winter, Grau, Ausland):** dort läuft die Rampe dunkler (Magenta → Rot → Orange, `#B64494` … `#D86412`), weil Creme auf Hell nicht zu sehen wäre und gerade die meistgefahrenen Wege verschwinden würden. Nacht und Luftbild behalten die Rampe bis Creme. Der Wechsel folgt der Grundkarte von selbst.
- **«Feuer» bleibt erreichbar:** unter Ebenen → «Darstellung der Spuren» steht eine zweite Zeile «Farben der Heatmap: **Klar | Feuer**» (nur sichtbar, solange die Heatmap an ist). «Feuer» ist der bisherige Look, Wert für Wert unverändert. Die Wahl wird gemerkt (`sf.heat.look`). Die Legende («Häufigkeit 1× – ab n×») nimmt den Verlauf des gewählten Looks.
- **Eine Stelle für alle Werte (heatmap-look-1.0):** neues Modul `js/karte-heat.js` (`KH`, rein, ohne DOM). Farben, Breiten, Deckkraft und Zoomstufen stehen nur dort; `index.html` holt alles über `KH.paint(look, hell)`, `KH.deckkraft`, `KH.verlauf`. `HEAT_RAMP` und `HEAT_OP` in der Seite entfallen (die Werte von «Feuer» stehen unverändert in `KH.LOOKS.feuer`). `KH.pruefen()` prüft Reihenfolge (Stützstellen aufsteigend, auf Dunkel wird die Linie mit der Häufigkeit heller), gültige Farben und den **Mindestkontrast 3 : 1** gegen eine sehr dunkle bzw. helle Karte (WCAG-Formel).
- **Unverändert:** Häufigkeitsberechnung (25-m-Zellen, Log-Skala bis P97, elf Stufen), Zwischenspeicher der Heatmap, Deckkraft-Regler unter «Aktive Ebenen» (Faktor auf die Kurve des gewählten Looks), «Nach Sport», 3D, Filter, Sportwahl.
- Tests: `tests/test_v9430.cjs` (12: Kennung, Reihenfolge, Kontrast, hell/dunkel, Linienbreiten, Regler, Legende, Einbindung in die Seite, Speicher); `test_v9410` und `test_v9420` erkennen den neuen Speichernamen; `tools/durchklick_karte.py` um 10 Schritte erweitert (Look wählen, gemerkt, Rampe auf der Landeskarte dunkler, zurück auf Nacht; 393 Schritte, alle Tippflächen ≥ 44 px, «Klar | Feuer» mit Mindestbreite). Cache `notebook-v9430-heat-look-2026-12-03`.
- **Nur am iPhone prüfbar:** wie die Linien auf der echten Karte wirken (Dicke, Rand, Farbe auf Nacht, Landeskarte und Luftbild); die Attrappe im Durchklick zeichnet keine Linien. Die zwei Zahlen, die Silas am ehesten ändert: Kernbreite `KH.LOOKS.klar.kern.breite` und Randbreite `…rand.breite`.

## V9.42.0 · 03.12.2026 · Karte, Etappe K2: unteres Blatt «Sport | Suche», Filter-Blatt, Gespeichert (karte-blatt-1.0, sport-wahl-1.0, filter-histogramm-1.0)
Silas am 3.12.2026: «weiter» (Plan `auftrag-karte-komoot-strava`, Etappe K2; Vorbild Komoot). Nur die Leiste unten und die Blätter; Ebenen-Blatt aus Kacheln (K3) und Planer (K5) kommen später.
- **Unten ein Blatt «Sport | Suche»:** «Sport ▾» und die Ortssuche (vorher oben links) stehen in einer Zeile am unteren Rand. Ein Griff darüber (88 × 44 px, antippen oder nach oben ziehen) klappt die Chips **Gespeichert · Zeitraum · Länge · Höhe** und die Kennzahlzeile auf («1454 Aktivitäten · 32’696 km · 1969:35:43», Zeiten als h:mm:ss). Der Zustand (zu/halb) wird gemerkt. Im Planer ist das Blatt weg.
- **Kein Rundknopf «Meine Daten» mehr, keine Seitenspalte:** am Rand bleiben **Ebenen** und **Planen**. «Heatmap · Nach Sport · 3D» wandern ins Ebenen-Blatt («Darstellung der Spuren»).
- **Sport-Blatt (sport-wahl-1.0):** «Alle Sportarten» und nur Sportarten mit GPS-Spur, je mit Anzahl und Haken; nach der Wahl schliesst das Blatt, der Knopf trägt den Namen (Mehrere bei gemischter Wahl), eine kurze Meldung nennt «Heatmap: <Sport> · n Aktivitäten», und die Heatmap ist an. Der **Planer startet mit der gewählten Sportart** (Rad → zuletzt benutzte Rad-Art, Lauf → Laufen/Trail, Wandern, Ski → Skitour); bei «Alle» bleibt die zuletzt benutzte.
- **Filter-Blatt (filter-histogramm-1.0):** oben **Zeitraum** (Dieses Jahr · 12 Monate · Alles), dann **Länge** und **Höhe** als Histogramm mit Doppelregler (ganz aussen = keine Grenze), Sportart, «Mehr Filter» (Saison, Jahr, Datum, Dauer, Puls, Watt, Typ, Name, Wochentag), die Kennzahlen, die Treffer und ein fester Fuss **«Zurücksetzen | n Aktivitäten»**. Die Regler schreiben in die bisherigen Felder: **gleiche Filter, gleiche Treffer** (im Durchklick nachgeprüft). Chips im unteren Blatt zeigen den gesetzten Wert (z. B. «Länge 20–60 km»).
- **Gespeichert:** Punkte und Routen (mit GPX-Import) im selben Blatt, geöffnet über den Chip «Gespeichert».
- **Zuletzt gesucht:** in der Ortssuche die letzten 8 Orte (nur auf diesem Gerät, `sf.suchVerlauf`), antippbar, «Löschen» leert.
- **Technik:** neues Modul `js/karte-filter.js` (`KF`, rein, mit Tests); `index.html` (`#unten`, `#sport-blatt`, `#panel` als Blatt, `histoBauen`, `chipsStand`, `sportStand`, `panelAuf/panelZu`, Höhen `--bar-h`/`--balken-h` schieben Massstab, Quellenangabe, Legende und Wind-Blatt nach oben); `RTUI.setSport` nach aussen.
- Tests: `tests/test_v9420.cjs` (13); `test_v9130`, `test_v9390`, `test_v9410` auf das neue Blatt angepasst; `tools/durchklick_karte.py` neu geschrieben (366 Schritte, alle Tippflächen ≥ 44 px, Filter-Blatt auf dem Handy mit 6 Bedienelementen ohne Blättern). Cache `notebook-v9420-karte-blatt-2026-12-03`.
- **Nur am iPhone prüfbar:** echte Karte (Heatmap folgt der Sportwahl, Massstab und Quellenangabe über dem Blatt), Wischen am Griff, die Doppelregler im Histogramm mit dem Finger (iOS-Daumen), Tastatur über dem unteren Blatt beim Tippen in der Suche.

## V9.41.0 · 03.12.2026 · Karte, Etappe K1: Startbild mit fünf Bedienelementen (karte-start-1.0, wegen-folgen-1.0, heatmap-regler-1.0)
Silas am 3.12.2026: «du kannst beginnen» (Plan `auftrag-karte-komoot-strava`, Startbild B «reduziert (5)»; Vorbild Komoot, Ebenen und Heatmap nach Strava). Nur das Grundgerüst; Sport-/Such-/Gespeichert-Leiste (K2) und das Ebenen-Blatt aus Kacheln (K3) kommen in eigenen Etappen.
- **Startbild:** Suche oben links; **Ebenen, Meine Daten und Planen** als Spalte rechts (Planen als Hauptknopf in der Akzentfarbe); darunter der Standort-Knopf. **Zoom ± entfällt** (Zwei-Finger-Zoom genügt), der **Kompass** erscheint nur, wenn die Karte gedreht oder gekippt ist (Tippen = Norden). Alle Knöpfe der Kartenbibliothek mindestens 44 px. Im Planer-Modus, im Punkt-Modus und bei vollem Blatt bleiben dieselben Regeln wie bisher (Spalte weg bzw. Planen als Schliessen-Knopf).
- **Wind** ist kein runder Knopf mehr, sondern ein Eintrag im Ebenen-Blatt («Wind und Ringe um den Standort», `#btn-wind`, gleiche Schaltlogik). Öffnet das Wind-Blatt, geht das Ebenen-Blatt zu, damit die Ringe frei auf der Karte stehen. Ringe, Fahne, Zustimmung und Open-Meteo-Regeln unverändert.
- **Planer: «Magnet» heisst «… folgen» (wegen-folgen-1.0, aus der Sicherung vom 25.11.):** je Sportart «Skirouten folgen», «Wanderwegen folgen», «Strassen folgen» (Rennrad), «Trails folgen» (MTB), sonst «Wegen folgen»; ist er aus, steht «Gerade Linie». Kennung und Logik `magnet-1.0` bleiben.
- **Heatmap-Regler (heatmap-regler-1.0, aus der Sicherung vom 25.11.):** unter «Aktive Ebenen» hat «Meine Spuren» bzw. «Spuren nach Sport» einen Deckkraft-Regler (Standard 100 %, ✕ schaltet aus). Dazu in «Meine Daten → Spuren» die Zeile «Alle n Aktivitäten. Einheiten ohne GPS (Rolle, Hallenbad) haben keine Spur.» bzw. «a von g Aktivitäten (Filter aktiv). …». Nicht wiederhergestellt: der Heatmap-Rundknopf und die Sportwahl per langem Druck (K4 baut es neu).
- Tests: `tests/test_v9410.cjs` (9); `test_v9130/9200` auf die neuen Kennungen und den Schlüssel `heat` angepasst; `tools/durchklick_karte.py` (Wind über das Ebenen-Blatt, Startbild, drei Rundknöpfe als Spalte, 322 Schritte) und `tools/durchklick_planer.py` (Beschriftung «Gerade Linie» / «… folgen»). Cache `notebook-v9410-karte-start-2026-12-03`. `demo.html` neu erzeugt.
- **Nur am iPhone prüfbar:** echte Karte (Standort-Knopf unter der Spalte, Kompass erscheint erst beim Drehen), Ringe um den Standort bei geschlossenem Wind-Blatt (bewusst unverändert: Ringe nur bei offenem Blatt), Regler der Heatmap auf der echten Heatmap.

## V9.40.0 · 03.12.2026 · Harte Tage nicht hintereinander: Tausch (tausch-1.0)
Silas am 3.12.2026: Rad-VO2max und Lauf-VO2max lagen an zwei Tagen hintereinander («macht es Sinn?»), danach «plane dies so, dass es Sinn macht». Ursache: ein Kurstag (nur Schwimmen), ein Tag nur für Laufen und die langen Einheiten am Wochenende liessen für beide Schlüsseleinheiten nur Mi und Do übrig; der Planer verschob bisher immer nur eine Einheit, ein Tausch war nicht möglich. Die Seite hatte es gemeldet («kein anderer Tag passte»).
- **Tausch (`V66.verteilen`):** findet das Verschieben einer einzelnen harten Einheit keinen Tag, tauschen zwei Einheiten derselben Sportart an Land ihre Tage – Schlüsseleinheit gegen eine lockere, auch zwei Tausche zugleich (Rad und Laufen). Jeder neue Tag gilt wie beim Verschieben (erlaubte Sportart, Zeit, Tagesregel höchstens 2 Einheiten, nie zwei harte am Tag, Kraft 48 h, Aktivität draussen, Tests, keine harte neben einer langen Einheit am selben Tag). Genommen wird der Tausch mit den wenigsten harten Tagen nebeneinander, dann mit dem besten Wochenwert, dann mit weniger Tauschen; wird es nicht besser, bleibt alles wie bisher und die Woche meldet es weiter.
- **Nur Vorschlags-Einheiten und nur Tage nach heute:** eigene Einheiten, Tests, lange Einheiten, feste und gesperrte Tage bleiben; heute und früher fasst der Tausch nie an (`opt.heute`, neu auch von `V66.wocheVerteilt`/`V64UI.kontextFuer` übergeben) – die laufende Woche wird nicht rückwirkend umgebaut. Mit den echten Daten geprüft: die laufende Woche und alle kommenden Wochen bleiben unverändert, nur wenn man «heute» auf den Dienstag stellt, schlägt die Seite den Tausch vor (Ergebnis nur im Chat).
- **Meldung:** jede Verschiebung trägt den Grund «getauscht – nicht zwei harte Tage hintereinander»; `protokoll.tausch` listet die Paare.
- Wissen (Kapitel «modelle») und `WS.REGELN` nachgeführt, Version `V66.VERSIONS.tausch` = `tausch-1.0`.
- Tests: `tests/test_v9400.cjs` (9, erfundene Daten; scheitern am alten Planer), `tests/test_v9190.cjs` (Cache-Namen bis v94xx). Cache `notebook-v9400-tausch-2026-12-03`.

## V9.39.0 · 03.12.2026 · Vorlagen aus Enduco (enduco-vorlagen-1.0)
Silas am 3.12.2026: Lauf-ABC, Schwimmübungen, Zonen und Dauer der gespeicherten Enduco-Workouts sollen als Vorlagen in Mein Plan dienen.
- **Plan → Training planen → «Vorlagen aus Enduco»:** gleiche Workouts nur einmal («2× gespeichert»), Suche in Titel, Text und Aufbau (auch nach Übungen), Detail mit lesbarem Aufbau: Dauer und Ziel je Schritt (W, min/km, bpm, Kadenz) mit Zone nur dort, wo der ganze Bereich in einer Zone des Profils liegt, beim Schwimmen Strecke, Übung, Stil, Hilfsmittel und Pausen; «Einplanen» wie bisher. Der Enduco-Volltext wird nicht gezeigt.
- **Auch nach dem Aufräumen einplanbar:** der Auftrag trägt die Kopie aus den gespeicherten Schritten mit (`ersatz`). Ist das Enduco-Workout in Garmin weg, lädt das Nacht-Update die Kopie hoch (Rücklese wie bei eigenen Workouts, Kennung, eigener Text); sonst wird das Enduco-Workout wie bisher eingeplant. Die Kopie wird später mit ausgetragen und gelöscht, ein Enduco-Workout nie.
- Prüfung beim Senden: `bib_workout_pruefen` (feste Liste bekannter Felder und Werte). An den 131 gespeicherten Workouts mit Schritten (lokal, echte Daten) sind 122 umbaubar; 2 ohne Dauer, 7 Schwimm-Workouts ohne Bahnlänge (werden nachgeholt, `bibliothek.py offen` höchstens dreimal je Workout).
- Tests: `tests/test_v9390.cjs` (12), 8 in `tests/test_tools.py`, Durchklick `tools/durchklick_vorlagen.py` (Chrome, Demo). Cache `notebook-v9390-vorlagen-2026-12-03`.

## V9.38.1 · 03.12.2026 · Enduco nächtlich aufräumen freigegeben (nur Anleitung und geplante Aufgabe)
Silas am 3.12.2026: «aufräumen ja». Die geplante Aufgabe «Nacht-Update» hat den Schritt 9 «Enduco aufräumen»: nach dem Push höchstens 10 Löschungen je Nacht, nur was `tools/bibliothek.py aufraeumen` im Plan nennt (Enduco, gesichert, nie ausgeführt, nie eingeplant, Doppelte zuerst), Rücklese, danach `geloescht` und Commit. Kein Code geändert.

## V9.38.0 · 03.12.2026 · Namen alt → neu (garmin-senden-1.3, erkennung-eigen-1.0)
Silas am 3.12.2026: «namensanpassung ja» (Tabelle D6 aus Etappe B6).
- **Garmin-Namen nur noch der Inhalt:** ohne «IN · » und ohne Sportart. Lauf locker und Schwimmen locker → «Locker»; Langer Lauf und Lange Ausfahrt → «Lang» (mit Zusatz: «Lang, Schluss im Renntempo», «Lang mit Renntempo»); Koppellauf → «Koppel»; Traillauf → «Trail»; Rad- und Lauf-Stufentest → «Stufentest»; Schwimmkurs → «Kurs»; Krafttraining → «Kraft». Alle übrigen Titel bleiben (z. B. «VO2max 30/30», «FatMax Intervalle»), Zusätze wie « (Ampel)» auch.
- **Erkennung eigener Einträge** (nie Enduco): Kennung «[IN uid Fassung]» am Ende der Beschreibung, gespeicherte Workout-ID in `plan_garmin`, für ausgeführte Einheiten (nur der Name bekannt) Tag, Sportart und der neu gespeicherte `name`; «IN · » bleibt als Altlast erkannt. Bereits in Garmin liegende «IN · »-Workouts werden nicht umbenannt.
- **Prüfung beim Senden** (`garmin_senden.py`): verlangt die Kennung statt des Namensanfangs. Zwift (Intervals.icu) behält «IN · ».
- Texte der Seite angepasst («Wissen», Hinweis bei «An Garmin senden», Einheit-Seite).
- Tests: `tests/test_v9380.cjs` (5) und 1 in `tests/test_tools.py`; bestehende Tests auf die neuen Namen umgestellt. Cache `notebook-v9380-namen-2026-12-03`.
- **Nur am iPhone prüfbar:** nach dem nächsten Senden erscheint in Garmin Connect z. B. «Locker» statt «IN · Lauf locker»; die Seite zählt die Einheit weiter als eigene, nicht als Enduco.

## V9.37.0 · 03.12.2026 · Enduco aufräumen, erster echter Lauf (Etappe B6, enduco-aufraeumen-1.0)
Silas am 3.12.2026: «du kannst enduco aufräumen» – gelöscht wird, was auf der Seite schon gleich gesichert ist; der Inhalt (Text, Schritte mit Zonen, Dauer, Übungen) bleibt in `enduco_bib` als Vorlage.
- **Erster Lauf von Hand:** zehn Doppelkopien in Garmin Connect gelöscht (je das ältere Gegenstück bleibt), jede Löschung zurückgelesen; Bibliothek 375 → 365. Die Einträge in `enduco_bib` bleiben mit Text und Schritten, dazu der Vermerk `geloescht` (Datum).
- **`tools/bibliothek.py aufraeumen`** rechnet den Plan (nur lesen), **`geloescht`** vermerkt. Schutz: nur Enduco, nie «IN · », nur «übernommen» (Text und Schritte auf `main`), nie ein Workout mit Termin heute oder früher, nie eines mit Eintrag ab morgen (ausser einer Doppelkopie, deren älteres Gegenstück am selben Tag auch eingeplant ist), nie eine ID, die ausserhalb der Bibliothek in den Daten steht; höchstens 10 je Lauf, Doppelte zuerst. Die zwei Einträge für den 4.12. bleiben als aktueller Plan.
- **Ablauf «Enduco aufräumen»** beschrieben (`updates.md`, nach dem Push, höchstens 10 je Lauf), `garmin.md`-Regel angepasst. **Noch nicht in der geplanten Aufgabe «Nacht-Update»:** die Änderung wurde nicht übernommen; ein nächtliches Löschen wartet auf Silas' ausdrückliches Ja.
- **Tag-Update (geplante Aufgabe, von Silas am 3.12.2026 freigegeben):** Sekundenwerte (FIT) der heutigen Rad-, Rolle-, Zwift- und Lauf-Einheiten (tag-update-1.1) und ein zusätzlicher Lauf um 22:15; Zeiten jetzt 13:15, 15:15, 17:15, 19:15, 21:15 und 22:15 (eine Zeitangabe kann nicht :58 und :15 mischen). Die Meldung bei einem Fehler kommt nur beim letzten Lauf.
- Tests: 9 neue Prüfungen in `tests/test_tools.py` (erfundene Daten).
- **Noch offen:** «So plant enduco» / Vorlagen-Ansicht auf der Seite (Etappe 7 in `auftrag-v9.md`); Namenstabelle D6 wartet auf Silas' Ja.

## V9.36.0 · 03.12.2026 · Karte, technische Teile (Etappe B8: karte-cache-1.0)
Die Gestaltung der Karte (weniger Knöpfe, Komoot/Strava-Aufbau) wartet auf Silas (`auftrag-karte-komoot-strava.md`, Etappe K0); hier nur, was ohne Rückfrage geht.
- **Heatmap nicht bei jedem Öffnen neu rechnen:** Das Ergebnis (`tracks`) bleibt im Arbeitsspeicher (die letzten vier Filterstände) und wird im Gerät gespeichert, **mit dem Seitenschlüssel verschlüsselt** (IndexedDB «sf-heat», nie Klartext, nie im Repository). Beim Öffnen gilt: gleiche Aktivitäten wie zuletzt (Unterschrift aus ID, Punktzahl, Anfang und Ende jeder Spur) → gespeicherte Heatmap, sonst neu rechnen. Sehr grosse Heatmaps (über 1,5 Mio. Punkte) werden nicht gespeichert. Ändert sich die Rechnung, wird `KC.ALGO` erhöht.
- **Kartenausschnitt merken:** Mitte, Zoom, Drehung und Neigung bleiben im Gerät (`sf.ansicht`, höchstens 60 Tage); beim Öffnen wird der Ausschnitt hergestellt, das Kerngebiet nur noch eingepasst, wenn nichts gemerkt ist. Planer und Suche, die den Ausschnitt selbst setzen, überschreiben ihn wie bisher.
- **Grundkarte «Nacht»:** kein Deckkraft-Regler mehr in «Aktive Ebenen» (er hellte nur den schwarzen Grund auf); ein früher gespeicherter Wert wirkt nicht mehr. Überlagerungen und die übrigen Grundkarten behalten ihren Regler.
- Tests: `tests/test_v9360.cjs` (6), `tools/durchklick_karte_cache.py` (13 Schritte: erstes Öffnen rechnet, Neuladen holt die Heatmap aus dem Gerät, Ausschnitt hergestellt). Cache `notebook-v9360-karte-technik-…`, Demo neu erzeugt.
- **Nur am iPhone prüfbar:** wie schnell die Karte beim zweiten Öffnen steht, ob der gemerkte Ausschnitt stimmt, ob die Nacht-Karte ohne Regler passt.

## V9.35.0 · 03.12.2026 · Kleinigkeiten aus dem Prüfbericht (Etappe B7)
- **Jagd im Kalender:** Eine Garmin-Aktivität «Jagd» unter 5 min (versehentlich gestartet) steht nicht mehr im Kalender; auf der Karte und in den Daten bleibt sie (`V78.versteckt`).
- **Phasenliste:** Die laufende Phase ohne bekannten Beginn (Grundlage) heisst «noch 1 Woche» statt «1 Woche»: es ist der Rest, nicht die ganze Phase.
- **Laktat-Kurzcheck:** Gibt es um den Stichtag keine passende Grundlagenfahrt, wandert der Vorschlag an die nächste passende Fahrt (bis 10 Tage danach), nicht mehr auf einen Tag ohne Fahrt. Bleibt ein Vorschlag, den Silas annehmen oder lassen kann.
- **Hinweis «Eingaben nur auf diesem Gerät»:** Im Code nicht reproduzierbar: ein leeres Profil zählt 0 (Test). Der Hinweis erscheint nur mit echten lokalen Einträgen ohne «Direkt speichern». Falls er in einem frischen Profil wieder auftaucht: Bildschirmfoto an den Chat, dann sehe ich, welche Einträge es sind.
- **Rad indoor nach Watt klassieren:** Nicht in dieser Etappe. Die Verteilung rechnet aus dem Puls-Histogramm je Aktivität (`hh`); ein Watt-Histogramm gibt es in den Daten nicht, es müsste nachträglich für alle Aktivitäten aus den Sekundenreihen berechnet werden (`tools/kennzahlen.py`, Rückfüllung). Eigene Etappe, Nr. 223.
- **Bleibt wie vereinbart:** Alte Laktat-Vorschau nur auf Silas' Auftrag; Spitzenwoche 16 h und Thailand warten auf Silas.
- Tests: `tests/test_v9350.cjs` (6). Cache `notebook-v9350-kleinigkeiten-…`, Demo neu erzeugt.

## V9.34.0 · 03.12.2026 · Enduco aufräumen: Trockenlauf und Entscheid (Etappe B6) – nur Anleitung, nichts geändert
Silas (2.12.): Enduco-Einheiten dürfen in Garmin Connect gelöscht werden, sobald die Seite sie übernommen hat; doppelt exportierte ebenso; künftige Enduco-Termine sollen aus dem Garmin-Kalender; Namen nur mit Inhalt.
- **Trockenlauf** (Garmin nur gelesen, Liste mit Titeln und Terminen im Chat und im Projekt unter `claude/stand-bereinigung-b6.md`): Gelöscht oder geändert wurde nichts. «Übernommen» heisst: Volltext und Schritte in `enduco_bib`, Commit auf `main`. Austragen und löschen nur Einheiten mit Termin ab morgen, löschen nur solche ohne Termin heute oder früher; doppelt = gleicher Titel, gleiche Schritte, gleiche Dauer, die später hinzugekommene geht; höchstens 10 je Lauf; jede Löschung zurücklesen; nie «IN · »-Einträge, nie Anbieter ausser Enduco.
- **Wartet auf Silas' Ja:** (1) echter Lauf, (2) neue Aufgabentexte (damit entfällt die Regel «nie Enduco-Workouts löschen» in `garmin.md` und den Aufgaben), (3) Namenstabelle alt → neu (D6). Bis dahin gilt `garmin.md` unverändert.
- **Entscheid Claude (trainingstechnisch/Arbeitsweise):** Enduco wird nicht mehr täglich importiert; nur bei Neuem (neuer Titel, Lauf-ABC, Technik- oder Schwimmübungen, geänderter Aufbau) gibt Silas Bescheid. Vorher «So plant enduco» (Etappe 7 in `auftrag-v9.md`) fertig lesen. enduco bleibt bis April 2027 bezahlt und Rückfall. Die Seitennotiz «Enduco: seit 14 Tagen nichts Neues» ist noch nicht gebaut (Nr. 222).

## V9.33.0 · 03.12.2026 · Sekundenwerte im Tag-Update, Laktat aus freier Garmin-Notiz (tag-update-1.1, notiz-messblock-1.0)
Silas (2.12.): Die Zwift-Fahrt wurde von Zwift erst später an Garmin übertragen und fehlte im Tag-Update um 21 Uhr; die Sekundenwerte kamen erst nachts, ohne sie lässt sich kein Laktat eintragen; aus der Notiz der Fahrt entstand keine Laktat-Vorschau. Etappe B5 des Auftrags «Bereinigung». **Nur Werkzeuge und Anleitung, die Seite ist unverändert.**
- **Zwift-Verspätung (Befund):** kein Fehler der Seite – die Einheit lag zu den Läufen um 13 bis 21 Uhr noch nicht bei Garmin. Ein Lauf nach dem späten Sync hätte sie geholt (Vorschlag unten, 22:15).
- **Sekundenwerte im Tag-Update (tag-update-1.1):** Schritt 2b in `docs/anleitung/updates.md`: für Einheiten von heute (Rad, Rolle/Zwift, Lauf; höchstens 4 je Lauf) FIT wie im Nacht-Update (`fit_nacht.py`), danach `serien_crypt.mjs --nacht` und `serien_pruefen.mjs --nacht --git`; Commit `data.enc.json` und `serien/` nur bei «PRÜFUNG REIHEN: bestanden». Das Protokoll `fit_log` führt diese Läufe unter `tag` (höchstens 30), nie als «nacht» (sonst hätte `V75.datenBis` und die Abnahme A2 sie als Nächte gezählt). **Wirksam wird es erst, wenn der Text der geplanten Aufgabe «Tag-Update» angepasst ist (dort steht noch «Keine Sekundenreihen, keine FIT-Dateien») – das geschieht nur mit Silas' Ja im Chat.**
- **Laktat aus der Notiz (Ursache):** Der Parser kannte nur den Abschnitt «Laktat …:» mit Zeilen «Min m: x mmol/l | …». Die Notiz der Fahrt hatte pro Messung eine eigene Zeile («Laktat 1 nach ca. 47 min (…): x mmol/l») mit Fenstern darunter («– 10 min vor der Messung (min 36–46): Ø W, Ø Puls»). Neu liest `tools/notizen.py` (notiz-messblock-1.0) auch dieses Format; das kürzeste Fenster gilt, die anderen stehen als Hinweis. **Aus Rücksicht auf Silas' Wunsch, die Werte selbst einzutragen, ist es ausgeschaltet**, bis `config.notiz_messblock_ab` (Datum) gesetzt ist – nur mit seinem Ja. Bis dahin entsteht keine Vorschau, auch nicht aus alten Notizen.
- Tests: `tests/test_tools.py` (6 neu: freies Format aus/an, kürzestes Fenster, Hinweise, Freigabe über `config`, Protokoll `tag`/`nacht`). Keine Seitenänderung, kein neuer Cache.
- **Offen für Silas (Ja im Chat):** (1) Aufgabe «Tag-Update» ergänzen: Sekundenwerte von heute und ein zusätzlicher Lauf um 22:15 (dann 13, 15, 17, 19, 21 und 22:15 Uhr); (2) Laktat der Zwift-Fahrt vom 2.12. aus der Notiz als Vorschau anlegen (`config.notiz_messblock_ab` = 2.12.) oder selbst im Explorer eintragen. `docs/offen-nach-v55.md` Nr. 221.

## V9.32.0 · 02.12.2026 · Lauf-ABC erklärt, «Was mache ich?» bei jedem Lauf, Übungen einzeln auf der Uhr (lauf-uebungen-1.0, lauf-abc-uhr-1.0, lauf-was-mache-ich-1.0)
Silas (2.12.): Heute beim Lauf nicht gewusst, was zu tun ist; die Uhr hatte einige Infos; Wunsch: wie beim Schwimmen ein aufklappbarer Teil, in dem alles klar beschrieben ist. Etappe B4 des Auftrags «Bereinigung».
- **Übungsbibliothek (neu `js/lauf-uebungen.js`, `js/lauf-uebungen-ui.js`):** alle 10 Übungen aus dem Lauf-ABC (Wachschütteln, Unterer Rücken, Fussgelenksarbeit, Hühnerscheuchen, Hüftgelenksrotation, Wechselschritte, Seitgalopp, Hohe Knie, A-Skip, Glut Kicks) mit Zweck, Ablauf in vier Schritten, worauf achten, typischen Fehlern und Dosierung – in eigenen Worten aus eigenem Wissen (Enduco enthält keine Beschreibung). Namen, Sätze und Zeiten bleiben wie in `V64.LAUF_ABC` (lauf-abc-1.0); neu trägt jede Übung einen Schlüssel und einen Merksatz.
- **Einheit-Seite:** Das Lauf-ABC ist ein aufklappbarer Abschnitt («Lauf-ABC · Koordination, 0:07:30 · 6 Übungen», **standardmässig zu**, ein Tipp öffnet). Darin je Übung Dosierung, ein Satz und ein Info-Knopf, der das Blatt mit der ganzen Beschreibung öffnet (wie bei den Technikübungen im Schwimmen). Der Hinweis «wie im Enduco-Video» entfällt. Der Aufklappzustand bleibt beim Neuzeichnen.
- **«Was mache ich?»** ganz oben bei jeder Lauf-Einheit (auch lockere, dort ohne Lauf-ABC), 1–5 Zeilen mit Reihenfolge und Zielwert in der gewählten Metrik (Pace, Puls oder RPE): zum Beispiel «0:10:00 einlaufen · … / Lauf-ABC · Koordination · 0:07:30 · 6 Übungen / 4 × 0:04:00 hart (Pace) / 0:03:00 locker traben / 0:07:30 auslaufen». Mehr als fünf Abschnitte werden zusammengezogen. Entscheid Claude: Das Rad bekommt den Kasten nicht (Wunsch war Lauf).
- **Uhr (Befund):** Die Uhr zeigte das Lauf-ABC als **einen** 7:30-Schritt ohne Ziel, mit der Aufzählung der Übungen («… (je 2×)»), ohne Dosierung und ohne Merksatz – bei 100 Zeichen blieb auf der Uhr kaum etwas lesbar. **Neu:** ein Schritt je Übung («Hohe Knie 2×20 s · Knie hoch, aufrecht»; Kurzname, Dosierung, Merksatz, Name zuerst, höchstens 100 Zeichen), Typ Einlaufen, ohne Ziel, die Zeit gleichmässig verteilt (Rest beim letzten); zusammen weiter 7:30 bzw. 6:00. Die Notiz in Garmin Connect nennt das Lauf-ABC weiter in einer Zeile. Ein harter Lauf hat dadurch 4–5 Schritte mehr, weit unter dem Maximum von 50.
- **Wirkung auf Gesendetes:** Die Fassung (Prüfsumme) der harten Läufe mit Lauf-ABC ändert sich. Schon an Garmin gesendete künftige Läufe zeigen darum «geändert», bis du sie neu sendest. **Nichts wurde an Garmin geschrieben oder geändert** (nur gelesen: Workout und Aktivität vom 2.12.).
- Tests: neu `tests/test_v9320.cjs` (8: Bibliothek, Uhr-Text, Uhr-Schritte, «Was mache ich?» hart/locker/Rad/Begrenzung, Seite, Verdrahtung); angepasst `test_v64` (Schritte je Übung statt eines Schrittes). Neu `tools/durchklick_lauf.py` (iPhone-Format: Kasten, aufklappen, Info-Blatt, Zurück, lockerer Lauf).
- **Offen für Silas:** Beim nächsten harten Lauf prüfen: «Was mache ich?» oben, Lauf-ABC aufklappen, Info-Knopf, und auf der Uhr die Übungsschritte (gleiche Zeit je Übung, 75 s bzw. 72 s – die Dosierung 2 × 15–30 s plus Gehpause passt hinein). Stimmen Reihenfolge und Dosierung wie bei Enduco? `docs/offen-nach-v55.md` Nr. 220. **Nicht geprüft:** echtes iPhone und Uhr.

## V9.31.0 · 02.12.2026 · Kraft wirkt als Last, 48 h «Beine belastet», «abgelöst» (kraft-last-1.0, pmc-2.2, ringe-1.2)
Silas (2.12.): «Kraft soll auch als Last wirken, vor allem merke ich danach jeweils meine Muskeln ein paar Tage». Etappe B3 des Auftrags «Bereinigung». **Ersetzt den Entscheid vom 17.11.** (Kraft nicht in Fitness und Form).
- **Last (Entscheid Claude):** Krafttraining zählt in Fitness, Ermüdung, Form, Bereitschaft (Ampel-Last), Ringe und Wochenlast (TL). Last = Dauer (h) × **10** × RPE. Bei RPE 5 und 1:00 h sind das 50 – etwa eine lockere Radstunde (IF 0,7 ergibt TL 49). RPE: Eintrag «Nach dem Training» von der Seite, sonst Garmins `workout_rpe` (Uhr), sonst Standard 5. `FK.kraftAnwenden` setzt `tss = tl2 = tss0` (kein Doppelzählen, der gelieferte Wert bleibt in `tssGarmin`). Geplante Kraft (Mein Plan) rechnet mit RPE 5 in die Prognose von Fitness und Form.
- **Wochenstunden bleiben ohne Kraft** (B2): Kraft hat ihre eigene Zeile. `FK.zaehlt` heisst jetzt «zählt als Last» (Kraft ja), neu `FK.zaehltSport` «Sporteinheit für Auswertungen je Sportart» (Kraft nein: Anstieg, Verpflegung, Plan gegen Ist, heute fest, harte Einheiten und Lange in «Reaktionen»).
- **48 h «Beine belastet» (Entscheid Claude):** Nach Kraft keine harte Rad- oder Laufeinheit am Folgetag **und am übernächsten Tag**; liegt die Kraft vor 12:00, zählt nur der Folgetag. Oberkörper allein (Name mit Oberkörper, Arme, Brust, Schulter, Rücken, Upper, ohne Bein/Ganzkörper) nur 24 h; sonst Standard Beine belastet. Der Planer (`Anpassen`/`Neu`, Verteilen, Verdichten), die Wahl des Krafttags (`V76.bewerten`/`passt`) und der Coach (V83, Tausch) beachten es; wo nichts Platz hat, wird die Einheit locker (gemeldet). Heute zeigt, solange das Fenster läuft: «Beine nach Kraft belastet bis Mi 19:00 – keine harte Rad- oder Laufeinheit.» Grenze: der Samstag davor ist für den Montag der Folgewoche nicht bekannt (nur der Sonntag).
- **«Abgelöst»:** Ist in der Woche schon eine Krafteinheit gemacht, entfällt die geplante («Krafttraining abgelöst durch Kraft vom 30.11.»); ein fester Termin am selben Tag wie die gemachte Einheit bleibt (erfüllt). Gilt auch für den automatischen Tag.
- **Rückwirkung (nur Richtung, keine echten Werte):** Die Formkurve rechnet für die ganze Vergangenheit neu. Fitness und Ermüdung liegen mit Kraft höher, die **Form liegt etwas tiefer**; in einzelnen Wochen der letzten 8 Wochen fällt der Unterschied deutlich aus. Die ungefähre Grösse steht nicht hier (Datenschutz), sie ging im Chat an Silas.
- Texte nachgezogen: Planeinstellungen, Einheit, Wissen («kraft»), Fitness-Beschreibung. Nicht geändert: Wochenstunden (ohne Kraft), `wissen-1.41`.
- Tests: neu `tests/test_v9310.cjs` (8: Last, RPE-Quellen, Anwenden, Fitness/Form, 48-h-Fenster, Planer, Tagwahl, «abgelöst», Verdrahtung); angepasst `test_formkurve` (pmc-2.2, ringe-1.2), `test_v59` (Last des Vortags), `test_v80` (zaehlt/zaehltSport, TL mit Kraft).
- **Offen für Silas:** Wie heissen deine Krafteinheiten bei Garmin? Ohne «Oberkörper» im Namen gilt immer 48 h Beine. RPE nach dem Training eintragen (oder auf der Uhr angeben), sonst gilt 5. **Nicht geprüft:** echtes iPhone; Prüfliste `docs/offen-nach-v55.md` Nr. 219.

## V9.30.0 · 02.12.2026 · Eine Stundenzählweise, Planvergleich mit Mein Plan, Testkalender gegen Tageseinstellungen (stunden-eine-zaehlweise-1.0, planvergleich-2.0, testabgleich-1.0)
Silas (2.12.): «548 % was heisst das?»; Heute, Plan und Analyse zeigten verschiedene Wochenstunden; der Rad-Stufentest stand im Testkalender am Samstag («nur Laufen» eingestellt), im Wochenplan am Mittwoch. Etappe B2 des Auftrags «Bereinigung» (`claude/auftrag-bereinigung-02-12.md`).
- **Eine Zählweise:** Wochenstunden = Schwimmen + Rad + Laufen, Bewegungszeit (sonst Timer-Dauer). Kraft und andere Sportarten stehen in eigenen Zeilen. Heute (`V6.woche` mit `zaehlt`/`sek`), Plan (`V6.SP3`, `V6.stundenSek`) und Analyse (`V7.woche` → `soll.stunden`, `ist.stunden`) rechnen über dieselben Funktionen. Das feste «0 min» in der Wochenleiste ist durch `dauerText(0)` ersetzt.
- **Erklärung «+548 %»:** Das war ein Aufbaufehler, keine Aussage über das Training. «Enduco geplant» war nur ein einziger Eintrag der Woche, verglichen mit allem Gemachten der Woche in allen Sportarten; (Ist − Soll) ÷ Soll ergab dann ein Vielfaches. Die Zahlen der echten Woche stehen bewusst nicht hier (Datenschutz).
- **Planvergleich (planvergleich-2.0):** Soll = Mein Plan, sobald für die Woche ein eigener Plan gilt; Enduco steht nur als Referenzzeile («zählt nicht ins Soll»). Prozent nur, wenn die Woche abgeschlossen ist und Soll und Ist aus gleichem Umfang stammen (gleiche Abdeckung wie `V64.vergleich`: mindestens 60 % der absolvierten Schwimm-, Rad- und Laufeinheiten haben einen Soll-Eintrag derselben Sportart am selben Tag); sonst «n. v.» mit Begründung. Solche Wochen fliessen nicht in den Verlauf.
- **Untertitel:** «Enduco bleibt massgebend» (Wochenstunden-Seite, `index.html`, `js/v6-plan.js`) → «Mein Plan führt, Enduco steht als Referenz daneben».
- **Testkalender gegen Wochenplan (testabgleich-1.0, `V62.abgleich`):** Die Tageseinstellungen sind die harte Grenze. Fällt ein eingetragener Test auf einen Tag, an dem seine Sportart nicht eingestellt ist, kein Training oder zu wenig Zeit gilt, zeigt der Testkalender den Widerspruch, den Termin im Wochenplan und einen Ersatzvorschlag. Verpasste Tests (bis 28 Tage zurück) bekommen einen Ersatztermin-Vorschlag. **Nichts wird still verschoben oder ohne Silas' Ja eingeplant**; die Einträge in `D.tests` bleiben unverändert.
- Tests: neu `tests/test_v9300.cjs` (7, erfundene Daten); `test_v7` angepasst (Wochenstunden, Mein Plan, Abdeckung, «n. v.»). Alle Testdateien, Durchklicks und Leck-Prüfung grün.
- **Nicht geprüft:** echtes iPhone; Prüfliste `docs/offen-nach-v55.md` Nr. 218.

## V9.29.0 · 02.12.2026 · Zeiten überall als h:mm:ss (zeitformat-1.0)
Silas (2.12. 22:46): «zeit einheiten überall gleich bitte, wenn möglich am besten h:min:sek». Etappe B1 des Auftrags «Bereinigung» (`claude/auftrag-bereinigung-02-12.md`).
- **Neu:** `js/zeit.js` (`ZEIT.hms` Sekunden, `ZEIT.min` Minuten, `ZEIT.std` Stunden, `ZEIT.diff` mit Vorzeichen): `1:32:00`, `0:56:30`, `0:00:30`. Fehlt der Wert: «–». Lädt direkt nach `kompat.js`, liegt im Service Worker (Cache `notebook-v9290-zeitformat-2026-12-02`).
- **Vorher** gab es sieben Schreibweisen für dieselbe Sache («1:32 h», «56 min», «1 h 15», «5:30 min», «0,9 h», «1:15», «45 s»). **Jetzt** laufen alle Formatierer über `ZEIT`: `V6.dauerText` (Heute, Einheit, Woche, Kalender), `FK.fmtH`, `V76/V77/V91/V92.dauer…`, `PS.zeit` (Leiste der Karte), die lokalen `hm`/`std`/`dur`/`hmm` in Plan, Tagesblatt, Training, Routen, Explorer, Laktat, Entwicklung, dazu alle Stellen, die « h» oder « min» an einen Zeitwert hängten (viele Dutzend), die Wochenstunden der Planeinstellungen und der Plantabelle, Schlaf, Routenvergleich («+0:05:00»), Pausen, Wechselzeit, Pausen bei Laktat, Hinweise des Planers («0:20:00 nicht verteilt») und «Ampel»-Texte.
- **Kein Wert ändert sich.** Dieselben Sekunden, nur die Schreibweise. Plan-Dauern ab 10 min bleiben wie bisher auf ganze Minuten gerundet (`V6.dauerText`), gemessene Zeiten (Explorer, Pausen, Fenster) stehen auf die Sekunde.
- **Bleibt wie es ist (Entscheid Claude):** Pace (m:ss/km), Leistung, Puls; Achsenbeschriftung ganzer Stunden und Dauer-Achse der Leistungskurve; feste Schwellen und Erklärtexte («ab 90 min», «≥ 3 h», «Zwift 5 min +20 W»); die Schritte in «Ablauf» eines Workouts («10 min einrollen, 3 × 5 min …», gleich wie auf der Uhr); die Formel sRPE = RPE × Minuten; Texte, die Garmin oder die Uhr zeigen; Notizen von Silas. Will Silas die Ablauf-Schritte auch als h:mm:ss, ist das eine Stelle (Anzeige in `js/v73-ui.js`), nicht gebaut.
- Tests: neu `tests/test_v9290.cjs` (7: Funktion, gleiche Sekunden alt gegen neu, Formatierer, Verdrahtung, Quell-Wächter «keine Einheit mehr an Zeit-Aufrufen»); 17 bestehende Testdateien nur in der Schreibweise der erwarteten Texte angepasst (Gegenprobe: erwarteter und tatsächlicher Text sind nach Umrechnung in Sekunden gleich); Simulator lädt `js/zeit.js`; alle Durchklicks grün.
- **Nicht geprüft:** echtes iPhone (Zeilenbreite der längeren Zeiten, z. B. «Tag: 13:06:00» in schmalen Kacheln); Prüfliste `docs/offen-nach-v55.md` Nr. 217.
## V9.28.1 · 02.12.2026 · Planer-Blatt so hoch wie sein Inhalt, alle Tippflächen der Karte mindestens 44 px (blatt-hoehe-1.0)
Silas (1.12.): «die karte hinten ist meiner meinung nach überhaupt noch nicht fertig dort funktionieren viel zu viele sachen noch nicht einfach genug. die app muss anwender freundlich werden»; (2.12.): «karte ist nicht praktikabel zu viele knöpfe zu»; (2.12. 19:11): «weiter». Erste Etappe der Karten-Verbesserung (Prüfbericht `claude/pruefbericht-gesamt-01-12.md`, K1 und K5).
- **Ursache K1:** Das kleine Planer-Blatt war fest 200 px hoch. Griff (26 px) und Fuss (90 px, mit Home-Balken 124 px) liessen von 140 px Inhalt nur 83 px (mit Home-Balken 49 px) sichtbar: Die Hinweiszeile und «Magnet» wurden unten abgeschnitten. Die Tests prüften nur, dass die Elemente da sind, nicht, dass man sie sieht.
- **Neu (Blatt):** Das kleine Blatt ist so hoch wie sein Inhalt: Griff + Sportleiste + Hinweiszeile samt «Magnet» (und, wenn gerade da, die Frage zu den Diensten und die Statusmeldung) + Fuss samt Home-Balken. Die Seite misst das im Browser (`messeMin`, `ResizeObserver`); gerechnet wird rein in `PS.blattHoehen` (nie höher als halb, nie niedriger als 120 px). Klappt «Laufen ▾» auf, wächst das Blatt mit. Der Home-Balken steht in einer Variablen (`--sab`), damit der Durchklick ihn mit 34 px nachstellen kann.
- **Neu (Ziehen):** Beim Loslassen rastet das Blatt auf die nächstgelegene der drei Höhen ein (vorher feste Anteile 30 % und 72 %, die zur neuen Höhe nicht mehr passen) und sinkt beim Ziehen nie unter den Inhalt.
- **Neu (Tippflächen, K5):** Alle Bedienelemente der Karte sind mindestens 44 × 44 px. Vorher zu klein: Griff (26 px hoch), Sportknöpfe (42), «Planer schliessen» (41 breit), Vorlagen (40), Schweiz/Ausland (31), «Meine Spuren ausschalten» (38 × 32), Reiter Spuren/Punkte/Routen (39), Heatmap/Nach Sport/3D (31; 3D 37 breit), im Wind-Blatt «Mein Standort»/«Kartenmitte» (31) und × (32). Ebenen-, Meine-Daten- und Wind-Blatt werden dadurch ein wenig höher.
- **Nicht geändert:** Daten, Routenrechnung, Einwilligungen, Kartenebenen, Anzahl und Anordnung der Knöpfe. Die Vereinfachung der Karte (weniger Knöpfe) folgt als V9.29.0 «Karte einfach», zuerst als Skizze zur Freigabe.
- Tests: neu `tests/test_v9281.cjs` (11: Rechnung, Einrasten, Verdrahtung); `tools/durchklick_karte.py` mit neuem Abschnitt «V9.28.1» (+48 Schritte, 304 insgesamt; Handy dunkel und hell; Startbild, Ebenen, Meine Daten, Wind, Planer: alle Tippflächen ≥ 44 px; kleines Blatt: Sportleiste, Hinweiszeile, Magnet und Fuss ganz sichtbar bei nachgestelltem Home-Balken von 34 px; «Laufen ▾»; Griff ziehen und tippen). **Gegenprobe am alten Stand:** dort schlagen die neuen Schritte an (Magnet und Hinweiszeile unten abgeschnitten, Blatt 200 px, 22 Bedienelemente unter 44 px). Umgeschriebene Tests (nichts gelöscht): `tests/test_v9150.cjs` (feste 200 px → Höhe aus `--rp-min`), `tests/test_v9280.cjs` (Cache-Name nur noch als Muster `notebook-v9<Zahl>-`); `sw.js`-Cache erneuert, `demo.html` neu erzeugt.
- **Nicht geprüft:** echtes iPhone (Home-Balken ist hier nachgestellt; Tastatur, Safari gegen Home-Bildschirm-App) und echte Karte; Prüfliste `docs/offen-nach-v55.md` Nr. 216.
## V9.28.0 · 01.12.2026 · Jagd-Windansicht: Ringe um deinen Standort, Wetter-Blatt mit Windrichtung, Geruchsfahne (jagd-wind-1.0)
Silas (01.12., mit vier Hunterra-Bildschirmfotos): «Eine Ansicht wie bei Hunterra: beim Orten Kreise mit Distanzringen und die Wetterdaten, damit ich sehe, in welche Richtung der Wind geht. Wenn ich die Richtung sehe, genügt das; welcher Posten Sinn macht, entscheide ich selbst.»
- **Neuer Knopf «Wind»** neben Ebenen, Planen und Meine Daten (vier runde Knöpfe). Er öffnet unten das Blatt «Wind & Wetter» und zeichnet vier **Distanzringe** (weiss, mit Rand) um «Mein Standort» (GPS, folgt dir live) oder um die «Kartenmitte» (so lässt sich ein Posten ansehen: Karte verschieben). Die Abstände passen sich dem Zoom an (runde Werte wie 50 m, 100 m, 500 m, 1 km …, etwa 70 Bildpunkte auseinander); die Beschriftung sitzt als helle Marke auf dem Ring.
- **Stundenkarten wie bei Hunterra:** 24 Stunden, je Karte Windpfeil (zeigt, **wohin** der Wind weht), Wind in m/s mit einer Dezimale, Temperatur, Uhrzeit; die gewählte Stunde ist orange. Darüber ein Satz: «Wind aus WNW (292°), 2.0 m/s. Dein Geruch zieht nach OSO.» (bei Regen ab 30 % mit Zusatz).
- **Geruchsfahne** (rot, Keil ±25°) vom Mittelpunkt in Windrichtung, bis zum dritten Ring; die gewählte Stunde steuert sie. **Unter 1 m/s** ist die Richtung unsicher: Fahne blass und Hinweis. **Windstille oder fehlender Wert:** keine Fahne, kein erfundenes «0» (wetter-rt-1.2-Regel).
- **Keine Bewertung je Posten, kein «Wild kommt aus»:** Silas sieht die Richtung und entscheidet selbst (Vereinfachung gegenüber dem ersten Entwurf).
- **Datenschutz:** Open-Meteo erst nach einmaliger Zustimmung im Blatt (Text nennt Dienst und Rundung), nur bei offenem Blatt, Koordinaten auf zwei Dezimalstellen (ca. 1 km) gerundet, ohne Namen oder Schlüssel; «Zustimmung widerrufen» im Blatt. Eigene Zustimmung (`sf.jagdwind`), das Planer-Bündel bleibt unberührt. Der Standort selbst bleibt auf dem Gerät (nur die Rundung geht in die Anfrage).
- **Hinweis im Blatt:** Prognosewind für 10 m über Boden und ein grobes Raster; im Wald, im Tal und nachts (Hangwinde) kann der Wind am Posten anders gehen; unter 1 m/s dreht er schnell. Die Fahne ist ein Anhaltspunkt.
- **Nicht geändert:** Daten, Punkte, Posten, Heatmap, Planer, Routenwetter (`js/route.js`, `js/routen-ui.js`), Einwilligungs-Bündel (`js/planer-schlank.js`).
- Neu: `js/jagd-wind.js` (rein: `JW.ringAbstaende`, `ring`, `fahne`, `karte`, `url`, `lesen`, `satz`, `neuLaden` …), Verdrahtung in `index.html` (Knopf, Blatt, Quellen `wind-ringe`/`wind-fahne`), `sw.js` (Datei und CACHE `notebook-v9280-jagd-wind-2026-12-01`), `demo.html` neu.
- Tests: neu `tests/test_v9280.cjs` (16: Richtungen, Gegenrichtung, Geometrie auf den Meter, Fahne ±25°, Ringe nach Zoom, Anfrage gerundet, Antwort lesen mit Flaute/Windstille/fehlenden Werten, Texte, Neu-laden-Regel, Datenschutz, Verdrahtung, keine Anfrage ohne Zustimmung); `tools/durchklick_karte.py` +78 Schritte (erfundener Standort 47.0/9.0, Zustimmung, eine Anfrage, 24 Karten, Fahne nach OSO, Flaute, Windstille, fehlender Wert, Zoom, Kartenmitte, Widerruf); `tools/durchklick_vorschlaege.py` an die Attrappe angepasst. Alle Node-Tests (827, 1 bekanntes «todo») und alle Durchklicks grün.
- **Umgeschriebener Test (nichts gelöscht):** `tests/test_v9272.cjs` «Cache-Name erneuert» prüft jetzt `notebook-v<Zahl>-…` statt fest `v9272` (jede neue Version erneuert den Namen, wie in `tests/test_v9264.cjs`).
- **Nicht geprüft:** echte Karte, echtes GPS und echte Open-Meteo-Antwort am iPhone (hier gesperrt); Prüfliste `docs/offen-nach-v55.md` Nr. 215.
## V9.27.2 · 01.12.2026 · Laktat: eine neue Messung ersetzt nie eine andere (laktat-eindeutig-1.0)
Silas (1.12., Bildschirmfoto): «Jetzt habe ich eine weitere angegeben, aber den ersten Eintrag kann ich nicht sehen. Wo kann ich ihn anpassen?»
- **Ursache:** Die ID einer Messung war nur «lp-<Einheit>-<Sekunde>». Eine zweite Messung zur selben Zeit hatte dieselbe ID und **überschrieb die erste**, auf der Seite, im Eingang und beim Einspielen («gleiche ID ersetzt»). Dazu erbte sie die Bestätigung der ersten (die Bestätigung hängt an der ID): Die Karte zeigte «bestätigt», obwohl für den neuen Wert nichts bestätigt war.
- **Neu:** Eine neue Messung bekommt eine eigene ID, wenn die ID schon vorkommt (`…-2`, `…-3`); jede erscheint als eigene Karte, jede wird einzeln bestätigt. Nur «Zeit oder Wert ändern» behält die ID. Der Dialog weist auf eine Messung zur selben Zeit (± 1 min) hin («Sie bleibt, die neue kommt dazu»).
- Bestätigte Karten sagen jetzt, wo man sie ändert: «Bestätigt: nur noch über den Chat änderbar.» (Die Bestätigung geht schon als eigene Datei in den Eingang und gehört dann zum nächsten Update.)
- **Nicht geändert:** Daten und `eingang/`. Schon überschriebene Werte gehen so nicht von selbst zurück; sie müssen neu eingetragen werden.
- Tests: neu `tests/test_v9272.cjs` (5); `tools/durchklick_laktat.py` +8 Schritte (gleiche Zeit gibt `-2` und `-3`, die erste bleibt unverändert); `tests/test_v9262.cjs` und `tests/test_v9271.cjs` an die neue ID-Zeile angepasst; `sw.js`-Cache erneuert.

## V9.27.1 · 01.12.2026 · Laktat: mehrere Messungen je Einheit gut erreichbar (laktat-mehrere-1.0)
Silas (1.12., Bildschirmfoto einer Lauf-Einheit): «Ich kann nur einen Laktat-Check pro Einheit eingeben, ich messe je nach Einheit mehrere Male.»
- **Befund:** Mehrere Messungen je Einheit gingen schon (jede Messung hat eine eigene ID aus Einheit und Zeit; im Prüflauf vier je Rad- und Laufeinheit, auch nach dem Bestätigen der ersten). Aber «Laktat hier» steht oben bei den Grafiken, das Formular öffnete sich unten unter der Intervallliste, **bis zu 1500 px unter dem Bildschirmrand** (iPhone, 844 px hoch). Es sah aus, als geschehe nichts. Bei Einheiten mit vielen Runden fiel das am stärksten auf.
- **Neu:** Unter den Karten steht «Weitere Messung eintragen» (44 px, öffnet denselben Dialog). Nach dem Öffnen des Dialogs holt die Seite das Formular ins Bild, nach dem Speichern die Liste.
- **Nicht geändert:** Daten, `eingang/`, Bestätigen, IDs; jede Messung wird einzeln bestätigt.
- Tests: neu `tests/test_v9271.cjs` (4); `tools/durchklick_laktat.py` +9 Schritte (iPhone und Desktop: Formular im Bild, dritte und vierte Messung, vier verschiedene IDs); `sw.js`-Cache erneuert.

## V9.27.0 · 29.11.2026 · «Anpassen» richtet die Woche nach deinen Zeiten und Sportarten, jeder Druck zeigt einen anderen Plan, «Neu» setzt alles zurück (anpassen-grenzen-1.0)
Silas (29.11., Bildschirmaufnahme, Woche 7.–13. Dez.): Am Samstag stand «nur Laufen, 2:00 h», trotzdem blieb der Rad-Stufentest dort, und «Anpassen» meldete «Es musste nichts verschoben werden». Dazu: «Wenn ich auf Anpassen drücke, ändert sich eigentlich nie etwas.» Auftrag: Project «Ironman Notebook», `claude/auftrag-anpassen-verfuegbarkeit.md`.
- **Ursache:** Tests (Rad-/Lauf-Stufentest, CSS-Test) galten als ortsfest: der Planer verschob sie nie und prüfte sie nicht gegen die Sportarten des Tages. «Anpassen» änderte nur erkannte Verstösse und meldete sonst «nichts verschoben».
- **Tests sind beweglich** (`umplanen-1.2`, `grenzen-1.1`): Ein Test geht auf den besten Tag der Woche, an dem seine Sportart erlaubt ist und die Zeit reicht – nie neben einer harten Einheit an Land, am liebsten nach einem freien Tag, Rad- und Lauf-Test nie am selben Tag, nie gekürzt. Eigene (von dir gesetzte oder gesperrte) Tests bleiben. Passt in der Woche kein Tag, entfällt der Test **in dieser Woche mit Meldung** («… entfällt in dieser Woche: … – den Termin im Testkalender in eine passende Woche legen»); er steht nie auf einem unpassenden Tag und löst nicht die Frage «Die Woche geht nicht auf» aus.
- **«Anpassen» zeigt bei jedem Druck einen anderen zulässigen Wochenplan** (`V66.vorschlaege`, `weiterVorschlag`): bis zu sechs voneinander verschiedene Pläne, alle mit denselben Grenzen (deine Zeit je Tag = Maximum, nur die gewählten Sportarten, gesperrte und vergangene Tage, eigene Einheiten, Streichungen, Tagesregeln V9.11.0). Sie unterscheiden sich in der Verteilung der lockeren Einheiten und im Tag der Tests; Dauer und Intensität darf der Planer innerhalb deiner Sportart und Zeit frei wählen. Reihenfolge nach einer Güte (eigene Festlegung, keine Studie): Grenzen, Schlüsseleinheiten und Tests mit Erholung daneben, wenig Verschiebungen, nichts gestrichen. **Vorschlag 1 = beste Güte**; die Meldung sagt «Vorschlag n von m», nach dem letzten kommt wieder der erste. Steht die Woche schon auf dem gezeigten Vorschlag, kommt der nächste; nach jeder anderen Änderung zuerst Vorschlag 1. Gleicher Zustand = gleicher Vorschlag (kein Zähler; reine Funktion der Eingaben). ↶/↷ nimmt jeden Schritt zurück. Gibt es nur einen zulässigen Plan, sagt die Seite das, statt «nichts verschoben».
- **«Neu» setzt die Woche ganz zurück** (`V66UI.neuWoche`): Sperren (ab heute) und deine von Hand gesetzten Tageseinstellungen dieser Woche fallen weg, eigene und verschobene Einheiten, Streichungen auch; die Woche geht auf die Grundeinstellung (Standard je Wochentag) und zeigt den besten Plan (immer denselben). Vergangene Tage bleiben. **↶ stellt Woche, Sperren und Tageseinstellungen vollständig her.** Der Dialog sagt klar, was «Neu» zurücksetzt. Ersetzt im Kalender-Dialog «Neu berechnen» (behielt Sperren) und «Alles neu». In «Woche bearbeiten» und im Blatt nach einer Einstellung heisst «Stufe 2» jetzt «Neu» (diese Woche zurück), «Stufe 3» «Alle folgenden Wochen neu verteilen» (bisheriges Verhalten).
- **Bericht:** das Trainingsrelevanteste zuerst (Tests, dann Schlüssel- und lange Einheiten, dann der Rest); «Vorschlag n von m» in Titel und Meldung; «Es musste nichts verschoben werden» nur noch, wenn wirklich kein Plan nötig war.
- **Garmin:** Aufträge der Woche werden wie bisher nachgeführt (`planen` unverändert); für heute ändert sich die Uhr nie automatisch.
- **Abweichung vom Auftrag (ehrlich):** Passt ein Test in der ganzen Woche nirgends, wird er **nicht** von selbst in die nächste Woche gelegt (Testkalender und Folgewoche bleiben unberührt, der Plan ändert sich nie ohne dein Wissen); die Meldung nennt den Grund. Und: kein Zähler im Entwurf – der nächste Vorschlag ergibt sich aus dem Stand der Woche.
- **Umgeschriebene Tests (nichts stillschweigend gelöscht):** `tests/test_v92.cjs` «Versionen W1» (umplanen-1.2, grenzen-1.1, anpassen-grenzen-1.0), `tests/test_v93.cjs` «woche-look-1.1» (Dialog «Anpassen oder neu?», «Neu» = `neuWoche`), `tests/test_v64.cjs` (wissen-1.41). Wissenstext «modelle» und «Verfügbarkeit» ergänzt.
- Tests: neu `tests/test_v9270.cjs` (12: Abnahme 1–10 inkl. Rad-Test am «nur Laufen»-Samstag, Dienstag «nur Schwimmen 2:00 h» über 14 Drücke, Test ohne passenden Tag, Rad-/Lauf-Test getrennt, Vorschlag 1 = höchste Güte, ↶ und Pfadunabhängigkeit, gesperrte und vergangene Tage, «Neu» zweimal gleich und ↶ vollständig); alle übrigen 66 Testdateien und `tests/test_tools.py` grün; `tools/durchklick_planer.py` (218 Schritte) ohne Fehler; `demo.html` neu erzeugt; `sw.js`-Cache erneuert.

## V9.26.4 · 28.11.2026 · Jagdposten und Vorlagen auch im Ausland (jagd-ausland-1.0)
Silas (28.11., im Ausland): «Bei der Karten-Funktion kann ich die Jagdposten nur auswählen, wenn ich in der Schweiz bin. Es wäre gut, dort eine Karte anzuwählen und die Jagdposten einblenden zu können.»
- **Ursache 1 (Sprung):** Beim Einschalten der Jagdposten sprang die Karte zur Gruppe der Posten, wenn im Ausschnitt keiner lag – also in die Schweiz. **Jetzt:** liegt die Karte in der Schweiz, springt sie wie bisher; liegt sie im Ausland, bleibt sie stehen und der Hinweis sagt «Keine Jagdposten in diesem Kartenausschnitt. Der nächste liegt etwa N km entfernt.» mit «Hinspringen» (zur nächsten Gruppe, nicht zur grössten). Sind noch gar keine gespeichert, steht, wie man einen Punkt setzt oder eine GPX-Datei lädt.
- **Ursache 2 (Vorlagen):** «Jagd», «Wandern», «Rad» und «Skitour» setzten immer die Schweizer Landeskarte und Schweizer Ebenen (swisstopo, BAFU, GR) – im Ausland leer. **Jetzt:** schaut die Karte ins Ausland oder ist eine Auslandskarte gewählt, nimmt die Vorlage eine Auslandskarte (die schon gewählte; sonst Mapy Outdoor, ohne Schlüssel OpenTopoMap; «Skitour» Mapy Winter), «Wandern» Wanderwege (OSM), «Rad» Radrouten und MTB-Routen (OSM). Schweizer Ebenen gehen aus, «Jagd» lässt die Jagdposten an. Die Kachel leuchtet auch im Ausland.
- **Ursache 3 (versteckt):** «Jagdposten» lag unter «Weitere Ebenen → Wild & Jagd». **Jetzt:** eigene Zeile «Punkte» direkt unter der Grundkarte, in der Schweiz und im Ausland gleich. Die Gruppe darunter heisst «Wild & Jagd (Schweiz)».
- **Blatt «Ebenen»:** schaut die Karte beim Öffnen ins Ausland, zeigt es gleich die Auslandskarten.
- **Nicht geändert:** Daten, Punkte, Kategorien, Heatmap, Planer; in der Schweiz verhalten sich Vorlagen und Springen wie vorher. Die Region ergibt sich aus Grundkarte und Kartenmitte (grober Rahmen der Schweiz, keine Grenze).
- Tests: neu `tests/test_v9264.cjs` (17), `tools/durchklick_karte.py` +57 Schritte (Karte steht in Tschechien: Auslandskarten, Jagdposten ohne Sprung, Hinweis, «Hinspringen», eigener Posten im Bild, GPX-Import, Vorlagen Jagd/Wandern/Rad, mit Mapy-Schlüssel Jagd/Skitour; zurück in der Schweiz Sprung wie bisher); `demo.html` neu erzeugt; `sw.js`-Cache erneuert.

## V9.26.3 · 28.11.2026 · Löschen wirkt endgültig (loeschen-endgueltig-1.0)
Silas (28.11. mit Bildschirmaufnahme): Das Löschen einer «Grundlage» an einem künftigen Sonntag bewirkte nichts («Nichts zu verschieben», Wochenlast unverändert); nur über die Tageszeit liess sich der Tag leeren.
- **Ursache 1 (umbenannte Einheit):** Passt eine lange Einheit an keinem Tag zu drei Vierteln, wird sie «Grundlage» (`tagesregel-1.0`). Die Streichung merkte sich «Grundlage», der Vorschlag enthielt aber noch die lange Einheit: eine andere Grundlage der Woche fiel weg, die lange Ausfahrt kam zurück.
- **Fix:** Die umbenannte Einheit trägt `statt` = die Einheit des Vorschlags, für die sie steht (`verteilen`, `neuBauen`, `kuerzer`, Ausgabe von `umplanen`); die Streichung gilt dieser. Ältere gespeicherte Wochen: `ursprungVon` ermittelt die Herkunft per Probelauf auf einer Kopie.
- **Ursache 2 (zusätzliche Einheit):** Eine zusätzliche Einheit aus «Zeit als Ziel» kannte keine Streichung und kam beim nächsten Planerlauf zurück. Jetzt Streichung `{ vorlage, date, zusatz: true }`; `zeitZiel` setzt in dieser Sportart an diesem Tag nichts mehr ein. «Woche leeren» merkt sich beides ebenso.
- **Nicht geändert:** Garmin-Aufträge folgen wie bisher dem Plan; die Uhr für heute ändert sich nie von selbst. «Ausgleichen» und «Neu berechnen» holen Gestrichenes bewusst zurück (Silas-Entscheid 26.11.).
- **Hinweis:** «Auf der Uhr steht noch «Langer Lauf»» im Bericht betrifft die heutige Uhr-Einheit, nicht die gelöschte; das war richtig, aber missverständlich.
- Tests: neu `tests/test_v9263.cjs` (6: Herkunft, Löschen wirkt, bleibt, ↶/Neu berechnen/Ausgleichen, zusätzliche Einheit, Woche leeren), `tests/test_tools.py` (+1: `zusatz` in `gestrichen`); `sw.js`-Cache erneuert.

## V9.26.2 · 26.11.2026 · Laktat: Eintrag auf der Seite ändern (laktat-aendern-1.0)
Silas (26.11. morgens, mit Bildschirmfoto): Die Karte zeigt weiter den alten Eintrag mit der falschen Zeit (Minuten als Sekunden gelesen und so gespeichert) samt Warnung. Der neue Code kann einen schon gespeicherten Eintrag nicht umrechnen, und es gab keinen Weg, ihn zu ändern.
- **Neu:** Jede Karte eines Vorschau-Eintrags, der noch nicht bestätigt ist, hat «Zeit oder Wert ändern» (44 px). Der Dialog öffnet sich mit Wert, Zeit, Fenster und Notiz des Eintrags, die Warnung steht schon da. Beim Speichern **bleibt die ID**: der Eintrag wird ersetzt (auf der Seite, im Eingang und beim Einspielen gilt «gleiche ID ersetzt, spätere gewinnt»), es entsteht kein zweiter Eintrag, der Status bleibt «vorschau».
- Das gespeicherte Fenster (10/15/20 min) ist beim Ändern vorgewählt.
- **Nicht geändert:** Daten, `eingang/`, Bestätigungen. Bestätigte Einträge lassen sich so nicht mehr ändern.
- Tests: neu `tests/test_v9262.cjs` (4); `tools/durchklick_laktat.py` +12 Schritte (Ändern auf iPhone und Desktop: Vorbelegung, gleiche ID, kein dritter Eintrag, Warnung weg); `sw.js`-Cache erneuert.

## V9.26.1 · 26.11.2026 · Laktat im Explorer: Zeit eindeutig, Liste ohne Wischen, «Bestätigen» wieder sichtbar; Block A entfernt (laktat-eingabe-1.0, blatt-stapel-1.0)
Silas (26.11. nachts, mit Bildschirmfoto): Die Laktat-Vorschau einer Zwift-Einheit zeigte einen Abschnitt ganz am Anfang der Fahrt (gut eine Minute) statt «20 min vor der Messung», dazu die Spalte «mmol/l» nur mit der Endziffer, und «Bestätigen» reagierte am iPhone nicht. Dazu: die Knöpfe «Als Block A merken» und «Mit A vergleichen» sollen weg.
- **Ursache 1 (nicht `laktat-hf-1.0`):** Die Rechnung stimmt (Fenster, Messzeit, Timer-Pausen nach der Messung ändern nichts; mit den Sekundendaten nachgerechnet). Falsch war die **Eingabe**: das Feld hiess «Zeit (min:s)», und «1:15» (gemeint 1 h 15 min) wurde als 1 min 15 s gelesen. Das Fenster von 20 min wurde am Start abgeschnitten (nur das Einfahren), und die Anzeige zeigte «1:15» für beides, weil Zeiten unter 1 h ohne Stundenteil stehen.
- **Neu (`AN.zeitLesen`, `js/analyse.js`):** Das Feld heisst «Zeit seit Start (h:mm:ss)» und ist so vorbelegt. Drei Teile = h:mm:ss; eine Zahl = Minuten; zwei Teile = h:mm, wenn die Aufzeichnung mindestens 1 h dauert und die Zeit darin liegt, sonst min:s. Nicht lesbar («abc», «1:75») = Hinweis, **nichts wird gespeichert**. Unter dem Feld steht, wie gelesen wurde («Messung bei 1:10:00 seit Start», bei Timer-Pausen davor auch die Timer-Zeit), dazu der Abschnitt mit Ø Puls und Leistung und eine **Warnung**, wenn vor der Messung weniger aufgezeichnet ist als gewählt (Fenster am Start abgeschnitten) oder die Aufzeichnung früher endet.
- **Spalte «mmol/l» abgeschnitten:** Die erste Spalte der Tabelle blieb beim seitlichen Wischen stehen und verdeckte die zweite (`.tablewrap td:first-child { position: sticky }`). **Die Laktat-Liste ist jetzt eine Karte je Messung** (Wert, Zeit, Abschnitt, Ø Leistung bzw. Pace, Ø Puls, Zuordnung, Status), ohne Tabelle und ohne seitliches Wischen; «Bestätigen» steht in der Karte (44 px hoch). Zeiten in der Liste und im Bestätigen-Blatt immer h:mm:ss; die Warnung bei abgeschnittenem Fenster steht auch dort.
- **Ursache 2 («Bestätigen» reagiert nicht):** Das Blatt «Laktat bestätigen» (`#v59-ov`) öffnete sich, lag aber **hinter der Einheit-Seite** (`#ex`): beide `z-index: 70`, der Explorer wird später in den Body gehängt und deckt zu; gleichzeitig sperrte die Seite die Einheit-Seite (`inert`), also tat Antippen nichts. Die Tabellenzelle am rechten Rand (nur durch Wischen erreichbar) kam dazu. **Fix (`blatt-stapel-1.0`, `modalSetzen` in `js/v59.js`):** das zuletzt geöffnete Blatt bekommt den höchsten `z-index` (70 + Stapelplatz), beim Schliessen wird er zurückgesetzt. Gilt für alle Blätter, die über der Einheit-Seite oder einem anderen Blatt aufgehen.
- **Block A entfernt:** «Als Block A merken», «Mit A vergleichen», der Zustand `ST.A`, die Vergleichstabelle, `AN.vergleich` und `ST.selStats` (nur dafür gesetzt) sind weg. Geprüft vorher: nichts anderes im Code, in den Tests oder im Werkzeug nutzte sie (Suche über `js/`, `tests/`, `tools/`, Seite). «Ganze Einheit», «Als Intervall» und «Laktat hier» bleiben. Die ältere Beschreibung in `docs/changelog-alt.md` und `docs/AUDIT_V56.md` bleibt als Geschichte stehen.
- **Nicht geändert:** Daten; ein schon auf dem Gerät oder im Eingang liegender Eintrag mit falscher Zeit bleibt, wie er ist (er trägt jetzt die Warnung). Entfernen nur auf Silas' Auftrag mit einer Datenänderung.
- **Tests:** neu `tests/test_v9261.cjs` (12: Rechnung mit Timer-Pausen, `AN.zeitLesen`, Block A weg, Dialog, Liste, Blatt-Stapel, Bestätigen-Blatt, Cache-Name), `tools/durchklick_laktat.py` (Chrome, Demo, iPhone-Ansicht mit Touch und Desktop; spielt «Laktat hier» → «1:10» → Speichern → «Bestätigen» nach; gegen den alten Code scheitert er); `sw.js` Cache `notebook-v9261-laktat-eingabe-2026-11-26`.

## V9.26.0 · 26.11.2026 · Rad-Einheiten gehen nachts von selbst an Zwift (zwift-nacht-1.0)
Silas: Rad-Einheiten einmal auf Zwift und einmal auf Garmin, alles andere nur auf Garmin, jeden Abend um 23 Uhr, ohne dass die Seite offen sein muss.
- **Seite (`js/v66.js`, `js/v66-ui.js`):** jeder Garmin-Auftrag trägt für Rad-Einheiten den fertigen Eintrag für Intervals.icu mit (`zwift`: `eintrag`, `fassung`), solange Zugang, FTP und der Haken «automatisch senden» gesetzt sind; die Fassung gehört zum Fingerabdruck (Änderung erneuert den Auftrag).
- **Neu `tools/zwift_senden.py` (zwift-nacht-1.0):** `plan`/`lauf` für Aufträge von heute und morgen, ein Upsert-Aufruf an Intervals.icu (bei 400/422 nochmals ohne `indoor`), Vermerk in `plan_zwift`; Schlüssel nur aus `INTERVALS_API_KEY`.
- **`tools/garmin_senden.py`:** `pruefen` prüft den `zwift`-Eintrag (Felder, Tag, Name «IN · », `external_id`).
- Tests: `tests/test_v9260.cjs` (3), `tests/test_tools.py` (+8), `tools/durchklick_zwift.py` (69 Schritte; Vermerk «gesendet» vor dem Auto-Schritt zurückgesetzt).
- Offen: erster echter Lauf im Nacht-Update; Intervals.icu muss von der Umgebung erreichbar sein; in Intervals.icu die Übertragung geplanter Workouts an Garmin abstellen (sonst doppelt).

## V9.25.1 · 26.11.2026 · Rücklese erkennt Garmins Ablage von Watt-Zielen (garmin-senden 1.2, Rücklese)
Das erste echte automatische Senden am Vorabend (Nacht-Update 25.11., Einheit vom 26.11.) schlug fehl: «RÜCKLESEN: abweichend – Ziel pace.zone statt power.between». Garmin legt Watt-Bereiche unter Zieltyp 6 als «pace.zone» ab (Werte bleiben gleich); die Rücklese verglich die Schlüsselnamen und lehnte die korrekt gespeicherte Einheit ab.
- **Fix (`tools/garmin_senden.py`, `_ziel_key`):** `power.between` und `pace.zone` gelten als dieselbe Ziel-Art («bereich»); die Zielwerte werden weiter einzeln verglichen (andere Werte = Abweichung).
- Einheit vom 26.11. danach von Hand im Chat gesendet (Rücklese: Werte gleich), Auftrag «erledigt». Hinweis: in Garmin liegt für den 26.11. zusätzlich der Eintrag von Intervals.icu (Zwift-Weg).
- Test: `tests/test_tools.py` (+1: gleiche Werte als «pace.zone» = gleich, andere Werte erkannt).

## V9.25.0 · 25.11.2026 · Rad-Einheiten gehen von selbst an Zwift (zwift-auto-1.0)
Silas: «kannst du diese Einheiten auch jeweils auf Zwift schicken … um 23 via Intervals? Dann kann ich aussuchen, ob ich mit der Garmin Edge draussen oder indoor mache. Nur Rad.»
- **Grenze:** Intervals.icu ist aus Claudes Umgebung (Sitzung und geplante Updates) gesperrt – ein Senden um 23 Uhr durch das Nacht-Update geht deshalb nicht. Der Weg geht über den Browser.
- **Neu (`M.zwiftAuto`, `js/v66-ui.js`):** Beim Öffnen der Seite und nach jeder Änderung (Anlass wie «Alle Tage», `M.alleTage`) werden die Rad-Einheiten von **heute und morgen** (nur Rad, nicht aus der Bibliothek) an Intervals.icu gesendet, **wenn sie dort noch nicht oder in anderer Fassung stehen** (Upsert über feste `external_id`, nie doppelt; Merker nur auf dem Gerät). Voraussetzung: Zugang eingerichtet (Schlüssel, FTP). Abstellen: Export → Zwift → Einrichten → Haken «Heute und morgen automatisch senden» (Standard an). Fehler (kein Netz, 4xx) bleiben still; beim nächsten Öffnen neuer Versuch.
- Das Senden von Hand ist unverändert; `zwiftPost` gemeinsam genutzt.
- **Tests:** `tests/test_v9250.cjs` (3); `tools/durchklick_zwift.py` (65 Schritte: Öffnen am Vorabend sendet, zweites Öffnen nicht, Haken aus = nichts).

## V9.24.5 · 25.11.2026 · Notiz im gesendeten Garmin-Workout wie bei Enduco: Zweck und Ablauf mit Watt, Puls oder Pace (notiz-1.0)
Silas (mit zwei Bildschirmfotos aus Garmin Connect): «Unterschied auf Garmin zwischen Enduco und Notebook – vielleicht machst du die Notiz auch gleich in der exportierten Einheit, HF, Pace oder Watt.»
- **Notiz (`V66.garminWorkout`, Rad und Laufen):** zuerst der Zweck der Einheit (wie Enduco), dann «Ablauf:» mit einer Zeile je Schritt und dem Ziel in der gewählten Metrik (z. B. «45 min Z2 Grundlage: 200–240 W», Pace «5:03–4:50/km», Puls als Bereich); Wiederholungen als «5×» mit eingerückten Zeilen; bei Metrik Puls/RPE steht der Hinweis davor. Zu lang (über 430 Zeichen): ganze Zeilen fallen weg, am Ende «…». Der Kopfsatz «Ironman Notebook · Mein Plan · Datum» entfällt; die Kennung `[IN uid Fassung]` bleibt. Schwimmen unverändert.
- **Fassung unverändert** (Prüfsumme der Schritte, nicht der Notiz): schon gesendete Einheiten gelten nicht als «geändert»; die neue Notiz gilt für alles, was ab jetzt gesendet wird.
- **Hinweis zum Vergleich auf Garmin:** der Eintrag «IN · Grundlage (FatMax)» mit Quelle «Intervals.icu Training» stammt nicht vom Notebook-Export, sondern vom Zwift-Export (Intervals.icu gibt geplante Workouts selbst an Garmin weiter; dort in Prozent der FTP).
- **Tests:** neu `tests/test_v9245.cjs` (4).

## V9.24.4 · 25.11.2026 · «Heute senden»: Einheiten von heute von Hand an Garmin (heute-senden-1.0)
Silas: «kann man keine Schaltfläche einfügen, die man für heute auch senden kann?» – bisher ging heute nur im Chat; «Senden» (Nacht-Update) gilt ab morgen. Entscheid Silas: ja, das Tag-Update darf dafür nach Garmin schreiben.
- **Seite (Einheit-Seite → Export → Garmin):** für die Einheiten von heute (bis 22:30) der Knopf **«Heute senden»** (danach «Nochmals heute senden», «Nicht senden» / «Aus Garmin austragen»). Er legt den Auftrag «gs-<heute>» mit Modus **«heute»** an; die Seite sagt «Wird gesendet: mit dem nächsten Update (um 13, 15, 17, 19, 21 oder 23 Uhr)». Auf die Uhr kommt es beim nächsten Synchronisieren. Nach 22:30 wie bisher nur im Chat. Ab morgen unverändert «Senden». Die Automatik («Aus») ändert daran nichts.
- **Werkzeug (`tools/garmin_senden.py`):** `pruefen` nimmt «heute» nur mit dem Datum des Erstellens an; `plan` sendet «heute» am selben Tag (Nacht-Update 22:56), später «verpasst»; neu `plan data.json --heute` (nur diese Aufträge, fürs Tag-Update) und `heute_filtern work/eingang_a.json work/eingang_heute.json` (aus dem Eingang nur den Auftrag «heute» von heute, nie anderes).
- **Tag-Update** (`docs/anleitung/updates.md`, Schritt 1b und 3b; die geplante Aufgabe «Tag-Update» wurde entsprechend angepasst): übernimmt aus dem Eingang nur diesen Auftrag, sendet ihn (hochladen mit Rücklese, einplanen, austragen – nur eigene Einträge, nur heute, nie Enduco) und trägt das Ergebnis ein; `eingang/` bleibt unberührt, das Nacht-Update spielt dieselbe Eingabe später nochmals ein, ohne etwas doppelt zu senden. Bei einem Push-Konflikt wird nichts nochmals an Garmin geschickt, sondern nur `eintragen` wiederholt.
- **Tests:** neu `tests/test_v9244.cjs` (5), `tests/test_tools.py` (+12, Werkzeug: Prüfung, Plan Tag-/Nacht-Update, Austragen, Filter, Befehle, nochmaliges Einspielen), `tools/durchklick_heute.py` (Chrome, Demo, Uhr fest auf 14:00 und 23:00; 23 Schritte, 0 Fehler).
- **Nicht prüfbar von hier:** der erste echte Lauf des Tag-Updates mit einem Auftrag «heute» (Garmin-Aufrufe); die Aufrufe sind dieselben wie im Nacht-Update.

## V9.24.3 · 25.11.2026 · Export-Blatt einfacher: oben nur «Garmin | Zwift» zur Auswahl (zwift-export-2.1)
Silas (mit Bildschirmfoto): «kannst du das vereinfachen? dass dort nur steht Garmin oder Zwift zur Auswahl?»
- **Einheit-Seite → Export bei Rad-Einheiten:** oben nur die Wahl «Garmin | Zwift»; darunter steht nur der gewählte Teil. Voreinstellung: Garmin; Zwift, wenn Garmin nicht senden kann (heute, zu spät, kein Fenster, Grund) oder zuletzt Zwift gewählt war (nur im Gerät, `in-export-ziel`). Lauf/Schwimmen/Bibliothek bleiben «An Garmin senden» ohne Wahl.
- **Zwift-Teil aufgeräumt:** ohne Einrichtung nur ein kurzer Satz und das offene Einrichten (kein grauer, gesperrter Knopf, kein doppelter Hinweis); danach Einheit-Zeile, «An Zwift senden», «Text kopieren», Meldung; das Einrichten klappt zu. Felder einheitlich (Beschriftung oben, volle Breite, 16 px gegen das Zoomen am iPhone).
- **Dateien:** `js/v73-ui.js` (`exportBlatt`), `js/v66-ui.js` (`zwiftInnen`/`zwiftAbschnitt`/`zwiftBinden` mit Option `ohneKopf`), `css/v6.css` (`.v73-ziel`, `.mp-zwf`), `sw.js` (Zwischenspeicher).
- **Tests:** neu `tests/test_v9243.cjs` (4); `tests/test_v9241.cjs` nachgeführt; `tools/durchklick_zwift.py` (Chrome, Demo): 59 Schritte, 0 Fehler (Wahl, Voreinstellung, Merken, kein Knopf ohne Einrichtung).

## V9.24.2 · 25.11.2026 · Metrik, Uhrzeit und Bahnlänge einer Vorschlags-Einheit gehen nicht mehr verloren (einheit-felder-1.2)
Silas: «ich kann Pace, HF und RPE auswählen, die Einheit wird jedoch nicht mit der gewählten Variante angezeigt, es bleibt zum Beispiel bei Pace.»
- **Ursache:** Jede Änderung an einer Einheit rechnet die Woche neu (umplanen-1.0). Eine Vorschlags-Einheit mit nur einer Festlegung (Metrik, Uhrzeit, Bahnlänge) galt dabei nicht als «Eigenes»; die Woche fiel auf den automatischen Vorschlag zurück (`E.tage = {}`), der die Festlegung nicht kennt. Die Meldung «Metrik: Herzfrequenz.» kam trotzdem, Kachel und Schritte blieben bei PACE/PWR. Betroffen waren auch Uhrzeit und Bahnlänge, und damit der Export.
- **Korrektur (`js/v66.js`, `V66.umplanenRein`):** eine Festlegung (`uhrzeit`, `metrik`, `pool`) auf einer Vorschlags-Einheit zählt als Eigenes; die Woche bleibt gespeichert, die Einheit behält Kennung und Festlegung (wie `FELD_MIT` es vorsah), bleibt aber Vorschlag (kein Anker, wird weiter verteilt). Wird die Festlegung zurückgenommen (Standard gewählt) und ist sonst nichts Eigenes da, folgt die Woche wieder von selbst. «Neu berechnen» setzt wie bisher alles zurück.
- **Tests:** neu `tests/test_v9242.cjs` (4, Simulator, erfundener Athlet); vorher alle 4 rot. `tests/test_v75.cjs` führt die Version nach. Im Browser (Demo) Rad und Lauf durchgespielt: Kachel und Schritte wechseln auf Puls, RPE und zurück.

## V9.24.1 · 25.11.2026 · Zwift-Export auch auf der Einheit-Seite (zwift-export-2.0)
Silas: «zwift export ist noch nicht vorhanden auf der webseite» – der Knopf aus V9.23.1 stand nur im Tagesblatt; unter «Export» der Einheit-Seite (wie bei enduco «Starten / Export») gab es nur Garmin.
- **Einheit-Seite → Export:** Bei Rad-Einheiten (nicht Enduco-Bibliothek) heisst das Blatt «Export» mit zwei Abschnitten, «Garmin» (wie bisher, eigene Knöpfe) und «Zwift (Rolle)»: «An Zwift senden» (nur diese Einheit, auch für heute – Garmin geht für heute nur im Chat), «Text kopieren», «Einrichten». Läufe, Schwimmen und alle anderen Einheiten bleiben bei «An Garmin senden». Das Tagesblatt zeigt denselben Abschnitt.
- **Merkt sich den Stand (nur im Gerät, `in-zwift-gesendet`, höchstens 60 Einträge):** «✓ Gesendet Mi., 25.11., 12:50» bzw. «Seit dem Senden geändert – nochmals senden» (Tag, Dauer, Zonen oder FTP anders), Knopf «Nochmals an Zwift senden». Der Abschnitt zeichnet sich nach Speichern und Senden selbst neu, das Blatt bleibt offen.
- **Indoor-Markierung:** Der Eintrag für Intervals.icu trägt `indoor: true`. Laut Intervals.icu-Forum nimmt Zwift nur Rolleneinheiten an; der Feldname ist **nicht aus der Dokumentation belegt**. Lehnt Intervals.icu die Anfrage mit 400/422 ab, sendet die Seite ein zweites Mal ohne das Feld und schreibt in die Meldung, dass «Indoor» in Intervals.icu von Hand zu setzen ist.
- **Ohne Einrichtung:** Das Einrichten ist offen, die Zeile sagt «geht, sobald unten die FTP in Zwift eingetragen ist» statt «nicht möglich»; der Schlüssel wird nur gespeichert, wenn er nicht leer ist; Hinweis, dass Zwift nur die nächsten rund 7 Tage holt; Einmal-Anleitung (Konto, Settings → Zwift «Connect», Settings → Developer Settings → API-Schlüssel).
- **CORS:** Aus der Umgebung nicht prüfbar (Intervals.icu gesperrt). Im Intervals.icu-Forum läuft Browser-JavaScript mit `Authorization: Basic` gegen die API; fällt der Knopf trotzdem aus, meldet es die Seite, «Text kopieren» geht weiter.
- **Tests:** neu `tests/test_v9241.cjs` (6) und `tools/durchklick_zwift.py` (Chrome gegen die Demo, Intervals.icu abgefangen, 53 Schritte: einrichten, senden, Anfrage-Inhalt, «gesendet», zweites Senden = gleicher `external_id`, 400 ohne `indoor`, 401, ohne Netz, Lauf ohne Zwift-Abschnitt); alle 55 Test-Dateien, `test_tools.py` und die übrigen Durchklicks grün.

## V9.24.0 · 25.11.2026 · Einfahren/Ausfahren mit Bereich und VO2max mit Obergrenze auf der Einheit-Seite (rampen-1.0 auf der Seite)
Silas: «die funktionen mit einrollen funktionieren noch nicht … v02max dort steht obergrenze immer noch nicht drin … der mittelwert zwischen ober und unter grenze wird gefahren, zwift und draussen.» Das war der offene Punkt aus V9.23.0 («Einheit-Seite zeigt Einfahren/Ausfahren noch ohne Bereich»); der Export hatte beides schon.
- **Einfahren und Ausfahren als Rampe auf der Seite:** der erste und der letzte lockere Schritt (Z1/Z2) beginnen bzw. enden mit einer Rampe von 7,5 % der Einheit (5–10 min), gleich aufgeteilt wie im Garmin-/Zwift-Export (`V73.rampen`, Zahlen aus `V64.RAMPE`/`V64.rampeDauern`). Der Schritt zeigt den Bereich wie enduco («Langsam aufwärmen 65–190 W», «Locker ausrollen»; beim Laufen «Langsam einlaufen» in Pace, nach Puls als «Puls 103–135»; bei RPE «RPE 1–2»), Chip «Z1·Aufwärmen». Der Rest des Schritts bleibt «Einrollen»/«Ausfahren». Gesamtdauer und Zeit je Zone (Intensitätszonen, TL ≈) bleiben unverändert; kein Bereich beim Schwimmen und bei Workouts aus der Bibliothek.
- **VO2max mit Obergrenze:** Z5 hat im Profil keine Obergrenze; Anzeige («315–360 W», Laufen «3:58–3:27/km») und Export (Garmin, Zwift) nehmen dieselbe: Rad 115 % der Leistung auf 5 W, Laufen 115 % der Geschwindigkeit (`V64.Z5_OBEN`, `V64.z5Oben`). Gefahren wird die Mitte (Zwift nimmt bei einem Bereich die Mitte, auf der Uhr gilt der Bereich). Garmin-Ziel Rad jetzt auf 5 W gerundet (vorher z. B. 362 statt 360). Geprüft an den eigenen Intervallen seit 2025 (Zahlen nicht im Repository): die Mitte liegt dort, wo 4–5-min-Wiederholungen tatsächlich gelingen (Rad Zwift und draussen, Laufen).
- Umbau ohne Verhaltensänderung: `V66.RAMPE`, `V66.garminRampe`, `V66.rampenFolge` rechnen mit den gemeinsamen Zahlen aus `js/v64.js`.
- Tests: neu `tests/test_v9240.cjs` (6: Anzeige = Export bei Obergrenze und Rampe, Dauern wie `garminWorkout`, Zonenzeiten bleiben, Texte, keine Rampe bei kurz/Schwimmen); angepasst `test_v64` (VO2max-Ziel), `test_v992` (Pace), `test_v66` (Rad-Z5 auf 5 W), `test_v73` (Schritte mit Rampe).

## V9.23.1 · 25.11.2026 · Zwift-Export von Hand über Intervals.icu (zwift-export-1.0)
- Im Tagesblatt, Abschnitt «Zwift (Rolle)» für jede Rad-Einheit von heute bis 14 Tage voraus: «An Zwift senden» schickt das Workout in den Kalender von Intervals.icu (Upsert über feste `external_id`, nie doppelt); Zwift holt es von dort (Workouts → Custom → Intervals.icu). «Text kopieren» als Ersatz zum Einfügen in Intervals.icu.
- `V66.zwiftText` / `V66.zwiftEintrag`: Watt als Prozent der FTP *in Zwift*; Einfahren/Ausfahren als echte Rampe; ein Abschnitt = Mitte seines Bereichs (wie Zwift bei «200–240» 220 nimmt), Z5 mit Obergrenze 115 % des Beginns; immer nach Leistung. Ohne Zonenprofil oder FTP: Fehler statt geraten.
- Zugang (API-Schlüssel, Athleten-ID, Zwift-FTP) nur im Gerät (localStorage), nie im Repository und nie in den Daten.
- Offen: CORS von intervals.icu aus dem Browser nicht prüfbar – fällt der Knopf aus, meldet es die Seite, «Text kopieren» geht trotzdem. Test: `tests/test_v9231.cjs`.

## V9.23.0 · 25.11.2026 · Einfahren und Ausfahren als Rampe (rampen-1.0)
Auftrag Silas: Jede Einheit soll langsam beginnen und langsam enden, mit Bereich; beim Laufen nach Puls oder Pace dasselbe.
- **Rad nach Leistung (wie enduco «Langsam aufwärmen / Locker ausrollen»: 71–200 W bei Z1 bis 200 W, 6:44 bei 90 min):** Einfahren von 35,5 % bis 100 % der Obergrenze von Z1, Ausfahren zurück (bei 190 W: 65→190 W und 190→65 W), je 7,5 % der Einheit (5–10 min). Garmin kennt keine Rampen: Ziel ist der ganze Bereich, der Text nennt die Richtung. Z1-Pausen und lockere Z1-Abschnitte im Zwift-Export: Mitte des Bereichs.
- **Puls und Pace ebenfalls wie enduco** (Laufeinheit «Fatmax Intervalle» und Rad nach Puls): Einfahren/Einlaufen von 76 % bis 100 % des Beginns von Z2 (Puls) bzw. von 1,52× langsamer als der langsame Rand von Z2 bis zu diesem (Pace); Ausfahren/Auslaufen durchläuft denselben Bereich rückwärts (nicht mehr «−5»/«+3 %»).
- **Zwift-Text mit Trittfrequenz wie enduco:** VO2max 90–120, Erholung zwischen Intervallen 80–100, Tempo 90–110 U/min.
- **Puls:** Einfahren von (Beginn Z2 − 20) bis Beginn Z2, Ausfahren von (Beginn Z2 − 5) auf (Beginn Z2 − 20). **Pace:** Einlaufen von 12 % langsamer als der langsame Rand von Z2 bis dorthin, Auslaufen von 3 % langsamer zurück auf 12 % langsamer. **RPE oder ohne Zonenprofil:** nur Text.
- Lange erste/letzte Schritte werden geteilt (je 7,5 % der Einheit, 5–10 min); kurze Einheiten bleiben unverändert. Zahlen in `V66.RAMPE` sind Claudes Festlegung. Test: `tests/test_v9230.cjs`. **Offen:** Einheit-Seite zeigt Einfahren/Ausfahren noch ohne Bereich.

## V9.22.0 · 25.11.2026 · Kalorien-Schätzung und weitere enduco-Vorlagen (kalorien-schaetzung-1.0, vorlagen-enduco-2.0)
Silas: «stelle Annahmen drin, ich lasse das mit meinen Daten in einem anderen Chat validieren.» Beides ist darum **mit offen angezeigten Annahmen** gebaut.
- **Schalter «Kalorien» in den Intensitätszonen** (Laktat und Zonen, neben Puls · Leistung · Pace): je Zone und Unterstufe (FatMax, Sweet Spot …) ≈ kcal/h, Fett g/h, Kohlenhydrate g/h. Rad aus der Leistung (Mitte der Zone, Wirkungsgrad 23 %), Laufen aus Pace und Körpergewicht (1 kcal je kg und km; Gewicht = letzte Wägung). Fettanteil je Zone als Richtwert (Z1 65 %, Z2 55 %, FatMax 60 %, Z3 35 %, Sweet Spot 25 %, Z4 15 %, Z5 5 %). Unter der Liste steht «Schätzung, keine Messung» mit allen Annahmen; ohne Leistungs-/Pace-Skala bzw. ohne Körpergewicht sagt die Seite warum. Die Annahmen stehen in `ZA.ANNAHMEN` (`js/zonen-ansicht.js`) und sind an einer Stelle änderbar – zum Prüfen gegen Atemgas-/Laktatdaten.
- **Neue Vorlagen nach den enduco-Einheiten in Garmin Connect** (nur Aufbau und Anteile, keine Zahlen; Ziele aus dem Profil): Lauf «Gleichmässiges Tempo», «2 × Tempo Blöcke», «3 × Tempo Blöcke», «Progressives Trio» (Tempo → knapp unter LT2 → oberer Rand, ohne Pause), «Kurze VO2max & Tempo» (3 × 5 min VO2max zwischen Tempo, danach langer Block knapp unter LT2), «Sweet Spot & VO2max» (Blöcke knapp unter LT2, am Ende je 30 s VO2max; die 3 min Trab dazwischen sind eine Annahme, bei enduco offen); Rad «Tempo Über-Unter» (FatMax – Tempo – Sweet Spot, locker dazwischen). Dauer frei (5-Minuten-Schritte, Summe stimmt), harte Läufe mit Lauf-ABC (V64.einheit gleicht die Dauer aus). Alle sind Schlüsseleinheiten; die automatische Woche wählt sie nicht von selbst.
- **Nicht gebaut:** «Priming & Tempo Block», Neuro-Varianten und anaerobe Intervalle (brauchen eine eigene Zone «Neuro»/«Sprint» im Planer, 9-s-Sprints), Schwimmen (enduco-Schwimmeinheiten haben nur Strecken).
- Neu: `tests/test_v9220.cjs` (12); `tools/durchklick_zonen.py` prüft «Kalorien» (99 Schritte).

## V9.21.0 · 25.11.2026 · FatMax im Wochenplan (fatmax-woche-1.0; Auftrag FatMax · Zonen · enduco, Nachtrag)
Silas' Frage «was macht trainingstechnisch sinn?» – er wollte FatMax-Einheiten, im Wochenplan gab es nur das breite Z2. Entscheid (Claude, mit «ja» bestätigt):
- **Mittwoch-Rad mit FatMax:** die lockere Rad-Ausfahrt unter der Woche (ab 60 min; nicht in Erholungs- und Taperwochen) hat ihre Hauptstrecke in FatMax (obere Hälfte von Z2, nahe LT1), vorne und hinten kurz Z1/Z2. Gleiche Dauer, zählt weiter als locker (keine Schlüsseleinheit, keine neue Last-Klasse). Die Vorlage heisst intern weiter `rad_locker`, damit Verlängern (W4), Coach, Ersatz und Familienwechsel sie weiter kennen; neu ist ein Merkmal `fatmax` (`V64.einheit(id, {fatmax:true})`, in `js/v66.js` beim Speichern/Verschieben mitgeführt, beim Verlängern erhalten, wird nicht verdichtet).
- **Lange Ausfahrt und langer Lauf bleiben breites Z2** (Fettstoffwechsel-Dauer, Verpflegung üben); Sweet Spot und die Lauf-Vorlagen kommen weiter nur von Hand.
- Der Plan-Bericht nennt den Mittwoch («Mittwoch: Rad mit FatMax …»). Wer lieber breites Z2 will, tauscht die Vorlage in «Training planen».
- **Tests:** neu `tests/test_v9210.cjs` (5); angepasst: `test_v9180` (Wochenplan-Abgrenzung), `test_v95` #12 (Zeit der knappen Woche relativ zur geplanten langen Ausfahrt statt fest 150 min) und #10 (Zeitformat «1 h»), `test_v80` H2 (Toleranz 0,9 statt 0,95, FatMax zählt etwas mehr Last).
- **Daten (ohne Zahlen im Repository):** Maximalpuls Lauf im aktiven Profil auf Silas' Auftrag angepasst (Rad unverändert), Garmin-Zonen nicht berührt; Alt-Wert im Profil unter «vorher», Audit-Eintrag.

## V9.20.0 · 24.11.2026 · Mapy als Grundkarte Ausland (mapy-1.0; Outdoor O4)
- **Mapy Outdoor und Mapy Winter** unter Ebenen → Grundkarte → Ausland (`js/karte-ebenen.js`, `KE.MAPY`; Verdrahtung in `index.html`: `MAPY_KEY`, `setBase`, `mapyLogo`). Kachel-Adresse `https://api.mapy.com/v1/maptiles/<outdoor|winter>/256/{z}/{x}/{y}?apikey=…` nach der Mapy-Dokumentation; **nicht live geprüft**.
- **Schlüssel nur verschlüsselt:** Er steht nie im Code, sondern in der Konfiguration (`config.mapy_key` in `data.enc.json`) und wird erst nach dem Entschlüsseln gelesen (`KE.mapySchluessel`: nur `A–Z a–z 0–9 - _`, 20–100 Zeichen). Ohne Schlüssel gibt es keine Mapy-Quelle, keine Schicht und keine Anfrage an Mapy; ein Tipp auf die Knöpfe zeigt «Mapy braucht einen eigenen Schlüssel». Der Service Worker speichert Mapy-Kacheln nie (Schlüssel steht in der Adresse). Dass sich der Schlüssel bei Mapy auf eine Domain beschränken lässt, ist **nicht verifiziert**; die Kachel-Adresse im Browser ist für jeden sichtbar, der die Seite entschlüsselt hat.
- **Logo und Quellenhinweis (Bedingung von Mapy):** Solange eine Mapy-Karte die Grundkarte ist, steht das Mapy-Logo (Link zu mapy.com) als Kartenelement unten links über dem Massstab (fällt das Bild aus: Text «Mapy.com»); der Quellenhinweis «© Seznam.cz a.s. a další» steht in der Quellenangabe der Karte und unter «Quellen und Lizenzen».
- Neu: `tests/test_v9200.cjs` (9 Tests); `tools/durchklick_karte.py` jetzt 121 Schritte (Ausland zeigt sechs Grundkarten; ohne Schlüssel schaltet Mapy nicht um; mit erfundenem Schlüssel Quellen, Schichten, Logo, Wechsel). Zwei ältere Tests (`test_v9170`, `test_v9190`) prüfen den Namen des Zwischenspeichers nur noch als `notebook-v9…`. Kennung `mapy-1.0`; Abgleich `docs/versionsliste-v9.20.md` (256 → 257, nichts weggefallen).
- **Nicht gebaut:** Mapy Luftbild, Mapy-Suche und -Routing, Offline-Kacheln (O5).

## V9.19.0 · 24.11.2026 · Neue Vorlagen nach enduco (vorlagen-enduco-1.0; Auftrag FatMax · Zonen · enduco, Etappe C)
Aufbau und Anteile von enduco-Einheiten (aus Garmin Connect gelesen, Anbieter «Enduco»); **keine** Pace- oder Watt-Zahlen übernommen, alle Ziele kommen aus deinem aktiven Zonenprofil. Namen wie in enduco, Beschriebe eigen. Dauerfassungen derselben Einheit sind zu einer Vorlage mit Dauerbereich zusammengefasst.
- **Rad, FatMax:** «FatMax» (gleichmässig, 30 min – 5 h), «FatMax Intervalle» (Blöcke 20–30 min, dazwischen Z2), «FatMax Pyramide» (zweimal FatMax – Tempo – FatMax, Z2 dazwischen).
- **Rad, Sweet Spot:** «Sweet Spot gleichmässig» (ein langer Block), «Sweet Spot Intervalle» (2–4 Blöcke zu 20 min, 5 min locker dazwischen).
- **Lauf:** «FatMax», «FatMax Intervalle» (Blöcke 15–25 min, 5 min Z2 dazwischen), «Sweet Spot» (2–4 Blöcke zu 12 min, 3 min Trab dazwischen, mit Lauf-ABC wie die übrigen harten Läufe).
- **Dauer frei:** jede neue Vorlage baut sich für jede gewählte Dauer (5-Minuten-Schritte) auf; die Summe stimmt immer, keine leeren Abschnitte. Sweet Spot bleibt Schlüsseleinheit (Art `schluessel`, Baustein-Marke `dyn`: Dauer frei, wird aber von der Wochenplanung nie verkürzt).
- **Schwimmen nicht berührt:** die enduco-Schwimmeinheiten haben keine Zeitstruktur (Strecken); Schwimm-Vorlagen bleiben unverändert.
- **Noch offen (nicht gebaut):** weitere enduco-Namen (Gleichmässiges Tempo, 2×/3× Tempo Blöcke, Tempo Über-Unter, Progressives Trio, Kurze VO2max & Tempo, Sweet Spot & VO2max, Priming & Tempo Block, Neuro-Varianten u. a.). Sie kommen in einer späteren Etappe, jeweils nach dem Aufbau der enduco-Einheit.
- Neu: `tests/test_v9190.cjs` (7 Tests). Kennung `vorlagen-enduco-1.0` (`V64.VERSIONS.vorlagen`).

## V9.18.0 · 24.11.2026 · FatMax und Sweet Spot als Stufen im Planer (intensitaet-stufen-1.0; Auftrag FatMax · Zonen · enduco, Etappe B)
In «Training planen» → Sportart (Rad, Lauf) erscheint unter **Grundlage** die Unterstufe **FatMax** und unter **Tempo · Schwelle** die Unterstufe **Sweet Spot**, eingerückt, mit eigener Farbe aus der Zonenpalette. Schwimmen und Kraft zeigen sie nicht.
- **FatMax = obere Hälfte von Z2** (Regel statt fester Zahlen; trifft bei Rad und Puls die Lage der FatMax-Unterstufe in enduco): neuer Abschnitt `fatmax` in Zielen (Watt, Puls, Pace), Garmin-Zielen (`garminZiel`, `garminPuls`), Pulsziel der Einheit-Seite, RPE 4, Zonen-Chip «Z2·FatMax», Farbe `fatmax`. Er zählt als **locker** (nicht als harte Einheit, nicht in `HART_K`: «vorsichtig» lässt ihn stehen).
- **Sweet Spot = oberes Drittel von Z3** (bisheriger Abschnitt `z3o`, «knapp unter LT2»).
- **Einheit-Seite:** FatMax-Blöcke und Sweet-Spot-Blöcke mit eigenem Namen und Text; die Z2-Erholung zwischen FatMax-Blöcken zählt als Erholung; Wiederholungen mit Z2-Erholung werden zu «n × … (ohne letzte Erholung)» zusammengefasst (`V73.gruppieren`).
- **Unverändert:** die automatische Wochenplanung wählt FatMax und Sweet Spot nicht von selbst; Tagesregel V9.11.0; Zonenwerte werden nirgends verändert.
- Neu: `tests/test_v9180.cjs` (8 Tests), `tools/durchklick_stufen.py` (52 Schritte gegen die Demo, 390 px dunkel/hell, 1280 px). `tests/test_v94.cjs` kennt die sechs Stufen. Kennung `intensitaet-stufen-1.0` (`V94.VERSIONS.stufen`).

## V9.17.0 · 24.11.2026 · Intensitätszonen wie enduco (zonen-ansicht-1.0; Auftrag FatMax · Zonen · enduco, Etappe A)
Neue Karte «Intensitätszonen» in der Ansicht Laktat und Zonen, nur Aussehen: **Balken über die ganze Skala** von Ruhepuls bis Max-HF (bei Leistung und Pace von der ersten bis zur letzten Zone), darin die **Unterstufen** (FatMax in Z2, Sweet Spot in Z3, VO2max, anaerob, Neuro, Sprint in Z5) als schmaleres Band; darunter die **Liste** der Zonen mit eingerückten Unterstufen.
- Schalter **Puls · Leistung** (Rad) bzw. **Puls · Pace** (Lauf), Sportwahl; Ruhepuls = Median der letzten gemessenen Ruhepulse (nur bei mindestens 3 Werten, sonst beginnt der Balken bei Z1).
- Die Unterstufen kommen aus dem Text der Zone im Profil (`V6.unterbereiche`), **keine Zonenwerte wurden geändert oder neu festgelegt**.
- **Nicht gebaut:** Schalter «Kalorien» (die Zonen enthalten keine Kalorien; es bräuchte eine Annahme zum Wirkungsgrad – offene Entscheidung für Silas).
- Neu: `js/zonen-ansicht.js` (`ZA`, rein), `tests/test_v9170.cjs` (11 Tests), `tools/durchklick_zonen.py` (63 Schritte). `sw.js`-CACHE `notebook-v9190-…`, Skript im SHELL. Kennung `zonen-ansicht-1.0`.
- Kennungen: `docs/versionsliste-v9.19.md` (251 → 254, nichts weggefallen).
## V9.16.0 · 24.11.2026 · Vorschläge antippen, bearbeiten, abbrechen (trainingsroute-1.2, abbrechen-1.0; Routen 7.4)
«Training → Route»: Die Vorschlagslinien lassen sich auf der Karte antippen, der gewählte Vorschlag wird hervorgehoben, unten stehen seine Kennzahlen, «Bearbeiten» übernimmt ihn als normale Planer-Route. Beim Suchen zeigt die Seite «Schritt x von y» und «Abbrechen». Gebaut auf dem Stand von GitHub (V9.15.0).
- **Linie antippen (Treffer ±14 px, Trefferfläche 28 px):** markiert den Vorschlag (breite, durchgezogene Linie mit dickem Rand; die übrigen gestrichelt), unten erscheinen Belag, Wegart, Steigungen und Anstiege, Wetter und Wind, Tageslicht, Gravel und Intervall-Eignung. Liegen mehrere Linien übereinander, wechselt jedes weitere Tippen zur nächsten. Zeile in der Tabelle oder Marker antippen = dasselbe. **Antippen bearbeitet nichts.**
- **«Bearbeiten»:** übernimmt den markierten Vorschlag wie bisher in den Planer (`loadTraining`, gleiche Wegpunkte, `wegpunkte-1.1`: ziehen, beliebig viele neue Punkte, sofort neu gerechnet). Das Training bleibt verknüpft (Intervalle wandern mit, Abweichung zur Plandauer wird gezeigt). Speichern und Export wie im O2-Planer («Fertig», GPX teilen / in Dateien). Solange ein Vorschlag im Planer bearbeitet wird, sind die übrigen Linien nur noch Anzeige; «Stattdessen bearbeiten» ersetzt die Route (mit Hinweis, dass Änderungen verloren gehen).
- **Namen 1/2/3** statt A/B/C (Anzeige, `TR.name`); gerechnet und gespeichert wird weiter A/B/C, alte Einträge in `trainingsrouten` bleiben lesbar. **«Hin und zurück»** (Entscheid Nr. 76): Routenart «Rundtour» heisst jetzt «Hin und zurück», die Wendepunkt-Form darum «Gleicher Weg zurück»; im ⋯-Menü des Planers heisst «Rundtour» ebenfalls «Hin und zurück» (Kennung `rp-loop` unverändert).
- **Fortschritt und Abbrechen (`abbrechen-1.0`):** «Schritt x von y» (Rundtour 3, Rennrad 4, zum Ziel 1) und ein Knopf «Abbrechen». Er bricht laufende und wartende Anfragen ab (BRouter und Open-Meteo, über `opt.signal` in `RT.fetchLeg`/`RT.fetchPts`), übernimmt nichts, speichert nichts und stellt Anzeige und Karte wie vor der Suche wieder her («Suche abgebrochen – nichts wurde gespeichert.»). Eine Antwort, die eine früher abgebrochene Suche angefangen hat, wird einmal neu angefragt. Nach dem Ergebnis geht das Blatt auf dem Handy auf halbe Höhe, damit die Karte zu sehen ist.
- Unverändert: Zustimmung für die Koordinaten (gebündelt seit O2), Rennrad nie mit Gravel, keine Luftlinie als Weg, `intervall-rt-1.0`, `varianten-3.0`, `hand-1.0`, `wegpunkte-1.1`, `planer-schlank-1.0`. «An Garmin senden» bleibt verborgen; Training und Strecke bleiben getrennt (seit V9.15.1 keine Intervall-Wegpunkte im GPX; der Export von «Bearbeiten» enthält nur die Strecke).
- Tests: `tests/test_v9160.cjs` (neu, 10), Anpassungen in `test_training.cjs`, `test_v9150.cjs`, `test_v6.cjs`; `tools/durchklick_vorschlaege.py` (neu, 63 Schritte). **Nicht geprüft:** die echte Karte (Antippen mit dem Finger, Hervorheben), BRouter, Open-Meteo am Gerät, Startort im Ausland (Punkt auf der Karte; die Adresssuche ist nur Schweiz) – iPhone-Liste: `docs/offen-nach-v55.md` Nr. 190.

## V9.15.1 · 24.11.2026 · Training und Navigation getrennt: keine Intervall-Wegpunkte mehr im GPX
Silas: Training läuft auf der Uhr, die Strecke zum Navigieren daneben – beides getrennt, ein Training mit GPX braucht er nicht (und umgekehrt). Darum:
- **GPX aus «Training → Route»** (GPX teilen / GPX in Dateien) enthält nur noch die Strecke mit Start, Ziel und den Zwischenzielen; die Wegpunkte «Intervall 1: …» sind weg (`TRUI.gpxExtras` gibt `null` zurück). Der gewählte Vorschlag wird beim Export weiterhin auf dem Gerät gespeichert («Vorschlag vs. Ist»).
- Hinweis im Training-Blatt: «GPX in Dateien (nur die Strecke, ohne Training)». Die Intervall-Bänder über dem Höhenprofil im Planer bleiben (Ansicht, kein Export).
- Neu: `tests/test_v9151.cjs` (4 Tests). `sw.js`-CACHE angehoben; `test_v9150` prüft den Cache-Namen nur noch als Muster.

## V9.15.0 · 24.11.2026 · Planer schlank (planer-schlank-1.0; Outdoor O2, Routen 7.3)
Der Planer öffnet schlank: eine Sportleiste, Tippen setzt Punkte, unten die Eckdaten und ein Knopf «Fertig». Alles Bisherige steht unverändert unter «Details». Neu gebaut auf dem Stand von GitHub (V9.14.1); der erste Bau war nie gepusht worden.
- **Sportleiste:** Skitour · Wandern · Laufen ▾ (Laufen, Trail) · Rad ▾ (Rennrad, Gravel, MTB). Die zuletzt benutzte Sportart gilt beim nächsten Öffnen (`sf.rt.sport2`, je Gruppe gemerkt); beim ersten Mal Skitour, der alte Schlüssel `sf.rt.sport` zählt nicht mehr.
- **Magnet:** an = Linie rastet auf Wege (BRouter) bzw. Skitourenrouten ein; aus = gerade Linie von Hand (`hand-1.0`, gekennzeichnet, nie als Weg ausgegeben). Gilt je Sitzung; bleibend ist nur «Nur von Hand».
- **Einwilligung einmal gebündelt:** «Erlauben» (Wegnetz + Skitourenrouten + Wetter) oder «Nur von Hand» (widerruft alle drei, Magnet aus). Gefragt wird beim zweiten gesetzten Punkt, vorher geht keine Koordinate weg. Einzeln ansehen und widerrufen unter «Details → Dienste».
- **Untere Leiste:** km · ↑ · ↓ · Zeit, darunter ↶ · Details ▾ · ⋯ · **Fertig**. «Fertig» speichert sofort unter «Sportart Datum» (ohne Namensdialog; ein eigener Name aus «Details» bleibt); danach erscheinen «GPX teilen», «GPX in Dateien» (und «An Garmin senden», solange `SG.UPLOAD_MOEGLICH` an ist – seit V9.14.1 verborgen).
- **⋯-Menü:** Punkte setzen, Route umkehren, Rundtour, Training → Route, Rückgängig, Alle Punkte löschen, Neu (die Knöpfe behalten ihre Kennungen).
- **Handy:** Mindesthöhe des Blatts 200 px (vorher 172); Einwilligung und Fehlermeldungen heben ein kleines Blatt von selbst auf halbe Höhe; «Details» springt an den oberen Blattrand.
- Unverändert: Koordinaten nur nach Zustimmung, Rennrad nie mit Gravel, Profilwerte nur als Zahlen, keine Luftlinie als Weg, keine Lawinenaussage, keine Schneehöhe, keine Tourenauswahl. «Spuren» im Planer bleibt nur die Heatmap (Magnet auf eigene Spuren = O3).
- Neu: `js/planer-schlank.js` (`PS`, rein), `tests/test_v9150.cjs` (14 Tests), `tools/durchklick_planer.py` (218 Schritte gegen die Demo: 390 px dunkel/hell, 1280 px; Sportleiste, Magnet, Einwilligung, Details, Menü, Fertig, Merken). `sw.js`-CACHE angehoben, Skript im SHELL.
- Kennungen: `docs/versionsliste-v9.15.md` (245 → 251, nichts weggefallen).

## V9.14.1 · 24.11.2026 · «An Garmin senden» verborgen: der Garmin-Dienst kann die Datei nicht lesen (gpx-export-2.0)
Erster echter Upload nach Silas' Ja (Teststrecke mit erfundenen Koordinaten): `upload_course` meldete «GPX file not found». Das Werkzeug liest die GPX-Datei von der Festplatte des Garmin-Dienstes, nicht aus der Sitzung von Claude; versucht wurden der Arbeitsordner, `/tmp`, `/mnt/user-data/outputs` und `/mnt/user-data/uploads`. In Garmin Connect ist nichts angelegt worden (`get_courses` danach: unverändert 74 Strecken). Darum:
- `SG.UPLOAD_MOEGLICH = false` (`js/strecke-garmin.js`): Der Knopf «An Garmin senden» ist verborgen, der Hinweis im Planer sagt ehrlich, dass der Weg noch nicht geht; der Weg über «GPX in Dateien» und das Teilen-Menü bleibt unverändert.
- Aufträge, Prüfung und `tools/strecken_senden.py` bleiben im Code (getestet, ohne Wirkung ohne Knopf); sobald ein Weg bekannt ist, die Datei zum Garmin-Dienst zu bringen, genügt `UPLOAD_MOEGLICH = true`.
- Test `tests/test_v9140.cjs` (jetzt 10) prüft, dass Knopf und «Kürzer»-Hinweis nur bei `UPLOAD_MOEGLICH` erscheinen. `sw.js`-CACHE angehoben.

## V9.14.0 · 24.11.2026 · Strecke an Garmin senden (gpx-export-2.0, strecken-senden-1.0, Routen 7.2)
Silas (13.11.): GPX direkt zu Garmin, `upload_course` nur mit ausdrücklichem Ja. Gebaut auf dem Stand von GitHub; **V9.13.0 und die Nummern 176–179 in `offen-nach-v55.md` bleiben für «Karte einfach» (O1) frei**, das in einer anderen Sitzung gebaut, aber noch nicht gepusht ist.
- **Planer:** neuer Knopf «An Garmin senden» (nur bei berechneter Route) → Feld mit Name, Typ, Länge, Hm und «Ja, senden» / «Abbrechen»; Stand unter dem Speichern-Block (Auftrag liegt bereit · in Garmin Connect seit … · nicht übernommen · Fehler).
  Hinweistext «kommt später» ersetzt. «GPX teilen» und «GPX in Dateien» bleiben.
- **Auftrag statt Direktverbindung:** Eingabe `strecke_senden` (verschlüsselt, mit GPX, SHA-256, Typ, `ja_am`) → `strecken_auftraege`; nur mit Ja, nie automatisch, nie über «Alle Tage senden». GPX-Prüfung vor dem Senden (Seite und Werkzeug).
- **`tools/strecken_senden.py`:** `plan` (GPX-Dateien + Aktionen für `upload_course`), `eintragen` (Rücklese mit `get_courses`: Name, Länge; Status, Garmin-ID, Audit). Nur Garmin Connect, nie aufs Gerät, nie löschen; gleiche Fassung nie zweimal, Fehler nicht von selbst wiederholt.
- **Nacht-Update:** Die Aufgabenbeschreibung des geplanten Nacht-Updates erlaubt heute nur `garmin_senden.py plan`; die Strecken führt Claude im Chat auf Zuruf aus, bis Silas die Aufgabe erweitert (`garmin.md`). Die Hinweistexte auf der Seite sagen darum «sag im Chat «schick die Strecken»», nicht «Nacht-Update».
- Browser-Prüfung (Chrome headless, Demo, 390 px, Karte als Attrappe, erfundene Strecke): Feld, «Abbrechen», «Ja, senden», Doppelschutz, Aufräumen nach dem Einspielen, Stände; dabei einen Fehler (fehlende Hilfsfunktion) gefunden und behoben.
- Tests: `tests/test_v9140.cjs` (neu, 9), `tests/test_tools.py` Abschnitt V9.14 (11 Prüfungen, erfundene Strecke). Bestehende Tests unverändert grün.
- Nicht geprüft: Karte und Kacheln (CDN gesperrt); der erste echte Upload steht aus (braucht Silas' Ja im Chat); ob `upload_course` die Strecke wie erwartet anlegt und ob sie von selbst aufs Gerät kommt.

## V9.13.0 · 24.11.2026 · Karte einfach (karte-einfach-1.0, Outdoor O1)
Silas (23.11.): «Outdoor kann viel, aber nichts richtig»; einfach aussehen, einfach handhaben. **Neu gebaut am 24.11. abends auf dem Stand von GitHub (V9.14.0)**, weil der erste Bau (Arbeitsordner einer früheren Sitzung) nie gepusht wurde und verloren ging. Nichts gelöscht: alles bleibt erreichbar, nur anders sortiert.
- **Drei runde Knöpfe statt sechs:** «Ebenen» · «Planen» · «Meine Daten»; oben links die Ortssuche (`kartensuche-1.0`, swisstopo, nur der Suchtext wird gesendet, nur Orte in der Schweiz). Der alte Knopf «Filter & Punkte» und «Meine Routen» gehen in «Meine Daten» auf.
- **«Meine Daten»** (`meine-daten-1.0`): Blatt mit den Reitern **Spuren · Punkte · Routen**. Spuren: Darstellung (Heatmap · Nach Sport · 3D), Auswahl, Sportart, Zeitraum, Werte, Wochentag, Treffer; Punkte: Punkte, GPX-Import und -Export; Routen: gespeicherte Routen. Ein Treffer auf der Karte springt zu «Spuren». Letzter Reiter wird gemerkt.
- **Ebenen-Blatt** (`ebenen-vorlagen-1.0`, `deckkraft-1.0`): oben **vier Vorlagen** (Skitour: Winterkarte + Skitouren + Hangneigung über 30° + Wildruhezonen + Wildschutzgebiete GR + meine Spuren · Wandern: Landeskarte + Wanderwege + meine Spuren · Rad: Landeskarte + Veloland + MTB-Land · Jagd: Landeskarte + Jagdposten + Wildruhezonen + Jagdbanngebiete); **Grundkarte** mit Schweiz | Ausland; **Aktive Ebenen** mit **Deckkraft-Regler** (0–100 %, je Gerät gespeichert, nur Abweichungen vom Standard) und ✕; «Weitere Ebenen» (alle bisherigen) und «Quellen und Lizenzen». Ist die Winterkarte nicht erreichbar, nimmt die Vorlage Skitour die Landeskarte.
- **Grundkarten Ausland ohne Schlüssel** (`grundkarten-ausland-1.0`): OpenTopoMap, IGN Plan, IGN Topo, basemap.at; Ebenen **Waymarked Trails** (Wander-, Rad-, MTB-Routen aus OpenStreetMap). Quellenangabe in der Karte und unter «Quellen und Lizenzen». **Nicht live geprüft; IGN Topo nicht verifiziert.** Mapy = O4, Offline = O5, Italien: Vorschlag in Nr. 178, nichts gebaut.
- **Neu:** `js/karte-ebenen.js` (`KE`, rein), `tests/test_v9130.cjs` (15 Tests), `tools/durchklick_karte.py` (Chrome headless gegen die Demo mit Karten-Attrappe, 103 Schritte, 390 px dunkel/hell und 1280 px). `index.html`: Kartenstil, Blatt, Reiter, Ortssuche, Stil. `sw.js`: Grundbestand.
- **Nicht geprüft:** echte Karte (MapLibre), Kacheln und Dienste (hier gesperrt), das Verhalten am iPhone (Blatt über dem Home-Balken, Regler mit dem Daumen). Prüfliste: `docs/offen-nach-v55.md` Nr. 176.

## V9.12.0 · 23.11.2026 · Schwimm-Datenseiten (schwimmseiten-1.0, schwimmzonen-1.0, Auftrag 3.3)
Silas: «seiten erstellen für das schwimmen, so dass dort die Datenseiten Sinn machen». Bisher stand im Tab Schwimmen ohne Test nur ein leeres Formular.
- **CSS «geschätzt»:** Feld «Schätzung – noch nicht geschwommen» im CSS-Formular; Anzeige mit «≈», Pille «geschätzt», hohler Punkt im Verlauf. Die Schätzung gilt für Tempo und Plan, erledigt aber keinen
  Testkalender-Termin (`testsMitStatus`, Testplan, Kalender, Wochenübersicht) und ist in «Meine Entwicklung» nur Vorschau; ein echter Test ersetzt sie von selbst.
- **Neue Karte «CSS und Zonen im Wasser»:** gültiger CSS, fünf Tempo-Zonen pro 100 m (`SW.cssZonen`), Puls im Wasser als Orientierung (eigener Datenschlüssel `schwimm_puls`, nicht im Zonenprofil: keine
  Schwellenbezüge, keine Wirkung auf die Trainingslast). **Neue Karte «Test-Einheit»:** Ablauf des CSS-Tests, nächster Termin, offene Termine aus der Vergangenheit.
- Daten (verschlüsselt, mit Rücklesung): geschätzter CSS (Becken 50 m) und Puls-Orientierung im Wasser, Audit-Eintrag. Nichts nach Garmin geschrieben.
- Test `tests/test_v9120.cjs` (neu, 11, erfundene Werte); `tests/sim/seite.cjs` schliesst Schätzungen bei «erledigt» aus. Bestehende Tests unverändert grün.

## V9.11.0 · 23.11.2026 · Planer: Tagesregel (tagesregel-1.0, Auftrag 3.4)
Silas (Aufnahmen 22:18–22:36): Mittwoch mit 3 Einheiten und 2× Schwimmen, «Lange Ausfahrt» von 3:40 auf 1:30 gekürzt, der Dialog «Die Woche geht nicht auf» sagte nichts dazu.
- `V66.verteilen`: Mo–Fr höchstens 2 Einheiten am Tag (Ausnahme: Zeit von Hand gesetzt – mit Meldung), nie 2× Schwimmen am Tag (lockere Schwimmeinheiten werden zusammengelegt),
  nicht zwei störende harte am Tag (Schlüsseleinheit geht vor, gemeldet). «Lange Ausfahrt» höchstens um ein Viertel gekürzt, sonst «Grundlage» (ab der Hälfte) oder Frage.
- Dialog: `M.probe(...).info` und `V92.hinweise` – «Achtung: Mittwoch hätte dann 3 Einheiten»; Vorschläge ohne so etwas zuerst. Regeln und Begründung in `docs/anleitung/plan.md`.
- Test `tests/test_v9110.cjs` (neu, 13). Bestehende Tests unverändert grün.

## V9.10.0 · 23.11.2026 · Test-Workouts Lauf und Schwimmen (Auftrag 3.2, test-workouts-2.0)
Silas (23.11.): «ja du kannst das alles machen» – Stufentest wie im Dezember 2025, diesmal bis zur Ausbelastung; CSS-Test 400/200 m.
- `tools/workouts.py`: neu **Lauf-Stufentest bis Ausbelastung** (Start 10,3 km/h, +1 km/h, 270 s je Stufe, 9 Stufen bis 18,3 km/h, Tempobereich `pace.zone` in m/s ±0,06, Pause zum Laktat mit Tastenende, je 10 min Ein-/Auslaufen)
  und **CSS-Test 400/200** (Bahn 50 m; gleicher Aufbau wie das Probe-Workout vom 23.11.). Garmin-Namen beginnen jetzt einheitlich mit «IN · » (auch die Rad-Tests).
- Nichts wird hochgeladen: `upload_workout` nur nach Silas' Freigabe, mit Rücklesung. `V66.garminGrund`/`garminSchwimm` lehnen Tests weiterhin ab (Tests nur über die Test-Workouts).
- Test: `tests/test_tools.py` (4 neue Prüfungen, erfundene Werte).

## V9.9.2 · 23.11.2026 · Z5 «bis Max» (zone5-max-1.0)
Silas (23.11.): «Z5 ohne Obergrenze» – Absicht, «bis Max» nachgeliefert; «ja du kannst das alles machen».
- Die Pulszone Z5 zeigt die Obergrenze, wenn das Zonenprofil einen Maximalpuls (`hfmax` der Pulsskala) hat: Zonenliste «180–190 bpm (Max)» (Beispielwerte), Pace und Leistung «… (bis Max)»,
  Briefing-Text «Puls 180–190 (bis Max, steigt verzögert)», «Intensitätszonen» «Puls 180–190 (Max)».
- Garmin-Pulsziel VO2max: geschlossen bis zum Maximalpuls (statt «über», Obergrenze 1,1 × Untergrenze). Ohne Maximalpuls im Profil ändert sich nichts.
- `TR.zonen` gibt den Maximalpuls je Pulsskala mit (nicht aufzählbar, Daten unverändert). Test `tests/test_v992.cjs` (neu, 4).

## V9.9.1 · 23.11.2026 · Fehler «W is not defined» im Blatt «Woche bearbeiten» behoben
Prüfung 23.11. (Stand-Sitzung): das «…» an einer Woche öffnete «Woche bearbeiten» nicht (`V66UI.wocheAktionen`, seit V9.1, von keinem Test erfasst).
- Behoben: `const W = V6();` in `js/v66-ui.js`. Test `tests/test_v991.cjs` (neu, 2) öffnet das Blatt im Simulator für diese, die nächste und eine vergangene Woche (schlug vorher fehl).

## V9.3.3 · 23.11.2026 · Enduco-Look für Plan, Heute und Profil (W2c, enduco-look-1.0)
Silas (23.11.): «W2c kannst du machen» – nach seinen Enduco-Screenshots (Archiv_1.zip, nicht im Repo).
- Plan: Kopf mit zwei Kacheln «Training» (absolviert / Mein Plan dieser Woche) und «Bis zum Rennen» (Wochen, Tage), Knöpfe «Kalender» und «Plan verwalten».
- Heute, «Diese Woche»: Phase unter dem Titel (wie Enduco «Du bist in Woche …»), der lange Erklärtext ist weg.
- Profil: heisst «Profil» und beginnt mit einem Kopf (Kreis, «Dein Profil», Trainingsdaten seit … · Anzahl Aktivitäten).
- Analyse: folgt schon dem Karten-Muster; Zeitraum-Umschalter und Sportfilter der Detailseiten bleiben bei den Etappen E2/E3.
- Test `tests/test_v933.cjs` (neu, 4).

## V9.6 · 23.11.2026 · Automatisch senden als Einstellung (W5, garmin-auto-1.0) – gebaut, nicht eingeschaltet
Silas (23.11.): «W5 bauen, jedoch noch nicht aktivieren.»
- Planeinstellungen → Allgemein → «Garmin senden»: Aus · Nur Tage mit Häkchen (Standard, wie bisher) · Alle Tage; «Senden ab» am Vortag 20:00–23:30 (Standard 23:00).
  Ohne Eintrag ändert sich nichts.
- «Aus»: das Nacht-Update schliesst automatische Aufträge mit «automatisch senden abgestellt» ab; «An Garmin senden» von Hand geht weiter; das Tagesblatt sagt es.
- «Alle Tage» (nur wenn Silas es einschaltet): die Seite legt für morgen bis eine Woche voraus je Tag mit sendbaren Einheiten einen automatischen Auftrag an und erneuert ihn nur bei
  geänderter Fassung; einzelne Tage lassen sich im Tagesblatt abstellen.
- `tools/garmin_senden.py` liest die Einstellung (`einstellung`), `merge_daily.py` prüft sie; Texte «um 23 Uhr» zeigen die eingestellte Uhrzeit.
- Tests `tests/test_v96.cjs` (neu, 5), `tests/test_tools.py` (+4).

## V9.4 · 23.11.2026 · Training planen und bearbeiten wie Enduco (W3, planen-fluss-1.0)
Etappe W3 des Auftrags «Woche wie Enduco» (nach V9.9 gebaut; die Nummer V9.4 war für W3 reserviert).
- «Training planen» statt «Training hinzufügen»: Sportart → **Intensität** (neu: Grundlage · Tempo/Schwelle · VO2max · Test, mit Farbkachel und Kurzsatz; nur, was die Sportart hat)
  → Workout (Name, Dauerbereich, Profil, «Über») → Trainingsdauer (Kacheln Training Load und Distanz, grosses Profil mit Minutenachse, grosse Dauer, Regler; «Speichern» wird weiss,
  sobald der Regler bewegt wurde). Sportarten mit weissen Symbolen.
- «Training bearbeiten» statt «Workout bearbeiten», neu mit «Zu Indoor ändern» / «Zu Draussen ändern». Im Bearbeiten-Modus des Kalenders öffnet Tippen auf eine Einheit gleich dieses Blatt.
- Rechenregeln, Felder und Grenzen unverändert. `js/v94.js` (neu), `js/v66-ui.js`, `js/v73-ui.js`, `js/v78-ui.js`, `js/v6-heute.js`, `js/wissen.js` (1.40), `css/v6.css`, `index.html`,
  `sw.js`; Test `tests/test_v94.cjs` (neu, 5); Demo-Durchlauf mit Playwright (Rad → Tempo/Schwelle → Tempo 2 × 20 → Regler → Speichern → Einheit im Plan; Bearbeiten → Einheit →
  «Training bearbeiten»).

## V9.9 · 23.11.2026 · Heute schlicht (heute-einfach-1.0)
Silas (23.11.): «Es soll möglichst einfach aussehen und sich einfach handhaben.» Punkt «Heute entrümpeln» der offenen Liste (frühere Bedingung «erst Mockup» mit Silas' Freigabe vom 23.11.
«ohne mich andauernd zu fragen» ersetzt).
- Begrüssung = eine Antwort auf «Was mache ich heute?»: «Heute: «Lauf locker» · 50 min.», «Heute noch: …», «Heute erledigt: Schwimmen 51 min.», «Heute ist alles erledigt.», «Heute frei.».
- Fehler behoben: Eine absolvierte Aktivität ohne Einheit in Mein Plan ergab «Heute ist nichts geplant» und die Ampel-Empfehlung dazu.
- Die Ampel-Empfehlung steht nicht mehr unter der Begrüssung (Kachel und Vorschlag zeigen sie), ausser bei Krankheitszeichen oder deutlichen Schmerzen.
- Nach dem Check-in eine Zeile «Check-in erledigt · Ändern» statt aller Werte (Schmerzen und Krankheitszeichen bleiben sichtbar).
- Ampel «vorsichtig» ohne harte Einheit: keine zusätzliche Zeile. «Je Sportart» in Diese Woche mit Pfeil (war nicht als aufklappbar erkennbar).
- `js/v91.js`, `js/v59.js`, `js/v74-ui.js`, `css/v6.css`; Test `tests/test_v99.cjs` (neu, 4).

## V9.8 · 23.11.2026 · Check-in passt an wie Enduco (checkin-anpassung-1.0, ampel-plan-1.3)
Silas (23.11., Aufnahmen 12:27/12:29): «Bei Enduco kommt die Anpassung mit dem Check-in. Dann zeigt er, was er streicht und was er hinzufügt.» Entscheid: wie Enduco, mit Ausnahme.
- Ampel «vorsichtig» ändert heute nicht mehr von selbst: Karte «Heute lieber locker?» mit Grund, «Ignorieren» / «Überprüfen ✨» → Blatt mit «Geändert» (harte Einheit
  durchgestrichen, darunter die lockere) bzw. «Gestrichen» → «Akzeptieren». Bis dahin bleibt der Plan. Angewendet: eine Zeile mit «Rückgängig»; ignoriert: eine Zeile «Doch anpassen».
- Ausnahme: Krankheitszeichen im Check-in → Ruhetag wie bisher von selbst. Ändert sich nichts, keine Frage. Einträge vor ampel-plan-1.3 gelten weiter, wie sie galten.
- Morgen-Update ersetzt auf der Uhr bei «vorsichtig» erst nach «Akzeptieren» (sonst Hinweis); merge_daily prüft und führt `angenommen` zusammen.
- `js/v74.js`, `js/v74-ui.js`, `js/v64-ui.js`, `js/wissen.js` (1.39), `css/v6.css`, `tools/ampel_heute.mjs`, `tools/merge_daily.py`, `tools/garmin_senden.py`, Simulator-Haken `ampel`;
  Tests `tests/test_v98.cjs` (neu, 6), `tests/test_tools.py` (+2), Versionen in `test_v64/v74/v83`. Demo-Durchlauf mit Playwright (Karte → Überprüfen → Akzeptieren → Rückgängig).
- Zurückgestellt: Coach und Ampel in einer Karte (Auftrag Punkt 6).

## V9.5.2 · 23.11.2026 · Coach-Karte schlicht (coach-einfach-1.0)
Silas (23.11., Bild 12:48): «Braucht es diese Infos? Ich will so Sachen nicht sehen – es soll möglichst einfach aussehen und sich einfach handhaben.»
- Die Karte «Coach» auf Heute erscheint nur noch, wenn es etwas zu entscheiden gibt (oder gerade etwas angenommen wurde). Weg: Probelauf-Text, «Keine Änderung nötig …», die Liste
  «Angenommen» der letzten Tage, «Geprüft: …» und der Erklärtext. Je Vorschlag: Titel, ein Grund, was sich ändert, Knöpfe. Nach «Annehmen» eine Zeile mit «Rückgängig» (bis zum nächsten Laden).
- Rechenregeln des Coaches unverändert. `js/v83-ui.js`, `index.html` (Karte ohne Untertitel, anfangs verborgen), `css/v6.css`.

## V9.5.1 · 23.11.2026 · Griff fliessend (kalender-4.3)
Silas (23.11., Aufnahme 12:20): «Das Verschieben des Balkens funktioniert nicht flüssig … es soll nicht eine Stufe oben und unten geben, sondern fliessend eingestellt werden können.»
- Der Griff unter dem Raster (Liste und Zyklus) zieht das Raster jetzt Pixel für Pixel mit: bis zwei Wochen wächst es nach unten, darüber klappen die übrigen Wochen des Monats um die
  gewählte Woche auf. Beim Loslassen rastet es weich auf 1 Woche, 2 Wochen oder Monat ein (die nächste; ein schneller Wisch geht weiter in seine Richtung). Vorher sprang es je 44 px um
  eine Stufe und zeichnete dabei alles neu.
- Fehler behoben: Beim Ziehen konnte das Mitführen des Tags (Scrollen der Liste) das Raster neu zeichnen und das Ziehen abreissen.
- `js/v78.js` (kalender-4.3: `V78.ziehRaster`, `V78.ziehFenster`, `V78.ziehZiel`), `js/v78-ui.js` (`griffZiehen`, Ausschnitt `.k4-auf`), `css/v6.css`; Tests `tests/test_v93.cjs`
  (+1, kalender-4.3), `tests/test_v78.cjs` (Version). Demo-Durchlauf mit Playwright (Liste und Zyklus: Höhe folgt dem Finger in 13-px-Schritten ohne Sprung, rastet ein).

## V9.5 · 23.11.2026 · Woche wie Enduco W4: Zeit und Intensität als Stellschrauben (zeit-intensitaet-1.0)
Silas' Anliegen (23.11.2026): «Wenn ich die Zeit eines Tages ändere, soll die Woche angepasst werden. Heute bringt mehr Zeit kein Mehr an Training.» Entscheide vom 22.11.2026
(Punkte 3 und 4 des Auftrags), Zahlen und Begründungen von Claude in `docs/anleitung/plan.md` («Zeit und Intensität als Stellschrauben»).
- **Zeit als Ziel (`V66.zeitZiel`, `V66.zielWoche`):** Hat ein Tag mehr Zeit, als der Plan braucht, wird dort die längste lockere Einheit (Rad, Schwimmen) in 5-min-Schritten länger –
  innerhalb ihres Bereichs, höchstens bis zur Zeit des Tages und bis zur Obergrenze des Korridors (TL ≈ des verteilten Vorschlags + 7,5 %, wie der Zyklus). Stösst sie an ihren Bereich
  und bleiben ≥ 45 min, kommt eine lockere Einheit der Sportart mit dem grössten Rückstand zur Wochenverteilung dazu. Laufen wird nie länger (Aufbau-Grenze), Ruhetage bleiben leer.
- **Verdichten (in `V66.verteilen`, opt.`ziel`):** Bleibt nach Verschieben und Kürzen Last übrig, wird eine lockere oder lange Rad- oder Laufeinheit kürzer und bekommt Tempo (Z3, unter
  LT2, 10-min-Blöcke, höchstens ein Drittel), bis das TL ≈ wieder bei ± 10 % liegt. Höchstens zwei je Woche, nie am Tag einer harten Einheit an Land oder daneben, nicht am Tag nach dem
  Krafttraining. Reicht es nicht, kommt wie bisher die Frage.
- **Nie:** in Erholungs-, Taper- und Rennwochen, an gesperrten oder vergangenen Tagen, an eigenen Einheiten; Verdichten nicht bei Ampel «vorsichtig». Nichts wird «von Hand» eingetragen.
- **Bericht** mit Grund zuerst: «Mittwoch: Rad + 35 min, die Zeit war da», «Samstag Rad: 2 h 15 statt 2 h 45, dafür mit Anteilen Tempo – gleiche Last» (`V92.zielBericht`,
  `V66.zielZeilen`); ohne gespeicherte Woche nimmt der Bericht das Ergebnis des Umplanens. ↶ nimmt beides zurück; «Neu berechnen» speichert `zielAus` (Fingerabdruck der Eingaben,
  `V66.zielFp`) und plant ohne beides, bis sich die Eingaben ändern.
- **Wo:** `js/v66.js` (Kern, `V66.ZIEL`, `V66.dichtTeile`/`dichtMax`/`dichtAnwenden`, `V66.einheit` mit `dicht`/`zusatz`, `V66.stehtFuer`, umplanen und «Neu berechnen»),
  `js/v64-ui.js` (`K.ziel`, `K.w0vorZiel`; Vorschlag mit Zeit als Ziel), `js/v66-ui.js` (`ctx.ziel`, Bericht, `leerE`), `js/v78-ui.js` (Zyklus-Bereich ohne Verlängerungen),
  `js/v92.js` (`V92.liste` mit `dicht`/`zusatz`, `V92.zielBericht`), `tools/merge_daily.py` (optionale Felder `dicht`, `zusatz`, `zielAus` geprüft), `js/wissen.js` (1.38).
- Tests: neu `tests/test_v95.cjs` (14, Simulator und Rechentests, erfunden), `tests/test_tools.py` (+1), `tests/test_v80.cjs` B3 (am Sonntag darf eine zusätzliche lockere Einheit
  dazukommen, das Übrige bleibt), Version in `tests/test_v64.cjs`. Demo-Durchlauf mit Playwright (demo.html). `sw.js` Cache `notebook-v95-zeit-2026-11-23`.

## V9.7 · 22.11.2026 · Tag-Update: Belastung tagsüber aktuell (tag-update-1.0)
Silas' Wunsch vom 22.11.2026 (Widget aufs iPhone, Belastung soll tagsüber stimmen): bisher stand die Belastung bis zum Nacht-Update auf «offen».
- **Neuer Lauf «Tag-Update»** (`docs/anleitung/updates.md`): 13, 15, 17, 19 und 21 Uhr, nur lesend auf Garmin, ohne «Ampel», ohne Eingaben vom Handy. Spielt die Einheiten von heute
  ohne FIT-Sekundenwerte und die Tageswerte ein; das Nacht-Update ergänzt dieselben Einheiten danach (gleiche Garmin-ID, nichts doppelt).
- `tools/merge_daily.py`: `"lauf": "tag"` setzt den Stand «Tag-Update». `FK.aktivitaetenBis` (`js/formkurve.js`): beim Tag-Update gelten die Einheiten bis heute als eingespielt.
  Ring Belastung (`js/v55.js`): «Bisher heute: Tageslast …» statt «offen»; der Hinweis bei fehlenden Einheiten nennt «das nächste Update».
- Tests: `tests/test_tools.py` (+2: Tag-Update ohne FIT, danach Nacht-Update ohne Doppelung), `tests/test_formkurve.cjs` (+1).
- Noch offen aus demselben Auftrag (`claude/auftrag-widget.md` im Projekt): T2 Widget-Ansicht, T3 Bild im privaten Archiv, T4 Scriptable-Skript, T5 Food-Shortcut prüfen.
## V9.3.2 · 22.11.2026 · Woche wie Enduco: Bearbeiten-Woche, Griff ziehen, Feinschliff; eigene Markierung «nicht werten» (bearbeiten-1.1, kalender-4.2, woche-look-1.1, analyse-gesund-1.1)
Silas' Rückmeldung vom 22.11.2026 abends (18 Bilder Enduco neben der Seite, Aufnahme 23:06): «bearbeiten lässt sich die Woche nicht», «bei Enduco lässt sich der horizontale Balken
verwenden, um das Fenster nach oben oder unten zu ziehen», «ich habe einfach die Einheit bewertet», «ganz viel Sachen sind noch nicht gleich wie bei Enduco».
- **Bearbeiten (bearbeiten-1.1):** Folgt in der laufenden Woche kein Tag mehr (Sonntag), beginnt Bearbeiten mit der nächsten Woche (`V78.bearbeitenAb`) – vorher zeigte es am
  Sonntagabend die fast vergangene Woche, und «Woche einstellen» und ✨ bezogen sich auf sie (alles «Vergangen – nur lesen»). Kein Schloss mehr im Tageskopf (wie die Vorlage):
  «Tag sperren» steht im Tagesblatt hinter «…», ein gesperrter Tag zeigt das Schloss am Namen. ✨ fragt «Anpassen oder neu berechnen?»: «Anpassen» plant um (umplanen-1.1, ändert so
  wenig wie möglich), «Neu» (orange) rechnet die Woche neu aus dem Vorschlag (alles-neu-1.0 Stufe 2: nur Gesperrtes bleibt), mit Bericht und Folgewoche.
- **Griff ziehen (kalender-4.2):** Den Balken unter dem Raster nach unten ziehen zeigt mehr Wochen (1 → 2 → Monat), nach oben weniger (je 44 px eine Stufe); antippen wechselt wie
  bisher zwischen zwei Wochen und Monat. Liste und Zyklus teilen den Zustand; im Zyklus ändert der Griff nur das Raster. Die Monatsansicht als eigener Knopf entfällt (eine gespeicherte
  Wahl «Monat» öffnet die Liste; ohne `V78UI` bleibt die alte Monatsansicht).
- **Aussehen (woche-look-1.1):** «Heute» umrandet; keine Zeile «KW …» mehr. Zyklus-Raster wie die Vorlage: Zahlen mit Kreis (heute orange, gewählter Tag weiss, Tag antippbar), je
  Woche eine dunkle Pille ohne Umriss («mind.» dort als «≥»), darüber die Wochenzeile «Phase | Wochenart · Zeitraum». Fehler behoben: Zonen-Gruppen der Wochenkarte und Zyklus-Raster
  teilten die Klasse `k4-zg` (Panel im Panel) – jetzt `k4-zgp`. Absolvierte Aktivitäten in der Liste wie die geplanten (Dauer, km, TL mit Abstand; «absolviert» und «Passt zu» nur noch
  für Screenreader); keine Striche «von Hand» unter den Tageszahlen; Trenner «Nächste Woche» als graue Leiste mit Pfeilen; Griff der Bearbeiten-Leiste in der Mitte, ✕ ✓ rechts.
- **Analysen (analyse-gesund-1.1):** Es zählt auch die eigene Markierung – im Namen der Aktivität, in der Notiz der Uhr (Garmin) oder in «Nach dem Training»: «nicht werten» (auch
  «nicht zählen», «nicht repräsentativ» …) lässt diese Einheit weg; Krankheitszeichen (krank, Fieber, Infekt, Magen-Darm, Erbrechen …) gelten wie «krank» im Check-in – der Tag und
  die 3 Tage danach; «abgebrochen» im Namen und starke Magenbeschwerden in «Nach dem Training» lassen die Einheit weg (`FK.MARKE`, `FK.markierung`, Grund je Einheit wie bisher).
  `index.html` gibt die Einträge «Nach dem Training» der Seite mit. wissen-1.37.
- **Entscheid W4 «Zeit als Ziel»** (Silas: «das muss trainingstechnisch Sinn machen … falls das so Sinn macht, dann ja»): ja, in der Form des Auftrags – freie Zeit verlängert die
  längste lockere Einheit, höchstens bis zur Zeit des Tages und nur bis zur Obergrenze des Wochenkorridors, nie in Erholungs- und Rennwochen. Gebaut wird es in W4 (eigene Sitzung).
- Tests: `tests/test_v93.cjs` (+4), `tests/test_formkurve.cjs` (+1), Versionen in `tests/test_v78.cjs` und `tests/test_v64.cjs`. `sw.js` Cache `notebook-v932-woche-2026-11-22`.

## V9.3.1 · 22.11.2026 · Analysen ohne kranke oder untypische Einheiten (analyse-gesund-1.0)
Silas' Wunsch vom 22.11.2026: Einheiten, bei denen er krank war oder der Puls ungewöhnlich hoch ist, verfälschen Pace/Puls-Auswertungen und sollen nicht zählen.
- **Regel (eigene Festlegungen, `FK.GESUND`):** nicht repräsentativ ist eine Einheit an einem Tag mit Check-in «krank» (Krankheitszeichen) und an den 3 Tagen danach, oder an einem Morgen
  mit Ruhepuls mindestens 7 Schläge über dem Median der 28 Tage davor (mindestens 10 Morgenwerte). In der Lauf-Effizienz zusätzlich: Meter je Herzschlag mehr als 10 % unter (Puls
  ungewöhnlich hoch) oder über (Puls ungewöhnlich tief, oft der Sensor) dem Median der vergleichbaren Läufe der 8 Wochen davor (mindestens 4).
- **Wo:** `FK.laufVergleichbar` (laufvergleich-1.1: Grund «krank (Check-in)», «kurz nach Krankheit», «Ruhepuls am Morgen erhöht» – sichtbar im Explorer und bei jedem Lauf),
  `FK.laufEffizienz` (laufeffizienz-1.2: gezählt als «Puls ungewöhnlich hoch/tief», Liste `ungewoehnlich`), `FK.entwicklungPunkte`/`FK.entwicklung` (entwicklung-1.1: Puls bei 200 W
  bzw. 5:30/km ohne diese Tage, gezählt als «krank»), «Deine Reaktionen» (Rad-Effizienz, `js/v82.js`). Die Seite meldet ihre Daten nach dem Laden an (`FK.gesundheitSetzen`), der
  Grund hängt an der Einheit – auch in Teillisten. Notiz unter der Lauf-Effizienz nennt die neuen Gründe.
- Tests: `tests/test_formkurve.cjs` (+3; Versionen und Zählung der bestehenden Tests nachgeführt: der Lauf mit sehr tiefem Puls ist jetzt «Puls ungewöhnlich tief» statt Ausreisser),
  `tests/test_v64.cjs` (wissen-1.36). `sw.js` Cache `notebook-v931-analyse-gesund-2026-11-22`.

## V9.3 · 22.11.2026 · «Woche wie Enduco» Etappe W2: Aussehen (woche-look-1.0, kugel-1.0)
Auftrag `docs/auftrag-enduco-woche.md`, Etappe W2 (W2a und W2b in einer Sitzung) nach Silas' Enduco-Screenshots vom 22.11.2026. Neues Modul `js/v93.js` (`V93`, ohne DOM),
Test `tests/test_v93.cjs` (9 Tests). Nur Aussehen, keine Rechenlogik.
- **Raster:** sieben Spalten (die Wochenspalte mit dem Kalender-Symbol entfällt – der Zyklus bleibt über ◎ erreichbar); die Woche des gewählten Tags liegt in einer dunklen Pille;
  heute orange, gewählter Tag weiss mit schwarzer Zahl; je Tag eine Pille mit **weissen** Sportsymbolen (je Einheit eines, höchstens zwei) und je Einheit einer **Kugel**;
  vergangene Tage gefüllt, kommende mit Umriss; freier Tag = Kalender-✕ ohne Pille. Monat, Wochentage und Raster auf einem Panel (unten gerundet).
- **Kugel (kugel-1.0):** senkrechte Streifen je Zone des Hauptteils (Einfahren, Auslaufen und Pausen zählen nicht), links die höchste, Breite = Zeitanteil, mindestens 20 %,
  höchstens vier Streifen (`V93.kugel`, `V93.kugelStil`).
- **Liste:** Wochenleiste «Phase | Wochenart» mit Zeitraum (Stunden und TL ≈ stehen im Zyklus und in der Wochenkarte); Tageskopf «• Wochentag, 12. Nov.» (Punkt = gewählter Tag,
  heute orange), rechts die Zahl der Einträge ab zwei und ein kleiner weisser «…»-Knopf; Einheit mit Schloss und weissem Symbol vor dem Titel, darunter Dauer, Distanz ≈ und
  TL ≈ mit Abstand (ohne «Vorschlag» – die Quelle steht im Tagesblatt), rechts das Profil (120 pt, flacher abgestuft wie die Vorlage; vorher eine dünne Linie, weil die Höhe
  fehlte); «Kein Training» bzw. «Ruhetag» mit Kreis-Symbol.
- **Bearbeiten:** Kopf-Panel in zwei Spalten (locker · Z3–Z5 mit Verlauf und Strichmarke, Zonen als Gruppen Z1–Z5, TL ≈ gegen den Bereich, Status je Tag als Kurve mit grünem Band
  «üblich» 0,8–1,3); darunter Griff mit ✕ und ✓; Tageskopf mit Status und Mini-Balken (Füllung = Status ÷ 2,1); schwebend ✨ links, ↶ ↷ rechts (56 × 56, Radius 16).
- **Tagesblatt:** Titel mittig, Kennzahlen-Kachel Fitness · Ermüdung · Status (Form darunter), Zeilen mit Haarlinien, Sportart-Pille weiss.
- **Zustand eines Tages:** gesperrt = Schloss in der Pille und am Tagesnamen; von Hand gesetzt = Strich unter der Zahl im Raster und die gesetzte Zeit in Grau am Tageskopf
  (schlichte Fassung – die Screenshots zeigen keinen gesperrten oder von Hand verkürzten Tag in Leiste und Liste).
- **Farben:** Zonen auf die gemessenen Werte (Z1 #5445da, Z2 #5365f6/#82aff6, Z3 #5bbbd5/#88e6e7, Z4 #88e1a7, Z5 #f5c347/#d6533c; überall dieselbe Zone = dieselbe Farbe), dazu
  `--wk-…` für Seite, Panel, Pillen, Griff, Text, ✕, ✓, TL, Band (dunkel und hell). Neue Symbole `kalenderfrei`, `mond` (`js/v6.js`). `js/v59.js`: Blatt trägt `data-art`.
- **Bewusst nicht übernommen:** «54m» für Minuten (V6.6 Teil 0: nie «m» für Minuten), Enduco-Texte und -Symbole, Kartenbild und «52 %»-Abzeichen bei absolvierten Einheiten.
- `sw.js` Cache `notebook-v93-woche-look-2026-11-22`, `index.html`, `tests/sim/umgebung.cjs`, Demo nachgeführt; Playwright-Bilder (dunkel und hell, 390 × 844) ohne Fehler.

## V9.2.1 · 22.11.2026 · Folgewoche (umplanen-1.1)
Silas' Wunsch vom 22.11.2026 (nach V9.2): Ändert er die Zeit eines Tages, soll auch die Woche danach angepasst werden, «wenn es einen Einfluss hat».
- **Der Sonntag davor bindet den Montag:** `V66.verteilen` kennt den letzten Tag der Woche davor (`opt.vorher`). Steht dort eine harte Einheit an Land, ein
  Krafttraining oder eine Aktivität draussen ab 2 h, plant die Woche am Montag keine harte Einheit an Land (dieselben Regeln wie innerhalb der Woche:
  verfuegbarkeit-1.2, kraft-plan-1.1, aktivitaet-plan-1.0). `V66.vortagBindet`; `V64UI` liefert den Sonntag je Woche (zwischengespeichert wie die geplanten Läufe).
- **Folgewoche:** Nach jeder gespeicherten Änderung (auch ↶ und ✓ im Bearbeiten-Modus) wird die Woche danach neu geplant: gespeicherte Wochen über umplanen
  (Eigenes, Sperren, Streichungen bleiben), Wochen ohne Eigenes folgen von selbst; die Garmin-Aufträge ihrer Tage werden nachgeführt. Der Bericht nennt es
  («Nächste Woche: «…» Mo → Fr (harte Einheit am Sonntag davor)»), ↶ nimmt beides zurück.
- **Eigene Festlegung:** Fehlende Last wird nicht in die Folgewoche nachgeholt – die Wochenlast folgt weiter dem Aufbau (plan.md «Umplanen»).
- Tests: `tests/test_v92.cjs` (+3: Kern, Folgewoche automatisch mit ↶, gespeicherte Folgewoche mit gesperrtem Tag; 23 Tests), `tests/test_v64.cjs` (wissen-1.35).
- `sw.js` Cache `notebook-v921-folgewoche-2026-11-22`, Wissen 1.35.

## V9.2 · 22.11.2026 · «Woche wie Enduco» Etappe W1: Umplanen (umplanen-1.0, grenzen-1.0, woche-einstellen-1.0, fehlt-zeit-1.0)
Auftrag `docs/auftrag-enduco-woche.md` (neu im Repo), Etappe W1. Neue Module `js/v92.js` (`V92`: Bericht, Frage, Einträge von «Woche einstellen»), `js/v92-ui.js` (`V92UI`),
Test `tests/test_v92.cjs` (20 Tests, Abnahme 1–15). Versionen: `eigenplan-1.3`, `verfuegbarkeit-1.3`, `wissen-1.34`.
- **Jede Einstellung rechnet die ganze Woche neu:** Die Woche ist eine Funktion ihrer Eingaben (Vorschlag, Zeit und Sportarten je Tag, Festes). Neu `V66.aendern { art: "umplanen" }`:
  aus dem unverteilten Vorschlag, nicht aus dem gespeicherten Stand. Vergangene Tage, gesperrte Tage (auch Tage mit gesperrter Einheit) und – sobald heute schon trainiert wurde – heute
  bleiben; deine eigenen, geänderten, ersetzten und von Hand verschobenen Einheiten bleiben an ihrem Tag (Anker); Gelöschtes bleibt gestrichen (`E.gestrichen`). Gleiche Eingaben ergeben
  dieselbe Woche, egal in welcher Reihenfolge: Zeit auf 0 und wieder zurück gibt die Ausgangswoche (gekürzte Einheiten wachsen zurück). Wochen ohne Eigenes folgen wieder von selbst.
- **Die Last fliesst dorthin, wo Zeit ist:** auch auf Tage, die im Vorschlag frei waren; mehrere Einheiten an einem Tag, wenn es nicht anders geht. Einheiten, deren Tag fest ist
  (z. B. vorbei, aber noch nicht gemacht, weil sie verschoben waren), plant der Kern auf die übrigen Tage (`V66.verteilen` opt.`extra`).
- **Harte Grenzen (grenzen-1.0):** Die Zeit eines Tages – Standard des Wochentags oder von Hand gesetzt – überschreitet die Seite nie: Planer, automatischer Krafttrainings-Tag (`js/v76.js`:
  nur Tage, an denen das Krafttraining mit dem Festen in die Zeit passt, nie an einem von Hand gesetzten Tag mit gewählten Sportarten), Coach (`js/v83.js`: Tauschen und Nachholen ohne die
  5 min Toleranz, Rad statt Laufen nie über die Zeit), «Ausgleichen». Ampel-Ersatz geprüft (gleiche Sportart, nie länger – unverändert). Über der Zeit steht nur, was du selbst fest
  gesetzt hast, mit Meldung («Mittwoch: 30 min mehr geplant als verfügbar (deine eigene Einheit)»).
- **Geht es nicht auf, fragt die Seite (fehlt-zeit-1.0):** «Die Woche geht nicht auf: Es fehlen … Darf an einem Tag mehr trainiert werden?» – je Tag das kleinste nötige Mehr
  (mit dem Planer durchgerechnet, 5-min-Schritte, nie mehr als das Fehlende), bei mehr als 1 h auch auf zwei Tage verteilt. «Ja» setzt die Zeit wie am Regler (von Hand), «Nein» lässt
  alles; die Frage kommt erst nach deiner nächsten Änderung wieder. Nur nach eigenen Änderungen (Tagesblatt schliessen, «Woche einstellen», ✓, ✨), nie beim Öffnen, nie in der
  Rennwoche, nie für vergangene Wochen, im Bearbeiten-Modus erst mit ✓.
- **«Woche einstellen» (woche-einstellen-1.0):** ein Blatt für Zeiten (0 = kein Training bis 5 h, ganz rechts offen), Sportarten und Sperren aller Tage, mit Zustand je Tag (Standard ·
  von Hand · gesperrt), «Zurück auf Standard» und «nur diese Woche · jede Woche so». Ersetzt «Trainingsverfügbarkeit der ganzen Woche» (Tagesblatt, Zyklus, Planeinstellungen, ✨,
  Woche bearbeiten). «Jede Woche so» plant auch die späteren gespeicherten Wochen neu.
- **Bearbeiten-Modus:** Zeiten und Sportarten gehen jetzt auch im Entwurf (Tagesblatt und «Woche einstellen»): Überlagerung der Verfügbarkeit (`V78.entwurf`: `vfSetzen`, `vf`), mit ✓
  zusammen mit der Woche gespeichert, mit ✕ verworfen, ↶/↷ Schritt für Schritt. Die Woche rechnet nach jeder Änderung live; die fehlende Zeit steht in der Wochenkarte.
- **Bericht oben im Kalender** (bleibt bis zum Wegwischen): was sich geändert hat (mit Grund), Wochenlast vorher → nachher (TL ≈, Stunden), was fehlt («Mehr Zeit erlauben …»),
  ↶ Rückgängig (Woche **und** Verfügbarkeit, solange die Seite nicht neu geladen wurde), Details, «Ausgleichen» bei gestrichenen Einheiten unter dem Wochenbereich. Im Tagesblatt
  dieselbe Meldung unter der Verfügbarkeit.
- **Garmin:** Nach jedem Umplanen werden die offenen Aufträge aller sieben Tage nachgeführt; eine gewählte Einheit bleibt gewählt – mit ihrem Modus auch an ihrem neuen Tag. Unveränderte
  Aufträge bleiben, heute nie. Steht eine gesendete Einheit von heute nicht mehr im Plan: «Auf der Uhr steht noch …».
- **Stufen:** 1 «Woche anpassen» (= umplanen, läuft bei jeder Einstellung von selbst), 2 «Neu berechnen» (vergisst Anker und Streichungen; jetzt über denselben Kern – eine Einheit, deren Tag
  schon vorbei war, geht nicht mehr verloren), 3 «Alles neu verteilen» (auch Sperren weg; deine Zeiten bleiben). «Nur speichern» entfällt. «Woche leeren» merkt die Einheiten als gestrichen.
- **Datenformat (nur optionale Felder):** `gestrichen` [{ vorlage, date }] je Woche, `anker` und `statt` je Einheit, `verteilung.fehlt` / `verteilung.frage`; geprüft in
  `tools/merge_daily.py` (`planwoche_pruefen`, Test in `tests/test_tools.py`).
- **Umgeschriebene Tests (nichts gelöscht):** `tests/test_v66.cjs` (Version eigenplan-1.3; «anpassen» meldet jetzt `art: "umplanen"`), `tests/test_v74.cjs` (Version), `tests/test_v911.cjs`
  Test 4 («nur teilweise gespeichert» entsteht nicht mehr – jetzt: Hinzufügen hält die Woche ganz fest, Verfügbarkeit plant gleich neu), `tests/test_v64.cjs` (wissen-1.34).
- `sw.js` Cache `notebook-v92-umplanen-2026-11-22`, `tests/sim/umgebung.cjs`, `index.html` (Module, `#kal-bericht`), `js/v59.js` (`V59.nachSchliessen`), Demo nachgeführt.
- Demo im Browser durchgespielt (Playwright, CDN-Stub, 390 × 844): Dienstag Zeit 0 im Tagesblatt → Woche neu, Bericht oben, «Woche einstellen», ↶ gibt die Ausgangswoche – ohne Fehler.
- Alle Node-Tests und `tests/test_tools.py` bestanden. Leck-Prüfung: der datenunabhängige Teil (E-Mail-Adressen) bestanden; mit echten Daten konnte sie ohne
  `SPUREN_PW` nicht laufen – es wurden keine echten Werte eingefügt, Zahlen aus den Aufnahmen sind im Auftrag durch erfundene ersetzt.

## V9.1 Etappe 1 · 20.11.2026 · Geplant und absolviert als eine Einheit (zusammen-1.0)
Auftrag V9 (`docs/auftrag-v9.md`), Etappe 1. Neues Modul `js/v91.js` (`V91`, Version `zusammen-1.0`), Test `tests/test_v91.cjs` (10 Tests).
- **Eine Zuordnung für alle Stellen:** `V91.zuordnen(plan, akt, {sportVon})` ordnet absolvierte Aktivitäten den geplanten Einheiten desselben Tages und derselben
  Sportart zu (kleinster Dauerunterschied zuerst, jede Einheit und jede Aktivität nur einmal). Dieselbe Zuordnung nutzen Heute, Liste, Tagesblatt, Wochenansicht
  und die Einheit-Seite (vorher stand die «erste Einheit gleicher Sportart» an sieben Stellen einzeln im Code).
- **Kalender, Tagesblatt, Heute, Liste:** Eine absolvierte Aktivität, die zu einer geplanten Einheit passt, erscheint nur noch einmal (Aktivitätsname, Haken, «Passt zu:
  <Einheit> (Mein Plan)»). Nicht erledigte Einheiten bleiben sichtbar. Im Bearbeiten-Modus der Liste bleiben alle Einheiten sichtbar.
- **Aktivitäts-Seite:** «Passt zu: <Einheit> (Mein Plan)» mit Vergleich geplant gegen absolviert (Dauer, TL ≈); ohne passende Einheit «Vorschlag der Seite wäre: …»
  (Wochenvorschlag ohne deine Änderungen) bzw. ein Hinweis, dass nichts Passendes geplant war.
- **Heute-Begrüssung:** zählt nur offene Einheiten; am Abend «Heute ist alles erledigt.», dazwischen «Heute steht noch …». Die Ampel-Empfehlung entfällt, wenn alles erledigt ist.
- Monatspunkte (Kalender-Monat), `js/v6.js`, `js/v7.js`, `js/v83.js` bleiben bewusst bei ihrer eigenen Zählung (Summen, keine Doppeleinträge).
- `sw.js`: v91.js im Shell, Cache `notebook-v91-zusammen-2026-11-20`; `tests/sim/umgebung.cjs` und Demo (`demo.html`) nachgeführt.
- Alle Node-Tests und `tests/test_tools.py` bestanden. Leck-Prüfung mit echten Daten konnte ohne `SPUREN_PW` nicht laufen; es wurden keine echten Werte eingefügt.
- **Nachtrag alles-neu-1.0 (Silas 20.11.2026):** Neue Wahl «Alles neu verteilen» (nach der Verfügbarkeit und unter «Woche bearbeiten»): wie «Neu berechnen», gibt aber auch
  gesperrte Tage und Einheiten ab heute frei (zweites Antippen nötig). «Woche anpassen» verschiebt weiter nur, was nicht zur Verfügbarkeit passt (bewusst); passt alles, steht
  jetzt «Es musste nichts verschoben werden». Test in `tests/test_v66.cjs`.
- **Nachtrag kalender-direkt-1.0 / anpassen-automatisch-1.0 (Silas 22.11.2026, Vergleich mit Enduco anhand deiner Bildschirmaufnahmen):**
  - *Nach einer Änderung gleich in den Kalender (kalender-direkt-1.0):* Wer in der Liste eine Einheit hinzufügt (Vorlage, Bibliothek, eigene Aktivität, Aktivität draussen),
    ihre Dauer ändert oder sie löscht, landet danach wieder in der Kalender-Liste an diesem Tag (`V66UI.nachAenderung`; vorher blieb ein Blatt offen oder man stand am
    alten Ort). Gilt im Tagesblatt wie auf der Einheit-Seite («Löschen»). Verfügbarkeit ändern bleibt bewusst im Tagesblatt (Regler, Sportarten-Auswahl bleibt offen).
  - *Verfügbarkeit eines Tages ändert den Plan gleich (anpassen-automatisch-1.0):* `V66UI.vfFolgen` ruft nach dem Speichern der Tages-Verfügbarkeit «Woche anpassen» selbst
    auf, wenn die Woche bearbeitet ist (ganz festgehalten **oder** nur teilweise gespeichert – so entsteht sie, wenn man ohne Verfügbarkeit eine Einheit hinzufügt, sie blieb
    bisher beim unverteilten Vorschlag). Verschoben oder gekürzt wird nur, was nicht mehr passt; gesperrte Tage, Tests, eigene Einheiten und vergangene Tage bleiben.
    Das Tagesblatt meldet, was sich geändert hat («Woche angepasst: …»), bzw. «Es musste nichts verschoben werden»; Wochen, die der Verfügbarkeit von selbst folgen,
    zeigen ihre Verteilung. «Neu verteilen …» öffnet die bekannte Wahl (Woche anpassen, Neu berechnen, Alles neu verteilen).
  - *Bewusst nicht übernommen:* Hat ein Tag mehr Zeit als geplant, bleibt die Wochenlast, wie sie im Plan steht (die Verfügbarkeit ist eine Obergrenze); das Blatt weist darauf hin
    («Du hast … mehr Zeit als geplant») und verweist auf «Training hinzufügen». Enduco verlängert dann die Einheit – offener Punkt 135.
  - Test `tests/test_v911.cjs` (4 Tests, Simulator); Ablauf zusätzlich im Demo mit einem Browser durchgespielt (Einheit hinzufügen → Kalender; Verfügbarkeit ändern → Plan und
    Meldung; Löschen → Kalender). Leck-Prüfung mit echten Daten konnte ohne `SPUREN_PW` nicht laufen; es wurden keine echten Werte eingefügt.
- Offen: Entwurf «Heute entrümpeln» (Mockup 390 px) wartet auf deine Freigabe, gebaut ist noch nichts.

## V9.0 Etappe 0 · 20.11.2026 · Anleitung gekürzt (anleitung-kurz-1.0)
Auftrag V9 (`docs/auftrag-v9.md`), Etappe 0: Keine Verhaltensänderung an der Seite, reine Reorganisation der Dokumentation.
- `CLAUDE.md` (170 kB) aufgeteilt: kurzer Kern (~7 kB, Dateien im Überblick, Prüfen vor dem Push, Datenschutz, Verweistabelle) + neun Themen-Dateien
  unter `docs/anleitung/*.md` (dateien, updates, garmin, plan, karte-routen, laktat, bedienung-design, entwicklung, technik) mit dem vollständigen,
  unveränderten Inhalt der bisherigen Abschnitte.
- `CHANGELOG.md` (157 kB) aufgeteilt: alles vor V7.0 nach `docs/changelog-alt.md` (unverändert), dieser Datei bleiben V7.0 und neuer.
- Vorher/nachher-Abgleich aller Versionskennungen (z. B. `last-2.1`) und zeilenweiser Vergleich des Fliesstexts: keine Regel und keine Freigabe
  verloren (`docs/versionsliste-v9.0.md`). `docs/offen-nach-v55.md` nachgeführt (Punkte 131–132).
- Alle Node-Tests (27) und `tests/test_tools.py` weiterhin bestanden (keine Codeänderung); Leck-Prüfung mit echten Daten konnte in dieser Sitzung
  ohne `SPUREN_PW` nicht laufen – nur bestehender, bereits geprüfter Text verschoben, keine neuen Werte eingefügt.

## V8.5 · 19.11.2026 · Modell «Automatisch» (automatisch-1.0), verteilung-1.1, wissen-1.33
- **Neues Modell «Automatisch (individuell)»** unter Plan → Trainingsmodell: startet wie «kombiniert» und entscheidet je Woche Verteilung und Zahl harter Einheiten an Land aus Phase,
  Zeit, deiner Verträglichkeit und Ermüdung – jede Wahl mit Grund. Solange ein anderes Modell gewählt ist, zeigt die Seite, was «Automatisch» entscheiden würde.
- Weniger harte Einheiten (der harte Lauf wird locker, das Rad bleibt) nach einer Woche mit mindestens 3 Tagen «vorsichtig», bei sehr hohem Trainingsstatus, wenn deine Daten zeigen,
  dass so viele harte Einheiten schlechter vertragen wurden, oder unter 5 Stunden. Pyramidal statt polarisiert nur, wenn deine Daten das klar und unabhängig von den Blockgrenzen zeigen.
  Nie mehr als die Vorlage: gute Erholung allein macht nichts härter (Test C über mehrere Wochen).
- **verteilung-1.1** («Deine Reaktionen»): ein Zusammenhang zwischen Verteilung und Effizienz gilt erst als klar, wenn ihn mindestens 3 der 4 Einteilungen der 4-Wochen-Blöcke zeigen.

## V8.4.1 Teil 3 · 18.11.2026 · Nur Rad oder nur Laufen (sportart-1.0), wissen-1.32
- **Sportart wählbar:** Planeinstellungen → Allgemein → Sportart: Triathlon (wie bisher), «Nur Rad» oder «Nur Laufen». Gilt ab der nächsten Woche.
- Mit nur einer Sportart: Wochenstunden aus deinem Training in dieser Sportart, eigene Wochenvorlage (Mo frei, Di Schlüssel, Do zweite Schlüsseleinheit ab 6 h Rad bzw. 4,5 h Laufen,
  lange Einheit am Samstag bzw. Sonntag, sonst locker), Tests nur für diese Sportart, kein Schwimmkurs; die Planeinstellungen zeigen nur ihre Seiten.
- Rennen: Marathon und Halbmarathon haben ihre Streckenlänge.

## V8.4.1 Teil 2 · 18.11.2026 · Lauf-ABC statt Mobility (lauf-abc-1.0), wissen-1.31
- **Lauf-ABC in jedem harten Lauf:** nach 10 min Einlaufen die Lauf-ABC aus deinen Enduco-Einheiten – vor VO2max-Läufen die Koordination (Hohe Knie, A-Skip, Anfersen …),
  vor Tempo- und Schwellenläufen die Beweglichkeit. Auf der Einheit-Seite als eigener Schritt mit allen Übungen, auf der Uhr als Einlauf-Schritt mit den Übungen im Text.
  Die Einheit bleibt gleich lang (Auslaufen kürzer).
- **Mobility** ist bei «Training hinzufügen» und «Eigene Aktivität» weg.
- Die Lauf-ABC kommt nicht über Garmin: In keinem der Enduco-Workouts aus Garmin steht eine; die Übungen stammen aus deinen Bildschirmfotos (Namen und Sätze wie dort, Texte eigen).

## V8.4.1 · 18.11.2026 · Ältere Browser (kompat-1.0)
- **Älterer Mac:** Die Seite lief in älteren Safari-Versionen nicht mehr (logische Zuweisung «||=» erst ab Safari 14, «inset» erst ab 14.1, gzip-Entpacken erst ab 16.4).
  Neu lädt `js/kompat.js` vor allem anderen: Ersatz für `at`, `Object.hasOwn` und `Blob.arrayBuffer`, ein eigener gzip-Dekoder für Explorer und Eingang
  (geprüft gegen zlib und an echten Reihen) und ein klarer Hinweis, wenn der Browser zu alt ist oder beim Start ein Fehler auftritt.
- Seite und Module nutzen nur noch Syntax bis ES2020 (Safari 13.1); CSS ohne «inset», «dvh» mit «vh» davor. `tests/test_kompat.cjs` prüft das bei jedem Push.

## V8.4 Teil 4 · 18.11.2026 · Abwechslung (abwechslung-1.0), wissen-1.30
- **Gleicher Reiz, andere Form:** Die Schlüsseleinheiten wechseln von Woche zu Woche die Form – Rad VO2max 30/15 · 4 × 5 min · 40/20, Laufen 4 × 4 · 5 × 3 min · 30/30,
  Schwelle 3 × 15 · 4 × 10 · 3 × 12 min, Tempo 2 × 20 · 3 × 15 min bzw. 3 × 10 · 2 × 15 · 4 × 8 min, Schwimmen CSS über 100 · 200 · 300 m (`V64.FAMILIEN`, `V64.formFuer`).
- **Vergleichseinheit:** Jede dritte Woche kommt die erste Form gleich wieder (fest ab der Woche vom 5.1.2026), damit sich Puls und Leistung über die Wochen vergleichen lassen;
  die Einheit-Seite sagt, ob es die Vergleichseinheit oder eine andere Form ist. Die Schwelle mit Laktat (norwegisch) bleibt gleich.
- Nur im Wochenvorschlag (`V64.woche` mit `abwechslung`, auf der Seite immer an); gespeicherte Wochen behalten ihre Einheiten. Varianten erben Stufe und Ersatz (intensitaet-1.1),
  Vorlagen in `js/v66.js`, Schwimm-Hauptserie über 200/300 m in `js/schwimmen.js` (`SW.cssStrecke`, `o.css_m`).
- Tests: `tests/test_v64.cjs` (+1), `tests/test_v72.cjs` (+1), Szenario F2 in `tests/test_v80.cjs` ist jetzt ein normaler Test; Wissen Kapitel «intervalle».

## V8.4 Teil 3 · 18.11.2026 · Coach 1.1 (tagescoach-1.1)
- **Ausgefallen:** Eine Schlüsseleinheit von gestern ohne Aktivität schlägt der Coach an Stelle einer lockeren an einem der nächsten Tage vor – auch in der nächsten Woche,
  nie in eine Erholungs-, Taper- oder Rennwoche.
- **Verlängern:** Fehlen in der Woche bisher Minuten, darf eine lockere oder lange Einheit länger werden – nie über deine Zeit an jenem Tag, die längste Einheit der Phase
  und beim Laufen die Aufbau-Grenze. Die Woche bleibt bei Mein Plan.
- **Schmerzen an Beinen oder Füssen** im Check-in bremsen die Laufkilometer (leicht: locker und kürzer, deutlich: weglassen oder Rad statt Laufen).
- **Über die Woche hinaus:** Tauschen und Nachholen dürfen die nächste Woche ändern; gespeichert wird erst, wenn es in beiden Wochen geht.
- Tests: `tests/test_v83.cjs` (+4), Szenarien I1 und I2 in `tests/test_v80.cjs`; Wissen Kapitel «coach».

## V8.4 Teil 1 · 18.11.2026 · Strengere Ampel (readiness-3.0), Nachtwerte (nacht-1.0), Verpflegung kurz (verpflegung-2.0), wissen-1.29
- **Ampel zählt die einzelne Nacht:** Erholung der Nacht (HRV und Ruhepuls dieser Nacht gegen deine 60 Tage) unter 34 % ist ein Warnzeichen, «bereit» gibt es erst ab 50 %.
  Mit deinen Daten geprüft: an Tagen, die bisher «ok» waren, deren Nacht aber tief lag, kostete die gleiche Leistung mehr Puls. Die Kachel auf Heute zeigt die Erholung in %.
- **Atemfrequenz und Hauttemperatur** aus Garmin (jede Nacht neu geholt): je ein mögliches Krankheitszeichen, sobald 14 Nächte beisammen sind; SpO2 und Schlafbedarf werden gespeichert.
- **Verpflegung kurz und bündig:** nur noch g/h und Menge, dazu je eine Zeile vorher und nachher, wenn sie etwas ändert. Welche Produkte du nimmst, entscheidest du; «Anpassen» mit g/h,
  «Diesmal ohne» und deiner Stufe ab 2,5 h.
- Wissen: Kapitel «erholung» (Kiviniemi et al. 2007) und «verpflegung» nachgeführt.
- Tests: `tests/test_formkurve.cjs` (+2), `tests/test_verpflegung.cjs` (neu gefasst), `tests/test_tools.py` (+1), Szenarien A3/A4 und C2 in `tests/test_v80.cjs` an die strengere Ampel angepasst.

## V8.3 · 18.11.2026 · Täglicher Coach (Masterprompt V8, Etappe V8.3), ampel-plan-1.2, basis-1.2, wissen-1.28
- **Karte «Coach» auf Heute** und Vorschläge im Tagesblatt: Der Coach prüft heute und die nächsten Tage nach dem Morgen-Update, dem Check-in, jeder neuen Einheit und wenn
  sich deine Zeit ändert, und schlägt vor – mit Grund, Annehmen, Ablehnen und Rückgängig (tagescoach-1.0). Er ändert nie selbst etwas.
- **Ein einzelner Morgen deutlich daneben** (HRV tiefer und Ruhepuls höher als in den 7 Tagen davor, gemessen an deiner täglichen Schwankung), solange die Ampel noch nicht
  reagiert: harte Einheit heute oder morgen tauschen oder locker.
- **Härter als geplant** (Last ≥ 1,3 × TL ≈ und +15, oder hart statt locker): die harte Einheit an Land am Tag danach tauschen oder locker – mit dem Hinweis aus «Deine Reaktionen».
- **Weniger Zeit an einem Tag:** Kurzfassung derselben Sportart statt Verschieben (keine zwei langen Einheiten an einem Tag).
- **Nachholen der Ampel nur noch als Vorschlag** (ampel-plan-1.2): die gelockerte Schlüsseleinheit kommt erst in Mein Plan, wenn du annimmst.
- **Fehlende Garmin-Daten zählen nicht als Ruhetage** (basis-1.2): die Basis-Fitness gilt vom letzten Tag mit Daten.
- Probelauf bis 30.11.2026 (Enduco-Stichtag, `config.enduco_bis`); vom Coach geänderte Einheiten tragen «Coach».
- Mein Plan: Änderung «ersetzen» (gleiche Kennung), mehrere Änderungen auf einmal speichern, Zurückholen mit derselben Kennung.
- Tests: `tests/test_v83.cjs` (10), Szenarien A3, B3, D3, E2, H2 in `tests/test_v80.cjs` sind jetzt normale Tests, `tests/test_v74.cjs` und `tests/test_v75.cjs` nachgeführt,
  `tests/test_tools.py` (+2).

## V8.2 · 18.11.2026 · Persönliche Reaktionen (Masterprompt V8, Etappe V8.2), wissen-1.27
- **Neue Ansicht «Deine Reaktionen»** unter Analyse (Karte auf dem Analyse-Start, Link `#reaktionen`). Nur beschreibend; der Plan ändert sich dadurch nicht.
- **Erholung nach harten Einheiten** (erholung-nach-1.0): HRV und Ruhepuls an den drei Morgen nach harten Rad- und Laufeinheiten (ab 5 min über LT2 oder 20 min über LT1)
  gegen den Schnitt der 7 Morgen davor, dazu Puls bei gleicher Leistung – verglichen mit derselben Rechnung nach ruhigen Tagen. Gruppen: alle harten, Rad, Laufen, lange
  Einheiten. Deutlich erst mit 90-%-Intervall ohne 0 und mindestens der täglichen Schwankung (halbe Standardabweichung); je Gruppe und Vergleich mindestens 6 Fälle.
  Eingeteilt mit den Pulsgrenzen des aktuellen Zonenprofils für die ganzen zwei Jahre (Garmins Pulszonen zählten zu viel lockeres Training als mittel).
- **Was du bisher verträgst** (vertraeglich-1.0): Wochen nach Zahl harter Einheiten, Wochenstunden und Lauf-km gegen Ruhepuls und HRV an den ersten drei Morgen der Woche
  danach. Bezug sind die üblichen Wochen (Median); weniger als üblich wird nicht beurteilt (oft Ferien oder Krankheit). Je Gruppe mindestens 4 Wochen.
- **Verteilung und Entwicklung** (verteilung-1.0): locker/mittel/hart je 4-Wochen-Block gegen die Effizienz im Block danach (Rad: Leistung je Pulsschlag in gleichmässigen
  Fahrten je System, Laufen: Meter je Pulsschlag in vergleichbaren Läufen); Rangkorrelation mit Intervall ab 8 Block-Paaren, «Zusammenhang, keine Ursache».
- **Blockbilanz** (blockbilanz-1.0): je vier Wochen, endend mit den Erholungswochen der Saison – Stunden, harte Einheiten, Verteilung, Fitness, Ruhepuls und HRV, Effizienz,
  Tests und ein Satz gegenüber dem Block davor.
- Bootstrap ohne Sortieren je Ziehung (gleiche Daten, gleiches Ergebnis); die Karten erscheinen nacheinander, die Seite bleibt bedienbar.
- Wissen «reaktionen» (wissen-1.27): Hecksteden et al. 2015, Stanley et al. 2013, Plews et al. 2013; Grenzen und Mindestzahlen als eigene Festlegungen gekennzeichnet.
- Tests: `tests/test_v82.cjs` (10, erfundene Wochen mit bekannter Reaktion).

## V8.1.2 · 18.11.2026 · Verpflegung nur mit deinen Produktgruppen (verpflegung-1.1), wissen-1.26
- Ohne eigene Auswahl nimmt die Empfehlung nur deine Gruppen: Gels, Fruchtgummi (neu, z. B. Haribo), Kohlenhydrat-Getränke, Hafer-Riegel, Hafer-Getränk (neu, z. B.
  Instant Oats), Whey und Bananen. Apfel, Honig und andere eigene Lebensmittel nur, wenn du sie selbst auswählst; das Blatt zeigt sie erst unter «Alle Lebensmittel».
- Hafer-Getränk als Beispiel für die Mahlzeit vorher und mit Menge beim raschen Auffüllen (nur wenn die nächste harte oder lange Einheit in weniger als 8 h kommt).
- Fruchtgummi unterwegs nach Getränk und Gel, auf Wanderung, Skitour und Langlauf nach dem Riegel; beim Laufen weiter nur Gels.
- Einfacher: höchstens zwei Produktarten je Einheit, Banane unterwegs höchstens 200 g. Draussen (Wanderung, Skitour, Langlauf) zuerst Riegel, höchstens 30 g/h in Z1
  und 45 g/h in Z2; Skitour und Langlauf werden jetzt als draussen erkannt (vorher wie Rad behandelt).
- Wissen «verpflegung»: was du genommen hast, trägst du über Claude ins Garmin-Ernährungsprotokoll ein (Uhrzeit während der Einheit) oder als Notiz an der Aktivität.

## V8.1.1 · 18.11.2026 · Verpflegung je Einheit (verpflegung-1.0), nachher-1.1, wissen-1.26
- **Verpflegung je Einheit** (verpflegung-1.0, Silas' Wunsch vom 18.11.2026): auf der Einheit-Seite ein Abschnitt «Verpflegung» mit vorher · während · nachher –
  Zeitplan entlang der Schritte (nie in harten Abschnitten), Kohlenhydrate pro Stunde, Natrium, Packliste; auf Heute eine Zeile unter der Einheit des Tages. Grundlage sind
  deine eigenen Lebensmittel aus Garmin Connect (das Nacht-Update holt sie mit `get_custom_foods`) und die Fueling-Vorlagen; Nährwerte nur wie eingetragen.
- **Produkte für die Verpflegung** (Blatt, auch aus dem Abschnitt): je Produkt unterwegs / vorher / nachher und «Glukose + Fruktose» (erst dann mehr als 60 g/h),
  dazu deine Stufe ab 2,5 h (Standard 60 g/h). Gespeichert als Planeinstellung «pe-verpflegung» (Listen `davor`/`danach`, weil `vorher` dort schon belegt ist).
- **Verpflegung anpassen** je Einheit (g/h, nur Gels, Getränk zuerst, feste Nahrung zuerst, diesmal ohne) – Eingabe «verpflegung» → `plan_verpflegung`.
- **Nach dem Training** (nachher-1.1): ab 60 min (nicht Schwimmen, nicht Krafttraining) Magen und Energie gegen Ende; daraus mit dem Fueling-Protokoll der Abgleich geplant
  gegen genommen und der Vorschlag fürs Darmtraining.
- Wissen «verpflegung» (wissen-1.26): Thomas et al. 2016, Jäger et al. 2017; eigene Festlegungen gekennzeichnet.
- Ausgewählte Chips mit `aria-checked` sind jetzt sichtbar markiert (betraf auch «Nach dem Training» und die Schmerz-Frage im Check-in).
- Tests: `tests/test_verpflegung.cjs` (13), `tests/test_v81.cjs` (+1), `tests/test_tools.py` (+6).

## V8.1 · 18.11.2026 · Daten zusammenführen (Masterprompt V8, Etappe V8.1): Nach dem Training, Puls zur Leistung, TL ≈ wie gemessen, Anstieg der Belastung, wissen-1.25
- **Nach dem Training** (nachher-1.0): unter jeder erledigten Aktivität auf Heute und im Tagesblatt eine Zeile, die ein Blatt öffnet – Anstrengung (RPE 1–10), Gefühl in
  fünf Stufen wie auf der Uhr, leichter / wie erwartet / schwerer, bei Intervallen «alle / nicht alle / keine», Notiz. Was du auf der Uhr schon eingegeben hast (Garmins
  Selbsteinschätzung), holt das Nacht-Update und die Seite schlägt es vor; deine Eingabe gilt. Gespeichert in der Liste «rpe» über «Direkt speichern».
- **Puls zur Leistung** (hf-leistung-1.0) im Blatt: Puls bei gleicher Leistung bzw. gleichem Tempo gegen deine Basis – gleichmässige 10-min-Blöcke derselben Art (60 Tage)
  oder Abschnitte eines Workouts mit gleicher Leistung ±5 % und ähnlicher Dauer (90 Tage), nie das Mittel der ganzen Einheit. Zusammen mit «schwerer als erwartet» ein Satz
  zur Einheit; eine Einheit allein ändert den Plan nie.
- **Abweichung je Einheit** (last-abweichung-1.0): gemessene Last neben TL ≈ der geplanten Einheit, «mehr» bzw. «weniger als geplant» ab 1,3× (+15) bzw. 0,7× (−15).
  Abnahmetest D2 ist jetzt ein normaler Test.
- **TL ≈ wie gemessen** (tl-plan-1.1, Befunde 1–2 und 7 der Prüfung V8.0): geplante Last mit denselben Bezugsgrössen wie die absolvierte – Rad drinnen mit der LT2 der
  Rolle, draussen nach Puls (bzw. LT2 für draussen), Laufen nach Puls, Schwimmen mit der Last pro Bewegungsstunde deiner Schwimmeinheiten (die CSS gibt nur noch die
  Distanz). An deinen Daten liegen geplante und absolvierte Grundlage jetzt nahe beieinander (vorher war geplant deutlich leichter); die Naht der Fitness-Vorschau
  nach drei Wochen ist damit fast weg.
- **Anstieg der Belastung** (anstieg-1.0): Karte unter Analyse → Belastung und Erholung – langfristig (Fitness gegen vor vier Wochen), aktuell (Ermüdung ÷ Fitness) und
  geplant (Mein Plan, drei Wochen); über 1,5 «nimmt zu schnell zu». Fitness, Ermüdung, Last und Ampel bleiben getrennte Zahlen (Befund 3).
- **Check-in** (befinden-2.1): fünfte Frage «Motivation» und Schmerzen (keine / leicht / deutlich, mit Ort); Ampel readiness-2.3: Motivation tief und leichte Schmerzen
  sind schwache, deutliche Schmerzen ein starkes Zeichen, mit Empfehlung je Ort. Hinweis auf Heute, solange Eingaben nur auf dem Gerät liegen (Befund 15).
- **Harte Tage** (verfuegbarkeit-1.2, kraft-plan-1.2, Befund 10): harte Rad- und Laufeinheiten nie an zwei Tagen hintereinander; geht es nicht, meldet es die Woche.
- Gefühl-Kalibrierung ohne Krafttraining (Befund 14). Fitness-Karte: Krafttraining zählt nicht (Text nachgeführt).

## V8.0 · 18.11.2026 · Prüfung aller Modelle und Szenario-Tests A–H (Masterprompt V8, Etappe V8.0)
- **Simulator** (`tests/sim/`): lädt die echten Module der Seite ohne Browser und spielt Woche für Woche durch – Morgenwerte, Check-in, Ampel, Plan des Tages,
  Ausführung durch einen erfundenen Athleten. **Abnahmetests A–H** (`tests/test_v80.cjs`) über mehrere Wochen und ein Lauf über acht Wochen mit Kraft, langen
  Tagen, Krankheit, Lücken und Sperren: 20 Prüfungen erfüllt, 8 offen als «todo» mit der Etappe, die sie bringt (V8.1, V8.3, V8.4, V8.6).
- **Prüfung mit echten Daten** (`tools/pruefung_v8.cjs`, Zahlen nur im Chat): Befunde zu Bezugsgrössen (zwei LT2 für die Rad-Last, geplante Last unter der
  absolvierten), zwei Lastverhältnissen, Ampel (einzelner schlechter Morgen, Nachlauf des 7-Tage-Schnitts), fehlenden Daten, Fitness voraus und Wochensummen –
  Bericht in `docs/AUDIT_V8.md`.
- **Behoben:** Wochenkopf der Kalender-Liste und Wochenband im Monat rechnen wie die Wochenauswertung – Stunden nur Schwimmen, Rad, Laufen als Bewegungszeit,
  TL ohne Krafttraining, Mein Plan ohne Kraft und Mobility (bis V7.10: Timer-Zeit bzw. alle Sportarten und Kraft).
- Mobil: alle 22 Ansichten der Demo bei 390 px ohne Überlaufen; Datenschutz-Prüfungen bestanden.

## V7.10 · 18.11.2026 · Tagesblatt wie die Vorlage (tagesblatt-2.0), eigene Aktivität nach RPE (eigene-aktivitaet-1.0), wissen-1.23
- **Tagesblatt** (Etappe 4, Teil 3): oben Fitness, Ermüdung, Status und Form mit der Veränderung zum Vortag, die Erklärung hinter «i»; die Einheiten wie im Kalender
  (mit Mini-Profil); Zeilen «Training hinzufügen ›» und «Eigene Aktivität planen ›»; die Verfügbarkeit des Tages direkt im Blatt – Sportarten antippen, Zeit mit dem
  Regler (0–8 h, ganz rechts «offen»), sofort gespeichert; danach Krafttraining und unten klein «Tag sperren» und Garmin.
- **Eigene Aktivität planen:** Titel, Sportart, Datum, Uhrzeit, auf Wunsch jede Woche (bis 16 Wochen), Dauer und Anstrengung (RPE 1–10). Aus der Anstrengung die Zone
  für TL ≈ (Umkehrung von rpe-zonen-1.0); Skitour, Wandern, Langlauf und Traillauf öffnen «Draussen planen». Eigene Aktivitäten bleiben beim Anpassen an ihrem Tag.
- Etappe 4 ist damit vollständig (V7.7–V7.10).

## V7.9 · 18.11.2026 · Zyklus (zyklus-1.0), Fitness voraus (fitness-prognose-1.0), Bearbeiten als Modus (bearbeiten-1.0), wissen-1.22
- **Zyklus** (Etappe 4, Teil 2): oben je Woche eine Zeile «Phase | Wochenart · Stunden · TL» (Griff zieht den Monat auf), darunter vier Karten der gewählten Woche –
  Gesamtumfang (TL ≈ von Mein Plan und absolviert gegen den Bereich des Wochenvorschlags ± 7,5 %, Trainingsverfügbarkeit mit Hinweis, wenn die Zeit knapp wird),
  Fitness-Entwicklung bis zum Hauptrennen (gemessen, dann mit Mein Plan und der Steigerung fortgeschrieben, mit Band), Intensitätsverteilung und Fokus der Woche;
  darunter «Plan und absolviert» wie bisher. «Tage dieser Woche in der Liste» springt zur Liste.
- **Bearbeiten** wie die Vorlage: Knopf «Bearbeiten» in Liste und Zyklus. Oben ✕ und ✓, die Wochenkarte (locker gegen Z3–Z5, Zonen, TL ≈ mit Bereich) und die Woche als Zeile;
  je Tag der Trainingsstatus und ein Schloss, je Einheit ein Schloss und ein Griff zum Ziehen auf einen anderen Tag (antippen = Tag wählen). Unten ✨ «Woche anpassen?», ↶ und ↷.
  Alles bleibt ein Entwurf, bis ✓ speichert; ✕ verwirft. Währenddessen geht nichts an Garmin.
- Fitness, Ermüdung und Form ≈ im Tagesblatt rechnen Einheiten ohne TL ≈ (Tests, Schwimmen ohne CSS-Test) jetzt mit ihrer Dauer × deiner Last pro Stunde der Sportart
  statt mit 0. «absolviert» im Wochenkopf zählt Aktivitäten draussen mit (wie die Fitness).
- «Im Kalender öffnen» im Wochenblatt öffnet die Liste bei dieser Woche.

## V7.8 · 18.11.2026 · Kalender als Liste mit Raster (kalender-4.0), Trainingsstatus (trainingsstatus-1.0), wissen-1.21
- **Kalender wie die Vorlage** (Etappe 4, Teil 1): oben ein Raster mit zwei Wochen (Griff ziehen bzw. antippen = ganzer Monat), je Tag Sportsymbole und je Einheit ein Punkt
  in der Zonenfarbe ihres Schwerpunkts; darunter alle Tage als durchlaufende Liste mit Wochenköpfen «Phase | Wochenart», Plan- und Ist-Stunden und TL ≈. Einheiten mit
  Mini-Profil und «Dauer · ≈ km · TL ≈», Absolviertes mit Haken, Ruhetag und «Kein Training». Monatstitel und gewählter Tag folgen dem Scrollen; Tag im Raster antippen
  scrollt dorthin, «Heute» springt zurück. «⋯» am Tag öffnet das Tagesblatt, «⋯» am Wochenkopf «Woche bearbeiten». Ansichten: Liste · Zyklus (bisher «Woche») · Monat.
- **Trainingsstatus** im Tagesblatt: Ermüdung ÷ Fitness mit kleiner Skala, dazu bei Fitness, Ermüdung und Status die Veränderung zum Vortag.
- Aktivitäten draussen zählen jetzt auch in der Form-Vorschau und im TL ≈ der Woche.

## V7.7 · 18.11.2026 · Draussen planen: Skitour, Wandern, Langlauf, Traillauf (aktivitaet-plan-1.0), Zonen nach Puls prüfen (zonenpruefung-hf-1.0), wissen-1.20
- **Draussen planen** (Etappe 4, erster Teil; Regeln am 17.11. vorgeschlagen, am 18.11. bestätigt): im Tagesblatt unter «Training hinzufügen» → «Draussen – blockiert den Tag».
  Dauer 1–10 h, Z1 oder Z2 nach Puls (Pulszonen vom Laufen), Uhrzeit und Notiz. Der Tag gehört der Aktivität; ab 2 h am Vortag und am Tag danach keine harte Rad- oder
  Laufeinheit. Skitour, Langlauf und Wandern ersetzen Rad-Stunden (Z2 ganz, Z1 halb; zuerst die lange Ausfahrt, dann lockere), Traillauf Lauf-Stunden; Schlüsseleinheiten
  bleiben, der Rest kommt dazu. TL ≈ aus den eigenen Skitouren bzw. Wanderungen. Nicht an Garmin. Auch für die laufende, schon gespeicherte Woche.
- **Einheit-Seite** für diese Aktivitäten: Kopfbild, Dauer, Puls-Bereich, TL ≈, was sich in der Woche ändert, Regeln, «Ändern» und «Entfernen».
- **Zonen nach Puls prüfen** (Analyse → Laktat): bestätigte Messungen mit Puls aus den 10–20 min davor gegen den LT1-Wert des letzten Stufentests – «passt», «Z2 zu hoch»
  oder «unklar»; ein Hinweis erst nach drei gleichen Urteilen in acht Wochen, Zonen ändern sich nie von selbst.
- Schwimmkurs: letzter Kurstag eingetragen; danach plant die Seite dienstags wieder alle Sportarten.

## V7.6.2 · 17.11.2026 · Offene Punkte bereinigt, Kopfbilder, Kurzcheck nach Puls (bilder-1.0, kurs-1.0, aufbau-1.2, laktat-hf-1.0, wissen-1.19)
- **Kopfbilder der Einheit-Seite aus Silas' Fotos** (Wunsch vom 17.11.2026): Schwimmen, Laufen, Rad, lange Ausfahrt, Wandern und Skitour statt des Berg-Symbols. Die Fotos
  liegen nur verschlüsselt im Repository (`bilder/`, Format wie die Reihen, 64-KiB-Stufen, Namen aus dem Salz, ohne EXIF); die Demo zeigt weiter das Symbol.
  Neues Werkzeug `tools/bilder_crypt.mjs` (schreiben, pruefen).
- **Schwimmkurs mit letztem Kurstag** (kurs-1.0): unter Schwimmen «Schwimmkurs (Dienstag)» mit Datum und «An Kurstagen nur Schwimmen». Der Dienstag steht wieder auf 2:45 h
  mit allen Sportarten; solange der Kurs läuft, bleibt er ein reiner Schwimmtag, danach plant die Seite dort ohne weiteres Zutun alle Sportarten und lockeres Schwimmen.
- **Aufbau-Grenze weit voraus** (aufbau-1.2, offener Punkt 96): geplante Läufe der Wochen dazwischen zählen mit – Wochen ab etwa vier Wochen voraus sahen bisher wie nach
  einer Laufpause aus (lange Läufe höchstens 30 min).
- **Langer Lauf am Sonntag** (offener Punkt 97, ab der Woche vom 23.11.2026): am Donnerstag hatte er neben Rad-Schlüssel und CSS keinen Platz.
- **Kurzcheck nach Puls** (laktat-hf-1.0, Wunsch vom 17.11.2026 für Skitour, Wandern, Langlauf und Grundlage): im Explorer «Puls aus den 10, 15 oder 20 min vor der
  Messung»; gespeichert mit höchstem Puls, Pulsanstieg und Zeit. Eine Messung aus der Garmin-Notiz lässt sich im Bestätigen-Blatt mit «Puls aus der Aufzeichnung» so erfassen.
  Zonen ändern sich dadurch nicht; die Zonen-Prüfung für Einheiten nach Puls ist mit der Planung von Skitour, Wandern und Langlauf (Etappe 4) vorgeschlagen.

## V7.6.1 · 17.11.2026 · Etappe 7, Teil 2: Woche ums Krafttraining abgestimmt, Tag automatisch; Planeinstellungen «Allgemein» (kraft-plan-1.1, verfuegbarkeit-1.1, pmc-2.1, wissen-1.18)
- **Krafttraining, Tag automatisch oder fest** (Silas' Wunsch: der Tag soll nicht fix sein, nie vor Intervallen, ein Tag mit kurzem Lauf geht, Donnerstag nie): «Automatisch»
  mit möglichen Tagen – die Seite bewertet jeden möglichen Tag an der schon nach der Verfügbarkeit verteilten Woche (eigene Gewichte, Wissen «kraft») und nimmt den besten;
  passt das Krafttraining dort ohne Umziehen, bleibt die Woche, sonst wird sie mit ihm neu verteilt. «Fester Tag» wie bisher.
- **Die neun Regeln (von Silas am 17.11.2026 freigegeben):** am Tag danach keine harte Rad- oder Laufeinheit (umziehen, sonst locker, gemeldet; die Ampel holt dort nichts
  nach, ampel-plan-1.1); am Krafttag darf eine harte Einheit bleiben (Hinweis unter 6 h Abstand), eine lockere Einheit an Land höchstens 60 min, lange nur Hinweis; belegt
  seine Zeit, zählt nicht; nicht am Test- und Vortag; keine Kraft in Rennwochen, im Taper nur 7–10 Tage vor dem A-Rennen mit zwei Dritteln; Erholungswoche zwei Drittel;
  «vorsichtig»: bleibt; sRPE als eigene Zahl; nicht an Garmin.
- **Krafttraining zählt nicht mehr in Fitness, Ermüdung und Form** (pmc-2.1), in der Ampel-Last (readiness-2.2; an 180 Tagen nachgerechnet: ein Tag anders) und in den Ringen
  (ringe-1.1), in der Form-Prognose und in «Wochenlast je Sportart». In «Diese Woche» (Heute) und in der Wochenauswertung (Kalender) steht es als eigene Zeile, nicht in
  Trainings und Dauer.
- **Planeinstellungen → Allgemein** (neue erste Seite, Vorbild «Allgemeine Planeinstellungen» von enduco, Texte eigen): **Trainingsverfügbarkeit** aller sieben Wochentage
  in einem Blatt (Kein Training, Sportarten, Zeit in 15-min-Schritten bis 10 h oder offen; auch aus dem Tagesblatt), **Tage für lange Einheiten** (Rad und Laufen, ab der
  nächsten Woche; Empfehlung, eine lange Einheit zieht nur auf einen gewählten Tag mit Platz und ohne harte Einheit an Land, sonst Hinweis), Testkalender.
- Verteilen (verfuegbarkeit-1.1): Meldungen nennen den Grund (Verfügbarkeit, Tag für lange Einheiten, Tag nach dem Krafttraining); hart und lang an Land am selben Tag −120
  statt −40. Silas' Einstellungen aus Enduco übernommen (Mo frei, Di nur Schwimmen, Mi–Fr 2:45 h, Sa/So 5:00 h, lange Ausfahrt Sa/So, langer Lauf Do; Krafttraining
  automatisch ohne Do, 1:30 h) – die laufende Woche bleibt, wie sie war.
- Tests: `tests/test_v76.cjs` (Regeln, Tag automatisch, lange Tage, ab nächster Woche), `tests/test_formkurve.cjs` (Last ohne Krafttraining), `tests/test_tools.py`
  (Python prüft modus, mögliche Tage und pe-lang wie die Seite).

## V7.6 · 17.11.2026 · Etappe 7, Teil 1: Krafttraining als fester Termin (kraft-plan-1.0, wissen-1.17)
- **Planeinstellungen → Krafttraining** (neue Seite zwischen Schwimmen und Trainingsumfang, auch aus dem Tagesblatt und der Einheit-Seite): an/aus, Wochentag,
  Uhrzeit (Stunde und Minute in 5er-Schritten oder ohne), Dauer 15–180 min (Standard 1:30 h), Notiz für die Übungen. Gilt ab der Woche nach dem Speichern.
- **Im Plan:** die Einheit «Krafttraining» (fester Termin) mit Kraft-Symbol und Uhrzeit in Mein Plan, im Kalender, im Tagesblatt und auf Heute. Sie zählt nicht zu den
  Wochenstunden Schwimmen, Rad, Laufen, hat keine TL ≈ und geht nicht in die Form-Prognose und nicht an Garmin; beim Verteilen nach der Verfügbarkeit bleibt sie an
  ihrem Tag und belegt dort ihre Zeit (V66.verteilen: wie ein Test). Aufgezeichnete Garmin-Krafteinheiten zählen wie bisher in Fitness und Form (pmc-2.0).
- **Einheit-Seite:** Dauer, Uhrzeit und sRPE, die Übungen (Notiz), RPE 1–10 nach der Einheit → sRPE = RPE × Minuten (Foster 2001; Dauer aus Garmin, wenn aufgezeichnet,
  sonst geplant), «Nur diese Woche» (anderer Tag, auslassen) und der Termin; ohne Ablauf, Zonen und Export. In kommenden Wochen wird «Nur diese Woche» als Ausnahme
  «pe-kraft-<Montag>» gespeichert (die Woche rechnet mit dem neuen Tag), in der laufenden Woche und an gespeicherten Tagen über Mein Plan.
- **Planeinstellungen `vorher`:** Start, Basis-Fitness und Krafttraining gelten ab der nächsten Woche. Da die Daten je ID nur die neueste Fassung behalten, trägt ein
  Eintrag nun die Fassung mit, die in der Woche des Speicherns noch gilt – sonst fiele die laufende Woche nach dem nächsten Update auf den Standard (betraf auch
  Start und Basis-Fitness aus V7.5.2). Prüfung gleich in `V75.pruefen` und `merge_daily.planeinstellung_pruefen`.
- **Offen:** die Abstimmung der Woche (Tag danach, Krafttag, Tests, Taper, Rennwochen, Erholungswoche, Ampel) – Vorschlag an Silas vom 17.11.2026, gebaut wird erst
  nach seinem Okay.
- Wissen 1.17: Kapitel «Krafttraining» (Rønnestad & Mujika 2014, Rønnestad et al. 2010, Doma et al. 2017, Lauersen et al. 2014, Foster et al. 2001), «Was nicht drin ist»
  im Kapitel «Modelle» und «Kraft» im Kapitel «Langdistanz» nachgeführt. Neue Symbole «notiz» und «ausnahme» (eigene). Tests: `tests/test_v76.cjs`, `tests/test_tools.py`.
- Eine mit Garmin aufgezeichnete Krafteinheit (Typ «Krafttraining»/«Strength») erledigt das geplante Krafttraining desselben Tages (Tagesleiste, Kalender,
  Tagesblatt; `V6.sportVon`), sonst stünde es nach dem Tag als verpasst da.
- Nebenbei: `chart()` zeichnet ohne Chart.js beim zweiten Mal nicht mehr ins Leere (Fehler nur ohne Netz); RPE der Krafttrainings zählt nicht in der Kalibrierung rpe-1.0.

## V7.5.2 · 17.11.2026 · Basis-Fitness Variante A, 20/50/30 wählbar (basis-1.1, wissen-1.16)
- **Start des Plans aus der Basis-Fitness (Silas' Wahl):** je Sportart 7 × Fitness ÷ Trainingslast pro Stunde (deine 8 Wochen) = der Umfang, bei dem die Fitness
  gleich bleibt. Fitness mit dem Stand vom Montag (bis zum Sonntag davor), damit sich eine Woche unter der Woche nicht ändert. Ohne Last pro Stunde (weniger
  als 1 h in 52 Wochen) beginnt die Sportart mit «jetzt» × Anteil.
- **Eigener Wert je Sportart:** Ring antippen → Regler (mit − und +), live der Start daraus, «Zurück auf berechnet», Datum der Änderung (`pe-basis-schwimm`/`-rad`/`-lauf`).
- **Wahl im Trainingsumfang:** «Basis-Fitness» oder «jetzt» mit 20/50/30 wie bisher (`pe-start`); die Kurve zeigt die Wahl sofort.
- Start, eigene Fitness und Steigerung gelten ab der nächsten Woche; die laufende Woche bleibt. Standard «Basis-Fitness» ab der Woche vom 23.11.2026.
  Wochenstunden zeigen «diese Woche» und den neuen Start; «jetzt» steht dort nur, solange ein Start mit 20/50/30 gilt.
- Prüfung in `merge_daily.planeinstellung_pruefen` wie `V75.pruefen`, Tests in `tests/test_v75.cjs` und `tests/test_tools.py`, Wissen 1.16 (Kapitel
  «Planeinstellungen» und «Aufbau»).

## V7.5.1 · 17.11.2026 · Etappe 3 nach dem Auftrag: Blatt-Folge, Anfänger-Modus, Stile auf der Uhr (garmin-senden-1.2, wissen-1.15)
- **Planeinstellungen als Folge wie die Vorlage:** Laufen → Rad → Schwimmen → Trainingsumfang, unten «‹» und «Weiter», auf dem letzten «Fertig ✓».
  Geöffnet über Plan → Plan verwalten (zuoberst), das Profil (Training) und die Wochenstunden («Trainingsumfang ändern»); der Link `#plan-einstellungen`
  öffnet Plan mit dem Blatt. Die eigene Ansicht aus V7.5 entfällt. Jede Auswahl wird beim «Übernehmen» gespeichert, die Steigerung mit «Fertig ✓».
- **Basis-Fitness:** Die Ringe zeigen die Fitness je Sportart; wie sie den Start des Plans bestimmt, legt Silas nach dem Vorschlag vom 17.11.2026 fest
  (so verlangt der Auftrag: «Rechenregel zuerst als Vorschlag»). Bis dahin beginnt der Plan wieder wie bis V7.4 bei «jetzt» mit 20/50/30 (die Regel aus V7.5,
  «Anteil der 8 Wochen», ist zurückgenommen), «jetzt» steht wieder in den Wochenstunden, und es gibt keinen eigenen Wert («pe-basis» wird abgelehnt).
- **Trainingsumfang:** je Bereich ein Wort und eine Farbe (sanft, ausgewogen mit dem Standard 100 %, zügig, steil, maximal), Griff in der Farbe des Bereichs;
  die Kurve reicht bis zum Hauptrennen (mit Taper, Achse ab 0 h), Fläche = Bereich 50–150 %, live beim Ziehen.
- **Schwimmen (schwimmeinheit-1.2):** Anfänger-Modus als Schalter – nur einfache Übungen mit 15 s Pause, Hauptserie 100 m mit 45 s, CSS 50 m mit 30 s, Beine
  und Steigerungen 25 m, Pull 50 m mit 30 s; die Übungen bleiben direkt nach dem Einschwimmen. Stile: Kraul immer, dazu Rücken und/oder Brust (Delfin
  entfällt); je Woche ein gewählter Stil (abwechselnd) als eigener Teil am Ende des Ein- und des Ausschwimmens, in ganzen Bahnen, statt «gemischt».
- **An Garmin (garmin-senden-1.2):** dieser Teil geht mit seinem Stil an die Uhr – Rücken «backstroke», Brust «breaststroke» (Kennung aus einem
  Enduco-Workout mit Brust gelesen), alles andere «free»; das ganze Einschwimmen ist «warmup». `tools/garmin_senden.py` prüft die drei Stile und liest sie
  zurück. Auf der Fenix noch nicht geprüft.
- Auf dem Gerät fallen Planeinstellungen weg, sobald die Daten dieselbe oder eine neuere Fassung haben oder sie ungültig sind (z. B. «pe-basis» aus V7.5).
- Wissen 1.15 (Kapitel «Planeinstellungen»: Basis offen, Worte des Reglers, Stile, Anfänger-Modus; «Aufbau» ohne «eigenes Verhältnis»). Tests in
  `tests/test_v75.cjs` (Stil-Teile, Anfänger-Modus, Garmin-Stile), `tests/test_tools.py`, `tests/test_v73.cjs`.

## V7.5 · 17.11.2026 · Etappe 3: Planeinstellungen wie bei enduco (planeinstellungen-1.0, basis-1.0, steigerung-1.0, indoor-phase-1.0, wissen-1.14)
- **Neue Ansicht Plan → Planeinstellungen** (erste Zeile unter «Plan verwalten»): Trainingsumfang mit Kurve, je Sportart Basis-Fitness, für Rad und Laufen
  die Indoor-Phase, fürs Schwimmen Equipment, Standard-Bahnlänge und Stile. Gespeichert mit «Direkt speichern» (Eingabe `planeinstellung` →
  `plan_einstellungen`, `merge_daily.planeinstellung_pruefen`, gleiche ID ersetzt mit Audit, ältere Fassung nie). Ohne Einstellung rechnet alles wie bisher.
- **Basis-Fitness je Sportart (basis-1.0):** im Kreis die Fitness der Sportart (42-Tage-Mittel ihrer Trainingslast, Stand zu Tagesbeginn) zum Vergleich mit
  Enduco; der Plan beginnt beim gewohnten Umfang je Sportart = Anteil der Sportart an den 8 abgeschlossenen Wochen × «jetzt» (zusammen genau «jetzt»), oder
  bei deinem Wert je Sportart. Neu beginnt die laufende Woche damit nicht mehr mit 20/50/30, sondern mit deinem Verhältnis; vergangene Wochen im Vergleich
  werden mit dieser Regel nachgerechnet.
- **Steigerung (steigerung-1.0), ein Regler für alle drei Sportarten** (50–150 %): jede Sportart von ihrem Start zu ihrem Anteil an der Spitzenwoche;
  100 % = gleichmässig bis zur Woche vor dem Taper (genau wie bisher saison-1.2), mehr = früher an der Spitze, weniger = darunter. Neu höchstens 10 %
  (mindestens eine halbe Stunde) mehr als in der Woche davor. Die Wochenstunden-Ansicht zeigt den Start aus den Planeinstellungen und speichert nur noch
  die Spitzenwoche («jetzt» kommt aus der Basis; ein früher gespeichertes «jetzt» gilt weiter, bis du die Spitzenwoche neu speicherst).
- **Indoor-Phase (indoor-phase-1.0):** Rad- bzw. Laufeinheiten von … bis … gelten als drinnen (Rolle, Laufband) – in Mein Plan, Kalender, Ampel-Fassung und
  Export; Dauer und Inhalt bleiben. Eine einzelne Einheit stellst du auf ihrer Seite um; gespeichert wird nur, was von der Phase abweicht
  (einheit-felder-1.1: `drinnen` false = ausdrücklich draussen). «Training hinzufügen» heisst in der Phase «Rad draussen» bzw. «Laufen draussen».
- **Schwimmen (schwimmeinheit-1.2):** Übungen nur mit vorhandenen Hilfsmitteln; ohne Brett Beine in Seitlage mit Flossen, ohne beides kein Beine-Block,
  ohne Pullbuoy kein Pull (die Zeit geht in die Hauptserie); Ein- und Ausschwimmen gemischt mit deinen Stilen (Kraul immer, Standard wie bisher Kraul und
  Rücken). Die Technikübungen stehen weiter direkt nach dem Einschwimmen (Test für alle Arten, Dauern, Bahnlängen und Ausrüstungen). Standard-Bahnlänge in
  den Planeinstellungen (vorher je Gerät); je Einheit auf der Einheit-Seite (`pool`, einheit-felder-1.1). Auf der Uhr bleibt der Stil «Freistil».
- Nachtrag zu V7.4: Ampel-Entscheide und Planeinstellungen werden auf dem Gerät aufgeräumt, sobald sie eingespielt sind.
- Wissen 1.14: Kapitel «Planeinstellungen» (Basis, Steigerung mit Buist 2008, Nielsen 2014, Frandsen 2025, Gabbett 2016 – eine sichere Rate gibt es nicht;
  Indoor, Schwimmen). Tests `tests/test_v75.cjs` und `tests/test_tools.py` (gleiche Prüfung in JS und Python), alles mit erfundenen Werten.

## V7.4 · 17.11.2026 · Etappe 6: Die Ampel passt das Training an (ampel-plan-1.0, eigenplan-1.2, wissen-1.13)
- **Ohne Knopfdruck:** Zeigt die Ampel am Morgen «vorsichtig», werden die Einheiten von heute leichter – harte und mittlere Abschnitte (VO2max,
  Schwelle, Tempo, Renntempo, CSS) fallen weg, die Einheit wird zur lockeren derselben Sportart; Einheiten über 90 min oder der Art «lang» dauern
  höchstens zwei Drittel; ein Test wird nicht müde gemessen (locker, im Testkalender verschieben). Mit Krankheitszeichen im Check-in ist Ruhetag.
  Vor den Morgenwerten der Nacht zählt nur der Check-in. Nie härter, nie länger, nie eine andere Sportart; gesperrte Einheiten bleiben (Hinweis).
- **Nachholen:** Die ausgefallene Schlüsseleinheit kommt am nächsten passenden Tag derselben Woche an die Stelle einer lockeren Einheit derselben
  Sportart (höchstens so lang, nicht neben einer harten Einheit an Land, nicht vor Test oder Rennen, nie in Rennwochen); passt kein Tag, entfällt sie –
  gemeldet. Ob sie stattfindet, entscheidet die Ampel jenes Morgens.
- **Sichtbar überall:** «Angepasst wegen Ampel» mit Gründen und der ursprünglichen Einheit auf Heute, im Tagesblatt und auf der Einheit-Seite, Zeile
  im Kalender; «Trotzdem wie geplant» je Tag. Ab dem dritten Tag «vorsichtig» in Folge: «Woche anpassen?» – Rest der Woche als Erholungswoche, nur auf
  Knopfdruck (eigenplan-1.2). TL ≈, Form, Kalender und Plan-Übersicht rechnen mit dem, was galt; Mein Plan bleibt gespeichert, wie er war.
- **Gespeichert** wird je Tag nur der Entscheid (Eingabe `ampel` → `ampel_anpassung`, `merge_daily.ampel_pruefen`), von der Seite und vom Morgen-Update.
- **Garmin (Entscheid A7):** Jeder Auftrag trägt zu harten Einheiten die lockere Fassung mit; das Morgen-Update ersetzt bei «vorsichtig» die eigene harte
  Einheit von heute auf der Uhr (`tools/ampel_heute.mjs`, `garmin_senden.py ampel`, gleiche Rücklese wie beim Senden). Klappt das nicht, sagt die Seite:
  «Auf der Uhr steht noch die harte Fassung – locker fahren bzw. laufen». Auf der Uhr noch nicht geprüft.
- Wissen 1.13: Kapitel «Erholung, HRV und die Ampel» mit den Regeln und zwei Meta-Analysen (Düking et al. 2021, Manresa-Rocamora et al. 2021: mindestens
  gleich gut wie ein fester Plan, mit weniger Fehlschlägen – nicht «besser»). Tests `tests/test_v74.cjs` (jede Stufe, Krankheit, Nachholen, Rennwoche,
  gesperrt, «Trotzdem», Woche anpassen, Garmin-Auftrag) und `tests/test_tools.py` (Prüfung, Zusammenführen, Morgen-Update), alles mit erfundenen Werten.

## V7.3.2 · 17.11.2026 · Technikübungen wie in den Enduco-Einheiten (uebungen-2.1, schwimmeinheit-1.1)
- **Übungsliste von Silas** (27 Kraul-Übungen aus 34 Enduco-Einheiten, Stand 16.11.2026): alle werden erkannt (`SW.finde`, Namen wie in Enduco); 13 neue
  Übungen mit eigenen Beschreibungen (Scheibenwischer, Kraul mit gespreizten Fingern, Entenpaddeln, Wasserwerfen, Schulterdehnung, Po – Achsel – Kopf,
  Zurückspulen, Einarmig mit Brett, 3-3-3, Zwei Züge pro Seite, Balance-Übung, Atmung im Zweierzug, Atempyramide); «Schulter tippen» heisst jetzt
  «Achsel tippen», «Kopf-hoch-Kraul» «Wasserball-Kraul». Nötige Hilfsmittel wie dort (Flossen bei 9, Brett bei 4 Übungen; Einarmig kraulen mit beidem).
- **Abwechslung:** je Woche drei Übungen aus drei von fünf Gruppen (Armzug unter Wasser, Rückholung, Einarmig und Timing, Wasserlage und Beinschlag,
  Atmung und Kopf), jede Gruppe beim nächsten Mal mit der nächsten Übung – in 60 Wochen kommt jede vor, keine zweimal hintereinander. «Schulterdehnung»
  steht nur im Katalog (die Ausführung ist nicht eindeutig beschrieben).
- **Schwimm-Einheit 1.1:** immer drei Übungen je 2 ×, Übungsstrecke wie bei Enduco (12,5, 25 oder 50 m), danach die Bahn locker fertig, 5 s Pause am
  Beckenrand; «¼ L», «¾ L» und «1½ L» in der Anzeige. Im Übungsblatt steht, ob die Übung aus den Enduco-Einheiten kommt.
- **Garmin:** Test-Upload eines Schwimm-Workouts mit erfundenen Werten (mit Silas' Okay): Garmin speichert Übungen («other»), Brett, Pullbuoy (ID 4 jetzt
  bestätigt), CSS-Abstände und Texte unverändert; danach gelöscht, nie eingeplant. Wie die Fenix es zeigt, ist weiter offen.
- Wissen wissen-1.12; Tests `tests/test_v72.cjs` (Liste, Strecken, Hilfsmittel, Abwechslung über 60 Wochen, ganze Bahnen), `tests/test_v73.cjs` nachgeführt.

## V7.3.1 · 17.11.2026 · Auftrag V7.3, Etappe 2: Schwimmen an Garmin, Puls und RPE auf der Uhr (garmin-senden-1.1)
- **Schwimmen wie Enduco:** «Export» bzw. «An Garmin senden» schickt eigene Schwimm-Einheiten aus Mein Plan als Garmin-Workout – Format aus den
  Enduco-Workouts gelesen (`get_workout_by_id` raw): Bahnlänge des Geräts (25/50 m), Strecken in ganzen Bahnen, Pausen am Beckenrand (fixed.rest),
  jede Technikübung als eigener Schritt «other» über die ganze Bahn («½ L | Reissverschluss | Technik | RPE 2–3 | Bahn locker beenden», im 25-m-Becken
  ohne «Bahn beenden»), Wiederholungen als Gruppe, Stil Kraul, nötige Hilfsmittel als Hilfsmittel des Schritts (Brett, Pullbuoy, Flossen, Paddles),
  freiwillige im Text. Mit CSS-Test bekommt jeder Schritt mit Tempo das Nebenziel «Abstand zur CSS» wie bei Enduco und das Tempo im Text; ohne Test
  (oder Metrik RPE) die Anstrengung im Text. Die Uhr rechnet mit ihrer eigenen CSS – Garmin liefert sie nicht, das Export-Blatt sagt es; die CSS geht
  nie nach Garmin. Schwimmkurs und CSS-Test werden nicht gesendet (mit Grund). Die Schwimm-Einheit ist dieselbe wie auf der Einheit-Seite
  (`V66UI.schwimmEinheit`), deshalb stimmen Meter, Übungen und Fassung überein.
- **Puls und RPE auf der Uhr:** Rad und Laufen mit Metrik Puls gehen mit eigenem Pulsbereich (bpm) je Schritt an Garmin (heart.rate.zone ohne
  Garmin-Zone; Lage wie auf der Seite, Renntempo = oberes Drittel von Z2 und offene Z5 + 10 % als eigene Festlegungen), mit Metrik RPE ohne Ziel und
  mit RPE im Text. Metrik-Blatt und Export-Blatt sagen, was gesendet wird.
- **`tools/garmin_senden.py` 1.1:** Prüfung für Schwimmen (Bahnlänge, ganze Bahnen, Kraul, bekannte Hilfsmittel, Nebenziel CSS, Pausen) und Puls;
  Rücklese vergleicht zusätzlich Texte (gekürzt = abweichend), Bahnlänge, Stil, Hilfsmittel und CSS-Abstand. Ablauf im Nacht-Update unverändert.
- `js/schwimmen.js`: Teile tragen das Tempo als Zahl (`tempo_s`), die Einheit die CSS (`css_s`) – nur ergänzt, schwimmeinheit-1.0 unverändert.
- Wissen wissen-1.11 (Kapitel «Modelle», Abschnitt «An Garmin senden»).
- Tests: `tests/test_v73.cjs` (Schwimmen 25/50 m, 30–75 min, mit und ohne CSS, Hilfsmittel, Puls und RPE, gleiche Lage wie die Seite),
  `tests/test_tools.py` (Prüfung und Rücklese für Schwimmen, Ablehnungen, Puls, Ablauf plan → rueck), `tests/test_v66.cjs` nachgeführt.
  Noch nicht an Silas' Geräten geprüft: das erste echte Senden zeigt die Rücklese.

## V7.3 · 16.11.2026 · Auftrag V7.3 «wie enduco», Etappe 1: Einheit wie Trainingsbriefing, mit allen Schritten
- **Schritte `schritte-1.0` (`js/v73.js`, ohne DOM):** jede Einheit als Schritte und Blöcke – einfahren, Belastung, Erholung, ausfahren, Pause; beim
  Schwimmen dazu Technikübung, «Bahn locker beenden» und Pause am Beckenrand. Wiederholungen werden erkannt, auch verschachtelt («3 × Serien» mit
  «13 × 30 s hart / 15 s locker»), auch wenn der letzten Wiederholung die Erholung fehlt. Blöcke heissen nach ihrem Inhalt (VO2max-Intervalle,
  Schwellen-Intervalle, Schwelle mit Laktat, Tempo-Blöcke, Renntempo-Blöcke, CSS-Wiederholungen …), jeder Schritt hat eine eigene Anweisung.
  Quelle sind immer die Abschnitte der Einheit (`teile`, Schwimm-Einheit, Workout aus Garmin): Zeiten und Zonen sind dieselben wie bei TL ≈, Profil,
  Fokus und Verteilung. Bibliotheks-Workouts: Blockname aus der Schritt-Beschreibung, «Finish Lane» → Zeile «Bahn beenden», «Break» → «Pause am
  Beckenrand», Übungsblöcke als Abschnitt «Technikübungen», Hilfsmittel und Stil aus Garmin (`stroke_type` neu in `TR.auffalten`).
- **Einheit als ganze Seite `einheit-2.0` (`js/v73-ui.js`, Vorbild enduco, eigene Gestaltung):** schiebt von rechts herein (kurz graue Platzhalter),
  Kopfbild über die ganze Breite (eigener Bergausschnitt aus logo.jpg, `logo-einheit.jpg`, getönt in der Sportfarbe) mit «Trainingsbriefing», Schloss
  und Titel; beim Scrollen bleibt oben ein schmaler Kopf. Chips Datum · Uhrzeit «Festlegen» · Sperren; Kacheln Outdoor/Indoor bzw. Bahnlänge ·
  Metrik · Optionen; Dauer · Training Load ≈ · Distanz ≈; Fokus-Skala mit Chips und «i»; Equipment (Schwimmen); Ablauf mit Zeitachse; alle Schritte als
  Karten (Symbol je Art, Dauer bzw. Meter und Bahnen mit ≈ Zeit, Ziel in der gewählten Metrik, Anweisung, Trittfrequenz, Stil, Hilfsmittel, Zonen-Chip);
  Blockkopf → Blatt mit Erklärung und Schritten; Coach-Karte (Zweck und Aufbau, «i» → Warum mit Quellen); Intensitätszonen mit Bereich, Zeit und Anteil
  («i» → Intensitätsverteilung). Unten schwebend «Zurück» und «Export». Gilt für Mein Plan (Kalender, Tagesblatt, Heute, Woche nach Modell) und für
  Bibliotheks-Workouts (nur lesen); «Zurück» führt dorthin, woher die Einheit kam.
- **Blätter aus der Seite:** Datum (verschieben innerhalb der Woche), Uhrzeit-Rad (Stunden, Minuten in 5er-Schritten; die Uhrzeit steht danach in
  Kalender, Tagesblatt und Heute), Sperren je Einheit (bleibt bei «Woche anpassen» und «Neu berechnen»), «Zu Indoor ändern?», Trainingsmetrik (Rad
  Leistung/Puls/RPE, Laufen Pace/Puls/RPE, Schwimmen Pace/RPE), Bahnlänge, «Workout bearbeiten» (Trainingsdauer, Warm-up-Dauer, Intervall-Intensität,
  Löschen mit Rückfrage), Zone erklärt, Export.
- **Felder je Einheit `einheit-felder-1.0`:** `uhrzeit`, `gesperrt`, `metrik`, `drinnen`, `ein_min`, `pausen` in `plan_woche` (`V66.aendern` Art
  «einheit», `V66.feldPruefen` = `merge_daily.einheit_feld_pruefen`). Eine gesperrte Einheit lässt sich nur entsperren; verschieben, entfernen und
  ändern lehnt die Seite ab; «Neu berechnen» lässt Tage mit gesperrten Einheiten stehen.
- **Einfahren und Intervall-Intensität `einheit-anpassen-1.0` (eigene Festlegung):** Warm-up 5–40 min (zuerst Z1, Rest Z2); Intervall-Intensität
  0–100 % in 10er-Schritten, 50 % = Vorlage: Pausen zwischen den Intervallen × (1,5 − Wert/100); Intervalle und Ausfahren bleiben. Ändert den Inhalt –
  aus «Vorschlag» wird «eigen».
- **RPE je Abschnitt `rpe-zonen-1.0` (eigene Zuordnung auf der CR-10-Skala):** locker 1–2, Grundlage 3–4, Renntempo 4–5, Tempo 5–6, knapp unter LT2 6–7,
  CSS 7, VO2max 8–9. Pulsziele aus den Pulszonen des aktiven Zonenprofils (gleiche Lage wie die Leistungs- und Pace-Ziele).
- **Export einer Einheit (garmin-senden-1.0 mit Auswahl):** «Export» legt den Auftrag des Tages mit dieser Einheit an; Einheiten, die schon in Garmin
  oder im offenen Auftrag sind, bleiben drin (`teil: true`, `V66UI.einheitSenden`; nach Änderungen bleibt die Auswahl). Stand im Blatt: in Garmin,
  geändert, wird gesendet, Fehler, abgelehnt; «Aus Garmin austragen». `tools/garmin_senden.py` prüft `teil` (ja/nein). An Garmin gehen weiter die Ziele
  nach Leistung bzw. Tempo; Puls- und RPE-Ziele auf der Uhr kommen mit dem Schwimm-Export (Etappe 2).
- Wissen wissen-1.10 (Kapitel «Intervalle»: Einheit als Schritte, Einfahren und Intervall-Intensität, Steuern nach Anstrengung; Regeln ergänzt).
- Tests: `tests/test_v73.cjs` (neu: Dauer und Zonen aller Vorlagen, Blöcke und Namen, Schwimmen, Enduco-Beschreibung, Workout aus Garmin, Achse,
  Fokus, Coach, Ziele je Metrik, Felder, Sperre, Anpassen, Neu berechnen), `tests/test_tools.py` (Felder in `planwoche_pruefen`, Auftrag mit `teil`),
  `tests/test_v64.cjs` (Wissen 1.10). Im Browser geprüft (390 px, Demo, hell und dunkel, 1280 px): Rad, Laufen, Schwimmen locker (25/50 m),
  CSS-Test, Schwimmkurs, lange Ausfahrt, Bibliothek; alle Blätter; Zurück ins Tagesblatt und in den Kalender.
- Nachtrag nach der Prüfung mit den echten Daten: Übungen aus Bibliotheks-Workouts («½Lanes … Finish Lane», die Strecke des Schritts ist die ganze
  Bahn) erscheinen wie in Mein Plan als «25 m · ½ L» Übung und «Bahn locker beenden» (Zeit nach Strecke geteilt, Summe gleich); «Diese Woche» auf Heute
  zeigt «0 min» statt «0 s».

## V7.2 · 16.11.2026 · Wünsche vom 16.11.2026, Teil 2: Schwimmen wie im Becken, Verfügbarkeit und Kalender wie enduco
- **Schwimm-Einheiten `schwimmeinheit-1.0` (`js/schwimmen.js`, `js/schwimmen-ui.js`):** eigene Schwimm-Einheiten (locker, CSS-Wiederholungen,
  CSS-Test) stehen beim Antippen als Serien da wie im Becken: Einschwimmen, Technikübungen (aufklappbar), Beine mit Brett, Hauptserie, Pull mit
  Pullbuoy bei langen Einheiten, Ausschwimmen – je Teil Meter, Bahnen («½ L» im 50-m-Becken), ≈ Zeit, Pause am Beckenrand, Tempo aus dem CSS-Test
  oder Anstrengung (RPE) ohne Test, Hilfsmittel nötig/freiwillig. Meter aus der Plandauer (mit CSS aus dem CSS-Tempo, sonst Richtwert aus deinen
  Becken-Einheiten, ohne Tempoziel). Beckenlänge 25/50 m je Gerät (Standard: häufigste in deinen Enduco-Schwimm-Workouts). Die Übungen wechseln
  jede Woche (drei Gruppen: Lage und Rotation, Armzug, Beine und Atmung).
- **Technikübungen `uebungen-2.0`:** 22 Übungen, je mit Wofür, So geht's, Worauf achten, Typische Fehler, Hilfsmitteln (Brett, Pullbuoy, Flossen,
  Paddles; nötig oder freiwillig) und üblicher Dosierung – eigene Beschreibungen. Karte «Technikübungen» unter Analyse → Schwimmen mit Filter nach
  Hilfsmittel und Schwerpunkt. In Enduco-Schwimm-Workouts (Bibliothek) zeigt jeder Schritt, der eine bekannte Übung ist, ein «i» mit dieser
  Erklärung, dazu das Hilfsmittel aus Garmin (`equipment_type`).
- **Verfügbarkeit `verfuegbarkeit-1.0` (Vorbild enduco):** im Tagesblatt je Tag oder «jeden Dienstag» Zeit (0–8 h, «offen») und erlaubte Sportarten
  (Schwimmen, Rad, Laufen); gespeichert über «Direkt speichern» (Eingabe `verfuegbarkeit` → `plan_verfuegbarkeit`, `merge_daily.verfuegbarkeit_pruefen`).
  Der Vorschlag verteilt sich danach (`V66.verteilen`): Einheiten bleiben an ihrem Tag, wenn sie dort passen (wenig zu lang: um höchstens ein Viertel
  gekürzt); sonst auf den besten anderen erlaubten Tag – nahe am ursprünglichen, harte Rad- und Laufeinheiten nicht hintereinander und nicht am selben
  Tag, nicht zweimal dieselbe Sportart, Ruhetag nur mit eingetragener Zeit; lockere Einheiten von vollen Tagen weg. Was nirgends passt, wird gekürzt
  (bis zur kürzesten Vorlage bzw. kurzen Fassung) oder fällt weg – alles gemeldet. Tests, Schwimmkurs (fällt weg ohne Schwimmen), Aktivierung und
  eigene Einheiten bleiben am Tag; in Rennwochen wird nichts verschoben (nur gemeldet). Gewichte sind eigene Festlegungen.
- **Mein Plan `eigenplan-1.1`:** Wochen ohne eigene Änderungen folgen der Verfügbarkeit von selbst. Wird eine verteilte Woche bearbeitet, wird sie als
  Ganzes festgehalten (vergangene Tage «eingefroren»; `merge_daily.planwoche_pruefen` erlaubt das einmal je vergangenem Tag), damit nichts
  zurückspringt. Neu unter «Woche bearbeiten» und nach jeder Änderung der Verfügbarkeit: **«Woche anpassen»** (ab heute neu verteilen; gesperrte Tage
  und eigene Einheiten bleiben) und **«Neu berechnen»** (diese und alle folgenden Wochen wieder nach dem Vorschlag; nur gesperrte Tage bleiben).
  Damit ist «Rest der Woche neu planen» (offen seit V6.6) erledigt.
- **Tagesblatt wie enduco:** oben Fitness, Ermüdung und Form zu Tagesbeginn mit Status (bis heute aus den Daten; kommende Tage ≈, fortgeschrieben mit
  der geplanten Last von Mein Plan, bis 3 Wochen voraus, `V66.formPrognose`), darunter die Verfügbarkeit mit «Ändern». Kalender-Woche: «verfügbar …»
  je Tag und was die Verfügbarkeit bewirkt hat.
- Wissen wissen-1.9 (Kapitel «Schwimmen: CSS» mit Schwimm-Einheit und Übungen, Kapitel «Die Modelle zur Auswahl» mit Verfügbarkeit; Regeln ergänzt).
- Tests: `tests/test_v72.cjs` (neu: Übungen, Finden aus Enduco-Schritten, Filter, Schwimm-Einheiten, Bahnen), `tests/test_v66.cjs` (Verfügbarkeit,
  Verteilen, eigenplan-1.1, Anpassen, Neu berechnen, Form-Prognose), `tests/test_tools.py` (verfuegbarkeit_pruefen, Einfrieren vergangener Tage),
  `tests/test_v64.cjs` (Wissen 1.9). Im Browser geprüft (390 px, echte Daten): Schwimm-Einheit, Übungsblatt, Enduco-Schwimm-Workout, Übungskatalog,
  Tagesblatt mit Form und Verfügbarkeit, Verfügbarkeit speichern, Kalender-Woche nach der Änderung.

## V7.1 · 16.11.2026 · Wünsche vom 16.11.2026, Teil 1: Umfang, Tagebuch, effektive Zeit, vergleichbare Läufe, Morgen-Update
- **Trainingsumfang `umfang-tabelle-1.0`:** Jahresstatistik als eine kompakte Tabelle für alle Sportarten (auch auf dem Handy keine Liste mehr):
  Kopfzeile = Legende (Anz., Std., km, Hm, ± Vorjahr), unter der Sportart klein Ø Puls und Rad Ø Watt / Laufen Ø Pace / Schwimmen CSS, unter den
  Stunden klein die Timer-Zeit, wenn sie abweicht; Legende in Worten darunter. Fehler behoben: eine Tabelle, die auf dem Handy als Liste gezeigt und
  danach neu gezeichnet wurde, verlor die Spaltennamen je Wert (jetzt werden sie nach jedem Zeichnen wieder gesetzt).
- **Trainingstagebuch `tagebuch-2.0`:** Sportfilter (Auswahl je Gerät, wirkt auch auf die Serie), Farblegende, jeder Tag antippbar (Tagesblatt mit den
  Aktivitäten und «Analysieren»), «8 Wochen mehr», darunter die Liste aller Aktivitäten der gezeigten Wochen (antippen öffnet den Explorer).
  Kreisgrösse neu abgestuft (ab 2 h gleich gross), Kreise bleiben rund.
- **Effektive Zeit `zeit-1.1`:** Navigieren, Tracker, Jagen und andere Aktivitäten draussen mit GPS-Strecke bekommen dieselbe Stopp-Regel wie Wandern
  (weniger als 12 m und 3 Höhenmeter je Minute, ab 3 min = Halt); nicht im Wasser (GPS unter Wasser) und nicht motorisiert. Nachgerechnet aus den
  2-s-Reihen (`tools/serien_klar.mjs`, `tools/zeit_nachrechnen.py`, Markierung `zq` = «reihe-2s», alte Werte im Audit): 8 Aktivitäten geändert.
  Wandern, Skitouren, Laufen und Rad hatten die Regel schon (zeit-1.0). Dauer in Kartenliste, Tagesblatt, Kalender-Monat, Tagebuch und Explorer = Bewegungszeit,
  die Timer-Zeit steht daneben, wenn sie mehr als 5 min abweicht. Die Trainingslast rechnet weiter mit der Timer-Zeit (offen, Prüfbericht Nr. 82).
- **Vergleichbare Läufe `laufvergleich-1.0` (eigene Festlegung):** bevor Puls und Pace verglichen werden, prüft `FK.laufVergleichbar`: draussen, ab
  20 min und 3 km, höchstens 10 Hm je km, keine Intervalle oder Tempo-Abschnitte (Titel oder Workout auf der Uhr), 2. Hälfte höchstens 8 % schneller
  oder langsamer, TL höchstens 95 je Stunde, unter 25 °C, kein Trail, Laufband oder Koppellauf. Gilt für «Puls zu Pace» (mit Liste der Gründe unter dem
  Diagramm), Lauf-Effizienz (`laufeffizienz-1.1`) und den Vergleich Koppellauf gegen Solo-Läufe; der Explorer zeigt je Lauf, ob er taugt und warum nicht.
  Wissen wissen-1.8 (Kapitel «Läufe vergleichen und effektive Zeit»). Morgen-Briefing: dieselbe Regel für Lauf-Vergleiche im Auftrag.
- **Morgen-Update:** am 16.11.2026 kam um 08:34 nichts an (die Uhr hatte noch nicht synchronisiert; letzte Synchronisation 09:41) – im Chat nachgeholt.
  Auf Silas' Wunsch läuft der Auftrag jetzt zweimal: 07:00 und 11:00 (der zweite holt nach, was um 07:00 noch fehlte).
- Tests: `tests/test_tools.py` (zeit-1.1 aus FIT und aus der 2-s-Reihe, Wasser ohne Regel), `tests/test_formkurve.cjs` (laufvergleich-1.0, Lauf-Effizienz 1.1),
  `tests/test_v64.cjs` (Wissen 1.8). Im Browser geprüft (390 px, echte Daten): Umfang, Tagebuch, Tagesblatt aus dem Tagebuch.

## V7.0 · 14.11.2026 · Bedienung nach dem Vorbild enduco (Etappe A: Phasen 1–4 des Auftrags «Masterprompt V7»)
Auftrag von Silas vom 14.11.2026 mit 246 Bildschirmfotos der Enduco-App als Vorlage (Bilder und PDF nicht im Repository). Übernommen sind Aufbau,
Bedienlogik und Hierarchie, keine Texte, Logos, Fotos oder Workouts. Zuordnung der Vorlage: `docs/v7-bestandsaufnahme.md`.
- **Navigation navigation-7.0:** Leiste Heute · Kalender · Plan · Analyse · Outdoor; ab 1024 px als Seitenleiste links. Keine Unterleisten mehr:
  erste Ebene einfach, Einzelheiten als eigene Ansicht mit «Zurück» oben links. Profil oben rechts (Einstellungen nach Gruppen: Training, Labor,
  Daten, Darstellung). Alte Links bleiben gültig (`#training` → Trainingsumfang).
- **Heute heute-7.0:** nur noch Kacheln, Begrüssung mit Check-in, Heutiges Training und Diese Woche. Heutiges Training = erledigte Garmin-Aktivitäten
  von heute und die Einheiten aus Mein Plan (mit Balkenprofil, profil-teile-1.0). Keine Enduco-Workouts und kein «Neu von Enduco» mehr; die
  Begrüssung nennt die Einheiten aus Mein Plan. Ringe, Bereitschaft, Gefühl und Verlauf stehen unter Analyse → Belastung und Erholung.
- **Kalender kalender-3.0:** Monat und Jahr als Titel (antippen: Monat wählen), «Heute» rechts. Woche = Tagesleiste, grafische Wochenauswertung
  (Mein Plan gegenüber absolviert, je Sportart, Zeit in Zonen nach Puls, Trainingslast) und die Tage mit erledigten Aktivitäten und Mein Plan. Monat
  mit Mein Plan statt Garmin-Kalender, Woche als «absolviert / geplant». Enduco erscheint weder in Woche, Monat noch Tagesblatt. Frühere Wochen
  zeigen Mein Plan nur, wenn er gespeichert war – kein nachgerechneter Vorschlag als «verpasst».
- **Analyse analyse-start-1.0:** Start mit Karten (Trainingsumfang, Intensitätsverteilung, Belastung und Erholung, Leistungsentwicklung, Laktat und
  Schwellen, Planvergleich) und «Weitere Analysen»; jede Karte öffnet ihre Ansicht. Alle bisherigen Karten bleiben, nur neu gegliedert.
- **Planvergleich planvergleich-1.0 (neu):** Enduco geplant gegenüber Garmin absolviert, nur zusammengefasst je Woche: Stunden gesamt und je
  Sportart, Abweichung in Stunden und Prozent, Intensität Rad und Laufen in 5 Zonen oder 3 Bereichen (LT1/LT2), Netto/Brutto/Pausen, nicht
  zuordenbare Zeit getrennt, Verlauf über bis zu 12 Wochen. Urteil nur bei vollständigem Soll; frühere Wochen als «unvollständig» sichtbar.
- **Plan:** oben die Übersicht (Hauptrennen, Phase, Mein Plan diese Woche), Phasen und die Saisonübersicht bis zum Hauptrennen (geplant = Mein Plan);
  «Plan verwalten» öffnet Rennen, Trainingsmodell, Wochenstunden, Aufbau-Check und Testkalender.
- **Labor (Expertenbereich, über das Profil):** Methodische Grundlagen (Wissen), Enduco-Datenbestand (Bibliothek), «Woche nach Modell» mit Enduco
  und «Ich folge», «Vorschlag und Enduco über die Wochen», Enduco-Workouts auf der Uhr, Datenbasis und Prüfung, Modellversionen.
- **Outdoor:** Werkzeuge oben schlanker (Heatmap · Nach Sport · 3D; Entdecken · Route planen · Meine Routen); «Meine Routen» öffnet das Blatt bei den
  gespeicherten Routen. Die Karte selbst ist unverändert.
- Keine Daten gelöscht oder umgerechnet; Enduco-Daten bleiben vollständig gespeichert. Tests: `tests/test_v7.cjs` (neu); alle bisherigen Tests unverändert bestanden.
- Rückweg: Branch `vor-v7` (Stand V6.6.4 vor V7) – `git revert` der V7-Commits oder die Seitendateien aus diesem Branch wiederherstellen.

