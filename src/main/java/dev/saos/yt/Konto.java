package dev.saos.yt;

import android.app.Activity;
import android.content.Intent;
import android.content.IntentSender;

import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.Scope;

import org.json.JSONObject;

import java.util.Collections;

/**
 * Kurzer YouTube-Zugang für den Sync-Knopf: Die Google-Play-Dienste fragen nach dem Konto (beim ersten Mal mit
 * Zustimmung) und geben ein Zugangs-Token zurück, das etwa eine Stunde gilt. Es geht nur an listen.js und wird
 * nirgends gespeichert. Voraussetzung: OAuth-Client vom Typ Android in der Google Cloud mit Paket dev.saos.yt
 * und dem SHA-1 des Signierschlüssels, YouTube Data API v3 eingeschaltet.
 */
final class Konto {
    static final int ANFRAGE = 4711;
    private static final Scope YOUTUBE = new Scope("https://www.googleapis.com/auth/youtube");

    private Konto() { }

    static void token(Activity a) {
        AuthorizationRequest anfrage = AuthorizationRequest.builder()
                .setRequestedScopes(Collections.singletonList(YOUTUBE)).build();
        Identity.getAuthorizationClient(a).authorize(anfrage)
                .addOnSuccessListener(r -> {
                    if (r.hasResolution() && r.getPendingIntent() != null) {
                        try {
                            a.startIntentSenderForResult(r.getPendingIntent().getIntentSender(), ANFRAGE, null, 0, 0, 0);
                        } catch (IntentSender.SendIntentException e) { melden(null, e.getMessage()); }
                    } else melden(r.getAccessToken(), "kein token");
                })
                .addOnFailureListener(e -> melden(null, e.getMessage()));
    }

    static void zurueck(Activity a, int ergebnis, Intent daten) {
        // Auch bei „abgebrochen“ steckt oft der echte Grund im Intent (z. B. 10 = OAuth-Client fehlt/passt nicht)
        if (daten == null) { melden(null, "abgebrochen (ohne grund)"); return; }
        try {
            AuthorizationResult r = Identity.getAuthorizationClient(a).getAuthorizationResultFromIntent(daten);
            melden(r.getAccessToken(), ergebnis == Activity.RESULT_OK ? "kein token" : "abgebrochen");
        } catch (com.google.android.gms.common.api.ApiException e) {
            int c = e.getStatusCode();
            melden(null, c == 10 ? "10: OAuth-Client fehlt oder SHA-1/Paket passen nicht"
                    : c == 16 ? "16: abgebrochen" : c + ": " + e.getMessage());
        } catch (Exception e) { melden(null, e.getMessage()); }
    }

    private static void melden(String token, String fehler) {
        if (token == null && fehler != null) Fehlerlog.schreiben(MainActivity.jetzt, "sync", fehler);
        try {
            JSONObject o = new JSONObject().put("sync", true);
            if (token != null) o.put("token", token);
            else o.put("fehler", fehler == null ? "unbekannt" : fehler);
            MainActivity.anSeite(o);
        } catch (Exception ignored) { }
    }
}
