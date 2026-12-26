🇬🇧 English · [🇩🇪 Deutsch](README.de.md)

# SAOS YT for Android

A one-handed music and video player for YouTube on Android. A WebView, a shared JavaScript core and a native Java shell, built around a large control ring operated with the thumb.

Desktop version: [saos-yt](https://github.com/Saos-EBB/saos-yt)

## Why, what, hard part, next

- **Why:** I wanted to listen with one hand, audio first and without ads. Existing apps either need the video page, show ads, or are not usable with one hand. Here everything sits at the bottom of the screen, and the same code that drives my desktop player also runs on the phone.
- **What I built:** An Android shell (WebView, MediaSession, foreground service, downloads, cache, haptics, error log) around `kachel/app.js`, which is shared with the desktop version. A phone layer draws the interface and the control ring on top. Phone-only parts hook in via `window.saosYtQuelle`, so the desktop is not affected.
- **The hard part:** Google blocks sign-in inside WebViews. Playlists therefore live locally and sync on demand through a short-lived token from Google Play services and the YouTube Data API v3. Streaming also kept dropping out until the cookie banner was declined up front.
- **Next:** A gif of the ring in action and screenshots with neutral demo content.

Built with Claude Code as a helper. I decide, review and test.

## Features

- **Music first:** search and play titles as audio, no video page.
- **Video mode:** switches the playing title (or any queue entry) to video and back at the same position. Video is downloaded (H.264 up to 720p + AAC, muxed on the phone into one MP4) and played locally. Landscape gives full screen with half a ring in the corner, leaving the app gives picture-in-picture.
- **Ad filtering:** ad entries are removed from the player data before the player sees them (`werbefrei.js`).
- **Download-first playback:** a title is fetched to a cache (max. 500 MB, least recently played removed first), then played from the local file.
- **Downloads:** audio via [NewPipe Extractor](https://github.com/TeamNewPipe/NewPipeExtractor), Opus preferred, always the full track.
- **Library:** tabs favs, queue, downloads, lists. Queue with play next, append, drag to reorder, save as list.
- **Ranges (from–to):** play only part of a title, also for downloaded tracks.
- **Timestamps:** mark moments while listening and find them again as a list.
- **Loop:** off, entry, queue.
- **Bass EQ:** low shelf +9 dB at 100 Hz (WebAudio).
- **Lock screen and notification controls**, headset/Bluetooth buttons, playback continues with the screen off (foreground service).
- **Play on request:** other apps can send a search term (`MEDIA_PLAY_FROM_SEARCH`), the first hit starts right away.
- **Playlist sync** with YouTube on demand. Playback needs no Google account.
- **Haptics and click sound** on the ring, modelled on a rotary selector.
- **Error log:** JS errors, failed downloads, sync errors and crashes go to a local file, viewable in the app with share and clear.

<img src="docs/screenshots/fehlerlog.png" width="240" alt="Error log with share and clear">

## One-handed control

The lower part of the screen is a **control ring** with play in the centre and previous/next beside it.

| Action | Effect |
| --- | --- |
| Turn the ring | Moves the highlight through the list; a fast turn keeps spinning. At the end of a list it continues to the next tab. |
| Tap the ring | Switches mode: select, seek, queue |
| Play (centre) | Plays/opens the highlighted entry, otherwise play/pause. Long press opens the menu. |
| Seek mode | Turning sets a target only, shown large with a progress bar. **GO** jumps there. |
| Range | Turn to the start, confirm, turn to the end, confirm. |
| ▣ | Video on/off for the playing title. |

On titles: tap = play, swipe right = play next, swipe left = fav, long press = menu.

## Tech stack

Java 17, Android SDK (minSdk 28, targetSdk 36), Gradle with Android Gradle Plugin 9.5.2, WebView + androidx.webkit, MediaSession, NewPipe Extractor v0.27.1, Google Play services auth, vanilla JavaScript and CSS.

## Build

```sh
./apk-bauen            # builds saos-yt.apk in the repo root
./apk-bauen --install  # and installs it via adb
```

Requirements: Android SDK (`ANDROID_HOME`, default `~/Android/Sdk`), Java 17. The release build is signed with the debug keystore so updates install over the previous version. JetBrains Mono is bundled if installed on the build machine, otherwise the system monospace font is used.

### Playlist sync (own build)

1. Create a Google Cloud project and enable **YouTube Data API v3**.
2. Create an **OAuth client of type Android** with package name `dev.saos.yt` and the SHA-1 fingerprint of the key you sign with.
3. Configure the consent screen and add your account as test user.

Without this, everything else works; only the sync button fails.

## Project layout

| Path | Content |
| --- | --- |
| `src/main/java/dev/saos/yt/` | Android shell: `MainActivity`, `Wiedergabe` (media session), `Laden` (downloads), `Lokal` (files, cache), `Konto` (sync token), `Haptik` |
| `src/main/assets/phone/` | Phone UI, playlist sync, ad filtering, bridge |
| `kachel/` | Copy of the desktop player's `app.js`/`app.css`; update with `./kachel-holen` |
| `mockups/` | HTML design draft of the video mode |
| `docs/` | Build log, screenshot |

## Responsible use

Private learning project, not affiliated with or endorsed by YouTube or Google, and no APKs are distributed. Using it is your own responsibility with respect to the YouTube Terms of Service; only download what you are allowed to keep.

## License

GPL-3.0, see [LICENSE](LICENSE). Copyright (c) 2026 Saos-EBB. The app uses NewPipe Extractor, which is GPL-3.0.
