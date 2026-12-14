# Zeitformat je Bildschirm (V9.99.99, zeitformat-3.0)

Regel (Silas, 14.12.2026): **je Bildschirm die Schreibweise von enduco**. Sie löst die Regel vom 6.12.2026 («überall gleich») ab. Alles steht zentral in `js/zeit.js`;
jeder Bildschirm wählt seine Form ausdrücklich, eigene Formate bleiben verboten (`tests/test_v9290.cjs`, `tests/test_restaufgaben_5.cjs`).

| Form | Beispiel | Wo |
|---|---|---|
| `ZEIT.hms` / `min` / `std` / `diff` (Standard) | «1h 18m», «54m», «2h», «7m 30s», «+5m» | fast überall: Kacheln, Wochenleiste, Optionen für heute, Training planen (Dauer-Spanne), Briefing, Workout bearbeiten, Kalender, Plan «Training» und **Wöchentliche Übersicht**, Rennen, Planeinstellungen, Aktivitätslisten und **Workout-Verlauf**, alle Blätter der Analyse |
| `ZEIT.block` (genau, ohne Rundung) | «5m 17s», «12m 30s», «0s» | Schritte, Blöcke und Zonenzeiten einer Einheit (Ablauf, Intensitätszonen der Einheit) |
| `ZEIT.hhmm` (Variante) | «04:29 h», «377:11 h» | **Trainingsdaten**: Kennzahl Zeit, Ø je Woche, Veränderung |
| `ZEIT.hmm` (Variante) | «1:08 h», «13:45 h» | **Zeit in Zonen** (Blatt «Intensitätsverteilung») |

Bleibt bewusst anders (keine Dauer, sondern Uhr- oder Positionszeit): Pace «6:15/km», Zeitachse und Laktat-Position der Aufzeichnung (h:mm:ss), Rennzeiten und Zielzeiten
(h:mm:ss), Uhrzeiten, Schwimm-Satzzeiten (m:ss), Tagebuch-Stunden (h:mm), Importvorschau einer Datei. Fliesstexte («10 min einrollen») und Achsenbeschriftungen («5 h») behalten
die ausgeschriebene Einheit.

Offen: enduco zeigt bei einzelnen Aktivitäten unter etwa 31 min noch Sekunden («19m 39s»); die Seite rundet ab 10 min auf ganze Minuten (Regel unverändert).
