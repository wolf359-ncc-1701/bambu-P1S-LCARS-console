package com.wolf359.lcarsteam;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.view.View;
import android.view.WindowManager;
import android.webkit.*;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.*;

/** Self-contained console. Static files and a tiny command bridge are the
 * entire WebView interface. Connections, node keys and configuration live
 * outside the document origin. Never open a URL supplied by a caller. */
public final class Console extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/index.html";
    private static final String POLICY = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
            + "connect-src 'self'; font-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; "
            + "base-uri 'none'; form-action 'none'; object-src 'none'; frame-src 'none'; frame-ancestors 'none'";
    private final ThreadPoolExecutor jobs = new ThreadPoolExecutor(0, 4, 12, TimeUnit.SECONDS,
            new SynchronousQueue<>());
    private WebView view;
    private volatile boolean foreground;
    private volatile int epoch;

    @SuppressLint({"SetJavaScriptEnabled","AddJavascriptInterface"})
    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        Link.open(this);
        view = new WebView(this);
        view.setBackgroundColor(Color.BLACK);
        setContentView(view);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams attributes = getWindow().getAttributes();
            attributes.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(attributes);
        }
        fullscreen();
        WebView.setWebContentsDebuggingEnabled(false);
        WebSettings settings = view.getSettings();
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setGeolocationEnabled(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setDomStorageEnabled(true);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        settings.setJavaScriptEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(true);
        view.setOnLongClickListener(v -> true);
        view.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                Uri uri = req.getUrl();
                String path = uri.getPath();
                if ("GET".equals(req.getMethod()) && "https".equals(uri.getScheme())
                        && HOST.equals(uri.getAuthority()) && path != null
                        && path.matches("/[a-zA-Z0-9_./-]+") && !path.contains("..") && !path.contains("//")) {
                    String mime = type(path);
                    if (mime != null) {
                        try {
                            InputStream in = getAssets().open("web"+path);
                            Map<String,String> headers = new HashMap<>();
                            headers.put("Content-Security-Policy", POLICY);
                            headers.put("X-Content-Type-Options","nosniff");
                            headers.put("Cache-Control","no-store");
                            return new WebResourceResponse(mime, mime.startsWith("text/") ? "UTF-8" : null,
                                    200,"OK",headers,in);
                        } catch (IOException ignored) {}
                    }
                }
                return new WebResourceResponse("text/plain","UTF-8",404,"Missing",Collections.emptyMap(),
                        new ByteArrayInputStream(new byte[0]));
            }
        });
        view.addJavascriptInterface(new Bridge(), "Station");
        view.loadUrl(HOME);
    }

    private static String type(String name) {
        if (name.equals("/index.html")) return "text/html";
        if (name.endsWith(".js")) return "text/javascript";
        if (name.endsWith(".css")) return "text/css";
        if (name.endsWith(".woff2")) return "font/woff2";
        if (name.endsWith(".mp3")) return "audio/mpeg";
        if (name.endsWith(".png")) return "image/png";
        return null;
    }

    private final class Bridge {
        @JavascriptInterface public String stationLabel() { return Link.stationLabel(); }

        @JavascriptInterface public boolean request(int id, String request) {
            if (id < 1 || request == null || request.length()>768 || !foreground) return false;
            int stamp = epoch;
            try {
                jobs.execute(() -> {
                    if (stamp!=epoch || !foreground) return;
                    String error = Link.problem();
                    byte[] body;
                    if (error==null) body = Link.exchange(request);
                    else body = ("{\"ok\":false,\"error\":\""+error+"\"}").getBytes(StandardCharsets.UTF_8);
                    if (body == null || body.length>2097152) return;
                    String response = Base64.encodeToString(body, Base64.NO_WRAP);
                    runOnUiThread(() -> {
                        if (view==null || !foreground || epoch!=stamp || !HOME.equals(view.getUrl())) return;
                        view.evaluateJavascript("window.teamReply&&window.teamReply("+id+",'"+response+"')",null);
                    });
                });
                return true;
            } catch (RejectedExecutionException ignored) { return false; }
        }
    }

    private void fullscreen() {
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    }
    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) fullscreen();
    }
    @Override protected void onResume() {
        super.onResume();
        foreground=true;
        if (view!=null) {
            view.onResume();
            view.evaluateJavascript("window.teamVisible&&window.teamVisible(true)",null);
        }
    }
    @Override protected void onPause() {
        foreground=false;
        epoch++;
        Link.suspend();
        if (view!=null) {
            view.evaluateJavascript("window.teamVisible&&window.teamVisible(false)",null);
            view.onPause();
        }
        super.onPause();
    }
    @Override protected void onDestroy() {
        epoch++;
        foreground=false;
        jobs.shutdownNow();
        if (view!=null) {
            view.removeJavascriptInterface("Station");
            view.destroy();
            view=null;
        }
        super.onDestroy();
    }
}
