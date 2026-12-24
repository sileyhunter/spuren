## Laktatschwellen und Zonen (V5)
- `tools/schwellen.py`: LT1 = SOMC (letzte Stufe vor Anstieg ≥ 0,4), Basis + 0,5 (Basis = Mittel der ersten drei Stufen), log-log (≥ 6 Stufen);
  LT2 = Dickhuth; mod. Dmax und Dmax nur bei ausbelastetem Test. 2/4 mmol/l nur Orientierung, nie LT. Keine Extrapolation.
  Unsicherheit: 4000 Simulationen, Messfehler max(0,15 mmol/l; 7,5 %), je Test eigene Zufallsfolge. Puls an der Schwelle aus FIT (30 s vor der Entnahme).
- Nach jeder Änderung an Laktatwerten: `python3 -I tools/migrate_v5.py data.json` (rechnet `schwellen`, legt fehlende V5-Listen an, Sicherung in
  `work/backup/`, Rückweg mit `--rollback <datei>`). `check_referenz.py` prüft die Schwellen gegen `referenz.schwellen_soll`.
- Zonenprofile (`zonen`) sind versioniert und werden **nie** ohne Silas' Freigabe aus LT1/LT2 gesetzt. Neue Version nur über `"zonen_add"` mit
  `freigabe.datum`; die alte wird «ersetzt». Aktiv: «zonen-2026-11-23».
  **Ändern von Zonen durch Claude (Regel seit 23.11.2026):** nur auf Silas' ausdrücklichen Auftrag («kontrolliere/korrigiere meine Zonen»), nie von sich aus. Dann: Werte im Profil ändern, `freigabe.nachtrag`
  (Datum, Auftrag), `vorher` (Alt-Werte im Profil), Audit-Eintrag mit Alt-Werten, Rücklesung der entschlüsselten Datei, und im Chat die Alt- und Neu-Werte nennen.
  Stand der Laufzonen: vorläufig, bis ein ausbelasteter Lauf-Stufentest vorliegt (Test-Workout `IN · Lauf-Stufentest`, `tools/workouts.py`); danach das Profil nach dem Zonen-Vorschlag erneuern.
- **V6.2.2 Zonen-Vorschlag (zonenvorschlag-1.0, `js/v62.js`):** aus dem neuesten Stufentest je Sportart: Z2/Z3 = LT1, Z3/Z4 = LT2 (Mitte der
  gültigen Methoden oder gewählte Methode, Puls an der Schwelle aus FIT); Z1/Z2 und Z4/Z5 im Verhältnis der Skala nach Tønnessen et al. 2024
  (0,81/1,07 × bei Leistung und Tempo, 0,88/1,06 × beim Puls). Bestätigen nur bei bestätigtem Test (B1): die Seite legt ein Profil mit Freigabe
  an (`Inbox.data.zonen` → «Direkt speichern» → `zonen_add`). `merge_daily.py` prüft es (`zonen_pruefen`: Freigabe, lückenlose und geordnete
  Grenzen, Test in `schwellen.tests` bestätigt); Ablehnungen mit Grund in `zonen_abgelehnt` (die Seite zeigt sie). Nach einer Übernahme
  Silas daran erinnern, die Grenzen in Garmin/enduco einzutragen, und die Zonen in den Aufträgen Morgen-Briefing und Abend-Check nachführen.
  Zonen nach Garmin schreiben (`set_heart_rate_zones`) nur auf ausdrücklichen Auftrag («Garmin ja»), mit Rücklesung und den Alt-Werten im Chat; Pulszonen trägt sonst Silas selbst ein.
- **Plausibilität (V9.90.4, stufentest-plausibel-1.0, `V62.plausibel`, `V62.PLAUSIBEL`):** der Vorschlag vergleicht LT1/LT2 mit den aktiven (oder noch nicht eingespielten) Zonen, nur Leistung (Rad) und Tempo (Lauf), nie den Puls: LT2 ≥ 5 % oder LT1 ≥ 8 % tiefer → Warnung «echter Formverlust oder müder Testtag, Umfeld prüfen oder Test wiederholen»; ≥ 8 % höher → Protokoll prüfen. Der Vorschlag bleibt, übernommen wird nur mit Bestätigung. Regel ändern = Version in `V62.VERSIONS`, `tests/test_v9904.cjs`.
- **Vorherige Zonen wiederherstellen (V9.92.0, zonen-zurueck-1.0, `V62.vorherigesProfil`, `V62.zonenZurueck`):** Analyse → Laktat → Zonen-Vorschlag, unter den Vorschlägen. Legt ein neues Profil ab heute mit den Grenzen des vorherigen an (Vorgänger, sonst das am Beginn des aktiven ersetzte; nur wenn die Grenzen abweichen); nichts wird gelöscht; Weg wie bei jeder Übernahme (`zonen_add`). `methodik.herkunft` behält, woher die Grenzen stammen. Test `tests/test_v9920.cjs`.
- Zonenverteilung «Mache ich das Richtige?» nutzt die Pulsgrenzen des aktiven Profils (ab dessen Gültigkeit), davor die Garmin-Zonen.


## FTP und Trainingslast
- Auf Silas' Wunsch sind die FTP-Karten (Fortschritt «Trainingslast: Garmin-FTP …», Leistung «Rad: FTP und Watt/kg») ausgeblendet
  (`data-ausgeblendet`); Daten und Werkzeuge bleiben. Er trainiert nach Laktat und testet keine FTP.
- `tss` ist die ursprüngliche Trainingslast (Rad mit der in Garmin eingestellten FTP). Sie wird nie überschrieben.
- **V5.9.1 last-2.0 (E1):** `tl2` je Aktivität neben `tss` (`tools/last.py`, rechnet `merge_daily.py` bei jedem Einspielen für alle
  Aktivitäten neu, also auch im Nacht-Update): Rad mit NP = Timer-Dauer × (NP / LT2)² × 100, LT2 aus `config.last_ref.rad` (je Datum der
  letzte Test davor, vor dem ersten der erste, gekennzeichnet; nie FTP, keine Umrechnung zwischen Leistungsmessern); sonst `tl2` = `tss`.
  Hinterlegt seit 9.11.2026: die LT2-Vorschau aus dem Rad-Stufentest 29.4.2026, «vorläufig» (Test nicht ausbelastet; Wert nur verschlüsselt
  in den Daten, nie in Doku oder Tests). Vergleich: `python3 -I tools/last.py data.json
  --vergleich [--wochen 12] [--bis JJJJ-MM-TT]`.
- **V6.6.2 last-2.1 (Prüfbericht vom 13.11.2026, Befunde 5–7):** eine LT2 gilt nur für das System, auf dem sie gemessen wurde – `system` je Eintrag
  in `config.last_ref.rad`: «rolle» (Zwift/Indoor; ohne Angabe, alle Tests bis V6.6.1) oder «draussen». Rad auf der Rolle mit NP gegen die LT2 der Rolle;
  Rad draussen mit NP gegen eine LT2 für draussen, sonst nach Puls: Timer-Dauer × min(1,15; Ø-Puls / `config.lthr.rad`)² × 100 (wie Einheiten ohne
  Leistung); ohne Puls bleibt die gelieferte Last (gekennzeichnet). `tl2q` je Radeinheit: «lt2-rolle», «lt2-draussen», «puls», «wie geliefert».
- **Neuer Rad-Stufentest:** erst nach B1 (bestätigt) und `check_referenz.py` «GESAMT: bestanden» einen Eintrag ergänzen
  (`ab` = Testdatum, `lt2_w`, `lt2_genau_w`, `methode`, `test` = ID in `schwellen.tests`, `system` «rolle»/«draussen», `quelle`, `status`, `festgelegt`) – mit Silas' Okay
  zur Methode, nie eine Schwelle ausserhalb der Stufen. Über `work/new.json` `"config": {"last_ref": {…}}` mit der **ganzen** Liste (config
  ersetzt den Schlüssel), dann `merge_daily.py`. Ältere Einträge bleiben (Fahrten davor rechnen weiter mit ihnen).
- **Last folgt den Zonen (V9.99.151, last-folgt-zonen-1.0):** Der Schritt «Neuer Rad-Stufentest» oben ging nach einem bestätigten Test leicht vergessen; Zonen und Last hatten dann verschiedene Schwellen. Mit
  `config.last_ref.folgt_zonen = true` ergänzt `last.refs_nachfuehren` (in `last.alle`, also bei jedem Einspielen) die fehlenden Einträge aus den bestätigten Zonenprofilen mit Test: LT2 Rad in `last_ref.rad`,
  Schwellenpuls Laufen in `last_ref.puls`, je ab `gueltig_ab`. Einheiten davor bleiben, jeder neue Eintrag steht im Audit. Rad draussen bleibt bei `config.lthr.rad`: Dort liegt der Puls bei gleicher Leistung
  höher als auf der Rolle (die Rolle misst einseitig, draussen zählen beide Beine), der Puls an der LT2 der Rolle passt draussen darum nicht. Die Seite liest den Schwellenpuls je Datum mit `V59L.schwellenpuls`, auch für die Planlast. **Einschalten nur mit Silas' Ja** (Schalter in den Daten setzen, `last.alle`, verschlüsseln). Ausschalten: Schalter
  und die Einträge mit `v` «last-folgt-zonen-1.0» bzw. `puls` entfernen.
- `config.load_model` steuert, was die Seite verwendet: `"garmin"` (Standard, `tss` wie geliefert), `"last-2.1"` bzw. `"last-2.0"` (beide `tl2` in der
  Fassung von `tools/last.py`; erst nach Silas' Okay zum Vergleich) oder `"ftp_est"` (alte Probe aus NP und `ftp_e`, nicht mehr verfolgt). Die Seite zeigt den Vergleich in Fortschritt
  «Wochenlast je Sportart». **Seit 14.11.2026 `"last-2.1"`** (Silas' Okay: Rolle mit der LT2, draussen nach Puls mit dem Schwellenpuls Rad; im Audit vermerkt).
  Zurück auf die Garmin-Werte nur auf seinen Wunsch (`tss` bleibt immer gespeichert).
- **Last nach Ruhepuls (last-2.2, an seit 15.12.2026, V9.99.103):** `config.last_puls = {modus: "reserve", ruhe: <bpm>}` (Silas: «h2 an»; der Wert steht nur verschlüsselt in den Daten; Ruhepuls = Median der Tageswerte der letzten 90 bis 365 Tage). Einheiten, deren `tss` nach der Pulsformel entstand (und Rad ohne Leistung), rechnen `tl2` als (Puls − Ruhe) ÷ (Schwelle − Ruhe), Deckel 1,15, nie unter 0; alles andere bleibt. Ändert sich der Ruhepuls dauerhaft, `ruhe` in `config.last_puls` über `work/new.json` anpassen (ganze Zahl 30 bis 80) und `last.alle` laufen lassen (macht `merge_daily.py` von selbst). Rückweg: Datencommit `45b1bdd` zurücknehmen oder `last_puls` entfernen.
- `config.ftp` bleibt der Garmin-Wert (für `tss` im Nacht-Update); die Seite braucht ihn mit last-2.0 nicht mehr.
- Einspielen ohne Garmin-Daten (nur `config`, Laktat, Eingaben) lässt `updated` («Daten vom …») stehen.

## Laktat (kommt über den Chat)
- **Kurzcheck** (meist Zwift, Block z. B. 10 min @ 220 W, Laktat am Ende des Blocks): Einheit finden, Block über Runden
  (`get_activity_splits`) oder eine hochgeladene FIT-Datei bestimmen. Werte: NP, Puls Ø, Puls max, Pulsanstieg
  (Ø 2. Hälfte gegenüber 1. Hälfte in %).
  Eintrag: `{"kind":"check","date":"…","sport":"rad","block":"10 min @ 220 W","w":220,"np":…,"hr_avg":…,"hr_max":…,"drift":…,"lactate":…,"note":"…","activity":"g<ID>"}`
- **Stufentest** (Laktat in der letzten Minute jeder Stufe): Puls je Stufe aus der letzten Minute.
  Eintrag: `{"kind":"stufentest","date":"…","sport":"rad","stages":[{"w":180,"hr":132,"la":1.1}],"note":"…"}`; Lauf mit `"pace_s"` (s/km) statt `"w"`.
- Einträge über `"lactate_add": [ … ]` in `work/new.json` einspielen (merge_daily.py), dann verschlüsseln und pushen.
- **Kurzchecks aus Garmin-Notizen** (z. B. «Min 40: x,x mmol/l | 10 min davor (30–40) …»): seit V6.1 legt `merge_daily.py` daraus selbst eine
  Vorschau an (notizen-1.0, «ln-<gid>-<Minute>», Werte laut Notiz, nicht aus FIT nachgerechnet; nichts doppelt zu `lactate`, anderen Vorschauen
  oder `laktat_punkte`). Nachrechnen aus FIT wie bisher über `laktat_vorschau.py --extra` mit derselben ID, `aktivitaet_garmin` (gespeicherte
  `get_activity_fit_data`-Antwort), `aktivitaet_id` und `fenster` (Ortszeit des Blocks; hat Silas vor dem Abstechen schon angehalten, das
  Fenster bis zum Anhalten nehmen und das im Hinweis sagen). Seit V6.4.4 bleibt eine so nachgerechnete Vorschau beim nächsten Update stehen
  (`notizen.ableiten` ersetzt nur Vorschauen, die selbst aus der Notiz stammen). Bestätigung (B1) auf der Seite oder im Chat («bestätigt» → `"laktat_bestaetigt": [ids]`).
- **V5.9.6 Einzelmessungen über die Zeit (`laktat-drift-1.0`):** `laktat_vorschau.py` rechnet je Check-Block `t_s` (Fahrzeit bis zum Blockende),
  `el_s`, `pause_s`, `pause_timer_s`; B1 übernimmt sie nach `lactate`. Die Seite («Einzelmessungen») zeigt Laktat über die Zeit in der Einheit,
  verbindet nur gleiche Einheit und gleiche Leistung (±5 %) und urteilt «steigt/gleich/sinkt» erst über 2·√(σ₁² + σ₂²), σ = max(0,15; 7,5 %).
- **V5.6 Laktatpunkte aus dem Explorer** (`laktat_punkte`, Status «vorschau», mit Abschnitt von/bis, Ø W, NP, Puls bzw. Pace): Silas zeigen;
  erst nach seiner Bestätigung als Kurzcheck über `lactate_add` übernehmen (`activity` = ID, Werte aus dem Abschnitt, Notiz «aus Explorer»).
- **V7.6.2 Kurzcheck nach Puls (`laktat-hf-1.0`, Silas' Wunsch vom 17.11.2026, für Skitour, Wandern, Langlauf, Grundlage):** im Explorer wählbar «Puls aus den 10, 15 oder 20 min
  vor der Messung» (`AN.laktatFenster`; Standard 10 min ausser Rad und Laufen, dort wie bisher Intervall bzw. 5 min). Gespeichert im Laktatpunkt: `abschnitt.hr_max`,
  `hr_anstieg` (2. gegen 1. Hälfte in %, wie beim Kurzcheck), `fenster_s`, `t_timer`; aus einer Notiz-Vorschau «ln-…» mit `vorschau` = deren ID (die Seite bietet im
  Bestätigen-Blatt «Puls aus der Aufzeichnung»; `notizen._gleiche_messung` legt die Vorschau dann nicht erneut an). `merge_daily.laktatpunkt_uebernehmen` übernimmt
  `hr_max`, `drift` = Pulsanstieg, `el_s`, `t_s`, `fenster_s`. Zonen ändern sich dadurch nie; die Zonen-Prüfung für Einheiten nach Puls ist nur vorgeschlagen (Etappe 4).
- **V9.26.1 Zeit-Eingabe und Liste (`laktat-eingabe-1.0`, 26.11.2026):** Das Zeitfeld im Explorer heisst «Zeit seit Start (h:mm:ss)» und wird mit `AN.zeitLesen` gelesen (drei Teile h:mm:ss; eine Zahl = Minuten; zwei Teile h:mm bei Aufzeichnungen ab 1 h, wenn die Zeit darin liegt, sonst min:s; nicht lesbar = nichts speichern). Die Zeit ist die der Zeitachse (seit Start, mit Timer-Pausen); `t_timer` im Eintrag ist die Zeit ohne Pausen. Früher las das Feld «1:10» als 1 min 10 s: das Fenster «20 min vor der Messung» wurde am Start abgeschnitten, der Eintrag zeigte das Einfahren. **Prüfen, wenn ein Laktatpunkt auffällt:** Abschnitt von/bis gegen `fenster_s` (Abschnitt viel kürzer als gewählt und `von` = 0 = Zeit falsch eingegeben); die Seite zeigt dafür eine Warnung in der Karte und im Bestätigen-Blatt. Ein solcher Eintrag ist eine Vorschau und zählt nicht, bis Silas bestätigt; ersetzen heisst: Eintrag aus `laktat_punkte` entfernen (Datenänderung, nur auf Silas' Auftrag) und neu erfassen lassen. Die Liste «Laktat in dieser Einheit» ist eine Karte je Messung (keine Tabelle).
- **V9.26.2 Eintrag ändern (`laktat-aendern-1.0`, 26.11.2026):** In der Laktat-Karte eines Vorschau-Eintrags (nicht bestätigt) ändert «Zeit oder Wert ändern» Wert, Zeit, Fenster und Notiz. Die ID bleibt (gleiche ID ersetzt: Seite, Eingang, Einspielen), der Status bleibt «vorschau». Ein falscher Eintrag wird so von Silas auf dem iPhone korrigiert; Daten und `eingang/` fasst Claude dafür nicht an.
- **V9.27.1 Mehrere Messungen je Einheit (`laktat-mehrere-1.0`, 1.12.2026):** Je Einheit sind beliebig viele Messungen möglich (ID `lp-<Einheit>-<Sekunde>`, jede wird einzeln bestätigt und als eigener Kurzcheck übernommen). «Weitere Messung eintragen» steht unter den Karten; das Formular wird nach dem Öffnen ins Bild geholt (stand vorher unter der Intervallliste ausserhalb des Bildschirms).
- **V9.27.2 Eindeutige ID (`laktat-eindeutig-1.0`, 1.12.2026):** Eine neue Messung zur selben Sekunde wie eine vorhandene bekommt `lp-<Einheit>-<Sekunde>-2` (dann `-3` …) und ersetzt nie eine andere; nur «Zeit oder Wert ändern» behält die ID. Vorher überschrieb die zweite Messung zur selben Zeit die erste und erbte ihre Bestätigung (die Bestätigung hängt an der ID). Eine bestätigte Messung ist über die Seite nicht mehr änderbar (Änderung über den Chat).
- **Tabellen (Excel der SOMC-Vorlage), Laborberichte, Werte aus dem Chat: zuerst nur Vorschau (A5).**
  Excel in einen eigenen Ordner ausserhalb des Repos kopieren, Rohdaten (FIT) wie beim Monatsexport bereitstellen, dann
  `python3 -I tools/laktat_vorschau.py data.json --files work/files.json --xlsx <datei.xlsx> [--extra <werte.json>]`.
  Jeder Wert trägt seine Quelle (Datei, Blatt, Zelle). Abweichung > 5 W bzw. 0,3 km/h oder keine Aktivität = «unklar».
  Die Vorschau zeigt die Seite im Testzentrum. Übernommen (nach `lactate`) wird erst nach Silas' Bestätigung (Schritt B1).
  Schwellen je Methode erst mit B1; nie eine Schwelle ausserhalb der gemessenen Stufen.

## Punkte (GPX kommt über den Chat)
Wegpunkte, z. B. Jagdposten aus Garmin Explore: GPX in einen eigenen, leeren Ordner ausserhalb des Repos kopieren, entschlüsseln,
`python3 -I tools/import_points.py data.json <datei.gpx>` (ersetzt früher importierte Punkte), verschlüsseln, nur `data.enc.json` committen.
Kategorie nach Name (Post, Hochsitz, Ansitz … → Jagdposten, sonst «Sonstiges» usw.). **punkte-1.1:** Kategorien von Hand (`cat_hand`, seit 14.11.2026
die Punkte im Jagdgebiet als Jagdposten, im Audit vermerkt) bleiben beim neuen Import (gleicher Name, höchstens 50 m entfernt). Jagdposten sind auf
der Karte ausgeblendet, bis Silas sie unter «Ebenen» → «Weitere Ebenen» → «Jagdposten» (oder Vorlage «Jagd»; die Punkte stehen unter «Meine Daten» → Punkte) einblendet; die anderen Kategorien sind an.
Neue Punkte ohne erkennbare Art im Jagdgebiet landen unter «Sonstiges»: Silas fragen, nie selbst raten.

## Stufentests: Protokoll und Fenster «ab» (V9.62.0, fenster-ab-1.0, stufentest-vorlage-1.0)
- **Rad (Zwift/Rolle):** Laktat erst **ab 160 W** messen; 120 und 140 W sind Einfahren (10 min und 5 min, kein Laktat), danach 5-min-Stufen +20 W bis zur Ausbelastung (Obergrenze 400 W). Entscheid (Claude, nach Nachrechnung an den beiden bisherigen Tests): SOMC, Basis + 0,5 und Dickhuth ändern sich nicht, log-log wandert um wenige Watt (innerhalb der Unsicherheit); ab 180 W würde die Basis kippen, darum 160 W als Grenze.
- **`tools/schwellen.py`:** `FENSTER_AB = {"rad": 160}` – bei Rad-Stufentests in 5-min-Stufen (Protokoll «rad-stufen…») rechnen die **Vergleiche** zwischen Tests nur mit Stufen ab 160 W, auch für die alten Tests (so bleiben sie vergleichbar, auch wenn der neue Test unten mit 120/140 W einfährt). Erkennung über `fenster_ab(t, xs=None)`: Protokoll «rad-stufen…» oder bestätigter Test ohne Protokollangabe mit mindestens 4 Stufen im Abstand von 20 W; Labor-Protokoll, Stufen von 40 W und Laufen ohne Fenster. **Der Eintrag jedes Tests (alle Stufen, LT1/LT2) und der Referenzsatz (`check_referenz.py`) bleiben unverändert**; das Fenster steht daneben in `fenster` (`n_stufen`, `unter_fenster`, `methoden`), die Vergleichszeile trägt `fenster_ab`. Rohdaten in `lactate` nie ändern. Neue Fenster je Sportart: Eintrag in `FENSTER_AB`. Neue Fenster je Sportart: Eintrag in `FENSTER_AB`.
- **Lauf:** Start bleibt 10,3 km/h (die flachen ersten Stufen liefern die Basis); 8 Stufen à 4:30 min bis 17,3 km/h, nach jeder Stufe Pause mit Laktat (Taste, höchstens 2 min), 10 min ein- und auslaufen, Bahn oder Laufband mit 1 %.
- **Vorlage in «Training planen»:** Stufe «Test» → «Rad-Stufentest» bzw. «Lauf-Stufentest» mit Stufen und roten Laktat-Strichen im Profil; die Dauer gilt bis zur Obergrenze, der Test endet früher, wenn die Stufe nicht zu halten ist. Seit V9.69.0 hat jede Lauf-Stufe zwei Hälften zu 2:15 (Piepton zum Wenden, Start und Ende der Stufe am selben Punkt); die Laktat-Zuordnung nimmt die Stufe als Ganzes. Termine stehen nur verschlüsselt im Testkalender; der Export bleibt über die Test-Workouts (`tools/workouts.py`).
- **Protokoll-Erkennung der Vorschau:** Start 120/140/160 W mit +20 W und 5 min gilt als «rad-stufen-120-20-5» (Name bleibt, damit Vergleiche und `js/v5-ui.js` weiter greifen).

## Testkalender
`tests` in den Daten: `[{"date":"…","kind":"stufentest"|"check"|"css","note":"…","status":"vorschlag"|"geplant"}]`.
Änderungen über `"tests": [ … ]` (ersetzt die ganze Liste) in `work/new.json`. Erledigt: Laktat-Tests durch einen Eintrag in `lactate` gleicher
Art (Stufentests nur derselben Sportart, `V62.testSport`; fehlt `sport` im Testkalender, gilt «Lauf» in der Notiz), CSS-Tests durch einen CSS-Test in `css_tests` (bzw. auf dem Gerät), je höchstens 4 Tage daneben (`V59L.testsMitStatus`).
**Schwimmen (V5.9.4, css-2.0, E6):** Als Schwimm-Massstab zählt nur der CSS-Test (400 m und 200 m; CSS = (T400 − T200) ÷ 2 pro 100 m).
Termine (`kind` «css», «geplant») stehen nur verschlüsselt im Testkalender (nicht an Kursabenden und nie während Abwesenheiten; Termine und
Abwesenheiten nie in Doku, Code oder Tests). Eintrag auf der Seite mit zwei Zeiten (Rest
optional), über «Direkt speichern» → `css_tests`. Rohpace aus Garmin, Videovergleich und Fehlerboard sind ausgeblendet (Daten bleiben);
Technik wertet Claude im Chat aus (Videos Bild für Bild), nie auf der Seite.
**Schwimm-Datenseiten (V9.12.0, schwimmseiten-1.0, schwimmzonen-1.0, Auftrag 3.3):** Der Tab Schwimmen zeigt oben den CSS-Test, darunter «CSS und Zonen im Wasser» und «Test-Einheit».
- **CSS «geschätzt»:** Eintrag in `css_tests` mit `geschaetzt: true`, `validiert: false`, Quelle «Schätzung» (Feld «Schätzung – noch nicht geschwommen» im Formular). Er gilt für Tempo und Plan
  (der jüngste Eintrag zählt, ein echter Test ersetzt ihn von selbst), erledigt aber **keinen** Testkalender-Termin (`V59L.testsMitStatus`), erscheint nicht als «✓ CSS-Test» im Kalender, nicht in
  der Wochenübersicht und ist in «Meine Entwicklung» nur Vorschau. Anzeige immer mit «≈» und der Pille «geschätzt», im Verlauf als hohler Punkt.
- **Tempo-Zonen:** `SW.cssZonen(css_s)` – Z1 über 115 % der CSS-Zeit, Z2 105–115 %, Z3 100–105 %, Z4 (Schwelle) 96–100 %, Z5 schneller; eigene Festlegung, keine Studienvorgabe.
- **Puls im Wasser (A.21):** nur Orientierung, im eigenen Datenschlüssel `schwimm_puls` (`zonen`, `grenzen`, `quelle`, `hinweis`, `stand`) und **nicht** im Zonenprofil: so entstehen keine
  LT1/LT2-Bezüge, keine Intensitätsverteilung und keine Wirkung auf die Trainingslast (der Puls am Handgelenk ist im Wasser ungenau, Werte über dem Maximalpuls kommen vor). Grundlage waren die
  Einheiten ab 25 min seit April 2026 ohne Werte über dem Maximalpuls (Verteilung von Durchschnitt und besten 10 Minuten). Neu festlegen nur nach neuem Auftrag und mit Rücklesung.
- **Test-Einheit:** Ablauf des CSS-Tests, nächster Termin aus dem Testkalender, offene Termine der Vergangenheit; das Workout «IN · CSS-Test 400/200» kommt aus `tools/workouts.py`, die Seite lädt nichts hoch.
**Schwimm-Einheiten (V7.2, schwimmeinheit-1.0, uebungen-2.0; seit V7.3.2 schwimmeinheit-1.1, uebungen-2.1; seit V7.5 schwimmeinheit-1.2; seit V9.99.126 schwimmeinheit-1.5: zehn neue Formen (Grundlage, Tempo, VO2max, alle Kraul, Zone Z5 «schnell»; Einzelheiten `plan.md`); seit V9.99.110 schwimmeinheit-1.4: mehr Technikblöcke und die Form «Technik-Mix»; seit V9.99.109 schwimmeinheit-1.3: Übungen, Hauptserienform (Serie, Pyramide, kurze Serien) und Beine (Brett/Seitlage) wechseln mit dem Wochentag, an zwei Tagen hintereinander nie dieselbe Einheit):** eigene Schwimm-Einheiten werden als Serien wie im Becken gezeigt (Meter, Bahnen,
Pausen, Hilfsmittel); Tempo nur aus dem CSS-Test (seit V9.99.123 `schwimmzonen-quelle-1.0`: die Bänder der Zonen aus `SW.cssZonen`, Grundlage Z2 105–115 %, zügig Z3 100–105 %, locker 115–125 % der CSS-Zeit; vorher CSS + 15–20 s bzw. + 8–12 s), ohne Test nach Anstrengung. Übungstexte
sind eigene Beschreibungen (nie aus Enduco oder Webseiten übernehmen); Hilfsmittel nur Brett, Pullbuoy, Flossen, Paddles (Schnorchel nur als Garmin-Feld).
**uebungen-2.1 (V7.3.2):** `SW.ENDUCO` = die 27 Kraul-Übungen aus Silas' Enduco-Einheiten (seine Liste vom 16.11.2026, PDF nie ins Repository): Name als
Name oder Synonym, Übungsstrecke 12,5/25/50 m und nötige Hilfsmittel wie dort, Texte eigen. Abwechslung `SW.uebungenDerWoche`: je Woche drei Übungen
aus drei von fünf Gruppen (`SW.ROTATION`, eigene Einteilung), jede Gruppe beim nächsten Mal mit der nächsten Übung; «Schulterdehnung» nur im Katalog
(Ausführung unklar). schwimmeinheit-1.1: immer drei Übungen je 2 ×, Strecke laut Liste, dann die Bahn locker fertig, 5 s Pause (wie Enduco); keine
Brett-Beine als Übung, wenn die Einheit einen Beine-Block hat. schwimmeinheit-1.2 (V7.5, Planeinstellungen): Übungen nur mit vorhandenen Hilfsmitteln; ohne Brett
Beine in Seitlage mit Flossen, ohne beides kein Beine-Block; ohne Pullbuoy kein Pull; im Ein- und Ausschwimmen am Ende ein Teil im Stil der Woche (Rücken bzw. Brust,
abwechselnd, wenn beide gewählt; auf der Uhr backstroke bzw. breaststroke, sonst «free», V7.5.1); Anfänger-Modus (V7.5.1): keine anspruchsvollen Übungen (`SW.ANSPRUCHSVOLL`),
15 s Pause, Hauptserie 100 m mit 45 s, CSS 50 m mit 30 s, Beine und Steigerungen 25 m, Pull 50 m mit 30 s; die Technikübungen stehen immer direkt nach dem
Einschwimmen (Silas' Wunsch vom 17.11.2026, Test in `tests/test_v75.cjs`).
Protokoll-Vorlagen: `protokolle` (Liste mit `id name sport ablauf blut ende rahmen status`), ändern über `"protokolle": [ … ]` in `work/new.json`.
**Testplan (V6.2, testplan-1.0, `js/v62.js`):** Die Seite schlägt Tests nach festen Regeln selbst vor (Status «vorschlag», Regel sichtbar), in
Testkalender, Kalender und auf Heute (heute/morgen): CSS alle 6–8 Wochen am gleichen Wochentag wie zuletzt; Rad-Stufentest alle 8 Wochen am Samstag
einer Erholungswoche (saison-1.2), zuerst ein ausbelasteter, wenn der letzte es nicht war; Lauf-Stufentest alle 8–12 Wochen in einer anderen
Erholungswoche (auch eingetragene Lauf-Tests sperren ihre Woche für den Rad-Vorschlag und umgekehrt); Kurzcheck alle 2 Wochen in einer Grundlagenfahrt
(rollend 8 Wochen, der gewählte Tag nicht 4 Tage neben einem Stufentest); CSS-Vorschläge nur 6–8 Wochen nach dem letzten, sonst mit Begründung; kein Stufentest 14 Tage
vor einem Rennen, in der Woche danach und im Taper. Eingetragene Termine (`tests`) gehen vor; Regelverstösse werden mit einem Vorschlag gezeigt,
nie still geändert. Abwesenheiten («keine Tests») trägt Silas auf der Seite ein (Notiz `tp-sperren`, verschlüsselt über «Direkt speichern»);
nie Reisedaten in Doku, Code oder Tests schreiben. Nach Garmin wird nichts geschrieben.

## Freie Messblöcke in der Garmin-Notiz (V9.33.0, notiz-messblock-1.0)
Der Parser `tools/notizen.py` liest neben dem Abschnitt «Laktat …:» mit Zeilen «Min m: x,x mmol/l | …» auch freie Blöcke: Kopfzeile «Laktat n nach/bei ca. [min] m [min] (…): x,x mmol/l», darunter Zeilen
«– 10 min vor der Messung (min 36–46): Ø 222 W, Ø Puls 153 bpm». Das **kürzeste** Fenster gilt für Ø Leistung bzw. Tempo und Ø Puls, die übrigen stehen als Hinweis; die Zeile unter dem Block
(«Gesamter Hauptblock …») zählt nicht. Vorschau und Regeln wie bisher («ln-<Aktivität>-<Minute>», übernommen erst nach Silas' Bestätigung). **Das freie Format wird nur gelesen, wenn `config.notiz_messblock_ab`
gesetzt ist** (Datum, ab dem Aktivitäten ausgewertet werden; gesetzt nur auf Silas' Ja im Chat, dann beim Einspielen). Grund: Die Notiz der Zwift-Fahrt vom 2.12.2026 hatte dieses Format; der Parser erkannte es nicht,
darum entstand keine Vorschau – und Silas wollte die Werte selbst eintragen.
- **V9.99.114 «Ansehen» im Testzentrum (`ansehen-stufe-1.0`, 17.12.2026):** «Ansehen» in der Testbibliothek wählt die erste Stufe mit Laktatwert (früher fest Stufe 1: bei Tests mit Einfahrstufen ohne Laktat stand «Stufe undefined»). Eine Stufentest-Vorschau erscheint in der Testbibliothek erst, wenn `D.schwellen` neu gerechnet ist (`python3 -I tools/schwellen.py data.json` oder `migrate_v5.py`); das Nacht-Update tut das nicht von sich aus, also nach dem Eintragen einer Vorschau von Hand ausführen.
