// SAOS YT am Handy – Gefühl des Steuerrings: Haptik (über die App, Haptik.java) + leiser Klick-Ton (WebAudio).
// Vorbild iOS-Auswahlrad: kurz, trocken, leicht – nie Brummen oder Rattern.
//   saosHaptik.fuehl(art, s)   art: raste · zeit · rasten · anschlag · reiter · modus · ok · lang · tipp
//                              s (0..1, optional) = Deutlichkeit; bei raste/zeit aus dem Abstand der Rasten berechnet
//   saosHaptik.ton / .fuehlen  an/aus (bleibt in localStorage „saos-phone-haptik“)
// Taktbegrenzung: Rasten höchstens alle 32 ms (im schnellen Schwung 48 ms), überzählige fallen weg statt zu stauen.
// Ton: eigener AudioContext, kein <audio>, kein Audio-Fokus – die Musik (app.js, eigener Kontext) wird nicht unterbrochen.
// Der Kontext schläft nach 5 s Ruhe und wacht beim nächsten Antippen wieder auf (spart Akku).
(() => {
  "use strict";
  if (window.top !== window || location.pathname !== "/robots.txt") return;
  const LS = "saos-phone-haptik";
  const einst = { ton: true, fuehlen: true, laut: 0.2 };
  try { Object.assign(einst, JSON.parse(localStorage.getItem(LS) || "{}")); } catch {}
  const speichern = () => { try { localStorage.setItem(LS, JSON.stringify(einst)); } catch {} };

  // ---------- Ton ----------
  let ctx = null, master = null, klick = null, tock = null, schlafUhr = 0;
  // Puffer einmal berechnen: Klick = Rauschspitze + kurzer 2,9-kHz-Ton, beide in 1–2 ms abklingend, leicht weichgefiltert
  function puffer(ms, f) {
    const sr = ctx.sampleRate, n = Math.round(sr * ms / 1000), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
    const a = 1 - Math.exp(-2 * Math.PI * 7000 / sr);
    let y = 0, spitze = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr, an = Math.min(1, t / 0.00012);           // 0,12 ms Einschwingen gegen harte Kante
      y += a * (f(t) * an - y); d[i] = y; spitze = Math.max(spitze, Math.abs(y));
    }
    for (let i = 0; i < n; i++) d[i] /= spitze || 1;
    return b;
  }
  const rausch = () => Math.random() * 2 - 1;
  function bauen() {
    try { ctx = new AudioContext({ latencyHint: "interactive" }); } catch { ctx = null; return; }
    master = ctx.createGain(); master.gain.value = einst.laut;
    master.connect(ctx.destination);
    klick = puffer(10, t => 0.5 * rausch() * Math.exp(-t / 0.0006) + 0.7 * Math.sin(2 * Math.PI * 2900 * t) * Math.exp(-t / 0.0016));
    tock = puffer(40, t => Math.sin(2 * Math.PI * 520 * t) * Math.exp(-t / 0.006) + 0.4 * Math.sin(2 * Math.PI * 1040 * t) * Math.exp(-t / 0.003)
      + 0.3 * rausch() * Math.exp(-t / 0.0008));
  }
  function schlafen() { clearTimeout(schlafUhr); schlafUhr = setTimeout(() => { if (ctx?.state === "running") ctx.suspend().catch(() => {}); }, 5000); }
  function wach() {
    if (!einst.ton) return;
    if (!ctx) bauen();
    if (!ctx) return;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    schlafen();
  }
  // Klang je Ereignis: [Puffer, Tonhöhe, Lautstärke, Verzögerung ms]
  const KLANG = {
    raste: [["k", 1, 1, 0]],
    zeit: [["k", 0.78, 0.8, 0]],
    rasten: [],                                                    // Absetzen nur fühlbar, wie bei iOS
    anschlag: [["t", 1, 0.9, 0]],
    reiter: [["k", 0.85, 1, 0], ["k", 1, 0.7, 45]],
    modus: [["k", 0.7, 1.1, 0]],
    ok: [["k", 1, 0.9, 0], ["k", 1.3, 1, 70]],
    lang: [["k", 0.75, 1, 0]],
    tipp: [["k", 1.05, 0.7, 0]],
  };
  function ton(art, s) {
    const teile = KLANG[art];
    if (!teile?.length) return;
    wach();
    if (!ctx) return;
    const t0 = ctx.currentTime;
    for (const [p, hoehe, laut, ms] of teile) {
      const q = ctx.createBufferSource(), g = ctx.createGain();
      q.buffer = p === "t" ? tock : klick;
      // schneller = minimal heller und leiser, dazu ±1,5 % Zufall, damit es nicht maschinell klingt
      q.playbackRate.value = hoehe * (1 + 0.08 * (1 - s)) * (1 + (Math.random() - 0.5) * 0.03);
      g.gain.value = laut * (0.55 + 0.45 * s);
      q.connect(g); g.connect(master);
      q.start(t0 + ms / 1000);
    }
  }
  document.addEventListener("pointerdown", wach, { capture: true, passive: true });
  document.addEventListener("visibilitychange", () => { if (document.hidden && ctx?.state === "running") ctx.suspend().catch(() => {}); });

  // ---------- Haptik ----------
  function fuehlen(art, s) {
    const senden = window.saosPhone?.senden;
    if (senden) senden({ cmd: "haptik", art, s: Math.round(s * 100) / 100 });
    else navigator.vibrate?.(art === "raste" || art === "zeit" || art === "rasten" || art === "tipp" ? 4 : 12);
  }

  // ---------- Takt ----------
  let letzt = 0, letzteRaste = 0, letzterAnschlag = 0;
  function fuehl(art, s) {
    const t = performance.now();
    if (art === "raste" || art === "zeit") {
      const luecke = t - letzteRaste; letzteRaste = t;
      if (s === undefined) s = Math.min(1, Math.max(0, (luecke - 20) / 180));   // ≥200 ms zwischen Rasten = voll deutlich
      if (t - letzt < (luecke < 15 ? 48 : 32)) return;
    } else if (art === "rasten") {
      if (t - letzt < 70) return;                                    // gerade erst getickt: kein Doppelschlag
    } else if (art === "anschlag") {
      if (t - letzterAnschlag < 160) return;                         // gegen den Anschlag weiterdrehen: nicht rattern
      letzterAnschlag = t;
    }
    if (s === undefined) s = 1;
    letzt = t;
    if (einst.fuehlen) fuehlen(art, s);
    if (einst.ton) ton(art, s);
  }

  window.saosHaptik = {
    fuehl, wach,
    get ton() { return einst.ton; },
    set ton(an) { einst.ton = !!an; speichern(); if (!an && ctx?.state === "running") ctx.suspend().catch(() => {}); },
    get fuehlen() { return einst.fuehlen; },
    set fuehlen(an) { einst.fuehlen = !!an; speichern(); },
    get laut() { return einst.laut; },
    set laut(v) { einst.laut = Math.min(1, Math.max(0, +v || 0)); speichern(); if (master) master.gain.value = einst.laut; },
  };
})();
