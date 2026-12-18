// ---------- YouTube-Listen am Handy (ohne Login in der WebView) ----------
// Google sperrt die Anmeldung in WebViews. Darum liegen die YT-Listen hier lokal (localStorage „saos-phone-listen“)
// und werden nur auf Knopfdruck abgeglichen (⋯ → sync mit youtube): Die App holt über die Google-Play-Dienste ein
// kurzlebiges Token (wird nirgends gespeichert), schickt erst die lokalen Änderungen hoch und holt dann alles neu.
// app.js nutzt window.saosYtQuelle statt /feed/playlists, /playlist und /youtubei (siehe dort).
(() => {
  const SCHLUESSEL = "saos-phone-listen", API = "https://www.googleapis.com/youtube/v3/";
  let D; try { D = JSON.parse(localStorage.getItem(SCHLUESSEL)); } catch {}
  if (!D?.listen) D = { listen: [], aenderungen: [], stand: 0 };
  // listen: [{id, t, items: [{id, t, k, len, set}]}]   set = playlistItem-id (bei LL die Video-id)
  // aenderungen: [{art: neu|add|weg|name, id?, liste?, video?, set?, t?}]  — noch nicht hochgeschickt
  const sichern = () => { try { localStorage.setItem(SCHLUESSEL, JSON.stringify(D)); } catch {} };
  const liste = id => D.listen.find(l => l.id === id);
  let nr = 0; const lokalId = () => `lokal-${Date.now().toString(36)}${(nr++).toString(36)}`;
  const istLokal = id => String(id).startsWith("lokal-");
  const melden = text => window.saosPhone?.senden({ cmd: "notiz", text });

  function wegLokal(l, x) {
    l.items.splice(l.items.indexOf(x), 1);
    const offen = D.aenderungen.findIndex(a => a.art === "add" && a.set === x.set);
    if (offen >= 0) D.aenderungen.splice(offen, 1);        // noch nicht hochgeschickt: einfach vergessen
    else D.aenderungen.push({ art: "weg", liste: l.id, set: x.set, video: x.id });
  }

  const Q = {
    geaendert: null,                                       // setzt app.js: Listen neu zeigen
    stand: () => D.stand,
    status: () => D.stand ? "" : "noch nicht abgeglichen · ⋯ → sync mit youtube",
    async listen() { return D.listen.map(l => ({ id: l.id, t: l.t, c: String(l.items.length) })); },
    async items(id) { return (liste(id)?.items || []).map(x => ({ ...x })); },
    async schreiben(pfad, body, v) {
      if (pfad === "playlist/create") {
        const id = lokalId();
        D.listen.unshift({ id, t: body.title, items: [] });
        D.aenderungen.push({ art: "neu", id, t: body.title });
        for (const vid of body.videoIds || []) Q.schreibenAdd(id, vid, v);
        sichern(); return { playlistId: id };
      }
      if (pfad !== "browse/edit_playlist") throw new Error(`${pfad}: am handy nicht möglich`);
      const l = liste(body.playlistId);
      if (!l) throw new Error("liste nicht da (sync?)");
      for (const a of body.actions || []) {
        if (a.action === "ACTION_ADD_VIDEO") Q.schreibenAdd(l.id, a.addedVideoId, v);
        else if (a.action === "ACTION_REMOVE_VIDEO" || a.action === "ACTION_REMOVE_VIDEO_BY_VIDEO_ID") {
          const x = l.items.find(i => a.setVideoId ? i.set === a.setVideoId : i.id === a.removedVideoId);
          if (x) wegLokal(l, x);
        } else if (a.action === "ACTION_SET_PLAYLIST_NAME") {
          l.t = a.playlistName;
          const neu = D.aenderungen.find(x => x.art === "neu" && x.id === l.id);
          if (neu) neu.t = a.playlistName;
          else D.aenderungen.push({ art: "name", liste: l.id, t: a.playlistName });
        }
      }
      sichern(); return { status: "STATUS_SUCCEEDED" };
    },
    schreibenAdd(lid, vid, v) {
      const set = lid === "LL" ? vid : lokalId();
      liste(lid).items.push({ id: vid, t: v?.id === vid ? v.t : vid, k: v?.id === vid ? v.k || "" : "", len: v?.id === vid ? v.len || 0 : 0, set });
      D.aenderungen.push({ art: "add", liste: lid, video: vid, set });
    },
  };

  // ---------- Abgleich ----------
  async function api(token, pfad, params, methode = "GET", body) {
    const r = await fetch(API + pfad + "?" + new URLSearchParams(params), {
      method: methode, credentials: "omit",
      headers: { Authorization: "Bearer " + token, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (r.status === 204) return {};
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error?.message || `HTTP ${r.status}`);
    return j;
  }
  async function alle(token, pfad, params) {
    const aus = []; let seite;
    do {
      const j = await api(token, pfad, { ...params, maxResults: 50, ...(seite ? { pageToken: seite } : {}) });
      aus.push(...(j.items || [])); seite = j.nextPageToken;
    } while (seite);
    return aus;
  }
  const dauer = iso => {
    const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(iso || "");
    return m ? (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : 0;
  };

  // Lokale Änderungen in Reihenfolge hochschicken; was scheitert, bleibt für den nächsten Sync liegen.
  async function hoch(token) {
    const rest = [];
    for (const a of [...D.aenderungen]) {
      try {
        if (a.art === "neu") {
          const j = await api(token, "playlists", { part: "snippet,status" }, "POST",
            { snippet: { title: a.t }, status: { privacyStatus: "private" } });
          for (const b of D.aenderungen) if (b.liste === a.id) b.liste = j.id;
          const l = liste(a.id); if (l) l.id = j.id;
          continue;
        }
        if (istLokal(a.liste)) throw new Error("liste noch nicht angelegt");
        if (a.liste === "LL") {
          await api(token, "videos/rate", { id: a.video, rating: a.art === "add" ? "like" : "none" }, "POST");
        } else if (a.art === "add") {
          await api(token, "playlistItems", { part: "snippet" }, "POST",
            { snippet: { playlistId: a.liste, resourceId: { kind: "youtube#video", videoId: a.video } } });
        } else if (a.art === "weg") {
          await api(token, "playlistItems", { id: a.set }, "DELETE");
        } else if (a.art === "name") {
          await api(token, "playlists", { part: "snippet" }, "PUT", { id: a.liste, snippet: { title: a.t } });
        }
      } catch (e) { rest.push({ ...a, fehler: e.message }); }
    }
    D.aenderungen = rest; sichern();
    return rest.length;
  }

  // Alles neu holen: eigene Playlists, „Mag ich“, Längen (Livestreams und gelöschte/private Videos fallen raus).
  async function runter(token) {
    const neu = [];
    for (const p of await alle(token, "playlists", { part: "snippet", mine: "true" })) {
      const it = await alle(token, "playlistItems", { part: "snippet", playlistId: p.id });
      neu.push({ id: p.id, t: p.snippet.title, items: it.filter(x => x.snippet?.resourceId?.videoId).map(x => ({
        id: x.snippet.resourceId.videoId, t: x.snippet.title, k: x.snippet.videoOwnerChannelTitle || "", len: 0, set: x.id })) });
    }
    const ll = await alle(token, "videos", { part: "snippet,contentDetails", myRating: "like" });
    neu.push({ id: "LL", t: "Videos mit „Mag ich“", items: ll.map(v => ({
      id: v.id, t: v.snippet.title, k: v.snippet.channelTitle, len: dauer(v.contentDetails.duration), set: v.id })) });
    const ohne = [...new Set(neu.flatMap(l => l.items).filter(x => !x.len).map(x => x.id))], len = {};
    for (let i = 0; i < ohne.length; i += 50) {
      const j = await api(token, "videos", { part: "contentDetails", id: ohne.slice(i, i + 50).join(",") });
      for (const v of j.items || []) len[v.id] = dauer(v.contentDetails.duration);
    }
    for (const l of neu) l.items = l.items.map(x => ({ ...x, len: x.len || len[x.id] || 0 })).filter(x => x.len);
    D.listen = [...D.listen.filter(l => istLokal(l.id)), ...neu];   // nicht angelegte bleiben bis zum nächsten Sync
    D.stand = Date.now(); sichern();
  }

  let laeuft = false;
  Q.sync = () => {
    if (laeuft) return;
    laeuft = true; melden("sync: google-konto …");
    window.saosPhone?.senden({ cmd: "sync" });
  };
  const antwort = async m => {
    if (!m.token) { laeuft = false; melden(`sync abgebrochen${m.fehler ? ": " + m.fehler : ""}`); return; }
    try {
      melden("sync läuft …");
      const offen = await hoch(m.token);
      await runter(m.token);
      const n = D.listen.reduce((s, l) => s + l.items.length, 0);
      melden(`sync fertig · ${D.listen.length} listen, ${n} titel${offen ? ` · ${offen} änderungen nicht übertragen` : ""}`);
      Q.geaendert?.();
    } catch (e) { melden(`sync: ${e.message}`); }
    finally { laeuft = false; }
  };

  window.saosYtQuelle = Q;
  if (window.saosPhone) window.saosPhone.syncAntwort = antwort;
})();
