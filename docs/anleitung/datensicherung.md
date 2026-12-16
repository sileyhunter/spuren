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

### Monatliche Sicherung (V9.99.101, sicherung-1.0)
Einmal im Monat, am einfachsten nach dem Garmin-Export, im Chat: «Sicherung ablegen». Claude macht dann (das Passwort nur als Umgebungsvariable `SPUREN_PW`, nie als Argument, nie in eine Datei):
1. Archiv anhängen (`add_repo sileyhunter/spuren-archiv`, access: push) und nach `/home/claude/spuren-archiv` klonen; das Repository `spuren` mit **vollständigem** Stand von `main` (`git fetch origin main`, Stand = `origin/main`).
2. `SPUREN_PW=… node tools/sicherung.mjs ablegen /home/claude/spuren /home/claude/spuren-archiv` (Monat = heute; `--monat JJJJ-MM` zum Nachholen). Der Stand von `HEAD` (alle versionierten Dateien: Seite, Werkzeuge, Doku, `data.enc.json`, `serien/`, `bilder/`, `eingang/`; nie `work/`, `data.json`, `.git`) wird als `spuren-sicherung-JJJJ-MM.tar.gz` gepackt und mit dem Seitenpasswort noch einmal verschlüsselt im Archiv abgelegt (Art `anderes`, rund 40 MB). Gleicher Stand: «schon abgelegt».
3. `SPUREN_PW=… node tools/sicherung.mjs pruefen /home/claude/spuren-archiv`: holt die neueste Sicherung, prüft die Prüfsumme, entpackt sie, sucht die Pflichtdateien und öffnet `data.enc.json` mit dem Passwort. Letzte Zeile **«SICHERUNG: bestanden»**. Danach `SPUREN_PW=… node tools/archiv.mjs pruefen /home/claude/spuren-archiv` («PRÜFUNG ARCHIV: bestanden»).
4. Im Archiv-Klon `git add -A`, Commit «Archiv: Sicherung JJJJ-MM», Push. Nichts im Archiv wird je geändert oder gelöscht.
- **Warum ein Stand und kein `git bundle`:** das Repository ist rund 1,3 GB gross (jede Fassung der verschlüsselten Daten steckt in der Historie); ein Bundle hätte jeden Monat so viel gebraucht und das Archiv gesprengt. Der Stand ist rund 40 MB (ein Jahr rund 0,5 GB im Archiv).
- **Wiederherstellen:** `SPUREN_PW=… node tools/archiv.mjs liste <archiv>` (Name `spuren-sicherung-JJJJ-MM.tar.gz`), `… holen <archiv> <id> stand.tar.gz`, `tar -xzf stand.tar.gz -C <neuer Ordner>`, in ein neues Repository legen und pushen. Die Seite läuft damit wieder, mit den Daten vom Tag der Sicherung.
- **Die Historie** (alle früheren Fassungen) steckt nur im Repository selbst. Dafür auf dem eigenen Rechner ab und zu `git clone --mirror https://github.com/sileyhunter/spuren spuren-spiegel.git` und danach `git -C spuren-spiegel.git remote update` (rund 1,3 GB, ohne Passwort wertlos); das schützt auch bei gesperrtem Konto. Das kann nur Silas selbst.
- **Nicht automatisch:** die geplanten Aufgaben (Tag-, Morgen-, Nacht-Update) machen keine Sicherung und fassen das Archiv nicht an. Eine Automatik bräuchte das Passwort in einer weiteren geplanten Aufgabe; das ist nur auf Silas' ausdrücklichen Auftrag zu bauen (er kann sie auch in das Nacht-Update legen lassen, jeweils am 1. des Monats).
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

## Schlüssel-Wache und das Salz (V9.99.105, schluessel-wache-1.0)
- Der Seitenschlüssel entsteht aus Passwort, **Salz** und Rundenzahl von `data.enc.json`; `serien/` und `bilder/` sind mit demselben Schlüssel verschlüsselt. Ein neues Salz macht alle Reihen und Fotos unlesbar, ohne dass die Zahlen der Seite etwas zeigen (geschehen am 15.12.2026, behoben am 16.12.2026).
- `crypt.mjs encrypt` übernimmt das Salz aus der **bestehenden** Zieldatei. Darum immer **direkt nach `data.enc.json` verschlüsseln** (nie in eine andere Datei und dann kopieren, nie die Zieldatei vorher löschen). Seit V9.99.105 öffnet das Werkzeug vor dem Schreiben eine Stichprobe aus `serien/` und `bilder/` neben der Zieldatei und bricht ab, wenn sie nicht passt. `--ohne-pruefung` nur beim bewussten Wechsel des Passworts (dann zuerst alle Reihen und Fotos neu verschlüsseln).
- Nach jeder Änderung an den Daten von Hand zusätzlich: `SPUREN_PW=… node tools/bilder_crypt.mjs pruefen` («PRÜFUNG BILDER: bestanden»).
