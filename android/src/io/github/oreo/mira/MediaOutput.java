package io.github.oreo.mira;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;

import java.io.BufferedOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.Locale;

/** Offline export bridge. Only a completed app export can be shared, never an arbitrary URI. */
public final class MediaOutput {
    private final ContentResolver resolver;
    private Uri pending;
    private OutputStream output;
    private int remaining;

    private final Activity activity;
    private Uri saved;
    private String writingType, savedType;
    private int ticket;
    private static final String LOOK = "https://ore-o.github.io/mira-camera/#look=";

    MediaOutput(Activity host) {
        activity = host;
        resolver = host.getContentResolver();
    }

    private void choose(Intent content) {
        activity.runOnUiThread(() -> {
            if (activity.isFinishing() || activity.isDestroyed()) return;
            try {
                activity.startActivity(Intent.createChooser(content, null));
            } catch (android.content.ActivityNotFoundException | SecurityException ignored) {
                // The copy remains in the gallery on devices without a share target.
            }
        });
    }

    @JavascriptInterface
    public synchronized int savedTicket() { return ticket; }

    @JavascriptInterface
    public synchronized boolean sharePhoto(int id) {
        if (saved == null || id != ticket || !savedType.startsWith("image/")) return false;
        return shareSaved();
    }

    // The WebView can supply only a ticket for our latest completed export.
    // Never accept a path, a content URI or a MIME type from the page.
    @JavascriptInterface
    public synchronized boolean shareVideo(int id) {
        if (saved == null || id != ticket || !savedType.startsWith("video/")) return false;
        return shareSaved();
    }

    @JavascriptInterface
    public synchronized boolean sharePreset(int id) {
        if (saved == null || id != ticket || !"application/json".equals(savedType)) return false;
        return shareSaved();
    }

    private boolean shareSaved() {
        // The user may have removed the copy since the previous chooser.
        try (android.os.ParcelFileDescriptor file = resolver.openFileDescriptor(saved, "r")) {
            if (file == null) return false;
        } catch (IOException | RuntimeException unavailable) {
            return false;
        }
        Intent send = new Intent(Intent.ACTION_SEND).setType(savedType);
        send.putExtra(Intent.EXTRA_STREAM, saved);
        send.setClipData(ClipData.newRawUri("Mira", saved));
        send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        choose(send);
        return true;
    }

    @JavascriptInterface
    public boolean shareLook(String url) {
        if (url == null || !url.startsWith(LOOK) || url.length() > LOOK.length() + 8192
                || !url.substring(LOOK.length()).matches("[A-Za-z0-9_-]+")) return false;
        choose(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, url));
        return true;
    }

    @JavascriptInterface
    public synchronized boolean begin(String extension, int bytes) {
        if (pending != null || bytes < 1 || bytes > 256 * 1024 * 1024 || extension == null) return false;
        String media = MediaStore.VOLUME_EXTERNAL_PRIMARY;
        String directory;
        Uri collection;
        String type;
        switch (extension) {
            case "jpg":
            case "png":
                directory = Environment.DIRECTORY_PICTURES;
                type = extension.equals("jpg") ? "image/jpeg" : "image/png";
                collection = MediaStore.Images.Media.getContentUri(media);
                break;
            case "webm":
            case "mp4":
                directory = Environment.DIRECTORY_MOVIES;
                type = "video/" + extension;
                collection = MediaStore.Video.Media.getContentUri(media);
                break;
            case "cube":
            case "json":
                directory = Environment.DIRECTORY_DOWNLOADS;
                type = extension.equals("json") ? "application/json" : "application/octet-stream";
                collection = MediaStore.Downloads.getContentUri(media);
                break;
            default: return false;
        }
        ContentValues row = new ContentValues();
        String name = String.format(Locale.ROOT, "Mira-%d.%s", System.currentTimeMillis(), extension);
        row.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
        row.put(MediaStore.MediaColumns.MIME_TYPE, type);
        row.put(MediaStore.MediaColumns.RELATIVE_PATH, directory + "/Mira");
        row.put(MediaStore.MediaColumns.IS_PENDING, 1);
        try {
            pending = resolver.insert(collection, row);
            if (pending == null) return false;
            OutputStream stream = resolver.openOutputStream(pending, "w");
            if (stream == null) throw new IOException();
            output = new BufferedOutputStream(stream);
            remaining = bytes;
            writingType = type;
            return true;
        } catch (IOException | RuntimeException e) {
            cancel();
            return false;
        }
    }

    @JavascriptInterface
    public synchronized boolean append(String fragment) {
        if (output == null) return false;
        try {
            if (fragment == null || fragment.length() > 262144) throw new IOException();
            byte[] bytes = Base64.decode(fragment, Base64.NO_WRAP);
            if (bytes.length == 0 || bytes.length > remaining) throw new IOException();
            output.write(bytes);
            remaining -= bytes.length;
            return true;
        } catch (IOException | RuntimeException e) {
            cancel();
            return false;
        }
    }

    @JavascriptInterface
    public synchronized boolean finish() {
        if (output == null || remaining != 0) {
            cancel();
            return false;
        }
        try {
            output.close();
            output = null;
            ContentValues ready = new ContentValues();
            ready.put(MediaStore.MediaColumns.IS_PENDING, 0);
            if (resolver.update(pending, ready, null, null) != 1) throw new IOException();
            saved = pending;
            savedType = writingType;
            ticket++;
            pending = null;
            return true;
        } catch (IOException | RuntimeException e) {
            cancel();
            return false;
        }
    }

    @JavascriptInterface
    public synchronized void cancel() {
        if (output != null) {
            try { output.close(); } catch (IOException ignored) {}
            output = null;
        }
        if (pending != null) {
            try { resolver.delete(pending, null, null); } catch (RuntimeException ignored) {}
            pending = null;
        }
        remaining = 0;
    }
}
