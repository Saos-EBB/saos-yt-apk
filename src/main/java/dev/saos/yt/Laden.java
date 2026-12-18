package dev.saos.yt;

import android.content.Context;
import android.media.MediaCodec;
import android.media.MediaExtractor;
import android.media.MediaMuxer;

import org.json.JSONObject;
import org.schabi.newpipe.extractor.MediaFormat;
import org.schabi.newpipe.extractor.NewPipe;
import org.schabi.newpipe.extractor.ServiceList;
import org.schabi.newpipe.extractor.downloader.Downloader;
import org.schabi.newpipe.extractor.downloader.Request;
import org.schabi.newpipe.extractor.downloader.Response;
import org.schabi.newpipe.extractor.exceptions.ReCaptchaException;
import org.schabi.newpipe.extractor.localization.ContentCountry;
import org.schabi.newpipe.extractor.localization.Localization;
import org.schabi.newpipe.extractor.stream.AudioStream;
import org.schabi.newpipe.extractor.stream.AudioTrackType;
import org.schabi.newpipe.extractor.stream.DeliveryMethod;
import org.schabi.newpipe.extractor.stream.StreamInfo;
import org.schabi.newpipe.extractor.stream.VideoStream;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.ByteBuffer;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Downloads statt yt-dlp: NewPipe-Extractor sucht die Audiospur (Opus bevorzugt), die App lädt sie in Stücken.
 * Anders als am Desktop immer der ganze Track: eine ganze Datei deckt jeden Bereich [von, bis] ab (lokalDatei in app.js).
 * Name wie am Desktop (yt-dlp): „Titel [ID].webm“; app.js teilt „Interpret - Titel“ selbst auf.
 * Antwort an app.js: {geladen: key, titel} (titel leer = lag schon da) oder {ladefehler: key, fehler}.
 */
final class Laden {
    private static final ExecutorService EINER = Executors.newSingleThreadExecutor();
    // Zwischenspeicher eigener Pool: „queue laden + favs“ mit vielen Titeln blockiert sonst den Titel, der gleich spielen soll
    private static final ExecutorService CACHE = Executors.newFixedThreadPool(2);
    private static final Pattern ID = Pattern.compile("^([A-Za-z0-9_-]{11})(?::[\\d.]+-[\\d.]+)?$");
    private static final long STUECK = 4L << 20;   // große Einzelanfragen drosselt googlevideo
    private static boolean bereit;
    private static final java.util.Set<String> LAUFEND = java.util.Collections.synchronizedSet(new java.util.HashSet<>());

    private Laden() { }

    static void starten(Context c, String key) {
        Matcher m = ID.matcher(key);
        if (!m.matches()) return;
        String id = m.group(1);
        if (!LAUFEND.add(id)) return;                    // schon in Arbeit: kein zweiter Download derselben ID
        EINER.execute(() -> {
            try {
                String titel;
                try { titel = laden(c, id); }
                catch (Exception erst) {                     // googlevideo lehnt ab und zu kurz ab (403): einmal frisch versuchen
                    Thread.sleep(1500);
                    titel = laden(c, id);
                }
                MainActivity.anSeite(new JSONObject().put("geladen", key).put("titel", titel));
            } catch (Exception e) {
                Fehlerlog.ausnahme(c, "laden", key, e);
                String f = e.getClass().getSimpleName() + (e.getMessage() == null ? "" : ": " + e.getMessage());
                try { MainActivity.anSeite(new JSONObject().put("ladefehler", key).put("fehler", f.length() > 200 ? f.substring(0, 200) : f)); }
                catch (Exception ignored) { }
            } finally { LAUFEND.remove(id); }
        });
    }

    /** Zwischenspeicher: lädt den Titel zum Abspielen in den Cache. Antwort {gecacht: id} oder {cachefehler: id, fehler}. */
    static void vorhalten(Context c, String id) {
        if (!id.matches("[A-Za-z0-9_-]{11}") || !LAUFEND.add("c" + id)) return;
        CACHE.execute(() -> {
            try {
                if (finden(Lokal.ordner(c), id) == null && finden(Lokal.cacheOrdner(c), id) == null) {
                    String name;
                    try { name = holenNach(c, id, Lokal.cacheOrdner(c))[0]; }
                    catch (Exception erst) { Thread.sleep(1500); name = holenNach(c, id, Lokal.cacheOrdner(c))[0]; }
                    Lokal.aufraeumen(c, name);
                }
                Lokal.listeSchreiben(c);
                MainActivity.anSeite(new JSONObject().put("gecacht", id));
            } catch (Exception e) {
                Fehlerlog.ausnahme(c, "cache", id, e);
                String f = e.getClass().getSimpleName() + (e.getMessage() == null ? "" : ": " + e.getMessage());
                try { MainActivity.anSeite(new JSONObject().put("cachefehler", id).put("fehler", f.length() > 200 ? f.substring(0, 200) : f)); }
                catch (Exception ignored) { }
            } finally { LAUFEND.remove("c" + id); }
        });
    }

    /**
     * Videomodus: wie vorhalten, aber Bild + Ton. YouTube liefert über 360p nur getrennte Spuren: H.264-Video bis 720p
     * und AAC-Ton werden parallel geladen und mit MediaMuxer zu „Titel [ID].mp4“ in Lokal.videoOrdner zusammengesetzt.
     * Kein /watch-iframe: das Video spielt lokal wie ein Musik-Track. Antwort {videogecacht: id} oder {videofehler: id, fehler}.
     */
    static void vorhaltenVideo(Context c, String id) {
        if (!id.matches("[A-Za-z0-9_-]{11}") || !LAUFEND.add("v" + id)) return;
        CACHE.execute(() -> {
            try {
                if (finden(Lokal.videoOrdner(c), id) == null) {
                    String name;
                    try { name = videoHolen(id, Lokal.videoOrdner(c)); }
                    catch (Exception erst) { Thread.sleep(1500); name = videoHolen(id, Lokal.videoOrdner(c)); }
                    Lokal.aufraeumenVideo(c, name);
                }
                Lokal.listeSchreiben(c);
                MainActivity.anSeite(new JSONObject().put("videogecacht", id));
            } catch (Exception e) {
                Fehlerlog.ausnahme(c, "video", id, e);
                String f = e.getClass().getSimpleName() + (e.getMessage() == null ? "" : ": " + e.getMessage());
                try { MainActivity.anSeite(new JSONObject().put("videofehler", id).put("fehler", f.length() > 200 ? f.substring(0, 200) : f)); }
                catch (Exception ignored) { }
            } finally { LAUFEND.remove("v" + id); }
        });
    }

    private static final int VIDEO_HOEHE = 720;

    private static String videoHolen(String id, File ordner) throws Exception {
        init();
        StreamInfo info = StreamInfo.getInfo(ServiceList.YouTube, "https://www.youtube.com/watch?v=" + id);
        VideoStream bild = null;
        for (VideoStream v : info.getVideoOnlyStreams()) {
            if (!v.isUrl() || v.getDeliveryMethod() != DeliveryMethod.PROGRESSIVE_HTTP || v.getFormat() != MediaFormat.MPEG_4) continue;
            String codec = v.getCodec() == null ? "" : v.getCodec();
            if (!codec.startsWith("avc1") || v.getHeight() > VIDEO_HOEHE) continue;          // H.264 kann jedes Handy in Hardware
            if (bild == null || v.getHeight() > bild.getHeight() || (v.getHeight() == bild.getHeight() && v.getFps() < bild.getFps())) bild = v;
        }
        AudioStream ton = null;
        for (AudioStream s : info.getAudioStreams()) {
            if (!s.isUrl() || s.getDeliveryMethod() != DeliveryMethod.PROGRESSIVE_HTTP || s.getFormat() != MediaFormat.M4A) continue;
            AudioTrackType t = s.getAudioTrackType();
            if (t != null && t != AudioTrackType.ORIGINAL) continue;
            if (ton == null || s.getAverageBitrate() > ton.getAverageBitrate()) ton = s;
        }
        String name = sauber(info.getName()) + " [" + id + "].mp4";
        File ziel = new File(ordner, name), teil = new File(ordner, "." + id + ".part");
        File tv = new File(ordner, "." + id + ".v.part"), ta = new File(ordner, "." + id + ".a.part");
        try {
            if (bild != null && ton != null) {
                final AudioStream tonF = ton;
                final IOException[] fehler = new IOException[1];
                Thread t = new Thread(() -> { try { holen(tonF.getContent(), ta); } catch (IOException e) { fehler[0] = e; } });
                t.start();
                final long[] zuletzt = {0};
                holen(bild.getContent(), tv, (pos, gesamt) -> {         // Fortschritt fürs „video lädt … 42 %“
                    long jetzt = System.currentTimeMillis();
                    if (gesamt <= 0 || jetzt - zuletzt[0] < 400) return;
                    zuletzt[0] = jetzt;
                    try { MainActivity.anSeite(new JSONObject().put("videofortschritt", id).put("p", (double) pos / gesamt)); } catch (Exception ignored) { }
                });
                t.join();
                if (fehler[0] != null) throw fehler[0];
                muxen(tv, ta, teil);
            } else {                                     // Notlösung: fertig gemischtes MP4 (meist 360p)
                VideoStream fertig = null;
                for (VideoStream v : info.getVideoStreams())
                    if (v.isUrl() && v.getDeliveryMethod() == DeliveryMethod.PROGRESSIVE_HTTP && v.getFormat() == MediaFormat.MPEG_4
                            && (fertig == null || v.getHeight() > fertig.getHeight())) fertig = v;
                if (fertig == null) throw new IOException("keine videospur gefunden");
                holen(fertig.getContent(), teil);
            }
            if (!teil.renameTo(ziel)) throw new IOException("umbenennen fehlgeschlagen");
        } catch (Exception e) {
            teil.delete();
            throw e;
        } finally {
            tv.delete(); ta.delete();
        }
        return name;
    }

    /** Video- und Tonspur nach Zeit verschränkt in ein MP4 schreiben (ohne neu zu kodieren). */
    private static void muxen(File video, File ton, File ziel) throws IOException {
        MediaExtractor ev = new MediaExtractor(), ea = new MediaExtractor();
        MediaMuxer m = null;
        try {
            ev.setDataSource(video.getPath());
            ea.setDataSource(ton.getPath());
            int vi = spur(ev, "video/"), ai = spur(ea, "audio/");
            ev.selectTrack(vi); ea.selectTrack(ai);
            m = new MediaMuxer(ziel.getPath(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
            int zv = m.addTrack(ev.getTrackFormat(vi)), za = m.addTrack(ea.getTrackFormat(ai));
            m.start();
            ByteBuffer puffer = ByteBuffer.allocate(8 << 20);
            MediaCodec.BufferInfo bi = new MediaCodec.BufferInfo();
            boolean vFertig = false, aFertig = false;
            while (!vFertig || !aFertig) {
                boolean nimmVideo = aFertig || (!vFertig && ev.getSampleTime() <= ea.getSampleTime());
                MediaExtractor e = nimmVideo ? ev : ea;
                int n = e.readSampleData(puffer, 0);
                if (n < 0) { if (nimmVideo) vFertig = true; else aFertig = true; continue; }
                bi.set(0, n, e.getSampleTime(), (e.getSampleFlags() & MediaExtractor.SAMPLE_FLAG_SYNC) != 0 ? MediaCodec.BUFFER_FLAG_KEY_FRAME : 0);
                m.writeSampleData(nimmVideo ? zv : za, puffer, bi);
                e.advance();
            }
            m.stop();
        } finally {
            ev.release(); ea.release();
            if (m != null) try { m.release(); } catch (Exception ignored) { }
        }
    }

    private static int spur(MediaExtractor e, String art) throws IOException {
        for (int i = 0; i < e.getTrackCount(); i++) {
            String mime = e.getTrackFormat(i).getString(android.media.MediaFormat.KEY_MIME);
            if (mime != null && mime.startsWith(art)) return i;
        }
        throw new IOException("keine " + art + "spur");
    }

    private static File finden(File ordner, String id) {
        File[] da = ordner.listFiles(f -> Lokal.istTrack(f) && f.getName().contains("[" + id + "]."));
        return da != null && da.length > 0 ? da[0] : null;
    }

    private static String laden(Context c, String id) throws Exception {
        File ordner = Lokal.ordner(c);
        if (finden(ordner, id) != null) { Lokal.listeSchreiben(c); return ""; }
        // liegt schon im Zwischenspeicher: in die Bibliothek verschieben statt neu laden
        File imCache = finden(Lokal.cacheOrdner(c), id);
        if (imCache != null && imCache.renameTo(new File(ordner, imCache.getName()))) {
            Lokal.listeSchreiben(c);
            String n = imCache.getName();
            return n.substring(0, Math.max(0, n.lastIndexOf(" [")));
        }
        return holenNach(c, id, ordner)[1];
    }

    private static synchronized void init() {
        if (!bereit) { NewPipe.init(new Netz(), new Localization("de", "AT"), new ContentCountry("AT")); bereit = true; }
    }

    /** Holt die beste Audiospur nach ordner; gibt {Dateiname, Titel} zurück. */
    private static String[] holenNach(Context c, String id, File ordner) throws Exception {
        init();

        StreamInfo info = StreamInfo.getInfo(ServiceList.YouTube, "https://www.youtube.com/watch?v=" + id);
        AudioStream best = null;
        for (AudioStream s : info.getAudioStreams()) {
            if (!s.isUrl() || s.getDeliveryMethod() != DeliveryMethod.PROGRESSIVE_HTTP) continue;
            AudioTrackType t = s.getAudioTrackType();
            if (t != null && t != AudioTrackType.ORIGINAL) continue;           // Synchronfassungen weglassen
            if (best == null || punkte(s) > punkte(best)) best = s;
        }
        if (best == null) throw new IOException("keine audiospur gefunden");

        String endung = best.getFormat() == MediaFormat.WEBMA_OPUS || best.getFormat() == MediaFormat.WEBMA ? "webm" : best.getFormat().getSuffix();
        String name = sauber(info.getName()) + " [" + id + "]." + endung;
        File ziel = new File(ordner, name), teil = new File(ordner, "." + id + ".part");
        try { holen(best.getContent(), teil); }
        catch (IOException e) { teil.delete(); throw e; }   // halbe Datei nicht liegen lassen
        if (!teil.renameTo(ziel)) throw new IOException("umbenennen fehlgeschlagen");
        if (info.getDuration() > 0) Lokal.laengeMerken(c, name, info.getDuration());
        Lokal.listeSchreiben(c);
        return new String[] { name, info.getName() };
    }

    private static int punkte(AudioStream s) {
        return (s.getFormat() == MediaFormat.WEBMA_OPUS ? 100000 : 0) + Math.max(0, s.getAverageBitrate());
    }

    private static String sauber(String s) {
        s = s.replaceAll("[/\\\\:*?\"<>|\\[\\]\\p{Cntrl}]", "_").replaceAll("\\s+", " ").trim();
        return s.length() > 150 ? s.substring(0, 150).trim() : s;
    }

    interface Fortschritt { void melden(long pos, long gesamt); }

    private static void holen(String url, File ziel) throws IOException { holen(url, ziel, null); }

    /** In Stücken per Range laden, bis der Server das Ende meldet. */
    private static void holen(String url, File ziel, Fortschritt fortschritt) throws IOException {
        long pos = 0, gesamt = -1;
        byte[] puffer = new byte[65536];
        try (OutputStream o = new FileOutputStream(ziel)) {
            while (gesamt < 0 || pos < gesamt) {
                HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
                h.setConnectTimeout(20000);
                h.setReadTimeout(30000);
                h.setRequestProperty("User-Agent", MainActivity.UA);
                h.setRequestProperty("Range", "bytes=" + pos + "-" + (pos + STUECK - 1));
                int code = h.getResponseCode();
                if (code != 206 && code != 200) throw new IOException("HTTP " + code);
                String cr = h.getHeaderField("Content-Range");
                if (code == 200) gesamt = h.getContentLengthLong();
                else if (cr != null && cr.contains("/") && !cr.endsWith("*")) gesamt = Long.parseLong(cr.substring(cr.indexOf('/') + 1));
                long vorher = pos;
                try (InputStream in = h.getInputStream()) {
                    for (int n; (n = in.read(puffer)) > 0; ) { o.write(puffer, 0, n); pos += n; if (fortschritt != null) fortschritt.melden(pos, gesamt); }
                } finally { h.disconnect(); }
                if (code == 200 || pos == vorher) break;
                if (gesamt < 0) gesamt = pos;    // Server ohne Gesamtlänge: nicht endlos weiterfragen
            }
        }
        if (gesamt > 0 && pos < gesamt) throw new IOException("unvollständig " + pos + "/" + gesamt);
    }

    /** HTTP für NewPipe-Extractor. */
    static final class Netz extends Downloader {
        @Override
        public Response execute(Request r) throws IOException, ReCaptchaException {
            HttpURLConnection h = (HttpURLConnection) new URL(r.url()).openConnection();
            h.setConnectTimeout(20000);
            h.setReadTimeout(30000);
            h.setRequestMethod(r.httpMethod());
            h.setRequestProperty("User-Agent", MainActivity.UA);
            for (Map.Entry<String, List<String>> e : r.headers().entrySet()) {
                h.setRequestProperty(e.getKey(), null);
                for (String v : e.getValue()) h.addRequestProperty(e.getKey(), v);
            }
            byte[] daten = r.dataToSend();
            if (daten != null) {
                h.setDoOutput(true);
                try (OutputStream o = h.getOutputStream()) { o.write(daten); }
            }
            int code = h.getResponseCode();
            if (code == 429) { h.disconnect(); throw new ReCaptchaException("captcha", r.url()); }
            String body;
            try (InputStream in = code >= 400 ? h.getErrorStream() : h.getInputStream()) {
                body = in == null ? "" : Lokal.alles(in);
            }
            Map<String, List<String>> kopf = new HashMap<>();
            for (Map.Entry<String, List<String>> e : h.getHeaderFields().entrySet()) if (e.getKey() != null) kopf.put(e.getKey(), e.getValue());
            String zuletzt = h.getURL().toString(), meldung = h.getResponseMessage();
            h.disconnect();
            return new Response(code, meldung, kopf, body, zuletzt);
        }
    }
}
