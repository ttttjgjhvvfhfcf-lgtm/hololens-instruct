# Lernportal – veröffentlichter Ordner (verschlüsselt)

Dieser Ordner wird auf GitHub Pages veröffentlicht. Er enthält **keinen lesbaren Inhalt**: Alle Seiten, Bilder und Daten des Portals liegen
verschlüsselt unter `inhalt/`. Wer die Adresse öffnet, sieht zuerst die Anmeldung (E-Mail-Adresse der LBS 4 und Passwort). Danach entschlüsselt
der Browser die Seiten beim Aufruf; sie sehen und funktionieren genau wie vorher.

## Wie die Anmeldung funktioniert

- **E-Mail:** Die Anmeldeseite akzeptiert nur Adressen der Schule (`…@lbs4.salzburg.at`, auch Subdomains). Die Adresse wird nicht bestätigt, es wird keine
  E-Mail verschickt, und sie verlässt das Gerät nicht. Sie dient nur der Anzeige („Angemeldet als …“) und dem Ausschluss fremder Adressen.
- **Passwort:** Ein Passwort öffnet den Inhalt. Es gehört allein dem Eigentümer des Portals und wird nicht weitergegeben (siehe „Grenzen“). Groß-/Kleinschreibung, Leerzeichen und Bindestriche zählen nicht.
  Aus dem Passwort wird mit PBKDF2-SHA-256 (600 000 Runden) ein Schlüssel abgeleitet, der den eigentlichen Inhaltsschlüssel auspackt
  (die „Hülle“ steht in `shared/zugang.json`). Der Inhalt selbst ist mit AES-256-GCM verschlüsselt.
- **Angemeldet bleiben:** Der Schlüssel liegt danach in IndexedDB des Browsers (30 Tage, ohne Haken 12 Stunden). Der Service Worker `sw.js` liefert
  jede Seite unter ihrer gewohnten Adresse entschlüsselt aus und merkt sich die verschlüsselten Dateien für den Betrieb ohne Netz.
  „Abmelden“ (Menü oben, auf Lernseiten in der Leiste) löscht Schlüssel und Zwischenspeicher.
- Ohne gültigen Schlüssel führt jede Adresse im Portal (auch alte Lesezeichen) zur Anmeldung und danach zurück zur gewünschten Seite.
- **Ladezustand:** Während das Passwort geprüft und die Seite geladen wird, dreht sich ein Ring im Knopf, und das Schloss am Logo klappert; bei falschem Passwort schüttelt es sich, bei Erfolg öffnet es sich. Mit dem Wunsch nach
  reduzierter Bewegung bleibt es beim Text im Knopf („Prüfe …“, „Lade …“). Auf den Seiten selbst zeigt ein dünner Balken am oberen Rand den Seitenwechsel (`klar/shared/laden.js`, Näheres in `klar/README.md`, „Animationen“).
- **Ohne Netz und bei Fehlern:** Schon besuchte Seiten kommen aus dem verschlüsselten Zwischenspeicher. Eine Seite, die auf dem Gerät noch nie offen war, zeigt ohne Netz eine eigene
  Hinweisseite („Kein Netz“, mit „Erneut versuchen“; sie lädt die Seite von selbst neu, sobald das Netz zurück ist), ebenso bei unbekannten Adressen („Seite nicht gefunden“) und
  Serverfehlern. Die Seiten stehen in `sw.js` (`hinweis()`), sind eigenständig und hell/dunkel wie das Portal. Bilder, Skripte und Daten bekommen weiter nur Text mit dem Statuscode.
  Die Anmeldeseite meldet „Du bist offline“ bzw. „Die Anmeldedaten konnten nicht geladen werden“ mit „Erneut versuchen“ und macht von selbst weiter, wenn das Netz zurück ist.
  Fehlerhafte Eingaben kennzeichnet sie auch für Vorlese-Programme (`aria-invalid`); wer über einen Link von außen kommt, liest, dass es nach der Anmeldung mit dieser Seite weitergeht.
- **Suchindex komprimiert:** Verschlüsselte Dateien lassen sich nicht komprimieren, der Suchindex (`shared/daten.js`, über 3 MB) käme sonst bei jeder Veröffentlichung in voller Größe. `zugang.mjs einpacken` legt darum zusätzlich
  eine gzip-Begleitdatei `shared/daten.js.gz` verschlüsselt in `inhalt/` ab (rund ein Viertel der Bytes; nicht in `klar/`, nicht in der Dateiliste); `sw.js` holt `daten.js` darüber und fällt bei jedem Problem auf die Datei selbst zurück
  (Liste `KOMPRIMIERT` in `sw.js` und `zugang.mjs`). `pruefe` prüft die Begleitdatei. Näheres und Messwerte: `klar/README.md`, „Ladezeit und Geschwindigkeit am Handy“.
- **Nichts von außen:** Nach der Anmeldung lädt keine Seite etwas von einem fremden Server. Schriften, Formeln und Skripte liegen im verschlüsselten Bestand (Näheres in `klar/README.md`, „Schriften und Bibliotheken“).
  Ein Skript von einem fremden Server liefe im selben Ursprung und könnte den gemerkten Schlüssel lesen; und Schriften und Formeln fehlten ohne Netz. Früher kamen die Schriften von Google Fonts und drei Seiten holten Bibliotheken von cdnjs.
  Einzige Einbettung von außen ist ein GeoGebra-Fenster in einem aufklappbaren Abschnitt einer Seite; es lädt erst beim Aufklappen. `klar/tools/test-lokal.mjs` prüft das.
  Schriftdateien holt `sw.js` über den normalen Browser-Cache (GitHub Pages erlaubt 10 Minuten) statt wie alle anderen Dateien mit einer Rückfrage bei jedem Seitenwechsel (`SCHRIFT`): So ist die Schrift beim ersten Zeichnen schon da und der Text springt nicht
  von der Ersatzschrift um. `zugang/test-e2e.mjs` prüft das (Abschnitt 4b).

## Was liegt wo

```
index.html              Anmeldeseite (öffentlich)
404.html                leitet unbekannte Adressen zur Anmeldung; findet sie selbst, ohne festen Pfad (wird von zugang.mjs erzeugt)
sw.js                   Service Worker: entschlüsselt beim Abruf
shared/zugang-kern.js   Kryptokern (Browser, Service Worker, Node)
shared/zugang.json      erlaubte Domain und die Schlüsselhülle (kein Geheimnis ohne das Passwort)
shared/icons/           Seiten-Symbole (öffentlich)
inhalt/<hash>.enc       alle Dateien des Portals, verschlüsselt; der Dateiname verbirgt den Pfad (dazu die gzip-Begleitdatei des Suchindex, siehe „Suchindex komprimiert“)
zugang/zugang.mjs       Kommandozeile: einpacken, auspacken, pruefe, aenderungen, passwort, export, init
zugang/test-*.mjs       Tests (Kern, Kommandozeile, Browser)
klar/                   Klartext des Portals – NICHT im Git (nur .gitignore), siehe unten
```

## Arbeiten am Portal (am Anfang jeder Sitzung)

Der Klartext liegt nur in `klar/` und wird nie committet. Dort sieht alles aus wie früher (`klar/README.md`: Stundenplan, Schularbeiten, Lernseiten, Build).

Das Passwort steht als Umgebungsvariable `LERNPORTAL_PASSWORT` in den Einstellungen der Cloud-Umgebung (Umgebungsmenü in der Titelleiste der Sitzung → Bearbeiten → Umgebungsvariablen),
nicht im Repository und nicht im Chat. Fehlt sie, den Nutzer bitten, sie dort einzutragen; ohne Passwort lässt sich `klar/` nicht wiederherstellen.

```bash
export LERNPORTAL_PASSWORT='xxxx-xxxx-xxxx'                 # in der Umgebung der Sitzung hinterlegt, nie im Repo
node lernseiten/zugang/zugang.mjs auspacken                 # inhalt/ -> klar/
cd lernseiten/klar && node tools/build.mjs                  # ändern, bauen, testen wie gewohnt
cd ../.. && node lernseiten/zugang/zugang.mjs einpacken     # klar/ -> inhalt/ (verschlüsselt)
node lernseiten/zugang/zugang.mjs pruefe                    # nur Erlaubtes öffentlich? alles entschlüsselbar und aktuell?
git add lernseiten && git commit                            # klar/ ist vom Git ausgeschlossen
```

`einpacken` ändert nur Dateien, deren Inhalt sich geändert hat (gleicher Inhalt ergibt dieselbe verschlüsselte Datei), der Git-Verlauf bleibt klein.
`aenderungen` (mit `--json` maschinenlesbar) listet, was sich in `klar/` gegenüber dem verschlüsselten Bestand geändert hat (neu, geändert, entfernt), ohne etwas zu schreiben; darauf bauen `node tools/pruefen.mjs --auto`
(wählt die passenden Tests) und `node tools/liefern.mjs` (einpacken bis Live-Vergleich in einem Befehl) in `klar/` auf, siehe `klar/README.md`, Abschnitt „Schnellweg“.
`pruefe` schlägt an, wenn etwas Lesbares im veröffentlichten Ordner liegt, ein Passwort oder Schlüssel darin steht oder `klar/` und `inhalt/` auseinanderlaufen.
**Nie `klar/` mit `git add -f` hinzufügen.**

Tests: `node lernseiten/zugang/test-kern.mjs`, `node lernseiten/zugang/test-cli.mjs` und (mit Passwort und ausgepacktem `klar/`)
`node lernseiten/zugang/test-e2e.mjs` (Browser; mit `--live https://…/hololens-instruct/` gegen die veröffentlichte Seite, mit `--schnell` ohne die zwei langen Läufe über alle Dateien
und Seiten: rund 20 Sekunden statt 7 Minuten).

**Veröffentlichung:** Jede Änderung an `lernseiten/` auf `main` startet den Workflow „Deploy Lernportal to GitHub Pages“ (`.github/workflows/pages.yml`, von Hand auch über „Run workflow“).
Er besteht aus zwei Jobs: `build` lädt den Ordner `lernseiten` als Paket hoch, `deploy` veröffentlicht es. Früher war beides ein einziger Job, und der Deploy-Schritt meldete manchmal
„Found 0 artifact(s)“, obwohl das Paket gerade hochgeladen war (ein Zeitproblem auf GitHub-Seite, am Inhalt liegt es nicht). Heute genügt es dann, nur den Job `deploy` zu wiederholen
(„Re-run failed jobs“); das Paket aus `build` bleibt erhalten.

## Passwort

- Ein neues Passwort gibt es mit `node lernseiten/zugang/zugang.mjs passwort` (oder `--passwort wunsch`). Das erzeugt zugleich einen **neuen Schlüssel** und
  verschlüsselt alles neu; wer nur das alte Passwort kennt, kommt nicht an neue Inhalte. Angemeldete Browser werden beim nächsten Aufruf zur neuen Anmeldung geschickt.
- Das erzeugte Passwort hat rund 60 Bit (12 Zeichen). Ein selbst gewähltes sollte mindestens so lang und zufällig sein.
- Der Wiederherstellungsschlüssel (`LERNPORTAL_SCHLUESSEL`, 43 Zeichen) öffnet den Bestand auch ohne Passwort. Er gehört an einen sicheren Ort, nicht ins Repo.

## Umzug in ein neues Repository

Das Portal ist unabhängig vom Repository-Namen: Anmeldeseite, Service Worker und 404-Seite arbeiten mit relativen Pfaden (getestet unter zwei verschiedenen Adressen).
`node lernseiten/zugang/zugang.mjs export <leerer Ordner>` kopiert nur das Öffentliche (verschlüsselt, ohne Klartext und ohne Git-Verlauf) in einen Ordner, der der Hauptordner
eines neuen Repositorys wird, samt kurzer README. Dort GitHub Pages einschalten („Deploy from a branch“, Ordner „/ (root)“). So bleibt der frühere Klartext im Verlauf des alten
Repositorys; das alte Repository kann auf privat gestellt werden (dabei wird die alte Seite abgeschaltet, wenn der Tarif Pages für private Repositories nicht erlaubt).

## Grenzen

- **Das Passwort ist der Schutz.** Die verschlüsselten Dateien sind öffentlich; jeder kann dort offline Passwörter durchprobieren. Darum ein langes, zufälliges Passwort
  (kein Wort, kein Datum) und **keine Weitergabe, auch nicht an die Klasse**: Das Portal enthält Inhalte Dritter, die nur mit deren Erlaubnis und nur für den eigenen
  Gebrauch übernommen sind; sie dürfen nicht an andere Personen oder Schulen gelangen. Wer das Passwort kennt, kann alles lesen; auch Kopien, die er früher gespeichert hat, bleiben lesbar.
- **Die E-Mail-Adresse schützt nichts.** Sie wird nicht bestätigt; die Prüfung auf `@lbs4.salzburg.at` läuft im Browser und hält nur Unbeteiligte ab.
- **Frühere Stände bleiben öffentlich sichtbar**, soweit sie vor der Umstellung veröffentlicht wurden: im Git-Verlauf dieses Repositorys, in alten Pull Requests und
  möglicherweise in Suchmaschinen oder Web-Archiven. Ist das Repository öffentlich, kann man sie dort lesen. Wirklich entfernen lässt sich das nur mit einem neuen Repository
  oder einem privaten Repository (GitHub Pages aus privaten Repositories braucht einen Tarif, der das erlaubt).
- Alle Seiten unter derselben `…github.io`-Adresse teilen sich den Browser-Speicher. Fremde Skripte auf anderen Projektseiten derselben Adresse könnten den gemerkten Schlüssel lesen,
  ebenso die Einträge des Notentrackers (Seite „Noten“: persönliche Notenstände, nur im Browser gespeichert, nie gesendet; Sicherung als Datei möglich)
  und die Rekorde und Einstellungen der beiden Apps unter „Artifacts“ (Meme-Arcade, Edelwort: ebenfalls nur im Browser gespeichert, nie gesendet).
- Der Service Worker braucht HTTPS und einen normalen (nicht privaten Firefox-)Browser.
