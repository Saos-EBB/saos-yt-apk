# Build-Log

## 2026-12-18 — delete(phone): tote CSS-Regeln, veralteter Kopfkommentar
**Was:** Code-Audit vor der fertigen APK. JS (phone/haptik/listen/vorher/werbefrei) und Java ohne ungenutzte Funktionen, Variablen, Imports oder Drawables; tot waren nur `.abschnitt`, `.aktionicon`, `.bereichzeit`, `.schieber` aus älteren Layouts. Der Kopfkommentar von phone.js beschrieb noch die alte Track-Leiste.
**Nicht gebaut:** kein Lint-Setup, keine Änderung an `kachel/app.js` (mit der Desktop-Kachel geteilt, dort benutzt).
