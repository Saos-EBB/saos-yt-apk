[🇬🇧 English](README.md) · 🇩🇪 Deutsch

# SAOS YT für Android

Ein Musik- und Video-Player für YouTube auf Android, mit einer Hand bedienbar. WebView, ein gemeinsamer JavaScript-Kern und eine native Java-Hülle, gebaut um einen großen Steuerring für den Daumen.

Desktop-Fassung: [saos-yt](https://github.com/Saos-EBB/saos-yt)

## Warum, was, schwierigster Teil, als Nächstes

- **Warum:** Ich wollte mit einer Hand hören, Audio zuerst und ohne Werbung. Vorhandene Apps brauchen entweder die Videoseite, zeigen Werbung oder lassen sich nicht mit einer Hand bedienen. Hier sitzt alles unten am Bildschirm, und derselbe Code wie in meinem Desktop-Player läuft auch auf dem Handy.
- **Was ich gebaut habe:** Eine Android-Hülle (WebView, MediaSession, Vordergrund-Dienst, Downloads, Cache, Haptik, Fehlerlog) um `kachel/app.js`, das mit der Desktop-Fassung geteilt wird. Eine Handy-Schicht zeichnet Oberfläche und Steuerring darüber. Handy-Teile hängen an `window.saosYtQuelle`, der Desktop bleibt unberührt.
- **Der schwierigste Teil:** Google sperrt die Anmeldung im WebView. Playlists liegen deshalb lokal und werden auf Wunsch über ein kurzlebiges Token der Google-Play-Dienste und die YouTube Data API v3 abgeglichen. Das Streaming setzte außerdem aus, bis der Cookie-Hinweis vorab abgelehnt wurde.
- **Als Nächstes:** Ein GIF vom Ring in Aktion und Screenshots mit neutralen Demo-Inhalten.

Mit Claude Code als Helfer gebaut. Ich entscheide, prüfe und teste.

## Funktionen

- **Musik zuerst:** Titel suchen und als Audio hören, ohne Videoseite.
- **Videomodus:** schaltet den laufenden Titel (oder einen Queue-Eintrag) an derselben Stelle auf Video und zurück. Video wird geladen (H.264 bis 720p + AAC, auf dem Handy zu einem MP4 zusammengefügt) und lokal gespielt. Quer gibt es Vollbild mit halbem Ring in der Ecke, beim Verlassen der App Bild im Bild.
- **Werbefilter:** Werbe-Einträge werden aus den Player-Daten entfernt, bevor der Player sie sieht (`werbefrei.js`).
- **Erst laden, dann spielen:** Ein Titel kommt zuerst in einen Zwischenspeicher (max. 500 MB, am längsten nicht gespielte Dateien fliegen zuerst raus) und wird dann lokal gespielt.
- **Downloads:** Audio über [NewPipe Extractor](https://github.com/TeamNewPipe/NewPipeExtractor), Opus bevorzugt, immer der ganze Titel.
- **Bibliothek:** Reiter favs, queue, downloads, listen. Queue mit als nächstes, anhängen, Ziehen zum Umsortieren, als Liste speichern.
- **Bereiche (von–bis):** nur einen Teil eines Titels spielen, auch bei geladenen Titeln.
- **Timestamps:** Stellen beim Hören markieren und später als Liste wiederfinden.
- **Loop:** aus, Eintrag, Queue.
- **Bass-EQ:** Low-Shelf +9 dB bei 100 Hz (WebAudio).
- **Steuerung auf Sperrbildschirm und in der Benachrichtigung**, Kopfhörer-/Bluetooth-Tasten, Wiedergabe läuft bei ausgeschaltetem Bildschirm weiter (Vordergrund-Dienst).
- **Spielen auf Zuruf:** Andere Apps schicken einen Suchbegriff (`MEDIA_PLAY_FROM_SEARCH`), der erste Treffer läuft sofort.
- **Playlist-Sync** mit YouTube auf Knopfdruck. Zum Abspielen braucht es kein Google-Konto.
- **Haptik und Klick-Ton** am Ring, nach dem Vorbild eines Auswahlrads.
- **Fehlerlog:** JS-Fehler, fehlgeschlagene Downloads, Sync-Fehler und Abstürze landen in einer lokalen Datei, in der App einsehbar mit Teilen und Leeren.

<img src="docs/screenshots/fehlerlog.png" width="240" alt="Fehlerlog mit Teilen und Leeren">

## Bedienung mit einer Hand

Unten sitzt ein **Steuerring** mit Play in der Mitte und zurück/weiter daneben.

| Aktion | Wirkung |
| --- | --- |
| Ring drehen | Bewegt die Markierung durch die Liste; schnell gedreht läuft er nach. Am Listenende geht es in den nächsten Reiter. |
| Ring antippen | Modus wechseln: wählen, spulen, queue |
| Play (Mitte) | Markiertes spielen/öffnen, sonst Play/Pause. Lange drücken öffnet das Menü. |
| Modus spulen | Drehen stellt nur ein Ziel ein, groß mit Fortschrittsbalken. **GO** springt hin. |
| Bereich | Start drehen, bestätigen, Ende drehen, bestätigen. |
| ▣ | Video an/aus für den laufenden Titel. |

Auf Titeln: tippen = spielen, nach rechts wischen = als nächstes, nach links wischen = Fav, lange drücken = Menü.

## Tech-Stack

Java 17, Android SDK (minSdk 28, targetSdk 36), Gradle mit Android Gradle Plugin 9.5.2, WebView + androidx.webkit, MediaSession, NewPipe Extractor v0.27.1, Google-Play-Dienste (Auth), reines JavaScript und CSS.

## Bauen

```sh
./apk-bauen            # legt saos-yt.apk ins Repo
./apk-bauen --install  # und spielt sie per adb aufs Handy
```

Voraussetzungen: Android SDK (`ANDROID_HOME`, sonst `~/Android/Sdk`), Java 17. Der Release-Build wird mit dem Debug-Keystore signiert, damit Updates über die alte Version gehen. JetBrains Mono kommt mit, wenn sie auf dem Build-Rechner installiert ist, sonst nimmt die App die System-Monoschrift.

### Playlist-Sync (eigener Build)

1. Google-Cloud-Projekt anlegen und **YouTube Data API v3** einschalten.
2. **OAuth-Client vom Typ Android** anlegen, mit Paketname `dev.saos.yt` und dem SHA-1-Fingerabdruck des Signierschlüssels.
3. Zustimmungsbildschirm einrichten und das eigene Konto als Testnutzer eintragen.

Ohne das geht alles andere, nur der Sync-Knopf schlägt fehl.

## Projektaufbau

| Pfad | Inhalt |
| --- | --- |
| `src/main/java/dev/saos/yt/` | Android-Hülle: `MainActivity`, `Wiedergabe` (Media-Session), `Laden` (Downloads), `Lokal` (Dateien, Cache), `Konto` (Sync-Token), `Haptik` |
| `src/main/assets/phone/` | Handy-Oberfläche, Playlist-Sync, Werbefilter, Brücke |
| `kachel/` | Kopie von `app.js`/`app.css` des Desktop-Players; nachziehen mit `./kachel-holen` |
| `mockups/` | HTML-Entwurf des Videomodus |
| `docs/` | Build-Log, Screenshot |

## Verantwortungsvolle Nutzung

Privates Lernprojekt, nicht mit YouTube oder Google verbunden oder von ihnen unterstützt, es werden keine APKs verteilt. Die Nutzung geschieht auf eigene Verantwortung im Hinblick auf die YouTube-Nutzungsbedingungen; nur laden, was du behalten darfst.

## Lizenz

GPL-3.0, siehe [LICENSE](LICENSE). Copyright (c) 2026 Saos-EBB. Die App nutzt NewPipe Extractor, das unter GPL-3.0 steht.
