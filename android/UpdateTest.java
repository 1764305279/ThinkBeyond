package com.thinkbeyond.player;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.net.URL;
import java.net.URLConnection;
import java.net.URLStreamHandler;
import java.nio.file.Files;
import java.security.cert.Certificate;
import java.util.Arrays;
import javax.net.ssl.HttpsURLConnection;

/** Standalone JVM checks. Never contacts the site or launches Android components. */
public final class UpdateTest {
    private static final String TAG = "main-012345abcdef";
    private static final String HASH = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
    private static final Update NEXT = new Update(TAG, "0.4.10", 3L, HASH);
    private static final byte[] DATA = {'a','b','c'};
    private static int checks, gets, heads, response = 200, length = 3;
    private static byte[] body = DATA;

    private static void require(boolean value) {
        if (!value) throw new AssertionError("failed check " + (checks + 1));
        checks++;
    }

    interface Attempt { void run() throws IOException; }
    private static void rejects(Attempt action) {
        try { action.run(); }
        catch (IOException | IllegalArgumentException expected) { checks++; return; }
        throw new AssertionError("accepted invalid input at " + (checks + 1));
    }

    private static void policy() {
        require(NEXT.url().equals("https://tb.jihutuku.cn/download/main-012345abcdef/ThinkBeyond-Player-debug.apk"));
        for (String tag : new String[]{"main-012345ABCDEF", "main-123", TAG + "/../", TAG + "?a"})
            rejects(() -> new Update(tag, "0.4.10", 3, HASH));
        for (String version : new String[]{"0.4.0", "0.4.010", "0.4.10.1", "0.4.-2", "0.4.100000"})
            rejects(() -> new Update(TAG, version, 3, HASH));
        for (Object size : new Object[]{null, "3", 3.5, 0, -1, 67108865, Long.MAX_VALUE})
            rejects(() -> new Update(TAG, "0.4.10", size, HASH));
        rejects(() -> new Update(TAG, "0.4.10", 3, HASH.substring(1)));
        rejects(() -> new Update(TAG, "0.4.10", 3, HASH.toUpperCase()));
        require(NEXT.newer("0.4.9", 9));
        require(NEXT.newer("0.3.8", 8));
        require(!NEXT.newer("0.4.10", 10));
        require(!NEXT.newer("0.4.11", 11));
        require(!NEXT.newer("0.1.0", 1));
        rejects(() -> NEXT.newer("0.4.9", 12));
        rejects(() -> NEXT.newer("0.5.9", 9));
        rejects(() -> NEXT.newer("1.0.9", 9));
        require(NEXT.matches("player","player","0.4.10",10,26,26));
        require(!NEXT.matches("player","other","0.4.10",10,26,35));
        require(!NEXT.matches("player","player","0.4.11",10,26,35));
        require(!NEXT.matches("player","player","0.4.10",9,26,35));
        require(!NEXT.matches("player","player","0.4.10",10,35,26));
        require(Update.sameSigners(new Object[]{1,2}, new Object[]{2,1}));
        require(!Update.sameSigners(new Object[]{1}, new Object[]{2}));
        require(!Update.sameSigners(new Object[]{1,2}, new Object[]{1}));
        require(!Update.sameSigners(null, new Object[]{1}));
        require(!Update.sameSigners(new Object[]{}, new Object[]{}));
    }

    private static class Site extends HttpsURLConnection {
        Site(URL url) { super(url); }
        @Override public int getResponseCode() throws IOException {
            require(url.toString().equals(NEXT.url()));
            require(!getInstanceFollowRedirects() && !getUseCaches());
            require(getConnectTimeout() > 0 && getReadTimeout() > 0);
            if ("HEAD".equals(method)) heads++;
            else { require("GET".equals(method)); gets++; }
            if (response < 0) throw new IOException();
            return response;
        }
        @Override public long getContentLengthLong() { return length; }
        @Override public InputStream getInputStream() {
            require("GET".equals(method));
            return new ByteArrayInputStream(body);
        }
        @Override public void connect() {}
        @Override public void disconnect() {}
        @Override public boolean usingProxy() { return false; }
        @Override public String getCipherSuite() { return null; }
        @Override public Certificate[] getLocalCertificates() { return null; }
        @Override public Certificate[] getServerCertificates() { return null; }
    }

    private static void transport(File cache) throws IOException {
        URL.setURLStreamHandlerFactory(protocol -> "https".equals(protocol) ? new URLStreamHandler() {
            @Override protected URLConnection openConnection(URL url) { return new Site(url); }
        } : null);
        require(NEXT.available());
        response = 404;
        require(!NEXT.available());
        response = 302;
        require(!NEXT.available());
        require(gets == 0 && heads == 3);
        rejects(() -> NEXT.obtain(cache));
        response = -1;
        rejects(NEXT::available);
        response = 200;
        length = 4;
        require(!NEXT.available());
        rejects(() -> NEXT.obtain(cache));
        length = 3;
        for (byte[] bad : new byte[][]{{'a','b'}, {'a','b','c','d'}, {'a','b','d'}}) {
            body = bad;
            rejects(() -> NEXT.obtain(cache));
            require(cache.list().length == 0);
        }
        body = DATA;
        int before = gets;
        File apk = NEXT.obtain(cache);
        require(Arrays.equals(Files.readAllBytes(apk.toPath()), DATA));
        require(NEXT.obtain(cache).equals(apk) && gets == before + 1);
        Files.write(apk.toPath(), new byte[]{'x','y','z'});
        require(NEXT.obtain(cache).equals(apk) && gets == before + 2);
        ByteArrayOutputStream copy = new ByteArrayOutputStream();
        NEXT.verify(new ByteArrayInputStream(DATA), copy);
        require(Arrays.equals(copy.toByteArray(), DATA));
    }

    public static void main(String[] args) throws Exception {
        policy();
        File cache = Files.createTempDirectory("player-update-test").toFile();
        try { transport(cache); }
        finally {
            Files.deleteIfExists(new File(cache, HASH + ".apk").toPath());
            Files.deleteIfExists(new File(cache, "download.part").toPath());
            Files.deleteIfExists(cache.toPath());
        }
        System.out.println("Android update checks passed: " + checks);
    }
}
