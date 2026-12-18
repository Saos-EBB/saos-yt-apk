package dev.saos.yt;

import android.content.Context;
import android.net.Uri;
import android.os.Environment;
import android.webkit.WebResourceResponse;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Geladene Tracks und Schriften unter https://www.youtube.com/__saos/ (gleiche Herkunft wie die Seite, also kein CORS):
 * lokal-liste.json, lokal/DATEI und font/DATEI. Entspricht lokal/ + lokal-liste.json der Erweiterung
 * (dort Symlink auf ~/Musik/YT und saos-ytl-liste). Ordner: Android/data/dev.saos.yt/files/Music/YT (per USB sichtbar).
 */
final class Lokal {
    private static final Pattern RANGE = Pattern.compile("bytes=(\\d*)-(\\d*)");

    private Lokal() { }

    static File ordner(Context c) {
        File d = new File(c.getExternalFilesDir(Environment.DIRECTORY_MUSIC), "YT");
        //noinspection ResultOfMethodCallIgnored
        d.mkdirs();
        return d;
    }

    /** Zwischenspeicher fürs Abspielen (erst laden, dann spielen): eigener Ordner, max. CACHE_MAX, Älteste fliegen raus. */
    static final long CACHE_MAX = 500L << 20;

    static File cacheOrdner(Context c) {
        File basis = c.getExternalCacheDir();
        File d = new File(basis != null ? basis : c.getCacheDir(), "YT");
        //noinspection ResultOfMethodCallIgnored
        d.mkdirs();
        return d;
    }

    /** Videos (Videomodus): eigener Unterordner des Zwischenspeichers, „Titel [ID].mp4“, max. VIDEO_MAX. */
    static final long VIDEO_MAX = 1536L << 20;

    static File videoOrdner(Context c) {
        File d = new File(cacheOrdner(c), "video");
        //noinspection ResultOfMethodCallIgnored
        d.mkdirs();
        return d;
    }

    static synchronized void aufraeumenVideo(Context c, String schonen) {
        File[] fs = videoOrdner(c).listFiles(Lokal::istTrack);
        if (fs == null) return;
        long summe = 0;
        for (File f : fs) summe += f.length();
        Arrays.sort(fs, (a, b) -> Long.compare(a.lastModified(), b.lastModified()));
        for (File f : fs) {
            if (summe <= VIDEO_MAX) break;
            if (f.getName().equals(schonen)) continue;
            long l = f.length();
            if (f.delete()) summe -= l;
        }
    }

    /** Älteste (zuletzt gespielt = lastModified) löschen, bis der Cache unter CACHE_MAX liegt; schonen bleibt. */
    static synchronized void aufraeumen(Context c, String schonen) {
        File[] fs = cacheOrdner(c).listFiles(Lokal::istTrack);
        if (fs == null) return;
        long summe = 0;
        for (File f : fs) summe += f.length();
        Arrays.sort(fs, (a, b) -> Long.compare(a.lastModified(), b.lastModified()));
        for (File f : fs) {
            if (summe <= CACHE_MAX) break;
            if (f.getName().equals(schonen)) continue;
            long l = f.length();
            if (f.delete()) summe -= l;
        }
    }

    static boolean istTrack(File f) {
        String n = f.getName();
        return f.isFile() && !n.endsWith(".part") && !n.endsWith(".json") && !n.startsWith(".");
    }

    /** lokal-liste.json wie saos-ytl-liste: Dateien (neueste zuerst) und Längen in Sekunden. */
    static synchronized void listeSchreiben(Context c) throws IOException {
        File d = ordner(c);
        File[] fs = d.listFiles(Lokal::istTrack);
        if (fs == null) fs = new File[0];
        Arrays.sort(fs, (a, b) -> Long.compare(b.lastModified(), a.lastModified()));
        JSONObject alt = laengen(c), j = new JSONObject();
        JSONArray dateien = new JSONArray();
        JSONObject laengen = new JSONObject();
        try {
            for (File f : fs) {
                dateien.put(f.getName());
                if (alt.has(f.getName())) laengen.put(f.getName(), alt.getDouble(f.getName()));
            }
            JSONArray cache = new JSONArray();
            File[] cs = cacheOrdner(c).listFiles(Lokal::istTrack);
            if (cs != null) for (File f : cs) {
                cache.put(f.getName());
                if (alt.has(f.getName())) laengen.put(f.getName(), alt.getDouble(f.getName()));
            }
            JSONArray videos = new JSONArray();
            File[] vs = videoOrdner(c).listFiles(Lokal::istTrack);
            if (vs != null) for (File f : vs) videos.put(f.getName());
            j.put("dateien", dateien).put("cache", cache).put("videos", videos).put("laengen", laengen);
        } catch (Exception e) {
            throw new IOException(e);
        }
        schreiben(new File(d, "lokal-liste.json"), j.toString());
    }

    static synchronized JSONObject laengen(Context c) {
        File f = new File(ordner(c), "laengen.json");
        try (InputStream in = new FileInputStream(f)) {
            return new JSONObject(alles(in));
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    static synchronized void laengeMerken(Context c, String datei, long sekunden) throws IOException {
        JSONObject j = laengen(c);
        try { j.put(datei, sekunden); } catch (Exception e) { throw new IOException(e); }
        schreiben(new File(ordner(c), "laengen.json"), j.toString());
    }

    static String alles(InputStream in) throws IOException {
        java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream();
        byte[] b = new byte[65536];
        for (int n; (n = in.read(b)) > 0; ) o.write(b, 0, n);
        return o.toString("UTF-8");
    }

    private static void schreiben(File f, String text) throws IOException {
        File tmp = new File(f.getPath() + ".part");
        try (FileOutputStream o = new FileOutputStream(tmp)) { o.write(text.getBytes(StandardCharsets.UTF_8)); }
        if (!tmp.renameTo(f)) throw new IOException("umbenennen fehlgeschlagen: " + f);
    }

    static WebResourceResponse antwort(Context c, String pfad, Map<String, String> kopf) {
        try {
            if (pfad.equals("lokal-liste.json")) {
                File f = new File(ordner(c), "lokal-liste.json");
                if (!f.exists()) listeSchreiben(c);
                return datei(f, "application/json", null);
            }
            if (pfad.startsWith("lokal/")) {
                String name = Uri.decode(pfad.substring(6));
                File f = new File(ordner(c), name);
                if (name.contains("/") || !istTrack(f)) return fehlt();
                return datei(f, mime(name), kopf);
            }
            if (pfad.startsWith("cache/")) {
                String name = Uri.decode(pfad.substring(6));
                File f = new File(cacheOrdner(c), name);
                if (name.contains("/") || !istTrack(f)) return fehlt();
                //noinspection ResultOfMethodCallIgnored
                f.setLastModified(System.currentTimeMillis());          // für das Aufräumen: zuletzt gespielt
                return datei(f, mime(name), kopf);
            }
            if (pfad.startsWith("video/")) {
                String name = Uri.decode(pfad.substring(6));
                File f = new File(videoOrdner(c), name);
                if (name.contains("/") || !istTrack(f)) return fehlt();
                //noinspection ResultOfMethodCallIgnored
                f.setLastModified(System.currentTimeMillis());
                return datei(f, "video/mp4", kopf);
            }
            if (pfad.startsWith("font/") && pfad.matches("font/JetBrainsMono-\\w+\\.otf")) {
                WebResourceResponse r = new WebResourceResponse("font/otf", null, c.getAssets().open("fonts/" + pfad.substring(5)));
                Map<String, String> h = new HashMap<>();
                h.put("Cache-Control", "max-age=31536000");
                r.setResponseHeaders(h);
                return r;
            }
        } catch (IOException ignored) { }
        return fehlt();
    }

    private static String mime(String name) {
        String n = name.toLowerCase(Locale.ROOT);
        if (n.endsWith(".webm") || n.endsWith(".weba")) return "audio/webm";
        if (n.endsWith(".m4a") || n.endsWith(".mp4")) return "audio/mp4";
        if (n.endsWith(".opus") || n.endsWith(".ogg")) return "audio/ogg";
        if (n.endsWith(".mp3")) return "audio/mpeg";
        return "application/octet-stream";
    }

    /** Mit Range-Anfrage (Spulen im Audio-Element) 206 und nur der Teil, sonst die ganze Datei. */
    private static WebResourceResponse datei(File f, String mime, Map<String, String> kopf) throws IOException {
        long len = f.length(), a = 0, b = len - 1;
        String range = null;
        if (kopf != null) for (Map.Entry<String, String> e : kopf.entrySet())
            if ("range".equalsIgnoreCase(e.getKey())) range = e.getValue();
        Map<String, String> h = new HashMap<>();
        h.put("Accept-Ranges", "bytes");
        h.put("Cache-Control", "no-store");
        h.put("Access-Control-Allow-Origin", "https://www.youtube.com");
        Matcher m = range == null ? null : RANGE.matcher(range);
        boolean teil = m != null && m.matches() && len > 0;
        if (teil) {
            if (!m.group(1).isEmpty()) {
                a = Long.parseLong(m.group(1));
                if (!m.group(2).isEmpty()) b = Math.min(len - 1, Long.parseLong(m.group(2)));
            } else if (!m.group(2).isEmpty()) a = Math.max(0, len - Long.parseLong(m.group(2)));
            if (a > b) a = b;
            h.put("Content-Range", "bytes " + a + "-" + b + "/" + len);
        }
        h.put("Content-Length", String.valueOf(b - a + 1));
        // WebView springt bei „bytes=N-…“ selbst an N (überspringt im Strom): dann ab Dateianfang liefern, sonst
        // wird doppelt übersprungen und alles hinter der Dateimitte scheitert (Video mit moov am Ende lädt nie).
        boolean webviewSpringt = teil && !m.group(1).isEmpty();
        FileInputStream in = new FileInputStream(f);
        if (!webviewSpringt) in.getChannel().position(a);
        return new WebResourceResponse(mime, null, teil ? 206 : 200, teil ? "Partial Content" : "OK", h,
                begrenzt(in, webviewSpringt ? b + 1 : b - a + 1));
    }

    private static InputStream begrenzt(InputStream in, long n) {
        return new InputStream() {
            long rest = n;
            @Override public int read() throws IOException { if (rest <= 0) return -1; int x = in.read(); if (x >= 0) rest--; return x; }
            @Override public int read(byte[] b, int o, int l) throws IOException {
                if (rest <= 0) return -1;
                int x = in.read(b, o, (int) Math.min(l, rest));
                if (x > 0) rest -= x;
                return x;
            }
            // WebView leitet daraus einen eigenen Content-Length ab; 0 (Standard) widerspricht unserem → Chromium bricht ab
            @Override public int available() { return (int) Math.min(rest, Integer.MAX_VALUE); }
            @Override public void close() throws IOException { in.close(); }
        };
    }

    private static WebResourceResponse fehlt() {
        Map<String, String> h = new HashMap<>();
        h.put("Access-Control-Allow-Origin", "https://www.youtube.com");
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", h, new ByteArrayInputStream(new byte[0]));
    }
}
