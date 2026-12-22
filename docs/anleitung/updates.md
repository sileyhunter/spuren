## Nächtliches Update (nur Garmin-Verbindung)
1. `SPUREN_PW=… node tools/crypt.mjs decrypt data.enc.json data.json`
2. Letztes Aktivitätsdatum in `data.json` bestimmen. Dann über die Garmin-Verbindung:
   - `get_activities_by_date` von (letztes Datum − 2 Tage) bis heute, alle Seiten.
     **`activities` nur bei Antwort (V9.99.103, akt-stand-2.0):** Hat der Abruf geantwortet, steht `"activities"` in `work/new.json` – auch als leere Liste `[]`, wenn es keine Einheiten gibt. Ist er fehlgeschlagen (Fehler, Zeitüberschreitung), wird das Feld weggelassen (nicht `[]` schreiben!): `merge_daily.py` setzt dann `akt_stand` («Einheiten bis jetzt») nicht neu.
   - pro Einheit `get_activity` (Leistung, NP, Höhenmeter, Dauer) und `get_activity_hr_in_timezones` (Zeit in Zone 1–5).
   - `get_sleep_summary_range` letzte 7 Nächte; `get_stats_range` letzte 7 Tage; `get_nutrition_summary_between_dates` letzte 7 Tage; `get_weigh_ins` letzte 14 Tage; `get_scheduled_workouts` heute bis +14 Tage.
   - **Tageswerte (V6.1, wellness-1.0):** `get_morning_training_readiness(heute)`, `get_user_summary(gestern)` (abgeschlossener Tag) und
     `get_user_summary(heute)` (nur `bodyBattery`, `bbSleep`) → `days` (Zuordnung unten). «No … data found» oder Fehler: weglassen.
   - **Nachtwerte (V8.4, nacht-1.0, für die Ampel readiness-3.0):** `get_sleep_data(heute)` – die Antwort ist gross und wird als Datei gespeichert; die Datei nicht lesen,
     nur `python3 -I tools/wellness.py nacht <pfad>` → ein Tag mit `atem`, `haut`, `spo2`, `spo2min`, `schlafBedarf` (nur vorhandene Werte); ist die Ausgabe nicht `{}`,
     als zusätzlichen Eintrag in `days` aufnehmen. Fehler: weglassen, kein Abbruch, keine Nachricht.
   - **Notizen (V6.1, notizen-1.0):** für jede Aktivität, die du mit `get_activity` abrufst, `description` unverändert als `notiz` (fehlt sie:
     `null`). Die Notiz nie ändern, kürzen oder zusammenfassen; `merge_daily.py` macht daraus Vorschauen für Laktat und Verpflegung.
   - **Selbsteinschätzung (V8.1, nachher-1.0):** aus derselben Antwort von `get_activity` `workout_rpe` und `workout_feel` unverändert in den Eintrag der
     Aktivität (fehlen sie: `null`). `merge_daily.py` legt sie je Garmin-ID in `garmin_selbst` ab (`rpe_g` 1–10, `feel_g` 0/25/50/75/100); die Seite schlägt
     sie unter «Nach dem Training» vor. Nie selbst etwas eintragen oder nach Garmin schreiben.
   - **Trainingseffekt (V9.45.0, trainingseffekt-1.0):** aus derselben Antwort von `get_activity` `training_effect` (aerob 0–5), `anaerobic_training_effect` (0–5) und
     `training_effect_label` (z. B. `LACTATE_THRESHOLD`) unverändert in den Eintrag der Aktivität (fehlen sie: weglassen oder `null`). `merge_daily.py` legt sie je Garmin-ID in
     `garmin_te` ab (`aerob`, `anaerob` auf eine Stelle gerundet, `label` in Grossbuchstaben); die Seite zeigt sie nur an (Karte «Trainingseffekt» auf der Einheit-Seite,
     kleine Zahlen in den Listen) – nichts davon geht in Ampel, Coach, Umplanen, Formkurve oder Trainingslast. Garmins `training_load` wird nicht gespeichert. Nie rechnen, schätzen
     oder nach Garmin schreiben. Garmin liefert die Werte manchmal erst nach der Synchronisation: dann steht die Aktivität in der Liste «offen» (unten, Schritt d).
   - **Eigene Lebensmittel (V8.1.1, verpflegung-1.0):** `get_custom_foods(start=0, limit=20)`, dann `start` 20, 40 … solange `moreDataAvailable` true ist (höchstens
     10 Seiten; ein `limit` über 20 lehnt Garmin ab). Jede Antwort unverändert als `work/lm_<n>.json` speichern (kommt sie als Datei, deren Pfad nehmen), dann
     `python3 -I tools/verpflegung.py liste work/lm_*.json > work/lebensmittel.json` und in `work/new.json` `"garmin_lebensmittel"` = Inhalt dieser Datei (ganze Liste,
     ersetzt die bisherige). Schlägt eine Seite fehl: den ganzen Schritt weglassen (sonst fehlten Produkte), kein Abbruch, keine Nachricht. Nie Lebensmittel in Garmin
     anlegen, ändern oder löschen.
   - **Workout-Schritte (V5.7, für «Passende Route finden»):** für jede Einheit aus `get_scheduled_workouts` mit `workout_id`:
     `get_workout_by_id(workout_id)` (vereinfachte Form, nicht `raw`) und im `planned`-Eintrag ergänzen: `wid` = workout_id,
     `quelle` = `<provider> über Garmin` (z. B. «Enduco über Garmin»), `desc` = erster Satz der Beschreibung (höchstens 200 Zeichen),
     `steps` = `segments[0].steps` unverändert (type, description, end_condition, end_condition_value, target_type, target_value_low/high,
     secondary_target_*, repeat_count, stroke_type, equipment_type, steps). **V6.5 (Enduco-Bibliothek):** zusätzlich `desc_voll` =
     `description` unverändert und vollständig, `geaendert` = `updated_date`, `erstellt` = `created_date`. Danach `get_workouts`: Workouts mit `provider` «Enduco», `created_date` in den letzten
     2 Tagen und nicht im Kalender → höchstens 5 als `"workouts_neu"` (je `get_workout_by_id`; Format unten, mit denselben Feldern; ersetzt die alte Liste).
     Schlägt ein Abruf fehl: ohne Schritte weitermachen, kein Abbruch, keine Nachricht. Enduco-Workouts nie ändern.
   - **Enduco-Bibliothek (V6.5, bib-1.1, `tools/bibliothek.py`):** Die Antwort von `get_workouts` ist gross und wird als Datei gespeichert;
     den Pfad merken (die Datei nicht abschreiben). Nach dem Einspielen in Schritt 3: `python3 -I tools/bibliothek.py liste data.json <pfad>`
     (alle Enduco-Workouts mit Volltext; nichts wird gelöscht, Änderungen werden neue Versionen). Kommt die Antwort ausnahmsweise direkt
     statt als Datei: diesen Schritt weglassen. Fehlschlag: kein Abbruch, keine Nachricht.
   - **Tageswerte rückwirkend nachholen** (bis sie ab 2020 vorhanden sind): Startpunkt ist `config.days_backfill` in `data.json`,
     fehlt der Wert, das früheste Datum in `days`. Liegt er nach 2020-01-01, mit `get_sleep_summary_range` die 180 Nächte davor holen
     (zwei Abfragen à 90 Nächte, nie vor 2020-01-01) und als zusätzliche Einträge in `days` aufnehmen, nur `hrv`, `rhr`, `sleepH`,
     `sleepScore`, `sleepStress` (Nächte ohne Werte weglassen). Dann in `work/new.json` `"config": {"days_backfill": "<frühestes abgefragtes Datum>"}` setzen.
     Liefern beide Abfragen keine einzige Nacht, `"days_backfill": "2020-01-01"` setzen (fertig). Schlägt das Nachholen fehl,
     einfach weglassen: kein Abbruch, keine Nachricht, nächste Nacht erneut.
   - **FIT-Sekundenwerte je neue Aktivität (A2)**, also für jede Aktivität aus `get_activities_by_date`, die noch nicht in `data.json`
     steht oder dort noch kein Feld `mv` oder `t0` hat:
     a) `get_activity_fit_data(activity_id=<id>, include_records=true)`. Die Antwort ist gross und wird als Datei gespeichert;
        der Pfad steht in der Meldung («Output has been saved to …»). Die Datei nicht lesen, nur den Pfad weitergeben.
     b) `get_activity_fit_messages(activity_id=<id>, message_types=["file_id","lap","length","event","workout","workout_step","zones_target"], message_limit=5000)`,
        ebenfalls als Datei.
     c) `python3 -I tools/fit_nacht.py <id> <pfad_a> <pfad_b> >> work/fit.jsonl` (V5.6: rechnet auch Workout-Abgleich `wk`, Ermüdung `fr`
        und die Reihe `work/serien/g<ID>.json` für den Explorer; V5.7: GPS-Spur `poly` draussen wie im Monatsexport, für «Vorschlag vs. Ist»)
     Kommt eine Antwort direkt statt als Datei (sehr kurze Aktivität), sie unverändert als `work/fit_<id>_a.json` bzw.
     `work/fit_<id>_b.json` speichern und diese Pfade nehmen. Schlägt ein Abruf fehl: ohne diese Datei weitermachen
     (`fit_nacht.py <id> fehlt`); die Lücke steht dann im Protokoll `fit_log`. Kein Abbruch, keine Nachricht.
   - **Wetter (V5):** für jede neue Aktivität draussen (nicht Rolle, nicht Laufband, nicht Becken) `get_activity_weather(activity_id)`;
     die Antwort unverändert unter `"wx": {"g<ID>": {…, "quelle": "Garmin get_activity_weather (Wetterstation)", "abgerufen": "<heute>"}}`
     in `work/new.json`. Zusätzlich höchstens 10 ältere Aktivitäten draussen mit `gid` und ohne `wx` (neueste zuerst). Fehlt die Antwort:
     weglassen, kein Abbruch. Bestehende `wx` werden nie überschrieben.
   - **Ernährung (V5.7.2, Garmin-Ernährungsprotokoll):** für jedes Datum von (letztes Aktivitätsdatum − 2 Tage) bis heute
     `get_nutrition_daily_food_log(date)` und `get_hydration_data(date)`. Je Tag mit Einträgen in `work/new.json` unter `"food_logs"`:
     `date` = `mealDate`, `dailyCalories` = `dailyNutritionContent.calories`, `dailyCarbs` = `dailyNutritionContent.carbs`,
     `hydration` = {`valueInML`, `activityIntakeInML`, `sweatLossInML`, `lastEntryTimestampLocal`} und `items`: je Eintrag aus
     `mealDetails[].loggedFoods[]` (jede `logId` nur einmal) unverändert `logId`, `foodName`/`brandName` (aus `foodMetaData`), `servingQty`,
     `numberOfUnits`/`servingUnit`/`calories`/`carbs`/`sodium` (aus `nutritionContent`; fehlt → null), `mealName` (aus `meal`), `mealTime`,
     `logTimestamp`. Nichts umrechnen oder ergänzen. `merge_daily.py` prüft jeden Tag gegen die Tageswerte (sonst nicht verwendet) und
     übernimmt Einträge mit Uhrzeit während einer Aktivität, die erst danach erfasst wurden, als Fueling «fg-<Aktivität>»
     (`tools/garmin_ernaehrung.py`). Schlägt ein Abruf fehl: weglassen, kein Abbruch, keine Nachricht.
   - **Zuletzt, rückwirkend (V6.1):** erst wenn alles oben abgerufen ist; aus den Antworten nur die genannten Felder übernehmen.
     a) Tageswerte: `python3 -I tools/wellness.py offen data.json` nennt die Tage dieser Nacht (`tage`, höchstens 20) und davon die mit
        Readiness (`readiness`); je Tag `get_stress_summary` (nur `stress` = `avg_stress_level`) und für die Readiness-Tage
        `get_morning_training_readiness` → zusätzliche Einträge in `days`, dann `"config": {"wellness_backfill": "<neuer_zeiger>"}`.
        Kein `get_user_summary` beim Nachholen (zu gross); Body Battery gibt es nur ab jetzt. Bei `"fertig": true` nichts nachholen.
     b) Notizen: `python3 -I tools/notizen.py offen data.json` nennt höchstens 20 Garmin-IDs ohne abgerufene Notiz bzw. (V8.1) aus den letzten 90 Tagen ohne
        abgerufene Selbsteinschätzung; je ID `get_activity` → `"notizen_garmin": {"<ID>": <description oder null>}` und
        `"selbst_garmin": {"<ID>": {"workout_rpe": <Wert oder null>, "workout_feel": <Wert oder null>}}`.
     d) Trainingseffekt (V9.45.0): `python3 -I tools/notizen.py te data.json --alle --max 30` nennt höchstens 30 Garmin-IDs (neueste zuerst) ohne gespeicherten Trainingseffekt
        (`noch_offen` = alle, auch ältere Aktivitäten: das ist das einmalige Nachholen, jede Nacht 30, bis `noch_offen` 0 ist) bzw. mit leerem Eintrag aus den letzten 7 Tagen (Garmin liefert
        manchmal später nach); je ID `get_activity` → `"te_garmin": {"<ID>": {"training_effect": <Wert oder null>, "anaerobic_training_effect": <Wert oder null>,
        "training_effect_label": <Text oder null>}}`. Hat Garmin nichts, wird auch das vermerkt (ältere als 7 Tage werden dann nicht mehr abgefragt). Nur lesend.
        Schlägt ein Abruf fehl: die ID weglassen (nächste Nacht erneut), kein Abbruch, keine Nachricht. Ohne `--alle` nennt der Befehl nur Aktivitäten der letzten 7 Tage.
     c) Enduco-Bibliothek (V6.5): `python3 -I tools/bibliothek.py offen data.json` nennt unter `wids` höchstens 10 Workouts ohne Schritte (seit V9.39.0 auch Schwimm-Workouts mit Schritten, aber ohne Bahnlänge `pool_m`, höchstens dreimal je Workout: nötig für die Kopie aus den Schritten);
        je ID `get_workout_by_id(<ID>)` (vereinfachte Form) → `"enduco_schritte": [{"wid", "titel" = name, "sport", "erstellt" = created_date,
        "geaendert" = updated_date, "desc_voll" = description, "steps" = segments[0].steps unverändert (alle Felder), "dauer_s" =
        estimated_duration_seconds, "distanz_m" = estimated_distance_meters, "pool_m" = pool_length}]` (fehlende Felder weglassen).
        Bei `"fertig": true` nichts nachholen.
     Schlägt ein Abruf fehl: bei a) den Zeiger nicht verschieben, bei b) die ID weglassen (nächste Nacht erneut), bei c) `{"wid": <ID>, "fehlt": true}`
     (nach drei Fehlversuchen fragt `offen` nicht mehr danach); kein Abbruch, keine Nachricht.
3. `work/new.json` schreiben (Format unten, mit `"lauf": "nacht"`), dann `python3 -I tools/merge_daily.py data.json work/new.json work/fit.jsonl`
   und `python3 -I tools/bibliothek.py liste data.json <pfad der get_workouts-Antwort>` (V6.5, siehe oben).
   **Eingaben vom Handy (V5.9.3, eingang-1.0, Abschnitt «Eingang»):** `SPUREN_PW=… node tools/eingang.mjs einlesen` (liest `eingang/*.bin`,
   schreibt `work/eingang_a.json`, `work/eingang_b.json`, `work/eingang_dateien.json`).
   - Gibt es `work/eingang_a.json`: `python3 -I tools/merge_daily.py data.json work/eingang_a.json`.
   - Gibt es `work/eingang_b.json` (Laktat auf der Seite bestätigt): `cp data.json work/vor_b.json`, dann
     `python3 -I tools/merge_daily.py data.json work/eingang_b.json`, `python3 -I tools/migrate_v5.py data.json` und
     `python3 -I tools/check_referenz.py data.json --ohne-fit`. Steht «GESAMT: bestanden» da, ist B übernommen. Sonst
     `cp work/vor_b.json data.json` (die Bestätigung bleibt in `eingang/` liegen) und Silas kurz informieren (Grund aus der Ausgabe, ohne Werte).
   - Meldet `einlesen` «abgelehnt …» (Demo, fremd, nicht entschlüsselbar): nie löschen, Silas kurz informieren.
   **An Garmin senden (V6.6, garmin-senden-1.0, von Silas am 13.11.2026 freigegeben, Entscheid E3; Abschnitt «An Garmin senden»):** als Letztes
   in Schritt 3. Ist es vor der eingestellten Uhrzeit «Senden ab» (Planeinstellung «pe-garmin», V9.6 garmin-auto-1.0; ohne Eintrag 23:00, höchstens 23:30)
   Europe/Zurich: bis dahin warten – `plan` nennt sie in `warten_bis`, wenn ein automatischer Auftrag für morgen wartet. `git fetch origin main`; zeigt `git diff --name-only HEAD origin/main -- eingang/`
   neue Dateien: `git pull --ff-only` und den Block «Eingaben vom Handy» oben nochmals (spielt nur Neues ein). Dann
   `python3 -I tools/garmin_senden.py plan data.json > work/garmin_plan.json` und die `aktionen` der Reihe nach ausführen, wie im Abschnitt
   «An Garmin senden» beschrieben; danach `python3 -I tools/garmin_senden.py eintragen data.json work/garmin_plan.json work/garmin_ergebnis.json`
   (auch ohne Aktionen). Meldet es «GARMIN FEHLER …»: Silas kurz informieren (Titel und Grund). Fehler beim Senden brechen das Update nie ab.
   **Rad an Zwift über Intervals.icu (V9.26.0, zwift-nacht-1.0; Silas 26.11.2026):** direkt danach, gleiche Wartezeit «Senden ab». Nur wenn die Umgebungsvariable
   `INTERVALS_API_KEY` gesetzt ist (Silas trägt den Schlüssel in den Anweisungen der geplanten Aufgabe ein; nie ins Repository, nie in den Chat, nie in Meldungen):
   `python3 -I tools/zwift_senden.py lauf data.json` (nur Aufträge von heute und morgen mit Zwift-Eintrag; `plan_zwift` merkt Tag und Fassung, Upsert über `external_id`,
   nichts doppelt; entfernte Einheiten werden nicht in Intervals.icu gelöscht). Meldet es «ZWIFT FEHLER …»: Silas kurz informieren (Grund). Fehler brechen das Update nie ab;
   ist Intervals.icu aus der Umgebung gesperrt («nicht erreichbar»), die Netzfreigabe der Umgebung prüfen lassen. `data.json` danach wie gewohnt verschlüsseln.
   **Strecken an Garmin Connect (V9.14.0, strecken-senden-1.0; Abschnitt «Strecken an Garmin Connect» in `garmin.md`):** nur wenn die Aufgabenbeschreibung des Updates ihn ausdrücklich nennt (Freigabe von Silas;
   sonst auf Zuruf im Chat), danach `python3 -I tools/strecken_senden.py plan data.json work/strecken > work/strecken_plan.json`. Je Aktion `upload_course` und `get_courses` zum Zurücklesen,
   `python3 -I tools/strecken_senden.py eintragen data.json work/strecken_plan.json work/strecken_ergebnis.json`, `work/strecken/` löschen. Nur Garmin Connect, nie aufs Gerät, nie löschen; Fehler brechen das Update nie ab
   («STRECKEN FEHLER …»: Silas kurz informieren, ohne Routennamen in Commit-Texten).
3c. **Alltags-Puls (V9.59.0, alltag-puls-1.0; lesend auf Garmin):** `get_heart_rates(heute)` (2-Minuten-Reihe, ca. 25 KB) als Datei speichern (kommt das Ergebnis nicht als Datei, schreibe es unverändert nach `work/hr.json`; nötig sind nur `calendarDate` und `heartRateValues`), dann
   `python3 -I tools/wellness.py puls data.json <pfad>` – NACH dem Einspielen der Einheiten (Schritt 3), weil deren Zeitfenster aus dem Band-Puls fallen. Das Werkzeug ergänzt in
   `data.json` am Tag `pulsAlltag` (Minuten je 5-bpm-Stufe ab 70 bpm; nicht die Reihe) und meldet «PULS: …». Schlägt der Abruf fehl oder ist die Antwort leer, meldet es «übersprungen»:
   kein Abbruch, nichts schätzen. Das Nacht-Update um 22:56 holt den ganzen Tag, nichts rückwirkend.
4. `SPUREN_PW=… node tools/crypt.mjs encrypt data.json data.enc.json`.
   **Datenformat (V9.99.89, datenformat-2.0):** `encrypt` schreibt jetzt Format v2 (erst gzip, dann verschlüsselt; Meldung «Format v2», Datei rund ein Viertel so gross), prüft die neue Datei vor dem Schreiben (wieder öffnen, mit der Eingabe vergleichen) und ersetzt `data.enc.json` erst am Ende. `decrypt` und alle anderen Werkzeuge (`serien_crypt.mjs`, `archiv.mjs`) lesen v1 und v2; nichts am Ablauf ändert sich. Nur zum Zurückgehen: `encrypt data.json data.enc.json --v1`.
   **Sekundenreihen (V5.7.1, von Silas am 8.11.2026 freigegeben):** `SPUREN_PW=… node tools/serien_crypt.mjs --nacht` (nur neue oder
   tatsächlich geänderte Reihen aus `work/serien/`, atomar geschrieben, nichts gelöscht oder umbenannt), dann
   `SPUREN_PW=… node tools/serien_pruefen.mjs --nacht --git` (Konsistenz und Datenschutz, siehe «Sekundenreihen»).
   - Beide ohne Fehler und letzte Zeile «PRÜFUNG REIHEN: bestanden» → `git add data.enc.json serien/`.
   - Sonst: `git checkout -- serien/ && git clean -fdq -- serien/` (die bisherigen Dateien bleiben unverändert), nur `data.enc.json`
     stagen, Commit-Nachricht mit dem Zusatz « (Reihen nicht übernommen)» und Silas kurz informieren (Grund aus der Ausgabe, ohne Daten).
   **Eingang aufräumen (V5.9.3):** `node tools/eingang.mjs aufraeumen work/eingang_dateien.json` (mit `--mit-b`, wenn B übernommen wurde;
   entfernt mit `git rm` nur die eingespielten Dateien und Testdateien), dann `SPUREN_PW=… node tools/eingang.mjs pruefen --git`
   («PRÜFUNG EINGANG: bestanden»; sonst Silas den Grund nennen). Die Löschungen gehören in denselben Commit wie `data.enc.json`.
   Nie `data.json` oder etwas aus `work/` committen. Commit «Nacht-Update JJJJ-MM-TT», auf `main` pushen. Scheitert der Push (neue Eingaben
   vom Handy während des Updates), einmal `git pull --rebase` und erneut pushen; die neuen Dateien spielt das nächste Update ein.

   **Enduco aufräumen (V9.37.0, enduco-aufraeumen-1.0; Zweck: Garmin-Bibliothek schlank halten, der Inhalt bleibt als Vorlage in `enduco_bib`).**
   **Freigabe (Silas, 3.12.2026, im Chat: «aufräumen ja»):** zuerst ein Lauf von Hand (gemacht, 10 Doppelkopien), dann ausdrücklich auch das nächtliche Aufräumen im Nacht-Update
   (Schritt 9 der geplanten Aufgabe). Höchstens 10 Löschungen je Nacht, nur was `bibliothek.py aufraeumen` im Plan nennt.
   Ablauf, immer **nach** dem erfolgreichen Push, damit nur gelöscht wird, was auf `main` steht:
   1. `get_workouts` (Datei, Pfad merken) und `get_scheduled_workouts(morgen, morgen + 180 Tage)` (Datei) abrufen; schlägt eines fehl: nichts löschen.
   2. `SPUREN_PW=… node tools/crypt.mjs decrypt data.enc.json work/main.json` (der Stand von `main`, nicht die Arbeitsdatei), dann
      `python3 -I tools/bibliothek.py aufraeumen work/main.json <get_workouts> <get_scheduled_workouts>`. Die Ausgabe ist der Plan (`plan`, höchstens 10).
      Nur Enduco, nie «IN · », nur «übernommen» (Volltext und Schritte stehen auf `main`), nie ein Workout mit Termin heute oder früher, nie eines mit
      Eintrag ab morgen (ausser einer Doppelkopie, deren älteres Gegenstück am selben Tag ebenfalls eingeplant ist), nie eine ID, die ausserhalb von
      `enduco_bib` in den Daten steht. Doppelte (gleicher Titel, gleiche Schritte) zuerst, das ältere bleibt.
   3. Je Plan-Eintrag: `austragen` mit `unschedule_workout(scheduled_workout_id)`; dann alle IDs des Plans mit `delete_workouts(confirm=false)` ansehen
      (Anbieter muss überall «Enduco» sein, sonst abbrechen) und mit `confirm=true` löschen.
   4. Zurücklesen: erneut `get_workouts`; jede gelöschte ID muss fehlen, jedes ältere Gegenstück noch da sein. Stimmt etwas nicht: Silas melden.
   5. `git pull --rebase`, `data.enc.json` neu entschlüsseln (`work/data.json`), `python3 -I tools/bibliothek.py geloescht work/data.json <IDs>`, verschlüsseln,
      Commit «Enduco aufräumen JJJJ-MM-TT» (nur `data.enc.json`), pushen. Der Bibliothekseintrag bleibt mit Text und Schritten erhalten, nur `geloescht` kommt dazu.
   Höchstens ein Lauf je Nacht, höchstens 10 Löschungen. Sind `offen` (Workouts ohne Schritte) noch nicht fertig, trotzdem aufräumen: es trifft nur,
   was schon gesichert ist. Meldung an Silas nur bei einem Fehler; sonst keine.

   **Enduco von Hand importieren (enduco-gesichert-1.0, 22.12.2026, Silas im Chat):** Einträge in `planned` mit `"gesichert": true` sind auf der Seite gesichert und in Garmin gelöscht. `merge_daily.py` behält
   sie beim Ersetzen des Zeitraums (für den Planvergleich); nur dieselbe Workout-ID am gleichen Tag aus dem Kalender ersetzt sie. Reihenfolge immer: Schritte und Volltext in die Bibliothek (`enduco_schritte`), pushen,
   erst dann in Garmin löschen (Liste zeigen, Ja von Silas), danach `bibliothek.py geloescht`.

### Format `work/new.json`
```json
{
  "activities": [{"garmin_id": 0, "name": "", "type": "road_biking", "start_local": "2026-10-30T18:30:00",
                  "duration_s": 0, "distance_m": 0, "elev_gain_m": 0, "avg_hr": 0, "max_hr": 0,
                  "avg_power": null, "np": null, "hr_zones_s": [z1, z2, z3, z4, z5], "notiz": null, "workout_rpe": null, "workout_feel": null,
                  "training_effect": null, "anaerobic_training_effect": null, "training_effect_label": null}],
  "notizen_garmin": {"25000000000": "Text der Notiz wie in Garmin", "25000000001": null},
  "selbst_garmin": {"25000000000": {"workout_rpe": 60, "workout_feel": 75}, "25000000001": {"workout_rpe": null, "workout_feel": null}},
  "te_garmin": {"25000000000": {"training_effect": 3.4, "anaerobic_training_effect": 1.2, "training_effect_label": "LACTATE_THRESHOLD"}},
  "days": [{"date": "2026-10-30", "hrv": 0, "rhr": 0, "sleepH": 0, "sleepScore": 0, "sleepStress": 0, "kcalOut": 0, "kcalAktiv": 0, "schritte": 0,
            "kcalIn": 0, "protein": 0, "carbs": 0, "fat": 0, "readiness": 0, "readinessLevel": "MODERATE", "bodyBattery": 0,
            "bbSleep": 0, "bbHigh": 0, "bbLow": 0, "stress": 0, "stressHighMin": 0}],
  "weights": [{"date": "2026-10-30", "kg": 0, "ts_gmt": 0}],
  "planned": [{"date": "2026-11-02", "title": "", "sport": "rad", "dur_s": 3600, "wid": 0, "quelle": "Enduco über Garmin", "desc": "",
               "desc_voll": "", "geaendert": "2026-11-01T20:00:00.0", "erstellt": "2026-11-01T20:00:00.0",
               "steps": [{"type": "warmup", "end_condition": "time", "end_condition_value": 600, "target_type": "power.zone",
                          "target_value_low": 120, "target_value_high": 180}]}],
  "planned_range": ["2026-10-31", "2026-11-14"],
  "workouts_neu": [{"wid": 0, "title": "", "sport": "cycling", "dur_s": 0, "erstellt": "2026-11-08T07:39:40", "geaendert": "2026-11-08T07:39:40",
                    "desc": "", "desc_voll": "", "steps": []}],
  "enduco_schritte": [{"wid": 0, "titel": "", "sport": "swimming", "erstellt": "", "geaendert": "", "desc_voll": "", "steps": [],
                       "distanz_m": 2000.0, "pool_m": 50.0}, {"wid": 0, "fehlt": true}],
  "garmin_lebensmittel": [{"id": "", "name": "", "marke": null, "menge": 1.0, "einheit": "SERVING", "kcal": 0, "kh": 0, "zucker": null, "protein": 0, "fett": 0,
                           "natrium": null, "kalium": null}],
  "food_logs": [{"date": "2026-11-08", "dailyCalories": 0, "dailyCarbs": 0, "hydration": {"valueInML": 0, "activityIntakeInML": 0, "sweatLossInML": 0, "lastEntryTimestampLocal": ""},
                 "items": [{"logId": "", "foodName": "", "brandName": null, "servingQty": 1.0, "numberOfUnits": 1.0, "servingUnit": "SERVING",
                            "calories": 0, "carbs": 0, "sodium": null, "mealName": "SNACKS", "mealTime": "10:45:00", "logTimestamp": "2026-11-08T12:52:14.000Z"}]}],
  "config": {"days_backfill": "2026-04-04", "wellness_backfill": "2026-10-20"}
}
```
`config` ist optional und wird in `data.json` übernommen (nur die angegebenen Schlüssel). `"lauf": "nacht"` bzw. `"morgen"` (V5.9.2) setzt
`updated_lauf` (die Seite zeigt «Stand 08:31 (Morgen-Update)»).
Zuordnung: `type` = Garmin-Typ aus `get_activity`; `start_local` = `start_time_local`; `duration_s` = `duration_seconds`;
`elev_gain_m` = `elevation_gain_meters`; `avg_hr` = `avg_hr_bpm`; `avg_power` = `avg_power_watts`; `np` = `normalized_power_watts`;
Tage: `hrv` = `avg_overnight_hrv`, `rhr` = `resting_heart_rate_bpm`, `sleepH` = `sleep_hours`, `sleepScore` = `sleep_score`,
`sleepStress` = `avg_sleep_stress`, `kcalOut` = `total_calories` (nur abgeschlossene Tage), V9.47.0 (alltag-1.0, `tools/wellness.py`): `kcalAktiv` = `active_calories` und `schritte` = `steps` aus derselben Abfrage `get_stats_range` (nur abgeschlossene Tage mit Daten, nie der laufende Tag; `python3 -I tools/wellness.py alltag <datei>` macht aus einer gespeicherten Antwort die Tage für new.json; nur eine Anzeige der Seite «Alltag» an Tagen ohne Einheit, in keine Last, Fitness, Form oder Ampel eingerechnet), Ernährung nur für abgeschlossene Tage mit
`item_count` ≥ 4. V6.1 (wellness-1.0, `tools/wellness.py`): `readiness` = `score`, `readinessLevel` = `level` aus `get_morning_training_readiness`;
aus `get_user_summary`: `bodyBattery` = `bodyBatteryAtWakeTime`, `bbSleep` = `bodyBatteryDuringSleep`, und nur für abgeschlossene Tage
`stress` = `averageStressLevel`, `stressHighMin` = `highStressDuration` ÷ 60 (gerundet), `bbHigh` = `bodyBatteryHighestValue`,
`bbLow` = `bodyBatteryLowestValue`; negative Garmin-Werte = fehlend (`null`). V8.4 (nacht-1.0, `tools/wellness.py nacht`): `atem` = `averageRespirationValue`,
`haut` = `avgSkinTempDeviationC` (nur mit `skinTempDataExists`), `spo2` = `averageSpO2Value`, `spo2min` = `lowestSpO2Value`, `schlafBedarf` = `sleepNeed.actual` (Minuten). Notiz: `notiz` bzw. `notizen_garmin` = `description` aus `get_activity`; Selbsteinschätzung (V8.1): `workout_rpe`, `workout_feel` aus `get_activity` (Garmin 10–100 bzw. 0–100).
Gewicht: `weight_kg`, `ts_gmt` = `timestamp_gmt` (alle Messungen; das Skript nimmt pro Tag die Morgenmessung).
Leere Werte als `null`. Unbekannte Felder weglassen. Werte nie schätzen.

## Morgen-Update (V5.9.2, morgen-1.0, seit 16.11.2026 täglich 07:00 und 11:00; lesend auf Garmin bis auf den Schritt «Ampel» seit V7.4)
Zweck: das Workout des Tages und die Werte der letzten Nacht auf «Heute», bevor Silas trainiert (er exportiert Enduco-Workouts oft erst am
Morgen nach Garmin). Keine Aktivitäten, keine FIT-Dateien, keine Sekundenreihen – das bleibt beim Nacht-Update. Nach Garmin geschrieben wird nur
im Schritt «Ampel» (V7.4, Entscheid A7 vom 16.11.2026, gebaut am 17.11.2026): die eigene harte Einheit des Tages durch ihre lockere Fassung ersetzen.
Enduco-Workouts werden nie geändert. Jeder Abruf, der fehlschlägt, wird weggelassen: kein Abbruch, keine Nachricht.
1. `SPUREN_PW=… node tools/crypt.mjs decrypt data.enc.json data.json`
2. Über die Garmin-Verbindung, Zuordnung der Felder wie im Nacht-Update:
   - `get_sleep_summary_range` von gestern bis heute → `days` mit nur `hrv`, `rhr`, `sleepH`, `sleepScore`, `sleepStress` (Nächte ohne Werte weglassen).
   - `get_stats_range` für heute → `rhr` von heute, falls es im Schlaf fehlt. Kein `kcalOut` und keine Ernährung: der Tag läuft noch.
   - V6.1: `get_morning_training_readiness(heute)` → `readiness`, `readinessLevel`; `get_user_summary(heute)` → nur `bodyBattery`, `bbSleep`;
     `get_user_summary(gestern)` → `stress`, `stressHighMin`, `bbHigh`, `bbLow` (und `bodyBattery`, `bbSleep`) für gestern. Kein Nachholen.
   - V8.4 (nacht-1.0): `get_sleep_data(heute)` als Datei → `python3 -I tools/wellness.py nacht <pfad>` → zusätzlicher Eintrag in `days` (wie im Nacht-Update).
   - `get_scheduled_workouts` heute bis +14 Tage, je Einheit mit `workout_id` `get_workout_by_id` → `planned` und `planned_range`,
     genau wie im Nacht-Update (Workout-Schritte V5.7).
   - `get_workouts` → `workouts_neu` wie im Nacht-Update (Enduco, letzte 2 Tage, nicht im Kalender, höchstens 5); den Pfad der gespeicherten
     Antwort für die Enduco-Bibliothek merken (V6.5).
3. `work/new.json` mit `"lauf": "morgen"` und nur diesen Feldern schreiben, `python3 -I tools/merge_daily.py data.json work/new.json` (ohne
   fit.jsonl), dann `python3 -I tools/bibliothek.py liste data.json <pfad der get_workouts-Antwort>` (V6.5; ohne Datei weglassen, kein Nachholen). Danach die Eingaben vom Handy wie im Nacht-Update (Schritt 3 «Eingaben vom Handy», mit Bestätigungen und Prüfung).
   **Ampel (V7.4, ampel-plan-1.0, Entscheid A7):** als Letztes in Schritt 3. `node tools/ampel_heute.mjs data.json > work/ampel_heute.json` (Entscheid von
   heute mit den Morgenwerten und dem Check-in, gleiche Regeln wie die Seite), dann `python3 -I tools/merge_daily.py data.json work/ampel_heute.json`
   (speichert ihn als `ampel_anpassung`, wenn er neu ist oder sich geändert hat; «Trotzdem wie geplant» vom Handy bleibt). Dann
   `python3 -I tools/garmin_senden.py ampel data.json > work/garmin_plan.json`: nur bei «vorsichtig» oder Krankheitszeichen und ohne «Trotzdem» stehen dort
   (seit V9.8, ampel-plan-1.3: bei «vorsichtig» erst, wenn Silas auf der Seite «Akzeptieren» gedrückt hat; sonst Hinweis «Vorschlag noch nicht akzeptiert – nichts ersetzt»)
   Aktionen – je eigene Einheit von heute in Garmin, deren Auftrag eine lockere Fassung trägt, `hochladen` (lockere Fassung, mit Rücklese) und danach
   `austragen` (die harte, mit `nach`). Genau diese Aktionen ausführen wie im Abschnitt «An Garmin senden» (sonst nichts), dann
   `python3 -I tools/garmin_senden.py eintragen data.json work/garmin_plan.json work/garmin_ergebnis.json` (auch ohne Aktionen). Meldet es
   «GARMIN FEHLER …»: Silas kurz informieren («Auf der Uhr steht noch die harte Fassung – locker fahren bzw. laufen», mit Titel). Nie etwas anderes
   nach Garmin schreiben, nie für einen anderen Tag als heute, nie die harte Fassung zurücksetzen; Fehler hier brechen das Update nicht ab.
4. `SPUREN_PW=… node tools/crypt.mjs encrypt data.json data.enc.json`, dann «Eingang aufräumen» wie im Nacht-Update (keine Sekundenreihen).
   Commit «Morgen-Update JJJJ-MM-TT» mit `data.enc.json` (und den Löschungen in `eingang/`), auf `main` pushen. Scheitert der Push: einmal
   `git pull --rebase`, erneut pushen. Gibt es dabei einen Konflikt in `data.enc.json`: `git rebase --abort`, `git reset --hard origin/main`,
   Schritte 1, 3 und 4 mit dem schon geschriebenen `work/new.json` wiederholen und pushen.
5. Schlägt Entschlüsseln, `merge_daily.py` oder auch der zweite Push fehl: nichts committen (`data.enc.json` bleibt unverändert) und Silas
   kurz informieren. Klappt alles: keine Nachricht.
Das Nacht-Update danach ersetzt dieselben Tage, Workouts und `workouts_neu` (nichts doppelt).

## Tag-Update (V9.7, tag-update-1.0, seit V9.33.0 tag-update-1.1 mit Sekundenwerten von heute; Silas 22.11.2026: Belastung tagsüber aktuell; täglich stündlich um :15 von 08:15 bis 22:15, auch um 11:15 (seit 5.12.2026; vorher fehlte 11:15, weil um 11:00 das Morgen-Update läuft, das aber keine Einheiten bringt – so blieb die Belastung von 11:00 bis 12:15 ohne den Stand der Einheiten) – seit 5.12.2026 auf Wunsch von Silas («geht das, die Daten alle 1 h zu aktualisieren?»; zuerst um 09:15 ergänzt, dann stündlich), nachts 23:00–06:59 läuft nur das Nacht-Update um 22:56 (vorher seit 3.12.2026 13:15, 15:15, 17:15, 19:15, 21:15 und 22:15 Uhr, von Silas freigegeben; vorher kurz vor 13, 15, 17, 19 und 21 Uhr; der Lauf um 22:15 holt Einheiten, die erst spät von Zwift oder der Uhr bei Garmin ankommen); lesend auf Garmin, ausser dem Schritt «Heute senden» seit V9.24.4)
Zweck: die Ringe (Erholung, Schlaf, Belastung) und das Widget tagsüber aktuell halten. Bis V9.6 stand die Belastung bis zum Nacht-Update auf «offen».
Das Tag-Update spielt die Einheiten von heute ein (Dauer, Distanz, Höhenmeter, Puls, Leistung, Zonen, daraus die Last). **Seit V9.33.0 (tag-update-1.1, Etappe B5, Zwift-Fahrten kommen oft erst später bei Garmin an)
auch die FIT-Sekundenwerte** der Einheiten von heute (Rad, Rad indoor/Zwift, Lauf; Schritt 2b), damit der Explorer sofort Sekundenreihen hat und «Laktat eintragen» geht; das
Nacht-Update danach ergänzt dieselben Einheiten (gleiche Garmin-ID, nichts doppelt) mit Wetter, Ernährung und Schwimmen. **Nach Garmin wird nur im Schritt «Heute senden»
(Schritt 1b und 3b, V9.24.4, von Silas am 25.11.2026 freigegeben) geschrieben**, sonst nichts; auch nicht der Schritt «Ampel» (der gehört zum Morgen-Update). Von den Eingaben
vom Handy wird einzig der Auftrag «heute» von heute übernommen; `eingang/` bleibt unberührt (Morgen- und Nacht-Update räumen auf).
Jeder Abruf, der fehlschlägt, wird weggelassen: kein Abbruch.
1. `SPUREN_PW=… node tools/crypt.mjs decrypt data.enc.json data.json`
1b. **Heute senden (V9.24.4, heute-senden-1.0):** `SPUREN_PW=… node tools/eingang.mjs einlesen` (nur lesen, nichts löschen). Gibt es `work/eingang_a.json`:
   `python3 -I tools/garmin_senden.py heute_filtern work/eingang_a.json work/eingang_heute.json`. Meldet es «HEUTE-AUFTRÄGE: 1» (oder mehr):
   `python3 -I tools/merge_daily.py data.json work/eingang_heute.json` – das spielt nur diese Aufträge ein (Modus «heute», Datum heute, geprüft wie jeder Auftrag), sonst
   nichts aus dem Eingang. Dieselbe Eingabe spielt das Nacht-Update später nochmals ein: der erledigte Auftrag bleibt, nichts wird doppelt gesendet.
2. Über die Garmin-Verbindung, Zuordnung der Felder wie im Nacht-Update:
   - **`activities` nur bei Antwort (V9.99.103, akt-stand-2.0):** `get_activities_by_date` von heute bis heute (alle Seiten); hat der Abruf geantwortet, steht `"activities"` in `work/new.json` (auch `[]`, wenn heute noch nichts war); ist er fehlgeschlagen, wird das Feld weggelassen, nicht `[]` geschrieben, dann bleibt `akt_stand` stehen. Je Einheit `get_activity` (Leistung, NP, Höhenmeter, Dauer, `description` als `notiz`, `workout_rpe`,
     `workout_feel`, `training_effect`, `anaerobic_training_effect`, `training_effect_label`) und `get_activity_hr_in_timezones` (Zeit in Zone 1–5). Kein Wetter, keine Ernährung.
2b. **Sekundenwerte von heute (V9.33.0, tag-update-1.1):** für jede Einheit von heute mit Sportart Rad (auch Rolle/Zwift) oder Lauf, die in `data.json` noch kein Feld `mv` oder `t0` hat
   (höchstens 4 je Lauf, neueste zuerst): wie im Nacht-Update «FIT-Sekundenwerte je neue Aktivität» (a: `get_activity_fit_data(include_records=true)`, b: `get_activity_fit_messages(…)`,
   c: `python3 -I tools/fit_nacht.py <id> <pfad_a> <pfad_b> >> work/fit.jsonl`; schlägt ein Abruf fehl: `fit_nacht.py <id> fehlt`, kein Abbruch). Schwimmen und andere Sportarten bleiben beim Nacht-Update.
   - Tageswerte wie im Morgen-Update: `get_sleep_summary_range` gestern bis heute, `get_morning_training_readiness(heute)`, `get_user_summary(heute)` (nur `bodyBattery`,
     `bbSleep`), `get_sleep_data(heute)` als Datei → `python3 -I tools/wellness.py nacht <pfad>`.
3. `work/new.json` mit `"lauf": "tag"` und nur diesen Feldern schreiben, dann `python3 -I tools/merge_daily.py data.json work/new.json work/fit.jsonl` (ohne dritte Datei, wenn 2b nichts ergab). Das Protokoll `fit_log` führt
   den Lauf unter dem Schlüssel `tag` (höchstens 30), nie als «nacht». Die Seite zeigt
   «Stand hh:mm (Tag-Update)», die Belastung als «Bisher heute» (der Tag läuft noch) statt «offen».
3c. **Alltags-Puls (V9.59.0, alltag-puls-1.0; lesend auf Garmin):** `get_heart_rates(heute)` als Datei speichern (kommt das Ergebnis nicht als Datei, unverändert nach `work/hr.json` schreiben; nötig sind nur `calendarDate` und `heartRateValues`), dann
   `python3 -I tools/wellness.py puls data.json <pfad>` – nach Schritt 3 (die Einheiten von heute müssen eingespielt sein, ihre Zeitfenster fallen aus dem Band-Puls: das Band misst in
   Einheiten oft viel zu tief, dort zählt nur die Einheit). Gespeichert wird je Tag nur `pulsAlltag` (Minuten je 5-bpm-Stufe ab 70 bpm, gezählte und ausgenommene Minuten, letzter Punkt);
   jedes Update ersetzt die Fassung vom letzten. Die Seite zählt daraus «davon Alltag» zur Belastung (nur Anzeige, nicht in Fitness, Form, Ampel, Tagesform oder Coach). Schlägt der Abruf
   fehl oder ist die Antwort leer: «übersprungen», kein Abbruch.
3b. **Heute senden:** `python3 -I tools/garmin_senden.py plan data.json --heute > work/garmin_plan.json`. Stehen dort `aktionen`, genau diese ausführen wie im Abschnitt
   «An Garmin senden» in `garmin.md` (hochladen mit Rücklese, einplanen, austragen; nie etwas anderes, nie ein anderer Tag als heute, nie Enduco), das Ergebnis je `nr` in
   `work/garmin_ergebnis.json`, dann `python3 -I tools/garmin_senden.py eintragen data.json work/garmin_plan.json work/garmin_ergebnis.json`. Keine Aktionen: nichts tun.
   Ein Fehler beim Senden bricht das Tag-Update nicht ab (der Auftrag steht dann auf «fehler», die Seite zeigt es; das nächste Update versucht es nicht von selbst nochmals –
   Silas sendet neu oder sagt es im Chat).
4. `SPUREN_PW=… node tools/crypt.mjs encrypt data.json data.enc.json`. **Entstanden in 2b Sekundenreihen** (`work/serien/`): `SPUREN_PW=… node tools/serien_crypt.mjs --nacht`, dann
   `SPUREN_PW=… node tools/serien_pruefen.mjs --nacht --git`; bei «PRÜFUNG REIHEN: bestanden» `git add data.enc.json serien/`, sonst wie im Nacht-Update `git checkout -- serien/ && git clean -fdq -- serien/` und
   nur `data.enc.json` (Zusatz « (Reihen nicht übernommen)»). Commit «Tag-Update JJJJ-MM-TT hh:mm» mit `data.enc.json` (und `serien/`), sonst nichts, auf `main` pushen. Scheitert der Push:
   einmal `git pull --rebase`, erneut pushen; bei einem Konflikt in `data.enc.json` wie beim Morgen-Update (`git rebase --abort`, `git reset --hard origin/main`, Schritte 1, 1b (mit der
   schon geschriebenen `work/eingang_heute.json`, ohne nochmals zu lesen), 3 und 4 mit dem schon geschriebenen `work/new.json` wiederholen). **Wurde in 3b schon gesendet:** nichts
   nochmals an Garmin schicken, sondern `python3 -I tools/garmin_senden.py eintragen data.json work/garmin_plan.json work/garmin_ergebnis.json` mit den schon vorhandenen
   Dateien erneut ausführen (sonst stünde die Einheit doppelt in Garmin).
5. Fehler: nichts committen (`data.enc.json` bleibt unverändert); das nächste Tag-Update holt nach. Eine kurze Nachricht an Silas nur beim letzten Lauf (22:15, Start nach 22:00 Ortszeit) und nur, wenn
   Entschlüsseln, Einspielen oder der zweite Push dabei scheitert. Klappt alles: keine Nachricht.
Das Morgen-Update am nächsten Tag und das Nacht-Update ersetzen dieselben Tage und Einheiten (nichts doppelt).

### Stand der Daten auf der Seite (V9.49.0, stand-1.0)
Silas 5.12.2026: «zeigen, seit wann das letzte Mal aktualisiert wurde», «die Seite scheint nicht aktualisiert zu haben». Die Seite lädt `data.enc.json` nur beim Start der App; auf dem iPhone war die Kopfzeile «Stand …» ausgeblendet.
- Unter dem Datum der Karte «Erholung, Schlaf, Belastung» (Analyse und Heute) steht **«Daten: Morgen-Update 07:04 · vor 54 min · nächstes ca. 09:15»** (Art und Uhrzeit des letzten Laufs aus `updated`/`updated_lauf`). Tagsüber (8–22 Uhr) länger als 2,5 Stunden ohne Update: Zeile in Warnfarbe «– ein Update ist ausgefallen». Nachts ist ein hohes Alter normal.
- Die Zeiten für «nächstes ca.» stehen in `FK.UPDATE_ZEITEN` (formkurve.js): **07:00, 08:15, 09:15, 10:15, 11:00, 12:15, 13:15, 14:15, 15:15, 16:15, 17:15, 18:15, 19:15, 20:15, 21:15, 22:15, 22:56**. Wer die Zeiten der geplanten Aufgaben ändert, ändert sie dort mit (und im Test `tests/test_v9490.cjs`).
- Kehrt man in die App zurück (`visibilitychange`), wird das Alter neu gerechnet; höchstens alle 3 Minuten ein Kopfabruf (HEAD) auf `data.enc.json`: ist die Datei neuer, erscheint oben **«Neue Daten vom Update – antippen zum Aktualisieren»**. Kein automatisches Neuladen; nicht in der Demo.

## Monatlicher Garmin-Export (FIT, volle Genauigkeit inkl. GPS-Spuren)
Silas lädt `UploadedFiles_0-_Part*.zip` hoch. Jedes ZIP in einen eigenen, leeren Ordner ausserhalb des Repos entpacken und (V6.5) unverändert
im privaten Archiv ablegen (Abschnitt «Archiv», Art `garmin-export`).
1. `python3 -I tools/classify.py <rohordner> work/files.json`
2. `python3 -I tools/parse_activities.py work/files.json work/acts_raw.json`
3. entschlüsseln, `python3 -I tools/import_export.py data.json work/acts_raw.json`.
   Die FTP-Probe (`ftp_est`, `ftp_e`, `ftp_dev`) bleibt wie zuletzt berechnet; neu nur mit `--ftp-neu`, wenn Silas das will.
   Neu je Aktivität: Zeitbegriffe `el mv st nst un rc ac us` (zeit-1.0); Stufentests aus den Sekundenwerten unter `stufen`;
   V5: `t0` (Start, Unix), `dr` (Drift 1./2. Hälfte), `sp` (Lauf-Abschnitte 0–5/5–10/10–20 min/Rest), ausdauer-1.0.
   Danach `python3 -I tools/migrate_v5.py data.json` (Schwellen neu, V5-Listen vorhanden).
   V5.3: `python3 -I tools/kalibrierung.py data.json --files work/files.json` (persönliche Zeitmodelle, Hold-out) und
   `python3 -I tools/bestleistungen.py data.json --files work/files.json` (Lauf-Bestleistungen). Fehlt `pdc` bei älteren Aktivitäten:
   `python3 -I tools/nachfuellen.py data.json work/acts_raw.json pdc`.
   V5.5: `python3 -I tools/entwicklung.py data.json --files work/files.json --nur-fehlende` (Blöcke `eb` für «Meine Entwicklung»).
   V5.6: `python3 -I tools/serien.py data.json --files work/files.json --nur-fehlende` (Reihen für den Explorer, Workout-Abgleich `wk`,
   Ermüdung `fr`; ändert nur diese drei Felder). Nach einer Regeländerung bei `wk`/`fr`: ohne `--nur-fehlende`, mit `--ohne-reihen`.
4. Prüfen: `python3 -I tools/check_referenz.py data.json --files work/files.json --raw-acts work/acts_raw.json`
   (Referenzsatz, Handwerte, Stufen, alle Aktivitäten). «GESAMT: bestanden» muss dastehen; sonst Silas die Liste zeigen.
5. verschlüsseln, dann `SPUREN_PW=… node tools/serien_crypt.mjs` (nur neue/geänderte Reihen; Reihen unter altem Namen werden auf die gid
   umbenannt; entfernt verwaiste, bricht das Löschen ab, wenn mehr als 5 % verwaist wären) und
   `SPUREN_PW=… node tools/serien_pruefen.mjs --git` («PRÜFUNG REIHEN: bestanden»), `data.enc.json` und `serien/` committen, pushen.


## Eingaben von der Seite (V5: Fueling, Befinden, Tests vom Handy, Koppelläufe, Pläne, B1)
**Seit V5.9.3 der Normalfall: «Direkt speichern»** (Abschnitt «Eingang»): Jede Eingabe geht verschlüsselt nach `eingang/`, Morgen- und
Nacht-Update spielen sie ein. Der Export bleibt der Rückweg (ohne Schlüssel, ohne Netz, anderes Gerät):
Auf der Seite erfasste Werte bleiben verschlüsselt auf dem Gerät, bis Silas «Exportieren» tippt und die Datei
`spuren-eingaben-….json` im Chat schickt (sie ist mit dem Seitenpasswort verschlüsselt). Einspielen:
1. Datei in einen eigenen Ordner ausserhalb des Repos kopieren, entschlüsseln: `SPUREN_PW=… node tools/eingaben.mjs <datei> work/eingaben.json`
2. `python3 -I tools/merge_daily.py data.json work/eingaben.json` (ersetzt Einträge mit gleicher ID, alte Fassung ins `audit`; nichts doppelt).
3. Enthält die Datei `laktat_bestaetigt` (Schritt B1), werden diese Vorschauen zu `lactate`. Danach `python3 -I tools/migrate_v5.py data.json`
   (rechnet `schwellen` neu) und `python3 -I tools/check_referenz.py …` laufen lassen.
4. Test-Entwürfe vom Handy (`test_entwuerfe`) sind nur Vorschau: mit der FIT-Datei über `tools/laktat_vorschau.py --extra` zuordnen, Silas zeigen.
5. verschlüsseln, nur `data.enc.json` committen, pushen.
Demo-Exporte (`"demo": true`) werden abgelehnt.
V5.5: Der Export enthält auch `pb` (offizielle Bestzeiten → `pb_offiziell`), `css` (CSS-Tests → `css_tests`, Zeiten von Hand, Korrektur
ersetzt mit Audit) und `fehler` (Fehlerboard → `fehlerboard`). `fueling_quellen` (geprüfte Garmin/FIT-Quellen, A15) nur nach einer neuen
Prüfung ersetzen; nie Einnahmen aus Garmin schätzen oder ergänzen. V5.7.2: Einnahmen aus Garmin nur aus dem Ernährungsprotokoll mit Uhrzeit
(`fueling-garmin-1.0`: nur Rad/Laufen ab 40 min, Tag stimmt mit den Tageswerten, Uhrzeit zwischen Start und Ende, erst danach erfasst); eigene Fueling-Einträge haben
Vorrang, auf der Seite bearbeitete Garmin-Einträge (`geaendert`) werden nie überschrieben.
V6.1 (notizen-1.0): Verpflegung aus der Garmin-Notiz einer Aktivität nur als Vorschau `fueling_vorschau` («fn-<gid>», Werte laut Notiz,
Summe gegen «Total»); zu `fueling` wird sie erst, wenn Silas den Eintrag auf der Seite speichert (kommt als `fueling_add` «fn-…» zurück).
Gibt es zur Einheit schon einen Fueling-Eintrag, entsteht keine Vorschau; nie aus der Notiz etwas ergänzen oder schätzen.
V5.6: zusätzlich `rpe` (→ `rpe`; seit V8.1 nachher-1.0 auch aus «Nach dem Training»: ID = Aktivität, dazu `gefuehl` (sehr schwach … sehr stark wie die Uhr),
`erwartung` leichter/wie erwartet/schwerer, `intervalle` alle/nicht alle/keine, `notiz`, `rpe_uhr`/`feel_uhr` = Vorschlag der Uhr; ältere Felder bleiben; nachher-1.1 (V8.1.1) ab 60 min ausser Schwimmen und Krafttraining auch `magen` ok/leicht/stark und
`energie` gut/nachgelassen/leer), `intervalle` (Korrekturen von Hand → `intervall_korr`), `laktat_punkte` (Laktat einem Abschnitt
zugeordnet → `laktat_punkte`, Status «vorschau») und `saison` (Stunden «jetzt»/«Spitze» → `saison_plan`); gleiche ID ersetzt mit Audit.
V9.99.6 (rennen-erfassen-1.0): `rennen` (Rennen von der Seite, Analyse → Rennen → `rennen_add`) und `rennen_entfernt` (gelöschte Kennungen) → `D.rennen_ergebnisse`; `merge_daily.rennen_pruefen` verlangt Kennung, Name, Datum, Sportart lauf/rad/triathlon, 1–5 Aktivitäten, die in `activities` stehen (sonst «nicht übernommen» in der Ausgabe, nichts wird geschrieben); gleiche Kennung ersetzt mit Audit, Entfernen mit Audit. Die Liste der Pläne (`config.races`) bleibt davon unberührt.
V5.7: `startorte` (ganze Liste → `startorte`, alte Fassung ins Audit) und `trainingsrouten` (gewählte Vorschläge → `trainingsrouten`, gleiche
ID ersetzt mit Audit). Startorte und Routen nur verschlüsselt (data.enc.json), nie offen ins Repository.
V6.6: `garmin_senden` (Auftrag «An Garmin senden» je Tag → `garmin_senden_add` → `garmin_auftraege` mit `status` «offen»; `garmin_senden.pruefen`:
ID «gs-<Datum>», modus senden/auto/aus, Tag vom Erstellen bis eine Woche voraus, Workouts nur Rad/Laufen/Schwimmen (1.1) mit bekannten Feldern; abgelehnte mit
Grund in `garmin_abgelehnt`; dieselbe oder ältere Fassung wird nie nochmals offen). `planwoche` (Mein Plan einer Woche → `planwoche_add` → `plan_woche`, eigenplan-1.0; `merge_daily.planwoche_pruefen`: Montag, ID «wo-<Montag>»,
Tage in der Woche, eindeutige Einheiten, Quelle vorschlag/eigen/bibliothek, Dauer 5–600 min, Tage vor der Änderung und gesperrte Tage unverändert
gegenüber dem Stand davor; gleiche Woche ersetzt mit Audit; V7.10 eigene-aktivitaet-1.0: Vorlage «eigen» mit `titel` 1–60 Zeichen, `sport` rad/lauf/schwimm/andere (bis V8.4 auch mobility), `rpe` 1–10). V6.2.2: `zonen` (auf der Seite bestätigte Zonenprofile → `zonen_add`, geprüft wie oben). V7.2: `verfuegbarkeit` (Zeit und Sportarten je Tag
«vf-JJJJ-MM-TT» oder je Wochentag «vf-wt-1…7», `entfernt` = zurücksetzen → `verfuegbarkeit_add` → `plan_verfuegbarkeit`; `merge_daily.verfuegbarkeit_pruefen`;
gleiche ID ersetzt mit Audit). V7.4: `ampel` (Entscheid der Ampel je Tag «aa-JJJJ-MM-TT» mit Ampel-Stand, Gründen, Morgenwerte ja/nein, Quelle seite/morgen-update
und optional `trotzdem` {an, am} → `ampel_add` → `ampel_anpassung`; `merge_daily.ampel_pruefen` wie `V74.pruefen`; je Tag ein Eintrag: Entscheid aus der neueren
Fassung, «Trotzdem» aus der zuletzt gedrückten, alte Fassung ins Audit). Mein Plan eigenplan-1.1: vergangene Tage einer Woche dürfen einmal mit `eingefroren: true` festgehalten werden (so, wie sie
gezeigt wurden), danach nie mehr geändert; `ganz: true` = ganze Woche gespeichert. V7.3 einheit-felder-1.0: je Einheit optional `uhrzeit` (hh:mm, 5-min-Schritte),
`gesperrt`, `metrik` (leistung/pace/puls/rpe), `drinnen`, `ein_min` (5–40, 5er-Schritte), `pausen` (0–100, 10er-Schritte, 50 = Vorlage); 1.1 (V7.5): `pool` (25/50,
nur Schwimmen, nicht Bibliothek) und `drinnen: false` bleibt (ausdrücklich draussen in einer Indoor-Phase; gespeichert wird nur, was von der Phase abweicht); geprüft mit
`merge_daily.einheit_feld_pruefen` (gleiche Regeln wie `V66.feldPruefen`); eine gesperrte Einheit wird nur entsperrt, nie verschoben, geändert oder entfernt. V9.2 eigenplan-1.3 (umplanen-1.0): optional `gestrichen` [{ vorlage, date }] je Woche (höchstens 40, Datum in der Woche), je Einheit `anker: true` und `statt` (Vorlagen-Kennung), `verteilung.fehlt` und `verteilung.frage` (Antwort «nein» mit Fingerabdruck); geprüft in `merge_daily.planwoche_pruefen`. V6.4: `modell` (gewähltes Trainingsmodell
→ `modell_add` → `plan_modell`; `merge_daily.modell_pruefen`: bekanntes Modell (seit V8.5 auch «automatisch»), Wechsel als Datum; gleiche ID ersetzt mit Audit). V6.5: `planwahl`
(«Ich folge» je Tag → `planwahl_add` → `plan_wahl`; `merge_daily.planwahl_pruefen`: Datum, ID «pw-Datum», Wahl enduco/vorschlag/frei; gleicher Tag ersetzt mit Audit).
V7.5: `planeinstellung` (je Gruppe «pe-start» {art fitness/aufteilung} und «pe-basis-schwimm»/«-rad»/«-lauf» {wert: eigene Fitness 0–200 oder null} (V7.5.2, basis-1.1),
«pe-steigerung» {wert}, «pe-sportart» {art triathlon/rad/lauf} (V8.4.1 sportart-1.0, mit `vorher`), «pe-indoor-rad»/«pe-indoor-lauf» {von, bis}, «pe-schwimm» {hilfsmittel, pool, stile (ruecken/brust), anfaenger (V7.5.1), kurs_bis (letzter Kurstag oder null), kurs_nur (V7.6.2 kurs-1.0)} → `planeinstellung_add`
→ `plan_einstellungen`; `merge_daily.planeinstellung_pruefen` wie `V75.pruefen`; gleiche ID ersetzt mit Audit, eine ältere Fassung (`geaendert`) nie; «pe-basis» mit Stunden
aus V7.5 wird abgelehnt). V7.7 aktivitaet-plan-1.0: `aktivitaet` (Aktivität draussen je Tag «ak-JJJJ-MM-TT» {art skitour/wandern/langlauf/trail, min 60–600 in 15er-Schritten, zone z1/z2, uhrzeit, notiz ≤ 300}
oder {entfernt: true} → `aktivitaet_add` → `plan_aktivitaeten`; `merge_daily.aktivitaet_pruefen` wie `V77.pruefen`; gleiche ID ersetzt mit Audit, ältere Fassung nie).
V8.3 tagescoach-1.0: `tagescoach` (Entscheid zu einem Vorschlag «co-<Datum>-<Anlass>-<Einheit>» {status angenommen/abgelehnt/zurueck, am, date, anlass, titel; angenommen
mit art, woche (Montag), option, rueck (Änderungen für V66.aendern), markiert} → `tagescoach_add` → `coach_entscheide`; `tagescoach.pruefen` wie `V83.eintragPruefen`; gleiche ID:
der spätere Zeitpunkt gilt, alte Fassung ins Audit). Die Änderung an Mein Plan kommt dabei als `planwoche` (geprüft wie jede).
V8.1.1 verpflegung-1.0: `verpflegung` (Anpassung je Einheit «vp-<Datum>-<uid>» {g_h 0–120 in 5er-Schritten, mix auto/gel/getraenk/fest, aus} oder {entfernt: true} = zurück
auf die Empfehlung → `verpflegung_add` → `plan_verpflegung`; `verpflegung.pruefen` wie `VP.pruefen`; gleiche ID ersetzt mit Audit, ältere Fassung nie) und «pe-verpflegung»
in `planeinstellung` {unterwegs, davor, danach, fruktose: Listen von Produkt-IDs aus `garmin_lebensmittel` bzw. den Fueling-Vorlagen (höchstens 60, ohne Doppel), max_g_h
30–120 in 10er-Schritten; gilt sofort, ohne `vorher` – die Listen heissen davor/danach, weil `vorher` in den Planeinstellungen die Fassung der laufenden Woche trägt}.
V7.6 kraft-plan-1.1: «pe-kraft» {aktiv, modus auto/fest (ohne = fest), tage 1–7 je einmal (auto), wt 1–7 (fest), uhrzeit, dauer 15–180 in
5er-Schritten, notiz ≤ 500} und «pe-kraft-<Montag>» {aus und/oder tag dieser Woche, uhrzeit; entfernt = wieder die Regel}; V7.6.1 «pe-lang» {rad, lauf: Wochentage 1–7 je
einmal, leer = keine Vorliebe}; «pe-start», «pe-basis-…», «pe-kraft» und «pe-lang» tragen optional `vorher` = die Fassung, die in der Woche des Speicherns
noch gilt (gleiche Regeln, mit `geaendert`, ohne eigenes `vorher`) – sie gelten ab der nächsten Woche, und `plan_einstellungen` behält je ID nur die neueste Fassung.
`rpe` mit ID «kraft-<Datum>» (sport «kraft», min, srpe, quelle garmin/plan) wie jedes RPE; die Kalibrierung rpe-1.0 lässt es aus. V6.2.3: `garmin_verlauf` (Datei aus
`tools/garmin_export.py`, auf der Seite gewählt → `garmin_export.einspielen`, nur fehlende Tageswerte; mehrere Dateien vor einem Update werden seit
V6.4.4 alle eingespielt, `garmin_verlauf` darf eine Liste sein). V5.9.3: `routen` (im Planer gespeicherte Routen → `routes`, gleiche ID ersetzt mit Audit), `routen_entfernt` (auf der Seite gelöscht → aus
`routes` entfernt, alte Fassung ins Audit), `laktat_punkte_bestaetigt` («Laktat hier» aus dem Explorer auf der Seite bestätigt → Kurzcheck in
`lactate`, Quelle «aus Explorer», Punkt «übernommen»; übernommene Punkte werden nie wieder «vorschau»). Befinden kommt aus dem Morgen-Check-in
(`befinden-2.0` seit V6.3: Schlaf → `schlaf`, Energie → `muede`, Beine → `muskel`, Kopf → `stress`, je 1–7 mit `skala: 7` (1 = sehr gut,
4 = durchschnittlich, 7 = sehr schlecht); dazu `krank`, `notiz`; gleicher Tag ersetzt mit Audit. **befinden-2.1 (V8.1):** dazu Motivation → `motivation` (1–7, auf der Seite
Pflicht, im Eintrag optional) und Schmerzen → `schmerz` {`stufe` leicht/deutlich, `ort` [Fuss, Achilles/Wade, Schienbein, Knie, Hüfte/Leiste, Oberschenkel, Rücken, Schulter,
anderes]}; ohne Schmerzen kein Feld. Ältere Einträge `befinden-1.1` (drei Fragen, 1–5,
ohne `skala`) bleiben unverändert; gerechnet wird mit dem Anteil auf der eigenen Skala, `V59L.befindenAnteil`).

## Eingang (eingang/, V5.9.3 «Direkt speichern», eingang-1.0)
- Die Seite legt jede Eingabe als `eingang/<JJJJMMTT>T<hhmmss>Z-<8 Hex>.bin` an (GitHub-Contents-API, Commit «Eingang»). Format EGS1:
  «EGS1» | IV | AES-256-GCM(Länge | gzip(JSON) | Nullen) | Tag, Seitenschlüssel wie data.enc.json, Datei auf eine Zweierpotenz ≥ 16 KiB
  aufgefüllt. Öffentlich sichtbar bleibt nur, dass und wann eine Eingabe kam. Bestätigungen (Laktat B1, Explorer) kommen in eine eigene Datei.
- Zugang: feingranularer GitHub-Schlüssel nur für sileyhunter/spuren, «Contents: Read and write», bis 1 Jahr gültig (E4; Expiration «Custom», notfalls 90 Tage – eine Auswahl «1 Jahr» gibt es bei GitHub nicht). Er liegt mit dem
  Seitenschlüssel verschlüsselt auf dem Gerät (`sf.eg.schluessel`), nie im Repository, nie im Chat. Ohne Netz oder Schlüssel wartet die Eingabe.
- **Aktivität aus Datei (V9.99.94, datei-import-1.0):** Die Seite liest eine `.fit`/`.tcx`-Datei auf dem Gerät und legt nur die Zusammenfassung (Tag, Start, Sportart, Dauer, Distanz, Höhenmeter, Ø Puls/Leistung) als Eingabe `datei_aktivitaet` in den Eingang; die Datei selbst bleibt auf dem Gerät. `tools/eingaben_lib.mjs` gibt sie als `datei_aktivitaet_add` an `merge_daily.py` weiter, das sie prüft (`datei_aktivitaet_pruefen`) und als Einheit mit `src: "datei"` in `activities` einträgt; eine Einheit, die es schon gibt (gleiche Kennung oder Tag, Sportart, Start ±3 min), wird übersprungen und gemeldet («nichts doppelt gezählt»). Abgelehnte Einträge erscheinen als «Datei-Aktivität nicht übernommen: Grund» in der Ausgabe des Einspielens (ohne Werte weitergeben).
- Nur Morgen- und Nacht-Update löschen Dateien in `eingang/`, und nur die eingespielten (`tools/eingang.mjs aufraeumen`). Abgelehnte Dateien
  (Demo, fremd, nicht entschlüsselbar) bleiben liegen und werden gemeldet. `tools/eingang.mjs pruefen --git`: nur gültige, aufgefüllte EGS1-Dateien.


