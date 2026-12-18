package dev.saos.yt;

import android.content.ContentResolver;
import android.content.Context;
import android.media.AudioAttributes;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.SystemClock;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.provider.Settings;
import android.view.HapticFeedbackConstants;
import android.view.View;

/**
 * Haptik für den Steuerring (phone/haptik.js schickt {cmd:"haptik", art, s}).
 * Ziel: wie das iOS-Auswahlrad – kurze, trockene Klicks, nie Brummen. Deshalb:
 *   API 30+ mit Primitiven (TICK/LOW_TICK/CLICK) und Stärke pro Ereignis, sonst vordefinierte TICK/CLICK-Effekte,
 *   API 28 über View.performHapticFeedback. Taktbegrenzung macht die Seite (haptik.js), hier nur ausführen.
 * Vibrieren läuft auf einem eigenen Faden, damit der UI-Faden (Ring zeichnen) nie wartet.
 * Die System-Einstellung „Vibration bei Berührung“ gilt: aus = nichts.
 */
final class Haptik {
    // Ereignisse (Reihenfolge = Index im Effekt-Speicher)
    private static final String[] ARTEN = { "raste", "zeit", "rasten", "anschlag", "reiter", "modus", "ok", "lang", "tipp" };
    private static final int STUFEN = 8;    // Stärke 0..1 auf 8 Stufen, damit Effekte einmal gebaut und wiederverwendet werden

    private static Handler faden;
    private static Vibrator vib;
    private static ContentResolver cr;
    private static boolean primitive, tiefTick;
    private static Object attr;                    // VibrationAttributes (33+) oder AudioAttributes
    private static VibrationEffect[] speicher;
    private static boolean einstellungAn = true;
    private static long einstellungZeit = 0;

    private Haptik() { }

    static void spueren(View v, String art, double s) {
        int i = index(art);
        if (i < 0) return;
        if (faden == null) starten(v.getContext().getApplicationContext());
        float st = (float) Math.max(0, Math.min(1, s));
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || vib == null || !vib.hasVibrator()) {
            // API 28: einfache System-Rückmeldung am View (achtet selbst auf die Einstellung)
            int k = switch (art) {
                case "raste", "zeit", "rasten", "tipp" -> HapticFeedbackConstants.CLOCK_TICK;
                case "anschlag", "lang" -> HapticFeedbackConstants.LONG_PRESS;
                default -> HapticFeedbackConstants.VIRTUAL_KEY;
            };
            v.performHapticFeedback(k);
            return;
        }
        faden.post(() -> ausfuehren(i, st));
    }

    private static int index(String art) {
        for (int i = 0; i < ARTEN.length; i++) if (ARTEN[i].equals(art)) return i;
        return -1;
    }

    private static synchronized void starten(Context c) {
        if (faden != null) return;
        HandlerThread t = new HandlerThread("haptik");
        t.start();
        faden = new Handler(t.getLooper());
        cr = c.getContentResolver();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            VibratorManager vm = c.getSystemService(VibratorManager.class);
            vib = vm != null ? vm.getDefaultVibrator() : null;
        } else vib = c.getSystemService(Vibrator.class);
        if (vib != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            primitive = vib.areAllPrimitivesSupported(VibrationEffect.Composition.PRIMITIVE_TICK, VibrationEffect.Composition.PRIMITIVE_CLICK);
            tiefTick = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
                    && vib.areAllPrimitivesSupported(VibrationEffect.Composition.PRIMITIVE_LOW_TICK);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU)
            attr = VibrationAttributes.createForUsage(VibrationAttributes.USAGE_TOUCH);
        else
            attr = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();
        speicher = new VibrationEffect[ARTEN.length * STUFEN];
    }

    // läuft auf dem Haptik-Faden
    private static void ausfuehren(int i, float s) {
        long t = SystemClock.uptimeMillis();
        if (t - einstellungZeit > 3000) {
            einstellungZeit = t;
            einstellungAn = Settings.System.getInt(cr, Settings.System.HAPTIC_FEEDBACK_ENABLED, 1) != 0;
        }
        if (!einstellungAn) return;
        int stufe = Math.min(STUFEN - 1, Math.round(s * (STUFEN - 1)));
        int k = i * STUFEN + stufe;
        VibrationEffect e = speicher[k];
        if (e == null) e = speicher[k] = bauen(ARTEN[i], stufe / (float) (STUFEN - 1));
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) vib.vibrate(e, (VibrationAttributes) attr);
            else vib.vibrate(e, (AudioAttributes) attr);
        } catch (Exception ignored) { }
    }

    /**
     * Charakter der Ereignisse (s = Deutlichkeit: 1 = langsam/bewusst, 0 = schneller Schwung):
     *   raste    leichter, trockener Tick; langsam kräftiger, im Schwung zarter
     *   zeit     Zeit-Rad: noch weicher (LOW_TICK), eigener Charakter
     *   rasten   Einrasten nach dem Auslaufen: sanftes Absetzen
     *   anschlag Listenende: fester „Bump“
     *   reiter   Reiterwechsel am Listenende: Klick + kleiner Nachtick (deutlich anders als Raste)
     *   modus    Modus wechseln: Klick
     *   ok       GO / speichern: Tick, dann kräftiger Klick (Bestätigung)
     *   lang     langes Drücken (Menü): mittlerer Klick
     *   tipp     sonstige kleine Rückmeldung
     */
    private static VibrationEffect bauen(String art, float s) {
        if (primitive && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            final int TICK = VibrationEffect.Composition.PRIMITIVE_TICK, KLICK = VibrationEffect.Composition.PRIMITIVE_CLICK;
            final int TIEF = tiefTick ? VibrationEffect.Composition.PRIMITIVE_LOW_TICK : TICK;
            final float tiefFaktor = tiefTick ? 1f : 0.6f;       // ohne LOW_TICK: normaler Tick, dafür leiser
            VibrationEffect.Composition c = VibrationEffect.startComposition();
            switch (art) {
                case "raste" -> c.addPrimitive(TICK, 0.32f + 0.43f * s);
                case "zeit" -> c.addPrimitive(TIEF, (0.45f + 0.4f * s) * tiefFaktor);
                case "rasten" -> c.addPrimitive(TIEF, 0.5f * tiefFaktor);
                case "anschlag" -> c.addPrimitive(KLICK, 0.85f);
                case "reiter" -> c.addPrimitive(KLICK, 0.55f).addPrimitive(TICK, 0.4f, 45);
                case "modus" -> c.addPrimitive(KLICK, 0.6f);
                case "ok" -> c.addPrimitive(TICK, 0.5f).addPrimitive(KLICK, 0.9f, 70);
                case "lang" -> c.addPrimitive(KLICK, 0.7f);
                default -> c.addPrimitive(TICK, 0.6f);
            }
            return c.compose();
        }
        int id = switch (art) {
            case "raste", "zeit", "rasten", "tipp" -> VibrationEffect.EFFECT_TICK;
            case "anschlag" -> VibrationEffect.EFFECT_HEAVY_CLICK;
            case "ok" -> VibrationEffect.EFFECT_DOUBLE_CLICK;
            default -> VibrationEffect.EFFECT_CLICK;
        };
        return VibrationEffect.createPredefined(id);
    }
}
