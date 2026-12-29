package io.github.oreo.mira;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowInsets;
import android.webkit.*;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;

/** A single, offline origin. No arbitrary URLs or user-supplied HTML can load in this WebView. */
public final class MainActivity extends Activity {
    private static final String ORIGIN = "https://appassets.androidplatform.net";
    private static final int PICK = 10, CAMERA = 11;
    private static final String GUIDE = "https://ore-o.github.io/mira-camera/plan.html";
    private WebView web;
    private MediaOutput output;
    private PermissionRequest camera;
    private ValueCallback<Uri[]> pendingPick;
    private boolean pickMany;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xff141219);
        if (Build.VERSION.SDK_INT >= 35) {
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                Insets safe = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        web = new WebView(this);
        web.setBackgroundColor(0xff141219);
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::navigateBack);
        }
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        settings.setMediaPlaybackRequiresUserGesture(false);
        output = new MediaOutput(getApplicationContext());
        web.addJavascriptInterface(output, "MiraFiles");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView w, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String path = uri.getPath();
                if (!local(uri) || !"GET".equals(request.getMethod()) || path == null
                        || !path.matches("/[A-Za-z0-9_/.-]+") || path.contains("..")) return missing();
                String mime = mimeFor(path);
                if (mime == null) return missing();
                try {
                    Map<String, String> headers = new HashMap<>();
                    headers.put("Cache-Control", "no-store");
                    headers.put("X-Content-Type-Options", "nosniff");
                    headers.put("Content-Security-Policy", "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; "
                            + "style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; "
                            + "connect-src 'self' blob:; worker-src 'self' blob:; frame-src 'none'; "
                            + "object-src 'none'; base-uri 'none'; form-action 'none'");
                    return new WebResourceResponse(mime, mime.startsWith("text/") ? "UTF-8" : null,
                            200, "OK", headers, getAssets().open(path.substring(1)));
                } catch (IOException e) {
                    return missing();
                }
            }

            @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (request.isForMainFrame() && request.hasGesture() && local(uri)
                        && "/plan.html".equals(uri.getPath())) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(GUIDE))); }
                    catch (android.content.ActivityNotFoundException ignored) {}
                }
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) {
                String[] resources = request.getResources();
                if (!local(request.getOrigin()) || resources.length != 1
                        || !PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resources[0]) || camera != null) {
                    request.deny();
                    return;
                }
                if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                    request.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
                } else {
                    camera = request;
                    requestPermissions(new String[]{Manifest.permission.CAMERA}, CAMERA);
                }
            }

            @Override public void onPermissionRequestCanceled(PermissionRequest request) {
                if (camera == request) camera = null;
            }

            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> reply,
                                                       FileChooserParams params) {
                if (pendingPick != null) pendingPick.onReceiveValue(null);
                pendingPick = reply;
                boolean images = false;
                for (String type : params.getAcceptTypes()) if (type.startsWith("image/")) images = true;
                pickMany = images && params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE;
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType(images ? "image/*" : "*/*");
                intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, pickMany);
                try { startActivityForResult(intent, PICK); }
                catch (android.content.ActivityNotFoundException e) { finishPicker(null); }
                return true;
            }
        });
        web.loadUrl(ORIGIN + "/index.html");
    }

    private static boolean local(Uri uri) {
        return "https".equals(uri.getScheme()) && "appassets.androidplatform.net".equals(uri.getAuthority());
    }

    private static String mimeFor(String path) {
        if ("/index.html".equals(path)) return "text/html";
        if (path.endsWith(".js")) return "text/javascript";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".webp")) return "image/webp";
        if (path.endsWith(".png")) return "image/png";
        if (path.endsWith(".svg")) return "image/svg+xml";
        if (path.endsWith(".woff2")) return "font/woff2";
        if (path.endsWith(".wasm")) return "application/wasm";
        if (path.endsWith(".webmanifest")) return "application/manifest+json";
        if (path.endsWith(".task") || path.endsWith(".tflite")) return "application/octet-stream";
        return null;
    }

    private static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }

    @Override public void onRequestPermissionsResult(int code, String[] names, int[] granted) {
        super.onRequestPermissionsResult(code, names, granted);
        if (code != CAMERA || camera == null) return;
        PermissionRequest request = camera;
        camera = null;
        if (granted.length > 0 && granted[0] == PackageManager.PERMISSION_GRANTED) {
            request.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
        } else request.deny();
    }

    private void finishPicker(Uri[] result) {
        ValueCallback<Uri[]> callback = pendingPick;
        pendingPick = null;
        if (callback != null) callback.onReceiveValue(result);
    }

    @Override protected void onActivityResult(int code, int status, Intent intent) {
        super.onActivityResult(code, status, intent);
        if (code != PICK || pendingPick == null) return;
        ArrayList<Uri> selected = new ArrayList<>();
        if (status == RESULT_OK && intent != null) {
            android.content.ClipData clip = intent.getClipData();
            int count = clip != null && pickMany ? clip.getItemCount() : 1;
            for (int i = 0; i < count; i++) {
                Uri uri = clip == null ? intent.getData() : clip.getItemAt(i).getUri();
                if (uri != null && "content".equals(uri.getScheme())
                        && checkUriPermission(uri, android.os.Process.myPid(), android.os.Process.myUid(),
                        Intent.FLAG_GRANT_READ_URI_PERMISSION) == PackageManager.PERMISSION_GRANTED) {
                    selected.add(uri);
                }
            }
        }
        finishPicker(selected.isEmpty() ? null : selected.toArray(new Uri[0]));
    }

    private void navigateBack() {
        web.evaluateJavascript("window.miraBack ? window.miraBack() : false", handled -> {
            if (!"true".equals(handled) && !isFinishing()) moveTaskToBack(true);
        });
    }

    @Override public void onBackPressed() { navigateBack(); }

    @Override protected void onPause() {
        web.onPause();
        super.onPause();
    }

    @Override protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override protected void onDestroy() {
        finishPicker(null);
        if (camera != null) camera.deny();
        web.removeJavascriptInterface("MiraFiles");
        web.destroy();
        output.cancel();
        super.onDestroy();
    }
}
