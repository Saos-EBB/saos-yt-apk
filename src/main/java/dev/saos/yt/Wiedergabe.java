package dev.saos.yt;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.drawable.Icon;
import android.media.AudioAttributes;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

import org.json.JSONObject;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Läuft im Vordergrund, solange gespielt wird: hält die App am Leben (Bildschirm aus, andere App offen),
 * zeigt Titel + Tasten in der Benachrichtigung und nimmt Medientasten an (Kopfhörer, Bluetooth, Sperrbildschirm).
 * Die Tasten gehen über MainActivity.medien an die Handler, die app.js per navigator.mediaSession setzt.
 * ● stamp entspricht Meta+F1 am Desktop (Timestamp öffnen/schließen).
 */
public class Wiedergabe extends Service {
    // eigener Kanal mit normaler Wichtigkeit (ohne Ton): „lautlose“ Benachrichtigungen blendet Samsung am Sperrbildschirm aus
    private static final String KANAL = "wiedergabe2";
    private static final int NR = 1;
    private static Wiedergabe es;
    private static boolean spielt;
    private static String titel = "", kanal = "", id = "";
    private static long pos, len;                           // ms; pos gilt ab dem Zeitpunkt der Meldung
    private static String bildId = "";
    private static Bitmap bild;

    private MediaSession sitzung;
    private PowerManager.WakeLock wach;
    private WifiManager.WifiLock wlan;
    private boolean vorne, gestartet;

    /** Stand von phone.js (alle 0,5 s, nur bei Änderung). Startet den Dienst beim ersten Abspielen. */
    static void zustand(Context c, boolean s, String t, String k, String v, double p, double l) {
        spielt = s; titel = t; kanal = k; id = v; pos = (long) (p * 1000); len = (long) (l * 1000);
        if (es != null) es.zeigen();
        else if (s) c.startForegroundService(new Intent(c, Wiedergabe.class));
    }

    @Override
    public void onCreate() {
        super.onCreate();
        es = this;
        NotificationManager nm = getSystemService(NotificationManager.class);
        nm.deleteNotificationChannel("wiedergabe");
        NotificationChannel ch = new NotificationChannel(KANAL, "Wiedergabe", NotificationManager.IMPORTANCE_DEFAULT);
        ch.setShowBadge(false);
        ch.setSound(null, null);
        ch.enableVibration(false);
        ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(ch);
        wach = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "saosyt:wiedergabe");
        wlan = ((WifiManager) getApplicationContext().getSystemService(WIFI_SERVICE)).createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "saosyt:wlan");
        sitzung = new MediaSession(this, "SAOS YT");
        // Ab Android 8 eigentlich Standard; ältere Hersteller-Oberflächen (Samsung One UI 1 / Android 9, Musik-Steuerung
        // am Sperrbildschirm) lesen die Flags aber noch aus. Schadet nicht, ist nur veraltet.
        sitzung.setFlags(MediaSession.FLAG_HANDLES_MEDIA_BUTTONS | MediaSession.FLAG_HANDLES_TRANSPORT_CONTROLS);
        // als lokale Musik-Wiedergabe ausweisen (Lautstärketasten, Sperrbildschirm erkennt „Medien“)
        sitzung.setPlaybackToLocal(new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());
        // Tipp auf die Musik-Steuerung am Sperrbildschirm öffnet die App
        sitzung.setSessionActivity(PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class)
                .setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE));
        sitzung.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { MainActivity.medien("play"); }
            @Override public void onPause() { MainActivity.medien("pause"); }
            @Override public void onSkipToNext() { MainActivity.medien("nexttrack"); }
            @Override public void onSkipToPrevious() { MainActivity.medien("previoustrack"); }
            @Override public void onStop() { MainActivity.medien("stop"); }
            @Override public void onSeekTo(long ms) { MainActivity.spulen(ms / 1000.0); }
            @Override public void onCustomAction(String a, android.os.Bundle b) { if ("stamp".equals(a)) stamp(); }
        });
        sitzung.setActive(true);
    }

    @Override
    public int onStartCommand(Intent i, int flags, int startId) {
        String a = i == null ? null : i.getAction();
        if ("stamp".equals(a)) stamp();
        else if (a != null) MainActivity.medien(a);
        zeigen();
        return START_NOT_STICKY;
    }

    private static void stamp() {
        try { MainActivity.anSeite(new JSONObject().put("mark", true)); } catch (Exception ignored) { }
    }

    /** Cover (YouTube-Vorschaubild) im Hintergrund holen; danach Benachrichtigung neu zeigen. */
    private void coverHolen() {
        if (id.equals(bildId) || id.isEmpty()) return;
        final String v = id;
        bildId = v; bild = null;
        new Thread(() -> {
            Bitmap b = null;
            try {
                HttpURLConnection c = (HttpURLConnection) new URL("https://i.ytimg.com/vi/" + v + "/hqdefault.jpg").openConnection();
                c.setConnectTimeout(5000); c.setReadTimeout(8000);
                try (InputStream in = c.getInputStream()) { b = BitmapFactory.decodeStream(in); }
                c.disconnect();
                if (b != null) {                                     // 4:3 mit Balken → quadratische Mitte
                    int k = Math.min(b.getWidth(), b.getHeight() * 3 / 4);
                    b = Bitmap.createBitmap(b, (b.getWidth() - k) / 2, (b.getHeight() - k) / 2, k, k);
                }
            } catch (Exception ignored) { }
            final Bitmap fertig = b;
            new android.os.Handler(android.os.Looper.getMainLooper()).post(() -> {
                if (!v.equals(bildId) || es == null) return;
                bild = fertig; es.zeigen();
            });
        }).start();
    }

    private void zeigen() {
        coverHolen();
        MediaMetadata.Builder md = new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, titel)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, kanal)
                .putLong(MediaMetadata.METADATA_KEY_DURATION, len);
        if (bild != null) md.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, bild);
        sitzung.setMetadata(md.build());
        sitzung.setPlaybackState(new PlaybackState.Builder()
                .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE
                        | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS | PlaybackState.ACTION_STOP
                        | PlaybackState.ACTION_SEEK_TO)
                .addCustomAction("stamp", "timestamp", R.drawable.ic_stamp)
                .setState(spielt ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED, pos, spielt ? 1f : 0f)
                .build());

        PendingIntent oeffnen = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class)
                .setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE);
        Notification n = new Notification.Builder(this, KANAL)
                .setSmallIcon(R.drawable.ic_note)
                .setContentTitle(titel.isEmpty() ? "SAOS YT" : titel)
                .setContentText(kanal)
                .setLargeIcon(bild)
                .setCategory(Notification.CATEGORY_TRANSPORT)
                .setContentIntent(oeffnen)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setOngoing(spielt)
                .setShowWhen(false)
                .addAction(taste(R.drawable.ic_prev, "zurück", "previoustrack"))
                .addAction(spielt ? taste(R.drawable.ic_pause, "pause", "pause") : taste(R.drawable.ic_play, "play", "play"))
                .addAction(taste(R.drawable.ic_next, "weiter", "nexttrack"))
                .addAction(taste(R.drawable.ic_stamp, "timestamp", "stamp"))
                .setStyle(new Notification.MediaStyle().setMediaSession(sitzung.getSessionToken()).setShowActionsInCompactView(0, 1, 2))
                .build();

        // startForegroundService verlangt startForeground binnen 5 s, auch wenn inzwischen Pause ist
        if (spielt || !gestartet) {
            gestartet = true;
            if (Build.VERSION.SDK_INT >= 29) startForeground(NR, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            else startForeground(NR, n);
            vorne = true;
        }
        if (spielt) {
            if (!wach.isHeld()) wach.acquire();
            if (!wlan.isHeld()) wlan.acquire();
        } else {
            // Pause: Benachrichtigung bleibt, lässt sich aber wegwischen; Sperren lösen
            if (vorne) { stopForeground(STOP_FOREGROUND_DETACH); vorne = false; }
            getSystemService(NotificationManager.class).notify(NR, n);
            if (wach.isHeld()) wach.release();
            if (wlan.isHeld()) wlan.release();
        }
    }

    private Notification.Action taste(int icon, String text, String aktion) {
        PendingIntent p = PendingIntent.getService(this, aktion.hashCode(), new Intent(this, Wiedergabe.class).setAction(aktion),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        return new Notification.Action.Builder(Icon.createWithResource(this, icon), text, p).build();
    }

    @Override
    public void onDestroy() {
        es = null;
        if (wach.isHeld()) wach.release();
        if (wlan.isHeld()) wlan.release();
        sitzung.release();
        stopForeground(STOP_FOREGROUND_REMOVE);
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent i) { return null; }
}
