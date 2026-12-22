## Bilder (bilder/, V7.6.2, bilder-1.0, Silas' Wunsch vom 17.11.2026)
- Kopfbild der Einheit-Seite je Sportart aus Silas' eigenen Fotos (Schwimmen, Laufen, Rad, lange Ausfahrt, Wandern, Skitour). Die Fotos zeigen ihn, andere Personen,
  Startnummern oder Orte: darum **nur verschlüsselt** im Repository, nie als JPEG, nie in der Demo (die Demo zeigt das Symbol wie bisher).
- Format wie die Sekundenreihen (SPS2): AES-256-GCM mit dem Seitenschlüssel über «Länge | JPEG | Nullen», auf ein Vielfaches von 64 KiB aufgefüllt; Name = erste 24 Hex-Zeichen
  von SHA-256(«serien_salz:bild:<schlüssel>»). Welche Bilder es gibt und der Bildausschnitt (`pos`, «x% y%») stehen nur verschlüsselt in `config.bilder`.
- Neues oder anderes Bild: Foto in einen eigenen Ordner ausserhalb des Repos, zuschneiden (Querformat, höchstens 1600 px breit), EXIF entfernen (neu als JPEG speichern), dann
  `SPUREN_PW=… node tools/bilder_crypt.mjs schreiben <schlüssel>=<datei.jpg> …`, `config.bilder` über `work/new.json` `"config": {"bilder": {…ganze Liste…}}` und
  `merge_daily.py`, verschlüsseln, `node tools/bilder_crypt.mjs pruefen` («PRÜFUNG BILDER: bestanden»: entschlüsselbar, JPEG ohne EXIF, jede Datei mit Eintrag), committen.
  Schlüssel: Sportart (`schwimm`, `rad`, `lauf`, `wandern`, `skitour`, …), lange Ausfahrt `rad-lang`; fehlt ein Bild, zeigt die Seite das Symbol. Die Rohfotos nach dem
  Ablegen löschen; Archiv nur auf Silas' Wunsch.
- **Mehrere Fotos, «wie», Rennen, Plan, Logos (V9.99.105, rennen-bild-1.0):** Zu einer Stelle können mehrere Fotos liegen: «schlüssel», «schlüssel-2» … «schlüssel-9»; die Seite nimmt jeden Tag ein anderes. `config.bilder[k].wie = "<Schlüssel>"` zeigt dasselbe Foto unter einem zweiten Schlüssel (keine zweite Datei). Schlüssel für Rennen: «rennen-JJJJMMTT» (Foto oben in der Rennen-Karte und in der Plan-Karte, wenn das Rennen das nächste ist); «plan» ist das Foto der Plan-Karte, wenn zum nächsten Rennen keins da ist. **Logos:** Eintrag mit `logo: ["wort", …]` (Schlüssel «logo-<ort>»), Bild als JPEG 2:1 mit weissem Rand (640 × 320); passt ein Wort zum Namen des Rennens, erscheint es oben links in der Plan-Karte und vor dem Namen in der Rennen-Karte. Prüfen: `python3 -I tools/durchklick_bilder.py` (erfundene Fotos) und `node tools/bilder_crypt.mjs pruefen`. Zuschnitt: Querformat 3:2 (Plan-Karte etwa 1,7 : 1), höchstens 1200 px breit, Qualität 80, EXIF weg.
- Die Seite lädt das Bild erst, wenn eine Einheit geöffnet wird (`js/v73-ui.js` `bildKey`/`bildLaden`, Blob-URL im Speicher); der Service Worker hält es wie die Reihen offline.

## Archiv (spuren-archiv, V6.5, archiv-1.0)
- Privates Repository `sileyhunter/spuren-archiv` (von Silas am 13.11.2026 angelegt) für Rohdaten, die nie ins öffentliche Repository gehören:
  Garmin-Exporte (ZIP), FIT-Dateien, Momentaufnahmen aus der Garmin-Verbindung (z. B. die Workout-Liste), Laktat-Tabellen. Die Seite liest es nie.
- Alles verschlüsselt mit `tools/archiv.mjs` (Format ARC1, Schlüssel aus dem Seitenpasswort mit eigenem Salz in `schluessel.json`, zufällige
  Dateinamen, Namen und Prüfsummen nur im verschlüsselten `index.bin`, Teile zu höchstens 40 MiB). Gleicher Inhalt nur einmal; nie ändern oder löschen.
- In einer Chat-Sitzung: `add_repo` (sileyhunter/spuren-archiv, push), nach `/home/claude/spuren-archiv` klonen, `SPUREN_PW=… node tools/archiv.mjs
  ablegen /home/claude/spuren-archiv <datei> --art <art> [--name …] [--notiz …]`, dann `pruefen` («PRÜFUNG ARCHIV: bestanden»), Commit «Archiv: …»,
  pushen (grosse Dateien Teil für Teil). Abgelegt werden: jedes hochgeladene Garmin-ZIP (Monatsexport und Datenexport, Art `garmin-export`),
  Laktat-Tabellen (`laktat`), gelegentlich die Workout-Liste (`garmin-workouts`). Nacht- und Morgen-Update fassen das Archiv nicht an.
  Monatliche Sicherung des Repository-Stands (V9.99.101): `tools/sicherung.mjs`, Art `anderes`, Ablauf in `datensicherung.md` (Abschnitt «Monatliche Sicherung»).
- Nie Klartext ablegen; die Rohdateien bleiben ausserhalb beider Repositories in eigenen Ordnern und werden danach gelöscht.

## Garmin-Datenexport (Verlauf, V6.2.3, garmin-export-1.0)
Silas lädt Teile seines Garmin-Datenexports hoch (z. B. «Archiv.zip» mit `*_sleepData.json`, `*_healthStatusData.json`,
`TrainingReadinessDTO_*.json`). Gleiche Dateien nur einmal (Prüfsumme); jedes ZIP in einen eigenen, leeren Ordner ausserhalb des Repos entpacken
und (V6.5) unverändert im privaten Archiv ablegen (Abschnitt «Archiv», Art `garmin-export`).
1. `python3 -I tools/garmin_export.py lesen <ordner> [<ordner> …] work/garmin-verlauf.json` → Schlafdauer (Tief + Leicht + REM, ohne Wachzeit),
   Schlafwert, Stress im Schlaf (nicht OFF_WRIST/UNCONFIRMED) und Readiness nach dem Aufwachen (`AFTER_WAKEUP_RESET`; mehrere verschiedene
   Aufwach-Werte am selben Tag → Tag leer, nie geraten) und HRV aus dem Gesundheitsstatus. Am 13.11.2026 gegen die Daten der Garmin-Verbindung
   geprüft: Schlafdauer und Schlafwert gleich (1502 bzw. 1431 Nächte), HRV an 145 von 146 Tagen gleich; «HR» im Gesundheitsstatus ist der
   mittlere Puls im Schlaf, nicht der Ruhepuls (0 von 384 gleich) und wird nie übernommen. Ausgabe prüfen (Zeitraum, Anzahl je Feld, Stichproben).
2. Mit `SPUREN_PW`: entschlüsseln, `{"garmin_verlauf": <Datei>}` als JSON schreiben und mit `merge_daily.py` einspielen, verschlüsseln, pushen.
   Ohne Passwort (Normalfall im Chat): die Datei mit Datum im Namen an Silas senden; er wählt sie auf der Seite unter Einstellungen →
   «Garmin-Verlauf einlesen» (die Seite prüft sie, «Direkt speichern» bringt sie verschlüsselt nach `eingang/`), das nächste Update spielt sie ein.
3. `garmin_export.einspielen` füllt nur fehlende Felder (vorhandene Werte aus der Garmin-Verbindung bleiben; das Nachholen über die Verbindung
   überschreibt später mit den eigenen Werten), legt neue Tage an, setzt `config.days_backfill` nur, wenn er fehlt (auf den bisherigen Stand),
   und vermerkt den Import in `garmin_export` (ID = Inhalt, gleiche Datei nie doppelt) und im Audit. Nie die Rohdateien oder die Datei committen.


## An Garmin senden (V6.6, garmin-senden-1.0, Entscheid E3 vom 13.11.2026; 1.1 = V7.3 Etappe 2: Schwimmen, Puls, RPE; 1.2 = V7.5.1: Stil je Schritt)
- Silas' Wunsch: eigene Einheiten von Hand bis eine Woche voraus an Garmin (Fenix und Edge), automatisch nur am Vortag um 23 Uhr (er passt den
  nächsten Tag bis etwa 23 Uhr an). Die Seite legt dafür nur einen Auftrag an; ausgeführt wird er im Nacht-Update (Schritt 3, als Letztes).
- **V9.6 garmin-auto-1.0 (Auftrag W5; Silas 23.11.2026: bauen, noch nicht einschalten):** Planeinstellungen → Allgemein → «Garmin senden» (Eingabe `planeinstellung`,
  ID «pe-garmin» {modus aus | haekchen | alle, ab hh:mm 20:00–23:30 in 15-min-Schritten}; `V75.pruefen` = `merge_daily.planeinstellung_pruefen`). Ohne Eintrag wie bis V9.5
  («Nur Tage mit Häkchen», 23:00). «Aus»: `garmin_senden.py plan` schliesst offene Aufträge «auto» mit «automatisch senden abgestellt» ab, «senden» von Hand geht weiter; das
  Tagesblatt zeigt statt des Häkchens «Automatisch senden abgestellt». «Senden ab» ersetzt das feste 23:00 (`einstellung(D)`; das Nacht-Update läuft kurz vor 23 Uhr – eine frühere
  Uhrzeit ändert nichts, eine spätere verlängert das Update um die Wartezeit). «Alle Tage» (`V66UI.alleTage`, nur wenn Silas es einschaltet): beim Laden und nach jeder Änderung je
  Tag von morgen bis eine Woche voraus mit sendbaren Einheiten ein Auftrag «auto», erneuert nur bei geänderter Fassung; ein Tag mit «aus» und ein Auftrag «senden» bleiben;
  Tagesblatt «Automatisch (alle Tage)» mit Häkchen zum Abstellen. Grenze: Aufträge entstehen im Browser – ohne geöffnete Seite bleibt der zuletzt angelegte Stand.
- Auftrag je Tag (`garmin_auftraege`, ID «gs-<Datum>»): modus «senden» (nächstes Nacht-Update), «auto» (Nacht-Update am Vortag ab «Senden ab», Standard 23:00), «aus».
  Er trägt eine Momentaufnahme je Einheit (`V66.garminAuftrag`): Rad und Laufen als fertiges Workout (`V66.garminWorkout`: Name = nur der Inhalt (Tabelle D6, `V66.garminName`; bis V9.37 «IN · …»), Kennung «[IN uid Fassung]» am Ende der Beschreibung,
  Ziele in der Metrik der Einheit (`V66.metrikVon`): power.between in Watt bzw. pace.zone in m/s langsam → schnell, 1.1 Puls als heart.rate.zone
  mit eigenem Bereich in bpm (ID 4, ohne zoneNumber; `V66.garminPuls`, Renntempo = oberes Drittel von Z2, eigene Festlegung) oder RPE ohne Ziel
  mit RPE im Text; aus dem aktiven Zonenprofil, Z1 und Pausen ohne Ziel, Z5 nach oben +15 % bzw. Puls +10 % (eigene Festlegung), Wiederholungen
  als eine Ebene, höchstens 50 Schritte, Fassung = Prüfsumme). **1.1 Schwimmen** (`V66.garminSchwimm`, Format wie Enduco aus `get_workout_by_id`
  raw gelesen): sportType 4 «swimming», `poolLength` 25/50 mit `poolLengthUnit` meter (Bahnlänge der Einheit, sonst Standard aus den Planeinstellungen, `SWUI.becken`), Strecken in ganzen
  Bahnen (distance), Pausen am Beckenrand als rest/fixed.rest, Übungen als «other» über die ganze Bahn («½ L | Name | Technik | RPE … | Bahn locker
  beenden»), Wiederholungen mit `skipLastRestStep` false, Stil free (1.2: je Schritt wie in der Einheit, Rücken backstroke 2, Brust breaststroke 3 wie in den
  Enduco-Workouts mit Brust; das ganze Einschwimmen «warmup»), nötige Hilfsmittel als `equipmentType` (fins 1, kickboard 2, paddles 3 aus
  Enduco-Workouts; pull_buoy 4 am 17.11.2026 mit einem Test-Upload bestätigt), freiwillige im Text; mit CSS-Test Nebenziel
  swim.css.offset (17) = CSS-Geschwindigkeit − Zielgeschwindigkeit (m/s) und Tempo im Text, ohne Test bzw. Metrik RPE nur RPE im Text. Die Uhr
  rechnet die Tempo-Ziele mit ihrer eigenen CSS; Garmin liefert sie nicht (get_user_profile geprüft am 16.11.2026), die Seite sagt es im
  Export-Blatt. Die CSS nie nach Garmin schreiben. Die Schwimm-Einheit kommt immer aus `V66UI.schwimmEinheit` (dieselbe wie auf der Einheit-Seite,
  `opt.schwimm`), sonst gleiche Fassung nicht möglich. Bibliothek nur als `wid` (Enduco-Workout, wird nur eingeplant). Tests, Schwimmkurs,
  Kraft, Mobility: nicht gesendet, mit Grund.
- **V9.39.0 enduco-vorlagen-1.0 (Vorlagen aus Enduco, Silas 3.12.2026: «Vorlagen aus Enduco»):** Plan → Training planen → Rad/Laufen/Schwimmen → «Vorlagen aus Enduco»: gleiche Workouts (Sportart, Titel, Aufbau)
  nur einmal, Suche in Titel, Text und Aufbau, Detail mit lesbarem Aufbau (`V65.aufbau`: Dauer, Zone der Seite nur wenn der ganze Bereich in einer Zone liegt (`V66.zoneVon`), Ziel in W, min/km oder bpm,
  Kadenz; Schwimmen Strecke, Übung, Stil, Hilfsmittel, Pausen) und «Einplanen» (Einheit `quelle: bibliothek`, `wid` des Vertreters, der in Garmin noch da ist). Der Enduco-Volltext wird dort nicht gezeigt
  («Namen wie dort, Texte eigen»). **Kopie aus den Schritten:** der Auftrag trägt je Bibliotheks-Einheit `ersatz` = {fassung, workout} (`V66.garminAusBibliothek` aus `enduco_bib`-Schritten: Watt als power.between,
  Tempo als pace.zone in m/s, Puls bpm, Kadenz, CSS-Abstand, Stil, Hilfsmittel, Pausen fixed.rest, Text der Schritte wie Enduco; «1×» wird Inhalt; Workout-Text eigen mit Kennung). Geprüft von
  `garmin_senden.py bib_workout_pruefen` (feste Liste bekannter Felder). Nicht umbaubar (ohne `ersatz`, nur `wid`): Schritt ohne Dauer, unbekannte Ziele oder Hilfsmittel, Schwimmen ohne Bahnlänge,
  Wiederholung in Wiederholung, mehr als 50 Schritte. Am 3.12.2026 an den gespeicherten Workouts mit Schritten geprüft: 122 von 131 umbaubar (2 ohne Dauer; 7 Schwimm-Workouts ohne Bahnlänge werden
  über `bibliothek.py offen` nachgeholt, höchstens dreimal je Workout). Rücklese im Nacht-Update ist die Absicherung (Name, Schritte, Ziele, Nebenziele, Stil, Hilfsmittel). Brust: strokeTypeId 3 wie
  in der Kennzahlen-Tabelle der Schwimm-Workouts; rad/lauf-Ziele werden wie bei den eigenen Workouts gesendet (nicht wie Enduco `power.zone` bzw. `speed.zone`).
- **V9.24.4 heute-senden-1.0 («Heute senden», Silas 25.11.2026, Entscheid: Tag-Update darf senden):** Auf der Einheit-Seite → Export → Garmin steht für die Einheiten von **heute**
  (bis 22:30 Ortszeit, `V66UI.garminHeute`) der Knopf «Heute senden» (Auftrag «gs-<heute>», Modus «heute»; Auswahl wie bei «Senden» ohne die Wahl Nacht-Update/Vortag; «Aus Garmin
  austragen» geht auch). Das nächste Update sendet ihn: Tag-Update 13, 15, 17, 19, 21 Uhr (Schritt 1b/3b, `garmin_senden.py heute_filtern` und `plan --heute`, nur diese Aufträge),
  sonst das Nacht-Update (22:56, noch heute); am nächsten Morgen ist er «verpasst». `pruefen`: Modus «heute» nur mit dem Datum des Erstellens. Die Automatik («Aus») ändert nichts daran.
  Auf die Uhr kommt die Einheit beim nächsten Synchronisieren. Nach 22:30 gilt wie vorher: nur im Chat.
- **V9.99.29 coach-garmin-1.0 (Silas 11.12.2026: Der Coach ändert am Morgen eine abends gesendete Einheit; die Bestätigung auf der Seite gilt als sein Ja):** Nach dem Annehmen oder Zurückholen eines Coach-Vorschlags, der eine Einheit von heute betrifft, ruft `V83UI` `V66UI.heuteNachfuehren(heute)`: ist eine heute gesendete Einheit «geändert» (`V66.garminStand`) oder steht sie nicht mehr im Plan, legt die Seite einen Auftrag «heute» an (`gs-<heute>`, mit allen heute schon gesendeten Einheiten, wie «Heute senden»). Das nächste Tag-Update (08:15 bis 22:15, stündlich um :15) sendet die neue Fassung und trägt die alte aus und löscht sie (`garmin_senden.py plan --heute`). Nichts auf der Uhr → kein Auftrag; nach 22:30 und im Bearbeiten-Modus nie. Enduco-Workouts bleiben unberührt. Die Coach-Karte nennt es vorher («Garmin: die schon gesendete Einheit wird ersetzt …»).
- **V9.99.32 garmin-sofort-1.0 ausgebaut (Silas 11.12.2026: «dann lassen wir das mit einer Stunde»):** In V9.99.30 war ein Weg gebaut, der nach dem Annehmen einer Coach-Änderung das Tag-Update sofort anstösst (Seite → GitHub `repository_dispatch` → Ablauf → Routine-Schnittstelle von Anthropic, die vom Browser aus nicht erreichbar ist: CORS-Vorabfrage wird mit 405 beantwortet). Er war nie eingerichtet und ist wieder entfernt (`EG.sofort*`, Schalter in den Einstellungen, `.github/workflows/garmin-sofort.yml`). Es bleibt bei: Annehmen legt den Auftrag «heute» an, das Tag-Update (stündlich um :15, 08:15 bis 22:15) ersetzt die Einheit; die Karte sagt das vorher in einer Zeile. Falls es später doch schneller gehen soll: ein häufigeres Tag-Update (z. B. alle 30 Minuten, doppelte Kosten) ist der einfachere Weg.
- `tools/garmin_senden.py plan` vergleicht offene Aufträge mit den Vermerken in `plan_garmin` (uid, Tag, Fassung, workout_id, scheduled_id):
  gleiche Fassung = nichts; andere Fassung = neue Fassung senden, danach die alte austragen (`nach`); nicht mehr im Plan = austragen; verschoben
  (neuerer Auftrag an einem anderen Tag) = nur am neuen Tag. Tag schon da = «verpasst» (für heute nur im Chat; seit V9.24.4 gilt das nicht für den Modus «heute», siehe oben).
- Aktionen im Nacht-Update (genau diese, nichts anderes; Ergebnis je `nr` in `work/garmin_ergebnis.json` als `{"garmin_ergebnis": [...]}`):
  - `hochladen`: `upload_workout(workout)` unverändert → `workout_id`. `get_workout_by_id(workout_id, raw=true)` unverändert als
    `work/garmin_rueck_<nr>.json` speichern (speichert das Werkzeug die Antwort selbst als Datei: deren Pfad nehmen), dann
    `python3 -I tools/garmin_senden.py rueck work/garmin_plan.json <nr> <datei>`. **Kommt die Antwort als Text statt als Datei (V9.99.120, ruecklese-lesbar-1.0):** unverändert in
    `work/garmin_rueck_<nr>.json` schreiben – das Werkzeug liest das Workout als Objekt, als JSON-Text (auch doppelt verpackt) und in Textblöcken (`rueck_laden`). «RÜCKLESEN: unlesbar» (Ausgang 3) heisst:
    die Antwort enthält kein Workout – das ist **keine** Abweichung, das Workout wird **nicht** gelöscht; `get_workout_by_id` einmal wiederholen und erneut lesen. Bleibt es unlesbar: Workout stehen
    lassen, nicht einplanen und `{"nr", "ok": false, "fehler": "Rücklese unlesbar – Workout <workout_id> bleibt in Garmin, nicht eingeplant"}`; die Seite zeigt es als «Nicht auf der Uhr» mit «Heute senden».
    Gelöscht wird nur bei «RÜCKLESEN: abweichend» (echte Abweichung). «RÜCKLESEN: gleich» →
    `get_scheduled_workouts(date, date)`, `schedule_workout(workout_id, date)`, nochmals `get_scheduled_workouts(date, date)`: neu ist der Eintrag mit
    dieser `workout_id`, der vorher nicht da war (fehlt er noch: 10 s warten, höchstens dreimal) → `{"nr", "ok": true, "workout_id", "scheduled_id"}`
    (ohne gefundene ID `scheduled_id: null`). Sonst das eigene Workout löschen (`delete_workout(workout_id)`, dann mit `confirm=true`) →
    `{"nr", "ok": false, "fehler": "<Zeile RÜCKLESEN …>"}`.
  - `einplanen` (Bibliothek): `get_scheduled_workouts(date, date)`; steht `wid` dort schon → `{"nr", "ok": true, "scheduled_id": <dessen ID>,
    "vorhanden": true}` ohne einzuplanen; sonst `schedule_workout(wid, date)` und die neue `scheduled_workout_id` wie oben → `"vorhanden": false`.
    **Mit `ersatz` in der Aktion (V9.39.0, enduco-vorlagen-1.0):** ist das Enduco-Workout in Garmin nicht mehr da (`get_workout_by_id(wid)` meldet «nicht gefunden»;
    `schedule_workout(wid, date)` also nicht möglich), `upload_workout(ersatz.workout)` unverändert → neue `workout_id`, dann Rücklese, Einplanen und Prüfen
    wie bei `hochladen` (`rueck` nimmt hier `ersatz.workout`); Ergebnis `{"nr", "ok": true, "workout_id", "scheduled_id", "ersatz": true}`. Bei «abweichend» die Kopie löschen
    (`delete_workout(workout_id)`, mit `confirm=true`) und `{"ok": false, "fehler": "<Zeile RÜCKLESEN …>"}`. Ohne `ersatz` und ohne Workout: `{"ok": false, "fehler": "Workout nicht mehr in Garmin"}`.
    Die eigene Kopie ist ein eigenes Workout (Kennung in der Beschreibung): `austragen` löscht sie später mit (`loeschen`), ein eingeplantes Enduco-Workout nie.
  - `austragen`: mit `nach`, dessen Aktion nicht «ok» war → `{"nr", "ok": false, "fehler": "übersprungen"}`. Sonst, wenn nicht `vorhanden`:
    `unschedule_workout(scheduled_id)` (fehlt sie: in `get_scheduled_workouts(date, date)` den Eintrag mit `workout_id` suchen); mit `loeschen`
    danach `delete_workout(workout_id)` und mit `confirm=true` → `{"nr", "ok": true}`.
  - Fehlschlag eines Aufrufs: `{"nr", "ok": false, "fehler": "<kurz>"}`, weiter mit der nächsten Aktion.
- Nie: Enduco-Workouts ändern; löschen nur im Ablauf «Enduco aufräumen» (V9.37.0, `updates.md`, `bibliothek.py aufraeumen`; von Hand in einer Sitzung mit Silas' Ja,
  am 3.12.2026 von Silas erlaubt, auch nächtlich im Nacht-Update: «aufräumen ja»), Kalendereinträge ohne eigenen Vermerk austragen (ausser dort die Einträge einer gelöschten Doppelkopie), Bibliotheks-Workouts löschen (ausser dort), Zonen oder die CSS
  nach Garmin schreiben, etwas senden, das nicht in `work/garmin_plan.json` steht. Das Morgen-Update sendet nur im Schritt «Ampel» (Entscheid A7 vom
  16.11.2026, seit V7.4): bei «vorsichtig» oder Krankheitszeichen die eigene harte Einheit des Tages durch ihre lockere Fassung ersetzen (seit V9.8 bei «vorsichtig» erst nach
  «Akzeptieren» auf der Seite; Krankheitszeichen wie bisher von selbst).
- **V9.2 umplanen-1.0 (Etappe W1):** Umplanen ändert Einheiten an bis zu sieben Tagen. Danach führt `V66UI.planen` die offenen Aufträge **aller sieben Tage** nach
  (`auftraegeWoche`): Auswahl vorher = Einheiten in den offenen Aufträgen (Momentaufnahme), über `V92.zuordnung` (Kennung, sonst Vorlage und nächster Tag) auf die neue Woche
  übertragen; Tag mit offenem Auftrag → neue Fassung nur, wenn sie sich ändert (gleicher Modus; mit «teil» nur die gewählten, die noch dort stehen); gewählte Einheit an einem Tag
  ohne Auftrag → neuer Auftrag mit ihrem Modus und «teil»; nicht mehr am Tag → fällt aus dem Auftrag (das Nacht-Update trägt sie aus). Heute nie (Nacht-Update «verpasst»); steht
  eine gesendete Einheit von heute nicht mehr im Plan, sagen Tagesblatt und Bericht «Auf der Uhr steht noch …». Seit V9.99.130 nimmt «Akzeptieren» im Ergebnisblatt oder «Von der Uhr nehmen» im Tagesblatt sie mit dem nächsten Update von der Uhr (Auftrag «heute», bis 22:30). Im Bearbeiten-Modus nichts, erst mit ✓.
- **V7.4 lockere Fassung (ampel-plan-1.0):** jede Einheit im Auftrag mit harten, mittleren oder langen Abschnitten trägt `ampel` = { titel, fassung,
  workout } (aus `V74.locker`, Titel «… (Ampel)», gleiche Uhrzeit und Metrik); `pruefen` prüft sie wie jedes Workout. `garmin_senden.py ampel` ersetzt
  nur Vermerke von heute, deren Fassung im Auftrag steht; die neue trägt in `plan_garmin` `ampel: true` und wird nie zurückgesetzt («Trotzdem wie
  geplant» danach: die Seite sagt, dass auf der Uhr die lockere Fassung steht). Klappt das Ersetzen nicht, zeigt die Seite «Auf der Uhr steht noch die
  harte Fassung – locker fahren bzw. laufen». Ältere Aufträge ohne `ampel` werden nicht ersetzt.
- V7.3 «Export» einer Einheit (Einheit-Seite): der Auftrag des Tages trägt `teil: true` und enthält nur die gewählten Einheiten – diese und alle, die
  schon in Garmin oder im offenen Auftrag sind (`V66UI.einheitSenden`); was danach in Garmin ist, sind genau die Einheiten des Auftrags (wie bisher).
  Nach einer Änderung bleibt die Auswahl; ohne `teil` gilt der ganze Tag. `pruefen` lehnt ein `teil` ab, das nicht ja/nein ist.
- Eigene Einträge im Garmin-Kalender (Kennung «[IN uid Fassung]» in der Beschreibung, gespeicherte Workout-ID in `plan_garmin`, Altlast Name «IN · …», eingeplante Bibliothek ohne `vorhanden`) sind nie Enduco: `V66.eigenGarmin` (vergleich-1.4, erkennung-eigen-1.0 seit V9.38.0),
  `V64.enducoAusUhr`, `tools/bibliothek.py` (bib-1.1, kein Enduco-Termin).
- **Trittfrequenz (V9.99.135, trittfrequenz-1.0):** Abschnitte mit `{ tf: [von, bis] }` (Rad) bekommen `secondaryTargetType` «cadence» (Typ 3) mit beiden Grenzen, nur neben einem Watt-Ziel; bei Puls oder RPE steht sie nur im Text. `workout_pruefen` erlaubt 40–130, `rueck` vergleicht beide Grenzen (Reihenfolge gleichgültig, ±1).
- **Traillauf (V9.99.134, traillauf-uhr-1.0, Silas am 22.12.2026):** Aktivität draussen «trail» geht als Workout vom Typ Laufen, nur nach Puls (`lauf_hf`), nie nach Tempo; Kennung `akt-<Datum>`. Grundlage: Obergrenze wie Z2, Untergrenze 15 % unter Z2 (`V66.DRAUSSEN_UHR.trail`).
- **Langlauf, Wandern, Skitour (V9.99.140, draussen-uhr-1.0, Silas am 22.12.2026):** `upload_workout` unverändert mit sportType 3 «other» (Garmin «Sonstiges»), nur Pulsziele. Die Beschreibung des Werkzeugs nennt den Typ 3 nicht; lehnt es ihn ab, die Aktion mit `ok: false` und dem Fehlertext melden, nichts umbauen. Auf der Uhr: Langlauf Freistil und Wandern; Skitour nur über eine eigene Aktivität vom Typ «Sonstiges» mit dem Namen «Skitour» (`typ_von` in `tools/merge_daily.py` erkennt sie am Namen).
- **Namen alt → neu (V9.38.0, garmin-senden-1.3, Silas am 3.12.2026: «namensanpassung ja»):** Neue und ersetzte Garmin-Workouts heissen nur noch wie ihr Inhalt («Locker», «Lang», «Lang mit Renntempo», «Koppel», «Trail», «Stufentest», «Kurs», «Kraft»; alle übrigen Titel unverändert, Zusätze wie « (Ampel)» bleiben; Tabelle `V66.GARMIN_NAMEN`). Bereits in Garmin liegende «IN · »-Workouts werden nicht umbenannt; sie bleiben als Altlast erkannt und werden beim nächsten Ersetzen durch die neue Fassung ersetzt. `workout_pruefen` verlangt statt des Namensanfangs die Kennung am Ende der Beschreibung (oder den alten Namensanfang). `plan_garmin` speichert zusätzlich `name` (für ausgeführte Einheiten, von denen nur der Name bekannt ist). Zwift (Intervals.icu) trägt «IN · » weiter (`external_id` «in-…»). `tools/workouts.py` (Test-Dateien zum Prüfen von Hand) behält «IN · ».
- Die Seite zeigt je Einheit «in Garmin», «in Garmin, geändert» oder «wird gesendet» (`V66.garminStand`), je Tag den Auftrag (offen, gesendet,
  verpasst, Fehler mit Grund, abgelehnt). Rücklese geprüft am ersten echten Senden; bis dahin nie behaupten, das Format sei an Silas' Geräten geprüft.
  **Test-Upload 17.11.2026 (mit Silas' Okay):** ein Schwimm-Workout mit erfundenen Werten (50-m-Becken, Übungen «other», Brett, Pullbuoy, CSS-Abstand,
  Texte mit «½» und «–») hochgeladen, zurückgelesen («RÜCKLESEN: gleich», Garmin speichert es unverändert) und gleich wieder gelöscht, nie eingeplant.
  Damit nimmt Garmin das Format an; wie die Fenix es zeigt, ist weiter offen.
  1.1: `rueck` vergleicht zusätzlich die Texte der Schritte (gekürzt oder anders = abweichend), Bahnlänge, Stil, Hilfsmittel und Nebenziel (CSS-Abstand);
  «ohne Ziel» darf als null oder no.target zurückkommen. Erstes echtes Senden einer Schwimm-Einheit: Rücklese im Chat zeigen und Silas bitten, auf der
  Fenix zu prüfen (Übungsname sichtbar, Hilfsmittel, Pausen, Bahnen); bis dahin nie behaupten, Schwimmen sei auf dem Gerät geprüft.

## Stufentests automatisch (V9.64.0, tests-automatisch-1.0; Silas 6.12.2026: «die tests dürfen automatisch weiter gehen»)
- Rad-Stufentest und Lauf-Stufentest (Vorlagen `test_rad`, `test_lauf`, Stufen in `e.stufen`) gehen wie jede andere Einheit: von Hand bis eine Woche voraus, automatisch am Vortag ab 23 Uhr; Rad zusätzlich als Zwift-Text (Warmup, Hauptteil, Cooldown). `V66.garminGrund` sperrt nur noch Tests ohne Stufen (CSS-Test beim Schwimmen: Test-Workouts).
- Schritte: `V66.garminTest(e)`: Rad je Stufe Zeit und `power.between` ±2 W, Einfahren 120/140 W mit Ziel, Ausfahren ohne; Lauf je Stufe Zeit und `pace.zone` ±0,06 m/s (m/s), Einlaufen und Auslaufen ohne Ziel, dazwischen «recovery» mit `lap.button` (kein Wert, kein Ziel).
- Prüfung vor dem Hochladen (`workout_pruefen`): Taste nur beim Laufen, nur als «recovery», nicht in einer Wiederholung, ohne `endConditionValue` und ohne Ziel. Rücklese (`rueck`): Art und Ende müssen stimmen, ein Wert wird nicht verlangt.
- Die Test-Workouts aus `tools/workouts.py` (Datei, Knopf, Testkalender) bleiben für Tests, die nicht im Plan stehen (z. B. Schwimm-CSS-Test).

## Strecken an Garmin Connect (V9.14.0, gpx-export-2.0 / strecken-senden-1.0, Routen 7.2; Silas 13.11. und 24.11.2026)
- **Was:** Eine im Routenplaner berechnete und gespeicherte Strecke kommt mit einem Tipp als **Strecke (Course) in Garmin Connect**, ohne Umweg über das Teilen-Menü. **Nur nach
  Garmin Connect, nie aufs Gerät:** «An Gerät senden» tippt Silas in Garmin Connect selbst. Ob Strecken von selbst auf Fenix und Edge synchronisieren, ist nicht geprüft.
- **Ablauf:** Planer → «An Garmin senden» (neben «GPX teilen» und «GPX in Dateien», nur bei erfolgreich berechneter Route; speichert die Route, falls noch nicht gespeichert) → Feld mit
  Name, Typ, Länge, Hm und «Ja, senden» / «Abbrechen». Erst «Ja, senden» legt den Auftrag an (Eingabe `strecke_senden`, verschlüsselt in `eingang/`, ID `sg-<Routen-ID>`, mit der GPX-Datei, SHA-256,
  Streckentyp und `ja_am`). Das Einspielen (`merge_daily.py`, `strecken_senden.pruefen`) prüft und legt den Auftrag in `strecken_auftraege` (Status offen) bzw. bei Ablehnung mit Grund in
  `strecken_abgelehnt` (die Seite zeigt den Grund). **Nie automatisch, nie über «Alle Tage senden»**; kein Auftrag ohne `ja_am`.
- **Typ aus der Sportart:** Rennrad `road_biking` · Gravel `gravel_cycling` · MTB `mountain_biking` · Laufen `running` · Trail `trail_running` · Wandern und Skitour `hiking`. Name höchstens 128, Beschreibung höchstens 512
  Zeichen («Ironman Notebook · Sportart · km · Hm», bei von Hand gezeichneten Abschnitten mit Vermerk; nichts Persönliches). Die Namen tragen keinen Vorsatz; die Zuordnung läuft über die Garmin-ID im Vermerk.
- **GPX-Prüfung** (Seite `SG.pruefenGpx`, Werkzeug `strecken_senden.gpx_pruefen` mit XML-Parser): GPX 1.1 mit Namen, ein Track mit mindestens 2 und höchstens 25 000 Punkten, gültige Koordinaten, Höhen bei
  mindestens 90 % der Punkte, höchstens 2 MB, kein DOCTYPE/ENTITY; Länge laut Auftrag = Länge der Datei. Fehlt etwas, zeigt die Seite den Grund und sendet nicht. Abschnitte «von Hand» bleiben wie im GPX-Export gekennzeichnet (`hand-1.0`).
- **Ausführen (Nacht-Update oder Chat auf Zuruf):** `python3 -I tools/strecken_senden.py plan data.json work/strecken > work/strecken_plan.json` schreibt je offenem Auftrag `work/strecken/<id>.gpx`. Je Aktion
  `upload_course(gpx_path, course_name, activity_type, description)` mit den Angaben aus dem Plan, danach `get_courses` (Rücklese: Name, Länge) und die Ergebnisse als
  `work/strecken_ergebnis.json` (`[{"nr": 1, "ok": true, "course_id": …, "name": …, "distanz_m": …, "typ": …}]`, bei Fehler `{"nr": 1, "ok": false, "fehler": "…"}`).
  Dann `python3 -I tools/strecken_senden.py eintragen data.json work/strecken_plan.json work/strecken_ergebnis.json` (Status gesendet mit Garmin-ID, Audit; die GPX-Datei fällt aus dem Auftrag),
  danach `work/strecken/` löschen. Rücklese weicht ab (Name, Länge um mehr als 3 %): Status Fehler, die Strecke bleibt in Garmin Connect vermerkt, Silas informieren.
- **Regeln:** nie löschen (eine geänderte Strecke kommt als neue Fassung dazu, `ersetzt_garmin_id` zeigt auf die ältere; entfernen nur auf Silas' Wunsch mit `delete_course`, erst Vorschau, dann `confirm`); dieselbe Fassung
  (Prüfsumme) wird nie zweimal hochgeladen (`fassungen`); ein Fehler wird nicht von selbst wiederholt (kein Doppel); Meldungen und Commit-Texte ohne Routennamen (öffentlich sichtbar).
- **Einschränkung Upload (24.11.2026, V9.14.1):** `upload_course` liest die GPX-Datei von der Festplatte des Garmin-Dienstes. Aus der Sitzung von Claude (und vermutlich aus den geplanten Updates) ist sie dort nicht sichtbar: «GPX file not found» bei Pfaden im Arbeitsordner, `/tmp`, `/mnt/user-data/outputs` und `/mnt/user-data/uploads`. Es wurde nichts angelegt. Darum ist der Knopf «An Garmin senden» verborgen (`SG.UPLOAD_MOEGLICH = false`), der Rest (Auftrag, Prüfung, `strecken_senden.py`) bleibt für den Tag, an dem ein Weg bekannt ist (z. B. ein Dienst, der GPX-Inhalt statt eines Pfads nimmt). Nicht erneut versuchen, bevor sich am Garmin-Dienst etwas geändert hat; der Weg für Silas bleibt «GPX in Dateien» → Teilen → Garmin Connect.
- **Einschränkung Nacht-Update:** Die Aufgabenbeschreibung des geplanten Nacht-Updates erlaubt heute nur die Aktionen von `garmin_senden.py plan`. Die Strecken führt es erst aus, wenn Silas die Aufgabe
  ausdrücklich erweitert hat; bis dahin führt sie Claude im Chat auf Zuruf aus («schick die Strecken»). Der erste echte Upload braucht Silas' Ja im Chat.
- Tests: `tests/test_v9140.cjs` (Seite: GPX-Prüfung, Auftrag, Stand, Verdrahtung, kein automatischer Weg), `tests/test_tools.py` (Abschnitt V9.14: Prüfung, Einspielen, Plan, Eintragen, Befehlszeile).

## Lauf-ABC auf der Uhr (V9.32.0, lauf-abc-uhr-1.0)
Harte Läufe mit Lauf-ABC senden das ABC als **ein Schritt je Übung** (Typ Einlaufen, ohne Ziel, Text «Name Sätze×Wert · Merksatz», höchstens 100 Zeichen, Zeit gleichmässig verteilt); die Notiz in Garmin Connect nennt es in einer Zeile. Gebaut in `V66.garminWorkout` (`js/v66.js`), Texte aus `V64.LAUF_ABC` (`merk`, `uhr`). Die Fassung (Prüfsumme) ändert sich dadurch; schon gesendete Läufe gelten bis zum Neusenden als «geändert» (nichts wird automatisch ersetzt).
