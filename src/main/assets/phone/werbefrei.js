// SAOS YT am Handy – läuft bei document_start in den Player-iframes (/watch in robots.txt). Am Desktop nehmen die
// Brave-Shields die Werbung weg; hier wird sie aus YouTubes Player-Daten gestrichen, bevor der Player sie sieht
// (wie uBlock „json-prune“): ytInitialPlayerResponse beim Setzen, JSON.parse und Response.json bei Nachladen.
const WERBUNG = ["adPlacements", "adSlots", "playerAds"];
const streichen = o => {
  if (!o || typeof o !== "object") return o;
  for (const x of [o, o.playerResponse]) if (x && typeof x === "object") for (const k of WERBUNG) if (k in x) delete x[k];
  return o;
};
let antwort;
try {
  Object.defineProperty(window, "ytInitialPlayerResponse", {
    configurable: true, get: () => antwort, set: v => { antwort = streichen(v); },
  });
} catch {}
const parse = JSON.parse;
JSON.parse = function (...a) { const r = parse.apply(this, a); try { streichen(r); } catch {} return r; };
const json = Response.prototype.json;
Response.prototype.json = async function () { const r = await json.call(this); try { streichen(r); } catch {} return r; };
