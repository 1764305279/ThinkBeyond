package com.thinkbeyond.player;

import android.app.Activity;
import android.os.Build;
import android.os.Bundle;
import android.content.Intent;
import android.net.Uri;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.widget.FrameLayout;
import android.webkit.*;
import java.io.IOException;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.net.URL;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

public final class MainActivity extends Activity {
    private static final String PLAYER = "https://appassets.androidplatform.net/index.html";
    private static final String DOWNLOAD = "https://tb.jihutuku.cn/download";
    private boolean checking;
    private static final int PICK = 31;
    private WebView view;
    private ValueCallback<Uri[]> selected;
    private boolean immersive;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        view = new WebView(this);
        FrameLayout frame = new FrameLayout(this);
        frame.addView(view);
        setContentView(frame);
        view.setBackgroundColor(0xff0c111c);
        frame.setOnApplyWindowInsetsListener((v, insets) -> {
            int left = insets.getSystemWindowInsetLeft(), top = insets.getSystemWindowInsetTop();
            int right = insets.getSystemWindowInsetRight(), bottom = insets.getSystemWindowInsetBottom();
            // Hidden system bars can leave a camera cutout over the controls.
            if (Build.VERSION.SDK_INT >= 28 && insets.getDisplayCutout() != null) {
                android.view.DisplayCutout cutout = insets.getDisplayCutout();
                left = Math.max(left, cutout.getSafeInsetLeft());
                top = Math.max(top, cutout.getSafeInsetTop());
                right = Math.max(right, cutout.getSafeInsetRight());
                bottom = Math.max(bottom, cutout.getSafeInsetBottom());
            }
            v.setPadding(left, top, right, bottom);
            return insets;
        });
        WebSettings prefs = view.getSettings();
        prefs.setJavaScriptEnabled(true);
        prefs.setDomStorageEnabled(true);
        prefs.setAllowFileAccess(false);
        prefs.setAllowContentAccess(false);
        view.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                if (req.isForMainFrame() && PLAYER.equals(req.getUrl().toString())) {
                    try {
                        return new WebResourceResponse("text/html", "UTF-8", getAssets().open("index.html"));
                    } catch (IOException ignored) { }
                }
                return new WebResourceResponse("text/plain", "UTF-8", null);
            }
        });
        view.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> callback,
                                                        FileChooserParams params) {
                if (selected != null) selected.onReceiveValue(null);
                selected = callback;
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("*/*");
                try {
                    startActivityForResult(intent, PICK);
                } catch (android.content.ActivityNotFoundException e) {
                    finishPicker(null);
                }
                return true;
            }
        });
        // Only the packaged player document is served by the WebViewClient.
        view.addJavascriptInterface(new Object() {
            @JavascriptInterface public void checkUpdate() {
                view.post(MainActivity.this::checkUpdate);
            }
            @JavascriptInterface public void openDownloads() {
                view.post(() -> {
                    if (isDestroyed()) return;
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(DOWNLOAD)));
                    } catch (android.content.ActivityNotFoundException e) {
                        android.widget.Toast.makeText(MainActivity.this, "请在浏览器中打开 " + DOWNLOAD,
                            android.widget.Toast.LENGTH_LONG).show();
                    }
                });
            }
            @JavascriptInterface public void setImmersive(boolean enabled) {
                view.post(() -> {
                    if (isDestroyed() || immersive == enabled) return;
                    immersive = enabled;
                    applySystemBars();
                });
            }
        }, "ThinkBeyondPlayer");
        view.loadUrl(PLAYER);
    }

    // Only this native request can reach the network. Keep the player WebView offline.
    private String fetchIndex() throws IOException {
        HttpsURLConnection connection = (HttpsURLConnection)new URL(DOWNLOAD + "/index.json").openConnection();
        try {
            connection.setConnectTimeout(8000);
            connection.setReadTimeout(8000);
            connection.setInstanceFollowRedirects(false);
            connection.setUseCaches(false);
            if (connection.getResponseCode() != 200) throw new IOException();
            try (InputStream input = connection.getInputStream()) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] chunk = new byte[1024];
                int n;
                while ((n = input.read(chunk)) != -1) {
                    if (out.size() + n > 16384) throw new IOException();
                    out.write(chunk, 0, n);
                }
                return out.toString("UTF-8");
            }
        } finally {
            connection.disconnect();
        }
    }

    private void checkUpdate() {
        if (checking || isDestroyed()) return;
        checking = true;
        new Thread(() -> {
            String args = "null,null";
            try {
                String current = getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
                args = JSONObject.quote(current) + "," + JSONObject.quote(fetchIndex());
            } catch (IOException | android.content.pm.PackageManager.NameNotFoundException | SecurityException ignored) { }
            final String callback = "window.playerUpdate(" + args + ")";
            runOnUiThread(() -> {
                checking = false;
                if (!isDestroyed()) view.evaluateJavascript(callback, null);
            });
        }, "player-update").start();
    }

    private void applySystemBars() {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController bars = getWindow().getInsetsController();
            if (bars == null) return;
            if (immersive) {
                bars.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                bars.hide(WindowInsets.Type.systemBars());
            } else {
                bars.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_BARS_BY_SWIPE);
                bars.show(WindowInsets.Type.systemBars());
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(immersive
                ? View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                  | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                : View.SYSTEM_UI_FLAG_VISIBLE);
        }
    }

    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused && immersive) applySystemBars();
    }

    private void finishPicker(Uri uri) {
        if (selected != null) {
            selected.onReceiveValue(uri == null ? null : new Uri[]{uri});
            selected = null;
        }
    }
    @Override protected void onActivityResult(int code, int result, Intent intent) {
        super.onActivityResult(code, result, intent);
        if (code == PICK) {
            Uri uri = result == RESULT_OK && intent != null ? intent.getData() : null;
            finishPicker(uri != null && "content".equals(uri.getScheme()) ? uri : null);
        }
    }
    @Override public void onBackPressed() {
        view.evaluateJavascript("typeof androidBack==='function' && androidBack()", handled -> {
            if (!"true".equals(handled)) finish();
        });
    }
    @Override protected void onPause() {
        view.evaluateJavascript("if(typeof game!=='undefined' && game)game.blur()", null);
        view.onPause();
        super.onPause();
    }
    @Override protected void onResume() {
        super.onResume();
        view.onResume();
    }
    @Override protected void onDestroy() {
        finishPicker(null);
        view.destroy();
        super.onDestroy();
    }
}
