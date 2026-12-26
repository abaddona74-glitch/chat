package com.chatapp.mobile;

import android.content.ClipData;
import android.content.ClipDescription;
import android.content.ClipboardManager;
import android.content.Context;
import android.net.Uri;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Pictures from the clipboard and the keyboard: a web view only lets text into a text field.
 *
 * JS: ClipboardImage.check() -> { available, copiedAt }, read() -> { path, mimeType },
 *     addListener("image", ({ path, mimeType }) => ...) when the keyboard inserts one.
 */
@CapacitorPlugin(name = "ClipboardImage")
public class ClipboardImagePlugin extends Plugin {

    private static final long MAX_BYTES = 30L * 1024 * 1024;
    private static final long KEEP_MS = 60 * 60 * 1000;
    private static final ExecutorService worker = Executors.newSingleThreadExecutor();

    private ClipboardManager clipboard() {
        return (ClipboardManager) getContext().getSystemService(Context.CLIPBOARD_SERVICE);
    }

    /** Looks only at what kind of thing is copied, so Android doesn't report that it was read. */
    @PluginMethod
    public void check(PluginCall call) {
        ClipDescription about = clipboard().getPrimaryClipDescription();
        JSObject result = new JSObject();
        result.put("available", about != null && about.hasMimeType("image/*"));
        result.put("copiedAt", about != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O ? about.getTimestamp() : 0);
        call.resolve(result);
    }

    @PluginMethod
    public void read(PluginCall call) {
        ClipData clip = clipboard().getPrimaryClip();
        Uri uri = null;
        for (int i = 0; clip != null && uri == null && i < clip.getItemCount(); i++) uri = clip.getItemAt(i).getUri();
        if (uri == null) {
            call.reject("No image");
            return;
        }
        final Uri source = uri;
        worker.execute(() -> {
            try {
                call.resolve(copy(source));
            } catch (IOException | RuntimeException e) {
                call.reject("Image could not be read", e);
            }
        });
    }

    /** From the keyboard; `done` gives back the right to read the picture. */
    void insert(Uri uri, Runnable done) {
        worker.execute(() -> {
            try {
                notifyListeners("image", copy(uri));
            } catch (IOException | RuntimeException e) {
                notifyListeners("failed", new JSObject());
            } finally {
                done.run();
            }
        });
    }

    /** The page can't open another app's picture, so it gets a copy from our cache. */
    private JSObject copy(Uri uri) throws IOException {
        // Never one of our own files: another app could name a private one.
        if (!"content".equals(uri.getScheme())) throw new IOException("Not a shared picture");
        String type = getContext().getContentResolver().getType(uri);
        if (type == null || !type.startsWith("image/")) throw new IOException("Not a picture");

        File folder = new File(getContext().getCacheDir(), "pasted");
        if (!folder.isDirectory() && !folder.mkdirs()) throw new IOException("No room");
        File[] old = folder.listFiles();
        for (File file : old == null ? new File[0] : old) {
            if (System.currentTimeMillis() - file.lastModified() > KEEP_MS) file.delete();
        }

        File target = File.createTempFile("image", null, folder);
        try (InputStream in = getContext().getContentResolver().openInputStream(uri); FileOutputStream out = new FileOutputStream(target)) {
            if (in == null) throw new IOException("Empty");
            byte[] part = new byte[64 * 1024];
            long total = 0;
            for (int n = in.read(part); n != -1; n = in.read(part)) {
                total += n;
                if (total > MAX_BYTES) throw new IOException("Too big");
                out.write(part, 0, n);
            }
        } catch (IOException | RuntimeException e) {
            target.delete();
            throw e;
        }
        JSObject result = new JSObject();
        result.put("path", Uri.fromFile(target).toString());
        result.put("mimeType", type);
        return result;
    }
}
