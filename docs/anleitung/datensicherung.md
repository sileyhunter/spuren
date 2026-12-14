## Datensicherung und Wiederherstellung (V9.99.78, datensicherung-1.0)

Kurz fürs iPhone. Geprüft mit erfundenen Daten: `python3 -I tools/durchklick_sicherheit.py --ohne-xss` (Export, neuer leerer Browser, Passwort, «Sicherung laden», Fehlerfälle).

### Was liegt wo
- **Trainingsdaten:** Quelle ist Garmin (und Enduco). Alles, was du selbst einträgst (Laktat, Rennen, Notizen, Pläne), steht erst in der Seite auf dem Gerät und nach dem Einspielen in `data.enc.json`.
- **`data.enc.json`, `serien/`, `bilder/`** im Repository `sileyhunter/spuren`: der ganze Stand, verschlüsselt (AES-256-GCM, Schlüssel aus dem Seitenpasswort). Das Repository ist öffentlich, die Dateien sind ohne Passwort wertlos. Jede frühere Fassung bleibt in der Git-Historie.
- **Privates Archiv `sileyhunter/spuren-archiv`:** Rohdateien (Garmin-ZIP, FIT, Laktat-Tabellen), verschlüsselt mit demselben Passwort (Abschnitt «Archiv» in `garmin.md`).
- **Auf dem Gerät:** `Auf diesem Gerät merken` speichert nur den abgeleiteten Schlüssel (nie das Passwort); offene Eingaben liegen verschlüsselt im Gerät, bis sie gesendet sind.
- **Das Passwort steht nirgends sonst.** Ohne Passwort sind `data.enc.json` und das Archiv nicht lesbar, auch nicht für Claude. Darum: Passwortmanager (Eintrag «Ironman Notebook»), dazu ein Ausdruck an einem sicheren Ort.

### Was tun, wenn …
| Fall | Vorgehen |
|---|---|
| **Neues Handy / Seite neu geladen** | Seite öffnen, Passwort eingeben, «Auf diesem Gerät merken». Alle Daten sind wieder da (`data.enc.json` kommt aus dem Repository). Nicht gesendete Eingaben liegen nur auf dem alten Gerät. |
| **Eingaben retten** (vor Gerätewechsel, ohne «Direkt speichern») | Leiste «Eingaben» → **Exportieren**: Datei im Chat schicken oder aufbewahren. Auf dem neuen Gerät: **Sicherung laden**. Die Datei enthält nur offene Eingaben (keine Trainingsdaten) und ist mit dem Seitenpasswort verschlüsselt. |
| **Meldung «Die Datendatei (data.enc.json) ist beschädigt oder unvollständig»** | Nicht am Passwort. Im Chat: «Stelle `data.enc.json` vom letzten guten Stand wieder her.» Claude sucht mit `git log -- data.enc.json` den letzten Stand, prüft ihn mit dem Passwort (`tools/crypt.mjs decrypt`) und committet ihn. |
| **«Das Passwort stimmt nicht», obwohl es sicher stimmt** | Ein einzelnes verändertes Zeichen sieht aus wie ein falsches Passwort (so gebaut, nicht unterscheidbar). Erst Passwort aus dem Passwortmanager einfügen (Leerzeichen am Ende, Gross-/Kleinschreibung), dann wie oben den letzten Stand holen. Der gemerkte Schlüssel wird dabei gelöscht; das Passwort neu eingeben. |
| **Repository gelöscht oder Konto gesperrt** | Jeder Klon und jedes Spiegel-Backup enthält alles samt Historie. Neues Repository anlegen, Dateien und Historie hineinschieben, unter «Settings → Pages» denselben Zweig wie bisher wählen, Seite öffnen, Passwort eingeben. Ein leeres Repository zeigt nur erfundene Beispieldaten mit dem Hinweis «Beispieldaten»; nichts Echtes. |
| **Passwort vergessen** | Nicht wiederherstellbar. Aufbau aus Garmin Connect und Enduco neu (Garmin ist die Quelle), Handeingaben sind verloren, und das Archiv ist ebenfalls gesperrt (gleiches Passwort). Deshalb Passwortmanager und Ausdruck. |
| **Passwort wechseln** | Nur nach Rückfrage von Silas: alle Dateien neu verschlüsseln (`data.enc.json`, `serien/`, `bilder/`; das Archiv bleibt mit dem alten Passwort lesbar, nichts darin wird geändert), das Passwort auf dem iPhone neu eingeben und in den drei geplanten Aufgaben ersetzen. Alte Git-Stände bleiben mit dem alten Passwort lesbar: ein Wechsel schützt sie nicht. |

### Empfohlene Routine (noch nicht eingerichtet, Silas entscheidet)
- Einmal im Monat nach dem Garmin-Export im Chat: «Sicherung ablegen». Dann Spiegel-Backup des Repositorys (`git bundle`, verschlüsselt im privaten Archiv, Art `anderes`) und Prüfung, dass `data.enc.json` mit dem Passwort lesbar ist.
- Nach jeder Eingabe-Runde ohne «Direkt speichern»: Exportieren.

### Fremddienste (was die Seite wohin sendet)
Nur die Seite selbst, ohne dein Passwort und ohne Trainingsdaten. Neue Hosts im Code lässt `tests/test_sicherheit.cjs` scheitern, bis sie hier eingetragen sind.

| Dienst (Host) | Gesendet | Wann | Einwilligung |
|---|---|---|---|
| `brouter.de` | gesetzte Punkte (Koordinaten), Profil | beim Berechnen einer Route | ja: «Wegnetz (BRouter)» |
| `api3.geo.admin.ch` (Skirouten) | Rechteck um die Punkte (LV95) | beim Planen einer Skitour | ja: «Skitourenrouten» |
| `api3.geo.admin.ch` (Ortssuche, «Was ist hier») | eingegebener Suchtext; angetippter Punkt und Kartenausschnitt | bei Suche und Antippen der Karte | nein (Eingabe oder Tipp ist die Handlung) |
| `wmts.geo.admin.ch`, weitere Kartenebenen (`opentopomap.org`, `waymarkedtrails.org`, `geoservices.ign.fr`, `data.geopf.fr`, `basemap.at`, `tile-cyclosm.openstreetmap.fr`, `basemap.nationalmap.gov`, `cyberjapandata.gsi.go.jp`, `api.mapy.com`, `api.thunderforest.com`, `s3.amazonaws.com`, `wms.geo.gr.ch` …) | Kachelnummern (grober Kartenausschnitt), IP-Adresse | beim Anzeigen der Karte bzw. der gewählten Ebene | nein (Basiskarte) / Ebene nur auf Wunsch |
| `nominatim.openstreetmap.org` (OpenStreetMap Foundation) | eingegebener Suchtext, IP-Adresse (kein Standort, keine Kennung) | nur auf Tippen auf «Weltweit suchen» unter den Treffern der Ortssuche (Karte, Planer, Ort wählen); höchstens eine Anfrage pro Sekunde, Treffer werden zwischengespeichert | ja: einmalige Zustimmung auf dem Gerät (`sf.weltsuche`), unter den Treffern zurücknehmbar |
| `api.open-meteo.com` | Koordinaten auf 2 Dezimalen (ca. 1 km) | Wetter in der Planung | ja: «Wetter (Open-Meteo)» |
| `intervals.icu` | Workouts (Name, Schritte), API-Schlüssel | nur bei «Zwift/Intervals senden» | ja (Zugang eingerichtet und Tipp) |
| `api.github.com` | verschlüsselte Eingabe-Datei (`eingang/…bin`), Zugangsschlüssel | nur mit «Direkt speichern» | ja (Einstellung) |
| `fonts.googleapis.com`, `fonts.gstatic.com` | IP-Adresse, Browserkennung | bei jedem Laden der Seite | nein (Schriften) |
| `cdnjs.cloudflare.com` | IP-Adresse, Browserkennung (Skripte MapLibre 4.7.1, Chart.js 4.4.1) | bei jedem Laden der Seite | nein (Bibliotheken) |

Links zu Quellen (`doi.org`, `www.tcs.ch` …) werden nur geöffnet, wenn du sie antippst (mit `rel="noopener"`).
