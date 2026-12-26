// SAOS YT am Handy – eigene Oberfläche über app.js (ältere Entwürfe unter mockups/ im Git-Verlauf).
// app.js läuft unsichtbar weiter (Wiedergabe, Queue, Listen, Downloads); bedient wird es über window.saosYtApi.
//
// Aufbau: oben Menü-Knopf + Suche · bei Video das Bild (mockups/video.html, A) · Mitte Anzeige (Bibliothek, Liste, Suche,
// Queue, jetzt läuft) · unten „Plattenteller“: Titelzeile mit Zeit und ▣ EQ ↓ ♥, ⏮ ⏭ seitlich,
// großer Ring mit ▶ in der Mitte. Startansicht = Bibliothek mit Reitern favs · queue · downloads · listen.
// Der Daumen bleibt unten (außer zum Tippen von Text):
//   Ring drehen      = Markierung durch das Angezeigte bewegen (Modus „wählen“/„queue“) bzw. spulen (Modus „spulen“)
//   Ring antippen    = Modus wechseln: wählen → spulen → queue · schnell drehen = Schwung, läuft nach
//   ▶ tippen         = Markiertes spielen/öffnen, ohne Markierung play/pause · ▶ lange = Menü zum Markierten
//   ↓ ♥              = aufs Markierte, sonst auf den laufenden Titel · ▣ = laufenden Titel als Video / nur Ton
// Titel direkt: tippen = spielen · → wischen = als nächstes · ← wischen = ♥ · lange drücken = Menü (Queue: ziehen = verschieben)
(() => {
  "use strict";
  if (window.top !== window || location.pathname !== "/robots.txt" || !document.body.classList.contains("saos")) return;
  const P = window.saosPhone || {}, A = window.saosYtApi;
  if (!A) return;
  document.body.classList.add("phone");

  // ---------- Hilfen ----------
  const h = (tag, attrs = {}, ...kinder) => {
    const [name, ...klassen] = tag.split(".");
    const [nm, id] = name.split("#");
    const el = document.createElement(nm);
    if (id) el.id = id;
    if (klassen.length) el.className = klassen.join(" ");
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (k === "class") el.className += " " + v;
      else if (k === "value") el.value = v;
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const k of kinder.flat()) if (k !== null && k !== undefined && k !== false) el.append(k instanceof Node ? k : String(k));
    return el;
  };
  const fmt = s => { s = Math.max(0, Math.floor(s || 0)); const hh = Math.floor(s / 3600), mm = Math.floor(s / 60) % 60, ss = s % 60;
    return hh ? `${hh}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}` : `${mm}:${String(ss).padStart(2, "0")}`; };
  const dauer = v => (v.bis || v.len || 0) - (v.von || 0);
  // „Interpret - Titel“, wenn der Interpret ohnehin als Kanal darunter steht: nur den Titel zeigen
  const titel = v => {
    const t = v?.t || "", k = (v?.k || "").trim();
    if (k) for (const tr of [" - ", " – ", " — "]) if (t.toLowerCase().startsWith(k.toLowerCase() + tr)) return t.slice(k.length + tr.length);
    return t;
  };
  const farbe = id => { let x = 0; for (const c of id || "") x = (x * 31 + c.charCodeAt(0)) >>> 0; return x % 5; };
  const cover = (v, klasse = "cover") => {
    const el = h(`div.${klasse}.c${farbe(v?.id)}`);
    if (v?.id) {
      const img = h("img", { src: `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`, alt: "", loading: "lazy", draggable: "false" });
      img.onerror = () => img.remove();
      el.append(img);
    }
    return el;
  };
  // Icons als SVG (Unicode-Zeichen wie ▶ ⏭ malt Android als bunte Emoji)
  const SK = 'stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"';
  const ICON = {
    play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>',
    pause: '<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor"/>',
    prev: '<path d="M6 6v12" ' + SK + '/><path d="M19 6v12l-9-6z" fill="currentColor"/>',
    next: '<path d="M18 6v12" ' + SK + '/><path d="M5 6v12l9-6z" fill="currentColor"/>',
    suche: '<circle cx="11" cy="11" r="6" ' + SK + '/><path d="M15.5 15.5 20 20" ' + SK + '/>',
    menue: '<path d="M4 7h16M4 12h16M4 17h16" ' + SK + '/>',
    laden: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14" ' + SK + '/>',
    fav: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" ' + SK + '/>',
    favan: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" fill="currentColor"/>',
    eq: '<path d="M6 18V9M12 18V5M18 18v-6" ' + SK + '/>',
    go: '<text x="12" y="16.5" text-anchor="middle" font-size="11" font-weight="800" fill="currentColor" font-family="sans-serif">GO</text>',
    ok: '<path d="M5 12.5l4.5 4.5L19 7.5" ' + SK + '/>',
    los: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/><circle cx="4" cy="12" r="2" fill="currentColor"/>',
    video: '<rect x="3" y="6" width="13" height="12" rx="2.5" ' + SK + '/><path d="M16 10.5 21 7.5v9l-5-3z" fill="currentColor"/>',
    videoan: '<rect x="3" y="6" width="13" height="12" rx="2.5" fill="currentColor"/><path d="M16 10.5 21 7.5v9l-5-3z" fill="currentColor"/>',
    pip: '<rect x="3" y="5" width="18" height="14" rx="2.5" ' + SK + '/><rect x="12" y="12" width="7" height="5" rx="1" fill="currentColor"/>',
    voll: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" ' + SK + '/>',
    klein: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" ' + SK + '/>',
  };
  const icon = (el, n) => { if (el.dataset.icon === n) return; el.dataset.icon = n; el.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`; };
  const meldung = t => P.senden?.({ cmd: "notiz", text: t });
  const Z = () => A.zustand();
  // Haptik + Klick-Ton: phone/haptik.js (Takt, Stärke, Ton); tick = kleine Rückmeldung außerhalb des Rings
  const fuehl = (art, s) => window.saosHaptik?.fuehl(art, s);
  const tick = () => fuehl("tipp");

  // ---------- Gerüst ----------
  const knopf = (ic, label, f, klasse = "") => { const b = h(`button${klasse}`, { "aria-label": label, onclick: () => { f(); zeichnenBald(); } }); icon(b, ic); return b; };
  const kMenue = knopf("menue", "menü", () => hauptMenue(), ".rundk");
  const kopf = h("header.phkopf", {}, kMenue, h("button.suchpille", { onclick: () => zeige("suche") }, h("span.lupe"), "suchen …"));
  icon(kopf.querySelector(".lupe"), "suche");
  const seite = h("main.seite");
  const toast = h("div.toast");
  // Steuerbereich „Plattenteller“:
  // Titelzeile mit EQ ↓ ♥ · Modus · großer Ring, der halb vom unteren Rand ins Bild ragt, ▶ in seiner Mitte · ⏮ ⏭ seitlich
  const tT1 = h("span.tt1", {}, h("span.lauf")), tT2 = h("span.tt2"), tZeit = h("span.mono.tzeit");
  const tTitel = h("button.ttitel", { onclick: () => zeige("jetzt") }, tT1, h("span.tzeile", {}, tT2, tZeit));
  const kVid = knopf("video", "video an/aus", () => A.videoUmschalten(), ".rb");
  const kEQ = knopf("eq", "bass an/aus", () => A.bass(), ".rb");
  const kLaden = knopf("laden", "laden", () => aufZiel(v => A.laden(v)), ".rb");
  const kFav = knopf("fav", "fav", () => aufZiel(v => A.fav(v)), ".rb");
  const kPrev = knopf("prev", "vorheriger", () => A.zurueck(), ".seitenk.l"), kNext = knopf("next", "nächster", () => A.weiter(), ".seitenk.r");
  const ringCv = h("canvas.ringcv"), kLos = h("button.los", { "aria-label": "play / markiertes" });
  icon(kLos, "play");
  const ring = h("div.ring", {}, ringCv, kLos);
  const ringLabel = h("span"), modusZeile = h("div.modus.mono", {}, ringLabel);
  const steuer = h("section.steuer", {}, h("div.titelzeile", {}, tTitel, kVid, kEQ, kLaden, kFav), modusZeile, ring, kPrev, kNext);
  const decke = h("div.decke", { onclick: () => blattZu() });
  const blatt = h("div.blatt");
  // Reiter der Bibliothek (nur auf der Startansicht)
  const REITER = ["favs", "queue", "downloads", "listen"];
  let reiter = "favs";
  const reiterLeiste = h("nav.reiter", {}, REITER.map(r => h("button.rt", { "data-r": r, onclick: () => reiterSetzen(r) }, r)));
  function reiterSetzen(r) {
    reiter = r; stapel = [{ art: "home" }];
    if (modus === "queue" && r !== "queue") modus = "wählen";
    mark = -1; zeichnen(true); seite.scrollTop = 0;
    reiterLeiste.querySelector(`[data-r="${r}"]`)?.scrollIntoView({ inline: "nearest", block: "nearest" });
  }
  // Videomodus (mockups/video.html, Variante A): Bild 16:9 oben, darunter alles wie gewohnt. Quer = Vollbild mit
  // halbem Ring rechts unten (blendet nach 3 s aus), Bild im Bild über die App (MainActivity). Das <video> gehört app.js
  // (LokalSlot, lokale MP4 aus dem Zwischenspeicher, nie das /watch-iframe) und wird hier nur eingehängt.
  const vidHalter = h("div.vidhalter"), vidLaedt = h("div.vidlaedt.mono"), vidZeit = h("span.mono.vidzeit"), vidBalken = h("div.vidbalken", {}, h("i"));
  const kPip = knopf("pip", "bild im bild", () => P.senden?.({ cmd: "pip" }), ".vbt");
  const kVoll = knopf("voll", "vollbild", () => querSetzen(!root.classList.contains("kino")), ".vbt");
  const vidBox = h("div.vid", {}, vidHalter, vidLaedt, h("div.vidleiste", {}, vidZeit, kPip, kVoll), vidBalken);
  const root = h("div#d", {}, kopf, vidBox, reiterLeiste, seite, steuer, toast, decke, blatt);
  document.body.append(root);
  root.addEventListener("keydown", ev => ev.stopPropagation());   // eigene Felder lösen keine app.js-Tasten aus

  // ---------- Ansichten ----------
  let stapel = [{ art: "home" }], gesperrt = 0;
  const oben = () => stapel[stapel.length - 1];
  function zeige(art, daten = {}) {
    if (art === "queue") { reiterSetzen("queue"); return; }
    if (art === "home") stapel = [{ art: "home" }];
    else if (oben().art === art && art !== "liste") stapel[stapel.length - 1] = { art, ...daten };
    else stapel.push({ art, ...daten });
    mark = -1; zeichnen(true); seite.scrollTop = 0;
    if (art === "suche") setTimeout(() => seite.querySelector(".suchfeld input")?.focus(), 60);
  }
  function zurueck() {
    if (stapel.length < 2) return false;
    stapel.pop();
    mark = -1; zeichnen(true); return true;
  }

  // ---------- Elemente + Gesten ----------
  // Jedes bedienbare Element trägt el._z = {v, ctx}: Ziel für Tippen, Wischen und den Steuerring
  function element(v, ctx = {}, karte = false) {
    const bereichAnders = ctx.queue !== undefined && (v.von > 0.5 || (v.len && v.bis < v.len - 0.5));
    const el = karte
      ? h("div.karte.ziel", {}, cover(v, "bild"), h("div.kt", {}, titel(v)), h("div.kk", {}, v.k || ""))
      : h("div.zeile.ziel", {}, cover(v), h("div.txt", {}, h("div.t", {}, titel(v)),
          h("div.k", {}, v.k ? `${v.k} · ` : "", h("span.mono", {}, bereichAnders ? `${fmt(v.von)}–${fmt(v.bis)}` : fmt(dauer(v))))),
          A.istFav(v) ? h("span.fav", {}, "♥") : null,
          A.istLokal(v) ? h("span.dl", {}, "↓") : null,
          ctx.queue !== undefined && v.video ? h("span.vmark", { "aria-label": "video" }) : null);
    el.querySelector(".vmark") && icon(el.querySelector(".vmark"), "video");
    if (ctx.queue !== undefined && ctx.queue === Z().ix) el.classList.add("laeuft");
    gesten(el, v, { ...ctx, karte });
    return el;
  }
  function gesten(el, v, ctx) {
    el._z = { v, ctx };
    el.addEventListener("pointerdown", ev => {
      if (ev.button > 0 || zug) return;
      const g = { el, v, ctx, x0: ev.clientX, y0: ev.clientY, art: "?", id: ev.pointerId };
      g.uhr = setTimeout(() => { if (g.art === "?" && zug === g) lang(g, g.letztes || ev); }, 420);
      zug = g; gesperrt++;
    });
  }
  let zug = null, schlucken = false;
  window.addEventListener("pointermove", ev => {
    const g = zug; if (!g || ev.pointerId !== g.id) return;
    g.letztes = { clientX: ev.clientX, clientY: ev.clientY };
    const dx = ev.clientX - g.x0, dy = ev.clientY - g.y0;
    if (g.art === "?") {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { loslassen(); return; }
      if (Math.abs(dx) > 12) { if (g.ctx.karte || g.ctx.oeffnen) { loslassen(); return; } g.art = "wisch"; clearTimeout(g.uhr); }
    }
    if (g.art === "wisch") { g.el.style.transform = `translateX(${dx}px)`; g.el.dataset.wisch = dx > 80 ? "rechts" : dx < -80 ? "links" : ""; }
    if (g.art === "zieh") ziehen(g, ev);
  }, { passive: true });
  window.addEventListener("pointerup", ev => ende(ev, false));
  window.addEventListener("pointercancel", ev => ende(ev, true));
  function loslassen() { const g = zug; if (!g) return; clearTimeout(g.uhr); zug = null; gesperrt--; }
  function ende(ev, cancel) {
    const g = zug; if (!g || ev.pointerId !== g.id) return;
    clearTimeout(g.uhr); zug = null; gesperrt--;
    if (g.art === "?") { if (!cancel) ausloesen(g); return; }
    if (g.art === "wisch") {
      schlucken = true; setTimeout(() => { schlucken = false; }, 300);
      g.el.style.transform = ""; const w = g.el.dataset.wisch; g.el.dataset.wisch = "";
      if (w === "rechts") { if (g.ctx.queue !== undefined) { const z = Z(); if (g.ctx.queue !== z.ix) A.verschiebe(g.ctx.queue, g.ctx.queue < z.ix ? z.ix : z.ix + 1); } else A.alsNaechstes(g.v); }
      else if (w === "links") { if (g.ctx.queue !== undefined) A.entfernen(g.ctx.queue); else A.fav(g.v); }
      zeichnenBald(); return;
    }
    if (g.art === "zieh") ablegen(g, cancel);
  }
  root.addEventListener("click", ev => { if (schlucken) { ev.stopPropagation(); ev.preventDefault(); schlucken = false; } }, true);

  // Hauptaktion eines Elements (Tippen oder ▶ bei Markierung)
  function ausloesen(z) {
    if (z.ctx.queue !== undefined) A.spielenAb(z.ctx.queue);
    else if (z.ctx.oeffnen) z.ctx.oeffnen();
    else A.spielen(z.v);
    zeichnenBald();
  }
  function menueZu(z) { if (z.ctx.menue) z.ctx.menue(); else zeilenMenue(z.v, z.ctx); }
  // Lange drücken: Menü; in der Queue ziehen = verschieben
  let geist = null, dropZiel = null;
  function lang(g, ev) {
    schlucken = true; setTimeout(() => { schlucken = false; }, 500);
    if (g.ctx.queue === undefined) { loslassen(); tick(); menueZu(g); return; }
    g.art = "zieh"; tick();
    const r = g.el.getBoundingClientRect();
    geist = g.el.cloneNode(true); geist.classList.add("geist");
    Object.assign(geist.style, { width: `${r.width}px`, left: `${r.left}px`, top: `${r.top}px` });
    g.dy0 = g.y0 - r.top; root.append(geist); g.el.classList.add("weg");
    ziehen(g, ev);
  }
  function ziehen(g, ev) {
    if (!geist) return;
    geist.style.top = `${ev.clientY - g.dy0}px`;
    seite.querySelectorAll(".dropziel").forEach(x => x.classList.remove("dropziel"));
    const zeile = document.elementsFromPoint(ev.clientX, ev.clientY).find(x => x.dataset?.q !== undefined && !x.classList.contains("geist"));
    dropZiel = zeile ? +zeile.dataset.q : null;
    zeile?.classList.add("dropziel");
    if (Math.abs(ev.clientY - g.y0) > 24) g.bewegt = true;
  }
  function ablegen(g, cancel) {
    geist?.remove(); geist = null; g.el.classList.remove("weg");
    seite.querySelectorAll(".dropziel").forEach(x => x.classList.remove("dropziel"));
    const z = dropZiel; dropZiel = null;
    if (cancel) return;
    if (!g.bewegt) { menueZu(g); return; }
    if (z !== null) A.verschiebe(g.ctx.queue, z);
    zeichnenBald();
  }

  // ---------- Steuerring: voller Ring, dreht wie ein Rad mit Schwung ----------
  // Modi: wählen (Markierung durch das Angezeigte), spulen (Position im Titel), queue (Reiter queue, Markierung darin)
  // Langsam drehen = Raste für Raste · anwerfen und loslassen = läuft nach und bremst ab · antippen während er läuft = anhalten
  const MODI = ["wählen", "spulen", "queue"], RASTEN = 32, SCHRITT = 2 * Math.PI / RASTEN;
  const REIBUNG = 0.9965, MIN_SCHWUNG = 0.0006, START_SCHWUNG = 0.003, MAX_SCHWUNG = 0.06;   // rad/ms, Reibung pro ms
  let modus = "wählen", mark = -1, ringZug = null;
  let drehung = 0, schwung = 0, rest = 0, fliegt = false;
  const ziele = () => [...seite.querySelectorAll(".ziel")];
  function markSetzen(i, scrollen = true) {
    const zs = ziele();
    if (!zs.length) { mark = -1; return; }
    mark = Math.max(0, Math.min(zs.length - 1, i));
    zs.forEach((x, j) => x.classList.toggle("markiert", j === mark));
    if (scrollen) {
      const el = zs[mark], behavior = fliegt ? "auto" : "smooth";
      if (el.classList.contains("karte")) el.parentElement.scrollTo({ left: el.offsetLeft - 16, behavior });
      el.scrollIntoView({ block: "nearest", behavior });
    }
    ringAnzeigen();
  }
  const markZiel = () => mark >= 0 ? ziele()[mark]?._z || null : null;
  const markWeg = () => { mark = -1; ziele().forEach(x => x.classList.remove("markiert")); };
  // ↓ ♥ aufs Markierte (nur Titel), sonst auf den laufenden
  function aufZiel(f) {
    const m = markZiel();
    const v = m && !m.ctx.oeffnen ? m.v : Z().queue[Z().ix];
    if (v) f(v); else meldung("nichts markiert, nichts läuft");
  }
  // Eine Raste weiter (+1) oder zurück (-1). Am Ende der Liste: langsam = nächster Reiter, mit Schwung = Anschlag
  function schritt(s) {
    const n = ziele().length;
    const i = mark < 0 ? (s > 0 ? 0 : n - 1) : mark + s;
    if (n && i >= 0 && i < n) { markSetzen(i); return true; }
    if (fliegt || oben().art !== "home") return false;
    const ri = REITER.indexOf(reiter) + s;
    if (ri < 0 || ri >= REITER.length) return false;
    reiterSetzen(REITER[ri]);
    const m = ziele().length; if (m) markSetzen(s > 0 ? 0 : m - 1);
    return 2;                                                        // 2 = Reiter gewechselt (eigene Haptik)
  }
  function drehen(d) {
    drehung += d; rest += d;
    while (Math.abs(rest) >= SCHRITT) {
      const s = Math.sign(rest); rest -= s * SCHRITT;
      const w = schritt(s);
      if (w) fuehl(w === 2 ? "reiter" : "raste");
      else { rest = 0; schwung = 0; fuehl("anschlag"); break; }
    }
  }
  function einrasten() { drehung = Math.round(drehung / SCHRITT) * SCHRITT; rest = 0; }
  function modusWechsel() {
    modus = MODI[(MODI.indexOf(modus) + 1) % MODI.length];
    fuehl("modus");
    if (modus === "queue") { reiterSetzen("queue"); setTimeout(() => markSetzen(Z().ix), 80); }
    if (modus === "spulen") markWeg();
    ringAnzeigen();
  }
  function ringAnzeigen() {
    const z = Z(), m = markZiel();
    ring.dataset.modus = modus; modusZeile.dataset.modus = modus;
    ringLabel.textContent = bearb ? `bereich · ${bearb.teil === "von" ? "start" : "ende"} drehen · ▶ = ${bearb.teil === "von" ? "weiter" : "speichern"}`
      : spulOffen ? `spulen · ziel ${fmt(spulOffen.wert)} · GO = hin`
      : modus === "spulen" ? "spulen · drehen = ziel wählen"
      : m ? `${modus} · ${(m.v?.t || m.ctx.titel || "")}` : `${modus} · drehen`;
    icon(kLos, bearb ? "ok" : spulOffen ? "go" : m && modus !== "spulen" ? "los" : z.spielt ? "pause" : "play");
    modusZeile.dataset.modus = bearb ? "spulen" : modus;
  }
  // Winkel um die Ringmitte in Bildschirmkoordinaten: wächst im Uhrzeigersinn
  const geom = () => { const r = ring.getBoundingClientRect(); return { cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; };
  const winkel = (ev, g) => Math.atan2(ev.clientY - g.cy, ev.clientX - g.cx);
  ring.addEventListener("pointerdown", ev => {
    if (kLos.contains(ev.target)) return;
    const gefangen = fliegt; schwung = 0; fliegt = false;
    const g = geom(), a = winkel(ev, g), jetzt = performance.now();
    try { ring.setPointerCapture(ev.pointerId); } catch {}
    ringZug = { a, x: ev.clientX, y: ev.clientY, t: jetzt, tl: jetzt, v: 0, bewegt: false, gefangen, g };
    if (modus === "spulen" || bearb) zeitStart();
  });
  ring.addEventListener("pointermove", ev => {
    const r = ringZug; if (!r) return;
    if (Math.hypot(ev.clientX - r.x, ev.clientY - r.y) > 8) r.bewegt = true;
    const a = winkel(ev, r.g);
    let d = a - r.a;
    if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI;
    const jetzt = performance.now(), dt = Math.max(1, jetzt - r.tl), k = Math.min(1, dt / 40);
    r.v = r.v * (1 - k) + (d / dt) * k;                     // geglättete Drehgeschwindigkeit
    r.a = a; r.tl = jetzt;
    if (zeitZug) { if (r.bewegt) zeitDrehen(d, r.v); return; }
    if (r.bewegt) drehen(d);
  });
  ring.addEventListener("pointerup", () => {
    const r = ringZug; ringZug = null; if (!r) return;
    const jetzt = performance.now();
    if (zeitZug) {
      if (r.bewegt) { zeitFertig(); return; }
      zeitZug = null; if (bearb) return;
      if (spulOffen) { spulWeg(); return; }                       // antippen = Sprungziel verwerfen
      vorschauZu();
    }
    if (!r.bewegt) { if (!r.gefangen && jetzt - r.t < 350) modusWechsel(); else einrasten(); return; }
    if (jetzt - r.tl < 80 && Math.abs(r.v) > START_SCHWUNG) { schwung = Math.sign(r.v) * Math.min(MAX_SCHWUNG, Math.abs(r.v)); fliegt = true; }
    else einrasten();
  });
  ring.addEventListener("pointercancel", () => { ringZug = null; einrasten(); if (zeitZug) { zeitZug = null; if (!bearb) vorschauZu(); } });

  // ---------- Zeit-Rad: spulen und bereich ----------
  // Ring drehen verschiebt eine Zielzeit; die Anzeige zeigt groß, wohin es springen würde. Loslassen = springen.
  // Langsam = fein (Sekunden), schnell = grob. bereich: erst Start drehen, ▶ = weiter, dann Ende drehen, ▶ = speichern.
  let zeitZug = null, zeitRest = 0, bearb = null, vorschauUhr = 0;
  let spulOffen = null;   // {eid, wert}: gedrehtes Sprungziel, wartet auf GO (▶)
  const vT = h("div.vtitel"), vArt = h("div.vart.mono"), vZeit = h("div.vzeit.mono"), vDelta = h("div.vdelta.mono");
  const vSpanne = h("i"), vJetzt = h("b"), vZiel = h("u"), vBalken = h("div.vbalken", {}, vSpanne, vJetzt, vZiel);
  const vSkala = h("div.vskala.mono"), vHinweis = h("div.vhinweis.mono");
  const vorschau = h("div.vorschau", {}, vArt, vT, vZeit, vDelta, vBalken, vSkala, vHinweis);
  root.append(vorschau);
  function vorschauAuf() {
    clearTimeout(vorschauUhr);
    vorschau.style.top = `${seite.offsetTop}px`; vorschau.style.height = `${seite.offsetHeight}px`;
    vorschau.classList.add("zeigt");
  }
  function vorschauZu(warten = 0) { clearTimeout(vorschauUhr); vorschauUhr = setTimeout(() => vorschau.classList.remove("zeigt"), warten); }
  function zeitStart() {
    const z = Z(), e = z.queue[z.ix];
    if (!e) { meldung("nichts läuft"); return; }
    if (spulOffen && spulOffen.eid !== e.eid) spulOffen = null;
    const wert = bearb ? bearb[bearb.teil] : spulOffen ? spulOffen.wert : Math.min(e.bis, Math.max(e.von, z.t));
    zeitZug = { e, wert }; zeitRest = 0;
    vorschauAuf();
  }
  function zeitGrenzen() {
    const e = zeitZug.e;
    if (!bearb) return [e.von, Math.max(e.von, e.bis - 0.5)];
    return bearb.teil === "von" ? [0, bearb.bis - 1] : [bearb.von + 1, bearb.len];
  }
  function zeitDrehen(d, v) {
    const [lo, hi] = zeitGrenzen(), spanne = Math.max(1, hi - lo);
    const basis = Math.min(20, Math.max(0.5, spanne / 90));                 // Sekunden pro Raste beim langsamen Drehen
    const schnell = 1 + Math.min(12, (Math.abs(v) / 0.005) ** 2);
    const alt = zeitZug.wert;
    zeitZug.wert = Math.min(hi, Math.max(lo, alt + (d / SCHRITT) * basis * schnell));
    if (bearb) bearb[bearb.teil] = zeitZug.wert;
    drehung += d; zeitRest += d;
    if (Math.abs(zeitRest) >= SCHRITT) { zeitRest = 0; if (zeitZug.wert !== alt) fuehl("zeit"); else fuehl("anschlag"); }
  }
  function zeitFertig() {
    const w = Math.round(zeitZug.wert), e = zeitZug.e; zeitZug = null; einrasten();
    if (bearb) { A.spulen(bearb.teil === "von" ? w : Math.max(bearb.von, w - 4)); ringAnzeigen(); return; }   // anhören, wo man ist
    spulOffen = { eid: e.eid, wert: w }; ringAnzeigen();          // springen erst mit GO
  }
  function spulGo() { const w = spulOffen.wert; spulOffen = null; A.spulen(w); fuehl("ok"); vorschauZu(500); ringAnzeigen(); }
  function spulWeg() { spulOffen = null; vorschauZu(); ringAnzeigen(); }
  // bereich immer am laufenden Titel (damit man hört, wo man ist). Während des Einstellens spielt der ganze Titel.
  function bereichStart() {
    const z = Z(), e = z.queue[z.ix];
    if (!e) { meldung("nichts läuft"); return; }
    const len = e.len || (e.bis > 0 ? e.bis : 0);
    if (!len) { meldung("länge unbekannt"); return; }
    blattZu(); markWeg();
    bearb = { eid: e.eid, teil: "von", von: e.von || 0, bis: e.bis || len, len, alt: [e.von || 0, e.bis || len] };
    A.bereich(e.eid, 0, len);
    A.spulen(bearb.von);
    zeitZug = null; vorschauAuf(); ringAnzeigen();
  }
  function bereichFuer(v, q) {
    if (q !== undefined) { if (q !== Z().ix) A.spielenAb(q); }
    else { const e = Z().queue[Z().ix]; if (!e || !gleicherTitel(e, v)) A.spielen(v); }
    setTimeout(bereichStart, 250);
  }
  const gleicherTitel = (e, v) => e.id === v.id && (e.von || 0) === (v.von || 0);
  function bereichWeiter() {
    if (bearb.teil === "von") { bearb.teil = "bis"; A.spulen(Math.max(bearb.von, bearb.bis - 4)); fuehl("modus"); ringAnzeigen(); return; }
    const b = bearb; bearb = null;
    A.bereich(b.eid, Math.round(b.von), Math.round(b.bis)); A.spulen(Math.round(b.von)); fuehl("ok");
    meldung(`bereich ${fmt(b.von)} → ${fmt(b.bis)} gespeichert`);
    vorschauZu(600); ringAnzeigen(); zeichnenBald();
  }
  function bereichAbbrechen(ganz = false) {
    const b = bearb; if (!b) return; bearb = null;
    if (ganz) A.bereich(b.eid, 0, b.len); else A.bereich(b.eid, b.alt[0], b.alt[1]);
    if (ganz) meldung("bereich entfernt · ganzer titel");
    vorschauZu(); ringAnzeigen(); zeichnenBald();
  }
  function bereichMenue() {
    blattZeigen("bereich",
      punkt(bearb.teil === "von" ? "✓  start ok, weiter zum ende" : "✓  speichern", () => bereichWeiter()),
      punkt("[ ]  ganz (kein bereich)", () => bereichAbbrechen(true)),
      punkt("✕  abbrechen", () => bereichAbbrechen()));
  }
  function vorschauMalen(z) {
    const e = z.queue[z.ix];
    if (!e || !vorschau.classList.contains("zeigt")) return;
    let lo, hi, ziel, art, hinweis, spV, spB;
    if (bearb) {
      lo = 0; hi = bearb.len; ziel = bearb[bearb.teil]; spV = bearb.von; spB = bearb.bis;
      art = bearb.teil === "von" ? "bereich · start" : "bereich · ende";
      hinweis = `${fmt(bearb.von)} → ${fmt(bearb.bis)}  (${fmt(bearb.bis - bearb.von)})\nring = ${bearb.teil === "von" ? "start" : "ende"} · ▶ = ${bearb.teil === "von" ? "weiter" : "speichern"} · ▶ lang = mehr`;
    } else {
      lo = e.von; hi = e.bis; ziel = zeitZug ? zeitZug.wert : spulOffen ? spulOffen.wert : z.t; spV = e.von; spB = ziel;
      art = "spulen"; hinweis = "ring = ziel · GO = hinspringen\nring antippen / zurück = verwerfen";
    }
    const pz = x => `${Math.min(100, Math.max(0, (x - lo) / Math.max(1, hi - lo) * 100))}%`;
    vArt.textContent = art; vT.textContent = e.t;
    vZeit.textContent = fmt(ziel);
    const dlt = Math.round(ziel - z.t);
    vDelta.textContent = `${dlt >= 0 ? "+" : "−"}${fmt(Math.abs(dlt))}`;
    vSpanne.style.left = pz(spV); vSpanne.style.right = `calc(100% - ${pz(spB)})`;
    vJetzt.style.left = pz(z.t); vZiel.style.left = pz(ziel);
    vSkala.replaceChildren(h("span", {}, fmt(lo)), h("span", {}, fmt(hi)));
    vHinweis.textContent = hinweis;
  }
  // Schwung pro Frame
  let letzterFrame = 0;
  function physik(jetzt) {
    const dt = Math.min(50, jetzt - (letzterFrame || jetzt)); letzterFrame = jetzt;
    if (!fliegt) return;
    if (document.hidden || modus === "spulen") { schwung = 0; }
    if (Math.abs(schwung) < MIN_SCHWUNG) { schwung = 0; fliegt = false; einrasten(); fuehl("rasten"); return; }
    drehen(schwung * dt);
    schwung *= Math.pow(REIBUNG, dt);
  }
  // ▶: tippen = Markiertes auslösen bzw. play/pause, lange = Menü
  let losUhr = null, losLang = false;
  kLos.addEventListener("pointerdown", () => { losLang = false; losUhr = setTimeout(() => { losLang = true; fuehl("lang"); if (bearb) { bereichMenue(); return; } if (spulOffen) { spulWeg(); return; } const m = markZiel(); m ? menueZu(m) : hauptMenue(); }, 450); });
  kLos.addEventListener("pointerup", () => {
    clearTimeout(losUhr); if (losLang) return;
    if (bearb) { bereichWeiter(); return; }
    if (spulOffen) { spulGo(); return; }
    const m = markZiel();
    if (m && modus !== "spulen") { ausloesen(m); markWeg(); }
    else A.playPause();
    zeichnenBald();
  });
  kLos.addEventListener("pointercancel", () => clearTimeout(losUhr));
  // ---------- Blatt (Menü von unten, große Ziele) ----------
  function blattZeigen(titel, ...punkte) {
    blatt.replaceChildren(h("div.griff"), titel ? h("div.btitel", {}, titel) : null, ...punkte.flat().filter(Boolean));
    root.classList.add("blatt-auf");
  }
  function blattZu() { root.classList.remove("blatt-auf"); }
  const punkt = (text, f, o = {}) => h(`button.punkt${o.gefahr ? ".gefahr" : ""}`, {
    onclick: ev => {
      const b = ev.currentTarget;
      if (o.zweimal && !b.dataset.sicher) { b.dataset.sicher = "1"; b.textContent = "nochmal tippen: " + text; return; }
      if (!o.bleibt) blattZu();
      f(); zeichnenBald();
    } }, text);
  const PL = "▶\uFE0E";
  function zeilenMenue(v, ctx) {
    const z = Z(), fav = A.istFav(v), q = ctx.queue;
    blattZeigen(v.t,
      q === undefined ? punkt(`${PL}  jetzt spielen`, () => A.spielen(v)) : punkt(`${PL}  ab hier spielen`, () => A.spielenAb(q)),
      q === undefined ? punkt("↥  als nächstes", () => A.alsNaechstes(v)) : null,
      q === undefined ? punkt("↧  hinten anhängen", () => A.anhaengen(v)) : null,
      punkt(fav ? "♡  aus favs" : "♥  in favs (+ laden)", () => A.fav(v)),
      A.istLokal(v) ? null : punkt("↓  laden", () => A.laden(v)),
      q === undefined ? punkt("▣  als video spielen", () => A.spielen({ ...v, video: true }))
        : punkt(z.queue[q]?.video ? "♪  nur ton" : "▣  als video", () => A.videoUmschalten(q)),
      punkt("[ ]  bereich (von – bis) …", () => bereichFuer(v, q)),
      punkt("→  zur yt-liste …", () => zurYtListe(v), { bleibt: true }),
      ctx.liste?.art === "t" && ctx.liste.id !== "musik" ? punkt("✕  aus der liste", () => A.ausTListe(ctx.liste.id, ctx.j), { gefahr: true }) : null,
      ctx.liste?.art === "y" ? punkt("✕  aus der yt-liste", () => A.ausListe(ctx.liste.id, v), { gefahr: true, zweimal: true }) : null,
      ctx.liste?.art === "s" ? punkt("✕  timestamp löschen", () => A.stampLoeschen(v.strack, v.sid), { gefahr: true, zweimal: true }) : null,
      q !== undefined && q !== z.ix ? punkt("✕  aus der queue", () => A.entfernen(q), { gefahr: true }) : null);
  }
  function zurYtListe(v) {
    const z = Z(), feld = h("input", { placeholder: "neue liste …", enterkeyhint: "done" });
    feld.addEventListener("keydown", ev => { if (ev.key === "Enter" && feld.value.trim()) { A.neueListe(feld.value.trim(), v); blattZu(); zeichnenBald(); } });
    blattZeigen(`„${v.t}“ zur yt-liste`,
      (z.listen || []).filter(l => l.id !== "LL").map(l => punkt(`${l.t}  ·  ${l.c || 0}`, () => A.zurListe(l.id, v))),
      (z.listen || []).length ? null : h("div.bnotiz", {}, "noch keine yt-listen · erst ↻ sync"),
      h("div.feldzeile", {}, feld));
  }
  function hauptMenue() {
    const z = Z();
    blattZeigen("saos yt",
      punkt("⌂  bibliothek", () => zeige("home")),
      punkt("≡  queue", () => zeige("queue")),
      punkt("↻  sync mit youtube", () => window.saosYtQuelle?.sync()),
      h("div.bnotiz.mono", {}, (() => { const st = window.saosYtQuelle?.stand?.(); return st ? "letzter sync " + datum(st) : "noch nicht mit youtube abgeglichen"; })()),
      punkt(z.stampAuf ? "■  timestamp schließen" : "●  timestamp öffnen", () => A.stamp()),
      punkt(`⟲  loop: ${z.loop} → ${{ aus: "eintrag", eintrag: "queue", queue: "aus" }[z.loop]}`, () => A.loop()),
      punkt("≡  queue als tile-liste", () => A.queueAlsListe()),
      punkt("↓  queue laden + in favs", () => A.queueLaden()),
      window.saosHaptik ? punkt(`♪  ring-ton: ${window.saosHaptik.ton ? "an → aus" : "aus → an"}`, () => { window.saosHaptik.ton = !window.saosHaptik.ton; }) : null,
      window.saosHaptik ? punkt(`≋  ring-haptik: ${window.saosHaptik.fuehlen ? "an → aus" : "aus → an"}`, () => { window.saosHaptik.fuehlen = !window.saosHaptik.fuehlen; }) : null,
      punkt("↺  neu laden", () => location.reload()),
      punkt("⚠  fehlerlog", () => P.senden?.({ cmd: "fehlerlog" })),
      h("div.bnotiz.mono", {}, "downloads: Android/data/dev.saos.yt/files/Music/YT"));
  }
  // ---------- Inhalte ----------
  const datum = t => new Date(t).toLocaleString("de-AT", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });
  function listenAlle(z) {
    const aus = [];
    const musik = z.tlisten.find(l => l.id === "musik");
    if (musik) aus.push({ art: "t", id: "musik", t: "downloads", n: musik.items.length, items: musik.items });
    const st = A.stampItems();
    if (st.length) aus.push({ art: "s", id: "stamps", t: "timestamps", n: st.length, items: st });
    for (const l of z.tlisten) if (l.id !== "fav" && l.id !== "musik") aus.push({ art: "t", id: l.id, t: l.t, n: l.items.length, items: l.items });
    for (const l of z.listen || []) aus.push({ art: "y", id: l.id, t: l.t, n: +l.c || 0, items: z.offen.get(l.id)?.items || [] });
    return aus;
  }
  function listenZeile(l, titel, unter, f) {
    const el = h("div.zeile.listenzeile.ziel", {}, cover(l?.items?.[0] || l), h("div.txt", {}, h("div.t", {}, titel), h("div.k.mono", {}, unter)), h("span.pfeil", {}, "›"));
    gesten(el, null, { oeffnen: f, menue: l?.items ? () => listenMenue(l) : null, titel });
    return el;
  }
  function home(z) {
    if (reiter === "queue") return queue(z);
    if (reiter === "listen") {
      const ls = listenAlle(z).filter(l => l.id !== "musik");
      return ls.length ? ls.map(l => listenZeile(l, l.t, `${l.n} titel`, () => oeffnen(l)))
        : [h("div.leer", {}, "noch keine listen · sync im menü holt deine yt-listen")];
    }
    const id = reiter === "favs" ? "fav" : "musik";
    const items = z.tlisten.find(l => l.id === id)?.items || [];
    const l = { art: "t", id, t: reiter };
    if (!items.length) return [h("div.leer", {}, reiter === "favs" ? "noch keine favs · ← wischen auf einem titel macht ihn zum fav" : "noch nichts geladen · ↓ lädt den laufenden titel")];
    return [kopfZeile(`${items.length} titel · ${fmt(items.reduce((s, v) => s + dauer(v), 0))}`, () => A.alleEinreihen(items, true), () => listenMenue({ ...l, items })),
      ...items.map((v, j) => element(v, { liste: l, j }))];
  }
  // Kleine Zeile über einer Liste: Anzahl/Dauer + „alle spielen“
  function kopfZeile(text, alle, menue) {
    const b = h("button.alle.ziel", {}, h("span.ic"), "alle");
    icon(b.firstChild, "play");
    gesten(b, null, { oeffnen: alle, menue, titel: "alle spielen" });
    return h("div.listkopf", {}, h("span.mono.leise.klein", {}, text), b);
  }
  function oeffnen(l) {
    if (l.art === "y" && !Z().offen.get(l.id)?.items?.length) A.listeLaden(l.id);
    zeige("liste", { l });
  }
  function listenMenue(l) {
    const items = l.art ? listeItems(l) : l.items;
    blattZeigen(l.t || "liste",
      punkt(`${PL}  alle jetzt spielen`, () => A.alleEinreihen(items, true)),
      punkt("↧  alle hinten anhängen", () => A.alleEinreihen(items, false)),
      l.art === "t" && l.id !== "musik" && l.id !== "fav" ? punkt("✕  tile-liste löschen", () => A.tListeLoeschen(l.id), { gefahr: true, zweimal: true }) : null);
  }
  function listeItems(l) {
    const z = Z();
    if (l.art === "s") return A.stampItems();
    if (l.art === "y") return z.offen.get(l.id)?.items || [];
    return z.tlisten.find(x => x.id === l.id)?.items || [];
  }
  function liste(z, l) {
    const items = listeItems(l), status = l.art === "y" ? z.offen.get(l.id)?.status : "";
    return [h("div.gross", {}, h("h1", {}, l.t)),
      kopfZeile(`${items.length} titel · ${fmt(items.reduce((s, v) => s + dauer(v), 0))}`, () => A.alleEinreihen(items, true), () => listenMenue({ ...l, items })),
      status ? h("div.leer", {}, status) : null,
      ...items.map((v, j) => element(v, { liste: l, j }))];
  }
  let suchText = "";
  function suche(z) {
    const feld = h("input", { type: "search", placeholder: "suchen …", value: suchText, enterkeyhint: "search", autocomplete: "off" });
    feld.addEventListener("input", () => { suchText = feld.value; });
    feld.addEventListener("keydown", ev => { if (ev.key === "Enter" && feld.value.trim()) { A.suchen(feld.value.trim()); feld.blur(); zeichnenBald(); } });
    return [h("div.suchfeld", {}, feld), h("div.leer.mono", {}, z.sucheStatus || "titel, künstler oder youtube-link"),
      ...z.erg.map(v => element(v))];
  }
  function queue(z) {
    const rest = z.queue.slice(z.ix).reduce((s, e) => s + dauer(e), 0);
    if (!z.queue.length) return [h("div.leer", {}, "queue ist leer · → wischen auf einem titel = als nächstes")];
    return [h("div.listkopf", {}, h("span.mono.leise.klein", {}, `${z.queue.length} titel · noch ${fmt(rest)} · loop ${z.loop}`)),
      ...z.queue.map((e, i) => { const el = element(e, { queue: i }); el.dataset.q = i; if (i < z.ix) el.classList.add("vorbei"); return el; })];
  }
  function jetztView(z) {
    const e = z.queue[z.ix];
    if (!e) return [h("div.leer", {}, "nichts läuft")];
    const chip = (text, an, f) => { const b = h("button.chip.ziel", {}, text); if (an) b.classList.add("an"); gesten(b, null, { oeffnen: f, titel: text }); return b; };
    return [h("div.jetztbox", {}, cover(e, "grosscover"), h("div.pt", {}, e.t), h("div.pk", {}, `${e.k || ""}${z.lokal ? " · lokal" : ""}`)),
      h("div.chips", {},
        chip(`loop ${z.loop}`, z.loop !== "aus", () => A.loop()),
        chip(e.von > 0.5 || (e.len && e.bis < e.len - 0.5) ? `[ ] ${fmt(e.von)}–${fmt(e.bis)}` : "[ ] bereich", e.von > 0.5 || (e.len && e.bis < e.len - 0.5), () => bereichStart()),
        chip(z.stampAuf ? "■ timestamp" : "● timestamp", !!z.stampAuf, () => A.stamp()),
        chip("→ yt-liste", false, () => zurYtListe(e)))];
  }

  // ---------- Zeichnen ----------
  let sig = "";
  function signatur(z) {
    return JSON.stringify([reiter, stapel.map(s => s.art + (s.l?.id || "")), z.ix, z.queue.map(e => e.eid + e.von + e.bis + (e.video ? "v" : "")), z.spielt, z.loop, z.bass, z.lokal,
      z.tlisten.map(l => l.id + l.t + l.items.length), z.listen?.map(l => l.id + l.t + l.c), [...z.offen].map(([k, v]) => k + v.status + v.items.length),
      z.erg.length, z.suche, z.sucheStatus, z.stamps.length, !!z.stampAuf, window.saosYtQuelle?.stand?.()]);
  }
  function zeichnen(zwingen) {
    if (gesperrt > 0) return;
    const z = Z(), s = signatur(z);
    if (s === sig && !zwingen) return;
    sig = s;
    const o = oben();
    const scroll = seite.scrollTop, imFeld = !!document.activeElement?.closest?.(".suchfeld");
    seite.replaceChildren(...({ home, liste: zz => liste(zz, o.l), suche, queue, jetzt: jetztView }[o.art](z)).filter(Boolean));
    const queueAnsicht = o.art === "home" && reiter === "queue";
    seite.dataset.art = queueAnsicht ? "queue" : o.art;
    root.classList.toggle("mit-reitern", o.art === "home");
    reiterLeiste.querySelectorAll(".rt").forEach(b => b.classList.toggle("an", b.dataset.r === reiter));
    seite.scrollTop = scroll;
    if (imFeld) seite.querySelector(".suchfeld input")?.focus();
    if (mark >= 0) markSetzen(mark, false);
    const e = z.queue[z.ix];
    titelSetzen(e ? titel(e) : "nichts läuft"); tT2.textContent = e ? (e.k || "") : "suchen und tippen";
    kEQ.classList.toggle("an", !!z.bass);
    icon(kVid, e?.video ? "videoan" : "video"); kVid.classList.toggle("an", !!e?.video);
    const fav = e && A.istFav(e); icon(kFav, fav ? "favan" : "fav"); kFav.classList.toggle("an", !!fav);
    kLaden.classList.toggle("an", !!e && A.istLokal(e));
    root.classList.toggle("stamp-auf", !!z.stampAuf);
    ringAnzeigen();
  }
  // Titel zu lang: läuft einmal hin und zurück (beim Titelwechsel, dann alle 30 s), 20 Bilder/s per JS.
  // Eine Dauer-CSS-Animation kostete ~75 % CPU: das WebView setzt dafür 60× pro Sekunde den ganzen Schirm zusammen.
  let lauf = null, laufUhr = 0, laufNaechst = 0, titelPruefen = false;
  function titelSetzen(t) {
    const l = tT1.firstChild;
    if (l.textContent === t && !titelPruefen) return;
    titelPruefen = false; l.textContent = t; laufStopp();
    requestAnimationFrame(() => {
      const weg = l.scrollWidth - tT1.clientWidth;
      if (weg > 2) { lauf = { weg: weg + 8 }; laufStart(); }
    });
  }
  function laufStopp() { clearInterval(laufUhr); clearTimeout(laufNaechst); laufUhr = 0; tT1.firstChild.style.transform = ""; }
  function laufStart() {
    if (!lauf) return;
    clearInterval(laufUhr); clearTimeout(laufNaechst);
    const PAUSE = 1200, V = 0.035, hin = lauf.weg / V, t0 = performance.now(), ende = 2 * PAUSE + 2 * hin + PAUSE;
    laufUhr = setInterval(() => {
      if (document.hidden) return;
      const t = performance.now() - t0;
      let x = t < PAUSE ? 0 : t < PAUSE + hin ? (t - PAUSE) * V : t < 2 * PAUSE + hin ? lauf.weg : t < ende - PAUSE ? lauf.weg - (t - 2 * PAUSE - hin) * V : 0;
      tT1.firstChild.style.transform = x ? `translateX(${-Math.round(x)}px)` : "";
      if (t >= ende) { clearInterval(laufUhr); laufUhr = 0; laufNaechst = setTimeout(laufStart, 30000); }
    }, 50);
  }
  addEventListener("resize", () => { titelPruefen = true; zeichnenBald(); });
  let bald = 0;
  const zeichnenBald = () => { clearTimeout(bald); bald = setTimeout(() => zeichnen(true), 80); };
  setInterval(() => zeichnen(false), 300);
  // Videozustand auch bei aus-geschaltetem Bildschirm melden (frame läuft dann nicht): Bild im Bild, Drehen
  setInterval(() => { if (!document.hidden) return; const z = Z(), e = z.queue[z.ix]; videoFrame(z, e, 0, 1); }, 1000);

  // Pro Frame: Zeit, Fortschritt, Ring
  const VERLAUF = ["#ff3b5c", "#ff4fa3", "#a05aff", "#4f7bff"];
  let frei = null;
  // Bildschleife läuft nur, solange sich etwas bewegt (Finger am Ring, Schwung, Spulen/Bereich-Vorschau). Sonst
  // weckt sie ein 4-Hz-Takt für Zeit und Fortschritt, und der Ring wird nur neu gemalt, wenn sich sein Bild ändert.
  // (Vorher: jedes Frame 1050×1050 Canvas → ~190 % CPU im Leerlauf.)
  let laeuft = false, ringSchl = "";
  const wecken = () => { if (!laeuft) { laeuft = true; requestAnimationFrame(frame); } };
  function frame(jetzt) {
    laeuft = false;
    physik(jetzt || performance.now());
    if (!document.hidden) malen();
    if (fliegt || ringZug || zeitZug || vorschau.classList.contains("zeigt")) wecken();
    else letzterFrame = 0;
  }
  setInterval(wecken, 250);
  // ▶ glüht mit dem Pegel: Schatten fest auf ::after, hier nur dessen Deckkraft (Compositor), 12 Hz statt jedes Frame
  setInterval(() => {
    if (document.hidden) return;
    const an = A.analyser?.(), z = Z();
    let p = 0;
    if (an && z.spielt) { frei ||= new Uint8Array(an.frequencyBinCount); an.getByteFrequencyData(frei); p = (frei[1] + frei[2] + frei[3]) / 765; }
    const o = p ? (0.3 + p * 0.7).toFixed(2) : "0";
    if (kLos.style.getPropertyValue("--pegel") !== o) kLos.style.setProperty("--pegel", o);
  }, 83);
  ring.addEventListener("pointerdown", wecken); ring.addEventListener("pointermove", wecken);
  function malen() {
    const z = Z(), e = z.queue[z.ix];
    const t = e ? z.t : 0, d = e ? Math.max(1, dauer(e)) : 1;
    let anteil = e ? Math.min(1, Math.max(0, (t - e.von) / d)) : 0;
    if (spulOffen && e?.eid !== spulOffen.eid) spulWeg();
    const zw = bearb ? null : zeitZug ? zeitZug.wert : spulOffen ? spulOffen.wert : null;
    const zeig = zw !== null ? Math.min(1, Math.max(0, (zw - e.von) / d)) : anteil;
    if (bearb) {   // beim Einstellen nicht in den nächsten Titel laufen
      if (e?.eid !== bearb.eid) bereichAbbrechen();
      else if (z.spielt && z.t >= bearb.len - 1.2) A.spulen(bearb.teil === "von" ? bearb.von : Math.max(bearb.von, bearb.bis - 4));
    }
    vorschauMalen(z);
    videoFrame(z, e, zeig, d);
    const zt = e ? (z.laedt ? "lädt …" : z.werbung ? "werbung …" : `${fmt(zeig * d)} / ${fmt(d)}`) : "";
    if (tZeit.textContent !== zt) tZeit.textContent = zt;
    // Ring
    const cv = ringCv, dpr = Math.min(2, devicePixelRatio), w = Math.round(cv.clientWidth * dpr), hh = Math.round(cv.clientHeight * dpr);
    if (!w) return;
    const nZiele = modus === "spulen" || zeitZug || spulOffen || bearb ? 0 : ziele().length;
    const schl = [w, hh, drehung.toFixed(4), modus, !!zeitZug, !!spulOffen, bearb ? `${bearb.von}|${bearb.bis}|${bearb.teil}|${bearb.len}` : "",
      zeig.toFixed(3), anteil.toFixed(3), mark, nZiele].join(",");
    if (schl === ringSchl) return;
    ringSchl = schl;
    if (cv.width !== w || cv.height !== hh) { cv.width = w; cv.height = hh; }
    const g = cv.getContext("2d"), cx = w / 2, cy = hh / 2, band = 30 * dpr, r = Math.min(w, hh) / 2 - band / 2 - 2 * dpr;
    const OBEN = -Math.PI / 2;
    g.clearRect(0, 0, w, hh);
    g.lineCap = "butt"; g.lineWidth = band;
    g.strokeStyle = "#1f1f26"; g.beginPath(); g.arc(cx, cy, r, 0, 2 * Math.PI); g.stroke();
    // Rasten drehen mit
    g.strokeStyle = "#34343f"; g.lineWidth = 2 * dpr;
    const ri = r - band / 2 + 6 * dpr, ra = r + band / 2 - 6 * dpr;
    for (let i = 0; i < RASTEN; i++) {
      const a = OBEN + drehung + i * SCHRITT, c = Math.cos(a), s2 = Math.sin(a);
      g.beginPath(); g.moveTo(cx + c * ri, cy + s2 * ri); g.lineTo(cx + c * ra, cy + s2 * ra); g.stroke();
    }
    // Fortschritt (spulen: dick im Band, sonst dünn innen)
    const grad = g.createLinearGradient(cx - r, 0, cx + r, 0);
    VERLAUF.forEach((c, i) => grad.addColorStop(i / (VERLAUF.length - 1), c));
    g.strokeStyle = grad; g.lineCap = "round";
    const LINKS = Math.PI;
    if (bearb) {
      const L = bearb.len || 1, fa = x => LINKS + Math.min(1, Math.max(0, x / L)) * Math.PI;
      g.lineWidth = band - 8 * dpr; g.beginPath(); g.arc(cx, cy, r, fa(bearb.von), Math.max(fa(bearb.von) + 0.01, fa(bearb.bis))); g.stroke();
      const a = fa(bearb[bearb.teil]);
      g.fillStyle = "#ececf1"; g.beginPath(); g.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 9 * dpr, 0, 2 * Math.PI); g.fill();
    } else if (modus === "spulen" || zeitZug || spulOffen) {
      g.lineWidth = band - 8 * dpr; g.beginPath(); g.arc(cx, cy, r, LINKS, LINKS + Math.max(0.01, zeig) * Math.PI); g.stroke();
      const a = LINKS + zeig * Math.PI;
      g.fillStyle = "#ececf1"; g.beginPath(); g.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 9 * dpr, 0, 2 * Math.PI); g.fill();
    } else {
      g.lineWidth = 4 * dpr; g.beginPath(); g.arc(cx, cy, r - band / 2 - 6 * dpr, LINKS, LINKS + Math.max(0.01, anteil) * Math.PI); g.stroke();
      // Griff: wo die Markierung in der Liste steht (links = Anfang, rechts = Ende)
      const n = nZiele;
      const a = LINKS + (mark >= 0 && n > 1 ? mark / (n - 1) : 0.5) * Math.PI;
      g.fillStyle = mark >= 0 ? "#ececf1" : "#5a5a68"; g.beginPath(); g.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 9 * dpr, 0, 2 * Math.PI); g.fill();
    }
  }
  wecken();

  // Meldungen von app.js als Toast; Fehlschläge zusätzlich ins Fehlerlog
  const FEHLER = /fehl|fehler|nicht abspielbar|keine verbindung|zu langsam|nur den ton|über youtube/i;
  let letzte = "";
  setInterval(() => {
    const s = Z().status || "";
    if (s && s !== letzte && FEHLER.test(s)) P.senden?.({ cmd: "fehler", quelle: "player", text: s });
    if (s && s !== letzte) { toast.textContent = s; toast.classList.add("zeigt"); clearTimeout(toast._u); toast._u = setTimeout(() => toast.classList.remove("zeigt"), 2600); }
    letzte = s;
  }, 250);

  // ---------- Zurück-Taste (MainActivity fragt saosPhone.zurueck) ----------
  P.zurueck = () => {
    if (root.classList.contains("blatt-auf")) { blattZu(); return true; }
    if (root.classList.contains("kino") && querGewollt) { querSetzen(false); return true; }
    if (bearb) { bereichAbbrechen(); return true; }
    if (spulOffen) { spulWeg(); return true; }
    if (mark >= 0) { markWeg(); ringAnzeigen(); return true; }
    return zurueck();
  };

  // ---------- Stand an die App (Benachrichtigung, Sperrbildschirm) ----------
  let gemeldet = "", erwartet = null;
  setInterval(() => {
    const z = Z(), e = z.queue[z.ix], jetztMs = Date.now();
    const pos = e ? Math.max(0, z.t - e.von) : 0;
    const sprung = erwartet && Math.abs(pos - (erwartet.pos + (z.spielt ? (jetztMs - erwartet.ms) / 1000 : 0))) > 2;
    const s = { cmd: "zustand", spielt: z.spielt, titel: e?.t || "", kanal: e?.k || "", id: e?.id || "", len: e ? dauer(e) : 0 };
    const j = JSON.stringify(s);
    if (j !== gemeldet || sprung) { gemeldet = j; P.senden?.({ ...s, pos }); }
    erwartet = { pos, ms: jetztMs };
  }, 500);

  // ---------- Videomodus ----------
  let videoGemeldet = null, querGewollt = false, ruhigUhr = 0, imPip = false;
  const querMq = matchMedia("(orientation: landscape)");
  function videoFrame(z, e, zeig, d) {
    const an = !!e?.video, el = z.videoEl;
    if (an !== videoGemeldet) {
      videoGemeldet = an; P.senden?.({ cmd: "video", an });
      root.classList.toggle("mit-video", an);
      if (!an) { querGewollt = false; root.classList.remove("kino"); }
      kinoPruefen();
    }
    if (!an) return;
    if (el && el.parentNode !== vidHalter) vidHalter.replaceChildren(el);
    else if (!el && vidHalter.firstChild) vidHalter.replaceChildren();
    const pz = videoProzent.id === e?.id ? ` ${Math.round(videoProzent.p * 100)} %` : "";
    const txt = el ? "" : z.videoWartet ? `video lädt …${pz}` : z.spielt ? "nur ton" : "";
    if (vidLaedt.textContent !== txt) vidLaedt.textContent = txt;
    if (vidBox.dataset.id !== (e?.id || "")) {           // Vorschaubild, bis das Video läuft
      vidBox.dataset.id = e?.id || "";
      vidBox.style.setProperty("--poster", e ? `url(https://i.ytimg.com/vi/${e.id}/hqdefault.jpg)` : "none");
    }
    const zt = `${fmt(zeig * d)} / ${fmt(d)}`;
    if (vidZeit.textContent !== zt) vidZeit.textContent = zt;
    vidBalken.firstChild.style.transform = `scaleX(${zeig.toFixed(4)})`;
  }
  // Quer: von selbst (Handy gedreht) oder per Vollbild-Knopf (MainActivity dreht dann ins Querformat)
  function querSetzen(an) {
    querGewollt = an;
    P.senden?.({ cmd: "video", an: !!videoGemeldet, quer: an });
    kinoPruefen();
  }
  function kinoPruefen() {
    const kino = !!videoGemeldet && (querMq.matches || querGewollt);
    root.classList.toggle("kino", kino);
    icon(kVoll, kino ? "klein" : "voll");
    if (kino) aufwecken(); else root.classList.remove("ruhig");
  }
  querMq.addEventListener("change", kinoPruefen);
  // Vollbild: Ring + Knöpfe blenden nach 3 s ohne Berührung aus, Tippen holt sie zurück
  function aufwecken() {
    root.classList.remove("ruhig"); clearTimeout(ruhigUhr);
    ruhigUhr = setTimeout(() => { if (root.classList.contains("kino") && !zeitZug && !spulOffen) root.classList.add("ruhig"); }, 3000);
  }
  root.addEventListener("pointerdown", ev => {
    if (!root.classList.contains("kino")) return;
    const war = root.classList.contains("ruhig");
    aufwecken();
    if (war) { ev.stopPropagation(); ev.preventDefault(); }       // erstes Tippen weckt nur, löst nichts aus
  }, true);
  // Hochkant: Tippen aufs Bild = play/pause
  vidHalter.addEventListener("click", () => { if (!root.classList.contains("kino")) { A.playPause(); zeichnenBald(); } });
  const videoProzent = { id: null, p: 0 };
  window.addEventListener("message", ev => {
    if (ev.source !== window || ev.data?.saosBass !== "antwort") return;
    if (ev.data.videofortschritt) { videoProzent.id = ev.data.videofortschritt; videoProzent.p = +ev.data.p || 0; return; }
    if (typeof ev.data.pip !== "boolean") return;
    imPip = ev.data.pip; root.classList.toggle("pip", imPip);
  });

  // ---------- Fehlerlog (Fehlerlog.java) ----------
  // Antwort auf cmd „fehlerlog“: neueste Einträge oben, höchstens 150. Teilen = Android-Teilen-Dialog.
  window.addEventListener("message", ev => {
    if (ev.source !== window || ev.data?.saosBass !== "antwort" || typeof ev.data.fehlerlog !== "string") return;
    const eintraege = ev.data.fehlerlog.split(/\n(?=\d{4}-\d\d-\d\d \d\d:\d\d:\d\d  \[)/).filter(x => x.trim()).reverse();
    const text = eintraege.slice(0, 150).join("\n").replace(/\n[ \t]+at /g, "\n  at ");   // Stacktrace kompakt
    blattZeigen(eintraege.length ? `fehlerlog · ${eintraege.length} einträge` : "fehlerlog",
      eintraege.length ? h("pre.fehlertext", {}, text) : h("div.bnotiz", {}, "keine fehler bisher"),
      h("div.bnotiz.mono", {}, "datei: Android/data/dev.saos.yt/files/fehlerlog.txt"),
      eintraege.length ? h("div.paar", {},
        punkt("teilen", () => P.senden?.({ cmd: "fehlerlogteilen" })),
        punkt("leeren", () => P.senden?.({ cmd: "fehlerlogleeren" }), { gefahr: true, zweimal: true, bleibt: true })) : null);
  });

  // Von einer anderen App (MainActivity, MEDIA_PLAY_FROM_SEARCH): suchen und den ersten Treffer spielen
  P.sucheSpielen = async q => {
    await A.suchen(q);
    const v = A.zustand().erg[0];
    if (v) A.spielen(v); else P.senden?.({ cmd: "notiz", text: `nichts gefunden: ${q}` });
    zeichnenBald();
  };

  zeichnen(true);
  P.senden?.({ cmd: "hallo" });
})();
