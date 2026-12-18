# SAOS YT · Android

**A one-handed, ad-free music and video player for YouTube on Android, with downloads, ranges and playlist sync.**
**Werbefreie Musik- und Video-App für YouTube auf Android, mit einer Hand bedienbar: Downloads, Bereiche und Playlist-Sync.**

[English](#english) · [Deutsch](#deutsch)

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/bibliothek-steuerring.png" width="240" alt="Library with tabs and the control ring"></td>
    <td align="center"><img src="docs/screenshots/spulen-go.png" width="240" alt="Seek: dial a target, big preview, GO button"></td>
    <td align="center"><img src="docs/screenshots/bereich-von-bis.png" width="240" alt="Set a range (from–to) with the ring"></td>
  </tr>
  <tr>
    <td align="center"><sub>Library · Bibliothek</sub></td>
    <td align="center"><sub>Seek + GO · Spulen + GO</sub></td>
    <td align="center"><sub>Range · Bereich</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/video-hochformat.png" width="240" alt="Video mode: picture on top, queue and ring below"></td>
    <td align="center" colspan="2"><img src="docs/screenshots/video-querformat.png" width="490" alt="Landscape full screen with half a ring in the corner"></td>
  </tr>
  <tr>
    <td align="center"><sub>Video · Videomodus</sub></td>
    <td align="center" colspan="2"><sub>Full screen · Vollbild</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/fehlerlog.png" width="240" alt="Error log with share and clear"></td>
  </tr>
  <tr>
    <td align="center"><sub>Error log · Fehlerlog</sub></td>
  </tr>
</table>

---

## English

SAOS YT is the phone version of the SAOS YT desktop tile. A WebView loads YouTube, the tile's logic (`kachel/app.js`)
runs invisibly inside it, and a phone layer (`src/main/assets/phone/`) draws its own interface on top. Everything is
operated from the bottom of the screen with your thumb.

### Features

- **Music first:** search YouTube and play titles as audio, no video page.
- **Video mode:** ▣ switches the playing title (or any queue entry) to video and back, continuing at the same position. Video is downloaded like music (H.264 up to 720p + AAC, muxed on the phone into one MP4, with a progress display) and played locally, never through YouTube's player. Turn the phone sideways for full screen with half a ring in the corner (hides after 3 s), leave the app for picture-in-picture. Video cache: 1.5 GB, oldest first out.
- **Ad-free:** ad entries are removed from YouTube's player data before the player sees them (`werbefrei.js`, similar to uBlock's `json-prune`).
- **Download-first playback:** a title is first fetched into a cache and then played from the local file. The cache is capped at 500 MB, the least recently played files are removed first.
- **Downloads:** audio-only downloads via [NewPipe Extractor](https://github.com/TeamNewPipe/NewPipeExtractor) (Opus preferred), always the full track. Files land in `Android/data/dev.saos.yt/files/Music/YT` (visible over USB). Adding a fav also downloads it.
- **Local library:** tabs **favs · queue · downloads · listen** (playlists).
- **Queue:** play next, append, play from here, reorder by dragging, remove, save the queue as a list, download the whole queue into favs.
- **Ranges (from–to):** play only a part of a title. Works for streamed and downloaded tracks alike, since downloads always cover the whole track.
- **Timestamps:** mark moments while listening and get them back as a list in the library.
- **Loop:** off → entry → queue.
- **Bass EQ:** one button, low shelf +9 dB at 100 Hz (with −5 dB pre-gain), done in WebAudio.
- **Lock screen and notification controls:** previous, play/pause, next, seek and an extra **timestamp** button. Headset and Bluetooth media buttons work, and playback pauses when headphones are unplugged.
- **Keeps playing** with the screen off or another app in front (foreground service), Back sends the app to the background instead of closing it.
- **YouTube playlist sync** on demand (see below). Playback itself needs no Google account.
- **Ring feel:** native haptic ticks per notch (lighter when spinning fast, rate-limited so it never rattles), firmer feedback at list end, tab change, mode change and GO, plus a soft click sound that does not interrupt the music. Both can be switched off in the menu.
- **Error log:** JS errors, failed downloads (with stack trace), sync errors, app and WebView crashes go to `Android/data/dev.saos.yt/files/fehlerlog.txt` (max 256 KB). Menu → **⚠ fehlerlog** shows it, with share and clear.
- **Light on the battery:** the screen is only redrawn while something moves; idle CPU dropped from ~190 % to ~10 %. Long titles scroll through once when they change.

### One-handed control

The bottom part of the screen is a large **control ring** (“turntable”) with **▶** in its center and ⏮ ⏭ beside it.

| Action | Effect |
| --- | --- |
| **Turn the ring** | Moves the highlight through the current list; a fast turn keeps spinning (momentum). At the end of a list it moves on to the next tab. |
| **Tap the ring** | Switches mode: **select → seek → queue** |
| **▶ (center)** | Plays/opens the highlighted entry, otherwise play/pause. Long press opens the menu for the highlighted entry (or the main menu). |
| **seek mode** | Turning sets a *target* only, the display shows it large with a progress bar (slow = seconds, fast = coarse). **GO** jumps there. Tap the ring or Back to discard. |
| **range** | Turn to the start → ✓, turn to the end → ✓ saves it. Long press ✓ for “whole title (no range)” or cancel. |
| ▣ | Video on/off for the playing title. |
| EQ · ↓ · ♥ | Bass on/off, download, fav. They act on the highlighted entry, otherwise on the playing title. |
| **Video** | Tap the picture = play/pause · ⛶ = full screen (landscape) · ⧉ = picture-in-picture. |

Gestures on titles: **tap** = play · **swipe →** = play next · **swipe ←** = fav · **long press** = menu
(in the queue: drag to reorder).

### Playlist sync

Google blocks sign-in inside WebViews, so YouTube playlists are kept locally and synced only when you press
**⋯ → sync mit youtube**. The app asks Google Play services for a short-lived token (not stored anywhere), uploads
local changes (new list, add, remove, rename) and then fetches all your playlists plus “liked videos” through the
YouTube Data API v3.

Setup for your own build:

1. Create a Google Cloud project and enable **YouTube Data API v3**.
2. Create an **OAuth client of type Android** with package name `dev.saos.yt` and the **SHA-1 fingerprint of the key
   you sign the APK with** (e.g. `keytool -list -v -keystore <your keystore>`).
3. Configure the OAuth consent screen; while in testing mode, add your account as a test user.

Without this setup everything else works, only the sync button fails.

### Building

```sh
./apk-bauen            # builds saos-yt.apk in the repo root
./apk-bauen --install  # and installs it via adb
```

Requirements: Android SDK (`ANDROID_HOME`, default `~/Android/Sdk`), Java 17. The release build is signed with the
debug keystore (`~/.android/debug.keystore`) so updates install over the previous version. minSdk 28 (Android 9),
targetSdk 36. JetBrains Mono is bundled if installed on the build machine, otherwise the system monospace font is used.
WebView debugging is off in the APK. For Chrome DevTools over adb during development, add
`WebView.setWebContentsDebuggingEnabled(true);` at the start of `MainActivity.onCreate` and remove it before a release.

### Project layout

| Path | Content |
| --- | --- |
| `src/main/java/dev/saos/yt/` | Android shell: `MainActivity` (WebView, bridge, rotation, picture-in-picture), `Wiedergabe` (MediaSession, notification, lock screen), `Laden` (downloads + cache via NewPipe Extractor, video mux), `Lokal` (local files, cache, local file server), `Konto` (token for sync), `Haptik` (ring vibration), `Fehlerlog` (error log) |
| `src/main/assets/phone/` | Phone UI `phone.js` / `phone.css`, ring feel `haptik.js`, playlist sync `listen.js`, ad removal `werbefrei.js`, bridge + bass + error capture `vorher.js` |
| `kachel/` | `app.js` / `app.css` shared with the desktop tile (queue, favs, timestamps, loop, bass, player) |
| `mockups/` | HTML design draft of the video mode (older drafts are in the git history) |
| `docs/` | `build-log.md` (why each step was done, what was left out), `screenshots/` for this README |

`kachel/` is a copy of the desktop tile's files. `app.js` is shared between desktop and phone; phone-only parts hook in
via `window.saosYtQuelle` and do not affect the desktop. Update the copy with `./kachel-holen [source folder]`.

---

## Deutsch

SAOS YT ist die Handy-Fassung der SAOS-YT-Desktop-Kachel. Ein WebView lädt YouTube, darin läuft unsichtbar die Logik
der Kachel (`kachel/app.js`), und eine Handy-Schicht (`src/main/assets/phone/`) zeichnet die eigene Oberfläche darüber.
Bedient wird alles unten mit dem Daumen.

### Funktionen

- **Musik zuerst:** YouTube durchsuchen und Titel als Audio hören, ohne Videoseite.
- **Videomodus:** ▣ schaltet den laufenden Titel (oder jeden Queue-Eintrag) auf Video und zurück, an derselben Stelle. Videos werden wie Musik erst geladen (H.264 bis 720p + AAC, am Handy zu einer MP4 gemuxt, mit Fortschrittsanzeige) und lokal gespielt, nie über YouTubes Player. Handy quer = Vollbild mit halbem Ring in der Ecke (blendet nach 3 s aus), App verlassen = Bild im Bild. Video-Zwischenspeicher: 1,5 GB, älteste zuerst raus.
- **Werbefrei:** Werbe-Einträge werden aus YouTubes Player-Daten gestrichen, bevor der Player sie sieht (`werbefrei.js`, ähnlich uBlock `json-prune`).
- **Erst laden, dann spielen:** Ein Titel wird zuerst in einen Zwischenspeicher geladen und dann aus der lokalen Datei gespielt. Der Zwischenspeicher hat höchstens 500 MB, am längsten nicht gespielte Dateien fliegen zuerst raus.
- **Downloads:** Audio-Downloads über [NewPipe Extractor](https://github.com/TeamNewPipe/NewPipeExtractor) (Opus bevorzugt), immer der ganze Titel. Ablage in `Android/data/dev.saos.yt/files/Music/YT` (per USB sichtbar). Ein Fav wird gleich mitgeladen.
- **Lokale Bibliothek:** Reiter **favs · queue · downloads · listen**.
- **Queue:** als nächstes, hinten anhängen, ab hier spielen, per Ziehen umsortieren, entfernen, Queue als Liste speichern, ganze Queue laden + in Favs.
- **Bereiche (von–bis):** nur einen Teil eines Titels spielen. Geht bei gestreamten und bei geladenen Titeln, denn Downloads umfassen immer den ganzen Titel.
- **Timestamps:** Stellen beim Hören markieren, sie stehen danach als Liste in der Bibliothek.
- **Loop:** aus → Eintrag → Queue.
- **Bass-EQ:** ein Knopf, Low-Shelf +9 dB bei 100 Hz (mit −5 dB Vorabsenkung), in WebAudio.
- **Steuerung auf Sperrbildschirm und in der Benachrichtigung:** zurück, Play/Pause, weiter, Spulen und eine eigene **Timestamp**-Taste. Medientasten von Kopfhörern und Bluetooth gehen, beim Abstecken der Kopfhörer pausiert die Wiedergabe.
- **Spielt weiter** bei ausgeschaltetem Bildschirm oder anderer App im Vordergrund (Vordergrund-Dienst), Zurück schickt die App in den Hintergrund statt sie zu beenden.
- **Sync der YouTube-Playlists** auf Knopfdruck (siehe unten). Zum Abspielen braucht es kein Google-Konto.
- **Ring-Gefühl:** native Haptik pro Raste (schnell gedreht leichter, begrenzt, damit es nie rattert), deutlichere Rückmeldung am Listenende, beim Reiterwechsel, Moduswechsel und GO, dazu ein leiser Klick-Ton, der die Musik nicht unterbricht. Beides im Menü abschaltbar.
- **Fehlerlog:** JS-Fehler, fehlgeschlagene Downloads (mit Stacktrace), Sync-Fehler, App- und WebView-Abstürze landen in `Android/data/dev.saos.yt/files/fehlerlog.txt` (max. 256 KB). Menü → **⚠ fehlerlog** zeigt es, mit Teilen und Leeren.
- **Schont den Akku:** neu gezeichnet wird nur, solange sich etwas bewegt; im Leerlauf von ~190 % auf ~10 % CPU. Lange Titel laufen beim Wechsel einmal durch.

### Bedienung mit einer Hand

Unten sitzt ein großer **Steuerring** („Plattenteller“) mit **▶** in der Mitte und ⏮ ⏭ daneben.

| Aktion | Wirkung |
| --- | --- |
| **Ring drehen** | Bewegt die Markierung durch die angezeigte Liste; schnell gedreht läuft er mit Schwung nach. Am Listenende geht es in den nächsten Reiter. |
| **Ring antippen** | Modus wechseln: **wählen → spulen → queue** |
| **▶ (Mitte)** | Markiertes spielen/öffnen, sonst Play/Pause. Lange drücken = Menü zum Markierten (oder Hauptmenü). |
| **Modus spulen** | Drehen stellt nur ein *Ziel* ein, die Anzeige zeigt es groß mit Fortschrittsbalken (langsam = sekundengenau, schnell = grob). **GO** springt hin. Ring antippen oder Zurück verwirft. |
| **bereich** | Start drehen → ✓, Ende drehen → ✓ speichert. ✓ lange drücken = „ganz (kein Bereich)“ oder abbrechen. |
| ▣ | Video an/aus für den laufenden Titel. |
| EQ · ↓ · ♥ | Bass an/aus, laden, Fav. Wirken aufs Markierte, sonst auf den laufenden Titel. |
| **Video** | Bild antippen = Play/Pause · ⛶ = Vollbild (quer) · ⧉ = Bild im Bild. |

Gesten auf Titeln: **tippen** = spielen · **→ wischen** = als nächstes · **← wischen** = Fav · **lange drücken** = Menü
(in der Queue: ziehen = verschieben).

### Playlist-Sync

Google sperrt die Anmeldung im WebView. Darum liegen die YouTube-Listen lokal und werden nur über
**⋯ → sync mit youtube** abgeglichen. Die App holt über die Google-Play-Dienste ein kurzlebiges Token (wird nirgends
gespeichert), schickt erst die lokalen Änderungen hoch (neue Liste, hinzufügen, entfernen, umbenennen) und holt dann
alle eigenen Playlists plus „Videos mit Mag ich“ über die YouTube Data API v3.

Einrichtung für einen eigenen Build:

1. Google-Cloud-Projekt anlegen und **YouTube Data API v3** einschalten.
2. **OAuth-Client vom Typ Android** anlegen, mit Paketname `dev.saos.yt` und dem **SHA-1-Fingerabdruck des Schlüssels,
   mit dem die APK signiert wird** (z. B. `keytool -list -v -keystore <dein Keystore>`).
3. OAuth-Zustimmungsbildschirm einrichten; im Testmodus das eigene Konto als Testnutzer eintragen.

Ohne diese Einrichtung geht alles andere, nur der Sync-Knopf schlägt fehl.

### Bauen

```sh
./apk-bauen            # legt saos-yt.apk ins Repo
./apk-bauen --install  # und spielt sie per adb aufs Handy
```

Voraussetzungen: Android SDK (`ANDROID_HOME`, sonst `~/Android/Sdk`), Java 17. Der Release-Build wird mit dem
Debug-Keystore (`~/.android/debug.keystore`) signiert, damit Updates über die alte Version gehen. minSdk 28
(Android 9), targetSdk 36. JetBrains Mono kommt mit, wenn sie auf dem Build-Rechner installiert ist, sonst nimmt die
App die System-Monoschrift. Das WebView-Debugging ist in der APK aus. Für Chrome-DevTools über adb beim Entwickeln
`WebView.setWebContentsDebuggingEnabled(true);` an den Anfang von `MainActivity.onCreate` setzen und vor einem Release
wieder rausnehmen.

### Projektaufbau

| Pfad | Inhalt |
| --- | --- |
| `src/main/java/dev/saos/yt/` | Android-Hülle: `MainActivity` (WebView, Brücke, Drehen, Bild im Bild), `Wiedergabe` (MediaSession, Benachrichtigung, Sperrbildschirm), `Laden` (Downloads + Zwischenspeicher über NewPipe Extractor, Video-Mux), `Lokal` (lokale Dateien, Zwischenspeicher, lokaler Dateiserver), `Konto` (Token für den Sync), `Haptik` (Ring-Vibration), `Fehlerlog` |
| `src/main/assets/phone/` | Handy-Oberfläche `phone.js` / `phone.css`, Ring-Gefühl `haptik.js`, Playlist-Sync `listen.js`, Werbung raus `werbefrei.js`, Brücke + Bass + Fehler abfangen `vorher.js` |
| `kachel/` | `app.js` / `app.css`, gemeinsam mit der Desktop-Kachel (Queue, Favs, Timestamps, Loop, Bass, Player) |
| `mockups/` | HTML-Entwurf des Videomodus (ältere Entwürfe im Git-Verlauf) |
| `docs/` | `build-log.md` (warum es jeden Step gab, was weggelassen wurde), `screenshots/` für diese README |

`kachel/` ist eine Kopie der Dateien der Desktop-Kachel. `app.js` ist Desktop und Handy gemeinsam; Handy-Teile hängen an
`window.saosYtQuelle` und stören den Desktop nicht. Nachziehen mit `./kachel-holen [Quellordner]`.
