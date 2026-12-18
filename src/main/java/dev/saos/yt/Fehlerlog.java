package dev.saos.yt;

import android.content.Context;
import android.content.Intent;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.PrintWriter;
import java.io.RandomAccessFile;
import java.io.StringWriter;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Fehlerlog: eine Textdatei files/fehlerlog.txt (per USB unter Android/data/dev.saos.yt/files sichtbar), höchstens
 * MAX Bytes; wird sie größer, fliegt die ältere Hälfte raus. Quellen: JS-Fehler der Seite und Fehlermeldungen von
 * app.js (vorher.js/phone.js → cmd „fehler“), Downloads (Laden, mit Stacktrace), Absturz der App, Absturz des Renderers.
 * Ansehen, teilen, leeren über das Menü in phone.js.
 */
final class Fehlerlog {
    private static final long MAX = 256L << 10;
    private static final SimpleDateFormat ZEIT = new SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.ROOT);
    private static String letzte = "";
    private static long letzteZeit;

    private Fehlerlog() { }

    static File datei(Context c) {
        File d = c.getExternalFilesDir(null);
        return new File(d != null ? d : c.getFilesDir(), "fehlerlog.txt");
    }

    static synchronized void schreiben(Context c, String quelle, String text) {
        if (c == null || text == null || text.isEmpty()) return;
        long jetzt = System.currentTimeMillis();
        String kern = quelle + "|" + text;
        if (kern.equals(letzte) && jetzt - letzteZeit < 10000) return;      // gleiche Meldung im Takt: einmal reicht
        letzte = kern; letzteZeit = jetzt;
        String zeile = ZEIT.format(new Date(jetzt)) + "  [" + quelle + "]  " + text.trim() + "\n";
        File f = datei(c);
        try {
            if (f.length() > MAX) kuerzen(f);
            try (FileOutputStream o = new FileOutputStream(f, true)) { o.write(zeile.getBytes(StandardCharsets.UTF_8)); }
        } catch (IOException ignored) { }
    }

    static void ausnahme(Context c, String quelle, String wobei, Throwable t) {
        StringWriter s = new StringWriter();
        t.printStackTrace(new PrintWriter(s));
        String spur = s.toString().replace("\t", "");
        if (spur.length() > 4000) spur = spur.substring(0, 4000) + "\n  …";
        schreiben(c, quelle, wobei + ": " + spur.replace("\n", "\n    "));
    }

    /** Ältere Hälfte weg, ab der nächsten ganzen Zeile. */
    private static void kuerzen(File f) throws IOException {
        byte[] rest;
        try (RandomAccessFile r = new RandomAccessFile(f, "r")) {
            long ab = r.length() / 2;
            r.seek(ab);
            rest = new byte[(int) (r.length() - ab)];
            r.readFully(rest);
        }
        int i = 0;
        while (i < rest.length && rest[i] != '\n') i++;
        try (FileOutputStream o = new FileOutputStream(f, false)) { o.write(rest, Math.min(rest.length, i + 1), Math.max(0, rest.length - i - 1)); }
    }

    static synchronized String lesen(Context c) {
        File f = datei(c);
        if (!f.exists()) return "";
        try (java.io.FileInputStream in = new java.io.FileInputStream(f)) { return Lokal.alles(in); }
        catch (IOException e) { return ""; }
    }

    static synchronized void leeren(Context c) {
        //noinspection ResultOfMethodCallIgnored
        datei(c).delete();
    }

    static void teilen(Context c) {
        String text = lesen(c);
        if (text.length() > 100000) text = text.substring(text.length() - 100000);
        Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain")
                .putExtra(Intent.EXTRA_SUBJECT, "SAOS YT fehlerlog").putExtra(Intent.EXTRA_TEXT, text.isEmpty() ? "(leer)" : text);
        c.startActivity(Intent.createChooser(i, "fehlerlog teilen"));
    }

    /** App-Absturz: erst ins Log, dann wie gewohnt weiter (System beendet die App). */
    static void abstuerzeFangen(Context c) {
        Thread.UncaughtExceptionHandler alt = Thread.getDefaultUncaughtExceptionHandler();
        if (alt instanceof Fanger) return;
        Thread.setDefaultUncaughtExceptionHandler(new Fanger(c.getApplicationContext(), alt));
    }

    private static final class Fanger implements Thread.UncaughtExceptionHandler {
        private final Context c;
        private final Thread.UncaughtExceptionHandler alt;
        Fanger(Context c, Thread.UncaughtExceptionHandler alt) { this.c = c; this.alt = alt; }
        @Override public void uncaughtException(Thread t, Throwable e) {
            try { ausnahme(c, "absturz", "thread " + t.getName(), e); } catch (Throwable ignored) { }
            if (alt != null) alt.uncaughtException(t, e);
        }
    }
}
