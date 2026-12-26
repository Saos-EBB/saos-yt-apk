package dev.saos.yt;

import android.Manifest;
import android.app.Activity;
import android.app.PictureInPictureParams;
import android.app.SearchManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.media.AudioDeviceCallback;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.util.Rational;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.CookieManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.UserAgentMetadata;
import androidx.webkit.WebSettingsCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.Set;

/**
 * Ein WebView auf youtube.com/robots.txt, darin app.js der Desktop-Kachel (wie die Erweiterung, nicht als Userscript)
 * und die Handy-Schicht phone.js. Die Rolle von bruecke.js/bg.js/saos-bass-host übernimmt diese Klasse:
 * Downloads (Laden), Hinweise, Kopfhörer, Medientasten (Wiedergabe). Bass macht vorher.js direkt in WebAudio.
 */
public class MainActivity extends Activity {
    static final String START = "https://www.youtube.com/robots.txt";
    static final Set<String> HERKUNFT = Collections.singleton("https://www.youtube.com");
    // Desktop-Kennung: mit Android-Kennung leitet YouTube auf m.youtube.com um (andere Herkunft, keine Seitendaten)
    static final String UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36";

    static MainActivity jetzt;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private WebView web;
    private JavaScriptReplyProxy antwort;
    private Boolean kopfhoerer;
    private AudioManager audio;
    private boolean video;          // läuft gerade ein Video (phone.js meldet „video“): Drehen + Bild-im-Bild frei

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        jetzt = this;
        Fehlerlog.abstuerzeFangen(this);
        audio = getSystemService(AudioManager.class);
        web = new SaosWebView(this);
        web.setBackgroundColor(Color.parseColor("#0b0b0d"));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);   // sonst bleibt der graue Überscroll-Schein am Rand stehen
        setContentView(web);
        einrichten();
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1);
        audio.registerAudioDeviceCallback(geraete, ui);
        if (b != null) web.restoreState(b); else sucheMerken(getIntent());
        if (web.getUrl() == null) web.loadUrl(START);
    }

    // ---------- Spielen auf Zuruf einer anderen App (MEDIA_PLAY_FROM_SEARCH) ----------
    private String suche;           // wartet, bis die Seite „hallo“ sagt

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        sucheMerken(i);
        if (suche == null) return;
        if ("/robots.txt".equals(Uri.parse(String.valueOf(web.getUrl())).getPath())) sucheAbgeben();
        else web.loadUrl(START);    // Anmeldung oder Captcha offen: zurück zur Oberfläche, die meldet sich mit „hallo“
    }

    private void sucheMerken(Intent i) {
        if (!MediaStore.INTENT_ACTION_MEDIA_PLAY_FROM_SEARCH.equals(i.getAction())) return;
        String q = i.getStringExtra(SearchManager.QUERY);
        if (q != null && !q.trim().isEmpty()) suche = q.trim().substring(0, Math.min(200, q.trim().length()));
    }

    private void sucheAbgeben() {
        String q = suche;
        if (q == null) return;
        web.evaluateJavascript("!!(window.saosPhone && saosPhone.sucheSpielen && (saosPhone.sucheSpielen(" + JSONObject.quote(q) + "), true))",
                r -> { if ("true".equals(r) && q.equals(suche)) suche = null; });
    }

    private void einrichten() {
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setUserAgentString(UA);
        s.setTextZoom(100);
        s.setSupportZoom(false);
        s.setLoadWithOverviewMode(false);
        s.setUseWideViewPort(false);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);
        // Google-Cookie-Hinweis („Bevor Sie zu YouTube weitergehen“) vorab beantworten: „alle ablehnen“ (SOCS=CAI).
        // Sonst liegt der Dialog unsichtbar im /watch-iframe und YouTube pausiert den Player alle 100 ms → Aussetzer beim Streamen.
        String kekse = CookieManager.getInstance().getCookie("https://www.youtube.com");
        if (kekse == null || !kekse.contains("SOCS="))
            CookieManager.getInstance().setCookie("https://www.youtube.com", "SOCS=CAI; Domain=.youtube.com; Path=/; Max-Age=34560000; Secure; SameSite=Lax");
        web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);

        if (WebViewFeature.isFeatureSupported(WebViewFeature.USER_AGENT_METADATA)) {
            UserAgentMetadata alt = WebSettingsCompat.getUserAgentMetadata(s);
            WebSettingsCompat.setUserAgentMetadata(s, new UserAgentMetadata.Builder(alt)
                    .setPlatform("Linux").setPlatformVersion("").setModel("").setMobile(false)
                    .setArchitecture("x86").setBitness(64).build());
        }
        // X-Requested-With würde die App-Kennung an jede Seite schicken
        if (WebViewFeature.isFeatureSupported(WebViewFeature.REQUESTED_WITH_HEADER_ALLOW_LIST))
            WebSettingsCompat.setRequestedWithHeaderOriginAllowList(s, Collections.emptySet());

        WebViewCompat.addWebMessageListener(web, "saosNativ", HERKUNFT, (view, msg, herkunft, hauptFrame, proxy) -> {
            if (!hauptFrame || msg.getData() == null) return;
            antwort = proxy;
            vonSeite(msg.getData());
        });
        WebViewCompat.addDocumentStartJavaScript(web, skript(), HERKUNFT);

        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                String h = r.getUrl().getHost();
                if (h != null && (h.endsWith("youtube.com") || h.endsWith("google.com") || h.endsWith("google.at")
                        || h.endsWith("gstatic.com") || h.endsWith("youtube-nocookie.com"))) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (Exception ignored) { }
                return true;
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (!"www.youtube.com".equals(u.getHost()) || u.getPath() == null || !u.getPath().startsWith("/__saos/")) return null;
                return Lokal.antwort(MainActivity.this, u.getPath().substring(8), r.getRequestHeaders());
            }

            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                Fehlerlog.schreiben(MainActivity.this, "renderer", d.didCrash() ? "webview-renderer abgestürzt, seite neu geladen"
                        : "webview-renderer vom system beendet (speicher), seite neu geladen");
                recreate();          // Renderer abgestürzt oder vom System beendet: Seite neu, Queue liegt in localStorage
                return true;
            }
        });
    }

    /**
     * Player-iframes (/watch in robots.txt): werbefrei.js. Hauptfenster robots.txt: vorher.js bei document_start,
     * app.js + phone.js bei DOMContentLoaded. Alle anderen YouTube-Seiten bleiben unberührt.
     */
    private String skript() {
        String css = lesen("yt-skin/app.css") + "\n" + lesen("phone/phone.css");
        return "(() => {\n"
                + "let imPlayer = false;\n"
                + "try { imPlayer = window.top !== window && location.pathname === '/watch' && window.top.location.pathname === '/robots.txt'; } catch {}\n"
                + "if (imPlayer) {\n" + lesen("phone/werbefrei.js") + "\nreturn;\n}\n"
                + "if (window.top !== window || location.pathname !== '/robots.txt') return;\n"
                + lesen("phone/vorher.js") + "\n"
                + lesen("phone/listen.js") + "\n"
                + "const los = () => {\n"
                + "  const d = document.documentElement.dataset; d.saosYtExt = '1'; d.saosYtLokal = 'https://www.youtube.com/__saos/';\n"
                + "  const st = document.createElement('style'); st.textContent = " + JSONObject.quote(css) + "; document.head.append(st);\n"
                + lesen("yt-skin/app.js") + "\n"
                + lesen("phone/haptik.js") + "\n"
                + lesen("phone/phone.js") + "\n"
                + "};\n"
                + "if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', los, { once: true }); else los();\n"
                + "})();";
    }

    String lesen(String pfad) {
        try (InputStream in = getAssets().open(pfad)) {
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] b = new byte[65536];
            for (int n; (n = in.read(b)) > 0; ) o.write(b, 0, n);
            return o.toString(StandardCharsets.UTF_8.name());
        } catch (IOException e) {
            throw new IllegalStateException("Asset fehlt: " + pfad, e);
        }
    }

    // ---------- Seite → App ----------
    private void vonSeite(String daten) {
        try {
            JSONObject m = new JSONObject(daten);
            switch (m.optString("cmd")) {
                case "hallo":
                    kopfhoerer = null;
                    geraeteMelden();
                    sucheAbgeben();
                    break;
                case "laden":
                    Laden.starten(getApplicationContext(), m.optString("text"));
                    break;
                case "cache":
                    Laden.vorhalten(getApplicationContext(), m.optString("text"));
                    break;
                case "notiz":
                    Toast.makeText(this, m.optString("text"), m.optString("text").length() > 30 ? Toast.LENGTH_LONG : Toast.LENGTH_SHORT).show();
                    break;
                case "sync":
                    Konto.token(this);
                    break;
                case "videocache":
                    Laden.vorhaltenVideo(getApplicationContext(), m.optString("text"));
                    break;
                case "video":
                    videoSetzen(m.optBoolean("an"), m.optBoolean("quer"));
                    break;
                case "pip":
                    if (video) enterPictureInPictureMode(pipDaten());
                    break;
                case "fehler":
                    Fehlerlog.schreiben(this, m.optString("quelle", "js"), m.optString("text"));
                    break;
                case "fehlerlog":
                    anSeite(new JSONObject().put("fehlerlog", Fehlerlog.lesen(this)));
                    break;
                case "fehlerlogleeren":
                    Fehlerlog.leeren(this);
                    anSeite(new JSONObject().put("fehlerlog", ""));
                    break;
                case "fehlerlogteilen":
                    Fehlerlog.teilen(this);
                    break;
                case "haptik":
                    Haptik.spueren(web, m.optString("art"), m.optDouble("s", 0.5));
                    break;
                case "zustand":
                    Wiedergabe.zustand(this, m.optBoolean("spielt"), m.optString("titel"), m.optString("kanal"),
                            m.optString("id"), m.optDouble("pos", 0), m.optDouble("len", 0));
                    break;
            }
        } catch (Exception ignored) { }
    }

    @Override
    protected void onActivityResult(int code, int ergebnis, Intent daten) {
        super.onActivityResult(code, ergebnis, daten);
        if (code == Konto.ANFRAGE) Konto.zurueck(this, ergebnis, daten);
    }

    // ---------- App → Seite ----------
    static void anSeite(JSONObject o) {
        MainActivity a = jetzt;
        if (a == null) return;
        a.ui.post(() -> { if (a.antwort != null) a.antwort.postMessage(o.toString()); });
    }

    static void spulen(double s) {
        MainActivity a = jetzt;
        if (a == null) return;
        a.ui.post(() -> a.web.evaluateJavascript("window.saosYtApi && saosYtApi.spulen(saosYtApi.zustand().queue[saosYtApi.zustand().ix].von + " + s + ")", null));
    }

    static void medien(String aktion) {
        MainActivity a = jetzt;
        if (a == null) return;
        a.ui.post(() -> a.web.evaluateJavascript("window.saosPhone && saosPhone.medien(" + JSONObject.quote(aktion) + ")", null));
    }

    // ---------- Videomodus ----------
    // Solange ein Video läuft: Handy quer = Vollbild (Leisten weg), Home/Wischen = Bild im Bild.
    // Vollbild-Knopf (quer): Querformat erzwingen, bis er wieder gedrückt wird oder das Video endet.
    private void videoSetzen(boolean an, boolean quer) {
        video = an;
        setRequestedOrientation(an && quer ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                : an ? ActivityInfo.SCREEN_ORIENTATION_FULL_USER : ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
        if (Build.VERSION.SDK_INT >= 26) setPictureInPictureParams(pipDaten());
        leisten();
    }

    private PictureInPictureParams pipDaten() {
        PictureInPictureParams.Builder b = new PictureInPictureParams.Builder().setAspectRatio(new Rational(16, 9));
        if (Build.VERSION.SDK_INT >= 31) b.setAutoEnterEnabled(video).setSeamlessResizeEnabled(true);
        return b.build();
    }

    private void leisten() {
        boolean voll = video && getResources().getConfiguration().orientation == Configuration.ORIENTATION_LANDSCAPE;
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController w = getWindow().getInsetsController();
            if (w == null) return;
            if (voll) {
                w.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                w.hide(WindowInsets.Type.systemBars());
            } else w.show(WindowInsets.Type.systemBars());
        } else {
            //noinspection deprecation
            getWindow().getDecorView().setSystemUiVisibility(voll ? View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION : 0);   // Bild auch unter die Leisten
        }
    }

    @Override
    public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        leisten();
    }

    @Override
    protected void onUserLeaveHint() {
        super.onUserLeaveHint();
        if (video && Build.VERSION.SDK_INT < 31) enterPictureInPictureMode(pipDaten());
    }

    @Override
    public void onPictureInPictureModeChanged(boolean pip, Configuration c) {
        super.onPictureInPictureModeChanged(pip, c);
        try { anSeite(new JSONObject().put("pip", pip)); } catch (Exception ignored) { }
    }

    // Kopfhörer raus/rein (Klinke, USB, Bluetooth): app.js pausiert bzw. spielt weiter (kopfhoererWechsel)
    private final AudioDeviceCallback geraete = new AudioDeviceCallback() {
        @Override public void onAudioDevicesAdded(AudioDeviceInfo[] d) { geraeteMelden(); }
        @Override public void onAudioDevicesRemoved(AudioDeviceInfo[] d) { geraeteMelden(); }
    };

    private void geraeteMelden() {
        boolean drin = false;
        for (AudioDeviceInfo d : audio.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
            int t = d.getType();
            if (t == AudioDeviceInfo.TYPE_WIRED_HEADPHONES || t == AudioDeviceInfo.TYPE_WIRED_HEADSET
                    || t == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP || t == AudioDeviceInfo.TYPE_USB_HEADSET) drin = true;
        }
        if (kopfhoerer != null && kopfhoerer == drin) return;
        kopfhoerer = drin;
        try { anSeite(new JSONObject().put("kopfhoerer", drin)); } catch (Exception ignored) { }
    }

    // ---------- Lebenszyklus ----------
    // Zurück: auf normalen YouTube-Seiten (Anmeldung, Captcha) zurück zu SAOS YT, sonst App in den Hintergrund
    // statt beenden, damit die Musik weiterläuft.
    @Override
    public void onBackPressed() {
        Uri u = Uri.parse(String.valueOf(web.getUrl()));
        if ("/robots.txt".equals(u.getPath()))   // erst Menüs/Player/Felder schließen (phone.js), sonst Hintergrund
            web.evaluateJavascript("!!(window.saosPhone && saosPhone.zurueck && saosPhone.zurueck())", r -> { if (!"true".equals(r)) moveTaskToBack(true); });
        else if (web.canGoBack()) web.goBack();
        else web.loadUrl(START);
    }

    @Override
    protected void onSaveInstanceState(Bundle b) {
        super.onSaveInstanceState(b);
        web.saveState(b);
    }

    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
        // bewusst kein web.onPause(): das würde die Wiedergabe anhalten
    }

    @Override
    protected void onDestroy() {
        audio.unregisterAudioDeviceCallback(geraete);
        if (jetzt == this) jetzt = null;
        stopService(new Intent(this, Wiedergabe.class));
        web.destroy();
        super.onDestroy();
    }

    /** Meldet sich immer als sichtbar: sonst pausiert Chromium Videos und bremst Timer, sobald der Bildschirm aus ist. */
    static class SaosWebView extends WebView {
        SaosWebView(Context c) { super(c); }

        @Override
        protected void onWindowVisibilityChanged(int sichtbar) {
            super.onWindowVisibilityChanged(View.VISIBLE);
        }
    }
}
