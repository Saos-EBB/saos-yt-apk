// SAOS YT am Handy – läuft bei document_start im Hauptfenster von youtube.com/robots.txt, vor app.js.
// Übernimmt, was am Desktop bruecke.js + bg.js + saos-bass-host machen:
//   befehl an/aus/umschalten/status → Bass hier in WebAudio (−5 dB vor, +9 dB Low-Shelf bei 100 Hz wie saos-bassboost)
//   befehl laden/notiz            → an die App (saosNativ, Downloads über NewPipe, Hinweis als Toast)
//   {sync, token|fehler}          → nur an listen.js (Abgleich der YT-Listen)
//   App → Seite                   → {geladen}, {ladefehler}, {kopfhoerer}, {mark} als „antwort“ an app.js
// Dazu: navigator.mediaSession-Handler von app.js abfangen, damit Benachrichtigung und Kopfhörertasten sie aufrufen.
const nativ = window.saosNativ;
const senden = o => { try { nativ?.postMessage(JSON.stringify(o)); } catch {} };
const antwort = o => window.postMessage({ saosBass: "antwort", ...o }, location.origin);

// ---------- Bass ----------
// app.js baut Slots → master → analyser → ctx.destination. Alles, was an destination geht, läuft hier vorher
// durch Vorverstärkung + Low-Shelf. Den Analyser merken wir für den großen Visualizer (phone.js).
const bass = { an: localStorage.getItem("saos-phone-bass") === "1", ketten: new Map() };
const verbinden = AudioNode.prototype.connect;
const bassSetzen = k => {
  k.vor.gain.value = bass.an ? Math.pow(10, -5 / 20) : 1;
  k.shelf.gain.value = bass.an ? 9 : 0;
};
AudioNode.prototype.connect = function (ziel, ...rest) {
  if (!(ziel instanceof AudioDestinationNode)) return verbinden.call(this, ziel, ...rest);
  if (this instanceof AnalyserNode) window.saosAnalyser = this;
  const c = this.context;
  let k = bass.ketten.get(c);
  if (!k) {
    k = { vor: c.createGain(), shelf: c.createBiquadFilter() };
    k.shelf.type = "lowshelf"; k.shelf.frequency.value = 100;
    verbinden.call(k.vor, k.shelf); verbinden.call(k.shelf, ziel);
    bass.ketten.set(c, k); bassSetzen(k);
  }
  verbinden.call(this, k.vor, ...rest);
  return ziel;
};

window.addEventListener("message", ev => {
  if (ev.source !== window || ev.data?.saosBass !== "befehl") return;
  const { cmd } = ev.data, text = String(ev.data.text ?? "").slice(0, 300);
  if (cmd === "an" || cmd === "aus" || cmd === "umschalten" || cmd === "status") {
    if (cmd === "an") bass.an = true; else if (cmd === "aus") bass.an = false; else if (cmd === "umschalten") bass.an = !bass.an;
    try { localStorage.setItem("saos-phone-bass", bass.an ? "1" : "0"); } catch {}
    bass.ketten.forEach(bassSetzen);
    antwort({ bass: bass.an });
  } else if (cmd === "laden" || cmd === "notiz" || cmd === "cache" || cmd === "videocache") senden({ cmd, text });
  // queue (Offline-Start am Desktop) und log gibt es am Handy nicht
});

// ---------- Fehlerlog ----------
// JS-Fehler im Hauptfenster (app.js, phone.js, listen.js …) gehen ins Fehlerlog der App (Fehlerlog.java).
// YouTube-iframes laufen in eigenen Fenstern und landen hier nicht.
const fehlerMelden = (art, f) => {
  const text = `${art}: ${f?.stack || f?.message || f}`.slice(0, 2000);
  senden({ cmd: "fehler", quelle: "js", text });
};
window.addEventListener("error", ev => fehlerMelden("fehler", ev.error || `${ev.message} @${ev.filename || "?"}:${ev.lineno}:${ev.colno}`));
window.addEventListener("unhandledrejection", ev => fehlerMelden("promise", ev.reason));

// ---------- Medientasten ----------
const medien = {};
try {
  const ms = navigator.mediaSession, alt = ms?.setActionHandler?.bind(ms);
  const fangen = (a, f) => { medien[a] = f; try { alt?.(a, f); } catch {} };
  if (ms) ms.setActionHandler = fangen;
  else Object.defineProperty(navigator, "mediaSession", { value: { setActionHandler: fangen }, configurable: true });
} catch {}

// ---------- App → Seite ----------
nativ?.addEventListener("message", ev => {
  let m; try { m = JSON.parse(ev.data); } catch { return; }
  if (m.medien) { try { medien[m.medien]?.(); } catch {} return; }
  if (m.sync) { window.saosPhone?.syncAntwort?.(m); return; }      // Token nur an listen.js, nicht an alle Fenster-Hörer
  antwort(m);
});

window.saosPhone = {
  senden, antwort,
  medien: a => { try { medien[a]?.(); } catch {} },
  mark: () => antwort({ mark: true }),
};
