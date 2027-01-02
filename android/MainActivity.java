package com.thinkbeyond.player;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.os.Build;
import android.os.Bundle;
import android.os.ParcelFileDescriptor;
import android.net.Uri;
import android.provider.OpenableColumns;
import android.provider.Settings;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.webkit.*;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.io.OutputStream;
import java.net.URL;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Arrays;
import java.util.HashSet;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.BooleanSupplier;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONException;
import org.json.JSONObject;

public final class MainActivity extends Activity {
    private static final String PLAYER = "https://appassets.androidplatform.net/index.html";
    private final PlayerUpdater updater = new PlayerUpdater(this);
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
            // No URL, package, path or install operation is exposed to page scripts.
            @JavascriptInterface public void checkUpdate() {
                view.post(() -> { if (isPlayer()) updater.pageCheck(); });
            }
            @JavascriptInterface public void openDownloads() {
                view.post(() -> { if (isPlayer()) updater.offer(); });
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
    private boolean isPlayer() {
        return !isDestroyed() && !isFinishing() && PLAYER.equals(view.getUrl());
    }

    void reportUpdate(String current, String index) {
        if (!isPlayer()) return;
        // The page only receives locally formatted fields, never a response body.
        String args = index == null ? "null,null" : JSONObject.quote(current) + "," + JSONObject.quote(index);
        view.evaluateJavascript("window.playerUpdate && window.playerUpdate(" + args + ")", null);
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
        } else updater.result(code, result, intent);
    }
    @Override public void onBackPressed() {
        view.evaluateJavascript("typeof androidBack==='function' && androidBack()", handled -> {
            if (!"true".equals(handled)) finish();
        });
    }
    @Override protected void onPause() {
        updater.pause();
        view.evaluateJavascript("if(typeof game!=='undefined' && game)game.blur()", null);
        view.onPause();
        super.onPause();
    }
    @Override protected void onResume() {
        super.onResume();
        view.onResume();
        updater.resume();
    }
    @Override protected void onDestroy() {
        updater.close();
        finishPicker(null);
        view.destroy();
        super.onDestroy();
    }

    /** Only the single, read-only, digest-named APK granted to the system installer. */
    public static final class UpdateProvider extends ContentProvider {
        static final String BASE = "content://com.thinkbeyond.player.update/";
        @Override public boolean onCreate() { return true; }
        @Override public String getType(Uri uri) { return Update.APK_TYPE; }
        private File resolve(Uri uri) {
            String name = uri.getLastPathSegment();
            if (name == null || !name.matches("[a-f0-9]{64}\\.apk") || !(BASE + name).equals(uri.toString()))
                throw new IllegalArgumentException();
            return new File(PlayerUpdater.cache(getContext()), name);
        }
        @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
            if (!"r".equals(mode)) throw new FileNotFoundException();
            return ParcelFileDescriptor.open(resolve(uri), ParcelFileDescriptor.MODE_READ_ONLY);
        }
        @Override public Cursor query(Uri uri, String[] projection, String where, String[] args, String sort) {
            File file = resolve(uri);
            String[] keys = projection == null
                ? new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE} : projection;
            MatrixCursor result = new MatrixCursor(keys);
            MatrixCursor.RowBuilder row = result.newRow();
            for (String key : keys) {
                if (OpenableColumns.DISPLAY_NAME.equals(key)) row.add(Update.APK);
                else if (OpenableColumns.SIZE.equals(key)) row.add(file.length());
                else row.add(null);
            }
            return result;
        }
        @Override public Uri insert(Uri uri, ContentValues values) { throw new UnsupportedOperationException(); }
        @Override public int delete(Uri uri, String where, String[] args) { throw new UnsupportedOperationException(); }
        @Override public int update(Uri uri, ContentValues values, String where, String[] args) {
            throw new UnsupportedOperationException();
        }
    }
}

/** The release contract and byte checks are also exercised directly on the JVM. */
final class Update {
    static final String BASE = "https://tb.jihutuku.cn/download/";
    static final String APK = "ThinkBeyond-Player-debug.apk";
    static final String APK_TYPE = "application/vnd.android.package-archive";
    static final String VERSION = "(0|[1-9][0-9]{0,4})\\.(0|[1-9][0-9]{0,4})\\.[1-9][0-9]{0,4}";
    final String tag, version, sha;
    final int size, build;

    Update(Object tag, Object version, Object size, Object sha) {
        if (!(tag instanceof String) || !((String)tag).matches("main-[0-9a-f]{12}")
                || !(version instanceof String) || !((String)version).matches(VERSION)
                || !(size instanceof Integer || size instanceof Long)
                || ((Number)size).longValue() < 1 || ((Number)size).longValue() > 67108864
                || !(sha instanceof String) || !((String)sha).matches("[a-f0-9]{64}"))
            throw new IllegalArgumentException();
        this.tag = (String)tag;
        this.version = (String)version;
        this.size = ((Number)size).intValue();
        this.sha = (String)sha;
        build = Integer.parseInt(this.version.split("\\.")[2]);
    }

    static Update parse(String text) throws JSONException {
        JSONObject index = new JSONObject(text);
        JSONObject apk = index.getJSONObject("files").getJSONObject(APK);
        return new Update(index.get("tag"), index.get("version"), apk.get("size"), apk.get("sha256"));
    }

    String displayIndex() throws JSONException {
        JSONObject apk = new JSONObject().put("size", size).put("sha256", sha);
        return new JSONObject().put("tag", tag).put("version", version)
            .put("files", new JSONObject().put(APK, apk)).toString();
    }

    String url() { return BASE + tag + "/" + APK; }

    boolean newer(String current, long installedCode) {
        if (current == null || !current.matches(VERSION)) return false; // Local debug builds.
        String[] old = current.split("\\."), next = version.split("\\.");
        if (installedCode != Integer.parseInt(old[2])) throw new IllegalArgumentException();
        if (build <= installedCode) return false;
        int major = Integer.compare(Integer.parseInt(next[0]), Integer.parseInt(old[0]));
        if (major < 0 || (major == 0 && Integer.parseInt(next[1]) < Integer.parseInt(old[1])))
            throw new IllegalArgumentException();
        return true;
    }

    boolean matches(String app, String packageName, String name, long code, int minSdk, int sdk) {
        return app.equals(packageName) && version.equals(name) && build == code && minSdk <= sdk;
    }

    static boolean sameSigners(Object[] current, Object[] archive) {
        if (current == null || archive == null || current.length == 0 || current.length != archive.length)
            return false;
        HashSet<Object> signers = new HashSet<>(Arrays.asList(current));
        return !signers.contains(null) && signers.size() == current.length
            && signers.equals(new HashSet<>(Arrays.asList(archive)));
    }

    static HttpsURLConnection request(String url, String method) throws IOException {
        HttpsURLConnection connection = (HttpsURLConnection)new URL(url).openConnection();
        connection.setInstanceFollowRedirects(false);
        connection.setUseCaches(false);
        connection.setConnectTimeout(8000);
        connection.setReadTimeout(12000);
        connection.setRequestProperty("Accept-Encoding", "identity");
        connection.setRequestMethod(method);
        return connection;
    }

    static Update fetch() throws IOException, JSONException {
        HttpsURLConnection connection = request(BASE + "index.json", "GET");
        try {
            if (connection.getResponseCode() != 200) throw new IOException();
            try (InputStream input = connection.getInputStream()) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] chunk = new byte[1024];
                int n;
                while ((n = input.read(chunk)) != -1) {
                    if (out.size() + n > 16384) throw new IllegalArgumentException();
                    out.write(chunk, 0, n);
                }
                return parse(out.toString("UTF-8"));
            }
        } finally {
            connection.disconnect();
        }
    }

    boolean available() throws IOException {
        HttpsURLConnection connection = request(url(), "HEAD");
        try {
            return connection.getResponseCode() == 200 && connection.getContentLengthLong() == size;
        } finally {
            connection.disconnect();
        }
    }

    void verify(InputStream input, OutputStream output) throws IOException {
        MessageDigest digest;
        try {
            digest = MessageDigest.getInstance("SHA-256");
        } catch (NoSuchAlgorithmException e) {
            throw new IOException(e);
        }
        byte[] bytes = new byte[32768];
        int n, count = 0;
        while ((n = input.read(bytes)) != -1) {
            count += n;
            if (count > size) throw new IOException();
            digest.update(bytes, 0, n);
            if (output != null) output.write(bytes, 0, n);
        }
        if (count != size) throw new IOException();
        byte[] hash = digest.digest();
        for (int i = 0; i < hash.length; i++)
            if ((hash[i] & 255) != Integer.parseInt(sha.substring(2*i, 2*i+2), 16)) throw new IOException();
    }

    void recheck(File apk) throws IOException {
        try (InputStream in = new FileInputStream(apk)) {
            verify(in, null);
        } catch (IOException invalid) {
            apk.delete();
            throw invalid;
        }
    }

    File obtain(File directory) throws IOException {
        if (!directory.isDirectory() && !directory.mkdirs()) throw new IOException();
        // A previous process may have stopped mid-download, even on a cache hit.
        File partial = new File(directory, "download.part");
        if (partial.exists() && !partial.delete()) throw new IOException();
        File apk = new File(directory, sha + ".apk");
        if (apk.isFile()) {
            try {
                recheck(apk);
                return apk;
            } catch (IOException invalid) {
                if (apk.exists()) throw invalid;
            }
        }
        HttpsURLConnection connection = request(url(), "GET");
        try {
            if (connection.getResponseCode() != 200) throw new IOException();
            long length = connection.getContentLengthLong();
            if (length >= 0 && length != size) throw new IOException();
            try (InputStream in = connection.getInputStream(); OutputStream out = new FileOutputStream(partial)) {
                verify(in, out);
            }
            if (!partial.renameTo(apk)) throw new IOException();
            File[] previous = directory.listFiles();
            if (previous != null) for (File file : previous)
                if (!file.equals(apk) && file.getName().endsWith(".apk")) file.delete();
            return apk;
        } finally {
            partial.delete();
            connection.disconnect();
        }
    }
}

/** A prompt can authorize its own action only once. Dismissal consumes it too. */
final class Consent {
    private Runnable action;

    Consent(Runnable action) { this.action = action; }

    void answer(boolean accepted) {
        Runnable pending = action;
        action = null;
        if (accepted && pending != null) pending.run();
    }
}

/** Only a return from settings may lead to another confirmation on resume. */
final class UpdateRequests {
    static final int ALLOW = 41, INSTALL = 42, SAVE = 43;
    private int pending;
    private boolean returnedFromSettings;

    boolean busy() { return pending != 0 || returnedFromSettings; }

    boolean begin(int request) {
        if (busy()) return false;
        pending = request;
        return true;
    }

    void launchFailed() { pending = 0; }

    // Only a successful document picker result may be used to save a copy.
    boolean finish(int request, int result) {
        if (request == 0 || request != pending) return false;
        pending = 0;
        returnedFromSettings = request == ALLOW;
        return request == SAVE && result == Activity.RESULT_OK;
    }

    void resume(BooleanSupplier allowed, Runnable confirm) {
        if (!returnedFromSettings) return;
        returnedFromSettings = false;
        // System settings may return without a meaningful result code.
        if (allowed.getAsBoolean()) confirm.run();
    }
}

/** All state changes and consent prompts run on the activity thread. */
final class PlayerUpdater {
    // Serial even across activity recreation, so two launches cannot write the same file.
    private static final ExecutorService IO = Executors.newSingleThreadExecutor();
    private final MainActivity activity;
    private final UpdateRequests requests = new UpdateRequests();
    private boolean pageReady, foreground, checking, working;
    private volatile boolean closed;
    private Update candidate;
    private String current, index;
    private AlertDialog dialog;
    private File verified;

    PlayerUpdater(MainActivity activity) { this.activity = activity; }

    static File cache(android.content.Context context) {
        return new File(context.getCacheDir(), "player-updates");
    }

    void resume() {
        foreground = true;
        requests.resume(this::canInstall, this::confirmInstall);
        check();
    }

    void pageCheck() {
        // The initial page request subscribes to the check started by onResume.
        // Later requests come from the existing manual button and ten-minute timer.
        if (!pageReady) {
            pageReady = true;
            if (!checking) activity.reportUpdate(current, index);
        } else check();
    }

    void pause() { foreground = false; }

    void close() {
        closed = true;
        if (dialog != null) dialog.dismiss();
    }

    private boolean busy() {
        return working || requests.busy() || (dialog != null && dialog.isShowing());
    }

    private static long code(PackageInfo info) {
        return Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
    }

    private static int flags() {
        return Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
    }

    private static Signature[] signers(PackageInfo info) throws IOException {
        Signature[] value;
        if (Build.VERSION.SDK_INT >= 28) {
            if (info.signingInfo == null) throw new IOException();
            value = info.signingInfo.getApkContentsSigners();
        } else value = info.signatures;
        if (value == null || value.length == 0) throw new IOException();
        return value;
    }

    private PackageInfo installed() throws PackageManager.NameNotFoundException {
        return activity.getPackageManager().getPackageInfo(activity.getPackageName(), flags());
    }

    private void check() {
        if (closed || checking) return;
        if (busy()) {
            if (pageReady) activity.reportUpdate(current, index);
            return;
        }
        checking = true;
        IO.execute(() -> {
            if (closed) return;
            try {
                PackageInfo local = installed();
                Update release = Update.fetch();
                boolean newer = release.newer(local.versionName, code(local));
                if ((newer || !local.versionName.matches(Update.VERSION)) && !release.available())
                    throw new IllegalArgumentException();
                complete(local.versionName, release.displayIndex(), newer ? release : null);
            } catch (IOException offline) {
                complete(null, null, null);
            } catch (JSONException | PackageManager.NameNotFoundException | RuntimeException invalid) {
                complete("", "{}", null);
            }
        });
    }

    private void complete(String version, String display, Update release) {
        activity.runOnUiThread(() -> {
            if (closed) return;
            checking = false;
            current = version;
            index = display;
            candidate = release;
            if (pageReady) activity.reportUpdate(current, index);
        });
    }

    private void message(String text) {
        if (!closed && foreground) Toast.makeText(activity, text, Toast.LENGTH_LONG).show();
    }

    private void ask(String title, String description, String action, Runnable next) {
        if (closed || !foreground || activity.isFinishing() || busy()) return;
        Consent consent = new Consent(next);
        dialog = new AlertDialog.Builder(activity).setTitle(title).setMessage(description)
            .setNegativeButton("取消", (d, which) -> consent.answer(false))
            .setOnDismissListener(d -> consent.answer(false))
            .setPositiveButton(action, (d, which) -> {
                boolean accepted = d == dialog && dialog.isShowing() && !closed && foreground && !activity.isFinishing();
                d.dismiss();
                consent.answer(accepted);
            }).show();
    }

    void offer() {
        if (checking || candidate == null || busy()) return;
        Update release = candidate;
        ask("思无界玩家 " + release.version,
            "从 tb.jihutuku.cn 下载安卓测试包（" + release.size + " 字节）。已有文件会先复验。"
            + "仅在签名一致时可确认安装，签名不同只能另存。请先在应用外备份作品。",
            "下载并校验", () -> prepare(release));
    }

    private void prepare(Update release) {
        working = true;
        message("正在获取并校验安装包，可继续游玩");
        IO.execute(() -> {
            if (closed) return;
            try {
                File apk = release.obtain(cache(activity));
                PackageInfo local = installed();
                PackageInfo archive = activity.getPackageManager().getPackageArchiveInfo(apk.getPath(), flags());
                if (!release.newer(local.versionName, code(local)) || archive == null
                        || archive.applicationInfo == null || !release.matches(local.packageName, archive.packageName,
                            archive.versionName, code(archive), archive.applicationInfo.minSdkVersion, Build.VERSION.SDK_INT))
                    throw new IOException();
                boolean compatible = Update.sameSigners(signers(local), signers(archive));
                activity.runOnUiThread(() -> {
                    working = false;
                    if (closed || !foreground) return;
                    verified = apk;
                    if (compatible) requestInstall();
                    else ask("测试包签名不同",
                        "大小和 SHA-256 校验通过，但无法覆盖安装。卸载将清除收藏、游玩记录和本机作品。"
                        + "请先另行备份。可以只保存 APK，当前应用不会被卸载。",
                        "另存 APK", () -> launch(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                            .addCategory(Intent.CATEGORY_OPENABLE).setType(Update.APK_TYPE)
                            .putExtra(Intent.EXTRA_TITLE, Update.APK), UpdateRequests.SAVE));
                });
            } catch (IOException | PackageManager.NameNotFoundException | RuntimeException invalid) {
                activity.runOnUiThread(() -> {
                    working = false;
                    message("下载失败或安装包未通过校验，未安装。可稍后重试。");
                });
            }
        });
    }

    private boolean canInstall() {
        try {
            return activity.getPackageManager().canRequestPackageInstalls();
        } catch (SecurityException denied) {
            return false;
        }
    }

    private void requestInstall() {
        if (!canInstall()) {
            ask("需要系统授权", "如要安装已校验的新版，请在系统设置中允许思无界玩家请求安装应用。"
                + "返回后仍需确认安装。", "打开设置", () -> launch(new Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + activity.getPackageName())), UpdateRequests.ALLOW));
            return;
        }
        confirmInstall();
    }

    private void confirmInstall() {
        Update release = candidate;
        File apk = verified;
        ask("安装思无界玩家 " + release.version + "？",
            "大小、SHA-256、包名、版本和签名已通过校验。请先保存游戏进度，再在系统界面确认安装。",
            "继续安装", () -> install(release, apk));
    }

    private void install(Update release, File apk) {
        working = true;
        IO.execute(() -> {
            try {
                release.recheck(apk);
            } catch (IOException | RuntimeException invalid) {
                activity.runOnUiThread(() -> {
                    working = false;
                    message("安装包已丢失或损坏，未安装。请重新下载。");
                });
                return;
            }
            activity.runOnUiThread(() -> {
                working = false;
                if (closed || !foreground || activity.isFinishing() || candidate != release || !canInstall()) return;
                Uri uri = Uri.parse(MainActivity.UpdateProvider.BASE + apk.getName());
                launch(new Intent(Intent.ACTION_INSTALL_PACKAGE, uri)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION).putExtra(Intent.EXTRA_RETURN_RESULT, true), UpdateRequests.INSTALL);
            });
        });
    }

    private void launch(Intent intent, int request) {
        if (closed || !foreground || !requests.begin(request)) return;
        try {
            activity.startActivityForResult(intent, request);
        } catch (RuntimeException unavailable) {
            requests.launchFailed();
            message("无法打开系统界面，未安装");
        }
    }

    void result(int request, int result, Intent data) {
        if (requests.finish(request, result) && data != null) {
            Uri uri = data.getData();
            if (uri == null || !"content".equals(uri.getScheme())) return;
            Update release = candidate;
            File source = verified;
            working = true;
            IO.execute(() -> {
                boolean saved = false;
                try (InputStream in = new FileInputStream(source);
                     OutputStream out = activity.getContentResolver().openOutputStream(uri, "wt")) {
                    if (out == null) throw new IOException();
                    release.verify(in, out);
                    saved = true;
                } catch (IOException | RuntimeException error) {
                    saved = false;
                }
                String text = saved ? "已保存测试包，未安装" : "保存失败，请重试";
                activity.runOnUiThread(() -> { working = false; message(text); });
            });
        }
    }
}
