package com.chatapp.mobile;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Message notifications with the chat's photo, or its first letter on the app's colour.
 *
 * JS: ChatNotification.show({ title, body, chatMode, chatId, messageId, avatarUrl }),
 *     addListener("open", ({ chatMode, userId | groupId, messageId }) => ...) when one is tapped.
 */
@CapacitorPlugin(name = "ChatNotification")
public class ChatNotificationPlugin extends Plugin {

    // Same channel as MOBILE_MESSAGE_CHANNEL_ID in the web code and "messages-v1" on the server.
    private static final String CHANNEL_ID = "messages-v1";
    private static final String TAG = "chat-message";
    private static final String ACTION_OPEN_CHAT = "com.chatapp.mobile.OPEN_CHAT";
    private static final int MAX_PHOTO_BYTES = 8 * 1024 * 1024;
    private static final int PHOTO_TIMEOUT_MS = 4_000;
    /** Same colours as AVATAR_TINTS in formatters.ts. */
    private static final String[] TINTS = {
        "#1a76b3", "#b0563f", "#27795d", "#7a5fd0", "#b8437a", "#4f5bd5", "#0e7490"
    };

    private static final AtomicInteger nextId = new AtomicInteger((int) (System.currentTimeMillis() / 100 & 0x3fffffff));
    /** One at a time, so that messages keep their order while photos load. */
    private static final ExecutorService queue = Executors.newSingleThreadExecutor();

    @Override
    public void load() {
        if (getActivity() != null) {
            handleIntent(getActivity().getIntent());
        }
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        handleIntent(intent);
    }

    @PluginMethod
    public void show(PluginCall call) {
        Context ctx = getContext().getApplicationContext();
        String title = call.getString("title", "");
        String body = call.getString("body", "");
        String chatMode = call.getString("chatMode");
        String chatId = call.getString("chatId");
        String messageId = call.getString("messageId");
        String avatarUrl = call.getString("avatarUrl");
        queue.execute(() -> showMessage(ctx, title, body, chatMode, chatId, messageId, avatarUrl));
        call.resolve();
    }

    /** Loads the photo, so it must not run on the main thread. */
    static void showMessage(
            Context ctx, String title, String body, String chatMode, String chatId, String messageId, String avatarUrl) {
        if (Build.VERSION.SDK_INT >= 33
                && ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                        != PackageManager.PERMISSION_GRANTED) {
            return;
        }
        ensureChannel(ctx);
        int id = nextId.incrementAndGet();
        Intent open = new Intent(ctx, MainActivity.class)
                .setAction(ACTION_OPEN_CHAT)
                .putExtra("chatMode", chatMode)
                .putExtra("chatId", chatId)
                .putExtra("messageId", messageId)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent openIntent = PendingIntent.getActivity(
                ctx, id, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        NotificationManagerCompat.from(ctx).notify(TAG, id, new NotificationCompat.Builder(ctx, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_message)
                .setColor(Color.parseColor("#22c55e"))
                .setLargeIcon(avatar(ctx, avatarUrl, title, chatId))
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setDefaults(NotificationCompat.DEFAULT_ALL)
                .setAutoCancel(true)
                .setContentIntent(openIntent)
                .build());
    }

    private void handleIntent(Intent intent) {
        if (intent == null || !ACTION_OPEN_CHAT.equals(intent.getAction())) {
            return;
        }
        String chatMode = intent.getStringExtra("chatMode");
        JSObject target = new JSObject();
        target.put("chatMode", chatMode);
        target.put("group".equals(chatMode) ? "groupId" : "userId", intent.getStringExtra("chatId"));
        target.put("messageId", intent.getStringExtra("messageId"));
        // Consume, so that a re-created screen does not open the chat again.
        intent.setAction(Intent.ACTION_MAIN);
        // Retain until JS registers its listener (cold start from the notification).
        notifyListeners("open", target, true);
    }

    private static void ensureChannel(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return;
        }
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || nm.getNotificationChannel(CHANNEL_ID) != null) {
            return;
        }
        NotificationChannel channel = new NotificationChannel(CHANNEL_ID, "Xabarlar", NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription("Yangi xabar bildirishnomalari");
        channel.enableVibration(true);
        channel.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(channel);
    }

    private static Bitmap avatar(Context ctx, String url, String title, String chatId) {
        int size = Math.round(64 * ctx.getResources().getDisplayMetrics().density);
        Bitmap out = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(out);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        Bitmap photo = loadPhoto(ctx, url, size);
        if (photo != null) {
            float scale = size / (float) Math.min(photo.getWidth(), photo.getHeight());
            Matrix fit = new Matrix();
            fit.setScale(scale, scale);
            fit.postTranslate((size - photo.getWidth() * scale) / 2, (size - photo.getHeight() * scale) / 2);
            BitmapShader shader = new BitmapShader(photo, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP);
            shader.setLocalMatrix(fit);
            paint.setShader(shader);
            canvas.drawCircle(size / 2f, size / 2f, size / 2f, paint);
            return out;
        }
        int hash = 0;
        for (char c : (chatId == null ? "" : chatId).toCharArray()) {
            hash = hash * 31 + c;
        }
        paint.setColor(Color.parseColor(TINTS[(int) (Math.abs((long) hash) % TINTS.length)]));
        canvas.drawCircle(size / 2f, size / 2f, size / 2f, paint);
        String name = title == null ? "" : title.trim();
        String letter = name.isEmpty() ? "?" : new String(Character.toChars(name.codePointAt(0))).toUpperCase();
        paint.setColor(Color.WHITE);
        paint.setTextAlign(Paint.Align.CENTER);
        paint.setTypeface(Typeface.DEFAULT_BOLD);
        paint.setTextSize(size * 0.45f);
        canvas.drawText(letter, size / 2f, (size - paint.ascent() - paint.descent()) / 2, paint);
        return out;
    }

    /** Null when there is no photo or it can't be had in time: the letter is shown then. */
    private static Bitmap loadPhoto(Context ctx, String url, int size) {
        if (url == null || !url.startsWith("https://")) {
            return null;
        }
        try {
            File dir = new File(ctx.getCacheDir(), "notification-photos");
            // A new photo always has a new address.
            File file = new File(dir, UUID.nameUUIDFromBytes(url.getBytes(StandardCharsets.UTF_8)).toString());
            byte[] bytes = file.isFile() ? read(file) : download(url);
            BitmapFactory.Options options = new BitmapFactory.Options();
            options.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(bytes, 0, bytes.length, options);
            int shorter = Math.min(options.outWidth, options.outHeight);
            options.inSampleSize = 1;
            while (shorter / (options.inSampleSize * 2) >= size) {
                options.inSampleSize *= 2;
            }
            options.inJustDecodeBounds = false;
            Bitmap photo = BitmapFactory.decodeByteArray(bytes, 0, bytes.length, options);
            if (photo != null && !file.isFile() && (dir.isDirectory() || dir.mkdirs())) {
                File part = File.createTempFile("photo", null, dir);
                try (FileOutputStream out = new FileOutputStream(part)) {
                    photo.compress(Bitmap.CompressFormat.PNG, 100, out);
                }
                if (!part.renameTo(file)) {
                    part.delete();
                }
            }
            return photo;
        } catch (IOException | RuntimeException | OutOfMemoryError e) {
            return null;
        }
    }

    private static byte[] read(File file) throws IOException {
        try (InputStream in = new java.io.FileInputStream(file)) {
            return readAll(in, Long.MAX_VALUE);
        }
    }

    private static byte[] download(String url) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        connection.setConnectTimeout(PHOTO_TIMEOUT_MS);
        connection.setReadTimeout(PHOTO_TIMEOUT_MS);
        try {
            if (connection.getResponseCode() != HttpURLConnection.HTTP_OK) {
                throw new IOException("HTTP " + connection.getResponseCode());
            }
            try (InputStream in = connection.getInputStream()) {
                return readAll(in, System.currentTimeMillis() + PHOTO_TIMEOUT_MS * 2);
            }
        } finally {
            connection.disconnect();
        }
    }

    private static byte[] readAll(InputStream in, long deadline) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] chunk = new byte[16 * 1024];
        for (int n; (n = in.read(chunk)) > 0; ) {
            out.write(chunk, 0, n);
            if (out.size() > MAX_PHOTO_BYTES || System.currentTimeMillis() > deadline) {
                throw new IOException("photo is too large or too slow");
            }
        }
        return out.toByteArray();
    }
}
