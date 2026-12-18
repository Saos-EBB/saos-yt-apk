# SAOS YT · Android

Reine Musik-App fürs Handy auf Basis der SAOS-YT-Kachel: YouTube-Wiedergabe ohne Werbung, Audio-Downloads,
Favs, Queue, Bereiche (von–bis), Timestamps und Sync der YouTube-Playlists. Bedient wird mit einer Hand
über einen Steuerring unten.

## Aufbau
- `src/main/java/dev/saos/yt/`: Android-Hülle (WebView, MediaSession/Sperrbildschirm, Downloads über
  NewPipe-Extractor, Zwischenspeicher, Google-Anmeldung nur für den Playlist-Sync)
- `src/main/assets/phone/`: Handy-Oberfläche (`phone.js`, `phone.css`), Playlist-Sync (`listen.js`)
- `kachel/`: `app.js`/`app.css` der Desktop-Kachel (Kopie, nachziehen mit `./kachel-holen`)
- `mockups/`: Design-Entwürfe

## Bauen
```sh
./apk-bauen            # legt saos-yt.apk hierher
./apk-bauen --install  # und spielt sie per adb aufs Handy
```
Braucht Android SDK (`ANDROID_HOME` oder `~/Android/Sdk`) und Java 17. Signiert wird mit `~/.android/debug.keystore`.

## Bedienung
- **Ring drehen**: Markierung durch die Liste (mit Schwung), am Listenende in den nächsten Reiter
- **Ring antippen**: Modus wechseln (wählen → spulen → queue)
- **▶**: Markiertes spielen, sonst Play/Pause · lange = Menü
- **spulen**: Ring dreht das Ziel, die Anzeige zeigt es groß, **GO** springt hin
- **bereich**: Start drehen → ✓ → Ende drehen → ✓
- Titel: → wischen = als nächstes, ← wischen = Fav, lange drücken = Menü
