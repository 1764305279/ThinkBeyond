package com.thinkbeyond.player;

import android.app.Activity;
import android.os.Bundle;
import android.content.Intent;
import android.net.Uri;
import android.webkit.*;
import java.io.IOException;

public final class MainActivity extends Activity {
    private static final String PLAYER = "https://appassets.androidplatform.net/index.html";
    private static final int PICK = 31;
    private WebView view;
    private ValueCallback<Uri[]> selected;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        view = new WebView(this);
        setContentView(view);
        view.setBackgroundColor(0xff0c111c);
        view.setOnApplyWindowInsetsListener((v, insets) -> {
            v.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                         insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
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
        view.loadUrl(PLAYER);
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
