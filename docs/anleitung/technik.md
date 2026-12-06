## Prüfen vor jedem Push von Seite oder Werkzeugen
Steht jetzt im Kern (`CLAUDE.md`, Abschnitt «Prüfen vor jedem Push von Seite oder Werkzeugen») – dort nachführen, nicht hier verdoppeln.

## Test-Workouts (A9)
`python3 -I tools/workouts.py <ordner>` erzeugt `.zwo` (Zwift, ftpOverride 100 → Power 1.2 = 120 W) und `.garmin.json`
(für `upload_workout`, Leistungsbereich `power.between`, eine Runde je Stufe). Seit V9.10.0 auch **Lauf-Stufentest** (`pace.zone`, seit V9.62.0 8 Stufen 10,3–17,3 km/h, 270 s, Tastenpausen für Laktat) und **CSS-Test 400/200** (nur `.garmin.json`; Namen «IN · …»). **Nie ohne Silas' Freigabe hochladen,
einplanen oder an ein Gerät senden.** Mit Freigabe: `upload_workout` → `schedule_workout(Datum)`; enduco-Workouts nie ändern.

**V9.62.0 (stufentest-vorlage-1.0):** Die Protokolle stehen **einmal** in JS (`V64.TEST_PROTOKOLL`) und in `tools/workouts.py` (`RAD_TEST`, `LAUF_TEST`); `tests/test_v9620.cjs` vergleicht beide (`python3 -I tools/workouts.py --protokolle`). Rad-Stufentest «ab 160 W»: 10 min 120 W und 5 min 140 W Einfahren ohne Laktat, dann 5-min-Stufen +20 W bis 400 W (13 Stufen), 10 min Ausfahren; die Datei «Stufentest Rad 120–300 W» (altes Protokoll) bleibt. Die Vorlagen `test_rad` und `test_lauf` in «Training planen» zeigen dieselben Stufen; der Export von Tests bleibt gesperrt (Datei aus den Test-Workouts, `js/v66.js`).

## Referenzsatz und Versionen (A1)
Der Referenzsatz (10 Einheiten mit Handwerten) liegt nur verschlüsselt in `data.json` unter `referenz`, nie offen im Repo.
Jede Kennzahl hat eine Version (`versions`). Ändert sich eine Regel: Version erhöhen, `check_referenz.py` laufen lassen,
Abweichungen Silas zeigen, erst dann neue Werte speichern.
**Lauf-Stufentest mit Wendepunkt (V9.69.0, lauftest-wende-1.0):** jede der 8 Stufen besteht aus zwei Hälften zu 2:15 (zwei Intervall-Schritte, gleiches Tempoziel; der Schrittwechsel piept); `tools/workouts.py` `LAUF_TEST["wende"]` und `V64.TEST_PROTOKOLL.lauf.wende` müssen übereinstimmen (`tests/test_v9690.cjs`); das Rad bleibt ohne Wendepunkt.
