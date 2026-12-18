# Build-Log

## 2026-12-18 — chore(release): fertige APK
**Was:** saos-yt.apk ohne WebView-Debugging gebaut und installiert (kein DevTools-Socket mehr, App startet und zeichnet). Die Debug-Zeile war nur lokal, nie im Git.
**Nicht gebaut:** kein eigener Release-Keystore (bleibt Debug-Keystore, damit Updates über die alte Version gehen).

## 2026-12-18 — chore(readme): Debug-Hinweis und docs/
**Was:** README (en/de) sagt jetzt, dass das WebView-Debugging in der APK aus ist und wie man es zum Entwickeln einschaltet; `docs/` mit build-log.md im Projektaufbau.
**Nicht gebaut:** keine neuen Abschnitte.

## 2026-12-18 — chore(repo): Aufräumen
**Was:** Auf Kevins Auswahl gelöscht: Mockups redesign/skizze/ring2/unten4 (umgesetzt oder verworfen, bleiben im Git-Verlauf; video.html bleibt), Eclipse-Reste (.classpath, .project, .settings/), Worktree + Branch des Haptik-Agenten (schon gemergt). Verweise darauf in phone.js und README angepasst.
**Nicht gebaut:** —

## 2026-12-18 — delete(phone): tote CSS-Regeln, veralteter Kopfkommentar
**Was:** Code-Audit vor der fertigen APK. JS (phone/haptik/listen/vorher/werbefrei) und Java ohne ungenutzte Funktionen, Variablen, Imports oder Drawables; tot waren nur `.abschnitt`, `.aktionicon`, `.bereichzeit`, `.schieber` aus älteren Layouts. Der Kopfkommentar von phone.js beschrieb noch die alte Track-Leiste.
**Nicht gebaut:** kein Lint-Setup, keine Änderung an `kachel/app.js` (mit der Desktop-Kachel geteilt, dort benutzt).
