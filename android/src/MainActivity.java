package io.breaktide.offline;

import android.app.Activity;
import android.content.res.AssetManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.DisplayCutout;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.ValueCallback;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Collections;

/** Local-only container. Everything under ORIGIN is served from APK assets. */
public final class MainActivity extends Activity {
    private static final String HOST = "local.breaktide.invalid";
    private static final String INDEX = "https://" + HOST + "/index.html";
    private WebView browser;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        final Window window = getWindow();
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams attributes = window.getAttributes();
            attributes.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            window.setAttributes(attributes);
        }
        browser = new WebView(this);
        browser.setBackgroundColor(Color.rgb(10, 17, 22));
        browser.setHorizontalScrollBarEnabled(false);
        browser.setVerticalScrollBarEnabled(false);
        browser.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings settings = browser.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportMultipleWindows(false);
        settings.setSupportZoom(false);
        settings.setTextZoom(100);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        final AssetManager files = getAssets();
        browser.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !INDEX.equals(request.getUrl().toString());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                String path = url.getPath();
                if (!"GET".equals(request.getMethod()) || !"https".equals(url.getScheme())
                    || !HOST.equals(url.getHost()) || path == null
                    || !path.matches("/(?:[A-Za-z0-9_-]+/)*[A-Za-z0-9_-]+\\.[a-z0-9]+")) return missing();
                String mime;
                if (path.endsWith(".html")) mime = "text/html";
                else if (path.endsWith(".js")) mime = "application/javascript";
                else if (path.endsWith(".css")) mime = "text/css";
                else if (path.endsWith(".webp")) mime = "image/webp";
                else if (path.endsWith(".woff2")) mime = "font/woff2";
                else if (path.endsWith(".png")) mime = "image/png";
                else if (path.endsWith(".svg")) mime = "image/svg+xml";
                else return missing();
                try {
                    return new WebResourceResponse(mime, mime.startsWith("text/") || mime.endsWith("javascript") ? "UTF-8" : null,
                        200, "OK", Collections.singletonMap("Cache-Control","no-store"), files.open(path.substring(1)));
                } catch(IOException ignored) { return missing(); }
            }
        });
        setContentView(browser);
        if (Build.VERSION.SDK_INT >= 28) {
            // Older WebViews may report CSS safe-area-inset-* as zero. Keep
            // the full touch coordinate system inside the unobstructed frame.
            View content = findViewById(android.R.id.content);
            content.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
                @Override public WindowInsets onApplyWindowInsets(View frame, WindowInsets insets) {
                    DisplayCutout cutout = insets.getDisplayCutout();
                    if (cutout == null) {
                        frame.setPadding(0, 0, 0, 0);
                        return insets;
                    }
                    frame.setPadding(cutout.getSafeInsetLeft(), cutout.getSafeInsetTop(),
                        cutout.getSafeInsetRight(), cutout.getSafeInsetBottom());
                    // Child WebViews that understand display cutouts must not
                    // subtract the same insets a second time.
                    return insets.consumeDisplayCutout();
                }
            });
            content.requestApplyInsets();
        }
        immersive();
        browser.loadUrl(INDEX);
    }

    private static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
            Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }
    private void immersive() {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController insets = getWindow().getInsetsController();
            if (insets != null) {
                insets.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                insets.hide(WindowInsets.Type.systemBars());
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }
    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) immersive();
    }
    @Override protected void onPause() {
        if (browser != null) {
            browser.evaluateJavascript("window.breaktidePause && window.breaktidePause()",null);
            browser.onPause();
        }
        super.onPause();
    }
    @Override protected void onResume() {
        super.onResume();
        if (browser != null) browser.onResume();
        immersive();
    }
    @Override public void onBackPressed() {
        if (browser == null) { finish(); return; }
        browser.evaluateJavascript("window.breaktideBack ? window.breaktideBack() : false",
            new ValueCallback<String>() {
                @Override public void onReceiveValue(String handled) {
                    if (!"true".equals(handled)) finish();
                }
            });
    }
    @Override protected void onDestroy() {
        if (browser != null) {
            browser.stopLoading();
            browser.destroy();
            browser = null;
        }
        super.onDestroy();
    }
}
